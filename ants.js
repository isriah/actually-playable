'use strict';
/* CRUMB CREW: send colour-matched ant squads to carry a pixel mosaic away, tile by tile. */
(()=>{
const{$,LW,LH,TAU,COL,rnd,rand,clamp,lerp,smooth,shuffle,store,shade,rr,dot,ell,label,sprite,blit,sfx,FX,toast,modal,closeModal,hud,setSub,setPill,dock,dockSet}=AP;
const PAL={W:'#f4f1ea',K:'#33364a',R:'#ef4352',P:'#ff8fb3',O:'#ff8a2a',Y:'#ffcf33',G:'#4cc35b',D:'#23874a',B:'#3d8bff',S:'#9fd8ff',N:'#2c3a78',V:'#8f63f0',L:'#cdb8ff',T:'#d79a5b',C:'#7d4a2c',M:'#a9ead0',E:'#ffe6b8',A:'#9aa3b5',Q:'#35c2bd',H:'#b7e04a',J:'#b3243f',X:'#626c82',Z:'#ffc3a0'};
const THEMES=[{bg:'#ffdcae',pn:'#f0b574'},{bg:'#ffcbd6',pn:'#f29bb0'},{bg:'#c9efc4',pn:'#8ed08a'},{bg:'#c5e4ff',pn:'#8dbdf0'}];
const FRB=346,HX=200,HY=376,SLY=427,PY=464,PH=170,ROWY=[499,554,603],ROWS=[54,44,44];
const colx=i=>200+(i-2)*64;
const rowY=k=>k<3?ROWY[k]:603+(k-2)*52,rowS=k=>k<3?ROWS[k]:44;
const hx=(h,a)=>{const n=parseInt(h.slice(1),16),f=a<0?0:255,p=Math.abs(a);return'#'+[n>>16,n>>8&255,n&255].map(v=>Math.round((f-v)*p+v).toString(16).padStart(2,'0')).join('')};
const lum=h=>{const n=parseInt(h.slice(1),16);return(.299*(n>>16)+.587*(n>>8&255)+.114*(n&255))/255};

/* ---- pictures, painted with a few primitives onto a small grid ---- */
function pic(w0,h0,bg,fn,f=1){const w=Math.round(w0*f),h=Math.round(h0*f),fx=w/w0,fy=h/h0,X=v=>Math.round(v*fx),Y=v=>Math.round(v*fy);
 const a=Array.from({length:h},()=>Array(w).fill(bg));
 const k={
  r(x,y,ww,hh,c){for(let j=Math.max(0,Y(y));j<Math.min(h,Y(y+hh));j++)for(let i=Math.max(0,X(x));i<Math.min(w,X(x+ww));i++)a[j][i]=c},
  p(x,y,c){k.r(x,y,1,1,c)},
  row(y,x0,x1,c){k.r(x0,y,x1-x0+1,1,c)},
  e(cx,cy,rx,ry,c,y0=0,y1=99){for(let j=Y(y0);j<Math.min(h,Y(y1+1));j++)for(let i=0;i<w;i++){const dx=(i+.5-cx*fx)/(rx*fx),dy=(j+.5-cy*fy)/(ry*fy);if(dx*dx+dy*dy<=1)a[j][i]=c}},
  poly(pts,c){const q=pts.map(([x,y])=>[x*fx,y*fy]);for(let j=0;j<h;j++)for(let i=0;i<w;i++){const px=i+.5,py=j+.5;let ins=false;
   for(let m=0,n=q.length-1;m<q.length;n=m++){const[xa,ya]=q[m],[xb,yb]=q[n];if((ya>py)!==(yb>py)&&px<(xb-xa)*(py-ya)/(yb-ya)+xa)ins=!ins}if(ins)a[j][i]=c}},
  re(from,to,y0,y1,pr){for(let j=Y(y0);j<Math.min(h,Y(y1+1));j++)for(let i=0;i<w;i++)if(a[j][i]===from&&(!pr||pr(i,j)))a[j][i]=to},
  /* thick line; recolour by a test in picture units; copy the left half onto the right */
  ln(x0,y0,x1,y1,wd,c){const dx=x1-x0,dy=y1-y0,L=dx*dx+dy*dy||1;for(let j=0;j<h;j++)for(let i=0;i<w;i++){const px=(i+.5)/fx,py=(j+.5)/fy,u=clamp(((px-x0)*dx+(py-y0)*dy)/L,0,1);if(Math.hypot(px-x0-dx*u,py-y0-dy*u)<=wd/2)a[j][i]=c}},
  rn(from,to,pr){for(let j=0;j<h;j++)for(let i=0;i<w;i++)if(a[j][i]===from&&pr((i+.5)/fx,(j+.5)/fy))a[j][i]=to},
  mir(){for(const r of a)for(let i=0;i<w>>1;i++)r[w-1-i]=r[i]},
  ps(c,l){l.forEach(([x,y])=>k.p(x,y,c))}};
 fn(k);return{w,h,a,bg}}
const PICS=[
 f=>pic(16,14,'S',k=>{k.e(4.9,5,3.7,3.5,'R');k.e(11.1,5,3.7,3.5,'R');k.poly([[.9,6],[15.1,6],[8,13.4]],'R');k.ps('P',[[3,3],[4,3],[3,4]])},f),
 f=>pic(19,16,'M',k=>{k.e(9.5,9,7.6,6.4,'R',0,8);k.r(7,9,5,5,'E');k.e(6,5.6,1.4,1.4,'W');k.e(12,4.6,1.7,1.4,'W');k.ps('W',[[15,7],[3,7],[9,7],[9,3]]);k.ps('K',[[8,11],[10,11]]);k.r(0,14,19,2,'G');k.ps('D',[[2,14],[6,14],[13,14],[16,14]])},f),
 f=>pic(20,18,'S',k=>{k.ps('W',[[2,2],[3,2],[4,2],[3,1],[15,1],[16,1],[17,1]]);k.e(9,11.5,6.3,4,'Y');k.ps('Y',[[2,9],[3,9],[2,10]]);k.e(13.5,6,3.3,3.3,'Y');k.r(16,6,3,2,'O');k.p(14,5,'K');k.e(8,11.6,2.9,1.6,'O');k.r(0,15,20,3,'B');k.ps('W',[[1,15],[2,15],[15,16],[16,16],[7,17],[8,17],[11,15],[18,15]])},f),
 f=>pic(20,20,'E',k=>{k.e(16.5,3.5,1.8,1.8,'Y');k.r(8,4,4,10,'G');k.e(10,4.6,2,2,'G');k.r(4,6,2,5,'G');k.r(6,9,2,2,'G');k.r(14,5,2,5,'G');k.r(12,8,2,2,'G');k.r(9,5,1,8,'D');k.ps('D',[[4,7],[4,9],[15,6],[15,8],[11,6],[11,10]]);k.r(9,1,2,2,'P');k.r(5,13,10,1,'C');k.r(6,14,8,4,'O');k.r(7,15,6,1,'C');k.r(0,18,20,2,'T')},f),
 f=>pic(20,22,'N',k=>{k.ps('Y',[[2,2],[16,3],[4,9],[17,10],[1,15],[16,17],[5,19],[13,1],[2,6]]);k.e(10,18.6,2,2.8,'O');k.r(9,17,2,3,'Y');k.e(10,9.5,3.7,7.2,'W');k.re('W','R',0,5);k.r(9,8,2,2,'Q');k.r(9,12,2,1,'A');k.r(5,13,2,4,'R');k.p(6,12,'R');k.r(13,13,2,4,'R');k.p(13,12,'R')},f),
 f=>pic(24,18,'S',k=>{k.e(10.5,9.5,8,5,'V');k.re('V','L',12,20);k.r(18,8,3,2,'V');k.r(20,5,2,3,'V');k.ps('V',[[22,5],[22,4],[19,6]]);k.p(5,8,'K');k.ps('W',[[8,3],[8,2],[7,1],[9,1],[6,2],[10,2]]);k.r(0,14,24,4,'B');k.ps('W',[[1,14],[2,14],[20,15],[21,15],[6,16],[7,16],[14,17],[15,17],[22,14]])},f),
 f=>pic(20,22,'L',k=>{k.poly([[4.9,12],[15.1,12],[10,21.6]],'T');k.re('T','C',12,21,(x,y)=>(x+y)%3===0);k.e(10,9,5,3.6,'P');k.e(10,5,4,3.2,'E');k.re('E','C',0,3);k.r(9,0,2,2,'R');k.ps('W',[[7,8],[6,9],[8,5]]);k.r(0,21,20,1,'V')},f),
 f=>pic(22,20,'Q',k=>{k.poly([[4,1.9],[4,7],[9.6,7]],'A');k.poly([[18,1.9],[18,7],[12.4,7]],'A');k.e(11,12,8,6.5,'A');k.ps('P',[[5,4],[5,5],[6,5],[16,4],[16,5],[15,5]]);k.e(11,15.4,3.6,2.4,'W');k.r(6,10,2,2,'G');k.p(7,10,'K');k.p(7,11,'K');k.r(14,10,2,2,'G');k.p(14,10,'K');k.p(14,11,'K');k.r(10,13,2,1,'P');k.ps('K',[[10,15],[11,15],[9,16],[12,16],[10,6],[11,6],[10,7],[11,7],[8,6],[13,6]]);k.r(0,19,22,1,'Y')},f),
 /* from here on the pictures are drawn on a 32x28 grid: they only turn up from level 9, where boards are at full size */
 /* strawberry */ f=>pic(32,28,'M',k=>{k.e(16,12.5,10.4,7.4,'R');k.e(16,16.5,9,7.6,'R');k.poly([[7.6,19],[24.4,19],[16,27.8]],'R');k.e(9.3,13.4,1.1,2.4,'W');k.ps('Y',[[12,11],[16,12],[20,11],[23,14],[14,15],[18,15],[11,18],[21,18],[16,19],[13,22],[18,22],[16,25]]);k.poly([[16,9.6],[12,7.6],[6.5,9],[10,5.2],[8,2.4],[13.4,3.6],[16,.6],[18.6,3.6],[24,2.4],[22,5.2],[25.5,9],[20,7.6]],'G');k.ln(16,6,16,0,1.6,'D')},f),
 /* sailboat */ f=>pic(32,28,'S',k=>{k.e(27,4.5,2.8,2.8,'Y');k.e(5,5,3.4,1.5,'W');k.e(7.4,4,2.2,1.8,'W');k.poly([[15,2],[15,18.5],[4,18.5]],'W');k.poly([[17.4,4.5],[17.4,18.5],[26.5,18.5]],'R');k.rn('R','O',(x,y)=>y>13.5);k.r(15.2,1,1.8,20,'C');k.poly([[3,20],[29,20],[24.6,25.6],[7.4,25.6]],'C');k.r(5,21.4,22,1.2,'Y');k.r(0,24,32,4,'B');k.ps('W',[[2,25],[3,25],[12,26],[13,26],[14,26],[22,25],[23,25],[28,26],[29,26]])},f),
 /* sunflower */ f=>pic(30,28,'B',k=>{k.r(14,16,2,12,'D');k.e(10,23.6,4,1.7,'G');k.e(20,21.8,4,1.7,'G');for(let i=0;i<12;i++){const a=(i+.5)*Math.PI/6;k.ln(15+5*Math.cos(a),10.5+5*Math.sin(a),15+8.6*Math.cos(a),10.5+8.6*Math.sin(a),2.9,i%2?'O':'Y')}k.e(15,10.5,5.2,5.2,'C');k.e(15,10.5,2.6,2.6,'T');k.r(0,26,30,2,'G')},f),
 /* penguin */ f=>pic(30,28,'Q',k=>{k.r(0,24.6,30,3.4,'W');k.e(7.2,16,2.2,6.2,'K');k.e(15,14.5,8.2,12.2,'K');k.e(15,18.4,5.6,7.4,'W');k.e(12.3,8.6,2.8,3,'W');k.e(12.9,8.8,1,1.2,'K');k.poly([[12.6,10.6],[17.4,10.6],[15,13.6]],'O');k.e(11.4,26,3,1.2,'O');k.mir();k.r(8.4,13.6,13.2,2,'R');k.r(17.6,15,2.4,4.6,'R')},f),
 /* house */ f=>pic(32,28,'S',k=>{k.e(4.5,4.5,2.7,2.7,'Y');k.r(0,22.6,32,5.4,'G');k.r(27.4,17,1.8,7,'T');k.e(28.3,14,3.4,4.8,'D');k.r(19.6,3.4,3,7,'C');k.r(6.6,12,16.8,12,'E');k.poly([[3.4,13],[26.6,13],[15,2.8]],'R');k.r(13,16.6,4,7.4,'C');k.p(15.6,20,'Y');k.r(8,15,3.6,3.6,'B');k.r(18.4,15,3.6,3.6,'B');k.e(15,9.4,1.5,1.5,'W');k.poly([[13,24],[17,24],[20,28],[10,28]],'T');k.ps('P',[[3,24],[6,26],[23,25],[27,26]])},f),
 /* tropical fish */ f=>pic(32,26,'B',k=>{k.r(0,23,32,3,'E');k.ln(4,24,3,17,1.3,'G');k.ln(7,24,8,19.4,1.3,'G');k.ln(29,24,29.6,18,1.3,'G');k.poly([[21,12.6],[30.5,5],[28.4,12.6],[30.5,20]],'Y');k.poly([[9,7.4],[20,8],[21,2.4],[13,2.8]],'Y');k.poly([[12,17],[18,17],[19,21.6],[14.6,21]],'Y');k.e(14.4,12.6,10,6.8,'O');k.rn('O','W',x=>(x>10.6&&x<13.2)||(x>17.6&&x<20));k.e(7.8,11.2,1.7,1.7,'W');k.e(7.6,11.3,.8,.8,'K');k.ps('W',[[2,9],[3,6],[2,3],[5,2]])},f),
 /* castle */ f=>pic(32,28,'Z',k=>{k.r(0,24,32,4,'G');k.r(9,12.4,14,12,'L');for(const x of[9.6,12.6,15.6,18.6])k.r(x,10.8,1.8,2,'L');k.r(3.4,9,6.2,15.4,'A');k.r(22.4,9,6.2,15.4,'A');k.poly([[2.2,9.2],[10.8,9.2],[6.5,2.6]],'V');k.poly([[21.2,9.2],[29.8,9.2],[25.5,2.6]],'V');k.r(6.1,.4,.9,2.8,'C');k.r(25.1,.4,.9,2.8,'C');k.r(7,.4,2.6,1.6,'R');k.r(26,.4,2.6,1.6,'R');k.e(16,19,3.2,3.2,'C');k.r(12.8,19,6.4,5.4,'C');k.ps('Y',[[6,12],[6,17],[25,12],[25,17],[12,14],[19,14]]);k.poly([[13,24.4],[19,24.4],[22,28],[10,28]],'T')},f),
 /* hot-air balloon */ f=>pic(28,28,'S',k=>{k.e(5,20,4,1.6,'W');k.e(23.6,17.6,3.6,1.5,'W');k.e(4,30,10,6.4,'G');k.e(23,30.4,11,5.6,'D');k.e(14,10.6,9.6,9.4,'R');k.poly([[5.6,13.6],[22.4,13.6],[16.6,20.4],[11.4,20.4]],'R');const hw=y=>y<13.6?9.6*Math.sqrt(Math.max(.01,1-((y-10.6)/9.4)**2)):8.6-(y-13.6)*.88;k.rn('R','Y',(x,y)=>{const u=Math.abs(x-14)/hw(y);return u<.22});k.rn('R','V',(x,y)=>{const u=Math.abs(x-14)/hw(y);return u>.62&&y>2.4});k.ln(11.6,20,12.2,23.6,.9,'K');k.ln(16.4,20,15.8,23.6,.9,'K');k.r(11.6,23,4.8,3.6,'C')},f),
 /* teapot */ f=>pic(32,28,'E',k=>{k.r(0,24.6,32,3.4,'T');k.e(25.4,15.2,6,5.8,'B');k.e(25.8,15.2,3.7,3.5,'E');k.poly([[8,20],[8,14.6],[4.4,9],[1,10.4],[4,18]],'B');k.e(14.6,16.8,9,8.4,'B');k.r(9.2,24,11,1.6,'N');k.rn('B','W',(x,y)=>y>15.4&&y<18.4&&x>5.6&&x<23.6&&(x-14.6)**2/81+(y-16.8)**2/70<1);k.e(14.6,9.2,5.4,1.9,'N');k.e(14.6,6.6,1.7,1.7,'Y');k.ps('R',[[9,16],[13,16],[17,16],[21,16]]);k.ln(3,7,4,4.4,1,'A');k.ln(4,4.4,3,1.6,1,'A')},f),
 /* crab */ f=>pic(32,26,'Q',k=>{k.r(0,21.6,32,4.4,'E');k.ln(8,15,4.6,10.6,1.9,'R');k.e(5.4,6.6,4.2,4,'R');k.poly([[5.4,7.4],[3.4,1],[7.4,1]],'Q');k.ln(8.4,18,3,18.6,1.5,'O');k.ln(9,19.6,3.4,22.4,1.5,'O');k.ln(10.6,20.6,6.6,24.8,1.5,'O');k.e(16,16,9.6,5.8,'R');k.ln(12.8,11,12.4,7.8,1.2,'R');k.e(12.2,6.4,1.9,1.9,'W');k.e(12.6,6.6,.9,1,'K');k.ln(12.6,17,16,18.6,1.1,'K');k.e(10.4,16.4,1.3,.9,'O');k.mir()},f),
 /* steam train */ f=>pic(32,26,'S',k=>{k.r(0,23.4,32,2.6,'T');k.r(0,22.6,32,1,'C');k.e(9.6,2.6,2.6,1.8,'W');k.e(14.6,1.8,3.2,1.6,'W');k.r(6.4,4.6,3.4,6.4,'K');k.r(5.6,4.4,5,1.4,'K');k.r(3.4,9.6,17.6,7.6,'G');k.e(3.8,13.4,1.6,3.8,'D');k.rn('G','D',x=>(x>10.8&&x<12)||(x>16&&x<17.2));k.e(14,9.4,1.9,2,'Y');k.r(20,4.4,9,13,'R');k.r(18.8,3,11.4,1.9,'K');k.r(22,6.6,5,4.4,'E');k.r(3,17,26.4,2,'X');k.poly([[3.4,18],[3.4,22.6],[0,22.6]],'O');for(const x of[7.4,14]){k.e(x,20,2.9,2.8,'K');k.e(x,20,1.2,1.2,'A')}k.e(24.4,19,3.7,3.7,'K');k.e(24.4,19,1.6,1.6,'A')},f),
 /* ringed planet */ f=>pic(32,28,'N',k=>{const u=(x,y)=>{const X=(x-16)*.94+(y-14)*-.34,Y=(x-16)*.34+(y-14)*.94;return[X,Y]},ring=(x,y)=>{const[X,Y]=u(x,y),d=(X/15)**2+(Y/4.6)**2;return d<=1&&(X/11)**2+(Y/2.6)**2>=1};k.ps('W',[[3,3],[8,1],[27,2],[29,23],[4,24],[12,26],[22,26],[1,11],[30,12]]);k.rn('N','L',ring);k.e(16,14,8.4,8.4,'O');k.rn('O','T',(x,y)=>{const Y=u(x,y)[1];return(Y>-5.4&&Y<-3.2)||(Y>4.4&&Y<6.4)});k.rn('O','Y',(x,y)=>{const Y=u(x,y)[1];return Y>-1&&Y<1.4});for(const c of['O','T','Y'])k.rn(c,'L',(x,y)=>ring(x,y)&&u(x,y)[1]>0);k.e(5,6.4,2.2,2.2,'M')},f),
 /* cupcake */ f=>pic(28,28,'M',k=>{k.poly([[5.4,16],[22.6,16],[20,27],[8,27]],'V');k.rn('V','L',x=>Math.floor(x+1)%4<2);k.e(14,15.4,10.4,3.2,'P');k.e(14,11.6,7.8,3.3,'P');k.e(14,8,5,3,'P');k.e(14,4.2,2.3,2.3,'R');k.ln(14.4,2.4,17,.4,1,'D');k.ps('Y',[[8,14],[16,10],[13,7]]);k.ps('B',[[12,12],[20,15],[17,7]]);k.ps('W',[[10,10],[15,15],[19,12],[5,15]])},f),
 /* butterfly */ f=>pic(32,28,'S',k=>{k.e(8.4,9.2,7.8,7.8,'K');k.e(10,20,6,6.6,'K');k.e(8.4,9.2,6.4,6.4,'O');k.e(10,20,4.6,5.2,'V');k.poly([[9,9],[16,11],[16,18],[11,17]],'K');k.e(7.6,8.4,2.8,2.8,'Y');k.e(9.6,20.6,2,2.2,'P');k.ps('W',[[2,5],[4,14],[6,25]]);k.e(16,15,1.7,9.4,'C');k.ln(15.4,6.4,12.6,1.4,.9,'C');k.mir()},f),
 /* bee */ f=>pic(32,26,'M',k=>{k.e(12.6,6.4,3,5.4,'W');k.e(20.4,6.4,3,5.4,'W');k.poly([[25,12],[25,17],[29.6,14.5]],'K');k.e(16.6,14.5,9.8,6.2,'Y');k.rn('Y','K',x=>(x>13.4&&x<16)||(x>18.6&&x<21.2)||x>23.8);k.e(7,13.6,4.4,4.4,'Y');k.e(5.6,12.8,1,1.3,'K');k.ln(6,9.6,3.6,6.4,.9,'K');k.ln(8.4,9.4,8.4,5.4,.9,'K');k.p(3.2,5.4,'K');k.p(4,16,'R');k.r(0,23.4,32,2.6,'G');for(const[x,c]of[[4,'P'],[14,'V'],[26,'P']]){k.e(x,23,2,1.8,c);k.p(x-.5,22.5,'O')}},f),
 /* robot */ f=>pic(28,28,'M',k=>{k.ln(14,4,14,1.6,1.2,'B');k.e(14,1.6,1.5,1.5,'R');k.r(7,3.8,14,9,'A');k.r(5.4,6.4,1.8,3.6,'B');k.r(20.8,6.4,1.8,3.6,'B');k.e(10.6,7.4,2,2,'Q');k.e(17.4,7.4,2,2,'Q');k.p(10.2,7,'K');k.p(17,7,'K');k.r(10,10.6,8,1.2,'K');k.r(12,12.6,4,1.4,'B');k.r(6.4,13.8,15.2,8.6,'A');k.r(8.6,15.4,10.8,5,'N');k.ps('R',[[10,17]]);k.ps('Y',[[13,17]]);k.ps('G',[[16,17]]);k.ln(5.4,15.4,3,20,2.2,'B');k.ln(22.6,15.4,25,20,2.2,'B');k.e(2.8,21.2,1.8,1.6,'O');k.e(25.2,21.2,1.8,1.6,'O');k.r(8.6,22.4,3.4,3.4,'B');k.r(16,22.4,3.4,3.4,'B');k.r(7.4,25.4,5,2,'K');k.r(15.6,25.4,5,2,'K')},f),
 /* pizza slice */ f=>pic(30,28,'Q',k=>{k.poly([[2.6,6],[27.4,6],[15,27.6]],'Y');k.e(15,5.2,13.6,3.2,'T');k.rn('T','C',(x,y)=>y<3.4);k.e(10,11.4,2.6,2.5,'R');k.e(19.4,11,2.6,2.5,'R');k.e(15,18,2.5,2.4,'R');k.ps('K',[[14,9],[12,15],[18,15],[15,22]]);k.ps('G',[[6,9],[15,12],[22,9],[13,21],[17,14]])},f),
 /* umbrella */ f=>pic(30,28,'A',k=>{k.ln(15,10,15,24,1.5,'C');k.ln(15,24.4,18.6,25.6,1.5,'C');k.ln(19,25,19,22.8,1.5,'C');k.e(15,14.4,13.2,11.8,'R',0,13);const s=(x,y)=>(x-15)/Math.sqrt(Math.max(.01,1-((y-14.4)/11.8)**2));k.rn('R','Y',(x,y)=>{const u=Math.abs(s(x,y));return u>4&&u<8.8});for(const x of[4.2,10.9,19.1,25.8])k.e(x,14.4,2.5,1.5,'A');k.r(14.3,.8,1.4,2.4,'C');for(const[x,y]of[[3,18],[8,21],[12,18],[21,19],[26,17],[24,23],[5,25],[11,25],[28,4],[2,4],[6,2]])k.ln(x,y,x-.7,y+1.8,1,'B')},f),
 /* elephant */ f=>pic(32,26,'E',k=>{k.r(0,22.6,32,3.4,'G');k.e(20,12.6,10,7.6,'A');k.r(12.6,15,4.4,8.4,'A');k.r(24,15,4.4,8.4,'A');k.ln(29.4,11,31,17,1,'K');k.e(8.4,9.6,6.2,6,'A');k.ln(4.4,11,3.4,19,3,'A');k.ln(3.4,19,6.4,20,2.4,'A');k.e(13,9.8,4,5.2,'K');k.e(13.2,10,2.5,3.6,'P');k.e(6.4,8.2,.9,1.1,'K');k.ln(7,14,8.6,17,1.4,'W');k.r(12.6,22,4.4,1.2,'W');k.r(24,22,4.4,1.2,'W')},f),
 /* frog */ f=>pic(32,26,'B',k=>{k.e(16,24,15.4,2.8,'Q');k.e(6.4,19.4,4,4.2,'G');k.e(16,15.4,10.6,7.8,'G');k.e(9.4,6.8,4.1,4.1,'G');k.e(9.4,6.6,2.7,2.7,'W');k.e(9.8,6.8,1.3,1.5,'K');k.e(16,19.6,6.6,3.8,'H');k.ln(9,14,12.4,15.8,1.1,'K');k.ln(12.4,15.8,16,16.2,1.1,'K');k.e(8,15.8,1.4,1,'P');k.p(14.4,11.4,'K');k.e(8.4,23.2,3.2,1.1,'H');k.mir();k.e(28,20.6,2,1.4,'P');k.p(27.6,20.2,'Y')},f),
 /* owl */ f=>pic(30,28,'V',k=>{k.e(26,4.4,2.6,2.6,'Y');k.ps('W',[[3,3],[2,11],[27,12],[5,17]]);k.r(0,24.6,30,1.9,'T');k.e(15,14.6,8.4,10.4,'C');k.poly([[7,10],[7.6,2],[13,6]],'C');k.poly([[23,10],[22.4,2],[17,6]],'C');k.e(15,18.6,5.4,5.8,'E');k.rn('E','T',(x,y)=>Math.floor(y)%3===0&&(Math.floor(x)+Math.floor(y/3))%2===0);k.e(11.4,10,3.4,3.4,'W');k.e(18.6,10,3.4,3.4,'W');k.e(11.9,10.2,1.6,1.7,'K');k.e(18.1,10.2,1.6,1.7,'K');k.poly([[13.4,11.6],[16.6,11.6],[15,15]],'O');k.r(11,23.6,2.8,1.8,'O');k.r(16.2,23.6,2.8,1.8,'O')},f),
 /* cherries */ f=>pic(30,28,'Y',k=>{k.ln(9,15,18.6,3,1.4,'D');k.ln(21.4,16,18.6,3,1.4,'D');k.e(24,4.4,5,2.4,'G');k.ln(19.4,4,27.4,4.6,.8,'D');k.e(8.6,19.6,6.6,6.6,'R');k.e(21.8,20.4,6.4,6.4,'J');k.e(6.2,17,1.5,1.7,'W');k.e(19.6,17.8,1.5,1.7,'P')},f),
 /* snowman */ f=>pic(28,28,'Q',k=>{k.r(0,24.4,28,3.6,'L');k.e(14,20.4,7.4,6.2,'W');k.e(14,10.6,5.2,5,'W');k.ln(7.6,18,2.4,13.4,1.1,'C');k.ln(20.4,18,25.6,13.4,1.1,'C');k.r(9.2,5,9.6,1.6,'K');k.r(10.8,.8,6.4,4.6,'K');k.r(10.8,3.4,6.4,1.2,'R');k.p(11.6,9,'K');k.p(15.6,9,'K');k.poly([[13.4,10.4],[13.4,12.4],[19,11.8]],'O');k.r(9.4,14.2,9.2,2,'R');k.r(16.4,15.6,2.2,4,'R');k.ps('K',[[13.4,18],[13.4,21]]);k.ps('W',[[3,4],[6,9],[23,3],[25,9],[2,19],[24,18],[7,1],[21,7]])},f),
 /* turtle */ f=>pic(32,24,'E',k=>{k.r(0,21,32,3,'T');k.r(6,15,4.4,6.6,'H');k.r(17.6,15,4.4,6.6,'H');k.poly([[1,17.4],[5,14],[6,17.4]],'H');k.ln(23,15.6,27,11.6,3.8,'H');k.e(27.6,10,3.4,3,'H');k.p(28.4,9,'K');k.e(14,15.6,10.6,11.4,'D',0,15);k.r(3.6,15.4,20.8,1.9,'G');k.e(14,9.2,2.8,2.6,'H');k.e(8.2,12.2,2,1.9,'H');k.e(19.8,12.2,2,1.9,'H');k.e(14,14,1.8,.9,'H');k.e(5,3.6,2.4,2.4,'O')},f),
 /* octopus */ f=>pic(32,28,'S',k=>{k.r(0,25.4,32,2.6,'E');for(const p of[[[12,16],[6,17],[2.6,13.6]],[[12,18],[6,21.4],[2,20]],[[13,19],[9,24],[5,25]],[[14.6,18],[13.6,23.4],[11.4,25.6]]])for(let i=0;i<2;i++)k.ln(...p[i],...p[i+1],2.5-i*.5,'V');k.ps('P',[[5,15],[5,20],[9,21],[8,23],[13,22]]);k.e(16,10.4,8.6,9.2,'V');k.e(12.4,11,2.4,2.6,'W');k.e(12.9,11.4,1.2,1.4,'K');k.ln(14,15.4,16,16.2,1,'K');k.e(9.6,14.4,1.2,.9,'P');k.e(12.4,4.8,1.5,1,'W');k.mir();k.ps('B',[[3,3],[2,7],[28,5],[29,10],[27,1]])},f),
 /* avocado */ f=>pic(26,28,'P',k=>{const b=(d,c)=>{k.e(13,18,10.4-d,9.6-d,c);k.e(13,9.6,6.4-d,8.8-d,c);k.poly([[6.7+d,9.6],[19.3-d,9.6],[22.9-d,16],[3.1+d,16]],c)};b(0,'D');b(1.5,'H');b(3,'E');k.e(13,18.4,4.8,4.8,'C');k.e(11.4,16.6,1.3,1.3,'T')},f),
 /* watermelon slice */ f=>pic(32,24,'E',k=>{k.e(16,5,14.8,17,'D',5,24);k.e(16,5,13.2,15.2,'H',5,24);k.e(16,5,11.8,13.6,'R',5,24);k.ps('K',[[8,8],[13,7],[18,7],[23,8],[10,12],[15,11],[20,12],[13,15],[18,15]]);},f),
 /* palm island */ f=>pic(32,28,'O',k=>{k.e(24.4,15,5.4,5.4,'Y');k.r(0,18.6,32,9.4,'B');for(const[x,y,w]of[[21,20,7],[22.4,22.4,4.4],[23,25,3]])k.r(x,y,w,1,'Y');k.e(11,24,9.6,3.4,'E');k.ln(11,23,12.4,15,1.9,'C');k.ln(12.4,15,11.4,8,1.7,'C');for(const[x1,y1,x2,y2]of[[6,4.6,2,8.6],[8,2.4,3.6,2.6],[13,2.4,17,1.6],[16,4.6,20.4,8],[15,8,17,12.4],[7.6,8.4,5.4,12.6]]){k.ln(11.4,7,x1,y1,2,'G');k.ln(x1,y1,x2,y2,1.5,'D')}k.e(10.6,8.8,1.2,1.2,'K');k.e(13,9,1.2,1.2,'K');k.ps('W',[[1,21],[2,21],[27,27],[28,27]])},f),
 /* lighthouse */ f=>pic(28,28,'N',k=>{k.poly([[13,5.6],[0,1.4],[0,10.6]],'E');k.poly([[15,5.6],[28,1.4],[28,10.6]],'E');k.ps('W',[[7,14],[3,17],[23,13],[25,18],[9,0],[20,0]]);k.r(0,23.4,28,4.6,'B');k.e(14,25.6,9.6,3,'T');k.poly([[10.8,8],[17.2,8],[19.4,24],[8.6,24]],'W');k.rn('W','R',(x,y)=>x>8&&x<20&&((y>=11&&y<14.4)||(y>=18&&y<21.4)));k.r(11.4,3.8,5.2,4.4,'Y');k.r(10,7.6,8,1.4,'C');k.poly([[10.4,4],[17.6,4],[14,.2]],'R');k.r(12.8,21.6,2.4,2.8,'C');k.ps('S',[[2,25],[3,25],[24,26],[25,26]])},f),
 /* snail */ f=>pic(32,26,'Q',k=>{k.r(0,23,32,3,'G');k.e(16,21.4,13.6,2.4,'H');k.ln(5,20,5,12.6,4,'H');k.e(5,11.4,3.2,2.8,'H');k.ln(3.6,9.4,2.6,5,1,'H');k.ln(6.4,9.4,7.6,5,1,'H');k.r(1.2,3,2.4,2.4,'K');k.r(6.6,3,2.4,2.4,'K');k.ln(3,12.4,5,13,.9,'R');k.e(18.6,12,9.4,9.4,'O');k.rn('O','C',(x,y)=>{const X=x-18.6,Y=y-12,r=Math.hypot(X,Y),q=((r/3.4-Math.atan2(Y,X)/6.2832)%1+1)%1;return q<.38});k.ps('D',[[1,22],[29,22],[30,21]])},f),
 /* guitar */ f=>pic(24,28,'Q',k=>{k.e(12,21,8.4,6.6,'O');k.e(12,14,6.2,4.8,'O');k.poly([[6.4,15],[17.6,15],[19,19],[5,19]],'O');k.e(12,21.2,7,5.2,'Y');k.e(12,14.4,4.8,3.6,'Y');k.poly([[7.6,15],[16.4,15],[17.8,19],[6.2,19]],'Y');k.e(12,17.4,2.6,2.6,'K');k.r(10.9,3,2.2,13,'C');k.r(9.8,0,4.4,4,'R');k.ps('W',[[8.6,.4],[8.6,2.4],[14.4,.4],[14.4,2.4]]);k.r(9,22.8,6,1.4,'C');k.ps('W',[[11.4,6],[11.4,9],[11.4,12]])},f),
 /* pineapple */ f=>pic(26,28,'P',k=>{k.e(13,18.4,7.6,9.2,'Y');k.rn('Y','O',(x,y)=>{const m=v=>((v%4)+4)%4;return m(x+y)<1.05||m(x-y)<1.05});k.poly([[13,11.4],[7,9.6],[9.6,7.4],[4.6,4.6],[10.4,5],[10,1],[13,3.4],[16,1],[15.6,5],[21.4,4.6],[16.4,7.4],[19,9.6]],'G');k.poly([[13,11.4],[10.8,7.6],[13,2.6],[15.2,7.6]],'D')},f)
];

/* ---- sprites ---- */
const TS={},AS={};
function tileSpr(c,cs){const k=c+cs;return TS[k]||(TS[k]=sprite(cs,cs,0,0,g=>{
 g.fillStyle=shade(c,-.24);g.fillRect(0,0,cs,cs);
 const gr=g.createLinearGradient(0,0,cs,cs);gr.addColorStop(0,shade(c,.14));gr.addColorStop(1,shade(c,-.07));g.fillStyle=gr;g.fillRect(0,0,cs-1.1,cs-1.1);
 g.fillStyle=shade(c,.42);g.fillRect(0,0,cs-1.1,1);g.fillRect(0,0,1,cs-1.1)},4))}
function antSpr(c,f){const k=c+f;return AS[k]||(AS[k]=sprite(24,20,12,10,g=>{
 const dk=shade(c,-.62),body=lum(c)>.6?shade(c,-.16):lum(c)<.3?shade(c,.12):c;
 g.fillStyle='rgba(30,25,45,.2)';ell(g,0,1.8,7.6,3.8);
 g.strokeStyle=dk;g.lineWidth=1.15;g.lineCap=g.lineJoin='round';
 [[-1.7,-.55],[0,0],[1.7,.55]].forEach(([lx,a],n)=>{for(const sd of[-1,1]){const sw=(f?1:-1)*(n===1?-1:1)*sd*.42,q=a+sw;
  g.beginPath();g.moveTo(lx,sd*1.2);g.lineTo(lx+Math.sin(q)*2.6,sd*4.3);g.lineTo(lx+Math.sin(q)*4.6+.5,sd*6.8);g.stroke()}});
 g.beginPath();g.moveTo(5,-1);g.quadraticCurveTo(7.6,-2.2,8.8,-4.4+f);g.moveTo(5,1);g.quadraticCurveTo(7.6,2.2,8.8,4.4-f);g.stroke();
 g.fillStyle=dk;ell(g,-4.7,0,4.4,3.4);dot(g,-.2,0,2.6);dot(g,3.9,0,3);
 g.fillStyle=body;ell(g,-4.7,0,3.5,2.5);dot(g,-.2,0,1.75);dot(g,3.9,0,2.15);
 g.fillStyle=shade(body,.45);ell(g,-5.4,-.9,1.7,.8);dot(g,3.5,-.8,.75);
 g.fillStyle=dk;dot(g,5.1,-1.25,.55);dot(g,5.1,1.25,.55)}))}
function block(g,x,y,s,c,txt,o={}){const h=s/2,r=s*.24,d=s*.1;
 g.save();g.translate(x,y);if(o.rot)g.rotate(o.rot);if(o.sx)g.scale(o.sx,o.sy||o.sx);
 g.fillStyle='rgba(30,25,50,.22)';rr(g,-h+1,-h+d+2.5,s,s,r);g.fill();
 g.fillStyle=shade(c,-.36);rr(g,-h,-h+d,s,s,r);g.fill();
 const gr=g.createLinearGradient(0,-h,0,h);gr.addColorStop(0,shade(c,.18));gr.addColorStop(1,shade(c,-.07));g.fillStyle=gr;rr(g,-h,-h,s,s,r);g.fill();
 g.fillStyle='rgba(255,255,255,.3)';rr(g,-h+s*.1,-h+s*.07,s*.8,s*.19,s*.09);g.fill();
 if(o.check){g.fillStyle='rgba(255,255,255,.13)';const q=s/4;g.save();rr(g,-h,-h,s,s,r);g.clip();for(let j=0;j<4;j++)for(let i=0;i<4;i++)if((i+j)%2)g.fillRect(-h+i*q,-h+j*q,q,q);g.restore()}
 if(txt!=null){const light=lum(c)>.7;label(g,txt,0,s*.07,s*(String(txt).length>2?.42:.5),light?shade(c,-.7):'#fff',shade(c,-.62),light?0:Math.max(2.5,s*.09))}
 if(o.dim>0){g.globalAlpha=o.dim*.45;g.fillStyle=o.dimc;rr(g,-h-1,-h-1,s+2,s+d+2,r);g.fill();g.globalAlpha=1}
 if(o.flash>0){g.globalAlpha=o.flash;g.fillStyle='#fff';rr(g,-h,-h,s,s,r);g.fill();g.globalAlpha=1}
 g.restore()}
function hand(g,x,y,press){g.save();g.translate(x+3,y+4+press*3);g.rotate(-.4);g.translate(0,17);g.scale(1.15-press*.1,1.15-press*.1);
 g.lineJoin='round';g.beginPath();g.moveTo(-3.6,0);g.lineTo(-3.6,-15);g.quadraticCurveTo(0,-19.5,3.6,-15);g.lineTo(3.6,-4);g.quadraticCurveTo(13.5,-5,13.5,3);g.lineTo(12.5,12);g.quadraticCurveTo(10,19.5,2,19.5);g.lineTo(-3,19.5);g.quadraticCurveTo(-10,17,-11.5,8);g.quadraticCurveTo(-12.5,1.5,-7,3.5);g.lineTo(-3.6,6.5);g.closePath();
 g.strokeStyle='#2b1d3a';g.lineWidth=3.2;g.stroke();g.fillStyle='#fff';g.fill();g.restore()}
function nest(g,x,y,k=1){g.save();g.translate(x,y);g.scale(k,k);
 g.fillStyle='rgba(70,45,30,.2)';ell(g,0,5,31,13);
 const gr=g.createLinearGradient(0,-12,0,12);gr.addColorStop(0,'#d9a468');gr.addColorStop(1,'#a8713f');g.fillStyle=gr;ell(g,0,0,28,12.5);
 g.fillStyle='rgba(255,255,255,.22)';ell(g,-6,-6.5,13,3.2);
 g.fillStyle='#7b4d29';ell(g,0,-.5,17.5,7.8);g.fillStyle='#2a1a26';ell(g,0,.6,15,6.2);
 g.fillStyle='rgba(255,255,255,.1)';ell(g,0,3.6,10,2);
 g.fillStyle='#8d5c33';dot(g,-22,4,2);dot(g,21,-3,1.6);dot(g,24,5,1.3);g.fillStyle='#e6b983';dot(g,-19,-4,1.4);dot(g,15,8,1.5);
 g.restore()}
function drawAnt(g,x,y,ang,c,fr,sc,carry,fly,t){g.save();g.translate(x,y);g.rotate(ang);if(sc!==1)g.scale(sc,sc);
 blit(g,antSpr(c,fr),0,0);
 if(fly){const fl=Math.sin(t*46)*1.4;g.fillStyle='rgba(255,255,255,.75)';g.strokeStyle='rgba(60,60,90,.35)';g.lineWidth=.6;
  for(const sd of[-1,1]){g.beginPath();g.ellipse(-2.5,sd*(4.5+fl),5.2,2.3,sd*.5,0,TAU);g.fill();g.stroke()}}
 if(carry){const s=tileSpr(c,8);g.fillStyle='rgba(30,25,45,.25)';g.fillRect(3.6,-3.6,9,9);g.drawImage(s.c,3,-4.6,8.6,8.6)}
 g.restore()}
const ICON={wing:'<path d="M12 20c-1-6-4-9-9-10 0-4 3-6 6-5 2 .6 3 2.6 3 5 0-2.400 1-4.400 3-5 3-1 6 1 6 5-5 1-8 4-9 10z" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/>',
 slot:'<rect x="4" y="4" width="16" height="16" rx="4.5" fill="none" stroke="currentColor" stroke-width="2.5" stroke-dasharray="4 3"/><path d="M12 8.5v7M8.5 12h7" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/>'};

const NOFX={add(){},puff(){},burst(){},text(){},ring(){},confetti(){},update(){},draw(){}},NOSF=new Proxy({},{get:()=>()=>{}});
const Ants={
 say(m){if(!this.sim)toast(m)},
 bestLine(){const s=store.get('antsStars'+(AP.big&&AP.big()?'Big':''),{});let n=0;for(const k in s)n+=s[k];return n?'Stars '+n:''},
 begin(arc){this.arc=arc||null;this.big=!arc&&!!(AP.big&&AP.big());this.lk=AP.lvKey?AP.lvKey('ants'):'antsLevel';this.level=arc?arc.level:store.get(this.lk,1);
  if(arc)this.pi=rnd(0,Math.min(7,1+Math.floor(arc.level/2)));this.setup()},
 /* the fixed part of a level: dials, picture, palette. Big boards draw the same picture about 1.6 times finer. */
 base(L,arc,pi,big){
  const D=arc?Math.min(Math.round(1+(L-1)*1.5),14):L,dl=this.dials(D);if(big){dl.div*=2;dl.parks=Math.max(0,dl.parks-1)}
  const p0=PICS[pi](),tg0=clamp(16+2*(D-1),16,arc?24:32),tg=big?Math.round(tg0*1.6):tg0,sf=Math.max(1,Math.min(tg/Math.max(p0.w,p0.h),(big?50:33)/p0.w,(big?44:29)/p0.h)),P=PICS[pi](sf);if(!arc&&Math.floor((L-1)/PICS.length)%2)P.a.forEach(r=>r.reverse());
  const W=P.w,H=P.h,cs=Math.min(18,Math.floor(Math.min(304/W,268/H))),pal=[],ix={},t=new Int8Array(W*H);
  /* any colour covering more than dl.share of the picture is split into shades, stacked bottom to top */
  const st={};P.a.forEach((row,y)=>row.forEach(ch=>{const q=st[ch]||(st[ch]={n:0,y0:y,y1:y});q.n++;q.y1=y}));
  for(const ch in st){const q=st[ch];q.nb=clamp(Math.ceil(q.n/(W*H)/dl.share-.001),1,4);if(q.y1-q.y0+1<q.nb*2)q.nb=1}
  P.a.forEach((row,y)=>row.forEach((ch,x)=>{const q=st[ch],bd=q.nb>1?Math.min(q.nb-1,Math.floor((y-q.y0)*q.nb/(q.y1-q.y0+1))):-1,k=bd<0?ch:ch+bd;
   if(ix[k]==null){ix[k]=pal.length;pal.push(bd<0?PAL[ch]:hx(PAL[ch],lum(PAL[ch])>.8?-bd*.12:lerp(D>8?.5:.36,D>8?-.36:-.3,bd/(q.nb-1))))}t[y*W+x]=ix[k]}));
  return Object.assign(Object.create(Ants),{level:L,arc,pi,big,dl,W,H,cs,gx:Math.round((LW-W*cs)/2),gy:FRB-8-H*cs,pal,t,maxN:big?96:58,bl:null,best:null,plan:null})},
 /* levels are built by a job that can run a few milliseconds at a time, so the next one is ready before it is needed */
 jkey(L,arc,pi,big){return(big?'B':'S')+(arc?'A'+pi+'.':'')+L},
 job(L,arc,pi,big){const k=this.jkey(L,arc,pi,big),J=this.jobs||(this.jobs={});if(!J[k]){const C=this.base(L,arc,pi,big);J[k]={key:k,C,it:C.build(),done:false}}return J[k]},
 drive(j,ms){const t0=performance.now();while(!j.done&&performance.now()-t0<ms)if(j.it.next().done)j.done=true},
 finish(j){const C=j.C;while(!j.done&&!C.bl)if(j.it.next().done)j.done=true;
  if(!j.done){C.plan=C.best?{cols:C.best.c,info:C.best.r}:{cols:C.deal(C.bl,0),info:{ok:true,parks:0,peak:1}};j.done=true}return C},
 prep(L,big){const j=this.job(L,null,(L-1)%PICS.length,big);this.drive(j,1e9);return j},
 copy(c0){const mp=new Map(),cols=c0.map(c=>c.map(b=>{const o=Object.assign({},b);mp.set(b,o);return o}));cols.flat().forEach(o=>{if(o.link)o.link=mp.get(o.link)});return cols},
 setup(){
  const L=this.level,big=this.big=!this.arc&&!!(AP.big&&AP.big());
  if(!this.arc)this.pi=(L-1)%PICS.length;
  const j=this.job(L,this.arc,this.pi,big);this.drive(j,60);const C=this.finish(j),dl=this.dl=C.dl;
  const W=this.W=C.W,H=this.H=C.H,cs=this.cs=C.cs;this.gx=C.gx;this.gy=C.gy;this.pal=C.pal;this.t=Int8Array.from(C.t);this.cols=this.copy(C.plan.cols);this.info=C.plan.info;
  this.next=this.arc?null:this.job(L+1,null,L%PICS.length,big);for(const k in this.jobs)if(k!==j.key&&(!this.next||k!==this.next.key))delete this.jobs[k];
  this.cl=new Uint8Array(W*H);this.left=this.total=W*H;this.dist=new Int16Array(W*H);this.par=new Int16Array(W*H);this.cand=[];this.dirty=true;
  this.ants=[];this.slots=[null,null,null,null,null,null];this.slotsN=dl.slots;
  Object.assign(this,{over:false,winT:0,tm:0,idle:0,hint:null,intro:1.5,shake:0,combo:0,comboT:0,sndT:0,waits:0,used:0,stuckT:0,told:false});
  this.uses={wing:1,slot:1};this.fx=new FX();this.fxS=new FX();this.sf=sfx;this.sim=false;
  /* the mosaic is kept on its own canvas and tiles are erased from it as they are carried off */
  const q=3,mc=this.mos=document.createElement('canvas');mc.width=W*cs*q;mc.height=H*cs*q;const mg=this.mg=mc.getContext('2d');
  for(let i=0;i<this.t.length;i++)mg.drawImage(tileSpr(this.pal[this.t[i]],cs).c,(i%W)*cs*q,Math.floor(i/W)*cs*q,cs*q,cs*q);
  const th=this.theme=THEMES[(this.arc?this.pi:L-1)%THEMES.length];
  this.bgS=sprite(LW,LH,0,0,g=>{g.fillStyle=th.bg;g.fillRect(0,0,LW,LH);
   g.fillStyle='rgba(255,255,255,.3)';for(let y=0,j=0;y<LH+20;y+=22,j++)for(let x=(j%2)*13;x<LW+10;x+=26)dot(g,x,y,2.2);
   const v=g.createLinearGradient(0,0,0,LH);v.addColorStop(0,'rgba(255,255,255,.28)');v.addColorStop(.5,'rgba(255,255,255,0)');v.addColorStop(1,shade(th.pn,-.1));g.globalAlpha=.5;g.fillStyle=v;g.fillRect(0,0,LW,LH);g.globalAlpha=1},2);
  hud('Crumb Crew','','0%');
  dock([{id:'wing',label:'Wings',icon:ICON.wing,n:1,fn:()=>this.wings(),aria:'Give a stuck squad wings so it can reach buried tiles'},{id:'slot',label:'Slot',icon:ICON.slot,n:1,fn:()=>this.slot6(),aria:'Open one extra squad slot'}]);
  if(L===1&&!this.arc)this.say('Tap a block to send that many ants');
 },
 /* flood from the bottom edge through cells that pass ok(i) */
 bfs(ok){const W=this.W,H=this.H,seen=new Uint8Array(W*H),q=[];
  for(let x=0;x<W;x++){const i=(H-1)*W+x;if(ok(i)){seen[i]=1;q.push(i)}}
  for(let h=0;h<q.length;h++){const i=q[h],x=i%W,y=(i-x)/W;
   for(const j of[x>0?i-1:-1,x<W-1?i+1:-1,y>0?i-W:-1,y<H-1?i+W:-1])if(j>=0&&!seen[j]&&ok(j)){seen[j]=1;q.push(j)}}
  return q},
 /* difficulty dials for an effective level E */
 dials(E){return{
  slots:E<12?5:4,                                    /* room for mistakes */
  parks:E<12?[0,0,0,1,2,2,3,3,3,4,4,4][E]:Math.min(5,2+Math.floor((E-12)/3)), /* how many blocks the solver must park, with nothing to grab yet, to dig out the one it needs; eases off when a slot is taken away */
  share:E<3?1:E<6?.3:E<12?.22:.16,                   /* a colour covering more of the picture than this is split into shades */
  sticky:clamp((E-2)*.04,0,.6),                      /* chance the next block lands on the same stack as the last */
  hid:E<3?0:clamp(.06+E*.025,0,.55),                 /* share of buried blocks shown as "?" */
  chains:E<4?0:E<9?1:2,                               /* roped pairs */
  div:7+Math.min(E,20)*.6}},                         /* more, smaller blocks */
 /* build a block order that is known to clear the picture, then deal it into five stacks.
    Dealt strictly in order the level is solvable one block at a time; shuffled deals are only kept
    if a scripted solver beats them on the real rules. */
 *build(){
  const g=Int8Array.from(this.t),nc=this.pal.length,order=[];let left=g.length;
  while(left>0){const opts=[];for(let c=0;c<nc;c++){const f=this.bfs(i=>g[i]<0||g[i]===c).filter(i=>g[i]===c);if(f.length)opts.push([c,f])}
   const[c,f]=opts[rnd(0,opts.length-1)];f.forEach(i=>g[i]=-1);left-=f.length;order.push([c,f.length])}
  const dl=this.dl,maxB=clamp(Math.round(g.length/dl.div),20,this.maxN),bl=[];let gid=0;
  for(const[c,n0]of order){let n=n0;gid++;
   while(n>maxB){let k=rnd(Math.ceil(maxB*.5),maxB);if(n-k<5)k=n-5;bl.push({c,n:k,grp:gid,lk:-1});n-=k}
   bl.push({c,n,grp:gid,lk:-1})}
  let nch=dl.chains;
  for(const i of shuffle(bl.map((_,i)=>i))){if(!nch)break;const a=bl[i],b=bl[i+1];if(b&&a.grp===b.grp&&a.lk<0&&b.lk<0){a.lk=i+1;b.lk=i;nch--}}
  this.bl=bl;yield;
  /* deal with more and more shuffling, keep the deal the solver beats with the park count nearest the target */
  let best=null;
  if(dl.parks)for(const jf of[.1,.2,.32,.46,.64,.85,1.1]){const c=this.deal(bl,jf*bl.length),r=yield*this.trial(c);if(!r.ok)continue;const sc=Math.abs(r.parks-dl.parks);if(!best||sc<best.sc)this.best=best={c,sc,r};if(!sc)break}
  if(best&&!(yield*this.trial(best.c)).ok)best=null;
  this.plan=best?{cols:best.c,info:best.r}:{cols:this.deal(bl,0),info:{ok:true,parks:0,peak:1}};
 },
 deal(bl,jit){const dl=this.dl,cols=[[],[],[],[],[]],cap=Math.ceil(bl.length/5)+2,out=[];let pj=-1;
  const key=bl.map((b,i)=>i+Math.random()*jit);bl.forEach((b,i)=>{if(b.lk>=0&&b.lk<i)key[i]=key[b.lk]+.001});
  for(const i of bl.map((_,i)=>i).sort((p,q)=>key[p]-key[q])){const s=bl[i],q=s.lk>=0?out[s.lk]:null;
   const mn=Math.min(...cols.map(c=>c.length)),free=[0,1,2,3,4].filter(j=>!(q&&q.col===j));
   let ok=free.filter(j=>cols[j].length<=mn+1);if(!ok.length)ok=free;
   const j=pj>=0&&free.includes(pj)&&cols[pj].length<cap&&Math.random()<dl.sticky?pj:ok[rnd(0,ok.length-1)],k=cols[j].length;pj=j;
   const b=out[i]={c:s.c,n:s.n,id:i,ord:i,col:j,link:q||null,hid:k>0&&s.lk<0&&Math.random()<dl.hid,x:colx(j),y:rowY(k),s:rowS(k),dim:k?1:0,born:.12+j*.05+k*.07,wob:0,flip:0,state:'pile',sq:0,dt:0};
   if(q)q.link=b;cols[j].push(b)}
  return cols},
 /* play a dealt level on a silent copy of the game: always dig for the earliest block of the solving order */
 *trial(c0){const N=this.t.length,S=Object.create(this),cols=this.copy(c0);
  Object.assign(S,{sim:true,sf:NOSF,fx:NOFX,fxS:NOFX,t:Int8Array.from(this.t),cl:new Uint8Array(N),left:N,total:N,dist:new Int16Array(N),par:new Int16Array(N),cand:[],dirty:true,ants:[],slots:[null,null,null,null,null,null],slotsN:this.dl.slots,cols,
   over:false,winT:0,tm:9,idle:0,hint:null,intro:0,shake:0,combo:0,comboT:0,sndT:0,waits:0,used:0,stuckT:0,told:true,uses:{wing:0,slot:0}});
  let q=[],tgt=null,parks=0,peak=0;const qd=new Set(),R=ok=>({ok,parks,peak});
  const need=(b,dep)=>{if(dep>8)return false;for(const x of[b,b.link])if(x)for(const a of cols[x.col]){if(a===x)break;if(!qd.has(a)&&!need(a,dep+1))return false}
   if(!qd.has(b)){q.push(b);qd.add(b);if(b.link)qd.add(b.link)}return true};
  for(let st=0;st<6000&&!S.over;st++){
   if(!q.length&&(!tgt||(tgt.n===0&&tgt.state!=='pile'))){tgt=null;for(const b of cols.flat())if(!tgt||b.ord<tgt.ord)tgt=b;if(tgt&&!need(tgt,0))return R(false)}
   if(q.length){const b=q[0];if(b.state!=='pile')q.shift();else if(S.free().length>=(b.link?2:1)){if(!S.isTop(b)||(b.link&&!S.isTop(b.link)))return R(false);if(S.avail(b.c,true)<b.n+(b.link?b.link.n:0))parks++;S.tapTop(b);q.shift()}}
   peak=Math.max(peak,S.slots.filter(Boolean).length);
   S.update(.07);if(st%10===9)yield}
  return R(S.left===0)},
 /* which tiles can be reached right now, nearest first, per colour */
 reach(){const{W,H,t,cl,dist,par}=this,N=W*H;dist.fill(0);const q=[];
  for(let x=0;x<W;x++){const i=(H-1)*W+x;if(t[i]<0){dist[i]=1;par[i]=-1;q.push(i)}}
  for(let h=0;h<q.length;h++){const i=q[h],x=i%W,y=(i-x)/W;
   for(const j of[x>0?i-1:-1,x<W-1?i+1:-1,y>0?i-W:-1,y<H-1?i+W:-1])if(j>=0&&t[j]<0&&!dist[j]){dist[j]=dist[i]+1;par[j]=i;q.push(j)}}
  const cand=this.pal.map(()=>[]);
  for(let i=0;i<N;i++){const c=t[i];if(c<0||cl[i])continue;const x=i%W,y=(i-x)/W;let d=0,from=-1;
   if(y===H-1)d=1;else for(const j of[i+W,x>0?i-1:-1,x<W-1?i+1:-1,y>0?i-W:-1])if(j>=0&&dist[j]&&(!d||dist[j]+1<d)){d=dist[j]+1;from=j}
   if(d)cand[c].push({i,d,from,r:Math.random()})}
  cand.forEach(a=>a.sort((p,q)=>p.d-q.d||p.r-q.r));this.cand=cand;this.dirty=false},
 take(b){if(this.dirty)this.reach();const a=this.cand[b.c];if(a.length)return a.shift();
  if(b.wing)for(let i=this.t.length-1;i>=0;i--)if(this.t[i]===b.c&&!this.cl[i])return{i,fly:true};
  return null},
 /* tiles of colour c that could be carried off if the squads already out finish their work */
 avail(c,strict){const t=this.t,cl=this.cl,act=new Set(strict?[]:this.slots.filter(Boolean).map(b=>b.c));let n=0;
  for(const i of this.bfs(i=>t[i]<0||cl[i]||t[i]===c||act.has(t[i])))if(t[i]===c&&!cl[i])n++;
  for(const b of this.slots)if(b&&b.c===c)n-=b.n;return n},
 spawn(b,cd){const{W,H,cs,gx,gy}=this,i=cd.i,cx=j=>gx+(j%W+.5)*cs,cy=j=>gy+(Math.floor(j/W)+.5)*cs,bot=gy+H*cs+7;
  this.cl[i]=1;const pts=[[HX,HY]];
  if(cd.fly)pts.push([cx(i),cy(i)]);
  else if(cd.from<0)pts.push([cx(i),bot],[cx(i),cy(i)+cs*.42]);
  else{const ch=[];for(let j=cd.from;j>=0;j=this.par[j])ch.push(j);
   pts.push([cx(ch[ch.length-1]),bot]);for(let k=ch.length-1;k>=0;k--)pts.push([cx(ch[k]),cy(ch[k])]);
   const a=cd.from;pts.push([lerp(cx(a),cx(i),.42),lerp(cy(a),cy(i),.42)])}
  const acc=[0];for(let k=1;k<pts.length;k++)acc.push(acc[k-1]+Math.hypot(pts[k][0]-pts[k-1][0],pts[k][1]-pts[k-1][1]));
  this.ants.push({c:this.pal[b.c],i,pts,acc,len:acc[acc.length-1],s:0,k:1,back:false,fly:!!cd.fly,off:rand(-2.6,2.6),ph:rand(0,9),v:rand(.9,1.12),x:HX,y:HY,ang:-Math.PI/2})},
 place(a){const p=a.pts,ac=a.acc;let i=a.k;while(i<ac.length-1&&ac[i]<a.s)i++;while(i>1&&ac[i-1]>a.s)i--;a.k=i;
  const A=p[i-1],B=p[i],sl=ac[i]-ac[i-1]||1,u=(a.s-ac[i-1])/sl;let an=Math.atan2(B[1]-A[1],B[0]-A[0])+(a.back?Math.PI:0);
  let da=an-a.ang;while(da>Math.PI)da-=TAU;while(da<-Math.PI)da+=TAU;a.ang+=da*.3;
  const k=a.off*clamp(Math.min(a.s/24,(a.len-a.s)/12),0,1);a.x=lerp(A[0],B[0],u)-Math.sin(a.ang)*k;a.y=lerp(A[1],B[1],u)+Math.cos(a.ang)*k},
 sx(i){const n=this.slotsN,w=50,gap=n>5?7:12,tot=n*w+(n-1)*gap;return(LW-tot)/2+i*(w+gap)+w/2},
 free(){const a=[];for(let i=0;i<this.slotsN;i++)if(!this.slots[i])a.push(i);return a},
 isTop(b){return this.cols[b.col][0]===b},
 launchable(){const f=this.free().length;return this.cols.some(c=>{const b=c[0];return b&&(b.link?f>=2&&this.isTop(b.link):f>=1)})},
 down(p){
  if(this.over||this.intro>.9)return;this.idle=0;this.hint=null;
  for(const col of this.cols)for(let k=0;k<Math.min(3,col.length);k++){const b=col[k];
   if(Math.abs(p.x-b.x)<b.s/2+5&&Math.abs(p.y-b.y)<b.s/2+5){
    if(k){b.wob=1;this.sf.nope();if(!this.told){this.told=true;this.say('Only the top row can be sent')}}else this.tapTop(b);return}}
 },
 tapTop(b){const f=this.free(),q=b.link;
  if(q&&!this.isTop(q)){b.wob=1;q.wob=1;this.sf.nope();this.say('Roped to a block that is still buried');return}
  if(f.length<(q?2:1)){b.wob=1;this.sf.nope();this.shake=.3;this.say(q?'Roped blocks need two free slots':'No free slot');return}
  this.launch(b,f[0]);if(q)this.launch(q,f[1]);this.sf.whoosh()},
 launch(b,slot){
  if(this.avail(b.c)<b.n)this.waits++;
  const col=this.cols[b.col];col.shift();
  if(b.link){this.fx.puff(b.x,b.y+b.s*.3,'#e8c38a',5,40,4);b.link=null}
  Object.assign(b,{state:'fly',ft:0,x0:b.x,y0:b.y,s0:b.s,slot,dim:0});this.slots[slot]=b;
  const n=col[0];if(n&&n.hid){n.hid=false;n.flip=1}},
 wings(){if(this.uses.wing<=0)return;if(this.dirty)this.reach();let best=null;
  for(const b of this.slots)if(b&&b.state==='in'&&b.n>0&&!b.wing&&!this.cand[b.c].length&&(!best||b.n>best.n))best=b;
  if(!best){this.say('No stuck squad needs wings right now');this.sf.nope();return}
  best.wing=true;best.sq=1;this.used++;dockSet('wing',--this.uses.wing);this.over=false;this.stuckT=0;closeModal();this.sf.size();
  this.fx.ring(best.x,best.y,30,'#fff');this.fx.text(best.x,best.y-36,'Wings!','#fff',17)},
 slot6(){if(this.uses.slot<=0)return;this.uses.slot=0;this.used++;this.slotsN++;this.over=false;this.stuckT=0;dockSet('slot',0);closeModal();this.sf.go();
  this.fx.puff(this.sx(this.slotsN-1),SLY,'rgba(255,255,255,.9)',12,50,7)},
 update(dt){
  if(!this.sim&&this.next&&!this.next.done)this.drive(this.next,2.5);
  this.tm+=dt;this.idle+=dt;if(this.intro>0)this.intro-=dt;if(this.shake>0)this.shake-=dt;this.sndT-=dt;this.comboT-=dt;if(this.comboT<0)this.combo=0;
  const k=1-Math.exp(-dt*15);
  /* stacks ease into place */
  for(const col of this.cols)col.forEach((b,r)=>{b.x=lerp(b.x,colx(b.col),k);b.y=lerp(b.y,rowY(r),k);b.s=lerp(b.s,rowS(r),k);b.dim=lerp(b.dim,r?1:0,k);if(b.wob>0)b.wob-=dt*3;if(b.flip>0)b.flip-=dt*3.2});
  /* slots: fly in, send ants, pop when empty */
  for(let i=0;i<6;i++){const b=this.slots[i];if(!b)continue;if(b.sq>0)b.sq-=dt*4;
   if(b.state==='fly'){b.ft+=dt/.3;const u=smooth(Math.min(1,b.ft));b.x=lerp(b.x0,this.sx(i),u);b.y=lerp(b.y0,SLY-3,u)-Math.sin(u*Math.PI)*26;b.s=lerp(b.s0,46,u);
    if(b.ft>=1){b.state='in';b.sq=1;b.dt=.12;this.sf.park();this.fx.ring(b.x,b.y,22,'rgba(255,255,255,.9)')}}
   else if(b.state==='in'){b.x=lerp(b.x,this.sx(i),k);
    if(!this.over&&!this.slots.some((o,j)=>o&&o!==b&&o.state==='in'&&o.c===b.c&&o.n>0&&!o.wing===!b.wing&&(o.n<b.n||(o.n===b.n&&j<i)))){b.dt-=dt;while(b.dt<=0&&b.n>0){const cd=this.take(b);if(!cd){b.dt=0;break}b.n--;b.sq=.5;this.spawn(b,cd);b.dt+=.05}}
    if(b.n===0){b.state='out';b.ot=0;this.sf.go();this.fx.burst(b.x,b.y,[this.pal[b.c],'#fff',shade(this.pal[b.c],.4)],12,140)}}
   else{b.ot+=dt/.22;if(b.ot>=1)this.slots[i]=null}}
  /* ants */
  for(const a of this.ants){const sp=(a.fly?310:a.back?215:245)*a.v*dt;
   if(!a.back){a.s+=sp;if(a.s>=a.len){a.s=a.len;a.back=true;
     const i=a.i,x=this.gx+(i%this.W+.5)*this.cs,y=this.gy+(Math.floor(i/this.W)+.5)*this.cs;
     this.t[i]=-1;this.cl[i]=0;this.dirty=true;this.left--;if(!this.sim)this.mg.clearRect((i%this.W)*this.cs*3,Math.floor(i/this.W)*this.cs*3,this.cs*3,this.cs*3);this.fx.puff(x,y,shade(a.c,.35),2,26,this.cs*.3)}}
   else{a.s-=sp;if(a.s<=0){a.dead=true;this.combo=Math.min(16,this.combo+1);this.comboT=.5;
     if(this.sndT<=0){this.sf.pop(this.combo);this.sndT=.045}this.fx.puff(HX+rand(-6,6),HY,shade(a.c,.3),1,14,3)}}
   if(!a.dead)this.place(a)}
  this.ants=this.ants.filter(a=>!a.dead);
  this.fx.update(dt);this.fxS.update(dt);
  if(!this.sim)setSub((this.arc?"":`Level ${this.level} · `)+`${this.left} tiles left`);if(!this.sim)setPill(Math.floor((1-this.left/this.total)*100)+'%');
  if(this.over)return;
  if(!this.left){if(!this.ants.length){this.winT+=dt;if(this.winT>.7)this.win()}return}
  if(!this.sim&&this.idle>(this.level===1&&!this.arc?1.4:7)&&!this.hint)this.hint=this.pickHint();
  if(this.hint&&!this.isTop(this.hint))this.hint=null;
  /* stuck: nothing walking, no squad can reach a tile, no block can be sent */
  if(!this.ants.length){if(this.dirty)this.reach();const act=this.slots.filter(Boolean);
   if(!act.some(b=>b.state!=='in'||this.cand[b.c].length||b.wing)&&!this.launchable()){this.stuckT+=dt;if(this.stuckT>.6)this.lose()}else this.stuckT=0}
 },
 pickHint(){const f=this.free().length;let best=null,bs=0;
  for(const c of this.cols){const b=c[0];if(!b||(b.link?f<2||!this.isTop(b.link):f<1))continue;
   const sc=Math.min(1,this.avail(b.c,true)/b.n)+(b.link?-.01:0);if(sc>bs){bs=sc;best=b}}
  if(bs>=.99)return best;if(this.idle<12)return null;let m=null;for(const b of this.cols.flat())if(!m||b.ord<m.ord)m=b;const tp=m&&this.cols[m.col][0];
  return tp&&(tp.link?f>=2&&this.isTop(tp.link):f>=1)?tp:null},
 lose(){this.over=true;if(this.sim)return;this.sf.lose();this.shake=.4;const b=[];
  if(this.uses.wing>0)b.push({t:'Give a squad wings',p:1,f:()=>this.wings()});
  if(this.uses.slot>0)b.push({t:'Open an extra slot',p:!b.length,f:()=>this.slot6()});
  if(this.arc){if(!b.length){AP.arcade.end(false);return}b.push({t:'Give up this round',f:()=>AP.arcade.end(false)})}
  else b.push({t:'Retry level',p:!b.length,f:()=>this.setup()},{t:'Menu',f:()=>location.hash=''});
  modal({title:'Colony stuck',text:'Every squad is waiting on tiles that are still buried, and there is no room to send another.',btns:b})},
 win(){this.over=true;if(this.sim)return;let stars=this.waits===0?3:this.waits<=2?2:1;if(this.used)stars=Math.min(stars,2);
  this.sf.win();this.fxS.confetti();
  if(this.arc){AP.arcade.end(true,80+stars*40);return}
  const sk='antsStars'+(this.big?'Big':''),st=store.get(sk,{});st[this.level]=Math.max(st[this.level]||0,stars);store.set(sk,st);
  const w=this.waits;this.level++;store.set(this.lk,this.level);
  modal({title:'Picked clean!',stars,text:(w?`${w} squad${w>1?'s':''} had to wait for buried tiles.`:'Every squad had tiles ready the moment it landed.')+(this.used?' Boosters cap the score at two stars.':''),btns:[{t:'Next picture',p:1,f:()=>this.setup()},{t:'Menu',f:()=>location.hash=''}]})},
 draw(g){
  const{W,H,cs,gx,gy,t,cl,pal,tm}=this,th=this.theme;
  g.drawImage(this.bgS.c,0,0,LW,LH);
  g.save();if(this.shake>0)g.translate(Math.sin(tm*70)*this.shake*8,0);
  /* picture card */
  const cw=W*cs,chh=H*cs;
  g.fillStyle='rgba(60,40,30,.2)';rr(g,gx-10,gy-6,cw+20,chh+18,11);g.fill();
  g.fillStyle='#fffdf8';rr(g,gx-10,gy-10,cw+20,chh+18,11);g.fill();
  g.fillStyle='#e7e0d0';g.fillRect(gx-1.5,gy-1.5,cw+3,chh+3);g.fillStyle='#f1ece0';g.fillRect(gx,gy,cw,chh);
  g.strokeStyle='rgba(120,100,70,.1)';g.lineWidth=1;g.beginPath();for(let x=1;x<W;x++){g.moveTo(gx+x*cs,gy);g.lineTo(gx+x*cs,gy+chh)}for(let y=1;y<H;y++){g.moveTo(gx,gy+y*cs);g.lineTo(gx+cw,gy+y*cs)}g.stroke();
  if(tm<1.3){const spr=pal.map(c=>tileSpr(c,cs));
   for(let i=0;i<t.length;i++){const c=t[i];if(c<0)continue;const x=i%W,y=(i-x)/W,px=gx+x*cs,py=gy+y*cs,u=clamp((tm-(x+y)*.8/(W+H)*1.1)/.22,0,1);
    if(u>=1)g.drawImage(spr[c].c,px,py,cs,cs);else if(u>0){const q=cs*smooth(u);g.drawImage(spr[c].c,px+(cs-q)/2,py+(cs-q)/2,q,q)}}}
  else{g.drawImage(this.mos,gx,gy,cw,chh);g.fillStyle=`rgba(255,255,255,${.16+.1*Math.sin(tm*14)})`;for(const a of this.ants)if(!a.back)g.fillRect(gx+(a.i%W)*cs,gy+Math.floor(a.i/W)*cs,cs,cs)}
  nest(g,HX,HY);
  /* squad slots */
  const fr=this.free().length;
  for(let i=0;i<this.slotsN;i++){const x=this.sx(i);
   g.fillStyle=shade(th.pn,-.2);rr(g,x-27,SLY-27,54,56,14);g.fill();g.fillStyle=shade(th.bg,-.1);rr(g,x-25,SLY-23,50,50,12);g.fill();
   if(!fr){g.strokeStyle=`rgba(255,70,90,${.5+.4*Math.sin(tm*9)})`;g.lineWidth=2.5;rr(g,x-27,SLY-27,54,56,14);g.stroke()}}
  /* supply stacks */
  g.fillStyle='rgba(60,40,30,.16)';rr(g,30,PY+4,340,PH,20);g.fill();
  g.fillStyle=shade(th.pn,-.08);rr(g,30,PY,340,PH,20);g.fill();g.fillStyle=th.pn;rr(g,34,PY+4,332,PH-10,17);g.fill();
  g.fillStyle='rgba(255,255,255,.16)';rr(g,40,PY+8,320,58,14);g.fill();
  g.save();rr(g,32,PY+2,336,PH-6,18);g.clip();
  const bdraw=b=>{const ap=smooth(clamp((tm-b.born)/.25,0,1));if(ap<=0)return;
   const wb=b.wob>0?Math.sin(b.wob*22)*b.wob*.16:0,fl=b.flip>0?Math.abs(Math.cos((1-b.flip)*Math.PI)):1;
   if(b.hid)block(g,b.x,b.y,b.s,'#98a1b6','?',{check:1,dim:b.dim,dimc:th.pn,rot:wb,sx:ap,sy:ap});
   else block(g,b.x,b.y,b.s,pal[b.c],b.n,{dim:b.dim,dimc:th.pn,rot:wb,sx:ap*Math.max(.08,fl),sy:ap,flash:b.flip>0?b.flip*.7:0})};
  for(const col of this.cols)for(let r=Math.min(col.length,5)-1;r>=0;r--)bdraw(col[r]);
  for(const col of this.cols)for(const b of col){const q=b.link;if(!q||q.id<b.id||tm<.8)continue;
   const y0=b.y+b.s*.32,y1=q.y+q.s*.32,rope=()=>{g.beginPath();g.moveTo(b.x,y0);g.quadraticCurveTo((b.x+q.x)/2,Math.max(y0,y1)+16+Math.sin(tm*2.4+b.id)*2,q.x,y1)};
   g.lineCap='round';rope();g.strokeStyle='#7a4b22';g.lineWidth=5.5;g.stroke();rope();g.strokeStyle='#e9c48c';g.lineWidth=3;g.stroke();rope();g.strokeStyle='#b98549';g.lineWidth=3;g.setLineDash([3,5]);g.stroke();g.setLineDash([]);
   for(const[x,y]of[[b.x,y0],[q.x,y1]]){g.fillStyle='#7a4b22';dot(g,x,y,5);g.fillStyle='#e9c48c';dot(g,x,y,3)}}
  g.restore();
  for(let j=0;j<5;j++){const n=this.cols[j].length-3;if(n>0)label(g,'+'+n,colx(j),PY+PH+11,12,'#fff',shade(th.pn,-.45),3)}
  /* blocks in slots */
  for(let i=0;i<6;i++){const b=this.slots[i];if(!b)continue;const q=Math.max(0,b.sq),o=b.state==='out'?1-smooth(Math.min(1,b.ot)):1;
   if(b.wing){g.fillStyle='rgba(255,255,255,.85)';const fl=Math.sin(tm*12)*.2;for(const sd of[-1,1]){g.save();g.translate(b.x+sd*20,b.y-8);g.rotate(sd*(.5+fl));ell(g,sd*8,0,12,6);g.restore()}}
   block(g,b.x,b.y,b.s,pal[b.c],b.n,{sx:(1+q*.1)*o,sy:(1-q*.08)*o})}
  /* ants: walkers, then flyers on top */
  for(const a of this.ants){if(a.fly)continue;const sc=clamp(a.s/16,.35,1)*(cs<9?.85:1);drawAnt(g,a.x,a.y,a.ang,a.c,Math.floor(a.s/5+a.ph)%2,sc,a.back,false,tm)}
  for(const a of this.ants){if(!a.fly)continue;g.fillStyle='rgba(30,25,45,.16)';ell(g,a.x+3,a.y+9,6,2.6);drawAnt(g,a.x,a.y-4,a.ang,a.c,0,1.1,a.back,true,tm+a.ph)}
  this.fx.draw(g);
  const hv=this.hint;if(hv){const pr=Math.max(0,Math.sin(tm*5));g.strokeStyle=`rgba(255,255,255,${.6+.4*Math.sin(tm*7)})`;g.lineWidth=3;rr(g,hv.x-hv.s/2-3,hv.y-hv.s/2-3,hv.s+6,hv.s+11,16);g.stroke();hand(g,hv.x+6,hv.y+8,pr)}
  g.restore();
  this.fxS.draw(g);
  if(this.intro>0){const a=clamp(this.intro*2,0,1),s=1+Math.max(0,this.intro-1.2)*2;g.globalAlpha=a;g.save();g.translate(LW/2,300);g.scale(s,s);label(g,'Level '+this.level,0,0,46,'#fff','#2b1d3a',9);g.restore();g.globalAlpha=1}
 },
 /* animated card picture for the menu (320x180) */
 art(g,t){
  const P=this._art||(this._art=PICS[1]()),cs=8,ox=20,oy=18,cw=P.w*cs,chh=P.h*cs;
  g.fillStyle='#ffdcae';g.fillRect(0,0,320,180);
  g.fillStyle='rgba(255,255,255,.3)';for(let y=4,j=0;y<190;y+=22,j++)for(let x=(j%2)*13;x<330;x+=26)dot(g,x,y,2.2);
  g.fillStyle='rgba(60,40,30,.2)';rr(g,ox-7,oy-4,cw+14,chh+13,8);g.fill();g.fillStyle='#fffdf8';rr(g,ox-7,oy-7,cw+14,chh+13,8);g.fill();
  g.fillStyle='#f1ece0';g.fillRect(ox,oy,cw,chh);
  const eat=(t*.55)%7;
  for(let y=0;y<P.h;y++)for(let x=0;x<P.w;x++){const h=Math.sin(x*12.9+y*78.2)*43758.5,n=h-Math.floor(h);
   if((P.h-1-y)+n*2.4<eat*2.6-1.5)continue;g.drawImage(tileSpr(PAL[P.a[y][x]],cs).c,ox+x*cs,oy+y*cs,cs,cs)}
  block(g,216,40,40,PAL.R,24+Math.floor(eat*2));block(g,262,40,40,PAL.M,31);block(g,239,86,34,'#98a1b6','?',{check:1});
  g.lineCap='round';const rope=()=>{g.beginPath();g.moveTo(216,52);g.quadraticCurveTo(239,74,262,52)};rope();g.strokeStyle='#7a4b22';g.lineWidth=5;g.stroke();rope();g.strokeStyle='#e9c48c';g.lineWidth=2.6;g.stroke();
  const hx=252,hy=146;nest(g,hx,hy,.95);
  const cols=[PAL.R,PAL.M,PAL.W,PAL.G,PAL.E];
  for(let k=0;k<14;k++){const back=k%2,u=(t*.32+k/14)%1,tx=40+(k*53%120),ty=oy+chh+4,v=back?1-u:u;
   const x=lerp(hx,tx,v),y=lerp(hy,ty,v)+Math.sin(v*Math.PI)*((k%3)-1)*9,ang=Math.atan2(ty-hy,tx-hx)+(back?Math.PI:0);
   drawAnt(g,x,y,ang,cols[k%5],Math.floor(t*9+k)%2,clamp(v*8,.4,1),back,false,t)}
 }
};
/* while the menu is showing, get the saved level of the chosen size ready */
setTimeout(function idle(){let w=500;if(!(AP.getScene&&AP.getScene())){const big=!!(AP.big&&AP.big()),L=store.get('antsLevel'+(big?'Big':''),1),j=Ants.job(L,null,(L-1)%PICS.length,big);if(!j.done){Ants.drive(j,12);w=20}}setTimeout(idle,w)},400);
AP.register('ants',Ants,{big:true,title:'Crumb Crew',blurb:"Tap a numbered block to send that many ants of its colour. Each ant carries off one matching tile, but only tiles it can reach from below. Fill every slot with squads that have nothing to grab and the colony is stuck."});
})();
