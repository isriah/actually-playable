'use strict';
/* Grain Drain: chunky blocks fall into a tall well and crumble into coloured sand.
   When one colour forms a connected mass from the left wall to the right wall, the whole
   mass drains away and everything above settles (and can chain). Blocks keep coming until the
   level goal is reached; lose if the sand settles above the red line. */
(()=>{
const AP=window.AP;
const{LW,LH,TAU,clamp,lerp,store,rr,dot,ell,label,sprite,blit,sfx,FX,modal,hud,setPill,dock}=AP;
const WX=30,WY=64,TICK=1/120,INK='#2b1d3a';
/* board size. Small is the original 80x144 well; Big is 120x216 grains drawn in the same 340x612 box
   (finer grains, same piece sizes in grains), so a level needs about 2-3 times the blocks. SX/SY scale layout numbers. */
let W=80,H=144,LINE=24,CS=4.25,WB=WY+H*CS,BIG=false,SX=1,SY=1;
function setSize(big){BIG=!!big;W=BIG?120:80;H=BIG?216:144;LINE=BIG?36:24;CS=340/W;WB=WY+H*CS;SX=W/80;SY=H/144}
const FL=26,SW=40,AFTER=96,CHK=6;
/* sand colours (grid colour index 1..6) and rock (15) */
const SAND=['#f0414f','#3a86ff','#ffcb2b','#2ec46b','#9d5cf6','#1fc8d8'];
const CNAME=['red','blue','yellow','green','purple','teal'];
const ROCK=15;
const mulb=a=>()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const hx=n=>{n|=0;n=Math.imul(n^n>>>16,0x45d9f3b);n=Math.imul(n^n>>>16,0x45d9f3b);return(n^n>>>16)>>>0};

/* ---- palette: one packed RGBA per cell value (colour<<4 | shade); shade 15 marks a gem grain ---- */
const rgbOf=h=>{const n=parseInt(h.slice(1),16);return[n>>16,n>>8&255,n&255]};
const pack=(r,g,b)=>((255<<24)|(clamp(b|0,0,255)<<16)|(clamp(g|0,0,255)<<8)|clamp(r|0,0,255))>>>0;
const PAL=new Uint32Array(256),PALH=new Uint32Array(256),RGB=[];
(function(){for(let v=0;v<256;v++){const c=v>>4,s=v&15;let base=c>=1&&c<=6?rgbOf(SAND[c-1]):c===ROCK?[126,104,92]:null;if(!base)continue;
 let f=.82+.026*(s%15),r=base[0]*f,g=base[1]*f,b=base[2]*f;
 if(c!==ROCK&&s%3===1){r+=10;g+=6}/* a few warm grains */
 if(c===ROCK){const k=(s*37)%15/15;r=96+k*44;g=80+k*36;b=72+k*30}
 if(s===15&&c!==ROCK){r=lerp(r,255,.62);g=lerp(g,255,.62);b=lerp(b,255,.62)}
 RGB[v]=[r,g,b];PAL[v]=pack(r,g,b);PALH[v]=c===ROCK?pack(r*1.12+8,g*1.12+8,b*1.12+8):pack(r*1.1+16,g*1.1+16,b*1.1+16)}})();

/* ---- the sand grid ---- */
const BUF={},GEN={n:0};
function bufs(n){return BUF[n]||(BUF[n]={vis:new Uint32Array(n),q:new Int32Array(n)})}
class Sim{
 constructor(w,h,seed){this.W=w;this.H=h;const n=w*h;this.g=new Uint8Array(n);this.dr=new Uint8Array(n);this.act=new Uint8Array(h);this.cnt=new Uint16Array(h);
  this.s=0;this.seed=seed|0;this.drains=[];this.did=0;this.dirty=true;this.mv=0;this.cleared=0;this.nDrain=0;this.chain=0;this.maxChain=0;this.lastEnd=-9999;this.gems=0;this.ev=[];this.chk=0;this.spill=false;this.minMass=0;this.thin=0}
 clone(){const o=new Sim(this.W,this.H,this.seed);o.g.set(this.g);o.dr.set(this.dr);o.act.set(this.act);o.cnt.set(this.cnt);
  for(const k of['s','did','dirty','mv','cleared','nDrain','chain','maxChain','lastEnd','gems','chk','spill','minMass','thin'])o[k]=this[k];
  o.drains=this.drains.map(d=>Object.assign({},d,{cells:d.cells.slice()}));return o}
 wake(){this.act.fill(2);this.dirty=true}
 top(){const c=this.cnt;for(let y=0;y<this.H;y++)if(c[y])return y;return this.H}
 busy(){if(this.drains.length||this.dirty)return true;const a=this.act;for(let y=0;y<this.H;y++)if(a[y])return true;return false}
 /* one fixed tick: every loose grain falls one cell straight down, else diagonally (seeded left/right), bottom-up, active rows only */
 step(){const W=this.W,H=this.H,g=this.g,dr=this.dr,act=this.act,cnt=this.cnt,s=this.s++,sd=(this.seed^Math.imul(s+1,0x165667b1))|0,dir=s&1;let mv=0;
  for(let y=H-2;y>=0;y--){if(act[y]===0)continue;act[y]--;const row=y*W,bl=row+W;let rm=0;
   for(let k=0;k<W;k++){const x=dir?k:W-1-k,i=row+x,v=g[i];if(v===0||v>=0xF0||dr[i]!==0)continue;
    if(g[bl+x]===0){g[bl+x]=v;g[i]=0;rm++;continue}
    let h=Math.imul(i^sd,0x27d4eb2d);h^=h>>>15;const a=(h&2)?1:-1;
    let nx=x+a;if(nx>=0&&nx<W&&g[bl+nx]===0){g[bl+nx]=v;g[i]=0;rm++;continue}
    nx=x-a;if(nx>=0&&nx<W&&g[bl+nx]===0){g[bl+nx]=v;g[i]=0;rm++}}
   if(rm){cnt[y]-=rm;cnt[y+1]+=rm;mv+=rm;act[y]=2;act[y+1]=2;if(y>0)act[y-1]=2}}
  act[H-1]=0;
  if(this.drains.length)this.tickDrains();
  this.mv=mv;if(mv)this.dirty=true;
  if(++this.chk>=CHK){this.chk=0;if(this.dirty){this.dirty=false;this.check()}}}
 /* wall-to-wall test: flood each colour from the left wall (8-connected); a mass that reaches the right wall drains
    if it holds at least minMass grains (so one block smeared thin down a slope does not count) */
 check(){if(this.quiet)return;const W=this.W,H=this.H,g=this.g,dr=this.dr,{vis,q}=bufs(W*H),gen=++GEN.n;
  for(let y=0;y<H;y++){const i0=y*W,v0=g[i0];if(v0===0||v0>=0xF0||dr[i0]!==0||vis[i0]===gen)continue;const c=v0>>4;let qh=0,qt=0;q[qt++]=i0;vis[i0]=gen;let right=false,ty=H;
   while(qh<qt){const i=q[qh++],x=i%W,yy=(i-x)/W;if(x===W-1)right=true;if(yy<ty)ty=yy;
    const y0=yy>0?yy-1:0,y1=yy<H-1?yy+1:H-1,xa=x>0?x-1:0,xb=x<W-1?x+1:W-1;
    for(let ny=y0;ny<=y1;ny++){const r=ny*W;for(let nx=xa;nx<=xb;nx++){const j=r+nx;if(vis[j]===gen)continue;const v=g[j];if(v===0||(v>>4)!==c||dr[j]!==0)continue;vis[j]=gen;q[qt++]=j}}}
   if(right){if(qt>=this.minMass)this.startDrain(q.slice(0,qt),c,'drain');
    else if(this.thin!==c*100000+qt){this.thin=c*100000+qt;this.ev.push({k:'thin',c,n:qt,need:this.minMass-qt,y:ty})}}}}
 startDrain(cells,c,kind){const W=this.W;let x0=W,x1=0,y0=this.H,y1=0;const id=(this.did%250)+1;this.did++;
  for(let k=0;k<cells.length;k++){const i=cells[k];this.dr[i]=id;const x=i%W,y=(i-x)/W;if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y}
  cells.sort((a,b)=>a%W-b%W);
  let chain=0;if(kind==='drain'){chain=(this.drains.some(d=>d.kind==='drain')||this.s-this.lastEnd<AFTER)?this.chain+1:1;this.chain=chain;if(chain>this.maxChain)this.maxChain=chain;this.nDrain++}
  const d={id,cells,n:cells.length,done:0,c,kind,t:0,fl:kind==='drain'?FL:10,sw:kind==='drain'?SW:18,x0,x1,y0,y1,lim:x0,chain};
  this.drains.push(d);this.ev.push({k:kind,c,n:cells.length,x0,x1,y0,y1,chain});return d}
 tickDrains(){const W=this.W,g=this.g,dr=this.dr,cnt=this.cnt,act=this.act;let fin=false;
  for(const d of this.drains){d.t++;if(d.t<=d.fl)continue;const p=Math.min(1,(d.t-d.fl)/d.sw);d.lim=d.x0+(d.x1-d.x0+1.01)*p;
   while(d.done<d.n){const i=d.cells[d.done],x=i%W;if(x>=d.lim)break;d.done++;const v=g[i],y=(i-x)/W;
    if((v&15)===15&&v<0xF0){this.gems--;if(this.gems%GEMN===0)this.ev.push({k:'gem',x,y,c:v>>4})}
    g[i]=0;dr[i]=0;cnt[y]--;act[y]=2;if(y>0)act[y-1]=2;this.cleared++}
   if(d.done>=d.n)fin=true}
  if(fin){this.drains=this.drains.filter(d=>d.done<d.n);this.lastEnd=this.s;this.dirty=true}}
 /* ---- pieces ---- */
 fits(P,px,py){const W=this.W,H=this.H,g=this.g;if(px<0||px+P.pw>W)return false;
  for(let cx=0;cx<P.pw;cx++){const x=px+cx,yb=py+P.bot[cx];if(yb>=H)return false;for(let y=Math.max(0,py+P.top[cx]);y<=yb;y++)if(g[y*W+x]!==0)return false}return true}
 /* lowest top row the piece can fall to from py (columns of every shape are contiguous) */
 landY(P,px,py){const W=this.W,H=this.H,g=this.g;let best=1e9;
  for(let cx=0;cx<P.pw;cx++){const x=px+cx;let y=Math.max(0,py+P.bot[cx]+1);while(y<H&&g[y*W+x]===0)y++;const v=y-1-P.bot[cx];if(v<best)best=v}
  return Math.max(py,best)}
 land(P,px,py,no){const W=this.W,H=this.H,g=this.g,U=P.U;
  if(P.kind==='sand'){for(let k=0;k<P.shape.length;k++){const ux=P.shape[k][0],uy=P.shape[k][1],c=P.cols[k];
    for(let yy=0;yy<U;yy++){const y=py+uy*U+yy;if(y>=H)continue;if(y<0){this.spill=true;continue}const r=y*W;let n=0;
     for(let xx=0;xx<U;xx++){const i=r+px+ux*U+xx;if(g[i])continue;g[i]=(c<<4)|(hx(i*31+no*977+this.seed)%15);n++}this.cnt[y]+=n;this.act[y]=2}}
   this.dirty=true;return}
  const cells=[],dr=this.dr;
  if(P.kind==='sieve'){/* drains its colour from the columns under it */
   for(let y=Math.max(0,py);y<Math.min(H,py+P.ph+SIEVE_D);y++)for(let x=px;x<px+P.pw;x++){const i=y*W+x,v=g[i];if(v&&v<0xF0&&(v>>4)===P.c&&!dr[i])cells.push(i)}
   if(cells.length)this.startDrain(Int32Array.from(cells),P.c,'sieve');else this.ev.push({k:'sieve0',x0:px,x1:px+P.pw,y0:py,y1:py+P.ph});return}
  /* centred on where the block touches down, so the whole circle bites into the pile */
  const R=P.U*(P.kind==='bomb'?BOMB_R:DYE_R),R2=R*R,cx=px+P.pw/2-.5,cy=py+P.ph-1+R*.45;
  for(let y=Math.max(0,Math.floor(cy-R));y<=Math.min(H-1,Math.ceil(cy+R));y++)for(let x=Math.max(0,Math.floor(cx-R));x<=Math.min(W-1,Math.ceil(cx+R));x++){
   const dx=x-cx,dy=y-cy;if(dx*dx+dy*dy>R2)continue;const i=y*W+x,v=g[i];if(!v||v>=0xF0||dr[i])continue;
   if(P.kind==='bomb')cells.push(i);else{g[i]=(P.c<<4)|(v&15)}}
  if(P.kind==='bomb'){if(cells.length)this.startDrain(Int32Array.from(cells),0,'bomb');this.ev.push({k:'boom',x:cx,y:cy,r:R})}
  else{this.dirty=true;this.ev.push({k:'dye',x:cx,y:cy,r:R,c:P.c})}}
}
const SIEVE_D=34,BOMB_R=1.75,DYE_R=1.9,GEMN=12;

/* ---- piece shapes (unit squares; one unit = U x U grains) ---- */
const SHP={O:[[0,0],[1,0],[0,1],[1,1]],I:[[0,0],[1,0],[2,0],[3,0]],L:[[0,0],[1,0],[2,0],[0,1]],J:[[0,0],[1,0],[2,0],[2,1]],T:[[0,0],[1,0],[2,0],[1,1]],S:[[1,0],[2,0],[0,1],[1,1]],Z:[[0,0],[1,0],[1,1],[2,1]],
 sieve:[[0,0],[1,0],[2,0]],bomb:[[0,0],[1,0],[0,1],[1,1]],dye:[[0,0],[1,0],[0,1],[1,1]]};
function prep(P){let w=0,h=0;for(const s of P.shape){w=Math.max(w,s[0]+1);h=Math.max(h,s[1]+1)}P.w=w;P.h=h;const U=P.U,pw=w*U;P.pw=pw;P.ph=h*U;P.top=new Int16Array(pw).fill(9999);P.bot=new Int16Array(pw).fill(-1);
 for(const s of P.shape)for(let xx=0;xx<U;xx++){const cx=s[0]*U+xx;P.top[cx]=Math.min(P.top[cx],s[1]*U);P.bot[cx]=Math.max(P.bot[cx],s[1]*U+U-1)}return P}
function mkPiece(kind,shape,cols,c,U,name){return prep({kind,shape:shape.map(a=>a.slice()),cols:cols.slice(),c,U,name,rot:0})}
function rotated(P){const h=P.h;const Q=mkPiece(P.kind,P.shape.map(s=>[h-1-s[1],s[0]]),P.cols,P.c,P.U,P.name);Q.rot=(P.rot+1)%4;return Q}

/* ---- levels ----
   Dials rise one at a time. TUNE holds what the bots settled offline for levels 1-30:
   [par blocks (stars and arcade score only), goal amount, layout salt, lift = extra rows of old sand, which eats headroom].
   Every level is built from its number alone, so a retry meets the same well and pieces. */
/* a wall-to-wall mass must hold this many blocks' worth of grains to drain */
const MINK=2.2;
const TUNE=[null,[5,3,0,0],[5,2,3,0],[4,1400,5,0],[4,2,4,8],[14,5,1,0],[12,4800,5,16],[14,2,1,8],[23,8,5,24],[12,1900,1,8],[31,3,2,8],[23,4,4,8],[23,3200,3,16],[10,4,3,0],[21,5,0,0],[23,3000,0,4],[14,3,4,8],[29,5,2,0],[29,3300,3,8],[7,3,0,0],[30,5,1,16],[37,3600,1,8],[22,3,3,0],[29,5,1,8],[25,3600,1,8],[10,3,1,16],[30,6,1,0],[33,3600,4,8],[8,2,4,0],[22,5,1,16],[37,6000,2,8]];
/* prefill: base rows, seam count, seam height, gaps per seam [min,max,chance of one more], gap width, debris rows on top */
const PRE=L=>({base:6,nb:L<3?2:L<8?3:L<14?4:5,bh:[7,8],gaps:L<9?[1,1,0]:L<15?[1,2,.35]:[1,2,.6],gw:L<6?[14,20]:L<12?[12,18]:[10,16],debris:L<6?0:Math.min(10,(L-5)*1.5|0)});
/* Big wells: the same recipe stretched to the taller, wider well. More seams and one more gap per seam; gap widths stay in grains. */
const PREB=L=>{const p=PRE(L);p.base=9;p.nb=Math.round(p.nb*1.5);p.debris=Math.round(p.debris*1.5);p.gw=p.gw.map(v=>Math.round(v*1.25));return p};
/* Big levels, settled from bot progress traces: [par, goal amount, lift, layout salt (null: as Small), spare gems buried beyond the goal] */
const BIGT=[null,[8,4,0],[8,4,0],[8,6000,0],[4,3,0],[29,8,0],[14,6000,8],[5,3,4],[43,14,12],[32,13000,4],[24,5,4],
 [43,12,4],[45,20000,8],[18,5,0],[47,7,0],[45,10000,2],[45,4,0,null,1],[46,5,0],[36,5000,4],[25,3,0,2,1],[60,12,8],
 [67,23000,4],[48,4,0],[52,6,4],[26,4000,4],[18,3,0,2,1],[31,6,0,3],[47,7500,4],[75,3,0],[33,6,8,3],[41,7000,4]];
const GOALK=L=>L<=2?'drain':L===3?'sand':L===4?'gem':['drain','sand','gem'][(L-5)%3];
function levelDef(L,arc,ov){
 const base=L>30?21+((L-21)%10):L,T=TUNE[base];
 const D={L,base,arc:!!arc,
  nc:base<9?3:base<13?4:5,
  U:(BIG&&!arc?[12,11,10]:[10,9,8])[base<3?0:base<10?1:2],
  shapes:base===1?'OI':base===2?'OILJ':base<5?'OILJT':'OILJTSZ',
  goal:GOALK(base),need:T[1],par:T[0],salt:T[2],lift:T[3]||0,
  pre:base===1?'tut':(BIG&&!arc?PREB:PRE)(base),
  rocks:base<5?0:base<10?1:base<15?2:3,
  two:base<11?0:Math.min(.45,.22+(base-11)*.025),
  specials:(base>=8?['sieve']:[]).concat(base>=12?['bomb']:[]).concat(base>=14?['dye']:[]),
  speed:9+Math.min(base,24)*.85};
 if(arc){/* arcade rounds: shorter goals, no saved progress */
  const A=ARC[Math.min(arc.round,ARC.length-1)]||ARC[ARC.length-1];D.par=A[1];D.need=A[2];D.salt=A[3];D.lift=A[4]||0;if(A[5])D.goal=A[5]}
 if(BIG&&!arc){D.big=true;const b=BIGT[base];D.par=b[0];D.need=b[1];D.lift=b[2];if(b[3]!=null)D.salt=b[3];D.spare=b[4]||0;D.speed*=SY}
 if(ov){if(ov.spare!=null)D.spare=ov.spare;if(ov.salt!=null)D.salt=ov.salt;if(ov.need!=null)D.need=ov.need;if(ov.lift!=null)D.lift=ov.lift}
 D.seed=hx(L*7919+13+D.salt*104729+(arc?555:0)+(D.big?271:0));
 return D}
/* arcade round -> [level look, par, goal amount, salt, lift, goal kind override]; lift keeps rounds short; round 1 is short and can be lost */
const ARC=[null,[3,3,1400,1,24],[4,5,1800,0,16,'sand'],[5,4,1,2,24],[6,4,2400,3,40],[7,5,1,4,24,'drain'],[8,10,2,5,32],[9,11,2000,2,32],[10,8,1,5,32,'drain'],[11,15,2,5,32],[12,5,3200,2,40],[13,9,1,3,16,'drain'],[14,12,1,0,24]];
function arcLevel(round){return ARC[Math.min(round,ARC.length-1)][0]}

/* build the well and the fixed piece sequence for a level */
function buildLevel(D,extra){const R=mulb(D.seed),ri=(a,b)=>a+Math.floor(R()*(b-a+1));
 const S=new Sim(W,H,D.seed),g=S.g;let gemsTotal=0,rocks=[];
 const put=(x,y,c,s)=>{const i=y*W+x;g[i]=(c<<4)|(s==null?ri(0,14):s)};
 /* build, let the old sand settle without draining, and rebuild until no colour already spans the well */
 for(let tries=0;tries<80;tries++){g.fill(0);S.dr.fill(0);S.drains.length=0;gemsTotal=0;rocks=[];
 if(D.pre==='tut'){/* teaching well: an open blue seam; under it a red seam plugged with blue; under that a yellow seam plugged with red */
  for(let y=H-8;y<H;y++)for(let x=0;x<W;x++){const c=x<22*SX?3:x<44*SX?1:x<60*SX?3:1;put(x,y,c)}
  const band=(y0,c,a,b,plug)=>{a=Math.round(a*SX);b=Math.round(b*SX);for(let y=y0;y<y0+8;y++)for(let x=0;x<W;x++){if(x<a||x>b)put(x,y,c);else if(plug)put(x,y,plug)}};
  band(H-16,3,52,61,1);band(H-24,1,10,31,2);band(H-32,2,47,66,0)}
 else{
  /* old sand: a mixed base, then seams (one colour wall to wall except for gaps; buried gaps are plugged
     with the colour of the seam above, so draining one seam opens the next), then mixed debris on top.
     Regenerate until no colour already spans the well. */
  const pr=D.pre;
  {let y=H;const seams=[],mixed=[];
   const mix=(y0,y1,top)=>{let x=0,prev=-1;while(x<W){let sw=ri(13,28);if(W-x<18)sw=W-x;let c;do c=ri(1,D.nc);while(c===prev&&D.nc>1);prev=c;
     for(let xx=x;xx<Math.min(W,x+sw);xx++)for(let yy=y0;yy<y1;yy++)put(xx,yy,c);mixed.push({x0:x,x1:Math.min(W,x+sw),y0,y1,c});x+=sw}
    if(top){const ph=R()*6;for(let x=0;x<W;x++){const cut=Math.round(2+2*Math.sin(x*.11+ph)+Math.sin(x*.23+ph*2));for(let yy=y0;yy<y0+cut&&yy<y1;yy++){const i=yy*W+x;if(g[i]){g[i]=0;S.cnt[yy]--}}}}};
   mix(y-pr.base,y,false);y-=pr.base;
   const cs=[];for(let i=0;i<pr.nb;i++){let c;do c=ri(1,D.nc);while(cs.includes(c)&&cs.indexOf(c)>=i-2&&D.nc>2||c===cs[i-1]);cs.push(c)}
   for(let i=0;i<pr.nb;i++){const bh=ri(pr.bh[0],pr.bh[1]),c=cs[i],gaps=[];const ng=pr.gaps[0]+(R()<pr.gaps[2]?1:0)+(pr.gaps[1]-pr.gaps[0]>1&&R()<.5?1:0);
    for(let k=0;k<Math.min(ng,pr.gaps[1]);k++){for(let t=0;t<20;t++){const gw=ri(pr.gw[0],pr.gw[1]),gx=ri(4,W-4-gw);if(gaps.every(a=>gx>a[1]+8||gx+gw<a[0]-8)){gaps.push([gx,gx+gw]);break}}}
    const open=i===pr.nb-1&&!pr.debris&&!D.lift,plug=i<pr.nb-1?cs[i+1]:(()=>{let p;do p=ri(1,D.nc);while(p===c);return p})();
    for(let yy=y-bh;yy<y;yy++)for(let x=0;x<W;x++){const inGap=gaps.some(a=>x>=a[0]&&x<a[1]);if(!inGap)put(x,yy,c);else if(!open)put(x,yy,plug)}
    seams.push({y0:y-bh,y1:y,c,gaps});y-=bh}
   /* lift: extra layers of mixed old sand, 6-9 rows each, so the well starts closer to the line */
   let lf=D.lift||0;while(lf>0){const h=Math.min(lf,ri(6,9));mix(y-h,y,lf-h<=0&&!pr.debris);y-=h;lf-=h}
   if(pr.debris)mix(y-pr.debris,y,true);
   if(D.goal==='gem'){const n=D.need+(D.spare||0),spots=[];for(const s of seams.slice(Math.max(0,seams.length-Math.max(2,n-1)))){let k=0;for(let t=0;t<20&&k<2;t++){const gx=ri(3,W-7);if(s.gaps.every(a=>gx+5<a[0]||gx>a[1]+1)){spots.push({x:gx,y:ri(s.y0,Math.max(s.y0,s.y1-3)),c:s.c,tier:0});k++}}}
    for(const m of mixed)if(m.x1-m.x0>=8)spots.push({x:ri(m.x0+1,m.x1-5),y:ri(m.y0+1,Math.max(m.y0+1,m.y1-4)),c:m.c,tier:1});
    const pick=[];const bySeam=spots.filter(s=>!s.tier);while(pick.length<n&&bySeam.length)pick.push(bySeam.splice(ri(0,bySeam.length-1),1)[0]);const rest=spots.filter(s=>s.tier);while(pick.length<n&&rest.length)pick.push(rest.splice(ri(0,rest.length-1),1)[0]);
    for(const p of pick){for(let yy=p.y;yy<p.y+3;yy++)for(let xx=p.x;xx<p.x+4;xx++){const i=yy*W+xx;if(g[i]&&g[i]<0xF0)g[i]=(g[i]&0xF0)|15}gemsTotal++}}
   }}
 /* rock outcrops: wall ledges and a floating rock; sand piles on them and seams must pass them */
 for(let k=0;k<D.rocks;k++){const kind=k%3;let x0,w,h=ri(5,7),y0;
  if(kind<2){w=ri(10,17);x0=(k+(D.seed&1))%2?0:W-w;y0=ri(LINE+Math.round(44*SY),H-Math.round(24*SY))}else{w=ri(9,14);x0=ri(22,W-22-w);y0=ri(LINE+Math.round(36*SY),H-Math.round(40*SY))}
  rocks.push({x0,y0,w,h});
  for(let y=y0;y<y0+h;y++)for(let x=x0;x<x0+w;x++){const cx=(x-x0+.5)/w-.5,cy=(y-y0+.5)/h-.5;if(Math.abs(cx)>.42&&Math.abs(cy)>.3&&!(kind<2&&(x===0||x===W-1)))continue;put(x,y,ROCK,ri(0,14))}}
 S.gems=gemsTotal*GEMN;S.minMass=Math.round(Math.min(D.U,BIG?11:9)**2*4*MINK);
 for(let y=0;y<H;y++){let n=0;for(let x=0;x<W;x++){const v=g[y*W+x];if(v&&v<0xF0)n++}S.cnt[y]=n}
 S.quiet=true;S.wake();for(let i=0;i<600&&S.busy();i++)S.step();S.quiet=false;
 if(!spans(S))break}
 S.ev.length=0;S.s=0;S.nDrain=0;S.cleared=0;S.chain=0;S.maxChain=0;S.dirty=true;S.act.fill(0);
 /* pieces: colours from a shuffled bag so no colour starves; two-colour and special pieces arrive on a fixed beat */
 const pieces=[],sh=D.shapes;let bag=[],k=0;
 const col=()=>{if(!bag.length){bag=[];for(let c=1;c<=D.nc;c++)bag.push(c);for(let i=bag.length-1;i>0;i--){const j=ri(0,i);[bag[i],bag[j]]=[bag[j],bag[i]]}}return bag.pop()};
 /* the stream never runs out: more() appends the next block of the same seeded sequence */
 const more=()=>{const kk=k++;
  if(D.pre==='tut'&&kk<2){const c=[2,1][kk];pieces.push(mkPiece('sand',SHP.O,[c,c,c,c],c,D.U,'O'));return}
  const sp=D.specials;if(sp.length&&kk>=4&&(kk-4)%7===0){const kind=sp[((kk-4)/7|0)%sp.length];pieces.push(mkPiece(kind,SHP[kind],[0,0,0,0],ri(1,D.nc),D.U,kind));return}
  const nm=sh[ri(0,sh.length-1)],shape=SHP[nm],c=col();let cols=shape.map(()=>c);
  if(D.two&&R()<D.two){let c2;do c2=ri(1,D.nc);while(c2===c);const ord=shape.map((s,i)=>i).sort((a,b)=>shape[a][0]-shape[b][0]||shape[a][1]-shape[b][1]);ord.forEach((ix,j)=>{if(j>=shape.length/2)cols[ix]=c2})}
  pieces.push(mkPiece('sand',shape,cols,c,D.U,nm))};
 for(let i=0;i<(extra||4);i++)more();
 return{sim:S,pieces,more,gemsTotal,rocks}}
function spans(S){const T=S.clone();T.check();return T.drains.length>0}

/* ---- sound: soft sand hiss and drain whoosh from filtered noise; respects the shared mute ---- */
let AX=null,NB=null,muteT=0,muteV=false;
function muted(){const t=Date.now();if(t-muteT>400){muteT=t;muteV=store.get('mute',false)}return muteV}
function audioOn(){if(AX||typeof window==='undefined')return;try{AX=new(window.AudioContext||window.webkitAudioContext)();const n=AX.sampleRate,b=AX.createBuffer(1,n,n),d=b.getChannelData(0);for(let i=0;i<n;i++)d[i]=Math.random()*2-1;NB=b}catch(e){AX=null}}
function noise(dur,f0,f1,vol,q=1.2,delay=0){if(!AX||muted())return;try{if(AX.state==='suspended')AX.resume();const t=AX.currentTime+delay,s=AX.createBufferSource();s.buffer=NB;s.loop=true;const f=AX.createBiquadFilter();f.type='bandpass';f.Q.value=q;f.frequency.setValueAtTime(f0,t);f.frequency.exponentialRampToValueAtTime(f1,t+dur);
 const gn=AX.createGain();gn.gain.setValueAtTime(.0001,t);gn.gain.exponentialRampToValueAtTime(vol,t+Math.min(.06,dur*.3));gn.gain.exponentialRampToValueAtTime(.0001,t+dur);s.connect(f).connect(gn).connect(AX.destination);s.start(t,Math.random()*.5);s.stop(t+dur+.05)}catch(e){}}

/* ---- art ---- */
let OFF=null,OCT=null,IMG=null,PX=null,BG=null,TEX=null,AOFF=null,AIMG=null,APX=null;
function ensureArt(){if(OFF&&OFF.width!==W)OFF=null;if(!OFF){OFF=document.createElement('canvas');OFF.width=W;OFF.height=H;OCT=OFF.getContext('2d');IMG=OCT.createImageData(W,H);PX=new Uint32Array(IMG.data.buffer)}
 if(BG)return;
 const tc=document.createElement('canvas');tc.width=tc.height=24;const tg=tc.getContext('2d'),R=mulb(9);for(let i=0;i<150;i++){tg.fillStyle=R()<.5?'rgba(255,255,255,.22)':'rgba(40,20,50,.2)';tg.fillRect(Math.floor(R()*24),Math.floor(R()*24),1+(R()<.3?1:0),1)}TEX=tc;
 BG=sprite(LW,LH,0,0,g=>{
  const sk=g.createLinearGradient(0,0,0,LH);sk.addColorStop(0,'#ffd39a');sk.addColorStop(.3,'#ffa07e');sk.addColorStop(.75,'#d86f8f');sk.addColorStop(1,'#7a4a86');g.fillStyle=sk;g.fillRect(0,0,LW,LH);
  /* well interior */
  const wi=g.createLinearGradient(0,WY,0,WB);wi.addColorStop(0,'#3d2c5c');wi.addColorStop(1,'#1d1630');g.fillStyle=wi;g.fillRect(WX,WY,W*CS,H*CS);
  g.fillStyle='rgba(255,255,255,.035)';for(let x=WX+CS*8;x<WX+W*CS;x+=CS*16)g.fillRect(x,WY,CS*8,H*CS);
  g.fillStyle='rgba(255,220,180,.06)';g.fillRect(WX,WY,W*CS,LINE*CS);
  const vg=g.createLinearGradient(WX,0,WX+W*CS,0);vg.addColorStop(0,'rgba(0,0,0,.28)');vg.addColorStop(.12,'rgba(0,0,0,0)');vg.addColorStop(.88,'rgba(0,0,0,0)');vg.addColorStop(1,'rgba(0,0,0,.28)');g.fillStyle=vg;g.fillRect(WX,WY,W*CS,H*CS);
  /* sandstone pillars */
  const R2=mulb(4);
  for(const side of[0,1]){const x0=side?WX+W*CS:0,w=side?LW-x0:WX;g.fillStyle='#d99a5e';g.fillRect(x0,40,w,LH);
   for(let y=40,r=0;y<WB+20;y+=34,r++){g.fillStyle=r%2?'#e3a86c':'#dca064';g.fillRect(x0,y,w,32);g.fillStyle='rgba(255,240,210,.45)';g.fillRect(x0,y,w,3);g.fillStyle='rgba(90,40,30,.28)';g.fillRect(x0,y+31,w,3);
    g.fillStyle='rgba(120,60,30,.18)';for(let k=0;k<4;k++)ell(g,x0+4+R2()*(w-8),y+8+R2()*18,1+R2()*2,1+R2())}
   const ig=g.createLinearGradient(side?x0:x0+w-10,0,side?x0+10:x0+w,0);ig.addColorStop(side?0:1,'rgba(60,20,30,.45)');ig.addColorStop(side?1:0,'rgba(60,20,30,0)');g.fillStyle=ig;g.fillRect(side?x0:x0+w-10,40,10,WB-40)}
  /* floor and the panel bay below the well */
  g.fillStyle='#b97845';g.fillRect(0,WB,LW,LH-WB);g.fillStyle='#e3a86c';g.fillRect(0,WB,LW,8);g.fillStyle='rgba(255,240,210,.5)';g.fillRect(0,WB,LW,2);g.fillStyle='rgba(80,30,20,.3)';g.fillRect(0,WB+8,LW,4);
  g.fillStyle='rgba(90,40,30,.16)';for(let i=0;i<40;i++)ell(g,R2()*LW,WB+16+R2()*(LH-WB-16),2+R2()*5,1+R2()*2);
  g.strokeStyle=INK;g.lineWidth=3;g.strokeRect(WX-1.5,WY-1.5,W*CS+3,H*CS+3)});
 AOFF=document.createElement('canvas');AOFF.width=ART_W;AOFF.height=ART_H;AIMG=AOFF.getContext('2d').createImageData(ART_W,ART_H);APX=new Uint32Array(AIMG.data.buffer)}

/* write a sim into packed pixels: surface grains catch the light, draining grains flash white ahead of the sweep */
function paint(S,px,T){const g=S.g,dr=S.dr,W=S.W,n=g.length,DT={};
 for(const d of S.drains){let b;if(d.t<=d.fl)b=.25+.3*(.5+.5*Math.sin(d.t*.55));else b=.35;DT[d.id]=[b,d.t>d.fl?d.lim:-99,d.kind]}
 const tw=(T*9)|0;
 for(let i=0;i<n;i++){const v=g[i];if(v===0){px[i]=0;continue}
  const id=dr[i];
  if(id){const D=DT[id]||[.4,-99];const x=i%W;let b=D[0];if(D[1]>-99){const e=x-D[1];b=e<3?1:e<10?.95-(e-3)*.08:b}const c=RGB[v]||[255,255,255];
   const wr=D[2]==='bomb'?[255,200,120]:[255,255,255];px[i]=pack(lerp(c[0],wr[0],b),lerp(c[1],wr[1],b),lerp(c[2],wr[2],b));continue}
  if((v&15)===15&&v<0xF0){px[i]=((i*7+tw)%11===0)?0xffffffff:PALH[v];continue}
  px[i]=(i<W||g[i-W]===0)?PALH[v]:PAL[v]}}

/* a chunky block piece: units filled edge to edge, light top edges, dark bottom edges, ink outline */
function drawPiece(g,P,x,y,cs,T,alpha){const U=P.U,u=U*cs;g.save();g.globalAlpha=alpha==null?1:alpha;
 if(P.kind==='sand'){
  const has=(ux,uy,c)=>P.shape.some((s,k)=>s[0]===ux&&s[1]===uy&&P.cols[k]===c);
  P.shape.forEach((s,k)=>{const c=P.cols[k];g.fillStyle=SAND[c-1];g.fillRect(x+s[0]*u,y+s[1]*u,u+.4,u+.4)});
  if(TEX&&cs>2){g.save();g.beginPath();P.shape.forEach(s=>g.rect(x+s[0]*u,y+s[1]*u,u,u));g.clip();g.fillStyle=g.createPattern(TEX,'repeat');g.translate(x,y);g.fillRect(0,0,P.w*u,P.h*u);g.restore()}
  const lw=Math.max(1.4,cs*.7);
  P.shape.forEach((s,k)=>{const c=P.cols[k],X=x+s[0]*u,Y=y+s[1]*u;
   if(!has(s[0],s[1]-1,c)){g.fillStyle='rgba(255,255,255,.42)';g.fillRect(X,Y,u,lw)}
   if(!has(s[0]-1,s[1],c)){g.fillStyle='rgba(255,255,255,.2)';g.fillRect(X,Y,lw,u)}
   if(!has(s[0],s[1]+1,c)){g.fillStyle='rgba(40,10,40,.3)';g.fillRect(X,Y+u-lw,u,lw)}
   if(!has(s[0]+1,s[1],c)){g.fillStyle='rgba(40,10,40,.18)';g.fillRect(X+u-lw,Y,lw,u)}});
  g.strokeStyle=INK;g.lineWidth=Math.max(1.5,cs*.6);g.lineCap='square';g.beginPath();
  const occ=(ux,uy)=>P.shape.some(s=>s[0]===ux&&s[1]===uy);
  P.shape.forEach((s,k)=>{const X=x+s[0]*u,Y=y+s[1]*u,c=P.cols[k];
   if(!occ(s[0],s[1]-1)){g.moveTo(X,Y);g.lineTo(X+u,Y)}if(!occ(s[0],s[1]+1)){g.moveTo(X,Y+u);g.lineTo(X+u,Y+u)}
   if(!occ(s[0]-1,s[1])){g.moveTo(X,Y);g.lineTo(X,Y+u)}if(!occ(s[0]+1,s[1])){g.moveTo(X+u,Y);g.lineTo(X+u,Y+u)}
   if(occ(s[0]+1,s[1])&&!has(s[0]+1,s[1],c)){g.moveTo(X+u,Y);g.lineTo(X+u,Y+u)}
   if(occ(s[0],s[1]+1)&&!has(s[0],s[1]+1,c)){g.moveTo(X,Y+u);g.lineTo(X+u,Y+u)}});
  g.stroke()}
 else if(P.kind==='sieve'){const w=P.w*u,h=P.h*u,cx=x+w/2,cy=y+h/2,hor=P.w>=P.h;
  rr(g,x,y,w,h,Math.min(w,h)*.3);g.fillStyle=SAND[P.c-1];g.fill();g.lineWidth=Math.max(1.5,cs*.6);g.strokeStyle=INK;g.stroke();
  const m=Math.max(3,cs*2.2);rr(g,x+m,y+m,w-2*m,h-2*m,Math.min(w,h)*.18);g.fillStyle='#2c2440';g.fill();
  g.save();g.clip();g.strokeStyle='rgba(220,230,255,.7)';g.lineWidth=Math.max(.8,cs*.3);const st=Math.max(3,cs*2.4);g.beginPath();for(let k=-h;k<w+h;k+=st){g.moveTo(x+k,y);g.lineTo(x+k+h,y+h);g.moveTo(x+k+h,y);g.lineTo(x+k,y+h)}g.stroke();g.restore();
  if(cs>2){const ar=hor?h*.22:w*.22;for(const o of hor?[-1,0,1]:[0]){const ax=cx+o*w*.3,ay=cy+(hor?0:-h*.25);g.fillStyle='#fff';g.beginPath();g.moveTo(ax-ar*.8,ay-ar*.4);g.lineTo(ax+ar*.8,ay-ar*.4);g.lineTo(ax,ay+ar*.7);g.closePath();g.fill()}}}
 else if(P.kind==='bomb'){const w=P.w*u,r=w*.42,cx=x+w/2,cy=y+w/2+w*.04;
  g.fillStyle='#2a2438';g.strokeStyle=INK;g.lineWidth=Math.max(1.5,cs*.6);dot(g,cx,cy,r);g.stroke();g.fillStyle='rgba(255,255,255,.28)';ell(g,cx-r*.38,cy-r*.4,r*.32,r*.2);
  g.fillStyle='#5b5470';rr(g,cx-r*.3,cy-r*1.12,r*.6,r*.32,2);g.fill();g.stroke();
  g.strokeStyle='#c9a46a';g.lineWidth=Math.max(1.2,cs*.45);g.beginPath();g.moveTo(cx,cy-r*1.12);g.quadraticCurveTo(cx+r*.4,cy-r*1.5,cx+r*.55,cy-r*1.3);g.stroke();
  const sp=.6+.4*Math.sin(T*30);g.fillStyle='#ffe27a';dot(g,cx+r*.55,cy-r*1.3,r*.16*sp+1);g.fillStyle='#fff';dot(g,cx+r*.55,cy-r*1.3,r*.07*sp+.5);
  if(cs>2){g.strokeStyle='#ff5a4f';g.lineWidth=cs*.7;g.beginPath();g.arc(cx,cy,r*.55,0,TAU);g.stroke()}}
 else if(P.kind==='dye'){const w=P.w*u,cx=x+w/2,cy=y+w*.56,r=w*.36;
  g.fillStyle=SAND[P.c-1];g.strokeStyle=INK;g.lineWidth=Math.max(1.5,cs*.6);g.beginPath();g.moveTo(cx,cy-r*1.55);g.bezierCurveTo(cx+r*.4,cy-r*.9,cx+r,cy-r*.4,cx+r,cy+r*.1);g.arc(cx,cy+r*.1,r,0,Math.PI);g.bezierCurveTo(cx-r,cy-r*.4,cx-r*.4,cy-r*.9,cx,cy-r*1.55);g.closePath();g.fill();g.stroke();
  g.fillStyle='rgba(255,255,255,.55)';ell(g,cx-r*.42,cy-r*.05,r*.18,r*.32)}
 g.restore()}

function drawGem(g,x,y,s,T,col){g.save();g.translate(x,y);g.scale(s,s);g.fillStyle='rgba(255,255,255,.25)';dot(g,0,0,11);
 g.beginPath();g.moveTo(0,-8);g.lineTo(7,-2);g.lineTo(0,9);g.lineTo(-7,-2);g.closePath();g.fillStyle='#8ff3ff';g.fill();g.strokeStyle=INK;g.lineWidth=2;g.stroke();
 g.fillStyle='#fff';g.beginPath();g.moveTo(-4,-2);g.lineTo(0,-6);g.lineTo(1,-2);g.closePath();g.fill();g.strokeStyle=col;g.lineWidth=1.5;g.beginPath();g.moveTo(-7,-2);g.lineTo(7,-2);g.stroke();
 const tw=Math.max(0,Math.sin(T*3+x*.1));if(tw>.7){g.fillStyle='#fff';const r=(tw-.7)*14;g.fillRect(6-r/2,-8,r,1.6);g.fillRect(6-.8,-8-r/2+.8,1.6,r)}g.restore()}
/* ---- the menu card: a real little well that drains on a loop ---- */
const ART_W=56,ART_H=30,ART_CS=5,ART_X=20,ART_Y=28;
let ART=null;
function artReset(){const S=new Sim(ART_W,ART_H,77),R=mulb(3);const put=(x,y,c)=>{S.g[y*ART_W+x]=(c<<4)|Math.floor(R()*15);S.cnt[y]++};
 for(let y=24;y<30;y++)for(let x=0;x<ART_W;x++)put(x,y,x<14?3:x<30?4:x<44?1:3);
 for(let y=18;y<24;y++)for(let x=0;x<ART_W;x++)if(x<24||x>33)put(x,y,2);
 for(let y=13;y<18;y++)for(let x=0;x<ART_W;x++){if(x<20)put(x,y,3);else if(x>37)put(x,y,1)}
 for(let y=10;y<13;y++)for(let x=0;x<ART_W;x++){const e=Math.abs(x-7);if(x<14&&y>=10+Math.floor(e/2))put(x,y,4)}
 ART={S,steps:0,landed:false,P:mkPiece('sand',SHP.O,[2,2,2,2],2,5,'O')}}
function drawArt(g,t){ensureArt();const cyc=5.6,k=Math.floor(t/cyc),u=t-k*cyc;if(!ART||ART.k!==k||u<ART.u){artReset();ART.k=k}ART.u=u;
 const S=ART.S,tl=1.3;
 if(u>=tl&&!ART.landed){ART.landed=true;S.land(ART.P,24,8,1);S.wake()}
 if(ART.landed){const want=Math.min(900,Math.floor((u-tl)*110));let n=0;while(ART.steps<want&&n<80){S.step();ART.steps++;n++}S.ev.length=0}
 const sk=g.createLinearGradient(0,0,0,180);sk.addColorStop(0,'#ffd39a');sk.addColorStop(1,'#d86f8f');g.fillStyle=sk;g.fillRect(0,0,320,180);
 g.fillStyle='#d99a5e';g.fillRect(0,0,ART_X,180);g.fillRect(ART_X+ART_W*ART_CS,0,320,180);
 g.fillStyle='rgba(255,240,210,.4)';for(let y=10;y<180;y+=30){g.fillRect(0,y,ART_X,2);g.fillRect(ART_X+ART_W*ART_CS,y+12,40,2)}
 const wi=g.createLinearGradient(0,ART_Y,0,180);wi.addColorStop(0,'#3d2c5c');wi.addColorStop(1,'#1d1630');g.fillStyle=wi;g.fillRect(ART_X,ART_Y-28,ART_W*ART_CS,180);
 g.strokeStyle='rgba(255,77,94,.75)';g.lineWidth=2;g.setLineDash([7,6]);g.beginPath();g.moveTo(ART_X,ART_Y+4*ART_CS);g.lineTo(ART_X+ART_W*ART_CS,ART_Y+4*ART_CS);g.stroke();g.setLineDash([]);
 paint(S,APX,t);AOFF.getContext('2d').putImageData(AIMG,0,0);g.imageSmoothingEnabled=false;g.drawImage(AOFF,ART_X,ART_Y,ART_W*ART_CS,ART_H*ART_CS);g.imageSmoothingEnabled=true;
 for(const d of S.drains)if(d.t>d.fl){const x=ART_X+d.lim*ART_CS,y0=ART_Y+d.y0*ART_CS-6,y1=ART_Y+(d.y1+1)*ART_CS+6;const lg=g.createLinearGradient(x-26,0,x+8,0);lg.addColorStop(0,'rgba(255,255,255,0)');lg.addColorStop(.8,'rgba(255,255,255,.75)');lg.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=lg;g.fillRect(x-26,y0,34,y1-y0)}
 if(!ART.landed){const e=u/tl,py=lerp(-14,8,e*e);drawPiece(g,ART.P,ART_X+24*ART_CS,ART_Y+py*ART_CS,ART_CS,t)}
 if(S.nDrain&&ART.steps<170){const a=Math.min(1,ART.steps/12)*Math.min(1,(170-ART.steps)/30);g.globalAlpha=a;label(g,'DRAIN!',160,62-ART.steps*.08,30,'#fff',INK,6);g.globalAlpha=1}}

/* ---- tips (one new element per level) ---- */
const TIPS={1:['Drag to steer · tap to turn · swipe down to drop','Fill each gap with its own colour'],
 2:['Join one colour from wall to wall and it drains','It takes a few blocks: a thin smear won\'t drain'],
 3:['Big masses clear the most sand','Drains drop everything above them'],
 4:['Gems are buried in the old sand','Drain their colour wall to wall to free them'],
 5:['Rock never moves: sand piles around it','A seam must reach the wall past the rock'],
 8:['SIEVE: drains its colour from the sand below it'],
 9:['A fourth colour joins the mix'],
 10:['Smaller blocks: every seam takes more of them'],
 11:['Two-colour blocks: each half crumbles on its own'],
 12:['BOMB: blasts a round hole in the pile'],
 13:['Five colours now: plan two seams at once'],
 14:['DYE: turns the sand around it into its colour']};
const GOALTXT=(D)=>D.goal==='drain'?`Drain ${D.need} time${D.need>1?'s':''}`:D.goal==='sand'?`Clear ${D.need} grains`:`Free ${D.need} gem${D.need>1?'s':''}`;

const Game={
 fx:new FX(),T:0,phase:'play',sim:null,pieces:[],cur:null,
 bestLine(){const b=store.get('sandChain',0);return b>1?'Best chain x'+b:''},
 /* Big boards keep their own progress under AP.lvKey; arcade is always Small */
 lvKey(){return AP.lvKey?AP.lvKey('sand'):'sandLevel'},
 begin(arc){this.arc=arc||null;setSize(!arc&&!!(AP.big&&AP.big()));this.level=arc?arcLevel(arc.round):Math.max(1,store.get(this.lvKey(),1));this.setup()},
 setup(){const t0=(typeof performance!=='undefined'?performance:Date).now();
  if(this.arc)setSize(false);const D=this.def=levelDef(this.level,this.arc);const B=buildLevel(D);
  Object.assign(this,{sim:B.sim,pieces:B.pieces,more:B.more,gemsTotal:B.gemsTotal,rocks:B.rocks,idx:0,cur:null,acc:0,T:0,phase:'play',endT:0,fx:new FX(),drag:null,spawnT:.45,lock:0,hard:false,kl:0,kr:0,kt:0,soft:false,shake:0,
   landed:0,undo:this.arc?0:1,snap:null,why:'',lostAt:null,danger:0,hissT:0,goalBump:0,calls:[],lightT:0,px:0,py:0,pyF:0,tx:0,trail:0,lastMv:0,flowT:0});
  this.tip=this.arc?(this.arc.round===1?['Drag to steer · tap to turn','Join a colour wall to wall to drain it']:null):TIPS[D.base]||null;
  hud('Grain Drain',this.arc?GOALTXT(D):(BIG?'Big · ':'')+'Level '+this.level,this.pillTxt());this.pillK='';
  dock([{id:'drop',icon:'<path d="M12 3v13M6 11l6 7 6-7" fill="none" stroke="#2b1d3a" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><path d="M5 21h14" stroke="#2b1d3a" stroke-width="3" stroke-linecap="round"/>',label:'Drop',n:'',aria:'Drop the block',fn:()=>this.hardDrop()}]);
  try{const b=document.querySelector('#dk_drop b');if(b)b.style.display='none'}catch(e){}
  this.beginMs=(typeof performance!=='undefined'?performance:Date).now()-t0},
 pillTxt(){const n=this.idx;return 'Block '+Math.max(1,n)},
 progress(){const S=this.sim,D=this.def;if(D.goal==='drain')return S.nDrain;if(D.goal==='sand')return S.cleared;return this.gemsTotal-Math.ceil(Math.max(0,S.gems)/GEMN)},
 goalMet(){return this.progress()>=this.def.need},
 spawn(){const S=this.sim;this.snap={sim:S.clone(),idx:this.idx,landed:this.landed};while(this.pieces.length<this.idx+2)this.more();
  const P=this.pieces[this.idx++];this.cur=P;this.px=Math.round((W-P.pw)/2);this.py=LINE-2-P.ph;this.pyF=this.py;this.tx=this.px;this.lock=0;this.hard=false;this.trail=0;
  if(this.drag){this.drag.px0=this.px;this.drag.x0=this.ptr?this.ptr.x:this.drag.x0}
  if(!S.fits(P,this.px,this.py))this.landNow()},
 landNow(){const S=this.sim,P=this.cur;if(!P)return;S.land(P,this.px,this.py,this.idx);this.cur=null;this.spawnT=.3;this.landed++;this.hard=false;
  const x0=WX+this.px*CS,x1=x0+P.pw*CS,yb=WY+(this.py+P.ph)*CS;
  if(P.kind==='sand'){for(let i=0;i<7;i++)this.fx.puff(lerp(x0,x1,i/6),yb-4,'rgba(255,235,200,.55)',1,26,4);noise(.35,1800,4200,.05,.9);sfx.pop(-6)}
  else if(P.kind==='sieve'){noise(.5,900,2600,.06,2);sfx.gulp(4)}
  else if(P.kind==='bomb'){noise(.45,600,140,.16,.7);sfx.vroom();this.shake=.35}
  else{noise(.3,2200,900,.05,2);sfx.size()}},
 hardDrop(){if(this.phase!=='play'||!this.cur||this.hard)return;this.hard=true;sfx.whoosh()},
 rotate(){const P=this.cur;if(!P||this.phase!=='play'||P.kind==='bomb'||P.kind==='dye')return;const Q=rotated(P),S=this.sim;
  const bx=this.px+Math.round((P.pw-Q.pw)/2),by=this.py+(P.ph-Q.ph),U=P.U;
  for(const [dx,dy] of[[0,0],[-(U>>1),0],[U>>1,0],[-U,0],[U,0],[0,-(U>>1)],[-(U>>1),-(U>>1)],[U>>1,-(U>>1)],[0,-U]]){const x=clamp(bx+dx,0,W-Q.pw),y=by+dy;
   if(S.fits(Q,x,y)){this.cur=Q;this.px=x;this.py=y;this.pyF=y;this.tx=x;if(this.drag){this.drag.px0=x;this.drag.x0=this.ptr?this.ptr.x:this.drag.x0}sfx.tick();this.lock=0;return}}
  sfx.nope()},
 tick(){const S=this.sim,D=this.def;
  if(this.phase==='play'){
   if(!this.cur){this.spawnT-=TICK;if(this.spawnT<=0)this.spawn()}
   if(this.cur){const P=this.cur;
    /* steer toward the drag target, a few cells a tick, stopping at sand */
    if(this.kl||this.kr){this.kt++;if(this.kt%(BIG?2:3)===1)this.tx=clamp(this.px+(this.kr?1:-1),0,W-P.pw)}
    for(let k=0;k<(BIG?6:4)&&this.tx!==this.px;k++){const d=this.tx>this.px?1:-1;if(S.fits(P,this.px+d,this.py))this.px+=d;else{this.tx=this.px;break}}
    const v=this.hard?6*SY:this.soft?Math.max(1.4,D.speed/120*5):D.speed/120;this.pyF+=v;let blocked=false;
    while(this.py<Math.floor(this.pyF)){if(S.fits(P,this.px,this.py+1))this.py++;else{blocked=true;break}}
    if(!blocked&&!S.fits(P,this.px,this.py+1))blocked=true;
    if(blocked){this.pyF=this.py;this.lock+=TICK;if(this.hard||this.lock>.2)this.landNow()}else this.lock=0}}
  S.step();
  if(S.mv)this.lastMv=S.mv;
  if(this.phase==='play')this.judge()},
 judge(){const S=this.sim;
  if(this.goalMet()){this.phase='won';this.endT=1.7;this.cur=null;sfx.win();this.fx.confetti();return}
  if(S.busy())return;
  if(S.spill||S.top()<LINE){let tx=W/2;const y=S.top();if(y<H)for(let x=0;x<W;x++)if(S.g[y*W+x]&&S.g[y*W+x]<0xF0){tx=x;break}
   this.lose('over',{x:WX+(tx+.5)*CS,y:WY+LINE*CS});return}},
 lose(why,at){this.phase='lost';this.why=why;this.lostAt=at;this.endT=1.3;this.cur=null;this.drag=null;sfx.lose();this.shake=.3;
  if(at){this.fx.ring(at.x,at.y,26,'#ff4d5e');this.fx.ring(at.x,at.y,46,'#fff');this.fx.text(clamp(at.x,90,LW-90),at.y+34,'Over the line!','#ff4d5e',24,1.3)}},
 finish(){const D=this.def,win=this.phase==='won',used=this.landed,stars=used<=Math.round(D.par*.65)?3:used<=D.par?2:1,S=this.sim;
  if(S.maxChain>store.get('sandChain',0)&&!this.arc)store.set('sandChain',S.maxChain);
  if(this.arc){AP.arcade.end(win,win?clamp(80+(D.par-used)*12+Math.max(0,S.maxChain-1)*25,50,200):0);return}
  if(win){store.set(this.lvKey(),this.level+1);const L=this.level;this.level++;
   modal({title:'Drained!',stars,text:`Level ${L} cleared in ${used} block${used===1?'':'s'} (par ${D.par})${S.maxChain>1?`, and a chain of ${S.maxChain}`:''}.`,btns:[{t:'Next level',p:1,f:()=>this.setup()},{t:'Menu',f:()=>location.hash=''}]});return}
  const need=D.need-this.progress(),unit=D.goal==='drain'?(need===1?'drain':'drains'):D.goal==='sand'?'grains':(need===1?'gem':'gems');
  const text=`The sand settled above the red line, ${need} ${unit} short. Drain low seams early: each drain drops everything above it and buys room. Piling one colour on another buries the seam you need.`;
  const btns=[];if(this.undo>0&&this.snap)btns.push({t:'Undo last block',p:1,ad:false,f:()=>this.doUndo()});
  btns.push({t:'Try again',p:!btns.length,f:()=>this.setup()},{t:'Menu',f:()=>location.hash=''});
  modal({title:'Over the line',text,btns})},
 doUndo(){if(!this.snap||this.undo<=0)return;this.undo--;this.sim=this.snap.sim;this.idx=this.snap.idx;this.landed=this.snap.landed;this.snap=null;this.cur=null;this.spawnT=.25;this.phase='play';this.endT=0;this.why='';this.lostAt=null;this.fx=new FX();this.fx.text(200,WY+220,'Undone','#fff',22,.9);sfx.go()},
 /* game events from the grid: callouts, sounds, sparks */
 events(){const S=this.sim;if(!S.ev.length)return;
  for(const e of S.ev){
   if(e.k==='drain'){const x=WX+(e.x0+e.x1+1)/2*CS,y=WY+(e.y0+e.y1+1)/2*CS,col=SAND[e.c-1];
    let cy=clamp(y,WY+80,WB-60);for(const o of this.calls)if(o.t<1&&Math.abs(o.y-cy)<62)cy=o.y-66;this.calls.push({t:0,x:clamp(x,110,LW-110),y:Math.max(WY+70,cy),txt:e.chain>1?`CHAIN x${e.chain}!`:'DRAIN!',sub:'+'+e.n,c:e.chain>1?'#ffe27a':'#fff',big:e.chain>1});
    noise(.75,320,3800,.09,1.1,FL/120);sfx.whoosh();if(e.chain>1){sfx.size();noise(.5,500,5000,.06,1.4,.25)}else setTimeout(()=>sfx.go(),FL/120*1000);
    this.shake=Math.max(this.shake,.12+Math.min(.25,e.n/6000)+(e.chain>1?.12:0));this.goalBump=1;
    for(let i=0;i<10;i++)this.fx.puff(WX+lerp(e.x0,e.x1,Math.random())*CS,WY+lerp(e.y0,e.y1,Math.random())*CS,'rgba(255,255,255,.7)',1,20,5);
    if(e.chain>1&&!this.arc&&e.chain>store.get('sandChain',0))store.set('sandChain',e.chain)}
   else if(e.k==='gem'){const x=WX+e.x*CS,y=WY+e.y*CS;this.fx.burst(x,y,['#fff','#ffe27a',SAND[e.c-1]],18,200);this.fx.ring(x,y,20,'#fff');this.fx.text(x,y-20,'Gem!','#ffe27a',20,1);sfx.size();this.goalBump=1}
   else if(e.k==='sieve'){this.goalBump=1;this.fx.text(WX+(e.x0+e.x1)/2*CS,WY+e.y0*CS-10,'Sifted '+e.n,SAND[e.c-1],17,.9)}
   else if(e.k==='thin'){if(this.T-(this.thinT||-9)>2.5){this.thinT=this.T;this.fx.text(200,WY+150,'Too thin to drain: add more '+CNAME[e.c-1],SAND[e.c-1],16,1.6)}}
   else if(e.k==='sieve0'){this.fx.text(WX+(e.x0+e.x1)/2*CS,WY+e.y0*CS-10,'Nothing to sift','#fff',15,.9)}
   else if(e.k==='boom'){const x=WX+e.x*CS,y=WY+e.y*CS;this.fx.ring(x,y,e.r*CS,'#ffb347');this.fx.ring(x,y,e.r*CS*.6,'#fff');this.fx.burst(x,y,['#ffb347','#ffe27a','#fff','#555'],26,240);this.fx.puff(x,y,'rgba(80,60,70,.6)',8,50,9);this.goalBump=1}
   else if(e.k==='dye'){const x=WX+e.x*CS,y=WY+e.y*CS;this.fx.ring(x,y,e.r*CS,SAND[e.c-1]);this.fx.burst(x,y,[SAND[e.c-1],'#fff'],16,160)}}
  S.ev.length=0},
 update(dt){this.T+=dt;this.fx.update(dt);this.shake=Math.max(0,this.shake-dt);this.goalBump=Math.max(0,this.goalBump-dt*3);
  for(const c of this.calls)c.t+=dt;this.calls=this.calls.filter(c=>c.t<1.3);
  if(!(dt>0))return;
  this.acc+=dt;let n=0;while(this.acc>=TICK&&n<8){this.acc-=TICK;this.tick();n++}if(n>=8)this.acc=0;
  this.events();
  /* soft hiss while grains flow, louder with more of them */
  this.hissT-=dt;if(this.hissT<=0&&this.lastMv>30){this.hissT=.11;noise(.2,2600+Math.random()*900,3200,Math.min(.045,.008+this.lastMv/9000),.8)}this.lastMv=0;
  const S=this.sim,top=S.top(),d=clamp((LINE+34*SY-top)/(34*SY),0,1);this.danger=lerp(this.danger,d,Math.min(1,dt*5));
  const pt=this.pillTxt(),warn=this.danger>.45;if(pt+warn!==this.pillK){this.pillK=pt+warn;setPill(pt,warn)}
  if(this.phase!=='play'&&this.endT>0){this.endT-=dt;if(this.endT<=0)this.finish()}},
 down(p){audioOn();this.ptr=p;if(this.phase!=='play')return;if(p.y>WB+6)return;this.drag={x0:p.x,y0:p.y,px0:this.cur?this.px:0,t:this.T,moved:false,dropped:false}},
 move(p){this.ptr=p;const d=this.drag;if(!d||this.phase!=='play')return;const dx=p.x-d.x0,dy=p.y-d.y0;if(Math.abs(dx)>7||Math.abs(dy)>12)d.moved=true;
  if(this.cur&&!d.dropped)this.tx=clamp(Math.round(d.px0+dx/CS),0,W-this.cur.pw);
  if(!d.dropped&&dy>64&&dy>Math.abs(dx)*1.6){d.dropped=true;this.hardDrop()}},
 up(){const d=this.drag;this.drag=null;if(!d||this.phase!=='play')return;if(!d.moved&&this.T-d.t<.4)this.rotate()},
 key(k,on){audioOn();if(this.phase!=='play')return false;
  if(k==='ArrowLeft'||k==='a'||k==='A'){this.kl=on;this.kt=0;return true}if(k==='ArrowRight'||k==='d'||k==='D'){this.kr=on;this.kt=0;return true}
  if(k==='ArrowDown'||k==='s'||k==='S'){this.soft=on;return true}
  if(on&&(k==='ArrowUp'||k==='w'||k==='W'||k==='x'||k==='X')){this.rotate();return true}
  if(on&&(k===' '||k==='Enter')){this.hardDrop();return true}return false},
 draw(g){ensureArt();const T=this.T,S=this.sim,D=this.def;if(!S)return;g.save();
  if(this.shake>0){const a=Math.min(1,this.shake*4)*4;g.translate(Math.sin(T*71)*a,Math.cos(T*83)*a*.6)}
  blit(g,BG,0,0);
  /* danger glow above the line */
  const dg=this.danger,pulse=.5+.5*Math.sin(T*(6+dg*6));
  if(dg>0.02){const ly=WY+LINE*CS,gr=g.createLinearGradient(0,WY,0,ly+60);gr.addColorStop(0,`rgba(255,60,80,${.28*dg*(.6+.4*pulse)})`);gr.addColorStop(1,'rgba(255,60,80,0)');g.fillStyle=gr;g.fillRect(WX,WY,W*CS,LINE*CS+60)}
  const t0=(typeof performance!=='undefined'?performance:Date).now();
  paint(S,PX,T);OCT.putImageData(IMG,0,0);g.imageSmoothingEnabled=false;g.drawImage(OFF,WX,WY,W*CS,H*CS);g.imageSmoothingEnabled=true;
  this.paintMs=(typeof performance!=='undefined'?performance:Date).now()-t0;
  /* rock outlines so outcrops read as solid */
  for(const r of this.rocks||[]){const x=WX+r.x0*CS,y=WY+r.y0*CS,w=r.w*CS,h=r.h*CS;g.strokeStyle='rgba(30,18,30,.75)';g.lineWidth=2;rr(g,x+.5,y+.5,w-1,h-1,5);g.stroke();g.fillStyle='rgba(255,235,210,.28)';rr(g,x+3,y+2,w-6,3,1.5);g.fill();g.fillStyle='rgba(0,0,0,.18)';rr(g,x+3,y+h-4,w-6,2.5,1.2);g.fill()}
  /* gems: a faceted icon over every cluster of gem grains so they read at a glance */
  if(S.gems>0){const B={},g8=S.g;for(let i=0;i<g8.length;i++){const v=g8[i];if((v&15)!==15||v>=0xF0)continue;const x=i%W,y=(i-x)/W,k=((y>>3)<<5)|(x>>3);const b=B[k]||(B[k]={x:0,y:0,n:0,c:v>>4,d:S.dr[i]});b.x+=x;b.y+=y;b.n++}
   for(const k in B){const b=B[k];if(b.n<3)continue;drawGem(g,WX+(b.x/b.n+.5)*CS,WY+(b.y/b.n+.5)*CS,1+.08*Math.sin(T*4+b.x),T,SAND[b.c-1])}}
  /* drain sweep: a band of light riding the front, sparks thrown up */
  g.save();g.globalCompositeOperation='lighter';
  for(const d of S.drains){const y0=WY+d.y0*CS-8,y1=WY+(d.y1+1)*CS+8;
   if(d.t<=d.fl){const a=.18*(.5+.5*Math.sin(d.t*.55));g.fillStyle=`rgba(255,255,255,${a})`;g.fillRect(WX+d.x0*CS,y0,(d.x1-d.x0+1)*CS,y1-y0)}
   else{const x=WX+d.lim*CS,lg=g.createLinearGradient(x-46,0,x+10,0);const wc=d.kind==='bomb'?'255,190,110':'255,255,240';lg.addColorStop(0,`rgba(${wc},0)`);lg.addColorStop(.82,`rgba(${wc},.7)`);lg.addColorStop(1,`rgba(${wc},0)`);g.fillStyle=lg;g.fillRect(x-46,y0,56,y1-y0);
    if(Math.random()<.8){const c=d.c?SAND[d.c-1]:'#ffb347';this.fx.add({k:'conf',x:x+Math.random()*4,y:lerp(y0,y1,Math.random()),vx:(Math.random()-.3)*80,vy:-80-Math.random()*160,g:380,size:2+Math.random()*3,life:.5+Math.random()*.4,c,rot:0,vr:6})}}}
  g.restore();
  /* the red line */
  const ly=WY+LINE*CS;g.strokeStyle=`rgba(255,77,94,${.5+.5*dg*pulse})`;g.lineWidth=2.5+dg*1.5;g.setLineDash([9,7]);g.lineDashOffset=-T*14;g.beginPath();g.moveTo(WX,ly);g.lineTo(WX+W*CS,ly);g.stroke();g.setLineDash([]);
  for(const x of[WX-12,WX+W*CS+12]){g.fillStyle='#ff4d5e';dot(g,x,ly,7+dg*pulse*2);label(g,'!',x,ly+1,12,'#fff',INK,0)}
  /* ghost and the falling block */
  const P=this.cur;
  if(P&&this.phase==='play'){const gy=S.landY(P,this.px,this.py),u=P.U*CS;
   if(gy>this.py+1){g.save();g.globalAlpha=.85;g.setLineDash([5,4]);g.strokeStyle='rgba(255,255,255,.55)';g.lineWidth=1.6;
    for(const s of P.shape){const X=WX+(this.px+s[0]*P.U)*CS,Y=WY+(gy+s[1]*P.U)*CS;g.fillStyle=P.kind==='sand'?'rgba(255,255,255,.07)':'rgba(255,255,255,.05)';g.fillRect(X,Y,u,u);g.strokeRect(X+.8,Y+.8,u-1.6,u-1.6)}
    g.restore();
    /* landing columns guide */
    g.fillStyle='rgba(255,255,255,.035)';g.fillRect(WX+this.px*CS,WY+(this.py+P.ph)*CS,P.pw*CS,(gy-this.py)*CS)}
   const vy=this.hard?1:0,yy=WY+this.pyF*CS;
   if(vy){g.fillStyle='rgba(255,255,255,.12)';g.fillRect(WX+this.px*CS+4,yy-40,P.pw*CS-8,40)}
   drawPiece(g,P,WX+this.px*CS,Math.max(WY-P.ph*CS,yy),CS,T)}
  /* L1: point at the gap */
  if(D.pre==='tut'&&!this.arc&&this.phase==='play'&&this.landed<2&&this.cur){const gx=(this.landed?20.5:56.5)*SX;let gyy=LINE;while(gyy<H&&!S.g[gyy*W+Math.floor(gx)])gyy++;const X=WX+gx*CS,Y=WY+gyy*CS-40+Math.sin(T*6)*5;
   g.save();g.translate(X,Y);g.lineJoin='round';g.beginPath();g.moveTo(-11,-12);g.lineTo(11,-12);g.lineTo(0,6);g.closePath();g.strokeStyle=INK;g.lineWidth=5;g.stroke();g.fillStyle='#ffe27a';g.fill();g.restore()}
  this.fx.draw(g);
  /* callouts */
  for(const c of this.calls){const u=c.t/1.3,s=u<.12?.5+u/.12*.6:u<.2?1.1-(u-.12)/.08*.1:1,a=u>.75?(1-u)/.25:1;g.globalAlpha=a;g.save();g.translate(c.x,c.y-u*30);g.scale(s,s);label(g,c.txt,0,0,c.big?38:32,c.c,INK,7);label(g,c.sub,0,c.big?32:28,17,'#fff',INK,4);g.restore();g.globalAlpha=1}
  /* level intro + first-appearance tip */
  this.drawTip(g,T);
  /* bottom panels: goal on the left, next block on the right */
  this.drawGoal(g,T);this.drawNext(g,T);
  g.restore();
  if(this.phase==='lost'){const a=clamp(1-this.endT/1.3,0,1);g.fillStyle=`rgba(255,40,60,${.22*a})`;g.fillRect(0,0,LW,LH)}},
 drawTip(g,T){const D=this.def;if(this.phase!=='play')return;const show=this.tip?Math.max(0,Math.min(1,(this.landed<2?9:0)-T,T*3)):Math.max(0,Math.min(1,2.6-T,T*3));if(show<=0)return;
  const lines=[(this.arc?'':`Level ${D.L} · `)+GOALTXT(D)].concat(this.tip||[]),h=34+(lines.length-1)*22,y=WY+190;
  g.globalAlpha=show;g.fillStyle='rgba(20,14,40,.72)';rr(g,34,y,LW-68,h,16);g.fill();g.strokeStyle='rgba(255,255,255,.5)';g.lineWidth=2;g.stroke();
  label(g,lines[0],200,y+18,19,'#ffe27a',INK,0);for(let i=1;i<lines.length;i++)label(g,lines[i],200,y+18+i*22,14.5,'#fff',INK,0);g.globalAlpha=1},
 /* bottom panels: label at the top, contents centred in the band between the label and the bottom edge (mid) */
 drawGoal(g,T){const D=this.def,p=Math.min(this.progress(),D.need),b=1+this.goalBump*.12,x=10,y=WB+16,w=128,h=LH-WB-26,mid=y+(22+h-5)/2;
  g.fillStyle='rgba(43,29,58,.62)';rr(g,x,y,w,h,14);g.fill();
  const head=D.goal==='drain'?'DRAINS':D.goal==='sand'?'CLEAR SAND':'FREE GEMS';label(g,head,x+w/2,y+13,11,'rgba(255,255,255,.75)',INK,0);
  if(D.goal==='sand'){const q=p/D.need;g.fillStyle='rgba(0,0,0,.35)';rr(g,x+12,mid-12,w-24,10,5);g.fill();g.fillStyle='#ffcb2b';rr(g,x+12,mid-12,Math.max(10,(w-24)*q),10,5);g.fill();
   g.save();g.translate(x+w/2,mid+8);g.scale(b,b);label(g,`${p} / ${D.need}`,0,0,14,'#fff',INK,3);g.restore()}
  else if(D.goal==='drain'&&D.need>5){g.save();g.translate(x+w/2,mid);g.scale(b,b);label(g,`${p} / ${D.need}`,0,0,24,'#fff',INK,4);g.restore()}
  else{const n=D.need,sp=Math.min(26,(w-20)/n),x0=x+w/2-(n-1)*sp/2;for(let i=0;i<n;i++){const cx=x0+i*sp,cy=mid-(D.goal==='gem'?.5:0),on=i<p,s=(on&&i===p-1?b:1)*Math.min(1,sp/24);
    if(D.goal==='gem'){g.save();g.translate(cx,cy);g.scale(s,s);g.beginPath();g.moveTo(0,-10);g.lineTo(9,-2);g.lineTo(0,11);g.lineTo(-9,-2);g.closePath();g.fillStyle=on?'#7ff0ff':'rgba(255,255,255,.15)';g.fill();g.strokeStyle=on?'#fff':'rgba(255,255,255,.4)';g.lineWidth=2;g.stroke();if(on){g.fillStyle='rgba(255,255,255,.7)';g.beginPath();g.moveTo(-5,-3);g.lineTo(0,-8);g.lineTo(1,-3);g.closePath();g.fill()}g.restore()}
    else{g.fillStyle=on?'#57e389':'rgba(255,255,255,.14)';dot(g,cx,cy,9*s);g.strokeStyle=on?'#fff':'rgba(255,255,255,.4)';g.lineWidth=2;g.beginPath();g.arc(cx,cy,9*s,0,TAU);g.stroke();if(on){g.strokeStyle='#fff';g.lineWidth=2.5;g.beginPath();g.moveTo(cx-4,cy);g.lineTo(cx-1,cy+3);g.lineTo(cx+4,cy-3);g.stroke()}}}}},
 drawNext(g,T){const x=LW-138,y=WB+16,w=128,h=LH-WB-26,N=this.pieces[this.idx],top=y+22,bh=h-27;
  g.fillStyle='rgba(43,29,58,.62)';rr(g,x,y,w,h,14);g.fill();label(g,N&&N.kind!=='sand'?'NEXT · '+N.kind.toUpperCase():'NEXT',x+w/2,y+13,11,N&&N.kind!=='sand'?'#ffe27a':'rgba(255,255,255,.75)',INK,0);
  if(!N)return;
  /* scale the block to fit the band whatever its shape, rotation or grain size (Big blocks are larger) */
  const cs=Math.min((w-24)/N.pw,(bh-2)/N.ph,1.6);drawPiece(g,N,x+w/2-N.pw*cs/2,top+(bh-N.ph*cs)/2,cs,T)},
 art(g,t){drawArt(g,t)}
};
AP.register('sand',Game,{big:true,title:'Grain Drain',blurb:'Steer chunky blocks into a tall well, where they crumble into coloured sand. Join one colour from wall to wall and the whole mass drains away, dropping everything above it. Blocks keep coming: reach the goal before the pile tops the line.'});
if(typeof module!=='undefined')module.exports={setSize,dims:()=>({W,H,LINE,CS,BIG}),Sim,Game,levelDef,buildLevel,mkPiece,rotated,SHP,TUNE,ARC,arcLevel,GOALK,consts:{W,H,LINE,GEMN,CS,WX,WY}};
})();
