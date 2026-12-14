'use strict';
/* Crown Control: a little monarch runs the battlefield, fighting by hand and pouring coins into build pads. */
(()=>{
const AP=window.AP;
const{LW,LH,TAU,rand,clamp,lerp,store,shade,rr,dot,ell,label,sprite,blit,sfx,FX,modal,hud,setSub,setPill,dock}=AP;
function rng(seed){let a=seed>>>0;return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}

/* ---------- simulation (no drawing, runs headless for the balance bots) ---------- */
const ET={
 grunt:{hp:3,sp:30,dps:2,coin:2,r:9,th:1},
 runner:{hp:2,sp:60,dps:1.5,coin:2,r:7.5,th:1.3},
 brute:{hp:11,sp:21,dps:4,coin:5,r:12,th:3.2,shield:1},
 giant:{hp:44,sp:25,dps:9,coin:14,r:18,th:10},
 pusher:{hp:5,sp:30,dps:2,coin:2,r:9,th:1.6}
};
const KEEPY=652,KING_R=50,KING_SP=150,PAD=22,TOWER_Y=330,WALL_Y=455,SQUAD_Y=545;
const TW=[null,{cd:.8,dmg:1,range:100},{cd:.8,dmg:2,range:108},{cd:.6,dmg:3,range:118}];
/* th: wave threat by level, [level,threat] control points, linear between */
/* big: Big-board tuning. bk scales the threat per lane, by level, against Small; lanes/waves are set in the Sim */
/* bot-tuned so Big win rates by level track Small (bot.js in the session notes); nl: lanes for Small's 1/2/3-lane levels; wm: waves vs Small */
const BIG={bk:[[1,1],[4,1],[5,.48],[8,.38],[9,.42],[10,.5],[13,.48],[14,.44],[17,.43],[18,.42],[19,.44],[20,.5]],lw:144,boul:1,giant:1,wm:3,nl:[2,4,5]};
function curve(T,L){if(L<=T[0][0])return T[0][1];for(let i=1;i<T.length;i++)if(L<=T[i][0]){const a=T[i-1],b=T[i];return a[1]+(b[1]-a[1])*(L-a[0])/(b[0]-a[0])}return T[T.length-1][1]}
const BAL={th:[[1,5.6],[4,9.6],[5,15],[6,15.4],[8,12.6],[10,12.4],[12,12.2],[15,13.1],[18,13.8],[20,13.4]],grow:.3,cost:0,gap0:12,gapK:.4,gapMax:2.5,wmax:5,l3:5,bonk:1,g2:21,b2:19};
function threat(L){const T=BAL.th;if(L<=T[0][0])return T[0][1];for(let i=1;i<T.length;i++)if(L<=T[i][0]){const a=T[i-1],b=T[i];return a[1]+(b[1]-a[1])*(L-a[0])/(b[0]-a[0])}return T[T.length-1][1]}
class Sim{
 constructor(L,seed,arc,ev,big){
  this.L=L;this.R=rng(seed*7919+L*131+17);this.ev=ev||(()=>{});this.arc=!!arc;this.big=!!big&&!arc;
  const nS=L<2?1:L<BAL.l3?2:3;this.nS=nS;let nl,st;
  if(this.big){/* Big board: a wider field (the camera follows the monarch) with more lanes */
   nl=BIG.nl[nS-1];this.WW=Math.max(LW,nl*BIG.lw);const sp=this.WW/nl;
   this.lx=[];for(let i=0;i<nl;i++)this.lx.push(Math.round((i+.5)*sp));this.side=new Array(nl).fill(1);
   st=[this.WW/2,600];this.kp=[nl%2?Math.round(this.lx[nl>>1]-sp/2):this.WW/2,618]}
  else{nl=nS;this.WW=LW;
   this.lx=nl===1?[200]:nl===2?[110,290]:[60,180,300];
   this.side=nl===2?[1,-1]:nl===1?[1]:[1,1,1];
   st=nl===1?[310,600]:nl===2?[200,560]:[372,612];
   this.kp=nl===1?[154,618]:nl===2?[200,618]:[125,618]}
  this.nl=nl;this.cm=1+BAL.cost*(L-1);
  this.coins=this.cost(10)+(nl-1)*this.cost(8);this.t=0;this.over=0;this.earned=0;
  this.king={x:st[0],y:st[1],cd:0,face:-1,sw:0,mv:0,stun:0,inv:0,kx:0,ky:0};
  this.keep={hp:100,max:100,lv:0,cd:0,flash:0};
  this.en=[];this.coinsL=[];this.arrows=[];this.pads=[];this.towers=[];this.squads=new Array(nl).fill(null);this.walls=new Array(nl).fill(null);this.boulders=[];
  this.stage=0;this.id=0;this.dmg=new Array(nl).fill(0);this.bHits=0;
  for(let i=0;i<nl;i++)this.addPad('tower',i,1);
  this.buildWaves();
 }
 cost(b){return Math.round(b*this.cm)}
 px(l){return this.lx[l]+this.side[l]*46}
 addPad(type,lane,lv){let x,y,c;
  if(type==='tower'){x=this.px(lane);y=lv===1?TOWER_Y:TOWER_Y+52;c=[0,10,20,36][lv]}
  else if(type==='wall'){x=this.px(lane);y=WALL_Y;c=8}
  else if(type==='fighters'){x=this.px(lane);y=SQUAD_Y;c=14}
  else{x=this.kp[0];y=this.kp[1];c=lv===1?24:45}
  const p={type,lane,lv:lv||1,x,y,cost:this.cost(c),paid:0,dwell:0,acc:0,born:this.t};this.pads.push(p);return p}
 buildWaves(){const L=this.L,R=this.R,Ws=this.arc?3:Math.min(BAL.wmax,4+Math.floor((L+1)/5)),big=this.big,W=big?Math.round(Ws*BIG.wm):Ws;this.gap=this.arc?10:BAL.gap0-clamp((L-4)*BAL.gapK,0,BAL.gapMax);this.waves=[];
  /* Big: about twice the waves over more lanes; the same threat ramp stretched across them, scaled per lane */
  const bm=big?curve(BIG.bk,L)*this.nl/this.nS:1;
  for(let w=0;w<W;w++){const wn=big?w*(Ws-1)/(W-1):w;let b=threat(L)*(1+BAL.grow*wn)*(this.arc?1.1:1)*bm;const sp=[];
   const wt=[];let s=0;for(let i=0;i<this.nl;i++){const v=.2+R()*R();wt.push(v);s+=v}
   const lane=()=>{let r=R()*s;for(let i=0;i<this.nl;i++){r-=wt[i];if(r<=0)return i}return this.nl-1};
   let boulder=null;
   if(big){if(L>=10&&BIG.boul&&(w===3||w===W-3||(L>=BAL.b2&&w===W-5))){boulder={lane:lane()};b-=5}
    if(L>=8&&(w===W-1||(BIG.giant&&w===W-4))){sp.push({dt:2+R()*3,lane:lane(),type:'giant'});b-=ET.giant.th*.8}}
   else{if(L>=10&&(w===2||(L>=BAL.b2&&w===4))){boulder={lane:lane()};b-=5}
   if(L>=8&&w===W-1){sp.push({dt:2+R()*3,lane:lane(),type:'giant'});b-=ET.giant.th*.8;if(L>=BAL.g2){sp.push({dt:5+R()*3,lane:lane(),type:'giant'});b-=ET.giant.th*.8}}}
   let guard=0;while(b>.5&&guard++<200){const r=R();let type='grunt';
    if(L>=5&&r<.1+Math.min(.12,L*.008)&&b>=2.5)type='brute';else if(L>=3&&r>.76-Math.min(.1,L*.006))type='runner';
    sp.push({dt:R()*7.5,lane:lane(),type});b-=ET[type].th}
   sp.sort((a,c)=>a.dt-c.dt);this.waves.push({sp,boulder})}
  this.W=W;this.wi=-1;this.q=[];this.nextAt=this.L===1?4.5:3.5}
 spawn(type,lane,y){const T=ET[type],R=this.R;const col=type==='giant'?0:Math.floor(R()*3)-1;
  const e={id:++this.id,type,lane,col,x:this.lx[lane]+col*14,y:y==null?34-R()*14:y,hp:T.hp,max:T.hp,r:T.r,cd:R()*.5,flash:0,dead:false,atk:0,ph:R()*TAU};this.en.push(e);return e}
 startWave(){this.wi++;const w=this.waves[this.wi];this.q=w.sp.map(s=>({at:this.t+s.dt,lane:s.lane,type:s.type}));this.nextAt=this.t+this.gap;
  if(w.boulder){const l=w.boulder.lane,b={lane:l,x:this.lx[l],y:30,rot:0,push:[],dead:false,born:this.t};
   for(let i=0;i<4;i++){const e=this.spawn('pusher',l,0);e.col=i%2?-.6:.6;e.row=i>>1;e.b=b;b.push.push(e)}this.boulders.push(b);this.ev('boulder',b)}
  this.ev('wave',this.wi)}
 hit(e,d,src){if(e.dead)return;if(src==='arrow'&&ET[e.type].shield)d*=.5;e.hp-=d;e.flash=.13;this.ev('hit',e,src);
  if(e.hp<=0){e.dead=true;const n=ET[e.type].coin,R=this.R;for(let i=0;i<n;i++){const a=R()*TAU,v=30+R()*70;this.coinsL.push({x:e.x,y:e.y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,t:0,mag:false})}this.ev('die',e)}}
 build(p){this.pads.splice(this.pads.indexOf(p),1);const l=p.lane;
  if(p.type==='tower'){if(p.lv===1){this.towers.push({lane:l,x:p.x,y:TOWER_Y,lv:1,cd:.3,born:this.t});if(!this.walls[l])this.addPad('wall',l)}
   else{const t=this.towers.find(t=>t.lane===l);t.lv=p.lv;t.born=this.t}
   if(p.lv<3)this.addPad('tower',l,p.lv+1)}
  else if(p.type==='fighters')this.squads[l]={lane:l,y:SQUAD_Y,adv:0,born:this.t,f:[-15,0,15].map(dx=>({dx,hp:12,cd:0,sw:0,flash:0}))};
  else if(p.type==='wall')this.walls[l]={lane:l,y:WALL_Y,hp:40,max:40,born:this.t,flash:0};
  else{const k=this.keep;k.lv++;k.max+=40;k.hp=Math.min(k.max,k.hp+50);k.born=this.t;if(k.lv<2)this.addPad('keep',0,2)}
  if(this.stage===0){this.stage=1;for(let i=0;i<this.nl;i++)this.addPad('fighters',i);this.addPad('keep',0,1)}
  this.ev('build',p)}
 shoot(x,y,e,dmg){this.arrows.push({x0:x,y0:y,e,tx:e.x,ty:e.y,t:0,d:.3,dmg});this.ev('shoot',x,y)}
 step(dt,mx,my){if(this.over||!(dt>0))return;this.t+=dt;const k=this.king,en=this.en;
  /* waves */
  const clear=this.q.length===0&&en.length===0;
  if(this.wi<this.W-1){if(clear&&this.wi>=0)this.nextAt=Math.min(this.nextAt,this.t+2.5);if(this.t>=this.nextAt)this.startWave()}
  else if(clear){this.over=1;this.ev('win');return}
  while(this.q.length&&this.q[0].at<=this.t){const s=this.q.shift();this.spawn(s.type,s.lane)}
  /* king */
  let ml=Math.hypot(mx,my);if(ml>1){mx/=ml;my/=ml}
  /* walking into the horde gets the monarch shoved back and dazed for a moment */
  k.inv=Math.max(0,k.inv-dt);
  if(BAL.bonk&&k.inv<=0)for(const e of en){if(e.dead||e.b)continue;const dx=k.x-e.x,dy=k.y-e.y,d=Math.hypot(dx,dy)||1;if(d<e.r+9){const big=e.type==='giant'||e.type==='brute';k.stun=big?.75:.5;k.inv=k.stun+1.1;const ux=dx/d*.5,uy=Math.abs(dy/d)*.5+.8,ul=Math.hypot(ux,uy);k.kx=ux/ul*(big?260:190);k.ky=uy/ul*(big?260:190);this.ev('bonk',e);break}}
  if(k.stun>0){k.stun-=dt;mx=k.kx/KING_SP;my=k.ky/KING_SP;const f=Math.pow(.004,dt);k.kx*=f;k.ky*=f;ml=0;k.cd=Math.max(k.cd,.15)}
  k.x=clamp(k.x+mx*KING_SP*dt,14,this.WW-14);k.y=clamp(k.y+my*KING_SP*dt,86,650);k.mv=ml>.05?1:0;if(Math.abs(mx)>.1)k.face=mx<0?-1:1;
  k.cd-=dt;k.sw=Math.max(0,k.sw-dt);
  if(k.cd<=0){let best=null,bd=1e9;for(const e of en){if(e.dead)continue;const d=Math.hypot(e.x-k.x,e.y-k.y)-e.r;if(d<KING_R&&d<bd){bd=d;best=e}}
   if(best){k.cd=.38;k.sw=.2;k.ang=Math.atan2(best.y-k.y,best.x-k.x);k.face=best.x<k.x?-1:1;this.hit(best,1,'king')}}
  /* coins */
  for(const c of this.coinsL){c.t+=dt;const dx=k.x-c.x,dy=k.y-c.y,d=Math.hypot(dx,dy)||1;
   if(c.t>.25&&d<70)c.mag=true;
   if(c.mag){const v=Math.min(520,240+c.t*200);c.x+=dx/d*v*dt;c.y+=dy/d*v*dt;if(d<14){c.got=true;this.coins++;this.earned++;this.ev('coin',c)}}
   else{c.x=clamp(c.x+c.vx*dt,10,this.WW-10);c.y=clamp(c.y+c.vy*dt,60,660);const f=Math.pow(.02,dt);c.vx*=f;c.vy*=f}}
  this.coinsL=this.coinsL.filter(c=>!c.got);
  /* pads */
  for(const p of this.pads){if(Math.abs(k.x-p.x)<PAD&&Math.abs(k.y-p.y)<PAD){p.dwell+=dt;
    if(p.dwell>.3&&this.coins>0){p.acc+=(16+26*(p.dwell-.3))*dt;let done=false;
     while(p.acc>=1&&this.coins>0&&p.paid<p.cost){p.acc--;this.coins--;p.paid++;this.ev('pay',p)}
     if(p.paid>=p.cost)done=true;if(done){this.build(p);break}}}
   else{p.dwell=0;p.acc=0}}
  /* towers and keep archers */
  for(const t of this.towers){t.cd-=dt;if(t.cd>0)continue;const s=TW[t.lv];let best=null;for(const e of en){if(e.dead)continue;if(Math.hypot(e.x-t.x,e.y-t.y)<s.range&&(!best||e.y>best.y))best=e}
   if(best){t.cd=s.cd;this.shoot(t.x,t.y-40,best,s.dmg)}}
  const kp=this.keep;kp.flash=Math.max(0,kp.flash-dt);
  if(kp.lv>0){kp.cd-=dt;if(kp.cd<=0){let best=null;for(const e of en){if(e.dead||e.y<510)continue;if(!best||e.y>best.y)best=e}
    if(best){kp.cd=kp.lv>1?.42:.75;this.shoot(this.WW/2,690,best,1)}}}
  for(const a of this.arrows){a.t+=dt;if(!a.e.dead){a.tx=a.e.x;a.ty=a.e.y}if(a.t>=a.d){a.done=true;this.hit(a.e,a.dmg,'arrow')}}
  this.arrows=this.arrows.filter(a=>!a.done);
  /* boulders */
  for(const b of this.boulders){b.push=b.push.filter(e=>!e.dead);const n=b.push.length;
   if(!n){b.dead=true;for(let i=0;i<5;i++)this.coinsL.push({x:b.x,y:b.y,vx:(this.R()-.5)*120,vy:(this.R()-.5)*120,t:0,mag:false});this.ev('crumble',b);continue}
   const y0=b.y;let v=5.5*n;const w=this.walls[b.lane],sq=this.squads[b.lane];
   if(w&&b.y+16>=w.y-10&&b.y<w.y){v=0;w.hp-=9*dt;w.flash=.1;if(w.hp<=0)this.breakWall(w)}
   else if(sq&&b.y+16>=sq.y-sq.adv-15&&b.y<sq.y){const net=v-6.5*sq.f.length;sq.contact=.2;
    if(net<0){sq.adv=Math.min(90,sq.adv-net*dt)}else if(sq.adv>0){sq.adv=Math.max(0,sq.adv-net*dt)}else{for(const f of sq.f){f.hp-=1.1*dt}this.cull(sq)}
    b.y=sq.y-sq.adv-15-16;v=0}
   b.y+=v*dt;b.rot+=(b.y-y0)/16;
   b.push.forEach(e=>{e.y=b.y-24-e.row*17;e.x=b.x+e.col*14;e.atk=b.y!==y0?1:0});
   if(b.y+16>=KEEPY+12){b.dead=true;kp.hp-=40;this.bHits++;kp.flash=.4;this.ev('crash',b);for(const e of b.push){e.b=null;e.col=e.col<0?-1:1;e.x=b.x+e.col*14}}}
  this.boulders=this.boulders.filter(b=>!b.dead);
  /* squads */
  for(let l=0;l<this.nl;l++){const sq=this.squads[l];if(!sq)continue;sq.contact=Math.max(0,(sq.contact||0)-dt);if(!sq.contact)sq.adv=Math.max(0,sq.adv-25*dt);
   const line=sq.y-sq.adv;
   for(const f of sq.f){f.cd-=dt;f.sw=Math.max(0,f.sw-dt);f.flash=Math.max(0,f.flash-dt);let best=null;for(const e of en){if(e.dead||e.lane!==l||e.b)continue;if(Math.abs(e.y-line+14)<32&&(!best||e.y>best.y))best=e}
    if(best){if(f.cd<=0){f.cd=.8;f.sw=.18;this.hit(best,1,'sword')}}else f.hp=Math.min(12,f.hp+dt*.8)}}
  /* enemies */
  for(let l=0;l<this.nl;l++){const le=en.filter(e=>e.lane===l&&!e.dead&&!e.b).sort((a,b)=>b.y-a.y),placed=[];const w=this.walls[l],sq=this.squads[l];
   for(const e of le){const T=ET[e.type];let line=KEEPY,tg=0;e.flash=Math.max(0,e.flash-dt);
    if(sq&&sq.f.length){const sl=sq.y-sq.adv-17;if(e.y<=sl+8+sq.adv){line=sl;tg=1}}
    if(w&&w.hp>0){const wl=w.y-12;if(e.y<=wl+6){line=wl;tg=2}}
    let lim=line;for(const p of placed){const gap=(p.r+e.r)*.78;if(Math.abs(p.x-e.x)<gap)lim=Math.min(lim,p.y-gap)}
    const ny=Math.min(e.y+T.sp*dt,lim);if(ny>e.y)e.y=ny;placed.push(e);
    e.atk=0;if(e.y>=line-1.5){e.atk=1;e.cd-=dt;if(e.cd<=0){e.cd=.8;const dmg=T.dps*.8;e.lunge=.18;
      if(tg===2){w.hp-=dmg;w.flash=.12;this.ev('bash',e,2);if(w.hp<=0)this.breakWall(w)}
      else if(tg===1){let f=sq.f[0];for(const g of sq.f)if(Math.abs(g.dx-e.col*14)<Math.abs(f.dx-e.col*14))f=g;f.hp-=dmg;f.flash=.12;this.ev('bash',e,1);this.cull(sq)}
      else{kp.hp-=dmg;this.dmg[l]+=dmg;kp.flash=.25;this.ev('bash',e,0)}}}
    if(e.lunge)e.lunge=Math.max(0,e.lunge-dt)}}
  for(const e of en)if(e.b)e.flash=Math.max(0,e.flash-dt);
  this.en=en.filter(e=>!e.dead);
  if(kp.hp<=0){kp.hp=0;this.over=-1;this.ev('lose')}
 }
 breakWall(w){if(this.walls[w.lane]!==w)return;this.walls[w.lane]=null;this.addPad('wall',w.lane);this.ev('wallbreak',w)}
 cull(sq){const n=sq.f.length;sq.f=sq.f.filter(f=>f.hp>0);if(sq.f.length<n)this.ev('fall',sq);if(!sq.f.length&&this.squads[sq.lane]===sq){this.squads[sq.lane]=null;this.addPad('fighters',sq.lane)}}
}

/* ---------- drawing ---------- */
const GOLD='#ffc312',INK='#2b1d3a';
function coin(g,x,y,r,spin){const w=Math.abs(Math.cos(spin||0))*.7+.3;g.fillStyle='#b97a00';ell(g,x,y+1.2,r*w,r);g.fillStyle=GOLD;ell(g,x,y,r*w,r);g.fillStyle='#fff3b0';ell(g,x-r*.25*w,y-r*.3,r*.3*w,r*.3)}
function shadow(g,x,y,r){g.fillStyle='rgba(20,40,20,.28)';ell(g,x,y,r,r*.42)}
function drawKing(g,x,y,t,k,s=1){const bob=k.mv?Math.sin(t*14)*1.6:Math.sin(t*3)*.6,f=k.face||1;
 shadow(g,x,y+11*s,11*s);g.save();g.translate(x,y+bob*s);g.scale(s,s);
 /* cape */
 g.fillStyle='#c0273d';g.beginPath();g.moveTo(-8*f,-6);g.quadraticCurveTo(-17*f,4+(k.mv?Math.sin(t*14+1)*2:0),-12*f,12);g.lineTo(-2*f,10);g.closePath();g.fill();
 /* feet */
 g.fillStyle=INK;const st=k.mv?Math.sin(t*14)*3:0;ell(g,-4+st,11,3.4,2.4);ell(g,4-st,11,3.4,2.4);
 /* robe */
 g.fillStyle='#3d6df2';rr(g,-8.5,-6,17,17,7);g.fill();g.fillStyle='#f4f6ff';g.fillRect(-1.6,-5,3.2,15);g.fillStyle=GOLD;g.fillRect(-8,3,16,2.6);
 /* head */
 g.fillStyle='#ffd9b0';dot(g,0,-11,7.4);g.fillStyle=INK;dot(g,2.2*f-2.4,-11.5,1.1);dot(g,2.2*f+2.4,-11.5,1.1);
 g.fillStyle='#e9e2d0';g.beginPath();g.arc(1.2*f,-8.2,4.6,.1*Math.PI,.9*Math.PI);g.fill();
 /* crown */
 g.fillStyle=GOLD;g.strokeStyle='#b97a00';g.lineWidth=1;g.beginPath();g.moveTo(-7,-15);g.lineTo(-8,-23);g.lineTo(-3.6,-19);g.lineTo(0,-25);g.lineTo(3.6,-19);g.lineTo(8,-23);g.lineTo(7,-15);g.closePath();g.fill();g.stroke();
 g.fillStyle='#ff4757';dot(g,0,-18,1.5);
 g.restore();
 /* sword */
 g.save();g.translate(x,y-2*s+bob*s);const sw=k.sw>0?k.sw/.2:0;const a=k.sw>0?(k.ang||0)-1.2+2.4*(1-sw):(f>0?-.5:Math.PI+.5);
 if(sw>0){g.strokeStyle=`rgba(255,255,255,${sw*.8})`;g.lineWidth=5*s;g.lineCap='round';g.beginPath();g.arc(0,0,24*s,(k.ang||0)-1.2,a);g.stroke()}
 g.rotate(a);g.fillStyle='#8a5a2b';g.fillRect(7*s,-1.5*s,5*s,3*s);g.fillStyle=GOLD;g.fillRect(11*s,-4*s,2.4*s,8*s);g.fillStyle='#eef3ff';g.beginPath();g.moveTo(13*s,-2*s);g.lineTo(27*s,-1.2*s);g.lineTo(30*s,0);g.lineTo(27*s,1.2*s);g.lineTo(13*s,2*s);g.closePath();g.fill();g.restore()}
const EC={grunt:['#6fbf4a','#3f7d2c'],runner:['#b06cf0','#6c36a8'],brute:['#5f7fa6','#34506f'],giant:['#d9824a','#8c4a22'],pusher:['#3fb8a8','#1f7468']};
function drawEnemy(g,e,t){const c=EC[e.type],r=e.r,T=e.type,wob=Math.sin(t*(T==='runner'?16:9)+e.ph),x=e.x,y=e.y+(e.lunge?Math.sin(e.lunge/.18*Math.PI)*5:0);
 shadow(g,x,e.y+r*.95,r*1.05);const fl=e.flash>0;
 g.fillStyle=INK;ell(g,x-r*.45+wob*1.5,y+r*.9,r*.34,r*.24);ell(g,x+r*.45-wob*1.5,y+r*.9,r*.34,r*.24);
 g.fillStyle=fl?'#fff':c[1];ell(g,x,y+1.5,r,r*.98);g.fillStyle=fl?'#fff':c[0];ell(g,x,y-.5+wob*.5,r*.94,r*.9);
 if(!fl){g.fillStyle='rgba(255,255,255,.22)';ell(g,x-r*.3,y-r*.42,r*.36,r*.24);
  /* face */
  g.fillStyle='#fff';ell(g,x-r*.36,y+r*.05,r*.24,r*.26);ell(g,x+r*.36,y+r*.05,r*.24,r*.26);g.fillStyle=INK;dot(g,x-r*.33,y+r*.14,r*.12);dot(g,x+r*.33,y+r*.14,r*.12);
  g.strokeStyle=INK;g.lineWidth=Math.max(1.4,r*.16);g.lineCap='round';g.beginPath();g.moveTo(x-r*.66,y-r*.3);g.lineTo(x-r*.14,y-r*.12);g.moveTo(x+r*.66,y-r*.3);g.lineTo(x+r*.14,y-r*.12);g.stroke();
  if(T==='grunt'||T==='pusher'){g.fillStyle=c[1];g.beginPath();g.moveTo(x-r*.9,y-r*.3);g.lineTo(x-r*1.5,y-r*.75);g.lineTo(x-r*.7,y-r*.62);g.closePath();g.fill();g.beginPath();g.moveTo(x+r*.9,y-r*.3);g.lineTo(x+r*1.5,y-r*.75);g.lineTo(x+r*.7,y-r*.62);g.closePath();g.fill()}
  if(T==='runner'){g.fillStyle='#ffdd59';g.beginPath();g.moveTo(x-r*.8,y-r*.55);g.lineTo(x,y-r*1.7);g.lineTo(x+r*.8,y-r*.55);g.closePath();g.fill()}
  if(T==='brute'){g.fillStyle='#8f9bb0';g.beginPath();g.arc(x,y-r*.3,r*.92,Math.PI,TAU);g.fill();g.fillStyle='#c9d2e0';g.fillRect(x-1.5,y-r*1.25,3,r*.5);
   g.fillStyle='#7a4a26';ell(g,x,y+r*.72,r*.78,r*.56);g.fillStyle='#c9d2e0';ell(g,x,y+r*.72,r*.6,r*.4);g.fillStyle='#7a4a26';dot(g,x,y+r*.72,r*.16)}
  if(T==='giant'){g.fillStyle='#fff';g.beginPath();g.moveTo(x-r*.42,y+r*.55);g.lineTo(x-r*.3,y+r*.2);g.lineTo(x-r*.16,y+r*.55);g.closePath();g.fill();g.beginPath();g.moveTo(x+r*.42,y+r*.55);g.lineTo(x+r*.3,y+r*.2);g.lineTo(x+r*.16,y+r*.55);g.closePath();g.fill();
   g.save();g.translate(x+r*1.05,y-r*.1);g.rotate(.5+wob*.15);g.fillStyle='#7a4a26';rr(g,-3,-r*1.3,6,r*1.5,3);g.fill();g.fillStyle='#5c3518';ell(g,0,-r*1.3,6.5,8);g.restore()}}
 if(e.hp<e.max){const w=Math.max(16,r*2);g.fillStyle='rgba(0,0,0,.45)';rr(g,x-w/2,e.y-r-9,w,4,2);g.fill();g.fillStyle='#ff5f6d';rr(g,x-w/2,e.y-r-9,w*clamp(e.hp/e.max,0,1),4,2);g.fill()}}
function drawFighter(g,x,y,t,f,i){shadow(g,x,y+9,8);const b=Math.sin(t*4+i)*.6,fl=f&&f.flash>0;
 g.fillStyle=INK;ell(g,x-3,y+8.5,2.8,2);ell(g,x+3,y+8.5,2.8,2);
 g.fillStyle=fl?'#fff':'#3d6df2';rr(g,x-6.5,y-4+b,13,13,5);g.fill();
 g.fillStyle=fl?'#fff':'#b9c4d6';dot(g,x,y-8+b,6);g.fillStyle=INK;g.fillRect(x-4,y-9+b,8,2.2);g.fillStyle=fl?'#fff':'#ff4757';ell(g,x,y-14.5+b,1.8,3);
 g.fillStyle='#f4f6ff';ell(g,x-6,y+2+b,4.6,5.6);g.fillStyle='#3d6df2';ell(g,x-6,y+2+b,2.2,3);
 g.save();g.translate(x+7,y+1+b);g.rotate(f&&f.sw>0?-2.2+(1-f.sw/.18)*1.6:-.5);g.fillStyle='#eef3ff';g.fillRect(-1.1,-13,2.2,13);g.fillStyle=GOLD;g.fillRect(-3,-1,6,2);g.restore()}
function drawTower(g,x,y,lv,t,pop){g.save();g.translate(x,y);const s=pop<1?1+Math.sin(pop*Math.PI)*.25:1;g.scale(1/Math.sqrt(s)*(pop<.15?pop/.15:1),s*(pop<.15?pop/.15:1));
 shadow(g,0,14,22);
 const st=['#a9b2c3','#8e98ab','#6f7a90'];
 g.fillStyle=st[2];rr(g,-15,-22,30,38,5);g.fill();g.fillStyle=st[0];rr(g,-15,-24,27,38,5);g.fill();
 g.fillStyle=st[1];for(let i=0;i<3;i++){g.fillRect(-12+i*9,-14+i%2*10,6,3);g.fillRect(-9+i*7,2-i%2*5,5,3)}
 g.fillStyle='#3a2a1c';rr(g,-4,2,8,12,4);g.fill();
 /* top */
 g.fillStyle='#7a4a26';rr(g,-19,-34,38,12,3);g.fill();g.fillStyle='#96602f';rr(g,-19,-36,38,10,3);g.fill();
 g.fillStyle='#96602f';for(let i=0;i<4;i++)g.fillRect(-19+i*10.6,-41,6.4,6);
 /* archer */
 const b=Math.sin(t*3)*.6;g.fillStyle='#2ea55a';rr(g,-5,-48+b,10,10,4);g.fill();g.fillStyle='#ffd9b0';dot(g,0,-52+b,4.6);g.fillStyle='#1f7a40';g.beginPath();g.arc(0,-53+b,4.8,Math.PI,TAU);g.fill();
 g.strokeStyle='#5c3518';g.lineWidth=1.6;g.beginPath();g.arc(7,-46+b,6,-1.2,1.2);g.stroke();
 /* rank flags */
 for(let i=0;i<lv;i++){g.fillStyle=GOLD;g.beginPath();const sx=-9+i*9;g.moveTo(sx,-28);g.lineTo(sx+3,-22);g.lineTo(sx-3,-22);g.closePath();g.fill()}
 g.restore()}
function drawWall(g,x,w,t){const k=w.flash>0;for(let i=0;i<6;i++){const px=x-27+i*10.8,h=22+(i%2)*4;g.fillStyle='#5c3518';rr(g,px,w.y-h+8+2,9.6,h,2);g.fill();g.fillStyle=k?(i%2?'#d9a066':'#cf9458'):i%2?'#a56a34':'#96602f';g.beginPath();g.moveTo(px,w.y-h+12);g.lineTo(px+4.8,w.y-h+4);g.lineTo(px+9.6,w.y-h+12);g.lineTo(px+9.6,w.y+6);g.lineTo(px,w.y+6);g.closePath();g.fill()}
 g.fillStyle='#5c3518';g.fillRect(x-28,w.y-6,58,3.4);
 if(w.hp<w.max){g.fillStyle='rgba(0,0,0,.45)';rr(g,x-20,w.y-28,40,4,2);g.fill();g.fillStyle='#ffb347';rr(g,x-20,w.y-28,40*clamp(w.hp/w.max,0,1),4,2);g.fill()}}
function drawBoulder(g,b){shadow(g,b.x,b.y+17,22);g.save();g.translate(b.x,b.y);g.rotate(b.rot);g.fillStyle='#5b5f6b';dot(g,0,1.5,20);g.fillStyle='#8a8f9c';dot(g,0,0,19.5);g.fillStyle='#a9aebb';ell(g,-5,-7,9,6);g.strokeStyle='#5b5f6b';g.lineWidth=2;g.lineCap='round';g.beginPath();g.moveTo(-12,4);g.lineTo(-4,8);g.lineTo(2,3);g.moveTo(6,-12);g.lineTo(11,-4);g.moveTo(4,12);g.lineTo(10,9);g.stroke();g.restore()}
function padIcon(g,type,x,y,c){g.fillStyle=c;g.strokeStyle=c;
 if(type==='tower'){g.fillRect(x-5,y-4,10,11);g.fillRect(x-7,y-8,3.4,5);g.fillRect(x-1.7,y-8,3.4,5);g.fillRect(x+3.6,y-8,3.4,5)}
 else if(type==='fighters'){g.lineWidth=2.4;g.lineCap='round';g.beginPath();g.moveTo(x-6,y+6);g.lineTo(x+6,y-7);g.moveTo(x+6,y+6);g.lineTo(x-6,y-7);g.stroke()}
 else if(type==='wall'){for(let i=0;i<3;i++){g.beginPath();g.moveTo(x-8+i*5.6,y+7);g.lineTo(x-8+i*5.6,y-3);g.lineTo(x-5.6+i*5.6,y-8);g.lineTo(x-3.2+i*5.6,y-3);g.lineTo(x-3.2+i*5.6,y+7);g.closePath();g.fill()}}
 else{g.beginPath();g.moveTo(x-8,y+6);g.lineTo(x-9,y-6);g.lineTo(x-4,y-1);g.lineTo(x,y-8);g.lineTo(x+4,y-1);g.lineTo(x+9,y-6);g.lineTo(x+8,y+6);g.closePath();g.fill()}}
const PADC={tower:'#ffe08a',fighters:'#9fd0ff',wall:'#f0c9a0',keep:'#ffb3d1'};
const PADN={tower:'Tower',fighters:'Squad',wall:'Wall',keep:'Keep'};
function drawPad(g,p,t,now,can){const a=clamp((now-p.born)/.35,0,1),s=a<1?.4+.6*a+Math.sin(a*Math.PI)*.2:1,c=PADC[p.type],f=p.paid/p.cost;
 g.save();g.translate(p.x,p.y);g.scale(s,s);
 g.fillStyle='rgba(20,50,20,.25)';rr(g,-23,-23,46,46,9);g.fill();
 if(f>0){g.save();rr(g,-21,-21,42,42,8);g.clip();g.fillStyle=GOLD;g.globalAlpha=.85;g.fillRect(-21,21-42*f,42,42*f);g.fillStyle='#fff3b0';g.fillRect(-21,21-42*f,42,2.5);g.restore()}
 g.strokeStyle=c;g.lineWidth=2.6;g.setLineDash([7,5]);g.lineDashOffset=-t*(p.dwell>0?40:8);rr(g,-21,-21,42,42,8);g.stroke();g.setLineDash([]);
 g.globalAlpha=can?1:.75;padIcon(g,p.type,0,-6,f>.5?INK:c);g.globalAlpha=1;
 coin(g,-9,11,4.6,0);label(g,String(p.cost-p.paid),5,11.5,13,can?'#fff':'#ffd6d6',INK,3);
 label(g,(p.type==='tower'&&p.lv>1?'Tower '+'★'.repeat(p.lv-1):p.type==='keep'?'Keep +':PADN[p.type]),0,31,11,c,INK,3);
 g.restore()}
function field(nl,lx,WW=LW){const ox=WW/2-200;return sprite(WW,LH,0,0,g=>{const R=rng(nl*99+5);const LW=WW;
 const gr=g.createLinearGradient(0,0,0,LH);gr.addColorStop(0,'#5fae4e');gr.addColorStop(1,'#79c25a');g.fillStyle=gr;g.fillRect(0,0,LW,LH);
 for(let i=0;i<Math.round(70*WW/400);i++){g.fillStyle=i%2?'rgba(255,255,255,.05)':'rgba(20,70,20,.07)';ell(g,R()*LW,R()*LH,18+R()*34,10+R()*16)}
 /* roads */
 for(const x of lx){g.fillStyle='#b58a56';rr(g,x-29,-10,58,KEEPY+40,10);g.fill();g.fillStyle='#d4ab73';rr(g,x-25,-10,50,KEEPY+40,9);g.fill();
  for(let i=0;i<46;i++){g.fillStyle=i%3?'rgba(120,80,40,.16)':'rgba(255,240,200,.2)';ell(g,x-20+R()*40,R()*KEEPY,2+R()*5,1.5+R()*2.5)}}
 /* tufts, flowers, rocks off the roads */
 for(let i=0;i<Math.round(120*WW/400);i++){const x=R()*LW,y=60+R()*600;if(lx.some(l=>Math.abs(l-x)<36))continue;const k=R();
  if(k<.55){g.strokeStyle='#3f8f3a';g.lineWidth=1.6;g.lineCap='round';g.beginPath();g.moveTo(x-3,y);g.lineTo(x-4.5,y-6);g.moveTo(x,y);g.lineTo(x,y-8);g.moveTo(x+3,y);g.lineTo(x+4.5,y-6);g.stroke()}
  else if(k<.8){g.fillStyle=['#fff','#ffe08a','#ffb3d1'][i%3];for(let j=0;j<5;j++)dot(g,x+Math.cos(j*1.256)*2.6,y+Math.sin(j*1.256)*2.6,1.7);g.fillStyle='#ff9f1a';dot(g,x,y,1.4)}
  else{g.fillStyle='rgba(20,50,20,.22)';ell(g,x+1,y+3,7,3);g.fillStyle='#9aa3b2';ell(g,x,y,6,4.4);g.fillStyle='#c3cad6';ell(g,x-1.5,y-1.4,3,1.8)}}
 /* keep: curtain wall and gatehouse */
 const wy=KEEPY+14;g.fillStyle='rgba(20,40,20,.3)';g.fillRect(0,wy-6,LW,10);
 g.fillStyle='#8791a5';g.fillRect(0,wy,LW,LH-wy);g.fillStyle='#a9b2c3';g.fillRect(0,wy,LW,22);
 for(let x=-4;x<LW;x+=27){g.fillStyle='#a9b2c3';rr(g,x,wy-10,17,14,2);g.fill();g.fillStyle='#c3cad6';g.fillRect(x,wy-10,17,3)}
 for(let r=0;r<5;r++)for(let x=(r%2)*-16;x<LW;x+=32){g.strokeStyle='rgba(60,70,95,.35)';g.lineWidth=1.2;g.strokeRect(x,wy+22+r*16,32,16)}
 g.translate(ox,0);g.fillStyle='#6f7a90';rr(g,150,wy-4,100,LH-wy+10,6);g.fill();g.fillStyle='#b7bfce';rr(g,150,wy-6,96,LH-wy+10,6);g.fill();
 for(let i=0;i<5;i++){g.fillStyle='#b7bfce';rr(g,150+i*20.4,wy-17,14,14,2);g.fill()}
 g.fillStyle='#4b2e16';g.beginPath();g.moveTo(180,LH);g.lineTo(180,wy+38);g.quadraticCurveTo(200,wy+14,220,wy+38);g.lineTo(220,LH);g.closePath();g.fill();
 g.strokeStyle='#2f1b0b';g.lineWidth=1.5;for(let i=1;i<4;i++){g.beginPath();g.moveTo(180+i*10,wy+30);g.lineTo(180+i*10,LH);g.stroke()}
 },2)}

/* ---------- game ---------- */
const King={
 Sim,ET,BAL,BIG,
 sk(){return 'kingStars'+(AP.big&&AP.big()?'Big':'')},
 bestLine(){const s=store.get(this.sk(),0);return s?`Best ${'★'.repeat(s)}${'☆'.repeat(3-s)}`:''},
 begin(arc){this.arc=arc||null;this.big=!arc&&!!(AP.big&&AP.big());this.lk=this.big&&AP.lvKey?AP.lvKey('king'):'kingLevel';this.level=arc?Math.min(arc.level*2-1,20):store.get(this.lk,1);this.tries=0;this.setup()},
 setup(){const L=this.level;this.tries=(this.tries||0)+1;this.fx=new FX();this.t=0;this.shake=0;this.banner=null;this.endT=0;this.fly=[];this.combo=0;this.comboT=0;this.bump=0;this.shown=0;this.hurtT=0;this.hint=L===1&&!this.arc;
  this.joy={on:false,ox:0,oy:0,x:0,y:0};this.keys={};this.tags=[];
  this.sim=new Sim(L,this.arc?1000+this.arc.round*13+((Math.random()*1e6)|0):this.tries,!!this.arc,(...a)=>this.onEv(...a),this.big);
  this.shown=this.sim.coins;
  const bk=this.sim.nl+':'+this.sim.WW;if(!this.bg||this.bgN!==bk){this.bg=field(this.sim.nl,this.sim.lx,this.sim.WW);this.bgN=bk}
  this.cam=this.camT();
  hud('Crown Control','Level '+L,'Wave 0/'+this.sim.W);dock(null)},
 /* camera: Big boards are wider than the screen and pan sideways with the monarch */
 camT(){const s=this.sim;return clamp(s.king.x-LW/2,0,s.WW-LW)},
 wx(x,m){return clamp(x,m,this.sim.WW-m)},
 onEv(k,a,b){const s=this.sim,fx=this.fx;
  if(k==='hit'){fx.puff(a.x,a.y-2,'rgba(255,255,255,.9)',2,40,2.5);if(b==='king')sfx.tap()}
  else if(k==='die'){fx.puff(a.x,a.y,EC[a.type][0],6,60,5);fx.ring(a.x,a.y,a.r,'#fff',.6);sfx.pop(2);if(a.type==='giant'){this.shake=.4;fx.burst(a.x,a.y,[GOLD,'#fff',EC.giant[0]],26,220);fx.text(a.x,a.y-30,'Giant down!',GOLD,18)}}
  else if(k==='coin'){this.combo=this.comboT>0?Math.min(this.combo+1,16):0;this.comboT=.5;sfx.pop(this.combo);this.bump=.16;fx.puff(s.king.x,s.king.y-22,'rgba(255,220,90,.9)',1,20,3)}
  else if(k==='pay'){this.fly.push({x:s.king.x,y:s.king.y-18,p:a,t:0});sfx.tick()}
  else if(k==='build'){this.shake=.28;fx.ring(a.x,a.y,26,'#fff',.6);fx.ring(a.x,a.y,40,GOLD,.6);fx.burst(a.x,a.y-10,[GOLD,'#fff',PADC[a.type]],20,200);fx.puff(a.x,a.y+8,'rgba(255,255,255,.85)',10,70,7);
   if(a.type==='wall'&&s.boulders.some(b=>b.lane===a.lane&&b.y>=WALL_Y))fx.text(this.wx(s.lx[a.lane],110),WALL_Y-64,'Too late for this boulder!','#ffb347',15,2);
   fx.text(a.x,a.y-46,a.type==='tower'?(a.lv>1?'Tower upgraded!':'Archer tower!'):a.type==='fighters'?'Squad hired!':a.type==='wall'?'Wall up!':'Keep fortified!','#fff',17,1.1);sfx.vroom();sfx.size();this.hint=false}
  else if(k==='wave'){this.banner={t:0,txt:a===s.W-1?'Final wave!':'Wave '+(a+1)};sfx.go();setPill(`Wave ${a+1}/${s.W}`,a===s.W-1)}
  else if(k==='bonk'){this.shake=Math.max(this.shake,.15);fx.puff(s.king.x,s.king.y,'rgba(255,255,255,.9)',6,80,4);fx.text(s.king.x,s.king.y-40,'Oof!','#ff9f9f',15,.7);sfx.nope&&sfx.nope()}
  else if(k==='boulder'){fx.text(this.wx(a.x,70),168,'Boulder! -40 if it lands','#ffb347',18,2.2);sfx.honk()}
  else if(k==='bash'){if(b===0){this.hurtT=.3;if(this.shake<.12)this.shake=.12;if(!this.nopeT||this.t-this.nopeT>.5){this.nopeT=this.t;sfx.nope()}fx.puff(a.x,KEEPY+12,'rgba(230,230,240,.9)',2,40,4)}else fx.puff(a.x,a.y+a.r,'rgba(255,255,255,.8)',1,30,3)}
  else if(k==='crash'){this.shake=.6;this.hurtT=.6;fx.burst(a.x,KEEPY+8,['#8a8f9c','#5b5f6b','#c3cad6'],30,260);fx.text(a.x,KEEPY-30,'-40','#ff5f6d',24,1.2);sfx.lose()}
  else if(k==='crumble'){fx.burst(a.x,a.y,['#8a8f9c','#5b5f6b','#c3cad6'],22,200);fx.text(a.x,a.y-26,'Boulder stopped!','#fff',16,1.1);sfx.park()}
  else if(k==='wallbreak'){fx.burst(s.lx[a.lane],a.y,['#96602f','#5c3518','#a56a34'],18,180);sfx.nope()}
  else if(k==='fall'){fx.puff(s.lx[a.lane],a.y-a.adv,'#9fd0ff',6,60,5)}
  else if(k==='win'){const n=fx.p.length;fx.confetti();for(let i=n;i<fx.p.length;i++)fx.p[i].x+=this.cam;sfx.win()}
  else if(k==='lose'){this.shake=.7;sfx.lose();const n=Math.round(s.WW/80);for(let i=0;i<n;i++)fx.burst(40+i*80,KEEPY+20,['#8791a5','#c3cad6','#ff7f50'],14,220)}},
 down(p){const j=this.joy;j.on=true;j.ox=j.x=p.x;j.oy=j.y=p.y},
 move(p){const j=this.joy;if(!j.on)return;j.x=p.x;j.y=p.y;const dx=j.x-j.ox,dy=j.y-j.oy,d=Math.hypot(dx,dy);if(d>46){j.ox=j.x-dx/d*46;j.oy=j.y-dy/d*46}},
 up(){this.joy.on=false},
 key(k,on){const m={ArrowLeft:'l',ArrowRight:'r',ArrowUp:'u',ArrowDown:'d',a:'l',d:'r',w:'u',s:'d',A:'l',D:'r',W:'u',S:'d'}[k];if(!m)return false;this.keys[m]=on;return true},
 input(){const j=this.joy,K=this.keys;let mx=0,my=0;if(j.on){const dx=j.x-j.ox,dy=j.y-j.oy,d=Math.hypot(dx,dy);if(d>6){const m=Math.min(1,d/40);mx=dx/d*m;my=dy/d*m}}
  if(K.l)mx-=1;if(K.r)mx+=1;if(K.u)my-=1;if(K.d)my+=1;return[mx,my]},
 update(dt){if(!this.sim||!(dt>0))return;this.t+=dt;const s=this.sim;this.fx.update(dt);this.shake=Math.max(0,this.shake-dt);this.comboT-=dt;this.bump=Math.max(0,this.bump-dt);this.hurtT=Math.max(0,this.hurtT-dt);
  this.cam=lerp(this.cam,this.camT(),Math.min(1,dt*7));
  if(this.banner){this.banner.t+=dt;if(this.banner.t>2.1)this.banner=null}
  for(const f of this.fly)f.t+=dt*4.5;this.fly=this.fly.filter(f=>f.t<1);
  this.shown=lerp(this.shown,s.coins,Math.min(1,dt*14));
  if(!s.over){const[mx,my]=this.input();s.step(dt,mx,my);
   setSub(`Level ${this.level} · Keep ${Math.ceil(s.keep.hp)}/${s.keep.max}`)}
  else{this.endT+=dt;if(this.endT>1.5&&!this.ended){this.ended=true;this.finish()}}},
 finish(){const s=this.sim,win=s.over>0,hp=s.keep.hp/s.keep.max;this.ended=false;this.endT=-1e9;
  if(this.arc){AP.arcade.end(win,win?70+Math.round(hp*110):0);return}
  if(win){const stars=hp>=.8?3:hp>=.4?2:1;store.set(this.sk(),Math.max(stars,store.get(this.sk(),0)));this.level++;store.set(this.lk,this.level);this.tries=0;
   modal({title:'The keep stands!',stars,text:`All ${s.W} waves beaten with the keep at ${Math.round(hp*100)}% and ${s.earned} coins collected.`,btns:[{t:'Next level',p:1,f:()=>this.setup()},{t:'Menu',f:()=>location.hash=''}]})}
  else{let w=0;for(let i=1;i<s.nl;i++)if(s.dmg[i]>s.dmg[w])w=i;const LN={2:['left','right'],3:['left','middle','right'],4:['far left','left','right','far right'],5:['far left','left','middle','right','far right']},nm=s.nl===1?'the road':'the '+LN[s.nl][w]+' lane',bare=!s.squads[w]&&!s.walls[w];
   let why=s.dmg[w]>0?` Most of the damage came down ${nm}${bare?', which had no squad or wall':''}.`:'';if(s.bHits)why+=` ${s.bHits>1?s.bHits+' boulders':'A boulder'} landed for ${40*s.bHits}: a wall or squad stops one while you slay its pushers.`;
   why+=s.coins>=8?` You still had ${s.coins} coins unspent: stand on a pad to pour them in.`:' Squads and walls hold the lanes you cannot reach.';
   modal({title:'The keep has fallen',text:`Overrun on wave ${s.wi+1} of ${s.W}.${why}`,btns:[{t:'Try again',p:1,f:()=>this.setup()},{t:'Menu',f:()=>location.hash=''}]})}},
 draw(g){const s=this.sim;if(!s)return;const t=this.t,k=s.king;
  g.save();if(this.shake>0){const m=this.shake*14;g.translate(rand(-m,m),rand(-m,m))}
  const cam=this.cam;g.translate(-cam,0);
  blit(g,this.bg,0,0);
  /* king reach */
  g.strokeStyle='rgba(255,255,255,.2)';g.lineWidth=1.5;g.setLineDash([4,6]);g.lineDashOffset=-t*10;g.beginPath();g.ellipse(k.x,k.y+6,KING_R,KING_R*.9,0,0,TAU);g.stroke();g.setLineDash([]);
  for(const tw of s.towers){g.fillStyle='rgba(255,224,138,.1)';dot(g,tw.x,tw.y,TW[tw.lv].range);g.strokeStyle='rgba(255,224,138,.35)';g.lineWidth=1.5;g.beginPath();g.arc(tw.x,tw.y,TW[tw.lv].range,0,TAU);g.stroke()}
  for(const p of s.pads)if(p.type==='tower'&&p.lv===1){g.strokeStyle='rgba(255,224,138,.5)';g.lineWidth=1.5;g.setLineDash([5,7]);g.beginPath();g.arc(p.x,TOWER_Y,TW[1].range,0,TAU);g.stroke();g.setLineDash([]);if(this.hint)label(g,'archers cover this circle',this.wx(p.x,90),TOWER_Y-TW[1].range-10,11,'#ffe08a',INK,3)}
  for(const p of s.pads)drawPad(g,p,t,s.t,s.coins>=p.cost-p.paid);
  /* coins on the ground */
  for(const c of s.coinsL){const h=c.t<.3?Math.sin(c.t/.3*Math.PI)*10:0;g.fillStyle='rgba(20,40,20,.25)';ell(g,c.x,c.y+5,4,1.8);coin(g,c.x,c.y-h,4.6,c.t*7+c.x)}
  /* y-sorted actors */
  const A=[];this.tags=[];
  for(const e of s.en)A.push([e.y+e.r,0,e]);
  for(const b of s.boulders)A.push([b.y+18,1,b]);
  for(const tw of s.towers)A.push([tw.y+16,2,tw]);
  for(let l=0;l<s.nl;l++){const w=s.walls[l];if(w)A.push([w.y+6,3,w]);const sq=s.squads[l];if(sq)sq.f.forEach((f,i)=>A.push([sq.y-sq.adv+10+(i===1?2:0),4,f,sq,i]))}
  A.push([k.y+11,5,k]);A.sort((a,b)=>a[0]-b[0]);
  for(const a of A){const o=a[2];
   if(a[1]===0)drawEnemy(g,o,t);else if(a[1]===1){drawBoulder(g,o);const n=o.push.length,sqd=s.squads[o.lane],past=o.y>=WALL_Y||(o.y>WALL_Y-26&&!s.walls[o.lane]),cap=!past?'wall/squad blocks':o.y<SQUAD_Y-40||sqd?'only a squad blocks':'slay them or -40';g.strokeStyle='rgba(255,179,71,.55)';g.lineWidth=3;g.setLineDash([6,8]);g.lineDashOffset=-t*30;g.beginPath();g.moveTo(o.x,o.y+24);g.lineTo(o.x,KEEPY);g.stroke();g.setLineDash([]);const sd=s.side[o.lane];{const ty=Math.max(116,o.y-24-(n>2?34:17)-16);this.tags.push([`Slay ${n} pusher${n>1?'s':''}`,o.x,ty,'#fff',sd],[cap,o.x,Math.max(ty+22,o.y+36),'#ffb347',sd])}}
   else if(a[1]===2)drawTower(g,o.x,o.y,o.lv,t,clamp((s.t-o.born)/.45,0,1));
   else if(a[1]===3)drawWall(g,s.lx[o.lane],o,t);
   else if(a[1]===4){const sq=a[3],pop=clamp((s.t-sq.born)/.3,0,1);drawFighter(g,s.lx[sq.lane]+o.dx,sq.y-sq.adv+(a[4]===1?2:0)-(1-pop)*18,t,o,a[4]);
    if(o.hp<11.5){g.fillStyle='rgba(0,0,0,.45)';rr(g,s.lx[sq.lane]+o.dx-7,sq.y-sq.adv-24,14,3,1.5);g.fill();g.fillStyle='#5fd0ff';rr(g,s.lx[sq.lane]+o.dx-7,sq.y-sq.adv-24,14*clamp(o.hp/12,0,1),3,1.5);g.fill()}}
   else drawKing(g,o.x,o.y,t,o)}
  /* arrows */
  for(const a of s.arrows){const u=clamp(a.t/a.d,0,1),x=lerp(a.x0,a.tx,u),y=lerp(a.y0,a.ty,u)-Math.sin(u*Math.PI)*26,u2=Math.min(1,u+.06),x2=lerp(a.x0,a.tx,u2),y2=lerp(a.y0,a.ty,u2)-Math.sin(u2*Math.PI)*26,an=Math.atan2(y2-y,x2-x);
   g.save();g.translate(x,y);g.rotate(an);g.strokeStyle='#5c3518';g.lineWidth=1.8;g.beginPath();g.moveTo(-9,0);g.lineTo(4,0);g.stroke();g.fillStyle='#eef3ff';g.beginPath();g.moveTo(8,0);g.lineTo(3,-2.6);g.lineTo(3,2.6);g.closePath();g.fill();g.fillStyle='#ff4757';g.fillRect(-10,-2,4,4);g.restore()}
  /* coins pouring into a pad */
  for(const f of this.fly){const u=f.t,x=lerp(f.x,f.p.x,u),y=lerp(f.y,f.p.y,u)-Math.sin(u*Math.PI)*22;coin(g,x,y,4.4,u*9)}
  /* keep archers and banner */
  const kp=s.keep;if(kp.lv>0){for(let i=0;i<kp.lv*2;i++){const x=[168,232,112,288][i]+s.WW/2-200,y=KEEPY+6;g.fillStyle='#2ea55a';rr(g,x-5,y-6,10,10,4);g.fill();g.fillStyle='#ffd9b0';dot(g,x,y-10,4.4);g.fillStyle='#1f7a40';g.beginPath();g.arc(x,y-11,4.6,Math.PI,TAU);g.fill()}}
  g.strokeStyle='#5c3518';g.lineWidth=2.4;g.beginPath();g.save();g.translate(s.WW/2-200,0);g.moveTo(200,KEEPY+2);g.lineTo(200,KEEPY-28);g.stroke();g.fillStyle=kp.lv>1?GOLD:kp.lv?'#ff7f50':'#3d6df2';g.beginPath();g.moveTo(201,KEEPY-28);g.quadraticCurveTo(212,KEEPY-26+Math.sin(t*5)*2,222,KEEPY-22+Math.sin(t*5+1)*2);g.quadraticCurveTo(212,KEEPY-18,201,KEEPY-16);g.closePath();g.fill();g.restore();
  if(kp.flash>0){g.fillStyle=`rgba(255,80,80,${kp.flash*.9})`;g.fillRect(0,KEEPY+4,s.WW,LH-KEEPY)}
  for(const q of this.tags){const hw=q[0].length*3.1+7,x=clamp(q[1]-q[4]*30,cam+hw+3,cam+LW-hw-3);g.fillStyle='rgba(43,29,58,.82)';rr(g,x-hw,q[2]-9,hw*2,18,9);g.fill();label(g,q[0],x,q[2]+.5,11,q[3],INK,2)}
  if(k.stun>0)for(let i=0;i<3;i++){const a=t*9+i*TAU/3;label(g,'★',k.x+Math.cos(a)*11,k.y-30+Math.sin(a)*4,10,GOLD,INK,2)}
  this.fx.draw(g);
  g.restore();
  if(s.WW>LW)this.drawEdges(g,cam);
  /* keep health bar */
  const hw=250,hx=75,hy=LH-34,hp=clamp(kp.hp/kp.max,0,1);
  g.fillStyle='rgba(43,29,58,.85)';rr(g,hx-4,hy-4,hw+8,24,12);g.fill();g.fillStyle='#4a3560';rr(g,hx,hy,hw,16,8);g.fill();
  if(hp>0){const c=hp>.5?'#2ed573':hp>.25?'#ffc312':'#ff4757';g.fillStyle=c;rr(g,hx,hy,Math.max(16,hw*hp),16,8);g.fill();g.fillStyle='rgba(255,255,255,.35)';rr(g,hx+3,hy+2,Math.max(10,hw*hp-6),5,3);g.fill()}
  label(g,`Keep ${Math.ceil(kp.hp)}`,hx+hw/2,hy+8.5,12,'#fff',INK,3);
  /* coin purse */
  const bs=1+this.bump*2.2;g.save();g.translate(52,84);g.scale(bs,bs);g.fillStyle='rgba(43,29,58,.82)';rr(g,-40,-15,80,30,15);g.fill();coin(g,-24,0,9,0);label(g,String(Math.round(this.shown)),10,1,18,'#fff',INK,3);g.restore();
  /* incoming markers */
  if(s.wi<s.W-1&&s.wi>=0&&s.nextAt-s.t<3&&s.q.length===0){label(g,'Next wave in '+Math.max(1,Math.ceil(s.nextAt-s.t)),200,84,14,'#fff',INK,3)}
  if(this.hurtT>0){const v=g.createRadialGradient(200,380,200,200,380,460);v.addColorStop(0,'rgba(255,0,0,0)');v.addColorStop(1,`rgba(255,40,40,${this.hurtT*.9})`);g.fillStyle=v;g.fillRect(0,0,LW,LH)}
  /* wave banner */
  if(this.banner){const b=this.banner,u=b.t,a=u<.25?u/.25:u>1.7?Math.max(0,(2.1-u)/.4):1,sc=u<.25?1.5-.5*a:1;g.globalAlpha=a;g.fillStyle='rgba(43,29,58,.72)';g.fillRect(0,196,LW,62);g.fillStyle=GOLD;g.fillRect(0,196,LW,3);g.fillRect(0,255,LW,3);label(g,b.txt,200,228,34*sc,b.txt[0]==='F'?'#ff7f50':'#fff',INK,6);g.globalAlpha=1}
  /* first-level coaching */
  if(this.hint&&s.pads.length){const p=s.pads[0],b=Math.sin(t*5)*4,px=p.x-cam;label(g,'Drag to walk. Stand on the pad to pay for a tower.',200,128,15,'#fff',INK,4);g.fillStyle='#fff';g.strokeStyle=INK;g.lineWidth=2;g.beginPath();g.moveTo(px,p.y-30+b);g.lineTo(px-9,p.y-44+b);g.lineTo(px+9,p.y-44+b);g.closePath();g.fill();g.stroke()}
  /* joystick */
  const j=this.joy;if(j.on&&!s.over){g.fillStyle='rgba(255,255,255,.14)';dot(g,j.ox,j.oy,46);g.strokeStyle='rgba(255,255,255,.5)';g.lineWidth=2;g.beginPath();g.arc(j.ox,j.oy,46,0,TAU);g.stroke();g.fillStyle='rgba(255,255,255,.6)';dot(g,j.x,j.y,17)}
 },
 /* Big boards: a strip map of the whole field, and edge arrows for lanes under attack off screen */
 drawEdges(g,cam){const s=this.sim,t=this.t,mx=272,my=74,mw=118,mh=20,sc=mw/s.WW,ys=mh/KEEPY;
  g.fillStyle='rgba(43,29,58,.82)';rr(g,mx-4,my-4,mw+8,mh+8,7);g.fill();
  for(const x of s.lx){g.fillStyle='rgba(212,171,115,.55)';g.fillRect(mx+x*sc-2,my,4,mh)}
  g.strokeStyle='rgba(255,255,255,.75)';g.lineWidth=1.2;g.strokeRect(mx+cam*sc,my-1,LW*sc,mh+2);
  for(const e of s.en){g.fillStyle=e.type==='giant'?'#ff7f50':'#ff5f6d';g.fillRect(mx+e.x*sc-1,my+clamp(e.y,0,KEEPY)*ys-1,e.type==='giant'?3.5:2.2,e.type==='giant'?3.5:2.2)}
  for(const b of s.boulders){g.fillStyle='#c3cad6';dot(g,mx+b.x*sc,my+clamp(b.y,0,KEEPY)*ys,2.4)}
  g.fillStyle='#ffc312';dot(g,mx+s.king.x*sc,my+clamp(s.king.y,0,KEEPY)*ys,2.6);
  for(let l=0;l<s.nl;l++){const x=s.lx[l];if(x>cam-12&&x<cam+LW+12)continue;let n=0,lo=0;
   for(const e of s.en)if(e.lane===l){n++;lo=Math.max(lo,e.y)}for(const b of s.boulders)if(b.lane===l){n++;lo=Math.max(lo,b.y+20)}
   if(!n)continue;const left=x<cam,ex=left?14:LW-14,ey=clamp(lo,130,640),hot=lo>WALL_Y,c=hot?'#ff5f6d':'#ffb347',pu=hot?1+Math.sin(t*10)*.12:1;
   g.save();g.translate(ex,ey);g.scale(pu,pu);g.fillStyle='rgba(43,29,58,.85)';g.beginPath();g.moveTo(left?-10:10,0);g.lineTo(left?6:-6,-15);g.lineTo(left?6:-6,15);g.closePath();g.fill();
   g.fillStyle=c;g.beginPath();g.moveTo(left?-6:6,0);g.lineTo(left?4:-4,-10);g.lineTo(left?4:-4,10);g.closePath();g.fill();g.restore();
   label(g,String(n),left?ex+18:ex-18,ey,13,c,INK,3)}},
 art(g,t){const gr=g.createLinearGradient(0,0,0,180);gr.addColorStop(0,'#5fae4e');gr.addColorStop(1,'#79c25a');g.fillStyle=gr;g.fillRect(0,0,320,180);
  g.fillStyle='#b58a56';g.fillRect(96,0,68,180);g.fillStyle='#d4ab73';g.fillRect(101,0,58,180);
  g.fillStyle='#a9b2c3';g.fillRect(0,160,320,20);for(let x=-4;x<320;x+=27){rr(g,x,151,17,12,2);g.fill()}
  const u=(t*.45)%1,kx=lerp(215,262,AP.smooth(Math.min(1,u*2.2))),ky=lerp(110,92,AP.smooth(Math.min(1,u*2.2)));
  const pay=clamp((u-.45)/.4,0,1),built=u>.86;
  /* pad or tower */
  if(built)drawTower(g,262,92,1,t,clamp((u-.86)/.1,0,1));
  else drawPad(g,{x:262,y:92,type:'tower',cost:10,paid:Math.round(pay*10),born:-9,dwell:pay?1:0,lv:1},t,0,true);
  drawTower(g,52,84,2,t,1);
  for(let i=0;i<4;i++){const y=((t*22+i*46)%190)-14;drawEnemy(g,{type:i===2?'brute':i===1?'runner':'grunt',x:118+(i%3)*12,y,r:i===2?12:i===1?7.5:9,hp:1,max:1,flash:0,ph:i},t)}
  for(let i=0;i<3;i++)drawFighter(g,112+i*18,136,t,null,i);
  for(let i=0;i<3;i++)coin(g,190+i*14,128+Math.sin(t*3+i)*2,4.6,t*4+i);
  const au=(t*1.4)%1;{const x=lerp(52,128,au),y=lerp(44,80,au)-Math.sin(au*Math.PI)*18;g.strokeStyle='#5c3518';g.lineWidth=1.8;g.beginPath();g.moveTo(x-7,y-3);g.lineTo(x+4,y+2);g.stroke()}
  drawKing(g,kx,ky,t,{mv:u<.45?1:0,face:1,sw:0},1.25);
  if(pay>0&&!built){const f=(t*5)%1;coin(g,lerp(kx,262,f),lerp(ky-18,92,f)-Math.sin(f*Math.PI)*16,4,f*9)}
 }
};
AP.register('king',King,{big:true,title:'Crown Control',blurb:'Drag to run your little monarch around the battlefield (arrow keys work too). They fight whatever is close, scoop up coins, and pour them into the dotted pads to raise towers, squads and walls. Hold every lane until the last wave.'});
})();
