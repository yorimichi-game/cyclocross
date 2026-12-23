/* pose.js — ライダーと自転車の姿勢を計算する（描画ライブラリに依存しない）
   座標：x=前、y=上、z=右。原点は両輪の中間の地面。
   各ボーンの行列は「バインド姿勢の点 → いまの姿勢の点」（3x4・行優先）で返す。 */
(function (G) {
'use strict';
const V = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a, k) => [a[0] * k, a[1] * k, a[2] * k], dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: a => Math.hypot(a[0], a[1], a[2]), norm: a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  lerp: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t],
};
const Q = {
  mul: (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]],
  conj: q => [-q[0], -q[1], -q[2], q[3]],
  axis: (ax, an) => { const s = Math.sin(an / 2); return [ax[0] * s, ax[1] * s, ax[2] * s, Math.cos(an / 2)]; },
  rot: (q, v) => { const x = q[0], y = q[1], z = q[2], w = q[3]; const tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0]); return [v[0] + w * tx + y * tz - z * ty, v[1] + w * ty + z * tx - x * tz, v[2] + w * tz + x * ty - y * tx]; },
  slerp: (a, b, t) => { let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3], s = 1; if (d < 0) { d = -d; s = -1; } let k0 = 1 - t, k1 = t; if (d < 0.9995) { const th = Math.acos(d), sn = Math.sin(th); k0 = Math.sin((1 - t) * th) / sn; k1 = Math.sin(t * th) / sn; } k1 *= s; const q = [a[0] * k0 + b[0] * k1, a[1] * k0 + b[1] * k1, a[2] * k0 + b[2] * k1, a[3] * k0 + b[3] * k1]; const l = Math.hypot(q[0], q[1], q[2], q[3]); return [q[0] / l, q[1] / l, q[2] / l, q[3] / l]; },
  // 列ベクトル a, s, a×s の基底 → 四元数
  basis: (a, s) => {
    a = V.norm(a); s = V.norm(V.sub(s, V.mul(a, V.dot(a, s)))); const t = V.cross(a, s);
    const m00 = a[0], m10 = a[1], m20 = a[2], m01 = s[0], m11 = s[1], m21 = s[2], m02 = t[0], m12 = t[1], m22 = t[2], tr = m00 + m11 + m22;
    if (tr > 0) { const S = Math.sqrt(tr + 1) * 2; return [(m21 - m12) / S, (m02 - m20) / S, (m10 - m01) / S, S / 4]; }
    if (m00 > m11 && m00 > m22) { const S = Math.sqrt(1 + m00 - m11 - m22) * 2; return [S / 4, (m01 + m10) / S, (m02 + m20) / S, (m21 - m12) / S]; }
    if (m11 > m22) { const S = Math.sqrt(1 + m11 - m00 - m22) * 2; return [(m01 + m10) / S, S / 4, (m12 + m21) / S, (m02 - m20) / S]; }
    const S = Math.sqrt(1 + m22 - m00 - m11) * 2; return [(m02 + m20) / S, (m12 + m21) / S, S / 4, (m10 - m01) / S];
  },
  twist: (q, ax) => { const d = q[0] * ax[0] + q[1] * ax[1] + q[2] * ax[2]; let an = 2 * Math.atan2(d, q[3]); if (an > Math.PI) an -= 2 * Math.PI; if (an < -Math.PI) an += 2 * Math.PI; return an; },
};
const D = Math.PI / 180, clamp = (x, a, b) => x < a ? a : x > b ? b : x, mix = (a, b, t) => a + (b - a) * t;
const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

const BIKE = {
  bb: [-0.0877, 0.278, 0], rear: [-0.5075, 0.344, 0], front: [0.5075, 0.344, 0], wheelR: 0.344, crank: 0.170, pedalZ: 0.128,
  htTop: [0.2903, 0.828, 0], htBot: [0.330, 0.7095, 0], steerAxis: [-0.3173, 0.9483, 0],
  barC: [0.364, 0.890, 0], saddle: [-0.295, 0.958, 0], ringR: 0.0855,
  // 手首の位置と手の向き（ブラケットを握る）
  wrist: [0.404, 0.934, 0.240], handA: [0.965, -0.17, -0.19], handS: [0.0, -0.80, 0.60],
};
const HUMAN = ['pelvis', 'spine1', 'spine2', 'chest', 'neck', 'head',
  'clavR', 'uarm1R', 'uarm2R', 'farm1R', 'farm2R', 'handR', 'clavL', 'uarm1L', 'uarm2L', 'farm1L', 'farm2L', 'handL',
  'thighR', 'shinR', 'footR', 'thighL', 'shinL', 'footL'];
const PARTS = ['frame', 'steer', 'wheelF', 'wheelR', 'crank', 'pedalR', 'pedalL'];
const BONES = HUMAN.concat(PARTS), BI = {}; BONES.forEach((b, i) => BI[b] = i);

/* rig: { bone: {p:[関節の位置], q:[バインド姿勢の向き(四元数)]}, cleat:{R,L} 足首から見たクリートの位置 } */
function Poser(rig) {
  const b = rig.bones, N = BONES.length;
  const L = {};
  for (const S of ['R', 'L']) {
    L['ua' + S] = V.len(V.sub(b['farm1' + S].p, b['uarm1' + S].p)); L['fa' + S] = V.len(V.sub(b['hand' + S].p, b['farm1' + S].p));
    L['th' + S] = V.len(V.sub(b['shin' + S].p, b['thigh' + S].p)); L['sh' + S] = V.len(V.sub(b['foot' + S].p, b['shin' + S].p));
  }
  const hipMid = V.mul(V.add(b.thighR.p, b.thighL.p), 0.5);
  // 2本の骨のIK。戻り値：中間の関節の位置
  const ik = (a, t, l1, l2, pole) => {
    let d = V.sub(t, a), D0 = V.len(d); const mx = (l1 + l2) * 0.9985;
    if (D0 > mx) { t = V.add(a, V.mul(d, mx / D0)); d = V.sub(t, a); D0 = mx; }
    const u = V.mul(d, 1 / D0), x = (D0 * D0 + l1 * l1 - l2 * l2) / (2 * D0), h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
    let p = V.sub(pole, V.mul(u, V.dot(pole, u))); p = V.norm(p);
    return { m: V.add(a, V.add(V.mul(u, x), V.mul(p, h))), t, u, p };
  };
  const pitchQ = (p, r, y) => Q.mul(Q.axis([0, 1, 0], y || 0), Q.mul(Q.axis([1, 0, 0], r || 0), Q.axis([0, 0, 1], -(p || 0))));

  /* s: { ang クランク角(右ペダル、前が0・踏み込みで減る), stand 立ち漕ぎ0..1, carry 担ぎ0..1, push 押して走る0..1, free 手ぶら0..1, stop 片足をつく0..1, crash 0..1, hop 0..1,
          run 走りの位相(周), wheel 車輪の回転角, steer ハンドル角, coast ペダルを止めている0..1, look 顔の向き, tuck 前傾の深さ, breath 呼吸の位相 } */
  const out = { q: [], p: [], tq: {} };
  function solve(s) {
    const show = s.show || 0, cheer = s.cheer || 0;   // show：まっすぐ立つ見本の姿（push=1・free=1 と一緒に使う）、cheer：両手を上げる
    const st = s.stand || 0, ca = smooth(s.carry || 0), pu = smooth(s.push || 0) * (1 - ca), rw = Math.min(1, ca + pu), sp = smooth(s.stop || 0) * (1 - rw), cr = s.crash || 0, hop = s.hop || 0, ride = 1 - rw;
    const ang = s.ang || 0, c = Math.cos(ang), sn = Math.sin(ang), tuck = s.tuck || 0, sw = st * (1 - (s.coast || 0) * 0.8);
    const rq = [], rp = [];               // 各ボーンの回転と関節の位置
    const set = (n, q, p) => { rq[BI[n]] = q; rp[BI[n]] = p; };
    // ---- 自転車の姿勢 ----
    const lean = -8.5 * D * c * sw - 5 * D * sp * 1.0;
    const runB = Math.cos(((s.run || 0) - 0.42) * 4 * Math.PI) * 0.032 * (0.45 + 0.55 * Math.min(1, s.stride === undefined ? 1 : s.stride)) * (1 - show);   // 両足が浮く瞬間がいちばん高い
    let bq = Q.mul(Q.axis([1, 0, 0], lean), Q.axis([0, 0, 1], (s.pitch || 0)));
    let bp = [0, 0, 0];                    // 自転車の原点の移動
    // 担ぐとき：トップチューブを右肩にのせる
    const cq = Q.mul(Q.axis([0, 1, 0], -7 * D), Q.mul(Q.axis([1, 0, 0], 5 * D), Q.axis([0, 0, 1], 9 * D)));
    const grab = [-0.035, 0.742, 0];       // トップチューブの下側で肩に当たる点
    const shoulderTop = s.fpC ? [s.fpC[0], s.fpC[1] + runB, s.fpC[2]] : [0.035, 1.372 + runB, 0.150];   // 1人称では視界をふさがない位置に
    const cp = V.sub(shoulderTop, Q.rot(cq, grab));
    const lift = Math.sin(Math.PI * ca) * 0.10;
    bq = Q.slerp(bq, cq, ca); bp = V.lerp(bp, V.add(cp, [0, 0, lift]), ca);
    // 押して走る：自転車は右側の地面を転がす
    if (pu > 0) { const pb = s.fpP || [0.10, 0, 0.44]; bq = Q.slerp(bq, Q.axis([1, 0, 0], -5 * D), pu); bp = V.lerp(bp, [pb[0], pb[1] + 0.03, pb[2]], pu); }
    const B = p => V.add(bp, Q.rot(bq, p));
    set('frame', bq, bp);
    const sa = V.norm(BIKE.steerAxis), stq = Q.mul(bq, Q.axis(sa, (s.steer || 0) + ca * 0.0));
    const steerPt = p => B(V.add(BIKE.htTop, Q.rot(Q.axis(sa, s.steer || 0), V.sub(p, BIKE.htTop))));
    set('steer', stq, B(BIKE.htTop));
    const wq = Q.axis([0, 0, 1], -(s.wheel || 0));
    set('wheelF', Q.mul(stq, wq), steerPt(BIKE.front)); set('wheelR', Q.mul(bq, wq), B(BIKE.rear));
    set('crank', Q.mul(bq, Q.axis([0, 0, 1], ang)), B(BIKE.bb));
    // ---- 足 ----
    const ped = {}, footQ = {}, ank = {};
    for (const S of ['R', 'L']) {
      const g = S === 'R' ? 1 : -1, a = S === 'R' ? ang : ang + Math.PI;
      const pp = B([BIKE.bb[0] + Math.cos(a) * BIKE.crank, BIKE.bb[1] + Math.sin(a) * BIKE.crank, g * BIKE.pedalZ]);
      // 足首の角度：上死点でつま先が下がり、踏み込みで水平に近づく。立ち漕ぎは全体につま先下がり
      let toe = (16 + 9 * Math.sin(a + 0.5) - 3 * Math.cos(a)) * D + st * (13 + 4 * Math.sin(a + 0.6)) * D;
      let fq = Q.mul(Q.mul(Q.axis([1, 0, 0], lean * ride), Q.axis([0, 1, 0], -g * 4 * D)), Q.axis([0, 0, 1], -toe));
      ped[S] = { pp, toe }; const pedQ = Q.mul(bq, Q.axis([0, 0, 1], mix(-toe, 0.3, rw)));
      set('pedal' + S, pedQ, pp);
      const cl = rig.cleat[S];
      let ap = V.sub(pp, Q.rot(fq, cl));
      // スタート待ち：左足を地面につく
      if (sp > 0 && S === 'L') { const gq = Q.axis([0, 1, 0], 10 * D); const gp = [-0.055, rig.ankleH, -0.235]; ap = V.lerp(ap, gp, sp); ap[2] -= 0.03 * Math.sin(Math.PI * sp); fq = Q.slerp(fq, gq, sp); }
      // 走る：足の軌道
      if (rw > 0) {
        let ph = ((s.run || 0) + (S === 'R' ? 0 : 0.5)) % 1; if (ph < 0) ph += 1; const sl = s.stride === undefined ? 1 : s.stride, up = s.climb || 0;
        let x, y, t0;
        if (ph < 0.33) { const k = ph / 0.33; x = mix(0.27, -0.33, k); y = 0.12 * smooth((k - 0.55) / 0.45); t0 = mix(-10, 0, smooth(k * 4)) + 42 * smooth((k - 0.5) / 0.5); }
        else { const k = (ph - 0.33) / 0.67; x = mix(-0.33, 0.27, smooth(k * 0.92 + 0.04)); y = mix(0.12, 0, k) + (0.37 + 0.12 * up) * Math.pow(Math.sin(Math.PI * Math.pow(k, 0.8)), 1.2); t0 = mix(52, -10, smooth(k)); }
        x *= sl; y *= mix(0.55, 1, Math.min(1, sl)); t0 *= mix(0.5, 1, Math.min(1, sl));
        const gq = Q.mul(Q.axis([0, 1, 0], -g * 3 * D), Q.axis([0, 0, 1], -t0 * D));
        const gp = [x + 0.02, rig.ankleH + y + (x + 0.02) * (s.gr || 0), g * 0.085];   // 坂や階段では、前の足ほど高く着く
        ap = V.lerp(ap, gp, rw); fq = Q.slerp(fq, gq, rw);
        if (show > 0) { ap = V.lerp(ap, [S === 'R' ? 0.05 : -0.05, rig.ankleH, g * 0.125], show); fq = Q.slerp(fq, Q.axis([0, 1, 0], -g * 14 * D), show); }
      }
      if (cr > 0) { const gp = V.add(ap, S === 'R' ? [0.10, 0.10, 0.05] : [-0.10, 0.16, -0.10]); ap = V.lerp(ap, gp, cr); }
      ank[S] = ap; footQ[S] = fq;
    }
    // ---- 骨盤・背骨 ----
    const br = Math.sin(s.breath || 0) * 0.6 * D;
    let hp = [-0.272, 1.031, 0], pi = 35 + 5 * tuck, s1 = 41 + 7 * tuck, s2 = 48 + 10 * tuck, chP = 54 + 12 * tuck, roll = 1.6 * D * c * (1 - st), yaw = 2.2 * D * sn * (1 - st), cRoll = 0, cYaw = 0;
    hp = V.add(hp, [0, 0.003 * Math.cos(2 * ang), 0]);
    // 立ち漕ぎ：腰を前上に出し、体を左右に振る（自転車は反対に倒れる）
    const hs = [-0.095 + 0.012 * Math.sin(2 * ang), 1.128 + 0.016 * Math.cos(2 * ang + 0.5), 0.026 * c * sw];
    hp = V.lerp(hp, hs, st); pi = mix(pi, 42, st); s1 = mix(s1, 47, st); s2 = mix(s2, 53, st); chP = mix(chP, 57, st);
    roll += st * 5.0 * D * c * (1 - (s.coast || 0)); yaw += st * -5 * D * sn; cRoll += st * -3.5 * D * c; cYaw += st * 3 * D * sn;
    // 跳ぶ：腰を引いて低く
    hp = V.add(hp, [-0.03 * hop, -0.03 * hop, 0]);
    // スタート待ち
    hp = V.lerp(hp, [-0.150, 0.905, -0.055], sp); pi = mix(pi, 30, sp); s1 = mix(s1, 38, sp); s2 = mix(s2, 46, sp); chP = mix(chP, 50, sp); roll = mix(roll, -4 * D, sp);
    // 担いで走る
    const rn = (s.run || 0) * 2 * Math.PI;
    hp = V.lerp(hp, [-0.02, rig.standHip - 0.055 + runB, 0], rw); hp = V.add(hp, [0, 0.13 * Math.sin(Math.PI * pu), 0]); pi = mix(pi, 14, rw); s1 = mix(s1, 17, rw); s2 = mix(s2, 20, rw); chP = mix(chP, 23, rw);
    roll = mix(roll, 3.5 * D * Math.sin(rn), rw); yaw = mix(yaw, -9 * D * Math.cos(rn), rw); cYaw = mix(cYaw, 7 * D * Math.cos(rn), rw); cRoll = mix(cRoll, -3 * D * ca + 2 * D * pu, rw);
    if (show > 0) { hp = V.lerp(hp, [0, rig.standHip - 0.012, 0], show); pi = mix(pi, 4, show); s1 = mix(s1, -1, show); s2 = mix(s2, 1, show); chP = mix(chP, 3 - 5 * cheer, show); roll = mix(roll, 0, show); yaw = mix(yaw, 0, show); cYaw = mix(cYaw, 0, show); cRoll = mix(cRoll, 0, show); }
    if (cr > 0) { pi = mix(pi, 30, cr); s1 = mix(s1, 34, cr); s2 = mix(s2, 40, cr); chP = mix(chP, 44, cr); hp = V.lerp(hp, [-0.12, 0.98, 0], cr); }
    const qP = pitchQ(pi * D, roll, yaw), qC = pitchQ(chP * D + br, cRoll, cYaw);
    const qS1 = Q.mul(Q.slerp(pitchQ(0, roll, yaw), pitchQ(0, cRoll, cYaw), 0.33), Q.axis([0, 0, 1], -s1 * D));
    const qS2 = Q.mul(Q.slerp(pitchQ(0, roll, yaw), pitchQ(0, cRoll, cYaw), 0.66), Q.axis([0, 0, 1], -s2 * D));
    // 骨盤：股関節の中心を hp に置く。R は「A姿勢 → いま」の向き（胴体のバインドは単位基底）
    const Rof = (n, tq) => { out.tq[n] = tq; return Q.mul(tq, Q.conj(b[n].q)); };
    const child = (par, pq, pp, n) => V.add(pp, Q.rot(pq, V.sub(b[n].p, b[par].p)));
    const RP = Rof('pelvis', qP), pPel = V.sub(hp, Q.rot(RP, V.sub(hipMid, b.pelvis.p)));
    set('pelvis', RP, pPel);
    const R1 = Rof('spine1', qS1), p1 = child('pelvis', RP, pPel, 'spine1'); set('spine1', R1, p1);
    const R2 = Rof('spine2', qS2), p2 = child('spine1', R1, p1, 'spine2'); set('spine2', R2, p2);
    const RC = Rof('chest', qC), pC = child('spine2', R2, p2, 'chest'); set('chest', RC, pC);
    // ---- 頭 ----
    const look = s.look || 0;
    const qH = pitchQ((mix(mix(mix(9, 14, st), 5, rw), 1 - 8 * cheer, show) + (s.nod || 0)) * D, cRoll * 0.3 - lean * 0.15, look);
    const pN = child('chest', RC, pC, 'neck'), RH = Rof('head', qH), RN = Rof('neck', Q.slerp(qC, qH, 0.52));
    set('neck', RN, pN); set('head', RH, child('neck', RN, pN, 'head'));
    // ---- 腕 ----
    for (const S of ['R', 'L']) {
      const g = S === 'R' ? 1 : -1;
      // 手の目標（ハンドルに追従）
      let ht = steerPt([BIKE.wrist[0], BIKE.wrist[1], g * BIKE.wrist[2]]);
      let ha = Q.rot(stq, [BIKE.handA[0], BIKE.handA[1], g * BIKE.handA[2]]), hs2 = Q.rot(stq, [BIKE.handS[0], BIKE.handS[1], g * BIKE.handS[2]]);
      let hq = Q.basis(ha, hs2), pole = V.lerp([-0.35, -0.75, g * 0.62], [-0.25, -0.55, g * 0.85], st);
      let clF = 12, clU = 3 + 4 * st;
      if (rw > 0) {
        let tp, tq, pl; const free = s.free || 0, w = Math.cos(rn + (S === 'R' ? Math.PI : 0));
        const f1 = s.fpS || s.fpL, swing = () => { tp = V.add(f1 ? [f1[0] + 0.08, f1[1] + 0.14 + runB, g * (f1[2] - 0.04)] : [0.06, 1.32 + runB, g * 0.19], [0.14 + 0.23 * w, -0.29 + 0.10 * Math.abs(w), g * (0.10 - 0.05 * w)]); tq = Q.basis(V.norm([0.80, 0.42 + 0.35 * w, g * -0.30]), V.norm([0.30, -0.9, g * -0.15])); pl = [-0.9, -0.5, g * 0.45]; };
        if (S === 'R' && ca > 0) { // 右腕：フレームの間を通してダウンチューブを抱える
          tp = B([0.215, 0.600, 0.050]); tq = Q.basis(V.norm(Q.rot(bq, [0.25, 0.80, -0.55])), V.norm(Q.rot(bq, [0.95, -0.25, 0.1]))); pl = [-0.35, -0.8, 0.55];
        } else {          // 左腕は足と反対に振る。押すときの右手はハンドルの中央寄りを持つ
          swing(); if (S === 'R' && free < 1) { const hb = steerPt([0.330, 0.952, -0.085]), hq2 = Q.basis(V.norm([0.80, -0.50, 0.12]), V.norm([-0.10, 0.10, 1])); tp = V.lerp(hb, tp, free); tq = Q.slerp(hq2, tq, free); pl = V.lerp([-0.5, -0.6, 0.7], pl, free); }
        }
        if (show > 0) {
          const e = smooth(cheer), dn = [0.045, 0.905 + 0.4 * br, g * 0.335], up2 = [0.10, 1.80, g * 0.42], md = [0.36, 1.36, g * 0.46];
          const a2 = V.lerp(V.lerp(dn, md, e), V.lerp(md, up2, e), e); tp = V.lerp(tp, a2, show);
          const qd = Q.basis(V.norm([0.16, -1, g * 0.10]), V.norm([-1, -0.12, g * 0.25])), qu = Q.basis(V.norm([0.05, 1, g * 0.22]), V.norm([-0.1, -0.2, g]));
          tq = Q.slerp(tq, Q.slerp(qd, qu, e), show); pl = V.lerp(pl, V.lerp([-0.75, -0.1, g * 0.75], [-0.35, -0.3, g * 0.9], e), show);
        }
        ht = V.lerp(ht, tp, rw); hq = Q.slerp(hq, tq, rw); pole = V.lerp(pole, pl, rw); clF = mix(clF, S === 'R' && ca > 0 ? 8 : -4 * w, rw); clU = mix(clU, S === 'R' && ca > 0 ? 9 : 0, rw);
      }
      if (cr > 0) { const tp = V.add(hp, [0.62, 0.30, g * 0.42]); ht = V.lerp(ht, tp, cr); hq = Q.slerp(hq, Q.basis([0.8, 0.2, g * 0.55], [0.1, -0.9, 0.2]), cr); }
      const RclT = Rof('clav' + S, Q.mul(qC, Q.mul(Q.axis([0, 1, 0], g * clF * D), Q.axis([1, 0, 0], -g * clU * D))));
      const pCl = child('chest', RC, pC, 'clav' + S); set('clav' + S, RclT, pCl);
      let pS = V.add(pCl, Q.rot(RclT, V.sub(b['uarm1' + S].p, b['clav' + S].p)));
      if (s.fpS) pS = [s.fpS[0], s.fpS[1], g * s.fpS[2]]; else if (s.fpL && S === 'L') pS = [s.fpL[0], s.fpL[1], g * s.fpL[2]];     // 1人称：肩を画面の外に置く
      const r = ik(pS, ht, L['ua' + S], L['fa' + S], pole);
      const da = V.sub(r.m, pS), df = V.sub(r.t, r.m), hinge = V.cross(r.u, r.p);
      const RU = Rof('uarm1' + S, Q.basis(da, hinge)), RF = Rof('farm1' + S, Q.basis(df, hinge)), RHn = Rof('hand' + S, hq);
      // ねじれを分けて、肩と手首の形のくずれを防ぐ
      const ua = V.norm(da), fa = V.norm(df);
      const tU = Q.twist(Q.mul(RU, Q.conj(RclT)), ua), tF = Q.twist(Q.mul(RHn, Q.conj(RF)), fa);
      set('uarm1' + S, Q.mul(Q.axis(ua, -tU * 0.55), RU), pS); set('uarm2' + S, RU, V.add(pS, Q.rot(RU, V.sub(b['uarm2' + S].p, b['uarm1' + S].p))));
      set('farm1' + S, Q.mul(Q.axis(fa, tF * 0.18), RF), r.m); set('farm2' + S, Q.mul(Q.axis(fa, tF * 0.62), RF), V.add(r.m, Q.rot(RF, V.sub(b['farm2' + S].p, b['farm1' + S].p))));
      set('hand' + S, RHn, r.t);
    }
    // ---- 脚 ----
    for (const S of ['R', 'L']) {
      const g = S === 'R' ? 1 : -1, h = V.add(pPel, Q.rot(RP, V.sub(b['thigh' + S].p, b.pelvis.p)));
      const pole = V.lerp([1, 0.25, g * (0.05 + 0.10 * sp)], [1, 0.1, g * 0.04], rw);
      const r = ik(h, ank[S], L['th' + S], L['sh' + S], pole), hinge = V.cross(r.p, r.u);
      set('thigh' + S, Rof('thigh' + S, Q.basis(V.sub(r.m, h), hinge)), h); set('shin' + S, Rof('shin' + S, Q.basis(V.sub(r.t, r.m), hinge)), r.m);
      set('foot' + S, Rof('foot' + S, footQ[S]), r.t);
    }
    out.q = rq; out.p = rp; out.B = B; out.bq = bq; return out;
  }
  // 行列に書き出す（W: 4x4の列優先＝three.js の Matrix4.elements、省略可）
  function write(arr, off, W) {
    for (let i = 0; i < N; i++) {
      const q = out.q[i], x = q[0], y = q[1], z = q[2], w = q[3], bp = i < HUMAN.length ? b[BONES[i]].p : PARTP[i - HUMAN.length], p = out.p[i];
      const r00 = 1 - 2 * (y * y + z * z), r01 = 2 * (x * y - z * w), r02 = 2 * (x * z + y * w), r10 = 2 * (x * y + z * w), r11 = 1 - 2 * (x * x + z * z), r12 = 2 * (y * z - x * w), r20 = 2 * (x * z - y * w), r21 = 2 * (y * z + x * w), r22 = 1 - 2 * (x * x + y * y);
      const tx = p[0] - (r00 * bp[0] + r01 * bp[1] + r02 * bp[2]), ty = p[1] - (r10 * bp[0] + r11 * bp[1] + r12 * bp[2]), tz = p[2] - (r20 * bp[0] + r21 * bp[1] + r22 * bp[2]);
      const o = off + i * 12;
      if (W) {
        for (let r = 0; r < 3; r++) {
          const a = W[r], c2 = W[r + 4], e = W[r + 8];
          arr[o + r * 4] = a * r00 + c2 * r10 + e * r20; arr[o + r * 4 + 1] = a * r01 + c2 * r11 + e * r21; arr[o + r * 4 + 2] = a * r02 + c2 * r12 + e * r22; arr[o + r * 4 + 3] = a * tx + c2 * ty + e * tz + W[r + 12];
        }
      } else { arr[o] = r00; arr[o + 1] = r01; arr[o + 2] = r02; arr[o + 3] = tx; arr[o + 4] = r10; arr[o + 5] = r11; arr[o + 6] = r12; arr[o + 7] = ty; arr[o + 8] = r20; arr[o + 9] = r21; arr[o + 10] = r22; arr[o + 11] = tz; }
    }
  }
  return { solve, write, out, L };
}
// 自転車の部品のバインド位置（クランク角0・ハンドル直進）
const PARTP = [[0, 0, 0], BIKE.htTop, BIKE.front, BIKE.rear, BIKE.bb, [BIKE.bb[0] + BIKE.crank, BIKE.bb[1], BIKE.pedalZ], [BIKE.bb[0] - BIKE.crank, BIKE.bb[1], -BIKE.pedalZ]];
G.CXPose = { V, Q, Poser, BIKE, HUMAN, PARTS, BONES, BI, PARTP };
})(typeof window !== 'undefined' ? window : globalThis);
