'use strict';
/* Dig Deal: carve a channel through sand so the marbles pour into the mine cart. */
(()=>{
const AP=window.AP;
const{LW,LH,TAU,COL,clamp,lerp,store,shade,rr,dot,ell,label,sfx,FX,modal,hud,setPill,dock}=AP;
const LIFT=22,CS=5,GW=80,R=6,D2=12,DIGR=15,TOPY=60,FLH=20,GAP=36,H=1/120,GRAV=900,VMAX=400;
const ROW0=TOPY/CS;
/* board geometry: Small is one screen; Big is a shaft DY deeper (WH tall) that the camera scrolls through */
const BIGDY=760;
let BIG=false,DY=0,WH=LH,FLOOR=650,GH=152,ROWF=FLOOR/CS,ROWF1=(FLOOR+FLH)/CS;
function setGeo(big){BIG=!!big;DY=BIG?BIGDY:0;WH=LH+DY;FLOOR=650+DY;GH=WH/CS;ROWF=FLOOR/CS;ROWF1=(FLOOR+FLH)/CS}
const OX=[],OY=[];for(let k=0;k<8;k++){OX.push(Math.cos(k*TAU/8)*R);OY.push(Math.sin(k*TAU/8)*R)}
function mulberry(a){return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
function samples(route,step){const o=[];for(let i=0;i<route.length-1;i++){const a=route[i],b=route[i+1],d=Math.hypot(b[0]-a[0],b[1]-a[1]),n=Math.max(1,Math.ceil(d/step));for(let k=0;k<n;k++)o.push([a[0]+(b[0]-a[0])*k/n,a[1]+(b[1]-a[1])*k/n])}o.push(route[route.length-1]);return o}
const inPocket=(p,x,y)=>{const dx=Math.abs(x-(p.x+p.w/2));if(dx>p.w/2||y<p.y)return false;const yr=p.y+p.h-p.bowl;if(y<=yr)return true;const u=dx/(p.w/2),v=(y-yr)/p.bowl;return u*u+v*v<=1};

/* ---------- the simulation (no drawing; also used to prove each level) ---------- */
class World{
 constructor(def,quiet){
  this.def=def;this.quiet=!!quiet;this.ev=[];this.crumbs=[];this.t=0;this.delivered=0;this.popped=0;this.used=0;this.budget=def.budget||Infinity;
  /* the settled start is the same every time, so later tries copy it instead of settling again */
  const sn=def._snap;if(sn&&sn.n===GW*GH){this.c=sn.c.slice();this.D=sn.D.slice();this.saws=def.saws.map(s=>Object.assign({cx:s.x,cy:s.y},s));this.balls=sn.b.map(b=>Object.assign({},b));this.delivered=sn.del;this.popped=sn.pop;return}
  const c=this.c=new Uint8Array(GW*GH);
  for(let y=ROW0;y<ROWF;y++)for(let x=0;x<GW;x++)c[y*GW+x]=1;
  for(let y=0;y<GH;y++){c[y*GW]=c[y*GW+1]=c[y*GW+GW-2]=c[y*GW+GW-1]=2}
  for(let y=ROWF;y<ROWF1;y++)for(let x=0;x<GW;x++)if(Math.abs(x*CS+2.5-def.bx)>GAP)c[y*GW+x]=2;
  for(const r of def.rocks)this.raster(r,2);
  const p=def.pocket;
  for(let y=ROW0;y<ROWF;y++)for(let x=2;x<GW-2;x++){const px=x*CS+2.5,py=y*CS+2.5,i=y*GW+x;if(c[i]!==1)continue;
   if(inPocket(p,px,py)){c[i]=0;continue}
   for(const q of def.cav){let dx,dy;if(q.x2==null){dx=px-q.x;dy=py-q.y}else{const ex=q.x2-q.x,ey=q.y2-q.y,u=clamp(((px-q.x)*ex+(py-q.y)*ey)/(ex*ex+ey*ey||1),0,1);dx=px-q.x-ex*u;dy=py-q.y-ey*u}if(dx*dx+dy*dy<=q.r*q.r){c[i]=0;break}}}
  this.D=new Float32Array(GW*GH);this.updD(0,0,GW-1,GH-1);
  this.saws=def.saws.map(s=>Object.assign({cx:s.x,cy:s.y},s));
  const rng=mulberry(def.seed*31+7),B=this.balls=[];
  const per=9,rows=Math.ceil(def.nLive/per);
  for(let i=0;i<def.nLive;i++){const row=Math.floor(i/per),col=i%per,inRow=Math.min(per,def.nLive-row*per);
   const x=p.x+p.w/2+(col-(inRow-1)/2)*12.1+(rng()-.5)*.6,y=p.y+p.h-p.bowl-4-(rows-1-row)*11+(rng()-.5)*.6-(row===0?0:0);
   B.push({x,y,px:x,py:y,vx:0,vy:0,c:def.pal[Math.floor(rng()*def.pal.length)],grey:false,dead:0,hit:0})}
  const GO=[[0,0],[12.2,0],[-12.2,0],[6.1,10.6],[-6.1,10.6],[6.1,-10.6],[-6.1,-10.6]];
  for(const q of def.greys)for(let i=0;i<q.n;i++){const x=q.x+GO[i][0],y=q.y+GO[i][1];B.push({x,y,px:x,py:y,vx:0,vy:0,c:def.pal[Math.floor(rng()*def.pal.length)],grey:true,dead:0,hit:0})}
  for(let i=0;i<300;i++)this.step();this.t=0;this.ev.length=0;
  def._snap={n:GW*GH,c:this.c.slice(),D:this.D.slice(),b:this.balls.map(b=>Object.assign({},b)),del:this.delivered,pop:this.popped};
 }
 raster(r,v){const c=this.c;if(r.r!=null){for(let y=Math.max(0,Math.floor((r.y-r.r)/CS));y<=Math.min(GH-1,Math.ceil((r.y+r.r)/CS));y++)for(let x=Math.max(0,Math.floor((r.x-r.r)/CS));x<=Math.min(GW-1,Math.ceil((r.x+r.r)/CS));x++){const dx=x*CS+2.5-r.x,dy=y*CS+2.5-r.y;if(dx*dx+dy*dy<=r.r*r.r)c[y*GW+x]=v}}
  else for(let y=Math.max(0,Math.round(r.y/CS));y<Math.min(GH,Math.round((r.y+r.h)/CS));y++)for(let x=Math.max(0,Math.round(r.x/CS));x<Math.min(GW,Math.round((r.x+r.w)/CS));x++)c[y*GW+x]=v}
 sol(x,y){return x<0||x>=GW||y>=GH?1:y<0?0:this.c[y*GW+x]?1:0}
 updD(x0,y0,x1,y1){x0=Math.max(0,x0-1);y0=Math.max(0,y0-1);x1=Math.min(GW-1,x1+1);y1=Math.min(GH-1,y1+1);const D=this.D;
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){D[y*GW+x]=(this.sol(x,y)*4+(this.sol(x-1,y)+this.sol(x+1,y)+this.sol(x,y-1)+this.sol(x,y+1))*2+this.sol(x-1,y-1)+this.sol(x+1,y-1)+this.sol(x-1,y+1)+this.sol(x+1,y+1))/16}}
 sd(x,y){let fx=x/CS-.5,fy=y/CS-.5;if(fx<0)fx=0;else if(fx>GW-1.001)fx=GW-1.001;if(fy<0)fy=0;else if(fy>GH-1.001)fy=GH-1.001;const ix=fx|0,iy=fy|0,u=fx-ix,v=fy-iy,D=this.D,i=iy*GW+ix;
  return(D[i]*(1-u)+D[i+1]*u)*(1-v)+(D[i+GW]*(1-u)+D[i+GW+1]*u)*v}
 left(){return Math.max(0,this.budget-this.used)}
 /* clear a disc of sand; returns the number of cells removed (0 when the budget is gone) */
 dig(x,y,r=DIGR){if(this.used>=this.budget)return 0;const c=this.c;let n=0;
  const x0=Math.max(2,Math.floor((x-r)/CS)),x1=Math.min(GW-3,Math.ceil((x+r)/CS)),y0=Math.max(ROW0,Math.floor((y-r)/CS)),y1=Math.min(ROWF-1,Math.ceil((y+r)/CS));
  for(let cy=y0;cy<=y1;cy++)for(let cx=x0;cx<=x1;cx++){const i=cy*GW+cx;if(c[i]!==1)continue;const dx=cx*CS+2.5-x,dy=cy*CS+2.5-y;if(dx*dx+dy*dy<=r*r){c[i]=0;n++}}
  if(!n)return 0;this.updD(x0,y0,x1,y1);
  /* slivers too thin to hold a ball crumble away for free */
  let cr=0;for(let cy=Math.max(ROW0,y0-1);cy<=Math.min(ROWF-1,y1+1);cy++)for(let cx=Math.max(2,x0-1);cx<=Math.min(GW-3,x1+1);cx++){const i=cy*GW+cx;if(c[i]===1&&(this.D[i]<.45||(cy-2>=ROW0&&(!c[i-GW]||!c[i-2*GW])&&(!c[i+GW]||!c[i+2*GW]))||((!c[i-1]||!c[i-2])&&(!c[i+1]||!c[i+2])))){c[i]=0;cr++;if(!this.quiet)this.crumbs.push(cx*CS+2.5,cy*CS+2.5)}}
  if(cr)this.updD(x0-2,y0-2,x1+2,y1+2);
  this.used+=n;return n}
 collide(b){let md=.5,mk=-1;for(let k=0;k<8;k++){const d=this.sd(b.x+OX[k],b.y+OY[k]);if(d>md){md=d;mk=k}}
  if(mk<0)return false;const sx=b.x+OX[mk],sy=b.y+OY[mk];
  let gx=this.sd(sx+2.5,sy)-this.sd(sx-2.5,sy),gy=this.sd(sx,sy+2.5)-this.sd(sx,sy-2.5),gl=Math.hypot(gx,gy),dep;
  if(gl<.02){gx=OX[mk];gy=OY[mk];gl=R;dep=2}else dep=Math.min(3,(md-.5)/gl*5);
  b.x-=gx/gl*dep;b.y-=gy/gl*dep;return true}
 step(){const B=this.balls,n=B.length;this.t+=H;
  for(const s of this.saws){let u=0;if(s.duty){const p=((this.t/s.per+s.ph)%1+1)%1;u=p<s.duty?0:.5-.5*Math.cos((p-s.duty)/(1-s.duty)*TAU)}else if(s.per)u=.5-.5*Math.cos((this.t/s.per+s.ph)*TAU);s.cx=s.x+(s.x2-s.x)*u;s.cy=s.y+(s.y2-s.y)*u}
  for(let i=0;i<n;i++){const b=B[i];b.hit=0;if(b.grey){b.px=b.x;b.py=b.y;b.vx=b.vy=0;continue}b.vy+=GRAV*H;const v=Math.hypot(b.vx,b.vy);if(v>VMAX){b.vx*=VMAX/v;b.vy*=VMAX/v}b.px=b.x;b.py=b.y;b.x+=b.vx*H;b.y+=b.vy*H;b.nb=0}
  for(let it=0;it<4;it++){
   for(let i=0;i<n;i++){const a=B[i];for(let j=i+1;j<n;j++){const b=B[j];let dx=b.x-a.x;if(dx>D2||dx<-D2)continue;let dy=b.y-a.y;if(dy>D2||dy<-D2)continue;let d2=dx*dx+dy*dy;if(d2>=D2*D2)continue;
     if(d2<1e-6){dx=.01;dy=.01;d2=.0002}if(a.grey&&b.grey)continue;a.nb=b.nb=1;if(a.grey!==b.grey){const w=a.grey?a:b;w.grey=false;if(!this.quiet)this.ev.push({t:'wake',x:w.x,y:w.y,c:w.c})}
     const d=Math.sqrt(d2),o=(D2-d)*.45/d;a.x-=dx*o;a.y-=dy*o;b.x+=dx*o;b.y+=dy*o}}
   for(let i=0;i<n;i++)if(!B[i].grey&&this.collide(B[i]))B[i].hit=1}
  let gone=false;
  for(let i=0;i<n;i++){const b=B[i];if(b.grey)continue;
   /* a marble resting on a near-flat floor creeps towards the lower side instead of stalling */
   if(b.vx*b.vx+b.vy*b.vy>400)b.cr=0;if(b.hit&&!b.nb&&(b.cr|0)<600&&Math.abs(b.x-b.px)<.03&&Math.abs(b.y-b.py)<.03){b.cr=(b.cr|0)+1;const l=this.sd(b.x-7,b.y+R+2),r=this.sd(b.x+7,b.y+R+2);if(l-r>.1)b.x+=.025;else if(r-l>.1)b.x-=.025}
   let vx=(b.x-b.px)/H,vy=(b.y-b.py)/H;const v2=vx*vx+vy*vy;
   if(v2<1){b.x=b.px;b.y=b.py;vx=vy=0}else{const k=b.hit?.9965:.9988;vx*=k;vy*=k}
   b.vx=vx;b.vy=vy;
   if(b.y>FLOOR+FLH+5){b.dead=1;gone=true;this.delivered++;if(!this.quiet)this.ev.push({t:'got',x:b.x,y:b.y,c:b.c,vy:b.vy});continue}
   for(const s of this.saws){const dx=b.x-s.cx,dy=b.y-s.cy,rr2=s.r+R-1.5;if(dx*dx+dy*dy<rr2*rr2){b.dead=2;break}}
   if(!b.dead)for(const s of this.def.spikes)if(b.x>s.x-2&&b.x<s.x+s.w+2&&b.y>s.y-9-R+2&&b.y<s.y+2){b.dead=2;break}
   if(b.dead===2){gone=true;this.popped++;if(!this.quiet)this.ev.push({t:'pop',x:b.x,y:b.y,c:b.grey?'#aab':b.c})}}
  if(gone)this.balls=B.filter(b=>!b.dead)}
 slow(lim=100){for(const b of this.balls)if(b.vx*b.vx+b.vy*b.vy>lim)return false;return true}
 /* cells from which a ball could still roll to the gap if all sand were dug (rock only blocks) */
 reach(){const r=new Uint8Array(GW*GH),q=[],c=this.c;
  for(let x=2;x<GW-2;x++)if(c[ROWF*GW+x]!==2){for(let y=ROWF-1;y<GH;y++){const i=y*GW+x;r[i]=1;if(y===ROWF-1)q.push(i)}}
  while(q.length){const i=q.pop(),x=i%GW,y=(i/GW)|0;if(y<=0)continue;for(const s of[-1,1])for(let d=0;d<=6;d++){const nx=x+s*d;if(nx<0||nx>=GW||c[(y-1)*GW+nx]===2)break;const j=(y-1)*GW+nx;if(!r[j]){r[j]=1;q.push(j)}}}
  return r}
 /* fewest sand cells that must go for a marble in each cell to get down to the gap (65535: walled in by rock) */
 costMap(){const d=new Uint16Array(GW*GH).fill(65535),c=this.c,bk=[[]];let cur=0;
  for(let x=2;x<GW-2;x++)if(c[ROWF*GW+x]!==2){d[ROWF*GW+x]=0;bk[0].push(ROWF*GW+x)}
  for(;cur<bk.length;cur++){const q=bk[cur];if(!q)continue;for(let k=0;k<q.length;k++){const i=q[k];if(d[i]!==cur)continue;const x=i%GW,y=(i/GW)|0;
    for(const[ox,oy]of[[0,-1],[-1,-1],[1,-1],[-1,0],[1,0]]){const nx=x+ox,ny=y+oy;if(nx<2||nx>=GW-2||ny<ROW0-1)continue;const j=ny*GW+nx;if(c[j]===2)continue;
     if(ox&&oy&&c[y*GW+nx]===2&&c[ny*GW+x]===2)continue;const nd=cur+(c[j]===1?1:0);if(nd<d[j]){d[j]=nd;(bk[nd]||(bk[nd]=[])).push(j)}}}}
  return d}
 /* how many marbles could still be delivered with the digging power that is left */
 outlook(){const d=this.costMap(),left=this.budget-this.used;let ok=0,rock=0,deep=0;
  for(const b of this.balls){const cx=clamp((b.x/CS)|0,0,GW-1),cy=clamp((b.y/CS)|0,0,GH-1);let m=65535;
   for(let oy=0;oy<=1;oy++)for(let ox=-1;ox<=1;ox++){const v=d[Math.min(GH-1,cy+oy)*GW+clamp(cx+ox,0,GW-1)];if(v<m)m=v}
   if(m===65535)rock++;else if(m*3>left)deep++;else ok++}
  return{n:this.delivered+ok,rock,deep}}
 potential(r){let n=this.delivered;for(const b of this.balls){const cx=clamp((b.x/CS)|0,0,GW-1),cy=clamp((b.y/CS)|0,0,GH-1);if(r[cy*GW+cx])n++}return n}
}

/* ---------- level generation: a safe route first, hazards around it, then proof by simulation ---------- */
const TUNE=(typeof process!=='undefined'&&process.env.DIGT?process.env.DIGT.split(',').map(Number):[30,21,2.4,1.7,.55,.82,16,1.6]);
function runSim(def,pts,stopAt,rel){const w=new World(Object.assign({},def,{budget:0}),true),sw=rel!=null&&def.saws.find(s=>s.duty);
 if(sw){const K=8;for(let i=K;i<pts.length;i++)w.dig(pts[i][0],pts[i][1]);for(let i=0;i<120*12;i++){w.step();const p=((w.t/sw.per+sw.ph)%1+1)%1;if(w.t>1&&Math.abs(p-rel)<.004)break}for(let i=0;i<K;i++)w.dig(pts[i][0],pts[i][1])}
 else for(const p of pts)w.dig(p[0],p[1]);
 let still=0;for(let i=0;i<120*(BIG?64:32);i++){w.step();if(w.delivered>=stopAt||!w.balls.length)break;if(i%30===0){still=w.slow(60)?still+1:0;if(still>5)break}}
 return{delivered:w.delivered,cost:w.used,popped:w.popped}}
function build(L,att,fast,known){
 const rng=mulberry(L*7919+att*104729+11),rr_=(a,b)=>a+rng()*(b-a),ri=(a,b)=>a+Math.floor(rng()*(b-a+1));
 const t=clamp((L-1)/19,0,1),t10=clamp((L-10)/10,0,1),clear=L<10?lerp(TUNE[0],TUNE[1],t):lerp(lerp(TUNE[0],TUNE[1],9/19),TUNE[6],t10);
 const nLive=BIG?Math.min(64,Math.round(24+L*2.2)):Math.min(40,Math.round(15+L*1.4));
 const nG=BIG?(L<3?0:L<9?2:4):L<3?0:L<9?1:2;
 const px=L===1?200:Math.round(rr_(84,316));
 let bx;if(L===1)bx=px;else{const lo=L<3?55:L<5?85:115,hi=L<3?90:240;let k=0;do{bx=Math.round(px+(rng()<.5?-1:1)*rr_(lo,hi))}while((bx<58||bx>342)&&++k<60);if(bx<58||bx>342)bx=px<200?px+lo+10:px-lo-10}
 const rows=Math.ceil(nLive/9),pocket={x:px-56,y:76,w:112,h:rows*11+8+30,bowl:30};
 const S=[px,pocket.y+pocket.h-5],E0=[bx,614+DY],E=[bx,FLOOR+8];
 const m=BIG?(L<=2?1:L<=6?3:L<=13?5:7):L<=2?0:L<=6?1:L<=13?2:3;
 let route=null;
 for(let k=0;k<400&&!route;k++){const pts=[S];let ok=true;
  for(let i=0;i<m;i++){const y=lerp(250,535+DY,m===1?.45:(i+.5)/m)+rr_(-18,18),x=rr_(46,354);pts.push([x,y])}
  pts.push(E0);
  for(let i=1;i<pts.length;i++){const dx=Math.abs(pts[i][0]-pts[i-1][0]),dy=pts[i][1]-pts[i-1][1];if(dy<40||dx>1.45*dy)ok=false;if(k<300&&L>=5&&i<pts.length-1&&dx<45)ok=false}
  if(ok&&m&&k<300){const y=pts[1][1],lx=lerp(S[0],E0[0],(y-S[1])/(E0[1]-S[1]));if(Math.abs(pts[1][0]-lx)<78)ok=false}
  if(ok){pts.push(E);route=pts}}
 if(!route)route=[S,E0,E];
 const rs=samples(route,4);
 const dRect=(x,y,w,h)=>{let b=1e9;for(const s of rs){const d=Math.hypot(Math.max(Math.abs(s[0]-(x+w/2))-w/2,0),Math.max(Math.abs(s[1]-(y+h/2))-h/2,0));if(d<b)b=d}return b};
 const dPt=(x,y)=>{let b=1e9;for(const s of rs){const d=Math.hypot(s[0]-x,s[1]-y);if(d<b)b=d}return b};
 const def={L,seed:L*131+att,px,bx,nLive,pocket,route,rocks:[],spikes:[],saws:[],cav:[],greys:[],cups:[],pal:[],budget:0};
 const pc=AP.shuffle?[0,1,2,3,4,5,6,7]:[0,1,2,3];for(let i=pc.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[pc[i],pc[j]]=[pc[j],pc[i]]}def.pal=pc.slice(0,3).map(i=>COL[i]);
 const obs=[{x:px,y:pocket.y+pocket.h/2,r:Math.max(74,pocket.h/2+16)}];
 const free=(x,y,r)=>{if(x-r<14||x+r>LW-14||y-r<pocket.y+pocket.h+16||y+r>FLOOR-14)return false;for(const o of obs)if(Math.hypot(o.x-x,o.y-y)<o.r+r+7)return false;return true};
 /* sleeping marbles sit right on the route */
 let len=0;const cum=[0];for(let i=1;i<rs.length;i++){len+=Math.hypot(rs[i][0]-rs[i-1][0],rs[i][1]-rs[i-1][1]);cum.push(len)}
 const at=f=>{const d=f*len;let i=0;while(i<cum.length-1&&cum[i]<d)i++;return rs[i]};
 for(let i=0;i<nG;i++){const f=BIG?.2+(i+.5)/nG*.6+rr_(-.05,.05):nG===1?rr_(.4,.62):i?rr_(.62,.78):rr_(.28,.42),p=at(f),n=ri(4,7);if(p[1]<pocket.y+pocket.h+50||p[1]>590+DY)continue;def.greys.push({x:p[0],y:p[1],n});def.cav.push({x:p[0],y:p[1],r:20.5});obs.push({x:p[0],y:p[1],r:22})}
 const addCup=(cx,cy,spiked)=>{if(dRect(cx-40,cy,80,52)<clear||!free(cx,cy+26,46))return false;def.rocks.push({x:cx-40,y:cy+35,w:80,h:15},{x:cx-40,y:cy,w:15,h:50},{x:cx+25,y:cy,w:15,h:50});def.cups.push({x:cx,y:cy});if(spiked)def.spikes.push({x:cx-25,y:cy+35,w:50});obs.push({x:cx,y:cy+26,r:46});return true};
 const addSlab=(cx,cy,w,spiked)=>{if(dRect(cx-w/2,cy-(spiked?10:0),w,15+(spiked?10:0))<clear||!free(cx,cy+7,w/2+4))return false;def.rocks.push({x:cx-w/2,y:cy,w,h:15});if(spiked)def.spikes.push({x:cx-w/2+5,y:cy,w:w-10});obs.push({x:cx,y:cy+7,r:w/2+4});return true};
 const addSaw=(x,y,x2,y2,r,per)=>{for(let k=0;k<=4;k++){const qx=lerp(x,x2,k/4),qy=lerp(y,y2,k/4);if(dPt(qx,qy)<clear+r+2||!free(qx,qy,r+4))return false}
  def.saws.push({x,y,x2,y2,r,per,ph:rng()});def.cav.push(per?{x,y,x2,y2,r:r+3.5}:{x,y,r:r+3.5});for(let k=0;k<=4;k++)obs.push({x:lerp(x,x2,k/4),y:lerp(y,y2,k/4),r:r+4});return true};
 /* something nasty straight under the pocket */
 if(L>=4){const ys=[300,360,420,480,250,540];for(let i=ys.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[ys[i],ys[j]]=[ys[j],ys[i]]}
  for(const y of ys){const k=rng();if(L>=8&&k<.35?addSlab(px,y,70,true):(L===5||L>=6&&k<.6)?addSaw(px,y,px,y,14,0):addCup(px,y,L>=12&&k>.8))break}}
 /* a block on the direct line to the cart */
 if(L>=3&&m){const y=route[1][1]+rr_(-20,30),x=lerp(S[0],E0[0],(y-S[1])/(E0[1]-S[1]));if(!addSlab(x,y,rr_(60,84),L>=9&&rng()<.5))def.rocks.length||(free(x,y,20)&&dPt(x,y)>clear+20&&(def.rocks.push({x,y,r:20}),obs.push({x,y,r:20})))
  /* Big: every later bend gets its own block on the straight line past it */
  if(BIG)for(let j=2;j<route.length-2;j++){const a=route[j-1],b=route[j+1],y2=route[j][1]+rr_(-20,30),x2=lerp(a[0],b[0],(y2-a[1])/(b[1]-a[1]||1));addSlab(x2,y2,rr_(60,84),L>=9&&rng()<.5)}}
 /* late levels: a saw that parks beside the corridor and sweeps right across it; time the release of the last plug */
 if(L>=10){const u10=clamp((L-10)/10,0,1),nSw=1;for(let sc=0;sc<nSw;sc++)for(let k=0;k<40;k++){const f=nSw>1?rr_(.12+sc*.8/nSw,.12+(sc+.75)*.8/nSw):BIG?rr_(.15,.35):rr_(.3,.62),p=at(f),j=rs.indexOf(p),q=rs[Math.min(rs.length-1,j+3)],o=rs[Math.max(0,j-3)];if(p[1]<pocket.y+pocket.h+70||p[1]>560+DY)continue;
   let dx=q[0]-o[0],dy=q[1]-o[1];const dl=Math.hypot(dx,dy)||1;dx/=dl;dy/=dl;const nx=-dy,ny=dx,r=13,h=clear+r+8,sd=rng()<.5?1:-1;
   const x=p[0]+nx*h*sd,y=p[1]+ny*h*sd,x2=p[0]-nx*h*sd,y2=p[1]-ny*h*sd;let ok=true;for(let i=0;i<=6;i++){if(!free(lerp(x,x2,i/6),lerp(y,y2,i/6),r+4)){ok=false;break}}
   if(!ok||dPt(x,y)<clear+r||dPt(x2,y2)<clear+r)continue;
   def.saws.push({x,y,x2,y2,r,per:BIG?lerp(7,5.2,u10):lerp(6,4.4,u10),duty:BIG?lerp(.86,.74,u10):lerp(.76,.6,u10),ph:rng()});def.cav.push({x,y,x2,y2,r:r+3.5});for(let i=0;i<=4;i++)obs.push({x:lerp(x,x2,i/4),y:lerp(y,y2,i/4),r:r+4});break}}
 /* late levels: plug the short cuts between bends, so the safe line really has to bend */
 const addRock=(x,y,r)=>{if(dPt(x,y)<clear+r||!free(x,y,r))return false;def.rocks.push({x,y,r});obs.push({x,y,r});return true};
 if(L>=10)for(let i=0;i+2<route.length-1;i+=BIG?2:1){const a=route[i],b=route[i+2],sawFirst=rng()<(BIG?.3:.6);for(const f of[.5,.4,.6,.3,.7]){const x=lerp(a[0],b[0],f),y=lerp(a[1],b[1],f);if(sawFirst?addSaw(x,y,x,y,13,0)||addRock(x,y,16):addRock(x,y,16)||addSaw(x,y,x,y,13,0))break}}
 /* scattered hazards hugging the route */
 const extras=L<3?0:Math.round(lerp(1,8,t)*(BIG?(L<10?2.3:1.25):1)),nMove=BIG?(L>=16?2:L>=10?1:0):L>=16?2:L>=10?1:0;let moved=0;
 for(let e=0;e<extras;e++){for(let k=0;k<50;k++){const x=rr_(30,370),y=rr_(pocket.y+pocket.h+40,612+DY),d=dPt(x,y);if(d>clear+70)continue;const u=rng();
   if(moved<nMove){const horiz=rng()<.6,l=rr_(50,90),x2=horiz?x+l:x,y2=horiz?y:y+l;if(addSaw(x,y,x2,y2,13,rr_(2.4,3.6)-t*.6)){moved++;break}continue}
   if(L>=5&&u<.34){if(addSaw(x,y,x,y,ri(12,15),0))break}
   else if(L>=8&&u<.5){if(addSlab(x,y,rr_(50,70),true))break}
   else if(L>=6&&u<.64){if(addCup(x,y,false))break}
   else if(u<.82){const r=rr_(15,25);if(d>clear+r&&free(x,y,r)){def.rocks.push({x,y,r});obs.push({x,y,r});break}}
   else if(addSlab(x,y,rr_(50,90),false))break}}
 def.total=nLive+def.greys.reduce((a,q)=>a+q.n,0);
 const share=lerp(TUNE[4],TUNE[5],t);def.quota=Math.ceil(share*def.total);const slack=Math.max(2,Math.ceil(def.total*.1));
 /* fast: a baked level only needs the dig cost (the proof was run offline), so skip the slow simulations */
 if(fast&&known){def.cost=0;def.bot=def.total;def.careless=0;def.budget=0;def.ok=true;def.score=0;return def}
 if(fast){const w=new World(Object.assign({},def,{budget:0}),true);for(const p of rs)w.dig(p[0],p[1]);def.cost=w.used;def.bot=def.total;def.careless=0;def.budget=L<4?0:Math.ceil(def.cost*(L<10?lerp(TUNE[2],TUNE[3],t):lerp(lerp(TUNE[2],TUNE[3],9/19),TUNE[7],t10)));def.ok=true;def.score=0;return def}
 let res=runSim(def,rs,def.total);if(def.saws.some(s=>s.duty))for(const rel of[.9,.96,0,.04]){const r2=runSim(def,rs,def.total,rel);if(r2.delivered>res.delivered)res=r2}
 def.bot=res.delivered;def.cost=res.cost;
 const down=[];for(let y=S[1];y<=FLOOR-2;y+=4)down.push([px,y]);
 def.careless=L===1?def.total:runSim(def,down,def.quota).delivered;
 def.budget=L<4?0:Math.ceil(res.cost*(L<10?lerp(TUNE[2],TUNE[3],t):lerp(lerp(TUNE[2],TUNE[3],9/19),TUNE[7],t10)));
 def.ok=res.delivered>=def.quota+slack&&(L<5||def.careless<def.quota);
 def.score=(res.delivered-def.quota)-(L>=5&&def.careless>=def.quota?100:0);
 return def}
/* per level: [layout seed, quota, dig budget from the full proof run], picked offline so a wobbly-fingered bot wins about 100% at level 1 falling to about 50% at level 20, with the quota share rising steadily from 55% to 82% */
const BAKED={1:[0,9],2:[0,11],3:[2,14],4:[1,15],5:[3,16],6:[1,17],7:[23,20],8:[8,21],9:[11,26],10:[4,27,1419],11:[11,28,1096],12:[26,29,1087],13:[3,30,943],14:[6,32,1140],15:[15,33,1112],16:[26,36,1057],17:[5,37,946],18:[66,38,956],19:[65,43,939],20:[32,45,960]};
/* Big boards, picked offline with the same wobbly-finger bot so each level wins about as often as the same Small level: [layout seed, quota, dig budget]; past 20 Big replays 11-20 */
const BAKEDB={1:[0,15],2:[0,16],3:[7,25],4:[0,28,3613],5:[2,27,3224],6:[2,34,3606],7:[11,31,3330],8:[8,34,3201],9:[6,42,3272],10:[9,37,3002],11:[9,40,3104],12:[6,48,2686],13:[4,60,3014],14:[2,48,3144],15:[0,51,2871],16:[2,53,2823],17:[2,64,2886],18:[7,58,2588],19:[5,66,2481],20:[0,55,2421]};
const cache=new Map();
function gen(L){const ck=(BIG?'B':'S')+L;if(cache.has(ck))return cache.get(ck);let best=null;
 const BK=BIG?BAKEDB:BAKED,LB=BIG&&L>20&&BAKEDB[20]?11+(L-21)%10:L;
 if(BK[LB]){best=build(LB,BK[LB][0],true,BIG);best.quota=BK[LB][1];if(BK[LB][2])best.budget=BK[LB][2];cache.set(ck,best);return best}
 for(let a=0;a<14;a++){const d=build(L,a);if(d.ok){best=d;break}if(!best||d.score>best.score)best=d}
 if(!best.ok)best.quota=Math.max(1,Math.min(best.quota,best.bot-2));
 cache.set(ck,best);return best}

/* ---------- drawing helpers ---------- */
const SS=2;
function mk(w,h){const c=document.createElement('canvas');c.width=w*SS;c.height=h*SS;const g=c.getContext('2d');g.scale(SS,SS);return{c,g}}
let SPR=null;
function ballSprite(col,grey){const s=AP.sprite(16,16,8,8,g=>{
  g.fillStyle='rgba(40,20,10,.28)';dot(g,.6,1.2,R+.6);
  const gr=g.createRadialGradient(-2,-2.4,.6,0,0,R);gr.addColorStop(0,shade(col,.55));gr.addColorStop(.45,col);gr.addColorStop(1,shade(col,-.38));g.fillStyle=gr;dot(g,0,0,R);
  g.strokeStyle=shade(col,-.55);g.lineWidth=.7;g.beginPath();g.arc(0,0,R-.35,0,TAU);g.stroke();
  g.fillStyle='rgba(255,255,255,.8)';ell(g,-2.2,-2.8,1.7,1.1);
  if(grey){g.strokeStyle='#3a4050';g.lineWidth=.8;g.lineCap='round';for(const s of[-1,1]){g.beginPath();g.arc(s*2.1,.6,1.2,.15*Math.PI,.85*Math.PI);g.stroke()}}
  else{g.fillStyle='#fff';dot(g,-2,.4,1.55);dot(g,2,.4,1.55);g.fillStyle='#1d1326';dot(g,-1.8,.7,.8);dot(g,2.2,.7,.8)}},4);return s}
function sawSprite(r){return AP.sprite(r*2+6,r*2+6,r+3,r+3,g=>{const n=10;
  g.fillStyle='#cfd6e2';g.strokeStyle='#4b5366';g.lineWidth=1.1;g.lineJoin='round';g.beginPath();for(let i=0;i<n;i++){const a=i/n*TAU;g.lineTo(Math.cos(a)*(r-3.5),Math.sin(a)*(r-3.5));g.lineTo(Math.cos(a+.38)*(r+1.5),Math.sin(a+.38)*(r+1.5));g.lineTo(Math.cos(a+.5)*(r-3),Math.sin(a+.5)*(r-3))}g.closePath();g.fill();g.stroke();
  g.fillStyle='#e9edf4';dot(g,0,0,r-5);g.strokeStyle='rgba(75,83,102,.5)';g.lineWidth=.8;g.beginPath();g.arc(0,0,r-5,0,TAU);g.stroke();
  g.fillStyle='rgba(120,130,150,.55)';for(let i=0;i<3;i++){const a=i/3*TAU;dot(g,Math.cos(a)*(r-8.5),Math.sin(a)*(r-8.5),1.5)}
  g.fillStyle='#ff4757';dot(g,0,0,3.6);g.fillStyle='#7a1320';dot(g,0,0,1.4)},4)}
function rockPath(g,r){if(r.r!=null){g.beginPath();g.arc(r.x,r.y,r.r+1,0,TAU)}else rr(g,r.x-1,r.y-1,r.w+2,r.h+2,5)}
function drawCart(g,x,y,pile,txt,roll){
 g.fillStyle='rgba(0,0,0,.3)';ell(g,x,y+44,50,5);
 /* heap */
 for(let i=0;i<pile.length&&i<35;i++){const row=Math.floor(i/6),col=i%6;if(row>5)break;const bxp=x-30+col*12+(row%2?6:0),byp=y+28-row*9.6;if(row%2&&col===5)continue;AP.blit(g,SPR.b[pile[i]],bxp,byp)}
 const gr=g.createLinearGradient(0,y,0,y+36);gr.addColorStop(0,'#ff8a3d');gr.addColorStop(1,'#d9541e');
 g.fillStyle=gr;g.strokeStyle='#5a2410';g.lineWidth=2.2;g.lineJoin='round';g.beginPath();g.moveTo(x-46,y+2);g.lineTo(x+46,y+2);g.lineTo(x+37,y+34);g.lineTo(x-37,y+34);g.closePath();g.fill();g.stroke();
 g.fillStyle='rgba(255,255,255,.28)';g.beginPath();g.moveTo(x-43,y+4);g.lineTo(x+43,y+4);g.lineTo(x+41,y+10);g.lineTo(x-41,y+10);g.closePath();g.fill();
 g.fillStyle='#5a2410';rr(g,x-49,y-2,98,6,3);g.fill();g.fillStyle='#ffb36b';rr(g,x-47,y-1,94,2,1);g.fill();
 g.fillStyle='rgba(90,36,16,.55)';for(const s of[-26,0,26])dot(g,x+s,y+29,1.6);
 for(const s of[-24,24]){g.save();g.translate(x+s,y+38);g.rotate(roll);g.fillStyle='#2f3442';dot(g,0,0,8);g.fillStyle='#8c95a8';dot(g,0,0,5.2);g.fillStyle='#2f3442';for(let i=0;i<4;i++){g.rotate(TAU/4);g.fillRect(-.9,-5,1.8,10)}g.fillStyle='#d5dbe6';dot(g,0,0,1.8);g.restore()}
 if(txt){g.fillStyle='#fff8e8';rr(g,x-25,y+12,50,16,5);g.fill();g.strokeStyle='#5a2410';g.lineWidth=1.4;g.stroke();label(g,txt,x,y+20.5,12,'#5a2410','',0)}}

const isBig=()=>!!(AP.big&&AP.big()),lvk=()=>AP.lvKey?AP.lvKey('dig'):'digLevel',stk=()=>isBig()?'digStarsBig':'digStars';
/* painted layers of a level are static: keep the last few, so a retry or a prepared level starts at once */
const PT=new Map();
function paintOf(def){let pt=PT.get(def);if(pt){PT.delete(def);PT.set(def,pt);return pt}
 const o={def,carve:Dig.carve};Dig.paintRaw.call(o);pt={bg:o.bg,rock:o.rock,sand0:o.sand};PT.set(def,pt);while(PT.size>3)PT.delete(PT.keys().next().value);return pt}
/* build, settle and paint a level ahead of time (in either size) without disturbing the one being played */
function prep(L,big){const b0=BIG;try{setGeo(big);const d=gen(L);if(!d._snap)new World(d,true);if(typeof document!=='undefined')paintOf(d)}catch(e){}finally{setGeo(b0)}}
const Dig={
 bestLine(){const s=store.get(stk(),0);return s?`Best ${'★'.repeat(s)}${'☆'.repeat(3-s)}`:''},
 begin(arc){this.arc=arc||null;this.big=!arc&&isBig();setGeo(this.big);this.level=arc?Math.min(3+Math.round((arc.level-1)*1.3),18):store.get(lvk(),1);this.setup()},
 setup(){
  if(!SPR){SPR={b:{},g:ballSprite('#9aa1b2',true),saw:{}};for(const c of COL)SPR.b[c]=ballSprite(c,false)}
  setGeo(this.big);const def=this.def=gen(this.level);this.w=new World(def);
  this.camMax=WH-LH;this.cam=this.big?this.camMax:0;this.fly=this.big?2:0;this.pan=null;this.keyV=0;this.ls=null;
  this.fx=new FX();this.st='play';this.T=0;this.acc=0;this.intro=2.2;this.digging=false;this.last=null;this.slowT=0;this.loseT=0;this.chk=0;this.wt=0;this.et=0;this.snapT=0;this.calm=0;this.why='';this.tag='';
  this.pile=[];this.drops=[];this.cartX=def.bx;this.cartV=0;this.roll=0;this.sndT=0;this.puffN=0;this.warned=0;this.meterPulse=0;this.hintU=0;this.dugOnce=false;this.gotN=0;
  this.paint();
  hud('Dig Deal','Level '+this.level,`0/${def.quota}`);dock(null);
  if(def.saws.some(s=>s.duty)&&!store.get('digSweepTip',0)){store.set('digSweepTip',1);setTimeout(()=>AP.toast('Sweeping saw! Dig the last bit while its ring is green'),2300)}},
 /* ---- static layers ---- */
 paint(){const pt=paintOf(this.def);this.bg=pt.bg;this.rock=pt.rock;const S=this.sand=mk(LW,WH);S.g.save();S.g.setTransform(1,0,0,1,0,0);S.g.drawImage(pt.sand0.c,0,0);S.g.restore()},
 paintRaw(){const def=this.def,rng=mulberry(def.seed+99),rd=(a,b)=>a+rng()*(b-a);
  /* background: sky, dug-out earth, cart cave */
  const B=this.bg=mk(LW,WH),g=B.g;
  let gr=g.createLinearGradient(0,0,0,TOPY);gr.addColorStop(0,'#7fd0ff');gr.addColorStop(1,'#d8f3ff');g.fillStyle=gr;g.fillRect(0,0,LW,TOPY+4);
  g.fillStyle='rgba(255,255,255,.85)';for(const[x,y,s]of[[60,22,1],[300,30,1.2],[190,14,.7]]){ell(g,x,y,22*s,7*s);ell(g,x-10*s,y-5*s,11*s,7*s);ell(g,x+9*s,y-4*s,13*s,8*s)}
  g.fillStyle='#8fd66b';g.beginPath();g.moveTo(0,TOPY+2);for(let x=0;x<=LW;x+=20)g.lineTo(x,TOPY-10-6*Math.sin(x*.021+def.seed));g.lineTo(LW,TOPY+2);g.fill();
  gr=g.createLinearGradient(0,TOPY,0,FLOOR);gr.addColorStop(0,'#6b4329');gr.addColorStop(1,'#3f2718');g.fillStyle=gr;g.fillRect(0,TOPY,LW,FLOOR-TOPY+FLH);
  const KA=(FLOOR-TOPY)/590;for(let i=0;i<Math.round(260*KA);i++){g.fillStyle=i%2?'rgba(30,15,8,.22)':'rgba(140,95,60,.16)';ell(g,rd(0,LW),rd(TOPY,FLOOR),rd(3,12),rd(1.5,5))}
  for(const s of def.saws)if(s.per){g.strokeStyle='rgba(20,10,5,.55)';g.lineWidth=5;g.lineCap='round';g.beginPath();g.moveTo(s.x,s.y);g.lineTo(s.x2,s.y2);g.stroke();g.strokeStyle='#8c95a8';g.lineWidth=2;g.beginPath();g.moveTo(s.x,s.y);g.lineTo(s.x2,s.y2);g.stroke();g.fillStyle='#5b6679';dot(g,s.x,s.y,3);dot(g,s.x2,s.y2,3)}
  gr=g.createLinearGradient(0,FLOOR+FLH,0,WH);gr.addColorStop(0,'#1d1420');gr.addColorStop(1,'#35263a');g.fillStyle=gr;g.fillRect(0,FLOOR+FLH,LW,WH-FLOOR-FLH);
  g.fillStyle='rgba(255,220,140,.10)';g.beginPath();g.moveTo(def.bx-GAP,FLOOR+FLH);g.lineTo(def.bx+GAP,FLOOR+FLH);g.lineTo(def.bx+70,WH);g.lineTo(def.bx-70,WH);g.fill();
  g.fillStyle='#6d5138';for(let x=6;x<LW;x+=26)rr(g,x,WH-11,14,5,1.5),g.fill();
  g.fillStyle='#aab3c4';g.fillRect(0,WH-14,LW,2.5);g.fillStyle='#6b7488';g.fillRect(0,WH-11.5,LW,1.2);
  /* sand */
  const Sd=this.sand=mk(LW,WH),s=Sd.g;
  gr=s.createLinearGradient(0,TOPY,0,FLOOR);gr.addColorStop(0,'#f6d68a');gr.addColorStop(.5,'#e9b962');gr.addColorStop(1,'#cf9347');s.fillStyle=gr;s.fillRect(0,TOPY,LW,FLOOR-TOPY);
  for(let i=0;i<Math.round(7*KA);i++){const y0=TOPY+50+i*80+rd(-18,18),a=rd(6,14),f=rd(.008,.02),p=rd(0,6),th=rd(10,26);s.fillStyle=i%2?'rgba(170,105,45,.16)':'rgba(255,240,190,.2)';s.beginPath();for(let x=0;x<=LW;x+=10)s.lineTo(x,y0+a*Math.sin(x*f+p));for(let x=LW;x>=0;x-=10)s.lineTo(x,y0+th+a*Math.sin(x*f+p+.6));s.fill()}
  for(let i=0;i<Math.round(1500*KA);i++){s.fillStyle=i%3?'rgba(140,85,35,.22)':'rgba(255,248,215,.4)';dot(s,rd(0,LW),rd(TOPY,FLOOR),rd(.5,1.4))}
  for(let i=0;i<Math.round(26*KA);i++){const x=rd(14,LW-14),y=rd(TOPY+20,FLOOR-8),r=rd(2.5,5.5);s.fillStyle='rgba(120,75,35,.3)';ell(s,x+.8,y+1,r,r*.7);s.fillStyle=i%2?'#d9c7a8':'#b9a184';ell(s,x,y,r,r*.7);s.fillStyle='rgba(255,255,255,.4)';ell(s,x-r*.3,y-r*.25,r*.35,r*.2)}
  gr=s.createLinearGradient(0,TOPY,0,TOPY+12);gr.addColorStop(0,'#5fbf4a');gr.addColorStop(1,'#3e9a3a');s.fillStyle=gr;s.beginPath();s.moveTo(0,TOPY);s.lineTo(LW,TOPY);s.lineTo(LW,TOPY+7);for(let x=LW;x>=0;x-=8)s.lineTo(x,TOPY+7+((x/8)%2?4:0));s.fill();
  /* starting cavities */
  const p=def.pocket,cx=p.x+p.w/2,yr=p.y+p.h-p.bowl;
  this.carve(()=>{s.beginPath();s.moveTo(p.x+8,p.y);s.lineTo(p.x+p.w-8,p.y);s.quadraticCurveTo(p.x+p.w,p.y,p.x+p.w,p.y+8);s.lineTo(p.x+p.w,yr);s.ellipse(cx,yr,p.w/2,p.bowl,0,0,Math.PI);s.lineTo(p.x,p.y+8);s.quadraticCurveTo(p.x,p.y,p.x+8,p.y);s.closePath()});
  for(const q of def.cav)this.carve(()=>{s.beginPath();if(q.x2==null)s.arc(q.x,q.y,q.r,0,TAU);else{const a=Math.atan2(q.y2-q.y,q.x2-q.x);s.arc(q.x,q.y,q.r,a+Math.PI/2,a-Math.PI/2);s.arc(q.x2,q.y2,q.r,a-Math.PI/2,a+Math.PI/2);s.closePath()}});
  /* rock: walls, floor, boulders, spikes */
  const Rk=this.rock=mk(LW,WH),k=Rk.g;
  const stone=(fn)=>{k.save();fn();k.fillStyle='rgba(30,25,45,.35)';k.translate(0,2.5);k.fill();k.restore();fn();gr=k.createLinearGradient(0,0,0,WH);gr.addColorStop(0,'#9aa3b6');gr.addColorStop(1,'#6f778b');k.fillStyle=gr;k.fill();k.strokeStyle='#454b5e';k.lineWidth=1.6;k.stroke()};
  stone(()=>{k.beginPath();k.rect(-4,TOPY-2,14,FLOOR-TOPY+FLH+2)});stone(()=>{k.beginPath();k.rect(LW-10,TOPY-2,14,FLOOR-TOPY+FLH+2)});
  const gl=Math.floor((def.bx-GAP)/CS+.5)*CS,g2=Math.ceil((def.bx+GAP)/CS-.5)*CS;
  stone(()=>rr(k,-6,FLOOR,gl+6,FLH,5));stone(()=>rr(k,g2,FLOOR,LW-g2+6,FLH,5));
  k.fillStyle='#ffd23f';for(const sx of[gl-9,g2+3]){k.save();k.beginPath();k.rect(sx,FLOOR+2,6,FLH-4);k.clip();k.fillStyle='#ffd23f';k.fillRect(sx,FLOOR,6,FLH);k.fillStyle='#2b2233';for(let y=-6;y<FLH+6;y+=7){k.beginPath();k.moveTo(sx,FLOOR+y);k.lineTo(sx+6,FLOOR+y+4);k.lineTo(sx+6,FLOOR+y+7.5);k.lineTo(sx,FLOOR+y+3.5);k.fill()}k.restore()}
  for(const r of def.rocks)stone(()=>rockPath(k,r));
  for(const r of def.rocks){k.save();rockPath(k,r);k.clip();const bx0=r.r!=null?r.x-r.r:r.x,by0=r.r!=null?r.y-r.r:r.y,w=r.r!=null?r.r*2:r.w,h=r.r!=null?r.r*2:r.h;
   k.fillStyle='rgba(255,255,255,.22)';k.fillRect(bx0,by0,w,3.5);k.strokeStyle='rgba(50,55,75,.45)';k.lineWidth=1;for(let i=0;i<Math.max(2,w*h/500);i++){const x=bx0+rd(4,w-4),y=by0+rd(4,h-3);k.beginPath();k.moveTo(x,y);k.lineTo(x+rd(-7,7),y+rd(2,6));k.lineTo(x+rd(-9,9),y+rd(5,10));k.stroke()}
   k.fillStyle='rgba(60,65,85,.3)';for(let i=0;i<w*h/260;i++)dot(k,bx0+rd(0,w),by0+rd(0,h),rd(.6,1.5));k.restore()}
  for(let y=TOPY+10;y<FLOOR;y+=rd(26,44)){k.strokeStyle='rgba(50,55,75,.4)';k.lineWidth=1;for(const x of[0,LW-10]){k.beginPath();k.moveTo(x,y);k.lineTo(x+10,y+rd(-3,3));k.stroke()}}
  for(const sp of def.spikes){const n=Math.max(3,Math.round(sp.w/9)),w=sp.w/n;for(let i=0;i<n;i++){const x=sp.x+i*w;gr=k.createLinearGradient(x,0,x+w,0);gr.addColorStop(0,'#f4f6fa');gr.addColorStop(1,'#8d96aa');k.fillStyle=gr;k.strokeStyle='#3d4356';k.lineWidth=1;k.lineJoin='round';k.beginPath();k.moveTo(x,sp.y+1);k.lineTo(x+w/2,sp.y-10);k.lineTo(x+w,sp.y+1);k.closePath();k.fill();k.stroke()}
   k.fillStyle='#ff4757';k.fillRect(sp.x,sp.y,sp.w,2)}
 },
 carve(path){const s=this.sand.g;s.globalCompositeOperation='destination-out';path();s.fill();s.globalCompositeOperation='source-atop';
  s.lineJoin='round';path();s.strokeStyle='rgba(120,70,25,.10)';s.lineWidth=20;s.stroke();path();s.strokeStyle='rgba(110,60,20,.38)';s.lineWidth=7;s.stroke();path();s.strokeStyle='rgba(70,35,10,.5)';s.lineWidth=2.4;s.stroke();s.globalCompositeOperation='source-over'},
 digAt(x,y){const w=this.w;x=clamp(x,12,LW-12);y=clamp(y,TOPY+4,FLOOR-3);
  if(w.used>=w.budget){if(this.T-this.warned>1.2){this.warned=this.T;sfx.nope();AP.toast('Out of digging power');this.meterPulse=1}return}
  const n=w.dig(x,y);if(!n)return;this.dugOnce=true;const s=this.sand.g;
  this.carve(()=>{s.beginPath();s.arc(x,y,DIGR+.5,0,TAU)});
  if(w.crumbs.length){s.globalCompositeOperation='destination-out';for(let i=0;i<w.crumbs.length;i+=2){s.beginPath();s.arc(w.crumbs[i],w.crumbs[i+1],4.6,0,TAU);s.fill()}s.globalCompositeOperation='source-over';w.crumbs.length=0}
  if(++this.puffN%2===0){this.fx.puff(x,y,'rgba(246,214,138,.9)',1,26,3);this.fx.add({k:'conf',x:x+AP.rand(-10,10),y:y+AP.rand(-8,8),vx:AP.rand(-40,40),vy:AP.rand(-90,-20),g:500,size:AP.rand(2,3.5),life:.45,c:'#e9b962',rot:0,vr:6})}
  if(this.T-this.sndT>.07){this.sndT=this.T;AP.sfx.tick()}
  if(w.used>=w.budget)this.meterPulse=1},
 down(p){if(this.big){this.fly=0;if(p.x>=LW-26){this.pan={y0:p.y,c0:this.cam};return}}
  if(this.st!=='play'&&this.st!=='won')return;this.ls={x:p.x,y:p.y};p={x:p.x,y:p.y-LIFT+(this.cam||0)};this.digging=true;this.last=p;this.digAt(p.x,p.y)},
 move(p){if(this.pan){this.cam=clamp(this.pan.c0+(p.y-this.pan.y0)*WH/LH,0,this.camMax);return}
  if(!this.digging||(this.st!=='play'&&this.st!=='won'))return;this.ls={x:p.x,y:p.y};this.digTo({x:p.x,y:p.y-LIFT+(this.cam||0)})},
 digTo(p){const l=this.last,d=Math.hypot(p.x-l.x,p.y-l.y);if(d<3)return;const n=Math.ceil(d/4);for(let i=1;i<=n;i++)this.digAt(lerp(l.x,p.x,i/n),lerp(l.y,p.y,i/n));this.last={x:p.x,y:p.y}},
 up(){this.digging=false;this.pan=null},
 /* Big: arrow / page keys scroll the shaft */
 key(k,dn){if(!this.big)return false;const v=k==='ArrowDown'||k==='s'?1:k==='ArrowUp'||k==='w'?-1:k==='PageDown'?2.5:k==='PageUp'?-2.5:0;if(!v)return false;this.keyV=dn?v:0;if(dn)this.fly=0;return true},
 camera(dt){if(!this.big)return;const M=this.camMax;
  if(this.fly>0){this.fly-=dt;const u=clamp((this.fly-.2)/1.6,0,1);this.cam=M*u*u*(3-2*u)}
  if(this.keyV)this.cam=clamp(this.cam+this.keyV*600*dt,0,M);
  /* holding the finger near the bottom (or top) edge while digging scrolls the shaft and keeps digging */
  if(this.digging&&this.ls&&(this.st==='play'||this.st==='won')){const y=this.ls.y;let v=0;if(y>LH-110)v=Math.min(1,(y-(LH-110))/90);else if(y<150)v=-Math.min(1,(150-y)/90);
   if(v){const c0=this.cam;this.cam=clamp(c0+v*520*dt,0,M);if(this.cam!==c0)this.digTo({x:this.ls.x,y:y-LIFT+this.cam})}}
  if(this.st==='end'&&this.win)this.cam+=(M-this.cam)*Math.min(1,dt*4)},
 update(dt){const w=this.w,def=this.def;this.T+=dt;this.camera(dt);if(this.intro>0)this.intro-=dt;if(this.meterPulse>0)this.meterPulse-=dt*2;
  if(dt>0&&this.st!=='over'){this.acc+=dt;let n=0;while(this.acc>=H&&n<8){w.step();this.acc-=H;n++}if(n===8)this.acc=0}
  for(const e of w.ev){
   if(e.t==='pop'){this.fx.burst(e.x,e.y,[e.c,'#fff'],9,130);this.fx.ring(e.x,e.y,8,'#fff');sfx.nope()}
   else if(e.t==='wake'){this.fx.ring(e.x,e.y,9,e.c);this.fx.puff(e.x,e.y,'rgba(255,255,255,.8)',2,20,3);sfx.pop(4)}
   else if(e.t==='got'){this.drops.push({x:clamp(e.x,this.cartX-34,this.cartX+34),y:e.y,vy:Math.max(120,e.vy),c:e.c});this.gotN++;sfx.gulp(this.gotN%12);setPill(`${w.delivered}/${def.quota}`)}}
  w.ev.length=0;
  for(const d of this.drops){d.vy+=GRAV*dt;d.y+=d.vy*dt;if(d.y>=WH-62-Math.min(4,Math.floor(this.pile.length/6))*8){d.done=1;this.pile.push(d.c);if(this.pile.length%3===0)this.fx.puff(d.x,WH-62,'rgba(255,255,255,.5)',1,16,2.5)}}
  if(this.drops.length)this.drops=this.drops.filter(d=>!d.done);
  this.fx.update(dt);this.slowT=w.slow()&&!this.digging?this.slowT+dt:0;
  /* calm: nothing has really travelled for a while (pile jitter does not count as movement) and the finger is up */
  this.snapT+=dt;if(this.digging)this.calm=0;if(this.snapT>=.4){this.snapT=0;let mv=0;for(const b of w.balls){const d=b.sx==null?9:Math.abs(b.x-b.sx)+Math.abs(b.y-b.sy);if(d>mv)mv=d;b.sx=b.x;b.sy=b.y}this.calm=mv<1&&!this.digging?this.calm+.4:0}
  if(this.st==='play'){
   if(w.delivered>=def.quota){this.st='won';this.wt=0;sfx.go();this.fx.text(this.cartX,FLOOR-16,'Quota!','#ffe066',24,1.1)}
   else{const alive=w.balls.length;
    if(w.delivered+alive<def.quota){this.loseT+=dt;if(this.loseT>.8)this.fail('Too many marbles were popped. The cart needed '+def.quota+'.')}
    else if(w.used>=w.budget&&this.calm>2.4)this.fail('The digging power ran out before '+def.quota+' marbles reached the cart.')
    else if(this.calm>1.2){this.chk-=dt;if(this.chk<=0){this.chk=.3;const o=w.outlook();if(o.n<def.quota){const need=def.quota-w.delivered;this.fail(o.rock>=o.deep?(w.popped?'Some popped and the rest are':'Too many marbles are')+' stuck on rock where digging cannot free them. The cart still needed '+need+'.':'Not enough digging power is left to free the stranded marbles. The cart still needed '+need+'.')}}}}}
  else if(this.st==='won'){this.wt+=dt;if(!w.balls.length||this.wt>4||(this.wt>.8&&this.slowT>.7)){this.st='end';this.win=true;this.et=0;sfx.win();this.fx.confetti();if(!this.arc){const L=this.level+1,b=this.big;setTimeout(()=>prep(L,b),60)}}}
  else if(this.st==='end'){this.et+=dt;if(this.win&&this.et>.35&&!this.drops.length){this.cartV+=420*dt;this.cartX+=this.cartV*dt;this.roll+=this.cartV*dt/8}
   if(this.et>(this.win?1.5:1.1)){this.st='over';this.finish()}}},
 fail(why){if(this.st!=='play')return;this.why=why;this.tag=/popped./.test(why)?'Too many popped!':/rock/.test(why)?'Stuck on rock!':'Out of digging power!';this.st='end';this.win=false;this.et=0;this.digging=false;sfx.lose()},
 finish(){const w=this.w,def=this.def;
  if(this.arc){AP.arcade.end(this.win,this.win?70+Math.round(130*clamp((w.delivered-def.quota)/Math.max(1,def.total-def.quota),0,1)):0);return}
  if(!this.win){modal({title:'Not enough marbles',text:this.why,btns:[{t:'Try again',p:1,f:()=>this.setup()},{t:'Menu',f:()=>location.hash=''}]});return}
  const extra=def.total-def.quota,over=w.delivered-def.quota,stars=over>=Math.ceil(extra*.8)?3:over>=Math.ceil(extra*.4)?2:1;
  store.set(stk(),Math.max(stars,store.get(stk(),0)));this.level++;store.set(lvk(),this.level);
  modal({title:stars===3?'Full cart!':'Cart loaded!',stars,text:`${w.delivered} of ${def.total} marbles delivered (the quota was ${def.quota}).`,btns:[{t:'Next level',p:1,f:()=>this.setup()},{t:'Menu',f:()=>location.hash=''}]})},
 draw(g){const w=this.w,def=this.def,T=this.T,cam=this.cam||0;
  /* Big draws only the slice of each tall layer that is in view */
  const lay=c=>DY?g.drawImage(c,0,cam*SS,LW*SS,LH*SS,0,cam,LW,LH):g.drawImage(c,0,0,LW,LH);
  g.save();g.translate(0,-cam);
  lay(this.bg.c);
  /* the cart waits under the gap */
  drawCart(g,this.cartX,WH-58,this.pile,this.st==='end'&&this.win?'':`${w.delivered}/${def.quota}`,this.roll);
  for(const d of this.drops)AP.blit(g,SPR.b[d.c],d.x,d.y);
  lay(this.sand.c);
  lay(this.rock.c);
  /* arrow over the gap until the first marble lands */
  if(!w.delivered&&this.st==='play'){const b=Math.sin(T*4)*3;g.fillStyle='rgba(255,255,255,.92)';g.strokeStyle='#2b1d3a';g.lineWidth=2;g.lineJoin='round';g.beginPath();const ax=def.bx,ay=FLOOR+4+b;g.moveTo(ax-5,ay-10);g.lineTo(ax+5,ay-10);g.lineTo(ax+5,ay);g.lineTo(ax+11,ay);g.lineTo(ax,ay+11);g.lineTo(ax-11,ay);g.lineTo(ax-5,ay);g.closePath();g.fill();g.stroke()}
  /* sweeping saws: a ring at the resting end counts down the safe window (green), turning red while the blade sweeps */
  for(const s of w.saws)if(s.duty){const p=((w.t/s.per+s.ph)%1+1)%1,rest=p<s.duty,f=rest?1-p/s.duty:(p-s.duty)/(1-s.duty);g.lineWidth=3.5;g.lineCap='round';g.strokeStyle='rgba(20,10,5,.5)';g.beginPath();g.arc(s.x,s.y,s.r+7,0,TAU);g.stroke();g.strokeStyle=rest?(f<.25?'#ffd23f':'#2ed573'):'#ff4757';g.beginPath();g.arc(s.x,s.y,s.r+7,-Math.PI/2,-Math.PI/2+TAU*f);g.stroke();
   const a=Math.atan2(s.y2-s.y,s.x2-s.x),mx=(s.x+s.x2)/2,my=(s.y+s.y2)/2;g.fillStyle=rest?'rgba(255,255,255,.45)':'rgba(255,71,87,.85)';g.save();g.translate(mx,my);g.rotate(a);g.beginPath();g.moveTo(7,0);g.lineTo(-4,-5);g.lineTo(-4,5);g.closePath();g.fill();g.restore()}
  for(const s of w.saws){const sp=SPR.saw[s.r]||(SPR.saw[s.r]=sawSprite(s.r));g.save();g.translate(s.cx,s.cy);g.rotate(T*9);AP.blit(g,sp,0,0);g.restore()}
  for(const b of w.balls)AP.blit(g,b.grey?SPR.g:SPR.b[b.c],b.x,b.y);
  for(const b of w.balls)if(b.grey){const u=(T*.6+b.x*.13)%1;g.globalAlpha=(1-u)*.9;label(g,'z',b.x+5+u*4,b.y-7-u*9,7+u*4,'#fff','#3a4050',2)}g.globalAlpha=1;
  this.fx.draw(g);
  /* the dig point sits a little above the finger, marked by a ring */
  if(this.digging&&this.last&&(this.st==='play'||this.st==='won')){const x=clamp(this.last.x,12,LW-12),y=clamp(this.last.y,TOPY+4,FLOOR-3),e=w.used>=w.budget;g.lineWidth=4.5;g.strokeStyle='rgba(43,29,58,.75)';g.beginPath();g.arc(x,y,DIGR,0,TAU);g.stroke();g.lineWidth=2;g.strokeStyle=e?'#ff4757':'#fff';g.beginPath();g.arc(x,y,DIGR,0,TAU);g.stroke();g.fillStyle=e?'#ff4757':'#fff';dot(g,x,y,2)}
  g.restore();
  /* dig meter */
  if(w.budget<Infinity){const f=clamp(1-w.used/w.budget,0,1),W=128,x=def.bx<200?LW-W-20:50,y=LH-82,pu=Math.max(0,this.meterPulse);
   g.save();if(pu>0){g.translate(x+W/2,y+8);g.scale(1+pu*.06,1+pu*.2);g.translate(-x-W/2,-y-8)}
   g.fillStyle='rgba(43,29,58,.85)';rr(g,x-3,y-3,W+6,22,11);g.fill();g.fillStyle='#4a3a55';rr(g,x,y,W,16,8);g.fill();
   if(f>0){const gr=g.createLinearGradient(0,y,0,y+16),c=f<.2?'#ff4757':f<.45?'#ffc312':'#2ed573';gr.addColorStop(0,shade(c,.35));gr.addColorStop(1,c);g.fillStyle=gr;rr(g,x,y,Math.max(16,W*f),16,8);g.fill();g.fillStyle='rgba(255,255,255,.35)';rr(g,x+4,y+2.5,Math.max(8,W*f-8),3.5,2);g.fill()}
   g.restore();
   /* shovel badge */
   g.save();g.translate(x-20,y+8);g.fillStyle="#2b1d3a";dot(g,0,0,17);g.fillStyle='#ffd23f';dot(g,0,0,14.5);g.rotate(-.7);g.fillStyle='#8a5a2b';rr(g,-1.6,-11,3.2,14,1.5);g.fill();g.fillStyle='#5b6679';g.beginPath();g.moveTo(-5,2);g.lineTo(5,2);g.lineTo(5,7);g.quadraticCurveTo(0,13,-5,7);g.closePath();g.fill();g.restore();
   label(g,f<=0?'EMPTY':'DIG',x+W/2,y+8.5,11,'#fff','#2b1d3a',3)}
  /* first levels: show where to drag */
  if(this.level<=2&&!this.arc&&!this.dugOnce&&this.st==='play'){g.save();g.translate(0,-cam);const rs=this.hint||(this.hint=null,samples(def.route,6)),u=(T*.38)%1.25,n=Math.min(rs.length-1,Math.floor(Math.min(1,u)*(rs.length-1)));
   g.strokeStyle='rgba(255,255,255,.85)';g.lineWidth=4;g.lineCap='round';g.setLineDash([2,10]);g.beginPath();rs.forEach((p,i)=>i?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1]));g.stroke();g.setLineDash([]);
   const p=rs[n];g.globalAlpha=u>1?clamp((1.25-u)*4,0,1):1;g.fillStyle='rgba(43,29,58,.3)';dot(g,p[0]+2,p[1]+3+LIFT,13);g.strokeStyle='#fff';g.lineWidth=2;g.beginPath();g.arc(p[0],p[1],DIGR,0,TAU);g.stroke();g.fillStyle='#fff';g.strokeStyle='#2b1d3a';g.lineWidth=2.5;g.beginPath();g.arc(p[0],p[1]+LIFT,12,0,TAU);g.fill();g.stroke();g.fillStyle='#ff6fb5';dot(g,p[0],p[1]+LIFT,5);g.globalAlpha=1;g.restore()}
  if(this.big)this.drawScroll(g,cam);
  if(this.st==='end'&&!this.win&&this.tag){const a=clamp(this.et*4,0,1);g.globalAlpha=a;g.fillStyle='rgba(43,29,58,.82)';rr(g,40,286-10*(1-a),LW-80,52,16);g.fill();label(g,this.tag,LW/2,313-10*(1-a),24,'#ffd23f','#2b1d3a',5);g.globalAlpha=1}
  if(this.intro>0){g.globalAlpha=clamp(this.intro*2,0,1);const s=1+Math.max(0,this.intro-1.7)*2;g.save();g.translate(LW/2,300);g.scale(s,s);label(g,this.arc?'Round '+this.arc.round:'Level '+this.level,0,0,46,'#fff','#2b1d3a',9);label(g,`Dig ${def.quota} marbles down to the cart`,0,40,18,'#ffd23f','#2b1d3a',5);g.restore();g.globalAlpha=1}
 },
 /* Big: a scroll bar on the right edge (drag it to look around) with every marble and the cart marked on it */
 drawScroll(g,cam){const w=this.w,def=this.def,x0=LW-15,y0=62,hh=LH-76,sc=hh/WH;
  g.fillStyle='rgba(43,29,58,.6)';rr(g,x0-4,y0-4,17,hh+8,8);g.fill();
  g.fillStyle='rgba(246,214,138,.35)';g.fillRect(x0-1,y0+TOPY*sc,11,(FLOOR-TOPY)*sc);
  for(const s of w.saws){g.fillStyle='#ff4757';g.fillRect(x0+2,y0+s.cy*sc-1,5,2)}
  for(const b of w.balls){g.fillStyle=b.grey?'#c8cdd8':b.c;g.fillRect(x0,y0+b.y*sc-1,9,2.2)}
  g.fillStyle='#ff8a3d';g.fillRect(x0-1,y0+(FLOOR+FLH)*sc,11,5);
  const ty=y0+cam*sc,th=LH*sc;g.fillStyle='rgba(255,255,255,.22)';rr(g,x0-3,ty,15,th,6);g.fill();g.strokeStyle='#fff';g.lineWidth=2;rr(g,x0-3,ty,15,th,6);g.stroke();
  g.strokeStyle='rgba(255,255,255,.85)';g.lineWidth=1.5;for(const o of[-4,0,4]){g.beginPath();g.moveTo(x0+1,ty+th/2+o);g.lineTo(x0+8,ty+th/2+o);g.stroke()}
  /* the cart is below the view: point at it */
  if(this.st==='play'&&FLOOR-cam>LH-24){const b=Math.sin(this.T*4)*3,ax=def.bx,ay=LH-30+b;g.fillStyle='rgba(43,29,58,.8)';rr(g,ax-26,ay-30,52,18,9);g.fill();label(g,'Cart',ax,ay-21,12,'#ffd23f','',0);
   g.fillStyle='rgba(255,255,255,.92)';g.strokeStyle='#2b1d3a';g.lineWidth=2;g.lineJoin='round';g.beginPath();g.moveTo(ax-5,ay-10);g.lineTo(ax+5,ay-10);g.lineTo(ax+5,ay);g.lineTo(ax+11,ay);g.lineTo(ax,ay+11);g.lineTo(ax-11,ay);g.lineTo(ax-5,ay);g.closePath();g.fill();g.stroke()}},
 art(g,t){g.save();g.beginPath();g.rect(0,0,320,180);g.clip();
  let gr=g.createLinearGradient(0,0,0,180);gr.addColorStop(0,'#f6d68a');gr.addColorStop(1,'#d39a4c');g.fillStyle=gr;g.fillRect(0,0,320,180);
  g.fillStyle='rgba(170,105,45,.18)';for(let i=0;i<4;i++){g.beginPath();for(let x=0;x<=320;x+=16)g.lineTo(x,30+i*44+7*Math.sin(x*.03+i*2));for(let x=320;x>=0;x-=16)g.lineTo(x,44+i*44+7*Math.sin(x*.03+i*2+.7));g.fill()}
  g.fillStyle='rgba(140,85,35,.25)';for(let i=0;i<60;i++)dot(g,(i*97)%320,(i*53)%180,1);
  const P=u=>{const a=[52,34],b=[70,120],c=[190,60],d=[236,140],v=1-u;return[v*v*v*a[0]+3*v*v*u*b[0]+3*v*u*u*c[0]+u*u*u*d[0],v*v*v*a[1]+3*v*v*u*b[1]+3*v*u*u*c[1]+u*u*u*d[1]]};
  const path=()=>{g.beginPath();for(let u=0;u<=1.001;u+=.03){const p=P(u);u?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1])}g.lineTo(236,190)};
  g.lineCap='round';g.lineJoin='round';path();g.strokeStyle='rgba(110,60,20,.45)';g.lineWidth=31;g.stroke();path();g.strokeStyle='#553521';g.lineWidth=25;g.stroke();
  g.fillStyle='rgba(110,60,20,.45)';rr(g,13,5,84,45,12);g.fill();g.fillStyle='#553521';rr(g,16,8,78,39,10);g.fill();
  /* rock + saw */
  g.fillStyle='#7d8597';g.strokeStyle='#454b5e';g.lineWidth=1.5;rr(g,118,96,58,20,6);g.fill();g.stroke();g.fillStyle='rgba(255,255,255,.25)';rr(g,121,98,52,3,1.5);g.fill();
  g.fillStyle='#553521';dot(g,286,70,22);g.save();g.translate(286,70);g.rotate(t*6);g.fillStyle='#cfd6e2';g.strokeStyle='#4b5366';g.lineWidth=1.2;g.beginPath();for(let i=0;i<10;i++){const a=i/10*TAU;g.lineTo(Math.cos(a)*13,Math.sin(a)*13);g.lineTo(Math.cos(a+.38)*18,Math.sin(a+.38)*18);g.lineTo(Math.cos(a+.5)*13.5,Math.sin(a+.5)*13.5)}g.closePath();g.fill();g.stroke();g.fillStyle='#ff4757';dot(g,0,0,4.5);g.restore();
  const ball=(x,y,c,r=6.5)=>{const q=g.createRadialGradient(x-2,y-2.5,.5,x,y,r);q.addColorStop(0,shade(c,.55));q.addColorStop(.45,c);q.addColorStop(1,shade(c,-.38));g.fillStyle=q;dot(g,x,y,r);g.fillStyle='rgba(255,255,255,.8)';ell(g,x-2.3,y-2.9,1.8,1.1)};
  for(let i=0;i<9;i++)ball(27+(i%5)*13.5+(i>4?7:0),38-Math.floor(i/5)*11,COL[(i*3)%8]);
  for(let i=0;i<11;i++){const u=(t*.3+i/11)%1,p=P(Math.min(1,u*1.12)),ex=u*1.12>1?(u*1.12-1)*380:0;ball(p[0]+Math.sin(i*5)*5,p[1]+ex+Math.cos(i*3)*3.5,COL[(i*5+1)%8])}
  /* a dragging finger at the dig head */
  const f=P(.5+.04*Math.sin(t*2));g.fillStyle='#fff';g.strokeStyle='#2b1d3a';g.lineWidth=2;g.beginPath();g.arc(f[0]+26,f[1]+2,8,0,TAU);g.fill();g.stroke();g.fillStyle='#ff6fb5';dot(g,f[0]+26,f[1]+2,3.4);
  g.save();g.translate(236,134);g.scale(.62,.62);g.fillStyle='#ff8a3d';g.strokeStyle='#5a2410';g.lineWidth=3;g.beginPath();g.moveTo(-46,22);g.lineTo(46,22);g.lineTo(37,62);g.lineTo(-37,62);g.closePath();g.fill();g.stroke();g.fillStyle='#5a2410';rr(g,-49,18,98,7,3);g.fill();g.restore();
  g.restore()}
};
Dig._build=build;Dig._World=World;Dig._gen=gen;Dig._samples=samples;Dig._setGeo=setGeo;Dig._runSim=runSim;Dig._BAKEDB=BAKEDB;
if(typeof addEventListener!=='undefined'){
 addEventListener('wheel',e=>{if(AP.getScene&&AP.getScene()===Dig&&Dig.big){Dig.cam=clamp(Dig.cam+e.deltaY,0,Dig.camMax);Dig.fly=0}},{passive:true});
 /* get the saved level of each size ready while the menu is idle */
 const idle=window.requestIdleCallback||(f=>setTimeout(f,1500));idle(()=>prep(store.get('digLevel',1),false));idle(()=>prep(store.get('digLevelBig',1),true))}
AP.register('dig',Dig,{big:true,title:'Dig Deal',blurb:'Drag to carve a tunnel through the sand and the marbles pour down it. Steer the stream past rock, pits and saw blades, wake the sleepy grey ones on the way, and fill the mine cart to its quota before the digging power runs out.'});
})();
