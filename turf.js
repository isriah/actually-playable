'use strict';
/* TURF LUCK: steer a little sprout out of your patch, draw a loop and close it to claim the land inside. Rivals do the same; touch their trail to cut them. */
(()=>{
const{LW,LH,TAU,COL,clamp,lerp,store,shade,rr,dot,ell,label,sfx,FX,modal,hud,setSub,setPill,dock}=AP;
const CS=8.6,VW=44*CS,VH=64*CS,OX=(LW-VW)/2,OY=126; /* the view: in Small the whole arena, in Big a window that follows you */
let GW=44,GH=64,N=GW*GH,AH=GH*CS;
const SPEED=7.2,TURN=6.5,RECENT=3;
const PAL=[{c:'#2e86ff',n:'You'},{c:'#ff4757',n:'Red'},{c:'#f5a300',n:'Gold'},{c:'#a55eea',n:'Violet'},{c:'#18b87a',n:'Mint'},{c:'#ff6fb5',n:'Pink'}];
const DIRS=[1,GW,-1,-GW];
/* Big board: a 66x96 arena (2.25x the land) seen through a camera; every World sets the size it was made for */
function dims(big){GW=big?66:44;GH=big?96:64;N=GW*GH;AH=GH*CS;DIRS[1]=GW;DIRS[3]=-GW}
function RNG(s){s=(s>>>0)||1;return()=>{s=(s+0x6D2B79F5)>>>0;let t=s;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296}}
const wrapA=a=>{while(a>Math.PI)a-=TAU;while(a<-Math.PI)a+=TAU;return a};

/* arena layouts (rival starts, rocks, pads) baked offline: for each level the seed whose layout landed closest to the planned win rates */
const SEEDS=[14010,16864,29848,36754,45686,49553,61524,63365,72297,85281,90161,95041,105999,113918,123863,129756,136662,142555,154526,161432,172390,179296,187215,192095,204066,205907,216865,222758,230677,238596];
const SEEDS_BIG=[513006,516873,524792,537776,542656,548549,557481,588439,576358,580225,594222,599102,606008,610888,621846,632804,635658,646616,657574,659415,672399,681331,683172,691091,703062,710981,717887,723780,733725,740631]; /* Big board layouts, baked the same way */
const seedFor=(L,big)=>{const S=big?SEEDS_BIG:SEEDS,k=L<=30?L-1:20+(L-21)%10;return S[k]!=null?S[k]:L*7919+13+(big?500009:0)};
/* ---- difficulty: everything comes from the level number ---- */
function DIAL(L,arc,big){
 let u=clamp((L-1)/19,0,1),
  /* rival skill: climbs to L13, eases back when you drop to a single life at L14, then climbs again */
  e=L<=13?(L-1)/19*.3:Math.min(.42,.215+(L-13)*.012);
 if(big&&!arc&&L>13)e-=.06+(L-13)*.006+Math.max(0,L-17)*.008; /* Big: longer exposure to rivals, so late rivals are a touch gentler */
 const D={L,
  rivals:L<2?1:L<5?2:3,
  target:Math.round((.25+.13*u)*100)/100,
  time:Math.round(lerp(100,190,u)),
  lives:L<=2?3:2,
  walls:L>=7,rocks:L<4?0:Math.min(4,1+Math.floor((L-4)/4)),pads:L>=10?Math.min(3,1+Math.floor((L-10)/4)):0,
  shrink:L>=16?{every:lerp(30,22,clamp((L-16)/8,0,1)),max:L>=20?3:2}:null,
  respawn:L>=6?lerp(14,8,clamp((L-6)/14,0,1)):0,
  bot:{react:lerp(.5,.3,e),venture:[lerp(3,4,e),lerp(5,9,e)],width:[lerp(3,4,e),lerp(5,9,e)],caution:lerp(.7,1.3,e),
   aggro:lerp(.3,.8,e),huntR:lerp(6,14,e),err:lerp(.28,.1,e),noise:lerp(.35,.12,e),speed:lerp(.82,.9,e),greedy:lerp(0,.5,e)}};
 if(big&&!arc){D.big=true; /* more land, more rivals, more time: about 2-3x as long a level */
  D.rivals=L<2?1:L<4?2:3;D.target=Math.round(D.target*1.15*100)/100;D.time=Math.round(D.time*2.8/5)*5;D.rocks=Math.min(8,D.rocks*2);D.pads=Math.min(6,D.pads*2);
  if(D.shrink)D.shrink={every:D.shrink.every*1.6,max:D.shrink.max+1}}
 if(arc){D.time=Math.min(50,Math.round(D.time*.42));D.target=Math.round((D.target*.72)*100)/100;D.lives=1;D.shrink=null;D.respawn=0}
 return D}

/* ---- the world: grid territory, agents, captures ---- */
class World{
 constructor(D,seed,runSeed){
  dims(!!D.big);this.D=D;const R=RNG(seed);this.rng=RNG(runSeed==null?seed*31+7:runSeed);
  this.block=new Uint8Array(N);this.own=new Int8Array(N).fill(-1);this.trail=new Int8Array(N).fill(-1);this.tidx=new Int32Array(N);this.pad=new Uint8Array(N);this.pads=[];
  this.warn=-1;this.ring=0;this.shrinkT=D.shrink?D.shrink.every:0;this.time=D.time;this.t=0;this.ev=[];
  this.q=new Int32Array(N);this.prev=new Int32Array(N);this.seen=new Int32Array(N);this.gen=1;this.mask=new Uint8Array(N);
  /* starts: player low centre, rivals spread out (seeded, fixed per level) */
  const starts=[[GW/2,GH*.74]];
  for(let k=0;k<D.rivals;k++){let best=null,bd=-1;for(let tr=0;tr<60;tr++){const p=[4.5+R()*(GW-9),4.5+R()*(GH-9)];let d=1e9;for(const s of starts)d=Math.min(d,Math.hypot(p[0]-s[0],p[1]-s[1]));if(d>bd){bd=d;best=p}}starts.push(best)}
  /* rocks: lumpy blobs away from the starts */
  for(let k=0,tr=0;k<D.rocks&&tr<200;tr++){const cx=5+R()*(GW-10),cy=6+R()*(GH-12),rx=1.6+R()*2.2,ry=1.6+R()*2.4;
   if(starts.some(s=>Math.hypot(s[0]-cx,s[1]-cy)<rx+ry+6))continue;
   for(let j=0;j<GH;j++)for(let i=0;i<GW;i++){const dx=(i+.5-cx)/rx,dy=(j+.5-cy)/ry;if(dx*dx+dy*dy<=1+Math.sin(i*1.7+j*2.3)*.18)this.block[j*GW+i]=1}k++}
  for(let k=0,tr=0;k<D.pads&&tr<200;tr++){const i=2+Math.floor(R()*(GW-5)),j=3+Math.floor(R()*(GH-7));const cs=[j*GW+i,j*GW+i+1,(j+1)*GW+i,(j+1)*GW+i+1];
   if(cs.some(c=>this.block[c])||starts.some(s=>Math.hypot(s[0]-i,s[1]-j)<6))continue;cs.forEach(c=>this.pad[c]=1);this.pads.push([i,j]);k++}
  this.live=0;for(let c=0;c<N;c++)if(!this.block[c])this.live++;this.live0=this.live;
  this.land=new Int32Array(starts.length);
  this.A=starts.map((s,id)=>({id,col:PAL[id].c,name:PAL[id].n,sx:s[0],sy:s[1],x:s[0],y:s[1],a:id?R()*TAU:-Math.PI/2,want:null,alive:true,trail:[],rib:[],cell:-1,
   speed:SPEED*(id?D.bot.speed:1),boost:0,shield:0,resp:0,player:!id,brain:null,kills:0}));
  for(const A of this.A){this.stamp(A,3);A.cell=this.cellOf(A.x,A.y);A.want=A.a}
 }
 roomy(A,sg){const R=A.speed/TURN*1.1,cx=A.x+Math.cos(A.a+sg*Math.PI/2)*R,cy=A.y+Math.sin(A.a+sg*Math.PI/2)*R,hard=this.D.walls||this.ring>0,lim=A.trail.length-RECENT-1;
  for(let k=1;k<12;k++){const th=A.a-sg*Math.PI/2+sg*k/12*Math.PI*1.6,x=cx+Math.cos(th)*R,y=cy+Math.sin(th)*R,c=this.cellOf(x,y);
   if(c<0){if(hard)return false;continue}if(this.block[c]===2)return false;if(this.trail[c]===A.id&&this.tidx[c]<lim)return false}
  return true}
 cellOf(x,y){const i=Math.floor(x),j=Math.floor(y);return i<0||j<0||i>=GW||j>=GH?-1:j*GW+i}
 setOwn(c,id){const o=this.own[c];if(o===id)return;if(o>=0)this.land[o]--;this.own[c]=id;if(id>=0)this.land[id]++}
 stamp(A,r){const out=[];for(let j=Math.floor(A.sy-r-1);j<=A.sy+r;j++)for(let i=Math.floor(A.sx-r-1);i<=A.sx+r;i++){if(i<0||j<0||i>=GW||j>=GH)continue;const c=j*GW+i;if(this.block[c])continue;
  if(Math.hypot(i+.5-A.sx,j+.5-A.sy)<=r+.15){if(this.trail[c]>=0&&this.trail[c]!==A.id)continue;this.setOwn(c,A.id);out.push(c)}}return out}
 share(id){return this.land[id]/this.live0} /* of the arena as it was at the start, so a closing edge costs everyone */
 alive(){return this.A.filter(a=>a.alive)}
 step(dt){
  if(dt<=0)return;
  this.t+=dt;this.time-=dt;
  if(this.D.shrink&&this.ring<this.D.shrink.max){this.shrinkT-=dt;if(this.shrinkT<=3&&this.warn<0)this.warn=this.ring;if(this.shrinkT<=0){this.closeRing();this.shrinkT=this.D.shrink.every}}
  for(const A of this.A){
   if(!A.alive){if(A.resp>0){A.resp-=dt;if(A.resp<=0)this.respawn(A)}continue}
   if(A.shield>0)A.shield-=dt;if(A.boost>0)A.boost-=dt;
   if(A.brain)A.brain.update(dt,this,A);
   if(A.want!=null){let d=wrapA(A.want-A.a);const m=TURN*dt;
    /* a sharp turn goes round whichever side has room: away from the fence and your own trail */
    if(Math.abs(d)>1.3){const sg=Math.sign(d);if(!this.roomy(A,sg)&&this.roomy(A,-sg))d=-sg*(TAU-Math.abs(d))}
    A.a=wrapA(A.a+clamp(d,-m,m))}
   let dist=A.speed*(A.boost>0?1.55:1)*dt;
   while(dist>0&&A.alive){const s=Math.min(.25,dist);dist-=s;this.move(A,s)}
  }
 }
 move(A,s){
  let nx=A.x+Math.cos(A.a)*s,ny=A.y+Math.sin(A.a)*s;const m=.3;
  if(nx<m||ny<m||nx>GW-m||ny>GH-m){
   if(this.D.walls){A.x=clamp(nx,0,GW);A.y=clamp(ny,0,GH);this.kill(A,null,'wall');return}
   nx=clamp(nx,m,GW-m);ny=clamp(ny,m,GH-m)}
  let c=this.cellOf(nx,ny);
  if(c>=0&&this.block[c]===1){ /* rocks: slide along */
   const cx=this.cellOf(nx,A.y),cy=this.cellOf(A.x,ny);
   if(cx>=0&&!this.block[cx]&&Math.abs(Math.cos(A.a))>.2){ny=A.y}else if(cy>=0&&!this.block[cy]&&Math.abs(Math.sin(A.a))>.2){nx=A.x}else return;
   c=this.cellOf(nx,ny)}
  A.x=nx;A.y=ny;
  if(c!==A.cell){const o=A.cell;
   if(o>=0){const oi=o%GW,oj=(o/GW)|0,ci=c%GW,cj=(c/GW)|0;
    if(oi!==ci&&oj!==cj){const mid=oj*GW+ci;if(!this.block[mid]){A.cell=mid;this.enter(A,mid);if(!A.alive)return}}}
   A.cell=c;this.enter(A,c)}
  if(A.trail.length){const r=A.rib,l=r[r.length-1];if(!l||Math.hypot(l.x-A.x,l.y-A.y)>.35)r.push({x:A.x,y:A.y})}
 }
 enter(A,c){
  if(this.block[c]===2){this.kill(A,null,'edge');return}
  if(this.pad[c]&&A.boost<.6){A.boost=1.1;this.ev.push({k:'boost',id:A.id,x:A.x,y:A.y})}
  const tr=this.trail[c];
  if(tr===A.id){if(this.tidx[c]<A.trail.length-RECENT){this.kill(A,A,'self');return}}
  else if(tr>=0){const B=this.A[tr];if(B.alive&&B.shield<=0){A.kills++;this.kill(B,A,'cut')}}
  if(this.own[c]===A.id){if(A.trail.length)this.capture(A,c);return}
  if(tr!==A.id){if(!A.trail.length)A.rib=[{x:A.x-Math.cos(A.a)*.5,y:A.y-Math.sin(A.a)*.5}];this.trail[c]=A.id;this.tidx[c]=A.trail.length;A.trail.push(c)}
 }
 capture(A,c0){
  const id=A.id,got=[];
  for(const c of A.trail){this.trail[c]=-1;if(this.own[c]!==id&&!this.block[c]){this.setOwn(c,id);got.push(c)}}
  /* flood from the arena edge through everything that is not ours; whatever the flood cannot reach is enclosed */
  const g=++this.gen,q=this.q,seen=this.seen;let h=0,t=0;
  for(let i=0;i<GW;i++)for(const j of[0,GH-1]){const c=j*GW+i;if(this.own[c]!==id&&seen[c]!==g){seen[c]=g;q[t++]=c}}
  for(let j=0;j<GH;j++)for(const i of[0,GW-1]){const c=j*GW+i;if(this.own[c]!==id&&seen[c]!==g){seen[c]=g;q[t++]=c}}
  while(h<t){const c=q[h++],i=c%GW;
   for(let d=0;d<4;d++){if(d===0&&i===GW-1||d===2&&i===0)continue;const n=c+DIRS[d];if(n<0||n>=N||seen[n]===g||this.own[n]===id)continue;seen[n]=g;q[t++]=n}}
  const inner=[];
  for(let c=0;c<N;c++)if(seen[c]!==g&&this.own[c]!==id&&!this.block[c]){this.setOwn(c,id);got.push(c);inner.push(c)}
  A.trail=[];const rib=A.rib;A.rib=[];
  this.ev.push({k:'cap',id,cells:got,x:A.x,y:A.y,rib});
  /* rivals caught inside, or left with no land at all, are out */
  const inS=new Set(inner);
  for(const B of this.A){if(B===A||!B.alive)continue;if(inS.has(B.cell))this.kill(B,A,'surround');else if(this.land[B.id]<=0)this.kill(B,A,'wiped')}
 }
 kill(B,by,why){
  if(!B.alive)return;B.alive=false;
  for(const c of B.trail)if(this.trail[c]===B.id)this.trail[c]=-1;
  const rib=B.rib;B.trail=[];B.rib=[];
  this.ev.push({k:'kill',id:B.id,by:by?by.id:-1,why,x:B.x,y:B.y,rib,col:B.col});
  if(!B.player){const cells=[];for(let c=0;c<N;c++)if(this.own[c]===B.id){this.setOwn(c,-1);cells.push(c)}if(cells.length)this.ev.push({k:'fade',id:B.id,cells});
   if(this.D.respawn)B.resp=this.D.respawn}
 }
 respawn(A){
  A.trail=[];A.rib=[];A.boost=0;
  if(A.player){ /* back on your own land, as far from rivals as possible */
   let best=-1,bs=-1e9;
   for(let c=0;c<N;c++){if(this.own[c]!==A.id)continue;const i=c%GW,j=(c/GW)|0;let sc=0,inside=true;
    for(const d of DIRS){const n=c+d;if(n<0||n>=N||this.own[n]!==A.id)inside=false}
    let dm=1e9;for(const B of this.A)if(B!==A&&B.alive)dm=Math.min(dm,Math.hypot(B.x-i-.5,B.y-j-.5));sc=Math.min(dm,20)+(inside?6:0)-Math.hypot(i+.5-A.sx,j+.5-A.sy)*.05;
    if(sc>bs){bs=sc;best=c}}
   if(best<0){this.stamp(A,2.6);A.x=A.sx;A.y=A.sy}else{A.x=best%GW+.5;A.y=((best/GW)|0)+.5}
   let mx=0,my=0,n=0;for(let c=0;c<N;c++)if(this.own[c]===A.id){mx+=c%GW+.5;my+=((c/GW)|0)+.5;n++} /* face into your land */
   if(n){const d=Math.hypot(mx/n-A.x,my/n-A.y);A.a=d>.5?Math.atan2(my/n-A.y,mx/n-A.x):A.a+Math.PI}
  }else{const cs=this.stamp(A,2.6);if(!cs.length){A.resp=2;return}A.x=A.sx;A.y=A.sy;this.ev.push({k:'grow',id:A.id,cells:cs})}
  A.alive=true;A.shield=1.5;A.cell=this.cellOf(A.x,A.y);A.want=A.a;if(A.brain)A.brain.reset();
  this.ev.push({k:'respawn',id:A.id,x:A.x,y:A.y})
 }
 closeRing(){
  const r=this.ring,cells=[];
  for(let j=0;j<GH;j++)for(let i=0;i<GW;i++){if(Math.min(i,j,GW-1-i,GH-1-j)!==r)continue;const c=j*GW+i;if(!this.block[c])this.live--;this.block[c]=2;this.setOwn(c,-1);cells.push(c)}
  this.ring++;this.warn=-1;
  for(const A of this.A){if(!A.alive)continue;if(this.block[A.cell]===2||A.trail.some(c=>this.block[c]===2))this.kill(A,null,'edge')}
  this.ev.push({k:'shrink',cells})
 }
 /* breadth-first path from an agent's head to the first cell goal(c) accepts, avoiding mask */
 path(A,goal,mask,maxLen){
  const g=++this.gen,q=this.q,seen=this.seen,prev=this.prev,s=A.cell;if(s<0)return null;
  let h=0,t=0;q[t++]=s;seen[s]=g;prev[s]=-1;const rot=(this.rng()*4)|0,lim=maxLen||1e9;
  const dist=this.dist||(this.dist=new Int32Array(N));dist[s]=0;
  while(h<t){const c=q[h++];
   if(c!==s&&goal(c)){const p=[];for(let k=c;k!==s;k=prev[k])p.push(k);return p.reverse()}
   if(dist[c]>=lim)continue;const i=c%GW;
   for(let k=0;k<4;k++){const d=(k+rot)&3;if(d===0&&i===GW-1||d===2&&i===0)continue;const n=c+DIRS[d];if(n<0||n>=N||seen[n]===g||mask[n])continue;seen[n]=g;prev[n]=c;dist[n]=dist[c]+1;q[t++]=n}}
  return null}
 buildMask(A,buffer){
  const m=this.mask,B=this.block,w=this.warn,walls=this.D.walls;
  for(let c=0;c<N;c++){let v=B[c]?1:0;if(!v&&w>=0){const i=c%GW,j=(c/GW)|0;if(Math.min(i,j,GW-1-i,GH-1-j)<=w)v=1}m[c]=v}
  if(walls&&buffer){for(let i=0;i<GW;i++){m[i]=1;m[(GH-1)*GW+i]=1}for(let j=0;j<GH;j++){m[j*GW]=1;m[j*GW+GW-1]=1}}
  const tr=A.trail,L=tr.length;
  for(let k=0;k<L;k++){const c=tr[k];m[c]=1;if(buffer&&k<L-4){const i=c%GW;for(let d=0;d<4;d++){if(d===0&&i===GW-1||d===2&&i===0)continue;const n=c+DIRS[d];if(n>=0&&n<N)m[n]=1}}}
  if(A.cell>=0)m[A.cell]=0;
  return m}
}

/* ---- a brain: rivals and the scripted test players share it, with different dials ---- */
class Brain{
 constructor(P,rng){this.P=P;this.rng=rng;this.reset()}
 reset(){this.cd=0;this.goal=null;this.path=null;this.pi=0;this.wps=null;this.off=0;this.blind=false;this.hunt=-1}
 update(dt,W,A){
  this.cd-=dt;
  const p=this.path,end=p&&p.length&&this.pi>=p.length-1&&Math.hypot(p[p.length-1]%GW+.5-A.x,((p[p.length-1]/GW)|0)+.5-A.y)<.8;
  if(this.cd<=0||end||(p&&!p.length)){this.cd=this.P.react*(.75+this.rng()*.5);this.think(W,A)}
  this.steer(W,A)}
 steer(W,A){
  const p=this.path;let ang=null;
  if(p&&p.length){while(this.pi<p.length-1){const c=p[this.pi];if(Math.hypot(c%GW+.5-A.x,((c/GW)|0)+.5-A.y)<.75)this.pi++;else break}
   const c=p[Math.min(p.length-1,this.pi+1)];ang=Math.atan2(((c/GW)|0)+.5-A.y,c%GW+.5-A.x)}
  else if(this.wps&&this.wps.length){const w=this.wps[0];ang=Math.atan2(w[1]-A.y,w[0]-A.x)}
  if(ang!=null)A.want=ang+this.off}
 enemies(W,A){return W.A.filter(B=>B!==A&&B.alive)}
 think(W,A){
  const P=this.P,r=this.rng,out=A.trail.length>0;
  this.blind=r()<P.err;this.off=this.blind?(r()-.5)*P.noise*4:(r()-.5)*P.noise;
  const ens=this.enemies(W,A);
  if(W.warn>=0){const z=W.warn+1,rg=c=>{const i=c%GW,j=(c/GW)|0;return Math.min(i,j,GW-1-i,GH-1-j)};
   if(rg(A.cell)<=z||A.trail.some(c=>rg(c)<=z)){ /* the edge is about to close: get clear of it */
    const m=W.buildMask(A,false);W.warn=-1;const m2=W.buildMask(A,false);W.warn=z-1;
    const p=W.path(A,c=>rg(c)>z&&W.own[c]===A.id,m2)||W.path(A,c=>rg(c)>z,m2);this.wps=null;this.setPath(p);return}}
  let near=1e9;for(const B of ens)near=Math.min(near,Math.hypot(B.x-A.x,B.y-A.y));
  /* hunting: go for an exposed trail close by */
  if(P.aggro>0&&!this.blind&&(this.hunt>=0||r()<P.aggro)&&(!out||A.trail.length<P.huntTrail)){
   const m=W.buildMask(A,true),me=A.id;
   /* long trails draw hunters from further away */
   const hp=W.path(A,c=>{const o=W.trail[c];return o>=0&&o!==me&&W.dist[c]<=P.huntR+W.A[o].trail.length*.35},m,(P.huntR+30)|0);
   if(hp){this.hunt=W.trail[hp[hp.length-1]];this.setPath(hp);return}
   this.hunt=-1}
  else this.hunt=-1;
  if(out){
   const m=W.buildMask(A,true);let home=W.path(A,c=>W.own[c]===A.id,m);
   if(!home)home=W.path(A,c=>W.own[c]===A.id,W.buildMask(A,false));
   const dH=home?home.length:99;
   let threat=false;
   if(P.caution>0&&!this.blind){for(const B of ens){let dE=Math.hypot(B.x-A.x,B.y-A.y);for(let k=0;k<A.trail.length;k+=2){const c=A.trail[k];dE=Math.min(dE,Math.hypot(B.x-c%GW-.5,B.y-((c/GW)|0)-.5))}
    if(dE<(dH+(P.margin||0))*P.caution*(B.speed/A.speed)+1.5){threat=true;break}}}
   if(W.warn>=0&&A.trail.some(c=>{const i=c%GW,j=(c/GW)|0;return Math.min(i,j,GW-1-i,GH-1-j)<=W.warn+1}))threat=true;
   if(threat||A.trail.length>P.maxTrail||!this.wps||!this.wps.length){this.wps=null;if(home)this.setPath(home);else this.path=null;return}
   this.follow(W,A,m);return}
  /* at home: keep following the plan out, or make a new one */
  if(P.waitR&&near<P.waitR){ /* a rival is lurking right by the door: potter about inside until it moves off */
   let far=null,fd=-1;const ens2=ens;for(let k=0;k<10;k++){const c=(this.rng()*N)|0;if(W.own[c]!==A.id)continue;let d=1e9;for(const B of ens2)d=Math.min(d,Math.hypot(B.x-c%GW,B.y-c/GW));if(d>fd){fd=d;far=c}}
   if(far!=null){this.setPath(W.path(A,c=>c===far,W.buildMask(A,true),40));if(this.path)return}}
  if(!this.wps||!this.wps.length)this.plan(W,A,near);
  this.follow(W,A,W.buildMask(A,true))}
 follow(W,A,m){
  while(this.wps&&this.wps.length){const w=this.wps[0];if(Math.hypot(w[0]-A.x,w[1]-A.y)<1.3)this.wps.shift();else break}
  if(!this.wps||!this.wps.length){const home=W.path(A,c=>W.own[c]===A.id,m);this.setPath(home);return}
  const w=this.wps[0],tc=W.cellOf(w[0],w[1]);
  let p=W.path(A,c=>c===tc,m,60);
  if(!p){this.wps.shift();p=W.path(A,c=>W.own[c]===A.id,m)}
  this.setPath(p)}
 setPath(p){this.path=p;this.pi=0}
 plan(W,A,near){
  const P=this.P,r=this.rng,mg=(W.D.walls?3:1.5)+W.ring+(W.D.shrink&&W.ring<W.D.shrink.max?1.5:0);
  let vs=P.venture,ws=P.width;
  if(P.adapt&&near<P.nearR){vs=P.ventureNear;ws=P.widthNear}
  let best=null,bs=-1e9;
  for(let k=0;k<8;k++){
   const a=r()*TAU,dx=Math.cos(a),dy=Math.sin(a);let ex=A.x,ey=A.y;
   for(let s=0;s<30;s++){const c=W.cellOf(ex,ey);if(c<0||W.own[c]!==A.id)break;ex+=dx*.5;ey+=dy*.5}
   const dep=lerp(vs[0],vs[1],r()),wid=lerp(ws[0],ws[1],r()),sd=r()<.5?-1:1,px=-dy*sd,py=dx*sd;
   const F=[clamp(ex+dx*dep,mg,GW-mg),clamp(ey+dy*dep,mg,GH-mg)],G=[clamp(F[0]+px*wid,mg,GW-mg),clamp(F[1]+py*wid,mg,GH-mg)];
   let gain=0,risk=0;
   for(let u=.1;u<1;u+=.2)for(let v=.1;v<1;v+=.2){const x=ex+(F[0]-ex)*u+(G[0]-F[0])*v,y=ey+(F[1]-ey)*u+(G[1]-F[1])*v,c=W.cellOf(x,y);if(c>=0&&!W.block[c]&&W.own[c]!==A.id)gain+=W.own[c]>=0?1.3:1}
   const mx=(ex+F[0]+G[0])/3,my=(ey+F[1]+G[1])/3;
   for(const B of this.enemies(W,A))risk+=Math.max(0,12-Math.hypot(B.x-mx,B.y-my));
   const sc=gain*(1+P.greedy)-risk*P.caution*.8+r()*4;
   if(sc>bs){bs=sc;best=[F,G]}}
  this.wps=best}
}

/* ---- sound: a few extra voices, respecting the shell's mute ---- */
let AC=null;
function tone(f,d,type,v,f2,delay=0){if(store.get('mute',false))return;try{AC=AC||new(window.AudioContext||window.webkitAudioContext)();if(AC.state==='suspended')AC.resume();const t=AC.currentTime+delay,o=AC.createOscillator(),gn=AC.createGain();o.type=type;o.frequency.setValueAtTime(f,t);if(f2)o.frequency.exponentialRampToValueAtTime(f2,t+d);gn.gain.setValueAtTime(v,t);gn.gain.exponentialRampToValueAtTime(.0001,t+d);o.connect(gn).connect(AC.destination);o.start(t);o.stop(t+d+.03)}catch(e){}}
function noise(d,v,f=1200){if(store.get('mute',false))return;try{AC=AC||new(window.AudioContext||window.webkitAudioContext)();const n=Math.floor(AC.sampleRate*d),b=AC.createBuffer(1,n,AC.sampleRate),a=b.getChannelData(0);for(let i=0;i<n;i++)a[i]=(Math.random()*2-1)*(1-i/n)**2;
 const s=AC.createBufferSource(),fl=AC.createBiquadFilter(),gn=AC.createGain();s.buffer=b;fl.type='bandpass';fl.frequency.value=f;gn.gain.value=v;s.connect(fl).connect(gn).connect(AC.destination);s.start()}catch(e){}}
const snd={
 claim:k=>{const b=[523,659,784,988,1175];const n=k>60?5:k>25?4:3;for(let i=0;i<n;i++)tone(b[i]*(k>60?1:.9),.16,'triangle',.055,0,i*.055);noise(.25,.05,2400)},
 cut:()=>{noise(.32,.22,900);tone(880,.12,'square',.04,220);tone(140,.3,'sine',.12,50)},
 hurt:()=>{noise(.4,.25,500);tone(300,.4,'sawtooth',.05,80)},
 leave:()=>tone(340,.06,'triangle',.03,420),
 warn:()=>tone(1240,.05,'square',.025),
 boost:()=>tone(300,.25,'sine',.05,1100)
};

/* ---- drawing helpers ---- */
const px=x=>OX+x*CS,py=y=>OY+y*CS;
function cellPath(g,own,id,skip,ox,oy,s){ /* one path of rounded cells: outer corners soft, inner corners square */
 const r=s*.42;g.beginPath();
 for(let c=0;c<N;c++){if(own[c]!==id||(skip&&skip[c]))continue;const i=c%GW,j=(c/GW)|0;
  const nN=j>0&&own[c-GW]===id,nS=j<GH-1&&own[c+GW]===id,nW=i>0&&own[c-1]===id,nE=i<GW-1&&own[c+1]===id;
  const x=ox+i*s,y=oy+j*s,x2=x+s+.35,y2=y+s+.35,tl=!nN&&!nW?r:0,tr=!nN&&!nE?r:0,br=!nS&&!nE?r:0,bl=!nS&&!nW?r:0;
  g.moveTo(x+tl,y);g.lineTo(x2-tr,y);if(tr)g.quadraticCurveTo(x2,y,x2,y+tr);g.lineTo(x2,y2-br);if(br)g.quadraticCurveTo(x2,y2,x2-br,y2);g.lineTo(x+bl,y2);if(bl)g.quadraticCurveTo(x,y2,x,y2-bl);g.lineTo(x,y+tl);if(tl)g.quadraticCurveTo(x,y,x+tl,y);g.closePath()}}
function sprout(g,x,y,a,col,R,t,mood,outline){ /* the critter: round body, eyes on the heading, a leaf that bobs */
 g.save();g.translate(x,y);
 g.fillStyle='rgba(40,30,60,.28)';ell(g,1.5,R*.55,R*1.05,R*.55);
 const bx=-Math.cos(a)*R*.55,by=-Math.sin(a)*R*.55-R*.7,sw=Math.sin(t*9)*.35;
 g.strokeStyle='#2f7d32';g.lineWidth=1.6;g.lineCap='round';g.beginPath();g.moveTo(bx*.4,by*.4);g.quadraticCurveTo(bx*.8,by*.9,bx+Math.cos(a+sw)*-2,by-2);g.stroke();
 g.fillStyle='#57c84d';g.save();g.translate(bx+Math.cos(a+sw)*-2,by-2);g.rotate(-a*.3+sw-1);g.beginPath();g.ellipse(0,-R*.28,R*.22,R*.42,0,0,TAU);g.fill();g.restore();
 if(outline){g.fillStyle='#fff';dot(g,0,0,R+2.2)}
 const gr=g.createRadialGradient(-R*.35,-R*.45,R*.1,0,0,R*1.05);gr.addColorStop(0,shade(col,.55));gr.addColorStop(.5,col);gr.addColorStop(1,shade(col,-.35));g.fillStyle=gr;dot(g,0,0,R);
 g.fillStyle='rgba(255,255,255,.55)';ell(g,-R*.35,-R*.5,R*.32,R*.18);
 const ex=Math.cos(a),ey=Math.sin(a),wide=mood==='fear'?1.25:1;
 for(const sd of[-1,1]){const qx=ex*R*.42-ey*sd*R*.36,qy=ey*R*.42+ex*sd*R*.36-R*.08;g.fillStyle='#fff';ell(g,qx,qy,R*.27*wide,R*.31*wide);g.fillStyle='#2b1d3a';dot(g,qx+ex*R*.1,qy+ey*R*.1,R*.14*(mood==='fear'?.8:1))}
 if(mood==='grin'){g.strokeStyle='#2b1d3a';g.lineWidth=1.3;g.beginPath();g.arc(ex*R*.55,ey*R*.55+R*.12,R*.22,a+.6,a+Math.PI-.6);g.stroke()}
 g.restore()}
function ribbon(g,rib,head,col,w,hot){
 if(rib.length<1)return;
 g.lineCap=g.lineJoin='round';g.beginPath();g.moveTo(px(rib[0].x),py(rib[0].y));for(let k=1;k<rib.length;k++)g.lineTo(px(rib[k].x),py(rib[k].y));if(head)g.lineTo(px(head.x),py(head.y));
 g.strokeStyle=hot?'rgba(255,60,60,.45)':col+'55';g.lineWidth=w*2.1;g.stroke();
 g.strokeStyle=hot?'#ff3b4e':col;g.lineWidth=w;g.stroke();
 g.strokeStyle='rgba(255,255,255,.7)';g.lineWidth=w*.3;g.stroke()}
const easeBack=u=>{const s=1.9;u-=1;return u*u*((s+1)*u+s)+1};

const TIPS={
 1:'Drag anywhere to steer. Leave your land, loop around and come back to claim everything inside.',
 2:'Rivals! Run over a rival\'s trail to cut them out. Keep your own trail short when they are near.',
 4:'Rocks block the way. Slide along them, or loop around them.',
 6:'Cut rivals now come back after a few seconds.',
 7:'Electric fence: touching the arena edge is now fatal.',
 10:'Speed pads give a short burst. Handy for closing a loop fast.',
 16:'The arena shrinks! The flashing edge closes in a few seconds after it turns red.'};
const TIPS_BIG={1:'Big arena: the view follows you and the corner map shows it all. Loop out and back to claim.'};
const WHY={cut:n=>`${n} ran over your trail`,self:()=>'You crossed your own trail',wall:()=>'You hit the electric fence',bump:n=>`Head-on crash with ${n} out in the open`,surround:n=>`${n} looped right around you`,wiped:n=>`${n} took all of your land`,edge:()=>'The closing edge caught you'};

const Turf={
 World,Brain,DIAL,SEEDS,SEEDS_BIG,seedFor,dims,
 bestLine(){const b=store.get('turfBest',0);return b?`Best ${b}%`:''},
 begin(arc){this.arc=arc||null;this.big=!arc&&!!(AP.big&&AP.big()); /* arcade rounds are always Small */
  this.lvk=this.big?(AP.lvKey?AP.lvKey('turf'):'turfLevelBig'):'turfLevel';
  this.level=arc?Math.min(20,1+(arc.round-1)*2):store.get(this.lvk,1);this.tries=0;this.setup()},
 setup(){
  const L=this.level,D=this.D=DIAL(L,!!this.arc,this.big);this.tries=(this.tries||0)+1;
  if(this.cvBig!==this.big){this.cv=this.gcv=this.mcv=null;this.cvBig=this.big} /* caches are sized to the arena */
  const W=this.W=new World(D,seedFor(L,this.big),(Math.random()*1e9)|0);
  W.A.forEach(A=>{if(!A.player)A.brain=new Brain(Object.assign({maxTrail:D.bot.venture[1]*3.4+6,huntTrail:6},D.bot),W.rng)});
  this.P=W.A[0];this.lives=D.lives;this.over=false;this.t=0;this.intro=1.3;this.joy=null;this.keys={};this.fx=new FX();this.fxT=new FX();this.fxS=new FX();
  this.anim=[];this.mask=new Uint8Array(N);this.dirty=true;this.shown=W.share(0);this.shake=0;this.banner=null;this.danger=0;this.dangerT=0;this.dead=null;this.pulse=0;this.lastS=-1;this.wasOut=false;this.warnSeen=-1;
  this.tip=(!this.arc&&((this.big&&TIPS_BIG[L])||TIPS[L]))||null;this.tipT=this.tip?9:0;this.camX=this.camY=0;if(this.big)this.cam(-1);
  hud('Turf Luck',(this.big?'Big · ':'')+'Level '+L+' · claim '+Math.round(D.target*100)+'%',this.clock());dock(null);
 },
 cam(dt){ /* Big: the view follows you, leaning the way you are heading */
  const P=this.P,d=this.dead&&!P.alive?this.dead:P,lx=P.alive?Math.cos(P.a)*34:0,ly=P.alive?Math.sin(P.a)*34:0;
  const tx=clamp(d.x*CS-VW/2+lx,-6,GW*CS-VW+6),ty=clamp(d.y*CS-VH/2+ly,-6,AH-VH+6),k=dt<0?1:Math.min(1,dt*3.5);
  this.camX+=(tx-this.camX)*k;this.camY+=(ty-this.camY)*k},
 clock(){const s=Math.max(0,Math.ceil(this.W.time));return`${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`},
 key(k,on){const m={ArrowLeft:'l',a:'l',A:'l',ArrowRight:'r',d:'r',D:'r',ArrowUp:'u',w:'u',W:'u',ArrowDown:'d',s:'d',S:'d'}[k];if(!m)return false;this.keys[m]=on;return true},
 down(p){if(!this.over)this.joy={sx:p.x,sy:p.y,x:p.x,y:p.y};if(this.tipT>1.5&&this.intro<=0)this.tipT=1.5},
 move(p){if(this.joy){const j=this.joy;j.x=p.x;j.y=p.y;const d=Math.hypot(j.x-j.sx,j.y-j.sy);if(d>46){j.sx=j.x-(j.x-j.sx)/d*46;j.sy=j.y-(j.y-j.sy)/d*46}}}, /* floating stick: the base trails the finger */
 up(){const j=this.joy;if(j&&!this.over&&this.intro<=0&&this.P.alive){const dx=j.x-j.sx,dy=j.y-j.sy;if(Math.hypot(dx,dy)>7)this.P.want=Math.atan2(dy,dx)}this.joy=null}, /* a quick flick still counts */
 update(dt){
  const W=this.W,P=this.P;this.t+=dt;this.pulse+=dt;
  if(this.shake>0)this.shake-=dt;if(this.banner&&(this.banner.t-=dt)<=0)this.banner=null;if(this.tipT>0&&this.intro<=0)this.tipT-=dt;
  this.fx.update(dt);this.fxT.update(dt);this.fxS.update(dt);if(this.big)this.cam(dt);
  for(const a of this.anim)a.t+=dt;
  if(this.anim.some(a=>a.t>a.end)){this.anim=this.anim.filter(a=>{if(a.t>a.end){if(a.k==='in')for(const c of a.cells)this.mask[c]=0;this.dirty=true;return false}return true})}
  this.shown+=(W.share(0)-this.shown)*Math.min(1,dt*5);
  if(this.over||dt<=0)return;
  if(this.intro>0){this.intro-=dt;return}
  /* input → wanted heading */
  let vx=0,vy=0;const k=this.keys;if(k.l)vx--;if(k.r)vx++;if(k.u)vy--;if(k.d)vy++;
  if(this.joy){const j=this.joy,dx=j.x-j.sx,dy=j.y-j.sy;if(Math.hypot(dx,dy)>7){vx=dx;vy=dy}}
  if(P.alive&&(vx||vy))P.want=Math.atan2(vy,vx);
  W.step(dt);
  this.events();
  /* danger: a rival close to your open trail */
  this.danger=0;this.threat=null;
  if(P.alive&&P.trail.length){for(const B of W.A){if(B===P||!B.alive)continue;let best=1e9,bc=null;
    for(const c of P.trail){const d=Math.hypot(B.x-c%GW-.5,B.y-((c/GW)|0)-.5);if(d<best){best=d;bc=c}}
    const lv=clamp(1-(best-1)/7,0,1);if(lv>this.danger){this.danger=lv;this.threat={B,c:bc}}}
   if(!this.wasOut)snd.leave();this.wasOut=true}else this.wasOut=false;
  if(this.danger>.15){this.dangerT-=dt*(1+this.danger*3);if(this.dangerT<=0){this.dangerT=.45;snd.warn()}}
  if(W.warn>=0&&Math.floor(W.t*4)!==Math.floor((W.t-dt)*4))snd.warn();
  if(this.big&&W.warn>=0&&this.warnSeen!==W.warn){this.warnSeen=W.warn;if(!this.banner||this.banner.t<.5)this.banner={txt:'EDGE CLOSING!',sub:'Get away from the flashing edge',c:'#ff4757',t:1.6}} /* Big: the edge may be off screen */
  const s=Math.ceil(W.time);if(s!==this.lastS){this.lastS=s;setPill(this.clock(),s<=10);if(s<=5&&s>0)sfx.tick()}
  if(W.share(0)>=this.D.target-1e-9){this.win();return}
  if(W.time<=0){W.time=0;this.lose('time')}
 },
 events(){
  const W=this.W,P=this.P;
  for(const e of W.ev){
   if(e.k==='cap'){const A=W.A[e.id],ox=e.x,oy=e.y;let far=0;
    for(const c of e.cells){const d=Math.hypot(c%GW+.5-ox,((c/GW)|0)+.5-oy);if(d>far)far=d;this.mask[c]=1}
    this.anim.push({k:'in',id:e.id,cells:e.cells,ox,oy,t:0,end:Math.min(.9,far*.016)+.35,col:A.col});this.dirty=true;
    if(e.id===0){const pct=Math.round(e.cells.length/W.live*1000)/10;snd.claim(e.cells.length);this.fx.ring(px(ox),py(oy),CS*3,'#fff');this.fx.ring(px(ox),py(oy),CS*6,PAL[0].c);
     let sx=0,sy=0;for(const c of e.cells){sx+=c%GW+.5;sy+=((c/GW)|0)+.5}const n=Math.max(1,e.cells.length);
     if(e.cells.length)this.fxT.text(px(sx/n),py(sy/n),'+'+pct+'%','#fff',pct>=5?26:20,1.1);
     if(pct>=8){this.banner={txt:pct>=15?'HUGE CLAIM!':'BIG CLAIM!',c:'#ffd23f',t:1.1}}}
    else if(e.cells.length>8)sfx.pop(2)}
   else if(e.k==='kill'){const A=W.A[e.id];this.pop(e);
    if(e.id===0){this.dead={why:e.why,by:e.by,x:e.x,y:e.y};this.lives--;snd.hurt();this.shake=.45;
     const msg=WHY[e.why](e.by>=0?W.A[e.by].name:'');
     if(this.lives>0){this.banner={txt:'OUCH!',sub:msg+' · '+this.lives+(this.lives>1?' lives':' life')+' left',c:'#ff4757',t:2};P.resp=1.6}
     else{this.lose(e.why,msg);return}}
    else{snd.cut();this.shake=Math.max(this.shake,e.by===0?.3:.12);if(e.by===0){this.banner={txt:'CUT!',sub:`${A.name} is out`+(this.D.respawn?` for ${Math.round(this.D.respawn)}s`:''),c:'#ffd23f',t:1.4};this.fxT.text(px(e.x),py(e.y)-16,'CUT!','#ffd23f',26,1)}}}
   else if(e.k==='fade'){this.anim.push({k:'out',cells:e.cells,ox:W.A[e.id].x,oy:W.A[e.id].y,t:0,end:.6,col:W.A[e.id].col})}
   else if(e.k==='grow'){for(const c of e.cells)this.mask[c]=1;this.anim.push({k:'in',id:e.id,cells:e.cells,ox:W.A[e.id].sx,oy:W.A[e.id].sy,t:0,end:.5,col:W.A[e.id].col});this.dirty=true;this.fx.ring(px(W.A[e.id].sx),py(W.A[e.id].sy),CS*4,W.A[e.id].col)}
   else if(e.k==='respawn'){this.fx.ring(px(e.x),py(e.y),CS*3,'#fff');if(e.id===0){this.dead=null;if(this.joy){this.joy.sx=this.joy.x;this.joy.sy=this.joy.y}sfx.go()}}
   else if(e.k==='shrink'){this.dirty=true;this.shake=.25;sfx.vroom()}
   else if(e.k==='boost'&&e.id===0)snd.boost();
  }
  W.ev.length=0},
 pop(e){const x=px(e.x),y=py(e.y),cols=[e.col,'#fff',shade(e.col,.4)];
  this.fx.burst(x,y,cols,26,230);this.fx.ring(x,y,22,'#fff');this.fx.ring(x,y,38,e.col);
  for(let k=0;k<e.rib.length;k+=2)this.fx.puff(px(e.rib[k].x),py(e.rib[k].y),e.col,1,26,4)},
 win(){const W=this.W;this.over=true;this.joy=null;sfx.win();this.fxS.confetti();const pct=Math.round(W.share(0)*100);
  store.set('turfBest',Math.max(pct,store.get('turfBest',0)));
  if(this.arc){AP.arcade.end(true,clamp(60+Math.round(W.time*3),60,200));return}
  const fr=W.time/this.D.time,stars=fr>.4?3:fr>.18?2:1;this.level++;store.set(this.lvk,this.level);
  setTimeout(()=>{if(AP.getScene()===this)modal({title:'Turf claimed!',stars,text:`You hold ${pct}% of the arena with ${Math.ceil(W.time)} seconds to spare.`,btns:[{t:'Next level',p:1,f:()=>this.setup()},{t:'Menu',f:()=>location.hash=''}]})},650)},
 lose(why,msg){const W=this.W;this.over=true;this.joy=null;sfx.lose();
  if(this.arc){AP.arcade.end(false);return}
  const pct=Math.round(W.share(0)*100),goal=Math.round(this.D.target*100);
  const title=why==='time'?"Time's up":'Caught!',text=why==='time'?`You reached ${pct}% of the ${goal}% you needed.`:`${msg}. You had ${pct}% of ${goal}%.`;
  this.banner={txt:why==='time'?"TIME'S UP":'CAUGHT!',sub:why==='time'?`${pct}% of ${goal}%`:msg,c:'#ff4757',t:9};
  setTimeout(()=>{if(AP.getScene()===this)modal({title,text,btns:[{t:'Try again',p:1,f:()=>this.setup()},{t:'Menu',f:()=>location.hash=''}]})},why==='time'?500:1100)},

 /* ---- drawing ---- */
 bake(){
  const W=this.W,S=this.big?2:2.4;if(!this.cv){this.cv=document.createElement('canvas');this.cv.width=Math.ceil(GW*CS*S);this.cv.height=Math.ceil((AH+4)*S)}
  const g=this.cv.getContext('2d');g.setTransform(S,0,0,S,0,0);g.clearRect(0,0,GW*CS,AH+4);
  for(let id=0;id<W.A.length;id++){const col=W.A[id].col;
   g.save();g.translate(0,2.6);cellPath(g,W.own,id,this.mask,0,0,CS);g.fillStyle=shade(col,-.28);g.fill();g.restore();
   cellPath(g,W.own,id,this.mask,0,0,CS);g.fillStyle=shade(col,id?.42:.36);g.fill();
   g.save();g.clip();g.strokeStyle='rgba(255,255,255,.16)';g.lineWidth=3;for(let x=-AH;x<GW*CS;x+=11){g.beginPath();g.moveTo(x,0);g.lineTo(x+AH,AH);g.stroke()}g.restore();
   g.fillStyle='rgba(255,255,255,.5)';
   for(let c=0;c<N;c++){if(W.own[c]!==id||this.mask[c])continue;const j=(c/GW)|0;if(j>0&&W.own[c-GW]===id)continue;const i=c%GW;g.fillRect(i*CS+1.5,j*CS+.6,CS-2.6,1.3)}}
  if(this.big){const m=this.mcv||(this.mcv=document.createElement('canvas'));m.width=GW;m.height=GH;const q=m.getContext('2d');
   q.fillStyle='#fbf3df';q.fillRect(0,0,GW,GH);
   for(let c=0;c<N;c++){const b=W.block[c];if(b){q.fillStyle=b===1?'#9d95ae':'#3b3552';q.fillRect(c%GW,(c/GW)|0,1,1)}}
   for(let id=0;id<W.A.length;id++){q.fillStyle=shade(W.A[id].col,id?.2:.1);for(let c=0;c<N;c++)if(W.own[c]===id)q.fillRect(c%GW,(c/GW)|0,1,1)}}
  this.dirty=false},
 minimap(g){ /* Big: the whole field in the corner, with trails, critters and your view */
  const W=this.W,P=this.P,s=1.05,mw=GW*s,mh=GH*s,mx=OX+VW-mw-8,my=OY+8,sx=px(P.x)-this.camX,sy=py(P.y)-this.camY;
  g.save();g.globalAlpha=sx>mx-26&&sy<my+mh+26?.3:.92;
  g.fillStyle='rgba(43,29,58,.6)';rr(g,mx-3,my-3,mw+6,mh+6,6);g.fill();
  if(this.mcv){g.imageSmoothingEnabled=false;g.drawImage(this.mcv,mx,my,mw,mh);g.imageSmoothingEnabled=true}
  for(const A of W.A){if(!A.alive)continue;g.fillStyle=A.col;for(const c of A.trail)g.fillRect(mx+(c%GW)*s,my+((c/GW)|0)*s,s,s)}
  if(W.warn>=0&&Math.sin(this.t*14)>0){g.strokeStyle='#ff3b4e';g.lineWidth=2;g.strokeRect(mx+W.warn*s,my+W.warn*s,(GW-2*W.warn)*s,(GH-2*W.warn)*s)}
  for(const A of W.A){if(!A.alive)continue;if(A.player){g.fillStyle='#fff';dot(g,mx+A.x*s,my+A.y*s,3.6)}g.fillStyle=A.col;dot(g,mx+A.x*s,my+A.y*s,A.player?2.6:2.3)}
  g.strokeStyle='rgba(255,255,255,.85)';g.lineWidth=1;g.strokeRect(mx+this.camX/CS*s,my+this.camY/CS*s,VW/CS*s,VH/CS*s);
  g.restore()},
 ground(g){
  if(!this.gcv){const S=this.big?2:2.4,c=this.gcv=document.createElement('canvas');c.width=Math.ceil(GW*CS*S);c.height=Math.ceil(AH*S);const q=c.getContext('2d');q.scale(S,S);
   q.fillStyle='#fbf3df';q.fillRect(0,0,GW*CS,AH);q.fillStyle='#f3e8cd';for(let j=0;j<GH;j+=2)for(let i=0;i<GW;i+=2)if(((i+j)/2)%2)q.fillRect(i*CS,j*CS,CS*2,CS*2);
   q.fillStyle='rgba(160,130,80,.13)';for(let j=1;j<GH;j++)for(let i=1;i<GW;i++)if((i*7+j*13)%5===0)dot(q,i*CS,j*CS,.9)}
  g.drawImage(this.gcv,OX,OY,GW*CS,AH)},
 draw(g){
  const W=this.W,P=this.P,t=this.t;if(this.dirty)this.bake();
  const bg=g.createLinearGradient(0,0,0,LH);bg.addColorStop(0,'#c6f1e1');bg.addColorStop(1,'#7fd3b8');g.fillStyle=bg;g.fillRect(0,0,LW,LH);
  g.save();if(this.shake>0)g.translate((Math.random()-.5)*this.shake*16,(Math.random()-.5)*this.shake*16);
  const big=this.big,cx=big?this.camX:0,cy=big?this.camY:0;
  if(big){g.fillStyle='#2e5b4c';rr(g,OX-6,OY-6,VW+12,VH+12,14);g.fill();g.save();rr(g,OX-3,OY-3,VW+6,VH+6,11);g.clip();g.translate(-cx,-cy)}
  /* arena frame */
  const fence=this.D.walls;g.fillStyle='rgba(30,60,50,.25)';rr(g,OX-6,OY-4,GW*CS+12,AH+14,14);g.fill();
  g.fillStyle=fence?'#3b3552':'#5db36a';rr(g,OX-6,OY-6,GW*CS+12,AH+12,14);g.fill();
  this.ground(g);
  if(fence){g.save();g.strokeStyle=`rgba(120,220,255,${.55+.3*Math.sin(t*12)})`;g.lineWidth=2.2;g.setLineDash([5,4]);g.lineDashOffset=-t*30;g.strokeRect(OX-2.5,OY-2.5,GW*CS+5,AH+5);g.restore()}
  /* rocks, pads, closed edge */
  for(let c=0;c<N;c++){if(W.block[c]!==2)continue;const i=c%GW,j=(c/GW)|0;g.fillStyle=(i+j)%2?'#3b3552':'#433c5c';g.fillRect(OX+i*CS-.2,OY+j*CS-.2,CS+.4,CS+.4)}
  if(W.D.rocks){g.save();g.translate(OX,OY+3);cellPath(g,W.block,1,null,0,0,CS);g.fillStyle='#6a6380';g.fill();g.restore();
   g.save();g.translate(OX,OY);cellPath(g,W.block,1,null,0,0,CS);const rg=g.createLinearGradient(0,0,0,AH);rg.addColorStop(0,'#c3bccf');rg.addColorStop(1,'#9d95ae');g.fillStyle=rg;g.fill();
   g.fillStyle='rgba(255,255,255,.35)';for(let c=0;c<N;c++){if(W.block[c]!==1||(c%GW*5+((c/GW)|0)*3)%4)continue;dot(g,(c%GW+.4)*CS,(((c/GW)|0)+.35)*CS,1.4)}g.restore()}
  for(const[i,j]of W.pads){const x=OX+i*CS,y=OY+j*CS,s=CS*2,pu=.5+.5*Math.sin(t*6);
   g.fillStyle=`rgba(255,190,40,${.25+pu*.25})`;rr(g,x-3,y-3,s+6,s+6,7);g.fill();g.fillStyle='#ffb21c';rr(g,x,y,s,s,5);g.fill();g.fillStyle='#ffd84d';rr(g,x+1.5,y+1.5,s-3,s-5,4);g.fill();
   g.strokeStyle='#c46a00';g.lineWidth=2;g.lineCap=g.lineJoin='round';const o=(t*1.6)%1*4;
   for(let k=0;k<2;k++){const cx=x+5+k*5+o;if(cx>x+s-3)continue;g.beginPath();g.moveTo(cx-2,y+4.5);g.lineTo(cx+1.5,y+s/2);g.lineTo(cx-2,y+s-4.5);g.stroke()}}
  if(W.warn>=0){g.save();g.globalAlpha=.35+.3*Math.sin(t*14);g.fillStyle='#ff3b4e';const r=W.warn;
   g.fillRect(OX+r*CS,OY+r*CS,(GW-2*r)*CS,CS);g.fillRect(OX+r*CS,OY+(GH-1-r)*CS,(GW-2*r)*CS,CS);g.fillRect(OX+r*CS,OY+r*CS,CS,(GH-2*r)*CS);g.fillRect(OX+(GW-1-r)*CS,OY+r*CS,CS,(GH-2*r)*CS);g.restore()}
  /* land */
  g.drawImage(this.cv,OX,OY,GW*CS,AH+4);
  for(const a of this.anim){
   if(a.k==='in'){const base=shade(a.col,a.id?.42:.36),side=shade(a.col,-.28);
    for(const c of a.cells){const i=c%GW,j=(c/GW)|0,d=Math.hypot(i+.5-a.ox,j+.5-a.oy)*.016,u=clamp((a.t-d)/.3,0,1);if(u<=0)continue;const s=CS*easeBack(u),x=OX+(i+.5)*CS,y=OY+(j+.5)*CS;
     g.fillStyle=side;g.fillRect(x-s/2,y-s/2+2.6*u,s+.3,s+.3);g.fillStyle=u<1?shade(a.col,.62):base;g.fillRect(x-s/2,y-s/2,s+.3,s+.3)}}
   else{const u=a.t/a.end;g.globalAlpha=1-u;g.fillStyle=shade(a.col,.42);const s=CS*(1-u*.6);for(const c of a.cells){const x=OX+(c%GW+.5)*CS,y=OY+(((c/GW)|0)+.5)*CS;g.fillRect(x-s/2,y-s/2,s,s)}g.globalAlpha=1}}
  /* capture ripples: a bright wavefront sweeping over the newly claimed land */
  for(const a of this.anim){if(a.k!=='in'||a.id!==0)continue;const r=(a.t/.016)*CS;g.save();g.globalAlpha=clamp(1-a.t/a.end,0,1)*.8;g.strokeStyle='#fff';g.lineWidth=3;g.beginPath();g.arc(px(a.ox),py(a.oy),r,0,TAU);g.stroke();g.restore()}
  /* trails */
  const hot=this.danger>.15&&Math.sin(this.pulse*(10+this.danger*14))>0;
  for(const A of W.A)if(A.alive&&A.trail.length)ribbon(g,A.rib,A,A.col,A.player?4.6:3.8,A.player&&hot);
  /* danger line from the rival to the bit of trail it threatens, and a dotted way home */
  if(this.threat&&this.danger>.15){const B=this.threat.B,c=this.threat.c,tx=px(c%GW+.5),ty=py(((c/GW)|0)+.5);
   g.save();g.globalAlpha=.4+this.danger*.5;g.strokeStyle='#ff3b4e';g.lineWidth=2.5;g.setLineDash([4,4]);g.lineDashOffset=-t*40;g.beginPath();g.moveTo(px(B.x),py(B.y));g.lineTo(tx,ty);g.stroke();g.restore();
   g.fillStyle='#ff3b4e';dot(g,tx,ty,3+this.danger*3);
   const bx=px(B.x),by=py(B.y)-20,sc=1+Math.sin(t*16)*.1;g.fillStyle='#ff3b4e';dot(g,bx,by,8*sc);label(g,'!',bx,by+1,13,'#fff','#ff3b4e',0);
   if(P.alive){let hb=null,hd=1e9;const pc=P.cell,pi=pc%GW,pj=(pc/GW)|0;for(let j=Math.max(0,pj-14);j<Math.min(GH,pj+15);j++)for(let i=Math.max(0,pi-14);i<Math.min(GW,pi+15);i++){const cc=j*GW+i;if(W.own[cc]!==0)continue;const d=Math.hypot(i-pi,j-pj);if(d<hd){hd=d;hb=cc}}
    if(hb!=null){g.save();g.globalAlpha=.75;g.strokeStyle='#fff';g.lineWidth=2.5;g.setLineDash([2,5]);g.lineCap='round';g.beginPath();g.moveTo(px(P.x),py(P.y));g.lineTo(px(hb%GW+.5),py(((hb/GW)|0)+.5));g.stroke();g.restore()}}}
  /* critters */
  for(const A of W.A){if(!A.alive)continue;const mood=A.player&&this.danger>.4?'fear':A.kills?'grin':'';
   if(A.shield>0&&Math.floor(A.shield*10)%2)continue;
   sprout(g,px(A.x),py(A.y),A.a,A.col,A.player?11:10,t+A.id,mood,A.player);
   if(A.boost>0){g.strokeStyle='rgba(255,210,63,.8)';g.lineWidth=2;g.beginPath();g.arc(px(A.x),py(A.y),13,0,TAU);g.stroke()}}
  /* the fence glows where you are heading into it */
  if((this.D.walls||W.ring)&&P.alive){const r=W.ring,ex=[[P.x-r,Math.cos(P.a)<-.3,0],[GW-r-P.x,Math.cos(P.a)>.3,1],[P.y-r,Math.sin(P.a)<-.3,2],[GH-r-P.y,Math.sin(P.a)>.3,3]];
   for(const[d,toward,k]of ex){if(!toward||d>3.5)continue;const a=(1-d/3.5)*(.6+.4*Math.sin(t*18));g.save();g.globalAlpha=a;g.strokeStyle='#ff3b4e';g.lineWidth=5;g.lineCap='round';g.beginPath();
    if(k<2){const x=k?OX+(GW-r)*CS+1:OX+r*CS-1;g.moveTo(x,py(P.y)-50);g.lineTo(x,py(P.y)+50)}else{const y=k>2?OY+(GH-r)*CS+1:OY+r*CS-1;g.moveTo(px(P.x)-50,y);g.lineTo(px(P.x)+50,y)}g.stroke();g.restore()}}
  if(this.intro>0||this.t<3){const a=this.intro>0?1:clamp(3-this.t,0,1);g.globalAlpha=a;label(g,'YOU',px(P.x),py(P.y)-22,13,'#fff',PAL[0].c,4);g.globalAlpha=1}
  if(this.dead&&!P.alive){const x=px(this.dead.x),y=py(this.dead.y);g.strokeStyle='#ff3b4e';g.lineWidth=3;g.beginPath();g.arc(x,y,14+Math.sin(t*10)*2,0,TAU);g.stroke();g.lineWidth=3;g.beginPath();g.moveTo(x-6,y-6);g.lineTo(x+6,y+6);g.moveTo(x+6,y-6);g.lineTo(x-6,y+6);g.stroke()}
  this.fx.draw(g);
  if(big){g.restore();g.strokeStyle='rgba(20,50,40,.55)';g.lineWidth=3;rr(g,OX-4.5,OY-4.5,VW+9,VH+9,12);g.stroke();this.minimap(g)}
  g.restore();
  this.drawUI(g);
  if(big){g.save();g.translate(-cx,-cy);this.fxT.draw(g);g.restore()}else this.fxT.draw(g);
  this.fxS.draw(g)},
 drawUI(g){
  const W=this.W,D=this.D,t=this.t;
  /* the meter: your share racing toward the goal flag */
  g.fillStyle='rgba(255,255,255,.92)';rr(g,10,58,LW-20,58,16);g.fill();
  const bx=86,bw=LW-20-86-14,by=72,bh=18,goal=D.target,sh=this.shown,full=Math.max(goal*1.25,.01);
  label(g,Math.round(sh*100)+'%',48,82,27,PAL[0].c,'#fff',0);label(g,'claimed',48,102,11,'#5b4818','#fff',0);
  g.fillStyle='#ece3cf';rr(g,bx,by,bw,bh,9);g.fill();
  const fw=bw*clamp(sh/full,0,1);if(fw>2){const gr=g.createLinearGradient(0,by,0,by+bh);gr.addColorStop(0,'#6fb4ff');gr.addColorStop(1,'#1e6fdc');g.fillStyle=gr;rr(g,bx,by,Math.max(fw,bh),bh,9);g.fill();g.fillStyle='rgba(255,255,255,.4)';rr(g,bx+4,by+3,Math.max(fw-8,4),4,2);g.fill()}
  const gx=bx+bw*goal/full;g.strokeStyle='#2b1d3a';g.lineWidth=2;g.beginPath();g.moveTo(gx,by-4);g.lineTo(gx,by+bh+3);g.stroke();
  g.fillStyle=sh>=goal?'#2ed573':'#ff4f6d';g.beginPath();g.moveTo(gx,by-5);g.lineTo(gx+11,by-1);g.lineTo(gx,by+3);g.closePath();g.fill();
  label(g,'Goal '+Math.round(goal*100)+'%',Math.min(gx,bx+bw-28),by+bh+11,11,'#2b1d3a','#fff',0);
  /* lives and rivals */
  for(let k=0;k<D.lives;k++){const x=bx+6+k*15,y=by+bh+11,on=k<this.lives;g.fillStyle=on?'#ff4757':'#d8cfbc';g.beginPath();g.moveTo(x,y+5);g.bezierCurveTo(x-9,y-1,x-4,y-8,x,y-3);g.bezierCurveTo(x+4,y-8,x+9,y-1,x,y+5);g.fill()}
  let rx=bx+bw-(D.lives?0:0);const rv=W.A.filter(a=>!a.player);let ox=bx+D.lives*15+10;
  for(const A of rv){const s=Math.round(W.share(A.id)*100);g.globalAlpha=A.alive?1:.35;g.fillStyle=A.col;dot(g,ox+5,by+bh+11,5);g.globalAlpha=1;label(g,A.alive?s+'%':A.resp>0?Math.ceil(A.resp)+'s':'out',ox+21,by+bh+11,10,'#2b1d3a','#fff',0);ox+=36;if(ox>gx-50)break}
  /* banner */
  const b=this.banner;if(b){const a=clamp(b.t*3,0,1),s=1+Math.max(0,b.t-(b.t>8?8.7:1.1))*.5;g.globalAlpha=a;label(g,b.txt,LW/2,OY+VH*.42,40*s,b.c,'#2b1d3a',6);if(b.sub){g.fillStyle='rgba(43,29,58,.82)';g.font='800 14px Nunito,sans-serif';const w=Math.min(LW-30,g.measureText(b.sub).width+28);rr(g,LW/2-w/2,OY+VH*.42+26,w,28,14);g.fill();label(g,b.sub,LW/2,OY+VH*.42+40,13.5,'#fff','',0)}g.globalAlpha=1}
  if(this.intro>0&&!this.over){const u=1-this.intro/1.3;g.globalAlpha=clamp(this.intro*3,0,1);label(g,'Claim '+Math.round(D.target*100)+'%!',LW/2,OY+VH*.36,38*(1+(1-Math.min(1,u*4))*.4),'#fff','#2b1d3a',6);label(g,D.rivals+(D.rivals>1?' rivals':' rival')+' · '+(this.big?Math.floor(D.time/60)+' min'+(D.time%60?' '+D.time%60+' s':''):Math.round(D.time)+' seconds'),LW/2,OY+VH*.36+34,16,'#fff','#2b1d3a',4);g.globalAlpha=1}
  /* tip band */
  const tip=this.tipT>0?this.tip:null,ty=OY+VH+12;
  if(tip){g.globalAlpha=clamp(this.tipT,0,1);g.fillStyle='rgba(43,29,58,.88)';rr(g,12,ty,LW-24,54,14);g.fill();g.fillStyle='#fff';g.font='800 13.5px Nunito,sans-serif';g.textAlign='left';g.textBaseline='middle';
   const words=tip.split(' ');let line='',ly=ty+18,lines=[];for(const w of words){const tt=line?line+' '+w:w;if(g.measureText(tt).width>LW-56){lines.push(line);line=w}else line=tt}lines.push(line);if(lines.length===1)ly=ty+27;
   lines.slice(0,2).forEach((l,i)=>g.fillText(l,26,ly+i*18));g.globalAlpha=1}
  else if(!this.over){g.globalAlpha=.6;label(g,this.P.trail.length?'Get back to your land to claim!':'Drag anywhere to steer',LW/2,ty+26,14,'#1f4d40','',0);g.globalAlpha=1}
  /* floating stick */
  const j=this.joy;if(j){g.fillStyle='rgba(255,255,255,.18)';dot(g,j.sx,j.sy,40);g.strokeStyle='rgba(255,255,255,.75)';g.lineWidth=3;g.beginPath();g.arc(j.sx,j.sy,40,0,TAU);g.stroke();g.fillStyle='rgba(255,255,255,.85)';dot(g,j.x,j.y,17)}
 },
 art(g,t){
  g.save();g.beginPath();g.rect(0,0,320,180);g.clip();
  g.fillStyle='#fbf3df';g.fillRect(0,0,320,180);g.fillStyle='#f3e8cd';for(let j=0;j<180;j+=20)for(let i=0;i<320;i+=20)if(((i+j)/20)%2)g.fillRect(i,j,20,20);
  const land=(x,y,w,h,c)=>{g.fillStyle=shade(c,-.28);rr(g,x,y+3,w,h,8);g.fill();g.fillStyle=shade(c,.4);rr(g,x,y,w,h,8);g.fill();g.fillStyle='rgba(255,255,255,.45)';rr(g,x+5,y+1.5,w-10,2.4,1.2);g.fill()};
  land(206,22,84,58,PAL[1].c);land(232,74,60,40,PAL[1].c);land(16,112,70,52,PAL[2].c);
  /* the blue loop: out along a rectangle, then the inside floods */
  const T=6,u=(t%T)/T,bx=96,by=96,bw=40,bh=40;land(bx,by,bw,bh,PAL[0].c);
  const L1=70,L2=90,L3=70,L4=34,per=L1+L2+L3+L4,pts=[[bx+bw/2,by],[bx+bw/2,by-L1],[bx+bw/2+L2,by-L1],[bx+bw/2+L2,by-L1+L3],[bx+bw/2+L2-L4,by-L1+L3]];
  const pos=Math.min(1,u/.62)*per;let acc=0,head=pts[0],path=[pts[0]];
  for(let k=1;k<pts.length;k++){const a=pts[k-1],b=pts[k],l=Math.hypot(b[0]-a[0],b[1]-a[1]);if(acc+l>=pos){const f=(pos-acc)/l;head=[a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f];path.push(head);break}acc+=l;path.push(b);head=b}
  if(u>.62){const f=clamp((u-.62)/.12,0,1),e=easeBack(f);const cx=bx+bw/2+L2/2,cy=by-L1/2+2,w=(L2+8)*e,h=(L1+10)*e;land(cx-w/2,cy-h/2,w,h,PAL[0].c);land(bx,by,bw,bh,PAL[0].c);
   g.globalAlpha=clamp(1-(u-.62)/.25,0,1);g.strokeStyle='#fff';g.lineWidth=3;g.beginPath();g.arc(head[0],head[1],(u-.62)*500,0,TAU);g.stroke();g.globalAlpha=1;
   if(u<.95){g.globalAlpha=clamp((.95-u)*6,0,1);label(g,'+12%',cx,cy-6,24,'#fff','#2b1d3a',5);g.globalAlpha=1}}
  else if(path.length>1){g.lineCap=g.lineJoin='round';g.beginPath();g.moveTo(path[0][0],path[0][1]);for(const p of path)g.lineTo(p[0],p[1]);g.strokeStyle='rgba(46,134,255,.35)';g.lineWidth=11;g.stroke();g.strokeStyle=PAL[0].c;g.lineWidth=5;g.stroke();g.strokeStyle='rgba(255,255,255,.7)';g.lineWidth=1.6;g.stroke()}
  let ha=-Math.PI/2;if(path.length>1&&u<=.62){const a=path[path.length-2];ha=Math.atan2(head[1]-a[1],head[0]-a[0])}
  /* a red rival trailing out of its land */
  const rx=230+Math.sin(t*1.3)*26,ry=128+Math.cos(t*1.1)*14;
  g.lineCap='round';g.strokeStyle='rgba(255,71,87,.35)';g.lineWidth=9;g.beginPath();g.moveTo(262,112);g.quadraticCurveTo(250,140,rx,ry);g.stroke();g.strokeStyle=PAL[1].c;g.lineWidth=4;g.stroke();
  sprout(g,rx,ry,Math.atan2(Math.cos(t*1.3)*.5,-Math.sin(t*1.1)),PAL[1].c,10,t,'',false);
  sprout(g,56,128+Math.sin(t*2)*4,0,PAL[2].c,10,t+2,'',false);
  sprout(g,head[0],head[1],u>.62?Math.PI/2:ha,PAL[0].c,12,t,u>.62&&u<.9?'grin':'',true);
  g.restore()}
};
AP.register('turf',Turf,{title:'Turf Luck',blurb:'Drag to steer a little sprout out of its patch, draw a loop and close it to claim everything inside. Cut through rival trails to knock them out, and keep your own short when they come close.',big:true});
})();
