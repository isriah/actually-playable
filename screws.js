'use strict';
/* SCREW LOOSE: unscrew stacked plates, sort the screws into matching toolboxes, don't run out of spare holes. */
(()=>{
const{$,LW,LH,TAU,COL,rnd,rand,clamp,lerp,smooth,shuffle,store,shade,rr,dot,ell,label,sprite,blit,sfx,FX,toast,modal,closeModal,hud,setSub,setPill,dock,dockSet}=AP;
const SR=11,BOXY=108,HY=172,GRAV=1900,COVER=4,PS=2;
const BX0=36,BX1=364,BY0=226,BY1=672;            /* plates stay inside this rectangle */
const PCOL=['#f3a68e','#e99fd3','#b6a3ee','#97b3f4','#8dd1c3','#f0cb86','#aad692'];
const SX=i=>62+i*92;
const SCOL=[...COL,'#8a5a3c','#3d4466'];
const BIGP=1,BIGSOFT=3;                           /* Big-mode easing of the stray dial, tuned with the bots */
const PT=201,PB=693;                              /* the visible window of the board */           /* two extra screw colours for the late levels */
const eob=u=>1+2.2*Math.pow(u-1,3)+1.2*Math.pow(u-1,2);

/* ---- own little synth (core only exposes fixed tones); respects the shell's mute switch ---- */
let AC=null;
function snd(f,d,type='sine',v=.05,f2=0,delay=0){if(store.get('mute',false))return;try{AC=AC||new(window.AudioContext||window.webkitAudioContext)();if(AC.state==='suspended')AC.resume();const t=AC.currentTime+delay,o=AC.createOscillator(),gn=AC.createGain();o.type=type;o.frequency.setValueAtTime(f,t);if(f2)o.frequency.exponentialRampToValueAtTime(f2,t+d);gn.gain.setValueAtTime(v,t);gn.gain.exponentialRampToValueAtTime(.0001,t+d);o.connect(gn).connect(AC.destination);o.start(t);o.stop(t+d+.03)}catch(e){}}
const S={
 unscrew:()=>{for(let i=0;i<4;i++)snd(820+i*230,.028,'square',.022,0,i*.042)},
 clunk:k=>{snd(250+k*60,.07,'triangle',.07,150+k*30);snd(900+k*160,.04,'sine',.03)},
 spare:()=>snd(330,.09,'triangle',.06,190),
 lid:()=>{snd(190,.09,'square',.04,95);snd(620,.06,'triangle',.05,0,.05);snd(930,.12,'triangle',.05,0,.12)},
 creak:()=>{snd(480,.16,'sawtooth',.012,300);snd(300,.2,'sine',.03,210,.05)},
 drop:()=>snd(420,.5,'sine',.045,70),
 smash:()=>{snd(140,.16,'square',.06,50);snd(1200,.08,'sawtooth',.03,300)}
};

/* ---- plate shapes: a union of capsules, discs, rings and rounded polygons, with screw holes ---- */
const cap=(x1,y1,x2,y2,r)=>({t:'cap',x1,y1,x2,y2,r});
function fin(sh){
 const e=[];for(const p of sh.prims){if(p.t==='cap')e.push([p.x1,p.y1,p.r],[p.x2,p.y2,p.r]);else if(p.t==='disc')e.push([p.x,p.y,p.r]);else if(p.t==='ring')e.push([p.x,p.y,p.R+p.w/2]);else for(const q of p.pts)e.push([q[0],q[1],p.r])}
 sh.ext=e;let a=1e9,b=1e9,c=-1e9,d=-1e9;for(const[x,y,r]of e){a=Math.min(a,x-r);b=Math.min(b,y-r);c=Math.max(c,x+r);d=Math.max(d,y+r)}sh.bb=[a,b,c,d];return sh}
let SCL=1; /* plates are drawn larger on the small early levels */
function mkShape(type,k){const P=[],St=[],f=SCL;
 if(type==='bar'){const h=(k===2?rnd(60,92):rnd(108,136))/2;P.push(cap(-h,0,h,0,19));St.push([-h,0],[h,0]);if(k===3)St.push([0,0])}
 else if(type==='ell'){const a=rnd(50,82),b=rnd(50,82);P.push(cap(0,0,a,0,19),cap(0,0,0,b,19));St.push([a,0],[0,b]);if(k>2)St.push([0,0])}
 else if(type==='tee'){const a=rnd(42,60),b=rnd(46,74);P.push(cap(-a,0,a,0,19),cap(0,0,0,b,19));St.push([-a,0],[a,0],[0,b]);if(k===4)St.push([0,0])}
 else if(type==='zig'){const a=rnd(40,58),b=rnd(44,60);P.push(cap(-a,0,0,0,19),cap(0,0,0,b,19),cap(0,b,a,b,19));St.push([-a,0],[a,b],[0,k===3?b/2:0]);if(k===4)St.push([0,b])}
 else if(type==='blob'){const R=rnd(30,36),o=rand(0,TAU);for(let i=0;i<k;i++){const an=o+i/k*TAU+rand(-.15,.15),rad=R*(k<4?.84:1.06),x=Math.cos(an)*rad,y=Math.sin(an)*rad;P.push({t:'disc',x,y,r:R*rand(.92,1.1)});St.push([x,y])}P.push({t:'disc',x:0,y:0,r:R*.9})}
 else if(type==='ring'){const R=rnd(38,50),o=rand(0,TAU);P.push({t:'ring',x:0,y:0,R,w:36});for(let i=0;i<k;i++)St.push([Math.cos(o+i/k*TAU)*R,Math.sin(o+i/k*TAU)*R])}
 else if(type==='slab'){const w=rnd(74,112)/2,h=rnd(56,84)/2,pts=[[-w,-h],[w,-h],[w,h],[-w,h]];P.push({t:'poly',pts,r:17});St.push(...(k===2?[pts[0],pts[2]]:pts.slice(0,k)))}
 else{const R=rnd(40,54),o=rand(0,TAU),pts=[0,1,2].map(i=>[Math.cos(o+i/3*TAU)*R,Math.sin(o+i/3*TAU)*R]);P.push({t:'poly',pts,r:18});St.push(...pts.slice(0,k))}
 if(f!==1){for(const p of P){for(const k of['x','y','x1','y1','x2','y2','r','R'])if(p[k]!=null)p[k]*=f;if(p.w)p.w*=(1+f)/2;if(p.pts)for(const q of p.pts){q[0]*=f;q[1]*=f}}
  if(P[0].t!=='poly')for(const q of St){q[0]*=f;q[1]*=f}}
 return fin({prims:P,sites:St})}
function pickType(ly,k){const base=ly<3;
 const a=k===2?(base?['bar','slab','blob','tri']:['bar','bar','ell','slab','tri','ring','blob']):k===3?(base?['blob','tri','ring','blob','slab']:['bar','ell','tee','zig','ring','tri','tri','blob','slab']):(base?['blob','slab','ring','slab']:['tee','zig','ring','slab','slab','blob','blob']);return a[rnd(0,a.length-1)]}
/* a random point well inside the plate, used to drop it on top of a screw below */
function innerPt(sh){const p=sh.prims[rnd(0,sh.prims.length-1)];
 if(p.t==='cap'){const t=rand(.1,.9);return[lerp(p.x1,p.x2,t),lerp(p.y1,p.y2,t)]}
 if(p.t==='disc')return[p.x+rand(-6,6),p.y+rand(-6,6)];
 if(p.t==='ring'){const a=rand(0,TAU);return[p.x+Math.cos(a)*p.R,p.y+Math.sin(a)*p.R]}
 let x=0,y=0,w=0;for(const q of p.pts){const k=rand(.2,1);x+=q[0]*k;y+=q[1]*k;w+=k}return[x/w,y/w]}
function segD(x,y,x1,y1,x2,y2){const dx=x2-x1,dy=y2-y1,l=dx*dx+dy*dy,t=l?clamp(((x-x1)*dx+(y-y1)*dy)/l,0,1):0;return Math.hypot(x-x1-dx*t,y-y1-dy*t)}
/* signed distance to the plate outline, in the plate's own coordinates (negative inside) */
function sdf(sh,x,y){let m=1e9;for(const p of sh.prims){let d;
 if(p.t==='cap')d=segD(x,y,p.x1,p.y1,p.x2,p.y2)-p.r;
 else if(p.t==='disc')d=Math.hypot(x-p.x,y-p.y)-p.r;
 else if(p.t==='ring')d=Math.abs(Math.hypot(x-p.x,y-p.y)-p.R)-p.w/2;
 else{const q=p.pts;let e=1e9,ins=false;for(let i=0,j=q.length-1;i<q.length;j=i++){e=Math.min(e,segD(x,y,q[j][0],q[j][1],q[i][0],q[i][1]));if((q[i][1]>y)!==(q[j][1]>y)&&x<(q[j][0]-q[i][0])*(y-q[i][1])/(q[j][1]-q[i][1])+q[i][0])ins=!ins}d=ins?-e-p.r:e-p.r}
 if(d<m)m=d}return m}
function wsdf(sh,px,py,a,wx,wy){const c=Math.cos(a),s=Math.sin(a),dx=wx-px,dy=wy-py;return sdf(sh,dx*c+dy*s,-dx*s+dy*c)}
function mass(sh){const[a,b,c,d]=sh.bb,pts=[];let sx=0,sy=0;for(let x=a;x<=c;x+=5)for(let y=b;y<=d;y+=5)if(sdf(sh,x,y)<0){pts.push([x,y]);sx+=x;sy+=y}
 const n=pts.length||1,cx=sx/n,cy=sy/n;let r=0;for(const[x,y]of pts)r+=(x-cx)*(x-cx)+(y-cy)*(y-cy);sh.com=[cx,cy];sh.rg2=r/n||400;return sh}
/* resting angle offset of a plate hanging from one site: centre of mass straight below the pin */
function hangAng(sh,a0,lx,ly){const dx=sh.com[0]-lx,dy=sh.com[1]-ly;if(Math.hypot(dx,dy)<4)return 0;const c=Math.cos(a0),s=Math.sin(a0);return Math.atan2(dx*c-dy*s,dx*s+dy*c)}
function pinPose(s,a){const c=Math.cos(a),si=Math.sin(a);return[s.x-(s.lx*c-s.ly*si),s.y-(s.lx*si+s.ly*c),a]}

/* ---- sprites ---- */
function pass(g,sh,ins,col){g.fillStyle=g.strokeStyle=col;g.lineCap=g.lineJoin='round';for(const p of sh.prims){
 if(p.t==='cap'){g.lineWidth=2*(p.r-ins);g.beginPath();g.moveTo(p.x1,p.y1);g.lineTo(p.x2,p.y2);g.stroke()}
 else if(p.t==='disc')dot(g,p.x,p.y,p.r-ins);
 else if(p.t==='ring'){g.lineWidth=p.w-2*ins;g.beginPath();g.arc(p.x,p.y,p.R,0,TAU);g.stroke()}
 else{g.lineWidth=2*(p.r-ins);g.beginPath();p.pts.forEach((q,i)=>i?g.lineTo(q[0],q[1]):g.moveTo(q[0],q[1]));g.closePath();g.fill();g.stroke()}}}
function plateSprites(sh,col){const[b0,b1,b2,b3]=sh.bb,pad=12,w=b2-b0+pad*2,h=b3-b1+pad*2,ax=pad-b0,ay=pad-b1;
 const spr=sprite(w,h,ax,ay,g=>{
  pass(g,sh,0,shade(col,-.34));pass(g,sh,2,col);pass(g,sh,3.6,shade(col,.34));pass(g,sh,5.2,col);
  g.globalCompositeOperation='source-atop';const gr=g.createLinearGradient(0,b1,0,b3);gr.addColorStop(0,'rgba(255,255,255,.3)');gr.addColorStop(.6,'rgba(255,255,255,0)');gr.addColorStop(1,'rgba(50,30,110,.14)');g.fillStyle=gr;g.fillRect(b0-pad,b1-pad,w,h);
  for(const[x,y]of sh.sites){g.globalCompositeOperation='source-atop';g.fillStyle=shade(col,-.4);dot(g,x,y,9.4);g.fillStyle='rgba(255,255,255,.35)';dot(g,x,y+1.2,8.2);g.globalCompositeOperation='destination-out';g.fillStyle='#000';dot(g,x,y,7.2)}
  g.globalCompositeOperation='source-over'},PS);
 /* soft shadow: draw the shape far off-canvas and keep only its blurred shadow */
 const sha=sprite(w,h,ax,ay,g=>{g.shadowColor='rgba(28,32,80,1)';g.shadowBlur=5*PS;g.shadowOffsetX=4000*PS;g.translate(-4000,0);pass(g,sh,1,'#000')},PS);
 return{spr,sha}}
const SS={};
function sspr(c){return SS[c]||(SS[c]=sprite(26,26,13,13,g=>{
 g.fillStyle=shade(c,-.52);dot(g,0,.7,SR);
 const b=g.createRadialGradient(-3,-4.4,.6,0,0,10.5);b.addColorStop(0,shade(c,.6));b.addColorStop(.45,shade(c,.08));b.addColorStop(1,shade(c,-.24));g.fillStyle=b;dot(g,0,-.5,9.7);
 g.strokeStyle=shade(c,.3);g.globalAlpha=.55;g.lineWidth=1;g.beginPath();g.arc(0,-.5,8.2,Math.PI*.95,Math.PI*1.75);g.stroke();g.globalAlpha=1;
 g.save();g.rotate(Math.PI/4);for(const[o,col]of[[.8,'rgba(255,255,255,.5)'],[0,shade(c,-.6)]]){g.fillStyle=col;rr(g,-6.2+o*.7,-1.8+o*.7,12.4,3.6,1.8);g.fill();rr(g,-1.8+o*.7,-6.2+o*.7,3.6,12.4,1.8);g.fill()}g.restore();
 g.fillStyle='rgba(255,255,255,.6)';g.save();g.translate(-3.9,-5.6);g.rotate(-.65);ell(g,0,0,3.3,1.5);g.restore();
},3))}
function screw(g,x,y,c,rot,sc,lift=0){g.fillStyle='rgba(22,26,70,.26)';ell(g,x+1+lift*.35,y+2.6+lift,SR*sc*.98,SR*sc*.9);
 const s=sspr(c);g.save();g.translate(x,y);g.rotate(rot);g.scale(sc,sc);g.drawImage(s.c,-s.ax,-s.ay,s.w,s.h);g.restore()}
/* toolbox, seen from the front-top: handle, tray with three sockets, a lid that slides shut */
function box(g,x,y,c,got,lid,o={}){g.save();g.translate(x,y);if(o.sx)g.scale(o.sx,o.sy);
 g.fillStyle='rgba(22,26,70,.2)';rr(g,-40,-22,84,60,13);g.fill();
 g.lineCap=g.lineJoin='round';const hp=()=>{g.beginPath();g.moveTo(-15,-27);g.lineTo(-15,-33);g.quadraticCurveTo(-15,-39,-9,-39);g.lineTo(9,-39);g.quadraticCurveTo(15,-39,15,-33);g.lineTo(15,-27)};
 hp();g.strokeStyle=shade(c,-.52);g.lineWidth=7.5;g.stroke();hp();g.strokeStyle=shade(c,-.12);g.lineWidth=3.6;g.stroke();
 g.fillStyle=shade(c,-.45);rr(g,-42,-23,84,56,13);g.fill();
 const b=g.createLinearGradient(0,-28,0,26);b.addColorStop(0,shade(c,.22));b.addColorStop(1,shade(c,-.1));g.fillStyle=b;rr(g,-42,-28,84,54,13);g.fill();
 g.fillStyle='rgba(255,255,255,.34)';rr(g,-34,-24.6,68,3.6,1.8);g.fill();
 if(o.locked){g.fillStyle='rgba(40,50,80,.16)';rr(g,-36,-15,72,30,12);g.fill();
  g.strokeStyle='#f6f8fc';g.lineWidth=3.6;g.beginPath();g.arc(0,-3.5,6,Math.PI,0);g.stroke();g.fillStyle='#f6f8fc';rr(g,-9.5,-3.5,19,14.5,4.5);g.fill();g.fillStyle=shade(c,-.4);dot(g,0,2.6,2.4);g.fillRect(-1,2.6,2,5)}
 else{g.fillStyle=shade(c,-.48);rr(g,-36,-15,72,30,13);g.fill();g.fillStyle=shade(c,-.33);rr(g,-34.5,-12.4,69,27.4,11.5);g.fill();
  for(let i=0;i<3;i++){const sx=(i-1)*22;g.fillStyle=shade(c,-.6);dot(g,sx,0,9.6);g.fillStyle=shade(c,-.5);dot(g,sx,1.2,8);
   if(i<got){const s=sspr(c);g.drawImage(s.c,sx-s.ax*.84,-s.ay*.84,s.w*.84,s.h*.84)}}
  if(lid>0){g.save();rr(g,-42,-28,84,54,13);g.clip();const ly=-82+54*lid,lg=g.createLinearGradient(0,ly,0,ly+54);lg.addColorStop(0,shade(c,.36));lg.addColorStop(1,shade(c,.06));g.fillStyle=lg;g.fillRect(-42,ly,84,54);
   g.fillStyle=shade(c,-.3);g.fillRect(-42,ly+52,84,2);g.fillStyle='rgba(255,255,255,.4)';rr(g,-30,ly+7,60,4,2);g.fill();
   g.fillStyle='rgba(255,255,255,.92)';dot(g,0,ly+30,11.5);g.strokeStyle=shade(c,-.25);g.lineWidth=3.6;g.beginPath();g.moveTo(-5.2,ly+30.4);g.lineTo(-1.4,ly+34.2);g.lineTo(5.6,ly+25.8);g.stroke();g.restore()}}
 g.fillStyle='#f1f4fa';rr(g,-28,20.5,11,7.5,2.6);g.fill();rr(g,17,20.5,11,7.5,2.6);g.fill();g.fillStyle=shade(c,-.5);g.fillRect(-25,23.6,5,1.6);g.fillRect(20,23.6,5,1.6);
 g.restore()}
function mini(g,x,y,c){g.fillStyle=shade(c,-.45);rr(g,x-11,y-6,22,16,4.5);g.fill();g.fillStyle=c;rr(g,x-11,y-8,22,15,4.5);g.fill();g.fillStyle='rgba(255,255,255,.4)';rr(g,x-8,y-6,16,2.4,1.2);g.fill();
 g.strokeStyle=shade(c,-.4);g.lineWidth=2.4;g.lineCap='round';g.beginPath();g.moveTo(-4.5+x,y-8.6);g.lineTo(-4.5+x,y-11);g.lineTo(4.5+x,y-11);g.lineTo(4.5+x,y-8.6);g.stroke()}
function hand(g,x,y,press){g.save();g.translate(x+3,y+4+press*3);g.rotate(-.4);g.translate(0,17);g.scale(1.15-press*.1,1.15-press*.1);
 g.lineJoin='round';g.beginPath();g.moveTo(-3.6,0);g.lineTo(-3.6,-15);g.quadraticCurveTo(0,-19.5,3.6,-15);g.lineTo(3.6,-4);g.quadraticCurveTo(13.5,-5,13.5,3);g.lineTo(12.5,12);g.quadraticCurveTo(10,19.5,2,19.5);g.lineTo(-3,19.5);g.quadraticCurveTo(-10,17,-11.5,8);g.quadraticCurveTo(-12.5,1.5,-7,3.5);g.lineTo(-3.6,6.5);g.closePath();
 g.strokeStyle='#2b1d3a';g.lineWidth=3.2;g.stroke();g.fillStyle='#fff';g.fill();g.restore()}
function pegboard(g,x,y,w,h,r,plain){g.fillStyle='rgba(40,55,100,.16)';rr(g,x,y+4,w,h,r);g.fill();g.fillStyle='#b9c7db';rr(g,x,y,w,h,r);g.fill();
 const p=g.createLinearGradient(0,y,0,y+h);p.addColorStop(0,'#f8fafd');p.addColorStop(1,'#eaf0f7');g.fillStyle=p;rr(g,x+3,y+3,w-6,h-6,r-3);g.fill();
 if(plain)return;g.fillStyle='rgba(110,130,170,.2)';for(let yy=y+20;yy<y+h-10;yy+=22)for(let xx=x+20;xx<x+w-10;xx+=22)dot(g,xx,yy,1.7)}
const BG=[null,null];
function bg(plain){const k=plain?1:0;return BG[k]||(BG[k]=sprite(LW,LH,0,0,g=>{
 const s=g.createLinearGradient(0,0,0,LH);s.addColorStop(0,'#dbe6f3');s.addColorStop(1,'#c8d6e8');g.fillStyle=s;g.fillRect(0,0,LW,LH);
 g.fillStyle='rgba(255,255,255,.22)';for(let i=-LH;i<LW;i+=46){g.beginPath();g.moveTo(i,LH);g.lineTo(i+18,LH);g.lineTo(i+18+LH,0);g.lineTo(i+LH,0);g.fill()}
 /* shelf the toolboxes sit on */
 g.fillStyle='rgba(40,55,100,.16)';rr(g,8,64,384,88,18);g.fill();g.fillStyle='#9fb1cb';rr(g,8,60,384,88,18);g.fill();g.fillStyle='#b4c4da';rr(g,10,62,380,82,16);g.fill();
 for(let i=0;i<4;i++){g.fillStyle='rgba(50,65,110,.2)';rr(g,SX(i)-44,BOXY-30,88,62,15);g.fill()}
 pegboard(g,12,198,376,498,22,plain);
},2))}
const ICON={hole:'<circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="2.5" stroke-dasharray="4.2 3"/><path d="M12 8v8M8 12h8" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/>',
 box:'<rect x="3" y="9" width="18" height="11.5" rx="3" fill="none" stroke="currentColor" stroke-width="2.5"/><path d="M8.5 9V7a3.5 3.5 0 0 1 7 0v2" fill="none" stroke="currentColor" stroke-width="2.5"/><path d="M12 12.5v4.5M9.8 14.8h4.4" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
 hammer:'<path d="M5 20.5l8.5-8.5" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"/><path d="M9.5 6.5l3.5-3.5 8 8-3.5 3.5z" fill="currentColor" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>'};

/* ---- difficulty dials, eased from level 1 to 20 (then a slow creep in size only) ----
   N screws, nc colours, H spare holes the intended solution needs at once, pS how eagerly it parks a loose
   screw instead of boxing it, soft = the first boxes are fed straight off the top, big = how far upper plates
   are oversized (more screws buried), scl = everything drawn larger while the pile is small, y1 = bottom of the
   board. Big mode keeps every dial and multiplies the pile: about 2.2 times the screws on a board up to 2.6
   screens tall, which the player drags up and down. */
function dials(L,bigM){const i=Math.min(L,20)-1,f=i/19;
 const P={L,bigM,N:3*Math.round(5+f*10)+(L>20?3*Math.min(1,Math.floor((L-20)/4)):0),
  nc:[4,4,5,5,6,6,7,7,7,8,8,8,9,9,9,9,10,10,10,10][i],H:[1,2,2,2,3,3,3,3,3,3,3,3,3,3,4,4,4,4,4,4][i],
  pS:lerp(.3,.95,Math.min(1,f*1.5)),soft:L<=3,big:lerp(1.25,1.6,Math.min(1,f*1.6)),scl:lerp(1.3,1,Math.min(1,i/6)),y1:BY1};
 if(bigM){P.N=3*Math.round(P.N*2.2/3);P.y1=BY0+Math.round((BY1-BY0)*clamp(P.N*P.scl*P.scl/30,1,2.6));P.pS*=BIGP;P.soft=L<=BIGSOFT}
 return P}
/* ---- level generation: stack plates, find a real removal order, colour the screws from it.
   Written as generators so the next level can be built a few milliseconds at a time while this one is played. ---- */
function*build(P){let N=P.N,r=null,ord=null;
 for(let a=0;a<60&&!ord;a++){r=yield*tryGen(P,N);if(r){r.plates.forEach(p=>mass(p.sh));yield;ord=yield*solve(P,r.plates,r.screws)}if(!ord&&a%6===5&&N>12)N-=3}
 const{plates,screws}=r,off=rnd(0,PCOL.length-1),st=Math.min(.05,1.1/plates.length);
 for(const p of plates){p.col=PCOL[(p.id+off)%PCOL.length];Object.assign(p,plateSprites(p.sh,p.col),{com:p.sh.com,rg2:p.sh.rg2,x:p.x0,y:p.y0,a:p.a0,st:'fixed',w:0,flash:0,ap:-.12-p.id*st,piv:null});yield}
 screws.forEach(s=>Object.assign(s,{state:'board',rot:rand(-.6,.6),t:0,wig:0,cov:null,out:false}));
 return{P,plates,screws,queue:ord.queue,order:ord}}
function*tryGen(P,N){const plates=[],screws=[],Y1=P.y1,cyM=(BY0+Y1)/2;let fails=0;
 while(screws.length<N){const ly=plates.length,rem=N-screws.length,ks=(ly<2&&rem>5?[3,4,4]:[2,2,2,3,3,4]).filter(k=>rem-k===0||rem-k>=2),k=ks[rnd(0,ks.length-1)];let best=null,bs=-1e9;
  for(let c=0;c<220;c++){if(c%44===43)yield;SCL=P.scl*(ly<2?1:rand(1.1,P.big));
   const sh=mkShape(pickType(ly,k),k),a=[0,Math.PI/2,Math.PI/4,-Math.PI/4,rand(0,TAU)][rnd(0,4)],ca=Math.cos(a),sa=Math.sin(a);
   let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9;for(const[ex,ey,er]of sh.ext){const X=ex*ca-ey*sa,Y=ex*sa+ey*ca;x0=Math.min(x0,X-er);x1=Math.max(x1,X+er);y0=Math.min(y0,Y-er);y1=Math.max(y1,Y+er)}
   if(x1-x0>BX1-BX0||y1-y0>Y1-BY0)continue;
   let x=rand(BX0-x0,BX1-x1),y=rand(BY0-y0,Y1-y1);
   if(ly&&Math.random()<(ly<3?.5:.9)){const op=screws.filter(s=>!s.cv),pool=op.length&&Math.random()<.85?op:screws,s=pool[rnd(0,pool.length-1)],[ix,iy]=innerPt(sh);x=s.x-(ix*ca-iy*sa);y=s.y-(ix*sa+iy*ca);if(x<BX0-x0||x>BX1-x1||y<BY0-y0||y>Y1-y1)continue}
   const W=sh.sites.map(([lx,ly])=>[x+lx*ca-ly*sa,y+lx*sa+ly*ca]);
   if(W.some(w=>screws.some(s=>Math.hypot(s.x-w[0],s.y-w[1])<30)))continue;
   /* a lower screw must be clearly under this plate or clearly clear of it, never half and half */
   let cov=0,nw=0,bad=false;for(const s of screws){const d=wsdf(sh,x,y,a,s.x,s.y);if(d<=-5){cov++;if(!s.cv)nw++}else if(d<11){bad=true;break}}if(bad)continue;
   let on=0;for(const w of W)if(plates.some(p=>wsdf(p.sh,p.x0,p.y0,p.a0,w[0],w[1])<0))on++;
   if(ly>(P.bigM?4:2)&&!cov&&!on)continue;
   /* small boards gather the pile in the middle; a tall board spreads its first plates out instead */
   const sc=(cov?4:0)+Math.min(nw,8)*5+Math.min(cov-nw,3)-Math.max(0,cov-10)*3+on*.5-Math.hypot((x0+x1)/2+x-200,((y0+y1)/2+y-cyM)*.75)*(P.bigM?.002:ly<3?.02:.004)+rand(0,3);
   if(sc>bs){bs=sc;best={sh,x0:x,y0:y,a0:a,W}}}
  if(best)for(const s of screws)if(wsdf(best.sh,best.x0,best.y0,best.a0,s.x,s.y)<=-5)s.cv=true;
  if(!best){if(++fails>8)return null;continue}
  const pl={id:ly,sh:best.sh,x0:best.x0,y0:best.y0,a0:best.a0,pins:best.W.length};plates.push(pl);
  best.W.forEach((w,i)=>screws.push({pl,lx:pl.sh.sites[i][0],ly:pl.sh.sites[i][1],x:w[0],y:w[1],layer:ly}))}
 return{plates,screws}}
/* Build the intended solution and colour the screws from it in one pass, using the same cover rule as play
   (a plate on its last screw is taken at its hanging pose). Two boxes are open, as in play. A screw that was
   already lying free when the open boxes arrived gets the colour of a later box, so the solution parks it in a
   spare hole (never more than H at once); the boxes are fed by screws that came free afterwards. So matching
   screws have to be dug for. Open and promised boxes always differ in colour, so every screw has one home. */
function*solve(P,plates,screws){const left=new Set(screws),pins=plates.map(p=>p.pins),out=[];let last=null;
 const B=screws.length/3,nc=P.nc,cm=shuffle(SCOL.slice()).slice(0,nc),use=cm.map(()=>0),queue=[],act=[null,null],plan=[],H=Math.min(P.H,nc-2),pS=P.pS;let made=0,held=0;
 /* least recently used colour: a colour comes round again as late as possible, so a stray parked too early stays parked */
 const mk=()=>{if(made>=B)return null;const u=[...act,...plan].filter(Boolean).map(b=>b.c);let cs=cm.map((_,k)=>k).filter(k=>!u.includes(k));
  const m=Math.min(...cs.map(k=>use[k]));cs=cs.filter(k=>use[k]===m);const c=cs[rnd(0,cs.length-1)];use[c]=++made;queue.push(cm[c]);return{c,n:0,pre:0}};
 const fill=i=>{const b=plan.length?plan.shift():mk();act[i]=b;if(b){b.t0=out.length-.5;if(b.pre){held-=b.pre;b.n=b.pre;b.pre=0}}};
 fill(0);fill(1);act[0].t0=act[1].t0=P.soft?-1:.5;
 const pose=p=>{if(pins[p.id]>1)return[p.x0,p.y0,p.a0];let s;for(const q of left)if(q.pl===p){s=q;break}return pinPose(s,p.a0+hangAng(p.sh,p.a0,s.lx,s.ly))};
 const pick=a=>{const w=a.map(s=>s.pl===last?10:pins[s.pl.id]===1?6:pins[s.pl.id]===2?3:1);let r=Math.random()*w.reduce((x,y)=>x+y,0),i=0;while((r-=w[i])>0&&i<a.length-1)i++;return a[i]};
 while(left.size){if(out.length%5===4)yield;const Pl=plates.filter(p=>pins[p.id]>0).map(p=>[p,pose(p)]);
  const free=[...left].filter(s=>!Pl.some(([p,q])=>p.id>s.layer&&wsdf(p.sh,q[0],q[1],q[2],s.x,s.y)<COVER));
  if(!free.length)return null;for(const s of free)if(s.fa==null)s.fa=out.length;
  const live=[0,1].filter(i=>act[i]),isF=s=>live.some(i=>s.fa>act[i].t0),fresh=free.filter(isF),stale=free.filter(s=>!isF(s));
  const old=plan.filter(b=>b.pre<2),can=held<H&&(old.length||made<B);let s,stray;
  if(can&&stale.length&&(!fresh.length||Math.random()<pS)){s=pick(stale);stray=true}
  else if(fresh.length)s=pick(fresh);
  else{s=pick(free);stray=can&&Math.random()<.5}
  if(stray){let b=old.length&&(made>=B||Math.random()<.5)?old[rnd(0,old.length-1)]:null;if(!b){b=mk();plan.push(b)}b.pre++;held++;s.c=cm[b.c]}
  last=s.pl;left.delete(s);pins[s.pl.id]--;out.push(s);
  if(!stray){const f=live.filter(i=>s.fa>act[i].t0),pool=f.length?f:live,i=pool[rnd(0,pool.length-1)];s.c=cm[act[i].c];if(++act[i].n===3)fill(i)}}
 out.queue=queue;return out}
/* levels are built ahead: the one being played leaves behind a job for a retry and one for the next level */
const JOBS={},jkey=(L,b)=>(b?'B':'S')+L;
function job(L,b){const k=jkey(L,b);return JOBS[k]||(JOBS[k]={it:build(dials(L,b)),res:null})}
function pump(ms){const t0=performance.now();for(const k in JOBS){const j=JOBS[k];while(!j.res){const r=j.it.next();if(r.done){j.res=r.value;break}if(performance.now()-t0>ms)return false}}return true}
function take(L,b){const j=job(L,b);while(!j.res){const r=j.it.next();if(r.done)j.res=r.value}delete JOBS[jkey(L,b)];return j.res}
function idle(){if(!pump(5))setTimeout(idle,40)}
const isBig=()=>!!(AP.big&&AP.big()),lvKey=()=>AP.lvKey?AP.lvKey('screws'):'screwsLevel';

const Game={
 bestLine(){let n=0;for(const key of['screwsStars','screwsStarsBig']){const m=store.get(key,{});for(const k in m)n+=m[k]}return n?'★ '+n:''},
 begin(arc){this.arc=arc||null;this.bigM=!arc&&isBig();this.level=arc?Math.min(arc.level*2-1,9):store.get(lvKey(),1);this.setup()},
 setup(){
  const L=this.level,B=!!this.bigM;
  Object.assign(this,{t:0,over:false,winT:0,shake:0,idle:0,hint:null,hopT:0,strays:0,done:0,holdN:5,hammer:false,stuck:0,qi:0,holeT:0,cam:0,camV:0,drag:null});
  this.fx=new FX();this.fxS=new FX();this.hold=[null,null,null,null,null,null];this.uses={hole:1,box:1,hammer:1};
  const r=take(L,B);Object.assign(this,{P:r.P,plates:r.plates,screws:r.screws,queue:r.queue,order:r.order,N:r.P.N,nc:r.P.nc,H:r.P.H});
  this.camMax=B?Math.max(0,r.P.y1-BY1):0;
  for(const k in JOBS)delete JOBS[k];job(L,B);if(!this.arc)job(L+1,B);
  this.slots=[0,1,2,3].map(i=>i<2?{i,st:'in',t:-.3-i*.14,sq:0,nx:[],box:this.newBox()}:{i,st:'locked',t:0,sq:0,nx:[],box:null});
  this.tapAt=.35+this.plates.length*Math.min(.05,1.1/this.plates.length);
  hud('Screw Loose','','');
  dock([{id:'hole',label:'Hole',icon:ICON.hole,n:1,fn:()=>this.addHole(),aria:'Add a sixth spare hole'},{id:'box',label:'Box',icon:ICON.box,n:1,fn:()=>this.addBox(),aria:'Unlock another toolbox'},{id:'hammer',label:'Smash',icon:ICON.hammer,n:1,fn:()=>this.hammerOn(),aria:'Smash one plate'}]);
  if(L===1&&!this.arc)toast(B?'Drag the board to see the whole pile':'Tap a screw that no plate is covering');
 },
 newBox(){return this.qi<this.queue.length?{c:this.queue[this.qi],idx:this.qi++,res:0,got:0}:null},
 hx(i){return 200+(i-(this.holdN-1)/2)*36},
 /* the box a screw of this colour may claim: an open one, or the one already on its way to a slot */
 findBox(c){let b=null;for(const q of this.slots)for(const x of[q.st==='open'||q.st==='in'?q.box:null,...q.nx])if(x&&x.c===c&&x.res<3&&(!b||x.idx<b.box.idx))b={slot:q,box:x};return b},
 claim(b){const k=b.box.res++;if(b.box.res===3){const n=this.newBox();if(n)b.slot.nx.push(n)}return{slot:b.slot,box:b.box,k}},
 ready(T){return T.slot.box===T.box&&T.slot.st==='open'},
 covering(s){for(let i=this.plates.length-1;i>s.layer;i--){const p=this.plates[i];if((p.st==='fixed'||p.st==='hang')&&wsdf(p.sh,p.x,p.y,p.a,s.x,s.y)<COVER)return p}return null},
 /* Small: a touch is a tap. Big: the board scrolls, so a touch is a tap only if the finger lifts without dragging. */
 down(p){if(!this.camMax){this.tap(p);return}this.camV=0;this.drag={p,cam:this.cam,mv:false,on:p.y>PT-4&&p.y<PB+4,lt:performance.now()}},
 move(p){const d=this.drag;if(!d||!d.on)return;const dy=p.y-d.p.y;if(!d.mv&&Math.abs(dy)>9)d.mv=true;if(!d.mv)return;
  const c=clamp(d.cam-dy,0,this.camMax),now=performance.now();this.camV=lerp(this.camV,(c-this.cam)/Math.max(.008,(now-d.lt)/1000),.5);d.lt=now;this.cam=c;this.idle=0},
 up(){const d=this.drag;this.drag=null;if(!d)return;if(d.mv){if(performance.now()-d.lt>90)this.camV=0;return}if(d.on)this.tap({x:d.p.x,y:d.p.y+this.cam})},
 key(k,on){if(!this.camMax||!on)return false;const d=k==='ArrowDown'||k==='PageDown'?1:k==='ArrowUp'||k==='PageUp'?-1:0;if(!d)return false;this.camV=d*900;return true},
 /* p is in board coordinates */
 tap(p){
  if(this.over||this.winT||this.t<this.tapAt)return;this.idle=0;this.hint=null;const cam=this.cam;
  if(this.hammer){this.hammer=false;
   for(let i=this.plates.length-1;i>=0;i--){const q=this.plates[i];if((q.st==='fixed'||q.st==='hang')&&wsdf(q.sh,q.x,q.y,q.a,p.x,p.y)<0){this.smash(q);return}}
   toast('Hammer put away');return}
  let best=null,bd=25;for(const s of this.screws){if(s.state!=='board')continue;const d=Math.hypot(s.x-p.x,s.y-p.y)+(s.cov?9:0);if(d<bd){bd=d;best=s}}
  if(!best)return;
  if(best.cov){best.wig=1;best.cov.flash=1;sfx.nope();this.fx.text(best.x,best.y-16-cam,'Covered','#fff',13,.6);return}
  const b=this.findBox(best.c);
  if(b)best.tgt=this.claim(b);
  else{let i=0;while(i<this.holdN&&this.hold[i])i++;
   if(i>=this.holdN){best.wig=1;this.shake=.3;sfx.nope();toast('No spare hole for that colour');return}
   this.hold[i]=best;best.tgt={hold:i};this.strays++}
  best.state='unscrew';best.t=0;S.unscrew();this.fx.ring(best.x,best.y-cam,9,'rgba(255,255,255,.9)')},
 /* the screw has left its hole: its plate loses a pin, and may start to swing or fall */
 release(s){s.out=true;const p=s.pl;if(p.st==='gone'||p.st==='fall')return;p.pins--;
  if(p.pins===1){const q=this.screws.find(q=>q.pl===p&&!q.out);p.piv=q;p.st='hang';p.w=0;p.hd=[p.com[0]-q.lx,p.com[1]-q.ly];p.d=Math.hypot(p.hd[0],p.hd[1]);if(p.d>=4)S.creak()}
  else if(p.pins<=0){const c=Math.cos(p.a),si=Math.sin(p.a);let vx=0,vy=0;
   if(p.st==='hang'){const rx=p.hd[0]*c-p.hd[1]*si,ry=p.hd[0]*si+p.hd[1]*c;vx=-p.w*ry;vy=p.w*rx}
   p.cx=p.x+p.com[0]*c-p.com[1]*si;p.cy=p.y+p.com[0]*si+p.com[1]*c;p.vx=vx+rand(-30,30);p.vy=vy-90;if(Math.abs(p.w)<.7)p.w+=rand(.6,1.8)*(Math.random()<.5?-1:1);p.st='fall';p.piv=null;S.drop()}},
 smash(p){const cam=this.cam,c=Math.cos(p.a),si=Math.sin(p.a),cols=[p.col,shade(p.col,.35),shade(p.col,-.2),'#fff'];
  for(const[ex,ey]of p.sh.ext)this.fx.burst(p.x+ex*c-ey*si,p.y+ex*si+ey*c-cam,cols,8,190);
  const cx=p.x+p.com[0]*c-p.com[1]*si,cy=p.y+p.com[0]*si+p.com[1]*c-cam;this.fx.ring(cx,cy,26,'#fff');this.fx.text(cx,cy-10,'Smash!','#fff',20);
  p.st='gone';p.pins=0;this.shake=.25;S.smash();dockSet('hammer',--this.uses.hammer)},
 addHole(){if(this.uses.hole<=0||this.winT)return;this.uses.hole=0;this.holdN=6;this.over=false;this.stuck=0;this.holeT=1;dockSet('hole',0);closeModal();this.fx.puff(this.hx(5),HY,'rgba(255,255,255,.9)',12,50,6);this.fx.ring(this.hx(5),HY,12,'#fff');sfx.go()},
 addBox(){if(this.over||this.winT||this.uses.box<=0)return;const q=this.slots.find(q=>q.st==='locked');if(!q)return;
  if(this.qi>=this.queue.length){toast('No toolboxes left to open');sfx.nope();return}
  q.box=this.newBox();q.st='in';q.t=0;dockSet('box',--this.uses.box);this.fx.burst(SX(q.i),BOXY,['#fff','#c9d3e6',q.box.c],18,170);this.fx.ring(SX(q.i),BOXY,30,'#fff');sfx.go();this.idle=0;this.hint=null},
 hammerOn(){if(this.over||this.winT||this.uses.hammer<=0)return;this.hammer=!this.hammer;if(this.hammer){toast('Tap a plate to smash it');sfx.tap()}},
 tpos(s){const T=s.tgt;return T.slot?[SX(T.slot.i)+(T.k-1)*22,s.hov?BOXY-32:BOXY]:[this.hx(T.hold),HY]},
 fpos(s){const[tx,ty]=this.tpos(s),u=clamp(s.t,0,1),e=u*u*(3-2*u),cx=s.fx*.65+tx*.35,cy=Math.min(s.fy,ty)-Math.min(42,Math.hypot(tx-s.fx,ty-s.fy)*.35),v=1-e;
  return[v*v*s.fx+2*v*e*cx+e*e*tx,v*v*s.fy+2*v*e*cy+e*e*ty,e]},
 update(dt){
  pump(2.5);
  if(!this.drag&&Math.abs(this.camV)>4){this.cam=clamp(this.cam+this.camV*dt,0,this.camMax);this.camV*=Math.exp(-5*dt);if(this.cam<=0||this.cam>=this.camMax)this.camV=0}
  this.t+=dt;this.idle+=dt;if(this.shake>0)this.shake-=dt;if(this.holeT>0)this.holeT-=dt*2;this.hopT-=dt;
  for(const p of this.plates){if(p.ap<1)p.ap+=dt/.3;if(p.flash>0)p.flash-=dt*2.6;
   if(p.st==='hang'){for(let k=0;k<2;k++){const h=dt/2,c=Math.cos(p.a),si=Math.sin(p.a);if(p.d>=4)p.w+=GRAV*(p.hd[0]*c-p.hd[1]*si)/(p.rg2+p.d*p.d)*h;p.w*=Math.exp(-1.5*h);p.a+=p.w*h}
    const q=pinPose(p.piv,p.a);p.x=q[0];p.y=q[1]}
   else if(p.st==='fall'){p.vy+=GRAV*dt;p.cx+=p.vx*dt;p.cy+=p.vy*dt;p.a+=p.w*dt;const c=Math.cos(p.a),si=Math.sin(p.a);p.x=p.cx-(p.com[0]*c-p.com[1]*si);p.y=p.cy-(p.com[0]*si+p.com[1]*c);if(p.cy>(this.camMax?this.P.y1+340:LH+260))p.st='gone'}}
  let left=0,moving=false;
  for(const s of this.screws){if(s.wig>0)s.wig-=dt*3;
   if(s.state==='board'){s.cov=this.covering(s);left++}
   else if(s.state==='unscrew'){left++;moving=true;s.t+=dt/.2;if(s.t>=1){this.release(s);Object.assign(s,{state:'fly',hov:!!s.tgt.slot&&!this.ready(s.tgt),t:0,fx:s.x,fy:clamp(s.y-this.cam,PT-30,PB+30),sc0:1.42,dur:.34+Math.hypot(s.x-200,s.y-this.cam-BOXY)/2400,tr:0});sfx.whoosh()}}
   else if(s.state==='fly'){left++;moving=true;s.t+=dt/s.dur;s.rot+=dt*15;const[x,y]=this.fpos(s);s.tr-=dt;if(s.tr<=0){s.tr=.028;this.fx.puff(x,y,shade(s.c,.45),1,7,2.6)}
    if(s.t>=1){const T=s.tgt;
     if(s.hov){s.state='hover';s.t=0}
     else if(T.slot){s.rot=rand(-.5,.5);const q=T.slot,b=T.box;s.state='boxed';left--;b.got++;q.sq=1;S.clunk(b.got);this.fx.ring(x,y,8,'#fff');
      if(b.got===3){q.st='closing';q.t=0;S.lid()}}
     else{s.rot=rand(-.5,.5);s.state='held';S.spare();this.fx.ring(x,y,8,'rgba(255,255,255,.8)')}}}
   else if(s.state==='hover'){left++;moving=true;s.t+=dt;s.rot+=dt*5;if(this.ready(s.tgt)){const[x,y]=this.tpos(s);Object.assign(s,{state:'fly',hov:false,t:0,fx:x,fy:y+Math.sin(s.t*7)*2.5,sc0:1.08,dur:.17,tr:0})}}
   else if(s.state==='held')left++}
  /* spare screws hop into a matching box as soon as one is open */
  if(this.hopT<=0)for(let i=0;i<this.holdN;i++){const s=this.hold[i];if(!s||s.state!=='held')continue;const b=this.findBox(s.c);if(!b)continue;
   this.hold[i]=null;s.tgt=this.claim(b);Object.assign(s,{state:'fly',hov:!this.ready(s.tgt),t:0,fx:this.hx(i),fy:HY,sc0:.95,dur:.3,tr:0});this.hopT=.1;moving=true;sfx.pop(i);break}
  for(const q of this.slots){if(q.sq>0)q.sq-=dt*5;
   if(q.st==='in'){moving=true;q.t+=dt/.28;if(q.t>=1){q.st='open';q.sq=.6;sfx.park()}}
   else if(q.st==='closing'){moving=true;q.t+=dt/.2;if(q.t>=1){q.st='out';q.t=0;this.done++;sfx.go();this.fx.burst(SX(q.i),BOXY,[q.box.c,shade(q.box.c,.4),'#fff'],16,170);this.fx.text(SX(q.i),BOXY+44,'Packed!','#fff',15)}}
   else if(q.st==='out'){moving=true;q.t+=dt/.28;if(q.t>=1){q.box=q.nx.shift()||null;q.st=q.box?'in':'empty';q.t=0}}}
  this.fx.update(dt);this.fxS.update(dt);
  const B=this.queue.length;let fr=0;for(let i=0;i<this.holdN;i++)if(!this.hold[i])fr++;
  setSub(`Level ${this.level} · ${left} to go`);setPill(`${this.done}/${B} boxes`,fr<=1&&left>0);
  if(this.over)return;
  if(this.winT||(!left&&!moving)){if(!this.winT){sfx.win();this.fxS.confetti()}this.winT+=dt;if(this.winT>1.7)this.win();return}
  if(moving){this.stuck=0;return}
  const can=s=>s.state==='board'&&!s.cov;
  if(!fr){this.stuck+=dt;if(this.stuck>.45)this.lose()}else this.stuck=0;
  if(this.idle>(this.level===1&&!this.arc?1.6:9)&&!this.hint&&this.t>this.tapAt)this.hint=this.screws.find(s=>can(s)&&this.findBox(s.c))||null;
 },
 lose(){this.over=true;sfx.lose();this.shake=.4;const b=[];
  if(this.uses.hole>0)b.push({t:'Add a spare hole',p:1,f:()=>this.addHole()});
  if(this.arc){if(!b.length){AP.arcade.end(false);return}b.push({t:'Give up this round',f:()=>AP.arcade.end(false)})}
  else b.push({t:'Try again',p:!b.length,f:()=>this.setup()},{t:'Menu',f:()=>location.hash=''});
  modal({title:'Out of space',text:'Every spare hole is full, so the next stray screw has nowhere to go.',btns:b})},
 win(){this.over=true;const N=this.screws.length,st=this.strays<=Math.max(1,N>>3)?3:this.strays<=N>>2?2:1;
  if(this.arc){AP.arcade.end(true,80+st*40);return}
  const sk=this.bigM?'screwsStarsBig':'screwsStars',m=store.get(sk,{});m[this.level]=Math.max(st,m[this.level]||0);store.set(sk,m);
  this.level++;store.set(lvKey(),this.level);
  const txt=this.strays?`${this.strays} ${this.strays===1?'screw':'screws'} had to wait in a spare hole.`:'Not one screw needed a spare hole.';
  modal({title:'All unscrewed!',stars:st,text:`${N} screws packed into ${N/3} toolboxes. ${txt}`,btns:[{t:'Next level',p:1,f:()=>this.setup()},{t:'Menu',f:()=>location.hash=''}]})},
 drawPlate(g,p){const u=p.ap;if(u<=0)return;const sc=u>=1?1:eob(u),c=Math.cos(p.a),si=Math.sin(p.a),f=Math.max(0,p.flash);
  g.save();g.translate(p.x+(f?Math.sin(this.t*70)*f*2.5:0),p.y);g.rotate(p.a);
  if(sc!==1){g.translate(p.com[0],p.com[1]);g.scale(sc,sc);g.translate(-p.com[0],-p.com[1])}
  const lift=p.st==='fall'?9:p.st==='hang'?5:4,ox=lift*.6,oy=lift;
  g.globalAlpha=.3*Math.min(1,u);g.drawImage(p.sha.c,-p.sha.ax+ox*c+oy*si,-p.sha.ay-ox*si+oy*c,p.sha.w,p.sha.h);
  g.globalAlpha=Math.min(1,u*2)*(.74+.26*f);g.drawImage(p.spr.c,-p.spr.ax,-p.spr.ay,p.spr.w,p.spr.h);
  g.restore();g.globalAlpha=1},
 draw(g){
  const t=this.t,cam=this.cam,scr=this.camMax>0;blit(g,bg(scr),0,0);
  g.save();if(this.shake>0)g.translate(Math.sin(t*70)*this.shake*8,0);
  g.save();
  if(scr){rr(g,15,PT,370,PB-PT,19);g.clip();g.fillStyle='rgba(110,130,170,.2)';for(let yy=218-cam%22;yy<PB;yy+=22)for(let xx=32;xx<378;xx+=22)dot(g,xx,yy,1.7);g.translate(0,-cam)}
  /* the pile, bottom layer first; each plate is followed by the screws that sit in it */
  const by=[];for(const s of this.screws)if(s.state==='board')(by[s.layer]||(by[s.layer]=[])).push(s);
  const hv=this.hint&&this.hint.state==='board'?this.hint:null;
  for(const p of this.plates){if(p.st!=='gone')this.drawPlate(g,p);
   const u=p.ap;if(u<=0||!by[p.id])continue;const sc=u>=1?1:eob(u);
   for(const s of by[p.id]){const w=s.wig>0?Math.sin(s.wig*22)*s.wig*3:0,h=s===hv?.1+.08*Math.sin(t*7):0;
    if(s===hv){g.strokeStyle=`rgba(255,255,255,${.65+.35*Math.sin(t*7)})`;g.lineWidth=3;g.beginPath();g.arc(s.x,s.y,SR+4+Math.sin(t*7),0,TAU);g.stroke()}
    screw(g,s.x+w,s.y,s.c,s.rot,sc*(1+h))}}
  /* covered screws show through the stack as ghosts, so their colours can be planned around */
  {g.globalAlpha=.58;for(const s of this.screws)if(s.state==='board'&&s.cov&&s.pl.ap>=1){const q=sspr(s.c);g.drawImage(q.c,s.x-q.ax*.9,s.y-q.ay*.9,q.w*.9,q.h*.9)}g.globalAlpha=1}
  g.restore();
  if(scr){ /* edges of the window: a soft fade, an arrow where there is more board, lit when a screw that fits an open box is that way */
   let up=false,dn=false;for(const s of this.screws)if(s.state==='board'&&!s.cov&&this.findBox(s.c)){if(s.y-cam<PT+6)up=true;else if(s.y-cam>PB-6)dn=true}
   for(const[on,y,d,hit]of[[cam>2,PT,1,up],[cam<this.camMax-2,PB,-1,dn]]){if(!on)continue;
    const f=g.createLinearGradient(0,y,0,y+d*30);f.addColorStop(0,'rgba(190,203,224,.95)');f.addColorStop(1,'rgba(190,203,224,0)');g.fillStyle=f;g.fillRect(15,Math.min(y,y+d*30),370,30);
    const cy=y+d*17,pu=hit?.5+.5*Math.sin(t*8):0,w=hit?26+pu*3:20;g.fillStyle=hit?'#ffd23f':'rgba(57,69,107,.75)';rr(g,200-w,cy-10,w*2,20,10);g.fill();
    g.strokeStyle=hit?'#2b1d3a':'#fff';g.lineWidth=3;g.lineCap=g.lineJoin='round';g.beginPath();g.moveTo(193,cy+d*3.5);g.lineTo(200,cy-d*3.5);g.lineTo(207,cy+d*3.5);g.stroke()}
   const th=(PB-PT-24)*(PB-PT)/(PB-PT+this.camMax),ty=PT+12+(PB-PT-24-th)*(cam/this.camMax);g.fillStyle='rgba(57,69,107,.16)';rr(g,378.5,PT+12,4,PB-PT-24,2);g.fill();g.fillStyle='rgba(57,69,107,.55)';rr(g,378.5,ty,4,th,2);g.fill()}
  /* toolboxes */
  const B=this.queue.length;
  for(const q of this.slots){const x=SX(q.i);
   if(q.st==='locked'){box(g,x,BOXY,'#a4aec3',0,0,{locked:true});continue}
   if(q.st==='empty'||(q.st==='in'&&q.t<=0)){g.strokeStyle='rgba(255,255,255,.45)';g.lineWidth=2;g.setLineDash([6,6]);rr(g,x-38,BOXY-24,76,50,12);g.stroke();g.setLineDash([]);
    if(q.st==='empty'){g.strokeStyle='rgba(255,255,255,.6)';g.lineWidth=4;g.lineCap=g.lineJoin='round';g.beginPath();g.moveTo(x-9,BOXY+1);g.lineTo(x-2,BOXY+8);g.lineTo(x+10,BOXY-7);g.stroke()}continue}
   let y=BOXY,lid=0,sx=1,sy=1;const sq=Math.max(0,q.sq);
   if(q.st==='in')y=BOXY-130*(1-eob(clamp(q.t,0,1)));
   else if(q.st==='closing'){lid=smooth(clamp(q.t,0,1));sy=1-.05*Math.sin(q.t*Math.PI)}
   else if(q.st==='out'){lid=1;const u=clamp(q.t,0,1);y=BOXY+10*Math.sin(Math.min(1,u*3)*Math.PI)*.6-190*Math.max(0,u-.28)*Math.max(0,u-.28)/.52;sx=1+.08*Math.sin(Math.min(1,u*3)*Math.PI);sy=2-sx}
   else{sx=1+sq*.05;sy=1-sq*.06;y+=sq*2}
   box(g,x,y,q.box.c,q.box.got,lid,{sx,sy})}
  /* spare-hole rail */
  const n=this.holdN,rw=n*36+18;let fr=0;for(let i=0;i<n;i++)if(!this.hold[i])fr++;
  g.fillStyle='rgba(22,26,70,.22)';rr(g,200-rw/2,HY-14,rw,34,17);g.fill();g.fillStyle='#39456b';rr(g,200-rw/2,HY-17,rw,34,17);g.fill();g.fillStyle='#4a588a';rr(g,200-rw/2+3,HY-15,rw-6,13,9);g.fill();
  if(fr<=1){const pu=.5+.5*Math.sin(t*9);g.strokeStyle=`rgba(255,${70+pu*70},${90+pu*60},${fr?.75:1})`;g.lineWidth=3;rr(g,200-rw/2-1.5,HY-18.5,rw+3,37,18.5);g.stroke()}
  for(let i=0;i<n;i++){const x=this.hx(i),k=i===5&&this.holeT>0?1+this.holeT*.5:1;g.fillStyle='#232b47';dot(g,x,HY,10.6*k);g.fillStyle='#1a2038';dot(g,x,HY+1.2,8.6*k);g.fillStyle='rgba(255,255,255,.12)';g.beginPath();g.arc(x,HY,10.6*k,.15*Math.PI,.85*Math.PI);g.arc(x,HY-1.4,10.6*k,.85*Math.PI,.15*Math.PI,true);g.fill();
   const s=this.hold[i];if(s&&s.state==='held')screw(g,x,HY,s.c,s.rot,.95)}
  /* what is coming next */
  if(this.qi<B){label(g,'NEXT',364,HY-13,9.5,'#5b6b8f','',0);for(let i=0;i<2&&this.qi+i<B;i++){g.globalAlpha=i?.6:1;mini(g,351+i*26,HY+5,this.queue[this.qi+i])}g.globalAlpha=1}
  label(g,fr===0?'FULL':'SPARE',36,HY-13,9.5,fr===0?'#e0344a':'#5b6b8f','',0);label(g,`${n-fr}/${n}`,36,HY+3,15,fr<=1?'#e0344a':'#39456b','',0);
  /* screws in the air */
  for(const s of this.screws){
   if(s.state==='unscrew'){const u=clamp(s.t,0,1),e=smooth(u);if(s.y-cam>PT-40&&s.y-cam<PB+40)screw(g,s.x,s.y-cam-e*7,s.c,s.rot+e*TAU*1.5,1+e*.42,e*7)}
   else if(s.state==='hover'){const[x,y]=this.tpos(s);screw(g,x,y+Math.sin(s.t*7)*2.5,s.c,s.rot,1.08,9)}
   else if(s.state==='fly'){const[x,y,e]=this.fpos(s),tsc=s.hov?1.08:s.tgt.slot?.84:.95;screw(g,x,y,s.c,s.rot,lerp(s.sc0,tsc,e)+Math.sin(e*Math.PI)*.12,(1-e)*7)}}
  this.fx.draw(g);
  if(hv&&this.level===1&&!this.arc&&hv.y-cam>PT&&hv.y-cam<PB-20){const pr=Math.max(0,Math.sin(t*5));hand(g,hv.x,hv.y-cam,pr)}
  if(this.hammer){const a=.75+.25*Math.sin(t*8);g.globalAlpha=a;label(g,'Tap a plate to smash it',LW/2,214,17,'#fff','#2b1d3a',5);g.globalAlpha=1}
  g.restore();
  this.fxS.draw(g);
  if(t<1.5){const a=clamp((1.5-t)*2.5,0,1),s=1+Math.max(0,.25-t)*2.4;g.globalAlpha=a;g.save();g.translate(LW/2,330);g.scale(s,s);label(g,'Level '+this.level,0,0,46,'#fff','#2b1d3a',9);g.restore();g.globalAlpha=1}
  if(this.winT>0){const u=clamp(this.winT/.35,0,1),s=.5+smooth(u)*.5+Math.max(0,.2-Math.abs(this.winT-.35))*.8;g.globalAlpha=u;g.save();g.translate(LW/2,420);g.scale(s,s);label(g,'All unscrewed!',0,0,38,'#ffd23f','#2b1d3a',8);g.restore();g.globalAlpha=1}
 },
 /* animated card picture for the menu (320x180) */
 art(g,t){
  const A=this.A||(this.A=(()=>{const mk=(prims,sites,col)=>{const sh=mass(fin({prims,sites}));return Object.assign(plateSprites(sh,col),{sh})};return{
   blob:mk([{t:'disc',x:-30,y:6,r:33},{t:'disc',x:26,y:-8,r:31},{t:'disc',x:6,y:26,r:29}],[[-30,6],[26,-8],[6,26]],PCOL[0]),
   slab:mk([{t:'poly',pts:[[-34,-22],[34,-22],[34,22],[-34,22]],r:14}],[[-34,-22],[34,-22],[34,22],[-34,22]],PCOL[3]),
   bar:mk([cap(0,0,74,0,15)],[[0,0],[74,0]],PCOL[2]),
   ell:mk([cap(0,0,52,0,15),cap(0,0,0,44,15)],[[0,0],[52,0],[0,44]],PCOL[1])}})());
  const put=(o,x,y,a,al=.86)=>{g.save();g.translate(x,y);g.rotate(a);const c=Math.cos(a),s=Math.sin(a);g.globalAlpha=.28;g.drawImage(o.sha.c,-o.sha.ax+2*c+4*s,-o.sha.ay-2*s+4*c,o.sha.w,o.sha.h);g.globalAlpha=al;g.drawImage(o.spr.c,-o.spr.ax,-o.spr.ay,o.spr.w,o.spr.h);g.restore();g.globalAlpha=1};
  const R=COL[0],Bl=COL[1],Y=COL[3],Gn=COL[2];
  g.fillStyle='#d3dfee';g.fillRect(0,0,320,180);
  g.fillStyle='#9fb1cb';rr(g,8,5,304,50,12);g.fill();g.fillStyle='#b4c4da';rr(g,10,7,300,45,10);g.fill();
  pegboard(g,8,62,304,128,14);
  const T=3.2,u=(t%T)/T,n=Math.floor(t/T)%3;
  /* pile */
  put(A.blob,86,122,.1);screw(g,86-30,125,Y,.2,.9);screw(g,112,113,Bl,-.3,.9);screw(g,91,148,R,.4,.9);
  put(A.slab,226,122,-.06);screw(g,194,102,Gn,.1,.9);screw(g,261,98,Y,-.2,.9);screw(g,258,142,Bl,.5,.9);
  put(A.ell,132,96,.25);screw(g,132,96,R,0,.9);screw(g,182,109,Gn,.3,.9);
  /* a bar on its last screw, swinging */
  const sw=Math.PI/2+Math.sin(t*2.6)*.5*Math.exp(-((t%T))*.25);put(A.bar,160,74,sw);screw(g,160,74,Bl,.2,.9);
  /* toolboxes */
  const bs=.56,bx=i=>50+i*73;
  g.save();g.translate(0,31);g.scale(bs,bs);
  box(g,bx(0)/bs,0,R,Math.min(3,n+(u>.72?1:0)),0);box(g,bx(1)/bs,0,Bl,1,0);box(g,bx(2)/bs,0,'#a4aec3',0,0,{locked:true});box(g,bx(3)/bs,0,'#a4aec3',0,0,{locked:true});g.restore();
  /* one screw unscrews and flies to its box */
  const fx0=196,fy0=142,tx=bx(0)+(Math.min(2,n)-1)*22*bs,ty=31;
  if(u<.3)screw(g,fx0,fy0,R,.3,.9);
  else if(u<.42){const e=smooth((u-.3)/.12);screw(g,fx0,fy0-e*5,R,.3+e*TAU*1.5,.9+e*.4,e*5)}
  else if(u<.72){const e=smooth((u-.42)/.3),v=1-e,cx=fx0*.65+tx*.35,cy=ty-26;screw(g,v*v*fx0+2*v*e*cx+e*e*tx,v*v*(fy0-5)+2*v*e*cy+e*e*ty,R,t*14,lerp(1.3,.5,e),(1-e)*5)}
 }
};
setTimeout(()=>{try{job(store.get('screwsLevel',1),false);job(store.get('screwsLevelBig',1),true);idle()}catch(e){}},400);
AP.register('screws',Game,{big:true,title:'Screw Loose',blurb:"Plates are pinned in a pile. Tap any screw nothing is covering and it flies to the toolbox of its colour. Free a plate and it swings, then drops. Strays wait in five spare holes: fill all five and you're out of space."});
})();
