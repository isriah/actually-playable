'use strict';
/* Stick the Landing: a tiny planet spins overhead. Tap to launch a flag straight up from the pad;
   it plants in the rim and turns with the planet. Plant every flag without hitting one already
   planted or a crystal. Steel plates and orbiting moonlets knock a flag away (it costs a spare). */
(()=>{
const AP=window.AP;
const{LW,LH,TAU,clamp,lerp,store,rr,dot,ell,label,sprite,blit,sfx,FX,modal,hud,setPill}=AP;
const INK='#2b1d3a';
const CX=200,PAD=628,STEP=1/240,NT=36/*steps of flight: 0.15 s, the same on every level*/,TT=NT*STEP;
/* collision, in px of rim arc between two stakes: the drawn stake collar is 14 px wide, a hit needs < 11 (a little forgiveness) */
let CY=272;/* planet centre: 272 on Small boards, lower on Big (set in setup) */
const HIT=11,GEMW=10,FL=46,MOONR=11,BELTD=66,COOL=.12;
const sm=x=>x*x*(3-2*x);
const norm=a=>((a%TAU)+TAU)%TAU;
const adist=(a,b)=>{const d=norm(a-b);return d>Math.PI?TAU-d:d};
const mulb=a=>()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};

/* ---- levels (baked) ----
   N flags to plant, S spare flags, R planet radius, p spin pattern, sp crystals, gm bonus stars, ar steel plates (half-width aw rad),
   bl moonlet ring {n moons, w rad/s, always counter-rotating}. sep: minimum crystal spacing (in collision widths). s: layout salt chosen offline. */
const st=(w)=>({k:'steady',w});
const rv=(w,P)=>({k:'rev',w,P,q:2.2,b:.3});
const wv=(w,a,P)=>({k:'wave',w,a,P});
const sg=(w,G,H,alt)=>({k:'stop',w,G,H,r:.3,alt,back:.55});
const sh=(w,seq)=>({k:'shift',w,seq});
const ROWS=[
/*1*/ {N:6,p:st(1.6)},
/*2*/ {N:7,p:st(2.18),sp:1},
/*3*/ {N:7,p:st(2.11),sp:2},
/*4*/ {N:6,p:rv(2.02,3.4),sp:2},
/*5*/ {N:9,R:98,boss:1,p:wv(2.4,.8,3.2),sp:2},
/*6*/ {N:8,p:rv(2.69,3),sp:2,gm:2},
/*7*/ {N:7,S:2,p:st(3.7),sp:2,gm:1,ar:2,aw:.26},
/*8*/ {N:8,S:1,p:sg(4.16,1.3,.5,1),sp:3,gm:1,ar:1},
/*9*/ {N:10,S:1,p:wv(2.64,.9,2.8),sp:3,gm:2,ar:1},
/*10*/{N:11,R:98,boss:1,p:rv(2.69,2.6),sp:3,gm:2},
/*11*/{N:9,S:2,p:rv(3.9,2.6),sp:3,gm:1,bl:{n:3,w:1.8}},
/*12*/{N:9,S:1,p:sh(2.3,[1,-1.2,.75,-1.3]),sp:3,gm:1},
/*13*/{N:10,S:2,p:wv(3.22,1.0,2.8),sp:3,gm:2,ar:1,bl:{n:3,w:1.6}},
/*14*/{N:10,S:1,p:sg(4.68,1.1,.6,1),sp:4,gm:2,ar:1},
/*15*/{N:11,R:98,boss:1,p:sh(2.6,[1.5,-1.4,1.3,-1.2,1.15,1.05,-.95,.9,-.85,.8,-.75]),sp:4,gm:2},
/*16*/{N:10,S:2,p:rv(3.81,2.4),sp:3,gm:2,ar:1,bl:{n:4,w:1.6}},
/*17*/{N:10,S:2,p:wv(3.19,1.15,2.6),sp:4,gm:2,ar:2},
/*18*/{N:10,S:2,p:rv(3.72,2.3),sp:4,gm:2,ar:1,bl:{n:3,w:1.8}},
/*19*/{N:11,S:2,p:sg(4.08,1,.8,1),sp:4,gm:2,ar:1,bl:{n:3,w:1.7}},
/*20*/{N:13,S:1,R:98,boss:1,p:wv(4.2,1.2,2.4),sp:4,gm:3,bl:{n:4,w:1.6}},
/*21*/{N:11,S:2,p:rv(2.9,2.3),sp:4,gm:2,ar:2},
/*22*/{N:11,S:2,p:sg(2.88,1,.5,1),sp:4,gm:2,ar:1,bl:{n:4,w:1.7}},
/*23*/{N:12,S:1,p:wv(3.7,1.2,2.4),sp:4,gm:3,ar:2},
/*24*/{N:9,S:2,p:sh(2.3,[1.5,-1.4,1.3,-1.2,1.15,1.05,-.95,.85,-.75]),sp:4,gm:2,ar:1,bl:{n:3,w:1.8}},
/*25*/{N:14,S:1,R:98,boss:1,p:sg(3.52,1,.5,1),sp:5,gm:3,bl:{n:4,w:1.7}},
/*26*/{N:12,S:2,p:rv(2.72,2.2),sp:4,gm:2,ar:2,bl:{n:3,w:1.8}},
/*27*/{N:11,S:1,p:wv(2.88,1.3,2.3),sp:5,gm:3,ar:1},
/*28*/{N:11,S:2,p:rv(2.4,2.2),sp:4,gm:2,ar:2,bl:{n:3,w:1.8}},
/*29*/{N:12,S:2,p:sg(4.59,.95,.5,1),sp:5,gm:2,ar:1,bl:{n:4,w:1.8}},
/*30*/{N:15,S:1,R:98,boss:1,p:rv(3.26,2.3),sp:5,gm:3,ar:1,bl:{n:3,w:1.7}}];
const SALT=[0,0,0,0,51,34,0,34,17,34,68,17,68,68,34,0,51,34,68,85,85,17,68,51,85,85,34,68,68,68,0];
/* Big boards: the same 30 rows on a giant planet (R 136, bosses 146) with about twice the flags, more crystals,
   stars, plates and moonlets. BIGF scales each row's spin speed and BSALT picks the layout; both were tuned offline
   so a level number is about as hard on Big as on Small (see bigRow). */
const BIGF=[1,0.735,0.348,0.252,1.105,0.735,1.121,0.38,0.67,0.348,0.67,0.348,0.477,0.735,0.517,0.3,0.348,0.236,0.23,0.236,0.863,0.236,0.735,0.412,0.284,0.992,0.252,0.252,0.364,0.3,0.252];
const BSALT=[0,0,0,0,17,17,17,34,34,34,0,0,0,17,34,17,34,17,0,0,17,34,34,0,0,17,17,17,0,0,0];
const BN=[2.1,2.1,2.1,1.7,1.9,1.7,1.7,1.7,1.7,2.1,1.7,1.7,1.9,1.7,1.7,1.9,2.1,1.9,1.7,1.9,1.7,1.9,2.1,1.7,1.9,1.7,1.7,1.7,1.55,1.9,1.55];/* flags: Small count times this */
const BH=[1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,0,1,1,1,1,1,1,1];/* 1: full extra hazards, 0: lighter (busy late rows) */
function bigRow(r,li){const h=BH[li];return{N:Math.round(r.N*BN[li]),S:(r.S||0)*2,boss:r.boss,p:Object.assign({},r.p,{w:+(r.p.w*BIGF[li]).toFixed(3)}),
 sp:Math.round((r.sp|0)*(h?1.6:1.25)),gm:(r.gm|0)*2,ar:r.ar?r.ar+h:0,aw:r.aw,bl:r.bl?{n:r.bl.n+h,w:r.bl.w}:null,sep:r.sep}}
/* first appearance of each element: a tip drawn on the canvas */
const TIPS={
 1:['Tap anywhere to launch a flag','Don’t hit a flag that’s already planted!'],
 2:['Red crystals are as bad as flags','Launch when the gap is under the planet'],
 3:['Faster spin: launch a little early','The ghost flag shows where you’ll land'],
 4:['This planet swings back and forth','Throw while it turns slowly near the swing'],
 5:['Boss planet! It surges, then slows','Wait for the slow part. It takes more flags'],
 6:['Gold stars are a bonus: plant on one','They sit right next to crystals. Careful!'],
 7:['Steel plates bounce a flag away','A bounce costs one spare flag (left of the pad)'],
 8:['Stop and go: it rests, then spins','The lights blink just before it moves again'],
 11:['Moonlets orbit the other way','A moonlet in the way knocks your flag off'],
 12:['It changes speed each time a flag lands','The arrow on top shows the next spin']};
const NAMES=['Pebblon','Mossy Minor','Tumblo','Glimmerick','Dottle','Snoozar','Wobbleton','Crumbet','Puddlefax','Zinnia IX','Kettlebump','Fuzzlow','Quibble','Marmalune','Toffet','Brindle','Nubbin','Sprocket'];
const BOSSN=['Grumblerock','Magmaw','Cragmire','Old Cinder','Blazegut','Obsidia'];
const PAL=[
 {b:'#7ee0a8',l:'#5cc78c',d:'#3d9c69',x:'#d2f9e2'},
 {b:'#ffb98f',l:'#ff9d70',d:'#d6744d',x:'#ffe3cf'},
 {b:'#b9a2f5',l:'#9d85ea',d:'#7560c6',x:'#e6dcfd'},
 {b:'#f7d67e',l:'#eec056',d:'#c99634',x:'#fff2c8'},
 {b:'#9fe3f7',l:'#7ccbe9',d:'#4ea4c9',x:'#e4f9ff'},
 {b:'#ff9cb0',l:'#f8809a',d:'#d15674',x:'#ffdbe4'}];
const BOSSPAL={b:'#6f6b92',l:'#5b5880',d:'#43405f',x:'#a19ec4'};
const FCOL=['#ff4757','#2e86ff','#ffc312','#2ed573','#a55eea','#ff7f50','#1ec8d6','#ff6fb5'];

/* capacity: the most flags that could still fit, spaced at the collision width (used for the instant "no room" loss) */
function capacity(items,R){const dA=HIT/R,iv=[];
 for(const it of items){if(it.gone)continue;if(it.k==='flag'||it.k==='spike')iv.push([it.a-dA,it.a+dA]);else if(it.k==='armour')iv.push([it.a-it.hw,it.a+it.hw])}
 if(!iv.length)return Math.floor(TAU/dA);
 /* unroll on the circle from the first interval's start */
 const base=iv[0][0],s=iv.map(([a,b])=>{const x=norm(a-base);return[x,x+(b-a)]}).sort((p,q)=>p[0]-q[0]);
 let n=0,end=s[0][1];
 for(let i=1;i<=s.length;i++){const st=i<s.length?s[i][0]:TAU,len=st-end;if(len>1e-9)n+=Math.floor(len/dA-1e-9)+1;if(i<s.length)end=Math.max(end,s[i][1])}
 return n}

function levelDef(L,big){
 const li=L<=30?L:21+((L-31)%10),row=big?bigRow(ROWS[li-1],li):ROWS[li-1];
 const R=big?(row.boss?146:136):(row.R||80),dA=HIT/R,N=row.N,S=row.S||0;
 const nameR=mulb(L*31+7);
 const D={L,li,R,N,S,big:!!big,cy:big?306:272,boss:!!row.boss,pat:Object.assign({},row.p),belt:null,guide:L<=3,pal:row.boss?BOSSPAL:PAL[(L-1)%PAL.length],
  name:row.boss?BOSSN[((L/5|0)-1)%BOSSN.length]:NAMES[Math.floor(nameR()*NAMES.length)],tip:TIPS[L]||null,items:[]};
 for(let salt=(big?BSALT:SALT)[li]|0;;salt++){
  const r=mulb(li*7919+salt*104729+3+(big?7777777:0)),items=[];let ok=true;
  const nS=row.sp|0,sep=Math.max((row.sep||3.4)*dA,.55);
  for(let i=0;i<nS&&ok;i++){let tries=0,a;do{a=r()*TAU;tries++}while(tries<300&&items.some(o=>adist(o.a,a)<sep));if(tries>=300)ok=false;items.push({k:'spike',a})}
  const aw=row.aw||.3;
  for(let i=0;i<(row.ar|0)&&ok;i++){let tries=0,a;do{a=r()*TAU;tries++}while(tries<300&&items.some(o=>o.k==='spike'?adist(o.a,a)<aw+dA*1.6:adist(o.a,a)<aw*2+.4));if(tries>=300)ok=false;items.push({k:'armour',a,hw:aw})}
  const spikes=items.filter(o=>o.k==='spike');
  for(let i=0;i<(row.gm|0)&&ok;i++){let a,tries=0,good;
   do{tries++;if(spikes.length){const s=spikes[(i+Math.floor(r()*spikes.length))%spikes.length];a=s.a+(r()<.5?-1:1)*(dA+GEMW*.55/R)}else a=r()*TAU;
    good=!items.some(o=>o.k==='armour'?adist(o.a,a)<o.hw+GEMW/R:o.k==='gem'?adist(o.a,a)<3*GEMW/R:o.k==='spike'?adist(o.a,a)<dA+GEMW*.3/R:false)}while(!good&&tries<60);
   if(!good)ok=false;items.push({k:'gem',a:norm(a)})}
  if(!ok||capacity(items,R)<N+3)continue;
  D.items=items;D.salt=salt;break}
 /* direction and start angle from the layout seed; level 1 always turns clockwise */
 const r2=mulb(li*131+17),dir=L===1?1:(r2()<.5?-1:1);D.pat.w*=dir;D.th0=r2()*TAU;
 if(row.bl){D.belt={n:row.bl.n,w:-dir*row.bl.w,b0:r2()*TAU,rad:R+(big?60:BELTD)}}
 return D}
/* fraction of the flight when the flag tip crosses the moonlet ring */
const beltStep=D=>Math.round(NT*(PAD-(D.cy+D.belt.rad))/(PAD-(D.cy+D.R)));

/* ---- spin ---- */
function omega(P,s){const t=s.t;switch(P.k){
 case'steady':return P.w;
 case'rev':return P.w*clamp(P.q*(Math.sin(TAU*t/P.P)+P.b),-1,1);
 case'wave':return P.w*(1+P.a*Math.sin(TAU*t/P.P));
 case'stop':{const C=P.G+P.H+2*P.r,c=Math.floor(t/C),p=t-c*C,d=P.alt&&(c&1)?-P.back:1;
  const f=p<P.r?sm(p/P.r):p<P.r+P.G?1:p<2*P.r+P.G?1-sm((p-P.r-P.G)/P.r):0;return P.w*d*f}
 case'shift':return s.wc}return 0}
function stepSpin(P,s,h){if(P.k==='shift'){const tg=P.w*P.seq[s.stuck%P.seq.length];s.wc+=(tg-s.wc)*(1-Math.exp(-h*5))}s.th+=omega(P,s)*h;s.t+=h}
/* stop-and-go: seconds until it moves again (or -1 while moving) */
function stopInfo(P,t){const C=P.G+P.H+2*P.r,c=Math.floor(t/C),p=t-c*C;return p>=2*P.r+P.G?{left:C-p,dir:P.alt&&((c+1)&1)?-1:1}:null}
function beltBlocked(D,t){const B=D.belt;if(!B)return -1;const ang=B.b0+B.w*t;for(let i=0;i<B.n;i++){if(adist(Math.PI/2,ang+i*TAU/B.n)*B.rad<MOONR+3)return i}return -1}
/* what a flag landing at local angle a would do */
function judge(D,items,a,ignoreArmour){let best=null;
 for(const it of items){if(it.gone||(it.k!=='flag'&&it.k!=='spike'))continue;const d=adist(a,it.a)*D.R;if(d<HIT&&(!best||d<best.d))best={k:'hit',it,d}}
 if(best)return best;
 if(!ignoreArmour)for(const it of items)if(it.k==='armour'&&adist(a,it.a)<it.hw)return{k:'armour',it};
 for(const it of items)if(it.k==='gem'&&!it.gone&&adist(a,it.a)*D.R<GEMW)return{k:'gem',it};
 return{k:'ok'}}
/* the spin from now on: th after k steps (k=0..n) */
function predict(P,s,n){const c={t:s.t,th:s.th,wc:s.wc,stuck:s.stuck},out=new Float64Array(n+1);out[0]=c.th;for(let i=1;i<=n;i++){stepSpin(P,c,STEP);out[i]=c.th}return out}

/* ---- sound: own little context for thunks and clanks; respects the shell's mute ---- */
let XA=null,NB=null;
function actx(){if(store.get('mute',false))return null;try{if(!XA){const C=window.AudioContext||window.webkitAudioContext;if(!C)return null;XA=new C();const n=XA.sampleRate>>1;NB=XA.createBuffer(1,n,XA.sampleRate);const d=NB.getChannelData(0);for(let i=0;i<n;i++)d[i]=Math.random()*2-1}if(XA.state==='suspended')XA.resume();return XA}catch(e){return null}}
function noise(d,f,type,v,q,delay,f2){const A=actx();if(!A)return;const t=A.currentTime+(delay||0),s=A.createBufferSource();s.buffer=NB;const fl=A.createBiquadFilter();fl.type=type;fl.frequency.setValueAtTime(f,t);if(f2)fl.frequency.exponentialRampToValueAtTime(f2,t+d);fl.Q.value=q||1;const gn=A.createGain();gn.gain.setValueAtTime(v,t);gn.gain.exponentialRampToValueAtTime(.0001,t+d);s.connect(fl).connect(gn).connect(A.destination);s.start(t);s.stop(t+d+.02)}
function osc(f,d,type,v,f2,delay){const A=actx();if(!A)return;const t=A.currentTime+(delay||0),o=A.createOscillator(),gn=A.createGain();o.type=type;o.frequency.setValueAtTime(f,t);if(f2)o.frequency.exponentialRampToValueAtTime(f2,t+d);gn.gain.setValueAtTime(v,t);gn.gain.exponentialRampToValueAtTime(.0001,t+d);o.connect(gn).connect(A.destination);o.start(t);o.stop(t+d+.03)}
const SND={
 thunk(k){noise(.1,520,'lowpass',.5,1.2);osc(160,.16,'sine',.3,48);osc(392*Math.pow(2,k/12),.14,'triangle',.06,0,.04)},
 launch(){noise(.13,700,'bandpass',.14,1.4,0,3200)},
 clank(){osc(980,.3,'square',.05,300);osc(1480,.22,'triangle',.06,620);noise(.3,2600,'highpass',.22)},
 clink(){osc(1760,.16,'triangle',.08,1500);osc(2640,.1,'sine',.04);noise(.05,4200,'highpass',.1)},
 bonk(){osc(300,.14,'sine',.14,150);noise(.07,600,'lowpass',.2)},
 gem(){[1047,1319,1568,2093].forEach((f,i)=>osc(f,.14,'triangle',.05,0,i*.05))},
 boom(){noise(.8,1100,'lowpass',.55,.8,0,110);osc(95,.7,'sine',.35,32);osc(62,.9,'triangle',.18,28)},
 tick(){osc(1250,.04,'square',.03)}};

/* ---- art ---- */
let BG=null,AST=null;const PSP={};
function drawFlag(g,c,T,stake,ph){g.lineJoin='round';g.lineCap='round';
 if(stake){g.beginPath();g.moveTo(-4.5,0);g.lineTo(0,11);g.lineTo(4.5,0);g.closePath();g.fillStyle='#9aa6c2';g.fill();g.lineWidth=2;g.strokeStyle=INK;g.stroke()}
 g.fillStyle=INK;rr(g,-2.7,-FL-3,5.4,FL+3,2.7);g.fill();g.fillStyle='#eef1f8';rr(g,-1.4,-FL-2,2.8,FL,1.4);g.fill();
 const w=Math.sin(T*9+(ph||0))*2.6;
 g.beginPath();g.moveTo(1.8,-FL-1);g.quadraticCurveTo(12,-FL-5+w,23,-FL+2+w);g.quadraticCurveTo(13,-FL+7-w*.6,1.8,-FL+12);g.closePath();g.fillStyle=c;g.fill();g.lineWidth=2.2;g.strokeStyle=INK;g.stroke();
 g.fillStyle='rgba(255,255,255,.4)';g.beginPath();g.moveTo(4,-FL+1);g.quadraticCurveTo(11,-FL-2+w,17,-FL+2+w);g.quadraticCurveTo(11,-FL+1,4,-FL+4);g.fill();
 g.fillStyle=INK;rr(g,-7,-6,14,6.5,2.5);g.fill();g.fillStyle='#c9d1e6';rr(g,-5.6,-4.8,11.2,3.6,1.6);g.fill();
 g.fillStyle='#ffd23f';dot(g,0,-FL-3.5,3.6);g.lineWidth=1.8;g.strokeStyle=INK;g.stroke()}
function drawSpike(g,T){g.lineJoin='round';
 g.fillStyle='rgba(255,60,90,.22)';dot(g,0,-10,17+Math.sin(T*5)*1.5);
 const sh=(x,h,tilt,c1,c2)=>{g.save();g.translate(x,2);g.rotate(tilt);g.beginPath();g.moveTo(-5,0);g.lineTo(-4,-h*.7);g.lineTo(0,-h);g.lineTo(4,-h*.7);g.lineTo(5,0);g.closePath();g.fillStyle=c1;g.fill();g.lineWidth=2.2;g.strokeStyle=INK;g.stroke();
  g.beginPath();g.moveTo(0,-h);g.lineTo(4,-h*.7);g.lineTo(5,0);g.lineTo(0,0);g.closePath();g.fillStyle=c2;g.fill();g.fillStyle='rgba(255,255,255,.75)';g.beginPath();g.moveTo(-2.6,-h*.66);g.lineTo(-1,-h*.86);g.lineTo(-1.4,-h*.3);g.closePath();g.fill();g.restore()};
 sh(-7,15,-.42,'#ff5c7c','#d92f55');sh(7,16,.4,'#ff5c7c','#d92f55');sh(0,25,0,'#ff6f8a','#e03a60')}
function star5(g,r,ri){g.beginPath();for(let i=0;i<10;i++){const a=-Math.PI/2+i*Math.PI/5,q=i%2?ri:r;g.lineTo(Math.cos(a)*q,Math.sin(a)*q)}g.closePath()}
function drawGem(g,T,ph){const b=Math.sin(T*4+ph)*1.5;g.save();g.translate(0,-8+b);g.rotate(Math.sin(T*2+ph)*.15);
 g.fillStyle='rgba(255,220,80,.28)';dot(g,0,0,13);star5(g,9.5,4.4);g.fillStyle='#ffd23f';g.fill();g.lineWidth=2.2;g.strokeStyle=INK;g.lineJoin='round';g.stroke();
 g.fillStyle='rgba(255,255,255,.7)';ell(g,-2.5,-2.5,2.2,1.4);g.restore();
 const s=(T*1.3+ph)%1;if(s<.3){g.fillStyle=`rgba(255,255,255,${1-s/.3})`;g.save();g.translate(7,-16);g.rotate(s*3);g.fillRect(-.8,-4,1.6,8);g.fillRect(-4,-.8,8,1.6);g.restore()}}
function drawArmour(g,R,a,hw){g.lineJoin='round';
 g.beginPath();g.arc(0,0,R+9,a-hw,a+hw);g.arc(0,0,R-7,a+hw,a-hw,true);g.closePath();g.fillStyle='#7f8aa8';g.fill();g.lineWidth=2.6;g.strokeStyle=INK;g.stroke();
 g.beginPath();g.arc(0,0,R+9,a-hw,a+hw);g.arc(0,0,R+3,a+hw,a-hw,true);g.closePath();g.fillStyle='#b8c2da';g.fill();
 g.beginPath();g.arc(0,0,R+6.5,a-hw+.04,a+hw-.04);g.strokeStyle='rgba(255,255,255,.8)';g.lineWidth=1.8;g.stroke();
 const n=Math.max(2,Math.round(hw*R/10));for(let i=0;i<=n;i++){const q=a-hw+.07+(2*hw-.14)*i/n,x=Math.cos(q)*(R-1.5),y=Math.sin(q)*(R-1.5);g.fillStyle='#4d5675';dot(g,x,y,2.4);g.fillStyle='#dfe5f3';dot(g,x-.6,y-.6,1)}
 for(const e of[a-hw,a+hw]){g.save();g.rotate(e);g.fillStyle='#ffc312';g.fillRect(R-7,-1.6,16,3.2);g.restore()}}
function planetSprite(D){const key=D.li+'_'+D.R;if(PSP[key])return PSP[key];const R=D.R,P=D.pal,r=mulb(D.li*977+5);
 return PSP[key]=sprite(2*R+4,2*R+4,R+2,R+2,g=>{
  g.save();g.beginPath();g.arc(0,0,R,0,TAU);g.clip();g.fillStyle=P.b;g.fillRect(-R,-R,2*R,2*R);
  /* continents */
  const blob=(x,y,s,c)=>{const n=11,pts=[];for(let i=0;i<n;i++){const a=i*TAU/n,q=s*(.62+r()*.5);pts.push([x+Math.cos(a)*q,y+Math.sin(a)*q])}
   g.beginPath();g.moveTo((pts[0][0]+pts[n-1][0])/2,(pts[0][1]+pts[n-1][1])/2);for(let i=0;i<n;i++){const p=pts[i],q=pts[(i+1)%n];g.quadraticCurveTo(p[0],p[1],(p[0]+q[0])/2,(p[1]+q[1])/2)}g.closePath();g.fillStyle=c;g.fill()};
  for(let i=0;i<4;i++){const a=r()*TAU,d=Math.sqrt(r())*R*.8,x=Math.cos(a)*d,y=Math.sin(a)*d,s=R*(.26+r()*.2);blob(x,y,s,P.l);blob(x+s*.12,y-s*.1,s*.55,P.b);blob(x+s*.18,y-s*.16,s*.3,P.l)}
  /* craters */
  for(let i=0;i<8;i++){const a=r()*TAU,d=Math.sqrt(r())*R*.86,x=Math.cos(a)*d,y=Math.sin(a)*d,s=3+r()*R*.11;g.fillStyle=P.x;ell(g,x+s*.12,y+s*.14,s*1.08,s*.92);g.fillStyle=P.d;ell(g,x,y,s,s*.85);g.fillStyle='rgba(20,10,40,.22)';ell(g,x-s*.18,y-s*.2,s*.7,s*.55)}
  /* specks */
  g.fillStyle='rgba(255,255,255,.35)';for(let i=0;i<26;i++){const a=r()*TAU,d=r()*R*.95;dot(g,Math.cos(a)*d,Math.sin(a)*d,1+r()*1.4)}
  if(D.boss){g.fillStyle='rgba(30,20,50,.25)';for(let i=0;i<10;i++){const a=r()*TAU,d=r()*R*.9;ell(g,Math.cos(a)*d,Math.sin(a)*d,6+r()*8,4+r()*5)}}
  /* rim band */
  g.strokeStyle=D.boss?'#3a3754':P.d;g.lineWidth=7;g.beginPath();g.arc(0,0,R-2,0,TAU);g.stroke();
  g.restore()})}
/* boss cracks: glowing lava lines that grow with every planted flag (drawn in the planet's frame) */
function bossCracks(D){const r=mulb(D.li*313+9),out=[];for(let i=0;i<9;i++){let a=r()*TAU,x=Math.cos(a)*D.R*.98,y=Math.sin(a)*D.R*.98;const pts=[[x,y]];for(let j=0;j<5;j++){a+=(r()-.5)*1.1;const st=D.R*(.12+r()*.1);x-=Math.cos(a)*st;y-=Math.sin(a)*st;pts.push([x,y])}out.push(pts)}return out}
function ensureArt(){if(BG)return;
 BG=sprite(LW,LH,0,0,g=>{const gr=g.createLinearGradient(0,0,0,LH);gr.addColorStop(0,'#251a52');gr.addColorStop(.55,'#35226a');gr.addColorStop(1,'#4a2a74');g.fillStyle=gr;g.fillRect(0,0,LW,LH);
  const r=mulb(42);
  for(const[x,y,s,c]of[[70,200,170,'rgba(255,111,181,.13)'],[330,420,190,'rgba(30,200,214,.11)'],[120,560,150,'rgba(165,94,234,.16)'],[320,120,120,'rgba(255,195,18,.07)']]){const q=g.createRadialGradient(x,y,0,x,y,s);q.addColorStop(0,c);q.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=q;g.fillRect(x-s,y-s,2*s,2*s)}
  for(let i=0;i<150;i++){g.fillStyle=`rgba(255,255,255,${.25+r()*.6})`;dot(g,r()*LW,r()*LH,.5+r()*1.3)}
  /* far planets */
  g.fillStyle='#5b3f8f';dot(g,350,520,16);g.fillStyle='#6d50a3';dot(g,346,515,12);g.strokeStyle='rgba(255,255,255,.25)';g.lineWidth=2;g.beginPath();g.ellipse(350,520,26,6,-.3,0,TAU);g.stroke();
  g.fillStyle='#4b3a86';dot(g,48,470,9);g.fillStyle='#5d4a9a';dot(g,46,467,6);
  /* moon ground and launch pad */
  g.fillStyle='#5d5488';g.beginPath();g.ellipse(200,LH+330,420,372,0,0,TAU);g.fill();
  g.fillStyle='#7468a6';g.beginPath();g.ellipse(200,LH+338,420,368,0,0,TAU);g.fill();
  g.fillStyle='#665b98';for(const[x,y,s]of[[60,742,14],[318,736,11],[372,752,8],[118,754,7]]){ell(g,x,y,s,s*.35)}
  g.fillStyle=INK;rr(g,150,744,100,14,6);g.fill();g.fillStyle='#ffc312';rr(g,153,746,94,7,4);g.fill();
  g.fillStyle=INK;for(let x=160;x<245;x+=16){g.beginPath();g.moveTo(x,746);g.lineTo(x+6,746);g.lineTo(x+2,753);g.lineTo(x-4,753);g.closePath();g.fill()}
  /* frosted strip behind the HUD so its dark text reads */
  const hg=g.createLinearGradient(0,0,0,70);hg.addColorStop(0,'rgba(240,234,255,.96)');hg.addColorStop(.72,'rgba(226,216,252,.9)');hg.addColorStop(1,'rgba(226,216,252,0)');g.fillStyle=hg;g.fillRect(0,0,LW,70)});
 AST=1}
function astronaut(g,x,y,arm,T,hold){g.save();g.translate(x,y);g.lineJoin='round';g.lineCap='round';const bob=Math.sin(T*3)*1;
 g.fillStyle='rgba(20,10,40,.35)';ell(g,0,46,24,5);
 g.strokeStyle=INK;g.lineWidth=2.6;
 /* backpack, legs, body */
 g.fillStyle='#c7cde0';rr(g,-19,6+bob,10,22,4);g.fill();g.stroke();
 g.fillStyle='#f3f5fb';rr(g,-11,30,9,15,4);g.fill();g.stroke();rr(g,2,30,9,15,4);g.fill();g.stroke();
 rr(g,-15,8+bob,30,28,11);g.fill();g.stroke();
 g.fillStyle='#ff7f50';rr(g,-6,16+bob,12,7,2.5);g.fill();g.lineWidth=1.8;g.stroke();g.lineWidth=2.6;
 /* throwing arm */
 const ang=-Math.PI/2-.25+arm*.5;g.save();g.translate(9,14+bob);g.rotate(ang+Math.PI/2);g.fillStyle='#f3f5fb';rr(g,-4,-22,8,24,4);g.fill();g.stroke();g.fillStyle='#ffc312';dot(g,0,-22,4.6);g.stroke();g.restore();
 g.fillStyle='#f3f5fb';g.save();g.translate(-12,16+bob);g.rotate(.5);rr(g,-4,-2,8,18,4);g.fill();g.stroke();g.restore();
 /* helmet */
 g.fillStyle='#f3f5fb';dot(g,0,-6+bob,17);g.stroke();
 g.fillStyle='#2b3f7a';rr(g,-11,-14+bob,22,15,7);g.fill();g.stroke();
 g.fillStyle='rgba(120,220,255,.75)';ell(g,-4,-10+bob,4,2.4);g.fillStyle='rgba(255,255,255,.8)';dot(g,4,-6+bob,1.6);
 g.strokeStyle=INK;g.beginPath();g.moveTo(0,-23+bob);g.lineTo(0,-30+bob);g.stroke();g.fillStyle='#ff4757';dot(g,0,-31+bob,3);g.lineWidth=1.6;g.stroke();
 g.restore()}

const ARC_LV=[2,3,4,6,7,8,9,11,12,13,14,16,17,18,19];
const Game={
 fx:new FX(),phase:'play',items:[],fly:[],bits:[],chunks:[],hist:[],
 bestLine(){const s=store.get('knifeStars',0);return s?s+' ★ earned':''},
 /* Big boards (menu switch) keep their own level under AP.lvKey; arcade is always Small */
 begin(arc){this.arc=arc||null;this.big=!this.arc&&!!(AP.big&&AP.big());this.lk=AP.lvKey?AP.lvKey('knife'):'knifeLevel';if(this.arc||!this.big)this.lk='knifeLevel';
  this.level=arc?ARC_LV[Math.min(arc.level,ARC_LV.length)-1]:Math.max(1,store.get(this.lk,1)|0);this.setup()},
 setup(){const D=this.D=levelDef(this.level,this.big&&!this.arc);this.P=D.pat;CY=D.cy;
  this.fx=new FX();this.phase='play';this.T=0;this.done=false;
  this.st={t:0,th:D.th0,wc:D.pat.k==='shift'?D.pat.w*D.pat.seq[0]:0,stuck:0,acc:0};
  this.items=D.items.map(o=>Object.assign({},o));this.cracks=D.boss?bossCracks(D):null;
  this.need=D.N;this.left=D.N+D.S;this.fly=[];this.bits=[];this.chunks=[];this.hist=[];this.cool=0;this.gems=0;this.wasted=0;this.thrown=0;this.planted=0;
  this.recoil=0;this.shake=0;this.flash=0;this.arm=0;this.intro=.6;this.crash=null;this.endT=0;this.why=null;this.lastTick=-1;this.ban=null;this.nid=0;this.queued=false;this.lastKnock=null;
  hud('Stick the Landing',`${D.big?'Big · ':''}Level ${D.L} · ${D.name}`,this.pillText());
  this.syncPill()},
 pillText(){return this.need+' to go'},
 syncPill(){const sp=this.left+this.fly.length-this.need;setPill(this.pillText(),this.D.S>0&&sp<=0&&this.phase==='play')},
 /* tap: launch the next flag straight up */
 throw(){if(this.phase!=='play'||this.left<=0)return false;if(this.intro>0||this.cool>0){if(this.cool>0&&this.intro<=0)this.queued=true;return false}this.queued=false;
  const D=this.D,i=D.N+D.S-this.left;this.fly.push({n:0,c:FCOL[(i+D.L)%FCOL.length],id:this.nid++,bc:0});this.left--;this.cool=COOL;this.arm=1;this.thrown++;SND.launch();return true},
 update(dt){this.T+=dt;this.fx.update(dt);
  this.shake=Math.max(0,this.shake-dt);this.recoil*=Math.exp(-dt*12);this.flash=Math.max(0,this.flash-dt*2.5);this.arm=Math.max(0,this.arm-dt*4);
  for(const it of this.items)if(it.wob)it.wob*=Math.exp(-dt*6);
  for(const b of this.bits){b.x+=b.vx*dt;b.y+=b.vy*dt;b.vy+=b.g*dt;b.rot+=b.vr*dt;b.t+=dt}this.bits=this.bits.filter(b=>b.y<LH+80&&b.t<4);
  for(const c of this.chunks){c.x+=c.vx*dt;c.y+=c.vy*dt;c.vy+=420*dt;c.rot+=c.vr*dt;c.t+=dt}
  if(this.ban){this.ban.t+=dt;if(this.ban.t>1.6)this.ban=null}
  if(this.phase==='crash'){this.crash.t+=dt;const c=this.crash;
   if(c.t>=3.05&&!c.fell){c.fell=1;this.bits.push({k:'flag',c:c.col,x:CX,y:CY+this.D.R+FL*.5,vx:c.side*150,vy:-160,g:1300,rot:Math.PI+c.side*.3,vr:c.side*14,t:0})}
   if(c.t>=3.8&&!this.done){this.done=true;this.phase='lost';this.finish()}return}
  if(this.phase==='won'||this.phase==='lost'){if(this.phase==='lost')this.spin(dt,true);this.endT-=dt;if(this.endT<=0&&!this.done){this.done=true;this.finish()}return}
  if(dt<=0)return;
  this.intro=Math.max(0,this.intro-dt);this.cool-=dt;if(this.queued&&this.cool<=0)this.throw();this.spin(dt,false);
  /* stop-and-go telegraph: ticks in the last half second of a rest */
  if(this.P.k==='stop'&&this.phase==='play'){const s=stopInfo(this.P,this.st.t);if(s&&s.left<.55){const k=Math.ceil(s.left/.18);if(k!==this.lastTick){this.lastTick=k;SND.tick()}}else this.lastTick=-1}
  this.syncPill()},
 spin(dt,idle){const s=this.st;s.acc+=dt;while(s.acc>=STEP){s.acc-=STEP;stepSpin(this.P,s,STEP);if(idle)continue;
   for(const f of this.fly){if(f.done)continue;f.n++;
    if(this.D.belt&&!f.bc&&f.n>=beltStep(this.D)){f.bc=1;const m=beltBlocked(this.D,s.t);if(m>=0){this.knock(f,'moon');continue}}
    if(f.n>=NT)this.impact(f);if(this.phase!=='play')break}
   this.fly=this.fly.filter(f=>!f.done);
   this.hist.push({th:s.th,t:s.t,f:this.fly.map(f=>({n:f.n,c:f.c}))});if(this.hist.length>150)this.hist.shift();
   if(this.phase!=='play')break}},
 impact(f){f.done=true;const D=this.D,a=norm(Math.PI/2-this.st.th),r=judge(D,this.items,a);
  if(r.k==='hit')return this.crashAt(f,a,r.it);
  if(r.k==='armour')return this.knock(f,'armour');
  if(r.k==='gem'){r.it.gone=true;this.gems++;SND.gem();const p=this.scr(r.it.a);this.fx.burst(p.x,p.y-6,['#ffd23f','#fff','#ffe27a'],16,200);this.fx.text(CX+58,CY+D.R+26,'Bonus star!','#ffd23f',18,1)}
  this.plant(f,a)},
 plant(f,a){const D=this.D;this.items.push({k:'flag',a,c:f.c,wob:1,id:f.id});this.need--;this.planted++;this.st.stuck++;
  this.recoil=1;this.shake=Math.max(this.shake,.08);SND.thunk(D.big?Math.round((D.N-this.need)*15/D.N):D.N-this.need);
  const x=CX,y=CY+D.R;for(let i=0;i<9;i++){const an=Math.PI/2+(Math.random()-.5)*2.2,v=90+Math.random()*170;this.fx.add({k:'conf',x,y,vx:Math.cos(an)*v,vy:Math.sin(an)*v*.6+40,g:700,size:2.5+Math.random()*3.5,life:.5+Math.random()*.3,c:Math.random()<.5?D.pal.d:D.pal.l,rot:Math.random()*6,vr:(Math.random()-.5)*16})}
  this.fx.puff(x,y+4,'rgba(255,255,255,.7)',4,40,4);this.fx.ring(x,y,10,'#fff',.5);
  if(D.pat.k==='shift')this.ban={t:0,txt:''};
  if(this.need<=0)return this.win();
  if(capacity(this.items,D.R)<this.need)return this.dead('room');
  this.syncPill()},
 knock(f,why){f.done=true;this.wasted++;this.lastKnock=why;const D=this.D,y=why==='moon'?CY+D.belt.rad:CY+D.R+4,side=Math.random()<.5?-1:1;
  this.bits.push({k:'flag',c:f.c,x:CX,y:y+FL*.5,vx:side*(140+Math.random()*90),vy:240,g:900,rot:Math.PI,vr:side*(10+Math.random()*6),t:0});
  if(why==='moon'){SND.bonk();this.fx.puff(CX,y,'rgba(220,230,255,.9)',5,50,4)}else{SND.clink();this.fx.ring(CX,y,14,'#fff',.6);for(let i=0;i<6;i++)this.fx.add({k:'conf',x:CX,y,vx:(Math.random()-.5)*260,vy:-Math.random()*160,g:600,size:2.5,life:.4,c:'#fff7c4',rot:0,vr:0})}
  this.fx.text(CX,y+48,why==='moon'?'Moonlet! −1 flag':'Bounced! −1 flag','#ffe0a8',17,1.1);
  if(this.left+this.fly.filter(q=>!q.done).length<this.need)this.dead('out');this.syncPill()},
 crashAt(f,a,it){this.phase='crash';this.fly=[];SND.clank();this.shake=.35;this.flash=1;
  this.crash={t:0,a,it,col:f.c,kind:it.k,hist:this.hist.slice(),side:adist(a+.001,it.a)<adist(a,it.a)?1:-1};
  this.hist.push({th:this.st.th,t:this.st.t,f:[{n:NT,c:f.c}]});this.crash.hist=this.hist.slice();setPill('Crash!',true)},
 dead(why){this.phase='lost';this.why=why;this.endT=1.6;sfx.lose();this.shake=.25;this.syncPill();setPill(why==='out'?'Out of flags':'No room',true)},
 win(){const D=this.D;this.phase='won';this.endT=D.boss?2.4:1.9;SND.boom();setTimeout(()=>sfx.win(),250);this.fx.confetti();this.shake=.5;this.flash=.8;
  /* the planet breaks apart: wedges fly out, flags tumble */
  const K=(D.boss?11:8)+(D.big?4:0),o=Math.random()*TAU;this.chunks=[];
  for(let i=0;i<K;i++){const a0=o+i*TAU/K,a1=o+(i+1)*TAU/K,m=(a0+a1)/2,v=150+Math.random()*120;this.chunks.push({a0,a1,x:CX,y:CY,vx:Math.cos(m)*v,vy:Math.sin(m)*v-160,vr:(Math.random()-.5)*5,rot:0,t:0})}
  this.thFrozen=this.st.th;
  for(const it of this.items){if(it.gone||it.k==='armour')continue;const p=this.scr(it.a),an=it.a+this.st.th,v=220+Math.random()*160;
   if(it.k==='flag')this.bits.push({k:'flag',c:it.c,x:p.x,y:p.y,vx:Math.cos(an)*v,vy:Math.sin(an)*v-200,g:700,rot:an+Math.PI/2,vr:(Math.random()-.5)*14,t:0});
   else this.fx.burst(p.x,p.y,it.k==='spike'?['#ff5c7c','#ffd0da','#d92f55']:['#ffd23f','#fff'],10,220)}
  this.items=[];this.fx.burst(CX,CY,[D.pal.b,D.pal.l,D.pal.d,'#fff'],40,320);this.fx.ring(CX,CY,D.R,'#fff');this.fx.ring(CX,CY,D.R*1.4,D.pal.l)},
 stars(){const n=this.D.items.filter(o=>o.k==='gem').length;if(!n)return 3;return 1+(this.gems*2>=n?1:0)+(this.gems>=n?1:0)},
 finish(){const D=this.D,win=this.phase==='won',stars=this.stars();
  if(this.arc){AP.arcade.end(win,win?Math.min(200,60+D.N*7+this.gems*15+(this.wasted?0:20)):0);return}
  if(win){const bk=D.big?'knifeBestBig':'knifeBest',best=store.get(bk,{}),k=String(D.L);if((best[k]||0)<stars){store.set('knifeStars',store.get('knifeStars',0)+stars-(best[k]||0));best[k]=stars;store.set(bk,best)}
   store.set(this.lk||'knifeLevel',this.level+1);const L=this.level;this.level++;
   const ng=D.items.filter(o=>o.k==='gem').length;
   modal({title:D.boss?`${D.name} cracked!`:'Planet claimed!',stars,text:`Level ${L}: all ${D.N} flags planted`+(ng?`, ${this.gems} of ${ng} bonus stars`:'')+(this.wasted?`, ${this.wasted} knocked away.`:'.'),btns:[{t:'Next level',p:1,f:()=>this.setup()},{t:'Menu',f:()=>location.hash=''}]})}
  else{const c=this.crash;let title='Clank!',text;
   if(this.why==='room'){title='No room left';text=`There is no gap wide enough left for ${this.need} more flag${this.need>1?'s':''}. Spread your flags out: plant in the middle of the biggest gap.`}
   else if(this.why==='out'){title='Out of flags';text=(this.lastKnock==='moon'?'A moonlet knocked away your last spare flag. Launch only when no moonlet is crossing below the planet.':'A steel plate bounced away your last spare flag. Plates bounce every flag: launch when the plate is not at the bottom.')}
   else if(c&&c.kind==='spike')text='Your flag hit a red crystal. Launch a moment earlier or later so the gap, not the crystal, is under the planet when it lands.';
   else text='Your flag hit one already planted. The flag takes a moment to fly: launch just before the middle of a gap reaches the bottom.';
   modal({title,text,btns:[{t:'Try again',p:1,f:()=>this.setup()},{t:'Menu',f:()=>location.hash=''}]})}},
 scr(a,th){th=th==null?this.st.th:th;const R=this.D.R,q=a+th;return{x:CX+Math.cos(q)*R,y:CY+Math.sin(q)*R}},
 down(p){if(this.phase==='crash'){if(this.crash.t>.5&&!this.done){this.crash.t=Math.max(this.crash.t,3.05)}return}this.throw()},
 move(){},up(){},
 key(k,on){if(on&&(k===' '||k==='Enter'||k==='ArrowUp')){this.down({x:CX,y:400});return true}},

 /* ---- drawing ---- */
 draw(g){ensureArt();const D=this.D,T=this.T;
  blit(g,BG,0,0);
  /* twinkles */
  for(let i=0;i<14;i++){const x=(i*97)%LW,y=80+(i*173)%560,a=.5+.5*Math.sin(T*2+i*1.7);g.fillStyle=`rgba(255,255,255,${a*.8})`;dot(g,x,y,1.4);if(a>.9){g.fillRect(x-4,y-.5,8,1);g.fillRect(x-.5,y-4,1,8)}}
  const c=this.crash;let th=this.st.th,flights=this.fly.map(f=>({n:f.n,c:f.c})),tt=this.st.t,z=1,rep=null;
  if(c){const H=c.hist,last=H.length-1;let idx=last;
   if(c.t>=.25&&c.t<2.05){rep=(c.t-.25)/1.8;idx=Math.max(0,last-Math.round((1-rep)*.45/STEP))}
   const e=H[idx];th=e.th;tt=e.t;flights=e.f;z=1+.75*sm(clamp((c.t-.15)/.5,0,1))*(1-sm(clamp((c.t-3.05)/.4,0,1)))}
  g.save();
  if(this.shake>0){const s=this.shake*14;g.translate((Math.random()-.5)*s,(Math.random()-.5)*s)}
  if(z!==1){const py=CY+D.R;g.translate(CX,py);g.scale(z,z);g.translate(-CX,-py)}
  this.drawWorld(g,th,tt,flights);
  if(c&&c.t>=2.05&&c.t<3.2)this.drawCrashMark(g,th,c);
  g.restore();
  this.fx.draw(g);
  for(const b of this.bits){g.save();g.translate(b.x,b.y);g.rotate(b.rot);drawFlag(g,b.c,T,true);g.restore()}
  /* launcher */
  const ready=this.phase==='play'&&this.left>0&&this.cool<=0&&this.intro<=0;
  if(this.phase!=='won'&&!c&&this.left>0&&(ready||this.cool<COOL*.4)){const i=D.N+D.S-this.left,col=FCOL[(i+D.L)%FCOL.length],rise=ready?0:12;g.save();g.translate(CX,PAD+rise);g.rotate(Math.PI);drawFlag(g,col,T,true);g.restore()}
  astronaut(g,CX+22,700,this.arm,T);
  this.drawStack(g);
  /* guide line on the first levels */
  if(D.guide&&this.phase==='play'&&!c){g.setLineDash([4,7]);g.strokeStyle='rgba(255,255,255,.22)';g.lineWidth=2;g.beginPath();g.moveTo(CX,PAD-4);g.lineTo(CX,CY+D.R+2);g.stroke();g.setLineDash([])}
  this.drawTips(g);
  if(D.boss&&this.T<2.2&&this.phase==='play'){const a=clamp(Math.min(this.T/.25,(2.2-this.T)/.4),0,1),s=1+.3*(1-clamp(this.T/.3,0,1));g.globalAlpha=a;g.save();g.translate(200,D.big?CY-16:470);g.scale(s,s);label(g,'BOSS PLANET',0,0,36,'#ff7a3d','#fff',7);label(g,D.name+' \u00b7 '+D.N+' flags to crack it',0,34,15,'#fff',INK,4);g.restore();g.globalAlpha=1}
  if(this.flash>0){g.fillStyle=c?`rgba(255,60,80,${this.flash*.35})`:`rgba(255,255,255,${this.flash*.5})`;g.fillRect(0,0,LW,LH)}
  if(c){if(c.t>=.25&&c.t<2.05){g.fillStyle='rgba(0,0,0,.5)';rr(g,14,72,108,30,15);g.fill();g.fillStyle='#ff4757';dot(g,32,87,6*(.7+.3*Math.sin(T*10)));label(g,'REPLAY',74,88,16,'#fff',INK,0);label(g,'slow motion',200,88,13,'rgba(255,255,255,.75)',INK,0)}
   if(c.t>=2.05&&c.t<3.2){const txt=c.kind==='spike'?'Hit a crystal!':'Hit a planted flag!';label(g,txt,200,108,30,'#ff5c6c','#fff',6)}
   if(c.t>.6&&c.t<3.05)label(g,'tap to skip',200,612,13,'rgba(255,255,255,.65)',INK,0)}
  if(this.phase==='lost'&&this.why){const a=clamp((1.6-this.endT)/.3,0,1);g.globalAlpha=a;g.fillStyle='rgba(43,29,58,.88)';rr(g,40,540,320,64,20);g.fill();label(g,this.why==='room'?'No room left!':'Out of flags!',200,562,24,'#ff8a8a',INK,0);label(g,this.why==='room'?`No gap fits ${this.need} more`:this.lastKnock==='moon'?'A moonlet took your last spare':'A plate took your last spare',200,588,14,'#fff',INK,0);g.globalAlpha=1}},
 drawWorld(g,th,tt,flights){const D=this.D,T=this.T,R=D.R,ph=this.phase,won=ph==='won';
  /* moonlet ring */
  if(D.belt&&!won){const B=D.belt;g.strokeStyle='rgba(200,210,255,.18)';g.lineWidth=2;g.setLineDash([3,8]);g.beginPath();g.arc(CX,CY,B.rad,0,TAU);g.stroke();g.setLineDash([]);
   const ang=B.b0+B.w*tt;for(let i=0;i<B.n;i++){const q=ang+i*TAU/B.n,x=CX+Math.cos(q)*B.rad,y=CY+Math.sin(q)*B.rad;g.fillStyle='rgba(20,10,40,.3)';dot(g,x+2,y+3,MOONR);g.fillStyle='#c8c6e6';dot(g,x,y,MOONR);g.lineWidth=2.2;g.strokeStyle=INK;g.stroke();g.fillStyle='#a3a0cc';dot(g,x+3,y+2,3.2);dot(g,x-4,y-3,2);g.fillStyle='rgba(255,255,255,.6)';ell(g,x-4,y-5,3,1.6)}}
  const ry=-this.recoil*7,py=CY+ry;
  if(won){const sp=planetSprite(D);for(const ch of this.chunks){g.save();g.translate(ch.x,ch.y+ry);g.rotate(ch.rot);g.beginPath();g.moveTo(0,0);g.arc(0,0,R+1,ch.a0,ch.a1);g.closePath();g.clip();g.rotate(this.thFrozen);blit(g,sp,0,0);g.restore();
    g.save();g.translate(ch.x,ch.y+ry);g.rotate(ch.rot);g.beginPath();g.moveTo(0,0);g.arc(0,0,R,ch.a0,ch.a1);g.closePath();g.strokeStyle=INK;g.lineWidth=2.6;g.lineJoin='round';g.stroke();g.restore()}return}
  /* glow + body */
  const gl=g.createRadialGradient(CX,py,R*.8,CX,py,R*1.5);gl.addColorStop(0,D.boss?'rgba(255,120,60,.32)':'rgba(255,255,255,.14)');gl.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=gl;dot(g,CX,py,R*1.5);
  g.save();g.translate(CX,py);g.rotate(th);blit(g,planetSprite(D),0,0);
  if(D.boss&&this.cracks){const prog=this.planted/D.N,n=Math.ceil(prog*this.cracks.length);g.lineCap='round';g.lineJoin='round';
   for(let i=0;i<n;i++){const pts=this.cracks[i],seg=Math.min(pts.length-1,Math.ceil((prog*this.cracks.length-i)*pts.length));g.beginPath();g.moveTo(pts[0][0],pts[0][1]);for(let j=1;j<=seg;j++)g.lineTo(pts[j][0],pts[j][1]);
    g.strokeStyle='#2a1830';g.lineWidth=6;g.stroke();g.strokeStyle=`rgba(255,${130+Math.sin(T*6+i)*40|0},50,1)`;g.lineWidth=2.8;g.stroke()}}
  for(const it of this.items)if(it.k==='armour')drawArmour(g,R,it.a,it.hw);
  g.restore();
  /* fixed shading so the light doesn't spin */
  const sh=g.createRadialGradient(CX-R*.4,py-R*.45,R*.1,CX,py,R*1.02);sh.addColorStop(0,'rgba(255,255,255,.32)');sh.addColorStop(.5,'rgba(255,255,255,0)');sh.addColorStop(1,'rgba(30,10,60,.34)');g.fillStyle=sh;dot(g,CX,py,R);
  g.strokeStyle=INK;g.lineWidth=3.4;g.beginPath();g.arc(CX,py,R,0,TAU);g.stroke();
  /* rim items, drawn upright along the outward normal */
  for(const it of this.items){if(it.gone||it.k==='armour')continue;const q=it.a+th,x=CX+Math.cos(q)*R,y=py+Math.sin(q)*R;g.save();g.translate(x,y);g.rotate(q+Math.PI/2);
   if(it.k==='flag'){g.rotate(Math.sin(T*28)*.16*(it.wob||0));g.translate(0,2);drawFlag(g,it.c,T,false,it.id)}else if(it.k==='spike')drawSpike(g,T);else if(it.k==='gem')drawGem(g,T,it.a*3);g.restore()}
  /* flying flags */
  for(const f of flights){const y=lerp(PAD,CY+R,f.n/NT);g.save();g.translate(CX,y);g.rotate(Math.PI);g.fillStyle='rgba(255,255,255,.18)';rr(g,-3,-FL-60,6,60,3);g.fill();drawFlag(g,f.c,T,true);g.restore()}
  if(ph==='play'){this.drawSpinCue(g,th,py);if(D.guide)this.drawGhost(g,th,py)}},
 /* where a flag launched right now would land: a ghost stake, green if safe */
 drawGhost(g,th,py){const D=this.D,ths=predict(this.P,this.st,NT),thL=ths[NT],a=norm(Math.PI/2-thL),r=judge(D,this.items,a),q=a+th,R=D.R;
  if(this.cool>0||this.left<=0)return;
  g.save();g.translate(CX+Math.cos(q)*R,py+Math.sin(q)*R);g.rotate(q+Math.PI/2);const ok=r.k!=='hit',c=ok?'#7dffb0':'#ff6b7f';
  g.globalAlpha=.3;drawFlag(g,'#ffffff',this.T,false,0);g.globalAlpha=.9;g.strokeStyle=c;g.lineWidth=2.5;g.setLineDash([4,4]);g.beginPath();g.moveTo(0,-2);g.lineTo(0,-FL);g.stroke();g.setLineDash([]);
  g.fillStyle=c;dot(g,0,0,5.5);g.lineWidth=2;g.strokeStyle=INK;g.stroke();if(!ok){g.strokeStyle=INK;g.lineWidth=2;g.beginPath();g.moveTo(-2.5,-2.5);g.lineTo(2.5,2.5);g.moveTo(2.5,-2.5);g.lineTo(-2.5,2.5);g.stroke()}
  g.restore();g.globalAlpha=1},
 /* how the planet will move: direction arrows, stop-and-go lights, next-speed badge */
 drawSpinCue(g,th,py){const D=this.D,P=this.P,R=D.R,T=this.T;const w=omega(P,this.st);
  const arrows=(dir,alpha,r0)=>{if(alpha<.05)return;g.save();g.translate(CX,py);g.globalAlpha=alpha;g.strokeStyle='rgba(255,255,255,.8)';g.lineWidth=3.5;g.lineCap='round';
   for(const base of[Math.PI*.92,-Math.PI*.08]){const a0=base-.28*dir,a1=base+.28*dir;g.beginPath();g.arc(0,0,r0,Math.min(a0,a1),Math.max(a0,a1));g.stroke();const hx=Math.cos(a1)*r0,hy=Math.sin(a1)*r0,tx=-Math.sin(a1)*dir,ty=Math.cos(a1)*dir;
    g.beginPath();g.moveTo(hx+tx*8,hy+ty*8);g.lineTo(hx-tx*2+Math.cos(a1)*7,hy-ty*2+Math.sin(a1)*7);g.moveTo(hx+tx*8,hy+ty*8);g.lineTo(hx-tx*2-Math.cos(a1)*7,hy-ty*2-Math.sin(a1)*7);g.stroke()}g.restore();g.globalAlpha=1};
  const r0=R+FL+18;
  if(P.k!=='steady')arrows(Math.sign(w)||1,clamp(Math.abs(w)/Math.abs(P.w),0,1)*.55,r0);
  if(P.k==='stop'){const s=stopInfo(P,this.st.t);if(s){const C=P.H,frac=clamp(1-s.left/C,0,1),blink=s.left<.55&&Math.floor(s.left/.09)%2===0;
    g.save();g.translate(CX,py);for(let i=0;i<12;i++){const a=-Math.PI/2+i*TAU/12,on=i/12<frac;g.fillStyle=blink?'#ffe27a':on?'rgba(255,226,122,.85)':'rgba(255,255,255,.18)';dot(g,Math.cos(a)*(R+FL+14),Math.sin(a)*(R+FL+14),blink?4.6:3.4)}g.restore();
    if(P.alt)arrows(s.dir,.35+(blink?.4:0),r0+10)}}
  if(P.k==='shift'){const nx=P.seq[(this.st.stuck+0)%P.seq.length],cur=Math.abs(nx)>1.1?'fast':Math.abs(nx)<.85?'slow':'',x=CX+R+30,y=py-R-40,bump=this.ban?1-this.ban.t/1.6:0,s=1+.25*bump;
   const nn=P.seq[(this.st.stuck+1)%P.seq.length];g.save();g.translate(x,y);g.scale(s,s);g.fillStyle='rgba(20,12,45,.82)';rr(g,-34,-17,68,34,13);g.fill();g.strokeStyle='rgba(255,255,255,.3)';g.lineWidth=1.5;g.stroke();
   label(g,'next',-15,-6,10,'rgba(255,255,255,.7)',INK,0);label(g,Math.abs(nn)>1.1?'fast':Math.abs(nn)<.85?'slow':'mid',-15,7,12,'#ffe27a',INK,0);
   const dir=Math.sign(nn*Math.sign(P.w));g.strokeStyle='#ffe27a';g.lineWidth=3;g.lineCap='round';g.beginPath();g.arc(16,0,9,dir>0?-2.2:-0.9,dir>0?.9:2.2,dir<0);g.stroke();
   const ea=dir>0?.9:2.2,hx=16+Math.cos(ea)*9,hy=Math.sin(ea)*9;g.fillStyle='#ffe27a';g.beginPath();g.moveTo(hx-dir*5,hy-3);g.lineTo(hx+dir*1,hy+5);g.lineTo(hx+dir*4,hy-4);g.closePath();g.fill();g.restore();void cur}},
 drawCrashMark(g,th,c){const D=this.D,R=D.R,q=c.it.a+th,x=CX+Math.cos(q)*R,y=CY+Math.sin(q)*R,k=(this.crash.t-2.05)*6;
  g.strokeStyle='#ff3b4e';g.lineWidth=3.5;g.beginPath();g.arc(x+Math.cos(q)*16,y+Math.sin(q)*16,24+Math.sin(k)*2,0,TAU);g.stroke();
  g.strokeStyle='#fff';g.lineWidth=2;g.setLineDash([3,4]);g.beginPath();g.arc(CX,CY+R+6,12,0,TAU);g.stroke();g.setLineDash([]);
  const s=2.4+Math.sin(k)*.4;g.fillStyle='#ffe27a';g.save();g.translate((x+CX)/2+16,(y+CY+R)/2+4);for(let i=0;i<8;i++){g.rotate(TAU/8);g.fillRect(-1,4,2,6*s/2.4)}g.restore()},
 drawStack(g){const D=this.D,inAir=this.fly.length,need=this.need,left=this.left,T=this.T;
  /* flags still in hand: the ones you must plant in colour, spares greyed (left of the pad) */
  const tot=left,x0=30,yb=740;let y=yb;
  for(let i=0;i<tot;i++){const spare=i>=Math.max(0,need-inAir),c=spare?'#9a93b8':FCOL[(D.N+D.S-left+i+D.L)%FCOL.length];
   g.save();g.translate(x0,y);g.scale(.45,.45);drawFlag(g,c,T*.3,false,i);g.restore();y-=Math.max(D.big?6:9,Math.min(15,280/Math.max(1,tot)))}
  label(g,String(Math.max(0,need)),x0+30,yb-6,22,'#fff',INK,4);
  if(D.S){const sp=Math.max(0,left+inAir-need);label(g,sp+' spare',x0+30,yb+14,12,sp?'#d9d2f5':'#ff8a8a',INK,3)}},
 drawTips(g){const D=this.D;if(this.arc&&this.T<5&&this.phase==='play'&&this.thrown===0){this.tip(g,'Tap to launch: miss the flags!','',560);return}
  if(!D.tip||this.arc||this.phase!=='play')return;if(this.planted>=2&&this.T>5)return;if(this.T>14)return;
  this.tip(g,D.tip[0],D.tip[1],560)},
 tip(g,a,b,y){const h=b?54:34,w=340;g.fillStyle='rgba(20,12,45,.86)';rr(g,200-w/2,y-h/2,w,h,17);g.fill();g.strokeStyle='rgba(255,226,122,.55)';g.lineWidth=2;g.stroke();
  label(g,a,200,b?y-11:y,16,'#ffe27a',INK,0);if(b)label(g,b,200,y+12,13.5,'#fff',INK,0)},

 /* ---- menu card ---- */
 art(g,t){ensureArt();g.save();g.beginPath();g.rect(0,0,320,180);g.clip();
  const gr=g.createLinearGradient(0,0,0,180);gr.addColorStop(0,'#251a52');gr.addColorStop(1,'#4a2a74');g.fillStyle=gr;g.fillRect(0,0,320,180);
  for(let i=0;i<40;i++){const a=.4+.4*Math.sin(t*2+i);g.fillStyle=`rgba(255,255,255,${a})`;dot(g,(i*73)%320,(i*41)%180,(i%3)*.4+.6)}
  g.fillStyle='#5d5488';g.beginPath();g.ellipse(200,262,230,100,0,0,TAU);g.fill();g.fillStyle='#7468a6';g.beginPath();g.ellipse(200,266,230,98,0,0,TAU);g.fill();
  g.fillStyle='#5b3f8f';dot(g,40,120,13);g.fillStyle='#6d50a3';dot(g,37,116,9);g.strokeStyle='rgba(255,255,255,.25)';g.lineWidth=2;g.beginPath();g.ellipse(40,120,22,5,-.3,0,TAU);g.stroke();
  const cyc=6,u=t%cyc,k=Math.min(5,Math.floor(u/.9)),D={li:3,R:44,boss:false,pal:PAL[0]},cx=200,cy=72,w=1.5,th=t*w;
  const brk=u>5.1;
  if(!brk){const gl=g.createRadialGradient(cx,cy,36,cx,cy,70);gl.addColorStop(0,'rgba(255,255,255,.16)');gl.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=gl;dot(g,cx,cy,70);
   g.save();g.translate(cx,cy);g.rotate(th);const sp=planetSprite(D);blit(g,sp,0,0);g.restore();
   const sh=g.createRadialGradient(cx-18,cy-20,4,cx,cy,45);sh.addColorStop(0,'rgba(255,255,255,.3)');sh.addColorStop(.5,'rgba(255,255,255,0)');sh.addColorStop(1,'rgba(30,10,60,.34)');g.fillStyle=sh;dot(g,cx,cy,44);g.strokeStyle=INK;g.lineWidth=3;g.beginPath();g.arc(cx,cy,44,0,TAU);g.stroke();
   const items=[{k:'spike',a:1.2},{k:'gem',a:3.6}];for(let i=0;i<k;i++)items.push({k:'flag',a:Math.PI/2-(i*.9+.18)*w,c:FCOL[i]});
   for(const it of items){const q=it.a+th;g.save();g.translate(cx+Math.cos(q)*44,cy+Math.sin(q)*44);g.rotate(q+Math.PI/2);g.scale(.62,.62);if(it.k==='flag')drawFlag(g,it.c,t,false,it.a);else if(it.k==='spike')drawSpike(g,t);else drawGem(g,t,1);g.restore()}
   const fl=u-k*.9;if(k<5&&fl<.18){const y=lerp(132,cy+44,fl/.18);g.save();g.translate(cx,y);g.rotate(Math.PI);g.scale(.62,.62);drawFlag(g,FCOL[k],t,true);g.restore()}
   if(k>0&&u-k*.9<.3){const q=(u-k*.9)/.3;g.strokeStyle=`rgba(255,255,255,${1-q})`;g.lineWidth=3;g.beginPath();g.arc(cx,cy+44,6+q*16,0,TAU);g.stroke()}}
  else{const q=(u-5.1)/.9,sp=planetSprite(D);for(let i=0;i<7;i++){const a0=i*TAU/7,a1=(i+1)*TAU/7,m=(a0+a1)/2;g.save();g.translate(cx+Math.cos(m)*q*90,cy+Math.sin(m)*q*90-q*20+q*q*60);g.rotate(q*(i%2?3:-3));g.beginPath();g.moveTo(0,0);g.arc(0,0,44,a0,a1);g.closePath();g.clip();blit(g,sp,0,0);g.restore()}
   for(let i=0;i<18;i++){const a=i*.35;g.fillStyle=FCOL[i%8];g.globalAlpha=1-q;dot(g,cx+Math.cos(a)*q*120,cy+Math.sin(a)*q*100,3);g.globalAlpha=1}}
  g.save();g.translate(214,137);g.scale(.55,.55);astronaut(g,0,0,u-k*.9<.2?1:0,t);g.restore();
  g.save();g.translate(58,34);g.rotate(-.12);label(g,'STICK IT!',0,0,22,'#ffe27a',INK,5);g.restore();
  for(let i=0;i<2;i++){const q=t*.9+i*Math.PI;g.fillStyle='#c8c6e6';dot(g,cx+Math.cos(q)*86,cy+Math.sin(q)*86*.35,6);g.strokeStyle=INK;g.lineWidth=1.8;g.stroke()}
  g.restore()}
};
AP.register('knife',Game,{big:true,title:'Stick the Landing',blurb:'Tiny planets spin overhead. Tap to launch a flag; it plants where it lands and turns with the planet. Plant them all without hitting a flag or a crystal, read each planet’s spin, and crack the boss worlds.'});
if(typeof module!=='undefined')module.exports={Game,levelDef,ROWS,SALT,BIGF,BSALT,BN,BH,bigRow,judge,predict,stepSpin,omega,capacity,beltBlocked,beltStep,adist,norm,consts:{CX,PAD,STEP,NT,TT,HIT,GEMW,COOL}};
})();
