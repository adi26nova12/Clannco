/* Homepage. The laptop opens on arrival and stays as the hero; scrolling closes it and the next section slides
   over it on a diagonal mask (after Preymaker's mask transitions). Industry panels stack full-bleed, headings
   rise out of line masks, and the long statement lights up word by word as it is read.
   Without GSAP the page is plain and fully visible (the head script removes .js after 3s). */
import { gsap, ScrollTrigger, SplitText } from '../core/gsap-setup.js';
import { createLenis, initAnchors, pauseScroll, resumeScroll } from '../core/scroll.js';
import { createLaptop } from './laptop.js';

const root = document.documentElement;
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const NS = 'http://www.w3.org/2000/svg';

if (!reduce) createLenis();
initAnchors();
initMenu();
drawFlows();

document.fonts.ready.then(start);

function start() {
  const hero = document.querySelector('.hx');
  const laptop = createLaptop(hero);
  const h1 = SplitText.create('.hx-copy h1', { type: 'lines', mask: 'lines' });
  const side = document.querySelector('.hx-side');
  const nav = document.querySelector('.nv');

  if (reduce) {
    laptop.setOpen();
    laptop.still();
    ready();
    return;
  }

  const fromTop = window.scrollY < innerHeight * 0.5;
  if (fromTop) {
    // ---------- the arrival ----------
    gsap.set(h1.lines, { yPercent: 105 });
    gsap.set([side, nav], { autoAlpha: 0 });
    pauseScroll();
    const tl = laptop.intro({
      onReveal: () => {
        gsap.to(h1.lines, { yPercent: 0, duration: 1.1, stagger: 0.09, ease: 'c-expo' });
        gsap.to([nav, side], { autoAlpha: 1, duration: 0.9, stagger: 0.15, delay: 0.3 });
      },
    });
    ready();
    // impatient visitors (wheel, swipe, keys) fast-forward the opening instead of being stuck behind it
    const hurry = () => tl.timeScale(4);
    const opts = { passive: true, once: true };
    addEventListener('wheel', hurry, opts);
    addEventListener('touchstart', hurry, opts);
    addEventListener('keydown', hurry, opts);
    tl.eventCallback('onComplete', () => {
      removeEventListener('wheel', hurry, opts);
      removeEventListener('touchstart', hurry, opts);
      removeEventListener('keydown', hurry, opts);
      resumeScroll();
      bindHero(laptop);
    });
  } else {
    laptop.setOpen();
    laptop.play();
    ready();
    bindHero(laptop);
  }

  laptop.enableTilt();
  sectionMotion();
}

function ready() {
  root.classList.add('ready');
  window.__clanncoReady = true;
}

/* Scroll position drives the laptop: the first viewport of scrolling closes it, the second slides the
   statement over it. Both are scrubbed, so scrolling back up reverses them. */
function bindHero(laptop) {
  const close = laptop.closeTimeline();
  let open = true;
  ScrollTrigger.create({
    trigger: '.hx-wrap',
    start: 'top top',
    end: () => `+=${innerHeight}`,
    scrub: 0.8,
    animation: close,
    onUpdate: (self) => {
      const shouldPlay = self.progress < 0.14;
      if (shouldPlay !== open) {
        open = shouldPlay;
        open ? laptop.play() : laptop.pause();
      }
    },
  });
  gsap.to('.hx-copy', {
    yPercent: -40, autoAlpha: 0, ease: 'none',
    scrollTrigger: { trigger: '.hx-wrap', start: 'top top', end: () => `+=${innerHeight * 0.45}`, scrub: true },
  });

  const over = { trigger: '.st', start: 'top bottom', end: 'top top', scrub: true };
  gsap.fromTo('.st',
    { clipPath: 'polygon(0% 55vh, 100% 0vh, 100% 100%, 0% 100%)' },
    { clipPath: 'polygon(0% 0vh, 100% 0vh, 100% 100%, 0% 100%)', ease: 'none', scrollTrigger: over });
  gsap.to('.hx-in', { scale: 0.9, autoAlpha: 0.45, ease: 'none', scrollTrigger: over });
  ScrollTrigger.refresh();
}

function sectionMotion() {
  // headings rise out of line masks
  document.querySelectorAll('[data-split]').forEach((el) => {
    const s = SplitText.create(el, { type: 'lines', mask: 'lines' });
    gsap.from(s.lines, {
      yPercent: 105, duration: 1.1, stagger: 0.08, ease: 'c-expo',
      scrollTrigger: { trigger: el, start: 'top 88%', once: true },
    });
  });

  // the statement lights up word by word as it is read
  document.querySelectorAll('[data-words]').forEach((el) => {
    const s = SplitText.create(el, { type: 'words' });
    gsap.fromTo(s.words, { opacity: 0.14 }, {
      opacity: 1, stagger: 0.05, ease: 'none',
      scrollTrigger: { trigger: el, start: 'top 82%', end: 'bottom 50%', scrub: true },
    });
  });

  // everything else fades up as it arrives
  gsap.set('[data-rv]', { y: 40, autoAlpha: 0 });
  ScrollTrigger.batch('[data-rv]', {
    start: 'top 90%',
    once: true,
    onEnter: (els) => gsap.to(els, { y: 0, autoAlpha: 1, duration: 1, stagger: 0.08, ease: 'c-out', overwrite: true }),
  });

  // industry panels: each one covers the last, which sinks back as it goes
  const panels = gsap.utils.toArray('.sg-panel');
  panels.forEach((p, i) => {
    gsap.from(p.querySelectorAll('.sg-cap > *'), {
      y: 50, autoAlpha: 0, duration: 1, stagger: 0.07, ease: 'c-out',
      scrollTrigger: { trigger: p, start: 'top 55%', once: true },
    });
    if (i < panels.length - 1) {
      gsap.to(p.querySelector('.sg-in'), {
        scale: 0.92, autoAlpha: 0.3, ease: 'none',
        scrollTrigger: { trigger: panels[i + 1], start: 'top bottom', end: 'top top', scrub: true },
      });
    }
  });

  // the oversized footer wordmark drifts up into place
  gsap.from('.ft-mark', { yPercent: 40, ease: 'none', scrollTrigger: { trigger: '.ft', start: 'top bottom', end: 'bottom bottom', scrub: true } });
}

/* Each industry panel draws its own workflow: five steps from the panel's data-flow, wired top to bottom,
   with packets running along the wire. */
function drawFlows() {
  document.querySelectorAll('.sg-panel').forEach((panel, pi) => {
    const svg = panel.querySelector('.sg-viz');
    const steps = panel.dataset.flow.split('|');
    const el = (tag, attrs, parent = svg, text) => {
      const n = document.createElementNS(NS, tag);
      for (const k in attrs) n.setAttribute(k, attrs[k]);
      if (text !== undefined) n.textContent = text;
      parent.appendChild(n);
      return n;
    };
    const defs = el('defs', {});
    const pat = el('pattern', { id: `dots${pi}`, width: 40, height: 40, patternUnits: 'userSpaceOnUse' }, defs);
    el('circle', { class: 'dot', cx: 2, cy: 2, r: 1.6 }, pat);
    el('rect', { x: 0, y: 0, width: 1600, height: 900, fill: `url(#dots${pi})` });
    // phones crop the slice to the middle of the drawing, so the flow moves to the centre and up above the caption
    const narrow = innerWidth < 900;
    const cx = narrow ? 800 : 1150;
    const cy = narrow ? 300 : 460;
    [190, 300, 410].forEach((r) => el('circle', { class: 'ring', cx, cy, r }));

    // zig-zag down the right half; alternate panels mirror the zig-zag
    const flip = pi % 2 ? -1 : 1;
    const pts = steps.map((_, i) => ({
      x: cx + flip * (i % 2 ? 1 : -1) * (narrow ? 50 : 160) + (i === 2 && !narrow ? flip * -40 : 0),
      y: narrow ? 110 + i * 88 : 170 + i * 142,
    }));
    const d = pts.map((p, i) => {
      if (!i) return `M${p.x} ${p.y}`;
      const a = pts[i - 1];
      const my = (a.y + p.y) / 2;
      return `C${a.x} ${my} ${p.x} ${my} ${p.x} ${p.y}`;
    }).join(' ');
    el('path', { class: 'flow', d });
    if (!reduce) {
      [0, 2.6].forEach((delay) => {
        const pk = el('circle', { class: 'pk', r: 7 });
        el('animateMotion', { dur: '5.2s', repeatCount: 'indefinite', path: d, begin: `-${delay}s` }, pk);
      });
    }
    pts.forEach((p, i) => {
      const w = steps[i].length * 14 + 74;
      const g = el('g', { class: 'node', transform: `translate(${p.x - w / 2} ${p.y - 28})` });
      el('rect', { width: w, height: 56, rx: 28 }, g);
      el('circle', { cx: 28, cy: 28, r: 6 }, g);
      el('text', { x: 46, y: 36 }, g, steps[i]);
    });
  });
}

function initMenu() {
  const btn = document.querySelector('.nv-menu');
  const menu = document.getElementById('menu');
  const label = btn.querySelector('span');
  const set = (open) => {
    root.classList.toggle('menu-open', open);
    btn.setAttribute('aria-expanded', String(open));
    label.textContent = open ? 'Close' : 'Menu';
    open ? pauseScroll() : resumeScroll();
    if (open) menu.querySelector('a').focus({ preventScroll: true });
  };
  btn.addEventListener('click', () => set(!root.classList.contains('menu-open')));
  menu.addEventListener('click', (e) => { if (e.target.closest('a')) set(false); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && root.classList.contains('menu-open')) { set(false); btn.focus(); } });
}
