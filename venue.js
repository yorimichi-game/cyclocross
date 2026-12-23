/* venue.js — 会場の3Dモデル：観客・木・スポンサー幕・柵・のぼり・ゲート・テント（three.js r128 / WebGL2）
   観客のデータは venue_data.js（人体の土台は MakeHuman の CC0 アセット、服と小物は自作） */
(function (G) {
'use strict';
const T3 = G.THREE, clamp = (x, a, b) => x < a ? a : x > b ? b : x, TAU = Math.PI * 2;
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const pick = (r, a) => a[Math.floor(r() * a.length)];

/* ---------- 形をためる箱 ---------- */
class Geo {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; }
  v(x, y, z, nx, ny, nz, u, v, c) { this.p.push(x, y, z); this.n.push(nx, ny, nz); this.u.push(u || 0, v || 0); const k = c === undefined ? 1 : c; Array.isArray(k) ? this.c.push(k[0], k[1], k[2]) : this.c.push(k, k, k); return this.p.length / 3 - 1; }
  tri(a, b, c) { this.i.push(a, b, c); }
  quad(a, b, c, d) { this.i.push(a, b, c, a, c, d); }
  // 箱。m: 位置と向きの行列（なければそのまま）
  box(cx, cy, cz, sx, sy, sz, col, m) {
    const F = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]], a = new T3.Vector3(), b = new T3.Vector3();
    for (const f of F) { const u = [f[1], f[2], f[0]], w = [f[1] * u[2] - f[2] * u[1], f[2] * u[0] - f[0] * u[2], f[0] * u[1] - f[1] * u[0]], id = [];
      for (const [p, q] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { a.set(cx + (f[0] + u[0] * p + w[0] * q) * sx / 2, cy + (f[1] + u[1] * p + w[1] * q) * sy / 2, cz + (f[2] + u[2] * p + w[2] * q) * sz / 2); b.set(f[0], f[1], f[2]); if (m) { a.applyMatrix4(m); b.transformDirection(m); } id.push(this.v(a.x, a.y, a.z, b.x, b.y, b.z, 0, 0, col)); }
      this.quad(id[0], id[1], id[2], id[3]); }
  }
  // 2点を結ぶ丸い棒
  rod(a, b, r0, r1, k, col, uv) {
    const d = new T3.Vector3().subVectors(b, a), L = d.length(); d.normalize(); const e = Math.abs(d.y) > 0.9 ? new T3.Vector3(1, 0, 0) : new T3.Vector3(0, 1, 0), x = new T3.Vector3().crossVectors(d, e).normalize(), y = new T3.Vector3().crossVectors(d, x), o = this.p.length / 3;
    for (let j = 0; j < 2; j++) for (let i = 0; i <= k; i++) { const t = i / k * TAU, cs = Math.cos(t), sn = Math.sin(t), r = j ? r1 : r0, c = j ? b : a, nx = x.x * cs + y.x * sn, ny = x.y * cs + y.y * sn, nz = x.z * cs + y.z * sn; this.v(c.x + nx * r, c.y + ny * r, c.z + nz * r, nx, ny, nz, uv ? uv[0] + uv[2] * i / k : 0, uv ? uv[1] + uv[3] * j * Math.min(1, L / 3) : 0, col); }
    for (let i = 0; i < k; i++) this.quad(o + i, o + k + 1 + i, o + k + 2 + i, o + i + 1);
  }
  build(Cls) { const g = new (Cls || T3.BufferGeometry)(); g.setAttribute('position', new T3.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new T3.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new T3.Float32BufferAttribute(this.u, 2)); g.setAttribute('color', new T3.Float32BufferAttribute(this.c, 3)); g.setIndex(this.i); return g; }
}
const hex = h => [(h >> 16 & 255) / 255, (h >> 8 & 255) / 255, (h & 255) / 255];

/* ---------- 幕の絵 ---------- */
const FD = '"Dela Gothic One","Hiragino Sans","Noto Sans JP",sans-serif', FB = '"M PLUS 1p","Hiragino Sans","Noto Sans JP",sans-serif';
function mark(x, k, cx, cy, r, fg, ac) {   // 印（すべて自作のかんたんな図形）
  x.save(); x.translate(cx, cy); x.lineWidth = r * 0.14; x.lineCap = x.lineJoin = 'round'; x.strokeStyle = ac; x.fillStyle = ac; const disc = (a, b, q, c) => { x.fillStyle = c; x.beginPath(); x.arc(a, b, q, 0, TAU); x.fill(); };
  if (k === 'cookie') { disc(0, 0, r, ac); for (const [a, b] of [[-.4, -.3], [.35, -.42], [.1, .12], [-.35, .45], [.5, .35]]) disc(a * r, b * r, r * .15, '#fff3d6'); disc(r * .85, -r * .55, r * .36, '#f2b33d'); }
  else if (k === 'tread') { for (let i = -2; i <= 2; i++) { x.beginPath(); x.moveTo(-r * .8, i * r * .4 + r * .28); x.lineTo(0, i * r * .4 - r * .1); x.lineTo(r * .8, i * r * .4 + r * .28); x.stroke(); } }
  else if (k === 'leaf') { x.beginPath(); x.moveTo(0, -r); x.quadraticCurveTo(r * 1.1, -r * .1, 0, r * .75); x.quadraticCurveTo(-r * 1.1, -r * .1, 0, -r); x.fill(); x.strokeStyle = fg; x.beginPath(); x.moveTo(0, -r * .5); x.lineTo(0, r); x.stroke(); }
  else if (k === 'steam') { x.strokeStyle = fg; x.beginPath(); x.ellipse(0, r * .45, r * .9, r * .42, 0, -.2, Math.PI + .2); x.stroke(); x.strokeStyle = ac; for (const a of [-.45, 0, .45]) { x.beginPath(); x.moveTo(a * r, r * .35); x.bezierCurveTo((a + .3) * r, 0, (a - .3) * r, -r * .3, a * r, -r * .8); x.stroke(); } }
  else if (k === 'patch') { x.rotate(-.5); x.fillStyle = ac; x.beginPath(); x.ellipse(0, 0, r, r * .62, 0, 0, TAU); x.fill(); x.strokeStyle = '#fff'; x.setLineDash([r * .2, r * .2]); x.beginPath(); x.ellipse(0, 0, r * .72, r * .38, 0, 0, TAU); x.stroke(); }
  else if (k === 'cup') { x.strokeStyle = ac; x.beginPath(); x.moveTo(-r * .7, -r * .1); x.lineTo(-r * .5, r * .7); x.lineTo(r * .4, r * .7); x.lineTo(r * .6, -r * .1); x.closePath(); x.fill(); x.beginPath(); x.arc(r * .62, r * .25, r * .26, -1.4, 1.5); x.stroke(); for (const a of [-.35, .2]) { x.beginPath(); x.moveTo(a * r, -r * .35); x.quadraticCurveTo((a + .25) * r, -r * .6, a * r, -r * .95); x.stroke(); } }
  else if (k === 'bubble') { for (const [a, b, q] of [[-.3, .2, .62], [.5, -.25, .42], [.45, .6, .28], [-.45, -.65, .26]]) { disc(a * r, b * r, q * r, ac); x.strokeStyle = fg; x.lineWidth = r * .07; x.beginPath(); x.arc(a * r, b * r, q * r * .7, -2.6, -1.7); x.stroke(); } }
  else if (k === 'bowl') { x.fillStyle = fg; x.beginPath(); x.arc(0, r * .05, r * .9, 0, Math.PI); x.closePath(); x.fill(); x.strokeStyle = ac; for (let i = -2; i <= 2; i++) { x.beginPath(); x.moveTo(i * r * .3, -r * .02); x.bezierCurveTo((i + .5) * r * .3, -r * .3, (i - .5) * r * .3, -r * .5, i * r * .3, -r * .85); x.stroke(); } }
  else if (k === 'snow') { for (let i = 0; i < 6; i++) { x.rotate(Math.PI / 3); x.beginPath(); x.moveTo(0, 0); x.lineTo(0, -r); x.moveTo(-r * .28, -r * .85); x.lineTo(0, -r * .58); x.lineTo(r * .28, -r * .85); x.stroke(); } }
  else if (k === 'hill') { x.beginPath(); x.moveTo(-r, r * .7); x.lineTo(r * .55, -r * .75); x.lineTo(r, r * .7); x.closePath(); x.fill(); x.fillStyle = fg; x.fillRect(r * .2, -r * .98, r * .42, r * .4); x.beginPath(); x.moveTo(r * .08, -r * .92); x.lineTo(r * .41, -r * 1.25); x.lineTo(r * .74, -r * .92); x.fill(); }
  else if (k === 'sun') { disc(0, 0, r * .5, ac); for (let i = 0; i < 8; i++) { x.rotate(Math.PI / 4); x.beginPath(); x.moveTo(0, -r * .72); x.lineTo(0, -r); x.stroke(); } }
  else if (k === 'wheel') { x.beginPath(); x.arc(0, 0, r * .9, 0, TAU); x.stroke(); x.lineWidth = r * .07; for (let i = 0; i < 8; i++) { x.rotate(Math.PI / 4); x.beginPath(); x.moveTo(0, 0); x.lineTo(0, -r * .85); x.stroke(); } disc(0, 0, r * .2, ac); }
  x.restore();
}
function fit(x, t, font, max, size) { x.font = `400 ${size}px ${font}`; const w = x.measureText(t).width; if (w > max) { size = Math.floor(size * max / w); x.font = `400 ${size}px ${font}`; } return size; }
function drawBanner(x, X, Y, W, H, s, i) {
  x.save(); x.beginPath(); x.rect(X, Y, W, H); x.clip(); x.fillStyle = s.bg; x.fillRect(X, Y, W, H); x.textBaseline = 'middle';
  if (s.image) { x.drawImage(s.image, X, Y, W, H); }
  else if (s.open) {   // 募集中の幕：点線のわくで「空き」に見せる
    x.strokeStyle = s.ac; x.lineWidth = H * .035; x.setLineDash([H * .13, H * .09]); x.strokeRect(X + H * .13, Y + H * .13, W - H * .26, H * .74); x.setLineDash([]); x.textAlign = 'center'; x.fillStyle = s.fg;
    fit(x, s.name, FD, W * .84, H * .42); x.fillText(s.name, X + W / 2, Y + H * .43); const z = fit(x, s.sub, FB, W * .8, H * .15); x.font = `800 ${z}px ${FB}`; x.fillText(s.sub, X + W / 2, Y + H * .73);
  } else {
    const st = i % 3; x.fillStyle = s.ac;
    if (st === 0) x.fillRect(X, Y + H * .88, W, H * .12); else if (st === 1) { x.beginPath(); x.moveTo(X + W * .9, Y); x.lineTo(X + W, Y); x.lineTo(X + W, Y + H); x.lineTo(X + W * .84, Y + H); x.fill(); } else { x.fillRect(X, Y, W, H * .055); x.fillRect(X, Y + H * .945, W, H * .055); }
    const l = s.mark ? H * .98 : H * .25, m = W - l - (st === 1 ? W * .15 : H * .25); if (s.mark) mark(x, s.mark, X + H * .53, Y + H * (st ? .5 : .45), H * .29, s.fg, st === 0 && s.mark !== 'bubble' ? s.ac : s.ac);
    x.fillStyle = s.fg; x.textAlign = 'left'; const z = fit(x, s.name, FD, m, H * .5), dy = st ? .43 : .39; x.fillText(s.name, X + l, Y + H * dy); const z2 = fit(x, s.sub, FB, m, H * .16); x.font = `800 ${z2}px ${FB}`; x.fillText(s.sub, X + l + z * .04, Y + H * (dy + .33));
  }
  // ふちの縫い目とハトメ
  x.strokeStyle = 'rgba(0,0,0,.16)'; x.lineWidth = H * .012; x.strokeRect(X + H * .03, Y + H * .03, W - H * .06, H * .94); for (const u of [.02, .26, .5, .74, .98]) for (const v of [.06, .94]) { x.fillStyle = '#b9b9b4'; x.beginPath(); x.arc(X + W * u, Y + H * v, H * .025, 0, TAU); x.fill(); x.fillStyle = '#444'; x.beginPath(); x.arc(X + W * u, Y + H * v, H * .011, 0, TAU); x.fill(); }
  x.restore();
}
function drawFlag(x, X, Y, W, H, s) {
  x.save(); x.beginPath(); x.rect(X, Y, W, H); x.clip(); x.fillStyle = s.bg; x.fillRect(X, Y, W, H); x.fillStyle = s.ac; x.fillRect(X, Y, W, H * .045); x.fillRect(X, Y + H * .955, W, H * .045); x.fillStyle = s.fg; x.textAlign = 'center'; x.textBaseline = 'middle';
  const ch = [...s.name], n = ch.length, a = H * .86 / n, z = Math.min(W * .78, a * .98); x.font = `400 ${z}px ${FD}`;
  ch.forEach((c, i) => { const y = Y + H * .07 + a * (i + .5); if (c === 'ー') { x.save(); x.translate(X + W / 2, y); x.rotate(Math.PI / 2); x.scale(1, -1); x.fillText(c, 0, 0); x.restore(); } else x.fillText(c, X + W / 2, y); }); x.restore();
}
function canvasTex(w, h, aniso) { const c = document.createElement('canvas'); c.width = w; c.height = h; const t = new T3.CanvasTexture(c); t.anisotropy = aniso; return { c, x: c.getContext('2d'), t }; }

/* ---------- 木の枝葉の絵（1枚に4種） ---------- */
function foliageTex(N) {
  const c = document.createElement('canvas'); c.width = c.height = N * 2; const x = c.getContext('2d'), r = rng(11); x.lineCap = 'round';
  const cell = (cx, cy, f) => { x.save(); x.beginPath(); x.rect(cx * N, cy * N, N, N); x.clip(); x.translate(cx * N, cy * N); x.scale(N, N); f(); x.restore(); };
  // 0: 針葉樹の枝（左が根元、右が先）
  cell(0, 0, () => {
    const needle = (px, py, a, l, k) => { x.strokeStyle = `hsl(${96 + r() * 34},${24 + r() * 16}%,${k + r() * 13}%)`; x.lineWidth = .0045 + r() * .003; x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l); x.stroke(); };
    const twig = (px, py, a, l, k) => { for (let i = 0; i < l * 105; i++) { const t = r(), sx = px + Math.cos(a) * l * t, sy = py + Math.sin(a) * l * t; needle(sx, sy, a + (r() < .5 ? 1 : -1) * (.45 + r() * .5), .028 + r() * .022, k); } x.strokeStyle = '#4b3a26'; x.lineWidth = .006; x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(a) * l * .9, py + Math.sin(a) * l * .9); x.stroke(); };
    for (const k of [16, 24, 32]) for (let i = 0; i < 12; i++) { const t = .03 + i / 15 * .88 + r() * .03, l = (.40 * Math.pow(1 - t, .65) + .07) * (.8 + r() * .35); for (const s of [-1, 1]) twig(t, .5, s * (.75 + r() * .3), l, k); }
    twig(.02, .5, 0, .95, 26); x.strokeStyle = '#453422'; x.lineWidth = .012; x.beginPath(); x.moveTo(0, .5); x.lineTo(.8, .5); x.stroke();
  });
  // 1: 広葉樹の葉のかたまり（色は木ごとに掛ける）
  cell(1, 0, () => {
    x.strokeStyle = '#6a5a48'; x.lineWidth = .008; for (let i = 0; i < 9; i++) { const a = r() * TAU; x.beginPath(); x.moveTo(.5, .5); x.quadraticCurveTo(.5 + Math.cos(a) * .2, .5 + Math.sin(a) * .2 + .03, .5 + Math.cos(a + .3) * .42, .5 + Math.sin(a + .3) * .42); x.stroke(); }
    for (let i = 0; i < 330; i++) { const q = Math.pow(r(), .62) * .44, a = r() * TAU, l = .030 + r() * .022, b = 46 + (i / 330) * 34 + r() * 18; x.save(); x.translate(.5 + Math.cos(a) * q, .5 + Math.sin(a) * q); x.rotate(r() * TAU); x.fillStyle = `hsl(${46 + r() * 20},${12 + r() * 14}%,${b}%)`; x.beginPath(); x.moveTo(-l, 0); x.quadraticCurveTo(0, -l * .85, l, 0); x.quadraticCurveTo(0, l * .85, -l, 0); x.fill(); x.strokeStyle = 'rgba(60,50,30,.28)'; x.lineWidth = .003; x.beginPath(); x.moveTo(-l, 0); x.lineTo(l * .8, 0); x.stroke(); x.restore(); }
  });
  // 2: 葉の落ちた小枝
  cell(0, 1, () => { const br = (px, py, a, l, w, d) => { const ex = px + Math.cos(a) * l, ey = py + Math.sin(a) * l; x.strokeStyle = `hsl(28,${14 + r() * 8}%,${24 + r() * 12}%)`; x.lineWidth = w; x.beginPath(); x.moveTo(px, py); x.quadraticCurveTo((px + ex) / 2 + (r() - .5) * .03, (py + ey) / 2 + (r() - .5) * .03, ex, ey); x.stroke(); if (d) for (let i = 0; i < 4; i++) { const t = .3 + i * .22; br(px + (ex - px) * t, py + (ey - py) * t, a + (i % 2 ? 1 : -1) * (.4 + r() * .4), l * (.42 + r() * .2), w * .62, d - 1); } }; for (const a of [-.42, 0, .4]) br(.01, .5, a, .62, .013, 3); });
  // 3: 樹皮
  cell(1, 1, () => { x.fillStyle = '#6b5644'; x.fillRect(0, 0, 1, 1); for (let i = 0; i < 520; i++) { const px = r(), py = r(), l = .05 + r() * .2; x.strokeStyle = `hsla(${22 + r() * 14},${14 + r() * 14}%,${18 + r() * 34}%,.55)`; x.lineWidth = .003 + r() * .008; for (const o of [0, 1, -1]) { x.beginPath(); x.moveTo(px, py + o); x.bezierCurveTo(px + .01, py + o + l * .3, px - .012, py + o + l * .6, px + (r() - .5) * .01, py + o + l); x.stroke(); } } });
  // すきまの色を近い色で埋める（ふちが黒くならないように）
  const im = x.getImageData(0, 0, N * 2, N * 2), d = im.data, mean = [[38, 52, 30], [150, 145, 120], [84, 72, 60], [107, 86, 68]];
  for (let y = 0; y < N * 2; y++) for (let q = 0; q < N * 2; q++) { const o = (y * N * 2 + q) * 4, k = (y >= N ? 2 : 0) + (q >= N ? 1 : 0), a = d[o + 3] / 255; if (a < .98 && k !== 3) for (let j = 0; j < 3; j++) d[o + j] = d[o + j] * a + mean[k][j] * (1 - a); }
  const t = new T3.DataTexture(new Uint8Array(d.buffer), N * 2, N * 2, T3.RGBAFormat); t.generateMipmaps = true; t.minFilter = T3.LinearMipmapLinearFilter; t.magFilter = T3.LinearFilter; t.anisotropy = 4; t.needsUpdate = true; return t;
}
const CELL = [[0, 0], [.5, 0], [0, .5], [.5, .5]], V3 = (x, y, z) => new T3.Vector3(x, y, z);
function card(g, c, ax, up, L, W, k, nrm, ao0, ao1, seg, droop, leaf) {   // 枝葉の板。c 根元, ax 伸びる向き, up 幅の向き
  const [u0, v0] = CELL[k], o = g.p.length / 3; for (let i = 0; i <= seg; i++) { const t = i / seg, dy = -droop * t * t * L, a = ao0 + (ao1 - ao0) * t; for (const s of [-1, 1]) { const x = c.x + ax.x * L * t + up.x * W * s / 2, y = c.y + ax.y * L * t + up.y * W * s / 2 + dy, z = c.z + ax.z * L * t + up.z * W * s / 2, n = nrm(x, y, z); g.v(x, y, z, n.x, n.y, n.z, u0 + .5 * (.004 + .992 * t), v0 + .5 * (.5 + s * .496), [a, leaf, 0]); } if (i < seg) g.quad(o + i * 2, o + i * 2 + 2, o + i * 2 + 3, o + i * 2 + 1); }
}
const BARK = [.5, .5, .5, .5];
function conifer(seed, lv) {
  const r = rng(seed), g = new Geo(), H = 10, n = [18, 9][lv]; let p = V3(0, -.3, 0); for (let i = 1; i <= 3; i++) { const q = V3((r() - .5) * .08, H * i / 3 * .97, (r() - .5) * .08); g.rod(p, q, .19 * (1.02 - (i - 1) / 3), .19 * (1.02 - i / 3), lv ? 4 : 7, [.8, 0, 0], BARK); p = q; }
  let az = 0; for (let i = 0; i < n; i++) { const t = i / (n - 1), y = 1.3 + (H - 1.5) * Math.pow(t, .94), L = 2.5 * Math.pow(1 - t, .82) + .32, m = lv ? 5 : t > .8 ? 5 : 7; for (let j = 0; j < m; j++) { az += TAU / m + .35 + r() * .25; const pit = .16 - .38 * (1 - t) + (r() - .5) * .22 + t * .5, d = V3(Math.cos(az) * Math.cos(pit), Math.sin(pit), Math.sin(az) * Math.cos(pit)), side = V3(-Math.sin(az), 0, Math.cos(az)), up = side.clone().applyAxisAngle(d, (j % 2 ? 1 : -1) * (.45 + r() * .35)), l = L * (.82 + r() * .32); card(g, V3(0, y + (r() - .5) * .25, 0), d, up, l, (l * .62 + .28) * (lv ? 1.45 : 1), 0, (x, yy, z) => V3(x, Math.hypot(x, z) * .55 + .25, z).normalize(), .42, 1.05, lv ? 1 : 2, .10, 1); } }
  if (!lv) card(g, V3(0, H - 1.1, 0), V3(0, 1, 0), V3(1, 0, 0), 1.35, .5, 0, (x, y, z) => V3(x, .6, z + .1).normalize(), .8, 1, 1, 0, 1); card(g, V3(0, H - 1.1, 0), V3(0, 1, 0), V3(0, 0, 1), 1.35, .5, 0, (x, y, z) => V3(x + .1, .6, z).normalize(), .8, 1, 1, 0, 1); return g;
}
function broad(seed, lv, bare) {
  const r = rng(seed), g = new Geo(), tips = [], c0 = V3(0, 5.2, 0), R = V3(2.7, 2.35, 2.7);
  const grow = (p, d, L, w, dep) => { const q = p.clone().addScaledVector(d, L); g.rod(p, q, w, w * .66, Math.max(3, (lv ? 4 : 7) - dep), [.85, 0, 0], BARK); if (dep >= (lv ? 1 : bare ? 3 : 2)) { tips.push([q, d]); return; } const m = dep === 0 ? 5 : 3; for (let i = 0; i < m; i++) { const a = i / m * TAU + r() * 1.2, e = dep === 0 ? .55 + r() * .3 : .5 + r() * .35, s = V3(Math.cos(a), 0, Math.sin(a)), nd = d.clone().multiplyScalar(Math.cos(e)).addScaledVector(s, Math.sin(e)); nd.y += .12; grow(q.clone().addScaledVector(d, -L * .08 * i), nd.normalize(), L * (.66 + r() * .18), w * .58, dep + 1); } };
  grow(V3(0, -.3, 0), V3((r() - .5) * .08, 1, (r() - .5) * .08).normalize(), 2.7, .17, 0);
  if (bare) { for (const [q, d] of tips) for (let i = 0; i < (lv ? 5 : 2); i++) { const a = r() * TAU, e = V3(d.x + Math.cos(a) * .55, d.y + .1 + r() * .3, d.z + Math.sin(a) * .55).normalize(), up = V3(0, 1, 0).cross(e).normalize().applyAxisAngle(e, r() * 3); card(g, q, e, up, lv ? 2.3 : 1.35, lv ? 2.0 : 1.15, 2, () => V3(e.x, .7, e.z).normalize(), .8, 1, 1, 0, 0); } return g; }
  const n = lv ? 42 : 170, lump = []; for (let i = 0; i < 9; i++) { const a = i * 2.4, y = 1 - (i + .5) / 9 * 1.7; lump.push(V3(Math.cos(a) * Math.sqrt(1 - Math.min(1, y * y)), y, Math.sin(a) * Math.sqrt(1 - Math.min(1, y * y)))); }
  for (let i = 0; i < n; i++) { const y = 1 - (i + .5) / n * 1.75, a = i * 2.39996 + r(), k = Math.sqrt(Math.max(0, 1 - y * y)), d = V3(Math.cos(a) * k, y, Math.sin(a) * k); let b = 0; for (const l of lump) b = Math.max(b, l.dot(d)); const q = (.66 + .34 * clamp((b - .72) / .24, 0, 1)) * (.62 + .38 * Math.pow(r(), .35)), p = V3(c0.x + d.x * R.x * q, c0.y + d.y * R.y * q, c0.z + d.z * R.z * q), s = (lv ? 2.25 : 1.30) * (.8 + r() * .45), nn = d.clone().add(V3(r() - .5, r() - .5, r() - .5).multiplyScalar(1.1)).normalize(), ax = V3(0, 1, 0).cross(nn).normalize().applyAxisAngle(nn, r() * TAU), up = nn.clone().cross(ax); const ao = clamp(.36 + .72 * (q - .42) / .58, .3, 1.08) * (.72 + .28 * clamp((d.y + .8) / 1.4, 0, 1)); card(g, p.clone().addScaledVector(ax, -s / 2), ax, up, s, s, 1, (x, yy, z) => V3((x - c0.x) / R.x, (yy - c0.y) / R.y + .18, (z - c0.z) / R.z).normalize(), ao, ao, 1, 0, 1); }
  return g;
}

/* ---------- 観客のシェーダー ---------- */
const f1 = x => { const s = String(+x); return /[.e]/.test(s) ? s : s + '.'; };
function fanGLSL(NB, NP) {
  return `
attribute vec4 aP; attribute vec4 aN; attribute vec4 aJ; attribute vec4 aW; attribute vec4 iA; attribute vec4 iB; attribute vec4 iC;
uniform sampler2D tPose; uniform sampler2D tPal; uniform vec3 uHead; varying vec3 vR; varying float vSl; varying vec3 vCol; varying float vAo;
mat4 fB(float j,float row){ int x=int(j+.5)*3; int y=int(row+.5); vec4 a=texelFetch(tPose,ivec2(x,y),0),b=texelFetch(tPose,ivec2(x+1,y),0),c=texelFetch(tPose,ivec2(x+2,y),0); return mat4(a.x,b.x,c.x,0.,a.y,b.y,c.y,0.,a.z,b.z,c.z,0.,a.w,b.w,c.w,1.); }
mat4 fS(float row){ mat4 m=fB(aJ.x,row)*aW.x; if(aW.y>.02)m+=fB(aJ.y,row)*aW.y; if(aW.z>.02)m+=fB(aJ.z,row)*aW.z; if(aW.w>.02)m+=fB(aJ.w,row)*aW.w; return m; }
void fan(out vec3 P,out vec3 N){
  float code=floor(aP.w+.5), part=floor(code/32.), slot=code-part*32.; vec3 p=aP.xyz/15000.; vR=p; vSl=slot; vAo=aN.w/127.; vec3 n=aN.xyz/127.;
  // iA: 位置と向き  iB: 姿勢の行A, 行B, 混ぜ具合, 首の向き  iC: 持ち物(ビット), 配色の番号, 大きさ
  float has=mod(floor(iC.x/exp2(part)+.001),2.);
  vCol=texelFetch(tPal,ivec2(int(slot+.5),int(iC.y+.5)),0).rgb;
  float wh=0.; if(abs(aJ.x-5.)<.5)wh+=aW.x; if(abs(aJ.y-5.)<.5)wh+=aW.y; if(abs(aJ.z-5.)<.5)wh+=aW.z; if(abs(aJ.w-5.)<.5)wh+=aW.w; wh*=iB.w; float c=cos(wh),s=sin(wh); vec3 q=p-uHead; p=uHead+vec3(q.x*c+q.z*s,q.y,-q.x*s+q.z*c); n=vec3(n.x*c+n.z*s,n.y,-n.x*s+n.z*c);
  mat4 m=fS(iB.x)*(1.-iB.z)+fS(iB.y)*iB.z; p=(m*vec4(p,1.)).xyz*iC.z; n=mat3(m)*n; c=cos(iA.w); s=sin(iA.w);
  P=iA.xyz+vec3(p.x*c+p.z*s,p.y,-p.x*s+p.z*c); N=normalize(vec3(n.x*c+n.z*s,n.y,-n.x*s+n.z*c)); if(has<.5)P=vec3(0.,-9999.,0.);
}`;
}
const JACK = [0x1f2a44, 0x16171b, 0x4a5233, 0xc99524, 0xb3261f, 0xd8602a, 0x1f7f86, 0xd9c9a8, 0xe9e6df, 0x6e7278, 0x6a1f33, 0x2f62b5, 0x2f6e4a, 0x8a5b3a], KJ = [0xe04f8a, 0xf2b33d, 0x3aa0dc, 0xe0452c, 0x55b06a, 0x8a5bd0], PANT = [0x2b3a58, 0x1b1c20, 0x4a4034, 0x3a4048, 0x7a6b52, 0x51617e], HATC = [0x1c1c20, 0xd8402a, 0xf2b33d, 0x2a5dcf, 0xe9e6df, 0x2f6e4a, 0x7a3fa0, 0x8a8f96], SKIN = [0xe9c0a0, 0xdcae8a, 0xf0ccb0, 0xc99873, 0xa97752, 0xe3b594], HAIR = [0x17110e, 0x1d1512, 0x2a1c14, 0x4a2f1e, 0x5a4634, 0x100d0c];

async function unpack(url) {
  await new Promise((ok, ng) => { const e = document.createElement('script'); e.src = url; e.async = true; e.onload = ok; e.onerror = () => ng(new Error('load ' + url)); document.head.appendChild(e); });
  const t = atob(G.CX_VENUE_DATA); G.CX_VENUE_DATA = null; const b = new Uint8Array(t.length); for (let i = 0; i < b.length; i++) b[i] = t.charCodeAt(i);
  return await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}

const SOFT = 'gl_FragColor.rgb=mix(gl_FragColor.rgb,.55+.45*(1.-exp(-(gl_FragColor.rgb-.55)/.45)),step(.55,gl_FragColor.rgb));';   // 明るい所の白飛びをおさえる
/* ================= 会場を作る ================= */
function build(o) {
  const { scene, renderer, course, W3, nearest, terrY, coarse, sun } = o, R = rng(20261223), SP = G.CX_SPONSORS, aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy()), L = course.L, api = {}, up = [];
  const head = s => course.sample(((s % L) + L) % L).h, wrap = s => ((s % L) + L) % L, seg = n => course.segs.find(g => g.name === n), at = (s, u, y) => W3(wrap(s), u, y || 0);
  const inPit = s => { s = wrap(s); return s > course.pit[0] - 14 && s < course.pit[1] + 14; }, edge = (s, side) => side > 0 && inPit(s) ? 6.3 : 3.4;
  const solid = new Geo();   // 動かない細かい物（棒・テントなど）は1つにまとめる
  const add = (m, cast) => { m.castShadow = !!cast; m.receiveShadow = true; m.frustumCulled = false; scene.add(m); return m; };

  /* ---- 幕の絵 ---- */
  const BW = coarse ? 1024 : 2048, bt = canvasTex(BW, BW, aniso), ft = canvasTex(coarse ? 512 : 1024, coarse ? 512 : 1024, aniso), gt = canvasTex(coarse ? 1024 : 2048, coarse ? 128 : 256, aniso);
  const nb = Math.min(16, SP.banners.length), cellB = i => [(i % 2) / 2, Math.floor(i / 2) / 8, .5, .125], nf = Math.min(6, SP.flags.length);
  const redraw = [];
  function paint() {
    redraw.forEach(f => f());
    SP.banners.slice(0, 16).forEach((s, i) => { const c = cellB(i); drawBanner(bt.x, c[0] * BW, c[1] * BW, c[2] * BW, c[3] * BW, s, i); });
    const fw = ft.c.width; ft.x.fillStyle = '#ddd'; ft.x.fillRect(0, 0, fw, fw); SP.flags.slice(0, 6).forEach((s, i) => drawFlag(ft.x, i * fw / 6, 0, fw / 6, fw / 2, s)); ft.x.fillStyle = '#c9c7c0'; ft.x.fillRect(0, fw / 2, fw, fw / 2);
    const x = gt.x, W = gt.c.width, H = gt.c.height; x.fillStyle = '#e8452c'; x.fillRect(0, 0, W, H); x.fillStyle = '#1b1b20'; x.fillRect(0, H * .9, W, H * .1); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; fit(x, 'START / FINISH', FD, W * .50, H * .5); x.fillText('START / FINISH', W / 2, H * .46); const cw = W * .19, chh = cw / 4; [[SP.banners[0], .02], [SP.banners[2], .79]].forEach(([s, u], i) => { if (s) drawBanner(x, W * u, (H * .9 - chh) / 2, cw, chh, s, i); });
    bt.t.needsUpdate = ft.t.needsUpdate = gt.t.needsUpdate = true;
  }
  paint();
  try { const all = SP.banners.concat(SP.flags).map(s => s.name + (s.sub || '')).join('') + 'START / FINISH'; Promise.all([document.fonts.load('400 60px "Dela Gothic One"', all), document.fonts.load('800 30px "M PLUS 1p"', all)]).then(paint, () => { }); } catch (e) { }
  SP.banners.forEach(s => { if (s.img) { const im = new Image(); im.onload = () => { s.image = im; paint(); }; im.src = s.img; } });
  const bag = []; SP.banners.slice(0, 16).forEach((s, i) => { for (let k = 0; k < (s.n || 1); k++) bag.push(i); }); let last = [-1, -2, -3], turn = 0;
  const openIdx = SP.banners.map((s, i) => s.open && i < 16 ? i : -1).filter(i => i >= 0), nextBanner = () => { let i, k = 0; turn++; if (turn % 5 === 3 && openIdx.length) i = openIdx[Math.floor(turn / 5) % openIdx.length]; else do i = pick(R, bag); while (last.includes(i) && k++ < 20); last = [i, last[0], last[1]]; return i; };

  /* ---- 横長の幕（1つの形にまとめる） ---- */
  const ban = new Geo();
  function banner(a, b, h, lift, i, face, bow) {   // a→b は、見る人の左→右
    const n = 6, dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz), nx = -dz / l * face, nz = dx / l * face, c = cellB(i), ph = R() * 6, e = .004;
    for (const back of [0, 1]) { const o0 = ban.p.length / 3; for (let j = 0; j <= n; j++) for (let k = 0; k <= 2; k++) { const t = j / n, v = k / 2, w = (Math.sin(t * 9 + ph) * .5 + Math.sin(t * 17 + ph * 2 + v * 2) * .3) * .022 * (1 - Math.abs(v - .5) * .5) + (bow || 0) * Math.sin(Math.PI * t), sag = -.018 * Math.sin(Math.PI * ((t * 4) % 1)) * (1 - v), sh = .93 + .10 * Math.cos(t * 9 + ph) + .04 * Math.cos(t * 17 + ph * 2 + v * 2), x = a.x + dx * t + nx * (w + (back ? -.006 : 0)), z = a.z + dz * t + nz * (w + (back ? -.006 : 0)), y = a.y + (b.y - a.y) * t + lift + h * (1 - v) + (k === 0 ? sag : 0), s = back ? -1 : 1; ban.v(x, y, z, nx * s, .15, nz * s, back ? c[0] + .02 + t * .004 : c[0] + c[2] * (e + (1 - 2 * e) * t), back ? c[1] + .008 : c[1] + c[3] * (.01 + .98 * v), back ? sh * .82 : sh); if (j < n && k < 2) { const p = o0 + j * 3 + k; if ((face > 0) !== !!back) ban.quad(p, p + 1, p + 4, p + 3); else ban.quad(p, p + 3, p + 4, p + 1); } } }
  }
  // コースの s から長さ w の幕を、テープの外側（または柵の前）に張る。文字はコース側から読める向き
  function roadBanner(s, side, u, w, h, lift, i, base) {
    const p = at(s - w / 2, side * u), q = at(s + w / 2, side * u); if (base) { p.y = base(p); q.y = base(q); } const a = side > 0 ? q : p, b = side > 0 ? p : q, m = at(s, 0), nx = -(b.z - a.z), nz = b.x - a.x, face = nx * (m.x - a.x) + nz * (m.z - a.z) > 0 ? 1 : -1; banner(a, b, h, lift, i, face); }

  /* ---- 柵 ---- */
  const fenceAt = []; const FW = 2.3;
  const fences = [[-46, 54, 1, 3.72], [-46, 176, -1, 3.72], [58, 172, 1, 6.62], [course.stairs[0] - 14, course.stairs[1] + 6, -1, 3.72], [course.stairs[0] - 14, course.stairs[1] + 6, 1, 3.72], [course.barriers[0] - 15, course.barriers[1] + 11, 1, 3.72], [course.barriers[0] - 15, course.barriers[1] + 11, -1, 3.72]], fenced = (s, side) => fences.some(f => f[2] === side && (s >= f[0] && s <= f[1] || s - L >= f[0] && s - L <= f[1]));
  for (const [s0, s1, side, u] of fences) { const n = Math.floor((s1 - s0) / FW); for (let i = 0; i < n; i++) { const s = s0 + (i + .5) * FW, p = at(s - FW / 2, side * u), q = at(s + FW / 2, side * u); p.y = terrY(p.x, p.z); q.y = terrY(q.x, q.z); fenceAt.push([p, q]); if (i % 2 === 0 && i + 1 < n && R() < .86) roadBanner(s + FW / 2, side, u - .06, 3.9, .92, .13, nextBanner(), v => terrY(v.x, v.z)); } }
  { const g = new Geo(), c = [.70, .72, .74], W = FW - .06, a = (x0, y0, x1, y1, r, k) => g.rod(V3(x0, y0, 0), V3(x1, y1, 0), r, r, k, c); a(-W / 2, 1.08, W / 2, 1.08, .019, 5); a(-W / 2, .16, W / 2, .16, .017, 4); a(-W / 2, .03, -W / 2, 1.08, .019, 5); a(W / 2, .03, W / 2, 1.08, .019, 5); const nbx = coarse ? 9 : 15; for (let i = 1; i < nbx; i++) a(-W / 2 + W * i / nbx, .16, -W / 2 + W * i / nbx, 1.08, .008, 3); for (const x of [-.72, .72]) g.box(x, .02, 0, .05, .035, .62, c);
    const im = new T3.InstancedMesh(g.build(), new T3.MeshLambertMaterial({ vertexColors: true }), fenceAt.length), m = new T3.Matrix4(), X = V3(0, 0, 0), Y = V3(0, 1, 0), Z = V3(0, 0, 0); fenceAt.forEach(([p, q], i) => { X.subVectors(q, p).normalize(); Z.crossVectors(X, Y).normalize(); Y.crossVectors(Z, X); m.makeBasis(X, Y, Z); Y.set(0, 1, 0); m.setPosition((p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2); im.setMatrixAt(i, m); }); add(im, !coarse); }

  /* ---- 柵のない所の幕：テープの杭に張る ---- */
  const busy = (s, u) => { const p = at(s, u), nt = nearest(p.x, p.z); return nt.d < 3.25; };
  for (let s = 180; s < L - 48; s += 5) for (const side of [-1, 1]) { const m = s + 2.5, k = course.sample(wrap(m)).k, zone = course.sample(wrap(m)).seg.name; if (fenced(m, side) || inPit(m)) continue; if (Math.abs(course.sample(m).e - course.sample(m + 3).e) > 1.6) continue;
    let pr = .20; if (/コーナー|ヘアピン/.test(zone)) pr = side * k > 0 ? .25 : .85; else if (/激坂|丘/.test(zone)) pr = .42; else if (/芝の直線|S字/.test(zone)) pr = .30; else if (/林道|泥|雪/.test(zone)) pr = .15; if (R() > pr || busy(m, side * 3.5)) continue; const w = Math.abs(k) > .05 ? 3.4 : 4.3; roadBanner(m, side, 3.47, w, w / 4.25, -.12, nextBanner()); }
  const banM = add(new T3.Mesh(ban.build(), new T3.MeshLambertMaterial({ map: bt.t, vertexColors: true })), true); bt.t.flipY = false; ft.t.flipY = false;

  /* ---- ゲート（トラス） ---- */
  const frameM = s => { const p = at(s, 0), m = new T3.Matrix4().makeRotationY(head(s)); m.setPosition(p.x, p.y, p.z); return m; };
  function truss(M, a, b, w, col) { const d = V3(0, 0, 0).subVectors(b, a), n = Math.round(d.length() / w), e1 = Math.abs(d.y) > .5 * d.length() ? V3(1, 0, 0) : V3(0, 1, 0), e2 = Math.abs(d.y) > .5 * d.length() ? V3(0, 0, 1) : V3(1, 0, 0), c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([p, q]) => V3(0, 0, 0).addScaledVector(e1, p * w / 2).addScaledVector(e2, q * w / 2)), P = (t, k) => a.clone().addScaledVector(d, t).add(c[k & 3]).applyMatrix4(M); for (let k = 0; k < 4; k++) { solid.rod(P(0, k), P(1, k), .024, .024, 5, col); for (let i = 0; i < n; i++) solid.rod(P(i / n, k + (i & 1)), P((i + 1) / n, k + 1 - (i & 1)), .011, .011, 3, col); } }
  { const M = frameM(course.lineS), c = [.74, .75, .77]; for (const z of [-3.75, 3.75]) { truss(M, V3(0, -.4, z), V3(0, 4.2, z), .30, c); solid.box(0, -.05, z, 1.0, .12, .8, [.25, .25, .27], M); } truss(M, V3(0, 4.35, -3.9), V3(0, 4.35, 3.9), .30, c);
    const g = new Geo(); for (const f of [-1, 1]) { const x = f * .19, k = g.p.length / 3, z = 4.0; for (const [a, b] of [[0, 0], [0, 1], [1, 1], [1, 0]]) g.v(x, 4.72 - b * 1.0, f * (z - 2 * z * a) * -1, f, .1, 0, 1 - a, b, 1); if (f > 0) g.quad(k, k + 3, k + 2, k + 1); else g.quad(k, k + 3, k + 2, k + 1); } gt.t.flipY = false; const m = add(new T3.Mesh(g.build(), new T3.MeshLambertMaterial({ map: gt.t, side: T3.DoubleSide })), true); m.applyMatrix4(M); }

  /* ---- バリアの板の文字 ---- */
  { const c = canvasTex(coarse ? 1024 : 2048, coarse ? 32 : 64, aniso), g = new Geo(), draw = () => { const x = c.x, W = c.c.width, H = c.c.height; x.fillStyle = '#f4f1e8'; x.fillRect(0, 0, W, H); const n = Math.min(6, SP.banners.length), w = W / n; for (let i = 0; i < n; i++) { const s = SP.banners[[0, 2, 1, 3, 5, 7][i]] || SP.banners[0]; x.fillStyle = s.bg; x.fillRect(i * w, 0, w + 1, H); x.fillStyle = s.fg; x.textAlign = 'center'; x.textBaseline = 'middle'; const z = fit(x, s.open ? 'スポンサー募集中' : s.name, FD, w * .86, H * .66); x.fillText(s.open ? 'スポンサー募集中' : s.name, (i + .5) * w, H * .53); } c.t.needsUpdate = true; }; draw(); redraw.push(draw);
    c.t.flipY = false; for (const b of course.barriers) { const M = frameM(b); for (const f of [-1, 1]) { const k = g.p.length / 3, v = V3(0, 0, 0), n = V3(f, 0, 0).transformDirection(M); for (const [a, q] of [[0, 0], [0, 1], [1, 1], [1, 0]]) { v.set(f * .034, .43 - q * .20, (f > 0 ? 1 : -1) * (3.08 - 6.16 * a)).applyMatrix4(M); g.v(v.x, v.y, v.z, n.x, n.y, n.z, a, q, 1); } g.quad(k, k + 1, k + 2, k + 3); } } add(new T3.Mesh(g.build(), new T3.MeshLambertMaterial({ map: c.t, side: T3.DoubleSide })), false); }

  /* ---- のぼり ---- */
  const flagAt = []; const addFlag = (s, side, u) => { const p = at(s, side * u), nt = nearest(p.x, p.z); if (nt.d < 3.5) return; p.y = terrY(p.x, p.z); flagAt.push([p, head(s) + (side > 0 ? 0 : Math.PI) + (R() - .5) * .3, side, flagAt.length % nf]); };
  for (let s = 6; s < 62; s += 7) { if (Math.abs(s - course.lineS) > 3) { addFlag(s, -1, 4.15); addFlag(s + 2, 1, 4.15); } } for (let s = 182; s < 250; s += 13) { addFlag(s, -1, 3.95); addFlag(s + 5, 1, 3.95); }
  for (const c of [course.stairs[0] - 17, course.barriers[0] - 19, course.steep[0] - 4, course.steep[1] + 3, 1343, 1374, 456, 562, 607, 1660, 1706]) { addFlag(c, 1, 3.95); addFlag(c, -1, 3.95); addFlag(c - 3, -1, 3.95); } for (let s = 1250; s < 1280; s += 9) addFlag(s, 1, 4);
  const flagU = { uT: { value: 0 } }, uCam = { value: V3(0, 0, 0) };
  { const g = new T3.InstancedBufferGeometry(), b = new Geo(), nx = 7, ny = 5; for (let i = 0; i <= nx; i++) for (let j = 0; j <= ny; j++) b.v(.04 + .60 * i / nx, 2.78 - 1.80 * j / ny, 0, 0, 0, 1, i / nx, j / ny, 1); for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const a = i * (ny + 1) + j; b.quad(a, a + 1, a + ny + 2, a + ny + 1); } const q = b.build(); g.setIndex(q.index); for (const k of ['position', 'normal', 'uv']) g.setAttribute(k, q.attributes[k]);
    const A = new Float32Array(flagAt.length * 4), D = new Float32Array(flagAt.length * 2), pole = new Geo(); pole.rod(V3(0, -.3, 0), V3(0, 2.9, 0), .014, .012, 5, [.92, .92, .9]); pole.rod(V3(-.02, 2.80, 0), V3(.66, 2.80, 0), .008, .008, 4, [.92, .92, .9]); pole.box(0, .05, 0, .34, .12, .34, [.2, .3, .55]); const pm = new T3.InstancedMesh(pole.build(), new T3.MeshLambertMaterial({ vertexColors: true }), flagAt.length), m = new T3.Matrix4();
    // 旗は棒からコースの外へ向かって伸びる。走ってくる人から文字が読める向き
    flagAt.forEach(([p, , side, d], i) => { const s = nearest(p.x, p.z).s, h = head(s), a = side > 0 ? h - Math.PI / 2 : h + Math.PI / 2; A.set([p.x, p.y, p.z, a + (R() - .5) * .35], i * 4); D.set([d + (side > 0 ? 0 : 10), R() * 6], i * 2); m.makeRotationY(A[i * 4 + 3]); m.setPosition(p.x, p.y, p.z); pm.setMatrixAt(i, m); }); add(pm, true);
    g.setAttribute('iA', new T3.InstancedBufferAttribute(A, 4)); g.setAttribute('iD', new T3.InstancedBufferAttribute(D, 2)); g.instanceCount = flagAt.length;
    const V = `vec2 fq=position.xy; float fk=fq.x/.64, fw=sin(uT*4.2+iD.y-fk*5.+position.y*1.3)*.085*fk*fk+sin(uT*2.1+iD.y*2.)*.07*fk; float fs=.6*fk*cos(uT*4.2+iD.y-fk*5.+position.y*1.3); float fc=cos(iA.w),fz=sin(iA.w);`, mk = (mat, nr) => { mat.onBeforeCompile = s => { s.uniforms.uT = flagU.uT; s.uniforms.uCam = uCam; s.vertexShader = 'attribute vec4 iA; attribute vec2 iD; uniform float uT; uniform vec3 uCam;\n' + (nr ? '#undef DOUBLE_SIDED\n' : '') + s.vertexShader; if (nr) { s.vertexShader = s.vertexShader.replace('#include <uv_vertex>', `float fsd=step(9.5,iD.x); float fd=iD.x-10.*fsd; vUv=vec2((fd+.015+.97*mix(uv.x,1.-uv.x,fsd))/6.,uv.y*.5*.996+.001);`).replace('#include <beginnormal_vertex>', V + `vec3 objectNormal=normalize(vec3(-fs*.35,.12,1.)); objectNormal=vec3(objectNormal.x*fc+objectNormal.z*fz,objectNormal.y,-objectNormal.x*fz+objectNormal.z*fc); if(dot(objectNormal,uCam-iA.xyz)<0.)objectNormal=-objectNormal;`); s.fragmentShader = '#undef DOUBLE_SIDED\n' + s.fragmentShader; } s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', (nr ? '' : V) + `vec3 transformed=iA.xyz+vec3(fq.x*fc+fw*fz,position.y,-fq.x*fz+fw*fc);`); }; return mat; };
    const fm = add(new T3.Mesh(g, mk(new T3.MeshLambertMaterial({ map: ft.t, side: T3.DoubleSide }), true)), true); fm.customDepthMaterial = mk(new T3.MeshDepthMaterial({ depthPacking: T3.RGBADepthPacking, side: T3.DoubleSide }), false); }

  /* ---- 空気でふくらむアーチ ---- */
  const arch = new Geo(); function archAt(s, i) {
    const M = frameM(s), sp = SP.banners[i] || SP.banners[0], col = hex(parseInt((sp.open ? '#e8452c' : sp.bg).slice(1), 16)), c2 = hex(parseInt((sp.open ? '#ffffff' : sp.ac).slice(1), 16)), r0 = .46, W = 4.45, H = 4.5, path = []; for (const y of [-.5, .5, 1.3, 2.1, 2.9]) path.push([W, y]); for (let k = 0; k <= 6; k++) { const a = k / 6 * Math.PI / 2; path.push([W - 1.1 + 1.1 * Math.cos(a), H - 1.1 + 1.1 * Math.sin(a)]); } for (const z of [2.2, 1.1, 0]) path.push([z, H]); const full = path.concat(path.slice(0, -1).reverse().map(([z, y]) => [-z, y])), K = 14, o0 = arch.p.length / 3, v = V3(0, 0, 0), n = V3(0, 0, 0);
    full.forEach(([z, y], k) => { const a = full[Math.max(0, k - 1)], b = full[Math.min(full.length - 1, k + 1)], tz = b[0] - a[0], ty = b[1] - a[1], l = Math.hypot(tz, ty), nz = ty / l, ny = -tz / l, rr = r0 * (1 + .035 * (k % 2)); for (let j = 0; j <= K; j++) { const t = j / K * TAU, cs = Math.cos(t), sn = Math.sin(t); v.set(sn * rr, y + ny * cs * rr, z + nz * cs * rr).applyMatrix4(M); n.set(sn, ny * cs, nz * cs).transformDirection(M); arch.v(v.x, v.y, v.z, n.x, n.y, n.z, 0, 0, (k > 1 && k < 5) || (k > full.length - 6 && k < full.length - 2) ? c2 : col); } }); for (let k = 0; k < full.length - 1; k++) for (let j = 0; j < K; j++) { const a = o0 + k * (K + 1) + j; arch.quad(a, a + K + 1, a + K + 2, a + 1); }
    for (const f of [-1, 1]) { const a = V3(f * (r0 + .03), H - .60, f > 0 ? 2.75 : -2.75).applyMatrix4(M), b = V3(f * (r0 + .03), H - .60, f > 0 ? -2.75 : 2.75).applyMatrix4(M); extra.push([a, b, 1.25, 0, i]); }
    for (const z of [-5.6, 5.6]) for (const x of [-1.6, 1.6]) solid.rod(V3(0, 3.0, Math.sign(z) * 4.6).applyMatrix4(M), V3(x, -.3, z).applyMatrix4(M), .008, .008, 3, [.85, .85, .85]);
  }
  const extra = []; archAt(618, SP.arches[0]); archAt(1690, SP.arches[1]);
  add(new T3.Mesh(arch.build(), new T3.MeshPhongMaterial({ vertexColors: true, side: T3.DoubleSide, shininess: 45, specular: 0x333333 })), true);

  /* ---- テント ---- */
  function tent(p, yaw, i, col) {
    const M = new T3.Matrix4().makeRotationY(yaw); M.setPosition(p.x, p.y, p.z); const w = 1.5, y0 = 2.15, y1 = 3.15, C = hex(col), v = V3(0, 0, 0), n = V3(0, 0, 0); for (const x of [-w, w]) for (const z of [-w, w]) solid.rod(V3(x, -.3, z).applyMatrix4(M), V3(x, y0, z).applyMatrix4(M), .022, .022, 5, [.85, .85, .86]);
    const q = [[-w, w], [w, w], [w, -w], [-w, -w]]; for (let k = 0; k < 4; k++) { const a = q[k], b = q[(k + 1) % 4], nx = (a[0] + b[0]) / 2 / w, nz = (a[1] + b[1]) / 2 / w; for (const inn of [0, 1]) { const ids = [[a[0], y0 + .02, a[1]], [b[0], y0 + .02, b[1]], [b[0] * .5, y0 + .42, b[1] * .5], [a[0] * .5, y0 + .42, a[1] * .5], [0, y1, 0]].map(c => { v.set(c[0], c[1] - inn * .01, c[2]).applyMatrix4(M); n.set(nx * .55, .83, nz * .55).transformDirection(M); const s = inn ? -1 : 1, k2 = inn ? .6 : 1; return solid.v(v.x, v.y, v.z, n.x * s, n.y * s, n.z * s, 0, 0, C.map(e => e * k2)); }); if (!inn) { solid.quad(ids[0], ids[1], ids[2], ids[3]); solid.tri(ids[3], ids[2], ids[4]); } else { solid.quad(ids[3], ids[2], ids[1], ids[0]); solid.tri(ids[4], ids[2], ids[3]); } }
      solid.box((a[0] + b[0]) / 2, y0 - .10, (a[1] + b[1]) / 2, Math.abs(a[0] - b[0]) || .02, .24, Math.abs(a[1] - b[1]) || .02, C, M); }
    if (i >= 0) { const a = V3(-w + .02, y0 - .56, w + .02).applyMatrix4(M), b = V3(w - .02, y0 - .56, w + .02).applyMatrix4(M); extra.push([a, b, .72, .0, i]); solid.box(0, .74, w - .35, 2.6, .05, .7, [.93, .92, .88], M); solid.box(0, .37, w - .02, 2.6, .72, .02, C.map(e => e * .9), M); for (const [x, h, c] of [[-.9, .30, 0x8a5b3a], [-.5, .22, 0xe9e6df], [.1, .34, 0x3a3f46], [.75, .26, 0xd8602a]]) solid.box(x, .77 + h / 2, w - .4, .28, h, .28, hex(c), M); }
  }
  const spotY = (s, u) => { const p = at(s, u); p.y = terrY(p.x, p.z); return p; };
  { const h = head(course.pitBox); for (const d of [-7, -3.5, 0, 3.5]) tent(spotY(course.pitBox + d, 9.9), h + Math.PI, d === 0 ? -1 : -1, d === 0 ? 0xe8452c : [0x2a4fa3, 0xf2efe6, 0x1f6b4a][Math.abs(d) > 5 ? 0 : d > 0 ? 1 : 2]); SP.booths.forEach((b, i) => tent(spotY(48 + i * 4.6, -9.4), h, b, parseInt((SP.banners[b] || SP.banners[0]).bg.slice(1), 16)));
    // ピットの看板・整備スタンドと、予備の車輪
    const M = frameM(course.pitBox), y = -.2; solid.box(-1.4, .95, 7.4, .05, 1.9, .05, [.3, .3, .32], M); solid.box(-1.4, 1.75, 7.75, .05, .05, .7, [.3, .3, .32], M); solid.box(1.8, .4 + y, 8.2, 1.1, .7, .55, [.72, .12, .1], M); solid.box(1.8, .78 + y, 8.2, 1.14, .05, .6, [.2, .2, .22], M);
    for (const d of [-.72, 1.5]) { const Q = frameM(course.pitBox + d), hy = .37; for (const g of [-1, 1]) { solid.rod(V3(-.51, hy, 5.04 + g * .085).applyMatrix4(Q), V3(-.66, -.2, 5.04 + g * .17).applyMatrix4(Q), .009, .009, 5, [.15, .15, .17]); solid.rod(V3(-.51, hy, 5.04 + g * .085).applyMatrix4(Q), V3(-.38, -.2, 5.04 + g * .17).applyMatrix4(Q), .009, .009, 5, [.15, .15, .17]); } }
    const c = canvasTex(512, 128, aniso), x = c.x, dp = () => { x.fillStyle = '#1b1b20'; x.fillRect(0, 0, 512, 128); x.fillStyle = '#ffd23f'; x.fillRect(0, 0, 512, 10); x.fillRect(0, 118, 512, 10); x.fillStyle = '#fff'; x.font = `400 84px ${FD}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('PIT', 256, 68); c.t.needsUpdate = true; }; dp(); redraw.push(dp); const s = new T3.Mesh(new T3.PlaneGeometry(3.4, .85), new T3.MeshLambertMaterial({ map: c.t, side: T3.DoubleSide })); const p = spotY(course.pitBox, 8.32); s.position.set(p.x, p.y + 2.62, p.z); s.rotation.y = h + Math.PI; add(s, true); }
  for (let k = 0, base = ban.p.length; k < 1; k++) { for (const [a, b, h, l, i] of extra) banner(a, b, h, l, i, 1); if (ban.p.length > base) { banM.geometry.dispose(); banM.geometry = ban.build(); } }
  add(new T3.Mesh(solid.build(), new T3.MeshLambertMaterial({ vertexColors: true })), true);

  /* ---- 地面の丸い影 ---- */
  const blobs = [], pblob = []; function flushBlobs(blobs) {
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 2, 32, 32, 32); gr.addColorStop(0, 'rgba(0,0,0,.62)'); gr.addColorStop(.45, 'rgba(0,0,0,.34)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
    const im = new T3.InstancedMesh(new T3.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new T3.MeshBasicMaterial({ map: new T3.CanvasTexture(c), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), blobs.length), m = new T3.Matrix4(), X = V3(0, 0, 0), Y = V3(0, 0, 0), Z = V3(0, 0, 0); blobs.forEach(([px, pz, r], i) => { const y = terrY(px, pz), e = Math.min(1.2, r); Y.set(terrY(px - e, pz) - terrY(px + e, pz), 2 * e, terrY(px, pz - e) - terrY(px, pz + e)).normalize(); X.set(1, 0, 0).addScaledVector(Y, -Y.x).normalize(); Z.crossVectors(X, Y); m.makeBasis(X.multiplyScalar(r), Y, Z.multiplyScalar(r)); m.setPosition(px, y + .03, pz); im.setMatrixAt(i, m); }); im.frustumCulled = false; im.renderOrder = 1; scene.add(im); return im; }

  /* ---- 草むら（コースの両わき。50mごとにまとめ、近くだけ描く） ---- */
  const tufts = []; {
    const N = 128, c = document.createElement('canvas'); c.width = N * 2; c.height = N; const x = c.getContext('2d'), rr = rng(5); x.lineCap = 'round'; for (let k = 0; k < 2; k++) for (let i = 0; i < 46; i++) { const px = k * N + N * (.22 + rr() * .56), l = N * (.42 + rr() * .5), b = (rr() - .5) * N * .5, dry = k ? .36 : .08; x.strokeStyle = rr() < dry ? `hsl(${48 + rr() * 12},${28 + rr() * 12}%,${38 + rr() * 16}%)` : `hsl(${84 + rr() * 18},${36 + rr() * 14}%,${23 + rr() * 17}%)`; x.lineWidth = 1.6 + rr() * 1.8; x.beginPath(); x.moveTo(px, N + 2); x.quadraticCurveTo(px + b * .2, N - l * .6, clamp(px + b, k * N + 3, k * N + N - 3), N - l); x.stroke(); }
    const im = x.getImageData(0, 0, N * 2, N), d = im.data; for (let i = 0; i < d.length; i += 4) { const a = d[i + 3] / 255; d[i] = d[i] * a + 104 * (1 - a); d[i + 1] = d[i + 1] * a + 112 * (1 - a); d[i + 2] = d[i + 2] * a + 58 * (1 - a); } const t = new T3.DataTexture(new Uint8Array(d.buffer), N * 2, N, T3.RGBAFormat); t.generateMipmaps = true; t.minFilter = T3.LinearMipmapLinearFilter; t.magFilter = T3.LinearFilter; t.flipY = false; t.needsUpdate = true;
    const mk = k => { const g = new Geo(); for (let i = 0; i < 3; i++) { const a = i * Math.PI / 3 + .2, cs = Math.cos(a) * .26, sn = Math.sin(a) * .26, o1 = g.p.length / 3; for (const [q, v] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) g.v(cs * q, v * .36, sn * q, 0, 1, 0, (k + (q + 1) / 2 * .98 + .01) / 2, .99 - v * .98, v ? 1.08 : .72); g.quad(o1, o1 + 1, o1 + 2, o1 + 3); } return g.build(); }, gs = [mk(0), mk(1)], mat = new T3.MeshLambertMaterial({ map: t, alphaTest: .4, vertexColors: true, side: T3.DoubleSide }); mat.onBeforeCompile = q => { q.uniforms.uT = flagU.uT; q.vertexShader = '#undef DOUBLE_SIDED\nuniform float uT;\n' + q.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed=position; transformed.x+=position.y*position.y*.5*sin(uT*2.3+instanceMatrix[3].x*.7+instanceMatrix[3].z*.5);'); q.fragmentShader = '#undef DOUBLE_SIDED\n' + q.fragmentShader; };
    const CH = 45, per = coarse ? 190 : 430, m4 = new T3.Matrix4(), q4 = new T3.Quaternion(), Y = V3(0, 1, 0), sc = V3(1, 1, 1), ps = V3(0, 0, 0), col = new T3.Color(); for (let s0 = 0; s0 < L; s0 += CH) for (const k of [0, 1]) { const list = []; for (let i = 0; i < per / 2; i++) { const s = s0 + R() * CH, side = R() < .5 ? -1 : 1, e = edge(s, side), u = side * (e + .42 + Math.pow(R(), 1.7) * 11), p = at(s, u), nt = nearest(p.x, p.z); if (nt.d < 3.25 || nt.surf === 'snow' && nt.d < 22 || nt.surf === 'sand' && R() < .8 || (side > 0 && inPit(s) && Math.abs(u) < 7) || nt.surf === 'mud' && nt.d < 5 && R() < .6) continue; list.push([p.x, terrY(p.x, p.z) - .02, p.z]); } if (!list.length) continue; const im2 = new T3.InstancedMesh(gs[k], mat, list.length), c0 = at(s0 + CH / 2, 0); list.forEach((p, i) => { const z = .6 + R() * .8; q4.setFromAxisAngle(Y, R() * TAU); im2.setMatrixAt(i, m4.compose(ps.set(p[0], p[1], p[2]), q4, sc.set(z, z * (.7 + R() * .6), z))); const v = .82 + R() * .3; im2.setColorAt(i, col.setRGB(v, v, v * .95)); }); add(im2, false); tufts.push([im2, c0]); }
  }
  let TR = coarse ? 42 : 66;
  // 地面・コースの細かい模様：同じ模様を大小2回重ねる
  { const N = 256, r1 = rng(9), g = Array.from({ length: 4 }, (_, o1) => { const n = 8 << o1, a = new Float32Array(n * n).map(() => r1()); return (x, y) => { const u = x / N * n, v = y / N * n, i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j, S = t => t * t * (3 - 2 * t), q = (p, w) => a[((j + w) % n) * n + (i + p) % n]; return (q(0, 0) * (1 - S(fu)) + q(1, 0) * S(fu)) * (1 - S(fv)) + (q(0, 1) * (1 - S(fu)) + q(1, 1) * S(fu)) * S(fv); }; }), d = new Uint8Array(N * N * 4); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const v = g[0](x, y) * .22 + g[1](x, y) * .22 + g[2](x, y) * .20 + g[3](x, y) * .16 + r1() * .20, k = (y * N + x) * 4; d[k] = d[k + 1] = d[k + 2] = clamp(128 + (v - .5) * 330, 0, 255); d[k + 3] = 255; }
    const t = new T3.DataTexture(d, N, N, T3.RGBAFormat); t.wrapS = t.wrapT = T3.RepeatWrapping; t.generateMipmaps = true; t.minFilter = T3.LinearMipmapLinearFilter; t.magFilter = T3.LinearFilter; t.anisotropy = aniso; t.needsUpdate = true;
    for (const [m, k] of o.grounds || []) { m.material.customProgramCacheKey = () => 'gr' + k; m.material.onBeforeCompile = q => { q.uniforms.tDet = { value: t }; q.vertexShader = 'varying vec2 vDet;\n' + q.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed=position; vDet=position.xz;'); q.fragmentShader = 'uniform sampler2D tDet; varying vec2 vDet;\n' + q.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>\n float dt=texture2D(tDet,vDet*.43).r*.6+texture2D(tDet,vDet*1.9).r*.4, dl=texture2D(tDet,vDet*.027+.3).r; diffuseColor.rgb*=1.+(dt-.5)*${f1(k)}+(dl-.5)*${f1(k * .45)};`).replace('#include <tonemapping_fragment>', SOFT); }; m.material.needsUpdate = true; } }

  /* ================= 木 ================= */
  const treeU = { uT: { value: 0 } }, leafT = foliageTex(coarse ? 256 : 512), SPC = 4, trees = [];
  {
    const [x0, x1, y0, y1] = course.bb, cell = new Map(), want = coarse ? 620 : 1150, noise = (x, z) => .5 + .5 * Math.sin(x * .031 + 1.3) * Math.cos(z * .027 - .7) + .35 * Math.sin(x * .011 - z * .017); let tries = 0; const key = (a, b) => a + ',' + b;
    while (trees.length < want && tries++ < 26000) { const x = x0 - 135 + R() * (x1 - x0 + 270), z = -(y0 - 135 + R() * (y1 - y0 + 270)), nt = nearest(x, z); if (nt.d < 8.2) continue; const st = nt.s < 215 || nt.s > L - 45; if (st && nt.d < 17) continue; if (R() > (.10 + .90 * clamp(noise(x, z) * 1.5 - .25, 0, 1)) * (nt.d > 95 ? .55 : 1)) continue; const a = Math.round(x / 2.9), b = Math.round(z / 2.9); let bad = false; for (let i = -1; i < 2 && !bad; i++) for (let j = -1; j < 2; j++) if (cell.has(key(a + i, b + j))) { bad = true; break; } if (bad) continue; cell.set(key(a, b), 1);
      const snow = nt.surf === 'snow' && nt.d < 75 ? clamp(1.25 - nt.d / 75, 0, 1) : 0, wood = /林道|丘|激坂|下り/.test(course.sample(nt.s).seg.name); let sp = R() < (snow > .1 ? .85 : wood ? .72 : .42) ? 0 : R() < (snow > .1 ? 1 : .24) ? 3 : 1 + (R() < .5 ? 1 : 0); const s = sp === 0 ? .62 + R() * .62 : .72 + R() * .5, tint = sp === 0 ? [.86 + R() * .3, .9 + R() * .25, .82 + R() * .25] : sp === 3 ? [1, 1, 1] : pick(R, [[1.10, .62, .22], [1.12, .78, .26], [.92, .38, .20], [.80, .74, .34], [.62, .68, .36], [1.05, .50, .20]]).map(e => e * (.88 + R() * .22)); trees.push({ x, y: terrY(x, z), z, sp, s, h: s * (.9 + R() * .25), a: R() * TAU, t: tint, sn: snow, ph: R() * 6 }); blobs.push([x - sun.x * 1.2 * s, z - sun.z * 1.2 * s, (sp === 0 ? 2.3 : 2.9) * s]); }
  }
  const TV = `float cA=cos(iA.w),sA=sin(iA.w);`, treeMat = (depth, leafy) => { const m = depth ? new T3.MeshDepthMaterial({ depthPacking: T3.RGBADepthPacking, map: leafT, alphaTest: .4, side: T3.DoubleSide }) : new T3.MeshLambertMaterial({ map: leafT, alphaTest: .42, side: T3.DoubleSide });
    m.onBeforeCompile = s => { s.uniforms.uT = treeU.uT; s.vertexShader = '#undef DOUBLE_SIDED\nattribute vec4 iA; attribute vec4 iB; attribute vec4 iC; attribute vec3 color; uniform float uT; varying vec4 vT;\n' + s.vertexShader; if (!depth) s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', TV + `vec3 objectNormal=vec3(normal.x*cA+normal.z*sA,normal.y,-normal.x*sA+normal.z*cA); vT=vec4(mix(vec3(1.),iB.rgb,color.g)*color.r,iC.z*smoothstep(.05,.55,normal.y+.25*color.g));`);
      s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', (depth ? TV : '') + `float sw=position.y*position.y*.0011*(1.+.6*color.g); vec3 tp=vec3(position.x*iC.x,position.y*iC.y,position.z*iC.x); tp.x+=sin(uT*1.1+iC.w)*sw+color.g*sin(uT*2.7+position.x*3.+position.y*2.)*.018; tp.z+=cos(uT*.9+iC.w*1.7)*sw; vec3 transformed=iA.xyz+vec3(tp.x*cA+tp.z*sA,tp.y,-tp.x*sA+tp.z*cA);`);
      if (!depth) s.fragmentShader = '#undef DOUBLE_SIDED\nvarying vec4 vT;\n' + s.fragmentShader.replace('#include <map_fragment>', `vec4 tx=texture2D(map,vUv); vec2 dx=dFdx(vUv*${f1(leafT.image.width)}),dy=dFdy(vUv*${f1(leafT.image.width)}); tx.a*=1.+max(0.,.5*log2(max(dot(dx,dx),dot(dy,dy))))*.30; diffuseColor*=tx; diffuseColor.rgb*=vT.rgb; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.90,.93,.98),vT.a*.85);`).replace('#include <tonemapping_fragment>', SOFT); }; return m; };
  const mats = [treeMat(false), treeMat(true)], tm = [];
  const inst = (g, cap, names) => { const q = new T3.InstancedBufferGeometry(); q.setIndex(g.index); for (const k in g.attributes) q.setAttribute(k, g.attributes[k]); for (const [n, s] of names) { const a = new T3.InstancedBufferAttribute(new Float32Array(cap * s), s); a.setUsage(T3.DynamicDrawUsage); q.setAttribute(n, a); } q.instanceCount = 0; return q; };
  const tAt = [['iA', 4], ['iB', 4], ['iC', 4]]; for (let sp = 0; sp < SPC; sp++) { tm.push([0, 1].map(lv => { const g = sp === 0 ? conifer(5, lv) : broad(sp * 17 + 3, lv, sp === 3), m = add(new T3.Mesh(inst(g.build(), trees.length, tAt), mats[0]), lv === 0); m.customDepthMaterial = mats[1]; return m; })); }
  // 遠くの木：本物を1度だけ撮影した絵を、カメラの方へ向けて立てる
  const IW = 256, imp = new T3.WebGLRenderTarget(IW * 5, IW * 2, { generateMipmaps: true, minFilter: T3.LinearMipmapLinearFilter });
  { const sc = new T3.Scene(); for (const c of scene.children) if (c.isHemisphereLight) sc.add(c.clone()); const dl = new T3.DirectionalLight(0xfff1dc, .7); dl.position.copy(sun); sc.add(dl); const cam = new T3.OrthographicCamera(-3.4, 3.4, 11.4, -2.2 + 0, .1, 60); cam.position.set(24, 0, 0); cam.up.set(0, 1, 0); cam.lookAt(0, 0, 0); cam.top = 11.6; cam.bottom = -2; cam.updateProjectionMatrix(); const pr = [renderer.getClearColor(new T3.Color()), renderer.getClearAlpha(), renderer.autoClear, renderer.shadowMap.enabled, renderer.getRenderTarget()]; renderer.shadowMap.enabled = false; renderer.autoClear = false; renderer.setClearColor(0x4a5038, 0); renderer.setRenderTarget(imp); renderer.clear();
    for (let k = 0; k < 5; k++) { const sp = k === 4 ? 0 : k, src = tm[sp][0], g = inst(src.geometry, 1, tAt); g.attributes.iA.array.set([0, 0, 0, .4]); g.attributes.iB.array.set([1, 1, 1, 0]); g.attributes.iC.array.set([1, 1, k === 4 ? 1 : 0, 0]); g.instanceCount = 1; const m = new T3.Mesh(g, mats[0]); m.frustumCulled = false; sc.add(m); imp.viewport.set(k * IW, 0, IW, IW * 2); imp.scissor.set(k * IW, 0, IW, IW * 2); imp.scissorTest = true; renderer.setRenderTarget(imp); renderer.render(sc, cam); sc.remove(m); }
    imp.viewport.set(0, 0, IW * 5, IW * 2); imp.scissorTest = false; renderer.setRenderTarget(pr[4]); renderer.setClearColor(pr[0], pr[1]); renderer.autoClear = pr[2]; renderer.shadowMap.enabled = pr[3]; }
  const bb = (() => { const g = new T3.PlaneGeometry(6.8, 13.6); g.translate(0, 4.8, 0); const q = inst(g, trees.length, tAt), m = new T3.MeshBasicMaterial({ map: imp.texture, alphaTest: .35 }); m.onBeforeCompile = s => { s.uniforms.uCam = uCam; s.vertexShader = 'attribute vec4 iA; attribute vec4 iB; attribute vec4 iC; varying vec3 vT; uniform vec3 uCam;\n' + s.vertexShader.replace('#include <uv_vertex>', 'float k=iC.z>.45&&iB.a<.5?4.:iB.a; vUv=vec2((k+uv.x)/5.,uv.y); vT=iB.rgb;').replace('#include <begin_vertex>', `vec2 bd=normalize(uCam.xz-iA.xz); vec3 transformed=iA.xyz+vec3(bd.y*position.x*iC.x,position.y*iC.y,-bd.x*position.x*iC.x);`); s.fragmentShader = 'varying vec3 vT;\n' + s.fragmentShader.replace('#include <map_fragment>', 'vec4 tx=texture2D(map,vUv); vec2 dx=dFdx(vUv*vec2(1280.,512.)),dy=dFdy(vUv*vec2(1280.,512.)); tx.rgb/=max(tx.a,.05); tx.a*=1.25+max(0.,.5*log2(max(dot(dx,dx),dot(dy,dy))))*.55; tx.rgb*=vT; diffuseColor*=tx;'); }; const r = add(new T3.Mesh(q, m), false); r.receiveShadow = false; return r; })();
  let TL = coarse ? [15, 44] : [27, 78], bucketN = 0;
  function bucketTrees(cam, F) { const n = tm.map(() => [0, 0]); let nb2 = 0; for (const t of trees) { const dx = t.x - cam.x, dz = t.z - cam.z, d = Math.hypot(dx, dz); if (d > 12 && dx * F.x + dz * F.z < d * .1) continue; let m, i; if (d < TL[1]) { const lv = d < TL[0] ? 0 : 1; m = tm[t.sp][lv]; i = n[t.sp][lv]++; } else { m = bb; i = nb2++; } const a = m.geometry.attributes; a.iA.array.set([t.x, t.y, t.z, t.a], i * 4); a.iB.array.set([t.t[0], t.t[1], t.t[2], t.sp], i * 4); a.iC.array.set([t.s, t.h, t.sn, t.ph], i * 4); } const fin = (m, c) => { m.geometry.instanceCount = c; m.visible = c > 0; for (const k of ['iA', 'iB', 'iC']) { const a = m.geometry.attributes[k]; a.updateRange.count = c * 4; a.needsUpdate = true; } }; tm.forEach((p, s) => p.forEach((m, l) => fin(m, n[s][l]))); fin(bb, nb2); }

  /* ================= 観客 ================= */
  const spots = [];
  { const hp = seg('下りヘアピン'), add1 = (s0, s1, side, step, rows, u0) => { for (let r = 0; r < rows; r++) for (let s = s0; s < s1; s += step * (.75 + R() * .9)) { const u = u0 + r * .72 + R() * .3, p = at(s, side * u), nt = nearest(p.x, p.z); if (nt.d < 3.62 || (side > 0 && inPit(s) && u < 6.8)) continue; spots.push({ p, s: wrap(s), side, r }); } };
    const k = coarse ? 2.7 : 1.75; add1(4, 54, 1, 1.0 * k, 2, 4.25); add1(0, 118, -1, 1.15 * k, 2, 4.25); add1(120, 170, -1, 2.6 * k, 1, 4.25); add1(60, 100, 1, 3.4 * k, 1, 7.05); add1(course.stairs[0] - 13, course.stairs[1] + 6, -1, .95 * k, 2, 4.2); add1(course.stairs[0] - 13, course.stairs[1] + 6, 1, 1.05 * k, 2, 4.2); add1(course.barriers[0] - 14, course.barriers[1] + 10, 1, 1.0 * k, 2, 4.2); add1(course.barriers[0] - 14, course.barriers[1] + 10, -1, 1.1 * k, 2, 4.2);
    add1(course.steep[0] + 8, course.steep[1] + 2, 1, 1.5 * k, 1, 3.85); add1(course.steep[0] + 14, course.steep[1], -1, 1.7 * k, 1, 3.85); add1(hp.s0 - 10, hp.s1 + 12, -1, 1.2 * k, 2, 3.95); add1(465, 480, -1, 1.5 * k, 1, 3.95); add1(541, 560, 1, 1.5 * k, 1, 3.95); add1(612, 640, 1, 2.6 * k, 1, 3.9); add1(612, 634, -1, 2.8 * k, 1, 3.9); add1(960, 1010, -1, 5 * k, 1, 3.9); add1(1550, 1580, 1, 4 * k, 1, 3.9); add1(1712, 1750, -1, 3 * k, 1, 3.9); add1(262, 288, 1, 2.6 * k, 1, 3.95);
    SP.booths.forEach((b, i) => { for (const q of [-.6, .7]) { const p = at(48 + i * 4.6 + q, -9.95); spots.push({ p, s: 48, side: -1, r: 0, face: 1 }); } });
    for (const d of [-.75, 1.55]) spots.push({ p: at(course.pitBox + d, 5.72), s: course.pitBox + d, side: 1, r: 0, crew: 1 }); }   // ピットのメカニック2人（受け取る人、渡す人）
  const fans = []; spots.forEach(q => { const p = q.p; p.y = terrY(p.x, p.z); pblob.push([p.x, p.z, .42]); });
  flushBlobs(blobs); const pbm = flushBlobs(pblob);
  const fm = []; let D = null, FL = coarse ? [7, 20, 70] : [12, 34, 120], capF = coarse ? [4, 14] : [10, 34];
  async function loadFans(url) {
    const buf = await unpack(url), dv = new DataView(buf), hl = dv.getUint32(4, true); D = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, hl))); const B = 8 + hl, NB = D.bones, NP = D.poses.length * 2, NC = D.chars.length;
    const pt = new Float32Array(NB * 3 * NP * NC * 4); D.chars.forEach((c, i) => pt.set(new Float32Array(buf.slice(B + c.pose, B + c.pose + NP * NB * 48)), i * NP * NB * 12)); const tPose = new T3.DataTexture(pt, NB * 3, NP * NC, T3.RGBAFormat, T3.FloatType); tPose.needsUpdate = true;
    const NPAL = 64, pal = new Uint8Array(32 * NPAL * 4), S = {}; D.slots.forEach((s, i) => S[s] = i);
    for (let i = 0; i < NPAL; i++) { const kid = i % 4 === 3, j = pick(R, kid ? KJ : JACK), hat = pick(R, HATC), sk = pick(R, SKIN), put = (s, h, k) => { const c = hex(h), o1 = (i * 32 + S[s]) * 4; for (let e = 0; e < 3; e++) pal[o1 + e] = clamp(Math.round(c[e] * 255 * (k || 1)), 0, 255); pal[o1 + 3] = 255; }, hr = pick(R, HAIR); put('skin', sk); put('lip', sk, .80); pal[(i * 32 + S.lip) * 4 + 1] *= .82; put('brow', hr, 1.1); put('eyew', 0xe9e6e2); put('iris', 0x1c120d); put('hair', hr); put('jac', j); put('jac2', R() < .5 ? 0x17171a : j, .85); put('pants', pick(R, PANT)); put('shoe', pick(R, [0x2a2a2d, 0x5a4030, 0xd9d6cf, 0x3a4a6a])); put('sole', R() < .5 ? 0xe5e2da : 0x1a1a1c); put('hat', hat); put('hat2', R() < .6 ? hat : pick(R, HATC), R() < .5 ? 1 : .8); put('scarf', pick(R, HATC)); if (R() < .55) put('hand', pick(R, [0x1a1a1d, 0x3a2f2a, 0x7a1f1f, 0x2a3a5a])); else put('hand', sk); put('brass', 0xd9a441); put('black', 0x101113); put('paper', 0xf0ede4); put('glass', 0x33404a); put('inner', j, .35); }
    const tPal = new T3.DataTexture(pal, 32, NPAL, T3.RGBAFormat); tPal.needsUpdate = true; const gl = fanGLSL(NB, NP);
    D.chars.forEach((c, ci) => { const u = { tPose: { value: tPose }, tPal: { value: tPal }, uHead: { value: V3(...c.head) } }, mk = depth => { const m = depth ? new T3.MeshDepthMaterial({ depthPacking: T3.RGBADepthPacking }) : new T3.MeshLambertMaterial(); m.customProgramCacheKey = () => 'fan' + ci + depth; m.onBeforeCompile = s => { Object.assign(s.uniforms, u); s.vertexShader = gl + '\n' + s.vertexShader; if (depth) { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed,fn; fan(transformed,fn);'); return; } s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', 'vec3 fp,objectNormal; fan(fp,objectNormal);').replace('#include <begin_vertex>', 'vec3 transformed=fp;');
        s.fragmentShader = 'varying vec3 vR; varying float vSl; varying vec3 vCol; varying float vAo;\n' + s.fragmentShader.replace('#include <map_fragment>', `vec3 fc=vCol; float ar=atan(vR.z,vR.x-${f1(c.head[0])});
  if(abs(vSl-${f1(S.jac)})<.5){ if(vR.x>${f1(c.head[0] - .02)}&&abs(vR.z)<.0055&&vR.y<${f1(c.h * .86)})fc*=.42; else if(vR.x>${f1(c.head[0] - .02)}&&abs(vR.z)<.012)fc*=.86; }
  else if(abs(vSl-${f1(S.hat)})<.5||abs(vSl-${f1(S.hat2)})<.5)fc*=.90+.13*sin(ar*62.)*step(vR.y,${f1(c.h * 1.06)});
  else if(abs(vSl-${f1(S.scarf)})<.5)fc*=.86+.14*sin(vR.y*420.)*sin(ar*30.);
  else if(abs(vSl-${f1(S.hair)})<.5)fc*=.9+.35*pow(.5+.5*sin(ar*38.+vR.y*22.),3.);
  else if(abs(vSl-${f1(S.skin)})<.5&&vR.y>${f1(c.head[1])}){ vec3 ck=vec3(vR.x,vR.y-${f1(c.head[1] + .008 * c.u)},abs(vR.z)-${f1(.040 * c.u)}); fc=mix(fc,fc*vec3(1.03,.80,.76),smoothstep(${f1(.034 * c.u)},0.,length(ck.yz))*.75); }
  diffuseColor.rgb*=fc*(.30+.78*vAo);`); }; return m; };
      const mat = mk(false), dep = mk(true); fm.push(c.lods.map((l, lv) => { const g = new T3.InstancedBufferGeometry(), sl = (A, o1, n) => new A(buf.slice(B + o1, B + o1 + n * A.BYTES_PER_ELEMENT)); g.setIndex(new T3.BufferAttribute(sl(Uint16Array, l.i, l.ni), 1)); const p = sl(Int16Array, l.p, l.nv * 4); g.setAttribute('aP', new T3.BufferAttribute(p, 4)); g.setAttribute('position', g.attributes.aP); g.setAttribute('aN', new T3.BufferAttribute(sl(Int8Array, l.n, l.nv * 4), 4)); g.setAttribute('aJ', new T3.BufferAttribute(sl(Uint8Array, l.j, l.nv * 4), 4)); g.setAttribute('aW', new T3.BufferAttribute(sl(Uint8Array, l.w, l.nv * 4), 4, true)); for (const n of ['iA', 'iB', 'iC']) { const a = new T3.InstancedBufferAttribute(new Float32Array(spots.length * 4), 4); a.setUsage(T3.DynamicDrawUsage); g.setAttribute(n, a); } g.instanceCount = 0; const m = add(new T3.Mesh(g, mat), lv < 2); m.customDepthMaterial = dep; return m; })); });
    const PI = n => D.poses.indexOf(n) * 2, P = D.parts, acts = ['clap', 'clap', 'clap', 'cheer', 'cheer', 'bell', 'bell', 'phone', 'shout', 'wave', 'cup', 'pocket'], hz = { clap: 2.7, cheer: 1.5, bell: 2.4, phone: .16, shout: .8, wave: 1.4, cup: .13, pocket: .17, hold: .2 };
    for (const q of spots) { const r = q.crew ? .1 : R(), ci = r < .32 ? 0 : r < .62 ? 1 : r < .87 ? 2 : 3; let act = q.face ? 'cup' : pick(R, acts); if (ci === 3 && act === 'shout') act = 'cheer'; if (q.crew) act = 'hold'; const aim = q.crew ? at(q.s, 0) : at(q.s - 2 + (R() - .5) * 5, q.face ? -20 : 0), yaw = Math.atan2(-(aim.z - q.p.z), aim.x - q.p.x) + (R() - .5) * .3; let mask = 1; const h = R(); if (h < (ci === 3 ? .75 : .42)) mask |= 1 << P.beanie | 1 << P.hairhat; else if (h < (ci === 1 ? .48 : .68)) mask |= 1 << P.cap | 1 << P.hairhat; else mask |= 1 << P.hair; if (R() < (ci === 1 ? .45 : .2) && ci !== 2) mask |= 1 << P.scarf; for (const e of ['bell', 'phone', 'cup']) if (act === e) mask |= 1 << P[e]; fans.push({ p: q.p, yaw, ci, act, mask, pal: Math.floor(R() * 16) * 4 + ci, sc: .95 + R() * .1, ph: R() * TAU, hz: hz[act] * (.85 + R() * .3), base: ci * NP, A: PI(act), live: false, ramp: 0, look: 0, nz: R() }); }
    api.fans = fans;
  }
  const order = []; let hidden = false;
  api.setPeople = on => { hidden = !on; pbm.visible = on; };   // 試走では、観客を全員けす
  function updateFans(dt, cam, F, riders) {
    if (!fm.length) return; if (hidden) { fm.forEach(p => p.forEach(m => { m.visible = false; })); return; } order.length = 0; for (const f of fans) { const dx = f.p.x - cam.x, dy = f.p.y - cam.y, dz = f.p.z - cam.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz); f.d = d; f.vis = d < FL[2] && !(d > 4 && dx * F.x + dz * F.z < d * .05); if (f.vis || d < 60) order.push(f); }
    order.sort((a, b) => a.d - b.d); const n = fm.map(() => [0, 0, 0]); let c0 = 0, c1 = 0;
    for (const f of order) { // 選手が近づくと応援を始め、行きすぎると休む
      let near = f.d < 34 + f.nz * 14; if (!near && riders) for (const r of riders) { const a = r.x - f.p.x, b = r.z - f.p.z; if (a * a + b * b < 500) { near = true; break; } }
      f.ph += dt * f.hz * TAU; const s = .5 - .5 * Math.cos(f.ph); let a = f.base, b = f.base + 1, t = s;
      if (f.act === 'hold') { a = f.base + f.A; b = a + 1; } else if (f.act !== 'pocket') { if (f.live) { if (f.ramp < 1) { f.ramp = Math.min(1, f.ramp + dt * 2.4); a = f.base; b = f.base + f.A; t = f.ramp * f.ramp * (3 - 2 * f.ramp); if (f.ramp >= 1) f.ph = 0; } else { a = f.base + f.A; b = a + 1; t = f.act === 'clap' ? Math.pow(s, .7) : s; if (!near && s < .12) f.live = false; } } else if (f.ramp > 0) { f.ramp = Math.max(0, f.ramp - dt * 1.8); a = f.base; b = f.base + f.A; t = f.ramp * f.ramp * (3 - 2 * f.ramp); if (f.ramp <= 0) { f.ph = 0; f.hz = .17; } } else { f.hz = .17; if (near && s < .2) { f.live = true; f.hz = (hz2[f.act]) * (.85 + f.nz * .3); } } }
      if (!f.vis) continue; const tx = cam.x + F.x * 5 - f.p.x, tz = cam.z + F.z * 5 - f.p.z; let ang = Math.atan2(-tz, tx) - f.yaw; ang = Math.atan2(Math.sin(ang), Math.cos(ang)); if (f.d > 42 || Math.abs(ang) > 1.9) ang = 0; ang = clamp(ang, -1.05, 1.05); f.look += (ang - f.look) * Math.min(1, dt * 4);
      let lv = f.d < FL[0] ? 0 : f.d < FL[1] ? 1 : 2; if (lv === 0 && c0 >= capF[0]) lv = 1; if (lv === 1 && c1 >= capF[1]) lv = 2; if (lv === 0) c0++; else if (lv === 1) c1++;
      const m = fm[f.ci][lv], i = n[f.ci][lv]++, g = m.geometry.attributes, A = g.iA.array, B = g.iB.array, C = g.iC.array, k = i * 4; A[k] = f.p.x; A[k + 1] = f.p.y; A[k + 2] = f.p.z; A[k + 3] = f.yaw; B[k] = a; B[k + 1] = b; B[k + 2] = t; B[k + 3] = f.look; C[k] = f.mask; C[k + 1] = f.pal; C[k + 2] = f.sc; }
    fm.forEach((p, c) => p.forEach((m, l) => { const q = n[c][l]; m.geometry.instanceCount = q; m.visible = q > 0; for (const k of ['iA', 'iB', 'iC']) { const a = m.geometry.attributes[k]; a.updateRange.count = q * 4; a.needsUpdate = true; } })); }
  const hz2 = { clap: 2.7, cheer: 1.5, bell: 2.4, phone: .16, shout: .8, wave: 1.4, cup: .13 };

  let time = 0; const F = V3(0, 0, 0);
  api.update = (dt, camera, riders) => { time += dt; flagU.uT.value = treeU.uT.value = time; uCam.value.copy(camera.position); camera.getWorldDirection(F); F.y = 0; F.normalize(); if (bucketN-- <= 0) { bucketTrees(camera.position, F); bucketN = 5; for (const [m, c] of tufts) { const x = c.x - camera.position.x, z = c.z - camera.position.z; m.visible = x * x + z * z < TR * TR; } } updateFans(dt, camera.position, F, riders); };
  // 重いときに軽くする（0〜3）
  api.setQuality = q => { const k = [1, .72, .5, .34, .24][q] || 1; TL = (coarse ? [15, 44] : [27, 78]).map(v => v * k); TR = (coarse ? 42 : 66) * k; FL = coarse ? [7 * k, 20 * k, 70 * (.6 + .4 * k)] : [12 * k, 34 * k, 120 * (.6 + .4 * k)]; bucketN = 0; };
  api.loadFans = loadFans; api.trees = trees; api.count = () => ({ fans: fans.length, trees: trees.length, flags: flagAt.length, fences: fenceAt.length, bannerTris: ban.i.length / 3 });
  return api;
}
G.CXVenue = { build };
})(typeof window !== 'undefined' ? window : globalThis);
