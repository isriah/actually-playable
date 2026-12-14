'use strict';
/* FROST HAUL: steer a little plow through deep snow, stack logs on its back, feed the fire and thaw out the stranded. */
(()=>{
const{$,LW,LH,TAU,COL,rnd,rand,clamp,lerp,smooth,shuffle,store,shade,rr,dot,ell,label,sprite,blit,sfx,FX,toast,modal,hud,setSub,setPill,dock}=AP;
const CELL=10,Z=1.22,CY=420;          /* snow canvas scale, grid cell, camera zoom, plow's screen row */
const BASE=150,TURN=4.4,SAFE=6,CAP=14,LOGH=8; /* speed, turn rate, safe stack, max stack, heat per log */
const BIGDRAIN=.85;
const VC=['#ff5d5d','#ffb21c','#a55eea','#2ed573','#ff7fb5','#2e86ff'];
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));

/* ---------- sprites ---------- */
const S={};
S.plow=sprite(64,60,30,30,g=>{
 /* tracks */
 for(const s of[-1,1]){g.fillStyle='#2a3344';rr(g,-19,s*12-4.5,34,9,4);g.fill();g.fillStyle='#465269';for(let x=-17;x<14;x+=4)g.fillRect(x,s*12-4.5,1.6,9);g.fillStyle='rgba(255,255,255,.12)';g.fillRect(-17,s*12-4.5,30,1.6)}
 /* chassis */
 let gr=g.createLinearGradient(0,-10,0,10);gr.addColorStop(0,'#35c3d6');gr.addColorStop(1,'#1688a0');g.fillStyle=gr;rr(g,-18,-9.5,33,19,4);g.fill();
 /* flatbed */
 g.fillStyle='#8a5a30';rr(g,-19,-10,17,20,2.5);g.fill();g.fillStyle='#c98f52';for(let y=-8.5;y<8;y+=4.2)g.fillRect(-18,y,15,3.2);g.fillStyle='#6d4524';g.fillRect(-19,-10,1.8,20);g.fillRect(-4,-10,1.8,20);
 /* hood + cab */
 gr=g.createLinearGradient(0,-8,0,8);gr.addColorStop(0,'#ffa34d');gr.addColorStop(1,'#f0702a');g.fillStyle=gr;rr(g,-1,-8.5,15,17,3.5);g.fill();
 g.fillStyle='#bfeaff';rr(g,7.5,-6.5,4.5,13,1.8);g.fill();g.fillStyle='rgba(255,255,255,.7)';g.fillRect(8.4,-5.5,1.2,5);
 g.fillStyle='#ffb86b';rr(g,0.5,-6.5,6.5,13,2.5);g.fill();g.fillStyle='#ff4757';dot(g,3.6,0,2.3);g.fillStyle='#ffd0d4';dot(g,3,-.6,.9);
 /* blade arms + blade */
 g.strokeStyle='#5b6679';g.lineWidth=3;g.lineCap='round';g.beginPath();g.moveTo(13,-6);g.lineTo(21,-9);g.moveTo(13,6);g.lineTo(21,9);g.stroke();
 g.fillStyle='#ffe38a';dot(g,14.5,-6.5,1.8);dot(g,14.5,6.5,1.8);
 const blade=()=>{g.beginPath();g.moveTo(19,-25);g.quadraticCurveTo(30,0,19,25);g.lineTo(23.5,25.5);g.quadraticCurveTo(35.5,0,23.5,-25.5);g.closePath()};
 gr=g.createLinearGradient(18,0,33,0);gr.addColorStop(0,'#c98a12');gr.addColorStop(.45,'#ffd23f');gr.addColorStop(1,'#fff0a8');g.fillStyle=gr;blade();g.fill();
 g.save();blade();g.clip();g.fillStyle='rgba(60,40,0,.28)';for(let y=-26;y<28;y+=9){g.beginPath();g.moveTo(16,y);g.lineTo(36,y+5);g.lineTo(36,y+9);g.lineTo(16,y+4);g.fill()}g.restore();
 g.strokeStyle='#7a5406';g.lineWidth=1.1;blade();g.stroke();
});
const logDraw=(snow)=>g=>{
 const gr=g.createLinearGradient(0,-4,0,4);gr.addColorStop(0,'#c58a55');gr.addColorStop(.45,'#9a6235');gr.addColorStop(1,'#6a3f1f');g.fillStyle=gr;rr(g,-13,-3.8,26,7.6,3);g.fill();
 g.strokeStyle='rgba(60,30,10,.4)';g.lineWidth=.7;g.beginPath();for(const[x,w]of[[-8,6],[-1,7],[4,5]]){g.moveTo(x,-1.2+(x&1));g.lineTo(x+w,-1.2+(x&1))}g.moveTo(-6,1.6);g.lineTo(2,1.6);g.stroke();
 for(const s of[-1,1]){g.fillStyle='#e9c48e';ell(g,s*12,0,2,3.5);g.strokeStyle='#b98a52';g.lineWidth=.6;g.beginPath();g.ellipse(s*12,0,1,1.9,0,0,TAU);g.stroke()}
 if(snow){g.fillStyle='#fff';g.beginPath();g.moveTo(-10,-3.6);g.quadraticCurveTo(-6,-6.5,-1,-4.4);g.quadraticCurveTo(4,-6.8,9,-3.6);g.quadraticCurveTo(4,-1.6,0,-2.4);g.quadraticCurveTo(-5,-1.2,-10,-3.6);g.fill()}
};
S.log=sprite(30,14,15,7,logDraw(false));S.logS=sprite(30,14,15,7,logDraw(true));
S.pine=sprite(48,76,24,66,g=>{
 g.fillStyle='rgba(50,85,135,.22)';ell(g,7,3,17,7);
 g.fillStyle='#6b4a2f';g.fillRect(-2.5,-9,5,11);g.fillStyle='#4d331e';g.fillRect(.6,-9,1.9,11);
 for(let i=0;i<3;i++){const by=-6-i*14,w=18-i*4.5,h=24;
  const gr=g.createLinearGradient(-w,0,w,0);gr.addColorStop(0,'#3a9a70');gr.addColorStop(.5,'#2b7d5c');gr.addColorStop(1,'#184f40');g.fillStyle=gr;
  g.beginPath();g.moveTo(0,by-h);g.quadraticCurveTo(w*.5,by-h*.35,w,by);g.quadraticCurveTo(0,by+5,-w,by);g.quadraticCurveTo(-w*.5,by-h*.35,0,by-h);g.fill();
  g.fillStyle='#fff';g.beginPath();g.moveTo(0,by-h-1);g.quadraticCurveTo(w*.42,by-h*.45,w*.7,by-h*.28);g.quadraticCurveTo(w*.42,by-h*.2,w*.3,by-h*.36);g.quadraticCurveTo(w*.1,by-h*.12,-w*.12,by-h*.34);g.quadraticCurveTo(-w*.4,by-h*.14,-w*.7,by-h*.28);g.quadraticCurveTo(-w*.42,by-h*.45,0,by-h-1);g.fill();
  g.fillStyle='rgba(170,205,240,.55)';g.beginPath();g.moveTo(w*.15,by-h*.5);g.quadraticCurveTo(w*.45,by-h*.4,w*.66,by-h*.28);g.quadraticCurveTo(w*.42,by-h*.24,w*.3,by-h*.36);g.fill()}
});
S.rock=sprite(40,34,20,24,g=>{
 g.fillStyle='rgba(50,85,135,.22)';ell(g,5,3,17,6.5);
 const gr=g.createLinearGradient(-14,-16,12,4);gr.addColorStop(0,'#aab4c4');gr.addColorStop(1,'#5b6578');g.fillStyle=gr;
 g.beginPath();g.moveTo(-14,3);g.lineTo(-15,-7);g.lineTo(-7,-16);g.lineTo(5,-18);g.lineTo(14,-9);g.lineTo(15,3);g.quadraticCurveTo(0,7,-14,3);g.fill();
 g.fillStyle='rgba(30,40,60,.2)';g.beginPath();g.moveTo(5,-18);g.lineTo(14,-9);g.lineTo(15,3);g.lineTo(6,4.5);g.lineTo(3,-8);g.fill();
 g.fillStyle='#fff';g.beginPath();g.moveTo(-15,-7);g.lineTo(-7,-16);g.lineTo(5,-18);g.lineTo(14,-9);g.quadraticCurveTo(8,-12,4,-9);g.quadraticCurveTo(-1,-13,-6,-8);g.quadraticCurveTo(-11,-10,-15,-7);g.fill();
});
const vilDraw=(c,arms)=>g=>{
 g.fillStyle='rgba(40,60,100,.25)';ell(g,1,1,8,3.2);
 g.fillStyle='#3a2b28';ell(g,-3.2,0,2.8,2);ell(g,3.2,0,2.8,2);
 const gr=g.createLinearGradient(-7,0,7,0);gr.addColorStop(0,shade(c,.18));gr.addColorStop(1,shade(c,-.28));g.fillStyle=gr;rr(g,-6.8,-14,13.6,14,5.5);g.fill();
 g.fillStyle=shade(c,-.3);g.fillRect(-.6,-12,1.2,11);
 if(arms){g.fillStyle=shade(c,-.12);dot(g,-7.6,-8,2.6);dot(g,7.6,-8,2.6);g.fillStyle='#fff3e0';dot(g,-8,-5.6,2);dot(g,8,-5.6,2)}
 g.fillStyle=shade(c,-.1);dot(g,0,-18.5,8);g.fillStyle='#fff3e0';dot(g,0,-18,7);g.fillStyle='#f7c9a0';dot(g,0,-17.6,5.2);
 g.fillStyle='#2a1a10';dot(g,-2,-18.2,.95);dot(g,2,-18.2,.95);g.fillStyle='rgba(255,110,120,.55)';dot(g,-3.3,-16.2,1.1);dot(g,3.3,-16.2,1.1);
 g.strokeStyle='#2a1a10';g.lineWidth=.8;g.lineCap='round';g.beginPath();g.arc(0,-16.8,1.8,.3,Math.PI-.3);g.stroke();
};
S.vil=VC.map(c=>sprite(24,34,12,28,vilDraw(c,true)));S.vilN=VC.map(c=>sprite(24,34,12,28,vilDraw(c,false)));
S.ice=sprite(48,56,24,48,g=>{
 const P=[[-18,3],[-21,-20],[-11,-40],[7,-43],[21,-27],[19,3]],path=()=>{g.beginPath();P.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.closePath()};
 g.fillStyle='rgba(50,85,135,.22)';ell(g,5,4,22,7);
 const gr=g.createLinearGradient(-18,-42,18,4);gr.addColorStop(0,'rgba(215,245,255,.8)');gr.addColorStop(.5,'rgba(125,205,250,.66)');gr.addColorStop(1,'rgba(70,150,230,.78)');g.fillStyle=gr;path();g.fill();
 g.fillStyle='rgba(255,255,255,.3)';g.beginPath();g.moveTo(-21,-20);g.lineTo(-11,-40);g.lineTo(7,-43);g.lineTo(-3,-24);g.closePath();g.fill();
 g.fillStyle='rgba(40,110,200,.22)';g.beginPath();g.moveTo(21,-27);g.lineTo(19,3);g.lineTo(8,3);g.lineTo(7,-20);g.closePath();g.fill();
 g.strokeStyle='rgba(255,255,255,.7)';g.lineWidth=1;g.beginPath();g.moveTo(-3,-24);g.lineTo(-18,3);g.moveTo(-3,-24);g.lineTo(7,-20);g.lineTo(8,3);g.moveTo(7,-20);g.lineTo(21,-27);g.stroke();
 g.strokeStyle='#fff';g.lineWidth=1.8;g.lineJoin='round';path();g.stroke();
 g.fillStyle='rgba(255,255,255,.85)';g.save();g.translate(-12,-22);g.rotate(-.45);rr(g,-1.6,-9,3.2,14,1.6);g.fill();rr(g,3,-6,2,7,1);g.fill();g.restore();
 g.fillStyle='#fff';g.beginPath();g.moveTo(-13,-37);g.quadraticCurveTo(-3,-47,8,-43.5);g.quadraticCurveTo(15,-38,19,-30);g.quadraticCurveTo(10,-36,3,-36);g.quadraticCurveTo(-6,-40,-13,-37);g.fill();
});
S.pit=sprite(84,60,42,34,g=>{
 g.fillStyle='rgba(40,20,10,.3)';ell(g,0,2,34,19);g.fillStyle='#3b2a23';ell(g,0,0,27,15);g.fillStyle='#211613';ell(g,0,1,20,10);
 for(let i=0;i<11;i++){const a=i/11*TAU+.2,x=Math.cos(a)*29,y=Math.sin(a)*16.5,r=6.4+((i*7)%3)*.7;const gr=g.createRadialGradient(x-2,y-4,1,x,y-1,r);gr.addColorStop(0,'#c9d0db');gr.addColorStop(1,'#5f6879');g.fillStyle='rgba(30,15,10,.3)';ell(g,x+1,y+2.5,r,r*.6);g.fillStyle=gr;ell(g,x,y-1,r,r*.78)}
 for(const[a,l]of[[.5,19],[-.6,19],[1.57,15]]){g.save();g.translate(0,-2);g.rotate(a);g.scale(l/13,1.1);blit(g,S.log,0,0);g.restore()}
});
S.earth=sprite(220,220,110,110,g=>{
 const gr=g.createRadialGradient(0,0,8,0,0,108);gr.addColorStop(0,'#c0744a');gr.addColorStop(.45,'#a9623f');gr.addColorStop(.78,'rgba(150,96,74,.86)');gr.addColorStop(.92,'rgba(168,160,170,.42)');gr.addColorStop(1,'rgba(180,208,236,0)');g.fillStyle=gr;dot(g,0,0,108);
 for(let i=0;i<150;i++){const a=i*2.399,r=Math.sqrt((i+.5)/150)*84,x=Math.cos(a)*r,y=Math.sin(a)*r;g.fillStyle=i%3?'rgba(70,35,20,.2)':'rgba(255,215,170,.24)';ell(g,x,y,1.3+(i%4)*.55,.9+(i%3)*.4)}
 g.strokeStyle='rgba(70,35,20,.14)';g.lineWidth=1;for(let i=0;i<14;i++){const a=i*1.9,r=24+(i*17)%52,x=Math.cos(a)*r,y=Math.sin(a)*r;g.beginPath();g.moveTo(x,y);g.lineTo(x+7,y+2.5);g.lineTo(x+10,y+7);g.stroke()}
},2);

function flame(g,x,y,s,t,seed){
 for(const[c,k,ph]of[['#ff4f26',1,0],['#ff9a2e',.74,1.3],['#ffd84a',.48,2.6],['#fff6c8',.24,3.9]]){
  const w=12*s*k,h=36*s*k*(1+.13*Math.sin(t*11+ph+seed)),tx=Math.sin(t*7+ph*2+seed)*4.5*s*k;
  g.fillStyle=c;g.beginPath();g.moveTo(x-w,y);g.bezierCurveTo(x-w*1.3,y-h*.42,x-w*.2+tx*.3,y-h*.62,x+tx,y-h);g.bezierCurveTo(x+w*.25+tx*.3,y-h*.62,x+w*1.3,y-h*.42,x+w,y);g.quadraticCurveTo(x,y+w*.55,x-w,y);g.fill()}}
function fire(g,x,y,s,t){
 if(s<=.02)return;
 g.save();g.globalCompositeOperation='lighter';const gl=g.createRadialGradient(x,y-12*s,2,x,y-12*s,60*s);gl.addColorStop(0,'rgba(255,170,60,.5)');gl.addColorStop(1,'rgba(255,120,30,0)');g.fillStyle=gl;dot(g,x,y-12*s,60*s);g.restore();
 flame(g,x-9*s,y+1,s*.58,t,2.1);flame(g,x+9.5*s,y+1,s*.52,t,4.4);flame(g,x,y+2,s,t,0)}
function bubble(g,x,y,s){
 g.save();g.translate(x,y);g.scale(s,s);g.rotate(-.06);
 g.fillStyle='rgba(30,40,80,.22)';rr(g,-23,-11,48,24,9);g.fill();
 g.fillStyle='#fff';rr(g,-24,-14,48,24,9);g.fill();g.beginPath();g.moveTo(-6,8);g.lineTo(-1,19);g.lineTo(6,8);g.fill();
 g.strokeStyle='#ff3b4e';g.lineWidth=2;rr(g,-24,-14,48,24,9);g.stroke();g.fillStyle='#fff';g.fillRect(-5,8,10,3.4);
 label(g,'HELP!',0,-1.5,14,'#ff3b4e','',0);g.restore()}
function thermo(g,heat,t,pulse){
 const x=LW-26,y0=168,y1=452,w=13,u=clamp(heat/100,0,1),fy=lerp(y1,y0,u),low=heat<25;
 g.save();if(low){const k=1+Math.sin(t*10)*.03;g.translate(x,y1);g.scale(k,k);g.translate(-x,-y1)}
 g.fillStyle='rgba(20,40,80,.22)';rr(g,x-w/2-3,y0-9,w+8,y1-y0+22,10);g.fill();dot(g,x+1,y1+15,22);
 g.fillStyle='#fff';rr(g,x-w/2-4,y0-11,w+8,y1-y0+22,10);g.fill();dot(g,x,y1+13,21);
 g.fillStyle='#22304f';rr(g,x-w/2,y0-7,w,y1-y0+14,6.5);g.fill();dot(g,x,y1+13,17);
 const c1=low?'#58b8ff':'#ff4d3d',c2=low?'#a8e0ff':'#ffb03a';
 const gr=g.createLinearGradient(0,y1,0,y0);gr.addColorStop(0,c1);gr.addColorStop(1,c2);g.fillStyle=gr;rr(g,x-w/2+2.5,fy,w-5,y1-fy+10,4);g.fill();
 g.fillStyle=c1;dot(g,x,y1+13,13*(1+pulse*.25));
 g.fillStyle='rgba(255,255,255,.35)';g.fillRect(x-w/2+3.5,fy+3,2,Math.max(0,y1-fy-2));
 g.fillStyle='rgba(255,255,255,.5)';for(let i=1;i<8;i++)g.fillRect(x+1.5,lerp(y1,y0,i/8),4,1.4);
 if(low){g.strokeStyle='#fff';g.lineWidth=1.8;g.lineCap='round';for(let i=0;i<3;i++){const a=i*Math.PI/3;g.beginPath();g.moveTo(x-Math.cos(a)*7,y1+13-Math.sin(a)*7);g.lineTo(x+Math.cos(a)*7,y1+13+Math.sin(a)*7);g.stroke()}}
 else flame(g,x,y1+20,.36,t,1);
 /* sliding temperature tag */
 const deg=Math.round(-45+heat*.65);g.fillStyle='rgba(20,40,80,.22)';rr(g,x-51,fy-9,36,21,7);g.fill();
 g.fillStyle=low?'#2e86ff':'#ff6a3d';rr(g,x-52,fy-11,36,21,7);g.fill();g.beginPath();g.moveTo(x-17,fy-5);g.lineTo(x-10,fy);g.lineTo(x-17,fy+5);g.fill();
 label(g,deg+'°',x-34,fy,13,'#fff','',0);g.restore()}

const Plow={
 bestLine(){const s=store.get('plowStars',0);return s?`Best ${'★'.repeat(s)}${'☆'.repeat(3-s)}`:''},
 lk(){return AP.lvKey?AP.lvKey('plow'):'plowLevel'},
 begin(arc){this.arc=arc||null;this.big=!arc&&!!(AP.big&&AP.big());this.level=arc?Math.min(arc.level*2-1,15):store.get(this.lk(),1);this.setup()},
 mk(w,h,s){const c=document.createElement('canvas');c.width=Math.ceil(w*s);c.height=Math.ceil(h*s);const g=c.getContext('2d');g.scale(s,s);return g},
 setup(){
  /* difficulty dials: map size, people, drain, starting heat, thick ice (4+), cold snaps (6+), deep drifts (8+), fewer handy log piles */
  const L=this.level,Ls=Math.min(L,20),k=this.arc?Math.min(Ls,8):Ls<=12?Ls:12+(Ls-12)*.5,B=!!this.big,M=B?1.38:1,SS=this.SS=B?1:1.5,WW=this.WW=Math.round((900+k*13)*M),WH=this.WH=Math.round((1340+k*32)*M); /* Big mode: about twice the field, more people, logs and hazards */
  this.snapEvery=L>=6?Math.max(17,30-(Ls-6)*.95):0;this.snapT=this.snapEvery*.8;this.snap=0;this.snapMul=1.3+(Ls-6)*.035;this.snapWarn=false;this.deepT=0;this.deepHit=0;
  this.t=0;this.over=false;this.home=-1;this.dead=0;this.won=0;this.joy=null;this.keys={};this.intro=1.8;this.banner=0;this.bannerTxt='';
  this.fx=new FX();this.fxS=new FX();this.fly=[];this.flare=0;this.pulse=0;this.freshT=0;this.dropT=0;this.fullT=0;this.warnT=0;this.sprayT=0;this.delivered=0;this.crackT=0;
  this.heat=Math.max(52,72-5*(L-1));this.drain=(B?BIGDRAIN:1)*(.95+.24*Math.min(L-1,4)+.006*Math.max(0,Ls-5)+.008*Math.min(Math.max(0,L-20),15));
  const F=this.F={x:WW/2,y:WH/2};
  this.wr=62+this.heat*1.25;this.meltR=0;
  /* --- snow + ground layers --- */
  const gT=this.gT=this.mk(WW,WH,SS),gS=this.gS=this.mk(WW,WH,SS),gG=this.gG=this.mk(WW,WH,1);
  gT.fillStyle='#e7f0fb';gT.fillRect(0,0,WW,WH);
  for(let i=0;i<340*M*M;i++){const x=rand(0,WW),y=rand(0,WH),r=rand(22,70),w=i%3===0;const gr=gT.createRadialGradient(x,y,0,x,y,r);gr.addColorStop(0,w?'rgba(255,255,255,.75)':'rgba(190,214,242,.42)');gr.addColorStop(1,w?'rgba(255,255,255,0)':'rgba(190,214,242,0)');gT.fillStyle=gr;gT.beginPath();gT.ellipse(x,y,r*1.5,r*.7,rand(-.3,.3),0,TAU);gT.fill()}
  gT.fillStyle='rgba(255,255,255,.9)';for(let i=0;i<900*M*M;i++)gT.fillRect(rand(0,WW),rand(0,WH),1.2,1.2);
  gT.strokeStyle='rgba(160,195,235,.3)';gT.lineWidth=1.4;gT.lineCap='round';for(let i=0;i<110*M*M;i++){const x=rand(0,WW),y=rand(0,WH),w=rand(14,40);gT.beginPath();gT.moveTo(x,y);gT.quadraticCurveTo(x+w/2,y-rand(3,7),x+w,y);gT.stroke()}
  const sg=gS.createLinearGradient(0,0,0,WH);sg.addColorStop(0,'#6d9dd2');sg.addColorStop(1,'#5f90c8');gS.fillStyle=sg;gS.fillRect(0,0,WW,WH);
  gG.fillStyle='#a9c8e8';gG.fillRect(0,0,WW,WH);
  for(let i=0;i<260*M*M;i++){gG.fillStyle=i%2?'rgba(255,255,255,.22)':'rgba(120,160,210,.25)';gG.beginPath();gG.ellipse(rand(0,WW),rand(0,WH),rand(10,40),rand(3,9),rand(-.4,.4),0,TAU);gG.fill()}
  this.cols=Math.ceil(WW/CELL);this.rows=Math.ceil(WH/CELL);this.grid=new Uint8Array(this.cols*this.rows);
  this.melt(this.wr);
  /* --- player --- */
  const p=this.p={x:F.x,y:F.y+84,a:Math.PI/2,v:0,snow:1,tip:0,om:0,stack:[],bob:0};p.lx=p.x;p.ly=p.y;p.px=p.x;p.py=p.y;p.trail=[{x:p.x,y:p.y}];this.told=false;
  this.cam={x:p.x,y:p.y};
  /* --- stranded folk --- */
  const nV0=L<3?3:L<5?4:L<9?5:L<14?6:7,nV=this.arc?Math.min(nV0,4):B?Math.round(nV0*1.6):nV0,a0=rand(0,TAU),thick=L<4?0:Math.min(B?8:5,nV-1,Math.round((1+Math.floor((L-4)/3))*(B?1.6:1))),near=lerp(.9,1,Math.min(1,(L-1)/6));
  this.vils=[];
  for(let i=0;i<nV;i++){const a=a0+(i+rand(-.25,.25))/nV*TAU,u=lerp(B?.45:.62,1,(i%3)/2*.6+rand(0,.4));
   const x=F.x+Math.cos(a)*(WW/2-105)*u*near,y=F.y+Math.sin(a)*(WH/2-125)*u*near,hp=i<thick?2.2:1;
   this.vils.push({x,y,c:(i+rnd(0,5))%6,hp,max:hp,st:0,shake:0,slot:i,ph:rand(0,TAU),bob:0})}
  /* --- obstacles --- */
  this.obs=[];this.deco=[];
  const free=(x,y,d)=>Math.hypot(x-F.x,y-F.y)>170&&this.vils.every(v=>Math.hypot(x-v.x,y-v.y)>d)&&this.obs.every(o=>Math.hypot(x-o.x,y-o.y)>d);
  for(let i=0,tr=0;i<(14+Ls*2)*(B?1.9:1)&&tr<900;tr++){const x=rand(100,WW-100),y=rand(100,WH-100);if(!free(x,y,58))continue;const pine=i%3!==0;this.obs.push({x,y,r:pine?9:14,k:pine?'pine':'rock',sc:pine?rand(.9,1.25):rand(.85,1.2)});i++}
  for(let x=18;x<WW;x+=rand(26,40))for(const yy of[rand(8,46),rand(52,74),WH-rand(4,30),WH-rand(40,62)])this.deco.push({x:x+rand(-8,8),y:yy,sc:rand(.95,1.4)});
  for(let y=80;y<WH-60;y+=rand(24,36))for(const xx of[rand(6,34),rand(40,62),WW-rand(6,34),WW-rand(40,62)])this.deco.push({x:xx,y:y+rand(-8,8),sc:rand(.95,1.4)});
  /* --- logs: neat timber stacks and loose scatters --- */
  this.logs=[];
  const pile=(x,y)=>{const n=rnd(4,7),neat=Math.random()<.5,a=rand(0,Math.PI);for(let j=0;j<n;j++){const lx=neat?x+Math.cos(a+Math.PI/2)*(j-(n-1)/2)*9:x+rand(-26,26),ly=neat?y+Math.sin(a+Math.PI/2)*(j-(n-1)/2)*9:y+rand(-22,22);this.logs.push({x:lx,y:ly,rot:neat?a+rand(-.06,.06):rand(0,Math.PI),z:0,vz:0,cd:0,snow:true})}};
  for(let i=0,nn=(L<3?3:L<5?2:L<9?1:0)+(B?1:0);i<nn;i++){const a=a0+1+i*TAU/nn+rand(-.3,.3),d=rand(215,265);pile(F.x+Math.cos(a)*d,F.y+Math.sin(a)*d*1.1)}
  for(let i=0,tr=0;i<(B?19:10)&&tr<700;tr++){const x=rand(110,WW-110),y=rand(110,WH-110);if(Math.hypot(x-F.x,y-F.y)<300||!free(x,y,60))continue;pile(x,y);i++}
  this.logs=this.logs.filter(l=>this.obs.every(o=>Math.hypot(l.x-o.x,l.y-o.y)>o.r+16));
  /* --- deep drifts: heavy snow that bogs the plow down --- */
  for(let i=0,tr=0,nd=L>=8?Math.round(Math.min(10,2+(Ls-8)*.7)*(B?1.8:1)):0;i<nd&&tr<300;tr++){const x=rand(130,WW-130),y=rand(130,WH-130),r=rand(55,85);if(Math.hypot(x-F.x,y-F.y)<r+215)continue;i++;
   for(let j=0;j<9;j++){const a=j/9*TAU,q=j?r*.55:0,bx=x+Math.cos(a)*q,by=y+Math.sin(a)*q*.8,br=r*(j?.52:.8);const gr=gT.createRadialGradient(bx-br*.25,by-br*.35,br*.1,bx,by,br);gr.addColorStop(0,'#ffffff');gr.addColorStop(.55,'rgba(214,230,250,.96)');gr.addColorStop(1,'rgba(150,186,232,.9)');gT.fillStyle=gr;gT.beginPath();gT.ellipse(bx,by,br,br*.82,0,0,TAU);gT.fill()}
   gT.strokeStyle='rgba(110,150,210,.5)';gT.lineWidth=1.6;for(let j=0;j<7;j++){const bx=x+rand(-r*.6,r*.6),by=y+rand(-r*.5,r*.5);gT.beginPath();gT.moveTo(bx-9,by);gT.quadraticCurveTo(bx,by-8,bx+9,by);gT.stroke()}
   const c0=Math.max(0,Math.floor((x-r)/CELL)),c1=Math.min(this.cols-1,Math.floor((x+r)/CELL)),r0=Math.max(0,Math.floor((y-r)/CELL)),r1=Math.min(this.rows-1,Math.floor((y+r)/CELL));
   for(let j=r0;j<=r1;j++)for(let q=c0;q<=c1;q++)if(((q+.5)*CELL-x)**2+(((j+.5)*CELL-y)/.85)**2<r*r&&!this.grid[j*this.cols+q])this.grid[j*this.cols+q]=2}
  hud('Frost Haul','Level '+L,`0/${nV} saved`);dock(null);
  if(L===1&&!this.arc)toast('Drag to steer. Haul logs to the fire!');
 },
 /* carve snow away at a spot; returns how many grid cells were fresh snow */
 clear(x,y,r,ridge){
  for(const c of[this.gT,this.gS]){c.globalCompositeOperation='destination-out';c.beginPath();c.arc(x,y,r,0,TAU);c.fill();c.globalCompositeOperation='source-over'}
  if(ridge){const c=this.gT;c.globalCompositeOperation='source-atop';c.strokeStyle='rgba(255,255,255,.55)';c.lineWidth=6;c.beginPath();c.arc(x,y,r+3,0,TAU);c.stroke();c.strokeStyle='rgba(120,165,220,.09)';c.lineWidth=3;c.beginPath();c.arc(x,y,r+8,0,TAU);c.stroke();c.globalCompositeOperation='source-over'}
  return this.mark(x,y,r)},
 mark(x,y,r){let n=0;const c0=Math.max(0,Math.floor((x-r)/CELL)),c1=Math.min(this.cols-1,Math.floor((x+r)/CELL)),r0=Math.max(0,Math.floor((y-r)/CELL)),r1=Math.min(this.rows-1,Math.floor((y+r)/CELL));
  for(let j=r0;j<=r1;j++)for(let i=c0;i<=c1;i++){const dx=(i+.5)*CELL-x,dy=(j+.5)*CELL-y;if(dx*dx+dy*dy<=r*r){const q=j*this.cols+i;if(this.grid[q]!==1){if(this.grid[q]===2)this.deepHit++;this.grid[q]=1;n++}}}return n},
 melt(r){if(r<this.meltR+2.5)return;this.meltR=r;const F=this.F;
  for(const c of[this.gT,this.gS]){c.globalCompositeOperation='destination-out';c.beginPath();for(let i=0;i<=40;i++){const a=i/40*TAU,q=r*(1+.045*Math.sin(i*TAU/40*5+1)+.035*Math.sin(i*TAU/40*9+2.2));i?c.lineTo(F.x+Math.cos(a)*q,F.y+Math.sin(a)*q):c.moveTo(F.x+Math.cos(a)*q,F.y+Math.sin(a)*q)}c.fill();c.globalCompositeOperation='source-over'}
  this.mark(F.x,F.y,r)},
 key(k,on){const m={ArrowLeft:'l',a:'l',A:'l',ArrowRight:'r',d:'r',D:'r',ArrowUp:'u',w:'u',W:'u',ArrowDown:'d',s:'d',S:'d'}[k];if(!m)return false;this.keys[m]=on;return true},
 down(p){if(!this.over)this.joy={sx:p.x,sy:p.y,x:p.x,y:p.y}},
 move(p){if(this.joy){this.joy.x=p.x;this.joy.y=p.y}},
 up(){this.joy=null},
 bed(){const p=this.p;return{x:p.x-Math.cos(p.a)*10,y:p.y-Math.sin(p.a)*10}},
 update(dt){
  const p=this.p,F=this.F,st=p.stack;this.t+=dt;
  if(this.intro>0)this.intro-=dt;if(this.banner>0)this.banner-=dt;if(this.flare>0)this.flare-=dt*1.6;if(this.pulse>0)this.pulse-=dt*4;
  if(this.freshT>0)this.freshT-=dt;if(this.deepT>0)this.deepT-=dt;if(this.fullT>0)this.fullT-=dt;if(this.warnT>0)this.warnT-=dt;
  /* ---- steering ---- */
  let ix=0,iy=0,pw=1,m=0;
  if(!this.over){const k=this.keys;if(k.l)ix--;if(k.r)ix++;if(k.u)iy--;if(k.d)iy++;m=Math.hypot(ix,iy);
   if(this.joy){const j=this.joy;ix=j.x-j.sx;iy=j.y-j.sy;m=Math.hypot(ix,iy);pw=Math.min(1,m/32);if(m<4)m=0}}
  const n=st.length,load=1-.036*n;let tv=0,om=0;
  if(m&&dt>0){const d=wrap(Math.atan2(iy,ix)-p.a),mt=TURN*dt,s=clamp(d,-mt,mt);p.a+=s;om=s/dt;tv=BASE*pw*load*p.snow*Math.max(.3,Math.cos(d))}
  p.om=om;p.v+=(tv-p.v)*Math.min(1,dt*(tv>p.v?5:9));
  p.snow+=((this.freshT>0?(this.deepT>0?.42:.82):1)-p.snow)*Math.min(1,dt*7);
  const ca=Math.cos(p.a),sa=Math.sin(p.a);
  p.x+=ca*p.v*dt;p.y+=sa*p.v*dt;
  /* solid things */
  const hit=(ox,oy,or)=>{const dx=p.x-ox,dy=p.y-oy,d=Math.hypot(dx,dy)||1,q=or+15;if(d<q){p.x=ox+dx/d*q;p.y=oy+dy/d*q;p.v*=Math.pow(.02,dt);return true}return false};
  hit(F.x,F.y,30);for(const o of this.obs)hit(o.x,o.y,o.r);
  for(const v of this.vils)if(v.st===0&&hit(v.x,v.y,17)&&m){v.hp-=dt*1.5;v.shake=.12;this.crackT-=dt;if(this.crackT<=0){this.crackT=.13;sfx.tick();this.fx.burst(v.x+rand(-12,12),v.y-20,['#fff','#bfe8ff','#8fd0ff'],2,90)}}
  p.x=clamp(p.x,78,this.WW-78);p.y=clamp(p.y,92,this.WH-78);
  /* ---- carve the trail ---- */
  const bx=p.x+ca*9,by=p.y+sa*9;
  if(Math.hypot(bx-p.lx,by-p.ly)>=3){
   this.deepHit=0;const fresh=this.clear(bx,by,22,true);if(this.deepHit>1)this.deepT=.2;
   const g=this.gG,nx=-sa,ny=ca;g.strokeStyle='rgba(70,110,165,.3)';g.lineWidth=6;g.lineCap='butt';g.setLineDash([2.4,2.2]);g.beginPath();for(const s of[-12,12]){g.moveTo(p.px+nx*s,p.py+ny*s);g.lineTo(p.x+nx*s,p.y+ny*s)}g.stroke();g.setLineDash([]);
   p.lx=bx;p.ly=by;p.px=p.x;p.py=p.y;p.trail.push({x:p.x-ca*14,y:p.y-sa*14});if(p.trail.length>500)p.trail.shift();
   if(fresh>1){this.freshT=.14;
    for(const s of[-1,1]){const ex=p.x+ca*22+nx*s*23,ey=p.y+sa*22+ny*s*23;
     this.fx.add({k:'puff',x:ex,y:ey,vx:nx*s*rand(40,110)+ca*rand(10,50),vy:ny*s*rand(40,110)+sa*rand(10,50),size:rand(4,7.5),life:rand(.35,.6),c:'#fff'});
     if(Math.random()<.7)this.fx.add({k:'conf',x:ex,y:ey,vx:nx*s*rand(70,170)+ca*rand(20,80),vy:ny*s*rand(70,170)+sa*rand(20,80)-30,g:120,size:rand(2.5,4.5),life:rand(.35,.6),c:Math.random()<.5?'#fff':'#d6e8fb',rot:rand(0,TAU),vr:rand(-9,9)})}}}
  /* ---- stack: every log trails the one below it ---- */
  const b=this.bed();let px=b.x,py=b.y;const kf=Math.min(1,dt*36);
  for(const s of st){s.x+=(px-s.x)*kf;s.y+=(py-s.y)*kf;px=s.x;py=s.y}
  if(n>SAFE){p.tip+=Math.abs(om)*(p.v/BASE)*(n-SAFE)*.17*dt;if(p.tip>.55&&this.warnT<=0){this.warnT=.5;sfx.tick()}}
  p.tip=Math.max(0,p.tip-dt*.5);
  if(p.tip>=1){p.tip=0;const k=Math.ceil(n*.4),side=om>0?-1:1;
   for(let i=0;i<k;i++){const s=st.pop(),d=rand(26,60),a=p.a+side*Math.PI/2+rand(-.7,.7);this.logs.push({x:s.x+Math.cos(a)*d,y:s.y+Math.sin(a)*d,sx:s.x,sy:s.y,rot:rand(0,TAU),z:20+i*5,vz:rand(60,130),cd:1.1,snow:false,tum:rand(-9,9),ft:0})}
   this.fx.text(p.x,p.y-50,'Timber!','#ffd23f',22,1);sfx.nope();sfx.vroom()}
  /* ---- pick up logs ---- */
  const fx0=p.x+ca*14,fy0=p.y+sa*14;
  for(const l of this.logs){
   if(l.ft!=null){l.ft+=dt;const u=Math.min(1,l.ft/.45);l.vz-=520*dt;l.z=Math.max(0,l.z+l.vz*dt);l.rot+=l.tum*dt*(1-u);if(u>=1&&l.z<=0){l.ft=null;this.fx.puff(l.x,l.y,'#fff',4,30,4)}}
   if(l.cd>0){l.cd-=dt;continue}
   if(this.over)continue;
   const d=Math.hypot(l.x-fx0,l.y-fy0);
   if(d<25){if(st.length>=CAP){if(this.fullT<=0){this.fullT=1.2;this.fx.text(p.x,p.y-60,'Full load!','#ff8a8a',17,.9);sfx.nope()}continue}
    l.gone=true;st.push({x:l.x,y:l.y,rot:rand(-.09,.09)});sfx.pop(st.length*2);this.fx.puff(l.x,l.y,'#fff',3,26,3.5);p.bob=.18}}
  this.logs=this.logs.filter(l=>!l.gone);
  if(p.bob>0)p.bob-=dt;
  /* ---- feed the fire ---- */
  const dF=Math.hypot(p.x-F.x,p.y-F.y);
  if(!this.over&&st.length&&dF<78){this.dropT-=dt;if(this.dropT<=0){this.dropT=.075;const i=st.length-1,s=st.pop();this.fly.push({x:s.x,y:s.y-6-i*4.6,t:0,rot:p.a+Math.PI/2,vr:rand(-12,12)})}}
  for(const f of this.fly){f.t+=dt/.34;f.rot+=f.vr*dt;if(f.t>=1){f.gone=true;this.delivered++;
    const was=this.heat;this.heat=Math.min(100,this.heat+LOGH);this.flare=1;this.pulse=1;sfx.gulp(Math.min(30,this.delivered%14*2));
    this.fx.burst(F.x,F.y-18,['#ffd84a','#ff9a2e','#ff5a2a','#fff6c8'],7,150);
    if(this.heat>=100&&was<100){this.fxS.text(LW/2,210,'ROARING!','#ffd23f',30,1.1);sfx.size()}}}
  this.fly=this.fly.filter(f=>!f.gone);
  /* ---- heat, warmth and melting ---- */
  if(!this.over&&this.intro<=0&&this.snapEvery){
   if(this.snap>0){this.snap-=dt}else{this.snapT-=dt;if(this.snapT<2.5&&!this.snapWarn){this.snapWarn=true;this.fxS.text(LW/2,170,'Cold snap coming!','#bfe3ff',21,2.2);sfx.whoosh()}
    if(this.snapT<=0){this.snap=5.5;this.snapT=this.snapEvery;this.snapWarn=false;sfx.whoosh()}}}
  if(!this.over&&this.intro<=0){this.heat-=this.drain*(this.snap>0?this.snapMul:1)*dt;if(this.heat<=0){this.heat=0;this.lose()}}
  const wt=this.heat>0?62+this.heat*1.25:0;this.wr+=(wt-this.wr)*Math.min(1,dt*(wt>this.wr?2.2:.9));this.melt(this.wr);
  if(this.heat>0&&Math.random()<dt*(5+this.heat*.12))this.fx.add({k:'puff',x:F.x+rand(-8,8),y:F.y-26,vx:rand(-14,14),vy:rand(-70,-34),size:rand(1.2,2.4),life:rand(.5,1),c:Math.random()<.5?'#ffd84a':'#ff8a3d'});
  /* ---- stranded folk ---- */
  let home=0,fi=0;const nV=this.vils.length;
  for(const v of this.vils){
   if(v.shake>0)v.shake-=dt;
   if(v.st===0){if(Math.hypot(v.x-F.x,v.y-F.y)<this.wr-6){v.hp-=dt*1.1;if(Math.random()<dt*12)this.fx.add({k:'puff',x:v.x+rand(-14,14),y:v.y-rand(0,30),vy:30,size:1.8,life:.5,c:'#9fdcff'})}
    if(v.hp<=0){v.st=1;v.jump=.4;sfx.park();sfx.go();this.fx.burst(v.x,v.y-20,['#fff','#bfe8ff','#8fd0ff','#e6f7ff'],22,210);this.fx.ring(v.x,v.y-10,22,'#bfe8ff');this.fx.text(v.x,v.y-58,'Thank you!','#fff',17,1.1);if(!this.told){this.told=true;this.fxS.text(LW/2,236,'Lead them to the fire!','#ffd23f',21,1.6)}
     const a=v.slot/nV*TAU+.6;v.tx=F.x+Math.cos(a)*56;v.ty=F.y+Math.sin(a)*38+6}}
   else if(v.st===1){if(v.jump>0)v.jump-=dt;else{v.bob+=dt*14;const tr=p.trail,q=tr[Math.max(0,tr.length-1-(++fi)*9)],dx=q.x-v.x,dy=q.y-v.y,d=Math.hypot(dx,dy);
     if(d>3){const sp=Math.min(210,d*7);v.x+=dx/d*sp*dt;v.y+=dy/d*sp*dt}else v.bob=0;
     if(dF<86||Math.hypot(v.x-F.x,v.y-F.y)<Math.max(104,this.wr-14))v.st=3}}
   else if(v.st===3){const dx=v.tx-v.x,dy=v.ty-v.y,d=Math.hypot(dx,dy);v.bob+=dt*14;
     if(d<4){v.st=2;v.x=v.tx;v.y=v.ty;sfx.size();this.fxS.text(LW/2,236,'Safe and warm!','#fff',22,1.1);this.fx.burst(v.x,v.y-24,COL,12,150)}
     else{let sx=dx/d,sy=dy/d;const ob=Math.hypot(v.x-F.x,v.y-F.y);if(ob<46&&d>30){const tx=-(v.y-F.y)/ob,ty=(v.x-F.x)/ob,sg=tx*sx+ty*sy>0?1:-1;sx=tx*sg;sy=ty*sg}v.x+=sx*135*dt;v.y+=sy*135*dt}}
   else{home++;v.bob+=dt*6}}
  if(home!==this.home){this.home=home;setPill(`${home}/${nV} saved`)}
  if(!this.over&&home===nV)this.win();
  /* ---- camera ---- */
  const c=this.cam,la=p.v/BASE*46,vw=LW/2/Z;
  c.x+=(clamp(p.x+ca*la,vw,this.WW-vw)-c.x)*Math.min(1,dt*5);c.y+=(clamp(p.y+sa*la,CY/Z,this.WH-(LH-CY)/Z)-c.y)*Math.min(1,dt*5);
  this.fx.update(dt);this.fxS.update(dt);
  if(this.dead>0){this.dead-=dt;if(Math.random()<dt*18)this.fx.add({k:'puff',x:F.x+rand(-10,10),y:F.y-14,vx:rand(-10,10),vy:rand(-50,-25),size:rand(4,7),life:rand(.8,1.4),c:'rgba(90,100,120,.6)'});if(this.dead<=0)this.loseEnd()}
  if(this.won>0){this.won-=dt;if(this.won<=0)this.winEnd()}
 },
 at(x,y){const i=Math.floor(x/CELL),j=Math.floor(y/CELL);return i<0||j<0||i>=this.cols||j>=this.rows?1:this.grid[j*this.cols+i]},
 lose(){this.over=true;this.joy=null;this.dead=1.5;sfx.lose()},
 loseEnd(){if(this.arc){AP.arcade.end(false);return}const left=this.vils.filter(v=>v.st<2).length;
  modal({title:'The fire went out',text:`${left} still out in the cold. Bring logs back before the thermometer hits the bottom.`,btns:[{t:'Try again',p:1,f:()=>this.setup()},{t:'Menu',f:()=>location.hash=''}]})},
 win(){this.over=true;this.joy=null;this.won=.9;sfx.win();this.fxS.confetti();this.flare=1},
 winEnd(){const h=Math.round(this.heat);if(this.arc){AP.arcade.end(true,80+h);return}
  const stars=h>=55?3:h>=28?2:1;store.set('plowStars',Math.max(stars,store.get('plowStars',0)));this.level++;store.set(this.lk(),this.level);
  modal({title:'Everyone is home!',stars,text:`All ${this.vils.length} thawed out with the fire at ${h}% and ${this.delivered} logs burned.`,btns:[{t:'Next level',p:1,f:()=>this.setup()},{t:'Menu',f:()=>location.hash=''}]})},
 layer(g,c,x0,y0,x1,y1,dx,dy){const vx=Math.max(0,x0-dx),vy=Math.max(0,y0-dy),vw=Math.min(this.WW,x1-dx)-vx,vh=Math.min(this.WH,y1-dy)-vy;if(vw>0&&vh>0){const SS=c.canvas.width/this.WW;g.drawImage(c.canvas,vx*SS,vy*SS,vw*SS,vh*SS,vx+dx,vy+dy,vw,vh)}},
 drawPlow(g,x,y,a,stack,t,tip,bob){
  const ca=Math.cos(a),sa=Math.sin(a);
  g.save();g.translate(x+4,y+7);g.rotate(a);g.fillStyle='rgba(30,60,110,.26)';rr(g,-21,-17,40,34,7);g.fill();rr(g,17,-26,16,52,7);g.fill();g.restore();
  g.save();g.translate(x,y);g.rotate(a);const k=1+Math.max(0,bob)*.5;g.scale(k,k);blit(g,S.plow,0,0);g.restore();
  /* driver's hat pokes out of the cab */
  const hx=x+ca*3.6,hy=y+sa*3.6-3;g.fillStyle='rgba(0,0,0,.15)';dot(g,hx+1,hy+2,4.6);g.fillStyle='#fff3e0';dot(g,hx,hy,4.6);g.fillStyle='#ff4757';dot(g,hx,hy-.6,3.4);g.fillStyle='#fff';dot(g,hx,hy-1.2,1.3);
  const n=stack.length,nx=-sa,ny=ca;
  for(let i=0;i<n;i++){const s=stack[i],w=Math.sin(t*13+i*.7)*tip*i*.55+Math.sin(t*3+i*.4)*Math.min(1,i/8)*.6;
   const lx=s.x+nx*w,ly=s.y+ny*w-6-i*4.6;
   if(i===0){g.fillStyle='rgba(30,60,110,.2)';g.save();g.translate(lx+2,ly+8);g.rotate(a+Math.PI/2);rr(g,-12,-3,24,6,3);g.fill();g.restore()}
   g.save();g.translate(lx,ly);g.rotate(a+Math.PI/2+s.rot);blit(g,S.log,0,0,.92);g.restore()}
  if(n){const s=stack[n-1],c=n>10?'#ff6b6b':n>SAFE?'#ffd23f':'#fff';label(g,n,s.x+17,s.y-10-n*4.6,n>SAFE?17:15,c,'#22304f',4)}
 },
 draw(g){
  const p=this.p,F=this.F,c=this.cam,t=this.t,WW=this.WW,WH=this.WH;
  g.fillStyle='#e7f0fb';g.fillRect(0,0,LW,LH);
  g.save();g.translate(LW/2,CY);g.scale(Z,Z);g.translate(-c.x,-c.y);
  const x0=c.x-LW/2/Z-2,x1=c.x+LW/2/Z+2,y0=c.y-CY/Z-2,y1=c.y+(LH-CY)/Z+2;
  /* packed ground, warm earth, then the snow sheet with its cut walls */
  this.layer(g,this.gG,x0,y0,x1,y1,0,0);
  if(this.wr>4){const s=this.wr/100;blit(g,S.earth,F.x,F.y,s)}
  g.globalAlpha=.4;this.layer(g,this.gS,x0,y0,x1,y1,7,14);g.globalAlpha=1;
  this.layer(g,this.gS,x0,y0,x1,y1,0,7);this.layer(g,this.gT,x0,y0,x1,y1,0,0);
  /* firelight on the snow */
  if(this.wr>4){const R=this.wr*1.9+this.flare*40,gl=g.createRadialGradient(F.x,F.y,this.wr*.3,F.x,F.y,R);gl.addColorStop(0,`rgba(255,150,60,${.2+this.flare*.12})`);gl.addColorStop(.55,'rgba(255,170,90,.1)');gl.addColorStop(1,'rgba(255,170,90,0)');g.fillStyle=gl;dot(g,F.x,F.y,R);
   g.strokeStyle=`rgba(255,190,120,${.35+.15*Math.sin(t*3)})`;g.lineWidth=2;g.setLineDash([7,9]);g.lineDashOffset=-t*12;g.beginPath();g.arc(F.x,F.y,this.wr,0,TAU);g.stroke();g.setLineDash([])}
  /* everything standing on the field, back to front */
  const vis=[],on=(x,y,m=60)=>x>x0-m&&x<x1+m&&y>y0-m&&y<y1+m+30;
  for(const l of this.logs)if(on(l.x,l.y))vis.push({y:l.y-8,f:()=>{let x=l.x,y=l.y;if(l.ft!=null){const u=smooth(Math.min(1,l.ft/.45));x=lerp(l.sx,l.x,u);y=lerp(l.sy,l.y,u)}
   g.fillStyle='rgba(30,60,110,.2)';g.save();g.translate(x+2,y+3);g.rotate(l.rot);rr(g,-12,-3,24,6,3);g.fill();g.restore();
   g.save();g.translate(x,y-l.z);g.rotate(l.rot);blit(g,l.snow?S.logS:S.log,0,0);g.restore()}});
  for(const o of this.obs)if(on(o.x,o.y,80))vis.push({y:o.y,f:()=>blit(g,o.k==='pine'?S.pine:S.rock,o.x,o.y,o.sc)});
  for(const o of this.deco)if(on(o.x,o.y,80))vis.push({y:o.y,f:()=>blit(g,S.pine,o.x,o.y,o.sc)});
  for(const v of this.vils)if(on(v.x,v.y,70))vis.push({y:v.y,f:()=>{
   if(v.st===0){const sh=v.shake>0?Math.sin(t*70)*2.2:0,hq=clamp(v.hp/v.max,0,1),k=(.55+.45*hq)*(v.max>1?1.2:1);
    blit(g,S.vil[v.c],v.x+sh,v.y-2);g.save();g.translate(v.x+sh,v.y);g.scale(.9+.1*k,k);if(v.max>1&&hq>.45){g.globalAlpha=.8;blit(g,S.ice,0,1,1.16);g.globalAlpha=1}blit(g,S.ice,0,0);
    if(hq<.75){g.strokeStyle='rgba(255,255,255,.95)';g.lineWidth=1.3;g.beginPath();g.moveTo(-4,-40);g.lineTo(1,-28);g.lineTo(-5,-19);g.lineTo(2,-9);if(hq<.45){g.moveTo(1,-28);g.lineTo(11,-22);g.lineTo(14,-10);g.moveTo(-5,-19);g.lineTo(-14,-12)}g.stroke()}
    g.restore()}
   else{const j=v.st===1&&v.jump>0?Math.sin((1-v.jump/.4)*Math.PI)*16:Math.abs(Math.sin(v.bob))*(v.st!==2?5:3.5);blit(g,(v.st===2?S.vilN:S.vil)[v.c],v.x,v.y-j);
    if(v.st===2){const w=Math.sin(v.bob*1.3+v.ph),cc=shade(VC[v.c],-.12);for(const s of[-1,1]){const hy=v.y-j-14-s*w*3;g.strokeStyle=cc;g.lineWidth=4.2;g.lineCap='round';g.beginPath();g.moveTo(v.x+s*6.4,v.y-j-9);g.lineTo(v.x+s*9,hy+2);g.stroke();g.fillStyle='#fff3e0';dot(g,v.x+s*9.4,hy,2.1)}}}}});
  const fs=this.dead>0?(this.dead/1.5)*.4:this.heat<=0?0:.5+this.heat/100*.75+this.flare*.3;
  vis.push({y:F.y+4,f:()=>{blit(g,S.pit,F.x,F.y);fire(g,F.x,F.y-4,fs,t)}});
  vis.push({y:p.y,f:()=>this.drawPlow(g,p.x,p.y,p.a,p.stack,t,p.tip,p.bob)});
  vis.sort((a,b)=>a.y-b.y);for(const o of vis)o.f();
  for(const f of this.fly){const u=smooth(clamp(f.t,0,1)),x=lerp(f.x,F.x,u),y=lerp(f.y,F.y-14,u)-Math.sin(u*Math.PI)*46;g.save();g.translate(x,y);g.rotate(f.rot);blit(g,S.log,0,0,.92);g.restore()}
  for(const v of this.vils)if(v.st===0&&on(v.x,v.y,70))bubble(g,v.x+6,v.y-70+Math.sin(t*4+v.ph)*3,1+.06*Math.sin(t*8+v.ph));
  this.fx.draw(g);
  g.restore();
  /* ---- screen space ---- */
  for(let i=0;i<46;i++){const sp=30+(i%5)*16,x=((i*97.3+t*(12+i%7*5)+Math.sin(t*.8+i)*14)%(LW+20)+LW+20)%(LW+20)-10,y=(i*53.7+t*sp)%(LH+20)-10;g.fillStyle=`rgba(255,255,255,${.5+(i%3)*.2})`;dot(g,x,y,1+(i%3)*.7)}
  if(this.snap>0){const q=Math.min(1,this.snap,(5.5-this.snap)*2);g.fillStyle=`rgba(110,165,255,${.16*q})`;g.fillRect(0,0,LW,LH);g.strokeStyle=`rgba(255,255,255,${.55*q})`;g.lineWidth=1.6;g.lineCap='round';g.beginPath();
   for(let i=0;i<34;i++){const x=((i*71.3-t*520)%(LW+80)+LW+80)%(LW+80)-40,y=((i*113.7+t*210)%(LH+40)+LH+40)%(LH+40)-20;g.moveTo(x,y);g.lineTo(x-26,y+10)}g.stroke();
   label(g,'COLD SNAP',LW/2,128,22,'#bfe3ff','#22304f',5)}
  const cold=clamp((34-this.heat)/34,0,1);
  if(cold>0){const k=cold*(.85+.15*Math.sin(t*5)),fr=g.createRadialGradient(LW/2,LH/2,LH*(.52-.26*cold),LW/2,LH/2,LH*.66);fr.addColorStop(0,'rgba(190,225,255,0)');fr.addColorStop(1,`rgba(205,232,255,${.9*k})`);g.fillStyle=fr;g.fillRect(0,0,LW,LH)}
  if(this.heat<=0){g.fillStyle=`rgba(40,70,130,${.4*(1-Math.max(0,this.dead)/1.5)})`;g.fillRect(0,0,LW,LH)}
  /* pointers to what is off screen */
  const sx=x=>LW/2+(x-c.x)*Z,sy=y=>CY+(y-c.y)*Z,px=sx(p.x),py=sy(p.y);
  const arrow=(wx,wy,kind,col)=>{const X=sx(wx),Y=sy(wy);if(X>14&&X<LW-14&&Y>70&&Y<LH-20)return;const a=Math.atan2(Y-py,X-px),dx=Math.cos(a),dy=Math.sin(a);let k=1e9;
   if(dx>0)k=Math.min(k,(LW-64-px)/dx);if(dx<0)k=Math.min(k,(30-px)/dx);if(dy>0)k=Math.min(k,(LH-38-py)/dy);if(dy<0)k=Math.min(k,(140-py)/dy);
   const bob=Math.sin(t*6)*3;g.save();g.translate(px+dx*k+dx*bob,py+dy*k+dy*bob);
   g.fillStyle='rgba(20,40,80,.25)';dot(g,1,3,17);g.fillStyle='#fff';dot(g,0,0,17);g.save();g.rotate(a);g.beginPath();g.moveTo(25,0);g.lineTo(14,-8);g.lineTo(14,8);g.closePath();g.fill();g.restore();
   if(kind==='fire'){g.fillStyle=col;dot(g,0,0,13.5);flame(g,0,9,.5,t,0)}else{blit(g,S.vil[kind],0,13,.78);g.fillStyle='rgba(120,200,255,.45)';dot(g,0,0,13.5)}
   g.restore()};
  if(!this.over||this.won>0){for(const v of this.vils)if(v.st===0)arrow(v.x,v.y,v.c);arrow(F.x,F.y,'fire',this.heat<25?'#2e5fa8':'#3a2416')}
  thermo(g,this.heat,t,Math.max(0,this.pulse));
  /* who is still out there */
  const nV=this.vils.length,gap=nV>8?4:6,cw=Math.min(34,Math.floor((LW-20-(nV-1)*gap)/nV)),tx0=(LW-(nV*cw+(nV-1)*gap))/2;
  this.vils.forEach((v,i)=>{const x=tx0+i*(cw+gap),y=62,ok=v.st===2;g.fillStyle='rgba(20,40,80,.2)';rr(g,x,y+3,cw,cw,11);g.fill();g.fillStyle=ok?'#3ddc6a':v.st?'#ffd23f':'#fff';rr(g,x,y,cw,cw,11);g.fill();
   g.save();rr(g,x+3,y+3,cw-6,cw-6,8.5);g.clip();g.fillStyle=ok?'#e9fff0':v.st?'#fff7da':'#cfe9ff';g.fillRect(x,y,cw,cw);blit(g,S.vil[v.c],x+cw/2,y+cw+8*cw/34,1.45*cw/34);if(v.st===0){g.fillStyle='rgba(110,190,255,.55)';g.fillRect(x,y,cw,cw);g.strokeStyle='rgba(255,255,255,.8)';g.lineWidth=2;g.beginPath();g.moveTo(x+6,y+cw);g.lineTo(x+cw-8,y);g.moveTo(x+15,y+cw);g.lineTo(x+cw,y+8);g.stroke()}g.restore()});
  if(this.heat<22&&!this.over){g.globalAlpha=.6+.4*Math.sin(t*9);label(g,'FEED THE FIRE!',LW/2,this.snap>0?154:128,21,'#ff5a4d','#fff',5);g.globalAlpha=1}
  if(this.joy){const j=this.joy,dx=j.x-j.sx,dy=j.y-j.sy,m=Math.hypot(dx,dy),k=m>34?34/m:1;
   g.fillStyle='rgba(40,80,140,.14)';dot(g,j.sx,j.sy,38);g.strokeStyle='rgba(255,255,255,.85)';g.lineWidth=3;g.beginPath();g.arc(j.sx,j.sy,38,0,TAU);g.stroke();
   g.fillStyle='rgba(20,40,80,.2)';dot(g,j.sx+dx*k+1,j.sy+dy*k+3,16);g.fillStyle='#fff';dot(g,j.sx+dx*k,j.sy+dy*k,16)}
  this.fxS.draw(g);
  if(this.intro>0){g.globalAlpha=clamp(this.intro*2,0,1);const s=1+Math.max(0,this.intro-1.5)*2;g.save();g.translate(LW/2,290);g.scale(s,s);label(g,this.arc?'Round '+this.arc.round:'Level '+this.level,0,0,46,'#fff','#22304f',9);label(g,'Thaw everyone out',0,40,19,'#ffd23f','#22304f',5);g.restore();g.globalAlpha=1}
 },
 art(g,t){
  g.save();g.beginPath();g.rect(0,0,320,180);g.clip();
  g.fillStyle='#e7f0fb';g.fillRect(0,0,320,180);
  g.fillStyle='rgba(190,214,242,.5)';for(let i=0;i<9;i++)ell(g,(i*83)%320,(i*47)%180,46,13);
  /* a carved trail from the clearing out to the plow */
  const u=(t*.16)%1,T=q=>[92+q*150,104-Math.sin(q*Math.PI)*46+q*26],path=(dy)=>{g.beginPath();for(let q=0;q<=u+.001;q+=.02){const[x,y]=T(q);q?g.lineTo(x,y+dy):g.moveTo(x,y+dy)}};
  g.lineCap='round';g.lineJoin='round';g.strokeStyle='#fff';g.lineWidth=38;path(0);g.stroke();g.strokeStyle='#8fb4de';g.lineWidth=31;path(0);g.stroke();g.strokeStyle='#c6ddf2';g.lineWidth=26;path(2.6);g.stroke();
  g.fillStyle='#fff';dot(g,80,104,66);g.fillStyle='#8fb4de';dot(g,80,104,62);g.fillStyle='#c6ddf2';dot(g,80,107,59);blit(g,S.earth,80,106,.56);
  const gl=g.createRadialGradient(80,104,10,80,104,120);gl.addColorStop(0,'rgba(255,150,60,.24)');gl.addColorStop(1,'rgba(255,170,90,0)');g.fillStyle=gl;g.fillRect(0,0,320,180);
  blit(g,S.pine,18,58,1.1);blit(g,S.pine,150,34,.9);blit(g,S.pine,300,176,1.2);blit(g,S.pine,206,176,1);blit(g,S.rock,188,150,.9);
  blit(g,S.pit,80,106,.9);fire(g,80,102,.95,t);
  blit(g,S.vil[3],40,124-Math.abs(Math.sin(t*5))*3);blit(g,S.vil[1],112,136-Math.abs(Math.sin(t*5+1))*3);
  blit(g,S.vil[2],286,76);blit(g,S.ice,286,78);bubble(g,290,20+Math.sin(t*4)*2,.9);
  const[x,y]=T(u),[x2,y2]=T(u+.02),a=Math.atan2(y2-y,x2-x),st=[];for(let i=0;i<7;i++)st.push({x:x-Math.cos(a)*(10+i*1.6),y:y-Math.sin(a)*(10+i*1.6),rot:Math.sin(i*5)*.08});
  for(const s of[-1,1])for(let i=0;i<3;i++){const q=(t*2.2+i/3)%1;g.globalAlpha=1-q;g.fillStyle='#fff';dot(g,x+Math.cos(a)*20-Math.sin(a)*s*(22+q*22),y+Math.sin(a)*20+Math.cos(a)*s*(22+q*22),3+q*4)}g.globalAlpha=1;
  this.drawPlow(g,x,y,a,st,t,.5,0);
  g.restore();
 }
};
AP.register('plow',Plow,{title:'Frost Haul',big:true,blurb:'Drag to steer the plow through deep snow (arrow keys work too). Stack logs on its back, haul them to the fire to push the thermometer up, and thaw out everyone stranded before the fire dies.'});
})();
