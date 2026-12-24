import WebSocket from 'ws';
// 本番を試すとき：B=wss://unstoppable-cx.yorimichi-game.workers.dev O=https://yorimichi-game.github.io node test.mjs
const PX = process.env.HTTPS_PROXY, agent = PX && (process.env.B || '').startsWith('wss') ? new (await import('https-proxy-agent')).HttpsProxyAgent(PX) : undefined;
const B = process.env.B || 'ws://localhost:8787', O = process.env.O || 'http://localhost:8770', rnd = n => Array.from({ length: n }, () => Math.floor(Math.random() * 36).toString(36)).join(''), SLOW = +(process.env.SLOW || 1), wait = ms => new Promise(r => setTimeout(r, ms * SLOW));
const R = '/v1/key-' + [...crypto.getRandomValues(new Uint8Array(20))].map(x => x.toString(16).padStart(2, '0')).join('');
function C(o = {}) { const c = { id: o.id || rnd(16), key: o.key || rnd(24), got: [], st: {}, code: 0 }; c.ws = new WebSocket(`${B}${o.room || R}?i=${c.id}&k=${c.key}`, { headers: { Origin: o.origin || O }, agent });
  c.ws.on('message', d => { d = String(d); if (d === 'pong') { c.pong = 1; return; } const m = JSON.parse(d); c.got.push(m); c.n = (c.n || 0) + 1; if (m.s) c.st = m.s; for (const k in m.p || {}) { c.st[k] = Object.assign(c.st[k] || {}, m.p[k]); for (const q in c.st[k]) if (c.st[k][q] === null) delete c.st[k][q]; } for (const k of m.x || []) delete c.st[k]; });
  c.ws.on('close', (x, r) => { c.code = x; }); c.ws.on('unexpected-response', (q, r) => { c.http = r.statusCode; }); c.ws.on('error', () => { });
  c.up = new Promise(r => { c.ws.on('open', r); c.ws.on('close', r); c.ws.on('unexpected-response', r); }); const h = setInterval(() => c.ws.readyState === 1 && c.ws.send('ping'), 15000); c.ws.on('close', () => clearInterval(h)); c.send = x => c.ws.send(typeof x === 'string' ? x : JSON.stringify(x)); return c; }
let bad = 0; const ok = (n, v) => { console.log(v ? 'OK  ' : 'NG  ', n); if (!v) bad++; };
const a = C(); await a.up; await wait(200); ok('入ると部屋の全員分が届く', a.got[0] && a.got[0].s && a.id in a.got[0].s);
a.send({ ph: 'lobby', nm: 'あ', rd: false, zz: null }); await wait(150); const b = C(); await b.up; await wait(200); ok('あとから来た人に状態が渡る', b.st[a.id]?.nm === 'あ' && b.id in b.st); ok('先にいた人に知らせが届く', b.id in a.st);
b.send({ ph: 'lobby', nm: 'い', go: { r: 'x' } }); await wait(150); ok('変更が届く', a.st[b.id]?.nm === 'い' && a.st[b.id].go.r === 'x'); b.send({ go: null }); await wait(150); ok('消した項目が消える', !('go' in a.st[b.id]));
b.send('{"__proto__":{"q":1},"constructor":5,"nm":"う"}'); await wait(150); ok('変な項目は通さない', a.st[b.id].nm === 'う' && a.st[b.id].q === undefined && !JSON.stringify(a.got.at(-1)).includes('constructor'));
const t = C({ id: b.id }); await t.up; await wait(100); ok('他人の名札は使えない(403)', t.http === 403); const t2 = C({ origin: 'https://evil.example' }); await t2.up; await wait(100); ok('よそのページからは403', t2.http === 403); const t3 = C({ room: '/v1/xxx' }); await t3.up; await wait(100); ok('知らない部屋は404', t3.http === 404);
const b2 = C({ id: b.id, key: b.key }); await b2.up; await wait(300); ok('つなぎ直すと古い線が切れる', b.code === 4000); ok('つなぎ直しても状態が残る・いなくならない', b2.st[b.id]?.nm === 'う' && a.st[b.id]?.nm === 'う' && !a.got.some(m => (m.x || []).includes(b.id)));
a.send('ping'); await wait(150); ok('生存の合図に返事', a.pong); a.send('x'.repeat(5000)); await wait(200); ok('大きすぎる送信は切る', a.code === 1009); ok('抜けたことが届く', !(a.id in b2.st));
const f = C(); await f.up; for (let i = 0; i < 200; i++) f.ws.readyState === 1 && f.send({ k: i }); await wait(400); ok('送りすぎは切る', f.code === 4008);
await wait(process.env.HIB ? +process.env.HIB : 0); if (process.env.HIB) { const g = C(); await g.up; await wait(300); ok('部屋が眠ったあとも状態が残る', g.st[b.id]?.nm === 'う'); g.ws.close(); }
const many = []; for (let i = 0; i < 59; i++) { const c = C(); many.push(c); } await Promise.all(many.map(c => c.up)); await wait(500); const ov = C(); await ov.up; await wait(1500); ok('60人で満員(4001)', ov.code === 4001 && Object.keys(b2.st).length === 60);
for (const c of many) c.ws.close(); await wait(400); ok('全員抜けると1人', Object.keys(b2.st).length === 1);
// 負荷：N人が1秒8回
const N = +(process.env.N || 40), S = +(process.env.S || 10), cs = Array.from({ length: N }, () => C({ room: R.replace(/.$/, 'f').replace('key-0', 'key-1') })); await Promise.all(cs.map(c => c.up)); await wait(500); const lat = []; const t0 = performance.now();
cs.forEach((c, i) => c.ws.on('message', d => { d = String(d); if (d[0] !== '{') return; const m = JSON.parse(d); for (const k in m.p || {}) if (k !== c.id && m.p[k].t) lat.push(performance.now() - m.p[k].t); }));
await new Promise(r => { let k = 0; const h = setInterval(() => { k++; cs.forEach((c, i) => c.send({ ph: 'race', k, d: 1234.56, u: 1.23, v: 9.87, s: 'ride', t: performance.now(), n: i ? null : 'x'.repeat(420) })); if (k >= S * 8) { clearInterval(h); setTimeout(r, 400); } }, 125); });
lat.sort((x, y) => x - y); ok(`負荷 ${N}人 ${S}秒：切断${cs.filter(c => c.code).length} 届いた${lat.length}/${N * (N - 1) * S * 8} 遅れ 中央${lat[lat.length >> 1]?.toFixed(0)}ms 95%${lat[Math.floor(lat.length * .95)]?.toFixed(0)}ms`, !cs.some(c => c.code)); cs.forEach(c => c.ws.close()); b2.ws.close(); await wait(200); console.log(bad ? 'NG ' + bad : 'ALL OK'); process.exit(0);
