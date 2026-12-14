'use strict';
/* HEX APPEAL: the honeycomb starts full of stacks. Drop the offered stacks beside them so matching tops hop together;
   ten of one colour on top burst. Clear every tile that started on the board (they wear a cream ring) to win.
   A tile is a number: its colour (1-8) plus 16 if it started on the board.

   How a drop resolves (deterministic; the logic runs instantly into an event list, the animation plays that list):
   - A queue of changed cells starts with the cell just filled (after a Swap: both cells).
   - Take the front cell A, top colour c. Its matches are neighbours (not frozen) with c on top.
   - The receiver is the stack with the longest top run of c among A and its matches. Ties go to A (the stack that
     just changed), then to the first neighbour in the fixed order E, NE, N, W, SW, S (axial directions).
   - Combo: every other stack in that group (A and all its matches) hands the receiver its whole top run, A first,
     then the neighbours in that same order. Tiles hop one at a time, top tile first, so a run lands upside down
     (it matters only for the rings).
   - The receiver goes to the front of the queue, the givers that still hold tiles to the back. A top run of 10 or more bursts and is
     collected; a burst thaws frozen neighbours and can open padlocked cells.
   - Repeat until the front cell has no match and the queue is empty. Every hop joins two runs into one, so it ends.
   Win: every board tile burst (the goal). Loss: no offered stack fits any open cell (board full) once everything has resolved. */
(()=>{
const{LW,LH,TAU,rand,clamp,lerp,smooth,store,shade,rr,dot,ell,label,sprite,blit,sfx,FX,modal,closeModal,hud,setSub,setPill,dock,dockSet}=AP;
const PAL=[null,'#ff4d5e','#3d8bff','#34cf74','#ffc531','#a66cff','#ff8a3d','#20c6d8','#ff6fb5'];
const BURST=10,K=.6,HV=.866,CX=200,LIFT=62,TRAY_Y=648,TRAY_X=[82,200,318];
let R,TR,TH,CY;

/* ---- board: flat-top hexes sorted back to front (that is also the draw order).
   Small: 19 cells (radius 2), R 44. Big: 37 cells (radius 3), R 35, so the whole honeycomb still fits the 400 px width
   (11R = 385) with no panning; a cell stays about 70 px wide and 36 px tall on screen. Arcade is always Small. ---- */
const DIRS=[[1,0],[1,-1],[0,-1],[-1,0],[-1,1],[0,1]];
let CELLS,NB,N,MID,BIGG=null,SPR=null,BG=null;const GEOS=[];
function mkGeo(big){const rad=big?3:2,R=big?35:44,CY=big?410:402,C=[];
 for(let q=-rad;q<=rad;q++)for(let r=-rad;r<=rad;r++){if(Math.abs(q+r)>rad)continue;C.push({q,r,x:CX+1.5*R*q,y:CY+Math.sqrt(3)*R*K*(r+q/2)})}
 C.sort((a,b)=>a.y-b.y||a.x-b.x);C.forEach((c,i)=>c.i=i);
 const nb=C.map(c=>{const o=[];for(const[dq,dr]of DIRS){const n=C.find(d=>d.q===c.q+dq&&d.r===c.r+dr);if(n)o.push(n.i)}return o});
 return{R,TR:R*.84,TH:5.4*R/44,CY,CELLS:C,NB:nb,N:C.length,MID:C.findIndex(c=>!c.q&&!c.r),SPR:null,BG:null}}
function setGeo(big){big=!!big;if(BIGG===big)return;if(BIGG!==null){const o=GEOS[+BIGG];o.SPR=SPR;o.BG=BG}
 const g=GEOS[+big]||(GEOS[+big]=mkGeo(big));BIGG=big;({R,TR,TH,CY,CELLS,NB,N,MID,SPR,BG}=g)}
setGeo(false);

/* ================= rules ================= */
const top=s=>s[s.length-1]&15;
function run(s){if(!s.length)return 0;const c=s[s.length-1]&15;let k=1;while(k<s.length&&(s[s.length-1-k]&15)===c)k++;return k}
function rng(seed){let a=seed>>>0;return()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
/* lv: the fixed level (kind 0 open, 1 rock, 2 colour pad, 3 padlock); st: the changing state {B stacks, fz frozen, lk locked,
   got: board tiles cleared, all: tiles burst in total} */
function valid(lv,st,i,s){const k=lv.kind[i];if(k===1||st.lk[i]||st.B[i].length||!s||!s.length)return false;return k!==2||top(s)===lv.padC[i]}
function fits(lv,st,s){for(let i=0;i<N;i++)if(valid(lv,st,i,s))return true;return false}
function anyFit(lv,st,tray){for(const s of tray)if(s&&fits(lv,st,s))return true;return false}
function resolve(lv,st,start,ev){const Q=start.slice();let guard=0;
 while(Q.length&&guard++<4000){const a=Q[0],s=st.B[a];
  if(!s.length||st.fz[a]){Q.shift();continue}
  const c=top(s);let best=a,br=run(s);const M=[];
  for(const n of NB[a]){const t=st.B[n];if(!t.length||st.fz[n]||top(t)!==c)continue;M.push(n);const r=run(t);if(r>br){br=r;best=n}}
  if(!M.length){Q.shift();continue}
  /* combo: every matching stack in the group (A and all its matches) pours its top run into the receiver, A first */
  const to=best,giv=[a,...M].filter(g=>g!==to);
  for(const from of giv){const F=st.B[from],k=run(F);
   st.B[to]=st.B[to].concat(F.slice(F.length-k).reverse());st.B[from]=F.slice(0,F.length-k);
   ev&&ev.push({k:'mv',a:from,b:to,c,n:k})}
  Q.shift();
  const T=st.B[to],r=run(T);
  if(r>=BURST){let o=0;for(let j=T.length-r;j<T.length;j++)if(T[j]&16)o++;st.B[to]=T.slice(0,T.length-r);st.got+=o;st.all+=r;ev&&ev.push({k:'burst',a:to,c,n:r,o});
   for(const n of NB[to])if(st.fz[n]){st.fz[n]=0;ev&&ev.push({k:'thaw',a:n});Q.push(n)}
   unlock(lv,st,ev)}
  Q.unshift(to);for(const g of giv)if(st.B[g].length&&!Q.includes(g))Q.push(g)}
 return ev}
function unlock(lv,st,ev){for(let i=0;i<N;i++)if(st.lk[i]&&st.got>=lv.need[i]){st.lk[i]=0;ev&&ev.push({k:'unlock',a:i})}}
/* Hammer: the stack is gone, and its board tiles count as cleared */
function smash(lv,st,i,ev){let o=0;for(const v of st.B[i])if(v&16)o++;st.got+=o;st.B[i]=[];st.fz[i]=0;unlock(lv,st,ev);return o}
function cloneSt(st){return{B:st.B.map(s=>s.slice()),fz:st.fz.slice(),lk:st.lk.slice(),got:st.got,all:st.all}}
/* drop stack s on cell i (no checks): returns the events */
function place(lv,st,i,s){st.B[i]=s.slice();return resolve(lv,st,[i],[])}

/* ---- difficulty dials ----
   nc colours · p2/p3: chance an offered stack has two / three colour bands · s1 tallest offered stack ·
   fill: stacks already on the board at the start (their tiles are the goal) · bh tallest board stack ·
   bp2/bp3: chance a board stack has two / three bands · rocks (cells gone for good) · locks (padlocked cells that open
   once a share of the board is cleared) · pads (cells that only take one top colour) · frz (board stacks frozen until a
   burst next door). Each new element arrives alone with a tip: two-colour offers L2, rocks L3, board stacks with hidden
   colours L4, three-colour stacks L5, padlocks L6, pads L10, frozen stacks L14. From L20 on the dials stay put. */
const TAB=[
/*  nc  p2   p3  s1 fill bh bp2 bp3 rk lk pad fz */
[3,0,0,4,7,4,0,0,0,0,0,0],[4,.35,0,4,8,4,0,0,0,0,0,0],[4,.5,0,4,9,5,.15,0,5,0,0,0],[5,.45,0,4,8,5,.4,0,3,0,0,0],
[5,.45,.1,4,8,5,.35,0,3,0,0,0],[5,.5,.12,5,8,5,.4,0,3,1,0,0],[5,.5,.12,5,9,5,.45,.05,3,1,0,0],[6,.55,.15,5,8,5,.4,.05,2,1,0,0],
[6,.55,.15,5,7,5,.45,.1,2,1,0,0],[6,.55,.15,5,7,5,.45,.05,1,1,1,0],[6,.55,.15,5,7,5,.5,.1,1,1,1,0],[6,.55,.15,5,7,5,.5,.1,1,1,1,0],
[6,.55,.15,5,7,5,.5,.1,1,1,1,0],[6,.55,.15,5,6,5,.5,.15,1,1,1,1],[6,.58,.17,5,7,5,.5,.15,1,1,1,1],[6,.55,.15,5,7,5,.5,.1,1,1,1,1],
[6,.55,.15,5,7,6,.5,.15,1,1,1,1],[6,.55,.15,5,8,6,.5,.15,1,1,1,1],[6,.55,.15,5,7,5,.5,.15,2,1,1,1],[6,.55,.15,5,8,6,.55,.15,2,1,1,1]];
/* Big board (37 cells): about twice the board tiles, more rocks, two padlocks / pads / frozen stacks, and 7 colours from L9,
   so a level runs 2-3x the moves of the same Small level on the same curve. */
const TABB=[
[3,0,0,4,16,4,0,0,0,0,0,0],[4,.35,0,4,17,4,0,0,0,0,0,0],[5,.5,0,4,18,5,.25,0,7,0,0,0],[5,.5,.05,4,18,5,.4,0,7,0,0,0],
[5,.5,.12,4,18,5,.4,0,7,0,0,0],[5,.5,.12,5,18,5,.45,0,7,2,0,0],[6,.5,.12,5,18,5,.45,.05,6,2,0,0],[6,.55,.15,5,18,5,.4,.05,6,2,0,0],
[7,.55,.15,5,16,5,.45,.05,4,2,0,0],[7,.55,.15,5,16,5,.5,.1,4,2,2,0],[7,.55,.15,5,17,5,.5,.1,4,2,2,0],[7,.55,.15,5,17,6,.5,.1,4,2,2,0],
[7,.55,.15,5,18,6,.5,.1,4,2,2,0],[7,.55,.15,5,15,5,.5,.15,4,2,2,2],[7,.55,.15,5,16,5,.5,.15,4,2,2,2],[7,.55,.15,5,16,6,.5,.1,4,2,2,2],
[7,.55,.15,5,16,6,.5,.15,4,2,2,2],[7,.55,.15,5,17,6,.5,.15,4,2,2,2],[7,.55,.15,5,17,6,.5,.15,5,2,2,2],[7,.55,.15,5,17,6,.55,.15,5,2,2,2]];
const SEEDSB=[0,1001,2001,3002,4011,5013,6007,7007,8004,9003,10004,11008,12012,13009,14005,15004,16006,17001,18013,19003,20011,21007,22001,23007,24011,25003,26008,27008,28016,29011,30003];
function cfgOf(L,big){const r=(big?TABB:TAB)[clamp(L,1,20)-1];return{nc:r[0],p2:r[1],p3:r[2],s1:r[3],fill:r[4],bh:r[5],bp2:r[6],bp3:r[7],rocks:r[8],locks:r[9],pads:r[10],frz:r[11],boost:1}}
/* arcade rounds: a smaller board to clear so a round stays under a minute and round 1 can still be lost */
function arcCfg(round){const L=clamp(3+Math.round((round-1)*1.35),3,15),c=cfgOf(L);c.fill=Math.min(c.fill,5+Math.floor(round/3));c.bh=Math.min(c.bh,4+Math.floor(round/4));c.rocks=Math.max(c.rocks,round<4?4:3);c.locks=0;c.lvl=L;return c}

function mkStack(Rg,c,cols){const n=2+Math.floor(Rg()*(c.s1-1)),u=Rg();let bands=u<c.p3?3:u<c.p3+c.p2?2:1;bands=Math.min(bands,n);
 const cut=[];for(let b=1;b<bands;b++){let x;do{x=1+Math.floor(Rg()*(n-1))}while(cut.includes(x));cut.push(x)}cut.sort((a,b)=>a-b);
 const s=[];let prev=0,k=0;for(let b=0;b<bands;b++){let col;do{col=cols[Math.floor(Rg()*cols.length)]}while(col===prev);prev=col;const end=b<bands-1?cut[b]:n;for(;k<end;k++)s.push(col)}return s}
function build(L,seed,c){c=c||cfgOf(L,BIGG);const Rg=rng((seed*2654435761+L*977+13)>>>0);
 const sh=a=>{for(let i=a.length-1;i>0;i--){const j=Math.floor(Rg()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
 const cols=sh([1,2,3,4,5,6,7,8]).slice(0,c.nc);
 const kind=new Array(N).fill(0),padC=new Array(N).fill(0),need=new Array(N).fill(0),lk=new Array(N).fill(0),fz=new Array(N).fill(0),B=CELLS.map(()=>[]);
 const order=sh(CELLS.map(x=>x.i));let p=0;
 /* rocks and padlocks stay off the middle cell so the board never splits into islands */
 const take=ok=>{for(let k=p;k<order.length;k++)if(ok(order[k])){const v=order[k];order.splice(k,1);order.splice(p,0,v);return order[p++]}return order[p++]};
 for(let k=0;k<c.rocks;k++)kind[take(i=>i!==MID)]=1;
 const locks=[];for(let k=0;k<c.locks;k++){const i=take(i=>i!==MID);kind[i]=3;lk[i]=1;locks.push(i)}
 for(let k=0;k<c.pads;k++){const i=take(()=>1);kind[i]=2;padC[i]=cols[Math.floor(Rg()*cols.length)]}
 /* the board stacks: no two neighbours start with the same top colour, so nothing moves before the first drop */
 const bc={p2:c.bp2,p3:c.bp3,s1:c.bh};let goal=0;
 for(let k=0;k<c.fill+c.frz;k++){const i=take(i=>kind[i]===0);if(i==null||kind[i]!==0)continue;let s,tries=0;
  const clash=t=>NB[i].some(n=>B[n].length&&!fz[n]&&top(B[n])===t);
  do{s=mkStack(Rg,bc,cols)}while(tries++<40&&clash(top(s)));
  if(clash(top(s))){const ok=cols.filter(x=>!clash(x)&&(s.length<2||x!==(s[s.length-1-run(s)]&15)));if(ok.length){const x=ok[Math.floor(Rg()*ok.length)];for(let j=s.length-run(s);j<s.length;j++)s[j]=x}}
  B[i]=s.map(v=>v|16);goal+=s.length;if(k>=c.fill)fz[i]=1}
 locks.forEach((i,k)=>need[i]=Math.max(5,Math.round(goal*(k+1)/(locks.length+1)/5)*5));
 const seq=[],alt=[];for(let k=0;k<420;k++)seq.push(mkStack(Rg,c,cols));const Ra=rng((seed*7919+L*31+5)>>>0);for(let k=0;k<60;k++)alt.push(mkStack(Ra,c,cols));
 return{L,seed,cols,kind,padC,need,goal,boost:c.boost,seq,alt,st:{B,fz,lk,got:0,all:0}}}

/* baked seeds: picked offline (see the notes) so each level's win rates sit on the curve and a lookahead player wins it */
const SEEDS=[0,1001,2001,3014,4002,5010,6009,7012,8012,9014,10015,11007,12010,13004,14010,15002,16009,17008,18012,19006,20007,21001,22002,23012,24008,25014,26003,27006,28004,29003,30009];
const ARC=[[1013,1015,1016],[2011,2009,2013],[3003,3002,3011],[4012,4014,4010],[5015,5001,5011],[6014,6004,6013],[7015,7014,7003],[8003,8008,8010],[9010,9004,9009],[10001,10002,10004]];
function seedFor(L){const S=BIGG?SEEDSB:SEEDS;return L<=30?S[L]:S[21+((L-31)%10)]}
const lvK=()=>AP.lvKey?AP.lvKey('hex'):'hexLevel',starK=()=>BIGG?'hexStarsBig':'hexStars';

/* ================= sound: own little synth, respects the shell's mute switch ================= */
let AC=null;
function snd(f,d,type='sine',v=.05,f2=0,delay=0){if(store.get('mute',false))return;try{AC=AC||new(window.AudioContext||window.webkitAudioContext)();if(AC.state==='suspended')AC.resume();const t=AC.currentTime+delay,o=AC.createOscillator(),gn=AC.createGain();o.type=type;o.frequency.setValueAtTime(f,t);if(f2)o.frequency.exponentialRampToValueAtTime(f2,t+d);gn.gain.setValueAtTime(v,t);gn.gain.exponentialRampToValueAtTime(.0001,t+d);o.connect(gn).connect(AC.destination);o.start(t);o.stop(t+d+.03)}catch(e){}}
const S={
 pick:()=>snd(520,.07,'triangle',.045,780),
 drop:()=>{snd(190,.1,'sine',.09,95);snd(640,.04,'triangle',.025)},
 back:()=>snd(420,.08,'triangle',.035,300),
 /* the hop tick climbs a step with every tile of the chain */
 hop:k=>{const f=440*Math.pow(2,Math.min(k,34)/14);snd(f,.055,'triangle',.05,f*1.22)},
 land:()=>snd(240,.035,'sine',.035,170),
 burst:()=>{snd(240,.3,'sawtooth',.025,1100);snd(90,.18,'sine',.09,45);[1046,1318,1568,2093].forEach((f,i)=>snd(f,.18,'triangle',.04,0,.04+i*.05))},
 count:k=>snd(1500+(k%5)*60,.025,'square',.012),
 ice:()=>{[2600,3100,2200].forEach((f,i)=>snd(f,.06,'triangle',.03,f*.6,i*.03));snd(500,.12,'sine',.03,200)},
 unlock:()=>{snd(700,.05,'square',.03);snd(1050,.12,'triangle',.05,0,.06)},
 smash:()=>{snd(120,.2,'square',.06,50);snd(900,.08,'sawtooth',.02,200)},
 swap:()=>snd(330,.18,'sine',.05,660),
 fresh:()=>[660,880,1100].forEach((f,i)=>snd(f,.08,'triangle',.04,0,i*.05)),
 nope:()=>snd(180,.1,'square',.035,120)
};

/* ================= drawing ================= */
const hexPt=(r,k,a)=>[Math.cos(a*Math.PI/3)*r,Math.sin(a*Math.PI/3)*r*k];
function hexPath(g,x,y,r,k){g.beginPath();for(let a=0;a<6;a++){const[px,py]=hexPt(r,k,a);a?g.lineTo(x+px,y+py):g.moveTo(x+px,y+py)}g.closePath()}
/* one hex tile prism, origin at the centre of its top face */
function tileArt(g,col,gold){const P=[0,1,2,3].map(a=>hexPt(TR,K,a));
 const sides=[shade(col,-.16),shade(col,-.3),shade(col,-.44)];
 for(let f=0;f<3;f++){const a=P[f],b=P[f+1];g.beginPath();g.moveTo(a[0],a[1]);g.lineTo(b[0],b[1]);g.lineTo(b[0],b[1]+TH);g.lineTo(a[0],a[1]+TH);g.closePath();g.fillStyle=sides[f];g.fill()}
 g.strokeStyle=shade(col,-.58);g.lineWidth=1.1;g.beginPath();P.forEach((p,k)=>k?g.lineTo(p[0],p[1]+TH-.4):g.moveTo(p[0],p[1]+TH-.4));g.stroke();
 g.strokeStyle='rgba(255,255,255,.18)';g.lineWidth=.8;g.beginPath();g.moveTo(P[1][0],P[1][1]+.6);g.lineTo(P[1][0],P[1][1]+TH-.8);g.moveTo(P[2][0],P[2][1]+.6);g.lineTo(P[2][0],P[2][1]+TH-.8);g.stroke();
 hexPath(g,0,0,TR,K);g.fillStyle=col;g.fill();
 const gr=g.createLinearGradient(-TR*.6,-TR*K,TR*.5,TR*K);gr.addColorStop(0,'rgba(255,255,255,.42)');gr.addColorStop(.45,'rgba(255,255,255,.06)');gr.addColorStop(1,'rgba(0,0,0,.1)');
 hexPath(g,0,-.4,TR*.82,K);g.fillStyle=gr;g.fill();
 hexPath(g,0,0,TR-.6,K);g.strokeStyle=shade(col,.38);g.lineWidth=1.3;g.stroke();
 /* board tiles: a cream band with a dark edge round the sides, and a cream ring on the top face (reads on every colour) */
 if(gold){const band=(y,w,c)=>{g.strokeStyle=c;g.lineWidth=w;g.beginPath();P.forEach((p,k)=>k?g.lineTo(p[0],p[1]+y):g.moveTo(p[0],p[1]+y));g.stroke()};
  band(TH*.55,3.2,'rgba(40,20,10,.75)');band(TH*.5,1.9,'#fff4cf');
  hexPath(g,0,0,TR*.74,K);g.strokeStyle='rgba(40,20,10,.55)';g.lineWidth=3.4;g.stroke();hexPath(g,0,0,TR*.74,K);g.strokeStyle='#fff4cf';g.lineWidth=1.9;g.stroke()}
 g.strokeStyle='rgba(255,255,255,.65)';g.lineWidth=1.4;g.lineCap='round';g.beginPath();const a=hexPt(TR*.8,K,3.3),b=hexPt(TR*.8,K,4.4);g.moveTo(a[0],a[1]);g.lineTo(b[0],b[1]);g.stroke()}
function spr(){if(SPR)return SPR;SPR={};const hh=TR*HV*K;for(let c=1;c<PAL.length;c++){SPR[c]=sprite(2*TR+6,2*hh+TH+7,TR+3,hh+3,g=>tileArt(g,PAL[c]),3);SPR[c|16]=sprite(2*TR+6,2*hh+TH+7,TR+3,hh+3,g=>tileArt(g,PAL[c],1),3)}
 SPR.rock=sprite(2*TR+6,2*TR*HV*K+30,TR+3,TR*HV*K+20,g=>rockArt(g),3);return SPR}
function rockArt(g){const h=15,P=[];for(let a=0;a<6;a++){const r=TR*(.84+((a*37)%5)*.025);P.push([Math.cos(a*Math.PI/3+.12)*r,Math.sin(a*Math.PI/3+.12)*r*K])}
 g.fillStyle='rgba(30,20,40,.35)';ell(g,0,4,TR*.95,TR*K*.85);
 for(let a=0;a<6;a++){const p=P[a],q=P[(a+1)%6];if(p[1]<-1&&q[1]<-1)continue;g.beginPath();g.moveTo(p[0],p[1]-h+4);g.lineTo(q[0],q[1]-h+4);g.lineTo(q[0],q[1]+2);g.lineTo(p[0],p[1]+2);g.closePath();g.fillStyle=a===0?'#8d8aa0':a===1?'#76738a':'#625f76';g.fill()}
 g.beginPath();P.forEach((p,k)=>k?g.lineTo(p[0]*.92,p[1]*.92-h):g.moveTo(p[0]*.92,p[1]*.92-h));g.closePath();g.fillStyle='#b7b4c6';g.fill();g.strokeStyle='#d6d3e2';g.lineWidth=1.2;g.stroke();
 g.strokeStyle='#7b788f';g.lineWidth=1.6;g.lineCap='round';g.beginPath();g.moveTo(-10,-h-4);g.lineTo(-2,-h+1);g.lineTo(4,-h-3);g.moveTo(8,-h+5);g.lineTo(14,-h+2);g.stroke();
 g.fillStyle='rgba(255,255,255,.35)';ell(g,-9,-h-6,7,2.5)}
/* each colour also has a symbol so the game never depends on hue alone */
function glyph(g,v,x,y,r,a){if(a<=.02)return;g.save();g.translate(x,y);g.scale(1,K*1.25);g.globalAlpha=a;g.fillStyle=g.strokeStyle='rgba(255,255,255,.92)';g.lineWidth=r*.42;g.lineJoin=g.lineCap='round';g.beginPath();
 switch(v){
  case 1:g.arc(0,0,r*.72,0,TAU);g.fill();break;
  case 2:g.moveTo(0,-r*.86);g.lineTo(r*.86,r*.62);g.lineTo(-r*.86,r*.62);g.closePath();g.fill();break;
  case 3:g.rect(-r*.66,-r*.66,r*1.32,r*1.32);g.fill();break;
  case 4:for(let i=0;i<10;i++){const q=i%2?r*.44:r,an=-Math.PI/2+i*Math.PI/5;g.lineTo(Math.cos(an)*q,Math.sin(an)*q)}g.closePath();g.fill();break;
  case 5:g.moveTo(0,-r);g.lineTo(r*.72,0);g.lineTo(0,r);g.lineTo(-r*.72,0);g.closePath();g.fill();break;
  case 6:g.moveTo(-r*.74,0);g.lineTo(r*.74,0);g.moveTo(0,-r*.74);g.lineTo(0,r*.74);g.lineWidth=r*.5;g.stroke();break;
  case 7:g.moveTo(0,-r);g.lineTo(r*.56,.02*r);g.arc(0,r*.3,r*.62,-.45,Math.PI+.45);g.closePath();g.fill();break;
  default:g.moveTo(0,r*.9);g.bezierCurveTo(-r*1.35,-r*.1,-r*.6,-r*1.15,0,-r*.35);g.bezierCurveTo(r*.6,-r*1.15,r*1.35,-r*.1,0,r*.9);g.fill()}
 g.restore()}
/* a stack of tiles standing on (x,y); sq stretches it (spring), sc scales it (tray, card) */
function drawStack(g,x,y,s,sc=1,sq=0,o){if(!s||!s.length)return;const S=spr(),h=TH*sc*(1+sq);
 for(let k=0;k<s.length;k++)blit(g,S[s[k]],x,y-k*h,sc);
 if(!o||o.mark!==false){const ty=y-(s.length-1)*h,c=top(s),n=run(s);glyph(g,c,x,ty,TR*.42*sc,.38);
  if(n>1)label(g,String(n),x,ty+.5,(n>=8?17:15)*sc,n>=8?'#fff3b0':'#fff',shade(PAL[c],-.5),3.2*sc)}}
function stackTop(i,n,sq=0){return CELLS[i].y-n*TH*(1+sq)}
/* frozen: a block of ice round the whole stack */
function iceArt(g,x,y,n,t){const ht=n*TH+6,P=[0,1,2,3,4,5].map(a=>hexPt(TR+4,K,a));
 g.beginPath();g.moveTo(x+P[0][0],y+P[0][1]+TH);for(const a of[1,2,3])g.lineTo(x+P[a][0],y+P[a][1]+TH);for(const a of[3,4,5,0])g.lineTo(x+P[a][0],y+P[a][1]-ht);g.closePath();
 g.fillStyle='rgba(190,232,255,.5)';g.fill();g.strokeStyle='rgba(235,250,255,.9)';g.lineWidth=1.6;g.stroke();
 hexPath(g,x,y-ht,TR+4,K);g.fillStyle='rgba(225,246,255,.72)';g.fill();g.stroke();
 g.strokeStyle='rgba(255,255,255,.8)';g.lineWidth=2.2;g.lineCap='round';g.beginPath();g.moveTo(x-TR*.62,y-ht+8);g.lineTo(x-TR*.62,y-4);g.moveTo(x-TR*.42,y-ht+12);g.lineTo(x-TR*.42,y-ht+20);g.stroke();
 const sp=.6+.4*Math.sin(t*3+x);g.save();g.translate(x+TR*.25,y-ht);g.scale(1,K);g.strokeStyle=`rgba(80,150,210,${.7*sp})`;g.lineWidth=2;g.beginPath();for(let a=0;a<3;a++){const an=a*Math.PI/3;g.moveTo(Math.cos(an)*9,Math.sin(an)*9);g.lineTo(-Math.cos(an)*9,-Math.sin(an)*9)}g.stroke();g.restore()}
function padlock(g,x,y,n,a=1,s=1){g.save();g.translate(x,y);g.scale(s,s);g.globalAlpha=a;g.strokeStyle='#2b1d3a';g.lineWidth=6;g.beginPath();g.arc(0,-6,7,Math.PI,0);g.stroke();g.strokeStyle='#dfe5f5';g.lineWidth=3;g.beginPath();g.arc(0,-6,7,Math.PI,0);g.stroke();
 g.fillStyle='#2b1d3a';rr(g,-13,-8,26,22,6);g.fill();g.fillStyle='#ffc312';rr(g,-11.5,-6.5,23,19,5);g.fill();g.fillStyle='#ffe07a';rr(g,-11.5,-6.5,23,6,3);g.fill();label(g,String(n),0,3.5,13,'#2b1d3a','',0);g.restore()}
function hand(g,x,y,press){g.save();g.translate(x+3,y+4+press*3);g.rotate(-.4);g.translate(0,17);g.scale(1.25-press*.1,1.25-press*.1);
 g.lineJoin='round';g.beginPath();g.moveTo(-3.6,0);g.lineTo(-3.6,-15);g.quadraticCurveTo(0,-19.5,3.6,-15);g.lineTo(3.6,-4);g.quadraticCurveTo(13.5,-5,13.5,3);g.lineTo(12.5,12);g.quadraticCurveTo(10,19.5,2,19.5);g.lineTo(-3,19.5);g.quadraticCurveTo(-10,17,-11.5,8);g.quadraticCurveTo(-12.5,1.5,-7,3.5);g.lineTo(-3.6,6.5);g.closePath();
 g.strokeStyle='#2b1d3a';g.lineWidth=3.2;g.stroke();g.fillStyle='#fff';g.fill();g.restore()}
function honeyBg(g,W,H){const s=g.createLinearGradient(0,0,0,H);s.addColorStop(0,'#45306e');s.addColorStop(.55,'#2f3f72');s.addColorStop(1,'#1f2b52');g.fillStyle=s;g.fillRect(0,0,W,H);
 g.strokeStyle='rgba(255,255,255,.045)';g.lineWidth=2;const r=22;for(let y=-r,row=0;y<H+r;y+=r*1.732/2*1.0,row++)for(let x=(row%2)*r*1.5-r;x<W+r;x+=r*3)hexPath(g,x,y,r*.92,1),g.stroke()}
/* the honeycomb platform, cells as sunken sockets */
function boardArt(g,cells,r,k,th,sc){
 g.fillStyle='rgba(10,8,30,.35)';for(const c of cells){hexPath(g,c.x+4,c.y+th+8*sc,r*1.06,k);g.fill()}
 for(const c of cells){const P=[0,1,2,3].map(a=>hexPt(r*1.04,k,a));const col=['#7a4b2a','#653d22','#52311b'];for(let f=0;f<3;f++){g.beginPath();g.moveTo(c.x+P[f][0],c.y+P[f][1]);g.lineTo(c.x+P[f+1][0],c.y+P[f+1][1]);g.lineTo(c.x+P[f+1][0],c.y+P[f+1][1]+th);g.lineTo(c.x+P[f][0],c.y+P[f][1]+th);g.closePath();g.fillStyle=col[f];g.fill()}}
 for(const c of cells){hexPath(g,c.x,c.y,r*1.04,k);g.fillStyle='#9a6638';g.fill();hexPath(g,c.x,c.y-1,r*.98,k);g.strokeStyle='#d39a5c';g.lineWidth=2*sc;g.stroke()}
 for(const c of cells){hexPath(g,c.x,c.y+1.5*sc,r*.86,k);g.fillStyle='#3d2414';g.fill();hexPath(g,c.x,c.y+2.5*sc,r*.84,k);const gr=g.createLinearGradient(0,c.y-r*k,0,c.y+r*k);gr.addColorStop(0,'#3a2213');gr.addColorStop(1,'#5c3a21');g.fillStyle=gr;g.fill()}}
function bg(){return BG||(BG=sprite(LW,LH,0,0,g=>{honeyBg(g,LW,LH);
 /* lights */
 for(const[x,y,r,a]of[[70,180,90,.06],[330,260,100,.05],[200,420,170,.05],[90,640,90,.04]]){const q=g.createRadialGradient(x,y,0,x,y,r);q.addColorStop(0,`rgba(255,210,120,${a*2})`);q.addColorStop(1,'rgba(255,210,120,0)');g.fillStyle=q;g.fillRect(x-r,y-r,r*2,r*2)}
 boardArt(g,CELLS,R,K,15,1);
 /* tray shelf */
 g.fillStyle='rgba(10,8,30,.35)';rr(g,12,TRAY_Y-36,LW-24,82,24);g.fill();g.fillStyle='#3c2c5e';rr(g,12,TRAY_Y-42,LW-24,80,24);g.fill();g.fillStyle='rgba(255,255,255,.06)';rr(g,16,TRAY_Y-40,LW-32,6,3);g.fill();
 for(const x of TRAY_X){hexPath(g,x,TRAY_Y+9,TR*1.06,K);g.fillStyle='#241a3e';g.fill();hexPath(g,x,TRAY_Y+5,TR*1.06,K);g.fillStyle='#55427f';g.fill();hexPath(g,x,TRAY_Y+5,TR*.92,K);g.fillStyle='#4a3972';g.fill()}
 /* cream top band with a honey drip edge (the HUD sits on it) */
 g.fillStyle='rgba(10,8,30,.3)';g.fillRect(0,0,LW,62);g.fillStyle='#fff3d6';g.fillRect(0,0,LW,54);
 g.fillStyle='#f4b33c';g.fillRect(0,50,LW,6);for(let x=6,k=0;x<LW;x+=23,k++){const d=6+((k*7)%5)*2.2;g.beginPath();g.moveTo(x-6,54);g.quadraticCurveTo(x-5,54+d,x,54+d+3);g.quadraticCurveTo(x+5,54+d,x+6,54);g.fill();dot(g,x,54+d+1.5,4.2)}
 g.fillStyle='rgba(255,255,255,.4)';g.fillRect(0,50,LW,1.5)},2))}
function star(g,x,y,r,rot,c){g.save();g.translate(x,y);g.rotate(rot);g.fillStyle=c;g.beginPath();for(let i=0;i<8;i++){const q=i%2?r*.3:r,a=i*Math.PI/4;g.lineTo(Math.cos(a)*q,Math.sin(a)*q)}g.closePath();g.fill();g.restore()}

const ICON={hammer:'<path d="M10.2 5.6l3.4-3.4 6.9 6.9-3.4 3.4z" fill="currentColor"/><path d="M12.6 10.3L3.8 19.1" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"/>',
 swap:'<path d="M4.5 8h14M15 4.2L18.8 8 15 11.8M19.5 16h-14M9 12.2L5.2 16 9 19.8" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>',
 fresh:'<path d="M19 12.5a7 7 0 1 1-2.2-5.6" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/><path d="M18.6 3.2v4.4h-4.4" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>'};
const TIPS={1:['Clear the ringed tiles off the board.','Drop next to a matching top · 10 burst!'],2:['Two-colour stacks: only the top colour','hops. Watch the arrows while you drag.'],
 3:['Rocks block their cell for good.','Fewer cells: plan where runs can grow.'],4:['Board stacks hide colours underneath.','Clear the top colour to reach the next.'],
 5:['Three-colour stacks now: clear the top','colour before the next one can match'],6:['A padlocked cell opens once you have','cleared the number on its lock'],10:['A coloured pad only takes a stack','with that colour on top'],
 14:['Frozen stacks wake up when a','burst happens right next to them']};

const Game={
 _:{resolve,smash,build,cfgOf,arcCfg,valid,fits,anyFit,place,cloneSt,run,top,setGeo,get NB(){return NB},get CELLS(){return CELLS},get N(){return N},get big(){return BIGG},SEEDS,get SEEDSB(){return SEEDSB},ARC,seedFor,BURST,TABB},
 bestLine(){const m=store.get(AP.big&&AP.big()?'hexStarsBig':'hexStars',{});let n=0;for(const k in m)n+=m[k];return n?'★ '+n:''},
 begin(arc){this.arc=arc||null;this.big=!arc&&!!(AP.big&&AP.big());setGeo(this.big);
  if(arc){const r=arc.round||1,list=ARC[Math.min(r,ARC.length)-1];this.cfg=arcCfg(r);this.level=this.cfg.lvl;this.seed=list[Math.floor(Math.random()*list.length)]}
  else{this.cfg=null;this.level=store.get(lvK(),1);this.seed=seedFor(this.level)}
  this.setup()},
 setup(){setGeo(this.big);this.lvNow=this.level;const lv=build(Math.min(this.level,20),this.seed,this.cfg?Object.assign({},this.cfg):null);this.lv=lv;
  this.st=cloneSt(lv.st);this.D=lv.st.B.map(s=>s.slice());this.dfz=lv.st.fz.slice();this.dlk=lv.st.lk.slice();this.dlkA=new Array(N).fill(0);
  this.tray=lv.seq.slice(0,3).map(s=>s.slice());this.si=3;this.ai=0;this.trayAp=[-.0,-.12,-.24];
  Object.assign(this,{tm:0,ev:[],cur:null,fl:[],bf:[],inTo:new Array(N).fill(0),sq:new Array(N).fill(0),sv:new Array(N).fill(0),chain:0,tick:0,bursts:0,
   drag:null,back:null,sel:-1,hint:null,hover:-1,pv:null,pvKey:'',mode:null,swapA:-1,over:false,winT:0,loseT:0,dead:false,placed:0,chips:[],shown:0,bump:0,shake:0,used:0,combo:0,smash:[]});
  this.fx=new FX();this.fxS=new FX();const b=lv.boost;this.uses={hammer:b,swap:b,fresh:b};
  hud('Hex Appeal','','');setPill('');
  dock([{id:'hammer',label:'Hammer',icon:ICON.hammer,n:b,fn:()=>this.tool('hammer'),aria:'Hammer: smash one stack on the board'},
   {id:'swap',label:'Swap',icon:ICON.swap,n:b,fn:()=>this.tool('swap'),aria:'Swap: move a stack to another cell or swap two'},
   {id:'fresh',label:'New 3',icon:ICON.fresh,n:b,fn:()=>this.refresh(),aria:'Swap the offered stacks for three new ones'}]);
  this.tip=this.arc?null:TIPS[this.level]||null;this.dead=!anyFit(lv,this.st,this.tray)},

 /* ---------- input ---------- */
 cellAt(x,y,tol=1){let best=-1,bd=1e9;for(const c of CELLS){const dx=x-c.x,dy=(y-c.y)/K,d=dx*dx+dy*dy;if(d<bd){bd=d;best=c.i}}return bd<(R*tol)*(R*tol)?best:-1},
 /* a tap on the board: the cell, or the stack body standing on it (front stacks first) */
 pickCell(p){for(let i=N-1;i>=0;i--){const c=CELLS[i],n=this.D[i].length;if(!n)continue;const ty=stackTop(i,n);if(Math.abs(p.x-c.x)<TR*.95&&p.y>ty-TR*K&&p.y<c.y+TR*K+TH)return i}return this.cellAt(p.x,p.y,.95)},
 trayAt(p){if(p.y<TRAY_Y-90||p.y>TRAY_Y+40)return -1;for(let k=0;k<3;k++)if(Math.abs(p.x-TRAY_X[k])<58&&this.tray[k]&&this.trayAp[k]>.6)return k;return -1},
 busy(){return!!(this.cur||this.ev.length||this.fl.length)},
 down(p){setGeo(this.big);if(this.over||this.winT||this.tm<.35)return;
  for(const c of this.chips)if(Math.abs(p.x-c.x)<=c.w/2+4&&Math.abs(p.y-c.y)<=22){sfx.tap();c.fn();return}
  if(this.mode){const i=this.pickCell(p);if(i>=0)this.toolAt(i);else if(this.trayAt(p)<0){this.mode=null;this.swapA=-1}return}
  const k=this.trayAt(p);
  if(k>=0){this.drag={k,x:p.x,y:p.y,sx:p.x,sy:p.y,moved:false};this.hover=-1;S.pick();return}
  if(this.sel>=0){const i=this.cellAt(p.x,p.y,1.05);if(i>=0&&valid(this.lv,this.st,i,this.tray[this.sel])){this.drop(this.sel,i);return}
   if(i>=0){this.refuse(i,this.tray[this.sel]);return}this.sel=-1}},
 move(p){const d=this.drag;if(!d)return;d.x=p.x;d.y=p.y;if(Math.hypot(p.x-d.sx,p.y-d.sy)>9)d.moved=true;
  if(!d.moved){this.hover=-1;return}
  const i=this.cellAt(p.x,p.y-LIFT,1.25);this.hover=i>=0&&valid(this.lv,this.st,i,this.tray[d.k])?i:-1;this.badHover=i>=0&&this.hover<0?i:-1},
 up(){const d=this.drag;if(!d)return;this.drag=null;
  if(!d.moved){this.sel=this.sel===d.k?-1:d.k;this.hover=-1;return}
  if(this.hover>=0){this.drop(d.k,this.hover);return}
  if(this.badHover>=0)this.refuse(this.badHover,this.tray[d.k]);else S.back();
  this.back={k:d.k,x:d.x,y:d.y-LIFT,t:0};this.hover=-1;this.badHover=-1},
 refuse(i,s){S.nope();const lv=this.lv,c=CELLS[i];let m='';
  if(lv.kind[i]===1)m='Rock';else if(this.st.lk[i])m='Locked';else if(this.st.B[i].length)m='Taken';else if(lv.kind[i]===2&&s&&top(s)!==lv.padC[i])m='Wrong colour';
  if(m)this.fx.text(c.x,c.y-30,m,'#ffb3bd',15,.9);this.sq[i]+=.05},
 /* ---------- moves ---------- */
 drop(k,i){const s=this.tray[k];if(!s||!valid(this.lv,this.st,i,s))return;
  this.ff();this.tray[k]=null;this.sel=-1;this.hover=-1;this.pv=null;this.pvKey='';this.tip=this.placed>=2?null:this.tip;
  const ev=place(this.lv,this.st,i,s);this.D[i]=s.slice();this.sv[i]=-1.6;this.chain=0;this.tick=0;this.bursts=0;this.placed++;S.drop();
  const c=CELLS[i];this.fx.puff(c.x,c.y+4,'rgba(255,240,210,.8)',8,45,5);
  this.ev.push(...ev);
  if(!this.tray[0]&&!this.tray[1]&&!this.tray[2]){for(let j=0;j<3;j++){this.tray[j]=this.lv.seq[this.si++%this.lv.seq.length].slice();this.trayAp[j]=-.18-j*.1}}
  this.dead=!anyFit(this.lv,this.st,this.tray)},
 tool(id){if(this.over||this.winT)return;if(this.uses[id]<=0){S.nope();return}closeModal();if(this.loseT)this.loseT=0;
  this.mode=this.mode===id?null:id;this.swapA=-1;this.sel=-1;S.pick()},
 toolAt(i){const lv=this.lv,st=this.st,c=CELLS[i];
  if(this.mode==='hammer'){if(!st.B[i].length){S.nope();return}this.ff();
   const s=this.D[i];for(let k=0;k<s.length;k++){const y=stackTop(i,k);this.smash.push({x:c.x+rand(-8,8),y,vx:rand(-120,120),vy:rand(-260,-120),r:rand(-6,6),a:rand(0,TAU),c:s[k],t:0})}
   if(this.dfz[i])this.fx.burst(c.x,c.y-20,['#e6f6ff','#bfe6ff','#fff'],16,160);
   const ue=[],o=smash(lv,st,i,ue);this.shown+=o;if(o)this.bump=1;this.D[i]=[];this.dfz[i]=0;this.ev.push(...ue);this.shake=.25;S.smash();this.fx.ring(c.x,c.y,TR,'#fff',K);
   this.spend('hammer');return}
  if(this.mode==='swap'){
   if(this.swapA<0){if(!st.B[i].length||st.fz[i]){S.nope();if(st.fz[i])this.fx.text(c.x,c.y-30,'Frozen','#bfe6ff',15,.9);return}this.swapA=i;S.pick();return}
   const a=this.swapA;if(a===i){this.swapA=-1;return}
   const A=st.B[a],Bs=st.B[i],ok=lv.kind[i]!==1&&!st.lk[i]&&!st.fz[i]&&(lv.kind[i]!==2||top(A)===lv.padC[i])&&(!Bs.length||lv.kind[a]!==2||top(Bs)===lv.padC[a]);
   if(!ok){this.refuse(i,A);return}
   this.ff();st.B[a]=Bs;st.B[i]=A;const ev=[{k:'sw',a,b:i}];resolve(lv,st,Bs.length?[i,a]:[i],ev);this.chain=0;this.tick=0;this.bursts=0;this.ev.push(...ev);S.swap();
   this.spend('swap');return}},
 spend(id){this.uses[id]--;this.used++;dockSet(id,this.uses[id]);this.mode=null;this.swapA=-1;this.over=false;this.loseT=0;this.dead=!anyFit(this.lv,this.st,this.tray)},
 refresh(){if(this.over&&!this.loseT||this.winT)return;if(this.uses.fresh<=0){S.nope();return}closeModal();this.mode=null;this.drag=null;this.sel=-1;
  for(let j=0;j<3;j++){this.tray[j]=this.lv.alt[this.ai++%this.lv.alt.length].slice();this.trayAp[j]=-.1-j*.08}
  S.fresh();this.spend('fresh')},
 /* ---------- playback: the logic is already final; this replays its events on the display copy ---------- */
 startEv(e){this.cur=e;e.t=0;e.go=0;e.live=0;
  if(e.k==='mv'){e.gap=Math.max(.034,.078*Math.pow(.9,this.chain));e.dur=Math.max(.16,.24*Math.pow(.94,this.chain));this.chain++}
  else if(e.k==='burst'){this.bursts++;const c=CELLS[e.a],y=stackTop(e.a,this.D[e.a].length);S.burst();this.fx.ring(c.x,y,TR*1.1,'#fff',K);this.fx.ring(c.x,y,TR*.7,PAL[e.c],K);
   this.fx.burst(c.x,y,[PAL[e.c],shade(PAL[e.c],.45),'#fff'],26,230);this.fxS.text(c.x,y-26,e.o?'-'+e.o:'Pop!',e.o?'#ffd54a':'#fff',26,1);
   if(this.bursts>1)this.fxS.text(c.x,y-56,'Combo x'+this.bursts+'!','#ffd23f',22,1.2);this.sv[e.a]=1.4}
  else if(e.k==='thaw'){this.dfz[e.a]=0;const c=CELLS[e.a],y=stackTop(e.a,this.D[e.a].length/2);S.ice();this.fx.burst(c.x,y,['#e6f6ff','#bfe6ff','#ffffff'],22,190);this.fx.ring(c.x,c.y,TR*1.2,'#bfe6ff',K);this.fx.text(c.x,y-30,'Thawed!','#d8f2ff',16)}
  else if(e.k==='unlock'){this.dlk[e.a]=0;this.dlkA[e.a]=.001;const c=CELLS[e.a];S.unlock();this.fx.burst(c.x,c.y,['#ffc312','#fff','#ffe07a'],16,170);this.fx.text(c.x,c.y-34,'Unlocked!','#ffd23f',16)}
  else if(e.k==='sw'){e.dur=.32}},
 stepEv(dt){const e=this.cur;e.t+=dt;
  if(e.k==='mv'){while(e.go<e.n&&e.t>=e.go*e.gap){const c=this.D[e.a].pop(),A=CELLS[e.a],B=CELLS[e.b];this.sv[e.a]+=.35;
    const di=this.D[e.b].length+this.inTo[e.b]++;this.fl.push({c,a:e.a,b:e.b,x0:A.x,y0:stackTop(e.a,this.D[e.a].length),di,t:0,dur:e.dur,e});e.go++;e.live++;S.hop(this.tick++)}
   if(e.go>=e.n&&e.live<=0)this.cur=null}
  else if(e.k==='burst'){const gap=Math.max(.03,.05-e.n*.001);while(e.go<e.n&&e.t>=.08+e.go*gap){const c=this.D[e.a].pop(),C=CELLS[e.a],y=stackTop(e.a,this.D[e.a].length);
    if(c&16)this.bf.push({c,x0:C.x,y0:y,t:0,k:e.go,wob:rand(-1,1)});else this.fx.puff(C.x+rand(-14,14),y,shade(PAL[c&15],.4),3,70,5);e.go++;if(e.go%3===0)this.fx.puff(C.x+rand(-14,14),y,shade(PAL[c&15],.5),2,40,4)}
   if(e.go>=e.n&&e.t>=.08+e.n*gap+.12)this.cur=null}
  else if(e.k==='sw'){if(e.t>=e.dur){const t=this.D[e.a];this.D[e.a]=this.D[e.b];this.D[e.b]=t;this.sv[e.a]=-1;this.sv[e.b]=-1;S.drop();this.cur=null}}
  else if(e.t>=.22)this.cur=null},
 /* finish everything at once (a new drop or a booster while tiles are still flying): display = logic */
 ff(){for(const f of this.fl){this.D[f.b].push(f.c);f.e.live--}this.fl=[];this.inTo.fill(0);
  const fin=e=>{if(e.k==='mv'){const k=e.n-(e.go||0);if(k>0)this.D[e.b].push(...this.D[e.a].splice(this.D[e.a].length-k,k).reverse())}
   else if(e.k==='burst'){const k=e.n-(e.go||0);if(k>0)for(const v of this.D[e.a].splice(this.D[e.a].length-k,k))if(v&16)this.shown++}
   else if(e.k==='thaw')this.dfz[e.a]=0;else if(e.k==='unlock'){this.dlk[e.a]=0;this.dlkA[e.a]=1}
   else if(e.k==='sw'){const t=this.D[e.a];this.D[e.a]=this.D[e.b];this.D[e.b]=t}};
  if(this.cur){fin(this.cur);this.cur=null}for(const e of this.ev)fin(e);this.ev=[];
  this.shown+=this.bf.length;this.bf=[];this.shown=Math.min(this.shown,this.st.got)},
 meterX(){return 92+232*clamp(this.shown/this.lv.goal,0,1)},
 /* preview: run the drop on a copy */
 preview(k,i){const key=k+':'+i;if(this.pvKey===key)return this.pv;this.pvKey=key;if(i<0){this.pv=null;return null}
  const st=cloneSt(this.st),ev=place(this.lv,st,i,this.tray[k]),cells=new Set(),pairs=[];let got=st.all-this.st.all;
  for(const e of ev){if(e.k==='mv'){cells.add(e.a);cells.add(e.b);if(pairs.length<7&&!pairs.some(p=>p.a===e.a&&p.b===e.b))pairs.push(e)}}
  const bursts=ev.filter(e=>e.k==='burst');return this.pv={cells,pairs,got,bursts,i}},
 update(dt){setGeo(this.big);this.tm+=dt;const st=this.st;
  for(let j=0;j<3;j++)if(this.trayAp[j]<1)this.trayAp[j]=Math.min(1,this.trayAp[j]+dt/.38);
  if(this.back){this.back.t+=dt/.18;if(this.back.t>=1)this.back=null}
  for(let i=0;i<N;i++){const a=-this.sq[i]*260-this.sv[i]*13;this.sv[i]+=a*dt;this.sq[i]+=this.sv[i]*dt;if(Math.abs(this.sq[i])<1e-4&&Math.abs(this.sv[i])<1e-3){this.sq[i]=0;this.sv[i]=0}this.sq[i]=clamp(this.sq[i],-.35,.35);
   if(this.dlkA[i]>0&&this.dlkA[i]<1)this.dlkA[i]=Math.min(1,this.dlkA[i]+dt/.6)}
  if(this.shake>0)this.shake-=dt;if(this.bump>0)this.bump=Math.max(0,this.bump-dt*4);
  /* events, then hops in flight */
  let guard=0;while(guard++<20){if(!this.cur&&this.ev.length)this.startEv(this.ev.shift());if(!this.cur)break;const c0=this.cur;this.stepEv(guard===1?dt:0);if(this.cur===c0)break}
  for(const f of this.fl){f.t+=dt;if(f.t>=f.dur){this.D[f.b].push(f.c);this.inTo[f.b]--;f.e.live--;f.done=1;this.sv[f.b]-=.9;S.land();
    if(f.e.live<=0&&f.e.go>=f.e.n){const c=CELLS[f.b];this.fx.puff(c.x,stackTop(f.b,this.D[f.b].length),'rgba(255,255,255,.8)',5,40,4)}}}
  if(this.fl.length)this.fl=this.fl.filter(f=>!f.done);
  if(this.cur&&this.cur.k==='mv'&&this.cur.go>=this.cur.n&&this.cur.live<=0)this.cur=null;
  const mx=this.meterX();
  for(const b of this.bf){b.t+=dt;if(b.t>=.62){b.done=1;this.shown=Math.min(st.got,this.shown+1);this.bump=1;S.count(b.k);if(b.k%2===0)this.fx.puff(this.meterX(),80,shade(PAL[b.c&15],.4),2,30,3)}}
  if(this.bf.length)this.bf=this.bf.filter(b=>!b.done);
  for(const s of this.smash){s.t+=dt;s.vy+=900*dt;s.x+=s.vx*dt;s.y+=s.vy*dt;s.a+=s.r*dt}if(this.smash.length)this.smash=this.smash.filter(s=>s.t<1.1);
  this.fx.update(dt);this.fxS.update(dt);
  if(this.drag&&this.drag.moved)this.preview(this.drag.k,this.hover);
  setSub(this.arc?'Clear the board':`${this.big?'Big · ':''}Level ${this.lvNow} · clear the board`);
  if(this.over)return;
  const idle=!this.busy()&&!this.bf.length;
  if(this.winT||(idle&&st.got>=this.lv.goal)){if(!this.winT){sfx.win();this.fxS.confetti();this.mode=null;this.drag=null;this.sel=-1}this.winT+=dt;if(this.winT>1.5)this.win();return}
  if(idle&&this.dead&&!this.loseT&&!this.mode){this.loseT=.001;this.mode=null;this.drag=null;this.sel=-1;sfx.lose();this.shake=.35}
  if(this.loseT){this.loseT+=dt;if(this.loseT>.9&&!this.over)this.lose()}},
 lose(){this.over=true;const b=[],lv=this.lv,got=this.st.got;
  if(this.uses.hammer>0)b.push({t:'Use the Hammer',p:1,ad:false,f:()=>{this.over=false;this.loseT=0;this.mode='hammer'}});
  if(this.uses.fresh>0&&this.tray.some(s=>s)&&CELLS.some((c,i)=>valid(lv,this.st,i,[1])||valid(lv,this.st,i,[lv.padC[i]||1])))b.push({t:'Get 3 new stacks',p:!b.length,ad:false,f:()=>{this.over=false;this.loseT=0;this.refresh()}});
  if(this.arc){if(!b.length){AP.arcade.end(false);return}b.push({t:'Give up this round',f:()=>AP.arcade.end(false)})}
  else b.push({t:'Try again',p:!b.length,f:()=>this.setup()},{t:'Menu',f:()=>location.hash=''});
  const NAMES=[null,'red','blue','green','yellow','purple','orange','cyan','pink'];
  const pads=CELLS.filter((c,i)=>lv.kind[i]===2&&!this.st.B[i].length&&!this.st.lk[i]).map(c=>NAMES[lv.padC[c.i]]);
  const tail=` ${lv.goal-got} board tile${lv.goal-got===1?'':'s'} left.`;
  modal({title:pads.length?'No room':'Board full',text:pads.length?`Only the ${[...new Set(pads)].join(' and ')} pad${pads.length>1?'s are':' is'} free, and no offered stack has that colour on top.${tail}`:`Every cell is taken and nothing can hop.${tail} Keep each colour in one corner so runs reach 10.`,btns:b})},
 win(){this.over=true;const st=Math.max(1,3-this.used);
  if(this.arc){AP.arcade.end(true,60+st*40);return}
  const M=store.get(starK(),{});M[this.level]=Math.max(st,M[this.level]||0);store.set(starK(),M);
  const free=CELLS.filter((c,i)=>this.lv.kind[i]!==1&&!this.st.B[i].length).length;
  this.level++;store.set(lvK(),this.level);
  modal({title:'Board cleared!',stars:st,text:`All ${this.lv.goal} board tiles cleared with ${free} cells still free${this.used?`, ${this.used} booster${this.used>1?'s':''} used`:', no boosters'}.`,btns:[{t:'Next level',p:1,f:()=>{this.seed=seedFor(this.level);this.setup()}},{t:'Menu',f:()=>location.hash=''}]})},

 /* ---------- drawing ---------- */
 draw(g){setGeo(this.big);const t=this.tm,lv=this.lv,st=this.st;blit(g,bg(),0,0);
  g.save();if(this.shake>0)g.translate(Math.sin(t*70)*this.shake*10,0);
  /* goal meter */
  const gl=lv.goal,f=clamp(this.shown/gl,0,1),mb=1+this.bump*.06;
  g.fillStyle='rgba(10,8,30,.4)';rr(g,40,70,322,24,12);g.fill();g.fillStyle='#2a2046';rr(g,40,66,322,24,12);g.fill();
  if(f>0){const gr=g.createLinearGradient(0,66,0,90);gr.addColorStop(0,'#ffe07a');gr.addColorStop(1,'#f5a524');g.fillStyle=gr;rr(g,92-2,68,Math.max(14,232*f+4),20,10);g.fill();g.fillStyle='rgba(255,255,255,.45)';rr(g,96,70,Math.max(4,232*f-6),5,2.5);g.fill()}
  for(let i=0;i<N;i++)if(lv.kind[i]===3){const x=92+232*clamp(lv.need[i]/gl,0,1);g.fillStyle=this.dlk[i]?'#ffc312':'rgba(255,255,255,.3)';g.fillRect(x-1,66,2,24)}
  g.save();g.translate(64,78);g.scale(mb,mb);hexPath(g,0,3,17,.8);g.fillStyle='#b06f20';g.fill();hexPath(g,0,0,17,.8);g.fillStyle='#6b4a8a';g.fill();hexPath(g,0,0,15.5,.8);g.strokeStyle='#ffd54a';g.lineWidth=2.4;g.stroke();label(g,String(Math.max(0,gl-this.shown)),0,0,15,'#fff','#2a2046',3.5);g.restore();
  label(g,`${Math.max(0,gl-this.shown)} board tile${gl-this.shown===1?'':'s'} left`,208,78.5,14,'#fff','#2a2046',3.5);
  /* the board: back to front */
  const pv=this.drag&&this.drag.moved&&this.hover>=0?this.preview(this.drag.k,this.hover):null,ds=this.drag&&this.drag.moved?this.tray[this.drag.k]:this.sel>=0?this.tray[this.sel]:null;
  for(let i=0;i<N;i++){const c=CELLS[i],k=lv.kind[i];
   if(k===2&&!this.D[i].length){const col=PAL[lv.padC[i]],pu=.75+.25*Math.sin(t*3+i);hexPath(g,c.x,c.y+2,TR*.98,K);g.strokeStyle=col;g.lineWidth=4;g.globalAlpha=pu;g.stroke();g.globalAlpha=1;hexPath(g,c.x,c.y+2,TR*.78,K);g.fillStyle=shade(col,-.35);g.globalAlpha=.55;g.fill();g.globalAlpha=1;glyph(g,lv.padC[i],c.x,c.y+2,TR*.38,.9)}
   else if(k===2){hexPath(g,c.x,c.y+2,TR*1.02,K);g.strokeStyle=PAL[lv.padC[i]];g.lineWidth=3;g.stroke()}
   if(k===3&&(this.dlk[i]||this.dlkA[i]>0&&this.dlkA[i]<1)){const u=this.dlk[i]?0:this.dlkA[i];if(this.dlk[i]){hexPath(g,c.x,c.y+2,TR*.86,K);g.fillStyle='rgba(30,20,50,.55)';g.fill()}
    padlock(g,c.x,c.y-4-u*u*40,Math.max(0,lv.need[i]-this.shown),1-u,1+u*.3)}
   /* drag highlights: open cells glow, the hovered one shines, cells that would react pulse */
   if(ds&&this.D[i].length===0&&valid(lv,st,i,ds)&&!this.busy()){hexPath(g,c.x,c.y+2,TR*.9,K);g.strokeStyle=i===this.hover?'#fff':'rgba(255,255,255,.28)';g.lineWidth=i===this.hover?3.5:2;g.stroke()}
   if(pv&&pv.cells.has(i)&&i!==this.hover&&this.D[i].length){hexPath(g,c.x,c.y+2,TR*1.06,K);g.strokeStyle=`rgba(255,240,150,${.55+.45*Math.sin(t*9)})`;g.lineWidth=4;g.stroke()}
   if(k===1)blit(g,spr().rock,c.x,c.y+2);
   let s=this.D[i];
   if(this.cur&&this.cur.k==='sw'&&(i===this.cur.a||i===this.cur.b))continue;
   if(s.length){const sel=this.mode&&(this.swapA===i);drawStack(g,c.x,c.y+(sel?-8:0),s,1,this.sq[i]);
    if(this.dfz[i])iceArt(g,c.x,c.y,s.length,t);
    if(this.mode==='hammer'||this.mode==='swap'&&(this.swapA<0||sel)){const ty=stackTop(i,s.length,this.sq[i])-(sel?8:0);hexPath(g,c.x,ty,TR+3,K);g.strokeStyle=sel?'#fff':`rgba(255,120,140,${.5+.4*Math.sin(t*8)})`;g.lineWidth=3;g.stroke()}}
   if(this.mode==='swap'&&this.swapA>=0&&this.swapA!==i&&!this.D[i].length&&k!==1&&!st.lk[i]){hexPath(g,c.x,c.y+2,TR*.9,K);g.strokeStyle=`rgba(255,255,255,${.35+.3*Math.sin(t*8)})`;g.lineWidth=2.5;g.stroke()}
   if(pv&&i===this.hover){g.globalAlpha=.42;drawStack(g,c.x,c.y,ds,1,0,{mark:false});g.globalAlpha=1}}
  /* a swap in progress slides both stacks along an arc */
  if(this.cur&&this.cur.k==='sw'){const e=this.cur,u=smooth(clamp(e.t/e.dur,0,1)),A=CELLS[e.a],B=CELLS[e.b];
   for(const[s,P,Q]of[[this.D[e.a],A,B],[this.D[e.b],B,A]])if(s.length)drawStack(g,lerp(P.x,Q.x,u),lerp(P.y,Q.y,u)-Math.sin(u*Math.PI)*30,s,1,0)}
  /* preview arrows and the burst promise */
  if(pv){for(const e of pv.pairs){const A=CELLS[e.a],B=CELLS[e.b];const ha=e.a===this.hover?ds.length:this.D[e.a].length,hb=e.b===this.hover?ds.length:this.D[e.b].length;
    const x0=A.x,y0=stackTop(e.a,ha)-4,x1=B.x,y1=stackTop(e.b,hb)-4,dx=x1-x0,dy=y1-y0,L=Math.hypot(dx,dy)||1,mx=(x0+x1)/2-dy/L*18,my=(y0+y1)/2+dx/L*6-34,col=PAL[e.c];
    const k=.5+.5*Math.sin(t*8),pth=()=>{g.beginPath();g.moveTo(x0,y0);g.quadraticCurveTo(mx,my,x1,y1)};
    g.lineCap='round';pth();g.strokeStyle='#2b1d3a';g.lineWidth=8;g.stroke();pth();g.strokeStyle=col;g.lineWidth=4.5;g.stroke();
    g.setLineDash([3,9]);g.lineDashOffset=-t*40;pth();g.strokeStyle='rgba(255,255,255,.85)';g.lineWidth=2.4;g.stroke();g.setLineDash([]);
    const an=Math.atan2(y1-my,x1-mx);g.save();g.translate(x1,y1);g.rotate(an);g.fillStyle='#2b1d3a';g.beginPath();g.moveTo(6,0);g.lineTo(-11,-9);g.lineTo(-11,9);g.closePath();g.fill();g.fillStyle=col;g.beginPath();g.moveTo(2.5,0);g.lineTo(-8,-5.5);g.lineTo(-8,5.5);g.closePath();g.fill();g.restore();
    const qx=.25*x0+.5*mx+.25*x1,qy=.25*y0+.5*my+.25*y1;g.fillStyle='#2b1d3a';dot(g,qx,qy,11+k);g.fillStyle=col;dot(g,qx,qy,9+k);label(g,String(e.n),qx,qy+.5,12,'#fff','#2b1d3a',2.5)}
   if(pv.got){const b=pv.bursts[0],C=CELLS[b.a];const y=Math.max(130,stackTop(b.a,(b.a===this.hover?ds.length:this.D[b.a].length)+4)-30),p=1+.06*Math.sin(t*8);
    g.save();g.translate(C.x,y);g.scale(p,p);g.fillStyle='rgba(30,20,50,.85)';rr(g,-44,-14,88,28,14);g.fill();label(g,'Burst +'+pv.got,0,.5,16,'#ffd23f','',0);g.restore()}}
  /* tiles in the air */
  const S_=spr();
  for(const f of this.fl){const u=clamp(f.t/f.dur,0,1),e=smooth(u),B=CELLS[f.b],x1=B.x,y1=stackTop(f.b,f.di),h=24+Math.abs(x1-f.x0)*.18;
   const x=lerp(f.x0,x1,e),y=lerp(f.y0,y1,e)-h*4*e*(1-e),fl=Math.cos(u*Math.PI);g.save();g.translate(x,y);g.scale(1,Math.max(.22,Math.abs(fl)));if(fl<0)g.globalAlpha=.95;blit(g,S_[f.c],0,0);g.restore()}
  for(const b of this.bf){const u=b.t;let x,y,sc;
   if(u<.14){const k=u/.14;x=b.x0;y=b.y0-28*smooth(k);sc=1+.2*k}else{const k=smooth((u-.14)/.48),mx=this.meterX(),cx=lerp(b.x0,mx,.5)+b.wob*60,cy=Math.min(b.y0,140)-90;x=(1-k)*(1-k)*b.x0+2*(1-k)*k*cx+k*k*mx;y=(1-k)*(1-k)*(b.y0-28)+2*(1-k)*k*cy+k*k*78;sc=1.2-.75*k}
   g.save();g.translate(x,y);g.rotate(u*6*b.wob);blit(g,S_[b.c],0,0,sc);g.restore();if(u>.14){g.fillStyle='#ffe07a';g.globalAlpha=.5;dot(g,x-3,y+6,2.5);g.globalAlpha=1}}
  for(const s of this.smash){g.save();g.translate(s.x,s.y);g.rotate(s.a);g.globalAlpha=clamp((1.1-s.t)*3,0,1);blit(g,S_[s.c],0,0,.8);g.restore()}g.globalAlpha=1;
  /* tray */
  for(let k=0;k<3;k++){const s=this.tray[k];if(!s)continue;if(this.drag&&this.drag.k===k&&this.drag.moved)continue;
   const a=this.trayAp[k];if(a<=0)continue;const e=a>=1?1:1+2.2*Math.pow(a-1,3)+1.2*Math.pow(a-1,2);let x=TRAY_X[k]+(1-e)*160,y=TRAY_Y;
   if(this.back&&this.back.k===k){const u=smooth(this.back.t);x=lerp(this.back.x,x,u);y=lerp(this.back.y,y,u)}
   const sel=this.sel===k||this.drag&&this.drag.k===k,fit=fits(lv,st,s);
   g.globalAlpha=Math.min(1,a*2)*(fit?1:.55);drawStack(g,x,y-(sel?10+Math.sin(t*6)*2:0),s,1,0);g.globalAlpha=1;
   if(!fit&&!this.over){g.fillStyle='rgba(30,20,50,.8)';rr(g,x-34,y+20,68,18,9);g.fill();label(g,'no room',x,y+29.5,12,'#ffb3bd','',0)}
   if(sel&&!this.drag){g.fillStyle='rgba(255,255,255,.9)';g.beginPath();g.moveTo(x,y-s.length*TH-34);g.lineTo(x-7,y-s.length*TH-44);g.lineTo(x+7,y-s.length*TH-44);g.closePath();g.fill()}}
  /* the dragged stack rides above the finger, its shadow falls on the target cell */
  if(this.drag&&this.drag.moved){const d=this.drag,s=this.tray[d.k];let x=d.x,y=d.y-LIFT;if(this.hover>=0){const c=CELLS[this.hover];x=c.x;y=Math.min(y,c.y-30)}
   if(this.hover>=0){const c=CELLS[this.hover];g.fillStyle='rgba(20,10,40,.3)';ell(g,c.x,c.y+3,TR*.8,TR*K*.6)}
   g.fillStyle='rgba(20,10,40,.22)';ell(g,x,y+16,TR*.7,TR*K*.45);drawStack(g,x,y-6,s,1.04,0)}
  this.fx.draw(g);
  /* first-level hand: drag the first stack to the middle */
  if(!this.arc&&this.level===1&&this.placed===0&&!this.drag&&t>1.2&&!this.over&&this.tray[0]){if(this.hint==null){const s0=this.tray[0];let h=-1;for(let i=0;i<N;i++)if(valid(lv,st,i,s0)){if(h<0)h=i;if(NB[i].some(n=>st.B[n].length&&top(st.B[n])===top(s0))){h=i;break}}this.hint=h}
   const u=(t*.6)%1,e=smooth(clamp((u-.15)/.6,0,1)),x=lerp(TRAY_X[0],CELLS[Math.max(0,this.hint)].x,e),y=lerp(TRAY_Y-10,CELLS[Math.max(0,this.hint)].y,e);
   g.globalAlpha=clamp(Math.min(u*6,(1-u)*6),0,1);hand(g,x,y,e>0&&e<1?1:0);g.globalAlpha=1}
  /* banners: booster mode, dead end, first-time tip */
  this.chips=[];
  const banner=(lines,cs,edge)=>{const h=lines.length*18+(cs.length?44:12);g.fillStyle='rgba(22,16,48,.92)';rr(g,10,100,LW-20,h,16);g.fill();g.strokeStyle=edge;g.lineWidth=2;rr(g,10,100,LW-20,h,16);g.stroke();
   lines.forEach((ln,k)=>label(g,ln,LW/2,116+k*18,14.5,k?'#ffe6a8':'#fff','',0));
   let tw=-10;for(const c of cs)tw+=c.w+10;let x=LW/2-tw/2;const cy=100+lines.length*18+26;
   for(const c of cs){c.x=x+c.w/2;c.y=cy;x+=c.w+10;g.save();g.translate(c.x,c.y);g.fillStyle='rgba(0,0,0,.35)';rr(g,-c.w/2,-14,c.w,34,12);g.fill();g.fillStyle=c.p?'#ff4f6d':'#efe7d3';rr(g,-c.w/2,-17,c.w,34,12);g.fill();label(g,c.t,0,.5,15,c.p?'#fff':'#2b1d3a','',0);g.restore()}
   this.chips=cs};
  if(this.mode&&!this.over&&!this.winT)banner([this.mode==='hammer'?'Hammer: tap a stack to smash it':this.swapA<0?'Swap: tap the stack to move':'Now tap a cell or another stack'],[{t:'Cancel',w:96,fn:()=>{this.mode=null;this.swapA=-1}}],'#ffd23f');
  else if(this.loseT&&!this.winT){banner(['No offered stack fits any free cell'],[],'#ff6b81');
   for(let k=0;k<3;k++)if(this.tray[k]){g.strokeStyle=`rgba(255,107,129,${.6+.4*Math.sin(t*10)})`;g.lineWidth=3;hexPath(g,TRAY_X[k],TRAY_Y+5,TR*1.12,K);g.stroke()}}
  else if(this.tip&&!this.winT){const a=clamp(Math.min((t-.9)*3,(12-t)*1.5),0,1);if(a>0){g.globalAlpha=a;banner(this.tip,[],'rgba(255,255,255,.25)');this.chips=[];g.globalAlpha=1}}
  g.restore();
  this.fxS.draw(g);
  if(t<1.4){const a=clamp((1.4-t)*2.5,0,1),s=1+Math.max(0,.25-t)*2.4;g.globalAlpha=a;g.save();g.translate(LW/2,250);g.scale(s,s);label(g,this.arc?'Clear the board!':'Level '+this.level,0,0,this.arc?34:46,'#fff','#2b1d3a',9);g.restore();g.globalAlpha=1}
  if(this.winT>0){const u=clamp(this.winT/.35,0,1),s=.5+smooth(u)*.5+Math.max(0,.2-Math.abs(this.winT-.35))*.8;g.globalAlpha=u;g.save();g.translate(LW/2,250);g.scale(s,s);label(g,'Cleared!',0,0,48,'#ffd23f','#2b1d3a',9);g.restore();g.globalAlpha=1}},

 /* animated card (320x180): a stack drops in, two red runs hop onto a third tile by tile, ten red burst into the jar */
 art(g,t){const was=BIGG;setGeo(false);try{this.art0(g,t)}finally{setGeo(was)}},
 art0(g,t){const sc=.74,r=R*sc,cx=150,cy=116,th=TH*sc,S_=spr();
  const at=(q,rr2)=>({x:cx+1.5*r*q,y:cy+Math.sqrt(3)*r*K*(rr2+q/2)});
  honeyBg(g,320,180);const q=g.createRadialGradient(150,110,0,150,110,150);q.addColorStop(0,'rgba(255,210,120,.16)');q.addColorStop(1,'rgba(255,210,120,0)');g.fillStyle=q;g.fillRect(0,0,320,180);
  const cells=[[0,-1],[1,-1],[-1,0],[0,0],[1,0],[-1,1],[0,1]].map(([a,b])=>Object.assign(at(a,b),{q:a,r:b})).sort((a,b)=>a.y-b.y||a.x-b.x);
  boardArt(g,cells,r,K,10,.74);
  const T=5,u=t%T,M=at(0,0),A=at(1,-1),Bn=at(0,-1),gap=.15,dur=.26,s1=.85,s2=s1+3*gap+dur+.1,sb=s2+3*gap+dur+.2;
  const cnt=(s0,n)=>[clamp(Math.floor((u-s0)/gap)+1,0,n),clamp(Math.floor((u-s0-dur)/gap)+1,0,n)];
  const[l1,d1]=cnt(s1,3),[l2,d2]=cnt(s2,3),lb=clamp(Math.floor((u-sb)/.06)+1,0,10),arr=clamp(Math.floor((u-sb-.5)/.06)+1,0,10);
  const red=n=>new Array(Math.max(0,n)).fill(1),gd=a=>a.map(v=>v|16),rs=(b,n)=>{const o=[];for(let k=0;k<Math.max(0,n);k++)o.push(k<b?17:1);return o};
  const st=new Map([['0,-1',gd([3,3]).concat(red(3-l2))],['1,-1',gd([2,2]).concat(rs(4,4+d1+d2-lb))],['0,0',u<.7?[]:red(3-l1)],['-1,0',gd([4,4,3])],['1,0',gd([2,3,3])],['-1,1',gd([4,2,2])],['0,1',gd([3,4])]]);
  for(const c of cells){const s=st.get(c.q+','+c.r);if(s&&s.length)drawStack(g,c.x,c.y,s,sc,0)}
  if(u<.7){const e=smooth(clamp(u/.62,0,1)),x=lerp(292,M.x,e),y=lerp(196,M.y,e)-Math.sin(e*Math.PI)*26-(1-e)*16;drawStack(g,x,y,red(3),sc,0);if(u<.62)hand(g,x+8,y+6,1)}
  const hop=(F,T2,fromN,toN,k,s0)=>{const p=(u-s0-k*gap)/dur;if(p<=0||p>=1)return;const e=smooth(p),x0=F.x,y0=F.y-(fromN-k-1)*th,x1=T2.x,y1=T2.y-(toN+k)*th,x=lerp(x0,x1,e),y=lerp(y0,y1,e)-22*4*e*(1-e);
   g.save();g.translate(x,y);g.scale(1,Math.max(.25,Math.abs(Math.cos(p*Math.PI))));blit(g,S_[1],0,0,sc);g.restore()};
  for(let k=0;k<3;k++){hop(M,A,3,6,k,s1);hop(Bn,A,5,9,k,s2)}
  for(let k=0;k<10;k++){const p=(u-sb-k*.06)/.5;if(p<=0||p>=1)continue;const e=smooth(p),x0=A.x,y0=A.y-(11-k)*th,mx=x0+30,my=y0-70,x1=268,y1=20;
   blit(g,S_[k<4?17:1],(1-e)*(1-e)*x0+2*(1-e)*e*mx+e*e*x1,(1-e)*(1-e)*y0+2*(1-e)*e*my+e*e*y1,sc*(1-.45*e))}
  const bu=u-sb;if(bu>0&&bu<.55)for(let i=0;i<8;i++){const an=i*.785+.3,d=10+bu*100;star(g,A.x+Math.cos(an)*d,A.y-34+Math.sin(an)*d*.7,6*Math.sin(bu/.55*Math.PI),t*4+i,i%2?'#fff':'#ffb3bd')}
  if(bu>0&&bu<1)label(g,'+10',A.x+30,A.y-60-bu*20,20*(bu<.15?.6+bu/.15*.4:1),'#fff','#2b1d3a',5);
  /* goal meter */
  const got=10+Math.min(arr,4),f=got/30;g.fillStyle='rgba(10,8,30,.4)';rr(g,214,12,96,20,10);g.fill();g.fillStyle='#2a2046';rr(g,214,9,96,20,10);g.fill();
  g.fillStyle='#ffc531';rr(g,216,11,Math.max(12,92*f),16,8);g.fill();g.fillStyle='rgba(255,255,255,.45)';rr(g,219,12.5,Math.max(4,92*f-8),4,2);g.fill();
  label(g,`${30-got} left`,262,19.5,12,'#fff','#2a2046',3);
  const k2=u>sb&&u<sb+1.2?1+.15*Math.sin((u-sb)*20):1;g.save();g.translate(64,22);g.scale(k2,k2);label(g,'10 burst!',0,0,17,'#ffd23f','#2b1d3a',5);g.restore()}
};
AP.register('hex',Game,{title:'Hex Appeal',blurb:'The honeycomb starts full of hex stacks. Drop your stacks beside them: matching tops hop across tile by tile, and ten of one colour burst. Clear every ringed board tile before you run out of room. Later: rocks, padlocks, colour pads and frozen stacks.',big:true});
})();
