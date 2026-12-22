/* Pixel dust on one fixed canvas (difference blend, so it reads on dark and light areas alike).
   - Moving the mouse leaves a trail: tiny square dots scatter around the recent path, drift and fade.
   - Clicking sends out a shockwave: a sharp front of dots races away from the click, slowing as it goes, with a
     weaker echo behind it. Debris is thrown outward, and trail dots are knocked away as the front passes.
   Mouse/trackpad only; skipped for touch and reduced motion. The loop sleeps when nothing is on screen. */
export function initTrail() {
  if (!matchMedia('(pointer: fine)').matches || matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const cv = document.createElement('canvas');
  cv.className = 'trail';
  cv.setAttribute('aria-hidden', 'true');
  document.body.appendChild(cv);
  // Dots are written straight into one half-resolution pixel buffer and uploaded once per frame: thousands of
  // separate fillRect calls stalled the first frames of a wave. CSS scales it up with hard pixel edges.
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  const PX = 2;
  let buf, px, bw, bh;
  const CELL = 3;            // dots snap to a 3px grid, like the reference's pixel field
  const MAX = 4200;
  let w = 0, h = 0;
  const dots = [];           // trail dots: free particles
  const waves = [];          // shockwaves: { x, y, t, r }
  let last = null, running = false, prev = 0;

  function size() {
    w = innerWidth; h = innerHeight;
    bw = cv.width = Math.ceil(w / PX); bh = cv.height = Math.ceil(h / PX);
    buf = ctx.createImageData(bw, bh);
    px = new Uint32Array(buf.data.buffer);
  }
  size();
  addEventListener('resize', size);

  // white dot, n×n buffer pixels, brightest value wins (little-endian ABGR)
  function dot(x, y, a, n) {
    const v = ((Math.min(1, a) * 255) << 24 | 0xffffff) >>> 0;
    const x0 = Math.round(x / PX), y0 = Math.round(y / PX);
    for (let yy = y0; yy < y0 + n; yy++) {
      if (yy < 0 || yy >= bh) continue;
      for (let xx = x0; xx < x0 + n; xx++) if (xx >= 0 && xx < bw && px[yy * bw + xx] < v) px[yy * bw + xx] = v;
    }
  }

  const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;
  const wake = () => { if (!running) { running = true; prev = performance.now(); requestAnimationFrame(tick); } };
  const trim = () => { if (dots.length > MAX) dots.splice(0, dots.length - MAX); };

  const GLOW = 0.4;                                                     // peak brightness of a wave, 0..1
  const LIFE = 1.25;                                                    // seconds a wave lasts
  const reach = () => Math.min(760, Math.max(420, Math.hypot(w, h) * 0.42));
  const front = (t) => (t <= 0 ? 0 : 1 - Math.pow(1 - Math.min(1, t / LIFE), 3)); // fast out, then slows
  const noise = (x, y) => { const s = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453; return s - Math.floor(s); };

  addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    const x = e.clientX, y = e.clientY;
    waves.push({ x, y, t: 0, r: 0 });
    if (waves.length > 4) waves.shift();
    for (let i = 0; i < 140; i++) {                                     // debris
      const th = Math.random() * Math.PI * 2, v = 160 + Math.random() * 900;
      dots.push({ x, y, vx: Math.cos(th) * v, vy: Math.sin(th) * v, age: 0, life: 0.5 + Math.random() * 0.8, a: 0.2 + Math.random() * 0.25 });
    }
    trim();
    wake();
  }, { passive: true });

  // one ring: grid cells inside the band light up, densest right at the leading edge, thinning behind it
  function ring(cx, cy, r, band, strength) {
    if (r < 4 || strength <= 0.01) return;
    const G = CELL * 2, inner = Math.max(0, r - band);
    const y0 = Math.max(0, Math.ceil((cy - r) / G) * G), y1 = Math.min(h, cy + r);
    for (let y = y0; y <= y1; y += G) {
      const dy = y - cy, out = Math.sqrt(Math.max(0, r * r - dy * dy));
      const hole = Math.abs(dy) < inner ? Math.sqrt(inner * inner - dy * dy) : 0;
      for (let x = Math.max(0, Math.ceil((cx - out) / G) * G); x <= Math.min(w, cx + out); x += G) {
        const dx = x - cx;
        if (hole && Math.abs(dx) < hole) { x = Math.ceil((cx + hole) / G) * G - G; continue; } // jump the empty middle
        const k = 1 - (r - Math.hypot(dx, dy)) / band;                  // 1 at the front, 0 at the tail
        if (k <= 0 || noise(x, y) > k * k * 1.1) continue;
        dot(x, y, GLOW * strength * (0.35 + 0.65 * k), k * k * strength > 0.55 ? 2 : 1);
      }
    }
  }

  addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    const p = { x: e.clientX, y: e.clientY };
    if (!last) { last = p; return; }
    const dx = p.x - last.x, dy = p.y - last.y;
    const dist = Math.hypot(dx, dy);
    const n = Math.min(70, Math.round(dist * 0.9) + 2);
    for (let i = 0; i < n; i++) {
      const t = Math.random();
      const spread = 6 + Math.random() * 26;
      dots.push({
        x: last.x + dx * t + gauss() * spread,
        y: last.y + dy * t + gauss() * spread,
        vx: gauss() * 22 + dx * 0.25, vy: gauss() * 22 + dy * 0.25 - 4,
        age: 0, life: 0.9 + Math.random() * 1.2,
        a: 0.35 + Math.random() * 0.55,
      });
    }
    trim();
    last = p;
    wake();
  }, { passive: true });
  document.addEventListener('pointerleave', () => { last = null; });

  function tick(now) {
    const dt = Math.min(0.05, (now - prev) / 1000);
    prev = now;
    px.fill(0);

    const R = reach();
    for (let i = waves.length - 1; i >= 0; i--) {
      const s = waves[i], was = s.r;
      s.t += dt;
      if (s.t >= LIFE + 0.2) { waves.splice(i, 1); continue; }
      s.r = front(s.t) * R;
      const fade = Math.pow(Math.max(0, 1 - s.t / LIFE), 0.95);
      for (const d of dots) {                                           // the front knocks loose dots outward
        const dx = d.x - s.x, dy = d.y - s.y, q = Math.hypot(dx, dy);
        if (q > was && q <= s.r) { const f = 420 * fade / (q || 1); d.vx += dx * f; d.vy += dy * f; }
      }
      ring(s.x, s.y, s.r, 46 + 110 * front(s.t), fade);
      ring(s.x, s.y, front(s.t - 0.16) * R * 0.8, 50, fade * 0.55);     // echo
    }

    const drag = Math.exp(-3 * dt);
    for (let i = dots.length - 1; i >= 0; i--) {
      const d = dots[i];
      d.age += dt;
      if (d.age >= d.life) { dots.splice(i, 1); continue; }
      d.vx *= drag; d.vy *= drag;
      d.x += d.vx * dt; d.y += d.vy * dt;
      const k = 1 - d.age / d.life;
      dot(Math.round(d.x / CELL) * CELL, Math.round(d.y / CELL) * CELL, d.a * k * k * 0.8, 1);
    }

    ctx.putImageData(buf, 0, 0);
    if (dots.length || waves.length) requestAnimationFrame(tick);
    else { running = false; ctx.clearRect(0, 0, bw, bh); }
  }
}
