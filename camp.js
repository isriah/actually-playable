'use strict';
/* KINDLE CAMP: chop by hand to grow the fire's warm circle, drag frozen survivors into it, and let them take over the work. */
(()=>{
const{$,LW,LH,TAU,rnd,rand,clamp,lerp,smooth,shuffle,store,shade,rr,dot,ell,label,sprite,blit,sfx,FX,toast,modal,closeModal,hud,setSub,setPill,dock}=AP;
const FIRE={x:200,y:400},TH={x:380,top:156,bot:500};
const SLOT=[0,1,-1,2,-2,3,-3,4].map(k=>Math.PI/2+k*TAU/8);
const COATS=['#e2504c','#3b82d6','#f2a531','#39a86b','#8d5fd3','#e56aa6','#22a7b5','#c7773a'];
const WARN=10,STORM=7,GOAL=100,R0=46,RK=1.5,MS=[30,52,76],FOREST={kind:'forest'};
const BINFO={cook:{name:'Cookhouse',fx:'Workers move faster'},depot:{name:'Depot',fx:'Extra drop-off spot'},hut:{name:'Hut',fx:'+1 worker moves in'},fence:{name:'Windbreak',fx:'Fire holds its heat'}};
const dF=(x,y)=>Math.hypot(x-FIRE.x,y-FIRE.y);
const BIGT=2.5,REACH=60,SAFE=64,DK0=.1,DK1=.016;
function axe(g){g.strokeStyle='#7c4d28';g.lineWidth=2.4;g.lineCap='round';g.beginPath();g.moveTo(0,0);g.lineTo(0,-17);g.stroke();g.fillStyle='#c9d1de';g.beginPath();g.moveTo(-1,-18);g.lineTo(8,-20);g.lineTo(8,-11);g.lineTo(-1,-13);g.fill();g.fillStyle='#fff';g.fillRect(6.5,-19.5,1.5,8)}

/* ---- sound (own little synth so chops and wind have their own voice) ---- */
let AC=null;
function tn(f,d=.08,type='sine',v=.05,f2=0,delay=0){if(store.get('mute',false))return;try{AC=AC||new(window.AudioContext||window.webkitAudioContext)();if(AC.state==='suspended')AC.resume();const t=AC.currentTime+delay,o=AC.createOscillator(),gn=AC.createGain();o.type=type;o.frequency.setValueAtTime(f,t);if(f2)o.frequency.exponentialRampToValueAtTime(f2,t+d);gn.gain.setValueAtTime(v,t);gn.gain.exponentialRampToValueAtTime(.0001,t+d);o.connect(gn).connect(AC.destination);o.start(t);o.stop(t+d+.03)}catch(e){}}
const snd={
 chop:()=>{tn(210,.06,'square',.05,80);tn(900,.03,'triangle',.02)},
 log:()=>tn(260,.09,'triangle',.06,170),
 feed:()=>{tn(130,.3,'sawtooth',.035,480);tn(700,.05,'triangle',.03,0,.05)},
 build:()=>[0,.11,.22].forEach((d,i)=>tn(240+i*40,.07,'square',.045,120,d)),
 freeze:()=>{tn(1400,.35,'sine',.05,260);tn(1900,.2,'triangle',.03,700,.05)},
 warn:()=>{tn(520,.14,'square',.03);tn(390,.22,'square',.03,0,.16)},
 storm:()=>{tn(80,1.4,'sawtooth',.04,300);tn(300,1.2,'sine',.03,900,.1)},
 fall:()=>tn(160,.4,'sawtooth',.045,50),
 door:()=>tn(180,.08,'triangle',.05,120)
};

/* ---- sprites ---- */
const PS={};
function personSpr(c,f,frost){const k=c+f+(frost?'f':'');return PS[k]||(PS[k]=sprite(30,40,15,36,g=>{
 const dk=shade(c,-.32);
 g.fillStyle='#3a3046';rr(g,-6.2,-9-(f===1?1.6:0),5.4,9,2.2);g.fill();rr(g,.8,-9-(f===2?1.6:0),5.4,9,2.2);g.fill();
 g.fillStyle=dk;rr(g,-11.4,-21,5,11.5,2.4);g.fill();rr(g,6.4,-21,5,11.5,2.4);g.fill();
 g.fillStyle='#3a3046';dot(g,-8.9,-9.6,2.5);dot(g,8.9,-9.6,2.5);
 const gr=g.createLinearGradient(-8,-23,8,-6);gr.addColorStop(0,shade(c,.2));gr.addColorStop(1,shade(c,-.14));g.fillStyle=gr;rr(g,-8.6,-23,17.2,16.5,6);g.fill();
 g.fillStyle=shade(c,-.4);g.fillRect(-.6,-18,1.2,10);g.fillStyle='rgba(255,255,255,.25)';rr(g,-6.6,-21.5,4,9,2);g.fill();
 g.fillStyle=shade(c,.5);rr(g,-6.8,-23.6,13.6,3.8,1.9);g.fill();
 g.fillStyle=dk;dot(g,0,-28.4,8.4);g.fillStyle=c;dot(g,-.5,-28.9,7.6);
 g.fillStyle='#f7ecd8';dot(g,0,-27.6,6.5);g.fillStyle='#e8d6b8';dot(g,.5,-27,5.6);
 g.fillStyle='#f3c9a0';dot(g,0,-27.2,4.9);g.fillStyle='rgba(240,120,110,.45)';dot(g,-3,-25.8,1.3);dot(g,3,-25.8,1.3);
 g.fillStyle='#2b1d3a';dot(g,-1.9,-27.7,.95);dot(g,1.9,-27.7,.95);
 if(frost){g.globalCompositeOperation='source-atop';g.fillStyle='rgba(150,205,255,.82)';g.fillRect(-16,-40,32,44);g.fillStyle='rgba(255,255,255,.9)';
  [[-5,-19],[4,-14],[-2,-30],[6,-24],[-7,-10],[2,-21],[-4,-34],[7,-33]].forEach(([x,y])=>dot(g,x,y,1));g.globalCompositeOperation='source-over'}
}))}
function snowCap(g,by,w,h){g.beginPath();g.moveTo(0,by-h-1);g.lineTo(-w*.62,by-h*.36);g.quadraticCurveTo(-w*.42,by-h*.2,-w*.22,by-h*.36);g.quadraticCurveTo(0,by-h*.16,w*.22,by-h*.36);g.quadraticCurveTo(w*.42,by-h*.2,w*.62,by-h*.36);g.closePath()}
const mkTree=snow=>sprite(68,96,34,88,g=>{
 g.fillStyle='rgba(50,70,130,.22)';ell(g,5,1,25,7);
 g.fillStyle='#5c3820';rr(g,-4.5,-17,9,18,2);g.fill();g.fillStyle='#8a5a36';g.fillRect(-4.5,-17,3.2,17);
 for(const[by,w,h]of[[-12,27,26],[-31,22,24],[-48,16,24]]){
  const gr=g.createLinearGradient(-w,0,w,0);gr.addColorStop(0,'#3c9460');gr.addColorStop(.55,'#2a7449');gr.addColorStop(1,'#1a5236');g.fillStyle=gr;
  g.beginPath();g.moveTo(0,by-h);g.lineTo(-w,by-2);g.quadraticCurveTo(-w,by+2,-w+4,by+1);g.lineTo(w-4,by+1);g.quadraticCurveTo(w,by+2,w,by-2);g.closePath();g.fill();
  g.fillStyle='rgba(10,40,30,.25)';g.beginPath();g.moveTo(-w+5,by+1);g.lineTo(w-5,by+1);g.lineTo(w*.5,by-3);g.lineTo(-w*.5,by-3);g.fill();
  if(!snow)continue;g.fillStyle='#fff';snowCap(g,by,w,h);g.fill();g.fillStyle='rgba(120,165,225,.35)';g.beginPath();g.moveTo(0,by-h-1);g.lineTo(w*.62,by-h*.36);g.quadraticCurveTo(w*.42,by-h*.2,w*.22,by-h*.36);g.lineTo(0,by-h*.5);g.fill()}
}),treeS=mkTree(1),treeG=mkTree(0);
const stumpS=sprite(40,26,20,18,g=>{g.fillStyle='rgba(50,70,130,.2)';ell(g,3,2,15,5);g.fillStyle='#5c3820';rr(g,-7,-9,14,10,3);g.fill();g.fillStyle='#e0b97f';ell(g,0,-9,7,3.6);g.strokeStyle='#b98a52';g.lineWidth=.8;g.beginPath();g.ellipse(0,-9,4,2,0,0,TAU);g.stroke();g.fillStyle='#fff';ell(g,-8,0,6,2.6);ell(g,8,1,5,2.2)});
function logShape(g,w=15,h=6.4){g.fillStyle='#4a2d18';rr(g,-w/2,-h/2+.8,w,h,h/2);g.fill();const gr=g.createLinearGradient(0,-h/2,0,h/2);gr.addColorStop(0,'#b47a45');gr.addColorStop(1,'#7c4d28');g.fillStyle=gr;rr(g,-w/2,-h/2,w,h,h/2);g.fill();g.fillStyle='#e8c692';ell(g,w/2-h*.42,0,h*.34,h*.42);g.fillStyle='#c79a60';ell(g,w/2-h*.42,0,h*.14,h*.2);g.fillStyle='rgba(255,255,255,.25)';g.fillRect(-w/2+2,-h/2+.9,w-6,1)}
const logS=sprite(18,10,9,5,g=>logShape(g));
const fireS=sprite(64,40,32,26,g=>{
 g.fillStyle='rgba(40,50,90,.25)';ell(g,0,2,28,10);g.fillStyle='#4b4350';ell(g,0,0,22,8.5);g.fillStyle='#2a2430';ell(g,0,0,17,6);
 for(let i=0;i<11;i++){const a=i/11*TAU+.2,x=Math.cos(a)*23,y=Math.sin(a)*8.6,r=4.6+(i%3)*.7;g.fillStyle='#5b5f6e';dot(g,x,y+1.2,r);g.fillStyle=i%2?'#a2a8b6':'#8d93a3';dot(g,x,y,r);g.fillStyle='rgba(255,255,255,.4)';dot(g,x-1.2,y-1.5,r*.35)}
 g.save();g.rotate(.35);logShape(g,24,6);g.restore();g.save();g.rotate(-.4);logShape(g,24,6);g.restore()});
const BS={
 cook:sprite(104,100,52,92,g=>{
  g.fillStyle='rgba(40,55,110,.25)';ell(g,4,0,46,10);
  g.fillStyle='#77808f';rr(g,17,-80,12,24,2);g.fill();g.fillStyle='#9aa2b0';g.fillRect(17,-80,5,24);g.fillStyle='#fff';rr(g,15,-84,16,6,3);g.fill();
  const gr=g.createLinearGradient(0,-46,0,0);gr.addColorStop(0,'#b0773f');gr.addColorStop(1,'#7a4b27');g.fillStyle=gr;rr(g,-35,-46,70,46,4);g.fill();
  g.strokeStyle='rgba(60,30,10,.45)';g.lineWidth=1.2;for(let y=-37;y<0;y+=9){g.beginPath();g.moveTo(-35,y);g.lineTo(35,y);g.stroke()}
  for(let y=-41.5;y<0;y+=9)for(const x of[-35,35]){g.fillStyle='#5c3820';dot(g,x,y,4.4);g.fillStyle='#d5a66c';dot(g,x,y,3);g.fillStyle='#b98a52';dot(g,x,y,1.2)}
  g.fillStyle='#4a2c17';rr(g,-11,-30,20,30,3);g.fill();g.fillStyle='#69401f';rr(g,-9,-28,16,28,2);g.fill();g.fillStyle='#f2c14e';dot(g,4,-14,1.6);
  g.fillStyle='#3b2413';rr(g,14,-34,17,15,2.5);g.fill();g.fillStyle='#241a2e';rr(g,16,-32,13,11,1.5);g.fill();
  g.fillStyle='#5c3820';g.beginPath();g.moveTo(-45,-41);g.lineTo(0,-78);g.lineTo(45,-41);g.lineTo(40,-36);g.lineTo(0,-68);g.lineTo(-40,-36);g.fill();
  g.fillStyle='#b0773f';g.beginPath();g.moveTo(-33,-44);g.lineTo(0,-70);g.lineTo(33,-44);g.fill();
  g.fillStyle='#fff';g.beginPath();g.moveTo(-47,-43);g.lineTo(0,-83);g.lineTo(47,-43);g.quadraticCurveTo(44,-37,39,-42);g.lineTo(0,-73);g.lineTo(-39,-42);g.quadraticCurveTo(-44,-37,-47,-43);g.fill();
  g.fillStyle='rgba(120,165,225,.35)';g.beginPath();g.moveTo(0,-83);g.lineTo(47,-43);g.quadraticCurveTo(44,-37,39,-42);g.lineTo(0,-73);g.fill();
  g.fillStyle='#f7ecd8';dot(g,0,-54,8);g.fillStyle='#3a3046';rr(g,-5,-55,10,6.5,2.5);g.fill();g.fillRect(-6.5,-56.5,13,2);g.fillStyle='#fff';ell(g,-30,-1,9,3);ell(g,32,0,8,2.6)}),
 shel:sprite(104,96,52,88,g=>{
  g.fillStyle='rgba(40,55,110,.25)';ell(g,4,0,46,10);
  g.fillStyle='#fff';g.beginPath();g.moveTo(-44,0);g.lineTo(-4,-70);g.quadraticCurveTo(0,-75,4,-70);g.lineTo(44,0);g.fill();
  g.fillStyle='rgba(120,165,225,.32)';g.beginPath();g.moveTo(0,-74);g.lineTo(4,-70);g.lineTo(44,0);g.lineTo(28,0);g.lineTo(0,-50);g.fill();
  const gr=g.createLinearGradient(0,-52,0,0);gr.addColorStop(0,'#b98247');gr.addColorStop(1,'#80502a');g.fillStyle=gr;g.beginPath();g.moveTo(-29,0);g.lineTo(0,-52);g.lineTo(29,0);g.fill();
  g.strokeStyle='rgba(60,30,10,.4)';g.lineWidth=1.1;for(const x of[-19,-9.5,9.5,19]){g.beginPath();g.moveTo(x,0);g.lineTo(x,-52+Math.abs(x)*1.8);g.stroke()}
  g.fillStyle='#241a2e';g.beginPath();g.moveTo(-10,0);g.lineTo(-10,-18);g.quadraticCurveTo(0,-32,10,-18);g.lineTo(10,0);g.fill();
  g.fillStyle='#d9c3a0';g.beginPath();g.moveTo(-10,0);g.lineTo(-10,-18);g.quadraticCurveTo(-6,-25,-2,-27);g.quadraticCurveTo(-1,-12,-6,0);g.fill();
  g.strokeStyle='#5c3820';g.lineWidth=2;g.beginPath();g.moveTo(0,-72);g.lineTo(0,-86);g.stroke();g.fillStyle='#e2504c';g.beginPath();g.moveTo(0,-86);g.lineTo(11,-82.5);g.lineTo(0,-79);g.fill();
  g.fillStyle='#fff';ell(g,-34,0,9,3);ell(g,35,0,8,2.6)})
};
function flame(g,x,y,f,t,lean=0){if(f<=.02)return;const H=14+52*f,W=8+15*f;
 [['#ff5a1a',1,0],['#ff9d1f',.74,1.3],['#ffd84a',.5,2.1],['#fff6c8',.28,3]].forEach(([c,k,ph])=>{
  const h=H*k*(1+.09*Math.sin(t*11+ph*3)),w=W*k,sw=Math.sin(t*7+ph)*w*.35+lean*h;
  g.fillStyle=c;g.beginPath();g.moveTo(x-w,y-2);g.bezierCurveTo(x-w*1.25,y-h*.45,x-w*.2+sw*.6,y-h*.6,x+sw,y-h);g.bezierCurveTo(x+w*.3+sw*.6,y-h*.6,x+w*1.25,y-h*.45,x+w,y-2);g.quadraticCurveTo(x,y+5*k,x-w,y-2);g.fill()})}
function bonfire(g,x,y,f,t,lean){if(f>.45){flame(g,x-9*f,y+1,f*.5,t+1.7,lean);flame(g,x+10*f,y+1,f*.44,t+3.1,lean)}flame(g,x,y,f,t,lean)}
function head(g,x,y,c,r=7){g.fillStyle=shade(c,-.3);dot(g,x,y,r+1.2);g.fillStyle=c;dot(g,x,y,r);g.fillStyle='#f7ecd8';dot(g,x,y+.6,r*.8);g.fillStyle='#f3c9a0';dot(g,x,y+.9,r*.6);g.fillStyle='#2b1d3a';dot(g,x-r*.24,y+.5,r*.12);dot(g,x+r*.24,y+.5,r*.12)}
function hand(g,x,y,press){g.save();g.translate(x+3,y+4+press*3);g.rotate(-.4);g.translate(0,17);g.scale(1.15-press*.1,1.15-press*.1);
 g.lineJoin='round';g.beginPath();g.moveTo(-3.6,0);g.lineTo(-3.6,-15);g.quadraticCurveTo(0,-19.5,3.6,-15);g.lineTo(3.6,-4);g.quadraticCurveTo(13.5,-5,13.5,3);g.lineTo(12.5,12);g.quadraticCurveTo(10,19.5,2,19.5);g.lineTo(-3,19.5);g.quadraticCurveTo(-10,17,-11.5,8);g.quadraticCurveTo(-12.5,1.5,-7,3.5);g.lineTo(-3.6,6.5);g.closePath();
 g.strokeStyle='#2b1d3a';g.lineWidth=3.2;g.stroke();g.fillStyle='#fff';g.fill();g.restore()}
function snowGround(g,w,h){const gr=g.createLinearGradient(0,0,0,h);gr.addColorStop(0,'#dcebf8');gr.addColorStop(1,'#eef5fc');g.fillStyle=gr;g.fillRect(0,0,w,h);
 for(let i=0;i<46;i++){const x=rand(0,w),y=rand(0,h),r=rand(18,46);g.fillStyle=i%2?'rgba(255,255,255,.55)':'rgba(150,185,230,.16)';ell(g,x,y,r,r*.32)}
 for(let i=0;i<70;i++){g.fillStyle='rgba(120,160,215,.28)';ell(g,rand(0,w),rand(0,h),rand(1,2.4),rand(.6,1.2))}}
function chip(g,x,y,w,h=24){g.fillStyle='rgba(30,30,70,.22)';rr(g,x,y+2.5,w,h,h/2);g.fill();g.fillStyle='#fffdf6';rr(g,x,y,w,h,h/2);g.fill()}
function txt(g,t,x,y,px,c,al='center'){g.font=`800 ${px}px "Baloo 2",system-ui,sans-serif`;g.textAlign=al;g.textBaseline='middle';g.fillStyle=c;g.fillText(t,x,y)}

const coalS=sprite(52,38,26,30,g=>{g.fillStyle='rgba(40,55,110,.25)';ell(g,2,1,23,7);
 [[-12,-3,8],[10,-3,8.5],[-1,-5,9.5],[-7,-12,7],[7,-12,7.5],[0,-18,6.5],[16,-1,5],[-17,-1,5]].forEach(([x,y,r],i)=>{g.fillStyle='#16161d';dot(g,x,y+1,r);g.fillStyle=i%2?'#2c2d39':'#24252f';dot(g,x,y,r-.6);g.fillStyle='#5d6378';ell(g,x-r*.3,y-r*.35,r*.32,r*.2)})});
const woodS=sprite(56,40,28,32,g=>{g.fillStyle='rgba(40,55,110,.25)';ell(g,2,1,25,7);
 g.strokeStyle='#7c4d28';g.lineWidth=2.6;g.lineCap='round';g.beginPath();g.moveTo(-22,1);g.lineTo(-22,-20);g.moveTo(22,1);g.lineTo(22,-20);g.stroke();
 [[-15,-4],[-5,-4],[5,-4],[15,-4],[-10,-12.5],[0,-12.5],[10,-12.5],[-5,-21],[5,-21]].forEach(([x,y])=>{g.fillStyle='#4a2d18';dot(g,x,y+.8,5.3);g.fillStyle='#8a5a36';dot(g,x,y,5);g.fillStyle='#e6c08a';dot(g,x,y,3.7);g.strokeStyle='#c1935a';g.lineWidth=.8;g.beginPath();g.arc(x,y,1.9,0,TAU);g.stroke()})});
const crateS=sprite(40,36,20,30,g=>{g.fillStyle='rgba(40,55,110,.25)';ell(g,2,1,17,5.5);const gr=g.createLinearGradient(0,-24,0,0);gr.addColorStop(0,'#d7a465');gr.addColorStop(1,'#a8743d');g.fillStyle=gr;rr(g,-14,-24,28,24,3);g.fill();
 g.strokeStyle='#7c4d28';g.lineWidth=2;rr(g,-14,-24,28,24,3);g.stroke();g.beginPath();g.moveTo(-14,-24);g.lineTo(14,0);g.moveTo(14,-24);g.lineTo(-14,0);g.stroke();g.fillStyle='#e2504c';rr(g,-5,-17,10,10,2);g.fill();g.fillStyle='#fff';g.fillRect(-1.2,-15.5,2.4,7);g.fillRect(-3.5,-13.2,7,2.4)});
BS.depot=sprite(104,96,52,88,g=>{g.fillStyle='rgba(40,55,110,.25)';ell(g,4,0,44,10);
 g.fillStyle='#6b4226';g.fillRect(-36,-46,6,46);g.fillRect(30,-40,6,40);g.fillStyle='#8a5a36';g.fillRect(-36,-46,2.4,46);g.fillRect(30,-40,2.4,40);
 [[-18,-5],[-6,-5],[6,-5],[18,-5],[-12,-15],[0,-15],[12,-15],[-6,-25],[6,-25]].forEach(([x,y])=>{g.fillStyle='#4a2d18';dot(g,x,y+1,6.2);g.fillStyle='#8a5a36';dot(g,x,y,5.9);g.fillStyle='#e6c08a';dot(g,x,y,4.3);g.strokeStyle='#c1935a';g.lineWidth=.9;g.beginPath();g.arc(x,y,2.2,0,TAU);g.stroke()});
 g.fillStyle='#5c3820';g.beginPath();g.moveTo(-46,-50);g.lineTo(44,-38);g.lineTo(44,-32);g.lineTo(-46,-43);g.fill();
 g.fillStyle='#fff';g.beginPath();g.moveTo(-48,-52);g.quadraticCurveTo(0,-58,46,-40);g.quadraticCurveTo(44,-34,38,-38);g.quadraticCurveTo(0,-47,-44,-46);g.quadraticCurveTo(-50,-46,-48,-52);g.fill();
 g.fillStyle='rgba(120,165,225,.3)';g.beginPath();g.moveTo(0,-54);g.quadraticCurveTo(30,-50,46,-40);g.quadraticCurveTo(44,-34,38,-38);g.quadraticCurveTo(20,-44,0,-46);g.fill()});
BS.fence=sprite(104,96,52,88,g=>{g.fillStyle='rgba(40,55,110,.25)';ell(g,3,0,46,8);
 for(let i=0;i<9;i++){const x=-40+i*10,h=40+Math.sin(i*1.7)*5+ (i%2)*3,y=-Math.sin(i/8*Math.PI)*7;const gr=g.createLinearGradient(x-4,0,x+4,0);gr.addColorStop(0,'#b0773f');gr.addColorStop(1,'#7a4b27');g.fillStyle=gr;g.beginPath();g.moveTo(x-4.4,y);g.lineTo(x-4.4,y-h+6);g.lineTo(x,y-h);g.lineTo(x+4.4,y-h+6);g.lineTo(x+4.4,y);g.fill();g.fillStyle='#fff';g.beginPath();g.moveTo(x-4.4,y-h+7);g.lineTo(x,y-h-1);g.lineTo(x+4.4,y-h+7);g.quadraticCurveTo(x,y-h+4,x-4.4,y-h+7);g.fill()}
 g.strokeStyle='#5c3820';g.lineWidth=3;g.lineCap='round';g.beginPath();g.moveTo(-43,-14);g.quadraticCurveTo(0,-28,43,-14);g.stroke();g.beginPath();g.moveTo(-43,-28);g.quadraticCurveTo(0,-42,43,-28);g.stroke()});
const dirtS=sprite(420,420,210,210,g=>{const gr=g.createRadialGradient(0,0,10,0,0,210);gr.addColorStop(0,'#b97452');gr.addColorStop(.6,'#a8674a');gr.addColorStop(1,'#96593f');g.fillStyle=gr;g.fillRect(-210,-210,420,420);
 for(let i=0;i<260;i++){const x=rand(-205,205),y=rand(-205,205);g.fillStyle=i%3?'rgba(90,45,30,.16)':'rgba(255,215,170,.14)';ell(g,x,y,rand(3,13),rand(1.5,5))}
 for(let i=0;i<60;i++){const x=rand(-200,200),y=rand(-200,200);g.strokeStyle=i%2?'#6f9a4c':'#8bb35c';g.lineWidth=1.3;g.lineCap='round';for(const d of[-2,0,2]){g.beginPath();g.moveTo(x+d,y);g.lineTo(x+d*1.8,y-4-Math.abs(d));g.stroke()}}
 for(let i=0;i<14;i++){const x=rand(-190,190),y=rand(-190,190);g.fillStyle='rgba(150,200,240,.3)';ell(g,x,y,rand(6,12),rand(2.5,4.5));g.fillStyle='rgba(255,255,255,.35)';ell(g,x-2,y-1,3,1)}},1.5);
function ringPath(g,R,t){g.beginPath();for(let i=0;i<=56;i++){const a=i/56*TAU,r=R+2.6*Math.sin(a*5+t*.9)+1.8*Math.sin(a*9-t*1.4);const x=FIRE.x+Math.cos(a)*r,y=FIRE.y+Math.sin(a)*r;i?g.lineTo(x,y):g.moveTo(x,y)}g.closePath()}
function iceBlock(g,x,y,w,h){g.fillStyle='rgba(150,208,255,.5)';g.beginPath();g.moveTo(x-w/2+4,y-h);g.lineTo(x+w/2-6,y-h-3);g.lineTo(x+w/2,y-h*.4);g.lineTo(x+w/2-3,y+2);g.lineTo(x-w/2+2,y+3);g.lineTo(x-w/2-1,y-h*.5);g.closePath();g.fill();g.strokeStyle='rgba(255,255,255,.9)';g.lineWidth=1.6;g.lineJoin='round';g.stroke();
 g.strokeStyle='rgba(255,255,255,.75)';g.lineWidth=2;g.lineCap='round';g.beginPath();g.moveTo(x-w*.3,y-h*.8);g.lineTo(x-w*.1,y-h*.92);g.moveTo(x-w*.34,y-h*.58);g.lineTo(x+w*.02,y-h*.82);g.stroke();g.fillStyle='rgba(255,255,255,.5)';ell(g,x,y+2,w*.55,3)}
function bubble(g,x,y,c,w=28){g.fillStyle='rgba(30,30,70,.25)';rr(g,x-w/2,y-10,w,24,9);g.fill();g.fillStyle=c;rr(g,x-w/2,y-12.5,w,24,9);g.fill();g.beginPath();g.moveTo(x-5,y+10);g.lineTo(x,y+18);g.lineTo(x+5,y+10);g.fill()}
function manIcon(g,x,y,c){g.fillStyle=c;dot(g,x,y-4,3.6);g.beginPath();g.arc(x,y+6.5,6,Math.PI,0);g.fill()}
function loadOn(g,k){if(k==='coal'){g.fillStyle='#16161d';ell(g,-7,-22,6.5,7.5);g.fillStyle='#2c2d39';ell(g,-7.4,-22.6,5.6,6.6);g.fillStyle='#5d6378';ell(g,-9,-25,2,1.2)}
 else for(const[yy,xx]of[[-31,0],[-35.5,1]]){g.save();g.translate(-6+xx,yy+10);g.rotate(1.45);g.scale(.8,.8);logShape(g,15,6);g.restore()}}

const bearS=[0,1].map(f=>sprite(68,52,34,44,g=>{
 g.fillStyle='rgba(40,55,110,.28)';ell(g,0,1,25,6);
 g.fillStyle='#c3d1e6';for(const[x,o]of[[-15,f?2:-2],[-6,f?-2:2],[7,f?2:-2],[15,f?-2:2]]){rr(g,x-4+o,-13,8,14,3.5);g.fill()}
 g.fillStyle='#dfe8f5';dot(g,-23,-23,4);
 const gr=g.createLinearGradient(0,-36,0,-6);gr.addColorStop(0,'#ffffff');gr.addColorStop(1,'#cfdcef');g.fillStyle=gr;ell(g,-2,-20,22,13.5);ell(g,-10,-24,13,10.5);
 g.fillStyle='rgba(255,255,255,.7)';ell(g,-6,-28,12,4);
 g.fillStyle='#cfdcef';dot(g,11,-34,3.4);dot(g,20,-35,3.4);g.fillStyle='#f2a6b0';dot(g,11,-34,1.6);dot(g,20,-35,1.6);
 g.fillStyle='#e9f0fa';dot(g,17,-25,10);g.fillStyle='#fff';dot(g,16.5,-26.2,8.8);
 g.fillStyle='#e3ebf7';ell(g,25,-22,6.5,4.8);g.fillStyle='#a8323f';ell(g,25,-18.8,3.6,1.9);g.fillStyle='#fff';g.fillRect(22.6,-20.2,1.6,2);g.fillRect(26,-20.2,1.6,2);
 g.fillStyle='#22222c';ell(g,29.5,-23.6,2.5,2);dot(g,19.5,-27.6,1.5);g.strokeStyle='#22222c';g.lineWidth=1.5;g.lineCap='round';g.beginPath();g.moveTo(16,-31.4);g.lineTo(22,-29);g.stroke()}));

const Camp={FOREST,FIRE,
 lk(){return AP.lvKey?AP.lvKey('camp'):'campLevel'},
 toW(p){return{x:(p.x-200)/this.z+FIRE.x,y:(p.y-400)/this.z+FIRE.y}},
 bestLine(){let n=0;for(const key of['campStars','campStarsBig']){const s=store.get(key,{});for(const k in s)n+=s[k]}return n?'Stars '+n:''},
 begin(arc){this.arc=arc||null;this.level=arc?arc.level:store.get(this.lk(),1);this.setup()},
 setup(){
  const L=this.level,D=this.D=this.arc?Math.min(L+Math.floor(L/2),12):Math.min(L,24),E=Math.min(D,20),big=this.bigM=!this.arc&&!!(AP.big&&AP.big());
  this.WW=big?680:400;this.WH=big?1280:760;FIRE.x=big?340:200;FIRE.y=big?640:400;this.far=big?580:330;this.z=1;
  this.GOAL=big?200:100;this.RK=big?1.2:1.5;this.MS=big?[35,75,115,155]:[30,52,76];this.cap=big?92:80;
  /* difficulty dials, all eased in gradually by level */
  const P=this.P={dk:1+.018*(D-1),storm:.6+.07*D,expo:Math.max(.7,1.3-.03*D),bearAt:D<2?1e9:Math.max(14,34-D),bearHp:D<12?3:4,bearGap:Math.max(9,17-.4*D),bearSp:Math.min(170,128+2.2*D),bearWait:Math.max(1.6,3-.07*D),scare:10,surv:big?(D<16?10:9):D<16?6:5};
  this.limit=Math.round((136-1.3*E)*(big?BIGT:1));
  this.storms=(big?(D<3?[.7]:D<8?[.36,.72]:D<16?[.25,.5,.75]:[.2,.4,.6,.8]):D<3?[.55]:D<8?[.38,.74]:[.28,.54,.8]).map(f=>({at:Math.round(f*this.limit)}));
  const kinds=big?[['wood',100],['surv',114],['crate',130],['surv',132],['coal',150],['surv',148],['surv',164],['surv',180],['wood',192],['surv',196],['coal',216],['surv',214],['crate',234],['surv',232],['surv',250],['coal',272],['surv',268]]:[['wood',96],['surv',118],['crate',124],['surv',136],['coal',146],['surv',154],['surv',170],['coal',182],['surv',184],['surv',196]],nk=kinds.length,sect=shuffle(kinds.map((_,i)=>i)),a0=rand(0,TAU),spots=[];
  kinds.forEach(([kind,d],i)=>{let x,y;for(let k=0;k<30;k++){const a=a0+sect[i]*TAU/nk+rand(-.08,.08)+k*.41;x=FIRE.x+Math.cos(a)*d;y=FIRE.y+Math.sin(a)*d;if(x>22&&x<(big?this.WW-22:340)&&spots.every(o=>Math.hypot(o.x-x,o.y-y)>38))break}
   spots.push({kind,d,x,y,thawed:false,left:kind==='wood'?7:kind==='coal'?9:0,pop:0,id:i})});
  this.items=spots.filter(o=>o.kind!=='surv');
  this.trees=[];for(let gy=big?18:122,j=0;gy<this.WH-54;gy+=27,j++)for(let gx=12+(j%2)*16;gx<this.WW-4;gx+=32){const x=gx+rand(-7,7),y=gy+rand(-6,6);if(dF(x,y)<60||spots.some(o=>Math.hypot(o.x-x,o.y-6-y)<30))continue;this.trees.push({x,y,logs:big?4:3,alive:true,shake:0,fall:0,thaw:0,sc:rand(.56,.74),d:dF(x,y)})}
  this.ppl=[];this.b=[];this.fly=[];this.swings=[];
  Object.assign(this,{t:0,tm:0,H:14,Rv:R0+this.RK*14,started:false,over:false,phase:'play',endT:0,why:'',stormK:0,shake:0,intro:1.4,ms:0,pool:shuffle(['cook','depot','hut','fence']),cards:null,place:null,pdrag:false,
   drag:null,hintTxt:'',hintAt:null,sparkT:0,tickN:-1,fireBump:0,told:{},peak:14,hold:false,handT:0,sndT:0,farT:0,chops:0,
   bear:{st:'away',x:-60,y:300,t:0,hp:3,tgt:null,a:0,spin:1,dir:1,walk:0,hit:0,next:P.bearAt}});
  this.fx=new FX();this.fxS=new FX();{const f=this.fx,t0=f.text;f.text=(x,y,t,c,px=18,life)=>t0.call(f,x,y,t,c,px/this.z,life)}
  this.flakes=Array.from({length:90},()=>({x:rand(0,LW),y:rand(0,LH),v:rand(30,70),r:rand(1,2.6),ph:rand(0,9)}));
  this.bgS=sprite(this.WW,this.WH,0,0,g=>{snowGround(g,this.WW,this.WH);if(big)snowGround(g,this.WW,this.WH)},big?1:2);
  spots.filter(o=>o.kind==='surv').slice(0,P.surv).forEach(o=>this.spawn(o.x,o.y,true));
  hud('Kindle Camp','','');dock(null);
 },
 phaseNow(){for(const s of this.storms){if(this.t>=s.at&&this.t<s.at+STORM)return['storm',s.at+STORM-this.t,s];if(this.t>=s.at-WARN&&this.t<s.at)return['warn',s.at-this.t,s]}return['calm',0,null]},
 reach(){return this.Rv+REACH},
 has(type){return this.b.some(b=>b.type===type&&!b.frozen)},
 spawn(x,y,ice){const n=this.ppl.length,s={id:n,c:COATS[n%8],x,y,st:ice?'ice':'idle',fresh:!!ice,node:null,prev:null,phase:'go',tree:null,load:null,slot:-1,ph:rand(0,9),walk:0,moving:false,dir:1,sw:0,wt:0,side:-1,pop:ice?0:1,expo:0,thawP:0,scared:0,held:false};this.ppl.push(s);if(!ice)this.toWork(s);return s},
 idle(s){s.st='idle';s.node=null;s.tree=null;const used=this.ppl.filter(q=>q!==s&&q.st==='idle').map(q=>q.slot);s.slot=[0,1,2,3,4,5,6,7].find(i=>!used.includes(i))??0},
 assign(s,node){if(node!==FOREST&&node.left<=0)node=FOREST;s.st='job';s.node=node;s.prev=node;s.phase=s.load?'haul':'go';s.tree=null;s.slot=-1;s.wt=0;s.sw=0},
 /* a freed-up worker goes back to what they were doing, unless everyone is being held at the fire */
 toWork(s){if(this.hold||s.scared>0)this.idle(s);else this.assign(s,s.prev||FOREST)},
 count(node){return this.ppl.filter(s=>s.st==='job'&&s.node===node).length},
 front(){let b=null;for(const t of this.trees)if(t.alive&&(!b||t.d<b.d))b=t;return b},
 assignTap(node){const p=node===FOREST?(this.front()||FIRE):node;let c=this.ppl.filter(s=>s.st==='idle'&&s.scared<=0).sort((a,b)=>Math.hypot(a.x-p.x,a.y-p.y)-Math.hypot(b.x-p.x,b.y-p.y))[0];
  if(!c){const o=[FOREST,...this.items].filter(n=>n!==node&&this.count(n)>0).sort((a,b)=>(b===FOREST)-(a===FOREST)||this.count(b)-this.count(a))[0];if(o)c=this.ppl.filter(s=>s.st==='job'&&s.node===o).sort((a,b)=>(a.load?1:0)-(b.load?1:0))[0]}
  if(!c){sfx.nope();this.say(this.ppl.some(s=>s.st==='job')?'Everyone is already on this job':'No workers yet. Thaw someone out first.');return}
  this.assign(c,node);sfx.tap();this.fx.ring(p.x,p.y-14,22,'#fff')},
 toggleHold(){
  if(this.hold){this.hold=false;for(const s of this.ppl)if(s.st==='idle'&&s.scared<=0){const l=s.load;this.assign(s,s.prev||FOREST);if(l)s.phase='haul'}sfx.go();this.fx.text(FIRE.x,FIRE.y-70,'Back to work!','#fff',18);return}
  const j=this.ppl.filter(s=>s.st==='job');if(!j.length){this.say(this.ppl.some(s=>s.st!=='ice')?'Everyone is already by the fire':'Nobody to call in yet. Chop trees by tapping them.');return}
  for(const s of j){const l=s.load;this.idle(s);s.load=l}this.hold=true;sfx.honk();this.fx.ring(FIRE.x,FIRE.y-6,this.Rv*.6,'#ffe08a');this.fx.text(FIRE.x,FIRE.y-70,'Everyone in!','#fff',18)},
 say(m,k){if(k){if(this.told[k])return;this.told[k]=1}toast(m)},
 pickTree(s){let b=null,bs=1e9;for(const t of this.trees){if(!t.alive)continue;const sc=t.d+Math.hypot(t.x-s.x,t.y-s.y)*.4;if(sc<bs&&this.ppl.filter(q=>q!==s&&q.tree===t).length<2){bs=sc;b=t}}return b},
 dropFor(s){let b=FIRE,bd=dF(s.x,s.y);for(const d of this.b)if(d.type==='depot'&&!d.frozen){const k=Math.hypot(d.x-s.x,d.y-s.y);if(k<bd){bd=k;b=d}}return b},
 heat(v,x,y,coal,quiet){this.H=Math.min(this.GOAL,this.H+v);this.fireBump=1;if(this.sndT<=0){snd.feed();this.sndT=.09}
  if(!quiet)this.fx.text(x+rand(-8,8),y,'+'+Math.round(v*10),coal?'#ffd27a':'#ffe7b0',coal?21:17);this.fx.burst(FIRE.x,FIRE.y-14,['#ffb22e','#ff7a1a','#fff2a8'],coal?10:5,120)},
 deposit(s,at){const l=s.load;s.load=null;this.heat(l.v,at.x,at.y-(at===FIRE?52:70),l.k==='coal')},
 /* the player's own hands: one tap, one log */
 fell(t){t.alive=false;snd.fall();this.fx.puff(t.x,t.y-20,'#fff',8,70,6)},
 handChop(t){if(this.handT>0)return;this.handT=.16;this.started=true;this.chops++;t.shake=1;snd.chop();this.swings.push({x:t.x,y:t.y-12,t:0,dir:t.x<FIRE.x?1:-1});
  this.fx.puff(t.x,t.y-8,'#e8c692',5,80,2.6);this.fx.puff(t.x+rand(-10,10),t.y-rand(18,40),'#fff',3,30,3);
  t.logs--;this.fly.push({x0:t.x,y0:t.y-14,k:'log',v:.7,t:0,d:.3+t.d/520});if(t.logs<=0)this.fell(t)},
 handGrab(o){if(this.handT>0)return;this.handT=.16;this.started=true;o.left--;o.pop=.6;snd.log();this.fly.push({x0:o.x,y0:o.y-16,k:o.kind==='coal'?'coal':'log',v:o.kind==='coal'?1.5:1,t:0,d:.3+o.d/520});
  if(o.left<=0){this.fx.text(o.x,o.y-40,'Used up','#fff',15);this.fx.puff(o.x,o.y-8,'#fff',8,60,5)}},
 hitBear(){const b=this.bear;if(this.handT>0)return;this.handT=.16;b.hp--;b.hit=1;tn(240,.08,'triangle',.06,120);this.fx.burst(b.x,b.y-22,['#fff','#dbe9fb'],12,170);this.fx.puff(b.x,b.y-22,'#fff',5,50,5);
  const a=Math.atan2(b.y-FIRE.y,b.x-FIRE.x);b.x+=Math.cos(a)*16;b.y+=Math.sin(a)*16;
  if(b.hp<=0){b.st='flee';b.a=a;b.tgt=null;sfx.go();this.fx.text(clamp(b.x,60,this.WW-60),clamp(b.y,150,this.WH-80)-52,'Scared off!','#fff',18,1.2)}else if(b.st==='charge'){b.st='prowl';b.t=1.6;b.tgt=null}},
 thawItem(o){o.thawed=true;o.pop=1;snd.freeze();this.fx.burst(o.x,o.y-16,['#bfe6ff','#fff','#8fd0ff'],16,170);this.fx.ring(o.x,o.y-12,26,'#fff');
  if(o.kind==='crate'){o.gone=true;this.heat(6,0,0,true,true);sfx.size();this.fx.text(clamp(o.x,70,this.WW-70),o.y-46,'Supplies! +60','#ffe08a',18,1.5)}
  else this.fx.text(clamp(o.x,70,this.WW-70),o.y-50,o.kind==='coal'?'Coal pile found!':'Wood stack found!','#fff',16,1.5)},
 canPlace(x,y){const d=dF(x,y);return d<this.Rv-16&&d>50&&(this.bigM||(y>150&&y<600&&x>34&&x<348))&&this.b.every(b=>Math.hypot(b.x-x,b.y-y)>54)&&this.items.every(o=>o.gone||Math.hypot(o.x-x,o.y-y)>40)},
 build(){const p=this.place,b={type:p.type,x:p.x,y:p.y,pop:1,frozen:false};this.b.push(b);this.pool=this.pool.filter(t=>t!==p.type);this.cards=null;this.place=null;this.pdrag=false;
  for(const t of this.trees)if(t.alive&&Math.hypot(t.x-b.x,t.y-b.y+8)<30){t.alive=false;t.fall=1;t.gone=true}
  snd.build();this.shake=.15;this.fx.puff(b.x,b.y-16,'rgba(255,255,255,.95)',16,90,9);this.fx.burst(b.x,b.y-30,['#b0773f','#e8c692','#fff'],14,150);this.fx.text(clamp(b.x,90,this.WW-90),b.y-74,BINFO[b.type].name+' built!','#fff',18);
  if(b.type==='hut'){this.spawn(b.x,b.y+6);this.fx.text(clamp(b.x,90,this.WW-90),b.y-94,'+1 worker','#ffe08a',16,1.4)}},
 cardRect(i){const n=this.cards.length,w=118,gap=8,x0=(LW-n*w-(n-1)*gap)/2;return{x:x0+i*(w+gap),y:616,w,h:118}},
 setPlace(p){const pl=this.place;if(p.y>606)return;const w=this.toW({x:clamp(p.x,20,this.WW-20),y:p.y-26});pl.x=w.x;pl.y=w.y;pl.touched=true;pl.valid=this.canPlace(pl.x,pl.y)},
 badgeY(o){return o.y-52},
 down(p){
  if(this.over||this.phase!=='play'||this.intro>.8)return;
  if(this.cards){for(let i=0;i<this.cards.length;i++){const r=this.cardRect(i);if(p.x>r.x&&p.x<r.x+r.w&&p.y>r.y&&p.y<r.y+r.h){
     let x=FIRE.x,y=FIRE.y+66;for(let k=0;k<24&&!this.canPlace(x,y);k++){const a=k*1.1,r2=62+k*3;x=FIRE.x+Math.cos(a)*r2;y=FIRE.y+Math.sin(a)*r2}
     this.place={type:this.cards[i],x,y,valid:this.canPlace(x,y),touched:false};this.pdrag=true;sfx.pop(3);return}}
   if(this.place){this.pdrag=true;this.setPlace(p)}return}
  p=this.toW(p);const k=1/this.z,b=this.bear;if(b.st!=='away'&&b.st!=='flee'&&Math.hypot(p.x-b.x,p.y-(b.y-18))<34*k){this.hitBear();return}
  for(const o of this.items)if(o.thawed&&!o.gone&&o.left>0&&Math.abs(p.x-o.x)<22*k&&Math.abs(p.y-this.badgeY(o))<15*k){this.assignTap(o);return}
  if(dF(p.x,p.y+10)<26*k){this.toggleHold();return}
  let best=null,bd=20*k;for(const s of this.ppl){const d=Math.hypot(p.x-s.x,p.y-(s.y-14));if(d<bd){bd=d;best=s}}
  if(best){if(best.st==='ice'&&dF(best.x,best.y)>this.reach()+6){sfx.nope();this.say('Too far out. Grow the circle to reach them.');return}
   this.drag={s:best,ice:best.st==='ice',node:best.node,sx:p.x,sy:p.y,ox:best.x-p.x,oy:best.y-p.y,moved:false};return}
  for(const o of this.items)if(o.thawed&&!o.gone&&o.left>0&&Math.hypot(p.x-o.x,p.y-o.y+12)<28*k){this.handGrab(o);return}
  const t=this.hitT(p,22*k);if(t){if(t.d>this.reach()){if(this.farT<=0){this.farT=1.2;sfx.nope();this.say('Too deep in the snow. Grow the circle first.')}}else this.handChop(t)}},
 hitT(p,r){let b=null,bd=r;for(const t of this.trees){if(!t.alive)continue;const d=Math.hypot(p.x-t.x,(p.y-(t.y-22*t.sc/.65))*.7);if(d<bd){bd=d;b=t}}return b},
 move(p){if(this.pdrag&&this.place){this.setPlace(p);return}const d=this.drag;if(!d)return;p=this.toW(p);
  if(!d.moved&&Math.hypot(p.x-d.sx,p.y-d.sy)>9/this.z){d.moved=true;sfx.pop(4);if(d.ice)d.s.held=true;else{d.s.st='drag';d.s.slot=-1}}
  if(d.moved){d.s.x=clamp(p.x+d.ox,10,this.WW-10);d.s.y=clamp(p.y+d.oy,this.bigM?20:120,this.WH-20)}},
 dropNode(s){for(const o of this.items)if(o.thawed&&!o.gone&&o.left>0&&Math.hypot(s.x-o.x,s.y-o.y)<32)return o;return this.hitT({x:s.x,y:s.y-12},26)?FOREST:null},
 up(){if(this.pdrag){this.pdrag=false;const pl=this.place;if(pl&&pl.touched){if(pl.valid)this.build();else{sfx.nope();this.say('Buildings go on warm ground, clear of the fire')}}return}
  const d=this.drag;this.drag=null;if(!d)return;const s=d.s;
  if(d.ice){s.held=false;if(!d.moved)this.say('Drag them into the warm circle');else if(dF(s.x,s.y)<this.Rv-4)sfx.tap();return}
  if(!d.moved)return;const n=this.dropNode(s);
  if(n){this.hold=false;s.scared=0;this.assign(s,n);sfx.tap()}else if(dF(s.x,s.y)<50||this.hold){const l=s.load;this.idle(s);s.load=l}else this.assign(s,d.node||s.prev||FOREST)},
 stepW(s,dt,storm,ph){
  if(s.pop>0)s.pop=Math.max(0,s.pop-dt*4);s.moving=false;
  if(s.st==='ice'){
   if(!s.held&&!storm&&dF(s.x,s.y)<this.Rv-4){s.thawP+=dt/1.1;if(Math.random()<dt*14)this.fx.add({k:'puff',x:s.x+rand(-11,11),y:s.y-rand(0,30),vy:34,size:1.8,life:.45,c:'#9fdcff'});
    if(s.thawP>=1){s.thawP=0;s.pop=1;snd.freeze();this.fx.burst(s.x,s.y-16,['#bfe6ff','#fff','#8fd0ff'],16,170);this.fx.ring(s.x,s.y-12,24,'#fff');
     if(s.fresh){s.fresh=false;sfx.go();this.fx.text(clamp(s.x,80,this.WW-80),s.y-52,'Rescued! +1 worker','#fff',17,1.5)}else this.fx.text(s.x,s.y-46,'Thawed!','#fff',16);
     s.st='idle';this.toWork(s)}}
   else s.thawP=Math.max(0,s.thawP-dt);return}
  if(s.st==='drag')return;
  if(s.scared>0){s.scared-=dt;if(s.scared<=0&&s.st==='idle')this.toWork(s)}
  let tx,ty,near=3;
  if(s.st==='idle'){const a=SLOT[s.slot];tx=FIRE.x+Math.cos(a)*34;ty=FIRE.y+5+Math.sin(a)*24}
  else if(s.phase==='haul'){const d=this.dropFor(s);tx=d.x;ty=d.y+(d===FIRE?2:10);near=d===FIRE?30:16;s.drop=d}
  else{const n=s.node;
   if(n===FOREST){if(!s.tree||!s.tree.alive){s.tree=this.pickTree(s);if(!s.tree){this.idle(s);return}s.side=this.ppl.some(q=>q!==s&&q.tree===s.tree&&q.side===-1)?1:-1;s.phase='go'}tx=s.tree.x+s.side*12;ty=s.tree.y+3}
   else{if(n.left<=0){this.assign(s,FOREST);return}const a=s.id*2.4+1;tx=n.x+Math.cos(a)*21;ty=n.y+5+Math.sin(a)*7}}
  const ex=tx-s.x,ey=ty-s.y,d=Math.hypot(ex,ey),inside=dF(s.x,s.y)<this.Rv;
  if(d>near){const sp=(inside?110:84)*(this.has('cook')?1.3:1)*(s.load?.93:1)*(ph!=='calm'||this.hold||s.scared>0?1.25:1)*dt,m=Math.min(sp,d);s.x+=ex/d*m;s.y+=ey/d*m;s.walk+=dt*(inside?10:7);s.moving=true;if(Math.abs(ex)>2)s.dir=ex>0?1:-1;
   if(!inside&&Math.random()<dt*7)this.fx.puff(s.x,s.y,'rgba(255,255,255,.9)',1,14,3)}
  else if(s.st==='idle'){s.dir=s.x<FIRE.x?1:-1}
  else if(s.phase==='haul'){this.deposit(s,s.drop);s.phase='go'}
  else if(s.phase==='go'){s.phase='work';s.wt=0;s.sw=0}
  else{const n=s.node;s.wt+=dt;
   if(n===FOREST){const t=s.tree;s.dir=-s.side;const o=s.sw;s.sw+=dt/.46;
    if(o<.55&&s.sw>=.55){t.shake=1;snd.chop();this.fx.puff(t.x+s.side*5,t.y-8,'#e8c692',4,70,2.4);this.fx.puff(t.x+rand(-10,10),t.y-rand(18,40),'#fff',3,30,3);t.logs--;s.load={k:'log',v:.6};if(t.logs<=0)this.fell(t)}
    if(s.sw>=.8&&s.load){s.phase='haul';s.tree=null}}
   else if(s.wt>=(n.kind==='coal'?.7:.45)){n.left--;n.pop=.6;s.load=n.kind==='coal'?{k:'coal',v:1.5}:{k:'log',v:.9};s.phase='haul';snd.log();if(n.left<=0){this.fx.text(n.x,n.y-40,'Used up','#fff',15);this.fx.puff(n.x,n.y-8,'#fff',8,60,5)}}}
  if(s.st==='idle'&&s.load&&dF(s.x,s.y)<42)this.deposit(s,FIRE);
  if(storm&&dF(s.x,s.y)>Math.min(SAFE,this.Rv)){s.expo+=dt;if(s.expo>this.P.expo){if(s.node)s.prev=s.node;s.st='ice';s.load=null;s.tree=null;s.node=null;s.slot=-1;s.expo=0;s.thawP=0;s.scared=0;snd.freeze();this.shake=.3;this.fx.ring(s.x,s.y-16,24,'#bfe6ff');this.fx.text(s.x,s.y-46,'Frozen!','#bfe6ff',17,1.1)}}else s.expo=Math.max(0,s.expo-dt)},
 stepBear(dt,storm){const b=this.bear;if(b.hit>0)b.hit-=dt*4;
  if(b.st==='away'){if(this.started&&this.t>=b.next&&!storm&&this.ppl.some(s=>s.st==='job')){b.st='prowl';b.hp=this.P.bearHp;b.t=0;b.a=rand(0,TAU);b.spin=Math.random()<.5?-1:1;b.x=FIRE.x+Math.cos(b.a)*Math.min(this.far,this.Rv+260);b.y=FIRE.y+Math.sin(b.a)*Math.min(this.far,this.Rv+260);tn(95,.5,'sawtooth',.05,60);this.fxS.text(LW/2,176,'A bear is prowling!','#fff',20,1.6)}return}
  let tx,ty,sp=66;const orbit=Math.max(this.Rv+46,112);
  if(b.st==='charge'){const s=b.tgt;if(!s||s.st!=='job'||dF(s.x,s.y)<this.Rv-2||storm){b.st='prowl';b.t=0;b.tgt=null}
   else if(Math.hypot(s.x-b.x,s.y-b.y)<15){if(s.node)s.prev=s.node;this.idle(s);s.load=null;s.scared=this.P.scare;this.shake=.3;tn(120,.3,'sawtooth',.05,70);sfx.nope();this.fx.text(s.x,s.y-48,'Yikes!','#ffd27a',17,1);this.fx.burst(s.x,s.y-16,['#fff','#ffd27a'],8,140);b.st='prowl';b.t=-1.5;b.tgt=null}
   else{tx=s.x;ty=s.y;sp=this.P.bearSp}}
  if(b.st==='flee'){tx=FIRE.x+Math.cos(b.a)*(this.far+130);ty=FIRE.y+Math.sin(b.a)*(this.far+130);sp=210;if(dF(b.x,b.y)>Math.min(this.far+10,this.Rv+270)){b.st='away';b.next=this.t+this.P.bearGap;return}}
  else if(b.st==='prowl'){b.a+=dt*.32*b.spin;tx=FIRE.x+Math.cos(b.a)*orbit;ty=FIRE.y+Math.sin(b.a)*orbit;b.t+=dt;
   if(b.t>this.P.bearWait&&!storm){let best=null,bd=200;for(const s of this.ppl){if(s.st!=='job'||dF(s.x,s.y)<this.Rv+6)continue;const d=Math.hypot(s.x-b.x,s.y-b.y);if(d<bd){bd=d;best=s}}
    if(best){b.st='charge';b.tgt=best;tn(110,.35,'sawtooth',.05,70)}else b.t=2}}
  const ex=tx-b.x,ey=ty-b.y,d=Math.hypot(ex,ey)||1,m=Math.min(sp*dt,d);b.x+=ex/d*m;b.y+=ey/d*m;b.walk+=dt*(sp>100?13:7);if(Math.abs(ex)>3)b.dir=ex>0?1:-1;
  const r=dF(b.x,b.y);if(b.st!=='flee'&&r<this.Rv+14&&r>0){const k=(this.Rv+14)/r;b.x=FIRE.x+(b.x-FIRE.x)*k;b.y=FIRE.y+(b.y-FIRE.y)*k}},
 update(dt){
  this.tm+=dt;if(this.intro>0)this.intro-=dt;if(this.shake>0)this.shake-=dt;if(this.fireBump>0)this.fireBump=Math.max(0,this.fireBump-dt*4);
  this.handT-=dt;this.sndT-=dt;this.farT-=dt;
  this.fx.update(dt);this.fxS.update(dt);
  const[ph,left]=this.phaseNow(),play=this.phase==='play',storm=ph==='storm'&&play;
  this.stormK=lerp(this.stormK,storm?1:ph==='warn'&&play?.2:0,1-Math.exp(-dt*(storm?5:1.6)));
  const k=this.stormK,wx=30+k*520;
  for(const f of this.flakes){f.x+=(wx+Math.sin(this.tm*1.3+f.ph)*12)*dt*(.6+f.r*.25);f.y+=f.v*(1+k*2.6)*dt;if(f.y>LH+5){f.y=-5;f.x=rand(-80,LW)}if(f.x>LW+5){f.x=-5;f.y=rand(0,LH)}}
  this.z=lerp(this.z,this.bigM?clamp(186/(this.Rv+REACH+14),.6,1):1,1-Math.exp(-dt*2));
  const Rt=this.phase==='won'?this.far:this.phase==='lost'&&this.why==='fire'?0:R0+this.RK*this.H;this.Rv=lerp(this.Rv,Rt,1-Math.exp(-dt*(this.phase==='won'?2:3.5)));
  for(const t of this.trees){if(t.shake>0)t.shake-=dt*3.5;if(!t.alive&&t.fall<1)t.fall=Math.min(1,t.fall+dt/.5);t.thaw=clamp(t.thaw+(t.d<this.Rv-4?dt*2:-dt*1.2),0,1)}
  for(const b of this.b){if(b.pop>0)b.pop=Math.max(0,b.pop-dt*2.6);b.frozen=dF(b.x,b.y)>this.Rv+8}
  for(const o of this.items)if(o.pop>0)o.pop=Math.max(0,o.pop-dt*2.5);
  for(const s of this.swings)s.t+=dt/.22;this.swings=this.swings.filter(s=>s.t<1);
  for(const f of this.fly){f.t+=dt/f.d;if(f.t>=1){f.done=true;if(play)this.heat(f.v,FIRE.x,FIRE.y-52,f.k==='coal')}}this.fly=this.fly.filter(f=>!f.done);
  const fl=this.flame=clamp(.22+.78*this.H/this.GOAL,0,1)*(this.H>0?1:0);
  this.sparkT-=dt;if(fl>0&&this.sparkT<=0){this.sparkT=rand(.06,.22)/fl;this.fx.add({k:'puff',x:FIRE.x+rand(-8,8),y:FIRE.y-14-fl*26,vx:rand(-14,14)+k*90,vy:-rand(40,90),size:rand(1,2),life:rand(.5,1),c:'#ffc55a'})}
  if(this.has('cook')&&Math.random()<dt*5){const b=this.b.find(x=>x.type==='cook');this.fx.add({k:'puff',x:b.x+14,y:b.y-52,vx:rand(-5,5)+k*70,vy:-24,size:3,life:1.2,c:'rgba(235,238,245,.6)'})}
  if(!play){this.endT+=dt;if(this.phase==='won'){for(const o of this.items)if(!o.thawed&&this.Rv>o.d)this.thawItem(o);this.hold=true;for(const s of this.ppl){if(s.st==='job')this.idle(s);this.stepW(s,dt,false,'calm')}if(this.endT>2&&!this.over)this.win()}else if(this.endT>1.3&&!this.over)this.lose();return}
  if(this.cards)return;
  if(this.started)this.t+=dt;
  for(const s of this.storms){if(!s.warned&&this.t>=s.at-WARN){s.warned=true;snd.warn();this.shake=.2}if(!s.hit&&this.t>=s.at){s.hit=true;snd.storm();this.shake=.5}
   if(s.hit&&!s.done&&this.t>=s.at+STORM){s.done=true;sfx.go();this.fxS.text(LW/2,170,'The blizzard has passed','#fff',20,1.6);if(this.hold)this.toggleHold()}}
  if(ph==='warn'){const n=Math.ceil(left);if(n!==this.tickN){this.tickN=n;if(n<=5)sfx.tick()}}
  if(this.started)this.H-=((DK0+DK1*this.P.dk*Math.min(this.H,this.cap))*(this.has('fence')?.6:1)+(storm?(this.has('fence')?.5:1)*this.P.storm:0))*dt;
  this.peak=Math.max(this.peak,this.H);
  for(const o of this.items)if(!o.thawed&&this.Rv>o.d+3)this.thawItem(o);
  for(const s of this.ppl)this.stepW(s,dt,storm,ph);
  this.stepBear(dt,storm);
  if(this.ms<this.MS.length&&this.H>=this.MS[this.ms]&&this.pool.length){this.ms++;this.cards=this.pool.slice(0,3);this.place=null;if(this.drag){const s=this.drag.s;s.held=false;if(s.st==='drag')this.toWork(s);this.drag=null}sfx.size();return}
  if(this.H>=this.GOAL){this.phase='won';this.endT=0;sfx.size();this.fx.ring(FIRE.x,FIRE.y,80,'#ffe08a');return}
  if(this.H<=0){this.H=0;this.phase='lost';this.why='fire';this.endT=0;this.shake=.5;snd.storm();return}
  if(this.t>=this.limit){this.phase='lost';this.why='time';this.endT=0;this.shake=.5;snd.storm();return}
  this.hints(ph);
  const ice=this.ppl.filter(s=>s.st==='ice'&&!s.fresh).length,w=this.ppl.filter(s=>s.st!=='ice').length;setSub((this.arc?'':`Level ${this.level} · `)+`${w} worker${w===1?'':'s'}`+(ice?` · ${ice} frozen`:''));
  if(ph==='storm')setPill('Blizzard!',true);else if(ph==='warn')setPill(`Storm ${Math.ceil(left)}s`,true);else setPill(`${Math.ceil(this.limit-this.t)}s`,this.limit-this.t<15);
 },
 hints(ph){const R=this.reach(),b=this.bear,work=this.ppl.some(s=>s.st==='job'),grab=this.ppl.find(s=>s.st==='ice'&&!s.held&&dF(s.x,s.y)<R+6&&dF(s.x,s.y)>=this.Rv-4),tree=this.front();
  const pile=this.items.find(o=>o.thawed&&!o.gone&&o.left>0&&!this.count(o)&&o.kind==='coal')||this.items.find(o=>o.thawed&&!o.gone&&o.left>0&&!this.count(o)),nW=this.ppl.filter(s=>s.st!=='ice').length;
  let h='Keep chopping to push the circle out to the next survivor',at=null;
  if(b.st==='charge'){h='Bear! Tap it to drive it off';at=b}
  else if(ph==='storm')h=this.ppl.some(q=>q.st==='job')?'Blizzard! Tap the fire or your workers freeze':'Blizzard! Keep the fire fed by hand';
  else if(ph==='warn'){if(work){h='Blizzard coming! Tap the fire to call everyone in';at=FIRE}else h='Everyone is by the fire. Keep chopping by hand'}
  else if(!this.started){h='Tap a tree to chop it. Every log feeds the fire';at=tree}
  else if(grab){h=grab.fresh?'Drag the frozen survivor into the warm circle':'Drag your frozen worker back into the circle';at=grab}
  else if(this.hold){h='Tap the fire to send everyone back to work';at=FIRE}
  else if(b.st==='prowl'&&b.t>1.5)h='A bear is circling. Tap it to scare it away';
  else if(this.H<9)h='The fire is nearly out! Chop, chop, chop';
  else if(pile&&nW>=2)h=`Drag a worker onto the ${pile.kind==='coal'?'coal pile':'wood stack'} for bigger loads`;
  else if(pile)h=`Tap the ${pile.kind==='coal'?'coal pile':'wood stack'} to grab a load yourself`;
  else if(this.H>this.GOAL*.8)h='Almost there. Push the heat to the flag!';
  this.hintTxt=h;this.hintAt=this.level===1&&!this.arc&&(this.chops<3||at!==tree)?at:null},
 stars(){const u=this.t/this.limit;return u<.62?3:u<.84?2:1},
 win(){this.over=true;const stars=this.stars(),n=this.ppl.filter(s=>s.st!=='ice'||!s.fresh).length;sfx.win();this.fxS.confetti();
  if(this.arc){AP.arcade.end(true,60+stars*40);return}
  const sk=this.bigM?'campStarsBig':'campStars',st=store.get(sk,{});st[this.level]=Math.max(st[this.level]||0,stars);store.set(sk,st);
  const sec=Math.round(this.t);this.level++;store.set(this.lk(),this.level);
  modal({title:'Camp is warm!',stars,text:`The whole clearing thawed in ${sec} seconds, with ${n} survivors around the fire.`+(stars<3?' Finish faster for more stars.':''),btns:[{t:'Next camp',p:1,f:()=>this.setup()},{t:'Menu',f:()=>location.hash=''}]})},
 lose(){this.over=true;sfx.lose();if(this.arc){AP.arcade.end(false);return}
  modal({title:this.why==='fire'?'The fire went out':'The deep freeze hit',text:this.why==='fire'?'With no heat the snow closed back in. Keep chopping by hand whenever your workers are frozen, scared or sheltering. In a blizzard only the ring by the fire is safe.':`The camp only got to ${Math.round(-70+40*this.peak/this.GOAL)}°. Thaw survivors early by dragging them in, and move workers onto coal.`,btns:[{t:'Retry camp',p:1,f:()=>this.setup()},{t:'Menu',f:()=>location.hash=''}]})},

 drawPerson(g,s,lift){const tm=this.tm,x=s.x,y=s.y,ice=s.st==='ice',far=ice&&!lift&&dF(x,y)>this.reach()+6;
  const fr=s.moving?1+Math.floor(s.walk)%2:0,bob=s.moving?Math.abs(Math.sin(s.walk*1.57))*1.5:s.st==='idle'?(s.scared>0?Math.sin(tm*40)*.8:Math.sin(tm*2.4+s.ph)*.5):0,sc=.84*(lift?1.2:1)*(1+s.pop*.3);
  g.fillStyle='rgba(40,55,110,.25)';ell(g,x+2,y+1,8*(lift?.8:1),3*(lift?.8:1));
  g.save();g.translate(x,y-bob-(lift?12:0));g.scale(s.dir*sc,sc);
  if(s.st==='job'&&s.phase==='work'&&s.node===FOREST&&!s.moving){const u=Math.min(1,s.sw),a=u<.55?lerp(-1.9,.5,smooth(u/.55)):lerp(.5,-1.2,(u-.55)/.45);
   g.save();g.translate(7,-18);g.rotate(a);axe(g);g.restore()}
  if(s.load)loadOn(g,s.load.k);
  blit(g,personSpr(s.c,fr,ice),0,0);if(ice&&s.thawP>0){g.globalAlpha=s.thawP;blit(g,personSpr(s.c,0,false),0,0);g.globalAlpha=1}g.restore();
  if(ice){const q=1-s.thawP*.5,ly=y-(lift?12:0);g.globalAlpha=1-s.thawP*.6;iceBlock(g,x,ly,26*q,36*q);g.globalAlpha=1;
   const by=ly-58+Math.sin(tm*3+s.ph)*2;if(far){g.globalAlpha=.55}bubble(g,x,by,'#fff',40);txt(g,'Help!',x,by+.5,11,far?'#8aa0c0':'#2f6fd0');g.globalAlpha=1;
   if(!far&&!lift&&!s.thawP&&this.phase==='play'){g.strokeStyle=`rgba(255,255,255,${.5+.4*Math.sin(tm*6)})`;g.lineWidth=2;g.setLineDash([5,4]);g.lineDashOffset=-tm*20;g.beginPath();g.ellipse(x,y-14,19,25,0,0,TAU);g.stroke();g.setLineDash([])}}
  else if(s.scared>0&&s.st==='idle'){label(g,'!',x+10,y-40,15,'#ffd27a','#2b1d3a',3)}
  else if(s.expo>.05){g.fillStyle='#bfe6ff';for(let i=0;i<3;i++){const a=tm*8+i*2.1;dot(g,x+Math.cos(a)*13,y-18+Math.sin(a*1.3)*9,1.5)}}
  if(this.bear.tgt===s)label(g,'!',x,y-46+Math.sin(tm*14)*2,20,'#ff5a6e','#fff',4)},
 drawItem(g,o){if(o.gone)return;const k=1+Math.sin(o.pop*Math.PI)*.2;
  g.save();g.translate(o.x,o.y);g.scale(k,k);
  if(o.kind==='crate')blit(g,crateS,0,0);
  else if(o.left>0){const s=o.kind==='coal'?coalS:woodS,q=.62+.38*o.left/(o.kind==='coal'?9:7);blit(g,s,0,0,q)}
  else{g.fillStyle='rgba(60,40,30,.25)';ell(g,0,0,16,5)}
  g.restore();
  if(!o.thawed)iceBlock(g,o.x,o.y,44,o.kind==='crate'?32:30)},
 drawBadges(g){const tm=this.tm;
  for(const o of this.items){if(o.gone||!o.thawed||o.left<=0)continue;const by=this.badgeY(o)+Math.sin(tm*3+o.id)*2,n=this.count(o);bubble(g,o.x,by,n?'#3fbf6f':'#5b6f9c',36);manIcon(g,o.x-7,by,'#fff');txt(g,String(n),o.x+8,by+1,14,'#fff')}},
 drawBear(g){const b=this.bear,tm=this.tm;if(b.st==='away')return;const bob=Math.abs(Math.sin(b.walk))*2.2,k=1+Math.max(0,b.hit)*.15,ch=b.st==='charge';
  g.fillStyle=ch?`rgba(255,60,80,${.3+.15*Math.sin(tm*12)})`:'rgba(30,40,95,.4)';ell(g,b.x,b.y-18,34,27);g.strokeStyle=ch?'#ff5a6e':'rgba(255,255,255,.85)';g.lineWidth=2.5;g.setLineDash([6,5]);g.lineDashOffset=-tm*22;g.beginPath();g.ellipse(b.x,b.y-18,34,27,0,0,TAU);g.stroke();g.setLineDash([]);
  g.save();g.translate(b.x,b.y-bob);g.scale(b.dir*k*.95,k*.95);blit(g,bearS[Math.floor(b.walk/1.57)%2],0,0);g.restore();
  if(b.st!=='flee'){for(let i=0;i<this.P.bearHp;i++){g.fillStyle=i<b.hp?'#ff5a6e':'rgba(30,25,60,.35)';dot(g,b.x-8+i*8,b.y-48-bob,3)}
   if(b.st==='charge')label(g,'GRR!',b.x,b.y-62+Math.sin(tm*16)*2,15,'#fff','#c8304d',4)}},
 drawBuilding(g,b,ghost){const k=b.pop>0?1+Math.sin(b.pop*Math.PI)*.18:1,tm=this.tm;
  g.save();g.translate(b.x,b.y);g.scale(.6*k,.6*(2-k));if(ghost){g.globalAlpha=.75}
  blit(g,BS[b.type==='hut'?'shel':b.type],0,0);
  if(b.type==='cook'&&!b.frozen&&!ghost){g.fillStyle=`rgba(255,${190+Math.sin(tm*9)*20|0},80,.95)`;rr(g,16,-32,13,11,1.5);g.fill()}
  g.restore();g.globalAlpha=1;
  if(b.frozen&&!ghost){iceBlock(g,b.x,b.y,62,50);txt(g,'frozen',b.x,b.y+12,10.5,'#2f6fd0')}},
 drawTop(g,ph,left){const tm=this.tm,x0=30,x1=370,y=68,u=clamp(this.t/this.limit,0,1);
  g.fillStyle='rgba(20,24,60,.3)';rr(g,x0-12,y-5,x1-x0+24,15,7.5);g.fill();g.fillStyle='#232a5c';rr(g,x0-12,y-7,x1-x0+24,14,7);g.fill();
  for(const s of this.storms){const a=x0+(x1-x0)*(s.at-WARN)/this.limit,b=x0+(x1-x0)*(s.at+STORM)/this.limit,c=x0+(x1-x0)*s.at/this.limit;g.fillStyle='rgba(255,90,90,.35)';g.fillRect(a,y-5,c-a,10);g.fillStyle=s.done?'#5b659c':'#bfe6ff';g.fillRect(c,y-5,b-c,10)}
  const gr=g.createLinearGradient(x0,0,x1,0);gr.addColorStop(0,'#ffb46b');gr.addColorStop(.6,'#b98df0');gr.addColorStop(1,'#6fb6ff');g.fillStyle=gr;g.globalAlpha=.9;rr(g,x0-10,y-3,Math.max(8,(x1-x0)*u+10),6,3);g.fill();g.globalAlpha=1;
  g.fillStyle='#ffb02e';dot(g,x0-12,y,8.5);g.fillStyle='#ffe07a';dot(g,x0-12,y,5.6);
  g.fillStyle='#bfe6ff';dot(g,x1+12,y,8.5);g.strokeStyle='#2f6fd0';g.lineWidth=1.6;g.lineCap='round';for(let i=0;i<3;i++){const a=i*Math.PI/3;g.beginPath();g.moveTo(x1+12-Math.cos(a)*5,y-Math.sin(a)*5);g.lineTo(x1+12+Math.cos(a)*5,y+Math.sin(a)*5);g.stroke()}
  for(const s of this.storms){if(s.done)continue;const c=x0+(x1-x0)*(s.at+STORM/2)/this.limit;g.strokeStyle='#fff';g.lineWidth=1.6;for(let i=0;i<3;i++){const a=i*Math.PI/3+tm*.6;g.beginPath();g.moveTo(c-Math.cos(a)*5.5,y-15-Math.sin(a)*5.5);g.lineTo(c+Math.cos(a)*5.5,y-15+Math.sin(a)*5.5);g.stroke()}}
  const kx=x0+(x1-x0)*u;g.fillStyle='rgba(255,255,255,.35)';dot(g,kx,y,8+Math.sin(tm*5));g.fillStyle='#fff';dot(g,kx,y,5);
  /* crew chip: who is thawed, who is still out there */
  const n=this.ppl.length,w=Math.max(70,n*15+22);if(n){chip(g,14,86,w);this.ppl.forEach((s,i)=>{if(s.st==='ice'){g.fillStyle='#cfe6ff';dot(g,30+i*15,98,6.2);g.strokeStyle='#8fc4f5';g.lineWidth=1.3;g.beginPath();g.arc(30+i*15,98,6.2,0,TAU);g.stroke()}else head(g,30+i*15,98,s.c,6)})}
  if(this.hold&&this.phase==='play'){const p=.5+.5*Math.sin(tm*6);chip(g,24+w,86,118);txt(g,'Holding at the fire',83+w,99,11.5,p>.5?'#d2384f':'#6a5a40')}
  if(ph!=='calm'){const p=.5+.5*Math.sin(tm*10),w2=ph==='storm'?212:250,s=1+(ph==='warn'?p*.04:0);g.save();g.translate(LW/2,136);g.scale(s,s);g.fillStyle='rgba(30,20,50,.3)';rr(g,-w2/2,-14,w2,34,17);g.fill();g.fillStyle=ph==='storm'?'#2f6fd0':`rgb(255,${60+p*40|0},${78+p*30|0})`;rr(g,-w2/2,-17,w2,34,17);g.fill();
   label(g,ph==='storm'?`BLIZZARD!  ${Math.ceil(left)}`:`BLIZZARD IN ${Math.ceil(left)} · CALL THEM IN`,0,1,ph==='storm'?19:15,'#fff','#2b1d3a',0);g.restore()}},
 drawThermo(g){const{x,top,bot}=TH,tm=this.tm,f=clamp(this.H/this.GOAL,0,1),sh=this.stormK>.5?Math.sin(tm*40)*1.2:0,gy=top+16,temp=Math.round(-70+40*this.H/this.GOAL);
  g.save();g.translate(sh,0);g.fillStyle='rgba(30,30,70,.25)';rr(g,x-16,top-18,32,bot-top+64,16);g.fill();g.fillStyle='#fffdf6';rr(g,x-16,top-21,32,bot-top+64,16);g.fill();
  g.fillStyle='#dfe6f2';rr(g,x-6,top-8,12,bot-top+8,6);g.fill();dot(g,x,bot+8,12);
  const c=`rgb(${lerp(70,255,f)|0},${lerp(150,110,f)|0},${lerp(255,50,f)|0})`,my=lerp(bot-6,gy,f);g.fillStyle=c;dot(g,x,bot+8,9*(1+this.fireBump*.15));rr(g,x-3.5,my,7,bot-my+6,3.5);g.fill();g.fillStyle='rgba(255,255,255,.55)';dot(g,x-3,bot+5,2.6);
  g.strokeStyle='#aab4c8';g.lineWidth=1.2;for(let i=0;i<=8;i++){const y=lerp(bot-6,gy,i/8);g.beginPath();g.moveTo(x+7,y);g.lineTo(x+(i%2?10:12),y);g.stroke()}
  for(let i=this.ms;i<this.MS.length;i++){const y=lerp(bot-6,gy,this.MS[i]/this.GOAL);g.fillStyle='#f2a531';g.beginPath();g.moveTo(x-13,y-4);g.lineTo(x-7,y);g.lineTo(x-13,y+4);g.fill()}
  g.strokeStyle='#7c4d28';g.lineWidth=1.8;g.beginPath();g.moveTo(x-11,gy+2);g.lineTo(x-11,gy-13);g.stroke();g.fillStyle='#ff4f6d';g.beginPath();g.moveTo(x-11,gy-13);g.lineTo(x+1,gy-9.5);g.lineTo(x-11,gy-6);g.fill();
  g.fillStyle='rgba(30,30,70,.25)';rr(g,x-27,bot+26,46,22,11);g.fill();g.fillStyle=f>.6?'#ff7a45':'#2f8fe0';rr(g,x-27,bot+23.5,46,22,11);g.fill();txt(g,temp+'°',x-4,bot+35.5,14.5,'#fff');g.restore()},
 drawCards(g){const tm=this.tm,pl=this.place;
  g.fillStyle='rgba(20,18,45,.55)';g.fillRect(0,566,LW,LH-566);label(g,pl?'Tap warm ground to place it':'Heat milestone! Pick a building',LW/2,592,17,'#fff','#2b1d3a',4);
  this.cards.forEach((c,i)=>{const r=this.cardRect(i),sel=pl&&pl.type===c,up=sel?-6:Math.sin(tm*3+i)*1.5;g.save();g.translate(0,up);
   g.fillStyle='rgba(20,18,45,.4)';rr(g,r.x,r.y+5,r.w,r.h,14);g.fill();g.fillStyle=sel?'#ffd75e':'#fffdf6';rr(g,r.x,r.y,r.w,r.h,14);g.fill();g.fillStyle=sel?'#fff6cf':'#e6f1fb';rr(g,r.x+5,r.y+5,r.w-10,62,10);g.fill();
   g.save();g.translate(r.x+r.w/2,r.y+62);g.scale(.62,.62);blit(g,BS[c==='hut'?'shel':c],0,0);g.restore();
   txt(g,BINFO[c].name,r.x+r.w/2,r.y+81,14.5,'#2b1d3a');g.font='700 10.5px Nunito,system-ui,sans-serif';g.fillStyle='#6a5a40';g.fillText(BINFO[c].fx,r.x+r.w/2,r.y+99,r.w-8);g.restore()})},
 draw(g){
  const tm=this.tm,[ph,left]=this.phaseNow(),k=this.stormK,fl=this.flame||0,R=Math.max(0,this.Rv),play=this.phase==='play';
  const z=this.z;g.fillStyle='#e6f0fa';g.fillRect(0,0,LW,LH);
  g.save();if(this.shake>0)g.translate(Math.sin(tm*70)*this.shake*7,Math.cos(tm*53)*this.shake*4);
  g.save();g.translate(200,400);g.scale(z,z);g.translate(-FIRE.x,-FIRE.y);g.drawImage(this.bgS.c,0,0,this.WW,this.WH);
  /* the warm circle: thawed earth with a slushy rim */
  if(R>3){g.fillStyle='rgba(110,150,210,.28)';ringPath(g,R+9,tm);g.fill();g.save();ringPath(g,R,tm);g.clip();blit(g,dirtS,FIRE.x,FIRE.y,Math.max(1,(R+10)/205));
   const eg=g.createRadialGradient(FIRE.x,FIRE.y,R*.55,FIRE.x,FIRE.y,R+4);eg.addColorStop(0,'rgba(255,255,255,0)');eg.addColorStop(.86,'rgba(235,225,225,.18)');eg.addColorStop(1,'rgba(245,250,255,.85)');g.fillStyle=eg;g.fillRect(FIRE.x-R-8,FIRE.y-R-8,R*2+16,R*2+16);g.restore();
   g.strokeStyle='rgba(255,255,255,.9)';g.lineWidth=3;ringPath(g,R,tm);g.stroke();
   g.globalCompositeOperation='lighter';const wg=g.createRadialGradient(FIRE.x,FIRE.y-8,4,FIRE.x,FIRE.y-8,R*.9+20);wg.addColorStop(0,`rgba(255,160,60,${.3*fl+.08})`);wg.addColorStop(1,'rgba(255,120,30,0)');g.fillStyle=wg;g.fillRect(FIRE.x-R-30,FIRE.y-R-30,R*2+60,R*2+60);g.globalCompositeOperation='source-over'}
  if(this.place){const pl=this.place,p=.5+.5*Math.sin(tm*6);g.strokeStyle=`rgba(255,255,255,${.5+.4*p})`;g.lineWidth=2.5;g.setLineDash([8,6]);g.lineDashOffset=-tm*24;g.beginPath();g.arc(FIRE.x,FIRE.y,Math.max(0,R-16),0,TAU);g.stroke();g.setLineDash([]);
   g.fillStyle=pl.valid?'rgba(80,210,120,.4)':'rgba(255,70,90,.4)';ell(g,pl.x,pl.y-3,34,13)}
  const dg=this.drag&&this.drag.moved?this.drag.s:null,rc=this.reach();
  if(dg&&dg.st==='ice'){g.fillStyle=`rgba(255,190,90,${.16+.1*Math.sin(tm*7)})`;ringPath(g,R,tm);g.fill()}
  const items=[];
  for(const t of this.trees){if(t.gone)continue;items.push([t.y,()=>{const s=t.sc;if(t.alive||t.fall<1){g.save();g.translate(t.x,t.y);if(t.alive)g.rotate(Math.sin(t.shake*18)*t.shake*.09+Math.sin(tm*1.2+t.x)*.012*(1+k*5));else{g.globalAlpha=1-t.fall*t.fall;g.rotate(smooth(t.fall)*1.5*(t.x<FIRE.x?-1:1))}
     if(t.thaw<1)blit(g,treeS,0,0,s);if(t.thaw>0){const a=g.globalAlpha;g.globalAlpha=a*t.thaw;blit(g,treeG,0,0,s);g.globalAlpha=a}g.restore();g.globalAlpha=1}
    if(!t.alive)blit(g,stumpS,t.x,t.y,s*.9)}])}
  for(const o of this.items)items.push([o.y,()=>this.drawItem(g,o)]);
  for(const b of this.b)items.push([b.y,()=>this.drawBuilding(g,b)]);
  items.push([FIRE.y,()=>{const bp=1+this.fireBump*.14;blit(g,fireS,FIRE.x,FIRE.y);if(fl>.02){g.save();g.translate(FIRE.x,FIRE.y-3);g.scale(bp,bp);bonfire(g,0,0,fl,tm,k*.5);g.restore()}}]);
  for(const s of this.ppl)if(s!==dg)items.push([s.y,()=>this.drawPerson(g,s,false)]);
  if(this.place)items.push([this.place.y,()=>this.drawBuilding(g,{type:this.place.type,x:this.place.x,y:this.place.y,pop:0},true)]);
  items.sort((a,b)=>a[0]-b[0]);for(const it of items)it[1]();
  this.drawBear(g);
  /* how far your own hands reach */
  if(play&&this.started){g.strokeStyle='rgba(255,255,255,.4)';g.lineWidth=1.6;g.setLineDash([3,7]);g.lineDashOffset=tm*10;g.beginPath();g.arc(FIRE.x,FIRE.y,rc,0,TAU);g.stroke();g.setLineDash([])}
  for(const f of this.fly){const u=smooth(clamp(f.t,0,1)),x=lerp(f.x0,FIRE.x,u),y=lerp(f.y0,FIRE.y-12,u)-Math.sin(u*Math.PI)*(30+f.d*40);g.save();g.translate(x,y);if(f.k==='coal'){g.fillStyle='#16161d';dot(g,0,0,5.5);g.fillStyle='#2c2d39';dot(g,-.5,-.6,4.6);g.fillStyle='#5d6378';ell(g,-1.6,-2,1.8,1.1)}else{g.rotate(f.t*9);g.scale(1.1,1.1);logShape(g)}g.restore()}
  for(const s of this.swings){const u=s.t,a=u<.55?lerp(-1.9,.6,smooth(u/.55)):.6;g.save();g.translate(s.x-s.dir*16,s.y-4);g.scale(s.dir*1.5,1.5);g.globalAlpha=1-Math.max(0,u-.7)/.3;g.rotate(a);axe(g);g.restore();g.globalAlpha=1}
  this.fx.draw(g);
  if(!this.over&&play)this.drawBadges(g);
  if(play&&this.H<9&&this.started)label(g,'Fire is dying!',FIRE.x,FIRE.y-40-fl*40+Math.sin(tm*8)*2,15,'#fff','#c8304d',4);
  if(dg){this.drawPerson(g,dg,true);const ins=dF(dg.x,dg.y)<R-4,n=dg.st==='ice'?null:this.dropNode(dg);label(g,dg.st==='ice'?(ins?'Let go to thaw':'Into the circle'):n===FOREST?'Chop':n?(n.kind==='coal'?'Haul coal':'Haul wood'):'Back to fire',dg.x,dg.y-78,15,'#fff','#2b1d3a',4)}
  g.restore();
  /* snow and whiteout */
  g.fillStyle='#fff';g.strokeStyle='rgba(255,255,255,.8)';g.lineCap='round';
  for(const f of this.flakes){if(k>.3){g.lineWidth=f.r*.8;g.beginPath();g.moveTo(f.x,f.y);g.lineTo(f.x-(8+k*22)*f.r*.5,f.y-(2+k*5));g.stroke()}else{g.globalAlpha=.55+.3*Math.sin(f.ph+tm);dot(g,f.x,f.y,f.r)}}g.globalAlpha=1;
  const wo=this.phase==='lost'?Math.min(1,this.endT/1.2):0,kk=Math.max(k,wo);
  if(kk>.02){g.fillStyle=`rgba(225,238,255,${kk*.3})`;g.fillRect(-10,-10,LW+20,LH+20);const v=g.createRadialGradient(200,400,Math.max(20,R*z*.7),200,400,R*z+260);v.addColorStop(0,'rgba(255,255,255,0)');v.addColorStop(1,`rgba(255,255,255,${kk*.8})`);g.fillStyle=v;g.fillRect(-10,-10,LW+20,LH+20)}
  if(ph!=='calm'&&play){g.strokeStyle=`rgba(255,225,140,${.6+.3*Math.sin(tm*8)})`;g.lineWidth=3;g.setLineDash([9,6]);g.lineDashOffset=-tm*26;g.beginPath();g.arc(200,400,SAFE*z,0,TAU);g.stroke();g.setLineDash([]);label(g,'safe by the fire',200,400+SAFE*z+12,12,'#fff','#2b1d3a',3)}
  if(ph==='warn'&&play){g.strokeStyle=`rgba(255,70,90,${.35+.3*Math.sin(tm*10)})`;g.lineWidth=10;g.strokeRect(0,0,LW,LH)}
  if(this.phase==='won')label(g,'Warm at last!',LW/2,250,40*smooth(clamp(this.endT/.5,0,1)),'#fff','#c96a2a',8);
  g.restore();
  /* UI */
  const tg=g.createLinearGradient(0,0,0,118);tg.addColorStop(0,'rgba(240,247,255,.95)');tg.addColorStop(.5,'rgba(240,247,255,.6)');tg.addColorStop(1,'rgba(240,247,255,0)');g.fillStyle=tg;g.fillRect(0,0,LW,118);
  this.drawTop(g,ph,left);this.drawThermo(g);
  if(this.cards&&play)this.drawCards(g);
  else if(!this.over&&play&&this.hintTxt){g.font='800 14px Nunito,system-ui,sans-serif';const w=Math.min(380,g.measureText(this.hintTxt).width+30),urgent=ph!=='calm'||this.H<9||this.bear.st==='charge';
   g.fillStyle='rgba(20,18,40,.3)';rr(g,LW/2-w/2,711,w,30,15);g.fill();g.fillStyle=urgent?'#3a1830':'rgba(28,26,58,.92)';rr(g,LW/2-w/2,708,w,30,15);g.fill();g.textAlign='center';g.textBaseline='middle';g.fillStyle=urgent?'#ffd9a0':'#fff';g.fillText(this.hintTxt,LW/2,723.5,370)}
  const h=this.hintAt;if(h&&!this.cards&&play&&!this.drag&&this.intro<=0)hand(g,200+(h.x-FIRE.x)*z+6,400+(h.y-FIRE.y)*z-(h===FIRE?8:18)*z,Math.max(0,Math.sin(tm*5)));
  this.fxS.draw(g);
  if(this.intro>0){const a=clamp(this.intro*2,0,1),s=1+Math.max(0,this.intro-1.1)*2;g.globalAlpha=a;g.save();g.translate(LW/2,270);g.scale(s,s);label(g,this.arc?'Warm the camp':'Camp '+this.level,0,0,this.arc?34:46,'#fff','#2b1d3a',9);g.restore();g.globalAlpha=1}
 },
 /* animated card picture for the menu (320x180) */
 art(g,t){
  const A=this._art||(this._art={bg:sprite(320,180,0,0,q=>snowGround(q,320,180),2),tr:Array.from({length:60},(_,i)=>{const x=(i*53)%330-4+((i*7)%11),y=14+((i*97)%170);return{x,y,sc:.42+(i%4)*.05}}).filter(o=>Math.hypot(o.x-150,(o.y-104)*1.25)>78).sort((a,b)=>a.y-b.y),fl:Array.from({length:36},(_,i)=>({x:(i*83)%330,y:(i*47)%190,r:1+(i%3)*.6}))});
  g.drawImage(A.bg.c,0,0,320,180);
  const fx=150,fy=104,R=58+5*Math.sin(t*.8);
  g.fillStyle='rgba(110,150,210,.28)';ell(g,fx,fy,R+6,R*.8+5);g.save();g.beginPath();g.ellipse(fx,fy,R,R*.8,0,0,TAU);g.clip();blit(g,dirtS,fx,fy);g.restore();g.strokeStyle='rgba(255,255,255,.9)';g.lineWidth=2.5;g.beginPath();g.ellipse(fx,fy,R,R*.8,0,0,TAU);g.stroke();
  g.globalCompositeOperation='lighter';const gr=g.createRadialGradient(fx,fy-8,2,fx,fy-8,70);gr.addColorStop(0,'rgba(255,170,60,.45)');gr.addColorStop(1,'rgba(255,120,30,0)');g.fillStyle=gr;g.fillRect(fx-80,fy-80,160,160);g.globalCompositeOperation='source-over';
  for(const o of A.tr)if(o.y<fy)blit(g,treeS,o.x,o.y,o.sc);
  blit(g,fireS,fx,fy,.9);bonfire(g,fx,fy-3,.62+.12*Math.sin(t*1.3),t,0);
  for(let i=0;i<2;i++){const u=(t*.22+i/2)%1,out=u<.5,v=out?u*2:2-u*2,a=[2.6,1.5][i],x=fx+Math.cos(a)*lerp(16,R+8,v),y=fy+Math.sin(a)*lerp(12,R*.8+6,v)+6;
   g.fillStyle='rgba(40,55,110,.25)';ell(g,x+2,y+1,7,2.6);g.save();g.translate(x,y-Math.abs(Math.sin(t*9+i))*1.4);g.scale((Math.cos(a)>0===out?1:-1)*.72,.72);if(!out)loadOn(g,'log');blit(g,personSpr(COATS[i],1+Math.floor(t*8+i)%2,false),0,0);g.restore()}
  /* a frozen survivor being dragged toward the warmth */
  const du=smooth((t*.3)%1),sx=lerp(52,104,du),sy=lerp(128,116,du);g.save();g.translate(sx,sy);g.scale(.72,.72);blit(g,personSpr(COATS[4],0,true),0,0);g.restore();iceBlock(g,sx,sy,22,31);hand(g,sx+4,sy-12,.5);
  g.save();g.translate(250,112+Math.abs(Math.sin(t*5))*1.5);g.scale(-.8,.8);blit(g,bearS[Math.floor(t*4)%2],0,0);g.restore();
  for(const o of A.tr)if(o.y>=fy)blit(g,treeS,o.x,o.y,o.sc);
  const lv=.45+.35*Math.sin(t*.8);g.fillStyle='rgba(30,30,70,.25)';rr(g,292,16,20,150,10);g.fill();g.fillStyle='#fffdf6';rr(g,292,13,20,150,10);g.fill();g.fillStyle='#dfe6f2';rr(g,298.5,22,7,118,3.5);g.fill();dot(g,302,146,8);g.fillStyle=`rgb(${lerp(70,255,lv)|0},${lerp(150,110,lv)|0},${lerp(255,50,lv)|0})`;dot(g,302,146,6);rr(g,299.5,lerp(138,26,lv),5,lerp(4,116,lv)+4,2.5);g.fill();
  g.fillStyle='#fff';for(const p of A.fl){const x=(p.x+t*26*p.r)%330-5,y=(p.y+t*30*p.r)%190-5;g.globalAlpha=.8;dot(g,x,y,p.r)}g.globalAlpha=1;
 }
};
AP.register('camp',Camp,{big:true,title:'Kindle Camp',blurb:"Tap trees to chop logs into the fire and grow the warm circle. Drag frozen survivors into the warmth and each one starts working for you. Scare off the bear, pick buildings as the heat climbs, and call everyone in before a blizzard."});
})();
