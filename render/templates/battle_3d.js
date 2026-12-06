// Battle map template: low-poly terrain, landmark mountains/hills, army formations, animated move arrows.
// Everything is a pure function of time t -> deterministic frames.

const ease = (x) => (x < 0 ? 0 : x > 1 ? 1 : x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2);
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const lerp = (a, b, k) => a + (b - a) * k;

function rng(seed) { // mulberry32
  return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// point along polyline at fraction p (by length)
function along(path, p) {
  const seg = []; let total = 0;
  for (let i = 1; i < path.length; i++) { const l = Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]); seg.push(l); total += l; }
  let d = p * total;
  for (let i = 0; i < seg.length; i++) {
    if (d <= seg[i] || i === seg.length - 1) { const k = seg[i] ? clamp01(d / seg[i]) : 1;
      return [lerp(path[i][0], path[i + 1][0], k), lerp(path[i][1], path[i + 1][1], k)]; }
    d -= seg[i];
  }
  return path[path.length - 1];
}

function labelSprite(THREE, text, color = '#ffffff') {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 160;
  const g = c.getContext('2d');
  g.font = '800 84px Inter, "DejaVu Sans", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const w = g.measureText(text).width + 70;
  g.fillStyle = 'rgba(10,10,14,0.72)'; g.beginPath(); g.roundRect(512 - w / 2, 18, w, 124, 30); g.fill();
  g.fillStyle = color; g.fillText(text, 512, 82);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  s.renderOrder = 10; s.userData.aspect = 1024 / 160;
  return s;
}

export function build(THREE, scene, camera, data, timeline) {
  const W = data.world, R = rng(7);
  const sky = new THREE.Color('#ecd2a6');
  scene.background = sky; scene.fog = new THREE.Fog(sky, 170, 460);
  scene.add(new THREE.HemisphereLight('#fff2dc', '#6b4a2b', 1.5));
  const sun = new THREE.DirectionalLight('#ffd9a0', 2.4); sun.position.set(-60, 90, 40); scene.add(sun);

  // ---- terrain ----
  const bumps = W.landmarks.map((l) => ({ ...l }));
  const noise = (x, z) => Math.sin(x * 0.11) * Math.cos(z * 0.13) * 0.6 + Math.sin(x * 0.037 + z * 0.05) * 1.2;
  const height = (x, z) => {
    let h = noise(x, z) * 0.6;
    for (const b of bumps) {
      const dx = (x - b.pos[0]) / (b.size[0] / 2), dz = (z - b.pos[1]) / (b.size[1] / 2);
      const r = Math.sqrt(dx * dx + dz * dz);
      if (b.type === 'mountain') h += b.height * Math.exp(-r * r * 1.4) * (1 + 0.25 * Math.sin(x * 0.4) * Math.cos(z * 0.5));
      else h += b.height * Math.max(0, 1 - r * r) ** 1.5;
    }
    return h;
  };
  const geo = new THREE.PlaneGeometry(400, 400, 160, 160); geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position, cols = [];
  const cLow = new THREE.Color('#d6b073'), cMid = new THREE.Color('#a9774a'), cHigh = new THREE.Color('#583b2a');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), y = height(x, z); pos.setY(i, y);
    const c = y < 2 ? cLow.clone().lerp(cMid, clamp01(y / 2)) : cMid.clone().lerp(cHigh, clamp01((y - 2) / 10));
    c.offsetHSL(0, 0, (R() - 0.5) * 0.04); cols.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  geo.computeVertexNormals();
  scene.add(new THREE.Mesh(geo.toNonIndexed(), new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 })));

  // ---- labels for landmarks ----
  const labels = [];
  for (const l of W.landmarks) {
    const s = labelSprite(THREE, l.label, '#ffe7b3');
    s.userData.at = () => l.type === 'mountain' ? [l.pos[0], height(l.pos[0], l.pos[1]) + 6, l.pos[1]] : [l.pos[0] + l.size[0] * 0.9, height(l.pos[0], l.pos[1]) * 0.5 + 1, l.pos[1] + l.size[1] * 0.6];
    scene.add(s); labels.push(s);
  }

  // ---- units ----
  const units = {};
  const soldierGeo = new THREE.BoxGeometry(0.55, 1.1, 0.55); soldierGeo.translate(0, 0.55, 0);
  const horseGeo = new THREE.BoxGeometry(0.6, 1.3, 1.3); horseGeo.translate(0, 0.65, 0);
  for (const u of W.units) {
    const n = u.cols * u.rows, mat = new THREE.MeshStandardMaterial({ color: u.color, roughness: 0.6, emissive: u.color, emissiveIntensity: 0.15 });
    const mesh = new THREE.InstancedMesh(u.shape === 'cavalry' ? horseGeo : soldierGeo, mat, n);
    const offs = [];
    for (let r = 0; r < u.rows; r++) for (let c = 0; c < u.cols; c++)
      offs.push([(c - (u.cols - 1) / 2) * 1.15 + (R() - 0.5) * 0.3, (r - (u.rows - 1) / 2) * 1.25 + (R() - 0.5) * 0.3, R()]);
    scene.add(mesh);
    const lab = labelSprite(THREE, u.label, '#ffffff'); scene.add(lab); labels.push(lab);
    units[u.id] = { u, mesh, offs, n, lab };
  }

  // ---- moves: arrows ----
  const moves = [];
  timeline.scenes.forEach((sc, i) => (data.scenes[i].moves || []).forEach((m) => {
    const pts = []; const N = 80;
    for (let k = 0; k <= N; k++) pts.push(along(m.path, k / N));
    const vtx = [], idx = [];
    pts.forEach((p, k) => {
      const q = pts[Math.min(k + 1, N)], o = pts[Math.max(k - 1, 0)];
      let dx = q[0] - o[0], dz = q[1] - o[1]; const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
      const w = 0.9; const y = (x, z) => height(x, z) + 0.35;
      vtx.push(p[0] - dz * w, y(p[0] - dz * w, p[1] + dx * w), p[1] + dx * w, p[0] + dz * w, y(p[0] + dz * w, p[1] - dx * w), p[1] - dx * w);
      if (k < N) { const a = k * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(vtx, 3)); g.setIndex(idx);
    const col = units[m.unit].u.color;
    const mat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false });
    const ribbon = new THREE.Mesh(g, mat); ribbon.renderOrder = 5; scene.add(ribbon);
    const head = new THREE.Mesh(new THREE.ConeGeometry(1.8, 3.2, 3), mat); head.renderOrder = 5; scene.add(head);
    moves.push({ ...m, start: sc.start, end: sc.end, ribbon, head, pts, idxCount: idx.length });
  }));

  // unit state at time t
  function unitState(id, t) {
    const st = { pos: units[id].u.pos, kept: null, keepN: 0, moving: false };
    for (const m of moves) {
      if (m.unit !== id || t < m.start) continue;
      const p = ease(clamp01((t - m.start) / ((m.end - m.start) * 0.85)));
      if (m.keep) { st.kept = m.path[0]; st.keepN = Math.round(units[id].n * m.keep); }
      st.pos = along(m.path, p); st.moving = st.moving || (p > 0 && p < 1);
    }
    return st;
  }

  const dummy = new THREE.Object3D();
  const camOf = (c) => ({ tx: c.target[0], tz: c.target[1], dist: c.dist, pitch: c.pitch, yaw: c.yaw });

  // World time: a "flash" scene replays another scene (cold open); the scene after it rewinds fast.
  const S = timeline.scenes;
  function worldTime(t, i) {
    const d = data.scenes[i], sc = S[i];
    if (d.flash != null) { const r = S[d.flash]; return r.start + clamp01((t - sc.start) / (sc.end - sc.start)) * (r.end - r.start); }
    const prev = i > 0 ? data.scenes[i - 1] : null;
    if (prev && prev.flash != null && t - sc.start < 1.0) {
      const from = S[prev.flash].end; return lerp(from, t, ease((t - sc.start) / 1.0));
    }
    return t;
  }

  return function update(tReal) {
    let si = S.findIndex((s) => tReal < s.end); if (si < 0) si = S.length - 1;
    const t = worldTime(tReal, si);
    // camera: ease from previous scene's shot during first 1.4s, slow drift within scene
    const i = si;
    const sc = timeline.scenes[i], cur = camOf(data.scenes[i].camera), prev = camOf(data.scenes[Math.max(0, i - 1)].camera);
    const k = i === 0 ? 1 : ease((tReal - sc.start) / 1.4), drift = (tReal - sc.start) * 1.2;
    const tx = lerp(prev.tx, cur.tx, k), tz = lerp(prev.tz, cur.tz, k);
    const dist = lerp(prev.dist, cur.dist, k) * (1 - 0.004 * drift), pitch = lerp(prev.pitch, cur.pitch, k) * Math.PI / 180;
    const yaw = (lerp(prev.yaw, cur.yaw, k) + 180 + drift) * Math.PI / 180;
    const ty = height(tx, tz);
    camera.position.set(tx + dist * Math.cos(pitch) * Math.sin(yaw), ty + dist * Math.sin(pitch), tz + dist * Math.cos(pitch) * Math.cos(yaw));
    camera.lookAt(tx, ty, tz);

    // units
    for (const id in units) {
      const U = units[id], st = unitState(id, t);
      U.offs.forEach((o, j) => {
        const base = j < st.keepN ? st.kept : st.pos;
        const x = base[0] + o[0], z = base[1] + o[1];
        const bob = st.moving && j >= st.keepN ? Math.abs(Math.sin(tReal * 9 + o[2] * 6)) * 0.25 : 0;
        dummy.position.set(x, height(x, z) + bob, z); dummy.updateMatrix(); U.mesh.setMatrixAt(j, dummy.matrix);
      });
      U.mesh.instanceMatrix.needsUpdate = true;
      U.lab.userData.at = () => [st.pos[0], height(st.pos[0], st.pos[1]) + 5, st.pos[1] - (U.u.rows * 0.6)];
    }

    // arrows: grow during their scene, fade out 1.5s after
    for (const m of moves) {
      const p = ease(clamp01((t - m.start) / ((m.end - m.start) * 0.85)));
      const fade = t < m.start ? 0 : 1 - clamp01((t - m.end) / 1.5);
      m.ribbon.visible = m.head.visible = fade > 0 && p > 0.01;
      m.ribbon.material.opacity = 0.85 * fade;
      m.ribbon.geometry.setDrawRange(0, Math.floor(m.idxCount * p / 6) * 6);
      const a = along(m.path, p), b = along(m.path, Math.min(1, p + 0.01));
      m.head.position.set(a[0], height(a[0], a[1]) + 0.8, a[1]);
      const dir = new THREE.Vector3(b[0] - a[0], 0, b[1] - a[1]);
      if (dir.lengthSq() > 1e-6) m.head.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    }

    // labels: fixed screen size
    for (const s of labels) {
      const [x, y, z] = s.userData.at(); s.position.set(x, y, z);
      const d = camera.position.distanceTo(s.position) * 0.06;
      s.scale.set(d * s.userData.aspect * 0.5, d * 0.5, 1);
    }
  };
}
