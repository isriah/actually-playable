'use strict';
/* POUR DECISIONS: pour coloured layers between glass tubes until every colour sits alone in one tube. */
(()=>{
const{$,LW,LH,TAU,rand,clamp,lerp,smooth,store,shade,rr,dot,ell,label,sprite,blit,sfx,FX,toast,modal,closeModal,hud,setSub,setPill,dock,dockSet}=AP;
/* colour ids 1..10; every colour also has its own symbol so the game never depends on hue */
const LC=[null,'#ff4757','#2e86ff','#2ed573','#ffc312','#a55eea','#ff8a3d','#1ec8d6','#ff6fb5','#9a623c','#e9edf6'];
const HIDC='#4d5677',UNITS=4,HB=16,LIFT=18;
const eob=u=>1+2.2*Math.pow(u-1,3)+1.2*Math.pow(u-1,2);

/* ---- own little synth (core only exposes fixed tones); respects the shell's mute switch ---- */
let AC=null;
function snd(f,d,type='sine',v=.05,f2=0,delay=0){if(store.get('mute',false))return;try{AC=AC||new(window.AudioContext||window.webkitAudioContext)();if(AC.state==='suspended')AC.resume();const t=AC.currentTime+delay,o=AC.createOscillator(),gn=AC.createGain();o.type=type;o.frequency.setValueAtTime(f,t);if(f2)o.frequency.exponentialRampToValueAtTime(f2,t+d);gn.gain.setValueAtTime(v,t);gn.gain.exponentialRampToValueAtTime(.0001,t+d);o.connect(gn).connect(AC.destination);o.start(t);o.stop(t+d+.03)}catch(e){}}
const S={
 lift:()=>snd(520,.06,'triangle',.045,720),
 set:()=>snd(430,.06,'triangle',.04,300),
 /* one "glug": a bubble blip that sweeps up; f is how full the receiving tube is, so the pitch climbs as it fills */
 glug:f=>{const b=230+f*78+rand(-10,10);snd(b,.09,'sine',.065,b*1.6);snd(b*2.02,.05,'sine',.018,b*2.7,.012)},
 cork:()=>{snd(980,.07,'sine',.1,180);snd(170,.05,'square',.03,90);[1568,2093,2637].forEach((f,i)=>snd(f,.17,'triangle',.035,0,.07+i*.055))},
 unlock:()=>{snd(700,.05,'square',.03);snd(1050,.12,'triangle',.05,0,.06)}
};

/* ================= rules, on plain strings =================
   A tube is a string, bottom layer first. Char code 64+colour; +16 while the layer is still hidden.
   M = {cap[], lock[], pre[]}: capacity, "opens after N sorted tubes" (0 = never locked), and a key prefix. */
const Lg={
 complete(s){return s.length===UNITS&&s[0]===s[1]&&s[1]===s[2]&&s[2]===s[3]&&s.charCodeAt(0)<=80},
 doneN(t){let n=0;for(const s of t)if(Lg.complete(s))n++;return n},
 run(s){const c=s[s.length-1];let k=1;while(k<s.length&&s[s.length-1-k]===c)k++;return k},
 /* how many layers a pour i -> j moves (0 = not allowed) */
 can(t,M,i,j,dn){if(i===j)return 0;const a=t[i],b=t[j];if(!a.length||b.length>=M.cap[j]||M.lock[i]>dn||M.lock[j]>dn||Lg.complete(a)||Lg.complete(b))return 0;
  if(b.length&&b[b.length-1]!==a[a.length-1])return 0;return Math.min(Lg.run(a),M.cap[j]-b.length)},
 /* four layers that are in truth one colour count as sorted even if the bottom ones were still "?": nobody should
    have to pour a finished tube out and back just to look at it */
 same(s){if(s.length!==UNITS||s.charCodeAt(0)<=80)return s;const v=(s.charCodeAt(0)-64)&15;for(let q=1;q<UNITS;q++)if(((s.charCodeAt(q)-64)&15)!==v)return s;return String.fromCharCode(64+v).repeat(UNITS)},
 pour(t,i,j,k){const n=t.slice(),a=t[i];let r=a.slice(0,a.length-k);n[j]=Lg.same(t[j]+a.slice(a.length-k));
  if(r.length){const c=r.charCodeAt(r.length-1);if(c>80)r=r.slice(0,-1)+String.fromCharCode(c-HB)}n[i]=Lg.same(r);return n},
 won(t){for(const s of t)if(s.length&&!Lg.complete(s))return false;return true},
 /* every colour has to end as one run, and joining two runs costs at least one pour */
 /* (in Big boards a colour can fill several tubes, so it may end as that many runs) */
 h(t){const r=[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],u=[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0];for(const s of t){let p=0;for(let i=0;i<s.length;i++){const c=(s.charCodeAt(i)-64)&15;u[c]++;if(c!==p){r[c]++;p=c}}}let h=0;for(let c=1;c<16;c++)if(r[c]>u[c]/UNITS)h+=r[c]-Math.ceil(u[c]/UNITS);return h},
 /* prune drops moves that can never help: a whole single-colour tube into an empty one no bigger, and twin empties */
 moves(t,M,prune){const dn=Lg.doneN(t),out=[];for(let i=0;i<t.length;i++){const a=t[i];if(!a.length||M.lock[i]>dn||Lg.complete(a))continue;const k0=Lg.run(a);let emp=0;
  for(let j=0;j<t.length;j++){const k=Lg.can(t,M,i,j,dn);if(!k)continue;
   if(prune&&!t[j].length){if(k0===a.length&&M.cap[j]<=M.cap[i])continue;const bit=1<<M.cap[j];if(emp&bit)continue;emp|=bit}
   out.push([i,j,k])}}return out}
};
/* weighted A*: finds a short (not always the shortest) solution, or proves there is none within the budget */
function solve(t0,M,budget,W){W=W||1.7;
 const key=t=>{const a=new Array(t.length);for(let i=0;i<t.length;i++)a[i]=M.pre[i]+t[i];a.sort();return a.join('|')};
 if(Lg.won(t0))return{moves:[],nodes:0};
 const heap=[],seen=new Map();let nodes=0;
 const push=n=>{let i=heap.length;heap.push(n);while(i>0){const p=(i-1)>>1;if(heap[p].f<=n.f)break;heap[i]=heap[p];i=p}heap[i]=n};
 const pop=()=>{const top=heap[0],n=heap.pop(),len=heap.length;if(len){let i=0;for(;;){let c=2*i+1;if(c>=len)break;if(c+1<len&&heap[c+1].f<heap[c].f)c++;if(heap[c].f>=n.f)break;heap[i]=heap[c];i=c}heap[i]=n}return top};
 push({t:t0,g:0,f:0,par:null,mv:null});seen.set(key(t0),0);
 while(heap.length){const n=pop();
  if(Lg.won(n.t)){const mv=[];for(let x=n;x.par;x=x.par)mv.push(x.mv);mv.reverse();return{moves:mv,nodes}}
  if(++nodes>budget)return{moves:null,nodes,cut:true};
  for(const m of Lg.moves(n.t,M,true)){const t=Lg.pour(n.t,m[0],m[1],m[2]),k=key(t),g=n.g+1,o=seen.get(k);if(o!==undefined&&o<=g)continue;seen.set(k,g);push({t,g,f:g*.999+W*Lg.h(t),par:n,mv:m})}}
 return{moves:null,nodes,cut:false}}
/* the same search, resumable: Big boards run it a few milliseconds per frame so a hard position never stalls a frame.
   step(ms) returns null while it is still thinking, then the same result solve() would give. */
function search(t0,M,budget,W){W=W||1.7;
 const key=t=>{const a=new Array(t.length);for(let i=0;i<t.length;i++)a[i]=M.pre[i]+t[i];a.sort();return a.join('|')};
 const heap=[],seen=new Map();let nodes=0,res=Lg.won(t0)?{moves:[],nodes:0}:null;
 const push=n=>{let i=heap.length;heap.push(n);while(i>0){const p=(i-1)>>1;if(heap[p].f<=n.f)break;heap[i]=heap[p];i=p}heap[i]=n};
 const pop=()=>{const top=heap[0],n=heap.pop(),len=heap.length;if(len){let i=0;for(;;){let c=2*i+1;if(c>=len)break;if(c+1<len&&heap[c+1].f<heap[c].f)c++;if(heap[c].f>=n.f)break;heap[i]=heap[c];i=c}heap[i]=n}return top};
 push({t:t0,g:0,f:0,par:null,mv:null});seen.set(key(t0),0);
 return{step(ms){if(res)return res;const end=performance.now()+ms;
  while(heap.length){const n=pop();
   if(Lg.won(n.t)){const mv=[];for(let x=n;x.par;x=x.par)mv.push(x.mv);mv.reverse();return res={moves:mv,nodes}}
   if(++nodes>budget)return res={moves:null,nodes,cut:true};
   for(const m of Lg.moves(n.t,M,true)){const t=Lg.pour(n.t,m[0],m[1],m[2]),k=key(t),g=n.g+1,o=seen.get(k);if(o!==undefined&&o<=g)continue;seen.set(k,g);push({t,g,f:g*.999+W*Lg.h(t),par:n,mv:m})}
   if((nodes&7)===0&&performance.now()>end)return null}
  return res={moves:null,nodes,cut:false}}}}
function rng(seed){let a=seed>>>0;return()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}

/* ---- difficulty dials ----
   nc colours · sp: capacities of the free spare tubes (a short spare is a real handicap) · lock: a second spare that
   only opens after N sorted tubes · odd: pairs of tall(5)/short(3) tubes among the filled ones · hid: share of buried
   layers shown as "?" · capF: pour cap as a multiple of the solver's count (0 = no cap) · tgt: the solver length the
   generator aims for. The table was tuned so that blind random play wins about 95% of level 1, half of level 5,
   a fifth of level 9, one in twenty of level 12 and practically never from 17 on. */
const TAB=[[3,44,0,0],[4,44,0,0],[5,44,0,0],[5,43,0,0],[6,43,0,0],[6,43,0,0],[6,33,0,0],[7,43,0,0],[7,4,1,0],[7,4,1,0],
 [8,4,1,0],[8,4,2,0],[8,4,2,1],[8,4,2,1],[9,4,2,1],[9,4,3,1],[9,4,3,2],[9,4,3,2],[10,4,3,2],[10,4,4,2]];
function cfgOf(L){const i=Math.min(L,20)-1,x=L>20?Math.min(1,(L-20)/20):0,[nc,sp,lock,odd]=TAB[i];
 return{nc,sp:String(sp).split('').map(Number),lock,odd,
  hid:i<7?0:lerp(.22,.8,(i-7)/12),
  capF:i<5?0:lerp(1.5,1.13,Math.min(1,(i-5)/9))-x*.03,
  tgt:i?Math.round(nc*3.45+odd*1.3+x*3):5,
  rw:[0,.93,.86,.66,.46,.42,.33,.28,.22,.15,.09,.055,.03,.02,.012,.006,0,0,0,0][i],
  K:i<1?24:6,undo:i<11?5:3}}
function build(c,R){const sh=a=>{for(let i=a.length-1;i>0;i--){const j=Math.floor(R()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
 /* sets: how many tubes' worth of colour (Big boards repeat colours once all ten are in use) */
 const ns=c.sets||c.nc,ids=sh([1,2,3,4,5,6,7,8,9,10]).slice(0,c.nc),pool=[];for(let k=0;k<ns;k++)for(let u=0;u<UNITS;u++)pool.push(ids[k%c.nc]);sh(pool);
 const caps=[];for(let k=0;k<ns;k++)caps.push(4);for(let k=0;k<c.odd&&k*2+1<ns;k++){caps[k*2]=5;caps[k*2+1]=3}sh(caps);
 const t=[],M={cap:[],lock:[],pre:[]};let p=0;
 for(const cp of caps){let s='';for(let k=0;k<cp;k++){const top=k===cp-1;s+=String.fromCharCode(64+pool[p++]+(!top&&c.hid&&R()<c.hid?HB:0))}
  /* hidden layers always sit together at the bottom */
  let n=0;for(let k=0;k<cp;k++)if(s.charCodeAt(k)>80)n++;let o='';for(let k=0;k<cp;k++){const v=(s.charCodeAt(k)-64)&15;o+=String.fromCharCode(64+v+(k<n?HB:0))}
  t.push(o);M.cap.push(cp);M.lock.push(0)}
 for(const cp of c.sp){t.push('');M.cap.push(cp);M.lock.push(0)}
 if(c.lock){t.push('');M.cap.push(4);M.lock.push(c.lock)}
 M.pre=M.cap.map((cp,i)=>cp+(M.lock[i]?'L'+M.lock[i]:''));
 /* nothing may start finished, or three-quarters finished */
 for(const s of t){let m=1,b=1;for(let k=1;k<s.length;k++){if(((s.charCodeAt(k)-64)&15)===((s.charCodeAt(k-1)-64)&15))m++;else m=1;if(m>b)b=m}if(b>=(c.nc>3?3:4))return null}
 return{t,M}}
/* how often 160 runs of blind random pouring finish the puzzle: the measure of how forgiving it is */
function blind(t0,M,lim,R){let w=0;for(let k=0;k<160;k++){let t=t0;for(let n=0;n<=lim;n++){if(Lg.won(t)){w++;break}const mv=Lg.moves(t,M,false);if(!mv.length)break;const m=mv[Math.floor(R()*mv.length)];t=Lg.pour(t,m[0],m[1],m[2])}}return w/160}
/* same level number -> same puzzle, so a retry is a real second attempt (seed varies it for arcade rounds) */
/* Solo levels are fixed puzzles, so the late ones are hand-picked and their pour caps set from play-testing:
   SD picks the puzzle (seeds whose dead ends a careful player can recover from with the undos on offer), CP is the cap
   at which a careful player who cannot see under the "?" layers wins about 85% of level 10, 75% of 13, 65% of 16 and
   half of level 20. A cap is never allowed closer than three pours to the route the solver found. */
const SD={16:4,19:1},CP={6:30,7:30,8:35,9:33,10:32,11:29,12:31,13:30,14:37,15:39,16:38,17:46,18:47,19:46,20:44};
function makeLevel(L,seed,cf){const solo=!seed&&!cf;seed=seed||SD[L]||0;const c=cf||cfgOf(L),R=rng((L*9973+(seed||0)*31+17)>>>0);let best=null,bd=1e9,found=0,nodes=0;
 for(let a=0;a<600;a++){
  if(a===150||a===300){if(c.lock>1)c.lock--;else if(c.odd)c.odd--;else if(c.sp.length<2||c.sp[1]<4)c.sp=[4,4]}
  const b=build(c,R);if(!b)continue;const r=solve(b.t,b.M,best?6000:20000);nodes+=r.nodes;if(!r.moves)continue;
  let d=Math.abs(r.moves.length-c.tgt);if(c.rw)d=d*.04+10*Math.abs(Math.sqrt(blind(b.t,b.M,r.moves.length*2+2,R))-Math.sqrt(c.rw));if(d<bd){bd=d;best={t:b.t,M:b.M,sol:r.moves.length,path:r.moves}}
  if(++found>=c.K||bd===0||nodes>90000)break}
 best.cap=c.capF?Math.ceil(best.sol*c.capF)+2:0;if(solo&&CP[L])best.cap=Math.max(CP[L],best.sol+3);best.nc=c.nc;best.undo=c.undo;best.nodes=nodes;return best}

/* ================= Big boards =================
   A Big level holds about 2.2x the tubes of the same Small level (up to 22 to sort, colours repeat once all ten are in
   use), so it takes two to three times the pours. Same features arrive at the same level numbers (short and tall tubes,
   "?" layers, a padlocked spare with twice the count, pour caps with the same slack over the best route).
   Levels 1-30 are baked: for each, a dozen generated candidates (with or without one extra spare) were played by two
   bots, a careful one and one that also uses +Tube and Rewind like a player, and the candidate whose win rates came
   closest to the Small level's (smoothed over neighbours) was kept. Every one was solved, so every one can be won.
   Past 30 the last ten repeat with the colours shuffled. Token per tube: capacity, optional L+lock, '-', layers. */
const BIG=[
"24 0 5|4-DBGD 4-CDAD 4-GGCG 4-BADA 4-CABD 4-DABA 4-CDAA 4- 4-",
"28 0 5|4-CIIC 4-HGHB 4-HBIG 4-IBIG 4-GBGI 4-HHBH 4-GBGH 4-CCHI 4-GIBB 4- 4-",
"36 0 5|4-AHIA 4-ABBJ 4-IJAA 4-ADGC 4-AJCJ 4-JBAD 4-HIJC 4-HCIG 4-HGHG 4-HDBD 4-HHJJ 4- 4- 4-",
"38 0 5|4-HBHF 4-FIBD 4-AIBE 4-BFFE 4-DEDH 4-BFII 4-BDHF 4-BFEE 4-ADBD 4-DEAE 4-FDEA 4- 3- 4-",
"44 0 5|4-IJHB 4-IHJH 4-ICHH 4-ICJB 4-IGIA 4-IFHC 4-BIBB 4-CGGD 4-BCHF 4-DAFG 4-DCCF 4-JDAB 4-CHBA 4- 3- 4-",
"41 59 5|4-DIAG 4-IJAI 4-AJGJ 4-HGEI 4-EGDA 4-HHBE 4-JGAB 4-IDGA 4-GBDB 4-BDGD 4-HDIB 4-AEBB 4-DIIA 4- 3-",
"43 62 5|4-HCCA 4-IDDB 4-IBDG 4-CFDC 4-IDJF 4-GFGF 4-DHAH 4-IAJA 4-AACH 4-DFCG 4-CJJC 4-FFBD 4-FBAA 3- 3- 4-",
"48 70 5|4-BDDJ 4-QCHF 4-BEHF 4-JJAE 4-VAIF 4-YGDI 4-AGEI 4-JCJJ 4-YBFC 4-JBBF 4-RGII 4-VAIJ 4-XDAB 4-VWCB 4-UQAH 4- 3- 4-",
"50 69 5|4-QGFI 4-GDDC 4-UGJC 4-YDFJ 4-AECI 4-FHBD 4-DHCI 4-BCBA 4-QCIE 4-FIHD 4-ZXFC 4-WVBH 4-XVCD 4-XIHD 4-VJIE 4- 4L2-",
"50 67 5|4-SEGJ 4-SQGA 4-QFIA 4-TRHI 4-DJGD 4-WXGD 4-ACIJ 4-QJIE 4-TVIF 4-BAGG 4-JAHD 4-WZTJ 4-EIBH 4-EBDJ 4-YCIF 4- 4- 4L2-",
"60 73 5|4-XRAG 4-UJIA 4-AEBC 4-QUHI 4-YDCH 4-TUJC 4-TWGH 4-DIDI 4-TEAA 4-XGFJ 4-XYVE 4-WJDG 4-SEBC 4-JCCJ 4-SGHJ 4-YXVA 4-VZGD 4-RAIE 4- 4- 4L2-",
"56 70 3|4-STDC 4-ZDDG 4-WFIF 4-QZCB 4-XWRE 4-ZXHD 4-ZIEE 4-RICJ 4-YABH 4-QWJB 4-DEHA 4-SVHA 4-ZUCA 4-UQGC 4-SWWB 4-XXAB 4-UTBF 4-WDJE 4- 4- 4L4-",
"63 76 3|4-VHBC 4-SCBG 3-ZFB 4-XDAI 4-RYRB 4-ZUUJ 3-SJI 4-QTBG 4-URCC 4-AEDD 4-VQZF 5-QUDJF 5-XYIGI 4-ZUCF 4-QDEI 4-WCJA 4-VTXD 4-QIEF 4- 4- 4L4-",
"61 78 3|4-TSIE 4-ZDDC 5-WUCBA 4-RYSB 4-YQGG 4-ZAEB 4-SDCJ 4-UUGC 4-TIAD 4-WSJF 4-BHEB 3-UJG 4-DJHB 4-QXFG 4-UWYA 3-VZA 4-ZQYH 5-TYBFI 4- 4- 4L4-",
"65 82 3|5-XXSHF 4-XUQC 4-REIE 4-TVRC 4-VHDC 4-RZYA 4-ZYHD 4-QDBJ 4-WQBE 4-YAGE 4-UAFF 3-GJJ 4-YGDD 4-ZYRB 3-YTJ 4-ZBEA 4-VTYG 5-VGHEH 4-SWWA 4-SFCC 4- 4- 4L4-",
"72 86 3|4-UBAB 4-YGIF 4-QUCJ 3-SJC 4-VRAD 5-XWTJC 4-QHDF 4-UYDI 4-XFJA 4-GHCB 4-VCIH 4-YBDG 4-QXEF 4-WIHD 5-WUQBE 4-UFJJ 4-QVZC 3-EBC 4-WYDJ 4-TGHB 4- 4- 4L6-",
"61 83 3|4-QWFA 4-HJEJ 4-VBBD 4-YRHD 4-QEBC 5-SGFDA 4-WGIG 4-UVHH 4-TVID 4-EDAD 4-XZCJ 4-YWSF 3-SII 4-UUJC 4-JAIA 5-XBBFJ 3-HBF 4-YRAH 4-SEDJ 4-SWWE 4- 4- 4L5-",
"69 96 3|4-YXGA 4-WWZE 5-RUQBD 5-VQXCF 5-TSGBF 4-SYSI 4-ZQHJ 4-VUIB 3-ACD 4-XWUJ 4-SJFH 4-QZGJ 4-RCAG 4-XRFH 3-TIJ 4-RGHI 4-SUTF 4-TUIF 4-YABD 3-UTE 4- 4- 4L5-",
"71 89 3|4-ZTCA 5-RWUZA 4-YTZI 4-VSRJ 4-CGCE 4-ZSZC 4-STWF 3-YFD 4-XJAC 4-GEBH 4-ZRWH 4-ZXVE 4-XCCB 4-VIAA 4-YJIH 4-RDCF 4-WACI 5-VVUBD 4-UWQH 3-ZBD 4-XYEG 4-ZEDA 4- 4- 4- 4L5-",
"68 81 3|4-SXEF 4-XQBF 4-YXGD 4-QAHG 4-RGJC 4-DBIJ 4-BIJA 4-YIAE 4-WFCD 4-ZTCC 4-WTJB 3-VUI 4-VTAE 4-RBJH 5-SYTDH 4-VGHI 4-UHDD 4-UUQC 4-RIDI 3-ZGD 5-ZWCEI 4-QFFI 4- 4- 4- 4L4-",
"71 85 3|3-XGD 4-XCIA 4-ZZVI 4-YXFD 4-GHII 4-RACJ 3-WFF 4-QDJD 4-UWCJ 4-QUUJ 4-TCAH 4-UFDI 4-VGJB 5-SWXEA 5-WRVFG 4-WUIA 4-SGEF 4-QCBF 4-RVFE 4-WRTB 4-XZCI 4-XRWD 4- 4- 4L4-",
"70 84 3|4-UURA 4-YHJJ 4-UQFD 4-RSUI 4-RJFH 3-TXA 4-TWVI 4-WTGH 4-RZHB 3-ZXH 5-SWTCJ 4-VTRD 4-VQSG 4-XUQG 4-YXYI 4-SYCE 4-ZZAH 4-RRHD 4-UUTF 4-WVCA 5-YTWDH 4-VSQD 4- 4- 4- 4L4-",
"72 86 3|4-SIIE 4-QUIA 4-UAAF 4-XWBH 4-ZUJJ 3-XWG 4-WQTE 3-JBC 4-WEBG 4-SRHD 4-SUXD 4-SRJE 4-USXD 4-YHBA 4-RUHJ 5-TYAFF 4-TVFA 4-YSWJ 4-QTAA 4-UFFD 5-WEFCB 4-YYJA 4- 4- 4L4-",
"72 86 3|4-YVRA 3-UBH 5-VCHHB 4-RXBD 4-SYJE 4-XVEG 4-BEFC 4-RZFD 3-JFG 4-QYGB 4-ZFJI 4-VRJI 4-TTXB 4-USXE 5-TQZDE 4-RIAA 4-TWJD 4-SWAI 4-TWCC 4-WDGC 4-AHDA 4-REDI 4- 4- 4L4-",
"76 91 3|4-QSIA 3-XIA 4-YBCA 4-XWHB 4-XUEG 4-QSTI 4-QEJB 5-ZQRSG 4-VQIF 5-ZCGEC 4-WVQF 4-WTED 3-RRG 4-UTZC 4-VWTB 4-YYUD 4-QYQF 4-XYXJ 4-RUTI 4-QZFF 4-ZXXD 4-YZYC 4- 4- 4L8-",
"73 87 3|4-ZSRH 4-QYEJ 4-YZGA 5-QURRF 3-TUE 4-VZED 5-SRYGI 4-XUCC 4-WXTB 4-QTVF 4-QVSJ 4-WQXH 4-UTWF 4-UEAD 4-YREC 4-ZQUI 4-JHAC 4-WWIH 4-YTRH 3-VQD 4-RWAF 4-QJEC 4- 4- 4L8-",
"77 92 3|4-YRUB 3-SUC 5-QVXQE 5-SVQDA 4-URQD 4-VUVF 4-SSGH 4-SRWF 4-XVWE 3-STD 4-VYWB 5-QTYCG 4-QZVB 4-QZGC 3-SVJ 4-ZSJC 4-UYXG 4-YTYF 4-XYYJ 4-TVXG 4-ZUHB 4-XTRJ 4- 4- 4L6-",
"77 92 3|4-WVYB 4-RWQE 3-VYH 4-YVDE 4-SSVD 4-WYWB 4-ZIEA 4-WRXJ 4-ZSQE 4-XTRA 4-QZAI 4-XJCA 3-YSI 5-UTXZJ 5-RTTQB 4-GAAE 4-VSDE 4-RVWJ 4-RVUH 4-TSSB 4-RQFH 4-RQWH 4- 4L8-",
"75 89 3|4-ZXWF 4-QCFE 3-USH 4-TQFI 4-YCEJ 4-RWQE 5-VURCA 4-SRXE 4-YXFJ 4-TYQI 4-TTZI 4-ZYSD 4-SRRD 4-UZXI 4-QYDE 4-WUWE 4-TXBG 4-YRQF 4-QYYE 4-XUXG 3-ZFF 5-WZWRC 4- 4- 4L6-",
"79 94 3|3-VRJ 4-XTCG 4-VURD 5-XYVVA 4-YXXG 5-RZUDG 4-UZJC 4-RYSE 3-QRI 4-SRHG 4-QVCC 4-WTVA 4-WVFD 4-ZFBG 4-QWXB 4-XQXJ 4-YUJA 4-RVIE 4-UYVA 4-SRID 4-RTVC 4-RTZE 4- 4- 4L8-"];
function bigLevel(L){const n=BIG.length,w=Math.min(10,n),src=L<=n?L:n-w+1+((L-n-1)%w),[hd,body]=BIG[src-1].split('|'),[sol,cap,undo]=hd.split(' ').map(Number);
 let perm=null;if(L>n){const R=rng(L*7919+5),a=[1,2,3,4,5,6,7,8,9,10];for(let i=9;i>0;i--){const j=Math.floor(R()*(i+1));[a[i],a[j]]=[a[j],a[i]]}perm=[0].concat(a)}
 const t=[],M={cap:[],lock:[],pre:[]};let u=0;
 for(const tok of body.split(' ')){const m=/^(\d)(?:L(\d+))?-(.*)$/.exec(tok);let q=m[3];
  if(perm)q=q.replace(/./g,ch=>{const c=ch.charCodeAt(0)-64,h=c>16?16:0;return String.fromCharCode(64+perm[c-h]+h)});
  t.push(q);u+=q.length;M.cap.push(+m[1]);M.lock.push(+(m[2]||0))}
 M.pre=M.cap.map((cp,i)=>cp+(M.lock[i]?'L'+M.lock[i]:''));
 return{t,M,sol,cap,undo,nc:u/UNITS,path:null}}

/* ================= drawing ================= */
function segs(s){const o=[];for(let i=0;i<s.length;i++){const c=s.charCodeAt(i),v=c>80?0:c-64,q=o[o.length-1];if(q&&q.v===v)q.n++;else o.push({v,n:1})}return o}
function dims(tb,s){tb.s=s;tb.w=30*s;tb.ch=26*s;tb.Ht=(13+tb.cap*26)*s;return tb}
function tubePath(g,w,Ht,r,e){const x=w/2+e,b=Ht+e,q=Math.min(r+e,x);g.beginPath();g.moveTo(-x,0);g.lineTo(-x,b-q);g.arcTo(-x,b,-x+q,b,q);g.lineTo(x-q,b);g.arcTo(x,b,x,b-q,q);g.lineTo(x,0)}
function areaBelow(P,yl){const o=[];for(let i=0;i<P.length;i++){const a=P[i],b=P[(i+1)%P.length],ia=a[1]>=yl,ib=b[1]>=yl;if(ia)o.push(a);if(ia!==ib){const u=(yl-a[1])/(b[1]-a[1]);o.push([a[0]+(b[0]-a[0])*u,yl])}}let A=0;for(let i=0;i<o.length;i++){const a=o[i],b=o[(i+1)%o.length];A+=a[0]*b[1]-b[0]*a[1]}return Math.abs(A)/2}
/* the tilt at which a tube holding this many layers just starts to spill over its lip */
function tiltFor(tb,units){const f=clamp(units*tb.ch/tb.Ht,.0001,1),tn=f>=.5?2*tb.Ht*(1-f)/tb.w:tb.Ht/(2*f*tb.w);return Math.min(1.5,Math.atan(tn)+.04)}
/* where the lifted tube's pouring lip is, and its angle: ph 0 swing over, 1 pour, 2 swing home */
function pose(A,B,dir,ph,e,n0,n1,lift){const s=A.s,hx=A.x+dir*A.w/2,qx=B.x-dir*9*s,qy=B.y-17*s;
 if(ph===0)return[lerp(hx,qx,e),lerp(A.y-lift,qy,e)-Math.sin(e*Math.PI)*12*s,dir*tiltFor(A,n0)*e];
 if(ph===1)return[qx,qy,dir*tiltFor(A,lerp(n0,n1,e))];
 return[lerp(qx,hx,e),lerp(qy,A.y,e)-Math.sin(e*Math.PI)*8*s,dir*tiltFor(A,Math.max(n1,.0001))*(1-e)]}
function glyph(g,v,x,y,r,a){if(a<=.02)return;g.save();g.translate(x,y);g.globalAlpha=a;g.fillStyle='rgba(18,20,58,.3)';dot(g,0,0,r*1.32);
 g.fillStyle=g.strokeStyle='#fff';g.lineWidth=r*.42;g.lineJoin=g.lineCap='round';g.beginPath();
 switch(v){
  case 0:g.font=`800 ${r*2.2}px "Baloo 2",system-ui,sans-serif`;g.textAlign='center';g.textBaseline='middle';g.fillText('?',0,r*.12);break;
  case 1:g.arc(0,0,r*.74,0,TAU);g.fill();break;
  case 2:g.moveTo(0,-r*.86);g.lineTo(r*.86,r*.66);g.lineTo(-r*.86,r*.66);g.closePath();g.fill();break;
  case 3:g.rect(-r*.68,-r*.68,r*1.36,r*1.36);g.fill();break;
  case 4:for(let i=0;i<10;i++){const q=i%2?r*.44:r,an=-Math.PI/2+i*Math.PI/5;g.lineTo(Math.cos(an)*q,Math.sin(an)*q)}g.closePath();g.fill();break;
  case 5:g.moveTo(0,-r);g.lineTo(r*.72,0);g.lineTo(0,r);g.lineTo(-r*.72,0);g.closePath();g.fill();break;
  case 6:g.moveTo(-r*.74,0);g.lineTo(r*.74,0);g.moveTo(0,-r*.74);g.lineTo(0,r*.74);g.lineWidth=r*.5;g.stroke();break;
  case 7:g.moveTo(0,-r);g.lineTo(r*.56,.02*r);g.arc(0,r*.3,r*.62,-.45,Math.PI+.45);g.closePath();g.fill();break;
  case 8:g.moveTo(0,r*.9);g.bezierCurveTo(-r*1.35,-r*.1,-r*.6,-r*1.15,0,-r*.35);g.bezierCurveTo(r*.6,-r*1.15,r*1.35,-r*.1,0,r*.9);g.fill();break;
  case 9:g.arc(r*.18,0,r*.9,-1.95,1.95,true);g.quadraticCurveTo(-r*.5,0,r*.18+Math.cos(-1.95)*r*.9,Math.sin(-1.95)*r*.9);g.fill();break;
  default:g.arc(0,0,r*.62,0,TAU);g.lineWidth=r*.42;g.stroke()}
 g.restore()}
/* one tube: (px,py) is the pivot in the world, Lx the pivot's x in the tube's own frame (0 = mouth centre) */
function drawTube(g,tb,sg,px,py,ang,Lx,o){o=o||{};const s=tb.s,w=tb.w,Ht=tb.Ht,ch=tb.ch,r=w*.42,t=o.t||0,wob=tb.wob||0;
 g.save();g.translate(px,py);if(ang)g.rotate(ang);g.translate(-Lx,0);
 if(o.glow){tubePath(g,w,Ht,r,5*s);g.strokeStyle=`rgba(255,221,95,${.55+.3*Math.sin(t*7)})`;g.lineWidth=4*s;g.lineCap='round';g.stroke()}
 tubePath(g,w,Ht,r,0);g.closePath();g.fillStyle=o.locked?'rgba(170,182,220,.13)':'rgba(255,255,255,.14)';g.fill();
 let last=-1;for(let k=0;k<sg.length;k++)if(sg[k].n>.004)last=k;
 if(last>=0){g.save();tubePath(g,w,Ht,r,0);g.closePath();g.clip();
  /* liquid surfaces stay level in the world however the tube is tilted */
  const ys=[];let x0,x1,yb;
  if(!ang){const bot=py+Ht;let c=0;for(const q of sg){c+=q.n;ys.push(bot-c*ch)}x0=px-Lx-w/2-2;x1=px-Lx+w/2+2;yb=bot+3}
  else{const ca=Math.cos(ang),sa=Math.sin(ang),P=[[-w/2,0],[w/2,0],[w/2,Ht],[-w/2,Ht]].map(([x,y])=>[px+(x-Lx)*ca-y*sa,py+(x-Lx)*sa+y*ca]);
   let mnx=1e9,mxx=-1e9,mny=1e9,mxy=-1e9;for(const p of P){mnx=Math.min(mnx,p[0]);mxx=Math.max(mxx,p[0]);mny=Math.min(mny,p[1]);mxy=Math.max(mxy,p[1])}
   let c=0;for(const q of sg){c+=q.n;const A=c*ch*w;let lo=mny,hi=mxy;for(let k=0;k<15;k++){const m=(lo+hi)/2;if(areaBelow(P,m)>A)lo=m;else hi=m}ys.push((lo+hi)/2)}x0=mnx-3;x1=mxx+3;yb=mxy+3}
  g.save();g.translate(Lx,0);if(ang)g.rotate(-ang);g.translate(-px,-py);
  for(let k=last;k>=0;k--){const q=sg[k];if(q.n<=.004)continue;const c=q.v?LC[q.v]:HIDC,y=ys[k];g.fillStyle=c;
   if(k===last&&!ang){const A=(.55+wob*2.5)*s,om=4+wob*8,wave=()=>{for(let i=0;i<=8;i++)g.lineTo(x0+(x1-x0)*i/8,y+A*Math.sin(t*om+i*.9+tb.i*1.7))};
    g.beginPath();g.moveTo(x0,yb);wave();g.lineTo(x1,yb);g.fill();g.strokeStyle=shade(c,.42);g.lineWidth=2*s;g.beginPath();wave();g.stroke()}
   else{g.fillRect(x0,y,x1-x0,yb-y);g.fillStyle=shade(c,k===last?.42:.26);g.fillRect(x0,y,x1-x0,(k===last?2:1.5)*s)}}
  g.restore();
  /* round-glass shading, bubbles, symbols (tube frame) */
  const sh=g.createLinearGradient(-w/2,0,w/2,0);sh.addColorStop(0,'rgba(10,12,50,.2)');sh.addColorStop(.3,'rgba(255,255,255,.07)');sh.addColorStop(.62,'rgba(255,255,255,0)');sh.addColorStop(1,'rgba(10,12,50,.26)');g.fillStyle=sh;g.fillRect(-w/2,0,w,Ht);
  if(!ang){let tot=0;for(const q of sg)tot+=q.n;const fh=tot*ch;g.fillStyle='#fff';
   for(let b=0;b<3;b++){const u=(t*.3+tb.i*.37+b*.31)%1;g.globalAlpha=Math.sin(u*Math.PI)*.3;dot(g,Math.sin(b*7+tb.i*3)*w*.3+Math.sin(t*3+b)*1.5,Ht-u*fh,(1+b*.3)*s)}g.globalAlpha=1}
  const fa=1-clamp(Math.abs(ang)/.45,0,1);
  if(fa>0){let c=0;for(const q of sg){for(let u=0;u<q.n-.5;u++){const fr=Math.min(1,q.n-u);glyph(g,q.v,0,Ht-(c+u+.5)*ch,ch*.3,fa*clamp((fr-.5)*2,0,1)*(q.v?.95:.8))}c+=q.n}}
  if(o.flash>0){g.fillStyle=`rgba(255,255,255,${o.flash*.7})`;g.fillRect(-w/2,0,w,Ht)}
  g.restore()}
 /* glass */
 g.lineCap='round';tubePath(g,w,Ht,r,1.5*s);g.strokeStyle='rgba(16,20,58,.5)';g.lineWidth=5.2*s;g.stroke();
 const rim=o.locked?'#a9b3d2':tb.cap<UNITS?'#ffd08a':'#eef4ff';tubePath(g,w,Ht,r,1.5*s);g.strokeStyle=rim;g.lineWidth=2.5*s;g.stroke();
 /* a tall tube still corks at four: mark the line */
 if(tb.cap>UNITS){const y=Ht-UNITS*ch;g.strokeStyle='rgba(16,20,58,.55)';g.lineWidth=3.2*s;g.setLineDash([3.5*s,3.5*s]);g.beginPath();g.moveTo(-w/2+3*s,y);g.lineTo(w/2-3*s,y);g.stroke();g.strokeStyle='#fff';g.lineWidth=1.6*s;g.beginPath();g.moveTo(-w/2+3*s,y);g.lineTo(w/2-3*s,y);g.stroke();g.setLineDash([])}
 g.fillStyle='rgba(255,255,255,.42)';rr(g,-w/2+3.2*s,9*s,3.4*s,Ht*.62,1.7*s);g.fill();
 g.fillStyle='rgba(255,255,255,.2)';rr(g,w/2-5*s,Ht*.3,2*s,Ht*.5,s);g.fill();
 g.fillStyle='rgba(16,20,58,.5)';rr(g,-w/2-5.6*s,-4.4*s,w+11.2*s,8.2*s,4.1*s);g.fill();
 g.fillStyle=rim;rr(g,-w/2-4.2*s,-3.2*s,w+8.4*s,5.8*s,2.9*s);g.fill();
 g.fillStyle='rgba(255,255,255,.9)';rr(g,-w/2-2*s,-2.4*s,w*.5,1.8*s,.9*s);g.fill();
 if(o.cork>0){const u=o.cork,fall=Math.min(1,u/.7),k=u<.7?0:Math.sin((u-.7)/.3*Math.PI),y=-76*s*(1-fall*fall)-k*3*s;
  g.save();g.translate(0,y);g.scale(1+k*.08,1-k*.1);g.globalAlpha=Math.min(1,u*5);
  g.beginPath();g.moveTo(-w/2-3*s,-10*s);g.lineTo(w/2+3*s,-10*s);g.lineTo(w/2-1.5*s,6*s);g.lineTo(-w/2+1.5*s,6*s);g.closePath();g.fillStyle='#7a4a26';g.fill();
  g.beginPath();g.moveTo(-w/2-1.4*s,-8.6*s);g.lineTo(w/2+1.4*s,-8.6*s);g.lineTo(w/2-2.6*s,4.6*s);g.lineTo(-w/2+2.6*s,4.6*s);g.closePath();g.fillStyle='#d9a066';g.fill();
  g.fillStyle='#f0c592';rr(g,-w/2,-8.6*s,w,3*s,1.5*s);g.fill();g.fillStyle='rgba(122,74,38,.5)';dot(g,-w*.2,0,1.2*s);dot(g,w*.16,-2.5*s,1*s);dot(g,w*.05,2.4*s,.9*s);g.restore()}
 if(o.locked){const ly=Ht*.46,k=o.open||0;g.save();g.globalAlpha=1-k;g.translate(0,ly+k*k*90*s);g.rotate(k*1.2);
  g.fillStyle='rgba(16,20,58,.45)';rr(g,-w/2-5*s,-5.5*s,w+10*s,11*s,3*s);g.fill();g.fillStyle='#8792b8';rr(g,-w/2-4*s,-4.5*s,w+8*s,9*s,2.4*s);g.fill();g.fillStyle='#b9c2e0';rr(g,-w/2-4*s,-4.5*s,w+8*s,3*s,1.5*s);g.fill();
  g.strokeStyle='#2b1d3a';g.lineWidth=6*s;g.beginPath();g.arc(0,2*s,6.5*s,Math.PI,0);g.stroke();g.strokeStyle='#dfe5f5';g.lineWidth=3*s;g.beginPath();g.arc(0,2*s,6.5*s,Math.PI,0);g.stroke();
  g.fillStyle='#2b1d3a';rr(g,-11.5*s,1*s,23*s,20*s,5*s);g.fill();g.fillStyle='#ffc312';rr(g,-10*s,2.5*s,20*s,17*s,4*s);g.fill();g.fillStyle='#ffe07a';rr(g,-10*s,2.5*s,20*s,5*s,2.5*s);g.fill();
  label(g,String(o.need||''),0,11.6*s,13*s,'#2b1d3a','',0);g.restore()}
 g.restore()}
function stream(g,px,py,bx,sy,dir,c,wd,s,t){if(wd<=.2)return;const wx=Math.sin(t*23)*.7*s;g.lineCap='round';g.lineJoin='round';
 const path=o=>{g.beginPath();g.moveTo(px+o,py);g.quadraticCurveTo(bx+dir*2*s+o,py+1*s,bx+wx+o,py+24*s);g.lineTo(bx+wx*.5+o,sy)};
 path(0);g.strokeStyle=shade(c,-.25);g.lineWidth=wd+1.6*s;g.stroke();path(0);g.strokeStyle=c;g.lineWidth=wd;g.stroke();path(-wd*.22);g.strokeStyle=shade(c,.45);g.lineWidth=wd*.3;g.stroke()}
function star(g,x,y,r,rot,c){g.save();g.translate(x,y);g.rotate(rot);g.fillStyle=c;g.beginPath();for(let i=0;i<8;i++){const q=i%2?r*.3:r,a=i*Math.PI/4;g.lineTo(Math.cos(a)*q,Math.sin(a)*q)}g.closePath();g.fill();g.restore()}
function shelf(g,x0,x1,y,s){g.fillStyle='rgba(8,10,40,.3)';rr(g,x0-2,y+5,x1-x0+4,15*s,6);g.fill();g.fillStyle='#8a5632';rr(g,x0,y,x1-x0,14*s,6);g.fill();g.fillStyle='#c98f5a';rr(g,x0,y-1,x1-x0,9*s,5);g.fill();g.fillStyle='rgba(255,255,255,.3)';rr(g,x0+6,y+.5,x1-x0-12,2.2,1.1);g.fill()}
function wall(g,W,H){const s=g.createLinearGradient(0,0,0,H);s.addColorStop(0,'#4a55a0');s.addColorStop(1,'#272c5e');g.fillStyle=s;g.fillRect(0,0,W,H)}
function hand(g,x,y,press){g.save();g.translate(x+3,y+4+press*3);g.rotate(-.4);g.translate(0,17);g.scale(1.25-press*.1,1.25-press*.1);
 g.lineJoin='round';g.beginPath();g.moveTo(-3.6,0);g.lineTo(-3.6,-15);g.quadraticCurveTo(0,-19.5,3.6,-15);g.lineTo(3.6,-4);g.quadraticCurveTo(13.5,-5,13.5,3);g.lineTo(12.5,12);g.quadraticCurveTo(10,19.5,2,19.5);g.lineTo(-3,19.5);g.quadraticCurveTo(-10,17,-11.5,8);g.quadraticCurveTo(-12.5,1.5,-7,3.5);g.lineTo(-3.6,6.5);g.closePath();
 g.strokeStyle='#2b1d3a';g.lineWidth=3.2;g.stroke();g.fillStyle='#fff';g.fill();g.restore()}
let BG=null;
function bg(){return BG||(BG=sprite(LW,LH,0,0,g=>{wall(g,LW,LH);
 /* soft diamond tiling and a few out-of-focus lights */
 g.strokeStyle='rgba(255,255,255,.035)';g.lineWidth=2;for(let i=-LH;i<LW+LH;i+=44){g.beginPath();g.moveTo(i,0);g.lineTo(i+LH,LH);g.moveTo(i,0);g.lineTo(i-LH,LH);g.stroke()}
 for(const[x,y,r,a]of[[60,150,46,.05],[330,230,70,.045],[110,520,80,.04],[320,600,50,.05],[210,360,110,.03]]){const q=g.createRadialGradient(x,y,0,x,y,r);q.addColorStop(0,`rgba(160,200,255,${a*2})`);q.addColorStop(1,'rgba(160,200,255,0)');g.fillStyle=q;g.fillRect(x-r,y-r,r*2,r*2)}
 /* cream sign board behind the HUD, with a scalloped coral edge */
 g.fillStyle='rgba(8,10,40,.3)';g.fillRect(0,0,LW,64);g.fillStyle='#ff7d6b';for(let x=10;x<LW+10;x+=20)dot(g,x,55,10.5);g.fillStyle='#e9604f';for(let x=10;x<LW+10;x+=20){g.beginPath();g.arc(x,55,10.5,.15*Math.PI,.85*Math.PI);g.fill()}
 g.fillStyle='#fff3d6';g.fillRect(0,0,LW,55);g.fillStyle='#ffe3ad';g.fillRect(0,51,LW,4);
},2))}
const ICON={undo:'<path d="M9 6.5L4.5 11 9 15.5" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M5.5 11H14a5 5 0 0 1 0 10h-3.5" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/>',
 tube:'<path d="M8 4v12.5a4 4 0 0 0 8 0V4" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/><path d="M6.3 3.6h11.4" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><path d="M12 8.6v6M9 11.6h6" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"/>'};

const Game={
 _L:Lg,_solve:solve,_make:makeLevel,_cfg:cfgOf,_build:build,_rng:rng,_big:bigLevel,_BIG:BIG,
 bestLine(){let n=0;for(const key of['sortStars','sortStarsBig']){const m=store.get(key,{});for(const k in m)n+=m[k]}return n?'★ '+n:''},
 /* Big boards: Small/Big is picked on the menu; arcade rounds are always Small. Big keeps its own level and stars. */
 lvKey(){return AP.lvKey?AP.lvKey('sort'):'sortLevel'},
 begin(arc){this.arc=arc||null;this.big=!arc&&!!(AP.big&&AP.big());this.level=arc?Math.min(arc.level+1,7):store.get(this.lvKey(),1);this.seed=arc?1+Math.floor(Math.random()*1e6):0;this.setup()},
 setup(){
  const lv=this.big?bigLevel(this.level):makeLevel(this.level,this.seed);
  this.t=lv.t.slice();this.M={cap:lv.M.cap.slice(),lock:lv.M.lock.slice(),pre:lv.M.pre.slice()};this.sol=lv.sol;this.cap=lv.cap||(this.arc?Math.ceil(lv.sol*2.2)+2:0);this.nc=lv.nc;
  Object.assign(this,{srch:null,tm:0,over:false,winT:0,sel:null,moves:0,hist:[],an:[],sp:[],idle:0,stuck:0,dead:false,hint:null,dirty:true,shake:0,tapAt:.45,warned:false,tip:null,chips:[],q:[]});
  this.fx=new FX();this.fxS=new FX();this.uses={undo:lv.undo,tube:1};
  this.T=this.t.map((s,i)=>this.newTube(i,s,-.1-i*.045));
  this.layout(true);
  hud('Pour Decisions','','');
  dock([{id:'undo',label:'Undo',icon:ICON.undo,n:this.uses.undo,fn:()=>this.undo(),aria:'Take back the last pour'},{id:'tube',label:'Tube',icon:ICON.tube,n:1,fn:()=>this.addTube(),aria:'Add an empty tube'}]);
  if(!this.arc)this.tip={1:this.big?['Big board: some colours fill two tubes','Cork every tube with a single colour']:['Tap a tube, then tap where to pour it','Goal: each colour alone in its own tube'],2:['A pour only lands on its own colour','or in an empty tube'],4:['The short orange tube only holds 3:','park colours there, finish them elsewhere'],6:['Pours are now counted: see the top right'],8:['? layers show their colour once uncovered'],9:['The locked tube opens after you','sort the number of tubes on its padlock'],13:['Short orange tubes hold 3 and never cork.','Tall tubes hold 5 but still cork at 4 alike.']}[this.level]||null;
 },
 newTube(i,s,ap){return{i,cap:this.M.cap[i],lockN:this.M.lock[i],open:this.M.lock[i]?0:1,lift:0,wob:0,wig:0,corkT:-1,seen:Math.max(0,s.length-1),rev:0,ap,busy:0,x:0,y:0,hx:0,hy:0,row:0}},
 layout(snap){if(this.big)return this.layoutBig(snap);const T=this.T,n=T.length,rows=n<=5?1:2,r1=rows===1?n:Math.ceil(n/2);let mc=4;for(const tb of T)mc=Math.max(mc,tb.cap);
  const sp=Math.min(88,378/r1);let s=rows===1?clamp(sp/46,1,1.7):clamp(sp/46,1,1.32);s=Math.min(s,(rows===1?330:200)/(13+mc*26));
  const mh=(13+mc*26)*s,yB=rows===1?[410+mh/2]:[352,658];this.sp_=sp;this.rows=[];
  T.forEach((tb,k)=>{dims(tb,s);const r=k<r1?0:1,cnt=r?n-r1:r1,q=r?k-r1:k;tb.row=r;tb.hx=200+(q-(cnt-1)/2)*sp;tb.yB=yB[r];tb.hy=yB[r]-tb.Ht;if(snap||tb.fresh){tb.x=tb.hx;tb.y=tb.hy;tb.fresh=0}
   const R=this.rows[r]||(this.rows[r]={x0:1e9,x1:-1e9,y:yB[r],s});R.x0=Math.min(R.x0,tb.hx-sp/2-2);R.x1=Math.max(R.x1,tb.hx+sp/2+2)})},
 /* Big: three rows (four past 27 tubes) between the sign and the dock; every tube keeps a tap column of 37px or more */
 layoutBig(snap){const T=this.T,n=T.length,rows=n<=10?2:n<=27?3:4,per=Math.ceil(n/rows);let mc=4;for(const tb of T)mc=Math.max(mc,tb.cap);
  const top=150,bot=700,rh=(bot-top)/rows,sp=Math.min(88,378/per),s=Math.min(1.25,sp/44,(rh-24)/(51+mc*26));this.sp_=sp;this.rows=[];
  T.forEach((tb,k)=>{dims(tb,s);const r=Math.floor(k/per),cnt=Math.min(per,n-r*per),q=k-r*per,yB=top+rh*(r+1)-30;tb.row=r;tb.hx=200+(q-(cnt-1)/2)*sp;tb.yB=yB;tb.hy=yB-tb.Ht;if(snap||tb.fresh){tb.x=tb.hx;tb.y=tb.hy;tb.fresh=0}
   const R=this.rows[r]||(this.rows[r]={x0:1e9,x1:-1e9,y:yB,s});R.x0=Math.min(R.x0,tb.hx-sp/2-2);R.x1=Math.max(R.x1,tb.hx+sp/2+2)})},
 hit(p){let best=-1,bd=1e9;for(const tb of this.T){const dx=Math.abs(p.x-tb.x);if(dx>this.sp_/2+2||p.y<tb.y-34*tb.s||p.y>tb.yB+24)continue;if(dx<bd){bd=dx;best=tb.i}}return best},
 down(p){if(this.over||this.winT||this.tm<this.tapAt)return;
  for(const c of this.chips)if(Math.abs(p.x-c.x)<=c.w/2+4&&Math.abs(p.y-c.y)<=23){sfx.tap();c.fn();return}
  const i=this.hit(p);if(i<0){if(this.sel!=null){this.sel=null;S.set()}return}this.act(i)},
 /* a tap on tube i: lift it, set it down, or pour the lifted tube into it */
 act(i,rp){if(this.over||this.winT||(this.cap&&this.moves>=this.cap)){this.q=[];return}this.idle=0;const tb=this.T[i],t=this.t,dn=Lg.doneN(t);
  if(!rp&&(tb.busy||this.q.length)){if(this.q.length<4){this.q.push(i);tb.wob=Math.max(tb.wob,.4);S.lift()}return}if(tb.busy)return;
  const src=j=>t[j].length&&!Lg.complete(t[j])&&this.M.lock[j]<=dn;
  if(this.sel==null){if(src(i)){this.sel=i;S.lift()}else this.refuse(i,dn);return}
  if(this.sel===i){this.sel=null;S.set();tb.wob=Math.max(tb.wob,.5);return}
  const k=Lg.can(t,this.M,this.sel,i,dn);
  if(k){this.pour(this.sel,i,k);this.sel=null;return}
  if(src(i)){this.sel=i;S.lift()}else this.refuse(i,dn)},
 refuse(i,dn){const tb=this.T[i];tb.wig=1;sfx.nope();if(this.M.lock[i]>dn){const n=this.M.lock[i]-dn;toast(`Opens after ${n} more sorted ${n>1?'tubes':'tube'}`)}
  else if(this.sel!=null&&this.sel!==i){const a=this.t[this.sel],b=this.t[i];if(Lg.complete(b))toast('That tube is finished');else if(b.length>=tb.cap)toast(tb.cap<UNITS?'Full: this short tube only holds 3':'That tube is full');else if(b.length&&a.length&&b[b.length-1]!==a[a.length-1])toast('Only onto the same colour, or an empty tube')}},
 pour(i,j,k){const t=this.t,sb=t[i],db=t[j],A=this.T[i],B=this.T[j];
  this.hist.push({t:t.slice(),m:this.moves});if(this.hist.length>80)this.hist.shift();
  this.t=Lg.pour(t,i,j,k);this.moves++;A.busy=B.busy=1;this.dirty=true;
  const rev=this.t[i]!==sb.slice(0,sb.length-k);if(this.t[i].length)A.seen=Math.min(A.seen,this.t[i].length-1);else A.seen=0;
  let dir=A.hx<B.hx-1?1:A.hx>B.hx+1?-1:(B.hx<200?-1:1);const reach=A.Ht*.9;if(dir>0&&B.hx-reach<2)dir=-1;else if(dir<0&&B.hx+reach>LW-2)dir=1;
  this.an.push({i,j,k,c:sb.charCodeAt(sb.length-1)-64,sb,db,dir,ph:0,t:0,p:0,d0:.25,d1:.14+.17*k,d2:.23,lift:A.lift*LIFT*A.s,gl:0,n0:sb.length,n1:sb.length-k,rev})},
 undo(){if(this.winT||this.an.length||!this.hist.length||this.uses.undo<=0){sfx.nope();return}
  this.restore(this.hist.pop());dockSet('undo',--this.uses.undo);closeModal();sfx.whoosh()},
 /* dead end: go back to the last position that could still be finished, for the price of one undo */
 rewind(){if(this.winT||this.an.length||!this.hist.length||this.uses.undo<=0){sfx.nope();return}
  let n=0;while(this.hist.length){this.restore(this.hist.pop());n++;const r=solve(this.t,this.M,this.big?1500:4000);if(r.moves||r.cut)break}
  dockSet('undo',--this.uses.undo);sfx.whoosh();this.fx.text(LW/2,150,n>1?`Back ${n} pours`:'Back 1 pour','#ffd23f',20,1.1)},
 restore(h){
  for(let i=0;i<this.t.length;i++){let s=i<h.t.length?h.t[i]:'';const tb=this.T[i];
   /* layers that have been seen stay seen */
   if(s.length>tb.seen){let o=s.slice(0,tb.seen);for(let k=tb.seen;k<s.length;k++){const c=s.charCodeAt(k);o+=String.fromCharCode(c>80?c-HB:c)}s=o}
   if(s!==this.t[i])tb.wob=1;this.t[i]=s;if(!Lg.complete(s))tb.corkT=-1}
  const dn=Lg.doneN(this.t);for(const tb of this.T)if(tb.lockN>dn)tb.open=0;
  this.moves=h.m;this.over=false;this.stuck=0;this.sel=null;this.q=[];this.dirty=true;this.dead=false;this.idle=0},
 addTube(){if(this.winT||this.uses.tube<=0)return;this.uses.tube=0;dockSet('tube',0);closeModal();
  const i=this.t.length;this.t.push('');this.M.cap.push(4);this.M.lock.push(0);this.M.pre.push('4');const tb=this.newTube(i,'',0);tb.fresh=1;this.T.push(tb);this.layout(false);
  this.over=false;this.stuck=0;this.dirty=true;this.idle=0;sfx.go();this.fx.ring(tb.hx,tb.hy+tb.Ht/2,26,'#fff');this.fx.puff(tb.hx,tb.hy+tb.Ht/2,'rgba(255,255,255,.9)',12,60,6)},
 /* what tube i shows right now: layers as {v colour (0 = hidden), n height}, mid-pour heights included */
 vis(i){for(const a of this.an){
   if(a.i===i){if(a.ph===2)break;const sg=segs(a.sb);if(a.ph===1)sg[sg.length-1].n-=a.k*a.p;return sg}
   if(a.j===i&&a.ph<2){const sg=segs(a.db);if(a.ph===1){const q=sg[sg.length-1];if(q&&q.v===a.c)q.n+=a.k*a.p;else sg.push({v:a.c,n:a.k*a.p})}return sg}}
  return segs(this.t[i])},
 poured(a){const A=this.T[a.i],B=this.T[a.j];B.busy=0;if(a.rev)A.rev=1;
  if(Lg.complete(this.t[a.j])&&B.corkT<0)B.corkT=.001;
  const dn=Lg.doneN(this.t);for(const tb of this.T)if(tb.lockN&&tb.open===0&&tb.lockN<=dn){tb.open=.001;S.unlock();this.fx.burst(tb.x,tb.y+tb.Ht*.5,['#ffc312','#fff','#b9c2e0'],16,170);this.fx.text(tb.x,tb.y-14,'Unlocked!','#ffd23f',16)}},
 update(dt){
  this.tm+=dt;this.idle+=dt;if(this.shake>0)this.shake-=dt;const k12=1-Math.exp(-dt*13);
  for(const tb of this.T){if(tb.ap<1)tb.ap=Math.min(1,tb.ap+dt/.34);tb.x=lerp(tb.x,tb.hx,k12);tb.y=lerp(tb.y,tb.hy,k12);
   tb.lift=lerp(tb.lift,this.sel===tb.i?1:0,1-Math.exp(-dt*18));if(tb.wob>0)tb.wob=Math.max(0,tb.wob-dt*1.5);if(tb.wig>0)tb.wig=Math.max(0,tb.wig-dt*3);if(tb.rev>0)tb.rev=Math.max(0,tb.rev-dt*2.2);
   if(tb.open>0&&tb.open<1)tb.open=Math.min(1,tb.open+dt/.5);
   if(tb.corkT>=0&&tb.corkT<1){const o=tb.corkT;tb.corkT=Math.min(1,o+dt/.42);
    if(o<.7&&tb.corkT>=.7){S.cork();const c=LC[(this.t[tb.i].charCodeAt(0)-64)&15]||'#fff';this.fx.ring(tb.x,tb.y,16,'#fff',.45);this.fx.text(tb.x,tb.y-22*tb.s,'Sorted!','#fff',15);tb.wob=1;
     for(let n=0;n<14;n++){const an=rand(0,TAU),v=rand(40,150);this.sp.push({k:1,x:tb.x+rand(-8,8),y:tb.y+rand(-6,tb.Ht*.4),vx:Math.cos(an)*v,vy:Math.sin(an)*v-60,g:90,t:0,life:rand(.5,1),r:rand(3,7)*tb.s,c:n%3?'#fff':shade(c,.5),rot:rand(0,3)})}}}}
  while(this.q.length&&!this.T[this.q[0]].busy)this.act(this.q.shift(),1);
  const hurry=this.q.length?2.4:this.an.length>1?1.25:1;
  for(const a of this.an){a.t+=dt*hurry;const A=this.T[a.i],B=this.T[a.j];
   if(a.ph===0){if(a.t>=a.d0){a.ph=1;a.t=0;a.p=0}}
   else if(a.ph===1){a.p=clamp(a.t/a.d1,0,1);B.wob=1;a.gl-=dt;if(a.gl<=0&&dt>0){a.gl=.11;S.glug(a.db.length+a.k*a.p)}
    if(dt>0&&Math.random()<dt*34){const sy=B.y+B.Ht-(a.db.length+a.k*a.p)*B.ch;this.sp.push({k:0,x:B.x+rand(-5,5)*B.s,y:sy,vx:rand(-26,26),vy:rand(-80,-30),g:420,t:0,life:rand(.2,.36),r:rand(1.2,2.3)*B.s,c:shade(LC[a.c],.3)})}
    if(a.t>=a.d1){a.p=1;a.ph=2;a.t=0;this.poured(a)}}
   else if(a.t>=a.d2){a.dead=1;A.busy=0;A.lift=0;A.wob=Math.max(A.wob,.7);if(Lg.complete(this.t[a.i])&&A.corkT<0)A.corkT=.001}}
  if(this.an.length)this.an=this.an.filter(a=>!a.dead);
  for(const p of this.sp){p.t+=dt;p.vy+=p.g*dt;p.x+=p.vx*dt;p.y+=p.vy*dt}if(this.sp.length)this.sp=this.sp.filter(p=>p.t<p.life);
  this.fx.update(dt);this.fxS.update(dt);
  const dn=Lg.doneN(this.t),left=this.cap?this.cap-this.moves:0;
  setSub(this.arc?`${dn}/${this.nc} sorted`:`Level ${this.level} · ${dn}/${this.nc} sorted`);setPill(this.cap?`${Math.max(0,left)} ${left===1?'pour':'pours'}`:'',this.cap&&left<=3);
  if(this.over)return;
  const busy=this.an.length>0||this.T.some(tb=>tb.corkT>=0&&tb.corkT<1);
  if(this.winT||(!busy&&Lg.won(this.t))){if(!this.winT){sfx.win();this.fxS.confetti();this.sel=null}this.winT+=dt;if(this.winT>1.6)this.win();return}
  if(busy){this.stuck=0;return}
  if(this.dirty&&this.big){this.dirty=false;this.srch=search(this.t,this.M,4000);this.hint=null;this.dead=false}
  if(this.srch){const r=this.srch.step(5);if(r){this.srch=null;this.hint=r.moves&&r.moves.length?r.moves[0]:null;this.dead=!r.moves&&!r.cut}}
  if(this.dirty){this.dirty=false;const r=solve(this.t,this.M,4000);this.hint=r.moves&&r.moves.length?r.moves[0]:null;this.dead=!r.moves&&!r.cut}
  if(this.cap&&this.moves>=this.cap){this.stuck+=dt;if(this.stuck>.35)this.lose('pours');return}
  if(!Lg.moves(this.t,this.M,false).length){this.stuck+=dt;if(this.stuck>.5)this.lose('stuck')}else this.stuck=0},
 lose(why){this.over=true;this.sel=null;sfx.lose();this.shake=.4;const b=[];
  if(why==='stuck'){if(this.uses.tube>0)b.push({t:'Add an empty tube',p:1,f:()=>this.addTube()});if(this.uses.undo>0&&this.hist.length)b.push({t:'Rewind to before the mistake',p:!b.length,f:()=>this.rewind()})}
  if(this.arc){if(!b.length){AP.arcade.end(false);return}b.push({t:'Give up this round',f:()=>AP.arcade.end(false)})}
  else b.push({t:'Try again',p:!b.length,f:()=>this.setup()},{t:'Menu',f:()=>location.hash=''});
  modal(why==='stuck'?{title:'Nothing left to pour',text:'No tube can be poured anywhere: every top colour is blocked.',btns:b}:{title:'Out of pours',text:`The ${this.cap} pours ran out with ${this.nc-Lg.doneN(this.t)} ${this.big?(this.nc-Lg.doneN(this.t)===1?'tube':'tubes'):(this.nc-Lg.doneN(this.t)===1?'colour':'colours')} still mixed. It can be done in ${this.sol}.`,btns:b})},
 win(){this.over=true;const m=this.moves,s=this.sol,st=m<=s+1+Math.floor(s*.1)?3:m<=Math.ceil(s*1.4)+2?2:1;
  if(this.arc){AP.arcade.end(true,80+st*40);return}
  const sk=this.big?'sortStarsBig':'sortStars',M=store.get(sk,{});M[this.level]=Math.max(st,M[this.level]||0);store.set(sk,M);
  this.level++;store.set(this.lvKey(),this.level);
  modal({title:'All sorted!',stars:st,text:`${this.nc} ${this.big?'tubes':'colours'} sorted in ${m} pours. ${m<=s?'That matches the best route we know.':'Our best route takes '+s+'.'}`,btns:[{t:'Next level',p:1,f:()=>this.setup()},{t:'Menu',f:()=>location.hash=''}]})},
 draw(g){
  const t=this.tm;blit(g,bg(),0,0);
  g.save();if(this.shake>0)g.translate(Math.sin(t*70)*this.shake*8,0);
  for(const R of this.rows)if(R)shelf(g,R.x0,R.x1,R.y+2,R.s);
  for(const tb of this.T)if(tb.cap!==UNITS&&tb.ap>.5){const ty=tb.yB+2+14*tb.s+12,sh=tb.cap<UNITS;const lw=Math.min(46,this.sp_-3);g.fillStyle='rgba(8,10,40,.35)';rr(g,tb.x-lw/2,ty-8,lw,19,9.5);g.fill();g.fillStyle=sh?'#ffd08a':'#cfe6ff';rr(g,tb.x-lw/2,ty-9.5,lw,19,9.5);g.fill();label(g,'max '+tb.cap,tb.x,ty+.5,lw<46?11:12.5,'#2b1d3a','',0)}
  const dn=Lg.doneN(this.t),src=new Set(this.an.map(a=>a.i));
  for(const tb of this.T){const u=tb.ap;if(u<=0)continue;
   g.fillStyle='rgba(8,10,40,.28)';ell(g,tb.x,tb.yB+3,tb.w*.62*Math.min(1,u),3.2*tb.s);
   if(src.has(tb.i))continue;
   const e=u>=1?1:eob(u),wx=tb.wig>0?Math.sin(tb.wig*24)*tb.wig*4:0,sel=this.sel===tb.i;
   const locked=tb.lockN>0&&tb.open<1;
   g.globalAlpha=Math.min(1,u*2.5);
   drawTube(g,tb,this.vis(tb.i),tb.x+wx,tb.y-tb.lift*LIFT*tb.s+(sel?Math.sin(t*5)*1.5:0)-(1-e)*40,0,0,{t,glow:sel,locked,open:tb.open,need:Math.max(1,tb.lockN-dn),cork:tb.corkT,flash:tb.rev});
   g.globalAlpha=1;
   if(tb.corkT>=1){const q=(t*.5+tb.i*.23)%1;if(q<.25){const k=Math.sin(q/.25*Math.PI);star(g,tb.x+tb.w*.22,tb.y+tb.Ht*(.25+((tb.i*37)%5)*.1),4.5*tb.s*k,t*2,'rgba(255,255,255,.95)')}}}
  for(const a of this.an){const A=this.T[a.i],B=this.T[a.j],e=a.ph===0?smooth(clamp(a.t/a.d0,0,1)):a.ph===1?a.p:smooth(clamp(a.t/a.d2,0,1)),[px,py,ang]=pose(A,B,a.dir,a.ph,e,a.n0,a.n1,a.lift);
   if(a.ph===1){const sy=B.y+B.Ht-(a.db.length+a.k*a.p)*B.ch,f=Math.min(1,a.t/.07,(a.d1-a.t)/.07),hy=a.t<.09?lerp(py+10*A.s,sy,a.t/.09):sy;stream(g,px,py,B.x,hy,a.dir,LC[a.c],5.2*A.s*clamp(f,0,1),A.s,t)}
   drawTube(g,A,this.vis(a.i),px,py,ang,a.dir*A.w/2,{t,flash:A.rev})}
  for(const p of this.sp){const u=p.t/p.life;if(p.k){const k=Math.sin(Math.min(1,u*1.2)*Math.PI);star(g,p.x,p.y,p.r*k,p.rot+p.t*4,p.c)}else{g.globalAlpha=1-u;g.fillStyle=p.c;dot(g,p.x,p.y,p.r);g.globalAlpha=1}}
  this.fx.draw(g);
  /* first levels: a hand shows a pour that works */
  if(!this.arc&&this.level<=2&&this.hint&&!this.an.length&&!this.over&&!this.winT&&this.tm>this.tapAt&&(this.sel!=null||this.idle>(this.level===1?1.3:7))){
   const i=this.sel==null?this.hint[0]:this.sel===this.hint[0]?this.hint[1]:-1;if(i>=0){const tb=this.T[i];hand(g,tb.x,tb.y+tb.Ht*.55-(this.sel===i?LIFT*tb.s:0),Math.max(0,Math.sin(t*5)))}}
  this.chips=[];
  if(this.dead&&!this.over&&!this.winT&&!this.an.length){
   const cs=[];if(this.uses.undo>0&&this.hist.length)cs.push({t:'Rewind',w:104,p:1,fn:()=>this.rewind()});if(this.uses.tube>0)cs.push({t:'+ Tube',w:92,p:!cs.length,fn:()=>this.addTube()});
   cs.push(this.arc?{t:'Give up',w:98,fn:()=>{this.over=true;AP.arcade.end(false)}}:{t:'Restart',w:98,p:!cs.length,fn:()=>this.setup()});
   g.fillStyle='rgba(22,16,48,.9)';rr(g,8,68,LW-16,70,16);g.fill();g.strokeStyle='#ff6b81';g.lineWidth=2;rr(g,8,68,LW-16,70,16);g.stroke();
   label(g,"Dead end: this can't be finished from here",LW/2,83,14,'#fff','',0);
   let tw=-10;for(const c of cs)tw+=c.w+10;let x=LW/2-tw/2;
   for(const c of cs){c.x=x+c.w/2;c.y=114;x+=c.w+10;const pu=c.p?1+.03*Math.sin(t*5):1;g.save();g.translate(c.x,c.y);g.scale(pu,pu);g.fillStyle='rgba(0,0,0,.35)';rr(g,-c.w/2,-15,c.w,36,12);g.fill();g.fillStyle=c.p?'#ff4f6d':'#efe7d3';rr(g,-c.w/2,-18,c.w,36,12);g.fill();label(g,c.t,0,.5,16,c.p?'#fff':'#2b1d3a','',0);g.restore()}
   this.chips=cs}
  else if(this.tip&&!this.over&&!this.winT){const a=clamp(Math.min((t-.9)*3,(this.moves>=3?0:11-t)*1.5),0,1);if(a>0){const L=this.tip,h=L.length*19+12;g.globalAlpha=a;g.fillStyle='rgba(22,16,48,.82)';rr(g,14,70,LW-28,h,14);g.fill();L.forEach((ln,k)=>label(g,ln,LW/2,86+k*19,14.5,k?'#ffe6a8':'#fff','',0));g.globalAlpha=1}}
  g.restore();
  this.fxS.draw(g);
  if(t<1.4){const a=clamp((1.4-t)*2.5,0,1),s=1+Math.max(0,.25-t)*2.4;g.globalAlpha=a;g.save();g.translate(LW/2,rowsMid(this));g.scale(s,s);label(g,this.arc?'Sort them all!':'Level '+this.level,0,0,this.arc?38:46,'#fff','#2b1d3a',9);g.restore();g.globalAlpha=1}
  if(this.winT>0){const u=clamp(this.winT/.35,0,1),s=.5+smooth(u)*.5+Math.max(0,.2-Math.abs(this.winT-.35))*.8;g.globalAlpha=u;g.save();g.translate(LW/2,rowsMid(this));g.scale(s,s);label(g,'All sorted!',0,0,40,'#ffd23f','#2b1d3a',8);g.restore();g.globalAlpha=1}
 },
 /* animated card picture for the menu (320x180): one tube pours its top two layers and the other gets corked */
 art(g,t){
  const A=this.A||(this.A=(()=>{const mk=(i,x,cap)=>{const tb=dims({i,cap,wob:0},.92);tb.x=x;tb.y=152-tb.Ht;return tb};return[mk(0,52,4),mk(1,122,4),mk(2,222,4),mk(3,282,5)]})());
  wall(g,320,180);g.fillStyle='rgba(160,200,255,.06)';dot(g,70,50,60);dot(g,250,90,80);
  shelf(g,14,306,154,.9);
  const T=4.2,u=(t%T)/T,[a0,a1,a2,a3]=A,sg=(...a)=>a.map(([v,n])=>({v,n}));
  let p=0,ph=-1,e=0;if(u<.1){ph=0;e=smooth(u/.1)}else if(u<.42){ph=1;e=p=(u-.1)/.32}else if(u<.52){ph=2;e=smooth((u-.42)/.1);p=1}else p=1;
  if(u>.93)p=0; /* quiet reset */
  a1.wob=ph===1?1:Math.max(0,1-(u-.42)*5);a2.wob=ph===2||u>.52?Math.max(0,1-(u-.52)*5):0;
  for(const tb of A)if(tb!==a2||ph<0){g.fillStyle='rgba(8,10,40,.28)';ell(g,tb.x,155,tb.w*.6,3)}
  drawTube(g,a0,sg([4,1],[2,2]),a0.x,a0.y,0,0,{t});
  drawTube(g,a1,sg([1,2+2*p]),a1.x,a1.y,0,0,{t,cork:u>.52&&u<=.93?Math.min(1,(u-.52)/.1):0});
  drawTube(g,a3,sg([4,2],[3,1],[2,1]),a3.x,a3.y,0,0,{t});
  if(u>.59&&u<.8){const k=(u-.59)/.21;for(let i=0;i<6;i++){const an=i*1.05+.4,d=12+k*34;star(g,a1.x+Math.cos(an)*d,a1.y+10+Math.sin(an)*d*.8,6*Math.sin(k*Math.PI),t*3+i,'#fff')}}
  if(ph<0)drawTube(g,a2,sg([2,1],[3,1],[1,2-2*p]),a2.x,a2.y,0,0,{t});
  else{const[px,py,ang]=pose(a2,a1,-1,ph,e,4,2,0);
   if(ph===1){const f=clamp(Math.min(e/.12,(1-e)/.12),0,1);stream(g,px,py,a1.x,a1.y+a1.Ht-(2+2*p)*a1.ch,-1,LC[1],4.6*f,.92,t)}
   drawTube(g,a2,sg([2,1],[3,1],[1,2-2*p]),px,py,ang,-a2.w/2,{t})}
 }
};
function rowsMid(G){const R=G.rows.filter(Boolean);return R.length>1?R.reduce((a,r)=>a+r.y,0)/R.length-60:300}
AP.register('sort',Game,{big:true,title:'Pour Decisions',blurb:"Glass tubes of layered colour. Tap one to lift it, tap another to pour: the top colour only goes onto its own kind or into an empty tube. Get every colour alone in a tube and it's corked. Later: hidden layers, locked tubes and a pour limit."});
})();
