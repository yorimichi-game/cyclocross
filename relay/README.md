# オンライン対戦の中継役

アンストッパブル・CX のオンライン対戦で、全員の位置を配るプログラムです。Cloudflare Workers の Durable Objects で動きます（無料プラン）。

- 動いている場所：`wss://unstoppable-cx.yorimichi-game.workers.dev`
- 部屋ごとに1つの `Room` が動きます。だれでも入れる部屋（`open-1` から、60人で次の部屋へ）と、合言葉の部屋があります
- 合言葉そのものは送りません。ゲームの側で、元に戻せない形（SHA-256）にして部屋の名前にします
- 届いたデータは同じ部屋の人に配るだけで、保存しません
- つなげるのは `wrangler.jsonc` の `ORIGINS` に書いたページからだけです

## 直したとき

```
npm i wrangler ws https-proxy-agent
npx wrangler dev --port 8787 --var ORIGINS:http://localhost:8770   # 手元で動かす
node test.mjs                                                     # 手元の中継役をテストする
npx wrangler deploy                                               # Cloudflare に載せる
```

通信の中身を変えて、古い版のゲームと一緒に走れなくなるときは、`relay_client.js` の `VER` を1つ増やします（部屋が分かれます）。
