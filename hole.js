'use strict';
/* GOBBLE HOLE: steer a growing hole around a room and swallow the target list before time runs out. */
(()=>{
const{$,LW,LH,TAU,COL,rnd,rand,clamp,lerp,smooth,shuffle,store,shade,rr,dot,ell,label,sprite,blit,sfx,FX,toast,modal,hud,setSub,setPill,dock}=AP;
const K=.78;                       /* ground foreshortening: the room is seen from above at a tilt */
const HR=[24,32,41,51,62,74,88],HX=[0,40,120,250,440,700,1050],ZOOM=[1,.95,.9,.84,.78,.72,.67];
const WALL=30,EDGE=60;

/* ---- little 3D-ish primitives; origin = centre of the footprint on the floor ---- */
let NOSH=false;
function shadow(g,r){if(NOSH)return;g.fillStyle='rgba(80,45,10,.2)';ell(g,r*.3,r*.14,r*1.08,r*K*1.08)}
function cyl(g,r,h,side,top,y0=0){const gr=g.createLinearGradient(-r,0,r,0);gr.addColorStop(0,shade(side,-.2));gr.addColorStop(.32,shade(side,.16));gr.addColorStop(1,shade(side,-.32));g.fillStyle=gr;ell(g,0,y0,r,r*K);g.fillRect(-r,y0-h,r*2,h);g.fillStyle=top;ell(g,0,y0-h,r,r*K)}
function sph(g,r,cy,c){const gr=g.createRadialGradient(-r*.35,cy-r*.42,r*.08,0,cy,r);gr.addColorStop(0,shade(c,.6));gr.addColorStop(.45,c);gr.addColorStop(1,shade(c,-.38));g.fillStyle=gr;dot(g,0,cy,r)}
function box(g,w,d,h,front,top){const dk=d*K/2,fg=g.createLinearGradient(0,dk-h,0,dk);fg.addColorStop(0,front);fg.addColorStop(1,shade(front,-.18));g.fillStyle=fg;rr(g,-w/2,-dk-h+3,w,2*dk+h-3,3);g.fill();g.fillStyle=top;rr(g,-w/2,-dk-h,w,2*dk,3);g.fill();g.fillStyle='rgba(255,255,255,.22)';rr(g,-w/2+2,-dk-h+1.5,w-4,2.5,1.2);g.fill()}
function star(g,x,y,r,ky=1){g.beginPath();for(let i=0;i<10;i++){const a=-Math.PI/2+i*Math.PI/5,q=i%2?r*.45:r;g.lineTo(x+Math.cos(a)*q,y+Math.sin(a)*q*ky)}g.closePath();g.fill()}

const IT={
 marble:{r:6,p:1,up:16,d(g){shadow(g,6);sph(g,6,-5,'#2e86ff');g.strokeStyle='rgba(255,255,255,.55)';g.lineWidth=1.1;g.beginPath();g.arc(1,-4,3.2,.4,2.6);g.stroke()}},
 gumdrop:{r:7,p:1,up:18,d(g){shadow(g,7);const gr=g.createLinearGradient(-7,0,7,0);gr.addColorStop(0,'#e63358');gr.addColorStop(.35,'#ff7d95');gr.addColorStop(1,'#c9203f');g.fillStyle=gr;g.beginPath();g.ellipse(0,0,7,7*K,0,0,Math.PI);g.ellipse(0,0,7,11,0,Math.PI,TAU);g.fill();g.fillStyle='rgba(255,255,255,.8)';for(const[x,y]of[[-3,-6],[2,-8],[3.5,-3],[-1,-2],[-4.5,-1.5],[0,-9.5]])g.fillRect(x,y,1.1,1.1)}},
 donut:{r:9,p:1,up:16,sh:5.5,d(g){shadow(g,9);cyl(g,9,4.5,'#d9a05b','#e9b872');g.fillStyle='#ff8fc0';ell(g,0,-5.2,8.2,8.2*K);g.fillStyle='#ffc1dc';ell(g,-1.5,-6.4,5,2.4);g.fillStyle='#b47434';ell(g,0,-5,3,3*K);g.fillStyle='#8f5a26';ell(g,0,-4.4,2.2,1.6);
  [['#fff',-5,-6],['#ffe14d',4.5,-7],['#6fe3ff',5,-3.5],['#fff',-3,-2.2],['#ffe14d',-6,-3.6],['#6fe3ff',0,-9.2],['#fff',2.5,-1.6]].forEach(([c,x,y],i)=>{g.fillStyle=c;g.save();g.translate(x,y);g.rotate(i*1.1);g.fillRect(-1.2,-.5,2.4,1);g.restore()})}},
 block:{r:12,p:2,up:32,sh:15,d(g){shadow(g,12);box(g,19,19,15,'#e2a400','#ffd23f');g.fillStyle='#ff4757';star(g,0,-15,5.2,K);g.fillStyle='rgba(120,70,0,.25)';g.fillRect(-9.5,-3,19,1.2)}},
 can:{r:11,p:2,up:38,sh:22,d(g){shadow(g,10);cyl(g,8.5,22,'#2ed573','#d5dce3');g.fillStyle='rgba(255,255,255,.88)';g.fillRect(-8.5,-15,17,6.5);g.fillStyle='#ff4757';dot(g,0,-11.8,2.2);g.fillStyle='rgba(0,0,0,.14)';g.fillRect(3.5,-22,5,22);g.strokeStyle='#9aa4af';g.lineWidth=1.2;g.beginPath();g.ellipse(0,-22,6.6,6.6*K,0,0,TAU);g.stroke();g.fillStyle='#8b95a1';ell(g,1,-21.6,2.2,1.4)}},
 gift:{r:20,p:4,up:52,sh:24,d(g){shadow(g,20);box(g,32,32,24,'#d63350','#ff5d78');const dk=16*K;g.fillStyle='#ffd23f';g.fillRect(-3.5,-dk-24,7,2*dk+24);g.fillRect(-16,-24-2.6,32,5.2);g.fillStyle='#e9b500';g.fillRect(-3.5,dk-24,7,24);g.fillStyle='#ffd23f';g.save();g.translate(0,-25);for(const s of[-1,1]){g.save();g.scale(s,1);g.beginPath();g.ellipse(6,-4,6.5,3.6,-.5,0,TAU);g.fill();g.restore()}g.fillStyle='#e9b500';dot(g,0,-1.5,3);g.restore()}},
 ball:{r:25,p:6,up:58,d(g){shadow(g,24);const cy=-22,R=23;g.save();g.beginPath();g.arc(0,cy,R,0,TAU);g.clip();g.fillStyle='#fff';g.fillRect(-R,cy-R,2*R,2*R);const px=-7,py=cy-15;['#ff4757','#fff','#2e86ff','#fff','#ffc312','#fff'].forEach((c,i)=>{g.fillStyle=c;g.beginPath();g.moveTo(px,py);g.arc(px,py,70,i*Math.PI/3+.2,(i+1)*Math.PI/3+.2);g.closePath();g.fill()});
  const gr=g.createRadialGradient(-8,cy-10,2,0,cy,R);gr.addColorStop(0,'rgba(255,255,255,.5)');gr.addColorStop(.5,'rgba(255,255,255,0)');gr.addColorStop(1,'rgba(40,20,60,.38)');g.fillStyle=gr;g.fillRect(-R,cy-R,2*R,2*R);g.restore();g.fillStyle='#fff';dot(g,px,py,3.2)}},
 bear:{r:32,p:10,up:82,d(g){shadow(g,30);const c='#d4915f',dk='#b06f41',lt='#f2cfa8';
  g.fillStyle=dk;ell(g,-15,4,10,8);ell(g,15,4,10,8);g.fillStyle=lt;ell(g,-15,5,5.5,4.5);ell(g,15,5,5.5,4.5);
  const bg=g.createRadialGradient(-6,-28,3,0,-20,26);bg.addColorStop(0,shade(c,.25));bg.addColorStop(1,dk);g.fillStyle=bg;ell(g,0,-20,22,23);
  g.fillStyle=lt;ell(g,0,-17,12,13);g.fillStyle=dk;ell(g,-22,-24,7,11);ell(g,22,-24,7,11);g.fillStyle=c;ell(g,-22,-25,5.5,9.5);ell(g,22,-25,5.5,9.5);
  g.fillStyle=dk;dot(g,-15,-67,8);dot(g,15,-67,8);g.fillStyle='#f5a3b5';dot(g,-15,-66.5,4.4);dot(g,15,-66.5,4.4);
  const hg=g.createRadialGradient(-6,-58,3,0,-51,20);hg.addColorStop(0,shade(c,.3));hg.addColorStop(1,shade(c,-.12));g.fillStyle=hg;dot(g,0,-51,20);
  g.fillStyle=lt;ell(g,0,-45,9.5,7.5);g.fillStyle='#2a1a10';dot(g,-7.5,-54,2.2);dot(g,7.5,-54,2.2);ell(g,0,-48,3.2,2.3);g.fillStyle='#fff';dot(g,-8.2,-54.8,.8);dot(g,6.8,-54.8,.8);
  g.strokeStyle='#2a1a10';g.lineWidth=1.2;g.lineCap='round';g.beginPath();g.arc(0,-45.5,3.4,.3,Math.PI-.3);g.stroke();
  g.fillStyle='#ff4757';g.beginPath();g.moveTo(0,-31);g.lineTo(-8,-35);g.lineTo(-8,-27);g.closePath();g.fill();g.beginPath();g.moveTo(0,-31);g.lineTo(8,-35);g.lineTo(8,-27);g.closePath();g.fill();dot(g,0,-31,2.4)}},
 cake:{r:38,p:14,up:78,d(g){shadow(g,38);g.fillStyle='#d7dde6';ell(g,0,2,41,41*K);g.fillStyle='#f4f6fa';ell(g,0,0,41,41*K);
  cyl(g,34,21,'#f3cf97','#fff3f6');g.fillStyle='#ff8fb5';g.fillRect(-34,-12,68,4);g.fillStyle='rgba(0,0,0,.08)';g.fillRect(14,-21,20,21);
  g.fillStyle='#fff3f6';for(let a=.12;a<Math.PI;a+=.33)dot(g,Math.cos(a)*33,-21+Math.sin(a)*33*K,4.6);
  cyl(g,22,17,'#f3cf97','#ff8fb5',-21);g.fillStyle='#ff8fb5';for(let a=.15;a<Math.PI;a+=.42)dot(g,Math.cos(a)*21,-38+Math.sin(a)*21*K,4.2);
  g.fillStyle='#ffb3cd';ell(g,-5,-41,11,5);
  for(const a of[.4,1.6,2.8,4,5.2]){const x=Math.cos(a)*14,y=-38+Math.sin(a)*14*K;sph(g,3.6,y-3,'#e8203c')}
  g.fillStyle='#fff';g.fillRect(-1.6,-55,3.2,15);g.fillStyle='#6fc3ff';g.fillRect(-1.6,-51,3.2,2.4);g.fillRect(-1.6,-45,3.2,2.4);g.fillStyle='#ffb21c';g.beginPath();g.ellipse(0,-59,2.8,4.6,0,0,TAU);g.fill();g.fillStyle='#fff3a0';ell(g,0,-58,1.3,2.4)}}
};
IT.bomb={r:10,p:0,up:28,haz:1,d(g){shadow(g,10);sph(g,10,-9,'#4a4352');g.fillStyle='#2a2530';g.fillRect(-3,-21.5,6,4);g.strokeStyle='#c9a36b';g.lineWidth=1.8;g.lineCap='round';g.beginPath();g.moveTo(0,-21);g.quadraticCurveTo(1,-26,6,-25);g.stroke();g.fillStyle='#ff7a1a';star(g,7,-25.5,4.6);g.fillStyle='#ffe14d';star(g,7,-25.5,2.4);g.fillStyle='#ff4757';rr(g,-6,-11,12,5,2);g.fill()}};
/* ---- difficulty dials, all driven by the level number (arcade rounds use the same curve on a smaller room) ---- */
const CAL=.8,PEN=4; /* CAL: measured ratio of a clean run at a human pace (about 60% stick) to estimate() */
const SLT=[[1,5.6],[2,4.4],[3,2.4],[5,1.45],[10,1.34],[15,1.22],[20,1.1]],SL=L=>{for(let i=1;i<SLT.length;i++)if(L<=SLT[i][0]){const a=SLT[i-1],b=SLT[i];return lerp(a[1],b[1],(L-a[0])/(b[0]-a[0]))}return SLT[SLT.length-1][1]};
const DIAL=(L,A,B)=>{const u=clamp((L-1)/19,0,1);return{
 WW:B?1300:900,                                                      /* Big board: a wider and 1.7x longer room (about 2.5x the floor), same curve */
 WH:A?Math.min(1400+L*40,2000):Math.round(Math.min(1500+L*75,3000)*(B?1.7:1)),            /* room length */
 kinds:A?Math.min(2+Math.floor(L/5),3):(L<3?2:L<7?3:L<13?4:5)+(B?1:0),          /* how many target tiles */
 maxNeed:L<2?0:L<3?1:9,                                              /* biggest hole size a target may demand (L1-2: nothing that needs real growth) */
 forceBig:L>=3,                                                      /* from L3 one target is always a bear or cake */
 fS:lerp(.45,.85,u)*(A?.55:1),fM:lerp(.55,1,u)*(A?.55:1),fB:(L<6?.5:L<12?.75:1)*(A?.6:1), /* share of each kind you must collect: small / medium / big */
 bombs:L<4?0:A?Math.min(1+Math.floor(L/3),7):Math.round(Math.min(Math.floor(4+(L-4)*1.4),28)*(B?2.4:1)), /* hazards */
 guard:clamp(.35+(L-4)*.03,0,.75),                                        /* share of bombs parked right beside a group */
 slack:SL(L)*(B?1.05:1)}};                                 /* clock = estimated clean-run time x slack */
const NAMES={marble:'marbles',gumdrop:'gumdrops',donut:'donuts',block:'toy blocks',can:'cans',gift:'gifts',ball:'beach balls',bear:'teddy bears',cake:'cakes'};
for(const t in IT){const o=IT[t],pad=o.r+12;o.spr=sprite(pad*2,o.up+o.r*K+14,pad,o.up+3,o.d);NOSH=true;o.sprN=sprite(pad*2,o.up+o.r*K+14,pad,o.up+3,o.d);NOSH=false;o.mid=(o.up-o.r*K)/2;o.need=HR.findIndex(R=>o.r<R*.8)}

function drawHole(g,x,y,R,prog,glow){
 g.fillStyle='rgba(50,25,0,.24)';ell(g,x,y+2.5,R+6,(R+6)*K);
 g.save();g.beginPath();g.ellipse(x,y,R,R*K,0,0,TAU);g.clip();
 const wg=g.createLinearGradient(0,y-R*K,0,y+R*K*.4);wg.addColorStop(0,'#8a6238');wg.addColorStop(1,'#35220f');g.fillStyle=wg;g.fillRect(x-R,y-R*K,2*R,2*R*K);
 const ag=g.createRadialGradient(x,y+R*.5,R*.1,x,y+R*.4,R);ag.addColorStop(0,'#000');ag.addColorStop(.75,'#0a0710');ag.addColorStop(1,'#1d1422');g.fillStyle=ag;ell(g,x,y+R*.4,R*.99,R*K*.99);
 g.restore();
 return()=>{g.lineCap='round';g.strokeStyle='#fff';g.lineWidth=3;g.beginPath();g.ellipse(x,y,R+1.5,(R+1.5)*K,0,0,TAU);g.stroke();
  g.strokeStyle='rgba(20,50,30,.3)';g.lineWidth=6.5;g.beginPath();g.ellipse(x,y,R+7.5,(R+7.5)*K,0,0,TAU);g.stroke();
  g.strokeStyle=glow?'#ff5a5a':'#3ddc6a';g.lineWidth=5;g.beginPath();g.ellipse(x,y,R+7.5,(R+7.5)*K,0,-Math.PI/2,-Math.PI/2+TAU*clamp(prog,.004,1));g.stroke()}}
function floor(g,x0,x1,y0,y1,WW,WH){ /* world-space rect that is visible (y already foreshortened) */
 g.fillStyle='#6fd35f';g.fillRect(x0,y0,x1-x0,y1-y0);
 g.fillStyle='rgba(255,255,255,.08)';for(let y=Math.floor(y0/70)*70;y<y1;y+=70)if(Math.round(y/70)%2)g.fillRect(x0,y,x1-x0,70);
 const fy0=EDGE*K,fy1=(WH-EDGE)*K,tones=['#f3c988','#eebf7a','#f6d297','#f0c482'];
 for(let c=Math.max(0,Math.floor((x0-EDGE)/40));c*40+EDGE<Math.min(x1,WW-EDGE);c++){const x=EDGE+c*40,w=Math.min(40,WW-EDGE-x);g.fillStyle=tones[(c*7+3)%4];g.fillRect(x,fy0,w+.5,fy1-fy0)}
 g.strokeStyle='rgba(150,90,35,.22)';g.lineWidth=1.3;g.beginPath();
 for(let c=Math.max(0,Math.floor((x0-EDGE)/40));c*40+EDGE<Math.min(x1,WW-EDGE);c++){const x=EDGE+c*40;g.moveTo(x,Math.max(fy0,y0));g.lineTo(x,Math.min(fy1,y1));
  for(let y=fy0+((c*113)%190);y<fy1;y+=190){if(y<y0-4||y>y1+4)continue;g.moveTo(x,y);g.lineTo(Math.min(x+40,WW-EDGE),y)}}
 g.stroke();
 const sg=g.createLinearGradient(0,fy0,0,fy0+26);sg.addColorStop(0,'rgba(90,50,10,.28)');sg.addColorStop(1,'rgba(90,50,10,0)');g.fillStyle=sg;g.fillRect(EDGE,fy0,WW-2*EDGE,26);
 /* back and side walls */
 g.fillStyle='#e6dfd3';g.fillRect(EDGE-14,fy0-WALL,WW-2*EDGE+28,WALL);g.fillStyle='#d2c9ba';g.fillRect(EDGE-14,fy0-5,WW-2*EDGE+28,5);
 g.fillStyle='#fffdf8';g.fillRect(EDGE-14,(EDGE-14)*K-WALL,WW-2*EDGE+28,14*K);
 g.fillRect(EDGE-14,(EDGE-14)*K-WALL,14,fy1-(EDGE-14)*K+14*K);g.fillRect(WW-EDGE,(EDGE-14)*K-WALL,14,fy1-(EDGE-14)*K+14*K);
 g.fillStyle='rgba(90,50,10,.14)';g.fillRect(EDGE,fy0,7,fy1-fy0);g.fillRect(WW-EDGE-7,fy0,7,fy1-fy0)}
function frontWall(g,WW,WH){const y=(WH-EDGE)*K;g.fillStyle='#fffdf8';g.fillRect(EDGE-14,y-WALL,WW-2*EDGE+28,14*K);g.fillStyle='#e6dfd3';g.fillRect(EDGE-14,y-WALL+14*K,WW-2*EDGE+28,WALL);g.fillStyle='#d2c9ba';g.fillRect(EDGE-14,y+14*K-5,WW-2*EDGE+28,5)}
function rug(g,r){g.save();g.translate(r.x,r.y*K);
 if(r.round){g.fillStyle='rgba(80,40,10,.15)';ell(g,2,3,r.w,r.w*K);[[1,r.c1],[.82,'#fff7ea'],[.7,r.c2],[.38,'#fff7ea'],[.26,r.c1]].forEach(([k,c])=>{g.fillStyle=c;ell(g,0,0,r.w*k,r.w*k*K)})}
 else{const w=r.w,h=r.h*K;g.fillStyle='rgba(80,40,10,.15)';rr(g,-w+2,-h+3,2*w,2*h,6);g.fill();g.fillStyle=r.c1;rr(g,-w,-h,2*w,2*h,6);g.fill();g.fillStyle='#fff7ea';rr(g,-w+7,-h+6,2*w-14,2*h-12,4);g.fill();g.fillStyle=r.c2;rr(g,-w+12,-h+10,2*w-24,2*h-20,3);g.fill();
  g.fillStyle='#fff7ea';for(let x=-w+28;x<w-22;x+=30){g.save();g.translate(x,0);g.rotate(Math.PI/4);g.fillRect(-6,-6*K,12,12*K);g.restore()}}
 g.restore()}

const Hole={
 bestLine(){const s=store.get('holeStars',0);return s?`Best ${'★'.repeat(s)}${'☆'.repeat(3-s)}`:''},
 begin(arc){this.arc=arc||null;this.big=!arc&&!!(AP.big&&AP.big());this.lvKey=AP.lvKey?AP.lvKey('hole'):'holeLevel';this.level=arc?Math.min(arc.level,20):store.get(this.lvKey,1);this.setup()},
 setup(){
  const L=this.level,D=DIAL(L,!!this.arc,!!this.big),WW=this.WW=D.WW,WH=this.WH=D.WH;
  this.items=[];this.rugs=[];this.xp=0;this.over=false;this.shake=0;this.joy=null;this.keys={};this.banner=0;this.bannerTxt='';this.lastS=-1;
  this.t=0;this.combo=0;this.comboT=0;this.intro=1.8;this.arrows=[];this.arrT=0;this.deny=0;this.sizePulse=0;
  this.fx=new FX();this.fxS=new FX();
  const h=this.h={x:WW/2,y:WH-230,r:HR[0],size:0,vx:0,vy:0};this.cam={x:h.x,y:h.y,z:1};
  const add=(t,x,y,z=0,on=null)=>{const r=IT[t].r;if(x<EDGE+r+6||x>WW-EDGE-r-6||y<EDGE+r+30||y>WH-EDGE-r-14||Math.hypot(x-h.x,y-h.y)<95)return null;const it={t,x,y,hx:x,hy:y,z,on,r,f:0,vx:0,vy:0,vz:0,rot:0,vr:0,air:false,wobT:0,lt:-9};this.items.push(it);return it};
  const n=Math.floor(WH/95*WW/900),rc=[['#ff8fb5','#ffd0e0'],['#6fb7ff','#cfe6ff'],['#ffb347','#ffe2b3'],['#8fdc8a','#d6f5d2'],['#b08cf0','#e2d6fb']];
  const boxes=[]; /* footprint of every group, so unrelated groups never share a spot */
  for(let i=0;i<n;i++)for(let tr=0;tr<16;tr++){
   const mark=this.items.length,y=150+(WH-330)*(i+Math.random())/n,x=rnd(160,WW-160),prog=1-y/WH;
   const pool=prog<.3?['marble','gumdrop','donut','block','can']:prog<.6?['marble','gumdrop','donut','block','can','gift','ball']:['donut','block','can','gift','ball','bear','cake','bear'];
   const t=pool[rnd(0,pool.length-1)],r=IT[t].r,sp=r*2+3,H=IT[t].sh;
   const grid=(rw,cl,s)=>{for(let a=0;a<rw;a++)for(let b=0;b<cl;b++)add(t,x+(b-(cl-1)/2)*s,y+(a-(rw-1)/2)*s)};
   const disc=(R,s)=>{for(let a=-R;a<=R;a+=s*.87){const o=Math.round(a/(s*.87))%2?s/2:0;for(let b=-R;b<=R;b+=s)if((b+o)**2+a*a<=R*R)add(t,x+b+o,y+a)}};
   const ring=(m,R)=>{for(let k=0;k<m;k++){const a=k/m*TAU;add(t,x+Math.cos(a)*R,y+Math.sin(a)*R)}};
   const heart=(S,s)=>{for(let a=-1.3;a<=1.3;a+=s/S)for(let b=-1.3;b<=1.3;b+=s/S){const q=b*b+a*a-1;if(q*q*q-b*b*a*a*a<=0)add(t,x+b*S,y-a*S)}};
   /* stacks: each piece rests on the one(s) below and tumbles when they go */
   const tower=(px,py,k)=>{let b=add(t,px,py);for(let q=1;b&&q<k;q++)b=add(t,px,py,q*H,[b])};
   const towers=(rw,cl,s,lo,hi)=>{for(let a=0;a<rw;a++)for(let b=0;b<cl;b++)tower(x+(b-(cl-1)/2)*s,y+(a-(rw-1)/2)*s,rnd(lo,hi))};
   const pyr=(m,s)=>{let prev=[];for(let lv=0;lv<m;lv++){const row=[];for(let b=0;b<m-lv;b++){const sup=lv?[prev[b],prev[b+1]]:null;row.push(sup&&(!sup[0]||!sup[1])?null:add(t,x+(b-(m-lv-1)/2)*s,y,lv*H,sup))}prev=row}};
   const pyr3=(m,s)=>{let prev=[];for(let lv=0;lv<m;lv++){const k=m-lv,lay=[];for(let a=0;a<k;a++){lay.push([]);for(let b=0;b<k;b++){const sup=lv?[prev[a][b],prev[a][b+1],prev[a+1][b],prev[a+1][b+1]]:null;lay[a].push(sup&&sup.some(q=>!q)?null:add(t,x+(b-(k-1)/2)*s,y+(a-(k-1)/2)*s,lv*H,sup))}}prev=lay}};
   const pick=rnd(0,3),deep=Math.random()<.6;
   if(t==='donut'&&pick===3)towers(rnd(2,3),rnd(3,4),sp+6,2,5);
   else if(r<10){pick===0?grid(rnd(4,6),rnd(5,8),sp):pick===1?disc(rnd(48,64),sp):pick===2?heart(rnd(46,58),sp):(ring(14,34),ring(22,54),ring(6,14))}
   else if(r<15){pick===0?grid(rnd(2,3),rnd(3,5),sp+3):pick===1?(deep?pyr3(rnd(3,4),r*2+1):pyr(rnd(3,5),r*2+1)):pick===2?towers(2,rnd(2,3),sp+8,2,4):ring(rnd(7,9),44)}
   else if(r<30){H&&pick===3?towers(1,rnd(2,3),sp+12,2,2):H&&pick===2?(deep?pyr3(2,r*2+2):pyr(2,r*2+2)):pick<2?ring(rnd(3,5),58):grid(1,rnd(3,4),sp+10)}
   else ring(rnd(1,2),rnd(0,1)?50:0.01);
   let bx0=1e9,bx1=-1e9,by0=1e9,by1=-1e9;for(let q=mark;q<this.items.length;q++){const it=this.items[q];bx0=Math.min(bx0,it.x-it.r);bx1=Math.max(bx1,it.x+it.r);by0=Math.min(by0,it.y-it.r);by1=Math.max(by1,it.y+it.r)}
   bx0-=14;bx1+=14;by0-=22;by1+=14;
   if(this.items.length===mark||boxes.some(b=>bx0<b[1]&&bx1>b[0]&&by0<b[3]&&by1>b[2])){this.items.length=mark;continue}
   boxes.push([bx0,bx1,by0,by1]);
   if(i%3===1){const c=rc[rnd(0,4)],round=Math.random()<.5;this.rugs.push({x,y,round,w:round?rnd(84,104):rnd(100,130),h:rnd(64,80),c1:c[0],c2:c[1]})}
   break;
  }
  for(let i=0,tr=0,m=Math.round(34*WW/900*(this.big?1.7:1));i<m&&tr<1500;tr++){const x=rnd(90,WW-90),y=rnd(120,WH-120);if(boxes.some(b=>x>b[0]&&x<b[1]&&y>b[2]&&y<b[3]))continue;add(Math.random()<.5?'marble':'gumdrop',x,y);i++}
  const cnt={};this.items.forEach(it=>cnt[it.t]=(cnt[it.t]||0)+1);
  const present=shuffle(Object.keys(cnt)).filter(t=>IT[t].need<=D.maxNeed),Kn=Math.min(D.kinds,present.length),pick=present.slice(0,Kn);
  const big=present.filter(t=>IT[t].r>=30);
  if(D.forceBig&&big.length&&!pick.some(t=>IT[t].r>=30))pick[Kn-1]=big[0];
  pick.sort((a,b)=>IT[a].r-IT[b].r);
  this.goals=pick.map(t=>({t,n:Math.max(1,Math.ceil(cnt[t]*(IT[t].r<10?D.fS:IT[t].r<30?D.fM:D.fB))),pop:0}));
  /* bombs: loose on the floor at first, later parked beside the groups you need */
  for(let i=0,tr=0,bl=[];i<D.bombs&&tr<1500;tr++){let x,y;
   if(boxes.length&&Math.random()<D.guard){const b=boxes[rnd(0,boxes.length-1)],e=rnd(0,3);x=e<2?rand(b[0],b[1]):e===2?b[0]-6:b[1]+6;y=e>1?rand(b[2],b[3]):e?b[3]+6:b[2]-6}
   else{x=rnd(100,WW-100);y=rnd(130,WH-130)}
   if(Math.hypot(x-h.x,y-h.y)<170||boxes.some(b=>x>b[0]&&x<b[1]&&y>b[2]&&y<b[3])||bl.some(it=>Math.hypot(it.x-x,it.y-y)<70))continue;
   const b=add('bomb',x,y);if(b){b.haz=1;bl.push(b);i++}}
  const est=this.estimate();this.t0=this.time=Math.max(15,Math.ceil(est*CAL*D.slack+3));this.spare=clamp(1-est*CAL/this.t0,.05,1); /* share of the clock a clean run leaves over */
  hud('Gobble Hole',(this.big?'Big · ':'')+'Level '+L,this.clock());dock(null);
  if(L===1&&!this.arc)toast('Drag anywhere to steer the hole');
  if(L===4&&!this.arc)toast('Bombs cost '+PEN+' seconds: steer around them');
 },
 /* seconds a tidy run needs: nearest needed piece first, growing on whatever fits when the rest is still too big. Sets the clock, and drops any target that can never be reached. */
 estimate(){const h=this.h,kinds=Object.keys(IT),need=new Int32Array(kinds.length);this.goals.forEach(o=>need[kinds.indexOf(o.t)]=o.n);
  const its=this.items.filter(it=>!it.haz);let n=its.length;const X=new Float64Array(n),Y=new Float64Array(n),Rr=new Float64Array(n),Ty=new Int32Array(n),P=kinds.map(k=>IT[k].p);
  for(let i=0;i<n;i++){const it=its[i];X[i]=it.x;Y[i]=it.y*K;Rr[i]=it.r;Ty[i]=kinds.indexOf(it.t)}
  let x=h.x,y=h.y*K,xp=0,size=0,T=0,left=this.goals.reduce((a,o)=>a+o.n,0);
  while(left>0&&n>0){const lim=HR[size]*.8;let b=-1,bd=1e18,want=false;
   for(let i=0;i<n;i++){if(Rr[i]>=lim)continue;const w=need[Ty[i]]>0;if(want&&!w)continue;const dx=X[i]-x,dy=Y[i]-y,d=dx*dx+dy*dy;if((w&&!want)||d<bd){bd=d;b=i;want=w}}
   if(b<0)break;const ty=Ty[b];T+=Math.sqrt(bd)/(215+size*16)+.05;x=X[b];y=Y[b];xp+=P[ty];if(need[ty]>0){need[ty]--;left--}
   n--;X[b]=X[n];Y[b]=Y[n];Rr[b]=Rr[n];Ty[b]=Ty[n];
   while(size<HR.length-1&&xp>=HX[size+1])size++}
  if(left>0){const ok=this.goals.filter(o=>need[kinds.indexOf(o.t)]<=0);if(ok.length)this.goals=ok}
  return T},
 clock(){const s=Math.max(0,Math.ceil(this.time));return`${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`},
 key(k,on){const m={ArrowLeft:'l',a:'l',A:'l',ArrowRight:'r',d:'r',D:'r',ArrowUp:'u',w:'u',W:'u',ArrowDown:'d',s:'d',S:'d'}[k];if(!m)return false;this.keys[m]=on;return true},
 down(p){if(!this.over)this.joy={sx:p.x,sy:p.y,x:p.x,y:p.y}},
 move(p){if(this.joy){this.joy.x=p.x;this.joy.y=p.y}}, /* the stick's base stays where the press began */
 up(){this.joy=null},
 update(dt){
  const h=this.h;this.t+=dt;
  if(this.intro>0)this.intro-=dt;if(this.banner>0)this.banner-=dt;if(this.deny>0)this.deny-=dt;if(this.sizePulse>0)this.sizePulse-=dt;if(this.shake>0)this.shake-=dt;
  if(this.comboT>0){this.comboT-=dt;if(this.comboT<=0)this.combo=0}
  let tvx=0,tvy=0;
  if(!this.over){
   this.time-=dt;
   let vx=0,vy=0,pw=1;const k=this.keys;
   if(k.l)vx--;if(k.r)vx++;if(k.u)vy--;if(k.d)vy++;
   let m=Math.hypot(vx,vy);
   if(this.joy){const j=this.joy;vx=j.x-j.sx;vy=j.y-j.sy;m=Math.hypot(vx,vy);pw=Math.min(1,m/32);if(m<4)m=0}
   if(m){const sp=(215+h.size*16)*pw;tvx=vx/m*sp;tvy=vy/m*sp/K}
  }
  const q=Math.min(1,dt*16);h.vx+=(tvx-h.vx)*q;h.vy+=(tvy-h.vy)*q;h.x+=h.vx*dt;h.y+=h.vy*dt;
  h.x=clamp(h.x,EDGE+h.r*.6,this.WW-EDGE-h.r*.6);h.y=clamp(h.y,EDGE+h.r*.6,this.WH-EDGE-h.r*.6);
  h.r+=(HR[h.size]-h.r)*Math.min(1,dt*6);
  const c=this.cam;c.x=h.x;c.y=h.y;c.z+=(ZOOM[h.size]-c.z)*Math.min(1,dt*3); /* the hole never leaves its spot on screen: the room scrolls under it */
  const R=h.r,pull=R*1.9,far=(pull+50)**2;
  if(!this.over)for(const it of this.items){
   if(it.f||it.on)continue;const dx=h.x-it.x,dy=h.y-it.y,d2=dx*dx+dy*dy;
   if(d2>far&&!it.vx&&!it.vy)continue;
   const d=Math.sqrt(d2)||1;
   if(it.haz){if(d<Math.max(R*.5,14)){it.f=.001;it.sg=dx>0?1:-1;it.vr=it.sg*rand(2.5,6)}continue} /* bombs are heavy: suction never moves them, only driving over one does */
   if(it.r<R*.8){
    if(d<R-it.r*.3){it.f=.001;it.air=false;it.vx=it.vy=0;it.sg=dx>0?1:-1;it.vr=it.sg*rand(2.5,6);continue}
    if(d<pull){const a=(1-d/pull)*560;it.vx+=dx/d*a*dt;it.vy+=dy/d*a*dt}
   }else if(!it.air&&d<R+it.r*.55){it.wobT=this.t+.3;this.deny=.25;
    if(this.t-it.lt>1.5){it.lt=this.t;this.fx.text(it.x,it.y*K-IT[it.t].up-8,'Size '+(IT[it.t].need+1)+' needed','#fff',15,1);sfx.nope()}}
   if(!it.air&&(it.vx||it.vy)){it.x+=it.vx*dt;it.y+=it.vy*dt;const dm=Math.pow(.03,dt);it.vx*=dm;it.vy*=dm;if(Math.abs(it.vx)+Math.abs(it.vy)<1.5)it.vx=it.vy=0}
  }
  /* stacks and tumbling: lose your support and you fall, spin, bounce and settle */
  for(const it of this.items){
   if(it.f){it.f+=dt;it.vz-=1700*dt;it.z+=it.vz*dt;it.vr+=it.sg*16*dt;it.rot+=it.vr*dt;const k2=Math.min(1,dt*9);it.x+=(h.x-it.x)*k2;it.y+=(h.y-it.y)*k2;if(-it.z>R*K*2+IT[it.t].up)this.eat(it)}
   else if(it.on){if(it.on.some(s=>s.gone||s.f||s.air||Math.abs(s.x-s.hx)+Math.abs(s.y-s.hy)>s.r*.5)){it.on=null;it.air=true;it.vz=0;const a=Math.atan2(h.y-it.y,h.x-it.x)+rand(-1.2,1.2),v=rand(25,95);it.vx=Math.cos(a)*v;it.vy=Math.sin(a)*v;it.vr=rand(-6,6)}}
   else if(it.air){it.vz-=1500*dt;it.z+=it.vz*dt;it.rot+=it.vr*dt;it.x=clamp(it.x+it.vx*dt,EDGE+it.r,this.WW-EDGE-it.r);it.y=clamp(it.y+it.vy*dt,EDGE+it.r+20,this.WH-EDGE-it.r);
    if(it.z<=0){it.z=0;if(it.vz<-170){it.vz*=-.32;it.vr*=.5;this.fx.add({k:'puff',x:it.x,y:it.y*K,c:'#fff',size:it.r*.45,life:.3})}else{it.air=false;it.vz=0;it.vx*=.4;it.vy*=.4;it.rot=Math.atan2(Math.sin(it.rot),Math.cos(it.rot))}}}
   else if(it.rot){it.rot*=Math.pow(.0004,dt);if(Math.abs(it.rot)<.02)it.rot=0;if(!it.vx&&!it.vy){it.hx=it.x;it.hy=it.y}}
  }
  this.items=this.items.filter(it=>!it.gone);
  this.fx.update(dt);this.fxS.update(dt);
  for(const o of this.goals)if(o.pop>0)o.pop-=dt*4;
  if(!this.over){
   const s=Math.ceil(this.time);if(s!==this.lastS){this.lastS=s;setPill(this.clock(),s<=10);if(s<=5&&s>0)sfx.tick()}
   this.arrT-=dt;if(this.arrT<=0){this.arrT=.25;this.findArrows()}
   if(this.time<=0){this.time=0;this.lose()}
  }
 },
 eat(it){
  const h=this.h,p=IT[it.t].p;it.gone=true;
  if(it.haz){if(this.over)return;this.time=Math.max(0,this.time-PEN);this.combo=0;this.shake=.35;this.deny=.45;this.banner=1.1;this.bannerTxt='BOOM! -'+PEN+'s';sfx.nope();this.fx.burst(h.x,h.y*K,['#ff7a1a','#ffe14d','#4a4352'],16,190);return}
  this.xp+=p;this.combo++;this.comboT=.8;
  this.fx.text(h.x+rnd(-14,14),h.y*K-h.r*.5-rnd(0,10),'+'+p,p>=10?'#ffd23f':'#fff',p>=10?24:p>=4?20:16);
  const gl=this.goals.find(o=>o.t===it.t);if(gl&&gl.n>0){gl.n--;gl.pop=1;if(!gl.n){sfx.go();this.fxS.burst(LW/2,90,COL,18,160)}}
  sfx.gulp(Math.min(this.combo,40));
  if(this.combo===30||this.combo===70){this.time+=1;this.banner=1.3;this.bannerTxt='FRENZY! +1s';sfx.size()}
  while(h.size<HR.length-1&&this.xp>=HX[h.size+1]){h.size++;this.banner=1.3;this.bannerTxt='SIZE UP!';this.sizePulse=.5;sfx.size();this.fx.ring(h.x,h.y*K,HR[h.size],'#3ddc6a',K);this.fx.ring(h.x,h.y*K,HR[h.size]*.6,'#fff',K)}
  if(!this.over&&this.goals.every(o=>o.n<=0))this.win();
 },
 /* off-screen pointers to the nearest remaining target of each kind */
 findArrows(){const h=this.h,c=this.cam,hw=LW/2/c.z,up=440/c.z,dn=320/c.z,out=[];
  for(const o of this.goals){if(o.n<=0)continue;let best=null,bd=1e12,seen=false;
   for(const it of this.items){if(it.t!==o.t||it.f)continue;const dx=it.x-c.x,dy=(it.y-c.y)*K;if(Math.abs(dx)<hw-10&&dy>-up+70&&dy<dn-10){seen=true;break}const d=dx*dx+dy*dy;if(d<bd){bd=d;best=it}}
   if(!seen&&best)out.push({t:o.t,a:Math.atan2((best.y-h.y)*K,best.x-h.x)})}
  this.arrows=out},
 lose(){this.over=true;this.joy=null;if(this.arc){AP.arcade.end(false);return}sfx.lose();const left=this.goals.filter(o=>o.n>0).map(o=>`${o.n} ${NAMES[o.t]}`).join(', ');
  modal({title:"Time's up",text:'Still out there: '+left+'.',btns:[{t:'Try again',p:1,f:()=>this.setup()},{t:'Menu',f:()=>location.hash=''}]})},
 win(){this.over=true;this.joy=null;if(this.arc){sfx.win();this.fxS.confetti();AP.arcade.end(true,80+Math.ceil(this.time)*2);return}
  const fr=this.time/this.t0,m=this.spare,stars=fr>m*.5?3:fr>m*.2?2:1; /* stars scale with how much spare time the level allowed */
  store.set('holeStars',Math.max(stars,store.get('holeStars',0)));this.level++;store.set(this.lvKey||'holeLevel',this.level);sfx.win();this.fxS.confetti();
  modal({title:'Floor cleared!',stars,text:`Finished with ${Math.ceil(this.time)} seconds to spare, at size ${this.h.size+1}.`,btns:[{t:'Next level',p:1,f:()=>this.setup()},{t:'Menu',f:()=>location.hash=''}]})},
 draw(g){
  const h=this.h,c=this.cam,z=c.z,t=this.t,WW=this.WW,WH=this.WH;
  g.fillStyle='#6fd35f';g.fillRect(0,0,LW,LH);
  g.save();g.translate(LW/2,440);if(this.shake>0)g.translate(rand(-1,1)*this.shake*22,rand(-1,1)*this.shake*22);g.scale(z,z);g.translate(-c.x,-c.y*K);
  const x0=c.x-LW/2/z-2,x1=c.x+LW/2/z+2,y0=c.y*K-440/z-2,y1=c.y*K+320/z+2;
  floor(g,x0,x1,y0,y1,WW,WH);
  for(const r of this.rugs)if(r.x>x0-140&&r.x<x1+140&&r.y*K>y0-110&&r.y*K<y1+110)rug(g,r);
  /* hole */
  const hy=h.y*K,R=h.r*(1+Math.max(0,this.sizePulse)*.25),prog=h.size>=HR.length-1?1:(this.xp-HX[h.size])/(HX[h.size+1]-HX[h.size]);
  const rim=drawHole(g,h.x,hy,R,prog,this.deny>0);
  g.save();g.beginPath();g.ellipse(h.x,hy,R,R*K,0,0,TAU);g.rect(h.x-R-30,hy-400,R*2+60,400);g.clip();
  for(const it of this.items)if(it.f){const o=IT[it.t];g.save();g.translate(it.x,it.y*K-it.z-o.mid);g.rotate(it.rot);blit(g,o.sprN,0,o.mid);g.restore()}
  g.restore();g.globalAlpha=1;rim();
  /* standing items, back to front */
  const vis=[];for(const it of this.items){if(it.f)continue;const sy=it.y*K;if(it.x<x0-50||it.x>x1+50||sy<y0-20||sy>y1+95)continue;vis.push(it)}
  vis.sort((a,b)=>a.y+a.z-b.y-b.z||a.z-b.z); /* a raised piece sorts as if a little nearer, so it covers the row in front of it one layer down */
  for(const it of vis){const o=IT[it.t],sy=it.y*K-it.z,loose=it.air||it.rot!==0;
   if(it.haz){g.strokeStyle=`rgba(255,60,60,${.45+.3*Math.sin(t*7)})`;g.lineWidth=2.5;g.beginPath();g.ellipse(it.x,sy,15,15*K,0,0,TAU);g.stroke()}
   if(loose){g.fillStyle='rgba(80,45,10,.17)';ell(g,it.x+it.r*.3,it.y*K+it.r*.14,it.r,it.r*K)}
   const sp=it.z>0||loose?o.sprN:o.spr,pv=loose?o.mid:0;let a=it.rot;
   if(it.wobT>t)a+=Math.sin(t*34)*.07;else if(!it.air&&(it.vx||it.vy))a+=clamp(it.vx*.004,-.35,.35);
   if(a){g.save();g.translate(it.x,sy-pv);g.rotate(a);blit(g,sp,0,pv);g.restore()}else blit(g,sp,it.x,sy)}
  frontWall(g,WW,WH);
  label(g,'Size '+(h.size+1),h.x,hy+R*K+20,19/Math.sqrt(z),'#ffd23f','#3a2410',5);
  this.fx.draw(g);
  g.restore();
  /* screen-space UI */
  const hsx=LW/2+(h.x-c.x)*z,hsy=440+(h.y-c.y)*K*z;
  if(this.combo>=5){const s=1+Math.max(0,this.comboT-.65)*2;g.save();g.translate(hsx+R*z+24,hsy-R*K*z-6);g.rotate(-.12);g.scale(s,s);label(g,'x'+this.combo,0,0,22,'#ff7f50','#3a2410',5);g.restore()}
  for(const a of this.arrows){const dx=Math.cos(a.a),dy=Math.sin(a.a);let k=1e9;
   if(dx>0)k=Math.min(k,(LW-28-hsx)/dx);if(dx<0)k=Math.min(k,(28-hsx)/dx);if(dy>0)k=Math.min(k,(LH-36-hsy)/dy);if(dy<0)k=Math.min(k,(150-hsy)/dy);
   const x=hsx+dx*k,y=hsy+dy*k,bob=Math.sin(t*6)*3;g.save();g.translate(x+dx*bob,y+dy*bob);
   g.fillStyle='rgba(40,20,60,.25)';dot(g,1,3,18);g.fillStyle='#fff';dot(g,0,0,18);g.save();g.rotate(a.a);g.beginPath();g.moveTo(26,0);g.lineTo(15,-8);g.lineTo(15,8);g.closePath();g.fill();g.restore();
   const o=IT[a.t],s=Math.min(1,11/o.r,26/(o.up+o.r*K));blit(g,o.spr,0,(o.up-o.r*K)*s/2-1,s);g.restore()}
  const tg=g.createLinearGradient(0,0,0,132);tg.addColorStop(0,'rgba(255,248,232,.92)');tg.addColorStop(.42,'rgba(255,248,232,.7)');tg.addColorStop(1,'rgba(255,248,232,0)');g.fillStyle=tg;g.fillRect(0,0,LW,132);
  /* targets */
  const n=this.goals.length,tw=56,gap=8,tx0=(LW-(n*tw+(n-1)*gap))/2;
  this.goals.forEach((o,i)=>{const x=tx0+i*(tw+gap),y=60,done=o.n<=0,pp=Math.max(0,o.pop),it=IT[o.t];
   g.save();g.translate(x+tw/2,y+30);g.scale(1+pp*.12,1+pp*.12);g.translate(-tw/2,-30);
   g.fillStyle='rgba(40,20,60,.22)';rr(g,0,3,tw,60,13);g.fill();g.fillStyle=done?'#3ddc6a':'#fffaf0';rr(g,0,0,tw,60,13);g.fill();
   g.fillStyle=done?'#2bb955':'#2f3b66';rr(g,0,38,tw,22,13);g.fill();g.fillRect(0,38,tw,9);
   const s=Math.min(1.5,13/it.r,32/(it.up+it.r*K));blit(g,it.spr,tw/2,21+(it.up-it.r*K)*s/2,s);
   if(done){g.strokeStyle='#fff';g.lineWidth=3.2;g.lineCap=g.lineJoin='round';g.beginPath();g.moveTo(tw/2-7,49);g.lineTo(tw/2-2,54);g.lineTo(tw/2+8,44);g.stroke()}
   else label(g,o.n,tw/2,50,17,'#fff','',0);
   g.restore()});
  if(this.time<=10&&!this.over){g.fillStyle=`rgba(255,50,50,${.1+.08*Math.sin(t*9)})`;g.fillRect(0,0,LW,LH)}
  if(this.joy){const j=this.joy,dx=j.x-j.sx,dy=j.y-j.sy,m=Math.hypot(dx,dy),k=m>34?34/m:1;
   g.fillStyle='rgba(255,255,255,.16)';dot(g,j.sx,j.sy,38);g.strokeStyle='rgba(255,255,255,.7)';g.lineWidth=3;g.beginPath();g.arc(j.sx,j.sy,38,0,TAU);g.stroke();
   g.fillStyle='rgba(40,20,60,.2)';dot(g,j.sx+dx*k+1,j.sy+dy*k+3,16);g.fillStyle='#fff';dot(g,j.sx+dx*k,j.sy+dy*k,16)}
  if(this.banner>0){const u=1.3-this.banner,s=1+Math.max(0,.25-u)*2.4;g.save();g.globalAlpha=Math.min(1,this.banner*2.5);g.translate(LW/2,190);g.rotate(-.04);g.scale(s,s);label(g,this.bannerTxt,0,0,40,'#fff','#3a2410',9);g.restore();g.globalAlpha=1}
  this.fxS.draw(g);
  if(this.intro>0){g.globalAlpha=clamp(this.intro*2,0,1);const s=1+Math.max(0,this.intro-1.5)*2;g.save();g.translate(LW/2,300);g.scale(s,s);label(g,'Level '+this.level,0,0,46,'#fff','#3a2410',9);g.restore();g.globalAlpha=1}
 },
 art(g,t){
  g.save();g.beginPath();g.rect(0,0,320,180);g.clip();
  floor(g,0,320,0,180,1400,900);g.fillStyle='#f3c988';
  rug(g,{x:230,y:150/K,round:true,w:62,c1:'#6fb7ff',c2:'#cfe6ff'});
  const hx=150+Math.sin(t*.9)*34,hy=112+Math.sin(t*1.7)*12,rim=drawHole(g,hx,hy,30,(t*.12)%1,false);rim();
  const put=(k,x,y,s=1)=>blit(g,IT[k].spr,x,y,s);
  for(let r=0;r<3;r++)for(let c=0;c<5;c++)put('donut',196+c*17,96+r*13);
  put('bear',70,104,.78);put('can',36,140);put('can',54,146);put('gift',280,150,.9);put('ball',106,168,.7);
  for(let i=0;i<7;i++)put(i%2?'marble':'gumdrop',128+i*13+Math.sin(i*9)*6,154+Math.cos(i*5)*10);
  put('cake',296,92,.62);
  label(g,'Size 3',hx,hy+38,15,'#ffd23f','#3a2410',4);
  g.restore();
 }
};
AP.register('hole',Hole,{title:'Gobble Hole',blurb:'Drag anywhere to steer a hole around the room (arrow keys work too). Swallow anything that fits, grow bigger, and clear the target list before the clock hits zero.',big:true});
})();
