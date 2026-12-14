'use strict';
/* SHELF CONTROL: drag groceries between shelves; three of a kind on one shelf pop, and the row behind slides forward. */
(()=>{
const{LW,LH,TAU,rnd,rand,clamp,lerp,shuffle,store,shade,rr,dot,ell,label,sprite,blit,sfx,FX,toast,modal,hud,setSub,setPill,dock,dockSet}=AP;
const E=-1;

/* ================= pure rules, generator, solver and bot (no drawing; also driven by the headless tests) ================= */
const Lg=(()=>{
 const rowTriple=r=>r[0]>=0&&r[0]===r[1]&&r[1]===r[2];
 const rowEmpty=r=>r[0]<0&&r[1]<0&&r[2]<0;
 const locked=(st,sh)=>sh.lock>st.clears;
 const clone=st=>({clears:st.clears,q:st.q,qi:st.qi,mc:st.mc,dm:st.dm,sh:st.sh.map(s=>({lock:s.lock,mys:s.mys,L:s.L.map(r=>r.slice())}))});
 const hash=st=>st.clears+'|'+st.qi+'.'+st.mc+'|'+st.sh.map(s=>s.L.map(r=>r.join(',')).join('/')).join(';');
 /* pop a front triple, bring the next row forward, repeat; returns the number of triples cleared */
 function settle(st,sh){let n=0;for(;;){if(rowTriple(sh.L[0])){sh.L[0]=[E,E,E];st.clears++;n++}if(sh.L.length>1&&rowEmpty(sh.L[0])){sh.L.shift();continue}break}return n}
 function settleAll(st){let n=0,m;do{m=0;for(const sh of st.sh)if(!locked(st,sh))m+=settle(st,sh);n+=m}while(m);return n}
 function apply(st,m){const a=st.sh[m.s],b=st.sh[m.d];b.L[0][m.j]=a.L[0][m.i];a.L[0][m.i]=E;return settle(st,b)+settle(st,a)+0}
 const wallEmpty=st=>st.sh.every(s=>s.L.length===1&&rowEmpty(s.L[0]));
 const won=st=>st.qi>=st.q.length&&wallEmpty(st);
 /* deliveries: the next held-back item lands in an empty front slot, on its preferred shelf if it can. null = nowhere to land */
 function dropSlot(st){if(st.qi>=st.q.length)return null;const e=st.q[st.qi],n=st.sh.length;for(let a=0;a<n;a++){const s=(e.s+a)%n,sh=st.sh[s];if(locked(st,sh))continue;const i=sh.L[0].indexOf(E);if(i>=0)return{s,i,x:e.x}}return null}
 function deliver(st){const t=dropSlot(st);if(!t)return false;st.sh[t.s].L[0][t.i]=t.x;st.qi++;settle(st,st.sh[t.s]);return true}
 /* the solver's clock: one delivery every dm moves (the game uses dm x 1.5 seconds), and at once when the wall is bare */
 function tick(st){if(st.qi<st.q.length&&++st.mc>=st.dm){st.mc=0;if(!deliver(st))return false}
  while(st.qi<st.q.length&&wallEmpty(st))deliver(st);return true}
 const left=st=>{let n=0;for(const s of st.sh)for(const r of s.L)for(const v of r)if(v>=0)n++;return n+st.q.length-st.qi};
 const hasSpace=st=>st.sh.some(s=>!locked(st,s)&&s.L[0].includes(E));
 /* every sensible move, best first. Only looks at the front rows, like a player does. tabu = recent {d,x} not to undo */
 function rank(st,noise=0,tabu=null){
  const U=st.sh.map(sh=>locked(st,sh)?null:sh.L[0]),cnt={},out=[];
  for(const r of U)if(r)for(const v of r)if(v>=0)cnt[v]=(cnt[v]||0)+1;
  for(let s=0;s<U.length;s++){const row=U[s];if(!row)continue;
   for(let i=0;i<3;i++){const x=row[i];if(x<0)continue;
    const r0=row[(i+1)%3],r1=row[(i+2)%3],n=(r0>=0)+(r1>=0),deep=st.sh[s].L.length>1;let ss=0;
    if(n===0)ss=deep?35:4;
    else if(r0===x||r1===x)ss=-40;
    else if(n===2&&r0===r1)ss=cnt[r0]>=3?50:18;
    else if(n===1)ss=deep?6:2;
    if(tabu)for(const t of tabu)if(t.d===s&&t.x===x)ss-=300;
    for(let d=0;d<U.length;d++){const dr=U[d];if(!dr||d===s)continue;const j=dr.indexOf(E);if(j<0)continue;
     let same=0,diff=0,o0=-1,pair=false;for(const v of dr)if(v>=0){if(v===x)same++;else{if(diff&&v===o0)pair=true;o0=v;diff++}}
     let ds;
     if(same===2)ds=1000;
     else if(same===1&&!diff)ds=cnt[x]>=3?60:25;
     else if(same===1)ds=cnt[x]>=3?28:8;
     else if(!diff)ds=cnt[x]>=3?12:-5;
     else if(diff===1)ds=-12;
     else ds=pair?-45:-18;
     out.push({s,i,d,j,x,sc:ss+ds+(cnt[x]||0)*1.5+(noise?Math.random()*noise:0)})}}}
  return out.sort((a,b)=>b.sc-a.sc)}
 /* greedy first, then depth-first search over the best few moves; returns the move list or null */
 function solve(st0,budget=2500,K=3,nz=3){const seen=new Set();let nodes=0;const path=[];
  const st1=clone(st0);settleAll(st1);
  function rec(st,last,depth){if(won(st))return true;if(nodes++>budget||depth>420)return false;
   const h=hash(st);if(seen.has(h))return false;seen.add(h);
   const ms=rank(st,depth||nz>3?nz:0,last?[last]:null);
   for(let q=0;q<Math.min(K,ms.length);q++){const m=ms[q],n=clone(st);apply(n,m);if(!tick(n))continue;path.push(m);if(rec(n,m,depth+1))return true;path.pop();if(nodes>budget)return false}
   return false}
  return rec(st1,null,0)?path:null}
 /* difficulty dials for a level */
 /* one column per level 1..20. S shelves, T item types, D total rows (front+back), Ef empty front slots, lock = matches to open the shutter, mys = mystery shelves, spm = seconds allowed per solver move */
 const TUNE={
  S:  [4,4,5,5,5,6,7,7,8,8,9,9,9,10,10,11,11,12,12,12],
  T:  [3,3,4,4,5,6,7,7,8,8,9,9,10,10,11,11,12,12,12,12],
  D:  [6,7,8,9,10,13,15,16,18,19,21,22,23,25,26,28,29,31,33,35],
  Ef: [5,5,5,4,4,4,3,4,4,3,3,3,3,3,3,3,3,3,3,3],
  lock:[0,0,0,0,0,0,2,2,2,3,3,3,3,4,4,4,4,5,5,5],
  mys:[0,0,0,0,0,0,0,0,1,2,2,3,4,4,5,6,7,8,9,10],
  tries:[1,1,1,2,2,2,3,3,3,4,4,4,5,5,5,6,6,7,7,8],
  eff:[4,4,4,4,4,4,4,4,5,6,7,8,9,10,11,12,13,14,14,14],
  /* deliveries: dq extra triples held back, one crate every dm solver moves (dm x 1.5 seconds in play). Late levels get more, faster crates and a slightly longer clock, so keeping slots free decides the level rather than raw speed */
  dq: [0,0,0,0,0,0,0,1,1,2,2,3,3,3,4,4,4,5,5,6],
  dm: [9,9,9,9,9,9,9,8,4.5,3,3,2.8,2.6,2.5,2.3,2.2,2.1,2,2,2],
  spm:[3.4,3.3,3.2,3.1,3.0,2.8,2.6,2.45,2.3,2.18,2.12,2.06,2.03,2.0,1.98,1.96,1.94,1.92,1.9,1.9],
  pad:[14,14,14,14,13,12,10,8,6,4,3,2,1,0,0,0,0,0,0,0]};
 /* Big board: the same dials for a wall about twice as large (more shelves, rows, held-back crates and ? crates, a second shutter), tuned with the bots so each level number plays like the Small one, only longer. lock2 = matches to open a second shutter */
 const TUNE_B={
  S:  [6,7,8,9,9,11,12,13,14,15,16,17,17,18,19,20,21,22,23,24],
  T:  [3,4,5,5,6,7,8,8,9,9,10,10,11,11,12,12,12,12,12,12],
  D:  [13,15,17,19,22,28,33,35,39,42,46,48,51,55,57,62,64,68,72,72],
  Ef: [7,7,6,6,6,6,5,6,6,6,6,7,7,7,8,8,8,8,8,8],
  lock:[0,0,0,0,0,0,2,2,2,3,3,3,3,4,4,4,4,5,5,5],
  lock2:[0,0,0,0,0,0,0,0,0,6,6,6,7,8,8,8,9,10,10,10],
  mys:[0,0,0,0,0,0,0,0,2,4,4,6,8,8,10,12,14,16,18,20],
  tries:[1,1,1,2,2,2,3,3,3,4,4,4,5,5,5,6,6,7,7,8],
  eff:[4,4,4,4,4,4,4,4,5,6,7,8,9,10,11,12,13,14,14,14],
  dq: [0,0,0,0,0,0,0,2,2,3,3,4,5,5,6,6,7,8,8,9],
  dm: [9,9,9,9,9,9,9,8,4.5,3,3,2.8,2.6,2.5,2.3,2.2,2.1,2,2,2],
  spm:[3.4,3.3,3.2,3.1,3.0,2.8,2.6,2.45,2.3,2.18,2.12,2.06,2.03,2.0,1.98,1.96,1.94,1.92,1.9,1.9],
  pad:[20,20,20,20,19,18,15,12,9,6,5,3,2,0,0,0,0,0,0,0]};
 /* walls baked offline in node for levels 1..24: [seed, clock seconds, solver moves]; each one proved solvable with its deliveries and picked so the careful bot's win rate climbs smoothly. sig must match TUNE or the game falls back to generating fresh walls */
 /*BAKE*/const BAKE={sig:984166416,lv:{
  1:[[100003,38,7],[107922,41,8],[115841,34,6],[123760,41,8],[131679,48,10],[139598,38,7]],
  2:[[200006,37,7],[207925,44,9],[215844,47,10],[223763,44,9],[231682,40,8],[239601,37,7]],
  3:[[300009,100,27],[315847,46,10],[323766,59,14],[331685,56,13],[339604,56,13],[347523,49,11]],
  4:[[400012,48,11],[407931,48,11],[415850,104,29],[423769,57,14],[431688,45,10],[439607,51,12]],
  5:[[563367,58,15],[500015,61,16],[507934,67,18],[515853,55,14],[523772,52,13],[531691,64,17]],
  6:[[647532,88,27],[663370,74,22],[600018,68,20],[607937,57,16],[615856,71,21],[623775,71,21]],
  7:[[802968,80,27],[795049,78,26],[707940,93,32],[747535,85,29],[700021,83,28],[715859,72,24]],
  8:[[879214,82,30],[871295,84,31],[887133,79,29],[800024,72,26],[807943,79,29],[815862,82,30]],
  9:[[947541,93,38],[915865,84,34],[963379,80,32],[995055,84,34],[900027,84,34],[931703,80,32]],
  10:[[1110896,93,41],[1182167,87,38],[1031706,82,36],[1039625,85,37],[1174248,82,36],[1198005,89,39]],
  11:[[1179223,96,44],[1131709,94,43],[1163385,98,45],[1171304,94,43],[1202980,96,44],[1100033,101,46]],
  12:[[1271307,99,47],[1200036,109,52],[1215874,97,46],[1279226,107,51],[1302983,103,49],[1207955,97,46]],
  13:[[1379229,98,48],[1410905,102,50],[1339634,109,53],[1402986,113,55],[1323796,90,44],[1387148,102,50]],
  14:[[1431718,108,54],[1582179,100,50],[1407961,114,57],[1447556,104,52],[1463394,106,53],[1518827,118,59]],
  15:[[1800967,125,63],[1761372,133,67],[1769291,113,57],[1824724,117,59],[1832643,115,58],[1840562,119,60]],
  16:[[1600048,122,62],[1615886,120,61],[1647562,123,63],[1631724,118,60],[1718833,129,66],[1726752,125,64]],
  17:[[1937621,130,67],[1945540,116,60],[2016811,130,67],[2032649,126,65],[1961378,122,63],[2008892,128,66]],
  18:[[1855487,131,68],[2100976,140,73],[2053462,140,73],[2203923,150,78],[1831730,142,74],[1871325,134,70]],
  19:[[2137627,150,79],[2256412,143,75],[2256412,146,77],[2264331,139,73],[2066356,131,69],[2319764,146,77]],
  20:[[2261387,156,82],[2467281,158,83],[3472994,135,71],[2752365,146,77]],
  21:[[2979072,161,85],[3343346,161,85],[2583122,151,80],[3778891,157,83],[3129533,159,84],[2147577,159,84]],
  22:[[3831380,152,81],[3237455,154,82],[3942246,145,77],[2405960,156,83],[3213698,158,84],[3775947,152,81]],
  23:[[2410935,159,85],[4058087,157,84],[2355502,159,85],[3844274,163,87],[2490125,165,88],[2846480,153,82]],
  24:[[2661399,158,85],[2685156,153,82],[3049430,147,79],[3405785,149,80],[3247405,142,76],[2883131,160,86]]}};/*END*/
 /* Big walls baked the same way: each proved solvable by the solver and picked so the bots win it about as often as the Small walls of the same level */
 /*BAKEB*/const BAKE_B={sig:-1076530712,lv:{
  1:[[500100003,71,15],[500107922,78,17],[500115841,81,18],[500123760,74,16],[500131679,64,13],[500139598,64,13]],
  2:[[500200006,76,17],[500207925,83,19],[500215844,86,20],[500223763,89,21],[500231682,76,17],[500239601,83,19]],
  3:[[500347523,94,23],[500300009,110,28],[500339604,106,27],[500315847,100,25],[500323766,97,24],[500331685,94,23]],
  4:[[500487121,110,29],[500439607,113,30],[500447526,101,26],[500455445,107,28],[500400012,125,34],[500407931,113,30]],
  5:[[500500015,124,35],[500515853,118,33],[500523772,133,38],[500531691,118,33],[500539610,133,38],[500547529,118,33]],
  6:[[500600018,155,49],[500615856,155,49],[500623775,144,45],[500631694,152,48],[500639613,133,41],[500647532,152,48]],
  7:[[500802968,155,54],[500771292,161,56],[500787130,163,57],[500795049,163,57],[500700021,163,57],[500707940,158,55]],
  8:[[500815862,164,62],[500879214,164,62],[500895052,159,60],[500800024,164,62],[500831700,164,62],[500839619,169,64]],
  9:[[500900027,175,72],[500963379,172,71],[500923784,175,72],[500931703,191,79],[500955460,177,73],[500947541,163,67]],
  10:[[501007949,183,81],[501063382,172,76],[501000030,183,81],[501071301,185,82],[501023787,183,81],[501095058,187,83]],
  11:[[501131709,187,86],[501195061,192,88],[501139628,185,85],[501100033,187,86],[501115871,189,87],[501123790,189,87]],
  12:[[501239631,195,93],[501207955,186,89],[501295064,193,92],[501287145,201,96],[501255469,201,96],[501302983,193,92]],
  13:[[501402986,207,101],[501315877,197,96],[501323796,195,95],[501355472,209,102],[501426743,211,103],[501307958,211,103]],
  14:[[501502989,214,107],[501550503,208,104],[501447556,216,108],[501495070,212,106],[501439637,208,104],[501534665,208,104]],
  15:[[501523802,222,112],[501587154,224,113],[501610911,228,115],[501539640,222,112],[501563397,224,113],[501515883,230,116]],
  16:[[501631724,227,116],[501663400,235,120],[501671319,237,121],[501655481,237,121],[501718833,237,121],[501615886,235,120]],
  17:[[501826755,248,128],[501715889,246,127],[501787160,235,121],[501802998,244,126],[501731727,252,130],[501747565,239,123]],
  18:[[501903001,252,131],[501855487,259,135],[501934677,257,134],[501800054,269,140],[501974272,259,135],[501926758,253,132]],
  19:[[501915895,281,148],[501947571,270,142],[501971328,270,142],[501987166,262,138],[502018842,268,141],[502026761,276,145]],
  20:[[502000060,272,143],[502031736,277,146],[502039655,287,151],[502055493,283,149],[502118845,279,147],[502150521,287,151]],
  21:[[502100063,282,149],[502115901,282,149],[502123820,278,147],[502131739,295,156],[502147577,297,157],[502171334,299,158]],
  22:[[502239661,288,153],[502255499,293,156],[502279256,284,151],[502287175,278,148],[502303013,284,151],[502326770,292,155]],
  23:[[502300069,284,152],[502307988,281,150],[502331745,290,155],[502379259,294,157],[502403016,283,151],[502410935,292,156]],
  24:[[502407991,287,154],[502415910,283,152],[502471343,270,145],[502487181,283,152],[502510938,289,155],[502518857,277,149]]}};/*ENDB*/
 function params(L,big){const i=Math.min(L,20)-1,o={},TU=big?TUNE_B:TUNE;for(const k in TU)o[k]=TU[k][i];o.big=!!big;
  o.avg=o.D/o.S;o.spm*=Math.max(.9,1-Math.max(0,L-20)*.005);if(L>20)o.tries+=Math.min(6,L-20>>1);return o}
 function build(P){const S=P.S,dep=Array(S).fill(1);let R=clamp(P.D,S,3*S)-S;
  while(R>0){const s=srnd(0,S-1);if(dep[s]<3){dep[s]++;R--}}
  const st={clears:0,q:[],qi:0,mc:0,dm:P.dm||9,sh:dep.map(d=>({lock:0,mys:false,L:Array.from({length:d},()=>[0,0,0])}))};
  if(P.lock){const c=[];dep.forEach((d,s)=>{if(d>1)c.push(s)});const s=c.length?c[srnd(0,c.length-1)]:srnd(0,S-1);st.sh[s].lock=P.lock;
   if(P.lock2){const c2=c.filter(q=>q!==s),s2=c2.length?c2[srnd(0,c2.length-1)]:(s+1)%S;st.sh[s2].lock=P.lock2}}
  if(P.mys){const c=sshuf(st.sh.filter(s=>s.L.length>1));c.slice(0,P.mys).forEach(s=>s.mys=true)}
  /* empty slots: Ef in the front rows (at most two per shelf), topped up to a multiple of three with holes in back rows */
  let ef=P.Ef,guard=0;while(ef>0&&guard++<500){const s=st.sh[srnd(0,S-1)];if(s.lock)continue;const r=s.L[0];if(r.filter(v=>v<0).length>=2)continue;const i=srnd(0,2);if(r[i]<0)continue;r[i]=E;ef--}
  let ex=(3-(P.Ef-ef)%3)%3;guard=0;
  while(ex>0&&guard++<500){const s=st.sh[srnd(0,S-1)];const d=s.L.length>1?srnd(1,s.L.length-1):0;const r=s.L[d];if(s.lock&&d===0)continue;if(r.filter(v=>v<0).length>=(d?1:2))continue;const i=srnd(0,2);if(r[i]<0)continue;r[i]=E;ex--}
  const cells=[];for(const s of st.sh)for(const r of s.L)for(let i=0;i<3;i++)if(r[i]>=0)cells.push([r,i]);
  if(cells.length%3)return null;
  const sets=cells.length/3+(P.dq||0),T=Math.min(P.T,sets),bag=[];
  for(let k=0;k<sets;k++){const t=k<T?k:srnd(0,T-1);bag.push(t,t,t)}
  const ids=sshuf([0,1,2,3,4,5,6,7,8,9,10,11]).slice(0,T);
  /* scatter dial: of several random fills keep the one with the fewest ready-made pairs, so later walls need more shuffling about */
  let best=null,bp=1e9,ok=0;
  for(let a=0;a<60&&ok<P.tries;a++){sshuf(bag);cells.forEach(([r,i],k)=>r[i]=ids[bag[k]]);if(st.sh.some(s=>s.L.some(rowTriple)))continue;ok++;
   let pr=0;for(const s of st.sh)for(const r of s.L)if((r[0]>=0&&(r[0]===r[1]||r[0]===r[2]))||(r[1]>=0&&r[1]===r[2]))pr++;
   if(pr<bp){bp=pr;best=cells.map(([r,i])=>r[i]);st.q=bag.slice(cells.length).map(t=>({x:ids[t],s:srnd(0,S-1)}))}}
  if(!best)return null;cells.forEach(([r,i],k)=>r[i]=best[k]);return st}
 /* seeded randomness for build(): a baked seed rebuilds exactly the wall the offline solver proved */
 let RNG=Math.random;
 const srnd=(a,b)=>a+Math.floor(RNG()*(b-a+1)),sshuf=a=>{for(let i=a.length-1;i>0;i--){const j=Math.floor(RNG()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
 const mulberry=s=>()=>{s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
 function make(L,seed,big){const P=params(L,big),o=RNG;RNG=mulberry(seed);try{return build(P)}finally{RNG=o}}
 const sig=big=>{let h=7;for(const c of JSON.stringify(big?TUNE_B:TUNE))h=(h*31+c.charCodeAt(0))|0;return h};
 /* level start: rebuild a baked wall (no solver at runtime). Levels past the bake reuse the hardest baked walls with a slowly shrinking clock */
 function gen(L,avoid,big){const BK=big?BAKE_B:BAKE,Lb=Math.min(L,24),B=BK.lv[Lb];
  if(B&&B.length&&BK.sig===sig(big)){let k=Math.floor(Math.random()*B.length);if(B.length>1&&B[k][0]===avoid)k=(k+1)%B.length;const[seed,time,moves]=B[k],st=make(Lb,seed,big);
   if(st){const P=params(L,big);return{st,P,moves,seed,time:Math.round(time*Math.max(.8,1-Math.max(0,L-24)*.01))}}}
  return genFresh(L,null,big)}
 /* offline (bake script, bot harness with changed dials): build, prove with the solver, set the clock from the tidiest of several solutions */
 function genFresh(L,seed,big){const P=params(L,big),B1=big?6000:2500,B2=big?3500:1500;
  if(seed!=null){const st=make(L,seed,big);if(!st)return null;const sol=solve(st,B1);if(!sol)return null;let n=sol.length;for(let q=1;q<P.eff;q++){const s2=solve(st,B2,3,10);if(s2&&s2.length<n)n=s2.length}
   return{st:make(L,seed,big),P,moves:n,seed,time:Math.round(n*P.spm+P.pad)}}
  for(let a=0;a<200;a++){if(a&&a%25===0)P.Ef++;const st=build(P);if(!st)continue;let sol=solve(st,B1);if(!sol)continue;
   /* the clock is set from the tidiest of several solutions, so later levels reward planning rather than speed */
   for(let q=1;q<P.eff;q++){const s2=solve(st,B2,3,10);if(s2&&s2.length<sol.length)sol=s2}
   return{st,P,moves:sol.length,time:Math.round(sol.length*P.spm+P.pad)}}
  /* never reached in testing; a tiny safe wall rather than a crash */
  return{st:{clears:0,q:[],qi:0,mc:0,dm:9,sh:[{lock:0,mys:false,L:[[0,0,E]]},{lock:0,mys:false,L:[[0,E,E]]}]},P,moves:1,time:30}}
 /* booster: remix every item on the open shelves, and guarantee one front row comes up as a triple */
 function shuffleWall(st){const base=clone(st);let res=null;
  for(let a=0;a<8;a++){const n=clone(base),cells=[],vals=[];
   for(const s of n.sh)if(!locked(n,s))s.L.forEach((r,d)=>{for(let i=0;i<3;i++)if(r[i]>=0){cells.push({r,i,s,d});vals.push(r[i])}});
   shuffle(vals);cells.forEach((c,k)=>c.r[c.i]=vals[k]);
   const full=shuffle(n.sh.filter(s=>!locked(n,s)&&!s.L[0].includes(E))).sort((a,b)=>a.L.length-b.L.length),cnt={};vals.forEach(v=>cnt[v]=(cnt[v]||0)+1);
   const xs=shuffle(Object.keys(cnt).filter(k=>cnt[k]>=3).map(Number));
   if(full.length&&xs.length){const row=full[0].L[0],x=xs[0];for(let i=0;i<3;i++)if(row[i]!==x){const c=cells.find(c=>c.r!==row&&c.r[c.i]===x);if(c){c.r[c.i]=row[i];row[i]=x}}}
   if(n.sh.some(s=>s.L.some((r,d)=>d>0&&rowTriple(r))))continue;
   res=n;if(solve(n,700))break}
  if(res)st.sh.forEach((s,k)=>s.L=res.sh[k].L);return!!res}
 return{TUNE,TUNE_B,BAKE,BAKE_B,sig,make,genFresh,hash,wallEmpty,dropSlot,deliver,tick,rowTriple,rowEmpty,locked,clone,settle,settleAll,apply,won,left,hasSpace,rank,solve,params,gen,shuffleWall}
})();

/* ================= sound ================= */
let AC=null;
function snd(f,d,type='sine',v=.05,f2=0,delay=0){if(store.get('mute',false))return;try{AC=AC||new(window.AudioContext||window.webkitAudioContext)();if(AC.state==='suspended')AC.resume();const t=AC.currentTime+delay,o=AC.createOscillator(),gn=AC.createGain();o.type=type;o.frequency.setValueAtTime(f,t);if(f2)o.frequency.exponentialRampToValueAtTime(f2,t+d);gn.gain.setValueAtTime(v,t);gn.gain.exponentialRampToValueAtTime(.0001,t+d);o.connect(gn).connect(AC.destination);o.start(t);o.stop(t+d+.03)}catch(e){}}
const SCALE=[523,587,659,784,880,1047,1175,1319,1568,1760];
const S={
 lift:()=>snd(520,.07,'triangle',.05,780),
 drop:()=>{snd(210,.07,'triangle',.07,130);snd(640,.03,'sine',.03)},
 back:()=>snd(300,.09,'sine',.04,200),
 pop:k=>{const f=SCALE[Math.min(k,SCALE.length-1)];snd(f,.16,'triangle',.07);snd(f*1.26,.18,'triangle',.06,0,.07);snd(f*1.5,.26,'triangle',.06,0,.14);snd(180,.08,'square',.03,90)},
 slide:()=>snd(240,.2,'sine',.035,520),
 unlock:()=>{snd(160,.1,'square',.05,90);snd(700,.08,'triangle',.05,0,.08);snd(1050,.16,'triangle',.05,0,.16)},
 mix:()=>{for(let i=0;i<6;i++)snd(400+Math.random()*500,.05,'triangle',.035,0,i*.05)},
 time:()=>{snd(660,.1,'sine',.06);snd(990,.2,'sine',.06,0,.1)}
};

/* ================= item art: twelve groceries, each its own silhouette and colour ================= */
const INK='#3a2545';
const ink=(g,f,lw=2)=>{g.fillStyle=f;g.fill();g.lineWidth=lw;g.strokeStyle=INK;g.lineJoin='round';g.stroke()};
const hg=(g,x0,x1,c)=>{const q=g.createLinearGradient(x0,0,x1,0);q.addColorStop(0,shade(c,.3));q.addColorStop(.5,c);q.addColorStop(1,shade(c,-.28));return q};
const shine=(g,x,y,w,h)=>{g.fillStyle='rgba(255,255,255,.6)';rr(g,x,y,w,h,w/2);g.fill()};
const ln=(g,a,b,c,d)=>{g.beginPath();g.moveTo(a,b);g.lineTo(c,d);g.stroke()};
function star(g,x,y,R,r,n){g.beginPath();for(let i=0;i<n*2;i++){const a=i/n*Math.PI-Math.PI/2,q=i%2?r:R;g.lineTo(x+Math.cos(a)*q,y+Math.sin(a)*q)}g.closePath()}
const CC=['#e8344e','#5aa2ff','#ffc21f','#22c08a','#ff7fb8','#3550c8','#ffa62b','#9b5cf0','#ff4d6a','#c9803c','#19b4c9','#8fe3c0'];
const NAMES=['jam','milk','pineapple','soda','donut','sauce','cheese','cereal','melon','bread','tin','cone'];
const DRAW=[
 /* 0 jam jar */ g=>{rr(g,-13,-31,26,31,8);ink(g,hg(g,-13,13,'#e8344e'));g.fillStyle='#fff6e6';rr(g,-9,-23,18,14,3);g.fill();g.fillStyle='#e8344e';dot(g,0,-15,3.8);g.fillStyle='#3fae4a';ell(g,0,-19.4,3.2,1.5);
  rr(g,-12,-41,24,11,3);ink(g,'#fff');g.save();rr(g,-11,-40,22,9,2);g.clip();g.fillStyle='#ff7d92';for(let x=-12;x<12;x+=6)g.fillRect(x,-41,3,11);g.fillStyle='rgba(232,52,78,.45)';g.fillRect(-12,-37,24,3);g.restore();shine(g,-10.4,-27,2.8,15)},
 /* 1 milk carton */ g=>{g.beginPath();g.moveTo(-12,0);g.lineTo(-12,-31);g.lineTo(-6,-41);g.lineTo(-6,-46);g.lineTo(6,-46);g.lineTo(6,-41);g.lineTo(12,-31);g.lineTo(12,0);g.closePath();ink(g,hg(g,-12,12,'#f1f5ff'));
  g.fillStyle='#3b8cff';g.fillRect(-11,-24,22,14);g.fillStyle='#fff';dot(g,-3,-16,3.6);dot(g,2.5,-17.5,4.4);dot(g,5,-15,3);g.fillStyle='#3b8cff';g.fillRect(-11,-5,22,3);
  g.strokeStyle=INK;g.lineWidth=1.3;ln(g,-12,-31,12,-31);ln(g,-6,-41,6,-41)},
 /* 2 pineapple */ g=>{for(const a of[-.75,.75,-.38,.38,0]){g.save();g.translate(0,-27);g.rotate(a);g.beginPath();g.moveTo(-3.6,0);g.quadraticCurveTo(-4.4,-10,0,-19);g.quadraticCurveTo(4.4,-10,3.6,0);g.closePath();ink(g,a?'#2fae55':'#49c96a',1.7);g.restore()}
  g.beginPath();g.ellipse(0,-15,12.5,15,0,0,TAU);ink(g,hg(g,-13,13,'#ffc21f'));g.save();g.beginPath();g.ellipse(0,-15,11.4,13.9,0,0,TAU);g.clip();g.strokeStyle='rgba(196,112,0,.75)';g.lineWidth=1.3;for(let i=-48;i<24;i+=8){ln(g,i,-32,i+32,2);ln(g,i+32,-32,i,2)}g.restore()},
 /* 3 soda can */ g=>{rr(g,-10.5,-39,21,39,5);ink(g,hg(g,-10,10,'#22c08a'));g.save();rr(g,-9.6,-38,19.2,37,4);g.clip();g.fillStyle='#fff';g.beginPath();g.moveTo(-11,-11);g.lineTo(11,-26);g.lineTo(11,-18);g.lineTo(-11,-3);g.fill();g.fillStyle='#d6dce6';g.fillRect(-11,-39,22,5.5);g.fillRect(-11,-3.5,22,4);g.restore();
  g.fillStyle=INK;rr(g,-3.4,-37.6,6.8,2.2,1.1);g.fill();shine(g,-7.6,-30,2.4,15)},
 /* 4 donut */ g=>{g.beginPath();g.arc(0,-16,15.5,0,TAU);g.moveTo(4.6,-16);g.arc(0,-16,4.6,0,TAU,true);ink(g,'#e7a964');g.beginPath();g.arc(0,-17,12.6,0,TAU);g.moveTo(6.2,-16.4);g.arc(0,-16.4,6.2,0,TAU,true);g.fillStyle='#ff7fb8';g.fill();
  [[-8,-22,.5,'#fff'],[6,-25,-.6,'#ffe14d'],[9,-14,1.2,'#6ad4ff'],[-9,-11,-.3,'#ffe14d'],[0,-27,1.5,'#6ad4ff'],[2,-7.5,.2,'#fff'],[-3,-25,-1,'#9b5cf0']].forEach(([x,y,a,c])=>{g.save();g.translate(x,y);g.rotate(a);g.fillStyle=c;rr(g,-2.2,-.9,4.4,1.8,.9);g.fill();g.restore()})},
 /* 5 sauce bottle */ g=>{rr(g,-4.2,-41,8.4,16,2);ink(g,'#2b3f9e');rr(g,-9.5,-29,19,29,6.5);ink(g,hg(g,-9,9,'#3550c8'));rr(g,-5.4,-47,10.8,7,2.2);ink(g,'#ffcf3a');g.fillStyle='#ffedb8';rr(g,-7,-21,14,13,2.5);g.fill();g.fillStyle='#e8344e';star(g,0,-14.5,4.6,2.1,5);g.fill();shine(g,-6.8,-26.5,2.2,7)},
 /* 6 cheese wedge */ g=>{g.beginPath();g.moveTo(-16,0);g.lineTo(-16,-14);g.lineTo(11,-28);g.lineTo(16,-14);g.lineTo(16,0);g.closePath();ink(g,'#ffa62b');g.beginPath();g.moveTo(-16,-14);g.lineTo(11,-28);g.lineTo(16,-14);g.closePath();ink(g,'#ffdc70',1.6);
  g.fillStyle='#de7c0c';dot(g,-8,-6.4,3.2);dot(g,3.5,-5,2.3);dot(g,10.5,-8.6,1.7);g.fillStyle='#f0b93a';ell(g,5,-19,3,1.7)},
 /* 7 cereal box */ g=>{rr(g,-13,-44,26,44,2.5);ink(g,hg(g,-13,13,'#9b5cf0'));g.fillStyle='#ffd23a';star(g,0,-29,10,5,8);g.fill();g.fillStyle='#fff';g.beginPath();g.arc(0,-11.5,8.5,0,Math.PI);g.fill();g.fillStyle='#ffb84a';ell(g,0,-11.5,8.5,2.6);g.fillStyle='rgba(255,255,255,.3)';g.fillRect(-11,-42,3,40)},
 /* 8 watermelon slice */ g=>{g.beginPath();g.arc(0,-19,17.5,0,Math.PI);g.closePath();ink(g,'#2fae55');g.beginPath();g.arc(0,-19,14.4,0,Math.PI);g.closePath();g.fillStyle='#d8f7c4';g.fill();g.beginPath();g.arc(0,-19,12.6,0,Math.PI);g.closePath();g.fillStyle='#ff4d6a';g.fill();
  g.fillStyle=INK;[[-7,-15],[0,-11.5],[7,-15],[-2.5,-16.2],[3.4,-15.6]].forEach(([x,y])=>ell(g,x,y,1.1,1.8));g.strokeStyle=INK;g.lineWidth=2;ln(g,-17.5,-19,17.5,-19)},
 /* 9 bread loaf */ g=>{g.beginPath();g.moveTo(-15,0);g.lineTo(-16,-13);g.bezierCurveTo(-19,-31,19,-31,16,-13);g.lineTo(15,0);g.closePath();ink(g,hg(g,-16,16,'#c9803c'));g.strokeStyle='#f6d59b';g.lineWidth=2.6;g.lineCap='round';ln(g,-9,-17,-5,-22);ln(g,-2,-18,2,-23);ln(g,5,-17,9,-22);g.lineCap='butt';g.fillStyle='rgba(90,40,0,.2)';g.fillRect(-14,-5,28,4)},
 /* 10 fish tin */ g=>{rr(g,-15.5,-15,31,15,4.5);ink(g,hg(g,-15,15,'#19b4c9'));g.beginPath();g.ellipse(0,-15,15.5,4.8,0,0,TAU);ink(g,'#e4eaf1');g.strokeStyle='#9aa7b8';g.lineWidth=1.2;g.beginPath();g.ellipse(0,-15,10.5,2.8,0,0,TAU);g.stroke();
  g.fillStyle='#fff';ell(g,-1.5,-5.6,6,3);g.beginPath();g.moveTo(3.5,-5.6);g.lineTo(8.5,-8.8);g.lineTo(8.5,-2.4);g.fill();g.fillStyle=INK;dot(g,-4.4,-6.2,.9)},
 /* 11 ice cream cone */ g=>{g.beginPath();g.moveTo(-9.5,-22);g.lineTo(9.5,-22);g.lineTo(0,0);g.closePath();ink(g,'#e9b467');g.save();g.clip();g.strokeStyle='rgba(150,90,20,.6)';g.lineWidth=1.1;for(let i=-24;i<16;i+=5){ln(g,i,-24,i+14,2);ln(g,i+14,-24,i,2)}g.restore();
  g.beginPath();g.arc(0,-31,11.8,Math.PI*.92,Math.PI*.08);g.quadraticCurveTo(10,-20,6,-22.5);g.quadraticCurveTo(2,-18.5,-2,-22.5);g.quadraticCurveTo(-7,-19,-11.4,-25);g.closePath();ink(g,hg(g,-12,12,'#8fe3c0'));g.beginPath();g.arc(0,-44.5,3.3,0,TAU);ink(g,'#e8344e',1.6);shine(g,-7,-37,2.6,6)}
];
let IT=null,CRATE=null;
function items(){if(IT)return IT;
 IT=DRAW.map(fn=>{const n=sprite(44,58,22,54,fn,3),tint=a=>sprite(44,58,22,54,g=>{g.drawImage(n.c,-22,-54,44,58);g.globalCompositeOperation='source-atop';g.fillStyle=`rgba(38,42,82,${a})`;g.fillRect(-22,-54,44,58)},2);return{n,d:tint(.72),s:tint(.9)}});
 CRATE=sprite(44,58,22,54,g=>{rr(g,-13,-34,26,34,6);g.fillStyle='#565d9a';g.fill();g.lineWidth=2;g.strokeStyle='#23264a';g.stroke();g.fillStyle='rgba(255,255,255,.12)';rr(g,-10,-31,20,5,2.5);g.fill();label(g,'?',0,-15.5,23,'#ffd95e','#23264a',3.5)},3);
 return IT}
function drawItem(g,x,y,sc,type,dd=0,mys=false,rot=0,sx=1,sy=1){const it=items()[type];g.save();g.translate(x,y);if(rot)g.rotate(rot);g.scale(sc*sx,sc*sy);
 const im=s=>g.drawImage(s.c,-s.ax,-s.ay,s.w,s.h);
 if(mys&&dd>0){if(dd<1){im(it.n);g.globalAlpha=dd;im(CRATE)}else{im(CRATE);if(dd>1){g.globalAlpha=Math.min(1,dd-1)*.5;g.fillStyle='#2a2e55';rr(g,-13,-34,26,34,6);g.fill()}}}
 else if(dd<=0)im(it.n);
 else if(dd<1){im(it.n);g.globalAlpha=dd;im(it.d)}
 else{im(it.d);if(dd>1){g.globalAlpha=Math.min(1,dd-1);im(it.s)}}
 g.globalAlpha=1;g.restore()}

const ICON={mix:'<path d="M3 7h4.5c5 0 5.5 10 10.5 10H21M3 17h4.5c1.6 0 2.7-1 3.6-2.4M21 7h-3c-1.6 0-2.7 1-3.6 2.4" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><path d="M18 4l3 3-3 3M18 14l3 3-3 3" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>',
 time:'<circle cx="11" cy="13" r="8" fill="none" stroke="currentColor" stroke-width="2.6"/><path d="M11 8.5V13l3 2M8.5 2.5h5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><path d="M19 3v6M16 6h6" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>'};
const POP=.3,SLIDE=.36,COMBO=2.6;
const eob=u=>1+2.2*Math.pow(u-1,3)+1.2*Math.pow(u-1,2);
/* Big board view: the wall scrolls between these screen lines */
const VT=72,VB=702;
const fmt=t=>{t=Math.max(0,Math.ceil(t));return Math.floor(t/60)+':'+String(t%60).padStart(2,'0')};

const Game={
 _logic:Lg,
 bestLine(){const c=store.get('shelfCombo',0);return c>1?`Best combo x${c}`:''},
 begin(arc){this.arc=arc||null;this.big=!arc&&!!(AP.big&&AP.big());this.lvk=this.big&&AP.lvKey?AP.lvKey('shelf'):'shelfLevel';
  this.level=arc?Math.min(7,1+Math.floor((arc.level-1)*.75)):store.get(this.lvk,1);this.setup()},
 setup(){
  const lv=Lg.gen(this.level,this.seed,this.big);this.camY=0;this.pan=null;this.ufx=new FX();this.cab=null;this.seed=lv.seed;this.st=lv.st;this.tmax=this.time=lv.time;this.total=Lg.left(this.st);
  const n=this.st.sh.length;
  Object.assign(this,{t:0,started:false,over:false,endT:0,combo:0,lastClear:-9,moves:0,drag:null,sel:null,flyers:[],spin:0,jam:false,jamT:0,idle:0,hint:null,shake:0,
   dInt:lv.P.dm*1.5,dT:lv.P.dm*1.5+5,dFlash:0,lastDeliv:false,dHold:0,an:Array(n).fill(null),inc:Array(n).fill(0),lk:this.st.sh.map(s=>s.lock?1:0),bn:this.st.sh.map(()=>[9,9,9]),intro:0});
  this.fx=new FX();this.uses={mix:1,time:1};this.layout();this.bg=null;
  hud('Shelf Control','','');this.sub();setPill(fmt(this.time));
  dock([{id:'mix',label:'Shuffle',icon:ICON.mix,n:1,fn:()=>this.useMix(),aria:'Shuffle the open shelves and get a free match'},{id:'time',label:'+15s',icon:ICON.time,n:1,fn:()=>this.useTime(),aria:'Add fifteen seconds'}]);
  if(!this.arc){if(this.level===1)toast('Drag three of a kind onto one shelf');else if(this.level===7)toast('The shutter opens after a few matches');else if(this.level===8)toast('New: deliveries! Keep a slot free for each crate');else if(this.level===9)toast('? crates hide what is behind')}
 },
 sub(){setSub(this.arc?`${Lg.left(this.st)} left`:`${this.big?'Big · ':''}Level ${this.level} · ${Lg.left(this.st)} left`)},
 layout(){if(this.big)return this.layoutBig();const n=this.st.sh.length,cols=n<=4?2:3,k=cols===2?1.42:1,rows=Math.ceil(n/cols),cw=126*k,ch=(cols===2?114:rows>=4?118:130)*k,W=cols*cw,H=rows*ch,x0=(LW-W)/2,y0=78+(606-H)/2;
  this.k=k;this.cw=cw;this.ch=ch;this.wall={x:x0,y:y0,w:W,h:H};
  this.pos=this.st.sh.map((_,s)=>{const r=Math.floor(s/cols),c=s%cols,inRow=r<rows-1?cols:n-cols*(rows-1);return{x:x0+(cols-inRow)*cw/2+c*cw,y:y0+r*ch}})},
 /* Big board: always three full-size compartments across (touch targets as on Small), as many rows as it takes; a wall taller than the view scrolls (drag empty space, wheel or arrow keys; dragging an item to an edge scrolls too) */
 layoutBig(){const n=this.st.sh.length,cols=3,k=1,rows=Math.ceil(n/cols),cw=126,ch=118,W=cols*cw,H=rows*ch,x0=(LW-W)/2,fit=H<=VB-VT-30,y0=fit?78+(606-H)/2:VT+14;
  this.k=k;this.cw=cw;this.ch=ch;this.wall={x:x0,y:y0,w:W,h:H};this.maxCam=fit?0:Math.max(0,y0+H+44-VB);
  this.pos=this.st.sh.map((_,s)=>{const r=Math.floor(s/cols),c=s%cols,inRow=r<rows-1?cols:n-cols*(rows-1);return{x:x0+(cols-inRow)*cw/2+c*cw,y:y0+r*ch}})},
 wp(p){return this.big?{x:p.x,y:p.y+this.camY}:p},
 scrollBy(dy){if(this.big&&this.maxCam>0)this.camY=clamp(this.camY+dy,0,this.maxCam)},
 key(k,down){if(!down||!this.big||!this.maxCam||this.over)return false;const m={ArrowUp:-60,ArrowDown:60,PageUp:-300,PageDown:300,Home:-1e4,End:1e4}[k];if(!m)return false;this.scrollBy(m);return true},
 sx(s,i,dd=0){return this.pos[s].x+this.cw/2+(i-1)*38*this.k*(1-.14*Math.min(dd,1.5))},
 sy(s,dd=0){return this.pos[s].y+this.ch-15*this.k-(dd<=1?24*dd:24+15*(dd-1))*this.k},
 open(s){return!Lg.locked(this.st,this.st.sh[s])&&!this.an[s]&&this.lk[s]<=0},
 busy(){return this.flyers.length||this.an.some(Boolean)||this.spin>0},
 /* ---- input ---- */
 itemAt(p){const k=this.k;for(let s=0;s<this.pos.length;s++){if(!this.open(s))continue;const by=this.sy(s);for(let i=0;i<3;i++){if(this.st.sh[s].L[0][i]<0||this.hidden(s,i))continue;if(Math.abs(p.x-this.sx(s,i))<=19*k&&p.y>by-52*k&&p.y<by+12*k)return{s,i}}}return null},
 target(x,y,from,r=62){let best=null,bd=r*this.k;for(let s=0;s<this.pos.length;s++){if(!this.open(s))continue;for(let i=0;i<3;i++){if(this.st.sh[s].L[0][i]>=0)continue;const d=Math.hypot(x-this.sx(s,i),(y-(this.sy(s)-22*this.k))*.8);if(d<bd){bd=d;best={s,i}}}}return best},
 hidden(s,i){const d=this.drag;if(d&&d.s===s&&d.i===i)return true;for(const f of this.flyers)if(f.s===s&&f.i===i)return true;return false},
 down(p0){if(this.over||this.spin>0)return;this.idle=0;this.hint=null;
  this.pan=null;if(this.big&&p0.y<VT-6)return;const p=this.wp(p0);
  if(this.sel){const tg=this.target(p.x,p.y+0,null,30),sl=this.sel;if(tg&&this.open(sl.s)&&this.st.sh[sl.s].L[0][sl.i]>=0&&!this.itemAt(p)){this.sel=null;this.place({s:sl.s,i:sl.i,type:this.st.sh[sl.s].L[0][sl.i],x:this.sx(sl.s,sl.i),y:this.sy(sl.s)-22*this.k,lift:1},tg);return}if(!this.big)this.sel=null}
  const h=this.itemAt(p);
  /* Big: a press on empty space pans the wall; a tap there (no drag) drops the selection */
  if(this.big){if(!h){this.pan={y:p0.y,c:this.camY,moved:false};return}this.sel=null}
  if(!h)return;
  const bx=this.sx(h.s,h.i),by=this.sy(h.s)-22*this.k;
  this.drag={s:h.s,i:h.i,type:this.st.sh[h.s].L[0][h.i],x:bx,y:by,ox:p.x-bx,oy:p.y-by,px:p.x,py:p.y,qx:p0.x,qy:p0.y,moved:false,lift:0,rot:0,vx:0,t:0};
  this.started=true;S.lift()},
 move(p0){const pn=this.pan;if(pn){if(Math.abs(p0.y-pn.y)>6)pn.moved=true;if(pn.moved)this.camY=clamp(pn.c-(p0.y-pn.y),0,this.maxCam||0);return}
  const d=this.drag;if(!d)return;const p=this.wp(p0),cy=this.big?this.camY:0;d.qx=p0.x;d.qy=p0.y;if(Math.hypot(p.x-d.px,p.y-d.py)>7)d.moved=true;
  const nx=clamp(p.x-d.ox*.5,14,LW-14),ny=clamp(p.y-d.oy*.5,70+cy,LH-60+cy);d.vx=lerp(d.vx,nx-d.x,.5);d.x=nx;d.y=ny},
 up(){if(this.pan){if(!this.pan.moved)this.sel=null;this.pan=null;return}const d=this.drag;if(!d)return;this.drag=null;if(this.over)return;
  const tg=d.moved&&this.open(d.s)&&this.st.sh[d.s].L[0][d.i]===d.type?this.target(d.x,d.y,d):null;
  if(tg&&!(tg.s===d.s&&tg.i===d.i))this.place(d,tg);
  else{if(!d.moved){this.sel={s:d.s,i:d.i}}else S.back();
   this.flyers.push({type:d.type,x0:d.x,y0:d.y+22*this.k,x1:this.sx(d.s,d.i),y1:this.sy(d.s),t:0,dur:.14,s:d.s,i:d.i,ret:true,rot:d.rot})}},
 place(d,tg){const st=this.st,k=this.k;st.sh[d.s].L[0][d.i]=E;st.sh[tg.s].L[0][tg.i]=d.type;this.inc[tg.s]++;this.moves++;this.started=true;this.lastDeliv=false;
  const x1=this.sx(tg.s,tg.i),y1=this.sy(tg.s),dist=Math.hypot(x1-d.x,y1-d.y-22*k);
  this.flyers.push({type:d.type,x0:d.x,y0:d.y+22*k,x1,y1,t:0,dur:clamp(dist/900,.09,.26),s:tg.s,i:tg.i,rot:d.rot||0,arc:dist>80});
  this.settleShelf(d.s)},
 /* ---- the visible version of Lg.settle: one pop or one slide at a time ---- */
 settleShelf(s){const sh=this.st.sh[s];if(this.an[s]||this.inc[s]>0||Lg.locked(this.st,sh))return;
  if(Lg.rowTriple(sh.L[0])){this.an[s]={k:'pop',t:0};if(this.drag&&this.drag.s===s)this.drag=null;if(this.sel&&this.sel.s===s)this.sel=null}
  else if(sh.L.length>1&&Lg.rowEmpty(sh.L[0])){sh.L.shift();this.an[s]={k:'slide',t:0};S.slide()}},
 cleared(s,type){const k=this.k,cx=this.pos[s].x+this.cw/2,cy=this.sy(s)-24*k;
  this.combo=this.t-this.lastClear<COMBO?this.combo+1:1;this.lastClear=this.t;S.pop(this.combo-1);if(!this.arc&&this.combo>store.get('shelfCombo',0))store.set('shelfCombo',this.combo);
  for(let i=0;i<3;i++){const x=this.sx(s,i);this.fx.burst(x,cy,[CC[type],'#fff',shade(CC[type],.4),'#ffe27a'],9,170*k);this.fx.ring(x,cy,15*k,'#fff')}
  this.fx.ring(cx,cy,44*k,CC[type],.55);this.shake=.12;
  if(this.combo>2){this.time+=1;this.fx.text(cx,cy-18*k,`Combo x${this.combo}  +1s`,'#ffe27a',18,1)}else if(this.combo>1)this.fx.text(cx,cy-16*k,'Combo x2','#ffe27a',17,.9);else this.fx.text(cx,cy-14*k,['Nice!','Pop!','Yum!','Sorted!'][rnd(0,3)],'#fff',16,.7);
  this.sub();
  this.st.sh.forEach((sh,q)=>{if(sh.lock&&this.lk[q]===1&&sh.lock<=this.st.clears){this.lk[q]=.999;S.unlock();this.fx.text(this.pos[q].x+this.cw/2,this.pos[q].y+this.ch/2,'Unlocked!','#ffe27a',18,1)}});
  if(Lg.won(this.st))this.finish(true)},
 deliver(){const st=this.st,t=Lg.dropSlot(st),k=this.k;if(!t){this.finish(false,'deliv');return}
  st.qi++;st.sh[t.s].L[0][t.i]=t.x;this.inc[t.s]++;this.lastDeliv=true;this.dHold=0;const x=this.sx(t.s,t.i),y=this.sy(t.s);
  this.flyers.push({type:t.x,x0:x,y0:this.pos[t.s].y+30*k,x1:x,y1:y,t:0,dur:.28,s:t.s,i:t.i,rot:0});
  this.fx.text(x,y-60*k,'Delivery!','#ffe27a',15,.9);this.fx.ring(x,y-22*k,26*k,'#ffe27a',.5);S.slide();/* level 20+: the first crates come at half speed, then the full pace */this.dT=this.dInt*(this.level>=20&&!this.arc&&st.qi<4?1.5:1);this.sub()},
 useTime(){if(this.over||this.uses.time<=0)return;this.uses.time--;dockSet('time',this.uses.time);this.time+=15;S.time();(this.big?this.ufx:this.fx).text(LW/2,96,'+15 seconds','#7dffb0',22,1.1)},
 useMix(){if(this.over||this.uses.mix<=0)return;if(this.busy()||this.drag){toast('One moment…');return}
  this.sel=null;if(!Lg.shuffleWall(this.st)){toast('Nothing to shuffle');return}
  this.uses.mix--;dockSet('mix',this.uses.mix);this.spin=.5;this.jam=false;S.mix();this.started=true},
 finish(win,why){if(this.over)return;this.over=true;this.win=win;this.why=why;this.endT=0;this.drag=null;this.sel=null;
  if(win){(this.big?this.ufx:this.fx).confetti();sfx.win()}else sfx.lose()},
 ended(){const win=this.win;
  if(this.arc){AP.arcade.end(win,win?90+Math.round(70*clamp(this.time/this.tmax,0,1))+20*(this.uses.mix+this.uses.time):0);return}
  if(win){const fr=this.time/this.tmax,st=fr>.33?3:fr>.14?2:1;store.set(this.lvk||'shelfLevel',this.level+1);const L=this.level;this.level++;
   modal({title:'Shelves cleared!',stars:st,text:`Level ${L} sorted in ${this.moves} moves with ${fmt(this.time)} to spare.`,btns:[{t:'Next level',p:1,f:()=>this.setup()},{t:'Menu',f:()=>location.hash=''}]})}
  else modal({title:this.why==='time'?"Time's up":this.why==='deliv'?'Delivery jammed':'Shelves jammed',text:this.why==='time'?`The shop closed with ${Lg.left(this.st)} items still to sort.`:this.why==='deliv'?'A crate landed in the last free slot and nothing could move. Watch the countdown and keep a slot spare for every delivery.':'Every slot is full and nothing can move. Keep a slot free next time.',btns:[{t:'Try again',p:1,f:()=>this.setup()},{t:'Menu',f:()=>location.hash=''}]})},
 update(dt){this.t+=dt;this.intro=Math.min(1,this.intro+dt*1.6);this.fx.update(dt);this.shake=Math.max(0,this.shake-dt);
  this.ufx.update(dt);
  const d=this.drag;if(d&&this.big&&this.maxCam>0&&d.moved){const y=d.qy,v=y<VT+70?-(VT+70-y)*7:y>VB-70?(y-VB+70)*7:0;
   if(v){const c=this.camY;this.camY=clamp(c+clamp(v,-650,650)*dt,0,this.maxCam);d.py-=this.camY-c;d.y=clamp(d.qy+this.camY-d.oy*.5,70+this.camY,LH-60+this.camY)}}
  if(d){d.t+=dt;d.lift=Math.min(1,d.lift+dt*9);d.rot=lerp(d.rot,clamp(d.vx*.035,-.4,.4),Math.min(1,dt*14));d.vx*=Math.pow(.001,dt)}
  for(const row of this.bn)for(let i=0;i<3;i++)row[i]+=dt;
  for(let s=0;s<this.lk.length;s++)if(this.lk[s]>0&&this.lk[s]<1){this.lk[s]=Math.max(0,this.lk[s]-dt*1.8);if(this.lk[s]<=0)this.settleShelf(s)}
  /* flying items land, squash, and may complete a triple */
  for(const f of this.flyers){f.t+=dt;if(f.t>=f.dur){f.done=true;this.bn[f.s][f.i]=0;if(!f.ret){this.inc[f.s]--;S.drop();this.fx.puff(f.x1,f.y1-2,'rgba(255,255,255,.7)',4,30*this.k,3)}}}
  if(this.flyers.some(f=>f.done)){const done=this.flyers.filter(f=>f.done);this.flyers=this.flyers.filter(f=>!f.done);for(const f of done)if(!f.ret)this.settleShelf(f.s)}
  for(let s=0;s<this.an.length;s++){const a=this.an[s];if(!a)continue;a.t+=dt;const sh=this.st.sh[s];
   if(a.k==='pop'&&a.t>=POP){const type=sh.L[0][0];sh.L[0]=[E,E,E];this.st.clears++;this.an[s]=null;this.cleared(s,type);this.settleShelf(s)}
   else if(a.k==='slide'&&a.t>=SLIDE){this.an[s]=null;this.bn[s]=[0,0,0];this.settleShelf(s)}}
  if(this.spin>0){this.spin-=dt;if(this.spin<=0){this.spin=0;for(let s=0;s<this.an.length;s++)this.settleShelf(s)}}
  if(this.over){this.endT+=dt;if(this.endT>(this.win?1.1:.7)&&this.endT-dt<=(this.win?1.1:.7))this.ended();return}
  if(this.started&&dt>0){const b=this.time;this.time-=dt;if(this.time<=10&&Math.ceil(this.time)!==Math.ceil(b)&&this.time>0)sfx.tick();
   if(this.time<=0){this.time=0;setPill('0:00',true);this.finish(false,'time');return}}
  setPill(fmt(this.time),this.time<=10);
  if(this.started&&dt>0&&this.st.qi<this.st.q.length&&this.spin<=0){if(Lg.wallEmpty(this.st)&&!this.busy())this.dT=Math.min(this.dT,.5);const b=this.dT;this.dT-=dt;if(this.dT<=3&&this.dT>0&&Math.ceil(this.dT)!==Math.ceil(b))sfx.tick();if(this.dT<=0){
    /* a crate due while an item is in hand waits (up to a second) so the player's drop resolves first and the slot they aim at is not stolen */
    if(this.drag&&this.dHold<1){this.dHold+=dt;this.dT=0}
    else if(!Lg.dropSlot(this.st)&&this.uses.mix>0)this.dT=.4;else{this.deliver();if(this.over)return}}}
  /* jammed: no free slot anywhere on the open shelves */
  if(!this.busy()&&!this.drag&&!Lg.hasSpace(this.st)&&!Lg.won(this.st)&&!this.lk.some(v=>v>0&&v<1)){
   if(this.uses.mix>0){if(!this.jam){this.jam=true;toast(this.lastDeliv?'A crate took the last slot! Tap Shuffle':'Jammed! Tap Shuffle')}}else this.finish(false,this.lastDeliv?'deliv':'jam')}else this.jam=false;
  /* a gentle hint on the first levels when the player waits */
  if(!this.drag&&!this.sel&&!this.busy())this.idle+=dt;
  if(this.idle>(this.level<=2?4:9)&&!this.hint&&this.level<=4&&!this.arc){const m=Lg.rank(this.st)[0];this.hint=m||null;this.idle=0}
 },
 /* ---- drawing ---- */
 /* part: undefined = the whole screen (Small, and Big walls that fit); 'back' = the fixed backdrop and 'cab' = the scrolling cabinet of a tall Big wall */
 mkBg(part){const P=this.pos,cw=this.cw,ch=this.ch,k=this.k,w=this.wall,tall=part==='cab',HH=tall?w.y+w.h+80:LH;
  return sprite(LW,HH,0,0,g=>{
   if(part!=='cab'){const s=g.createLinearGradient(0,0,0,LH);s.addColorStop(0,'#ffe9cf');s.addColorStop(1,'#ffd3b0');g.fillStyle=s;g.fillRect(0,0,LW,LH);
   g.fillStyle='rgba(255,255,255,.28)';for(let x=10;x<LW;x+=40)g.fillRect(x,0,18,LH)}
   if(part==='back')return;
   /* floor */
   const fy=tall?w.y+w.h+26:Math.min(LH-58,w.y+w.h+26);g.fillStyle='#e9b98f';g.fillRect(0,fy,LW,HH-fy);g.fillStyle='#d9a377';g.fillRect(0,fy,LW,5);g.fillStyle='rgba(255,255,255,.2)';for(let x=-20;x<LW;x+=50){g.beginPath();g.moveTo(x,HH);g.lineTo(x+30,fy+5);g.lineTo(x+54,fy+5);g.lineTo(x+24,HH);g.fill()}
   /* cabinet: one wooden box per compartment so short last rows still look built */
   for(const p of P){g.fillStyle='rgba(80,40,20,.22)';rr(g,p.x-1,p.y+3,cw+2,ch+5,12*k);g.fill()}
   for(const p of P){g.fillStyle='#a8632f';rr(g,p.x-2,p.y-2,cw+4,ch+6,12*k);g.fill();g.fillStyle='#d99a56';rr(g,p.x-2,p.y-2,cw+4,ch+2,12*k);g.fill();g.fillStyle='rgba(255,255,255,.3)';rr(g,p.x+6,p.y,cw-12,2.5,1.2);g.fill()}
   for(const p of P){const ix=p.x+5*k,iy=p.y+6*k,iw=cw-10*k,ih=ch-17*k;
    const q=g.createLinearGradient(0,iy,0,iy+ih);q.addColorStop(0,'#272b52');q.addColorStop(1,'#3f4683');g.fillStyle=q;rr(g,ix,iy,iw,ih,7*k);g.fill();
    g.fillStyle='rgba(0,0,0,.2)';rr(g,ix,iy,iw,9*k,7*k);g.fill();
    g.fillStyle='rgba(255,255,255,.05)';for(let y=iy+ih-34*k;y<iy+ih;y+=9*k)g.fillRect(ix,y,iw,1.2);
    /* plank */
    g.fillStyle='#8f5226';rr(g,p.x+1,p.y+ch-12*k,cw-2,11*k,4*k);g.fill();g.fillStyle='#f0bb78';rr(g,p.x+1,p.y+ch-13*k,cw-2,8*k,4*k);g.fill();g.fillStyle='rgba(255,255,255,.45)';rr(g,p.x+6,p.y+ch-12*k,cw-12,2*k,1*k);g.fill()}
  },2)},
 drawShelf(g,s){const sh=this.st.sh[s],a=this.an[s],k=this.k,L=sh.L;let e=0;if(a&&a.k==='slide')e=1-eob(clamp(a.t/SLIDE,0,1));
  const intro=clamp(this.intro*1.6-s*(this.big?Math.min(.04,.5/this.pos.length):.04),0,1);
  for(let d=Math.min(L.length-1,2);d>=0;d--){const dd=Math.max(0,d+e),sc=k*(1-.2*Math.min(dd,1)-.08*Math.max(0,dd-1));
   for(let i=0;i<3;i++){const x=L[d][i];if(x<0)continue;if(d===0&&this.hidden(s,i))continue;
    const px=this.sx(s,i,dd),py=this.sy(s,dd);let sx=1,sy=1,rot=0,z=sc*(.6+.4*eob(intro));
    if(d===0){const b=this.bn[s][i];if(b<.28){const u=b/.28,q=Math.sin(u*Math.PI*2.5)*(1-u)*.2;sy=1-q;sx=1+q}
     if(a&&a.k==='pop'){const u=a.t/POP;z*=1+.32*Math.sin(u*Math.PI*.9);rot=Math.sin(u*20)*.12;sy*=1+.1*u}
     if(this.spin>0){const u=1-this.spin/.5;sx*=Math.cos(u*Math.PI*3);z*=1+.15*Math.sin(u*Math.PI)}
     const sl=this.sel;if(sl&&sl.s===s&&sl.i===i){z*=1.12;rot=Math.sin(this.t*7)*.09}
     g.fillStyle='rgba(20,16,50,.3)';ell(g,px,py+1,14*k,3.4*k)}
    drawItem(g,px,py-(d===0&&this.sel&&this.sel.s===s&&this.sel.i===i?5*k:0),z,x,dd,sh.mys&&(d>0||e>0),rot,sx,sy);
    if(d===0&&a&&a.k==='pop'){g.globalAlpha=.55*Math.sin(clamp(a.t/POP,0,1)*Math.PI);g.fillStyle='#fff';dot(g,px,py-22*k,(16+a.t/POP*12)*k);g.globalAlpha=1}}}
  /* shutter over a locked shelf */
  const lk=this.lk[s];if(lk>0){const p=this.pos[s],ix=p.x+5*k,iy=p.y+6*k,iw=this.cw-10*k,ih=(this.ch-17*k)*lk;
   g.save();rr(g,ix,iy,iw,this.ch-17*k,7*k);g.clip();g.fillStyle='rgba(176,188,214,.93)';g.fillRect(ix,iy,iw,ih);
   for(let y=iy+ih-4;y>iy-8;y-=8*k){g.fillStyle='rgba(255,255,255,.4)';g.fillRect(ix,y,iw,2);g.fillStyle='rgba(60,70,110,.28)';g.fillRect(ix,y+2,iw,1.6)}
   g.fillStyle='#7d89ab';g.fillRect(ix,iy+ih-5*k,iw,5*k);g.restore();
   if(lk>=1){const cx=p.x+this.cw/2,cy=p.y+this.ch/2-6*k,n=Math.max(0,sh.lock-this.st.clears),w=1+Math.sin(this.t*3)*.03;
    g.save();g.translate(cx,cy);g.scale(k*w,k*w);g.strokeStyle=INK;g.lineWidth=7;g.beginPath();g.arc(0,-9,9,Math.PI,0);g.stroke();g.strokeStyle='#dfe6f2';g.lineWidth=3.6;g.beginPath();g.arc(0,-9,9,Math.PI,0);g.stroke();
    rr(g,-16,-9,32,27,7);ink(g,'#ffc83a',2.4);g.fillStyle='rgba(255,255,255,.4)';rr(g,-12,-6,24,4,2);g.fill();label(g,String(n),0,6,19,'#fff',INK,3.5);g.restore();
    label(g,n===1?'1 match':n+' matches',cx,cy+34*k,11.5*k,'#fff','#3b4468',3)}}},
 draw(g){if(!this.st)return;const tall=this.big&&this.maxCam>0;if(!this.bg){this.bg=this.mkBg(tall?'back':undefined);if(tall)this.cab=this.mkBg('cab')}const k=this.k;
  g.save();if(this.shake>0)g.translate(rand(-1,1)*this.shake*14,rand(-1,1)*this.shake*14);
  blit(g,this.bg,0,0);
  /* time bar */
  const fr=clamp(this.time/this.tmax,0,1),bw=LW-32;g.fillStyle='rgba(60,30,20,.18)';rr(g,16,58,bw,9,4.5);g.fill();
  if(fr>0){g.fillStyle=this.time<=10?'#ff3b4e':fr<.35?'#ffa62b':'#35c26e';rr(g,16,58,Math.max(9,bw*fr),9,4.5);g.fill();g.fillStyle='rgba(255,255,255,.4)';rr(g,19,59.5,Math.max(3,bw*fr-6),2.6,1.3);g.fill()}
  /* a tall Big wall: everything below is drawn in wall space, scrolled by camY and clipped under the clock */
  if(tall){g.save();g.beginPath();g.rect(-20,VT-4,LW+40,LH);g.clip();g.translate(0,-this.camY);blit(g,this.cab,0,0)}
  for(let s=0;s<this.pos.length;s++)this.drawShelf(g,s);
  /* glowing targets while something is held */
  const d=this.drag,act=d||this.sel;
  if(act&&!this.over){const near=d&&d.moved?this.target(d.x,d.y,d):null,pu=.5+.5*Math.sin(this.t*8);
   for(let s=0;s<this.pos.length;s++){if(!this.open(s))continue;for(let i=0;i<3;i++){if(this.st.sh[s].L[0][i]>=0)continue;const x=this.sx(s,i),y=this.sy(s),hot=near&&near.s===s&&near.i===i,m=hot?3:0;
    g.fillStyle=hot?'rgba(255,226,122,.5)':`rgba(255,255,255,${.1+pu*.1})`;rr(g,x-(16+m)*k,y-(46+m)*k,(32+m*2)*k,(46+m)*k,8*k);g.fill();
    g.strokeStyle=hot?'#fff3b0':`rgba(255,226,122,${.55+pu*.4})`;g.lineWidth=hot?3:2;g.setLineDash(hot?[]:[5*k,4*k]);g.lineDashOffset=-this.t*14;g.stroke();g.setLineDash([])}}}
  /* hint: a ghost hand path from one item to a slot */
  const h=this.hint;if(h&&!act&&this.st.sh[h.s].L[0][h.i]===h.x&&this.st.sh[h.d].L[0][h.j]<0){const u=(this.t*.8)%1,x0=this.sx(h.s,h.i),y0=this.sy(h.s)-22*k,x1=this.sx(h.d,h.j),y1=this.sy(h.d)-22*k,e=u<.75?u/.75:1,x=lerp(x0,x1,e*e*(3-2*e)),y=lerp(y0,y1,e*e*(3-2*e))-Math.sin(e*Math.PI)*24;
   g.globalAlpha=.6*(u<.9?1:(1-u)*10);drawItem(g,x,y+22*k,k*1.05,h.x);g.globalAlpha=1;g.strokeStyle='#fff';g.lineWidth=3;g.beginPath();g.arc(x1,y1,(14+Math.sin(this.t*6)*2)*k,0,TAU);g.stroke()}
  for(const f of this.flyers){const u=clamp(f.t/f.dur,0,1),e=u*u*(3-2*u);drawItem(g,lerp(f.x0,f.x1,e),lerp(f.y0,f.y1,e)-(f.arc?Math.sin(u*Math.PI)*16*k:0),k*lerp(1.16,1,e),f.type,0,false,(f.rot||0)*(1-e))}
  if(d){const lift=d.lift,by=d.y+22*k;g.fillStyle=`rgba(20,16,50,${.28*lift})`;ell(g,d.x+5*lift,by+12*k*lift,15*k,4.5*k);
   drawItem(g,d.x,by-6*k*lift,k*(1+.2*lift),d.type,0,false,d.rot+Math.sin(d.t*9)*.06*lift)}
  /* next delivery: a crate badge with the item and a countdown ring over the shelf it is heading for */
  if(this.st.qi<this.st.q.length&&!this.over){const st=this.st,t=Lg.dropSlot(st),e=st.q[st.qi],u=clamp(this.dT/this.dInt,0,1),hot=this.dT<3||!t,w=hot?1+.1*Math.sin(this.t*12):1,
    bx=t?this.pos[t.s].x+this.cw/2:LW/2,by0=t?this.pos[t.s].y+7*k:this.wall.y-4,R=17*w,
    /* tall Big wall: the badge stays on screen, pinned to the nearer edge with an arrow when its shelf is scrolled away */
    by=tall?clamp(by0,this.camY+VT+22,this.camY+VB-44):by0,pin=by<by0?1:by>by0?-1:0;
   if(t&&this.dT<4){const x=this.sx(t.s,t.i),y=this.sy(t.s);g.strokeStyle=`rgba(255,120,90,${.6+.4*Math.sin(this.t*10)})`;g.lineWidth=2.5;g.setLineDash([4,4]);rr(g,x-16*k,y-46*k,32*k,46*k,8*k);g.stroke();g.setLineDash([]);g.globalAlpha=.35;drawItem(g,x,y,k*.9,e.x);g.globalAlpha=1}
   g.fillStyle='rgba(30,20,60,.3)';dot(g,bx,by+2.5,R+3);g.fillStyle=hot?'#ffe9e2':'#fff8ea';dot(g,bx,by,R+2);g.strokeStyle='#e5d3b8';g.lineWidth=4;g.beginPath();g.arc(bx,by,R,0,TAU);g.stroke();
   g.strokeStyle=hot?'#ff3b4e':'#ff9a2b';g.lineWidth=4;g.lineCap='round';g.beginPath();g.arc(bx,by,R,-Math.PI/2,-Math.PI/2+TAU*(1-u));g.stroke();g.lineCap='butt';
   drawItem(g,bx,by+12,.52*w,e.x);
   if(pin){const ay=by+pin*(R+22);g.fillStyle=hot?'#c2263b':INK;g.beginPath();g.moveTo(bx-8,ay-pin*6);g.lineTo(bx+8,ay-pin*6);g.lineTo(bx,ay+pin*4);g.closePath();g.fill()}
   const left=st.q.length-st.qi;label(g,t?(this.started?Math.max(1,Math.ceil(this.dT))+'s':'crate')+(left>1?' · '+left:''):'No room!',bx,by+R+9,10.5,'#fff',hot?'#c2263b':INK,3)}
  this.fx.draw(g);
  if(tall){g.restore();this.ufx.draw(g);
   /* scroll bar */
   const vh=VB-VT,th=vh*vh/(vh+this.maxCam),ty=VT+(vh-th)*this.camY/this.maxCam;g.fillStyle='rgba(60,30,20,.15)';rr(g,LW-7,VT,4,vh,2);g.fill();g.fillStyle='rgba(60,30,20,.45)';rr(g,LW-7,ty,4,th,2);g.fill();
   if(this.camY<this.maxCam-4&&this.t<6&&!this.started){const a=.6+.4*Math.sin(this.t*4);g.globalAlpha=a;label(g,'Drag empty space to scroll  ▼',LW/2,VB-10,13,'#fff',INK,3.5);g.globalAlpha=1}}
  else if(this.big)this.ufx.draw(g);
  if(this.jam){const w=.5+.5*Math.sin(this.t*6);label(g,'Jammed! Tap Shuffle',LW/2,tall?VT+22:Math.max(86,this.wall.y-(this.st.qi<this.st.q.length?40:2)),17+w*1.5,'#fff','#c2263b',5)}
  g.restore()},
 /* animated menu card */
 art(g,t){items();const u=(t*.42)%1;
  const s=g.createLinearGradient(0,0,0,180);s.addColorStop(0,'#ffe9cf');s.addColorStop(1,'#ffcfa6');g.fillStyle=s;g.fillRect(0,0,320,180);
  g.fillStyle='rgba(255,255,255,.3)';for(let x=6;x<320;x+=36)g.fillRect(x,0,16,180);
  const cell=(x,y,w,h)=>{g.fillStyle='#a8632f';rr(g,x-3,y-3,w+6,h+9,10);g.fill();g.fillStyle='#d99a56';rr(g,x-3,y-3,w+6,h+5,10);g.fill();const q=g.createLinearGradient(0,y,0,y+h);q.addColorStop(0,'#272b52');q.addColorStop(1,'#3f4683');g.fillStyle=q;rr(g,x+3,y+4,w-6,h-14,6);g.fill();g.fillStyle='#f0bb78';rr(g,x,y+h-12,w,8,4);g.fill();g.fillStyle='#8f5226';rr(g,x,y+h-5,w,4,2);g.fill()};
  cell(14,22,140,138);cell(166,22,140,138);
  const by=146,L=i=>40+i*44,R=i=>192+i*44,sc=1.12;
  const pop=u>.5&&u<.62,gone=u>=.62,sl=clamp((u-.62)/.14,0,1),dd=1-eob(sl);
  /* back rows */
  if(!gone){[3,7,5].forEach((x,i)=>drawItem(g,L(i)*.8+84*.2,by-30,sc*.74,x,1))}else[3,7,5].forEach((x,i)=>drawItem(g,lerp(L(i),L(i)*.8+84*.2,Math.max(0,dd)),by-30*Math.max(0,dd),sc*(1-.26*Math.max(0,dd)),x,Math.max(0,dd)));
  [9,1].forEach((x,i)=>drawItem(g,R(i+1)*.8+236*.2,by-30,sc*.74,x,1));
  if(!gone){const z=pop?1+.3*Math.sin((u-.5)/.12*Math.PI):1;drawItem(g,L(0),by,sc*z,0);drawItem(g,L(1),by,sc*z,0);if(u>.44)drawItem(g,L(2),by,sc*z,0)}
  drawItem(g,R(1),by,sc,2);drawItem(g,R(2),by,sc,10);
  if(u<=.44){const e=clamp((u-.1)/.3,0,1),q=e*e*(3-2*e),x=lerp(R(0),L(2),q),y=by-Math.sin(q*Math.PI)*34-(e>0&&e<1?8:0);
   if(e<=0)drawItem(g,R(0),by,sc,0);else{g.fillStyle='rgba(20,16,50,.25)';ell(g,x+4,y+8,16,4.5);drawItem(g,x,y,sc*1.15,0,0,false,Math.sin(t*9)*.1)}
   if(e<1){g.strokeStyle=`rgba(255,226,122,${.6+.4*Math.sin(t*8)})`;g.lineWidth=2.5;g.setLineDash([5,4]);rr(g,L(2)-18,by-52,36,52,8);g.stroke();g.setLineDash([])}}
  if(u>.5&&u<.8){const e=(u-.5)/.3;for(let i=0;i<3;i++)for(let j=0;j<7;j++){const a=j/7*TAU+i,r=e*46;g.globalAlpha=1-e;g.fillStyle=[CC[0],'#fff','#ffe27a'][j%3];g.fillRect(L(i)+Math.cos(a)*r-2.5,by-24+Math.sin(a)*r+e*e*30-2,5,4)}g.globalAlpha=1;
   label(g,'Pop!',L(1),by-50-e*18,20,'#fff')}
 }
};
/* mouse wheel scrolls a tall Big wall */
if(typeof addEventListener==='function')addEventListener('wheel',e=>{if(AP.getScene&&AP.getScene()===Game&&Game.big&&Game.maxCam>0&&!Game.over)Game.scrollBy(e.deltaY*.7)},{passive:true});
AP.register('shelf',Game,{big:true,title:'Shelf Control',blurb:'A wall of shelves stuffed with groceries. Drag any item to any free slot: three of a kind on one shelf pop and the row behind slides forward. Empty the whole wall before the shop closes, and never let every slot fill up.'});
})();
