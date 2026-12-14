'use strict';
/* PEEP PARADE: steer a flock of chicks through sum gates, peck down crows and hay bales, and out-number the Crow King. */
(()=>{
const{LW,LH,TAU,rnd,rand,clamp,lerp,smooth,store,rr,dot,ell,label,sprite,blit,sfx,FX,toast,modal,hud,setSub,setPill}=AP;
const RW=150;                     /* road half-width; one world unit is one pixel at the flock */
const CAM={hz:132,py:604,D:600,cx:200,k:1},ACAM={hz:44,py:156,D:600,cx:160,k:.6};
const pj=(c,x,z)=>{const s=c.D/(c.D+z);return[c.cx+x*s*c.k,c.hz+(c.py-c.hz)*s,s*c.k]};
const hash=i=>{const v=Math.sin(i*127.1+3.7)*43758.5453;return v-Math.floor(v)};
const TIER=[1,1.6,2.3],TNAME=['Seed spitters','Rapid peck','Popcorn storm'],BCOL=['#ffe34d','#ffa733','#ff6fb5'];
const THEMES=[
 {sky:['#58b8ff','#d6f1ff'],sun:'#fff6b0',hill:'#93d977',hill2:'#6fc070',gA:'#8fdc69',gB:'#83d25f',rA:'#ecce96',rB:'#e4c388',e1:'#fff7de',e2:'#f3a65a',dash:'rgba(255,255,255,.55)',haze:'214,241,255',leaf:'#4fb85a',leaf2:'#2f9650'},
 {sky:['#ff8f70','#ffe2ae'],sun:'#fff0c0',hill:'#dc906c',hill2:'#b9705f',gA:'#e6b860',gB:'#dcab53',rA:'#b07c5e',rB:'#a67256',e1:'#ffe9c4',e2:'#7d4a3a',dash:'rgba(255,236,200,.5)',haze:'255,226,174',leaf:'#e0703a',leaf2:'#b84e2e'},
 {sky:['#7a86ff','#e6dcff'],sun:'#ffffff',hill:'#c0b2f5',hill2:'#9d8ce4',gA:'#f2f6ff',gB:'#e3eafc',rA:'#bcc7e2',rB:'#b0bcda',e1:'#ffffff',e2:'#7f8cd8',dash:'rgba(255,255,255,.7)',haze:'230,220,255',leaf:'#5fb7a8',leaf2:'#3b8f8a'}];

/* ---- sprites ---- */
function chickArt(g,f){
 g.fillStyle='rgba(40,30,20,.24)';ell(g,0,0,8.2,3);
 g.strokeStyle='#ee7d14';g.lineWidth=2;g.lineCap='round';g.beginPath();g.moveTo(-3,-4);g.lineTo(-3.6,f?-2:-.4);g.moveTo(3,-4);g.lineTo(3.6,f?-.4:-2);g.stroke();
 g.fillStyle='#e9a513';ell(g,-7.4,-9.4+(f?.6:-.6),2.5,4.3);ell(g,7.4,-9.4+(f?-.6:.6),2.5,4.3);
 g.fillStyle='#c98610';ell(g,0,-9.2,8.2,7.6);
 let gr=g.createRadialGradient(-2.5,-12.5,1,0,-9,9.5);gr.addColorStop(0,'#fff6ae');gr.addColorStop(.55,'#ffdb3d');gr.addColorStop(1,'#f4b61c');g.fillStyle=gr;ell(g,0,-9.6,7.4,6.9);
 g.fillStyle='#fff0a0';g.beginPath();g.moveTo(-2.6,-5.6);g.lineTo(0,-2.2);g.lineTo(2.6,-5.6);g.closePath();g.fill();
 g.fillStyle='#c98610';dot(g,0,-18,5.9);
 gr=g.createRadialGradient(-1.8,-20,.5,0,-18,5.6);gr.addColorStop(0,'#fffbd0');gr.addColorStop(.6,'#ffe04a');gr.addColorStop(1,'#f6bd22');g.fillStyle=gr;dot(g,0,-18.4,5.2);
 g.strokeStyle='#ffd22e';g.lineWidth=1.5;g.beginPath();g.moveTo(0,-23);g.lineTo(-1.6,-26.2);g.moveTo(0,-23);g.lineTo(1.4,-26.6);g.stroke();
 g.fillStyle='#ff8a1e';ell(g,-5,-17.4,1.3,.9);ell(g,5,-17.4,1.3,.9)}
function crowArt(g,f,king){
 g.fillStyle='rgba(30,20,40,.26)';ell(g,0,0,10.5,3.6);
 g.strokeStyle='#f0a01c';g.lineWidth=1.9;g.lineCap='round';g.beginPath();g.moveTo(-3.6,-4.6);g.lineTo(-4.2,f?-2:-.5);g.moveTo(3.6,-4.6);g.lineTo(4.2,f?-.5:-2);g.stroke();
 g.fillStyle='#211f40';for(const sd of[-1,1]){g.save();g.translate(sd*8.6,-12);g.rotate(sd*(king?.9:f?.55:.2));ell(g,sd*2.4,0,king?6.5:4.2,king?3.4:2.8);g.restore()}
 g.fillStyle='#18162e';ell(g,0,-11.4,9.8,9.3);
 const gr=g.createRadialGradient(-3,-16,1,0,-11,11);gr.addColorStop(0,'#6964b8');gr.addColorStop(.6,'#3a3670');gr.addColorStop(1,'#29264f');g.fillStyle=gr;ell(g,0,-11.8,8.8,8.3);
 g.fillStyle='rgba(170,160,240,.3)';ell(g,0,-7.6,5,3.8);
 g.fillStyle='#18162e';g.beginPath();g.moveTo(-3,-19.4);g.lineTo(-1.6,-23.4);g.lineTo(0,-20.4);g.lineTo(1.8,-23.8);g.lineTo(3,-19.4);g.closePath();g.fill();
 g.fillStyle='#fff';ell(g,-3.7,-14.4,2.9,3);ell(g,3.7,-14.4,2.9,3);
 g.fillStyle='#e0263c';dot(g,-3.1,-14,1.4);dot(g,3.1,-14,1.4);g.fillStyle='#fff';dot(g,-3.5,-14.5,.45);dot(g,2.7,-14.5,.45);
 g.fillStyle='#18162e';for(const sd of[-1,1]){g.beginPath();g.moveTo(sd*7.6,-19.2);g.lineTo(sd*.5,-15.4);g.lineTo(sd*.5,-17.6);g.lineTo(sd*7,-21);g.closePath();g.fill()}
 g.fillStyle='#ffb21e';g.beginPath();g.moveTo(-2.8,-11.8);g.lineTo(2.8,-11.8);g.lineTo(0,-7);g.closePath();g.fill();
 g.fillStyle='#e58600';g.beginPath();g.moveTo(-1.7,-9.9);g.lineTo(1.7,-9.9);g.lineTo(0,-7);g.closePath();g.fill();
 if(king){g.fillStyle='#b8860b';g.beginPath();g.moveTo(-5.4,-19.4);g.lineTo(-6,-25.6);g.lineTo(-3,-22.6);g.lineTo(0,-27);g.lineTo(3,-22.6);g.lineTo(6,-25.6);g.lineTo(5.4,-19.4);g.closePath();g.fill();
  g.fillStyle='#ffd23f';g.beginPath();g.moveTo(-4.9,-19.9);g.lineTo(-5.4,-24.6);g.lineTo(-3,-22);g.lineTo(0,-26.1);g.lineTo(3,-22);g.lineTo(5.4,-24.6);g.lineTo(4.9,-19.9);g.closePath();g.fill();
  g.fillStyle='#fff3a6';g.fillRect(-4.6,-21,9.2,.7);g.fillStyle='#ff4f6d';dot(g,0,-21.6,.95);g.fillStyle='#4fd0ff';dot(g,-3,-20.9,.6);dot(g,3,-20.9,.6)}}
let SP=null;const TS={};
function base(){if(SP)return SP;
 SP={chick:[0,1].map(f=>sprite(24,32,12,28,g=>chickArt(g,f))),crow:[0,1].map(f=>sprite(30,32,15,28,g=>crowArt(g,f,false))),
  king:sprite(190,190,95,172,g=>{g.scale(6,6);crowArt(g,0,true)},1.5),
  bale:sprite(76,64,38,58,g=>{g.fillStyle='rgba(40,30,20,.25)';ell(g,0,0,35,6);
   g.fillStyle='#a8721a';rr(g,-31,-50,62,50,10);g.fill();
   const gr=g.createLinearGradient(0,-54,0,-4);gr.addColorStop(0,'#ffe693');gr.addColorStop(1,'#e6ad36');g.fillStyle=gr;rr(g,-31,-54,62,49,10);g.fill();
   g.lineCap='round';for(let i=0;i<46;i++){const x=rand(-27,22),y=rand(-50,-9),w=rand(4,11);g.strokeStyle=i%3?'rgba(160,104,20,.4)':'rgba(255,250,214,.65)';g.lineWidth=rand(.7,1.3);g.beginPath();g.moveTo(x,y);g.lineTo(x+w,y+rand(-1.5,1.5));g.stroke()}
   for(const x of[-19,13]){g.fillStyle='#96321f';g.fillRect(x,-54,6,49);g.fillStyle='#d4553c';g.fillRect(x,-54,4,48)}
   g.fillStyle='rgba(255,255,255,.35)';rr(g,-26,-51,52,6,3);g.fill()}),
  corn:sprite(34,40,17,34,g=>{g.fillStyle='rgba(40,30,20,.22)';ell(g,0,0,10,3);
   g.fillStyle='#d99a00';ell(g,0,-17,7.6,14);g.fillStyle='#ffd23f';ell(g,0,-17.6,6.8,13.2);
   g.fillStyle='#fff3a6';for(let j=0;j<7;j++)for(let i=-1;i<=1;i++)dot(g,i*3.6+(j%2?1.4:-.4),-28+j*3.6,1.15);
   for(const sd of[-1,1]){g.fillStyle=sd<0?'#3fae52':'#2f9650';g.beginPath();g.moveTo(0,-2);g.quadraticCurveTo(sd*13,-6,sd*9.5,-22);g.quadraticCurveTo(sd*4,-12,0,-2);g.fill()}}),
  egg:sprite(40,36,20,30,g=>{g.fillStyle='rgba(40,30,20,.22)';ell(g,0,0,14,3.4);
   for(const[x,y]of[[-6,-15],[6,-15],[0,-19]]){g.fillStyle='#d9cdb4';ell(g,x,y,5.4,6.8);g.fillStyle='#fffaf0';ell(g,x-.4,y-.5,4.7,6.1)}
   g.fillStyle='#8a5a2b';rr(g,-13,-13,26,13,5);g.fill();g.fillStyle='#c48a4a';rr(g,-13,-14,26,11,5);g.fill();
   g.strokeStyle='rgba(110,70,30,.55)';g.lineWidth=1;for(let i=-10;i<=10;i+=4){g.beginPath();g.moveTo(i,-13);g.lineTo(i+2,-4);g.stroke()}
   g.fillStyle='#e8b877';rr(g,-13.5,-15,27,3.4,1.7);g.fill()}),
  post:sprite(14,36,7,33,g=>{g.fillStyle='rgba(40,30,20,.2)';ell(g,0,0,6,2);g.fillStyle='#7a5231';rr(g,-3.4,-30,6.8,30,2);g.fill();g.fillStyle='#b98654';rr(g,-3.4,-30,4.2,29,2);g.fill();g.fillStyle='#e2b47c';rr(g,-3.8,-32,7.6,4,2);g.fill()})};
 return SP}
function themed(i){if(TS[i])return TS[i];const th=THEMES[i],lf=th.leaf,l2=th.leaf2;
 return TS[i]={
  sky:sprite(LW,CAM.hz+60,0,0,g=>sky(g,th,LW,CAM.hz),2),
  tree:sprite(96,128,48,120,g=>{g.fillStyle='rgba(40,30,20,.2)';ell(g,0,0,30,7);
   g.fillStyle='#6e4a2c';rr(g,-6,-46,12,46,4);g.fill();g.fillStyle='#96683f';rr(g,-6,-46,6,45,4);g.fill();
   g.fillStyle=l2;dot(g,-18,-62,24);dot(g,20,-60,24);dot(g,0,-84,30);
   g.fillStyle=lf;dot(g,-19,-66,21);dot(g,19,-64,21);dot(g,-1,-88,27);
   g.fillStyle='rgba(255,255,255,.22)';dot(g,-9,-97,12);dot(g,-24,-72,8)}),
  bush:sprite(64,42,32,38,g=>{g.fillStyle='rgba(40,30,20,.2)';ell(g,0,0,26,5);g.fillStyle=l2;dot(g,-14,-12,13);dot(g,13,-11,14);dot(g,0,-19,16);
   g.fillStyle=lf;dot(g,-14,-14,11);dot(g,13,-13,12);dot(g,0,-21,14);g.fillStyle='rgba(255,255,255,.22)';dot(g,-5,-26,6);
   g.fillStyle='#ff6fb5';dot(g,-12,-18,2.2);dot(g,9,-24,2.2);g.fillStyle='#fff';dot(g,15,-12,2)}),
  rock:sprite(44,30,22,26,g=>{g.fillStyle='rgba(40,30,20,.2)';ell(g,0,0,18,4);g.fillStyle='#8d93a8';ell(g,0,-9,16,10);g.fillStyle='#b3b9cc';ell(g,-2,-11,13,7.5);g.fillStyle='rgba(255,255,255,.4)';ell(g,-5,-14,6,2.6);
   g.fillStyle='#ffd23f';dot(g,14,-3,2.2);g.fillStyle='#fff';dot(g,-15,-2,2)})}}
function sky(g,th,w,hz){const gr=g.createLinearGradient(0,0,0,hz);gr.addColorStop(0,th.sky[0]);gr.addColorStop(1,th.sky[1]);g.fillStyle=gr;g.fillRect(0,0,w,hz+4);
 g.fillStyle='rgba(255,255,255,.4)';dot(g,w*.77,hz*.5,hz*.2);g.fillStyle=th.sun;dot(g,w*.77,hz*.5,hz*.14);
 g.fillStyle='rgba(255,255,255,.8)';for(const[x,y,r]of[[.16,.56,.1],[.23,.6,.075],[.1,.61,.06],[.52,.44,.07],[.58,.47,.05]]){ell(g,w*x,hz*y,hz*r*2,hz*r)}
 g.fillStyle=th.hill2;ell(g,w*.16,hz*1.1,w*.42,hz*.38);ell(g,w*.9,hz*1.08,w*.4,hz*.32);g.fillStyle=th.hill;ell(g,w*.55,hz*1.14,w*.46,hz*.32)}
function ground(g,c,th,dist,w,h){
 const BL=140,zN=-c.D*.4,far=6400,i0=Math.floor((zN+dist)/BL),Y=z=>c.hz+(c.py-c.hz)*c.D/(c.D+z);
 const quad=(xa,xb,za,zb)=>{const sa=c.D/(c.D+za)*c.k,sb=c.D/(c.D+zb)*c.k,ya=Y(za),yb=Y(zb);g.beginPath();g.moveTo(c.cx+xa*sa,ya);g.lineTo(c.cx+xb*sa,ya);g.lineTo(c.cx+xb*sb,yb);g.lineTo(c.cx+xa*sb,yb);g.closePath();g.fill()};
 g.fillStyle=th.gB;g.fillRect(0,c.hz,w,h-c.hz);
 g.fillStyle=th.gA;for(let i=i0;;i++){const za=Math.max(zN,i*BL-dist),zb=(i+1)*BL-dist;if(za>far)break;if(i&1)continue;const ya=Y(za),yb=Y(zb);g.fillRect(0,yb,w,ya-yb)}
 g.fillStyle=th.rA;quad(-RW,RW,zN,far*4);
 for(let i=i0;;i++){const zr=i*BL-dist,za=Math.max(zN,zr),zb=zr+BL;if(za>far)break;const odd=i&1;
  if(odd){g.fillStyle=th.rB;quad(-RW,RW,za,zb)}
  g.fillStyle=odd?th.e1:th.e2;quad(-RW-11,-RW,za,zb);quad(RW,RW+11,za,zb);
  if(odd&&zr+BL*.2>zN){g.fillStyle=th.dash;quad(-3.5,3.5,zr+BL*.2,zr+BL*.8)}}
 const hh=(c.py-c.hz)*.2,hg=g.createLinearGradient(0,c.hz,0,c.hz+hh);hg.addColorStop(0,`rgba(${th.haze},1)`);hg.addColorStop(1,`rgba(${th.haze},0)`);g.fillStyle=hg;g.fillRect(0,c.hz,w,hh)}
function scenery(g,c,S,dist,w){const B=base(),SPC=190,k0=Math.floor((dist-c.D*.36)/SPC);
 for(let k=k0+30;k>=k0;k--){const z=k*SPC-dist;if(z<-c.D*.36)continue;
  for(const sd of[-1,1]){const h=hash(k*2+(sd>0?1:0)),h2=hash(k*7.3+sd*11);
   const[x,y,s]=pj(c,sd*(RW+62+h*240),z+h2*90);if(x>-70*s&&x<w+70*s)blit(g,h2<.42?S.tree:h2<.78?S.bush:S.rock,x,y,s*(.8+h*.5));
   const[px,py,ps]=pj(c,sd*(RW+26),z),[qx,qy,qs]=pj(c,sd*(RW+26),z+SPC);
   if(px>-20&&px<w+20){g.strokeStyle='#a87747';g.lineWidth=Math.max(.6,3*ps);g.beginPath();g.moveTo(px,py-19*ps);g.lineTo(qx,qy-19*qs);g.moveTo(px,py-10*ps);g.lineTo(qx,qy-10*qs);g.stroke();blit(g,B.post,px,py,ps)}}}}
function pill(g,txt,x,y,px,bg,fg='#fff'){g.font=`800 ${px}px "Baloo 2",system-ui,sans-serif`;const w=g.measureText(txt).width+px*.9,h=px*1.24;
 g.fillStyle='rgba(30,20,50,.28)';rr(g,x-w/2,y-h/2+px*.12,w,h,h/2);g.fill();g.fillStyle=bg;rr(g,x-w/2,y-h/2,w,h,h/2);g.fill();label(g,txt,x,y+px*.06,px,fg,'',0)}
function drawGate(g,c,o,z){if(z<-200)return;const[x0,y,s]=pj(c,0,z),a=z<-30?clamp(1+(z+30)/150,0,1):clamp((5600-z)/600,0,1);if(a<=0)return;
 g.globalAlpha=a;const pw=RW*s,H=112*s,pt=6.5*s;
 for(const sd of[-1,1]){const q=sd<0?o.L:o.R;if(q.gone)continue;const xl=sd<0?x0-pw:x0,fl=q.flip>0?Math.abs(Math.cos(q.flip*Math.PI)):1;
  const gr=g.createLinearGradient(0,y-H,0,y);gr.addColorStop(0,q.good?'rgba(40,150,255,.82)':'rgba(255,70,92,.82)');gr.addColorStop(1,q.good?'rgba(130,225,255,.34)':'rgba(255,160,150,.34)');
  g.fillStyle=gr;g.fillRect(xl+pt,y-H,pw-pt*2,H);
  g.fillStyle='rgba(255,255,255,.2)';g.fillRect(xl+pt,y-H*.94,pw-pt*2,H*.1);
  g.fillStyle=q.good?'#1470d8':'#d42a45';rr(g,xl+pt*.3,y-H-15*s,pw-pt*.6,19*s,6*s);g.fill();
  g.fillStyle=q.good?'#55b4ff':'#ff7a8a';rr(g,xl+pt*.3,y-H-15*s,pw-pt*.6,9*s,5*s);g.fill();
  const px=58*s*(q.txt.length>4?.7:q.txt.length>3?.84:1);
  if(px>5){g.save();g.translate(xl+pw/2,y-H*.48);g.scale(Math.max(.05,fl),1);label(g,q.txt,0,0,px,'#fff',q.good?'#0d4a94':'#941527',Math.max(1.5,7*s));g.restore()}}
 for(const i of[-1,0,1]){const x=x0+i*pw;g.fillStyle='rgba(40,30,20,.22)';ell(g,x,y,pt*1.8,pt*.6);
  g.fillStyle='#74502f';rr(g,x-pt,y-H-22*s,pt*2,H+22*s,pt*.7);g.fill();g.fillStyle='#bd8b57';rr(g,x-pt,y-H-22*s,pt*1.15,H+21*s,pt*.7);g.fill();
  g.fillStyle='#e8a100';dot(g,x,y-H-23*s,pt*1.35);g.fillStyle='#ffd23f';dot(g,x-pt*.2,y-H-24*s,pt*1.05)}
 g.globalAlpha=1}
const PECK=3; /* seeds a second a lone peep manages; each peep after adds .1 */
const TRAP=.066,CAPHI=1.12,FLHI=1.1,BF=1.36;
function drawFence(g,c,z0,len){const B=base(),a=Math.max(z0,-200);if(z0+len<a)return;
 const[ax,ay,as]=pj(c,0,a),[bx,by,bs]=pj(c,0,z0+len);g.strokeStyle='#a87747';g.lineCap='round';
 for(const h of[30,17]){g.lineWidth=Math.max(.8,4*bs);g.beginPath();g.moveTo(ax,ay-h*as);g.lineTo(bx,by-h*bs);g.stroke()}
 for(let z=z0+len;z>=a;z-=86){const[x,y,s]=pj(c,0,z);blit(g,B.post,x,y,s*1.35)}}
const nice=v=>Math.max(1,v<20?Math.round(v):v<120?Math.round(v/5)*5:Math.round(v/10)*10);
const shownFor=c=>c<=50?c:Math.min(110,50+Math.round(Math.sqrt(c-50)*3.2));
const SYM={'+':'+','-':'−','x':'×','/':'÷'};

const Runner={
 bestLine(){const b=Math.round(store.get('runnerBest',0));return b?'Best flock '+b:''},
 begin(arc){this.arc=arc||null;this.big=!arc&&!!(AP.big&&AP.big());this.key=AP.lvKey?AP.lvKey('runner'):'runnerLevel';this.level=arc?arc.level:store.get(this.key,1);this.setup()},
 setup(){
  const L=this.level,D=this.arc?Math.min(L+1,14):L,ti=(L-1)%THEMES.length;
  base();this.lv=L;this.th=THEMES[ti];this.S=themed(ti);
  Object.assign(this,{tm:0,dist:0,v:0,x:0,tx:0,state:'run',intro:1.2,endT:0,over:false,shake:0,tier:1,fireAcc:0,kl:false,kr:false,drag:null,steered:false,bump:0,sndT:0,puffT:0,R:0,why:'',clashT:0,lean:0,picks:[],gates:0,toll:0,arrived:0});
  this.speed=clamp(325+D*3.5,330,400);this.units=[];this.bul=[];this.fx=new FX();this.fxS=new FX();
  this.gen(D);for(const o of this.objs)o.z=o.za;this.fs=0;this.sync();
  hud('Peep Parade','','');
  if(L===1&&!this.arc)toast('Drag left and right to pick a gate');
 },
 /* lay out the road: gate pairs with crows and bales between them, then the Crow King.
    hi follows the best route with no shooting at all (so that route always survives), wr the worst.
    Dials that rise with the level D: m (how near the best route the King demands), hs (crow and bale sizes),
    hp (how often something stands between gates), tight (how close the two offers of a pair are), plus more gates,
    red pairs from 3, guarded gates from 4, divides from 5. */
 gen(D){
  let capEv=null;const O=this.objs=[],ev=[],pick=a=>a[rnd(0,a.length-1)];
  const m=.93*(1-Math.exp(-(D-1)/6)),hs=clamp(.55+.03*D,.55,1.15)+clamp((D-6)*.022,0,.31),hp=clamp(.24+.06*D,.3,.92),tight=clamp((D-3)/14,0,1),bfac=lerp(.8,BF,clamp((D-1)/4,0,1));
  let fenceNext=false,hi=this.count=D<3?5:rnd(4,8),wr=hi,z=1350,prev=null,pain=false,wLeft=D>=3?(D>=8?2:1):0;
  /* Big board: a road about 2.4 times as long with a Crow Captain to get past at the halfway mark; gains per gate are trimmed so the flock ends up a similar size */
  const big=!!this.big&&!this.arc,nS=this.arc?clamp(4+Math.floor(D/4),4,6):D<3?4:D<6?5:D<10?6:D<15?7:D<20?8:9,nG=big?Math.round(nS*2.6):nS,gn=big?.36:1,capAt=Math.floor(nG/2);this.cap=null;
  const opt=(op,v)=>({op,v,txt:SYM[op]+v,good:op==='+'||op==='x',flip:0});
  const ap=(o,c)=>o.op==='+'?c+o.v:o.op==='-'?c-o.v:o.op==='x'?c*o.v:Math.floor(c/o.v);
  const horde=(za,x,hw,n)=>{const cap=hw>100?44:24,mm=[];for(let i=0;i<Math.min(n,cap);i++)mm.push({dx:rand(-hw+13,hw-13),dz:rand(-55,55),ph:rand(0,TAU)});mm.sort((a,b)=>b.dz-a.dz);return{k:'horde',za,x,hw,n,n0:n,m:mm,shown:mm.length,hit:0}};
  const bale=(za,x,hp,has,bonus)=>({k:'bale',za,x,hw:46,n:hp,n0:hp,has:has||null,bonus:bonus||0,hit:0});
  const add=o=>{O.push(o);prev=o};
  for(let i=0;i<nG;i++){
   const pre=hi,fenced=fenceNext,b=lerp(wr,hi,m),kinds=i===0&&D<3?['aa']:big?['am','aa','aa','aa']:['am','am','aa'];
   if(i>0){if(D>=4&&hi>=6)kinds.push('mm');if(hi>=10&&!pain){if(D>=3)kinds.push('ss');if(D>=4)kinds.push('as');if(D>=5)kinds.push('sd');if(D>=9)kinds.push('ss','sd')}}
   let kd=pick(kinds),A,B,guard=false;if(hi>600&&(kd==='am'||kd==='mm'))kd='aa';
   if(kd==='am'){const mu=hi>250||(big&&hi>14)||Math.random()<.6?2:3,gain=(mu-1)*hi;let a=nice(gain*pick([lerp(.45,.75,tight),lerp(.7,.88,tight),lerp(1.35,1.15,tight),lerp(1.8,1.3,tight)]));if(a===gain)a++;A=opt('+',a);B=opt('x',mu)}
   else if(kd==='aa'){const a=nice(hi*rand(.5,1.1)*gn+3);let c=nice(a*rand(lerp(.35,.7,tight),lerp(.75,.92,tight)));if(c>=a)c=a-1;A=opt('+',a);B=opt('+',c)}
   else if(kd==='mm'){A=opt('x',2);B=opt('x',3);guard=true}
   else if(kd==='ss'){const a=nice(hi*rand(.1,.2));let c=nice(hi*rand(lerp(.3,.22,tight),lerp(.5,.4,tight)));if(c<=a)c=a+1;A=opt('-',a);B=opt('-',c)}
   else if(kd==='sd'){const d=hi>=30&&Math.random()<.3?3:2,loss=hi-Math.floor(hi/d);let a=Math.min(hi-2,nice(loss*pick([lerp(.55,.75,tight),lerp(.75,.88,tight),lerp(1.3,1.15,tight)])));if(a===loss)a--;A=opt('-',Math.max(1,a));B=opt('/',d)}
   else{A=opt('+',nice(hi*rand(.5,.9)*gn+1));B=opt('-',nice(hi*rand(.1,.2)));guard=true}
   pain=kd==='ss'||kd==='sd';
   const sw=Math.random()<.5,Lo=sw?B:A,Ro=sw?A:B,bs=ap(Lo,hi)>=ap(Ro,hi)?-1:1,best=bs<0?Lo:Ro,other=bs<0?Ro:Lo;let done=false;
   if(i>0){
    if(!guard&&D>=4&&!pain&&Math.random()<clamp(.05+.02*D,0,.4))guard=true;
    if(guard){const n=Math.min(hi-1,nice(b*rand(.4,.7)*hs));add(Math.random()<.4?bale(z-340,bs*75,n):horde(z-340,bs*75,70,n));prev.still=fenced;ev.push({k:'one',s:bs,n});hi=Math.max(ap(best,hi-n),ap(other,hi));done=true}
    else if(Math.random()<hp){
     const pool=['half','half'];if(D>=2)pool.push('full','bales');if(wLeft>0)pool.push('wb','wb');
     const k=pick(pool),hz=z-(fenced?370:500),sd=Math.random()<.5?-1:1;
     if(k==='half'){const n=nice(b*rand(.4,.75)*hs),h=horde(hz,sd*75,70,n);h.still=fenced;add(h);ev.push({k:'one',s:sd,n})}
     else if(k==='full'){const n=nice(b*rand(.2,.38)*hs);{const h=horde(hz,0,145,n);h.still=fenced;add(h)}ev.push({k:'full',n});hi-=n;wr-=n}
     else if(k==='bales'){const a=nice(b*rand(.1,.2)*hs),c=nice(b*rand(.4,.6)*hs+1),bonus=Math.random()<.65?nice(b*rand(.5,.9)+2):0;add(bale(hz,sd*75,a));add(bale(hz,-sd*75,c,bonus?'egg':null,bonus));ev.push({k:'two',s:sd,n:a,n2:c,bonus});hi-=a;wr-=a}
     else{const n=nice(b*rand(.3,.5)*hs+1);add(bale(hz,sd*75,n,'corn'));ev.push({k:'one',s:sd,n,corn:1});wLeft--}}}
   add({k:'gate',za:z,L:Lo,R:Ro,after:prev,locked:false});ev.push({g:1,L:Lo,R:Ro});
   if(!done)hi=Math.max(ap(Lo,hi),ap(Ro,hi));
   wr=Math.max(1,Math.min(ap(Lo,Math.max(1,wr)),ap(Ro,Math.max(1,wr))));
   /* fenced lanes (level 7 up): a fence runs on from the centre post with crows waiting behind the gate that looks better,
      sometimes a few behind the other one too, so the pair has to be read as gate minus crows */
   fenceNext=false;
   if(D>=7&&Math.random()<clamp((D-4)*TRAP,0,.78)){
    const kl=(PECK+.1*pre)*3,vb=ap(best,pre),vo=ap(other,pre),n=Math.min(Math.floor(vb*.62),nice(kl+Math.max(1,vb-vo)*rand(.6,1.8)));
    if(n>=2&&vo>2){const n2=Math.random()<.4?Math.max(1,nice(n*rand(.15,.45))):0,hd=(sd,v)=>{const h=horde(z+205,sd*75,70,v);h.still=true;add(h)};fenceNext=true;
     add({k:'fence',za:z,len:320,side:0});hd(bs,n);if(n2)hd(-bs,n2);ev.push({k:'trap',s:bs,n,n2});
     hi=Math.max(2,hi-Math.max(0,Math.ceil(n-kl)),Math.min(hi,vo)-Math.max(0,Math.ceil(n2-kl)))}}
   z+=rnd(1000,1150);
   if(big&&i===capAt-1){const cn=Math.max(3,nice(lerp(wr,hi,Math.max(m,.55))*rand(.42,.56)));this.cap={k:'boss',mid:true,za:z,x:0,hw:RW,n:cn,n0:cn,hit:0};add(this.cap);ev.push(capEv={k:'full',n:cn});hi=Math.max(2,hi-cn);wr=Math.max(1,wr-cn);fenceNext=false;z+=1100}}
  /* size the King from every possible route: play out all left/right choices (with typical shooting) and put him
     at the q-th route from the bottom, so about 1-q of careless routes still win; never above what the best route can beat */
  const T=860/(this.speed+40)*.85,kill=(c,tr)=>TIER[tr]*(PECK+.1*c)*T;
  const route=(bits,stop)=>{let c=this.count,tr=0,gi=0,dead=false,pre=c,blk=false,bg=false,pl=0,f=1,tb=false;
   const hit=v=>{const cost=Math.max(0,Math.ceil(v-kill(c,tr)*f));if(cost>=c*.75)dead=true;else c-=cost};
   for(const e of ev){if(dead)break;if(stop&&gi>=stop&&e.k!=='trap')return c;const R=bits>>gi&1;if(!e.g&&e.k!=='trap')blk=e.k!=='one'||(R?1:-1)===e.s;else if(e.g){bg=blk;blk=false}
    f=e.k==='full'||!pl||pl===(R?1:-1)?1:.45;if(tb&&!e.g&&e.k!=='trap')f=Math.min(f,.45); /* fenced crows soak up the seeds first */
    if(e.g)tb=false; /* a lane change leaves less time to shoot */
    if(e.g){pl=R?1:-1;pre=c;c=Math.min(9999,ap(R?e.R:e.L,c));gi++;if(c<=0)dead=true}
    else if(e.k==='full')hit(e.n);
    else if(e.k==='one'){if((R?1:-1)===e.s){hit(e.n);if(!dead&&e.corn)tr=Math.min(2,tr+1)}}
    else if(e.k==='trap'){const v=((bits>>gi-1&1)?1:-1)===e.s?e.n:e.n2,cost=Math.max(0,Math.ceil(v-kill(pre,tr)*(bg?.3:.7)-kill(c,tr)*.15));if(cost>=c*.75)dead=true;else c-=cost;tb=v>0;continue}
    else if((R?1:-1)===e.s)hit(e.n);else{hit(e.n2);if(!dead)c+=e.bonus}}
   return dead?0:c+kill(c,tr)};
  /* the Captain is sized from the flock the plain route really brings him: about half of it */
  if(capEv){let pb=0;for(let j=0;j<capAt;j++)if(route(pb|1<<j,j+1)>route(pb,j+1))pb|=1<<j;const cc=route(pb,capAt);if(cc>0)capEv.n=this.cap.n=this.cap.n0=Math.max(3,nice(cc*rand(.58,.72)))}
  const st=[];this.bestBits=0;
  /* Small plays out every route; a Big road has too many, so it samples 700 of them */
  for(let i=0,bv=-1,N=big?700:1<<nG;i<N;i++){const b=big?Math.floor(Math.random()*2**nG):i,v=route(b);st.push(v);if(v>bv){bv=v;this.bestBits=b}}st.sort((a,b)=>a-b);
  const q=clamp(.98*(1-Math.exp(-(D-1)/2.7))-(this.arc?.08:0),0,.98),alive=st.filter(v=>v>0);let top=st[st.length-1];
  /* the plain route: at every pair take the side worth more on the spot (sum less fenced crows), no looking further ahead.
     The King is never set above what that route brings, so picking the better gate each time is always enough */
  let gb=0;for(let j=0;j<nG;j++)if(route(gb|1<<j,j+1)>route(gb,j+1))gb|=1<<j;const plain=route(gb);
  if(big){let bb=gb,bv=plain;for(let p=0;p<2;p++)for(let j=0;j<nG;j++){const v=route(bb^1<<j);if(v>bv){bv=v;bb^=1<<j}}if(bv>=top){top=bv;this.bestBits=bb}}
  if(((!alive.length&&!big)||!(plain>0))&&(this.tries=(this.tries||0)+1)<40)return this.gen(D); /* no route survives on paper: deal a new road */
  this.tries=0;
  const want=Math.max(alive[0]||1,st[Math.floor(q*(st.length-1))])*bfac,lv=clamp((D-1)/19,0,1),mid=clamp((D-6)/4,0,1)*clamp((16-D)/6,0,1),n=Math.max(2,Math.min(Math.floor(plain*lerp(.95,1.12,lv)),Math.floor(top*(lerp(.8,CAPHI,lv)+.16*mid)),nice(Math.max(want,D<3?0:top*(lerp(.35,FLHI,lv)+.36*mid)))));
  this.boss={k:'boss',za:z+150,x:0,hw:RW,n,n0:n,hit:0};O.push(this.boss);this.ref=hi;this.len=this.boss.za},
 /* keep the visible crowd in step with the count */
 sync(){this.count=Math.max(0,Math.round(this.count));const n=shownFor(this.count),U=this.units;let pf=0;
  while(U.length>n){const u=U.pop();if(pf++<14){const[x,y,s]=pj(CAM,u.x,u.z);this.fx.puff(x,y-10*s,'#fff3a6',1,40,5);if(pf<7)this.fx.burst(x,y-10*s,['#ffd93b','#fff6ae','#f4b61c'],2,120)}}
  while(U.length<n)U.push({x:this.x+rand(-8,8),z:rand(-8,8),ox:0,oz:0,ph:rand(0,TAU),rate:rand(7,16),sc:0});
  const sp=Math.min(10,76/Math.sqrt(n||1));this.R=sp*Math.sqrt(n);
  U.forEach((u,i)=>{const r=sp*Math.sqrt(i+.35),a=i*2.39996;u.ox=Math.cos(a)*r;u.oz=Math.sin(a)*r*1.2})},
 pos(){return pj(CAM,this.x,0)},
 worth(o,q){const c=this.count,v=q.op==='+'?c+q.v:q.op==='-'?c-q.v:q.op==='x'?c*q.v:Math.floor(c/q.v),sd=q===o.L?-1:1;let w=v;
  for(const h of this.objs)if(h.k==='horde'&&h.still&&!h.dead&&h.za>o.za&&h.za<o.za+320&&h.x*sd>0)w-=Math.ceil(h.n);return w},
 applyGate(q,o){if(o){const p=q===o.L?o.R:o.L,a=this.worth(o,q),b=this.worth(o,p);this.gates++;if(b>a)this.picks.push({i:this.gates,took:q.txt,other:p.txt,d:b-a})}
  const c0=this.count,c=clamp(q.op==='+'?c0+q.v:q.op==='-'?c0-q.v:q.op==='x'?c0*q.v:Math.floor(c0/q.v),0,9999),[sx,sy]=this.pos();
  this.count=c;this.bump=1;this.fx.text(sx,sy-78,q.txt,q.good?'#9be7ff':'#ff97a2',36,1);
  this.fx.burst(CAM.cx+(this.x<0?-75:75),sy-56,q.good?['#55b4ff','#bfe9ff','#fff']:['#ff5a6e','#ffc0c6','#fff'],20,230);this.fx.ring(sx,sy-10,this.R+14,q.good?'#bfe9ff':'#ffc0c6',.5);
  if(q.good)q.op==='x'?sfx.size():sfx.go();else{sfx.nope();this.shake=.2}
  this.sync();if(c<=0)this.fail('gate')},
 hurt(cost,why){const c=Math.min(cost,this.count),[sx,sy]=this.pos();this.count-=c;this.toll+=c;this.bump=1;this.shake=.25;
  if(c>0){this.fx.text(sx,sy-78,'−'+c,'#ff97a2',30,.9);sfx.gulp()}this.sync();if(this.count<=0)this.fail(why)},
 collect(o){const[sx,sy]=this.pos();o.dead=true;
  if(o.has==='corn'){if(this.tier<3)this.tier++;this.fx.text(sx,sy-96,TNAME[this.tier-1]+'!','#fff3a6',24,1.2);sfx.size()}
  else{this.count=Math.min(9999,this.count+o.bonus);this.bump=1;this.fx.text(sx,sy-78,'+'+o.bonus,'#9be7ff',34,1);sfx.go();this.sync()}
  this.fx.ring(sx,sy-10,this.R+18,'#fff3a6',.5)},
 kill(o){const[x,y,s]=pj(CAM,o.x,o.z);o.n=0;
  if(o.k==='horde'){o.dead=true;this.fx.burst(x,y-14*s,['#3a3670','#6964b8','#fff'],16,180);sfx.park()}
  else if(o.k==='bale'){this.fx.burst(x,y-26*s,['#ffe693','#e6ad36','#fff6d0'],22,210);this.fx.puff(x,y-26*s,'rgba(255,240,180,.9)',6,60,9*s);sfx.park();
   if(o.has){o.k='pick';o.hw=52}else o.dead=true}
  else{o.dead=true;for(let i=0;i<5;i++)this.fx.burst(x+rand(-50,50)*s,y-rand(20,120)*s,['#3a3670','#6964b8','#ffd23f','#fff'],16,280);this.fx.ring(x,y-70*s,90*s,'#fff');
   if(o.mid){if(this.state==='clash')this.state='run';this.shake=.3;sfx.size();this.fx.text(LW/2,300,'Captain down!','#fff3a6',30,1.3)}else this.win()}},
 win(){if(this.state==='won'||this.state==='lost')return;this.state='won';this.endT=1.6;this.shake=.35;sfx.win();this.fxS.confetti()},
 fail(why){if(this.state==='won'||this.state==='lost')return;this.state='lost';this.why=why;this.endT=1.1;this.shake=.45;this.count=0;this.sync();sfx.lose()},
 finish(win){const B=this.boss,menu={t:'Menu',f:()=>location.hash=''};
  if(win){const rem=Math.round(this.count),ref=Math.max(1,this.ref-B.n0*.75),stars=rem>=ref*.6?3:rem>=ref*.25?2:1;
   if(this.arc){AP.arcade.end(true,80+stars*40);return}
   if(rem>store.get('runnerBest',0))store.set('runnerBest',rem);
   this.level++;store.set(this.key||'runnerLevel',this.level);
   modal({title:'Crow King toppled!',stars,text:`${rem} ${rem===1?'peep':'peeps'} strutted past the finish.`+(this.picks.length?` ${this.picks.length} of ${this.gates} gate picks were the weaker side.`:' Every gate pick was the better one.'),btns:[{t:'Next level',p:1,f:()=>this.setup()},menu]})}
  else{if(this.arc){AP.arcade.end(false);return}
   const txt={gate:'That gate took away more peeps than you had.',horde:'The crows out-numbered the flock. Peck them down from a distance, or steer around them.',bale:'The flock hit a hay bale it had not pecked through.',boss:`You reached the Crow ${this.foe&&this.foe.mid?'Captain':'King'} with ${this.arrived} against his ${this.kingAt}.`}[this.why];
   const P=this.picks,worst=P.slice().sort((a,b)=>b.d-a.d)[0],toll=this.toll;
   const how=P.length?` ${P.length} of your ${this.gates} gate ${this.gates===1?'pick':'picks'} left you fewer peeps than the other side would have; the costliest was gate ${worst.i} (${worst.took} instead of ${worst.other}).`+(toll>0?` Crows and bales took ${toll} more.`:''):toll>0?` Every gate pick was the better one; crows and bales took ${toll} peeps, so peck them down sooner or steer around them.`:'';
   modal({title:'Flock scattered',text:txt+how,btns:[{t:'Retry level',p:1,f:()=>this.setup()},menu]})}},
 down(p){this.drag={px:p.x,x0:this.tx};this.steered=true},
 move(p){if(this.drag)this.tx=this.drag.x0+(p.x-this.drag.px)*1.3},
 up(){this.drag=null},
 key(k,on){k=k.toLowerCase();if(k==='arrowleft'||k==='a'){this.kl=on;this.steered=true;return true}if(k==='arrowright'||k==='d'){this.kr=on;this.steered=true;return true}return false},
 update(dt){
  this.tm+=dt;if(this.intro>0)this.intro-=dt;if(this.shake>0)this.shake-=dt;if(this.bump>0)this.bump-=dt*3;this.sndT-=dt;this.puffT-=dt;
  const run=this.state==='run',go=run&&this.intro<.7;
  this.v=lerp(this.v,go?this.speed:0,1-Math.exp(-dt*(go?3:5)));this.dist+=this.v*dt;
  /* steering */
  if(run){this.tx+=((this.kr?1:0)-(this.kl?1:0))*460*dt;const lim=RW-Math.max(12,Math.min(this.R,70)*.6);this.tx=clamp(this.tx,-lim,lim);
   this.fs=0;for(const o of this.objs)if(o.k==='fence'&&o.z<=24&&o.z+o.len>-10){if(!o.side)o.side=this.x<0?-1:1;const mn=Math.max(16,Math.min(this.R,70)*.36);if(o.side<0){this.tx=Math.min(this.tx,-mn);this.x=Math.min(this.x,-mn*.5)}else{this.tx=Math.max(this.tx,mn);this.x=Math.max(this.x,mn*.5)}this.fs=o.side}
   if(this.drag)this.drag.x0=clamp(this.drag.x0,-lim-200,lim+200)}
  const ox=this.x;this.x=lerp(this.x,this.tx,1-Math.exp(-dt*16));this.lean=lerp(this.lean,clamp((this.x-ox)/Math.max(dt,.001)/400,-1,1),1-Math.exp(-dt*10));
  const push=this.state==='clash'?34:0;
  for(const u of this.units){const k=1-Math.exp(-dt*u.rate);u.x+=(this.x+u.ox-u.x)*k;u.z+=(u.oz+push-u.z)*k;if(u.sc<1)u.sc=Math.min(1,u.sc+dt*5)}
  /* objects */
  const front=16+this.R*.45,reach=Math.min(this.R,62)*.5,tg=[];
  for(const o of this.objs){o.z=o.za-this.dist;if(o.hit>0)o.hit-=dt*6;if(o.dead)continue;
   if(o.k==='gate'){for(const q of[o.L,o.R])if(q.flip>0)q.flip-=dt*3;
    /* a divide gate only stays a divide if it comes out whole; otherwise it turns into the equal take-away */
    if(!o.locked&&(!o.after||o.after.z<-5)){o.locked=true;for(const q of[o.L,o.R])if(q.op==='/'&&this.count%q.v){const k=this.count-Math.floor(this.count/q.v);q.op='-';q.v=k;q.txt=SYM['-']+k;q.flip=1}}
    if(run&&!o.done&&o.z<=0){o.done=true;const q=this.x<0?o.L:o.R;q.gone=true;this.applyGate(q,o)}}
   else if(o.k==='fence'){}
   else if(o.k==='boss'){if(o.z<1100&&o.z>0)tg.push(o);if(run&&o.z<=96+this.R*.5){this.state='clash';this.foe=o;o.n=Math.ceil(o.n);this.arrived=this.count;this.kingAt=o.n;this.clashT=.2;this.bul.length=0}}
   else{if(o.k==='horde'&&run&&o.z<1700&&!o.still)o.za-=40*dt;
    if(o.k!=='pick'&&o.z<1100&&o.z>0)tg.push(o);
    if(run&&o.z<=front&&o.z>-34&&Math.abs(o.x-this.x)<o.hw+reach&&!(this.fs&&o.x*this.fs<0)){
     if(o.k==='pick')this.collect(o);
     else{const cost=Math.ceil(o.n),[x,y,s]=pj(CAM,o.x,o.z),kd=o.k;o.dead=true;
      this.fx.burst(x,y-16*s,kd==='horde'?['#3a3670','#6964b8','#ffd93b']:['#ffe693','#e6ad36','#ffd93b'],20,200);
      if(kd==='bale'&&o.has&&cost<this.count){this.hurt(cost,kd);this.collect(o)}else this.hurt(cost,kd)}}}}
  this.objs=this.objs.filter(o=>o.z+(o.len||0)>-320);
  /* seeds */
  if(run&&go&&this.count>0){const dps=TIER[this.tier-1]*(PECK+.1*this.count),dmg=Math.max(1,Math.ceil(dps/60)),rate=dps/dmg;this.fireAcc+=rate*dt;
   while(this.fireAcc>=1){this.fireAcc--;{const u=this.units[rnd(0,this.units.length-1)];this.bul.push({x:this.x+u.ox*.7,z:u.z+10,d:dmg,k:Math.min(2.4,1+Math.log2(dmg)*.3)})}}}
  for(const b of this.bul){const z0=b.z;b.z+=1500*dt;
   for(const o of tg){if(o.dead||o.k==='pick')continue;const zf=o.z-(o.k==='horde'?50:o.k==='boss'?44:18);
    if(b.z>=zf&&z0<=o.z+60&&Math.abs(b.x-o.x)<o.hw+5){b.dead=true;o.n-=b.d;o.hit=1;
     if(this.puffT<=0){this.puffT=.04;const[x,y,s]=pj(CAM,b.x,zf);this.fx.puff(x,y-(o.k==='boss'?60:16)*s,o.k==='bale'?'#fff0b4':'rgba(255,255,255,.9)',1,30,5*s+1)}
     if(this.sndT<=0){this.sndT=.085;sfx.pop(rnd(0,5))}
     if(o.n<=0)this.kill(o);
     else if(o.k==='horde'){const t=o.n0<=o.m.length?Math.ceil(o.n):Math.max(1,Math.ceil(o.m.length*o.n/o.n0));while(o.shown>t){o.shown--;const m=o.m[o.shown],[x,y,s]=pj(CAM,o.x+m.dx,o.z+m.dz);this.fx.puff(x,y-12*s,'#6964b8',2,40,5*s+1)}}
     break}}
   if(b.z>960)b.dead=true}
  this.bul=this.bul.filter(b=>!b.dead);
  /* showdown: both sides trade one for one until someone runs out */
  if(this.state==='clash'){this.clashT-=dt;this.shake=.22;const B=this.foe||this.boss;
   while(this.clashT<=0&&this.state==='clash'){this.clashT+=.04;const k=Math.max(1,Math.ceil(Math.max(this.count,B.n)/40)),d=Math.min(k,this.count,B.n=Math.ceil(B.n));
    this.count-=d;B.n-=d;B.hit=1;this.bump=.6;sfx.tick();
    const[x,y,s]=pj(CAM,rand(-60,60),B.z-30);this.fx.burst(x,y-rand(10,70)*s,['#ffd93b','#3a3670','#fff'],3,190);this.sync();
    if(B.n<=0&&this.count>0)this.kill(B);else if(this.count<=0)this.fail('boss')}}
  this.fx.update(dt);this.fxS.update(dt);
  setSub((this.arc?'':`Level ${this.lv} · `)+Math.round(TIER[this.tier-1]*(PECK+.1*this.count))+' pecks/s');setPill(this.count+(this.count===1?' peep':' peeps'),run&&this.count<=3);
  if((this.state==='won'||this.state==='lost')&&!this.over){this.endT-=dt;if(this.endT<=0){this.over=true;this.finish(this.state==='won')}}
 },
 drawFlock(g){const c=CAM,tm=this.tm,B=SP,won=this.state==='won',mv=this.v>40||won;
  for(const b of this.bul){const[x,y,s0]=pj(c,b.x,b.z),s=s0*b.k;g.fillStyle='rgba(255,255,255,.5)';ell(g,x,y-13*s0+7*s,1.8*s+.4,6*s+1);g.fillStyle=BCOL[this.tier-1];ell(g,x,y-13*s0,2.8*s+.7,4.6*s+1);g.fillStyle='#fff';ell(g,x,y-13*s0-s,1.2*s+.3,2*s+.4)}
  const U=this.units.slice().sort((a,b)=>b.z-a.z);
  for(const u of U){const[x,y,s]=pj(c,u.x,u.z),hop=mv?Math.abs(Math.sin(tm*(won?9:13)+u.ph))*(won?9:2.6):0,f=mv?Math.floor(tm*10+u.ph)%2:0;
   g.save();g.translate(x,y-hop*s);g.rotate(this.lean*.16);const k=s*1.12*smooth(u.sc);g.scale(k,k);g.drawImage(B.chick[f].c,-12,-28,24,32);g.restore()}
  if(this.count>0){const[x,y]=pj(c,this.x,this.R*1.2+10),b=1+Math.max(0,this.bump)*.35;pill(g,String(this.count),x,y-40,19*b,'#2f3b66')}},
 drawObj(g,o){const c=CAM,tm=this.tm,B=SP;if(o.dead||o.z>6200)return;
  if(o.k==='gate'){drawGate(g,c,o,o.z);return}
  if(o.k==='fence'){drawFence(g,c,o.z,o.len);return}
  const[x,y,s]=pj(c,o.x,o.z),far=clamp((6000-o.z)/500,0,1);g.globalAlpha=far;
  if(o.k==='horde'){for(let i=0;i<o.shown;i++){const m=o.m[i],[mx,my,ms]=pj(c,o.x+m.dx,o.z+m.dz),f=Math.floor(tm*7+m.ph)%2;blit(g,B.crow[f],mx,my-Math.abs(Math.sin(tm*8+m.ph))*3*ms,ms*1.45)}
   const px=30*s*(1+Math.max(0,o.hit)*.12);if(px>6)pill(g,String(Math.ceil(o.n)),x,y-74*s,px,'#e0263c')}
  else if(o.k==='bale'){const k=s*(1+Math.max(0,o.hit)*.06);
   if(o.has){const bob=Math.sin(tm*4)*3*s;g.fillStyle=`rgba(255,246,170,${.35+.2*Math.sin(tm*6)})`;dot(g,x,y-78*s+bob,20*s);blit(g,o.has==='corn'?B.corn:B.egg,x,y-58*s+bob,s*.95)}
   blit(g,B.bale,x,y,k*1.15);const px=27*s;if(px>6)label(g,String(Math.ceil(o.n)),x,y-30*s,px,'#fff','#7a4a10',Math.max(1.5,5*s))}
  else if(o.k==='pick'){const bob=Math.sin(tm*5)*4*s;g.fillStyle=`rgba(255,246,170,${.4+.25*Math.sin(tm*7)})`;ell(g,x,y-20*s+bob,30*s,26*s);g.strokeStyle='rgba(255,255,255,.8)';g.lineWidth=2*s;g.beginPath();g.ellipse(x,y,30*s,9*s,0,0,TAU);g.stroke();
   blit(g,o.has==='corn'?B.corn:B.egg,x,y-6*s+bob,s*1.5);if(o.has==='egg'&&s*24>6)label(g,'+'+o.bonus,x,y-66*s+bob,24*s,'#fff','#1470d8',Math.max(1.5,5*s))}
  else{const ks=o.mid?.62:1,wob=this.state==='clash'&&this.foe===o?Math.sin(tm*50)*4:Math.sin(tm*3)*2,k=s*ks*(1+Math.max(0,o.hit)*.05);
   g.save();g.translate(x+wob*s,y);g.rotate(Math.sin(tm*2.2)*.03);g.scale(k,k*(1+Math.sin(tm*4)*.02));g.drawImage(B.king.c,-95,-172,190,190);g.restore();
   const px=38*s*(1+Math.max(0,o.hit)*.1);if(px>7){pill(g,String(Math.ceil(o.n)),x,y-182*s*ks,px,'#e0263c');
    const w=120*s*ks,h=9*s,by=y-154*s*ks-(o.mid?4*s:0);g.fillStyle='rgba(30,20,50,.5)';rr(g,x-w/2,by,w,h,h/2);g.fill();g.fillStyle='#ffd23f';rr(g,x-w/2,by,w*clamp(o.n/o.n0,0,1),h,h/2);g.fill()}}
  g.globalAlpha=1},
 draw(g){const c=CAM,th=this.th,tm=this.tm,O=this.objs;
  g.fillStyle=th.gB;g.fillRect(0,0,LW,LH);
  g.save();if(this.shake>0)g.translate(Math.sin(tm*80)*this.shake*7,Math.cos(tm*67)*this.shake*4);
  g.drawImage(this.S.sky.c,0,0,LW,this.S.sky.h);
  ground(g,c,th,this.dist,LW,LH);scenery(g,c,this.S,this.dist,LW);
  let drawn=false;
  for(let i=O.length-1;i>=0;i--){const o=O[i];if(!drawn&&o.z<-8){this.drawFlock(g);drawn=true}this.drawObj(g,o)}
  if(!drawn)this.drawFlock(g);
  this.fx.draw(g);g.restore();this.fxS.draw(g);
  /* how far along the road */
  const u=clamp(this.dist/(this.len-110),0,1),x0=74,w=252,y=68;
  g.fillStyle='rgba(30,20,50,.3)';rr(g,x0-3,y-3,w+6,12,6);g.fill();g.fillStyle='rgba(255,255,255,.85)';rr(g,x0,y,w,6,3);g.fill();g.fillStyle='#ff4f6d';rr(g,x0,y,Math.max(6,w*u),6,3);g.fill();
  g.fillStyle='#2b1d3a';dot(g,x0+w*u,y+3,7.5);g.fillStyle='#ffd93b';dot(g,x0+w*u,y+3,5.5);
  g.save();g.translate(x0+w+13,y+3);g.fillStyle='#2b1d3a';g.beginPath();g.moveTo(-9,7);g.lineTo(-10,-7);g.lineTo(-5,-2);g.lineTo(0,-9);g.lineTo(5,-2);g.lineTo(10,-7);g.lineTo(9,7);g.closePath();g.fill();
  g.fillStyle='#ffd23f';g.beginPath();g.moveTo(-7,5);g.lineTo(-7.6,-3.4);g.lineTo(-4.6,.4);g.lineTo(0,-6);g.lineTo(4.600,.4);g.lineTo(7.6,-3.4);g.lineTo(7,5);g.closePath();g.fill();g.restore();
  if(!this.boss.dead)pill(g,String(Math.ceil(this.boss.n)),x0+w+10,y+24,14,'#e0263c');
  if(this.cap){const cx=x0+w*clamp(this.cap.za/(this.len-110),0,1);g.fillStyle='#2b1d3a';rr(g,cx-2.5,y-5,5,16,2.5);g.fill();g.fillStyle=this.cap.dead?'#9aa3b5':'#e0263c';rr(g,cx-1.2,y-3.6,2.4,13.2,1.2);g.fill()}
  if(!this.steered&&this.state==='run'&&this.level<=2&&!this.arc&&tm>.8){const hx=200+Math.sin(tm*2.6)*78,hy=706;
   g.strokeStyle='rgba(255,255,255,.75)';g.lineWidth=5;g.lineCap='round';g.beginPath();g.moveTo(112,hy);g.lineTo(288,hy);g.stroke();
   g.fillStyle='#fff';for(const sd of[-1,1]){g.beginPath();g.moveTo(200+sd*100,hy);g.lineTo(200+sd*86,hy-9);g.lineTo(200+sd*86,hy+9);g.closePath();g.fill()}
   g.fillStyle='rgba(30,20,50,.25)';dot(g,hx,hy+3,15);g.fillStyle='#fff';dot(g,hx,hy,14);g.fillStyle='#ff4f6d';dot(g,hx,hy,8);label(g,'Drag to steer',200,hy+30,17,'#fff','#2b1d3a',4)}
  if(this.intro>0){const a=clamp(this.intro*2,0,1),s=1+Math.max(0,this.intro-.9)*2;g.globalAlpha=a;g.save();g.translate(LW/2,300);g.scale(s,s);label(g,this.arc?'Peep Parade':'Level '+this.level,0,0,this.arc?40:46,'#fff','#2b1d3a',9);g.restore();g.globalAlpha=1}
 },
 /* animated card picture for the menu (320x180) */
 art(g,t){const c=ACAM,th=THEMES[0],S=themed(0),B=base(),dist=t*300,cyc=2700,ph=dist%cyc,n=Math.floor(dist/cyc)%2,zg=2000-ph;
  const A=this._a||(this._a={G:[{L:{txt:'+30',good:true,flip:0},R:{txt:'×3',good:true,flip:0}},{L:{txt:'−15',good:false,flip:0},R:{txt:'+40',good:true,flip:0}}],
   m:Array.from({length:12},(_,i)=>({dx:hash(i+40)*110-55,dz:hash(i+90)*90-45,ph:i})).sort((a,b)=>b.dz-a.dz)});
  sky(g,th,320,c.hz);ground(g,c,th,dist,320,180);scenery(g,c,S,dist,320);
  const side=n?1:-1,fx=side*70*smooth(clamp((1700-zg)/900,0,1))*clamp((zg+700)/450,0,1),cnt=zg<0?(n?44:48):16,hz=zg+520;
  if(hz>70){const left=Math.ceil(12*clamp((hz-70)/700,0,1));for(let i=0;i<left;i++){const m=A.m[i],[x,y,s]=pj(c,side*75+m.dx,hz+m.dz);blit(g,B.crow[Math.floor(t*7+m.ph)%2],x,y-Math.abs(Math.sin(t*8+m.ph))*3*s,s*1.1)}
   const[x,y,s]=pj(c,side*75,hz);if(left&&s*28>5)pill(g,String(left*2),x,y-62*s,28*s,'#e0263c')}
  if(zg>-190){const G=A.G[n];G.L.gone=G.R.gone=false;if(zg<=0)(side<0?G.L:G.R).gone=true;drawGate(g,c,G,zg)}
  for(let i=0;i<5;i++){const bz=((t*1500+i*190)%900)+20,[x,y,s]=pj(c,fx+Math.sin(i*2.1)*22,bz);g.fillStyle='#ffe34d';ell(g,x,y-13*s,2.8*s+.5,4.6*s+.8)}
  const sp=Math.min(10,76/Math.sqrt(cnt)),U=[];for(let i=0;i<cnt;i++){const r=sp*Math.sqrt(i+.35),a=i*2.39996;U.push([Math.cos(a)*r,Math.sin(a)*r*1.2,i])}
  U.sort((a,b)=>b[1]-a[1]);for(const[ux,uz,i]of U){const[x,y,s]=pj(c,fx+ux,uz);blit(g,B.chick[Math.floor(t*10+i)%2],x,y-Math.abs(Math.sin(t*13+i*1.7))*2.6*s,s*1.12)}
  const[lx,ly]=pj(c,fx,sp*Math.sqrt(cnt)*1.2+10);pill(g,String(cnt),lx,ly-26,13,'#2f3b66')}
};
AP.register('runner',Runner,{big:true,title:'Peep Parade',blurb:"Drag to steer a flock of chicks down the road. Each pair of gates does one sum to your flock, so read both and take the better one. The flock pecks at crows and hay bales ahead; whatever is left standing costs you that many. Reach the Crow King with more peeps than he has."});
})();
