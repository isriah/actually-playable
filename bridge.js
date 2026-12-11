'use strict';
/* PONTOON PANIC: one floating bridge, a road full of trucks and a river full of barges.
   Tap to float the spans out for trucks, tap again to pull them back for boats. Every launch uses up a span. */
(()=>{
const{LW,LH,TAU,rnd,rand,clamp,lerp,smooth,store,shade,rr,dot,ell,label,sprite,blit,sfx,FX,toast,modal,hud,setPill,dock}=AP;
const STEP=2,HW=56,SPAN=60,DEP=.45,RET=.4,LANE=6.5,CX=200,CY=372;

/* ---- smooth paths: Catmull-Rom through the points, resampled every STEP px ---- */
function mkPath(pts){
 const raw=[],n=pts.length;
 for(let i=0;i<n-1;i++){const a=pts[Math.max(0,i-1)],b=pts[i],c=pts[i+1],d=pts[Math.min(n-1,i+2)];
  for(let k=0;k<20;k++){const t=k/20,t2=t*t,t3=t2*t,f=j=>.5*(2*b[j]+(c[j]-a[j])*t+(2*a[j]-5*b[j]+4*c[j]-d[j])*t2+(3*b[j]-a[j]-3*c[j]+d[j])*t3);raw.push([f(0),f(1)])}}
 raw.push(pts[n-1]);
 const X=[raw[0][0]],Y=[raw[0][1]];let px=X[0],py=Y[0],need=STEP;
 for(let i=1;i<raw.length;i++){let d=Math.hypot(raw[i][0]-px,raw[i][1]-py);if(!d)continue;const ux=(raw[i][0]-px)/d,uy=(raw[i][1]-py)/d;
  while(d>=need){px+=ux*need;py+=uy*need;X.push(px);Y.push(py);d-=need;need=STEP}
  need-=d;px=raw[i][0];py=raw[i][1]}
 const N=X.length,len=(N-1)*STEP;
 return{len,
  at(s,o={}){const i=clamp(Math.floor(s/STEP),0,N-2),f=s/STEP-i,j0=Math.max(0,i-3),j1=Math.min(N-1,i+4);o.x=X[i]+(X[i+1]-X[i])*f;o.y=Y[i]+(Y[i+1]-Y[i])*f;o.a=Math.atan2(Y[j1]-Y[j0],X[j1]-X[j0]);return o},
  near(x,y){let b=0,bd=1e9;for(let i=0;i<N;i++){const d=(X[i]-x)**2+(Y[i]-y)**2;if(d<bd){bd=d;b=i}}return{s:b*STEP,d:Math.sqrt(bd)}},
  trace(g,s0=0,s1=len){g.beginPath();for(let i=Math.ceil(s0/STEP),e=Math.floor(s1/STEP);i<=e;i++)g.lineTo(X[i],Y[i])}};
}
const RIV=mkPath([[450,60],[372,170],[290,272],[CX,CY],[110,472],[40,585],[-50,700]]);
const uC=RIV.near(CX,CY).s,aR=RIV.at(uC).a,aB=aR-Math.PI/2,NX=Math.cos(aB),NY=Math.sin(aB);
const ROAD=mkPath([[30,-50],[34,70],[52,180],[88,262],[CX-NX*100,CY-NY*100],[CX-NX*SPAN,CY-NY*SPAN],[CX,CY],[CX+NX*SPAN,CY+NY*SPAN],[CX+NX*100,CY+NY*100],[318,500],[338,600],[330,700],[322,810]]);
const sA=ROAD.near(CX-NX*SPAN,CY-NY*SPAN).s,sB=ROAD.near(CX+NX*SPAN,CY+NY*SPAN).s,RL=ROAD.len;
const TILES=[[82,372],[318,372]];

/* ---- sprites (all drawn facing +x, seen from above) ---- */
function wheels(g,xs,w){g.fillStyle='#1c212b';for(const x of xs){rr(g,x-3.2,-w/2-1.3,6.4,3.2,1.2);g.fill();rr(g,x-3.2,w/2-1.9,6.4,3.2,1.2);g.fill()}}
function logL(g,x,y,l,r){const gr=g.createLinearGradient(0,y-r,0,y+r);gr.addColorStop(0,'#d39a62');gr.addColorStop(.5,'#a86c39');gr.addColorStop(1,'#6b411e');g.fillStyle=gr;rr(g,x,y-r,l,2*r,r);g.fill();g.fillStyle='#f3d6a6';ell(g,x+r*.75,y,r*.55,r*.85);g.fillStyle='#b9824a';ell(g,x+r*.75,y,r*.2,r*.4)}
function logV(g,x,y,l,r){const gr=g.createLinearGradient(x-r,0,x+r,0);gr.addColorStop(0,'#d39a62');gr.addColorStop(.5,'#a86c39');gr.addColorStop(1,'#6b411e');g.fillStyle=gr;rr(g,x-r,y,2*r,l,r);g.fill();g.fillStyle='#f3d6a6';ell(g,x,y+l-r*.75,r*.85,r*.55);g.fillStyle='#b9824a';ell(g,x,y+l-r*.75,r*.4,r*.2)}
function body(g,x,w,l,c,r=3){const gr=g.createLinearGradient(0,-w/2,0,w/2);gr.addColorStop(0,shade(c,.3));gr.addColorStop(.5,c);gr.addColorStop(1,shade(c,-.32));g.fillStyle=gr;rr(g,x,-w/2,l,w,r);g.fill()}
function cab(g,x,w,l,c){body(g,x,w,l,c,3.2);
 g.fillStyle='#16304d';rr(g,x+l*.52,-w/2+1.6,l*.27,w-3.2,1.4);g.fill();g.fillStyle='rgba(255,255,255,.5)';rr(g,x+l*.55,-w/2+2.3,l*.1,w*.28,.8);g.fill();
 g.fillStyle=shade(c,.45);rr(g,x+1.6,-w/2+2.2,l*.4,w-4.4,2);g.fill();
 g.fillStyle='#fff3a6';g.fillRect(x+l-1.3,-w/2+1.4,1.3,2.6);g.fillRect(x+l-1.3,w/2-4,1.3,2.6)}
const TK={
 log:{len:36,w:15,v:1,d(g){wheels(g,[-12,-5,11],15);g.fillStyle='#3a4352';rr(g,-18,-6.9,25,13.8,2);g.fill();for(const y of[-4.4,0,4.4])logL(g,-17.6,y,23.4,2.15);g.fillStyle='#20262f';g.fillRect(-11,-7.2,1.5,14.4);g.fillRect(-1.5,-7.2,1.5,14.4);cab(g,7,15,11,'#e5484d')}},
 van:{len:30,w:15,v:1,d(g){wheels(g,[-9,9],15);body(g,-15,15,21,'#ffc12e',2.5);g.fillStyle='#ffe08a';rr(g,-13.4,-5.8,17.5,11.6,1.8);g.fill();g.fillStyle='#e08a00';g.fillRect(-13.4,-.8,17.5,1.6);cab(g,5,15,10,'#f2f5fa')}},
 pickup:{len:25,w:13,v:1.35,d(g){wheels(g,[-7,7.5],13);body(g,-12.5,13,25,'#16b3a2',3.5);g.fillStyle='#0b5d55';rr(g,-11,-4.9,10.5,9.8,1.5);g.fill();g.fillStyle='#e0a964';rr(g,-9.6,-3.4,6,6.8,1);g.fill();g.fillStyle='#b77c3a';g.fillRect(-9.6,-.5,6,1);
  g.fillStyle='#7fe3d6';rr(g,.5,-4.9,6,9.8,2);g.fill();g.fillStyle='#16304d';rr(g,6.8,-5,3,10,1.2);g.fill();g.fillStyle='#fff3a6';g.fillRect(11.3,-5.2,1.2,2.4);g.fillRect(11.3,2.8,1.2,2.4)}},
 hauler:{len:46,w:16,v:.8,d(g){wheels(g,[-18,-11,-3,5,17],16);g.fillStyle='#3a4352';rr(g,-23,-7.4,34.5,14.8,2);g.fill();for(const y of[-4.8,0,4.8])logL(g,-22.6,y,33,2.35);g.fillStyle='#ffd23f';g.fillRect(-15,-7.7,1.6,15.4);g.fillRect(-5,-7.7,1.6,15.4);g.fillRect(5,-7.7,1.6,15.4);cab(g,12,16,11,'#3b6fe0')}}
};
for(const k in TK){const o=TK[k];o.spr=sprite(o.len+8,o.w+8,o.len/2+4,o.w/2+4,o.d,4)}
function hull(g,l,w,c,deck){
 const p=()=>{g.beginPath();g.moveTo(-l/2+5,-w/2);g.lineTo(l/2-w*.6,-w/2);g.quadraticCurveTo(l/2-3,-w/2+1,l/2,0);g.quadraticCurveTo(l/2-3,w/2-1,l/2-w*.6,w/2);g.lineTo(-l/2+5,w/2);g.quadraticCurveTo(-l/2,w/2,-l/2,w/2-5);g.lineTo(-l/2,-w/2+5);g.quadraticCurveTo(-l/2,-w/2,-l/2+5,-w/2);g.closePath()};
 const gr=g.createLinearGradient(0,-w/2,0,w/2);gr.addColorStop(0,shade(c,.3));gr.addColorStop(1,shade(c,-.4));g.fillStyle=gr;p();g.fill();
 g.save();g.scale((l-7)/l,(w-7)/w);g.fillStyle=deck;p();g.fill();g.restore();
 g.fillStyle='rgba(255,255,255,.18)';g.fillRect(-l/2+6,-w/2+3.6,l-w*.6-8,1.4)}
function house(g,x,w,h,roof){g.fillStyle='rgba(10,20,40,.25)';rr(g,x+1.5,-h/2+2,w,h,3);g.fill();g.fillStyle='#f4f6fa';rr(g,x,-h/2,w,h,3);g.fill();g.fillStyle=roof;rr(g,x+1.6,-h/2+1.6,w-3.2,h-3.2,2);g.fill();g.fillStyle='rgba(255,255,255,.3)';rr(g,x+2.4,-h/2+2.4,w-4.8,(h-4.8)*.4,1.5);g.fill();g.fillStyle='#16304d';g.fillRect(x+w-1.6,-h/2+2.5,1.6,h-5)}
const BK={
 logs:{len:124,w:34,v:1,d(g){hull(g,124,34,'#2f4257','#75859a');
  for(const x of[-38,-17,4,25]){for(let i=0;i<4;i++)logV(g,x+i*4.5+2.2,-13.5,27,2.2);for(let i=0;i<3;i++)logV(g,x+i*4.5+4.5,-12.5,25,2.2);g.fillStyle='#ffd23f';g.fillRect(x-.6,-6,18.6,1.3);g.fillRect(x-.6,5,18.6,1.3)}
  house(g,-59,15,20,'#e5484d');g.fillStyle='#232a36';dot(g,-51.5,0,2.6);g.fillStyle='#55606f';dot(g,-51.5,0,1.4);g.fillStyle='#ffd23f';dot(g,52,0,1.6);dot(g,46,-7,1.2);dot(g,46,7,1.2)}},
 cargo:{len:90,w:32,v:1.15,d(g){hull(g,90,32,'#1b7689','#d3dbe4');
  [['#ff7f50',-24,-12],['#3ddc6a',-24,1],['#2e86ff',-5,-12],['#ffc312',-5,1],['#a55eea',14,-12],['#ff4757',14,1]].forEach(([c,x,y])=>{g.fillStyle=shade(c,-.3);rr(g,x,y+1,17,11,1.5);g.fill();g.fillStyle=c;rr(g,x,y,17,10,1.5);g.fill();g.fillStyle='rgba(255,255,255,.28)';g.fillRect(x+1.5,y+1.2,14,1.6);g.fillStyle='rgba(0,0,0,.16)';for(let i=1;i<4;i++)g.fillRect(x+i*4.25,y+3,.7,6.5)});
  house(g,-42,14,19,'#22313f');g.fillStyle='#ff4757';dot(g,-35,0,2.2)}},
 tug:{len:52,w:22,v:1.5,d(g){hull(g,52,22,'#d6453d','#f1e6d2');g.fillStyle='#1c212b';for(const x of[-16,-6,4])for(const s of[-1,1])dot(g,x,s*10.4,2);
  house(g,-13,22,13,'#19b5a5');g.fillStyle='#232a36';dot(g,-17,0,3.2);g.fillStyle='#ffd23f';dot(g,-17,0,2);g.fillStyle='#8a5a2c';dot(g,17,0,2)}}
,
 speed:{len:34,w:14,v:2.1,d(g){hull(g,34,14,'#f5f7fb','#ffd23f');g.fillStyle='#16304d';rr(g,1,-4.2,6,8.4,2);g.fill();g.fillStyle='#ff4757';rr(g,-13,-4.4,11,8.8,2);g.fill();g.fillStyle='rgba(255,255,255,.4)';g.fillRect(-12,-3.4,9,1.6);g.fillStyle='#232a36';g.fillRect(-17,-3,2.4,6)}}
};
for(const k in BK){const o=BK[k];o.spr=sprite(o.len+10,o.w+10,o.len/2+5,o.w/2+5,o.d,3)}
/* one bridge section: an orange float across the flow with a plank deck on top; x runs along the road */
const SEG=sprite(26,58,13,29,g=>{
 const fg=g.createLinearGradient(-8,0,8,0);fg.addColorStop(0,'#ffc65e');fg.addColorStop(.5,'#f59a23');fg.addColorStop(1,'#bf6808');g.fillStyle=fg;rr(g,-7.5,-26,15,52,7.5);g.fill();
 g.fillStyle='rgba(255,255,255,.45)';rr(g,-5.2,-24,2.6,9,1.3);g.fill();rr(g,-5.2,16,2.6,8,1.3);g.fill();
 g.fillStyle='#8a4a06';g.fillRect(-7.5,-20,15,1.5);g.fillRect(-7.5,18.5,15,1.5);
 const dg=g.createLinearGradient(0,-15,0,15);dg.addColorStop(0,'#e0b98a');dg.addColorStop(1,'#b98b5a');g.fillStyle=dg;g.fillRect(-10.5,-15,21,30);
 g.fillStyle='rgba(90,55,25,.3)';for(const x of[-6.3,-2.1,2.1,6.3])g.fillRect(x-.35,-15,.7,30);
 g.fillStyle='rgba(255,255,255,.16)';g.fillRect(-10.5,-5,21,3);g.fillRect(-10.5,3,21,3);
 g.fillStyle='#5f4126';g.fillRect(-10.5,-16.6,21,3);g.fillRect(-10.5,13.6,21,3);
 g.fillStyle='#ffd23f';for(const x of[-9,-2.5,4]){g.fillRect(x,-16.6,3.2,3);g.fillRect(x,13.6,3.2,3)}
 g.fillStyle='rgba(60,35,10,.4)';g.fillRect(9.7,-15,.8,30);g.fillRect(-10.5,-15,.8,30)},4);
const segX=(i,e)=>lerp(-51+i*1.5,-50+20*i,e);
function drawBridge(g,e,a,brk=0){ /* caller sits at the crossing, rotated to the road angle a */
 const k=smooth(clamp(e,0,1)),ox=3*Math.cos(a)+5*Math.sin(a),oy=-3*Math.sin(a)+5*Math.cos(a);
 for(const sd of[-1,1]){g.save();g.scale(sd,1);
  g.fillStyle='rgba(8,40,95,.24)';for(let i=0;i<3;i++){rr(g,segX(i,k)-9+ox*sd,-25+oy,18,50,8);g.fill()}
  for(let i=0;i<3;i++){if(brk&&i){g.save();g.translate(segX(i,k)-brk*5*i,sd*brk*(10+9*i));g.rotate(brk*.55*i*sd);blit(g,SEG,0,0);g.restore()}else blit(g,SEG,segX(i,k),0)}
  g.restore()}}
const TILE=sprite(52,56,26,26,g=>{g.fillStyle='rgba(30,50,90,.25)';rr(g,-21,-17,42,43,10);g.fill();g.fillStyle='#fff';rr(g,-22,-22,44,44,11);g.fill();
 const gr=g.createLinearGradient(0,-20,0,20);gr.addColorStop(0,'#5db6ff');gr.addColorStop(1,'#2a7de1');g.fillStyle=gr;rr(g,-19.5,-19.5,39,39,9);g.fill();
 g.fillStyle='rgba(255,255,255,.25)';rr(g,-17,-17.5,34,8,4);g.fill();
 g.fillStyle='#f59a23';for(const x of[-10,0,10]){rr(g,x-3,-14,6,16,3);g.fill()}g.fillStyle='#ecc99b';rr(g,-15,-10,30,8,1.5);g.fill();g.fillStyle='#5f4126';g.fillRect(-15,-10.6,30,1.6);g.fillRect(-15,-3,30,1.6)});
function star(g,r,n,k,rot){g.beginPath();for(let i=0;i<n*2;i++){const a=rot+i*Math.PI/n,q=i%2?r*k:r;g.lineTo(Math.cos(a)*q,Math.sin(a)*q)}g.closePath();g.fill()}
function pine(g,r){g.fillStyle='rgba(40,70,125,.22)';ell(g,r*.42,r*.5,r*1.02,r*.8);
 [['#17603f',1,0],['#22794f',.74,.35],['#2f9361',.48,.7]].forEach(([c,k,ro])=>{g.fillStyle=c;star(g,r*k,8,.7,ro);g.fillStyle='rgba(255,255,255,.9)';g.save();g.translate(-r*k*.17,-r*k*.2);star(g,r*k*.6,8,.6,ro+.2);g.restore()});
 g.fillStyle='#fff';dot(g,-r*.05,-r*.07,r*.13)}
const PINE=[10,13,16].map(r=>sprite(r*3,r*3,r*1.4,r*1.4,g=>pine(g,r)));
function roof(g,w,h,c){g.fillStyle='rgba(40,70,125,.25)';rr(g,-w/2+5,-h/2+7,w,h,3);g.fill();g.fillStyle=shade(c,-.45);rr(g,-w/2,-h/2,w,h+3,2);g.fill();
 g.fillStyle=shade(c,.12);g.fillRect(-w/2,-h/2,w,h/2);g.fillStyle=shade(c,-.14);g.fillRect(-w/2,0,w,h/2);
 g.fillStyle='rgba(255,255,255,.93)';rr(g,-w/2,-h/2,w,h*.36,2);g.fill();for(let x=-w/2;x<w/2-4;x+=w/5)ell(g,x+w/10,-h/2+h*.36,w/10+.5,3.2);
 g.fillStyle='rgba(255,255,255,.8)';ell(g,-w*.2,h*.3,w*.2,h*.1);ell(g,w*.28,h*.36,w*.14,h*.07);
 g.fillStyle='rgba(0,0,0,.2)';g.fillRect(-w/2,-.6,w,1.2);
 g.fillStyle='#5b3a2c';g.fillRect(w*.2,-h*.28,7,7);g.fillStyle='#2b1d1a';g.fillRect(w*.2+1.5,-h*.28+1.5,4,4)}
function pile(g,n,l){g.fillStyle='rgba(40,70,125,.2)';rr(g,-l/2+3,-n*2.2+4,l,n*4.6,3);g.fill();for(let i=0;i<n;i++)logL(g,-l/2+((i*7)%3)-1,-n*2.2+i*4.5+2.2,l,2.2)}

let BG=null;
function buildBG(){return sprite(LW,LH,0,0,g=>{
 const sg=g.createLinearGradient(0,0,LW,LH);sg.addColorStop(0,'#f8fbff');sg.addColorStop(1,'#e1eaf6');g.fillStyle=sg;g.fillRect(0,0,LW,LH);
 for(let i=0;i<80;i++){g.fillStyle=i%2?'rgba(255,255,255,.6)':'rgba(170,194,228,.17)';ell(g,rand(0,LW),rand(0,LH),rand(18,60),rand(6,18))}
 g.lineJoin='round';g.lineCap='butt';
 const st=(P,w,c,s0,s1)=>{P.trace(g,s0,s1);g.lineWidth=w;g.strokeStyle=c;g.stroke()};
 st(RIV,2*HW+28,'#ffffff');st(RIV,2*HW+17,'#c9daee');st(RIV,2*HW+6,'#5a80b8');
 g.save();g.translate(0,3);st(RIV,2*HW,'#4298ea');st(RIV,2*HW*.72,'#378ade');st(RIV,2*HW*.38,'#2f7dd3');g.restore();
 const o={};for(let i=0;i<90;i++){const sd=i%2?1:-1,lat=sd*(HW-rand(0,6));RIV.at(rand(0,RIV.len),o);const x=o.x-Math.sin(o.a)*lat,y=o.y+Math.cos(o.a)*lat+3;g.fillStyle=i%3?'#eef5fd':'#d4e4f6';g.save();g.translate(x,y);g.rotate(rand(0,TAU));star(g,rand(2.5,6),rnd(3,4),.8,0);g.restore()}
 for(const[s0,s1]of[[0,sA],[sB,RL]]){st(ROAD,45,'#d6dfec',s0,s1);st(ROAD,37,'#b7c1d2',s0,s1);st(ROAD,30,'#8d97ab',s0,s1);st(ROAD,21,'#a2acbe',s0,s1);st(ROAD,12,'#8d97ab',s0,s1)}
 for(let i=0;i<70;i++){ROAD.at(rand(0,RL),o);if(Math.hypot(o.x-CX,o.y-CY)<64)continue;g.fillStyle='rgba(255,255,255,.35)';ell(g,o.x+rand(-12,12),o.y+rand(-12,12),rand(1.5,4),rand(1,2))}
 g.save();g.translate(CX,CY);g.rotate(aB);for(const sd of[-1,1]){g.save();g.scale(sd,1);g.fillStyle='#4d5668';rr(g,-76,-19.5,19,41,3);g.fill();g.fillStyle='#7d879b';rr(g,-76,-19.5,19,38,3);g.fill();g.fillStyle='#98a2b5';rr(g,-74.5,-17.5,16,34,2);g.fill();
  for(let y=-17.5;y<16;y+=7){g.fillStyle='#ffd23f';g.fillRect(-61.5,y,3,3.5);g.fillStyle='#2b2f3a';g.fillRect(-61.5,y+3.5,3,3.5)}g.restore()}g.restore();
 /* sawmill yard and a cabin */
 g.save();g.translate(176,126);g.fillStyle='rgba(214,190,150,.55)';ell(g,4,8,58,34);g.save();g.rotate(-.12);roof(g,50,32,'#3d7ea6');g.restore();g.save();g.translate(-38,26);g.rotate(.3);pile(g,5,26);g.restore();g.save();g.translate(40,24);g.rotate(-.5);pile(g,4,22);g.restore();g.save();g.translate(8,36);pile(g,3,24);g.restore();g.restore();
 g.save();g.translate(196,654);g.rotate(.1);roof(g,36,26,'#b5523b');g.restore();g.save();g.translate(232,668);g.rotate(.9);pile(g,3,18);g.restore();
 const blocks=[[82,372,30],[318,372,30],[176,130,62],[200,656,40]],T=[];
 for(let k=0;k<700&&T.length<54;k++){const x=rand(-6,LW+6),y=rand(56,LH+4),r=[10,13,16][rnd(0,2)];
  if(ROAD.near(x,y).d<24+r||RIV.near(x,y).d<HW+17+r||blocks.some(b=>Math.hypot(x-b[0],y-b[1])<b[2]+r)||T.some(q=>Math.hypot(x-q.x,y-q.y)<(r+q.r)*.7))continue;T.push({x,y,r})}
 for(let i=0;i<9;i++){const x=rand(10,LW-10),y=rand(70,LH-10);if(ROAD.near(x,y).d<26||RIV.near(x,y).d<HW+20)continue;g.fillStyle='rgba(40,70,125,.2)';ell(g,x+2,y+3,7,4.5);g.fillStyle='#8a95a8';ell(g,x,y,6,4.6);g.fillStyle='#b6c0d0';ell(g,x-1,y-1,4,2.8);g.fillStyle='#fff';ell(g,x-1,y-2.2,3.6,1.8)}
 T.sort((a,b)=>a.y-b.y);for(const q of T)blit(g,PINE[q.r===10?0:q.r===13?1:2],q.x,q.y);
},3)}

const FLOES=[];for(let i=0;i<22;i++)FLOES.push({u:rand(0,1),lat:rand(-HW+9,HW-9),r:rand(2.5,6.5),ro:rand(0,TAU),n:rnd(3,4)});
function tpos(tr,o){const fc=tr.f-tr.len/2;ROAD.at(tr.dir>0?fc:RL-fc,o);if(tr.dir<0)o.a+=Math.PI;o.x-=Math.sin(o.a)*LANE;o.y+=Math.cos(o.a)*LANE;return o}
const P={},Q={};

const Game={
 bestLine(){const s=store.get('bridgeStars',0);return s?`Best ${'★'.repeat(s)}${'☆'.repeat(3-s)}`:''},
 begin(arc){this.arc=arc||null;this.level=arc?Math.min(1+Math.round((arc.level-1)*1.5),16):store.get('bridgeLevel',1);this.setup()},
 /* the whole round is planned up front as a list of crossings that never overlap, with a reaction margin that shrinks each level */
 plan(){
  /* difficulty dials, all driven by the level (arcade rounds ride the same curve, shorter and with a spare span more) */
  const arc=!!this.arc,L=Math.min(this.level,24);
  const m=this.m=L<=5?1.95-.21*(L-1):L<=12?1.11-.058*(L-5):Math.max(.4,.704-.036*(L-12));            /* reaction margin between a truck and a boat */
  const nT=arc?Math.min(5+Math.round(L*.4),10):Math.min(7+Math.round(L*.6),19);  /* trucks to get across */
  const vT=Math.min(56+2.4*L,104),vB=Math.min(40+L,62);                             /* road and river speed */
  const pB=Math.min(.28+.012*L,.5),p2=L>=7?Math.min(.14+.02*(L-7),.4):0;         /* boat after trucks, second boat right behind */
  const pBack=L>=3?Math.min(.14+.03*(L-3),.5):0,pGap=L>=4?Math.min(.1+.02*(L-4),.4):0; /* oncoming trucks, long tempting gaps */
  const fast=k=>k>1?1+(k-1)*clamp((L-1)/4,.3,1):k;                               /* quick vehicles start only a little quicker */
  const tk=['log','log','van'];if(L>=3)tk.push('pickup');if(L>=8)tk.push('hauler');if(L>=13)tk.push('pickup');
  const bk=['logs'];if(L>=2)bk.push('cargo');if(L>=6)bk.push('tug');if(L>=10)bk.push('speed');
  const q=[],lastT={};let lastB=null,prev='',run=0,placed=0,need=0,tS=0,tE=-99,bE=-99;
  while(placed<nT){
   const isB=prev==='t'?(run>=4||Math.random()<pB+(run>=2?.15:0)):prev==='b'&&run<2&&Math.random()<p2;
   if(isB){const kind=bk[rnd(0,bk.length-1)],K=BK[kind],v=vB*fast(K.v),len=K.len,tin=(uC-24)/v;
    let a=prev==='t'?tE+RET+m+rand(0,.6):bE+rand(.5,1.5);const o=lastB;
    if(o)while(a-tin<o.ts+(o.len+26)/o.v||a-tin+RIV.len/v<o.ts+(RIV.len+o.len+26)/o.v)a+=.15;
    const it={k:'b',kind,v,len,w:K.w,ts:a-tin,a,b:a-tin+(uC+24+len)/v};q.push(it);lastB=it;bE=Math.max(bE,it.b);run=prev==='b'?run+1:1;prev='b'}
   else{const kind=tk[rnd(0,tk.length-1)],K=TK[kind],v=vT*fast(K.v),len=K.len,dir=Math.random()<pBack?-1:1,en=dir>0?sA:RL-sB,ex=dir>0?sB:RL-sA,tin=(en-4)/v;
    let a=prev==='b'?bE+DEP+m+rand(0,.6):prev?tS+(Math.random()<pGap?rand(3,4.6):rand(.6,2.2)):0;const o=lastT[dir];
    if(o)while(a-tin<o.ts+(o.len+14)/o.v||a-tin+RL/v<o.ts+(RL+o.len+14)/o.v)a+=.15;
    const it={k:'t',kind,dir,v,len,w:K.w,en,ex,ts:a-tin,a,b:a-tin+(ex+len)/v};q.push(it);lastT[dir]=it;
    if(prev!=='t'){need++;run=0}run++;tS=a;tE=Math.max(tE,it.b);prev='t';placed++}
  }
  const sh=3.6-Math.min(...q.map(o=>o.a));for(const o of q){o.ts+=sh;o.a+=sh;o.b+=sh}
  q.sort((a,b)=>a.ts-b.ts);this.q=q;this.nT=nT;this.need=need;this.stock=need+(arc?(L<=4?3:L<=9?2:1):L<=2?3:L<=4?2:L<=9?1:0);
 },
 setup(){
  BG=BG||buildBG();this.plan();
  Object.assign(this,{t:0,qi:0,trucks:[],barges:[],ext:0,target:0,used:0,crossed:0,over:false,ended:false,failT:-1,failK:'',winT:0,brk:0,shake:0,alarm:0,alT:0,tileP:0,depAt:-9,retAt:-9,smoke:0,intro:1.6,kd:false,dry:false});
  this.fx=new FX();this.fxS=new FX();
  hud('Pontoon Panic','Level '+this.level,`0/${this.nT}`);dock(null);
  if(this.level===1&&!this.arc)toast('Tap anywhere to float the bridge out');
 },
 key(k,on){if(k!==' '&&k!=='Enter')return false;if(on&&!this.kd)this.toggle();this.kd=on;return true},
 down(){this.toggle()},move(){},up(){},
 toggle(){
  if(this.over)return;
  if(this.target){
   if(this.trucks.some(tr=>tr.pass&&!tr.done)){sfx.nope();this.fx.text(CX,CY-46,'Truck on the bridge!','#fff',15,.9);return}
   this.target=0;sfx.tap()}
  else{
   if(this.stock<=0){sfx.nope();toast('No spans left!');this.tileP=1;this.dry=true;return}
   this.stock--;this.used++;this.target=1;this.tileP=1;sfx.whoosh()}
 },
 splash(x,y,big){const f=this.fx;f.ring(x,y,big?12:7,'#fff',.75);if(big)f.ring(x,y,22,'#cfe9ff',.75);f.puff(x,y,'rgba(255,255,255,.9)',big?14:5,big?70:30,big?5:3);f.burst(x,y,['#fff','#cfe9ff','#8ccbff'],big?18:5,big?160:70)},
 fail(k){this.over=true;this.failK=k;this.failT=0;this.shake=1;sfx.nope()},
 update(rdt){
  const dt=rdt*(this.failT>=0?.4:1),T=this.t+=dt;
  if(this.intro>0)this.intro-=rdt;if(this.tileP>0)this.tileP-=rdt*3;if(this.shake>0)this.shake-=rdt*2.2;if(this.brk)this.brk=Math.min(1,this.brk+dt*2.2);
  while(this.qi<this.q.length&&this.q[this.qi].ts<=T){const it=this.q[this.qi++],o=Object.assign({f:(T-it.ts)*it.v,pass:0,done:0,fall:-1,cr:0,inz:0},it);
   if(it.k==='t')this.trucks.push(o);else{this.barges.push(o);if(T>.5)sfx.honk()}}
  const pe=this.ext;this.ext=clamp(pe+(this.target?dt/DEP:-dt/RET),0,1);
  if(pe<1&&this.ext===1){this.depAt=T;sfx.park();this.shake=Math.max(this.shake,.18);this.fx.ring(CX,CY,14,'#fff',.8);for(const k of[-40,-14,14,40])for(const s of[-1,1])this.splash(CX+NX*k-NY*s*24,CY+NY*k+NX*s*24,false)}
  if(pe>=.5&&this.ext<.5)this.retAt=T;
  if(pe>0&&this.ext===0)for(const sd of[-1,1])this.splash(CX+NX*sd*40,CY+NY*sd*40,false);
  for(const tr of this.trucks){
   if(tr.fall>=0){tr.fall+=dt;tr.f+=tr.v*dt*Math.max(0,1-tr.fall*2.6);if(tr.fall>=.3&&!tr.spl){tr.spl=1;tpos(tr,P);this.splash(P.x,P.y,true);sfx.gulp(0);this.shake=Math.max(this.shake,.6)}continue}
   tr.f+=tr.v*dt;
   if(!tr.pass&&tr.f>=tr.en+22){
    if(this.ext>=.9&&this.target){tr.pass=1;if(T-this.depAt<.3)this.fx.text(CX,CY-50,'Just in time!','#ffd23f',17,1)}
    else{tr.fall=0;sfx.vroom();if(!this.over)this.fail('splash')}}
   if(tr.pass&&!tr.done&&tr.f-tr.len>=tr.ex){tr.done=1;this.crossed++;sfx.pop(this.crossed);tpos(tr,P);this.fx.text(P.x,P.y-16,'+1','#fff',18,.8);setPill(`${this.crossed}/${this.nT}`);
    if(this.crossed>=this.nT&&!this.over){this.over=true;this.winT=.9}}
  }
  this.trucks=this.trucks.filter(tr=>tr.f-tr.len<RL+20&&tr.fall<1.5);
  for(const b of this.barges){
   if(b.cr){b.cr+=dt;continue}
   b.f+=b.v*dt;const inz=b.f>uC-20&&b.f-b.len<uC+20;
   if(inz&&this.ext>.5){b.cr=.001;this.brk=.001;this.target=0;RIV.at(b.f,P);this.splash(P.x,P.y,true);this.fx.burst(CX,CY,['#e0b98a','#f59a23','#a86c39','#fff'],26,210);sfx.honk();if(!this.over)this.fail('crunch')}
   else if(inz&&!b.inz){b.inz=1;if(T-this.retAt<.35)this.fx.text(CX,CY-50,'Close call!','#ffd23f',17,1)}
  }
  this.barges=this.barges.filter(b=>b.f-b.len<RIV.len+10);
  let al=0;
  if(!this.over){const lv=this.level,lead=lv<=2?1.4:lv<=5?.9:lv<=10?.6:.4;
   if(!this.target){for(const tr of this.trucks)if(!tr.pass&&(tr.en+22-tr.f)/tr.v<lead)al=1}
   else for(const b of this.barges)if(b.f-b.len<uC+20&&(uC-20-b.f)/b.v<lead)al=2}
  this.alarm=al;if(al){this.alT-=rdt;if(this.alT<=0){this.alT=.2;sfx.tick()}}
  this.smoke-=dt;if(this.smoke<=0){this.smoke=.35;this.fx.add({k:'puff',x:190,y:118,vx:rand(5,10),vy:rand(-16,-10),size:rand(2.5,4),life:1.5,c:'rgba(120,132,156,.4)'})}
  this.fx.update(dt);this.fxS.update(rdt);
  if(this.failT>=0){this.failT+=rdt;if(this.failT>1.7&&!this.ended){this.ended=true;this.lose()}}
  if(this.winT>0){this.winT-=rdt;if(this.winT<=0&&!this.ended){this.ended=true;this.win()}}
 },
 lose(){
  if(this.arc){AP.arcade.end(false);return}sfx.lose();
  const dry=this.failK==='splash'&&this.stock<=0;
  modal({title:this.failK==='crunch'?'Crunch!':'Splash!',text:this.failK==='crunch'?'A boat hit the bridge. Pull the spans back before anything on the river arrives.':dry?'Out of spans. Leave the bridge out while trucks keep coming, and only pull it back for boats.':'A truck drove off the open bridge. Float the spans out before trucks reach the bank.',
   btns:[{t:'Try again',p:1,f:()=>this.setup()},{t:'Menu',f:()=>location.hash=''}]})},
 win(){
  sfx.win();this.fxS.confetti();const spare=this.stock;
  if(this.arc){AP.arcade.end(true,Math.min(200,80+this.level*10+spare*20));return}
  const stars=this.used<=this.need?3:this.used===this.need+1?2:1;
  store.set('bridgeStars',Math.max(stars,store.get('bridgeStars',0)));this.level++;store.set('bridgeLevel',this.level);
  modal({title:'All across!',stars,text:stars===3?`${this.nT} trucks over with the fewest launches possible.`:`${this.nT} trucks over in ${this.used} launches. It can be done in ${this.need}.`,btns:[{t:'Next level',p:1,f:()=>this.setup()},{t:'Menu',f:()=>location.hash=''}]})},
 draw(g){
  const T=this.t,sh=Math.max(0,this.shake);
  g.save();if(sh>0)g.translate(rand(-1,1)*sh*6,rand(-1,1)*sh*6);
  blit(g,BG,0,0);
  /* drifting ice and current streaks */
  for(const f of FLOES){const u=(f.u*RIV.len+T*26)%RIV.len;RIV.at(u,P);const x=P.x-Math.sin(P.a)*f.lat,y=P.y+Math.cos(P.a)*f.lat+3;
   g.save();g.translate(x,y);g.rotate(f.ro+T*.15);g.fillStyle='rgba(20,70,140,.22)';g.save();g.translate(1,1.6);star(g,f.r,f.n,.82,0);g.restore();g.fillStyle='rgba(255,255,255,.88)';star(g,f.r,f.n,.82,0);g.restore()}
  g.strokeStyle='rgba(255,255,255,.22)';g.lineWidth=1.4;g.lineCap='round';g.beginPath();
  for(let i=0;i<16;i++){const u=((i*.0731+T*.058*(1+i%3*.2))%1)*RIV.len,lat=((i*37)%96)-48;RIV.at(u,P);RIV.at(u+12,Q);g.moveTo(P.x-Math.sin(P.a)*lat,P.y+Math.cos(P.a)*lat+3);g.lineTo(Q.x-Math.sin(Q.a)*lat,Q.y+Math.cos(Q.a)*lat+3)}
  g.stroke();
  /* boats: wake, shadow, hull */
  for(const b of this.barges){RIV.at(b.f-b.len/2,P);const l=b.len/2,w=b.w/2,wb=Math.sin(T*6+b.len)*1.5,a=P.a+(b.cr?Math.sin(b.cr*30)*.03*Math.max(0,1-b.cr):0);
   g.save();g.translate(P.x,P.y);g.rotate(a);
   if(!b.cr){g.strokeStyle='rgba(255,255,255,.5)';g.lineWidth=2;g.beginPath();g.moveTo(l-5,-w+1);g.quadraticCurveTo(l-30,-w-5,-l-24,-w-12-wb);g.moveTo(l-5,w-1);g.quadraticCurveTo(l-30,w+5,-l-24,w+12+wb);g.stroke();
    g.fillStyle='rgba(255,255,255,.3)';ell(g,-l-9,0,11+wb,w*.62);g.fillStyle='rgba(255,255,255,.4)';ell(g,l+1,0,4,w*.7)}
   g.fillStyle='rgba(8,40,95,.26)';rr(g,-l+3*Math.cos(a)+5*Math.sin(a),-w-3*Math.sin(a)+5*Math.cos(a),b.len,b.w,9);g.fill();
   blit(g,BK[b.kind].spr,0,0);g.restore()}
  g.save();g.translate(CX,CY);g.rotate(aB);drawBridge(g,this.ext,aB,this.brk);g.restore();
  /* trucks */
  const ts=this.trucks.slice().sort((a,b)=>a.f*a.dir-b.f*b.dir);
  for(const tr of ts){if(tr.fall>=.3)continue;tpos(tr,P);g.save();g.translate(P.x+2,P.y+4);g.rotate(P.a);g.fillStyle='rgba(20,35,70,.26)';rr(g,-tr.len/2,-tr.w/2,tr.len,tr.w,3.5);g.fill();g.restore()}
  for(const tr of ts){tpos(tr,P);const u=tr.fall;g.save();g.translate(P.x,P.y);
   if(u>=.3){const k=clamp((u-.3)/.9,0,1);g.globalAlpha=1-k;g.translate(0,3+k*4);g.rotate(P.a+.5*tr.dir+k*.4);g.scale(.8-k*.2,.8-k*.2);g.fillStyle='rgba(255,255,255,.5)';ell(g,0,0,tr.len*.6*(1+k),tr.w*(1+k))}
   else if(u>=0){g.rotate(P.a+u*1.6*tr.dir);const s=1-u*.65;g.scale(s,s)}
   else g.rotate(P.a);
   blit(g,TK[tr.kind].spr,0,0);g.restore();g.globalAlpha=1}
  /* signal lamps on both banks */
  const ok=this.target&&this.ext>=.9,blink=this.alarm&&Math.sin(T*24)>0;
  for(const sd of[-1,1]){const x=CX+NX*sd*70-NY*sd*24,y=CY+NY*sd*70+NX*sd*24,c=ok?'#3ddc6a':blink?'#fff':'#ff4757';
   g.fillStyle='rgba(20,35,70,.25)';ell(g,x+2,y+3,5,3.5);g.fillStyle='#2b2f3a';dot(g,x,y,4.6);g.globalAlpha=.3;g.fillStyle=c;dot(g,x,y,9+Math.sin(T*5)*1.2);g.globalAlpha=1;dot(g,x,y,3.1);g.fillStyle='rgba(255,255,255,.7)';dot(g,x-1,y-1,1)}
  /* span stock tiles */
  for(const[x,y]of TILES){const s=1+Math.max(0,this.tileP)*.18;g.save();g.translate(x,y);g.scale(s,s);if(!this.stock)g.globalAlpha=.6;blit(g,TILE,0,0);g.globalAlpha=1;label(g,'×'+this.stock,0,11,15,this.stock?'#fff':'#ffb3b3','#143a85',3.5);g.restore()}
  this.fx.draw(g);
  if(this.alarm){const p=.5+.5*Math.sin(T*18);g.strokeStyle=`rgba(255,59,78,${.35+.5*p})`;g.lineWidth=4;g.beginPath();g.arc(CX,CY,44+p*6,0,TAU);g.stroke();if(this.level<=2)label(g,'TAP!',CX,CY-64-p*4,24,'#fff','#c81e3a',6)}
  g.restore();
  /* falling snow */
  g.fillStyle='rgba(255,255,255,.8)';for(let i=0;i<26;i++){const x=(i*97.3+T*(8+i%5*3)+Math.sin(T+i)*6)%LW,y=(i*53.7+T*(24+i%7*6))%LH;dot(g,x,y,.9+i%3*.45)}
  /* who is about to arrive */
  for(let i=this.qi;i<this.q.length;i++){const it=this.q[i];if(it.ts-T>2.2)break;const p=.5+.5*Math.sin(T*10),x=it.k==='b'?368:it.dir>0?66:296,y=it.k==='b'?104:it.dir>0?78:734;
   g.fillStyle='rgba(30,40,80,.25)';dot(g,x+1,y+3,17);g.fillStyle='#fff';dot(g,x,y,17);g.strokeStyle=it.k==='b'?`rgba(46,134,255,${.4+.6*p})`:`rgba(255,127,80,${.4+.6*p})`;g.lineWidth=3;g.beginPath();g.arc(x,y,15,0,TAU);g.stroke();
   g.save();g.translate(x,y);g.rotate(it.k==='b'?aR:it.dir>0?1.45:-1.6);const sp=(it.k==='b'?BK:TK)[it.kind].spr;blit(g,sp,0,0,Math.min(.62,24/it.len));g.restore()}
  if(this.failT>=0){g.fillStyle=`rgba(255,40,60,${.22*Math.max(0,1-this.failT)})`;g.fillRect(0,0,LW,LH)}
  this.fxS.draw(g);
  if(this.intro>0){g.globalAlpha=clamp(this.intro*2,0,1);const s=1+Math.max(0,this.intro-1.3)*2;g.save();g.translate(LW/2,230);g.scale(s,s);label(g,'Level '+this.level,0,0,44,'#fff','#143a85',9);label(g,`Get ${this.nT} trucks across`,0,38,18,'#fff','#143a85',5);g.restore();g.globalAlpha=1}
 },
 art(g,t){
  g.save();g.beginPath();g.rect(0,0,320,180);g.clip();
  const sg=g.createLinearGradient(0,0,320,180);sg.addColorStop(0,'#f8fbff');sg.addColorStop(1,'#dfe9f6');g.fillStyle=sg;g.fillRect(0,0,320,180);
  const ph=t%9,e=ph<4?1:ph<4.4?1-(ph-4)/.4:ph<8.5?0:(ph-8.5)/.5;
  g.translate(160,92);g.scale(.8,.8);g.rotate(aB);
  [['#fff',14],['#c9daee',8.5],['#5a80b8',3]].forEach(([c,k])=>{g.fillStyle=c;g.fillRect(-HW-k,-320,2*HW+2*k,640)});
  [['#4298ea',1],['#378ade',.72],['#2f7dd3',.38]].forEach(([c,k])=>{g.fillStyle=c;g.fillRect(-HW*k+2,-320,2*HW*k,640)});
  for(const sd of[-1,1]){g.save();g.scale(sd,1);[['#d6dfec',45],['#8d97ab',30],['#a2acbe',21],['#8d97ab',12]].forEach(([c,w])=>{g.fillStyle=c;g.fillRect(-420,-w/2,360,w)});g.fillStyle='#7d879b';rr(g,-76,-19.5,19,39,3);g.fill();g.fillStyle='#98a2b5';rr(g,-74.5,-17.5,16,34,2);g.fill();g.restore()}
  for(let i=0;i<9;i++){const y=((i*83+t*30)%520)-260;g.fillStyle='rgba(255,255,255,.85)';g.save();g.translate(((i*37)%90)-45,y);g.rotate(i);star(g,3+i%3*1.5,4,.8,0);g.restore()}
  drawBridge(g,e,aB);
  if(ph>4.1&&ph<8.9){g.save();g.translate(0,-330+(ph-4.1)*140);g.rotate(Math.PI/2);g.fillStyle='rgba(8,40,95,.25)';rr(g,-58,-13,124,34,9);g.fill();blit(g,BK.logs.spr,0,0);g.restore()}
  if(ph<4.4){g.save();g.translate(-300+ph*150,LANE);blit(g,TK.log.spr,0,0);g.restore();g.save();g.translate(330-ph*150,-LANE);g.rotate(Math.PI);blit(g,TK.van.spr,0,0);g.restore()}
  [[-112,-62,1],[-146,-96,2],[-96,-116,0],[-176,-52,1],[112,62,2],[152,98,0],[100,118,1],[184,56,1],[-150,104,2],[-100,122,0],[122,-62,1],[162,-104,2],[104,-118,0],[-196,-120,1],[200,122,2]].forEach(([x,y,k])=>{g.save();g.translate(x,y);g.rotate(-aB);blit(g,PINE[k],0,0);g.restore()});
  g.save();g.translate(-112,66);g.rotate(-aB);blit(g,TILE,0,0,1.1);label(g,'×3',0,12,16,'#fff','#143a85',3.5);g.restore();
  g.restore();
 }
};
AP.register('bridge',Game,{title:'Pontoon Panic',blurb:'One floating bridge, trucks on the road, barges on the river. Tap to float the spans out, tap again to pull them back. Every launch uses up a span, so do not fidget.'});
})();
