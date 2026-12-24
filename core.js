/* core.js — シクロクロス：コース・物理・メカ・AI（描画なし）
   ブラウザでは window.CX、Node では globalThis.CX として使う。 */
(function (G) {
'use strict';
const CX = {};
const TAU = Math.PI * 2, D2R = Math.PI / 180;
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const rnd = (a, b) => a + Math.random() * (b - a);
CX.clamp = clamp;

/* ---------------- 路面 ----------------
   crr: 転がり抵抗 / grip: グリップ / dmg: 1mあたりのメカダメージ倍率
   slip: スリップしやすさ / injury: 転倒時の負傷倍率 / rut: 轍ができる / drain: 体力の追加消耗(毎秒) */
const SURF = {
  asphalt: { name: 'アスファルト', crr: 0.008, grip: 1.00, dmg: 0.5, slip: 0.0004, injury: 3.0, rut: false, drain: 0,    col: [92, 94, 98] },
  dirt:    { name: '土',           crr: 0.035, grip: 0.85, dmg: 1.0, slip: 0.0007, injury: 1.0, rut: false, drain: 0,    col: [128, 94, 60] },
  mud:     { name: '泥',           crr: 0.068, grip: 0.55, dmg: 1.6, slip: 0.0024, injury: 0.8, rut: true,  drain: 0.80, col: [78, 58, 38] },
  snow:    { name: '雪',           crr: 0.100, grip: 0.42, dmg: 1.0, slip: 0.0034, injury: 0.8, rut: true,  drain: 1.00, col: [236, 240, 246] },
  sand:    { name: '砂',           crr: 0.110, grip: 0.70, dmg: 1.3, slip: 0.0012, injury: 0.7, rut: true,  drain: 1.30, col: [216, 192, 142] },
};
CX.SURF = SURF;

/* ---------------- メカ（自転車） ----------------
   weight: kg / carry: 担ぎやすさ1〜5 / trouble: メカダメージのたまりやすさ倍率
   aero: 空気抵抗の倍率（小さいほど速い、時速15km以上で効く） / road: オンロードでの推進力倍率 */
CX.TIERS = { high: 'フラッグシップ', mid: 'ミドルグレード', low: 'エントリー' };
CX.BIKES = [
  { id: 'h_aero',    tier: 'high', name: 'カザキリ AERO',            price: 1180000, weight: 7.6,  carry: 3, trouble: 1.00, aero: 0.95, road: 1.06, desc: '空力重視。舗装路と高速区間で伸びる' },
  { id: 'h_feather', tier: 'high', name: 'ハネカル LIGHT',           price: 1280000, weight: 6.9,  carry: 5, trouble: 1.15, aero: 1.00, road: 1.00, desc: '最軽量。担ぎとバニーホップに強いが繊細' },
  { id: 'h_mud',     tier: 'high', name: 'ドロヌケ MUD',             price: 1220000, weight: 7.8,  carry: 4, trouble: 0.75, aero: 1.01, road: 0.97, desc: '泥はけが良く、メカトラに強い' },
  { id: 'm_road',    tier: 'mid',  name: 'ミチナリ ROAD',            price: 520000,  weight: 8.8,  carry: 2, trouble: 1.05, aero: 0.97, road: 1.05, desc: '舗装路寄り。担ぎにくい' },
  { id: 'm_all',     tier: 'mid',  name: 'バンノー CROSS',           price: 460000,  weight: 8.6,  carry: 3, trouble: 0.95, aero: 1.00, road: 1.00, desc: 'クセのない万能型' },
  { id: 'm_carry',   tier: 'mid',  name: 'カタノセ CARRY',           price: 490000,  weight: 8.9,  carry: 5, trouble: 1.00, aero: 1.02, road: 0.98, desc: '肩に乗せやすい。担ぐ区間が多いコース向け' },
  { id: 'l_start',   tier: 'low',  name: 'ハジメノ ONE',             price: 120000,  weight: 10.4, carry: 3, trouble: 1.10, aero: 1.00, road: 1.00, desc: '最初の1台。重いが素直' },
  { id: 'l_tough',   tier: 'low',  name: 'ガンジョー TOUGH',          price: 180000,  weight: 11.0, carry: 2, trouble: 0.80, aero: 1.03, road: 0.97, desc: 'とにかく壊れにくい。そのぶん重い' },
  { id: 'l_city',    tier: 'low',  name: 'マチナカ CITY',            price: 200000,  weight: 10.2, carry: 2, trouble: 1.20, aero: 0.98, road: 1.05, desc: '舗装路は速いが壊れやすい' },
];
CX.bikeById = id => CX.BIKES.find(b => b.id === id) || CX.BIKES[6];

/* ---------------- 選手の能力 → 数値 ---------------- */
CX.derive = function (st, bike) {
  return {
    psus: 320 + 1.0 * st.sta,                     // 持続できる出力(W)：能力30で350W、100で420W
    psprint: 750 + 6 * st.spr,                    // スプリント出力(W) = 最高速度：能力30で930W、100で1350W
    fcap: 260 + 2.4 * st.str,                     // 最大推進力(N)
    accMul: 0.75 + 0.005 * st.str,                // 加速の倍率（筋力）
    crashMul: 1.4 - 0.008 * st.core,              // 転倒しやすさ
    hopBase: clamp(0.40 + 0.0065 * st.tech - (bike.weight - 8) * 0.04, 0.05, 0.97),
    assist: 0.2 + 0.008 * st.tech,                // 轍のアシスト
    smax: 100 * (0.7 + 0.006 * st.sta),           // 最大スタミナ
    mountT: 1.0 - 0.005 * st.tech,
    dismountT: 0.9 - 0.004 * st.tech,
  };
};

/* ---------------- メカトラ発生率 ----------------
   ダメージD（1周でおよそ300たまる）に対して、毎秒の発生率 = H0 × e^(D/TAU_D) */
CX.H0 = 1.94e-7; CX.TAU_D = 65; CX.DMG_PER_LAP = 309;
CX.troubleRate = d => Math.min(0.02, CX.H0 * Math.exp(d / CX.TAU_D));

/* ---------------- コース ---------------- */
CX.buildCourse = function () {
  const segs = [
    { key: 'A', name: 'スタート・ピット', surf: 'asphalt', len: 0, turn: 0, grade: 0 },
    { name: '1コーナー', surf: 'dirt', len: 35, turn: 90 },
    { name: 'S字', surf: 'dirt', len: 52, turn: -60 },
    { name: 'S字', surf: 'dirt', len: 52, turn: 60 },
    { name: '芝の直線', surf: 'dirt', len: 66, turn: 0 },
    { name: 'ヘアピン', surf: 'dirt', len: 20, turn: 180 },
    { name: 'つづら折り', surf: 'dirt', len: 59, turn: 0 },
    { name: 'ヘアピン', surf: 'dirt', len: 20, turn: -180 },
    { name: '芝の直線', surf: 'dirt', len: 52, turn: 0 },
    { name: '砂浜', surf: 'sand', len: 106, turn: 25 },
    { name: '砂浜', surf: 'sand', len: 106, turn: -25 },
    { name: 'コーナー', surf: 'dirt', len: 38, turn: 90 },
    { name: 'バリア', surf: 'dirt', len: 76, turn: 0, barriers: [32, 38] },
    { name: '泥', surf: 'mud', len: 78, turn: 30 },
    { name: '泥', surf: 'mud', len: 78, turn: -60 },
    { name: '泥', surf: 'mud', len: 78, turn: 30 },
    { name: '激坂', surf: 'dirt', len: 70, turn: 0, grade: 0.18, steep: true },
    { name: '丘の上', surf: 'dirt', len: 40, turn: 90 },
    { name: '下り', surf: 'dirt', len: 66, turn: -60, grade: -0.10 },
    { name: '下りヘアピン', surf: 'dirt', len: 24, turn: 170, grade: -0.06 },
    { name: '下り', surf: 'dirt', len: 66, turn: -100, grade: -0.08 },
    { name: '階段', surf: 'dirt', len: 19, turn: 0, grade: 0.25, stairs: true },
    { name: '雪原', surf: 'snow', len: 104, turn: 35, grade: -0.02 },
    { name: '雪原', surf: 'snow', len: 104, turn: -35, grade: -0.02 },
    { key: 'B', name: '林道', surf: 'dirt', len: 0, turn: 0, grade: 0 },
    { key: 'C', name: '最終コーナー', surf: 'dirt', len: 47, turn: 0 },
  ];
  // 最後のコーナーで向きを一周分（360°）にそろえる
  const C = segs.find(s => s.key === 'C');
  C.turn = 360 - segs.reduce((a, s) => a + (s === C ? 0 : s.turn), 0);
  const disp = (len, turn, h) => {
    const t = turn * D2R;
    if (Math.abs(t) < 1e-9) return [len * Math.cos(h), len * Math.sin(h)];
    const r = len / t;
    return [r * (Math.sin(h + t) - Math.sin(h)), r * (Math.cos(h) - Math.cos(h + t))];
  };
  // 閉じるように、直線AとBの長さを解く
  let h = 0, ex = 0, ey = 0, hA = 0, hB = 0;
  for (const s of segs) {
    if (s.key === 'A') hA = h;
    if (s.key === 'B') hB = h;
    if (!s.key || s.key === 'C') { const d = disp(s.len, s.turn, h); ex += d[0]; ey += d[1]; }
    h += s.turn * D2R;
  }
  const ax = Math.cos(hA), ay = Math.sin(hA), bx = Math.cos(hB), by = Math.sin(hB);
  const det = ax * by - ay * bx;
  const A = (-ex * by + ey * bx) / det, B = (-ax * ey + ay * ex) / det;
  segs.find(s => s.key === 'A').len = A;
  segs.find(s => s.key === 'B').len = B;
  // 林道の勾配で標高を閉じる
  const rise = segs.reduce((a, s) => a + (s.grade || 0) * s.len, 0);
  const Bs = segs.find(s => s.key === 'B'); Bs.grade = -rise / Bs.len;

  // 0.5m刻みでサンプル
  const DS = 0.5;
  let L = 0; for (const s of segs) { s.s0 = L; L += s.len; s.s1 = L; }
  const N = Math.ceil(L / DS);
  const X = new Float32Array(N), Y = new Float32Array(N), H = new Float32Array(N), E = new Float32Array(N), K = new Float32Array(N);
  const SI = new Uint8Array(N);
  let si = 0, x = 0, y = 0, hh = 0, el = 0, segStartX = 0, segStartY = 0, segStartH = 0, segStartE = 0;
  for (let i = 0; i < N; i++) {
    const s = i * DS;
    while (si < segs.length - 1 && s >= segs[si].s1) {
      const g = segs[si]; const d = disp(g.len, g.turn, segStartH);
      segStartX += d[0]; segStartY += d[1]; segStartE += (g.grade || 0) * g.len; segStartH += g.turn * D2R; si++;
    }
    const g = segs[si], ls = s - g.s0;
    const d = disp(ls, g.turn * ls / g.len, segStartH);
    X[i] = segStartX + d[0]; Y[i] = segStartY + d[1];
    H[i] = segStartH + g.turn * D2R * ls / g.len;
    E[i] = segStartE + (g.grade || 0) * ls;
    K[i] = g.turn * D2R / g.len; SI[i] = si;
  }
  const course = { segs, L, N, DS, X, Y, H, E, K, SI, A, B, width: 6, half: 3 };
  course.dmgPerM = CX.DMG_PER_LAP / segs.reduce((a, g) => a + g.len * SURF[g.surf].dmg, 0);
  // 障害・区間
  course.barriers = [];
  for (const g of segs) if (g.barriers) for (const b of g.barriers) course.barriers.push(g.s0 + b);
  const st = segs.find(g => g.stairs), sp = segs.find(g => g.steep);
  course.stairs = [st.s0, st.s1];
  course.steep = [sp.s0, sp.s1];
  course.lineS = 30;                       // スタート・フィニッシュライン
  course.pit = [course.lineS + 40, course.lineS + 130]; // ピットレーン
  course.pitBox = course.lineS + 85;
  course.sample = function (s) {
    s = ((s % L) + L) % L;
    const f = s / DS; let i = Math.floor(f); const t = f - i; i = i % N; const j = (i + 1) % N;
    const g = segs[SI[i]];
    let dh = H[j] - H[i]; if (j === 0) dh = 0;
    return {
      s, x: X[i] + (X[j] - X[i]) * t, y: Y[i] + (Y[j] - Y[i]) * t, h: H[i] + dh * t,
      e: j === 0 ? E[i] : E[i] + (E[j] - E[i]) * t, k: K[i], surf: g.surf, seg: g,
      grade: g.grade || 0, stairs: !!g.stairs, steep: !!g.steep,
    };
  };
  course.world = function (s, u) { // 2D座標 + 標高（uは右が+）
    const p = course.sample(s);
    return { x: p.x + u * Math.sin(p.h), y: p.y - u * Math.cos(p.h), e: p.e, h: p.h, p };
  };
  course.surfAt = s => segs[SI[Math.floor((((s % L) + L) % L) / DS) % N]].surf;
  return course;
};

/* ---------------- 轍（わだち） ----------------
   進行方向0.5m × 横0.25m の格子に深さ(0〜1)を持つ */
CX.Ruts = function (course) {
  const NU = 24, NS = course.N, D = new Float32Array(NS * NU);
  const rutable = new Uint8Array(NS);
  for (let i = 0; i < NS; i++) rutable[i] = SURF[course.segs[course.SI[i]].surf].rut ? 1 : 0;
  const R = { NU, NS, D, rutable, dirty: true, dirtyLo: 0, dirtyHi: NS - 1 };
  const col = u => (u + 3) / 0.25 - 0.5;
  R.depth = function (s, u) {
    const i = Math.floor((((s % course.L) + course.L) % course.L) / course.DS) % NS;
    if (!rutable[i]) return 0;
    const c = col(u); const c0 = Math.floor(c), t = c - c0;
    const a = c0 >= 0 && c0 < NU ? D[i * NU + c0] : 0, b = c0 + 1 >= 0 && c0 + 1 < NU ? D[i * NU + c0 + 1] : 0;
    return a + (b - a) * t;
  };
  R.add = function (i, u, amt) {
    i = ((i % NS) + NS) % NS;
    if (!rutable[i]) return;
    const c = Math.round(col(u));
    for (let k = -1; k <= 1; k++) {
      const cc = c + k; if (cc < 0 || cc >= NU) continue;
      const a = k === 0 ? amt : amt * 0.4, o = i * NU + cc;
      D[o] = Math.min(1, D[o] + a * (1 - D[o] * 0.5));
    }
    if (!R.dirty) { R.dirty = true; R.dirtyLo = i; R.dirtyHi = i; }
    else { if (i < R.dirtyLo) R.dirtyLo = i; if (i > R.dirtyHi) R.dirtyHi = i; }
  };
  // 試走でできた浅い轍を2本
  R.seed = function () {
    for (let i = 0; i < NS; i++) {
      if (!rutable[i]) continue;
      const s = i * course.DS;
      const u1 = -0.9 + 0.5 * Math.sin(s * 0.05), u2 = 1.1 + 0.4 * Math.sin(s * 0.037 + 1);
      for (let n = 0; n < 4; n++) { R.add(i, u1, 0.09); R.add(i, u2, 0.07); }
    }
  };
  return R;
};

/* ---------------- 選手 ---------------- */
let RID = 0;
CX.makeRider = function (o) {
  const bikes = o.bikes.map(id => CX.bikeById(id));
  const R = {
    id: o.id || ('r' + (RID++)), name: o.name, isPlayer: !!o.isPlayer, remote: !!o.remote,
    st: o.stats, bikes, bikeIdx: 0, bike: bikes[0], color: o.color || 0x3366ff,
    dist: o.dist || 0, pos: 0, u: o.u || 0, vu: 0, v: 0, elev: 0,
    state: 'ride', timer: 0, sta: 0, injury: 0, dmg: 0,
    tr: { flat: 0, chain: false, shift: false }, chainFix: 0,
    effort: 'normal', P: 0, rutD: 0, prevRutD: 0, surf: 'asphalt',
    pitReq: false, inPit: false, pitFree: false, pitDone: false, finishTime: 0, rank: 0, lapTimes: [], lapStart: 0,
    hopOk: true, airT: 0, lowV: 0, crashes: 0, troubles: 0, pits: 0, carryOn: false,
    ai: o.ai || null, msg: '', lastCell: -1, line: o.line || 0, passT: 0, passU: 0, draft: 1,
  };
  CX.setBike(R, 0);
  R.sta = R.d.smax;
  return R;
};
CX.setBike = function (R, idx) {
  R.bikeIdx = idx; R.bike = R.bikes[idx]; R.d = CX.derive(R.st, R.bike);
};

/* ---------------- レース ---------------- */
CX.Race = function (course, opts) {
  const race = {
    course, laps: opts.laps || 3, t: 0, riders: [], ruts: CX.Ruts(course), events: [], started: false,
    finishDist: course.lineS + (opts.laps || 3) * course.L, online: !!opts.online, trial: !!opts.trial, finishedCount: 0,
  };
  race.ruts.seed();
  race.add = R => { race.riders.push(R); return R; };
  race.log = (R, text, kind) => { race.events.push({ t: race.t, id: R.id, text, kind: kind || 'info', player: R.isPlayer }); if (race.events.length > 200) race.events.shift(); };
  race.lap = R => clamp(Math.floor((R.dist - course.lineS) / course.L) + 1, 1, race.laps);
  race.step = function (dt, input) {
    race.t += dt;
    const rs = race.riders;
    for (const R of rs) R.pos = ((R.dist % course.L) + course.L) % course.L;
    for (const R of rs) {
      if (R.remote || R.puppet || R.state === 'done' || R.state === 'dnf') continue;
      const ctl = R.isPlayer ? input : CX.ai(R, race);
      stepRider(R, race, dt, ctl || {});
    }
    // 轍
    for (const R of rs) {
      if (R.state === 'done' || R.state === 'dnf' || R.inPit) continue;
      const cell = Math.floor(R.dist / course.DS);
      if (R.lastCell < 0) { R.lastCell = cell; continue; }
      if (cell !== R.lastCell) {
        const n = Math.min(8, cell - R.lastCell);
        const amt = (R.state === 'carry' ? 0.025 : 0.06);
        for (let k = 1; k <= n; k++) race.ruts.add(R.lastCell + k, R.u, amt);
        R.lastCell = cell;
      }
    }
    // 順位
    const order = rs.slice().sort((a, b) => {
      const fa = a.state === 'done', fb = b.state === 'done';
      if (fa && fb) return a.finishTime - b.finishTime;
      if (fa !== fb) return fa ? -1 : 1;
      const da = a.state === 'dnf', db = b.state === 'dnf';
      if (da !== db) return da ? 1 : -1;
      return b.dist - a.dist;
    });
    order.forEach((R, i) => R.rank = i + 1);
    race.order = order;
  };

  function neighbors(R) {
    const L = course.L; let ahead = null, aheadD = 1e9; let draft = 1, keep = 1, lead = 1; const side = [];
    for (const A of race.riders) {
      if (A === R || A.ghost || A.state === 'done' || A.state === 'dnf' || A.inPit !== R.inPit) continue;
      let ds = A.pos - R.pos; if (ds > L / 2) ds -= L; if (ds < -L / 2) ds += L;
      const du = A.u - R.u;
      if (ds > 0 && ds < 6 && Math.abs(du) < 0.7 && ds < aheadD) { ahead = A; aheadD = ds; }
      // 前の選手の風よけ：真後ろ0.5mで約38%減、2mで約26%、5mで約12%、10mで約4%。横に0.5mずれると約3割の効果
      if (ds > 0.3 && ds < 12 && (A.state === 'ride' || A.state === 'air') && A.v > 3) keep *= 1 - 0.38 * Math.exp(-(ds - 0.5) / 4) * Math.exp(-(du / 0.45) * (du / 0.45));
      // すぐ後ろに選手がいると、先頭も少しだけ楽になる（約3%）
      if (ds < -0.3 && ds > -1.2 && Math.abs(du) < 0.5) lead = 0.97;
      if (Math.abs(ds) < 1.5 && Math.abs(du) < 0.45) side.push([A, du]);
    }
    draft = Math.max(0.45, keep) * lead;   // 集団の中でも最大55%減まで
    return { ahead, aheadD, draft, side };
  }

  function crash(R, reason, heavy) {
    if (R.state === 'crashed' || R.state === 'done' || R.state === 'dnf') return;
    const surf = SURF[R.surf] || SURF.dirt;
    heavy = heavy || R.v > 10 || Math.random() < 0.2;
    const wasCarry = R.state === 'carry' || R.state === 'dismount';
    R.state = 'crashed'; R.timer = heavy ? 4.6 : 2.4; R.after = wasCarry ? 'carry' : 'ride';
    const inj = 1.4 * (heavy ? 16 : 7) * surf.injury * (1 - 0.004 * R.st.core) * (0.6 + 0.8 * Math.random()) * (0.6 + R.v / 16);
    R.injury = Math.min(100, R.injury + inj);
    R.sta = Math.max(0, R.sta - (heavy ? 12 : 5));
    R.dmg += heavy ? 25 : 12;
    R.crashes++;
    R.vu = 0;
    const dnfP = Math.pow(R.injury / 100, 2) * (R.surf === 'asphalt' ? 0.6 : 0.2);
    race.log(R, heavy ? '大きく転倒！' : '転倒！', 'crash');
    if (race.trial) { R.injury = Math.min(30, R.injury); return; }   // 試走は、けがで中断しない
    if (R.injury >= 100 || Math.random() < dnfP) {
      R.state = 'dnf'; R.v = 0; R.dnfAt = race.t;
      race.log(R, 'けがでレース中断', 'dnf');
    }
  }
  race.crash = crash;

  function trouble(R) {
    const opts = [];
    if (!R.tr.flat) opts.push('flat');
    if (!R.tr.chain) opts.push('chain');
    if (!R.tr.shift) opts.push('shift');
    if (!opts.length) return;
    const k = opts[Math.floor(Math.random() * opts.length)];
    R.troubles++;
    if (k === 'flat') { R.tr.flat = 0.3; race.log(R, 'パンク！', 'mech'); }
    if (k === 'chain') { R.tr.chain = true; R.chainFix = 0; R.chainT = rnd(4, 6); race.log(R, 'チェーンが外れた！', 'mech'); }
    if (k === 'shift') { R.tr.shift = true; race.log(R, '変速トラブル！', 'mech'); }
  }

  function inRange(pos, a, b) { return pos >= a && pos < b; }
  function nextBarrier(pos) {
    let best = null, bd = 1e9;
    for (const b of course.barriers) { let d = b - pos; if (d < -course.L / 2) d += course.L; if (d >= -0.5 && d < bd) { bd = d; best = b; } }
    return { b: best, d: bd };
  }
  race.nextBarrier = nextBarrier;

  function stepRider(R, race, dt, ctl) {
    const d = R.d, w = R.bike.weight, m = 68 + w, g = 9.81;
    const smp = course.sample(R.pos);
    const surf = SURF[smp.surf];
    R.surf = smp.surf; R.elev = smp.e;
    const onStairs = inRange(R.pos, course.stairs[0], course.stairs[1]);
    const onSteep = inRange(R.pos, course.steep[0], course.steep[1]);
    const nb = neighbors(R);
    R.draft = nb.draft;
    const prevPos = R.pos;

    // 入力（エッジ）
    if (ctl.pit) { R.pitReq = !R.pitReq; race.log(R, R.pitReq ? 'pit-on' : 'pit-off', 'quiet'); }
    if (ctl.fix && R.tr.chain) { R.chainFix++; if (R.chainFix >= 6) { R.tr.chain = false; race.log(R, 'chain-fixed', 'quiet'); } }
    if (R.tr.chain && !R.isPlayer) { R.chainT -= dt; if (R.chainT <= 0) R.tr.chain = false; }

    // メカトラの抽選（完全ランダム・ダメージで指数的に上がる）
    if (R.state !== 'crashed' && !R.inPit && Math.random() < CX.troubleRate(R.dmg) * dt) trouble(R);
    if (R.tr.flat) R.tr.flat = Math.min(1, R.tr.flat + dt / 70);

    // 状態ごと
    if (R.state === 'crashed') {
      R.v = Math.max(0, R.v - 9 * dt); R.timer -= dt;
      if (R.timer <= 0) { R.state = R.after; R.v = 0; if (onStairs) R.state = 'carry'; }
    } else if (R.state === 'dismount') {
      R.timer -= dt; R.v += (runTarget() - R.v) * Math.min(1, 3 * dt);
      if (R.timer <= 0) R.state = 'carry';
    } else if (R.state === 'mount') {
      R.timer -= dt; R.v = Math.max(R.v, 0) * (1 - 0.2 * dt);
      if (R.timer <= 0) R.state = 'ride';
    }

    if (R.inPit) { /* ピットの中では、乗り降りは自動 */ }
    else if ((ctl.carry) && (R.state === 'ride' || R.state === 'air')) { if (R.state === 'ride') { R.state = 'dismount'; R.timer = d.dismountT; } }
    else if (ctl.carry && R.state === 'carry' && !onStairs) { R.state = 'mount'; R.timer = d.mountT; }

    function runTarget() {
      let base = 4.2;   // 歩かずに走る。階段もかけ上がる
      if (onStairs) base = 2.5; else if (onSteep) base = 2.4; else if (surf.rut) base = 3.7;
      const nb2 = nextBarrier(R.pos); if (nb2.d < 1.4 && nb2.d > -0.6) base = Math.min(base, 3.1);
      let mul = (1 - (w - 8) * 0.035) * (1 + (R.bike.carry - 3) * 0.05) * (0.85 + 0.003 * R.st.str) * (R.exh ? 0.85 : 1) * (1 - 0.002 * R.injury);
      return base * mul;
    }

    // ピット
    if (R.pitReq && !R.inPit && prevPos >= course.pit[0] - 2 && prevPos < course.pit[0] + 2 && R.dist > course.lineS) {
      R.inPit = true; R.pitFree = false; R.pitDone = false; if (R.state !== 'ride') R.state = 'ride'; R.sta = Math.min(d.smax, R.sta + d.smax * 0.05);
    }
    if (R.inPit) {
      R.u += (4.6 - R.u) * Math.min(1, 3 * dt);
      const box = course.pitBox, run = 4.4 * (0.88 + 0.0025 * R.st.str) * (R.exh ? 0.88 : 1) * (1 - 0.002 * R.injury);
      if (R.state === 'push') {
        // 走る。古い自転車を渡してから、次を受け取るまでは手ぶら
        R.v += (run - R.v) * Math.min(1, 5 * dt);
        if (!R.pitFree && !R.pitDone && R.pos >= box - 1.6) { R.pitFree = true; if (R.isPlayer) race.log(R, 'pit-give', 'quiet'); }
        if (R.pitFree && R.pos >= box + 1.4) {
          const other = R.bikes.length > 1 ? 1 - R.bikeIdx : 0;
          CX.setBike(R, other);
          R.dmg = 0; R.tr = { flat: 0, chain: false, shift: false };
          R.pitFree = false; R.pitDone = true; R.pits++; R.pitReq = false;
          race.log(R, '自転車を交換', 'pit');
        }
        if (R.pitDone && R.pos >= box + 5.0) { R.state = 'mount'; R.timer = R.d.mountT * 0.6; }
      } else if (!R.pitDone && R.pos >= box - 10) {
        R.state = 'push'; R.pitFree = false; R.v = Math.min(R.v, 5.2);
      } else {
        const cap = 6.0; const P = R.state === 'mount' ? 0 : d.psus * 0.9; const F = Math.min(P / Math.max(R.v, 0.3), d.fcap);
        R.v += (F - 30) / m * dt; if (R.v > cap) R.v = cap;
      }
      if (R.pos >= course.pit[1]) { R.inPit = false; R.u = 2.6; }
      R.dist += R.v * dt;
      return;
    }

    // 階段に乗ったまま突っ込む
    if ((R.state === 'ride' || R.state === 'air') && prevPos >= course.stairs[0] - 0.3 && prevPos < course.stairs[0] + 0.5) {
      R.state = 'dismount'; R.timer = d.dismountT + 1.5; R.v = 0.5; race.log(R, 'stairs', 'quiet');
    }

    // 横の動き
    const rutD = surf.rut ? race.ruts.depth(R.pos, R.u) : 0;
    R.prevRutD = R.rutD; R.rutD = rutD;
    let steer = clamp(ctl.steer || 0, -1, 1);
    const riding = R.state === 'ride' || R.state === 'air' || R.state === 'mount';
    let vuT = steer * (riding ? 1.7 : 1.2);
    if (riding && surf.rut && rutD > 0.2) {
      vuT *= (1 - 0.65 * d.assist * rutD);              // 轍から外れにくい
      const dl = race.ruts.depth(R.pos, R.u - 0.3), dr = race.ruts.depth(R.pos, R.u + 0.3);
      vuT += clamp((dr - dl) / 0.6, -1, 1) * d.assist * rutD * 1.6; // 轍の中心へ引き寄せる
    }
    R.vu += (vuT - R.vu) * Math.min(1, 7 * dt);
    // 他の選手と横に並んだら離れる
    for (const [A, du] of nb.side) { R.vu -= Math.sign(du || (R.id < A.id ? 1 : -1)) * 1.5 * dt; }

    // 縦の動き
    const P0 = R.effort = ctl.effort || 'normal';
    let P = 0;
    if (R.state === 'ride' || R.state === 'mount' || R.state === 'air') {
      // 何も押さない＝レースペース（持続出力の93%）、↑＝がんばる（110%）、Shift＝スプリント
      if (P0 === 'push') P = d.psus * 1.10; else if (P0 === 'sprint') P = d.psprint; else if (P0 === 'brake') P = 0; else P = d.psus * 0.93;
      if (R.state === 'air') P = 0;
      if (R.exh) P = Math.min(P, d.psus * 0.8);   // 息切れ中は力が出ない
      P *= (1 - 0.0025 * R.injury);
      if (R.tr.shift) P *= 0.82;
      if (R.tr.chain) P = 0;
      R.P = P;
      let F = Math.min(P / Math.max(R.v, 0.3), d.fcap);
      if (R.surf === 'asphalt') F *= R.bike.road;
      // 空気抵抗 = 1/2 × 空気の密度(冬の屋外 1.25kg/m³) × CdA × 速度²。CdA はブラケットを持った姿勢で0.36、
      // スプリント（立ちこぎ）で0.39。メカの空気抵抗と、前の選手の風よけを掛ける。速度の2乗なので、時速15km以下ではほとんど差が出ない
      const cda = (P0 === 'sprint' ? 0.39 : 0.36) * R.bike.aero * nb.draft;
      let crr = surf.crr * (1 - 0.35 * rutD) * (1 + 1.5 * R.tr.flat);
      let Ft = F - 0.5 * 1.25 * cda * R.v * R.v - (R.state === 'air' ? 0 : crr * m * g) - m * g * smp.grade;
      if (P0 === 'brake') Ft -= 480;
      R.v += Ft / (m * 1.05) * (Ft > 0 ? d.accMul : 1) * dt;
      if (R.v < 0) R.v = 0; if (R.v > 22) R.v = 22;
      // 体力
      //  回復：レースペース（何も押さない）とブレーキのとき。平坦は毎秒1%、下り坂は毎秒2%、上り坂は回復しない
      //  消耗：がんばる・スプリントは持続出力を超えた分だけ減る。砂・雪・泥は轍の外で減る。上り坂を乗って登ると減る
      let dsta = 0;
      const easy = R.exh || R.state === 'air' || P0 === 'normal' || P0 === 'brake';
      if (easy) { if (smp.grade < -0.03) dsta += d.smax * 0.02; else if (smp.grade <= 0.02) dsta += d.smax * 0.01; }
      if (P > d.psus) dsta -= (P - d.psus) / d.psus * 1.5;
      if (R.state !== 'air') dsta -= surf.drain * (1 - 0.75 * rutD);
      if (smp.grade > 0.08 && R.state !== 'air') dsta -= (smp.grade - 0.04) * 2.5;   // 激坂（8%超）を乗って登るときだけ、きつさの分だけ減る
      R.sta += dsta * dt;
      // 激坂で止まりかけ → 足をつく
      if (onSteep && R.state === 'ride' && R.v < 1.2) { R.lowV += dt; if (R.lowV > 0.6) { R.state = 'dismount'; R.timer = d.dismountT; R.lowV = 0; race.log(R, 'foot-down', 'quiet'); } } else R.lowV = 0;
    } else if (R.state === 'carry') {
      R.P = 0;
      R.v += (runTarget() - R.v) * Math.min(1, 3 * dt);
      const k = 0.36 * (1 + (w - 8) * 0.06) * (1 - (R.bike.carry - 3) * 0.08) * (onStairs ? 1.3 : 1);
      R.sta -= k * dt;
    }
    R.sta = clamp(R.sta, 0, d.smax);
    // 体力が0になると息切れ。20%まで戻るまで続く
    if (R.sta <= 0.01 && !R.exh) { R.exh = true; if (R.isPlayer) race.log(R, 'exh', 'warn'); }
    else if (R.exh && R.sta >= d.smax * 0.2) R.exh = false;

    // 空中
    if (R.state === 'air') { R.airT -= dt; if (R.airT <= 0) R.state = 'ride'; }
    // バニーホップ
    if (ctl.hop && R.state === 'ride' && R.v > 1.5) {
      const nb3 = nextBarrier(R.pos); const half = R.v * 0.45 / 2;
      let p = 1;
      if (nb3.d < 6) { const q = clamp(1 - Math.abs(nb3.d - half) / Math.max(half, 0.5), 0, 1); p = d.hopBase * (0.75 + 0.25 * q) * (R.v > 3.5 ? 1 : 0.5); }
      R.state = 'air'; R.airT = 0.45; R.hopOk = Math.random() < p;
    }
    // バリアを越える
    for (const b of course.barriers) {
      if (prevPos < b && R.pos + R.v * dt >= b) {
        if (R.state === 'ride' || R.state === 'mount') crash(R, 'バリアに激突', false);
        else if (R.state === 'air' && !R.hopOk) crash(R, 'バニーホップ失敗', false);
        else if (R.state === 'air') { R.v *= 0.95; if (R.isPlayer) race.log(R, 'hop', 'good'); }
      }
    }

    // コーナー（速すぎると外へ滑る）
    if (R.state === 'ride') {
      const a = R.v * R.v * Math.abs(smp.k), amax = surf.grip * 0.6 * g * (1 - 0.35 * R.tr.flat);
      if (a > amax) {
        const ex = a / amax - 1;
        R.vu += Math.sign(smp.k) * Math.min(ex, 1.5) * 6 * dt;
        if (ex > 0.2 && Math.random() < 1.5 * (ex - 0.2) * d.crashMul * dt) crash(R, 'コーナーでスリップ', false);
      }
      // ランダムなスリップ（ハンドルを急に切るほど起きやすい）
      const steerI = Math.min(1, Math.abs(R.vu) / 1.6);
      const hz = surf.slip * (0.25 + 2.5 * steerI) * (R.v / 7) * d.crashMul * (1 + 2 * R.tr.flat);
      if (Math.random() < hz * dt) crash(R, surf.name + 'でスリップ', false);
      // 轍から外れた
      if (surf.rut && R.prevRutD > 0.4 && R.rutD < 0.15) {
        R.v *= 0.93;
        if (Math.random() < 0.10 * (1 - surf.grip) * d.crashMul * (R.v / 5)) crash(R, '轍から外れてスリップ', false);
      }
    }
    // 前の選手にふさがれる・接触
    R.blocked = false;
    // オンラインの相手とは位置が少しずれて見えるので、止まった相手に詰まり続けたら、すり抜けられるようにする
    R.jam = nb.ahead && nb.aheadD < 1.7 && (nb.ahead.remote || nb.ahead.puppet) && nb.ahead.v < 0.8 ? (R.jam || 0) + dt : 0;
    if (nb.ahead && nb.aheadD < 1.7 && R.jam < 1.2 && (R.state === 'ride' || R.state === 'carry') && R.v > nb.ahead.v) {
      const dv = R.v - nb.ahead.v;
      if (dv > 3.0 && R.state === 'ride' && Math.random() < 0.12 * d.crashMul) crash(R, '前の選手と接触', false);
      else { R.v = nb.ahead.v; R.blocked = true; }
    }

    R.u += R.vu * dt;
    const edge = course.half;
    if (Math.abs(R.u) > edge + 0.1) {
      if (R.state === 'ride' && R.v > 7 && Math.random() < 0.35 * d.crashMul) crash(R, 'コースアウトしてテープに突っ込んだ', false);
      else if (R.state === 'ride') { R.v *= 0.8; if (R.isPlayer && race.t - (R.tapeT || -9) > 3) { R.tapeT = race.t; race.log(R, 'tape', 'warn'); } }
      R.u = clamp(R.u, -edge + 0.3, edge - 0.3); R.vu = 0;
    }

    // 進む
    const ds = R.v * dt;
    R.dist += ds;
    // メカダメージ（どの路面でも少しずつ。メカごとのたまりやすさを掛ける）
    const dmgK = (R.state === 'carry' || R.state === 'dismount') ? 0.4 : (R.state === 'air' ? 0 : surf.dmg);
    R.dmg += ds * course.dmgPerM * dmgK * R.bike.trouble;

    // 周回
    const lapNow = Math.floor((R.dist - course.lineS) / course.L);
    if (R.lapIdx === undefined) R.lapIdx = lapNow;
    if (lapNow > R.lapIdx) {
      R.lapIdx = lapNow;
      if (lapNow >= 1) { R.lapTimes.push(race.t - R.lapStart); R.lapStart = race.t; }
      if (lapNow >= race.laps) {
        R.state = 'done'; R.finishTime = race.t; race.finishedCount++;
        race.log(R, 'finish', 'finish');
      } else if (R.isPlayer) race.log(R, 'lap', 'lap');
    }
  }
  return race;
};

/* ---------------- NPCのAI ---------------- */
CX.ai = function (R, race) {
  const c = race.course, ai = R.ai, ctl = { steer: 0, effort: 'normal' };
  const L = c.L, pos = R.pos;
  const fwd = (a) => { let d = a - pos; if (d < -L / 2) d += L; if (d > L / 2) d -= L; return d; };
  const lap = race.lap(R);
  const sNow = SURF[R.surf];

  // ペース：スタートダッシュ → 体力がたまったらスプリントで使う（下りは休む）→ ゴール前スプリント
  const frac = R.sta / R.d.smax, gradeNow = c.sample(pos).grade;
  const toFinish = race.finishDist - R.dist;
  const hi = ai.boostHi === undefined ? 0.97 - 0.2 * ai.aggr : ai.boostHi, lo = ai.boostLo === undefined ? 0.6 - 0.2 * ai.aggr : ai.boostLo;
  if (R.boost && frac < lo) R.boost = false;
  if (!R.boost && frac > hi) R.boost = true;
  if (R.exh) ctl.effort = 'normal';
  else if (race.t < 10 + ai.aggr * 6) ctl.effort = 'sprint';
  else if (toFinish < 380 && frac > 0.08) ctl.effort = 'sprint';
  else if (R.boost && gradeNow > -0.03) ctl.effort = 'sprint';
  // コーナー手前のブレーキ
  const margin = 0.88 + 0.1 * (R.st.tech / 100);
  for (let a = 3; a <= 33; a += 3) {
    const p = c.sample(pos + a), sf = SURF[p.surf];
    if (Math.abs(p.k) < 1e-4) continue;
    const vs = Math.sqrt(sf.grip * 0.6 * 9.81 / Math.abs(p.k)) * margin;
    const vAllowed = Math.sqrt(vs * vs + 2 * 4.5 * a);
    if (R.v > vAllowed) { ctl.effort = 'brake'; break; }
    if (R.v > vs && a <= 3) { ctl.effort = 'brake'; break; }
  }

  // ライン取り：決めたラインを守る。轍は0.8秒ごとに見直し、はっきり良いときだけ移る
  if (R.tgtU === undefined) R.tgtU = R.line;
  const ahead = c.sample(pos + 8);
  if (race.t >= (R.nextLook || 0)) {
    R.nextLook = race.t + 0.8;
    if (SURF[ahead.surf].rut && race.t >= (R.passUntil || 0)) {
      const cur = race.ruts.depth(pos + 8, R.tgtU);
      let best = cur, bu = R.tgtU;
      for (let u = R.tgtU - 1.0; u <= R.tgtU + 1.0; u += 0.25) {
        if (Math.abs(u) > 2.5) continue;
        const v = race.ruts.depth(pos + 8, u) - 0.2 * Math.abs(u - R.tgtU);
        if (v > best) { best = v; bu = u; }
      }
      if (best > cur + 0.25) R.tgtU = bu;
    }
    // はっきり遅い選手が前にいたら、空いている側へ1回だけラインを変えて抜く（すぐには戻らない）
    if (race.t >= (R.passUntil || 0)) {
      for (const A of race.riders) {
        if (A === R || A.state === 'done' || A.state === 'dnf' || A.inPit) continue;
        let ds = A.pos - pos; if (ds > L / 2) ds -= L; if (ds < -L / 2) ds += L;
        if (ds > 0 && ds < 6 && Math.abs(A.u - R.u) < 0.6 && A.v < R.v - 0.6) {
          let lft = 0, rgt = 0;
          for (const B of race.riders) { if (B === R) continue; let d2 = B.pos - pos; if (d2 > L / 2) d2 -= L; if (d2 < -L / 2) d2 += L; if (d2 > -3 && d2 < 6) { if (Math.abs(B.u - (R.u - 0.9)) < 0.6) lft++; if (Math.abs(B.u - (R.u + 0.9)) < 0.6) rgt++; } }
          if (lft && rgt) break;                      // 両側がふさがっていたら待つ
          let side = lft <= rgt ? -1 : 1;
          if (R.u + side * 0.9 > 2.5) side = -1; if (R.u + side * 0.9 < -2.5) side = 1;
          R.tgtU = clamp(R.u + side * 0.9, -2.5, 2.5); R.passUntil = race.t + 3; break;
        }
      }
    }
  }
  let target = R.tgtU;
  // ピット
  const toPit = fwd(c.pit[0]);
  if (!R.pitReq && toPit > 0 && toPit < 120 && race.laps > 1) {
    const nextLap = Math.floor((R.dist + toPit - c.lineS) / L) + 1;
    const lapsLeft = race.laps - nextLap + 1;
    if (R.tr.flat || R.tr.shift) R.pitReq = true;
    else if (lapsLeft >= 1 && nextLap > 1 && R.dmg > ai.pitAt) R.pitReq = true;
  }
  if (R.pitReq && toPit > 0 && toPit < 25) target = 2.6;
  ctl.steer = clamp((target - R.u) * 0.9, -0.35, 0.35);   // NPCは横に毎秒0.6mまでしか動かない

  // 障害物
  const nb = race.nextBarrier(pos);
  const stairsD = fwd(c.stairs[0]), stairsEnd = fwd(c.stairs[1]);
  const steepD = fwd(c.steep[0]), steepEnd = fwd(c.steep[1]);
  const lastBarrier = c.barriers[c.barriers.length - 1];
  if (R.state === 'ride') {
    if (nb.d < 8 && nb.d > 0) {
      if (ai.hop) { const half = R.v * 0.45 / 2; if (nb.d <= half * (1 + ai.hopErr) + 0.05) ctl.hop = true; ctl.effort = R.v < 4 ? 'push' : ctl.effort; }
      else if (nb.d < 4 + R.v * 0.6) ctl.carry = true;
    }
    if (stairsD > 0 && stairsD < 3 + R.v * 0.7) ctl.carry = true;
    if (steepD > 0 && steepD < 3) {
      R.rideSteep = (R.st.str + R.st.sta) / 2 + (11 - R.bike.weight) * 4 > 52 && frac > 0.45;
      if (!R.rideSteep) ctl.carry = true;
    }
    if (steepD < 0 && steepEnd > 0) ctl.effort = 'push';
  } else if (R.state === 'carry') {
    const fb = fwd(lastBarrier);
    const pastBarriers = fb < -1.5 && fb > -20;
    const inStairs = stairsD < 0 && stairsEnd > -1.5;
    const inSteep = steepD < 0 && steepEnd > -2;
    const nearObs = (nb.d < 6 && nb.d > -1.5) || (stairsD > 0 && stairsD < 6) || (steepD > 0 && steepD < 4);
    if (!inStairs && !inSteep && !nearObs) ctl.carry = true;
    else if (pastBarriers && !inStairs && !inSteep) ctl.carry = true;
  }
  return ctl;
};

/* ---------------- NPCの用意 ---------------- */
const FAM = ['佐藤', '鈴木', '高橋', '田中', '伊藤', '渡辺', '山本', '中村', '小林', '加藤', '吉田', '山田', '佐々木', '山口', '松本', '井上', '木村', '林', '斎藤', '清水', '山崎', '森', '池田', '橋本', '阿部', '石川', '前田', '藤田', '小川', '岡田', '後藤', '長谷川', '村上', '近藤', '坂本', '遠藤', '青木', '藤井', '西村', '福田', '太田', '三浦'];
const GIV = ['翔', '大輔', '健', '拓海', '颯', '陸', '蓮', '悠真', '湊', '大和', '樹', '海斗', '亮', '誠', '駿', '航', '隼人', '直樹', '純', '隆'];
CX.rng = function (seed) {   // 種が同じなら、どの端末でも同じ数列になる
  let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
};
CX.shuffle = function (a, rng) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
CX.makeField = function (race, n, level, rng) {
  level = level || 0; rng = rng || Math.random; const rnd = (a, b) => a + rng() * (b - a);
  const tiers = { high: CX.BIKES.filter(b => b.tier === 'high'), mid: CX.BIKES.filter(b => b.tier === 'mid'), low: CX.BIKES.filter(b => b.tier === 'low') };
  const fam = CX.shuffle(FAM.slice(), rng);
  const out = [];
  for (let i = 0; i < n; i++) {
    const lvl = 12 + 64 * Math.pow(i / Math.max(1, n - 1), 1.15) + rnd(-5, 5) + level;
    const st = {};
    for (const k of ['sta', 'spr', 'core', 'str', 'tech']) st[k] = Math.round(clamp(lvl + rnd(-11, 11), 5, 97));
    const tier = lvl > 62 ? 'high' : lvl > 38 ? 'mid' : 'low';
    const b = tiers[tier][Math.floor(rng() * 3)];
    const R = CX.makeRider({
      name: fam[i % fam.length] + ' ' + GIV[Math.floor(rng() * GIV.length)], stats: st, bikes: [b.id, b.id],
      color: Math.floor(rng() * 0xffffff) | 0x202020, line: rnd(-1.6, 1.6),
      ai: { aggr: rng(), hop: CX.derive(st, b).hopBase > 0.85, hopErr: rnd(-0.3, 0.3), pitAt: rng() < 0.15 ? 9999 : rnd(330, 560) },
    });
    out.push(R);
  }
  return out;
};

/* スタートの並び（5人×列） */
// front を渡すと、先頭のfront人だけで前の列を作り（中央寄せ）、残りは次の列から並べる
CX.grid = function (race, riders, front) {
  const c = race.course, f = front || 0, fr = Math.ceil(f / 5);
  riders.forEach((R, i) => {
    const k = i < f ? i : i - f, row = Math.floor(k / 5) + (i < f ? 0 : fr), col = k % 5, m = i < f ? Math.min(5, f - Math.floor(k / 5) * 5) : 5;
    R.dist = c.lineS - 2.5 - row * 2.4; R.u = (col - (m - 1) / 2) * 1.2; R.v = 0; R.lastCell = -1; R.lapStart = 0;
  });
};

/* オンライン：NPCの状態を短い文字にして送る（1人12文字） */
const B64 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_', NST = ['ride', 'carry', 'push', 'crashed', 'air', 'dismount', 'mount', 'done', 'dnf'], NEF = ['normal', 'push', 'sprint', 'brake'], NPC_LEN = 12;
const enc = (v, n) => { v = Math.round(clamp(v || 0, 0, Math.pow(64, n) - 1)); let o = ''; for (let i = 0; i < n; i++) { o = B64[v % 64] + o; v = Math.floor(v / 64); } return o; };
const dec = (t, i, n) => { let v = 0; for (let k = i; k < i + n; k++) { const q = B64.indexOf(t[k]); if (q < 0) return NaN; v = v * 64 + q; } return v; };
CX.packNpc = list => list.map(R => enc(R.state === 'done' ? R.finishTime * 20 : (R.dist + 64) * 20, 3) + enc((R.u + 4) * 300, 2) + enc(R.v * 150, 2) + enc(NST.indexOf(R.state), 1)
  + enc(Math.max(0, NEF.indexOf(R.effort)) + (R.inPit ? 4 : 0) + (R.pitFree ? 8 : 0) + (R.pitDone ? 16 : 0) + (R.exh ? 32 : 0), 1) + enc(R.sta / R.d.smax * 63, 1) + enc(R.dmg / 12, 1) + enc((R.tr.flat ? 1 : 0) + (R.tr.chain ? 2 : 0) + (R.tr.shift ? 4 : 0), 1)).join('');
CX.unpackNpc = function (t, n) {   // 形がおかしければ null
  if (typeof t !== 'string' || t.length !== n * NPC_LEN) return null; const out = [];
  for (let i = 0; i < n; i++) {
    const o = i * NPC_LEN, a = dec(t, o, 3), u = dec(t, o + 3, 2), v = dec(t, o + 5, 2), s = NST[dec(t, o + 7, 1)], f = dec(t, o + 8, 1), st = dec(t, o + 9, 1), dm = dec(t, o + 10, 1), tr = dec(t, o + 11, 1);
    if (!s || !(a >= 0 && u >= 0 && v >= 0 && f >= 0 && st >= 0 && dm >= 0 && tr >= 0)) return null;
    out.push({ d: a / 20 - 64, ft: a / 20, u: u / 300 - 4, v: Math.min(22, v / 150), s, ef: NEF[f & 3], inPit: !!(f & 4), pitFree: !!(f & 8), pitDone: !!(f & 16), exh: !!(f & 32), sta: st / 63, dmg: dm * 12, flat: !!(tr & 1), chain: !!(tr & 2), shift: !!(tr & 4) });
  }
  return out;
};
// ほかの端末が動かしていたNPCを引き継ぐ
CX.adoptNpc = function (R, course) {
  R.puppet = false; R.ghost = false; if (R.state === 'done' || R.state === 'dnf') return;
  R.lapIdx = Math.floor((R.dist - course.lineS) / course.L); R.after = 'ride'; R.timer = R.state === 'crashed' ? 1.5 : 0.4; R.airT = 0.2; R.hopOk = true; R.chainT = 2; R.tgtU = clamp(R.u, -2.5, 2.5); R.passUntil = 0; R.nextLook = 0; R.pitReq = !!R.inPit && !R.pitDone;
};

/* 賞金 */
CX.prize = function (rank, n, laps, online) {
  if (rank <= 0) return 10000;
  const f = rank / n;
  let base = rank === 1 ? 600000 : rank === 2 ? 450000 : rank === 3 ? 350000 : f <= 0.125 ? 250000 : f <= 0.25 ? 150000 : f <= 0.5 ? 80000 : f <= 0.75 ? 50000 : 30000;
  if (online) base = Math.round(base * 1.3);
  if (laps < 3) base = Math.round(base / 3);
  return base;
};

G.CX = CX;
})(typeof window !== 'undefined' ? window : globalThis);
