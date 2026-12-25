/* game.js — 描画・画面・トレーニング・ショップ・オンライン */
{
'use strict';
const CX = window.CX;
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const yen = n => '¥' + Math.round(n).toLocaleString('ja-JP');
const clamp = CX.clamp;
const fmtT = t => { if (!(t > 0)) return '—'; t = Math.floor(t * 10 + 1e-6) / 10; const m = Math.floor(t / 60), s = t - m * 60; return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1); };
const STATS = [
  { k: 'sta', name: 'スタミナ', eff: '体力', train: 'ランニング' },
  { k: 'spr', name: 'スプリント力', eff: '最高速度', train: 'ロードバイク' },
  { k: 'core', name: '体幹', eff: '転びにくさ', train: '体幹トレーニング' },
  { k: 'str', name: '筋力', eff: '加速力', train: '筋トレ' },
  { k: 'tech', name: 'テクニック', eff: 'ホップ・轍', train: 'マウンテンバイク' },
];
const course = CX.buildCourse();

/* ================= セーブ ================= */
const KEY = 'cx_save_v1';
const fresh = () => ({ v: 1, name: '', money: 100000, x10: 1, wears: [], wear: 0, stats: { sta: 30, spr: 30, core: 30, str: 30, tech: 30 }, owned: ['l_start'], main: 'l_start', spare: 'l_start', races: 0, wins: 0, best: 0, podium: 0, at: 0 });
// 金額を10倍にする前のデータは、所持金も10倍にして引き継ぐ
const upSave = j => { const s = Object.assign(fresh(), j); if (!j.x10) { s.money = Math.round((j.money || 0) * 10); s.x10 = 1; } s.wears = Array.isArray(s.wears) ? [...new Set(s.wears.filter(x => Number.isInteger(x) && x > 0 && x <= 25))] : []; return s; };
let save = fresh();
try { const j = JSON.parse(localStorage.getItem(KEY)); if (j && j.v === 1) save = upSave(j); } catch (e) { }
let saveDoc = null, writing = Promise.resolve();
function persist() {
  save.at = Date.now();
  try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) { }
  if (saveDoc) { const copy = JSON.parse(JSON.stringify(save)); writing = writing.then(() => saveDoc.set(copy)).catch(() => { }); }
}
(async () => {
  try {
    if (!window.claude || !window.claude.use) return;
    const [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]);
    if (!db || !user) return;
    const id = await user.id(); if (!id) return;
    const doc = db.doc('data/users/' + id + '/save');
    const snap = await Promise.race([doc.get(), new Promise((_, r) => setTimeout(() => r(new Error('timeout')), 10000))]);
    const fromCache = snap.metadata && snap.metadata.fromCache;
    if (snap.exists) {
      const j = snap.data();
      if (j && j.v === 1 && (j.at || 0) > (save.at || 0)) { save = upSave(JSON.parse(JSON.stringify(j))); try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) { } renderHome(); }
    }
    saveDoc = doc;
    if (!fromCache && save.at && (!snap.exists || (snap.data().at || 0) < save.at)) persist();
  } catch (e) { }
})();
if (window.claude && window.claude.hot) {
  window.claude.hot.snapshot(() => ({ save }));
  if (window.claude.hot.ready) window.claude.hot.ready(d => { if (d && d.save && d.save.v === 1 && (d.save.at || 0) >= (save.at || 0)) { save = upSave(d.save); renderHome(); } });
}

/* ================= 3D ================= */
const canvas = $('view');
let renderer = null;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); } catch (e) { }
const scene = new THREE.Scene();
const SKY = new THREE.Color(0xcad6de);
scene.background = SKY; scene.fog = new THREE.Fog(SKY, 60, 430);
const camera = new THREE.PerspectiveCamera(74, 1, 0.05, 900);
scene.add(camera);
scene.add(new THREE.HemisphereLight(0xeaf1f8, 0x4a3b28, 0.95));
const sun = new THREE.DirectionalLight(0xfff1dc, 0.7); sun.position.set(-120, 220, 90); scene.add(sun); scene.add(sun.target);
const COARSE = matchMedia('(pointer:coarse)').matches;
if (renderer) { renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; }
sun.castShadow = true; sun.shadow.mapSize.set(COARSE ? 1024 : 2048, COARSE ? 1024 : 2048); Object.assign(sun.shadow.camera, { left: -15, right: 15, top: 15, bottom: -15, near: 5, far: 90 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.02;
const SUND = new THREE.Vector3(-120, 220, 90).normalize(), fwdV = new THREE.Vector3();
function followSun() { camera.getWorldDirection(fwdV); fwdV.y = 0; fwdV.normalize(); sun.target.position.copy(camera.position).addScaledVector(fwdV, 10); sun.target.position.x = Math.round(sun.target.position.x * 4) / 4; sun.target.position.z = Math.round(sun.target.position.z * 4) / 4; sun.position.copy(sun.target.position).addScaledVector(SUND, 45); sun.target.updateMatrixWorld(); }
function resize() {
  const w = innerWidth, h = innerHeight;
  if (renderer) { renderer.setPixelRatio(Math.min(devicePixelRatio || 1, typeof QP === 'function' ? QP() : 1.75)); renderer.setSize(w, h, false); }
  camera.aspect = w / h; camera.updateProjectionMatrix();
}
let QP = null; addEventListener('resize', resize); resize();

let OX = 0, OY = 0;
{ let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (let i = 0; i < course.N; i++) { a = Math.min(a, course.X[i]); b = Math.max(b, course.X[i]); c = Math.min(c, course.Y[i]); d = Math.max(d, course.Y[i]); } OX = (a + b) / 2; OY = (c + d) / 2; course.bb = [a - OX, b - OX, c - OY, d - OY]; }
const W3 = (s, u, lift) => { const p = course.world(s, u); return new THREE.Vector3(p.x - OX, p.e + (lift || 0), -(p.y - OY)); };

// ---- コースの路面テクスチャ（轍を描き込む）----
const TW = 24, TH = course.N;
const texData = new Uint8Array(TW * TH * 4);
const baseCol = new Float32Array(TW * TH * 3);
const hash = (a, b) => { let h = (a * 374761393 + b * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
for (let i = 0; i < TH; i++) {
  const sf = CX.SURF[course.segs[course.SI[i]].surf];
  for (let c = 0; c < TW; c++) {
    let n = 0.86 + 0.26 * hash(i, c);
    if (sf === CX.SURF.snow) n = 0.95 + 0.07 * hash(i, c);
    const edge = (c === 0 || c === TW - 1) ? 0.85 : 1;
    let [r, g, b] = sf.col;
    if (sf === CX.SURF.asphalt && (c === 0 || c === TW - 1)) { r = g = b = 225; n = 1; }
    const o = (i * TW + c) * 3; baseCol[o] = r * n * edge; baseCol[o + 1] = g * n * edge; baseCol[o + 2] = b * n * edge;
  }
}
const trackTex = new THREE.DataTexture(texData, TW, TH, THREE.RGBAFormat);
trackTex.magFilter = THREE.LinearFilter; trackTex.minFilter = THREE.LinearFilter;
if (renderer) trackTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
const lineRow = Math.round(course.lineS / course.DS);
function paintRows(ruts, lo, hi) {
  for (let i = lo; i <= hi; i++) {
    const sf = course.segs[course.SI[i]].surf;
    for (let c = 0; c < TW; c++) {
      const o = (i * TW + c), o3 = o * 3;
      let r = baseCol[o3], g = baseCol[o3 + 1], b = baseCol[o3 + 2];
      const d = ruts && ruts.rutable[i] ? ruts.D[o] : 0;
      if (d > 0) {
        if (sf === 'snow') { const k = Math.min(1, d * 0.75); r += (128 - r) * k; g += (114 - g) * k; b += (100 - b) * k; }
        else if (sf === 'mud') { const k = 1 - 0.5 * d; r *= k; g *= k; b *= k * 1.05; }
        else { const k = 1 - 0.32 * d; r *= k; g *= k * 0.97; b *= k * 0.92; }
      }
      if (Math.abs(i - lineRow) <= 1) { const w = ((c >> 1) + (i - lineRow + 1)) % 2 ? 240 : 25; r = g = b = w; }
      texData[o * 4] = r; texData[o * 4 + 1] = g; texData[o * 4 + 2] = b; texData[o * 4 + 3] = 255;
    }
  }
  trackTex.needsUpdate = true;
}

// ---- コースのメッシュ ----
function ribbon(s0, s1, u0, u1, lift, step) {
  const rows = Math.max(1, Math.ceil((s1 - s0) / step));
  const pos = [], uv = [], idx = [];
  for (let r = 0; r <= rows; r++) {
    const s = Math.min(s1, s0 + r * step);
    const a = W3(s, u0, lift), b = W3(s, u1, lift);
    pos.push(a.x, a.y, a.z, b.x, b.y, b.z);
    const v = s / (course.N * course.DS);
    uv.push(0, v, 1, v);
    if (r < rows) { const k = r * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx); geo.computeVertexNormals();
  return geo;
}
const trackMesh = new THREE.Mesh(ribbon(0, course.L, -3, 3, 0.03, 1), new THREE.MeshLambertMaterial({ map: trackTex }));
scene.add(trackMesh);
// ピットレーン
{
  const g = ribbon(course.pit[0] - 12, course.pit[1] + 12, 3.2, 6.0, 0.025, 1);
  scene.add(new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: 0x6b6d70 })));
}

// 地形（コースの高さに合わせる）
const CS = [];
for (let s = 0; s < course.L; s += 1.5) { const p = course.sample(s); CS.push({ x: p.x - OX, z: -(p.y - OY), e: p.e, surf: p.surf, s }); }
function nearestTrack(x, z) {
  let bd = 1e18, bi = 0;
  for (let i = 0; i < CS.length; i++) { const dx = CS[i].x - x, dz = CS[i].z - z, d = dx * dx + dz * dz; if (d < bd) { bd = d; bi = i; } }
  const A = CS[bi], B = CS[(bi + 1) % CS.length], P = CS[(bi - 1 + CS.length) % CS.length];
  const proj = (Q) => { const vx = Q.x - A.x, vz = Q.z - A.z, L2 = vx * vx + vz * vz || 1; return ((x - A.x) * vx + (z - A.z) * vz) / L2; };
  let e = A.e; const tb = proj(B), tp = proj(P);
  if (tb > 0) e = A.e + (B.e - A.e) * Math.min(1, tb); else if (tp > 0) e = A.e + (P.e - A.e) * Math.min(1, tp);
  return { d: Math.sqrt(bd), e, surf: A.surf, s: A.s };
}
const GROUNDS = []; let terrY = null, baseH = 0; for (const c of CS) baseH += c.e; baseH /= CS.length;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
function groundH(x, z, nt) {
  nt = nt || nearestTrack(x, z);
  const far = baseH + 4 * Math.sin(x * 0.013) * Math.cos(z * 0.011) + 1.6 * Math.sin(x * 0.031 + z * 0.02);
  return nt.e - 0.22 + (far - (nt.e - 0.22)) * sstep(4.3, 55, nt.d);
}
{
  const [x0, x1, y0, y1] = course.bb, M = 170;
  const SEG = 150, w = (x1 - x0) + 2 * M, h = (y1 - y0) + 2 * M;
  const geo = new THREE.PlaneGeometry(w, h, SEG, SEG); geo.rotateX(-Math.PI / 2);
  geo.translate((x0 + x1) / 2, 0, -(y0 + y1) / 2);
  const p = geo.attributes.position, col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), nt = nearestTrack(x, z);
    p.setY(i, groundH(x, z, nt));
    const n = 0.85 + 0.3 * hash(Math.round(x * 3), Math.round(z * 3));
    let r = 0.36 * n, g = 0.47 * n, b = 0.24 * n;
    const mix = (c, k) => { r += (c[0] - r) * k; g += (c[1] - g) * k; b += (c[2] - b) * k; };
    if (nt.surf === 'snow') mix([0.9, 0.92, 0.95], 1 - sstep(8, 45, nt.d));
    else if (nt.surf === 'sand') mix([0.78, 0.7, 0.5], 1 - sstep(4, 16, nt.d));
    else if (nt.surf === 'mud') mix([0.3, 0.24, 0.16], 1 - sstep(3.5, 9, nt.d));
    else mix([0.42, 0.33, 0.22], (1 - sstep(3.3, 5.5, nt.d)) * 0.6);
    col[i * 3] = r; col[i * 3 + 1] = g; col[i * 3 + 2] = b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.computeVertexNormals();
  const gm = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true })); scene.add(gm); GROUNDS.push([trackMesh, 0.42], [gm, 0.62]);
  const gx = (x0 + x1) / 2 - w / 2, gz = -(y0 + y1) / 2 - h / 2, n1 = SEG + 1;   // 地面の見た目どおりの高さ
  terrY = (x, z) => { const a = clamp((x - gx) / w * SEG, 0, SEG - 1e-6), b = clamp((z - gz) / h * SEG, 0, SEG - 1e-6), i = Math.floor(a), j = Math.floor(b), u = a - i, v = b - j, A = p.getY(i + n1 * j), B = p.getY(i + n1 * (j + 1)), C = p.getY(i + 1 + n1 * (j + 1)), D = p.getY(i + 1 + n1 * j); return u + v <= 1 ? A + (D - A) * u + (B - A) * v : C + (B - C) * (1 - u) + (D - C) * (1 - v); };
}
// テープとポール
{
  const poles = [], tapePos = [], tapeCol = [];
  const sideU = (s, side) => (side > 0 && s > course.pit[0] - 14 && s < course.pit[1] + 14) ? 6.3 : 3.4 * side;
  for (const side of [-1, 1]) {
    let prev = null, k = 0;
    for (let s = 0; s <= course.L + 0.1; s += 5) {
      const u = sideU(s % course.L, side), base = W3(s, u, 0);
      poles.push(base);
      const top = base.clone(); top.y += 0.85;
      if (prev) {
        const c = (k++ % 2) ? [0.92, 0.2, 0.15] : [0.96, 0.96, 0.94];
        const a = prev, b = top, a2 = a.clone(), b2 = b.clone(); a2.y -= 0.07; b2.y -= 0.07;
        tapePos.push(a.x, a.y, a.z, b.x, b.y, b.z, b2.x, b2.y, b2.z, a.x, a.y, a.z, b2.x, b2.y, b2.z, a2.x, a2.y, a2.z);
        for (let q = 0; q < 6; q++) tapeCol.push(...c);
      }
      prev = top;
    }
  }
  const pg = new THREE.CylinderGeometry(0.03, 0.03, 1.5, 6); pg.translate(0, 0.2, 0);
  const pm = new THREE.InstancedMesh(pg, new THREE.MeshLambertMaterial({ color: 0xdedede }), poles.length);
  const m4 = new THREE.Matrix4();
  poles.forEach((p, i) => { m4.makeTranslation(p.x, p.y, p.z); pm.setMatrixAt(i, m4); });
  scene.add(pm);
  const tg = new THREE.BufferGeometry();
  tg.setAttribute('position', new THREE.Float32BufferAttribute(tapePos, 3));
  tg.setAttribute('color', new THREE.Float32BufferAttribute(tapeCol, 3));
  scene.add(new THREE.Mesh(tg, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: true })));
}
// 向きをそろえて置く
function place(obj, s, u, lift) { const p = W3(s, u, lift); obj.position.copy(p); obj.rotation.y = course.sample(s).h; obj.traverse(o => { if (o.isMesh) o.castShadow = true; }); scene.add(obj); return obj; }
// バリア
for (const b of course.barriers) {
  const g = new THREE.Group();
  const wood = new THREE.MeshLambertMaterial({ color: 0xf2efe6 });
  const plank = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.22, 6.2), wood); plank.position.y = 0.3; g.add(plank);
  for (const z of [-2.9, 0, 2.9]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.4, 0.06), wood); leg.position.set(0, 0.2, z); g.add(leg); }
  place(g, b, 0, 0.03);
}
// 階段
{
  const [a, b] = course.stairs, n = Math.round((b - a) / 0.8), mat = new THREE.MeshLambertMaterial({ color: 0x8a6a48 });
  const edge = new THREE.MeshLambertMaterial({ color: 0xd8c9a8 });
  for (let k = 0; k < n; k++) {
    const s0 = a + k * (b - a) / n, s1 = a + (k + 1) * (b - a) / n;
    const e0 = course.sample(s0).e, e1 = course.sample(s1).e, hgt = e1 - e0 + 0.12;
    const box = new THREE.Mesh(new THREE.BoxGeometry(s1 - s0, hgt, 6), mat);
    const g = new THREE.Group(); box.position.set(0, hgt / 2 - 0.08, 0); g.add(box);
    const lip = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.04, 6), edge); lip.position.set((s1 - s0) / 2, hgt - 0.08, 0); g.add(lip);
    const p = W3((s0 + s1) / 2, 0, 0); g.position.set(p.x, e0 + (p.y - course.sample((s0 + s1) / 2).e), p.z);
    g.rotation.y = course.sample((s0 + s1) / 2).h; scene.add(g);
  }
}
// スタート・フィニッシュのゲートとピット
function textTex(text, bg, fg, w, h) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d');
  x.fillStyle = bg; x.fillRect(0, 0, w, h); x.fillStyle = fg; x.font = `${Math.round(h * 0.62)}px "Dela Gothic One", sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, w / 2, h / 2 + 2);
  const t = new THREE.CanvasTexture(c); return t;
}
function oldGate() {
  const g = new THREE.Group(), red = new THREE.MeshLambertMaterial({ color: 0xe8452c });
  for (const z of [-3.6, 3.6]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.3, 3.6, 0.3), red); p.position.set(0, 1.8, z); g.add(p); }
  const ban = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.9, 7.5), red); ban.position.set(0, 3.5, 0); g.add(ban);
  for (const [side, txt] of [[-1, 'START / FINISH'], [1, 'CYCLO-CROSS']]) {
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 0.8), new THREE.MeshBasicMaterial({ map: textTex(txt, '#e8452c', '#ffffff', 1024, 112) }));
    pl.position.set(side * 0.11, 3.5, 0); pl.rotation.y = side < 0 ? -Math.PI / 2 : Math.PI / 2; g.add(pl);
  }
  place(g, course.lineS, 0, 0);
  // ピットのテント
  const tent = new THREE.Group(), white = new THREE.MeshLambertMaterial({ color: 0xf3f1ea });
  const roof = new THREE.Mesh(new THREE.ConeGeometry(4.2, 1.4, 4), red); roof.rotation.y = Math.PI / 4; roof.position.y = 3.2; tent.add(roof);
  for (const [x, z] of [[-2.8, -2.8], [2.8, -2.8], [-2.8, 2.8], [2.8, 2.8]]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.6, 0.1), white); p.position.set(x, 1.3, z); tent.add(p); }
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(3, 0.8), new THREE.MeshBasicMaterial({ map: textTex('PIT', '#1f1610', '#ffffff', 256, 64), side: THREE.DoubleSide })); sign.position.set(0, 2.4, -2.9); sign.rotation.y = Math.PI; tent.add(sign);
  place(tent, course.pitBox, 9.5, 0);
  const stand = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.9, 0.6), new THREE.MeshLambertMaterial({ color: 0x333333 }));
  place(stand, course.pitBox + 3, 6.8, 0.45);
}
// 木と観客（会場の3Dモデルが使えない端末用の簡易版）
function oldCrowd() {
  const [x0, x1, y0, y1] = course.bb, trunks = [], greens = [], snows = [];
  let tries = 0;
  while (trunks.length < 320 && tries++ < 6000) {
    const x = x0 - 130 + Math.random() * (x1 - x0 + 260), z = -(y0 - 130 + Math.random() * (y1 - y0 + 260));
    const nt = nearestTrack(x, z); if (nt.d < 10) continue;
    const y = groundH(x, z, nt), s = 0.8 + Math.random() * 0.9;
    trunks.push([x, y, z, s]);
    (nt.surf === 'snow' && nt.d < 70 ? snows : greens).push([x, y, z, s]);
  }
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), ps = new THREE.Vector3();
  const tg = new THREE.CylinderGeometry(0.18, 0.25, 2.2, 6); tg.translate(0, 1.1, 0);
  const cg = new THREE.ConeGeometry(1.9, 5.5, 7); cg.translate(0, 4.6, 0);
  const tm = new THREE.InstancedMesh(tg, new THREE.MeshLambertMaterial({ color: 0x5a4030 }), trunks.length);
  trunks.forEach(([x, y, z, s], i) => { m4.compose(ps.set(x, y, z), q, sc.set(s, s, s)); tm.setMatrixAt(i, m4); }); scene.add(tm);
  for (const [arr, color] of [[greens, 0x2f5a32], [snows, 0xdfe8ec]]) {
    if (!arr.length) continue;
    const im = new THREE.InstancedMesh(cg, new THREE.MeshLambertMaterial({ color }), arr.length);
    arr.forEach(([x, y, z, s], i) => { m4.compose(ps.set(x, y, z), q, sc.set(s, s * (0.9 + 0.3 * hash(i, 7)), s)); im.setMatrixAt(i, m4); }); scene.add(im);
  }
  // 観客
  const hp = course.segs.find(g => g.name === '下りヘアピン'), sw = course.segs.find(g => g.name === 'つづら折り');
  const spots = [[course.lineS + 6, 30], [course.stairs[0] - 2, 22], [course.steep[0] + 30, 26], [course.barriers[0], 18], [hp.s0 + 12, 20], [sw.s0 + 25, 16]];
  const people = [];
  for (const [s0, n] of spots) for (let i = 0; i < n; i++) {
    const s = s0 + (Math.random() - 0.5) * 24, side = Math.random() < 0.5 ? -1 : 1;
    if (side > 0 && s > course.pit[0] - 14 && s < course.pit[1] + 14) continue;
    const p = W3(s, side * (4.0 + Math.random() * 2.2), 0); people.push(p);
  }
  const bg = new THREE.CylinderGeometry(0.2, 0.22, 1.1, 6); bg.translate(0, 0.55, 0);
  const hg = new THREE.SphereGeometry(0.14, 8, 6); hg.translate(0, 1.27, 0);
  const pb = new THREE.InstancedMesh(bg, new THREE.MeshLambertMaterial({ color: 0xffffff }), people.length);
  const ph = new THREE.InstancedMesh(hg, new THREE.MeshLambertMaterial({ color: 0xe0b896 }), people.length);
  const colr = new THREE.Color(), pal = [0xe8452c, 0x2a5dcf, 0xf2b33d, 0x2f6e3a, 0xf5efe4, 0x6a3fa0, 0x222222];
  people.forEach((p, i) => { m4.makeTranslation(p.x, p.y, p.z); pb.setMatrixAt(i, m4); ph.setMatrixAt(i, m4); pb.setColorAt(i, colr.setHex(pal[i % pal.length])); });
  scene.add(pb, ph);
}

let VEN = null;
if (renderer && renderer.capabilities.isWebGL2 && window.CXVenue && window.CX_SPONSORS) try { VEN = CXVenue.build({ scene, renderer, course, W3, nearest: nearestTrack, terrY, coarse: COARSE, sun: SUND, grounds: GROUNDS }); VEN.loadFans('venue_data.js').catch(e => console.warn('観客を読み込めませんでした', e)); } catch (e) { console.error(e); VEN = null; }
if (!VEN) { oldGate(); oldCrowd(); }
scene.traverse(o => { if (o.isMesh && !o.isInstancedMesh && o.material.isMeshLambertMaterial) o.receiveShadow = true; });
// ---- 選手のモデル（読み込みが終わるまでと、WebGL2が使えない端末用の簡易版） ----
const GEO = {
  wheel: new THREE.TorusGeometry(0.34, 0.032, 6, 22),
  tube: new THREE.BoxGeometry(1, 0.045, 0.045),
  limb: new THREE.BoxGeometry(1, 0.12, 0.12),
  torso: new THREE.BoxGeometry(1, 0.3, 0.36),
  head: new THREE.SphereGeometry(0.14, 10, 8),
};
const MAT = { tyre: new THREE.MeshLambertMaterial({ color: 0x1c1c1c }), skin: new THREE.MeshLambertMaterial({ color: 0xe2b48f }), dark: new THREE.MeshLambertMaterial({ color: 0x1d1d22 }) };
function between(m, ax, ay, bx, by) { m.position.set((ax + bx) / 2, (ay + by) / 2, m.position.z); m.rotation.z = Math.atan2(by - ay, bx - ax); m.scale.x = Math.hypot(bx - ax, by - ay); }
function knee(hx, hy, fx, fy) {
  const L = 0.46, dx = fx - hx, dy = fy - hy; let d = Math.hypot(dx, dy); d = Math.min(d, 0.9);
  const a = d / 2, h = Math.sqrt(Math.max(0, L * L - a * a)), mx = hx + dx / 2, my = hy + dy / 2;
  let nx = -dy / (d || 1), ny = dx / (d || 1); if (nx < 0) { nx = -nx; ny = -ny; }
  return [mx + nx * h, my + ny * h];
}
function riderMesh(color) {
  const g = new THREE.Group(); g.rotation.order = 'YXZ';
  const frameMat = new THREE.MeshLambertMaterial({ color: new THREE.Color(color).offsetHSL(0.5, 0, 0.1) });
  const jersey = new THREE.MeshLambertMaterial({ color });
  const bike = new THREE.Group(); g.add(bike);
  const w1 = new THREE.Mesh(GEO.wheel, MAT.tyre), w2 = new THREE.Mesh(GEO.wheel, MAT.tyre);
  w1.position.set(0.52, 0.34, 0); w2.position.set(-0.52, 0.34, 0); bike.add(w1, w2);
  const T = [[-0.25, 0.8, 0.38, 0.82], [0.38, 0.8, -0.05, 0.34], [-0.25, 0.86, -0.05, 0.34], [-0.05, 0.34, -0.52, 0.34], [-0.25, 0.8, -0.52, 0.34], [0.38, 0.82, 0.52, 0.34], [0.38, 0.82, 0.42, 0.98]];
  for (const t of T) { const m = new THREE.Mesh(GEO.tube, frameMat); between(m, ...t); bike.add(m); }
  const bar = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.46), MAT.dark); bar.position.set(0.42, 0.98, 0); bike.add(bar);
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.05, 0.1), MAT.dark); seat.position.set(-0.27, 0.9, 0); bike.add(seat);
  const body = new THREE.Group(); g.add(body);
  const torso = new THREE.Mesh(GEO.torso, jersey); body.add(torso);
  const head = new THREE.Mesh(GEO.head, MAT.skin); body.add(head);
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), jersey); head.add(helmet); helmet.position.y = 0.02;
  const arms = [0, 1].map(i => { const m = new THREE.Mesh(GEO.limb, jersey); m.scale.set(1, 0.7, 0.7); m.position.z = i ? 0.2 : -0.2; body.add(m); return m; });
  const thighs = [0, 1].map(i => { const m = new THREE.Mesh(GEO.limb, MAT.dark); m.position.z = i ? 0.12 : -0.12; body.add(m); return m; });
  const shins = [0, 1].map(i => { const m = new THREE.Mesh(GEO.limb, MAT.skin); m.scale.set(1, 0.85, 0.85); m.position.z = i ? 0.12 : -0.12; body.add(m); return m; });
  return { g, bike, wheels: [w1, w2], torso, head, arms, thighs, shins, phase: Math.random() * 6 };
}
function poseRider(M, R, dt, near) {
  const ride = R.state === 'ride' || R.state === 'air' || R.state === 'mount' || R.state === 'done' || R.state === 'dnf';
  M.phase += dt * (ride ? R.v / 0.34 * 0.42 : R.v * 2.2);
  M.wheels[0].rotation.z = M.wheels[1].rotation.z -= dt * R.v / 0.34;
  M.g.rotation.x = R.state === 'crashed' ? 1.25 : 0;
  if (!near) return;
  if (ride) {
    M.bike.position.set(0, 0, 0); M.bike.rotation.set(0, 0, 0);
    const hip = [-0.22, 1.0], sh = [0.25, 1.3];
    between(M.torso, hip[0], hip[1], sh[0], sh[1]); M.head.position.set(sh[0] + 0.12, sh[1] + 0.15, 0);
    for (const a of M.arms) between(a, sh[0], sh[1] - 0.04, 0.42, 0.98);
    for (let i = 0; i < 2; i++) {
      const ang = M.phase + i * Math.PI, fx = -0.05 + 0.17 * Math.cos(ang), fy = 0.34 + 0.17 * Math.sin(ang);
      const [kx, ky] = knee(hip[0], hip[1], fx, fy);
      between(M.thighs[i], hip[0], hip[1], kx, ky); between(M.shins[i], kx, ky, fx, fy);
    }
  } else {
    M.bike.position.set(-0.05, 0.78, 0.3); M.bike.rotation.set(0, 0, 0.12);
    const hip = [0, 0.98], sh = [0.08, 1.5];
    between(M.torso, hip[0], hip[1], sh[0], sh[1]); M.head.position.set(sh[0] + 0.05, sh[1] + 0.16, 0);
    between(M.arms[0], sh[0], sh[1] - 0.05, 0.3, 1.05); between(M.arms[1], sh[0], sh[1] - 0.05, 0.05, 1.72);
    for (let i = 0; i < 2; i++) {
      const ph = M.phase + i * Math.PI, fx = 0.32 * Math.sin(ph), fy = 0.06 + Math.max(0, Math.cos(ph)) * 0.18;
      const [kx, ky] = knee(hip[0], hip[1], fx, fy);
      between(M.thighs[i], hip[0], hip[1], kx, ky); between(M.shins[i], kx, ky, fx, fy);
    }
  }
}
let meshes = new Map();
/* ---- 新しい3Dモデル（rider3d.js） ---- */
let CR = null, lookNo = 0; const tags = new Map();
if (renderer && renderer.capabilities.isWebGL2 && window.CXRider) CXRider.load('rider_data.js').then(() => {
  ENV = CXRider.makeEnv(renderer); CR = CXRider.Crowd(scene, renderer, ENV, { shadow: true, shadowDist: COARSE ? 17 : 32, maxHi: QUAL[qual].hi });
  for (const [, M] of meshes) scene.remove(M.g); meshes.clear(); syncMeshes(race || demo); thumbQ = CX.BIKES.map(b => b.id); gWarm = performance.now() + 3000; if (viewOn) openViewer();
}).catch(e => { console.warn('3Dモデルを読み込めませんでした', e); });
let ENV = null, thumbQ = [], viewOn = false; const BT = {};
const numberOf = new Map();
function syncCrowd(r) {
  for (const id of [...CR.units.keys()]) if (id[0] !== '_' && (!r || !r.riders.some(x => x.id === id))) { CR.remove(id); numberOf.delete(id); }
  for (const [id, sp] of tags) if (!r || !r.riders.some(x => x.id === id)) { scene.remove(sp); tags.delete(id); }
  if (!r) return; let n = 1;
  for (const R of r.riders) {
    if (CR.units.has(R.id)) continue; let look;
    if (R.isPlayer) look = myLook(R.bike.id, 1);
    else { n++; n = R.no || n; look = CXRider.randomLook(R.look !== undefined ? R.look : ++lookNo * 7 + Math.floor(Math.random() * 9999), R.bike.id, n); if (R.remote && R.wear) look = CXRider.playerLook(R.bike.id, n, R.wear); else if (R.remote) look = Object.assign(CXRider.playerLook(R.bike.id, n), { kit: [R.color, 0x1b1b20, 0xffffff, 0x17171b, 0xf4f4f2, 0xf4f4f2], design: n % 8 }); }
    const u = CR.add(R.id, look); if (!u) continue; if (R.isPlayer) u.fp = 1;
    if (R.remote) { const sp = nameSprite(R.name); scene.add(sp); tags.set(R.id, sp); }
  }
}
// ピット：待っている予備の自転車と、渡し終わった自転車
const PB = { old: null, t: 0, fr: false };
function pitUnit(id, on, bike, s, u, mud) {
  let q = CR.units.get(id); if (!on) { if (q) q.show = false; return; } if (!q) { q = CR.add(id, CXRider.playerLook(bike, 1)); if (!q) return; } if (q.look.bike !== bike) CR.setLook(q, CXRider.playerLook(bike, 1));
  q.fp = 2; q.mud = mud; q.dist = 0; Object.assign(q.a, { ang: 0.35, stand: 0, carry: 0, push: 0, stop: 0, crash: 0, steer: 0 }); const e1 = course.sample(s + 0.5).e, e0 = course.sample(s - 0.5).e, p = W3(s, u, 0); CXRider.place(q, p.x, (e0 + e1) / 2 + 0.03, p.z, course.sample(s).h, Math.atan2(e1 - e0, 1)); q.show = true; CR.pose(q, true);
}
function pitBikes(r, dt) {
  const R = r.riders.find(x => x.isPlayer), box = course.pitBox; if (!R) { pitUnit('_pitA', false); pitUnit('_pitB', false); PB.old = null; return; }
  if (R.pitFree && !PB.fr) { const u = CR.units.get(R.id); PB.old = { id: R.bike.id, s: R.pos + 0.35, mud: u ? u.mud : 0 }; PB.t = 0; } PB.fr = R.pitFree; if (PB.old) { PB.t += dt; if (PB.t > 9 || !R.pos) PB.old = null; }
  const near = Math.abs(R.pos - box) < 70, base = Math.floor(R.dist / course.L) * course.L, nx = R.bikes.length > 1 ? R.bikes[1 - R.bikeIdx] : R.bike;
  pitUnit('_pitB', near && (R.pitReq || R.inPit) && !R.pitDone, nx.id, box + 1.5, 5.04, 0.02);
  pitUnit('_pitA', near && !!PB.old, PB.old ? PB.old.id : nx.id, PB.old ? Math.min(box - 0.72, PB.old.s + 1.1 * (1 - Math.exp(-2.6 * PB.t))) : box, 5.04, PB.old ? PB.old.mud : 0);
}
const seg0 = course.steep, seg1 = course.stairs, camF = new THREE.Vector3();
function updateCrowd(r, dt, camPos) {
  camera.updateMatrixWorld(); camera.getWorldDirection(camF);
  for (const [id, u] of CR.units) if (id[0] === '_') u.show = false;
  for (const R of r.riders) {
    const u = CR.units.get(R.id); if (!u) continue; const tag = tags.get(R.id);
    if (u.look.bike !== R.bike.id) { CR.setLook(u, Object.assign({}, u.look, { bike: R.bike.id })); u.mud *= 0.3; }
    let dist = R.dist, v = R.v; const me = R.isPlayer;
    if (R.state === 'done') { if (u.fv === undefined) { u.fv = R.v; u.fd = 0; } u.fv *= Math.exp(-0.28 * dt); u.fd += u.fv * dt; v = u.fv; dist += u.fd; }
    if ((R.state === 'dnf' && r.t - (R.dnfAt || 0) > 4) || (R.state === 'done' && v < 1.2)) { u.show = false; if (tag) tag.visible = false; continue; }
    const sm = course.sample(dist), air = R.state === 'air' ? clamp(1 - R.airT / 0.45, 0, 1) : 0, pos = ((dist % course.L) + course.L) % course.L;
    CXRider.animate(u, { v, state: R.state, effort: R.effort, exh: R.exh, chain: R.tr && R.tr.chain, free: R.pitFree, k: sm.k, vu: R.vu || 0, stairs: sm.stairs, steep: sm.steep, air }, dt);
    const ds = v * dt; u.mud = clamp(u.mud + ds * ({ mud: 0.0026, dirt: 0.00022, sand: 0.0001, snow: -0.0004, asphalt: -0.0001 }[sm.surf] || 0), 0, 0.95);
    // 1人称の自分：目より少し前にハンドルを置く
    const ca = u.a.carry, pu = u.a.push, on = Math.min(1, ca + pu), fo = me ? 0.60 * (1 - on) + 0.02 * on : 0, e1 = course.sample(dist + fo + 0.52).e, e0 = course.sample(dist + fo - 0.52).e, p = W3(dist + fo, R.u, 0);
    let lift = R.state === 'air' ? 0.35 * Math.sin(Math.PI * air) : 0; if (ca > 0.5) for (const b of course.barriers) { const d = pos + 0.1 - b; if (Math.abs(d) < 1.6) lift = Math.max(lift, 0.34 * Math.exp(-d * d / 0.45)); }
    if (Math.abs(e1 - e0) > 2) { u.show = false; continue; }
    if (me) { const st = u.a.stand; u.a.fpL = ca > 0.5 ? [0.24, 1.22, 0.25] : null; u.a.fpS = ca > 0.5 ? null : pu > 0.4 ? [0.34, 1.14, 0.26] : [-0.20 + 0.05 * st, 1.00 + 0.04 * st, 0.235]; u.a.fpP = [0.46, 0, 0.32]; u.a.fpC = [-0.02, 1.27, 0.345]; }
    CXRider.place(u, p.x, (e0 + e1) / 2 + 0.035 + lift, p.z, sm.h - Math.atan2(R.vu || 0, Math.max(v, 2.5)) * 0.6, Math.atan2(e1 - e0, 1.04) * (1 - 0.92 * on)); u.a.gr = (e1 - e0) / 1.04 * 0.92 * on;
    const dx = p.x - camPos.x, dy = p.y - camPos.y, dz = p.z - camPos.z; u.dist = me ? 0 : Math.sqrt(dx * dx + dy * dy + dz * dz) * (camera.fov / 74); 
    u.show = me ? u.a.crash < 0.3 : u.dist < 230 && dx * camF.x + dy * camF.y + dz * camF.z > -5;
    if (u.show) CR.pose(u, me);
    if (tag) { tag.position.set(p.x, p.y + 2.15 + lift, p.z); tag.visible = u.show && u.dist < 60; }
  }
  pitBikes(r, dt); CR.flush(QUAL[qual].lod);
}
// 動きが重いときは、自動で少しずつ軽くする（モデルの細かさ → 解像度 → 影）
const QUAL = COARSE ? [{ hi: [2, 6], lod: [5, 16, 34], px: 1.75 }, { hi: [1, 4], lod: [3, 12, 28], px: 1.4 }, { hi: [1, 3], lod: [2, 9, 34], px: 1.1 }, { hi: [1, 1], lod: [1, 6, 24], px: 1, sh: 0 }, { hi: [1, 1], lod: [1, 4, 16], px: 0.75, sh: 0 }]
  : [{ hi: [3, 12], lod: [7, 26, 62], px: 1.75 }, { hi: [2, 8], lod: [5, 18, 50], px: 1.35 }, { hi: [1, 5], lod: [3, 12, 40], px: 1 }, { hi: [1, 2], lod: [2, 8, 30], px: 0.85, sh: 0 }, { hi: [1, 1], lod: [1, 5, 20], px: 0.65, sh: 0 }];
let qual = COARSE ? 1 : 0; QP = () => QUAL[qual].px; let gT = 0, gN = 0, gBad = 0, gLast = 0, gWarm = 0;
function setQual(q) { qual = clamp(q, 0, QUAL.length - 1); if (CR) CR.maxHi = QUAL[qual].hi; if (VEN) VEN.setQuality(qual); sun.castShadow = QUAL[qual].sh !== 0; resize(); }
let gSlow = 0, gGood = 0, gTry = -1e9, gTop = COARSE ? 1 : 0;   // gTop：これより上げない画質（上げてみて重かったら下げる）
function govern() {   // 3Dを描いたコマごとに呼ぶ。遅いコマが半分を超えたときだけ「重い」とみなす（読み込み中の引っかかりは数えない）
  const now = performance.now(), d = gLast ? now - gLast : 0; gLast = now; if (d <= 0 || d > 3000 || now < gWarm) { gT = gN = gSlow = 0; return; }
  gT += d; gN++; if (d > (COARSE ? 37 : 25)) gSlow++; if (gT < 1200 || gN < 4) return;
  const avg = gT / gN, bad = gSlow > gN * 0.5; gT = gN = gSlow = 0; gBad = bad ? gBad + 1 : 0; gGood = bad ? 0 : gGood + 1;
  if (bad && (avg > 60 || gBad >= 2) && qual < QUAL.length - 1) { if (now - gTry < 9000) gTop = qual + 1; gBad = 0; setQual(qual + (avg > 60 ? 2 : 1)); gWarm = now + 700; }
  else if (gGood >= 4 && qual > gTop) { gGood = 0; gTry = now; setQual(qual - 1); gWarm = now + 700; }
}
function syncMeshes(r) {
  if (CR) { syncCrowd(r); return; }
  for (const [id, M] of meshes) if (!r || !r.riders.some(x => x.id === id)) { scene.remove(M.g); meshes.delete(id); }
  if (!r) return;
  for (const R of r.riders) if (!R.isPlayer && !meshes.has(R.id)) { const M = riderMesh(R.color); scene.add(M.g); meshes.set(R.id, M); if (R.remote) addName(M, R.name); }
}
function nameSprite(name) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 48; const x = c.getContext('2d');
  x.fillStyle = 'rgba(20,14,10,.7)'; x.fillRect(0, 0, 256, 48); x.fillStyle = '#fff'; x.font = '700 28px "M PLUS 1p", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(name, 128, 25);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false })); sp.scale.set(1.6, 0.3, 1); return sp;
}
function addName(M, name) { const sp = nameSprite(name); sp.position.y = 2.25; M.g.add(sp); }
function updateMeshes(r, dt, camPos) {
  followSun(); if (CR) { updateCrowd(r, dt, camPos); return; }
  for (const R of r.riders) {
    const M = meshes.get(R.id); if (!M) continue;
    if (R.state === 'dnf' && R.v === 0 && r.t - (R.dnfAt || 0) > 4) { M.g.visible = false; continue; }
    const p = W3(R.dist, R.u, 0);
    const lift = R.state === 'air' ? 0.35 * Math.sin(Math.PI * clamp(1 - R.airT / 0.45, 0, 1)) : 0;
    M.g.position.set(p.x, p.y + lift, p.z);
    M.g.rotation.y = course.sample(R.dist).h;
    const d2 = camPos ? camPos.distanceToSquared(p) : 0;
    M.g.visible = d2 < 220 * 220;
    poseRider(M, R, dt, d2 < 70 * 70);
  }
}
// 1人称の手元
const vm = new THREE.Group(); camera.add(vm);
const vmBars = new THREE.Group(); vm.add(vmBars);
{
  const bar = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.028, 0.028), MAT.dark); bar.position.set(0, -0.5, -0.74); vmBars.add(bar);
  const stem = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.035, 0.16), MAT.dark); stem.position.set(0, -0.51, -0.66); vmBars.add(stem);
  for (const x of [-0.26, 0.26]) {
    const hood = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.08, 0.08), MAT.dark); hood.position.set(x, -0.46, -0.78); vmBars.add(hood);
    const glove = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 6), new THREE.MeshLambertMaterial({ color: 0xe8452c })); glove.position.set(x, -0.44, -0.76); vmBars.add(glove);
  }
  const tyre = new THREE.Mesh(GEO.wheel, MAT.tyre); tyre.rotation.y = Math.PI / 2; tyre.position.set(0, -1.12, -1.05); vmBars.add(tyre);
}
const vmCarry = new THREE.Group(); vm.add(vmCarry);
{
  const tube = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 1.3), new THREE.MeshLambertMaterial({ color: 0x9fb7c9 })); tube.position.set(0.32, -0.2, -0.25); tube.rotation.x = -0.08; vmCarry.add(tube);
  const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.05, 0.24), MAT.dark); saddle.position.set(0.32, -0.15, 0.3); vmCarry.add(saddle);
  const glove = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), new THREE.MeshLambertMaterial({ color: 0xe8452c })); glove.position.set(0.25, -0.24, -0.45); vmCarry.add(glove);
}
vmCarry.visible = false;

/* ================= 音 ================= */
const AU = { ctx: null };
function audioInit() {
  if (AU.ctx) { if (AU.ctx.state === 'suspended') AU.ctx.resume().catch(() => { }); return; }
  try {
    const C = new (window.AudioContext || window.webkitAudioContext)();
    const buf = C.createBuffer(1, C.sampleRate * 2, C.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const mk = (type, f, q) => { const src = C.createBufferSource(); src.buffer = buf; src.loop = true; const fl = C.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const gn = C.createGain(); gn.gain.value = 0; src.connect(fl); fl.connect(gn); gn.connect(C.destination); src.start(); return { fl, gn }; };
    AU.wind = mk('lowpass', 500, 0.7); AU.tyre = mk('bandpass', 900, 1.2);
    AU.ctx = C;
  } catch (e) { }
}
function tone(f, dur, type, vol, f2) {
  const C = AU.ctx; if (!C) return;
  const o = C.createOscillator(), g = C.createGain(); o.type = type || 'square'; o.frequency.value = f;
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, C.currentTime + dur);
  g.gain.value = vol || 0.12; g.gain.exponentialRampToValueAtTime(0.0001, C.currentTime + dur);
  o.connect(g); g.connect(C.destination); o.start(); o.stop(C.currentTime + dur);
}
const SND = {
  beep: () => tone(660, 0.18, 'square', 0.1), go: () => tone(990, 0.5, 'square', 0.12),
  crash: () => { tone(140, 0.35, 'sawtooth', 0.2, 40); tone(90, 0.5, 'triangle', 0.25, 30); },
  mech: () => { tone(1400, 0.06, 'square', 0.12); setTimeout(() => tone(900, 0.08, 'square', 0.1), 70); },
  good: () => tone(880, 0.12, 'triangle', 0.12, 1320), bad: () => tone(220, 0.2, 'sawtooth', 0.1, 140),
  step: s => { noise(0.085, { asphalt: 1500, dirt: 520, mud: 240, snow: 1900, sand: 760, stairs: 640 }[s] || 520, 1.1, s === 'mud' ? 0.2 : 0.13); tone(s === 'stairs' ? 120 : 84, 0.07, 'sine', 0.13, 48); },
  tick: () => tone(2400 + Math.random() * 600, 0.025, 'square', 0.035),
};
function audioUpdate(R, dt) {
  if (!AU.ctx) return;
  const t = AU.ctx.currentTime, on = R && (mode === 'race' || mode === 'post');
  const v = on ? R.v : 0;
  AU.wind.gn.gain.setTargetAtTime(Math.min(0.22, v * v * 0.0011), t, 0.1);
  AU.wind.fl.frequency.setTargetAtTime(300 + v * 60, t, 0.1);
  const f = { asphalt: 1800, dirt: 900, mud: 260, snow: 2600, sand: 1300 }[R ? R.surf : 'dirt'] || 900;
  AU.tyre.fl.frequency.setTargetAtTime(f, t, 0.1);
  AU.tyre.gn.gain.setTargetAtTime(on && R.state !== 'carry' ? Math.min(0.14, v * 0.016) : 0, t, 0.1);
  // メカダメージがたまると、チェーンがきしむ音が増える
  if (on && R.state === 'ride' && R.v > 2) { const r = CX.troubleRate(R.dmg); AU.creak = (AU.creak || 0) + dt * clamp(r * 900, 0, 7); if (AU.creak > 1) { AU.creak = 0; SND.tick(); } }
}

/* ================= 入力 ================= */
const keys = {}; const edge = { hop: false, carry: false, pit: false, fix: false };
const KEYMAP = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'push', KeyW: 'push', ShiftLeft: 'sprint', ShiftRight: 'sprint', ArrowDown: 'brake', KeyS: 'brake', KeyJ: 'hop', Space: 'carry', KeyP: 'pit', KeyR: 'fix' };
addEventListener('keydown', e => {
  audioInit();
  if (e.target && e.target.tagName === 'INPUT' && e.target.type === 'text') return;
  if (mgActive) { mgKey(e); return; }
  if (e.code === 'Escape' && (mode === 'race')) { togglePause(); e.preventDefault(); return; }
  const k = KEYMAP[e.code]; if (!k) return;
  if (mode === 'race' || mode === 'count') e.preventDefault();
  if (k in edge) { if (!e.repeat) edge[k] = true; } else keys[k] = true;
  if (k === 'push' && !e.repeat) edge.fix = true;
});
addEventListener('keyup', e => { const k = KEYMAP[e.code]; if (k) keys[k] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
for (const b of document.querySelectorAll('#touch button')) {
  const k = b.dataset.k;
  b.addEventListener('pointerdown', e => { e.preventDefault(); audioInit(); if (k in edge) edge[k] = true; else keys[k] = true; if (k === 'push') edge.fix = true; b.setPointerCapture(e.pointerId); });
  const up = () => { if (!(k in edge)) keys[k] = false; };
  b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up);
}
function control() {
  const c = { steer: (keys.right ? 1 : 0) - (keys.left ? 1 : 0), effort: keys.brake ? 'brake' : keys.sprint ? 'sprint' : keys.push ? 'push' : 'normal', hop: edge.hop, carry: edge.carry, pit: edge.pit, fix: edge.fix };
  edge.hop = edge.carry = edge.pit = edge.fix = false;
  return c;
}

/* ================= 画面 ================= */
let screenNow = 'home';
function show(id) {
  screenNow = id;
  for (const el of document.querySelectorAll('.screen')) el.hidden = el.id !== id;
  $('hud').hidden = !(mode === 'race' || mode === 'count' || mode === 'post') || id !== '';
  if (id !== 'viewer' && id !== 'gacha' && viewOn) { viewOn = false; if (CR) CR.attach(scene); }
  if (id === 'home') renderHome(); if (id === 'wear') renderWear();
}
for (const b of document.querySelectorAll('[data-back]')) b.addEventListener('click', () => show('home'));
function statBars(st) {
  return STATS.map(s => `<div class="stat"><span>${s.name}<span class="small">（${s.eff}）</span></span><div class="bar"><i style="width:${st[s.k]}%"></i></div><b class="num">${st[s.k]}</b></div>`).join('');
}
function renderHome() {
  $('money').textContent = yen(save.money);
  $('record').textContent = `${save.races}レース・優勝${save.wins}回` + (save.best ? `・ベスト ${fmtT(save.best)}` : '');
  $('stats').innerHTML = statBars(save.stats);
  const m = CX.bikeById(save.main), s = CX.bikeById(save.spare);
  $('bikes').textContent = `メイン：${m.name}（${m.weight}kg）　予備：${s.name}`;
}
$('bTrain').onclick = () => { renderTrain(); show('train'); };
$('bShop').onclick = () => { renderShop(); show('shop'); };
$('bGarage').onclick = () => { renderGarage(); show('garage'); };
$('bHow').onclick = () => show('how');
$('bView').onclick = () => openViewer();
$('bNpc').onclick = () => { renderLobby(); show('lobby'); };
$('bOnline').onclick = () => openOnline();
$('bTrial').onclick = () => { audioInit(); startTrial(); };

// ---- トレーニング ----
const tCost = st => 10000 + 300 * st;
function renderTrain() {
  if (gymOK()) CXTrain.load('train_data.js').catch(() => { gymBad = true; });
  $('tMoney').textContent = yen(save.money);
  $('tList').innerHTML = STATS.map(s => {
    const v = save.stats[s.k], c = tCost(v), max = v >= 100;
    return `<div class="card tcard"><h3>${s.train}</h3><div class="small">${s.name}（${s.eff}）が伸びる</div><div class="big num">${v}</div><div class="bar" style="margin:6px 0 10px"><i style="width:${v}%"></i></div><button class="go" data-t="${s.k}" ${max || save.money < c ? 'disabled' : ''} style="width:100%">${max ? '最大' : yen(c) + ' でやる'}</button></div>`;
  }).join('');
  for (const b of $('tList').querySelectorAll('button[data-t]')) b.onclick = () => startMini(b.dataset.t);
}

// ---- ショップ ----
let shopTier = 'low';
const bikeImg = id => `<img class="bimg" data-bike="${id}" alt="" ${BT[id] ? `src="${BT[id]}"` : 'hidden'}>`;
const norm = (v, a, b) => clamp((v - a) / (b - a), 0, 1) * 100;
function specRows(b) {
  return [
    ['重量', norm(11.5 - b.weight, 0, 5), b.weight.toFixed(1) + 'kg'],
    ['担ぎやすさ', b.carry * 20, '★'.repeat(b.carry)],
    ['メカトラの発生しやすさ', norm(b.trouble, 0.7, 1.25), '×' + b.trouble.toFixed(2)],
    ['空気抵抗', norm(1.05 - b.aero, 0, 0.11), '×' + b.aero.toFixed(2)],
    ['オンロードでのスピード', norm(b.road, 0.94, 1.08), '×' + b.road.toFixed(2)],
  ].map(([n, w, t]) => `<div class="spec"><span>${n}</span><div class="bar"><i style="width:${w}%"></i></div><b>${t}</b></div>`).join('');
}
function renderShop() {
  $('sMoney').textContent = yen(save.money);
  $('tierTabs').innerHTML = Object.entries(CX.TIERS).map(([k, n]) => `<button data-tier="${k}" aria-pressed="${k === shopTier}">${n}</button>`).join('');
  for (const b of $('tierTabs').querySelectorAll('button')) b.onclick = () => { shopTier = b.dataset.tier; renderShop(); };
  $('sList').innerHTML = CX.BIKES.filter(b => b.tier === shopTier).map(b => {
    const own = save.owned.includes(b.id);
    return `<div class="card bcard">${bikeImg(b.id)}<div class="row" style="justify-content:space-between"><h3>${b.name}</h3><span class="price num">${yen(b.price)}</span></div><p class="small" style="margin:4px 0 8px">${b.desc}</p>${specRows(b)}
    <div style="margin-top:10px">${own ? '<span class="own">持っている</span>' : `<button class="go" data-buy="${b.id}" ${save.money < b.price ? 'disabled' : ''} style="width:100%">買う</button>`}</div></div>`;
  }).join('');
  for (const btn of $('sList').querySelectorAll('[data-buy]')) btn.onclick = () => {
    const b = CX.bikeById(btn.dataset.buy); if (save.money < b.price) return;
    save.money -= b.price; save.owned.push(b.id); persist(); SND.good(); renderShop();
  };
}
function renderGarage() {
  $('gList').innerHTML = save.owned.map(id => {
    const b = CX.bikeById(id);
    return `<div class="card bcard">${bikeImg(id)}<h3>${b.name}</h3><div class="small" style="margin-bottom:6px">${CX.TIERS[b.tier]}・${b.desc}</div>${specRows(b)}
    <div class="row" style="margin-top:10px"><button data-main="${id}" aria-pressed="${save.main === id}" ${save.main === id ? 'class="go"' : ''}>${save.main === id ? 'メイン ✓' : 'メインにする'}</button>
    <button data-spare="${id}" ${save.spare === id ? 'class="go"' : ''}>${save.spare === id ? '予備 ✓' : '予備にする'}</button></div></div>`;
  }).join('');
  for (const b of $('gList').querySelectorAll('[data-main]')) b.onclick = () => { save.main = b.dataset.main; persist(); renderGarage(); };
  for (const b of $('gList').querySelectorAll('[data-spare]')) b.onclick = () => { save.spare = b.dataset.spare; persist(); renderGarage(); };
}

// ---- NPCロビー ----
let npcLaps = 3, preField = null;
function renderLobby() {
  for (const b of $('lapSeg').querySelectorAll('button')) b.setAttribute('aria-pressed', String(+b.dataset.laps === npcLaps));
  const m = CX.bikeById(save.main), s = CX.bikeById(save.spare);
  $('lBikes').innerHTML = `メイン：<b>${esc(m.name)}</b>（${m.weight}kg）／予備（ピット）：<b>${esc(s.name)}</b>　<button id="lGar" style="min-height:36px;padding:4px 12px">変更</button>`;
  $('lGar').onclick = () => { renderGarage(); show('garage'); };
  const tmp = CX.Race(course, { laps: npcLaps });
  preField = CX.makeField(tmp, 40);
  const top = preField.slice().sort((a, b) => avg(b.st) - avg(a.st)).slice(0, 5);
  $('rivals').innerHTML = top.map(R => `${esc(R.name)}（総合${Math.round(avg(R.st))}・${esc(R.bike.name)}）`).join('<br>') + `<br>あなた：総合${Math.round(avg(save.stats))}`;
}
const avg = st => (st.sta + st.spr + st.core + st.str + st.tech) / 5;
for (const b of $('lapSeg').querySelectorAll('button')) b.onclick = () => { npcLaps = +b.dataset.laps; for (const x of $('lapSeg').querySelectorAll('button')) x.setAttribute('aria-pressed', String(x === b)); };
$('readyNpc').onclick = () => { audioInit(); startNpcRace(); };

/* ================= 3Dの筋トレ（夜のガレージジム） ================= */
let GYM = null, gymBad = false, gymWait = false;
const gymOK = () => !!(window.CXTrain && renderer && renderer.capabilities.isWebGL2 && !gymBad);
function noise(dur, freq, q, vol, f2, delay) {
  const C = AU.ctx; if (!C) return; const n = Math.floor(C.sampleRate * dur), b = C.createBuffer(1, n, C.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  const s = C.createBufferSource(), f = C.createBiquadFilter(), g = C.createGain(), t = C.currentTime + (delay || 0); s.buffer = b; f.type = 'bandpass'; f.frequency.setValueAtTime(freq, t); if (f2) f.frequency.exponentialRampToValueAtTime(f2, t + dur); f.Q.value = q; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.18); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(f); f.connect(g); g.connect(C.destination); s.start(t); s.stop(t + dur);
}
const GSND = {
  bad: () => { tone(150, 0.3, 'sawtooth', 0.09, 70); noise(0.5, 420, 1.2, 0.16, 260); },
  drive: pf => { tone(pf ? 990 : 760, 0.16, 'triangle', 0.12, pf ? 1980 : 1180); if (pf) setTimeout(() => tone(1480, 0.22, 'triangle', 0.09, 2220), 70); noise(0.42, 900, 0.8, 0.22, 380); tone(70, 0.3, 'sine', 0.22, 44); },
  clank: v => { const k = v || 1; for (const [f, d] of [[2130, 0.22], [3170, 0.16], [1420, 0.3]]) tone(f, d, 'triangle', 0.035 * k, f * 0.985); noise(0.07, 3800, 2, 0.12 * k); tone(82, 0.14, 'sine', 0.2 * k, 50); },
  creak: () => noise(0.22, 260, 6, 0.10, 190), heart: () => { for (const t of [0, 170, 760, 930]) setTimeout(() => tone(62, 0.14, 'sine', 0.3, 42), t); },
  fanfare: () => { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, i === 3 ? 0.5 : 0.14, 'triangle', 0.11), i * 95)); },
};
const gymKg = st => Math.round((40 + st * 1.5) / 2.5) * 2.5;
function gymSay(t, c) { const e = $('gFb'); e.textContent = t; e.className = ''; void e.offsetWidth; e.className = 'pop ' + (c || ''); }
function openGym() {
  if (gymWait) return; audioInit(); show('gym'); $('gRes').hidden = true; $('gFb').className = ''; $('gFb').textContent = ''; $('gDots').innerHTML = ''; $('gKg').textContent = ''; $('gHint').hidden = true;
  if (!GYM) { gymWait = true; $('gFade').style.opacity = 1; $('gWait').hidden = false; }
  const gone = () => $('gym').hidden;
  CXTrain.load('train_data.js').then(() => new Promise(ok => setTimeout(ok, 50))).then(() => {
    gymWait = false; if (gone()) return; if (!GYM) GYM = CXTrain.Gym({ renderer, coarse: COARSE, crowd: () => CR, sound: GSND }); $('gWait').hidden = true;
    const st = save.stats.str, c = tCost(st); if (save.money < c || st >= 100) { quitGym(); return; }
    save.money -= c; persist(); const def = MG.str, kg = gymKg(st); mgActive = { k: 'str', gym: true, def, i: 0, ok: 0, done: false, from: st };
    $('gKg').textContent = kg + 'kg × ' + def.n + '回'; $('gHint').hidden = false; $('gDots').innerHTML = '<i></i>'.repeat(def.n);
    GYM.start({ n: def.n, kg, bike: save.main, calm: matchMedia('(prefers-reduced-motion:reduce)').matches,
      onRep: (ok, label, pf, s) => { gymSay(label, ok === null ? 'last' : ok ? (pf ? 'pf' : 'ok') : 'ng'); if (ok === null) return; mgActive.i = s.i; mgActive.ok = s.ok; $('gDots').children[s.i - 1].className = ok ? (pf ? 'pf' : 'ok') : 'ng'; if (s.i > 1) $('gHint').hidden = true; },
      onEnd: s => { mgActive.ok = s.ok; mgActive.done = true; finishMini(); gymResult(); } });
  }).catch(e => { console.warn('3Dのトレーニングを開けませんでした', e); gymWait = false; gymBad = true; if (!gone()) { show('train'); startMini('str'); } });
}
function gymResult() {
  const g = mgActive, n = g.def.n, a = g.from, b = save.stats.str, c = tCost(b); $('gHint').hidden = true; $('gFb').className = ''; $('gFb').textContent = '';
  $('gRTitle').textContent = g.ok === n ? '全部成功！' : g.ok >= n * 0.75 ? 'いい追い込み！' : g.ok >= n * 0.5 ? 'まずまず' : 'もうヘトヘト…';
  $('gROk').textContent = g.ok + ' / ' + n + ' 回成功' + (g.ok === n ? '（ボーナス+1）' : ''); $('gRNum').innerHTML = '筋力 <b class="num">' + a + '</b> → <b class="num up">' + b + '</b>'; const bar = $('gRBar'); bar.style.transition = 'none'; bar.style.width = a + '%'; $('gROld').style.width = a + '%'; void bar.offsetWidth; bar.style.transition = ''; setTimeout(() => { bar.style.width = b + '%'; }, 250);
  const nk = gymKg(b), ok = gymKg(a); $('gRKg').textContent = nk > ok ? '次のバーベルは ' + nk + 'kg（+' + (nk - ok) + 'kg）' : ''; const r = $('gAgain'); r.disabled = b >= 100 || save.money < c; r.textContent = b >= 100 ? '筋力は最大です' : 'もう1回（' + yen(c) + '）'; $('gRMoney').textContent = '所持金 ' + yen(save.money); $('gRes').hidden = false;
}
function quitGym() { if (GYM) GYM.stop(); mgActive = null; if (CR) CR.attach(scene); renderTrain(); show('train'); }
$('gQuit').onclick = quitGym; $('gBack').onclick = quitGym; $('gAgain').onclick = () => { mgActive = null; openGym(); };
$('gPad').addEventListener('pointerdown', e => { e.preventDefault(); if (mgActive && mgActive.gym) GYM.press(); });
function gymFrame(dt) { const f = GYM.frame(dt, innerWidth, innerHeight); $('gFade').style.opacity = f; }

/* ================= ミニゲーム（トレーニング） ================= */
let mgActive = null;
const mgc = $('mg'), mx = mgc.getContext('2d');
const MG = {
  str: { title: '筋トレ', n: 8, help: 'ゲージの針が緑の範囲に来たら Space かタップ。8回。', pads: false },
  sta: { title: 'ランニング', n: 12, help: '落ちてくる足あとが線に重なったら、左は ← / 右は →（下の左右ボタンでも可）。12歩。', pads: true },
  core: { title: '体幹トレーニング', n: 10, help: '揺れる体を ← → で真ん中に保つ。合図のときに真ん中にいれば成功。10回。', pads: true },
  spr: { title: 'ロードバイク', n: 10, help: 'ペダルが一番上（赤い印）に来たら Space かタップ。だんだん速くなる。10回。', pads: false },
  tech: { title: 'マウンテンバイク', n: 8, help: '岩や丸太が黄色い範囲に入ったら Space かタップでジャンプ。8回。', pads: false },
};
function startMini(k) {
  const st = save.stats[k], c = tCost(st); if (save.money < c || st >= 100) return;
  if (k === 'str' && gymOK()) { openGym(); return; }
  save.money -= c; persist();
  audioInit();
  const def = MG[k];
  mgActive = { k, def, i: 0, ok: 0, t: 0, fb: '', fbT: 0, done: false, x: 0, vx: 0, notes: [], obs: [], ang: 0, cool: 0, lift: 0, nextCheck: 1.4, nextObs: 0.8, jump: 0 };
  if (k === 'sta') { let t = 1.2; for (let i = 0; i < def.n; i++) { mgActive.notes.push({ t, side: i % 2, hit: false, judged: false }); t += Math.max(0.42, 0.62 - i * 0.017); } }
  $('mgTitle').textContent = def.title; $('mgHelp').textContent = def.help;
  $('mgPads').hidden = !def.pads;
  show('mini');
}
$('mgQuit').onclick = () => { mgActive = null; renderTrain(); show('train'); };
function mgPress(side) {
  const g = mgActive; if (!g || g.done) return;
  const k = g.k;
  const judge = (ok, txt) => { g.i++; if (ok) { g.ok++; SND.good(); } else SND.bad(); g.fb = txt || (ok ? 'ナイス！' : 'ミス'); g.fbT = 0.6; };
  if (k === 'str') { if (g.cool > 0) return; const x = 0.5 + 0.45 * Math.sin(g.t * (2.3 + 0.32 * g.i)); const w = 0.22 - 0.014 * g.i; const ok = Math.abs(x - 0.5) < w / 2; judge(ok); g.cool = 0.7; g.lift = ok ? 1 : -0.4; }
  else if (k === 'sta') {
    const n = g.notes.find(n => !n.judged && Math.abs(n.t - g.t) < 0.32); if (!n) return;
    n.judged = true; judge(n.side === side && Math.abs(n.t - g.t) < 0.14, n.side !== side ? '足が逆！' : null);
  }
  else if (k === 'core') { g.vx += side ? 0.9 : -0.9; }
  else if (k === 'spr') { if (g.cool > 0) return; const a = ((g.ang % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2); const d = Math.min(Math.abs(a - Math.PI * 1.5), Math.abs(a + Math.PI * 0.5)); judge(d < 0.34); g.cool = 0.25; }
  else if (k === 'tech') {
    if (g.cool > 0 || g.jump > 0) return;
    const o = g.obs.find(o => !o.judged && o.x > 150 && o.x < 250);
    g.jump = 0.55;
    if (o) { o.judged = true; o.ok = true; } else g.cool = 0.45;
  }
}
function mgKey(e) {
  if (e.repeat) return;
  if (mgActive && mgActive.gym) { if (e.code === 'Escape') { quitGym(); return; } if (!mgActive.done && (e.code === 'Space' || e.code === 'Enter' || e.code === 'KeyJ')) { e.preventDefault(); GYM.press(); } return; }
  if (e.code === 'Space' || e.code === 'KeyJ' || e.code === 'Enter') { e.preventDefault(); mgPress(1); }
  else if (e.code === 'ArrowLeft' || e.code === 'KeyA') { e.preventDefault(); mgPress(0); }
  else if (e.code === 'ArrowRight' || e.code === 'KeyD') { e.preventDefault(); mgPress(1); }
}
mgc.addEventListener('pointerdown', e => { const r = mgc.getBoundingClientRect(); mgPress(e.clientX - r.left > r.width / 2 ? 1 : 0); });
$('mgL').addEventListener('pointerdown', e => { e.preventDefault(); mgPress(0); });
$('mgR').addEventListener('pointerdown', e => { e.preventDefault(); mgPress(1); });
function mgUpdate(dt) {
  const g = mgActive; if (!g) return;
  const W = 960, H = 600, n = g.def.n;
  if (!g.done) {
    g.t += dt; g.cool = Math.max(0, g.cool - dt); g.fbT = Math.max(0, g.fbT - dt); g.lift *= Math.pow(0.1, dt);
    if (g.k === 'core') {
      g.vx += (Math.sin(g.t * 1.7) * 0.9 + Math.sin(g.t * 3.1 + 1) * 0.6 + (Math.random() - 0.5) * 3) * dt * (1 + g.i * 0.12);
      g.vx *= Math.pow(0.5, dt); g.x = clamp(g.x + g.vx * dt, -1, 1);
      if (g.t > g.nextCheck) { g.nextCheck += 1.25; const ok = Math.abs(g.x) < 0.22; g.i++; if (ok) { g.ok++; SND.good(); } else SND.bad(); g.fb = ok ? 'キープ！' : 'ぐらついた'; g.fbT = 0.6; }
    }
    if (g.k === 'sta') for (const nt of g.notes) if (!nt.judged && g.t - nt.t > 0.2) { nt.judged = true; g.i++; SND.bad(); g.fb = 'ミス'; g.fbT = 0.6; }
    if (g.k === 'spr') g.ang += dt * (3.2 + 0.42 * g.i);
    if (g.k === 'tech') {
      g.jump = Math.max(0, g.jump - dt);
      g.nextObs -= dt; const spawned = g.obs.length;
      if (g.nextObs <= 0 && spawned < n) { g.obs.push({ x: W + 40, kind: Math.random() < 0.5 ? 0 : 1, judged: false, ok: false }); g.nextObs = 1.0 + Math.random() * 0.7; }
      for (const o of g.obs) { o.x -= dt * (330 + g.i * 12); if (!o.counted && o.x < 120) { o.counted = true; g.i++; if (o.ok) { g.ok++; SND.good(); g.fb = 'ナイス！'; } else { SND.bad(); g.fb = 'ぶつかった'; } g.fbT = 0.6; } }
    }
    if (g.i >= n) { g.done = true; g.endT = g.t; finishMini(); }
  }
  // 描画
  mx.fillStyle = '#2b1f16'; mx.fillRect(0, 0, W, H);
  mx.fillStyle = '#f5efe4'; mx.font = '700 34px "M PLUS 1p", sans-serif'; mx.textAlign = 'left';
  mx.fillText(`${Math.min(g.i, n)} / ${n}　成功 ${g.ok}`, 30, 52);
  if (g.fbT > 0) { mx.textAlign = 'center'; mx.font = '64px "Dela Gothic One", sans-serif'; mx.fillStyle = g.fb.includes('ナイス') || g.fb.includes('キープ') ? '#8fd16a' : '#e8452c'; mx.fillText(g.fb, W / 2, 130); }
  mx.textAlign = 'center';
  if (g.k === 'str') {
    const x = 0.5 + 0.45 * Math.sin(g.t * (2.3 + 0.32 * g.i)), w = 0.22 - 0.014 * g.i;
    mx.fillStyle = '#4a3828'; mx.fillRect(130, 470, 700, 46); mx.fillStyle = '#8fd16a'; mx.fillRect(130 + 700 * (0.5 - w / 2), 470, 700 * w, 46);
    mx.fillStyle = '#fff'; mx.fillRect(130 + 700 * x - 5, 455, 10, 76);
    const y = 330 - g.lift * 110; mx.fillStyle = '#ddd'; mx.fillRect(250, y, 460, 14); mx.fillStyle = '#1d1d22'; mx.fillRect(220, y - 50, 40, 114); mx.fillRect(700, y - 50, 40, 114);
    mx.fillStyle = '#e8452c'; mx.beginPath(); mx.arc(480, y + 120, 46, 0, 7); mx.fill(); mx.fillRect(445, y + 160, 70, 100);
    mx.fillStyle = '#e2b48f'; mx.fillRect(330, y + 8, 30, 110); mx.fillRect(600, y + 8, 30, 110);
  } else if (g.k === 'sta') {
    const hitY = 470, sp = 520;
    mx.strokeStyle = '#f5efe4'; mx.lineWidth = 4; mx.beginPath(); mx.moveTo(220, hitY); mx.lineTo(740, hitY); mx.stroke();
    mx.fillStyle = '#5a4634'; mx.fillRect(300, 150, 120, 360); mx.fillRect(540, 150, 120, 360);
    mx.font = '28px "Dela Gothic One"'; mx.fillStyle = '#cbbfae'; mx.fillText('左 ←', 360, 560); mx.fillText('→ 右', 600, 560);
    for (const nt of g.notes) {
      const y = hitY - (nt.t - g.t) * sp; if (y < 140 || y > 560 || (nt.judged && nt.t < g.t)) continue;
      mx.fillStyle = nt.side ? '#eef3f7' : '#f2b33d'; mx.beginPath(); mx.ellipse(nt.side ? 600 : 360, y, 34, 22, 0, 0, 7); mx.fill();
    }
  } else if (g.k === 'core') {
    mx.fillStyle = '#4a3828'; mx.fillRect(130, 480, 700, 30); mx.fillStyle = '#8fd16a'; mx.fillRect(480 - 700 * 0.11, 480, 700 * 0.22, 30);
    mx.fillStyle = '#fff'; mx.beginPath(); mx.arc(480 + g.x * 350, 495, 20, 0, 7); mx.fill();
    mx.save(); mx.translate(480, 380); mx.rotate(g.x * 0.5);
    mx.fillStyle = '#e8452c'; mx.fillRect(-220, -24, 360, 48); mx.fillStyle = '#e2b48f'; mx.beginPath(); mx.arc(175, -6, 34, 0, 7); mx.fill();
    mx.fillStyle = '#1d1d22'; mx.fillRect(-260, -14, 60, 28); mx.fillStyle = '#e2b48f'; mx.fillRect(110, 20, 22, 70); mx.restore();
    const tl = 1 - ((g.nextCheck - g.t) / 1.25); mx.strokeStyle = '#f2b33d'; mx.lineWidth = 8; mx.beginPath(); mx.arc(870, 90, 34, -1.57, -1.57 + tl * 6.28); mx.stroke();
  } else if (g.k === 'spr') {
    const cx = 480, cy = 340, R = 120;
    mx.strokeStyle = '#5a4634'; mx.lineWidth = 16; mx.beginPath(); mx.arc(cx, cy, R, 0, 7); mx.stroke();
    mx.fillStyle = '#e8452c'; mx.beginPath(); mx.moveTo(cx, cy - R - 34); mx.lineTo(cx - 18, cy - R - 64); mx.lineTo(cx + 18, cy - R - 64); mx.fill();
    const a = g.ang; mx.strokeStyle = '#eef3f7'; mx.lineWidth = 14; mx.beginPath(); mx.moveTo(cx, cy); mx.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R); mx.stroke();
    mx.fillStyle = '#f2b33d'; mx.beginPath(); mx.arc(cx + Math.cos(a) * R, cy + Math.sin(a) * R, 22, 0, 7); mx.fill();
    mx.fillStyle = '#cbbfae'; mx.font = '28px "Dela Gothic One"'; mx.fillText(`ケイデンス ${Math.round((3.2 + 0.42 * g.i) * 9.55)} rpm`, cx, 560);
  } else if (g.k === 'tech') {
    mx.fillStyle = '#5c6b3c'; mx.fillRect(0, 430, W, 170); mx.fillStyle = 'rgba(242,179,61,.28)'; mx.fillRect(150, 300, 100, 130); mx.strokeStyle = '#f2b33d'; mx.lineWidth = 3; mx.strokeRect(150, 300, 100, 130);
    for (const o of g.obs) { mx.fillStyle = o.kind ? '#7a6a5a' : '#6b4a2a'; if (o.kind) { mx.beginPath(); mx.ellipse(o.x, 410, 34, 24, 0, 0, 7); mx.fill(); } else mx.fillRect(o.x - 40, 400, 80, 30); }
    const jy = g.jump > 0 ? Math.sin(Math.PI * (1 - g.jump / 0.55)) * 110 : 0;
    mx.save(); mx.translate(120, 400 - jy);
    mx.strokeStyle = '#1d1d22'; mx.lineWidth = 7; for (const wx of [-40, 40]) { mx.beginPath(); mx.arc(wx, 0, 26, 0, 7); mx.stroke(); }
    mx.strokeStyle = '#2a5dcf'; mx.beginPath(); mx.moveTo(-40, 0); mx.lineTo(-5, -38); mx.lineTo(36, -38); mx.lineTo(40, 0); mx.moveTo(-5, -38); mx.lineTo(0, 0); mx.stroke();
    mx.fillStyle = '#e8452c'; mx.fillRect(-12, -92, 26, 50); mx.fillStyle = '#e2b48f'; mx.beginPath(); mx.arc(10, -104, 16, 0, 7); mx.fill(); mx.restore();
  }
  if (g.done) {
    mx.fillStyle = 'rgba(20,14,10,.82)'; mx.fillRect(0, 0, W, H);
    mx.fillStyle = '#fff'; mx.font = '72px "Dela Gothic One"'; mx.fillText(`${g.def.title} 終了`, W / 2, 230);
    mx.font = '700 40px "M PLUS 1p"'; mx.fillText(`成功 ${g.ok} / ${n}　${STATS.find(s => s.k === g.k).name} +${g.gain}`, W / 2, 320);
    mx.font = '500 28px "M PLUS 1p"'; mx.fillStyle = '#cbbfae'; mx.fillText('タップか Space でもどる', W / 2, 400);
    if (g.t - g.endT > 0.8 && g.wantExit) { mgActive = null; renderTrain(); show('train'); }
  }
}
function finishMini() {
  const g = mgActive, st = save.stats[g.k], n = g.def.n;
  g.gain = Math.max(0, Math.round(6 * (g.ok / n) * (1 - st / 130)) + (g.ok === n ? 1 : 0));
  save.stats[g.k] = Math.min(100, st + g.gain); persist();
}
const mgExit = () => { if (mgActive && mgActive.done) mgActive.wantExit = true; };
mgc.addEventListener('pointerup', mgExit); addEventListener('keyup', e => { if (mgActive && mgActive.done && (e.code === 'Space' || e.code === 'Enter')) mgExit(); });

/* ================= レース ================= */
let mode = 'menu', race = null, player = null, acc = 0, cdT = 0, online = null, postT = 0, lastEv = 0, paused = false;
let demo = null;
function startDemo() {
  if (COARSE && renderer) { demo = null; syncMeshes(null); return; }
  demo = CX.Race(course, { laps: 99 });
  const f = CX.makeField(demo, 12, 10); CX.grid(demo, f); f.forEach(r => demo.add(r));
  for (let i = 0; i < 600; i++) demo.step(1 / 30, {});
  syncMeshes(demo); paintRows(demo.ruts, 0, TH - 1); demo.ruts.dirty = false;
}
function newRace(laps, isOnline) {
  race = CX.Race(course, { laps, online: isOnline });
  player = CX.makeRider({ name: save.name || 'あなた', isPlayer: true, stats: Object.assign({}, save.stats), bikes: [save.main, save.spare], color: 0xe8452c });
  return race;
}
// 試走：観客も相手もいないコースを、好きなだけ走る
function startTrial() {
  race = CX.Race(course, { laps: 9999, trial: true });
  player = CX.makeRider({ name: save.name || 'あなた', isPlayer: true, stats: Object.assign({}, save.stats), bikes: [save.main, save.spare], color: 0xe8452c });
  CX.grid(race, [player]); race.add(player); if (VEN) VEN.setPeople(false); beginCountdown(); cdT = 3;
}
function startNpcRace() {
  newRace(npcLaps, false);
  const field = preField || CX.makeField(race, 40);
  preField = null;
  const all = field.concat([player]).sort((a, b) => avg(b.st) - avg(a.st));
  CX.grid(race, all); all.forEach(R => race.add(R));
  beginCountdown();
}
function beginCountdown() {
  if (window.gtag) gtag('event', 'play_cyclocross', { mode: race.trial ? 'trial' : race.online ? 'online' : race.laps === 1 ? 'practice' : 'npc' });   // アクセス計測
  mode = 'count'; cdT = 5; acc = 0; prep = 3; lastEv = 0; paused = false; demo = null;
  syncMeshes(race); paintRows(race.ruts, 0, TH - 1); race.ruts.dirty = false;
  $('feed').innerHTML = ''; show(''); $('hud').hidden = false; $('pause').hidden = true; $('pQuit').textContent = race.trial ? '試走を終わる' : 'リタイアしてホームへ（賞金なし）';
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  document.body.classList.add('racing');
}
function openPause() { if (mode !== 'race') return; $('pause').hidden = false; paused = !online; }
function togglePause() { if (!$('pause').hidden) { paused = false; $('pause').hidden = true; } else openPause(); }
$('hPause').onclick = openPause;
$('pResume').onclick = () => { paused = false; $('pause').hidden = true; };
$('pQuit').onclick = () => { paused = false; $('pause').hidden = true; endToHome(); };
function endToHome() {
  if (online) { leaveOnlineRace(); closeRoom(); }
  mode = 'menu'; race = null; player = null; $('count').hidden = true; document.body.classList.remove('racing'); if (VEN) VEN.setPeople(true); startDemo(); show('home');
}

const STEP = 1 / 60;
function raceTick(dt) {
  if (mode === 'count') {
    const before = Math.ceil(cdT); cdT = online ? (online.goAt - performance.now()) / 1000 : cdT - dt; const after = Math.ceil(cdT);
    if (after !== before && after > 0) SND.beep();
    $('count').hidden = false; $('count').textContent = cdT > 0 ? String(after) : 'GO!';
    if (cdT <= 0) { mode = 'race'; SND.go(); if (online) { online.last = performance.now(); acc = Math.min(1, -cdT); race.t += Math.max(0, -cdT - 1); } }
    race.step(0, {}); // 並びの順位だけ出す
    return;
  }
  if (mode === 'race' && !$('count').hidden && race.t > 0.8) $('count').hidden = true;
  if (mode === 'race' && !paused) {
    acc += online ? onlineDt() : dt; let n = 0; const lim = online ? 16 : 6; if (online) npcWatch(dt);
    while (acc >= STEP && n < lim) { race.step(STEP, control()); acc -= STEP; n++; if (online) onlineRemoteStep(STEP); }
    if (player.state === 'done' || player.state === 'dnf') { mode = 'post'; postT = 0; if (online) onlineSendState(true); }
  } else if (mode === 'post') {
    postT += dt;
    if (online) { acc += onlineDt(); npcWatch(dt); for (let k = 0; k < 16 && acc >= STEP; k++) { race.step(STEP, {}); acc -= STEP; onlineRemoteStep(STEP); } if ((onlineAllIn() && postT > 1.5) || postT > 120) showResult(); }
    else {
      for (let k = 0; k < 40; k++) race.step(1 / 30, {});
      if (race.riders.every(R => R.state === 'done' || R.state === 'dnf') || race.t > (player.finishTime || race.t) + 260) showResult();
    }
  }
  // 轍のテクスチャ
  if (race.ruts.dirty && (race.t * 4 | 0) !== (race.lastPaint || -1)) { race.lastPaint = race.t * 4 | 0; paintRows(race.ruts, race.ruts.dirtyLo, race.ruts.dirtyHi); race.ruts.dirty = false; }
  // イベント
  for (; lastEv < race.events.length; lastEv++) {
    const e = race.events[lastEv]; if (!e.player) continue;
    if (e.kind === 'lap' && race.trial) { const t = player.lapTimes[player.lapTimes.length - 1]; if (t && (!save.lapBest || t < save.lapBest)) { save.lapBest = t; persist(); } }
    if (e.kind === 'crash' || e.kind === 'pit' || e.kind === 'dnf') {
      const div = document.createElement('div'); div.textContent = e.text; $('feed').appendChild(div);
      while ($('feed').children.length > 3) $('feed').firstChild.remove();
      setTimeout(() => div.remove(), 4000);
    }
    if (e.kind === 'crash' || e.kind === 'dnf') { SND.crash(); $('flash').style.opacity = 1; setTimeout(() => $('flash').style.opacity = 0, 350); }
    else if (e.kind === 'mech') SND.mech(); else if (e.kind === 'good' || e.kind === 'pit' || e.kind === 'lap') SND.good(); else if (e.kind === 'warn') SND.bad();
  }
  if (online && (mode === 'race' || mode === 'post')) onlineSendState(false);
}

// ---- カメラ ----
const camPos = new THREE.Vector3(), look = new THREE.Vector3();
let bob = 0, shake = 0, camH = 1.55, menuS = 0, stepN = 0;
function playerCam(dt) {
  const R = player, crashed = R.state === 'crashed' || R.state === 'dnf';
  const carry = R.state === 'carry' || R.state === 'dismount' || R.state === 'push';
  const targetH = crashed ? 0.55 : carry ? 1.68 : 1.55;
  camH += (targetH - camH) * Math.min(1, 6 * dt);
  bob += dt * (carry ? 9 : 2 + R.v * 0.5);
  const me0 = CR && CR.units.get(R.id), amp = carry ? (me0 ? 0 : 0.05) : ({ asphalt: 0.004, dirt: 0.012, sand: 0.02, mud: 0.02, snow: 0.016 }[R.surf] || 0.01) * Math.min(1, R.v / 5);
  const lift = R.state === 'air' ? 0.35 * Math.sin(Math.PI * clamp(1 - R.airT / 0.45, 0, 1)) : 0;
  const p = W3(R.dist, R.u, camH + lift + Math.sin(bob) * amp);
  camera.position.copy(p);
  const ahead = W3(R.dist + 7 + R.v * 0.35, R.u * 0.8, camH - 0.55);
  if (R.state === 'crashed') shake = 0.6;
  shake *= Math.pow(0.15, dt);
  look.lerp(ahead, Math.min(1, 10 * dt));
  if (look.distanceTo(ahead) > 20) look.copy(ahead);
  camera.lookAt(look);
  camera.rotation.z += (crashed ? 0.6 : 0) + (Math.random() - 0.5) * shake * 0.2 + Math.sin(bob * 0.5) * amp * 0.6;
  camera.fov += ((74 + Math.min(10, R.v * 0.5)) - camera.fov) * Math.min(1, 3 * dt); camera.updateProjectionMatrix();
  const me = CR && CR.units.get(R.id);
  if (me) {   // 走っているとき：足の運びに合わせて、上下・左右にゆれる
    const rw = Math.min(1, me.a.carry + me.a.push) * Math.min(1, R.v / 1.6), ph = me.a.run * 2 * Math.PI, sf = Math.floor(me.a.run * 2 - 0.02);
    if (rw > 0.05) { camera.position.y += (0.055 * Math.cos(2 * ph - 0.84 * Math.PI) - 0.01) * rw; camera.translateX(0.030 * Math.sin(ph + 0.5) * rw); camera.rotation.z += 0.017 * Math.sin(ph + 0.5) * rw; camera.rotation.x -= 0.012 * Math.cos(2 * ph - 1.3) * rw; }
    if (sf !== stepN) { stepN = sf; if (rw > 0.5) SND.step(course.sample(R.pos).stairs ? 'stairs' : R.surf); }
  }
  if (me) { camera.rotation.z += (me.lean || 0) * -0.28; const st = me.a.stand; camera.position.y += 0.05 * st + 0.014 * st * Math.cos(2 * me.a.ang); camera.translateX(0.022 * st * Math.cos(me.a.ang)); }
  vm.visible = !crashed && !CR; vmBars.visible = !carry; vmCarry.visible = carry;
  vmBars.rotation.z = -R.vu * 0.05;
  camPos.copy(p);
}
function menuCam(dt) {
  if (!demo) return;
  demo.step(Math.min(dt, 1 / 20), {});
  if (demo.ruts.dirty && (demo.t * 2 | 0) !== (demo.lp || -1)) { demo.lp = demo.t * 2 | 0; paintRows(demo.ruts, demo.ruts.dirtyLo, demo.ruts.dirtyHi); demo.ruts.dirty = false; }
  const lead = demo.riders.reduce((a, b) => (b.dist > a.dist && b.state !== 'dnf' ? b : a), demo.riders[0]);
  menuS += ((lead.dist - 9) - menuS) * Math.min(1, 1.5 * dt);
  const p = W3(menuS, -2.4, 3.6); camera.position.lerp(p, Math.min(1, 3 * dt));
  const t = W3(lead.dist + 6, lead.u, 0.9); look.lerp(t, Math.min(1, 4 * dt)); camera.lookAt(look);
  camera.fov = 62; camera.updateProjectionMatrix(); vm.visible = false;
  camPos.copy(camera.position);
  updateMeshes(demo, dt, camPos);
}

// ---- HUD ----
const mini = $('mini2'), mm = mini.getContext('2d');
const MMP = []; { const [x0, x1, y0, y1] = course.bb, sc = 300 / Math.max(x1 - x0, y1 - y0); for (let s = 0; s < course.L; s += 4) { const p = course.sample(s); MMP.push([20 + (p.x - OX - x0) * sc, 320 - (p.y - OY - y0) * sc, p.surf]); } MMP.sc = sc; MMP.x0 = x0; MMP.y0 = y0; }
const MMC = { asphalt: '#9a9ca0', dirt: '#9b7048', mud: '#3d2c1c', snow: '#ffffff', sand: '#e0c890' };
function drawMini() {
  mm.clearRect(0, 0, 340, 340); mm.lineWidth = 9; mm.lineCap = 'round';
  for (let i = 0; i < MMP.length; i++) { const a = MMP[i], b = MMP[(i + 1) % MMP.length]; mm.strokeStyle = MMC[a[2]]; mm.beginPath(); mm.moveTo(a[0], a[1]); mm.lineTo(b[0], b[1]); mm.stroke(); }
  const pt = (R) => { const p = course.world(R.dist, R.u); return [20 + (p.x - OX - MMP.x0) * MMP.sc, 320 - (p.y - OY - MMP.y0) * MMP.sc]; };
  for (const R of race.riders) { if (R.isPlayer || R.state === 'dnf') continue; const [x, y] = pt(R); mm.fillStyle = R.remote ? '#f2b33d' : 'rgba(30,30,30,.85)'; mm.beginPath(); mm.arc(x, y, R.remote ? 7 : 4.5, 0, 7); mm.fill(); }
  const [x, y] = pt(player); mm.fillStyle = '#e8452c'; mm.strokeStyle = '#fff'; mm.lineWidth = 3; mm.beginPath(); mm.arc(x, y, 9, 0, 7); mm.fill(); mm.stroke();
}
let hudT = 0;
function hud(dt) {
  const R = player; if (!R) return;
  $('hSpd').textContent = Math.round(R.v * 3.6);
  hudT -= dt; if (hudT > 0) return; hudT = 0.1;
  const n = race.riders.length;
  if (race.trial) $('hPos').innerHTML = '<span style="font-size:.62em">試走</span>'; else $('hPos').innerHTML = (R.state === 'dnf' ? 'DNF' : R.rank) + `<small>/${n}</small>`;
  $('hLap').textContent = R.state === 'done' ? 'フィニッシュ' : `${race.lap(R)}周目 / ${race.laps}` + (race.lap(R) === race.laps ? '（最終周）' : '');
  $('hTime').textContent = fmtT(race.t);
  if (race.trial) { const L = R.lapTimes; $('hLap').textContent = `${race.lap(R)}周目`; $('hTime').innerHTML = fmtT(race.t - R.lapStart) + (L.length ? `<br>前の周 ${fmtT(L[L.length - 1])}` : '') + (save.lapBest ? `<br>ベスト ${fmtT(save.lapBest)}` : ''); }
  const sf = CX.SURF[R.surf];
  $('hSurf').textContent = R.inPit ? 'ピット' : sf.name + (sf.rut && R.rutD > 0.3 ? '・轍' : '');
  $('mSta').style.width = (R.sta / R.d.smax * 100) + '%'; $('mSta').style.background = R.exh ? 'var(--bad)' : 'var(--ok)';
  $('mInj').style.width = R.injury + '%';
  const dmgPct = clamp(R.dmg / 750 * 100, 0, 100); $('mDmg').style.width = dmgPct + '%';
  const rate = CX.troubleRate(R.dmg), perMin = (1 - Math.exp(-rate * 60)) * 100;
  $('mDmg').style.background = perMin > 15 ? 'var(--bad)' : perMin > 3 ? 'var(--warn)' : 'var(--ok)';
  $('hMech').textContent = R.bike.name;
  const fixBtn = document.querySelector('#touch [data-k=fix]'); if (fixBtn) fixBtn.hidden = !R.tr.chain;
  const tags = [];
  if (R.tr.flat) tags.push('<span class="tag bad">パンク</span>');
  if (R.tr.shift) tags.push('<span class="tag bad">変速トラブル</span>');
  if (R.exh) tags.push('<span class="tag bad">息切れ</span>');
  if (R.pitReq && !R.inPit) tags.push('<span class="tag">ピット予約</span>');
  $('hTags').innerHTML = tags.join('<br>');
  // ヒント
  const fwd = a => { let d = a - R.pos; if (d < -course.L / 2) d += course.L; if (d > course.L / 2) d -= course.L; return d; };
  let hint = '';
  const nb = race.nextBarrier(R.pos), st = fwd(course.stairs[0]), stE = fwd(course.stairs[1]), sp = fwd(course.steep[0]), spE = fwd(course.steep[1]), pt = fwd(course.pit[0]);
  const carry = R.state === 'carry' || R.state === 'dismount';
  if (R.tr.chain) hint = (matchMedia('(pointer:coarse)').matches ? 'チェーンが外れた！' : 'チェーンが外れた！ <b>↑</b>を連打') + `（あと${6 - R.chainFix}回）`;
  else if (R.state === 'done') hint = 'フィニッシュ';
  else if (race.t < 8 && R.effort !== 'sprint') hint = (COARSE ? '「スプリント」' : '<b>Shift</b>') + 'でスタートダッシュ';
  else if (nb.d > -0.5 && nb.d < 35) hint = `バリアまで ${Math.max(0, nb.d).toFixed(0)}m`;
  else if (st > 0 && st < 40) hint = `階段まで ${st.toFixed(0)}m`;
  else if (sp > 0 && sp < 40) hint = `激坂まで ${sp.toFixed(0)}m`;
  else if (!carry && R.state === 'ride' && (() => {
    // 急カーブの手前で、このままでは曲がりきれないとき（減速は自分でする）
    const g = 9.81;
    for (let a = 2; a <= Math.max(16, R.v * 3); a += 2) {
      const p = course.sample(R.pos + a); if (Math.abs(p.k) < 0.03) continue;
      const vs = Math.sqrt(CX.SURF[p.surf].grip * 0.6 * g / Math.abs(p.k));
      if (R.v > vs * 1.05 && a <= (R.v * R.v - vs * vs) / 10 + R.v * 1.0) { hint = `急カーブ ${Math.round(vs * 3.6)}km/h`; return true; }
    }
    return false;
  })()) { }
  else if (pt > 0 && pt < 160 && (() => { const lp = Math.floor((R.dist + pt - course.lineS) / course.L) + 1; return lp >= 2 && lp <= race.laps; })()) hint = `ピットまで ${pt.toFixed(0)}m`;
  if (hint) { $('hint').innerHTML = hint; $('hint').hidden = false; } else $('hint').hidden = true;
  drawMini();
}

// ---- 結果 ----
function showResult() {
  if (mode === 'result') return;
  mode = 'result'; if (online) { onlineSendState(true); send({ sim: 0, ht: 0, n: null }); }
  const order = race.order || race.riders;
  const finished = player.state === 'done';
  const rank = finished ? order.filter(R => R.state === 'done').indexOf(player) + 1 : 0;
  const n = race.riders.length;
  const prize = finished ? CX.prize(rank, n, race.laps, !!online) : 10000;
  save.money += prize; save.races++;
  if (rank === 1) save.wins++;
  if (rank && rank <= 3) save.podium = (save.podium || 0) + 1;
  if (finished && race.laps === 3 && (!save.best || player.finishTime < save.best)) save.best = player.finishTime;
  persist();
  $('rRank').textContent = finished ? `${rank}位` : 'DNF';
  const kv = [
    ['タイム', finished ? fmtT(player.finishTime) : '—'], ['賞金', yen(prize)],
    ['周回タイム', player.lapTimes.map(fmtT).join(' / ') || '—'], ['転倒', player.crashes + '回'],
    ['メカトラ', player.troubles + '回'], ['ピット', player.pits + '回'], ['負傷', Math.round(player.injury)],
  ];
  $('rKv').innerHTML = kv.map(([k, v]) => `<div><span class="small">${k}</span><b>${esc(v)}</b></div>`).join('');
  $('rTab').innerHTML = order.map((R, i) => `<tr class="${R.isPlayer ? 'me' : ''}"><td>${R.state === 'dnf' ? 'DNF' : i + 1}</td><td>${esc(R.name)}${R.remote ? '（オンライン）' : ''}</td><td>${R.state === 'done' ? fmtT(R.finishTime) : R.state === 'dnf' ? '中断' : '走行中'}</td><td class="small">${esc(R.bike.name)}</td></tr>`).join('');
  $('hud').hidden = true; $('count').hidden = true; document.body.classList.remove('racing');
  show('result');
}
$('rHome').onclick = () => { if (online) { leaveOnlineRace(); openOnline(); mode = 'menu'; race = null; player = null; startDemo(); return; } endToHome(); };

/* ================= オンライン ================= */
// レースは必ず40人。プレイヤーが足りない分はNPCが入る。
// NPCは「担当」の1台が計算して全員に配り、担当が抜けたり止まったりしたら、別の端末が引き継ぐ。
let room = null, roomSeq = 0, roomOff = null, roomRetry = 0, oMode = 'open', oKey = '', away = false, touchAt = 0, oLaps = 3, myReady = false, goTimer = 0, goKey = '';
const FIELD = 40, O_MIN = 2, seenGo = new Set();
const COLORS = [0xe8452c, 0x2a5dcf, 0xf2b33d, 0x2f9e5a, 0x8e44ad, 0x16a3b8, 0xff7aa8, 0x444444];
const myColor = COLORS[Math.floor(Math.random() * COLORS.length)];
const num = (v, d) => (typeof v === 'number' && isFinite(v) ? v : d || 0);
const send = patch => { if (room) room.presence(patch).catch(() => { }); };
function lobbyPresence() {
  send({ ph: 'lobby', nm: ($('nick').value || 'ライダー').slice(0, 12), rd: myReady, lp: oLaps, bk: save.main, sp: save.spare, wr: myWear(), cl: myColor, lv: Math.round(avg(save.stats)), pc: COARSE ? 0 : 1, aw: away && !myReady ? 1 : 0, r: null, go: null, sim: 0, ht: 0, n: null });
}
// つなぐ先。GitHub版は Cloudflare の中継役（relay_client.js）、claude.ai 版は claude.ai の部屋
const NET = window.CXNET || { async open(key) { const r = window.claude && window.claude.use ? await window.claude.use('room') : null; if (!r) throw Object.assign(new Error('none'), { code: 'none' }); return key ? r.join('key-' + key) : r; } };
// 合言葉は、全角と半角・大文字と小文字・ひらがなとカタカナの違いを気にせず同じ部屋になる。そのまま送らず、元に戻せない形にして部屋の名前にする
const keyNorm = t => String(t).normalize('NFKC').toLowerCase().replace(/\s+/g, '').replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60));
const keyHash = async t => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('unstoppable-cx:' + keyNorm(t))))].map(x => x.toString(16).padStart(2, '0')).join('').slice(0, 40);
function closeRoom() {
  roomSeq++; clearTimeout(roomRetry); clearTimeout(goTimer); goTimer = 0; goKey = ''; myReady = false; const r = room; room = null; if (roomOff) { roomOff(); roomOff = null; } if (!r) return;
  r.presence({ ph: 'off', rd: false }).catch(() => { }); if (r.leave) r.leave().catch(() => { });
}
async function enterRoom() {
  closeRoom(); const seq = roomSeq; $('readyOn').disabled = true; $('readyOn').textContent = '準備OK'; $('plist').textContent = $('oNeed').textContent = ''; $('oKeyRow').hidden = oMode !== 'key';
  for (const x of $('oRoomSeg').querySelectorAll('button')) x.setAttribute('aria-pressed', String(x.dataset.room === oMode));
  if (oMode === 'key' && !oKey) { $('oStatus').textContent = ''; return; }
  $('oStatus').textContent = '接続しています…'; let r = null, code = '';
  try { r = await NET.open(oMode === 'key' ? await keyHash(oKey) : ''); } catch (e) { code = (e && e.code) || 'failed'; }
  if (seq !== roomSeq) { if (r && r.leave) r.leave().catch(() => { }); return; }
  if (!r) {
    $('oStatus').textContent = code === 'none' ? 'つながりませんでした。' : code === 'full' ? 'この部屋は満員です。' : 'つながりませんでした。もう一度つないでいます…';
    if (code !== 'none') roomRetry = setTimeout(() => { if (seq === roomSeq && screenNow === 'olobby') enterRoom(); }, 6000); return;
  }
  room = r; roomOff = r.onPeers(() => { if (screenNow === 'olobby') renderPeers(); if (online) onlinePeers(); }, () => { room = null; $('oStatus').textContent = 'オンラインに接続できなくなりました。'; });
  $('readyOn').disabled = false; touchAt = performance.now(); away = false; lobbyPresence(); renderPeers();
}
function openOnline() {
  show('olobby'); $('nick').value = save.name || ''; myReady = false; $('readyOn').textContent = '準備OK';
  if (room) { touchAt = performance.now(); away = false; lobbyPresence(); renderPeers(); } else enterRoom();
}
$('oBack').onclick = () => { closeRoom(); show('home'); };
for (const b of $('oRoomSeg').querySelectorAll('button')) b.onclick = () => { if (oMode === b.dataset.room && room) return; oMode = b.dataset.room; enterRoom(); };
const keyIn = () => { const t = $('oKey').value; if (keyNorm(t).length < 3 || (room && t === oKey)) return; oKey = t; $('oKey').blur(); enterRoom(); };
$('oKey').addEventListener('input', () => { $('oKeyGo').disabled = keyNorm($('oKey').value).length < 3; });
$('oKey').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) keyIn(); }); $('oKeyGo').onclick = keyIn;
// 置きっぱなしの人が全員の足を止めないように、準備OKの前に60秒さわらない人は「離席中」にして数えない。ほかのアプリに切り替えた人は部屋から外す
for (const e of ['pointerdown', 'keydown']) addEventListener(e, () => { touchAt = performance.now(); if (away) { away = false; if (screenNow === 'olobby' && room) lobbyPresence(); } }, { passive: true, capture: true });
setInterval(() => { if (screenNow === 'olobby' && room && !myReady && !away && performance.now() - touchAt > 60000) { away = true; lobbyPresence(); renderPeers(); } }, 3000);
document.addEventListener('visibilitychange', () => {
  if (screenNow !== 'olobby' || !room || online) return;
  if (document.hidden) { myReady = false; $('readyOn').textContent = '準備OK'; send({ ph: 'off', rd: false }); } else { touchAt = performance.now(); away = false; lobbyPresence(); renderPeers(); }
});
$('nick').addEventListener('input', () => { save.name = $('nick').value.slice(0, 12); persist(); if (room) lobbyPresence(); });
for (const b of $('oLapSeg').querySelectorAll('button')) b.onclick = () => { oLaps = +b.dataset.laps; for (const x of $('oLapSeg').querySelectorAll('button')) x.setAttribute('aria-pressed', String(x === b)); if (room) lobbyPresence(); };
$('readyOn').onclick = () => { audioInit(); myReady = !myReady; $('readyOn').textContent = myReady ? '準備OK ✓（取り消す）' : '準備OK'; lobbyPresence(); setTimeout(() => { if (screenNow === 'olobby') renderPeers(); }, 50); };
// NPCの担当になる順：パソコンを先に（スマホは画面を閉じると止まりやすい）。同じなら名札の順
const peerRank = (a, b) => (num(b.presence.pc) - num(a.presence.pc)) || (a.peer < b.peer ? -1 : 1);
const lobbyPeers = () => (room ? room.peers().filter(p => p.kind === 'viewer' && p.presence && p.presence.ph === 'lobby').sort(peerRank) : []), lobbyHere = () => lobbyPeers().filter(p => !p.presence.aw);
function renderPeers() {
  if (!room) return; if (window.CXNET && !room.connected()) { $('oStatus').textContent = 'つなぎ直しています…'; return; } if (tryGo()) return;
  const all = lobbyPeers(), ps = all.filter(p => !p.presence.aw), n = Math.min(FIELD, ps.length), racing = room.peers().filter(p => p.presence && (p.presence.ph === 'race' || p.presence.ph === 'count')).length;
  $('plist').innerHTML = all.map(p => `<div><span>${esc(p.presence.nm || 'ライダー')}${p.sameTab ? '（あなた）' : ''}<span class="small">　総合${esc(p.presence.lv || '?')}</span></span><b style="color:${p.presence.rd ? 'var(--ok)' : 'var(--dim)'}">${p.presence.rd ? '準備OK' : p.presence.aw ? '離席中' : '待機中'}</b></div>`).join('') || '<div class="small">まだ誰もいません</div>';
  $('oStatus').textContent = `プレイヤー${n}人${n < FIELD ? ` ＋ NPC${FIELD - n}人` : ''}（合計${FIELD}人）` + (racing ? `　ほかに${racing}人がレース中` : '');
  $('oNeed').textContent = ps.length < O_MIN ? `あと${O_MIN - ps.length}人必要` : ps.every(p => p.presence.rd) ? 'まもなくスタート' : '全員が準備OKで5秒後にスタート';
}
// スタートの合図。並び順が先頭の人が「この顔ぶれで始める」と出し、全員がそれに従う
function tryGo() {
  if (online || !room || screenNow !== 'olobby') return false;
  const me = room.peers().find(p => p.sameTab); if (!me) return false;
  for (const p of room.peers()) {
    const g = p.presence && p.presence.go; if (!g || p.sameTab || typeof g.r !== 'string' || !Array.isArray(g.ps) || seenGo.has(g.r) || !g.ps.includes(me.peer)) continue;
    seenGo.add(g.r); if (myReady) { startOnlineRace(g, false); return true; }
  }
  const ps = lobbyHere(), ok = myReady && ps.length >= O_MIN && ps[0].sameTab && ps.every(p => p.presence.rd), key = ok ? ps.map(p => p.peer).join() : '';
  if (key !== goKey) { clearTimeout(goTimer); goTimer = 0; goKey = key; }
  if (ok && !goTimer) goTimer = setTimeout(() => {
    goTimer = 0; goKey = ''; const q = lobbyHere(); if (online || screenNow !== 'olobby' || !myReady || q.map(p => p.peer).join() !== key || !q.every(p => p.presence.rd)) { if (screenNow === 'olobby') renderPeers(); return; }
    const g = { r: Math.random().toString(36).slice(2, 10), ps: q.slice(0, FIELD).map(p => p.peer), lp: q.some(p => num(p.presence.lp, 3) === 1) ? 1 : 3, sd: Math.floor(Math.random() * 2147483647) };
    seenGo.add(g.r); startOnlineRace(g, true);
  }, 700);
  return false;
}
function startOnlineRace(g, lead) {
  const by = new Map(room.peers().map(p => [p.peer, p])), me = room.peers().find(p => p.sameTab).peer, now = performance.now(), rng = CX.rng(num(g.sd, 1)), ids = [...new Set(g.ps.map(String))].slice(0, FIELD);
  newRace(g.lp === 1 ? 1 : 3, true);
  online = { r: g.r, ps: ids, me, parts: ids.map(peer => ({ peer })), npc: [], mine: ids[0] === me, term: 1, best: null, seen: false, quiet: 0, k: 0, lastK: '', sendAt: 0, last: now, goAt: now + 5000, lead };
  const rs = CX.shuffle(ids.map(id => {
    if (id === me) { player.id = id; player.name = $('nick').value.slice(0, 12) || 'あなた'; return player; }
    const pr = (by.get(id) || {}).presence || {};
    const R = CX.makeRider({ id, name: String(pr.nm || 'ライダー').slice(0, 12), remote: true, stats: { sta: 50, spr: 50, core: 50, str: 50, tech: 50 }, bikes: [CX.bikeById(pr.bk).id, CX.bikeById(pr.sp).id], color: num(pr.cl) || 0x2a5dcf });
    R.net = { at: now }; R.wear = clamp(Math.floor(num(pr.wr)), 0, WN); return R;
  }), rng);
  // プレイヤーが前、NPCが後ろ
  const npc = CX.makeField(race, FIELD - rs.length, 0, rng).sort((a, b) => avg(b.st) - avg(a.st));
  npc.forEach((R, i) => { R.id = 'npc' + i; R.puppet = !online.mine; R.look = (num(g.sd, 1) + i * 7919) % 100000; }); online.npc = npc;
  const all = rs.concat(npc); all.forEach((R, i) => { R.no = i + 1; }); CX.grid(race, all, rs.length); all.forEach(R => race.add(R));
  send({ ph: 'count', rd: false, r: g.r, go: lead ? g : null, sim: 1, ht: 0, n: null, k: 0, s: 'ride', f: 0 });
  myReady = false; beginCountdown();
}
// 実際の時間で進める。画面を閉じていた間などの止まっていた分は、レースの時計だけ進める（順位が端末ごとにずれないように）
const onlineDt = () => { const now = performance.now(), d = Math.max(0, (now - online.last) / 1000), u = Math.min(0.25, d); online.last = now; race.t += d - u; if (acc > 1) { race.t += acc - 1; acc = 1; } return u; };
function onlineSendState(force) {
  if (!room || !online) return; const O = online, now = performance.now(); if (!force && now - O.sendAt < 120) return; O.sendAt = now;
  const R = player, q = { ph: 'race', r: O.r, sim: 1, k: ++O.k, d: Math.round(R.dist * 100) / 100, u: Math.round(R.u * 100) / 100, v: Math.round(R.v * 100) / 100, s: R.state, e: R.effort === 'sprint' && !R.exh ? 1 : 0, f: R.state === 'done' ? Math.round(R.finishTime * 100) / 100 : 0, b: R.bikeIdx, pt: (R.inPit ? 1 : 0) + (R.pitFree ? 2 : 0) + (R.pitDone ? 4 : 0), ht: O.mine ? O.term : 0, n: O.mine ? CX.packNpc(O.npc) : null };
  if (O.lead && race.t > 10) { q.go = null; O.lead = false; } send(q);
}
// いまのNPCの担当。引き継ぐたびに番号が1つ増え、番号が大きい人が正しい
function npcBoss(by) {
  const O = online; let best = O.mine ? O.me : null, bt = O.mine ? O.term : 0;
  for (const id of O.ps) { if (id === O.me) continue; const q = (by.get(id) || {}).presence; if (!q || q.r !== O.r || q.ph !== 'race' || !q.sim) continue; const t = num(q.ht); if (t > bt || (t === bt && t > 0 && O.ps.indexOf(id) < O.ps.indexOf(best))) { best = id; bt = t; } }
  return [best, bt];
}
function onlinePeers() {
  if (!race || !online || !room) return;
  const O = online, now = performance.now(), by = new Map(room.peers().map(p => [p.peer, p]));
  for (const R of race.riders) {
    if (!R.remote) continue; const p = by.get(R.id), pr = p && p.presence, here = !!pr && pr.r === O.r; if (pr) R.bye = pr.ph === 'off';
    if (!here) { if (!R.gone) R.gone = now; continue; } R.gone = 0; if (pr.ph !== 'race' || pr.k === R.net.k) continue;
    const s = String(pr.s || 'ride'); R.net = { k: pr.k, d: clamp(num(pr.d), 0, 1e5), u: clamp(num(pr.u), -3, 6), v: clamp(num(pr.v), 0, 22), at: now }; R.effort = pr.e ? 'sprint' : 'normal';
    const bi = pr.b === 1 ? 1 : 0; if (bi !== R.bikeIdx) CX.setBike(R, bi); const pt = num(pr.pt); R.inPit = !!(pt & 1); R.pitFree = !!(pt & 2); R.pitDone = !!(pt & 4);
    if (s === 'done') { if (R.state !== 'done') { R.state = 'done'; R.finishTime = num(pr.f) || race.t; } }
    else if (s === 'dnf') { if (R.state !== 'dnf') { R.state = 'dnf'; R.dnfAt = race.t; } }
    else if (R.state !== 'done' && ['ride', 'carry', 'push', 'crashed', 'air', 'dismount', 'mount'].includes(s)) { if (s === 'air' && R.state !== 'air') R.airT = 0.45; R.state = s; }
  }
  const [boss, term] = npcBoss(by); if (boss !== O.best) { O.best = boss; O.lastK = ''; if (boss && boss !== O.me) O.quiet = 0; } if (term > O.term) O.term = term;
  if (!boss || boss === O.me) return;
  if (O.mine) { O.mine = false; O.quiet = 0; for (const R of O.npc) { R.puppet = true; R.net = { d: R.dist, u: R.u, v: R.v, at: now }; } }   // もっと新しい担当がいるので譲る
  const q = by.get(boss).presence; if (q.k === O.lastK) return; const st = CX.unpackNpc(q.n, O.npc.length); if (!st) return; O.lastK = q.k; O.quiet = 0; O.seen = true;
  st.forEach((x, i) => {
    const R = O.npc[i]; if (R.state === 'done') return;
    if (x.s === 'done') { R.state = 'done'; R.finishTime = x.ft; return; } if (x.s === 'dnf') { if (R.state !== 'dnf') { R.state = 'dnf'; R.dnfAt = race.t; R.v = 0; } return; }
    if (x.s === 'air' && R.state !== 'air') R.airT = 0.45;
    R.net = { d: x.d, u: x.u, v: x.v, at: now }; R.state = x.s; R.effort = x.ef; R.inPit = x.inPit; if (x.pitDone && !R.pitDone) R.dmg = 0; R.pitFree = x.pitFree; R.pitDone = x.pitDone; R.exh = x.exh; R.sta = x.sta * R.d.smax; R.dmg = x.dmg; R.tr = { flat: x.flat ? R.tr.flat || 0.3 : 0, chain: x.chain, shift: x.shift };
  });
}
// 担当がいなくなったら引き継ぐ（1コマに1回）
function npcWatch(dt) {
  const O = online; if (O.mine || !room) return; O.quiet += dt;
  const by = new Map(room.peers().map(p => [p.peer, p])), now = Date.now(), alive = O.ps.filter(id => { if (id === O.me) return true; const p = by.get(id), q = p && p.presence; return id !== O.best && !!q && q.r === O.r && q.ph === 'race' && !!q.sim && now - num(p.updatedAt) < 3000; });
  const wait = (!O.seen ? 8 : O.best ? 3 : 0.4) + 1.5 * alive.indexOf(O.me); if (O.quiet < wait) return;
  O.mine = true; O.term++; O.best = O.me; O.quiet = 0; for (const R of O.npc) CX.adoptNpc(R, course); onlineSendState(true);
}
// ほかの端末から届いた位置へ、なめらかに寄せる
function onlineRemoteStep(dt) {
  const now = performance.now();
  for (const R of race.riders) {
    if (!(R.remote || R.puppet) || !R.net || R.state === 'done' || R.state === 'dnf') continue; const N = R.net;
    if (R.remote && race.t > 4 && (now - N.at > 15000 || (R.gone && now - R.gone > (R.bye ? 3000 : 10000)))) { R.state = 'dnf'; R.dnfAt = race.t; R.v = 0; continue; }
    if (N.d === undefined) continue;
    // 便りが途切れた間：NPCは引き継がれるまで（5秒）そのまま進める。プレイヤーは1.2秒で止め、ぶつからない扱いにする
    const age = (now - N.at) / 1000, keep = R.puppet ? 5 : 1.2, to = N.d + N.v * Math.min(keep, age), stale = age > keep; R.ghost = stale || !!R.gone; if (Math.abs(to - R.dist) > 25) { R.dist = to; R.lastCell = -1; }
    R.v += ((stale ? 0 : N.v) - R.v) * Math.min(1, 8 * dt); R.dist += Math.max(-1.5 * dt, R.v * dt + (to - R.dist) * Math.min(1, 4 * dt));
    const du = (N.u - R.u) * Math.min(1, 7 * dt); R.u += du; R.vu += (clamp(du / dt, -1.5, 1.5) - R.vu) * Math.min(1, 8 * dt); if (R.state === 'air') R.airT = Math.max(0, R.airT - dt);
    R.pos = ((R.dist % course.L) + course.L) % course.L;
  }
}
const onlineAllIn = () => online.parts.every(p => { const R = race.riders.find(x => x.id === p.peer); return !R || R.isPlayer || R.state === 'done' || R.state === 'dnf'; });
function leaveOnlineRace() { online = null; send({ ph: 'off', rd: false, r: null, go: null, sim: 0, ht: 0, n: null }); }

/* ================= ウェアとガチャ ================= */
// 見た目だけで、能力は変わらない。持っているウェアが出たら半額が戻る
const GACHA = 5000, GBACK = 2500, WEARS = window.CXWears || [], WN = WEARS.length;
const wearName = i => (i > 0 ? WEARS[i - 1].name : 'はじめのウェア'), wearTeam = i => (i > 0 ? `${WEARS[i - 1].team} ${WEARS[i - 1].era}` : 'YORIMICHI CX');
const myWear = () => (save.wear > 0 && save.wears.includes(save.wear) ? save.wear : 0), myLook = (bike, no) => CXRider.playerLook(bike, no, myWear());
const wearPic = i => `background-position:${(i % 6) * 20}% ${Math.floor(i / 6) * 25}%`;
function renderWear() {
  $('wMoney').textContent = yen(save.money); $('wCount').textContent = `${save.wears.length} / ${WN}`;
  const b = $('wPull'); b.disabled = save.money < GACHA; b.textContent = save.money < GACHA ? `あと${yen(GACHA - save.money)}でまわせます` : `ガチャをまわす（${yen(GACHA)}）`;
  $('wList').innerHTML = [0, ...WEARS.map(w => w.id)].map(i => { const own = i === 0 || save.wears.includes(i), on = myWear() === i;
    return `<button class="wt${own ? '' : ' no'}${on ? ' on' : ''}" ${own ? `data-w="${i}"` : 'disabled'} aria-label="${own ? esc(wearName(i)) : 'まだ持っていないウェア'}"><i style="${wearPic(i)}"></i><b>${own ? esc(wearName(i)) : '？？？'}</b>${on ? '<em>着用中</em>' : ''}</button>`; }).join('');
  for (const t of $('wList').querySelectorAll('[data-w]')) t.onclick = () => openGacha(+t.dataset.w, 'look');
}
const GA = { id: 0, kind: '', t: 0, open: false, yaw: 0, vy: 0, drag: false, tick: 0 };
function pullGacha() {
  if (save.money < GACHA) return; audioInit();
  const id = WEARS[Math.floor(Math.random() * WN)].id, had = save.wears.includes(id);
  save.money -= GACHA; if (had) save.money += GBACK; else save.wears.push(id); persist();   // 演出の前に保存する
  openGacha(id, had ? 'dup' : 'new');
}
function openGacha(id, kind) {
  show('gacha'); viewOn = true; Object.assign(GA, { id, kind, t: 0, open: false, vy: 0, yaw: 0.35, tick: 0, drag: false }); const look = kind === 'look', w = id > 0 ? WEARS[id - 1] : null;
  const c = $('gaCap'); c.hidden = look; c.className = ''; c.style.setProperty('--c1', '#' + (w ? w.kit[0] : 0xe8452c).toString(16).padStart(6, '0')); if (!look) { void c.offsetWidth; c.className = 'in'; }
  $('gaTag').textContent = kind === 'new' ? 'NEW' : kind === 'dup' ? `かぶり　${yen(GBACK)}戻りました` : ''; $('gaTag').className = kind; $('gaTag').hidden = look; $('gaName').textContent = wearName(id); $('gaTeam').textContent = wearTeam(id);
  $('gaPic').style.cssText = wearPic(id); $('gaPic').hidden = !!CR; $('gacha').classList.toggle('flat', !CR); gaButtons(); $('gacha').classList.toggle('shut', !look);
  if (CR) { if (!studio) makeStudio(); if (!CR.units.has('_view')) CR.add('_view', myLook(save.main, 1)); CR.setLook(CR.units.get('_view'), CXRider.playerLook(save.main, -1, id)); }
  if (look) gaOpen();
}
function gaButtons() {
  const on = myWear() === GA.id, b = $('gaWear'); b.textContent = on ? '着用中 ✓' : 'これを着る'; b.disabled = on; $('gaMoney').textContent = yen(save.money);
  const a = $('gaAgain'); a.hidden = GA.kind === 'look'; a.disabled = save.money < GACHA; a.textContent = `もう1回（${yen(GACHA)}）`;
}
function gaOpen() {
  if (GA.open) return; GA.open = true; GA.t = 0; const look = GA.kind === 'look'; $('gacha').classList.remove('shut'); if (look) return;
  $('gaCap').className = 'pop'; setTimeout(() => { if (GA.open) $('gaCap').hidden = true; }, 700); if (matchMedia('(prefers-reduced-motion:reduce)').matches) GA.yaw = 0.3; else { GA.vy = 9; GA.yaw = 0.25 - 9 / 2.4; }   // くるっと回って正面で止まる
  if (GA.kind === 'new') { SND.good(); setTimeout(SND.good, 130); setTimeout(() => tone(1320, 0.4, 'triangle', 0.12, 1760), 270); } else SND.mech();
}
$('gaPad').addEventListener('pointerdown', e => { if (!GA.open) { gaOpen(); return; } GA.drag = true; GA.x = e.clientX; GA.vy = 0; $('gaPad').setPointerCapture(e.pointerId); });
$('gaPad').addEventListener('pointermove', e => { if (!GA.drag) return; GA.yaw += (e.clientX - GA.x) * 0.010; GA.x = e.clientX; });
for (const k of ['pointerup', 'pointercancel']) $('gaPad').addEventListener(k, () => { GA.drag = false; });
$('gaWear').onclick = () => { if (GA.id && !save.wears.includes(GA.id)) return; save.wear = GA.id; persist(); SND.good(); gaButtons(); };
$('gaAgain').onclick = pullGacha; $('gaBack').onclick = () => { GA.open = true; $('gaCap').hidden = true; show('wear'); }; $('wPull').onclick = pullGacha; $('bWear').onclick = () => show('wear');
function gachaFrame(dt) {
  GA.t += dt; if (!GA.open) { const k = Math.floor(GA.t / 0.28); if (k > GA.tick && GA.t > 0.5 && GA.t < 1.5) { GA.tick = k; SND.tick(); } if (GA.t > 1.65) gaOpen(); }
  const u = CR && CR.units.get('_view'); if (!u) return; $('gaPic').hidden = true; $('gacha').classList.remove('flat');
  GA.vy *= Math.exp(-2.4 * dt); GA.yaw += GA.vy * dt; if (GA.open && !GA.drag && GA.t > (GA.kind === 'look' ? 0.6 : 2.6)) GA.yaw += dt * 0.35;
  CR.attach(studio); for (const [, x] of CR.units) x.show = false; u.show = true; u.dist = 0; u.fp = 0; u.free = true; u.mud = 0; u.speed = 0; studio.floor.visible = true;
  const up = GA.kind === 'new' && GA.open ? clamp(GA.t / 0.35, 0, 1) * clamp((2.5 - GA.t) / 0.6, 0, 1) : 0; Object.assign(u.a, { push: 1, free: 1, show: 1, cheer: up, carry: 0, stand: 0, stop: 0, crash: 0, hop: 0, steer: 0, look: 0, stride: 0, climb: 0, gr: 0, pitch: 0, fpP: null, fpL: null, fpS: null, fpC: null }); u.a.breath += dt * 1.6; u.lean = 0;
  CXRider.place(u, 0, 0, 0, 0, 0); CR.pose(u, true); CR.flush([99, 99, 99]);
  // 上は名前、下はボタンの分をあけて、全身が入る距離にする
  const w = innerWidth, h = innerHeight, tall = h > w, f = tall ? 0.70 : 0.76, vh = Math.max(2.16 / f, 1.25 * h / w), d = vh / 2 / Math.tan(15 * Math.PI / 180), ty = tall ? 1.02 - vh * 0.02 : 1.0; sCam.aspect = w / h; sCam.fov = 30;
  sCam.position.set(Math.cos(GA.yaw) * d, ty + d * 0.08, Math.sin(GA.yaw) * d); sCam.lookAt(0, ty, 0); sCam.updateProjectionMatrix(); renderer.render(studio, sCam);
}

/* ================= ライダーを見る ================= */
let studio = null, sCam = null, sSun = null; const VW = { yaw: 0.7, pitch: 0.16, dist: 4.4, pose: 'ride', t: 0, drag: null, spin: true };
function makeStudio() {
  studio = new THREE.Scene(); studio.background = new THREE.Color(0xb9c2c4); studio.add(new THREE.HemisphereLight(0xf2f6fa, 0x5a4a38, 0.95));
  sSun = new THREE.DirectionalLight(0xfff1dc, 0.75); sSun.position.set(-4, 9, 5); sSun.castShadow = true; sSun.shadow.mapSize.set(2048, 2048); Object.assign(sSun.shadow.camera, { left: -2.4, right: 2.4, top: 2.4, bottom: -2.4, near: 1, far: 20 }); sSun.shadow.bias = -0.0006; sSun.shadow.normalBias = 0.01; studio.add(sSun);
  const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d'), gr = x.createRadialGradient(256, 256, 30, 256, 256, 256); gr.addColorStop(0, '#a08259'); gr.addColorStop(0.35, '#a88e6a'); gr.addColorStop(1, '#b9c2c4'); x.fillStyle = gr; x.fillRect(0, 0, 512, 512);
  const fl = new THREE.Mesh(new THREE.CircleGeometry(9, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c) })); studio.add(fl); studio.floor = fl; const sd = new THREE.Mesh(fl.geometry, new THREE.ShadowMaterial({ opacity: 0.38 })); sd.position.y = 0.002; sd.receiveShadow = true; fl.add(sd); sCam = new THREE.PerspectiveCamera(30, 1, 0.05, 60);
}
const VPOSE = { ride: { v: 8.2, state: 'ride', effort: 'normal' }, sprint: { v: 13.5, state: 'ride', effort: 'sprint' }, carry: { v: 3.6, state: 'carry', effort: 'normal' }, stop: { v: 0, state: 'ride', effort: 'normal' } };
function openViewer() {
  show('viewer'); viewOn = true; $('vWait').hidden = !!CR; if (!CR) return; if (!studio) makeStudio();
  if (!CR.units.has('_view')) CR.add('_view', myLook(save.main, 1)); const u = CR.units.get('_view'); CR.setLook(u, myLook(save.main, 1)); u.free = false; Object.assign(u.a, { push: 0, free: 0, show: 0, cheer: 0 }); u.mud = $('vMud').checked ? 0.75 : 0;
}
function closeViewer() { viewOn = false; if (CR) CR.attach(scene); show('home'); }
$('vBack').onclick = closeViewer; $('vMud').onchange = () => { const u = CR && CR.units.get('_view'); if (u) u.mud = $('vMud').checked ? 0.75 : 0; };
for (const b of $('vPose').querySelectorAll('button')) b.onclick = () => { VW.pose = b.dataset.p; for (const x of $('vPose').querySelectorAll('button')) x.setAttribute('aria-pressed', String(x === b)); };
{ const el = $('vPad'), ps = new Map(); let pd = 0;
  el.addEventListener('pointerdown', e => { ps.set(e.pointerId, [e.clientX, e.clientY]); el.setPointerCapture(e.pointerId); VW.spin = false; pd = 0; });
  el.addEventListener('pointermove', e => { const p = ps.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; ps.set(e.pointerId, [e.clientX, e.clientY]); if (ps.size === 1) { VW.yaw -= dx * 0.008; VW.pitch = clamp(VW.pitch + dy * 0.006, -0.05, 1.3); } else { const a = [...ps.values()], d = Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]); if (pd) VW.dist = clamp(VW.dist * pd / d, 1.2, 8); pd = d; } });
  const up = e => { ps.delete(e.pointerId); pd = 0; }; el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  el.addEventListener('wheel', e => { e.preventDefault(); VW.dist = clamp(VW.dist * Math.exp(e.deltaY * 0.001), 1.2, 8); }, { passive: false }); }
function viewerFrame(dt) {
  const u = CR && CR.units.get('_view'); if (!u) return; if (VW.spin) VW.yaw += dt * 0.35;
  CR.attach(studio); for (const [, x] of CR.units) x.show = false; u.show = true; u.dist = 0; u.fp = 0; studio.floor.visible = true;
  CXRider.animate(u, Object.assign({ k: 0, vu: 0 }, VPOSE[VW.pose]), dt); CXRider.place(u, 0, 0, 0, 0, 0); CR.pose(u, true); CR.flush([99, 99, 99]);
  const w = innerWidth, h = innerHeight, d = VW.dist * Math.max(1, 0.84 * h / w), ty = 0.86; sCam.aspect = w / h; sCam.position.set(Math.cos(VW.yaw) * Math.cos(VW.pitch) * d, Math.max(0.08, ty + Math.sin(VW.pitch) * d), Math.sin(VW.yaw) * Math.cos(VW.pitch) * d); sCam.lookAt(0, ty - 0.02, 0); sCam.updateProjectionMatrix(); renderer.render(studio, sCam);
}
// メカの写真を1フレームに1枚ずつ作る
let thRT = null;
function makeThumb(id) {
  if (!studio) makeStudio(); const w = 1040, h = 640; if (!thRT) thRT = new THREE.WebGLRenderTarget(w, h);
  if (!CR.units.has('_thumb')) CR.add('_thumb', CXRider.playerLook(id, 1)); const u = CR.units.get('_thumb'); CR.setLook(u, CXRider.playerLook(id, 1)); u.fp = 2; u.mud = 0; Object.assign(u.a, { ang: 0.35, stand: 0, carry: 0, stop: 0, crash: 0, steer: 0, wheel: 0.2 });
  const keep = new Map(); for (const [k, x] of CR.units) { keep.set(k, x.show); x.show = false; } u.show = true; u.dist = 0; CR.attach(studio); CXRider.place(u, 0, 0, 0, 0, 0); CR.pose(u, true); CR.flush([99, 99, 99]);
  const bg = studio.background, cl = new THREE.Color(); studio.background = null; studio.floor.visible = false; renderer.getClearColor(cl); const ca = renderer.getClearAlpha(); renderer.setClearColor(0x000000, 0);
  const cam = new THREE.PerspectiveCamera(11.6, w / h, 0.1, 30); cam.position.set(1.15, 0.95, 6.1); cam.lookAt(0, 0.485, 0); cam.updateProjectionMatrix(); renderer.setRenderTarget(thRT); renderer.clear(); renderer.render(studio, cam);
  const px = new Uint8Array(w * h * 4); renderer.readRenderTargetPixels(thRT, 0, 0, w, h, px); renderer.setRenderTarget(null); renderer.setClearColor(cl, ca); studio.background = bg; studio.floor.visible = true;
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'), im = x.createImageData(w, h); for (let y = 0; y < h; y++) im.data.set(px.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4); x.putImageData(im, 0, 0);
  const o = document.createElement('canvas'); o.width = w / 2; o.height = h / 2; const ox = o.getContext('2d'); ox.imageSmoothingQuality = 'high'; ox.drawImage(c, 0, 0, w / 2, h / 2); BT[id] = o.toDataURL('image/png');
  for (const el of document.querySelectorAll(`img[data-bike="${id}"]`)) { el.src = BT[id]; el.hidden = false; }
  for (const [k, x2] of CR.units) x2.show = keep.get(k); CR.attach(scene); if (!thumbQ.length) { CR.remove('_thumb'); thRT.dispose(); thRT = null; }
}

/* ================= ループ ================= */
let last = performance.now(), wasStill = null, prep = 0, restT = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  // スマホのメニュー画面では3Dを描かない（静止画を出す）。ボタンやスクロールが重くならないように
  const still = COARSE && renderer && !race && !mgActive && !viewOn; if (still !== wasStill) { wasStill = still; document.body.classList.toggle('still', !!still); gWarm = now + 2000; }
  if (still) { gLast = 0; if (CR && thumbQ.length && now - restT > 250 && (screenNow === 'shop' || screenNow === 'garage')) { makeThumb(thumbQ.shift()); restT = performance.now(); } requestAnimationFrame(frame); return; }
  if (prep > 0) { prep--; $('count').hidden = false; $('count').innerHTML = '<span style="font-size:min(9vw,44px)">コースを準備しています…</span>'; if (!prep) gWarm = performance.now() + 2500; requestAnimationFrame(frame); return; }
  if (!paused) govern();
  if (mgActive && mgActive.gym) { gymFrame(dt); requestAnimationFrame(frame); return; }
  if (mgActive) mgUpdate(dt);
  if (viewOn && !race && screenNow === 'gacha') { gachaFrame(dt); requestAnimationFrame(frame); return; }
  if (viewOn && CR && !race) { viewerFrame(dt); requestAnimationFrame(frame); return; }
  if (CR && thumbQ.length && !race) { makeThumb(thumbQ.shift()); gWarm = performance.now() + 2000; }
  const calm = COARSE && race && ((paused && !online) || screenNow === 'result'), rest = calm && now - restT < 1000; if (calm) { gLast = 0; if (!rest) restT = now; }   // 一時停止中と結果画面は1秒に1回だけ描く
  if (race && (mode === 'count' || mode === 'race' || mode === 'post')) {
    raceTick(dt);
    if (player) { if (rest) { audioUpdate(player, dt); requestAnimationFrame(frame); return; } playerCam(dt); updateMeshes(race, dt, camPos); hud(dt); audioUpdate(player, dt); }
  } else { menuCam(dt); audioUpdate(null, dt); }
  if (VEN && !mgActive) { const rr = race || demo; VEN.update(dt, camera, rr ? rr.riders.filter(R => R.state !== 'dnf').map(R => W3(R.dist, R.u)) : null); }
  if (renderer && !mgActive) renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
if (qual) setQual(qual);
startDemo();
renderHome();
show('home');
requestAnimationFrame(frame);
}
