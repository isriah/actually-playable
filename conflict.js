'use strict';
/* Merge Conflict: the deep cousin of Urge to Merge. One endless run: buy and place defenders in a shop between waves,
   merge twins, and hold a wall that has hit points instead of losing on the first breach.
   Slice 1: Zapper, Lobber, Chiller, Beacon; boulders and rubble; Brood Mother and Canopy; interest, reroll, keep, sell. */
(()=>{
const AP=window.AP;
const{$,LW,LH,TAU,clamp,lerp,store,rr,dot,ell,label,sprite,blit,sfx,FX,modal,hud,setPill,dock}=AP;
const COLS=5,ROWS=4,NS=20,CW=72,CH=50,GX=20,GY=498,LINE=486,TOP=72,LINT=56,MAXT=8,INK='#2b1d3a',US=.94;
const TIER=['#a9bccf','#2ed573','#2e86ff','#a55eea','#ff7f50','#ffc312','#ff3d81','#12cdb8'];
const laneX=c=>GX+CW*c+CW/2,slotX=i=>laneX(i%COLS),slotY=i=>GY+CH*((i/COLS)|0)+CH/2;
const CNT={x:56,y:731},SELL={x:286,y:704,w:106,h:50};
/* shop panel: five cards that line up with the five lanes */
const PN={x:8,y:60,w:384,h:212},CY=94,CDH=106,CDW=68,cardX=i=>GX+2+CW*i;
const BTN={roll:{x:306,y:208,w:78,h:54},keep:{x:222,y:208,w:78,h:54}};
/* ---- tuning (checked offline with a shopping bot) ---- */
const K={wall:20,coins:12,hp0:.95,hpLin:.13,hpExp:1.035,late:1.15,from:8,shUp:.07,per:4,cap:6,capUp:.5,rock:240,b0:5,b1:2.5,purse0:8,purse1:1.25,flat:3,bossHp:15,step:.03,arm0:3,armExp:1.085};
const UT=[
 {key:'zap',name:'Zapper',price:3,wt:.34,dmg:5,rate:2.2,col:'#2fb6c8',info:'Fast bolts up its lane. Best on runners and bosses. Boulders stop it.'},
 {key:'lob',name:'Lobber',price:4,wt:.28,dmg:8,rate:.8,rad:74,col:'#ff6348',info:'Lobs blasts over boulders. Cracks bubbles and crowds. Runners dodge it.'},
 {key:'chill',name:'Chiller',price:3,wt:.2,dmg:5,rate:1,range:250,col:'#7cc7ff',info:'Frost near the wall: slows every gloop in its lane. Freezes from tier 4.'},
 {key:'beacon',name:'Beacon',price:4,wt:.18,dmg:0,rate:0,col:'#ffd23f',info:'Never shoots. Defenders touching it (up, down, left, right) fire faster.'}];
const GROW=2.5,CHIP=.15,SPLASH=.75,RDG=.06,DOME=96;
const dmgOf=(ty,t)=>Math.round(UT[ty].dmg*Math.pow(GROW,t-1));
const slowOf=t=>Math.min(.7,.4+.05*(t-1)),boostOf=t=>.35+.12*(t-1);
const priceOf=(ty,t)=>UT[ty].price*Math.pow(2,t-1),sellOf=(ty,t)=>Math.max(1,Math.floor(priceOf(ty,t)/2));
const ITEMS={patch:{name:'Patch',price:5,info:'Mends the wall: +4 hit points.'},shovel:{name:'Shovel',price:3,info:'Clears one pile of rubble off the deck.'},pick:{name:'Pick',price:4,info:'Smashes one boulder on the field.'}};
const EK={
 grunt:{hp:16,spd:20,r:15,cost:1,bite:1,col:'#a55eea',name:'Gloops'},
 runner:{hp:8,spd:50,r:11,cost:1,bite:1,col:'#ffa62b',name:'Runners'},
 tank:{hp:40,spd:14,r:18,cost:3.5,bite:3,arm:1,col:'#7d6bd6',name:'Armoured gloops'},
 bub:{hp:22,sh:20,spd:17,r:16,cost:3,bite:2,col:'#ff6fb5',name:'Shielded gloops'},
 brood:{spd:8.5,r:29,cost:0,bite:10,arm:.4,col:'#d1478c',name:'Brood Mother',boss:1},
 canopy:{spd:9,r:26,cost:0,bite:10,arm:.4,col:'#3f9b6b',name:'Canopy',boss:1}
};
const HINT={grunt:'Too many crossed in one lane. Read the lane counts in the shop and put your strongest defender under the biggest crowd.',
 runner:'Lobber blasts barely clip runners. Keep a Zapper in every lane that shows orange.',
 tank:'Armour shrugs off low tiers. Merge higher instead of buying wide.',
 bub:'Zappers only chip a bubble. Put a Lobber in that lane or the one beside it.',
 brood:'She drops gloops into the lanes beside her. Cover three lanes and burn her down with Zappers.',
 canopy:'Lobber shells fizzle under it. Stack your best Zappers in its lane.'};
const mulb=a=>()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const hpM=w=>K.hp0*(1+K.hpLin*(w-1))*Math.pow(K.hpExp,w-1)*Math.pow(K.late,Math.max(0,w-K.from)),budget=w=>K.b0+K.b1*w,purse=w=>Math.round(K.purse0+K.purse1*w);
const armourOf=w=>w<6?0:Math.round(K.arm0*Math.pow(K.armExp,w-6));
/* a wave comes from the run's seed and its number alone, so the shop can show exactly what is coming */
function waveDef(seed,w){
 const R=mulb((seed|0)+w*7919),ri=(a,b)=>a+Math.floor(R()*(b-a+1));
 const boss=w%5===0?(w>=20&&w%10===0?['canopy','brood']:[w%10===5?'brood':'canopy']):[];
 let B=budget(w)*(boss.length?.6:1);
 const wt={grunt:1,runner:w>=3?.35+Math.min(.35,w*.015):0,bub:w>=4?.2+Math.min(.35,(w-4)*.025):0,tank:w>=6?.22+Math.min(.4,(w-6)*.03):0};
 const th=['mix','mix'];for(const k of['runner','bub','tank'])if(wt[k])th.push(k);
 let theme=th[ri(0,th.length-1)];if(w===3)theme='runner';if(w===4)theme='bub';if(w===6)theme='tank';if(boss.length)theme='mix';
 if(theme!=='mix')wt[theme]*=3.5;
 const focus=ri(0,4),even=R()<.3,lw=[0,1,2,3,4].map(c=>even?1:.3+2.2*Math.exp(-((c-focus)**2)/1.6));if(w===1)lw[0]=lw[4]=0;
 const list=boss.map((kind,i)=>({kind,lane:boss.length>1?(i?3:1):ri(1,3)}));
 let guard=0;while(B>.45&&guard++<300){
  const ks=Object.keys(wt).filter(k=>wt[k]>0&&EK[k].cost<=B+.6);if(!ks.length)break;
  let s=0;for(const k of ks)s+=wt[k];let q=R()*s,kind=ks[0];for(const k of ks){q-=wt[k];if(q<=0){kind=k;break}}
  let ls=0;for(const v of lw)ls+=v;let lq=R()*ls,lane=0;for(let c=0;c<5;c++){lq-=lw[c];if(lq<=0){lane=c;break}}
  B-=EK[kind].cost;list.push({kind,lane})}
 const n=list.length,dur=clamp(7+n*.28,8,17);
 list.forEach((s,i)=>{s.t=EK[s.kind].boss?1+i*2:(i+R()*.7)/n*dur});list.sort((a,b)=>a.t-b.t);
 /* the wave's purse is split over its gloops by size, so a leak costs coins as well as wall */
 const P=purse(w)+(boss.length?6:0),val=s=>EK[s.kind].boss?8:EK[s.kind].cost,tot=list.reduce((a,s)=>a+val(s),0);let acc=0,paid=0;
 for(const s of list){acc+=val(s)/tot*P;s.coin=Math.round(acc)-paid;paid+=s.coin}
 return{w,spawns:list,boss,theme,dur,hpM:hpM(w),armour:armourOf(w),purse:P}}
/* deck neighbours, for the Beacon */
const NB=[...Array(NS)].map((_,i)=>{const o=[],c=i%COLS;if(c)o.push(i-1);if(c<COLS-1)o.push(i+1);if(i>=COLS)o.push(i-COLS);if(i<NS-COLS)o.push(i+COLS);return o});

const Game={
 fx:new FX(),units:[],rubble:[],boulders:[],enemies:[],shots:[],shells:[],sprays:[],cf:[],offers:[],phase:'over',T:0,coins:0,hp:K.wall,w:1,
 bestLine(){const b=store.get('conflictBest',0);return b?'Best: wave '+b:''},
 begin(arc){this.arc=arc||null;this.hold=false;const s=arc?null:store.get('conflictRun',null);if(s&&s.v===1&&Array.isArray(s.units)&&s.units.length===NS)this.resume(s);else this.newRun()},
 /* the shell's restart button lands here: a long run deserves a question first */
 setup(){if(!this.arc&&this.phase!=='over'&&this.w>2){this.hold=true;this.drag=null;modal({title:'Start over?',text:`You are on wave ${this.w}. Starting over ends this run.`,btns:[{t:'Keep playing',p:1,f:()=>{this.hold=false}},{t:'Start over',f:()=>{this.hold=false;this.newRun()}}]});return}
  this.newRun()},
 clear(){Object.assign(this,{fx:new FX(),T:0,enemies:[],shots:[],shells:[],sprays:[],cf:[],drag:null,sel:null,ptr:{x:0,y:0},ban:null,shake:0,cbump:0,wallHit:0,sT:0,cT:0,endT:0,hold:false,won:false,warn:false,dealt:[0,0,0,0],kills:0,merges:0,topTier:1,leak:{},lost:0,earned:0,news:'',q:[],wt:0,slide:0})},
 newRun(){this.clear();const a=this.arc;this.seed=Math.floor(Math.random()*1e9);this.rs=this.seed^0x5bd1e995;
  this.w=this.w0=a?clamp(a.level*2-1,1,15):1;this.goal=a?this.w+2:0;this.hpMax=this.hp=a?10:K.wall;this.coins=K.coins;this.bought=0;
  this.units=new Array(NS).fill(null);this.rubble=new Array(NS).fill(false);this.boulders=[];this.offers=[];this.units[2]=this.mk(0,1);
  /* a later arcade round starts with the army a run would have by then */
  if(a&&this.w>1){let v=0;for(let i=1;i<this.w;i++)v+=(purse(i)+K.flat)*.85;const ty=[0,1,0,0,1,2,0,3,0,1],sl=[2,1,3,0,4,7,6,8,9,5],big=v*.28;
   for(let i=0;i<10&&v>=3;i++){let t=1;while(t<5&&priceOf(ty[i],t+1)<=big)t++;while(t>1&&priceOf(ty[i],t)>v)t--;v-=priceOf(ty[i],t);this.units[sl[i]]=this.mk(ty[i],t)}}
  this.openShop()},
 resume(s){this.clear();Object.assign(this,{seed:s.seed,rs:s.rs,w:s.w,w0:1,goal:0,hp:s.hp,hpMax:K.wall,coins:s.coins,bought:s.bought,rolls:s.rolls,offers:s.offers,boulders:s.boulders,kills:s.kills||0,merges:s.merges||0,topTier:s.top||1,leak:s.leak||{}});
  this.rubble=s.rubble.map(Boolean);this.units=s.units.map(u=>u?this.mk(u[0],u[1]):null);this.enterShop();if(this.w>1)this.news='Run picked up where you left it'},
 save(){if(this.arc||this.phase!=='shop')return;store.set('conflictRun',{v:1,seed:this.seed,rs:this.rs,w:this.w,hp:this.hp,coins:this.coins,bought:this.bought,rolls:this.rolls,offers:this.offers,boulders:this.boulders,rubble:this.rubble.map(Number),units:this.units.map(u=>u?[u.type,u.tier]:0),kills:this.kills,merges:this.merges,top:this.topTier,leak:this.leak})},
 rand(){this.rs=this.rs+0x6D2B79F5|0;let t=Math.imul(this.rs^this.rs>>>15,1|this.rs);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296},
 mk(type,tier){return{type,tier,cd:.3,arm:0,pop:0,rec:0,ox:0,oy:0,born:0,n:0,ph:(type*2.1+tier)%6}},
 waveTag(){return this.goal?`Wave ${this.w-this.w0+1}/3`:`Wave ${this.w}`},
 /* ---- shop ---- */
 rollTier(){const q=clamp((this.w-5)*K.step,0,.62),mx=Math.min(6,1+Math.floor(this.w/6));let t=1;while(t<mx&&this.rand()<q)t++;return t},
 rollUnit(){let q=this.rand(),ty=0;for(let i=0;i<4;i++){q-=UT[i].wt;if(q<=0){ty=i;break}}const tier=this.rollTier();return{ty,tier,price:priceOf(ty,tier),keep:false}},
 rollItem(){const ks=['patch'];if(this.rubble.some(Boolean))ks.push('shovel');if(this.boulders.length)ks.push('pick');if(this.hp<=this.hpMax-4)ks.push('patch');const it=ks[Math.floor(this.rand()*ks.length)];return{it,price:ITEMS[it].price+(it==='shovel'?0:Math.floor(this.w/8)),keep:false}},
 rollShop(){const n=this.w>=10?4:3;for(let i=0;i<5;i++){const o=this.offers[i];if(i<4&&i>=n)this.offers[i]=null;else if(!(o&&o.keep))this.offers[i]=i<4?this.rollUnit():this.rollItem()}
  if(this.w===1&&!this.rolls&&!this.arc){this.offers[0]={ty:0,tier:1,price:3,keep:false};this.offers[1]={ty:1,tier:1,price:4,keep:false}}
  this.sel=null},
 openShop(){this.rolls=0;this.terrain();this.rollShop();for(const o of this.offers)if(o)o.keep=false;this.enterShop()},
 enterShop(){this.phase='shop';this.slide=0;this.def=waveDef(this.seed,this.w);
  /* the Canopy needs direct fire, so it never starts behind a boulder */
  for(const s of this.def.spawns)if(s.kind==='canopy'&&this.boulder(s.lane)){const c=[2,1,3,0,4].find(c=>!this.boulder(c));if(c!=null)s.lane=c}
  this.pre=[0,1,2,3,4].map(c=>{const m={};for(const s of this.def.spawns)if(s.lane===c)m[s.kind]=(m[s.kind]||0)+1;return Object.keys(m).sort((a,b)=>(EK[b].boss||0)-(EK[a].boss||0)||m[b]-m[a]).map(k=>[k,m[k]])});
  this.reboost();hud('Merge Conflict',this.arc?`Level ${this.arc.level}`:this.bestLine()||'Endless run',this.waveTag());this.dockUp();this.save()},
 dockUp(){if(this.phase==='over'){dock(null);return}
  dock([this.phase==='shop'?{id:'send',icon:'<path d="M5 3.5v17l15-8.5z" fill="#2ed573" stroke="#2b1d3a" stroke-width="2" stroke-linejoin="round"/>',label:'Send wave',n:this.goal?this.w-this.w0+1:this.w,aria:'Send the next wave',fn:()=>this.send()}
   :{id:'speed',icon:'<path d="M3 5v14l9-7zM12 5v14l9-7z" fill="#ffc312" stroke="#2b1d3a" stroke-width="1.8" stroke-linejoin="round"/>',label:'Speed',n:this.fast?'2×':'1×',aria:'Switch game speed',fn:()=>{this.fast=!this.fast;sfx.tap();this.dockUp()}}])},
 boulder(c){return this.boulders.find(b=>b.c===c)},
 /* terrain: two piles of rubble to start, a first boulder before wave 3, then a landslide after every boss */
 terrain(){if(this.arc&&this.w!==this.w0)return;const slide=this.w>1&&this.w%5===1,msg=[];
  if((this.w===3||slide||this.arc&&this.w>=3)&&this.boulders.length<3){const fr=[0,1,2,3,4].filter(c=>!this.boulder(c)),c=fr[Math.floor(this.rand()*fr.length)],m=Math.round(K.rock*hpM(this.w));this.boulders.push({c,y:290+Math.round(this.rand()*100),hp:m,max:m});msg.push('a boulder')}
  for(let n=this.w===this.w0?2:slide?1:0;n>0;n--){if(this.rubble.filter(Boolean).length>=5)break;const fr=[];for(let i=0;i<NS;i++)if(!this.units[i]&&!this.rubble[i]&&(this.w>1||i>=COLS))fr.push(i);if(!fr.length)break;this.rubble[fr[Math.floor(this.rand()*fr.length)]]=true;if(!msg.includes('rubble'))msg.push('rubble')}
  if(msg.length&&this.w>1&&!this.arc)this.news='Landslide: '+msg.join(' and ')+'!'},
 rollCost(){return 1+this.rolls},
 reroll(){if(this.phase!=='shop')return false;const c=this.rollCost();if(this.coins<c){this.deny('Need '+c);return false}this.coins-=c;this.rolls++;this.rollShop();sfx.whoosh();this.save();return true},
 keep(i){const o=this.offers[i];if(!o)return;o.keep=!o.keep;sfx.tick();this.save()},
 deny(t){sfx.nope();this.fx.text(CNT.x+14,CNT.y-28,t,'#ffd0d0',15)},
 /* what would card i do at this spot? spots: {slot}, {lane} (for a boulder) or {wall} */
 fits(i,at){const o=this.offers[i];if(!o||!at)return null;
  if(o.it==='patch')return at.wall&&this.hp<this.hpMax?'patch':null;
  if(o.it==='shovel')return at.slot>=0&&this.rubble[at.slot]?'shovel':null;
  if(o.it==='pick')return at.lane>=0&&this.boulder(at.lane)?'pick':null;
  if(!(at.slot>=0)||this.rubble[at.slot])return null;const v=this.units[at.slot];
  return!v?'place':v.type===o.ty&&v.tier===o.tier&&o.tier<MAXT?'merge':null},
 buy(i,at){if(this.phase!=='shop')return null;const o=this.offers[i],how=this.fits(i,at);if(!o)return null;
  if(!how){sfx.nope();return null}if(this.coins<o.price){this.deny('Need '+o.price);return null}
  this.coins-=o.price;this.offers[i]=null;this.sel=null;this.bought++;
  if(how==='place'){const u=this.units[at.slot]=this.mk(o.ty,o.tier);u.born=.22;sfx.park();this.fx.ring(slotX(at.slot),slotY(at.slot)+10,20,'#fff',.4)}
  else if(how==='merge')this.fuse(at.slot);
  else if(how==='patch'){this.hp=Math.min(this.hpMax,this.hp+4);sfx.size();this.fx.text(200,LINE-20,'+4 wall','#8df0a8',20)}
  else if(how==='shovel'){this.rubble[at.slot]=false;sfx.vroom();this.fx.puff(slotX(at.slot),slotY(at.slot),'rgba(200,190,170,.9)',12,60,7)}
  else this.smash(this.boulder(at.lane));
  this.reboost();this.save();return how},
 /* where a quick buy (second tap on a card) goes */
 auto(i){const o=this.offers[i];if(!o)return null;if(o.it==='patch')return{wall:1};if(o.it==='shovel')return{slot:this.rubble.indexOf(true)};if(o.it==='pick')return{lane:this.boulders.length?this.boulders[0].c:-1};
  const tw=this.units.findIndex(u=>u&&u.type===o.ty&&u.tier===o.tier&&u.tier<MAXT);if(tw>=0)return{slot:tw};
  let best=-1,bv=1e9;for(let s=0;s<NS;s++){if(this.units[s]||this.rubble[s])continue;const c=s%COLS;let n=0;for(let r=0;r<ROWS;r++)if(this.units[c+r*COLS])n++;const v=n*10+Math.abs(c-2)+((s/COLS)|0);if(v<bv){bv=v;best=s}}return{slot:best}},
 sell(a){const u=this.units[a];if(this.phase!=='shop'||!u)return false;const v=sellOf(u.type,u.tier);this.units[a]=null;this.coins+=v;this.cbump=1;this.sel=null;sfx.gulp(6);this.fx.text(SELL.x+SELL.w/2,SELL.y-10,'+'+v,'#ffe27a',18);this.reboost();this.save();return true},
 fuse(b){const u=this.units[b],t=u.tier+1,n=this.mk(u.type,t);n.pop=1;n.arm=.35;this.units[b]=n;this.merges++;if(t>this.topTier)this.topTier=t;
  const x=slotX(b),y=slotY(b),c=TIER[t-1];this.fx.add({k:'flash',x,y,size:26+t*5,life:.28});this.fx.ring(x,y,24,'#fff');this.fx.ring(x,y,34+t*3,c);this.fx.burst(x,y,[c,'#fff','#ffe27a'],10+t*4,150+t*18);this.fx.text(x,y-34,'Tier '+t+'!',c,17+t);
  this.shake=Math.max(this.shake,.06+t*.03);for(let i=0;i<3;i++)setTimeout(()=>sfx.pop(t*5+i*5-6),i*65);if(t>=4)setTimeout(()=>sfx.size(),150)},
 /* drop the unit in slot a onto slot b: merge, move or swap */
 act(a,b){const U=this.units,u=U[a];if(this.phase==='over'||!u||a===b||!(b>=0&&b<NS)||this.rubble[b])return null;const v=U[b];let r;
  if(!v){U[b]=u;U[a]=null;u.arm=.45;sfx.tap();r='move'}
  else if(v.type===u.type&&v.tier===u.tier&&u.tier<MAXT){U[a]=null;this.fuse(b);r='merge'}
  else{U[a]=v;U[b]=u;u.arm=v.arm=.45;v.ox=slotX(b)-slotX(a);v.oy=slotY(b)-slotY(a);sfx.tap();r='swap'}
  this.sel=null;this.reboost();this.save();return r},
 reboost(){this.boost=this.units.map((u,i)=>{if(!u||u.type===3)return 0;let b=0;for(const n of NB[i]){const v=this.units[n];if(v&&v.type===3)b+=boostOf(v.tier)}return Math.min(2,b)})},
 smash(b){this.boulders=this.boulders.filter(x=>x!==b);const x=laneX(b.c);this.fx.burst(x,b.y,['#8e9ab8','#b4bed6','#6d7896'],22,200);this.fx.puff(x,b.y,'rgba(220,215,205,.95)',12,70,9);this.shake=.25;sfx.gulp(-14);this.fx.text(x,b.y-30,'Cleared!','#fff',17)},
 /* ---- wave ---- */
 send(){if(this.phase!=='shop'||this.hold)return false;this.save();Object.assign(this,{phase:'wave',sel:null,drag:null,news:'',wt:-.6,lost:0,earned:0});this.q=this.def.spawns.slice();const D=this.def;
  const sub=D.boss.length>1?'The Canopy shields her brood':D.boss[0]==='brood'?'She drops gloops into the lanes beside her':D.boss[0]==='canopy'?'Lobber shells fizzle under it: use Zappers':D.theme==='runner'?'Runners dodge blasts':D.theme==='tank'?'Armour ahead: higher tiers bite':D.theme==='bub'?'Bubbles: Lobbers crack them':'';
  this.ban={t:0,txt:D.boss.length>1?'Double trouble':D.boss.length?EK[D.boss[0]].name:`Wave ${this.goal?this.w-this.w0+1:this.w}`,sub,boss:D.boss.length>0};D.boss.length?sfx.honk():sfx.go();
  if(!this.arc&&this.w>store.get('conflictBest',0))store.set('conflictBest',this.w);
  for(const u of this.units)if(u){u.cd=.2;u.arm=0}this.dockUp();return true},
 spawnOne(kind,lane,o={}){const E=EK[kind],D=this.def,B=budget(this.w),hp=Math.round((E.boss?K.bossHp*B*(kind==='canopy'?.8:1)*(D.boss.length>1?.6:1):E.hp)*D.hpM*(o.m||1));
  /* from wave 15 a Brood Mother arrives in a bubble */
  const sh=Math.round((E.sh*(1+K.shUp*Math.max(0,this.w-4))||(kind==='brood'&&this.w>=15?K.bossHp*B*.1:0))*D.hpM);
  const e={kind,lane,x:o.x!=null?o.x:laneX(lane),tx:laneX(lane)+(E.boss?0:(Math.random()-.5)*18),y:o.y!=null?o.y:TOP+6,hp,max:hp,sh,shMax:sh,arm:E.arm?Math.round(D.armour*E.arm):0,spd:E.spd,r:E.r,coin:o.coin||0,flash:0,tink:0,age:0,ph:Math.random()*6,dead:false,boss:!!E.boss,slow:0,slowT:0,ice:0,lay:3,dome:0};
  this.enemies.push(e);if(e.boss){this.shake=.3;sfx.vroom()}return e},
 front(c){let f=null;for(const e of this.enemies)if(e.lane===c&&!e.dead&&e.y>TOP+8&&(!f||e.y>f.y))f=e;return f},
 crack(e){e.sh=0;this.fx.ring(e.x,e.y-e.r*.75,e.r*1.5,'#c9f6ff');this.fx.burst(e.x,e.y-e.r,['#c9f6ff','#7fe3ff','#fff'],10,150);sfx.pop(14)},
 say(e,t,c){if(this.T-(e.nt||-9)>1.3){e.nt=this.T;this.fx.text(e.x,e.y-e.r*2.7,t,c,12,.6)}},
 hit(e,d,by,blast){if(e.dead)return;const was=e.hp+e.sh;
  if(e.sh>0){if(blast){e.sh-=d;e.flash=.1}else{e.sh-=Math.max(1,Math.round(d*CHIP));e.tink=.14;if(by===0)this.say(e,'Chipping','#c9f6ff')}if(e.sh<=0)this.crack(e)}
  else{e.hp-=Math.max(1,d-e.arm);e.flash=.11;if(e.hp<=0)this.kill(e)}
  this.dealt[by]+=was-Math.max(0,e.hp)-e.sh},
 kill(e){e.dead=true;this.kills++;const E=EK[e.kind],cy=e.y-e.r*.7,big=e.boss;
  this.fx.burst(e.x,cy,[E.col,'#fff',E.col],big?40:8,big?260:150);this.fx.ring(e.x,cy,e.r,E.col);this.fx.puff(e.x,cy,'rgba(255,255,255,.9)',big?10:3,big?70:30,big?9:5);
  if(e.coin){this.coins+=e.coin;this.earned+=e.coin;this.fx.text(e.x,cy-18,'+'+e.coin,'#ffe27a',big?22:14,.7);for(let i=0;i<Math.min(8,e.coin);i++)this.cf.push({sx:e.x,sy:cy,mx:e.x+(Math.random()-.5)*110,my:cy-20-Math.random()*60,t:-i*.04,d:.55+Math.random()*.25})}
  sfx.pop(Math.floor(Math.random()*8));if(big){this.shake=.45;sfx.size()}},
 breach(e){e.dead=true;const b=EK[e.kind].bite;this.hp=Math.max(0,this.hp-b);this.lost+=b;this.leak[e.kind]=(this.leak[e.kind]||0)+b;this.shake=Math.max(this.shake,b>2?.4:.18);this.wallHit=.4;
  this.fx.ring(e.x,LINE,e.r*1.6,'#ff4757',.5);this.fx.burst(e.x,LINE,['#ff4757','#fff','#ffb3ba'],8+b*2,150);this.fx.text(clamp(e.x,40,LW-40),LINE-26,'-'+b,'#ff6b78',20+Math.min(8,b));sfx.nope();
  if(this.hp<=0){if(!this.arc)store.set('conflictRun',null);this.phase='over';this.endT=1.2;this.drag=null;sfx.lose();this.dockUp()}},
 update(dt){if(this.hold)return;const n=this.phase==='wave'&&this.fast?2:1;for(let i=0;i<n;i++)this.step(dt)},
 step(dt){this.T+=dt;this.fx.update(dt);this.slide=Math.min(1,this.slide+dt*4);
  this.shake=Math.max(0,this.shake-dt);this.cbump=Math.max(0,this.cbump-dt*4);this.wallHit=Math.max(0,this.wallHit-dt);if(this.ban){this.ban.t+=dt;if(this.ban.t>2)this.ban=null}
  for(const c of this.cf)c.t+=dt;if(this.cf.length){const n=this.cf.length;this.cf=this.cf.filter(c=>c.t<c.d);if(this.cf.length<n){this.cbump=1;if(this.T-this.cT>.07){this.cT=this.T;sfx.tick()}}}
  const k=Math.exp(-dt*16);for(const u of this.units)if(u){u.pop=Math.max(0,u.pop-dt*2.6);u.rec=Math.max(0,u.rec-dt*7);u.born=Math.max(0,u.born-dt);u.ox*=k;u.oy*=k}
  if(this.sprays.length){for(const s of this.sprays)s.t+=dt;this.sprays=this.sprays.filter(s=>s.t<.45)}
  if(this.phase==='over'){if(this.endT>0){this.endT-=dt;if(this.endT<=0)this.finish()}return}
  if(this.phase!=='wave'||dt<=0)return;
  this.wt+=dt;while(this.q.length&&this.q[0].t<=this.wt){const s=this.q.shift();this.spawnOne(s.kind,s.lane,{coin:s.coin})}
  for(const e of this.enemies){e.flash-=dt;e.tink-=dt;e.age+=dt;e.dome-=dt;if(e.slowT>0)e.slowT-=dt;if(e.ice>0){e.ice-=dt;continue}
   /* gloops squeeze past a boulder, they are never stopped by it */
   const b=this.boulder(e.lane),near=b?Math.max(0,1-Math.abs(e.y-b.y)/46):0;e.x+=(e.tx+near*(e.ph>3?22:-22)*(e.boss?.3:1)-e.x)*Math.min(1,dt*7);
   e.y+=e.spd*dt*(e.slowT>0?1-e.slow*(e.boss?.5:1):1);
   if(e.kind==='brood'&&e.y>TOP+24&&e.y<LINE-70){e.lay-=dt;if(e.lay<=0){e.lay=4.4;sfx.gulp(4);for(const c of[e.lane-1,e.lane+1])if(c>=0&&c<COLS){const h=this.spawnOne('grunt',c,{x:e.x,y:e.y+4,m:.6});h.age=.2}this.fx.puff(e.x,e.y-8,'rgba(255,190,225,.95)',8,70,7)}}
   if(e.y>=LINE-1){this.breach(e);if(this.phase==='over')return}}
  /* defenders */
  for(let i=0;i<NS;i++){const u=this.units[i];if(!u||u.type===3)continue;u.cd-=dt*(1+this.boost[i]);if(u.arm>0){u.arm-=dt;continue}if(u.cd>0)continue;
   const c=i%COLS,x=slotX(i),y=slotY(i)-18,T=UT[u.type];
   if(u.type===2){const b=this.boulder(c),top=Math.max(LINE-T.range-12*(u.tier-1),b?b.y-6:0),hs=this.enemies.filter(e=>!e.dead&&e.lane===c&&e.y>top);if(!hs.length)continue;u.cd=1/T.rate;u.rec=1;u.n++;const ice=u.tier>=4&&u.n%4===0;
    this.sprays.push({c,top,t:0,ice});if(this.T-this.sT>.1){this.sT=this.T;sfx.pop(ice?16:10)}
    for(const e of hs){e.slow=Math.max(e.slowT>0?e.slow:0,slowOf(u.tier));e.slowT=1.7;if(ice&&!e.boss){e.ice=.7+.12*(u.tier-4);this.say(e,'Frozen!','#c9f6ff')}this.hit(e,dmgOf(2,u.tier),2,false)}continue}
   let f=this.front(c);
   /* an idle Lobber helps the lane next door */
   if(!f&&u.type===1){const a=c>0?this.front(c-1):null,b=c<COLS-1?this.front(c+1):null;f=a&&b?(a.y>b.y?a:b):a||b}
   if(!f)continue;u.cd=1/T.rate;u.rec=1;
   if(u.type===0){this.shots.push({x,y,lane:c,dmg:dmgOf(0,u.tier),tier:u.tier});if(this.T-this.sT>.16){this.sT=this.T;sfx.pop(-9+u.tier)}}
   else{const fl=.52,sp=f.ice>0?0:f.spd*(f.slowT>0?1-f.slow:1);this.shells.push({x0:x,y0:y,x1:f.x,y1:Math.min(LINE-6,f.y-f.r*.6+(f.kind==='runner'?0:sp*fl)),t:0,T:fl,dmg:dmgOf(1,u.tier),rad:T.rad+Math.min(6,u.tier)*3,tier:u.tier});if(this.T-this.cT>.3){this.cT=this.T;sfx.gulp(8)}}}
  for(const s of this.shots){s.y-=640*dt;const f=this.front(s.lane),b=this.boulder(s.lane);
   /* a boulder stops direct fire at anything still behind it, and every stopped bolt wears it down */
   if(b&&s.y<=b.y+16&&(!f||f.y<b.y+4)){s.dead=true;b.hp-=s.dmg;b.fl=.1;this.fx.puff(s.x,b.y+16,'rgba(190,195,215,.9)',2,50,4);if(b.hp<=0)this.smash(b);continue}
   if(f&&s.y<=f.y-f.r*.5){s.dead=true;this.fx.puff(s.x,f.y-f.r*.6,TIER[s.tier-1],2,50,3+s.tier*.5);this.hit(f,s.dmg,0,false)}else if(s.y<TOP)s.dead=true}
  for(const b of this.boulders)if(b.fl>0)b.fl-=dt;
  const dome=this.enemies.filter(e=>e.kind==='canopy'&&!e.dead);
  for(const s of this.shells){s.t+=dt;if(s.t<s.T)continue;s.dead=true;
   const cn=dome.find(e=>(e.x-s.x1)**2+(e.y-e.r*.8-s.y1)**2<=DOME*DOME);
   if(cn){cn.dome=.3;this.fx.puff(s.x1,s.y1-18,'rgba(190,240,210,.95)',6,60,5);this.say(cn,'Fizzle!','#bff5d4');if(this.T-this.sT>.1){this.sT=this.T;sfx.tick()}continue}
   this.fx.add({k:'flash',x:s.x1,y:s.y1,size:s.rad*.8,life:.22,c:'rgba(255,190,90,'});this.fx.ring(s.x1,s.y1,s.rad*.62,'#ffb347',.62);this.fx.puff(s.x1,s.y1,'rgba(255,240,210,.9)',4,60,6);this.shake=Math.max(this.shake,.04+Math.min(6,s.tier)*.012);if(this.T-this.sT>.1){this.sT=this.T;sfx.gulp(-14)}
   for(const e of this.enemies){const dx=e.x-s.x1,dy=e.y-e.r*.7-s.y1,d2=dx*dx+dy*dy;if(d2>(s.rad+e.r*.5)**2)continue;const quick=e.kind==='runner'&&!(e.ice>0);if(quick&&!(e.slowT>0))this.say(e,'Too quick!','#ffd9a8');
    /* a chilled runner is an easier target, a frozen one is a sitting duck: the first status combo */
    const m=quick?(e.slowT>0?.4:RDG):e.boss?.4:d2<=(26+e.r*.5)**2?1:SPLASH;this.hit(e,Math.max(1,Math.round(s.dmg*m)),1,true)}}
  this.shots=this.shots.filter(s=>!s.dead);this.shells=this.shells.filter(s=>!s.dead);this.enemies=this.enemies.filter(e=>!e.dead);
  const near=this.enemies.some(e=>e.y>TOP+(LINE-TOP)*.8);if(near!==this.warn){this.warn=near;setPill(this.waveTag(),near)}
  if(!this.q.length&&!this.enemies.length)this.cleared()},
 /* saving pays, and the ceiling climbs with the run so it stays a real choice late on */
 intCap(){return K.cap+Math.floor(this.w*K.capUp)},
 interest(){return Math.min(this.intCap(),Math.floor(this.coins/K.per))},
 cleared(){this.shots=[];this.shells=[];this.drag=null;this.warn=false;sfx.win();
  if(this.goal&&this.w>=this.goal){this.phase='over';this.won=true;this.endT=1;this.fx.confetti();this.dockUp();return}
  const it=this.interest();this.coins+=K.flat+it;this.news=(this.lost?`The wall took ${this.lost}.`:'Clean wave!')+` Pay ${this.earned+K.flat}`+(it?`, interest ${it}`:'');
  this.w++;this.openShop()},
 finish(){if(this.arc){AP.arcade.end(this.won,this.won?80+Math.round(90*this.hp/this.hpMax):0);return}
  store.set('conflictRun',null);let top=null,tot=0;for(const k in this.leak){tot+=this.leak[k];if(!top||this.leak[k]>this.leak[top])top=k}
  modal({title:'The wall fell',big:'Wave '+this.w,text:`${EK[top].name} did ${this.leak[top]} of the ${tot} damage your wall took. ${HINT[top]} Popped: ${this.kills}. Top tier: ${this.topTier}. Best: wave ${store.get('conflictBest',this.w)}.`,btns:[{t:'New run',p:1,f:()=>this.newRun()},{t:'Menu',f:()=>location.hash=''}]})},
 /* ---- touch ---- */
 slotAt(p){const c=Math.floor((p.x-GX)/CW),r=Math.floor((p.y-GY)/CH);return c<0||c>=COLS||r<0||r>=ROWS?-1:c+r*COLS},
 spotAt(p){const c=Math.floor((p.x-GX)/CW);return{slot:this.slotAt(p),lane:p.y>TOP&&p.y<LINE+8&&c>=0&&c<COLS?c:-1,wall:p.y>PN.y+PN.h?1:0}},
 cardAt(p){if(p.y<CY-4||p.y>CY+CDH+4)return-1;const i=Math.floor((p.x-GX)/CW);return i>=0&&i<5?i:-1},
 down(p){this.ptr=p;if(this.phase==='over'||this.hold)return;const inB=b=>p.x>=b.x-3&&p.x<=b.x+b.w+3&&p.y>=b.y-3&&p.y<=b.y+b.h+3;
  if(this.phase==='shop'&&p.y<PN.y+PN.h+4){
   if(inB(BTN.roll)){this.reroll();return}
   if(this.sel&&this.sel.card>=0&&inB(BTN.keep)){this.keep(this.sel.card);return}
   const i=this.cardAt(p);if(i>=0&&this.offers[i]){this.drag={card:i,x:p.x,y:p.y,moved:false};sfx.pop(2)}else this.sel=null;return}
  const s=this.slotAt(p);
  /* with a card selected, a tap on a spot that takes it buys it there */
  if(this.sel&&this.sel.card>=0&&this.offers[this.sel.card].it!=='patch'){const at=this.spotAt(p);if(this.fits(this.sel.card,at)){this.buy(this.sel.card,at);return}}
  if(s<0||!this.units[s]){this.sel=null;if(s>=0&&this.rubble[s])sfx.nope();return}
  this.drag={from:s,dx:slotX(s)-p.x,dy:slotY(s)-p.y,x:p.x,y:p.y,moved:false};sfx.pop(2)},
 move(p){this.ptr=p;const d=this.drag;if(d&&!d.moved&&Math.hypot(p.x-d.x,p.y-d.y)>7)d.moved=true},
 /* the spot a dragged thing is over: it is drawn a little above the finger, so aim at what is seen */
 dropAt(){const d=this.drag,p=this.ptr;if(d.card>=0)return this.spotAt(this.offers[d.card].it?p:{x:p.x,y:p.y-12});let s=this.slotAt({x:p.x+d.dx,y:p.y+d.dy-4});if(s<0)s=this.slotAt(p);return{slot:s}},
 overSell(){const p=this.ptr;return this.phase==='shop'&&p.y>GY+CH*ROWS&&p.x>SELL.x-24},
 up(){const d=this.drag;if(!d)return;const at=this.dropAt();this.drag=null;
  if(d.card>=0){if(!d.moved){if(this.sel&&this.sel.card===d.card)this.buy(d.card,this.auto(d.card));else{this.sel={card:d.card};sfx.tap()}return}
   if(this.ptr.y>PN.y+PN.h-16)this.buy(d.card,at);return}
  const u=this.units[d.from];if(!u)return;if(!d.moved){this.sel=this.sel&&this.sel.unit===d.from?null:{unit:d.from};return}
  if(this.overSell()){this.sell(d.from);return}
  const px=this.ptr.x+d.dx,py=this.ptr.y+d.dy-10,b=at.slot,r=b>=0?this.act(d.from,b):null,i=r?b:d.from,w=r==='merge'?null:this.units[i];if(w){w.ox=px-slotX(i);w.oy=py-slotY(i)}
  if(!r&&b>=0&&b!==d.from)sfx.nope()},
 key(k,on){if(!on||this.hold||this.phase==='over')return;if(k===' '||k==='Enter'){if(this.phase==='shop')this.send();else{this.fast=!this.fast;this.dockUp()}return true}
  if(this.phase!=='shop')return;if(k==='r'||k==='R'){this.reroll();return true}if(k==='k'&&this.sel&&this.sel.card>=0){this.keep(this.sel.card);return true}
  const i=+k-1;if(i>=0&&i<5&&this.offers[i]){if(this.sel&&this.sel.card===i)this.buy(i,this.auto(i));else this.sel={card:i};return true}},
 /* ---- drawing ---- */
 drawField(g){const T=this.T;blit(g,bg(),0,0);
  const dng=[0,0,0,0,0];for(const e of this.enemies){const p=(e.y-TOP)/(LINE-TOP);if(p>dng[e.lane])dng[e.lane]=p}
  for(let c=0;c<COLS;c++){const d=clamp((dng[c]-.6)/.36,0,1);if(d>0){const gr=g.createLinearGradient(0,LINE-190,0,LINE);gr.addColorStop(0,'rgba(255,71,87,0)');gr.addColorStop(1,`rgba(255,71,87,${(.2+.25*d)*(.75+.25*Math.sin(T*10))})`);g.fillStyle=gr;g.fillRect(GX+c*CW,LINE-190,CW,183)}}
  /* frost reach of the Chiller being placed or inspected */
  const ch=this.focus();if(ch&&ch.type===2&&ch.slot>=0){const c=ch.slot%COLS,b=this.boulder(c),top=Math.max(LINE-UT[2].range-12*(ch.tier-1),b?b.y-6:0);g.fillStyle='rgba(124,199,255,.3)';g.fillRect(GX+c*CW,top,CW,LINE-top);g.strokeStyle='rgba(90,170,240,.9)';g.lineWidth=2;g.setLineDash([7,6]);g.beginPath();g.moveTo(GX+c*CW,top);g.lineTo(GX+c*CW+CW,top);g.stroke();g.setLineDash([])}
  for(const s of this.sprays){const u=s.t/.45,x=laneX(s.c);const gr=g.createLinearGradient(0,LINE,0,s.top);gr.addColorStop(0,`rgba(150,215,255,${.5*(1-u)})`);gr.addColorStop(1,'rgba(200,240,255,0)');g.fillStyle=gr;g.beginPath();g.moveTo(x-10,LINE);g.lineTo(x-34,s.top);g.lineTo(x+34,s.top);g.lineTo(x+10,LINE);g.closePath();g.fill();
   g.strokeStyle=`rgba(255,255,255,${.9*(1-u)})`;g.lineWidth=2;for(let i=0;i<(s.ice?9:5);i++){const q=(i*.37+u*.8)%1,fy=lerp(LINE-10,s.top+8,q),fx=x+Math.sin(i*2.4)*(8+22*q);flake(g,fx,fy,s.ice?6:4)}}},
 /* what the player is holding or has tapped: {type,tier,slot} */
 focus(){const d=this.drag;if(d&&d.moved){const at=this.dropAt();if(d.card>=0){const o=this.offers[d.card];return o.it?null:{type:o.ty,tier:o.tier,slot:at.slot}}const u=this.units[d.from];return u&&{type:u.type,tier:u.tier,slot:at.slot>=0?at.slot:d.from}}
  if(this.sel&&this.sel.unit>=0){const u=this.units[this.sel.unit];return u&&{type:u.type,tier:u.tier,slot:this.sel.unit}}return null},
 draw(g){ensureArt();const T=this.T,shop=this.phase==='shop',d=this.drag,p=this.ptr;g.save();
  if(this.shake>0){const a=Math.min(1,this.shake*4)*5;g.translate(Math.sin(T*70)*a,Math.cos(T*83)*a*.7)}
  g.fillStyle='#2f3b66';g.fillRect(-10,-10,LW+20,LH+20);this.drawField(g);
  for(const e of this.enemies)if(e.kind==='canopy')drawDome(g,e,T);
  const carry=d&&d.moved?(d.card>=0?this.offers[d.card]:null):this.sel&&this.sel.card>=0?this.offers[this.sel.card]:null,ci=d&&d.card>=0&&d.moved?d.card:this.sel&&this.sel.card>=0?this.sel.card:-1;
  /* gloops and boulders together, back to front */
  const es=this.enemies.map(e=>({y:e.y,e})).concat(this.boulders.map(b=>({y:b.y+14,b}))).sort((a,b)=>a.y-b.y);
  for(const o of es)if(o.e)drawEnemy(g,o.e,T);else{drawBoulder(g,o.b);if(ci>=0&&this.fits(ci,{slot:-1,lane:o.b.c})==='pick')ringAt(g,laneX(o.b.c)-34,o.b.y-32,68,58,T)}
  g.fillStyle='#eadfc9';g.fillRect(-10,-10,LW+20,LINT+4);g.fillStyle='#f4ecd9';g.fillRect(-10,LINT-12,LW+20,5);g.fillStyle='#a88f63';g.fillRect(-10,LINT-6,LW+20,6);g.fillStyle='rgba(60,40,20,.22)';g.fillRect(-10,LINT,LW+20,5);
  this.drawWall(g);
  /* deck */
  const du=d&&d.from>=0&&d.moved?this.units[d.from]:null,hov=d&&d.moved?this.dropAt().slot:-1,fo=this.focus();
  for(let i=0;i<NS;i++){const x=slotX(i),y=slotY(i);if(this.rubble[i])blit(g,CRATE,x,y+1,.86);
   const v=this.units[i];let ok=null;if(du&&i!==d.from&&!this.rubble[i])ok=v&&v.type===du.type&&v.tier===du.tier&&du.tier<MAXT?'merge':'move';else if(carry&&ci>=0){ok=this.fits(ci,{slot:i,lane:-1});if(!ok&&i===hov&&!carry.it)ok='no'}
   if(ok==='merge'||ok==='shovel')ringAt(g,x-33,y-23,66,44,T);
   else if(ok==='place'){g.strokeStyle='rgba(255,255,255,.55)';g.lineWidth=2;g.setLineDash([6,5]);rr(g,x-31,y-21,62,41,10);g.stroke();g.setLineDash([])}
   if(i===hov&&ok){g.fillStyle=ok==='no'?'rgba(255,80,90,.45)':ok==='merge'?'rgba(255,226,122,.45)':'rgba(255,255,255,.28)';rr(g,x-32,y-22,64,43,10);g.fill()}
   if(fo&&fo.type===3&&fo.slot>=0&&NB[fo.slot].includes(i)&&!this.rubble[i]){g.fillStyle='rgba(255,210,63,.3)';rr(g,x-32,y-22,64,43,10);g.fill();label(g,'+'+Math.round(boostOf(fo.tier)*100)+'%',x,y+(v?-18:0),11,'#ffe27a',INK,3)}}
  if(this.ban){const b=this.ban,u=b.t/2,sl=u<.14?1-u/.14:u>.86?(u-.86)/.14:0,x=200+(u<.5?-1:1)*sl*sl*420,y=200;g.save();g.translate(x,y);g.rotate(-.035);
   g.fillStyle='rgba(30,20,50,.28)';rr(g,-155,-25,310,b.sub?72:56,16);g.fill();g.fillStyle=b.boss?'#ff3b4e':'#2f3b66';rr(g,-155,-31,310,b.sub?72:56,16);g.fill();g.strokeStyle='#fff';g.lineWidth=3;rr(g,-149,-25,298,b.sub?60:44,12);g.stroke();
   label(g,b.txt.toUpperCase(),0,-2,30,'#fff',INK,5);if(b.sub)label(g,b.sub,0,24,14,'#ffe9a8',INK,0);g.restore()}
  for(const s of this.shots){const c=TIER[s.tier-1],t=Math.min(6,s.tier),w=5+t*1.1,h=15+t*2;g.fillStyle='rgba(255,255,255,.35)';rr(g,s.x-w/2,s.y+h*.5,w,h*.9,w/2);g.fill();g.fillStyle=INK;rr(g,s.x-w/2-2,s.y-h/2-2,w+4,h+4,w/2+2);g.fill();g.fillStyle=c;rr(g,s.x-w/2,s.y-h/2,w,h,w/2);g.fill();g.fillStyle='#fff';rr(g,s.x-w/4,s.y-h/2+2,w/2,h*.5,w/4);g.fill()}
  for(let i=0;i<NS;i++){const u=this.units[i];if(!u||(du&&i===d.from))continue;const x=slotX(i)+u.ox,y=slotY(i)+u.oy;
   g.fillStyle='rgba(30,22,60,.3)';ell(g,slotX(i),slotY(i)+18,20,5);
   if(this.boost[i]>0&&!this.rubble[i]){const q=(T*1.2+i*.3)%1;g.fillStyle=`rgba(255,226,122,${.9*(1-q)})`;for(const k of[-1,1]){const ax=slotX(i)+k*27,ay=slotY(i)+12-q*22;g.beginPath();g.moveTo(ax-5,ay+4);g.lineTo(ax,ay-3);g.lineTo(ax+5,ay+4);g.lineTo(ax,ay+1);g.closePath();g.fill()}}
   if(u.born>0){const q=u.born/.22;g.globalAlpha=1-q*.6;drawUnit(g,u,x,y-q*q*50,US,T);g.globalAlpha=1}else{if(u.arm>0&&!shop)g.globalAlpha=.72;drawUnit(g,u,x,y,US,T);g.globalAlpha=1}
   badge(g,slotX(i)+23,slotY(i)+13,u.tier);
   if(this.sel&&this.sel.unit===i){g.strokeStyle='#fff';g.lineWidth=3;rr(g,slotX(i)-33,slotY(i)-23,66,45,11);g.stroke()}}
  if(du){g.globalAlpha=.3;drawUnit(g,du,slotX(d.from),slotY(d.from),US,T);g.globalAlpha=1}
  for(const s of this.shells){const q=s.t/s.T,x=lerp(s.x0,s.x1,q),gy=lerp(s.y0,s.y1,q),hh=Math.sin(q*Math.PI)*80,r=6+Math.min(6,s.tier)*1.2+Math.sin(q*Math.PI)*3;
   g.fillStyle='rgba(60,40,20,.22)';ell(g,x,gy+6,r*.9,r*.35);g.fillStyle=INK;dot(g,x,gy-hh,r+2);g.fillStyle='#4a5578';dot(g,x,gy-hh,r);g.fillStyle=TIER[s.tier-1];g.fillRect(x-r*.9,gy-hh-r*.25,r*1.8,r*.5);g.fillStyle='rgba(255,255,255,.6)';dot(g,x-r*.35,gy-hh-r*.4,r*.25);
   if(q>.45){g.strokeStyle=`rgba(255,120,60,${(q-.45)*1.2})`;g.lineWidth=2.5;g.setLineDash([6,6]);g.beginPath();g.ellipse(s.x1,s.y1,s.rad*.62,s.rad*.38,0,0,TAU);g.stroke();g.setLineDash([])}}
  this.drawStrip(g,du);
  if(shop){/* the panel thins out while something is being placed, so the lanes and boulders behind it can be read */
   const away=d&&d.moved&&(d.from>=0||p.y>PN.y+PN.h);this.pa=lerp(this.pa==null?1:this.pa,away?.1:1,.25);
   this.drawPreview(g);g.save();g.globalAlpha=this.pa;g.translate(0,-240*(1-this.slide)*(1-this.slide));this.drawPanel(g);g.restore();this.coach(g)}
  for(const q of this.fx.p)if(q.k==='flash'){const u=q.t/q.life;g.fillStyle=(q.c||'rgba(255,255,255,')+(1-u)*.85+')';dot(g,q.x,q.y,q.size*(.5+u*.9))}
  this.fx.draw(g);
  for(const c of this.cf){if(c.t<0)continue;const u=c.t/c.d,e=u*u,a=1-e,x=a*a*c.sx+2*a*e*c.mx+e*e*CNT.x,y=a*a*c.sy+2*a*e*c.my+e*e*CNT.y;coin(g,x,y,6.5-u*1.5)}
  /* a tapped defender explains itself during a wave too */
  if(!shop&&fo&&!d&&this.phase==='wave'){const b=this.boost[fo.slot]||0,t=`${UT[fo.type].name} ${fo.tier}: ${statOf(fo.type,fo.tier)}${b?`, +${Math.round(b*100)}% speed`:''}`;pill(g,t,LINE-34)}
  if(du){const x=p.x+d.dx,y=p.y+d.dy-10;g.fillStyle='rgba(30,22,60,.3)';ell(g,x,y+25,22,6);drawUnit(g,du,x,y,US*1.18,T);badge(g,x+24,y+14,du.tier)}
  else if(d&&d.moved&&carry){const x=p.x,y=p.y-12;if(carry.it)drawItem(g,carry.it,x,y,1.15);else{g.fillStyle='rgba(30,22,60,.3)';ell(g,x,y+25,22,6);drawUnit(g,{type:carry.ty,tier:carry.tier,ph:0},x,y,US*1.18,T);badge(g,x+24,y+14,carry.tier)}}
  g.restore();
  if(this.phase==='over'&&!this.won){const a=clamp(1-this.endT/1.2,0,1);g.fillStyle=`rgba(255,40,60,${.3*a})`;g.fillRect(0,0,LW,LH)}},
 drawWall(g){const q=this.hp/this.hpMax,x=6,y=LINE-9,w=LW-12,h=17,hot=this.wallHit>0;g.fillStyle=INK;rr(g,x-2,y-2,w+4,h+4,9);g.fill();g.fillStyle='#5a4660';rr(g,x,y,w,h,7);g.fill();
  if(q>0){g.save();rr(g,x,y,Math.max(14,w*q),h,7);g.clip();g.fillStyle=hot?'#ff4757':q>.5?'#2fbf71':q>.25?'#f0a81c':'#ff4757';g.fillRect(x,y,w,h);g.fillStyle='rgba(255,255,255,.22)';for(let i=-10;i<LW;i+=24){g.beginPath();g.moveTo(i,y+h);g.lineTo(i+9,y);g.lineTo(i+19,y);g.lineTo(i+10,y+h);g.closePath();g.fill()}g.restore()}
  label(g,`Wall ${this.hp} / ${this.hpMax}`,200,y+h/2+1,13,'#fff',INK,4)},
 drawStrip(g,du){const cb=1+this.cbump*.22,shop=this.phase==='shop';g.save();g.translate(CNT.x,CNT.y);g.fillStyle='rgba(20,14,40,.45)';rr(g,-40,-17,104,34,17);g.fill();g.scale(cb,cb);coin(g,-22,0,12);g.restore();
  label(g,String(this.coins),CNT.x+26,CNT.y+1.5,20*(1+this.cbump*.15),'#fff',INK,4);
  if(shop){const on=du&&this.overSell();g.strokeStyle=du?'#ffe27a':'rgba(255,255,255,.35)';g.lineWidth=2;g.setLineDash([6,5]);rr(g,SELL.x,SELL.y,SELL.w,SELL.h,12);if(on){g.fillStyle='rgba(255,226,122,.4)';g.fill()}g.stroke();g.setLineDash([]);
   if(du){label(g,'Sell',SELL.x+30,SELL.y+26,15,'#fff',INK,3);coin(g,SELL.x+62,SELL.y+25,9);label(g,'+'+sellOf(du.type,du.tier),SELL.x+86,SELL.y+26,16,'#ffe27a',INK,3)}else{label(g,'Drag here',SELL.x+53,SELL.y+18,12,'rgba(255,255,255,.75)',INK,0);label(g,'to sell',SELL.x+53,SELL.y+33,12,'rgba(255,255,255,.75)',INK,0)}}
  else{const n=this.q.length+this.enemies.length;label(g,String(n),SELL.x+53,SELL.y+20,20,'#fff',INK,4);label(g,n===1?'gloop left':'gloops left',SELL.x+53,SELL.y+38,12,'rgba(255,255,255,.75)',INK,0)}},
 /* what is coming, lane by lane */
 drawPreview(g){const y0=PN.y+PN.h+8;for(let c=0;c<COLS;c++){const ks=this.pre[c],x=laneX(c),n=Math.min(4,ks.length),b=this.boulder(c);if(!n&&!b){label(g,'quiet',x,y0+10,12,'#a58a5c',INK,0);continue}
   g.fillStyle='rgba(43,29,58,.78)';rr(g,x-32,y0,64,(n+(b?1:0))*21+6,10);g.fill();
   if(b){const y=y0+14+n*21;blit(g,ROCK,x-19,y+1,.27);label(g,'boulder',x+9,y+1,10.5,'#c3ccdf',INK,0)}
   for(let i=0;i<n;i++){const[k,m]=ks[i],y=y0+14+i*21;mini(g,k,x-14,y+6);label(g,EK[k].boss?'BOSS':'×'+m,x+12,y+1,EK[k].boss?12:15,EK[k].boss?'#ff9aa5':'#fff',INK,0)}}},
 drawPanel(g){const T=this.T;g.fillStyle='rgba(30,20,50,.35)';rr(g,PN.x,PN.y+5,PN.w,PN.h,18);g.fill();g.fillStyle='#fff6e2';rr(g,PN.x,PN.y,PN.w,PN.h,18);g.fill();g.strokeStyle=INK;g.lineWidth=2.5;rr(g,PN.x,PN.y,PN.w,PN.h,18);g.stroke();
  label(g,'SHOP',44,PN.y+19,18,INK,INK,0);const it=this.interest(),cap=this.intCap(),nx=(it+1)*K.per-this.coins;
  txt(g,it<cap?`Interest +${it} (save ${nx} more for +${it+1})`:`Interest +${it} (the most for now)`,384,PN.y+19,12.5,it?'#1d7a46':'#7a6a50','right',800);
  const can=p=>this.coins>=p;
  for(let i=0;i<5;i++){const o=this.offers[i],x=cardX(i),sel=this.sel&&this.sel.card===i,held=this.drag&&this.drag.card===i&&this.drag.moved,y=CY-(sel?3:0);
   if(!o||held){g.strokeStyle='#d9c8a0';g.lineWidth=2;g.setLineDash([6,5]);rr(g,x+1,y+1,CDW-2,CDH-2,12);g.stroke();g.setLineDash([]);if(!held)label(g,i===3&&this.w<10?'Wave 10':'Sold',x+CDW/2,y+CDH/2,13,'#b39f74',INK,0);continue}
   const ac=o.it?'#8fd19e':TIER[o.tier-1];g.fillStyle=sel?'#ffc312':o.keep?'#2e86ff':INK;rr(g,x-2,y-2,CDW+4,CDH+4,13);g.fill();g.fillStyle='#fff';rr(g,x,y,CDW,CDH,11);g.fill();g.save();rr(g,x,y,CDW,CDH,11);g.clip();g.fillStyle=shadeIn(ac);g.fillRect(x,y,CDW,60);g.restore();
   if(!can(o.price))g.globalAlpha*=.55;
   if(o.it)drawItem(g,o.it,x+CDW/2,y+31,1);else{drawUnit(g,{type:o.ty,tier:o.tier,ph:i},x+CDW/2,y+28,.74,T);badge(g,x+CDW-13,y+49,o.tier)}
   g.globalAlpha=this.pa;label(g,o.it?ITEMS[o.it].name:UT[o.ty].name,x+CDW/2,y+70,13.5,INK,INK,0);
   coin(g,x+CDW/2-13,y+90,8);label(g,String(o.price),x+CDW/2+10,y+91,17,can(o.price)?INK:'#d63447',INK,0);
   if(!o.it&&this.units.some(u=>u&&u.type===o.ty&&u.tier===o.tier)){g.fillStyle=INK;rr(g,x+3,y+3,32,15,7);g.fill();label(g,'TWIN',x+19,y+11,10,'#8df0a8',INK,0)}
   if(o.keep){g.fillStyle='#2e86ff';rr(g,x+8,y-9,CDW-16,15,7);g.fill();label(g,'KEPT',x+CDW/2,y-1,10.5,'#fff',INK,0)}}
  const s=this.sel,bt=(b,a1,a2,on,col)=>{g.fillStyle=INK;rr(g,b.x-2,b.y-2,b.w+4,b.h+6,13);g.fill();g.fillStyle=on?col:'#cfc4ab';rr(g,b.x,b.y,b.w,b.h,11);g.fill();label(g,a1,b.x+b.w/2,b.y+18,15,'#fff',INK,3);return a2};
  const rc=this.rollCost();bt(BTN.roll,'Reroll','',can(rc),'#a55eea');coin(g,BTN.roll.x+28,BTN.roll.y+39,8);label(g,String(rc),BTN.roll.x+49,BTN.roll.y+40,16,'#fff',INK,3);
  let w=276,head='',body='';
  if(s&&s.card>=0&&this.offers[s.card]){const o=this.offers[s.card];w=194;bt(BTN.keep,o.keep?'Let go':'Keep','',true,'#2e86ff');label(g,o.keep?'of it':'for later',BTN.keep.x+39,BTN.keep.y+38,12,'#fff',INK,2);
   if(o.it){head=ITEMS[o.it].name;body=ITEMS[o.it].info}else{head=`${UT[o.ty].name} ${o.tier}: ${statOf(o.ty,o.tier)}`;body=UT[o.ty].info}}
  else if(s&&s.unit>=0&&this.units[s.unit]){const u=this.units[s.unit],b=this.boost[s.unit]||0;head=`${UT[u.type].name} ${u.tier}: ${statOf(u.type,u.tier)}${b?`, +${Math.round(b*100)}% speed`:''}`;body=UT[u.type].info+` Sells for ${sellOf(u.type,u.tier)}.`}
  else{head=this.news||(this.w===1?'Buy, place, merge. No rush.':'Ready when you are');body=this.def.boss.length?`Boss next: ${this.def.boss.map(b=>EK[b].name).join(' and ')}. Each lane below shows what is coming.`:'Tap a card to read it, drag it to the deck to buy. Each lane below shows what is coming.'}
  txt(g,head,20,214,13,INK,'left',800,w);wrap(g,body,20,231,w,12,14.5,'#6b5a3c')},
 coach(g){if(this.arc||this.w>1||store.get('conflictBest',0)>2||this.drag)return;const T=this.T;
  if(!this.bought&&this.offers[0]&&!this.sel){const q=(T*.55)%1,e=q<.2?0:q>.8?1:(q-.2)/.6,k=e*e*(3-2*e),x=lerp(cardX(0)+34,slotX(3),k),y=lerp(CY+50,slotY(3)+8,k);g.globalAlpha=q>.9?(1-q)/.1:Math.min(1,q/.1);hand(g,x,y);g.globalAlpha=1;pill(g,'Drag a card onto the deck to buy it',LINE-34);return}
  const U=this.units,a=U.findIndex((u,i)=>u&&U.some((v,j)=>j>i&&v&&v.type===u.type&&v.tier===u.tier));
  if(a>=0&&!this.merges){const b=U.findIndex((v,j)=>j>a&&v&&v.type===U[a].type&&v.tier===U[a].tier),q=(T*.7)%1,e=q<.2?0:q>.8?1:(q-.2)/.6,k=e*e*(3-2*e);g.globalAlpha=q>.88?(1-q)/.12:Math.min(1,q/.1);hand(g,lerp(slotX(b),slotX(a),k),lerp(slotY(b),slotY(a),k)+8);g.globalAlpha=1;pill(g,'Drag one onto its twin to merge them',LINE-34);return}
  if(this.bought)pill(g,'Happy with it? Send the wave',LINE-34)},
 art(g,t){ensureArt();g.save();g.beginPath();g.rect(0,0,320,180);g.clip();
  for(let c=0;c<5;c++){g.fillStyle=c%2?'#f3dfb8':'#f8e8c8';g.fillRect(c*64,0,64,112)}g.fillStyle='#55649c';g.fillRect(0,112,320,68);
  for(let c=0;c<5;c++){g.fillStyle='#6878b3';rr(g,c*64+5,121,54,52,12);g.fill();g.fillStyle='#7384c0';rr(g,c*64+9,124,46,42,9);g.fill()}
  g.fillStyle=INK;g.fillRect(0,106,320,12);g.fillStyle='#2fbf71';g.fillRect(0,108,250,8);
  const E=(kind,lane,y,r,o={})=>drawEnemy(g,Object.assign({kind,lane,x:lane*64+32,y,hp:10,max:10,sh:0,shMax:0,r,flash:0,tink:0,age:9,ph:lane,slowT:0,ice:0,dome:0},o),t,true);
  const u=(t%3)/3;E('grunt',1,34+u*8,12);drawBoulder(g,{c:0,y:66,hp:1,max:1,fl:0},96);E('brood',3,58+Math.sin(t)*4,21);E('runner',4,(t*42)%100,9);E('tank',0,52+u*26,13,{slowT:1});
  const U=(type,tier,x)=>{drawUnit(g,{type,tier,rec:Math.max(0,Math.sin(t*(type===1?5:12)+x)),ph:x},x,144,.8,t);badge(g,x+18,163,tier)};U(2,3,32);U(1,4,96);U(3,2,160);U(0,5,224);U(0,2,288);
  const q=(t*1.1)%1,sx=96,sy=lerp(128,34,q)-Math.sin(q*Math.PI)*34;g.fillStyle=INK;dot(g,sx,sy,9);g.fillStyle='#4a5578';dot(g,sx,sy,7);
  const by=112-((t*150)%70);g.fillStyle=INK;rr(g,220,by-8,8,16,4);g.fill();g.fillStyle=TIER[4];rr(g,221.5,by-6.5,5,13,2.5);g.fill();g.restore()}
};
const statOf=(ty,t)=>ty===0?`${dmgOf(0,t)} a bolt`:ty===1?`${dmgOf(1,t)} a blast`:ty===2?`${Math.round(slowOf(t)*100)}% slow`:`+${Math.round(boostOf(t)*100)}% speed`;

/* ---- art ---- */
function txt(g,t,x,y,px,fill,al='left',wt=700,max){g.font=`${wt} ${px}px Nunito,system-ui,sans-serif`;g.textAlign=al;g.textBaseline='middle';g.fillStyle=fill;if(max){const m=g.measureText(t).width;if(m>max)g.font=`${wt} ${px*max/m}px Nunito,system-ui,sans-serif`}g.fillText(t,x,y)}
function wrap(g,t,x,y,w,px,lh,fill){g.font=`700 ${px}px Nunito,system-ui,sans-serif`;g.textAlign='left';g.textBaseline='middle';g.fillStyle=fill;let l='';for(const s of t.split(' ')){const n=l?l+' '+s:s;if(g.measureText(n).width>w&&l){g.fillText(l,x,y);y+=lh;l=s}else l=n}g.fillText(l,x,y)}
function pill(g,t,y){g.font='800 14px "Baloo 2",system-ui,sans-serif';const w=Math.min(388,g.measureText(t).width+30);g.fillStyle='rgba(43,29,58,.9)';rr(g,200-w/2,y-15,w,30,15);g.fill();label(g,t,200,y+1,14,'#fff',INK,0)}
function hand(g,x,y){g.fillStyle='rgba(255,255,255,.4)';dot(g,x,y,18);g.fillStyle=INK;dot(g,x,y,13);g.fillStyle='#fff';dot(g,x,y,10.5)}
function ringAt(g,x,y,w,h,T){const q=.5+.5*Math.sin(T*9);g.strokeStyle=`rgba(255,226,122,${.6+.4*q})`;g.lineWidth=4;rr(g,x-q*2,y-q*2,w+q*4,h+q*4,13);g.stroke();g.fillStyle='rgba(255,226,122,.2)';g.fill()}
function flake(g,x,y,r){g.beginPath();for(let k=0;k<3;k++){const a=k*Math.PI/3;g.moveTo(x-Math.cos(a)*r,y-Math.sin(a)*r);g.lineTo(x+Math.cos(a)*r,y+Math.sin(a)*r)}g.stroke()}
const shadeIn=h=>h+'55';
function eyes(g,x1,x2,y,r,look){for(const x of[x1,x2]){g.fillStyle='#fff';dot(g,x,y,r);g.fillStyle=INK;dot(g,x,y+look,r*.52)}}
function drawZap(g,t){const ac=TIER[t-1],s=.8+Math.min(6,t)*.05;g.save();g.scale(s,s);g.lineJoin='round';g.lineCap='round';g.lineWidth=2.6;g.strokeStyle=INK;
 const P=f=>{g.fillStyle=f;g.fill();g.stroke()};
 if(t>=6)for(const k of[-1,1]){g.beginPath();g.moveTo(k*10,-2);g.lineTo(k*31,-26);g.lineTo(k*25,-8);g.lineTo(k*34,-6);g.lineTo(k*24,6);g.closePath();P('#fff3c4')}
 if(t>=4)for(const k of[-1,1]){g.beginPath();g.moveTo(k*11,2);g.lineTo(k*28,-8);g.lineTo(k*25,11);g.lineTo(k*12,15);g.closePath();P(ac)}
 const nb=t>=5?3:t>=3?2:1,bw=t>=2?8.5:6.5,bh=11+t*1.5;
 for(let i=0;i<nb;i++){const bx=(i-(nb-1)/2)*11,top=-10-bh-(nb===3&&i===1?6:0);rr(g,bx-bw/2,top,bw,bh+12,3);P('#56628e');rr(g,bx-bw/2-1.5,top-2,bw+3,6,2.5);P(ac)}
 if(t===2||t===3){g.beginPath();g.moveTo(13,-5);g.lineTo(20,-16);g.stroke();g.beginPath();g.arc(20.5,-17.5,3.2,0,TAU);P(ac)}
 rr(g,-18,11,36,12,5.5);P('#3b4468');g.fillStyle='#8b96c0';for(let i=-2;i<=2;i++)dot(g,i*7,17.5,2);
 g.beginPath();g.arc(0,5,16,Math.PI,0);g.lineTo(16,13);g.lineTo(-16,13);g.closePath();P('#2fb6c8');
 g.fillStyle='rgba(255,255,255,.4)';g.beginPath();g.ellipse(-8,-5,5,2.6,-.6,0,TAU);g.fill();
 rr(g,-16,8.5,32,5.5,2);P(ac);
 eyes(g,-5.5,5.5,1.5,4.4,-1.2);
 if(t>=6){g.beginPath();for(let i=0;i<10;i++){const a=-Math.PI/2+i*TAU/10,r=i%2?2.4:5.6;g.lineTo(Math.cos(a)*r,-7.5+Math.sin(a)*r)}g.closePath();g.lineWidth=1.8;P('#ffe27a')}
 g.restore()}
function drawBoom(g,t){const ac=TIER[t-1],s=.8+Math.min(6,t)*.05,w=14+t*.9;g.save();g.scale(s,s);g.lineJoin='round';g.lineCap='round';g.lineWidth=2.6;g.strokeStyle=INK;
 const P=f=>{g.fillStyle=f;g.fill();g.stroke()};
 if(t>=4)for(const k of[-1,1]){g.beginPath();g.moveTo(k*(w-1),-7);g.quadraticCurveTo(k*(w+14),-8,k*(w+9),-25-(t-4)*3);g.quadraticCurveTo(k*(w+4),-12,k*(w-4),-1);g.closePath();P('#fff1d6')}
 if(t>=3)for(const k of[-1,1]){g.beginPath();g.arc(k*(w+1),15,6.5,0,TAU);P('#3b4468');g.fillStyle='#9aa5cc';dot(g,k*(w+1),15,2.2)}
 g.beginPath();g.moveTo(-w,-9);g.lineTo(w,-9);g.quadraticCurveTo(w+5,6,w-3,21);g.lineTo(-w+3,21);g.quadraticCurveTo(-w-5,6,-w,-9);g.closePath();P('#ff6348');
 g.fillStyle='rgba(255,255,255,.35)';g.beginPath();g.ellipse(-w+4,3,2.6,6,.15,0,TAU);g.fill();
 if(t>=2){rr(g,-w-1.5,11,2*w+3,5,2);P('#c9432f');g.fillStyle='#ffd9a8';for(let i=-1;i<=1;i++)dot(g,i*(w*.62),13.5,1.5)}
 g.beginPath();g.ellipse(0,-9,w+3,6.5,0,0,TAU);P(ac);g.fillStyle=INK;ell(g,0,-9,w-1.5,3.6);
 if(t>=5){rr(g,-8,-28,16,21,3);P('#c9432f');g.beginPath();g.ellipse(0,-28,10.5,4.2,0,0,TAU);P(ac);g.fillStyle=INK;ell(g,0,-28,6.5,2.2)}
 if(t>=6)for(let i=-2;i<=2;i++){if(!i)continue;const x=i*7.5+(i>0?4:-4);g.beginPath();g.moveTo(x-4,-13);g.lineTo(x+(i>0?2:-2),-27+Math.abs(i)*3);g.lineTo(x+4,-13);g.closePath();g.lineWidth=2;P('#ffe27a')}
 eyes(g,-6,6,3,4.4,-1.2);
 g.restore()}
function blobPath(g,r,h){g.beginPath();g.moveTo(-r,0);g.bezierCurveTo(-r*1.1,-h*1.36,r*1.1,-h*1.36,r,0);const sw=2*r/3;for(let i=0;i<3;i++){const x=r-i*sw;g.quadraticCurveTo(x-sw/2,r*.3,x-sw,0)}g.closePath()}
function coin(g,x,y,r){g.fillStyle=INK;dot(g,x,y,r+1.6);g.fillStyle='#ffc312';dot(g,x,y,r);g.fillStyle='#ffe27a';dot(g,x-r*.15,y-r*.15,r*.62);g.fillStyle='#e0a100';g.fillRect(x-r*.14,y-r*.42,r*.28,r*.84)}
function badge(g,x,y,tier){g.fillStyle=INK;dot(g,x,y,9.5);g.fillStyle=TIER[tier-1];dot(g,x,y,7.6);label(g,String(tier),x,y+.8,12,'#fff',INK,3)}
function drawChill(g,t){const ac=TIER[t-1],s=.8+Math.min(6,t)*.05;g.save();g.scale(s,s);g.lineJoin='round';g.lineCap='round';g.lineWidth=2.6;g.strokeStyle=INK;const P=f=>{g.fillStyle=f;g.fill();g.stroke()};
 if(t>=5)for(const k of[-1,1]){g.beginPath();g.moveTo(k*13,4);g.lineTo(k*31,-12);g.lineTo(k*27,2);g.lineTo(k*32,9);g.lineTo(k*14,14);g.closePath();P('#dff4ff')}
 if(t>=3)for(const k of[-1,1]){rr(g,k*19-5,-6,10,24,5);P(ac)}
 /* snow nozzle */
 g.beginPath();g.moveTo(-7,-10);g.lineTo(-13-Math.min(t,6)*.6,-27);g.lineTo(13+Math.min(t,6)*.6,-27);g.lineTo(7,-10);g.closePath();P('#56628e');g.beginPath();g.ellipse(0,-27,13+Math.min(t,6)*.6,4.4,0,0,TAU);P(ac);g.fillStyle='#eaf8ff';ell(g,0,-27,9.5,2.6);
 rr(g,-16,-12,32,34,13);P('#8fd3ff');g.fillStyle='#fff';g.beginPath();g.moveTo(-15,-1);g.quadraticCurveTo(-12,-11,0,-11);g.quadraticCurveTo(12,-11,15,-1);g.quadraticCurveTo(10,-5,6,-1);g.quadraticCurveTo(2,-5,-2,-1);g.quadraticCurveTo(-7,-5,-10,0);g.closePath();g.fill();
 eyes(g,-6,6,5,4.4,-1.2);g.lineWidth=2;g.beginPath();g.arc(0,11,3.4,.15*Math.PI,.85*Math.PI);g.stroke();
 if(t>=2){rr(g,-16,16,32,6,3);g.lineWidth=2.4;P(ac)}
 if(t>=6){g.strokeStyle=INK;g.lineWidth=5;flake(g,0,-40,8);g.strokeStyle='#ffe27a';g.lineWidth=2.4;flake(g,0,-40,8)}
 g.restore()}
function drawBeacon(g,t){const ac=TIER[t-1],s=.8+Math.min(6,t)*.05;g.save();g.scale(s,s);g.lineJoin='round';g.lineCap='round';g.lineWidth=2.6;g.strokeStyle=INK;const P=f=>{g.fillStyle=f;g.fill();g.stroke()};
 g.fillStyle='rgba(255,226,122,.35)';dot(g,0,-20,19+Math.min(t,6));
 if(t>=4)for(const k of[-1,1]){g.beginPath();g.moveTo(k*8,-20);g.lineTo(k*27,-28);g.lineTo(k*27,-13);g.closePath();g.globalAlpha=.75;g.fillStyle='#fff3c4';g.fill();g.globalAlpha=1}
 g.beginPath();g.moveTo(-9,-9);g.lineTo(9,-9);g.lineTo(15,22);g.lineTo(-15,22);g.closePath();P('#fffaf0');g.save();g.clip();g.fillStyle='#ff6b81';g.fillRect(-20,13,40,5);if(t>=2)g.fillRect(-20,-6,40,4);g.restore();g.beginPath();g.moveTo(-9,-9);g.lineTo(9,-9);g.lineTo(15,22);g.lineTo(-15,22);g.closePath();g.stroke();
 rr(g,-8,-27,16,17,5);P('#ffe27a');g.fillStyle='rgba(255,255,255,.8)';rr(g,-5,-24,4,10,2);g.fill();rr(g,-12,-12,24,5.5,2.5);P(ac);
 g.beginPath();g.moveTo(-11,-26);g.lineTo(0,t>=3?-40:-35);g.lineTo(11,-26);g.closePath();P(ac);if(t>=3){g.beginPath();g.arc(0,-41,3,0,TAU);P('#ffe27a')}
 eyes(g,-5,5,4,4.2,-1.2);
 if(t>=5){rr(g,-19,18,38,6,3);P(ac)}
 g.restore()}
let USP=null,CRATE=null,BGS=null,ROCK=null;const bg=()=>BGS||(BGS=mkBG());
function ensureArt(){if(USP)return;const D=[drawZap,drawBoom,drawChill,drawBeacon];USP=D.map(f=>{const a=[];for(let t=1;t<=MAXT;t++)a[t]=sprite(88,116,44,80,g=>{if(t>6){g.strokeStyle=TIER[t-1];g.lineWidth=3.5;g.beginPath();g.ellipse(0,20,30,9,0,0,TAU);g.stroke();g.strokeStyle='#fff';g.lineWidth=1.4;g.beginPath();g.ellipse(0,20,30,9,0,0,TAU);g.stroke()}f(g,t)});return a});
 CRATE=sprite(64,60,32,30,g=>{g.lineJoin='round';g.lineWidth=2.6;g.strokeStyle=INK;
  for(const[x,y,w,h,c]of[[-25,2,22,17,'#b98a56'],[2,4,23,15,'#a87945'],[-12,-14,25,18,'#cfa06a']]){g.fillStyle=c;rr(g,x,y,w,h,4);g.fill();g.stroke();g.strokeStyle='rgba(43,29,58,.4)';g.lineWidth=1.6;g.beginPath();g.moveTo(x+4,y+h/2);g.lineTo(x+w-5,y+h/2-2);g.stroke();g.strokeStyle=INK;g.lineWidth=2.6}
  g.fillStyle='#8e9ab8';g.beginPath();g.moveTo(8,-8);g.lineTo(16,-17);g.lineTo(25,-9);g.lineTo(22,3);g.lineTo(10,3);g.closePath();g.fill();g.stroke()});
 ROCK=sprite(84,76,42,44,g=>{g.lineJoin='round';g.lineWidth=2.8;g.strokeStyle=INK;g.fillStyle='rgba(60,40,20,.25)';ell(g,0,22,36,8);
  g.fillStyle='#7f8bab';g.beginPath();g.moveTo(-33,20);g.lineTo(-30,-6);g.lineTo(-16,-28);g.lineTo(8,-33);g.lineTo(27,-16);g.lineTo(34,8);g.lineTo(30,21);g.closePath();g.fill();g.stroke();
  g.fillStyle='#a9b4d0';g.beginPath();g.moveTo(-16,-28);g.lineTo(8,-33);g.lineTo(27,-16);g.lineTo(6,-10);g.lineTo(-18,-8);g.closePath();g.fill();g.strokeStyle='rgba(43,29,58,.4)';g.lineWidth=2;g.beginPath();g.moveTo(-30,-6);g.lineTo(-18,-8);g.lineTo(6,-10);g.lineTo(27,-16);g.moveTo(6,-10);g.lineTo(10,20);g.stroke()})}
function drawBoulder(g,b,x){x=x||laneX(b.c);const q=b.hp/b.max;g.save();g.translate(x+(b.fl>0?1.5:0),b.y);blit(g,ROCK,0,0,x>90&&x<100&&b.max===1?.7:1);
 if(b.max>1){g.strokeStyle='rgba(43,29,58,.85)';g.lineWidth=2.4;g.lineJoin='round';g.beginPath();if(q<.8){g.moveTo(-8,-29);g.lineTo(-3,-18);g.lineTo(-9,-8)}if(q<.55){g.moveTo(-9,-8);g.lineTo(-1,3);g.lineTo(-6,16)}if(q<.3){g.moveTo(20,-20);g.lineTo(14,-6);g.lineTo(22,6);g.lineTo(16,18)}g.stroke();
  if(b.fl>0){g.fillStyle='rgba(255,255,255,.35)';dot(g,0,0,24)}if(q<1){g.fillStyle=INK;rr(g,-21,27,42,8,4);g.fill();g.fillStyle='#c3ccdf';rr(g,-19.5,28.5,Math.max(4,39*q),5,2.5);g.fill()}}g.restore()}
function mkBG(){return sprite(LW,LH,0,0,g=>{
 for(let c=0;c<COLS;c++){g.fillStyle=c%2?'#e6e0c4':'#f0ebd3';g.fillRect(GX+c*CW,0,CW,LINE)}
 g.fillStyle='#c3bd94';g.fillRect(0,0,GX,LINE);g.fillRect(LW-GX,0,GX,LINE);g.fillStyle='#a9a473';for(let y=106;y<LINE;y+=36)for(const x of[10,LW-10])dot(g,x,y+((x>200)?14:0),5);
 g.strokeStyle='rgba(150,145,90,.28)';g.lineWidth=5;g.lineCap='round';g.lineJoin='round';for(let c=0;c<COLS;c++)for(let y=130;y<LINE-40;y+=84){const x=laneX(c);g.beginPath();g.moveTo(x-12,y-7);g.lineTo(x,y+5);g.lineTo(x+12,y-7);g.stroke()}
 const R=mulb(9);g.fillStyle='rgba(130,125,80,.25)';for(let i=0;i<70;i++)ell(g,GX+R()*360,104+R()*366,1.5+R()*2.5,1+R()*1.5);
 const wg=g.createLinearGradient(0,40,0,96);wg.addColorStop(0,'#cfc9ae');wg.addColorStop(1,'#b0a984');g.fillStyle=wg;g.fillRect(0,0,LW,92);g.fillStyle='rgba(100,92,60,.35)';g.fillRect(0,92,LW,5);
 for(let c=0;c<COLS;c++){const x=laneX(c);g.fillStyle='#7d7750';g.beginPath();g.moveTo(x-26,94);g.lineTo(x-26,80);g.arc(x,80,26,Math.PI,0);g.lineTo(x+26,94);g.closePath();g.fill();g.fillStyle='#3a2748';g.beginPath();g.moveTo(x-21,94);g.lineTo(x-21,81);g.arc(x,81,21,Math.PI,0);g.lineTo(x+21,94);g.closePath();g.fill();g.fillStyle='rgba(165,94,234,.5)';ell(g,x,94,17,4)}
 const dg=g.createLinearGradient(0,LINE,0,700);dg.addColorStop(0,'#4d7a7c');dg.addColorStop(1,'#3b6168');g.fillStyle=dg;g.fillRect(0,LINE,LW,LH-LINE);
 for(let i=0;i<NS;i++){const x=slotX(i),y=slotY(i);g.fillStyle='rgba(20,30,50,.3)';rr(g,x-33,y-21,66,45,11);g.fill();g.fillStyle='#629a98';rr(g,x-33,y-23,66,44,11);g.fill();g.fillStyle='#70aca8';rr(g,x-29,y-20,58,35,8);g.fill()}
 g.fillStyle='#284349';g.fillRect(0,699,LW,LH-699);g.fillStyle='rgba(255,255,255,.08)';g.fillRect(0,699,LW,3)},2)}
function drawUnit(g,u,x,y,sc,T){ensureArt();const pop=u.pop||0,rec=u.rec||0;g.save();g.translate(x,y+5+rec*4);const s=sc*(1+Math.sin(pop*Math.PI)*.42),br=1+Math.sin(T*3+(u.ph||0))*.018;g.scale(s*(1+rec*.07)/br,s*(1-rec*.1)*br);blit(g,USP[u.type][u.tier],0,0);g.restore()}
function drawItem(g,it,x,y,s){g.save();g.translate(x,y);g.scale(s,s);g.lineJoin='round';g.lineCap='round';g.lineWidth=2.4;g.strokeStyle=INK;const P=f=>{g.fillStyle=f;g.fill();g.stroke()};
 if(it==='patch'){for(const[a,b,c]of[[-20,-12,'#e07a5f'],[1,-12,'#c9603f'],[-20,2,'#c9603f'],[1,2,'#e07a5f']]){rr(g,a,b,19,12,3);P(c)}g.fillStyle='#fff';g.strokeStyle=INK;g.beginPath();g.moveTo(-4,-9);g.lineTo(4,-9);g.lineTo(4,-3);g.lineTo(10,-3);g.lineTo(10,5);g.lineTo(4,5);g.lineTo(4,11);g.lineTo(-4,11);g.lineTo(-4,5);g.lineTo(-10,5);g.lineTo(-10,-3);g.lineTo(-4,-3);g.closePath();P('#8df0a8')}
 else{g.rotate(it==='pick'?-.5:.6);rr(g,-2.6,-12,5.2,32,2.5);P('#c58b52');if(it==='pick'){g.beginPath();g.moveTo(-20,-6);g.quadraticCurveTo(0,-26,20,-6);g.quadraticCurveTo(0,-15,-20,-6);g.closePath();P('#aab4d4')}else{g.beginPath();g.moveTo(-9,-10);g.lineTo(9,-10);g.lineTo(8,-20);g.quadraticCurveTo(0,-30,-8,-20);g.closePath();P('#aab4d4');rr(g,-6,17,12,5,2.5);P('#e07a5f')}}
 g.restore()}
/* the Canopy's cover: shells landing inside it fizzle */
function drawDome(g,e,T){const y=e.y-e.r*.8,h=e.dome>0;g.fillStyle=h?'rgba(120,230,170,.3)':'rgba(120,230,170,.14)';dot(g,e.x,y,DOME);g.strokeStyle=h?'#eafff2':'rgba(63,155,107,.75)';g.lineWidth=h?4:2.5;g.setLineDash([10,8]);g.lineDashOffset=-T*14;g.beginPath();g.arc(e.x,y,DOME,0,TAU);g.stroke();g.setLineDash([]);g.lineDashOffset=0}
/* small head for the lane preview */
function mini(g,k,x,y){const E=EK[k],r=E.boss?9:k==='runner'?7:8,h=r*1.5;g.save();g.translate(x,y);g.lineWidth=1.8;g.strokeStyle='#fff';g.lineJoin='round';blobPath(g,r,h);g.fillStyle=E.col;g.fill();g.stroke();eyes(g,-r*.36,r*.36,-h*.45,r*.27,0);
 if(k==='tank'){g.beginPath();g.arc(0,-h*.62,r,Math.PI,0);g.closePath();g.fillStyle='#aab4d4';g.fill();g.stroke()}if(k==='bub'){g.strokeStyle='#9eeaff';g.lineWidth=2;g.beginPath();g.arc(0,-h*.48,r*1.35,0,TAU);g.stroke()}if(k==='canopy')brolly(g,0,-h*.9,r*1.4);if(k==='brood'){g.fillStyle='#ffd0e6';dot(g,-r,-2,3);dot(g,r,-2,3)}
 if(k==='runner'){g.beginPath();g.moveTo(-3,-h-2);g.lineTo(-3,-h-6);g.moveTo(3,-h-2);g.lineTo(3,-h-6);g.stroke()}g.restore()}
function brolly(g,x,y,r){g.beginPath();g.moveTo(x-r,y);g.arc(x,y,r,Math.PI,0);for(let i=0;i<4;i++){const a=x+r-i*r/2;g.quadraticCurveTo(a-r/4,y-r*.22,a-r/2,y)}g.closePath();g.fillStyle='#2ed573';g.fill();g.save();g.clip();g.fillStyle='#fff';for(const k of[-1,1]){g.beginPath();g.moveTo(x,y-r);g.lineTo(x+k*r*.5,y+2);g.lineTo(x+k*r,y+2);g.lineTo(x+k*r*1.05,y-r*.4);g.closePath();g.globalAlpha=.75;g.fill();g.globalAlpha=1}g.restore();g.stroke()}
function drawEnemy(g,e,T,still){const k=e.kind,E=EK[k],r=e.r,h=r*1.5,fl=e.flash>0,ice=e.ice>0,wob=ice?0:Math.sin(T*(k==='runner'?17:e.boss?4:7)+e.ph),ap=Math.min(1,.3+e.age*2.4);
 g.fillStyle='rgba(60,40,20,.2)';ell(g,e.x,e.y+1,r*1.05*ap,r*.32*ap);
 g.save();g.translate(e.x,e.y-(fl?3:0));g.scale(ap*(1+wob*.07+(fl?.12:0)),ap*(1-wob*.07-(fl?.13:0)));g.lineJoin='round';g.lineCap='round';g.lineWidth=2.5;g.strokeStyle=INK;
 if(k==='runner'){g.strokeStyle='rgba(255,166,43,.55)';g.lineWidth=3;for(const x of[-7,0,7]){g.beginPath();g.moveTo(x,-h-4);g.lineTo(x,-h-12-(x?0:5));g.stroke()}g.strokeStyle=INK;g.lineWidth=2.5;for(const s of[-1,1]){g.beginPath();g.moveTo(s*4,-2);g.lineTo(s*5+wob*s*3,5);g.stroke()}}
 if(k==='brood')for(const[x,y,q]of[[-r*1.05,-4,.34],[r*1.05,-4,.34],[-r*.8,-h*.42,.28],[r*.8,-h*.42,.28]]){g.fillStyle='#ffd0e6';g.beginPath();g.arc(x,y,r*q+wob,0,TAU);g.fill();g.stroke();g.fillStyle='#a55eea';dot(g,x,y+1,r*q*.5)}
 if(k==='canopy'){g.lineWidth=5;g.beginPath();g.moveTo(r*.95,-h*.2);g.lineTo(r*.2,-h*1.7);g.stroke();g.strokeStyle='#c58b52';g.lineWidth=2;g.stroke();g.strokeStyle=INK;g.lineWidth=2.5}
 blobPath(g,r,h);g.fillStyle=E.col;g.fill();g.stroke();
 g.save();blobPath(g,r,h);g.clip();g.fillStyle='rgba(40,10,70,.2)';ell(g,0,2,r*1.2,r*.42);g.fillStyle='rgba(255,255,255,.32)';g.beginPath();g.ellipse(-r*.42,-h*.72,r*.26,r*.14,-.6,0,TAU);g.fill();if(e.slowT>0||ice){g.fillStyle='rgba(120,205,255,.55)';g.fillRect(-r*1.3,-h*1.3,r*2.6,h*1.6)}g.restore();
 const ey=-h*.5,er=r*.25;eyes(g,-r*.36,r*.36,ey,er,er*.3);g.lineWidth=2.4;g.beginPath();
 if(k==='brood'){/* lashes and a bonnet */for(const s of[-1,1])for(const q of[0,1]){g.moveTo(s*r*(.5+q*.14),ey-er*(.9-q*.35));g.lineTo(s*r*(.66+q*.2),ey-er*(1.5-q*.4))}g.stroke();g.fillStyle='#4a1238';g.beginPath();g.ellipse(0,-h*.17,r*.2,r*.13,0,0,TAU);g.fill();
  g.beginPath();g.moveTo(-r*.7,-h*.86);g.quadraticCurveTo(0,-h*1.5,r*.7,-h*.86);g.quadraticCurveTo(0,-h*1.06,-r*.7,-h*.86);g.closePath();g.fillStyle='#fff';g.fill();g.stroke();for(const s of[-1,1]){g.beginPath();g.ellipse(s*r*.2,-h*1.22,r*.2,r*.13,s*.5,0,TAU);g.fillStyle='#ffc312';g.fill();g.stroke()}}
 else{g.moveTo(-r*.68,ey-er*1.5);g.lineTo(-r*.14,ey-er*.75);g.moveTo(r*.68,ey-er*1.5);g.lineTo(r*.14,ey-er*.75);g.stroke();g.beginPath();g.arc(0,-h*.2,r*.2,Math.PI*1.1,Math.PI*1.9);g.stroke()}
 if(k==='canopy')brolly(g,r*.1,-h*1.02,r*1.45);
 if(k==='tank'){g.beginPath();g.arc(0,-h*.62,r*.98,Math.PI*.98,Math.PI*.02);g.quadraticCurveTo(0,-h*.84,-r*.98,-h*.66);g.closePath();g.fillStyle='#aab4d4';g.fill();g.stroke();g.fillStyle='rgba(255,255,255,.5)';g.beginPath();g.ellipse(-r*.4,-h*1.05,r*.22,r*.1,-.5,0,TAU);g.fill();g.fillStyle='#5d688f';dot(g,-r*.62,-h*.78,1.8);dot(g,r*.62,-h*.78,1.8);g.beginPath();g.moveTo(0,-h*1.26);g.lineTo(0,-h*1.48);g.stroke();g.fillStyle='#ff4757';dot(g,0,-h*1.5,3.2)}
 if(fl){blobPath(g,r,h);g.fillStyle='rgba(255,255,255,.7)';g.fill()}
 if(e.slowT>0&&!ice){g.strokeStyle='#eaf8ff';g.lineWidth=2;flake(g,-r*.75,-h*.95,4.5);flake(g,r*.8,-h*.7,3.6)}
 if(ice){g.fillStyle='rgba(170,225,255,.6)';rr(g,-r*1.2,-h*1.2,r*2.4,h*1.35,6);g.fill();g.strokeStyle='#fff';g.lineWidth=2.4;g.stroke();g.beginPath();g.moveTo(-r*.8,-h*.95);g.lineTo(-r*.3,-h*.6);g.moveTo(-r*.85,-h*.6);g.lineTo(-r*.6,-h*.42);g.stroke()}
 if(e.sh>0){const q=e.sh/e.shMax,br=r*1.5;g.fillStyle=`rgba(110,215,255,${.16+.2*q})`;dot(g,0,-h*.5,br);g.strokeStyle=e.tink>0?'#fff':'#c9f6ff';g.lineWidth=e.tink>0?4:2.6;g.beginPath();g.arc(0,-h*.5,br,0,TAU);g.stroke();g.strokeStyle='rgba(255,255,255,.85)';g.lineWidth=3;g.beginPath();g.arc(0,-h*.5,br*.74,Math.PI*1.12,Math.PI*1.42);g.stroke()}
 g.restore();
 if(!still&&(e.hp<e.max||e.sh<e.shMax||e.boss||k==='tank')){const bw=e.boss?62:Math.max(24,r*1.9),by=Math.max(e.sh>0?LINT+12:LINT+4,e.y-h*(k==='canopy'?2.05:k==='brood'?1.4:k==='tank'?1.56:e.shMax?1.32:1.12)-9);
  g.fillStyle=INK;rr(g,e.x-bw/2-1.5,by-1.5,bw+3,8,4);g.fill();const q=clamp(e.hp/e.max,0,1);if(q>0){g.fillStyle=q>.5?'#57e389':q>.25?'#ffc312':'#ff4757';rr(g,e.x-bw/2,by,Math.max(4,bw*q),5,2.5);g.fill()}
  if(e.sh>0){g.fillStyle=INK;rr(g,e.x-bw/2-1.5,by-8,bw+3,7,3.5);g.fill();g.fillStyle='#7fe3ff';rr(g,e.x-bw/2,by-6.5,Math.max(4,bw*e.sh/e.shMax),4,2);g.fill()}}}
AP.register('conflict',Game,{endless:true,title:'Merge Conflict',blurb:'The deep end of Urge to Merge: one endless run with a shop between waves. Spend, save for interest or sell; pick where every defender stands; merge twins into monsters. Boulders block bolts, rubble clogs the deck, and every fifth wave is a boss with a trick.'});
if(typeof module!=='undefined')module.exports={Game,K,UT,EK,waveDef,dmgOf,priceOf,sellOf,NB,hpM,consts:{COLS,ROWS,NS,TOP,LINE}};
})();
