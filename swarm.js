'use strict';
/* Swarm Front: drag links between round bases; troops stream along them to reinforce, attack and capture. */
(()=>{
const AP=window.AP;
const{LW,LH,TAU,rand,clamp,lerp,store,shade,rr,dot,ell,label,sprite,blit,sfx,FX,modal,hud,setSub,setPill,dock}=AP;
function rng(seed){let a=seed>>>0;return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}

/* ---------- rules ---------- */
let V=62,RATE=1.9,TOW_R=82,TOW_CD=.6;
/* base sizes: radius, growth cap, troops per second, outgoing links */
const SZ=[{r:21,cap:25,gr:.6,L:1},{r:27,cap:42,gr:.9,L:2},{r:33,cap:64,gr:1.2,L:3}];
const K_FAST=1,K_ARM=2,K_TOW=3;
function segDist(ax,ay,bx,by,cx,cy,dx,dy){
 const cr=(px,py,qx,qy,rx,ry)=>(qx-px)*(ry-py)-(qy-py)*(rx-px);
 const d1=cr(ax,ay,bx,by,cx,cy),d2=cr(ax,ay,bx,by,dx,dy),d3=cr(cx,cy,dx,dy,ax,ay),d4=cr(cx,cy,dx,dy,bx,by);
 if(((d1>0)!==(d2>0))&&((d3>0)!==(d4>0)))return 0;
 const pd=(px,py,x1,y1,x2,y2)=>{const vx=x2-x1,vy=y2-y1,l=vx*vx+vy*vy||1;const u=clamp(((px-x1)*vx+(py-y1)*vy)/l,0,1);return Math.hypot(px-x1-vx*u,py-y1-vy*u)};
 return Math.min(pd(ax,ay,cx,cy,dx,dy),pd(bx,by,cx,cy,dx,dy),pd(cx,cy,ax,ay,bx,by),pd(dx,dy,ax,ay,bx,by))}
const WALL_HALF=9;

class Sim{
 /* lv = {b:[[x,y,size,owner,troops,kind]], w:[[x1,y1,x2,y2]]}; owner 0 = neutral, 1 = player, 2..4 = rivals */
 constructor(lv,seed,ev,goal){
  this.R=rng(seed);this.ev=ev||(()=>{});this.t=0;this.over=0;this.goal=goal||'all';
  this.bases=lv.b.map((a,i)=>{const s=SZ[a[2]],k=a[5]||0;return{i,x:a[0],y:a[1],sz:a[2],own:a[3],n:a[4],kind:k,r:s.r,cap:s.cap,gr:s.gr*(k===K_FAST?2:1),maxL:s.L,hitT:0,cd:.3,aim:-Math.PI/2,hitBy:0,lastOut:0}});
  this.walls=(lv.w||[]).map(w=>w.slice());this.links=[];this.lid=0;this.ai=[];
  const B=this.bases,n=B.length;this.blk=[];this.dist=[];
  for(let i=0;i<n;i++){this.blk.push([]);this.dist.push([]);for(let j=0;j<n;j++){const a=B[i],b=B[j];this.dist[i][j]=Math.hypot(a.x-b.x,a.y-b.y);
   this.blk[i][j]=i!==j&&this.walls.some(w=>segDist(a.x,a.y,b.x,b.y,w[0],w[1],w[2],w[3])<WALL_HALF)}}
  this.lost=null;this.caps=[0,0,0,0,0];
 }
 alive(f){return this.bases.some(b=>b.own===f)}
 outLinks(i){return this.links.filter(l=>!l.dead&&l.a===i)}
 /* make a link; returns a reason string */
 link(a,b,own){const A=this.bases[a],Bb=this.bases[b];
  if(a===b)return'self';if(A.own!==own)return'notmine';if(this.blk[a][b])return'blocked';
  if(this.links.some(l=>!l.dead&&l.a===a&&l.b===b))return'same';
  const rev=this.links.find(l=>!l.dead&&l.a===b&&l.b===a&&l.own===own);if(rev)this.cut(rev,'redirect');
  const o=this.outLinks(a);let rep=null;if(o.length>=A.maxL){rep=o[0];this.cut(rep,'replace')}
  const d=this.dist[a][b],L=Math.max(4,d-A.r-Bb.r),ux=(Bb.x-A.x)/d,uy=(Bb.y-A.y)/d;
  const l={id:++this.lid,a,b,own,L,ux,uy,x0:A.x+ux*A.r,y0:A.y+uy*A.r,acc:.6,u:[],dead:false,born:this.t,deadT:0};
  this.links.push(l);this.ev('link',l,rep);return'ok'}
 cut(l,why){if(l.dead)return;l.dead=true;l.deadT=this.t;this.ev('cut',l,why)}
 /* troops on the way to each base, by owner */
 incoming(){const n=this.bases.length,inc=[];for(let i=0;i<n;i++)inc.push([0,0,0,0,0]);
  for(const l of this.links)inc[l.b][l.own]+=l.u.length;return inc}
 upos(l,s){return[l.x0+l.ux*s,l.y0+l.uy*s]}
 step(dt){if(this.over||!(dt>0))return;this.t+=dt;const B=this.bases;
  for(const a of this.ai)a.tick(this);
  for(const b of B){b.hitT=Math.max(0,b.hitT-dt);if(b.own&&b.n<b.cap)b.n=Math.min(b.cap,b.n+b.gr*dt)}
  /* emit */
  for(const l of this.links){if(l.dead)continue;const A=B[l.a];if(A.own!==l.own){this.cut(l,'lost');continue}
   l.acc+=RATE*dt;if(l.acc>1.5)l.acc=1.5;
   while(l.acc>=1&&A.n>=1){l.acc-=1;A.n-=1;A.lastOut=this.t;const last=l.u.length?l.u[l.u.length-1]:1e9;l.u.push(Math.min(0,last-V/RATE*.7))}
   if(A.n<1&&l.acc>1)l.acc=1}
  /* march */
  const step=V*dt;
  for(const l of this.links){const u=l.u;for(let k=0;k<u.length;k++)u[k]+=step;
   while(u.length&&u[0]>=l.L){u.shift();this.arrive(l)}}
  /* head-on clashes on opposite links */
  for(let i=0;i<this.links.length;i++){const p=this.links[i];if(!p.u.length)continue;
   for(let j=i+1;j<this.links.length;j++){const q=this.links[j];if(q.a!==p.b||q.b!==p.a||q.own===p.own)continue;
    while(p.u.length&&q.u.length&&p.u[0]+q.u[0]>=p.L){const s=p.u.shift();q.u.shift();const[x,y]=this.upos(p,Math.min(s,p.L));this.ev('clash',x,y,p.own,q.own)}}}
  /* cannon bases */
  for(const b of B){if(b.kind!==K_TOW||!b.own)continue;b.cd-=dt;if(b.cd>0)continue;let best=null,bk=0,bd=TOW_R*TOW_R;
   for(const l of this.links){if(l.own===b.own||!l.u.length)continue;for(let k=0;k<l.u.length;k++){const s=l.u[k];if(s<0)continue;const x=l.x0+l.ux*s-b.x,y=l.y0+l.uy*s-b.y,d=x*x+y*y;if(d<bd){bd=d;best=l;bk=k}}}
   if(best){const[x,y]=this.upos(best,best.u[bk]);best.u.splice(bk,1);b.cd=TOW_CD;b.aim=Math.atan2(y-b.y,x-b.x);this.ev('shot',b,x,y,best.own)}else b.cd=.1}
  this.links=this.links.filter(l=>!l.dead||l.u.length);
  /* outcome */
  if(!this.alive(1)){this.over=-1;this.ev('lose');return}
  /* every rival wiped out: the remaining neutrals join you */
  if(!B.some(b=>b.own>1)&&!this.links.some(l=>l.own>1&&l.u.length)){
   if(this.goal==='all')for(const b of B)if(b.own===0){b.own=1;b.n=Math.max(1,b.n*.5);this.ev('flip',b,0,{uy:-1,ux:0},true)}
   this.over=1;this.ev('win')}}
 arrive(l){const b=this.bases[l.b];
  if(b.own===l.own){b.n+=1;this.ev('feed',b,l);return}
  b.n-=b.kind===K_ARM?.5:1;b.hitT=.45;b.hitBy=l.own;
  if(b.n<0){const prev=b.own;const wasOut=this.outLinks(b.i).length;b.own=l.own;b.n=-b.n;b.cd=.4;b.hitT=0;
   for(const o of this.links)if(!o.dead&&o.a===b.i)this.cut(o,'lost');
   this.caps[l.own]++;
   if(prev===1){this.lost={i:b.i,by:l.own,t:this.t,out:wasOut,big:b.sz};this.lostN=(this.lostN||0)+1;if(wasOut||this.t-b.lastOut<2)this.lostOut=(this.lostOut||0)+1}
   this.ev('flip',b,prev,l)}
  else this.ev('hit',b,l)}
}

/* ---------- opponents (also drives the scripted careful player) ---------- */
/* think: seconds between decisions; q: target-choice quality 0..1; defend: chance it reacts to a threatened base;
   minSend: troops a base wants before it attacks; spare: seconds it leaves the player alone; hate: preference for the player's bases */
/* one strength dial x (0..1) sets every knob; each level's x is baked from the bot search */
function aiFromX(x,L){x=clamp(x,0,1);return{think:6.5-5.3*x,q:.15+.8*x,defend:.9*x,minSend:30-22*x,spare:Math.max(0,80*(1-x)*(1-x)-8),hate:.5+.8*x,over:.15+.35*x,apt:1,maxL:3,dk:55,guard:.5*x,feed:x>.4,tow:x>.5,hold:4,gr0:150,gr1:150}}
const AIX=/*AIX*/[0.03,0.299,0.313,0.475,0.264,0.49,0.284,0.191,0.663,0.349,0.618,0.58,0.594,0.791,0.757,0.66,1,0.822,0.42,1,0.795,0.647,0.7,0.682,0.815,0.89,0.665,0.777,0.962,0.712]/*ENDAIX*/;
const AIXB=/*AIXB*/[0,0,0.521,0.522,0.64,0.698,0.6,0.86,0.564,0.824,0.8,0.516,0.799,0.834,0.723,0.927,0.41,0.897,0.58,0.91,0.85,0.98,0.51,0.76,0.61,0.86,0.67,0.86,0.74,0.74]/*ENDAIXB*/;
function aiX(L,big){const A=big&&AIXB.length?AIXB:AIX;if(!A.length)return clamp((L-1)/19,0,1);return A[Math.min(L,A.length)-1]}
function aiParams(L,big){return aiFromX(aiX(L,big),L)}
const arcX=r=>Math.min(.85,.1+(r-1)*.1);
class Brain{
 constructor(f,P,R){this.f=f;this.P=P;this.R=R;this.next=P.think*(.6+R()*.5)}
 tick(sim){if(sim.t<this.next)return;this.next=sim.t+this.P.think*(.75+this.R()*.5);if(!sim.alive(this.f))return;for(let k=0;k<this.P.apt;k++)if(!this.act(sim))break}
 act(sim){const B=sim.bases,f=this.f,P=this.P,R=this.R,inc=sim.incoming();
  const mine=B.filter(b=>b.own===f);if(!mine.length)return false;
  const threat=b=>{let e=0;for(let o=1;o<5;o++)if(o!==b.own)e+=inc[b.i][o];return e*(b.kind===K_ARM?.5:1)-inc[b.i][b.own]-b.n};
  const near=b=>{let m=0;for(const e of B)if(e.own&&e.own!==f&&!sim.blk[b.i][e.i]){const w=clamp(1-(sim.dist[b.i][e.i]-P.gr0)/P.gr1,0,1);m=Math.max(m,e.n*w)}return m};
  const outs=b=>sim.outLinks(b.i);
  /* defend: stop a threatened base from streaming out, or send it help */
  if(P.defend>0&&R()<P.defend){const th=mine.filter(b=>threat(b)>-1.5).sort((a,b)=>b.sz-a.sz||threat(b)-threat(a));
   for(const b of th){const o=outs(b).filter(l=>B[l.b].own!==f);b.hold=sim.t+P.hold;if(o.length){sim.cut(o[0],'ai');return true}
    let best=null,bd=1e9;for(const h of mine){if(h===b||sim.blk[h.i][b.i]||h.n<4||threat(h)>-4)continue;if(outs(h).some(l=>l.b===b.i))continue;if(outs(h).length>=h.maxL&&h.n<12)continue;const d=sim.dist[h.i][b.i];if(d<bd){bd=d;best=h}}
    if(best&&bd<320){sim.link(best.i,b.i,f);return true}}}
  /* recall troops feeding a base that is safe (unless it is a planned feed to the front) */
  for(const l of sim.links)if(!l.dead&&l.own===f&&B[l.b].own===f&&!l.feed&&threat(B[l.b])<-5&&R()<P.q){sim.cut(l,'ai');return true}
  /* give up on attacks that stalled */
  for(const l of sim.links)if(!l.dead&&l.own===f&&B[l.b].own!==f){const s=B[l.a],t=B[l.b];if(s.n<1.5&&t.n*(t.kind===K_ARM?2:1)>inc[t.i][f]+8&&R()<P.q*.5){sim.cut(l,'ai');return true}}
  /* attack */
  let best=null,bs=0;
  for(const s of mine){const o=outs(s);if(o.filter(l=>!l.feed).length>=Math.min(s.maxL,P.maxL))continue;if(threat(s)>-2||(s.hold&&sim.t<s.hold&&s.n<s.cap-1))continue;
   const avail=s.n-P.guard*near(s);if(avail<P.minSend&&s.n<s.cap-1)continue;
   for(const t of B){if(t.own===f||sim.blk[s.i][t.i])continue;if(o.some(l=>l.b===t.i))continue;if(t.own===1&&f!==1&&sim.t<P.spare)continue;
    const d=sim.dist[s.i][t.i],tr=d/V;let need=t.n+(t.own?t.gr*tr:0)+inc[t.i][t.own];if(t.kind===K_ARM)need*=2;need-=inc[t.i][f]*(t.kind===K_ARM?.5:1)*.9;
    if(P.tow)for(const c of B)if(c.kind===K_TOW&&c.own&&c.own!==f){const dd=segDist(s.x,s.y,t.x,t.y,c.x,c.y,c.x,c.y);if(dd<TOW_R)need+=tr*1.4*(1-dd/TOW_R)+4}
    const val=(1+t.sz*.6)*(t.kind===K_FAST?1.5:1)*(t.kind===K_TOW?1.2:1)*(t.own===1&&f!==1?P.hate:1)*(t.own===0?1.1:1);
    let sc=val/(Math.max(need,0)+6+d/P.dk);if(need>Math.max(avail,0)+s.gr*tr*.5)sc*=P.over;
    sc*=Math.exp((R()-.5)*3.2*(1-P.q));if(sc>bs){bs=sc;best=[s,t]}}}
  if(best){const s=best[0];for(const l of outs(s))if(l.feed){sim.cut(l,'ai');break}sim.link(s.i,best[1].i,f);return true}
  /* feed: idle back bases send their troops to the front */
  if(P.feed){const front=mine.filter(b=>near(b)>3);if(front.length)for(const s of mine){if(near(s)>3||s.n<s.cap*.6||outs(s).length)continue;
   let tg=null,bd=1e9;for(const t of front){if(sim.blk[s.i][t.i])continue;const d=sim.dist[s.i][t.i];if(d<bd){bd=d;tg=t}}
   if(tg&&sim.link(s.i,tg.i,f)==='ok'){sim.links[sim.links.length-1].feed=true;return true}}}
  return false}
}
/* the scripted careless player: every base attacks its nearest non-owned base, never cuts or defends */
class Careless{
 constructor(R){this.R=R;this.next=.8+R()*.7;this.k=0}
 tick(sim){if(sim.t<this.next)return;this.next=sim.t+.8+this.R()*.7;const B=sim.bases,mine=B.filter(b=>b.own===1);if(!mine.length)return;
  for(let n=0;n<mine.length;n++){const s=mine[(this.k++)%mine.length];let best=null,bd=1e9;for(const t of B){if(t.own===1||sim.blk[s.i][t.i])continue;const d=sim.dist[s.i][t.i];if(d<bd){bd=d;best=t}}
   if(best&&!sim.outLinks(s.i).some(l=>l.b===best.i)){sim.link(s.i,best.i,1);return}}}
}
const CAREFUL={think:1.15,q:.85,defend:.85,minSend:4,spare:0,hate:1,over:.12,apt:1,maxL:3,dk:55,guard:.6,feed:true,tow:true,hold:4,gr0:150,gr1:380};

/* ---------- levels (baked offline by a seeded generator and bot search) ---------- */
const LEVELS=/*LEVELS*/[
{b:[[183,650,1,1,19,0],[190,139,0,2,5,0],[147,542,0,0,2,0],[64,176,1,0,8,0],[226,420,1,0,7,0]],w:[],par:35},
{b:[[244,647,1,1,19,0],[265,146,0,2,8,0],[194,545,0,0,3,0],[101,395,1,0,8,0],[318,267,1,0,8,0]],w:[],par:40},
{b:[[153,669,1,1,20,0],[150,127,1,2,14,0],[166,386,2,0,34,0],[99,584,0,0,3,0],[354,255,0,0,7,0],[324,381,0,0,4,0]],w:[],par:60},
{b:[[135,655,1,1,20,0],[153,138,1,2,14,0],[315,451,2,0,33,0],[104,546,0,0,3,0],[66,353,1,0,6,0],[41,176,1,0,6,0]],w:[],par:40},
{b:[[178,675,1,1,21,0],[254,170,1,2,15,0],[107,300,2,0,31,0],[219,583,0,0,3,0],[257,398,1,0,11,0],[333,626,1,0,9,0]],w:[[345,436,276,544]],par:65},
{b:[[261,650,1,1,21,0],[189,138,1,2,16,0],[342,351,2,0,36,0],[301,548,1,0,14,0],[138,458,0,0,4,0],[178,545,0,0,6,0],[109,260,0,0,9,0]],w:[[248,411,233,538]],par:65},
{b:[[257,655,1,1,22,0],[189,155,1,2,16,0],[239,394,2,0,37,0],[345,216,1,0,7,1],[297,562,1,0,14,0],[164,525,0,0,4,0],[88,461,0,0,9,0]],w:[[213,535,158,612]],par:45},
{b:[[212,673,1,1,22,0],[195,145,1,2,17,0],[96,164,0,2,10,0],[230,308,2,0,38,0],[60,353,0,0,10,1],[268,570,1,0,15,0],[362,489,0,0,4,0]],w:[[313,490,215,499],[156,278,166,403]],par:65},
{b:[[259,665,1,1,23,0],[205,145,1,2,17,0],[111,171,0,2,10,0],[100,396,2,0,34,0],[286,464,1,0,8,1],[303,355,0,0,5,2],[214,567,2,0,31,0],[147,490,0,0,4,0]],w:[[261,392,192,473],[138,298,16,341]],par:90},
{b:[[185,678,1,1,23,0],[127,152,1,2,18,0],[209,238,0,2,11,0],[140,315,2,0,37,0],[367,529,0,0,13,1],[263,371,0,0,7,2],[134,591,1,0,17,0],[243,485,0,0,5,0]],w:[[264,439,348,463],[198,357,219,429]],par:100},
{b:[[126,651,1,1,24,0],[82,145,1,2,19,0],[286,141,1,3,19,0],[230,440,2,0,34,0],[324,275,1,0,11,1],[127,283,1,0,13,2],[166,547,1,0,13,2],[31,508,0,0,5,0]],w:[[336,187,213,224],[299,425,359,479]],par:105},
{b:[[217,649,1,1,24,0],[105,125,1,2,19,0],[275,148,1,3,19,0],[162,329,2,0,39,0],[263,492,0,0,12,1],[63,375,1,0,12,2],[161,558,1,0,18,0],[345,444,0,0,5,0]],w:[[178,449,228,560],[335,260,307,326],[279,349,223,422]],par:95},
{b:[[160,671,1,1,25,0],[78,172,1,2,20,0],[342,134,1,3,20,0],[269,312,2,0,38,0],[56,470,1,0,9,1],[197,442,1,0,11,2],[52,346,1,0,15,3],[128,562,2,0,34,0],[279,543,0,0,5,0]],w:[[270,422,345,453],[30,195,96,301],[271,197,158,247]],par:95},
{b:[[205,672,1,1,25,0],[84,172,1,2,20,0],[326,172,1,3,20,0],[235,360,2,0,40,0],[72,575,0,0,11,1],[55,373,1,0,11,2],[355,403,1,0,16,3],[210,573,1,0,20,0],[138,471,0,0,6,0]],w:[[163,378,266,455],[87,488,119,566],[-7,301,126,314]],par:100},
{b:[[183,655,1,1,26,0],[103,160,1,2,21,0],[275,168,1,3,21,0],[313,483,2,0,38,0],[112,329,0,0,10,1],[340,594,1,0,11,2],[209,329,1,0,12,3],[132,548,1,0,15,2],[213,491,0,0,6,0]],w:[[-20,410,163,410],[235,410,420,410],[262,302,381,337],[164,204,226,238],[80,228,39,340]],par:65},
{b:[[272,670,1,1,26,0],[113,137,1,2,22,0],[289,174,1,3,22,0],[124,406,2,0,38,0],[231,359,1,0,15,1],[281,476,1,0,11,2],[362,583,1,0,15,3],[224,581,1,0,22,0],[140,515,0,0,6,0],[367,430,0,0,9,0]],w:[[90,458,67,535],[92,257,62,352],[260,282,388,286]],par:95},
{b:[[163,670,1,1,27,0],[228,132,0,2,22,0],[62,397,0,3,22,0],[343,388,0,4,22,0],[131,504,2,0,42,0],[99,215,1,0,14,1],[297,473,0,0,10,2],[268,233,1,0,16,3],[222,581,2,0,38,0],[32,479,0,0,6,0],[272,683,1,0,19,0]],w:[[230,415,137,423],[286,549,374,589],[309,197,380,255]],par:75},
{b:[[203,656,1,1,27,0],[202,155,1,2,23,0],[47,312,1,3,23,0],[314,265,1,4,23,0],[154,485,2,0,43,0],[80,221,0,0,18,1],[323,462,1,0,9,2],[154,322,1,0,14,3],[238,547,1,0,24,0],[49,504,0,0,7,0],[360,618,0,0,12,0]],w:[[-20,374,102,374],[174,374,239,374],[311,374,420,374],[228,489,315,517],[124,564,7,584],[307,211,226,211]],par:105},
{b:[[261,647,1,1,28,0],[140,129,1,2,23,0],[53,416,1,3,23,0],[359,408,1,4,23,0],[258,295,2,0,43,0],[144,250,0,0,16,1],[184,420,1,0,15,2],[82,539,1,0,11,3],[275,550,1,0,17,2],[276,457,0,0,7,0],[316,215,0,0,8,0]],w:[[300,504,365,537],[123,475,159,542],[50,286,129,294]],par:100},
{b:[[127,650,1,1,28,0],[232,155,1,2,24,0],[66,283,1,3,24,0],[329,261,1,4,24,0],[69,455,2,0,40,0],[265,549,1,0,10,1],[344,612,0,0,11,2],[339,473,1,0,14,3],[136,546,1,0,25,0],[206,456,0,0,7,0],[199,264,0,0,17,0]],w:[[-20,372,79,372],[151,372,269,372],[341,372,420,372],[403,489,314,576],[266,283,347,336],[51,200,166,230]],par:100},
{b:[[207,651,1,1,28,0],[226,145,1,2,24,0],[55,304,1,3,24,0],[327,309,1,4,24,0],[276,517,2,0,43,0],[81,466,1,0,9,1],[232,354,1,0,13,2],[104,630,1,0,11,3],[167,545,2,0,40,0],[366,457,0,0,7,0],[356,677,0,0,14,0]],w:[[-20,407,48,407],[120,407,216,407],[288,407,420,407],[160,192,58,239],[331,175,367,244],[118,285,248,298]],par:105},
{b:[[175,674,1,1,28,0],[174,133,1,2,24,0],[42,361,1,3,24,0],[356,351,1,4,24,0],[286,497,2,0,44,0],[102,534,1,0,14,1],[143,290,0,0,8,2],[222,360,1,0,14,3],[227,590,1,0,25,0],[191,470,0,0,7,0],[347,240,1,0,14,0]],w:[[114,188,200,276],[286,373,369,442],[90,247,-5,274]],par:100},
{b:[[279,656,1,1,28,0],[157,150,1,2,24,0],[74,342,1,3,24,0],[352,416,1,4,24,0],[255,507,2,0,46,0],[253,250,1,0,10,1],[65,451,1,0,16,2],[258,356,1,0,18,3],[339,571,1,0,25,0],[168,452,0,0,7,0],[354,179,1,0,19,0]],w:[[92,224,107,298],[95,538,164,572],[322,335,398,373]],par:75},
{b:[[196,684,1,1,28,0],[205,140,1,2,24,0],[71,366,1,3,24,0],[358,346,1,4,24,0],[85,495,2,0,41,0],[278,260,1,0,16,1],[242,578,1,0,14,2],[185,432,1,0,13,3],[143,598,1,0,25,0],[341,487,0,0,7,0],[201,327,0,0,9,0]],w:[[296,182,366,270],[7,251,127,284],[323,538,390,622]],par:80},
{b:[[148,666,1,1,28,0],[143,151,1,2,24,0],[49,347,1,3,24,0],[337,389,1,4,24,0],[200,466,2,0,47,0],[298,517,1,0,16,1],[78,572,1,0,14,2],[260,205,1,0,17,3],[197,580,1,0,25,0],[43,484,0,0,7,0],[357,275,0,0,17,0]],w:[[181,190,97,282],[175,324,111,410],[283,337,189,408]],par:85},
{b:[[252,646,1,1,28,0],[206,130,1,2,24,0],[46,357,1,3,24,0],[324,395,1,4,24,0],[181,470,2,0,46,0],[179,279,1,0,11,1],[273,225,1,0,17,2],[54,633,1,0,16,3],[308,564,1,0,25,0],[365,488,0,0,7,0],[235,357,0,0,13,0]],w:[[127,235,33,270],[323,178,396,228],[93,302,159,386]],par:100},
{b:[[261,685,1,1,28,0],[218,133,1,2,24,0],[41,426,1,3,24,0],[340,402,1,4,24,0],[116,328,2,0,45,0],[205,518,0,0,10,1],[34,627,0,0,10,2],[224,395,1,0,13,3],[281,577,1,0,25,0],[366,514,0,0,7,0],[160,222,1,0,13,0]],w:[[89,384,132,443],[193,270,282,300],[54,140,83,265]],par:90},
{b:[[266,679,1,1,28,0],[143,151,1,2,24,0],[56,364,1,3,24,0],[349,317,1,4,24,0],[295,465,2,0,47,0],[144,573,1,0,18,1],[166,350,1,0,14,2],[39,224,1,0,18,3],[297,584,1,0,25,0],[196,493,0,0,7,0],[295,161,0,0,15,0]],w:[[221,177,171,241],[269,336,163,421],[274,214,385,215]],par:110},
{b:[[224,656,1,1,28,0],[197,132,1,2,24,0],[61,392,1,3,24,0],[359,313,1,4,24,0],[246,340,2,0,42,0],[97,268,1,0,20,1],[56,559,1,0,15,2],[331,493,1,0,14,3],[228,547,1,0,25,0],[186,452,0,0,7,0],[297,204,0,0,12,0]],w:[[293,533,332,607],[244,412,223,492],[99,198,6,238]],par:95},
{b:[[154,681,1,1,28,0],[224,123,1,2,24,0],[61,347,1,3,24,0],[341,421,1,4,24,0],[167,477,2,0,47,0],[206,274,0,0,14,1],[46,650,1,0,14,2],[348,298,1,0,18,3],[176,581,1,0,25,0],[51,496,0,0,7,0],[89,132,1,0,17,0]],w:[[235,346,141,365],[164,191,97,292],[319,188,368,243]],par:105}]/*END*/;
const ARC=/*ARC*/[{b:[[268,685,1,1,20,0],[246,175,1,2,14,0],[157,380,2,0,34,0],[187,554,0,0,3,0],[32,650,0,0,4,0],[298,369,1,0,6,0]],w:[]},{b:[[193,651,1,1,21,0],[219,157,1,2,15,0],[289,439,2,0,36,0],[152,516,0,0,3,0],[57,600,0,0,4,0],[308,244,0,0,6,0]],w:[[218,511,300,583]]},{b:[[209,671,1,1,22,0],[232,165,1,2,17,0],[184,292,2,0,37,0],[349,455,1,0,11,1],[215,532,0,0,4,0],[277,375,1,0,9,0]],w:[[129,395,243,465]]}]/*ENDARC*/;
/* Big boards: a 400 x WHB world (about twice the bases and march distance), scrolled by a camera */
const WHB=1400;
const LEVELSB=/*LEVELSB*/[
{b:[[258,1296,1,1,19,0],[142,154,0,2,5,0],[324,1194,0,0,2,0],[301,839,1,0,6,0],[189,398,0,0,4,0],[179,571,0,0,5,0],[158,895,1,0,8,0],[355,252,0,0,3,0],[285,1117,0,0,4,0],[45,890,0,0,5,0]],w:[],par:85},
{b:[[210,1305,1,1,19,0],[133,149,0,2,8,0],[176,1214,0,0,3,0],[193,892,1,0,8,0],[38,956,0,0,6,0],[138,452,1,0,9,0],[306,1262,1,0,9,0],[46,130,0,0,4,0],[217,679,0,0,4,0],[177,336,0,0,5,0]],w:[],par:80},
{b:[[231,1287,1,1,20,0],[244,136,1,2,14,0],[313,248,0,2,8,0],[69,599,2,0,33,0],[183,816,2,0,31,0],[306,1173,0,0,3,0],[87,926,0,0,6,0],[89,390,1,0,11,0],[214,268,1,0,7,0],[56,1217,1,0,9,0],[79,271,1,0,10,0],[336,341,1,0,6,0]],w:[],par:155},
{b:[[264,1311,1,1,20,0],[187,127,1,2,14,0],[190,241,0,2,8,0],[253,544,2,0,32,0],[278,946,2,0,33,0],[222,1175,0,0,3,0],[364,168,0,0,5,0],[67,716,0,0,4,0],[62,885,0,0,6,0],[318,1224,0,0,7,0],[234,363,0,0,6,0],[112,582,1,0,8,0]],w:[],par:135},
{b:[[132,1325,1,1,21,0],[243,135,1,2,15,0],[363,115,0,2,9,0],[207,555,2,0,33,0],[134,1015,2,0,30,0],[140,1225,0,0,3,0],[188,757,0,0,7,0],[114,322,1,0,6,0],[320,466,0,0,9,0],[63,878,1,0,10,0],[47,1153,1,0,11,0],[122,224,0,0,5,0]],w:[[300,208,398,251],[148,500,139,630]],par:165},
{b:[[146,1316,1,1,21,0],[149,151,1,2,16,0],[226,238,0,2,10,0],[130,586,2,0,33,0],[320,1046,2,0,31,0],[102,1220,1,0,14,0],[267,1177,0,0,4,0],[51,777,1,0,13,0],[333,693,0,0,6,0],[234,614,1,0,11,0],[195,852,0,0,7,0],[34,628,0,0,6,0],[44,1028,0,0,6,0],[348,340,0,0,8,0]],w:[[71,915,148,1005],[117,439,40,462]],par:170},
{b:[[187,1315,1,1,22,0],[145,130,1,2,16,0],[79,231,0,2,10,0],[85,663,2,0,30,0],[71,1018,2,0,30,0],[151,815,1,0,10,1],[258,375,1,0,8,1],[208,1217,1,0,14,0],[114,1115,0,0,4,0],[172,453,0,0,8,0],[283,634,0,0,5,0],[176,937,0,0,6,0],[49,357,1,0,13,0],[357,379,0,0,7,0]],w:[[296,474,361,562],[268,1035,279,1129]],par:175},
{b:[[175,1319,1,1,22,0],[250,134,1,2,17,0],[364,172,0,2,10,0],[272,258,0,2,10,0],[118,467,2,0,31,0],[337,796,2,0,37,0],[209,1204,1,0,7,1],[301,685,0,0,12,1],[117,1239,1,0,15,0],[38,1144,0,0,4,0],[94,773,0,0,7,0],[216,479,0,0,11,0],[180,626,1,0,9,0],[133,944,0,0,6,0]],w:[[206,874,106,888],[280,408,313,472],[406,280,312,382]],par:195},
{b:[[200,1311,1,1,23,0],[183,158,1,2,17,0],[291,195,0,2,10,0],[311,295,0,2,10,0],[159,457,2,0,35,0],[265,881,2,0,34,0],[326,1118,0,0,10,1],[132,282,1,0,11,1],[219,997,1,0,10,2],[165,649,1,0,7,2],[177,1206,2,0,31,0],[120,1120,0,0,4,0],[50,1174,0,0,5,0],[36,210,0,0,7,0]],w:[[215,378,309,429],[185,1061,212,1154],[339,199,372,261]],par:205},
{b:[[238,1288,1,1,23,0],[135,148,1,2,18,0],[114,250,0,2,11,0],[214,294,0,2,11,0],[267,457,2,0,34,0],[128,815,2,0,39,0],[323,1079,1,0,11,1],[114,540,0,0,10,1],[190,1082,1,0,9,2],[252,610,0,0,12,2],[199,1182,1,0,17,0],[108,1130,0,0,5,0],[354,528,1,0,14,0],[42,1269,1,0,15,0],[88,914,1,0,9,0],[46,645,1,0,15,0]],w:[[309,931,389,955],[152,365,80,405],[251,170,351,257]],par:265},
{b:[[205,1305,1,1,24,0],[94,131,1,2,19,0],[196,144,0,2,11,0],[327,147,1,3,19,0],[323,249,0,3,11,0],[172,658,2,0,39,0],[286,982,2,0,33,0],[95,958,0,0,12,1],[148,464,0,0,15,1],[158,795,1,0,8,2],[215,384,0,0,12,2],[233,1207,1,0,18,2],[223,1113,0,0,5,0],[325,870,0,0,7,0],[43,596,0,0,8,0],[230,880,0,0,6,0]],w:[[401,1058,286,1105],[120,309,39,384],[30,1028,108,1082]],par:170},
{b:[[225,1294,1,1,24,0],[134,146,1,2,19,0],[245,196,0,2,11,0],[339,151,1,3,19,0],[339,269,0,3,11,0],[56,522,2,0,38,0],[187,916,2,0,42,0],[308,749,1,0,12,1],[104,742,1,0,7,1],[283,861,0,0,7,2],[180,321,0,0,11,2],[257,1197,1,0,18,0],[137,1153,0,0,5,0],[34,162,0,0,9,0],[91,334,0,0,10,0],[160,614,1,0,11,0]],w:[[67,947,52,1024],[145,974,128,1103],[87,237,24,299],[310,312,194,373],[219,1017,218,1137]],par:155},
{b:[[131,1322,1,1,25,0],[74,137,1,2,20,0],[187,208,0,2,12,0],[317,148,1,3,20,0],[308,261,0,3,12,0],[151,545,2,0,39,0],[309,962,2,0,42,0],[226,1077,0,0,8,1],[291,419,1,0,9,1],[355,759,1,0,9,2],[326,512,0,0,13,2],[173,836,1,0,14,3],[85,663,1,0,8,3],[76,1225,2,0,34,0],[229,1192,0,0,5,0],[275,1284,0,0,6,0],[48,1106,1,0,11,0],[74,249,0,0,10,0]],w:[[238,658,243,765],[110,1090,160,1183],[211,761,96,799],[136,943,211,959],[234,445,139,450]],par:220},
{b:[[164,1302,1,1,25,0],[98,154,1,2,20,0],[146,266,0,2,12,0],[332,138,1,3,20,0],[212,206,0,3,12,0],[218,468,2,0,40,0],[121,770,2,0,37,0],[346,773,0,0,11,1],[340,466,1,0,12,1],[48,1138,0,0,13,2],[45,464,1,0,6,2],[124,949,1,0,8,3],[66,680,1,0,9,3],[130,1196,1,0,20,0],[196,1100,0,0,6,0],[42,337,0,0,11,0],[293,1114,1,0,17,0],[251,715,1,0,12,0]],w:[[248,933,350,1029],[305,576,332,644],[237,313,193,386],[82,581,166,597],[247,868,354,879]],par:270},
{b:[[258,1289,1,1,26,0],[135,140,1,2,21,0],[222,247,0,2,13,0],[337,150,1,3,21,0],[327,269,0,3,13,0],[101,500,2,0,44,0],[169,905,2,0,39,0],[311,995,1,0,15,1],[321,642,0,0,10,1],[51,849,1,0,7,2],[231,623,0,0,12,2],[70,1118,1,0,16,3],[201,444,1,0,11,3],[301,1187,1,0,21,2],[200,1082,0,0,6,0],[270,836,1,0,15,0],[42,1003,1,0,17,0],[96,1253,0,0,9,0]],w:[[-20,717,241,717],[313,717,420,717],[103,305,113,421],[194,331,298,362],[152,746,191,838],[277,434,268,557],[25,1170,130,1178]],par:250},
{b:[[176,1296,1,1,26,0],[117,135,1,2,22,0],[87,238,0,2,13,0],[297,158,1,3,22,0],[316,270,0,3,13,0],[330,457,2,0,40,0],[337,986,2,0,37,0],[223,950,0,0,8,1],[217,301,1,0,8,1],[190,1065,1,0,10,2],[68,509,1,0,12,2],[350,834,1,0,11,3],[43,354,1,0,17,3],[177,1194,1,0,22,0],[42,1106,0,0,6,0],[160,659,1,0,12,0],[173,497,0,0,13,0],[239,561,0,0,11,0]],w:[[29,654,55,751],[263,661,222,730],[60,836,65,973],[316,318,291,401],[320,769,242,846]],par:350},
{b:[[184,1313,1,1,27,0],[194,139,0,2,22,0],[113,185,0,2,13,0],[66,607,0,3,22,0],[176,726,0,3,13,0],[368,688,0,4,22,0],[366,799,0,4,13,0],[163,390,2,0,43,0],[212,956,2,0,39,0],[345,914,1,0,15,1],[63,744,1,0,8,1],[86,1203,1,0,13,2],[328,590,1,0,11,2],[254,1081,1,0,15,3],[68,318,1,0,11,3],[237,1216,2,0,38,0],[176,1138,0,0,6,0],[174,843,0,0,11,0],[54,883,1,0,17,0]],w:[[354,255,340,325],[198,205,234,283],[225,609,123,630],[279,660,248,745],[256,784,282,858]],par:225},
{b:[[210,1320,1,1,27,0],[160,137,1,2,23,0],[272,141,0,2,14,0],[57,654,1,3,23,0],[161,660,0,3,14,0],[323,650,1,4,23,0],[244,752,0,4,14,0],[240,558,2,0,45,0],[91,917,2,0,40,0],[154,1029,1,0,11,1],[115,548,0,0,15,1],[153,1152,0,0,13,2],[357,353,1,0,17,2],[360,1185,1,0,17,3],[200,428,1,0,9,3],[258,1218,1,0,24,0],[61,1195,0,0,7,0],[144,1243,0,0,13,0],[319,971,1,0,10,0]],w:[[-20,707,99,707],[171,707,242,707],[314,707,420,707],[7,242,101,243],[88,481,158,488],[152,278,222,295],[247,824,262,935],[305,350,297,458]],par:265},
{b:[[172,1305,1,1,28,0],[180,141,1,2,23,0],[227,234,0,2,14,0],[38,600,1,3,23,0],[67,709,0,3,14,0],[351,676,1,4,23,0],[353,782,0,4,14,0],[271,486,2,0,40,0],[260,982,2,0,41,0],[37,893,0,0,18,1],[299,591,1,0,19,1],[316,879,0,0,13,2],[35,412,0,0,10,2],[151,886,1,0,13,3],[239,368,1,0,11,3],[232,1201,1,0,24,2],[116,1177,0,0,7,0],[185,713,0,0,16,0],[109,469,0,0,9,0]],w:[[296,1046,279,1119],[61,182,29,307],[118,693,135,829],[181,227,115,280],[250,613,287,675]],par:225},
{b:[[185,1297,1,1,28,0],[175,142,1,2,24,0],[263,183,0,2,14,0],[79,373,1,3,24,0],[197,433,0,3,14,0],[346,427,1,4,24,0],[236,543,0,4,14,0],[306,666,2,0,43,0],[198,980,2,0,42,0],[239,794,0,0,20,1],[182,708,0,0,13,1],[327,1168,1,0,8,2],[60,721,0,0,11,2],[54,1072,1,0,11,3],[110,579,1,0,17,3],[192,1194,1,0,25,0],[85,1160,0,0,7,0],[161,1087,0,0,18,0],[179,272,1,0,17,0]],w:[[-20,492,51,492],[123,492,263,492],[335,492,420,492],[-20,881,110,881],[182,881,284,881],[356,881,420,881],[286,1008,356,1107],[147,369,120,457],[46,217,122,295],[-15,1170,106,1219],[330,248,259,350]],par:295},
{b:[[204,1319,1,1,28,0],[226,138,1,2,24,0],[113,199,0,2,14,0],[59,459,1,3,24,0],[157,482,0,3,14,0],[352,450,1,4,24,0],[329,565,0,4,14,0],[224,633,2,0,46,0],[201,814,2,0,44,0],[105,937,0,0,18,1],[133,572,1,0,17,1],[73,1205,1,0,17,2],[165,364,1,0,13,2],[127,1115,1,0,13,3],[291,715,1,0,15,3],[257,1223,2,0,40,0],[356,1120,0,0,7,0],[193,262,1,0,20,0],[328,932,0,0,15,0]],w:[[-20,524,109,524],[181,524,289,524],[361,524,420,524],[-20,883,74,883],[146,883,230,883],[302,883,420,883],[326,278,377,378],[112,328,3,401],[135,1027,211,1033],[204,702,150,786],[68,241,138,316]],par:295},
{b:[[225,1305,1,1,28,0],[238,150,1,2,24,0],[316,221,0,2,14,0],[71,564,1,3,24,0],[145,683,0,3,14,0],[327,702,1,4,24,0],[369,797,0,4,14,0],[251,397,2,0,41,0],[167,863,2,0,45,0],[157,994,1,0,18,1],[161,460,0,0,13,1],[358,949,0,0,16,2],[181,564,1,0,17,2],[333,1199,1,0,10,3],[287,596,1,0,11,3],[204,1209,1,0,25,0],[82,1149,0,0,7,0],[288,1001,0,0,10,0],[105,189,0,0,7,0]],w:[[280,1063,219,1134],[307,828,411,894],[121,622,82,695],[189,297,82,356],[311,455,241,484]],par:260},
{b:[[162,1291,1,1,28,0],[163,141,1,2,24,0],[272,166,0,2,14,0],[42,638,1,3,24,0],[155,702,0,3,14,0],[333,686,1,4,24,0],[355,783,0,4,14,0],[300,425,2,0,46,0],[134,880,2,0,43,0],[182,1122,0,0,17,1],[245,312,0,0,17,1],[268,785,0,0,12,2],[122,504,1,0,13,2],[358,900,1,0,15,3],[354,584,1,0,16,3],[104,1200,1,0,25,0],[303,1112,0,0,7,0],[139,276,1,0,13,0],[68,1066,1,0,20,0]],w:[[258,675,195,770],[44,793,56,914],[237,385,168,457],[314,810,273,888],[61,345,36,457]],par:220},
{b:[[235,1298,1,1,28,0],[165,121,1,2,24,0],[279,233,0,2,14,0],[72,725,1,3,24,0],[168,793,0,3,14,0],[334,601,1,4,24,0],[364,719,0,4,14,0],[234,550,2,0,46,0],[291,831,2,0,45,0],[119,885,1,0,17,1],[158,298,1,0,18,1],[242,994,0,0,16,2],[263,690,0,0,16,2],[40,989,1,0,16,3],[106,553,1,0,10,3],[201,1202,1,0,25,0],[354,1091,0,0,7,0],[54,1089,0,0,12,0],[350,315,1,0,20,0]],w:[[201,351,285,360],[263,617,331,666],[94,1111,79,1249],[92,438,64,518],[224,739,326,752]],par:210},
{b:[[187,1300,1,1,28,0],[250,151,1,2,24,0],[343,172,0,2,14,0],[55,705,1,3,24,0],[121,789,0,3,14,0],[352,733,1,4,24,0],[254,726,0,4,14,0],[297,546,2,0,40,0],[101,918,2,0,42,0],[271,975,1,0,10,1],[231,314,0,0,14,1],[31,1185,0,0,14,2],[342,399,1,0,15,2],[150,1068,1,0,15,3],[190,620,1,0,15,3],[203,1200,1,0,25,0],[346,1154,0,0,7,0],[151,469,1,0,18,0],[289,1317,0,0,14,0]],w:[[179,517,235,570],[235,768,164,774],[99,452,57,563],[380,645,283,675],[298,893,414,913]],par:290},
{b:[[203,1320,1,1,28,0],[178,156,1,2,24,0],[107,275,0,2,14,0],[48,636,1,3,24,0],[144,648,0,3,14,0],[325,723,1,4,24,0],[227,793,0,4,14,0],[336,371,2,0,41,0],[281,1012,2,0,45,0],[64,1044,1,0,12,1],[239,423,0,0,12,1],[310,857,0,0,13,2],[258,514,0,0,9,2],[297,1185,1,0,18,3],[357,514,1,0,10,3],[180,1215,1,0,25,0],[72,1166,0,0,7,0],[170,334,0,0,15,0],[116,560,1,0,20,0]],w:[[139,752,80,857],[1,956,82,960],[377,1089,274,1129],[286,611,223,657],[318,236,210,278]],par:310},
{b:[[262,1317,1,1,28,0],[217,145,1,2,24,0],[158,257,0,2,14,0],[47,663,1,3,24,0],[136,729,0,3,14,0],[322,568,1,4,24,0],[278,658,0,4,14,0],[302,380,2,0,41,0],[301,894,2,0,46,0],[153,847,0,0,18,1],[85,481,0,0,19,1],[244,997,0,0,10,2],[232,473,0,0,13,2],[95,1199,1,0,13,3],[69,281,1,0,9,3],[317,1228,1,0,25,0],[190,1130,0,0,7,0],[88,976,1,0,20,0],[110,1092,0,0,12,0]],w:[[331,1089,368,1155],[224,216,313,260],[51,1033,68,1153],[260,730,202,797],[251,599,162,625]],par:305},
{b:[[214,1319,1,1,28,0],[186,136,1,2,24,0],[303,161,0,2,14,0],[66,710,1,3,24,0],[147,814,0,3,14,0],[341,604,1,4,24,0],[244,625,0,4,14,0],[244,478,2,0,45,0],[234,750,2,0,44,0],[139,1235,1,0,12,1],[304,287,0,0,12,1],[363,943,1,0,10,2],[356,366,0,0,12,2],[40,815,1,0,13,3],[145,626,1,0,19,3],[257,1219,1,0,25,0],[230,1111,0,0,7,0],[112,1122,0,0,11,0],[55,554,0,0,12,0]],w:[[3,360,106,405],[140,401,273,404],[189,1136,187,1211],[253,918,213,1044],[139,916,78,971]],par:340},
{b:[[243,1315,1,1,28,0],[153,133,1,2,24,0],[89,218,0,2,14,0],[69,636,1,3,24,0],[63,745,0,3,14,0],[330,715,1,4,24,0],[355,811,0,4,14,0],[343,529,2,0,43,0],[127,835,2,0,47,0],[241,831,0,0,10,1],[204,743,0,0,13,1],[351,1002,1,0,16,2],[174,651,1,0,8,2],[115,1081,1,0,12,3],[56,365,1,0,17,3],[253,1214,1,0,25,0],[309,1124,0,0,7,0],[331,262,0,0,17,0],[314,899,0,0,15,0]],w:[[179,474,222,591],[79,926,116,1009],[200,181,286,246],[287,395,223,485],[249,1056,340,1065]],par:295},
{b:[[199,1298,1,1,28,0],[171,121,1,2,24,0],[103,212,0,2,14,0],[52,732,1,3,24,0],[159,793,0,3,14,0],[334,661,1,4,24,0],[299,768,0,4,14,0],[288,532,2,0,41,0],[173,1027,2,0,43,0],[103,1172,0,0,14,1],[52,410,1,0,18,1],[298,1114,1,0,16,2],[281,363,1,0,16,2],[335,982,1,0,13,3],[362,429,1,0,16,3],[242,1199,1,0,25,0],[51,1096,0,0,7,0],[352,1211,0,0,14,0],[181,399,1,0,18,0]],w:[[306,881,244,980],[164,502,133,579],[258,659,192,687],[183,235,111,294],[109,875,162,927]],par:290}]/*ENDB*/;
function levelData(L,big){const A=big&&LEVELSB.length?LEVELSB:LEVELS;if(L<=A.length)return A[L-1];const k=A.length;return A[k-10+((L-k-1)%10)]}
const TIPS={1:['Drag from your blue base to another base.','Troops march along the link and take it.'],
 2:['Tap a link to cut it. Tap your base to cut all of its links.','A base that streams troops out cannot save up to defend.'],
 3:['Big bases hold more, grow faster and send up to 3 links.','Their garrisons are large: worth the investment.'],
 4:['Gang up: link two bases into one target','to break a big garrison faster.'],
 5:['Rock walls block links.','Go around them through other bases.'],
 7:['Sprout bases grow twice as fast.','Grab them early.'],
 9:['Armoured bases take half damage.','Send twice the troops, or go elsewhere first.'],
 11:['Two rivals! They fight each other too.','Let them wear each other down.'],
 13:['Cannon bases shoot enemy troops passing nearby.','Capture one, or route around its range.'],
 15:['Choke points: the wall has only one or two gaps.','Hold the base by the gap.'],
 17:['Three rivals at once.','Pick fights carefully.']};
const NAMES=['','You','Red','Violet','Amber'];

/* ---------- drawing ---------- */
const INK='#2b1d3a';
const OC=['#9aa0ad','#2e86ff','#ff4757','#a55eea','#ff9f1a'];
const ODK=OC.map(c=>shade(c,-.4)),OLT=OC.map(c=>shade(c,.35));
let USPR=null;
function unitSprites(){if(USPR)return USPR;USPR=OC.map((c,o)=>[0,1].map(fr=>sprite(14,16,7,12,g=>{
 g.fillStyle='rgba(40,30,20,.25)';ell(g,0,2.6,4.6,1.8);
 g.fillStyle=ODK[o];const st=fr?1.6:-1.6;ell(g,-2+st,1.6,1.8,1.3);ell(g,2-st,1.6,1.8,1.3);
 g.fillStyle=ODK[o];dot(g,0,-2.6,4.6);g.fillStyle=c;dot(g,0,-2.9,3.7);
 g.fillStyle=OLT[o];dot(g,0,-7.2,2.9);g.fillStyle=ODK[o];g.beginPath();g.arc(0,-7.4,3,Math.PI,TAU);g.fill();
 g.fillStyle='rgba(255,255,255,.55)';dot(g,-1.2,-3.8,1.2)},4)));return USPR}
function rock(g,x,y,r,R){g.fillStyle='rgba(60,40,20,.25)';ell(g,x+2,y+r*.55,r*1.05,r*.5);g.fillStyle='#6d7388';ell(g,x,y+1.5,r,r*.86);g.fillStyle='#8d93a6';ell(g,x,y,r*.95,r*.8);g.fillStyle='#b4b9c8';ell(g,x-r*.3,y-r*.3,r*.42,r*.3);if(R()<.5){g.strokeStyle='#6d7388';g.lineWidth=1.2;g.beginPath();g.moveTo(x-r*.2,y+r*.1);g.lineTo(x+r*.3,y+r*.4);g.stroke()}}
function drawWallSeg(g,w,R){const dx=w[2]-w[0],dy=w[3]-w[1],L=Math.hypot(dx,dy),n=Math.max(2,Math.ceil(L/11));
 g.strokeStyle='rgba(60,40,20,.25)';g.lineWidth=WALL_HALF*2+6;g.lineCap='round';g.beginPath();g.moveTo(w[0]+3,w[1]+5);g.lineTo(w[2]+3,w[3]+5);g.stroke();
 g.strokeStyle='#5f6579';g.lineWidth=WALL_HALF*2;g.beginPath();g.moveTo(w[0],w[1]+2);g.lineTo(w[2],w[3]+2);g.stroke();
 for(let i=0;i<=n;i++){const u=i/n;rock(g,w[0]+dx*u+(R()-.5)*3,w[1]+dy*u+(R()-.5)*3,7+R()*4,R)}}
/* the map is painted into one reused canvas (a fresh full-size canvas per level made the GC stall level starts) */
const BGS={};
function field(lv,seed,H){const S=2;H=H||LH;let bg=BGS[H];if(!bg){bg=BGS[H]=sprite(LW,H,0,0,()=>{},S);bg.g=bg.c.getContext('2d')}const g=bg.g;g.setTransform(S,0,0,S,0,0);g.clearRect(0,0,LW,H);paint(g,lv,seed,H);return bg}
function paint(g,lv,seed,H){{const R=rng(seed),k=H/LH;
 const gr=g.createLinearGradient(0,0,0,H);gr.addColorStop(0,'#f2e2b6');gr.addColorStop(1,'#e5cd96');g.fillStyle=gr;g.fillRect(0,0,LW,H);
 /* dune ripples */
 g.lineCap='round';for(let i=0;i<Math.round(46*k);i++){const x=R()*LW,y=R()*H,w=30+R()*70;g.strokeStyle=i%2?'rgba(255,250,230,.45)':'rgba(180,140,80,.16)';g.lineWidth=2+R()*2;g.beginPath();g.moveTo(x-w/2,y);g.quadraticCurveTo(x,y-6-R()*6,x+w/2,y);g.stroke()}
 for(let i=0;i<Math.round(20*k);i++){g.fillStyle='rgba(170,200,110,.22)';ell(g,R()*LW,R()*H,30+R()*50,14+R()*20)}
 const B=lv.b,clear=(x,y,m)=>B.every(b=>Math.hypot(b[0]-x,b[1]-y)>SZ[b[2]].r+m);
 /* tufts, pebbles, cacti */
 for(let i=0;i<Math.round(150*k);i++){const x=R()*LW,y=60+R()*(H-80);if(!clear(x,y,22))continue;const k=R();
  if(k<.5){g.strokeStyle=R()<.5?'#9aa856':'#7f8f45';g.lineWidth=1.5;g.beginPath();g.moveTo(x-3,y);g.lineTo(x-5,y-6);g.moveTo(x,y);g.lineTo(x,y-8);g.moveTo(x+3,y);g.lineTo(x+5,y-6);g.stroke()}
  else if(k<.82){g.fillStyle='rgba(120,90,50,.3)';ell(g,x,y,2+R()*2.5,1.4+R()*1.5)}
  else if(k<.9&&clear(x,y,34)){g.fillStyle='rgba(60,40,20,.2)';ell(g,x+2,y+1,7,2.4);g.fillStyle='#5f9e55';rr(g,x-3,y-16,6,17,3);g.fill();rr(g,x-9,y-10,4,7,2);g.fill();rr(g,x-9,y-6,7,3,1.5);g.fill();rr(g,x+5,y-13,4,8,2);g.fill();rr(g,x+2,y-8,7,3,1.5);g.fill();g.fillStyle='#86c27a';g.fillRect(x-1.5,y-14,1.4,12)}
  else if(clear(x,y,30))rock(g,x,y,4+R()*3,R)}
 for(const w of lv.w||[])drawWallSeg(g,w,R)
}}
/* a base: body, rim, special kit and number */
function drawBase(g,b,t,o){const x=b.x,y=b.y,r=b.r,own=o.own,c=OC[own],dk=ODK[own],sc=o.sc||1;
 g.save();g.translate(x,y);g.scale(sc,sc);
 g.fillStyle='rgba(60,40,20,.28)';ell(g,2,r*.62,r*1.08,r*.5);
 /* rim and teeth */
 const teeth=6+b.sz*2;g.fillStyle=dk;dot(g,0,3,r);
 const body=(col,cd)=>{g.fillStyle=cd;dot(g,0,1.5,r);for(let i=0;i<teeth;i++){const a=i/teeth*TAU+.2;g.save();g.translate(Math.cos(a)*r*.93,Math.sin(a)*r*.93+1);g.rotate(a);rr(g,-3.5,-4,7,8,2.5);g.fill();g.restore()}
  g.fillStyle=col;dot(g,0,0,r*.86);const hl=g.createLinearGradient(0,-r,0,r);hl.addColorStop(0,'rgba(255,255,255,.38)');hl.addColorStop(.55,'rgba(255,255,255,0)');g.fillStyle=hl;dot(g,0,0,r*.86);
  g.fillStyle='rgba(0,0,0,.14)';dot(g,0,1.5,r*.62);g.fillStyle=shade(col,.12);dot(g,0,0,r*.6)};
 body(c,dk);
 if(o.flood){const f=o.flood,pc=OC[f.prev];g.save();g.beginPath();g.arc(0,0,r*1.05,0,TAU);g.clip();
  g.fillStyle=pc;g.beginPath();g.rect(-r*2,-r*2,r*4,r*4);g.arc(Math.cos(f.ang)*r,Math.sin(f.ang)*r,f.u*r*2.3,0,TAU,true);g.fill('evenodd');g.restore();
  g.strokeStyle=`rgba(255,255,255,${1-f.u})`;g.lineWidth=4;g.beginPath();g.arc(Math.cos(f.ang)*r,Math.sin(f.ang)*r,f.u*r*2.3,0,TAU);g.save();g.beginPath();g.arc(0,0,r,0,TAU);g.clip();g.restore();g.stroke()}
 /* specials */
 if(b.kind===K_ARM){g.strokeStyle='#d7dce6';g.lineWidth=3.2;g.beginPath();g.arc(0,0,r*.86,0,TAU);g.stroke();g.strokeStyle='#7c8496';g.lineWidth=1.2;g.beginPath();g.arc(0,0,r*.86+1.8,0,TAU);g.stroke();
  g.fillStyle='#eef1f6';for(let i=0;i<8;i++){const a=i/8*TAU;dot(g,Math.cos(a)*r*.86,Math.sin(a)*r*.86,1.5)}}
 if(b.kind===K_FAST){for(let i=0;i<3;i++){const a=-Math.PI/2+(i-1)*.7,lx=Math.cos(a)*r*.98,ly=Math.sin(a)*r*.98,sw=Math.sin(t*3+i)*.15;g.save();g.translate(lx,ly);g.rotate(a+Math.PI/2+sw);g.fillStyle='#3d8f3a';ell(g,0,-6,3.6,7);g.fillStyle='#6cc25c';ell(g,-.6,-6.5,2.4,5.6);g.restore()}}
 if(b.kind===K_TOW){g.save();g.rotate(o.aim==null?-Math.PI/2:o.aim);const k=o.kick||0;g.fillStyle='#3a3f4e';rr(g,r*.2-k*4,-3.6,r*.95,7.2,3);g.fill();g.fillStyle='#5b6275';rr(g,r*.2-k*4,-3.6,r*.95,3,2);g.fill();g.fillStyle='#2a2e39';dot(g,r*1.12-k*4,0,3.6);g.restore();
  g.fillStyle='#4b5163';dot(g,0,0,r*.5);g.fillStyle='#5f6679';dot(g,0,-1,r*.44)}
 /* garrison gauge */
 if(own){const f=clamp(o.n/b.cap,0,1);g.strokeStyle='rgba(43,29,58,.35)';g.lineWidth=3;g.beginPath();g.arc(0,0,r+5,0,TAU);g.stroke();
  g.strokeStyle=f>=1?'#fff6c8':'rgba(255,255,255,.9)';g.lineCap='round';g.beginPath();g.arc(0,0,r+5,-Math.PI/2,-Math.PI/2+TAU*f);g.stroke();g.lineCap='butt'}
 /* number */
 const px=[15,18,21][b.sz]*(1+(o.pop||0)*.45);label(g,String(Math.max(0,Math.floor(o.n))),0,b.kind===K_TOW?1:.5,px,'#fff',INK,4);
 /* link slots */
 if(own===1||o.slots){const m=b.maxL,used=o.used||0;for(let i=0;i<m;i++){const sx=(i-(m-1)/2)*9,sy=r+12;g.fillStyle=INK;dot(g,sx,sy,3.6);g.fillStyle=i<used?'#fff':'rgba(255,255,255,.25)';dot(g,sx,sy,2.3)}}
 g.restore();
 /* under attack pulse */
 if(o.hit>0){const u=(t*4)%1;g.strokeStyle=`rgba(255,${own===1?60:240},${own===1?60:240},${o.hit*(1-u)})`;g.lineWidth=3;g.beginPath();g.arc(x,y,r+8+u*10,0,TAU);g.stroke()}}
/* a link: a soft road with marching chevrons and an arrowhead */
function drawLink(g,l,t,alpha){const c=OC[l.own],x1=l.x0,y1=l.y0,x2=l.x0+l.ux*l.L,y2=l.y0+l.uy*l.L,a=alpha==null?1:alpha;
 g.globalAlpha=a;g.lineCap='round';g.strokeStyle='rgba(60,40,20,.18)';g.lineWidth=12;g.beginPath();g.moveTo(x1,y1+2);g.lineTo(x2,y2+2);g.stroke();
 g.strokeStyle=ODK[l.own];g.globalAlpha=a*.55;g.lineWidth=11;g.beginPath();g.moveTo(x1,y1);g.lineTo(x2,y2);g.stroke();g.strokeStyle=OLT[l.own];g.globalAlpha=a*.75;g.lineWidth=7;g.beginPath();g.moveTo(x1,y1);g.lineTo(x2,y2);g.stroke();g.globalAlpha=a;
 g.save();g.translate(x1,y1);g.rotate(Math.atan2(l.uy,l.ux));g.strokeStyle='rgba(255,255,255,.75)';g.lineWidth=2;g.lineJoin='round';
 const off=(t*V*.6)%20;for(let s=off;s<l.L-14;s+=20){g.beginPath();g.moveTo(s-3,-3.5);g.lineTo(s+1,0);g.lineTo(s-3,3.5);g.stroke()}
 g.fillStyle=c;g.strokeStyle=INK;g.lineWidth=2;g.beginPath();g.moveTo(l.L+1,0);g.lineTo(l.L-11,-7.5);g.lineTo(l.L-8,0);g.lineTo(l.L-11,7.5);g.closePath();g.fill();g.stroke();
 g.restore();g.globalAlpha=1}
function drawUnits(g,l,t){const S=unitSprites()[l.own],u=l.u;for(let k=0;k<u.length;k++){const s=u[k];if(s<0)continue;
 const ph=s*.28+l.id,x=l.x0+l.ux*s-l.uy*Math.sin(ph*.5)*1.4,y=l.y0+l.uy*s+l.ux*Math.sin(ph*.5)*1.4-Math.abs(Math.sin(ph))*3;
 blit(g,S[(Math.floor(ph/Math.PI))&1],x,y,1.3)}}

/* ---------- game ---------- */
const fmt=s=>{s=Math.max(0,Math.floor(s));return Math.floor(s/60)+':'+String(s%60).padStart(2,'0')};
const Swarm={
 Sim,Brain,Careless,CAREFUL,aiParams,aiFromX,arcX,LEVELS,LEVELSB,WHB,ARC,levelData,SZ,
 tune(o){if(o.V)V=o.V;if(o.RATE)RATE=o.RATE;if(o.TOW_R)TOW_R=o.TOW_R},
 bestLine(){const s=store.get(AP.big&&AP.big()&&LEVELSB.length?'swarmStarsBig':'swarmStars',0);return s?`Best ${'★'.repeat(s)}${'☆'.repeat(3-s)}`:''},
 begin(arc){this.arc=arc||null;this.big=!arc&&!!(AP.big&&AP.big())&&LEVELSB.length>0;this.lkey=this.big&&AP.lvKey?AP.lvKey('swarm'):'swarmLevel';this.level=arc?arc.level:store.get(this.lkey,1);this.tries=0;this.setup()},
 lv(){if(this.arc){const r=this.arc.round;return ARC.length?ARC[(r-1)%ARC.length]:levelData(1)}return levelData(this.level,this.big)},
 setup(){const L=this.level,lv=this.lv();this.tries=(this.tries||0)+1;this.fx=new FX();this.t=0;this.shake=0;this.endT=0;this.ended=false;this.drag=null;this.swipe=null;this.pan=null;this.camGo=null;this.chips=[];this.banner=null;this.loseT=0;this.WH=this.big?WHB:LH;
  this.view=lv.b.map(()=>({n:0,pop:0,flood:null,kick:0,lastN:0}));this.clashS=0;this.feedS=0;
  const seed=(this.arc?9000+this.arc.round*31:L*1009+this.tries*7)+((Math.random()*1e6)|0);
  this.sim=new Sim(lv,seed,(...a)=>this.onEv(...a),this.arc?'enemies':'all');this.limit=this.arc?60:0;
  const P=this.arc?aiFromX(arcX(this.arc.round)):aiParams(L,this.big),R=rng(seed+5);for(let f=2;f<=4;f++)if(this.sim.alive(f))this.sim.ai.push(new Brain(f,P,R));
  this.sim.bases.forEach((b,i)=>{this.view[i].n=this.view[i].lastN=b.n});
  this.bgKey=this.arc?'a'+((this.arc.round-1)%Math.max(1,ARC.length)):(this.big?'b':'l')+L;if(this.bgK!==this.bgKey){this.bg=field(lv,(this.arc?this.arc.round:L)*77+3+(this.big?5:0),this.WH);this.bgK=this.bgKey}
  this.cam=0;if(this.big){const me=this.sim.bases.find(b=>b.own===1);this.setCam(me?me.y-560:this.WH)}
  const tip=this.arc?['Wipe out every rival base within 60 s.','Drag from a blue base to send troops.']:TIPS[L];this.tip=tip?{lines:tip,t:0,dur:this.arc?5:L===1?1e9:9}:null;this.hand=L===1&&!this.arc;this.acted=false;
  this.tipBase=this.tipFocus(L);
  hud('Swarm Front',this.arc?'Wipe out every rival in 60 s':(this.big?'Big · Level ':'Level ')+L,this.arc?'1:00':'0:00');dock(null)},
 tipFocus(L){const B=this.sim.bases;const k={3:b=>b.sz===2&&b.own===0,5:null,7:b=>b.kind===K_FAST,9:b=>b.kind===K_ARM,13:b=>b.kind===K_TOW}[L];if(!k)return -1;const b=B.find(k);return b?b.i:-1},
 onEv(k,a,b,c,d){const s=this.sim,fx=this.fx,V_=this.view;
  if(k==='link'){if(a.own===1){sfx.tap();this.acted=true}}
  else if(k==='cut'){if(a.own===1&&b!=='lost'){sfx.whoosh();const mx=a.x0+a.ux*a.L/2,my=a.y0+a.uy*a.L/2;fx.puff(mx,my,'rgba(255,255,255,.9)',5,50,4)}}
  else if(k==='feed'){V_[a.i].pop=Math.max(V_[a.i].pop,.25);if(a.own===1&&this.feedS<=0){this.feedS=.09;sfx.pop(Math.min(12,Math.floor(a.n/5)))}}
  else if(k==='hit'){V_[a.i].pop=.35;const ang=Math.atan2(b.uy,b.ux),x=a.x-Math.cos(ang)*a.r,y=a.y-Math.sin(ang)*a.r;fx.puff(x,y,OC[b.own],1,40,3);if(Math.random()<.35)fx.puff(x,y,'rgba(255,255,255,.9)',1,60,2)}
  else if(k==='flip'){const v=V_[a.i],quiet=this.t-(v.said||-9)<.9;if(!quiet)v.said=this.t;v.flood={prev:b,ang:Math.atan2(-c.uy,-c.ux),u:0};v.pop=.6;v.n=a.n;
   fx.ring(a.x,a.y,a.r+4,OC[a.own]);fx.ring(a.x,a.y,a.r+14,'#fff');fx.burst(a.x,a.y,[OC[a.own],OLT[a.own],'#fff'],18,180);
   if(a.own===1){sfx.size();if(!quiet)fx.text(a.x,a.y-a.r-16,d?'Joins you!':b===0?'Captured!':'Taken!','#fff',17,1);this.shake=Math.max(this.shake,.12)}
   else if(b===1){sfx.nope();if(!quiet)fx.text(a.x,a.y-a.r-16,'Lost!','#ffb3b3',17,1);this.shake=Math.max(this.shake,.25)}
   else sfx.pop(1)}
  else if(k==='clash'){fx.burst(a,b,['#fff6a0','#fff',OC[c],OC[d]],3,110);if(this.clashS<=0){this.clashS=.12;sfx.tick()}}
  else if(k==='shot'){const v=V_[a.i];v.kick=1;fx.puff(b,c,'rgba(255,255,255,.95)',3,50,3);fx.add({k:'ring',x:b,y:c,size:6,c:'#ffd56a',life:.3,ky:1});this.tracers=this.tracers||[];this.tracers.push({x1:a.x+Math.cos(a.aim)*a.r,y1:a.y+Math.sin(a.aim)*a.r,x2:b,y2:c,t:0})}
  else if(k==='win'){const n0=fx.p?fx.p.length:0;fx.confetti();if(this.cam&&fx.p)for(let i=n0;i<fx.p.length;i++)fx.p[i].y+=this.cam;sfx.win()}
  else if(k==='lose'){this.shake=.5;sfx.lose();this.banner={t:0,txt:'All bases lost'}}},
 /* input */
 baseAt(p,ext){let best=null,bd=1e9;for(const b of this.sim.bases){const d=Math.hypot(p.x-b.x,p.y-b.y);if(d<Math.max(b.r+(ext||12),32)&&d<bd){bd=d;best=b}}return best},
 linkAt(p){let best=null,bd=18;for(const l of this.sim.links){if(l.dead||l.own!==1)continue;const dx=p.x-l.x0,dy=p.y-l.y0,s=clamp(dx*l.ux+dy*l.uy,0,l.L),d=Math.hypot(dx-l.ux*s,dy-l.uy*s);if(d<bd){bd=d;best=l}}return best},
 /* pointer events arrive in screen space; the world is scrolled by cam on Big boards */
 setCam(c){this.cam=clamp(c,0,Math.max(0,this.WH-LH))},
 wp(p){return{x:p.x,y:p.y+(this.cam||0)}},
 chipAt(p){for(const c of this.chips)if(Math.hypot(p.x-c.x,p.y-c.y)<28)return c;return null},
 dragAim(){const d=this.drag,w=this.wp({x:d.px,y:d.py});d.x=w.x;d.y=w.y;if(Math.hypot(w.x-d.sx,w.y-d.sy)>12)d.moved=true;const h=this.baseAt(w,22);d.hov=h&&h!==d.from?h:null},
 down(sp){const s=this.sim;if(!s||s.over)return;
  if(this.big){const c=this.chipAt(sp);if(c){this.camGo=c.b;sfx.tap();return}}
  const p=this.wp(sp),b=this.baseAt(p);
  if(b&&b.own===1){this.drag={from:b,x:p.x,y:p.y,sx:p.x,sy:p.y,px:sp.x,py:sp.y,hov:null,moved:false};sfx.tap();return}
  if(this.big){this.pan={y0:sp.y,c0:this.cam,sx:p.x,sy:p.y,moved:false};this.camGo=null;return}
  this.swipe={pts:[[p.x,p.y]],sx:p.x,sy:p.y}},
 move(sp){const p=this.wp(sp);if(this.drag){const d=this.drag;d.px=sp.x;d.py=sp.y;this.dragAim()}
  else if(this.pan){const q=this.pan;if(Math.abs(sp.y-q.y0)>8)q.moved=true;if(q.moved){this.setCam(q.c0-(sp.y-q.y0));Swarm.panned=true}}
  else if(this.swipe){const w=this.swipe,q=w.pts[w.pts.length-1];if(Math.hypot(p.x-q[0],p.y-q[1])>4){w.pts.push([p.x,p.y]);this.swipeCut(q[0],q[1],p.x,p.y)}}},
 up(){const s=this.sim;if(!s)return;
  if(this.drag){const d=this.drag;this.drag=null;if(s.over)return;
   if(d.hov){const r=s.link(d.from.i,d.hov.i,1);
    if(r==='blocked'){sfx.nope();this.fx.text(d.hov.x,d.hov.y-d.hov.r-18,'Wall in the way','#ffd0d0',15,1.2);this.flashWall(d.from,d.hov)}
    else if(r==='same'){this.fx.text(d.hov.x,d.hov.y-d.hov.r-18,'Already linked','#fff',14,.9)}
    else if(r==='notmine'){sfx.nope()}}
   else if(!d.moved){const o=s.outLinks(d.from.i);if(o.length){o.forEach(l=>s.cut(l,'tap'));this.fx.text(d.from.x,d.from.y-d.from.r-18,o.length>1?'Links cut':'Link cut','#fff',14,.9)}}
   return}
  if(this.pan){const q=this.pan;this.pan=null;if(!q.moved&&!s.over){const l=this.linkAt({x:q.sx,y:q.sy});if(l)s.cut(l,'tap')}return}
  if(this.swipe){const w=this.swipe;this.swipe=null;if(w.pts.length<=2&&!w.cutAny){const l=this.linkAt({x:w.sx,y:w.sy});if(l)s.cut(l,'tap')}}},
 swipeCut(x1,y1,x2,y2){for(const l of this.sim.links){if(l.dead||l.own!==1)continue;if(segDist(x1,y1,x2,y2,l.x0,l.y0,l.x0+l.ux*l.L,l.y0+l.uy*l.L)<3){this.sim.cut(l,'swipe');this.swipe.cutAny=true}}},
 flashWall(a,b){const w=this.sim.walls.find(w=>segDist(a.x,a.y,b.x,b.y,w[0],w[1],w[2],w[3])<WALL_HALF);if(w)this.wallFlash={w,t:0}},
 update(dt){const s=this.sim;if(!s||!(dt>0))return;this.t+=dt;this.fx.update(dt);this.shake=Math.max(0,this.shake-dt);this.clashS-=dt;this.feedS-=dt;
  if(this.wallFlash){this.wallFlash.t+=dt;if(this.wallFlash.t>1)this.wallFlash=null}
  if(this.tracers){for(const q of this.tracers)q.t+=dt;this.tracers=this.tracers.filter(q=>q.t<.15)}
  if(this.tip){this.tip.t+=dt;if(this.tip.t>this.tip.dur||(this.level===1&&this.acted&&this.tip.t>1&&s.bases.filter(b=>b.own===1).length>1))this.tip.fade=(this.tip.fade||0)+dt;if(this.tip.fade>.4)this.tip=null}
  if(this.banner){this.banner.t+=dt}
  if(this.big){const d=this.drag;
   if(d&&!s.over){const top=104,bot=LH-80;if(d.py<top)this.setCam(this.cam-Math.min(520,(top-d.py)*6)*dt);else if(d.py>bot)this.setCam(this.cam+Math.min(520,(d.py-bot)*6)*dt);this.dragAim()}
   if(this.camGo){const tg=clamp(this.camGo.y-LH*.55,0,this.WH-LH);this.setCam(lerp(this.cam,tg,Math.min(1,dt*7)));if(Math.abs(this.cam-tg)<1){this.setCam(tg);this.camGo=null}}}
  if(!s.over){s.step(dt);
   if(this.limit&&s.t>=this.limit&&!s.over){s.over=-2;sfx.lose();this.banner={t:0,txt:"Time's up"}}
   const own=s.bases.filter(b=>b.own===1).length;
   if(this.arc)setPill(fmt(Math.ceil(this.limit-s.t)),this.limit-s.t<10);else setPill(fmt(s.t));
   setSub(this.arc?`${own}/${s.bases.length} bases`:`${this.big?'Big · ':''}Level ${this.level} · ${own}/${s.bases.length} bases`)}
  else{this.endT+=dt;if(this.endT>(s.over>0?1.6:1.3)&&!this.ended){this.ended=true;this.finish()}}
  s.bases.forEach((b,i)=>{const v=this.view[i];v.pop=Math.max(0,v.pop-dt*2.5);v.kick=Math.max(0,v.kick-dt*4);
   v.n=Math.abs(b.n-v.n)>8?lerp(v.n,b.n,Math.min(1,dt*10)):b.n;if(v.flood){v.flood.u+=dt/.45;if(v.flood.u>=1)v.flood=null}})},
 finish(){const s=this.sim,win=s.over>0,T=s.t;this.endT=-1e9;
  if(this.arc){AP.arcade.end(win,win?Math.round(60+(this.limit-T)*2.4):0);return}
  if(win){const lv=levelData(this.level,this.big),par=lv.par||90,stars=T<=par?3:T<=par*1.5?2:1,sk=this.big?'swarmStarsBig':'swarmStars';store.set(sk,Math.max(stars,store.get(sk,0)));this.level++;store.set(this.lkey,this.level);this.tries=0;
   modal({title:'Front secured!',stars,text:`All ${s.bases.length} bases are yours in ${fmt(T)}. Three stars at ${fmt(par)} or under.`,btns:[{t:'Next level',p:1,f:()=>this.setup()},{t:'Menu',f:()=>location.hash=''}]})}
  else modal({title:'Overrun',text:this.why(),btns:[{t:'Try again',p:1,f:()=>this.setup()},{t:'Menu',f:()=>location.hash=''}]})},
 why(){const s=this.sim,lo=s.lost,B=s.bases;
  const cnt=f=>B.filter(b=>b.own===f).length;let top=2;for(let f=3;f<5;f++)if(cnt(f)>cnt(top))top=f;
  let txt=lo?`${NAMES[lo.by]} took your last base at ${fmt(lo.t)}.`:'Your last base fell.';
  if(s.lostOut)txt+=` ${s.lostOut===1?'One of your bases fell':'Your bases fell '+s.lostOut+' times'} while streaming troops out: a linked base drains to zero. When a rival stream heads your way, tap the base to cut its links so it can hold.`;
  else if(cnt(top)>=4)txt+=` ${NAMES[top]} held ${cnt(top)} bases by the end. Every base grows troops, so grab neutrals early and hit rivals while they are small.`;
  else txt+=' Keep a guard on bases that face a rival, and gang up two links on one target.';
  if(this.big)txt+=' Red arrows at the screen edge mark your off-screen bases under attack: tap one to jump there.';
  return txt},
 draw(g){const s=this.sim;if(!s)return;const t=this.t,B=s.bases;
  g.save();if(this.shake>0){const m=this.shake*12;g.translate(rand(-m,m),rand(-m,m))}
  const cam=this.cam||0;if(cam)g.translate(0,-cam);
  if(cam){const S=this.bg.c.width/LW,y=Math.max(0,Math.round(cam)-8),h=Math.min(this.WH-y,LH+16);g.drawImage(this.bg.c,0,y*S,LW*S,h*S,0,y,LW,h)}else blit(g,this.bg,0,0);
  if(this.wallFlash){const w=this.wallFlash.w,u=this.wallFlash.t;g.strokeStyle=`rgba(255,70,70,${(1-u)*.8})`;g.lineWidth=WALL_HALF*2+8;g.lineCap='round';g.beginPath();g.moveTo(w[0],w[1]);g.lineTo(w[2],w[3]);g.stroke()}
  /* cannon ranges */
  for(const b of B)if(b.kind===K_TOW){g.fillStyle=b.own?`rgba(${b.own===1?'46,134,255':'255,71,87'},.07)`:'rgba(60,60,60,.05)';dot(g,b.x,b.y,TOW_R);g.strokeStyle=b.own?OC[b.own]:'rgba(90,90,90,.5)';g.globalAlpha=.45;g.lineWidth=1.5;g.setLineDash([5,6]);g.beginPath();g.arc(b.x,b.y,TOW_R,0,TAU);g.stroke();g.setLineDash([]);g.globalAlpha=1}
  /* links */
  for(const l of s.links)drawLink(g,l,t,l.dead?Math.max(0,1-(s.t-l.deadT)*3):1);
  /* drag preview */
  const d=this.drag;if(d&&d.moved){const a=d.from,tx=d.hov?d.hov.x:d.x,ty=d.hov?d.hov.y:d.y,bl=d.hov&&s.blk[a.i][d.hov.i];
   g.strokeStyle=bl?'rgba(255,80,80,.9)':'rgba(255,255,255,.95)';g.lineWidth=4;g.setLineDash([9,7]);g.lineDashOffset=-t*40;g.beginPath();g.moveTo(a.x,a.y);g.lineTo(tx,ty);g.stroke();g.setLineDash([]);
   if(d.hov){g.strokeStyle=bl?'#ff5050':'#fff';g.lineWidth=3;g.beginPath();g.arc(d.hov.x,d.hov.y,d.hov.r+10+Math.sin(t*10)*2,0,TAU);g.stroke();
    if(bl)label(g,'Wall in the way',clamp(d.hov.x,70,330),d.hov.y-d.hov.r-22,14,'#ffd0d0',INK,4);
    else if(s.outLinks(a.i).length>=a.maxL)label(g,'replaces its oldest link',clamp(d.hov.x,80,320),d.hov.y-d.hov.r-22,12,'#fff',INK,3)}}
  /* tracers */
  if(this.tracers)for(const q of this.tracers){g.strokeStyle=`rgba(255,230,140,${1-q.t/.15})`;g.lineWidth=2.5;g.beginPath();g.moveTo(q.x1,q.y1);g.lineTo(q.x2,q.y2);g.stroke()}
  /* bases */
  for(const b of B){const v=this.view[b.i];if(d&&d.from===b){g.fillStyle='rgba(255,255,255,.25)';dot(g,b.x,b.y,b.r+14+Math.sin(t*8)*2)}
   drawBase(g,b,t,{own:b.own,n:v.n,pop:v.pop,flood:v.flood,hit:b.hitT>0&&b.own?b.hitT/.45:0,aim:b.aim,kick:v.kick,used:s.outLinks(b.i).length})}
  /* troops on top */
  for(const l of s.links)drawUnits(g,l,t);
  this.fx.draw(g);
  g.restore();
  /* strength bar */
  const tot=[0,0,0,0,0];for(const b of B)if(b.own)tot[b.own]+=b.n;for(const l of s.links)tot[l.own]+=l.u.length;const sum=tot.reduce((a,b)=>a+b,0)||1;
  const bx=60,bw=280,by=LH-14;g.fillStyle='rgba(43,29,58,.8)';rr(g,bx-3,by-3,bw+6,12,6);g.fill();let x=bx;
  g.save();rr(g,bx,by,bw,6,3);g.clip();for(let f=1;f<5;f++){if(!tot[f])continue;const w=bw*tot[f]/sum;g.fillStyle=OC[f];g.fillRect(x,by,w,6);g.fillStyle='rgba(255,255,255,.35)';g.fillRect(x,by,w,2);x+=w}g.restore();
  /* Big: minimap rail, off-screen alerts, scroll hint */
  if(this.big)this.drawBigUI(g,t);
  /* tip panel */
  if(this.tip){const p=this.tip,a=Math.min(1,p.t/.3)*(1-(p.fade||0)/.4);g.globalAlpha=clamp(a,0,1);g.fillStyle='rgba(43,29,58,.86)';rr(g,22,62,356,48,14);g.fill();g.strokeStyle='#ffc312';g.lineWidth=2;rr(g,22,62,356,48,14);g.stroke();
   label(g,p.lines[0],200,77,14,'#fff',INK,0);label(g,p.lines[1]||'',200,97,13,'#ffe08a',INK,0);
   if(this.tipBase>=0){const b=B[this.tipBase],bb=Math.sin(t*6)*4-cam;g.fillStyle='#ffc312';g.strokeStyle=INK;g.lineWidth=2;g.beginPath();g.moveTo(b.x,b.y-b.r-8+bb);g.lineTo(b.x-9,b.y-b.r-22+bb);g.lineTo(b.x+9,b.y-b.r-22+bb);g.closePath();g.fill();g.stroke()}
   g.globalAlpha=1}
  /* level-1 hand */
  if(this.hand&&!this.acted&&!s.over){const me=B.find(b=>b.own===1);if(me){g.save();g.translate(0,-cam);let tg=null,bd=1e9;for(const b of B)if(b.own===0){const dd=Math.hypot(b.x-me.x,b.y-me.y);if(dd<bd){bd=dd;tg=b}}
   if(tg){const u=(t*.55)%1,e=AP.smooth(clamp((u-.15)/.6,0,1)),hx=lerp(me.x,tg.x,e),hy=lerp(me.y,tg.y,e);g.globalAlpha=u>.85?(1-u)/.15:1;
    if(e>0){g.strokeStyle='rgba(255,255,255,.8)';g.lineWidth=3;g.setLineDash([8,6]);g.beginPath();g.moveTo(me.x,me.y);g.lineTo(hx,hy);g.stroke();g.setLineDash([])}
    g.save();g.translate(hx+6,hy+8);g.fillStyle='#fff';g.strokeStyle=INK;g.lineWidth=2;rr(g,-6,0,12,22,6);g.fill();g.stroke();rr(g,-6,10,22,18,8);g.fill();g.stroke();g.restore();g.globalAlpha=1}g.restore()}}
  /* banner */
  if(this.banner){const b=this.banner,a=Math.min(1,b.t/.2);g.globalAlpha=a;g.fillStyle='rgba(43,29,58,.78)';g.fillRect(0,330,LW,64);g.fillStyle='#ff4757';g.fillRect(0,330,LW,3);g.fillRect(0,391,LW,3);label(g,b.txt,200,363,32,'#fff',INK,6);g.globalAlpha=1}
 },
 drawBigUI(g,t){const s=this.sim,B=s.bases,cam=this.cam,WH=this.WH,y0=70,y1=LH-28,k=(y1-y0)/WH;
  /* rail: the whole map squeezed into a strip on the right, with the visible window */
  g.fillStyle='rgba(43,29,58,.35)';rr(g,391,y0-3,8,y1-y0+6,4);g.fill();
  g.fillStyle='rgba(255,255,255,.35)';rr(g,390,y0+cam*k,10,LH*k,5);g.fill();
  for(const b of B){g.fillStyle=OC[b.own];dot(g,395,y0+b.y*k,1.6+b.sz*.5)}
  /* alerts: own bases off screen with rival troops arriving, and the tip's focus base */
  this.chips=[];if(s.over)return;const hint=!Swarm.panned&&!this.drag,inc=s.incoming(),top=88+(this.tip?44:0)+(hint?36:0),bot=LH-46;
  const add=(b,kind)=>{const sy=b.y-cam;if(sy>70&&sy<LH-40)return;const up=sy<=70,x=clamp(b.x,30,366),y=up?top:bot;if(this.chips.some(c=>c.y===y&&Math.abs(c.x-x)<44))return;this.chips.push({x,y,b,up,kind})};
  for(const b of B)if(b.own===1){let e=0;for(let o=2;o<5;o++)e+=inc[b.i][o];if(e>0||b.hitT>0)add(b,'alert')}
  if(this.tip&&this.tipBase>=0)add(B[this.tipBase],'tip');
  for(const c of this.chips){const pul=c.kind==='alert'?.5+.5*Math.sin(t*9):1,col=c.kind==='alert'?'#ff4757':'#ffc312';
   g.fillStyle='rgba(43,29,58,.85)';dot(g,c.x,c.y,19);g.strokeStyle=col;g.globalAlpha=.6+.4*pul;g.lineWidth=3;g.beginPath();g.arc(c.x,c.y,19,0,TAU);g.stroke();g.globalAlpha=1;
   g.save();g.translate(c.x,c.y+(c.up?-11:11));if(!c.up)g.scale(1,-1);g.fillStyle=col;g.beginPath();g.moveTo(0,-7);g.lineTo(7,1);g.lineTo(-7,1);g.closePath();g.fill();g.restore();
   label(g,String(Math.max(0,Math.floor(c.b.n))),c.x,c.y+(c.up?4:-4),13,'#fff',INK,3)}
  if(hint){const a=.75+.25*Math.sin(t*3),hy=this.tip?116:66;g.globalAlpha=a;g.fillStyle='rgba(43,29,58,.72)';rr(g,70,hy,260,30,15);g.fill();label(g,'Drag empty ground to scroll the map',200,hy+15,13,'#fff',INK,0);g.globalAlpha=1}},
 art(g,t){g.fillStyle='#ecd8a6';g.fillRect(0,0,320,180);g.lineCap='round';for(let i=0;i<9;i++){g.strokeStyle=i%2?'rgba(255,250,230,.5)':'rgba(180,140,80,.18)';g.lineWidth=2.5;const x=(i*67)%320,y=(i*41)%180;g.beginPath();g.moveTo(x-25,y);g.quadraticCurveTo(x,y-8,x+25,y);g.stroke()}
  {const R=rng(7);for(let i=0;i<26;i++){const x=R()*320,y=R()*180;g.fillStyle='rgba(120,90,50,.28)';ell(g,x,y,2+R()*2,1.4+R())}
   for(const[x,y]of[[22,40],[300,168],[118,170]]){g.fillStyle='rgba(60,40,20,.2)';ell(g,x+2,y+1,7,2.4);g.fillStyle='#5f9e55';rr(g,x-3,y-16,6,17,3);g.fill();rr(g,x-9,y-10,4,7,2);g.fill();rr(g,x-9,y-6,7,3,1.5);g.fill();rr(g,x+5,y-13,4,8,2);g.fill();rr(g,x+2,y-8,7,3,1.5);g.fill()}
   drawWallSeg(g,[84,26,128,34],rng(3))}
  g.save();g.translate(0,8);
  const fake=(x,y,sz,kind)=>({x,y,sz,r:SZ[sz].r,cap:SZ[sz].cap,maxL:SZ[sz].L,kind:kind||0,i:0});
  const A=fake(60,118,2),Bb=fake(258,52,1),N=fake(160,78,0),C=fake(250,138,0,K_FAST);
  const cyc=(t*.22)%1,own=cyc<.55?0:1,nN=own?Math.floor((cyc-.55)*40):Math.max(0,Math.floor(12-cyc*22));
  const mk=(a,b,o)=>{const d=Math.hypot(b.x-a.x,b.y-a.y),ux=(b.x-a.x)/d,uy=(b.y-a.y)/d,L=d-a.r-b.r;return{id:a.x+b.y,own:o,ux,uy,L,x0:a.x+ux*a.r,y0:a.y+uy*a.r,u:[]}};
  const l1=mk(A,N,1),l2=mk(Bb,N,2),l3=mk(A,C,1);
  for(const[l,k]of[[l1,0],[l2,4],[l3,2]])for(let s=(t*V+k*7)%22;s<l.L;s+=22)l.u.push(s);
  /* clash mid-way when both stream at the neutral: show red flowing toward it */
  for(const l of[l1,l2,l3])drawLink(g,l,t);
  if(own){/* captured: red now meets blue head-on */}
  const sc=.92;g.save();g.scale(1,1);
  drawBase(g,A,t,{own:1,n:38+Math.floor(t*.8)%20,pop:0,used:2});drawBase(g,Bb,t,{own:2,n:24,pop:0,hit:own?.6:0});
  drawBase(g,N,t,{own,n:nN,pop:((t*2.1)%1)<.2?.4:0,flood:cyc>.55&&cyc<.62?{prev:0,ang:Math.PI*.8,u:(cyc-.55)/.07}:null});drawBase(g,C,t,{own:0,n:6});g.restore();
  for(const l of[l1,l2,l3])drawUnits(g,l,t);
  if(cyc>.55&&cyc<.72){const u=(cyc-.55)/.17;g.globalAlpha=Math.min(1,(1-u)*3);label(g,'Captured!',N.x,N.y-N.r-14-u*14,15,'#fff',INK,4);g.globalAlpha=1}
  const sp=(t*3)%1;g.fillStyle=`rgba(255,246,160,${1-sp})`;for(let i=0;i<4;i++){const a=i*1.6+t;dot(g,N.x+Math.cos(a)*(N.r+4+sp*8),N.y+Math.sin(a)*(N.r+4+sp*8),2)}
  g.restore()}
};
AP.register('swarm',Swarm,{big:true,title:'Swarm Front',blurb:'Drag from your bases to send a marching stream of troops at neighbours. Tap a link to cut it. Gang up on strong garrisons, grab neutrals before your rivals do, and own every base on the map.'});
})();
