'use strict';
/* Urge to Merge: merge-and-defend. Defenders sit on a 5x3 deck and shoot up their own lane;
   drag two identical ones together to merge a tier, or onto an empty slot to change lane.
   Survive every wave; lose when one gloop crosses the line. */
(()=>{
const AP=window.AP;
const{$,LW,LH,TAU,clamp,lerp,store,rr,dot,ell,label,sprite,blit,sfx,FX,modal,hud,setPill,dock}=AP;
const LINE=486,TOP=72,LINT=56,MAXT=6,INK='#2b1d3a',GY=498;
/* board geometry: Small is the original 5 lanes x 3 deck rows; Big is 7 lanes x 4 deck rows (slots 52x50, still easy to grab).
   SX/SY scale slot art, US scales defenders, ER scales gloops and blasts so a lane keeps the same feel. */
let COLS=5,ROWS=3,NS=15,CW=72,CH=64,GX=20,SX=1,SY=1,US=1,ER=1,BIG=false;
function geom(b){BIG=!!b;COLS=b?7:5;ROWS=b?4:3;NS=COLS*ROWS;GX=b?18:20;CW=(LW-2*GX)/COLS;CH=b?50:64;SX=CW/72;SY=CH/64;US=b?.82:1;ER=b?.8:1}
const TIER=['#a9bccf','#2ed573','#2e86ff','#a55eea','#ff7f50','#ffc312'];
const laneX=c=>GX+CW*c+CW/2,slotX=i=>laneX(i%COLS),slotY=i=>GY+CH*((i/COLS)|0)+CH/2;
const CNT={x:56,y:731};
/* ---- tuning ---- */
/* jobs: Zappers are the only reliable answer to runners (blasts barely clip them, RDG) and out-damage Lobbers on the boss (BSP); Lobbers own crowds and shields */
const RDG=.06,BSP=.4,PQ=.3;
const UT=[{name:'Zapper',dmg:5,rate:2.2},{name:'Lobber',dmg:8,rate:.8,rad:74}];
const GROW=2.5;
/* Zappers only chip a bubble shield (15% of their hit); a Lobber's blast does full damage to what it lands on and 75% to bystanders */
const CHIP=.15,SPLASH=.75;
/* the gate sits 14px lower than first tuned (so nothing hides under the HUD); speeds shrink to keep crossing times identical */
const SPD=(LINE-72)/(LINE-58);
const dmgOf=(type,tier)=>Math.round(UT[type].dmg*Math.pow(GROW,tier-1));
const priceOf=n=>10+2*n+Math.floor(n*n/10)+Math.floor(PQ*Math.max(0,n-7)**2);
const EK={
 grunt:{hp:16,spd:20,r:15,cost:1,coin:2,col:'#a55eea',name:'Gloop'},
 runner:{hp:8,spd:50,r:11,cost:1,coin:2,col:'#ffa62b',name:'Runner'},
 tank:{hp:40,spd:14,r:18,cost:3.5,coin:6,arm:1,col:'#7d6bd6',name:'Armoured gloop'},
 bub:{hp:22,sh:20,spd:17,r:16,cost:3,coin:5,col:'#ff6fb5',name:'Shielded gloop'},
 boss:{hp:330,spd:7.5,r:30,cost:0,coin:24,arm:.5,col:'#b0347f',name:'Gloop King'}
};
const mulb=a=>()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
/* every level is generated from its number alone, so a retry meets the same waves */
/* per-level seed picks, chosen offline so the scripted player's win rate falls smoothly with level */
const SALT=[0,0,0,0,0,0,5,1,6,0,4,8,13,13,2,6,3,3,6,5,3];
/* Big boards: twice the waves over seven lanes, each wave ~1.4x the gloops (two more lanes to fill); the
   wave-to-wave ramp is stretched so the last Big wave hits as hard as the last Small one. Seven lanes are harder to
   keep a Zapper in, so from level 8 the per-wave budget eases off (ease) until level 20. Tuned offline with a
   rollout-search bot so its Big win rate per level tracks Small's; a Big level takes ~2x the Small play time.
   BSALT holds per-level Big seed picks like SALT (L18: the default seed dipped below its neighbours). */
const BSALT=[];BSALT[18]=1;
const BK={lanes:7,bud:1.4,ease:.28,coin:1.3,price:.6};
function levelDef(L,short,big){
 if(big)return levelDefBig(L);
 const R=mulb(L*7919+11+(SALT[L]||0)*104729),ri=(a,b)=>a+Math.floor(R()*(b-a+1));
 const nW=short?2:L<3?3:L<8?4:5;
 const hpM=.88*(1+.15*(L-1))*(1+.15*clamp((L-5)/7,0,1)),armour=L<4?0:4+Math.round((L-4)*.6);
 const bossLv=short?L>=9:L>=5&&(L%5===0||L>=12&&L%2===0);
 const waves=[];
 for(let w=0;w<nW;w++){
  let B=(4.5+1.8*L+.058*L*L)*(.8+.25*w)*(short?1.2:1);const boss=bossLv&&w===nW-1;if(boss)B*=.55;
  const wt={grunt:1,runner:L>=2?(.3+Math.min(.3,L*.02))*(w?1:.3):0,tank:L>=4?.25+Math.min(.35,(L-4)*.03):0,bub:L>=6?.22+Math.min(.3,(L-6)*.03):0};
  const th=['mix'];for(const k of['runner','tank','bub'])if(wt[k])th.push(k);
  let theme=w===0?'mix':th[ri(0,th.length-1)];
  if(w===1){if(L===2)theme='runner';if(L===4)theme='tank';if(L===6)theme='bub'}
  /* from level 8 every level brings both a runner wave (Zapper work) and a shield wave (Lobber work) */
  if(L>=8&&!short){if(w===1)theme=L%2?'runner':'bub';if(w===2)theme=L%2?'bub':'runner'}
  if(short&&L>=8&&w===1)theme=L%4<2?'runner':'bub';
  if(theme!=='mix')wt[theme]*=3.5;
  const focus=ri(0,4),even=R()<.3,lw=[];for(let c=0;c<5;c++)lw.push(even?1:.3+2.2*Math.exp(-((c-focus)**2)/1.6));
  if(L===1&&w===0)lw[0]=lw[4]=0;
  const list=[];if(boss)list.push({kind:'boss',lane:ri(1,3)});
  let guard=0;
  while(B>.45&&guard++<300){
   const ks=Object.keys(wt).filter(k=>wt[k]>0&&EK[k].cost<=B+.6);if(!ks.length)break;
   let s=0;for(const k of ks)s+=wt[k];let q=R()*s,kind=ks[0];for(const k of ks){q-=wt[k];if(q<=0){kind=k;break}}
   let ls=0;for(const v of lw)ls+=v;let lq=R()*ls,lane=0;for(let c=0;c<5;c++){lq-=lw[c];if(lq<=0){lane=c;break}}
   B-=EK[kind].cost;list.push({kind,lane})}
  const n=list.length,dur=clamp(8+n*.4,L<3?12:9,13);
  list.forEach((s,i)=>{s.t=s.kind==='boss'?1.2:(i+R()*.7)/n*dur});list.sort((a,b)=>a.t-b.t);
  waves.push({spawns:list,boss,theme,dur,hpM:hpM*(1+.06*w)})}
 const nB=L>=14?2:L>=8?1:0,blocked=[];
 while(blocked.length<nB){const s=ri(0,14);if(!blocked.some(b=>b%5===s%5))blocked.push(s)}
 const start=L===1?[[0,1],[0,1]]:[[0,1],[0,1],[1,1]];
 if(L>=7)start.push([1,1]);if(L>=11)start.push([0,2]);if(L>=15)start.push([1,2]);
 return{L,waves,nW,hpM,armour,blocked,start,coins:Math.max(14,31-L),bossLv}}
function levelDefBig(L){
 const R=mulb(L*15887+29+(BSALT[L]||0)*104729),ri=(a,b)=>a+Math.floor(R()*(b-a+1)),NC=BK.lanes;
 const nS=L<3?3:L<8?4:5,nW=nS*2;
 const hpM=.88*(1+.15*(L-1))*(1+.15*clamp((L-5)/7,0,1)),armour=L<4?0:4+Math.round((L-4)*.6);
 const bossLv=L>=5&&(L%5===0||L>=12&&L%2===0);
 const waves=[];
 for(let w=0;w<nW;w++){
  /* ws: where this wave sits on the Small ramp (0 .. nS-1) */
  const ws=w*(nS-1)/(nW-1);
  let B=(4.5+1.8*L+.058*L*L)*(.8+.25*ws)*BK.bud*(1-BK.ease*clamp((L-8)/12,0,1));const boss=bossLv&&w===nW-1;if(boss)B*=.55;
  const wt={grunt:1,runner:L>=2?(.3+Math.min(.3,L*.02))*(w?1:.3):0,tank:L>=4?.25+Math.min(.35,(L-4)*.03):0,bub:L>=6?.22+Math.min(.3,(L-6)*.03):0};
  const th=['mix'];for(const k of['runner','tank','bub'])if(wt[k])th.push(k);
  let theme=w===0?'mix':th[ri(0,th.length-1)];
  if(w===2){if(L===2)theme='runner';if(L===4)theme='tank';if(L===6)theme='bub'}
  if(w===1&&L<=6)theme='mix';
  /* from level 8 a runner wave (Zapper work) and a shield wave (Lobber work) come in each half of the level */
  if(L>=8){const f=L%2?'runner':'bub',o=L%2?'bub':'runner';if(w===2||w===nW-3)theme=f;if(w===3||w===nW-2)theme=o}
  if(theme!=='mix')wt[theme]*=3.5;
  const focus=ri(0,NC-1),even=R()<.3,lw=[];for(let c=0;c<NC;c++)lw.push(even?1:.3+2.2*Math.exp(-((c-focus)**2)/2.2));
  if(L===1&&w<2){lw[0]=lw[NC-1]=0}
  const list=[];if(boss)list.push({kind:'boss',lane:ri(1,NC-2)});
  let guard=0;
  while(B>.45&&guard++<400){
   const ks=Object.keys(wt).filter(k=>wt[k]>0&&EK[k].cost<=B+.6);if(!ks.length)break;
   let s=0;for(const k of ks)s+=wt[k];let q=R()*s,kind=ks[0];for(const k of ks){q-=wt[k];if(q<=0){kind=k;break}}
   let ls=0;for(const v of lw)ls+=v;let lq=R()*ls,lane=0;for(let c=0;c<NC;c++){lq-=lw[c];if(lq<=0){lane=c;break}}
   B-=EK[kind].cost;list.push({kind,lane})}
  const n=list.length,dur=clamp(8+n*.3,L<3?12:9,14);
  list.forEach((s,i)=>{s.t=s.kind==='boss'?1.2:(i+R()*.7)/n*dur});list.sort((a,b)=>a.t-b.t);
  waves.push({spawns:list,boss,theme,dur,hpM:hpM*(1+.06*ws)})}
 const nB=L>=14?3:L>=8?2:0,blocked=[],NSB=NC*4;
 while(blocked.length<nB){const s=ri(0,NSB-1);if(!blocked.some(b=>b%NC===s%NC))blocked.push(s)}
 const start=L===1?[[0,1],[0,1],[0,1]]:[[0,1],[0,1],[1,1],[0,1]];
 if(L>=7)start.push([1,1]);if(L>=11)start.push([0,2]);if(L>=15)start.push([1,2]);
 return{L,waves,nW,hpM,armour,blocked,start,coins:Math.round(Math.max(14,31-L)*BK.coin),bossLv,big:true}}

/* ---- art ---- */
function eyes(g,x1,x2,y,r,look){for(const x of[x1,x2]){g.fillStyle='#fff';dot(g,x,y,r);g.fillStyle=INK;dot(g,x,y+look,r*.52)}}
function drawZap(g,t){const ac=TIER[t-1],s=.8+t*.05;g.save();g.scale(s,s);g.lineJoin='round';g.lineCap='round';g.lineWidth=2.6;g.strokeStyle=INK;
 const P=f=>{g.fillStyle=f;g.fill();g.stroke()};
 if(t>=6)for(const k of[-1,1]){g.beginPath();g.moveTo(k*10,-2);g.lineTo(k*31,-26);g.lineTo(k*25,-8);g.lineTo(k*34,-6);g.lineTo(k*24,6);g.closePath();P('#fff3c4')}
 if(t>=4)for(const k of[-1,1]){g.beginPath();g.moveTo(k*11,2);g.lineTo(k*28,-8);g.lineTo(k*25,11);g.lineTo(k*12,15);g.closePath();P(ac)}
 const nb=t>=5?3:t>=3?2:1,bw=t>=2?8.5:6.5,bh=11+t*1.5;
 for(let i=0;i<nb;i++){const bx=(i-(nb-1)/2)*11,top=-10-bh-(nb===3&&i===1?6:0);rr(g,bx-bw/2,top,bw,bh+12,3);P('#56628e');rr(g,bx-bw/2-1.5,top-2,bw+3,6,2.5);P(ac)}
 if(t===2||t===3){g.beginPath();g.moveTo(13,-5);g.lineTo(20,-16);g.stroke();g.beginPath();g.arc(20.5,-17.5,3.2,0,TAU);P(ac)}
 rr(g,-18,11,36,12,5.5);P('#3b4468');g.fillStyle='#8b96c0';for(let i=-2;i<=2;i++)dot(g,i*7,17.5,2);
 g.beginPath();g.arc(0,5,16,Math.PI,0);g.lineTo(16,13);g.lineTo(-16,13);g.closePath();P('#2fb6c8');
 g.fillStyle='rgba(255,255,255,.4)';g.beginPath();g.ellipse(-8,-5,5,2.6,-.6,0,TAU);g.fill();
 rr(g,-16,8.5,32,5.5,2);P(ac);
 eyes(g,-5.5,5.5,1.5,4.4,-1.2);
 if(t>=6){g.beginPath();for(let i=0;i<10;i++){const a=-Math.PI/2+i*TAU/10,r=i%2?2.4:5.6;g.lineTo(Math.cos(a)*r,-7.5+Math.sin(a)*r)}g.closePath();g.lineWidth=1.8;P('#ffe27a')}
 g.restore()}
function drawBoom(g,t){const ac=TIER[t-1],s=.8+t*.05,w=14+t*.9;g.save();g.scale(s,s);g.lineJoin='round';g.lineCap='round';g.lineWidth=2.6;g.strokeStyle=INK;
 const P=f=>{g.fillStyle=f;g.fill();g.stroke()};
 if(t>=4)for(const k of[-1,1]){g.beginPath();g.moveTo(k*(w-1),-7);g.quadraticCurveTo(k*(w+14),-8,k*(w+9),-25-(t-4)*3);g.quadraticCurveTo(k*(w+4),-12,k*(w-4),-1);g.closePath();P('#fff1d6')}
 if(t>=3)for(const k of[-1,1]){g.beginPath();g.arc(k*(w+1),15,6.5,0,TAU);P('#3b4468');g.fillStyle='#9aa5cc';dot(g,k*(w+1),15,2.2)}
 g.beginPath();g.moveTo(-w,-9);g.lineTo(w,-9);g.quadraticCurveTo(w+5,6,w-3,21);g.lineTo(-w+3,21);g.quadraticCurveTo(-w-5,6,-w,-9);g.closePath();P('#ff6348');
 g.fillStyle='rgba(255,255,255,.35)';g.beginPath();g.ellipse(-w+4,3,2.6,6,.15,0,TAU);g.fill();
 if(t>=2){rr(g,-w-1.5,11,2*w+3,5,2);P('#c9432f');g.fillStyle='#ffd9a8';for(let i=-1;i<=1;i++)dot(g,i*(w*.62),13.5,1.5)}
 g.beginPath();g.ellipse(0,-9,w+3,6.5,0,0,TAU);P(ac);g.fillStyle=INK;ell(g,0,-9,w-1.5,3.6);
 if(t>=5){rr(g,-8,-28,16,21,3);P('#c9432f');g.beginPath();g.ellipse(0,-28,10.5,4.2,0,0,TAU);P(ac);g.fillStyle=INK;ell(g,0,-28,6.5,2.2)}
 if(t>=6)for(let i=-2;i<=2;i++){if(!i)continue;const x=i*7.5+(i>0?4:-4);g.beginPath();g.moveTo(x-4,-13);g.lineTo(x+(i>0?2:-2),-27+Math.abs(i)*3);g.lineTo(x+4,-13);g.closePath();g.lineWidth=2;P('#ffe27a')}
 eyes(g,-6,6,3,4.4,-1.2);
 g.restore()}
let USP=null,CRATE=null;const BGS=[null,null];
const bg=()=>BGS[+BIG]||(BGS[+BIG]=mkBG());
function ensureArt(){if(USP)return;
 USP=[[],[]];for(let t=1;t<=MAXT;t++){USP[0][t]=sprite(84,100,42,66,g=>drawZap(g,t));USP[1][t]=sprite(84,100,42,66,g=>drawBoom(g,t))}
 CRATE=sprite(64,60,32,30,g=>{g.lineJoin='round';g.lineWidth=2.6;g.strokeStyle=INK;
  g.fillStyle='#8e9ab8';g.beginPath();g.moveTo(-24,20);g.lineTo(-22,-4);g.lineTo(-8,-20);g.lineTo(12,-18);g.lineTo(25,-2);g.lineTo(23,20);g.closePath();g.fill();g.stroke();
  g.fillStyle='#b4bed6';g.beginPath();g.moveTo(-8,-20);g.lineTo(12,-18);g.lineTo(6,-4);g.lineTo(-14,-3);g.closePath();g.fill();
  g.strokeStyle='rgba(43,29,58,.45)';g.lineWidth=2;g.beginPath();g.moveTo(6,-4);g.lineTo(10,12);g.moveTo(-14,-3);g.lineTo(6,-4);g.lineTo(25,-2);g.stroke();
  g.fillStyle='#6fcf7a';ell(g,-15,18,7,3.5);ell(g,16,19,6,3)})}
function mkBG(){return sprite(LW,LH,0,0,g=>{
  for(let c=0;c<COLS;c++){g.fillStyle=c%2?'#f3dfb8':'#f8e8c8';g.fillRect(GX+c*CW,0,CW,LINE)}
  g.fillStyle='#d9c08f';g.fillRect(0,0,GX,LINE);g.fillRect(LW-GX,0,GX,LINE);
  g.fillStyle='#c4a873';for(let y=106;y<LINE;y+=36)for(const x of[10,LW-10]){dot(g,x,y+((x>200)?14:0),5)}
  /* faint marching chevrons and pebbles */
  g.strokeStyle='rgba(190,150,90,.28)';g.lineWidth=5;g.lineCap='round';g.lineJoin='round';
  for(let c=0;c<COLS;c++)for(let y=130;y<LINE-40;y+=84){const x=laneX(c),cw=12*SX;g.beginPath();g.moveTo(x-cw,y-7);g.lineTo(x,y+5);g.lineTo(x+cw,y-7);g.stroke()}
  const R=mulb(5);g.fillStyle='rgba(170,130,80,.25)';for(let i=0;i<70;i++)ell(g,GX+R()*(LW-2*GX),104+R()*366,1.5+R()*2.5,1+R()*1.5);
  /* the wall the gloops ooze out of */
  const wg=g.createLinearGradient(0,40,0,96);wg.addColorStop(0,'#d9c8a6');wg.addColorStop(1,'#c2ab82');g.fillStyle=wg;g.fillRect(0,0,LW,92);
  g.fillStyle='rgba(120,95,60,.35)';g.fillRect(0,92,LW,5);
  for(let c=0;c<COLS;c++){const x=laneX(c),a=26*SX,b=21*SX;g.fillStyle='#8a7350';g.beginPath();g.moveTo(x-a,94);g.lineTo(x-a,80);g.arc(x,80,a,Math.PI,0);g.lineTo(x+a,94);g.closePath();g.fill();
   g.fillStyle='#3a2748';g.beginPath();g.moveTo(x-b,94);g.lineTo(x-b,81);g.arc(x,81,b,Math.PI,0);g.lineTo(x+b,94);g.closePath();g.fill();
   g.fillStyle='rgba(165,94,234,.5)';ell(g,x,94,17*SX,4)}
  /* deck */
  const dg=g.createLinearGradient(0,LINE,0,700);dg.addColorStop(0,'#55649c');dg.addColorStop(1,'#465286');g.fillStyle=dg;g.fillRect(0,LINE,LW,LH-LINE);
  for(let i=0;i<NS;i++){const x=slotX(i),y=slotY(i),X=SX,Y=SY;g.fillStyle='rgba(30,22,60,.28)';rr(g,x-32*X,y-27*Y,64*X,58*Y,13);g.fill();g.fillStyle='#6878b3';rr(g,x-32*X,y-29*Y,64*X,56*Y,13);g.fill();g.fillStyle='#7384c0';rr(g,x-28*X,y-26*Y,56*X,46*Y,10);g.fill()}
  g.fillStyle='#2f3b66';g.fillRect(0,698,LW,LH-698);g.fillStyle='rgba(255,255,255,.08)';g.fillRect(0,698,LW,3);
  /* danger line */
  g.save();rr(g,6,LINE-7,LW-12,12,6);g.clip();g.fillStyle='#ff4757';g.fillRect(0,LINE-8,LW,14);g.fillStyle='#fff';for(let x=-10;x<LW;x+=22){g.beginPath();g.moveTo(x,LINE+6);g.lineTo(x+8,LINE-8);g.lineTo(x+18,LINE-8);g.lineTo(x+10,LINE+6);g.closePath();g.fill()}g.restore();
  g.strokeStyle=INK;g.lineWidth=2.4;rr(g,6,LINE-7,LW-12,12,6);g.stroke();
 },2)}
function blobPath(g,r,h){g.beginPath();g.moveTo(-r,0);g.bezierCurveTo(-r*1.1,-h*1.36,r*1.1,-h*1.36,r,0);const sw=2*r/3;for(let i=0;i<3;i++){const x=r-i*sw;g.quadraticCurveTo(x-sw/2,r*.3,x-sw,0)}g.closePath()}
function drawEnemy(g,e,T){const k=e.kind,K=EK[k],r=e.r,h=r*1.5,fl=e.flash>0,wob=Math.sin(T*(k==='runner'?17:k==='boss'?4:7)+e.ph);
 const ap=Math.min(1,.3+e.age*2.4);
 g.fillStyle='rgba(60,40,20,.2)';ell(g,e.x,e.y+1,r*1.05*ap,r*.32*ap);
 g.save();g.translate(e.x,e.y-(fl?3:0));g.scale(ap*(1+wob*.07+(fl?.12:0)),ap*(1-wob*.07-(fl?.13:0)));
 g.lineJoin='round';g.lineCap='round';g.lineWidth=2.5;g.strokeStyle=INK;
 if(k==='runner'){g.strokeStyle='rgba(255,166,43,.55)';g.lineWidth=3;for(const x of[-7,0,7]){g.beginPath();g.moveTo(x,-h-4);g.lineTo(x,-h-12-(x?0:5));g.stroke()}g.strokeStyle=INK;g.lineWidth=2.5;
  for(const s of[-1,1]){g.beginPath();g.moveTo(s*4,-2);g.lineTo(s*5+wob*s*3,5);g.stroke()}}
 if(k==='boss')for(const s of[-1,1]){g.beginPath();g.moveTo(s*r*.55,-h*.8);g.quadraticCurveTo(s*r*1.25,-h*1.05,s*r*1.02,-h*1.42);g.quadraticCurveTo(s*r*.85,-h*1.02,s*r*.22,-h*.96);g.closePath();g.fillStyle='#fff1d6';g.fill();g.stroke()}
 blobPath(g,r,h);g.fillStyle=K.col;g.fill();g.stroke();
 g.save();blobPath(g,r,h);g.clip();g.fillStyle='rgba(40,10,70,.2)';ell(g,0,2,r*1.2,r*.42);g.fillStyle='rgba(255,255,255,.32)';g.beginPath();g.ellipse(-r*.42,-h*.72,r*.26,r*.14,-.6,0,TAU);g.fill();g.restore();
 const ey=-h*.5,er=r*.25;
 eyes(g,-r*.36,r*.36,ey,er,er*.3);
 g.lineWidth=2.4;g.beginPath();g.moveTo(-r*.68,ey-er*1.5);g.lineTo(-r*.14,ey-er*.75);g.moveTo(r*.68,ey-er*1.5);g.lineTo(r*.14,ey-er*.75);g.stroke();
 if(k==='boss'){g.fillStyle='#4a1238';rr(g,-r*.42,-h*.3,r*.84,r*.3,4);g.fill();g.stroke();g.fillStyle='#fff';for(let i=0;i<4;i++){g.beginPath();g.moveTo(-r*.36+i*r*.19,-h*.3);g.lineTo(-r*.27+i*r*.19,-h*.3+6);g.lineTo(-r*.18+i*r*.19,-h*.3);g.fill()}
  g.beginPath();g.moveTo(-r*.5,-h*.98);g.lineTo(-r*.56,-h*1.36);g.lineTo(-r*.25,-h*1.16);g.lineTo(0,-h*1.44);g.lineTo(r*.25,-h*1.16);g.lineTo(r*.56,-h*1.36);g.lineTo(r*.5,-h*.98);g.closePath();g.fillStyle='#ffc312';g.fill();g.stroke();g.fillStyle='#ff4757';dot(g,0,-h*1.13,3)}
 else{g.beginPath();g.arc(0,-h*.2,r*.2,Math.PI*1.1,Math.PI*1.9);g.stroke()}
 if(k==='tank'){g.beginPath();g.arc(0,-h*.62,r*.98,Math.PI*.98,Math.PI*.02);g.quadraticCurveTo(0,-h*.84,-r*.98,-h*.66);g.closePath();g.fillStyle='#aab4d4';g.fill();g.stroke();
  g.fillStyle='rgba(255,255,255,.5)';g.beginPath();g.ellipse(-r*.4,-h*1.05,r*.22,r*.1,-.5,0,TAU);g.fill();g.fillStyle='#5d688f';dot(g,-r*.62,-h*.78,1.8);dot(g,r*.62,-h*.78,1.8);
  g.beginPath();g.moveTo(0,-h*1.26);g.lineTo(0,-h*1.48);g.stroke();g.fillStyle='#ff4757';dot(g,0,-h*1.5,3.2)}
 if(fl){blobPath(g,r,h);g.fillStyle='rgba(255,255,255,.7)';g.fill()}
 if(e.sh>0){const q=e.sh/e.shMax,br=r*1.5;g.fillStyle=`rgba(110,215,255,${.16+.2*q})`;dot(g,0,-h*.5,br);g.strokeStyle=e.tink>0?'#fff':'#c9f6ff';g.lineWidth=e.tink>0?4:2.6;g.beginPath();g.arc(0,-h*.5,br,0,TAU);g.stroke();
  g.strokeStyle='rgba(255,255,255,.85)';g.lineWidth=3;g.beginPath();g.arc(0,-h*.5,br*.74,Math.PI*1.12,Math.PI*1.42);g.stroke();
  if(q<.6){g.strokeStyle='rgba(255,255,255,.8)';g.lineWidth=1.6;g.beginPath();g.moveTo(br*.3,-h*.5-br*.8);g.lineTo(br*.1,-h*.5-br*.35);g.lineTo(br*.45,-h*.5-br*.1);g.stroke()}}
 g.restore();
 if(e.hp<e.max||e.sh<e.shMax||k==='boss'||k==='tank'){const bw=k==='boss'?58:Math.max(24,r*1.9),by=Math.max(e.sh>0?LINT+12:LINT+4,e.y-h*(k==='boss'?1.5:k==='tank'?1.56:e.shMax?1.32:1.12)-9);
  g.fillStyle=INK;rr(g,e.x-bw/2-1.5,by-1.5,bw+3,8,4);g.fill();g.fillStyle='#57e389';const q=clamp(e.hp/e.max,0,1);if(q>0){g.fillStyle=q>.5?'#57e389':q>.25?'#ffc312':'#ff4757';rr(g,e.x-bw/2,by,Math.max(4,bw*q),5,2.5);g.fill()}
  if(e.sh>0){g.fillStyle=INK;rr(g,e.x-bw/2-1.5,by-8,bw+3,7,3.5);g.fill();g.fillStyle='#7fe3ff';rr(g,e.x-bw/2,by-6.5,Math.max(4,bw*e.sh/e.shMax),4,2);g.fill()}}}
function coin(g,x,y,r){g.fillStyle=INK;dot(g,x,y,r+1.6);g.fillStyle='#ffc312';dot(g,x,y,r);g.fillStyle='#ffe27a';dot(g,x-r*.15,y-r*.15,r*.62);g.fillStyle='#e0a100';g.fillRect(x-r*.14,y-r*.42,r*.28,r*.84)}
function drawUnit(g,u,x,y,sc,T){ensureArt();const pop=u.pop||0,rec=u.rec||0;g.save();g.translate(x,y+9+rec*4);const s=sc*(1+Math.sin(pop*Math.PI)*.42),br=1+Math.sin(T*3+u.ph)*.018;g.scale(s*(1+rec*.07)/br,s*(1-rec*.1)*br);blit(g,USP[u.type][u.tier],0,0);g.restore()}
function badge(g,x,y,tier){g.fillStyle=INK;dot(g,x,y,9.5);g.fillStyle=TIER[tier-1];dot(g,x,y,7.6);label(g,String(tier),x,y+.8,12,'#fff',INK,3)}
function tip(g,t,w){w=w||296;g.fillStyle='rgba(43,29,58,.86)';rr(g,200-w/2,LINE-52,w,30,15);g.fill();label(g,t,200,LINE-36,w>300?14:15,'#fff',INK,0)}
function arrow(g,x,y,T){const b=Math.sin(T*7)*4;g.save();g.translate(x,y+b);g.lineJoin='round';g.beginPath();g.moveTo(-11,-12);g.lineTo(11,-12);g.lineTo(0,6);g.closePath();g.strokeStyle=INK;g.lineWidth=5;g.stroke();g.fillStyle='#ffe27a';g.fill();g.restore()}
const ICON=['<path d="M12 3v9" stroke="#2b1d3a" stroke-width="5" stroke-linecap="round"/><path d="M12 3.5v8" stroke="#a9bccf" stroke-width="2.4" stroke-linecap="round"/><path d="M4 20.5a8 8 0 0 1 16 0z" fill="#2fb6c8" stroke="#2b1d3a" stroke-width="2" stroke-linejoin="round"/>',
 '<path d="M5 9h14l-2 12H7z" fill="#ff6348" stroke="#2b1d3a" stroke-width="2" stroke-linejoin="round"/><ellipse cx="12" cy="9" rx="8.5" ry="3.4" fill="#2b1d3a"/>'];

const Game={
 fx:new FX(),units:[],blocked:[],enemies:[],shots:[],shells:[],cf:[],phase:'play',T:0,coins:0,price:10,
 bestLine(){const b=store.get('mergeBest',0);return b>1?'Best tier '+b:''},
 lk(){return this.big&&AP.lvKey?AP.lvKey('merge'):'mergeLevel'},
 begin(arc){this.arc=arc||null;this.big=!this.arc&&!!(AP.big&&AP.big());geom(this.big);this.level=arc?Math.min(arc.level*2-1,13):store.get(this.lk(),1);this.setup()},
 setup(){geom(this.big);const L=this.level,D=this.def=levelDef(L,!!this.arc,this.big);
  this.fx=new FX();this.T=0;this.phase='play';this.endT=0;this.enemies=[];this.shots=[];this.shells=[];this.cf=[];this.drag=null;this.ptr={x:0,y:0};
  this.units=new Array(NS).fill(null);this.blocked=new Array(NS).fill(false);for(const b of D.blocked)this.blocked[b]=true;
  this.coins=D.coins;this.nRec=0;this.price=this.priceN(0);this.bag=[];this.next=this.draw1();
  this.wi=-1;this.wt=0;this.q=[];this.gap=L===1&&!this.arc?4:2.6;this.ban=null;this.deep=0;this.shake=0;this.cbump=0;this.kills=0;this.merges=0;this.recs=0;this.moves=0;this.topTier=1;this.sT=0;this.cT=0;this.lostKind=null;this.dockKey='';this.warn=false;
  /* starting squad spread over the middle lanes */
  const cols=BIG?[2,4,3,1,5,0,6,3,2]:[1,3,2,0,4,2],rows=BIG?[0,0,0,0,0,0,0,1,1]:[0,0,0,0,0,1];
  D.start.forEach((s,i)=>{let sl=cols[i]+rows[i]*COLS;if(this.blocked[sl])sl=(sl+COLS)%NS;if(this.blocked[sl]||this.units[sl])sl=this.units.findIndex((u,j)=>!u&&!this.blocked[j]);this.units[sl]=this.mk(s[0],s[1])});
  hud('Urge to Merge',(BIG?'Big \u00b7 ':'')+'Level '+L,`Wave 1/${D.nW}`);
  dock([{id:'recruit',icon:ICON[this.next],label:'Recruit',n:this.price,aria:'Recruit a defender',fn:()=>this.recruit()}]);
  const b=$&&$('#dk_recruit');if(b){const e=b.querySelector('b');e.style.padding='0 6px'}
  this.syncDock()},
 /* Big decks hold almost twice the defenders, so the recruit price climbs more slowly there */
 priceN(n){return BIG?priceOf(Math.floor(n*BK.price)):priceOf(n)},
 mk(type,tier){return{type,tier,cd:.3,arm:0,pop:0,rec:0,ox:0,oy:0,born:0,ph:Math.random()*6}},
 draw1(){if(!this.bag.length){this.bag=[0,0,1];for(let i=2;i>0;i--){const j=Math.floor(Math.random()*(i+1));[this.bag[i],this.bag[j]]=[this.bag[j],this.bag[i]]}}return this.bag.pop()},
 hasEmpty(){for(let i=0;i<NS;i++)if(!this.units[i]&&!this.blocked[i])return true;return false},
 syncDock(){const can=this.phase==='play'&&this.coins>=this.price&&this.hasEmpty(),key=this.price+'|'+can+'|'+this.next;if(key===this.dockKey)return;this.dockKey=key;
  const b=$&&$('#dk_recruit');if(!b)return;b.querySelector('b').textContent=this.price;b.disabled=!can;b.querySelector('svg').innerHTML=ICON[this.next];b.querySelector('span').textContent=UT[this.next].name},
 /* buy the previewed tier-1 defender; it lands in a random empty slot of the emptiest columns */
 recruit(){if(this.phase!=='play')return false;
  if(this.coins<this.price){sfx.nope();this.fx.text(CNT.x+10,CNT.y-26,'Need '+this.price,'#ffd0d0',15);return false}
  const cnt=new Array(COLS).fill(0);let free=[];for(let i=0;i<NS;i++){if(this.units[i])cnt[i%COLS]++;else if(!this.blocked[i])free.push(i)}
  if(!free.length){sfx.nope();this.fx.text(200,GY+40,'Deck full: merge!','#fff',18);return false}
  const mn=Math.min(...free.map(i=>cnt[i%COLS]));free=free.filter(i=>cnt[i%COLS]===mn);const fr=free.filter(i=>i<COLS*2);if(fr.length)free=fr;
  const sl=free[Math.floor(Math.random()*free.length)],u=this.mk(this.next,1);u.born=.32;u.arm=.35;this.units[sl]=u;
  this.coins-=this.price;this.nRec++;this.recs++;this.price=this.priceN(this.nRec);this.next=this.draw1();
  sfx.park();this.fx.ring(slotX(sl),slotY(sl)+14,20,'#fff',.4);this.syncDock();return true},
 /* drop the unit in slot a onto slot b: merge, move or swap */
 act(a,b){const U=this.units,u=U[a];if(this.phase!=='play'||!u||a===b||b<0||b>=NS||this.blocked[b])return null;const v=U[b];
  if(!v){U[b]=u;U[a]=null;u.arm=.45;this.moves++;sfx.tap();this.syncDock();return'move'}
  if(v.type===u.type&&v.tier===u.tier&&u.tier<MAXT){const t=u.tier+1,n=this.mk(u.type,t);n.pop=1;n.arm=.35;U[b]=n;U[a]=null;this.merges++;
   if(t>this.topTier){this.topTier=t;if(!this.arc&&t>store.get('mergeBest',0))store.set('mergeBest',t)}
   const x=slotX(b),y=slotY(b),c=TIER[t-1];this.fx.add({k:'flash',x,y,size:30+t*5,life:.28});this.fx.ring(x,y,26,'#fff');this.fx.ring(x,y,38+t*3,c);this.fx.burst(x,y,[c,'#fff','#ffe27a'],10+t*4,150+t*18);this.fx.text(x,y-40,'Tier '+t+'!',c,17+t);
   this.shake=Math.max(this.shake,.06+t*.03);
   for(let i=0;i<3;i++)setTimeout(()=>sfx.pop(t*5+i*5-6),i*65);if(t>=4)setTimeout(()=>sfx.size(),150);
   this.syncDock();return'merge'}
  U[a]=v;U[b]=u;u.arm=v.arm=.45;v.ox=slotX(b)-slotX(a);v.oy=slotY(b)-slotY(a);this.moves++;sfx.tap();return'swap'},
 front(c){let f=null;for(const e of this.enemies)if(e.lane===c&&!e.dead&&e.y>TOP+8&&(!f||e.y>f.y))f=e;return f},
 spawn(s,W){const K=EK[s.kind],D=this.def,boss=s.kind==='boss',hp=Math.round(K.hp*W.hpM*(boss&&this.arc?.6:1));
  this.enemies.push({kind:s.kind,lane:s.lane,x:laneX(s.lane)+(boss?0:(Math.random()-.5)*18*SX),y:TOP+6,hp,max:hp,sh:K.sh?Math.round(K.sh*W.hpM):0,shMax:K.sh?Math.round(K.sh*W.hpM):0,arm:K.arm?Math.round(D.armour*K.arm):0,spd:K.spd*SPD,r:K.r*ER,coin:Math.round(K.coin*(boss?1+D.L*.05:1)),flash:0,tink:0,age:0,ph:Math.random()*6,dead:false});
  if(boss){this.shake=.3;sfx.vroom()}},
 hit(e,d,splash){if(e.dead)return;
  if(e.sh>0){if(!splash){e.tink=.14;e.sh-=Math.max(1,Math.round(d*CHIP));if(e.sh<=0){e.sh=0;this.fx.ring(e.x,e.y-e.r*.75,e.r*1.5,'#c9f6ff');this.fx.burst(e.x,e.y-e.r,['#c9f6ff','#7fe3ff','#fff'],10,150);sfx.pop(14);return}if(this.T-(e.nt||-9)>1.3){e.nt=this.T;this.fx.text(e.x,e.y-e.r*2.7,'Chipping','#c9f6ff',12,.6)}if(this.T-this.sT>.2){this.sT=this.T;sfx.tick()}this.fx.puff(e.x,e.y-e.r*2,'rgba(200,245,255,.9)',1,40,2.5);return}
   e.sh-=d;e.flash=.1;if(e.sh<=0){e.sh=0;this.fx.ring(e.x,e.y-e.r*.75,e.r*1.5,'#c9f6ff');this.fx.burst(e.x,e.y-e.r,['#c9f6ff','#7fe3ff','#fff'],10,150);sfx.pop(14)}return}
  e.hp-=Math.max(1,d-e.arm);e.flash=.11;if(e.hp<=0)this.kill(e)},
 kill(e){e.dead=true;this.kills++;this.coins+=e.coin;const K=EK[e.kind],cy=e.y-e.r*.7,boss=e.kind==='boss';
  this.fx.burst(e.x,cy,[K.col,'#fff',K.col],boss?40:9,boss?260:150);this.fx.ring(e.x,cy,e.r,K.col);this.fx.puff(e.x,cy,'rgba(255,255,255,.9)',boss?10:3,boss?70:30,boss?9:5);this.fx.text(e.x,cy-18,'+'+e.coin,'#ffe27a',boss?22:14,.7);
  const n=Math.min(boss?14:5,Math.max(1,Math.round(e.coin/2)));for(let i=0;i<n;i++)this.cf.push({sx:e.x,sy:cy,mx:e.x+(Math.random()-.5)*110,my:cy-20-Math.random()*60,t:-i*.04,d:.55+Math.random()*.25});
  sfx.pop(Math.floor(Math.random()*8));if(boss){this.shake=.45;sfx.size()}this.syncDock()},
 update(dt){this.T+=dt;this.fx.update(dt);
  this.shake=Math.max(0,this.shake-dt);this.cbump=Math.max(0,this.cbump-dt*4);if(this.ban){this.ban.t+=dt;if(this.ban.t>2.3)this.ban=null}
  for(const c of this.cf)c.t+=dt;if(this.cf.length){const n=this.cf.length;this.cf=this.cf.filter(c=>c.t<c.d);if(this.cf.length<n){this.cbump=1;if(this.T-this.cT>.07){this.cT=this.T;sfx.tick()}}}
  const k=Math.exp(-dt*16);for(const u of this.units)if(u){u.pop=Math.max(0,u.pop-dt*2.6);u.rec=Math.max(0,u.rec-dt*7);u.born=Math.max(0,u.born-dt);u.ox*=k;u.oy*=k}
  for(const e of this.enemies){e.flash-=dt;e.tink-=dt;e.age+=dt}
  if(this.phase!=='play'){if(this.endT>0){this.endT-=dt;if(this.endT<=0)this.finish()}return}
  if(dt<=0)return;
  /* waves */
  const D=this.def,last=D.nW-1;
  if(this.gap>0){this.gap-=dt;if(this.gap<=0){this.wi++;this.wt=0;const W=D.waves[this.wi];this.q=W.spawns.slice();
    const kinds=new Set(W.spawns.map(s=>s.kind)),sub=W.boss?'Gloop King: Zappers hurt him most':W.theme==='runner'?'Runners dodge blasts: Zapper in every lane':W.theme==='tank'?'Armour ahead: merge higher':W.theme==='bub'?'Bubble shields: Lobbers crack them fast':this.wi===last?'Hold the line':kinds.has('runner')&&D.L===2?'Watch the fast ones':'';
    this.ban={t:0,txt:W.boss?'Boss wave':this.wi===last?'Final wave':`Wave ${this.wi+1} of ${D.nW}`,sub,boss:W.boss};setPill(`Wave ${this.wi+1}/${D.nW}`);W.boss?sfx.honk():sfx.go()}}
  else if(this.wi>=0){this.wt+=dt;const W=D.waves[this.wi];while(this.q.length&&this.q[0].t<=this.wt)this.spawn(this.q.shift(),W);
   if(!this.q.length){if(this.wi<last){if(!this.enemies.length||this.wt>W.dur+4.5)this.gap=this.enemies.length?.01:1.3}
    else if(!this.enemies.length){this.phase='won';this.endT=1.2;this.drag=null;this.shots=[];this.shells=[];sfx.win();this.fx.confetti();this.syncDock();return}}}
  /* enemies */
  let deep=0;
  for(const e of this.enemies){e.y+=e.spd*dt;const p=(e.y-TOP)/(LINE-TOP);if(p>deep)deep=p;
   if(e.y>=LINE-1){this.phase='lost';this.endT=1.15;this.lostKind=e.kind;this.lostLane=e.lane;this.shake=.5;this.drag=null;sfx.lose();this.fx.ring(e.x,LINE,40,'#ff4757',.5);this.fx.ring(e.x,LINE,70,'#fff',.6);this.fx.text(clamp(e.x,70,LW-70),LINE-44,'Breach!','#ff4757',26,1.1);this.syncDock();return}}
  if(deep>this.deep)this.deep=deep;const warn=deep>.78;if(warn!==this.warn){this.warn=warn;setPill(`Wave ${Math.max(1,this.wi+1)}/${D.nW}`,warn)}
  /* defenders */
  for(let i=0;i<NS;i++){const u=this.units[i];if(!u)continue;u.cd-=dt;if(u.arm>0){u.arm-=dt;continue}if(u.cd>0)continue;
   const c=i%COLS;let f=this.front(c);
   /* an idle Lobber helps the lane next door */
   if(!f&&u.type===1){const a=c>0?this.front(c-1):null,b=c<COLS-1?this.front(c+1):null;f=a&&b?(a.y>b.y?a:b):a||b}
   if(!f)continue;const x=slotX(i),y=slotY(i)-22;u.cd=1/UT[u.type].rate;u.rec=1;
   if(u.type===0){this.shots.push({x,y,lane:c,dmg:dmgOf(0,u.tier),tier:u.tier});if(this.T-this.sT>.16){this.sT=this.T;sfx.pop(-9+u.tier)}}
   else{const fl=.52;this.shells.push({x0:x,y0:y,x1:f.x,y1:Math.min(LINE-6,f.y-f.r*.6+(f.kind==='runner'?0:f.spd*fl)),t:0,T:fl,dmg:dmgOf(1,u.tier),rad:(UT[1].rad+u.tier*3)*SX,tier:u.tier});sfx.whoosh&&this.T-this.cT>.3&&(this.cT=this.T,sfx.gulp(8))}}
  for(const s of this.shots){s.y-=640*dt;const f=this.front(s.lane);if(f&&s.y<=f.y-f.r*.5){s.dead=true;this.fx.puff(s.x,f.y-f.r*.6,TIER[s.tier-1],2,50,3+s.tier*.5);this.hit(f,s.dmg,false)}else if(s.y<TOP)s.dead=true}
  for(const s of this.shells){s.t+=dt;if(s.t>=s.T){s.dead=true;const c=TIER[s.tier-1];this.fx.add({k:'flash',x:s.x1,y:s.y1,size:s.rad*.8,life:.22,c:'rgba(255,190,90,'});this.fx.ring(s.x1,s.y1,s.rad*.62,'#ffb347',.62);this.fx.ring(s.x1,s.y1,s.rad*.4,c,.62);this.fx.puff(s.x1,s.y1,'rgba(255,240,210,.9)',5,60,6);
    this.shake=Math.max(this.shake,.05+s.tier*.015);if(this.T-this.sT>.1){this.sT=this.T;sfx.gulp(-14)}
    for(const e of this.enemies){const dx=e.x-s.x1,dy=e.y-e.r*.7-s.y1;const d2=dx*dx+dy*dy;if(d2<=(s.rad+e.r*.5)**2){if(e.kind==='runner'&&!e.sh&&this.T-(e.nt||-9)>1.3){e.nt=this.T;this.fx.text(e.x,e.y-e.r*2.7,'Too quick!','#ffd9a8',12,.6)}this.hit(e,Math.max(1,Math.round(s.dmg*(e.kind==='runner'?RDG:e.kind==='boss'?BSP:d2<=(26*SX+e.r*.5)**2?1:SPLASH))),true)}}}}
  this.shots=this.shots.filter(s=>!s.dead);this.shells=this.shells.filter(s=>!s.dead);this.enemies=this.enemies.filter(e=>!e.dead);
  this.syncDock()},
 finish(){const D=this.def,win=this.phase==='won',stars=this.deep<.6?3:this.deep<.84?2:1;
  if(this.arc){AP.arcade.end(win,win?80+stars*30+Math.min(30,Math.floor(this.coins/2)):0);return}
  if(win){store.set(this.lk(),this.level+1);const L=this.level;this.level++;
   modal({title:'Line held!',stars,text:`Level ${L} cleared: ${this.kills} gloops popped with ${this.merges} merge${this.merges===1?"":"s"}. Your best defender reached tier ${this.topTier}.`,btns:[{t:'Next level',p:1,f:()=>this.setup()},{t:'Menu',f:()=>location.hash=''}]})}
  else{const tip={runner:'A runner slipped through. Lobber blasts barely clip them: keep a Zapper in every lane when the fast ones come.',tank:'Armour shrugs off low tiers. Merge up and park your strongest defender in front of it.',bub:'Zappers only chip a bubble shield; a Lobber blast cracks it fast. Slide a Lobber into that lane or the one beside it.',boss:'The Gloop King shrugs off blasts. Stack your highest Zappers in his lane early.',grunt:'Too many got through one lane. Drag your strongest defender to wherever the crowd is.'}[this.lostKind]||'';
   modal({title:'They crossed the line',text:`You held until wave ${this.wi+1} of ${D.nW}. ${tip}`,btns:[{t:'Try again',p:1,f:()=>this.setup()},{t:'Menu',f:()=>location.hash=''}]})}},
 slotAt(p){const c=Math.floor((p.x-GX)/CW),r=Math.floor((p.y-GY)/CH);return c<0||c>=COLS||r<0||r>=ROWS?-1:c+r*COLS},
 down(p){this.ptr=p;if(this.phase!=='play')return;const s=this.slotAt(p);if(s<0)return;const u=this.units[s];if(!u){if(this.blocked[s])sfx.nope();return}this.drag={from:s,dx:slotX(s)-p.x,dy:slotY(s)-p.y,t:0};sfx.pop(2)},
 move(p){this.ptr=p},
 up(){const d=this.drag;if(!d)return;this.drag=null;const u=this.units[d.from];if(!u)return;const p=this.ptr,px=p.x+d.dx,py=p.y+d.dy-10;let b=this.slotAt({x:px,y:py+6});if(b<0)b=this.slotAt(p);
  const r=b>=0?this.act(d.from,b):null,at=r?b:d.from,w=r==='swap'?this.units[b]:r==='merge'?null:this.units[at];if(w){w.ox=px-slotX(at);w.oy=py-slotY(at)}
  if(!r&&b>=0&&b!==d.from)sfx.nope()},
 key(k,on){if(on&&(k===' '||k==='r'||k==='R'||k==='Enter')){this.recruit();return true}},
 draw(g){ensureArt();const T=this.T,D=this.def;g.save();
  if(this.shake>0){const a=Math.min(1,this.shake*4)*5;g.translate(Math.sin(T*70)*a,Math.cos(T*83)*a*.7)}
  g.fillStyle='#2f3b66';g.fillRect(-10,-10,LW+20,LH+20);blit(g,bg(),0,0);
  /* lane danger glow */
  const dng=new Array(COLS).fill(0);for(const e of this.enemies){const p=(e.y-TOP)/(LINE-TOP);if(p>dng[e.lane])dng[e.lane]=p}
  for(let c=0;c<COLS;c++){const d=clamp((dng[c]-.6)/.36,0,1);if(d>0){const x=GX+c*CW,gr=g.createLinearGradient(0,LINE-190,0,LINE);gr.addColorStop(0,'rgba(255,71,87,0)');gr.addColorStop(1,`rgba(255,71,87,${(.2+.25*d)*(.75+.25*Math.sin(T*10))})`);g.fillStyle=gr;g.fillRect(x,LINE-190,CW,183);
    if(d>.45)label(g,'!',laneX(c),LINE-22+Math.sin(T*10)*2,22,'#fff','#ff4757',5)}}
  /* slots */
  const dr=this.drag,du=dr&&this.units[dr.from];let hov=-1;if(du)hov=this.slotAt({x:this.ptr.x+dr.dx,y:this.ptr.y+dr.dy-4});
  for(let i=0;i<NS;i++){const x=slotX(i),y=slotY(i);if(this.blocked[i]){blit(g,CRATE,x,y+2);continue}
   if(du&&i!==dr.from){const v=this.units[i],match=v&&v.type===du.type&&v.tier===du.tier&&du.tier<MAXT;
    if(match){const q=.5+.5*Math.sin(T*9);g.strokeStyle=`rgba(255,226,122,${.6+.4*q})`;g.lineWidth=4;rr(g,x-31*SX-q*2,y-28*SY-q*2,62*SX+q*4,54*SY+q*4,13);g.stroke();g.fillStyle='rgba(255,226,122,.25)';g.fill()}
    if(i===hov){g.fillStyle=match?'rgba(255,255,255,.4)':'rgba(255,255,255,.22)';rr(g,x-31*SX,y-28*SY,62*SX,54*SY,13);g.fill()}}}
  /* shadows + units behind enemies' feet are irrelevant: the two zones never overlap */
  /* banner */
  if(this.ban){const b=this.ban,u=b.t/2.3,sl=u<.14?1-u/.14:u>.86?(u-.86)/.14:0,x=200+(u<.5?-1:1)*sl*sl*420,y=236;g.save();g.translate(x,y);g.rotate(-.035);
   g.fillStyle='rgba(30,20,50,.28)';rr(g,-150,-25,300,b.sub?72:56,16);g.fill();g.fillStyle=b.boss?'#ff3b4e':'#2f3b66';rr(g,-150,-31,300,b.sub?72:56,16);g.fill();g.strokeStyle='#fff';g.lineWidth=3;rr(g,-144,-25,288,b.sub?60:44,12);g.stroke();
   label(g,b.txt.toUpperCase(),0,-2,30,'#fff',INK,5);if(b.sub)label(g,b.sub,0,24,13.5,'#ffe9a8',INK,0);g.restore()}
  const es=this.enemies.slice().sort((a,b)=>a.y-b.y);for(const e of es)drawEnemy(g,e,T);
  /* the gate's lintel hangs in front, so gloops ooze out from under it and never sit beneath the HUD */
  g.fillStyle='#eadfc9';g.fillRect(-10,-10,LW+20,LINT+4);g.fillStyle='#f4ecd9';g.fillRect(-10,LINT-12,LW+20,5);g.fillStyle='#a88f63';g.fillRect(-10,LINT-6,LW+20,6);g.fillStyle='rgba(60,40,20,.22)';g.fillRect(-10,LINT,LW+20,5);
  for(const s of this.shots){const c=TIER[s.tier-1],w=5+s.tier*1.1,h=15+s.tier*2;g.fillStyle='rgba(255,255,255,.35)';rr(g,s.x-w/2,s.y+h*.5,w,h*.9,w/2);g.fill();g.fillStyle=INK;rr(g,s.x-w/2-2,s.y-h/2-2,w+4,h+4,w/2+2);g.fill();g.fillStyle=c;rr(g,s.x-w/2,s.y-h/2,w,h,w/2);g.fill();g.fillStyle='#fff';rr(g,s.x-w/4,s.y-h/2+2,w/2,h*.5,w/4);g.fill()}
  for(let i=0;i<NS;i++){const u=this.units[i];if(!u||(du&&i===dr.from))continue;const x=slotX(i)+u.ox,y=slotY(i)+u.oy;
   g.fillStyle='rgba(30,22,60,.3)';ell(g,slotX(i),slotY(i)+22*SY,22*US,6);const yo=BIG?-3:0;
   if(u.born>0){const q=u.born/.32;g.globalAlpha=1-q*.6;drawUnit(g,u,x,y+yo-q*q*90,US,T);g.globalAlpha=1}else{if(u.arm>0)g.globalAlpha=.72;drawUnit(g,u,x,y+yo,US,T);g.globalAlpha=1}
   badge(g,slotX(i)+22*SX,slotY(i)+18*SY,u.tier)}
  if(du){const i=dr.from;g.globalAlpha=.3;drawUnit(g,du,slotX(i),slotY(i)+(BIG?-3:0),US,T);g.globalAlpha=1}
  for(const s of this.shells){const q=s.t/s.T,x=lerp(s.x0,s.x1,q),gy=lerp(s.y0,s.y1,q),hh=Math.sin(q*Math.PI)*70,r=6+s.tier*1.2+Math.sin(q*Math.PI)*3;
   g.fillStyle='rgba(60,40,20,.22)';ell(g,x,gy+6,r*.9,r*.35);g.fillStyle=INK;dot(g,x,gy-hh,r+2);g.fillStyle='#4a5578';dot(g,x,gy-hh,r);g.fillStyle=TIER[s.tier-1];g.fillRect(x-r*.9,gy-hh-r*.25,r*1.8,r*.5);g.fillStyle='rgba(255,255,255,.6)';dot(g,x-r*.35,gy-hh-r*.4,r*.25);
   if(q>.45){g.strokeStyle=`rgba(255,120,60,${(q-.45)*1.2})`;g.lineWidth=2.5;g.setLineDash([6,6]);g.beginPath();g.ellipse(s.x1,s.y1,s.rad*.62,s.rad*.38,0,0,TAU);g.stroke();g.setLineDash([])}}
  /* own flash particles, then the shared ones */
  for(const p of this.fx.p)if(p.k==='flash'){const u=p.t/p.life;g.fillStyle=(p.c||'rgba(255,255,255,')+(1-u)*.85+')';dot(g,p.x,p.y,p.size*(.5+u*.9))}
  this.fx.draw(g);
  for(const c of this.cf){if(c.t<0)continue;const u=c.t/c.d,e=u*u,a=1-e,x=a*a*c.sx+2*a*e*c.mx+e*e*CNT.x,y=a*a*c.sy+2*a*e*c.my+e*e*CNT.y;coin(g,x,y,6.5-u*1.5)}
  /* bottom strip: coins left, wave dots right */
  const cb=1+this.cbump*.22;g.save();g.translate(CNT.x,CNT.y);g.fillStyle='rgba(20,14,40,.45)';rr(g,-40,-17,104,34,17);g.fill();g.scale(cb,cb);coin(g,-22,0,12);g.restore();
  label(g,String(this.coins),CNT.x+26,CNT.y+1.5,20*(1+this.cbump*.15),this.coins>=this.price?'#fff':'#ffd0d0',INK,4);
  if(D){const n=D.nW,sp=n>5?11:17,dr0=n>5?5.4:7,ds=n>5?.75:1,x0=LW-22-(n-1)*sp;for(let i=0;i<n;i++){const x=x0+i*sp,done=i<this.wi||this.phase==='won',cur=i===this.wi&&this.phase==='play',bs=D.waves[i].boss;g.fillStyle='rgba(20,14,40,.5)';dot(g,x,731,dr0);g.fillStyle=done?'#57e389':cur?'#ffc312':bs?'#7a3350':'#5a6699';dot(g,x,731,(cur?5.2+Math.sin(T*6):4.6)*ds);if(bs&&!done){g.fillStyle='#ff4757';dot(g,x,731,2)}}
   label(g,'WAVES',x0+(n-1)*sp/2,714,9.5,'rgba(255,255,255,.6)',INK,0)}
  /* first-level coaching */
  if(D&&D.L===1&&!this.arc&&this.phase==='play'){
   const ta=BIG?2:1,tb=BIG?4:3;if(!this.merges&&this.units[ta]&&this.units[tb]&&!dr){const q=(T*.7)%1,e=q<.2?0:q>.8?1:(q-.2)/.6,x=lerp(slotX(ta),slotX(tb),e*e*(3-2*e)),y=slotY(ta)+14*SY;g.globalAlpha=q>.88?(1-q)/.12:Math.min(1,q/.1);g.fillStyle=INK;dot(g,x,y,13);g.fillStyle='#fff';dot(g,x,y,10.5);g.fillStyle='rgba(255,255,255,.4)';dot(g,x,y,17);g.globalAlpha=1;
    tip(g,'Drag one onto its twin to merge')}
   else if(this.merges&&!this.recs){const can=this.coins>=this.price;tip(g,can?'Tap the '+UT[this.next].name+' button to recruit one':'Pop gloops to earn coins');if(can)arrow(g,200,688,T)}
   else if(this.recs&&!this.moves&&this.wi<2)tip(g,'They only shoot up their own lane: drag to move',340)}
  /* an arcade round has no tutorial level in front of it, so say the two verbs once */
  if(this.arc&&this.phase==='play'&&!dr&&!this.merges&&!this.moves&&!this.recs&&T<10)tip(g,'Drag twins to merge \u00b7 tap the button to recruit',340);
  /* early levels: point at a lane nobody is guarding */
  if(D&&D.L<=2&&!this.arc&&this.phase==='play'&&!dr&&(D.L>1||(this.merges&&this.recs))){let bad=-1,by=TOP+(LINE-TOP)*.3;for(const e of this.enemies){if(e.y>by&&!this.units.some((u,i)=>u&&i%COLS===e.lane)){bad=e.lane;by=e.y}}
   if(bad>=0){const x=laneX(bad),y=slotY(bad),q=.5+.5*Math.sin(T*8);g.strokeStyle=`rgba(255,226,122,${.55+.45*q})`;g.lineWidth=4;rr(g,x-31*SX-q*2,y-28*SY-q*2,62*SX+q*4,54*SY+q*4,13);g.stroke();arrow(g,x,y-6,T);tip(g,'Nobody guards that lane! Drag a defender here',340)}}
  if(du){const x=this.ptr.x+dr.dx,y=this.ptr.y+dr.dy-10;g.fillStyle='rgba(30,22,60,.3)';ell(g,x,y+30*US,24*US,7);drawUnit(g,du,x,y,1.18*US,T);badge(g,x+26*US,y+18*US,du.tier)}
  g.restore();
  if(this.phase==='lost'){const a=clamp(1-this.endT/1.15,0,1);g.fillStyle=`rgba(255,40,60,${.3*a})`;g.fillRect(0,0,LW,LH)}},
 art(g,t){ensureArt();g.save();g.beginPath();g.rect(0,0,320,180);g.clip();
  for(let c=0;c<5;c++){g.fillStyle=c%2?'#f3dfb8':'#f8e8c8';g.fillRect(c*64,0,64,112)}
  g.fillStyle='#55649c';g.fillRect(0,112,320,68);
  for(let c=0;c<5;c++){g.fillStyle='#6878b3';rr(g,c*64+5,121,54,52,12);g.fill();g.fillStyle='#7384c0';rr(g,c*64+9,124,46,42,9);g.fill()}
  g.save();g.beginPath();g.rect(0,107,320,10);g.clip();g.fillStyle='#ff4757';g.fillRect(0,107,320,10);g.fillStyle='#fff';for(let x=-10;x<330;x+=20){g.beginPath();g.moveTo(x,117);g.lineTo(x+7,107);g.lineTo(x+16,107);g.lineTo(x+9,117);g.fill()}g.restore();
  const u=(t%3.6)/3.6,sl=clamp((u-.3)/.14,0,1),merged=u>=.44,pop=merged?clamp(1-(u-.44)/.12,0,1):0,E=(kind,lane,y,hp,r,sh)=>drawEnemy(g,{kind,lane,x:lane*64+32,y,hp,max:10,sh:sh||0,shMax:sh?10:0,r,flash:0,tink:0,age:9,ph:lane},t);
  E('grunt',0,40+u*40,10,13);E('runner',3,(20+t*40)%130-10,10,10);E('tank',4,58+u*16,7,15);E('bub',1,30+u*30,10,12,8);
  const ey=22+u*70,hp=merged?Math.max(0,10-(u-.44)*26):10-u*5;if(hp>0)E('grunt',2,ey,hp,14);else{const q=clamp((u-.83)/.12,0,1);if(q<1)for(let i=0;i<6;i++){const a=i*1.05+.3;coin(g,160+Math.cos(a)*q*34,ey-10+Math.sin(a)*q*30-q*14,5*(1-q*.4))}}
  const U=(type,tier,x,y,p)=>{drawUnit(g,{type,tier,pop:p||0,rec:Math.max(0,Math.sin(t*(type?5:13)+x)),ph:x},x,y,.8,t);badge(g,x+18,y+17,tier)};
  U(1,2,32,146);U(0,1,288,146);
  if(!merged){U(0,2,lerp(224,160,sl*sl*(3-2*sl)),146);U(0,2,160,146)}
  else{if(pop>0){g.fillStyle=`rgba(255,255,255,${pop*.8})`;dot(g,160,146,26+(1-pop)*26);g.strokeStyle=`rgba(46,134,255,${pop})`;g.lineWidth=4;g.beginPath();g.arc(160,146,30+(1-pop)*30,0,TAU);g.stroke()}U(0,3,160,146,pop*.999)}
  const by=118-((t*150)%100),bc=merged?TIER[2]:TIER[1];if(hp>0&&by>ey){g.fillStyle=INK;rr(g,156,by-8,8,16,4);g.fill();g.fillStyle=bc;rr(g,157.5,by-6.5,5,13,2.5);g.fill()}
  g.restore()}
};
AP.register('merge',Game,{big:true,title:'Urge to Merge',blurb:'Gloops ooze down five lanes; your defenders shoot up theirs. Drag two identical defenders together to merge a harder-hitting tier, drag to an empty slot to change lane, and recruit more with the coins from every pop. Hold the line through every wave.'});
if(typeof module!=='undefined')module.exports={SALT,BSALT,BK,Game,levelDef,levelDefBig,EK,UT,dmgOf,priceOf,geom,geomNow:()=>({COLS,ROWS,NS,TOP,LINE}),consts:{COLS,ROWS,NS,TOP,LINE}};
})();
