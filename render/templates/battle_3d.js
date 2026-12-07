// Battle map template: painted low-poly terrain, ink outlines, sky gradient, soldier figures with banners,
// dust, camera glides/shake, animated move arrows, cold-open replay + rewind.
// Everything is a pure function of time t -> deterministic frames.

const clamp01 = (x) => Math.max(0, Math.min(1, x));
const ease = (x) => { x = clamp01(x); return x * x * x * (x * (x * 6 - 15) + 10); }; // smootherstep
const lerp = (a, b, k) => a + (b - a) * k;
const LABEL_LAYER = 2;

function rng(seed) { // mulberry32
  return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

function along(path, p) { // point on polyline at length fraction p
  const seg = []; let total = 0;
  for (let i = 1; i < path.length; i++) { const l = Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]); seg.push(l); total += l; }
  let d = clamp01(p) * total;
  for (let i = 0; i < seg.length; i++) {
    if (d <= seg[i] || i === seg.length - 1) { const k = seg[i] ? clamp01(d / seg[i]) : 1;
      return [lerp(path[i][0], path[i + 1][0], k), lerp(path[i][1], path[i + 1][1], k)]; }
    d -= seg[i];
  }
  return path[path.length - 1];
}

function labelSprite(THREE, text, dot) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 160;
  const g = c.getContext('2d');
  g.font = '800 80px Inter, "DejaVu Sans", sans-serif'; g.textBaseline = 'middle';
  const tw = g.measureText(text).width, w = tw + (dot ? 130 : 80), x0 = 512 - w / 2;
  g.fillStyle = 'rgba(12,10,14,0.78)'; g.beginPath(); g.roundRect(x0, 22, w, 116, 58); g.fill();
  if (dot) { g.fillStyle = dot; g.beginPath(); g.arc(x0 + 62, 80, 22, 0, 7); g.fill(); }
  g.fillStyle = '#fff'; g.fillText(text, x0 + (dot ? 100 : 40), 82);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  s.renderOrder = 10; s.userData.aspect = 1024 / 160; s.layers.set(LABEL_LAYER);
  return s;
}

// ---------- ink outline post pass (depth + normal edges) ----------
function makeInk(THREE, renderer, w, h) {
  const rt = new THREE.WebGLRenderTarget(w, h, { depthTexture: new THREE.DepthTexture(w, h, THREE.FloatType) });
  const normalMat = new THREE.MeshNormalMaterial();
  const colorRT = new THREE.WebGLRenderTarget(w, h, { samples: 0, type: THREE.HalfFloatType });
    const mat = new THREE.ShaderMaterial({
    uniforms: { tColor: { value: colorRT.texture }, tNormal: { value: rt.texture }, tDepth: { value: rt.depthTexture },
      texel: { value: new THREE.Vector2(1 / w, 1 / h) }, cNear: { value: 0.5 }, cFar: { value: 2000 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `
      #include <packing>
      uniform sampler2D tColor, tNormal, tDepth; uniform vec2 texel; uniform float cNear, cFar; varying vec2 vUv;
      float z(vec2 uv){ return -perspectiveDepthToViewZ(texture2D(tDepth, uv).x, cNear, cFar); }
      void main(){
        vec4 col = texture2D(tColor, vUv);
        float zc = z(vUv); vec3 nc = texture2D(tNormal, vUv).xyz;
        float e = 0.0; float r = mix(2.2, 1.2, clamp((zc - 20.0) / 120.0, 0.0, 1.0));
        for (int i = 0; i < 8; i++) {
          float a = float(i) * 0.785398; vec2 o = vec2(cos(a), sin(a)) * texel * r;
          float zq = z(vUv + o); vec3 nq = texture2D(tNormal, vUv + o).xyz;
          e = max(e, smoothstep(0.015, 0.05, (zq - zc) / zc));          // silhouette / depth jump
          e = max(e, smoothstep(0.35, 0.6, distance(nc, nq)) * 0.7);      // crease
        }
        e *= 1.0 - smoothstep(180.0, 420.0, zc);                          // fade far away
        gl_FragColor = vec4(mix(col.rgb, vec3(0.004, 0.002, 0.003), e * 0.9), 1.0);
        #include <colorspace_fragment>
      }` ,
    depthTest: false, depthWrite: false,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat), fsScene = new THREE.Scene(), fsCam = new THREE.Camera();
  fsScene.add(quad);
  return (scene, camera) => {
    camera.layers.set(0); camera.layers.enable(1);
    renderer.setRenderTarget(colorRT); renderer.render(scene, camera);
    const bg = scene.background, fog = scene.fog; scene.background = null; scene.fog = null; scene.overrideMaterial = normalMat; camera.layers.disable(1);
    renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(scene, camera);
    scene.overrideMaterial = null; scene.background = bg; scene.fog = fog;
    renderer.setRenderTarget(null); renderer.render(fsScene, fsCam);
    camera.layers.set(LABEL_LAYER); scene.background = null; renderer.autoClear = false; renderer.render(scene, camera); renderer.autoClear = true; scene.background = bg;
    camera.layers.set(0);
  };
}

export function build(THREE, scene, camera, data, timeline, renderer) {
  const W = data.world, R = rng(7), S = timeline.scenes;
  const sizeV = renderer.getSize(new THREE.Vector2());

  // ---- sky + light (golden desert) ----
  const horizon = new THREE.Color('#f2d6a2'), top = new THREE.Color('#5d8fd0');
  scene.fog = new THREE.Fog(horizon, 140, 520);
  const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: top }, hor: { value: horizon } },
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: 'uniform vec3 top, hor; varying vec3 vP; void main(){ float k = pow(clamp(vP.y * 2.2, 0., 1.), 0.7); gl_FragColor = vec4(mix(hor, top, k), 1.); }',
  }));
  scene.add(sky); scene.background = horizon;
  scene.add(new THREE.HemisphereLight('#fff4e0', '#8a6243', 1.6));
  const sun = new THREE.DirectionalLight('#ffd49a', 2.6); sun.position.set(-70, 80, 50); scene.add(sun);

  // ---- terrain ----
  const noise = (x, z) => Math.sin(x * 0.11) * Math.cos(z * 0.13) * 0.6 + Math.sin(x * 0.037 + z * 0.05) * 1.2 + Math.sin(x * 0.31 + z * 0.27) * 0.15;
  const height = (x, z) => {
    let h = noise(x, z) * 0.6;
    for (const b of W.landmarks) {
      const dx = (x - b.pos[0]) / (b.size[0] / 2), dz = (z - b.pos[1]) / (b.size[1] / 2), r2 = dx * dx + dz * dz;
      if (b.type === 'mountain') h += b.height * Math.exp(-r2 * 1.4) * (1 + 0.3 * Math.sin(x * 0.4) * Math.cos(z * 0.5));
      else h += b.height * Math.max(0, 1 - r2) ** 1.5;
    }
    return h;
  };
  const geo = new THREE.PlaneGeometry(600, 600, 200, 200); geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position, cols = [];
  const cLow = new THREE.Color('#e0b878'), cMid = new THREE.Color('#b9844f'), cHigh = new THREE.Color('#7a5238');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), y = height(x, z); pos.setY(i, y);
    const c = y < 2 ? cLow.clone().lerp(cMid, clamp01(y / 2)) : cMid.clone().lerp(cHigh, clamp01((y - 2) / 10));
    c.offsetHSL(0, 0, (R() - 0.5) * 0.05); cols.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  const ground = new THREE.Mesh(geo.toNonIndexed(), new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 }));
  ground.geometry.computeVertexNormals(); scene.add(ground);

  // scattered rocks and shrubs for depth (away from unit start areas)
  const near = (x, z) => W.units.some((u) => Math.abs(x - u.pos[0]) < u.cols * 0.8 + 4 && Math.abs(z - u.pos[1]) < u.rows + 4);
  const props = [[new THREE.DodecahedronGeometry(0.9, 0), '#8d7a68', 140], [new THREE.IcosahedronGeometry(0.7, 0), '#6f8a4a', 110]];
  const dm = new THREE.Object3D();
  for (const [g, col, n] of props) {
    const im = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: col, flatShading: true, roughness: 1 }), n);
    for (let i = 0; i < n; i++) {
      let x, z; do { x = (R() - 0.5) * 160; z = (R() - 0.5) * 130; } while (near(x, z));
      const s = 0.5 + R() * 1.4; dm.position.set(x, height(x, z) + 0.2 * s, z); dm.rotation.set(R() * 3, R() * 3, R() * 3);
      dm.scale.set(s, s * (0.6 + R() * 0.5), s); dm.updateMatrix(); im.setMatrixAt(i, dm.matrix);
    }
    scene.add(im);
  }

  // ---- landmark labels ----
  const labels = [];
  for (const l of W.landmarks) {
    const s = labelSprite(THREE, l.label);
    const at = l.type === 'mountain' ? [l.pos[0], height(l.pos[0], l.pos[1]) + 7, l.pos[1]] : [l.pos[0] + l.size[0] * 0.9, height(l.pos[0], l.pos[1]) * 0.5 + 1, l.pos[1] + l.size[1] * 0.6];
    s.userData.at = () => at; scene.add(s); labels.push(s);
  }

  // ---- units: soldier figures, banners, contact shadows ----
  const G = {
    body: new THREE.CylinderGeometry(0.22, 0.3, 0.95, 6).translate(0, 0.48, 0),
    head: new THREE.IcosahedronGeometry(0.2, 0).translate(0, 1.13, 0),
    spear: new THREE.BoxGeometry(0.05, 2.0, 0.05).translate(0.3, 1.0, 0.05),
    shield: new THREE.CylinderGeometry(0.28, 0.28, 0.06, 8).rotateX(Math.PI / 2).translate(-0.12, 0.62, 0.26),
    horse: new THREE.BoxGeometry(0.5, 0.7, 1.5).translate(0, 0.75, 0),
    rider: new THREE.CylinderGeometry(0.2, 0.26, 0.8, 6).translate(0, 1.5, 0),
    rhead: new THREE.IcosahedronGeometry(0.19, 0).translate(0, 2.05, 0),
    blob: new THREE.CircleGeometry(0.55, 10).rotateX(-Math.PI / 2),
  };
  const shadowMat = new THREE.MeshBasicMaterial({ color: '#3a2414', transparent: true, opacity: 0.35, depthWrite: false });
  const units = {};
  for (const u of W.units) {
    const n = u.cols * u.rows, cav = u.shape === 'cavalry';
    const team = new THREE.MeshStandardMaterial({ color: u.color, flatShading: true, roughness: 0.7 });
    const parts = cav
      ? [[G.horse, '#5a3a24'], [G.rider, team], [G.rhead, '#d9b38c'], [G.spear.clone().translate(0, 0.6, 0), '#3b2a1a']]
      : [[G.body, team], [G.head, '#d9b38c'], [G.spear, '#3b2a1a'], [G.shield, new THREE.Color(u.color).multiplyScalar(0.6)]];
    const meshes = parts.map(([g, m]) => {
      const mat = m.isMaterial ? m : new THREE.MeshStandardMaterial({ color: m, flatShading: true, roughness: 0.8 });
      const im = new THREE.InstancedMesh(g, mat, n); scene.add(im); return im;
    });
    const blobs = new THREE.InstancedMesh(G.blob, shadowMat, n); blobs.renderOrder = 1; blobs.layers.set(1); scene.add(blobs);
    const offs = [];
    for (let r = 0; r < u.rows; r++) for (let c = 0; c < u.cols; c++)
      offs.push([(c - (u.cols - 1) / 2) * (cav ? 1.5 : 1.15) + (R() - 0.5) * 0.35, (r - (u.rows - 1) / 2) * (cav ? 2.0 : 1.3) + (R() - 0.5) * 0.35, R()]);
    // banner: pole + waving flag
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 4.2, 5).translate(0, 2.1, 0), new THREE.MeshStandardMaterial({ color: '#3b2a1a' }));
    const flagGeo = new THREE.PlaneGeometry(2.0, 1.2, 8, 1).translate(1.0, 3.5, 0);
    const flag = new THREE.Mesh(flagGeo, new THREE.MeshStandardMaterial({ color: u.color, side: THREE.DoubleSide, flatShading: true }));
    const banner = new THREE.Group(); banner.add(pole, flag); scene.add(banner);
    const lab = labelSprite(THREE, u.label, u.color); scene.add(lab); labels.push(lab);
    units[u.id] = { u, meshes, blobs, offs, n, lab, banner, flag, flagBase: flagGeo.attributes.position.array.slice(), cav };
  }

  // ---- moves: arrows ----
  const moves = [];
  S.forEach((sc, i) => (data.scenes[i].moves || []).forEach((m) => {
    const N = 80, pts = []; for (let k = 0; k <= N; k++) pts.push(along(m.path, k / N));
    const vtx = [], idx = [];
    pts.forEach((p, k) => {
      const q = pts[Math.min(k + 1, N)], o = pts[Math.max(k - 1, 0)];
      let dx = q[0] - o[0], dz = q[1] - o[1]; const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
      const w = 0.8 + 0.4 * (k / N); const y = (x, z) => height(x, z) + 0.4;
      vtx.push(p[0] - dz * w, y(p[0] - dz * w, p[1] + dx * w), p[1] + dx * w, p[0] + dz * w, y(p[0] + dz * w, p[1] - dx * w), p[1] - dx * w);
      if (k < N) { const a = k * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(vtx, 3)); g.setIndex(idx);
    const col = new THREE.Color(units[m.unit].u.color).offsetHSL(0, 0.1, 0.08);
    const mat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false });
    const ribbon = new THREE.Mesh(g, mat); ribbon.renderOrder = 5; scene.add(ribbon);
    const head = new THREE.Mesh(new THREE.ConeGeometry(2.0, 3.6, 3), mat); head.renderOrder = 5; scene.add(head);
    moves.push({ ...m, start: sc.start, end: sc.end, ribbon, head, idxCount: idx.length });
  }));

  // ---- dust puffs ----
  const DUST = 160, dust = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0),
    new THREE.MeshBasicMaterial({ color: '#e9cf9e', transparent: true, opacity: 0.32, depthWrite: false }), DUST);
  dust.renderOrder = 4; dust.layers.set(1); scene.add(dust);
  const dustSeed = Array.from({ length: DUST }, () => [R(), R(), R()]);

  const moveP = (m, t) => ease((t - m.start) / ((m.end - m.start) * 0.85));
  function unitState(id, t) {
    const st = { pos: units[id].u.pos, kept: null, keepN: 0, moving: 0, dir: units[id].u.face ?? (units[id].u.pos[1] < 0 ? 0 : Math.PI), m: null, p: 0 };
    for (const m of moves) {
      if (m.unit !== id || t < m.start) continue;
      const p = moveP(m, t);
      if (m.keep) { st.kept = m.path[0]; st.keepN = Math.round(units[id].n * m.keep); }
      const a = along(m.path, Math.max(0, p - 0.01)), b = along(m.path, Math.min(1, p + 0.01));
      if (p < 1) st.dir = Math.atan2(b[0] - a[0], b[1] - a[1]);
      st.pos = along(m.path, p);
      if (p > 0 && p < 1) { st.moving = Math.sin(Math.PI * p); st.m = m; st.p = p; }
    }
    return st;
  }

  // world time: a "flash" scene replays another scene (cold open); the scene after it rewinds fast
  function worldTime(t, i) {
    const d = data.scenes[i], sc = S[i];
    if (d.flash != null) { const r = S[d.flash]; return r.start + clamp01((t - sc.start) / (sc.end - sc.start)) * (r.end - r.start); }
    const prev = i > 0 ? data.scenes[i - 1] : null;
    if (prev && prev.flash != null && t - sc.start < 1.0) return lerp(S[prev.flash].end, t, ease(t - sc.start));
    return t;
  }

  const dummy = new THREE.Object3D(), camOf = (c) => ({ tx: c.target[0], tz: c.target[1], dist: c.dist, pitch: c.pitch, yaw: c.yaw });
  const ink = makeInk(THREE, renderer, sizeV.x, sizeV.y);

  function update(tReal) {
    let i = S.findIndex((s) => tReal < s.end); if (i < 0) i = S.length - 1;
    const t = worldTime(tReal, i);

    // camera: smootherstep glide from previous shot, slow creep, optional impact shake
    const sc = S[i], cur = camOf(data.scenes[i].camera), prev = camOf(data.scenes[Math.max(0, i - 1)].camera);
    const k = i === 0 ? 1 : ease((tReal - sc.start) / 1.5), local = tReal - sc.start;
    const tx = lerp(prev.tx, cur.tx, k), tz = lerp(prev.tz, cur.tz, k);
    const dist = lerp(prev.dist, cur.dist, k) * (1 - 0.006 * local);
    const pitch = lerp(prev.pitch, cur.pitch, k) * Math.PI / 180, yaw = (lerp(prev.yaw, cur.yaw, k) + 180 + local * 1.6) * Math.PI / 180;
    const ty = height(tx, tz) + 1;
    camera.position.set(tx + dist * Math.cos(pitch) * Math.sin(yaw), ty + dist * Math.sin(pitch), tz + dist * Math.cos(pitch) * Math.cos(yaw));
    const imp = data.scenes[i].impact || (data.scenes[i].flash != null && data.scenes[data.scenes[i].flash].impact);
    if (imp) { const a = 0.35 * Math.exp(-((local - 1.6) ** 2) * 1.5); camera.position.x += Math.sin(tReal * 53) * a; camera.position.y += Math.cos(tReal * 47) * a; }
    camera.lookAt(tx, ty, tz);

    // units
    let di = 0;
    for (const id in units) {
      const U = units[id], st = unitState(id, t);
      const cs = Math.cos(st.dir), sn = Math.sin(st.dir);
      U.offs.forEach((o, j) => {
        const kept = j < st.keepN, base = kept ? st.kept : st.pos, mv = kept ? 0 : st.moving;
        const ox = o[0] * cs + o[1] * sn, oz = -o[0] * sn + o[1] * cs; // rotate formation to heading
        const x = base[0] + ox, z = base[1] + oz, y = height(x, z);
        const ph = tReal * (U.cav ? 11 : 8) + o[2] * 6.28;
        dummy.position.set(x, y + (mv ? Math.abs(Math.sin(ph)) * (U.cav ? 0.35 : 0.18) : 0), z);
        dummy.rotation.set(mv ? 0.12 : 0, st.dir + (o[2] - 0.5) * 0.25, mv ? Math.sin(ph) * 0.06 : 0);
        dummy.updateMatrix(); U.meshes.forEach((m) => m.setMatrixAt(j, dummy.matrix));
        dummy.position.y = y + 0.06; dummy.rotation.set(0, 0, 0); dummy.updateMatrix(); U.blobs.setMatrixAt(j, dummy.matrix);
      });
      U.meshes.forEach((m) => (m.instanceMatrix.needsUpdate = true)); U.blobs.instanceMatrix.needsUpdate = true;
      // banner at the front-left of the formation, flag waves
      const bx = st.pos[0] + (-(U.u.cols / 2) * 1.2) * cs, bz = st.pos[1] - (-(U.u.cols / 2) * 1.2) * sn;
      U.banner.position.set(bx, height(bx, bz), bz); U.banner.rotation.y = st.dir - Math.PI / 2;
      const fa = U.flag.geometry.attributes.position, fb = U.flagBase;
      for (let v = 0; v < fa.count; v++) { const fx = fb[v * 3]; fa.array[v * 3 + 2] = Math.sin(fx * 2.2 - tReal * 6) * 0.25 * fx; }
      fa.needsUpdate = true;
      U.lab.userData.at = () => [st.pos[0], height(st.pos[0], st.pos[1]) + 6, st.pos[1]];
      // dust behind moving units
      if (st.m) for (let q = 0; q < 26 && di < DUST; q++, di++) {
        const s = dustSeed[di], back = along(st.m.path, Math.max(0, st.p - 0.02 - s[0] * 0.12));
        const age = s[0], sz = (0.8 + age * 2.2) * st.moving;
        dummy.position.set(back[0] + (s[1] - 0.5) * U.u.cols, height(back[0], back[1]) + 0.6 + age * 1.5, back[1] + (s[2] - 0.5) * U.u.rows * 1.4);
        dummy.rotation.set(s[1] * 6, s[2] * 6, 0); dummy.scale.setScalar(sz); dummy.updateMatrix(); dust.setMatrixAt(di, dummy.matrix);
      }
      dummy.scale.setScalar(1);
    }
    for (; di < DUST; di++) { dummy.position.set(0, -999, 0); dummy.updateMatrix(); dust.setMatrixAt(di, dummy.matrix); }
    dust.instanceMatrix.needsUpdate = true;

    // arrows grow during their scene, fade 1.5 s after
    for (const m of moves) {
      const p = moveP(m, t), fade = t < m.start ? 0 : 1 - clamp01((t - m.end) / 1.5);
      m.ribbon.visible = m.head.visible = fade > 0 && p > 0.01;
      m.ribbon.material.opacity = 0.88 * fade;
      m.ribbon.geometry.setDrawRange(0, Math.floor(m.idxCount * p / 6) * 6);
      const a = along(m.path, p), b = along(m.path, Math.min(1, p + 0.01));
      m.head.position.set(a[0], height(a[0], a[1]) + 0.9, a[1]);
      const dir = new THREE.Vector3(b[0] - a[0], 0, b[1] - a[1]);
      if (dir.lengthSq() > 1e-6) m.head.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    }

    // labels keep a fixed screen size
    for (const s of labels) {
      const [x, y, z] = s.userData.at(); s.position.set(x, y, z);
      const d = camera.position.distanceTo(s.position) * 0.055;
      s.scale.set(d * s.userData.aspect * 0.5, d * 0.5, 1);
    }
  }

  return { update, render: () => (window.NOINK ? renderer.render(scene, camera) : ink(scene, camera)) };
}
