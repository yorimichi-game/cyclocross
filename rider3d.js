/* rider3d.js — ライダーとシクロクロスバイクの3Dモデルを描く（three.js r128 / WebGL2）
   全員を1枚のデータテクスチャ（骨の行列・配色・状態）で動かし、細かさ4段階ごとに1回の描画でまとめて出す。
   モデルは rider_data.js（人体の土台は MakeHuman の CC0 アセット） */
(function (G) {
'use strict';
const P = G.CXPose, BONES = P.BONES, NB = BONES.length, MAXR = 48, PALW = 40, WL = 8, WX = WL * 3 + 6, EXTRA = 4 + WX, TW = NB * 3 + PALW + EXTRA, HB = P.HUMAN.length;
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;

/* ---------- メカごとの見た目 ---------- */
const BIKE_LOOK = {
  h_aero:    { logo: 'KAZAKIRI',    a: 0xd8201f, b: 0x141416, t: 0xf2f2f0, tape: 0x161616, rim: 0x101012, wall: 0x1b1b1b },
  h_feather: { logo: 'HANEKARU',    a: 0xf1f1ee, b: 0xc9a24a, t: 0x1a1a1c, tape: 0xf3f3f0, rim: 0x141416, wall: 0xb98a55 },
  h_mud:     { logo: 'DORONUKE',    a: 0x1c4f3a, b: 0xe3b23a, t: 0xf4efe0, tape: 0x1a1a1a, rim: 0x101012, wall: 0xb98a55 },
  m_road:    { logo: 'MICHINARI',   a: 0x2fa35a, b: 0x14201a, t: 0xffffff, tape: 0x171717, rim: 0x17171a, wall: 0x1b1b1b },
  m_all:     { logo: 'BANNO',       a: 0x1f4fb8, b: 0x101a30, t: 0xffffff, tape: 0x1a1a1a, rim: 0x17171a, wall: 0xb98a55 },
  m_carry:   { logo: 'KATANOSE',    a: 0xe2661c, b: 0x2a2a2e, t: 0xffffff, tape: 0x1a1a1a, rim: 0x17171a, wall: 0xb98a55 },
  l_start:   { logo: 'HAJIMENO',    a: 0x2d6fd6, b: 0xe9edf2, t: 0xffffff, tape: 0x202022, rim: 0x3a3b3f, wall: 0x1f1f1f },
  l_tough:   { logo: 'GANJO',       a: 0x50575e, b: 0xf0b429, t: 0xf0b429, tape: 0x202022, rim: 0x3a3b3f, wall: 0x1f1f1f },
  l_city:    { logo: 'MACHINAKA',   a: 0xeef0ea, b: 0x23345c, t: 0x23345c, tape: 0x6b4527, rim: 0x3a3b3f, wall: 0xb98a55 },
};
const BIKE_IDS = Object.keys(BIKE_LOOK);
const TEAMS = ['YORIMICHI CX', 'MUDLARK', 'TANUKI RACING', 'HAYATE', 'KOMOREBI', 'NORTHWIND'];
const SKINS = [0xdca37e, 0xcf9268, 0xbb7d55, 0xe3b18f, 0x97633f, 0x6d452c];
const KITS = [ // 地・切り替え・差し色・パンツ・ヘルメット・シューズ
  [0xe8452c, 0x1b1b20, 0xffffff, 0x17171b, 0xf4f4f2, 0xf4f4f2], [0x1e56c8, 0xffffff, 0xf2b33d, 0x141a2c, 0xffffff, 0xffffff], [0x111114, 0xf2d21f, 0xffffff, 0x111114, 0xf2d21f, 0x18181a],
  [0xf5f5f2, 0xd6231f, 0x1d3f8f, 0x15151a, 0xffffff, 0xd6231f], [0x1f7a4a, 0xf4f1e6, 0xe9b93a, 0x13231b, 0xf4f1e6, 0xf4f1e6], [0xf08a1d, 0x222226, 0xffffff, 0x1a1a1e, 0x222226, 0xf08a1d],
  [0x6b2f93, 0xf3a7c5, 0xffffff, 0x1d1526, 0xffffff, 0xffffff], [0x17a2b0, 0x0e2b3a, 0xffffff, 0x0e1d27, 0x0e2b3a, 0xffffff], [0xef6aa0, 0x26262b, 0xffffff, 0x1b1b20, 0xffffff, 0xef6aa0],
  [0x8c1d2f, 0xe7d9b8, 0xe7d9b8, 0x1c1215, 0xe7d9b8, 0x1b1b1b], [0xb9d532, 0x23262b, 0xffffff, 0x1b1d20, 0x23262b, 0xb9d532], [0x5e6b78, 0xffffff, 0xff5a36, 0x1b1f24, 0xffffff, 0x222222],
];

/* ---------- 読み込み ---------- */
let MODEL = null;
function parse(buf) {
  const dv = new DataView(buf); if (dv.getUint32(0, false) !== 0x43585231) throw new Error('bad model');
  const hl = dv.getUint32(4, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, hl))), base = 8 + hl, st = head.stride;
  const lods = head.lods.map(L => {
    const n = L.nv, o = base + L.v, p = new Float32Array(n * 3), nr = new Int8Array(n * 4), aux = new Uint8Array(n * 4), J = new Uint8Array(n * 4), W = new Uint8Array(n * 4), R = new Float32Array(n * 3), U = new Float32Array(n * 2);
    const u8 = new Uint8Array(buf, o, n * st), i8 = new Int8Array(buf, o, n * st);
    for (let i = 0; i < n; i++) {
      const b = i * st;
      for (let k = 0; k < 3; k++) { p[i * 3 + k] = dv.getInt16(o + b + k * 2, true) / 16000; R[i * 3 + k] = dv.getInt16(o + b + 20 + k * 2, true) / 16000; }
      aux[i * 4] = u8[b + 6]; aux[i * 4 + 1] = u8[b + 7];
      for (let k = 0; k < 4; k++) { nr[i * 4 + k] = i8[b + 8 + k]; J[i * 4 + k] = u8[b + 12 + k]; W[i * 4 + k] = u8[b + 16 + k]; }
      U[i * 2] = dv.getInt16(o + b + 28, true) / 4000; U[i * 2 + 1] = dv.getInt16(o + b + 30, true) / 4000;
    }
    const idx = L.w === 4 ? new Uint32Array(buf.slice(base + L.i, base + L.i + L.ni * 4)) : new Uint16Array(buf.slice(base + L.i, base + L.i + L.ni * 2));
    return { n, p, nr, aux, J, W, R, U, idx };
  });
  return { head, lods, slot: Object.fromEntries(head.slots.map((s, i) => [s, i])) };
}
// モデルのデータは rider_data.js（gzip を base64 にしたもの）。一般公開したページでも読めるよう、.bin ではなく .js で持つ
async function load(url) {
  let buf;
  if (/\.js$/.test(url)) {
    await new Promise((ok, ng) => { const e = document.createElement('script'); e.src = url; e.async = true; e.onload = ok; e.onerror = () => ng(new Error('load ' + url)); document.head.appendChild(e); });
    const t = atob(G.CX_RIDER_DATA); G.CX_RIDER_DATA = null; const b = new Uint8Array(t.length); for (let i = 0; i < b.length; i++) b[i] = t.charCodeAt(i);
    buf = await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  } else { const r = await fetch(url); if (!r.ok) throw new Error('HTTP ' + r.status); buf = await r.arrayBuffer(); }
  MODEL = parse(buf); return MODEL;
}

/* ---------- 文字のテクスチャ（ゼッケンの数字・ロゴ） ---------- */
let atlas = null;
function makeAtlas() {
  if (atlas) return atlas;
  const c = document.createElement('canvas'); c.width = 1024; c.height = 1024; const x = c.getContext('2d');
  x.fillStyle = '#000'; x.fillRect(0, 0, 1024, 1024); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = '900 120px "Arial Black","Helvetica Neue",Arial,sans-serif';
  for (let i = 0; i < 10; i++) x.fillText(String(i), i * 102.4 + 51.2, 66);
  const row = (t, y, it) => { let s = 58; do { x.font = (it ? 'italic ' : '') + '900 ' + s + 'px "Arial Black","Helvetica Neue",Arial,sans-serif'; s -= 2; } while (x.measureText(t).width > 560 && s > 20); x.fillText(t, 288, y + 34); };
  BIKE_IDS.forEach((id, i) => row(BIKE_LOOK[id].logo, 128 + i * 56, i % 3 !== 1)); TEAMS.forEach((t, i) => row(t, 632 + i * 56, false));
  atlas = new THREE.CanvasTexture(c); atlas.generateMipmaps = true; atlas.minFilter = THREE.LinearMipmapLinearFilter; atlas.anisotropy = 4; return atlas;
}

// ガチャのウェアの胸の文字（2列×13段）。文字の書体は後から届くので、届いたら描き直す
let watlas = null;
function makeWearAtlas() {
  if (watlas) return watlas; const L = G.CXWears || [], c = document.createElement('canvas'); c.width = 1024; c.height = 1024; const x = c.getContext('2d');
  const draw = () => { x.fillStyle = '#000'; x.fillRect(0, 0, 1024, 1024); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; L.forEach((w, i) => { let z = 66; do { x.font = w.modern ? '800 ' + z + 'px "M PLUS 1p","Hiragino Sans","Noto Sans JP",sans-serif' : z + 'px "Dela Gothic One","Hiragino Sans","Noto Sans JP",sans-serif'; z -= 2; } while (x.measureText(w.word).width > 496 && z > 16); w.tw = Math.min(1, x.measureText(w.word).width / 512); x.fillText(w.word, (i % 2) * 512 + 256, Math.floor(i / 2) * 78 + 41); }); };
  draw(); watlas = new THREE.CanvasTexture(c); watlas.generateMipmaps = true; watlas.minFilter = THREE.LinearMipmapLinearFilter; watlas.anisotropy = 4;
  const t = L.map(w => w.word).join(''); if (document.fonts && document.fonts.load) Promise.all([document.fonts.load('60px "Dela Gothic One"', t), document.fonts.load('800 60px "M PLUS 1p"', t)]).then(() => { draw(); watlas.needsUpdate = true; }).catch(() => { });
  return watlas;
}

/* ---------- 素材 ---------- */
const ROUGH = { skin: .55, lip: .5, hair: .8, jersey: .62, sleeve: .62, cuff: .62, shorts: .6, leg: .52, sock: .85, shoe: .38, sole: .85, boa: .45, glove: .8, palm: .7, helmet: .26, helmet2: .3, pad: .95, strap: .8, gframe: .3, lens: .06, frame: .2, fork: .2, carbon: .34, tape: .78, saddle: .55, silver: .3, dark: .42, tread: .93, sidewall: .85, rim: .3, chain: .38, bib: .8, screen: .2, rubber: .75, spoke: .35, hub: .3, eye: .2, brass: .28 };
const METAL = { silver: .9, spoke: .85, chain: .8, brass: .95, dark: .25, lens: .75, hub: .35 };
const f = x => { const s = String(x); return s.includes('.') || s.includes('e') ? s : s + '.0'; };
function glsl(M, hi) {
  const S = M.slot, r = M.head.rest, v3 = a => `vec3(${a.map(f).join(',')})`, arr = (o, d) => M.head.slots.map(s => f(o[s] === undefined ? d : o[s]));
  while (0) { }
  const pad = a => { while (a.length < PALW) a.push('0.5'); return a.join(','); };
  const vs = `
attribute vec4 aJ; attribute vec4 aW; attribute vec4 aAux; attribute vec3 aRest; attribute vec2 aUv; attribute float aRow;
uniform highp sampler2D tData;
varying vec3 vR; varying vec2 vU; varying float vSlot; varying float vAo; varying float vRow; varying vec3 vPal; varying vec3 vBindN; varying float vCull;
mat4 cxBone(float j, int row){ int x=int(j+.5)*3; vec4 a=texelFetch(tData,ivec2(x,row),0),b=texelFetch(tData,ivec2(x+1,row),0),c=texelFetch(tData,ivec2(x+2,row),0); return mat4(a.x,b.x,c.x,0.,a.y,b.y,c.y,0.,a.z,b.z,c.z,0.,a.w,b.w,c.w,1.); }
float cxArm(float j){ return (abs(j-7.)<.5||abs(j-13.)<.5)?.6:((j>7.5&&j<11.5)||(j>13.5&&j<17.5))?1.:0.; }
mat4 cxSkin(int row){ mat4 m=cxBone(aJ.x,row)*aW.x; if(aW.y>0.)m+=cxBone(aJ.y,row)*aW.y; if(aW.z>0.)m+=cxBone(aJ.z,row)*aW.z; if(aW.w>0.)m+=cxBone(aJ.w,row)*aW.w; return m; }`;
  const fs = `
uniform highp sampler2D tData; uniform sampler2D tAtlas; uniform sampler2D tWear; uniform float uGain;
varying vec3 vR; varying vec2 vU; varying float vSlot; varying float vAo; varying float vRow; varying vec3 vPal; varying vec3 vBindN; varying float vCull;
const float cxRough[${PALW}]=float[${PALW}](${pad(arr(ROUGH, .5))}); const float cxMetal[${PALW}]=float[${PALW}](${pad(arr(METAL, 0))});
vec3 cxPal(int s){ return texelFetch(tData,ivec2(${NB * 3}+s,int(vRow+.5)),0).rgb; }
vec4 cxEx(int k){ return texelFetch(tData,ivec2(${NB * 3 + PALW}+k,int(vRow+.5)),0); }
float cxH(vec3 p){ p=fract(p*.3183099+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float cxN(vec3 x){ vec3 i=floor(x),g=fract(x); g=g*g*(3.-2.*g); return mix(mix(mix(cxH(i),cxH(i+vec3(1,0,0)),g.x),mix(cxH(i+vec3(0,1,0)),cxH(i+vec3(1,1,0)),g.x),g.y),mix(mix(cxH(i+vec3(0,0,1)),cxH(i+vec3(1,0,1)),g.x),mix(cxH(i+vec3(0,1,1)),cxH(i+vec3(1,1,1)),g.x),g.y),g.z); }
float cxBand(float x,float a,float b){ float w=fwidth(x)+1e-5; return smoothstep(a-w,a+w,x)*(1.-smoothstep(b-w,b+w,x)); }
float cxStep(float x,float a){ float w=fwidth(x)+1e-5; return smoothstep(a-w,a+w,x); }
float cxText(vec2 uv,float row){ if(uv.x<0.||uv.x>1.||uv.y<0.||uv.y>1.)return 0.; return smoothstep(.35,.62,texture2D(tAtlas,vec2(uv.x*.5625,1.-(row+(1.-uv.y)*56.)/1024.)).r); }
float cxDigit(vec2 uv,float d){ if(uv.x<0.||uv.x>1.||uv.y<0.||uv.y>1.)return 0.; return smoothstep(.35,.62,texture2D(tAtlas,vec2((d+.08+uv.x*.84)*.1,1.-(128.-uv.y*128.)/1024.)).r); }
float cxNum(vec2 uv,float n){ float a=floor(n/10.),b=mod(n,10.); if(a<.5)return cxDigit(vec2((uv.x-.28)/.44,uv.y),b); return uv.x<.5?cxDigit(vec2(uv.x*2.,uv.y),a):cxDigit(vec2(uv.x*2.-1.,uv.y),b); }
vec3 cxC; float cxRo,cxMe,cxBump,cxEm;
// ---- ウェアの柄（wears.js の重ね塗り） ----
vec4 cxWr(int k){ return texelFetch(tData,ivec2(${NB * 3 + PALW + 4}+k,int(vRow+.5)),0); }
float cxSq(float x,float d){ float w=max(fwidth(x),1e-5),q=abs(fract(x)-.5)*2.; return w>1.5?d:1.-smoothstep(d-w,d+w,q); }
float cxWTx(vec2 uv,float i){ if(uv.x<0.||uv.x>1.||uv.y<0.||uv.y>1.)return 0.; return smoothstep(.35,.62,texture2D(tWear,vec2((mod(i,2.)+uv.x)*.5,1.-(floor(i*.5)+1.-uv.y)*78./1024.)).r); }
float cxPat(int t,vec4 a,vec4 b,float Z,float H,float Y,float fr){
  float A=a.z,B=a.w,C=b.x,D=b.y,E=b.z,F=b.w,AZ=abs(Z); vec2 g; float f;
  if(t==1)return cxBand(Y+A*Z+B*AZ,C,D);
  if(t==2){ f=Y+A*Z+B*AZ; return cxBand(f,C,D)*cxSq((f-C)/E,F); }
  if(t==3){ if(B*Z<0.)return 0.; return cxBand(AZ+A*(Y-1.2),C,D); }
  if(t==4)return cxBand(Y,C,D)*cxSq((H+E*sin(Y*F))/A+.5,B);
  if(t==5){ g=vec2(H,Y*1.1547)/A; g.x+=.5*mod(floor(g.y),2.); float cy=(floor(g.y)+.5)*A/1.1547,k=C==0.?1.:clamp((cy-C)/(D-C),0.,1.); float d=length((fract(g)-.5)*vec2(1.,.866)),R=B*sqrt(k); float w=max(fwidth(Y)/A,1e-4)*1.2; return R<.02?0.:1.-smoothstep(R-w,R+w,d); }
  if(t==6){ float n=cxN(vec3(H*A,Y*A*E,F+fr*5.))*.65+cxN(vec3(H*A*2.3,Y*A*E*2.3,F+9.))*.35; float k=clamp((Y-C)/(D-C),0.,1.); float w=fwidth(n)+1e-4; return smoothstep(1.02-k*(1.02-B)-w,1.02-k*(1.02-B)+w,n); }
  if(t==7){ g=vec2(H,Y-A); float R=length(g); return cxBand(R,D,E)*cxSq(atan(g.x,g.y)/6.28318*B+.5,C); }
  if(t==8)return cxBand(Y+A*sin(H*B),C,D);
  if(t==9){ g=vec2(H,Y)/A; float s=(g.x+g.y)*.366; vec2 i=floor(g+s),q=g-i+(i.x+i.y)*.2113; float cy=(i.y+.5-(i.x+i.y+1.)*.2113)*A,k=C==0.?1.:clamp((cy-C)/(D-C),0.,1.); return step(cxH(vec3(i+37.,step(q.y,q.x)*3.+E+fr*11.)),B*k); }
  if(t==10)return cxBand(length(vec2(Z-A,Y-B))+1e-4,C,D);
  if(t==11)return smoothstep(min(C,D),max(C,D),Y+A*Z+B*AZ)*(C<D?1.:0.)+(C<D?0.:1.-smoothstep(D,C,Y+A*Z+B*AZ));
  if(t==12)return cxBand(Y+A*(abs(fract(H*B)-.5)*2.-.5),C,D);
  if(t==13){ float n=cxN(vec3(H*A,Y*A,F+fr*4.))+.35*cxN(vec3(H*A*2.1,Y*A*2.1,F+6.)); n*=B; float w=fwidth(n); return cxBand(Y,D,E)*(1.-smoothstep(C,C+w*1.4,abs(fract(n)-.5)))*(1.-smoothstep(.35,.8,w)); }
  if(t==14){ g=vec2(H,Y)/A; vec2 i=floor(g),q=fract(g); float h=cxH(vec3(i+61.,F+fr*3.)); if(h>B)return 0.; float R=.20+.22*cxH(vec3(i+17.,F+1.)); vec2 o=vec2(cxH(vec3(i+5.,F+2.)),cxH(vec3(i+9.,F+3.)))-.5; float d=length(q-.5-o*(1.-2.*R)*.95),w=max(fwidth(Y)/A,1e-4)*1.3; float cy=(i.y+.5)*A; float m=1.-smoothstep(R-w,R,d); if(C>0.)m*=smoothstep(R-C-w,R-C,d); return m*step(D,cy)*step(cy,E); }
  if(t==15){ g=vec2(H,Y)/A; float m=0.; float ro=floor(g.y*2.); for(int j=0;j<3;j++){ float rw=ro-2.+float(j)+1.,of=mod(rw,2.)*.5; vec2 ce=vec2(floor(g.x-of+.5)+of,rw*.5-.0); float d=length(g-ce); if(d<.5&&g.y>=ce.y-.001){ float k=clamp((ce.y*A-C)/(D-C),0.,1.); float w=max(fwidth(Y)/A,1e-4)*B*2.4; float q=abs(fract(d*2.*B-.0)-.5)*2.; m=(1.-smoothstep(.5-w,.5+w,q))*smoothstep(0.,.35,k); break; } } return m; }
  if(t==16)return cxBand(Y+floor(H/A)*B,C,D);
  if(t==17){ g=vec2(H,Y)/A; vec2 i=floor(g),q=fract(g)-.5; if(cxH(vec3(i+23.,F+fr*3.))>B)return 0.; float an=cxH(vec3(i+3.,F+1.))*6.283; vec2 o=(vec2(cxH(vec3(i+7.,F+2.)),cxH(vec3(i+11.,F+4.)))-.5)*.16; q-=o; q=vec2(q.x*cos(an)-q.y*sin(an),q.x*sin(an)+q.y*cos(an)); float v=clamp((q.y+.40)/.80,0.,1.),wd=1.02*v*(1.-v)*(1.35-.8*v)*(.86+.14*cos(v*38.)); float w=max(fwidth(Y)/A,1e-4)*1.2; float m=(1.-smoothstep(wd-w,wd+w,abs(q.x)))*step(abs(q.y),.40); float st=(1.-smoothstep(.014,.014+w,abs(q.x)))*step(-.50,q.y)*step(q.y,-.36); return max(m*mix(1.,smoothstep(.004,.004+w,abs(q.x)),.6),st); }
  if(t==18){ vec2 q=abs(vec2(Z-A,Y-B))-vec2(C,D); float d=max(q.x,q.y); float al=q.x>q.y?Y-B:Z-A; return cxBand(d,-E,0.)*step(.42,fract(al/F+.21)); }
  if(t==19){ g=vec2(H/A,Y/B); float x=abs(fract(g.x)-.5); return cxSq(g.y+x*C*2.,D)*(1.-smoothstep(.36,.40,x)); }
  return 0.;
}
void cxSuit(vec4 e0,vec4 e1,vec4 e2){
  vec3 A=cxC,B=cxPal(${S.sleeve}),K=cxPal(${S.cuff}),Sh=cxPal(${S.shorts}); vec3 p=vR; float az=abs(p.z); vec3 q=vec3(p.xy,az);
  vec3 s=${v3(r.uarm1R)},e=${v3(r.farm1R)},w=${v3(r.handR)}; float tu=dot(q-s,normalize(e-s))/length(e-s),tf=dot(q-e,normalize(w-e))/length(w-e); float ad=length(q-s-(e-s)*clamp(tu,0.,1.)); bool na=(tf>0.?length(q-e-(w-e)*clamp(tf,0.,1.)):ad)<.078&&az>.150; float arm=na?cxStep(tu,.02):0.;
  int d=int(e1.x+.5); if(d>=8){ arm=cxStep(az-.158-.30*(1.36-p.y),0.); na=arm>.5; } vec3 c=A; float front=vBindN.x>0.?1.:0.;
  if(d==0){ c=mix(c,B,cxBand(p.y,1.185,1.275)); c=mix(c,K,cxBand(p.y,1.275,1.284)+cxBand(p.y,1.176,1.185)); }
  else if(d==1){ float g=p.y+p.z*.62; c=mix(c,B,cxBand(g,1.10,1.20)); c=mix(c,K,cxBand(g,1.215,1.232)); }
  else if(d==2){ float g=p.y-az*.35; c=mix(c,B,cxStep(g,1.245)); c=mix(c,K,cxBand(g,1.232,1.245)); }
  else if(d==3){ float g=smoothstep(1.32,1.0,p.y); vec2 h=fract(vec2(p.z*46.+floor(p.y*52.)*.5,p.y*52.))-.5; c=mix(c,B,smoothstep(-.02,.02,g*.80-length(h))); }
  else if(d==4){ c=mix(c,B,step(.5,fract(p.y/.062))*cxBand(p.y,.98,1.36)); }
  else if(d==5){ float g=az-.012*sin(p.y*22.); c=mix(c,B,cxStep(g,.098)); c=mix(c,K,cxBand(g,.092,.098)); }
  else if(d==6){ c=mix(c,B,cxStep(p.z+.0,.0)); }
  else { float g=p.y-1.20-az*.42; c=mix(c,B,cxStep(g,0.)*(1.-cxStep(g,.105))); c=mix(c,K,cxBand(g,-.012,0.)+cxBand(g,.105,.117)); }
  // 袖
  vec3 sl=(d==1||d==4||d==0)?A:B; if(d==6)sl=p.z>0.?B:A; vec3 armc=mix(sl,K,cxBand(tu,.60,.66)); 
  if(e1.w>.5){ armc=mix(armc,cxPal(${S.skin}),cxStep(tu,.80)); if(tu>.80)cxRo=.5; armc=mix(armc,K,cxBand(tu,.775,.80)); } else armc=mix(armc,B,cxStep(tf,.94));
  c=mix(c,armc,arm); if(na)c=mix(c,K,cxBand(tu,.0,.022)*.8);
  if(d>=8){   // ガチャのウェア
    float zone=arm>.5?2.:(p.y<.985?4.:1.); vec3 w0=zone>3.?Sh:zone>1.5?B:A; float Y=zone>1.5&&zone<3.?1.36-tu*.24:p.y,Hh=zone>3.?atan(p.x-.02,az-.095)*.085:zone>1.5?p.x-s.x:sign(p.z)*atan(az,abs(p.x-.02)+.004)*.15;
    for(int i=0;i<${WL};i++){ vec4 a=cxWr(i*3); if(a.x<.5)break; float rg=a.y; float bf=floor(rg/8.); rg-=bf*8.; if(mod(floor(rg/zone),2.)<.5)continue; if((bf>.5&&bf<1.5&&front<.5)||(bf>1.5&&front>.5))continue; vec4 q=cxWr(i*3+2); w0=mix(w0,q.rgb,cxPat(int(a.x+.5),a,cxWr(i*3+1),p.z,Hh,Y,front)*q.a); }
    if(zone>1.5&&zone<3.){ if(e1.w>.5){ w0=mix(w0,K,cxBand(tu,.775,.80)); w0=mix(w0,cxPal(${S.skin}),cxStep(tu,.80)); if(tu>.80)cxRo=.5; } else w0=mix(w0,K,cxStep(tf,.94)); }
    c=w0;
  }
  // えり・ファスナー
  c=mix(c,B,cxStep(p.y,1.452)*(1.-arm)); float zp=cxBand(p.z,-.0022,.0022)*front*step(1.02,p.y)*(1.-arm); c=mix(c,vec3(.03),zp); cxBump+=zp*-.0008;
  float sh=1.; if(d<8){
  // パンツ
  float wy=p.y-.012*cos(p.z*12.); sh=(1.-cxStep(wy,.985))*(1.-arm); c=mix(c,Sh,sh);
  float side=step(.115,az)*sh; c=mix(c,A,cxBand(p.x-.012,-.022,.022)*side*step(p.y,.92)); c=mix(c,K,(cxBand(p.x-.012,-.027,-.022)+cxBand(p.x-.012,.022,.027))*side*step(p.y,.92)); c=mix(c,B,cxBand(p.y,.600,.622)*sh);
  } else { sh=(1.-cxStep(p.y,.985))*(1.-arm); c=mix(c,K,cxBand(p.y,.981,.985)*(1.-arm)*.0+cxBand(p.y,.600,.612)*sh); }
  // 縫い目
  float se=cxBand(abs(p.x-.004),0.,.0011)*step(.02,az)*(1.-arm)*step(.63,p.y)*(1.-sh); c*=1.-.35*se;
  // チーム名
  if(d>=8){ vec4 a=cxWr(${WL * 3}),ca=cxWr(${WL * 3 + 1}),b=cxWr(${WL * 3 + 2}),cb=cxWr(${WL * 3 + 3}),ct=cxWr(${WL * 3 + 4}); float as=78./512.; float t=front>.5?cxWTx(vec2(.5-p.z/a.z,(p.y-a.y)/(a.z*as)+.5),a.x):cxWTx(vec2(.5+p.z/b.z,(p.y-b.y)/(b.z*as)+.5),b.x); c=mix(c,front>.5?ca.rgb:cb.rgb,t*(1.-arm)*step(az,.13)); 
    float sd=step(.12,az)*step(.25,abs(vBindN.z))*sh; if(sd>.5){ float dir=p.z>0.?1.:-1.; c=mix(c,ct.rgb,cxWTx(vec2(.5+dir*(p.x-.026)/cxWr(29).x,(p.y-.790)/(cxWr(29).x*as)+.5),a.x)); } }
  else {
  float tr=632.+e2.x*56.; vec3 tc=dot(c,vec3(.33))>.42?vec3(.05):vec3(.95);
  float t=0.; if(front>.5)t=cxText(vec2(.5-p.z/.235,(p.y-1.292)/.029+.5),tr); else t=cxText(vec2(.5+p.z/.235,(p.y-1.243)/.031+.5),tr); c=mix(c,tc,t*(1.-arm)*step(az,.13)); }
  // ゼッケン（背中）
  if(e0.w>-.5&&front<.5&&az<.09&&p.y>1.03&&p.y<1.20){ vec2 b=vec2(p.z/.078,(p.y-1.118)/.066); vec2 rr=abs(b)-vec2(.90,.88); float k=length(max(rr,0.))-.10; float m=1.-cxStep(k,0.); if(m>0.){ vec3 bb=vec3(.93,.93,.91); float nm=cxNum(vec2(b.x*.5+.5,b.y*.62+.5),e0.w); bb=mix(bb,vec3(.03),nm); bb=mix(bb,vec3(.75,.12,.08),cxBand(b.y,-.98,-.80)); vec2 pn=abs(abs(b)-vec2(.86,.84)); bb=mix(bb,vec3(.35),step(max(pn.x*1.15,pn.y),.035)); c=mix(c,bb,m); cxRo=mix(cxRo,.8,m); cxBump+=m*.0012+ .0009*cxN(vec3(p.z*60.,p.y*34.,3.))*m; } }
  cxC=c;
  ${hi ? 'cxBump+=.0016*smoothstep(.55,.9,cxN(vec3(q.x*16.,p.y*34.,az*16.)))*(sh*.5+arm*.7+.25);' : ''}
}
void cxFrame(vec4 e0,bool fork){
  vec3 A=cxC,B=cxPal(${S.fork}),T=cxPal(${S.bib}); vec3 p=vR; vec2 a=vec2(-.0837,.288),b=vec2(.306,.748); vec2 dr=normalize(b-a); float L=length(b-a),t=dot(p.xy-a,dr),w=dot(p.xy-a,vec2(-dr.y,dr.x));
  vec3 c=A;
  if(fork){ c=mix(A,B,cxStep(.60-p.y,.0)); c=mix(c,T,cxBand(p.y,.600,.606)); }
  else { float g=-p.x*.9+p.y*.25; c=mix(c,B,cxStep(g,.355)); c=mix(c,T,cxBand(g,.338,.346)); 
    float u=(t/L-.20)/.56; if(p.z<0.)u=1.-u; float m=cxText(vec2(u,(w-.001)/.040+.5),128.+e0.z*56.)*step(.006,abs(p.z))*step(abs(w),.022); c=mix(c,T,m);
    float hw=cxBand(p.y,.752,.790)*step(.285,p.x)*step(.018,-abs(p.z)+.029)*step(.30,p.x); }
  cxC=c;
}
void cxShade(){
  if(vCull>.45)discard;
  int s=int(vSlot+.5); vec4 e0=cxEx(0),e1=cxEx(1),e2=cxEx(2); cxC=vPal; cxRo=cxRough[s]; cxMe=cxMetal[s]; cxBump=0.; cxEm=0.; float fp=e1.y; float hum=s<=${S.lens}?1.:0.;
  if(s==${S.jersey}){ if(fp>.5&&fp<1.5&&abs(vR.z)<.215)discard; cxSuit(e0,e1,e2); }
  else if(s==${S.skin}||s==${S.leg}){ float n=cxN(vR*90.)*.6+cxN(vR*30.)*.4; cxC*=.97+.05*n; if(s==${S.skin}){ float jaw=smoothstep(1.56,1.50,vR.y)*smoothstep(.02,.08,vR.x)*smoothstep(1.44,1.48,vR.y); cxC=mix(cxC,cxC*vec3(.74,.72,.74),jaw*.55*(.6+.4*cxH(floor(vR*1400.)))); float lp=1.-smoothstep(.6,1.,length((vR-vec3(.158,1.5265,0.))/vec3(.018,.0085,.0235))); cxC=mix(cxC,cxC*vec3(.86,.58,.55),lp*.75); }
    else { float kn=1.-smoothstep(.02,.07,length(vec2(vR.y-.495,abs(vR.z)-.145)))*1.; cxC=mix(cxC,cxC*vec3(.97,.86,.82),kn*.6*step(.03,vR.x)); } }
  else if(s==${S.sock}){ cxC=mix(cxC,cxPal(${S.sleeve}),cxBand(vR.y,.236,.250)); cxBump+=.0002*sin(atan(abs(vR.z)-.17,vR.x)*70.); }
  else if(s==${S.glove}){ float pm=cxStep(vU.y,.30); cxC=mix(cxC,cxPal(${S.palm}),pm); float cu=1.-cxStep(vU.x,-.012); cxC=mix(cxC,cxPal(${S.sleeve}),cu); cxC=mix(cxC,cxPal(${S.sleeve}),cxBand(vU.x,.070,.082)*(1.-pm)); cxBump+=${hi ? '.00025*cxN(vR*900.)+.0010*cxBand(vU.x,.066,.086)*(1.-pm)' : '0.'}; }
  else if(s==${S.helmet}){ float g=vR.x+.35*(vR.y-1.6); cxC=mix(cxC,cxPal(${S.helmet2}),1.-cxStep(g,.018)); cxC=mix(cxC,cxPal(${S.gframe}),cxBand(g,.018,.027)); }
  else if(s==${S.lens}){ float k=clamp(vU.x*.5+.5,0.,1.); cxC=mix(cxC,cxC.brg*1.1,.55*sin(k*3.14)*vU.y+.12); }
  else if(s==${S.shoe}){ float an=vR.y-.012-.35*max(vR.x-.10,0.); cxC=mix(cxC,cxPal(${S.boa}),cxBand(an,.0,.010)); vec2 h=fract(vR.xy*190.+vec2(floor(vR.y*190.)*.5,0.))-.5; float ve=cxBand(vR.x,.075,.125)*step(.03,vR.y); cxC*=1.-.45*ve*(1.-smoothstep(.22,.30,length(h))); }
  else if(s==${S.frame})cxFrame(e0,false); else if(s==${S.fork}){ cxC=cxPal(${S.frame}); cxFrame(e0,true); }
  else if(s==${S.tape}){ float k=fract((vU.x+vU.y*.022)/.026); cxBump+=-.0011*smoothstep(.10,.0,k)*1.+.0004*k; cxC*=1.-.35*smoothstep(.07,.0,k); }
  else if(s==${S.rubber}){ cxBump+=${hi ? '.0003*step(.5,fract((vR.x+vR.y)*210.))*step(.5,fract((vR.x-vR.y)*210.))' : '0.'}; }
  else if(s==${S.carbon}){ ${hi ? 'vec2 k=floor(vec2(vR.x+vR.y*.4,vR.z+vR.y)*420.); cxC*=.80+.4*mod(k.x+k.y,2.)*.5+.1*cxH(vec3(k,1.));' : ''} }
  else if(s==${S.rim}){ vec2 c0=vec2(vR.x>0.?.5075:-.5075,.344); vec2 d=vR.xy-c0; float rr=length(d),an=atan(d.y,d.x); float u=fract(an/6.28318*3.); if(vR.z>0.)u=1.-u; u=1.-u; if(vR.z>0.)u=u;  cxC=mix(cxC,vec3(.86),cxText(vec2((u-.5)*3.0+.5,(rr-.2925)/.0205+.5),128.+e0.z*56.)*step(.006,abs(vR.z))*.85); }
  else if(s==${S.sidewall}){ vec2 d=vR.xy-vec2(vR.x>0.?.5075:-.5075,.344); cxC*=.9+.1*cxN(vec3(d*160.,2.)); }
  else if(s==${S.brass}){ vec2 d=vR.xy-vec2(vR.x>0.?.5075:-.5075,.344); float an=atan(d.y,d.x)/6.28318*30.,rr=length(d); vec2 h=vec2((fract(an)-.5)*.0134,rr-.0643-.0026*sin(floor(an)*2.1)); if(length(h)<.0021)discard; }
  else if(s==${S.chain}){ float k=(vU.x-e0.y)/.0127; float g=abs(fract(k)-.5)*2.; if(vU.y>.5){ float wv=.0040*(.62+.38*smoothstep(.2,.9,g)); cxC*=mod(floor(k),2.)<.5?1.05:.7; cxC*=.55+.45*smoothstep(.98,.80,g); cxC=mix(cxC,vec3(.08),smoothstep(.93,.99,g)*.0); } else { cxC*=.25+.75*smoothstep(.35,.55,g); } }
  else if(s==${S.screen}){ vec2 u=vU; cxC=vec3(.62,.68,.58); cxC=mix(cxC,vec3(.04),cxNum(vec2((u.x-.5)*1.12+.5,(u.y-.64)*1.9+.5),e1.z)); cxC=mix(cxC,vec3(.10),cxBand(u.y,.30,.315)+cxBand(u.x,.49,.51)*step(u.y,.30)); cxC*=smoothstep(0.,.03,min(min(u.x,1.-u.x),min(u.y,1.-u.y))); cxEm=.25; }
  else if(s==${S.saddle}){ cxC=mix(cxC,cxPal(${S.frame}),cxBand(vR.x,-.405,-.396)*.9); }
  // 泥はね
  float mud=e0.x; if(mud>.01){
    vec3 mp=hum>.5?vR:vR; float n=cxN(mp*vec3(150.,95.,150.))*.55+cxN(mp*38.)*.45; float a=.0;
    if(hum>.5){ float back=smoothstep(.02,-.06,vR.x)*smoothstep(.13,.03,abs(vR.z))*smoothstep(1.42,.95,vR.y)*step(.62,vR.y); a=max(back*.95,smoothstep(.62,.05,vR.y)*.92); a=max(a,.18); if(s==${S.lens}||s==${S.skin}||s==${S.helmet})a=.14; }
    else a=smoothstep(.98,.25,vR.y)*.75+.10; if(s==${S.tread}||s==${S.sole})a=1.2; if(s==${S.sidewall}||s==${S.rim})a=.72; if(s==${S.screen}||s==${S.lens})a*=.5; if(s==${S.spoke}||s==${S.brass}||s==${S.chain})a=.35;
    float m=smoothstep(1.02-a*mud*.92,1.12-a*mud*.92,n+.28); vec3 mc=vec3(.24,.165,.10)*(.75+.5*cxN(mp*60.)); cxC=mix(cxC,mc,(m*=smoothstep(0.,.14,mud))*.94); cxRo=mix(cxRo,.92,m); cxMe*=1.-m; cxBump+=m*.0007; }
}
vec3 cxPerturb(vec3 vp,vec3 n,float h){ vec3 sx=dFdx(vp),sy=dFdy(vp),r1=cross(sy,n),r2=cross(n,sx); float dt=dot(sx,r1); vec3 g=sign(dt)*(dFdx(h)*r1+dFdy(h)*r2); return normalize(abs(dt)*n-g); }`;
  return { vs, fs };
}
function makeMaterial(M, U, hi) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 1 }), g = glsl(M, hi), S = M.slot;
  m.onBeforeCompile = sh => {
    sh.uniforms.tData = U.tData; sh.uniforms.tAtlas = U.tAtlas; sh.uniforms.tWear = U.tWear; sh.uniforms.uGain = U.uGain;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + g.vs)
      .replace('#include <beginnormal_vertex>', `int cxr=int(aRow+.5); mat4 cxm=cxSkin(cxr); vec3 objectNormal=normalize(mat3(cxm)*normal.xyz); vR=aRest; vU=aUv; vSlot=aAux.x; vAo=aAux.y/255.; vRow=aRow; vBindN=normal.xyz; vPal=texelFetch(tData,ivec2(${NB * 3}+int(aAux.x+.5),cxr),0).rgb;`)
      .replace('#include <begin_vertex>', `vec3 transformed=(cxm*vec4(position,1.)).xyz; float cxfp=texelFetch(tData,ivec2(${NB * 3 + PALW + 1},cxr),0).y; float cxj=aJ.x; vCull=((((cxfp>.5&&cxfp<1.5)||cxfp>3.5)&&cxj<${f(HB - .5)}&&cxArm(aJ.x)*aW.x+cxArm(aJ.y)*aW.y+cxArm(aJ.z)*aW.z+cxArm(aJ.w)*aW.w<.57)||(cxfp>1.5&&cxfp<2.5&&cxj<${f(HB - .5)})||(cxfp>2.5&&cxj>${f(HB - .5)}))?1.:0.; `);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + g.fs)
      .replace('#include <color_fragment>', 'cxShade(); diffuseColor.rgb=pow(max(cxC,0.),vec3(2.2));')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=cxMe;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor=cxRo;')
      .replace('#include <normal_fragment_maps>', hi ? 'if(cxBump!=0.||true)normal=cxPerturb(-vViewPosition,normal,cxBump);' : '')
      .replace('#include <aomap_fragment>', 'float cxa=mix(.30,1.,vAo); reflectedLight.indirectDiffuse*=cxa; reflectedLight.indirectSpecular*=cxa*cxa; reflectedLight.directDiffuse*=mix(.62,1.,vAo); totalEmissiveRadiance+=diffuseColor.rgb*cxEm;')
      .replace('#include <encodings_fragment>', 'gl_FragColor.rgb=gl_FragColor.rgb*uGain; gl_FragColor.rgb=pow(clamp((gl_FragColor.rgb*(1.+gl_FragColor.rgb*.18))/(1.+gl_FragColor.rgb*.42),0.,1.),vec3(1./2.2));');
  };
  m.customProgramCacheKey = () => 'cx' + (hi ? 1 : 0); return m;
}
function depthMaterial(U) {
  const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }); const g = glsl(MODEL, false);
  d.onBeforeCompile = sh => { sh.uniforms.tData = U.tData; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + g.vs).replace('#include <begin_vertex>', `int cxr=int(aRow+.5); vec3 transformed=(cxSkin(cxr)*vec4(position,1.)).xyz; float cxf=texelFetch(tData,ivec2(${NB * 3 + PALW + 1},cxr),0).y; if((cxf>1.5&&cxf<2.5&&aJ.x<${f(HB - .5)})||(cxf>2.5&&aJ.x>${f(HB - .5)}))transformed=vec3(0.,-9999.,0.);`); };
  d.customProgramCacheKey = () => 'cxd'; return d;
}

/* ---------- 環境マップ（空と地面の映り込み） ---------- */
function makeEnv(renderer) {
  const s = new THREE.Scene(), g = new THREE.SphereGeometry(50, 32, 16), m = new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying vec3 p; void main(){p=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 p; void main(){ vec3 d=normalize(p); vec3 sky=mix(vec3(.62,.70,.76),vec3(.30,.42,.56),smoothstep(0.,.9,d.y)); vec3 gr=mix(vec3(.20,.17,.11),vec3(.13,.12,.07),smoothstep(0.,-.6,d.y)); vec3 c=mix(gr,sky,smoothstep(-.03,.05,d.y)); c+=vec3(3.2,2.9,2.4)*pow(max(dot(d,normalize(vec3(-.45,.83,.34))),0.),90.); c+=vec3(.5)*smoothstep(.25,.6,d.y)*smoothstep(.55,.5,abs(fract(atan(d.z,d.x)*1.2)-.5)+.25)*.4; gl_FragColor=vec4(c,1.);\n#include <encodings_fragment>\n}' });
  s.add(new THREE.Mesh(g, m)); const pm = new THREE.PMREMGenerator(renderer), t = pm.fromScene(s, 0.02).texture; pm.dispose(); return t;
}

/* ---------- 集団 ---------- */
const col = (h, o, i) => { o[i] = (h >> 16 & 255) / 255; o[i + 1] = (h >> 8 & 255) / 255; o[i + 2] = (h & 255) / 255; o[i + 3] = 1; };
function Crowd(scene, renderer, env, opt) {
  opt = opt || {}; const M = MODEL, data = new Float32Array(TW * MAXR * 4), tex = new THREE.DataTexture(data, TW, MAXR, THREE.RGBAFormat, THREE.FloatType);
  tex.magFilter = tex.minFilter = THREE.NearestFilter; tex.internalFormat = 'RGBA32F'; tex.needsUpdate = true;
  const U = { tData: { value: tex }, tAtlas: { value: makeAtlas() }, tWear: { value: makeWearAtlas() }, uGain: { value: opt.gain || 1.35 } };
  const mats = [makeMaterial(M, U, true), makeMaterial(M, U, true), makeMaterial(M, U, false), makeMaterial(M, U, false)]; mats.forEach(m => { m.envMap = env; m.envMapIntensity = opt.env || 0.85; });
  const mesh = M.lods.map((L, i) => {
    const g = new THREE.InstancedBufferGeometry(); g.setIndex(new THREE.BufferAttribute(L.idx, 1));
    g.setAttribute('position', new THREE.BufferAttribute(L.p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(L.nr, 4, true)); g.setAttribute('aAux', new THREE.BufferAttribute(L.aux, 4)); g.setAttribute('aJ', new THREE.BufferAttribute(L.J, 4)); g.setAttribute('aW', new THREE.BufferAttribute(L.W, 4, true)); g.setAttribute('aRest', new THREE.BufferAttribute(L.R, 3)); g.setAttribute('aUv', new THREE.BufferAttribute(L.U, 2));
    const row = new THREE.InstancedBufferAttribute(new Float32Array(MAXR), 1); row.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aRow', row); g.instanceCount = 0;
    const m = new THREE.Mesh(g, mats[i]); m.frustumCulled = false; m.matrixAutoUpdate = false; scene.add(m); return m;
  });
  // 影だけを落とすメッシュ（軽いモデルを使う）
  let shadow = null;
  if (opt.shadow) { const g = mesh[2].geometry, sg = new THREE.InstancedBufferGeometry(); sg.setIndex(g.index); for (const k of ['position', 'normal', 'aAux', 'aJ', 'aW', 'aRest', 'aUv']) sg.setAttribute(k, g.attributes[k]); sg.setAttribute('aRow', new THREE.InstancedBufferAttribute(new Float32Array(MAXR), 1)); sg.instanceCount = 0; shadow = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); shadow.frustumCulled = false; shadow.castShadow = true; shadow.customDepthMaterial = depthMaterial(U); shadow.onBeforeRender = () => { }; scene.add(shadow); }
  const free = []; for (let i = MAXR - 1; i >= 0; i--) free.push(i);
  const poser = P.Poser(M.head.rig), S = M.slot, self = { mesh, units: new Map(), U };
  self.add = function (id, look) {
    if (!free.length) return null; const row = free.pop();
    const u = { id, row, look, loc: new Float32Array(NB * 12), W: new Float32Array(16), dist: 0, show: true, lod: 0, tick: Math.floor(Math.random() * 4), a: { ang: Math.random() * 6, stand: 0, carry: 0, push: 0, free: 0, stop: 0, crash: 0, hop: 0, run: Math.random(), wheel: Math.random() * 6, steer: 0, coast: 0, look: 0, breath: Math.random() * 6, stride: 0, climb: 0, tuck: 0 }, mud: 0, fp: 0, chain: 0, speed: 0 };
    self.units.set(id, u); self.setLook(u, look); return u;
  };
  self.remove = id => { const u = self.units.get(id); if (u) { free.push(u.row); self.units.delete(id); } };
  self.clear = () => { for (const id of [...self.units.keys()]) self.remove(id); };
  self.setLook = function (u, k) {
    u.look = k; const o = (u.row * TW + NB * 3) * 4, set = (s, h) => { if (S[s] !== undefined) col(h, data, o + S[s] * 4); }, bl = BIKE_LOOK[k.bike] || BIKE_LOOK.l_start, kit = k.kit;
    set('skin', k.skin); set('leg', k.legs || k.skin); set('hair', k.hair || 0x1d1512); set('jersey', kit[0]); set('sleeve', kit[1]); set('cuff', kit[2]); set('shorts', kit[3]); set('sock', k.sock || 0xf2f2f0); set('shoe', kit[5]); set('sole', 0x17171a); set('boa', kit[0] === kit[5] ? kit[2] : kit[0]); set('glove', k.glove || 0x19191c); set('palm', 0x2c2c30);
    set('helmet', kit[4]); set('helmet2', k.helmet2 || (kit[4] === kit[1] ? kit[0] : kit[1])); set('pad', 0x18181a); set('strap', 0x1c1c1e); set('gframe', k.gframe || kit[0]); set('lens', k.lens || 0x2b4f7d); set('frame', bl.a); set('fork', bl.b); set('bib', bl.t); set('carbon', 0x1b1c1f); set('tape', bl.tape); set('saddle', 0x17171a); set('silver', 0xb9bdc2); set('dark', 0x1f2023); set('tread', 0x1a1a1b); set('sidewall', bl.wall); set('rim', bl.rim); set('chain', 0x9a9da2); set('screen', 0x9fb09a); set('rubber', 0x1a1a1c); set('spoke', 0x8d9196); set('hub', 0x1d1d20); set('eye', 0xffffff); set('brass', 0xc3c7cc);
    // 柄：1枚の重ね塗りを3つの点に入れる
    const w = k.wear, q0 = o + (PALW + 4) * 4; data.fill(0, q0, q0 + WX * 4);
    if (w) { w.L.slice(0, WL).forEach((L, i) => { const d = q0 + i * 12; data[d] = L[0]; data[d + 1] = L[1]; data[d + 2] = L[4]; data[d + 3] = L[5]; for (let j = 0; j < 4; j++) data[d + 4 + j] = L[6 + j]; col(L[2], data, d + 8); data[d + 11] = L[3]; });
      const d = q0 + WL * 12, t = w.text, fit = (m, h) => Math.min(m / (w.tw || 1), h / 0.10); data[d] = w.id - 1; data[d + 1] = t[0]; data[d + 2] = fit(t[1], 0.036); data[d + 20] = fit(0.135, 0.026); col(t[2], data, d + 4); data[d + 8] = w.id - 1; data[d + 9] = t[3]; data[d + 10] = fit(t[4], 0.036); col(t[5], data, d + 12); col(t[6], data, d + 16); }
    u.dirty = true;
  };
  // 姿勢を計算して、位置の行列を掛けて書き込む
  self.pose = function (u, force) {
    u.tick++; const every = force || u.dist < 26 ? 1 : u.dist < 60 ? 2 : 4;
    if (u.rest) { if (u.ready !== 2) { u.loc.fill(0); for (let i = 0; i < NB; i++) u.loc[i * 12] = u.loc[i * 12 + 5] = u.loc[i * 12 + 10] = 1; u.ready = 2; } }   // 見本用：まっすぐ立つ
    else if (u.tick % every === 0 || !u.ready || u.ready === 2) { poser.solve(u.a); poser.write(u.loc, 0); u.ready = true; }
    const W = u.W, L = u.loc, o = u.row * TW * 4;
    const w0 = W[0], w1 = W[1], w2 = W[2], w4 = W[4], w5 = W[5], w6 = W[6], w8 = W[8], w9 = W[9], w10 = W[10], wx = W[12], wy = W[13], wz = W[14];
    for (let i = 0; i < NB; i++) { const a = i * 12, d = o + a; for (let c = 0; c < 4; c++) { const x = L[a + c], y = L[a + 4 + c], z = L[a + 8 + c]; data[d + c] = w0 * x + w4 * y + w8 * z; data[d + 4 + c] = w1 * x + w5 * y + w9 * z; data[d + 8 + c] = w2 * x + w6 * y + w10 * z; } data[d + 3] += wx; data[d + 7] += wy; data[d + 11] += wz; }
    const e = o + (NB * 3 + PALW) * 4, k = u.look; data[e] = u.mud; data[e + 1] = u.chain; data[e + 2] = Math.max(0, BIKE_IDS.indexOf(k.bike)); data[e + 3] = k.number || 1; data[e + 4] = k.design || 0; data[e + 5] = u.free ? (u.fp === 1 ? 4 : 3) : u.fp; data[e + 6] = Math.min(99, Math.round(u.speed)); data[e + 7] = k.short ? 1 : 0; data[e + 8] = k.team || 0;
  };
  // 見える選手を距離で4段階に振り分ける
  self.flush = function (lim) {
    lim = lim || [7, 26, 62]; const mx = self.maxHi || opt.maxHi || [4, 12], cnt = [0, 0, 0, 0], list = [...self.units.values()].filter(u => u.show).sort((a, b) => a.dist - b.dist);
    let sh = 0; for (const u of list) { let l = u.dist < lim[0] ? 0 : u.dist < lim[1] ? 1 : u.dist < lim[2] ? 2 : 3; if (u.fp && u.fp !== 3) l = 0; if (l === 0 && cnt[0] >= mx[0]) l = 1; if (l === 1 && cnt[1] >= mx[1]) l = 2; u.lod = l; mesh[l].geometry.attributes.aRow.array[cnt[l]++] = u.row; if (shadow && u.dist < (opt.shadowDist || 34)) shadow.geometry.attributes.aRow.array[sh++] = u.row; }
    mesh.forEach((m, i) => { m.geometry.instanceCount = cnt[i]; m.visible = cnt[i] > 0; m.geometry.attributes.aRow.needsUpdate = true; }); if (shadow) { shadow.geometry.instanceCount = sh; shadow.visible = sh > 0; shadow.geometry.attributes.aRow.needsUpdate = true; }
    tex.needsUpdate = true; self.count = cnt;
  };
  self.attach = sc => { if (mesh[0].parent === sc) return; mesh.forEach(m => sc.add(m)); if (shadow) sc.add(shadow); };
  self.poser = poser; self.setVisible = v => { mesh.forEach(m => m.visible = v && m.geometry.instanceCount > 0); if (shadow) shadow.visible = v; };
  return self;
}

/* ---------- 選手の状態 → 動き ---------- */
const RING = P.BIKE.ringR;
function animate(u, m, dt) {
  // m: { v 速度, state, effort, exh, chain(外れ), k 曲率, vu 横の速さ, stairs, steep, air 0..1, wait(スタート前) }
  const a = u.a, go = (k, t, r) => { const d = t - a[k], s = r * dt; a[k] += Math.abs(d) <= s ? d : Math.sign(d) * s; };
  const ride = m.state === 'ride' || m.state === 'air' || m.state === 'mount' || m.state === 'done', carry = m.state === 'carry' || m.state === 'dismount' || (m.state === 'crashed' && a.carry > 0.5 && a.crash < 0.05);
  const push = m.state === 'push'; go('push', push ? 1 : 0, push ? 3.4 : 2.6); go('free', m.free ? 1 : 0, 7); u.free = !!m.free; go('carry', carry ? 1 : 0, 1.8); go('crash', m.state === 'crashed' || m.state === 'dnf' ? 1 : 0, m.state === 'crashed' || m.state === 'dnf' ? 4.5 : 1.6);
  const sprint = ride && m.effort === 'sprint' && !m.exh && !m.chain && m.v > 1.2; go('stand', sprint ? 1 : 0, sprint ? 2.6 : 2.0);
  go('stop', ride && m.v < 0.5 && m.state !== 'air' ? 1 : 0, m.v < 0.5 ? 2.2 : 3.4);
  go('hop', m.state === 'air' ? 1 : 0, 7); a.pitch = m.state === 'air' ? Math.cos(Math.PI * m.air) * 0.17 : (a.pitch || 0) * Math.max(0, 1 - 9 * dt);
  const coast = !ride || m.effort === 'brake' || m.chain || m.state === 'air' || m.v < 0.35 || m.state === 'done'; go('coast', coast ? 1 : 0, 5);
  // ケイデンス：低速は約60、平地は約90、スプリントは100回転/分ほど
  const cad = Math.min(m.v * 3.4, (5.4 + 5.6 * (1 - Math.exp(-m.v / 7))) * (sprint ? 1.12 : 1)); let w = cad * (1 - a.coast);
  if (coast) { const q = Math.round(a.ang / Math.PI) * Math.PI, d = q - a.ang; a.ang += d * Math.min(1, 4 * dt * a.coast); }
  a.ang -= w * dt; u.chain += w * dt * RING; if (u.chain > 0.0254) u.chain -= 0.0254 * Math.floor(u.chain / 0.0254);
  a.wheel += (a.carry > 0.5 ? 1.2 * Math.exp(-3 * dt) * 0 : m.v / 0.344) * dt; if (a.wheel > 1e4) a.wheel -= 6.283185 * 1500;
  const moving = Math.min(1, m.v / 1.4); const cad2 = 1.18 + 0.17 * m.v; a.run += dt * cad2 * moving; a.stride += (clamp(m.v * 0.33 / cad2 / 0.60, 0.42, 1.2) * moving - a.stride) * Math.min(1, 6 * dt);   // 走る足：歩幅は速さと足の回転に合わせる（足がすべらない）
  a.climb += ((m.stairs || m.steep ? 1 : 0) - a.climb) * Math.min(1, 5 * dt);
  const lean = a.carry > 0.4 || a.push > 0.3 || m.v < 1 ? 0 : clamp(-Math.atan(m.v * m.v * (m.k || 0) / 9.81) * 0.9 + clamp((m.vu || 0) * 0.10, -0.14, 0.14), -0.5, 0.5); u.lean = (u.lean || 0) + (lean - (u.lean || 0)) * Math.min(1, 5 * dt);
  a.steer += (clamp((m.k || 0) * 1.0 - (m.vu || 0) * 0.05, -0.5, 0.5) * (1 - a.carry) - a.steer) * Math.min(1, 7 * dt); a.look += (clamp((m.k || 0) * 7, -0.6, 0.6) - a.look) * Math.min(1, 3 * dt);
  a.breath += dt * (sprint ? 6 : 3.4); a.tuck += ((ride && m.v > 9.5 && !sprint ? 0.8 : 0) - a.tuck) * Math.min(1, 1.5 * dt); u.speed = m.v * 3.6;
}
// 位置と向きの行列（列優先）
function place(u, x, y, z, yaw, slope, extraRoll) {
  const r = (u.lean || 0) * (1 - u.a.crash) + u.a.crash * (1 - u.a.carry) * 1.32 + (extraRoll || 0), cy = Math.cos(yaw), sy = Math.sin(yaw), cs = Math.cos(slope), ss = Math.sin(slope), cr = Math.cos(r), sr = Math.sin(r), W = u.W;
  // Ry(yaw) * Rz(slope) * Rx(roll)
  const a00 = cy * cs, a01 = -cy * ss, a02 = sy, a10 = ss, a11 = cs, a20 = -sy * cs, a21 = sy * ss, a22 = cy;
  W[0] = a00; W[1] = a10; W[2] = a20; W[4] = a01 * cr + a02 * sr; W[5] = a11 * cr; W[6] = a21 * cr + a22 * sr; W[8] = -a01 * sr + a02 * cr; W[9] = -a11 * sr; W[10] = -a21 * sr + a22 * cr; W[12] = x; W[13] = y + u.a.crash * (1 - u.a.carry) * 0.16; W[14] = z; W[15] = 1; W[3] = W[7] = W[11] = 0;
}
// 乱数の種から選手の見た目を決める
function randomLook(seed, bike, number) {
  let s = (seed * 2654435761) >>> 0; const rnd = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; for (let i = 0; i < 4; i++) rnd();
  const kit = KITS[Math.floor(rnd() * KITS.length)], skin = SKINS[Math.floor(rnd() * rnd() * SKINS.length * 1.3) % SKINS.length], warm = rnd();
  return { kit, skin, legs: warm < 0.22 ? 0x17171a : 0, design: Math.floor(rnd() * 8), team: 1 + Math.floor(rnd() * 5), short: rnd() < 0.34, sock: [0xf2f2f0, 0x18181a, kit[0], 0xf2f2f0][Math.floor(rnd() * 4)], glove: [0x19191c, kit[0], 0x19191c, 0xededea][Math.floor(rnd() * 4)], lens: [0x2b4f7d, 0x7d2b2b, 0x3a3a40, 0x2f6b4c, 0x8a5a1c][Math.floor(rnd() * 5)], gframe: [kit[0], 0x18181a, 0xf4f4f2][Math.floor(rnd() * 3)], bike, number };
}
// 自分やオンラインの相手の見た目。wear はガチャのウェアの番号（0 は最初のウェア）
function playerLook(bike, number, wear) {
  const w = wear > 0 && G.CXWears ? G.CXWears[wear - 1] : null; if (!w) return baseLook(bike, number);
  return { kit: w.kit, skin: SKINS[0], design: 8, team: 0, short: !!w.short, sock: w.sock, glove: w.glove, lens: w.lens || 0x2b4f7d, gframe: w.kit[2], helmet2: w.kit[1] === w.kit[4] ? w.kit[2] : w.kit[1], bike, number: number || 1, wear: w };
}
const baseLook = (bike, number) => ({ kit: KITS[0], skin: SKINS[0], design: 7, team: 0, short: false, sock: 0xf2f2f0, glove: 0x19191c, lens: 0x2b4f7d, gframe: 0xf4f4f2, bike, number: number || 1 });
G.CXRider = { load, parse, Crowd, makeEnv, animate, place, randomLook, playerLook, BIKE_LOOK, KITS, get model() { return MODEL; }, set model(m) { MODEL = m; } };
})(window);
