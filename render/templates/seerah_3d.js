// Seerah long-form template (16:9): low-poly 3D sets + faceless stick-figure people, light effects.
// Islamic etiquette is structural: people are anonymous, faceless stick figures in modest robes.
// The Prophet ﷺ, his family and named companions are never drawn; scenes show places, crowds and light.
// Everything is a pure function of time t -> deterministic frames. Set data: render/sets/<name>.json.
import { mergeGeometries } from '/node_modules/three/examples/jsm/utils/BufferGeometryUtils.js';

const clamp01 = (x) => Math.max(0, Math.min(1, x));
const ease = (x) => { x = clamp01(x); return x * x * x * (x * (x * 6 - 15) + 10); };
const lerp = (a, b, k) => a + (b - a) * k;
const sstep = (a, b, x) => { const k = clamp01((x - a) / (b - a)); return k * k * (3 - 2 * k); };
const D2R = Math.PI / 180;
const LABEL_LAYER = 2, FX_LAYER = 1;

function rng(seed) { // mulberry32
  return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function hash2(x, z) { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); }
function vnoise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi, u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  return lerp(lerp(hash2(xi, zi), hash2(xi + 1, zi), u), lerp(hash2(xi, zi + 1), hash2(xi + 1, zi + 1), u), v) * 2 - 1;
}
const fbm = (x, z) => vnoise(x, z) * 0.55 + vnoise(x * 2.03, z * 2.03) * 0.27 + vnoise(x * 4.1, z * 4.1) * 0.13 + vnoise(x * 8.3, z * 8.3) * 0.05;

function plen(path) { let L = 0; for (let i = 1; i < path.length; i++) L += Math.hypot(...path[i].map((v, k) => v - path[i - 1][k])); return L; }
function along(path, p) { // point on polyline (2D or 3D) at length fraction p
  const seg = []; let total = 0;
  for (let i = 1; i < path.length; i++) { const l = Math.hypot(...path[i].map((v, k) => v - path[i - 1][k])); seg.push(l); total += l; }
  let d = clamp01(p) * total;
  for (let i = 0; i < seg.length; i++) {
    if (d <= seg[i] || i === seg.length - 1) { const k = seg[i] ? clamp01(d / seg[i]) : 1; return path[i].map((v, c) => lerp(v, path[i + 1][c], k)); }
    d -= seg[i];
  }
  return path[path.length - 1].slice();
}
function distPoly(x, z, path) {
  let best = 1e9;
  for (let i = 1; i < path.length; i++) {
    const [ax, az] = path[i - 1], [bx, bz] = path[i], dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz || 1;
    const k = clamp01(((x - ax) * dx + (z - az) * dz) / L); best = Math.min(best, Math.hypot(x - ax - dx * k, z - az - dz * k));
  }
  return best;
}

// ---------------- text sprites ----------------
function textSprite(THREE, text, opts = {}) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 160;
  const g = c.getContext('2d');
  g.font = `${opts.weight || 700} ${opts.px || 64}px Inter, "DejaVu Sans", sans-serif`; g.textBaseline = 'middle';
  const tw = g.measureText(text).width, w = Math.min(1010, tw + 70), x0 = 512 - w / 2;
  if (opts.box !== false) { g.fillStyle = opts.bg || 'rgba(20,16,12,0.72)'; g.beginPath(); g.roundRect(x0, 38, w, 84, 42); g.fill(); }
  else { g.shadowColor = 'rgba(0,0,0,0.85)'; g.shadowBlur = 14; }
  g.fillStyle = opts.color || '#fff5e1'; g.textAlign = 'center'; g.fillText(text, 512, 82);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  s.renderOrder = 20; s.userData.aspect = 1024 / 160; s.layers.set(LABEL_LAYER);
  return s;
}
function glowTexture(THREE) {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d'), gr = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.18, 'rgba(255,255,255,0.75)');
  gr.addColorStop(0.45, 'rgba(255,255,255,0.22)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function crescentTexture(THREE) {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  g.fillStyle = '#fff6d8'; g.shadowColor = '#fff2c0'; g.shadowBlur = 30;
  g.beginPath(); g.arc(128, 128, 70, 0, 7); g.fill();
  g.globalCompositeOperation = 'destination-out'; g.shadowBlur = 0; g.beginPath(); g.arc(158, 112, 66, 0, 7); g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// ---------------- ink outline post pass (depth + normal edges), MSAA colour, global dim ----------------
function makeInk(THREE, renderer, w, h, camera) {
  const rt = new THREE.WebGLRenderTarget(w, h, { depthTexture: new THREE.DepthTexture(w, h, THREE.FloatType) });
  const normalMat = new THREE.MeshNormalMaterial();
  const colorRT = new THREE.WebGLRenderTarget(w, h, { samples: 4, type: THREE.HalfFloatType });
  const U = { tColor: { value: colorRT.texture }, tNormal: { value: rt.texture }, tDepth: { value: rt.depthTexture },
    texel: { value: new THREE.Vector2(1 / w, 1 / h) }, cNear: { value: camera.near }, cFar: { value: camera.far },
    inkFar: { value: new THREE.Vector2(250, 700) }, dim: { value: 1 }, inkAmt: { value: 0.85 } };
  const mat = new THREE.ShaderMaterial({
    uniforms: U,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `
      #include <packing>
      uniform sampler2D tColor, tNormal, tDepth; uniform vec2 texel, inkFar; uniform float cNear, cFar, dim, inkAmt; varying vec2 vUv;
      float z(vec2 uv){ return -perspectiveDepthToViewZ(texture2D(tDepth, uv).x, cNear, cFar); }
      void main(){
        vec4 col = texture2D(tColor, vUv);
        float zc = z(vUv); vec3 nc = texture2D(tNormal, vUv).xyz;
        float e = 0.0; float r = mix(1.7, 1.0, clamp((zc - 15.0) / 150.0, 0.0, 1.0));
        for (int i = 0; i < 8; i++) {
          float a = float(i) * 0.785398; vec2 o = vec2(cos(a), sin(a)) * texel * r;
          float zq = z(vUv + o); vec3 nq = texture2D(tNormal, vUv + o).xyz;
          e = max(e, smoothstep(0.02, 0.06, (zq - zc) / zc));
          e = max(e, smoothstep(0.4, 0.7, distance(nc, nq)) * 0.6);
        }
        e *= 1.0 - smoothstep(inkFar.x, inkFar.y, zc);
        vec3 c = mix(col.rgb, vec3(0.06, 0.04, 0.035), e * inkAmt) * dim;
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
    depthTest: false, depthWrite: false,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat), fsScene = new THREE.Scene(), fsCam = new THREE.Camera();
  fsScene.add(quad);
  const draw = (scene, cam) => {
    U.cNear.value = cam.near; U.cFar.value = cam.far;
    cam.layers.set(0); cam.layers.enable(FX_LAYER);
    renderer.setRenderTarget(colorRT); renderer.render(scene, cam);
    const bg = scene.background, fog = scene.fog; scene.background = null; scene.fog = null; scene.overrideMaterial = normalMat; cam.layers.disable(FX_LAYER);
    renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(scene, cam);
    scene.overrideMaterial = null; scene.background = bg; scene.fog = fog;
    renderer.setRenderTarget(null); renderer.render(fsScene, fsCam);
    if (U.dim.value > 0.02) { cam.layers.set(LABEL_LAYER); scene.background = null; renderer.autoClear = false; renderer.render(scene, cam); renderer.autoClear = true; scene.background = bg; }
    cam.layers.set(0);
  };
  return { draw, U };
}

// ---------------- lighting presets ----------------
const TIMES = {
  day: { top: '#5a8fd0', hor: '#f0dcb4', sun: '#ffe3b5', sunI: 2.5, hs: '#fff3df', hg: '#8a6243', hI: 1.45, dir: [-0.55, 0.62, 0.45], glow: 0.25, stars: 0 },
  dawn: { top: '#41609a', hor: '#f5b57f', sun: '#ffb47a', sunI: 1.9, hs: '#ffd9bc', hg: '#5b3d33', hI: 1.15, dir: [-0.82, 0.2, 0.3], glow: 0.9, stars: 0.15 },
  dusk: { top: '#34477f', hor: '#e8ab86', sun: '#ffb27a', sunI: 1.6, hs: '#ffe0c8', hg: '#5a4a4c', hI: 1.15, dir: [0.82, 0.18, -0.35], glow: 1.0, stars: 0.2 },
  night: { top: '#08112b', hor: '#2c3c6b', sun: '#b4c4ff', sunI: 1.05, hs: '#93a6dd', hg: '#2a2436', hI: 0.95, dir: [0.4, 0.75, -0.5], glow: 0.0, stars: 1 },
};

// ---------------- terrain ----------------
export function makeHeight(set) {
  const F = set.features || [], amp = set.noise ?? 1.2, dunes = set.dunes || 0;
  return (x, z) => {
    let h = fbm(x * 0.008, z * 0.008) * 6 * amp + fbm(x * 0.05, z * 0.05) * 0.6 * amp;
    if (dunes) h += dunes * (0.5 + 0.5 * Math.sin(x * 0.021 + Math.sin(z * 0.011) * 2.5 + vnoise(x * 0.01, z * 0.01) * 2));
    let flat = 0, flatY = 0;
    for (const f of F) {
      if (f.type === 'mountain' || f.type === 'hill') {
        const dx = (x - f.pos[0]) / f.r[0], dz = (z - f.pos[1]) / f.r[1], r2 = dx * dx + dz * dz;
        if (r2 > 9) continue;
        const rough = f.rough ?? (f.type === 'mountain' ? 0.35 : 0.1);
        const k = f.type === 'mountain' ? Math.exp(-r2 * 2.0) : Math.max(0, 1 - r2) ** 1.6;
        h += f.h * k * (1 + rough * fbm(x * 0.03 + f.pos[0], z * 0.03 + f.pos[1]));
      } else if (f.type === 'ridge') {
        const d = distPoly(x, z, f.path); if (d > f.w * 3) continue;
        h += f.h * Math.exp(-((d / f.w) ** 2)) * (1 + (f.rough ?? 0.45) * fbm(x * 0.02, z * 0.02));
      } else if (f.type === 'flat') {
        const d = Math.hypot(x - f.pos[0], z - f.pos[1]) / f.r, k = 1 - sstep(0.6, 1, d);
        if (k > flat) { flat = k; flatY = f.y ?? 0; }
      }
    }
    h = lerp(h, flatY, flat);
    for (const f of F) if (f.type === 'coast') h -= f.depth * sstep(0, 1, (x * f.dir[0] + z * f.dir[1] - f.at) / f.w);
    for (const f of F) if (f.type === 'trench') {
      const d = distPoly(x, z, f.path);
      h -= f.depth * (1 - sstep(f.w * 0.35, f.w * 0.55, d));
      h += 0.9 * Math.exp(-(((d - f.w * 0.85) / (f.w * 0.3)) ** 2));
    }
    return h;
  };
}

function buildTerrain(THREE, set, height) {
  const size = set.size || 1400, seg = set.seg || 150;
  const geo = new THREE.PlaneGeometry(size, size, seg, seg); geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setY(i, height(pos.getX(i), pos.getZ(i)));
  const g = geo.toNonIndexed(), p = g.attributes.position, cols = new Float32Array(p.count * 3);
  const P = set.palette || {};
  const cLow = new THREE.Color(P.low || '#e2c18c'), cMid = new THREE.Color(P.mid || '#c49463'), cHigh = new THREE.Color(P.high || '#8e6748');
  const cRock = new THREE.Color(P.rock || '#7a5a45'), cGreen = new THREE.Color(P.green || '#7f9a4e'), cDirt = new THREE.Color('#6b4a30');
  const greens = (set.features || []).filter((f) => f.type === 'green'), trenches = (set.features || []).filter((f) => f.type === 'trench');
  const hmax = set.hmax || 120, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), col = new THREE.Color();
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2);
    n.subVectors(c, b).cross(b.clone().sub(a)).normalize(); if (n.y < 0) n.negate();
    const cx = (a.x + b.x + c.x) / 3, cy = (a.y + b.y + c.y) / 3, cz = (a.z + b.z + c.z) / 3;
    const k = clamp01(cy / hmax);
    col.copy(k < 0.12 ? cLow.clone().lerp(cMid, k / 0.12) : cMid.clone().lerp(cHigh, clamp01((k - 0.12) / 0.6)));
    col.lerp(cRock, sstep(0.75, 0.45, n.y) * 0.7);
    for (const gz of greens) { const d = Math.hypot(cx - gz.pos[0], cz - gz.pos[1]) / gz.r; if (d < 1) col.lerp(cGreen, (1 - sstep(0.5, 1, d)) * (0.75 + 0.25 * hash2(cx, cz))); }
    for (const t of trenches) if (distPoly(cx, cz, t.path) < t.w * 0.5) col.lerp(cDirt, 0.8);
    col.offsetHSL(0, 0, (hash2(cx * 0.37, cz * 0.53) - 0.5) * 0.05);
    for (let v = 0; v < 3; v++) { cols[(i + v) * 3] = col.r; cols[(i + v) * 3 + 1] = col.g; cols[(i + v) * 3 + 2] = col.b; }
  }
  g.setAttribute('color', new THREE.BufferAttribute(cols, 3)); g.computeVertexNormals();
  return new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 }));
}

// map set: lon/lat land with sea holes, extruded; mountain chains; city markers
function buildMap(THREE, set, root) {
  const K = set.scale || 20, [lon0, lat0] = set.center || [40, 24];
  const P = ([lon, lat]) => new THREE.Vector2((lon - lon0) * K, (lat - lat0) * K); // shape xy -> world x, -z
  const [x0, y0, x1, y1] = set.bounds || [26, 6, 66, 41];
  const land = new THREE.Shape([P([x0, y0]), P([x1, y0]), P([x1, y1]), P([x0, y1])]);
  for (const sea of set.seas) land.holes.push(new THREE.Path(sea.map(P)));
  const lg = new THREE.ExtrudeGeometry(land, { depth: 4, bevelEnabled: false, curveSegments: 1 }); lg.rotateX(-Math.PI / 2);
  root.add(new THREE.Mesh(lg, new THREE.MeshStandardMaterial({ color: set.landColor || '#dcc596', roughness: 1, flatShading: true })));
  const sea = new THREE.Mesh(new THREE.PlaneGeometry((x1 - x0) * K * 1.5, (y1 - y0) * K * 1.5).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: set.seaColor || '#3b7d93', roughness: 0.55 }));
  sea.position.set(((x0 + x1) / 2 - lon0) * K, 0.6, -((y0 + y1) / 2 - lat0) * K); root.add(sea);
  const R = rng(11), dm = new THREE.Object3D();
  const mg = new THREE.IcosahedronGeometry(1, 0), mm = new THREE.MeshStandardMaterial({ color: '#a8875e', flatShading: true, roughness: 1 });
  const chains = set.mountains || [];
  const nM = chains.reduce((s, c) => s + c.n, 0), im = new THREE.InstancedMesh(mg, mm, nM); let j = 0;
  for (const ch of chains) for (let i = 0; i < ch.n; i++) {
    const p = along(ch.path, i / Math.max(1, ch.n - 1)), q = P(p), s = (ch.size || 6) * (0.6 + R() * 0.7);
    dm.position.set(q.x + (R() - 0.5) * ch.size * 1.5, 4, -q.y + (R() - 0.5) * ch.size * 1.5); dm.rotation.set(R(), R() * 6, R());
    dm.scale.set(s * 1.3, s * (0.45 + R() * 0.35), s); dm.updateMatrix(); im.setMatrixAt(j++, dm.matrix);
  }
  root.add(im);
  const height = () => 4;
  return { height, toWorld: (ll) => { const q = P(ll); return [q.x, -q.y]; } };
}

// ---------------- props ----------------
function stdMat(THREE, color, o = {}) { return new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: o.r ?? 0.95, metalness: o.m ?? 0, ...(o.extra || {}) }); }

function makeProps(THREE, ctx) {
  const { height } = ctx;
  const B = {};
  B.kaaba = (s) => {
    const g = new THREE.Group(), b = s.build ?? 1, stone = s.build != null && s.build < 1;
    const base = new THREE.Mesh(new THREE.BoxGeometry(13, 0.6, 11.5), stdMat(THREE, '#cfc5b2')); base.position.y = 0.3; g.add(base);
    const H = 13.1 * b, body = new THREE.Mesh(new THREE.BoxGeometry(12, H, 10.5), stdMat(THREE, stone ? '#8f8577' : '#151314', { r: 0.85 }));
    body.position.y = 0.6 + H / 2; g.add(body);
    if (!stone) {
      const band = new THREE.Mesh(new THREE.BoxGeometry(12.12, 0.95, 10.62), stdMat(THREE, '#c9a246', { r: 0.5, m: 0.35 })); band.position.y = 0.6 + 9.6; g.add(band);
      const door = new THREE.Mesh(new THREE.BoxGeometry(1.9, 3.3, 0.14), stdMat(THREE, '#c9a246', { r: 0.5, m: 0.35 })); door.position.set(2.2, 0.6 + 2.2 + 1.65, 5.3); g.add(door);
    } else {
      const pm = stdMat(THREE, '#6b4f33'), pg = new THREE.CylinderGeometry(0.09, 0.09, H + 2.5, 5);
      for (const [x, z] of [[-6.4, -5.6], [6.4, -5.6], [-6.4, 5.6], [6.4, 5.6], [0, 5.6], [0, -5.6]]) { const p = new THREE.Mesh(pg, pm); p.position.set(x, (H + 2.5) / 2, z); g.add(p); }
    }
    const hijr = new THREE.Mesh(new THREE.TorusGeometry(8.2, 0.55, 5, 18, Math.PI), stdMat(THREE, '#d7cdb9'));
    hijr.rotation.x = Math.PI / 2; hijr.scale.z = 2.2; hijr.position.set(0, 0.7, -5.25); g.add(hijr);
    return { obj: g };
  };
  B.idols = (s) => {
    const R = rng(s.seed || 5), n = s.n || 60, [r0, r1] = s.r || [16, 30];
    const geos = [new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), new THREE.CylinderGeometry(0.42, 0.55, 1, 6).translate(0, 0.5, 0)];
    const heads = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.42, 0), stdMat(THREE, '#8c8174'), n);
    const meshes = geos.map((g) => new THREE.InstancedMesh(g, stdMat(THREE, '#ffffff'), n)), items = [];
    const cols = ['#857a6d', '#9a7f62', '#6e675f', '#a3896b', '#7c5f4b', '#b09a7a'];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + R() * 0.05, r = lerp(r0, r1, R()), x = s.pos[0] + Math.cos(a) * r, z = s.pos[1] + Math.sin(a) * r;
      items.push({ x, z, y: height(x, z), h: 1.2 + R() * 2.4, w: 0.7 + R() * 0.6, rot: R() * 6, kind: R() < 0.5 ? 0 : 1, fall: R(), dir: a + (R() - 0.5) });
      meshes[0].setColorAt(i, new THREE.Color(cols[(R() * cols.length) | 0])); meshes[1].setColorAt(i, new THREE.Color(cols[(R() * cols.length) | 0]));
    }
    const g = new THREE.Group(); meshes.forEach((m) => g.add(m)); g.add(heads);
    const dm = new THREE.Object3D(), hide = new THREE.Matrix4().makeScale(0, 0, 0);
    const update = (p) => { // p = topple progress 0..1 (staggered per idol)
      items.forEach((it, i) => {
        const k = ease((p - it.fall * 0.6) / 0.35);
        dm.position.set(it.x, it.y, it.z); dm.rotation.set(0, it.rot, 0); dm.updateMatrix();
        const tilt = new THREE.Matrix4().makeRotationAxis(new THREE.Vector3(Math.cos(it.dir), 0, Math.sin(it.dir)).cross(new THREE.Vector3(0, 1, 0)).normalize(), -k * 1.45);
        const base = new THREE.Matrix4().makeTranslation(it.x, it.y, it.z).multiply(tilt).multiply(new THREE.Matrix4().makeRotationY(it.rot));
        const m = base.clone().multiply(new THREE.Matrix4().makeScale(it.w, it.h, it.w));
        meshes[it.kind].setMatrixAt(i, m); meshes[1 - it.kind].setMatrixAt(i, hide);
        heads.setMatrixAt(i, base.clone().multiply(new THREE.Matrix4().makeTranslation(0, it.h + 0.3, 0)).multiply(new THREE.Matrix4().makeScale(it.w * 1.1, it.w * 1.1, it.w * 1.1)));
      });
      meshes.forEach((m) => (m.instanceMatrix.needsUpdate = true)); heads.instanceMatrix.needsUpdate = true;
    };
    update(0);
    return { obj: g, update: (tl, p, sc) => update(sc && sc.topple ? clamp01(p * 1.15) : 0) };
  };
  B.houses = (s) => {
    const R = rng(s.seed || 3), n = s.n || 80, [r0, r1] = s.r || [30, 120], c = s.center || [0, 0];
    const box = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), stdMat(THREE, '#ffffff'), n);
    const door = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), stdMat(THREE, '#3a2a1e'), n);
    const pal = s.colors || ['#d9bd93', '#cfae84', '#c29e76', '#e0c9a3', '#b89070', '#d4b48c'];
    const dm = new THREE.Object3D(), items = []; let k = 0;
    for (let tries = 0; k < n && tries < n * 30; tries++) {
      const a = R() * Math.PI * 2, r = Math.sqrt(lerp(r0 * r0, r1 * r1, R())), x = c[0] + Math.cos(a) * r * (s.sx || 1), z = c[1] + Math.sin(a) * r * (s.sz || 1);
      if ((s.avoid || []).some(([ax, az, ar]) => Math.hypot(x - ax, z - az) < ar)) continue;
      const w = 4 + R() * 5, d = 4 + R() * 5, hh = 2.8 + R() * 2.6 * (R() < 0.25 ? 2 : 1);
      const hs = [height(x - w / 2, z - d / 2), height(x + w / 2, z - d / 2), height(x - w / 2, z + d / 2), height(x + w / 2, z + d / 2)];
      if (Math.max(...hs) - Math.min(...hs) > (s.slope || 5) || Math.min(...hs) > (s.maxH ?? 999)) continue;
      const y0 = Math.min(...hs) - 0.4, rot = (s.rot ?? 0) + (R() - 0.5) * 0.5;
      const H = hh + 2.4 + (Math.max(...hs) - Math.min(...hs));
      box.setColorAt(k, new THREE.Color(pal[(R() * pal.length) | 0]).offsetHSL(0, 0, (R() - 0.5) * 0.05));
      items.push({ x, z, y0, rot, w, d, H, top: y0 - 2 + H, gy: Math.max(...hs) - 0.4, r: Math.hypot(w, d) / 2, vis: -1 }); k++;
    }
    box.count = door.count = k;
    const put = (it, i, v) => {
      dm.position.set(it.x, it.y0 - 2, it.z); dm.rotation.set(0, it.rot, 0); dm.scale.set(it.w, Math.max(it.H * v, 1e-3), it.d); dm.updateMatrix(); box.setMatrixAt(i, dm.matrix);
      dm.position.set(it.x + Math.sin(it.rot) * it.d / 2, it.gy - 0.1, it.z + Math.cos(it.rot) * it.d / 2); dm.scale.set(0.9, Math.max(1.9 * v, 1e-3), 0.25); dm.updateMatrix(); door.setMatrixAt(i, dm.matrix);
    };
    const update = () => { // sink houses that stand between the camera and its target (cutaway)
      const v = ctx.view; if (!v) return; const c = v.cam.position, t = v.tgt, dx = t.x - c.x, dz = t.z - c.z, L2 = dx * dx + dz * dz || 1; let dirty = false;
      items.forEach((it, i) => {
        const f = ((it.x - c.x) * dx + (it.z - c.z) * dz) / L2; let vis = 1;
        if (f < 0.97) { const fc = clamp01(f), px = c.x + dx * fc, pz = c.z + dz * fc, dh = Math.hypot(it.x - px, it.z - pz), ly = c.y + (t.y - c.y) * fc;
          vis = Math.max(sstep(it.r + 0.5, it.r + 5, dh), sstep(-0.5, 2, ly - it.top)); }
        if (Math.abs(vis - it.vis) > 1e-3) { it.vis = vis; put(it, i, vis); dirty = true; }
      });
      if (dirty) box.instanceMatrix.needsUpdate = door.instanceMatrix.needsUpdate = true;
    };
    items.forEach((it, i) => put(it, i, 1));
    const g = new THREE.Group(); g.add(box, door); return { obj: g, update };
  };
  const scatterPts = (s, R) => { // positions in a circle/ring/rect region
    const out = [], n = s.n || 20;
    for (let i = 0, tries = 0; i < n && tries < n * 40; tries++) {
      let x, z;
      if (s.area) { x = lerp(s.area[0], s.area[2], R()); z = lerp(s.area[1], s.area[3], R()); }
      else if (s.line) { const p = along(s.line, R()); x = p[0] + (R() - 0.5) * (s.w || 6); z = p[1] + (R() - 0.5) * (s.w || 6); }
      else { const a = R() * 6.283, [r0, r1] = s.r ? (Array.isArray(s.r) ? s.r : [0, s.r]) : [0, 30]; const r = Math.sqrt(lerp(r0 * r0, r1 * r1, R())); x = (s.center || s.pos || [0, 0])[0] + Math.cos(a) * r; z = (s.center || s.pos || [0, 0])[1] + Math.sin(a) * r; }
      if ((s.avoid || []).some(([ax, az, ar]) => Math.hypot(x - ax, z - az) < ar)) continue;
      if (s.maxH != null && height(x, z) > s.maxH) continue;
      out.push([x, z]); i++;
    }
    return out;
  };
  B.palms = (s) => {
    const R = rng(s.seed || 9), pts = scatterPts(s, R), n = pts.length;
    const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.17, 0.27, 1, 6).translate(0, 0.5, 0), stdMat(THREE, '#7b5b3c'), n);
    const leaves = [];
    for (let k = 0; k < 9; k++) {
      const l = new THREE.ConeGeometry(0.42, 3.4, 3).translate(0, 1.7, 0); l.scale(1, 1, 0.25);
      l.rotateX(Math.PI / 2 - 0.35 - (k % 2) * 0.25); l.rotateY((k / 9) * Math.PI * 2); leaves.push(l);
    }
    const crown = new THREE.InstancedMesh(mergeGeometries(leaves), stdMat(THREE, '#5f8a3a'), n);
    const dm = new THREE.Object3D();
    pts.forEach(([x, z], i) => {
      const h = 5.5 + R() * 5, lx = (R() - 0.5) * 0.25, lz = (R() - 0.5) * 0.25, y = height(x, z);
      dm.position.set(x, y - 0.2, z); dm.rotation.set(lx, 0, lz); dm.scale.set(1, h, 1); dm.updateMatrix(); trunk.setMatrixAt(i, dm.matrix);
      const top = new THREE.Vector3(0, h, 0).applyEuler(new THREE.Euler(lx, 0, lz));
      dm.position.set(x + top.x, y - 0.2 + top.y, z + top.z); dm.rotation.set(0, R() * 6, 0); dm.scale.setScalar(0.85 + R() * 0.35); dm.updateMatrix(); crown.setMatrixAt(i, dm.matrix);
      crown.setColorAt(i, new THREE.Color(['#5f8a3a', '#6d9440', '#557d36', '#7a9a45'][(R() * 4) | 0]));
    });
    const g = new THREE.Group(); g.add(trunk, crown); return { obj: g };
  };
  B.trees = (s) => {
    const R = rng(s.seed || 13), pts = scatterPts(s, R), n = pts.length;
    const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.14, 0.22, 1, 5).translate(0, 0.5, 0), stdMat(THREE, '#6a4d33'), n);
    const can = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), stdMat(THREE, '#7d8f48'), n);
    const dm = new THREE.Object3D();
    pts.forEach(([x, z], i) => {
      const h = (s.h || 3) * (0.7 + R() * 0.6), y = height(x, z), w = (s.w || 2.8) * (0.7 + R() * 0.6);
      dm.position.set(x, y - 0.2, z); dm.rotation.set((R() - 0.5) * 0.3, 0, (R() - 0.5) * 0.3); dm.scale.set(1, h, 1); dm.updateMatrix(); trunk.setMatrixAt(i, dm.matrix);
      dm.position.set(x, y + h - 0.1, z); dm.rotation.set(0, R() * 6, 0); dm.scale.set(w, w * (s.flat ?? 0.32), w * 0.9); dm.updateMatrix(); can.setMatrixAt(i, dm.matrix);
      can.setColorAt(i, new THREE.Color(s.color || ['#7d8f48', '#6f8441', '#8a9a52', '#5f7a3c'][(R() * 4) | 0]));
    });
    const g = new THREE.Group(); g.add(trunk, can); return { obj: g };
  };
  B.rocks = (s) => {
    const R = rng(s.seed || 17), pts = s.at || scatterPts(s, R), n = pts.length;
    const im = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), stdMat(THREE, s.color || '#8d7a68'), n), dm = new THREE.Object3D();
    pts.forEach(([x, z], i) => {
      const sc = (s.size || 1) * (0.5 + R() * 1.1); dm.position.set(x, height(x, z) + 0.25 * sc, z); dm.rotation.set(R() * 3, R() * 3, R() * 3);
      dm.scale.set(sc * 1.2, sc * (0.55 + R() * 0.4), sc); dm.updateMatrix(); im.setMatrixAt(i, dm.matrix);
    });
    return { obj: im };
  };
  B.shrubs = (s) => {
    const R = rng(s.seed || 19), pts = scatterPts(s, R), n = pts.length;
    const im = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.7, 0), stdMat(THREE, s.color || '#7d8a4c'), n), dm = new THREE.Object3D();
    pts.forEach(([x, z], i) => { const sc = 0.6 + R() * 1.0; dm.position.set(x, height(x, z) + 0.2, z); dm.rotation.set(0, R() * 6, 0); dm.scale.set(sc, sc * 0.6, sc); dm.updateMatrix(); im.setMatrixAt(i, dm.matrix); });
    return { obj: im };
  };
  B.tents = (s) => {
    const R = rng(s.seed || 23), pts = s.at || scatterPts(s, R), n = pts.length;
    const im = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 3).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2).translate(0, 0.5, 0), stdMat(THREE, '#ffffff'), n);
    const pal = s.colors || ['#3d302a', '#4f3c30', '#5c4838', '#2f2622', '#6a5340'];
    const items = pts.map(([x, z]) => ({ x, z, y: height(x, z), rot: (s.rot ?? R() * 6) + (R() - 0.5) * 0.4, w: (s.size || 1) * (2.2 + R() * 1.6), l: (s.size || 1) * (3.5 + R() * 2.5), ph: R() * 6 }));
    items.forEach((_, i) => im.setColorAt(i, new THREE.Color(pal[(R() * pal.length) | 0])));
    const dm = new THREE.Object3D();
    const update = (tl, p, sc) => {
      const shake = sc && sc.wind ? sstep(0.15, 0.4, p) : 0;
      items.forEach((it, i) => {
        dm.position.set(it.x, it.y - 0.3, it.z);
        dm.rotation.set(Math.sin(tl * 9 + it.ph) * 0.06 * shake, it.rot, Math.sin(tl * 7 + it.ph) * 0.08 * shake + (shake > 0.5 && it.ph > 4.8 ? (shake - 0.5) * 2.6 : 0));
        dm.scale.set(it.l, it.w * 0.85, it.w); dm.updateMatrix(); im.setMatrixAt(i, dm.matrix);
      });
      im.instanceMatrix.needsUpdate = true;
    };
    update(0, 0, null);
    return { obj: im, update };
  };
  B.well = (s) => {
    const g = new THREE.Group(), y = height(...s.pos);
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.4, 0.9, 10, 1, true), stdMat(THREE, '#9b8b74', { extra: { side: THREE.DoubleSide } }));
    ring.position.y = 0.45; g.add(ring);
    const water = new THREE.Mesh(new THREE.CircleGeometry(1.25, 10).rotateX(-Math.PI / 2), stdMat(THREE, '#1f3a44')); water.position.y = 0.3; g.add(water);
    const pm = stdMat(THREE, '#6b4f33');
    for (const x of [-1.2, 1.2]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.4, 5), pm); p.position.set(x, 1.2, 0); g.add(p); }
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 2.6, 5).rotateZ(Math.PI / 2), pm); bar.position.y = 2.35; g.add(bar);
    g.position.set(s.pos[0], y, s.pos[1]); return { obj: g };
  };
  B.cave = (s) => {
    const g = new THREE.Group(), y = s.y ?? height(...s.pos);
    const mouth = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), stdMat(THREE, '#0d0a09')); mouth.scale.set(s.w || 2.2, s.h || 2.6, 1.6); mouth.position.y = (s.h || 2.6) * 0.45; g.add(mouth);
    const R = rng(29), rm = stdMat(THREE, '#7a6553');
    for (let i = 0; i < 9; i++) { const r = new THREE.Mesh(new THREE.DodecahedronGeometry(0.9 + R() * 1.4, 0), rm); const a = (i / 8) * Math.PI;
      r.position.set(Math.cos(a) * (s.w || 2.2) * 1.25, Math.sin(a) * (s.h || 2.6) * 1.1 + 0.2, 0.3 + R() * 0.6); r.rotation.set(R() * 3, R() * 3, 0); g.add(r); }
    g.position.set(s.pos[0], y, s.pos[1]); g.rotation.y = (s.face || 0) * D2R; return { obj: g };
  };
  B.mosque = (s) => {
    const g = new THREE.Group(), W = s.w || 36, Dp = s.d || 30, Hh = 2.6, b = s.build ?? 1, wm = stdMat(THREE, '#c9a77c');
    const wall = (w, d, x, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, Hh * b, d), wm); m.position.set(x, Hh * b / 2, z); g.add(m); };
    wall(W, 0.7, 0, -Dp / 2); wall(0.7, Dp, -W / 2, 0); wall(0.7, Dp, W / 2, 0);
    wall(W / 2 - 2, 0.7, -W / 4 - 1, Dp / 2); wall(W / 2 - 2, 0.7, W / 4 + 1, Dp / 2);
    if (b >= 1) {
      const pg = new THREE.CylinderGeometry(0.22, 0.26, 3.1, 6).translate(0, 1.55, 0), pm = stdMat(THREE, '#7a5a3a');
      for (let r = 0; r < 3; r++) for (let c = 0; c < 9; c++) { const p = new THREE.Mesh(pg, pm); p.position.set(-W / 2 + 2 + c * ((W - 4) / 8), 0, -Dp / 2 + 1.5 + r * 3); g.add(p); }
      const roof = new THREE.Mesh(new THREE.BoxGeometry(W - 0.4, 0.35, 8.5), stdMat(THREE, '#8b7a4b')); roof.position.set(0, 3.2, -Dp / 2 + 4.6); g.add(roof);
      const rooms = stdMat(THREE, '#bf9a6e');
      for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.8, 4.2), rooms); m.position.set(W / 2 + 2.6, 1.4, -Dp / 2 + 3 + i * 4.8); g.add(m); }
    }
    g.position.set(s.pos[0], height(...s.pos), s.pos[1]); g.rotation.y = (s.rot || 0) * D2R; return { obj: g };
  };
  B.walls = (s) => { // city wall along a path with towers
    const g = new THREE.Group(), wm = stdMat(THREE, s.color || '#b7a183'), H = s.h || 5;
    for (let i = 1; i < s.path.length; i++) {
      const [ax, az] = s.path[i - 1], [bx, bz] = s.path[i], L = Math.hypot(bx - ax, bz - az), n = Math.ceil(L / 6);
      for (let k = 0; k < n; k++) {
        const x = lerp(ax, bx, (k + 0.5) / n), z = lerp(az, bz, (k + 0.5) / n), y = height(x, z);
        const m = new THREE.Mesh(new THREE.BoxGeometry(L / n + 0.3, H + 3, 1.4), wm); m.position.set(x, y + (H + 3) / 2 - 3, z); m.rotation.y = -Math.atan2(bz - az, bx - ax); g.add(m);
      }
      const t = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.5, H + 5, 8), wm); t.position.set(ax, height(ax, az) + (H + 5) / 2 - 2.5, az); g.add(t);
    }
    return { obj: g };
  };
  B.stelae = (s) => {
    const g = new THREE.Group(), R = rng(31), sm = stdMat(THREE, '#8c8579'), bm = stdMat(THREE, '#6d675e');
    (s.at || [[0, 0]]).forEach(([x, z], i) => {
      const h = (s.h || [20, 14, 24, 9, 12])[i % 5], w = h * 0.09, st = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(w * 1.6, h, w), sm); body.position.y = h / 2; st.add(body);
      const top = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.8, w * 0.8, w, 10, 1, false, 0, Math.PI).rotateX(Math.PI / 2).rotateZ(Math.PI / 2), sm);
      top.rotation.set(0, 0, 0); top.position.y = h; st.add(top);
      for (let k = 1; k < 6; k++) { const band = new THREE.Mesh(new THREE.BoxGeometry(w * 1.65, h * 0.012, w * 1.05), bm); band.position.y = h * (k / 6.5); st.add(band); }
      st.position.set(x, height(x, z) - 0.3, z); st.rotation.y = (s.rot || 0) * D2R + (R() - 0.5) * 0.1; g.add(st);
    });
    return { obj: g };
  };
  B.platform = (s) => { // ruined stone platform with column stumps (Temple Mount, 7th c.)
    const g = new THREE.Group(), sm = stdMat(THREE, '#cbbfa6'), R = rng(37), [w, d] = s.size || [110, 80], H = s.h || 6;
    const base = new THREE.Mesh(new THREE.BoxGeometry(w, H + 6, d), sm); base.position.y = (H + 6) / 2 - 6; g.add(base);
    const cm = stdMat(THREE, '#b9ab90');
    for (let i = 0; i < 26; i++) { const h = 0.6 + R() * 3.2, c = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.5, h, 8), cm);
      c.position.set((R() - 0.5) * w * 0.8, H + h / 2, (R() - 0.5) * d * 0.8); g.add(c); }
    for (let i = 0; i < 40; i++) { const r = new THREE.Mesh(new THREE.BoxGeometry(1 + R() * 2, 0.6 + R(), 1 + R() * 1.5), cm); r.position.set((R() - 0.5) * w * 0.85, H + 0.3, (R() - 0.5) * d * 0.85); r.rotation.y = R() * 3; g.add(r); }
    g.position.set(s.pos[0], height(...s.pos), s.pos[1]); g.rotation.y = (s.rot || 0) * D2R; return { obj: g };
  };
  B.domes = (s) => { // a few domed stone buildings (Byzantine-era city)
    const g = new THREE.Group(), R = rng(41), wm = stdMat(THREE, '#d2c6ad'), dmM = stdMat(THREE, '#a9a092');
    (s.at || []).forEach(([x, z]) => { const w = 9 + R() * 7, h = 6 + R() * 4, y = height(x, z);
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, h + 3, w), wm); b.position.set(x, y + (h + 3) / 2 - 3, z); g.add(b);
      const d = new THREE.Mesh(new THREE.SphereGeometry(w * 0.38, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), dmM); d.position.set(x, y + h, z); g.add(d); });
    return { obj: g };
  };
  B.boat = (s) => {
    const g = new THREE.Group(), hull = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 10, 1, false, 0, Math.PI), stdMat(THREE, '#6b4a2e', { extra: { side: THREE.DoubleSide } }));
    hull.rotation.set(Math.PI / 2, 0, Math.PI / 2); hull.scale.set(1.7, 9, 1.2); hull.position.y = 0.9; g.add(hull);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.2, 8.4), stdMat(THREE, '#8a6a46')); deck.position.y = 0.85; g.add(deck);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 8, 5), stdMat(THREE, '#5a3f28')); mast.position.set(0, 4.8, 0.5); g.add(mast);
    const sail = new THREE.Mesh(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 8.6, -3.2), new THREE.Vector3(0, 2.2, 3.6), new THREE.Vector3(0, 2.0, -2.6)]), stdMat(THREE, '#efe6d2', { extra: { side: THREE.DoubleSide } }));
    sail.geometry.computeVertexNormals(); sail.position.x = 0.15; g.add(sail);
    const path = s.path || [s.pos, s.pos];
    const update = (tl, p) => {
      const q = s.speed ? clamp01(tl * s.speed / plen(path)) : ease(p / 0.95), a = along(path, q), b2 = along(path, Math.min(1, q + 0.01));
      g.position.set(a[0], (s.y ?? 0) + Math.sin(tl * 1.3) * 0.15, a[1]);
      g.rotation.set(Math.sin(tl * 1.1) * 0.03, Math.atan2(b2[0] - a[0], b2[1] - a[1]) || (s.face || 0) * D2R, Math.sin(tl * 0.9) * 0.05);
    };
    update(0, 0); return { obj: g, update };
  };
  B.cloak = (s) => { // cloth with the Black Stone, raised by clan leaders
    const g = new THREE.Group(), cloth = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.05, 2.0), stdMat(THREE, s.color || '#2f6b4f'));
    const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 0), stdMat(THREE, '#121010', { r: 0.4 })); stone.position.y = 0.25; stone.scale.y = 0.7;
    g.add(cloth, stone); const y0 = height(...s.pos);
    const update = (tl, p) => { g.position.set(s.pos[0], y0 + lerp(0.7, 1.25, ease((p - 0.25) / 0.45)), s.pos[1]); };
    update(0, 0); return { obj: g, update };
  };
  B.campfire = (s) => {
    const g = new THREE.Group(), fm = new THREE.MeshBasicMaterial({ color: '#ffb347' }), fm2 = new THREE.MeshBasicMaterial({ color: '#ff6a1f' });
    const logs = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 1.4, 5).rotateZ(Math.PI / 2), stdMat(THREE, '#3b2716'));
    const logs2 = logs.clone(); logs2.rotation.y = 1.4; g.add(logs, logs2);
    const f1 = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.3, 6), fm2), f2 = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.9, 6), fm);
    f1.position.y = 0.65; f2.position.y = 0.55; g.add(f1, f2);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: ctx.glowTex, color: '#ff9a40', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    glow.scale.set(5, 5, 1); glow.position.y = 0.8; glow.layers.set(FX_LAYER); g.add(glow);
    g.position.set(s.pos[0], height(...s.pos), s.pos[1]);
    const ph = hash2(s.pos[0], s.pos[1]) * 6;
    const update = (tl, p, sc) => {
      const out = s.out != null ? 1 - sstep(s.out, s.out + 0.08, p) : 1;
      const f = (0.85 + 0.15 * Math.sin(tl * 13 + ph) + 0.08 * Math.sin(tl * 29 + ph)) * out;
      f1.scale.set(f, f * (1 + 0.15 * Math.sin(tl * 17 + ph)), f); f2.scale.set(f, f, f); glow.material.opacity = 0.8 * out; f1.visible = f2.visible = out > 0.02;
    };
    update(0, 0); return { obj: g, update };
  };
  B.banner = (s) => {
    const g = new THREE.Group(), pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 4.4, 5).translate(0, 2.2, 0), stdMat(THREE, '#3b2a1a'));
    const fg = new THREE.PlaneGeometry(1.8, 1.1, 8, 1).translate(0.9, 3.7, 0), base = fg.attributes.position.array.slice();
    const flag = new THREE.Mesh(fg, stdMat(THREE, s.color || '#f2efe6', { extra: { side: THREE.DoubleSide } })); g.add(pole, flag);
    g.position.set(s.pos[0], height(...s.pos), s.pos[1]); g.rotation.y = (s.rot || 0) * D2R;
    const update = (tl) => { const a = fg.attributes.position; for (let v = 0; v < a.count; v++) { const fx = base[v * 3]; a.array[v * 3 + 2] = Math.sin(fx * 2.2 - tl * 5) * 0.22 * fx; } a.needsUpdate = true; };
    return { obj: g, update };
  };
  B.house = (s) => {
    const [w, h, d] = s.size || [8, 4, 7], y = height(...s.pos), g = new THREE.Group();
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h + 2, d), stdMat(THREE, s.color || '#d2b58b')); b.position.y = (h + 2) / 2 - 2; g.add(b);
    const door = new THREE.Mesh(new THREE.BoxGeometry(1, 2, 0.2), stdMat(THREE, '#3a2a1e')); door.position.set(0, 1, d / 2); g.add(door);
    g.position.set(s.pos[0], y, s.pos[1]); g.rotation.y = (s.rot || 0) * D2R; return { obj: g };
  };
  B.boulder = (s) => {
    const m = new THREE.Mesh(new THREE.DodecahedronGeometry(s.size || 1.2, 0), stdMat(THREE, s.color || '#8a7867'));
    m.position.set(s.pos[0], height(...s.pos) + (s.size || 1.2) * 0.4, s.pos[1]); m.scale.set(1.3, 0.7, 1); m.rotation.set(0.3, 1, 0.2); return { obj: m };
  };
  B.elephant = (s) => {
    const g = new THREE.Group(), body = new THREE.Group(), em = stdMat(THREE, '#8b8580'), dark = stdMat(THREE, '#6f6a65');
    const torso = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), em); torso.scale.set(1.5, 1.45, 2.3); torso.position.y = 2.9; body.add(torso);
    const head = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), em); head.scale.set(1.05, 1.1, 1.0); head.position.set(0, 3.5, 2.4); body.add(head);
    for (const sx of [-1, 1]) { const ear = new THREE.Mesh(new THREE.CircleGeometry(1.1, 8), stdMat(THREE, '#7c7570', { extra: { side: THREE.DoubleSide } }));
      ear.position.set(sx * 1.05, 3.6, 2.0); ear.rotation.y = sx * 1.2; body.add(ear);
      const tusk = new THREE.Mesh(new THREE.ConeGeometry(0.12, 1.3, 5), stdMat(THREE, '#efe8d8')); tusk.position.set(sx * 0.45, 2.8, 3.25); tusk.rotation.x = 2.2; body.add(tusk); }
    const trunk = []; let parent = body, py = 3.1, pz = 3.25;
    for (let i = 0; i < 6; i++) { const seg = new THREE.Group(), m = new THREE.Mesh(new THREE.CylinderGeometry(0.22 - i * 0.025, 0.26 - i * 0.025, 0.55, 6).translate(0, -0.27, 0), dark);
      seg.add(m); seg.position.set(0, i ? -0.5 : py, i ? 0 : pz); parent.add(seg); trunk.push(seg); parent = seg; }
    const legs = [];
    for (const [x, z] of [[-0.8, 1.3], [0.8, 1.3], [-0.8, -1.4], [0.8, -1.4]]) { const L = new THREE.Group(), m = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.42, 2.2, 7).translate(0, -1.1, 0), em);
      L.add(m); L.position.set(x, 2.2, z); body.add(L); legs.push(L); }
    const saddle = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.5, 1.8), stdMat(THREE, '#8c2f2a')); saddle.position.y = 4.35; body.add(saddle);
    g.add(body); const path = s.path || [s.pos, s.pos];
    const update = (tl, p) => {
      const kneel = s.kneel === 0 ? 1 : s.kneel != null ? ease((p - s.kneel) / 0.15) : 0, q = ease(Math.min(p, s.kneel ?? 1) / ((s.kneel ?? 0.95))) * (s.kneel != null ? 1 : 1);
      const a = along(path, q), b = along(path, Math.min(1, q + 0.01)), moving = kneel < 0.05 && q < 0.999;
      g.position.set(a[0], height(a[0], a[1]), a[1]); g.rotation.y = Math.atan2(b[0] - a[0], b[1] - a[1]) || (s.face || 0) * D2R;
      legs.forEach((L, i) => { L.rotation.x = moving ? Math.sin(tl * 3 + (i % 2 ? Math.PI : 0) + (i > 1 ? Math.PI / 2 : 0)) * 0.25 : 0; if (i < 2) L.rotation.x -= kneel * 1.35; });
      body.rotation.x = kneel * 0.32; body.position.y = -kneel * 1.25;
      trunk.forEach((sg, i) => { sg.rotation.x = 0.12 + Math.sin(tl * 1.2 + i * 0.6) * 0.07 + kneel * 0.1; });
    };
    update(0, 0); return { obj: g, update };
  };
  return B;
}

// ---------------- people (faceless stick figures) ----------------
// pose vector: [hipY, lean, LA(a1,b1,a2,b2), RA(...), LL(...), RL(...)]  angles: a from straight-down toward forward, b = sideways
const POSE = {
  stand: [0.95, 0.03, 0.08, 0.16, 0.22, 0.1, 0.08, 0.16, 0.22, 0.1, 0, 0.05, 0, 0.03, 0, 0.05, 0, 0.03],
  sit: [0.24, 0.06, 0.4, 0.25, 1.25, -0.2, 0.4, 0.25, 1.25, -0.2, 1.5, 0.7, 1.55, -0.95, 1.5, 0.7, 1.55, -0.95],
  dua: [0.95, 0.04, 0.45, 0.28, 1.75, 0.05, 0.45, 0.28, 1.75, 0.05, 0, 0.05, 0, 0.03, 0, 0.05, 0, 0.03],
  qiyam: [0.95, 0.02, 0.3, 0.22, 2.0, -1.05, 0.3, 0.22, 2.0, -1.05, 0, 0.06, 0, 0.03, 0, 0.06, 0, 0.03],
  ruku: [0.93, 1.45, 0.75, 0.15, 0.55, 0.05, 0.75, 0.15, 0.55, 0.05, 0.12, 0.06, 0.12, 0.03, 0.12, 0.06, 0.12, 0.03],
  sujud: [0.47, 2.05, 1.15, 0.3, 1.45, 0.15, 1.15, 0.3, 1.45, 0.15, 0.3, 0.12, -1.52, 0.08, 0.3, 0.12, -1.52, 0.08],
  jalsa: [0.47, 0.08, 0.35, 0.22, 1.35, 0.0, 0.35, 0.22, 1.35, 0.0, 1.45, 0.12, -1.5, 0.08, 1.45, 0.12, -1.5, 0.08],
  point: [0.95, 0.04, 0.08, 0.16, 0.22, 0.1, 1.45, 0.12, 1.55, 0.05, 0, 0.05, 0, 0.03, 0, 0.05, 0, 0.03],
  cheer: [0.95, 0.0, 2.7, 0.35, 2.9, 0.2, 2.7, 0.35, 2.9, 0.2, 0, 0.06, 0, 0.03, 0, 0.06, 0, 0.03],
  hold: [0.95, 0.12, 0.6, 0.3, 1.1, 0.25, 0.6, 0.3, 1.1, 0.25, 0, 0.06, 0, 0.03, 0, 0.06, 0, 0.03],
  ride: [0.95, 0.04, 0.55, 0.2, 1.25, 0.0, 0.55, 0.2, 1.25, 0.0, 1.25, 0.6, 0.25, 0.35, 1.25, 0.6, 0.25, 0.35],
  mourn: [0.93, 0.35, 0.3, 0.2, 1.9, -0.6, 0.3, 0.2, 1.9, -0.6, 0, 0.05, 0, 0.03, 0, 0.05, 0, 0.03],
};
const PRAY = [['qiyam', 0, 4], ['ruku', 4.6, 6.4], ['qiyam', 7.0, 7.6], ['sujud', 8.3, 10], ['jalsa', 10.7, 11.3], ['sujud', 12.0, 13.7], ['jalsa', 14.4, 15.4]];
const PRAY_LEN = 16;
function mixPose(a, b, k) { return a.map((v, i) => lerp(v, b[i], k)); }
function poseOf(kind, t, ph, moving) {
  if (kind === 'pray') {
    const c = ((t + ph * 0) % PRAY_LEN + PRAY_LEN) % PRAY_LEN;
    for (let i = 0; i < PRAY.length; i++) {
      const [n, s, e] = PRAY[i], nx = PRAY[(i + 1) % PRAY.length], nStart = i + 1 < PRAY.length ? nx[1] : PRAY_LEN;
      if (c >= s && c <= e) return POSE[n];
      if (c > e && c < nStart) return mixPose(POSE[n], POSE[nx[0]], sstep(e, nStart, c));
    }
    return POSE.qiyam;
  }
  const w = t * 6.2 + ph * 6.283;
  if (kind === 'walk' || kind === 'carry' || (moving && kind === 'stand')) {
    const p = POSE.stand.slice(), s = Math.sin(w), c = Math.cos(w);
    p[0] = 0.94 - 0.025 * Math.abs(c); p[1] = 0.07;
    p[10] = 0.42 * s; p[12] = p[10] - 0.55 * Math.max(0, c); p[14] = -0.42 * s; p[16] = p[14] - 0.55 * Math.max(0, -c);
    if (kind === 'carry') { p[2] = p[6] = 2.55; p[3] = p[7] = 0.25; p[4] = p[8] = 3.0; p[5] = p[9] = -0.6; }
    else { p[2] = -0.35 * s; p[4] = p[2] + 0.25; p[6] = 0.35 * s; p[8] = p[6] + 0.25; }
    return p;
  }
  if (kind === 'fight') {
    const p = POSE.stand.slice(), s = Math.sin(t * 4.2 + ph * 6.283);
    p[0] = 0.86; p[1] = 0.18; p[10] = 0.42; p[12] = 0.1; p[14] = -0.35; p[16] = -0.5; p[11] = p[15] = 0.14;
    p[6] = 1.9 + 0.9 * s; p[8] = p[6] + 0.25; p[2] = 1.15; p[4] = 1.45; return p;
  }
  if (kind === 'dig') {
    const p = POSE.stand.slice(), s = 0.5 + 0.5 * Math.sin(t * 3.0 + ph * 6.283);
    p[0] = 0.9; p[1] = lerp(0.35, 1.0, s); p[2] = p[6] = lerp(1.0, 1.55, s); p[4] = p[8] = lerp(1.2, 1.7, s); p[3] = p[7] = 0.18;
    p[10] = 0.3; p[12] = 0.05; p[14] = -0.25; p[16] = -0.3; return p;
  }
  if (kind === 'sheep' || !POSE[kind]) return POSE.stand;
  const p = POSE[kind].slice();
  if (kind === 'stand' || kind === 'point' || kind === 'hold' || kind === 'mourn') { const b = Math.sin(t * 1.3 + ph * 6.283) * 0.03; p[1] += b; p[2] += b; p[6] -= b; }
  if (kind === 'dua') { const b = Math.sin(t * 0.8 + ph * 6.283) * 0.04; p[4] += b; p[8] += b; }
  if (kind === 'sit') p[1] += Math.sin(t * 0.9 + ph * 6.283) * 0.04;
  return p;
}
const LEN = { torso: 0.55, neck: 0.2, ua: 0.3, la: 0.29, ul: 0.45, ll: 0.46 };
function limbDir(a, b, side) { const cb = Math.cos(b); return [side * Math.sin(b), -Math.cos(a) * cb, Math.sin(a) * cb]; }
function fk(P) {
  const hip = [0, P[0], 0], lean = P[1], td = [0, Math.cos(lean), Math.sin(lean)];
  const neck = hip.map((v, i) => v + td[i] * LEN.torso), head = neck.map((v, i) => v + td[i] * (LEN.neck + 0.02));
  const segs = [[hip, neck, 0.055]];
  const limb = (base, o, side, L1, L2) => {
    const d1 = limbDir(P[o], P[o + 1], side), j = base.map((v, i) => v + d1[i] * L1), d2 = limbDir(P[o + 2], P[o + 3], side), e = j.map((v, i) => v + d2[i] * L2);
    segs.push([base, j, 0.05], [j, e, 0.045]); return e;
  };
  const sh = (s) => [s * 0.16, neck[1] - 0.04 * Math.cos(lean), neck[2] - 0.04 * Math.sin(lean)];
  const lh = limb(sh(-1), 2, -1, LEN.ua, LEN.la), rh = limb(sh(1), 6, 1, LEN.ua, LEN.la);
  limb([-0.09, hip[1], hip[2]], 10, -1, LEN.ul, LEN.ll); limb([0.09, hip[1], hip[2]], 14, 1, LEN.ul, LEN.ll);
  const robeTop = neck.map((v, i) => v - td[i] * 0.06), ext = Math.min(0.72, Math.max(0.1, P[0] - 0.16));
  const robeBot = [0, hip[1] - ext * Math.max(0.35, Math.cos(Math.min(lean, 1.4)) ), hip[2] - (lean > 1.2 ? 0.1 : 0)];
  return { segs, head, td, rh, lh, robeTop, robeBot, spread: 0.26 + 0.2 * clamp01((0.9 - P[0]) / 0.6) };
}

// animals: rigs of parts in local space (+z forward)
function rigs(THREE) {
  const S = (sx, sy, sz, x, y, z) => new THREE.SphereGeometry(1, 9, 7).scale(sx, sy, sz).translate(x, y, z);
  const C = (r, a, b) => { const g = new THREE.CylinderGeometry(r, r, 1, 6); const A = new THREE.Vector3(...a), Bv = new THREE.Vector3(...b), d = Bv.clone().sub(A);
    g.scale(1, d.length(), 1); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize())); g.translate(...A.clone().add(Bv).multiplyScalar(0.5).toArray()); return g; };
  const leg = (r, L) => new THREE.CylinderGeometry(r, r * 0.8, L, 5).translate(0, -L / 2, 0);
  return {
    camel: { body: mergeGeometries([S(0.5, 0.55, 1.05, 0, 1.55, 0), S(0.36, 0.42, 0.45, 0, 2.02, -0.05), C(0.14, [0, 1.65, 0.85], [0, 2.25, 1.35]),
      new THREE.BoxGeometry(0.22, 0.24, 0.55).translate(0, 2.3, 1.62), C(0.04, [0, 1.6, -1.0], [0, 1.0, -1.15])]),
      legs: [[-0.27, 1.22, 0.6, 0], [0.27, 1.22, 0.6, Math.PI], [-0.27, 1.22, -0.62, Math.PI], [0.27, 1.22, -0.62, 0]], legGeo: leg(0.07, 1.25), seat: [0, 2.3, -0.1], gap: 3.0, color: ['#c79a5b', '#b98a52', '#d4a96c', '#a87d4a'], legColor: '#9c7446', step: 3.4 },
    horse: { body: mergeGeometries([S(0.36, 0.45, 0.95, 0, 1.3, 0), C(0.15, [0, 1.45, 0.7], [0, 1.95, 1.05]), new THREE.BoxGeometry(0.2, 0.22, 0.58).rotateX(0.5).translate(0, 1.95, 1.3), C(0.06, [0, 1.45, -0.9], [0, 0.9, -1.15])]),
      legs: [[-0.2, 1.0, 0.55, 0], [0.2, 1.0, 0.55, Math.PI], [-0.2, 1.0, -0.55, Math.PI], [0.2, 1.0, -0.55, 0]], legGeo: leg(0.06, 1.0), seat: [0, 1.72, -0.1], gap: 2.6, color: ['#5a3a24', '#3b2a20', '#7a5638', '#d8d0c4', '#2a2420'], legColor: '#3b2a20', step: 5.5 },
    sheep: { body: mergeGeometries([S(0.32, 0.28, 0.44, 0, 0.58, 0), new THREE.BoxGeometry(0.16, 0.18, 0.26).translate(0, 0.72, 0.45)]),
      legs: [[-0.14, 0.38, 0.22, 0], [0.14, 0.38, 0.22, Math.PI], [-0.14, 0.38, -0.22, Math.PI], [0.14, 0.38, -0.22, 0]], legGeo: leg(0.035, 0.38), seat: [0, 0.8, 0], gap: 1.1, color: ['#efebe2', '#e6dfd2', '#f4f1ea', '#d9d0c0'], legColor: '#3c3430', step: 4 },
  };
}

export async function build(THREE, scene, camera, data, timeline, renderer) {
  const setFile = data.setfile || 'seerah';
  const SETS = await (await fetch(`/render/sets/${setFile}.json`)).json();
  const S = timeline.scenes, N = S.length, size = renderer.getSize(new THREE.Vector2());
  camera.near = 0.3; camera.far = 9000; camera.fov = 38; camera.updateProjectionMatrix();
  const glowTex = glowTexture(THREE), view = { cam: camera, tgt: new THREE.Vector3() };

  const resolve = (name) => { const s = SETS[name]; if (!s) throw new Error('unknown set ' + name); if (!s.extends) return s;
    const b = resolve(s.extends); return { ...b, ...s, features: [...(b.features || []), ...(s.features || [])], props: [...(b.props || []), ...(s.props || [])], shots: { ...(b.shots || {}), ...(s.shots || {}) }, labels: [...(b.labels || []), ...(s.labels || [])] }; };

  // ---- sky, lights, stars, moon ----
  const skyU = { top: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3() }, glow: { value: 0 }, sunCol: { value: new THREE.Color() } };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(7000, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: skyU,
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `uniform vec3 top, hor, sunDir, sunCol; uniform float glow; varying vec3 vP;
      void main(){ float k = pow(clamp(vP.y * 2.0, 0., 1.), 0.65); vec3 c = mix(hor, top, k);
        float s = max(dot(normalize(vP), normalize(sunDir)), 0.); c += sunCol * (pow(s, 12.) * 0.35 + pow(s, 400.) * 1.2) * glow; gl_FragColor = vec4(c, 1.); }` }));
  sky.layers.set(FX_LAYER); scene.add(sky);
  const hemi = new THREE.HemisphereLight('#fff', '#000', 1), sun = new THREE.DirectionalLight('#fff', 1); scene.add(hemi, sun, sun.target);
  const R0 = rng(99), starPos = [];
  for (let i = 0; i < 3500; i++) { const u = R0(), v = R0() * 0.95 + 0.03, th = u * Math.PI * 2, y = v, r = Math.sqrt(1 - y * y); starPos.push(Math.cos(th) * r * 6000, y * 6000, Math.sin(th) * r * 6000); }
  const starGeo = new THREE.BufferGeometry(); starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3));
  const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: '#ffffff', size: 2.2, sizeAttenuation: false, transparent: true, fog: false, depthWrite: false }));
  stars.layers.set(FX_LAYER); scene.add(stars);
  const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: crescentTexture(THREE), transparent: true, fog: false, depthWrite: false }));
  moon.scale.set(520, 520, 1); moon.layers.set(FX_LAYER); scene.add(moon);

  // ---- sets ----
  const sets = {}, used = [...new Set(data.scenes.map((s) => s.set))];
  for (const name of used) {
    const set = resolve(name), root = new THREE.Group(); root.visible = false; scene.add(root);
    let height, toWorld = null;
    if (set.type === 'map') { const m = buildMap(THREE, set, root); height = m.height; toWorld = m.toWorld; }
    else {
      height = makeHeight(set); root.add(buildTerrain(THREE, set, height));
      if (set.water) { const w = new THREE.Mesh(new THREE.PlaneGeometry((set.size || 1400) * 3, (set.size || 1400) * 3).rotateX(-Math.PI / 2), stdMat(THREE, set.water.color || '#2f7088', { r: 0.4 }));
        w.position.y = set.water.level; root.add(w); }
    }
    const ctx = { height, glowTex, view }, B = makeProps(THREE, ctx), props = [];
    for (const p of set.props || []) { if (!B[p.type]) throw new Error('unknown prop ' + p.type); const r = B[p.type](p); root.add(r.obj); props.push(r); }
    const labels = (set.labels || []).map((l) => { const at = l.ll ? toWorld(l.ll) : l.at; const s = textSprite(THREE, l.text, l.style || {}); s.userData.pos = [at[0], (l.y ?? 0) + height(at[0], at[1]), at[1]]; s.userData.size = l.size || 1; root.add(s); return s; });
    sets[name] = { set, root, height, toWorld, B, props, labels };
  }

  // ---- per-scene props, labels, fx ----
  const SC = data.scenes.map((sd, i) => {
    const st = sets[sd.set], out = { props: [], labels: [], fx: [] }, g = new THREE.Group(); g.visible = false; scene.add(g); out.group = g;
    const W = (p) => (p && p.ll && st.toWorld ? st.toWorld(p.ll) : p);
    for (const p of sd.props || []) { const r = st.B[p.type]({ ...p, pos: W(p.pos) || p.pos, path: p.path && st.toWorld && p.ll_path ? p.path.map(st.toWorld) : p.path }); g.add(r.obj); out.props.push(r); }
    for (const l of sd.labels || []) { const at = l.ll ? st.toWorld(l.ll) : l.at, s = textSprite(THREE, l.text, l.style || {});
      s.userData.pos = [at[0], (l.y ?? 3) + st.height(at[0], at[1]), at[1]]; s.userData.size = l.size || 1; s.userData.delay = l.delay ?? 0.6; g.add(s); out.labels.push(s); }
    for (const f of sd.fx || []) out.fx.push(makeFx(f, st, g));
    return out;
  });

  function makeFx(f, st, g) {
    const H = st.height, toW = (p) => (Array.isArray(p[0]) || typeof p[0] === 'number' ? p : p);
    if (f.type === 'glow') {
      const at = f.ll ? st.toWorld(f.ll) : f.at, y = (f.y ?? 2) + (f.abs ? 0 : H(at[0], at[1]));
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: f.color || '#fff1c4', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: f.depthTest ?? true }));
      sp.position.set(at[0], y, at[1]); sp.layers.set(FX_LAYER); g.add(sp);
      let beam = null;
      if (f.beam) { beam = new THREE.Mesh(new THREE.CylinderGeometry(f.beam * 0.6, f.beam, 600, 16, 1, true).translate(0, 300, 0), new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { col: { value: new THREE.Color(f.color || '#fff1c4') }, a: { value: 0 } },
        vertexShader: 'varying float vy; void main(){ vy = position.y / 600.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
        fragmentShader: 'uniform vec3 col; uniform float a; varying float vy; void main(){ gl_FragColor = vec4(col, a * pow(1. - vy, 3.) * 0.22); }' }));
        beam.position.set(at[0], y - 1, at[1]); beam.layers.set(FX_LAYER); g.add(beam); }
      return (tl, p) => { const k = sstep(f.from ?? 0.05, (f.from ?? 0.05) + 0.25, p) * (f.to != null ? 1 - sstep(f.to, f.to + 0.1, p) : 1), pulse = 1 + 0.08 * Math.sin(tl * 2.1);
        const sz = (f.size || 8) * pulse * (0.4 + 0.6 * k); sp.scale.set(sz, sz, 1); sp.material.opacity = k * (f.alpha ?? 0.75); if (beam) beam.material.uniforms.a.value = k; };
    }
    if (f.type === 'streak' || f.type === 'trail') { // light path through the air (streak) or route on ground (trail)
      const pts = (f.ll_path ? f.ll_path.map(st.toWorld) : f.path).map((q) => q.length === 3 ? new THREE.Vector3(...q) : new THREE.Vector3(q[0], (f.y ?? (f.type === 'trail' ? 1.5 : 30)) + H(q[0], q[1]), q[1]));
      if (f.lift) pts.forEach((v, i) => { v.y += Math.sin((i / (pts.length - 1)) * Math.PI) * f.lift; });
      const curve = new THREE.CatmullRomCurve3(pts), segs = 240, rad = f.width || (f.type === 'trail' ? 2.2 : 1.6);
      const tg = new THREE.TubeGeometry(curve, segs, rad, 6, false), col = new THREE.Color(f.color || (f.type === 'trail' ? '#e8b64a' : '#fff0c0'));
      const mat = f.type === 'trail' ? new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.95, depthWrite: false })
        : new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
      const tube = new THREE.Mesh(tg, mat); tube.renderOrder = 6; if (f.type === 'streak') tube.layers.set(FX_LAYER); g.add(tube);
      const head = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: col, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
      head.layers.set(FX_LAYER); g.add(head);
      const total = tg.index.count, per = total / segs;
      return (tl, p) => { const q = ease((p - (f.from ?? 0.08)) / ((f.dur ?? 0.7))); tube.visible = q > 0.002; tube.geometry.setDrawRange(0, Math.floor(segs * q) * per);
        const at = curve.getPointAt(Math.min(0.999, q)); head.position.copy(at); const sz = (f.head || rad * 9) * (q > 0 && q < 1 ? 1 : 0.6); head.scale.set(sz, sz, 1); head.visible = q > 0.002; };
    }
    if (f.type === 'birds') {
      const n = f.n || 60, R = rng(7), wing = new THREE.BufferGeometry();
      wing.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.3, -1, 0, -0.2, 0, 0, -0.1, 0, 0, 0.3, 1, 0, -0.2, 0, 0, -0.1], 3)); wing.computeVertexNormals();
      const im = new THREE.InstancedMesh(wing, new THREE.MeshBasicMaterial({ color: f.color || '#2a221c', side: THREE.DoubleSide }), n);
      const stones = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.25, 0), new THREE.MeshBasicMaterial({ color: '#5a3a26' }), n);
      g.add(im, stones); const off = Array.from({ length: n }, () => [(R() - 0.5) * (f.spread || 60), (R() - 0.5) * 12, (R() - 0.5) * (f.spread || 60), R(), R()]);
      const dm = new THREE.Object3D();
      return (tl, p) => {
        const q = clamp01((p - 0.02) / 0.7), a = new THREE.Vector3(...f.from), b = new THREE.Vector3(...f.to), c = a.clone().lerp(b, q);
        const dir = b.clone().sub(a).normalize(), yaw = Math.atan2(dir.x, dir.z);
        off.forEach((o, i) => {
          const fl = Math.sin(tl * 14 + o[3] * 20) * 0.9;
          dm.position.set(c.x + o[0] + Math.sin(tl + o[4] * 6) * 2, c.y + o[1] + Math.sin(tl * 1.7 + o[3] * 6), c.z + o[2]); dm.rotation.set(0, yaw, 0); dm.scale.setScalar(f.size || 1.6);
          dm.updateMatrix(); const m = dm.matrix.clone(); m.multiply(new THREE.Matrix4().makeRotationZ(fl * 0.4)); im.setMatrixAt(i, m);
          const drop = f.drop ? clamp01((p - 0.3 - o[3] * 0.4) / 0.25) : 0, sx = c.x + o[0], sz = c.z + o[2];
          dm.position.set(sx, drop > 0 ? lerp(c.y + o[1], H(sx, sz), drop * drop) : -999, sz); dm.rotation.set(0, 0, 0); dm.scale.setScalar(drop > 0 && drop < 1 ? 1 : 0); dm.updateMatrix(); stones.setMatrixAt(i, dm.matrix);
        });
        im.instanceMatrix.needsUpdate = true; stones.instanceMatrix.needsUpdate = true; im.visible = p > 0.01 && q < 1;
      };
    }
    if (f.type === 'rain' || f.type === 'wind') {
      const n = f.n || (f.type === 'rain' ? 1400 : 900), R = rng(3), im = new THREE.InstancedMesh(new THREE.BoxGeometry(f.type === 'rain' ? 0.03 : 0.25, f.type === 'rain' ? 0.9 : 0.06, 0.03),
        new THREE.MeshBasicMaterial({ color: f.type === 'rain' ? '#b8c6d8' : '#d8b98a', transparent: true, opacity: f.type === 'rain' ? 0.45 : 0.55, depthWrite: false }), n);
      im.layers.set(FX_LAYER); g.add(im); const seed = Array.from({ length: n }, () => [R(), R(), R()]), dm = new THREE.Object3D(), box = f.box || 60;
      return (tl, p) => {
        const c = f.at || [camera.position.x, camera.position.z], k = sstep(0.0, 0.15, p);
        seed.forEach((s, i) => {
          if (f.type === 'rain') { const y = 30 - ((tl * 22 + s[1] * 30) % 30); dm.position.set(c[0] + (s[0] - 0.5) * box, H(c[0], c[1]) + y, c[1] + (s[2] - 0.5) * box); dm.rotation.set(0, 0, 0.12); }
          else { const x = ((s[0] * box * 2 + tl * (f.speed || 28)) % (box * 2)) - box; dm.position.set(c[0] + x, H(c[0], c[1]) + 0.5 + s[1] * 14 + Math.sin(tl * 3 + s[2] * 9) * 1.2, c[1] + (s[2] - 0.5) * box * 2); dm.rotation.set(0, 0, Math.sin(tl * 5 + s[0] * 9) * 0.6); }
          dm.scale.setScalar(i < n * k ? 1 : 0); dm.updateMatrix(); im.setMatrixAt(i, dm.matrix);
        });
        im.instanceMatrix.needsUpdate = true;
      };
    }
    throw new Error('unknown fx ' + f.type);
  }

  // ---- actors: instanced stick figures + animals ----
  const RIG = rigs(THREE);
  const groupsOf = data.scenes.map((sd, i) => (sd.actors || []).map((a, gi) => layoutGroup(a, i, gi)));
  function layoutGroup(a, si, gi) {
    const R = rng(1000 + si * 37 + gi * 101 + (a.seed || 0)), n = a.n || 1, kind = a.kind || 'people', animal = kind !== 'people' ? RIG[kind] : a.mount ? RIG[a.mount] : null;
    const gap = a.gap || (animal ? animal.gap : 1.15), offs = [], form = a.form || (n === 1 ? 'one' : 'scatter');
    if (form === 'rows') { const cols = a.cols || Math.ceil(Math.sqrt(n)); for (let k = 0; k < n; k++) offs.push([((k % cols) - (cols - 1) / 2) * gap + (R() - 0.5) * 0.15 * gap, (Math.floor(k / cols) - (Math.ceil(n / cols) - 1) / 2) * gap * (a.rowGap || 1) + (R() - 0.5) * 0.15 * gap]); }
    else if (form === 'circle') { let r = a.r || 6, k = 0; while (k < n) { const m = Math.max(4, Math.floor((2 * Math.PI * r) / gap)); for (let j = 0; j < m && k < n; j++, k++) { const t = (j / m) * Math.PI * 2 + r; offs.push([Math.cos(t) * (r + (R() - 0.5) * 0.3), Math.sin(t) * (r + (R() - 0.5) * 0.3)]); } r += gap * 1.05; } }
    else if (form === 'line') { for (let k = 0; k < n; k++) offs.push([0, -k * gap]); }
    else if (form === 'one') offs.push([0, 0]);
    else { const [sx, sz] = a.spread || [Math.sqrt(n) * gap * 1.6, Math.sqrt(n) * gap * 1.6];
      for (let k = 0; k < n; k++) { let best = null; for (let t = 0; t < 12; t++) { const c = [(R() - 0.5) * sx, (R() - 0.5) * sz]; const d = offs.reduce((m, o) => Math.min(m, Math.hypot(o[0] - c[0], o[1] - c[1])), 9e9); if (!best || d > best[1]) best = [c, d]; if (d > gap) break; } offs.push(best[0]); } }
    const pal = Array.isArray(a.robe) ? a.robe : [a.robe || '#e9e2d2'], wpal = a.wrap === false ? null : Array.isArray(a.wrap) ? a.wrap : [a.wrap || '#f4f0e6'];
    const poses = Array.isArray(a.pose) ? a.pose : [a.pose || 'stand'];
    const mem = offs.map(([ox, oz], k) => ({ ox, oz, ph: R(), robe: new THREE.Color(pal[(R() * pal.length) | 0]).offsetHSL(0, 0, (R() - 0.5) * 0.04),
      wrap: wpal ? new THREE.Color(wpal[(R() * wpal.length) | 0]) : null, pose: poses[(R() * poses.length) | 0], acol: animal ? new THREE.Color(animal.color[(R() * animal.color.length) | 0]) : null, sc: (a.scale || 1) * (0.94 + R() * 0.12) }));
    return { a, kind, animal, mem, n };
  }
  const maxPeople = Math.max(1, ...groupsOf.map((gs, i) => gs.reduce((s, g) => s + (g.kind === 'people' ? g.n : 0), 0) + (i ? groupsOf[i - 1].reduce((s, g) => s + (g.kind === 'people' ? g.n : 0), 0) : 0)));
  const ink = '#26201c';
  const limbM = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 5), stdMat(THREE, ink, { r: 0.9 }), maxPeople * 9);
  const headM = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 9), stdMat(THREE, '#f1e9da', { r: 0.8 }), maxPeople);
  const wrapM = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1.06, 1, 10), stdMat(THREE, '#ffffff'), maxPeople);
  const robeM = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.42, 1, 1, 9), stdMat(THREE, '#ffffff'), maxPeople);
  const itemM = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), stdMat(THREE, '#ffffff', { r: 0.6 }), maxPeople);
  const bowM = new THREE.InstancedMesh(new THREE.TorusGeometry(0.55, 0.03, 4, 10, Math.PI * 0.9), stdMat(THREE, '#5a3c22'), maxPeople);
  for (const m of [limbM, headM, wrapM, robeM, itemM, bowM]) { m.count = 0; m.frustumCulled = false; scene.add(m); }
  const animalMeshes = {};
  for (const k of Object.keys(RIG)) {
    const cnt = Math.max(1, ...groupsOf.map((gs, i) => [...gs, ...(i ? groupsOf[i - 1] : [])].reduce((s, g) => s + (g.animal === RIG[k] ? g.n : 0), 0)));
    const body = new THREE.InstancedMesh(RIG[k].body, stdMat(THREE, '#ffffff'), cnt), legs = new THREE.InstancedMesh(RIG[k].legGeo, stdMat(THREE, RIG[k].legColor), cnt * 4);
    body.count = legs.count = 0; body.frustumCulled = legs.frustumCulled = false; scene.add(body, legs); animalMeshes[k] = { body, legs };
  }
  const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), vS = new THREE.Vector3();
  const segMat = (A, Bp, r, W, out) => { v1.set(...A); v2.set(...Bp); v3.subVectors(v2, v1); const L = v3.length() || 1e-4; tmpQ.setFromUnitVectors(UP, v3.divideScalar(L));
    out.compose(v1.add(v2).multiplyScalar(0.5), tmpQ, vS.set(r, L, r)); out.premultiply(W); return out; };
  const ITEMS = { sword: ['#b9bcc2', 0.05, 0.95, 0.02], spear: ['#5a3f28', 0.05, 2.4, 0.05], staff: ['#6a4a2c', 0.05, 1.7, 0.05], shovel: ['#6a4a2c', 0.05, 1.3, 0.05], brick: ['#b0835a', 0.42, 0.22, 0.3] };

  function groupState(G, tl, dur) { // returns per-member [x, z, heading, moving, phaseTime]
    const a = G.a, path = a.path, out = [];
    let base = a.pos || (path ? path[0] : [0, 0]), head = null, moving = 0, prog = 0, L = 0;
    if (path) { L = plen(path); prog = a.speed ? Math.min(L, Math.max(0, tl - (a.delay || 0)) * a.speed) : ease((tl - (a.delay || 0)) / ((a.dur || dur * 0.9) - (a.delay || 0))) * L; moving = prog > 0 && prog < L - 0.01 ? 1 : 0; }
    const faceH = typeof a.face === 'number' ? a.face * D2R : null;
    G.mem.forEach((m, k) => {
      let x, z, h, mv = moving;
      if (path && G.a.form === 'line') {
        const d = prog + m.oz, p0 = path[0], p1 = path[1], l0 = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) || 1;
        if (d < 0) { x = p0[0] + (p1[0] - p0[0]) / l0 * d; z = p0[1] + (p1[1] - p0[1]) / l0 * d; h = Math.atan2(p1[0] - p0[0], p1[1] - p0[1]); mv = moving; }
        else { const pp = along(path, clamp01(d / L)), pq = along(path, clamp01((d + 0.5) / L)); x = pp[0]; z = pp[1]; h = d < L - 0.5 ? Math.atan2(pq[0] - pp[0], pq[1] - pp[1]) : Math.atan2(path[path.length - 1][0] - path[path.length - 2][0], path[path.length - 1][1] - path[path.length - 2][1]); mv = d < L - 0.01 ? moving : 0; }
      }
      else {
        let c = base, hh = 0;
        if (path) { const pp = along(path, prog / L), pq = along(path, Math.min(1, (prog + 0.5) / L)); c = pp; hh = Math.atan2(pq[0] - pp[0], pq[1] - pp[1]); if (prog >= L - 0.01) { const pr = along(path, Math.max(0, (L - 0.5) / L)); hh = Math.atan2(c[0] - pr[0], c[1] - pr[1]); } }
        if (a.orbit) { const r = Math.hypot(m.ox, m.oz), ang = Math.atan2(m.oz, m.ox) - tl * a.orbit * D2R / Math.max(1, r / 8); x = c[0] + Math.cos(ang) * r; z = c[1] + Math.sin(ang) * r; h = Math.atan2(Math.sin(ang), -Math.cos(ang)) + Math.PI; mv = 1; }
        else {
          const rot = path ? hh : (faceH ?? 0), cs = Math.cos(rot), sn = Math.sin(rot);
          x = c[0] + m.ox * cs + m.oz * sn; z = c[1] - m.ox * sn + m.oz * cs;
          if (Array.isArray(a.face)) h = Math.atan2(a.face[0] - x, a.face[1] - z); else h = path ? hh : (faceH ?? 0);
          h += (m.ph - 0.5) * (a.jitter ?? 0.3);
        }
      }
      if (G.kind === 'sheep' && !path) { x += Math.sin(tl * 0.21 + m.ph * 9) * 0.6; z += Math.cos(tl * 0.17 + m.ph * 7) * 0.6; }
      out.push([x, z, h, mv]);
    });
    return out;
  }

  function drawActors(list, height) { // list: [{G, tl, dur, scale}]
    let np = 0, nl = 0, nItem = 0, nBow = 0; const ac = {}; for (const k in animalMeshes) ac[k] = 0;
    const W = new THREE.Matrix4(), M = new THREE.Matrix4(), hide = new THREE.Matrix4().makeScale(0, 0, 0);
    for (const { G, tl, dur, pop } of list) {
      if (pop <= 0.001) continue;
      const states = groupState(G, tl, dur), a = G.a;
      G.mem.forEach((m, k) => {
        const [x, z, h, mv] = states[k], y = height(x, z), sc = m.sc * pop;
        let riderY = y;
        if (G.animal) { // animal body + legs
          const key = Object.keys(RIG).find((q) => RIG[q] === G.animal), A = animalMeshes[key], j = ac[key]++;
          const bob = mv ? Math.abs(Math.sin(tl * G.animal.step + m.ph * 6)) * 0.08 : 0, graze = G.kind === 'sheep' && !mv ? Math.sin(tl * 0.8 + m.ph * 9) * 0.04 : 0;
          W.compose(v1.set(x, y + bob + graze, z), tmpQ.setFromAxisAngle(UP, h), vS.set(sc, sc, sc)); A.body.setMatrixAt(j, W); A.body.setColorAt(j, m.acol);
          G.animal.legs.forEach(([lx, ly, lz, ph], li) => { const sw = mv ? Math.sin(tl * G.animal.step + m.ph * 6 + ph) * 0.42 : 0;
            M.makeRotationX(sw).setPosition(lx, ly, lz); A.legs.setMatrixAt(j * 4 + li, W.clone().multiply(M)); });
          riderY = y + bob + G.animal.seat[1] * sc - POSE.ride[0] * sc;
          if (G.kind !== 'people') return;
        }
        const P = poseOf(G.animal ? 'ride' : m.pose, tl, m.ph, mv && !G.animal);
        const f = fk(P);
        W.compose(v1.set(x, G.animal ? riderY : y + (P[0] < 0.5 ? 0 : 0), z), tmpQ.setFromAxisAngle(UP, h), vS.set(sc, sc, sc));
        if (G.animal) W.multiply(M.makeTranslation(0, 0, G.animal.seat[2]));
        for (const [A2, B2, r] of f.segs) { if (a.robe !== false && G.animal && false) continue; segMat(A2, B2, r, W, M); limbM.setMatrixAt(nl++, M); }
        M.compose(v1.set(...f.head), tmpQ.identity(), vS.set(0.15, 0.155, 0.15)).premultiply(W); headM.setMatrixAt(np, M);
        if (m.wrap) { v2.set(...f.td); const tp = [f.head[0] + v2.x * 0.06, f.head[1] + v2.y * 0.06, f.head[2] + v2.z * 0.06]; tmpQ.setFromUnitVectors(UP, v2);
          M.compose(v1.set(...tp), tmpQ, vS.set(0.158, 0.1, 0.158)).premultiply(W); wrapM.setMatrixAt(np, M); wrapM.setColorAt(np, m.wrap); }
        else wrapM.setMatrixAt(np, hide);
        if (a.robe !== false) { segMat(f.robeBot, f.robeTop, 1, W, M); M.multiply(tmpM.makeScale(f.spread * (G.animal ? 0.8 : 1), 1, f.spread * 0.85)); robeM.setMatrixAt(np, M); robeM.setColorAt(np, m.robe); }
        else robeM.setMatrixAt(np, hide);
        const it = a.hold && ITEMS[a.hold];
        if (it) { const hand = f.rh, d = a.hold === 'spear' || a.hold === 'staff' ? [0, 1, 0.08] : limbDir(P[8], P[9], 1);
          const c = a.hold === 'brick' ? [(f.rh[0] + f.lh[0]) / 2, (f.rh[1] + f.lh[1]) / 2 + 0.12, (f.rh[2] + f.lh[2]) / 2] : hand.map((v, i) => v + d[i] * it[2] * (a.hold === 'spear' || a.hold === 'staff' ? 0.25 : 0.5));
          v3.set(...d).normalize(); tmpQ.setFromUnitVectors(UP, v3); M.compose(v1.set(...c), tmpQ, vS.set(it[1], it[2], it[3])).premultiply(W); itemM.setMatrixAt(nItem, M); itemM.setColorAt(nItem++, new THREE.Color(it[0])); }
        if (a.hold === 'bow') { M.compose(v1.set(...f.lh), tmpQ.setFromAxisAngle(UP, Math.PI / 2), vS.set(1, 1, 1)).premultiply(W); M.multiply(tmpM.makeRotationZ(-Math.PI * 0.45)); bowM.setMatrixAt(nBow++, M); }
        np++;
      });
    }
    limbM.count = nl; headM.count = wrapM.count = robeM.count = np; itemM.count = nItem; bowM.count = nBow;
    for (const m of [limbM, headM, wrapM, robeM, itemM, bowM]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
    for (const k in animalMeshes) { const A = animalMeshes[k]; A.body.count = ac[k]; A.legs.count = ac[k] * 4; A.body.instanceMatrix.needsUpdate = A.legs.instanceMatrix.needsUpdate = true; if (A.body.instanceColor) A.body.instanceColor.needsUpdate = true; }
  }

  // ---- camera ----
  const shotOf = (i) => { const sd = data.scenes[i], st = sets[sd.set].set, c = sd.cam || {}, base = (st.shots || {})[c.shot || 'wide'];
    if (!base) throw new Error(`scene ${i}: unknown shot ${c.shot} in set ${sd.set}`); return { orbit: 0.5, zoom: -0.06, rise: 0, fov: 38, ...base, ...c }; };
  const SHOT = data.scenes.map((_, i) => shotOf(i));
  function camAt(i, tl) {
    const s = SHOT[i], dur = S[i].end - S[i].start, q = clamp01(tl / dur), st = sets[data.scenes[i].set];
    let tgt = s.ll ? [...st.toWorld(s.ll)] : [s.target[0], s.target[1], s.target[2]];
    if (s.ll) tgt = [tgt[0], s.y ?? 4, tgt[1]];
    if (!s.ll && !s.abs) tgt[1] = st.height(tgt[0], tgt[2]) + (tgt[1] ?? 1.6); // target y is relative to the ground
    if (s.pan) { tgt[0] += s.pan[0] * q; tgt[2] += s.pan[1] * q; }
    return { tgt, dist: s.dist * (1 + s.zoom * q), pitch: s.pitch + s.rise * q, yaw: s.yaw + s.orbit * tl, fov: s.fov };
  }
  const sameSet = (i) => i > 0 && data.scenes[i].set === data.scenes[i - 1].set && (data.scenes[i].time || sets[data.scenes[i].set].set.time) === (data.scenes[i - 1].time || sets[data.scenes[i - 1].set].set.time) && !data.scenes[i].cut;

  const inkP = makeInk(THREE, renderer, size.x, size.y, camera);
  let lastSet = null, lastTime = null;
  function applyTime(name) {
    const T = TIMES[name] || TIMES.day; skyU.top.value.set(T.top); skyU.hor.value.set(T.hor); skyU.glow.value = T.glow; skyU.sunCol.value.set(T.sun);
    skyU.sunDir.value.set(...T.dir); hemi.color.set(T.hs); hemi.groundColor.set(T.hg); hemi.intensity = T.hI; sun.color.set(T.sun); sun.intensity = T.sunI;
    stars.material.opacity = T.stars; stars.visible = T.stars > 0; moon.visible = name === 'night'; return T;
  }

  function update(t) {
    let i = S.findIndex((s) => t < s.end); if (i < 0) i = N - 1;
    const sd = data.scenes[i], tl = t - S[i].start, dur = S[i].end - S[i].start, p = clamp01(tl / dur), st = sets[sd.set], set = st.set;
    // set + time of day
    if (lastSet !== sd.set) { for (const k in sets) sets[k].root.visible = k === sd.set; lastSet = sd.set; }
    const tname = sd.time || set.time || 'day';
    if (lastTime !== tname + sd.set) {
      const T = applyTime(tname), fogC = new THREE.Color(T.hor);
      scene.fog = set.fog === false ? null : new THREE.Fog(fogC, (set.fog || [400, 2400])[0], (set.fog || [400, 2400])[1]); scene.background = fogC;
      inkP.U.inkFar.value.set(...(set.inkFar || [220, 650])); lastTime = tname + sd.set;
    }
    if (sd.wind) { const k = sstep(0.15, 0.4, p); scene.fog.near = lerp((set.fog || [400])[0], 60, k); scene.fog.far = lerp((set.fog || [400, 2400])[1], 700, k); scene.fog.color.set(TIMES[tname].hor).lerp(new THREE.Color('#b99a70'), k * 0.8); }
    sun.position.set(...TIMES[tname].dir.map((v) => v * 500)); sun.target.position.set(0, 0, 0);

    // camera with glide from the previous shot (same set) — otherwise a cut under the dip to black
    let c = camAt(i, tl);
    if (sameSet(i)) { const prev = camAt(i - 1, S[i - 1].end - S[i - 1].start), k = ease(tl / 2.4);
      let dy = c.yaw - prev.yaw; dy = ((dy + 540) % 360) - 180;
      c = { tgt: prev.tgt.map((v, j) => lerp(v, c.tgt[j], k)), dist: lerp(prev.dist, c.dist, k), pitch: lerp(prev.pitch, c.pitch, k), yaw: prev.yaw + dy * k, fov: lerp(prev.fov, c.fov, k) }; }
    const pr = c.pitch * D2R, yw = c.yaw * D2R;
    camera.position.set(c.tgt[0] + c.dist * Math.cos(pr) * Math.sin(yw), c.tgt[1] + c.dist * Math.sin(pr), c.tgt[2] + c.dist * Math.cos(pr) * Math.cos(yw));
    { const P = camera.position, [tx, ty, tz] = c.tgt; let need = st.height(P.x, P.z) + 1.5; // raise the camera until the view clears the ground
      if (set.type !== 'map') for (let k = 1; k <= 28; k++) { const f = 0.1 + 0.9 * k / 28, h = st.height(tx + (P.x - tx) * f, tz + (P.z - tz) * f) + (f < 0.3 ? 0.5 : 1.2); need = Math.max(need, ty + (h - ty) / f); }
      if (P.y < need) P.y = need; }
    view.tgt.set(c.tgt[0], c.tgt[1], c.tgt[2]);
    // portrait (Shorts): wider vertical FOV so the frame keeps a similar subject width
    camera.fov = size.y > size.x ? 2 * Math.atan(Math.tan(c.fov * D2R / 2) * 1.6) / D2R : c.fov; camera.updateProjectionMatrix(); camera.lookAt(c.tgt[0], c.tgt[1], c.tgt[2]);
    moon.position.set(camera.position.x + 2600, camera.position.y + 2200, camera.position.z - 4000);
    stars.position.copy(camera.position);

    // scene groups (props / labels / fx)
    SC.forEach((o, j) => { o.group.visible = j === i; });
    const o = SC[i];
    o.props.forEach((r) => r.update && r.update(tl, p, sd));
    o.fx.forEach((fx) => fx(tl, p));
    st.props.forEach((r) => r.update && r.update(tl, p, sd));
    for (const s of [...o.labels, ...st.labels]) {
      const k = s.userData.delay != null ? sstep(s.userData.delay, s.userData.delay + 0.6, tl) : 1; s.material.opacity = k;
      s.position.set(...s.userData.pos); const d = camera.position.distanceTo(s.position) * 0.07 * s.userData.size * (camera.fov / 38);
      s.scale.set(d * s.userData.aspect * 0.5, d * 0.5, 1);
    }

    // actors: pop in/out unless the same group id continues
    const list = [], cur = groupsOf[i], ids = new Set(cur.map((G) => G.a.id).filter(Boolean));
    const prevIds = new Set(i > 0 && sameSet(i) ? groupsOf[i - 1].map((G) => G.a.id).filter(Boolean) : []);
    for (const G of cur) list.push({ G, tl, dur, pop: G.a.id && prevIds.has(G.a.id) ? 1 : sameSet(i) ? ease((tl - 0.25) / 0.4) : 1 });
    if (sameSet(i) && tl < 0.4) for (const G of groupsOf[i - 1]) if (!(G.a.id && ids.has(G.a.id))) list.push({ G, tl: tl + S[i - 1].end - S[i - 1].start, dur: S[i - 1].end - S[i - 1].start, pop: 1 - ease(tl / 0.35) });
    drawActors(list, st.height);

    // dip to black between sets / times, plus global fade in/out
    let dim = 1;
    const fadeLen = 0.55;
    if (i > 0 && !sameSet(i)) dim = Math.min(dim, sstep(0, fadeLen, tl));
    if (i < N - 1 && !sameSet(i + 1)) dim = Math.min(dim, sstep(0, fadeLen, S[i].end - t));
    dim = Math.min(dim, sstep(0, 1.2, t), sstep(0, 2.0, timeline.duration - t));
    inkP.U.dim.value = dim;
  }

  return { update, render: () => inkP.draw(scene, camera) };
}
