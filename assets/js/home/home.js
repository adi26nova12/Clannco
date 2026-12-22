/* Homepage. The laptop opens on arrival and stays as the hero; scrolling closes it and the next section slides
   over it on a diagonal mask (after Preymaker's mask transitions). Industry panels stack full-bleed, headings
   rise out of line masks, and the long statement lights up word by word as it is read.
   Without GSAP the page is plain and fully visible (the head script removes .js after 3s). */
import { gsap, ScrollTrigger, SplitText } from '../core/gsap-setup.js';
import { createLenis, initAnchors, pauseScroll, resumeScroll } from '../core/scroll.js';
import { createLaptop } from './laptop.js';
import { initTrail } from './trail.js';
import { initThread } from './thread-mount.js';
import { initWheel } from './wheel.js';
import { sectionMotion, initMenu } from './sections.js';

const root = document.documentElement;
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

if (!reduce) createLenis();
initAnchors();
initMenu();
initThread(); // sets the section height, so it runs before any scroll trigger is made
initTrail();
initWheel(); // before start(): it sets the section's height, which every scroll trigger below depends on

document.fonts.ready.then(start);

function start() {
  const hero = document.querySelector('.hx');
  const laptop = createLaptop(hero);
  const h1 = SplitText.create('.hx-copy h1', { type: 'lines', mask: 'lines' });
  const side = document.querySelector('.hx-side');
  const nav = document.querySelector('.nv');

  if (reduce) {
    laptop.setOpen({ film: false });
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
    invalidateOnRefresh: true,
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
