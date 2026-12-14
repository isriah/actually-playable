'use strict';
/* PIN DROP: a stone tower cut in half. Sliding pins hold back treasure, water, lava, gas, boulders and monsters.
   Pull them in the right order so the treasure and the little miner meet. The logic is a small graph of chambers
   joined through pins, resolved with discrete rules; everything on screen is animation laid over those rules. */
(()=>{
const AP=window.AP;
const{LW,LH,TAU,COL,rnd,rand,clamp,lerp,smooth,store,shade,rr,dot,ell,label,sprite,sfx,FX,modal,hud,setSub,setPill,dock}=AP;

/* ================= logic (no drawing; also driven headless by the tests) ================= */
const YT=148,RX0=30,RX1=370,WT=12,FT=8;
/* board size: Small is the original 12-unit tower; Big is a taller 16-unit tower in smaller units with up to four
   columns, so more chambers and pins fit on the same screen. Everything that depends on the size reads these. */
let U=44,NU=12,AS=1.25,CSZ=1.2,LQ=1,CSP=13.6,BIG_=false;
function layout(b){BIG_=!!b;U=b?34:44;NU=b?16:12;AS=b?1:1.25;CSZ=b?1:1.2;LQ=b?.8:1;CSP=b?11:13.6}
const GD=['w','l','gold','rock','stone','hero','mon'],GS=['w','l','gold','rock','stone'];
const EMPTY=()=>({hero:0,gold:0,w:0,l:0,gas:0,mon:0,rock:0,stone:0});
function rng(seed){let a=seed>>>0;return()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}

/* Pull pin pi. Returns the new state, the list of animation steps (each with a snapshot of every chamber after it)
   and end = null | {win:true} | {win:false,why,ch}.
   Rules, in order, repeated until nothing changes:
   1 one pass of movement: through a pulled floor pin everything drops; through a pulled wall pin liquids, treasure,
     boulders and rubble spill down to the lower side; gas floats up through any pulled pin.
   2 a boulder that just landed squashes a monster or the hero; water + lava -> stone; lava melts treasure; lava
     or gas kills the hero and monsters; a monster kills the hero; hero + treasure wins.
   3 gas in a chamber with a roof grate escapes.   (1-3 repeat while anything moved)
   4 a monster walks one chamber towards the hero.   5 the hero walks one chamber towards the treasure if safe. */
function pull(lv,s0,pi){
 const c=s0.c.map(o=>({...o})),out=s0.out.slice();out[pi]=1;
 const steps=[],snap=()=>c.map(o=>({...o})),n=c.length;
 const open=lv.pins.filter((p,i)=>out[i]).sort((p,q)=>(p.t==='drop'?0:1)-(q.t==='drop'?0:1));
 const hasDrop=i=>open.some(p=>p.t==='drop'&&p.a===i);
 const nbrs=i=>{const r=[];for(const p of open)if(p.t==='side'){if(p.a===i)r.push([p.b,p]);if(p.b===i&&p.step===1)r.push([p.a,p])}return r};
 const bfs=(from,goal,ok)=>{const prev=new Map([[from,null]]),q=[from];while(q.length){const x=q.shift();
   if(x===goal){let cur=x,st=null;while(prev.get(cur)){st=[cur,prev.get(cur)[1]];cur=prev.get(cur)[0]}return st}
   for(const[y,p]of nbrs(x))if(!prev.has(y)&&(!ok||ok(y))){prev.set(y,[x,p]);q.push(y)}}return null};
 let end=null,guard=0;
 while(!end&&guard++<80){
  const pre=snap(),mv=[],took={},rockNew=[],walkNew=[];
  for(const p of open){
   for(const k of(p.t==='drop'?GD:GS)){const q=pre[p.a][k];if(q&&!took[p.a+k]){took[p.a+k]=1;c[p.a][k]-=q;c[p.b][k]+=q;mv.push({k,from:p.a,to:p.b,pin:p.i,n:q});
    if(k==='rock')rockNew[p.b]=1;if(k==='hero'||k==='mon')walkNew[p.b]=1}}
   if(pre[p.b].gas&&!took[p.b+'gas']){took[p.b+'gas']=1;c[p.b].gas=0;mv.push({k:'gas',from:p.b,to:p.a,pin:p.i,n:1})}}
  for(const m of mv)if(m.k==='gas')c[m.to].gas=1;
  if(mv.length)steps.push({moves:mv,c:snap()});
  const fx=[];
  /* nobody slips past rising gas: whoever drops or walks through the opening it is coming up through breathes it */
  for(const m of mv)if(m.k==='gas')for(const q of mv)if((q.k==='hero'||q.k==='mon')&&q.from===m.to&&q.to===m.from){if(q.k==='mon'){c[q.to].mon=0;fx.push({t:'die',ch:q.to,by:'gas'})}else end={win:false,why:'gas',ch:q.to}}
  for(let i=0;i<n&&!end;i++)if(rockNew[i]&&!walkNew[i]){if(c[i].mon){c[i].mon=0;fx.push({t:'die',ch:i,by:'rock'})}if(c[i].hero)end={win:false,why:'rock',ch:i}}
  for(let i=0;i<n;i++){const k=Math.min(c[i].w,c[i].l);if(k){c[i].w-=k;c[i].l-=k;c[i].stone+=k;fx.push({t:'steam',ch:i})}}
  for(let i=0;i<n&&!end;i++){const h=c[i];
   if(h.l&&h.gold){end={win:false,why:'melt',ch:i};break}
   if(h.hero&&h.l){end={win:false,why:'lava',ch:i};break}
   if(h.hero&&h.gas){end={win:false,why:'gas',ch:i};break}
   if(h.mon&&(h.gas||h.l)){h.mon=0;fx.push({t:'die',ch:i,by:h.l?'lava':'gas'})}
   if(h.hero&&h.mon){end={win:false,why:'mon',ch:i};break}}
  if(!end)for(let i=0;i<n;i++)if(c[i].hero&&c[i].gold)end={win:true,ch:i};
  if(fx.length||end)steps.push({fx,c:snap(),end});
  if(end)break;
  const v=[];for(let i=0;i<n;i++)if(c[i].gas&&lv.ch[i].vent){c[i].gas=0;v.push(i)}
  if(v.length)steps.push({vent:v,c:snap()});
  if(mv.length)continue;
  const hi=c.findIndex(h=>h.hero),gi=c.findIndex(h=>h.gold);
  const mm=[];for(let i=0;i<n;i++)if(c[i].mon&&i!==hi){const s=bfs(i,hi);if(s)mm.push({k:'mon',from:i,to:s[0],pin:s[1].i,n:c[i].mon,walk:1})}
  if(mm.length){for(const m of mm)c[m.from].mon-=m.n;for(const m of mm)c[m.to].mon+=m.n;steps.push({moves:mm,c:snap()});continue}
  if(gi>=0&&hi>=0){const safe=j=>!c[j].l&&!c[j].gas&&!c[j].mon&&!hasDrop(j),s=bfs(hi,gi,safe);
   if(s){c[hi].hero=0;c[s[0]].hero=1;steps.push({moves:[{k:'hero',from:hi,to:s[0],pin:s[1].i,n:1,walk:1}],c:snap()});continue}}
  break}
 return{st:{c,out},steps,end}}
const avail=(lv,st)=>lv.pins.filter((p,i)=>!st.out[i]&&(p.lock<0||st.out[p.lock])).map(p=>p.i);
/* brute force over every pull order (memoised on the full state): can it still be won, the shortest win,
   the first pin of that win, and pw = chance that pulling at random wins */
function analyse(lv,st,memo){memo=memo||new Map();
 const rec=st=>{const key=st.out.join('')+'|'+st.c.map(h=>''+h.hero+h.gold+h.w+h.l+h.gas+h.mon+h.rock+h.stone).join(',');let r=memo.get(key);if(r)return r;
  r={win:false,pw:0,len:1e9,best:-1};const av=avail(lv,st);
  for(const i of av){const q=pull(lv,st,i);let w,l;if(q.end){w=q.end.win?1:0;l=q.end.win?1:1e9}else{const s=rec(q.st);w=s.pw;l=1+s.len}
   r.pw+=w/av.length;if(l<r.len){r.len=l;r.best=i}}
  r.win=r.len<1e9;memo.set(key,r);return r};
 return rec(st)}

/* every way the rest of the level can still end from here: a set of 'win', 'stuck' and the loss reasons */
function fates(lv,st,until){const seen=new Set(),out=new Set();let n=0;
 const rec=st=>{if(until&&!(++n&31)&&now()>until)throw 0;const key=st.out.join('')+'|'+st.c.map(h=>''+h.hero+h.gold+h.w+h.l+h.gas+h.mon+h.rock+h.stone).join(',');if(seen.has(key))return;seen.add(key);
  const av=avail(lv,st);if(!av.length){out.add('stuck');return}
  for(const i of av){const q=pull(lv,st,i);if(q.end)out.add(q.end.win?'win':q.end.why);else rec(q.st)}};
 try{rec(st)}catch(e){if(e!==0)throw e;return new Set()}return out}
/* Big boards are too wide to search completely between two pulls, so there the question "can it still be won?" is a
   depth-first hunt for any win that remembers dead positions and gives up at a time limit: true = a win exists or
   null = out of time: the game carries on searching a few milliseconds a frame (dead positions found so far are kept)
   and shows the dead-end banner once it is sure; true = a win exists; false = proven lost */
const now=()=>typeof performance!=='undefined'?performance.now():Date.now();
const skey=st=>st.out.join('')+'|'+st.c.map(h=>''+h.hero+h.gold+h.w+h.l+h.gas+h.mon+h.rock+h.stone).join(',');
function canWin(lv,st,dead,ms){const until=now()+ms;let n=0;
 const rec=st=>{const k=skey(st);if(dead.has(k))return false;
  for(const i of avail(lv,st)){if(!(++n&31)&&now()>until)throw 0;const q=pull(lv,st,i);if(q.end){if(q.end.win)return true;continue}if(rec(q.st))return true}
  dead.add(k);return false};
 try{return rec(st)}catch(e){if(e!==0)throw e;return null}}

/* chamber rectangles and pin geometry; false if two pin handles would collide */
function geo(lv){const nC=lv.nC,cw=(RX1-RX0-WT*(nC+1))/nC;lv.cw=cw;
 for(const h of lv.ch){h.x0=RX0+WT+h.col*(cw+WT);h.x1=h.x0+cw;h.cx=(h.x0+h.x1)/2;h.y0=YT+h.top*U+FT/2;h.y1=YT+h.bot*U-FT/2}
 const side=lv.pins.filter(p=>p.t==='side'),hs=[];
 for(const p of side){const A=lv.ch[p.a],B=lv.ch[p.b],L=A.col<B.col?A:B;p.wx=L.x1+WT/2;p.sg=B.col>A.col?1:-1;p.oy1=A.y1;p.oy0=YT+(A.bot-1.25)*U+3;
  Object.assign(p,{hx:p.wx,hy:p.oy0-14,x1:p.wx,y1:p.oy0-5,x2:p.wx,y2:p.oy1+5,dx:0,dy:-1});
  if(side.some(q=>q!==p&&q.wx===p.wx&&q.oy0!==undefined&&p.hy>q.oy0-24&&p.hy<q.oy1+14))return false;hs.push(p)}
 for(const p of side)if(side.some(q=>q!==p&&q.wx===p.wx&&p.hy>q.oy0-24&&p.hy<q.oy1+14))return false;
 for(const p of lv.pins)if(p.t==='drop'){const A=lv.ch[p.a],gw=cw*.56,y=YT+A.bot*U;p.gx0=A.cx-gw/2;p.gx1=A.cx+gw/2;p.y=y;
  const ord=A.col===0?[-1]:A.col===nC-1?[1]:lv.mirror?[1,-1]:[-1,1];let ok=false;
  for(const s of ord){const hx=s<0?A.x0-WT/2:A.x1+WT/2;
   if(side.some(q=>Math.abs(q.wx-hx)<1&&y>q.oy0-28&&y<q.oy1+14))continue;if(hs.some(q=>Math.hypot(q.hx-hx,q.hy-y)<25))continue;
   Object.assign(p,{hx,hy:y,x1:hx,y1:y,x2:s<0?p.gx1+7:p.gx0-7,y2:y,dx:s,dy:0});hs.push(p);ok=true;break}
  if(!ok)return false}
 return true}

/* difficulty dials per level: pins, shortest winning order, how likely random pulling is to win, and the cast */
function params(L){const i=clamp(L,1,20)-1;
 const need=[['w'],['l','w'],['l','w'],['mon','l'],['l','w','mon'],['gas','mon'],['gas','l','w'],['gas','mon'],['l','mon','w'],['l','w'],
  ['gas','mon'],['rock','mon'],['rock','l'],['l','gas'],['mon','rock'],['gas','l','w'],['mon','l'],['rock','gas'],['l','mon','w'],['l','gas','mon']][i];
 const pool=i<3?['w']:i<5?['w','l']:i<8?['w','l','mon']:i<11?['w','l','mon','gas']:['w','l','mon','gas','rock','w','l'];
 const pins=[2,3,3,4,4,5,5,6,6,6,7,7,7,7,8,8,8,8,9,9][i];
 return{L:i+1,pins,len:[1,2,3,3,3,3,4,4,4,4,5,5,5,5,6,6,6,6,7,7][i],
  pw:[1,.8,.5,.45,.4,.33,.28,.24,.2,.17,.15,.13,.11,.095,.08,.07,.06,.05,.04,.033][i],
  cols:i<7?2:i>9||i%2?3:2,nCh:i===0?3:pins+1,need,pool,vent:[7,13,15,17].includes(i),lock:i>=9&&i%2===1&&i!==13&&i!==17||i===18,
  hmin:i<7?3:2,hmax:i<4?6:5}}
/* Big: the same level's dials on a bigger tower: about 1.5x the pins and chambers (four columns from level 5), two
   or three more pulls in the shortest win, the cast doubled, Pip and the treasure placed far apart. The odds of
   winning by pulling at random are matched per pull (small pw raised to len_big/len_small), so each decision is as
   hard as in Small and there are more of them */
function paramsBig(L){const P=params(L),i=P.L-1;
 const pins=[5,5,6,6,7,8,8,9,9,9,10,10,10,10,11,11,11,11,12,12][i],len=[2,3,4,4,5,5,5,6,6,6,7,7,7,7,7,8,8,8,8,8][i];
 return Object.assign({},P,{pins,len,pw:Math.pow(P.pw,len/P.len),cols:i<4?3:4,nLo:pins-2,nHi:pins+2,need:P.need.concat(P.need),cap:3,far:2,
  hmin:i<1?4:i<8?3:2,hmax:i<1?8:i<4?7:6})}
function gen(seed,P){const R=rng(seed),ri=(a,b)=>a+Math.floor(R()*(b-a+1)),sh=a=>{for(let i=a.length-1;i>0;i--){const j=ri(0,i);[a[i],a[j]]=[a[j],a[i]]}return a};
 const ch=[];
 for(let col=0;col<P.cols;col++){let y=ri(0,3),e=NU-ri(0,2);while(e-y>=P.hmin){let h=ri(P.hmin,P.hmax);if(e-y-h<P.hmin)h=e-y;if(h>P.hmax+2)return null;ch.push({col,top:y,bot:y+h,vent:0,c:EMPTY()});y+=h}}
 if(P.nLo?ch.length<P.nLo||ch.length>P.nHi:ch.length!==P.nCh&&ch.length!==P.nCh+(P.L>8?1:0))return null;
 const cand=[];
 ch.forEach((A,a)=>ch.forEach((B,b)=>{if(a===b)return;
  if(A.col===B.col&&A.bot===B.top)cand.push({t:'drop',a,b,step:0});
  if(Math.abs(A.col-B.col)===1&&B.top<=A.bot-2&&B.bot>=A.bot+1)cand.push({t:'side',a,b,step:B.bot-A.bot})}));
 sh(cand);const pins=[];
 for(const q of cand){if(pins.length>=P.pins)break;if(pins.some(p=>(p.a===q.a&&p.b===q.b)||(p.a===q.b&&p.b===q.a)))continue;
  if(q.t==='side'&&q.step>1&&R()<.45)continue;pins.push(q)}
 if(pins.length<P.pins)return null;
 pins.forEach((p,i)=>{p.i=i;p.lock=-1});
 if(ch.some((_,i)=>!pins.some(p=>p.a===i||p.b===i)))return null;
 const items=P.need.slice(),empt=ri(0,ch.length>5?2:1);
 while(items.length<ch.length-2-empt&&P.pool.length)items.push(P.pool[ri(0,P.pool.length-1)]);
 if(items.length>ch.length-2)return null;
 const cap=P.cap||2;if(items.filter(k=>k==='gas').length>cap||items.filter(k=>k==='rock').length>cap||items.filter(k=>k==='mon').length>cap)return null;
 const ord=sh(ch.map((_,i)=>i));
 /* Big: Pip and the treasure start far apart through the pins, so the way between them is long */
 if(P.far){const n=ch.length,walk=(s,hero)=>{const d=ch.map(()=>1e9),q=[s];d[s]=0;while(q.length){const x=q.shift();
   for(const p of pins){const y=p.a===x?p.b:hero&&p.t==='side'&&p.step===1&&p.b===x?p.a:-1;if(y>=0&&d[y]>d[x]+1){d[y]=d[x]+1;q.push(y)}}}return d};
  /* treasure only ever moves down a pin, Pip can also walk back across a level opening: the meeting distance is the
     fewest pins between them through any chamber both can reach */
  const DH=ch.map((_,i)=>walk(i,1)),DG=ch.map((_,i)=>walk(i,0)),M=[];let mx=0;
  for(let x=0;x<n;x++)for(let y=0;y<n;y++)if(x!==y){let m=1e9;for(let k=0;k<n;k++)m=Math.min(m,DH[x][k]+DG[y][k]);if(m<1e9){M.push([x,y,m]);mx=Math.max(mx,m)}}
  const pr=M.filter(q=>q[2]>=mx-P.far+1);if(!pr.length)return null;
  const[hx,gx]=pr[ri(0,pr.length-1)];ord.splice(ord.indexOf(hx),1);ord.splice(ord.indexOf(gx),1);ord.unshift(hx,gx)}
 ch[ord[0]].c.hero=1;ch[ord[1]].c.gold=1;items.forEach((k,j)=>ch[ord[j+2]].c[k]=1);
 if(P.vent){const v=ord.slice(2+items.length).filter(i=>!ch.some(o=>o.col===ch[i].col&&o.bot===ch[i].top));if(!v.length)return null;ch[v[0]].vent=1}
 if(P.lock){const a=ri(0,pins.length-1);let b=ri(0,pins.length-2);if(b>=a)b++;pins[a].lock=b}
 const lv={nC:P.cols,ch,pins,mirror:false};if(!geo(lv))return null;return lv}
/* seeds found offline by searching gen() with the solver for each level's dials (see params) */
const SEEDS=[1831498,11043504,3459311,909268416,318164789,3011165,863051840,541756462,77554810,37771963,2114947361,421008467,187297229,454882448,162348878,343387,2473672771,641130326,976478428,2128592190];
/* Big levels found offline the same way, with paramsBig: [seed, fewest pulls]. Their search used a breadth-first
   shortest win and 2000 random playouts for the odds instead of the full solver (see paramsBig) */
const BIG=[[1470166734,2],[4088861782,3],[1905105746,4],[1872850896,4],[828251125,5],[409699319,5],[3632554671,5],[2930823822,6],[2448954433,6],[3319756375,6],[1677484946,7],[4196817606,7],[4262923056,7],[1904496051,7],[3387462817,7],[333325754,8],[3621516714,8],[464769388,8],[1252078752,8],[3798634559,9]];
function build(L,mirror){const k=L<=20?L:11+(L-21)%10,lv=BIG_?gen(BIG[k-1][0],paramsBig(k)):gen(SEEDS[k-1],params(k));
 if(mirror){lv.mirror=true;for(const h of lv.ch)h.col=lv.nC-1-h.col;if(!geo(lv)){lv.mirror=false;for(const h of lv.ch)h.col=lv.nC-1-h.col;geo(lv)}}return lv}
const fresh=lv=>({c:lv.ch.map(h=>({...h.c})),out:lv.pins.map(()=>0)});

/* ================= sound ================= */
let AC=null;const mute=()=>store.get('mute',false);
function ac(){AC=AC||new(window.AudioContext||window.webkitAudioContext)();if(AC.state==='suspended')AC.resume();return AC}
function snd(f,d,type='sine',v=.05,f2=0,delay=0){if(mute())return;try{ac();const t=AC.currentTime+delay,o=AC.createOscillator(),gn=AC.createGain();o.type=type;o.frequency.setValueAtTime(f,t);if(f2)o.frequency.exponentialRampToValueAtTime(f2,t+d);gn.gain.setValueAtTime(v,t);gn.gain.exponentialRampToValueAtTime(.0001,t+d);o.connect(gn).connect(AC.destination);o.start(t);o.stop(t+d+.03)}catch(e){}}
function noise(d,v,f,q=1,delay=0,f2=0){if(mute())return;try{ac();const n=Math.max(1,AC.sampleRate*d|0),b=AC.createBuffer(1,n,AC.sampleRate),a=b.getChannelData(0);for(let i=0;i<n;i++)a[i]=(Math.random()*2-1)*Math.pow(1-i/n,1.5);
 const s=AC.createBufferSource(),fl=AC.createBiquadFilter(),gn=AC.createGain(),t=AC.currentTime+delay;s.buffer=b;fl.type='bandpass';fl.frequency.setValueAtTime(f,t);if(f2)fl.frequency.exponentialRampToValueAtTime(f2,t+d);fl.Q.value=q;gn.gain.value=v;s.connect(fl).connect(gn).connect(AC.destination);s.start(t)}catch(e){}}
const S={
 pin:()=>{noise(.16,.1,2600,3,0,5200);snd(1900,.22,'triangle',.035,3300);snd(2850,.3,'sine',.02,2700,.03)},
 rattle:()=>{for(let i=0;i<3;i++){snd(240,.04,'square',.03,180,i*.06);noise(.04,.05,1800,4,i*.06)}},
 pour:k=>noise(.55,k==='l'?.07:.09,k==='l'?420:900,.8,0,k==='l'?260:1500),
 splash:()=>noise(.22,.07,1300,.7,0,500),
 steam:()=>{noise(.8,.11,5200,.7,0,2400);snd(150,.3,'sine',.03,70)},
 coin:k=>snd(1500+(k%5)*190,.07,'triangle',.028,2300+(k%3)*200),
 thud:()=>{snd(110,.18,'sine',.1,45);noise(.1,.07,300,.8)},
 step:()=>snd(300,.04,'triangle',.02,220),
 gas:()=>noise(.6,.06,700,2,0,300),
 growl:()=>{snd(120,.3,'sawtooth',.05,70);snd(180,.3,'square',.02,95)},
 squeak:()=>snd(700,.22,'square',.03,180),
 burn:()=>{noise(.5,.1,900,.6,0,3000);snd(260,.4,'sawtooth',.03,80)},
 unlock:()=>{snd(900,.05,'square',.03);snd(1350,.09,'triangle',.04,0,.06)}
};

/* ================= drawing ================= */
const INK='#2b1d3a';
let CO=null;
function coinSprites(){if(CO)return CO;const mk=(c)=>sprite(14,14,7,7,g=>{g.fillStyle='#8a4b00';dot(g,0,.6,6.2);g.fillStyle=c;dot(g,0,0,5.6);g.fillStyle=shade(c,.45);dot(g,-.6,-.8,3.9);g.fillStyle=c;dot(g,.2,.1,3.5);
  g.fillStyle='rgba(255,255,255,.85)';g.save();g.translate(-2.2,-2.4);g.rotate(-.7);ell(g,0,0,2,.9);g.restore()},4);
 const gem=(c)=>sprite(16,16,8,8,g=>{g.lineJoin='round';const p=()=>{g.beginPath();g.moveTo(0,-6.4);g.lineTo(6,-1.6);g.lineTo(0,6.6);g.lineTo(-6,-1.6);g.closePath()};
  p();g.fillStyle=shade(c,-.5);g.strokeStyle=shade(c,-.5);g.lineWidth=1.6;g.stroke();g.fill();p();g.fillStyle=c;g.fill();
  g.fillStyle=shade(c,.5);g.beginPath();g.moveTo(0,-6.4);g.lineTo(6,-1.6);g.lineTo(0,-1.6);g.closePath();g.fill();g.fillStyle=shade(c,-.22);g.beginPath();g.moveTo(-6,-1.6);g.lineTo(0,-1.6);g.lineTo(0,6.6);g.closePath();g.fill();
  g.fillStyle='rgba(255,255,255,.9)';dot(g,-2,-3,1.1)},4);
 return CO=[mk('#ffc21a'),mk('#ffb000'),mk('#ffd23f'),gem('#35d6e8'),gem('#ff5fa8'),gem('#57e06a')]}
function drawHero(g,x,y,t,o={}){const f=o.face||1;g.save();g.translate(x,y);
 if(!o.air){g.fillStyle='rgba(0,0,0,.28)';ell(g,0,0,9,2.4)}
 if(o.dead){const u=Math.min(1,o.dead*3.5);g.translate(0,-5*u);g.rotate(-f*1.5*u)}
 const cheer=o.cheer,bob=cheer?-Math.abs(Math.sin(t*9))*7:Math.sin(t*3+1)*.5;g.translate(0,bob);g.scale(f,1);
 const sw=o.walk?Math.sin(o.walk*16)*3:0,tint=o.tint;
 g.fillStyle='#3a2d5c';rr(g,-6+sw*.7,-7,5,7,2);g.fill();rr(g,1-sw*.7,-7,5,7,2);g.fill();
 g.fillStyle=tint||'#a85a1c';rr(g,-11,-19,6,10,2.5);g.fill();
 g.fillStyle=INK;rr(g,-8,-21,16,16,6);g.fill();g.fillStyle=tint||'#16b3a2';rr(g,-7,-20,14,14,5);g.fill();
 if(!tint){g.fillStyle='rgba(255,255,255,.25)';rr(g,-5.5,-19,4,9,2);g.fill();g.fillStyle='#ffd23f';g.fillRect(-7,-10.5,14,2.2)}
 g.fillStyle=tint||'#ffd7ad';if(cheer){dot(g,-9,-22,2.7);dot(g,9,-22,2.7)}else{dot(g,-7.6,-12.5+sw*.3,2.5);dot(g,7.6,-12.5-sw*.3,2.5)}
 g.fillStyle=tint||'#ff4757';rr(g,-7.5,-22.5,15,4.4,2.2);g.fill();g.beginPath();g.moveTo(-6,-21);g.lineTo(-13-Math.sin(t*6)*1.5,-17+Math.cos(t*5)*1.5);g.lineTo(-7,-17.5);g.fill();
 g.fillStyle=INK;dot(g,0,-28,9);g.fillStyle=tint||'#ffd7ad';dot(g,0,-28,8);
 g.fillStyle=INK;g.beginPath();g.arc(0,-29.5,9.6,Math.PI,0);g.lineTo(11.5,-28.3);g.lineTo(-10,-28.3);g.closePath();g.fill();
 g.fillStyle=tint?shade(tint,.15):'#ffc312';g.beginPath();g.arc(0,-29.5,8.5,Math.PI,0);g.closePath();g.fill();rr(g,-9.3,-30.6,20,2.4,1.2);g.fill();
 if(!tint){g.fillStyle='rgba(255,255,255,.5)';g.beginPath();g.arc(-1,-30.5,6,Math.PI*1.1,Math.PI*1.55);g.lineTo(-1,-30.5);g.fill();
  g.fillStyle=INK;dot(g,5.4,-33.2,3);g.fillStyle='#fffbd0';dot(g,5.4,-33.2,2.1)}
 g.fillStyle=INK;
 if(o.dead){g.strokeStyle=INK;g.lineWidth=1.3;for(const ex of[1.6,6]){g.beginPath();g.moveTo(ex-1.3,-27.6);g.lineTo(ex+1.3,-25);g.moveTo(ex+1.3,-27.6);g.lineTo(ex-1.3,-25);g.stroke()}}
 else{const bl=(t*.31+.2)%1<.04?.2:1;ell(g,1.6,-26.2,1.5,1.7*bl);ell(g,6,-26.2,1.5,1.7*bl);g.fillStyle='#fff';dot(g,2.1,-26.8,.55);dot(g,6.5,-26.8,.55);
  g.fillStyle='rgba(255,120,120,.5)';dot(g,-.6,-23.6,1.5);
  g.strokeStyle=INK;g.lineWidth=1.2;g.lineCap='round';g.beginPath();if(cheer){g.fillStyle='#7a2030';g.arc(3.8,-23.4,2.1,0,Math.PI);g.fill()}else if(o.scared){g.fillStyle=INK;g.arc(3.8,-22.6,1.4,0,TAU);g.fill()}else{g.arc(3.8,-24,1.9,.2*Math.PI,.8*Math.PI);g.stroke()}}
 g.restore()}
function drawMonster(g,x,y,t,o={}){const f=o.face||1,k=o.die?Math.max(0,1-o.die*3):1,sq=1+Math.sin(t*5.2+(o.ph||0))*.06;g.save();g.translate(x,y);
 g.fillStyle='rgba(0,0,0,.28)';ell(g,0,0,11*k,2.6);if(o.die){g.rotate(o.die*9);g.globalAlpha=k}
 g.scale(f*k*(2-sq),k*sq);
 g.fillStyle=INK;rr(g,-8,-4,6,5,2);g.fill();rr(g,2,-4,6,5,2);g.fill();
 g.fillStyle='#f4e6c8';g.strokeStyle=INK;g.lineWidth=1.4;g.lineJoin='round';for(const s of[-1,1]){g.beginPath();g.moveTo(s*4.5,-21);g.quadraticCurveTo(s*10,-26,s*11.5,-31);g.quadraticCurveTo(s*5.5,-27,s*8.6,-19.5);g.closePath();g.fill();g.stroke()}
 g.fillStyle=INK;ell(g,0,-12.5,13,12.5);const b=g.createLinearGradient(0,-24,0,0);b.addColorStop(0,'#b26bff');b.addColorStop(1,'#6a2fc0');g.fillStyle=b;ell(g,0,-12.5,11.8,11.3);
 g.fillStyle='rgba(255,255,255,.22)';ell(g,-5,-18.5,3.6,2.2);g.fillStyle='rgba(60,10,110,.35)';dot(g,-6.5,-8,1.6);dot(g,-8,-12.5,1.2);dot(g,7.5,-6.5,1.4);
 g.fillStyle='#fff';dot(g,3,-15.5,5.2);g.fillStyle='#ffd23f';dot(g,4.2,-15.2,3.1);g.fillStyle=INK;dot(g,4.8,-15.2,1.7);
 g.strokeStyle=INK;g.lineWidth=2.2;g.lineCap='round';g.beginPath();g.moveTo(-2.5,-21.5);g.lineTo(8.5,-19.6);g.stroke();
 g.fillStyle='#3a0d2c';g.beginPath();g.moveTo(-4,-7.4);g.quadraticCurveTo(3,-3,9.4,-8.4);g.quadraticCurveTo(3,-8.6,-4,-7.4);g.fill();g.beginPath();g.arc(2.6,-7.6,6.6,.08*Math.PI,.92*Math.PI);g.fill();
 g.fillStyle='#fff';g.beginPath();g.moveTo(-1.5,-7.8);g.lineTo(.2,-3.9);g.lineTo(1.9,-7.9);g.moveTo(4.2,-8);g.lineTo(5.9,-4.2);g.lineTo(7.4,-8.2);g.fill();
 g.restore()}
function drawRock(g,x,y,r,rot){g.save();g.translate(x,y);g.fillStyle='rgba(0,0,0,.28)';ell(g,0,r,r*.9,2.6);g.rotate(rot);
 const p=k=>{g.beginPath();for(let i=0;i<9;i++){const a=i/9*TAU,q=(r+[0,1.6,-1,1.2,-1.6,.8,1.5,-1.2,.6][i])*k;i?g.lineTo(Math.cos(a)*q,Math.sin(a)*q):g.moveTo(Math.cos(a)*q,Math.sin(a)*q)}g.closePath()};
 g.lineJoin='round';p(1);g.fillStyle=INK;g.strokeStyle=INK;g.lineWidth=2.4;g.stroke();g.fill();const b=g.createLinearGradient(-r,-r,r,r);b.addColorStop(0,'#c5c9d6');b.addColorStop(1,'#6d7186');g.fillStyle=b;p(.93);g.fill();
 g.strokeStyle='rgba(40,40,70,.45)';g.lineWidth=1.3;g.beginPath();g.moveTo(-r*.5,-r*.1);g.lineTo(-r*.1,r*.25);g.lineTo(r*.15,r*.05);g.moveTo(r*.2,-r*.6);g.lineTo(r*.45,-r*.2);g.stroke();
 g.fillStyle='rgba(255,255,255,.5)';ell(g,-r*.35,-r*.5,r*.3,r*.14);g.restore()}
/* a metal pin from (x1,y1) [handle end] to (x2,y2) [tip]; o.col = handle colour, o.lock = padlock colour */
function drawPin(g,x1,y1,x2,y2,o={}){const dx=x2-x1,dy=y2-y1,len=Math.hypot(dx,dy),a=Math.atan2(dy,dx);g.save();g.translate(x1,y1);g.rotate(a);
 const iron=o.lock;g.lineCap='round';
 g.strokeStyle='rgba(0,0,0,.3)';g.lineWidth=9.5;g.beginPath();g.moveTo(6,2.6);g.lineTo(len,2.6);g.stroke();
 g.strokeStyle=INK;g.lineWidth=10;g.beginPath();g.moveTo(6,0);g.lineTo(len,0);g.stroke();
 g.strokeStyle=iron?'#7d8597':'#b4bdcf';g.lineWidth=6.6;g.beginPath();g.moveTo(6,0);g.lineTo(len,0);g.stroke();
 g.strokeStyle=iron?'#5c6377':'#8590a8';g.lineWidth=2.4;g.beginPath();g.moveTo(7,2);g.lineTo(len-1,2);g.stroke();
 g.strokeStyle=iron?'#aab1c2':'#f4f7fc';g.lineWidth=2;g.beginPath();g.moveTo(9,-1.7);g.lineTo(len-2,-1.7);g.stroke();
 g.fillStyle=INK;g.fillRect(12,-5,2.2,10);
 const hc=o.col||'#f0a81c';
 g.strokeStyle=INK;g.lineWidth=8.6;g.beginPath();g.arc(0,0,8.2,0,TAU);g.stroke();g.strokeStyle=hc;g.lineWidth=5.2;g.beginPath();g.arc(0,0,8.2,0,TAU);g.stroke();
 g.rotate(-a);g.strokeStyle=shade(hc,.55);g.lineWidth=1.8;g.beginPath();g.arc(0,0,9.2,Math.PI*1.05,Math.PI*1.6);g.stroke();g.strokeStyle=shade(hc,-.3);g.beginPath();g.arc(0,0,7.2,Math.PI*.1,Math.PI*.6);g.stroke();
 if(o.key){g.fillStyle=hc;dot(g,0,0,3.2);g.fillStyle='#fff';dot(g,-.8,-.9,1.1)}
 if(o.lock){const c=o.lock;g.translate(0,-1);g.scale(1.3,1.3);g.strokeStyle=INK;g.lineWidth=4.6;g.beginPath();g.arc(0,-3.5,4,Math.PI,0);g.stroke();g.strokeStyle='#dfe4ee';g.lineWidth=2.2;g.beginPath();g.arc(0,-3.5,4,Math.PI,0);g.stroke();
  g.fillStyle=INK;rr(g,-7.4,-3.6,14.8,12,3.4);g.fill();g.fillStyle=c;rr(g,-6.2,-2.5,12.4,9.8,2.6);g.fill();g.fillStyle='rgba(255,255,255,.4)';rr(g,-5,-1.6,10,2,1);g.fill();g.fillStyle=INK;dot(g,0,2,1.7);g.fillRect(-.8,2,1.6,3.4)}
 g.restore()}
const LCOL=['#ff4757','#2e86ff','#2ed573','#a55eea'];
function surface(g,h,ys,yb,t,amp,ph){g.beginPath();g.moveTo(h.x0,yb);for(let x=h.x0;x<=h.x1+.1;x+=(h.x1-h.x0)/14)g.lineTo(x,ys+Math.sin(x*.075+t*2.6+ph)*amp+Math.sin(x*.16-t*1.9+ph)*amp*.55);g.lineTo(h.x1,yb);g.closePath()}
function drawLiquid(g,h,yb,ht,kind,t,slosh){if(ht<.6)return;const ys=yb-ht,amp=Math.min(ht*.4,1.1+slosh*4.5),ph=h.cx;
 surface(g,h,ys,yb+1,t,amp,ph);const b=g.createLinearGradient(0,ys,0,yb);
 if(kind==='w'){b.addColorStop(0,'rgba(96,196,255,.7)');b.addColorStop(1,'rgba(28,104,232,.8)');g.fillStyle=b;g.fill();
  g.strokeStyle='rgba(235,250,255,.9)';g.lineWidth=1.8;g.beginPath();for(let x=h.x0;x<=h.x1+.1;x+=(h.x1-h.x0)/14){const y=ys+Math.sin(x*.075+t*2.6+ph)*amp+Math.sin(x*.16-t*1.9+ph)*amp*.55;x===h.x0?g.moveTo(x,y):g.lineTo(x,y)}g.stroke();
  g.fillStyle='rgba(255,255,255,.35)';for(let k=0;k<3;k++){const u=(t*.45+k*.37+ph*.013)%1;if(ht>8)dot(g,h.x0+((k*.31+ph*.07)%1)*(h.x1-h.x0),yb-u*(ht-3)-1,1.2+k*.5)}}
 else{b.addColorStop(0,'#ffe04a');b.addColorStop(.3,'#ff8a1c');b.addColorStop(1,'#d9261c');g.fillStyle=b;g.fill();
  g.strokeStyle='#fff3a8';g.lineWidth=2;g.beginPath();for(let x=h.x0;x<=h.x1+.1;x+=(h.x1-h.x0)/14){const y=ys+Math.sin(x*.075+t*2.6+ph)*amp+Math.sin(x*.16-t*1.9+ph)*amp*.55;x===h.x0?g.moveTo(x,y):g.lineTo(x,y)}g.stroke();
  g.fillStyle='rgba(150,30,10,.5)';for(let k=0;k<4;k++){const px=h.x0+((k*.27+ph*.031+t*.02)%1)*(h.x1-h.x0);if(ht>9)ell(g,px,ys+ht*.55+Math.sin(t+k)*2,5+k,1.8)}
  for(let k=0;k<3;k++){const u=(t*.6+k*.41+ph*.017)%1,px=h.x0+6+((k*.37+ph*.053)%1)*(h.x1-h.x0-12);g.strokeStyle=`rgba(255,240,150,${1-u})`;g.lineWidth=1.5;g.beginPath();g.arc(px,ys+1,1+u*4.5,Math.PI,0);g.stroke()}
  g.globalCompositeOperation='lighter';const gl=g.createLinearGradient(0,ys-34,0,ys);gl.addColorStop(0,'rgba(255,120,20,0)');gl.addColorStop(1,'rgba(255,130,30,.3)');g.fillStyle=gl;g.fillRect(h.x0,ys-34,h.x1-h.x0,36);g.globalCompositeOperation='source-over'}}
function drawStone(g,h,ht){if(ht<.6)return;const yb=h.y1+1,ys=yb-ht,w=h.x1-h.x0,n=Math.max(4,Math.round(w/22));g.fillStyle=INK;g.beginPath();g.moveTo(h.x0,yb);for(let i=0;i<n;i++){const x=h.x0+w*(i+.5)/n;g.arc(x,ys+5+(i%2)*2,w/n*.62,Math.PI,0)}g.lineTo(h.x1,yb);g.closePath();g.fill();
 const b=g.createLinearGradient(0,ys,0,yb);b.addColorStop(0,'#a9adc0');b.addColorStop(1,'#666a80');g.fillStyle=b;g.beginPath();g.moveTo(h.x0,yb);for(let i=0;i<n;i++){const x=h.x0+w*(i+.5)/n;g.arc(x,ys+7+(i%2)*2,w/n*.56,Math.PI,0)}g.lineTo(h.x1,yb);g.closePath();g.fill();
 g.fillStyle='rgba(255,255,255,.28)';for(let i=0;i<n;i++)ell(g,h.x0+w*(i+.4)/n,ys+4.5+(i%2)*2,w/n*.22,1.6)}
function drawGas(g,h,a,t){if(a<.01)return;const w=h.x1-h.x0,H=h.y1-h.y0;g.save();g.beginPath();g.rect(h.x0,h.y0,w,H+1);g.clip();
 g.fillStyle=`rgba(120,225,40,${.2*a})`;g.fillRect(h.x0,h.y0,w,H+1);
 for(let k=0;k<6;k++){const px=h.x0+w*(.5+.42*Math.sin(t*.5+k*1.9+h.cx)),py=h.y0+H*(.5+.4*Math.cos(t*.37+k*2.3)),r=Math.min(w,H)*(.3+.08*Math.sin(t+k));
  const b=g.createRadialGradient(px,py,1,px,py,r);b.addColorStop(0,`rgba(175,255,70,${.34*a})`);b.addColorStop(1,'rgba(120,225,40,0)');g.fillStyle=b;dot(g,px,py,r)}
 g.strokeStyle=`rgba(225,255,150,${.55*a})`;g.lineWidth=1.3;for(let k=0;k<5;k++){const u=(t*.25+k*.23+h.cx*.01)%1;g.beginPath();g.arc(h.x0+((k*.29+h.cx*.017)%1)*w,h.y1-u*H,2+k%3,0,TAU);g.stroke()}
 /* chevrons drifting upwards: this stuff rises */
 g.lineCap='round';g.lineJoin='round';g.lineWidth=2.4;for(let k=0;k<4;k++){const u=(t*.32+k*.25+h.cx*.003)%1,x=h.x0+w*(.17+.22*k),y=h.y1-8-u*(H-14);g.strokeStyle=`rgba(225,255,150,${.75*a*Math.sin(u*Math.PI)})`;g.beginPath();g.moveTo(x-6,y+4);g.lineTo(x,y-3);g.lineTo(x+6,y+4);g.stroke()}
 g.restore()}
function bricks(g,x,y,w,h,R,base,lo,hi){g.fillStyle=base;g.fillRect(x,y,w,h);const bh=19,bw=38;
 for(let r=0,yy=y;yy<y+h;yy+=bh,r++)for(let xx=x-(r%2?bw/2:0);xx<x+w;xx+=bw){const v=R();g.fillStyle=v<.5?shade(lo,(v-.25)*.3):shade(hi,(v-.75)*.3);rr(g,xx+1.2,yy+1.2,bw-2.4,bh-2.4,3.5);g.fill();g.fillStyle='rgba(255,255,255,.1)';g.fillRect(xx+4,yy+2.2,bw-8,1.6)}}
function mkBG(lv){const R=rng(lv.ch.length*77+lv.pins.length*13+5);return sprite(LW,LH,0,0,g=>{
 const s=g.createLinearGradient(0,0,0,LH);s.addColorStop(0,'#6ab8ee');s.addColorStop(.55,'#bfe6fa');s.addColorStop(1,'#e9f6dc');g.fillStyle=s;g.fillRect(0,0,LW,LH);
 g.fillStyle='rgba(255,255,255,.75)';for(const[cx,cy,k]of[[70,88,1],[300,70,1.25],[210,112,.7]]){ell(g,cx,cy,30*k,9*k);ell(g,cx-14*k,cy-6*k,15*k,9*k);ell(g,cx+10*k,cy-9*k,18*k,11*k)}
 g.fillStyle='#8fd0a0';g.beginPath();g.moveTo(0,640);g.quadraticCurveTo(90,560,200,630);g.quadraticCurveTo(310,570,400,640);g.lineTo(400,760);g.lineTo(0,760);g.fill();
 g.fillStyle='#63b56a';g.fillRect(0,700,LW,60);g.fillStyle='#4e9e58';g.fillRect(0,712,LW,48);g.fillStyle='#7cc97c';for(let x=4;x<LW;x+=13){g.beginPath();g.moveTo(x,702);g.lineTo(x+3,694-R()*5);g.lineTo(x+6,702);g.fill()}
 const bx=RX0-12,by=YT-22,bw=RX1-RX0+24,bh=NU*U+22+34;
 g.fillStyle='rgba(30,20,60,.25)';rr(g,bx+5,by+6,bw,bh,16);g.fill();
 g.save();rr(g,bx,by,bw,bh,16);g.clip();bricks(g,bx,by,bw,bh,R,'#5a4f73','#8a7fa6','#978cb2');
 const sd=g.createLinearGradient(bx,0,bx+bw,0);sd.addColorStop(0,'rgba(255,255,255,.1)');sd.addColorStop(.5,'rgba(0,0,0,0)');sd.addColorStop(1,'rgba(20,10,50,.22)');g.fillStyle=sd;g.fillRect(bx,by,bw,bh);g.restore();
 g.strokeStyle=INK;g.lineWidth=3;rr(g,bx,by,bw,bh,16);g.stroke();
 /* grass cap */
 g.fillStyle=INK;rr(g,bx-5,by-9,bw+10,19,9.5);g.fill();g.fillStyle='#5fc46a';rr(g,bx-3.5,by-7.5,bw+7,16,8);g.fill();g.fillStyle='#8fe08c';rr(g,bx+4,by-5.5,bw-8,4,2);g.fill();
 g.fillStyle='#5fc46a';for(let x=bx+6;x<bx+bw-6;x+=17){g.beginPath();g.arc(x+R()*6,by+8,5+R()*3,0,Math.PI);g.fill()}
 /* carve the chambers and the openings the pins close */
 const cave=(x,y,w,h,r)=>{g.fillStyle=INK;rr(g,x-1.5,y-1.5,w+3,h+3,r+1.5);g.fill();g.save();rr(g,x,y,w,h,r);g.clip();
  bricks(g,x-7,y-5,w+14,h+10,R,'#1d1730','#2a2342','#2f2849');const v=g.createLinearGradient(0,y,0,y+h);v.addColorStop(0,'rgba(8,4,20,.6)');v.addColorStop(.35,'rgba(8,4,20,.05)');v.addColorStop(1,'rgba(8,4,20,.3)');g.fillStyle=v;g.fillRect(x,y,w,h);
  const e=g.createLinearGradient(x,0,x+w,0);e.addColorStop(0,'rgba(8,4,20,.5)');e.addColorStop(.12,'rgba(8,4,20,0)');e.addColorStop(.88,'rgba(8,4,20,0)');e.addColorStop(1,'rgba(8,4,20,.5)');g.fillStyle=e;g.fillRect(x,y,w,h);g.restore()};
 for(const h of lv.ch){if(h.vent){const vx=h.cx-15;g.fillStyle=INK;g.fillRect(vx-1.5,by-9,33,h.y0-by+10);const sk=g.createLinearGradient(0,by,0,h.y0);sk.addColorStop(0,'#bfe6fa');sk.addColorStop(1,'#3d5f8a');g.fillStyle=sk;g.fillRect(vx,by-9,30,h.y0-by+10)}
  cave(h.x0,h.y0,h.x1-h.x0,h.y1-h.y0,4)}
 for(const p of lv.pins){if(p.t==='drop'){g.fillStyle=INK;g.fillRect(p.gx0-1.5,p.y-FT/2-1,p.gx1-p.gx0+3,FT+2);g.fillStyle='#1d1730';g.fillRect(p.gx0,p.y-FT/2-2,p.gx1-p.gx0,FT+4)}
  else{g.fillStyle=INK;g.fillRect(p.wx-WT/2-1,p.oy0-1.5,WT+2,p.oy1-p.oy0+3);g.fillStyle='#1d1730';g.fillRect(p.wx-WT/2-2,p.oy0,WT+4,p.oy1-p.oy0)}}
 /* painted on the back wall beside every wall opening: which way it spills */
 g.strokeStyle='rgba(255,255,255,.3)';g.lineWidth=3;g.lineCap='round';g.lineJoin='round';
 for(const p of lv.pins)if(p.t==='side')for(let k=0;k<2;k++){const x=p.wx+p.sg*(WT/2+8+k*10),y=p.oy1-14+k*4;g.beginPath();g.moveTo(x-p.sg*3.5,y-7);g.lineTo(x+p.sg*3.5,y+1);g.lineTo(x-p.sg*4.5,y+7);g.stroke()}
 for(const h of lv.ch){g.fillStyle='rgba(255,255,255,.13)';g.fillRect(h.x0+3,h.y1-1.6,h.x1-h.x0-6,1.6);
  if(h.vent){const vx=h.cx-15;const lt=g.createLinearGradient(0,h.y0,0,h.y1);lt.addColorStop(0,'rgba(200,235,255,.22)');lt.addColorStop(1,'rgba(200,235,255,0)');g.fillStyle=lt;g.beginPath();g.moveTo(vx,h.y0);g.lineTo(vx+30,h.y0);g.lineTo(vx+52,h.y1);g.lineTo(vx-22,h.y1);g.fill();
   g.fillStyle=INK;g.fillRect(vx-3,h.y0-3,36,4.5);for(let k=0;k<4;k++)g.fillRect(vx+3.5+k*7.2,h.y0-16,2.6,16);g.fillStyle='#9aa3b8';for(let k=0;k<4;k++)g.fillRect(vx+4.2+k*7.2,h.y0-16,1,14)}}
},2)}

/* ================= the game ================= */
const INTRO={1:['Tap a pin to slide it out.','Bring the treasure down to Pip!'],2:['Lava burns treasure, and Pip.','Water cools lava into harmless stone.'],3:['The order matters.','Think before you pull!'],
 4:['Monsters charge at Pip the moment','a way opens. Lava stops them.'],6:['Green gas floats UP when it can.','It is deadly to Pip, and to monsters.'],8:['Gas that floats up to a roof grate','escapes into the sky.'],
 10:['A padlocked pin stays put until','the pin with the matching knob is out.'],12:['A falling boulder squashes','whatever it lands on.']};
const WHY={lava:['Scorched!','The lava reached Pip.'],gas:['Gassed!','The poison gas reached Pip.'],mon:['Chomped!','The monster got to Pip.'],melt:['Melted!','The lava destroyed the treasure.'],rock:['Flattened!','The boulder landed on Pip.'],stuck:['Out of reach','Every pin is out, and Pip still cannot get to the treasure.']};
const DOOM={melt:'the lava gets the treasure',lava:'the lava gets Pip',gas:'the gas gets Pip',mon:'a monster gets Pip',rock:'a boulder lands on Pip'};
function doomLine(set){const hz=[...set].filter(k=>DOOM[k]),cap=t=>t[0].toUpperCase()+t.slice(1);
 if(!hz.length)return'Pip and the treasure cannot meet now.';
 if(hz.length===1)return set.has('stuck')?cap(DOOM[hz[0]])+', or they never meet.':'Whatever you pull, '+DOOM[hz[0]]+'.';
 return'Every order left ends in disaster.'}
/* name tags shown on the level where a thing first appears */
const TAGS={2:{l:'LAVA',w:'WATER'},4:{mon:'MONSTER'},6:{gas:'GAS'},12:{rock:'BOULDER'}};
function arrow(g,x1,y1,x2,y2,col,w=5){const a=Math.atan2(y2-y1,x2-x1),hx=x2-Math.cos(a)*w*1.6,hy=y2-Math.sin(a)*w*1.6;g.lineCap='round';g.lineJoin='round';
 const body=()=>{g.beginPath();g.moveTo(x1,y1);g.lineTo(hx,hy);g.stroke();g.beginPath();g.moveTo(x2,y2);g.lineTo(hx-Math.sin(a)*w*1.25,hy+Math.cos(a)*w*1.25);g.lineTo(hx+Math.sin(a)*w*1.25,hy-Math.cos(a)*w*1.25);g.closePath();g.fill();g.stroke()};
 g.strokeStyle=INK;g.fillStyle=INK;g.lineWidth=w+4;body();g.strokeStyle=col;g.fillStyle=col;g.lineWidth=w;body()}
const k8=L=>L===8;const LH_=u=>30*LQ*Math.pow(u,.8);                 /* liquid depth in pixels for u units */
const Game={
 bestLine(){const m=store.get(AP.big&&AP.big()?'pinsStarsBig':'pinsStars',{});let n=0;for(const k in m)n+=m[k];return n?'★ '+n:''},
 begin(arc){this.arc=arc||null;this.big=!arc&&!!(AP.big&&AP.big());this.lk=this.big&&AP.lvKey?AP.lvKey('pins'):'pinsLevel';
  this.level=arc?clamp(arc.level*2,2,18):store.get(this.lk,1);this.mirror=arc?Math.random()<.5:this.level>20&&Math.floor((this.level-21)/10)%2===0;this.setup()},
 setup(){layout(this.big);const lv=this.lv=build(this.level,this.mirror);this.bg=mkBG(lv);coinSprites();
  this.st=fresh(lv);this.memo=new Map();this.dead=new Set();
  if(this.big)this.par=BIG[(this.level<=20?this.level:11+(this.level-21)%10)-1][1];else{this.sol=analyse(lv,this.st,this.memo);this.par=this.sol.len}
  this.tc=this.st.c;this.dp=lv.ch.map(h=>({w:h.c.w,l:h.c.l,stone:h.c.stone,gas:h.c.gas,slosh:0}));
  this.pv=lv.pins.map(()=>({st:0,t:0,wig:0,un:0}));
  Object.assign(this,{chk:false,t:0,queue:[],cur:null,pend:null,pulls:0,end:null,endT:0,shake:0,idle:0,blobs:[],ems:[],later:[],hold:lv.ch.map(()=>0),coinN:0,done:false,flash:0,press:-1,hov:-1,doom:null,doomT:0,pvw:null});
  this.fx=new FX();this.fxS=new FX();this.act=[];
  lv.ch.forEach((h,i)=>{const c=h.c;
   if(c.hero)this.hero=this.mk('hero',i);
   for(let k=0;k<c.mon;k++)this.mk('mon',i,{ph:i*1.7+k});
   for(let k=0;k<c.rock;k++)this.mk('rock',i,{rot:0});
   if(c.gold){const n=lv.cw>120?17:15;for(let k=0;k<n;k++)this.mk('coin',i,{slot:k,sp:k%6===5?3+(k/6|0)%3:k%3,rot:rand(0,TAU)})}});
  for(const a of this.act){const[x,y]=this.rest(a);a.x=x;a.y=y}
  hud('Pin Drop','','');dock(null);this.hudLine()},
 mk(kind,ch,o){const a=Object.assign({kind,ch,x:0,y:0,vy:0,path:[],delay:0,face:1,walk:0,die:0,gone:false},o);this.act.push(a);return a},
 hudLine(){setSub(this.arc?"":`${this.big?'Big · ':''}Level ${this.level}`);const left=this.st.out.filter(o=>!o).length;setPill(`${left} ${left===1?'pin':'pins'} left`)},
 floorY(i){return this.lv.ch[i].y1-LH_(this.dp[i].stone)*(this.dp[i].stone>0?1:0)},
 /* where an actor stands in its chamber: centred if alone, otherwise each kind has its own spot */
 rest(a,tc){tc=tc||this.tc;const h=this.lv.ch[a.ch],c=tc[a.ch],cw=this.lv.cw,fy=h.y1-(c.stone?LH_(c.stone):0);
  if(a.kind==='coin'){const per=cw>120?6:5;let r=0,k=a.slot,n=per;while(k>=n){k-=n;r++;n=Math.max(1,n-1)}
   const crowd=c.hero+c.mon+c.rock>0?(c.hero?cw*.13:-cw*.1):0;return[h.cx+crowd+(k-(n-1)/2)*CSP,fy-7-r*11]}
  const others=(c.gold?1:0)+(a.kind!=='hero'&&c.hero?1:0)+(a.kind!=='mon'&&c.mon?1:0)+(a.kind!=='rock'&&c.rock?1:0);
  const off=others?(a.kind==='hero'?-.3:a.kind==='mon'?.3:c.hero?.3:-.3):0;
  return[h.cx+off*cw,a.kind==='rock'?fy-14:fy]},
 pinAt(p){let best=-1,bd=24;this.lv.pins.forEach((q,i)=>{if(this.st.out[i])return;const dx=q.x2-q.x1,dy=q.y2-q.y1,l=dx*dx+dy*dy,u=clamp(((p.x-q.x1)*dx+(p.y-q.y1)*dy)/l,0,1),d=Math.min(Math.hypot(p.x-q.x1-dx*u,p.y-q.y1-dy*u),Math.hypot(p.x-q.hx,p.y-q.hy)-6);if(d<bd){bd=d;best=i}});return best},
 busy(){return!!(this.cur||this.queue.length||this.pend||this.end)},
 /* press shows what the pin will let through, release pulls it; sliding off the pin cancels */
 down(p){if(this.doom&&!this.arc&&!this.end&&!this.done&&this.doomT>.6&&Math.abs(p.x-LW/2)<100&&Math.abs(p.y-131)<19){this.press=-1;S.unlock();this.setup();return}this.press=this.done||this.t<.5?-1:this.pinAt(p);this.hov=-1},
 move(p){const i=this.pinAt(p);if(this.press>=0){if(i!==this.press)this.press=-1}else this.hov=i},
 up(){const i=this.press;this.press=-1;this.hov=-1;if(i>=0&&!this.done)this.tap(i)},
 tap(i){if(this.busy())return false;const q=this.lv.pins[i];this.idle=0;
  if(q.lock>=0&&!this.st.out[q.lock]){this.pv[i].wig=1;this.pv[q.lock].wig=.6;S.rattle();this.fx.text(q.hx,q.hy-20,'Locked','#fff',14,.7);return false}
  const r=pull(this.lv,this.st,i);this.st=r.st;this.pulls++;this.pv[i].st=1;this.pv[i].t=0;this.pend=r;S.pin();this.hudLine();
  this.lv.pins.forEach((o,j)=>{if(o.lock===i)this.pv[j].un=1});
  /* a lost cause is not cut short: the player is told why and plays on to see it happen (an arcade round ends
     after the explanation); only a position with nothing left to pull ends as 'Out of reach' */
  const cw=r.end?true:this.big?canWin(this.lv,this.st,this.dead,40):analyse(this.lv,this.st,this.memo).win;this.chk=cw===null;
  if(cw===false){const av=avail(this.lv,this.st).length;if(av&&!this.doom){r.doom=this.big?fates(this.lv,this.st,now()+45):fates(this.lv,this.st)}if(this.arc||!av)r.stuck=av?2:1}
  return true},
 key(k,on){if(on&&k>='1'&&k<='9'){const i=+k-1;if(i<this.lv.pins.length&&!this.st.out[i]&&!this.done&&this.t>=.5)this.tap(i);return true}},
 /* ---- playing back the steps the logic produced ---- */
 start(s){this.cur=s;s.t=0;s.dur=s.dur||.5;const lv=this.lv,old=this.tc;this.tc=s.c;
  if(s.doom){this.doom=s.doom;this.doomT=0;this.hero.scared=1;S.rattle();return}
  if(s.legs){this.startChain(s);return}
  if(s.moves){s.dur=.8;const todo=[];
   /* water and lava meeting in this pass: whatever else falls in waits until the stone has formed, and lands on it */
   const nx=this.queue[0],stm=nx&&nx.fx?nx.fx.filter(f=>f.t==='steam').map(f=>f.ch):[];
   for(const m of s.moves){const p=lv.pins[m.pin];
    if(m.k==='w'||m.k==='l'){this.ems.push({m,p,t:0,dur:.7,acc:0});S.pour(m.k);this.dp[m.from].slosh=1;this.dp[m.to].slosh=1}
    else if(m.k==='gas'){S.gas();const A=lv.ch[m.from],B=lv.ch[m.to],ox=p.t==='drop'?(p.gx0+p.gx1)/2:p.wx,oy=p.t==='drop'?p.y:(p.oy0+p.oy1)/2;for(let k=0;k<14;k++)this.fx.add({k:'puff',x:ox+rand(-14,14),y:oy+rand(0,24),vx:(B.cx-ox)*rand(.6,1.4),vy:-rand(60,150),size:rand(5,10),life:rand(.5,.9),c:'rgba(170,255,80,.5)'})}
    else if(m.k==='stone'){this.dp[m.to].stone+=this.dp[m.from].stone;this.dp[m.from].stone=0;S.thud()}
    else{const kind=m.k==='gold'?'coin':m.k;for(const a of this.act)if(a.kind===kind&&a.ch===m.from&&!a.gone&&!a.die)todo.push([a,m,p])}}
   const sqH=nx&&nx.end&&nx.end.why==='rock'?nx.end.ch:-1,sqM=nx&&nx.fx?nx.fx.filter(f=>f.t==='die'&&f.by==='rock').map(f=>f.ch):[];
   for(const[a,m,p]of todo){a.ch=m.to;const wait=stm.includes(m.to),coin=a.kind==='coin',A=lv.ch[p.a];let[rx,ry]=this.rest(a,wait?nx.c:s.c);
    if(a.kind==='rock'){const v=m.to===sqH?this.hero:sqM.includes(m.to)?this.act.find(o=>o.kind==='mon'&&o.ch===m.to&&!o.gone&&!o.die):null;if(v){rx=v.x;if(v===this.hero)a.sq=1}}
    a.delay=(coin?a.slot*.022+rand(0,.08):a.kind==='rock'?.05:0)+(wait?.74:0);a.path=[];
    if(p.t==='drop')a.path.push({t:'fall',x:rx,y:ry,b:coin?.38:a.kind==='rock'?.2:0});
    else if(m.from===p.a){a.path.push({t:'walk',x:p.wx-p.sg*3,v:coin?170:a.kind==='rock'?120:a.kind==='mon'?95:80},{t:'fall',x:rx,y:ry,b:coin?.38:a.kind==='rock'?.2:0,vx:1})}
    else a.path.push({t:'walk',x:p.wx+p.sg*13,v:a.kind==='mon'?95:80},{t:'hop',x:p.wx-p.sg*9,y:A.y1},{t:'walk',x:rx,v:a.kind==='mon'?95:80});
    if(a.kind==='mon'&&m.walk)S.growl()}}
  if(s.vent){S.gas();s.dur=.6;for(const i of s.vent){const h=lv.ch[i];for(let k=0;k<8;k++)this.fx.add({k:'puff',x:h.cx+rand(-20,20),y:h.y0+rand(0,30),vy:-rand(60,130),size:rand(5,9),life:rand(.5,.9),c:'rgba(170,255,80,.55)'})}}
  if(s.fx)for(const f of s.fx){const h=lv.ch[f.ch];
   if(f.t==='steam'){S.steam();const ys=this.floorY(f.ch)-LH_(old[f.ch].w+old[f.ch].l)*.5;for(let k=0;k<16;k++)this.fx.add({k:'puff',x:rand(h.x0+8,h.x1-8),y:ys+rand(-4,8),vy:-rand(40,120),vx:rand(-14,14),size:rand(5,10),life:rand(.5,1),c:'rgba(255,255,255,.8)'});this.fx.text(h.cx,ys-22,'Tsss!','#fff',15,.8);this.dp[f.ch].slosh=1}
   if(f.t==='die'){for(const a of this.act)if(a.kind==='mon'&&a.ch===f.ch&&!a.die){a.die=.001;this.fx.burst(a.x,a.y-12,f.by==='gas'?['#9be15d','#6a2fc0','#fff']:f.by==='lava'?['#ff8a1c','#ffd23f','#6a2fc0']:['#c5c9d6','#6a2fc0','#fff'],14,150);this.fx.text(a.x,a.y-34,f.by==='rock'?'Squash!':'Poof!','#fff',15,.8)}S.squeak();if(f.by==='rock'){this.shake=.2;S.thud()}}}
  if(s.end)this.finish(s.end)},
 /* consecutive falling passes with no reaction between them play as ONE step: whatever drops through an open
    chamber keeps going instead of landing, stopping and setting off again. Animation only; the logic's steps,
    and so every outcome, are untouched. A reaction (steam, squash, melt...) or a walk ends the run. */
 chain(steps){const out=[];let g=null;
  for(const s of steps){const fall=s.moves&&!s.moves.some(m=>m.walk);
   if(fall&&g){g.legs.push({moves:s.moves});g.c=s.c;g.orig.push(s);continue}
   if(s.vent&&g&&!s.fx&&!s.end){g.legs[g.legs.length-1].vent=s.vent;g.c=s.c;g.orig.push(s);continue}
   if(g&&g.legs.length===1)out.push(...g.orig);else if(g)out.push(g);g=null;
   if(fall)g={legs:[{moves:s.moves}],c:s.c,orig:[s]};else out.push(s)}
  if(g&&g.legs.length===1)out.push(...g.orig);else if(g)out.push(g);
  return out},
 startChain(s){const lv=this.lv,legs=s.legs,G=1500,fallT=(h,v)=>(-v+Math.sqrt(v*v+2*G*Math.max(0,h)))/G,arr={},routes=new Map();let tMax=0;
  const nx=this.queue[0],stm=nx&&nx.fx?nx.fx.filter(f=>f.t==='steam').map(f=>f.ch):[];
  const sqH=nx&&nx.end&&nx.end.why==='rock'?nx.end.ch:-1,sqM=nx&&nx.fx?nx.fx.filter(f=>f.t==='die'&&f.by==='rock').map(f=>f.ch):[];
  /* the pin this kind leaves chamber ch through later in the run, if it keeps going */
  const nextOut=(k,ch,j)=>{for(let i=j+1;i<legs.length;i++)for(const m of legs[i].moves)if(m.k===k&&m.from===ch)return lv.pins[m.pin];return null};
  const at=(t,f)=>{tMax=Math.max(tMax,t);if(t<=0)f();else this.later.push({t,f})};
  legs.forEach((leg,j)=>{const hits=[];
   for(const m of leg.moves){const p=lv.pins[m.pin],B=lv.ch[m.to],src=arr[m.k+m.from],t0=src?src.t:j*.2,lead=!src;
    if(m.k==='w'||m.k==='l'){const p2=nextOut(m.k,m.to,j),e={m,p,t:0,dur:.7,acc:0,vy0:src?src.vy:0},fy=this.floorY(m.to);let tA,vA=0;
     if(p2){e.mid=1;e.yk=p2.t==='drop'?p2.y+3:fy-2;e.gap=p2.t==='drop'?[p2.gx0+5,p2.gx1-5]:[p2.wx-p2.sg*4,p2.wx-p2.sg*4]}
     if(p.t==='drop'){const v0=90+e.vy0,h=(p2?e.yk:fy)-p.y,ft=fallT(h,v0);tA=t0+ft;if(p2&&p2.t==='drop')vA=Math.min(650,v0+G*ft)}
     else{tA=t0+fallT(fy-p.oy1,0);if(p2)tA+=Math.abs(e.gap[0]-p.wx)/240}
     if(p2)arr[m.k+m.to]={t:tA,vy:vA};else this.hold[m.to]=Math.max(this.hold[m.to],tA);
     at(t0,()=>{this.ems.push(e);if(lead){S.pour(m.k);this.dp[m.from].slosh=1}});if(!p2)at(tA,()=>{this.dp[m.to].slosh=1})}
    else if(m.k==='gas'){const p2=nextOut('gas',m.to,j),o=q=>q.t==='drop'?[(q.gx0+q.gx1)/2,q.y]:[q.wx,(q.oy0+q.oy1)/2],[ox,oy]=o(p);
     if(p2){arr['gas'+m.to]={t:t0+.3}}else this.hold[m.to]=Math.max(this.hold[m.to],t0+.15);
     at(t0,()=>{if(lead)S.gas();if(p2){const[tx,ty]=o(p2);for(let k=0;k<14;k++){const x=ox+rand(-12,12),y=oy+rand(0,16),f=rand(.85,1.15);this.fx.add({k:'puff',x,y,vx:(tx-x)/.34*f,vy:(ty-y)/.34*f,size:rand(5,10),life:rand(.42,.6),c:'rgba(170,255,80,.5)'})}}
      else for(let k=0;k<14;k++)this.fx.add({k:'puff',x:ox+rand(-14,14),y:oy+rand(0,24),vx:(B.cx-ox)*rand(.6,1.4),vy:-rand(60,150),size:rand(5,10),life:rand(.5,.9),c:'rgba(170,255,80,.5)'})})}
    else if(m.k==='stone'){this.dp[m.to].stone+=this.dp[m.from].stone;this.dp[m.from].stone=0;if(!j)S.thud()}
    else{const kind=m.k==='gold'?'coin':m.k;for(const a of this.act)if(a.kind===kind&&!a.gone&&!a.die&&(routes.has(a)?routes.get(a).ch:a.ch)===m.from)hits.push([a,m])}}
   for(const[a,m]of hits){let r=routes.get(a);if(!r){r={ch:a.ch,x0:a.x-lv.ch[a.ch].cx,legs:[],t0:j*.2};routes.set(a,r)}r.legs.push([m,lv.pins[m.pin]]);r.ch=m.to}
   if(leg.vent){const vt=Math.max(.15,...leg.vent.map(i=>arr['gas'+i]?arr['gas'+i].t:j*.2+.3));
    at(vt,()=>{S.gas();for(const i of leg.vent){const h=lv.ch[i];for(let k=0;k<8;k++)this.fx.add({k:'puff',x:h.cx+rand(-20,20),y:h.y0+rand(0,30),vy:-rand(60,130),size:rand(5,9),life:rand(.5,.9),c:'rgba(170,255,80,.55)'})}})}});
  for(const[a,r]of routes)a.ch=r.ch;
  /* each actor gets one path through every opening: free fall through floor holes, a slide across a floor to a
     wall opening, and only the last chamber is landed in (with its bounce, thud or squash) */
  for(const[a,r]of routes){const coin=a.kind==='coin',rock=a.kind==='rock',fin=r.ch,wait=stm.includes(fin);let[rx,ry]=this.rest(a,wait?nx.c:s.c);
   if(rock){const v=fin===sqH?this.hero:sqM.includes(fin)?this.act.find(o=>o.kind==='mon'&&o.ch===fin&&!o.gone&&!o.die):null;if(v){rx=v.x;if(v===this.hero)a.sq=1}}
   a.delay=r.t0+(coin?a.slot*.022+rand(0,.08):rock?.05:0)+(wait?.74:0);a.path=[];tMax=Math.max(tMax,a.delay);
   const b=coin?.38:rock?.2:0,wv=coin?170:rock?120:a.kind==='mon'?95:80,up=coin?7:rock?14:0;let cont=0;
   r.legs.forEach(([m,p],i)=>{const p2=i<r.legs.length-1?r.legs[i+1][1]:null;
    if(p.t==='side'){a.path.push({t:'walk',x:p.wx-p.sg*3,v:i?Math.max(wv,210):wv});cont=0}
    const seg={t:'fall',vx:p.t==='side'?1:0,cont};
    if(!p2)Object.assign(seg,{x:rx,y:ry,b});
    else if(p2.t==='drop'){Object.assign(seg,{x:clamp(p2.gx0+(p2.gx1-p2.gx0)/2+r.x0*.6,p2.gx0+8,p2.gx1-8),y:p2.y-up,thru:1});cont=1;a.path.push(seg);return}
    else Object.assign(seg,{x:p2.wx-p2.sg*3,y:this.floorY(m.to)-up,thru:1,flo:1});
    cont=0;a.path.push(seg)})}
  s.dur=.8+tMax},
 finish(e){this.end=e;this.endT=0;const h=this.lv.ch[e.ch!=null?e.ch:0],H=this.hero;
  if(e.win){sfx.win();this.fxS.confetti();H.cheer=1;this.fx.burst(H.x,H.y-20,['#ffd23f','#fff','#ffc21a'],22,190);for(let k=0;k<3;k++)this.fx.ring(H.x,H.y-16,14+k*10,'#ffe37a')}
  else{sfx.lose();this.shake=.35;this.flash=1;
   if(e.why==='stuck'){H.scared=1}
   else if(e.why==='melt'){S.burn();for(const a of this.act)if(a.kind==='coin'&&a.ch===e.ch){a.gone=true;this.fx.puff(a.x,a.y,'rgba(60,40,40,.7)',1,20,5)}for(let k=0;k<10;k++)this.fx.add({k:'puff',x:rand(h.x0+8,h.x1-8),y:h.y1-rand(8,30),vy:-rand(40,100),size:rand(5,9),life:rand(.6,1),c:'rgba(70,50,50,.7)'})}
   else{H.dead=.001;H.tint=e.why==='gas'?'#7fc24a':e.why==='lava'?'#4a3a3a':null;if(e.why==='lava')S.burn();if(e.why==='mon')S.growl();if(e.why==='rock')S.thud();
    this.fx.burst(H.x,H.y-16,e.why==='gas'?['#9be15d','#d7ff9a']:e.why==='lava'?['#ff8a1c','#ffd23f','#4a3a3a']:['#fff','#ff4757'],16,170)}}},
 stepActor(a,dt){if(a.delay>0){a.delay-=dt;return 2}const s=a.path[0];if(!s)return false;
  if(s.t==='walk'){const d=s.x-a.x,v=s.v||80;if(Math.abs(d)>.5)a.face=d<0?-1:1;a.walk+=dt;if(a.kind==='coin'||a.kind==='rock')a.rot=(a.rot||0)+Math.sign(d)*v*dt/7;
   if(Math.abs(d)<=v*dt){a.x=s.x;a.path.shift()}else a.x+=Math.sign(d)*v*dt}
  else if(s.t==='hop'){if(!s.on){s.on=1;s.x0=a.x;s.y0=a.y;s.u=0;S.step()}s.u+=dt/.34;const u=Math.min(1,s.u);a.x=lerp(s.x0,s.x,u);a.y=lerp(s.y0,s.y,u)-Math.sin(u*Math.PI)*16;a.air=u<1;if(u>=1){a.air=false;a.path.shift()}}
  else{if(!s.on){s.on=1;if(!s.cont)a.vy=s.vx?-40:0}a.air=true;a.vy+=1700*dt;a.y+=a.vy*dt;a.x+=(s.x-a.x)*Math.min(1,dt*(s.vx?7:5));if(a.kind==='coin'||a.kind==='rock')a.rot=(a.rot||0)+dt*(a.kind==='coin'?9:3);
   /* passing through: keep the speed (falling on through a hole), or meet the floor and slide on to a wall opening */
   if(s.thru&&a.y>=s.y){if(s.flo){a.y=s.y;a.vy=0;a.air=false}a.path.shift();return true}
   if(a.y>=s.y){a.y=s.y;if(!s.hit){s.hit=1;if(a.kind==='coin'){if(this.coinN++%2===0)S.coin(this.coinN)}else if(a.kind==='rock'){S.thud();this.shake=Math.max(this.shake,.18);this.fx.puff(a.x,a.y+10,'rgba(220,220,230,.7)',6,40,5)}else{S.step();this.splash(a)}}
    if(s.b&&a.vy>130){a.vy=-a.vy*s.b}else{a.x=s.x;a.air=false;a.vy=0;a.path.shift()}}}
  return true},
 splash(a){const d=this.dp[a.ch];if(d.w>.3){S.splash();d.slosh=1;for(let k=0;k<7;k++)this.blobs.push({x:a.x+rand(-6,6),y:a.y-LH_(d.w),vx:rand(-70,70),vy:-rand(60,170),r:rand(1.5,3),k:'w',yk:a.y+4,sp:1})}},
 update(dt){this.t+=dt;this.idle+=dt;this.doomT+=dt;if(this.shake>0)this.shake-=dt;if(this.flash>0)this.flash-=dt*2;
  const lv=this.lv;
  this.pv.forEach((v,i)=>{if(v.wig>0)v.wig-=dt*2.4;if(v.un>0){v.un-=dt*1.6;if(v.un<=0)S.unlock()}if(v.st===1){const b=v.t;v.t+=dt/.34;
   if(b<.3&&v.t>=.3&&this.pend){this.queue.push(...this.chain(this.pend.steps));if(this.pend.doom)this.queue.push({doom:this.pend.doom,c:this.st.c,dur:this.pend.stuck?2.6:.05});if(this.pend.stuck)this.queue.push({stuck:this.pend.stuck,c:this.st.c,dur:.3});this.pend=null}
   if(v.t>=1){v.st=2}const p=lv.pins[i];if(Math.random()<dt*40&&v.t<.7)this.fx.add({k:'puff',x:p.x1+p.dx*8+rand(-2,2),y:p.y1+p.dy*8+rand(-2,2),vx:-p.dx*rand(20,60)+rand(-20,20),vy:-p.dy*rand(20,60)+rand(-20,20),size:1.6,life:.25,c:'#fff3a8'})}});
  /* liquid emitters: blobs pour through the opening while the levels trade places */
  if(this.later.length){for(const l of this.later)l.t-=dt;const due=this.later.filter(l=>l.t<=0);this.later=this.later.filter(l=>l.t>0);for(const l of due)l.f()}
  for(const e of this.ems){e.t+=dt;e.acc+=dt*110;const p=e.p,B=lv.ch[e.m.to];while(e.acc>=1){e.acc--;const yk=e.yk!=null?e.yk:this.floorY(e.m.to)-LH_(this.dp[e.m.to].w+this.dp[e.m.to].l)+2,o={k:e.m.k,yk,gap:e.gap,sp:e.mid};
    if(p.t==='drop')this.blobs.push(Object.assign(o,{x:rand(p.gx0+5,p.gx1-5),y:p.y-2,vx:rand(-16,16),vy:rand(30,150)+(e.vy0||0),r:rand(3.5,7.5)}));
    else this.blobs.push(Object.assign(o,{x:p.wx-p.sg*4,y:p.oy1-rand(2,12),vx:p.sg*rand(50,150),vy:rand(-30,20),r:rand(3.5,7),x0:B.x0+4,x1:B.x1-4}))}}
  this.ems=this.ems.filter(e=>e.t<e.dur);
  for(const b of this.blobs){
   /* a stream crossing a chamber on its way down: on the floor it runs to the next opening and drops through */
   if(b.sl){const d=b.sx-b.x;if(Math.abs(d)<=260*dt)b.dead=1;else b.x+=Math.sign(d)*260*dt;continue}
   if(b.gap&&b.y>=b.yk&&b.vy>0){b.sx=clamp(b.x,b.gap[0],b.gap[1]);if(Math.abs(b.sx-b.x)<1)b.dead=1;else{b.sl=1;b.y=b.yk-b.r*.6}continue}
   b.vy+=1500*dt;b.x+=b.vx*dt;b.y+=b.vy*dt;if(b.x0!=null){if(b.x<b.x0){b.x=b.x0;b.vx=Math.abs(b.vx)*.3}if(b.x>b.x1){b.x=b.x1;b.vx=-Math.abs(b.vx)*.3}}
   if(b.y>=b.yk&&b.vy>0&&!b.gap){b.dead=1;if(!b.sp&&Math.random()<.25)this.blobs.push({x:b.x,y:b.yk-2,vx:rand(-60,60),vy:-rand(50,140),r:rand(1.2,2.6),k:b.k,yk:b.yk+6,sp:1})}}
  this.blobs=this.blobs.filter(b=>!b.dead);
  this.dp.forEach((d,i)=>{const c=this.tc[i];if(this.hold[i]>0){this.hold[i]-=dt;if(d.slosh>0)d.slosh=Math.max(0,d.slosh-dt*.9);return}for(const k of['w','l','stone']){const dv=c[k]-d[k],r=(k==='stone'?2.4:1.5)*dt;d[k]=Math.abs(dv)<=r?c[k]:d[k]+Math.sign(dv)*r}
   d.gas+=clamp(c.gas-d.gas,-dt*2.2,dt*2.2);if(d.slosh>0)d.slosh=Math.max(0,d.slosh-dt*.9)});
  let moving=false;
  for(const a of this.act){if(a.gone)continue;if(a.die){a.die+=dt;if(a.die>.4)a.gone=true;continue}
   const sa=this.stepActor(a,dt);if(sa){if(a.kind!=="coin"&&sa!==2)moving=true;continue}
   if(a.dead){a.dead+=dt;continue}if(a.sq)continue;
   const[rx,ry]=this.rest(a);a.y+=clamp(ry-a.y,-90*dt,90*dt);const d=rx-a.x;if(Math.abs(d)>.6){const v=(a.kind==='coin'?90:60)*dt;if(a.kind!=='coin'&&a.kind!=='rock'){a.walk+=dt;a.face=d<0?-1:1}a.x+=clamp(d,-v,v)}
   else if(a.kind==='hero'&&!this.end){const g=this.act.find(o=>o.kind==='coin'&&!o.gone);if(g&&Math.abs(g.x-a.x)>8)a.face=g.x<a.x?-1:1}}
  this.fx.update(dt);this.fxS.update(dt);
  if(this.cur){this.cur.t+=dt;if(this.cur.t>=this.cur.dur&&(!moving||this.cur.t>2.8)&&!this.ems.length&&!this.later.length)this.cur=null}
  if(!this.cur&&this.queue.length&&!this.end){const s=this.queue.shift();if(s.stuck){this.cur=s;s.t=0;this.finish({win:false,why:'stuck',dead:s.stuck===2})}else this.start(s)}
  /* Big: a dead-end check that ran out of time at the pull goes on here, once the pull has played out */
  if(this.chk&&!this.busy()&&!this.done&&!this.doom){const c=canWin(lv,this.st,this.dead,6);if(c!==null)this.chk=false;
   if(c===false&&avail(lv,this.st).length){this.doom=fates(lv,this.st,now()+25);this.doomT=0;this.hero.scared=1;S.rattle()}}
  if(this.end&&!this.done){this.endT+=dt;if(this.endT>(this.end.win?1.5:this.end.why==='stuck'?(this.arc&&this.doom?1.4:2.3):1.25)&&!this.cur)this.over()}
 },
 over(){this.done=true;const e=this.end;
  if(e.win){const st=this.pulls<=this.par?3:this.pulls<=this.par+1?2:1;
   if(this.arc){AP.arcade.end(true,70+st*40);return}
   const sk=this.big?'pinsStarsBig':'pinsStars',m=store.get(sk,{});m[this.level]=Math.max(st,m[this.level]||0);store.set(sk,m);
   const L=this.level;store.set(this.lk,L+1);
   modal({title:'Treasure!',stars:st,text:st===3?`Level ${L} solved in ${this.pulls} ${this.pulls===1?'pull':'pulls'}: the fewest possible.`:`Level ${L} solved in ${this.pulls} pulls. It can be done in ${this.par}.`,btns:[{t:'Next level',p:1,f:()=>{this.level=L+1;this.mirror=this.level>20&&Math.floor((this.level-21)/10)%2===0;this.setup()}},{t:'Menu',f:()=>location.hash=''}]})}
  else{if(this.arc){AP.arcade.end(false);return}const w=WHY[e.why];modal({title:w[0],text:w[1]+' Try a different order.',btns:[{t:'Try again',p:1,f:()=>this.setup()},{t:'Menu',f:()=>location.hash=''}]})}},
 draw(g){const lv=this.lv,t=this.t;g.save();
  if(this.shake>0)g.translate(rand(-1,1)*this.shake*12,rand(-1,1)*this.shake*12);
  g.drawImage(this.bg.c,0,0,LW,LH);
  /* caption */
  const cap=this.level<=20&&INTRO[this.level];
  if(this.end){}
  else if(this.doom){const k=1+Math.max(0,.25-this.doomT)*.5;g.save();g.translate(LW/2,87);g.scale(k,k);g.fillStyle=INK;rr(g,-162,-25,324,50,15);g.fill();g.fillStyle='#a8323f';rr(g,-160,-23,320,46,14);g.fill();
    label(g,'No way left to win from here.',0,-8,14,'#fff','',0);label(g,doomLine(this.doom),0,10,14,'#ffe37a','',0);g.restore();
    if(!this.arc){const by=64+Math.abs(Math.sin(t*4))*5;arrow(g,379,by+16,379,by,'#ffd23f',4);
     const pu=1+Math.sin(t*5)*.03,al=clamp((this.doomT-.3)*3,0,1);g.save();g.globalAlpha=al;g.translate(LW/2,131);g.scale(pu,pu);g.fillStyle=INK;rr(g,-92,-16,184,32,16);g.fill();g.fillStyle='#ffd23f';rr(g,-90,-14,180,28,14);g.fill();g.fillStyle='rgba(255,255,255,.35)';rr(g,-82,-11,164,6,3);g.fill();
     g.strokeStyle=INK;g.lineWidth=2.6;g.lineCap='round';g.beginPath();g.arc(-66,0,6.5,-.2*Math.PI,1.45*Math.PI);g.stroke();g.fillStyle=INK;g.beginPath();g.moveTo(-58.5,-8.5);g.lineTo(-58,-.5);g.lineTo(-65.5,-4);g.closePath();g.fill();label(g,'Tap to start over',10,1,14,INK,'',0);g.restore()}}
  else if(cap){g.fillStyle='rgba(43,29,58,.72)';rr(g,40,64,320,46,14);g.fill();label(g,cap[0],LW/2,79,14,'#fff','',0);label(g,cap[1],LW/2,97,14,'#ffe37a','',0)}
  else{g.fillStyle='rgba(43,29,58,.6)';rr(g,120,74,160,30,15);g.fill();label(g,this.arc?'Free the treasure':'Level '+this.level,LW/2,90,15,'#fff','',0)}
  lv.ch.forEach((h,i)=>{g.save();g.beginPath();g.rect(h.x0,h.y0,h.x1-h.x0,h.y1-h.y0+1);g.clip();drawStone(g,h,this.dp[i].stone>0?LH_(this.dp[i].stone):0);g.restore()});
  const CS=CO,order={coin:0,rock:1,mon:2,hero:3},ord=a=>a.sq?4:order[a.kind];
  for(const a of this.act.slice().sort((p,q)=>ord(p)-ord(q))){if(a.gone)continue;
   if(a.kind==='coin'){const s=CS[a.sp],big=a.sp>2;g.save();g.translate(a.x,a.y);if(a.air||a.path.length)g.rotate(a.rot);g.scale(CSZ,CSZ);g.drawImage(s.c,-s.ax,-s.ay,s.w,s.h);g.restore();
    if(!a.path.length&&((t*1.3+a.slot*.37)%3)<.12){g.fillStyle='#fff';const q=1.5+(big?1:0);g.beginPath();g.moveTo(a.x-3-q,a.y-3);g.lineTo(a.x-3,a.y-3-q);g.lineTo(a.x-3+q,a.y-3);g.lineTo(a.x-3,a.y-3+q);g.fill()}}
   else if(a.kind==='rock')drawRock(g,a.x,a.y,14,a.rot||0);
   else{g.save();g.translate(a.x,a.y);g.scale(AS,AS);if(a.kind==='mon')drawMonster(g,0,0,t,{face:a.face,ph:a.ph,die:a.die});
   else drawHero(g,0,0,t,{face:a.face,walk:a.path.length&&!a.air?a.walk:0,air:a.air,dead:a.dead,cheer:a.cheer,scared:a.scared,tint:a.tint});g.restore()}}
  lv.ch.forEach((h,i)=>{const d=this.dp[i];if(d.w<.02&&d.l<.02&&d.gas<.01)return;g.save();g.beginPath();g.rect(h.x0,h.y0,h.x1-h.x0,h.y1-h.y0+1);g.clip();
   const fy=h.y1-(d.stone>0?LH_(d.stone):0),lh=d.l>0?LH_(d.l):0,wh=d.w>0?LH_(d.w):0;
   drawLiquid(g,h,fy,lh,'l',t,d.slosh);drawLiquid(g,h,fy-lh,wh,'w',t,d.slosh);g.restore();drawGas(g,h,d.gas,t)});
  for(const b of this.blobs){if(b.k==='w'){g.fillStyle='rgba(70,165,250,.92)';dot(g,b.x,b.y,b.r);g.fillStyle='rgba(220,245,255,.8)';dot(g,b.x-b.r*.3,b.y-b.r*.3,b.r*.35)}else{g.fillStyle='#f2531c';dot(g,b.x,b.y,b.r);g.fillStyle='#ffd23f';dot(g,b.x-b.r*.2,b.y-b.r*.2,b.r*.55)}}
  /* pins, drawn over everything like the rods they are */
  lv.pins.forEach((p,i)=>{const v=this.pv[i];if(v.st===2)return;let ox=0,oy=0,al=1;
   if(v.st===1){const u=v.t,e=u<.12?-Math.sin(u/.12*Math.PI)*.012:Math.pow((u-.12)/.88,2);ox=-p.dx*e*260;oy=-p.dy*e*260;al=clamp((1-u)*2.2,0,1)}
   if(v.wig>0){const w=Math.sin(v.wig*40)*2.2*v.wig;ox+=p.dy*w-p.dx*Math.abs(w)*.6;oy+=p.dx*w-p.dy*Math.abs(w)*.6}
   const locked=p.lock>=0&&(!this.st.out[p.lock]||v.un>0),keyOf=lv.pins.findIndex(q=>q.lock===i);
   g.globalAlpha=al;drawPin(g,p.x1+ox,p.y1+oy,p.x2+ox,p.y2+oy,{lock:locked?LCOL[p.lock%4]:null,col:keyOf>=0?LCOL[i%4]:null,key:keyOf>=0});
   if(v.un>0&&!locked){}g.globalAlpha=1});
  this.cues(g);
  this.fx.draw(g);
  /* first level: point at the winning pin */
  if(this.level===1&&!this.arc&&!this.busy()&&this.idle>1.2){const b=analyse(lv,this.st,this.memo).best;if(b>=0){const p=lv.pins[b],pu=(t*1.2)%1;g.strokeStyle=`rgba(255,255,255,${1-pu})`;g.lineWidth=3;g.beginPath();g.arc(p.hx,p.hy,11+pu*16,0,TAU);g.stroke();
    const by=p.hy-30-Math.abs(Math.sin(t*4))*6;g.fillStyle=INK;g.beginPath();g.moveTo(p.hx,by+15);g.lineTo(p.hx-9,by+2);g.lineTo(p.hx+9,by+2);g.fill();g.fillStyle='#ffd23f';g.beginPath();g.moveTo(p.hx,by+12);g.lineTo(p.hx-6,by+3.5);g.lineTo(p.hx+6,by+3.5);g.fill();label(g,'TAP',p.hx,by-7,14,'#ffd23f',INK,4)}}
  g.restore();
  if(this.flash>0&&this.end&&!this.end.win){g.fillStyle=`rgba(255,60,60,${this.flash*.22})`;g.fillRect(0,0,LW,LH)}
  this.fxS.draw(g);
  if(t<1.3&&!cap){const a=clamp((1.3-t)*2.5,0,1),s=1+Math.max(0,.25-t)*2.4;g.globalAlpha=a;g.save();g.translate(LW/2,330);g.scale(s,s);label(g,this.arc?'Pin Drop':'Level '+this.level,0,0,44,'#fff',INK,9);g.restore();g.globalAlpha=1}
  if(this.end){const u=clamp(this.endT/.3,0,1),s=.5+smooth(u)*.5;g.globalAlpha=u;g.save();g.translate(LW/2,88);g.scale(s,s);label(g,this.end.win?'Treasure!':this.end.dead?'Dead end':WHY[this.end.why][0],0,0,34,this.end.win?'#ffd23f':'#ff6b6b',INK,8);g.restore();g.globalAlpha=1}
 },
 /* teaching overlays: name tags for newcomers, the lock-to-key link, what a pressed or hovered pin lets through,
    and why a dead end is one */
 cues(g){const lv=this.lv,t=this.t,link=(p,q,c,al)=>{g.save();g.globalAlpha=al;g.setLineDash([5,6]);g.lineDashOffset=-t*22;g.lineCap='round';g.strokeStyle=INK;g.lineWidth=5.5;g.beginPath();g.moveTo(p.hx,p.hy);g.lineTo(q.hx,q.hy);g.stroke();g.strokeStyle=c;g.lineWidth=2.6;g.stroke();g.restore()};
  if(!this.pulls&&!this.end){const tg=TAGS[this.level]||{},bob=Math.sin(t*3)*1.5;
   lv.ch.forEach(h=>{for(const k in tg)if(h.c[k])label(g,tg[k],h.cx,h.y0+15+bob,13,'#fff',INK,4);if(k8(this.level)&&h.vent)label(g,'GRATE',h.cx,h.y0+17+bob,13,'#fff',INK,4)})}
  lv.pins.forEach((p,i)=>{if(p.lock<0||this.st.out[p.lock])return;const v=this.pv[i],al=Math.max(v.wig>0?1:0,this.level===10&&!this.pulls?.75:0,(this.press===i||this.hov===i)?1:0);if(al>0)link(p,lv.pins[p.lock],LCOL[p.lock%4],al)});
  const f=this.press>=0?this.press:this.hov;
  if(f>=0&&!this.busy()&&!this.st.out[f]){const p=lv.pins[f];g.strokeStyle='rgba(255,255,255,.9)';g.lineWidth=3;g.beginPath();g.arc(p.hx,p.hy,15+Math.sin(t*8),0,TAU);g.stroke();
   if(!(p.lock>=0&&!this.st.out[p.lock])){if(!this.pvw||this.pvw.i!==f||this.pvw.n!==this.pulls){const r=pull(lv,this.st,f);this.pvw={i:f,n:this.pulls,mv:(r.steps[0]&&r.steps[0].moves||[]).filter(m=>m.pin===f&&!m.walk)}}
    const mv=this.pvw.mv,dn=mv.filter(m=>m.k!=='gas'),up=mv.some(m=>m.k==='gas'),has=k=>dn.some(m=>m.k===k),col=has('l')?'#ff8a1c':has('w')?'#59b8ff':has('gold')?'#ffd23f':'#fff',b=Math.sin(t*7)*3;
    if(p.t==='drop'){const cx=(p.gx0+p.gx1)/2,o=up&&dn.length?11:0;if(dn.length)arrow(g,cx-o,p.y-15+b,cx-o,p.y+19+b,col);if(up)arrow(g,cx+o,p.y+15-b,cx+o,p.y-19-b,'#9be15d')}
    else{const y=p.oy1-16;if(dn.length)arrow(g,p.wx-p.sg*(19-b),y-5,p.wx+p.sg*(19+b),y+9,col);if(up)arrow(g,p.wx+p.sg*(19-b),y-18,p.wx-p.sg*(19+b),y-32,'#9be15d')}}}
  if(this.end&&this.end.why==='stuck'){const H=this.hero,cs=this.act.filter(a=>a.kind==='coin'&&!a.gone);if(cs.length){let gx=0,gy=0;for(const a of cs){gx+=a.x;gy+=a.y}gx/=cs.length;gy/=cs.length;gy-=6;
   const hx=H.x,hy=H.y-22,al=clamp(this.endT*3,0,1),mx=(hx+gx)/2,my=(hy+gy)/2,pu=1+Math.sin(t*6)*.06;g.save();g.globalAlpha=al;g.lineCap='round';
   g.setLineDash([7,8]);g.lineDashOffset=-t*20;g.strokeStyle=INK;g.lineWidth=7;g.beginPath();g.moveTo(hx,hy);g.lineTo(gx,gy);g.stroke();g.strokeStyle='#ff6b6b';g.lineWidth=3.4;g.stroke();g.setLineDash([]);
   for(const[x,y,r]of[[hx,hy,30],[gx,gy,40]]){g.strokeStyle=INK;g.lineWidth=7;g.beginPath();g.arc(x,y,r*pu,0,TAU);g.stroke();g.strokeStyle='#ff6b6b';g.lineWidth=3.4;g.stroke()}
   g.translate(mx,my);g.scale(pu,pu);g.fillStyle=INK;dot(g,0,0,17);g.fillStyle='#ff4757';dot(g,0,0,14.5);g.strokeStyle='#fff';g.lineWidth=4.5;g.beginPath();g.moveTo(-6,-6);g.lineTo(6,6);g.moveTo(6,-6);g.lineTo(-6,6);g.stroke();g.restore()}}},
 /* animated card picture for the menu (320x180) */
 art(g,t){coinSprites();const R=rng(11);
  /* a bright sky behind a pale tower, so the card sits with its neighbours instead of reading as a dark slab */
  const sk=g.createLinearGradient(0,0,0,180);sk.addColorStop(0,'#6ab8ee');sk.addColorStop(1,'#cfeefc');g.fillStyle=sk;g.fillRect(0,0,320,180);
  g.fillStyle='rgba(255,255,255,.8)';for(const[cx,cy]of[[4,30],[316,52]]){ell(g,cx,cy,20,7);ell(g,cx+6,cy-6,11,7)}
  g.fillStyle='#63b56a';g.fillRect(0,170,320,10);
  g.fillStyle=INK;rr(g,13,5,294,180,12);g.fill();g.save();rr(g,15,7,290,180,10);g.clip();bricks(g,15,7,290,176,R,'#7b7098','#aaa0c8','#b9b0d6');g.restore();
  g.fillStyle=INK;rr(g,9,1,302,11,5.5);g.fill();g.fillStyle='#5fc46a';rr(g,10.5,2.5,299,8,4);g.fill();g.fillStyle='#8fe08c';rr(g,16,4,288,2.4,1.2);g.fill();
  const A={x0:28,x1:148,cx:88,y0:18,y1:84},B={x0:28,x1:148,cx:88,y0:92,y1:164},C={x0:172,x1:292,cx:232,y0:18,y1:84},D={x0:172,x1:292,cx:232,y0:92,y1:164};
  for(const h of[A,B,C,D]){g.fillStyle=INK;rr(g,h.x0-1.5,h.y0-1.5,123,h.y1-h.y0+3,5);g.fill();g.save();rr(g,h.x0,h.y0,120,h.y1-h.y0,4);g.clip();bricks(g,h.x0-7,h.y0-5,134,90,R,'#2b2446','#40386a','#473f73');g.restore()}
  g.fillStyle='#2b2446';g.fillRect(58,82,60,12);g.fillRect(202,82,60,12);
  const T=5,u=(t%T)/T,p1=clamp((u-.12)/.07,0,1),p2=clamp((u-.5)/.07,0,1),f1=clamp((u-.16)/.16,0,1),f2=clamp((u-.54)/.18,0,1);
  /* right: water drops onto lava and turns it to stone */
  g.save();g.beginPath();g.rect(D.x0,D.y0,120,74);g.clip();drawStone(g,D,f1>.6?(f1-.6)/.4*20:0);drawLiquid(g,D,D.y1,20*(1-clamp((f1-.5)/.4,0,1)),'l',t,0);g.restore();
  g.save();g.beginPath();g.rect(C.x0,C.y0,120,70);g.clip();drawLiquid(g,C,C.y1,22*(1-clamp(f1*2,0,1)),'w',t,.2);g.restore();
  if(f1>0&&f1<.6)for(let k=0;k<9;k++){const v=(f1*2.2+k*.11)%1;g.fillStyle='rgba(70,165,250,.92)';dot(g,212+((k*37)%40),86+v*60,3+k%3)}
  if(f1>.45&&f1<1)for(let k=0;k<6;k++){const v=(f1-.45)/.55;g.globalAlpha=(1-v)*.8;g.fillStyle='#fff';dot(g,190+k*17,146-v*50-(k%3)*8,5+v*8)}g.globalAlpha=1;
  /* left: the treasure pours onto Pip */
  const cs=CO;for(let k=0;k<13;k++){const row=k<5?0:k<9?1:k<12?2:3,n=[5,4,3,1][row],j=k-[0,5,9,12][row],x=88+(j-(n-1)/2)*11.5,y0=78-row*9.3,y1=158-row*9.3,d=clamp(f2*1.9-k*.035,0,1),e=d*d,bo=d>=1?0:0;
   const s=cs[k%6===5?3+k%3:k%3],yy=lerp(y0,y1,Math.min(1,e))-(d>.75&&d<1?Math.sin((d-.75)/.25*Math.PI)*5:0);g.drawImage(s.c,x+(f2>0?14:0)*Math.min(1,d*2)-s.ax,yy-s.ay,s.w,s.h)}
  g.save();g.translate(58,164);g.scale(1.35,1.35);drawHero(g,0,0,t,{face:1,cheer:f2>=.9});g.restore();
  g.save();g.translate(262,84);g.scale(1.3,1.3);if(f1<.02||u>.9)drawMonster(g,0,0,t,{face:-1});g.restore();
  g.globalAlpha=1-p1;drawPin(g,302+p1*60,88,196+p1*60,88);g.globalAlpha=1-p2;drawPin(g,18-p2*60,88,124-p2*60,88);g.globalAlpha=1;
  if(f2>=.9)for(let k=0;k<5;k++){const a=t*3+k*1.26;g.fillStyle='#ffe37a';dot(g,62+Math.cos(a)*22,140+Math.sin(a)*16,1.8)}
 }
};
Game._logic={pull,analyse,gen,params,paramsBig,build,fresh,avail,geo,SEEDS,BIG,layout,fates,canWin};
AP.register('pins',Game,{big:true,title:'Pin Drop',blurb:'A tower cut in half, held together by sliding pins. Pull one and whatever it held back pours down: treasure, water, lava, gas, monsters. Get the gold to Pip the miner without cooking, gassing or feeding him. The whole puzzle is the order.'});
})();
