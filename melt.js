'use strict';
/* BIG THAW: walk a frozen village with a heat sprayer, melt the ice and free the people sealed inside before the cold takes them. */
(()=>{
const{$,LW,LH,TAU,COL,rnd,rand,clamp,lerp,smooth,shuffle,store,shade,rr,dot,ell,label,sprite,blit,sfx,FX,toast,modal,hud,setSub,setPill,dock}=AP;
const K=.78,CY=450;                /* ground foreshortening, and the screen row the camera keeps the player near */
const RANGE=92,SPEED=138,BURN=4,BURNP=8,TANK=100; /* people thaw twice as fast as they used to and burn fuel at twice the rate, so a rescue costs the same */
const BSL=[1.25,.016],TANKB=[160];
const isBig=()=>!!(AP.big&&AP.big()),lvKey=()=>AP.lvKey?AP.lvKey('melt'):'meltLevel';
const SLK=[1.75,.1,.028,1],FUL=[2.3,.12,.02,1.3];
const PRI={person:0,fuel:1,stove:2,hut:3};
const DIM={person:{w:36,d:28,h:62},fuel:{w:54,d:42,h:44},stove:{w:54,d:44,h:66},hut:{w:92,d:66,h:80}};
const COATS=[['#e8455c','#ffd23f'],['#3f8cff','#ff8fb5'],['#34c27a','#ff7f50'],['#a55eea','#6fe3ff'],['#ffb21c','#2e86ff'],['#ff6fb5','#8fdc8a']];

/* ---- sound: a hiss for the sprayer (the shared engine only has tones). It re-arms every frame and fades by itself. ---- */
let HA=null,HG=null;
function hiss(on){
 if(!on||store.get('mute',false)){if(HG)try{HG.gain.cancelScheduledValues(HA.currentTime);HG.gain.setTargetAtTime(0,HA.currentTime,.04)}catch(e){}return}
 try{
  if(!HA){HA=new(window.AudioContext||window.webkitAudioContext)();const n=HA.sampleRate,buf=HA.createBuffer(1,n,n),d=buf.getChannelData(0);for(let i=0;i<n;i++)d[i]=Math.random()*2-1;
   const s=HA.createBufferSource();s.buffer=buf;s.loop=true;const f=HA.createBiquadFilter();f.type='bandpass';f.frequency.value=1400;f.Q.value=.5;HG=HA.createGain();HG.gain.value=0;s.connect(f).connect(HG).connect(HA.destination);s.start()}
  if(HA.state==='suspended')HA.resume();
  const t=HA.currentTime;HG.gain.cancelScheduledValues(t);HG.gain.setTargetAtTime(.05,t,.03);HG.gain.setTargetAtTime(0,t+.14,.06)}catch(e){}}

/* ---- art ---- */
function shadow(g,rx,ry=rx*.42){g.fillStyle='rgba(50,85,140,.24)';ell(g,rx*.22,2,rx,ry)}
function person(g,c,hat,happy){
 g.fillStyle='#3b2a22';rr(g,-6.5,-5,5.8,5,2);g.fill();rr(g,.8,-5,5.8,5,2);g.fill();
 g.fillStyle='#39456b';g.fillRect(-5.6,-11,4.6,7);g.fillRect(1,-11,4.6,7);
 const cg=g.createLinearGradient(-9,0,9,0);cg.addColorStop(0,shade(c,-.2));cg.addColorStop(.35,shade(c,.2));cg.addColorStop(1,shade(c,-.3));
 g.fillStyle=cg;rr(g,-8.6,-26,17.2,17.5,6);g.fill();
 g.strokeStyle=shade(c,-.12);g.lineWidth=4.6;g.lineCap='round';g.beginPath();
 if(happy){g.moveTo(-7.5,-22);g.lineTo(-12.5,-31);g.moveTo(7.5,-22);g.lineTo(12.5,-31)}else{g.moveTo(-8,-21.5);g.lineTo(2.5,-15.5);g.moveTo(8,-21.5);g.lineTo(-2.5,-14.5)}
 g.stroke();g.fillStyle='#fff4e0';
 if(happy){dot(g,-12.8,-32,2.7);dot(g,12.8,-32,2.7)}else{dot(g,3,-15.2,2.6);dot(g,-3,-14.2,2.6)}
 g.fillStyle=hat;rr(g,-7.2,-28,14.4,4.6,2.2);g.fill();
 const hg=g.createRadialGradient(-2,-35,1,0,-33,8);hg.addColorStop(0,'#ffe2c2');hg.addColorStop(1,'#eebb8c');g.fillStyle=hg;dot(g,0,-33,7.6);
 g.fillStyle=hat;g.beginPath();g.arc(0,-34.5,7.9,Math.PI,TAU);g.closePath();g.fill();
 g.fillStyle='#fff';rr(g,-8.6,-36.2,17.2,3.6,1.8);g.fill();dot(g,0,-43.2,2.7);
 g.fillStyle='rgba(255,120,120,.5)';dot(g,-4.6,-30.2,1.6);dot(g,4.6,-30.2,1.6);
 g.fillStyle=g.strokeStyle='#2a1a10';g.lineWidth=1.1;
 if(happy){dot(g,-2.9,-32,1.15);dot(g,2.9,-32,1.15);g.beginPath();g.arc(0,-30.2,2.6,.25,Math.PI-.25);g.stroke()}
 else{g.beginPath();g.moveTo(-4.2,-32);g.lineTo(-1.6,-31.6);g.moveTo(4.2,-32);g.lineTo(1.6,-31.6);g.stroke();dot(g,0,-28.8,1.1)}
}
function hutArt(g,lit){
 const wg=g.createLinearGradient(0,-30,0,8);wg.addColorStop(0,'#b97a48');wg.addColorStop(1,'#8f5730');g.fillStyle=wg;rr(g,-29,-28,58,38,3);g.fill();
 g.strokeStyle='rgba(70,35,10,.35)';g.lineWidth=1.2;g.beginPath();for(let y=-21;y<8;y+=7){g.moveTo(-29,y);g.lineTo(29,y)}g.stroke();
 g.fillStyle='#6b4226';for(const x of[-29,25])for(let y=-26;y<8;y+=7)rr(g,x,y,4,5,1.5),g.fill();
 g.fillStyle='#5a3520';rr(g,-22,-16,14,26,2);g.fill();g.fillStyle='#7a4a2a';rr(g,-20,-14,10,22,1.5);g.fill();g.fillStyle='#ffd23f';dot(g,-12.5,-3,1.3);
 g.fillStyle='#4a2d18';rr(g,1,-17,21,17,2);g.fill();
 if(lit){const lg=g.createLinearGradient(0,-16,0,-1);lg.addColorStop(0,'#fff1a8');lg.addColorStop(1,'#ffb02e');g.fillStyle=lg}else g.fillStyle='#7d9fc2';
 g.fillRect(3,-15,17,13);g.fillStyle='#4a2d18';g.fillRect(10.6,-15,1.8,13);g.fillRect(3,-9.3,17,1.8);
 /* chimney, roof, snow */
 g.fillStyle='#7b6a62';g.fillRect(14,-62,10,20);g.fillStyle='#5f514b';g.fillRect(20,-62,4,20);g.fillStyle='#fff';rr(g,12.5,-65,13,5,2.5);g.fill();
 const rg=g.createLinearGradient(0,-56,0,-24);rg.addColorStop(0,'#d9584a');rg.addColorStop(1,'#a83a33');g.fillStyle=rg;
 g.beginPath();g.moveTo(-36,-24);g.lineTo(-26,-54);g.lineTo(26,-54);g.lineTo(36,-24);g.closePath();g.fill();
 g.strokeStyle='rgba(60,10,10,.25)';g.lineWidth=1;g.beginPath();for(let y=-46;y<-26;y+=8){const k=(y+54)/30*10;g.moveTo(-26-k,y);g.lineTo(26+k,y)}g.stroke();
 g.fillStyle='#fff';g.beginPath();g.moveTo(-28.5,-46);g.lineTo(-25,-57);g.quadraticCurveTo(0,-62,25,-57);g.lineTo(28.5,-46);
 for(let i=0;i<6;i++){const x=28.5-i*9.5;g.quadraticCurveTo(x-2.4,-40-(i%2)*3,x-4.75,-45.5);g.quadraticCurveTo(x-7.1,-48,x-9.5,-46)}g.closePath();g.fill();
 g.fillStyle='rgba(150,195,235,.4)';ell(g,6,-52,14,2.4);
 if(lit){g.fillStyle='rgba(255,190,80,.28)';g.beginPath();g.moveTo(3,-2);g.lineTo(20,-2);g.lineTo(27,10);g.lineTo(-3,10);g.closePath();g.fill()}
}
function stoveArt(g,lit){
 g.fillStyle='#3a3f4c';ell(g,0,0,19,9);
 const bg=g.createLinearGradient(-16,0,16,0);bg.addColorStop(0,'#3d4250');bg.addColorStop(.3,'#7c8496');bg.addColorStop(1,'#2c303b');g.fillStyle=bg;ell(g,0,-2,16,7.5);g.fillRect(-16,-34,32,32);
 g.fillStyle='#8f97a8';ell(g,0,-34,16,7.5);g.fillStyle='#565d6d';ell(g,0,-34.5,11,5);
 g.fillStyle='#2a2e38';g.fillRect(-16,-27,32,3);g.fillRect(-16,-9,32,3);g.fillStyle='#b6bdcc';for(const x of[-13,-6.5,0,6.5,13])dot(g,x,-25.5+Math.abs(x)*.02,1),dot(g,x,-7.5,1);
 g.fillStyle='#1d2028';rr(g,-8,-22,16,12,3);g.fill();
 if(lit){const fg=g.createLinearGradient(0,-21,0,-11);fg.addColorStop(0,'#fff1a8');fg.addColorStop(1,'#ff6a1f');g.fillStyle=fg}else g.fillStyle='#39404e';
 rr(g,-6.5,-20.5,13,9,2);g.fill();g.fillStyle='#1d2028';for(const x of[-2.6,1.4])g.fillRect(x,-20.5,1.3,9);
 const pg=g.createLinearGradient(-5,0,5,0);pg.addColorStop(0,'#4a5060');pg.addColorStop(.4,'#9aa2b3');pg.addColorStop(1,'#343946');g.fillStyle=pg;g.fillRect(-5,-58,10,24);g.fillStyle='#2a2e38';g.fillRect(-6.5,-60,13,4);g.fillRect(-6,-45,12,2.5);
}
function logEnd(g,x,y,r){g.fillStyle='#8a5a30';dot(g,x,y,r);g.fillStyle='#e9c189';dot(g,x,y,r-1.3);g.strokeStyle='#c59556';g.lineWidth=.8;g.beginPath();g.arc(x,y,r*.5,0,TAU);g.stroke();g.fillStyle='#b98244';dot(g,x,y,.9)}
function fuelArt(g){
 for(const[x,y]of[[-13,-6],[-2,-6],[9,-6],[-7.5,-15.5],[3.5,-15.5],[-2,-25]]){g.fillStyle='#6f4423';rr(g,x-5.6,y-5.6,16,11.2,5.6);g.fill();g.fillStyle='rgba(255,255,255,.12)';g.fillRect(x,y-5,9,2);logEnd(g,x,y,5.6)}
 const cg=g.createLinearGradient(12,0,26,0);cg.addColorStop(0,'#ff6a4d');cg.addColorStop(1,'#c2301f');g.fillStyle=cg;rr(g,12,-20,14,20,3);g.fill();g.fillStyle='#8f1f14';rr(g,15,-24,6,5,1.5);g.fill();g.fillStyle='#ffd23f';rr(g,22,-23.5,3.5,3.5,1);g.fill();
 g.strokeStyle='rgba(120,20,10,.5)';g.lineWidth=1.3;g.beginPath();g.moveTo(14.5,-16);g.lineTo(23.5,-4);g.moveTo(23.5,-16);g.lineTo(14.5,-4);g.stroke();
}
function logsArt(g){shadow(g,13,5);for(const[x,y]of[[-7,-4],[3,-4],[-2,-12]]){g.fillStyle='#6f4423';rr(g,x-5,y-5,15,10,5);g.fill();logEnd(g,x,y,5)}g.strokeStyle='#ffd23f';g.lineWidth=1.6;g.beginPath();g.moveTo(6,-16);g.lineTo(6,1);g.stroke()}
function treeArt(g,s){shadow(g,15*s,6*s);g.fillStyle='#6b4226';g.fillRect(-3*s,-12*s,6*s,13*s);
 for(let i=0;i<3;i++){const y=-10*s-i*15*s,w=(21-i*5)*s,h=24*s;const gr=g.createLinearGradient(-w,0,w,0);gr.addColorStop(0,'#1f7a55');gr.addColorStop(.4,'#39a873');gr.addColorStop(1,'#165a40');g.fillStyle=gr;g.beginPath();g.moveTo(-w,y);g.lineTo(0,y-h);g.lineTo(w,y);g.quadraticCurveTo(0,y+5*s,-w,y);g.fill();
  g.fillStyle='#fff';g.beginPath();g.moveTo(0,y-h);g.lineTo(-w*.55,y-h*.42);g.quadraticCurveTo(-w*.3,y-h*.3,-w*.12,y-h*.46);g.quadraticCurveTo(w*.1,y-h*.28,w*.3,y-h*.48);g.quadraticCurveTo(w*.45,y-h*.36,w*.52,y-h*.45);g.closePath();g.fill()}}
function rockArt(g){shadow(g,16,6);const gr=g.createLinearGradient(-14,0,14,0);gr.addColorStop(0,'#8d98ab');gr.addColorStop(.4,'#b9c3d3');gr.addColorStop(1,'#6b7588');g.fillStyle=gr;g.beginPath();g.moveTo(-15,1);g.lineTo(-11,-13);g.lineTo(-2,-19);g.lineTo(9,-15);g.lineTo(15,-3);g.lineTo(12,3);g.closePath();g.fill();
 g.fillStyle='#fff';g.beginPath();g.moveTo(-11.5,-12);g.lineTo(-2,-19.5);g.lineTo(9.5,-15);g.quadraticCurveTo(5,-10,0,-13);g.quadraticCurveTo(-5,-9,-11.5,-12);g.fill()}
function fireArt(g){shadow(g,15,6);g.fillStyle='#8a93a5';for(let i=0;i<8;i++){const a=i/8*TAU;dot(g,Math.cos(a)*13,Math.sin(a)*13*K-1,3.4)}for(const a of[-.5,.5,1.57]){g.save();g.translate(0,-3);g.rotate(a);g.fillStyle='#6f4423';rr(g,-11,-2.6,22,5.2,2.6);g.fill();g.restore()}}

const S={
 folk:COATS.map(c=>({cold:sprite(34,54,17,48,g=>person(g,c[0],c[1],false)),happy:sprite(34,54,17,48,g=>{shadow(g,9,4);person(g,c[0],c[1],true)})})),
 hut:sprite(84,84,42,70,g=>hutArt(g,false)),hutLit:sprite(84,84,42,70,g=>hutArt(g,true)),
 stove:sprite(46,76,23,64,g=>stoveArt(g,false)),stoveLit:sprite(46,76,23,64,g=>stoveArt(g,true)),
 fuel:sprite(60,46,30,34,fuelArt),logs:sprite(40,34,20,24,logsArt),
 tree:[.85,1.05,1.25].map(s=>sprite(60*s,80*s,30*s,70*s,g=>treeArt(g,s))),rock:sprite(44,36,22,26,rockArt),fire:sprite(40,28,20,16,fireArt)
};
function flame(g,x,y,s,t,k=0){for(let i=0;i<3;i++){const ph=t*9+i*2.1+k,w=(5.5-i*1.5)*s,h=(15-i*3.6)*s*(1+.2*Math.sin(ph));g.fillStyle=['#ff5a1f','#ffa826','#fff1a8'][i];g.beginPath();g.moveTo(x-w,y);g.quadraticCurveTo(x-w*1.1,y-h*.5,x+Math.sin(ph*.7)*2.4*s,y-h);g.quadraticCurveTo(x+w*1.1,y-h*.5,x+w,y);g.quadraticCurveTo(x,y+w*.7,x-w,y);g.fill()}}

/* ice: a faceted block drawn in two passes so whatever is sealed inside sits between its back and its glassy front */
function mkIce(k){const D=DIM[k],sp=[],cr=[];
 for(let i=0,n=k==='person'?3:5;i<n;i++)sp.push({x:(i+.5)/n-.5+rand(-.06,.06),w:rand(.08,.14),h:rand(8,18),o:rand(-.04,.04)});
 for(let i=0;i<4;i++){let u=rand(-.75,.75),v=i%2?rand(.02,.2):rand(.75,.98);const pts=[[u,v]],dv=i%2?1:-1;for(let j=0;j<4;j++){u=clamp(u+rand(-.3,.3),-.92,.92);v=clamp(v+dv*rand(.1,.22),.03,.97);pts.push([u,v])}
  const br=pts[2],bx=clamp(br[0]+rand(-.35,.35),-.9,.9);cr.push({pts,br:[[br[0],br[1]],[bx,clamp(br[1]+rand(-.15,.15),.05,.95)]]})}
 return{k,w:D.w,d:D.d,h:D.h,sp,cr}}
function iceDims(b,fr){return{w:b.w*(.8+.2*fr),h:b.h*(.26+.74*fr),dk:b.d*K/2*(.84+.16*fr)}}
function iceBack(g,b,fr,lost){const{w,h,dk}=iceDims(b,fr);
 g.fillStyle=lost?'#9db7d6':'#d6f4ff';for(const s of b.sp){const x=s.x*w,sh=s.h*(lost?1:fr*fr);g.beginPath();g.moveTo(x-s.w*w,-h-dk+3);g.lineTo(x+s.o*w,-h-dk-sh);g.lineTo(x+s.w*w,-h-dk+3);g.closePath();g.fill()}
 const tg=g.createLinearGradient(0,-h-dk,0,-h+dk);tg.addColorStop(0,lost?'#c9d9ea':'#f6fdff');tg.addColorStop(1,lost?'#9db7d6':'#b4e6ff');g.fillStyle=tg;rr(g,-w/2,-h-dk,w,2*dk,5);g.fill();g.strokeStyle=lost?'#7f9cbf':'rgba(90,175,235,.75)';g.lineWidth=1.2;g.stroke()}
function iceFront(g,b,fr,lost,ncr){const{w,h,dk}=iceDims(b,fr),y0=-h+dk,a=lost?.97:(b.thick?.68:.5)+.16*fr,rad=5+(1-fr)*7;
 const fg=g.createLinearGradient(0,y0,0,dk);
 if(lost){fg.addColorStop(0,'#a9c2de');fg.addColorStop(1,'#5f82ad')}else{fg.addColorStop(0,`rgba(176,236,255,${a})`);fg.addColorStop(1,`rgba(64,160,236,${a+.12})`)}
 g.fillStyle=fg;g.beginPath();g.moveTo(-w/2,y0);g.lineTo(w/2,y0);g.lineTo(w/2,dk-rad);g.quadraticCurveTo(w/2,dk,w/2-rad,dk);g.lineTo(-w/2+rad,dk);g.quadraticCurveTo(-w/2,dk,-w/2,dk-rad);g.closePath();g.fill();
 g.strokeStyle=lost?'#4a6a92':'rgba(30,115,205,.6)';g.lineWidth=1.6;g.stroke();
 g.save();g.clip();
 g.fillStyle='rgba(255,255,255,.2)';g.beginPath();g.moveTo(-w/2,y0);g.lineTo(-w*.3,y0);g.lineTo(-w*.36,dk);g.lineTo(-w/2,dk);g.fill();
 g.fillStyle='rgba(20,90,180,.2)';g.beginPath();g.moveTo(w*.28,y0);g.lineTo(w/2,y0);g.lineTo(w/2,dk);g.lineTo(w*.34,dk);g.fill();
 g.fillStyle='rgba(255,255,255,.36)';g.beginPath();g.moveTo(-w*.16,y0);g.lineTo(-w*.02,y0);g.lineTo(-w*.26,dk);g.lineTo(-w*.4,dk);g.fill();
 g.fillStyle='rgba(255,255,255,.2)';g.beginPath();g.moveTo(w*.06,y0);g.lineTo(w*.11,y0);g.lineTo(-w*.13,dk);g.lineTo(-w*.18,dk);g.fill();
 g.lineCap=g.lineJoin='round';
 for(let i=0;i<ncr;i++){const c=b.cr[i],P=q=>[q[0]*w/2,y0+q[1]*h];
  for(const[col,lw,ox]of[['rgba(20,80,150,.35)',2.4,1],['rgba(255,255,255,.95)',1.3,0]]){g.strokeStyle=col;g.lineWidth=lw;g.beginPath();c.pts.forEach((q,j)=>{const[x,y]=P(q);j?g.lineTo(x+ox,y+ox):g.moveTo(x+ox,y+ox)});const[a0,a1]=c.br.map(P);g.moveTo(a0[0]+ox,a0[1]+ox);g.lineTo(a1[0]+ox,a1[1]+ox);g.stroke()}}
 g.restore();
 g.strokeStyle=lost?'#dbe7f3':'rgba(255,255,255,.9)';g.lineWidth=1.6;g.beginPath();g.moveTo(-w/2+1,y0);g.lineTo(w/2-1,y0);g.stroke();
 if(lost){g.fillStyle='#fff';ell(g,0,-h-1,w*.46,dk*.8);ell(g,-w*.2,-h+2,w*.2,dk*.5)}}
function puddle(g,p,pass){const R=p.R;if(R<2)return;const y=p.y*K;
 if(pass===0){g.fillStyle='#2fb9ea';for(const q of p.bl)ell(g,p.x+Math.cos(q.a)*q.d*R,y+Math.sin(q.a)*q.d*R*K,q.s*R+2.5,(q.s*R+2.5)*K)}
 else if(pass===1){g.fillStyle='#58dcfa';for(const q of p.bl)ell(g,p.x+Math.cos(q.a)*q.d*R,y+Math.sin(q.a)*q.d*R*K,q.s*R,q.s*R*K)}
 else{g.fillStyle='rgba(190,250,255,.6)';for(const q of p.bl)ell(g,p.x+Math.cos(q.a)*q.d*R-q.s*R*.2,y+Math.sin(q.a)*q.d*R*K-q.s*R*.18,q.s*R*.5,q.s*R*.26);
  g.fillStyle='#fff';for(const q of p.bl)ell(g,p.x+Math.cos(q.a)*q.d*R+q.s*R*.3,y+Math.sin(q.a)*q.d*R*K+q.s*R*.12,q.s*R*.12,q.s*R*.05)}}
function mkPud(x,y){const bl=[{a:0,d:0,s:1}];for(let i=0;i<5;i++)bl.push({a:rand(0,TAU),d:rand(.5,.95),s:rand(.4,.7)});return{x,y,R:0,bl}}
function warmGround(g,x,y,R,t,pass){if(R<3)return;const sy=y*K;
 if(pass===0){g.fillStyle='#c9e6f6';ell(g,x,sy,R+7,(R+7)*K);g.fillStyle='#fff';for(let i=0;i<16;i++){const a=i/16*TAU+x;dot(g,x+Math.cos(a)*(R+5),sy+Math.sin(a)*(R+5)*K,4+(i*7%5))}}
 else{const gr=g.createRadialGradient(x,sy,R*.1,x,sy,R);gr.addColorStop(0,'#d9955f');gr.addColorStop(.7,'#c07f52');gr.addColorStop(1,'#a56a45');g.fillStyle=gr;ell(g,x,sy,R,R*K);
  g.fillStyle='rgba(110,65,35,.28)';for(let i=0;i<9;i++){const a=i*2.4+x,d=R*(.25+(i*37%60)/100);ell(g,x+Math.cos(a)*d,sy+Math.sin(a)*d*K,3.2,1.6)}
  g.fillStyle=`rgba(255,170,70,${.14+.05*Math.sin(t*3+x)})`;ell(g,x,sy,R*.62,R*.62*K)}}
function drawPlayer(g,x,sy,face,aim,ph,moving,t){
 g.save();g.translate(x,sy);shadow(g,11,5);
 const sw=moving?Math.sin(ph):0,bob=moving?Math.abs(Math.cos(ph))*1.8:Math.sin(t*3)*.4;
 g.fillStyle='#33241d';rr(g,-6.8,-5-Math.max(0,sw)*3,6,5,2);g.fill();rr(g,.8,-5-Math.max(0,-sw)*3,6,5,2);g.fill();
 g.fillStyle='#2f3a5c';g.fillRect(-5.8,-11,4.8,7);g.fillRect(1,-11,4.8,7);
 g.translate(0,-bob);
 const tx=-face*8.5,tk=g.createLinearGradient(tx-5,0,tx+5,0);tk.addColorStop(0,'#ff7a5c');tk.addColorStop(1,'#b82a1c');g.fillStyle=tk;rr(g,tx-5,-30,10,18,4);g.fill();g.fillStyle='#8f97a8';rr(g,tx-2.5,-33,5,4,1.5);g.fill();g.fillStyle='rgba(255,255,255,.35)';g.fillRect(tx-3.4,-27,1.6,11);
 const cg=g.createLinearGradient(-9,0,9,0);cg.addColorStop(0,'#e67510');cg.addColorStop(.35,'#ffb347');cg.addColorStop(1,'#c95f08');g.fillStyle=cg;rr(g,-8.8,-27,17.6,18.5,6);g.fill();
 g.fillStyle='#fff1a8';g.fillRect(-8.8,-15.5,17.6,2.6);g.fillStyle='#8a4a08';g.fillRect(-.8,-25,1.6,9);
 g.fillStyle='#fff6e4';dot(g,0,-34,9.2);g.fillStyle='#f6cfa6';dot(g,face*1.2,-33.6,6.6);
 g.fillStyle='#f08a1c';g.beginPath();g.arc(0,-35,9,Math.PI*1.03,TAU*.985);g.closePath();g.fill();
 g.fillStyle='#22304d';rr(g,face*1.4-6.2,-36.6,12.4,5,2.4);g.fill();g.fillStyle='#6fe3ff';rr(g,face*1.4-5,-35.6,4.2,2.6,1.2);g.fill();rr(g,face*1.4+.8,-35.6,4.2,2.6,1.2);g.fill();
 g.fillStyle='#2a1a10';dot(g,face*1.6,-29.6,.9);
 /* hose, arm and nozzle */
 const a=aim==null?(face>0?.25:Math.PI-.25):aim,sx=face*3,s0=-20,nx=sx+Math.cos(a)*17,ny=s0+Math.sin(a)*17;
 g.lineCap='round';g.strokeStyle='#2b2f3a';g.lineWidth=1.8;g.beginPath();g.moveTo(tx,-14);g.quadraticCurveTo(tx*.3,-6,sx+Math.cos(a)*6,s0+Math.sin(a)*6);g.stroke();
 g.strokeStyle='#d96a0c';g.lineWidth=4.8;g.beginPath();g.moveTo(sx-face*3,s0-1);g.lineTo(sx+Math.cos(a)*7,s0+Math.sin(a)*7);g.stroke();
 g.strokeStyle='#6d7686';g.lineWidth=4;g.beginPath();g.moveTo(sx+Math.cos(a)*6,s0+Math.sin(a)*6);g.lineTo(nx,ny);g.stroke();
 g.strokeStyle='#2b2f3a';g.lineWidth=5.4;g.beginPath();g.moveTo(sx+Math.cos(a)*14,s0+Math.sin(a)*14);g.lineTo(nx,ny);g.stroke();
 g.fillStyle='#fff4e0';dot(g,sx+Math.cos(a)*7,s0+Math.sin(a)*7,2.7);
 g.restore()}

const Melt={
 bestLine(){const s=store.get(isBig()?'meltStarsBig':'meltStars',0);return s?`Best ${'★'.repeat(s)}${'☆'.repeat(3-s)}`:''},
  /* arcade rounds climb the same curve one and a half levels at a time and stop at level 14, with a smaller crowd so rounds stay short */
 begin(arc){this.arc=arc||null;this.level=arc?Math.min(14,Math.round(1+(arc.level-1)*1.5)):store.get(lvKey(),1);this.setup()},
 /* every difficulty dial in one place; each moves a little per level so no two neighbours differ by much */
 curve(L,A,B){const l=Math.min(L,20)+Math.max(0,L-20)*.15,M=Math.min(A?8:12,5+Math.floor(l*.4));
  const C=this.curveS(L,A,l,M);if(!B)return C;
  /* Big: a village about twice the area with a bit over twice of everything in it; the per-level dials are the Small ones */
  const MB=Math.round(M*2.2);return Object.assign(C,{M:MB,allow:C.allow+2,thick:Math.min(Math.floor(MB/2),C.thick*2),swaps:C.swaps*2,nS:C.nS*2,nH:C.nH*2,deep:C.deep*2,WW:1100,WH:Math.round(C.WH*1.45),slack:C.slack*(BSL[0]-BSL[1]*l),cols:6})},
 curveS(L,A,l,M){
  return{M,WW:760,cols:4,allow:L<=2?2:1,                       /* people sealed in, and how many you may lose */
   slack:Math.max(SLK[3],SLK[0]-SLK[1]*Math.min(l,6)-SLK[2]*Math.max(0,l-6)),base:Math.max(8,17-Math.min(l,6)-.2*Math.max(0,l-6)), /* countdown = base + route time x slack */
   hp:2.2+l*.045,thick:L<5?0:Math.min(5,Math.floor(M/2),Math.floor((l-1)/3)), /* ice thickness; double-thick pillars from level 5 */
   swaps:Math.min(4,Math.floor((l+1)/3)),reach:L<4?1:L<9?2:3,             /* countdowns shuffled out of walking order */
   nS:L>=6?2:1,nH:L<2?0:L<6?1:L<12?2:3,           /* furnaces and huts */
   fuel:Math.max(FUL[3],FUL[0]-FUL[1]*Math.min(l,6)-FUL[2]*Math.max(0,l-6)),         /* fuel on the map, as a multiple of what the people alone need */
   deep:L<7?0:Math.min(6,2+Math.floor((l-7)/3)),  /* deep-snow patches that slow you, from level 7 */
   WH:1150+Math.min(l,22)*(A?26:36)}},
 setup(){
  const L=this.level,A=!!this.arc,B=this.big=!A&&isBig();
  const C=this.curve(L,A,B),M=C.M,WH=this.WH=C.WH,WW=this.WW=C.WW,cols=C.cols;
  this.allow=C.allow;this.need=M-this.allow;
  const nF=1+Math.floor(M/4),nS=C.nS,nH=C.nH;
  Object.assign(this,{t:0,over:false,endT:0,endWin:false,joy:null,keys:{},banner:0,bannerTxt:'',intro:1.8,fuel:TANK,fuelPop:0,dry:false,saved:0,lost:0,lastTick:-1,
   blocks:[],people:[],puds:[],logs:[],decor:[],fol:[],trail:[],fl:[],steps:[],stepD:0,flAcc:0,stAcc:0,tg:null});
  this.fx=new FX();this.fxS=new FX();this.fuel=this.tank=B?TANKB[0]:TANK;
  const p=this.p={x:WW/2,y:WH-175,face:1,aim:null,ph:0,moving:false,vx:0,vy:0};this.cam={x:WW/2,y:clamp(p.y,436,WH-372)};
  this.camp={x:WW/2-66,y:WH-150,R:58};
  /* scatter everything over a jittered grid so nothing overlaps */
  const rows=Math.floor((WH-400)/175),cells=[];for(let r=0;r<rows;r++)for(let c=0;c<cols;c++)cells.push({c,r,x:125+c*170+rand(-36,36),y:150+r*175+rand(-42,42)});
  shuffle(cells);const take=f=>{const i=f?Math.max(0,cells.findIndex(f)):0;return cells.splice(i,1)[0]};
  const mk=(k,cell)=>{const b=Object.assign(mkIce(k),{x:cell.x,y:cell.y,st:'ice',pop:0,shake:0,heat:0,hx:0,R:0,warm:false});b.r=b.w*.46;
   b.max=b.hp=k==='person'?C.hp+rand(0,.5):k==='fuel'?3.4:k==='stove'?6.5:10.5+Math.min(L,20)*.2;b.pud=mkPud(b.x,b.y+4);this.puds.push(b.pud);this.blocks.push(b);return b};
  for(let i=0;i<nS;i++)mk('stove',take(q=>q.c>0&&q.c<cols-1&&q.r>0&&q.r<rows-1));
  for(let i=0;i<nH;i++)mk('hut',take());
  mk('fuel',take(q=>q.r>=rows-2));for(let i=1;i<nF;i++)mk('fuel',take());
  for(let i=0;i<M&&cells.length;i++){const b=mk('person',take());b.v=i%COATS.length;this.people.push(b)}
  for(const b of shuffle(this.people.slice()).slice(0,C.thick)){b.thick=true;b.max=b.hp=b.max*1.75;b.w*=1.28;b.h*=1.1;b.d*=1.25;b.r=b.w*.46}
  const need=this.people.reduce((a,b)=>a+b.max,0)*BURNP;let nL=clamp(Math.ceil((need*C.fuel-this.tank-45*nF)/22),1,B?22:9);
  while(nL-->0&&cells.length){const q=take();this.logs.push({x:q.x,y:q.y,bob:rand(0,6)})}
  this.deep=[];for(let i=0,tr=0;i<C.deep&&tr<60;tr++){const d={x:rand(120,WW-120),y:rand(140,WH-330),rx:rand(62,96),ry:rand(46,70),sd:rand(0,9)};
   if(this.deep.some(o=>Math.hypot(o.x-d.x,o.y-d.y)<150)||this.blocks.some(b=>Math.hypot(b.x-d.x,b.y-d.y)<d.rx*.55))continue;this.deep.push(d);i++}
  for(const q of cells){if(Math.random()<.75){const n=rnd(1,3);for(let i=0;i<n;i++)this.decor.push({k:'tree',v:rnd(0,2),x:q.x+rand(-34,34),y:q.y+rand(-30,30),r:9})}else this.decor.push({k:'rock',x:q.x,y:q.y,r:13})}
  for(let x=14;x<WW;x+=44){this.decor.push({k:'tree',v:rnd(0,2),x:x+rand(-8,8),y:rand(18,52),r:0});this.decor.push({k:'tree',v:rnd(0,2),x:x+rand(-8,8),y:WH-rand(8,40),r:0})}
  for(let y=70;y<WH-50;y+=50){this.decor.push({k:'tree',v:rnd(0,2),x:rand(6,34),y:y+rand(-8,8),r:0});this.decor.push({k:'tree',v:rnd(0,2),x:WW-rand(6,34),y:y+rand(-8,8),r:0})}
  this.drifts=[];for(let i=0;i<(B?150:70);i++)this.drifts.push({x:rand(0,WW),y:rand(0,WH),w:rand(40,110),h:rand(10,22),l:Math.random()<.5});
  this.flakes=[];for(let i=0;i<34;i++)this.flakes.push({x:rand(0,LW),y:rand(0,LH),s:rand(1,2.6),v:rand(22,55),ph:rand(0,6)});
  /* countdowns follow a sensible walking route with slack, then a couple get swapped so there are real choices */
  const left=this.people.slice(),order=[];let cx=p.x,cy=p.y,cum=0;
  while(left.length){let bi=0,bd=1e9;left.forEach((b,i)=>{const d=Math.hypot(b.x-cx,b.y-cy);if(d<bd){bd=d;bi=i}});const b=left.splice(bi,1)[0];cum+=bd/SPEED+b.max+1.6;b.tm=b.tm0=C.base+cum*C.slack+rand(0,6);cx=b.x;cy=b.y;order.push(b)}
  for(let n=0;n<C.swaps&&order.length>3;n++){const i=rnd(L<4?1:0,order.length-2),a=order[i],b=order[Math.min(order.length-1,i+rnd(1,C.reach))];[a.tm,b.tm]=[b.tm,a.tm];a.tm0=a.tm;b.tm0=b.tm}
  this.people=order;
  hud('Big Thaw',(B?'Big · ':'')+'Level '+L,this.pillTxt());dock(null);
  if(A)return;
  if(L===1)toast('Drag to walk. Heat sprays by itself.');else if(L===2)toast('Thaw a hut: +12s on every countdown');else if(L===5)toast('Big pillars are double-thick ice');else if(L===7)toast('Deep snow slows you down');
 },
 pillTxt(){return`Saved ${this.saved}/${this.need}`},
 key(k,on){const m={ArrowLeft:'l',a:'l',A:'l',ArrowRight:'r',d:'r',D:'r',ArrowUp:'u',w:'u',W:'u',ArrowDown:'d',s:'d',S:'d'}[k];if(!m)return false;this.keys[m]=on;return true},
 down(p){if(!this.over)this.joy={sx:p.x,sy:p.y,x:p.x,y:p.y}},
 move(p){if(this.joy){this.joy.x=p.x;this.joy.y=p.y}},
 up(){this.joy=null},
 warmAt(x,y){const c=this.camp;if(Math.hypot(x-c.x,y-c.y)<c.R)return true;for(const b of this.blocks)if(b.st==='free'&&b.R>0&&Math.hypot(x-b.x,y-b.y)<b.R)return true;return false},
 update(dt){
  const p=this.p,fx=this.fx;this.t+=dt;
  if(this.intro>0)this.intro-=dt;if(this.banner>0)this.banner-=dt;if(this.fuelPop>0)this.fuelPop-=dt*3;
  fx.update(dt);this.fxS.update(dt);
  for(const f of this.fl){f.t+=dt;f.x+=f.vx*dt;f.y+=f.vy*dt}this.fl=this.fl.filter(f=>f.t<f.life);
  for(const f of this.flakes){f.y+=f.v*dt;f.x+=Math.sin(this.t*1.3+f.ph)*10*dt-p.vx*dt*.25;if(f.y>LH+4){f.y=-4;f.x=rand(0,LW)}if(f.x<-4)f.x+=LW+8;if(f.x>LW+4)f.x-=LW+8}
  for(const b of this.blocks){if(b.pop>0)b.pop-=dt;if(b.shake>0)b.shake-=dt;if(b.heat>0)b.heat=Math.max(0,b.heat-dt*3);
   if(b.st==='free'){const R=b.k==='stove'?150:b.k==='hut'?56:0;if(b.R<R)b.R=Math.min(R,b.R+dt*(b.k==='stove'?110:60));
    if(b.k==='hut'&&Math.random()<dt*2.2)fx.add({k:'puff',x:b.x+19+rand(-2,2),y:b.y*K-66,vx:rand(4,14),vy:rand(-34,-20),size:rand(3,5),life:rand(.9,1.5),c:'rgba(235,240,248,.8)'})}}
  this.blocks=this.blocks.filter(b=>!(b.k==='fuel'&&b.st==='free'&&b.pop<=0));
  this.fol.forEach((f,i)=>{const q=this.trail[Math.min(this.trail.length-1,(i+1)*7)];if(f.pop>0)f.pop-=dt;else if(q){const k=Math.min(1,dt*10);f.x+=(q.x-f.x)*k;f.y+=(q.y-f.y)*k}});
  if(Math.random()<dt*5)fx.add({k:'puff',x:this.camp.x+rand(-3,3),y:this.camp.y*K-18,vx:rand(-6,6),vy:rand(-40,-24),size:rand(2.5,4),life:rand(.6,1),c:'rgba(120,120,130,.35)'});
  if(this.endT>0){this.endT-=dt;if(this.endT<=0){this.endWin?this.win():this.lose(this.why)}}
  const c=this.cam;
  if(this.over){p.moving=false;this.tg=null;p.aim=null;return}
  /* walk */
  let vx=0,vy=0,pw=1;const k=this.keys;if(k.l)vx--;if(k.r)vx++;if(k.u)vy--;if(k.d)vy++;let m=Math.hypot(vx,vy);
  if(this.joy){const j=this.joy;vx=j.x-j.sx;vy=j.y-j.sy;m=Math.hypot(vx,vy);pw=Math.min(1,m/30);if(m<4)m=0}
  p.deep=this.deep.some(d=>((p.x-d.x)/d.rx)**2+((p.y-d.y)/d.ry)**2<1);if(p.deep)pw*=.55;
  let tvx=0,tvy=0;if(m){tvx=vx/m*SPEED*pw;tvy=vy/m*SPEED*pw/K*.9}
  const q=Math.min(1,dt*14);p.vx+=(tvx-p.vx)*q;p.vy+=(tvy-p.vy)*q;const ox=p.x,oy=p.y;p.x+=p.vx*dt;p.y+=p.vy*dt;
  for(const b of this.blocks){if(b.st==='free'&&b.k==='fuel')continue;const dx=p.x-b.x,dy=p.y-b.y,d=Math.hypot(dx,dy)||1,R=b.r+9;if(d<R){p.x=b.x+dx/d*R;p.y=b.y+dy/d*R}}
  for(const o of this.decor){if(!o.r)continue;const dx=p.x-o.x,dy=p.y-o.y,d=Math.hypot(dx,dy)||1,R=o.r+8;if(d<R){p.x=o.x+dx/d*R;p.y=o.y+dy/d*R}}
  {const o=this.camp,dx=p.x-o.x,dy=p.y-o.y,d=Math.hypot(dx,dy)||1;if(d<22){p.x=o.x+dx/d*22;p.y=o.y+dy/d*22}}
  p.x=clamp(p.x,52,this.WW-52);p.y=clamp(p.y,84,this.WH-62);
  const mv=Math.hypot(p.x-ox,p.y-oy);p.moving=mv>dt*20;if(p.moving){p.ph+=mv*.085;if(Math.abs(p.vx)>20)p.face=p.vx>0?1:-1;
   this.stepD+=mv;if(this.stepD>13){this.stepD=0;this.side=-(this.side||1);const a=Math.atan2(p.vy,p.vx);this.steps.push({x:p.x-Math.sin(a)*4*this.side,y:p.y+Math.cos(a)*4*this.side,t:this.t,w:this.warmAt(p.x,p.y)});if(this.steps.length>70)this.steps.shift()}
   if(p.deep&&Math.random()<dt*14)fx.add({k:'puff',x:p.x+rand(-6,6),y:p.y*K+2,vx:rand(-20,20),vy:rand(-30,-8),size:rand(2,3.5),life:rand(.25,.45),c:'#fff'});
   const tr=this.trail;if(!tr.length||Math.hypot(tr[0].x-p.x,tr[0].y-p.y)>5){tr.unshift({x:p.x,y:p.y});if(tr.length>140)tr.pop()}}
  c.x+=(clamp(p.x,LW/2,this.WW-LW/2)-c.x)*Math.min(1,dt*8);c.y+=(clamp(p.y,436,this.WH-372)-c.y)*Math.min(1,dt*8);
  /* loose logs */
  for(const l of this.logs)if(Math.hypot(l.x-p.x,l.y-p.y)<24){l.gone=true;this.addFuel(22,l.x,l.y*K-20);sfx.pop(6)}
  this.logs=this.logs.filter(l=>!l.gone);
  /* spray the most important ice in reach: people first, then fuel, furnaces, huts */
  let tg=null,bs=1e9;
  if(this.fuel>0)for(const b of this.blocks){if(b.st!=='ice')continue;const d=Math.hypot(b.x-p.x,b.y-p.y)-b.r;if(d>RANGE)continue;const s=d+PRI[b.k]*1e3;if(s<bs){bs=s;tg=b}}
  this.tg=tg;const power=1+Math.min(.56,this.fol.length*.08);
  if(tg){
   const fr=tg.hp/tg.max,D=iceDims(tg,fr),dx=p.x-tg.x,dy=(p.y-tg.y)*K,dl=Math.hypot(dx,dy)||1,hx=tg.x+dx/dl*D.w*.34,hy=tg.y*K-D.h*.45+dy/dl*D.dk*.6;
   p.face=tg.x>=p.x?1:-1;const a=p.aim=Math.atan2(hy-(p.y*K-20),hx-(p.x+p.face*3)),nx=p.x+p.face*3+Math.cos(a)*18,ny=p.y*K-20+Math.sin(a)*18,dist=Math.hypot(hx-nx,hy-ny);
   this.fuel-=(tg.k==='person'?BURNP:BURN)*dt;tg.shake=.08;tg.heat=Math.min(1,tg.heat+dt*7);tg.hx=dx/dl;
   this.flAcc+=dt*95;while(this.flAcc>=1){this.flAcc--;const sp=rand(300,380),sd=rand(-.11,.11);this.fl.push({x:nx,y:ny,vx:Math.cos(a+sd)*sp,vy:Math.sin(a+sd)*sp,t:0,life:dist/sp*rand(.85,1.12),s:rand(.8,1.2)})}
   this.stAcc+=dt*26;while(this.stAcc>=1){this.stAcc--;
    fx.add({k:'puff',x:hx+rand(-8,8),y:hy+rand(-10,6),vx:rand(-16,16),vy:rand(-70,-30),size:rand(3.5,7),life:rand(.5,1),c:'rgba(255,255,255,.75)'});
    if(Math.random()<.6)fx.add({k:'puff',x:tg.x+rand(-D.w*.45,D.w*.45),y:tg.y*K-rand(0,D.h*.8),vx:rand(-8,8),vy:rand(10,30),g:340,size:rand(1.4,2.4),life:rand(.3,.5),c:'#7fe4ff'});
    if(Math.random()<.18)fx.add({k:'conf',x:hx,y:hy,vx:rand(-90,90),vy:rand(-150,-40),g:480,size:rand(2,4),life:rand(.4,.7),c:Math.random()<.5?'#fff':'#bfefff',rot:rand(0,TAU),vr:rand(-12,12)})}
   hiss(true);this.melt(tg,power*dt);
   if(this.fuel<=0){this.fuel=0;if(!this.dry){this.dry=true;fx.text(p.x,p.y*K-60,'Out of fuel!','#ff8a7a',19,1.2);sfx.nope()}}
  }else p.aim=null;
  /* warm ground melts ice on its own and holds the cold off */
  for(const b of this.blocks)if(b.st==='ice'){b.warm=this.warmAt(b.x,b.y);if(b.warm){if(Math.random()<dt*5)fx.add({k:'puff',x:b.x+rand(-b.w*.4,b.w*.4),y:b.y*K-rand(b.h*.3,b.h),vx:rand(-6,6),vy:rand(-34,-16),size:rand(2.5,4.5),life:rand(.6,1),c:'rgba(255,255,255,.6)'});this.melt(b,.32*dt)}}
  let urgent=1e9;
  for(const b of this.people)if(b.st==='ice'){if(!b.warm&&b!==tg)b.tm-=dt;urgent=Math.min(urgent,b.tm);
   if(b.tm<=0){b.st='lost';b.tm=0;this.lost++;sfx.lose();fx.ring(b.x,b.y*K-20,34,'#8fb1d6',.6);fx.text(b.x,b.y*K-b.h-22,'Frozen solid','#cfe3f7',17,1.4);
    if(this.lost>this.allow)this.finish(false,'cold')}}
  const s=Math.ceil(urgent);if(s!==this.lastTick){this.lastTick=s;if(s<=5&&s>0)sfx.tick()}
  if(this.over)return;
  const frozen=this.people.filter(b=>b.st==='ice');
  if(!frozen.length)this.finish(this.saved>=this.need,'cold');
  else if(this.fuel<=0&&!this.logs.length&&!this.blocks.some(b=>b.st==='ice'&&b.warm&&(b.k==='fuel'||b.k==='person')))this.finish(this.saved>=this.need,'fuel');
 },
 addFuel(n,x,y){this.fuel=Math.min(this.tank,this.fuel+n);this.fuelPop=1;this.dry=false;this.fx.text(x,y,'+'+n+' fuel','#ffd23f',17,1)},
 melt(b,amt){
  const f0=b.hp/b.max;b.hp-=amt;const f1=b.hp/b.max;b.pud.R=(b.w*.5+16)*Math.pow(1-clamp(f1,0,1),.6)*1.15;
  for(const th of[.78,.56,.34,.14])if(f0>th&&f1<=th){sfx.tick();b.shake=.2;this.fx.burst(b.x,b.y*K-b.h*f1*.5,['#fff','#bfefff','#7fd6f7'],5,110)}
  if(b.hp<=0)this.free(b)},
 free(b){
  const fx=this.fx,x=b.x,y=b.y*K;b.st='free';b.hp=0;b.pop=.6;
  fx.burst(x,y-b.h*.3,['#fff','#bfefff','#7fd6f7','#e6faff'],b.k==='hut'?30:18,210);fx.ring(x,y,b.w*.7,'#7fe4ff',K);fx.ring(x,y-b.h*.3,b.w*.45,'#fff');
  for(let i=0;i<12;i++)fx.add({k:'puff',x:x+rand(-b.w*.5,b.w*.5),y:y-rand(0,b.h*.7),vx:rand(-30,30),vy:rand(-80,-30),size:rand(6,11),life:rand(.6,1.1),c:'rgba(255,255,255,.8)'});
  if(b.k==='person'){this.saved++;this.fol.push({v:b.v,pop:.6,x:b.x,y:b.y});fx.text(x,y-70,this.saved>=this.need&&this.saved-1<this.need?'Target met!':'Saved!','#aef7b8',22,1.1);sfx.size();setPill(this.pillTxt());
   this.blocks.splice(this.blocks.indexOf(b),1)}
  else if(b.k==='fuel'){this.addFuel(45,x,y-50);sfx.go()}
  else if(b.k==='stove'){fx.text(x,y-84,'Furnace lit!','#ffd23f',22,1.3);sfx.whoosh();sfx.go();this.banner=1.3;this.bannerTxt='WARMTH!'}
  else{for(const q of this.people)if(q.st==='ice'){q.tm+=12;q.tm0=Math.max(q.tm0,q.tm)}fx.text(x,y-90,'Shelter! +12s for all','#ffd23f',19,1.5);sfx.go();this.banner=1.3;this.bannerTxt='+12 SECONDS'}
 },
 finish(win,why){if(this.over)return;this.over=true;this.joy=null;this.endT=1;this.endWin=win;this.why=why;hiss(false)},
 lose(why){
  if(this.arc){AP.arcade.end(false);return}sfx.lose();
  modal({title:why==='fuel'?'Tank ran dry':'Too cold, too long',text:why==='fuel'?`Out of fuel with ${this.saved} of the ${this.need} you needed thawed out. Logs and frozen fuel stacks top up the tank.`:`You saved ${this.saved}, but needed ${this.need}. Watch the rings over each pillar and go for the red ones first.`,btns:[{t:'Try again',p:1,f:()=>this.setup()},{t:'Menu',f:()=>location.hash=''}]})},
 win(){
  sfx.win();this.fxS.confetti();
  if(this.arc){AP.arcade.end(true,Math.min(200,70+this.saved*12+(this.lost?0:30)+Math.round(this.fuel/5)));return}
  const B=this.big,stars=B?(this.lost===0?3:this.lost*2<=this.allow?2:1):Math.max(1,3-this.lost),sk=B?'meltStarsBig':'meltStars';store.set(sk,Math.max(stars,store.get(sk,0)));this.level++;store.set(lvKey(),this.level);
  modal({title:this.lost?'Village thawed':'Everyone made it!',stars,text:this.lost?`${this.saved} saved, ${this.lost} lost to the cold.`:`All ${this.saved} thawed out with ${Math.round(this.fuel/this.tank*100)}% fuel left in the tank.`,btns:[{t:'Next level',p:1,f:()=>this.setup()},{t:'Menu',f:()=>location.hash=''}]})},
 drawBlock(g,b,t){
  const fr=clamp(b.hp/b.max,0,1),sy=b.y*K;g.save();g.translate(b.x+(b.shake>0&&b.st==='ice'?Math.sin(t*80)*.9:0),sy);
  if(b.st==='free'){const u=b.pop>0?b.pop/.6:0,pp=1+Math.sin(u*Math.PI)*.24;
   if(b.k==='fuel'){g.globalAlpha=clamp(u*1.6,0,1);g.translate(0,-(1-u)*26);g.scale(pp,pp);blit(g,S.fuel,0,0);g.restore();g.globalAlpha=1;return}
   g.scale(2-pp,pp);
   if(b.k==='hut'){shadow(g,36,13);blit(g,S.hutLit,0,10)}
   else{shadow(g,19,8);blit(g,S.stoveLit,0,2);flame(g,0,-58,.9,t,b.x);g.fillStyle=`rgba(255,200,90,${.25+.1*Math.sin(t*11)})`;dot(g,0,-14,11)}
   g.restore();return}
  const lost=b.st==='lost',f=lost?1:fr,D=iceDims(b,f);
  g.fillStyle='rgba(50,95,160,.2)';ell(g,D.w*.12,3,D.w*.6,D.dk*1.25);
  iceBack(g,b,f,lost);
  if(b.k==='person'){const sh=!lost&&b.tm<10?Math.sin(t*38)*.8:0;blit(g,S.folk[b.v].cold,sh,6)}
  else if(b.k==='hut')blit(g,S.hut,0,10);else if(b.k==='stove')blit(g,S.stove,0,4);else blit(g,S.fuel,0,6);
  iceFront(g,b,f,lost,lost?4:fr<.14?4:fr<.34?3:fr<.56?2:fr<.78?1:0);
  if(b.heat>0){const hx=b.hx*D.w*.34,hy=-D.h*.45,R=Math.max(14,D.h*.5),gr=g.createRadialGradient(hx,hy,1,hx,hy,R);gr.addColorStop(0,`rgba(255,225,140,${.75*b.heat})`);gr.addColorStop(.45,`rgba(255,140,50,${.4*b.heat})`);gr.addColorStop(1,'rgba(255,120,40,0)');g.fillStyle=gr;dot(g,hx,hy,R)}
  g.restore()},
 badge(g,b,t){ /* countdown ring over a frozen person */
  const fr=clamp(b.hp/b.max,0,1),D=iceDims(b,fr),x=b.x,y=b.y*K-Math.max(D.h,50)-D.dk-20,s=b.tm,red=s<=12,col=b.warm?'#ffa826':s>25?'#3ddc6a':red?'#ff4757':'#ffc312',pu=red&&!b.warm?1+.12*Math.sin(t*10):1;
  g.save();g.translate(x,y);g.scale(pu,pu);g.fillStyle='rgba(30,50,90,.25)';dot(g,0,2,13.5);g.fillStyle='#fff';dot(g,0,0,13.5);g.fillStyle='#22304d';dot(g,0,0,11);
  g.strokeStyle=col;g.lineWidth=4;g.lineCap='butt';g.beginPath();g.arc(0,0,11,-Math.PI/2,-Math.PI/2+TAU*clamp(s/b.tm0,0.02,1));g.stroke();
  if(b.warm)flame(g,0,5.5,.62,t,x);else label(g,Math.ceil(s),0,.5,12.5,'#fff','',0);
  g.fillStyle='#fff';g.beginPath();g.moveTo(-4,12.5);g.lineTo(4,12.5);g.lineTo(0,18);g.closePath();g.fill();g.restore()},
 draw(g){
  const p=this.p,c=this.cam,t=this.t,WW=this.WW,WH=this.WH;
  g.fillStyle='#e6f1fa';g.fillRect(0,0,LW,LH);
  g.save();g.translate(LW/2-c.x,CY-c.y*K);
  const x0=c.x-LW/2-4,x1=c.x+LW/2+4,y0=c.y*K-CY-4,y1=c.y*K+(LH-CY)+4,on=(x,sy,m=60)=>x>x0-m&&x<x1+m&&sy>y0-m&&sy<y1+m+40;
  for(const d of this.drifts){const sy=d.y*K;if(!on(d.x,sy,110))continue;g.fillStyle=d.l?'rgba(255,255,255,.75)':'rgba(190,214,236,.4)';ell(g,d.x,sy,d.w,d.h);if(!d.l){g.fillStyle='rgba(255,255,255,.7)';ell(g,d.x-4,sy-3,d.w*.9,d.h*.7)}}
  for(const d of this.deep){const sy=d.y*K;if(!on(d.x,sy,120))continue;const ry=d.ry*K;
   g.fillStyle='#b9d0e6';ell(g,d.x,sy+4,d.rx,ry);g.fillStyle='#f8fcff';ell(g,d.x,sy-2,d.rx,ry);
   for(let i=0;i<9;i++){const a=i*.7+d.sd,q=.25+(i*37%55)/100,x=d.x+Math.cos(a)*d.rx*q*1.3,y=sy-2+Math.sin(a)*ry*q*1.3;g.fillStyle='rgba(165,195,225,.55)';ell(g,x,y+2,13,5);g.fillStyle='#fff';ell(g,x,y,13,5)}}
  /* thawed ground, puddles, footprints */
  const warm=[this.camp];for(const b of this.blocks)if(b.st==='free'&&b.R>0)warm.push(b);
  for(let ps=0;ps<2;ps++)for(const w of warm)if(on(w.x,w.y*K,w.R+20))warmGround(g,w.x,w.y,w.R,t,ps);
  for(let ps=0;ps<3;ps++)for(const q of this.puds)if(on(q.x,q.y*K,80))puddle(g,q,ps);
  for(const s of this.steps){const a=1-(t-s.t)/9;if(a<=0)continue;g.fillStyle=s.w?`rgba(110,65,35,${a*.25})`:`rgba(130,165,205,${a*.55})`;ell(g,s.x,s.y*K,3,1.9)}
  /* everything standing, back to front */
  const L=[];
  for(const b of this.blocks)if(on(b.x,b.y*K,90))L.push([b.y+(b.st==='ice'||b.st==='lost'?b.d*.3:0),0,b]);
  for(const o of this.decor)if(on(o.x,o.y*K,70))L.push([o.y,1,o]);
  for(const l of this.logs)if(on(l.x,l.y*K))L.push([l.y,2,l]);
  this.fol.forEach((f,i)=>L.push([f.y-.5,3,f,i]));
  L.push([this.camp.y,4,this.camp]);L.push([p.y,5,p]);
  L.sort((a,b)=>a[0]-b[0]);
  for(const e of L){const o=e[2];
   if(e[1]===0)this.drawBlock(g,o,t);
   else if(e[1]===1)blit(g,o.k==='tree'?S.tree[o.v]:S.rock,o.x,o.y*K);
   else if(e[1]===2){const bob=Math.sin(t*3+o.bob)*2.5;blit(g,S.logs,o.x,o.y*K-3-bob);g.fillStyle=`rgba(255,210,63,${.5+.3*Math.sin(t*5+o.bob)})`;for(let i=0;i<3;i++){const a=t*2+i*2.1+o.bob;dot(g,o.x+Math.cos(a)*16,o.y*K-12+Math.sin(a)*7-bob,1.6)}}
   else if(e[1]===3){const u=o.pop>0?o.pop/.6:0,pp=1+Math.sin(u*Math.PI)*.3,hop=p.moving||u?Math.abs(Math.sin(t*9+e[3]*1.7))*3.5:0;g.save();g.translate(o.x,o.y*K-hop);g.scale(2-pp,pp);blit(g,S.folk[o.v].happy,0,0);g.restore()}
   else if(e[1]===4){blit(g,S.fire,o.x,o.y*K);flame(g,o.x,o.y*K-4,1.05,t,1)}
   else{drawPlayer(g,p.x,p.y*K+(p.deep?3:0),p.face,p.aim,p.ph,p.moving,t);if(p.deep){g.fillStyle='#f8fcff';ell(g,p.x,p.y*K+3,12,5.5);g.fillStyle='rgba(165,195,225,.5)';ell(g,p.x,p.y*K+5.5,10,2.5)}}}
  /* heat stream: far, older puffs first so the bright core sits on top */
  for(let i=0;i<this.fl.length;i++){const f=this.fl[i],u=f.t/f.life;g.globalAlpha=u<.75?.92:(1-u)*3.6;g.fillStyle=u<.18?'#fff7cf':u<.42?'#ffe066':u<.7?'#ffa826':'#ff5a1f';dot(g,f.x,f.y,(2.6+u*8.5)*f.s)}
  g.globalAlpha=1;
  if(this.tg){const a=p.aim,nx=p.x+p.face*3+Math.cos(a)*18,ny=p.y*K-20+Math.sin(a)*18;g.fillStyle='#fff7cf';dot(g,nx,ny,3.4+Math.sin(t*40)*.8)}
  this.fx.draw(g);
  for(const b of this.people)if(b.st==='ice'&&on(b.x,b.y*K,40))this.badge(g,b,t);
  g.restore();
  /* ---- screen space ---- */
  g.fillStyle='rgba(255,255,255,.85)';for(const f of this.flakes)dot(g,f.x,f.y,f.s);
  const t2=this.people.length>13?27:0,tg=g.createLinearGradient(0,0,0,140+t2);tg.addColorStop(0,'rgba(226,240,251,.96)');tg.addColorStop(.5,'rgba(226,240,251,.78)');tg.addColorStop(1,'rgba(226,240,251,0)');g.fillStyle=tg;g.fillRect(0,0,LW,140+t2);
  const SX=x=>LW/2+x-c.x,SY=y=>CY+(y-c.y)*K,vis=(x,y)=>{const sx=SX(x),sy=SY(y);return sx>16&&sx<LW-16&&sy>130+t2&&sy<LH-10};
  /* off-screen pointers: the two most urgent people, and fuel when the tank is low */
  const arr=this.people.filter(b=>b.st==='ice'&&!vis(b.x,b.y)).sort((a,b)=>a.tm-b.tm).slice(0,2).map(b=>({x:b.x,y:b.y,b}));
  if(this.fuel<35&&!this.over){let best=null,bd=1e9;for(const o of[...this.logs,...this.blocks.filter(b=>b.k==='fuel'&&b.st==='ice')]){const d=Math.hypot(o.x-p.x,o.y-p.y);if(d<bd){bd=d;best=o}}if(best&&!vis(best.x,best.y))arr.push({x:best.x,y:best.y,fuel:true})}
  const px=SX(p.x),py=SY(p.y)-20;
  if(!this.over)for(const a of arr){const an=Math.atan2(SY(a.y)-py,SX(a.x)-px),dx=Math.cos(an),dy=Math.sin(an);let k=1e9;
   if(dx>0)k=Math.min(k,(LW-30-px)/dx);if(dx<0)k=Math.min(k,(30-px)/dx);if(dy>0)k=Math.min(k,(LH-38-py)/dy);if(dy<0)k=Math.min(k,(160+t2-py)/dy);
   const bob=Math.sin(t*6)*3,red=a.b&&a.b.tm<=12;g.save();g.translate(px+dx*k+dx*bob,py+dy*k+dy*bob);
   g.fillStyle='rgba(30,50,90,.25)';dot(g,1,3,18);g.fillStyle=a.fuel?'#ffd23f':red?'#ff4757':'#fff';dot(g,0,0,18);g.save();g.rotate(an);g.beginPath();g.moveTo(27,0);g.lineTo(15,-8);g.lineTo(15,8);g.closePath();g.fill();g.restore();
   g.fillStyle='#22304d';dot(g,0,0,14);if(a.fuel)flame(g,0,8,.8,t);else label(g,Math.ceil(a.b.tm),0,.5,15,'#fff','',0);g.restore()}
  /* fuel gauge */
  const fu=this.fuel/this.tank,low=fu<.25,gx=52,gw=LW-76,gy=58,pp=Math.max(0,this.fuelPop);
  g.fillStyle='rgba(30,50,90,.22)';rr(g,gx-2,gy+1,gw+4,20,10);g.fill();g.fillStyle='#22304d';rr(g,gx-2,gy-2,gw+4,20,10);g.fill();
  g.fillStyle='#31446b';rr(g,gx+1,gy+1,gw-2,14,7);g.fill();
  if(fu>0){const fg=g.createLinearGradient(gx,0,gx+gw,0);if(low&&Math.sin(t*10)>0){fg.addColorStop(0,'#ff4757');fg.addColorStop(1,'#ff7a5c')}else{fg.addColorStop(0,'#ff6a1f');fg.addColorStop(1,'#ffd23f')}
   g.fillStyle=fg;rr(g,gx+1,gy+1,Math.max(14,(gw-2)*fu),14,7);g.fill();g.fillStyle='rgba(255,255,255,.35)';rr(g,gx+5,gy+3,Math.max(6,(gw-2)*fu-8),3.5,1.75);g.fill()}
  g.save();g.translate(30,gy+8);g.scale(1+pp*.3,1+pp*.3);g.fillStyle='#22304d';dot(g,0,0,17);flame(g,0,10,1.05,t);g.restore();
  label(g,this.fuel<=0?'EMPTY':'FUEL',gx+gw/2,gy+8.5,11,'#fff','rgba(34,48,77,.7)',3);
  /* everyone at a glance */
  const n=this.people.length,per=n>13?Math.ceil(n/2):n,cw=Math.min(34,(LW-36)/per);
  this.people.forEach((b,i)=>{const row=i<per?0:1,nr=row?n-per:per,x=LW/2-(nr-1)*cw/2+(i-row*per)*cw,y=100+row*27,r=Math.min(12,cw/2-2.4);g.fillStyle='rgba(30,50,90,.22)';dot(g,x,y+2,r+2);
   const sv=b.st==='free',ls=b.st==='lost';g.fillStyle=sv?'#3ddc6a':ls?'#8794a8':'#22304d';dot(g,x,y,r+2);
   if(sv){g.fillStyle=COATS[b.v][0];dot(g,x,y+1,r-1.5);g.fillStyle='#f6cfa6';dot(g,x,y-.5,6);g.fillStyle=COATS[b.v][1];g.beginPath();g.arc(x,y-1.5,6.4,Math.PI,TAU);g.fill();g.fillStyle='#2a1a10';dot(g,x-2.2,y+.6,.9);dot(g,x+2.2,y+.6,.9)}
   else if(ls){g.strokeStyle='#e6edf5';g.lineWidth=3;g.lineCap='round';g.beginPath();g.moveTo(x-4.5,y-4.5);g.lineTo(x+4.5,y+4.5);g.moveTo(x+4.5,y-4.5);g.lineTo(x-4.5,y+4.5);g.stroke()}
   else{const red=b.tm<=12;g.fillStyle=red&&Math.sin(t*10)>0?'#5a2030':'#31446b';dot(g,x,y,r-1);g.strokeStyle=b.warm?'#ffa826':b.tm>25?'#3ddc6a':red?'#ff4757':'#ffc312';g.lineWidth=3.4;g.beginPath();g.arc(x,y,r-.5,-Math.PI/2,-Math.PI/2+TAU*clamp(b.tm/b.tm0,.02,1));g.stroke();label(g,Math.ceil(b.tm),x,y+.5,11,'#fff','',0)}});
  const urgent=this.people.some(b=>b.st==='ice'&&b.tm<=6&&!b.warm);
  if(urgent&&!this.over){g.fillStyle=`rgba(80,150,255,${.1+.07*Math.sin(t*9)})`;g.fillRect(0,0,LW,LH)}
  if(this.joy){const j=this.joy,dx=j.x-j.sx,dy=j.y-j.sy,m=Math.hypot(dx,dy),k=m>34?34/m:1;
   g.fillStyle='rgba(34,48,77,.14)';dot(g,j.sx,j.sy,38);g.strokeStyle='rgba(34,48,77,.5)';g.lineWidth=3;g.beginPath();g.arc(j.sx,j.sy,38,0,TAU);g.stroke();
   g.fillStyle='rgba(30,50,90,.25)';dot(g,j.sx+dx*k+1,j.sy+dy*k+3,16);g.fillStyle='#fff';dot(g,j.sx+dx*k,j.sy+dy*k,16)}
  if(this.banner>0){const u=1.3-this.banner,s=1+Math.max(0,.25-u)*2.4;g.save();g.globalAlpha=Math.min(1,this.banner*2.5);g.translate(LW/2,200);g.rotate(-.04);g.scale(s,s);label(g,this.bannerTxt,0,0,38,'#ffd23f','#22304d',9);g.restore();g.globalAlpha=1}
  this.fxS.draw(g);
  if(this.intro>0){g.globalAlpha=clamp(this.intro*2,0,1);const s=1+Math.max(0,this.intro-1.5)*2;g.save();g.translate(LW/2,290);g.scale(s,s);label(g,'Level '+this.level,0,0,46,'#fff','#22304d',9);g.restore();label(g,`Thaw out ${this.need} of ${this.people.length}`,LW/2,334,20,'#ffd23f','#22304d',6);g.globalAlpha=1}
 },
 art(g,t){
  g.save();g.beginPath();g.rect(0,0,320,180);g.clip();
  g.fillStyle='#e6f1fa';g.fillRect(0,0,320,180);
  g.fillStyle='rgba(255,255,255,.8)';ell(g,60,40,70,14);ell(g,250,160,90,16);g.fillStyle='rgba(190,214,236,.45)';ell(g,180,30,80,10);
  const A=this._a||(this._a={p:mkIce('person'),h:mkIce('fuel'),p2:mkIce('person'),pd:mkPud(150,0)});
  for(let ps=0;ps<2;ps++)warmGround(g,262,74/K,50,t,ps);
  blit(g,S.tree[1],22,62);blit(g,S.tree[0],46,48);blit(g,S.tree[2],306,170);
  const fr=.3+.7*Math.abs(Math.cos(t*.45)),pd=A.pd;pd.x=150;pd.y=132/K;pd.R=(34)*Math.pow(1-fr,.6)*1.15+8;
  for(let ps=0;ps<3;ps++)puddle(g,pd,ps);
  g.save();g.translate(236,72);shadow(g,36,13);blit(g,S.hutLit,0,10);g.restore();
  g.save();g.translate(292,92);shadow(g,19,8);blit(g,S.stoveLit,0,2);flame(g,0,-58,.9,t);g.restore();
  blit(g,S.folk[2].happy,258,104);blit(g,S.folk[4].happy,278,112);
  g.save();g.translate(226,158);iceBack(g,A.h,1);blit(g,S.fuel,0,6);iceFront(g,A.h,1,false,1);g.restore();
  g.save();g.translate(100,84);iceBack(g,A.p2,1);blit(g,S.folk[3].cold,0,6);iceFront(g,A.p2,1,false,0);g.restore();
  g.save();g.translate(150+Math.sin(t*80)*.6,132);iceBack(g,A.p,fr);blit(g,S.folk[0].cold,0,6);iceFront(g,A.p,fr,false,fr<.34?3:fr<.56?2:fr<.78?1:0);
  const D=iceDims(A.p,fr),gr=g.createRadialGradient(-D.w*.34,-D.h*.45,1,-D.w*.34,-D.h*.45,26);gr.addColorStop(0,'rgba(255,225,140,.75)');gr.addColorStop(1,'rgba(255,120,40,0)');g.fillStyle=gr;dot(g,-D.w*.34,-D.h*.45,26);g.restore();
  const hx=150-D.w*.34,hy=132-D.h*.45,a=Math.atan2(hy-126,hx-87);drawPlayer(g,84,146,1,a,t*8,false,t);
  const nx=87+Math.cos(a)*18,ny=126+Math.sin(a)*18;
  for(let i=11;i>=0;i--){const u=((i/12)+t*2.2)%1,x=lerp(nx,hx,u)+Math.sin(i*7+t*20)*u*4,y=lerp(ny,hy,u)+Math.cos(i*5+t*17)*u*4;g.globalAlpha=u<.75?.92:(1-u)*3.6;g.fillStyle=u<.18?'#fff7cf':u<.42?'#ffe066':u<.7?'#ffa826':'#ff5a1f';dot(g,x,y,2.6+u*8)}
  g.globalAlpha=1;
  for(let i=0;i<5;i++){const u=(t*.9+i*.2)%1;g.globalAlpha=(1-u)*.8;g.fillStyle='#fff';dot(g,hx+Math.sin(i*4)*10+u*6,hy-u*38,4+u*6)}
  g.globalAlpha=1;g.fillStyle='rgba(255,255,255,.9)';for(let i=0;i<16;i++)dot(g,(i*53+t*12)%320,(i*37+t*(24+i%5*6))%180,1+i%3*.6);
  g.restore();
 }
};
Melt._tune={SLK,FUL,BSL,TANKB};
AP.register('melt',Melt,{title:'Big Thaw',blurb:'Drag to walk your heat sprayer through a frozen village (arrow keys work too). It melts the nearest ice by itself: free the people before their countdowns run out, and keep the tank topped up with logs.',big:true});
})();
