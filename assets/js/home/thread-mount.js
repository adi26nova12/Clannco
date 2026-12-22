/* Mounts the thread (thread.js) where a page uses it. The 3D code is only downloaded when it is about to be seen.
   Without WebGL, or with reduced motion, the section stays a plain list of industries. */
import { gsap } from '../core/gsap-setup.js';
import { scrollToTarget } from '../core/scroll.js';

const hasGL = () => { try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; } };

export function initThread() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !hasGL()) return;
  const sec = document.querySelector('.th');
  if (sec) section(sec);
  document.querySelectorAll('.th-hero').forEach(hero);
}

function run(host, options, onFrame, margin) {
  let thread = null, seen = false, asked = false;
  new IntersectionObserver(([e]) => {
    seen = e.isIntersecting;
    if (!seen || asked) return;
    asked = true;
    import('./thread.js').then((m) => { thread = m.createThread(host, options); thread.compile(); host.classList.add('live'); })
      .catch((err) => { console.warn('Thread unavailable', err); host.classList.add('failed'); });
  }, { rootMargin: margin }).observe(host);
  gsap.ticker.add((s) => {
    if (!thread || !seen) return;
    const r = host.getBoundingClientRect();
    if (r.bottom < 0 || r.top > innerHeight) return;
    const at = thread.render(s * 1000);
    if (onFrame && at !== undefined) onFrame(at);
  });
}

function section(sec) {
  const stage = sec.querySelector('.th-stage'), items = [...sec.querySelectorAll('.th-item')], n = items.length;
  const nav = [...sec.querySelectorAll('.th-nav button')];
  sec.classList.add('on');
  sec.style.height = `${n * 120 + 100}vh`;
  const travel = () => sec.offsetHeight - innerHeight;
  const chapters = items.map((el) => ({ obj: el.dataset.obj, steps: el.dataset.flow.split('|') }));

  const show = (at) => items.forEach((el, i) => {
    const d = at - i, a = d < 0 ? 1 + d * 8 : i === n - 1 ? 1 : 1 - (d - 0.76) * 9;   // in just before its chapter, out as the camera leaves
    const o = Math.max(0, Math.min(1, a));
    el.style.opacity = o; el.style.filter = o < 1 ? `blur(${((1 - o) * 14).toFixed(1)}px)` : '';
    el.style.transform = `translateY(${((1 - o) * (d < 0 ? 40 : -40)).toFixed(1)}px)`;
    el.classList.toggle('cur', o > 0.5);
    if (nav[i]) { nav[i].classList.toggle('cur', d >= 0 && (d < 1 || i === n - 1)); }
  });
  show(0);
  run(stage, {
    chapters,
    frame: (w, h) => {
      if (w >= 900) return { x: 0.69, y: 0.52, wide: 14.4, tall: 9.6 };
      const top = 112, bottom = h - 84 - Math.max(...items.map((el) => el.offsetHeight)) - 14;   // the space above the copy
      return { x: 0.5, y: (top + bottom) / 2 / h, wide: 8.6, tall: (7.9 * h) / Math.max(180, bottom - top) };
    },
    progress: () => Math.max(0, Math.min(1, -sec.getBoundingClientRect().top / travel())) * n * 0.9999,
  }, show, '100% 0px');

  const goTo = (i) => scrollToTarget(sec.getBoundingClientRect().top + scrollY + ((i + 0.08) / n) * travel(), { duration: 1.6 });
  nav.forEach((b, i) => b.addEventListener('click', () => goTo(i)));
  items.forEach((el, i) => el.querySelector('a').addEventListener('focus', (e) => { if (e.target.matches(':focus-visible') && !el.classList.contains('cur')) goTo(i); }));
}

function hero(host) {
  const t0 = { v: null };
  run(host, {
    chapters: [{ obj: host.dataset.obj, steps: host.dataset.flow.split('|') }],
    frame: (w, h) => (w < 900 ? { x: 0.5, y: 0.55, wide: 8.6, tall: 9.6 } : { x: 0.75, y: 0.53, wide: 18, tall: 10 }),
    // builds the object over seven seconds, holds it finished, then starts again
    progress: (t) => { t0.v ??= t; const k = (t - t0.v) % 15; return Math.min(1, k / 7.5) * 0.7; },
  }, null, '0px');
}
