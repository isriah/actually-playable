'use strict';
/* LOT RUSH: tap cars out of a jammed lot, park them, fill them with the matching crowd. */
(()=>{
const{$,LW,LH,TAU,COL,rnd,rand,clamp,lerp,smooth,shuffle,store,shade,rr,dot,ell,label,sprite,blit,sfx,FX,toast,modal,closeModal,hud,setSub,setPill,dock,dockSet}=AP;
const DIRS={U:[0,-1,0],R:[1,0,Math.PI/2],D:[0,1,Math.PI],L:[-1,0,-Math.PI/2]};
const BAYY=292,STREET=348,RM=19,PW=34,GAP=4,LANE=14;

/* ---- crowd conveyor: three rows joined by U-turns, ending at the gate ---- */
const TR=[];
{const arc=(cx,cy,r,a0,a1,st)=>{for(let a=a0;st>0?a<=a1:a>=a1;a+=st){const q=a*Math.PI/180;TR.push([cx+Math.cos(q)*r,cy+Math.sin(q)*r])}};
 TR.push([450,88],[62,88]);arc(62,119,31,-94,-270,-4);TR.push([338,150]);arc(338,181,31,-86,90,4);TR.push([238,212]);arc(238,250,38,-94,-180,-4)}
const RS=[];let PLEN=0;
{let acc=0;const cum=[0];for(let i=1;i<TR.length;i++){acc+=Math.hypot(TR[i][0]-TR[i-1][0],TR[i][1]-TR[i-1][1]);cum.push(acc)}PLEN=acc;
 let j=1;for(let s=0;s<=PLEN;s+=2){while(j<TR.length-1&&cum[j]<s)j++;const a=TR[j-1],b=TR[j],sl=cum[j]-cum[j-1]||1,t=(s-cum[j-1])/sl,dx=(b[0]-a[0])/sl,dy=(b[1]-a[1])/sl;RS.push([lerp(a[0],b[0],t),lerp(a[1],b[1],t),-dy,dx])}}
function ppos(d,lane){const s=PLEN-d;if(s<0)return null;const p=RS[Math.min(RS.length-1,Math.round(s/2))],k=(lane-1)*LANE*clamp(d/30,0,1);return[p[0]+p[2]*k,p[1]+p[3]*k]}

/* ---- sprites ---- */
const PS={};
function pspr(c){return PS[c]||(PS[c]=sprite(16,21,8,14,g=>{
 g.fillStyle='rgba(30,35,60,.22)';ell(g,0,4.6,5.6,2.6);
 g.fillStyle=shade(c,-.5);rr(g,-5.3,-4.3,10.6,9.8,4.8);g.fill();dot(g,0,-7.2,5);
 const b=g.createLinearGradient(0,-4,0,5);b.addColorStop(0,shade(c,-.05));b.addColorStop(1,shade(c,-.28));g.fillStyle=b;rr(g,-4.3,-3.4,8.6,8,3.9);g.fill();
 const h=g.createRadialGradient(-1.4,-8.6,.5,0,-7.2,4.2);h.addColorStop(0,shade(c,.5));h.addColorStop(1,c);g.fillStyle=h;dot(g,0,-7.2,4);
}))}
function bush(g,x,y,r){g.fillStyle='rgba(40,60,30,.2)';ell(g,x+2,y+r*.55,r*1.05,r*.5);g.fillStyle='#3fa34d';dot(g,x-r*.45,y,r*.7);dot(g,x+r*.5,y+1,r*.65);g.fillStyle='#57c265';dot(g,x,y-r*.3,r*.75);g.fillStyle='rgba(255,255,255,.25)';dot(g,x-r*.2,y-r*.55,r*.25)}
/* roof rectangle (where the arrow or the seats go) for each vehicle type */
function roof(big,W,L,st){const hl=L/2;if(big)return{ry0:-hl+L*.18,rl:L*.68,rw:W*(st?.74:.54)};
 const gy0=-hl+L*(st?.11:.2),gl=L*(st?.78:.58);return{gy0,gl,ry0:gy0+L*(st?.09:.13),rl:gl-L*(st?.14:.24),rw:W*.68}}
function bodyGrad(g,col,hw){const bg=g.createLinearGradient(-hw,0,hw,0);bg.addColorStop(0,shade(col,-.12));bg.addColorStop(.28,shade(col,.12));bg.addColorStop(.7,col);bg.addColorStop(1,shade(col,-.18));return bg}
/* long vehicle: a boxy bus with a flat nose, side windows, roof hatches and three axles */
function bus(g,W,L,col,o){const hw=W/2,hl=L/2,k=W*.16,st=!!o.seats,R=roof(true,W,L,st);
 g.fillStyle='rgba(20,25,45,.26)';rr(g,-hw+2,-hl+4,W,L,k);g.fill();
 g.fillStyle='#232838';const ww=W*.17,wl=L*.1;
 for(const fy of[-hl+L*.15,hl-L*.2-wl,hl-L*.07-wl]){rr(g,-hw-ww*.4,fy,ww,wl,ww*.4);g.fill();rr(g,hw-ww*.6,fy,ww,wl,ww*.4);g.fill()}
 g.fillStyle=shade(col,-.45);rr(g,-hw-W*.17,-hl+L*.05,W*.22,Math.max(2,L*.035),1.2);g.fill();rr(g,hw-W*.05,-hl+L*.05,W*.22,Math.max(2,L*.035),1.2);g.fill();
 g.fillStyle=shade(col,-.32);rr(g,-hw,-hl+2.2,W,L-2.2,k);g.fill();
 g.fillStyle=bodyGrad(g,col,hw);rr(g,-hw,-hl,W,L-2.6,k);g.fill();
 g.fillStyle='#fff4b8';rr(g,-hw+W*.07,-hl+1,W*.2,Math.max(1.8,L*.028),1);g.fill();rr(g,hw-W*.27,-hl+1,W*.2,Math.max(1.8,L*.028),1);g.fill();
 g.fillStyle='#ff3b4e';rr(g,-hw+W*.08,hl-5.4,W*.22,2.2,1);g.fill();rr(g,hw-W*.3,hl-5.4,W*.22,2.2,1);g.fill();
 g.fillStyle='#24324b';rr(g,-hw+W*.08,-hl+L*.05,W*.84,L*.1,W*.1);g.fill();
 g.fillStyle='rgba(160,210,255,.6)';rr(g,-hw+W*.15,-hl+L*.062,W*.7,Math.max(1.6,L*.032),W*.05);g.fill();
 g.fillStyle='#24324b';rr(g,-hw+W*.2,hl-2.6-L*.07,W*.6,Math.max(1.6,L*.035),1.5);g.fill();
 if(!st){const a=-hl+L*.19,h=(hl-L*.13-a)/5;g.fillStyle='#2c3d5c';
  for(let i=0;i<5;i++){rr(g,-hw+W*.06,a+i*h+.8,W*.12,h-1.6,1.4);g.fill();rr(g,hw-W*.18,a+i*h+.8,W*.12,h-1.6,1.4);g.fill()}}
 g.fillStyle=shade(col,st?-.12:.2);rr(g,-R.rw/2,R.ry0,R.rw,R.rl,W*.12);g.fill();
 if(!st){g.fillStyle=shade(col,.45);for(const f of[.07,.83]){rr(g,-W*.13,R.ry0+R.rl*f,W*.26,R.rl*.1,2);g.fill()}
  g.fillStyle='rgba(255,255,255,.3)';rr(g,-R.rw/2+W*.04,R.ry0+2,W*.07,R.rl-4,W*.03);g.fill()}
 return Object.assign(R,{k})}
function car(g,x,y,ang,W,L,col,o={}){
 g.save();g.translate(x,y);g.rotate(ang);if(o.sx)g.scale(o.sx,o.sy);if(o.alpha!=null)g.globalAlpha=o.alpha;
 const hw=W/2,hl=L/2;
 if(o.glow>0){g.globalAlpha=(o.alpha??1)*o.glow;g.strokeStyle=shade(col,-.1);g.lineWidth=6;rr(g,-hw-3,-hl-3,W+6,L+4,W*.34);g.stroke();g.globalAlpha=o.alpha??1}
 const{k,ry0,rl,rw}=(o.big?bus:sedan)(g,W,L,col,o);
 if(o.arrow){const a=Math.min(W*.32,rl*.36),cy=ry0+rl/2;g.lineCap=g.lineJoin='round';
  const pa=()=>{g.beginPath();g.moveTo(0,cy+a);g.lineTo(0,cy-a);g.moveTo(-a*.62,cy-a*.3);g.lineTo(0,cy-a);g.lineTo(a*.62,cy-a*.3)};
  g.globalAlpha=(o.alpha??1)*o.arrow;pa();g.strokeStyle=shade(col,-.5);g.lineWidth=Math.max(3.4,W*.2);g.stroke();pa();g.strokeStyle='#fff';g.lineWidth=Math.max(2,W*.12);g.stroke();g.globalAlpha=o.alpha??1}
 if(o.seats){const rows=o.seats.cap/2,ch=rl/rows,r=Math.min(rw/4-.9,ch/2-.7);
  for(let i=0;i<o.seats.cap;i++){const sx=(i%2?1:-1)*rw/4,sy=ry0+ch*(Math.floor(i/2)+.5);
   if(i<o.seats.got){g.fillStyle=shade(col,-.5);dot(g,sx,sy,r+.9);g.fillStyle=shade(col,.35);dot(g,sx,sy,r);g.fillStyle='rgba(255,255,255,.55)';dot(g,sx-r*.3,sy-r*.3,r*.35)}
   else{g.fillStyle=shade(col,-.42);dot(g,sx,sy,r)}}}
 if(o.flash>0){g.globalAlpha=o.flash;g.fillStyle='#fff';rr(g,-hw,-hl,W,L-2.6,k);g.fill()}
 g.restore()}
/* short vehicle: a rounded hatchback with wing mirrors */
function sedan(g,W,L,col,o){
 const hw=W/2,hl=L/2,k=W*.3,st=!!o.seats,{gy0,gl,ry0,rl,rw}=roof(false,W,L,st);
 g.fillStyle='rgba(20,25,45,.26)';rr(g,-hw+2,-hl+4,W,L,k);g.fill();
 g.fillStyle='#232838';const ww=W*.17,wl=L*.2;
 for(const fy of[-hl+L*.13,hl-L*.13-wl]){rr(g,-hw-ww*.4,fy,ww,wl,ww*.4);g.fill();rr(g,hw-ww*.6,fy,ww,wl,ww*.4);g.fill()}
 g.fillStyle=shade(col,-.45);rr(g,-hw-W*.11,gy0+L*.03,W*.16,Math.max(2,L*.06),1.4);g.fill();rr(g,hw-W*.05,gy0+L*.03,W*.16,Math.max(2,L*.06),1.4);g.fill();
 g.fillStyle=shade(col,-.32);rr(g,-hw,-hl+2.2,W,L-2.2,k);g.fill();
 const bg=g.createLinearGradient(-hw,0,hw,0);bg.addColorStop(0,shade(col,-.12));bg.addColorStop(.28,shade(col,.12));bg.addColorStop(.7,col);bg.addColorStop(1,shade(col,-.18));
 g.fillStyle=bg;rr(g,-hw,-hl,W,L-2.6,k);g.fill();
 g.fillStyle='#fff4b8';rr(g,-hw+W*.1,-hl+1.2,W*.22,Math.max(2,L*.05),1.2);g.fill();rr(g,hw-W*.32,-hl+1.2,W*.22,Math.max(2,L*.05),1.2);g.fill();
 g.fillStyle='#ff3b4e';rr(g,-hw+W*.1,hl-5.6,W*.2,2.2,1);g.fill();rr(g,hw-W*.3,hl-5.6,W*.2,2.2,1);g.fill();
 g.fillStyle='#24324b';rr(g,-hw+W*.09,gy0,W*.82,gl,W*.2);g.fill();
 g.fillStyle='rgba(160,210,255,.6)';rr(g,-hw+W*.16,gy0+1.3,W*.68,Math.max(2,L*.06),W*.1);g.fill();
 g.fillStyle=shade(col,st?-.12:.2);rr(g,-rw/2,ry0,rw,rl,W*.15);g.fill();
 if(!st){g.fillStyle='rgba(255,255,255,.3)';rr(g,-rw/2+W*.05,ry0+2,W*.09,rl-4,W*.04);g.fill()}
 return{k,ry0,rl,rw}}
function hand(g,x,y,press){g.save();g.translate(x+3,y+4+press*3);g.rotate(-.4);g.translate(0,17);g.scale(1.15-press*.1,1.15-press*.1);
 g.lineJoin='round';g.beginPath();g.moveTo(-3.6,0);g.lineTo(-3.6,-15);g.quadraticCurveTo(0,-19.5,3.6,-15);g.lineTo(3.6,-4);g.quadraticCurveTo(13.5,-5,13.5,3);g.lineTo(12.5,12);g.quadraticCurveTo(10,19.5,2,19.5);g.lineTo(-3,19.5);g.quadraticCurveTo(-10,17,-11.5,8);g.quadraticCurveTo(-12.5,1.5,-7,3.5);g.lineTo(-3.6,6.5);g.closePath();
 g.strokeStyle='#2b1d3a';g.lineWidth=3.2;g.stroke();g.fillStyle='#fff';g.fill();g.restore()}

/* ---- routes ---- */
function roundPoly(p,r){const q=[p[0]];for(let i=1;i<p.length;i++){const a=q[q.length-1];if(Math.hypot(p[i][0]-a[0],p[i][1]-a[1])>1)q.push(p[i])}
 const out=[q[0]];
 for(let i=1;i<q.length-1;i++){const[ax,ay]=q[i-1],[bx,by]=q[i],[cx,cy]=q[i+1],l1=Math.hypot(bx-ax,by-ay),l2=Math.hypot(cx-bx,cy-by),k=Math.min(r,l1/2,l2/2);
  const p1=[bx-(bx-ax)/l1*k,by-(by-ay)/l1*k],p2=[bx+(cx-bx)/l2*k,by+(cy-by)/l2*k];
  for(let t=0;t<1.001;t+=.2){const u=1-t;out.push([u*u*p1[0]+2*u*t*bx+t*t*p2[0],u*u*p1[1]+2*u*t*by+t*t*p2[1]])}}
 out.push(q[q.length-1]);
 const acc=[0];for(let i=1;i<out.length;i++)acc.push(acc[i-1]+Math.hypot(out[i][0]-out[i-1][0],out[i][1]-out[i-1][1]));
 return{p:out,acc,len:acc[acc.length-1]}}
function along(rt,s){s=clamp(s,0,rt.len);let i=1;while(i<rt.acc.length-1&&rt.acc[i]<s)i++;const a=rt.p[i-1],b=rt.p[i],sl=rt.acc[i]-rt.acc[i-1]||1,t=(s-rt.acc[i-1])/sl;return[lerp(a[0],b[0],t),lerp(a[1],b[1],t),Math.atan2(b[1]-a[1],b[0]-a[0])+Math.PI/2]}
const cells=v=>{const a=[];for(let i=0;i<v.len;i++)a.push(v.h?[v.r,v.c+i]:[v.r+i,v.c]);return a};
const ICON={undo:'<path d="M9 7L4 12l5 5M4 12h10a5 5 0 0 1 0 10h-2" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" transform="translate(0 -3)"/>',
 mix:'<path d="M3 7h4l8 10h5M3 17h4l2.5-3M14 8.5L15 7h5M17.5 4.5L20 7l-2.5 2.5M17.5 14.5L20 17l-2.5 2.5" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>',
 spot:'<rect x="4" y="3" width="16" height="18" rx="4" fill="none" stroke="currentColor" stroke-width="2.5" stroke-dasharray="4 3"/><path d="M12 8v8M8 12h8" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/>'};

const Lot={
 bestLine(){const b=store.get('lotBest',0);return b?'Best IQ '+b:''},
 lvKey(){return AP.lvKey?AP.lvKey('lot'):'lotLevel'},
 begin(arc){this.arc=arc||null;this.level=arc?Math.min(arc.level,20):store.get(this.lvKey(),1);this.setup()},
 /* difficulty curve: several dials each move a little per level, from 1 (gentle) to 20 (hard), then hold.
    Arcade rounds use the same curve on the smallest lot so they stay short. */
 dial(L,arc,big){const u=clamp((L-1)/19,0,1),step=a=>a.reduce((n,x)=>n+(L>=x),0),size=arc?0:step([3,5,8,12]);
  return{rows:big?14+2*size:8+Math.ceil(size/2),cols:big?9:8+Math.floor(size/2),   /* lot: 8x8, 9x8, 9x9, 10x9, 10x10; Big: 9 wide, 14 to 22 rows */
   fill:L<3?.33+.03*L:arc?lerp(.4,.6,u):lerp(.42,.8,u),        /* how packed the lot is */
   ncol:L<2?2:Math.min(big?7:8,3+step([4,8,12,16,19])),         /* colours: 2 on level 1, then 3 up to 8 (7 in Big) */
   mix:2+step([5,12]),                                          /* vehicles the line is filling at once */
   first:lerp(.75,.2,u),                                        /* chance the line sticks with one vehicle */
   kLo:Math.round(lerp(4,1,u)),kHi:Math.round(lerp(6,3,u)),     /* people per colour run */
   hid:(L<7?0:Math.min(.5,.1+(L-7)*.03))*(big?.6:1),            /* share of blocked vehicles with a hidden colour (fewer in Big: levels are twice as long) */
   hint:L===1?1.2:L<4?8:15}},
 setup(){
  const big=this.big=!this.arc&&!!(AP.big&&AP.big());
  const L=this.level,D=this.D=this.dial(L,!!this.arc,big);
  this.rows=D.rows;this.cols=D.cols;this.ncol=D.ncol;this.taps=0;
  this.slotsN=big?6:5;this.over=false;   /* Big has a sixth bay, so a level twice as long is not twice as easy to jam */this.winT=0;this.board=0;this.t=0;this.belt=0;this.boarded=0;
  this.slots=[null,null,null,null,null,null,null];this.walkers=[];this.hist=[];
  this.fx=new FX();this.fxL=new FX();this.fxS=new FX();
  this.cleared=false;this.clearT=0;this.iq=100;this.idle=0;this.hint=null;this.intro=1.7;this.shake=0;
  this.uses={undo:2,mix:1,spot:1};
  this.cs=Math.min(332/this.cols,300/this.rows,50);
  this.gx=(LW-this.cs*this.cols)/2;this.gy=374+(300-this.cs*this.rows)/2;
  /* Big: same cell size as a mid Small lot, but the lot is taller than the screen and scrolls under the street */
  if(big){this.cs=332/this.cols;this.gx=34;this.gy=380}
  this.camMax=big?Math.max(0,this.gy+this.rows*this.cs+RM+PW/2+8-694):0;this.cam=this.camMax;this.camV=0;this.sweep=big?.45:0;this.drag=null;this.hintPan=null;
  this.gen();
  hud('Lot Rush','','IQ 100');
  dock([{id:'undo',label:'Undo',icon:ICON.undo,n:2,fn:()=>this.undo(),aria:'Undo the last car'},{id:'mix',label:'Shuffle',icon:ICON.mix,n:1,fn:()=>this.mix(),aria:'Shuffle car colours'},{id:'spot',label:'Spot',icon:ICON.spot,n:1,fn:()=>this.spot(),aria:'Open an extra parking spot'}]);
  if(L===1&&!this.arc)toast(big?'Drag the lot to scroll. Tap a car whose arrow is clear':'Tap a car whose arrow has a clear way out');
  else if(big&&!store.get('lotPanTip',0)){toast('Drag the lot up or down to see all of it')}
  if(big)store.set('lotPanTip',1);
 },
 gen(){
  const R=this.rows,C=this.cols,occ=Array.from({length:R},()=>Array(C).fill(-1)),vs=[];
  const D=this.D,target=R*C*D.fill;let filled=0;
  for(let k=0;k<5000&&filled<target;k++){
   const len=Math.random()<.32?3:2,h=Math.random()<.5;
   const r=rnd(0,h?R-1:R-len),c=rnd(0,h?C-len:C-1);
   const v={r,c,len,h,dir:h?(Math.random()<.5?'L':'R'):(Math.random()<.5?'U':'D')};
   const cl=cells(v);if(cl.some(([a,b])=>occ[a][b]>=0))continue;
   vs.push(v);cl.forEach(([a,b])=>occ[a][b]=vs.length-1);
   if(this.order(vs,occ,false))filled+=len;else{vs.pop();cl.forEach(([a,b])=>occ[a][b]=-1)}
  }
  shuffle(vs.map((_,i)=>i)).forEach((vi,k)=>vs[vi].color=COL[k%this.ncol]);
  vs.forEach((v,i)=>Object.assign(v,{id:i,cap:v.len===3?6:4,res:0,got:0,state:'grid',bt:9,bd:0,hit:0,flash:0,drop:0,sq:0,ang:DIRS[v.dir][2]}));
  this.vs=vs;this.occ=occ;
  vs.forEach(v=>{v.hid=D.hid>0&&!!this.block(v,occ)&&Math.random()<D.hid});
  /* the line is built from one valid exit order, so every lot can be cleared; boarding fills the fullest matching vehicle first, as this does */
  const ord=this.ord=this.order(vs,occ,true),open=[],q=[];let oi=0;
  while(oi<ord.length||open.length){
   while(open.length<D.mix&&oi<ord.length){const v=vs[ord[oi++]];open.push({c:v.color,n:v.cap,cap:v.cap})}
   const c=open[Math.random()<D.first?0:rnd(0,open.length-1)].c;let o=null;for(const e of open)if(e.c===c&&(!o||e.cap-e.n>o.cap-o.n))o=e;
   const k=Math.min(o.n,rnd(D.kLo,D.kHi));
   for(let j=0;j<k;j++)q.push(o.c);o.n-=k;if(!o.n)open.splice(open.indexOf(o),1);
  }
  this.q=q.map((c,i)=>({c,d:i*GAP,lane:i%3,ph:Math.random()*TAU}));this.total=q.length;
 },
 order(vs,occ0,rand_){
  const occ=occ0.map(r=>r.slice()),done=new Array(vs.length).fill(false),out=[];
  while(out.length<vs.length){
   const free=[];for(let i=0;i<vs.length;i++)if(!done[i]&&!this.block(vs[i],occ))free.push(i);
   if(!free.length)return null;
   for(const i of rand_?[free[rnd(0,free.length-1)]]:free){done[i]=true;out.push(i);cells(vs[i]).forEach(([a,b])=>occ[a][b]=-1)}
  }
  return out;
 },
 block(v,occ){const[dx,dy]=DIRS[v.dir];let r,c,gap=0;
  if(v.h){r=v.r;c=dx>0?v.c+v.len:v.c-1}else{c=v.c;r=dy>0?v.r+v.len:v.r-1}
  while(r>=0&&r<this.rows&&c>=0&&c<this.cols){if(occ[r][c]>=0)return{gap,id:occ[r][c]};r+=dy;c+=dx;gap++}return null},
 gpos(v){const cs=this.cs;return[this.gx+(v.c+(v.h?v.len/2:.5))*cs,this.gy+(v.r+(v.h?.5:v.len/2))*cs]},
 sx(i){const n=this.slotsN,w=52,gap=n>6?4:n>5?6:10,tot=n*w+(n-1)*gap;return(LW-tot)/2+i*(w+gap)+w/2},
 route(v,slot){const cs=this.cs,[x,y]=this.gpos(v),Lx=this.gx-RM,Rx=this.gx+this.cols*cs+RM,By=this.gy+this.rows*cs+RM,sx=this.sx(slot),p=[[x,y]];
  if(v.dir==='U')p.push([x,STREET]);
  else if(v.dir==='L')p.push([Lx,y],[Lx,STREET]);
  else if(v.dir==='R')p.push([Rx,y],[Rx,STREET]);
  else{const X=(x-Lx)+Math.abs(sx-Lx)<(Rx-x)+Math.abs(sx-Rx)?Lx:Rx;p.push([x,By],[X,By],[X,STREET])}
  const x0=p[p.length-1][0];p.push([sx,STREET],[sx,BAYY]);const rt=roundPoly(p,13);rt.x0=x0;rt.x1=sx;let i=1;const Y=STREET+40;while(i<rt.p.length-1&&rt.p[i][1]>Y)i++;const a=rt.p[i-1][1],b=rt.p[i][1];rt.hold=rt.acc[i-1]+(rt.acc[i]-rt.acc[i-1])*clamp((a-Y)/((a-b)||1),0,1);return rt},
 /* size of a vehicle right now: grid size in the lot, road size once it is out */
 dims(v){const cs=this.cs,u=v.state==='grid'?0:v.state==='drive'?smooth(clamp(v.s/v.rt.len,0,1)):1;return[lerp(cs*.74,PW-2,u),lerp(v.len*cs-cs*.2,v.len===3?66:54,u),u]},
 seatXY(v,i){const R=roof(v.len===3,PW-2,v.len===3?66:54,true),ch=R.rl/(v.cap/2);return[this.sx(v.slot)+(i%2?1:-1)*R.rw/4,BAYY+R.ry0+ch*(Math.floor(i/2)+.5)]},
 /* traffic never stops (fast tapping must stay fast): a car only eases off behind one going the same way */
 follow(v){const hl=this.dims(v)[1]/2,A=[v.s+hl+8,v.s+hl+24].map(s=>along(v.rt,s));
  return this.vs.some(o=>o!==v&&o.state==='drive'&&o.s>o.rt.hold&&Math.cos(o.ang-v.ang)>.5&&A.some(p=>Math.hypot(p[0]-o.x,p[1]-o.y)<this.dims(o)[1]/2))},
 /* first crowd colour that no parked seat covers yet */
 want(){const seats={};this.slots.forEach(v=>{if(v&&v.state!=='leave')seats[v.color]=(seats[v.color]||0)+v.cap-v.res});
  for(const p of this.q){if(seats[p.c]>0)seats[p.c]--;else return p.c}return null},
 /* pick the bay and the exit side so cars rarely meet head-on in the one-lane street */
 pickBay(v,x){const f=[];for(let i=0;i<this.slotsN;i++)if(!this.slots[i])f.push(i);if(!f.length)return-1;
  if(v.dir==='L')return f[0];if(v.dir==='R')return f[f.length-1];return f.reduce((a,b)=>Math.abs(this.sx(b)-x)<Math.abs(this.sx(a)-x)?b:a)},
 exitSide(x){const on=this.vs.filter(o=>o.state==='drive'&&o.s<o.rt.len-12).map(o=>o.rt);
  if(!on.some(r=>r.x1<r.x0&&r.x0>x+20))return 1;return on.some(r=>r.x1>r.x0&&r.x0<x-20)?1:-1},
 openBays(){let n=0;for(let i=0;i<this.slotsN;i++)if(!this.slots[i])n++;return n},
 addIQ(n){this.iq=clamp(this.iq+n,60,200);setPill('IQ '+this.iq)},
 /* Small: a touch is a tap. Big: drag scrolls the lot, a touch that does not move is a tap. */
 down(p){if(!this.big)return this.press(p);
  this.drag={x:p.x,y:p.y,cam:this.cam,moved:false,ok:p.y>366,ly:p.y,lt:performance.now(),v:0};this.camV=0;this.sweep=0;this.hintPan=null},
 move(p){const d=this.drag;if(!d||!d.ok)return;if(!d.moved&&Math.abs(p.y-d.y)<8)return;d.moved=true;
  this.cam=clamp(d.cam-(p.y-d.y),0,this.camMax);const now=performance.now(),dt=Math.max(8,now-d.lt)/1000;d.v=lerp(d.v,(d.ly-p.y)/dt,.5);d.ly=p.y;d.lt=now;this.idle=0},
 up(){const d=this.drag;this.drag=null;if(!d)return;if(!d.moved)this.press({x:d.x,y:d.y});else if(performance.now()-d.lt<90)this.camV=clamp(d.v,-2600,2600)},
 key(k,dn){if(!this.big||!dn)return false;const v={ArrowDown:1,PageDown:1.8,ArrowUp:-1,PageUp:-1.8}[k];if(!v)return false;this.camV=v*900;this.sweep=0;this.hintPan=null;return true},
 /* tap at a screen point (or a lot point when world is true) */
 press(p,world){
  if(this.over)return;this.idle=0;this.hint=null;
  if(this.big&&!world&&p.y<366)return;
  const c=Math.floor((p.x-this.gx)/this.cs),r=Math.floor((p.y+(world?0:this.cam)-this.gy)/this.cs);
  if(r<0||c<0||r>=this.rows||c>=this.cols)return;
  const id=this.occ[r][c];if(id<0)return;const v=this.vs[id],[dx,dy]=DIRS[v.dir],[x,y]=this.gpos(v);
  const b=this.block(v,this.occ);
  if(b){v.bt=0;v.bd=b.gap*this.cs+this.cs*.14;const o=this.vs[b.id];o.hit=1;o.flash=.7;sfx.honk();this.addIQ(-3);
   const f=v.len*this.cs/2+b.gap*this.cs;this.fxL.text(x+dx*f,y+dy*f-8,'!','#ffd23f',22,.6);return}
  const s=this.pickBay(v,x);
  if(s<0){v.bt=0;v.bd=this.cs*.14;toast('No free parking spot');sfx.nope();this.shake=.3;return}
  this.addIQ(v.color===this.want()?1:-2);
  cells(v).forEach(([a,b])=>this.occ[a][b]=-1);
  Object.assign(v,{state:'drive',s:0,spd:260,slot:s,rt:this.route(v,s),x,y,dust:0,tap:this.taps++,hid:false});this.slots[s]=v;this.hist.push(v);sfx.vroom();
 },
 undo(){if(this.over||this.uses.undo<=0)return;const v=this.hist[this.hist.length-1];
  if(!v||v.res>0||(v.state!=='drive'&&v.state!=='parked')){toast(v?'Too late, passengers are boarding':'Nothing to undo');sfx.nope();return}
  this.hist.pop();this.slots[v.slot]=null;(v.y>STREET+40?this.fxL:this.fx).puff(v.x,v.y,'rgba(255,255,255,.9)',8,40,6);
  Object.assign(v,{state:'grid',drop:1,ang:DIRS[v.dir][2],bt:9});this.cleared=false;this.clearT=0;cells(v).forEach(([a,b])=>this.occ[a][b]=v.id);
  const[x,y]=this.gpos(v);this.fxL.puff(x,y,'rgba(255,255,255,.9)',8,40,6);
  dockSet('undo',--this.uses.undo);this.addIQ(-5);sfx.whoosh()},
 mix(){if(this.over||this.uses.mix<=0)return;
  for(const len of[2,3]){const g=this.vs.filter(v=>v.state==='grid'&&v.len===len),cols=shuffle(g.map(v=>v.color));g.forEach((v,i)=>{v.color=cols[i];v.flash=1})}
  dockSet('mix',--this.uses.mix);this.addIQ(-8);sfx.whoosh();this.hint=null;this.idle=0},
 spot(){if(this.uses.spot<=0)return;this.uses.spot=0;this.slotsN++;this.over=false;dockSet('spot',0);closeModal();
  this.fx.puff(this.sx(this.slotsN-1),BAYY,'rgba(255,255,255,.9)',12,50,7);this.addIQ(-8);sfx.go()},
 update(dt){
  const cs=this.cs;this.t+=dt;this.idle+=dt;
  if(this.intro>0)this.intro-=dt;if(this.shake>0)this.shake-=dt;
  if(this.big&&!this.drag){ /* camera: opening sweep from the far end, fling after a drag, glide to an off-screen hint */
   if(this.sweep>0){this.sweep-=dt;if(this.sweep<=0)this.hintPan=0}
   if(this.hintPan!=null){this.cam+=(this.hintPan-this.cam)*Math.min(1,dt*3.2);if(Math.abs(this.hintPan-this.cam)<1){this.cam=this.hintPan;this.hintPan=null}}
   else if(this.camV){this.cam+=this.camV*dt;this.camV*=Math.exp(-4.5*dt);if(Math.abs(this.camV)<10||this.cam<=0||this.cam>=this.camMax)this.camV=0}
   this.cam=clamp(this.cam,0,this.camMax)}
    for(const v of this.vs){
   if(v.hid&&v.state==='grid'&&!this.block(v,this.occ)){v.hid=false;v.flash=1;v.drop=.4;sfx.pop(5)}
   if(v.bt<1)v.bt+=dt/.3;if(v.hit>0)v.hit-=dt*3.5;if(v.flash>0)v.flash-=dt*2.2;if(v.drop>0)v.drop-=dt*4;if(v.sq>0)v.sq-=dt*4;
   if(v.state==='drive'){const rt=v.rt,rem=rt.len-v.s;let lim=Math.min(640,v.spd+1700*dt,140+rem*7);
    if(v.s>rt.hold&&this.follow(v))lim=Math.min(lim,Math.max(170,v.spd-2600*dt));
    v.spd=lim;v.s+=v.spd*dt;
    const[x,y,a]=along(rt,v.s);v.x=x;v.y=y;let da=a-v.ang;while(da>Math.PI)da-=TAU;while(da<-Math.PI)da+=TAU;v.ang+=da*Math.min(1,dt*16);
    v.dust-=v.spd*dt;if(v.dust<=0){v.dust=22;(y>STREET+40?this.fxL:this.fx).puff(x-Math.sin(v.ang)*14,y+Math.cos(v.ang)*14,'rgba(255,255,255,.75)',1,10,3.5)}
    if(v.s>=rt.len){v.state='parked';v.ang=0;v.sq=1;sfx.park()}}
   else if(v.state==='leave'){
    v.lt+=dt;
    if(v.lt<.3){const u=smooth(v.lt/.3);v.y=lerp(BAYY,STREET,u);v.ang=u*Math.PI/2*v.dx}
    else{if(!v.freed){v.freed=true;this.slots[v.slot]=null;sfx.vroom()}v.spd+=1000*dt;v.x+=v.spd*dt*v.dx;v.y=STREET;v.ang=Math.PI/2*v.dx;
     v.dust-=v.spd*dt;if(v.dust<=0){v.dust=20;this.fx.puff(v.x-26*v.dx,v.y,'rgba(255,255,255,.75)',1,10,4)}
     if(v.x>LW+80||v.x<-80)v.state='gone'}}
  }
  let moved=false;
  for(let i=0;i<this.q.length;i++){const p=this.q[i],t=i*GAP;if(p.d>t){p.d=Math.max(t,p.d-dt*150);moved=true}}
  this.belt+=(this.boarded*GAP-this.belt)*Math.min(1,dt*10);
  this.board-=dt;
  if(!this.over&&this.board<=0&&this.q.length&&this.q[0].d<2){
   const p=this.q[0];let v=null;for(const o of this.slots)if(o&&o.state==='parked'&&o.color===p.c&&o.res<o.cap&&(!v||o.res>v.res||(o.res===v.res&&o.tap<v.tap)))v=o;
   if(v){v.res++;this.q.shift();this.boarded++;this.walkers.push({c:p.c,v,t:0,i:v.res-1});this.board=this.cleared?.045:.085}
  }
  for(const w of this.walkers){w.t+=dt/.36;if(w.t>=1){const v=w.v;v.got++;v.sq=.6;
   if(v.got===v.cap){Object.assign(v,{state:'leave',lt:0,spd:80,x:this.sx(v.slot),y:BAYY,dust:0,freed:false,dx:this.exitSide(this.sx(v.slot))});sfx.go();this.fx.burst(v.x,v.y,[v.color,'#fff',shade(v.color,.4)],16,150);this.fx.text(v.x,v.y+4,'Full!','#fff',17);this.addIQ(1)}
   else sfx.pop(v.got)}}
  this.walkers=this.walkers.filter(w=>w.t<1);
  this.fx.update(dt);this.fxL.update(dt);this.fxS.update(dt);
  setSub(`Level ${this.level} · ${this.q.length} waiting`);
  if(this.over)return;
  if(!this.cleared&&!this.vs.some(v=>v.state==='grid')){this.cleared=true;sfx.size();const x=LW/2,y=this.big?522:this.gy+this.rows*cs/2;this.fx.burst(x,y,COL,26,210);this.fx.ring(x,y,30,'#fff')}
  if(this.cleared)this.clearT+=dt;
  if(!this.q.length&&!this.walkers.length){if(!this.winT){sfx.win();this.fxS.confetti()}this.winT+=dt;if(this.winT>1.9)this.win();return}
  if(this.idle>this.D.hint&&!this.hint){this.hint=this.pickHint();
   if(this.hint&&this.big&&!this.drag){const y=this.gpos(this.hint)[1]-this.cam;if(y<400||y>660)this.hintPan=clamp(this.gpos(this.hint)[1]-520,0,this.camMax)}}
  const busy=this.walkers.length||this.vs.some(v=>v.state==='drive'||(v.state==='leave'&&!v.freed));
  if(!busy&&!moved&&this.q[0].d<2&&!this.openBays()&&!this.slots.some(v=>v&&v.color===this.q[0].c&&v.res<v.cap))this.lose();
 },
 pickHint(){if(!this.openBays())return null;const w=this.want(),free=this.vs.filter(v=>v.state==='grid'&&!this.block(v,this.occ));
  return free.find(v=>v.color===w)||(this.openBays()>1?free[0]:null)||null},
 lose(){this.over=true;sfx.lose();this.shake=.4;
  const b=[];if(this.uses.spot>0)b.push({t:this.big?'Open a 7th spot':'Open a 6th spot',p:1,f:()=>this.spot()});
  if(this.arc){if(!b.length){AP.arcade.end(false);return}b.push({t:'Give up this round',f:()=>AP.arcade.end(false)})}
  else b.push({t:'Retry level',p:!this.uses.spot,f:()=>this.setup()},{t:'Menu',f:()=>location.hash=''});
  modal({title:'Lot jammed',text:'Every spot is taken and nobody at the front of the line has a ride.',btns:b})},
 win(){this.over=true;const iq=this.iq;if(this.arc){AP.arcade.end(true,iq);return}
  const best=Math.max(iq,store.get('lotBest',0));store.set('lotBest',best);
  this.level++;store.set(this.lvKey(),this.level);
  const rank=iq>=150?'Certified genius':iq>=130?'Traffic whisperer':iq>=110?'Solid valet':'Bumper-car enthusiast';
  modal({title:'Lot cleared!',big:'IQ '+iq,text:`${rank}. All ${this.total} passengers got a ride.`,btns:[{t:'Next level',p:1,f:()=>this.setup()},{t:'Menu',f:()=>location.hash=''}]})},
 drawScene(g,o){ /* static ground: plaza, conveyor, bays, roads */
  const{Lx,Rx,By}=o;
  g.fillStyle='#a9db8c';g.fillRect(-20,240,LW+40,LH);
  g.fillStyle='rgba(255,255,255,.08)';for(let y=322-(this.cam%44);y<LH;y+=44)g.fillRect(-20,y,LW+40,22);
  g.fillStyle='#f4efe6';g.fillRect(-20,-20,LW+40,272);
  g.strokeStyle='rgba(120,95,60,.09)';g.lineWidth=1;g.beginPath();for(let x=-8;x<=LW;x+=28){g.moveTo(x,0);g.lineTo(x,252)}for(let y=6;y<=252;y+=28){g.moveTo(0,y);g.lineTo(LW,y)}g.stroke();
  g.lineJoin='round';g.lineCap='butt';
  const tp=()=>{g.beginPath();TR.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y))};
  g.save();g.translate(0,3);tp();g.strokeStyle='rgba(60,50,40,.16)';g.lineWidth=56;g.stroke();g.restore();
  tp();g.strokeStyle='#8f9bb1';g.lineWidth=54;g.stroke();tp();g.strokeStyle='#e9edf4';g.lineWidth=47;g.stroke();
  g.strokeStyle='rgba(110,125,150,.2)';g.lineWidth=1.6;g.beginPath();
  for(let s=PLEN-(this.belt%14);s>0;s-=14){const p=RS[Math.round(s/2)];if(!p)continue;g.moveTo(p[0]-p[2]*21,p[1]-p[3]*21);g.lineTo(p[0]+p[2]*21,p[1]+p[3]*21)}g.stroke();
 },
 draw(g){
  const cs=this.cs,t=this.t,Wd=this.cols*cs,Hd=this.rows*cs,Lx=this.gx-RM,Rx=this.gx+Wd+RM,By=this.gy+Hd+RM;
  const big=this.big,cam=this.cam;
  /* everything in the lot is drawn through L0(): shifted by the camera and, in Big, cut off where it would slide under the street */
  const L0=noClip=>{g.save();if(big&&!noClip){g.beginPath();g.rect(-40,366,LW+80,LH);g.clip()}g.translate(0,-cam)};
  g.save();if(this.shake>0)g.translate(Math.sin(t*70)*this.shake*8,0);
  this.drawScene(g,{Lx,Rx,By});
  bush(g,22,206,12);bush(g,44,236,9);bush(g,378,238,9);
  /* waiting sign */
  g.fillStyle='rgba(40,40,70,.18)';rr(g,60,204,122,36,12);g.fill();g.fillStyle='#2f3b66';rr(g,58,200,122,36,12);g.fill();g.fillStyle='#46548c';rr(g,61,203,116,14,9);g.fill();
  const grp=[];for(const p of this.q){const l=grp[grp.length-1];if(l&&l.c===p.c)l.n++;else{if(grp.length===3)break;grp.push({c:p.c,n:1})}}
  g.textAlign='left';g.textBaseline='middle';
  grp.forEach((o,i)=>{const cx=80+i*40;g.globalAlpha=i?.75:1;blit(g,pspr(o.c),cx-9,i?224:225+Math.sin(t*6)*1.2,i?.9:1.2);g.font=`800 ${i?13:17}px "Baloo 2",sans-serif`;g.fillStyle='#fff';g.fillText(o.n,cx+1,220);
   if(i<grp.length-1){g.strokeStyle='rgba(255,255,255,.5)';g.lineWidth=2;g.lineCap=g.lineJoin='round';g.beginPath();g.moveTo(cx+21,215);g.lineTo(cx+25,220);g.lineTo(cx+21,225);g.stroke()}});
  g.globalAlpha=1;if(!grp.length){g.font='800 15px "Baloo 2",sans-serif';g.fillStyle='#fff';g.fillText('All aboard!',76,219)}
  /* crowd, back to front */
  const n=Math.min(this.q.length,Math.ceil(PLEN/GAP)+3),ppl=[];
  for(let i=0;i<n;i++){const p=this.q[i],xy=ppos(p.d,p.lane);const f=grp.length&&i<grp[0].n;if(xy)ppl.push([xy[1]+Math.sin(t*5+p.ph)*.8-(f?Math.abs(Math.sin(t*6+i*.7))*2.4:0),xy[0],p.c,f?1.2:1])}
  ppl.sort((a,b)=>a[0]-b[0]);for(const p of ppl)blit(g,pspr(p[2]),p[1],p[0],p[3]);
  /* bays */
  g.fillStyle='#4b5366';g.fillRect(-20,252,LW+40,80);
  g.fillStyle='#dfe4ec';g.fillRect(-20,249,LW+40,5);
  for(let k=0;k<4;k++){g.fillStyle=k%2?'#2b1d3a':'#ffd23f';g.fillRect(176+k*12,249,12,5)}
  const open=this.openBays(),pulse=.5+.5*Math.sin(t*9);
  g.lineWidth=2.5;g.lineCap='round';
  for(let i=0;i<this.slotsN;i++){const x=this.sx(i),em=!this.slots[i];
   g.strokeStyle=open===0?`rgba(255,${90+pulse*60},${90+pulse*60},.95)`:open===1&&em?`rgba(255,${210+pulse*30},80,.95)`:'rgba(255,255,255,.7)';
   g.beginPath();g.moveTo(x-26,328);g.lineTo(x-26,264);g.quadraticCurveTo(x-26,258,x-20,258);g.lineTo(x+20,258);g.quadraticCurveTo(x+26,258,x+26,264);g.lineTo(x+26,328);g.stroke();
   if(em){g.fillStyle='rgba(255,255,255,.1)';label(g,'P',x,BAYY,22,'rgba(255,255,255,.16)','',0)}}
  /* street + ring road */
  const ring=()=>{g.beginPath();g.moveTo(Lx,STREET);g.arcTo(Lx,By,Rx,By,16);g.arcTo(Rx,By,Rx,STREET,16);g.lineTo(Rx,STREET)};
  g.lineCap='butt';L0();ring();g.strokeStyle='#93a0b5';g.lineWidth=PW;g.stroke();ring();g.strokeStyle='#59627a';g.lineWidth=PW-4;g.stroke();g.restore();
  g.fillStyle='#93a0b5';g.fillRect(-20,330,LW+40,36);g.fillStyle='#59627a';g.fillRect(-20,332,LW+40,32);
  g.fillStyle='#59627a';g.fillRect(Lx-PW/2+2,STREET,PW-4,18);g.fillRect(Rx-PW/2+2,STREET,PW-4,18);
  g.strokeStyle='rgba(255,255,255,.35)';g.lineWidth=1.6;g.setLineDash([9,9]);g.beginPath();g.moveTo(-20,STREET);g.lineTo(LW+20,STREET);g.stroke();L0();ring();g.stroke();g.restore();g.setLineDash([]);
  /* lot surface */
  L0();
  g.fillStyle='rgba(30,40,60,.18)';rr(g,this.gx-5,this.gy-3,Wd+10,Hd+10,11);g.fill();
  g.fillStyle='#d6dce7';rr(g,this.gx-5,this.gy-5,Wd+10,Hd+10,11);g.fill();
  g.strokeStyle='#bcc5d4';g.lineWidth=2;rr(g,this.gx-4,this.gy-4,Wd+8,Hd+8,10);g.stroke();
  g.strokeStyle='rgba(255,255,255,.8)';g.lineWidth=1.6;g.lineCap='round';g.beginPath();
  for(let r=1;r<this.rows;r++)for(let c=1;c<this.cols;c++){const x=this.gx+c*cs,y=this.gy+r*cs;g.moveTo(x-3,y);g.lineTo(x+3,y);g.moveTo(x,y-3);g.lineTo(x,y+3)}g.stroke();
  if(this.cleared){const a=clamp(this.clearT*3,0,1),s=1+(1-smooth(a))*.6,x=LW/2,y=big?530+cam:this.gy+Hd/2;g.save();g.globalAlpha=a;g.translate(x,y-8);g.scale(s,s);
   g.fillStyle='#2ed573';dot(g,0,0,34);g.strokeStyle='#fff';g.lineWidth=8;g.lineCap=g.lineJoin='round';g.beginPath();g.moveTo(-15,1);g.lineTo(-4,12);g.lineTo(16,-11);g.stroke();
   label(g,'Lot empty!',0,56,22,'#fff','#2b1d3a',5);g.restore()}
  /* cars in the lot */
  const want=this.want(),W0=cs*.74,hv=this.hint&&this.hint.state==='grid'?this.hint:null;
  for(const v of this.vs){if(v.state!=='grid')continue;
   let[x,y]=this.gpos(v);const[dx,dy,ang]=DIRS[v.dir];if(big&&(y-cam<300||y-cam>830))continue;
   if(v.bt<1){const o=Math.sin(v.bt*Math.PI)*v.bd;x+=dx*o;y+=dy*o}
   if(v.hit>0){const o=Math.sin(v.hit*20)*v.hit*2.5;x+=dy*o;y+=dx*o}
   const sc=1+Math.max(0,v.drop)*.35+(v===hv?.04+.04*Math.sin(t*7):0);
   if(v===hv){g.save();g.translate(x,y);g.rotate(ang);g.strokeStyle=`rgba(255,255,255,${.6+.4*Math.sin(t*7)})`;g.lineWidth=3;rr(g,-W0/2-3,-(v.len*cs-cs*.2)/2-3,W0+6,v.len*cs-cs*.2+6,W0*.36);g.stroke();g.restore()}
   car(g,x,y,ang,W0,v.len*cs-cs*.2,v.hid?'#8a93a6':v.color,{big:v.len===3,arrow:1,flash:v.flash,sx:sc,sy:sc,alpha:1-Math.max(0,v.drop)*.5,glow:v.color===want&&!v.hid&&v!==hv?.4+.25*Math.sin(t*5):0});
   if(v.hid){const k=v.len*cs/2-cs*.42,bx=x-dx*k,by=y-dy*k;g.fillStyle='#2b1d3a';dot(g,bx,by,cs*.24);g.fillStyle='#ffd23f';dot(g,bx,by,cs*.19);label(g,'?',bx,by+.5,cs*.3,'#2b1d3a','',0)}}
  g.restore();
  if(big&&this.camMax>0){ /* shadow under the street, scroll thumb, and a pointer to a needed car that is off screen */
   if(cam>1){const sh=g.createLinearGradient(0,366,0,380);sh.addColorStop(0,'rgba(20,25,45,.28)');sh.addColorStop(1,'rgba(20,25,45,0)');g.fillStyle=sh;g.fillRect(-20,366,LW+40,14)}
   const vh=328,th=Math.max(40,316*vh/(vh+this.camMax)),ty=372+(316-th)*cam/this.camMax;g.fillStyle='rgba(43,29,58,.14)';rr(g,LW-7,372,4,316,2);g.fill();g.fillStyle='rgba(43,29,58,.5)';rr(g,LW-7,ty,4,th,2);g.fill();
   let up=false,dn=false,vis=false;for(const v of this.vs){if(v.state!=='grid'||v.hid||v.color!==want||this.block(v,this.occ))continue;const y=this.gpos(v)[1]-cam;if(y<372)up=true;else if(y>690)dn=true;else vis=true}
   if(!vis&&(up||dn)&&want){const y=dn?676:386,d=dn?1:-1,b=Math.sin(t*6)*2.5*d;g.fillStyle='rgba(20,25,45,.3)';rr(g,LW/2-21,y-11+b+2,42,22,11);g.fill();g.fillStyle=want;rr(g,LW/2-21,y-11+b,42,22,11);g.fill();
    g.strokeStyle='#fff';g.lineWidth=3.2;g.lineCap=g.lineJoin='round';g.beginPath();g.moveTo(LW/2-7,y-3*d+b);g.lineTo(LW/2,y+4*d+b);g.lineTo(LW/2+7,y-3*d+b);g.stroke()}}
  /* cars on the road and in bays */
  for(const v of this.vs){
   if(v.state==='drive'){const[w,l,u]=this.dims(v),o={big:v.len===3,arrow:clamp(1-u*2.2,0,1)};
    /* in the lot a moving car scrolls with it; from the street edge up it is on the fixed part of the screen */
    if(v.y>STREET+40){if(!big||(v.y-cam>300&&v.y-cam<830)){L0(cam<.5);car(g,v.x,v.y,v.ang,w,l,v.color,o);g.restore()}}
    else{if(cam>.5)o.alpha=clamp((STREET+40-v.y)/22,0,1);car(g,v.x,v.y,v.ang,w,l,v.color,o)}}
   else if(v.state==='parked'||v.state==='leave'){const q=Math.max(0,v.sq),x=v.state==='parked'?this.sx(v.slot):v.x,y=v.state==='parked'?BAYY:v.y;
    car(g,x,y,v.ang,PW-2,v.len===3?66:54,v.color,{big:v.len===3,seats:{cap:v.cap,got:v.got},sx:1+q*.08,sy:1-q*.06})}
   if(v.state==='parked'){const x=this.sx(v.slot);g.fillStyle='rgba(20,25,45,.3)';dot(g,x+15,BAYY+27,9.5);g.fillStyle='#fff';dot(g,x+15,BAYY+26,9.5);
    g.font='800 12px Nunito,sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillStyle=shade(v.color,-.45);g.fillText(v.cap-v.got,x+15,BAYY+26.5)}
  }
  for(const w of this.walkers){const u=Math.min(1,w.t),[tx,ty]=this.seatXY(w.v,w.i),x=lerp(200,tx,smooth(u)),y=lerp(250,ty+5,u)-Math.sin(u*Math.PI)*18;blit(g,pspr(w.c),x,y,lerp(1.15,.7,clamp((u-.55)/.45,0,1))+Math.sin(u*Math.PI)*.15)}
  L0();this.fxL.draw(g);g.restore();
  this.fx.draw(g);
  if(hv){const[x,y]=this.gpos(hv),pr=Math.max(0,Math.sin(t*5));if(!big||(y-cam>372&&y-cam<700))hand(g,x,y-cam,pr);if(pr>.9&&Math.sin((t-.02)*5)<=.9*1)this.fxL.ring(x,y,10,'rgba(255,255,255,.9)')}
  g.restore();
  this.fxS.draw(g);
  if(this.intro>0){const a=clamp(this.intro*2,0,1),s=1+Math.max(0,this.intro-1.4)*2;g.globalAlpha=a;g.save();g.translate(LW/2,300);g.scale(s,s);label(g,'Level '+this.level,0,0,46,'#fff','#2b1d3a',9);g.restore();g.globalAlpha=1}
  if(this.winT>0){const u=clamp(this.winT/.35,0,1),s=.5+smooth(u)*.5+Math.max(0,.2-Math.abs(this.winT-.35))*.8;g.globalAlpha=u;g.save();g.translate(LW/2,150);g.scale(s,s);label(g,'Everyone got a ride!',0,0,32,'#ffd23f','#2b1d3a',8);g.restore();g.globalAlpha=1}
 },
 /* animated card picture for the menu (320x180) */
 art(g,t){
  g.fillStyle='#f4efe6';g.fillRect(0,0,320,180);
  g.strokeStyle='rgba(120,95,60,.09)';g.lineWidth=1;g.beginPath();for(let x=4;x<320;x+=28){g.moveTo(x,0);g.lineTo(x,92)}g.stroke();
  g.fillStyle='rgba(60,50,40,.16)';g.fillRect(0,25,320,54);g.fillStyle='#8f9bb1';g.fillRect(0,21,320,54);g.fillStyle='#e9edf4';g.fillRect(0,24.5,320,47);
  const off=t*16;g.strokeStyle='rgba(110,125,150,.2)';g.lineWidth=1.6;g.beginPath();for(let x=(off%14)-14;x<320;x+=14){g.moveTo(x,27);g.lineTo(x,69)}g.stroke();
  const base=Math.floor(off/4),fr=off%4,cols=[COL[0],COL[1],COL[3],COL[2]];
  for(const lane of[0,1,2])for(let k=0;k<92;k++){const gi=base-k;if(((gi%3)+3)%3!==lane)continue;const x=330-k*4+fr-4,c=cols[((Math.floor(gi/15)%4)+4)%4];blit(g,pspr(c),x,34+lane*14+Math.sin(t*5+gi)*.8)}
  g.fillStyle='#4b5366';g.fillRect(0,92,320,88);g.fillStyle='#dfe4ec';g.fillRect(0,90,320,5);
  g.strokeStyle='rgba(255,255,255,.7)';g.lineWidth=2.5;g.lineCap='round';
  for(let i=0;i<5;i++){const x=44+i*58;g.beginPath();g.moveTo(x-25,180);g.lineTo(x-25,108);g.quadraticCurveTo(x-25,102,x-19,102);g.lineTo(x+19,102);g.quadraticCurveTo(x+25,102,x+25,108);g.lineTo(x+25,180);g.stroke()}
  const fill=Math.floor(t*2.5)%11;
  car(g,44,140,0,34,56,COL[0],{seats:{cap:6,got:6}});car(g,102,143,0,34,68,COL[1],{big:true,seats:{cap:10,got:Math.min(10,fill)}});car(g,160,140,0,34,56,COL[3],{seats:{cap:6,got:2}});
  car(g,276,140,0,34,56,COL[2],{arrow:1});
 }
};
AP.register('lot',Lot,{title:'Lot Rush',blurb:"Tap a car and it drives out along its arrow, if nothing's in the way. It parks, and the crowd of matching colour climbs in. Run out of parking spots and everyone's stuck.",big:true});
/* mouse wheel scrolls the Big lot */
AP.$('#cv').addEventListener('wheel',e=>{if(AP.getScene&&AP.getScene()===Lot&&Lot.big&&Lot.camMax>0){Lot.cam=clamp(Lot.cam+e.deltaY,0,Lot.camMax);Lot.camV=0;Lot.sweep=0;Lot.hintPan=null;e.preventDefault()}},{passive:false});
})();
