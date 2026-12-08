/* The homepage laptop: a CSS 3D set (see home-v2.css) that opens on arrival, runs the Clannco system on its
   screen in a loop, and closes as the visitor scrolls past it (scrubbed, so scrolling back up reopens it).
   The screen's figures are illustrative and the screen says so ("Sample data"). */
import { gsap, SplitText } from '../core/gsap-setup.js';

const NS = 'http://www.w3.org/2000/svg';

// the lid cracks open slowly, swings, overshoots a touch and settles
window.CustomEase.create('lt-open', 'M0,0 C0.3,0.03 0.42,0.18 0.55,0.52 0.68,0.9 0.78,1.045 1,1');

const OPEN = { world: { rotationX: -4, rotationY: -16, scale: 1, y: 0 }, lid: { rotationX: 4 } };

export function createLaptop(root) {
  const q = (s) => root.querySelector(s);
  const world = q('.lt-world');
  const tilt = q('.lt-tilt');
  const lid = q('.lt-lid');
  const seam = q('.lt-seam');
  const flood = q('.hx-flood');
  const ambient = q('.hx-ambient');
  const screen = q('.lt-screen');
  const ui = q('.lt-ui');
  const power = q('.lt-power');
  const logo = q('.lt-lid-back svg');
  const { A, B, sceneA, sceneB } = buildScenes(q('.lt-viz'));
  const terrain = buildTerrain(q('.lt-terrain'));
  const split = SplitText.create(q('.lt-title'), { type: 'chars' });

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

  // ---------- arrival: camera looks down at a closed laptop, light leaks from the seam, the lid swings up ----------
  function intro({ onReveal } = {}) {
    gsap.set(world, { rotationX: -52, rotationY: -24, scale: 0.62, y: 170 });
    gsap.set(lid, { rotationX: -88 });
    gsap.set(power, { opacity: 1 });
    gsap.set([seam, flood, ambient], { opacity: 0 });
    gsap.set(logo, { opacity: 0.25 });
    gsap.set(split.chars, { yPercent: 110, opacity: 0 });

    return gsap.timeline({ defaults: { ease: 'power3.out' } })
      .to(world, { y: 50, duration: 1.5 }, 0)
      .to(logo, { opacity: 1, duration: 0.45, ease: 'power2.inOut', repeat: 1, yoyo: true }, 0.35)
      .to(seam, { opacity: 1, duration: 0.55, ease: 'power2.in' }, 0.85)
      .addLabel('lift', 1.3)
      .to(lid, { ...OPEN.lid, duration: 1.9, ease: 'lt-open' }, 'lift')
      .to(world, { ...OPEN.world, duration: 2.4, ease: 'power3.inOut' }, 'lift-=0.1')
      .to(seam, { opacity: 0, duration: 0.5, ease: 'power1.out' }, 'lift+=0.6')
      .to(flood, { opacity: 1, duration: 0.35, ease: 'power2.in' }, 'lift+=0.7')
      .to(flood, { opacity: 0, duration: 1.3, ease: 'power2.out' }, '>')
      .to(ambient, { opacity: 1, duration: 1.4 }, 'lift+=0.8')
      .to(power, { opacity: 0, duration: 0.5, ease: 'power1.in' }, 'lift+=0.75')
      .fromTo(screen, { filter: 'brightness(2.6)' }, { filter: 'brightness(1)', duration: 1, clearProps: 'filter' }, '<')
      .to(split.chars, { yPercent: 0, opacity: 1, duration: 0.6, stagger: 0.02 }, 'lift+=1.3')
      .call(() => onReveal && onReveal(), null, 'lift+=1.2')
      .call(play, null, 'lift+=2');
  }

  // already open: a reload mid-page, or reduced motion
  function setOpen() {
    gsap.set(world, OPEN.world);
    gsap.set(lid, OPEN.lid);
    gsap.set(power, { opacity: 0 });
    gsap.set(ambient, { opacity: 1 });
  }

  // ---------- leaving: the picture collapses like a CRT, the lid shuts, the camera rises ----------
  // A paused timeline of duration 1, driven by scroll progress.
  function closeTimeline() {
    return gsap.timeline({ paused: true, defaults: { ease: 'none' } })
      .fromTo(world, { ...OPEN.world }, { rotationX: -44, rotationY: -30, scale: 0.72, y: -130, duration: 1, ease: 'power1.inOut' }, 0)
      .fromTo(ui, { scaleY: 1, scaleX: 1, filter: 'brightness(1)' }, { scaleY: 0.012, filter: 'brightness(4)', duration: 0.12, ease: 'power2.in' }, 0.16)
      .to(ui, { scaleX: 0, duration: 0.07, ease: 'power2.in' }, 0.28)
      .fromTo(power, { opacity: 0 }, { opacity: 1, duration: 0.02 }, 0.34)
      .fromTo(lid, { ...OPEN.lid }, { rotationX: -88, duration: 0.5, ease: 'power2.in' }, 0.32)
      .fromTo(seam, { opacity: 0 }, { opacity: 1, duration: 0.05 }, 0.8)
      .to(seam, { opacity: 0, duration: 0.14 }, 0.86)
      .fromTo(ambient, { opacity: 1 }, { opacity: 0.25, duration: 0.5 }, 0.35);
  }

  // cursor parallax on fine pointers
  function enableTilt() {
    if (!matchMedia('(pointer: fine)').matches) return;
    const rx = gsap.quickTo(tilt, 'rotationX', { duration: 1, ease: 'power3.out' });
    const ry = gsap.quickTo(tilt, 'rotationY', { duration: 1, ease: 'power3.out' });
    addEventListener('pointermove', (e) => {
      ry((e.clientX / innerWidth - 0.5) * 6);
      rx((e.clientY / innerHeight - 0.5) * -3.5);
    }, { passive: true });
  }

  // reduced motion: a still frame of the results scene
  function still() {
    split.revert();
    sceneB().progress(1).pause();
  }

  return { intro, setOpen, closeTimeline, play, pause, enableTilt, still };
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
