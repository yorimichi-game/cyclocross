// オンライン対戦の通信。Cloudflare の中継役（relay/）につなぎ、claude.ai の room と同じ呼び方で使えるようにする
window.CXNET = (() => {
  'use strict';
  const BASE = window.CXNET_URL || 'wss://unstoppable-cx.yorimichi-game.workers.dev', VER = 1;
  const rnd = n => { const a = crypto.getRandomValues(new Uint8Array(n)); return [...a].map(x => (x % 36).toString(36)).join(''); };
  const ME = rnd(16), KEY = rnd(24), GAP = 90;
  function join(name) {   // つながったら部屋を返す。満員なら code:'full'
    return new Promise((resolve, reject) => {
      let ws = null, up = false, over = false, tries = 0, reT = 0, sendT = 0, sentAt = 0, heardAt = 0, waitEcho = 0, dirty = null, mine = {}, seen = new Map(), list = [], fns = [];
      const peer = (id, pr) => Object.freeze({ peer: id, by: null, isMe: id === ME, sameTab: id === ME, kind: 'viewer', guest: false, presence: Object.freeze(pr), updatedAt: Date.now() });
      const put = (id, pr) => seen.set(id, peer(id, pr));
      const merge = (a, b) => { const o = { ...a }; for (const k of Object.keys(b || {})) if (/^[a-z]{1,4}$/.test(k)) { if (b[k] === null) delete o[k]; else o[k] = b[k]; } return o; };
      const tell = () => { list = Object.freeze([...seen.values()]); for (const f of fns) f({ peers: list }); };
      const flush = () => { sendT = 0; if (!up || !dirty || ws.readyState !== 1) return; ws.send(JSON.stringify(dirty)); dirty = null; sentAt = performance.now(); if (!waitEcho) waitEcho = sentAt; };
      const push = () => { if (!sendT) sendT = setTimeout(flush, Math.max(0, GAP - (performance.now() - sentAt))); };
      function hear(e) {
        heardAt = performance.now(); if (e.data === 'pong') return; let m; try { m = JSON.parse(e.data); } catch (x) { return; }
        if (m.s) {   // 部屋の全員分。つなぎ直したときもここから
          up = true; tries = 0; waitEcho = 0; seen = new Map(); for (const id of Object.keys(m.s)) if (id !== ME) put(id, merge({}, m.s[id])); put(ME, mine);
          if (Object.keys(mine).length) { dirty = { ...mine }; flush(); } resolve(room); tell(); return;
        }
        for (const id of Object.keys(m.p || {})) { if (id === ME) { waitEcho = 0; continue; } const o = seen.get(id); put(id, merge(o ? o.presence : {}, m.p[id])); }
        for (const id of m.x || []) if (id !== ME) seen.delete(id);
        tell();
      }
      function open() {
        clearTimeout(reT); reT = 0; if (over) return; const w = ws = new WebSocket(`${BASE}/v${VER}/${name}?i=${ME}&k=${KEY}`); heardAt = performance.now();
        w.onmessage = e => { if (w === ws) hear(e); };
        w.onclose = e => { if (w !== ws) return; ws = null; const was = up; up = false; if (over) return; if (e.code === 4001 && !was) return end('full'); again(); };
      }
      function again() { if (over || reT) return; if (++tries > 4 && !seen.size) return end('failed'); reT = setTimeout(open, Math.min(8000, 250 * 2 ** (tries - 1))); }
      function drop() { const w = ws; ws = null; up = false; if (w) { try { w.close(); } catch (e) { } } again(); }
      function end(code) { over = true; clearInterval(beat); clearTimeout(reT); clearTimeout(sendT); removeEventListener('online', wake); document.removeEventListener('visibilitychange', wake); if (ws) { const w = ws; ws = null; try { w.close(1000); } catch (e) { } } up = false; fns = []; reject(Object.assign(new Error(code), { code })); }
      const wake = () => { if (document.hidden || over) return; if (reT) { tries = 0; open(); } else if (up && ws.readyState === 1) { ws.send('ping'); const t = performance.now(); setTimeout(() => { if (up && heardAt < t) drop(); }, 3000); } };
      let ping = 0; const beat = setInterval(() => {   // 15秒ごとに生存の合図。返事が来なければつなぎ直す
        const now = performance.now(); if (ws && ws.readyState > 1) return drop(); if (ws && now - heardAt > (up ? 35000 : 8000)) return drop(); if (up && waitEcho && now - waitEcho > 3000 && heardAt < waitEcho) return drop();
        if (up && now - ping > 14500) { ping = now; ws.send('ping'); }
      }, 1000);
      addEventListener('online', wake); document.addEventListener('visibilitychange', wake);
      const room = {
        name, peers: () => list, connected: () => up,
        onPeers: f => { fns.push(f); queueMicrotask(() => { if (fns.includes(f)) f({ peers: list }); }); return () => { fns = fns.filter(x => x !== f); }; },
        presence: async patch => { mine = merge(mine, patch); dirty = Object.assign(dirty || {}, JSON.parse(JSON.stringify(patch))); put(ME, mine); list = Object.freeze([...seen.values()]); if (up) push(); },
        leave: async () => { if (over) return; clearTimeout(sendT); flush(); end('left'); },
      };
      open();
    });
  }
  return {
    // key があれば合言葉の部屋、なければ「だれでも」の部屋（満員なら次の部屋へ）
    async open(key) { if (key) return join('key-' + key); for (let n = 1; ; n++) try { return await join('open-' + n); } catch (e) { if (e.code !== 'full' || n >= 5) throw e; } },
  };
})();
