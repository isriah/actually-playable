'use strict';
/* BIN THERE: a cluttered isometric bedroom. Tap what the three bins ask for; anything else waits in a 7-slot tray. */
(()=>{
const{LW,LH,TAU,COL,rnd,rand,clamp,lerp,smooth,shuffle,store,shade,rr,dot,ell,label,sfx,FX,toast,modal,hud,setPill,dock,dockSet}=AP;
const OUT='#3d2b4a';
const lin=(g,x0,y0,x1,y1,a,b)=>{const q=g.createLinearGradient(x0,y0,x1,y1);q.addColorStop(0,a);q.addColorStop(1,b);return q};
function star(g,x,y,r){g.beginPath();for(let i=0;i<10;i++){const a=-Math.PI/2+i*Math.PI/5,q=i%2?r*.45:r;g.lineTo(x+Math.cos(a)*q,y+Math.sin(a)*q)}g.closePath();g.fill()}
const back=u=>{const c=1.70158,v=u-1;return 1+(c+1)*v*v*v+c*v*v};

/* ---------- the clutter: each kind is drawn around (0,0) in a 52x52 box ---------- */
const IT={
 sock:{name:'Socks',cols:['#ff4757','#2e86ff','#2ed573'],d(g,c){
  const p=new Path2D('M-7-17H6V1C6 6 9 7 13 8C19 9 19 17 12 18H1C-6 18-7 13-7 8Z');
  g.fillStyle=lin(g,-8,0,14,0,'#fffaf2','#e6dccb');g.fill(p);g.save();g.clip(p);g.fillStyle=c;g.fillRect(-8,-18,16,5);g.fillRect(-8,-9.5,16,3);g.fillRect(-8,-4,16,3);
  dot(g,15,15.5,7.5);dot(g,-7,15,6);g.fillStyle='rgba(60,30,20,.1)';g.fillRect(2,-18,6,22);g.fillRect(-8,14,30,6);g.restore()}},
 mug:{name:'Mugs',up:1,cols:['#ff7f50','#1ec8d6','#a55eea'],d(g,c){
  g.strokeStyle=shade(c,-.12);g.lineWidth=4.5;g.beginPath();g.arc(11,1,7,-1.25,1.25);g.stroke();
  g.fillStyle=lin(g,-12,0,12,0,shade(c,.25),shade(c,-.25));g.beginPath();g.moveTo(-12,-10);g.lineTo(12,-10);g.lineTo(11,10);g.quadraticCurveTo(0,17,-11,10);g.closePath();g.fill();
  g.fillStyle=shade(c,.5);ell(g,0,-10,12,4.5);g.fillStyle='#5a3418';ell(g,0,-9.5,9.6,3.1);g.fillStyle='#8f6238';ell(g,-2.5,-10,4.6,1.2);
  g.fillStyle='rgba(255,255,255,.4)';rr(g,-9,-4,3,11,1.5);g.fill();g.fillStyle='rgba(255,255,255,.92)';dot(g,1.5,3.5,3.8);g.fillStyle=c;dot(g,1.5,3.5,1.6)}},
 book:{name:'Books',cols:['#2e86ff','#ff4757','#2ed573'],d(g,c){
  g.fillStyle='#f6f0e2';rr(g,-11,-14,26,33,2);g.fill();g.strokeStyle='#cbbfa8';g.lineWidth=.7;g.beginPath();for(const k of[0,1.6,3.2]){g.moveTo(13.4-k*.0,-10+k);g.lineTo(13.4,17-k);g.moveTo(-8+k,17.6-k*.0);g.lineTo(13,17.6)}g.stroke();
  g.fillStyle=lin(g,-15,-18,12,15,shade(c,.2),shade(c,-.15));rr(g,-15,-18,26,33,2.5);g.fill();g.fillStyle=shade(c,-.3);rr(g,-15,-18,4.5,33,2);g.fill();
  g.fillStyle='#fff6e0';rr(g,-7,-12,15,9,1.5);g.fill();g.fillStyle=shade(c,-.3);g.fillRect(-4.5,-9.5,10,1.3);g.fillRect(-4.5,-6.8,6.5,1.3);
  g.fillStyle='rgba(255,255,255,.3)';g.fillRect(-9,3,17,1.6);g.fillRect(-9,7,17,1.6);g.fillStyle='#ffc312';g.fillRect(4,13,3.6,7)}},
 shoe:{name:'Sneakers',up:1,cols:['#ff4757','#2e86ff','#ffc312'],d(g,c){
  g.fillStyle=lin(g,0,-12,0,8,shade(c,.22),shade(c,-.18));g.fill(new Path2D('M-18 6V-7C-18-12-13-13-10-11C-7-9-4-10-2-11C2-3 8-1 13 0C18 1 19 4 19 7Z'));
  g.fillStyle='#fff';g.fill(new Path2D('M9-1C15 0 19 2 19 7H8C7 4 8 1 9-1Z'));
  g.fillStyle='rgba(255,255,255,.85)';g.fill(new Path2D('M-12 4L-4-3L-1.5-1.5L-8 5.5Z'));
  g.fillStyle='#fdfdfd';rr(g,-19,5,39,7,3.5);g.fill();g.fillStyle='#d5cfdc';rr(g,-19,9.6,39,2.4,1.2);g.fill();
  g.strokeStyle='#fff';g.lineWidth=1.7;g.lineCap='round';for(const[x,y]of[[-1,-8],[2.6,-5],[6.2,-2.6]]){g.beginPath();g.moveTo(x-2.6,y+2);g.lineTo(x+2,y-1.6);g.stroke()}
  g.fillStyle=shade(c,-.32);rr(g,-18,-10,4,9,2);g.fill()}},
 pad:{name:'Gamepads',cols:['#8f7cf0','#eceaf2','#ff6fb5'],d(g,c){
  g.fillStyle=lin(g,0,-10,0,14,shade(c,.2),shade(c,-.25));dot(g,-13,5,8.5);dot(g,13,5,8.5);rr(g,-19,-10,38,17,8);g.fill();
  g.fillStyle='rgba(255,255,255,.35)';rr(g,-13,-8.6,26,2.4,1.2);g.fill();
  g.fillStyle='#2f2a3d';g.fillRect(-15,-3.8,7.4,2.6);g.fillRect(-12.6,-6.2,2.6,7.4);rr(g,-2.2,-5,4.4,1.6,.8);g.fill();
  for(const[k,x,y]of[['#ff4757',13,-6.4],['#2ed573',13,-.4],['#2e86ff',10,-3.4],['#ffc312',16,-3.4]]){g.fillStyle=k;dot(g,x,y,1.8)}
  g.fillStyle='#2f2a3d';dot(g,-5,4.5,3.5);dot(g,5,4.5,3.5);g.fillStyle='#625c78';dot(g,-5,3.9,2);dot(g,5,3.9,2)}},
 phones:{name:'Headphones',up:1,cols:['#ff4757','#1ec8d6','#ffc312'],d(g,c){
  g.lineCap='round';g.strokeStyle='#39344a';g.lineWidth=5.5;g.beginPath();g.arc(0,3,14.5,Math.PI*1.03,Math.PI*1.97);g.stroke();
  g.strokeStyle=c;g.lineWidth=2.4;g.beginPath();g.arc(0,3,14.5,Math.PI*1.2,Math.PI*1.8);g.stroke();
  for(const s of[-1,1]){g.fillStyle=lin(g,s*19,0,s*10,0,shade(c,-.25),shade(c,.2));rr(g,s*14.5-5.5,0,11,18,5);g.fill();g.fillStyle='#39344a';rr(g,s<0?-11:7,2.5,4,13,2);g.fill();g.fillStyle='rgba(255,255,255,.45)';rr(g,s*16.5-1,3,2,7,1);g.fill()}}},
 pizza:{name:'Pizza slices',cols:[0],d(g){
  g.fillStyle=lin(g,0,-14,0,20,'#ffd95a','#ffb02e');g.fill(new Path2D('M0 20L-15-9C-6-15 6-15 15-9Z'));
  g.lineCap='round';g.strokeStyle='#d18a35';g.lineWidth=5.5;g.beginPath();g.moveTo(-15,-10);g.quadraticCurveTo(0,-19,15,-10);g.stroke();
  g.strokeStyle='#f3bd72';g.lineWidth=1.6;g.beginPath();g.moveTo(-12,-12.6);g.quadraticCurveTo(-2,-18.6,8,-15);g.stroke();
  for(const[x,y,r]of[[-5,-3.5,3.7],[5,-1.5,3.3],[0,8,3]]){g.fillStyle='#d63b2c';dot(g,x,y,r);g.fillStyle='#f0705a';dot(g,x-1,y-1,r*.35)}
  g.fillStyle='#4f9a3d';for(const[x,y,a]of[[1,-7,.4],[-2,3,1.2],[7,-7,2],[-8,-7,.9],[2.5,13,.2]]){g.save();g.translate(x,y);g.rotate(a);g.fillRect(-1.5,-.6,3,1.2);g.restore()}}},
 can:{name:'Soda cans',up:1,cols:['#ff4757','#2ed573','#2e86ff'],d(g,c){
  const b=g.createLinearGradient(-9,0,9,0);b.addColorStop(0,shade(c,-.2));b.addColorStop(.3,shade(c,.32));b.addColorStop(1,shade(c,-.38));g.fillStyle=b;rr(g,-9,-13,18,29,4);g.fill();
  g.fillStyle='rgba(255,255,255,.93)';g.beginPath();g.moveTo(-9,-3);g.quadraticCurveTo(-3,-7,2,-2);g.quadraticCurveTo(6,2,9,-1);g.lineTo(9,5);g.quadraticCurveTo(5,8,1,4);g.quadraticCurveTo(-4,-1,-9,3);g.closePath();g.fill();
  g.fillStyle='#c5cbd4';rr(g,-9,13,18,3,1.5);g.fill();g.fillStyle='#e6eaf0';ell(g,0,-13,9,3.5);g.fillStyle='#b0b8c3';ell(g,0,-13,6.6,2.3);g.fillStyle='#6d7682';ell(g,1.6,-12.6,2.3,1)}},
 tee:{name:'T-shirts',cols:['#ff6fb5','#1ec8d6','#ffc312'],d(g,c){
  g.fillStyle=lin(g,0,-17,0,17,shade(c,.2),shade(c,-.14));g.fill(new Path2D('M-8-17L-20-10L-15-1L-11-4V17H11V-4L15-1L20-10L8-17C5-13-5-13-8-17Z'));
  g.strokeStyle=shade(c,-.32);g.lineWidth=1.7;g.lineCap='round';g.beginPath();g.moveTo(-8,-17);g.bezierCurveTo(-5,-12,5,-12,8,-17);g.moveTo(-17.5,-5.5);g.lineTo(-13.5,-8);g.moveTo(17.5,-5.5);g.lineTo(13.5,-8);g.moveTo(-9,14.5);g.lineTo(9,14.5);g.stroke();
  g.fillStyle='rgba(255,255,255,.92)';star(g,0,3,6.5)}},
 duck:{name:'Rubber ducks',up:1,cols:['#ffd23f'],d(g,c){
  g.fillStyle=shade(c,-.1);g.fill(new Path2D('M-13 3L-20-5L-9-2Z'));
  let q=g.createRadialGradient(-6,1,2,-2,6,17);q.addColorStop(0,shade(c,.45));q.addColorStop(1,shade(c,-.12));g.fillStyle=q;ell(g,-2,7,15,10.5);
  g.fillStyle='#ff8a2a';ell(g,17,-6,5.2,2.9);g.fillStyle='#e56d10';ell(g,17,-5,4.6,1.2);
  q=g.createRadialGradient(5,-11,1,8,-8,10);q.addColorStop(0,shade(c,.5));q.addColorStop(1,c);g.fillStyle=q;dot(g,8,-8,9);
  g.fillStyle=shade(c,-.16);ell(g,-4,7,7.5,4.6);g.fillStyle='#2a1a10';dot(g,11,-10,1.8);g.fillStyle='#fff';dot(g,10.4,-10.6,.7)}},
 plant:{name:'Cacti',up:1,cols:['#d9734a','#5b8def','#f2c14e'],d(g,c){
  g.lineCap='round';g.strokeStyle='#3f9c58';g.lineWidth=5.5;g.beginPath();g.moveTo(-4,-3);g.lineTo(-11.5,-3);g.lineTo(-11.5,-10);g.moveTo(4,1);g.lineTo(11.5,1);g.lineTo(11.5,-7);g.stroke();
  g.fillStyle=lin(g,-7,0,7,0,'#62c476','#2f8a4a');rr(g,-6.5,-20,13,25,6.5);g.fill();
  g.strokeStyle='rgba(255,255,255,.35)';g.lineWidth=.9;g.beginPath();g.moveTo(-2.5,-16);g.lineTo(-2.5,2);g.moveTo(2,-16);g.lineTo(2,2);g.stroke();
  g.fillStyle='#ff7fb0';for(let i=0;i<5;i++)dot(g,Math.cos(i*1.257)*2.6,-20+Math.sin(i*1.257)*2.6,2.1);g.fillStyle='#ffe14d';dot(g,0,-20,1.5);
  g.fillStyle=lin(g,-10,0,10,0,shade(c,.15),shade(c,-.25));g.beginPath();g.moveTo(-10,4);g.lineTo(10,4);g.lineTo(8,18);g.lineTo(-8,18);g.closePath();g.fill();g.fillStyle=shade(c,.3);rr(g,-11.5,2,23,5,2);g.fill()}},
 cap:{name:'Caps',up:1,cols:['#2e86ff','#ff4757','#2ed573'],d(g,c){
  g.fillStyle=shade(c,-.3);g.beginPath();g.ellipse(13,6,11,3.8,.1,0,TAU);g.fill();
  g.fillStyle=lin(g,-10,-12,8,6,shade(c,.3),shade(c,-.12));g.beginPath();g.moveTo(-15,7);g.bezierCurveTo(-17,-17,13,-17,13,7);g.closePath();g.fill();
  g.strokeStyle=shade(c,-.32);g.lineWidth=1;g.beginPath();g.moveTo(-1,-11);g.quadraticCurveTo(-7,-3,-6,7);g.moveTo(-1,-11);g.quadraticCurveTo(6,-4,6,7);g.stroke();
  g.fillStyle=shade(c,-.32);dot(g,-1,-11.4,2.1);g.fillStyle='#fff';dot(g,0,-.5,3.8);g.fillStyle=c;star(g,0,-.5,2.6)}},
 paper:{name:'Paper balls',cols:[0],d(g){
  const P=[[-12,-3],[-8,-11],[0,-13],[8,-10],[13,-2],[11,7],[4,12],[-5,12],[-12,6]];
  const q=g.createRadialGradient(-4,-5,1,0,0,15);q.addColorStop(0,'#ffffff');q.addColorStop(1,'#cfd4e0');g.fillStyle=q;g.beginPath();P.forEach(([x,y])=>g.lineTo(x,y));g.closePath();g.fill();
  g.fillStyle='rgba(120,130,160,.22)';g.beginPath();g.moveTo(13,-2);g.lineTo(11,7);g.lineTo(4,12);g.lineTo(3,2);g.closePath();g.fill();g.beginPath();g.moveTo(-12,6);g.lineTo(-5,12);g.lineTo(-3,4);g.closePath();g.fill();
  g.strokeStyle='#a7aec0';g.lineWidth=.9;g.lineJoin='round';g.beginPath();g.moveTo(-8,-11);g.lineTo(-3,-4);g.lineTo(3,2);g.lineTo(4,12);g.moveTo(-3,-4);g.lineTo(-12,-3);g.moveTo(-3,-4);g.lineTo(4,-7);g.lineTo(8,-10);g.moveTo(4,-7);g.lineTo(13,-2);g.moveTo(3,2);g.lineTo(11,7);g.moveTo(-3,4);g.lineTo(-3,-4);g.moveTo(-3,4);g.lineTo(-12,6);g.stroke()}},
 banana:{name:'Bananas',cols:[0],d(g){
  g.fillStyle=lin(g,0,-8,0,12,'#ffe95e','#f0b400');g.fill(new Path2D('M-17-8C-12 12 12 14 18-5C19-7 17-9 16-6C9 5-8 4-13-9C-14-11-17-10-17-8Z'));
  g.strokeStyle='rgba(255,255,255,.55)';g.lineWidth=1.3;g.lineCap='round';g.beginPath();g.moveTo(-9,3);g.quadraticCurveTo(1,8,10,3);g.stroke();
  g.strokeStyle='rgba(150,95,0,.4)';g.lineWidth=.9;g.beginPath();g.moveTo(-12,-1);g.quadraticCurveTo(0,11,14,0);g.stroke();
  g.fillStyle='#6b4a1e';dot(g,-15.6,-9,2.2);dot(g,17.3,-6.6,1.7)}},
 clock:{name:'Alarm clocks',up:1,cols:['#ff4757','#1ec8d6','#ffc312'],d(g,c){
  g.lineCap='round';g.strokeStyle='#4a4458';g.lineWidth=3;g.beginPath();g.moveTo(-8,13);g.lineTo(-11,18);g.moveTo(8,13);g.lineTo(11,18);g.stroke();g.fillStyle='#4a4458';g.fillRect(-1.3,-19,2.6,6);
  g.fillStyle=shade(c,-.18);dot(g,-9.5,-11.5,5.8);dot(g,9.5,-11.5,5.8);g.fillStyle=shade(c,.3);dot(g,-11,-13,2);dot(g,8,-13,2);
  g.fillStyle=lin(g,-14,-10,14,16,shade(c,.2),shade(c,-.2));dot(g,0,3,14.5);g.fillStyle='#fffaf0';dot(g,0,3,10.8);
  g.fillStyle='#4a4458';for(let i=0;i<12;i++)dot(g,Math.sin(i*TAU/12)*8.6,3-Math.cos(i*TAU/12)*8.6,i%3?.6:1.1);
  g.strokeStyle='#4a4458';g.lineWidth=1.9;g.beginPath();g.moveTo(0,3);g.lineTo(0,-4);g.moveTo(0,3);g.lineTo(5,5.5);g.stroke();g.fillStyle='#ff4757';dot(g,0,3,1.6)}},
 disc:{name:'Records',cols:['#ff4757','#ffc312','#1ec8d6'],d(g,c){
  g.fillStyle='#24202e';dot(g,0,0,17);g.strokeStyle='rgba(255,255,255,.14)';g.lineWidth=.7;for(const r of[14.5,12,9.5]){g.beginPath();g.arc(0,0,r,0,TAU);g.stroke()}
  g.fillStyle='rgba(255,255,255,.2)';for(const a of[-2.3,.84]){g.beginPath();g.moveTo(0,0);g.arc(0,0,17,a,a+.45);g.closePath();g.fill()}
  g.fillStyle=c;dot(g,0,0,6.8);g.fillStyle=shade(c,.45);g.beginPath();g.moveTo(0,0);g.arc(0,0,6.8,-2.6,-1.2);g.closePath();g.fill();g.fillStyle='#fffaf0';dot(g,0,0,1.6)}}
};
const KEYS=Object.keys(IT),SP=52;
function mk(fn,c){const S=3,a=document.createElement('canvas');a.width=a.height=SP*S;let g=a.getContext('2d');g.scale(S,S);g.translate(SP/2,SP/2);g.lineJoin='round';fn(g,c);
 const b=document.createElement('canvas');b.width=b.height=SP*S;g=b.getContext('2d');
 for(let i=0;i<16;i++){const an=i/16*TAU;g.drawImage(a,Math.cos(an)*1.35*S,Math.sin(an)*1.35*S)}
 g.globalCompositeOperation='source-in';g.fillStyle=OUT;g.fillRect(0,0,SP*S,SP*S);g.globalCompositeOperation='source-over';g.drawImage(a,0,0);
 const m=document.createElement('canvas');m.width=m.height=SP;const mg=m.getContext('2d',{willReadFrequently:true});mg.drawImage(b,0,0,SP,SP);
 const d=mg.getImageData(0,0,SP,SP).data,mask=new Uint8Array(SP*SP);for(let i=0;i<SP*SP;i++)mask[i]=d[i*4+3]>40?1:0;
 const dk=document.createElement('canvas');dk.width=dk.height=SP*S;g=dk.getContext('2d');g.drawImage(b,0,0);g.globalCompositeOperation='source-atop';g.fillStyle='rgba(40,28,70,.46)';g.fillRect(0,0,SP*S,SP*S);
 const pts=[];for(let y=1;y<SP;y+=2)for(let x=1;x<SP;x+=2)if(mask[y*SP+x])pts.push(x-SP/2+.5,y-SP/2+.5);
 return{c:b,dk,mask,pts}}
for(const k of KEYS)IT[k].spr=IT[k].cols.map(c=>mk(IT[k].d,c));
function drawSpr(g,s,x,y,sc,rot,flip,dark){g.save();g.translate(x,y);if(rot)g.rotate(rot);g.scale(flip?-sc:sc,sc);g.drawImage(dark?s.dk:s.c,-SP/2,-SP/2,SP,SP);g.restore()}
/* difficulty dials for level D (solo level, or an arcade round mapped onto the same curve)
   types/lo/hi: how much clutter; dig: most buried things one order may ask for; pad: orders may be topped up with buried things;
   cap: open tray slots; cover: share of a thing hidden before it counts as buried; sig: clump spread (tighter piles bury more);
   trW: how strongly new orders favour what is waiting in the tray; hints: Find uses */
function dials(D,arc){const k=clamp((D-1)/19,0,1);
 const d={types:D<2?5:7,lo:4,hi:D<2?5:6,dig:D<3?0:D<4?1:D<10?2:D<16?3:4,pad:D>=3,cap:D<4?7:6,cover:lerp(.2,.12,k),sig:lerp(38,28,k),
  trW:D<3?4:D<4?1:D<5?.6:Math.max(.08,.12-(D-5)*.003),hints:D<10?3:D<16?2:1,backs:1};
 if(arc||D<3)return d;
 /* solo levels: 1-2 are a gentle start, then the room fills up fast (about 70 things at 3, 125 at 5, 195 at 10, 240 at 20).
    The clutter is spread wider, and counts as buried a little later, so a packed room stays playable */
 const q=clamp((D-3)/17,0,1);d.types=Math.min(KEYS.length,Math.round(9+(D-3)*1.2));
 const per=(245-175*Math.exp(-(D-3)/5.5))/d.types;d.lo=Math.round(per*.85);d.hi=Math.round(per*1.15);
 d.sig=60;d.cover=lerp(.32,.24,q);d.trW=lerp(2,.3,q);d.cap=D<5?7:D<22?6:5;d.backs=D<12?1:2;return d}

/* ---------- the room: an isometric cutaway, painted once into an offscreen canvas ---------- */
const A=520,CX=560,Y0=160,WALL=150,WW=1120,WH=770;
/* Z is the room's scale on screen: 1 in Small, 1.5 in Big. The clutter stays the same size, so a Big room has 2.25x the floor to fill. */
let Z=1;
const iso=(p,q,h=0)=>[(CX+p-q)*Z,(Y0+(p+q)/2-h)*Z];
function quad(g,a,b,c,d,fill){g.beginPath();g.moveTo(a[0],a[1]);g.lineTo(b[0],b[1]);g.lineTo(c[0],c[1]);g.lineTo(d[0],d[1]);g.closePath();g.fillStyle=fill;g.fill();g.strokeStyle=fill;g.lineWidth=.7;g.stroke()}
function ibox(g,p0,q0,p1,q1,h0,h1,c){
 quad(g,iso(p0,q1,h0),iso(p1,q1,h0),iso(p1,q1,h1),iso(p0,q1,h1),shade(c,-.2));
 quad(g,iso(p1,q0,h0),iso(p1,q1,h0),iso(p1,q1,h1),iso(p1,q0,h1),c);
 quad(g,iso(p0,q0,h1),iso(p1,q0,h1),iso(p1,q1,h1),iso(p0,q1,h1),shade(c,.22))}
const PAL=[{wa:'#f9d2bd',wb:'#f0bfa8',ac:'#35b3a2',ac2:'#ffc94d',rug:['#e8697d','#fff1dc','#f6a15b']},
 {wa:'#c5e8d4',wb:'#aedbc4',ac:'#ff8566',ac2:'#8f7cf0',rug:['#5a8dee','#fff1dc','#ffd166']},
 {wa:'#d3d6fa',wb:'#bfc3f2',ac:'#ff8fb1',ac2:'#4cc3d9',rug:['#8f7cf0','#fff1dc','#ff9f7a']}];
const WOOD='#c98f55',WOODL='#e3b780',CREAM='#fff6e6',BOOKC=['#ff4757','#2e86ff','#2ed573','#ffc312','#a55eea','#ff7f50','#1ec8d6','#fff1dc'];
/* surfaces things can sit on [p0,q0,p1,q1,height] and volumes that hide the floor behind them */
const TOPS=[[13,96,135,314,32],[44,10,166,52,64],[238,12,412,72,46],[374,344,456,426,24]];
const SOLID=[[8,82,140,90,66],[8,90,140,322,33],[40,6,170,56,64],[226,4,424,80,46],[303,96,347,140,30],[472,20,500,48,140],[0,346,42,484,128],[368,338,462,432,24],[150,400,230,480,48],[24,480,64,520,75]];
function spot(p,q){if(p<16||q<16||p>A-16||q>A-16)return null;
 for(const s of TOPS)if(p>=s[0]&&p<=s[2]&&q>=s[1]&&q<=s[3]){const[x,y]=iso(p,q,s[4]);return{x,y,d:p+q+.5}}
 for(const b of SOLID)for(let e=0;e<=b[4]+8;e+=6)if(p+e>=b[0]-8&&p+e<=b[2]+8&&q+e>=b[1]-8&&q+e<=b[3]+8)return null;
 const[x,y]=iso(p,q);return{x,y,d:p+q}}
function wallBase(g,col){g.fillStyle=col;g.fillRect(0,0,A,WALL);g.fillStyle='rgba(255,255,255,.12)';for(let s=6;s<A;s+=36)g.fillRect(s,0,18,WALL-36);
 g.fillStyle=shade(col,-.09);g.fillRect(0,WALL-34,A,34);g.fillStyle='rgba(255,255,255,.6)';g.fillRect(0,WALL-37,A,4);g.fillStyle=CREAM;g.fillRect(0,WALL-9,A,9);
 g.fillStyle=lin(g,0,0,0,26,'rgba(90,45,10,.13)','rgba(90,45,10,0)');g.fillRect(0,0,A,26)}
function buildRoom(P,z){
 const RS=(z>1?1.5:2)*z,z0=Z;Z=1;
 const cv=document.createElement('canvas');cv.width=Math.ceil(WW*RS);cv.height=Math.ceil(WH*RS);const g=cv.getContext('2d');g.scale(RS,RS);g.lineJoin='round';g.lineCap='round';
 let sd=11;const sr=()=>(sd=sd*16807%2147483647)/2147483647;
 g.save();g.shadowColor='rgba(25,15,70,.5)';g.shadowBlur=36*RS;g.shadowOffsetY=30*RS;quad(g,iso(-10,-10),iso(A,-10),iso(A,A),iso(-10,A),'#3a3470');g.restore();
 quad(g,iso(-10,A),iso(A,A),iso(A,A,-18),iso(-10,A,-18),'#b08f63');quad(g,iso(A,-10),iso(A,A),iso(A,A,-18),iso(A,-10,-18),'#d2b383');
 /* floor */
 g.save();g.transform(1,.5,-1,.5,CX,Y0);
 const tn=['#ecc48f','#e5b980','#f1cc9a','#e8be87'];for(let i=0;i*26<A;i++){g.fillStyle=tn[(i*5+2)%4];g.fillRect(0,i*26,A,Math.min(26.5,A-i*26))}
 g.strokeStyle='rgba(120,70,25,.2)';g.lineWidth=1;g.lineCap='butt';g.beginPath();for(let i=0;i*26<A;i++){if(i){g.moveTo(0,i*26);g.lineTo(A,i*26)}for(let p=(i*137)%170+20;p<A;p+=170){g.moveTo(p,i*26);g.lineTo(p,Math.min(A,i*26+26))}}g.stroke();g.lineCap='round';
 g.fillStyle=lin(g,0,0,36,0,'rgba(90,45,10,.3)','rgba(90,45,10,0)');g.fillRect(0,0,36,A);g.fillStyle=lin(g,0,0,0,36,'rgba(90,45,10,.3)','rgba(90,45,10,0)');g.fillRect(0,0,A,36);
 /* rugs */
 g.fillStyle='rgba(70,35,10,.18)';dot(g,294,291,100);[[1,P.rug[0]],[.87,P.rug[1]],[.76,P.rug[2]],[.44,P.rug[1]],[.32,P.rug[0]]].forEach(([k,c])=>{g.fillStyle=c;dot(g,290,286,98*k)});
 g.fillStyle='rgba(70,35,10,.18)';rr(g,243,89,176,96,8);g.fill();g.fillStyle=P.ac;rr(g,240,86,176,96,8);g.fill();g.fillStyle='rgba(255,255,255,.55)';for(let q=98;q<176;q+=22)g.fillRect(246,q,164,8);
 /* furniture shadows */
 g.fillStyle='rgba(70,35,10,.22)';for(const[a,b,c,d]of[[8,82,140,322],[40,6,170,56],[226,4,424,80],[4,350,38,480],[368,338,462,432]]){rr(g,a-2,b-2,c-a+14,d-b+14,6);g.fill()}
 dot(g,331,124,25);dot(g,490,38,16);dot(g,198,448,48);dot(g,49,505,20);
 g.restore();
 /* walls */
 quad(g,iso(0,0,0),iso(0,A,0),iso(0,A,WALL),iso(0,0,WALL),P.wa);quad(g,iso(0,0,0),iso(A,0,0),iso(A,0,WALL),iso(0,0,WALL),P.wb);
 g.save();g.transform(1,-.5,0,1,CX-A,Y0+A/2-WALL);wallBase(g,P.wa);
 {const wx=238,wy=26,ww=132,wh=84;g.fillStyle='rgba(90,45,10,.15)';rr(g,wx-4,wy-3,ww+12,wh+14,5);g.fill();g.fillStyle=CREAM;rr(g,wx-6,wy-6,ww+12,wh+12,5);g.fill();
  g.save();g.beginPath();g.rect(wx,wy,ww,wh);g.clip();g.fillStyle=lin(g,0,wy,0,wy+wh,'#7fcbff','#e3f6ff');g.fillRect(wx,wy,ww,wh);
  g.fillStyle='#fff';ell(g,wx+36,wy+28,20,8);ell(g,wx+50,wy+22,13,8);ell(g,wx+102,wy+44,17,6);ell(g,wx+92,wy+40,10,6);
  g.fillStyle='#9bd88f';g.beginPath();g.moveTo(wx,wy+wh);g.lineTo(wx,wy+66);g.quadraticCurveTo(wx+40,wy+48,wx+80,wy+68);g.quadraticCurveTo(wx+110,wy+56,wx+ww,wy+66);g.lineTo(wx+ww,wy+wh);g.fill();
  g.fillStyle='rgba(255,255,255,.3)';g.beginPath();g.moveTo(wx+14,wy+wh);g.lineTo(wx+54,wy);g.lineTo(wx+74,wy);g.lineTo(wx+34,wy+wh);g.fill();g.restore();
  g.fillStyle=CREAM;g.fillRect(wx+ww/2-2,wy,4,wh);g.fillRect(wx,wy+wh/2-2,ww,4);rr(g,wx-13,wy+wh+4,ww+26,7,3);g.fill();
  for(const s of[-1,1]){const x0=s<0?wx-22:wx+ww+22;g.fillStyle=P.ac;g.beginPath();g.moveTo(x0,wy-12);g.lineTo(x0+s*-40,wy-12);g.quadraticCurveTo(x0+s*-34,wy+40,x0+s*-14,wy+wh+12);g.lineTo(x0,wy+wh+14);g.closePath();g.fill();
   g.strokeStyle=shade(P.ac,-.2);g.lineWidth=1.4;g.beginPath();g.moveTo(x0+s*-12,wy-10);g.quadraticCurveTo(x0+s*-10,wy+40,x0+s*-5,wy+wh+10);g.moveTo(x0+s*-26,wy-10);g.quadraticCurveTo(x0+s*-22,wy+36,x0+s*-10,wy+wh+8);g.stroke()}
  g.fillStyle=WOOD;rr(g,wx-30,wy-17,ww+60,5,2.5);g.fill();dot(g,wx-30,wy-14.5,4.5);dot(g,wx+ww+30,wy-14.5,4.5);
  for(const[x,y,w,h,c]of[[440,34,30,38,P.ac2],[478,48,24,24,P.rug[0]]]){g.fillStyle='rgba(90,45,10,.15)';g.fillRect(x+2,y+3,w,h);g.fillStyle=CREAM;g.fillRect(x,y,w,h);g.fillStyle=c;g.fillRect(x+4,y+4,w-8,h-8);g.fillStyle='rgba(255,255,255,.8)';dot(g,x+w/2,y+h/2,Math.min(w,h)*.17)}}
 g.restore();
 g.save();g.transform(1,.5,0,1,CX,Y0-WALL);wallBase(g,P.wb);
 {g.fillStyle='rgba(90,45,10,.16)';ell(g,108,50,29,35);g.fillStyle='#e8b23a';ell(g,105,47,29,35);g.fillStyle=lin(g,80,15,130,80,'#e6f6fa','#a4d3e6');ell(g,105,47,23.5,29.5);
  g.strokeStyle='rgba(255,255,255,.8)';g.lineWidth=3;g.beginPath();g.moveTo(93,40);g.lineTo(106,24);g.moveTo(100,50);g.lineTo(111,36);g.stroke();
  const pin=(x,y)=>{g.fillStyle='#ff4757';dot(g,x,y,2)};
  g.fillStyle='rgba(90,45,10,.15)';g.fillRect(248,17,54,66);g.fillStyle=P.ac2;g.fillRect(246,14,54,66);g.fillStyle='rgba(255,255,255,.9)';star(g,273,44,17);g.fillStyle=shade(P.ac2,-.25);g.fillRect(254,68,38,4);pin(273,17);
  g.fillStyle='rgba(90,45,10,.15)';g.fillRect(316,25,72,52);g.fillStyle=lin(g,0,22,0,74,'#ff9a5c','#ffd3a1');g.fillRect(314,22,72,52);g.fillStyle='#fff3c4';dot(g,364,40,8);
  g.fillStyle='#6a5bb0';g.beginPath();g.moveTo(314,74);g.lineTo(336,42);g.lineTo(352,62);g.lineTo(364,50);g.lineTo(386,74);g.fill();g.fillStyle='#fff';g.beginPath();g.moveTo(336,42);g.lineTo(330,51);g.lineTo(336,49);g.lineTo(341,52);g.fill();pin(350,25);
  g.fillStyle='rgba(90,45,10,.15)';g.fillRect(402,15,36,48);g.fillStyle='#2f3b66';g.fillRect(400,12,36,48);g.fillStyle='#ffd23f';dot(g,418,34,9);g.fillStyle='#2f3b66';dot(g,422,31,8);g.fillStyle='#fff';for(const[x,y]of[[406,20],[430,24],[409,50],[428,48],[424,40]])dot(g,x,y,1);pin(418,15);
  g.strokeStyle='#7a5a3a';g.lineWidth=1.2;g.beginPath();for(let s=16;s<=504;s+=4){const t=9+13*Math.sin(Math.PI*((s-16)/488*3%1));s===16?g.moveTo(s,t):g.lineTo(s,t)}g.stroke();
  for(let s=28,i=0;s<500;s+=27,i++){const t=9+13*Math.sin(Math.PI*((s-16)/488*3%1));g.fillStyle=COL[i%8];g.beginPath();g.moveTo(s-8,t);g.lineTo(s+8,t);g.lineTo(s,t+17);g.fill()}}
 g.restore();
 quad(g,iso(-10,-10,WALL),iso(0,-10,WALL),iso(0,A,WALL),iso(-10,A,WALL),CREAM);quad(g,iso(-10,-10,WALL),iso(A,-10,WALL),iso(A,0,WALL),iso(-10,0,WALL),CREAM);
 quad(g,iso(-10,A,-18),iso(0,A,-18),iso(0,A,WALL),iso(-10,A,WALL),shade(P.wb,-.12));quad(g,iso(A,-10,-18),iso(A,0,-18),iso(A,0,WALL),iso(A,-10,WALL),shade(P.wa,-.04));
 /* dresser */
 ibox(g,40,6,170,56,0,64,WOODL);
 for(const[pa,pb]of[[46,104],[108,164]])for(const[ha,hb]of[[6,30],[34,58]]){quad(g,iso(pa,56,ha),iso(pb,56,ha),iso(pb,56,hb),iso(pa,56,hb),shade(WOODL,-.38));quad(g,iso(pa+2,56,ha+3),iso(pb-2,56,ha+3),iso(pb-2,56,hb-1),iso(pa+2,56,hb-1),shade(WOODL,-.12));const k=iso((pa+pb)/2,56,(ha+hb)/2);g.fillStyle=CREAM;dot(g,k[0],k[1],2.6)}
 /* desk, stool, floor lamp */
 const D='#f6eedf';ibox(g,230,6,420,10,0,40,shade(D,-.2));ibox(g,230,6,236,76,0,40,D);ibox(g,366,10,414,74,10,40,D);
 for(const[ha,hb]of[[13,24],[27,38]]){quad(g,iso(370,74,ha),iso(410,74,ha),iso(410,74,hb),iso(370,74,hb),shade(D,-.32));const k=iso(390,74,(ha+hb)/2);g.fillStyle=P.ac;dot(g,k[0],k[1],2.4)}
 ibox(g,414,6,420,76,0,40,D);ibox(g,226,4,424,80,40,46,D);
 {let[x,y]=iso(250,24,46);g.fillStyle='#4a4458';ell(g,x,y,9,4.5);g.strokeStyle='#4a4458';g.lineWidth=2.6;g.beginPath();g.moveTo(x,y-1);g.lineTo(x-7,y-22);g.lineTo(x+7,y-34);g.stroke();g.fillStyle=P.ac2;g.beginPath();g.moveTo(x+2,y-42);g.lineTo(x+20,y-34);g.lineTo(x+13,y-24);g.lineTo(x-1,y-31);g.fill();g.fillStyle='#fff6c9';ell(g,x+6,y-27.5,7.6,3.2);
  [x,y]=iso(400,22,46);g.fillStyle=shade(P.ac,-.15);g.fillRect(x-6,y-13,12,13);ell(g,x,y,6,3);g.fillStyle=P.ac;ell(g,x,y-13,6,3);g.strokeStyle='#ffc312';g.lineWidth=2;g.beginPath();g.moveTo(x-2,y-13);g.lineTo(x-5,y-25);g.stroke();g.strokeStyle='#ff4757';g.beginPath();g.moveTo(x+2,y-13);g.lineTo(x+4,y-27);g.stroke();
  [x,y]=iso(325,118);g.strokeStyle=WOOD;g.lineWidth=3.6;g.beginPath();g.moveTo(x-12,y-20);g.lineTo(x-16,y+3);g.moveTo(x+12,y-20);g.lineTo(x+16,y+3);g.moveTo(x,y-18);g.lineTo(x,y+9);g.stroke();
  g.fillStyle=shade(P.ac2,-.25);ell(g,x,y-22,22,11);g.fillRect(x-22,y-28,44,6);g.fillStyle=P.ac2;ell(g,x,y-28,22,11);g.fillStyle='rgba(255,255,255,.3)';ell(g,x-5,y-30,11,4.5);
  [x,y]=iso(486,34);const gl=g.createRadialGradient(x,y-104,4,x,y-104,80);gl.addColorStop(0,'rgba(255,240,170,.55)');gl.addColorStop(1,'rgba(255,240,170,0)');g.fillStyle=gl;dot(g,x,y-104,80);
  g.fillStyle='#4a4458';ell(g,x,y,13,6.5);g.fillRect(x-1.7,y-112,3.4,112);g.fillStyle=lin(g,x-20,0,x+20,0,shade(P.ac,.25),shade(P.ac,-.15));g.beginPath();g.moveTo(x-12,y-142);g.lineTo(x+12,y-142);g.lineTo(x+20,y-108);g.lineTo(x-20,y-108);g.fill();g.fillStyle='#fff6c9';ell(g,x,y-108,20,6);g.fillStyle=shade(P.ac,.4);ell(g,x,y-142,12,3.6)}
 /* bed */
 ibox(g,8,82,140,90,0,66,WOOD);ibox(g,8,90,140,322,0,12,WOOD);ibox(g,11,92,137,318,12,30,'#fbf3e4');ibox(g,9,178,139,320,12,33,P.ac);
 g.save();g.transform(1,.5,-1,.5,CX,Y0-33);g.fillStyle='rgba(255,255,255,.4)';for(let q=198;q<316;q+=28)g.fillRect(9,q,130,9);g.fillStyle='#fffaf0';g.fillRect(9,171,130,11);g.fillStyle='rgba(90,45,10,.12)';g.fillRect(9,182,130,3);
 for(const pp of[17,77]){g.fillStyle='rgba(60,30,10,.16)';rr(g,pp+2,103,50,38,11);g.fill();g.fillStyle=lin(g,pp,98,pp+50,136,'#ffffff','#e3d9ca');rr(g,pp,98,50,38,11);g.fill();g.fillStyle='rgba(255,255,255,.9)';rr(g,pp+7,104,24,12,6);g.fill()}g.restore();
 /* bookshelf */
 ibox(g,4,350,38,480,0,128,WOOD);
 for(let k=0;k<3;k++){const hb=8+k*40;quad(g,iso(38,356,hb),iso(38,474,hb),iso(38,474,hb+34),iso(38,356,hb+34),shade(WOOD,-.5));
  let q=359;while(q<464){const w=5+sr()*6,bh=17+sr()*13;if(sr()<.86){const c=BOOKC[(sr()*BOOKC.length)|0];quad(g,iso(38,q,hb),iso(38,q+w,hb),iso(38,q+w,hb+bh),iso(38,q,hb+bh),c);quad(g,iso(38,q,hb+bh*.62),iso(38,q+w,hb+bh*.62),iso(38,q+w,hb+bh*.62+3),iso(38,q,hb+bh*.62+3),'rgba(255,255,255,.55)')}q+=w+1+(sr()<.14?9:0)}}
 /* low table, beanbag, plant */
 for(const[p,q]of[[372,342],[452,342],[372,422],[452,422]])ibox(g,p,q,p+6,q+6,0,18,WOOD);ibox(g,368,338,462,432,18,24,WOODL);
 {let[x,y]=iso(190,440);const c=P.ac2,q=g.createRadialGradient(x-14,y-40,4,x,y-18,58);q.addColorStop(0,shade(c,.35));q.addColorStop(.5,c);q.addColorStop(1,shade(c,-.3));g.fillStyle=q;
  g.beginPath();g.moveTo(x-45,y-6);g.bezierCurveTo(x-50,y-40,x-22,y-58,x-2,y-56);g.bezierCurveTo(x+26,y-56,x+50,y-34,x+45,y-4);g.bezierCurveTo(x+40,y+17,x-40,y+17,x-45,y-6);g.fill();
  g.fillStyle='rgba(60,20,40,.12)';ell(g,x+2,y-32,23,10);g.strokeStyle='rgba(60,20,40,.18)';g.lineWidth=1.3;g.beginPath();g.moveTo(x-30,y-40);g.quadraticCurveTo(x-34,y-12,x-22,y+8);g.moveTo(x+30,y-38);g.quadraticCurveTo(x+36,y-12,x+24,y+8);g.stroke();
  [x,y]=iso(44,500);for(let i=0;i<7;i++){const a=-Math.PI/2+(i-3)*.52,L=24+(i%2)*8;g.save();g.translate(x,y-24);g.rotate(a);g.fillStyle=lin(g,0,-7,0,7,'#58c070','#2c8548');g.beginPath();g.ellipse(L*.62,0,L*.5,7.5,0,0,TAU);g.fill();g.strokeStyle='rgba(255,255,255,.3)';g.lineWidth=1;g.beginPath();g.moveTo(4,0);g.lineTo(L,0);g.stroke();g.restore()}
  g.fillStyle=lin(g,x-13,0,x+13,0,'#f08a5c','#b9552f');g.beginPath();g.moveTo(x-13,y-22);g.lineTo(x+13,y-22);g.lineTo(x+10,y+2);g.quadraticCurveTo(x,y+8,x-10,y+2);g.fill();g.fillStyle='#f6a37a';rr(g,x-14.5,y-25,29,6,2.5);g.fill()}
 Z=z0;return cv}
let roomC=null,roomI=-1;
function getRoom(i,z){const k=i+'|'+z;if(roomI!==k){roomC=null;roomC=buildRoom(PAL[i],z);roomI=k}return roomC}

/* ---------- screen layout ---------- */
const VX=LW/2,VTOP=208,VY=VTOP+(LH-VTOP)/2;
const BW=120,BH=88,BY=58,BX=i=>14+i*126,BINC=['#2fbfa5','#ff7a59','#5b8def'];
const SLOTS=7,SW=48,SX=i=>20+i*52+SW/2,SY=179,TS=.7;
const ICON={hint:'<circle cx="10.5" cy="10.5" r="6" fill="none" stroke="currentColor" stroke-width="2.6"/><path d="M15 15l5.5 5.5" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/>',
 back:'<path d="M8 5L3.5 9.5 8 14M4 9.5h10a5.5 5.5 0 0 1 0 11H9" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>'};
function fitLabel(g,t,x,y,px,maxW,fill){g.font=`800 ${px}px "Baloo 2",system-ui,sans-serif`;const w=g.measureText(t).width;label(g,t,x,y,w>maxW?px*maxW/w:px,fill,'',0)}
function drawBin(g,i,s,t){
 const x=BX(i),o=s.o;
 if(!o){g.strokeStyle='rgba(120,85,30,.28)';g.lineWidth=2;g.setLineDash([7,6]);rr(g,x+5,BY+12,BW-10,BH-16,12);g.stroke();g.setLineDash([]);return}
 if(s.st==='in'&&s.tm<0)return;
 let sc=1,oy=0,al=1;
 if(s.st==='in'){const u=clamp(s.tm/.4,0,1);oy=-(1-back(u))*120;al=Math.min(1,u*4)}
 if(s.st==='out'){const u=clamp(s.tm/.22,0,1);sc=1-u*.7;al=1-u}
 const c=BINC[i],done=o.got>=o.need;
 g.save();g.globalAlpha=al;g.translate(x+BW/2,BY+BH+oy);g.scale(sc*(1+s.sq*.05),sc*(1-s.sq*.08));g.translate(-BW/2,-BH);
 g.fillStyle='rgba(60,35,10,.2)';rr(g,2,13,BW,BH-8,14);g.fill();
 g.fillStyle=shade(c,-.5);rr(g,4,0,BW-8,24,9);g.fill();g.fillStyle=shade(c,-.62);rr(g,8,4,BW-16,14,6);g.fill();
 g.fillStyle=lin(g,0,9,0,BH,shade(c,.12),shade(c,-.16));rr(g,0,9,BW,BH-9,13);g.fill();
 g.fillStyle=shade(c,.38);rr(g,0,9,BW,6.5,5);g.fill();
 g.fillStyle=done?'#dcffe4':'#fffaf0';rr(g,7,21,BW-14,BH-28,9);g.fill();
 fitLabel(g,IT[o.t].name,BW/2,34,14.5,BW-24,OUT);
 drawSpr(g,IT[o.t].spr[0],35,62,.68,0,false);
 if(done){g.fillStyle='#2ed573';dot(g,84,62,13);g.strokeStyle='#fff';g.lineWidth=3.4;g.beginPath();g.moveTo(77.5,62);g.lineTo(82.5,67);g.lineTo(91,57);g.stroke()}
 else label(g,`${o.got}/${o.need}`,84,63.5,22*(1+s.pop*.25),s.pop>0?'#12a150':OUT,'',0);
 g.restore();g.globalAlpha=1;
 if(s.st==='done'){const u=s.tm,k=u<.18?back(u/.18):1,a=clamp((.85-u)*5,0,1);g.save();g.globalAlpha=a;g.translate(x+BW/2,BY+4-u*8);g.rotate(-.07);g.scale(k,k);label(g,'NICE!',0,0,27,'#ffd23f',OUT,6);g.restore();g.globalAlpha=1}
}
/* fixed clutter for the menu picture: [kind, world x, world y, turn] */
const ARTI=[['tee',470,400,.5],['book',612,372,-.4],['disc',540,452,0],['duck',668,416,0],['sock',596,438,1],['mug',430,452,0],['can',704,380,.1],['pizza',520,372,.7],['shoe',640,470,-.1],['pad',760,430,.3],['cap',378,412,0],['banana',574,498,.4],['clock',486,490,0],['plant',722,470,0],['phones',430,366,.2],['paper',668,352,0],['sock',806,402,-.8],['mug',350,470,0]];
let artBg=null;

const Tidy={
 isBig(){return!!(AP.big&&AP.big())},
 bestLine(){const s=store.get(this.isBig()?'tidyStarsBig':'tidyStars',0);return s?`Best ${'★'.repeat(s)}${'☆'.repeat(3-s)}`:''},
 dials,
 begin(arc){this.arc=arc||null;this.big=!arc&&this.isBig();this.lvKey=AP.lvKey?AP.lvKey('tidy'):'tidyLevel';this.level=arc?arc.level:store.get(this.lvKey,1);this.setup()},
 setup(){
  const L=this.level,arc=this.arc;Z=this.big?1.5:1;this.room=getRoom((L-1)%PAL.length,Z);
  /* arcade rounds stay small and short, but climb the same curve half again as fast (round 9 plays like level 13) */
  const dl=this.dl=this.dials(arc?Math.min(1+(L-1)*1.5,14):L,!!arc);if(arc){dl.types=Math.min(4+L,9);dl.lo=3;dl.hi=5}
  if(this.big){dl.lo=Math.round(dl.lo*2.2);dl.hi=Math.round(dl.hi*2.2);dl.sig/=Z;dl.trW*=1.5;dl.hints++}  /* a longer level gets a little more help, so the curve matches Small */
  const nT=dl.types,lo=dl.lo,hi=dl.hi;this.cap=dl.cap;
  this.rem={};const list=[];
  for(const t of shuffle(KEYS.slice()).slice(0,nT)){const c=rnd(lo,hi);this.rem[t]=c;for(let i=0;i<c;i++)list.push(t)}
  shuffle(list);this.total=list.length;this.done=0;
  /* scatter in clumps, on the floor and on top of the furniture */
  const cl=[],K=Math.max(4,Math.round(list.length/6));while(cl.length<K){const p=rand(20,A-20),q=rand(20,A-20);if(spot(p,q))cl.push([p,q])}
  const its=[];
  for(const t of list){let best=null,bd=-1;
   for(let k=0;k<14||!best;k++){const c=cl[rnd(0,K-1)],a=rand(0,TAU),r=Math.sqrt(-2*Math.log(1-Math.random()*.999))*dl.sig;
    const s=k>9?spot(rand(20,A-20),rand(20,A-20)):spot(c[0]+Math.cos(a)*r,c[1]+Math.sin(a)*r);if(!s)continue;
    let md=1e9;for(const o of its){const d=(o.x-s.x)**2+(o.y-s.y)**2;if(d<md)md=d}
    if(md>bd){bd=md;best=s}if(md>=196)break}
   const I=IT[t];its.push({t,spr:I.spr[rnd(0,I.spr.length-1)],x:best.x,y:best.y,d:best.d,rot:I.up?rand(-.3,.3):rand(-1.3,1.3),flip:Math.random()<.5,wob:0,born:0,blk:false,cov:null,dim:0})}
  its.sort((a,b)=>a.d-b.d);its.forEach((it,i)=>it.born=-.15-i/its.length*.55);
  this.items=its;this.cover(true);this.tray=[];this.fl=[];this.slots=[0,1,2].map(()=>({o:null,st:'idle',tm:0,sq:0,pop:0}));
  this.fx=new FX();this.fxS=new FX();this.t=0;this.over=false;this.endT=0;this.endFn=null;this.trayUses=0;this.hints=dl.hints;this.backs=dl.backs+(this.big?1:0);this.hint=null;this.ptr=null;this.vx=this.vy=0;
  this.intro=1.7;this.warned=false;this.told=false;this.toldB=false;this.tutor=L===1&&!arc;this.jam=0;
  this.cam={x:(CX-190)*Z,y:340*Z};this.camTo={x:(CX+20)*Z,y:400*Z};this.clampCam();
  this.time=this.t0=arc?Math.round(16+this.total*Math.max(1.3,1.96-L*.06)):0;this.lastS=-1;
  this.slots.forEach((s,i)=>{if(this.fill(s))s.tm=-.25-i*.14});
  hud('Bin There','Level '+L+(this.big?' · Big':''),arc?this.clock():this.total+' left');
  dock([{id:'hint',label:'Find',icon:ICON.hint,n:this.hints,fn:()=>this.useHint(),aria:'Point out something a bin wants'},{id:'back',label:'Put back',icon:ICON.back,n:this.backs,fn:()=>this.putBack(),aria:'Put everything in the tray back in the room'}]);
  if(this.tutor)toast('Tap what the bins ask for · drag to look around');
  else if(!arc&&(L===5||L===22))toast('One more tray slot is locked from here on');
 },
 clock(){const s=Math.max(0,Math.ceil(this.time));return`${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`},
 clampCam(){const c=this.cam,xr=A*Z-170;c.x=clamp(c.x,CX*Z-xr,CX*Z+xr);const k=Math.abs(c.x-CX*Z)/xr;c.y=clamp(c.y,lerp(270,420*Z-50,k),lerp(756*Z-276,420*Z+40,k))},
 /* next order whose kind is not already on show */
 /* work out which things are buried: mostly hidden under things drawn after them */
 cover(first){const L=this.items,n=L.length;
  for(let i=0;i<n;i++){const a=L[i],P=a.spr.pts,ca=Math.cos(a.rot),sa=Math.sin(a.rot),near=[];
   for(let j=i+1;j<n;j++){const b=L[j];if((b.x-a.x)**2+(b.y-a.y)**2<SP*SP*1.6)near.push({b,c:Math.cos(b.rot),s:Math.sin(b.rot),n:0})}
   let hid=0;
   if(near.length)for(let k=0;k<P.length;k+=2){const fx=a.flip?-P[k]:P[k],ly=P[k+1],wx=a.x+fx*ca-ly*sa,wy=a.y+fx*sa+ly*ca;
    for(let m=near.length-1;m>=0;m--){const q=near[m],b=q.b,dx=wx-b.x,dy=wy-b.y;let lx=dx*q.c+dy*q.s;const yy=-dx*q.s+dy*q.c;if(b.flip)lx=-lx;
     const mx=Math.floor(lx+SP/2),my=Math.floor(yy+SP/2);if(mx>=0&&my>=0&&mx<SP&&my<SP&&b.spr.mask[my*SP+mx]){q.n++;hid++;break}}}
   const was=a.blk;a.blk=hid>P.length/2*this.dl.cover;a.cov=null;
   if(a.blk){let top=0;for(const q of near)if(q.n>top){top=q.n;a.cov=q.b}}
   if(first)a.dim=a.blk?1:0;else if(was&&!a.blk){a.wob=.7;this.fx.ring(a.x,a.y,15,'#ffe98a',.7)}}},
 more(){for(const t in this.rem)if(this.rem[t])return true;return false},
 /* orders are written on the spot from what can be reached right now, so a level can always be finished;
    later levels may ask for one or two things that sit under a single loose item */
 fill(s){const act=this.slots.map(x=>x.o&&x.o.t),dl=this.dl,E=dl.dig;let best=null,bs=-1e9;
  for(const t in this.rem){if(!this.rem[t]||act.includes(t))continue;let fr=0,d1=0,tr=0;
   for(const it of this.items)if(it.t===t){if(!it.blk)fr++;else if(it.cov&&!it.cov.blk)d1++}
   for(const o of this.tray)if(o.t===t)tr++;
   const acc=fr+tr;if(!acc)continue;const sc=tr*dl.trW+Math.min(acc+d1,6)+(acc+d1<3?-4:0)+Math.random()*2;if(sc>bs){bs=sc;best={t,acc,d1}}}
  if(!best)return false;const r=this.rem[best.t];/* never ask for more digging than the tray could hold if every dig landed in it */
  let owed=0;for(const x of this.slots)if(x.o&&x!==s){let fr=0;for(const it of this.items)if(it.t===x.o.t&&!it.blk)fr++;owed+=Math.max(0,x.o.need-x.o.res-fr)}
  const slack=Math.max(0,this.cap-2-this.tray.length-owed);
  let n=Math.min(6,r,best.acc+Math.min(best.d1,slack,Math.max(rnd(E>1?1:0,E),dl.pad?3-best.acc:0)));if(r-n<3&&best.acc+best.d1>=r)n=r;
  this.rem[best.t]-=n;s.o={t:best.t,need:n,got:0,res:0};s.st='in';s.tm=0;s.sq=0;return true},
 wants(t){return this.slots.find(s=>s.o&&(s.st==='in'||s.st==='live')&&s.o.t===t&&s.o.res<s.o.need)},
 toBin(s,spr,x0,y0,rot,flip,sc0,delay){s.o.res++;this.fl.push({kind:'bin',s,o:s.o,spr,x0,y0,rot,rot1:0,flip,sc0,u:0,dur:.44,delay,arc:26,bend:rand(-34,34)})},
 pullTray(s){let k=0;for(const o of this.tray.slice()){if(s.o.res>=s.o.need)break;if(!o.landed||o.t!==s.o.t)continue;this.tray.splice(this.tray.indexOf(o),1);this.toBin(s,o.spr,o.dx,SY,0,o.src.flip,TS,k++*.1)}if(k)this.jam=0},
 pick(px,py){const wx=px-VX+this.cam.x,wy=py-VY+this.cam.y,L=this.items;
  for(let i=L.length-1;i>=0;i--){const it=L[i],dx=wx-it.x,dy=wy-it.y;if(dx*dx+dy*dy>1100||it.born<.2)continue;
   const c=Math.cos(it.rot),s=Math.sin(it.rot);let lx=dx*c+dy*s;const ly=-dx*s+dy*c;if(it.flip)lx=-lx;
   const mx=Math.floor(lx+SP/2),my=Math.floor(ly+SP/2);if(mx>=0&&my>=0&&mx<SP&&my<SP&&it.spr.mask[my*SP+mx])return it}
  let best=null,bd=17*17;for(const it of L){if(it.blk)continue;const d=(wx-it.x)**2+(wy-it.y)**2;if(d<=bd){bd=d;best=it}}return best},
 down(p){this.ptr={x:p.x,y:p.y,sx:p.x,sy:p.y,drag:false};this.vx=this.vy=0},
 move(p){const q=this.ptr;if(!q)return;const dx=p.x-q.x,dy=p.y-q.y;q.x=p.x;q.y=p.y;
  if(!q.drag&&Math.hypot(p.x-q.sx,p.y-q.sy)>8){q.drag=true;this.camTo=null}
  if(q.drag){this.cam.x-=dx;this.cam.y-=dy;this.clampCam();this.vx=clamp(lerp(this.vx,-dx*60,.5),-700,700);this.vy=clamp(lerp(this.vy,-dy*60,.5),-700,700)}},
 up(){const q=this.ptr;this.ptr=null;if(q&&!q.drag)this.tap(q.sx,q.sy)},
 tap(x,y){
  if(this.over||y<VTOP||this.intro>1.1)return;const it=this.pick(x,y);if(!it)return;
  if(it.blk){sfx.nope();it.wob=1;let c=it.cov,k=0;while(c&&k++<6){c.wob=1;this.fx.ring(c.x,c.y,17,'#fff',.7);if(!c.blk)break;c=c.cov}
   if(!this.toldB){this.toldB=true;toast('That one is buried. Clear what is on top of it first')}return}
  const s=this.wants(it.t);
  if(!s&&this.tray.length>=this.cap){sfx.nope();this.jam=1;return}
  this.items.splice(this.items.indexOf(it),1);this.camTo=null;this.cover();
  for(const o of this.items)if((o.x-it.x)**2+(o.y-it.y)**2<34*34)o.wob=1;
  this.fx.puff(it.x,it.y,'rgba(255,255,255,.85)',5,46,4);this.fx.ring(it.x,it.y,13,'#fff',.6);
  if(this.hint&&this.hint.it===it)this.hint=null;
  const sx=it.x-this.cam.x+VX,sy=it.y-this.cam.y+VY;
  if(s){sfx.pop(s.o.res*2);this.toBin(s,it.spr,sx,sy,it.rot,it.flip,1,0);this.tutor=false}
  else{const obj={t:it.t,spr:it.spr,dx:SX(this.tray.length),landed:false,src:it};this.tray.push(obj);this.trayUses++;sfx.tap();
   this.fl.push({kind:'tray',obj,spr:it.spr,x0:sx,y0:sy,rot:it.rot,rot1:0,flip:it.flip,sc0:1,u:0,dur:.36,delay:0,arc:20,bend:0});
   if(!this.told){this.told=true;toast('No bin wants that yet, so it waits in the tray')}}
 },
 findHint(){const want=this.slots.filter(s=>s.o&&(s.st==='in'||s.st==='live')&&s.o.res<s.o.need).map(s=>s.o.t),L=this.items;let best=null,bc=1e9;
  for(const it of L){if(!want.includes(it.t))continue;let c=0,q=it;while(q.blk&&q.cov&&c<20){q=q.cov;c++}if(q.blk)continue;if(c<bc){bc=c;best=q}}return best},
 useHint(){if(this.over||this.hints<=0)return;const it=this.findHint();if(!it){toast('Nothing to find right now');return}
  this.hints--;dockSet('hint',this.hints);this.hint={it,t:3.2};this.camTo={x:it.x,y:it.y};sfx.tick()},
 putBack(){if(this.over||this.backs<=0)return;const l=this.tray.filter(o=>o.landed);if(!l.length){toast('The tray is empty');return}
  this.backs--;dockSet('back',this.backs);this.tray=this.tray.filter(o=>!o.landed);this.warned=false;this.jam=0;sfx.whoosh();
  l.forEach((o,k)=>this.fl.push({kind:'back',obj:o.src,spr:o.spr,x0:o.dx,y0:SY,rot:0,rot1:o.src.rot,flip:o.src.flip,sc0:TS,u:0,dur:.42,delay:k*.06,arc:30,bend:0}))},
 target(f){return f.kind==='bin'?[BX(this.slots.indexOf(f.s))+BW/2,BY+12,.5]:f.kind==='tray'?[f.obj.dx,SY,TS]:[f.obj.x-this.cam.x+VX,f.obj.y-this.cam.y+VY,1]},
 pos(f){const[tx,ty,s1]=this.target(f),u=f.delay>0?0:f.u,e=smooth(u),b=Math.sin(Math.PI*e);
  return[lerp(f.x0,tx,e)+b*f.bend,lerp(f.y0,ty,e)-b*f.arc,lerp(f.sc0,s1,e)+Math.sin(Math.PI*Math.min(1,u*2.4))*.24,lerp(f.rot,f.rot1,e)]},
 land(f){
  if(f.kind==='bin'){const o=f.o,s=f.s,x=BX(this.slots.indexOf(s))+BW/2;o.got++;this.done++;s.sq=1;s.pop=1;sfx.park();this.fxS.puff(x,BY+14,'rgba(255,255,255,.9)',4,40,3);
   if(!this.arc)setPill(this.total-this.done+' left');
   if(o.got>=o.need){s.st='done';s.tm=0;sfx.go();this.fxS.burst(x,BY+26,COL,24,200)}}
  else if(f.kind==='tray'){const o=f.obj;o.landed=true;sfx.tick();const s=this.wants(o.t);
   if(s){this.tray.splice(this.tray.indexOf(o),1);this.toBin(s,o.spr,o.dx,SY,0,o.src.flip,TS,.05)}
   else if(this.tray.length>=this.cap&&this.tray.every(q=>q.landed))this.lose('tray');
   else if(this.tray.length>=this.cap-2&&!this.warned){this.warned=true;toast('Careful, the tray is nearly full')}}
  else{const it=f.obj;it.wob=1;it.born=1;this.items.push(it);this.items.sort((a,b)=>a.d-b.d);this.cover()}
 },
 update(dt){
  const c=this.cam;this.t+=dt;if(this.intro>0)this.intro-=dt;if(this.jam>0)this.jam-=dt*2;
  if(this.camTo&&!this.ptr){const k=Math.min(1,dt*3.6);c.x+=(this.camTo.x-c.x)*k;c.y+=(this.camTo.y-c.y)*k;const bx=c.x,by=c.y;this.clampCam();if(Math.abs(this.camTo.x-c.x)+Math.abs(this.camTo.y-c.y)<1.5||bx!==c.x&&by!==c.y)this.camTo=null}
  else if(!this.ptr&&(this.vx||this.vy)){c.x+=this.vx*dt;c.y+=this.vy*dt;const dm=Math.pow(.015,dt);this.vx*=dm;this.vy*=dm;if(Math.abs(this.vx)+Math.abs(this.vy)<4)this.vx=this.vy=0;this.clampCam()}
  for(const it of this.items){if(it.born<1)it.born+=dt;if(it.wob>0)it.wob=Math.max(0,it.wob-dt*2.6);it.dim=clamp(it.dim+(it.blk?dt:-dt)*5,0,1)}
  for(const s of this.slots){s.sq=Math.max(0,s.sq-dt*5);s.pop=Math.max(0,s.pop-dt*3.5);
   if(s.st==='in'){const b=s.tm;s.tm+=dt;if(b<0&&s.tm>=0)sfx.whoosh();if(s.tm>=.4){s.st='live';this.pullTray(s)}}
   else if(s.st==='done'){s.tm+=dt;if(s.tm>=.85){s.st='out';s.tm=0}}
   else if(s.st==='out'){s.tm+=dt;if(s.tm>=.22){s.o=null;s.st='idle'}}
   else if(s.st==='idle'&&!s.o&&!this.over&&this.more())this.fill(s)}
  this.tray.forEach((o,i)=>{o.dx+=(SX(i)-o.dx)*Math.min(1,dt*14)});
  for(const f of this.fl){if(f.delay>0){f.delay-=dt;continue}f.u+=dt/f.dur;
   if(f.kind==='bin'&&Math.random()<.6){const[x,y]=this.pos(f);this.fxS.add({k:'puff',x,y,size:rand(1.5,3),life:.35,c:'rgba(255,240,170,.9)'})}
   if(f.u>=1){f.u=1;this.land(f)}}
  this.fl=this.fl.filter(f=>f.u<1);
  this.fx.update(dt);this.fxS.update(dt);
  if(this.hint){this.hint.t-=dt;if(this.hint.t<=0||!this.items.includes(this.hint.it))this.hint=null}
  if(this.tutor&&!this.hint&&this.intro<=0&&!this.over){const it=this.findHint();if(it){this.hint={it,t:1e9};this.camTo={x:it.x,y:it.y}}}
  if(!this.over){
   if(this.arc){this.time-=dt;const s=Math.ceil(this.time);if(s!==this.lastS){this.lastS=s;setPill(this.clock(),s<=10);if(s<=5&&s>0)sfx.tick()}if(this.time<=0){this.time=0;this.lose('time')}}
   if(!this.over&&!this.more()&&!this.fl.length&&this.slots.every(s=>!s.o&&s.st==='idle'))this.win()}
  if(this.endFn){this.endT-=dt;if(this.endT<=0){const f=this.endFn;this.endFn=null;f()}}
 },
 lose(why){this.over=true;this.ptr=null;this.hint=null;if(why==='tray')this.jam=1;sfx.nope();this.endT=.8;
  this.endFn=()=>{if(this.arc){AP.arcade.end(false);return}sfx.lose();
   modal({title:'Tray jammed',text:`All ${this.cap} tray slots are full and no bin wants any of it. ${this.total-this.done} things were still out.`,btns:[{t:'Try again',p:1,f:()=>this.setup()},{t:'Menu',f:()=>location.hash=''}]})}},
 win(){this.over=true;this.ptr=null;this.hint=null;sfx.win();this.fxS.confetti();this.endT=.9;
  if(this.arc){const pts=90+Math.round(110*clamp(this.time/this.t0,0,1));this.endFn=()=>AP.arcade.end(true,pts);return}
  const u=this.trayUses,stars=u<=2+this.total*.08?3:u<=4+this.total*.16?2:1;const sk=this.big?'tidyStarsBig':'tidyStars';store.set(sk,Math.max(stars,store.get(sk,0)));const n=this.total;this.level++;store.set(this.lvKey,this.level);
  this.endFn=()=>modal({title:'Room tidy!',stars,text:`All ${n} things put away. ${u?u===1?'Only one took a detour through the tray.':u+' took a detour through the tray.':'Nothing needed the tray.'}`,btns:[{t:'Next level',p:1,f:()=>this.setup()},{t:'Menu',f:()=>location.hash=''}]})},
 draw(g){
  const c=this.cam,t=this.t,ox=Math.round((VX-c.x)*4)/4,oy=Math.round((VY-c.y)*4)/4;
  g.fillStyle=lin(g,0,VTOP,0,LH,'#7c86e0','#9a7fd6');g.fillRect(0,0,LW,LH);
  g.drawImage(this.room,ox,oy,WW*Z,WH*Z);
  g.save();g.translate(ox,oy);
  const x0=-ox-30,x1=-ox+LW+30,y0=-oy+VTOP-30,y1=-oy+LH+30;
  g.fillStyle='rgba(50,25,30,.22)';for(const it of this.items)if(it.born>0&&it.x>x0&&it.x<x1&&it.y>y0&&it.y<y1)ell(g,it.x+2,it.y+6,15,7.5);
  for(const it of this.items){if(it.born<=0||it.x<x0||it.x>x1||it.y<y0||it.y>y1)continue;
   drawSpr(g,it.spr,it.x,it.y,it.born<.3?Math.max(.01,back(it.born/.3)):1,it.rot+(it.wob?Math.sin(t*32)*.13*it.wob:0),it.flip,it.dim>.5)}
  if(this.hint){const h=this.hint.it,a=clamp(this.hint.t,0,1);for(const k of[0,.5]){const u=(t*1.3+k)%1;g.globalAlpha=(1-u)*a;g.strokeStyle='#fff';g.lineWidth=4;g.beginPath();g.arc(h.x,h.y,18+u*22,0,TAU);g.stroke();g.strokeStyle='#ffd23f';g.lineWidth=2;g.stroke()}
   g.globalAlpha=a;const by=h.y-34-Math.abs(Math.sin(t*5))*8;g.fillStyle='#ffd23f';g.strokeStyle=OUT;g.lineWidth=2.5;g.lineJoin='round';g.beginPath();g.moveTo(h.x,by+12);g.lineTo(h.x-10,by-3);g.lineTo(h.x-4,by-3);g.lineTo(h.x-4,by-13);g.lineTo(h.x+4,by-13);g.lineTo(h.x+4,by-3);g.lineTo(h.x+10,by-3);g.closePath();g.stroke();g.fill();g.globalAlpha=1}
  this.fx.draw(g);g.restore();
  /* header: bins and tray */
  g.fillStyle='rgba(40,20,70,.28)';rr(g,0,-20,LW,VTOP+25,18);g.fill();
  g.fillStyle=lin(g,0,0,0,VTOP,'#fff7e2','#ffe7b8');rr(g,0,-20,LW,VTOP+20,18);g.fill();g.fillStyle='rgba(255,255,255,.6)';g.fillRect(0,VTOP-4,LW,1.5);
  this.slots.forEach((s,i)=>drawBin(g,i,s,t));
  const n=this.tray.length,hot=n>=this.cap-2,pulse=.5+.5*Math.sin(t*9),jx=this.jam>0?Math.sin(t*50)*3*this.jam:0;
  g.save();g.translate(jx,0);
  g.fillStyle='rgba(120,80,20,.25)';rr(g,14,157,372,47,13);g.fill();g.fillStyle='#e9d3a4';rr(g,14,155,372,47,13);g.fill();
  for(let i=this.cap;i<SLOTS;i++){const x=SX(i);g.fillStyle='rgba(120,80,20,.3)';rr(g,x-SW/2+1,160,SW-2,39,9);g.fill();g.fillStyle='#b99a63';rr(g,x-7,177,14,11,3);g.fill();g.strokeStyle='#b99a63';g.lineWidth=2.6;g.beginPath();g.arc(x,177,4.6,Math.PI,0);g.stroke()}
  for(let i=0;i<this.cap;i++){g.fillStyle='rgba(120,80,20,.22)';rr(g,SX(i)-SW/2+1,159,SW-2,40,9);g.fill();g.fillStyle=hot&&i>=n?`rgb(255,${Math.round(222+pulse*20)},${Math.round(214+pulse*20)})`:'#fff9ea';rr(g,SX(i)-SW/2+1,160.5,SW-2,38.5,9);g.fill()}
  if(hot){g.strokeStyle=`rgba(255,59,78,${.45+pulse*.5})`;g.lineWidth=3;rr(g,14,155,372,47,13);g.stroke()}
  for(const o of this.tray)if(o.landed)drawSpr(g,o.spr,o.dx,SY,TS,0,o.src.flip);
  g.restore();
  for(const f of this.fl){const[x,y,sc,r]=this.pos(f);drawSpr(g,f.spr,x,y,sc,r,f.flip)}
  this.fxS.draw(g);
  if(this.arc&&this.time<=10&&!this.over){g.fillStyle=`rgba(255,50,50,${.09+.07*Math.sin(t*9)})`;g.fillRect(0,VTOP,LW,LH-VTOP)}
  if(this.intro>0){g.globalAlpha=clamp(this.intro*2,0,1);const s=1+Math.max(0,this.intro-1.4)*2;g.save();g.translate(LW/2,360);g.scale(s,s);label(g,'Level '+this.level,0,0,46,'#fff',OUT,9);g.restore();g.globalAlpha=1}
 },
 art(g,t){
  const sc=.62,ox=-187,oy=-152;
  if(!artBg){artBg=document.createElement('canvas');artBg.width=960;artBg.height=540;const a=artBg.getContext('2d');a.scale(3,3);a.fillStyle='#7c86e0';a.fillRect(0,0,320,180);a.drawImage(getRoom(0,1),ox,oy,WW*sc,WH*sc);
   a.fillStyle='rgba(50,25,30,.22)';for(const[k,x,y]of ARTI)ell(a,ox+x*sc+1.5,oy+y*sc+4,11,5.5)}
  g.save();g.beginPath();g.rect(0,0,320,180);g.clip();g.drawImage(artBg,0,0,320,180);
  const per=1.5,n=Math.floor(t/per),u=clamp((t-n*per)/.9,0,1),who=n%3,kinds=['duck','sock','mug'];
  ARTI.forEach(([k,x,y,r],i)=>{if(i<3&&i===who&&u>0)return;drawSpr(g,IT[k].spr[i%IT[k].spr.length],ox+x*sc,oy+y*sc,.8,r,false)});
  g.save();g.translate(64,6-BY*.52);g.scale(.52,.52);g.translate(-8,0);
  kinds.forEach((k,i)=>drawBin(g,i,{o:{t:ARTI[i][0],got:(n+i*2)%4+(i===who&&u>=1?1:0),need:5},st:'live',tm:1,sq:i===who?clamp(1-(t-n*per-.9)*5,0,1)*(u>=1?1:0):0,pop:0},t));g.restore();
  if(u>0&&u<1){const[k,x,y,r]=ARTI[who],e=smooth(u),tx=64+(BX(who)-8+BW/2)*.52,ty=14;drawSpr(g,IT[k].spr[who%IT[k].spr.length],lerp(ox+x*sc,tx,e),lerp(oy+y*sc,ty,e)-Math.sin(Math.PI*e)*16,lerp(.8,.42,e)+Math.sin(Math.PI*Math.min(1,u*2.4))*.2,r*(1-e),false)}
  g.restore();
 }
};
AP.register('tidy',Tidy,{big:true,title:'Bin There',blurb:'A bedroom buried in clutter. Tap whatever the three bins are asking for and drag to look around. Buried things stay put until you clear whatever is on top of them, and anything no bin wants waits in the tray; fill all seven slots and it jams.'});
})();
