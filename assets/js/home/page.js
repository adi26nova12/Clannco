/* Automation pages (the industry panel is the hero) and the terms page; both share the homepage's motion. */
import { createLenis, initAnchors } from '../core/scroll.js';
import { sectionMotion, initMenu } from './sections.js';
import { initTrail } from './trail.js';
import { initThread } from './thread-mount.js';

const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
if (!reduce) createLenis();
initAnchors();
initMenu();
initThread(); // sets the section height, so it runs before any scroll trigger is made
initTrail();

document.fonts.ready.then(() => {
  if (!reduce) sectionMotion();
  document.documentElement.classList.add('ready');
  window.__clanncoReady = true;
});

// terms page: the contents list marks the section being read
const toc = [...document.querySelectorAll('.lg-toc a')];
if (toc.length) {
  const seen = new IntersectionObserver((es) => es.forEach((e) => {
    if (e.isIntersecting) toc.forEach((a) => a.classList.toggle('cur', a.hash === `#${e.target.id}`));
  }), { rootMargin: '-25% 0px -70% 0px' });
  document.querySelectorAll('.lg-body section').forEach((s) => seen.observe(s));
}
