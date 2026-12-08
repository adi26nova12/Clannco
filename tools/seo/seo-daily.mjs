// Daily SEO run for clannco.com. No dependencies (Node 20+). Run by .github/workflows/seo-daily.yml, or locally:
//
//   node tools/seo/seo-daily.mjs sitemap            refresh <lastmod> in sitemap.xml from each page's last git commit
//   node tools/seo/seo-daily.mjs indexnow [--all]   submit pages changed in the last 26h (or all) to IndexNow
//   node tools/seo/seo-daily.mjs audit              audit the live site + keywords + Search Console, write a report
//
// Search Console is optional: set GSC_SERVICE_ACCOUNT_JSON (service-account key JSON) and GSC_SITE_URL
// (e.g. "sc-domain:clannco.com"). Without them that part of the report is skipped.
// `audit` exits 1 when it finds errors (broken pages, noindex, wrong canonical...), so a failing run gets emailed.
import { execFileSync } from 'node:child_process';
import { createSign } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const SITE = 'https://clannco.com';
const HOST = 'clannco.com';
const UA = 'ClanncoSEOBot/1.0 (+https://clannco.com)';
const OUT_DIR = resolve(process.env.SEO_OUT_DIR || join(ROOT, 'seo-report'));
const CHANGED_WINDOW_H = 26; // daily run + slack, so a change is never missed between two runs
// Repo HTML that is deliberately not indexed (see robots.txt) or is an old copy.
const NOT_PAGES = [/^files\//, /^_proto\//, /^docs\//, /^tools\//, /^clannco-design-system\.html$/];

const sitemapPath = join(ROOT, 'sitemap.xml');
const keywords = JSON.parse(readFileSync(join(ROOT, 'tools/seo/keywords.json'), 'utf8')).pages;

// ---------- helpers ----------
const sitemapUrls = (xml = readFileSync(sitemapPath, 'utf8')) => [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim());
const pathOf = (url) => new URL(url).pathname;

// URL path -> source file, the way Netlify Pretty URLs serve it.
function fileFor(path) {
  if (path.endsWith('/')) return `${path.slice(1)}index.html`;
  return `${path.slice(1)}.html`;
}

function git(...args) {
  return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' }).trim();
}
const lastCommit = (file) => git('log', '-1', '--format=%cI', '--', file); // '' if never committed

async function get(url, { redirect = 'manual', tries = 2 } = {}) {
  for (let i = 1; ; i++) {
    const t0 = Date.now();
    try {
      const res = await fetch(url, { redirect, headers: { 'user-agent': UA }, signal: AbortSignal.timeout(20000) });
      const body = res.headers.get('content-type')?.includes('text') || res.headers.get('content-type')?.includes('xml') ? await res.text() : '';
      return { status: res.status, headers: res.headers, body, ms: Date.now() - t0 };
    } catch (err) {
      if (i >= tries) return { status: 0, headers: new Headers(), body: '', ms: Date.now() - t0, error: err.message };
    }
  }
}

const decode = (s) => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&mdash;/g, '—');
const attr = (tag, name) => tag.match(new RegExp(`\\s${name}\\s*=\\s*"([^"]*)"`, 'i'))?.[1] ?? tag.match(new RegExp(`\\s${name}\\s*=\\s*'([^']*)'`, 'i'))?.[1];
const tags = (html, name) => [...html.matchAll(new RegExp(`<${name}\\b[^>]*>`, 'gi'))].map((m) => m[0]);
const meta = (html, key) => {
  const t = tags(html, 'meta').find((m) => (attr(m, 'name') || attr(m, 'property'))?.toLowerCase() === key);
  return t ? decode(attr(t, 'content') ?? '') : undefined;
};
const visibleText = (html) =>
  decode(html.replace(/<(script|style|noscript|svg|template)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<!--[\s\S]*?-->/g, ' ').replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .toLowerCase();
const countOf = (text, phrase) => text.split(phrase.toLowerCase()).length - 1;

function walkHtml(dir = ROOT, out = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.name.startsWith('.') || e.name === 'node_modules') continue;
    const p = join(dir, e.name);
    if (e.isDirectory()) walkHtml(p, out);
    else if (e.name.endsWith('.html')) out.push(relative(ROOT, p).split(sep).join('/'));
  }
  return out;
}

// ---------- 1. sitemap lastmod ----------
function refreshSitemap() {
  let xml = readFileSync(sitemapPath, 'utf8');
  const changes = [];
  xml = xml.replace(/<url>([\s\S]*?)<\/url>/g, (block, inner) => {
    const loc = inner.match(/<loc>([^<]+)<\/loc>/)?.[1].trim();
    const file = loc && fileFor(pathOf(loc));
    const iso = file && existsSync(join(ROOT, file)) && lastCommit(file);
    if (!iso) return block;
    const date = iso.slice(0, 10);
    const old = inner.match(/<lastmod>([^<]*)<\/lastmod>/)?.[1];
    if (old === date) return block;
    changes.push(`${pathOf(loc)}: ${old ?? '(none)'} -> ${date}`);
    return old !== undefined ? block.replace(`<lastmod>${old}</lastmod>`, `<lastmod>${date}</lastmod>`) : block.replace(/(<\/loc>)/, `$1\n    <lastmod>${date}</lastmod>`);
  });
  if (changes.length) writeFileSync(sitemapPath, xml);
  console.log(changes.length ? `sitemap.xml updated:\n  ${changes.join('\n  ')}` : 'sitemap.xml already up to date');
}

// ---------- 2. IndexNow (Bing, Yandex, Seznam, Naver...) ----------
function indexNowKey() {
  const f = readdirSync(ROOT).find((n) => /^[a-f0-9]{32}\.txt$/.test(n) && readFileSync(join(ROOT, n), 'utf8').trim() === n.slice(0, 32));
  if (!f) throw new Error('No IndexNow key file (<32 hex chars>.txt containing its own name) in the site root');
  return f.slice(0, 32);
}

async function indexNow(all) {
  const key = indexNowKey();
  const cutoff = Date.now() - CHANGED_WINDOW_H * 3600e3;
  const urls = sitemapUrls().filter((u) => {
    if (all) return true;
    const iso = lastCommit(fileFor(pathOf(u)));
    return iso && Date.parse(iso) >= cutoff;
  });
  if (!urls.length) return console.log(`IndexNow: no pages changed in the last ${CHANGED_WINDOW_H}h, nothing to submit`);
  const keyCheck = await get(`${SITE}/${key}.txt`);
  if (keyCheck.status !== 200 || keyCheck.body.trim() !== key) {
    console.log(`IndexNow: key file not live yet (HTTP ${keyCheck.status}); skipping, the next run will submit`);
    return;
  }
  const res = await fetch('https://api.indexnow.org/indexnow', {
    method: 'POST',
    headers: { 'content-type': 'application/json; charset=utf-8', 'user-agent': UA },
    body: JSON.stringify({ host: HOST, key, keyLocation: `${SITE}/${key}.txt`, urlList: urls }),
  });
  console.log(`IndexNow: HTTP ${res.status} for ${urls.length} URL(s):\n  ${urls.join('\n  ')}`);
  if (res.status >= 400) {
    console.error(await res.text());
    process.exitCode = 1;
  }
}

// ---------- 3. Google Search Console ----------
async function gscToken() {
  const sa = JSON.parse(process.env.GSC_SERVICE_ACCOUNT_JSON);
  const now = Math.floor(Date.now() / 1000);
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const unsigned = `${b64({ alg: 'RS256', typ: 'JWT' })}.${b64({
    iss: sa.client_email, scope: 'https://www.googleapis.com/auth/webmasters', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600,
  })}`;
  const sig = createSign('RSA-SHA256').update(unsigned).sign(sa.private_key, 'base64url');
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${unsigned}.${sig}` }),
  });
  const json = await res.json();
  if (!json.access_token) throw new Error(`Google token error: ${JSON.stringify(json)}`);
  return json.access_token;
}

async function searchConsole() {
  if (!process.env.GSC_SERVICE_ACCOUNT_JSON || !process.env.GSC_SITE_URL) return { skipped: true };
  const site = process.env.GSC_SITE_URL;
  const token = await gscToken();
  const api = async (path, body, method = 'POST') => {
    const res = await fetch(`https://searchconsole.googleapis.com${path}`, {
      method, headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: body && JSON.stringify(body),
    });
    const text = await res.text();
    if (!res.ok) throw new Error(`${method} ${path}: HTTP ${res.status} ${text.slice(0, 300)}`);
    return text ? JSON.parse(text) : {};
  };
  const day = (n) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
  // Search Console data lags ~2-3 days: compare the last complete 7 days with the 7 before.
  const cur = { startDate: day(9), endDate: day(3) };
  const prev = { startDate: day(16), endDate: day(10) };
  const enc = encodeURIComponent(site);
  const query = (range, extra = {}) => api(`/webmasters/v3/sites/${enc}/searchAnalytics/query`, { ...range, dimensions: ['query'], rowLimit: 250, ...extra });
  const [now, before] = await Promise.all([query(cur), query(prev)]);
  const prevBy = new Map((before.rows ?? []).map((r) => [r.keys[0], r]));
  const rows = (now.rows ?? []).map((r) => ({ query: r.keys[0], clicks: r.clicks, impressions: r.impressions, ctr: r.ctr, position: r.position, prevPosition: prevBy.get(r.keys[0])?.position }));
  const tracked = [...new Set(Object.values(keywords).flat())].map((k) => {
    const hits = rows.filter((r) => r.query.includes(k));
    const best = hits.sort((a, b) => a.position - b.position)[0];
    return { keyword: k, queries: hits.length, impressions: hits.reduce((s, r) => s + r.impressions, 0), clicks: hits.reduce((s, r) => s + r.clicks, 0), bestPosition: best?.position, bestQuery: best?.query };
  });

  const inspections = [];
  for (const url of sitemapUrls()) {
    try {
      const r = await api('/v1/urlInspection/index:inspect', { inspectionUrl: url, siteUrl: site });
      const s = r.inspectionResult?.indexStatusResult ?? {};
      inspections.push({ url, verdict: s.verdict, coverage: s.coverageState, lastCrawl: s.lastCrawlTime, googleCanonical: s.googleCanonical });
    } catch (err) {
      inspections.push({ url, error: err.message });
    }
  }
  let sitemapSubmit = 'ok';
  try {
    await api(`/webmasters/v3/sites/${enc}/sitemaps/${encodeURIComponent(`${SITE}/sitemap.xml`)}`, undefined, 'PUT');
  } catch (err) {
    sitemapSubmit = err.message;
  }
  return { range: cur, rows: rows.sort((a, b) => b.impressions - a.impressions), tracked, inspections, sitemapSubmit };
}

// ---------- 4. live audit ----------
async function audit() {
  const errors = [];
  const warnings = [];
  const pages = [];
  const urls = sitemapUrls();

  const robots = await get(`${SITE}/robots.txt`);
  if (robots.status !== 200) errors.push(`robots.txt: HTTP ${robots.status}`);
  else if (!robots.body.includes(`${SITE}/sitemap.xml`)) warnings.push('robots.txt does not reference the sitemap');
  const liveSitemap = await get(`${SITE}/sitemap.xml`);
  if (liveSitemap.status !== 200) errors.push(`sitemap.xml: HTTP ${liveSitemap.status}`);

  const inSitemap = new Set(urls.map((u) => fileFor(pathOf(u))));
  for (const f of walkHtml()) {
    if (!NOT_PAGES.some((re) => re.test(f)) && !inSitemap.has(f)) warnings.push(`${f} is a page in the repo but not in sitemap.xml`);
  }

  const links = new Map(); // internal link -> first page that uses it
  for (const url of urls) {
    const p = pathOf(url);
    const res = await get(url);
    const page = { path: p, status: res.status, ms: res.ms, issues: [], keywords: [] };
    pages.push(page);
    const err = (m) => { errors.push(`${p}: ${m}`); page.issues.push(`ERROR ${m}`); };
    const warn = (m) => { warnings.push(`${p}: ${m}`); page.issues.push(m); };
    if (res.status !== 200) { err(`HTTP ${res.status}${res.headers.get('location') ? ` -> ${res.headers.get('location')}` : ''}${res.error ? ` (${res.error})` : ''}`); continue; }
    if (res.ms > 3000) warn(`slow response: ${res.ms} ms`);
    if (/noindex/i.test(res.headers.get('x-robots-tag') ?? '')) err('X-Robots-Tag header says noindex');

    const html = res.body;
    const title = decode(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.trim() ?? '');
    const desc = meta(html, 'description');
    const robotsMeta = meta(html, 'robots') ?? '';
    const canonical = attr(tags(html, 'link').find((l) => attr(l, 'rel')?.toLowerCase() === 'canonical') ?? '', 'href');
    const h1s = (html.match(/<h1\b/gi) ?? []).length;
    page.title = title;
    page.description = desc;

    if (!title) err('missing <title>');
    else if (title.length > 65) warn(`title is ${title.length} chars (Google shows ~60)`);
    else if (title.length < 25) warn(`title is only ${title.length} chars`);
    if (!desc) err('missing meta description');
    else if (desc.length > 160) warn(`meta description is ${desc.length} chars (Google shows ~155)`);
    else if (desc.length < 70) warn(`meta description is only ${desc.length} chars`);
    if (/noindex/i.test(robotsMeta)) err('meta robots says noindex');
    if (!canonical) err('missing canonical link');
    else if (canonical !== url) err(`canonical is ${canonical}, sitemap says ${url}`);
    if (h1s !== 1) warn(`${h1s} <h1> elements (expected 1)`);
    for (const k of ['og:title', 'og:description', 'og:image']) if (!meta(html, k)) warn(`missing ${k}`);
    const noAlt = tags(html, 'img').filter((t) => attr(t, 'alt') === undefined).length;
    if (noAlt) warn(`${noAlt} <img> without alt text`);
    for (const m of html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
      try { JSON.parse(m[1]); } catch { err('invalid JSON-LD structured data'); }
    }

    const text = visibleText(html);
    const lcTitle = title.toLowerCase();
    const lcDesc = (desc ?? '').toLowerCase();
    for (const k of keywords[p] ?? []) {
      const kw = { keyword: k, inText: countOf(text, k), inTitle: lcTitle.includes(k), inDescription: lcDesc.includes(k) };
      page.keywords.push(kw);
      if (!kw.inText && !kw.inTitle && !kw.inDescription) warn(`target keyword "${k}" does not appear on the page`);
    }

    for (const a of tags(html, 'a')) {
      const href = attr(a, 'href');
      if (!href || /^(#|mailto:|tel:|javascript:|data:)/i.test(href)) continue;
      let u;
      try { u = new URL(decode(href), url); } catch { continue; }
      if (u.host !== HOST) continue;
      u.hash = ''; u.search = '';
      if (!links.has(u.href)) links.set(u.href, p);
    }
  }

  const known = new Set(urls);
  for (const [link, from] of links) {
    if (known.has(link)) continue; // already fetched above
    const r = await get(link);
    if (r.status >= 400 || r.status === 0) errors.push(`${from}: broken link ${link} (HTTP ${r.status})`);
    else if (r.status >= 300) warnings.push(`${from}: link ${link} redirects (HTTP ${r.status} -> ${r.headers.get('location')})`);
  }

  let gsc;
  try {
    gsc = await searchConsole();
  } catch (e) {
    gsc = { error: e.message };
    warnings.push(`Search Console: ${e.message}`);
  }
  for (const i of gsc.inspections ?? []) {
    if (i.verdict && i.verdict !== 'PASS') warnings.push(`${pathOf(i.url)}: Google says "${i.coverage}"`);
  }
  report({ errors, warnings, pages, linksChecked: links.size, gsc });
  if (errors.length) process.exitCode = 1;
}

// ---------- report ----------
function report(r) {
  const date = new Date().toISOString().slice(0, 10);
  const n = (v, d = 1) => (v === undefined ? '–' : Number(v).toFixed(d));
  const L = [`# SEO daily report — ${SITE} — ${date}`, ''];
  L.push(`**${r.errors.length} errors · ${r.warnings.length} warnings** · ${r.pages.length} pages · ${r.linksChecked} internal links checked`, '');
  if (r.errors.length) L.push('## Errors', ...r.errors.map((e) => `- ${e}`), '');

  L.push('## Pages', '', '| Page | HTTP | ms | Title | Issues |', '|---|---|---|---|---|');
  for (const p of r.pages) L.push(`| ${p.path} | ${p.status} | ${p.ms} | ${(p.title ?? '').replace(/\|/g, '/')} | ${p.issues.length || '✓'} |`);
  L.push('');

  L.push('## Target keywords on page', '', '| Page | Keyword | Mentions | In title | In description |', '|---|---|---|---|---|');
  for (const p of r.pages) for (const k of p.keywords) L.push(`| ${p.path} | ${k.keyword} | ${k.inText} | ${k.inTitle ? '✓' : ''} | ${k.inDescription ? '✓' : ''} |`);
  L.push('');

  L.push('## Google Search Console', '');
  if (r.gsc.skipped) L.push('_Not connected. Add the `GSC_SERVICE_ACCOUNT_JSON` and `GSC_SITE_URL` repository secrets to get rankings and index status here (see tools/seo/README.md)._', '');
  else if (r.gsc.error) L.push(`_Failed: ${r.gsc.error}_`, '');
  else {
    L.push(`Search data ${r.gsc.range.startDate} → ${r.gsc.range.endDate} (vs the 7 days before). Sitemap resubmitted: ${r.gsc.sitemapSubmit}.`, '');
    L.push('### Tracked keywords', '', '| Keyword | Matching queries | Impressions | Clicks | Best position | Best query |', '|---|---|---|---|---|---|');
    for (const t of r.gsc.tracked) L.push(`| ${t.keyword} | ${t.queries} | ${t.impressions} | ${t.clicks} | ${n(t.bestPosition)} | ${t.bestQuery ?? ''} |`);
    L.push('', '### Top search queries', '', '| Query | Impressions | Clicks | CTR | Position | Change |', '|---|---|---|---|---|---|');
    for (const q of r.gsc.rows.slice(0, 30)) {
      const delta = q.prevPosition === undefined ? 'new' : (q.prevPosition - q.position >= 0 ? '▲' : '▼') + n(Math.abs(q.prevPosition - q.position));
      L.push(`| ${q.query} | ${q.impressions} | ${q.clicks} | ${n(q.ctr * 100)}% | ${n(q.position)} | ${delta} |`);
    }
    L.push('', '### Index status (URL Inspection)', '', '| Page | Verdict | Coverage | Last crawl |', '|---|---|---|---|');
    for (const i of r.gsc.inspections) L.push(`| ${pathOf(i.url)} | ${i.verdict ?? 'error'} | ${i.coverage ?? i.error ?? ''} | ${i.lastCrawl?.slice(0, 10) ?? ''} |`);
    L.push('');
  }
  if (r.warnings.length) L.push('## Warnings', ...r.warnings.map((w) => `- ${w}`), '');

  const md = L.join('\n');
  mkdirSync(OUT_DIR, { recursive: true });
  writeFileSync(join(OUT_DIR, 'seo-report.md'), md);
  writeFileSync(join(OUT_DIR, 'seo-report.json'), JSON.stringify({ date, ...r }, null, 2));
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, md);
  console.log(md);
}

// ---------- main ----------
const [cmd, ...flags] = process.argv.slice(2);
if (cmd === 'sitemap') refreshSitemap();
else if (cmd === 'indexnow') await indexNow(flags.includes('--all'));
else if (cmd === 'audit') await audit();
else {
  console.error('usage: node tools/seo/seo-daily.mjs <sitemap | indexnow [--all] | audit>');
  process.exitCode = 2;
}
