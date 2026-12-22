/* Section behaviour shared by the homepage and the automation pages: heading reveals, fade-ups and the full-screen menu. */
import { gsap, ScrollTrigger, SplitText } from '../core/gsap-setup.js';
import { pauseScroll, resumeScroll } from '../core/scroll.js';

const root = document.documentElement;
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

export function sectionMotion() {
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

  // automation page heroes: the copy rises in once
  gsap.from('.vp-hero .sg-cap > *', { y: 50, autoAlpha: 0, duration: 1, stagger: 0.07, ease: 'c-out' });

  // the oversized footer wordmark drifts up into place
  gsap.from('.ft-mark', { yPercent: 40, ease: 'none', scrollTrigger: { trigger: '.ft', start: 'top bottom', end: 'bottom bottom', scrub: true } });
}

export function initMenu() {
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
