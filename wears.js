/* wears.js — ガチャで出るウェア25種類（チームとスポンサーはすべて架空。柄はこのゲームのためのオリジナル）
   柄は「重ね塗り」の一覧。L の1行 = [種類, 場所, 色, 濃さ, A, B, C, D, E, F]
   場所：1=胴 2=そで 4=パンツ（足し算）、+8=前だけ、+16=背中だけ。高さの単位はm（すそ0.98〜えり1.45。そでは肩1.36〜ひじ1.12） */
(function (G) {
'use strict';
const BAND = 1, STRIPE = 2, VBAND = 3, VSTRIPE = 4, DOTS = 5, BLOB = 6, RAYS = 7, WAVE = 8, TRI = 9, DISC = 10, GRAD = 11, ZIG = 12, CONTOUR = 13, BUBBLE = 14, SCALE = 15, STAIR = 16, LEAF = 17, BOX = 18, TREAD = 19;
const l = (t, reg, c, al, ...p) => [t, reg, c, al, ...p, 0, 0, 0, 0, 0, 0].slice(0, 10);
// text: [前の高さ, 幅, 色, 背中の高さ, 幅, 色, ももの色]  kit: 胴・そで（えり）・差し色・パンツ・ヘルメット・シューズ
const W = [
  { name: '深煎りウール', team: 'わだち珈琲', era: "'74", kit: [0xf1e4c8, 0xf1e4c8, 0x5a3320, 0x1d1512, 0xf1e4c8, 0x1b1816], sock: 0xf4efe2, glove: 0x5a3320, short: 1, text: [1.262, .20, 0xf6ead0, 1.262, .20, 0xf6ead0, 0xf1e4c8],
    L: [l(BAND, 3, 0x5a3320, 1, 0, 0, 1.222, 1.302), l(BAND, 3, 0xc98a45, 1, 0, 0, 1.200, 1.212), l(BAND, 3, 0xc98a45, 1, 0, 0, 1.312, 1.324)] },
  { name: '三本麺', team: '三周製麺', era: "'76", kit: [0x1c2a52, 0x1c2a52, 0xf6efdd, 0x121a33, 0xf6efdd, 0x16161a], sock: 0xf6efdd, glove: 0x1c2a52, short: 1, text: [1.335, .165, 0xf6efdd, 1.335, .165, 0xf6efdd, 0xf6efdd],
    L: [l(STRIPE, 3, 0xf6efdd, 1, 0, 0, 1.180, 1.294, .038, .42), l(BAND, 4, 0xf6efdd, 1, 0, 0, .630, .644), l(BAND, 4, 0xc22a22, 1, 0, 0, .654, .668)] },
  { name: '緑のたすき', team: 'よりみちシクロ', era: "'78", kit: [0x1f5c3d, 0xf0c53a, 0x1f5c3d, 0x14231b, 0xf0c53a, 0x18181a], sock: 0xf2f2f0, glove: 0x1f5c3d, short: 1, text: [1.268, .215, 0x1f5c3d, 1.268, .215, 0x1f5c3d, 0xf0c53a],
    L: [l(BAND, 1, 0xf0c53a, 1, 0, 0, 1.230, 1.306), l(BAND, 1, 0xf0c53a, 1, 0, 0, 1.206, 1.216), l(BAND, 2, 0x1f5c3d, 1, 0, 0, 1.205, 1.250), l(BAND, 4, 0xf0c53a, 1, 0, 0, .628, .664)] },
  { name: '藍のれん', team: 'かつぎ湯', era: "'72", kit: [0x24407f, 0xf4f0e6, 0x24407f, 0x151f3d, 0xf4f0e6, 0x1a1a1c], sock: 0xf4f0e6, glove: 0x24407f, short: 0, text: [1.236, .20, 0xf4f0e6, 1.250, .20, 0xf4f0e6, 0xf4f0e6],
    L: [l(BAND, 1, 0xf4f0e6, 1, 0, 0, 1.308, 2), l(BAND, 1, 0xd9483b, 1, 0, 0, 1.288, 1.300), l(BAND, 2, 0xd9483b, 1, 0, 0, 1.205, 1.222), l(BAND, 1, 0xf4f0e6, 1, 0, 0, 1.020, 1.028)] },
  { name: '化かし屋', team: 'タヌキ急便', era: "'79", kit: [0xd39a35, 0x1f5a3e, 0xf5ead0, 0x17211b, 0xd39a35, 0x3b2618], sock: 0xf5ead0, glove: 0x1f5a3e, short: 0, text: [1.290, .175, 0x17402c, 1.262, .175, 0x17402c, 0xd39a35],
    L: [l(VBAND, 1, 0xf5ead0, 1, -.16, 0, .104, .114), l(VBAND, 1, 0x1f5a3e, 1, -.16, 0, .114, 1), l(BAND, 1, 0x3b2618, 1, 0, 0, 1.340, 2), l(BAND, 4, 0xd39a35, 1, 0, 0, .628, .650)] },

  { name: 'ななめ走り', team: 'MUDLARK', era: "'83", kit: [0xf6f6f3, 0x5a2d91, 0x18a7a3, 0x15151a, 0xffffff, 0xffffff], sock: 0xffffff, glove: 0x5a2d91, short: 1, text: [1.318, .185, 0x5a2d91, 1.292, .185, 0x5a2d91, 0xffffff],
    L: [l(BAND, 1, 0x18a7a3, 1, .62, 0, 1.180, 1.234), l(BAND, 1, 0x5a2d91, 1, .62, 0, 1.112, 1.166), l(BAND, 1, 0xf0467f, 1, .62, 0, 1.044, 1.098), l(BAND, 2, 0xf0467f, 1, 0, 0, 1.215, 1.245), l(VBAND, 4, 0x18a7a3, 1, 0, 0, .185, 1)] },
  { name: '北風シェブロン', team: 'NORTHWIND', era: "'85", kit: [0xe6f2fa, 0x0f3468, 0x58a9d8, 0x0b1f3d, 0xffffff, 0xe6f2fa], sock: 0xffffff, glove: 0x0f3468, short: 1, text: [1.340, .150, 0xffffff, 1.330, .150, 0xffffff, 0xe6f2fa],
    L: [l(BAND, 1, 0x9fd0ee, 1, 0, -.62, 1.075, 1.115), l(BAND, 1, 0x58a9d8, 1, 0, -.62, 1.128, 1.172), l(BAND, 1, 0x2a72b8, 1, 0, -.62, 1.185, 1.232), l(BAND, 1, 0x0f3468, 1, 0, -.62, 1.246, 3), l(STRIPE, 2, 0x58a9d8, 1, 0, 0, 1.17, 1.245, .025, .55)] },
  { name: '18パーセント', team: '激坂不動産', era: "'86", kit: [0x5b3d8f, 0xffc94d, 0xffffff, 0x1f1633, 0xffc94d, 0xffffff], sock: 0xffffff, glove: 0x5b3d8f, short: 1, text: [1.318, .185, 0xffffff, 1.298, .185, 0xffffff, 0xffc94d],
    L: [l(STAIR, 1, 0xffc94d, 1, .040, .030, 1.120, 1.182), l(STAIR, 1, 0xffffff, 1, .040, .030, 1.090, 1.106), l(STAIR, 1, 0x2a1b4d, 1, .040, .030, .5, 1.076), l(BAND, 2, 0x5b3d8f, 1, 0, 0, 1.215, 1.262)] },
  { name: 'つぎはぎドット', team: 'パンク堂', era: "'88", kit: [0xf4f3ee, 0xf0622d, 0x1d2a44, 0x1d2a44, 0xf4f3ee, 0xf0622d], sock: 0xf4f3ee, glove: 0x1d2a44, short: 1, text: [1.290, .165, 0x1d2a44, 1.272, .165, 0x1d2a44, 0xf4f3ee],
    L: [l(DOTS, 1, 0xf0622d, 1, .078, .36, 0, .5), l(DOTS, 1, 0xf4f3ee, 1, .078, .10, 0, .5), l(BAND, 1, 0xf4f3ee, 1, 0, 0, 1.244, 1.330), l(BAND, 1, 0x1d2a44, 1, 0, 0, 1.234, 1.244), l(BAND, 1, 0x1d2a44, 1, 0, 0, 1.330, 1.340), l(DOTS, 4, 0xf0622d, 1, .078, .30, 0, .5)] },
  { name: '木もれ日ストライプ', team: 'KOMOREBI', era: "'89", kit: [0x2f6b3a, 0xf6d860, 0x2f6b3a, 0x173020, 0xf6d860, 0xffffff], sock: 0xffffff, glove: 0x2f6b3a, short: 1, text: [1.302, .190, 0x21502b, 1.285, .190, 0x21502b, 0xf6d860],
    L: [l(VSTRIPE, 1, 0xb7d24c, 1, .046, .5, .9, 1.262), l(VSTRIPE, 1, 0xf6d860, 1, .046, .16, .9, 1.262), l(BAND, 1, 0xf6d860, 1, 0, 0, 1.262, 3), l(BAND, 1, 0xffffff, 1, 0, 0, 1.252, 1.262), l(VSTRIPE, 4, 0xb7d24c, 1, .046, .3, .55, .74)] },

  { name: 'あわあわ', team: 'どろんこクリーニング', era: "'91", kit: [0x2fb4e6, 0xf2529c, 0xffe14d, 0x2b2272, 0xffe14d, 0xffffff], sock: 0xffffff, glove: 0xf2529c, short: 1, text: [1.302, .220, 0x231a66, 1.285, .220, 0x231a66, 0xffffff],
    L: [l(WAVE, 1, 0x2b2272, 1, .020, 34, .5, 1.075), l(WAVE, 1, 0xf2529c, 1, .020, 34, 1.075, 1.115), l(WAVE, 1, 0xffe14d, 1, .020, 34, 1.115, 1.130), l(BUBBLE, 3, 0xffffff, .95, .062, .62, 0, 1.09, 1.60, 3), l(BUBBLE, 1, 0xbfeaff, 1, .034, .5, 0, .98, 1.20, 9), l(BAND, 1, 0xffffff, 1, 0, 0, 1.268, 1.336), l(BUBBLE, 4, 0x2fb4e6, 1, .05, .5, 0, .5, .8, 5)] },
  { name: 'キャンディ紙ふぶき', team: 'ヨリミチ製菓', era: "'93", kit: [0xff86b8, 0x22c1b8, 0xffd83d, 0x3a1f5c, 0xffd83d, 0xffffff], sock: 0xffffff, glove: 0x22c1b8, short: 1, text: [1.290, .190, 0xd8302a, 1.272, .190, 0xd8302a, 0xffffff],
    L: [l(TRI, 1, 0xffd83d, 1, .050, .34, 0, .5, 1), l(TRI, 1, 0x22c1b8, 1, .050, .26, 0, .5, 7), l(TRI, 1, 0x7a3fd0, 1, .050, .14, 0, .5, 13), l(TRI, 2, 0xffd83d, 1, .050, .4, 0, .5, 4), l(BAND, 1, 0xffffff, 1, 0, 0, 1.246, 1.334), l(BAND, 1, 0xd8302a, 1, 0, 0, 1.252, 1.257), l(BAND, 1, 0xd8302a, 1, 0, 0, 1.323, 1.328), l(TRI, 4, 0xff86b8, 1, .050, .4, 0, .5, 2)] },
  { name: '落ち葉隠れ', team: 'タヌキ急便', era: "'94", kit: [0x17432f, 0xe2762a, 0xffd23f, 0x1b1410, 0xe2762a, 0xffffff], sock: 0xffffff, glove: 0x17432f, short: 0, text: [1.300, .180, 0xffffff, 1.280, .180, 0xffffff, 0xffd23f],
    L: [l(LEAF, 1, 0xe2762a, 1, .066, .75, 0, .9, 1.6, 2), l(LEAF, 1, 0xffd23f, 1, .052, .55, 0, .9, 1.6, 8), l(LEAF, 1, 0xb8321f, 1, .058, .5, 0, .9, 1.6, 15), l(LEAF, 2, 0x17432f, 1, .060, .7, 0, .9, 1.6, 4), l(BAND, 1, 0x17432f, 1, 0, 0, 1.258, 1.340), l(BAND, 1, 0xffd23f, 1, 0, 0, 1.250, 1.258), l(LEAF, 4, 0xe2762a, 1, .066, .7, 0, .5, .85, 6)] },
  { name: '泥まみれ', team: 'MUDLARK', era: "'96", kit: [0xc9e21f, 0x17171b, 0xc9e21f, 0x17171b, 0xc9e21f, 0x17171b], sock: 0xc9e21f, glove: 0x17171b, short: 0, text: [1.318, .200, 0x17171b, 1.300, .200, 0x17171b, 0xc9e21f],
    L: [l(BLOB, 1, 0x7a4a26, 1, 26, .44, 1.36, 1.02, 1, 3), l(BLOB, 1, 0x3b2414, 1, 30, .50, 1.30, .98, 1, 8), l(BLOB, 1, 0x17171b, 1, 52, .56, 1.28, .96, 1, 14), l(TREAD, 2, 0x3a3a40, 1, .036, .030, .7, .55), l(TREAD, 4, 0x2c2c31, 1, .040, .034, .7, .55)] },
  { name: 'どんぶり', team: '三周製麺', era: "'97", kit: [0xc22a22, 0xc22a22, 0xffd23f, 0x201010, 0xffffff, 0xffffff], sock: 0xffffff, glove: 0xffd23f, short: 1, text: [1.290, .185, 0xfff3d6, 1.290, .185, 0xfff3d6, 0xffd23f],
    L: [l(VSTRIPE, 1, 0xfbe3a4, 1, .0215, .62, .9, 1.200, .0060, 60), l(ZIG, 1, 0xffd23f, 1, .020, 26, 1.212, 1.222), l(BAND, 1, 0xffd23f, 1, 0, 0, 1.236, 1.242), l(DISC, 9, 0xffffff, 1, -.082, 1.140, 0, .036), l(DISC, 9, 0xff7aa8, 1, -.082, 1.140, .014, .021), l(ZIG, 2, 0xffd23f, 1, .020, 26, 1.205, 1.217), l(BAND, 2, 0xffd23f, 1, 0, 0, 1.178, 1.186)] },

  { name: '銀のうねり', team: 'NORTHWIND', era: "'03", kit: [0xc9d2dc, 0x1b4f9c, 0xffffff, 0x10151f, 0xffffff, 0xffffff], sock: 0xffffff, glove: 0x1b4f9c, short: 1, text: [1.300, .200, 0x123a78, 1.280, .200, 0x123a78, 0xc9d2dc],
    L: [l(WAVE, 1, 0x1b4f9c, 1, .045, 11, .5, 1.130), l(WAVE, 1, 0xffffff, 1, .045, 11, 1.130, 1.152), l(WAVE, 1, 0x58a9d8, 1, .045, 11, 1.152, 1.178), l(VBAND, 1, 0x1b4f9c, 1, .10, 0, .150, 1), l(WAVE, 2, 0xc9d2dc, 1, .02, 20, 1.200, 1.236), l(VBAND, 4, 0x1b4f9c, 1, .0, 0, .182, 1)] },
  { name: 'ご来光', team: '激坂不動産', era: "'05", kit: [0x5a2f86, 0x2a1b4d, 0xffc94d, 0x1c1233, 0xffffff, 0xffc94d], sock: 0xffffff, glove: 0x2a1b4d, short: 1, text: [1.318, .190, 0xffffff, 1.298, .190, 0xffffff, 0xffc94d],
    L: [l(GRAD, 1, 0xe85a5f, 1, 0, 0, 1.28, 1.16), l(GRAD, 1, 0xffc060, 1, 0, 0, 1.19, 1.08), l(DISC, 9, 0xfff3c9, 1, 0, 1.128, 0, .046), l(ZIG, 1, 0x9a4f9e, 1, .060, 6.2, .5, 1.112), l(ZIG, 1, 0x5b3d8f, 1, .055, 8.5, .5, 1.070), l(ZIG, 1, 0x2a1b4d, 1, .040, 13, .5, 1.028), l(BAND, 2, 0xffc060, 1, 0, 0, 1.205, 1.217), l(BAND, 2, 0xe85a5f, 1, 0, 0, 1.180, 1.198)] },
  { name: '湯けむり青海波', team: 'かつぎ湯', era: "'06", kit: [0xf7f9fb, 0x2a4fa3, 0xff8f8f, 0x16244d, 0xffffff, 0x2a4fa3], sock: 0xffffff, glove: 0x2a4fa3, short: 1, text: [1.305, .180, 0x2a4fa3, 1.285, .180, 0x2a4fa3, 0xffffff],
    L: [l(SCALE, 1, 0x2a4fa3, 1, .060, 3, 1.250, 1.02), l(BAND, 1, 0xff8f8f, 1, 0, 0, 1.262, 1.270), l(SCALE, 2, 0xf7f9fb, .95, .060, 3, 2, 1.6), l(SCALE, 4, 0x5b86d8, 1, .060, 3, 2, 1.6)] },
  { name: 'こぼれ光', team: 'KOMOREBI', era: "'08", kit: [0x1d3a26, 0x1d3a26, 0xcfe36a, 0x101c14, 0xcfe36a, 0xffffff], sock: 0xffffff, glove: 0x1d3a26, short: 1, text: [1.312, .195, 0xf4f6d8, 1.292, .195, 0xf4f6d8, 0xcfe36a],
    L: [l(DOTS, 1, 0x7fae3e, 1, .026, .56, 1.300, .98), l(DOTS, 1, 0xe9f08a, 1, .026, .30, 1.200, .98), l(DOTS, 2, 0x7fae3e, 1, .026, .52, 1.330, 1.12), l(DOTS, 4, 0x7fae3e, 1, .026, .46, .60, .95)] },
  { name: 'カップの輪じみ', team: 'わだち珈琲', era: "'09", kit: [0xe3cfb0, 0x3a2216, 0xd49a52, 0x241610, 0xffffff, 0x3a2216], sock: 0xffffff, glove: 0x3a2216, short: 1, text: [1.310, .185, 0x3a2216, 1.290, .185, 0x3a2216, 0xe3cfb0],
    L: [l(BUBBLE, 1, 0x8a5a34, .85, .120, .9, .10, .9, 1.6, 21), l(BUBBLE, 1, 0xb98654, .6, .090, .7, .12, .9, 1.6, 4), l(STRIPE, 1, 0x3a2216, 1, .75, 0, 1.020, 1.080, .030, .55), l(BAND, 2, 0xd49a52, 1, 0, 0, 1.210, 1.222), l(BAND, 1, 0xe3cfb0, .85, 0, 0, 1.276, 1.344)] },

  { name: '寄り道の夕焼け', team: 'よりみちシクロ', era: "'21", kit: [0x2b1d5c, 0xffb347, 0xffffff, 0x1c133d, 0xffffff, 0xffffff], sock: 0xffb347, glove: 0x2b1d5c, short: 1, modern: 1, text: [1.292, .170, 0xffffff, 1.272, .170, 0xffffff, 0xffffff],
    L: [l(GRAD, 1, 0xb52d6d, 1, 0, 0, 1.02, 1.17), l(GRAD, 1, 0xf0533a, 1, 0, 0, 1.13, 1.27), l(GRAD, 1, 0xffb347, 1, 0, 0, 1.25, 1.40), l(STRIPE, 1, 0xffffff, .16, 0, 0, .98, 1.22, .016, .25), l(GRAD, 2, 0xf0533a, 1, 0, 0, 1.27, 1.10)] },
  { name: 'オーロラ', team: 'NORTHWIND', era: "'22", kit: [0x0b1d3a, 0x0b1d3a, 0x3ff0c0, 0x081428, 0x0b1d3a, 0xffffff], sock: 0x3ff0c0, glove: 0x0b1d3a, short: 1, modern: 1, text: [1.305, .170, 0xffffff, 1.285, .170, 0xffffff, 0x3ff0c0],
    L: [l(TRI, 1, 0x14507a, 1, .040, 1.0, 1.34, 1.05, 3), l(TRI, 1, 0x1fa79a, 1, .040, .95, 1.27, 1.00, 11), l(TRI, 1, 0x3ff0c0, 1, .040, .6, 1.20, .98, 17), l(TRI, 1, 0x7a5cf0, 1, .040, .22, 1.34, 1.05, 23), l(TRI, 2, 0x1fa79a, 1, .040, .9, 1.28, 1.12, 5), l(TRI, 4, 0x14507a, 1, .040, .8, .72, 1.0, 9)] },
  { name: '等高線', team: 'MUDLARK', era: "'23", kit: [0x121216, 0x121216, 0xe4ff3a, 0x121216, 0x121216, 0xe4ff3a], sock: 0x121216, glove: 0xe4ff3a, short: 1, modern: 1, text: [1.305, .185, 0xe4ff3a, 1.285, .185, 0xe4ff3a, 0xe4ff3a],
    L: [l(CONTOUR, 3, 0xe4ff3a, .95, 8, 9, .030, .3, 3, 2), l(CONTOUR, 4, 0xe4ff3a, .95, 8, 9, .030, .85, 3, 2), l(BAND, 1, 0x121216, 1, 0, 0, 1.278, 1.332)] },
  { name: '一本勝負', team: 'パンク堂', era: "'24", kit: [0xf5f4f0, 0xf5f4f0, 0xff5a4a, 0x1d2a44, 0xf5f4f0, 0xf5f4f0], sock: 0xff5a4a, glove: 0x1d2a44, short: 1, modern: 1, text: [1.300, .120, 0x1d2a44, 1.285, .140, 0x1d2a44, 0xf5f4f0],
    L: [l(VBAND, 1, 0xff5a4a, 1, 0, 1, .088, .118), l(VBAND, 1, 0x1d2a44, 1, 0, 1, .124, .128), l(VBAND, 2, 0xff5a4a, 1, 0, 1, 0, 9), l(VBAND, 4, 0xff5a4a, 1, 0, 1, .185, 9)] },
  { name: 'この服、空いてます', team: 'スポンサー募集中', word: 'YOUR LOGO HERE', era: "'25", kit: [0xffd400, 0x141414, 0xffd400, 0x141414, 0xffd400, 0x141414], sock: 0x141414, glove: 0xffd400, short: 0, modern: 1, text: [1.262, .205, 0x141414, 1.262, .205, 0x141414, 0xffd400],
    L: [l(BOX, 1, 0x141414, 1, 0, 1.262, .122, .034, .005, .022), l(STRIPE, 1, 0x141414, 1, .9, 0, .5, 1.040, .040, .5), l(BAND, 1, 0xffd400, 1, 0, 0, 1.040, 1.050), l(STRIPE, 2, 0xffd400, 1, .9, 0, 1.150, 1.245, .040, .5), l(BAND, 4, 0xffd400, 1, 0, 0, .628, .648)] },
];
W.forEach((w, i) => { w.id = i + 1; w.word = w.word || w.team; });
G.CXWears = W;
})(typeof window !== 'undefined' ? window : globalThis);
