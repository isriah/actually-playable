'use strict';
/* KNOT NOW: ropes plugged into a pegboard lie in a tangle. Drag plugs to free holes until no two ropes cross. */
(()=>{
const{$,LW,LH,TAU,COL,rnd,rand,clamp,lerp,smooth,shuffle,store,shade,rr,dot,ell,label,sprite,blit,sfx,FX,toast,modal,closeModal,hud,setSub,setPill,dock,dockSet}=AP;
const NEAR=11;                     /* a plug may not sit this close to somebody else's rope line */
const NS=18;                       /* segments per drawn rope */
const RCOL=[...COL,'#8a5a3c','#5a64a8'];
const BX=12,BY=138,BW=376,BH=558;  /* the pegboard */
const eob=u=>1+2.2*Math.pow(u-1,3)+1.2*Math.pow(u-1,2);

/* ---- own little synth; respects the shell's mute switch ---- */
let AC=null;
function snd(f,d,type='sine',v=.05,f2=0,delay=0){if(store.get('mute',false))return;try{AC=AC||new(window.AudioContext||window.webkitAudioContext)();if(AC.state==='suspended')AC.resume();const t=AC.currentTime+delay,o=AC.createOscillator(),gn=AC.createGain();o.type=type;o.frequency.setValueAtTime(f,t);if(f2)o.frequency.exponentialRampToValueAtTime(f2,t+d);gn.gain.setValueAtTime(v,t);gn.gain.exponentialRampToValueAtTime(.0001,t+d);o.connect(gn).connect(AC.destination);o.start(t);o.stop(t+d+.03)}catch(e){}}
const PENT=[523,587,659,784,880,1047,1175,1319,1568,1760];
const S={
 grab:()=>{snd(300,.06,'triangle',.05,420);snd(1400,.03,'sine',.02)},
 plug:()=>{snd(210,.08,'triangle',.08,120);snd(760,.04,'square',.02,0,.01)},
 back:()=>snd(260,.1,'triangle',.05,170),
 chime:k=>{const f=PENT[clamp(k,0,9)];snd(f,.32,'sine',.06,0,.05);snd(f*1.5,.4,'sine',.035,0,.11);snd(f*2,.5,'triangle',.02,0,.17)},
 unlock:()=>{snd(900,.05,'square',.03);snd(1300,.09,'triangle',.05,0,.06)},
 zip:i=>snd(500+i*60,.16,'sawtooth',.02,1500+i*90,i*.07)
};

/* ================= puzzle logic (pure; also used by the headless tests) ================= */
function rng32(a){return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
function segX(ax,ay,bx,by,cx,cy,dx,dy){const d1=(bx-ax)*(cy-ay)-(by-ay)*(cx-ax),d2=(bx-ax)*(dy-ay)-(by-ay)*(dx-ax);if(d1*d2>=0)return false;const d3=(dx-cx)*(ay-cy)-(dy-cy)*(ax-cx),d4=(dx-cx)*(by-cy)-(dy-cy)*(bx-cx);return d3*d4<0}
function xPt(ax,ay,bx,by,cx,cy,dx,dy){const t=((cx-ax)*(dy-cy)-(cy-ay)*(dx-cx))/((bx-ax)*(dy-cy)-(by-ay)*(dx-cx));return[ax+(bx-ax)*t,ay+(by-ay)*t]}
function ptSeg(x,y,x1,y1,x2,y2){const dx=x2-x1,dy=y2-y1,l=dx*dx+dy*dy,t=l?clamp(((x-x1)*dx+(y-y1)*dy)/l,0,1):0;return Math.hypot(x-x1-dx*t,y-y1-dy*t)}
/* P: pegs px/py/alive, ropes ra/rb (plug ids), plugs pos (peg), pr (ropes on the plug), lock 0 free 1 locked 2 keyed (key = rope), open, occ (peg -> plug) */
function rx(P,i,j){const a=P.ra[i],b=P.rb[i],c=P.ra[j],d=P.rb[j];if(a===c||a===d||b===c||b===d)return false;const q=P.pos,X=P.px,Y=P.py;return segX(X[q[a]],Y[q[a]],X[q[b]],Y[q[b]],X[q[c]],Y[q[c]],X[q[d]],Y[q[d]])}
function adjOf(P){const n=P.n,A=new Array(n).fill(0);for(let i=0;i<n;i++)for(let j=i+1;j<n;j++)if(rx(P,i,j)){A[i]|=1<<j;A[j]|=1<<i}return A}
function cnt(A){let c=0;for(let v of A)while(v){v&=v-1;c++}return c/2}
function rowUpd(P,A,i){for(let j=0;j<P.n;j++){if(j===i)continue;if(rx(P,i,j)){A[i]|=1<<j;A[j]|=1<<i}else{A[i]&=~(1<<j);A[j]&=~(1<<i)}}}
/* would plug p sitting in (free) peg keep every plug clear of every foreign rope line? */
function legal(P,p,peg){const x=P.px[peg],y=P.py[peg],q=P.pos,X=P.px,Y=P.py;
 for(let r=0;r<P.n;r++){const a=P.ra[r],b=P.rb[r];if(a===p||b===p)continue;if(ptSeg(x,y,X[q[a]],Y[q[a]],X[q[b]],Y[q[b]])<NEAR)return false}
 for(const r of P.pr[p]){const o=P.ra[r]===p?P.rb[r]:P.ra[r],ox=X[q[o]],oy=Y[q[o]];for(let s=0;s<P.np;s++){if(s===p||s===o)continue;if(ptSeg(X[q[s]],Y[q[s]],x,y,ox,oy)<NEAR)return false}}
 return true}
function doMove(P,p,peg){P.occ[P.pos[p]]=-1;P.pos[p]=peg;P.occ[peg]=p}
function movable(P,p){return P.lock[p]===0||(P.lock[p]===2&&P.open[p]===1)}
function refreshOpen(P,A){let ch=false;for(let p=0;p<P.np;p++)if(P.lock[p]===2&&!P.open[p]&&A[P.key[p]]===0){P.open[p]=1;ch=true}return ch}
function cloneP(P){return Object.assign({},P,{pos:P.pos.slice(),occ:P.occ.slice(),open:P.open.slice()})}
/* lower bound on moves: a maximal matching in the crossing graph needs one rope moved per edge; a ring moves two ropes */
function hLow(P,A){let used=0,m=0;for(let i=0;i<P.n;i++){if(used>>i&1)continue;const v=A[i]&~used;if(v){used|=1<<i|(v&-v);m++}}return m?Math.max(1,m-P.nring):0}
/* exact minimum vertex cover of the crossing graph, given up once it passes lim (then 99) */
function vcMin(A,n,lim){let i=0;while(i<n&&!A[i])i++;if(i===n)return 0;if(lim<=0)return 99;
 const j=31-Math.clz32(A[i]&-A[i]);let best=99;
 for(let w=0;w<2;w++){const v=w?j:i,B=A.slice(),m=~(1<<v);for(let k=0;k<n;k++)B[k]&=m;B[v]=0;const r=1+vcMin(B,n,Math.min(lim,best-1)-1);if(r<best)best=r}
 return best}
/* iterative-deepening search over plug moves; exact minimum when it finishes inside the budget */
function solve(P,maxD,budget,lean){const A0=adjOf(P);if(!cnt(A0))return{sol:[],done:true};
 let nodes=0,aborted=false;const path=[],NP=P.px.length;
 function dfs(A,g,bound,seen){
  const c0=lean?cnt(A):0;
  for(let p=0;p<P.np;p++){if(!movable(P,p))continue;const from=P.pos[p];
   if(lean){let x=0;for(const r of P.pr[p])x|=A[r];if(!x)continue}
   for(let peg=0;peg<NP;peg++){if(!P.alive[peg]||P.occ[peg]>=0)continue;
    if(++nodes>budget){aborted=true;return false}
    if(!legal(P,p,peg))continue;
    doMove(P,p,peg);const B=A.slice();for(const r of P.pr[p])rowUpd(P,B,r);
    const hh=lean&&cnt(B)>c0?99:hLow(P,B);let ok=false;
    if(hh===0){path.push([p,peg]);ok=true}
    else if(g+1+hh<=bound&&vcMin(B,P.n,bound-g-1+P.nring)<90){const snap=P.open;P.open=snap.slice();refreshOpen(P,B);
     const k=P.pos.join(',')+'|'+P.open.join('');const s=seen.get(k);
     if(s===undefined||s>g+1){seen.set(k,g+1);path.push([p,peg]);ok=dfs(B,g+1,bound,seen);if(!ok)path.pop()}
     P.open=snap}
    doMove(P,p,from);
    if(ok)return true;if(aborted)return false}}
  return false}
 for(let bound=hLow(P,A0);bound<=maxD;bound++){if(dfs(A0,0,bound,new Map()))return{sol:path.slice(),done:true,nodes};if(aborted)return{sol:null,done:false,nodes}}
 return{sol:null,done:true,nodes}}
/* the obvious strategy: always make the move that removes the most crossings */
function greedyStep(P,A,R){const c0=cnt(A);let best=0,list=[];
 for(let p=0;p<P.np;p++){if(!movable(P,p))continue;const from=P.pos[p];
  for(let peg=0;peg<P.px.length;peg++){if(!P.alive[peg]||P.occ[peg]>=0||!legal(P,p,peg))continue;
   doMove(P,p,peg);const B=A.slice();for(const r of P.pr[p])rowUpd(P,B,r);const d=c0-cnt(B);doMove(P,p,from);
   if(d>best){best=d;list=[[p,peg]]}else if(d===best&&d>0)list.push([p,peg])}}
 return list.length?list[Math.floor(R()*list.length)]:null}
function greedy(P0,cap,R){const P=cloneP(P0),A=adjOf(P),path=[];refreshOpen(P,A);let m=0;
 while(cnt(A)>0){if(m>=cap)return{ok:false,moves:m,why:'cap'};const mv=greedyStep(P,A,R);if(!mv)return{ok:false,moves:m,why:'stuck'};
  doMove(P,mv[0],mv[1]);path.push(mv);for(const r of P.pr[mv[0]])rowUpd(P,A,r);refreshOpen(P,A);m++}
 return{ok:true,moves:m,path}}
/* difficulty dials */
function params(L){const i=Math.min(L,20)-1,x=L>20?Math.min(2,Math.floor((L-20)/6)):0;return{
 n:[3,3,4,4,5,5,6,6,6,7,7,7,8,8,8,9,9,9,10,10][i],
 cols:L<=6?4:5,rows:L<=2?4:L<=12?5:6,
 k:[1,2,3,3,4,4,5,5,5,6,6,6,7,7,7,8,8,8,9,9][i]+x,
 spare:[9,8,8,7,7,6,6,6,5,5,5,4,4,3,3,3,2,2,2,2][i],chain:L<12?0:.6,
 locks:[0,0,0,0,0,1,1,1,2,2,2,2,3,3,3,3,4,4,4,4][i],
 rings:L<8?0:L<14?1:2,keyed:L<10?0:1}}
/* move cap: none on levels 1-3, then about twice the best known answer, tightening to about 1.15x (never less than +2) by level 20 */
function capOf(L,min){if(L<=3)return 0;const f=2-.85*(Math.min(L,20)-4)/16;return Math.max(min+2,Math.ceil(min*f-1e-9))}
/* how often the obvious greedy player runs dry (no move lowers the crossing count): the share of levels' worth of 'think ahead' */
function stuckRate(P,seed,N){const R=rng32(seed^0x5bd1e995);let s=0;for(let i=0;i<N;i++)if(!greedy(P,99,R).ok)s++;return s/N}
function gTarget(L){return L<5?0:L<12?.14+(L-5)*.048:Math.min(.93,.5+(L-13)*.058)}
function score(L,P){const tm=Math.min(params(L).k,Math.round(1+L*.3));return-Math.abs(P.gs-gTarget(L))*12-Math.abs(P.min-tm)*2+(P.exact?1:0)}
/* the jittered peg grid: the first draws from a level's random stream */
function pegs(R,pm){const{cols,rows}=pm,sx=Math.min(98,284/(cols-1)),sy=Math.min(112,456/(rows-1)),x0=200-sx*(cols-1)/2,y0=418-sy*(rows-1)/2,px=[],py=[];
 for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){px.push(x0+c*sx+(R()*2-1)*5+(r%2?6:-6));py.push(y0+r*sy+(R()*2-1)*6+(c%2?4:-4))}
 return[px,py]}
/* one candidate level: a solved layout, scrambled by k plug moves, trimmed of spare holes, then solved again for the true minimum */
function build(L,seed,budget){const R=rng32(seed),pm=params(L),ri=(a)=>Math.floor(R()*a);
 const{n}=pm,[px,py]=pegs(R,pm);
 const NP=px.length;let P=null;
 lay:for(let at=0;at<60;at++){const occ=new Array(NP).fill(-1),ra=[],rb=[],pos=[],pr=[];let nring=0;
  const ringAt=pm.rings>1?[1,4]:pm.rings?[1]:[];
  for(let i=0;i<n;i++){let ok=false;const ring=ringAt.includes(i);
   for(let c=0;c<260&&!ok;c++){let a,pa=-1;
    if(ring){pa=R()<.5?ra[i-1]:rb[i-1];a=pos[pa]}else{a=ri(NP);if(occ[a]>=0)continue}
    const b=ri(NP);if(b===a||occ[b]>=0)continue;
    const ax=px[a],ay=py[a],bx=px[b],by=py[b],d=Math.hypot(bx-ax,by-ay);if(d<64||d>(c<120?215:330))continue;
    let bad=false;
    for(let r=0;r<i&&!bad;r++){const u=pos[ra[r]],v=pos[rb[r]],sh=ra[r]===pa||rb[r]===pa;
     if(!sh&&segX(ax,ay,bx,by,px[u],py[u],px[v],py[v]))bad=true;
     else if(ptSeg(bx,by,px[u],py[u],px[v],py[v])<NEAR||(!sh&&ptSeg(ax,ay,px[u],py[u],px[v],py[v])<NEAR))bad=true}
    for(let s=0;s<pos.length&&!bad;s++)if(s!==pa&&ptSeg(px[pos[s]],py[pos[s]],ax,ay,bx,by)<NEAR)bad=true;
    if(bad)continue;
    if(ring){nring++;pr[pa].push(i)}else{pa=pos.length;pos.push(a);occ[a]=pa;pr.push([i])}
    const pb=pos.length;pos.push(b);occ[b]=pb;pr.push([i]);ra.push(pa);rb.push(pb);ok=true}
   if(!ok)continue lay}
  P={n,np:pos.length,px,py,alive:new Array(NP).fill(true),ra,rb,pos,occ,pr,nring,lock:pos.map(()=>0),key:pos.map(()=>-1),open:pos.map(()=>0)};break}
 if(!P)return null;
 /* padlocks: never more than one end of a rope, never a ring */
 {const c=[];for(let p=0;p<P.np;p++)if(P.pr[p].length===1)c.push(p);for(let i=c.length-1;i>0;i--){const j=ri(i+1);[c[i],c[j]]=[c[j],c[i]]}
  const used=new Set();let nl=0;for(const p of c){if(nl>=pm.locks)break;const r=P.pr[p][0];if(used.has(r))continue;used.add(r);P.lock[p]=1;nl++}}
 /* scramble: each chosen plug moves once, to one of the holes that adds the most crossings */
 const order=[];for(let p=0;p<P.np;p++)if(P.lock[p]===0)order.push(p);for(let i=order.length-1;i>0;i--){const j=ri(i+1);[order[i],order[j]]=[order[j],order[i]]}
 const rev=[],homes=new Set();
 /* late levels (chain>0): plugs are scrambled into holes other plugs have just left, so few holes stay free and the way back has to be done in order */
 let fresh=0;
 for(const p of order){if(rev.length>=pm.k)break;const from=P.pos[p],c0=cnt(adjOf(P));let cand=[];const ch=[],nw=[];
  for(let peg=0;peg<NP;peg++){if(P.occ[peg]>=0)continue;const hm=homes.has(peg);if(!pm.chain&&hm&&R()<.5)continue;if(!legal(P,p,peg))continue;doMove(P,p,peg);const c=cnt(adjOf(P));doMove(P,p,from);if(c>c0){cand.push([c,peg]);(hm?ch:nw).push([c,peg])}}
  if(pm.chain){cand=fresh>=pm.spare?ch:!nw.length||ch.length&&R()<pm.chain?ch:nw}
  if(!cand.length)continue;cand.sort((a,b)=>b[0]-a[0]);const pick=cand[ri(Math.min(3,cand.length))];
  if(!homes.has(pick[1]))fresh++;
  doMove(P,p,pick[1]);homes.add(from);rev.unshift([p,from])}
 if(!rev.length)return null;
 /* take away spare holes the known solution does not need */
 {const extra=[];let fh=0;for(let peg=0;peg<NP;peg++)if(P.occ[peg]<0){if(homes.has(peg))fh++;else extra.push(peg)}
  for(let i=extra.length-1;i>0;i--){const j=ri(i+1);[extra[i],extra[j]]=[extra[j],extra[i]]}
  const keep=Math.max(0,pm.spare-fh);for(let i=keep;i<extra.length;i++)P.alive[extra[i]]=false}
 let res=solve(P,rev.length,budget),sol=rev,exact=false;if(res.sol){sol=res.sol;exact=true}
 else{/* search ran out: tighten the known answer with a few runs of the greedy player */
  const G0=rng32(seed^0x2545f491);for(let i=0;i<10;i++){const r=greedy(P,sol.length-1,G0);if(r.ok)sol=r.path}}
 /* a chained plug: stays shut until a certain rope has been untangled (picked so the known solution still works) */
 if(pm.keyed){const Q=cloneP(P),A=adjOf(Q),A0=A.slice();let freed=0,best=null;
  sol.forEach(([p,peg],t)=>{if(t>0&&Q.lock[p]===0&&Q.pr[p].length===1&&!sol.slice(0,t).some(m=>m[0]===p)){for(let r=0;r<Q.n;r++)if(freed>>r&1&&A0[r]&&!Q.pr[p].includes(r)&&(!best||t>=best.t))best={t,p,r}}
   doMove(Q,p,peg);for(const r of Q.pr[p])rowUpd(Q,A,r);for(let r=0;r<Q.n;r++)if(!A[r])freed|=1<<r});
  if(best){P.lock[best.p]=2;P.key[best.p]=best.r}}
 P.sol=sol;P.min=sol.length;P.exact=exact;P.k=rev.length;P.cap=capOf(L,P.min);P.start=cnt(adjOf(P));
 P.gs=stuckRate(P,seed,16);P.seed=seed;
 return P}
/* levels 1-24 use seeds picked offline so the climb is smooth (greedy play fails a little more each level); others choose among a few candidates */
const SEEDJ=[0,2,0,1,85,319,287,298,228,6,372,112,8,344,267,194,95,96,293,138,53,150,50,120];
const seedOf=(L,j,base)=>(base*2654435761>>>0)+L*7919+j*104729+17,budOf=L=>L>12?26000:40000;
/* finished layouts baked offline from pick(): solo levels 1-40, and 8 arcade layouts (bases 1-8) for each arcade level 3-13; anything else falls back to the search */
const BAKE=[
[7936,[0,2,4],[1,3,5],[9,12,13,0,4,8],[14],"000000",[],[1,1],1,1,0],
[225313,[0,2,4],[1,3,5],[5,14,13,10,15,9],[4,8],"000000",[],[0,3,4,0],1,2,0],
[23774,[0,2,4,6],[1,3,5,7],[17,5,10,12,11,4,16,3],[1,2,7,8],"00000000",[],[0,0,6,6],1,3,0],
[136422,[0,2,4,6],[1,3,5,7],[18,5,6,7,3,17,2,15],[1,8,9,11,19],"00000000",[],[3,0,4,4],1,3,0],
[8941577,[0,2,4,6,8],[1,3,5,7,9],[3,4,0,5,2,18,13,19,16,1],[11,15,17],"0000000000",[],[0,8,2,7,5,3],1,4,0],
[33456082,[0,2,4,6,8],[1,3,5,7,9],[16,6,18,4,9,13,3,17,12,7],[0,1,2,15],"0000000100",[],[0,5,2,8,8,11],1,4,0],
[30112673,[0,2,4,6,8,10],[1,3,5,7,9,11],[8,1,15,3,23,22,5,4,13,2,9,10],[0,6,7,18,19,20,24],"000010000000",[],[3,11,6,3,9,12],1,5,0.3125],
[31272611,[0,1,3,5,7,9],[1,2,4,6,8,10],[22,16,2,3,12,11,23,7,8,15,4],[0,1,9,13,18,20,21,24],"00000100000",[],[1,5,3,6,9,3],1,5,0.125],
[23949500,[0,1,3,5,7,9],[1,2,4,6,8,10],[6,10,13,22,7,23,5,16,0,1,20],[3,4,8,11,12,15,18,19,21],"10001000000",[],[1,2,6,9,7,5],1,5,0.25],
[707581,[0,0,3,5,7,9,11],[1,2,4,6,8,10,12],[22,13,6,16,3,18,15,12,11,8,10,5,21],[4,7,9,14,17,23,24],"0011000000020",[11,4],[0,0,1,1,4,20,11,19],1,6,0.375],
[39046314,[0,0,3,5,7,9,11],[1,2,4,6,8,10,12],[3,10,19,11,5,18,12,20,6,17,14,13,23],[2,4,7,9,16,22,24],"0000010000021",[11,5],[0,1,3,0,9,3,11,11],1,6,0.3125],
[11824693,[0,0,3,5,7,9,11],[1,2,4,6,8,10,12],[22,13,6,19,7,4,15,21,18,17,3,9,20],[0,1,2,8,10,11,16,24],"0200010010000",[1,5],[0,5,4,22,10,14,1,3],1,6,0.3125],
[940796,[0,0,3,5,7,9,11,13],[1,2,4,6,8,10,12,14],[13,27,10,14,0,22,9,18,6,21,4,17,15,26,7],[1,5,8,11,12,16,19,20,24,25,29],"001000001002100",[11,7],[13,3,10,26,5,4,0,23,11,22],0,7,0.5],
[36137659,[0,0,3,5,6,8,10,12],[1,2,4,6,7,9,11,13],[13,6,22,8,25,28,14,10,5,18,0,23,26,7],[1,4,9,12,15,16,17,19,20,21,24,27,29],"01000001002100",[10,7],[4,2,13,25,6,11,2,7,10,14],0,7,0.5],
[28081445,[0,0,3,5,6,8,10,12],[1,2,4,6,7,9,11,13],[15,9,4,13,5,1,14,17,7,21,10,29,18,11],[0,2,3,6,8,12,16,19,20,22,24,25,27],"00000001002101",[10,7],[8,26,0,7,5,28,6,15,10,23],0,7,0.6875],
[20444147,[0,1,3,5,5,8,10,12,14],[1,2,4,6,7,9,11,13,15],[15,14,19,23,25,16,7,9,5,21,26,8,13,0,11,22],[1,2,3,4,6,10,12,17,20,27,29],"0001002000011000",[6,6],[0,18,7,15,10,9,6,24,5,26,7,28],0,8,0.5],
[10083895,[0,1,3,5,5,8,10,12,14],[1,2,4,6,7,9,11,13,15],[6,27,18,8,26,10,12,13,4,3,7,16,0,21,1,28],[5,9,14,15,17,19,20,22,23,24,25,29],"2011000010000001",[0,8],[4,2,5,11,14,26,10,10,13,7,0,21],0,6,0.75],
[10196543,[0,0,3,5,5,8,10,12,14],[1,2,4,6,7,9,11,13,15],[4,22,15,25,2,12,3,1,11,8,16,24,5,9,17,29],[0,6,7,10,13,14,18,19,20,23,26,28],"0102100000001001",[3,8],[0,21,8,4,13,11,10,9,7,16,3,1],0,7,0.8125],
[30836075,[0,1,3,5,6,8,10,12,14,16],[1,2,4,6,7,9,11,13,15,17],[13,22,8,11,4,6,17,7,23,12,5,15,9,16,18,1,26,2],[0,3,10,14,19,20,21,25,27,28],"000211001000000001",[3,8],[15,29,13,24,6,1,2,17,16,8,0,26,3,13],0,8,1],
[14610999,[0,1,3,5,5,8,10,12,14,16],[1,2,4,6,7,9,11,13,15,17],[23,10,8,25,7,6,29,14,17,19,11,22,2,21,24,28,18,20],[1,3,4,5,9,12,13,16,26,27],"001000000201011000",[9,9],[3,0,12,25,16,15,5,18,0,6,9,23,5,19],0,9,0.9375],
[5716953,[0,0,3,5,5,8,10,12,14,16],[1,2,4,6,7,9,11,13,15,17],[1,22,15,18,11,26,17,25,20,29,4,5,3,12,28,13,14,2],[0,6,7,8,10,16,19,21,24,27],"000100012001100000",[8,9],[17,9,10,2,15,4,14,13,6,23,8,28,0,17],0,7,1],
[15883585,[0,0,3,5,6,8,10,12,14,16],[1,2,4,6,7,9,11,13,15,17],[26,17,4,13,12,21,18,2,20,19,23,10,22,3,28,11,14,0],[1,5,6,7,8,15,16,25,27,29],"010100000200101000",[9,9],[10,9,15,24,2,23,6,11,11,4,13,18,17,3,9,10],0,8,1],
[5418604,[0,1,3,5,6,8,10,12,14,16],[1,2,4,6,7,9,11,13,15,17],[18,7,20,13,15,11,24,9,22,6,25,1,27,23,3,26,10,17],[0,2,4,5,8,12,14,16,19,28],"000001010021010000",[10,8],[1,21,6,7,15,24,2,26,16,20,14,29,8,10,10,3],0,8,0.9375],
[12757553,[0,1,3,5,5,8,10,12,14,16],[1,2,4,6,7,9,11,13,15,17],[3,27,0,15,12,17,7,24,20,8,2,21,18,5,13,19,14,22],[1,6,10,11,16,23,25,26,28,29],"000010010000210001",[12,9],[11,9,10,4,0,21,8,3,2,20,3,2,16,15,12,0],0,8,1],
[512179,[0,0,3,5,6,8,10,12,14,16],[1,2,4,6,7,9,11,13,15,17],[1,9,22,16,17,19,12,15,10,23,3,14,13,26,5,21,4,18],[0,2,7,8,11,20,25,27,28,29],"010002000110000010",[5,9],[8,24,15,10,12,21,17,13,0,18,11,1,5,6],0,7,1],
[205911,[0,0,3,5,5,8,10,12,14,16],[1,2,4,6,7,9,11,13,15,17],[16,15,13,27,9,22,19,24,5,28,17,8,29,0,3,20,1,14],[2,4,7,10,11,12,21,23,25,26],"011100000000001020",[16,7],[15,6,7,20,8,24,4,18,10,9,6,17,12,5,16,19],0,8,1],
[842204,[0,0,3,5,6,8,10,12,14,16],[1,2,4,6,7,9,11,13,15,17],[10,22,18,8,19,21,25,1,24,15,5,6,17,4,20,28,0,11],[2,3,7,9,13,14,23,26,27,29],"010001000101000020",[16,8],[0,12,7,16,8,10,14,24,12,1,16,20],0,6,1],
[954852,[0,0,3,5,5,8,10,12,14,16],[1,2,4,6,7,9,11,13,15,17],[13,1,5,3,27,19,22,6,25,7,18,21,28,14,2,15,12,23],[0,8,9,10,16,17,20,24,26,29],"000210000001000101",[3,9],[12,4,16,28,14,11,5,12,7,19,8,2,10,25,0,6,3,18],0,9,1],
[962771,[0,0,3,5,6,8,10,12,14,16],[1,2,4,6,7,9,11,13,15,17],[24,20,27,28,17,2,3,13,14,7,10,16,4,11,5,15,19,12],[1,6,8,18,21,22,23,25,26,29],"010001010000100200",[15,7],[6,0,13,3,15,11,0,15],1,4,1],
[342316,[0,1,3,5,5,8,10,12,14,16],[1,2,4,6,7,9,11,13,15,17],[11,29,20,9,12,18,13,22,16,15,6,10,0,23,14,19,4,27],[1,3,5,7,8,21,24,25,26,28],"001000001000010021",[16,7],[3,2,5,9,12,18,1,17,16,29],1,6,0.9375],
[350235,[0,1,3,5,6,8,10,12,14,16],[1,2,4,6,7,9,11,13,15,17],[26,2,18,22,8,7,5,23,4,11,27,3,13,20,12,16,9,24],[0,1,6,10,14,15,17,21,25,29],"101001000002001000",[11,8],[1,28,7,2,13,23,11,20],1,9,1],
[358154,[0,0,3,5,6,8,10,12,14,16],[1,2,4,6,7,9,11,13,15,17],[27,25,18,19,12,6,16,8,23,9,0,28,17,7,3,13,10,20],[1,4,5,14,15,21,22,24,26,29],"000010000010200110",[12,8],[11,2,9,28,14,9,6,11,12,3],0,5,1],
[470802,[0,1,3,5,5,8,10,12,14,16],[1,2,4,6,7,9,11,13,15,17],[23,28,4,8,19,7,10,20,11,21,17,6,13,9,1,25,24,3],[2,5,12,14,15,16,18,22,27,29],"000000002110001001",[8,9],[15,0,2,26,16,4,3,24,8,25,5,11],0,6,1],
[897637,[0,1,3,5,6,8,10,12,14,16],[1,2,4,6,7,9,11,13,15,17],[18,23,0,15,22,4,13,21,11,5,6,20,14,8,19,7,24,16],[2,3,9,10,12,17,25,27,28,29],"102100000100000001",[2,8],[11,1,6,20,5,26,16,13,2,24],0,8,0.9375],
[591369,[0,0,3,5,5,8,10,12,14,16],[1,2,4,6,7,9,11,13,15,17],[12,16,1,3,4,28,24,25,20,7,2,10,29,8,6,19,5,18],[0,11,13,14,15,17,21,22,26,27],"000100200101000100",[6,9],[14,9,16,23,10,5,8,2,6,20],0,7,0.6875],
[1018204,[0,0,3,5,6,8,10,12,14,16],[1,2,4,6,7,9,11,13,15,17],[23,15,28,18,7,17,3,26,16,20,10,9,5,12,1,25,11,0],[4,6,8,13,14,19,21,24,27,29],"001010000010010020",[16,8],[1,22,11,15,5,2,7,9,14,26,16,1],0,6,0.75],
[607207,[0,1,3,5,6,8,10,12,14,16],[1,2,4,6,7,9,11,13,15,17],[20,16,18,3,1,19,2,26,23,12,7,11,0,14,15,27,8,24],[4,6,9,10,17,21,22,25,28,29],"100010010000201000",[12,9],[15,5,8,13,16,27,12,8,6,23],0,5,0.875],
[1034042,[0,0,3,5,6,8,10,12,14,16],[1,2,4,6,7,9,11,13,15,17],[16,23,27,26,15,9,22,25,8,17,4,14,7,29,6,20,10,5],[0,1,2,12,13,18,19,21,24,28],"000000021010001010",[7,8],[13,11,0,29,4,16,11,3,7,14],0,7,0.75],
[623045,[0,1,3,5,6,8,10,12,14,16],[1,2,4,6,7,9,11,13,15,17],[20,29,2,10,12,26,24,3,17,19,6,27,25,22,0,9,21,7],[1,4,5,11,14,15,16,18,23,28],"000000010100100102",[17,8],[5,13,13,26,2,22,6,2,14,8,0,24,11,0,17,27],0,8,1],
[630964,[0,0,3,5,5,8,10,12,14,16],[1,2,4,6,7,9,11,13,15,17],[10,27,24,14,3,12,8,15,6,13,17,20,22,9,7,18,4,28],[1,2,5,16,19,21,23,25,26,29],"010010000010200010",[12,9],[6,11,3,0,14,14,17,7,12,8,0,22],0,6,0.9375]];
const BAKE_ARC=[
[[2654459535,[0,2,4,6],[1,3,5,7],[13,12,4,17,16,1,2,8],[6,14,15,19],"00000000",[],[2,3,4,0],1,3,0],
 [1013928000,[0,2,4,6],[1,3,5,7],[11,5,15,2,7,8,4,9],[3,12,14,19],"00000000",[],[0,0,4,13],1,3,0],
 [3668363761,[0,2,4,6],[1,3,5,7],[2,18,3,17,16,15,1,0],[4,9,12,14],"00000000",[],[0,7,4,11],1,3,0],
 [2027832226,[0,2,4,6],[1,3,5,7],[16,14,15,13,0,18,11,19],[4,5,6,8],"00000000",[],[0,1,2,12],1,3,0],
 [387300691,[0,2,4,6],[1,3,5,7],[4,15,7,10,18,3,11,16],[1,5,6,17],"00000000",[],[0,14,4,0],1,3,0],
 [3041736452,[0,2,4,6],[1,3,5,7],[10,14,13,7,16,18,11,12],[3,4,6,8],"00000000",[],[0,15,2,0],1,3,0],
 [1401204917,[0,2,4,6],[1,3,5,7],[16,1,10,8,17,6,13,15],[0,2,9,14],"00000000",[],[0,3,4,4],1,3,0],
 [4055640678,[0,2,4,6],[1,3,5,7],[6,17,19,5,13,10,8,15],[0,3,4,7],"00000000",[],[0,11,2,1,6,18],1,3,0]],
[[2654467454,[0,2,4,6],[1,3,5,7],[17,6,10,5,7,12,1,18],[0,2,8,14,15],"00000000",[],[0,3,2,4,4,9],1,3,0],
 [1013935919,[0,2,4,6],[1,3,5,7],[2,4,10,1,6,0,7,12],[5,9,13,15,16],"00000000",[],[0,8,2,2],1,3,0],
 [3668371680,[0,2,4,6],[1,3,5,7],[15,16,3,8,4,18,17,14],[0,1,2,9,10],"00000000",[],[0,6,4,7],1,3,0],
 [2027840145,[0,2,4,6],[1,3,5,7],[13,8,19,5,17,4,10,12],[1,3,7,15,16],"00000000",[],[1,0,6,8],1,3,0],
 [387308610,[0,2,4,6],[1,3,5,7],[12,11,4,15,3,16,10,9],[0,1,6,18,19],"00000000",[],[2,7,4,8],1,3,0],
 [3041744371,[0,2,4,6],[1,3,5,7],[14,13,1,5,2,17,16,11],[6,9,12,15,19],"00000000",[],[0,0,4,14],1,3,0],
 [1401212836,[0,2,4,6],[1,3,5,7],[4,10,5,9,16,6,0,13],[8,11,14,15,18],"00000000",[],[0,1,4,2],1,3,0],
 [4055648597,[0,2,4,6],[1,3,5,7],[9,8,1,12,3,2,13,0],[7,14,15,16,17],"00000000",[],[0,4,2,18],1,3,0]],
[[2654580102,[0,2,4,6,8],[1,3,5,7,9],[10,4,12,18,5,16,6,17,9,7],[0,2,15],"0000000000",[],[0,1,2,3,8,11],1,4,0],
 [1013943838,[0,2,4,6,8],[1,3,5,7,9],[9,2,10,4,6,8,17,16,18,1],[11,13,14],"0000000000",[],[0,3,2,0,4,5],1,4,0],
 [3668484328,[0,2,4,6,8],[1,3,5,7,9],[9,3,11,4,7,8,16,13,15,1],[0,17,18],"0000000000",[],[0,2,2,5,4,9],1,4,0],
 [2027952793,[0,2,4,6,8],[1,3,5,7,9],[4,11,10,7,19,6,12,2,1,9],[15,16,17],"0000000000",[],[0,13,4,3,6,0],1,4,0],
 [387316529,[0,2,4,6,8],[1,3,5,7,9],[4,3,17,2,16,11,5,1,13,18],[0,8,9],"0000000000",[],[0,6,2,10,4,7],1,4,0],
 [3041961748,[0,2,4,6,8],[1,3,5,7,9],[6,15,3,14,8,19,10,13,5,7],[1,12,17],"0000000000",[],[0,4,2,9,6,16],1,4,0],
 [1401534942,[0,2,4,6,8],[1,3,5,7,9],[10,4,18,8,12,19,5,16,17,2],[6,9,15],"0000000000",[],[0,0,2,1,4,3],1,4,0],
 [4055970703,[0,2,4,6,8],[1,3,5,7,9],[19,5,7,14,12,1,8,10,13,4],[3,15,18],"0000000000",[],[0,0,4,2,6,6],1,4,0]],
[[2654483292,[0,2,4,6,8],[1,3,5,7,9],[11,9,19,8,12,14,1,18,3,16],[0,2,6,10],"0000001000",[],[2,4,7,5,8,15],1,4,0],
 [1013951757,[0,2,4,6,8],[1,3,5,7,9],[16,6,19,14,11,5,10,1,7,18],[3,9,15,17],"0000000100",[],[0,0,6,2,8,4],1,4,0],
 [3668387518,[0,2,4,6,8],[1,3,5,7,9],[12,3,11,5,19,13,7,17,16,14],[1,4,8,15],"1000000000",[],[1,0,4,9,6,18],1,4,0.1875],
 [2027855983,[0,2,4,6,8],[1,3,5,7,9],[3,5,12,2,14,8,11,0,18,1],[7,9,16,19],"0010000000",[],[0,4,3,13,8,2],1,4,0],
 [387324448,[0,2,4,6,8],[1,3,5,7,9],[8,15,4,6,13,3,1,10,2,17],[5,9,11,19],"0000000001",[],[0,7,6,14,8,8],1,4,0],
 [3042074396,[0,2,4,6,8],[1,3,5,7,9],[13,10,12,14,5,18,2,17,9,7],[0,3,11,19],"0001000000",[],[0,15,4,13,6,16],1,4,0.0625],
 [1401542861,[0,2,4,6,8],[1,3,5,7,9],[11,9,12,14,18,1,3,16,17,0],[5,8,13,19],"0000001000",[],[1,2,2,6,7,7],1,4,0],
 [4055664435,[0,2,4,6,8],[1,3,5,7,9],[2,13,7,8,16,3,11,5,0,4],[1,10,15,19],"0100000000",[],[0,9,2,2,4,6],1,4,0]],
[[2654491211,[0,2,4,6,8,10],[1,3,5,7,9,11],[23,0,10,8,12,5,15,1,6,20,4,9],[2,7,16,18,21,22,24],"001000000000",[],[1,11,3,0,5,3],1,5,0],
 [1013959676,[0,2,4,6,8,10],[1,3,5,7,9,11],[7,16,12,2,9,10,4,3,0,14,13,8],[5,17,18,20,21,22,24],"000000000001",[],[0,1,4,15,8,9],1,5,0],
 [3668500166,[0,2,4,6,8,10],[1,3,5,7,9,11],[14,15,8,16,11,18,4,3,19,1,0,7],[6,10,12,13,21,22,24],"000000001000",[],[0,5,2,17,9,2],1,5,0],
 [2027863902,[0,2,4,6,8,10],[1,3,5,7,9,11],[9,10,16,12,2,13,5,18,19,20,7,23],[3,4,8,14,15,22,24],"000100000000",[],[0,1,6,9,8,6],1,5,0],
 [387332367,[0,2,4,6,8,10],[1,3,5,7,9,11],[7,17,18,22,5,24,1,3,13,15,23,12],[2,4,9,11,14,16,21],"000000100000",[],[0,19,5,0,10,6],1,5,0],
 [3041768128,[0,2,4,6,8,10],[1,3,5,7,9,11],[24,8,2,11,17,14,18,0,19,13,4,16],[1,3,6,9,10,21,23],"100000000000",[],[1,15,4,8,6,5],1,5,0],
 [1401236593,[0,2,4,6,8,10],[1,3,5,7,9,11],[5,11,2,10,0,13,15,4,22,23,17,1],[7,8,9,14,18,20,21],"000000001000",[],[0,3,4,12,10,0],1,5,0],
 [4055672354,[0,2,4,6,8,10],[1,3,5,7,9,11],[19,12,23,7,17,22,13,5,1,20,16,9],[0,2,4,8,11,14,15],"000100000000",[],[0,3,2,6,6,10],1,5,0]],
[[2654499130,[0,0,3,5,7,9],[1,2,4,6,8,10],[1,23,18,5,24,11,8,0,9,3,10],[4,12,14,15,16,20,21,22],"01000000000",[],[0,13,3,19,7,7],1,5,0],
 [1013967595,[0,1,3,5,7,9],[1,2,4,6,8,10],[20,7,1,15,16,5,21,17,10,11,22],[2,3,4,6,8,9,13,18],"00001000000",[],[0,0,5,14,9,19],1,5,0],
 [3668508085,[0,0,3,5,7,9],[1,2,4,6,8,10],[10,12,17,7,5,2,20,6,21,1,15],[3,8,9,11,18,19,22,23],"00010000000",[],[0,4,4,16,7,14],1,4,0],
 [2027871821,[0,1,3,5,7,9],[1,2,4,6,8,10],[21,17,22,11,23,16,19,13,5,6,24],[0,2,4,7,8,12,15,18],"00000100000",[],[1,10,4,17,9,23],1,5,0.0625],
 [387340286,[0,1,3,5,7,9],[1,2,4,6,8,10],[8,7,19,21,14,18,20,12,3,22,10],[0,1,6,9,15,17,23,24],"10000000000",[],[1,13,3,4,5,21],1,5,0],
 [3041880776,[0,1,3,5,7,9],[1,2,4,6,8,10],[19,23,14,0,8,3,6,24,18,2,11],[4,5,10,12,15,16,21,22],"00000000100",[],[1,7,3,9,5,0],1,4,0],
 [1401453970,[0,0,3,5,7,9],[1,2,4,6,8,10],[0,12,22,20,14,21,7,6,2,24,16],[3,4,8,9,10,11,13,15],"00100000000",[],[0,18,3,19,9,0],1,5,0.0625],
 [4055785002,[0,1,3,5,7,9],[1,2,4,6,8,10],[19,6,18,7,0,1,23,8,22,14,21],[2,3,5,9,10,12,15,16],"00100000000",[],[1,13,5,24,9,6],1,5,0]],
[[2655449610,[0,1,3,5,7,9],[1,2,4,6,8,10],[15,8,19,11,12,3,20,6,17,5,24],[0,1,4,7,9,10,16,18,23],"00100100000",[],[0,2,3,13,6,14,7,11],1,5,0],
 [1014184972,[0,1,3,5,7,9],[1,2,4,6,8,10],[14,15,12,11,18,1,22,2,19,0,17],[4,5,6,7,8,9,16,20,24],"00001000100",[],[0,10,1,23,3,13,5,15],1,5,0.125],
 [3668411275,[0,1,3,5,7,9],[1,2,4,6,8,10],[21,3,2,13,16,23,1,15,19,11,18],[0,7,8,10,14,17,20,22,24],"00101000000",[],[0,4,3,5,5,6,7,9],1,5,0],
 [2028717572,[0,1,3,5,7,9],[1,2,4,6,8,10],[13,20,7,11,22,8,21,17,12,18,10],[0,1,2,3,6,9,14,15,19],"00000100100",[],[1,4,10,23,6,10],1,5,0.1875],
 [387662392,[0,1,3,5,7,9],[1,2,4,6,8,10],[11,18,12,0,17,20,9,13,15,8,21],[3,4,5,6,10,14,19,23,24],"00000100010",[],[0,1,6,11,8,2,10,9],1,5,0],
 [3042935985,[0,1,3,5,7,9],[1,2,4,6,8,10],[1,24,21,16,8,15,23,13,6,17,2],[0,4,5,9,10,11,12,18,22],"00010000100",[],[0,14,4,20,6,1,9,3],1,5,0],
 [1401252431,[0,0,3,5,7,9],[1,2,4,6,8,10],[2,12,8,13,6,4,15,16,7,1,0],[3,10,11,14,17,18,21,22,23],"00000010001",[],[0,9,3,2,5,5],1,5,0],
 [4056211837,[0,1,3,5,7,9],[1,2,4,6,8,10],[11,22,1,19,0,16,3,20,18,2,5],[4,6,7,8,9,10,13,14,15],"10000000100",[],[4,12,9,0,1,2],1,5,0.0625]],
[[2654514968,[0,0,3,5,7,9,11],[1,2,4,6,8,10,12],[24,2,19,18,8,3,21,16,17,9,15,20,14],[0,4,6,10,11,13,23],"0010000000120",[11,5],[1,22,6,2,3,1,11,21],0,6,0.5],
 [1015135452,[0,1,3,5,7,9,11],[1,2,4,6,8,10,12],[13,6,20,7,4,15,9,18,10,8,17,16,1],[3,5,12,19,21,23],"0000012100000",[6,4],[1,22,8,14,6,0],1,6,0.5625],
 [3668733381,[0,0,3,5,7,9,11],[1,2,4,6,8,10,12],[16,1,24,21,8,0,23,18,14,15,3,20,2],[4,7,9,10,11,12,17],"0000100012000",[9,3],[0,5,2,6,5,13,9,16],1,6,0.3125],
 [2028830220,[0,1,3,5,7,9,11],[1,2,4,6,8,10,12],[3,11,18,10,4,15,1,2,16,6,5,0,17],[7,8,13,14,19,21,23],"0010000000120",[11,4],[0,9,5,3,7,15,11,20],1,6,0.0625],
 [387460853,[0,1,3,5,7,9,11],[1,2,4,6,8,10,12],[13,20,2,21,5,15,23,22,3,8,10,0,18],[4,7,11,12,14,17,24],"0000000012010",[9,4],[1,1,3,16,7,9,9,20],1,6,0.125],
 [3041896614,[0,0,3,5,7,9,11],[1,2,4,6,8,10,12],[16,9,4,5,18,17,6,22,2,13,10,15,1],[0,8,12,14,19,23,24],"0100000002010",[9,4],[0,3,3,16,7,7,9,5],1,6,0],
 [1401365079,[0,0,3,5,7,9,11],[1,2,4,6,8,10,12],[20,9,7,24,3,12,21,15,4,11,10,19,2],[0,5,6,8,17,18,23],"0100000010002",[12,4],[0,1,4,13,7,3,12,14],1,6,0.125],
 [4055905569,[0,0,3,5,7,9,11],[1,2,4,6,8,10,12],[17,1,23,15,8,4,16,21,3,0,13,7,10],[2,5,14,18,19,22,24],"0010000000201",[10,4],[0,9,5,17,7,4,10,6],1,6,0]],
[[2655255990,[0,0,3,5,7,9,11],[1,2,4,6,8,10,12],[3,23,9,14,11,6,16,0,17,18,2,21,4],[5,10,12,13,15,20],"0000001000021",[11,3],[0,19,3,1,7,7,11,3],1,6,0.0625],
 [1015143371,[0,0,3,5,7,9,11],[1,2,4,6,8,10,12],[12,5,6,11,1,0,17,7,10,2,21,4,15],[9,14,16,18,19,20,22],"0000001002100",[9,3],[0,3,5,8,3,0,9,12],1,6,0.0625],
 [3668950758,[0,1,3,5,7,9,11],[1,2,4,6,8,10,12],[4,17,2,24,18,14,5,23,19,16,8,13,0],[3,9,11,12,15,21],"0000100010020",[11,4],[1,7,6,20,3,22,11,6],0,6,0.3125],
 [2029047597,[0,1,3,5,7,9,11],[1,2,4,6,8,10,12],[10,7,23,21,3,14,6,18,15,0,2,24,5],[1,4,9,16,19,20,22],"1000000120000",[8,3],[1,11,3,7,8,12],1,6,0.125],
 [387887688,[0,1,3,5,7,9,11],[1,2,4,6,8,10,12],[20,21,4,10,2,0,13,17,3,14,5,1,24],[12,15,16,18,19,22,23],"0000001001002",[12,5],[2,6,5,4,10,9,12,0],1,6,0.25],
 [3042323449,[0,0,3,5,7,9,11],[1,2,4,6,8,10,12],[18,2,10,23,16,6,9,14,20,24,15,22,3],[0,4,7,8,11,13,17],"0000110000002",[12,4],[0,1,3,12,7,21,12,23],1,6,0.1875],
 [1401268269,[0,1,3,5,7,9,11],[1,2,4,6,8,10,12],[14,16,9,8,24,22,4,5,15,7,23,18,12],[0,1,2,3,6,13,19],"0000000002101",[9,3],[0,11,2,17,5,9,9,20],1,6,0.25],
 [4055808759,[0,0,3,5,7,9,11],[1,2,4,6,8,10,12],[15,4,17,2,14,7,23,11,12,6,20,5,24],[0,3,16,18,21,22],"0000001010020",[11,2],[0,8,2,9,11,13],1,6,0.4375]],
[[2655054451,[0,0,3,5,7,9,11],[1,2,4,6,8,10,12],[4,20,22,18,2,9,0,5,19,24,11,3,21],[1,6,8,10,12,13,15,17],"0000000010120",[11,2],[0,16,1,23,3,4,11,20],1,6,0.0625],
 [1015046561,[0,1,3,5,7,9,11],[1,2,4,6,8,10,12],[7,5,17,10,2,22,1,4,20,13,11,14,15],[0,3,6,8,12,16,21,23],"1000100000020",[11,5],[1,19,5,5,7,22,11,24],1,6,0.3125],
 [3669587051,[0,0,3,5,7,9,11],[1,2,4,6,8,10,12],[9,20,11,23,3,7,24,19,5,22,14,17,10],[0,1,2,4,8,13,15,18],"0000002101000",[6,6],[3,6,8,23,12,21,6,10],1,6,0.375],
 [2029055516,[0,1,3,5,7,9,11],[1,2,4,6,8,10,12],[17,2,22,6,13,5,14,11,4,8,10,3,21],[0,1,12,15,16,18,19,24],"0000010001200",[10,6],[1,23,11,20,7,9,6,11,10,7],0,5,0.0625],
 [387371962,[0,0,3,5,7,9,11],[1,2,4,6,8,10,12],[18,10,12,20,2,6,17,24,5,16,13,23,15],[0,3,4,7,8,9,11,22],"0010000020100",[8,6],[0,1,3,14,5,18,8,19],1,6,0.0625],
 [3042331368,[0,0,3,5,7,9,11],[1,2,4,6,8,10,12],[24,7,10,12,15,11,18,13,20,16,9,4,14],[0,1,3,5,8,17,22,23],"0000100000012",[12,4],[0,2,5,19,12,11],1,6,0.1875],
 [1401695104,[0,1,3,5,7,9,11],[1,2,4,6,8,10,12],[16,12,5,6,22,20,17,0,1,21,4,15,7],[9,11,13,14,18,19,23,24],"0000010012000",[9,6],[1,3,4,10,9,8],1,5,0.1875],
 [4056340323,[0,1,3,5,7,9,11],[1,2,4,6,8,10,12],[2,23,15,4,21,18,16,24,10,5,0,22,3],[1,7,8,11,12,14,17,20],"0000000011002",[12,4],[0,9,4,6,7,2,12,21],1,6,0.375]],
[[2655167099,[0,0,3,5,7,9,11,13],[1,2,4,6,8,10,12,14],[12,16,10,27,8,5,24,26,2,1,14,6,23,7,21],[0,3,4,11,13,15,17,19,22,25,29],"000010021000100",[7,6],[0,20,5,18,11,28,10,5,7,6],0,7,0],
 [1014216648,[0,0,3,5,7,9,11,13],[1,2,4,6,8,10,12,14],[1,17,10,23,14,2,15,18,19,28,20,0,9,5,26],[3,4,6,7,11,12,16,21,24,27,29],"001000001010020",[13,6],[0,8,3,13,5,22,13,25],1,7,0.375],
 [3668652409,[0,1,3,5,7,9,11,13],[1,2,4,6,8,10,12,14],[27,7,23,13,22,16,8,18,25,5,10,9,12,4,14],[0,1,3,11,19,20,21,24,26,28,29],"000010000101002",[14,4],[1,15,2,2,8,23,6,7,14,8],0,7,0.3125],
 [2028016145,[0,0,3,5,7,9,11,13],[1,2,4,6,8,10,12,14],[17,8,10,11,19,7,26,22,18,16,2,24,5,3,27],[0,1,4,6,9,12,21,23,25,28,29],"001000000121000",[10,7],[3,14,12,13,5,20,14,7,10,27],0,7,0.5625],
 [388112984,[0,1,3,5,7,9,11,13],[1,2,4,6,8,10,12,14],[24,5,23,10,12,19,25,2,29,7,21,28,6,16,3],[0,1,4,8,9,11,14,15,17,18,22],"100001010200000",[9,7],[1,26,12,27,14,20,8,6,9,13],0,7,0.4375],
 [3042444016,[0,0,3,5,7,9,11,13],[1,2,4,6,8,10,12,14],[23,1,24,5,7,28,3,13,15,21,4,10,27,2,20],[6,8,9,11,12,14,16,17,22,25,29],"001200100000010",[3,7],[10,26,14,4,7,20,5,19,3,13],0,7,0.4375],
 [1402017210,[0,0,3,5,7,9,11,13],[1,2,4,6,8,10,12,14],[20,17,2,21,4,5,28,24,25,3,26,15,23,9,0],[6,7,8,10,11,12,13,16,19,22,29],"000000000120101",[10,3],[0,14,2,18,4,20,5,27,10,2],1,7,0],
 [4056243513,[0,0,3,5,7,9,11,13],[1,2,4,6,8,10,12,14],[11,9,2,19,6,3,20,7,23,0,28,15,22,4,25],[5,8,13,14,16,17,18,21,24,27,29],"000000100000112",[14,3],[0,1,3,12,5,10,14,3],1,7,0.125]]];
function unbake(L,e){const[seed,ra,rb,pos,dead,lk,keys,sl,exact,k,gs]=e,pm=params(L),[px,py]=pegs(rng32(seed),pm),NP=px.length,np=pos.length,n=ra.length;
 const alive=new Array(NP).fill(true);for(const d of dead)alive[d]=false;const occ=new Array(NP).fill(-1);pos.forEach((g,p)=>occ[g]=p);
 const pr=[];for(let p=0;p<np;p++){pr.push([]);for(let r=0;r<n;r++)if(ra[r]===p||rb[r]===p)pr[p].push(r)}
 const key=pos.map(()=>-1);for(let i=0;i<keys.length;i+=2)key[keys[i]]=keys[i+1];
 const sol=[];for(let i=0;i<sl.length;i+=2)sol.push([sl[i],sl[i+1]]);
 const P={n,np,px,py,alive,ra,rb,pos,occ,pr,nring:pr.reduce((a,q)=>a+q.length-1,0),lock:[...lk].map(Number),key,open:pos.map(()=>0)};
 P.sol=sol;P.min=sol.length;P.exact=!!exact;P.k=k;P.cap=capOf(L,P.min);P.start=cnt(adjOf(P));P.gs=gs;P.seed=seed;return P}
function baked(L,base){const e=!base?BAKE[L-1]:base>=1&&base<=8&&BAKE_ARC[L-3]?BAKE_ARC[L-3][base-1]:null;return e?unbake(L,e):null}
function pick(L,base=0){{const b=baked(L,base);if(b)return b}
 if(!base&&SEEDJ[L-1]>=0){const P=build(L,seedOf(L,SEEDJ[L-1],0),budOf(L));if(P)return P}
 const J=L>=13?8:L>=5?12:4;let best=null,bs=-1e9;
 for(let j=0;j<J+12;j++){const P=build(L,seedOf(L,j,base),budOf(L));if(!P)continue;
  const sc=score(L,P);if(sc>bs){bs=sc;best=P}
  if(best&&(j>=J-1||bs>-2.5))break}
 return best}

/* ================= drawing ================= */
function trace(g,pts,n,dx,dy){g.beginPath();g.moveTo(pts[0]+dx,pts[1]+dy);for(let i=1;i<n;i++)g.lineTo(pts[i*2]+dx,pts[i*2+1]+dy)}
function drawRope(g,pts,n,col,w,glow,dim){if(n<2)return;g.lineCap='round';g.lineJoin='round';
 trace(g,pts,n,w*.3,w*.6);g.strokeStyle='rgba(60,32,8,.3)';g.lineWidth=w*1.3;g.stroke();
 if(glow>0){trace(g,pts,n,0,0);g.strokeStyle=shade(col,.6);g.globalAlpha=Math.min(1,glow)*.6;g.lineWidth=w*2.2;g.stroke();g.globalAlpha=1}
 trace(g,pts,n,0,0);g.strokeStyle=shade(col,-.52);g.lineWidth=w*1.28;g.stroke();
 g.strokeStyle=dim?shade(col,-.1):shade(col,.1);g.lineWidth=w*.92;g.stroke();
 /* twist stripes */
 g.strokeStyle=shade(col,-.3);g.lineWidth=w*.2;g.lineCap='butt';g.beginPath();let acc=w*.4;const step=w*.82,h=w*.4;
 for(let i=1;i<n;i++){const x0=pts[i*2-2],y0=pts[i*2-1],dx=pts[i*2]-x0,dy=pts[i*2+1]-y0,l=Math.hypot(dx,dy)||1,tx=dx/l,ty=dy/l;
  while(acc<l){const x=x0+tx*acc,y=y0+ty*acc;g.moveTo(x-ty*h+tx*h*.8,y+tx*h+ty*h*.8);g.lineTo(x+ty*h-tx*h*.8,y-tx*h-ty*h*.8);acc+=step}acc-=l}
 g.stroke();g.lineCap='round';
 trace(g,pts,n,-w*.08,-w*.26);g.strokeStyle='rgba(255,255,255,.42)';g.lineWidth=w*.17;g.stroke()}
function padlock(g,x,y,s,body){g.save();g.translate(x,y);g.scale(s,s);g.lineCap='round';
 g.strokeStyle='#2b1d3a';g.lineWidth=4.6;g.beginPath();g.arc(0,-3.4,4,Math.PI,0);g.stroke();g.strokeStyle='#eef1f7';g.lineWidth=2.4;g.beginPath();g.arc(0,-3.4,4,Math.PI,0);g.stroke();
 g.fillStyle='#2b1d3a';rr(g,-7.2,-4.2,14.4,12.4,3.6);g.fill();g.fillStyle=body;rr(g,-6,-3,12,10,2.6);g.fill();g.fillStyle='rgba(255,255,255,.35)';rr(g,-5,-2.2,10,2.6,1.3);g.fill();
 g.fillStyle='#2b1d3a';dot(g,0,1.4,1.7);g.fillRect(-.8,1.4,1.6,3.4);g.restore()}
function plugDraw(g,x,y,col,sc,lift,kind,keyCol){
 g.fillStyle='rgba(50,26,6,.3)';ell(g,x+1.5+lift*.5,y+3.5+lift,13.5*sc,12.5*sc);
 g.save();g.translate(x,y-lift*.4);g.scale(sc,sc);
 if(kind===3){/* brass ring joining two ropes */
  g.fillStyle='#6b4a12';dot(g,0,1.4,14.2);g.fillStyle='#e9b93c';dot(g,0,0,13.2);g.fillStyle='#ffe08a';dot(g,-.8,-1.2,11.4);g.fillStyle='#d9a52e';dot(g,0,.4,10.6);
  g.fillStyle='#6b4a12';dot(g,0,0,5.6);g.fillStyle='#2a1c0c';dot(g,0,.6,4.4);g.strokeStyle='rgba(255,255,255,.7)';g.lineWidth=1.6;g.lineCap='round';g.beginPath();g.arc(0,0,9.2,Math.PI*1.05,Math.PI*1.55);g.stroke()}
 else{const c=kind===1?'#98a2b6':col;
  g.fillStyle=shade(c,-.58);dot(g,0,1.6,13);
  const b=g.createRadialGradient(-3.5,-5,.8,0,0,12.5);b.addColorStop(0,shade(c,.62));b.addColorStop(.5,shade(c,.1));b.addColorStop(1,shade(c,-.26));g.fillStyle=b;dot(g,0,-.3,11.6);
  g.strokeStyle=shade(c,-.3);g.lineWidth=1.3;g.beginPath();g.arc(0,-.3,7.6,0,TAU);g.stroke();
  if(kind===1||kind===2)padlock(g,0,.6,1.02,kind===1?'#f1c644':keyCol);
  else{g.fillStyle=shade(c,-.42);dot(g,0,0,4.3);g.fillStyle=shade(c,.2);dot(g,-.5,-.7,2.9)}
  g.fillStyle='rgba(255,255,255,.62)';g.save();g.translate(-4.8,-6.6);g.rotate(-.65);ell(g,0,0,3.6,1.6);g.restore()}
 g.restore()}
function hole(g,x,y,on){if(!on){g.fillStyle='rgba(120,84,40,.22)';dot(g,x,y,3.2);return}
 g.fillStyle='rgba(255,255,255,.5)';dot(g,x,y+1.2,10.2);g.fillStyle='#6d4a26';dot(g,x,y,9.6);g.fillStyle='#2e1e12';dot(g,x,y+.9,7.8);g.fillStyle='#1c120b';dot(g,x,y+2,6)}
function hand(g,x,y,press){g.save();g.translate(x+3,y+4+press*3);g.rotate(-.4);g.translate(0,17);g.scale(1.15-press*.1,1.15-press*.1);
 g.lineJoin='round';g.beginPath();g.moveTo(-3.6,0);g.lineTo(-3.6,-15);g.quadraticCurveTo(0,-19.5,3.6,-15);g.lineTo(3.6,-4);g.quadraticCurveTo(13.5,-5,13.5,3);g.lineTo(12.5,12);g.quadraticCurveTo(10,19.5,2,19.5);g.lineTo(-3,19.5);g.quadraticCurveTo(-10,17,-11.5,8);g.quadraticCurveTo(-12.5,1.5,-7,3.5);g.lineTo(-3.6,6.5);g.closePath();
 g.strokeStyle='#2b1d3a';g.lineWidth=3.2;g.stroke();g.fillStyle='#fff';g.fill();g.restore()}
function boardFace(g,x,y,w,h,r){g.fillStyle='rgba(8,14,30,.35)';rr(g,x+2,y+7,w,h,r);g.fill();
 g.fillStyle='#6b4423';rr(g,x,y,w,h,r);g.fill();g.fillStyle='#93643a';rr(g,x+2,y+2,w-4,h-6,r-2);g.fill();
 const p=g.createLinearGradient(0,y,0,y+h);p.addColorStop(0,'#f6e7c8');p.addColorStop(1,'#e6d0a6');g.fillStyle=p;rr(g,x+8,y+8,w-16,h-18,r-6);g.fill();
 g.save();rr(g,x+8,y+8,w-16,h-18,r-6);g.clip();g.strokeStyle='rgba(150,105,50,.13)';g.lineWidth=1.4;
 for(let i=0;i<Math.ceil(h/17);i++){const yy=y+16+i*17;g.beginPath();g.moveTo(x,yy);g.bezierCurveTo(x+w*.3,yy+((i*37)%9)-4,x+w*.65,yy-((i*53)%11)+5,x+w,yy+((i*29)%7)-3);g.stroke()}
 g.fillStyle='rgba(255,255,255,.35)';g.fillRect(x+8,y+8,w-16,3);g.restore()}
let BG=null;
function bg(){return BG||(BG=sprite(LW,LH,0,0,g=>{
 const s=g.createLinearGradient(0,0,0,LH);s.addColorStop(0,'#2f5a78');s.addColorStop(1,'#1e3350');g.fillStyle=s;g.fillRect(0,0,LW,LH);
 g.fillStyle='rgba(255,255,255,.035)';for(let i=-LH;i<LW;i+=46){g.beginPath();g.moveTo(i,LH);g.lineTo(i+20,LH);g.lineTo(i+20+LH,0);g.lineTo(i+LH,0);g.fill()}
 /* status shelf */
 g.fillStyle='rgba(8,14,30,.3)';rr(g,12,68,376,60,16);g.fill();g.fillStyle='#16233a';rr(g,12,64,376,60,16);g.fill();g.fillStyle='#213453';rr(g,14,66,372,54,14);g.fill();
 g.fillStyle='rgba(255,255,255,.06)';rr(g,18,68,364,18,9);g.fill();
 boardFace(g,BX,BY,BW,BH,22);
 /* corner screws */
 for(const[x,y]of[[BX+20,BY+20],[BX+BW-20,BY+20],[BX+20,BY+BH-26],[BX+BW-20,BY+BH-26]]){g.fillStyle='#8a6a44';dot(g,x,y+1,5);g.fillStyle='#d8c39c';dot(g,x,y,4.2);g.strokeStyle='#8a6a44';g.lineWidth=1.3;g.beginPath();g.moveTo(x-2.6,y-1.6);g.lineTo(x+2.6,y+1.6);g.stroke()}
},2))}
const ICON={undo:'<path d="M9 7L4.5 11.5 9 16" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M5 11.5h9a5 5 0 0 1 0 10h-3" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/>',
 hint:'<path d="M12 3a6.5 6.5 0 0 0-3.8 11.8V17h7.6v-2.2A6.5 6.5 0 0 0 12 3z" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round"/><path d="M9.5 20.5h5" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>'};

const Game={
 _t:{build,pick,baked,score,seedOf,budOf,stuckRate,gTarget,capOf,solve,greedy,greedyStep,cloneP,adjOf,cnt,doMove,legal,movable,refreshOpen,rowUpd,params,rng32},
 bestLine(){const m=store.get('knotStars',{});let n=0;for(const k in m)n+=m[k];return n?'★ '+n:''},
 begin(arc){this.arc=arc||null;this.level=arc?Math.min(arc.level+2,13):store.get('knotLevel',1);this.seed=arc?1+(Math.random()*8|0):0;this.cache=null;this.setup()},
 setup(){const L=this.level;
  if(!this.cache||this.cache.L!==L)this.cache={L,P:pick(L,this.seed),cols:shuffle(RCOL.slice())};
  const P=this.P=cloneP(this.cache.P),cols=this.cache.cols;
  this.A=adjOf(P);refreshOpen(P,this.A);
  Object.assign(this,{t:0,wonLv:0,over:false,winT:0,loseT:0,moves:0,hist:[],drag:null,sel:-1,hint:null,idle:0,shake:0,bump:0,nfree:0,uses:{undo:3,hint:2}});
  this.fx=new FX();this.fxS=new FX();
  this.plugs=P.pos.map((peg,p)=>({x:P.px[peg],y:P.py[peg],pop:0,wig:0,lift:0,ap:-.1-p*.03,gone:false}));
  this.ropes=P.ra.map((a,i)=>({col:cols[i%cols.length],cx:0,cy:0,vx:0,vy:0,free:this.A[i]===0,glow:0,pts:new Float32Array((NS+1)*2),ret:0,init:false}));
  this.live=this.A.slice();this.marks=[];this.layout(0);
  hud('Knot Now','','');
  dock([{id:'undo',label:'Undo',icon:ICON.undo,n:3,fn:()=>this.undo(),aria:'Take back the last move'},{id:'hint',label:'Hint',icon:ICON.hint,n:2,fn:()=>this.useHint(),aria:'Show a good next move'}]);
  this.flash=0;this.tip=null;
  {/* a banner the first time each element turns up (every time in arcade, where nothing is remembered) */
   const seen=this.arc?{}:store.get('knotSeen',{}),has={key:[],ring:[],lock:[]};
   for(let p=0;p<P.np;p++){if(P.lock[p]===2&&!P.open[p])has.key.push(p);else if(P.pr[p].length>1)has.ring.push(p);else if(P.lock[p]===1)has.lock.push(p)}
   let k=null;
   if(L===1&&!this.arc)k='go';else if(has.key.length&&!seen.key)k='key';else if(has.ring.length&&!seen.ring)k='ring';else if(has.lock.length&&!seen.lock)k='lock';else if(P.cap&&!seen.cap&&!this.arc)k='cap';else if(this.arc)k='arc';
   if(k){const txt={go:'Drag a plug to an empty hole. Uncross every rope!',key:'Chained plug: untangle the glowing rope to open it',ring:'A brass ring carries two ropes at once',lock:'Padlocked plugs stay put: work around them',cap:'Moves are limited now: look before you plug',arc:'Move plugs until no two ropes cross'}[k];
    this.tip={k,txt,t:0,out:0,at:has[k]||[],rope:k==='key'?P.key[has.key[0]]:-1};
    if(!this.arc&&k!=='go'){seen[k]=1;store.set('knotSeen',seen)}}}
 },
 pcol(p){const P=this.P;return this.ropes[P.pr[p][0]].col},
 kind(p){const P=this.P;return P.pr[p].length>1?3:P.lock[p]===1?1:P.lock[p]===2&&!P.open[p]?2:0},
 /* rope sag springs, sampled curves, and the crossings as they look right now (follows a plug in the hand) */
 layout(dt){const P=this.P,pl=this.plugs,n=P.n;
  for(let i=0;i<n;i++){const r=this.ropes[i],a=pl[P.ra[i]],b=pl[P.rb[i]],len=Math.hypot(b.x-a.x,b.y-a.y),tx=(a.x+b.x)/2,ty=(a.y+b.y)/2;/* ropes rest dead straight, so what you see is exactly what the rule checks */
   if(!r.init){r.cx=tx;r.cy=ty;r.init=true}
   else if(dt>0){const h=dt/2;for(let k=0;k<2;k++){r.vx+=(tx-r.cx)*520*h;r.vy+=(ty-r.cy)*520*h;const d=Math.exp(-16*h);r.vx*=d;r.vy*=d;r.cx+=r.vx*h;r.cy+=r.vy*h}}
   const mx=(a.x+b.x)/2,my=(a.y+b.y)/2,qx=2*r.cx-mx,qy=2*r.cy-my,o=r.pts;
   for(let k=0;k<=NS;k++){const u=k/NS,v=1-u;o[k*2]=v*v*a.x+2*v*u*qx+u*u*b.x;o[k*2+1]=v*v*a.y+2*v*u*qy+u*u*b.y}}
  const A=this.live;A.fill(0);this.marks.length=0;
  for(let i=0;i<n;i++)for(let j=i+1;j<n;j++){const a=P.ra[i],b=P.rb[i],c=P.ra[j],d=P.rb[j];if(a===c||a===d||b===c||b===d)continue;
   if(!segX(pl[a].x,pl[a].y,pl[b].x,pl[b].y,pl[c].x,pl[c].y,pl[d].x,pl[d].y))continue;A[i]|=1<<j;A[j]|=1<<i;
   this.marks.push(xPt(pl[a].x,pl[a].y,pl[b].x,pl[b].y,pl[c].x,pl[c].y,pl[d].x,pl[d].y))}
  this.liveN=this.marks.length},
 nearPlug(p,R){let b=-1,bd=R;this.plugs.forEach((q,i)=>{const d=Math.hypot(q.x-p.x,q.y-p.y);if(d<bd){bd=d;b=i}});return b},
 nearHole(x,y,R){const P=this.P;let b=-1,bd=R;for(let i=0;i<P.px.length;i++){if(!P.alive[i]||P.occ[i]>=0)continue;const d=Math.hypot(P.px[i]-x,P.py[i]-y);if(d<bd){bd=d;b=i}}return b},
 down(p){if(this.over||this.winT||this.loseT||this.t<.3)return;this.idle=0;const P=this.P;
  const i=this.nearPlug(p,30);
  if(i>=0){if(!movable(P,i)){this.plugs[i].wig=1;sfx.nope();
    if(P.lock[i]===2){const r=this.ropes[P.key[i]];r.glow=1.4;toast('Chained: untangle the glowing rope first')}else toast('Padlocked plugs cannot move');this.sel=-1;return}
   const q=this.plugs[i];this.drag={p:i,ox:q.x-p.x,oy:q.y-p.y,sx:p.x,sy:p.y,moved:false,peg:-1,ok:false};S.grab();if(this.hint&&this.hint.p!==i)this.hint=null;return}
  if(this.sel>=0){const h=this.nearHole(p.x,p.y,32);if(h>=0)this.tryMove(this.sel,h);this.sel=-1}},
 move(p){const d=this.drag;if(!d)return;const q=this.plugs[d.p];this.idle=0;
  if(!d.moved&&Math.hypot(p.x-d.sx,p.y-d.sy)>7)d.moved=true;if(!d.moved)return;
  d.up=Math.max(d.up||0,Math.min(34,Math.hypot(p.x-d.sx,p.y-d.sy)*1.6));q.x=clamp(p.x+d.ox,BX+18,BX+BW-18);q.y=clamp(p.y+d.oy-d.up,BY+18,BY+BH-26);
  d.peg=this.nearHole(q.x,q.y+6,40);d.ok=d.peg>=0&&legal(this.P,d.p,d.peg)},
 up(){const d=this.drag;if(!d)return;this.drag=null;
  if(!d.moved){this.sel=this.sel===d.p?-1:d.p;sfx.tap();return}
  this.sel=-1;if(d.peg>=0)this.tryMove(d.p,d.peg);else S.back()},
 tryMove(p,peg){const P=this.P;
  if(!legal(P,p,peg)){sfx.nope();this.plugs[p].wig=1;toast('Blocked: a rope would run through a plug');return false}
  const old=this.xMap();this.hist.push({p,from:P.pos[p],to:peg,open:P.open.slice()});doMove(P,p,peg);this.moves++;this.plugs[p].pop=1;this.hint=null;S.plug();
  this.fx.ring(P.px[peg],P.py[peg],13,'rgba(255,255,255,.9)');this.fx.puff(P.px[peg],P.py[peg],'rgba(255,240,210,.8)',5,40,3);
  this.A=adjOf(P);
  if(refreshOpen(P,this.A))for(let q=0;q<P.np;q++)if(P.lock[q]===2&&P.open[q]&&!this.plugs[q].unl){this.plugs[q].unl=true;const x=this.plugs[q].x,y=this.plugs[q].y;this.fx.burst(x,y,['#fff','#ffd76a',this.ropes[P.key[q]].col],12,150);this.fx.text(x,y-20,'Unchained!','#fff',14);S.unlock();this.plugs[q].pop=1}
  let nf=0,fresh=0;this.ropes.forEach((r,i)=>{const f=this.A[i]===0;if(f){nf++;if(!r.free){fresh++;r.glow=1.6;const a=this.plugs[P.ra[i]],b=this.plugs[P.rb[i]];this.fx.text((P.px[P.pos[P.ra[i]]]+P.px[P.pos[P.rb[i]]])/2,(P.py[P.pos[P.ra[i]]]+P.py[P.pos[P.rb[i]]])/2-12,'Free!',shade(r.col,.55),15)}}r.free=f});
  if(fresh)S.chime(nf-1);this.bump=1;
  const c=cnt(this.A),now=this.xMap();let gone=0;
  for(const k in old)if(!now[k]){const m=old[k];gone++;this.fx.ring(m[0],m[1],c?12:20,'#fff');this.fx.ring(m[0],m[1],c?7:11,'#ff8a96');this.fx.burst(m[0],m[1],['#ff5a6e','#fff','#ffd23f'],c?6:16,c?110:210)}
  if(gone&&c)this.fx.text(P.px[peg],P.py[peg]-26,'-'+gone,'#7ef0a5',17);
  if(this.tip&&!(this.level===1&&!this.arc&&c))this.tip.out=this.tip.out||.0001;
  if(!c){this.winT=.0001;this.flash=1;this.shake=.18;this.ropes.forEach((r,i)=>{S.zip(i);r.glow=2.2});for(let k=0;k<3;k++)this.fx.add({k:'ring',x:P.px[peg],y:P.py[peg],size:26+k*46,c:k===1?'#ffd23f':'#fff',life:.55+k*.18,ky:1});snd(1568,.5,'sine',.05,0,.02);snd(2093,.7,'sine',.04,0,.1)}
  else if(P.cap&&this.moves>=P.cap)this.loseT=.0001;
  return true},
 xMap(){const P=this.P,o={},q=P.pos,X=P.px,Y=P.py;for(let i=0;i<P.n;i++)for(let j=i+1;j<P.n;j++)if(rx(P,i,j)){const a=q[P.ra[i]],b=q[P.rb[i]],c=q[P.ra[j]],d=q[P.rb[j]];o[i*32+j]=xPt(X[a],Y[a],X[b],Y[b],X[c],Y[c],X[d],Y[d])}return o},
 undo(){if(this.over||this.winT||this.uses.undo<=0)return;const h=this.hist.pop();if(!h){toast('Nothing to undo');sfx.nope();return}
  const P=this.P;doMove(P,h.p,h.from);P.open=h.open;this.moves--;this.A=adjOf(P);this.ropes.forEach((r,i)=>r.free=this.A[i]===0);
  for(let q=0;q<P.np;q++)if(P.lock[q]===2&&!P.open[q])this.plugs[q].unl=false;
  this.loseT=0;this.hint=null;this.sel=-1;this.drag=null;dockSet('undo',--this.uses.undo);S.back();this.plugs[h.p].pop=1},
 findHint(){const P=this.P,h=this.hist,S0=P.sol;
  /* still on the known solution: give its next step */
  if(h.length<S0.length&&h.every((m,i)=>m.p===S0[i][0]&&m.to===S0[i][1])){const m=S0[h.length];if(movable(P,m[0])&&P.occ[m[1]]<0&&legal(P,m[0],m[1]))return m}
  const left=P.cap?P.cap-this.moves:P.min+4,r=solve(cloneP(P),Math.max(1,left),P.n>7?30000:60000);
  if(r.sol&&r.sol.length)return r.sol[0];
  return greedyStep(cloneP(P),this.A.slice(),Math.random)},
 useHint(){if(this.over||this.winT||this.loseT||this.uses.hint<=0)return;const m=this.findHint();
  if(!m){toast('No good move from here: try Undo');sfx.nope();return}
  this.hint={p:m[0],peg:m[1],t:0};dockSet('hint',--this.uses.hint);sfx.go();this.sel=-1},
 update(dt){this.t+=dt;this.idle+=dt;const P=this.P,pl=this.plugs;
  if(this.shake>0)this.shake-=dt;if(this.bump>0)this.bump-=dt*3;if(this.hint)this.hint.t+=dt;
  for(let p=0;p<P.np;p++){const q=pl[p],held=this.drag&&this.drag.p===p&&this.drag.moved;
   if(q.ap<1)q.ap+=dt/.28;if(q.pop>0)q.pop-=dt*3.2;if(q.wig>0)q.wig-=dt*3;
   q.lift=lerp(q.lift,held?9:0,Math.min(1,dt*18));
   if(!held){const tx=P.px[P.pos[p]],ty=P.py[P.pos[p]],k=Math.min(1,dt*20);q.x+=(tx-q.x)*k;q.y+=(ty-q.y)*k;if(Math.abs(tx-q.x)+Math.abs(ty-q.y)<.05){q.x=tx;q.y=ty}}}
  for(const r of this.ropes)if(r.glow>0)r.glow-=dt*1.1;
  if(this.flash>0)this.flash-=dt*2.2;
  if(this.tip){const tp=this.tip;tp.t+=dt;if(tp.out){tp.out+=dt;if(tp.out>.4)this.tip=null}else if(tp.rope>=0&&this.ropes[tp.rope].glow<.7)this.ropes[tp.rope].glow=1.3}
  this.layout(dt);this.fx.update(dt);this.fxS.update(dt);
  const c=cnt(this.A),shown=this.drag&&this.drag.moved?this.liveN:c,left=P.cap?P.cap-this.moves:-1;
  setSub(`Level ${this.wonLv||this.level}`);setPill(P.cap?`${left} ${left===1?'move':'moves'} left`:'Free play',P.cap&&left<=2);
  if(this.over)return;
  if(this.winT){const w0=this.winT;this.winT+=dt;
   this.ropes.forEach((r,i)=>{const u=clamp((this.winT-.55-i*.07)/.32,0,1);r.ret=u;if(u>=1&&!r.done){r.done=true;const a=pl[P.ra[i]];this.fx.burst(a.x,a.y,[r.col,shade(r.col,.4),'#fff'],10,150);this.fx.ring(a.x,a.y,12,'#fff');sfx.pop(i)}});
   for(let p=0;p<P.np;p++){const at=.04+p*.022;if(w0<at&&this.winT>=at){pl[p].pop=1;this.fx.puff(pl[p].x,pl[p].y,'rgba(255,236,160,.9)',3,60,3)}}
   if(this.winT<.6)for(let k=0;k<2;k++){const r=this.ropes[rnd(0,P.n-1)],q=rnd(0,NS);this.fx.add({k:'puff',x:r.pts[q*2],y:r.pts[q*2+1],vx:rand(-25,25),vy:rand(-50,-10),size:rand(1.6,3),life:rand(.3,.55),c:'#fff6c8'})}
   if(w0<.5&&this.winT>=.5){sfx.win();this.fxS.confetti()}
   if(this.winT>.55+P.n*.07+1.25)this.win();return}
  if(this.loseT){this.loseT+=dt;if(this.loseT>.8)this.lose();return}
  if(this.level===1&&!this.arc&&!this.hint&&!this.drag&&this.idle>1.4&&c>0){const m=this.findHint();if(m)this.hint={p:m[0],peg:m[1],t:0,auto:true}}
 },
 lose(){this.over=true;sfx.lose();this.shake=.4;const c=cnt(this.A);
  if(this.arc){AP.arcade.end(false);return}
  modal({title:'Out of moves',text:`Still ${c} ${c===1?'crossing':'crossings'} in the tangle. It can be done in ${this.P.min} ${this.P.min===1?'move':'moves'}.`,btns:[{t:'Try again',p:1,f:()=>this.setup()},{t:'Menu',f:()=>location.hash=''}]})},
 win(){this.over=true;const P=this.P,st=this.moves<=P.min?3:this.moves<=P.min+2?2:1;
  if(this.arc){AP.arcade.end(true,70+st*40);return}
  const m=store.get('knotStars',{});m[this.level]=Math.max(st,m[this.level]||0);store.set('knotStars',m);
  const lv=this.wonLv=this.level;this.level++;store.set('knotLevel',this.level);
  modal({title:'Untangled!',stars:st,text:`${P.n} ropes freed in ${this.moves} ${this.moves===1?'move':'moves'}${this.moves<=P.min?', as few as possible.':`. The fewest possible was ${P.min}.`}`,btns:[{t:'Next level',p:1,f:()=>this.setup()},{t:'Menu',f:()=>location.hash=''}]})},
 draw(g){const t=this.t,P=this.P,pl=this.plugs,d=this.drag&&this.drag.moved?this.drag:null;
  blit(g,bg(),0,0);
  /* status shelf: crossings, a pip per rope, moves */
  {const c=d?this.liveN:cnt(this.A),b=1+Math.max(0,this.bump)*.25;
   label(g,'CROSSINGS',70,79,10,'#8fa6c8','',0);g.save();g.translate(70,103);g.scale(b,b);label(g,c?String(c):'0',0,0,30,c?'#ff7a8a':'#7ef0a5','#0e1626',5);g.restore();
   label(g,'MOVES LEFT',330,79,10,'#8fa6c8','',0);const left=P.cap?P.cap-this.moves:-1;label(g,P.cap?String(left):'∞',330,103,30,P.cap&&left<=2?'#ffb03b':'#fff','#0e1626',5);
   const n=P.n,w=Math.min(17,150/n),x0=200-(n-1)*w/2;
   for(let i=0;i<n;i++){const r=this.ropes[i],x=x0+i*w,f=this.live[i]===0;g.fillStyle='#0e1626';dot(g,x,96,6.4);g.fillStyle=f?r.col:shade(r.col,-.55);dot(g,x,96,4.8);if(f){g.strokeStyle='rgba(255,255,255,.9)';g.lineWidth=1.5;g.beginPath();g.arc(x,96,6.4,0,TAU);g.stroke()}}
   label(g,'ROPES FREE',200,79,10,'#8fa6c8','',0)}
  g.save();if(this.shake>0)g.translate(Math.sin(t*70)*this.shake*8,0);
  /* peg holes */
  for(let i=0;i<P.px.length;i++)hole(g,P.px[i],P.py[i],P.alive[i]);
  if(d||this.sel>=0){const sp=d?d.p:this.sel;for(let i=0;i<P.px.length;i++){if(!P.alive[i]||P.occ[i]>=0)continue;const x=P.px[i],y=P.py[i];
    if(legal(P,sp,i)){const hot=d&&d.peg===i;g.strokeStyle=hot?'#fff':'rgba(255,255,255,.75)';g.lineWidth=hot?3.5:2;g.beginPath();g.arc(x,y,hot?14+Math.sin(t*10):12,0,TAU);g.stroke();if(hot){g.fillStyle='rgba(255,255,255,.3)';dot(g,x,y,14)}}
    else{g.strokeStyle='rgba(214,60,70,.75)';g.lineWidth=2.4;g.lineCap='round';g.beginPath();g.moveTo(x-4,y-4);g.lineTo(x+4,y+4);g.moveTo(x+4,y-4);g.lineTo(x-4,y+4);g.stroke()}}}
  /* ropes, the one in the hand last so it lies on top */
  const ord=this.ropes.map((_,i)=>i);if(d||this.sel>=0){const sp=d?d.p:this.sel;ord.sort((a,b)=>(P.pr[sp].includes(a)?1:0)-(P.pr[sp].includes(b)?1:0))}
  const win=this.winT>0;
  for(const i of ord){const r=this.ropes[i],f=this.live[i]===0;let n=NS+1;if(r.ret>0)n=Math.round((NS+1)*(1-smooth(r.ret)));
   const ap=Math.min(pl[P.ra[i]].ap,pl[P.rb[i]].ap);if(ap<=0)continue;g.globalAlpha=clamp(ap*2,0,1);
   drawRope(g,r.pts,n,r.col,8.6,Math.max(r.glow,f?(win?.9:.34+.12*Math.sin(t*3+i)):0),!f);g.globalAlpha=1}
  /* crossings */
  if(!win){const ms=this.marks.length>9?.78:1;for(const m of this.marks){const pu=.5+.5*Math.sin(t*6+m[0]*.05);g.save();g.translate(m[0],m[1]);g.scale(ms,ms);const x=0,y=0;g.fillStyle='rgba(255,60,80,.25)';dot(g,x,y,12+pu*4);g.fillStyle='#2b1d3a';dot(g,x,y+.8,8.6);g.fillStyle='#fff';dot(g,x,y,7.8);g.fillStyle='#f0364f';dot(g,x,y,6.3);g.strokeStyle='#fff';g.lineWidth=2.1;g.lineCap='round';g.beginPath();g.moveTo(x-2.6,y-2.6);g.lineTo(x+2.6,y+2.6);g.moveTo(x+2.6,y-2.6);g.lineTo(x-2.6,y+2.6);g.stroke();g.restore()}}
  /* plugs */
  const drawPlug=p=>{const q=pl[p];if(q.ap<=0)return;const i=P.pr[p][0],r=this.ropes[i];
   let x=q.x,y=q.y,sc=(q.ap>=1?1:eob(clamp(q.ap,0,1)))*(1+Math.max(0,q.pop)*.22*Math.sin(Math.max(0,q.pop)*Math.PI));
   if(win){const isB=P.rb[i]===p&&P.pr[p].length===1;if(isB&&r.ret>0){const k=Math.max(0,Math.round((NS+1)*(1-smooth(r.ret)))-1);x=r.pts[k*2];y=r.pts[k*2+1]}
    let rm=0;for(const j of P.pr[p])rm=Math.max(rm,1-this.ropes[j].ret);if(rm<=0)return;if(rm<.25)sc*=rm/.25}
   if(q.wig>0)x+=Math.sin(q.wig*22)*q.wig*4;
   if(this.sel===p){g.strokeStyle='rgba(255,255,255,.95)';g.lineWidth=3;g.beginPath();g.arc(x,y,16+Math.sin(t*8),0,TAU);g.stroke()}
   const kd=this.kind(p);plugDraw(g,x,y,r.col,sc*(1+q.lift*.02),q.lift,kd,kd===2?this.ropes[P.key[p]].col:null)};
  for(let p=0;p<P.np;p++)if(!d||d.p!==p)drawPlug(p);if(d)drawPlug(d.p);
  /* hint: pulse the plug and the hole, with a dashed path between */
  if(this.hint&&!win){const h=this.hint,q=pl[h.p],hx=P.px[h.peg],hy=P.py[h.peg],pu=.5+.5*Math.sin(h.t*7);
   if(!d){g.strokeStyle=`rgba(255,255,255,${.6+.4*pu})`;g.lineWidth=3;g.beginPath();g.arc(q.x,q.y,17+pu*3,0,TAU);g.stroke();
    g.setLineDash([7,7]);g.lineDashOffset=-h.t*30;g.strokeStyle='rgba(255,255,255,.85)';g.lineWidth=3;g.beginPath();g.moveTo(q.x,q.y);g.lineTo(hx,hy);g.stroke();g.setLineDash([])}
   g.strokeStyle=`rgba(126,240,165,${.7+.3*pu})`;g.lineWidth=3.5;g.beginPath();g.arc(hx,hy,14+pu*3,0,TAU);g.stroke();
   if(h.auto&&!d){const u=(h.t%1.7)/1.7,e=smooth(clamp((u-.2)/.55,0,1));hand(g,lerp(q.x,hx,e),lerp(q.y,hy,e),u<.2||u>.8?0:1)}}
  this.fx.draw(g);g.restore();this.fxS.draw(g);
  if(t<1.4){const a=clamp((1.4-t)*2.5,0,1),s=1+Math.max(0,.25-t)*2.4;g.globalAlpha=a;g.save();g.translate(LW/2,330);g.scale(s,s);label(g,'Level '+this.level,0,0,46,'#fff','#2b1d3a',9);g.restore();g.globalAlpha=1}
  if(this.flash>0){g.fillStyle=`rgba(255,250,225,${clamp(this.flash,0,1)*.55})`;rr(g,BX+8,BY+8,BW-16,BH-18,16);g.fill()}
  if(this.winT>.05){const a=clamp(this.winT/.3,0,1)*clamp((.55+P.n*.07+1.25-this.winT)/.3,0,1);g.save();g.translate(LW/2,400);g.rotate(t*.5);
   const rg=g.createRadialGradient(0,0,10,0,0,190);rg.addColorStop(0,`rgba(255,226,120,${.6*a})`);rg.addColorStop(1,'rgba(255,226,120,0)');g.fillStyle=rg;
   for(let k=0;k<12;k++){g.rotate(TAU/12);g.beginPath();g.moveTo(0,0);g.lineTo(190,-22);g.lineTo(190,22);g.closePath();g.fill()}g.restore()}
  if(this.tip&&!this.winT){const tp=this.tip,a=clamp(tp.t*3-.9,0,1)*(tp.out?clamp(1-tp.out/.4,0,1):1),pu=.5+.5*Math.sin(tp.t*6);
   if(!tp.out)for(const p of tp.at){const q=pl[p];g.globalAlpha=a;g.strokeStyle='#fff';g.lineWidth=3;g.beginPath();g.arc(q.x,q.y,18+pu*4,0,TAU);g.stroke();g.strokeStyle='#ffd23f';g.lineWidth=1.6;g.beginPath();g.arc(q.x,q.y,21.5+pu*4,0,TAU);g.stroke()}
   g.globalAlpha=a;g.font='800 12.5px system-ui,sans-serif';const w=Math.min(352,g.measureText(tp.txt).width+26);
   g.fillStyle='rgba(20,12,30,.35)';rr(g,200-w/2,128,w,23,11.5);g.fill();g.fillStyle='#2b1d3a';rr(g,200-w/2,126,w,23,11.5);g.fill();g.fillStyle='#fff';g.textAlign='center';g.textBaseline='middle';g.fillText(tp.txt,200,138,330);g.globalAlpha=1}
  if(this.winT>.05){const u=clamp(this.winT/.35,0,1),s=.5+smooth(u)*.5+Math.max(0,.2-Math.abs(this.winT-.35))*.8;g.globalAlpha=u;g.save();g.translate(LW/2,400);g.scale(s,s);label(g,'Untangled!',0,0,42,'#ffd23f','#2b1d3a',8);g.restore();g.globalAlpha=1}
  if(this.loseT>.05){const u=clamp(this.loseT/.3,0,1);g.globalAlpha=u;label(g,'Out of moves',LW/2,400,36,'#ff8a96','#2b1d3a',8);g.globalAlpha=1}
 },
 /* animated card picture for the menu (320x180): one plug hops across and the tangle falls apart */
 art(g,t){
  const s=g.createLinearGradient(0,0,0,180);s.addColorStop(0,'#2f5a78');s.addColorStop(1,'#1e3350');g.fillStyle=s;g.fillRect(0,0,320,180);
  boardFace(g,10,10,300,166,16);
  const H=[];for(let r=0;r<3;r++)for(let c=0;c<6;c++)H.push([44+c*46+(r%2?5:-5),44+r*48+(c%2?3:-3)]);
  for(const h of H){g.save();g.translate(h[0],h[1]);g.scale(.8,.8);hole(g,0,0,true);g.restore()}
  const T=4.4,u=(t%T)/T,e=u<.18?0:u<.4?smooth((u-.18)/.22):u<.72?1:1-smooth((u-.72)/.2);
  const mvx=lerp(H[15][0],H[13][0],e),mvy=lerp(H[15][1],H[13][1],e)-Math.sin(e*Math.PI)*14;
  const R=[[H[0],H[9],COL[1]],[H[12],H[4],COL[3]],[H[2],[mvx,mvy],COL[0]],[H[17],H[10],COL[2]]];
  const W=this.W||(this.W=R.map(()=>new Float32Array((NS+1)*2)));
  const X=(a,b)=>segX(a[0][0],a[0][1],a[1][0],a[1][1],b[0][0],b[0][1],b[1][0],b[1][1]);
  R.forEach((r,i)=>{const[a,b]=r,len=Math.hypot(b[0]-a[0],b[1]-a[1]),qx=(a[0]+b[0])/2,qy=(a[1]+b[1])/2+2*(4+len*.05)+(i===2?Math.sin(t*9)*3*Math.sin(e*Math.PI):0),o=W[i];
   for(let k=0;k<=NS;k++){const w=k/NS,v=1-w;o[k*2]=v*v*a[0]+2*v*w*qx+w*w*b[0];o[k*2+1]=v*v*a[1]+2*v*w*qy+w*w*b[1]}});
  R.forEach((r,i)=>{const free=!R.some((q,j)=>j!==i&&X(r,q));drawRope(g,W[i],NS+1,r[2],7,free?.5+.2*Math.sin(t*4):0,!free)});
  for(let i=0;i<4;i++)for(let j=i+1;j<4;j++)if(X(R[i],R[j])){const a=R[i],b=R[j],k=((b[0][0]-a[0][0])*(b[1][1]-b[0][1])-(b[0][1]-a[0][1])*(b[1][0]-b[0][0]))/((a[1][0]-a[0][0])*(b[1][1]-b[0][1])-(a[1][1]-a[0][1])*(b[1][0]-b[0][0])),x=a[0][0]+(a[1][0]-a[0][0])*k,y=a[0][1]+(a[1][1]-a[0][1])*k+7;g.strokeStyle='#fff';g.lineWidth=2;g.beginPath();g.arc(x,y,8+Math.sin(t*6),0,TAU);g.stroke();g.strokeStyle='rgba(255,70,90,.95)';g.lineWidth=1.3;g.beginPath();g.arc(x,y,10.4+Math.sin(t*6),0,TAU);g.stroke()}
  R.forEach((r,i)=>{plugDraw(g,r[0][0],r[0][1],r[2],.82,0,i===1?1:0,null);plugDraw(g,r[1][0],r[1][1],r[2],.82,i===2?Math.sin(e*Math.PI)*7:0,0,null)});
  if(u>.1&&u<.5){const pr=u<.18||u>.4?0:1;hand(g,mvx+2,mvy+2,pr)}
 }
};
AP.register('knot',Game,{title:'Knot Now',blurb:'Coloured ropes are plugged into a pegboard in one big tangle. Drag a plug to any free hole and its rope follows. Clear every crossing before the moves run out; padlocks, brass rings and chained plugs get in the way.'});
})();
