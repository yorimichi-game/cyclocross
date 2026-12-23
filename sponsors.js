/* sponsors.js — コース脇の幕・のぼり・ゲートに出るスポンサーの一覧（会社名はすべて架空）
   差し替え方：
   ・name（大きい文字）、sub（小さい文字）、bg（地の色）、fg（文字の色）、ac（差し色）、mark（印の種類）を書き換える
   ・本物のスポンサーのロゴ画像を使うとき： img:'logo.png' を足す（4:1 の横長の画像。index.html と同じ場所に置く）
   ・open:true は「スポンサー募集中」の幕。本物が決まったら、その枠を差し替えていく
   ・n は出る回数の重み（大きいほど多く出る） */
window.CX_SPONSORS = {
  event: 'CYCLO-CROSS',
  // 横長の幕（16種類まで）
  banners: [
    { name: 'ヨリミチ製菓', sub: '補給は、寄り道から。', bg: '#f2b33d', fg: '#3a1f10', ac: '#d8402a', mark: 'cookie', n: 3 },
    { name: 'MUDLARK', sub: 'TIRES ― 泥に、かみつけ。', bg: '#17171b', fg: '#f4f1e8', ac: '#e8452c', mark: 'tread', n: 3 },
    { name: 'スポンサー募集中', sub: 'この幕、空いています。', bg: '#ffffff', fg: '#d8321f', ac: '#d8321f', open: true, n: 4 },
    { name: 'タヌキ急便', sub: '化けてでも、届けます。', bg: '#1f6b4a', fg: '#ffffff', ac: '#ffd23f', mark: 'leaf', n: 3 },
    { name: 'かつぎ湯', sub: '肩にきく。階段のあとに。', bg: '#2a4fa3', fg: '#ffffff', ac: '#ff8f8f', mark: 'steam', n: 2 },
    { name: 'YOUR LOGO HERE', sub: 'スポンサー募集中', bg: '#ffd400', fg: '#141414', ac: '#141414', open: true, n: 3 },
    { name: 'パンク堂', sub: '自転車修理 ― 交換はお早めに', bg: '#e5e2da', fg: '#1d2a44', ac: '#e8452c', mark: 'patch', n: 2 },
    { name: 'わだち珈琲', sub: '深い、ほど、うまい。', bg: '#4a2c1c', fg: '#f3e2c4', ac: '#d49a52', mark: 'cup', n: 2 },
    { name: 'どろんこクリーニング', sub: '白いウェア、承ります。', bg: '#7ecbe8', fg: '#123a5a', ac: '#ffffff', mark: 'bubble', n: 2 },
    { name: '三周製麺', sub: 'のびる前に、ゴール。', bg: '#c22a22', fg: '#fff3d6', ac: '#ffd23f', mark: 'bowl', n: 2 },
    { name: 'ここに御社の名前を', sub: 'スポンサー募集中 ・ 時速30kmで目に入ります', bg: '#ffffff', fg: '#1c1c1c', ac: '#e8452c', open: true, n: 3 },
    { name: 'NORTHWIND', sub: 'SNOW GEAR', bg: '#e9f1f6', fg: '#1b4f7a', ac: '#58a9d8', mark: 'snow', n: 2 },
    { name: '激坂不動産', sub: '眺めだけは、保証します。', bg: '#5b3d8f', fg: '#ffffff', ac: '#ffc94d', mark: 'hill', n: 2 },
    { name: '広告主さま募集', sub: 'ただいま、この場所が空いています', bg: '#1a1a1a', fg: '#ffe14d', ac: '#ffe14d', open: true, n: 2 },
    { name: 'KOMOREBI', sub: 'OUTDOOR & CAMP', bg: '#d9dfc3', fg: '#33502a', ac: '#e39a2d', mark: 'sun', n: 2 },
    { name: 'よりみちシクロ', sub: 'YORIMICHI CX TEAM', bg: '#e8452c', fg: '#ffffff', ac: '#1b1b20', mark: 'wheel', n: 2 },
  ],
  // たて長ののぼり（6種類まで）
  flags: [
    { name: 'スポンサー募集中', bg: '#ffd400', fg: '#141414', ac: '#d8321f', open: true },
    { name: 'シクロクロス', bg: '#e8452c', fg: '#ffffff', ac: '#1b1b20' },
    { name: 'ヨリミチ製菓', bg: '#f2b33d', fg: '#3a1f10', ac: '#d8402a' },
    { name: 'スポンサー募集中', bg: '#ffffff', fg: '#d8321f', ac: '#d8321f', open: true },
    { name: 'タヌキ急便', bg: '#1f6b4a', fg: '#ffffff', ac: '#ffd23f' },
    { name: 'わだち珈琲', bg: '#4a2c1c', fg: '#f3e2c4', ac: '#d49a52' },
  ],
  // 空気でふくらむアーチ（banners の何番目を使うか。0から数える）
  arches: [1, 2],
  // 出店のテント（banners の何番目を使うか）
  booths: [7, 9, 0, 6],
};
