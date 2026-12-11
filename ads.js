'use strict';
/* FAKE AD BREAKS: short parody ads for products that do not exist, shown between some rounds. */
(()=>{
const{$,LW,LH,TAU,COL,rnd,clamp,shade,shuffle,rr,dot,ell,label,sfx,FX,toast,store}=AP;
const frame=$('#frame'),SKIP=3,LEN=10;
const steel=(g,x0,x1)=>{const m=g.createLinearGradient(x0,0,x1,0);m.addColorStop(0,'#8f9aa8');m.addColorStop(.35,'#f4f7fa');m.addColorStop(.6,'#c3ccd6');m.addColorStop(1,'#7c8795');return m};
function sock(g,c,s){g.save();g.scale(s,1);g.fillStyle=shade(c,-.25);rr(g,-22,-76,50,112,14);g.fill();rr(g,-22,-2,104,50,25);g.fill();
 g.fillStyle=c;rr(g,-26,-80,50,112,14);g.fill();rr(g,-26,-6,104,50,25);g.fill();
 g.fillStyle='#fff';g.fillRect(-26,-68,50,9);g.fillRect(-26,-52,50,9);g.fillStyle=shade(c,-.3);dot(g,58,19,17);g.beginPath();g.arc(-12,30,15,0,TAU);g.fill();g.restore()}
const ADS=[
 {brand:'Socks 2',badge:'SEQUEL!',pal:['#3d6bff','#5a83ff','#14235e'],lines:['The long-awaited sequel to socks.','Now includes a left one.'],cta:'ACQUIRE SOCK',fine:'Socks 2 is not real. Honestly, neither was Socks 1.',
  art(g,t){g.save();g.translate(-46,6);g.rotate(-.18+Math.sin(t*3)*.05);sock(g,'#ff4f6d',1);g.restore();g.save();g.translate(40,16);g.rotate(.2-Math.sin(t*3)*.05);sock(g,'#ffc312',-1);g.restore()}},
 {brand:'Big Spoon',badge:'BIG!',pal:['#ff7f50','#ff9a73','#5a1d06'],lines:['Like a spoon, but bigger.','Soup fears it.'],cta:'GET SPOONED',fine:'Not dishwasher safe. Not dishwasher sized.',
  art(g,t){g.save();g.rotate(.35);g.fillStyle='rgba(60,20,0,.2)';ell(g,8,-36,50,64);g.fillStyle=steel(g,-10,10);rr(g,-9,0,18,128,9);g.fill();g.fillStyle=steel(g,-46,46);ell(g,0,-44,46,60);g.fillStyle='rgba(255,255,255,.55)';ell(g,-14,-60,12,24);g.restore();
   const sh=Math.sin(t*38)*2.2;g.fillStyle='#fff';ell(g,-72+sh,92,34,13);g.fillStyle='#e8e2d6';g.beginPath();g.ellipse(-72+sh,92,34,26,0,0,Math.PI);g.fill();g.fillStyle='#ffb21c';ell(g,-72+sh,92,27,9);g.fillStyle='#8fd8ff';dot(g,-116,70+((t*40)%20),4);dot(g,-30,66+((t*40+9)%20),3.4)}},
 {brand:'Gravel+',badge:'$9.99/mo',pal:['#6b7a8f','#8493a8','#1c2430'],lines:['Premium gravel, delivered monthly.','Cancel never.'],cta:'SUBSCRIBE TO ROCKS',fine:'Gravel+ Basic includes pauses between the gravel.',
  art(g,t){g.fillStyle='#8a5a33';rr(g,-92,10,184,92,10);g.fill();g.fillStyle='#a8713f';rr(g,-92,10,184,26,8);g.fill();g.fillStyle='#6d4424';g.fillRect(-92,58,184,6);
   for(let i=0;i<19;i++){const x=-76+(i*53)%152,y=6-((i*29)%34),r=13+(i*7)%10;g.fillStyle=['#c8ced6','#9ba4b0','#e3e7ec','#7f8996'][i%4];ell(g,x,y+Math.sin(t*5+i)*1.5,r,r*.74);g.fillStyle='rgba(255,255,255,.4)';ell(g,x-r*.3,y-r*.3,r*.3,r*.2)}
   label(g,'+',64,-66+Math.sin(t*4)*5,84,'#ffd23f','#1c2430',9)}},
 {brand:'Chairly',badge:'APP!',pal:['#a55eea','#b97cf0','#2c0f52'],lines:['The app that reminds you','that you own a chair.'],cta:'REMIND ME',fine:'Chair not included. Chair assumed.',
  art(g,t){g.fillStyle='rgba(30,0,60,.25)';rr(g,-56,-106,124,224,22);g.fill();g.fillStyle='#1c1630';rr(g,-62,-112,124,224,22);g.fill();g.fillStyle='#f3eefc';rr(g,-54,-98,108,196,14);g.fill();
   g.fillStyle='#8a5a33';rr(g,-22,-6,10,70,4);g.fill();rr(g,-22,22,48,10,4);g.fill();rr(g,16,22,10,44,4);g.fill();rr(g,-22,-10,10,36,4);g.fill();
   const p=clamp((t%3)*4,0,1),y=-88-(1-p)*40;g.save();g.beginPath();g.rect(-54,-98,108,196);g.clip();g.fillStyle='rgba(40,20,80,.18)';rr(g,-47,y+3,94,44,10);g.fill();g.fillStyle='#fff';rr(g,-48,y,96,44,10);g.fill();g.fillStyle='#a55eea';dot(g,-36,y+13,6);
   g.font='800 10.5px Nunito,sans-serif';g.textAlign='left';g.textBaseline='middle';g.fillStyle='#2c0f52';g.fillText('Chairly',-26,y+13);g.font='700 10.5px Nunito,sans-serif';g.fillText('You own a chair.',-41,y+31);g.restore()}},
 {brand:'Pigeon Pro Max',badge:'TITANIUM',pal:['#1e2430','#2c3545','#0b0e14'],lines:['The same pigeon.','Now in titanium.'],cta:'PRE-ORDER BIRD',fine:'Pigeon sold separately from its charger.',
  art(g,t){g.strokeStyle='#ff9a3c';g.lineWidth=5;g.lineCap='round';g.beginPath();g.moveTo(-12,58);g.lineTo(-16,92);g.moveTo(16,58);g.lineTo(20,92);g.moveTo(-28,94);g.lineTo(-4,94);g.moveTo(8,94);g.lineTo(32,94);g.stroke();
   g.fillStyle=steel(g,-80,80);ell(g,-6,14,76,54);g.fillStyle='#6b7684';g.beginPath();g.moveTo(-70,4);g.lineTo(-124,-10);g.lineTo(-74,34);g.closePath();g.fill();
   g.fillStyle=steel(g,20,100);dot(g,56,-48,32);const ir=g.createLinearGradient(30,-30,80,0);ir.addColorStop(0,'#3ddc6a');ir.addColorStop(1,'#a55eea');g.fillStyle=ir;ell(g,46,-18,26,13);
   g.fillStyle='#7c8795';ell(g,-14,18,44,30);g.fillStyle='#ffb21c';g.beginPath();g.moveTo(84,-52);g.lineTo(110,-44);g.lineTo(84,-38);g.closePath();g.fill();g.fillStyle='#ff7f50';dot(g,64,-54,7);g.fillStyle='#14100c';dot(g,65,-54,3.4);
   for(let i=0;i<4;i++){const k=.5+.5*Math.sin(t*5+i*1.9),x=[-90,96,-40,30][i],y=[-56,6,-84,-96][i];g.fillStyle=`rgba(255,255,255,${k})`;g.beginPath();g.moveTo(x,y-11*k);g.lineTo(x+3,y-3);g.lineTo(x+11*k,y);g.lineTo(x+3,y+3);g.lineTo(x,y+11*k);g.lineTo(x-3,y+3);g.lineTo(x-11*k,y);g.lineTo(x-3,y-3);g.closePath();g.fill()}}},
 {brand:'Nap Gym',badge:'JOIN!',pal:['#1ec8d6','#4dd6e1','#06414a'],lines:['$40 a month to lie down','near other people.'],cta:'START RESTING',fine:'Personal trainers available to tuck you in.',
  art(g,t){g.fillStyle='rgba(0,50,60,.2)';rr(g,-108,34,224,60,16);g.fill();g.fillStyle='#2e86ff';rr(g,-112,26,224,60,16);g.fill();g.fillStyle='#5aa2ff';rr(g,-112,26,224,22,12);g.fill();
   g.fillStyle='#fff';rr(g,-100,-4,74,42,16);g.fill();g.fillStyle='#ffd0a8';dot(g,-62,4,22);g.strokeStyle='#5a3418';g.lineWidth=2.6;g.lineCap='round';g.beginPath();g.arc(-70,2,5,.2,Math.PI-.2);g.stroke();g.beginPath();g.arc(-52,2,5,.2,Math.PI-.2);g.stroke();
   const br=Math.sin(t*2)*3;g.fillStyle='#ff4f6d';rr(g,-44,-8-br,150,52+br,22);g.fill();g.fillStyle='#ff8098';rr(g,-44,-8-br,150,16,10);g.fill();
   for(let i=0;i<3;i++){const u=((t*.5+i/3)%1);g.globalAlpha=1-u;label(g,'Z',-34+u*60+i*6,-34-u*70,18+u*22,'#fff','#06414a',5)}g.globalAlpha=1}},
 {brand:'Meeting Sauce',badge:'4% MORE!',pal:['#2ed573','#58e090','#0b4a25'],lines:["Uncle Dale's Meeting Sauce.",'Makes any meeting 4% saucier.'],cta:'SAUCE MY CALENDAR',fine:'Do not apply sauce to actual coworkers.',
  art(g,t){g.fillStyle='#c9202f';g.beginPath();for(let i=0;i<11;i++){const a=i/11*TAU,r=i%2?44:70+Math.sin(t*3+i)*5;g.lineTo(78+Math.cos(a)*r,70+Math.sin(a)*r*.5)}g.closePath();g.fill();
   g.save();g.rotate(-.12+Math.sin(t*2.5)*.05);g.fillStyle='rgba(0,50,20,.22)';rr(g,-34,-44,76,138,18);g.fill();g.fillStyle='#e8203c';rr(g,-40,-50,76,138,18);g.fill();g.fillStyle='#ff5a70';rr(g,-34,-44,14,120,7);g.fill();
   g.fillStyle='#e8203c';rr(g,-16,-92,28,50,8);g.fill();g.fillStyle='#ffd23f';rr(g,-20,-110,36,24,7);g.fill();g.fillStyle='#fff8e6';rr(g,-32,-14,60,62,8);g.fill();
   label(g,'MEETING',-2,4,11.5,'#c9202f','',0);label(g,'SAUCE',-2,20,15,'#c9202f','',0);g.fillStyle='#0b4a25';g.fillRect(-22,32,40,3);g.restore()}},
 {brand:'Lawn Insurance',badge:'COVERED!',pal:['#ffc312','#ffd65c','#5a4300'],lines:['Is your grass covered?','(By more grass, yes.)'],cta:'INSURE A BLADE',fine:'Policy void if lawn is, at any point, outdoors.',
  art(g,t){g.fillStyle='#7a4f2a';rr(g,-104,44,208,54,12);g.fill();g.fillStyle='#2bb955';rr(g,-104,26,208,34,10);g.fill();
   for(let i=0;i<26;i++){const x=-98+i*7.8,h=22+(i*13)%18,sw=Math.sin(t*3+i*.7)*4;g.fillStyle=i%2?'#3ddc6a':'#25a84b';g.beginPath();g.moveTo(x-4,30);g.quadraticCurveTo(x+sw*.5,30-h*.6,x+sw,30-h);g.quadraticCurveTo(x+sw*.5+3,30-h*.5,x+4,30);g.closePath();g.fill()}
   g.save();g.translate(0,-34+Math.sin(t*3)*4);g.fillStyle='rgba(60,45,0,.25)';g.beginPath();g.moveTo(4,-52);g.lineTo(52,-38);g.quadraticCurveTo(52,30,4,58);g.quadraticCurveTo(-44,30,-44,-38);g.closePath();g.fill();
   g.fillStyle='#2e86ff';g.beginPath();g.moveTo(0,-56);g.lineTo(48,-42);g.quadraticCurveTo(48,26,0,54);g.quadraticCurveTo(-48,26,-48,-42);g.closePath();g.fill();g.fillStyle='#5aa2ff';g.beginPath();g.moveTo(0,-56);g.lineTo(0,54);g.quadraticCurveTo(-48,26,-48,-42);g.closePath();g.fill();
   g.strokeStyle='#fff';g.lineWidth=9;g.lineCap=g.lineJoin='round';g.beginPath();g.moveTo(-20,-2);g.lineTo(-5,14);g.lineTo(22,-20);g.stroke();g.restore()}}
];
const REPLIES=['It is not real. Nothing here is.','You cannot buy this. Nobody can.','Thank you for your interest in a lie.','Order received by no one.','That button is decorative.','Still fake. Good instincts though.'];
let on=store.get('ads',true),count=0,lastT=-1e9,order=[],kinds=[],prev=null;
const pick=()=>{if(!order.length)order=shuffle(ADS.map((_,i)=>i));return ADS[order.pop()]};
const Ad={
 start(done,reel){Object.assign(this,{ad:pick(),done,reel,t:0,fx:new FX(),clicks:0,ended:false});sfx.go()},
 end(){if(this.ended)return;this.ended=true;finish(this)},
 setup(){},
 update(dt){this.t+=dt;this.fx.update(dt);if(this.t>LEN)this.end()},
 down(p){
  if(p.y<64&&p.x>LW-120){if(this.reel||this.t>=SKIP){sfx.tap();this.end()}else sfx.nope();return}
  if(this.reel&&p.y<64&&p.x<130){location.hash='';return}
  if(Math.abs(p.x-200)<140&&Math.abs(p.y-636)<34){this.clicks++;sfx.pop(this.clicks);this.fx.burst(p.x,p.y,['#fff','#ffd23f',this.ad.pal[1]],12,150);toast(REPLIES[(this.clicks-1)%REPLIES.length])}},
 draw(g){const a=this.ad,t=this.t,[c1,c2,ink]=a.pal;
  g.fillStyle=c1;g.fillRect(0,0,LW,LH);
  g.save();g.translate(200,292);g.rotate(t*.22);g.fillStyle=c2;for(let i=0;i<12;i++){g.beginPath();g.moveTo(0,0);g.arc(0,0,720,i*TAU/12,i*TAU/12+TAU/24);g.closePath();g.fill()}g.restore();
  g.fillStyle='rgba(255,255,255,.28)';dot(g,200,292,138+Math.sin(t*3)*7);g.fillStyle='rgba(255,255,255,.22)';dot(g,200,292,108);
  const pop=Math.min(1,t*3.2),s=(pop<1?pop*pop*1.12:1+Math.sin(t*4)*.035)*1.12;
  g.save();g.translate(200,292+Math.sin(t*2.2)*7);g.rotate(Math.sin(t*1.7)*.05);g.scale(s,s);a.art(g,t);g.restore();
  /* starburst badge */
  const bs=clamp((t-.35)*4,0,1);if(bs>0){g.save();g.translate(324,158);g.rotate(.22+Math.sin(t*2.6)*.07);g.scale(bs*(1+Math.sin(t*6)*.04),bs*(1+Math.sin(t*6)*.04));
   g.fillStyle='rgba(0,0,0,.2)';g.beginPath();for(let i=0;i<28;i++){const q=i/28*TAU,r=i%2?44:56;g.lineTo(3+Math.cos(q)*r,4+Math.sin(q)*r)}g.closePath();g.fill();
   g.fillStyle='#ff3b4e';g.beginPath();for(let i=0;i<28;i++){const q=i/28*TAU,r=i%2?44:56;g.lineTo(Math.cos(q)*r,Math.sin(q)*r)}g.closePath();g.fill();
   label(g,a.badge,0,1,a.badge.length>7?14:a.badge.length>5?17:21,'#fff','',0);g.restore()}
  label(g,a.brand,200,470,a.brand.length>12?35:a.brand.length>9?42:52,'#fff',ink,10);
  const ph=a.lines.length*27+22;g.fillStyle='rgba(0,0,0,.18)';rr(g,26,504,348,ph,18);g.fill();g.fillStyle='#fffaf0';rr(g,26,500,348,ph,18);g.fill();
  a.lines.forEach((l,i)=>label(g,l,200,525+i*27,19,ink,'',0));
  const cs=1+Math.sin(t*6)*.035;g.save();g.translate(200,636);g.scale(cs,cs);g.fillStyle='rgba(0,0,0,.28)';rr(g,-132,-24,264,58,20);g.fill();g.fillStyle='#ffd23f';rr(g,-132,-30,264,58,20);g.fill();g.fillStyle='#fff3b0';rr(g,-124,-25,248,12,8);g.fill();
  label(g,a.cta,0,1,a.cta.length>15?20:24,'#2b1d3a','',0);g.restore();
  g.font='700 12.5px Nunito,sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillStyle='rgba(255,255,255,.92)';g.fillText('*'+a.fine,200,706);g.fillText('This is a joke ad. The product does not exist.',200,726);
  /* chrome: label, skip, timeline */
  g.fillStyle='rgba(0,0,0,.45)';rr(g,12,16,this.reel?92:84,30,15);g.fill();g.font='800 13.5px Nunito,sans-serif';g.fillStyle='#fff';g.fillText(this.reel?'‹ Menu':'Fake ad',12+(this.reel?46:42),31.5);
  if(!this.reel&&t<SKIP){g.fillStyle='rgba(0,0,0,.45)';dot(g,LW-34,31,17);g.strokeStyle='#fff';g.lineWidth=3;g.lineCap='round';g.beginPath();g.arc(LW-34,31,13,-Math.PI/2,-Math.PI/2+TAU*(1-t/SKIP));g.stroke();g.fillStyle='#fff';g.font='800 14px Nunito,sans-serif';g.fillText(Math.ceil(SKIP-t),LW-34,32)}
  else{g.fillStyle='rgba(0,0,0,.6)';rr(g,LW-98,16,86,30,15);g.fill();g.fillStyle='#fff';g.font='800 14px Nunito,sans-serif';g.fillText(this.reel?'Next ›':'Skip ›',LW-55,31.5)}
  g.fillStyle='rgba(255,255,255,.35)';g.fillRect(0,0,LW,4);g.fillStyle='#fff';g.fillRect(0,0,LW*Math.min(1,t/LEN),4);
  this.fx.draw(g)}
};
/* a one-operation sum with whole-number answers, as a break between games */
const BX=[108,292],BY=[486,578];
const Quiz={
 start(done,reel){const op=rnd(0,3);let a,b,ans,sym;
  if(op===0){a=rnd(6,60);b=rnd(6,60);ans=a+b;sym='+'}
  else if(op===1){a=rnd(20,99);b=rnd(5,a-3);ans=a-b;sym='\u2212'}
  else if(op===2){a=rnd(2,12);b=rnd(2,12);ans=a*b;sym='\u00d7'}
  else{b=rnd(2,12);ans=rnd(2,12);a=b*ans;sym='\u00f7'}
  const set=new Set([ans]);for(const c of shuffle([ans+1,ans-1,ans+2,ans-2,ans+10,ans-10,ans+b,ans-b,ans+3])){if(set.size>=4)break;if(c>0)set.add(c)}
  for(let k=4;set.size<4;k++)set.add(ans+k);
  Object.assign(this,{done,reel,t:0,fx:new FX(),q:`${a} ${sym} ${b}`,ans,opts:shuffle([...set]),wrong:{},solved:0,first:true,ended:false});sfx.go()},
 end(){if(this.ended)return;this.ended=true;finish(this)},
 setup(){},
 update(dt){this.t+=dt;this.fx.update(dt);if(this.solved&&this.t-this.solved>1.1)this.end()},
 down(p){
  if(p.y<64&&p.x>LW-120){if(this.reel||this.t>=SKIP){sfx.tap();this.end()}else sfx.nope();return}
  if(this.reel&&p.y<64&&p.x<130){location.hash='';return}
  if(this.solved)return;
  for(let i=0;i<4;i++){if(Math.abs(p.x-BX[i%2])>82||Math.abs(p.y-BY[i>>1])>38||this.wrong[i])continue;
   if(this.opts[i]===this.ans){this.solved=this.t;sfx.win();this.fx.burst(BX[i%2],BY[i>>1],COL,26,220);
    if(this.first&&AP.arcade.on){AP.arcade.score+=10;this.fx.text(200,330,'+10 bonus','#ffd23f',26,1.1)}}
   else{this.wrong[i]=this.t;this.first=false;sfx.nope()}}},
 draw(g){const t=this.t;
  g.fillStyle='#fff3d6';g.fillRect(0,0,LW,LH);g.fillStyle='rgba(190,140,60,.12)';for(let y=0;y<LH;y+=28)g.fillRect(0,y,LW,1.5);
  g.fillStyle='rgba(90,55,20,.25)';rr(g,22,86,356,318,20);g.fill();g.fillStyle='#8a5a33';rr(g,18,80,364,318,20);g.fill();g.fillStyle='#a8713f';rr(g,18,80,364,14,10);g.fill();
  const bg=g.createLinearGradient(0,96,0,380);bg.addColorStop(0,'#2f7a5e');bg.addColorStop(1,'#1f5c46');g.fillStyle=bg;rr(g,32,96,336,286,10);g.fill();
  g.fillStyle='rgba(255,255,255,.05)';g.save();g.beginPath();g.rect(32,96,336,286);g.clip();for(let i=0;i<5;i++){g.save();g.translate(80+i*70,240);g.rotate(-.5);g.fillRect(-12,-200,24,400);g.restore()}g.restore();
  g.fillStyle='#fff';rr(g,244,386,56,9,4);g.fill();g.fillStyle='#ffd23f';rr(g,306,386,34,9,4);g.fill();
  label(g,'Pop quiz',200,140,28,'#ffd23f','',0);
  const pop=Math.min(1,t*4),s=pop<1?.6+pop*.4:1;g.save();g.translate(200,236);g.scale(s,s);label(g,this.q,0,0,this.q.length>8?58:68,'#fff','',0);g.restore();
  if(this.solved){const u=Math.min(1,(t-this.solved)*5);g.save();g.translate(200,320);g.scale(.7+u*.3,.7+u*.3);label(g,'= '+this.ans+'  Correct!',0,0,32,'#9df2bd','',0);g.restore()}
  else label(g,'= ?',200,318,38,'rgba(255,255,255,.75)','',0);
  this.opts.forEach((o,i)=>{const x=BX[i%2],y=BY[i>>1],w=this.wrong[i],ok=this.solved&&o===this.ans,sh=w&&t-w<.35?Math.sin((t-w)*60)*5:0,c=w?'#b9b2a3':ok?'#2bd66a':COL[[1,0,4,5][i]];
   g.save();g.translate(x+sh,y);if(ok){const k=1+Math.sin((t-this.solved)*14)*.05;g.scale(k,k)}g.globalAlpha=w?.55:1;
   g.fillStyle=shade(c,-.3);rr(g,-78,-30,156,74,20);g.fill();g.fillStyle=c;rr(g,-78,-36,156,74,20);g.fill();g.fillStyle='rgba(255,255,255,.25)';rr(g,-70,-30,140,14,8);g.fill();
   label(g,o,0,3,34,'#fff',shade(c,-.45),6);g.restore()});
  g.font='700 13px Nunito,sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillStyle='#7a5a20';g.fillText('Not an ad. One sum between you and the next game.',200,662);
  if(AP.arcade.on)g.fillText('Right first time is worth 10 bonus points.',200,684);
  g.fillStyle='rgba(60,40,10,.55)';rr(g,12,16,this.reel?92:104,30,15);g.fill();g.font='800 13.5px Nunito,sans-serif';g.fillStyle='#fff';g.fillText(this.reel?'\u2039 Menu':'Brain break',12+(this.reel?46:52),31.5);
  if(!this.reel&&t<SKIP){g.fillStyle='rgba(60,40,10,.55)';dot(g,LW-34,31,17);g.strokeStyle='#fff';g.lineWidth=3;g.lineCap='round';g.beginPath();g.arc(LW-34,31,13,-Math.PI/2,-Math.PI/2+TAU*(1-t/SKIP));g.stroke();g.fillStyle='#fff';g.font='800 14px Nunito,sans-serif';g.fillText(Math.ceil(SKIP-t),LW-34,32)}
  else{g.fillStyle='rgba(60,40,10,.7)';rr(g,LW-98,16,86,30,15);g.fill();g.fillStyle='#fff';g.font='800 14px Nunito,sans-serif';g.fillText(this.reel?'Next \u203a':'Skip \u203a',LW-55,31.5)}
  this.fx.draw(g)}
};
/* the rotation: two ads for every sum, in shuffled order */
function begin(done,reel){if(!frame.classList.contains('adon'))prev=AP.getScene();frame.classList.add('adon');if(!kinds.length)kinds=shuffle(['ad','ad','quiz']);const S=kinds.pop()==='quiz'?Quiz:Ad;S.start(done,reel);AP.setScene(S)}
function finish(S){if(S.reel){begin(null,true);return}frame.classList.remove('adon');AP.setScene(prev);S.done&&S.done()}
/* called by the shell before "next level / try again" style buttons run: shows a break on every other one */
AP.adBreak=fn=>{if(!on){fn();return}count++;lastT=performance.now();begin(fn,false)};
AP.adReel=()=>begin(null,true);
const tg=$('#adToggle');
if(tg){const show=()=>{tg.textContent=on?'On':'Off';tg.setAttribute('aria-pressed',on)};show();tg.onclick=()=>{on=!on;store.set('ads',on);show()}}
})();
