'use strict';
/* FLOOR IT: a number-fight tower puzzle. Send the hero to a floor; beat only smaller numbers and add them to yours.
   Every floor of a tower has to be cleared, the boss comes out last, so the puzzle is the ORDER. */
(()=>{
const{LW,LH,TAU,COL,rnd,rand,clamp,lerp,smooth,store,shade,rr,dot,ell,label,sprite,blit,sfx,FX,toast,modal,hud,setSub,setPill}=AP;

/* =====================================================================================
   RULES (pure functions: no drawing, so node can test them)
   level  = {P0, flood, towers:[{floors:[{type,n,key,lock}]}], B, opt, path}
   state  = {t, alive[], P, keys, cnt}
   ===================================================================================== */
function rng32(a){return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
function init(lv){return{t:0,alive:lv.towers[0].floors.map(()=>true),P:lv.P0,keys:0,cnt:lv.flood||0}}
function outcome(f,P){switch(f.type){
 case'enemy':case'boss':return P>f.n?P+f.n:-1;
 case'plus':return P+f.n;case'x2':return P*2;case'half':return Math.max(1,Math.floor(P/2));
 case'spikes':case'thief':return P>f.n?P-f.n:-1;default:return P}}
function legal(lv,s){const fl=lv.towers[s.t].floors,out=[];let others=0;
 for(let i=0;i<fl.length;i++)if(s.alive[i]&&fl[i].type!=='boss')others++;
 for(let i=0;i<fl.length;i++){if(!s.alive[i])continue;const f=fl[i];
  if(f.type==='boss'){if(!others)out.push(i)}else if(!f.lock||s.keys>0)out.push(i)}
 return out}
/* one move; mutates s. r: dead | win | ok | next (tower cleared). flooded: index of the floor the water took, or -1 */
function step(lv,s,i){const tw=lv.towers[s.t],f=tw.floors[i],np=outcome(f,s.P);if(np<0)return{r:'dead',flooded:-1};
 s.P=np;if(f.lock)s.keys--;if(f.key)s.keys++;s.alive[i]=false;if(f.type==='boss')return{r:'win',flooded:-1};
 let flooded=-1;
 if(lv.flood&&s.alive.some(a=>a)&&--s.cnt<=0){s.cnt=lv.flood;
  for(let j=0;j<s.alive.length;j++)if(s.alive[j]&&tw.floors[j].type!=='boss'){flooded=j;s.alive[j]=false;break}}
 if(!s.alive.some(a=>a)){s.t++;s.alive=lv.towers[s.t].floors.map(()=>true);s.keys=0;s.cnt=lv.flood||0;return{r:'next',flooded}}
 return{r:'ok',flooded}}
const copy=s=>({t:s.t,alive:s.alive.slice(),P:s.P,keys:s.keys,cnt:s.cnt});
/* exact solver: every operation is monotone in P, so for one (tower, floors left, flood clock, keys) only the highest P matters */
function solve(lv,s0){const memo=new Map(),path=[];let best=-1,bp=null;
 (function rec(s){const k=s.t+'|'+s.alive.map(a=>a?1:0).join('')+'|'+s.cnt+'|'+s.keys,m=memo.get(k);if(m!==undefined&&m>=s.P)return;memo.set(k,s.P);
  for(const i of legal(lv,s)){const c=copy(s),r=step(lv,c,i).r;if(r==='dead')continue;path.push(i);
   if(r==='win'){if(s.P>best){best=s.P;bp=path.slice()}}else rec(c);path.pop()}})(copy(s0));
 return{P:best,path:bp}}
/* play a whole level with a policy; returns the power the hero brings to the boss (0 = died on the way) */
function play(lv,pol){const s=init(lv);for(;;){const mv=legal(lv,s);if(!mv.length)return 0;const pre=s.P,i=pol(lv,s,mv),r=step(lv,s,i).r;if(r==='dead')return 0;if(r==='win')return pre}}
function greedy(kind){return(lv,s,mv)=>{const fl=lv.towers[s.t].floors,P=s.P,
  E=mv.filter(i=>(fl[i].type==='enemy'||fl[i].type==='boss')&&P>fl[i].n),
  pk=mv.filter(i=>['plus','x2','key'].includes(fl[i].type)),
  tr=mv.filter(i=>['spikes','thief','half'].includes(fl[i].type)&&outcome(fl[i],P)>0);
  const by=(a,sg)=>a.slice().sort((x,y)=>sg*((fl[x].n||0)-(fl[y].n||0)))[0];
  if(kind==='pick'&&pk.length)return by(pk,-1);
  if(E.length)return by(E,kind==='big'?-1:1);
  if(pk.length)return by(pk,-1);
  if(tr.length)return by(tr,1);
  return mv[0]}}
const randomPol=R=>(lv,s,mv)=>{const fl=lv.towers[s.t].floors,ok=mv.filter(i=>outcome(fl[i],s.P)>=0);const a=ok.length?ok:mv;return a[Math.floor(R()*a.length)]};

/* every power the hero can leave tower t with (or bring to the boss), entering with P; best first */
function exits(lv,t,P){const out=new Set(),fl=lv.towers[t].floors,seen=new Set();
 (function rec(s){const k=s.alive.map(a=>a?1:0).join('')+'|'+s.cnt+'|'+s.keys+'|'+s.P;if(seen.has(k))return;seen.add(k);
  for(const i of legal(lv,s)){if(fl[i].type==='boss'){out.add(s.P);continue}const c=copy(s),r=step(lv,c,i).r;if(r==='dead')continue;if(r==='next')out.add(c.P);else rec(c)}})({t,alive:fl.map(()=>true),P,keys:0,cnt:lv.flood||0});
 return[...out].sort((a,b)=>b-a)}
/* near-miss table: what reaches the boss if each tower is played best, second best or third best (all combinations), best first */
function near(lv){const n=lv.towers.length,res=[],memo={},ex=(t,P)=>memo[t+'|'+P]||(memo[t+'|'+P]=exits(lv,t,P));
 (function rec(t,P){if(t===n){res.push(P);return}const e=ex(t,P);for(let r=0;r<3;r++)rec(t+1,e.length?e[Math.min(r,e.length-1)]:0)})(0,lv.P0);return res.sort((a,b)=>b-a)}
const FLOORS=[[3],[4],[4],[5],[5],[3,4],[4,4],[4,5],[5,5],[5,5],[5,6],[5,6],[6,6],[4,4,5],[4,5,5],[5,5,5],[5,5,6],[5,6,6],[6,6,6],[6,6,7]];
/* Big boards: taller towers (up to 10 floors) and more of them, about 2-2.5x the moves of the same Small level */
const FLOORS_BIG=[[7],[8],[9],[10],[10],[7,8],[8,9],[9,10],[7,7,8],[7,8,8],[8,8,9],[8,8,9],[8,9,9],[7,7,8,8],[7,8,8,9],[8,8,8,9],[8,8,9,9],[8,9,9,10],[9,9,10,10],[9,10,10,10]];
const MUST={3:'plus',4:'x2',5:'half',7:'spikes',9:'key',10:'thief'};
/* difficulty dials, level 1 (gentle) to 20 (hard), then held. Arcade rounds use shorter towers. */
function dial(L,arc,big){const l=clamp(L,1,20),u=(l-1)/19,pool=[];
 if(l>=3)pool.push('plus','plus');if(l>=4)pool.push('x2','x2');if(l>=5)pool.push('half','half');
 if(l>=7)pool.push('spikes','spikes');if(l>=9)pool.push('key');if(l>=10)pool.push('thief');
 let fl=(big?FLOORS_BIG:FLOORS)[l-1];if(arc)fl=l<3?[3]:l<6?[4]:l<9?[5]:l<13?[3,4]:[4,4];
 return{fl,pool,must:arc?null:MUST[L],flood:l>=17?2:l>=12?3:0,
  q:l<=5?[1,.9,.8,.65,.5][l-1]:.5*Math.exp(-(l-5)*.19),   /* share of careless (random but not suicidal) orders that still win */
  lo:lerp(.5,.8,u),                                        /* boss is at least this share of the best possible power */
  near:fl.length>1?clamp(lerp(.85,.25,(l-6)/14)+(MUST[l]||l===12||l===14||l===17?.1:0),.2,.9):null, /* share of near-best lines (see near) that still beat the boss */
  greedy:l>=5,gpick:l>=5,maxP:big?(l<6?2000:l<12?5000:9999):l<6?200:l<12?500:999,big:!!big,p0:[3+Math.floor(l/4),8+Math.floor(l/3)]}}
function build(R,D,L){const ri=(a,b)=>a+Math.floor(R()*(b-a+1)),rf=(a,b)=>a+R()*(b-a),sh=a=>{for(let i=a.length-1;i>0;i--){const j=ri(0,i);[a[i],a[j]]=[a[j],a[i]]}return a};
 const lv={P0:ri(D.p0[0],D.p0[1]),towers:[],flood:D.flood};let P=lv.P0;
 for(let ti=0;ti<D.fl.length;ti++){const n=D.fl[ti],last=ti===D.fl.length-1,m=last?n-1:n,types=[];
  const cap={plus:2,x2:m>=5&&L>=11?2:1,half:m>=5&&L>=15?2:1,spikes:2,thief:1,key:1};
  let ns=D.pool.length&&m>=2?clamp(Math.round(m*rf(.3,.6)),D.must&&!ti?1:0,m-1):0;
  if(D.must&&!ti&&ns>0)types.push(D.must);
  for(let k=0;types.length<ns&&k<40;k++){const ty=D.pool[ri(0,D.pool.length-1)];if(types.filter(x=>x===ty).length<cap[ty]&&(ty!=='key'||m>=3))types.push(ty)}
  while(types.length<m)types.push('enemy');sh(types);
  const fl=[];let keyAt=-1;
  for(const ty of types){
   const foe=()=>{if(P<2)return null;const r=R()<.3?rf(.78,.97):rf(.2,.65),e=clamp(Math.round(P*r),1,P-1);P+=e;return{type:'enemy',n:e}};
   let f=null;
   if(ty==='enemy')f=foe();
   else if(ty==='plus'){f={type:'plus',n:Math.max(1,Math.round(P*rf(.2,.55)))};P+=f.n}
   else if(ty==='x2'){f={type:'x2'};P*=2}
   else if(ty==='half'){if(P>=4){f={type:'half'};P=Math.floor(P/2)}}
   else if(ty==='spikes'||ty==='thief'){const e=Math.max(1,Math.round(P*(ty==='thief'?rf(.3,.6):rf(.2,.45))));if(e<P){f={type:ty,n:e};P-=e}}
   else if(ty==='key'){if(L>=11&&R()<.5)f=foe();else f={type:'key'};if(f){f.key=true;keyAt=fl.length}}
   if(!f)return null;fl.push(f)}
  if(keyAt>=0){if(keyAt>=fl.length-1)return null;fl[ri(keyAt+1,fl.length-1)].lock=true}
  sh(fl);if(last)fl.push({type:'boss',n:0});lv.towers.push({floors:fl});
  if(!last){ /* scale the next tower to what a good player brings out of this one */
   lv.towers.push({floors:[{type:'boss',n:0}]});const b=solve(lv,init(lv)).P;lv.towers.pop();if(b<2)return null;P=Math.max(2,Math.round(b*rf(.7,1)))}}
 return lv}
/* baked by running gen() offline: solo levels 1-30 (seed = level) and 8 arcade layouts for each arcade level 2-14 (seeds ASEED); gen() remains the fallback */
const BAKE_SOLO=["5;0;16;17;e4,e8,b16;012;1;0;17,17,17",
 "4;0;11;12;e2,e2,e4,b11;0123;1;0;12,12,12",
 "4;0;16;17;p2,e8,e3,b16;0213;1;0;17,17,17",
 "4;0;17;24;x,p2,e5,e1,b17;12304;0.5;0;24,24,18",
 "7;0;18;26;p6,e6,e11,h,b18;30124;0.455;0;15,15,15",
 "10;0;52;88;e5,h,e4|e10,x,e20,b52;1200213;0.585;0.8888888888888888;48,48,48",
 "9;0;23;30;e6,s6,e4,x|h,e8,e6,b23;02310123;0.3575;0.8888888888888888;23,23,18",
 "6;0;24;42;p3,e6,e3,h|h,e8,e6,x,b24;302102134;0.4325;0.7777777777777778;23,23,16",
 "11;0;36;56;e3,h,kK,e6L,e4|e8,h,e11,x,b36;1023410234;0.225;0.7777777777777778;31,31,21",
 "9;0;55;82;e5,e2,e4,t11,h|x,p11,e8,e17,b55;0234112304;0.1675;0.7777777777777778;0,0,0",
 "7;0;44;56;e3K,e3L,t4,e1,e2|h,e20,e8,x,e4,b44;01234042315;0.1975;0.6666666666666666;44,44,28",
 "7;3;175;192;e3,x,e7L,h,e6K|p24,e31,e86,x,e9,b175;134204325;0.1375;0.6666666666666666;150,150,0",
 "12;3;36;53;s3,e5,e8,h,s7,e3|e8,p9L,e9K,s6,e9,b36;0124502145;0.0725;0.5555555555555556;0,0,0",
 "11;3;163;211;e11,e3,x,s3|p13,e51,e47,e21|e18,s51,e75,h,b163;1022130124;0.06;0.5925925925925926;131,131,105",
 "12;3;114;227;e5,t3,s4,e1|e7,e22L,h,e4K,e8|e35,e104,e23,p32,b114;01303140314;0.1075;0.4444444444444444;107,107,107",
 "13;3;411;511;p6,e12L,e18,e6,kK|e22,e63L,s22,e13K,e15|kK,x,e187L,e92,b411;324103140124;0.04;0.4074074074074074;234,234,234",
 "12;2;321;455;x,e4,s9,e20,e12|e108,e13,t17,x,e81|s67,e41,t106,e106,e75,b321;1034302401345;0.085;0.48148148148148145;284,284,313",
 "12;2;314;320;e5,x,e4,h,e11|e14,e5,p11,s11,e45,p4|e160,p38,e115,e20,p42,b314;3214024512345;0.03;0.3333333333333333;243,243,243",
 "10;2;131;145;t8,e9,e6,e6,e11,p9|e14,s16,s11,h,e13,e13|t28L,e47,e19,s13,e18K,b131;1245024512345;0.0575;0.2962962962962963;112,94,93",
 "14;2;285;343;e8,e4,e7,h,p2,e21|p30,s67,h,e21,e43,e41|e17,h,h,e58,p66,e15,b285;0245034503456;0.015;0.25925925925925924;234,232,161",
 "10;2;655;678;s10,s5,e3,e7,e7,p4|p42,s19,e26,e54,e11,p13|e590L,e133,p88,p47,e189K,e102,b655;2345023512456;0.04;0.25925925925925924;647,647,493",
 "9;2;58;62;p3,e2,e3,e1,t4,h|s4,e3,h,e7,s6,e5|s8,kK,e13,e13,e13,s14L,b58;0234013512346;0.02;0.2222222222222222;0,0,0",
 "13;2;519;546;e4,s4,e5K,p3,e9,hL|e76,e62,x,t146,e52,p9|e101,h,s185,h,e219,e211,b519;0234521404256;0.025;0.2222222222222222;0,365,365",
 "11;2;717;879;x,e5,h,e8,h,e4|e63,e23,p24,p47,h,e36|e90,e236,s72L,e185,e154K,t300,b717;1035203501346;0.0125;0.25925925925925924;501,501,504",
 "10;2;128;179;p22,h,e27,p10,e8,e74|e25,e16,e59,s50,e16,h|s18,h,e13,e27,e19,s40,b128;0234502402346;0.0275;0.25925925925925924;73,71,71",
 "11;2;670;716;kK,e10,s8,e8L,p10,e3|e57,s70,p42,e78,e39,e16|s88,h,e58,e272,e55,e76,b670;0134203423456;0.02;0.25925925925925924;662,662,668",
 "13;2;898;930;h,e7,s1,e6,e1,e5|e12,e33K,e23L,s47,e18,e65|h,e125,e95,e320,p150,e164,b898;1345412514356;0.0225;0.25925925925925924;875,0,0",
 "10;2;308;321;x,e15,x,e55L,e4,kK|h,h,e14,e37,e16,s33|h,e36,h,e84,e74,e32,b308;4025023413456;0.015;0.25925925925925924;287,287,281",
 "8;2;425;460;s2,e2,h,p2,e1,e2|p11,s11,e19,s8,e10,e6|e205,t172,x,e206,e39,e27,b425;1345024545236;0.02;0.25925925925925924;422,422,16",
 "9;2;646;702;p8,e7,e11,kK,e10,hL|s7,e35,s17,e16,e13,e7|x,e125,s37,e279,e80,t335,b646;0234134501346;0.01;0.25925925925925924;555,555,540"];
const BAKE_ARC=["4;0;10;11;e3,e4,b10;012;1;0;11,11,11/8;0;22;23;e6,e9,b22;012;1;0;23,23,23/6;0;20;21;e10,e5,b20;102;1;0;21,21,21/6;0;19;20;e9,e5,b19;102;1;0;20,20,20/5;0;13;14;e5,e4,b13;102;1;0;14,14,14/4;0;10;11;e5,e2,b10;102;1;0;11,11,11/4;0;12;13;e6,e3,b12;102;1;0;13,13,13/5;0;16;17;e4,e8,b16;012;1;0;17,17,17",
 "4;0;13;14;e5,p2,p3,b13;1023;1;0;14,14,14/5;0;21;22;p4,e3,e10,b21;0123;1;0;22,22,22/7;0;23;24;p5,e9,e3,b23;0123;1;0;24,24,24/6;0;19;20;p4,e3,e7,b19;0123;1;0;20,20,20/5;0;14;15;p2,e6,p2,b14;0123;1;0;15,15,15/9;0;24;25;e4,e9,p3,b24;0123;1;0;25,25,25/4;0;10;11;p1,e4,e2,b10;0123;1;0;11,11,11/3;0;10;11;e4,p1,e3,b10;1203;1;0;11,11,11",
 "5;0;24;38;p6,e8,x,b24;0123;0.5;0;38,38,30/5;0;16;22;e5,e1,x,b16;1023;0.48;0;22,22,16/8;0;35;54;x,p6,e13,b35;1203;0.495;0;54,54,41/6;0;25;38;e8,p5,x,b25;1023;0.5;0;38,38,30/5;0;19;28;e6,e3,x,b19;1023;0.5125;0;28,28,19/5;0;23;26;e3,x,e10,b23;0123;0.4925;0;26,26,23/5;0;18;26;e6,e2,x,b18;1023;0.485;0;26,26,18/5;0;18;26;e2,x,e6,b18;0213;0.5125;0;26,26,18",
 "6;0;6;8;h,e2,e3,b6;0123;0.5;0;5,5,5/6;0;6;8;h,e2,e3,b6;0123;0.5;0;5,5,5/8;0;8;13;h,e3,e6,b8;0123;0.5;0;8,8,8/9;0;9;13;e3,e6,h,b9;2013;0.5;0;9,9,9/4;0;3;5;e1,e2,h,b3;2013;0.5;0;3,3,3/9;0;6;7;e1,e2,h,b6;0213;0.5;0;6,6,6/7;0;6;8;h,p4,e1,b6;0123;0.5;0;6,6,6/5;0;4;5;e1,e2,h,b4;0213;0.5025;0;4,4,4",
 "8;0;31;35;e14,p10,e7,h,b31;31204;0.3375;0;19,19,19/6;0;16;18;e3,h,e7,p5,b16;13024;0.3625;0;10,10,10/7;0;19;22;p6,h,e6,e7,b19;10234;0.3375;0;13,13,13/8;0;23;25;h,e11,p6,e4,b23;02314;0.345;0;14,14,14/7;0;19;22;h,e8,p5,e6,b19;02314;0.3175;0;13,13,13/8;0;20;22;e8,p6,h,e4,b20;21034;0.3375;0;13,13,13/10;0;25;28;h,p5,e12,e6,b25;01324;0.36;0;16,16,16/6;0;17;20;p6,h,e6,e5,b17;10234;0.345;0;11,11,11",
 "5;0;13;14;p4,h,e5,e3,b13;10234;0.3;0;8,8,8/10;0;26;31;h,e9,e12,p5,b26;03124;0.305;0;18,18,18/6;0;15;16;e4,h,e7,p2,b15;13024;0.345;0;9,9,9/8;0;24;25;h,e11,p6,e4,b24;02314;0.345;0;14,14,14/7;0;19;22;h,e8,p5,e6,b19;02314;0.3175;0;13,13,13/8;0;20;22;e8,p6,h,e4,b20;21034;0.3375;0;13,13,13/8;0;20;22;e5,e9,p4,h,b20;32014;0.3;0;13,13,13/8;0;32;33;e14,p8,e7,h,b32;31204;0.3575;0;18,18,18",
 "5;0;13;14;e3,h,p3,e6,b13;12034;0.37;0;8,8,8/9;0;24;25;e3,e6,e12,h,b24;30124;0.31;0;15,15,15/5;0;13;15;h,p5,e4,e4,b13;01234;0.2375;0;9,9,9/8;0;24;25;h,e11,p6,e4,b24;02314;0.345;0;14,14,14/7;0;21;22;h,e8,p5,e6,b21;02314;0.3175;0;13,13,13/8;0;21;22;e8,p6,h,e4,b21;21034;0.3375;0;13,13,13/8;0;21;22;e5,e9,p4,h,b21;32014;0.3;0;13,13,13/9;0;35;36;e15,p9,e8,h,b35;31204;0.3575;0;20,20,20",
 "10;0;47;60;p5,x,e9|e19,e17,h,b47;0212013;0.42;0.7777777777777778;42,42,37/5;0;17;24;x,e5,e1|e8,e5,h,b17;2102013;0.5425;0.7777777777777778;17,17,14/8;0;39;55;x,e4,e10|e16,h,e17,b39;1201023;0.3925;0.7777777777777778;38,38,31/6;0;31;45;p9,x,e3|e13,h,e14,b31;0211023;0.53;0.7777777777777778;31,31,30/6;0;40;45;h,e3,e2|e19,e5,x,b40;0211203;0.3175;0.7777777777777778;0,0,0/8;0;39;54;e10,x,e7|h,e13,e16,b39;2010123;0.4975;0.7777777777777778;39,39,31/9;0;41;55;e7,e7,x|e14,e18,h,b41;0122013;0.56;0.7777777777777778;39,39,32/10;0;27;36;h,e6,e4|kK,x,e3L,b27;0210213;0.52;0.7777777777777778;26,26,23",
 "7;0;45;50;e3,h,p5|x,e22,e3,b45;1202013;0.4625;0.7777777777777778;0,0,0/5;0;17;24;x,e5,e1|e8,e5,h,b17;2102013;0.5425;0.7777777777777778;17,17,14/9;0;24;29;e14,e4,x|h,e3,e6,b24;1200123;0.5575;0.7777777777777778;24,24,22/6;0;31;45;p9,x,e3|e13,h,e14,b31;0211023;0.53;0.7777777777777778;31,31,30/8;0;38;53;e7,e9,x|e13,e16,h,b38;0122013;0.4975;0.7777777777777778;38,38,30/8;0;39;54;e10,x,e7|h,e13,e16,b39;2010123;0.4975;0.7777777777777778;39,39,31/9;0;41;55;e7,e7,x|e14,e18,h,b41;0122013;0.56;0.7777777777777778;39,39,32/10;0;27;36;h,e6,e4|kK,x,e3L,b27;0210213;0.52;0.7777777777777778;26,26,23",
 "8;0;21;26;e3,e13,p4|h,e9,p3,b21;0210123;0.48;0.6666666666666666;20,20,20/7;0;18;20;e3,h,e4|e3,p2,e6,b18;0120123;0.3375;0.6666666666666666;18,18,18/11;0;78;101;x,e10,e38|e15,e46,h,b78;1022013;0.2575;0.6666666666666666;70,70,0/8;0;42;51;e22,x,p4|h,e10,e18,b42;2100123;0.2325;0.6666666666666666;37,37,37/11;0;56;64;e36,x,e9|h,e16,e10,b56;2100123;0.24;0.6666666666666666;51,51,0/11;0;52;55;h,e6,e5|e13K,e3,e25L,b52;2010123;0.32;0.6666666666666666;52,52,52/5;0;13;16;p3,e4,e2|e3,h,e6,b13;0121023;0.465;0.6666666666666666;11,11,11/9;0;30;33;e6,e5,h|e5,p7,e8,b30;1200123;0.2725;0.6666666666666666;30,30,30",
 "8;3;26;58;e3,h,p6|x,e26,e3,b26;1022013;0.385;0.6666666666666666;0,0,0/8;3;22;25;e4,h,e5|e4,p3,e7,b22;0120123;0.3375;0.6666666666666666;22,22,22/12;3;78;112;x,e11,e41|e17,e52,h,b78;1022013;0.265;0.6666666666666666;78,78,0/9;3;50;61;e26,x,p5|h,e12,e22,b50;2100123;0.2325;0.6666666666666666;44,44,44/12;3;61;70;e39,x,e10|h,e18,e11,b61;2100123;0.24;0.6666666666666666;56,56,0/9;3;69;99;e7,e15,x|e38,p30,h,b69;0122103;0.44;0.6666666666666666;65,65,54/11;3;34;37;e6,e5,h|p7,e11,e5,b34;1200123;0.33;0.6666666666666666;34,34,34/10;3;35;39;e7,e6,h|e6,p9,e9,b35;1200123;0.2725;0.6666666666666666;35,35,35",
 "12;3;84;137;x,e17,e6,e10|h,p32,e66,b84;3100123;0.06;0.5555555555555556;71,71,69/8;3;26;31;e5,e3,h,x|e4,h,e11,b26;0131023;0.115;0.5555555555555556;23,23,19/11;3;48;60;e7,e6,s7,x|p19,e17,h,b48;0132013;0.1525;0.5555555555555556;42,42,35/11;3;99;131;p13,e19,x,e9|e32,h,e56,b99;0121023;0.0975;0.5555555555555556;70,70,72/9;3;53;66;x,e8,h,e8|h,e26,e15,b53;1300213;0.135;0.5555555555555556;45,45,37/12;3;67;84;e7,e11,x,h|p28,h,e26,b67;0121023;0.1075;0.5555555555555556;57,57,48/12;3;54;66;x,h,e10,e7|e23,e14,h,b54;2302013;0.125;0.5555555555555556;47,47,39/9;3;26;40;e7L,kK,e5,x|p5,e19,h,b26;1032013;0.1225;0.5555555555555556;22,22,23",
 "8;3;33;46;x,e5,h,e7|h,e20,e6,b33;1300213;0.11;0.5555555555555556;33,33,27/10;3;47;66;e6,x,t3,e6|e25,h,e19,b47;0311203;0.0875;0.5555555555555556;44,44,38/12;3;67;93;x,e7,e11,h|e41,p22,h,b67;1202103;0.095;0.5555555555555556;61,61,52/11;3;99;131;p13,e19,x,e9|e32,h,e56,b99;0121023;0.0975;0.5555555555555556;70,70,72/10;3;37;48;e5,s2,e12,x|h,e12,e9,b37;0230123;0.08;0.5555555555555556;37,37,29/11;3;97;108;x,e7,e7,p19|e48,e46,h,b97;1301203;0.085;0.5555555555555556;0,0,80/6;3;28;36;e6,x,e4,h|h,e11,e9,b28;2010123;0.085;0.5555555555555556;26,26,21/11;3;32;39;e3,x,e3,h|p13,h,e9,b32;0211023;0.1075;0.5555555555555556;28,28,25"];
const ASEED=[1,2,3,4,5,6,7,8].map(s=>s*7919%99999),TY={e:'enemy',p:'plus',x:'x2',h:'half',s:'spikes',t:'thief',k:'key',b:'boss'};
function unbake(str){const[P0,flood,B,opt,tw,path,wr,ns,gr]=str.split(';');
 return{P0:+P0,towers:tw.split('|').map(t=>({floors:t.split(',').map(c=>{const m=/^([a-z])(\d*)(K?)(L?)$/.exec(c),f={type:TY[m[1]]};if(m[2])f.n=+m[2];if(m[3])f.key=true;if(m[4])f.lock=true;return f})})),
  flood:+flood,B:+B,opt:+opt,path:[...path].map(Number),wr:+wr,ns:+ns,greedy:gr.split(',').map(Number)}}
/* Big boards, baked the same way (seed = level); levels past 30 cycle through 21-30 */
const BAKE_BIG=["3;0;35;36;e2,e11,e12,e3,e3,e2,b35;0345126;1;0;36,36,36",
 "4;0;28;29;e1,e6,e9,e2,e2,e3,e2,b28;03124567;1;0;29,29,29",
 "5;0;193;194;p3,e51,e10,p55,e7,e28,e6,e29,b193;031245678;1;0;194,194,194",
 "4;0;244;404;e44,p44,e40,e16,e10,x,e4,e2,p38,b244;1023467859;0.63;0;404,404,288",
 "6;0;55;99;e2,e2,p3,e2,e10,p10,e35,h,x,b55;7012345869;0.4375;0;52,52,44",
 "9;0;1318;1358;e8,p13,e15,p7,h,e8,e18|e32,e294,e162,x,p19,e144,e510,b1318;410235604321567;0.3725;0.8888888888888888;1290,1290,1258",
 "7;0;223;234;e2,e8,h,e1,e3,e5,p4,s4|p39,e11,e10,h,e55,e35,e30,e42,b223;37260415301245678;0.38;0.8888888888888888;116,116,116",
 "5;0;265;272;e3,e2,h,s1,e1,e1,e2,x,s1|e54,e22,p20,e6,p47,h,e69,e13,e31,b265;2410567385213046789;0.2375;0.7777777777777778;137,137,134",
 "6;0;1926;2020;e7,x,kK,h,e2L,e7,e10|e37,x,e166,e135,e21,h,e60|p148,h,e88,e385,e653L,e498,kK,b1926;2405361465012310235647;0.1775;0.8148148148148148;1000,1000,1000",
 "8;0;1761;1879;e8,t12,e3,e6,e9,p6,s4|h,e82,e25,p33,x,e8,e15,t101|h,e228,e244,e335,e471,e190,p287,b1761;20134560325614706123457;0.235;0.7777777777777778;920,920,888",
 "5;0;4454;4656;x,e9K,e43,s21,x,e41L,e4,e11|s127,e112,h,p87,e61,e63,p84,e39|e715,p526,e535,e369,e1142,h,p655,e488,b4454;6017423502341567510234678;0.1075;0.5925925925925926;2297,2297,2289",
 "11;3;3259;3495;e4,x,s3,e20,e11,e5,p8,p7|s37L,e321,e22,x,h,e44,e35K,e61|e227,e683,e847,e740,e177,h,e459,s304,b3259;5436712567311234678;0.015;0.7037037037037037;1899,1613,1554",
 "9;3;1790;2164;h,e4,e3,e9,e3,s3,e2,p8|e141,p35,e17,e58,s132,e50,e65,p14,e108|x,h,s173,s238,e303,e231,e172,e279,b1790;12346712356784702568;0.0125;0.5555555555555556;512,512,1582",
 "12;3;1727;2083;e3,e5,p5,s2,h,e2,e5|e12K,e42,p12,e46,e66,p8,e74L|e87K,t152L,s80,e121,e60,e130,h,s88|e308K,e296,e614,e651L,s518,p115,e443,b1727;3421560253460234570234567;0.0625;0.6049382716049383;0,0,0",
 "12;3;872;944;p16,e12,e10,e5,s14,e10,e16|e49,p22,p7,t50,h,e8,h,e26|e16,e9K,e12,p19,e58L,h,h,e31|s43,s108,e73,e221,e275,e74,t454,e159,b872;0124560124575013470253478;0.01;0.4691358024691358;0,774,773",
 "7;3;3952;4721;e21,s49,e3,e25,e9L,p34,e5K,x|e64,e51,s19,e81,e105,p83,h,h|e325,e143,e132,s438,e539,p335,e245,h|e937,e565,t465,e333,p541,s352,e493,h,b3952;5036476013450124560134568;0.005;0.41975308641975306;1859,1031,1026",
 "12;2;3177;4219;e2,e6,h,e2,h,p3,e2,e4|e78,s71,e78,p158,e22,e41,s139,e143|p618,t280,e229,e412,e110,s89,p149,e310K,e378L|e550,e868,s818,h,t653,s580,e882,e666,b3177;0135673025670236780145678;0.015;0.48148148148148145;927,767,870",
 "14;2;2309;2397;e8,t8,e2,e3,h,e8,x,p2|x,e35,e45,e26,e15,h,p69,s19,e78|e120,e144,e60,h,e94,h,e305,e86,s93|e593,e186,e231,t220,h,e192,s315,p169,p350,b2309;0235762034680146780235789;0;0.3333333333333333;663,810,438",
 "11;2;3275;3605;h,e6,s4,e14,s8,e9,e7,t18,e3|x,e25K,e120,p21,s68,e138L,h,e31,e10|e324,e277,e689,s236,s141,e101,h,e225,e185,h|x,e203,h,e51,e238,s917,e420,e206,h,b3275;12536813725802495781034679;0;0.2962962962962963;0,0,0",
 "8;2;1288;1294;e16,h,e9,e7,e3,h,x,s13,t15|e4,e8,h,e2,e5,e4,s6,e2,t6,h|h,h,e9,e5,e12,p7,p13,e65,e29,e62|s349,p130,e157,t375,p147,e100,e86,e431,e101,b1288;324678891345724567891245789;0;0.24691358024691357;1228,0,0",
 "10;2;6836;7070;h,e5,h,s4,s13,e7,e9,p12,e19|e47,s56L,s9,x,e83K,h,h,e59,e24,e9|e233,p99,t159,e123,s102,h,h,e191,e58,e44|e778,h,e517,e408,x,e568,s308,e387,e180,b6836;135678043278901347890257849;0;0.24691358024691357;4584,0,2352",
 "12;2;3961;4059;h,e2,e2,p5,t2,s3,e1,e1,h|e4,t8,h,kK,s13,e11,e24,hL,e6,e8|x,t93,e19K,e560L,e139,x,p151,e36,e66,s524|x,e1054,e703,s354,e609,s258,h,e289,e177,b3961;123467013568926485392045789;0;0.24691358024691357;1579,810,600",
 "13;2;5660;7294;e14,e17,e13,p3,x,e10,t29,kK,p36L|e78,e65,h,e13,e30,s59,e144,e75,h,p44|e76,e142,e18,e394,e34,e183,h,t98,h,s50|e572,e2184,p303,s1538,e188,e1611,e1650,h,e391,b5660;512784013467976134592851469;0;0.24691358024691357;0,0,0",
 "13;2;8978;9054;s3,p3,e3,e7,kK,e2L,e7,h,s4|h,p10,s5,s11,p29,h,e14,e9,e26,e2|p24,h,e47,e25,p39,e72,e105,e146,h,e41|x,e752,x,s617,e1030,p557,e1388,h,e664,b8978;123468124678923456795062489;0;0.24691358024691357;2313,2313,6026",
 "8;2;2975;3083;h,h,e2,e2L,s2,s2,e2,kK,e1|e2,x,s4,s4,h,h,e2,e8,x,e1|e89,e29,e80,x,h,e223,e20,s190,e50,s154|e345,e335,p143,e890,h,e1027,s420,e231,h,b2975;246738013679880235690135679;0;0.24691358024691357;0,0,0",
 "8;2;3016;3133;e2,x,h,e19,p7,s24L,e4,kK,e19|e5,p8,h,e12,e4L,e18,e13,t15,h,kK|s36,p53,e14,p13,e39,e152,x,h,e110,s12|x,e92,h,h,s338,e535,s246,e434,e297,b3016;461378013567912458695046789;0;0.24691358024691357;852,850,2156",
 "9;2;1236;1285;e1,e4,e3,e1,s7,s2,h,e4,h|h,t4,p8,e4,e2,e3,e4,h,e3,e3|h,e24L,kK,h,e10,s22,e21,e3,e13,e2|e793,e78,e86,e215,x,e204,h,p48,s49,b1236;361257234568921467892735489;0;0.24691358024691357;335,454,272",
 "12;2;8347;8515;h,t8,e9,e6,p3,h,e13,e9,e5|p23,s43,h,t70,e19,e11,e66,h,e56,e73|e251,s76,e44,e251,p336,e79,h,e218,s358,p55|x,e295,e492,p451,e1034,s704,e767,s610,e2333,b8347;234678204568906345794023689;0;0.24691358024691357;5162,5006,5438",
 "11;2;7289;7449;e50,p6,kK,e7,e47L,e9,x,e29,t100|e170,e66,p24,e152,t164,e46,h,e41,h,e34|x,e296,e894,s479,h,e437,e127,e315,e554,h|t2476,h,h,e1495,e703,p1261,e1022,e314,p318,b7289;235647106357902956783456789;0;0.24691358024691357;5743,0,0",
 "11;2;7705;7802;e11,p5,p11,e10,e13,e12,e29,h,t23|e98,e68,s39,e42,h,e26,e38,e19,t114,x|h,t135,e54,s71,s85,e78,e220,e69,e510,h|e2125,hL,e1878,e7012,e960,p277,p447,e849,kK,b7705;723456103567939256784025679;0;0.24691358024691357;4970,0,0"];
function baked(L,arc,seed,big){if(big){const j=L<=30?L-1:20+(L-31)%10;return!arc&&seed===L&&BAKE_BIG[j]?unbake(BAKE_BIG[j]):null}
 if(!arc)return seed===L&&BAKE_SOLO[L-1]?unbake(BAKE_SOLO[L-1]):null;
 const j=ASEED.indexOf(seed),row=BAKE_ARC[L-2];return j>=0&&row?unbake(row.split('/')[j]):null}
const CACHE={};
function gen(L,arc,seed,big){big=!!big&&!arc;const ck=L+'|'+(arc?1:0)+'|'+seed+(big?'|B':'');if(CACHE[ck])return CACHE[ck];
 {const b=baked(L,arc,seed,big);if(b)return CACHE[ck]=b}
 const D=dial(L,arc,big),N=400;let best=null;
 for(let a=0;a<260;a++){const R=rng32(seed*9973+a*131+7),lv=build(R,D,L);if(!lv)continue;
  const sol=solve(lv,init(lv));if(sol.P<2||sol.P>D.maxP)continue;
  const fin=[],rp=randomPol(R);for(let k=0;k<N;k++)fin.push(play(lv,rp));fin.sort((x,y)=>y-x);
  let B=fin[Math.min(N-1,Math.floor(D.q*N))];B=Math.max(Math.min(B,sol.P-1),Math.floor(sol.P*D.lo));if(B>=sol.P)B=sol.P-1;
  let nr=null,ns=0;if(D.near!=null){nr=near(lv);B=clamp(nr[Math.min(nr.length-1,Math.round(D.near*nr.length))],Math.floor(sol.P*.45),sol.P-1);ns=nr.filter(x=>x>B).length/nr.length}
  if(B<1)continue;
  const wr=fin.filter(x=>x>B).length/N,gb=play(lv,greedy('big')),gs=play(lv,greedy('small')),gp=play(lv,greedy('pick'));
  const pen=(nr?Math.abs(Math.log((wr+.01)/(D.q+.01)))*.5+Math.abs(ns-D.near)*5:Math.abs(Math.log((wr+.01)/(D.q+.01))))+(D.greedy&&gb>B?2:0)+(D.greedy&&gs>B?2:0)+(D.gpick&&gp>B?1:0)+(D.must&&!lv.towers[0].floors.some(f=>f.type===D.must||(D.must==='key'&&f.key))?3:0)
   +(B<lv.P0*2.5?2:0)+(L<=4&&!lv.towers[0].floors.some(f=>f.type==='enemy'&&f.n>=lv.P0)?2:0);
  if(!best||pen<best.pen){lv.towers[lv.towers.length-1].floors.forEach(f=>{if(f.type==='boss')f.n=0});best={lv,B,pen,opt:sol.P,path:sol.path,wr,gb,gs,gp,ns}}
  if(pen<.3)break}
 const lv=best.lv,tl=lv.towers[lv.towers.length-1].floors;tl[tl.length-1].n=best.B;
 Object.assign(lv,{B:best.B,opt:best.opt,path:best.path,wr:best.wr,ns:best.ns,greedy:[best.gb,best.gs,best.gp]});
 return CACHE[ck]=lv}

/* =====================================================================================
   ART
   ===================================================================================== */
const INK='#2b1d3a',GY=664,HX=50,HOME=GY-20,TX=118,TW=192,SP=226;
const PAL=[{stone:'#e3cfae',back:'#4a3966',roof:'#e2574c'},{stone:'#bccadf',back:'#2c4068',roof:'#3f8fd6'},{stone:'#cdd8a6',back:'#2f5246',roof:'#9a62dd'}];
const GCOL=['#35c98b','#35b6e8','#9f6bf0','#f0627e'];
const NCOL={plus:'#8dff96',x2:'#ffd23f',half:'#dba6ff',spikes:'#ff9fb0',thief:'#ff9fb0'};
const ntext=f=>f.type==='plus'?'+'+f.n:f.type==='x2'?'×2':f.type==='half'?'÷2':f.type==='spikes'||f.type==='thief'?'−'+f.n:f.type==='key'?'':String(f.n);
const RS={};
function roomSpr(pi,h,boss){const k=pi+'|'+h+'|'+(boss?1:0);if(RS[k])return RS[k];const pal=PAL[pi];
 return RS[k]=sprite(TW+12,h+4,6,h+2,g=>{
  const bg=g.createLinearGradient(0,-h,0,0);bg.addColorStop(0,shade(boss?'#5a2238':pal.back,-.3));bg.addColorStop(1,shade(boss?'#7a2f45':pal.back,.1));
  g.fillStyle=bg;g.fillRect(8,-h,TW-16,h-8);
  g.strokeStyle='rgba(255,255,255,.07)';g.lineWidth=1.2;g.beginPath();
  for(let y=-18,r=0;y>-h;y-=13,r++){g.moveTo(10,y);g.lineTo(TW-10,y);for(let x=(r%2?24:40);x<TW-12;x+=32){g.moveTo(x,y);g.lineTo(x,y+13)}}g.stroke();
  const gl=g.createRadialGradient(98,-12,2,98,-12,h*.95);gl.addColorStop(0,boss?'rgba(255,170,90,.4)':'rgba(255,225,170,.24)');gl.addColorStop(1,'rgba(255,220,160,0)');g.fillStyle=gl;g.fillRect(8,-h,TW-16,h-8);
  if(boss){g.fillStyle='#c22f4a';for(const x of[20,TW-36]){g.beginPath();g.moveTo(x,-h);g.lineTo(x+16,-h);g.lineTo(x+16,-h*.45);g.lineTo(x+8,-h*.56);g.lineTo(x,-h*.45);g.closePath();g.fill()}
   g.fillStyle='#ffd23f';for(const x of[28,TW-28])dot(g,x,-h*.72,3.2)}
  g.fillStyle='rgba(0,0,0,.3)';g.fillRect(8,-h,TW-16,7);g.fillStyle='rgba(0,0,0,.16)';g.fillRect(8,-h,5,h-8);g.fillRect(TW-13,-h,5,h-8);
  for(const x of[0,TW-10]){const pg=g.createLinearGradient(x,0,x+10,0);pg.addColorStop(0,shade(pal.stone,.18));pg.addColorStop(1,shade(pal.stone,-.2));g.fillStyle=pg;g.fillRect(x,-h,10,h);
   g.strokeStyle=shade(pal.stone,-.38);g.lineWidth=1;g.beginPath();for(let y=-14;y>-h;y-=14){g.moveTo(x,y);g.lineTo(x+10,y)}g.stroke()}
  g.fillStyle=shade(pal.stone,-.42);rr(g,-5,-9,TW+10,11,3.5);g.fill();
  g.fillStyle=pal.stone;rr(g,-5,-11,TW+10,9,3.5);g.fill();
  g.fillStyle='rgba(255,255,255,.45)';rr(g,-3,-10.4,TW+6,2.4,1.2);g.fill();
  g.strokeStyle=shade(pal.stone,-.3);g.lineWidth=1;g.beginPath();for(let x=18;x<TW;x+=28){g.moveTo(x,-10);g.lineTo(x,-3)}g.stroke();
 })}
function roof(g,x0,y,pi,boss,t){const pal=PAL[pi],c=boss?'#c22f4a':pal.roof,cx=x0+TW/2;
 g.fillStyle=shade(pal.stone,-.42);rr(g,x0-7,y-7,TW+14,10,3);g.fill();g.fillStyle=pal.stone;rr(g,x0-7,y-10,TW+14,9,3);g.fill();
 g.fillStyle=shade(pal.stone,-.1);for(let i=0;i<6;i++){rr(g,x0-5+i*((TW+10-22)/5),y-22,22,14,3);g.fill()}
 g.fillStyle=shade(pal.stone,.2);for(let i=0;i<6;i++){rr(g,x0-5+i*((TW+10-22)/5),y-22,22,4,2);g.fill()}
 g.beginPath();g.moveTo(x0+26,y-14);g.lineTo(cx,y-62);g.lineTo(x0+TW-26,y-14);g.closePath();g.fillStyle=c;g.fill();
 g.beginPath();g.moveTo(cx,y-62);g.lineTo(x0+TW-26,y-14);g.lineTo(cx+8,y-14);g.closePath();g.fillStyle=shade(c,-.22);g.fill();
 g.strokeStyle='rgba(255,255,255,.22)';g.lineWidth=1.5;g.beginPath();for(let k=1;k<4;k++){const yy=y-14-k*11,hw=(TW/2-26)*(1-k*11/48);g.moveTo(cx-hw,yy);g.lineTo(cx+hw,yy)}g.stroke();
 g.strokeStyle=INK;g.lineWidth=2.5;g.lineCap='round';g.beginPath();g.moveTo(cx,y-60);g.lineTo(cx,y-92);g.stroke();
 const w=Math.sin(t*5+x0)*3;g.beginPath();g.moveTo(cx,y-92);g.quadraticCurveTo(cx+13,y-96+w,cx+26,y-88-w);g.quadraticCurveTo(cx+13,y-80+w,cx,y-78);g.closePath();g.fillStyle=boss?'#ffd23f':'#fff';g.fill();g.strokeStyle=INK;g.lineWidth=1.6;g.stroke()}
/* the hero: a pint-sized demolition worker with a rubber mallet */
function hero(g,x,y,o){g.save();g.translate(x,y);if(o.rot)g.rotate(o.rot);g.scale((o.sx||1)*(o.s||1),(o.sy||1)*(o.s||1));
 g.fillStyle='rgba(20,15,40,.25)';ell(g,0,0,15,4);
 g.lineJoin='round';g.strokeStyle=INK;g.lineWidth=2.2;
 g.fillStyle='#3a2f52';rr(g,-11,-7,10,7,3);g.fill();rr(g,2,-7,11,7,3);g.fill();
 g.fillStyle='#3d5a9e';rr(g,-9,-16,7,11,2);g.fill();rr(g,2,-16,7,11,2);g.fill();
 /* mallet behind the body when resting */
 const mal=()=>{g.save();g.translate(11,-27);g.rotate(o.mal==null?-.7:o.mal);g.fillStyle='#b9793d';rr(g,-2.2,-32,4.4,34,2);g.stroke();g.fill();
  g.fillStyle='#ff4757';rr(g,-14,-45,28,17,5.5);g.stroke();g.fill();g.fillStyle='rgba(255,255,255,.75)';rr(g,-10,-43,3.5,13,1.6);g.fill();rr(g,6.5,-43,3.5,13,1.6);g.fill();g.fillStyle='rgba(0,0,0,.16)';rr(g,-14,-33,28,5,3);g.fill();g.restore()};
 if(!o.front)mal();
 const tint=o.tint||0,vest=tint>0?'#b07be8':'#ff8a2a';
 g.fillStyle=vest;rr(g,-13,-37,26,25,9);g.stroke();g.fill();
 g.fillStyle='#ffe14d';rr(g,-13,-25,26,4.5,1);g.fill();g.fillRect(-6,-36,3.6,22);g.fillRect(3,-36,3.6,22);
 g.fillStyle='#ffd2a6';g.beginPath();g.arc(0,-45,11.5,0,TAU);g.stroke();g.fill();
 g.fillStyle='rgba(255,120,120,.5)';dot(g,8,-41,2.6);
 if(o.mood==='ouch'){g.strokeStyle=INK;g.lineWidth=2;g.lineCap='round';g.beginPath();for(const ex of[1,8]){g.moveTo(ex-2,-48);g.lineTo(ex+2,-44);g.moveTo(ex+2,-48);g.lineTo(ex-2,-44)}g.stroke();g.fillStyle=INK;ell(g,4.5,-38.5,3,2.4)}
 else{g.fillStyle='#fff';dot(g,1.5,-46,3.4);dot(g,8.5,-46,3.4);g.fillStyle=INK;dot(g,2.6,-46,1.7);dot(g,9.4,-46,1.7);
  g.strokeStyle=INK;g.lineWidth=1.8;g.lineCap='round';g.beginPath();if(o.mood==='cheer'){g.arc(5,-41,4,.1,Math.PI-.1);g.closePath();g.fillStyle='#8a2c3a';g.fill()}else g.arc(5,-42,3.6,.25,Math.PI-.5);g.stroke()}
 g.strokeStyle=INK;g.lineWidth=2.2;g.fillStyle='#ffd23f';g.beginPath();g.arc(-.5,-50,12.5,Math.PI,0);g.closePath();g.stroke();g.fill();
 rr(g,-14,-52.5,31,5,2.5);g.stroke();g.fill();g.fillStyle='#fff3a8';rr(g,-3,-62,5,10,2);g.fill();
 if(o.front)mal();
 g.fillStyle='#ffd2a6';g.strokeStyle=INK;g.lineWidth=2;g.beginPath();g.arc(11,-27,4.2,0,TAU);g.stroke();g.fill();
 g.restore()}
/* goons: horned, grumpy and round. o:{t,sx,sy,boss,sleep,thief,rot,alpha} */
function goon(g,x,y,h,col,o={}){const w=h*.92,t=o.t||0,bob=o.sleep?Math.sin(t*1.6)*h*.02:Math.sin(t*3.2+x)*h*.025;
 g.save();g.translate(x,y);if(o.alpha!=null)g.globalAlpha=o.alpha;if(o.rot){g.translate(0,-h*.45);g.rotate(o.rot);g.translate(0,h*.45)}g.scale(o.sx||1,o.sy||1);
 g.fillStyle='rgba(15,10,30,.3)';ell(g,0,0,w*.46,h*.07);
 g.lineJoin='round';g.strokeStyle=INK;g.lineWidth=2.2;
 if(o.boss){g.fillStyle='#b3243f';g.beginPath();g.moveTo(-w*.42,-h*.6);g.quadraticCurveTo(-w*.78,-h*.2,-w*.62,0);g.lineTo(w*.62,0);g.quadraticCurveTo(w*.78,-h*.2,w*.42,-h*.6);g.closePath();g.stroke();g.fill()}
 if(o.thief){g.fillStyle='#c9a46a';g.beginPath();g.ellipse(w*.42,-h*.36,w*.3,h*.3,0,0,TAU);g.stroke();g.fill();g.fillStyle='#8a6a3a';rr(g,w*.32,-h*.7,w*.2,h*.1,2);g.fill()}
 g.fillStyle=shade(col,-.45);ell(g,-w*.2,-h*.03,w*.16,h*.06);ell(g,w*.2,-h*.03,w*.16,h*.06);
 g.fillStyle='#f6ead0';for(const sg of[-1,1]){g.beginPath();g.moveTo(sg*w*.18,-h*.8+bob);g.quadraticCurveTo(sg*w*.5,-h*.86+bob,sg*w*.46,-h*1.04+bob);g.quadraticCurveTo(sg*w*.26,-h*.98+bob,sg*w*.36,-h*.7+bob);g.closePath();g.stroke();g.fill()}
 const bg=g.createRadialGradient(-w*.15,-h*.66+bob,h*.05,0,-h*.45+bob,h*.6);bg.addColorStop(0,shade(col,.3));bg.addColorStop(.6,col);bg.addColorStop(1,shade(col,-.3));
 g.fillStyle=bg;g.beginPath();g.ellipse(0,-h*.45+bob,w*.47,h*.45,0,0,TAU);g.stroke();g.fill();
 g.fillStyle='rgba(255,255,255,.22)';g.beginPath();g.ellipse(0,-h*.27+bob,w*.27,h*.2,0,0,TAU);g.fill();
 g.fillStyle=shade(col,-.12);g.beginPath();g.arc(-w*.47,-h*.36+bob,h*.1,0,TAU);g.stroke();g.fill();g.beginPath();g.arc(w*.47,-h*.36+bob,h*.1,0,TAU);g.stroke();g.fill();
 const ey=-h*.58+bob,er=h*.095;
 if(o.sleep||o.ko){g.lineWidth=2;g.lineCap='round';g.beginPath();for(const ex of[-w*.2,w*.1]){if(o.ko){g.moveTo(ex-er,ey-er);g.lineTo(ex+er,ey+er);g.moveTo(ex+er,ey-er);g.lineTo(ex-er,ey+er)}else{g.moveTo(ex-er,ey);g.quadraticCurveTo(ex,ey+er*1.2,ex+er,ey)}}g.stroke()}
 else{if(o.thief){g.fillStyle='#1f1830';rr(g,-w*.4,ey-er*1.5,w*.72,er*3,er*1.4);g.fill()}
  g.fillStyle='#fff';dot(g,-w*.2,ey,er);dot(g,w*.1,ey,er);g.fillStyle=INK;dot(g,-w*.2-er*.35,ey+er*.1,er*.5);dot(g,w*.1-er*.35,ey+er*.1,er*.5);
  g.lineWidth=2.6;g.lineCap='round';g.beginPath();g.moveTo(-w*.34,ey-er*1.9);g.lineTo(-w*.1,ey-er*1.1);g.moveTo(w*.24,ey-er*1.9);g.lineTo(0,ey-er*1.1);g.stroke()}
 g.lineWidth=2;g.beginPath();g.moveTo(-w*.26,-h*.34+bob);g.quadraticCurveTo(-w*.05,-h*.4+bob,w*.16,-h*.34+bob);g.stroke();
 g.fillStyle='#fff';for(const fx of[-w*.19,w*.06]){g.beginPath();g.moveTo(fx,-h*.36+bob);g.lineTo(fx+h*.035,-h*.45+bob);g.lineTo(fx+h*.07,-h*.36+bob);g.closePath();g.fill();g.lineWidth=1.2;g.stroke()}
 if(o.boss){const cy=-h*.9+bob;g.lineWidth=2;g.fillStyle='#ffd23f';g.beginPath();g.moveTo(-w*.2,cy);g.lineTo(-w*.24,cy-h*.2);g.lineTo(-w*.1,cy-h*.1);g.lineTo(0,cy-h*.24);g.lineTo(w*.1,cy-h*.1);g.lineTo(w*.24,cy-h*.2);g.lineTo(w*.2,cy);g.closePath();g.stroke();g.fill();g.fillStyle='#ff4757';dot(g,0,cy-h*.07,h*.035)}
 g.restore()}
function keyIcon(g,x,y,s,rot=0){g.save();g.translate(x,y);g.rotate(rot);g.scale(s,s);g.lineJoin='round';g.strokeStyle=INK;g.lineWidth=2;g.fillStyle='#ffd23f';
 g.beginPath();g.arc(-7,0,6.5,0,TAU);g.stroke();rr(g,-2,-2.2,17,4.4,1.5);g.stroke();rr(g,9,0,3.4,6.5,1);g.stroke();rr(g,4,0,3,5,1);g.stroke();
 g.beginPath();g.arc(-7,0,6.5,0,TAU);g.fill();rr(g,-2,-2.2,17,4.4,1.5);g.fill();rr(g,9,0,3.4,6.5,1);g.fill();rr(g,4,0,3,5,1);g.fill();
 g.fillStyle='#b97a12';dot(g,-7,0,2.6);g.fillStyle='rgba(255,255,255,.7)';dot(g,-9,-3,1.5);g.restore()}
function potion(g,x,y,h){g.save();g.translate(x,y);const s=h/40;g.scale(s,s);g.lineJoin='round';g.strokeStyle=INK;g.lineWidth=2.2;
 g.fillStyle='rgba(120,255,150,.25)';dot(g,0,-17,22);
 g.fillStyle='#dff6ff';g.beginPath();g.moveTo(-5,-36);g.lineTo(-5,-26);g.quadraticCurveTo(-17,-20,-15,-9);g.quadraticCurveTo(-12,0,0,0);g.quadraticCurveTo(12,0,15,-9);g.quadraticCurveTo(17,-20,5,-26);g.lineTo(5,-36);g.closePath();g.stroke();g.fill();
 g.fillStyle='#3fdc6b';g.beginPath();g.moveTo(-14.5,-14);g.quadraticCurveTo(-7,-18,0,-14);g.quadraticCurveTo(7,-10,14.5,-14);g.quadraticCurveTo(14,-1.5,0,-1.5);g.quadraticCurveTo(-14,-1.5,-14.5,-14);g.closePath();g.fill();
 g.fillStyle='#b9793d';rr(g,-6,-41,12,6,2);g.stroke();g.fill();g.fillStyle='rgba(255,255,255,.8)';rr(g,-10,-18,3,9,1.5);g.fill();dot(g,4,-8,1.8);dot(g,-2,-5,1.2);g.restore()}
function hammerUp(g,x,y,h,t){g.save();g.translate(x,y-h*.48);g.rotate(.5+Math.sin(t*2.2)*.12);const s=h/40;g.scale(s,s);g.lineJoin='round';g.strokeStyle=INK;g.lineWidth=2.2;
 g.fillStyle='rgba(255,220,90,.28)';dot(g,0,0,23);g.fillStyle='#b9793d';rr(g,-2.5,-8,5,27,2);g.stroke();g.fill();
 g.fillStyle='#ffd23f';rr(g,-15,-20,30,15,5);g.stroke();g.fill();g.fillStyle='rgba(255,255,255,.75)';rr(g,-11,-18,4,11,2);g.fill();g.restore()}
function chest(g,x,y,h,open){g.save();g.translate(x,y);const s=h/38;g.scale(s,s);g.lineJoin='round';g.strokeStyle=INK;g.lineWidth=2.2;
 g.fillStyle='rgba(255,215,90,.3)';dot(g,0,-16,26);
 g.fillStyle='#a5632b';rr(g,-20,-21,40,21,3);g.stroke();g.fill();g.fillStyle='#ffd23f';g.fillRect(-20,-21,5,21);g.fillRect(15,-21,5,21);
 if(open>0){g.fillStyle='#fff3a8';g.beginPath();g.ellipse(0,-21,16,5*open,0,0,TAU);g.fill()}
 g.save();g.translate(-20,-21);g.rotate(-open*1.15);g.fillStyle='#c27a36';g.beginPath();g.moveTo(0,0);g.lineTo(0,-8);g.quadraticCurveTo(20,-21,40,-8);g.lineTo(40,0);g.closePath();g.stroke();g.fill();
 g.fillStyle='#ffd23f';g.fillRect(0,-3.5,40,3.5);g.fillRect(16,-14,8,12);g.restore();
 if(open<.5){g.fillStyle='#ffd23f';rr(g,-4.5,-24,9,10,2.5);g.stroke();g.fill();g.fillStyle=INK;dot(g,0,-19.5,1.7)}g.restore()}
function spikes(g,x,y,w,h,up){const n=5,sw=w/n;g.lineJoin='round';g.strokeStyle=INK;g.lineWidth=2;
 for(let i=0;i<n;i++){const sx=x-w/2+i*sw,hh=h*(i%2?.82:1)*up;const sg=g.createLinearGradient(sx,0,sx+sw,0);sg.addColorStop(0,'#f4f7fb');sg.addColorStop(.55,'#b8c2d2');sg.addColorStop(1,'#77839a');
  g.fillStyle=sg;g.beginPath();g.moveTo(sx+1,y);g.lineTo(sx+sw/2,y-hh);g.lineTo(sx+sw-1,y);g.closePath();g.stroke();g.fill()}
 g.fillStyle='#5a3a48';rr(g,x-w/2-4,y-4,w+8,6,2.5);g.stroke();g.fill();g.fillStyle='#ff4757';for(let i=0;i<n;i++)dot(g,x-w/2+(i+.5)*sw,y-1.2,1.3)}
function hexOrb(g,x,y,h,t,k=1){g.save();g.translate(x,y-h*.52+Math.sin(t*2.6)*2);const r=h*.34*k;
 for(let i=0;i<7;i++){const a=i/7*TAU+t*1.3,fr=r*(1.28+.14*Math.sin(t*7+i*2));g.fillStyle=i%2?'rgba(190,110,255,.5)':'rgba(120,70,230,.5)';g.beginPath();g.moveTo(Math.cos(a-.35)*r*.8,Math.sin(a-.35)*r*.8);g.lineTo(Math.cos(a)*fr*1.15,Math.sin(a)*fr*1.15-3);g.lineTo(Math.cos(a+.35)*r*.8,Math.sin(a+.35)*r*.8);g.fill()}
 const og=g.createRadialGradient(-r*.3,-r*.35,1,0,0,r);og.addColorStop(0,'#c9a2ff');og.addColorStop(.5,'#6d3fc9');og.addColorStop(1,'#2a1458');g.fillStyle=og;g.strokeStyle=INK;g.lineWidth=2.2;g.beginPath();g.arc(0,0,r,0,TAU);g.stroke();g.fill();
 g.fillStyle='#e9ffb0';for(const sg of[-1,1]){g.beginPath();g.moveTo(sg*r*.5,-r*.25);g.lineTo(sg*r*.12,-r*.05);g.lineTo(sg*r*.46,r*.08);g.closePath();g.fill()}
 g.strokeStyle='#e9ffb0';g.lineWidth=1.8;g.lineCap='round';g.beginPath();g.moveTo(-r*.4,r*.5);g.lineTo(-r*.2,r*.36);g.lineTo(0,r*.5);g.lineTo(r*.2,r*.36);g.lineTo(r*.4,r*.5);g.stroke();g.restore()}
function bars(g,x0,y,h,open){const top=y-h,bh=(h-10)*(1-open);if(bh<3)return;g.save();g.globalAlpha=Math.min(1,(1-open)*3);
 for(let x=x0+16;x<x0+TW-10;x+=17){const bg=g.createLinearGradient(x-3,0,x+3,0);bg.addColorStop(0,'#8a93a8');bg.addColorStop(.5,'#565e73');bg.addColorStop(1,'#2e3446');g.fillStyle=bg;g.fillRect(x-2.6,top,5.2,bh)}
 g.fillStyle='#3a4156';g.fillRect(x0+10,top+bh*.28,TW-20,4.5);g.fillRect(x0+10,top+bh*.74,TW-20,4.5);
 if(open<.05){const px=x0+40,py=top+bh*.52;g.strokeStyle=INK;g.lineWidth=2.2;g.lineJoin='round';g.beginPath();g.arc(px,py-7,6.5,Math.PI,0);g.lineWidth=5.5;g.strokeStyle=INK;g.stroke();g.lineWidth=2.4;g.strokeStyle='#c9d1e0';g.stroke();
  g.strokeStyle=INK;g.lineWidth=2.2;g.fillStyle='#ffd23f';rr(g,px-10,py-7,20,16,4);g.stroke();g.fill();g.fillStyle=INK;dot(g,px,py-.5,2.4);g.fillRect(px-1.1,py,2.2,5)}
 g.restore()}
function hand(g,x,y,press){g.save();g.translate(x+3,y+4+press*3);g.rotate(-.4);g.translate(0,17);g.scale(1.15-press*.1,1.15-press*.1);
 g.lineJoin='round';g.beginPath();g.moveTo(-3.6,0);g.lineTo(-3.6,-15);g.quadraticCurveTo(0,-19.5,3.6,-15);g.lineTo(3.6,-4);g.quadraticCurveTo(13.5,-5,13.5,3);g.lineTo(12.5,12);g.quadraticCurveTo(10,19.5,2,19.5);g.lineTo(-3,19.5);g.quadraticCurveTo(-10,17,-11.5,8);g.quadraticCurveTo(-12.5,1.5,-7,3.5);g.lineTo(-3.6,6.5);g.closePath();
 g.strokeStyle=INK;g.lineWidth=3.2;g.stroke();g.fillStyle='#fff';g.fill();g.restore()}
function badge(g,txt,x,y,px,fill){g.font=`800 ${px}px "Baloo 2",system-ui,sans-serif`;const w=Math.max(px*1.25,g.measureText(txt).width+px*.7),h=px*1.12;
 g.fillStyle='rgba(20,15,40,.3)';rr(g,x-w/2,y-h/2+3,w,h,h/2);g.fill();g.fillStyle=fill;g.strokeStyle=INK;g.lineWidth=3;rr(g,x-w/2,y-h/2,w,h,h/2);g.stroke();g.fill();
 g.fillStyle='rgba(255,255,255,.25)';rr(g,x-w/2+4,y-h/2+3,w-8,h*.3,h*.15);g.fill();label(g,txt,x,y+px*.06,px,'#fff',INK,px>20?4:3);return w}
function sky(g,W,H,gy,off,flood,t){const sg=g.createLinearGradient(0,0,0,gy);sg.addColorStop(0,'#9fd8ff');sg.addColorStop(.7,'#d9f1ff');sg.addColorStop(1,'#fff3d9');g.fillStyle=sg;g.fillRect(-20,-20,W+40,gy+20);
 g.fillStyle='rgba(255,246,200,.9)';dot(g,W*.8,gy*.2,W*.085);g.fillStyle='rgba(255,246,200,.35)';dot(g,W*.8,gy*.2,W*.13);
 g.fillStyle='rgba(255,255,255,.85)';for(let i=0;i<4;i++){const cx=((i*137+t*(5+i)-off*30)%(W+140)+W+140)%(W+140)-70,cy=gy*(.14+.11*((i*7)%4)),s=W*(.035+.012*(i%3));dot(g,cx,cy,s);dot(g,cx+s*1.1,cy+s*.2,s*.8);dot(g,cx-s*1.1,cy+s*.25,s*.7);rr(g,cx-s*1.8,cy+s*.1,s*3.6,s*.9,s*.45);g.fill()}
 for(let L=0;L<2;L++){g.fillStyle=L?'#9fd39a':'#bfe3c8';g.beginPath();g.moveTo(-20,gy);for(let x=-20;x<=W+20;x+=10){const xx=x+off*(L?70:35);g.lineTo(x,gy-(L?gy*.07:gy*.13)-Math.sin(xx*.012+L*2)*gy*(L?.035:.05)-Math.sin(xx*.031+L)*gy*.015)}g.lineTo(W+20,gy);g.fill()}
 if(flood){g.fillStyle='#3a6ea8';g.fillRect(-20,gy-2,W+40,H-gy+22)}
 else{g.fillStyle='#7a5a3c';g.fillRect(-20,gy,W+40,H-gy+20);g.fillStyle='#6a4c31';for(let i=0;i<14;i++){const x=((i*83-off*226)%(W+60)+W+60)%(W+60)-30;rr(g,x,gy+26+(i*37)%(H-gy-34),14+(i*5)%10,6,3);g.fill()}
  g.fillStyle='#5cc46a';g.fillRect(-20,gy-3,W+40,17);g.fillStyle='#7fdc86';g.fillRect(-20,gy-3,W+40,5);g.fillStyle='#48a857';for(let x=-10;x<W+20;x+=16){const xx=x-((off*226)%16);g.beginPath();g.moveTo(xx,gy+14);g.lineTo(xx+8,gy+21);g.lineTo(xx+16,gy+14);g.fill()}}}
function water(g,W,H,gy,t){const y0=gy+2;g.beginPath();g.moveTo(-20,H+20);g.lineTo(-20,y0);for(let x=-20;x<=W+20;x+=8)g.lineTo(x,y0+Math.sin(x*.05+t*2.4)*2.6+Math.sin(x*.021-t*1.3)*2);g.lineTo(W+20,H+20);g.closePath();
 const wg=g.createLinearGradient(0,y0,0,H);wg.addColorStop(0,'rgba(70,170,240,.86)');wg.addColorStop(1,'rgba(30,80,170,.96)');g.fillStyle=wg;g.fill();
 g.strokeStyle='rgba(255,255,255,.75)';g.lineWidth=2.5;g.beginPath();for(let x=-20;x<=W+20;x+=8){const y=y0+Math.sin(x*.05+t*2.4)*2.6+Math.sin(x*.021-t*1.3)*2;x===-20?g.moveTo(x,y):g.lineTo(x,y)}g.stroke();
 g.strokeStyle='rgba(255,255,255,.2)';g.lineWidth=2;g.lineCap='round';g.beginPath();for(let i=0;i<9;i++){const x=((i*71+t*14)%(W+40))-20,y=gy+14+(i*29)%(H-gy-20);g.moveTo(x,y);g.lineTo(x+18,y)}g.stroke()}
function hut(g,x,gy,spin,t,afloat){ /* the hero's rolling tower */
 g.lineJoin='round';g.strokeStyle=INK;g.lineWidth=2.2;
 g.fillStyle='#8a5a34';for(const px of[x-38,x+34]){rr(g,px,gy-128,5,110,2);g.stroke();g.fill()}
 g.fillStyle='rgba(60,40,80,.18)';g.fillRect(x-33,gy-122,67,102);
 g.fillStyle='#b9793d';rr(g,x-46,gy-21,92,9,3);g.stroke();g.fill();g.fillStyle='rgba(255,255,255,.3)';rr(g,x-44,gy-20,88,2.4,1.2);g.fill();
 if(afloat){for(const bx of[x-44,x+4]){g.fillStyle='#c9773a';rr(g,bx,gy-17,40,20,8);g.stroke();g.fill();g.fillStyle='#5a6274';g.fillRect(bx+8,gy-16,4,18);g.fillRect(bx+28,gy-16,4,18);g.fillStyle='rgba(255,255,255,.35)';rr(g,bx+4,gy-15,32,3,1.5);g.fill()}}
 else for(const wx of[x-28,x+28]){g.fillStyle='#4a3a2c';g.beginPath();g.arc(wx,gy-9,9.5,0,TAU);g.stroke();g.fill();g.fillStyle='#d7a565';dot(g,wx,gy-9,6);g.strokeStyle='#4a3a2c';g.lineWidth=1.8;g.beginPath();for(let k=0;k<3;k++){const a=spin+k*Math.PI/3;g.moveTo(wx-Math.cos(a)*6,gy-9-Math.sin(a)*6);g.lineTo(wx+Math.cos(a)*6,gy-9+Math.sin(a)*6)}g.stroke();g.strokeStyle=INK;g.lineWidth=2.2}
 g.beginPath();g.moveTo(x-46,gy-128);g.lineTo(x,gy-150);g.lineTo(x+46,gy-128);g.closePath();g.fillStyle='#ff8a2a';g.stroke();g.fill();
 g.fillStyle='#fff';for(let k=0;k<4;k++){const a=x-46+k*23+11.5;g.beginPath();g.moveTo(a-5.5,gy-128);g.lineTo(x+(a-5.5-x)*.05,gy-149);g.lineTo(x+(a+5.5-x)*.05,gy-149);g.lineTo(a+5.5,gy-128);g.closePath();if(k%2===0)g.fill()}
 g.fillStyle='#ff8a2a';for(let k=0;k<4;k++){g.beginPath();g.arc(x-34.5+k*23,gy-128,11.5,0,Math.PI);g.closePath();g.stroke();g.fillStyle=k%2?'#ff8a2a':'#fff';g.fill()}
 g.strokeStyle=INK;g.lineWidth=2.2;g.beginPath();g.moveTo(x,gy-150);g.lineTo(x,gy-170);g.stroke();const w=Math.sin(t*5)*2.5;g.beginPath();g.moveTo(x,gy-170);g.quadraticCurveTo(x+9,gy-173+w,x+18,gy-166-w);g.quadraticCurveTo(x+9,gy-161+w,x,gy-159);g.closePath();g.fillStyle='#2e86ff';g.fill();g.lineWidth=1.6;g.stroke()}

/* =====================================================================================
   GAME
   ===================================================================================== */
const WORDS=['BONK!','POW!','WHAM!','BOP!','THWACK!'];
const TIPS={1:['Tap a floor to send your hero in.','Only fight numbers smaller than yours!'],2:['Clear every floor.','The boss only comes out last.'],3:['Potions and hammers add','straight to your number.'],4:['The ×2 chest doubles you.','When you open it matters.'],5:['The ÷2 curse halves you, and it','has to be cleared too. Pick your moment.'],6:['Two towers now. What you finish','the first with, you bring to the second.'],7:['Spikes cost a fixed amount.','Before or after a ×2?'],9:['A barred floor needs the key','from another floor.'],10:['The thief steals a fixed amount.','Don\'t meet him when you\'re nearly broke.'],12:['Rising flood: every 3 moves the','lowest floor is washed away.'],14:['Three towers. Squeeze the most','out of each one.'],17:['The flood is faster now:','a floor every 2 moves.']};
const TIPS_BIG={9:['Three towers now, and a barred floor','needs the key from another floor.'],14:['Four towers. Squeeze the most','out of each one.']};
const Tower={
 logic:{gen,baked,solve,step,legal,init,play,greedy,dial,outcome,copy,exits,near},
 bestLine(){const b=store.get('towerStars',0);return b?b+' stars':''},
 begin(arc){this.arc=arc||null;this.big=!arc&&!!(AP.big&&AP.big());this.lk=this.big&&AP.lvKey?AP.lvKey('tower'):'towerLevel';this.level=arc?clamp(arc.level+1,2,14):store.get(this.lk,1);this.seed=arc?ASEED[rnd(0,ASEED.length-1)]:this.level;this.setup()},
 setup(){
  const L=this.level,lv=this.lv=gen(L,!!this.arc,this.seed,this.big);
  this.s=init(lv);this.t=0;this.ev=[];this.fx=new FX();this.fxS=new FX();
  this.P=lv.P0;this.dP=lv.P0;this.pop=0;this.tint=0;this.ouch=0;this.cheer=0;this.keysV=0;
  this.vt=0;this.cam=0;this.camFrom=0;this.camTo=0;this.camT=1;this.spin=0;
  this.mv=null;this.pending=null;this.busy=0;this.over=false;this.dead=false;this.winT=0;this.slow=0;this.shake=0;this.intro=1.5;
  this.idle=0;this.hint=null;this.drag=null;this.moves=0;this.tickT=0;
  this.h={x:HX,y:HOME};
  this.tw=lv.towers.map((tw,k)=>{const n=tw.floors.length,fh=Math.round(clamp(470/n,this.big?44:58,84)),es=tw.floors.filter(f=>f.type==='enemy').map(f=>f.n).sort((a,b)=>a-b);
   const vf=tw.floors.map((f,i)=>({f,i,y:GY-i*fh,vy:0,alive:true,sink:false,gone:false,hitT:-1,atk:-1,unl:-1,shk:0,ph:i*1.7+k,
    tier:f.type==='enemy'?(es.length>1?es.indexOf(f.n)/(es.length-1):.5):1}));
   return{vf,fh,pi:k%3,roofY:GY-n*fh,roofVy:0,ruin:0,last:k===lv.towers.length-1}});
  this.tip=this.arc?null:(this.big&&TIPS_BIG[L])||TIPS[L]||null;
  hud('Floor It','','');this.refreshHud();
 },
 refreshHud(){const lv=this.lv,n=lv.towers.length;setSub(`Level ${this.level}`+(n>1?` · Tower ${Math.min(this.s.t,n-1)+1} of ${n}`:''));
  this.cntV=this.s.cnt;const tf=lv.towers[this.s.t];this.wet=!!lv.flood&&!!tf&&tf.floors.some((f,i)=>this.s.alive[i]&&f.type!=='boss');setPill('Boss '+lv.B)},
 at(d,fn){this.ev.push({t:this.t+d,fn})},
 tx(k){return TX+(k-this.cam)*SP},
 ready(){return!this.over&&!this.mv&&this.camT>=1&&this.t>=this.busy},
 floorAt(p){const tw=this.tw[this.vt],x0=this.tx(this.vt);if(p.x<x0-6||p.x>x0+TW+6)return null;return tw.vf.find(v=>v.alive&&p.y<=v.y&&p.y>v.y-tw.fh)||null},
 down(p){if(this.over)return;this.idle=0;this.hint=null;
  if(this.ready()&&Math.abs(p.x-HX)<36&&p.y>HOME-74&&p.y<HOME+16){this.drag={x:p.x,y:p.y+22,moved:false};sfx.tap();return}
  const vf=this.floorAt(p);if(!vf)return;
  if(this.ready())this.go(vf);else if(this.camT>=1)this.pending=vf},
 move(p){if(this.drag){this.drag.x=p.x;this.drag.y=p.y+22;this.drag.moved=true}},
 up(){const d=this.drag;if(!d)return;this.drag=null;const vf=this.floorAt({x:d.x,y:d.y-24});if(vf&&this.ready())this.go(vf,[d.x,d.y]);else{this.h.x=HX;this.h.y=HOME}},
 go(vf,from){const lv=this.lv,s=this.s,f=vf.f;if(!vf.alive||!s.alive[vf.i])return;
  if(!legal(lv,s).includes(vf.i)){vf.shk=1;sfx.nope();toast(f.type==='boss'?'Clear the other floors first':'Barred! Find the key first');return}
  const pre=s.P,r=step(lv,s,vf.i),boss=f.type==='boss';
  const T1=.25,T2=T1+(boss?.62:.4),T3=T2+.25;
  this.mv={vf,f,t0:this.t,from:from||[HX,HOME],r:r.r,np:r.r==='dead'?pre:s.P,pre,hit:false,left:false,flooded:r.flooded,T1,T2,T3,rp:null};
  if(r.r==='dead'||r.r==='win')this.over=true;
  if(f.lock)vf.unl=this.t;this.moves++;this.pending=null;sfx.whoosh()},
 hit(m){const f=m.f,vf=m.vf,tw=this.tw[this.vt],x0=this.tx(this.vt),ox=x0+98,oy=vf.y-10-(tw.fh-22)*.45,hx=x0+38,hy=vf.y-10,fx=this.fx;
  if(m.r==='dead'){this.dead=true;vf.atk=this.t;this.shake=.5;sfx.lose();sfx.honk();
   fx.text(hx+26,hy-84,f.type==='spikes'?'OUCH!':f.type==='thief'?'ROBBED!':'SPLAT!','#ff5a6e',32,1.3);fx.burst(hx,hy-8,['#fff','#ffd23f','#ff8a2a'],16,170);fx.ring(hx,hy-4,18,'#fff',.4);
   this.at(1.25,()=>this.lose(f,m.pre));return}
  vf.hitT=this.t;this.P=m.np;this.pop=1;const d=m.np-m.pre;let gt=(d>=0?'+':'−')+Math.abs(d),gc=d>=0?'#8dff96':'#ff7f96';
  if(f.type==='enemy'){sfx.park();sfx.pop(6);fx.burst(ox,oy,[GCOL[Math.round(vf.tier*3)],'#fff','#ffd23f'],16,200);fx.ring(ox,oy,16,'#fff');fx.text(ox+6,oy-28,WORDS[rnd(0,WORDS.length-1)],'#fff',24,.7);this.shake=.16}
  else if(f.type==='boss'){this.slow=.55;this.shake=.7;sfx.park();sfx.size();for(let k=0;k<3;k++)fx.burst(ox+rand(-20,20),oy+rand(-14,14),COL,18,260);fx.ring(ox,oy,22,'#fff');fx.ring(ox,oy,36,'#ffd23f');fx.text(ox+14,oy-46,'KA-BONK!','#ffd23f',34,1.1)}
  else if(f.type==='plus'){sfx.gulp(4);fx.burst(hx,hy-30,['#8dff96','#fff','#3fdc6b'],12,130);fx.ring(hx,hy-26,14,'#8dff96')}
  else if(f.type==='x2'){sfx.size();fx.burst(ox,oy,['#ffd23f','#fff3a8','#ffb400'],26,230);fx.ring(ox,oy,18,'#ffd23f');gt='×2';gc='#ffd23f';this.cheer=.5}
  else if(f.type==='half'){sfx.nope();sfx.lose();this.tint=1;this.shake=.2;fx.puff(hx,hy-26,'rgba(170,100,255,.8)',12,60,7);fx.ring(ox,oy,20,'#b07be8');gt='÷2';gc='#dba6ff'}
  else if(f.type==='spikes'){sfx.honk();this.ouch=.6;this.shake=.25;fx.text(hx+8,hy-74,'OUCH!','#ff7f96',22,.7);fx.burst(hx,hy-6,['#fff','#ff7f96'],10,140)}
  else if(f.type==='thief'){sfx.whoosh();sfx.nope();this.ouch=.5;fx.text(ox,oy-34,'YOINK!','#fff',22,.7);fx.puff(ox,oy,'rgba(255,255,255,.8)',8,50,6)}
  else if(f.type==='key'){sfx.go();fx.ring(ox,oy,14,'#ffd23f');gt='';}
  if(f.key&&f.type!=='key'){sfx.go();fx.text(ox,oy-52,'Key!','#ffd23f',20,.8)}
  if(gt)fx.text(hx+4,hy-96,gt,gc,d===0?22:26,.9)},
 rubble(vf,tw,big){const x0=this.tx(this.vt),pal=PAL[tw.pi],cs=[pal.stone,shade(pal.stone,-.25),shade(pal.back,.2)];
  for(let k=0;k<(big?6:4);k++)this.fx.burst(x0+18+rand(0,TW-36),vf.y-rand(8,tw.fh-8),cs,big?9:6,big?190:130);
  this.fx.puff(x0+TW/2,vf.y-tw.fh/2,'rgba(240,232,220,.85)',big?16:9,80,9);sfx.vroom();sfx.pop(0)},
 leave(m){const tw=this.tw[this.vt],vf=m.vf;m.rp=[this.tx(this.vt)+38,vf.y-10];vf.alive=false;this.rubble(vf,tw,m.f.type==='boss');this.keysV=this.s.t===this.vt?this.s.keys:0;
  if(m.flooded>=0)this.at(.16,()=>{const w=tw.vf[m.flooded];w.alive=false;w.sink=true;sfx.gulp(0);sfx.whoosh();const x0=this.tx(this.vt);
   for(let k=0;k<5;k++)this.fx.puff(x0+rand(10,TW-10),GY-6,'rgba(210,240,255,.9)',3,70,6);this.fx.text(x0+TW/2,GY-w.i*0-tw.fh*.6,'Washed away!','#bfe6ff',20,1)});
  this.refreshHud()},
 done(m){
  if(m.r==='win'){this.cheer=3;sfx.win();this.fxS.confetti();this.winT=.001;this.at(1.9,()=>this.win());return}
  if(m.r==='next'){this.busy=this.t+1.45;this.cheer=.8;this.at(.5,()=>{this.camFrom=this.cam;this.camTo=this.vt+1;this.camT=0;this.vt++;this.keysV=0;sfx.whoosh();this.refreshHud()});return}
  if(!legal(this.lv,this.s).length){this.over=true;this.at(.5,()=>this.lose(null,this.s.P))}},
 lose(f,P){this.over=true;if(this.arc){AP.arcade.end(false);return}
  const title=!f?'Locked out':f.type==='spikes'?'Ouch!':f.type==='thief'?'Robbed blind':'Flattened!';
  const text=!f?'A barred floor is left and the key is gone.':f.type==='spikes'?`Those spikes cost ${f.n} and you only had ${P}.`:f.type==='thief'?`The thief wanted ${f.n} and you only had ${P}.`:f.type==='boss'?`The boss had ${f.n}. You turned up with ${P}${f.n===P?', and a tie is not enough':''}. The best order brings ${this.lv.opt}.`:f.n===P?`${f.n} against ${P} is a tie, and ties lose. Only pick fights with smaller numbers.`:`${f.n} beats ${P}. Only pick fights with smaller numbers.`;
  modal({title,text,btns:[{t:'Try again',p:1,f:()=>this.setup()},{t:'Menu',f:()=>location.hash=''}]})},
 win(){const lv=this.lv,pre=this.s.P-lv.B,r=lv.opt-1>lv.B?(pre-lv.B-1)/(lv.opt-lv.B-1):1,st=pre>=lv.opt?3:r>=.5?2:1;
  if(this.arc){AP.arcade.end(true,clamp(70+this.level*6+st*10,60,200));return}
  store.set('towerStars',store.get('towerStars',0)+st);this.level++;this.seed=this.level;store.set(this.lk,this.level);
  modal({title:'Floored!',stars:st,text:`You hit the boss (${lv.B}) with ${pre}.`+(st===3?' That was the best possible order.':` The best order brings ${lv.opt}.`),btns:[{t:'Next level',p:1,f:()=>this.setup()},{t:'Menu',f:()=>location.hash=''}]})},
 update(dt){
  if(this.slow>0){this.slow-=dt;dt*=.35}
  this.t+=dt;this.idle+=dt;
  if(this.ev.length){const due=this.ev.filter(e=>e.t<=this.t);if(due.length){this.ev=this.ev.filter(e=>e.t>this.t);due.forEach(e=>e.fn())}}
  if(this.camT<1){this.camT=Math.min(1,this.camT+dt/.85);const c=lerp(this.camFrom,this.camTo,smooth(this.camT));this.spin+=(c-this.cam)*SP/9.5;this.cam=c}
  for(const k of['pop','tint','ouch','cheer','shake','intro'])if(this[k]>0)this[k]=Math.max(0,this[k]-dt*(k==='pop'?3.2:k==='tint'?1.1:1));
  /* floors fall, sink and land */
  for(let k=0;k<this.tw.length;k++){const tw=this.tw[k],x0=this.tx(k);let base=GY;
   const fall=(o,ky,kv,onLand)=>{if(o[ky]<base){o[kv]+=2300*dt;o[ky]+=o[kv]*dt;if(o[ky]>=base){o[ky]=base;if(o[kv]>240)onLand(o[kv]);o[kv]=0}}else{o[ky]=base;o[kv]=0}};
   for(const v of tw.vf){if(v.shk>0)v.shk=Math.max(0,v.shk-dt*3);
    if(v.sink){v.y+=105*dt;if(v.y>GY+tw.fh+14){v.sink=false;v.gone=true}else base=v.y-tw.fh;continue}
    if(!v.alive)continue;
    fall(v,'y','vy',()=>{this.fx.puff(x0+12,v.y-4,'rgba(240,232,220,.8)',3,40,5);this.fx.puff(x0+TW-12,v.y-4,'rgba(240,232,220,.8)',3,40,5);this.shake=Math.max(this.shake,.1);sfx.tap()});
    base=v.y-tw.fh}
   const had=tw.roofY<base;fall(tw,'roofY','roofVy',()=>{if(base>=GY-1&&!tw.ruin){tw.ruin=.001;this.shake=.35;sfx.park();this.fx.puff(x0+TW/2,GY-10,'rgba(240,232,220,.9)',18,110,10);this.fx.burst(x0+TW/2,GY-20,[PAL[tw.pi].stone,PAL[tw.pi].roof,'#fff'],22,220)}});
   if(!had&&base>=GY-1&&!tw.ruin&&!tw.vf.some(v=>v.alive||v.sink))tw.ruin=.001;
   if(tw.ruin)tw.ruin+=dt}
  /* hero */
  const m=this.mv,h=this.h;
  if(m){const tm=this.t-m.t0,rx=this.tx(this.vt)+38,ry=m.vf.y-10;
   const arc=(a,b,u)=>{const e=smooth(u);h.x=lerp(a[0],b[0],e);h.y=lerp(a[1],b[1],e)-Math.sin(u*Math.PI)*(46+Math.abs(a[1]-b[1])*.12)};
   if(tm<m.T1)arc(m.from,[rx,ry],tm/m.T1);
   else if(tm<m.T2||m.r==='dead'){h.x=rx;h.y=ry;if(!m.hit&&(tm-m.T1)/(m.T2-m.T1)>=.42){m.hit=true;this.hit(m)}}
   else if(tm<m.T3){if(!m.hit){m.hit=true;this.hit(m)}if(!m.left){m.left=true;this.leave(m)}arc(m.rp,[HX,HOME],(tm-m.T2)/(m.T3-m.T2))}
   else{if(!m.left){m.left=true;this.leave(m)}this.mv=null;h.x=HX;h.y=HOME;this.done(m)}}
  else if(this.drag){h.x+=(this.drag.x-h.x)*Math.min(1,dt*30);h.y+=(this.drag.y-h.y)*Math.min(1,dt*30)}
  else{h.x=HX;h.y=HOME}
  /* number count-up */
  if(this.dP!==this.P){const d=this.P-this.dP,stp=Math.sign(d)*Math.max(Math.abs(d)*dt*7,dt*14);this.dP=Math.abs(stp)>=Math.abs(d)?this.P:this.dP+stp;this.tickT-=dt;if(this.tickT<=0){this.tickT=.05;sfx.tick()}}
  if(this.winT>0)this.winT+=dt;
  this.fx.update(dt);this.fxS.update(dt);
  if(this.pending&&this.ready()){const v=this.pending;this.pending=null;this.go(v)}
  /* a pointing hand on the first levels */
  if(!this.arc&&this.level<=3&&this.ready()&&!this.drag&&!this.hint&&this.idle>(this.level===1?1.4:7)){const sol=solve(this.lv,this.s);this.hint=sol.path?this.tw[this.vt].vf[sol.path[0]]:null;if(!this.hint)this.idle=-99}
 },
 drawOcc(g,v,tw,x0,t){const f=v.f,fh=tw.fh,ox=x0+98,oy=v.y-10,av=fh-20,out=v.hitT>=0?this.t-v.hitT:-1,atk=v.atk>=0?this.t-v.atk:-1;
  if(f.type==='enemy'||f.type==='boss'||f.type==='thief'){const boss=f.type==='boss',th=f.type==='thief',hh=boss?av*1.02:th?av*.78:av*(.6+.36*v.tier),col=boss?'#e0523f':th?'#8f97ab':GCOL[Math.round(v.tier*3)];
   const o={t:t+v.ph,boss,thief:th};let x=ox,y=oy;
   if(out>=0){if(boss){x+=out*330;y-=out*560-out*out*900;o.rot=out*13;o.ko=true}else if(th){x+=out*out*900+out*120;y-=Math.abs(Math.sin(out*18))*8}else{o.sy=Math.max(.1,1-out*9);o.sx=1+Math.min(.7,out*6);o.ko=true;o.alpha=clamp(1.6-out*4,0,1)}}
   else if(atk>=0){const u=Math.min(1,atk*5),k=Math.sin(u*Math.PI);x-=k*20+(u>=1?4:0);y-=k*10;o.sx=o.sy=1+k*.2}
   else if(boss&&!this.bossAwake(tw)){o.sleep=true}
   else if(boss){o.sx=1+Math.sin(t*6)*.02;o.sy=1-Math.sin(t*6)*.02}
   if(x<LW+60)goon(g,x,y,hh,col,o);
   if(o.sleep){for(let k=0;k<3;k++){const u=((t*.5+k/3)%1);g.globalAlpha=1-u;label(g,'z',ox+hh*.42+u*16,oy-hh*.8-u*26,10+u*8,'#fff',INK,3)}g.globalAlpha=1}
   if(f.key&&out<0)keyIcon(g,ox-hh*.5-8,oy-hh*.42+Math.sin(t*3+v.ph)*2,.8,-.5)}
  else if(f.type==='plus'){if(out<0){const y=oy-3+Math.sin(t*2.6+v.ph)*2;(v.i%2?hammerUp:potion)(g,ox,y,Math.min(av*.9,44),t)}}
  else if(f.type==='x2'){const op=out<0?0:Math.min(1,out*7);chest(g,ox,oy+(out<0?0:-Math.sin(Math.min(1,out*5)*Math.PI)*6),Math.min(av*.85,42),op)}
  else if(f.type==='spikes'){spikes(g,ox,oy,74,Math.min(av*.6,26),out<0?.85+.15*Math.sin(t*3+v.ph):1.15)}
  else if(f.type==='half'){if(out<.3)hexOrb(g,ox,oy,Math.min(av,50),t+v.ph,out<0?1:1+out*4)}
  else if(f.type==='key'){if(out<0){g.fillStyle='rgba(255,220,90,.25)';dot(g,ox,oy-av*.48,18);keyIcon(g,ox,oy-av*.48+Math.sin(t*2.6+v.ph)*3,1.25,Math.sin(t*1.7)*.25-.4)}}
 },
 drawNum(g,v,tw,x0,t){const f=v.f,fh=tw.fh;
  if(v.hitT<0&&f.type!=='key'){const txt=ntext(f),beat=f.n<Math.round(this.dP),np=tw===this.tw[this.vt]&&f.type!=='boss'&&!this.dead?outcome(f,this.P):-1,pv=np>=0&&np!==this.P;
   let px=Math.min(30,fh*.42);if(f.type==='boss')px*=1.12;if(txt.length>3)px*=.74;else if(txt.length===3)px*=.84;
   const nx=x0+158-(txt.length>=3?5:0),ny=v.y-10-(fh-10)*.5-(pv?7:0);
   if(pv&&v.atk<0)label(g,'='+np,x0+158-(np>999?6:0),ny+px*.5+9,np>999?12:13.5,'#cfe9ff',INK,3.5);
   const col=(f.type==='enemy'||f.type==='boss')?(beat?'#fff':'#ff6b7d'):NCOL[f.type];
   g.save();g.translate(nx,ny);const s=1+(f.type==='boss'?.05*Math.sin(t*4):0)+(v.atk>=0?.3+.12*Math.sin((t-v.atk)*11):0);g.scale(s,s);label(g,txt,0,0,px,col,INK,5.5);g.restore()}},
 bossAwake(tw){return!tw.vf.some(v=>v.f.type!=='boss'&&(v.alive))},
 draw(g){
  const t=this.t,lv=this.lv,h=this.h;
  g.save();if(this.shake>0)g.translate(Math.sin(t*71)*this.shake*9,Math.cos(t*53)*this.shake*5);
  sky(g,LW,LH,GY,this.cam,!!lv.flood,t);
  /* towers */
  for(let k=0;k<this.tw.length;k++){const tw=this.tw[k],x0=this.tx(k);if(x0>LW+12||x0+TW<-12)continue;
   if(tw.ruin){const a=clamp(1.4-tw.ruin*.6,0,1);if(a>0){g.globalAlpha=a;const pal=PAL[tw.pi];g.fillStyle=shade(pal.stone,-.25);for(let i=0;i<9;i++){rr(g,x0+8+i*20,GY-10-(i*7)%13,24,14+(i*5)%8,4);g.fill()}g.fillStyle=pal.stone;for(let i=0;i<7;i++){rr(g,x0+20+i*23,GY-18-(i*11)%12,20,12,4);g.fill()}g.globalAlpha=1}continue}
   for(const v of tw.vf){if(v.gone||(!v.alive&&!v.sink))continue;const sx=v.shk>0?Math.sin(v.shk*30)*v.shk*5:0;
    blit(g,roomSpr(tw.pi,tw.fh,v.f.type==='boss'),x0+sx,v.y);
    this.drawOcc(g,v,tw,x0+sx,t);
    if(v.f.lock){const u=v.unl<0?0:clamp((t-v.unl)/.22,0,1);bars(g,x0+sx,v.y-9,tw.fh-9,u)}
    this.drawNum(g,v,tw,x0+sx,t);
    if(v.f.type==='boss'&&!this.bossAwake(tw)){g.fillStyle='rgba(20,12,40,.32)';g.fillRect(x0+8,v.y-tw.fh,TW-16,tw.fh-10)}}
   roof(g,x0,tw.roofY,tw.pi,tw.last,t)}
  hut(g,HX,GY,this.spin,t,!!lv.flood);
  /* hero */
  const m=this.mv;let o={mal:-.7,mood:this.cheer>0?'cheer':'ok',tint:this.tint};
  if(m){const tm=t-m.t0;
   if(tm<m.T1){o.rot=Math.sin(tm/m.T1*Math.PI)*.25;o.mal=-1.3;o.sy=1.06}
   else if(tm<m.T2||m.r==='dead'){const a=(tm-m.T1)/(m.T2-m.T1),en=m.f.type==='enemy'||m.f.type==='boss';
    if(this.dead){const k=Math.min(1,(t-m.vf.atk)*9);o.sy=lerp(1,.34,k);o.sx=lerp(1,1.45,k);o.mood='ouch';o.mal=1.6}
    else if(en){o.front=true;o.mal=a<.42?lerp(-.7,-2.3,smooth(a/.42)):lerp(1.75,.9,clamp((a-.42)/.5,0,1));o.sx=a<.42?.96:1.06;o.sy=a<.42?1.05:.95}
    else{const k=Math.sin(clamp(a,0,1)*Math.PI);o.sy=1+k*.08;o.mood=this.ouch>0?'ouch':'cheer'}}
   else{o.rot=-Math.sin((tm-m.T2)/(m.T3-m.T2)*Math.PI)*.25;o.mal=-1.1;o.mood='cheer'}}
  else if(this.drag){o.rot=Math.sin(t*9)*.12;o.sy=1.08;o.mal=-1}
  else if(this.cheer>0){o.sy=1+Math.abs(Math.sin(t*10))*.08;o.mal=-1.6+Math.sin(t*10)*.3}
  else{o.sy=1+Math.sin(t*3)*.015}
  if(this.ouch>0&&!this.dead)o.mood='ouch';
  if(this.tint>0&&!this.dead){o.s=1-Math.sin(clamp(this.tint,0,1)*Math.PI)*.22}
  const hy=h.y-(this.cheer>0&&!m?Math.abs(Math.sin(t*10))*7:0);
  hero(g,h.x,hy,o);
  if(lv.flood)water(g,LW,LH,GY,t);
  /* the hero's number */
  {const ps=1+Math.sin(clamp(this.pop,0,1)*Math.PI)*.38,ny=hy-(this.dead?44:80);g.save();g.translate(h.x,ny);g.scale(ps,ps);
   const w=badge(g,String(Math.round(this.dP)),0,0,this.dP>=1000?24:28,this.dead?'#8a8794':this.tint>0?'#8f5be0':'#2e86ff');g.restore();
   for(let k=0;k<this.keysV;k++)keyIcon(g,h.x+w/2*ps+12+k*14,ny,.8,-.6)}
  this.fx.draw(g);
  if(this.hint&&this.hint.alive&&this.ready()){const v=this.hint,x=this.tx(this.vt)+98,y=v.y-this.tw[this.vt].fh*.45,pr=Math.max(0,Math.sin(t*5));g.strokeStyle=`rgba(255,255,255,${.5+.4*Math.sin(t*5)})`;g.lineWidth=4;rr(g,this.tx(this.vt)+3,v.y-this.tw[this.vt].fh+2,TW-6,this.tw[this.vt].fh-6,8);g.stroke();hand(g,x-36,y+2,pr)}
  g.restore();
  /* tips on the ground strip */
  if(this.tip&&!this.winT&&!(this.wet&&this.moves>0)){this.tip.forEach((s,i)=>label(g,s,LW/2,GY+38+i*21,15.5,'#fff',INK,4))}
  else if(this.wet&&!this.winT){const c=this.cntV,n=lv.flood;for(let k=0;k<n;k++){const on=k<c,x=LW/2-(n-1)*13+k*26,y=GY+44+(c===1&&on?Math.sin(t*9)*2:0);g.fillStyle=on?(c===1?'#ffb3bf':'#eaf7ff'):'rgba(255,255,255,.22)';g.strokeStyle=INK;g.lineWidth=2;g.beginPath();g.moveTo(x,y-11);g.quadraticCurveTo(x+9,y+1,x+6.5,y+5);g.arc(x,y+3,7,.3,Math.PI-.3);g.quadraticCurveTo(x-9,y+1,x,y-11);g.closePath();g.stroke();g.fill()}
   label(g,c===1?'Next move floods the lowest floor!':c+' moves until the flood takes the lowest floor',LW/2,GY+71,c===1?15:13.5,c===1?'#ffd0d6':'#fff',INK,3.5)}
  this.fxS.draw(g);
  if(this.intro>0){const a=clamp(this.intro*2,0,1),s=1+Math.max(0,this.intro-1.2)*2;g.globalAlpha=a;g.save();g.translate(LW/2,300);g.scale(s,s);label(g,'Level '+this.level,0,0,46,'#fff',INK,9);g.restore();g.globalAlpha=1}
  if(this.winT>0){const u=clamp(this.winT/.35,0,1),s=.5+smooth(u)*.5+Math.max(0,.2-Math.abs(this.winT-.35))*.9;g.globalAlpha=u;g.save();g.translate(LW/2,190);g.rotate(-.06);g.scale(s,s);label(g,'FLOORED!',0,0,54,'#ffd23f',INK,10);g.restore();g.globalAlpha=1}
 },
 /* animated card picture for the menu (320x180) */
 art(g,t){const gy=160,x0=128,fh=58,u=(t*.55)%1,cyc=Math.floor(t*.55)%2;
  g.save();g.beginPath();g.rect(0,0,320,180);g.clip();
  sky(g,320,180,gy,0,false,t);
  g.save();g.translate(0,gy);g.scale(.62,.62);g.translate(0,-GY);hut(g,58,GY,0,t);g.restore();
  g.save();g.translate(x0,gy);g.scale(.84,.84);
  const rows=[{n:'4',c:GCOL[0],h:30},{n:'9',c:GCOL[2],h:38}];
  rows.forEach((r,i)=>{const y=-i*fh;blit(g,roomSpr(0,fh,false),0,y);const hitNow=i===cyc&&u>.42&&u<.8,k=hitNow?(u-.42)/.38:0;
   if(!(i===cyc&&u>=.8))goon(g,98,y-10,r.h,r.c,{t,sy:hitNow?Math.max(.12,1-k*5):1,sx:hitNow?1+Math.min(.6,k*3):1,ko:hitNow});
   if(!(i===cyc&&u>.42))label(g,r.n,158,y-10-24,26,i===0||cyc===1?'#fff':'#ff6b7d',INK,5);
   if(hitNow&&k<.5){g.globalAlpha=1-k*2;label(g,i?'POW!':'BONK!',104,y-44-k*20,22,'#fff',INK,4);g.globalAlpha=1}});
  roof(g,0,-2*fh,0,true,t);
  const ty=-cyc*fh-10,hp=u<.3?smooth(u/.3):u<.8?1:1-smooth((u-.8)/.2),hx=lerp(-108,38,hp),hyy=lerp(-14,ty,hp)-Math.sin(hp*Math.PI)*30,a=(u-.3)/.5;
  hero(g,hx,hyy,{front:u>.3&&u<.8,mal:u>.3&&u<.8?(a<.24?lerp(-.7,-2.3,a/.24):lerp(1.75,.9,clamp((a-.24)/.5,0,1))):-1.1,mood:u>.42?'cheer':'ok'});
  const num=cyc?(u>.42?'15':'6'):(u>.42?'10':'6');g.save();g.translate(hx,hyy-80);const ps=u>.42&&u<.6?1+Math.sin((u-.42)/.18*Math.PI)*.35:1;g.scale(ps,ps);badge(g,num,0,0,26,'#2e86ff');g.restore();
  g.restore();g.restore()}
};
AP.register('tower',Tower,{big:true,title:'Floor It',blurb:"Leap into a tower floor and bonk whoever's inside, as long as your number is bigger. Win and their number joins yours. Chests double you, curses halve you, and the boss waits on top. The order is everything."});
})();
