/* One gold thread through every industry. The camera follows a single glowing line that curls round one handmade
   object per industry; the line lights each workflow step as it reaches it, and each step adds a piece of the object.
   The objects are photographed-looking stages (assets/icons/<name>-1…5.webp, same camera, one part added each time)
   that tilt with the pointer and catch the thread's light, shaped by a relief map. The canvas is transparent:
   the page's own background shows through.
   Two uses: .th is the scrolling section (all industries); .th-hero is a page hero (one industry, on a loop). */
import * as THREE from '../vendor/three-0.169.0.module.min.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const LOOP = [V(-3.2, 1.7, 1.2), V(0.1, 3.05, -1.4), V(3.25, 1.1, -0.6), V(2.7, -2, 1.5), V(-1.7, -2.75, 1.7)]; // the five steps
const SIZE = 5.3;                                     // an object's width in the scene
const REST = 0.76;                                    // share of a chapter spent on the object; the rest is travel
const clamp = THREE.MathUtils.clamp, smooth = THREE.MathUtils.smoothstep;
const FOV = 35;

export function createThread(host, { chapters, frame, progress }) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.domElement.setAttribute('aria-hidden', 'true');
  host.prepend(renderer.domElement);

  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(FOV, 1, 0.5, 120);
  const n = chapters.length;

  // stations and the line through them
  const at = chapters.map((_, i) => V(i * 25, Math.sin(i * 1.9) * 5, -Math.cos(i * 1.3) * 5));
  const pts = [], mark = [];
  pts.push(at[0].clone().add(V(-17, 9, -9)), at[0].clone().add(V(-8.5, 5, -2)));
  at.forEach((p, i) => {
    mark.push(pts.length);
    LOOP.forEach((l) => pts.push(p.clone().add(l)));
    const q = at[i + 1];
    if (q) pts.push(p.clone().lerp(q, 0.28).add(V(0, -4.4, 4)), p.clone().lerp(q, 0.5).add(V(0, 8.5, 1)), p.clone().lerp(q, 0.74).add(V(0, 10, -3)));
    else pts.push(p.clone().add(V(-3.6, -5.4, 1.2)), p.clone().add(V(-3, -16, 0)));
  });
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  curve.arcLengthDivisions = 3000;
  const L = curve.getLengths(3000), arc = (k) => L[Math.round(k / (pts.length - 1) * 3000)] / L[3000];
  const stop = mark.map((m) => LOOP.map((_, k) => arc(m + k)));

  const seg = n * 220, U = { p: { value: 0 }, len: { value: L[3000] }, t: { value: 0 } };
  const tube = (r, frag, blend) => new THREE.Mesh(new THREE.TubeGeometry(curve, seg, r, 10), new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: !blend, blending: blend ? THREE.AdditiveBlending : THREE.NormalBlending,
    vertexShader: 'varying float u;varying vec3 N,E;void main(){u=uv.x;vec4 m=modelViewMatrix*vec4(position,1.);N=normalize(normalMatrix*normal);E=normalize(-m.xyz);gl_Position=projectionMatrix*m;}',
    fragmentShader: `uniform float p,len,t;varying float u;varying vec3 N,E;void main(){float f=max(dot(normalize(N),normalize(E)),0.),d=(p-u)*len,on=smoothstep(0.,.25,d),hot=exp(-max(d,0.)*.35)*on,pulse=pow(.5+.5*sin(u*len*.55-t*2.6),14.)*on;${frag}}`,
  }));
  scene.add(tube(0.05, 'vec3 c=mix(vec3(.42,.35,.2),vec3(1.,.74,.26),on);c+=vec3(1.,.9,.65)*(hot*.8+pulse*.5+on*pow(f,3.)*.45);gl_FragColor=vec4(c,mix(.55,1.,on));', false));
  scene.add(tube(0.42, 'float a=pow(f,3.2)*on*(.2+hot*.5+pulse*.16);gl_FragColor=vec4(vec3(1.,.62,.16)*a,a);', true));

  const glowTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,.42)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c);
  })();
  const glow = (color, s, o) => { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, opacity: o, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending })); m.scale.setScalar(s); scene.add(m); return m; };
  const head = glow(0xffc95a, 1.9, 0.95);
  head.material.depthTest = false; head.renderOrder = 5;

  const spark = { value: new THREE.Vector3() };          // the thread's tip, lighting the objects as it passes
  const plane = new THREE.PlaneGeometry(SIZE, SIZE, 44, 44);
  const stageMat = (relief) => new THREE.ShaderMaterial({
    uniforms: { map: { value: null }, relief, spark, o: { value: 0 } }, transparent: true,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,      // textures are premultiplied
    vertexShader: `uniform sampler2D relief;varying vec2 q;varying vec3 W;varying mat3 R;
      void main(){q=uv;vec3 p=position;p.z+=(texture2D(relief,uv).r-.5)*.3;vec4 w=modelMatrix*vec4(p,1.);W=w.xyz;R=mat3(modelMatrix);gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader: `uniform sampler2D map,relief;uniform vec3 spark;uniform float o;varying vec2 q;varying vec3 W;varying mat3 R;
      void main(){vec4 c=texture2D(map,q);if(c.a<.01)discard;float e=.02,h=texture2D(relief,q).r;
        vec3 N=normalize(R*vec3((h-texture2D(relief,q+vec2(e,0.)).r)*9.,(h-texture2D(relief,q+vec2(0.,e)).r)*9.,1.)),L=spark-W;float d=length(L);
        float l=max(dot(N,L/d)+.25,0.)*1.7/(1.+d*d*.5);gl_FragColor=vec4(c.rgb*(.94+l*vec3(1.,.72,.34)),c.a)*o;}`,
  });

  let uploads = Promise.resolve();
  async function texture(url) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${url}: ${res.status}`);
    const t = new THREE.Texture(await createImageBitmap(await res.blob(), { premultiplyAlpha: 'premultiply', imageOrientation: 'flipY' }));
    t.flipY = false; t.anisotropy = 4; t.needsUpdate = true;
    // upload ahead of time, one picture per frame, so nothing stalls when it first shows
    await (uploads = uploads.then(() => new Promise((r) => requestAnimationFrame(() => { renderer.initTexture(t); r(); }))));
    return t;
  }

  const objs = chapters.map((c, i) => {
    const o = new THREE.Group(); o.position.copy(at[i]); scene.add(o);
    const shade = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0x000000, opacity: 0.55, transparent: true, depthWrite: false }));
    shade.scale.set(SIZE * 1.5, SIZE * 1.35, 1); shade.position.set(0.25, -0.5, -1.6); shade.renderOrder = -1; o.add(shade);
    const relief = { value: null };
    const layers = c.steps.map((_, m) => { const l = new THREE.Mesh(plane, stageMat(relief)); l.renderOrder = m * 0.1; l.visible = false; l.frustumCulled = false; o.add(l); return l; });
    const dots = LOOP.map((l) => { const s = glow(0xffd98a, 0.5, 0); s.position.copy(at[i]).add(l); return s; });
    return { o, layers, relief, dots, shade, asked: false, ready: false, show: 0, grow: [1, 0, 0, 0, 0] };
  });
  // pictures arrive one industry ahead of the visitor
  function fetchObject(k) {
    const ob = objs[k];
    if (!ob || ob.asked) return;
    ob.asked = true;
    const base = `/assets/icons/${chapters[k].obj}`;
    Promise.all([texture(`${base}-relief.webp`), ...ob.layers.map((_, m) => texture(`${base}-${m + 1}.webp`))])
      .then(([rel, ...maps]) => { ob.relief.value = rel; maps.forEach((t, m) => { ob.layers[m].material.uniforms.map.value = t; }); ob.ready = true; })
      .catch((err) => console.warn('Industry picture unavailable', err));
  }

  // dust drifting along the way
  const D = 150 * n, dp = new Float32Array(D * 3);
  for (let i = 0; i < D; i++) dp.set([-14 + Math.random() * (n * 25 + 4), -13 + Math.random() * 26, -18 + Math.random() * 28], i * 3);
  const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(dp, 3));
  const dust = new THREE.Points(dg, new THREE.PointsMaterial({ map: glowTex, color: 0xffdca0, size: 0.15, transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending }));
  scene.add(dust);

  // callouts pinned to the thread
  const pins = document.createElement('div'); pins.className = 'th-pins'; pins.setAttribute('aria-hidden', 'true'); host.append(pins);
  const tags = chapters.map((c) => c.steps.map((s) => { const e = document.createElement('span'); e.textContent = s; pins.append(e); return e; }));

  let w = 0, h = 0, dist = 15, mx = 0, my = 0, tx = 0, ty = 0, cur = null, last = 0;
  function size() {
    w = host.clientWidth; h = host.clientHeight; if (!w || !h) return;
    const f = frame(w, h);
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, w < 900 ? 1.75 : 1.5)); renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.setViewOffset(w, h, (0.5 - f.x) * w, (0.5 - f.y) * h, w, h);
    const k = 2 * Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    dist = Math.max(f.tall / k, f.wide / (k * camera.aspect));
  }
  new ResizeObserver(size).observe(host); size();
  addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') { tx = e.clientX / innerWidth - 0.5; ty = e.clientY / innerHeight - 0.5; } }, { passive: true });

  const look = V(0, 0, 0), v = V(0, 0, 0), bell = (x) => x * x * (3 - 2 * x);
  function render(ms) {
    if (!w) return;
    const dt = Math.min(0.05, (ms - last) / 1000 || 0.016); last = ms;
    const t = ms / 1000, want = progress(t), ease = 1 - Math.exp(-dt * 5.5);
    cur = cur === null || Math.abs(want - cur) > 1.6 ? want : cur + (want - cur) * ease;
    mx += (tx - mx) * ease * 0.6; my += (ty - my) * ease * 0.6;

    const i = clamp(Math.floor(cur), 0, n - 1), u = clamp(cur - i, 0, 1);
    const go = i < n - 1 ? bell(clamp((u - REST) / (1 - REST), 0, 1)) : 0, j = Math.min(n - 1, i + 1);
    const inn = clamp(u / REST, 0, 1), sway = go > 0 ? Math.sin(go * Math.PI) : 0;

    // thread tip: step to step while resting, then on to the next object
    const s = stop[i], x = Math.min(3.999, inn * 5 - 0.5), a = Math.floor(Math.max(0, x));
    let tip = x < 0 ? s[0] - (s[1] - s[0]) * -x * 1.2 : s[a] + (s[a + 1] - s[a]) * (x - a);
    if (go > 0) tip = s[4] + (stop[j][0] - (stop[j][1] - stop[j][0]) * 0.6 - s[4]) * go;
    else if (inn >= 0.9 && i === n - 1) tip = s[4] + (1 - s[4]) * smooth(inn, 0.9, 1);
    U.p.value = tip; U.t.value = t;
    curve.getPointAt(clamp(tip, 0, 1), head.position); spark.value.copy(head.position);
    head.scale.setScalar(1.7 + Math.sin(t * 7) * 0.18);

    // camera
    look.lerpVectors(at[i], at[j], go);
    const az = -0.24 + inn * 0.42 - go * 0.42 + mx * 0.3, el = 0.13 + my * -0.16 + sway * 0.12, d = dist * (1 + sway * 0.22);
    camera.position.set(look.x + Math.sin(az) * Math.cos(el) * d, look.y + Math.sin(el) * d, look.z + Math.cos(az) * Math.cos(el) * d);
    camera.up.set(Math.sin(sway * 0.16), 1, 0); camera.lookAt(look);
    fetchObject(i); fetchObject(i + 1); if (inn < 0.5) fetchObject(i - 1);

    // objects assemble as their steps light up
    objs.forEach((ob, k) => {
      const live = k === i || k === j;
      ob.o.visible = live;
      if (!live) { ob.dots.forEach((q) => { q.visible = false; }); return; }
      ob.show += ((ob.ready ? 1 : 0) - ob.show) * (1 - Math.exp(-dt * 7));
      ob.o.rotation.y = Math.sin(t * 0.45 + k) * 0.13 + mx * 0.5 + (k === i ? (inn - 0.5) * 0.3 : -0.15);
      ob.o.rotation.x = Math.sin(t * 0.6 + k) * 0.03 + my * 0.3; ob.o.position.y = at[k].y + Math.sin(t * 0.9 + k) * 0.1;
      let kick = 0;
      ob.layers.forEach((_, m) => {
        const on = m === 0 || tip >= stop[k][m] - 0.0004 ? 1 : 0;
        ob.grow[m] = clamp(ob.grow[m] + (on ? dt : -dt) * 3.2, 0, 1);
        if (m && on) kick += Math.sin(ob.grow[m] * Math.PI) * 0.045;     // a small jolt as a part lands
      });
      ob.o.scale.setScalar((0.92 + ob.show * 0.08) * (1 + kick)); ob.shade.material.opacity = 0.55 * ob.show;
      ob.layers.forEach((l, m) => {
        const hidden = m < 4 && ob.grow[m + 1] >= 1;                      // the next stage covers this one completely
        const a = bell(ob.grow[m]) * ob.show;
        l.visible = ob.ready && !hidden && a > 0.003; l.material.depthWrite = a > 0.99; l.material.uniforms.o.value = a;
      });
      ob.dots.forEach((q, m) => {
        const lit = tip >= stop[k][m] - 0.0004; q.visible = true;
        q.material.opacity += ((lit ? 1 : 0.28) - q.material.opacity) * ease; q.scale.setScalar(lit ? 0.62 : 0.34);
        const tag = tags[k][m], show = k === i ? 1 - smooth(go, 0, 0.3) : smooth(go, 0.8, 1);
        v.copy(q.position).project(camera);
        const px = clamp((v.x + 1) / 2 * w, tag.offsetWidth / 2 + 10, w - tag.offsetWidth / 2 - 10), py = (1 - v.y) / 2 * h;
        tag.style.transform = `translate(-50%,${m === 3 || m === 4 ? '60%' : '-160%'}) translate(${px.toFixed(1)}px,${py.toFixed(1)}px)`;
        tag.style.opacity = show; tag.classList.toggle('lit', lit);
      });
    });
    tags.forEach((g, k) => { if (k !== i && k !== j) g.forEach((e) => { e.style.opacity = 0; }); });
    dust.position.y = Math.sin(t * 0.12) * 0.8;
    renderer.render(scene, camera);
    return cur;
  }
  return { render, compile: () => renderer.compile(scene, camera) };
}
