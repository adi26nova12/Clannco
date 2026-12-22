/* The homepage laptop: a rendered film of a real-looking laptop opening, stored as cut-out frames
   (assets/laptop/f00…f55.webp) so it sits on the page's own background and can be played, eased and scrubbed.
   It opens on arrival, runs the Clannco system on its screen in a loop, and closes as the visitor scrolls past.
   The screen's figures are illustrative and the screen says so ("Sample data"). */
import { gsap, SplitText } from '../core/gsap-setup.js';

const NS = 'http://www.w3.org/2000/svg';
const FRAMES = 56, LAST = FRAMES - 1;
const SCREEN = [[270, 106], [1171, 106], [1181, 677], [260, 677]];      // the display's corners in the 1440×1080 still
const NARROW = window.matchMedia('(max-width: 900px)').matches;

export function createLaptop(root) {
  const q = (s) => root.querySelector(s);
  const stage = q('.lp'), film = q('.lp-in'), cv = q('.lp-cv'), still2k = q('.lp-open');
  const glow = q('.lp-glow'), spill = q('.lp-spill');
  const screen = q('.lt-screen'), ui = q('.lt-ui'), power = q('.lt-power');
  const { A, B, sceneA, sceneB } = buildScenes(q('.lt-viz'));
  const terrain = buildTerrain(q('.lt-terrain'));
  const split = SplitText.create(q('.lt-title'), { type: 'chars' });

  // ---------- the film ----------
  const ctx = cv.getContext('2d');
  const shots = new Array(FRAMES), film0 = { f: 0 };
  let shown = -1;
  if (NARROW) { cv.width = 834; cv.height = 626; }
  function draw() {
    const want = Math.round(film0.f);
    let i = want;                                                        // nearest frame that has arrived
    for (let d = 0; d < FRAMES && !shots[i]; d++) i = shots[want - d] ? want - d : shots[want + d] ? want + d : i;
    if (!shots[i] || i === shown) return;
    shown = i;
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.drawImage(shots[i], 0, 0, cv.width, cv.height);
  }
  const load = async (i) => {
    const r = await fetch(`/assets/laptop/f${String(i).padStart(2, '0')}.webp`);
    if (!r.ok) throw new Error(`laptop frame ${i}: ${r.status}`);
    const b = await r.blob();
    shots[i] = await (NARROW ? createImageBitmap(b, { resizeWidth: 834, resizeHeight: 626 }) : createImageBitmap(b));
    draw();
  };
  const first = () => load(0).catch(() => {});
  const rest = () => Promise.allSettled(Array.from({ length: LAST }, (_, k) => load(k + 1)));

  // map the flat screen onto the display's four corners
  function fit() {
    const k = stage.offsetWidth / 1440, w = screen.offsetWidth, h = screen.offsetHeight;
    if (w && h) screen.style.transform = homography(w, h, SCREEN.map(([x, y]) => [x * k, y * k]));
  }
  gsap.set(screen, { left: 0, top: 0 });                                  // the stylesheet's plain position is for no-JS
  new ResizeObserver(fit).observe(stage);
  fit();

  // from its resting place to the middle of the window
  const toCentre = () => (NARROW ? 0 : innerWidth / 2 - (stage.offsetLeft + stage.offsetWidth / 2));

  // ---------- the screen loops two scenes for as long as the lid is up ----------
  let loop = null;
  function play() {
    terrain.play();
    if (!loop) {
      loop = gsap.timeline({ repeat: -1 })
        .add(sceneA())
        .to(A, { opacity: 0, duration: 0.45 })
        .add(sceneB())
        .to(B, { opacity: 0, duration: 0.45 });
    }
    loop.play();
  }
  const pause = () => { terrain.pause(); if (loop) loop.pause(); };

  // ---------- arrival: a closed laptop surfaces from the dark, opens, slides aside for the headline and powers on ----------
  function intro({ onReveal } = {}) {
    gsap.set([still2k, glow, spill, screen], { opacity: 0 });
    gsap.set(power, { opacity: 1 });
    gsap.set(film, { x: toCentre(), y: NARROW ? 0 : -innerHeight * 0.13, scale: NARROW ? 1 : 1.12, opacity: 0, filter: 'brightness(0.15)' });
    gsap.set(split.chars, { yPercent: 110, opacity: 0 });

    const tl = gsap.timeline({ paused: true, defaults: { ease: 'power3.out' } })
      .to(film, { opacity: 1, filter: 'brightness(1)', duration: 1.1, ease: 'power2.inOut' }, 0)
      .addLabel('lift', 0.75)
      .to(film0, { f: LAST, duration: 2.5, ease: 'power2.inOut', onUpdate: draw }, 'lift')
      .to(film, { x: 0, y: 0, scale: 1, duration: 2.1, ease: 'power3.inOut' }, 'lift+=0.55')
      .set(film, { clearProps: 'filter' }, 'lift+=0.6')
      .to(still2k, { opacity: 1, duration: 0.3, ease: 'none' }, 'lift+=2.3')
      .to(cv, { opacity: 0, duration: 0.2, ease: 'none' }, 'lift+=2.6')
      .to(screen, { opacity: 1, duration: 0.2, ease: 'none' }, 'lift+=2.35')
      .to(power, { opacity: 0, duration: 0.45, ease: 'power1.in' }, 'lift+=2.5')
      .fromTo(ui, { filter: 'brightness(2.4)' }, { filter: 'brightness(1)', duration: 0.9, clearProps: 'filter' }, '<')
      .to([glow, spill], { opacity: 1, duration: 1 }, '<')
      .to(split.chars, { yPercent: 0, opacity: 1, duration: 0.6, stagger: 0.02 }, 'lift+=2.65')
      .call(() => onReveal && onReveal(), null, 'lift+=1.7')
      .call(play, null, 'lift+=3');
    // the closed laptop appears as soon as its frame is in; the lid waits for the rest of the film, 3.5s at most
    let ready = false;
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    tl.call(() => { if (!ready) tl.pause(); }, null, 'lift-=0.01');
    const begun = Promise.race([first(), wait(1500)]).then(() => { tl.play(); }); // braces: a returned timeline is a thenable that waits for its end
    Promise.race([Promise.all([begun, rest()]), wait(3500)]).then(() => { ready = true; tl.play(); });
    return tl;
  }

  // already open: a reload mid-page, or reduced motion
  function setOpen({ film: wanted = true } = {}) {
    film0.f = LAST;
    if (wanted) { first(); rest(); }
    gsap.set([cv, power], { opacity: 0 });
    gsap.set([glow, spill], { opacity: 1 });
  }

  // ---------- leaving: the picture collapses like a CRT, then the film runs backwards and the laptop drifts to the middle ----------
  // A paused timeline of duration 1, driven by scroll progress.
  function closeTimeline() {
    return gsap.timeline({ paused: true, defaults: { ease: 'none' } })
      .fromTo(ui, { scaleY: 1, scaleX: 1, filter: 'brightness(1)' }, { scaleY: 0.012, filter: 'brightness(4)', duration: 0.12, ease: 'power2.in' }, 0.06)
      .to(ui, { scaleX: 0, duration: 0.06, ease: 'power2.in' }, 0.18)
      .fromTo([glow, spill], { opacity: 1 }, { opacity: 0, duration: 0.12 }, 0.1)
      .fromTo(power, { opacity: 0 }, { opacity: 1, duration: 0.02 }, 0.22)
      .fromTo(cv, { opacity: 0 }, { opacity: 1, duration: 0.02 }, 0.23)
      .fromTo([still2k, screen], { opacity: 1 }, { opacity: 0, duration: 0.04 }, 0.25)
      .fromTo(film0, { f: LAST }, { f: 0, duration: 0.65, onUpdate: draw }, 0.28)
      .fromTo(film, { x: 0, scale: 1 }, { x: toCentre, scale: NARROW ? 1 : 1.06, duration: 0.86, ease: 'power1.inOut' }, 0.14)
      .fromTo(film, { y: 0 }, { y: () => -innerHeight * (NARROW ? 0.02 : 0.16), duration: 0.55, ease: 'power1.inOut' }, 0.45)   // rises once the lid is coming down, so it clears the menu;
  }

  // cursor parallax on fine pointers
  function enableTilt() {
    if (!matchMedia('(pointer: fine)').matches) return;
    const rx = gsap.quickTo(stage, 'rotationX', { duration: 1, ease: 'power3.out' });
    const ry = gsap.quickTo(stage, 'rotationY', { duration: 1, ease: 'power3.out' });
    addEventListener('pointermove', (e) => {
      ry((e.clientX / innerWidth - 0.5) * 5);
      rx((e.clientY / innerHeight - 0.5) * -3);
    }, { passive: true });
  }

  // reduced motion: a still frame of the results scene
  function still() {
    split.revert();
    sceneB().progress(1).pause();
  }

  return { intro, setOpen, closeTimeline, play, pause, enableTilt, still };
}

/* CSS matrix3d that carries a w×h box onto four points (top left, top right, bottom right, bottom left) */
function homography(w, h, [[x0, y0], [x1, y1], [x2, y2], [x3, y3]]) {
  const dx1 = x1 - x2, dx2 = x3 - x2, sx = x0 - x1 + x2 - x3, dy1 = y1 - y2, dy2 = y3 - y2, sy = y0 - y1 + y2 - y3;
  const det = dx1 * dy2 - dx2 * dy1, g = (sx * dy2 - dx2 * sy) / det, k = (dx1 * sy - sx * dy1) / det;
  const m = [(x1 - x0 + g * x1) / w, (y1 - y0 + g * y1) / w, 0, g / w, (x3 - x0 + k * x3) / h, (y3 - y0 + k * y3) / h, 0, k / h, 0, 0, 1, 0, x0, y0, 0, 1];
  return `matrix3d(${m.map((v) => v.toFixed(8)).join(',')})`;
}

/* The screen's backdrop: a field of points rolling away in perspective like a lit landscape, gently
   undulating. It gives the screen the depth and texture of a photograph behind the charts. */
function buildTerrain(svg) {
  const COLS = 46;
  const ROWS = 22;
  const pts = [];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const n = document.createElementNS(NS, 'circle');
      svg.appendChild(n);
      pts.push({ n, r, c });
    }
  }
  const draw = (t) => {
    for (const p of pts) {
      const z = 1 + p.r * 0.32;                         // depth: row 0 is nearest
      const u = (p.c / (COLS - 1) - 0.5) * 2;           // -1..1 across
      const h = Math.sin(u * 3.1 + t * 0.6 + p.r * 0.45) * 0.5 + Math.cos(u * 1.7 - t * 0.4 + p.r * 0.25) * 0.5;
      const x = 800 + (u * 1500) / z;
      const y = 360 + 720 / z - (h * 150) / z;
      p.n.setAttribute('cx', x.toFixed(1));
      p.n.setAttribute('cy', y.toFixed(1));
      p.n.setAttribute('r', (6 / z + 0.7).toFixed(2));
      p.n.setAttribute('opacity', (Math.max(0.08, 1 - p.r * 0.032) * (0.6 + h * 0.4)).toFixed(2));
    }
  };
  draw(0);
  let t = 0;
  const tick = (_, dt) => { t += dt / 1000; draw(t); };
  let on = false;
  return {
    play() { if (!on) { on = true; gsap.ticker.add(tick); } },
    pause() { if (on) { on = false; gsap.ticker.remove(tick); } },
  };
}

/* The two screen scenes, drawn into the screen's SVG (viewBox 1600x1000). Each factory returns a timeline that
   sets its own start state, so the loop can replay it forever. Single brass series per chart; the "before"
   reference is a labelled gray dash. */
function buildScenes(svg) {
  const el = (tag, attrs = {}, parent = svg, text) => {
    const n = document.createElementNS(NS, tag);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    if (text !== undefined) n.textContent = text;
    parent.appendChild(n);
    return n;
  };

  // ---- scene A: a lead travels through the system ----
  const A = el('g', { opacity: 0 });
  const nodes = [
    { x: 250, y: 600, k: 'Capture', t: 'WhatsApp enquiry' },
    { x: 560, y: 830, k: 'Qualify', t: 'AI lead score' },
    { x: 840, y: 600, k: 'Record', t: 'CRM contact' },
    { x: 1120, y: 830, k: 'Book', t: 'Booking confirmed' },
    { x: 1370, y: 570, k: 'Follow up', t: 'Reminder sent' },
  ];
  const wires = [];
  for (let i = 0; i < nodes.length - 1; i++) {
    const a = nodes[i];
    const b = nodes[i + 1];
    const mx = (a.x + b.x) / 2;
    wires.push(el('path', { class: 'wire', d: `M${a.x} ${a.y} C${mx} ${a.y} ${mx} ${b.y} ${b.x} ${b.y}` }, A));
  }
  const packet = el('circle', { class: 'packet', r: 9, cx: nodes[0].x, cy: nodes[0].y, opacity: 0 }, A);
  // the outer <g> holds the position; GSAP animates the inner one, so its transforms never replace the placement
  const cards = nodes.map((n) => {
    const pos = el('g', { transform: `translate(${n.x - 165} ${n.y - 54})` }, A);
    const g = el('g', { class: 'node' }, pos);
    el('rect', { width: 330, height: 108, rx: 10 }, g);
    el('text', { class: 'k', x: 22, y: 40 }, g, n.k.toUpperCase());
    n.label = el('text', { class: 't', x: 22, y: 82 }, g, n.t);
    return g;
  });

  function sceneA() {
    const tl = gsap.timeline({ defaults: { ease: 'power2.inOut' } });
    tl.call(() => {
      cards.forEach((c) => c.classList.remove('on'));
      nodes[1].label.textContent = nodes[1].t;
    });
    wires.forEach((w) => {
      const len = w.getTotalLength();
      tl.set(w, { strokeDasharray: len, strokeDashoffset: len }, 0);
    });
    tl.set(packet, { opacity: 0, attr: { cx: nodes[0].x, cy: nodes[0].y } }, 0)
      .fromTo(A, { opacity: 0 }, { opacity: 1, duration: 0.4 }, 0)
      .fromTo(cards, { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.5, stagger: 0.08, ease: 'power3.out' }, 0)
      .set(packet, { opacity: 1 });
    wires.forEach((w, i) => {
      const len = w.getTotalLength();
      const p = { t: 0 };
      tl.call(() => cards[i].classList.add('on'))
        .to(w, { strokeDashoffset: 0, duration: 0.5 }, '>')
        .fromTo(p, { t: 0 }, {
          t: 1, duration: 0.5,
          onUpdate: () => {
            const pt = w.getPointAtLength(p.t * len);
            packet.setAttribute('cx', pt.x);
            packet.setAttribute('cy', pt.y);
          },
        }, '<');
      if (i === 0) {
        const s = { v: 0 };
        tl.fromTo(s, { v: 0 }, { v: 87, duration: 0.55, ease: 'power1.out', onUpdate: () => { nodes[1].label.textContent = `Lead score ${Math.round(s.v)}`; } }, '>');
      }
    });
    tl.call(() => cards[cards.length - 1].classList.add('on')).to(packet, { opacity: 0, duration: 0.3 }).to({}, { duration: 1.4 });
    return tl;
  }

  // ---- scene B: response time falls while AI-handled enquiries climb ----
  const B = el('g', { opacity: 0 });
  const resp = [240, 205, 170, 96, 42, 14, 5, 2.2, 1.3, 0.9, 0.75, 0.68]; // minutes, weeks 1-12
  const handled = [38, 52, 61, 74, 88, 97, 112, 126, 131, 148, 163, 171]; // enquiries per week
  const L = { x0: 110, x1: 740, y0: 900, y1: 520 };
  el('text', { class: 'lab', x: L.x0, y: 488 }, B, 'AVG. RESPONSE TIME · 12 WEEKS');
  for (let i = 0; i <= 3; i++) {
    const y = L.y0 - (i * (L.y0 - L.y1)) / 3;
    el('line', { class: 'grid', x1: L.x0, x2: L.x1, y1: y, y2: y }, B);
  }
  const lx = (i) => L.x0 + (i * (L.x1 - L.x0)) / (resp.length - 1);
  const ly = (v) => L.y0 - (v / 240) * (L.y0 - L.y1);
  el('line', { class: 'base-line', x1: L.x0, x2: L.x1, y1: ly(240), y2: ly(240) }, B);
  el('text', { x: L.x1, y: ly(240) - 14, 'text-anchor': 'end', 'font-size': 20 }, B, 'BEFORE · 4 HRS');
  const line = el('path', { class: 'line', d: resp.map((v, i) => `${i ? 'L' : 'M'}${lx(i)} ${ly(v)}`).join(' ') }, B);
  const dot = el('circle', { cx: lx(11), cy: ly(resp[11]), r: 8, fill: '#E6C766', stroke: '#040806', 'stroke-width': 3 }, B);
  const respVal = el('text', { class: 'val', x: lx(11) - 6, y: ly(resp[11]) - 26, 'text-anchor': 'end', 'font-size': 64 }, B, '41s');

  const R = { x0: 880, x1: 1500, y0: 900, y1: 540 };
  el('text', { class: 'lab', x: R.x0, y: 488 }, B, 'AI-HANDLED ENQUIRIES / WEEK');
  for (let i = 0; i <= 3; i++) {
    const y = R.y0 - (i * (R.y0 - R.y1)) / 3;
    el('line', { class: 'grid', x1: R.x0, x2: R.x1, y1: y, y2: y }, B);
  }
  const step = (R.x1 - R.x0) / handled.length;
  const bw = step - 14;
  const bars = handled.map((v, i) => {
    const h = (v / 180) * (R.y0 - R.y1);
    const x = R.x0 + i * step + 7;
    const y = R.y0 - h;
    const r = 4; // rounded data-end, anchored to the baseline
    return el('path', { class: 'bar', d: `M${x} ${R.y0} V${y + r} Q${x} ${y} ${x + r} ${y} H${x + bw - r} Q${x + bw} ${y} ${x + bw} ${y + r} V${R.y0} Z` }, B);
  });
  const barVal = el('text', { class: 'val', x: R.x1, y: R.y0 - (171 / 180) * (R.y0 - R.y1) - 24, 'text-anchor': 'end', 'font-size': 64 }, B, '171');

  function sceneB() {
    const len = line.getTotalLength();
    const r = { v: 240 * 60 };
    const b = { v: 0 };
    const fmt = (s) => (s >= 3600 ? `${(s / 3600).toFixed(1)}h` : s >= 60 ? `${Math.round(s / 60)}m` : `${Math.round(s)}s`);
    return gsap.timeline({ defaults: { ease: 'power2.out' } })
      .set(line, { strokeDasharray: len, strokeDashoffset: len }, 0)
      .set(dot, { scale: 0, transformOrigin: '50% 50%' }, 0)
      .set(bars, { scaleY: 0, transformOrigin: '50% 100%' }, 0)
      .fromTo(B, { opacity: 0 }, { opacity: 1, duration: 0.4 }, 0)
      .to(line, { strokeDashoffset: 0, duration: 1.5, ease: 'power2.inOut' }, 0.1)
      .fromTo(r, { v: 240 * 60 }, { v: 41, duration: 1.5, ease: 'expo.out', onUpdate: () => { respVal.textContent = fmt(r.v); } }, '<')
      .to(dot, { scale: 1, duration: 0.4, ease: 'back.out(3)' }, '>-0.2')
      .to(bars, { scaleY: 1, duration: 0.7, stagger: 0.05, ease: 'power3.out' }, '<-1.1')
      .fromTo(b, { v: 0 }, { v: 171, duration: 1.2, onUpdate: () => { barVal.textContent = Math.round(b.v); } }, '<')
      .to({}, { duration: 2 });
  }

  return { A, B, sceneA, sceneB };
}
