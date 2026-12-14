'use strict';
/* THIRSTY WORK: turn the scrambled pipes so water runs from the tank to every wilting plant before the wilt meter runs dry.
   Open pipe ends that are joined to the tank spray water and drain the meter faster. */
(()=>{
const{LW,LH,TAU,COL,rnd,rand,clamp,lerp,smooth,shuffle,store,rr,dot,ell,label,sprite,blit,sfx,FX,toast,modal,hud,setSub,setPill,dock}=AP;
const PI=Math.PI,N=1,S_=4,INK='#2b1d3a';
const DR=[-1,0,1,0],DC=[0,1,0,-1];                 /* arm 0..3 = north, east, south, west; mask bit = 1<<arm */
const rot=m=>((m<<1)|(m>>3))&15,rotB=m=>((m>>1)|((m&1)<<3))&15,opp=i=>(i+2)&3;
const arms=m=>{const a=[];for(let i=0;i<4;i++)if(m>>i&1)a.push(i);return a};
const turnsTo=(m,sol)=>{for(let k=0;k<4;k++){if(m===sol)return k;m=rot(m)}return 0};
const eob=u=>1+2.2*Math.pow(u-1,3)+1.2*Math.pow(u-1,2);
const mixc=(a,b,u)=>`rgb(${Math.round(a[0]+(b[0]-a[0])*u)},${Math.round(a[1]+(b[1]-a[1])*u)},${Math.round(a[2]+(b[2]-a[2])*u)})`;
const TURN=.17,curAng=t=>t.from*(1-eob(Math.min(1,t.rt/TURN)));
const live=t=>t.half||(t.valve&&!t.open)?0:t.m;    /* the mask that conducts water right now */
const COPPER={d:'#8a4a22',m:'#d0803f',h:'#f6c08a',c:'#e9b872'},RUSTP={d:'#5a2d1b',m:'#94502c',h:'#b97a4c',c:'#7d5238'},WETP={d:'#1b5aa8',m:'#3596f2',h:'#d6f1ff'};
const BIGSLACK=1.05;   /* Big boards: a little extra on top of SLACK for reading a busier wall (a bot that fixes pipes in water order keeps the same share of the clock in Small and Big) */
const SLACK=[2.55,2.2,1.85,1.5,1.15,1.12,1.12,1.19,1.27,1.37,1.36,1.4,1.13,1.16,1.14,1.14,1.02,1,1,.96];
const PK=[{col:[255,111,181],n:6,ctr:'#ffd23f'},{col:[255,195,18],n:9,ctr:'#8a5a3c'},{col:[165,94,234],n:5,ctr:'#fff3b0'},{col:[255,99,72],n:7,ctr:'#ffe08a'}];

/* ---- own little synth; respects the shell's mute switch ---- */
let AC=null;
function snd(f,d,type='sine',v=.05,f2=0,delay=0){if(store.get('mute',false))return;try{AC=AC||new(window.AudioContext||window.webkitAudioContext)();if(AC.state==='suspended')AC.resume();const t=AC.currentTime+delay,o=AC.createOscillator(),gn=AC.createGain();o.type=type;o.frequency.setValueAtTime(f,t);if(f2)o.frequency.exponentialRampToValueAtTime(f2,t+d);gn.gain.setValueAtTime(v,t);gn.gain.exponentialRampToValueAtTime(.0001,t+d);o.connect(gn).connect(AC.destination);o.start(t);o.stop(t+d+.03)}catch(e){}}
const S={
 clunk:()=>{snd(190,.08,'triangle',.1,85);snd(1250,.025,'square',.022);snd(520,.05,'sine',.03,0,.03)},
 creak:()=>{snd(420,.16,'sawtooth',.016,250);snd(210,.12,'triangle',.05,150,.04)},
 valve:o=>{for(let i=0;i<3;i++)snd(o?700+i*160:1020-i*160,.05,'triangle',.035,0,i*.06)},
 flow:n=>snd(260+Math.min(n,24)*22,.16,'sine',.04,520+Math.min(n,24)*30),
 hiss:()=>{snd(2600,.09,'sawtooth',.008,1700);snd(3300,.07,'square',.005,2400,.02)},
 revive:()=>[523,659,784,1047,1319].forEach((f,i)=>snd(f,.14,'triangle',.06,0,i*.055)),
 slip:()=>{snd(300,.14,'triangle',.06,150);snd(900,.03,'square',.02)},
 warn:()=>snd(1500,.03,'square',.018),
 tick:()=>snd(880,.04,'sine',.028),
 nope:()=>snd(150,.09,'square',.035,110)
};

/* ---- drawing ---- */
function trace(g,m,h){const a=arms(m);g.beginPath();
 if(a.length===2&&((a[1]-a[0])&1)){g.moveTo(DC[a[0]]*h,DR[a[0]]*h);g.arcTo(0,0,DC[a[1]]*h,DR[a[1]]*h,h*.55);g.lineTo(DC[a[1]]*h,DR[a[1]]*h)}
 else for(const i of a){g.moveTo(0,0);g.lineTo(DC[i]*h,DR[i]*h)}}
/* one pipe piece around the origin. t: {m, fill, par, rusty, valve, open, wh, r, c} */
function drawPipe(g,t,cs,time){const h=cs/2,pw=cs*.3,m=t.m,a=arms(m),P=t.rusty?RUSTP:COPPER,f=t.fill,elb=a.length===2&&((a[1]-a[0])&1);
 g.lineCap='butt';g.lineJoin='round';
 if(f>.02){g.globalAlpha=f*.3;g.strokeStyle='#8fd8ff';g.lineWidth=pw+12;trace(g,m,h);g.stroke();g.globalAlpha=1}
 trace(g,m,h);g.strokeStyle=INK;g.lineWidth=pw+5;g.stroke();
 g.strokeStyle=P.d;g.lineWidth=pw;g.stroke();g.strokeStyle=P.m;g.lineWidth=pw*.66;g.stroke();g.strokeStyle=P.h;g.lineWidth=pw*.18;g.stroke();
 if(f>.02){g.globalAlpha=f;g.strokeStyle=WETP.d;g.lineWidth=pw;g.stroke();g.strokeStyle=WETP.m;g.lineWidth=pw*.66;g.stroke();g.globalAlpha=1}
 if(a.length>2){g.fillStyle=INK;dot(g,0,0,pw*.72);g.fillStyle=P.d;dot(g,0,0,pw*.6);g.fillStyle=P.m;dot(g,0,0,pw*.44);
  if(f>.02){g.globalAlpha=f;g.fillStyle=WETP.d;dot(g,0,0,pw*.6);g.fillStyle=WETP.m;dot(g,0,0,pw*.44);g.globalAlpha=1}}
 if(f>.55){g.globalAlpha=(f-.55)/.45*.85;g.strokeStyle=WETP.h;g.lineWidth=pw*.2;g.lineCap='round';g.setLineDash([cs*.09,cs*.17]);const sp=time*cs*1.7;
  if(elb){g.lineDashOffset=t.par===a[1]?sp:-sp;trace(g,m,h);g.stroke()}
  else for(const i of a){g.lineDashOffset=i===t.par?sp:-sp;g.beginPath();g.moveTo(0,0);g.lineTo(DC[i]*h,DR[i]*h);g.stroke()}
  g.setLineDash([]);g.lineCap='butt';g.globalAlpha=1}
 for(const i of a){g.save();g.rotate(i*PI/2);
  if(t.rusty){g.fillStyle='rgba(60,25,12,.55)';dot(g,-pw*.2,-h*.42,1.7);dot(g,pw*.22,-h*.6,1.3);g.fillStyle='rgba(226,140,70,.7)';dot(g,pw*.12,-h*.34,1.2);dot(g,-pw*.16,-h*.68,1.4)}
  g.fillStyle=INK;rr(g,-(pw+9)/2,-h,pw+9,7.5,2.5);g.fill();g.fillStyle=P.c;rr(g,-(pw+4.5)/2,-h+1.6,pw+4.5,4.3,1.6);g.fill();
  g.fillStyle='rgba(255,255,255,.35)';g.fillRect(-(pw+4.5)/2+1.5,-h+2.2,pw*.3,1.4);g.restore()}
 if(a.length>2){g.fillStyle='rgba(255,255,255,.4)';dot(g,-pw*.14,-pw*.14,pw*.12)}
 if(t.valve){const r=cs*.25,c=t.open?'#2ed573':'#ff4757';g.save();g.rotate(t.wh||0);g.lineCap='round';
  g.strokeStyle=INK;g.lineWidth=7.5;g.beginPath();g.arc(0,0,r,0,TAU);g.moveTo(-r,0);g.lineTo(r,0);g.moveTo(0,-r);g.lineTo(0,r);g.stroke();
  g.strokeStyle=c;g.lineWidth=4;g.stroke();g.strokeStyle='rgba(255,255,255,.45)';g.lineWidth=1.4;g.beginPath();g.arc(0,0,r,PI*1.05,PI*1.5);g.stroke();
  g.fillStyle=INK;dot(g,0,0,5.5);g.fillStyle='#ffe9a8';dot(g,0,0,3.3);g.restore();g.lineCap='butt'}
}
function drawTank(g,x,y,t,pw){const bw=62,bh=52,bx=x-bw/2,by=y-16-bh;
 g.fillStyle=INK;g.fillRect(x-pw/2-2.5,y-17,pw+5,18);g.fillStyle=WETP.d;g.fillRect(x-pw/2,y-17,pw,18);g.fillStyle=WETP.m;g.fillRect(x-pw*.33,y-17,pw*.66,18);
 g.fillStyle=INK;rr(g,x-pw/2-5,y-8,pw+10,8,2.5);g.fill();g.fillStyle='#b9c7d3';rr(g,x-pw/2-2.5,y-6.4,pw+5,4.8,1.6);g.fill();
 g.fillStyle=INK;rr(g,x-15,by-9,30,12,4);g.fill();g.fillStyle='#6f8497';rr(g,x-12.5,by-6.5,25,8,2.5);g.fill();
 g.fillStyle=INK;rr(g,bx-2.5,by-2.5,bw+5,bh+5,13);g.fill();
 g.fillStyle='#93a8ba';rr(g,bx,by,bw,bh,10.5);g.fill();g.fillStyle='#7b91a5';rr(g,bx+bw*.55,by,bw*.45,bh,10.5);g.fill();
 g.fillStyle='#62798e';g.fillRect(bx,by+6,bw,3.5);g.fillRect(bx,by+bh-9.5,bw,3.5);
 const wx=bx+10,wy=by+14,ww=bw-20,wh=bh-28;g.fillStyle=INK;rr(g,wx-2,wy-2,ww+4,wh+4,7);g.fill();
 g.save();rr(g,wx,wy,ww,wh,5);g.clip();g.fillStyle='#e4f6ff';g.fillRect(wx,wy,ww,wh);
 g.fillStyle=WETP.m;g.beginPath();g.moveTo(wx,wy+wh);for(let i=0;i<=8;i++)g.lineTo(wx+ww*i/8,wy+5+Math.sin(t*3+i*.9+x)*1.6);g.lineTo(wx+ww,wy+wh);g.closePath();g.fill();
 g.fillStyle='rgba(255,255,255,.6)';for(let i=0;i<3;i++){const u=(t*.5+i*.37+x*.01)%1;dot(g,wx+8+i*13,wy+wh-u*(wh-7),1.5+i*.4)}
 g.fillStyle='rgba(255,255,255,.35)';g.fillRect(wx+3,wy,3.5,wh);g.restore();
 g.fillStyle='rgba(255,255,255,.3)';rr(g,bx+4,by+11,3.5,bh-24,1.7);g.fill();
 g.fillStyle='#4c6276';for(const[a,b]of[[5,7.7],[bw-5,7.7],[5,bh-7.7],[bw-5,bh-7.7]])dot(g,bx+a,by+b,1.4)}
function drawNozzle(g,x,y,pw,f){
 g.fillStyle=INK;g.fillRect(x-pw/2-2.5,y-1,pw+5,10);g.fillStyle=COPPER.d;g.fillRect(x-pw/2,y-1,pw,10);g.fillStyle=COPPER.m;g.fillRect(x-pw*.33,y-1,pw*.66,10);
 if(f>.02){g.globalAlpha=f;g.fillStyle=WETP.d;g.fillRect(x-pw/2,y-1,pw,10);g.fillStyle=WETP.m;g.fillRect(x-pw*.33,y-1,pw*.66,10);g.globalAlpha=1}
 const a=pw/2+2,b=pw/2+9;g.beginPath();g.moveTo(x-a,y+8);g.lineTo(x+a,y+8);g.lineTo(x+b,y+19);g.lineTo(x-b,y+19);g.closePath();g.fillStyle='#e0a860';g.fill();g.strokeStyle=INK;g.lineWidth=2.5;g.lineJoin='round';g.stroke();
 g.fillStyle='rgba(255,255,255,.4)';g.fillRect(x-a+1.5,y+10,3,6.5);g.fillStyle=INK;for(let i=-2;i<=2;i++)dot(g,x+i*b*.36,y+16.2,.95)}
/* a potted plant with a face. p: {vis (droop 0 perky .. 1 flopped), saved, kind, dir, seed, bloom} */
function drawPlant(g,x,yb,p,time,s=1){const d=p.vis,dd=clamp(d,0,1),K=PK[p.kind%PK.length],L=46;
 g.save();g.translate(x,yb);g.scale(s,s);g.lineJoin='round';g.lineCap='round';
 g.fillStyle='rgba(60,40,20,.22)';ell(g,0,1,25,5);
 const a=d*2.1*p.dir+Math.sin(time*1.7+p.seed)*.06*(1-dd),P0=[0,-30],P1=[0,-30-L*(.62-.2*dd)],P2=[Math.sin(a)*L*.8,-30-Math.cos(a)*L];
 const B=u=>[(1-u)*(1-u)*P0[0]+2*u*(1-u)*P1[0]+u*u*P2[0],(1-u)*(1-u)*P0[1]+2*u*(1-u)*P1[1]+u*u*P2[1]];
 const gc=mixc([63,191,90],[178,160,72],dd),gd=mixc([37,140,62],[136,116,50],dd);
 g.beginPath();g.moveTo(P0[0],P0[1]);g.quadraticCurveTo(P1[0],P1[1],P2[0],P2[1]);g.strokeStyle=INK;g.lineWidth=7.5;g.stroke();g.strokeStyle=gc;g.lineWidth=4.2;g.stroke();
 for(const[u,sd]of[[.36,-1],[.62,1]]){const q=B(u);g.save();g.translate(q[0],q[1]);g.rotate(a*u+sd*(1+dd*1.25)+Math.sin(time*2+p.seed+u*5)*.05);
  g.beginPath();g.moveTo(0,0);g.quadraticCurveTo(8,-8,0,-18);g.quadraticCurveTo(-8,-8,0,0);g.fillStyle=gc;g.strokeStyle=INK;g.lineWidth=2.2;g.stroke();g.fill();
  g.strokeStyle=gd;g.lineWidth=1.3;g.beginPath();g.moveTo(0,-2);g.lineTo(0,-13);g.stroke();g.restore()}
 /* pot */
 g.beginPath();g.moveTo(-19,-27);g.lineTo(19,-27);g.lineTo(14.5,0);g.lineTo(-14.5,0);g.closePath();g.fillStyle='#d9703f';g.strokeStyle=INK;g.lineWidth=2.6;g.stroke();g.fill();
 g.fillStyle='rgba(120,45,20,.28)';g.beginPath();g.moveTo(6,-27);g.lineTo(19,-27);g.lineTo(14.5,0);g.lineTo(4,0);g.closePath();g.fill();
 g.fillStyle=INK;rr(g,-23.3,-36.3,46.6,11.6,4.5);g.fill();g.fillStyle='#ec8a55';rr(g,-22,-35,44,9,3.3);g.fill();g.fillStyle='rgba(255,255,255,.35)';rr(g,-19,-33.5,16,2.2,1.1);g.fill();
 /* face */
 const ey=-15,blink=(time*.37+p.seed)%1>.96;g.strokeStyle=INK;g.fillStyle=INK;g.lineWidth=2;
 if(p.saved){g.beginPath();g.arc(-7,ey+1,3,PI*1.1,PI*1.9);g.stroke();g.beginPath();g.arc(7,ey+1,3,PI*1.1,PI*1.9);g.stroke();
  g.fillStyle='#7a2418';g.beginPath();g.arc(0,ey+5.5,4.6,0,PI);g.closePath();g.fill();g.fillStyle='rgba(255,120,150,.55)';ell(g,-11.5,ey+5,2.8,1.8);ell(g,11.5,ey+5,2.8,1.8)}
 else if(dd<.45){if(blink){g.beginPath();g.moveTo(-9,ey);g.lineTo(-5,ey);g.moveTo(5,ey);g.lineTo(9,ey);g.stroke()}else{dot(g,-7,ey,2.3);dot(g,7,ey,2.3);g.fillStyle='#fff';dot(g,-6.3,ey-.8,.8);dot(g,7.7,ey-.8,.8)}
  g.beginPath();g.arc(0,ey+4.5,3.4,PI*.15,PI*.85);g.stroke()}
 else if(dd<.78){dot(g,-7,ey+.5,2.2);dot(g,7,ey+.5,2.2);g.lineWidth=1.8;g.beginPath();g.moveTo(-10.5,ey-3.2);g.lineTo(-4.5,ey-5.2);g.moveTo(10.5,ey-3.2);g.lineTo(4.5,ey-5.2);g.stroke();
  g.lineWidth=2;g.beginPath();g.moveTo(-3.6,ey+7);g.quadraticCurveTo(-1.8,ey+5,0,ey+7);g.quadraticCurveTo(1.8,ey+9,3.6,ey+7);g.stroke()}
 else{g.beginPath();g.moveTo(-9.5,ey-2);g.lineTo(-5,ey);g.lineTo(-9.5,ey+2);g.moveTo(9.5,ey-2);g.lineTo(5,ey);g.lineTo(9.5,ey+2);g.stroke();
  g.beginPath();g.arc(0,ey+9.5,3.6,PI*1.15,PI*1.85);g.stroke();
  const u=(time*.9+p.seed)%1;g.globalAlpha=1-u;g.fillStyle='#8fd8ff';g.beginPath();g.arc(14,ey-6+u*9,2.2,0,PI);g.lineTo(14,ey-11+u*9);g.closePath();g.fill();g.globalAlpha=1}
 /* flower head */
 const th=Math.atan2(P2[1]-P1[1],P2[0]-P1[0])+PI/2,hs=(1-.26*dd)*(1+(p.bloom||0)*.35);
 g.save();g.translate(P2[0],P2[1]);g.rotate(th+(p.saved?Math.sin(time*2.4+p.seed)*.1:0));g.scale(hs,hs);
 const pc=mixc(K.col,[188,168,122],dd*.75),n=K.n,pl=7.2-dd*1.2;
 g.fillStyle=INK;for(let i=0;i<n;i++){g.save();g.rotate(i*TAU/n);ell(g,0,-8.6,5.6,pl+1.3);g.restore()}
 g.fillStyle=pc;for(let i=0;i<n;i++){g.save();g.rotate(i*TAU/n);ell(g,0,-8.6,4.2,pl);g.restore()}
 g.fillStyle='rgba(255,255,255,.3)';for(let i=0;i<n;i++){g.save();g.rotate(i*TAU/n);ell(g,-1.2,-10,1.3,3);g.restore()}
 g.fillStyle=INK;dot(g,0,0,6.8);g.fillStyle=K.ctr;dot(g,0,0,5.3);g.fillStyle='rgba(255,255,255,.45)';dot(g,-1.6,-1.6,1.6);
 g.restore();g.restore()}
function wall(g,w,h){const gr=g.createLinearGradient(0,0,0,h);gr.addColorStop(0,'#bfe6e2');gr.addColorStop(.6,'#dcf2dc');gr.addColorStop(1,'#eef6d2');g.fillStyle=gr;g.fillRect(0,0,w,h);
 const bl=[[.02,.2,70,'#8fcf9a'],[.98,.12,80,'#7cc48d'],[.95,.55,60,'#9bd6a0'],[.04,.62,56,'#86c992'],[.5,.02,60,'#a6dcae'],[.25,.9,50,'#93d09c'],[.8,.86,64,'#84c690']];
 g.globalAlpha=.4;for(const[a,b,r,c]of bl){g.fillStyle=c;dot(g,a*w,b*h,r);dot(g,a*w+r*.6,b*h+r*.5,r*.6)}g.globalAlpha=1;
 g.fillStyle='rgba(255,255,255,.2)';g.beginPath();g.moveTo(w*.15,0);g.lineTo(w*.4,0);g.lineTo(w*.1,h);g.lineTo(-w*.15,h);g.closePath();g.fill();g.beginPath();g.moveTo(w*.62,0);g.lineTo(w*.72,0);g.lineTo(w*.42,h);g.lineTo(w*.32,h);g.closePath();g.fill();
 for(let x=w/2%100-100;x<w+10;x+=100){g.fillStyle='rgba(70,110,110,.18)';g.fillRect(x+1.5,0,6,h);g.fillStyle='rgba(255,255,255,.85)';g.fillRect(x-3,0,6,h)}
 for(let y=h*.16;y<h;y+=h*.27){g.fillStyle='rgba(70,110,110,.18)';g.fillRect(0,y+4,w,3);g.fillStyle='rgba(255,255,255,.85)';g.fillRect(0,y-1,w,5)}}
function bench(g,y,w,h){g.fillStyle='#7d5433';g.fillRect(0,y+8,w,h-y);g.fillStyle='rgba(0,0,0,.1)';for(let x=18;x<w;x+=64)g.fillRect(x,y+8,2.5,h-y);
 g.fillStyle='rgba(0,0,0,.16)';g.fillRect(0,y+10,w,7);g.fillStyle=INK;g.fillRect(0,y-7.5,w,17.5);g.fillStyle='#c79259';g.fillRect(0,y-5,w,12.5);g.fillStyle='#dcab73';g.fillRect(0,y-5,w,3.5);g.fillStyle='rgba(90,55,25,.25)';for(let x=40;x<w;x+=96)g.fillRect(x,y-5,1.6,12.5)}
function plate(g,x,y,cs,t,alt){g.fillStyle=alt?'#3d5f64':'#385a5f';rr(g,x+1.6,y+1.6,cs-3.2,cs-3.2,7);g.fill();g.fillStyle='rgba(255,255,255,.05)';rr(g,x+1.6,y+1.6,cs-3.2,(cs-3.2)*.45,7);g.fill();
 if(t&&t.fixed){g.fillStyle='#1f2f36';rr(g,x+3.5,y+3.5,cs-7,cs-7,7);g.fill();g.fillStyle='#8996a2';rr(g,x+5,y+5,cs-10,cs-10,5.5);g.fill();g.fillStyle='#a3afba';rr(g,x+5,y+5,cs-10,(cs-10)*.5,5.5);g.fill();
  for(const[a,b]of[[10,10],[cs-10,10],[10,cs-10],[cs-10,cs-10]]){g.fillStyle='#39464f';dot(g,x+a,y+b,3.1);g.fillStyle='#d4dce3';dot(g,x+a-.5,y+b-.5,1.9);g.strokeStyle='#59656e';g.lineWidth=1;g.beginPath();g.moveTo(x+a-1.5,y+b+1.5);g.lineTo(x+a+1.5,y+b-1.5);g.stroke()}}
 else if(t&&t.slip){g.fillStyle='#22363b';dot(g,x+cs/2,y+cs/2,cs*.47);g.fillStyle='#4f7b80';dot(g,x+cs/2,y+cs/2,cs*.42);g.fillStyle='#5c8b90';dot(g,x+cs/2,y+cs/2-1.5,cs*.37)}
 else{g.fillStyle='rgba(15,30,34,.35)';for(const[a,b]of[[7,7],[cs-7,7],[7,cs-7],[cs-7,cs-7]])dot(g,x+a,y+b,1.2)}}

const Pipes={
 bestLine(){const n=store.get('pipesSaved',0);return n?n+(n===1?' plant saved':' plants saved'):''},
 begin(arc){this.arc=arc||null;this.big=!this.arc&&!!(AP.big&&AP.big());this.level=arc?Math.min(arc.level,20):store.get(this.lvk(),1);this.setup()},
 /* Small keeps 'pipesLevel'; Big keeps its own progress ('pipesLevelBig') */
 lvk(){return this.big&&AP.lvKey?AP.lvKey('pipes'):'pipesLevel'},
 /* difficulty: several dials each move a little per level from 1 (gentle) to 20 (hard), then hold. Arcade keeps the wall small. */
 dial(L,arc,big){const D=this.dialS(L,arc);if(!big||arc)return D;
  /* Big board: same dials by level, on a wall about 2.2 to 2.6 times the cells (6x7 up to 9x12), with more plants and more of each special pipe */
  const step=a=>a.reduce((n,x)=>n+(L>=x),0),si=step([3,5,7,10,13,17]),sizes=[[6,7],[6,8],[7,8],[7,9],[8,10],[8,11],[9,12]];
  return Object.assign(D,{C:sizes[si][0],R:sizes[si][1],plants:1+step([2,6,12]),tanks:1+(L>=10),rusty:D.rusty*2,valves:D.valves*2,slip:Math.ceil(D.slip*1.5),slack:D.slack*BIGSLACK})},
 dialS(L,arc){const u=clamp((L-1)/19,0,1),step=a=>a.reduce((n,x)=>n+(L>=x),0);
  const sizes=[[4,4],[4,5],[5,5],[5,6],[6,6],[6,7],[6,8]],si=Math.min(step([3,5,7,10,13,17]),arc?2:9);
  return{C:sizes[si][0],R:sizes[si][1],                       /* wall: 4x4 up to 6 wide by 8 tall */
   plants:arc?1+(L>=5):1+step([4,12]),tanks:arc?1:1+(L>=13),
   all:L<=2,                                                    /* first levels: every pipe on the route starts wrong, so every tap counts */
   decoy:L<2?0:clamp(.3+(L-2)*.12,0,1),                        /* share of spare cells holding a pipe that is not needed */
   tee:L<6?0:lerp(.1,.32,u),                                   /* share of those that are tees or crosses (more ways to leak) */
   fixed:L<4?0:lerp(.16,.07,u),                                /* bolted pipes */
   rusty:step([6,9,12,15,18]),valves:step([8,15]),slip:step([11,17]),slipT:lerp(8,5.5,u),
   wind:lerp(.4,5,u),                                          /* how much the true route wanders */
   /* time allowed, as a multiple of a brisk solve by someone who knows the route. Fitted with a bot that does NOT know it
      (works outward from the wet pipes, about a second a tap, some wrong turns), then loosened from level 5 up after hands-on play:
      a person has to read a crowded wall before the first tap, which the bot does not. The clock now eases from ~34s at level 1 to ~26s at 5 and climbs to ~60s. */
   slack:arc?lerp(1.9,1.2,u):SLACK[clamp(L,1,20)-1]}},
 setup(){
  const L=this.level,D=this.D=this.dial(L,!!this.arc,this.big);
  Object.assign(this,{fx:new FX(),fxS:new FX(),t:0,over:false,won:false,endT:0,done:false,intro:1.5,started:false,idle:0,taps:0,leakAcc:0,dripAcc:0,tickS:0,hint:null,said:{},leaks:[],wetN:0,leakCost:0,allConn:false,shake:0,tipS:'',tipT:0});
  this.gen(D);
  const R=this.R,C=this.C;
  if(this.big){/* Big: a denser wall that still fits the screen (cells stay 38px or more). Smaller plants and tanks buy the room; the wall is centred in what is left */
   let cs=Math.min(78,364/C),ps;for(;;){ps=clamp(cs/58,.78,1.3);if(117+77*ps+R*cs+34+92*ps<=746||cs<30)break;cs-=.25}
   const area=34+92*ps,top=117+77*ps;this.cs=cs;this.ps=ps;this.gx=(LW-cs*C)/2;this.gy=Math.round(top+Math.max(0,746-top-R*cs-area)*.4);this.by=this.gy+R*cs+area}
  else{
  const cs=this.cs=Math.min(78,336/C,424/R),ps=this.ps=clamp(cs/58,1,1.3),area=34+92*ps,asm=76*ps+R*cs+area;
  this.gx=(LW-cs*C)/2;this.gy=Math.max(Math.round(82+76*ps+(670-asm)/2),Math.min(194,746-R*cs-area));   /* the tallest wall sits low enough that its tanks clear the tip strip and leak badge */this.by=this.gy+R*cs+area}
  const cs=this.cs;
  for(const p of this.plants)p.x=this.gx+(p.c+.5)*cs;for(const k of this.tanks)k.x=this.gx+(k.c+.5)*cs;
  this.meter=this.maxT;this.reflood(true);
  for(const t of this.tiles)if(t.wet)t.fill=1;
  this.bg=sprite(LW,LH,0,0,g=>this.drawStatic(g),2);
  hud('Thirsty Work','',this.maxT+'s');dock(null);this.sub();
  const tip={1:'Tap pipes to turn them. Run water to the plant!',2:'Open ends spray water and drain the meter faster',4:'Bolted pipes cannot turn',6:'Rusty pipes only turn half as far per tap',8:'Tap the red valve wheel to open it',11:'Loose pipes slip back until their plant drinks',13:'Two tanks now. Every plant needs water'}[L];
  if(tip&&!this.arc)this.tell(tip,5.5);
 },
 sub(){setSub(`Level ${this.level} · ${this.plants.filter(p=>p.saved).length}/${this.plants.length} watered`)},
 /* ---- level generation: carve a leak-free network from tanks to plants, then scramble it ---- */
 gen(D){for(let a=0;a<1500;a++){if(a===400)D.tanks=1;if(a===900){D.plants=Math.min(D.plants,2);D.wind=1}if(this.tryGen(D))return}throw new Error('Thirsty Work: could not build a level')},
 tryGen(D){const R=D.R,C=D.C,n=R*C;
  const pick=k=>{for(let a=0;;a++){const cs=shuffle([...Array(C).keys()]).slice(0,k).sort((x,y)=>x-y);if(a>20||cs.every((x,i)=>!i||x-cs[i-1]>1))return cs}};
  const tc=pick(D.tanks),pc=pick(D.plants),cut=D.tanks>1?rnd(1,D.plants-1):D.plants;
  const sol=new Uint8Array(n),own=new Int8Array(n).fill(-1),res=new Int8Array(n).fill(-1);
  tc.forEach((c,i)=>res[c]=i);pc.forEach((c,i)=>res[(R-1)*C+c]=i<cut?0:1);
  /* random-weight shortest path over free cells, from src until goal(id) */
  const path=(src,tree,goal)=>{const d=new Float32Array(n).fill(1e9),pv=new Int16Array(n).fill(-1),done=new Uint8Array(n);d[src]=0;
   for(;;){let b=-1;for(let i=0;i<n;i++)if(!done[i]&&d[i]<1e9&&(b<0||d[i]<d[b]))b=i;if(b<0)return null;done[b]=1;
    if(b!==src&&goal(b)){const p=[];for(let x=b;x>=0;x=pv[x])p.push(x);return p.reverse()}
    const r=b/C|0,c=b%C;for(let i=0;i<4;i++){const r2=r+DR[i],c2=c+DC[i];if(r2<0||r2>=R||c2<0||c2>=C)continue;const x=r2*C+c2;
     if(done[x]||!(goal(x)||(own[x]<0&&res[x]<0)))continue;const nd=d[b]+1+Math.random()*D.wind;if(nd<d[x]){d[x]=nd;pv[x]=b}}}};
  const lay=(p,tree)=>{for(let k=0;k<p.length;k++){own[p[k]]=tree;if(k){const a=p[k-1],b=p[k],i=b===a-C?0:b===a+1?1:b===a+C?2:3;sol[a]|=1<<i;sol[b]|=1<<opp(i)}}};
  for(let ti=0;ti<tc.length;ti++){const mine=shuffle(pc.filter((c,i)=>(i<cut?0:1)===ti));
   for(let k=0;k<mine.length;k++){const pcell=(R-1)*C+mine[k],p=k?path(pcell,ti,id=>own[id]===ti):path(tc[ti],ti,id=>id===pcell);if(!p)return false;lay(p,ti);sol[pcell]|=S_;if(!k)sol[tc[ti]]|=N}}
  const tiles=[];for(let id=0;id<n;id++){const t={r:id/C|0,c:id%C,m:0,sol:sol[id],net:sol[id]>0,fixed:false,rusty:false,half:false,valve:false,open:false,slip:false,slipT:D.slipT,sp:0,from:0,rt:1,fill:0,wet:false,dist:-1,par:-1,pop:0,shake:0,wh:0,sd:-1,lock:false};
   if(!t.net&&Math.random()<D.decoy){const q=Math.random();t.m=q<D.tee?(Math.random()<.2&&D.tee>.2?15:7):q<D.tee+(1-D.tee)*.45?5:3;for(let k=rnd(0,3);k>0;k--)t.m=rot(t.m)}
   tiles.push(t)}
  const net=shuffle(tiles.filter(t=>t.net)),take=(k,f)=>{const o=[];for(const t of net){if(o.length>=k)break;if(!t.sp&&f(t)){t.sp=1;o.push(t)}}return o};
  take(D.valves,t=>t.sol===5||t.sol===10).forEach(t=>t.valve=true);
  take(D.slip,t=>t.sol!==15&&t.r>0).forEach(t=>t.slip=true);
  take(D.rusty,t=>t.sol!==15).forEach(t=>t.rusty=true);
  for(const t of tiles)if(!t.sp&&(t.net||t.m)&&Math.random()<D.fixed)t.fixed=true;
  Object.assign(this,{R,C,tiles,tanks:tc.map(c=>({c,x:0})),plants:pc.map((c,i)=>({c,x:0,kind:(i+rnd(0,3))%4,dir:Math.random()<.5?-1:1,seed:rand(0,9),vis:.12,vel:0,saved:false,conn:false,bloom:0,savedT:0}))});
  this.plants.forEach((p,i)=>{if(i&&p.kind===this.plants[i-1].kind)p.kind=(p.kind+1)%4});
  /* solver check: with every network pipe in its carved position and valves open, all plants get water, nothing leaks, no pipe is wasted */
  const F=this.flood(t=>t.net?t.sol:t.m);if(F.leaks.length||F.conn.some(d=>d<0)||tiles.some((t,i)=>t.net&&F.dist[i]<0))return false;
  tiles.forEach((t,i)=>t.sd=F.dist[i]);
  for(let a=0;;a++){if(a>60)return false;let wrong=0,tot=0;
   for(const t of tiles)if(t.net){t.m=t.sol;if(t.fixed||t.valve)continue;let k=rnd(0,3);if(D.all&&t.sol!==15)while(k===0||(k===2&&(t.sol===5||t.sol===10)))k=rnd(1,3);for(;k>0;k--)t.m=rot(t.m);if(t.sol!==15){tot++;if(t.m!==t.sol)wrong++}}
   if(wrong>=tot*.6&&this.flood(live).conn.every(d=>d<0))break}
  let taps=0,netN=0,dec=0;for(const t of tiles){if(t.net){netN++;taps+=t.valve?1:turnsTo(t.m,t.sol)*(t.rusty?2:1)}else if(t.m)dec++}
  this.par=taps;this.maxT=Math.max(this.level<=3&&!this.arc?30:12,Math.round((3+netN*1.5+taps*.35+dec*.25+D.valves*1.5+D.slip*3)*D.slack));
  return true},
 /* flood from every tank through pipe ends that meet. mk(tile) = the mask that conducts. Returns distances, parents, leaks and plant hits */
 flood(mk){const R=this.R,C=this.C,T=this.tiles,dist=new Int16Array(R*C).fill(-1),par=new Int8Array(R*C).fill(-1),q=[],leaks=[],conn=this.plants.map(()=>-1);
  for(const k of this.tanks)if(mk(T[k.c])&N&&dist[k.c]<0){dist[k.c]=0;par[k.c]=0;q.push(k.c)}
  for(let h=0;h<q.length;h++){const id=q[h],r=id/C|0,c=id%C,m=mk(T[id]);
   for(let i=0;i<4;i++){if(!(m>>i&1))continue;const r2=r+DR[i],c2=c+DC[i];
    if(r2<0){if(!this.tanks.some(k=>k.c===c))leaks.push({r,c,i});continue}
    if(r2>=R){const p=this.plants.findIndex(p=>p.c===c);if(p>=0)conn[p]=dist[id];else leaks.push({r,c,i});continue}
    if(c2<0||c2>=C){leaks.push({r,c,i});continue}
    const id2=r2*C+c2,t2=T[id2];
    if(mk(t2)>>opp(i)&1){if(dist[id2]<0){dist[id2]=dist[id]+1;par[id2]=opp(i);q.push(id2)}}
    else if(!(t2.valve&&!t2.open&&t2.m>>opp(i)&1))leaks.push({r,c,i})}}   /* a closed valve seals the joint */
  return{dist,par,leaks,conn}},
 reflood(quiet){const F=this.flood(live);let n=0;this.tiles.forEach((t,i)=>{t.dist=F.dist[i];t.wet=t.dist>=0;t.par=F.par[i];if(t.wet)n++});
  const was=this.leaks.length;this.leaks=F.leaks;this.plants.forEach((p,i)=>p.conn=F.conn[i]>=0);
  if(!quiet){if(n>this.wetN)S.flow(n);if(F.leaks.length>was)S.hiss()}
  this.wetN=n;this.allConn=this.plants.every(p=>p.conn||p.saved)},
 /* hints are drawn by the game in a strip under the meter: the shell's toast sits right on top of the plants and is gone in 1.4s */
 tell(m,d=3.6){this.tipS=m;this.tipT=d},
 say(k,m){if(!this.said[k]){this.said[k]=1;this.tell(m)}},
 turn(t,d){t.from=curAng(t)-d;t.rt=0},
 tap(r,c){const t=this.tiles[r*this.C+c];if(this.over||!t||!t.m)return false;this.started=true;this.idle=0;this.hint=null;
  const x=this.gx+(c+.5)*this.cs,y=this.gy+(r+.5)*this.cs;
  if(t.fixed){t.shake=.3;S.nope();this.say('fixed','Bolted down. That one cannot turn');return false}
  this.taps++;t.pop=1;
  if(t.valve){t.open=!t.open;S.valve(t.open);this.fx.ring(x,y,this.cs*.3,t.open?'#2ed573':'#ff4757')}
  else if(t.rusty&&!t.half){t.half=true;this.turn(t,PI/4);S.creak();for(let i=0;i<5;i++)this.fx.add({k:'conf',x:x+rand(-9,9),y:y+rand(-9,9),vx:rand(-40,40),vy:rand(-60,0),g:420,size:rand(2,3.5),life:rand(.35,.6),c:i%2?'#94502c':'#5a2d1b',rot:rand(0,6),vr:rand(-8,8)})}
  else{if(t.half){t.half=false;this.turn(t,PI/4)}else this.turn(t,PI/2);t.m=rot(t.m);S.clunk();if(t.slip)t.slipT=this.D.slipT}
  this.reflood();return true},
 down(p){if(this.over)return;const c=Math.floor((p.x-this.gx)/this.cs),r=Math.floor((p.y-this.gy)/this.cs);if(r<0||c<0||r>=this.R||c>=this.C)return;this.tap(r,c)},
 move(){},up(){},
 rate(){return 1+Math.min(this.leaks.length,4)*.2},
 update(dt){this.t+=dt;const T=this.tiles,C=this.C,cs=this.cs;
  if(this.intro>0)this.intro-=dt;if(this.shake>0)this.shake-=dt;if(this.tipT>0)this.tipT-=dt;
  for(const t of T){if(t.rt<TURN)t.rt+=dt;if(t.pop>0)t.pop=Math.max(0,t.pop-dt*5);if(t.shake>0)t.shake-=dt;
   if(t.valve){const k=t.open?PI*1.5:0;t.wh+=(k-t.wh)*Math.min(1,dt*10)}
   if(t.wet){if(t.dist===0||T[(t.r+DR[t.par])*C+t.c+DC[t.par]].fill>.5)t.fill=Math.min(1,t.fill+dt/.1)}else if(t.fill>0)t.fill=Math.max(0,t.fill-dt/.22)}
  const f=clamp(this.meter/this.maxT,0,1);
  for(const p of this.plants){const tg=p.saved?0:this.over&&!this.won?1.08:.1+.8*Math.pow(1-f,1.3);p.vel+=((tg-p.vis)*90-p.vel*7)*dt;p.vis+=p.vel*dt;if(p.saved){p.savedT+=dt;p.bloom=Math.max(0,p.bloom-dt*1.6)}}
  this.fx.update(dt);this.fxS.update(dt);
  if(this.over){this.endT+=dt;if(this.won)this.drips(dt);if(!this.done&&this.endT>(this.won?1.9:1.5)){this.done=true;this.finish()}return}
  if(!this.started&&this.t>1.6)this.started=true;
  /* loose pipes slip back a quarter turn on their own */
  if(this.started&&!this.allConn)for(const t of T)if(t.slip&&!t.lock){const b=t.slipT;t.slipT-=dt;if(b>1.2&&t.slipT<=1.2)S.warn();
   if(t.slipT<=0){t.slipT=this.D.slipT;if(t.half){t.half=false;this.turn(t,-PI/4)}else{t.m=rotB(t.m);this.turn(t,-PI/2)}S.slip();if(t.wet)this.say('slip','That loose pipe slipped. Tap it to turn it back');this.reflood()}}
  /* water reaching a plant */
  for(const p of this.plants)if(!p.saved&&p.conn&&T[(this.R-1)*C+p.c].fill>=1){p.saved=true;p.vel-=3;p.bloom=1;this.meter=Math.min(this.maxT,this.meter+this.maxT*.08);
   for(let id=(this.R-1)*C+p.c,k=0;k<99;k++){const q=T[id];if(q.slip)q.lock=true;if(q.dist<=0)break;id=(q.r+DR[q.par])*C+q.c+DC[q.par]}   /* a loose pipe that has fed a plant stays put from then on */
   S.revive();this.fx.burst(p.x,this.by-6-74*this.ps,['#8fd8ff','#fff','#58d26b','#ffd23f'],18,170);this.fx.ring(p.x,this.by-6-70*this.ps,24*this.ps,'#fff');this.fx.text(p.x-34*this.ps*p.dir,this.by-6-70*this.ps,'Aaah!','#fff',20);this.sub();this.allConn=this.plants.every(q=>q.conn||q.saved)}
  this.drips(dt);
  if(this.plants.every(p=>p.saved)){this.over=true;this.won=true;this.hint=null;sfx.win();this.fxS.confetti();setPill('');return}
  /* leaks spray */
  this.leakAcc+=dt*28;while(this.leakAcc>=1){this.leakAcc--;for(const l of this.leaks.slice(0,8)){const x=this.gx+(l.c+.5+DC[l.i]*.5)*cs,y=this.gy+(l.r+.5+DR[l.i]*.5)*cs,v=rand(55,150),s=rand(-55,55);
   this.fx.add({k:'puff',x,y,vx:DC[l.i]*v-DR[l.i]*s,vy:DR[l.i]*v+DC[l.i]*s,g:300,size:rand(1.6,2.8),life:rand(.3,.5),c:Math.random()<.3?'#ffffff':'#9be0ff'})}}
  if(this.started&&!this.allConn){this.leakCost+=dt*(this.rate()-1);this.meter-=dt*this.rate();
   if(this.meter<=0){this.meter=0;this.over=true;this.won=false;this.shake=.45;sfx.lose();setPill('0s',true);return}
   if(this.meter<10){const s=Math.ceil(this.meter);if(s!==this.tickS){this.tickS=s;S.tick()}}}
  setPill(Math.ceil(this.meter)+'s',this.leaks.length>0||this.meter<10);
  this.idle+=dt;if(this.level<=3&&!this.arc&&this.idle>(this.taps?5:2.5)&&!this.hint)this.hint=T.filter(t=>t.net&&!t.fixed&&(t.valve?!t.open:t.m!==t.sol||t.half)).sort((a,b)=>a.sd-b.sd)[0]||null;
 },
 drips(dt){this.dripAcc+=dt*22;while(this.dripAcc>=1){this.dripAcc--;for(const p of this.plants)if(p.saved&&p.savedT<2.6)this.fx.add({k:'puff',x:p.x+rand(-this.cs*.2,this.cs*.2),y:this.gy+this.R*this.cs+24,vx:rand(-8,8),vy:rand(60,110),g:260,size:rand(1.5,2.4),life:rand(.25,.4),c:'#9be0ff'})}},
 finish(){const frac=clamp(this.meter/this.maxT,0,1),n=this.plants.length;
  if(this.arc){AP.arcade.end(this.won,this.won?60+140*frac:0);return}
  if(this.won){store.set('pipesSaved',store.get('pipesSaved',0)+n);this.level++;store.set(this.lvk(),this.level);
   const stars=frac>.45?3:frac>.2?2:1;
   modal({title:n>1?'Everyone got a drink!':'Saved!',stars,text:`${n>1?n+' plants':'One plant'} watered in ${this.taps} taps with ${Math.ceil(this.meter)}s to spare.${stars<3?' Fewer leaks leaves more time.':''}`,btns:[{t:'Next level',p:1,f:()=>this.setup()},{t:'Menu',f:()=>location.hash=''}]})}
  else{const k=this.plants.filter(p=>p.saved).length,lc=Math.round(this.leakCost),need=this.tiles.filter(t=>t.net&&!t.fixed&&(t.valve?!t.open:t.m!==t.sol||t.half)).length;
   modal({title:'Too late!',text:`${n>1?k+' of '+n+' plants watered. ':''}${need<=3?'So close: '+(need===1?'one pipe':need+' pipes')+' from done. ':''}${lc>=2?'Spraying pipe ends cost you '+lc+'s: seal leaks first, or line pipes up dry and let the water in last.':'The wilt meter ran dry. Trace back from each pot before you start turning.'}`,btns:[{t:'Try again',p:1,f:()=>this.setup()},{t:'Menu',f:()=>location.hash=''}]})}},
 /* ---- drawing ---- */
 drawStatic(g){const cs=this.cs,R=this.R,C=this.C,gx=this.gx,gy=this.gy,w=C*cs,h=R*cs;
  wall(g,LW,LH);bench(g,this.by,LW,LH);
  g.fillStyle='rgba(30,50,50,.22)';rr(g,gx-11,gy-7,w+22,h+24,16);g.fill();
  g.fillStyle=INK;rr(g,gx-12.5,gy-12.5,w+25,h+25,17);g.fill();g.fillStyle='#c79259';rr(g,gx-10,gy-10,w+20,h+20,15);g.fill();g.fillStyle='#dcab73';rr(g,gx-10,gy-10,w+20,8,6);g.fill();
  g.fillStyle='#22383d';rr(g,gx-3.5,gy-3.5,w+7,h+7,9);g.fill();g.fillStyle='#2d484d';rr(g,gx-1,gy-1,w+2,h+2,7);g.fill();
  for(const t of this.tiles)plate(g,gx+t.c*cs,gy+t.r*cs,cs,t,(t.r+t.c)&1)},
 drawTile(g,t){const cs=this.cs,x=this.gx+(t.c+.5)*cs,y=this.gy+(t.r+.5)*cs,warn=t.slip&&!t.lock&&t.slipT<1.2&&!this.over&&!this.allConn;
  g.save();g.translate(x+(t.shake>0?Math.sin(t.shake*70)*3.2*t.shake/.3:0),y);const sc=1+t.pop*.07;g.scale(sc,sc);
  g.rotate(curAng(t)+(t.half?PI/4:0)+(warn?Math.sin(this.t*36)*.07:0));drawPipe(g,t,cs,this.t);g.restore();
  if(t.slip){const u=t.lock?1:clamp(t.slipT/this.D.slipT,0,1);g.lineCap='round';g.strokeStyle='rgba(20,30,35,.55)';g.lineWidth=5;g.beginPath();g.arc(x,y,cs*.445,0,TAU);g.stroke();
   g.strokeStyle=t.lock?'#2ed573':warn?'#ff4757':'#ffc312';g.lineWidth=3;g.beginPath();g.arc(x,y,cs*.445,-PI/2,-PI/2+TAU*u);g.stroke();g.lineCap='butt'}},
 draw(g){const cs=this.cs,T=this.tiles,pw=cs*.3,gb=this.gy+this.R*cs,t=this.t;
  g.save();if(this.shake>0)g.translate(Math.sin(t*70)*5*this.shake,0);
  blit(g,this.bg,0,0);
  for(const p of this.plants)drawNozzle(g,p.x,gb+3,pw,p.saved&&p.savedT<2.6?1:p.conn?T[(this.R-1)*this.C+p.c].fill:0);
  for(const k of this.tanks){g.save();g.translate(k.x,this.gy-3);g.scale(this.ps,this.ps);drawTank(g,0,0,t+k.c,pw/this.ps);g.restore()}
  for(const tl of T)if(tl.m&&tl.rt>=TURN&&!tl.pop)this.drawTile(g,tl);
  for(const tl of T)if(tl.m&&(tl.rt<TURN||tl.pop))this.drawTile(g,tl);
  /* leak splashes */
  if(!this.over)for(const l of this.leaks){const x=this.gx+(l.c+.5+DC[l.i]*.5)*cs,y=this.gy+(l.r+.5+DR[l.i]*.5)*cs,pu=.5+.5*Math.sin(t*14+l.r*3+l.c);g.fillStyle='rgba(155,224,255,.55)';dot(g,x,y,5+pu*2.5);g.fillStyle='#fff';dot(g,x,y,2.2+pu)}
  if(this.hint){const h=this.hint,x=this.gx+(h.c+.5)*cs,y=this.gy+(h.r+.5)*cs,pu=.5+.5*Math.sin(t*6);g.strokeStyle=`rgba(255,255,255,${.55+pu*.4})`;g.lineWidth=3.5;g.setLineDash([7,6]);g.lineDashOffset=-t*18;g.beginPath();g.arc(x,y,cs*(.44+pu*.04),0,TAU);g.stroke();g.setLineDash([])}
  for(const p of this.plants)drawPlant(g,p.x,this.by-6,p,t,this.ps);
  this.fx.draw(g);g.restore();
  this.drawMeter(g);this.fxS.draw(g);
  if(this.intro>0){const a=clamp(this.intro*2,0,1),s=1+Math.max(0,this.intro-1.3)*2;g.globalAlpha=a;g.save();g.translate(LW/2,this.gy+this.R*cs/2);g.scale(s,s);label(g,'Level '+this.level,0,0,46,'#fff',INK,9);g.restore();g.globalAlpha=1}
  if(this.over){const u=clamp(this.endT/.35,0,1),s=.5+smooth(u)*.5+Math.max(0,.2-Math.abs(this.endT-.35))*.8;g.globalAlpha=u;g.save();g.translate(LW/2,this.gy+this.R*cs/2);g.scale(s,s);label(g,this.won?(this.plants.length>1?'All watered!':'Watered!'):'Too late...',0,0,36,this.won?'#ffd23f':'#ff8a8a',INK,8);g.restore();g.globalAlpha=1}
 },
 drawMeter(g){const f=clamp(this.meter/this.maxT,0,1),x=62,y=62,w=276,h=15,lk=this.leaks.length&&!this.over,low=f<.25&&!this.over,t=this.t;
  g.save();if(lk)g.translate(Math.sin(t*40)*.8,0);
  g.fillStyle='rgba(43,29,58,.9)';rr(g,x-24,y-4.5,w+29,h+9,12);g.fill();g.fillStyle='#4a3a5c';rr(g,x,y,w,h,7.5);g.fill();
  const col=f>.5?'#58d26b':f>.25?'#ffc312':'#ff4757';
  if(f>0){g.fillStyle=col;rr(g,x,y,Math.max(h,w*f),h,7.5);g.fill();if(low){g.globalAlpha=.35+.35*Math.sin(t*10);g.fillStyle='#fff';rr(g,x,y,Math.max(h,w*f),h,7.5);g.fill();g.globalAlpha=1}
   g.fillStyle='rgba(255,255,255,.38)';rr(g,x+4,y+2.5,Math.max(3,w*f-8),3.6,1.8);g.fill()}
  g.fillStyle='rgba(43,29,58,.25)';for(let i=1;i<4;i++)g.fillRect(x+w*i/4-.8,y,1.6,h);
  /* leaf that browns as the meter drops */
  g.save();g.translate(x-12,y+h/2);g.rotate(-.5+(1-f)*1.1);g.beginPath();g.moveTo(0,7.5);g.quadraticCurveTo(8,0,0,-8);g.quadraticCurveTo(-8,0,0,7.5);g.fillStyle=mixc([88,210,107],[176,140,70],1-f);g.fill();g.strokeStyle='rgba(43,29,58,.5)';g.lineWidth=1.2;g.beginPath();g.moveTo(0,6);g.lineTo(0,-5);g.stroke();g.restore();
  const tip=this.tipT>0&&!this.over;
  if(lk&&!tip){const n=this.leaks.length,s=1+.06*Math.sin(t*12);g.save();g.translate(x+w-38,y+h+13);g.scale(s,s);g.fillStyle='rgba(43,29,58,.9)';rr(g,-40,-9.5,80,19,9.5);g.fill();
   g.fillStyle='#9be0ff';g.beginPath();g.arc(-28,1.5,4,0,PI);g.lineTo(-28,-7);g.closePath();g.fill();label(g,`${n} leak${n>1?'s':''} ×${this.rate().toFixed(1)}`,7,.5,11.5,'#9be0ff',INK,0);g.restore()}
  g.restore();
  if(tip){const a=clamp(this.tipT*3,0,1);let px=14.5;g.font=`800 ${px}px "Baloo 2",system-ui,sans-serif`;let tw=(g.measureText(this.tipS)||{}).width||this.tipS.length*7;if(tw>350){px*=350/tw;tw=350}
   g.globalAlpha=a;g.fillStyle='rgba(43,29,58,.92)';rr(g,LW/2-tw/2-15,y+h+8,tw+30,26,13);g.fill();g.fillStyle='rgba(255,255,255,.14)';rr(g,LW/2-tw/2-12,y+h+10.5,tw+24,9,5);g.fill();
   label(g,this.tipS,LW/2,y+h+21.5,px,'#fff3b0',INK,0);g.globalAlpha=1}},
 /* animated card picture for the menu (320x180) */
 art(g,time){const T=time%5.4,k=.6,cs=44,gx=(320/k-5*cs)/2,gy=82,PATH=[[0,0,3],[0,1,10],[0,2,12],[1,2,3],[1,3,10],[1,4,12]];
  wall(g,320,180);g.save();g.scale(k,k);bench(g,gy+2*cs+122,320/k,180/k);
  g.fillStyle=INK;rr(g,gx-12.5,gy-12.5,5*cs+25,2*cs+25,17);g.fill();g.fillStyle='#c79259';rr(g,gx-10,gy-10,5*cs+20,2*cs+20,15);g.fill();g.fillStyle='#2d484d';rr(g,gx-1,gy-1,5*cs+2,2*cs+2,7);g.fill();
  for(let r=0;r<2;r++)for(let c=0;c<5;c++)plate(g,gx+c*cs,gy+r*cs,cs,null,(r+c)&1);
  const on1=T>=1&&T<4.9,on2=T>=1.9&&T<4.9,piece=(r,c,m,o)=>{g.save();g.translate(gx+(c+.5)*cs,gy+(r+.5)*cs);g.rotate(o.ang||0);drawPipe(g,Object.assign({m,fill:0,par:-1,r,c},o),cs,time);g.restore()};
  piece(0,3,6,{});piece(0,4,5,{rusty:true});piece(1,0,9,{});piece(1,1,10,{});
  PATH.forEach(([r,c,m],i)=>{const t0=i<1?-9:i<4?1+(i-1)*.09:1.9+(i-4)*.09,ok=i<1?T<5.1:i<4?on1:on2,fill=ok?clamp((T-t0)/.12,0,1):0;
   const spin=i===1?1:i===4?1.9:0,ang=spin?(T<spin?-PI/2:T<4.9?-PI/2*(1-eob(clamp((T-spin)/TURN,0,1))):-PI/2*eob(clamp((T-4.9)/TURN,0,1))):0;
   piece(r,c,m,{fill,par:[0,3,3,0,3,3][i],ang})});
  if(T>1.25&&T<1.9)for(let j=0;j<7;j++){const u=(time*2.2+j/7)%1;g.fillStyle=j%3?'#9be0ff':'#fff';g.globalAlpha=1-u;dot(g,gx+3*cs+u*30,gy+1.5*cs+Math.sin(j*2.4)*u*16+u*u*14,2.6);g.globalAlpha=1}
  const px=gx+4.5*cs,wet=T>2.35&&T<4.9;drawNozzle(g,px,gy+2*cs+3,cs*.3,wet?1:0);drawTank(g,gx+.5*cs,gy-3,time,cs*.3);
  if(wet&&T<4.2)for(let j=0;j<6;j++){const u=(time*2.6+j/6)%1;g.fillStyle='#9be0ff';g.globalAlpha=1-u*.6;dot(g,px+Math.sin(j*1.9)*10,gy+2*cs+24+u*30,2.1);g.globalAlpha=1}
  const v=T<2.4?lerp(.55,.95,T/2.4):T<4.9?.95*Math.exp(-5*(T-2.4))*Math.cos(13*(T-2.4)):lerp(0,.55,(T-4.9)/.5);
  drawPlant(g,px,gy+2*cs+116,{vis:v,saved:wet,kind:0,dir:-1,seed:1,bloom:wet?Math.max(0,1-(T-2.4)*2):0},time,1);
  g.restore()}
};
AP.register('pipes',Pipes,{big:true,title:'Thirsty Work',blurb:"The greenhouse plants are wilting and the plumbing is a mess. Tap pipes to turn them until water runs from the tank to every pot. Open ends spray water and drain the clock faster."});
})();
