// アンストッパブル・CX のオンライン対戦の中継役（Cloudflare Workers ＋ Durable Objects）
// 部屋ごとに1つの Room が動き、届いた「いまの状態」を同じ部屋の全員に配る。保存はしない。
import { DurableObject } from 'cloudflare:workers';

const MAX_PEERS = 60;       // 1部屋の上限（レース中の人と、次を待つ人の合計）
const MAX_MSG = 4096;       // 1通の上限（文字数）
const MAX_STATE = 6000;     // 1人分の状態の上限（文字数）
const FLUSH_MS = 50;        // 届いた分をまとめて配る間隔
const QUIET_MS = 50000;     // 生存の合図（15秒ごと）がこれだけ途切れたら、いなくなったとみなす
const PATH = /^\/v\d{1,3}\/(open-[1-9]|key-[0-9a-f]{40})$/;

export default {
  async fetch(req, env) {
    const u = new URL(req.url);
    if (!PATH.test(u.pathname)) return new Response('Unstoppable CX relay', { status: u.pathname === '/' ? 200 : 404 });
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('WebSocket only', { status: 426 });
    if (!String(env.ORIGINS).split(',').includes(req.headers.get('Origin') || '')) return new Response('Forbidden', { status: 403 });
    if (!/^[a-z0-9]{16}$/.test(u.searchParams.get('i') || '') || !/^[a-z0-9]{24}$/.test(u.searchParams.get('k') || '')) return new Response('Bad request', { status: 400 });
    // 部屋は日本に近い場所に作る
    return env.ROOM.get(env.ROOM.idFromName(u.pathname), { locationHint: 'apac' }).fetch(req);
  },
};

export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.peers = new Map();   // 名札 → { ws, key, pr（状態）, at（入った時刻）, ph, n0, n（送信の数えはじめと数） }
    this.pend = new Map(); this.gone = new Set(); this.timer = 0;
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    for (const ws of ctx.getWebSockets()) {   // 眠っていた部屋が起きたとき
      const a = ws.deserializeAttachment(); if (a && ws.readyState === WebSocket.OPEN) this.peers.set(a.id, { ws, key: a.key, pr: a.pr || {}, at: a.at, ph: (a.pr || {}).ph, n0: 0, n: 0 });
    }
  }

  async fetch(req) {
    const q = new URL(req.url).searchParams, id = q.get('i'), key = q.get('k'), now = Date.now();
    const [client, ws] = Object.values(new WebSocketPair()), old = this.peers.get(id);
    if (old && old.key !== key) return new Response('Forbidden', { status: 403 });   // 他人の名札は使えない
    this.sweep(now);
    if (!this.peers.has(id) && this.peers.size >= MAX_PEERS) { ws.accept(); ws.close(4001, 'full'); return new Response(null, { status: 101, webSocket: client }); }
    this.ctx.acceptWebSocket(ws);
    const p = { ws, key, pr: old ? old.pr : {}, at: now, ph: old ? old.ph : undefined, n0: 0, n: 0 };
    this.peers.set(id, p); this.gone.delete(id); this.attach(id, p);
    if (old) try { old.ws.close(4000, 'replaced'); } catch (e) { }
    ws.send(JSON.stringify({ s: Object.fromEntries([...this.peers].map(([k, v]) => [k, v.pr])) }));
    this.queue(id, p.pr);
    if (!(await this.ctx.storage.getAlarm())) await this.ctx.storage.setAlarm(now + 30000);
    return new Response(null, { status: 101, webSocket: client });
  }

  webSocketMessage(ws, msg) {
    const a = ws.deserializeAttachment(), p = a && this.peers.get(a.id); if (!p || p.ws !== ws) return;
    if (typeof msg !== 'string' || msg.length > MAX_MSG) return this.kick(ws, 1009, 'too big');
    const now = Date.now(); if (now - p.n0 > 5000) { p.n0 = now; p.n = 0; } if (++p.n > 150) return this.kick(ws, 4008, 'too fast');
    let patch; try { patch = JSON.parse(msg); } catch (e) { return; } if (!patch || typeof patch !== 'object' || Array.isArray(patch)) return;
    const ok = {}, pr = { ...p.pr };
    for (const k of Object.keys(patch)) { if (!/^[a-z]{1,4}$/.test(k)) continue; ok[k] = patch[k]; if (patch[k] === null) delete pr[k]; else pr[k] = patch[k]; }
    if (JSON.stringify(pr).length > MAX_STATE) return this.kick(ws, 1009, 'too big');
    p.pr = pr; if (pr.ph !== 'race' || p.ph !== 'race') { p.ph = pr.ph; this.attach(a.id, p); }
    this.queue(a.id, ok);
  }
  webSocketClose(ws) { this.left(ws); }
  webSocketError(ws) { this.left(ws); }

  async alarm() { this.sweep(Date.now()); if (this.peers.size) await this.ctx.storage.setAlarm(Date.now() + 30000); }

  attach(id, p) { const { n, ...pr } = p.pr; try { p.ws.serializeAttachment({ id, key: p.key, at: p.at, pr }); } catch (e) { } }   // n：NPC40人分の位置は大きいので残さない
  kick(ws, code, why) { try { ws.close(code, why); } catch (e) { } this.left(ws); }
  left(ws) {
    const a = ws.deserializeAttachment(), p = a && this.peers.get(a.id); if (!p || p.ws !== ws) return;   // つなぎ直したあとの古い線は無視
    this.peers.delete(a.id); if (this.pend.has(a.id)) this.flush();   // 「やめます」の知らせを、いなくなった知らせより先に届ける
    this.gone.add(a.id); this.arm();
  }
  sweep(now) { for (const [, p] of [...this.peers]) { const t = this.ctx.getWebSocketAutoResponseTimestamp(p.ws); if (now - Math.max(p.at, t ? t.getTime() : 0) > QUIET_MS) this.kick(p.ws, 4002, 'quiet'); } }
  queue(id, patch) { this.pend.set(id, Object.assign(this.pend.get(id) || {}, patch)); this.arm(); }
  arm() { if (!this.timer) this.timer = setTimeout(() => { this.timer = 0; this.flush(); }, FLUSH_MS); }
  flush() {
    const m = {}; if (this.pend.size) m.p = Object.fromEntries(this.pend); if (this.gone.size) m.x = [...this.gone]; this.pend.clear(); this.gone.clear();
    const t = JSON.stringify(m); for (const p of this.peers.values()) try { p.ws.send(t); } catch (e) { }
  }
}
