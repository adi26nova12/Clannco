# Daily SEO automation

`.github/workflows/seo-daily.yml` runs `seo-daily.mjs` every day at 06:17 UTC (and on demand from the
Actions tab → **SEO daily** → **Run workflow**). Each run:

1. **Sitemap**: sets every `<lastmod>` in `sitemap.xml` to the date of that page's last git commit, and
   commits the file if anything changed (Netlify then deploys it).
2. **IndexNow**: submits pages changed in the last 26 hours to IndexNow, which feeds Bing, Yandex,
   Seznam and Naver. The key file is `a1d416eda1442c4353d9a5752860157d.txt` in the site root. Don't
   delete it. Tick **submit_all** on a manual run to resubmit every page.
3. **Audit**: fetches every sitemap URL on the live site and checks status, `noindex`, canonical, title
   and description length, `<h1>`, Open Graph tags, image alt text, JSON-LD, and broken internal links.
   It also counts each target keyword from `keywords.json` on its page.
4. **Google Search Console** (once connected): reports tracked keyword rankings, the top 30 search
   queries with their position change week over week, and Google's index status for each page. It also
   resubmits the sitemap to Google.

The report shows on the run's summary page and is kept as a downloadable artifact for 90 days. A run
**fails, and GitHub emails you**, when it finds an error: a page down, `noindex`, a wrong canonical, a
broken link, or a missing title or description. Warnings don't fail the run.

Edit `keywords.json` to change which keywords are tracked per page.

## Connecting Google Search Console (one-time)

Google doesn't let a script ask it to index a normal page. The supported route is the sitemap plus
Search Console, which this does once connected.

1. In [Google Cloud Console](https://console.cloud.google.com/), create a project, then enable the
   **Google Search Console API**.
2. Go to **IAM & Admin → Service accounts**, create one, then **Keys → Add key → JSON**. That downloads a
   key file.
3. In [Search Console](https://search.google.com/search-console), go to **Settings → Users and
   permissions → Add user**. Paste the service account's email (`…@….iam.gserviceaccount.com`) and
   give it **Owner** so it can resubmit the sitemap (**Full** is enough for the reports alone).
4. In GitHub, go to **Settings → Secrets and variables → Actions** and add two repository secrets:
   - `GSC_SERVICE_ACCOUNT_JSON`: the entire contents of the key file
   - `GSC_SITE_URL`: `sc-domain:clannco.com` for a Domain property, or `https://clannco.com/` for a
     URL-prefix property

## Running locally

```bash
node tools/seo/seo-daily.mjs audit
```

The report is written to `seo-report/` (git-ignored). `sitemap` and `indexnow [--all]` run the other steps.
