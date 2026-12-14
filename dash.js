'use strict';
/* Tile and Error: swipe to dash until a wall stops you, scoop up loose planks, and spend them to bridge gaps on the way to the flag.
   Levels are generated with a breadth-first solver over (position, plank count, picked/bridged/crumbled cells, gate, hazard phase),
   so every level is solvable and the minimum number of swipes is known. */
(()=>{
const AP=window.AP;
const{LW,LH,TAU,COL,rnd,rand,clamp,lerp,store,rr,dot,ell,label,sfx,FX,toast,modal,closeModal,hud,setSub,setPill,dock,dockSet}=AP;
const DX=[0,1,0,-1],DY=[-1,0,1,0];/* 0 up, 1 right, 2 down, 3 left */
const TILE=0,GAP=1,CR=2;
function rng(seed){let a=seed>>>0;const f=()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};f.st=()=>a>>>0;return f}

/* ---------- rules (shared by the game, the solver and the test bot) ---------- */
/* out: 0 stopped, 1 reached the flag, 2 fell, 3 zapped. Returns null when the swipe moves nothing. */
function slide(L,s,dir,ev,inf){
 const W=L.W,H=L.H,base=L.base,di=L.di,dt=L.dt;
 let p=s.p,st=s.st,d=s.d,own=false,gate=s.gate,ph=s.ph,moved=0,out=0,hz=-1;
 if(L.patrol){ph=(ph+1)%L.patrol.length;hz=L.patrol[ph]}
 for(let n=0;n<90;n++){
  const x=p%W,y=(p/W)|0,nx=x+DX[dir],ny=y+DY[dir];
  if(nx<0||ny<0||nx>=W||ny>=H)break;
  const q=ny*W+nx,c=base[q];
  if(c==='#'||(c==='G'&&!gate))break;
  if(c>='0'&&c<='3'&&+c!==dir)break;
  const i=di[q];let br=false;
  if(i>=0&&!inf){const t=dt[i];
   if((t===GAP&&d[i]===0)||(t===CR&&d[i]===1)){
    if(st>0){st--;if(!own){d=d.slice();own=true}d[i]=t===GAP?1:2;br=true}
    else if(L.falls){if(ev)ev.push({k:'step',a:p,b:q});p=q;moved++;out=2;break}
    else break}}
  const j=di[p];
  if(j>=0&&!inf&&dt[j]===CR&&d[j]===0){if(!own){d=d.slice();own=true}d[j]=1;if(ev)ev.push({k:'crumble',i:j,c:p})}
  if(br&&ev)ev.push({k:'bridge',i,c:q,v:d[i]});
  if(ev)ev.push({k:'step',a:p,b:q});
  p=q;moved++;
  if(i>=0&&!inf&&dt[i]===TILE&&d[i]===0){if(!own){d=d.slice();own=true}d[i]=1;st++;if(ev)ev.push({k:'pick',i,c:q})}
  if(p===hz){out=3;break}
  if(c==='E'){out=1;break}
  if(c==='S'&&!gate){gate=1;if(ev)ev.push({k:'switch',c:q})}
  if(c==='T'&&L.pads){const o=L.pads[0]===p?L.pads[1]:L.pads[0];if(ev)ev.push({k:'tele',a:p,b:o});p=o;if(p===hz){out=3;break}}
 }
 if(!moved)return null;
 return{p,st,d,gate,ph,out};
}
const skey=s=>s.p+'.'+s.st+'.'+s.gate+'.'+s.ph+'.'+s.d.join('');
const init=L=>({p:L.start,st:0,d:new Array(L.dt.length).fill(0),gate:0,ph:0});
/* o.slack: keep exploring that many swipes past the shortest win to find the most planks you can arrive with.
   o.maxDepth: swipes available. o.inf: pretend planks are unlimited (the "obvious" route). */
function solve(L,s0,o){o=o||{};const lim=o.nodes||20000,seen=new Set([skey(s0)]),Q=[s0],par=[-1],pd=[-1],dep=[0];
 let min=-1,path=null,maxLeft=-1;
 for(let h=0;h<Q.length;h++){const s=Q[h],dp=dep[h];
  if(min>=0&&dp+1>min+(o.slack||0))break;
  if(o.maxDepth!=null&&dp>=o.maxDepth)break;
  for(let dir=0;dir<4;dir++){const r=slide(L,s,dir,null,o.inf);if(!r||r.out>1)continue;
   if(r.out===1){if(min<0){min=dp+1;path=[dir];for(let k=h;par[k]>=0;k=par[k])path.unshift(pd[k]);if(o.slack==null)return{min,path,maxLeft:r.st,nodes:Q.length}}
    if(r.st>maxLeft)maxLeft=r.st;continue}
   const k=skey(r);if(seen.has(k))continue;seen.add(k);Q.push(r);par.push(h);pd.push(dir);dep.push(dp+1);
   if(Q.length>lim)return{min,path,maxLeft,nodes:Q.length,over:true}}}
 return{min,path,maxLeft,nodes:Q.length};
}

/* ---------- level generator ---------- */
function params(n){const L=Math.min(n,24);return{n:L,
 W:L<3?5:L<8?6:7,H:L<2?6:L<5?7:L<11?8:9,
 bars:L<4?1:L<10?2:3,thick:L<6?0:L<14?.3:.45,
 pw:.09+Math.min(L,16)*.006,
 stray:L<3?0:Math.min(6,1+(L/3|0)),
 extra:L<3?8:L<4?3:L<5?4:L<6?3:L<9?2:L<14?1:0,
 arrows:L<6?0:L<12?1:2,crumble:L<7?0:L<13?2:3,gate:L>=9,tele:L>=11,haz:L>=13,falls:L>=8,
 slack:L<6?-1:L<7?8:L<10?6:L<13?5:L<17?4:3,lo:3+(L*.45|0),naive:L>=5,tries:L<3?80:L<7?400:L<10?1500:L<13?8000:20000}}
/* Big boards: about twice the cells (up to 10x13, cells stay 35px+), one or two more rivers with roomier banks between them,
   twice the strays, arrows and cracked floor, and a shortest route about twice as long as the same Small level. */
function bigParams(n){const L=Math.min(n,24),P=params(n);return Object.assign(P,{big:1,
 W:L<3?7:L<8?8:L<14?9:10,H:L<2?9:L<5?10:L<11?12:13,
 bars:L<4?2:L<10?3:4,sp0:L<4?1:0,sp1:L<10?2:1,
 stray:L<2?0:Math.min(12,2+(L/3|0)*2),
 extra:L<3?12:L<4?5:L<5?6:L<6?4:L<9?3:L<14?2:L<20?1:0,
 arrows:L<6?0:L<12?2:4,crumble:L<7?0:L<13?4:6,
 slack:P.slack<0?-1:Math.round(P.slack*1.5),lo:6+(L*.9|0),win:8,ml:2,nodes:90000,rb:80,rc:60,tries:L<3?150:L<7?300:600})}
function build(P,R){
 const ri=(a,b)=>a+Math.floor(R()*(b-a+1));
 const W=P.W,H=P.H,N=W*H,base=new Array(N).fill('.'),di=new Int8Array(N).fill(-1),dt=[];
 const reg=new Array(H).fill(-1),bars=[],gateBar=P.gate?ri(0,P.bars-1):-1;
 let y=1+ri(0,1),last=0;
 for(let b=0;b<P.bars;b++){const th=(b!==gateBar&&R()<P.thick)?2:1;bars.push({y,th,gate:b===gateBar});last=y+th-1;y+=th+1+ri(P.sp0||0,P.sp1==null?1:P.sp1)}
 if(last>H-2)return null;
 {let r=0,b=0;for(let yy=0;yy<H;yy++){if(b<bars.length&&yy===bars[b].y){yy+=bars[b].th-1;b++;r++;continue}reg[yy]=r}}
 const add=(c,t)=>{di[c]=dt.length;dt.push(t)};
 for(let c=0;c<N;c++)if(reg[(c/W)|0]>=0&&R()<P.pw)base[c]='#';
 let th0=0;
 for(const b of bars){
  if(b.gate){const gx=ri(0,W-1);for(let x=0;x<W;x++)base[b.y*W+x]=x===gx?'G':'#';base[(b.y-1)*W+gx]='.';base[(b.y+1)*W+gx]='.'}
  else{for(let k=0;k<b.th;k++)for(let x=0;x<W;x++)add((b.y+k)*W+x,GAP);th0+=b.th}}
 const pick=f=>{const a=[];for(let c=0;c<N;c++){const r=reg[(c/W)|0];if(r>=0&&base[c]==='.'&&di[c]<0&&(!f||f(r,c)))a.push(c)}return a.length?a[ri(0,a.length-1)]:-1};
 const exit=pick(r=>r===0);if(exit<0)return null;base[exit]='E';
 const start=pick(r=>r===P.bars);if(start<0)return null;base[start]='s';
 if(P.gate){const c=pick(r=>r===gateBar+1);if(c<0)return null;base[c]='S'}
 for(let k=0;k<P.stray;k++){const c=pick();if(c>=0)add(c,GAP)}
 const lastBar=bars[bars.length-1];let nt=th0+Math.ceil(P.stray*.6)+P.extra;
 if(!lastBar.gate)for(let k=0;k<lastBar.th;k++){const c=pick(r=>r===P.bars);if(c>=0){add(c,TILE);nt--}}
 for(let k=0;k<nt;k++){const c=pick();if(c>=0)add(c,TILE)}
 for(let k=0;k<P.arrows;k++){const c=pick();if(c>=0)base[c]=String(ri(0,3))}
 for(let k=0;k<P.crumble;k++){const c=pick();if(c>=0)add(c,CR)}
 let pads=null;
 if(P.tele){const a=pick();if(a>=0){const ra=reg[(a/W)|0],b=pick(r=>r!==ra);if(b>=0){base[a]=base[b]='T';pads=[a,b]}}}
 let patrol=null;
 /* the spark patrols three plain floor cells in a row (never water, void or pads); a level that should have one but has no room is rejected */
 if(P.haz){const ok=q=>base[q]==='.'&&di[q]<0&&q!==start,a=[];for(let yy=0;yy<H;yy++)if(reg[yy]>=0)for(let x0=0;x0<=W-3;x0++){const c=yy*W+x0;if(ok(c)&&ok(c+1)&&ok(c+2))a.push(c)}
  if(!a.length)return null;const c=a[ri(0,a.length-1)];patrol=[c,c+1,c+2,c+1]}
 base[start]='.';
 return{W,H,base,di,dt,start,exit,falls:P.falls,patrol,pads};
}
function replay(L,path,ev){let s=init(L);for(const d of path){const x=slide(L,s,d,ev);if(!x)return 0;if(x.out)return x.out;s=x}return 0}
const TG={3:.72,4:.52};
/* share of wins for a player who never takes a dash marked fall/zap but otherwise picks at random: the dial the curve is tuned on from level 5 */
const CG=n=>n<5?0:Math.max(.02,.62*Math.pow(.8,n-5));
function careful(L,R){let s=init(L),n=0;const cap=L.cap||L.rc||30;while(n<cap){let w=0,m=[];for(let d=0;d<4;d++){const r=slide(L,s,d);if(!r)continue;if(r.out===1)w=1;else if(!r.out)m.push(r)}if(w)return true;if(!m.length)return false;s=m[Math.floor(R()*m.length)];n++}return false}
function gen(n,salt,big){
 const P=big?bigParams(n):params(n),R=rng((n*7919+(salt||0)*104729+17+(big?55555:0))>>>0);let best=null,bs=-1e9;
 const NO=P.nodes||16000,WN=P.win||4,ML=P.ml||1,sq=big?2:1,NB=big?200:120,NC=big?200:150;
 for(let at=0;at<P.tries||(!best&&at<5000);at++){
  const seed=R.st(),L=build(P,R);if(!L)continue;L.seed=seed;if(big){L.rb=P.rb;L.rc=P.rc}
  const s0=init(L),sl=P.slack<0?3:P.slack,r=solve(L,s0,{slack:sl,nodes:NO});
  if(r.min<0||r.over)continue;
  const rn=solve(L,s0,{inf:true,nodes:NO});
  const fails=rn.min>0&&replay(L,rn.path)!==1;
  const ev=[];replay(L,r.path,ev);
  const has=k=>ev.some(e=>e.k===k)?1:0,used=has('switch')+has('tele')+has('crumble')+(L.patrol&&ev.some(e=>e.k==='step'&&L.patrol.includes(e.b))?2:0);
  const hard=r.min>=P.lo&&r.min<=P.lo+WN&&(!P.naive||(fails&&r.min>rn.min));
  L.cap=P.slack<0?0:r.min+P.slack;
  let sc=n<3?r.maxLeft*4-Math.abs(r.min-(3+n)*sq)*3-(fails?10:0):(hard?100:0)-Math.abs(r.min-(P.lo+WN/2))*3+used*4+(fails?6:0)-(n>=5?Math.max(0,r.maxLeft-ML)*3:0);
  if(TG[n]){const R2=rng(at*131+n*7+1);let w=0;for(let i=0;i<NB;i++)if(bot(L,R2))w++;sc-=Math.abs(w/NB-Math.pow(TG[n],sq))*160}
  if(n>=5&&hard&&sc+1>bs){const R2=rng(at*131+n*7+1),T=Math.pow(CG(n),sq);let w=0;for(let i=0;i<NC;i++)if(careful(L,R2))w++;L.cw=w/NC;sc-=Math.min(60,Math.abs(Math.log((w/NC+.01)/(T+.01)))*22)}
  if(sc>bs){bs=sc;best=L;L.min=r.min;L.sol=r.path;L.maxLeft=r.maxLeft;L.cap=P.slack<0?0:r.min+P.slack;L.naive=rn.min;L.naiveFails=fails;L.hard=hard}
 }
 return best;
}
/* Baked levels. gen() is a search of up to 20000 layouts (seconds on a phone), so it runs offline in node; each number below is the
   generator state that rebuilds the layout gen(n,0) picked for level n (BAKE[n-1]), plus two extra picks gen(n,1), gen(n,2) per level 1-14 for arcade
   variety (ARCB). Runtime only calls build() once and solves that one layout. Past level 30, levels 21-30 come back mirrored. */
const BAKE=[890939191,2163696135,3457352567,577590530,752181376,2519157857,2271822619,1289706183,1599686348,1746110585,566114491,1216958781,2251230094,2452492181,544584608,2691277964,2579414251,2368806003,4195270053,599235080,3528470437,673481651,660393355,1085493743,989400988,1803157983,1636922400,1935124475,4086745050,3305409988],
 ARCB=[[3384750603,1128430040],[615888948,466297089],[3476268720,4134199441],[1416835147,3182079026],[2641648825,42048046],[2158930983,1456597251],[1264162,124091076],[2579024645,3954167873],[2791118437,32276608],[2029578880,2977875619],[2057280614,3928889041],[39355686,435673677],[1221972986,2073595203],[2571628592,3428252623]];
function mirror(L){const W=L.W,N=W*L.H,m=c=>((c/W)|0)*W+(W-1-c%W),base=new Array(N),di=new Int8Array(N);
 for(let c=0;c<N;c++){const b=L.base[c];base[m(c)]=b==='1'?'3':b==='3'?'1':b;di[m(c)]=L.di[c]}
 return{W,H:L.H,base,di,dt:L.dt,start:m(L.start),exit:m(L.exit),falls:L.falls,patrol:L.patrol&&L.patrol.map(m),pads:L.pads&&L.pads.map(m)}}
function baked(n,seed,flip){const P=params(n);let L=build(P,rng(seed));if(!L)return null;if(flip)L=mirror(L);
 const r=solve(L,init(L),{slack:P.slack<0?3:P.slack,nodes:16000});if(r.min<0)return null;
 L.min=r.min;L.sol=r.path;L.maxLeft=r.maxLeft;L.cap=P.slack<0?0:r.min+P.slack;L.seed=seed;return L}
/* Big levels: random layouts this size are rarely both solvable and long, so each one was grown offline in node: gen(n,0,true) picks a
   start, then a hill-climb swaps cells and moves walls, keeping only layouts the solver still wins, aiming for about twice the Small
   route and a careful-random-player win rate near the square of the Small one (two Small puzzles in a row). Stored as the whole layout,
   one character per cell ('.' floor '#' wall 'E' flag 's' start 'S' button 'G' gate 'T' pad '0'-'3' arrow 'w' water 'p' plank 'c' cracked
   'z' first cell of the spark's patrol), with the shortest route and the most planks you can arrive with, so it starts with no search.
   Past level 30, Big levels 21-30 come back mirrored too. */
const BAKEB=[['E.ppp.pwwwwwww##.....p.....#wwwwwww..p#pp.#...#p.s.p..p.#pp#.p.',6,6],
 ['pppppE.wwwwwww...w..#.p.ppp..#.....wwwwwww#..p#..p.##.#.ps.p#wpp#.p.#.',8,7],
 ['E...ww.#p..w..#.wwwwwwww..#.p.#.#...#p..wwwwwwww#.s#pp#p..........w.#.#p..#ppp..',10,2],
 ['.#..ppEp....ww..wwwwwwww##..p...wwwwwwwwp#p.....#...#.w.wwwwwwww.ppp#wps.pp....#',10,2],
 ['......ppE.p####.wwwwwwww##.w....w....p..wwwwwwww..p.##..wwwwwwww...w..p..#w##.#.p##p....#.p#s.p.',12,2],
 ['.w..p..Ewwwwwwwwwwwwwwww...p..##wwwwwwwwpw#.w.pwp..p....p###...#wwwwwwwwp0#2.....#.#p#s##p.pw#w#',12,1],
 ['ppE...w#wwwwwwww.#p.##..wwwwwwww.p.p#.w2....c..p#.cp#w#cwwwwwwww.p2w##w..#..p.w.#.###c#...p.s.#.',13,2],
 ['.E...w#p.wwwwwwwwwpp..#.##..#..wc.##.##..##..wwwwwwwww..p.....#wwwwwwwww#c.scw##w.p.##.cp..#.p1.#.1wp#.pw.p.',14,0],
 ['#w#c.pE.p.#Gp##0#.#..3....#w.wp.w.w.cS...#...wwwwwwwwww.##.#..#.##pppw.#wwwwwwwwwwwwwwwwww#.wcspc.#.##.#p..p',16,2],
 ['#.#p....Ewwwwwwwww.##www#c##.#w..#G#.p#p..S..wwwwwwwww.wc..#..pwwwwwwwwww.#.3pp..psp....w###.#..pw##.##p0c#c',16,2],
 ['p.#.GE##.wwwwwwwwwwwwwwwwww.pcT..cp###ww.#p..wwwwwwwww.1##p..#.....w##w.#T..ppp..cp.S.c..#wwwwwwwwwp#.sww#p#...ww.2##',16,0],
 ['0.wpEc##.wwwwwwwwwp.2w..#..wwwwwwwwww#c.p.#p.wwwwwwwwww1#cp..T..p.G##p.p.p.##.ps.##.w.#.Sc#.w.w#..#w#..2T...#.w.w##p.',18,1],
 ['.p..ww#.#.#c.pcEc...p#pc.#.#z..###p#0.#c.S0#Gwwwwwwwwww..##..##wwwwwwwww.p.pwp..#cw2Tp.3.wwwwwwwwww#.wps.#.#ww..T.pw#',18,1],
 ['.#c3Ep.w.#c.#...#cw.wwwwwwwwww....#w.#.p###wwpp.0wwwwwwwwwww..#2.####.wwwwwwwwww####..T#w#w#c#0###w..z...c.S.p..#.s#w.pGppc.#p#p.T',19,2],
 ['.p.Ew..#wwwwwwwwwwwwwwwwwwwwwwwc#ww.1.w.wwwwwwwwww.##...c.#.T.p#c#1w#.pp0pw#cpG.#p..wz..S0wwwwwwwwwwwp###sT......#p#.w#.pp#..cpc#p',20,2],
 ['###.pT.wEcwwwwwwwwww#p#.Sp.wpww#.1#cp.c##0.p.p#cc.wwwwwwwwww1T#...w#.#2w.#.#pw..wwwwwwwwwwwwwwwwwwwwww.w#.p#s..#pp.Gz..p.#p#c..w#w',22,0],
 ['#E.ppww.#wwwwwwwwwww..w.#3cc..wwwwwwwwwwwwwwwwwwwwc#G##w#..#wwwwwwwwwwSppc.#10wp..cT.p1##p.s.##ppw.#p#.p.p#w#..#.c.#ww##z..pw.T#w#',22,0],
 ['#c..T.#E.c#wGp#p.#c.wwwwwwwwww.w#p#Twcw2wwwwwwwwwww.pcw#.pwwwwwwwwwwww#2w.##p.w.z..#...#..S.#..w#p1#p#c.#.w#p.p#...ps..#...p.###1.',24,0],
 ['cEw#.###p.#..wcc#T.#wwwwwwwwww##.p#ww.##wwwwwwwwwwpw#.z...##p..0#S..###p.pp..Gw.##0#w#.wwwwwwwwwwwwwp.c.#.spppwwT.p.###3#c##..#3c.',24,0],
 ['E#.#.T##2#wwwwwwwwww#S.cw#z..##..w#.p#p#.p3.#.ww..wwwwwwwwwwcp#ccwp#.wwwwwwwwwwwwwwwwwwwww##ww#w.s#1pw#c##w.pcp.p.Gp...T3w##p###p.',25,1],
 ['pw.#G#wwE#wwwwwwwwww.2.p.z..c#wwwwwwwwww##p###c.wwp.#c...#ww#Twc#..p#pp.pSp#3c.w2.w##.#.##wwwwwwwwww....p#.w.##.#s.w.#..c#T.p2#.##',27,0],
 ['.Ec.#..T#.wwwwwwwwww#.#w.pS..p2###.p2#.#c#.w#p.p.pwwwwwwwwww.c#0....#wwwwwwwwwww.w.##.pw.G###p.#c#c##p##.#p.pc.Tw#z...2#ww..sw#www',26,1],
 ['wE..##Tpw3wwwwwwwwww#c1p.#.#.wwwwwwwwwwww..w.#.cp#wwwwwwwwww#wc.#p#w.0cz...#.pc#.#w.c#..TS#p#..p.p#.pG0.ww.##.#w..#wp.#s.p.##.....',28,0],
 ['wwpEz..#cwwwwwwwwwww.2####.1.wwwwwwwwwww#w..#Tw###wppw......#wc.wp#.#S.w..#T.c.cwwwwwwwwww#...#.ps.c.##.p20.G#.###pp...#pcw#.p#.p#',26,0],
 ['.ww#w.2.1#..E.Sz..####.##p.pc#.##c####.wwwwwwwwwww##T....p2...#ccwwpw.wwwwwwwwww#w##wcwGp.3#pp#w##p#wwwwwwwwww.#.w...ps#.#Tp..c#.p',26,1],
 ['##0wz..Ecwwwwwwwwwww#GT.#w.#3c#.#.wp#.##wwwwwwwwww#..Scc2#.w##.wwp.ww.#p.#w#.p#c.T##w#....wwwwwwwwwwwwwwwwwwww.3..spp.wpcppp..p#p.',29,0],
 ['pEwz.....wwwwwwwwwww#.w#.wpwwcwwwwwwwwwwwwwwwwwwww#.w#.cwwp.wwwwwwwwwwwwwwwwwwww.w##c.GwwT.#p####.pc2T.0p1#cp..##.Spp#s.p.pc3.pp.#',27,0],
 ['cw.#GpE.#.wwwwwwwwww##2pT#c##0#p.c##p###w#pS#c.##.wwwwwwwwwww#...pwww#wwwwwwwwww.1..s..w.#.c.#wcw.#...p#.T#w#.pp3w.pp.##w...#z...#',28,1],
 ['#p..pwEw3#wwwwwwwwwwwwwwwwwwww#...#p#p##w##.z...c.wwwwwwwwwwc..wc.T.#.ww.###pSwp1#cw.ww#cpwwwwwwwwww#..#ppGTp..#.w##.0pc#w1.#sp.##',28,1],
 ['w#T0.###Ep.#.p#.#w..wwwwwwwwwwc.p.#.#.3##wpp#c#GSww###p..w.0..3.wz...#wwwwwwwwww##ww.#..#cwwwwwwwwwwwwwwwwwwww##pppwTcsppcw.c#.p#w',22,1]];
function decodeBig(n,code){const P=bigParams(n),W=P.W,H=P.H,N=W*H;if(!code||code.length!==N)return null;
 const base=new Array(N),di=new Int8Array(N).fill(-1),dt=[],T=[];let start=-1,exit=-1,patrol=null;
 for(let c=0;c<N;c++){let ch=code[c];
  if(ch==='w'||ch==='p'||ch==='c'){di[c]=dt.length;dt.push(ch==='w'?GAP:ch==='p'?TILE:CR);ch='.'}
  else if(ch==='s'){start=c;ch='.'}else if(ch==='z'){patrol=[c,c+1,c+2,c+1];ch='.'}
  else if(ch==='E')exit=c;else if(ch==='T')T.push(c);
  base[c]=ch}
 if(start<0||exit<0)return null;
 return{W,H,base,di,dt,start,exit,falls:P.falls,patrol,pads:T.length===2?T:null}}
function bakedBig(n,e,flip){let L=decodeBig(n,e[0]);if(!L)return null;if(flip)L=mirror(L);const P=bigParams(n);
 L.min=e[1];L.maxLeft=e[2];L.cap=P.slack<0?0:e[1]+P.slack;L.big=1;return L}
function level(n,v,big){/* v: arcade variant number, 0 for solo */
 if(big){const B=BAKEB.length;if(n>B){const k=n-B-1,b=B-10+k%10;return bakedBig(b+1,BAKEB[b],((k/10|0)+1)%2===1)||gen(n,0,true)}
  return bakedBig(n,BAKEB[n-1],false)||gen(n,0,true)}
 if(n>BAKE.length){const k=n-BAKE.length-1,b=BAKE.length-10+k%10;return baked(b+1,BAKE[b],((k/10|0)+1)%2===1)||gen(n,0)}
 if(!v)return baked(n,BAKE[n-1],false)||gen(n,0);
 const opts=[BAKE[n-1]].concat(ARCB[n-1]||[]),seed=opts[v%opts.length];return baked(n,seed,(v>>2)%2===1)||gen(n,v)}
/* random-walk bot used to prove the curve in tests */
function bot(L,R){let s=init(L),n=0,g=0;const cap=L.cap||L.rb||40;while(n<cap&&g++<400){const x=slide(L,s,Math.floor(R()*4));if(!x)continue;n++;if(x.out===1)return true;if(x.out)return false;s=x}return false}

/* ---------- drawing helpers ---------- */
function drawPlank(g,x,y,w,h){
 g.fillStyle='#7a4312';rr(g,x-w/2-1.2,y-h/2-1.2,w+2.4,h*1.4+2.4,h*.42);g.fill();
 g.fillStyle='#c97a22';rr(g,x-w/2,y-h/2+h*.4,w,h,h*.36);g.fill();
 g.fillStyle='#ffb84a';rr(g,x-w/2,y-h/2,w,h,h*.36);g.fill();
 g.fillStyle='rgba(255,255,255,.45)';rr(g,x-w/2+w*.1,y-h/2+h*.16,w*.46,h*.2,h*.1);g.fill();
}
function drawRunner(g,x,y,s,o){
 const dir=o.dir==null?2:o.dir,t=o.t||0,n=o.st||0,m=Math.min(n,10);
 g.save();g.translate(x,y);
 if(!o.noShadow){g.fillStyle='rgba(30,20,50,.24)';ell(g,0,s*.3,s*.3*(o.sc==null?1:o.sc),s*.1)}
 const sc=o.sc==null?1:o.sc;g.translate(0,s*.3);g.scale(sc*(o.sx||1),sc*(o.sy||1));g.translate(0,-s*.3);
 if(o.rot)g.rotate(o.rot);
 const by=-s*.03,ft=o.run?Math.sin(t*26)*s*.05:0;
 g.fillStyle='#2b1d3a';ell(g,-s*.13,s*.27+ft,s*.11,s*.07);ell(g,s*.13,s*.27-ft,s*.11,s*.07);
 g.fillStyle='#ff9f1a';ell(g,-s*.13,s*.26+ft,s*.085,s*.048);ell(g,s*.13,s*.26-ft,s*.085,s*.048);
 g.fillStyle='#2b1d3a';ell(g,0,by,s*.315,s*.335);
 g.fillStyle='#ff5d73';ell(g,0,by,s*.275,s*.295);
 g.fillStyle='#e8405a';ell(g,s*.06,by+s*.08,s*.2,s*.19);
 g.fillStyle='#ff5d73';ell(g,-s*.02,by,s*.22,s*.24);
 if(dir!==0){g.fillStyle='#ffe3e8';ell(g,DX[dir]*s*.05,by+s*.12,s*.16,s*.13)}
 g.fillStyle='rgba(255,255,255,.4)';ell(g,-s*.12,by-s*.17,s*.07,s*.04);
 const fx=DX[dir]*s*.09,fy=by-s*.05+(dir===2?s*.03:0);
 if(dir!==0){
  const ex=dir===1||dir===3?s*.075:s*.1;
  g.fillStyle='#fff';dot(g,fx-ex,fy,s*.075);dot(g,fx+ex,fy,s*.075);
  g.fillStyle='#2b1d3a';dot(g,fx-ex+DX[dir]*s*.03,fy+(dir===2?s*.02:0),s*.04);dot(g,fx+ex+DX[dir]*s*.03,fy+(dir===2?s*.02:0),s*.04);
  g.fillStyle='#ffb400';g.beginPath();g.moveTo(fx-s*.05+DX[dir]*s*.04,fy+s*.07);g.lineTo(fx+s*.05+DX[dir]*s*.04,fy+s*.07);g.lineTo(fx+DX[dir]*s*.1,fy+s*.14);g.closePath();g.fill();
 }
 g.strokeStyle='#2ed573';g.lineWidth=s*.07;g.lineCap='round';g.beginPath();g.ellipse(0,by-s*.13,s*.26,s*.11,0,Math.PI*1.08,Math.PI*1.92);g.stroke();
 if(dir===0){g.fillStyle='#2ed573';ell(g,0,by-s*.02,s*.05,s*.05);g.strokeStyle='#25b862';g.lineWidth=s*.05;g.beginPath();g.moveTo(0,by);g.lineTo(-s*.08,by+s*.14);g.moveTo(0,by);g.lineTo(s*.07,by+s*.15);g.stroke()}
 for(let k=0;k<m;k++){const w=Math.sin(t*8+k*.8)*(o.wob||0)*(k+1)*s*.014+(o.lx||0)*(k+1);drawPlank(g,w,by-s*.4-k*s*.1+(o.ly||0)*(k+1)*.4,s*.5,s*.095)}
 g.restore();
 if(n>0&&o.badge)label(g,String(n),x+s*.4,y-s*.36-m*s*.06,Math.max(13,s*.32),'#fff','#2b1d3a',4);
}
function drawFlag(g,x,y,s,t){
 g.fillStyle='rgba(30,20,50,.22)';ell(g,x,y+s*.18,s*.16,s*.06);
 g.strokeStyle='#2b1d3a';g.lineWidth=s*.11;g.lineCap='round';g.beginPath();g.moveTo(x,y+s*.16);g.lineTo(x,y-s*.72);g.stroke();
 g.strokeStyle='#f4f1ff';g.lineWidth=s*.055;g.beginPath();g.moveTo(x,y+s*.16);g.lineTo(x,y-s*.72);g.stroke();
 g.beginPath();g.moveTo(x,y-s*.72);for(let i=1;i<=6;i++){const u=i/6;g.lineTo(x+u*s*.5,y-s*.72+Math.sin(t*5+u*4)*s*.035*u+u*s*.03)}
 for(let i=6;i>=0;i--){const u=i/6;g.lineTo(x+u*s*.5,y-s*.4+Math.sin(t*5+u*4)*s*.035*u-u*s*.03)}g.closePath();
 g.fillStyle='#2ed573';g.fill();g.strokeStyle='#2b1d3a';g.lineWidth=2;g.lineJoin='round';g.stroke();
 g.fillStyle='#ffc312';dot(g,x,y-s*.76,s*.06);
}
function star(g,x,y,r,on){g.beginPath();for(let i=0;i<10;i++){const a=-Math.PI/2+i*Math.PI/5,q=i%2?r*.46:r;g.lineTo(x+Math.cos(a)*q,y+Math.sin(a)*q)}g.closePath();g.fillStyle=on?'#ffc312':'rgba(255,255,255,.18)';g.fill();g.strokeStyle=on?'#2b1d3a':'rgba(255,255,255,.25)';g.lineWidth=2;g.lineJoin='round';g.stroke()}
const ICON_UNDO='<path d="M9 7L4 12l5 5M4 12h10a5 5 0 0 1 0 10h-2" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" transform="translate(0 -3)"/>';
const TIPS={1:'Swipe to dash. Planks bridge the water',2:'You only stop at walls. Bridges stay down',3:'The rings show where each dash will stop',4:'Each water tile eats one plank. Stock up first',5:'Planks run short now. Pick your route',6:'One-way arrows, and swipes are now limited',7:'Cracked floor breaks after one crossing',8:'The void! No plank means you fall',9:'Hit the red button to drop the gate',11:'Purple pads warp you across',13:'The spark hops each swipe. Avoid the !'};

/* ---------- the game ---------- */
const Game={
 cache:{},
 bestLine(){const b=store.get('dashBest',0);return b?'Most spare planks '+b:''},
 begin(arc){this.arc=arc||null;this.level=arc?clamp(Math.round(1+(arc.level-1)*.75),1,14):/* arcade climbs slower: round 4 plays level 3, round 8 level 6, so a round stays under a minute */store.get(this.lk(),1);this.salt=arc?rnd(1,999999):0;this.arcL=null;this.setup()},
 /* Big boards come from the menu's Small / Big switch; AP.big() is always false in arcade runs */
 isBig(){return!this.arc&&!!(AP.big&&AP.big())},
 lk(){return this.isBig()&&AP.lvKey?AP.lvKey('dash'):'dashLevel'},
 setup(){
  const n=this.level,big=this.isBig(),ck=(big?'B':'')+n;let L;
  if(this.arc)L=this.arcL||(this.arcL=level(n,this.salt));else L=this.cache[ck]||(this.cache[ck]=level(n,0,big));
  this.L=L;this.s=init(L);this.v={d:this.s.d.slice(),st:0,gate:0};
  this.cs=Math.min(56,Math.floor(372/L.W),Math.floor(464/L.H));this.ox=(LW-L.W*this.cs)/2;this.oy=92+(470-L.H*this.cs)/2;
  this.rx=this.X(L.start);this.ry=this.Y(L.start);this.dir=2;this.run=false;
  this.q=[];this.pend=null;this.buf=-1;this.swipes=0;this.over=false;this.why='';this.win=null;this.endT=0;this.endFn=null;
  this.t=0;this.sq=0;this.sqDir=0;this.wob=.3;this.shake=0;this.fallU=0;this.zapU=0;this.nud=0;this.nudDir=0;
  this.pop=new Array(L.dt.length).fill(0);this.gateH=1;
  this.hzA=L.patrol?L.patrol[0]:-1;this.hzB=this.hzA;this.hzU=1;
  this.fx=new FX();this.drag=null;this.hold=false;this._lk=null;this.hist=[];this.undos=this.arc?0:3;
  hud('Tile and Error',(L.big?'Big · ':'')+'Level '+n);this.pill();
  if(!this.arc)dock([{id:'undo',label:'Undo',icon:ICON_UNDO,n:this.undos,fn:()=>this.undo(),aria:'Take back the last dash'}]);
  if(!this.arc&&TIPS[n])toast(TIPS[n]);
 },
 X(c){return this.ox+(c%this.L.W+.5)*this.cs},
 Y(c){return this.oy+(((c/this.L.W)|0)+.5)*this.cs},
 pill(){const L=this.L;setSub((L.big?'Big · ':'')+'Level '+this.level+(L.cap?'':' · '+this.swipes+' swipes'));if(L.cap){const left=L.cap-this.swipes;setPill(left+(left===1?' swipe':' swipes'),left<=2)}else setPill('Planks '+this.v.st)},
 down(p){this.drag={x:p.x,y:p.y};this.hold=true},
 lands(){const k=skey(this.s);if(this._lk===k)return this._lv;this._lk=k;const a=[];for(let d=0;d<4;d++){const ev=[],r=slide(this.L,this.s,d,ev);if(r)a.push({d,r,cells:ev.filter(e=>e.k==='step').map(e=>e.b),tele:ev.some(e=>e.k==='tele'),cost:ev.filter(e=>e.k==='bridge').length})}return this._lv=a},
 move(p){const d=this.drag;if(!d)return;const dx=p.x-d.x,dy=p.y-d.y;if(dx*dx+dy*dy<16*16)return;this.drag=null;this.swipe(Math.abs(dx)>Math.abs(dy)?(dx>0?1:3):(dy>0?2:0))},
 up(){this.drag=null;this.hold=false},
 key(k,on){const m={ArrowUp:0,ArrowRight:1,ArrowDown:2,ArrowLeft:3,w:0,d:1,s:2,a:3,W:0,D:1,S:2,A:3}[k];if(m==null)return false;if(on)this.swipe(m);return true},
 swipe(dir){
  if(this.over||this.win)return;
  if(this.q.length||this.pend!=null){this.buf=dir;return}
  const L=this.L,ev=[],r=slide(L,this.s,dir,ev);
  if(!r){this.dir=dir;this.nud=1;this.nudDir=dir;sfx.nope();return}
  this.hist.push({s:this.s,swipes:this.swipes});
  if(L.patrol){this.hzA=L.patrol[this.s.ph];this.hzB=L.patrol[r.ph];this.hzU=0}
  this.s={p:r.p,st:r.st,d:r.d,gate:r.gate,ph:r.ph};this.swipes++;this.dir=dir;
  let first=true;
  for(const e of ev){e.dir=dir;e.dur=e.k==='step'?(first?.075:.042):e.k==='bridge'?.075:e.k==='tele'?.1:0;if(e.k==='step')first=false;this.q.push(e)}
  if(r.out===0)this.q.push({k:'bump',dir,dur:.13});
  else if(r.out===2)this.q.push({k:'fall',dur:.6});
  else if(r.out===3)this.q.push({k:'zap',dur:.5});
  this.pend=r.out;this.pill();
 },
 undo(){
  if(this.undos<=0||this.win||this.q.length||!this.hist.length){sfx.nope();return}
  const h=this.hist.pop();this.s=h.s;this.swipes=h.swipes;this.v={d:h.s.d.slice(),st:h.s.st,gate:h.s.gate};
  this.rx=this.X(h.s.p);this.ry=this.Y(h.s.p);this.over=false;this.why='';this.endT=0;this.endFn=null;this.pend=null;this.buf=-1;this.fallU=0;this.zapU=0;this.run=false;
  if(this.L.patrol){this.hzA=this.hzB=this.L.patrol[h.s.ph];this.hzU=1}
  this.gateH=h.s.gate?0:1;closeModal();dockSet('undo',--this.undos);sfx.whoosh();this.pill();
 },
 evStart(e){const L=this.L,cs=this.cs,v=this.v;
  if(e.k==='step'){this.run=true;this.dir=e.dir}
  else if(e.k==='bridge'){v.st--;v.d[e.i]=e.v;this.pop[e.i]=1;sfx.tap();this.fx.puff(this.X(e.c),this.Y(e.c),'rgba(255,255,255,.8)',4,40,4);this.pill()}
  else if(e.k==='crumble'){v.d[e.i]=1;sfx.tick();this.fx.burst(this.X(e.c),this.Y(e.c),['#d9b48a','#b98d5e','#8f6a42'],8,90)}
  else if(e.k==='pick'){v.d[e.i]=1;v.st++;sfx.pop(v.st*1.6);this.wob=1;this.fx.text(this.X(e.c),this.Y(e.c)-cs*.7,'+1','#ffd27a',15,.5);this.pill()}
  else if(e.k==='switch'){v.gate=1;sfx.go();this.fx.ring(this.X(e.c),this.Y(e.c),cs*.4,'#2ed573',.7)}
  else if(e.k==='tele'){sfx.whoosh();this.fx.ring(this.X(e.a),this.Y(e.a),cs*.4,'#c9a0ff',.7);this.fx.ring(this.X(e.b),this.Y(e.b),cs*.4,'#c9a0ff',.7)}
  else if(e.k==='bump'){this.run=false;this.sq=1;this.sqDir=e.dir;this.wob=1;sfx.park();this.fx.puff(this.rx+DX[e.dir]*cs*.4,this.ry+DY[e.dir]*cs*.3+cs*.15,'rgba(255,255,255,.85)',5,46,4)}
  else if(e.k==='fall'){this.run=false;sfx.whoosh()}
  else if(e.k==='zap'){this.run=false;this.shake=.4;sfx.nope();this.fx.burst(this.rx,this.ry,['#ffe14d','#fff','#ff9f1a'],18,200)}
 },
 evProg(e){const u=e.t/e.dur;
  if(e.k==='step'){this.rx=lerp(this.X(e.a),this.X(e.b),u);this.ry=lerp(this.Y(e.a),this.Y(e.b),u)}
  else if(e.k==='fall')this.fallU=u;else if(e.k==='zap')this.zapU=u;
 },
 evEnd(e){
  if(e.k==='step'){this.rx=this.X(e.b);this.ry=this.Y(e.b)}
  else if(e.k==='tele'){this.rx=this.X(e.b);this.ry=this.Y(e.b)}
  else if(e.k==='fall')this.fallU=1;else if(e.k==='zap')this.zapU=1;
 },
 settle(o){const L=this.L;this.run=false;
  if(o===1){this.win={t:0,built:0,left:this.v.st};this.buf=-1;sfx.win();this.fx.confetti();return}
  if(o===2)return this.lose('fall');
  if(o===3)return this.lose('zap');
  if(L.cap&&this.swipes>=L.cap)return this.lose('cap');
  const NS=L.big?60000:20000,r=solve(L,this.s,{maxDepth:L.cap?L.cap-this.swipes:null,nodes:NS});
  if(r.min<0&&!r.over){/* say what actually blocks: the spark's timing, the swipe count, or planks */
   const md=L.cap?L.cap-this.swipes:null;this.stuckWhy=L.patrol&&solve(Object.assign({},L,{patrol:null}),this.s,{maxDepth:md,nodes:NS}).min>=0?'spark':L.cap&&solve(L,this.s,{nodes:NS}).min>=0?'swipes':'planks';
   return this.lose('stuck')}
  if(this.buf>=0){const b=this.buf;this.buf=-1;this.swipe(b)}
 },
 lose(why){this.over=true;this.why=why;this.buf=-1;this.endT=why==='stuck'?.75:why==='cap'?1.1:.35;
  this.endFn=()=>{sfx.lose();
   if(this.arc){AP.arcade.end(false);return}
   const T={fall:['Into the void','You dashed over the edge with no plank to lay.'],zap:['Zapped','You slid straight into the spark. It hops once per swipe, so count ahead.'],cap:['Out of swipes','The flag was still out of reach. The best route takes '+this.L.min+' swipes.'],stuck:['No route left. Undo?',{spark:'The spark is now out of step with you: it hops once per swipe, and every way to the flag runs into it. Spend a swipe earlier to shift its timing. ',swipes:'That dash left too few swipes to reach the flag. ',planks:'That dash left too few planks to reach the flag. '}[this.stuckWhy||'planks']+(this.undos>0?'Take it back and try another way.':'No undos left, so start the level over.')]}[why];
   const cu=this.undos>0&&this.hist.length,b=[];
   if(cu&&why==='stuck')b.push({t:'Undo last dash ('+this.undos+' left)',p:1,ad:false,f:()=>this.undo()});
   b.push({t:why==='stuck'?'Restart level':'Try again',p:!(cu&&why==='stuck'),ad:why!=='stuck',f:()=>this.setup()});
   if(cu&&why!=='stuck')b.push({t:'Undo last dash',ad:false,f:()=>this.undo()});
   b.push({t:'Menu',f:()=>location.hash=''});
   modal({title:T[0],text:T[1],btns:b})}},
 finishWin(){const L=this.L,left=this.win.left,ml=Math.max(0,L.maxLeft);
  const stars=1+(left>=Math.ceil(ml/2)?1:0)+(left>=ml?1:0);
  if(this.arc){AP.arcade.end(true,60+stars*30+Math.min(50,left*10));return}
  store.set('dashBest',Math.max(left,store.get('dashBest',0)));
  this.level++;store.set(this.lk(),this.level);
  modal({title:'Flag reached!',stars,big:left?'+'+left+(left===1?' plank':' planks'):'',text:`${this.swipes} swipes (the quickest route takes ${L.min}). `+(stars===3?'Nothing wasted.':`Arrive with ${ml} spare ${ml===1?'plank':'planks'} for three stars.`),btns:[{t:'Next level',p:1,f:()=>this.setup()},{t:'Menu',f:()=>location.hash=''}]})},
 update(dt){
  this.t+=dt;this.fx.update(dt);
  this.sq=Math.max(0,this.sq-dt*5);this.wob=Math.max(.25,this.wob-dt*1.4);this.shake=Math.max(0,this.shake-dt);this.nud=Math.max(0,this.nud-dt*6);
  this.hzU=Math.min(1,this.hzU+dt*5.5);
  for(let i=0;i<this.pop.length;i++)if(this.pop[i]>0)this.pop[i]=Math.max(0,this.pop[i]-dt*5);
  this.gateH+=((this.v.gate?0:1)-this.gateH)*Math.min(1,dt*10);
  let rem=dt;
  while(this.q.length){const e=this.q[0];if(!e.on){e.on=1;e.t=0;this.evStart(e)}e.t+=rem;if(e.t<e.dur){this.evProg(e);rem=0;break}rem=e.dur>0?e.t-e.dur:rem;this.evEnd(e);this.q.shift()}
  if(!this.q.length&&this.pend!=null){const o=this.pend;this.pend=null;this.settle(o)}
  if(this.win&&!this.win.done){const w=this.win;w.t+=dt;while(w.built<w.left&&w.t>.55+w.built*.15){w.built++;sfx.pop(w.built*1.8)}if(w.t>.55+w.left*.15+1){w.done=true;this.finishWin()}}
  if(this.endFn&&this.over){this.endT-=dt;if(this.endT<=0){const f=this.endFn;this.endFn=null;f()}}
 },
 gapV(c){const L=this.L,i=L.di[c];return i>=0&&((L.dt[i]===GAP&&this.v.d[i]===0)||(L.dt[i]===CR&&this.v.d[i]===1))},
 draw(g){
  const L=this.L,W=L.W,H=L.H,cs=this.cs,ox=this.ox,oy=this.oy,t=this.t,v=this.v,falls=L.falls;
  /* backdrop */
  const bg=g.createLinearGradient(0,0,0,LH);
  if(falls){bg.addColorStop(0,'#9c86d6');bg.addColorStop(.13,'#4a3285');bg.addColorStop(1,'#140e2a')}else{bg.addColorStop(0,'#58c7e6');bg.addColorStop(1,'#2a8cc4')}
  g.fillStyle=bg;g.fillRect(0,0,LW,LH);
  if(falls){for(let i=0;i<46;i++){const x=(i*97.3)%LW,y=(i*61.7+((i*13)%7)*40)%LH;g.globalAlpha=.25+.35*(.5+.5*Math.sin(t*2+i));g.fillStyle=i%5?'#fff':'#c9a0ff';dot(g,x,y,i%3?1:1.6)}g.globalAlpha=1}
  else{g.strokeStyle='rgba(255,255,255,.22)';g.lineWidth=2;g.lineCap='round';for(let i=0;i<30;i++){const x=((i*83.1+t*9)%(LW+40))-20,y=(i*47.9)%LH;g.beginPath();g.moveTo(x,y);g.quadraticCurveTo(x+7,y-4,x+14,y);g.stroke()}}
  g.save();if(this.shake>0)g.translate(rand(-1,1)*this.shake*10,rand(-1,1)*this.shake*10);
  /* island frame */
  const bw=W*cs,bh=H*cs,fr=9;
  g.fillStyle='rgba(15,8,35,.28)';rr(g,ox-fr+4,oy-fr+16,bw+fr*2,bh+fr*2+6,16);g.fill();
  g.fillStyle='#4a3169';rr(g,ox-fr,oy-fr+12,bw+fr*2,bh+fr*2,15);g.fill();
  g.fillStyle='#8763ad';rr(g,ox-fr,oy-fr,bw+fr*2,bh+fr*2,15);g.fill();
  g.fillStyle='#a783cb';rr(g,ox-fr+2,oy-fr+2,bw+fr*2-4,5,3);g.fill();
  g.fillStyle=falls?'#150f2c':'#2f9fcb';g.fillRect(ox,oy,bw,bh);
  /* floor pass */
  for(let c=0;c<W*H;c++){const x=ox+(c%W)*cs,y=oy+((c/W)|0)*cs,b=L.base[c],i=L.di[c],cx=x+cs/2,cy=y+cs/2;
   if(b==='#')continue;
   const gap=this.gapV(c);
   if(gap||(i>=0&&L.dt[i]!==TILE&&v.d[i]>0)){
    /* pit */
    if(falls){g.fillStyle='#150f2c';g.fillRect(x,y,cs,cs);g.fillStyle='rgba(201,160,255,.5)';const k=c*7;dot(g,x+cs*(.2+((k*13)%60)/100),y+cs*(.25+((k*29)%55)/100),1+.6*Math.sin(t*3+c))}
    else{g.fillStyle='#2f9fcb';g.fillRect(x,y,cs,cs);g.strokeStyle='rgba(255,255,255,.5)';g.lineWidth=2;g.lineCap='round';const wx=x+cs*.5+Math.sin(t*1.6+c)*cs*.12;g.beginPath();g.moveTo(wx-cs*.18,y+cs*.6);g.quadraticCurveTo(wx,y+cs*.5,wx+cs*.18,y+cs*.6);g.stroke()}
    const up=c-W;if(c<W||L.base[up]==='#'||!this.gapV(up)){g.fillStyle=falls?'#6d5a8f':'#c9ad78';g.fillRect(x,y,cs,7);g.fillStyle='rgba(0,0,0,.22)';g.fillRect(x,y+7,cs,5)}
    if(gap){const A=.55+.2*Math.sin(t*2.4+c);if(falls){g.fillStyle='rgba(255,71,87,.09)';g.fillRect(x,y,cs,cs)}g.globalAlpha=A;g.strokeStyle=falls?'#ff9aa6':'#fff';g.lineWidth=1.6;g.setLineDash([5,4]);rr(g,x+5,y+(falls?6:12),cs-10,cs-(falls?12:17),5);g.stroke();g.setLineDash([]);g.globalAlpha=.9;drawPlank(g,cx-cs*.15,y+cs*.36,cs*.24,cs*.085);label(g,'−1',cx+cs*.17,y+cs*.39,Math.max(11,cs*.25),v.st>0?'#fff':'#ff8b96','#2b1d3a',3);g.globalAlpha=1}
    if(!gap){/* laid plank */const pp=this.pop[i],sc=1+pp*.35;g.save();g.translate(cx,cy-pp*cs*.25);g.scale(sc,sc);
     g.fillStyle='#7a4312';rr(g,-cs/2+1.5,-cs/2+3,cs-3,cs-4,5);g.fill();g.fillStyle='#c97a22';rr(g,-cs/2+3,-cs/2+8,cs-6,cs-11,4);g.fill();g.fillStyle='#ffb84a';rr(g,-cs/2+3,-cs/2+4.5,cs-6,cs-12,4);g.fill();
     g.strokeStyle='rgba(122,67,18,.35)';g.lineWidth=1.5;g.beginPath();g.moveTo(-cs*.3,-cs*.12);g.lineTo(cs*.3,-cs*.12);g.moveTo(-cs*.3,cs*.1);g.lineTo(cs*.3,cs*.1);g.stroke();
     g.fillStyle='#7a4312';dot(g,-cs*.32,-cs*.28,1.8);dot(g,cs*.32,-cs*.28,1.8);dot(g,-cs*.32,cs*.24,1.8);dot(g,cs*.32,cs*.24,1.8);
     g.fillStyle='rgba(255,255,255,.35)';rr(g,-cs*.36,-cs*.36,cs*.4,3,1.5);g.fill();g.restore()}
    continue}
   const chk=((c%W)+((c/W)|0))%2;
   g.fillStyle=chk?'#fdf1d6':'#f5e3ba';g.fillRect(x,y,cs,cs);
   g.fillStyle='rgba(255,255,255,.5)';g.fillRect(x,y,cs,2);
   if(b==='E'){g.fillStyle='#ffd34d';rr(g,x+4,y+4,cs-8,cs-8,7);g.fill();g.fillStyle='#ffb400';for(let a=0;a<4;a++)for(let q=0;q<4;q++)if((a+q)%2){g.fillRect(x+7+a*(cs-14)/4,y+7+q*(cs-14)/4,(cs-14)/4,(cs-14)/4)}
    g.strokeStyle='rgba(255,255,255,'+(.5+.4*Math.sin(t*4))+')';g.lineWidth=2.5;rr(g,x+4,y+4,cs-8,cs-8,7);g.stroke()}
   else if(b>='0'&&b<='3'){const d=+b;g.fillStyle='#bfe3ff';rr(g,x+3,y+3,cs-6,cs-6,7);g.fill();g.save();g.beginPath();g.rect(x+3,y+3,cs-6,cs-6);g.clip();g.translate(cx,cy);g.rotate(d*Math.PI/2);g.strokeStyle='#2e86ff';g.lineWidth=cs*.1;g.lineCap=g.lineJoin='round';const off=((t*1.2)%1)*cs*.34;for(let k=-1;k<3;k++){const yy=cs*.3-k*cs*.34-off;g.beginPath();g.moveTo(-cs*.2,yy+cs*.14);g.lineTo(0,yy-cs*.06);g.lineTo(cs*.2,yy+cs*.14);g.stroke()}g.restore();g.strokeStyle='#2e86ff';g.lineWidth=2;rr(g,x+3,y+3,cs-6,cs-6,7);g.stroke()}
   else if(b==='S'){g.fillStyle='#d8c8a0';dot(g,cx,cy,cs*.33);const on=v.gate;g.fillStyle=on?'#1e9e52':'#b3243a';dot(g,cx,cy+(on?1:3),cs*.25);g.fillStyle=on?'#2ed573':'#ff4757';dot(g,cx,cy-(on?0:2),cs*.25);g.fillStyle='rgba(255,255,255,.45)';ell(g,cx-cs*.07,cy-cs*.1-(on?0:2),cs*.09,cs*.05)}
   else if(b==='T'){g.fillStyle='#6a3fb5';dot(g,cx,cy,cs*.38);g.fillStyle='#3d2378';dot(g,cx,cy,cs*.3);g.strokeStyle='#c9a0ff';g.lineWidth=2.5;g.lineCap='round';for(let k=0;k<3;k++){const a=t*3+k*TAU/3,r=cs*(.12+k*.07);g.beginPath();g.arc(cx,cy,r,a,a+2.2);g.stroke()}g.fillStyle='#fff';dot(g,cx,cy,2.2+Math.sin(t*6))}
   else if(b==='G'){g.strokeStyle='rgba(120,90,40,.5)';g.lineWidth=2;g.setLineDash([5,4]);rr(g,x+4,y+4,cs-8,cs-8,6);g.stroke();g.setLineDash([])}
   if(i>=0&&L.dt[i]===CR){g.fillStyle='rgba(190,140,90,.45)';g.fillRect(x,y,cs,cs);g.strokeStyle='#8f6a42';g.lineWidth=2;g.lineCap=g.lineJoin='round';g.beginPath();g.moveTo(x+cs*.15,y+cs*.2);g.lineTo(x+cs*.4,y+cs*.42);g.lineTo(x+cs*.32,y+cs*.62);g.lineTo(x+cs*.55,y+cs*.85);g.moveTo(x+cs*.4,y+cs*.42);g.lineTo(x+cs*.68,y+cs*.36);g.lineTo(x+cs*.86,y+cs*.52);g.moveTo(x+cs*.68,y+cs*.36);g.lineTo(x+cs*.74,y+cs*.14);g.stroke()}
   /* shade under a wall above */
   if(c>=W&&L.base[c-W]==='#'){g.fillStyle='rgba(60,40,90,.16)';g.fillRect(x,y,cs,6)}
  }
  /* hazard's next landing spot */
  if(L.patrol&&!this.over&&!this.win){const nx=L.patrol[(this.s.ph+1)%L.patrol.length],a=.45+.35*Math.sin(t*7);g.fillStyle='rgba(255,71,87,'+(a*.4)+')';dot(g,this.X(nx),this.Y(nx),cs*.36);g.strokeStyle='rgba(255,71,87,'+(a+.2)+')';g.lineWidth=3.5;g.setLineDash([6,5]);g.beginPath();g.arc(this.X(nx),this.Y(nx),cs*.34,t*2,t*2+TAU);g.stroke();g.setLineDash([]);label(g,'!',this.X(nx),this.Y(nx)+1,cs*.44,'#ff4757','#fff',4)}
  /* object pass, row by row */
  const wh=cs*.24,rRow=clamp(Math.round((this.ry-oy)/cs-.5+.3),0,H-1);
  for(let y=0;y<H;y++){
   for(let x=0;x<W;x++){const c=y*W+x,b=L.base[c],px=ox+x*cs,py=oy+y*cs,cx=px+cs/2,cy=py+cs/2,i=L.di[c];
    if(b==='#'){g.fillStyle='#4a3169';rr(g,px+.5,py-wh+8,cs-1,cs+wh-8,8);g.fill();g.fillStyle='#9a73c2';rr(g,px+.5,py-wh,cs-1,cs-2,8);g.fill();g.fillStyle='#b693d8';rr(g,px+4,py-wh+3,cs-8,4,2);g.fill();g.fillStyle='rgba(74,49,105,.25)';dot(g,px+cs*.3,py-wh+cs*.45,2.2);dot(g,px+cs*.68,py-wh+cs*.62,2.2)}
    else if(b==='G'&&this.gateH>.04){const h=wh*1.2*this.gateH,a=this.gateH;g.globalAlpha=Math.min(1,a*1.6);g.fillStyle='#8a5a00';rr(g,px+2,py-h+8,cs-4,cs+h-10,7);g.fill();g.fillStyle='#ffb400';rr(g,px+2,py-h,cs-4,cs-4,7);g.fill();g.save();g.beginPath();rr(g,px+2,py-h,cs-4,cs-4,7);g.clip();g.strokeStyle='#2b1d3a';g.lineWidth=cs*.13;for(let k=-2;k<4;k++){g.beginPath();g.moveTo(px+k*cs*.36,py-h+cs);g.lineTo(px+k*cs*.36+cs*.6,py-h-4);g.stroke()}g.restore();g.globalAlpha=1}
    else if(b==='E')drawFlag(g,cx,cy,cs,t);
    if(i>=0&&L.dt[i]===TILE&&v.d[i]===0){const bob=Math.sin(t*3+c)*cs*.03;g.fillStyle='rgba(30,20,50,.2)';ell(g,cx,cy+cs*.2,cs*.26,cs*.08);drawPlank(g,cx,cy-cs*.04+bob,cs*.56,cs*.2);g.fillStyle='rgba(255,255,255,'+(.25+.25*Math.sin(t*4+c*2))+')';dot(g,cx+cs*.18,cy-cs*.12+bob,2)}
   }
   if(L.patrol){const hy=lerp(this.Y(this.hzA),this.Y(this.hzB),this.hzU);if(clamp(Math.round((hy-oy)/cs-.5),0,H-1)===y){const hx=lerp(this.X(this.hzA),this.X(this.hzB),this.hzU),hop=Math.sin(this.hzU*Math.PI)*cs*.35,r=cs*.3;
    g.fillStyle='rgba(30,20,50,.25)';ell(g,hx,hy+cs*.28,cs*.22,cs*.07);g.save();g.translate(hx,hy-hop-cs*.02);g.rotate(t*2.5);g.beginPath();for(let k=0;k<16;k++){const a=k*TAU/16,q=k%2?r*.68:r*1.28+Math.sin(t*14+k)*1.5;g.lineTo(Math.cos(a)*q,Math.sin(a)*q)}g.closePath();g.fillStyle='#ffe14d';g.fill();g.strokeStyle='#2b1d3a';g.lineWidth=2.2;g.lineJoin='round';g.stroke();g.restore();
    g.fillStyle='#fff';dot(g,hx-r*.3,hy-hop-cs*.04,r*.24);dot(g,hx+r*.3,hy-hop-cs*.04,r*.24);g.fillStyle='#2b1d3a';dot(g,hx-r*.3,hy-hop-cs*.03,r*.12);dot(g,hx+r*.3,hy-hop-cs*.03,r*.12);g.strokeStyle='#2b1d3a';g.lineWidth=2;g.lineCap='round';g.beginPath();g.moveTo(hx-r*.55,hy-hop-cs*.13);g.lineTo(hx-r*.12,hy-hop-cs*.09);g.moveTo(hx+r*.55,hy-hop-cs*.13);g.lineTo(hx+r*.12,hy-hop-cs*.09);g.stroke()}}
   if(y===rRow&&this.fallU<1&&this.zapU<1){
    const d=this.sqDir,hz=d===1||d===3,k=this.sq*.3,nu=Math.sin(this.nud*Math.PI)*cs*.1;
    const o={dir:this.dir,t,st:v.st,run:this.run,wob:this.wob,badge:!this.win,lx:this.run?-DX[this.dir]*cs*.022:0,ly:this.run?-DY[this.dir]*cs*.02:0,
     sx:this.sq?(hz?1-k:1+k*.7):1,sy:this.sq?(hz?1+k*.7:1-k):1};
    if(this.fallU>0){o.sc=1-this.fallU;o.rot=this.fallU*5;o.noShadow=true;o.badge=false}
    if(this.zapU>0){o.sc=1+Math.sin(this.zapU*Math.PI)*.25;g.globalAlpha=1-this.zapU}
    if(this.win){o.dir=2;o.sy=1+Math.abs(Math.sin(t*7))*.08}
    drawRunner(g,this.rx+DX[this.nudDir]*nu,this.ry+DY[this.nudDir]*nu-(this.win?Math.abs(Math.sin(t*7))*cs*.18:0),cs,o);g.globalAlpha=1}
  }
  if(!this.q.length&&this.pend==null&&!this.over&&!this.win){const A=this.hold?1:.82;
   for(const m of this.lands()){const col=m.r.out===1?'#ffd34d':m.r.out>1?'#ff4757':'#fff',ex=this.X(m.r.p),ey=this.Y(m.r.p),pu=1+.07*Math.sin(t*5);
    /* a dark puck under each landing ring so it reads on the cream floor */
    const li=L.di[m.r.p],loose=li>=0&&L.dt[li]===TILE&&v.d[li]===0;
    if(!loose){g.globalAlpha=A*.55;g.fillStyle='#2b1d3a';dot(g,ex,ey,cs*.36*pu)}
    g.globalAlpha=A*.6;if(!m.tele)for(let k=0;k<m.cells.length-1;k++){const px=this.X(m.cells[k]),py=this.Y(m.cells[k]);g.fillStyle='#2b1d3a';dot(g,px,py,cs*.075);g.fillStyle=col;dot(g,px,py,cs*.045)}
    g.globalAlpha=A;g.lineCap=g.lineJoin='round';g.beginPath();g.arc(ex,ey,cs*.31*pu,0,TAU);g.strokeStyle='#2b1d3a';g.lineWidth=5.5;g.stroke();g.strokeStyle=col;g.lineWidth=2.6;g.stroke();
    if(loose){g.globalAlpha=1;drawPlank(g,ex,ey-cs*.04+Math.sin(t*3+m.r.p)*cs*.03,cs*.56,cs*.2)}/* keep a plank in the landing cell visible */
    else{g.save();g.translate(ex,ey);g.rotate(m.d*Math.PI/2);g.beginPath();g.moveTo(-cs*.12,cs*.07);g.lineTo(0,-cs*.08);g.lineTo(cs*.12,cs*.07);g.strokeStyle='#2b1d3a';g.lineWidth=5.5;g.stroke();g.strokeStyle=col;g.lineWidth=2.6;g.stroke();g.restore()}
    g.globalAlpha=A;
    if(m.r.out>1)label(g,m.r.out===2?'fall':'zap',ex,ey+cs*.36,Math.max(11,cs*.24),'#ff8b96','#2b1d3a',3);
    else if(m.cost)label(g,'−'+m.cost,ex+cs*.32,ey-cs*.3,Math.max(12,cs*.27),'#ff8b96','#2b1d3a',4)}
   g.globalAlpha=1}
  this.fx.draw(g);
  g.restore();
  /* bottom panel */
  if(this.win){g.fillStyle='rgba(20,12,40,'+clamp(this.win.t*4,0,.9)+')';rr(g,12,536,376,164,22);g.fill();g.fillStyle='rgba(255,255,255,.1)';rr(g,12,536,376,3,2);g.fill()}
  else{g.fillStyle='rgba(20,12,40,.42)';rr(g,12,586,376,110,20);g.fill();g.fillStyle='rgba(255,255,255,.08)';rr(g,12,586,376,3,2);g.fill()}
  if(this.win){const w=this.win,ml=Math.max(0,L.maxLeft),n=w.built,sw=Math.min(36,228/Math.max(5,w.left+1)),sh=Math.min(10,80/Math.max(1,w.left)),bx=34,by=684;
   for(let k=0;k<n;k++)for(let q=0;q<=k;q++)drawPlank(g,bx+k*sw+sw/2,by-q*sh-sh*.6,sw-1.5,sh*.72);
   g.fillStyle='rgba(255,255,255,.3)';rr(g,26,by+2,244,4,2);g.fill();
   const hx=n?bx+(n-1)*sw+sw/2:bx+sw*.3,hy=by-n*sh-17-Math.abs(Math.sin(t*8))*8;
   drawRunner(g,hx,hy,46,{dir:1,t,st:w.left-n,wob:.6,noShadow:true});
   const st=1+(n>=Math.ceil(ml/2)&&w.t>.5?1:0)+(n>=ml&&w.t>.5?1:0);
   for(let k=0;k<3;k++)star(g,294+k*35,606+(k===1?-8:0),16,k<st);
   label(g,w.left?'Spare planks build your podium':'Made it with nothing to spare',150,556,14,'#fff','#2b1d3a',3);
   label(g,n+' / '+ml,329,648,28,'#ffd27a','#2b1d3a',5);label(g,'spare planks',329,674,12.5,'rgba(255,255,255,.8)','#2b1d3a',0)}
  else{
   const pb=1+this.pop.reduce((a,b)=>Math.max(a,b),0)*.0;
   for(let k=0;k<Math.min(3,Math.max(1,v.st));k++)drawPlank(g,58,640-k*9,48*pb,11);
   if(!v.st){g.fillStyle='rgba(20,12,40,.45)';rr(g,30,628,56,24,6);g.fill()}
   label(g,'×'+v.st,116,632,34,v.st?'#ffd27a':'#ff8b96','#2b1d3a',5);
   label(g,'planks',116,660,12,'rgba(255,255,255,.8)','#2b1d3a',0);
   if(L.cap){const left=L.cap-this.swipes;label(g,String(left),292,628,36,left<=2?'#ff6b7a':'#fff','#2b1d3a',5);label(g,left===1?'swipe left':'swipes left',292,658,12,'rgba(255,255,255,.8)','#2b1d3a',0)}
   else{label(g,String(this.swipes),292,628,36,'#fff','#2b1d3a',5);label(g,'swipes · best route '+L.min,292,658,12,'rgba(255,255,255,.8)','#2b1d3a',0)}
   g.fillStyle='rgba(255,255,255,.16)';g.fillRect(200,602,2,58);
   label(g,falls?'Void: dash in with no plank and you fall':'Water: with no plank you stop at the edge',200,681,12.5,falls?'#ffb3bc':'#cfefff','#2b1d3a',0)}
  if(this.over&&(this.why==='stuck'||this.why==='cap')){const a=clamp((1.1-this.endT)*4,0,1);g.globalAlpha=a;g.fillStyle='rgba(20,12,40,.78)';rr(g,50,300,300,64,18);g.fill();label(g,this.why==='stuck'?'No route left!':'Out of swipes!',200,324,24,'#ff8b96','#2b1d3a',5);label(g,this.why==='stuck'?{spark:'The spark will be in the way of every route',swipes:'Too few swipes to reach the flag from here',planks:'Too few planks to reach the flag from here'}[this.stuckWhy||'planks']:'The flag was still out of reach',200,348,12.5,'#fff','#2b1d3a',0);g.globalAlpha=1}
 },
 art(g,t){
  /* a 3-row island: the runner scoops two planks, lays them over the river, skids onto the flag and celebrates */
  const P=4.6,u=(t%P)/P,W=320,Hh=180,s=36,x0=16,y0=50,cols=8,rows=3;
  const bg=g.createLinearGradient(0,0,0,Hh);bg.addColorStop(0,'#7fd8f0');bg.addColorStop(.55,'#3fb0dc');bg.addColorStop(1,'#2a8cc4');g.fillStyle=bg;g.fillRect(0,0,W,Hh);
  g.fillStyle='rgba(255,255,255,.18)';for(let i=0;i<3;i++){const cx=((i*131+t*6)%400)-40,cy=14+i*9;ell(g,cx,cy,26,7);ell(g,cx+18,cy-4,16,7)}
  g.strokeStyle='rgba(255,255,255,.28)';g.lineWidth=2;g.lineCap='round';for(let i=0;i<16;i++){const x=((i*61+t*9)%360)-20,y=(i*37+11)%180;g.beginPath();g.moveTo(x,y);g.quadraticCurveTo(x+6,y-4,x+12,y);g.stroke()}
  const bw=cols*s,bh=rows*s,fr=7;
  g.fillStyle='rgba(15,8,35,.25)';rr(g,x0-fr+4,y0-fr+14,bw+fr*2,bh+fr*2+4,14);g.fill();
  g.fillStyle='#4a3169';rr(g,x0-fr,y0-fr+10,bw+fr*2,bh+fr*2,13);g.fill();
  g.fillStyle='#8763ad';rr(g,x0-fr,y0-fr,bw+fr*2,bh+fr*2,13);g.fill();
  g.fillStyle='#a783cb';rr(g,x0-fr+2,y0-fr+2,bw+fr*2-4,4,2);g.fill();
  /* timeline: hint 0-.14, dash .14-.6, cheer .6-.9, fade .9-1 */
  const dp=clamp((u-.14)/.46,0,1),e=dp<.5?2*dp*dp:1-Math.pow(-2*dp+2,2)/2,rx=x0+s*.5+e*6*s,moving=dp>0&&dp<1,done=dp>=1;
  const river=c=>c===4||c===5,wall=(c,r)=>(r===0&&(c===1||c===7))||(r===2&&(c===2||c===7))||(r===1&&c===7);
  /* floor */
  for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){const x=x0+c*s,y=y0+r*s;if(wall(c,r))continue;
   if(river(c)){g.fillStyle='#2f9fcb';g.fillRect(x,y,s,s);g.strokeStyle='rgba(255,255,255,.55)';g.lineWidth=1.6;const wx=x+s*.5+Math.sin(t*1.8+c+r)*s*.12;g.beginPath();g.moveTo(wx-6,y+s*.62);g.quadraticCurveTo(wx,y+s*.52,wx+6,y+s*.62);g.stroke();
    if(r===0||!river(c)){g.fillStyle='#c9ad78';g.fillRect(x,y,s,5);g.fillStyle='rgba(0,0,0,.2)';g.fillRect(x,y+5,s,4)}
    const laid=r===1&&rx>x-6;
    if(laid){const k=clamp((rx-x+6)/14,0,1),sc=1+Math.sin(k*Math.PI)*.3;g.save();g.translate(x+s/2,y+s/2-Math.sin(k*Math.PI)*6);g.scale(sc,sc);g.fillStyle='#7a4312';rr(g,-s/2+1.5,-s/2+2.5,s-3,s-3.5,5);g.fill();g.fillStyle='#c97a22';rr(g,-s/2+3,-s/2+7,s-6,s-10,4);g.fill();g.fillStyle='#ffb84a';rr(g,-s/2+3,-s/2+4,s-6,s-11,4);g.fill();g.strokeStyle='rgba(122,67,18,.35)';g.lineWidth=1.3;g.beginPath();g.moveTo(-s*.3,-s*.1);g.lineTo(s*.3,-s*.1);g.moveTo(-s*.3,s*.1);g.lineTo(s*.3,s*.1);g.stroke();g.restore()}
    else if(r===1){g.globalAlpha=.6+.2*Math.sin(t*3);g.strokeStyle='#fff';g.lineWidth=1.4;g.setLineDash([4,3]);rr(g,x+4,y+9,s-8,s-13,4);g.stroke();g.setLineDash([]);g.globalAlpha=1}
    continue}
   g.fillStyle=(c+r)%2?'#fdf1d6':'#f5e3ba';g.fillRect(x,y,s,s);g.fillStyle='rgba(255,255,255,.5)';g.fillRect(x,y,s,2);
   if(r>0&&wall(c,r-1)){g.fillStyle='rgba(60,40,90,.16)';g.fillRect(x,y,s,5)}
   if(c===6&&r===1){g.fillStyle='#ffd34d';rr(g,x+3,y+3,s-6,s-6,6);g.fill();g.fillStyle='#ffb400';const q=(s-10)/4;for(let a=0;a<4;a++)for(let b=0;b<4;b++)if((a+b)%2)g.fillRect(x+5+a*q,y+5+b*q,q,q);g.strokeStyle='rgba(255,255,255,'+(.5+.4*Math.sin(t*4))+')';g.lineWidth=2;rr(g,x+3,y+3,s-6,s-6,6);g.stroke()}}
  /* landing marker before the dash */
  if(u<.16){const a=Math.min(1,u/.05)*(u>.13?1-(u-.13)/.03:1),ex=x0+6.5*s,ey=y0+1.5*s,pu=1+.08*Math.sin(t*6);g.globalAlpha=a*.5;for(let c=1;c<6;c++){g.fillStyle='#2b1d3a';dot(g,x0+(c+.5)*s,ey,3.2);g.fillStyle='#ffd34d';dot(g,x0+(c+.5)*s,ey,1.9)}
   g.globalAlpha=a;g.beginPath();g.arc(ex,ey,s*.33*pu,0,TAU);g.strokeStyle='#2b1d3a';g.lineWidth=5;g.stroke();g.strokeStyle='#ffd34d';g.lineWidth=2.4;g.stroke();g.globalAlpha=1}
  /* objects row by row: walls, loose planks, flag, runner */
  let st=0;for(const c of[1,2])if(rx>x0+(c+.5)*s-4)st++;for(const c of[4,5])if(rx>x0+c*s-6)st--;st=Math.max(0,st);
  for(let r=0;r<rows;r++){for(let c=0;c<cols;c++){const px=x0+c*s,py=y0+r*s,wh=s*.24;
    if(wall(c,r)){g.fillStyle='#4a3169';rr(g,px+.5,py-wh+7,s-1,s+wh-7,7);g.fill();g.fillStyle='#9a73c2';rr(g,px+.5,py-wh,s-1,s-2,7);g.fill();g.fillStyle='#b693d8';rr(g,px+4,py-wh+3,s-8,3.5,2);g.fill();g.fillStyle='rgba(74,49,105,.25)';dot(g,px+s*.3,py-wh+s*.45,1.8);dot(g,px+s*.68,py-wh+s*.62,1.8)}
    const loose=(r===1&&(c===1||c===2)&&rx<px+s/2-4)||(r===0&&c===3)||(r===2&&c===6);
    if(loose){const bob=Math.sin(t*3+c+r)*1.2;g.fillStyle='rgba(30,20,50,.2)';ell(g,px+s/2,py+s*.7,s*.24,s*.07);drawPlank(g,px+s/2,py+s*.46+bob,s*.56,s*.2)}}
   if(r===1){drawFlag(g,x0+6.5*s+6,y0+1.5*s,s,t);
    if(moving){g.strokeStyle='rgba(255,255,255,.75)';g.lineCap='round';for(let k=0;k<3;k++){const yy=y0+1.5*s-8+k*8,len=14+k%2*8;g.lineWidth=2.2-k*.4;g.beginPath();g.moveTo(rx-s*.42-k*3,yy);g.lineTo(rx-s*.42-k*3-len,yy);g.stroke()}}
    const cheer=done?u-.6:0,hop=done?Math.abs(Math.sin(cheer*22))*s*.28:0,bump=done?Math.max(0,1-cheer*14):0;
    g.globalAlpha=u>.9?1-(u-.9)/.1:1;
    drawRunner(g,rx,y0+1.5*s-hop,s*1.05,{dir:done&&cheer>.06?2:1,t,st,run:moving,wob:moving?.9:.5,lx:moving?-s*.03:0,sx:1-bump*.22,sy:1+bump*.16-(done&&hop<2?.06:0),badge:true});
    g.globalAlpha=1}}
  /* celebration and swipe hint */
  if(done&&u<.92){const k=(u-.6)/.32;for(let i=0;i<14;i++){const a=i*TAU/14+i,d=10+k*60*(.6+.4*((i*7)%5)/5),cx=x0+6.5*s+Math.cos(a)*d,cy=y0+1.5*s-10+Math.sin(a)*d*.7+k*k*30;g.globalAlpha=1-k;g.fillStyle=['#ffd34d','#ff5d73','#2ed573','#c9a0ff','#fff'][i%5];g.save();g.translate(cx,cy);g.rotate(t*6+i);g.fillRect(-3,-1.6,6,3.2);g.restore()}g.globalAlpha=1}
  if(u<.16){const k=clamp(u/.13,0,1),a=Math.sin(Math.min(1,u/.16)*Math.PI),hx=64+k*80,hy=y0+bh+18;g.globalAlpha=a;g.strokeStyle='rgba(255,255,255,.9)';g.lineWidth=4;g.lineCap='round';g.beginPath();g.moveTo(64,hy);g.lineTo(hx,hy);g.stroke();
   g.fillStyle='#fff';dot(g,hx,hy,8.5);g.fillStyle='#2b1d3a';dot(g,hx,hy,3.2);g.globalAlpha=1}
  label(g,'×'+st,288,26,18,'#ffd27a','#2b1d3a',4);drawPlank(g,258,26,22,7);
 }
};
Game._logic={slide,solve,gen,init,bot,rng,params,replay,careful,CG,level,baked,mirror,BAKE,ARCB};
AP.register('dash',Game,{big:true,title:'Tile and Error',blurb:'Swipe and your runner dashes until a wall stops them. Scoop up planks on the way and they get laid across the gaps one by one. Take the wrong route and you run dry before the flag.'});
})();
