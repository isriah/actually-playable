'use strict';
/* Shared engine: helpers, sound, particles, sprites, and the page shell. */
window.AP=(()=>{
const $=s=>document.querySelector(s);
const LW=400,LH=760,TAU=Math.PI*2;
const COL=['#ff4757','#2e86ff','#2ed573','#ffc312','#a55eea','#ff7f50','#1ec8d6','#ff6fb5'];
const rnd=(a,b)=>a+Math.floor(Math.random()*(b-a+1));
const rand=(a,b)=>a+Math.random()*(b-a);
const clamp=(v,a,b)=>v<a?a:v>b?b:v;
const lerp=(a,b,t)=>a+(b-a)*t;
const smooth=t=>t*t*(3-2*t);
const shuffle=a=>{for(let i=a.length-1;i>0;i--){const j=rnd(0,i);[a[i],a[j]]=[a[j],a[i]]}return a};
const store={get(k,d){try{const v=localStorage.getItem('ap_'+k);return v==null?d:JSON.parse(v)}catch(e){return d}},set(k,v){try{localStorage.setItem('ap_'+k,JSON.stringify(v))}catch(e){}}};
const SH={};
function shade(h,a){const k=h+a;if(SH[k])return SH[k];let n=parseInt(h.slice(1),16),r=n>>16,g=n>>8&255,b=n&255;const f=a<0?0:255,p=Math.abs(a);r=Math.round((f-r)*p+r);g=Math.round((f-g)*p+g);b=Math.round((f-b)*p+b);return SH[k]=`rgb(${r},${g},${b})`}
function rr(g,x,y,w,h,r){r=Math.max(0,Math.min(r,w/2,h/2));g.beginPath();g.moveTo(x+r,y);g.arcTo(x+w,y,x+w,y+h,r);g.arcTo(x+w,y+h,x,y+h,r);g.arcTo(x,y+h,x,y,r);g.arcTo(x,y,x+w,y,r);g.closePath()}
function dot(g,x,y,r){g.beginPath();g.arc(x,y,Math.max(0,r),0,TAU);g.fill()}
function ell(g,x,y,rx,ry){g.beginPath();g.ellipse(x,y,Math.max(0,rx),Math.max(0,ry),0,0,TAU);g.fill()}
function label(g,t,x,y,px,fill,stroke='#2b1d3a',lw=4){g.font=`800 ${px}px "Baloo 2",system-ui,sans-serif`;g.textAlign='center';g.textBaseline='middle';g.lineJoin='round';if(lw){g.lineWidth=lw;g.strokeStyle=stroke;g.strokeText(t,x,y)}g.fillStyle=fill;g.fillText(t,x,y)}
/* pre-rendered sprite: fn draws around a local origin placed at (ax,ay) */
function sprite(w,h,ax,ay,fn,S=3){const c=document.createElement('canvas');c.width=Math.ceil(w*S);c.height=Math.ceil(h*S);const g=c.getContext('2d');g.scale(S,S);g.translate(ax,ay);fn(g);return{c,w,h,ax,ay}}
function blit(g,s,x,y,sc=1){g.drawImage(s.c,x-s.ax*sc,y-s.ay*sc,s.w*sc,s.h*sc)}

/* ---- sound ---- */
let AC=null,muted=store.get('mute',false);
function tone(f,d=.08,type='sine',v=.06,f2=0,delay=0){if(muted)return;try{AC=AC||new(window.AudioContext||window.webkitAudioContext)();if(AC.state==='suspended')AC.resume();const t=AC.currentTime+delay,o=AC.createOscillator(),gn=AC.createGain();o.type=type;o.frequency.setValueAtTime(f,t);if(f2)o.frequency.exponentialRampToValueAtTime(f2,t+d);gn.gain.setValueAtTime(v,t);gn.gain.exponentialRampToValueAtTime(.0001,t+d);o.connect(gn).connect(AC.destination);o.start(t);o.stop(t+d+.03)}catch(e){}}
const sfx={
 pop:(k=0)=>tone(520+k*28,.05,'sine',.04),
 tap:()=>tone(430,.05,'triangle',.05),
 honk:()=>{tone(330,.13,'square',.03);tone(415,.13,'square',.03)},
 vroom:()=>tone(85,.3,'sawtooth',.035,230),
 park:()=>tone(720,.07,'sine',.05,480),
 go:()=>{tone(660,.09,'triangle',.06);tone(880,.13,'triangle',.06,0,.08)},
 win:()=>[523,659,784,1047].forEach((f,i)=>tone(f,.18,'triangle',.07,0,i*.09)),
 lose:()=>[392,330,262].forEach((f,i)=>tone(f,.22,'sawtooth',.035,0,i*.14)),
 gulp:(k=0)=>tone(470+k*12,.07,'sine',.05,230+k*6),
 size:()=>[440,587,740,988].forEach((f,i)=>tone(f,.12,'triangle',.07,0,i*.06)),
 tick:()=>tone(900,.03,'square',.03),
 whoosh:()=>tone(280,.22,'sine',.04,900),
 nope:()=>tone(180,.1,'square',.035,120)
};

/* ---- particles ---- */
class FX{
 constructor(){this.p=[]}
 add(o){this.p.push(Object.assign({t:0,life:.6,vx:0,vy:0,g:0,size:4,rot:0,vr:0,ky:1},o))}
 puff(x,y,c='rgba(255,255,255,.85)',n=1,sp=18,size=4){for(let i=0;i<n;i++)this.add({k:'puff',x:x+rand(-3,3),y:y+rand(-3,3),vx:rand(-sp,sp),vy:rand(-sp,sp),size:rand(size*.7,size*1.3),life:rand(.3,.6),c})}
 burst(x,y,colors,n=14,sp=170){for(let i=0;i<n;i++){const a=rand(0,TAU),v=rand(sp*.3,sp);this.add({k:'conf',x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v-70,g:440,size:rand(3,6),life:rand(.6,1.1),c:colors[rnd(0,colors.length-1)],rot:rand(0,TAU),vr:rand(-10,10)})}}
 text(x,y,txt,c='#fff',px=18,life=.8){this.add({k:'text',x,y,vy:-42,txt,c,px,life})}
 ring(x,y,r,c='#fff',ky=1){this.add({k:'ring',x,y,size:r,c,life:.5,ky})}
 confetti(){for(let i=0;i<110;i++)this.add({k:'conf',x:rand(0,LW),y:rand(-260,-10),vx:rand(-30,30),vy:rand(90,220),g:110,size:rand(5,9),life:rand(2,3.2),c:COL[rnd(0,7)],rot:rand(0,TAU),vr:rand(-8,8)})}
 update(dt){for(const p of this.p){p.t+=dt;p.vy+=p.g*dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.rot+=p.vr*dt}this.p=this.p.filter(p=>p.t<p.life)}
 draw(g){for(const p of this.p){const u=p.t/p.life;
  if(p.k==='puff'){g.globalAlpha=(1-u)*.9;g.fillStyle=p.c;dot(g,p.x,p.y,p.size*(1+u*1.8))}
  else if(p.k==='conf'){g.globalAlpha=Math.min(1,(1-u)*3);g.save();g.translate(p.x,p.y);g.rotate(p.rot);g.scale(1,Math.cos(p.rot*1.7));g.fillStyle=p.c;g.fillRect(-p.size/2,-p.size/3,p.size,p.size*.66);g.restore()}
  else if(p.k==='text'){g.globalAlpha=Math.min(1,(1-u)*2.5);const s=u<.15?.6+u/.15*.4:1;label(g,p.txt,p.x,p.y,p.px*s,p.c)}
  else if(p.k==='ring'){g.globalAlpha=1-u;g.strokeStyle=p.c;g.lineWidth=3.5*(1-u)+.5;const r=p.size*(1+u*.9);g.beginPath();g.ellipse(p.x,p.y,r,r*p.ky,0,0,TAU);g.stroke()}}
  g.globalAlpha=1}
}

/* ---- shell ---- */
const cv=$('#cv'),ctx=cv.getContext('2d'),frame=$('#frame');
let scene=null,last=0,scale=1,dpr=1;const games={},arts=[];
const reduce=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
let toastT=0;
function toast(m){const t=$('#toast');t.textContent=m;t.hidden=false;clearTimeout(toastT);toastT=setTimeout(()=>t.hidden=true,1400)}
const STAR='<svg viewBox="0 0 24 24"><path d="M12 2.5l2.9 6.2 6.6.8-4.9 4.6 1.3 6.6L12 17.4 6.1 20.7l1.3-6.6L2.5 9.5l6.6-.8z"/></svg>';
function modal(o){$('#mT').textContent=o.title;$('#mP').textContent=o.text||'';
 const big=$('#mBig');big.hidden=!o.big;big.textContent=o.big||'';
 const st=$('#mS');st.hidden=o.stars==null;st.innerHTML=o.stars==null?'':[0,1,2].map(i=>`<span class="${i<o.stars?'on':''}" style="animation-delay:${.15+i*.14}s">${STAR}</span>`).join('');
 const b=$('#mB');b.innerHTML='';o.btns.forEach(x=>{const e=document.createElement('button');e.textContent=x.t;if(x.p)e.className='pri';e.onclick=()=>{closeModal();const ad=x.ad!=null?x.ad:/next|again|retry|new run/i.test(x.t);if(ad&&window.AP.adBreak)window.AP.adBreak(()=>x.f());else x.f()};b.appendChild(e)});
 $('#modal').hidden=false;b.firstChild&&b.firstChild.focus()}
function closeModal(){$('#modal').hidden=true}
function hud(t,s,pill){const a=arcade.on,A=$('#hudA');$('#hudT').textContent=a?games[arcade.nextKey].meta.title:t;A.hidden=!a;A.textContent=a?`${'\u2665'.repeat(arcade.lives)} · Round ${arcade.round} · ${arcade.score} pts`:'';setSub(s);setPill(pill||'');closeModal()}
/* in an arcade run the round line carries lives, round and score, and a game's own level number means nothing */
function setSub(s){s=s||'';if(arcade.on)s=s.replace(/^(Big · )?Level \d+( · )?/,'');const e=$('#hudS');if(e.textContent!==s)e.textContent=s}
function setPill(s,warn){const e=$('#pill');e.hidden=!s;if(e.textContent!==s)e.textContent=s;e.classList.toggle('warn',!!warn)}
function dock(items){const d=$('#dock');d.innerHTML='';d.hidden=!items||!items.length;(items||[]).forEach(o=>{const e=document.createElement('button');e.id='dk_'+o.id;e.innerHTML=`<svg viewBox="0 0 24 24">${o.icon}</svg><span>${o.label}</span><b>${o.n}</b>`;e.setAttribute('aria-label',o.aria||o.label);e.onclick=o.fn;d.appendChild(e)})}
function dockSet(id,n){const e=$('#dk_'+id);if(!e)return;e.querySelector('b').textContent=n;e.disabled=n<=0}
function fit(){const r=cv.getBoundingClientRect();if(!r.width)return;dpr=Math.min(window.devicePixelRatio||1,2.5);const w=Math.round(r.width*dpr),h=Math.round(r.height*dpr);if(cv.width!==w||cv.height!==h){cv.width=w;cv.height=h}scale=r.width/LW;frame.style.setProperty('--u',scale+'px')}
const ro=new ResizeObserver(fit);ro.observe(cv);
function toLogical(e){const r=cv.getBoundingClientRect();return{x:(e.clientX-r.left)/r.width*LW,y:(e.clientY-r.top)/r.height*LH}}
let errN=0,artAt=0;
function loop(t){const dt=Math.min(.05,(t-last)/1000||0);last=t;
 if(scene){try{const s0=scene;s0.update(dt);/* an update can swap the scene (a break ending); the new one must update before its first draw */if(scene===s0){ctx.setTransform(dpr*scale,0,0,dpr*scale,0,0);scene.draw(ctx)}errN=0}catch(e){if(++errN===1||errN%300===0){console.error(e);toast('Game error: '+(e&&e.message||e))}}}
 else if(!$('#menu').hidden&&arts.length){/* menu cards: only the ones on screen, taking turns inside a small time budget, so many games never cost more than a few ms a frame */
  const t0=performance.now(),n=arts.length,vh=window.innerHeight,d=Math.min(window.devicePixelRatio||1,2);
  for(let i=0;i<n;i++){const a=arts[(artAt+i)%n],c=a.el&&a.el.isConnected?a.el:(a.el=$(a.id));if(!c)continue;const r=c.getBoundingClientRect();if(!r.width||r.bottom<-40||r.top>vh+40)continue;
   const w=Math.round(r.width*d),h=Math.round(r.height*d);if(c.width!==w||c.height!==h){c.width=w;c.height=h;a.done=false}if(reduce&&a.done)continue;a.done=true;
   const g=c.getContext('2d'),sc=a.wide?h/180:w/320;g.setTransform(sc,0,0,sc,0,0);try{a.fn(g,reduce?2:t/1000,w/sc)}catch(e){}
   if(performance.now()-t0>6){artAt=(artAt+i+1)%n;break}}}
 requestAnimationFrame(loop)}
cv.addEventListener('pointerdown',e=>{if(!scene)return;try{cv.setPointerCapture(e.pointerId)}catch(_){}scene.down&&scene.down(toLogical(e))});
cv.addEventListener('pointermove',e=>{scene&&scene.move&&scene.move(toLogical(e))});
const up=()=>{scene&&scene.up&&scene.up()};cv.addEventListener('pointerup',up);cv.addEventListener('pointercancel',up);
addEventListener('keydown',e=>{if(scene&&scene.key&&scene.key(e.key,true))e.preventDefault()});
addEventListener('keyup',e=>{scene&&scene.key&&scene.key(e.key,false)});
$('#back').onclick=()=>{location.hash=''};
$('#restart').onclick=()=>{if(scene){scene.setup();sfx.tap()}};
const sb=$('#snd');sb.classList.toggle('off',muted);sb.onclick=()=>{muted=!muted;store.set('mute',muted);sb.classList.toggle('off',muted);sfx.tap()};
/* ---- arcade run: a random game each round, three lives, one score ---- */
const arcade={on:false,round:0,lives:3,score:0,bag:[],last:null,nextKey:null,
 /* games the player switched off for arcade runs (saved); never lets the pool go empty */
 off(){const o=store.get('arcOff',[]);return Array.isArray(o)?o.filter(k=>games[k]):[]},
 pool(){const o=this.off(),ks=Object.keys(games).filter(k=>!o.includes(k));return ks.length?ks:Object.keys(games)},
 toggle(k){const o=this.off(),i=o.indexOf(k);if(i>=0)o.splice(i,1);else{if(this.pool().length<=1&&this.pool()[0]===k)return false;o.push(k)}store.set('arcOff',o);return true},
 pick(){const ks=this.pool();if(!this.bag.length){this.bag=shuffle(ks.slice());if(ks.length>1&&this.bag[this.bag.length-1]===this.last)this.bag.reverse()}return this.last=this.bag.pop()},
 start(){Object.assign(this,{on:true,round:0,lives:3,score:0,bag:[],last:null});this.nextKey=this.pick();this.next()},
 next(){this.round++;const G=games[this.nextKey];dock(null);fit();scene=G;G.begin({round:this.round,level:this.round})},
 /* a game calls this when its round ends: win (true/false) and points for a win (roughly 50-200) */
 end(win,pts){pts=Math.max(0,Math.round(pts||0));if(win)this.score+=pts;else this.lives--;
  const best=Math.max(this.score,store.get('arcBest',0));store.set('arcBest',best);
  if(this.lives<=0){sfx.lose();modal({title:'Run over',big:String(this.score),text:`You reached round ${this.round}. Best run: ${best} points.`,btns:[{t:'New run',p:1,f:()=>this.start()},{t:'Menu',f:()=>location.hash=''}]});return}
  this.nextKey=this.pick();
  modal({title:win?`Round ${this.round} cleared`:'Round failed',big:win?'+'+pts:'',text:`Score ${this.score} · ${this.lives} ${this.lives===1?'life':'lives'} left. Next up: ${games[this.nextKey].meta.title}.`,btns:[{t:'Next game',p:1,f:()=>this.next()},{t:'End run',f:()=>location.hash=''}]})}
};
function buildMenu(){$('#cards').innerHTML=`<article class="card wide"><a class="art" href="#arcade" aria-label="Start an arcade run"><canvas id="art_arcade"></canvas></a><div class="cb"><div class="row"><h2>Arcade run</h2><span class="lv" id="best_arcade" hidden></span></div><p>A random game every round, a little harder each time. Three lives, one running score. See how far you get.</p><p class="mix" id="arc_mix"></p><a class="play" href="#arcade">Start a run</a></div></article>`+
 Object.keys(games).map(k=>{const m=games[k].meta;return`<article class="card"><a class="art" href="#${k}" aria-label="Play ${m.title}"><canvas id="art_${k}"></canvas></a><div class="cb"><div class="row"><h2>${m.title}</h2><span class="lv" id="best_${k}" hidden></span><span class="lv" id="lv_${k}"></span></div><p>${m.blurb}</p><div class="acts"><a class="play" href="#${k}">Play</a><button class="arc" type="button" data-arc="${k}"></button></div></div></article>`}).join('');
 $('#cards').onclick=e=>{const b=e.target.closest('[data-arc]');if(!b)return;if(arcade.toggle(b.dataset.arc)){sfx.tap();renderMenu()}else toast('Keep at least one game in arcade runs')};
 arts.length=0;arts.push({id:'#art_arcade',wide:true,fn:(g,t,W)=>{const ks=arcade.pool(),n=ks.length,off=(t*14)%(320*n);for(let i=0;i*320-off<W;i++){g.save();g.translate(i*320-off,0);g.beginPath();g.rect(0,0,320,180);g.clip();games[ks[i%n]].art(g,t);g.restore();g.fillStyle='#2b1d3a';g.fillRect(i*320-off-2,0,4,180)}}});
 for(const k in games)arts.push({id:'#art_'+k,fn:(g,t)=>games[k].art(g,t)})}
/* board size: the player picks Small or Big on the menu. A game that supports Big registers with meta.big=true, asks AP.big() in begin()/setup(), and keeps its Big progress under AP.lvKey(key). Arcade runs are always Small. */
function wantBig(){return store.get('size','small')==='big'}
function big(){return !arcade.on&&wantBig()}
function lvKey(k){return k+(big()&&games[k]&&games[k].meta.big?'LevelBig':'Level')}
function renderMenu(){const wb=wantBig();for(const b of document.querySelectorAll('[data-size]'))b.setAttribute('aria-pressed',(b.dataset.size==='big')===wb);
 const sn=$('#size_note');if(sn){const nb=Object.keys(games).filter(k=>games[k].meta.big).length;sn.textContent=wb?(nb?`Big boards make longer levels and keep their own progress. ${nb} of ${Object.keys(games).length} games have them so far; the rest play at their usual size.`:'No game has a Big board yet, so everything plays at its usual size.'):''}
 for(const k in games){const e=$('#lv_'+k);if(e){e.hidden=!!games[k].meta.endless;/* endless games have no levels */const isB=wb&&games[k].meta.big;e.textContent=(isB?'Big · ':'')+'Level '+store.get(k+(isB?'LevelBig':'Level'),1)}const b=$('#best_'+k);if(b){const s=games[k].bestLine();b.textContent=s;b.hidden=!s}}
 const off=arcade.off(),tot=Object.keys(games).length,inN=arcade.pool().length;for(const b of document.querySelectorAll('[data-arc]')){const on=!off.includes(b.dataset.arc)||inN===tot;b.setAttribute('aria-pressed',on);b.textContent=on?'In arcade':'Not in arcade';b.setAttribute('aria-label',(on?'In arcade runs':'Left out of arcade runs')+': '+games[b.dataset.arc].meta.title+'. Tap to change.')}
 const mx=$('#arc_mix');if(mx)mx.textContent=inN===tot?`All ${tot} games are in the mix. Use the "In arcade" button on a game to leave it out.`:`${inN} of ${tot} games in the mix.`;
 const ab=store.get('arcBest',0),e=$('#best_arcade');e.textContent='Best run '+ab;e.hidden=!ab}
/* a game must sit at the very top of the page: on iPhone a scroll offset left over from the menu (or a drag on the stage) slides the whole fixed stage off screen */
let menuY=0;const pin=()=>{if(!$('#stage').hidden&&(window.scrollY||document.documentElement.scrollTop))window.scrollTo(0,0)};
function stageOn(on){const r=document.documentElement;if(on){if(!$('#menu').hidden)menuY=window.scrollY||0;$('#menu').hidden=true;$('#stage').hidden=false;r.classList.add('ingame');window.scrollTo(0,0)}
 else{$('#stage').hidden=true;$('#menu').hidden=false;r.classList.remove('ingame')}}
addEventListener('scroll',pin,{passive:true});$('#stage').addEventListener('touchmove',e=>{if(e.cancelable)e.preventDefault()},{passive:false});
/* trackpads and mouse wheels: no page scroll or elastic bounce behind a game (ctrl+wheel still zooms) */
$('#stage').addEventListener('wheel',e=>{if(e.cancelable&&!e.ctrlKey)e.preventDefault()},{passive:false});
function route(){const h=location.hash.slice(1),G=games[h];arcade.on=false;$('#restart').hidden=h==='arcade';frame.classList.remove('adon');
 if(h==='ads'&&window.AP.adReel){stageOn(true);fit();dock(null);closeModal();scene=null;window.AP.adReel()}
 else if(h==='arcade'){stageOn(true);arcade.start()}
 else if(G){stageOn(true);fit();dock(null);scene=G;G.begin()}
 else{const was=!$('#stage').hidden;scene=null;closeModal();stageOn(false);renderMenu();if(was)window.scrollTo(0,menuY)}}
/* register(key, Game, {title, blurb}); the game gets its own menu card and joins the arcade pool */
function register(key,G,meta){G.meta=meta;games[key]=G}
function boot(){/* installed app: ask the browser to keep saved progress rather than clear it when storage runs short */
 try{if((matchMedia('(display-mode: standalone)').matches||navigator.standalone)&&navigator.storage&&navigator.storage.persist)navigator.storage.persist().catch(()=>{})}catch(e){}
 buildMenu();for(const b of document.querySelectorAll('[data-size]'))b.onclick=()=>{store.set('size',b.dataset.size);sfx.tap();renderMenu()};addEventListener('hashchange',route);route();requestAnimationFrame(loop)}
return{games,arcade,big,lvKey,getScene:()=>scene,setScene:s=>{scene=s},$,LW,LH,TAU,COL,rnd,rand,clamp,lerp,smooth,shuffle,store,shade,rr,dot,ell,label,sprite,blit,sfx,FX,toast,modal,closeModal,hud,setSub,setPill,dock,dockSet,register,boot};
})();
