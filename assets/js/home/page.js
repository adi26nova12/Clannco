/* Automation pages: the industry panel is the hero; everything below shares the homepage's motion. */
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
