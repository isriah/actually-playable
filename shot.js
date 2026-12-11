'use strict';
/* BANK SHOT: a carnival gallery. Drag to aim the ball launcher, let go to fire; the ball banks off the boards
   and bowls over the cardboard grumps. Don't bonk the chicks. */
(()=>{
const AP=window.AP;
const{LW,LH,TAU,rand,clamp,lerp,smooth,store,shade,rr,dot,ell,label,sprite,blit,sfx,FX,modal,hud,setSub,setPill}=AP;
/* ===== Bank Shot engine: rays reflected off boxes. Pure functions, shared by the game and the offline tools. ===== */
const RB=6,MAXB=5,BLAST=84,TW=28,TH=50,CS=34,D2R=Math.PI/180,MAXLEN=5200;
const X0=14,X1=386,Y0=74,Y1=712;
/* a box: centre, half sizes, rotation */
function box(cx,cy,w,h,a){a=a||0;return{cx,cy,hw:w/2,hh:h/2,a,c:Math.cos(a),s:Math.sin(a)}}
const HB={t0:0,t1:0,nx:0,ny:0};
/* ray vs box grown by e: entry/exit distances and the entry face normal (world) in HB */
function rayBox(B,e,ox,oy,dx,dy){
 const rx=ox-B.cx,ry=oy-B.cy,c=B.c,s=B.s,lx=rx*c+ry*s,ly=-rx*s+ry*c,ldx=dx*c+dy*s,ldy=-dx*s+dy*c,hw=B.hw+e,hh=B.hh+e;
 let t0=-1e9,t1=1e9,ax=0,sg=0;
 if(ldx>-1e-12&&ldx<1e-12){if(lx<-hw||lx>hw)return false}
 else{let a=(-hw-lx)/ldx,b=(hw-lx)/ldx,sa=-1;if(a>b){const q=a;a=b;b=q;sa=1}if(a>t0){t0=a;ax=0;sg=sa}if(b<t1)t1=b}
 if(ldy>-1e-12&&ldy<1e-12){if(ly<-hh||ly>hh)return false}
 else{let a=(-hh-ly)/ldy,b=(hh-ly)/ldy,sa=-1;if(a>b){const q=a;a=b;b=q;sa=1}if(a>t0){t0=a;ax=1;sg=sa}if(b<t1)t1=b}
 if(t0>t1||t1<=0)return false;
 const nx=ax?0:sg,ny=ax?sg:0;HB.t0=t0;HB.t1=t1;HB.nx=nx*c-ny*s;HB.ny=nx*s+ny*c;return true}
/* distance from a point to a box (0 inside) */
function ptBox(B,x,y){const rx=x-B.cx,ry=y-B.cy,lx=Math.abs(rx*B.c+ry*B.s)-B.hw,ly=Math.abs(-rx*B.s+ry*B.c)-B.hh;const qx=Math.max(lx,0),qy=Math.max(ly,0);return Math.hypot(qx,qy)}

/* level data (baked):
   s:[x,y] shooter feet · n: balls · b: blocks [cx,cy,w,h,deg] · t: targets [x,feetY,group] · p: bystanders [x,feetY]
   g: glass [cx,cy,w,h,deg] · d: pads [cx,cy,w,h,deg] · c: crates [x,feetY] · m: movers [cx,cy,w,h,deg,dx,dy]
   o: portals [[x1,y1,x2,y2],[x1,y1,x2,y2]] · w: swingers [pivotX,pivotY,rope,ampDeg] · P: period of all motion (s) */
function pivot(L){return[L.s[0],L.s[1]-30]}
function moverBox(M,T,P){const k=Math.sin(T/P*Math.PI*2);return box(M[0]+M[5]*k,M[1]+M[6]*k,M[2],M[3],M[4]*D2R)}
function swingPose(S,T,P){const th=S[3]*D2R*Math.sin(T/P*Math.PI*2+1.3),sx=Math.sin(th),cy=Math.cos(th);
 return{th,x:S[0]+sx*(S[2]+TH/2),y:S[1]+cy*(S[2]+TH/2),ex:S[0]+sx*S[2],ey:S[1]+cy*S[2]}}
function targetBox(L,i,T){const nt=L.t.length;if(i<nt){const q=L.t[i];return box(q[0],q[1]-TH/2,TW,TH,0)}
 const S=L.w[i-nt],p=swingPose(S,T,L.P||4);return box(p.x,p.y,TW,TH,-p.th)}
function nTargets(L){return L.t.length+(L.w?L.w.length:0)}
function groupOf(L,i){return i<L.t.length?(L.t[i][2]||0):0}
/* state: dn[] target down, gb[] glass broken, cu[] crate used */
function fresh(L){return{dn:new Array(nTargets(L)).fill(0),gb:(L.g||[]).map(()=>0),cu:(L.c||[]).map(()=>0)}}
function stKey(st){return st.dn.join('')+'.'+st.gb.join('')+'.'+st.cu.join('')}
function world(L,st,T){const P=L.P||4,W={sol:[],tg:[],by:[],po:[],cr:[]};
 for(const b of L.b)W.sol.push({B:box(b[0],b[1],b[2],b[3],(b[4]||0)*D2R),k:0});
 for(const m of L.m||[])W.sol.push({B:moverBox(m,T,P),k:0});
 (L.d||[]).forEach(d=>W.sol.push({B:box(d[0],d[1],d[2],d[3],(d[4]||0)*D2R),k:1}));
 (L.g||[]).forEach((g,i)=>{if(!st.gb[i])W.sol.push({B:box(g[0],g[1],g[2],g[3],(g[4]||0)*D2R),k:2,i})});
 (L.c||[]).forEach((c,i)=>{const B=box(c[0],c[1]-CS/2,CS,CS,0);W.cr.push(B);if(!st.cu[i])W.sol.push({B,k:3,i})});
 const nt=nTargets(L);for(let i=0;i<nt;i++)if(!st.dn[i])W.tg.push({B:targetBox(L,i,T),i});
 (L.p||[]).forEach((p,i)=>W.by.push({B:box(p[0],p[1]-TH/2,TW,TH,0),i}));
 (L.o||[]).forEach((o,i)=>W.po.push({x:o[0],y:o[1],ex:o[2]-o[0],ey:o[3]-o[1],i}));
 return W}
/* ray vs portal segment: distance along the ray and where on the portal (0..1) */
function rayPortal(p,ox,oy,dx,dy){const den=dx*p.ey-dy*p.ex;if(den>-1e-9&&den<1e-9)return null;
 const qx=p.x-ox,qy=p.y-oy,t=(qx*p.ey-qy*p.ex)/den,u=(qx*dy-qy*dx)/den;if(t<=1e-6||u<0||u>1)return null;return{t,u}}
/* fire one ball: full path and everything it does. noise[] (radians) bends each bounce: the bots' imperfect mental picture */
function trace(L,W,st,ang,noise,cheap){
 let ox,oy;[ox,oy]=pivot(L);let dx=Math.cos(ang),dy=Math.sin(ang);
 const segs=[],ev=[],hit=[],gl=[],cr=[],hitSet=new Set();let dist=0,bounces=0,lose=0,byI=-1,jumps=0;
 const blast=(ci,d)=>{const Bc=W.cr[ci];cr.push(ci);ev.push({d,k:'cr',i:ci,x:Bc.cx,y:Bc.cy});
  for(const t of W.tg)if(!hitSet.has(t.i)&&ptBox(t.B,Bc.cx,Bc.cy)<=BLAST){hitSet.add(t.i);hit.push(t.i);ev.push({d,k:'tg',i:t.i,x:t.B.cx,y:t.B.cy,dx:t.B.cx-Bc.cx,dy:0,bl:1,n:bounces})}
  for(const b of W.by)if(ptBox(b.B,Bc.cx,Bc.cy)<=BLAST&&!lose){lose=1;byI=b.i;ev.push({d,k:'by',i:b.i,x:b.B.cx,y:b.B.cy,bl:1})}
  (L.g||[]).forEach((g,i)=>{if(!st.gb[i]&&gl.indexOf(i)<0&&ptBox(box(g[0],g[1],g[2],g[3],(g[4]||0)*D2R),Bc.cx,Bc.cy)<=BLAST){gl.push(i);ev.push({d,k:'gl',i,x:g[0],y:g[1],bl:1})}});
  W.cr.forEach((B2,j)=>{if(j!==ci&&!st.cu[j]&&cr.indexOf(j)<0&&ptBox(B2,Bc.cx,Bc.cy)<=BLAST)blast(j,d)})};
 for(let it=0;it<48;it++){
  let tb=MAXLEN-dist,hs=null,nx=0,ny=0,pt=null;
  for(const s of W.sol){if(s.k===2&&gl.indexOf(s.i)>=0)continue;if(s.k===3&&cr.indexOf(s.i)>=0)continue;
   if(rayBox(s.B,RB,ox,oy,dx,dy)&&HB.t0>1e-6&&HB.t0<tb){tb=HB.t0;hs=s;nx=HB.nx;ny=HB.ny}}
  for(const p of W.po){const r=rayPortal(p,ox,oy,dx,dy);if(r&&r.t<tb){tb=r.t;pt={p,u:r.u};hs=null}}
  /* things the ball passes through on the way */
  let stopT=-1;
  if(!cheap||W.by.length){let bt=tb,bi=null;for(const b of W.by)if(rayBox(b.B,RB-1,ox,oy,dx,dy)&&HB.t0<bt){bt=Math.max(0,HB.t0);bi=b}
   if(bi){stopT=bt;lose=1;byI=bi.i}}
  const lim=stopT>=0?stopT:tb,hs2=[];
  for(const t of W.tg)if(!hitSet.has(t.i)&&rayBox(t.B,RB,ox,oy,dx,dy)&&HB.t0<lim)hs2.push([Math.max(0,HB.t0),t]);
  hs2.sort((a,b)=>a[0]-b[0]);for(const[h,t]of hs2){hitSet.add(t.i);hit.push(t.i);ev.push({d:dist+h,k:'tg',i:t.i,x:ox+dx*h,y:oy+dy*h,dx,dy,n:bounces})}
  if(stopT>=0){segs.push([ox,oy,ox+dx*stopT,oy+dy*stopT,dist]);dist+=stopT;ev.push({d:dist,k:'by',i:byI,x:ox+dx*stopT,y:oy+dy*stopT,dx,dy});break}
  const ex=ox+dx*tb,ey=oy+dy*tb;segs.push([ox,oy,ex,ey,dist]);dist+=tb;
  if(pt){if(++jumps>6){ev.push({d:dist,k:'end',x:ex,y:ey});break}const q=W.po[pt.p.i^1];ox=q.x+q.ex*pt.u+dx*.6;oy=q.y+q.ey*pt.u+dy*.6;ev.push({d:dist,k:'po',i:pt.p.i,x:ex,y:ey,x2:ox,y2:oy});continue}
  if(!hs){ev.push({d:dist,k:'end',x:ex,y:ey});break}
  if(hs.k===2){gl.push(hs.i);ev.push({d:dist,k:'gl',i:hs.i,x:ex,y:ey,dx,dy});break}
  if(hs.k===3){blast(hs.i,dist);break}
  if(hs.k===0){bounces++;if(bounces>MAXB){ev.push({d:dist,k:'end',x:ex,y:ey,nx,ny});break}}
  const dot=dx*nx+dy*ny;dx-=2*dot*nx;dy-=2*dot*ny;
  if(noise&&hs.k===0){const e=noise[Math.min(bounces,noise.length)-1]||0;if(e){const c=Math.cos(e),s=Math.sin(e),q=dx*c-dy*s;dy=dx*s+dy*c;dx=q;if(dx*nx+dy*ny<.05){const k=.05-(dx*nx+dy*ny);dx+=nx*k;dy+=ny*k;const m=Math.hypot(dx,dy);dx/=m;dy/=m}}}
  ev.push({d:dist,k:hs.k===1?'pad':'b',n:bounces,x:ex,y:ey,nx,ny});ox=ex;oy=ey;
  if(lose)break}
 /* linked twins: both must go in the same shot or the one that fell pops back up */
 const pop=[];if(hit.length&&!lose){const gs={};for(const i of hit){const g=groupOf(L,i);if(g)gs[g]=(gs[g]||0)+1}
  for(const g in gs){let n=0;for(let i=0;i<L.t.length;i++)if(groupOf(L,i)==g&&!st.dn[i])n++;if(gs[g]<n)for(const i of hit)if(groupOf(L,i)==g)pop.push(i)}}
 const real=hit.filter(i=>pop.indexOf(i)<0);
 return{segs,ev,hit:real,pop,gl,cr,lose,byI,bounces,len:dist}}
function apply(st,r){const s={dn:st.dn.slice(),gb:st.gb.slice(),cu:st.cu.slice()};for(const i of r.hit)s.dn[i]=1;for(const i of r.gl)s.gb[i]=1;for(const i of r.cr)s.cu[i]=1;return s}
function won(st){return st.dn.every(x=>x)}
function moving(L){return!!((L.m&&L.m.length)||(L.w&&L.w.length))}
/* sweep every aim angle: runs of angles with the same result. res in degrees */
function outKey(r){return r.lose?'L':r.hit.slice().sort((a,b)=>a-b).join(',')+'|'+r.gl.join(',')+'|'+r.cr.join(',')}
function sweep(L,st,T,res,noise){const W=world(L,st,T),n=Math.round(360/res),runs=[];let cur=null;
 for(let k=0;k<n;k++){const a=k*res*D2R,r=trace(L,W,st,a,noise,1),key=outKey(r);
  if(cur&&cur.key===key){cur.a1=k}else{cur={key,a0:k,a1:k,r,T};runs.push(cur)}}
 if(runs.length>1&&runs[0].key===runs[runs.length-1].key){const f=runs.pop();runs[0].a0=f.a0-n}
 for(const w of runs){w.w=(w.a1-w.a0+1)*res;w.mid=((w.a0+w.a1)/2)*res*D2R}
 return runs}
/* the sampled run may hide slivers: re-check it every 0.05 degrees and keep its longest solid stretch */
function refine(L,W,st,w,res){const a0=w.a0*res,a1=w.a1*res,n=Math.max(1,Math.round((a1-a0)/.05));let bi=0,bl=0,ci=0,cl=0;
 for(let k=0;k<=n;k++){const a=(a0+(a1-a0)*k/n)*D2R,ok=outKey(trace(L,W,st,a,null,1))===w.key;if(ok){if(!cl)ci=k;cl++;if(cl>bl){bl=cl;bi=ci}}else cl=0}
 w.w=bl?(bl-1)*(a1-a0)/n+res*.2:0;w.mid=(a0+(a1-a0)*(bi+(bl-1)/2)/n)*D2R;return w}
function progress(st,r){if(r.lose)return-1;let v=0;for(const i of r.hit)if(!st.dn[i])v+=10;v+=r.gl.length+r.cr.length;return v}
/* fewest balls that clear the room from st (up to cap), using only aim windows at least minW degrees wide.
   A generator so the game can spread the work over frames; solve() runs it to the end. */
function* solveG(L,st,cap,o){o=o||{};const res=o.res||.25,minW=o.minW||2,NP=moving(L)?(o.np||12):1,P=L.P||4,memo=new Map();let sweeps=0;
 const rec=function*(s,left){if(won(s))return{n:0,plan:[]};if(left<=0)return null;const key=stKey(s)+'/'+left;if(memo.has(key))return memo.get(key);
  const cand=new Map();
  for(let ph=0;ph<NP;ph++){const T=ph*P/NP;sweeps++;const runs=sweep(L,s,T,res),W=world(L,s,T);yield sweeps;for(const w of runs){if(w.w<minW)continue;const v=progress(s,w.r);if(v<=0)continue;refine(L,W,s,w,res);if(w.w<minW)continue;
   if(NP>1){let ok=1;for(const dt of[-.12,.12])if(outKey(trace(L,world(L,s,T+dt),s,w.mid))!==w.key)ok=0;if(!ok)continue}const s2=apply(s,w.r),k2=stKey(s2);const c=cand.get(k2);if(!c||c.w.w<w.w)cand.set(k2,{w,s2,v})}}
  const cs=[...cand.values()].sort((a,b)=>b.v-a.v);let best=null;
  for(const c of cs){const r=yield* rec(c.s2,left-1);if(r&&(!best||r.n+1<best.n)){best={n:r.n+1,plan:[{a:c.w.mid,T:c.w.T,w:c.w.w,bounces:c.w.r.bounces,hit:c.w.r.hit}].concat(r.plan)};if(best.n===1)break}}
  memo.set(key,best);return best};
 const r=yield* rec(st,cap);if(r)r.sweeps=sweeps;return r}
function solve(L,st,cap,o){const it=solveG(L,st,cap,o);let x;while(!(x=it.next()).done);return x.value}
const E={RB,MAXB,BLAST,TW,TH,CS,D2R,X0,X1,Y0,Y1,box,rayBox,ptBox,pivot,moverBox,swingPose,targetBox,nTargets,groupOf,fresh,stKey,world,trace,apply,won,moving,sweep,outKey,progress,refine,solve,solveG};
if(typeof module!=='undefined')module.exports=E;
const BASEN=4;
/* baked rooms for levels 1-30 (searched offline: every one is solved by aim windows at least 2 degrees wide) */
const LV=[
{"s":[338,490],"n":4,"b":[[200,34,480,80],[200,752,480,80],[-26,393,80,800],[426,393,80,800],[70.5,353,113,16,0],[312.5,497.5,147,15,0]],"t":[[106,345,0]],"p":[],"min":1},
{"s":[49,712],"n":4,"b":[[200,34,480,80],[200,752,480,80],[-26,393,80,800],[426,393,80,800],[325,584.5,120,15,0],[203,319,118,12,30]],"t":[[282,712,0],[327,577,0]],"p":[],"min":1},
{"s":[266,336],"n":6,"b":[[200,34,480,80],[200,752,480,80],[-26,393,80,800],[426,393,80,800],[67,498.5,106,17,0],[66,257.5,104,15,0],[312.5,343,147,14,0],[130,211.5,14,77,0]],"t":[[91,250,0],[73,490,0]],"p":[],"min":2},
{"s":[173.5,245],"n":5,"b":[[200,34,480,80],[200,752,480,80],[-26,393,80,800],[426,393,80,800],[167,252,99,14,0],[61,436,94,18,0]],"t":[[41,427,0],[85,427,0]],"p":[[232,712]],"min":1},
{"s":[319,712],"n":4,"b":[[200,34,480,80],[200,752,480,80],[-26,393,80,800],[426,393,80,800],[65.5,513,103,14,0],[92,417,156,16,0],[64.5,253,101,14,0],[107,614,101,12,-60]],"t":[[74,506,0],[44,246,0],[87,246,0]],"p":[[247,712]],"min":2},
{"s":[270.5,248],"n":2,"b":[[200,34,480,80],[200,752,480,80],[-26,393,80,800],[426,393,80,800],[273,351.5,115,17,0],[249,256,141,16,0],[112,574,113,14,0],[154,438,104,12,20]],"t":[[130.5,567,0],[83.5,567,0]],"p":[[243.5,343]],"g":[[157.5,532,8,70,0]],"min":1},
{"s":[62,712],"n":6,"b":[[200,34,480,80],[200,752,480,80],[-26,393,80,800],[426,393,80,800],[276,412.5,149,17,0],[305,510.5,162,17,0],[222.5,320,108,14,0]],"t":[[332,502,0],[243.5,404,0],[259,502,0]],"p":[[281,712],[343,712]],"min":2},
{"s":[329,712],"n":4,"b":[[200,34,480,80],[200,752,480,80],[-26,393,80,800],[426,393,80,800],[296,496,180,18,0],[289,333.5,194,17,0],[135,185.5,175,15,0],[281,577,108,12,45],[268,248,99,14,0],[266,421,88,14,0]],"t":[[265,325,0],[214,325,0],[259,487,0]],"p":[[207,712]],"d":[[339,319,68,12,0]],"min":2},
{"s":[181,250],"n":3,"b":[[200,34,480,80],[200,752,480,80],[-26,393,80,800],[426,393,80,800],[304,576,149,16,0],[94,417.5,160,17,0],[144,258,134,16,0],[181,477,102,12,-30],[98,613,64,12,45],[264,416,60,12,45]],"t":[[95,409,0],[43,409,0],[319.5,568,0]],"p":[[217,712],[49,712]],"g":[[122,375,8,68,0]],"d":[[121.5,706,67,12,0]],"min":2},
{"s":[47,712],"n":3,"b":[[200,34,480,80],[200,752,480,80],[-26,393,80,800],[426,393,80,800],[327.5,173,117,18,0],[326,259.5,120,17,0],[289,592,74,12,-45],[281,96,106,14,0]],"t":[[301,164,0],[362,164,0],[334,251,0]],"p":[[247,712]],"c":[[293,251]],"min":2},
{"s":[351,712],"n":5,"b":[[200,34,480,80],[200,752,480,80],[-26,393,80,800],[426,393,80,800],[197,253,93,14,0],[107,590,186,18,0],[160,433.5,113,15,0],[112,499,79,12,45],[181.5,351,91,14,0],[211.5,169,106,14,0],[207,535,18,92,0]],"t":[[161.5,426,0],[200.5,246,0],[81,581,0],[171,581,0]],"p":[[199,712],[43,712]],"c":[[121,581]],"min":3},
{"s":[296,712],"n":3,"b":[[200,34,480,80],[200,752,480,80],[-26,393,80,800],[426,393,80,800],[60,341.5,92,17,0],[311,578.5,150,17,0],[82,252.5,107,17,0],[157,413,65,12,60],[135,146,61,12,-20],[127.5,178,73,14,0],[320,528.5,16,83,0]],"t":[[59.5,244,0],[112.5,244,0],[292,570,0]],"p":[[181,712]],"m":[[247,318,16,73,0,0,67]],"P":4,"min":2},
{"s":[265,712],"n":3,"b":[[200,34,480,80],[200,752,480,80],[-26,393,80,800],[426,393,80,800],[167,427.5,128,15,0],[204,194.5,116,15,0],[291,594.5,136,17,0]],"t":[[284,586,0],[332,586,0],[222,187,0]],"p":[[193,420],[36,712]],"g":[[257,147,8,80,0]],"m":[[159,535,67,16,0,51,0]],"P":4,"min":2},
{"s":[267,328],"n":3,"b":[[200,34,480,80],[200,752,480,80],[-26,393,80,800],[426,393,80,800],[313,424.5,109,17,0],[307,335.5,158,15,0],[268,673,16,78,0]],"t":[[299,712,0],[364,712,0],[344.5,416,0]],"p":[[325,328]],"o":[[189,192,189,262],[63,305,63,375]],"min":2},
{"s":[88,712],"n":2,"b":[[200,34,480,80],[200,752,480,80],[-26,393,80,800],[426,393,80,800],[90,174,152,14,0],[302.5,589,167,16,0],[88.5,498,149,18,0],[245,173,86,12,60],[62,453,15,72,0],[119,422,77,14,0],[318,537,15,88,0]],"t":[[94,489,0],[138,489,0],[358,581,0]],"p":[[278,712],[353,712]],"d":[[380,198,12,72,0]],"min":2},
{"s":[354,712],"n":3,"b":[[200,34,480,80],[200,752,480,80],[-26,393,80,800],[426,393,80,800],[74.5,179,121,16,0],[140,272.5,121,17,0],[283,332,70,12,45]],"t":[[112.5,264,1],[167.5,264,1],[51,171,0]],"p":[[112,712]],"min":2},
{"s":[148,712],"n":3,"b":[[200,34,480,80],[200,752,480,80],[-26,393,80,800],[426,393,80,800],[308,513,156,14,0],[253,180,147,14,0],[209,544,92,12,60],[273,424,77,14,0]],"t":[[212.5,173,0],[293.5,173,0],[296,506,0],[360,506,0]],"p":[[220,712],[39,712]],"g":[[322,466.5,8,79,0]],"min":3},
{"s":[76,712],"n":3,"b":[[200,34,480,80],[200,752,480,80],[-26,393,80,800],[426,393,80,800],[290,272,139,16,0],[234,494,179,16,0],[237.5,402,93,14,0]],"t":[[254.5,486,0],[325.5,264,0]],"p":[[263.5,264]],"w":[[109,74,95,21]],"P":4,"min":2},
{"s":[331,712],"n":3,"b":[[200,34,480,80],[200,752,480,80],[-26,393,80,800],[426,393,80,800],[68,354,108,14,0],[144,575,167,18,0],[241,178,199,18,0],[326,402,77,12,-45],[126.5,524,17,84,0],[204.5,523.5,14,85,0],[93,313.5,17,67,0]],"t":[[88.5,566,0],[176.5,566,0],[56,347,0]],"p":[[112,712],[46,712]],"d":[[20,558,12,86,0]],"m":[[284,351,87,16,0,54,0]],"P":4,"min":3},
{"s":[258,712],"n":2,"b":[[200,34,480,80],[200,752,480,80],[-26,393,80,800],[426,393,80,800],[238,431.5,96,15,0],[73.5,176,119,18,0],[104,333,180,14,0],[310,206,111,12,45],[72,561,70,12,45],[100,666.5,17,91,0]],"t":[[217,424,0],[71,167,0],[71,712,0],[263,424,0]],"p":[[129,712],[84,326]],"c":[[32,167]],"min":2},
{"s":[243,712],"n":2,"b":[[200,34,480,80],[200,752,480,80],[-26,393,80,800],[426,393,80,800],[60,417,92,16,0],[222,173,122,14,0],[298,591.5,176,17,0],[301,515,102,12,20],[107,246,86,12,-30]],"t":[[211,166,0],[233,583,0],[256,166,0]],"p":[[41,409],[104,712]],"g":[[261,550,8,66,0]],"o":[[64,544,64,614],[168,382,168,452]],"min":2},
{"s":[328,712],"n":3,"b":[[200,34,480,80],[200,752,480,80],[-26,393,80,800],[426,393,80,800],[61,495,94,18,0],[81,581.5,92,15,0],[322.5,355.5,127,17,0],[335.5,257.5,101,15,0],[329,187,78,12,30],[72,451.5,17,69,0]],"t":[[294,347,1],[346,347,1],[43,486,0],[76,574,0]],"p":[[145,712],[210,712]],"min":3},
{"s":[122,712],"n":3,"b":[[200,34,480,80],[200,752,480,80],[-26,393,80,800],[426,393,80,800],[243,342,183,16,0],[195,514,191,14,0],[195,160,62,12,-60],[234,597,79,12,-45],[134.5,473.5,15,67,0],[274.5,300.5,18,67,0],[246.5,436,83,14,0]],"t":[[162.5,507,0],[312.5,334,0],[263.5,507,0]],"p":[[53,712],[210.5,334]],"d":[[380,235,12,76,0]],"w":[[102,74,58,25]],"P":4,"min":3},
{"s":[341,712],"n":4,"b":[[200,34,480,80],[200,752,480,80],[-26,393,80,800],[426,393,80,800],[339.5,429,93,16,0],[75,341,122,14,0],[90,254.5,152,17,0],[198,512,99,12,30],[132,552,63,12,-30],[152,167,92,14,0],[335,337,91,14,0]],"t":[[133,246,0],[333,421,0],[161,712,0],[90,334,0]],"p":[[97,712],[209,712]],"m":[[195,410,65,16,0,38,0]],"P":4,"min":4},
{"s":[213,712],"n":5,"b":[[200,34,480,80],[200,752,480,80],[-26,393,80,800],[426,393,80,800],[102,595,90,16,0],[96.5,493,165,16,0],[225,184,82,12,-30],[111,435,16,100,0],[185,448.5,18,73,0]],"t":[[79,485,0],[145,485,0],[106,587,0],[365,712,0]],"p":[[305,712],[89,712],[43,712]],"g":[[330,674.5,8,75,0]],"c":[[37,485]],"min":4},
{"s":[352,566],"n":3,"b":[[200,34,480,80],[200,752,480,80],[-26,393,80,800],[426,393,80,800],[178,340,200,14,0],[261,193,95,14,0],[339.5,573.5,93,15,0],[135,429,179,18,0],[231,510,76,12,-30],[86,541,99,12,30],[285.5,107,78,14,0],[251,292,14,82,0]],"t":[[280.5,186,0],[95.5,420,0],[213,333,0]],"p":[[165,333],[133,712]],"d":[[20,345,12,70,0]],"o":[[327,365,327,435],[159,525,159,595]],"min":3},
{"s":[64,414],"n":3,"b":[[200,34,480,80],[200,752,480,80],[-26,393,80,800],[426,393,80,800],[248,185,175,18,0],[61.5,421,95,14,0],[161,514,105,12,-60],[283,615,60,12,-45],[257.5,98,65,14,0],[153,661,18,102,0]],"t":[[275.5,176,1],[234.5,176,1],[185,712,0],[346,712,0]],"p":[[122,712],[283,712]],"g":[[318,669.5,8,85,0]],"min":3},
{"s":[87,712],"n":3,"b":[[200,34,480,80],[200,752,480,80],[-26,393,80,800],[426,393,80,800],[116,497,149,16,0],[131,254,145,18,0],[117,421,76,12,-30],[150,189,69,12,-45]],"t":[[91.5,245,0],[161.5,489,0],[241,712,0]],"p":[[294,712],[182,712]],"m":[[220,331,82,16,0,58,0]],"P":4,"w":[[302,74,90,24]],"min":3},
{"s":[147,712],"n":2,"b":[[200,34,480,80],[200,752,480,80],[-26,393,80,800],[426,393,80,800],[314,587.5,144,17,0],[93,336,158,14,0],[157,160,110,12,-60],[257,373,67,12,-30],[54,246,69,14,0]],"t":[[263,579,0],[116,329,0],[353,579,0],[44,329,0]],"p":[[99,712],[238,712],[335,712]],"d":[[380,314,12,86,0]],"c":[[306,579]],"min":2},
{"s":[344,712],"n":4,"b":[[200,34,480,80],[200,752,480,80],[-26,393,80,800],[426,393,80,800],[92.5,353,157,14,0],[130,504.5,140,17,0],[207,185,128,18,0],[177,595,102,18,0],[277,528,80,12,20],[212,303,66,12,60]],"t":[[150,586,0],[191,586,0],[39,346,0],[138,346,0]],"p":[[137,496],[214,712]],"g":[[228,548.5,8,75,0]],"o":[[321,443,321,513],[85,239,85,309]],"min":3}
];

/* ---- own little synth (core only exposes fixed tones); respects the shell's mute switch ---- */
let AC=null;
function snd(f,d,type='sine',v=.05,f2=0,delay=0){if(store.get('mute',false))return;try{AC=AC||new(window.AudioContext||window.webkitAudioContext)();if(AC.state==='suspended')AC.resume();const t=AC.currentTime+delay,o=AC.createOscillator(),gn=AC.createGain();o.type=type;o.frequency.setValueAtTime(f,t);if(f2)o.frequency.exponentialRampToValueAtTime(f2,t+d);gn.gain.setValueAtTime(v,t);gn.gain.exponentialRampToValueAtTime(.0001,t+d);o.connect(gn).connect(AC.destination);o.start(t);o.stop(t+d+.03)}catch(e){}}
const S={
 fire:()=>{snd(210,.12,'triangle',.07,520);snd(900,.06,'sine',.03,300,.01)},
 ping:n=>{const f=520*Math.pow(1.19,n);snd(f,.09,'triangle',.06,f*1.04);snd(f*2.5,.05,'sine',.015,0,.005)},
 boing:()=>{snd(180,.22,'sine',.07,520);snd(360,.15,'triangle',.03,900,.02)},
 bonk:k=>{snd(150+k*20,.12,'square',.035,70);snd(330+k*40,.1,'triangle',.05,520+k*40,.03)},
 flop:()=>snd(120,.1,'sine',.06,60),
 glass:()=>{for(let i=0;i<6;i++)snd(rand(1900,3600),.06,'triangle',.025,rand(1200,2600),i*.018)},
 boom:()=>{snd(160,.45,'sawtooth',.06,40);snd(90,.5,'square',.035,30,.02);for(let i=0;i<5;i++)snd(rand(600,1500),.1,'triangle',.02,0,.05+i*.05)},
 warp:()=>{snd(300,.16,'sine',.05,1400);snd(1500,.12,'sine',.03,400,.1)},
 oops:()=>{snd(700,.12,'square',.03,500);snd(500,.2,'square',.03,320,.12)},
 fizz:()=>snd(400,.18,'sine',.03,160),
 pop:()=>{snd(500,.08,'triangle',.05,900);snd(900,.1,'sine',.03,1300,.06)},
 tick:()=>snd(1300,.015,'square',.012)
};

/* ---- level access: 1-30 baked, later ones reuse 11-30 mirrored ---- */
function mirrorL(L){const m=x=>400-x,c=JSON.parse(JSON.stringify(L));
 c.s[0]=m(c.s[0]);for(const b of c.b){b[0]=m(b[0]);b[4]=-(b[4]||0)}for(const t of c.t)t[0]=m(t[0]);for(const p of c.p)p[0]=m(p[0]);
 for(const k of['g','d','m'])if(c[k])for(const b of c[k]){b[0]=m(b[0]);b[4]=-(b[4]||0);if(k==='m')b[5]=-b[5]}
 if(c.c)for(const q of c.c)q[0]=m(q[0]);if(c.w)for(const q of c.w){q[0]=m(q[0]);q[3]=-q[3]}if(c.o)for(const q of c.o){q[0]=m(q[0]);q[2]=m(q[2])}return c}
function levelData(n,flip){const N=LV.length;let L,mir=!!flip;if(n<=N)L=LV[n-1];else{const k=n-N-1;L=LV[10+k%(N-10)];mir=mir!==(Math.floor(k/(N-10))%2===0)}
 L=JSON.parse(JSON.stringify(L));return mir?mirrorL(L):L}

/* ================= drawing ================= */
const INK='#2b1d3a';
const GC=['#9b6cf0','#ff8a3d','#4cc26e','#ff5c8a','#3aa8ff'];
function tent(g){const gr=g.createLinearGradient(0,Y0,0,Y1);gr.addColorStop(0,'#2a1f55');gr.addColorStop(1,'#3d2c74');g.fillStyle=gr;g.fillRect(X0,Y0,X1-X0,Y1-Y0);
 for(let x=X0,i=0;x<X1;x+=30,i++)if(i%2){g.fillStyle='rgba(255,255,255,.045)';g.fillRect(x,Y0,30,Y1-Y0)}
 /* scalloped canopy shadow and a couple of spotlights */
 for(const[x,y,r,a]of[[110,Y0,240,.13],[300,Y0,220,.1],[200,Y1,260,.08]]){const q=g.createRadialGradient(x,y,0,x,y,r);q.addColorStop(0,`rgba(255,226,150,${a})`);q.addColorStop(1,'rgba(255,226,150,0)');g.fillStyle=q;g.fillRect(X0,Y0,X1-X0,Y1-Y0)}
 g.fillStyle='rgba(15,8,40,.25)';for(let x=X0;x<X1+20;x+=30){g.beginPath();g.arc(x+15,Y0,15,0,Math.PI);g.fill()}}
function frame(g){
 /* cream sign band behind the HUD, a scalloped coral edge, then the ceiling beam with bunting */
 g.fillStyle='#fff3d6';g.fillRect(0,0,LW,56);g.fillStyle='#ffe3ad';g.fillRect(0,50,LW,6);
 const bg=g.createLinearGradient(0,56,0,Y0);bg.addColorStop(0,'#6b3a22');bg.addColorStop(1,'#8a4b2a');g.fillStyle=bg;g.fillRect(0,56,LW,Y0-56);
 g.fillStyle='#ff7d6b';for(let x=10;x<LW+10;x+=20)dot(g,x,57,8);g.fillStyle='#e9604f';for(let x=10;x<LW+10;x+=20){g.beginPath();g.arc(x,57,8,.15*Math.PI,.85*Math.PI);g.fill()}
 g.fillStyle=INK;g.fillRect(0,Y0-3,LW,3);
 const fl=['#ff4757','#ffc312','#2e86ff','#2ed573','#ff6fb5','#a55eea'];g.strokeStyle='#f7e7c8';g.lineWidth=1.5;g.beginPath();g.moveTo(0,Y0-6);for(let x=0;x<=LW;x+=44)g.quadraticCurveTo(x+22,Y0-1,x+44,Y0-6);g.stroke();
 for(let x=6,i=0;x<LW;x+=22,i++){const y=Y0-6+Math.sin(((x+11)%44)/44*Math.PI)*2.5;g.fillStyle=fl[i%6];g.beginPath();g.moveTo(x,y);g.lineTo(x+16,y);g.lineTo(x+8,y+12);g.closePath();g.fill();g.fillStyle='rgba(255,255,255,.28)';g.beginPath();g.moveTo(x+2,y);g.lineTo(x+8,y);g.lineTo(x+7.5,y+8);g.closePath();g.fill()}
 /* side posts: candy stripes */
 for(const[x0,w]of[[0,X0],[X1,LW-X1]]){g.save();g.beginPath();g.rect(x0,Y0-4,w,Y1-Y0+8);g.clip();g.fillStyle='#fff3e0';g.fillRect(x0,Y0-4,w,Y1-Y0+8);g.fillStyle='#ff4f6d';for(let y=Y0-40;y<Y1+20;y+=26){g.beginPath();g.moveTo(x0,y);g.lineTo(x0+w,y-12);g.lineTo(x0+w,y);g.lineTo(x0,y+12);g.closePath();g.fill()}
  g.fillStyle='rgba(43,29,58,.25)';g.fillRect(x0===0?X0-3:X1,Y0-4,3,Y1-Y0+8);g.restore()}
 /* stage floor */
 const fg=g.createLinearGradient(0,Y1,0,LH);fg.addColorStop(0,'#c77a3e');fg.addColorStop(1,'#8a4b23');g.fillStyle=fg;g.fillRect(0,Y1,LW,LH-Y1);
 g.fillStyle='#e9a35c';g.fillRect(0,Y1,LW,5);g.fillStyle=INK;g.fillRect(0,Y1-2,LW,2);
 g.fillStyle='rgba(70,30,10,.35)';for(let y=Y1+16;y<LH;y+=14)g.fillRect(0,y,LW,1.5);for(let x=30,i=0;x<LW;x+=70,i++)g.fillRect(x+(i%2)*35,Y1+5,1.5,LH-Y1);
 g.fillStyle='#ffd23f';for(let x=24;x<LW;x+=44){dot(g,x,Y1+24,2.4)}}
function board(g,B,tint){g.save();g.translate(B.cx,B.cy);g.rotate(B.a);const w=B.hw*2,h=B.hh*2,top=tint||'#ffd28a',bot=tint?shade(tint,-.22):'#df8e3e';
 g.fillStyle='rgba(10,5,30,.32)';rr(g,-w/2+2,-h/2+5,w+2,h+2,6);g.fill();
 g.fillStyle=INK;rr(g,-w/2-2,-h/2-2,w+4,h+4,6);g.fill();
 const gr=g.createLinearGradient(0,-h/2,0,h/2);gr.addColorStop(0,top);gr.addColorStop(1,bot);g.fillStyle=gr;rr(g,-w/2,-h/2,w,h,4);g.fill();
 g.fillStyle='rgba(255,255,255,.38)';if(w>=h)rr(g,-w/2+3,-h/2+1.5,w-6,Math.min(3.5,h*.25),1.5);else rr(g,-w/2+1.5,-h/2+3,Math.min(3.5,w*.25),h-6,1.5);g.fill();
 g.fillStyle='rgba(110,55,20,.35)';
 if(w>=h){for(let x=-w/2+36;x<w/2-12;x+=36)g.fillRect(x,-h/2+2,1.5,h-4);dot(g,-w/2+6,h*.08,1.5);dot(g,w/2-6,h*.08,1.5)}
 else{for(let y=-h/2+32;y<h/2-12;y+=32)g.fillRect(-w/2+2,y,w-4,1.5);dot(g,0,-h/2+6,1.5);dot(g,0,h/2-6,1.5)}
 g.restore()}
function bgFor(L){return sprite(LW,LH,0,0,g=>{tent(g);frame(g);
 for(let i=BASEN;i<L.b.length;i++){const b=L.b[i];board(g,box(b[0],b[1],b[2],b[3],(b[4]||0)*D2R),b[4]?'#7fd6e8':null)}},2)}
/* the launcher critter: round body, an eye that follows the aim, a striped tube */
function critter(g,x,y,ang,t,recoil,sq){const bob=Math.sin(t*3)*1.2,px=x,py=y-30;
 g.fillStyle='rgba(10,5,30,.35)';ell(g,x,y+1,22,5);
 /* tube */
 g.save();g.translate(px,py+bob*.5);g.rotate(ang);const L0=-recoil*7;
 g.fillStyle=INK;rr(g,L0-2,-9,38,18,7);g.fill();g.fillStyle='#fff3e0';rr(g,L0,-7,34,14,5);g.fill();
 g.save();rr(g,L0,-7,34,14,5);g.clip();g.fillStyle='#ff4f6d';for(let k=0;k<5;k++){g.beginPath();g.moveTo(L0+k*9,-8);g.lineTo(L0+k*9+5,-8);g.lineTo(L0+k*9+1,8);g.lineTo(L0+k*9-4,8);g.closePath();g.fill()}g.fillStyle='rgba(255,255,255,.4)';g.fillRect(L0,-6,34,3);g.restore();
 g.fillStyle=INK;rr(g,L0+30,-11,9,22,4);g.fill();g.fillStyle='#ffc312';rr(g,L0+31.5,-9.5,6,19,3);g.fill();g.restore();
 /* body */
 const s=1+sq*.12;g.save();g.translate(x,y);g.scale(s,1/s);g.translate(0,bob);
 g.fillStyle=INK;dot(g,-9,-2,6.5);dot(g,9,-2,6.5);g.fillStyle='#1f8f6c';dot(g,-9,-2,4.5);dot(g,9,-2,4.5);
 g.fillStyle=INK;ell(g,0,-22,20.5,21);const bg=g.createLinearGradient(0,-42,0,0);bg.addColorStop(0,'#62f0c0');bg.addColorStop(1,'#22b386');g.fillStyle=bg;ell(g,0,-22,18.5,19);
 g.fillStyle='rgba(255,255,255,.5)';ell(g,-7,-33,6,3.5);g.fillStyle='#c9ffe9';ell(g,0,-12,10,6);
 /* eye */
 const ex=Math.cos(ang),ey=Math.sin(ang);g.fillStyle=INK;dot(g,0,-24,9.5);g.fillStyle='#fff';dot(g,0,-24,8);g.fillStyle=INK;dot(g,ex*3.6,-24+ey*3.6,4.2);g.fillStyle='#fff';dot(g,ex*3.6+1.4,-25.4+ey*3.6,1.4);
 g.fillStyle='#ff8fb1';ell(g,-11,-15,3.2,2);ell(g,11,-15,3.2,2);
 g.restore()}
/* cardboard grump cut-out, drawn with its feet at the origin */
function grump(g,col,t,face,linked){const w=TW,h=TH;
 g.fillStyle=INK;rr(g,-8,-5,16,6,2);g.fill();g.fillStyle='#b77a45';rr(g,-6.5,-4,13,4,1.5);g.fill();
 const bodyPath=(e)=>{g.beginPath();g.moveTo(-w/2-e,-6+e);g.lineTo(-w/2-e,-h+14);g.quadraticCurveTo(-w/2-e,-h-e,0,-h-e);g.quadraticCurveTo(w/2+e,-h-e,w/2+e,-h+14);g.lineTo(w/2+e,-6+e);g.closePath()};
 /* horns */
 g.fillStyle=INK;for(const s of[-1,1]){g.beginPath();g.moveTo(s*5,-h+2);g.lineTo(s*14,-h-9);g.lineTo(s*12.5,-h+6);g.closePath();g.fill()}
 g.fillStyle='#ffe9c2';for(const s of[-1,1]){g.beginPath();g.moveTo(s*6.5,-h+3);g.lineTo(s*12.8,-h-6);g.lineTo(s*11.5,-h+5);g.closePath();g.fill()}
 bodyPath(2.2);g.fillStyle=INK;g.fill();bodyPath(.6);g.fillStyle='#d9b07a';g.fill();
 bodyPath(-1.4);const gr=g.createLinearGradient(0,-h,0,0);gr.addColorStop(0,shade(col,.12));gr.addColorStop(1,shade(col,-.18));g.fillStyle=gr;g.fill();
 g.fillStyle='rgba(255,255,255,.22)';ell(g,-6,-h+9,5,3);
 /* face: one big eye, cross brows, a toothy scowl */
 const ey=-h+19;g.fillStyle='#fff';dot(g,0,ey,7.5);g.fillStyle=INK;const lk=face==null?Math.sin(t*1.3)*1.6:face;dot(g,lk,ey+.8,3.6);g.fillStyle='#fff';dot(g,lk+1.2,ey-.6,1.1);
 g.strokeStyle=INK;g.lineWidth=2.8;g.lineCap='round';g.beginPath();g.moveTo(-9,ey-10);g.lineTo(-1.5,ey-6.5);g.moveTo(9,ey-10);g.lineTo(1.5,ey-6.5);g.stroke();
 g.fillStyle=INK;rr(g,-7,-17,14,6,3);g.fill();g.fillStyle='#fff';g.beginPath();g.moveTo(-5,-17);g.lineTo(-3,-13.5);g.lineTo(-1,-17);g.closePath();g.fill();g.beginPath();g.moveTo(1,-17);g.lineTo(3,-13.5);g.lineTo(5,-17);g.closePath();g.fill();
 if(linked){g.fillStyle=INK;dot(g,0,-30,6.5);g.fillStyle='#ffd23f';dot(g,0,-30,5);g.strokeStyle=INK;g.lineWidth=1.6;g.beginPath();g.ellipse(-1.6,-30,2.4,1.5,0,0,TAU);g.ellipse(1.6,-30,2.4,1.5,0,0,TAU);g.stroke()}}
/* cardboard chick: must not be hit */
function chick(g,t,hurt){const h=TH;g.fillStyle=INK;rr(g,-8,-5,16,6,2);g.fill();g.fillStyle='#b77a45';rr(g,-6.5,-4,13,4,1.5);g.fill();
 const wob=hurt?Math.sin(t*40)*hurt*.2:0;g.save();g.rotate(wob);
 g.fillStyle=INK;ell(g,0,-21,16.5,17);dot(g,0,-38,12);g.fillStyle='#d9b07a';ell(g,0,-21,15,15.5);dot(g,0,-38,10.5);
 g.fillStyle=hurt?'#ffb3b3':'#ffe066';ell(g,0,-21,13.3,13.8);dot(g,0,-38,9);
 g.fillStyle='#ffd23f';ell(g,9,-19,5,7);g.fillStyle='rgba(255,255,255,.5)';ell(g,-4,-43,3.5,2);
 /* tuft, eyes, beak, cheeks */
 g.strokeStyle=INK;g.lineWidth=2;g.lineCap='round';g.beginPath();g.moveTo(0,-47);g.quadraticCurveTo(2,-53,5,-51);g.stroke();
 g.fillStyle=INK;if(hurt){g.lineWidth=1.8;g.beginPath();for(const s of[-1,1]){g.moveTo(s*4-2,-41);g.lineTo(s*4+2,-37);g.moveTo(s*4+2,-41);g.lineTo(s*4-2,-37)}g.stroke()}else{dot(g,-3.8,-39,1.9);dot(g,3.8,-39,1.9)}
 g.fillStyle='#ff8a3d';g.beginPath();g.moveTo(-3,-35);g.lineTo(3,-35);g.lineTo(0,-31);g.closePath();g.fill();
 g.fillStyle='rgba(255,120,150,.6)';ell(g,-7,-35,2.4,1.5);ell(g,7,-35,2.4,1.5);
 g.restore();
 /* a little heart sign: hands off */
 const k=1+Math.sin(t*4)*.06;g.save();g.translate(0,-h-8);g.scale(k,k);g.fillStyle=INK;heart(g,0,0,8);g.fillStyle='#ff5c8a';heart(g,0,0,6);g.restore()}
function heart(g,x,y,r){g.beginPath();g.moveTo(x,y+r*.8);g.bezierCurveTo(x-r*1.4,y-r*.1,x-r*.6,y-r*1.2,x,y-r*.4);g.bezierCurveTo(x+r*.6,y-r*1.2,x+r*1.4,y-r*.1,x,y+r*.8);g.fill()}
function ballG(g,x,y,r,spin){g.fillStyle=INK;dot(g,x,y,r+1.6);g.fillStyle='#ff4f6d';dot(g,x,y,r);g.save();g.beginPath();g.arc(x,y,r,0,TAU);g.clip();g.fillStyle='#fff';g.save();g.translate(x,y);g.rotate(spin);g.fillRect(-r,-1.6,r*2,3.2);g.restore();g.restore();g.fillStyle='rgba(255,255,255,.75)';dot(g,x-r*.35,y-r*.38,r*.3)}
function crateG(g,x,y,t,lit){const s=CS;g.fillStyle='rgba(10,5,30,.3)';ell(g,x,y+1,s*.6,4);
 /* rocket tips poking out */
 for(const[dx,c]of[[-7,'#ff4757'],[6,'#2e86ff']]){g.fillStyle=INK;rr(g,x+dx-4,y-s-9,8,14,3);g.fill();g.fillStyle=c;rr(g,x+dx-2.5,y-s-7.5,5,11,2);g.fill();g.fillStyle='#fff';g.beginPath();g.moveTo(x+dx-2.5,y-s-7.5);g.lineTo(x+dx,y-s-12);g.lineTo(x+dx+2.5,y-s-7.5);g.closePath();g.fill()}
 g.fillStyle=INK;rr(g,x-s/2-2,y-s-2,s+4,s+4,4);g.fill();g.fillStyle='#c98a4b';rr(g,x-s/2,y-s,s,s,3);g.fill();
 g.strokeStyle='#8a5530';g.lineWidth=3;g.beginPath();g.moveTo(x-s/2+3,y-s+3);g.lineTo(x+s/2-3,y-3);g.moveTo(x+s/2-3,y-s+3);g.lineTo(x-s/2+3,y-3);g.stroke();
 g.strokeStyle='#e8b27a';g.lineWidth=2;g.strokeRect(x-s/2+2,y-s+2,s-4,s-4);
 g.save();g.translate(x,y-s/2);g.rotate(-.15);g.fillStyle=INK;rr(g,-15,-7,30,14,4);g.fill();g.fillStyle=lit?'#fff':'#ffd23f';rr(g,-13.5,-5.5,27,11,3);g.fill();label(g,'POP',0,.5,10.5,'#ff4757','',0);g.restore()}
function padG(g,B,sq){g.save();g.translate(B.cx,B.cy);g.rotate(B.a);const w=B.hw*2,h=B.hh*2,horiz=w>=h,k=1-sq*.35;if(horiz)g.scale(1+sq*.08,k);else g.scale(k,1+sq*.08);
 g.fillStyle=INK;rr(g,-w/2-2,-h/2-2,w+4,h+4,7);g.fill();const gr=horiz?g.createLinearGradient(0,-h/2,0,h/2):g.createLinearGradient(-w/2,0,w/2,0);gr.addColorStop(0,'#7dff9e');gr.addColorStop(1,'#1fae55');g.fillStyle=gr;rr(g,-w/2,-h/2,w,h,5);g.fill();
 g.fillStyle='rgba(255,255,255,.85)';const n=Math.floor((horiz?w:h)/12);for(let i=0;i<n;i++){const u=-((horiz?w:h)/2)+6+i*12;g.beginPath();if(horiz){g.moveTo(u-3,2);g.lineTo(u,-2.5);g.lineTo(u+3,2)}else{g.moveTo(2,u-3);g.lineTo(-2.5,u);g.lineTo(2,u+3)}g.lineWidth=1.8;g.strokeStyle='rgba(255,255,255,.85)';g.stroke()}
 g.restore()}
function glassG(g,B,t){g.save();g.translate(B.cx,B.cy);g.rotate(B.a);const w=B.hw*2,h=B.hh*2;
 g.fillStyle='rgba(43,29,58,.6)';rr(g,-w/2-1.5,-h/2-1.5,w+3,h+3,3);g.fill();g.fillStyle='rgba(170,230,255,.42)';rr(g,-w/2,-h/2,w,h,2);g.fill();
 g.fillStyle='rgba(255,255,255,.75)';g.fillRect(-w/2+1.5,-h/2+4,1.6,h-8);const q=(t*.4)%1;g.fillStyle='rgba(255,255,255,.5)';g.fillRect(w/2-3,-h/2+h*q*.7+4,1.4,h*.2);
 g.fillStyle='#b8c4e0';rr(g,-w/2-2,-h/2-3,w+4,5,2);g.fill();rr(g,-w/2-2,h/2-2,w+4,5,2);g.fill();g.restore()}
function moverG(g,M,B,t){/* rail first */const x0=M[0]-M[5],y0=M[1]-M[6],x1=M[0]+M[5],y1=M[1]+M[6];g.strokeStyle='rgba(255,255,255,.18)';g.lineWidth=3;g.setLineDash([6,6]);g.beginPath();g.moveTo(x0,y0);g.lineTo(x1,y1);g.stroke();g.setLineDash([]);
 g.fillStyle='rgba(255,255,255,.3)';dot(g,x0,y0,3.5);dot(g,x1,y1,3.5);
 g.save();g.translate(B.cx,B.cy);g.rotate(B.a);const w=B.hw*2,h=B.hh*2;g.fillStyle='rgba(10,5,30,.32)';rr(g,-w/2+2,-h/2+5,w+2,h+2,6);g.fill();
 g.fillStyle=INK;rr(g,-w/2-2,-h/2-2,w+4,h+4,6);g.fill();const gr=g.createLinearGradient(0,-h/2,0,h/2);gr.addColorStop(0,'#c9d5f5');gr.addColorStop(1,'#6f7fae');g.fillStyle=gr;rr(g,-w/2,-h/2,w,h,4);g.fill();
 g.fillStyle='rgba(255,255,255,.55)';if(w>=h)g.fillRect(-w/2+3,-h/2+2,w-6,2.5);else g.fillRect(-w/2+2,-h/2+3,2.5,h-6);
 g.fillStyle='#4a557f';const n=w>=h?[[-w/2+5,0],[w/2-5,0]]:[[0,-h/2+5],[0,h/2-5]];for(const[a,b]of n)dot(g,a,b,1.8);
 /* chevrons show which way it travels */
 g.fillStyle='rgba(43,29,58,.45)';const ar=Math.sin(t*.9)>0?1:-1;if(w>=h){for(const s of[-1,1]){g.beginPath();g.moveTo(s*8+ar*4,0);g.lineTo(s*8-ar*2,-4);g.lineTo(s*8-ar*2,4);g.closePath();g.fill()}}
 g.restore()}
function portalG(g,o,t,k,glow){const mx=(o[0]+o[2])/2,my=(o[1]+o[3])/2,len=Math.hypot(o[2]-o[0],o[3]-o[1]),an=Math.atan2(o[3]-o[1],o[2]-o[0]);
 g.save();g.translate(mx,my);g.rotate(an);const c=k?'#ffb13d':'#b46bff';
 const q=g.createRadialGradient(0,0,0,0,0,len*.6);q.addColorStop(0,k?'rgba(255,177,61,.35)':'rgba(180,107,255,.35)');q.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=q;ell(g,0,0,len*.6,len*.45);
 g.strokeStyle=INK;g.lineWidth=7;g.beginPath();g.ellipse(0,0,len/2,9,0,0,TAU);g.stroke();
 g.strokeStyle=c;g.lineWidth=4+glow*3;g.beginPath();g.ellipse(0,0,len/2,9,0,0,TAU);g.stroke();
 g.strokeStyle='rgba(255,255,255,.8)';g.lineWidth=1.6;g.setLineDash([8,10]);g.lineDashOffset=-t*30*(k?1:-1);g.beginPath();g.ellipse(0,0,len/2-4,5,0,0,TAU);g.stroke();g.setLineDash([]);
 g.restore()}
function starShape(g,x,y,r,rot){g.beginPath();for(let i=0;i<10;i++){const q=i%2?r*.45:r,a=rot-Math.PI/2+i*Math.PI/5;g.lineTo(x+Math.cos(a)*q,y+Math.sin(a)*q)}g.closePath();g.fill()}

const TIPS={1:['Drag anywhere to aim, let go to shoot','Knock the grump over!'],2:['One ball can bowl over more than one grump'],3:['Bank it! Balls bounce off the boards','The dots show the path up to the first bounce'],
 4:['Never hit a chick with a heart sign!','Hitting one loses the level'],5:['Two bounces this time:','picture where the ball goes after the dots end'],6:['Glass stops a ball once, then it is gone'],8:['Green pads bounce for free:','they never count toward the 5 bounces'],
 10:['POP crates knock over everything inside their ring','(chicks too, so mind the ring)'],12:['Moving boards: time your shot.','Everything freezes while the ball flies'],14:['Portals: in one ring, out the other,','still going the same way'],
 16:['Linked grumps (gold badge) must fall to the SAME ball','or they pop back up'],18:['This grump swings on a rope: time it']};

const Game={
 _E:E,_LV:LV,_levelData:levelData,
 bestLine(){const m=store.get('shotStars',{});let n=0;for(const k in m)n+=m[k];return n?'★ '+n:''},
 begin(arc){this.arc=arc||null;if(arc){const r=arc.round||1;this.level=Math.min(LV.length,2+r+Math.floor(r/3));this.flip=Math.random()<.5}else{this.level=store.get('shotLevel',1);this.flip=false}this.setup()},
 setup(){const L=levelData(this.level,this.flip);this.L=L;this.bg=bgFor(L);this.st=fresh(L);this.balls=L.n;this.min=L.min||L.n;
  const nt=nTargets(L);this.tg=[];for(let i=0;i<nt;i++)this.tg.push({t:-1,dir:1,pop:0,col:GC[(i*2+this.level)%GC.length],fall:0,fx:0,fy:0,vy:0,spin:0});
  const[px,py]=pivot(L);this.px=px;this.py=py;
  /* first aim: up toward the middle of the room */
  const a0=Math.atan2(300-py,200-px);this.ang=clamp(a0,-Math.PI+.3,-.3);if(!(this.ang<0))this.ang=-Math.PI/2;this.aimR=190;
  Object.assign(this,{tm:0,clk:0,shot:null,drag:null,over:false,winT:0,loseT:0,why:'',settle:0,recoil:0,sq:0,shake:0,shots:0,dead:false,deadT:0,chk:null,chkDone:true,nudge:0,hurt:-1,hurtT:0,padSq:{},glassGone:{},crateGone:{},spark:[],shards:[],trail:[],drop:null,keys:{},tipHide:0,flash:0,hs:0});
  this.fx=new FX();this.fxT=new FX();
  this.tip=this.arc?(this.arc.round===1?['Drag to aim, let go to shoot','Knock over every grump']:null):TIPS[this.level]||null;
  this._tipY=null;hud('Bank Shot','',' ');this.hudUp()},
 hudUp(){const left=this.st.dn.filter(x=>!x).length;setSub(this.arc?`${left} ${left===1?'grump':'grumps'} left`:`Level ${this.level} · ${left} ${left===1?'grump':'grumps'} left`);setPill(`${this.balls} ${this.balls===1?'ball':'balls'}`,this.balls<=1&&left>0&&!this.over)},
 /* the tip panel goes in the highest band that covers no grump, chick, crate, portal or the launcher */
 tipY(h){if(this._tipY!=null)return this._tipY;const L=this.L,P=L.P||4,bx=[];for(let i=0;i<nTargets(L);i++){const B=targetBox(L,i,0);bx.push([B.cy-40,B.cy+30])}
  for(let i=0;i<nTargets(L)-L.t.length;i++){const S2=L.w[i];bx.push([S2[1],S2[1]+S2[2]+TH+8])}
  for(const p of L.p)bx.push([p[1]-TH-20,p[1]]);for(const c of L.c||[])bx.push([c[1]-CS-14,c[1]]);for(const o of L.o||[])bx.push([Math.min(o[1],o[3])-10,Math.max(o[1],o[3])+10]);bx.push([L.s[1]-80,L.s[1]]);
  for(let y=80;y<Y1-h-10;y+=6){if(bx.every(([a,b])=>b<y-4||a>y+h+4))return this._tipY=y}return this._tipY=80},
 busy(){return!!this.shot||this.over||this.winT>0||this.settle>0},
 aimPt(){return[this.px+Math.cos(this.ang)*this.aimR,this.py+Math.sin(this.ang)*this.aimR]},
 down(p){if(this.over||this.winT)return;if(this.dead){return}
  const[ax,ay]=this.aimPt(),near=Math.hypot(p.x-ax,p.y-ay)<46;
  if(!near){const tx=p.x,ty=p.y-60,d=Math.hypot(tx-this.px,ty-this.py);if(d>30){this.ang=Math.atan2(ty-this.py,tx-this.px);this.aimR=clamp(d,150,260)}}
  this.drag={x:p.x,y:p.y,t:this.tm,moved:0,ax:this.px+Math.cos(this.ang)*this.aimR,ay:this.py+Math.sin(this.ang)*this.aimR};S.tick()},
 move(p){const d=this.drag;if(!d)return;const dx=p.x-d.x,dy=p.y-d.y;d.moved=Math.max(d.moved,Math.hypot(dx,dy));
  /* the crosshair rides at half the finger's speed and well away from it: fine aim is easy */
  let ax=d.ax+dx*.5,ay=d.ay+dy*.5,r=Math.hypot(ax-this.px,ay-this.py);const a=Math.atan2(ay-this.py,ax-this.px);if(r<150){r=150}
  const old=this.ang;this.ang=a;this.aimR=Math.min(r,300);if(Math.abs(old-a)>.035){S.tick()}},
 up(){const d=this.drag;this.drag=null;if(!d||this.over||this.winT||this.dead)return;
  if(this.busy()){return}
  if(this.tm-d.t<.14&&d.moved<5){this.nudge=1.6;return}
  this.fire()},
 key(k,on){if(!on)return false;if(k==='ArrowLeft'||k==='ArrowDown'){this.ang-=.3*D2R;return true}if(k==='ArrowRight'||k==='ArrowUp'){this.ang+=.3*D2R;return true}
  if(k===' '||k==='Enter'){if(!this.busy()&&!this.dead)this.fire();return true}return false},
 fire(){if(this.balls<=0||this.busy())return;const L=this.L,W=world(L,this.st,this.clk),r=trace(L,W,this.st,this.ang);
  this.balls--;this.shots++;this.tipHide=1;
  let sp=1250;if(r.len/sp>2.1)sp=r.len/2.1;
  this.shot={r,d:0,sp,ei:0,ang:this.ang};this.trail=[];this.recoil=1;this.sq=1;S.fire();
  const[px,py]=[this.px+Math.cos(this.ang)*36,this.py+Math.sin(this.ang)*36];this.fx.puff(px,py,'rgba(255,255,255,.9)',6,40,4);this.hudUp()},
 ballAt(d){const s=this.shot.r.segs;for(const q of s){const len=Math.hypot(q[2]-q[0],q[3]-q[1]);if(d<=q[4]+len){const u=len?clamp((d-q[4])/len,0,1):1;return[q[0]+(q[2]-q[0])*u,q[1]+(q[3]-q[1])*u,q]}}const q=s[s.length-1];return[q[2],q[3],q]},
 event(e){const L=this.L;
  if(e.k==='b'){S.ping(e.n);this.spark.push({x:e.x,y:e.y,t:0,n:e.n,nx:e.nx,ny:e.ny});this.fx.ring(e.x,e.y,8,'#fff6c0');for(let i=0;i<5;i++){const a=Math.atan2(e.ny,e.nx)+rand(-1,1),v=rand(60,160);this.fx.add({k:'conf',x:e.x,y:e.y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,g:300,size:rand(2,3.5),life:rand(.25,.45),c:'#ffe07a'})}}
  else if(e.k==='pad'){S.boing();this.fx.ring(e.x,e.y,12,'#7dff9e');(L.d||[]).forEach((d,i)=>{if(ptBox(box(d[0],d[1],d[2],d[3],(d[4]||0)*D2R),e.x,e.y)<RB+2)this.padSq[i]=1});this.fx.text(e.x+e.nx*18,e.y+e.ny*18,'boing','#7dff9e',14,.6)}
  else if(e.k==='tg'){const a=this.tg[e.i];a.t=0;a.dir=(e.dx||0)>=0?1:-1;if(e.i<L.t.length){const q=L.t[e.i],reach=q[0]+a.dir*(TW/2+TH);if(reach<X0+4||reach>X1-4)a.dir=-a.dir;else if(q[1]<Y1-1){const sup=L.b.find(b=>!b[4]&&Math.abs(b[1]-b[3]/2-q[1])<2&&q[0]>=b[0]-b[2]/2-1&&q[0]<=b[0]+b[2]/2+1);if(sup&&(reach<sup[0]-sup[2]/2-8||reach>sup[0]+sup[2]/2+8)){const o=q[0]-a.dir*(TW/2+TH);if(o>=sup[0]-sup[2]/2-8&&o<=sup[0]+sup[2]/2+8&&o>X0+4&&o<X1-4)a.dir=-a.dir}}}a.bl=e.bl;if(e.i>=L.t.length){a.fx=0;a.vy=-120;a.spin=a.dir*6}
   const k=this.shot.kills=(this.shot.kills||0)+1;S.bonk(k);this.fx.burst(e.x,e.y,['#fff','#ffd23f',this.tg[e.i].col],10,150);this.hs=.07;this.fx.text(e.x,e.y-30,k>1?['','','Double!','Triple!','Quad!'][Math.min(4,k)]||'Wow!':'Bonk!','#fff',k>1?20:17,.8);this.shake=Math.max(this.shake,.12)}
  else if(e.k==='by'){S.oops();this.hurt=e.i;this.hurtT=0;this.fx.ring(e.x,e.y,22,'#ff4f6d');this.fx.text(e.x,e.y-56,'Ouch!','#ff8fa8',22,1.2);this.shake=.3}
  else if(e.k==='gl'){S.glass();this.glassGone[e.i]=1;const g=L.g[e.i];for(let n=0;n<16;n++)this.shards.push({x:g[0]+rand(-g[2]/2,g[2]/2),y:g[1]+rand(-g[3]/2,g[3]/2),vx:(e.dx||0)*rand(60,220)+rand(-60,60),vy:(e.dy||0)*rand(60,200)+rand(-140,20),r:rand(3,7),rot:rand(0,TAU),vr:rand(-12,12),t:0,life:rand(.7,1.2)})}
  else if(e.k==='cr'){S.boom();this.crateGone[e.i]=1;this.fx.ring(e.x,e.y,BLAST*.55,'#ffd23f');this.fx.ring(e.x,e.y,BLAST*.9,'#fff');this.fx.burst(e.x,e.y,['#ff4757','#ffc312','#2e86ff','#2ed573','#ff6fb5','#fff'],40,280);this.shake=.45;this.flash=.5}
  else if(e.k==='po'){S.warp();this.fx.ring(e.x,e.y,14,'#e0b0ff');this.fx.ring(e.x2,e.y2,14,'#ffd08a');this.trail.push(null)}
 },
 update(dt){this.tm+=dt;const L=this.L;
  if(!this.shot&&!this.over)this.clk+=dt;
  this.recoil=Math.max(0,this.recoil-dt*5);this.sq=Math.max(0,this.sq-dt*4);if(this.shake>0)this.shake-=dt;if(this.flash>0)this.flash-=dt*2;if(this.nudge>0)this.nudge-=dt;
  for(const k in this.padSq){this.padSq[k]-=dt*4;if(this.padSq[k]<=0)delete this.padSq[k]}
  if(this.hurt>=0)this.hurtT+=dt;
  /* the ball */
  if(this.hs>0)this.hs-=dt;const s=this.shot;if(s){s.d+=s.sp*dt*(this.hs>0?.12:1);const ev=s.r.ev;while(s.ei<ev.length&&ev[s.ei].d<=s.d){this.event(ev[s.ei]);s.ei++}
   /* once every grump is down the rest of the flight is just waiting: let the ball fade soon after */
   if(!s.cut&&!s.r.lose&&!s.r.pop.length&&this.st.dn.every((v,i)=>v||s.r.hit.indexOf(i)>=0&&ev.some((e,k)=>k<s.ei&&e.k==='tg'&&e.i===i)))s.cut=s.d+220;
   if(s.cut&&s.d>=s.cut&&s.d<s.r.len){const[x,y]=this.ballAt(s.d);this.drop={x,y,vx:0,vy:-40,t:.3};this.shot=null;this.endShot(s.r)}
   else{const d=Math.min(s.d,s.r.len),[x,y]=this.ballAt(d);this.trail.push([x,y]);if(this.trail.length>16)this.trail.shift();
   if(s.d>=s.r.len){const last=ev[ev.length-1];
    if(last&&last.k==='end'){S.fizz();this.drop={x,y,vx:(last.nx||0)*40+Math.cos(s.ang)*10,vy:-60,t:0}}
    this.shot=null;this.endShot(s.r)}}}
  else if(this.trail.length)this.trail.shift();
  if(this.drop){const q=this.drop;q.t+=dt;q.vy+=900*dt;q.x+=q.vx*dt;q.y+=q.vy*dt;if(q.y>Y1-6.5&&q.vy>0){q.y=Y1-6.5;q.vy*=-.45;q.vx*=.7}if(q.t>1.1)this.drop=null}
  for(const q of this.spark)q.t+=dt;this.spark=this.spark.filter(q=>q.t<.9);
  for(const q of this.shards){q.t+=dt;q.vy+=700*dt;q.x+=q.vx*dt;q.y+=q.vy*dt;q.rot+=q.vr*dt;if(q.y>Y1-2){q.y=Y1-2;q.vy*=-.3;q.vx*=.6}}this.shards=this.shards.filter(q=>q.t<q.life);
  for(const a of this.tg){if(a.t>=0)a.t+=dt;if(a.pop>0){a.pop-=dt*2.5;if(a.pop<=0){a.pop=0;a.t=-1}}}
  this.fx.update(dt);this.fxT.update(dt);
  if(this.settle>0){this.settle-=dt;if(this.settle<=0)this.judge()}
  /* dead-position check runs a few milliseconds a frame */
  if(this.chk&&!this.over){const t0=performance.now();let x;while(performance.now()-t0<4){x=this.chk.next();if(x.done){this.chk=null;if(!x.value)this.goDead();break}}}
  if(this.winT>0){this.winT+=dt;if(this.winT>1.5&&!this.over)this.win()}
  if(this.loseT>0){this.loseT+=dt;if(this.loseT>1.1&&!this.over)this.lose()}},
 endShot(r){if(r.lose){this.why='chick';this.loseT=.001;this.st=apply(this.st,r);return}
  for(const i of r.pop){const a=this.tg[i];a.pop=1;this.fx.text(a.fx||this.tgX(i),this.tgY(i)-70,'Together!','#ffd23f',16,1.2);S.pop()}
  this.st=apply(this.st,r);this.settle=.55;this.hudUp()},
 tgX(i){const L=this.L;return i<L.t.length?L.t[i][0]:targetBox(L,i,this.clk).cx},
 tgY(i){const L=this.L;return i<L.t.length?L.t[i][1]:targetBox(L,i,this.clk).cy+TH/2},
 judge(){if(won(this.st)){this.winT=.001;sfx.win();this.fxT.confetti();setPill('',false);return}
  if(this.balls<=0){this.why='balls';this.loseT=.001;return}
  /* can the rest still be knocked with what is left? (generous: windows half a degree wide count) */
  this.chk=solveG(this.L,this.st,this.balls,{minW:.5,res:.25,np:16})},
 goDead(){this.dead=true;this.why='dead';sfx.lose();this.shake=.3;this.loseT=0;
  setTimeout(()=>{if(this.dead&&AP.getScene()===this&&!this.over)this.lose()},1400)},
 lose(){if(this.over)return;this.over=true;const left=this.st.dn.filter(x=>!x).length,g=left===1?'grump':'grumps';
  if(this.why!=='dead')sfx.lose();
  const text=this.why==='chick'?'You bonked a chick! Anything with a heart sign must never be hit.':this.why==='dead'?`No aim left can knock the last ${left} ${g} with ${this.balls} ${this.balls===1?'ball':'balls'}.`:`Out of balls with ${left} ${g} still standing.`;
  if(this.arc){AP.arcade.end(false);return}
  modal({title:this.why==='chick'?'Not the chicks!':this.why==='dead'?'No way through':'Out of balls',text,btns:[{t:'Try again',p:1,f:()=>this.setup()},{t:'Menu',f:()=>location.hash=''}]})},
 win(){this.over=true;const used=this.shots,st=used<=this.min?3:used===this.min+1?2:1,left=this.balls;
  if(this.arc){AP.arcade.end(true,60+st*30+this.level*3);return}
  const M=store.get('shotStars',{});M[this.level]=Math.max(st,M[this.level]||0);store.set('shotStars',M);this.level++;store.set('shotLevel',this.level);
  modal({title:'All down!',stars:st,text:`${this.L.t.length+(this.L.w?this.L.w.length:0)} grumps bowled over with ${used} ${used===1?'ball':'balls'}${left?`, ${left} to spare`:''}.${st<3?` It can be done with ${this.min}.`:''}`,btns:[{t:'Next level',p:1,f:()=>this.setup()},{t:'Menu',f:()=>location.hash=''}]})},
 /* ---------------- drawing ---------------- */
 draw(g){const L=this.L,t=this.tm,clk=this.clk;
  g.save();if(this.shake>0)g.translate(Math.sin(t*61)*this.shake*10,Math.cos(t*47)*this.shake*6);
  blit(g,this.bg,0,0);
  const P=L.P||4;
  /* crate rings, portals, movers, pads, glass */
  (L.c||[]).forEach((c,i)=>{if(this.crateGone[i]||this.st.cu[i])return;g.save();g.strokeStyle='rgba(255,210,63,.4)';g.lineWidth=2;g.setLineDash([7,7]);g.lineDashOffset=-t*12;g.beginPath();g.arc(c[0],c[1]-CS/2,BLAST,0,TAU);g.stroke();g.restore();g.fillStyle='rgba(255,210,63,.05)';dot(g,c[0],c[1]-CS/2,BLAST)});
  (L.o||[]).forEach((o,i)=>portalG(g,o,t,i,0));
  (L.m||[]).forEach(m=>moverG(g,m,moverBox(m,clk,P),clk));
  (L.d||[]).forEach((d,i)=>padG(g,box(d[0],d[1],d[2],d[3],(d[4]||0)*D2R),this.padSq[i]>0?Math.sin(this.padSq[i]*Math.PI):0));
  (L.g||[]).forEach((q,i)=>{if(!this.glassGone[i]&&!this.st.gb[i])glassG(g,box(q[0],q[1],q[2],q[3],(q[4]||0)*D2R),t+i)});
  (L.c||[]).forEach((c,i)=>{if(!this.crateGone[i]&&!this.st.cu[i])crateG(g,c[0],c[1],t,0)});
  /* chicks */
  (L.p||[]).forEach((p,i)=>{g.save();g.translate(p[0],p[1]);chick(g,t+i,this.hurt===i?Math.max(.3,1-this.hurtT):0);g.restore();if(this.hurt===i){g.strokeStyle='#ff4f6d';g.lineWidth=3;g.beginPath();g.arc(p[0],p[1]-TH/2,34+Math.sin(t*8)*3,0,TAU);g.stroke()}});
  /* grumps */
  const nt=L.t.length;
  for(let i=0;i<this.tg.length;i++){const a=this.tg[i];
   if(i<nt){const q=L.t[i],linked=!!q[2];g.save();g.translate(q[0],q[1]);
    if(a.t>=0||a.pop>0){const u=a.pop>0?a.pop:Math.min(1,a.t/.42),e=a.pop>0?smooth(u):1-Math.pow(1-u,3)+Math.sin(Math.min(1,u)*Math.PI)*.0,
      bounce=a.t>=.42&&a.pop<=0?Math.sin(Math.min(1,(a.t-.42)/.2)*Math.PI)*.08*(1-Math.min(1,(a.t-.42)/.2)):0,ang=a.dir*(Math.PI/2)*(e-bounce);
     g.translate(a.dir*TW/2,0);g.rotate(ang);g.translate(-a.dir*TW/2,0);if(a.t>.42&&a.t<.5&&!a.flopped){a.flopped=1;S.flop();this.fx.puff(q[0]+a.dir*(TH-6),q[1]-4,'rgba(230,210,180,.9)',8,40,5)}
     grump(g,a.col,t,a.dir*2,linked);if(this.st.dn[i]||a.t>=0){g.fillStyle='rgba(30,20,60,.18)';g.fillRect(-TW/2-3,-TH-10,TW+6,TH+10)}}
    else{grump(g,a.col,t+i*1.7,null,linked)}
    g.restore();
    if(linked&&!this.st.dn[i]){/* a rope to its twin */const j=L.t.findIndex((r,k)=>k>i&&r[2]===q[2]);if(j>=0&&!this.st.dn[j]){const r=L.t[j];g.strokeStyle='rgba(255,210,63,.55)';g.lineWidth=2;g.setLineDash([4,5]);g.beginPath();g.moveTo(q[0],q[1]-30);g.quadraticCurveTo((q[0]+r[0])/2,Math.max(q[1],r[1])-10,r[0],r[1]-30);g.stroke();g.setLineDash([])}}}
   else{const S2=L.w[i-nt];if(a.t<0){const p=swingPose(S2,clk,P);g.strokeStyle=INK;g.lineWidth=3;g.beginPath();g.moveTo(S2[0],S2[1]);g.lineTo(p.ex,p.ey);g.stroke();g.strokeStyle='#e8d3a8';g.lineWidth=1.6;g.stroke();
     g.fillStyle=INK;dot(g,S2[0],S2[1]+3,5);g.fillStyle='#b8c4e0';dot(g,S2[0],S2[1]+3,3.4);
     g.save();g.translate(p.ex,p.ey);g.rotate(-p.th);g.translate(0,TH);grump(g,a.col,t,null,0);g.restore();a.fx=p.x;a.fy=p.y}
    else{/* rope snapped: tumbles down and off */const k=a.t;g.fillStyle=INK;dot(g,S2[0],S2[1]+3,5);g.fillStyle='#b8c4e0';dot(g,S2[0],S2[1]+3,3.4);
     const x=a.fx+a.dir*60*k,y=a.fy-120*k+500*k*k;if(y<LH+60){g.save();g.translate(x,y);g.rotate(a.dir*k*7);g.translate(0,TH/2);grump(g,a.col,t,0,0);g.restore()}}}}
  /* launcher */
  critter(g,L.s[0],L.s[1],this.ang,t,this.recoil,this.sq);
  /* sight line: dotted up to the first bounce */
  const aiming=!this.shot&&!this.over&&!this.winT&&!this.dead&&this.settle<=0&&this.balls>0&&this.loseT<=0;
  if(aiming){const W=world(L,this.st,clk),r=trace(L,W,this.st,this.ang),q=r.segs[0],len=Math.hypot(q[2]-q[0],q[3]-q[1]);
   const ca=Math.cos(this.ang),sa=Math.sin(this.ang),st0=34;let col='#fff';const e0=r.ev.find(e=>e.d>len-.01||e.k==='tg'||e.k==='by');
   if(e0&&e0.k==='by')col='#ff6b81';else if(e0&&e0.k==='tg')col='#ffd23f';
   const ph=(t*60)%14;g.fillStyle=col;for(let d=st0+ph;d<len-6;d+=14){const k=Math.min(1,(d-st0)/30);g.globalAlpha=.85*k;dot(g,q[0]+ca*d,q[1]+sa*d,2.6)}g.globalAlpha=1;
   if(this.drag){/* crosshair, away from the finger */const[ax,ay]=this.aimPt();g.strokeStyle='rgba(255,255,255,.55)';g.lineWidth=2;g.beginPath();g.arc(ax,ay,11,0,TAU);g.moveTo(ax-17,ay);g.lineTo(ax-6,ay);g.moveTo(ax+6,ay);g.lineTo(ax+17,ay);g.moveTo(ax,ay-17);g.lineTo(ax,ay-6);g.moveTo(ax,ay+6);g.lineTo(ax,ay+17);g.stroke();
    label(g,Math.round(((-this.ang/D2R)%360+360)%360)+'°',ax,ay-26,12,'#fff',INK,3)}
   const hx=q[2],hy=q[3];g.strokeStyle=INK;g.lineWidth=4.5;g.beginPath();g.arc(hx,hy,7.5,0,TAU);g.stroke();g.strokeStyle=col;g.lineWidth=2.5;g.beginPath();g.arc(hx,hy,7.5,0,TAU);g.stroke();}
  /* bounce marks */
  for(const q of this.spark){const u=q.t/.9;g.globalAlpha=1-u;g.fillStyle=INK;dot(g,q.x+q.nx*12,q.y+q.ny*12,8);g.fillStyle=q.n>=MAXB?'#ff8fa8':'#fff6c0';dot(g,q.x+q.nx*12,q.y+q.ny*12,6.5);label(g,String(q.n),q.x+q.nx*12,q.y+q.ny*12+.5,10,INK,'',0);g.globalAlpha=1}
  /* trail + ball */
  if(this.trail.length>1){g.save();g.globalCompositeOperation='lighter';g.lineCap='round';let prev=null;
   for(let i=0;i<this.trail.length;i++){const p=this.trail[i];if(!p){prev=null;continue}if(prev){const k=i/this.trail.length;g.strokeStyle=`rgba(255,${150+k*80|0},${90+k*60|0},${k*.75})`;g.lineWidth=2+k*7;g.beginPath();g.moveTo(prev[0],prev[1]);g.lineTo(p[0],p[1]);g.stroke()}prev=p}g.restore()}
  if(this.shot){const[x,y]=this.ballAt(Math.min(this.shot.d,this.shot.r.len));ballG(g,x,y,6.5,this.shot.d*.05)}
  if(this.drop){const q=this.drop;g.globalAlpha=clamp((1.1-q.t)*3,0,1);ballG(g,q.x,q.y,6.5,q.t*8);g.globalAlpha=1}
  for(const q of this.shards){g.save();g.translate(q.x,q.y);g.rotate(q.rot);g.globalAlpha=1-q.t/q.life;g.fillStyle='rgba(200,240,255,.9)';g.beginPath();g.moveTo(-q.r,q.r*.6);g.lineTo(q.r*.8,-q.r*.5);g.lineTo(q.r*.2,q.r);g.closePath();g.fill();g.restore()}g.globalAlpha=1;
  this.fx.draw(g);
  g.restore();
  if(this.flash>0){g.fillStyle=`rgba(255,240,200,${this.flash*.5})`;g.fillRect(0,0,LW,LH)}
  /* balls left, as little balls beside the HUD band */
  for(let i=0;i<this.balls;i++){const bx=24+i*18,by=Y1+28;ballG(g,bx,by,6,0)}
  if(this.balls===0&&!this.winT){label(g,'no balls left',60,Y1+28,13,'#fff3e0',INK,3)}
  /* tip panel under the HUD */
  if(this.tip&&!this.over&&!this.winT){const a=clamp(Math.min((t-.5)*3,this.tipHide?(1-this.tipHide):9),0,1);if(this.tipHide)this.tipHide=Math.min(1,this.tipHide+.03);
   if(a>0){const T=this.tip,h=T.length*19+14,y0=this.tipY(h);g.globalAlpha=a*(this.drag?.3:1);g.fillStyle='rgba(22,14,46,.88)';rr(g,16,y0,LW-32,h,14);g.fill();g.strokeStyle='#ffd23f';g.lineWidth=2;rr(g,16,y0,LW-32,h,14);g.stroke();T.forEach((ln,k)=>label(g,ln,LW/2,y0+16+k*19,14.5,k?'#ffe6a8':'#fff','',0));g.globalAlpha=1}}
  if(this.nudge>0&&!this.shot){g.globalAlpha=clamp(this.nudge*2,0,1);g.fillStyle='rgba(22,14,46,.88)';rr(g,60,Y1-60,LW-120,34,12);g.fill();label(g,'Hold, drag to aim, then let go',LW/2,Y1-43,14,'#fff','',0);g.globalAlpha=1}
  /* loss reason on the stage itself */
  if((this.loseT>0||this.dead)&&!this.winT){const msg=this.why==='chick'?'You hit a chick!':this.why==='dead'?'No way left to knock them all':'Out of balls!';const a=this.dead?1:clamp(this.loseT*4,0,1);
   g.globalAlpha=a;g.fillStyle='rgba(22,14,46,.9)';rr(g,24,300,LW-48,62,16);g.fill();g.strokeStyle='#ff6b81';g.lineWidth=2.5;rr(g,24,300,LW-48,62,16);g.stroke();label(g,msg,LW/2,331,20,'#fff','',0);g.globalAlpha=1}
  this.fxT.draw(g);
  if(t<1.3&&!this.over){const a=clamp((1.3-t)*2.5,0,1),s=1+Math.max(0,.25-t)*2.4;g.globalAlpha=a;g.save();g.translate(LW/2,380);g.scale(s,s);label(g,this.arc?'Bowl them over!':'Level '+this.level,0,0,this.arc?36:46,'#fff',INK,9);g.restore();g.globalAlpha=1}
  if(this.winT>0){const u=clamp(this.winT/.35,0,1),s=.5+smooth(u)*.5+Math.max(0,.2-Math.abs(this.winT-.35))*.8;g.globalAlpha=u;g.save();g.translate(LW/2,380);g.scale(s,s);label(g,'All down!',0,0,44,'#ffd23f',INK,9);g.restore();g.globalAlpha=1}
 },
 /* menu card: the launcher banks a ball off the wall and bowls over a grump behind a board */
 art(g,t){g.save();g.scale(320/400,320/400);/* 400x225 world */
  const gr=g.createLinearGradient(0,0,0,225);gr.addColorStop(0,'#2a1f55');gr.addColorStop(1,'#3d2c74');g.fillStyle=gr;g.fillRect(0,0,400,225);
  for(let x=0,i=0;x<400;x+=30,i++)if(i%2){g.fillStyle='rgba(255,255,255,.045)';g.fillRect(x,0,30,225)}
  const q=g.createRadialGradient(120,0,0,120,0,220);q.addColorStop(0,'rgba(255,226,150,.16)');q.addColorStop(1,'rgba(255,226,150,0)');g.fillStyle=q;g.fillRect(0,0,400,225);
  const fl=['#ff4757','#ffc312','#2e86ff','#2ed573','#ff6fb5','#a55eea'];g.fillStyle='#7c4429';g.fillRect(0,0,400,12);for(let x=4,i=0;x<400;x+=22,i++){g.fillStyle=fl[i%6];g.beginPath();g.moveTo(x,10);g.lineTo(x+18,10);g.lineTo(x+9,24);g.closePath();g.fill()}
  g.fillStyle='#c77a3e';g.fillRect(0,196,400,29);g.fillStyle='#e9a35c';g.fillRect(0,196,400,4);g.fillStyle=INK;g.fillRect(0,194,400,2);
  /* right wall and a cover board */
  g.fillStyle='#fff3e0';g.fillRect(384,12,16,184);g.fillStyle='#ff4f6d';for(let y=0;y<200;y+=26){g.beginPath();g.moveTo(384,y);g.lineTo(400,y-12);g.lineTo(400,y);g.lineTo(384,y+12);g.closePath();g.fill()}
  board(g,box(250,120,16,140,0));board(g,box(300,92,150,14,0));
  /* the path: launcher (70,196) -> wall (384,60) -> grump (318,196-25) */
  const T=3.4,u=(t%T)/T,pv=[70,166],wb=[377,40],tg=[322,170],l1=Math.hypot(wb[0]-pv[0],wb[1]-pv[1]),l2=Math.hypot(tg[0]-wb[0],tg[1]-wb[1]),ang=Math.atan2(wb[1]-pv[1],wb[0]-pv[0]);
  const fire=.25,sp=1/(.32),d=(u-fire)*sp*(l1+l2);
  const fallen=d>=l1+l2,ft=fallen?(u-fire-(1/sp))*T:0;
  /* grump */
  g.save();g.translate(330,196);if(fallen&&u<.95){const e=Math.min(1,ft/.4);g.translate(TW/2,0);g.rotate((Math.PI/2)*(1-Math.pow(1-e,3)));g.translate(-TW/2,0)}grump(g,'#9b6cf0',t,fallen?2:null,0);g.restore();
  g.save();g.translate(190,196);chick(g,t,0);g.restore();
  critter(g,70,196,ang,t,u>fire&&u<fire+.06?1-(u-fire)/.06:0,0);
  if(u<fire){g.fillStyle='#fff';const ca=Math.cos(ang),sa=Math.sin(ang);for(let s=34+(t*60)%14;s<l1-6;s+=14){g.globalAlpha=.8;dot(g,pv[0]+ca*s,pv[1]+sa*s,2.4)}g.globalAlpha=1;g.strokeStyle='#fff';g.lineWidth=2.5;g.beginPath();g.arc(wb[0],wb[1],7,0,TAU);g.stroke()}
  else if(d<l1+l2){const at=s=>s<l1?[pv[0]+(wb[0]-pv[0])*s/l1,pv[1]+(wb[1]-pv[1])*s/l1]:[wb[0]+(tg[0]-wb[0])*(s-l1)/l2,wb[1]+(tg[1]-wb[1])*(s-l1)/l2];
   g.save();g.globalCompositeOperation='lighter';g.lineCap='round';for(let k=1;k<10;k++){const a=at(Math.max(0,d-k*14)),b=at(Math.max(0,d-(k-1)*14));g.strokeStyle=`rgba(255,190,110,${(1-k/10)*.7})`;g.lineWidth=8-k*.7;g.beginPath();g.moveTo(a[0],a[1]);g.lineTo(b[0],b[1]);g.stroke()}g.restore();
   const[x,y]=at(d);ballG(g,x,y,6.5,d*.05)}
  if(fallen&&ft<.8){const k=ft/.8;g.globalAlpha=1-k;label(g,'Bonk!',330,130-k*20,22,'#fff',INK,5);g.fillStyle='#ffd23f';for(let i=0;i<5;i++){const a=i*1.26,r=20+k*30;starShape(g,322+Math.cos(a)*r,160+Math.sin(a)*r*.7,5,t*3)}g.globalAlpha=1}
  if(u>fire&&d>l1&&d<l1+40){const k=(d-l1)/40;g.globalAlpha=1-k;g.strokeStyle='#fff6c0';g.lineWidth=3;g.beginPath();g.arc(wb[0],wb[1],6+k*14,0,TAU);g.stroke();g.globalAlpha=1}
  g.restore()}
};
AP.register('shot',Game,{title:'Bank Shot',blurb:'A carnival gallery of cardboard grumps. Drag to aim the ball launcher, let go to fire: the ball banks off the boards, up to five bounces. Bowl over every grump with the balls you have, and never bonk a chick. Later: glass, springy pads, POP crates, moving boards and portals.'});
})();
