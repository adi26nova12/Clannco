/* The project wheel. The section is one screen tall per project with a sticky stage. Scroll picks a project; the
   wheel leans slightly with the scroll and then swings round to the next one. Screenshots ride a wheel hinged off
   the left edge, logo tiles one hinged off the right, so the neighbours hang tilted in the corners. It loops, so
   both corners are always filled. On phones the wheel lies on its side and neighbours pass left and right. */
import { gsap } from '../core/gsap-setup.js';
import { scrollToTarget } from '../core/scroll.js';

export function initWheel() {
  const root = document.querySelector('.wl');
  if (!root || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const stage = root.querySelector('.wl-stage');
  const narrow = matchMedia('(max-width: 900px)');
  const items = [...root.querySelectorAll('.wl-item')].map((el) => {
    const title = el.querySelector('h3');
    const text = title.textContent;
    title.setAttribute('aria-label', text);
    title.innerHTML = [...text].map((c) => `<i aria-hidden="true">${c}</i>`).join('');
    return {
      el, img: el.querySelector('.wl-img'), copy: el.querySelector('.wl-copy'), logo: el.querySelector('.wl-logo'),
      chars: [...title.children], rest: [...el.querySelectorAll('.wl-copy > :not(h3)')],
    };
  });
  const n = items.length;
  root.classList.add('on');
  root.style.height = `${n * 100}vh`;

  let p = 0, w, h, size = [], mx = 0, my = 0, tx = 0, ty = 0;
  const travel = () => root.offsetHeight - h;
  const put = (el, [ew, eh], x, y, rot, tilt = '', scale = 1) => {
    el.style.transform = `translate3d(${x - ew / 2}px,${y - eh / 2}px,0) ${tilt} rotate(${rot}deg) scale(${scale})`;
  };
  const clamp = gsap.utils.clamp;

  function measure() {
    w = stage.clientWidth; h = stage.clientHeight;
    size = items.map((it) => [it.img, it.copy, it.logo].map((e) => [e.offsetWidth, e.offsetHeight]));
  }

  function draw() {
    const phone = narrow.matches;
    items.forEach((it, i) => {
      let d = (((i - p) % n) + n) % n;           // distance from the front, looped to -n/2 … n/2
      if (d > n / 2) d -= n;
      const a = Math.abs(d), s = Math.sign(d), far = Math.max(0, a - 1);
      const [im, co, lo] = size[i];
      const tilt = `perspective(900px) rotateX(${(-my * 7).toFixed(2)}deg) rotateY(${(mx * 9).toFixed(2)}deg)`;
      if (phone) {
        put(it.img, im, w * (0.5 + d * 0.98), h * (0.37 + a * 0.05), d * 16);
        put(it.logo, lo, w * (0.5 - d * 0.8), h * 0.6 + a * 30, -d * 30);
        put(it.copy, co, w / 2, h * 0.79, 0);
      } else {
        const y = s * (Math.min(a, 1) * 0.43 + far * 0.75) * h;
        const back = (1 - Math.cos(Math.min(a, 1.5) * 1.05)) * w;
        put(it.img, im, w * 0.255 - back * 0.32, h * 0.53 + y, d * 36, tilt, 1 - Math.min(a, 1) * 0.3);
        put(it.copy, co, w * 0.575, h * 0.53, 0);
        put(it.logo, lo, w * 0.815 + back * 0.17, h * 0.53 + y * 0.92, -d * 38, tilt, 1 - Math.min(a, 1) * 0.24);
      }
      it.img.style.setProperty('--grain', Math.min(0.42, a * 0.42).toFixed(3));
      it.chars.forEach((c, k) => {               // letters roll over one after another, like a counter
        const q = clamp(-1, 1, d * 2.6 - s * (k / it.chars.length) * 0.35 * (a > 0.02 ? 1 : 0));
        c.style.transform = `translateY(${(q * s >= 0 ? q : 0) * 130}%)`;
      });
      const o = clamp(0, 1, 1 - a * 3.2);
      it.rest.forEach((e) => { e.style.opacity = o; });
      it.el.classList.toggle('cur', a < 0.5);
      it.el.style.zIndex = a < 0.5 ? 2 : 1;
    });
  }

  measure();
  draw();
  const ro = new ResizeObserver(() => { measure(); draw(); });
  ro.observe(stage);
  items.forEach((it) => ro.observe(it.copy)); // re-measure once the web font arrives

  let seen = false, moved = true;
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; }).observe(root);
  addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse' && seen) { tx = e.clientX / w - 0.5; ty = e.clientY / h - 0.5; }
  }, { passive: true });

  gsap.ticker.add((_, ms) => {
    if (!seen) return;
    const raw = clamp(0, 1, -root.getBoundingClientRect().top / travel()) * (n - 1);
    const near = Math.round(raw);
    const want = near + (raw - near) * 0.16;     // rests on a project, leaning towards where you scroll
    const k = 1 - Math.exp(-Math.min(ms, 60) / 190);
    moved = Math.abs(want - p) + Math.abs(tx - mx) + Math.abs(ty - my) > 0.0006;
    if (!moved) return;
    p += (want - p) * k; mx += (tx - mx) * k; my += (ty - my) * k;
    draw();
  });

  const goTo = (i) => scrollToTarget(root.getBoundingClientRect().top + scrollY + (i / (n - 1)) * travel(), { duration: 1.2 });
  items.forEach((it, i) => {
    const link = it.el.querySelector('.wl-go');
    // a corner card turns the wheel to that project; the one in front opens the site
    [it.img, it.logo].forEach((e) => e.addEventListener('click', () => (it.el.classList.contains('cur') ? link.click() : goTo(i))));
    link.addEventListener('focus', () => { if (link.matches(':focus-visible') && !it.el.classList.contains('cur')) goTo(i); });
  });
}
