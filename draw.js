'use strict';
/* SCRIBBLE SHIELD: drag one pencil line with limited ink; it turns solid, drops, and has to keep the swarm off Pip until the clock runs out. */
(()=>{
const{LW,LH,TAU,COL,clamp,lerp,store,rr,dot,ell,label,sfx,FX,toast,modal,hud,setSub,setPill}=AP;
const G=1300,H=1/120,PR=5,SP=5,CR=15,IR=4,GY=545,RR=11;
/* the world is WW units wide and drawn S times bigger, so Pip is ~45px on the 400px canvas; WT/WB are the world y of the HUD line and the canvas bottom */
const GYS=606,RM=.35;let WW,S,WT,WB;
function setScale(w){WW=w;S=LW/WW;WT=GY-(GYS-62)/S;WB=GY+(LH-GYS)/S}setScale(270);
/* Big boards: a 400-unit world drawn at 1:1, with two or three shelter sites side by side */
const BW=400,SW=200;
const INKC='#3b3340',PAPER='#fbf2dc';
const PIPC=['#6cc4ff','#ff9ec4'];
function mulberry(a){return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}

/* cheapest verified solver stroke (px of ink) for levels 1..40, baked by the headless test */
const SOL=[99,99,68,107,81,101,142,99,92,191,156,167,99,102,123,99,157,110,120,188,105,179,104,129,99,109,176,99,127,159,166,104,186,165,189,99,99,86,119,167];

/* ================= levels ================= */
const PLAN=[0,'flat','flat','pit','step','dip','slope','twinflat','ledge','step','twinslope','twinstep','twinledge','flat','slope','twindip','ledge','twinflat','step','twindip','twinslope'];
const POOL=['flat','step','dip','slope','ledge','twinflat','twinledge','twinstep','twindip','twinslope'];
function layoutKey(L){return L<=40?L:21+((L-21)%20)}
function makeLevel(L){
 const k=layoutKey(L),R=mulberry(k*7919+13),rn=(a,b)=>a+R()*(b-a),d=Math.min(k,20);
 const tpl=k<=20?PLAN[k]:POOL[Math.floor(R()*POOL.length)];
 const twin=tpl.startsWith('twin'),base=twin?tpl.slice(4):tpl;
 const two=k<=20?[5,8,10,12,14,15,16,17,18,19,20].includes(k):R()<.8;
 let spk=k<=20?[9,13,14,16,17,18,20].includes(k):R()<.6;
 const spk2=k<=20?[13,16].includes(k):R()<.6;/* spikes on both sides of a lone creature */
 const rck=k<=20?[13,16,17,18,19,20].includes(k):R()<.6;
 let ground,planks=[],cr=[],spikes=[],cx=rn(112,160),sup=null;const far2=k>=10&&base!=='pit'&&base!=='dip',dx=far2?rn(56,68):rn(42,54),E=WW+20;
 if(base==='flat'){
  ground=[[-20,GY],[E,GY]];
  if(R()<.65){const xb=cx+rn(74,92),h=rn(28,58);ground=[[-20,GY],[xb,GY],[xb+14,GY-h],[E,GY-h]]}
  cr.push([cx,GY-CR]);if(twin)cr.push([cx-dx,GY-CR]);
  if(spk){const x2=cx-(twin?dx:0)-CR-(spk2?rn(17,21):rn(18,24));spikes.push([x2-rn(28,36),x2]);if(spk2&&!twin){const x1=cx+CR+rn(17,21);spikes.push([x1,x1+rn(22,30)])}}
 }else if(base==='pit'||base==='dip'){
  const hw=twin?rn(48,53):base==='pit'?rn(25,29):rn(27,32),dp=base==='pit'?rn(40,48):rn(16,24);
  cx=rn(100,170);
  ground=[[-20,GY],[cx-hw-3,GY],[cx-hw,GY+dp],[cx+hw,GY+dp],[cx+hw+3,GY],[E,GY]];
  if(twin){cr.push([cx-dx/2,GY+dp-CR],[cx+dx/2,GY+dp-CR])}else cr.push([cx+rn(-4,4),GY+dp-CR]);
  spk=false;
 }else if(base==='step'){
  cx=twin&&far2?rn(130,150):rn(108,150);const h=rn(52,68),xs=cx+CR+rn(8,13);
  ground=[[-20,GY],[xs,GY],[xs+3,GY-h],[E,GY-h]];
  cr.push([cx,GY-CR]);if(twin)cr.push([cx-dx,GY-CR]);
  if(spk){const x2=cx-(twin?dx:0)-CR-rn(18,24);spikes.push([x2-rn(28,36),x2])}
 }else if(base==='slope'){
  const X0=26,RUN=WW-52,rise=rn(78,100),ya=GY-rise*.75,yb=GY+rise*.25;cx=rn(120,168);
  ground=[[-20,ya],[X0,ya],[X0+RUN,yb],[E,yb]];
  const len=Math.hypot(RUN,rise),nx=rise/len,ny=-RUN/len,at=x=>{const sy=ya+(x-X0)/RUN*rise;return[x+nx*CR,sy+ny*CR]};
  cr.push(at(cx));if(twin)cr.push(at(cx-dx));
  if(spk){const x1=cr[0][0]+CR+rn(19,25);spikes.push([x1,x1+rn(28,36)])}
 }else{/* ledge */
  const py=rn(405,440),hw=twin?rn(72,82):rn(46,56);cx=twin?rn(124,146):rn(105,165);
  ground=[[-20,GY+30],[E,GY+30]];planks.push({x1:cx-hw,y1:py,x2:cx+hw,y2:py,r:7});
  if(twin){cr.push([cx-dx/2,py-7-CR],[cx+dx/2,py-7-CR])}else cr.push([cx,py-7-CR]);
  sup=x=>x>=cx-hw&&x<=cx+hw?py-7:GY+30;
  if(spk){const g0=CR+rn(18,22),a=twin?dx/2:0;if(hw-a-g0>12)spikes.push([cx-hw+3,cx-a-g0]);if((spk2||twin)&&hw-a-g0>12&&!(twin&&!spk2))spikes.push([cx+a+g0,cx+hw-3])}
 }
 const gyf=x=>{for(let i=0;i<ground.length-1;i++){const a=ground[i],b=ground[i+1];if(x<=b[0])return a[1]+(b[1]-a[1])*clamp((x-a[0])/(b[0]-a[0]),0,1)}return ground[ground.length-1][1]};
 const rocks=[];if(rck){const n=k<17?2:3;for(let i=0;i<n;i++){const c=cr[Math.floor(R()*cr.length)];rocks.push({t:1.2+i*2.5+rn(0,1),x:clamp(c[0]+rn(-36,36),16,WW-16)})}}
 /* nests (never hung in the path of a rock) */
 const nests=[],far=(x,y)=>rocks.every(r=>Math.abs(r.x-x)>29)&&cr.every(c=>Math.hypot(c[0]-x,c[1]-y)>150)&&nests.every(n=>Math.hypot(n[0]-x,n[1]-y)>90)&&y<gyf(x)-60;
 const slots=[()=>[rn(30,62),rn(228,266)],()=>[rn(WW-62,WW-30),rn(228,266)],()=>[clamp(cx+rn(-40,40),40,WW-40),rn(228,244)],()=>[rn(28,46),rn(285,345)],()=>[rn(WW-46,WW-28),rn(285,345)]];
 const want=two?2:1;
 if(base==='ledge'&&(two||R()<.5)){nests.push([clamp(cx+(R()<.5?-1:1)*rn(30,90),30,WW-30),GY+30-17,1])}
 for(let tries=0;nests.length<want&&tries<60;tries++){const s=k===1?slots[1]():slots[Math.floor(R()*slots.length)]();if(far(s[0],s[1]))nests.push([s[0],s[1],0])}
 if(!nests.length)nests.push([WW-40,232,0]);
 const flip=k>1&&R()<.5,mx=x=>flip?WW-x:x;
 const Lv={L,k,tpl,base,twin,
  ground:(flip?ground.slice().reverse():ground).map(p=>[mx(p[0]),p[1]]),
  planks:planks.map(p=>({x1:mx(flip?p.x2:p.x1),y1:p.y1,x2:mx(flip?p.x1:p.x2),y2:p.y2,r:p.r})),
  cr:cr.map(c=>[mx(c[0]),c[1]]),
  spikes:spikes.map(s=>flip?[WW-s[1],WW-s[0]]:s),
  nests:nests.map(n=>[mx(n[0]),n[1],n[2]]),
  rocks:rocks.map(r=>({t:r.t,x:mx(r.x)})),
  n:8+d,speed:78+d*2.4,time:8+Math.min(2,d/10),
  slack:(k<=4?1.12+.9*Math.exp(-(k-1)/4.5):1.07+.95*Math.exp(-(k-1)/4.2))+(spikes.length>1&&!twin?.1:0)};
 Lv.gy=x=>gyf(mx(x));Lv.sup=sup?x=>sup(mx(x)):Lv.gy;
 const sol=SOL[k-1];Lv.sol=sol||0;Lv.ink=sol?Math.round(sol*Lv.slack):9999;
 return Lv}


/* ================= Big boards =================
   Two shelter sites side by side (a third, a plank hung in the sky, from level 6). Each site is a
   Small-style puzzle; the player gets one line per site from one shared pot of ink, then the swarm comes.
   BIG[k-1] = [layout variant, cheapest verified ink] for k=1..40, baked by the headless bot. */
const BIG=[[0,198],[0,198],[0,125],[0,195],[0,139],[0,280],[0,398],[0,349],[0,304],[0,380],[0,436],[0,333],[0,297],[0,279],[0,382],[0,297],[0,417],[0,358],[0,337],[0,468],[0,325],[0,520],[0,431],[0,349],[0,374],[0,300],[0,401],[0,436],[0,396],[0,313],[0,398],[0,297],[0,307],[0,350],[0,432],[0,399],[0,356],[0,258],[0,422],[0,320]];
function supOf(ground){return x=>{for(let i=0;i<ground.length-1;i++){const a=ground[i],b=ground[i+1];if(x<=b[0])return a[1]+(b[1]-a[1])*clamp((x-a[0])/((b[0]-a[0])||1),0,1)}return ground[ground.length-1][1]}}
/* one site in local coordinates u in [0,SW]; spikes carry the index of the plank they sit on (-1 = ground) */
function bigSite(R,base,twin,o){
 const rn=(a,b)=>a+R()*(b-a),dx=o.far2?rn(56,68):rn(42,54);
 let ground=[],planks=[],cr=[],spikes=[],lo,hi,shift=true;
 if(base==='flat'){
  cr.push([0,GY-CR]);if(twin)cr.push([-dx,GY-CR]);const left=twin?-dx:0;lo=left-CR-38;hi=CR+38;
  if(o.spk){const x2=left-CR-rn(18,24),w=rn(26,32);spikes.push([x2-w,x2,-1]);lo=x2-w-24;
   if(o.spk2&&!twin){const x1=CR+rn(17,21),w2=rn(22,28);spikes.push([x1,x1+w2,-1]);hi=x1+w2+24}}
 }else if(base==='pit'||base==='dip'){
  const hw=twin?rn(48,53):base==='pit'?rn(25,29):rn(27,32),dp=base==='pit'?rn(40,48):rn(16,24);
  ground=[[-hw-3,GY],[-hw,GY+dp],[hw,GY+dp],[hw+3,GY]];
  if(twin){const dd=Math.min(dx,2*hw-2*CR-4);cr.push([-dd/2,GY+dp-CR],[dd/2,GY+dp-CR])}else cr.push([rn(-4,4),GY+dp-CR]);
  lo=-hw-40;hi=hw+40;
 }else if(base==='step'){
  const h=rn(52,68),xs=CR+rn(8,13);ground=[[xs,GY],[xs+3,GY-h]];
  cr.push([0,GY-CR]);if(twin)cr.push([-dx,GY-CR]);const left=twin?-dx:0;lo=left-CR-38;hi=xs+44;
  if(o.spk){const x2=left-CR-rn(18,24),w=rn(26,32);spikes.push([x2-w,x2,-1]);lo=x2-w-24}
  /* the step runs on to the far edge of the site */
  const sh=Math.max(6,Math.min(SW-6-hi,(SW-(hi-lo))/2+rn(-12,12)))-lo;
  ground=[[0,GY],[xs+sh,GY],[xs+3+sh,GY-h],[SW-3,GY-h],[SW,GY]];
  for(const c of cr)c[0]+=sh;for(const p of spikes){p[0]+=sh;p[1]+=sh}shift=false;
 }else if(base==='slope'){
  const X0=10,RUN=SW-20,rise=rn(64,80),ya=GY-rise*.75,yb=GY+rise*.25;
  ground=[[0,GY],[X0,ya],[X0+RUN,yb],[SW,GY]];
  const len=Math.hypot(RUN,rise),nx=rise/len,ny=-RUN/len,at=x=>{const sy=ya+(x-X0)/RUN*rise;return[x+nx*CR,sy+ny*CR]};
  const need=(o.spk?CR+25+34+22:CR+40);let cx=clamp(rn(80,120),X0+40+(twin?dx:0)+CR,X0+RUN-need);
  cr.push(at(cx));if(twin)cr.push(at(cx-dx));
  if(o.spk){const x1=cr[0][0]+CR+rn(19,25);spikes.push([x1,x1+rn(26,32),-1])}shift=false;
 }else{/* ledge: a plank hung over a lower floor */
  const py=o.sky?rn(445,460):rn(405,440),hw=twin?rn(66,74):rn(46,56),cx=SW/2+rn(-1,1)*(SW/2-hw-14);
  ground=[[0,GY],[3,GY+30],[SW-3,GY+30],[SW,GY]];planks.push({x1:cx-hw,y1:py,x2:cx+hw,y2:py,r:7});
  const a=twin?Math.min(dx,2*hw-2*CR-30)/2:0;
  if(twin)cr.push([cx-a,py-7-CR],[cx+a,py-7-CR]);else cr.push([cx,py-7-CR]);
  if(o.spk){const g0=CR+rn(18,22);if(hw-a-g0>12)spikes.push([cx-hw+3,cx-a-g0,0]);if((o.spk2||twin)&&hw-a-g0>12&&!(twin&&!o.spk2))spikes.push([cx+a+g0,cx+hw-3,0])}
  shift=false}
 if(shift){const room=SW-(hi-lo),sh=Math.max(4,room/2+rn(-1,1)*Math.min(14,room/2-4))-lo;
  ground=[[0,GY]].concat(ground.map(p=>[p[0]+sh,p[1]]),[[SW,GY]]);for(const c of cr)c[0]+=sh;for(const p of spikes){p[0]+=sh;p[1]+=sh}}
 return{ground,planks,cr,spikes}}
function makeBig(L,variant){
 const k=layoutKey(L),bk=BIG[k-1]||[0,0],v=variant==null?bk[0]:variant,R=mulberry(k*104729+71+v*7919),rn=(a,b)=>a+R()*(b-a),d=Math.min(k,20);
 /* the same feature schedule as Small: what level k throws at you, Big throws at every site */
 const two=k<=20?[5,8,10,12,14,15,16,17,18,19,20].includes(k):R()<.8;
 const spkL=k<=20?[9,13,14,16,17,18,20].includes(k):R()<.6,spk2L=k<=20?[13,16].includes(k):R()<.6,rck=k<=20?[13,16,17,18,19,20].includes(k):R()<.6;
 const known=[];for(let i=1;i<=Math.min(k,20);i++)if(!known.includes(PLAN[i]))known.push(PLAN[i]);
 const tA=k<=20?PLAN[k]:POOL[Math.floor(R()*POOL.length)],sky=k>=6,K=sky?3:2;
 const tB=known.length>1&&R()<.75?known[Math.floor(R()*known.length)]:tA;
 const ox=[0,SW],ground=[[-20,GY]],planks=[],cr=[],spikes=[],sites=[];
 const far2=k>=10;
 [tA,tB].forEach((tpl,si)=>{
  const twin=tpl.startsWith('twin'),base=twin?tpl.slice(4):tpl;
  const spk=spkL&&base!=='pit'&&base!=='dip'&&(si===0||R()<.7),spk2=spk2L&&si===0;
  const st=bigSite(R,base,twin,{spk,spk2,far2:far2&&base!=='pit'&&base!=='dip',sky}),flip=k>1&&R()<.5,mu=u=>(flip?SW-u:u)+ox[si];
  const g=(flip?st.ground.slice().reverse():st.ground).map(p=>[mu(p[0]),p[1]]);
  for(const p of g){const l=ground[ground.length-1];if(Math.abs(l[0]-p[0])>.01||Math.abs(l[1]-p[1])>.01)ground.push(p)}
  const pi=planks.length;for(const p of st.planks)planks.push({x1:mu(flip?p.x2:p.x1),y1:p.y1,x2:mu(flip?p.x1:p.x2),y2:p.y2,r:p.r});
  const c0=cr.length;for(const c of st.cr)cr.push([mu(c[0]),c[1]]);
  for(const p of st.spikes){const a=mu(p[0]),b=mu(p[1]);spikes.push([Math.min(a,b),Math.max(a,b),p[2]<0?-1:pi+p[2]])}
  sites.push({crs:cr.slice(c0).map((c,j)=>c0+j),lo:ox[si],hi:ox[si]+SW,plank:st.planks.length?pi:-1})});
 ground.push([BW+20,GY]);
 if(sky){/* the third site: a plank hung high in the middle */
  const twin=k>=12&&R()<.4,hw=twin?rn(66,72):rn(44,52),cx=BW/2+rn(-12,12),py=GY-rn(228,242),pi=planks.length;
  planks.push({x1:cx-hw,y1:py,x2:cx+hw,y2:py,r:7});const c0=cr.length,a=twin?rn(22,28):0;
  if(twin)cr.push([cx-a,py-7-CR],[cx+a,py-7-CR]);else cr.push([cx+rn(-6,6),py-7-CR]);
  if(spkL&&R()<.6){const g0=CR+rn(18,22),sd=R()<.5?-1:1;if(hw-a-g0>12)spikes.push(sd<0?[cx-hw+3,cx-a-g0,pi]:[cx+a+g0,cx+hw-3,pi])}
  sites.push({crs:[c0].concat(twin?[c0+1]:[]),lo:cx-hw-20,hi:cx+hw+20,plank:pi,sky:1})}
 const gyf=supOf(ground);
 const pl=i=>{const p=planks[i];return x=>x>=p.x1&&x<=p.x2?p.y1-7:gyf(x)};
 const sup=x=>{let y=gyf(x);for(const p of planks)if(x>=p.x1&&x<=p.x2&&p.y1-7<y)y=p.y1-7;return y};
 for(const S0 of sites)S0.sup=S0.sky?pl(S0.plank):S0.plank>=0?pl(S0.plank):gyf;
 const Lv={L,k,tpl:tA+'+'+tB+(sky?'+sky':''),base:'big',twin:false,big:true,ground,planks,cr,sites,K,
  spikes:spikes.map(p=>[p[0],p[1],p[2]<0?gyf:pl(p[2])]),
  n:Math.round((8+d)*(K===2?1.5:2)),speed:78+d*2.4,time:8+Math.min(2,d/10)+(K-1)*1.5,strokes:K,
  slack:(k<=4?1.12+.9*Math.exp(-(k-1)/4.5):1.07+.95*Math.exp(-(k-1)/4.2))+(spk2L?.1:0)};
 /* rocks: one per site at first, aimed near a random friend, never under somebody else's plank */
 const rocks=[];
 if(rck){const n=(k<17?2:3)+K-1;for(let i=0;i<n;i++){const si=i%K,S0=sites[si],c=cr[S0.crs[Math.floor(R()*S0.crs.length)]];let x=0;
   for(let t=0;t<12;t++){x=clamp(c[0]+rn(-36,36),16,BW-16);if(S0.sky||planks.every((p,j)=>j===S0.plank||x<p.x1-RR-8||x>p.x2+RR+8))break}
   rocks.push({t:1.2+i*(Lv.time-2.4)/n+rn(0,.8),x,site:si})}}
 Lv.rocks=rocks;
 /* nests */
 const nests=[],skyP=sky?planks[planks.length-1]:null;
 const far=(x,y)=>rocks.every(r=>Math.abs(r.x-x)>29)&&cr.every(c=>Math.hypot(c[0]-x,c[1]-y)>145)&&nests.every(n=>Math.hypot(n[0]-x,n[1]-y)>90)&&y<gyf(x)-60&&
  (!skyP||!(x>skyP.x1-34&&x<skyP.x2+34&&y>skyP.y1-80));
 const slots=[()=>[rn(30,64),rn(170,250)],()=>[rn(BW-64,BW-30),rn(170,250)],()=>[rn(150,250),rn(110,160)],()=>[rn(28,46),rn(270,330)],()=>[rn(BW-46,BW-28),rn(270,330)],()=>[rn(90,140),rn(120,190)],()=>[rn(BW-140,BW-90),rn(120,190)]];
 const want=two?K+1:K;
 for(let tries=0;nests.length<want&&tries<80;tries++){const s0=k===1&&nests.length<2?slots[nests.length]():slots[Math.floor(R()*slots.length)]();if(far(s0[0],s0[1]))nests.push([s0[0],s0[1],0])}
 if(!nests.length)nests.push([BW-40,200,0]);
 Lv.nests=nests;Lv.gy=gyf;Lv.sup=sup;
 Lv.sol=bk[1]||0;Lv.ink=bk[1]?Math.round(bk[1]*Lv.slack):9999;
 return Lv}
/* candidate strokes over one site's friends (same two families as cands) */
function candsSite(Lv,S0){
 const xs=S0.crs.map(i=>Lv.cr[i][0]),x0=Math.min(...xs),x1=Math.max(...xs),out=[],sup=S0.sup,WS=[21,24,27,30,34,38,43,48,54,60,68,76,92],RS=[0,5,10,16,22,28,34,40,48,58,68];
 const ok=(xl,xr)=>xl>=Math.max(10,S0.lo-30)&&xr<=Math.min(WW-10,S0.hi+30);
 for(const wl of WS)for(const wr of WS)for(const rise of RS)for(const ins of[0,.5,1]){
  const xl=x0-wl,xr=x1+wr;if(!ok(xl,xr))continue;
  const yl=sup(xl)-PR-1.6,yr=sup(xr)-PR-1.6,top=Math.min(yl,yr)-rise,p=[[xl,yl]];
  const il=ins*Math.min(yl-top,wl),ir=ins*Math.min(yr-top,wr);
  if(yl-top>1)p.push([xl+il,top]);else if(ins)continue;
  if(yr-top>1){if(xr-ir>xl+il+1)p.push([xr-ir,top]);p.push([xr,yr])}else p.push([xr,top]);
  let len=0;for(let i=1;i<p.length;i++)len+=Math.hypot(p[i][0]-p[i-1][0],p[i][1]-p[i-1][1]);out.push({pts:p,len})}
 for(const wl of WS)for(const wr of WS)for(const h of[32,36,40,45,52,60])for(const ins of[0,.4,.8]){
  const xl=x0-wl,xr=x1+wr;if(!ok(xl,xr))continue;
  const yl=sup(xl)-PR-1.6,yr=sup(xr)-PR-1.6;if(Math.abs(yl-yr)<4)continue;
  const p=[[xl,yl],[xl+ins*Math.min(h,wl),yl-h],[xr-ins*Math.min(h,wr),yr-h],[xr,yr]];
  let len=0;for(let i=1;i<p.length;i++)len+=Math.hypot(p[i][0]-p[i-1][0],p[i][1]-p[i-1][1]);out.push({pts:p,len})}
 out.sort((a,b)=>a.len-b.len);return out}
/* a whole Big attempt: strokes are drawn in order, each after the last one settles */
function simMulti(Lv,strokes,seed,ink){
 const W=newWorld(Lv,seed);W.ink=ink||99999;let used=0;
 for(const pts of strokes){if(W.phase!=='ready')return null;const st=trace(W,pts);
  let want=0;for(let i=1;i<pts.length;i++)want+=Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]);
  if(st.pts.length<2||st.len<want-2||st.hit)return null;used+=st.len;release(W,st);
  for(let i=0;i<120*8&&W.phase==='drop';i++)step(W)}
 for(let i=0;i<120*30&&W.phase!=='won'&&W.phase!=='lost';i++)step(W);
 return{win:W.phase==='won',why:W.why,victim:W.victim,used,W}}

/* ================= physics ================= */
let hnx=0,hny=0,hd=0;
function mkSeg(x1,y1,x2,y2,r,solid){const dx=x2-x1,dy=y2-y1,l=Math.hypot(dx,dy)||1;return{x1,y1,x2,y2,dx,dy,il:1/(l*l),nx:dy/l,ny:-dx/l,r,solid,lo:Math.min(x1,x2)-24,hi:Math.max(x1,x2)+24}}
function segHit(s,x,y,r){
 if(x<s.lo||x>s.hi)return false;
 const px=x-s.x1,py=y-s.y1,t=(px*s.dx+py*s.dy)*s.il;
 if(s.solid&&t>0&&t<1){const dn=px*s.nx+py*s.ny;if(dn<r&&dn>-16){hnx=s.nx;hny=s.ny;hd=r-dn;return true}return false}
 const tc=t<0?0:t>1?1:t,ex=px-s.dx*tc,ey=py-s.dy*tc,d2=ex*ex+ey*ey,Rr=r+s.r;
 if(d2>=Rr*Rr)return false;const dd=Math.sqrt(d2)||1e-6;hnx=ex/dd;hny=ey/dd;hd=Rr-dd;return true}
function newWorld(Lv,seed){
 const segs=[];for(let i=0;i<Lv.ground.length-1;i++){const a=Lv.ground[i],b=Lv.ground[i+1];segs.push(mkSeg(a[0],a[1],b[0],b[1],0,true))}
 for(const p of Lv.planks)segs.push(mkSeg(p.x1,p.y1,p.x2,p.y2,p.r,false));
 return{Lv,segs,rng:mulberry(seed||1),phase:'ready',pt:0,time:0,tick:0,left:Lv.time,at:0,ink:Lv.ink,
  cr:Lv.cr.map((c,i)=>({x:c[0],y:c[1],x0:c[0],y0:c[1],vx:0,vy:0,fl:0,i,gr:true})),
  B:null,Bs:[],strokes:Lv.strokes||1,bugs:[],rocks:[],shards:[],stinger:null,snap:null,sched:Lv.rocks.map(r=>({t:r.t,x:r.x,done:0})),ev:[],why:'',victim:-1}}
function onSpikes(Lv,x,y,r){for(const s of Lv.spikes){const sp=s[2]||Lv.sup;if(x>s[0]-r+1.5&&x<s[1]+r-1.5&&y+r>sp(x)-13&&y-r<sp(x)+6)return true}return false}
function freeAt(W,x,y){
 if(x<6||x>WW-6||y<WT+7||y>WB-34)return false;
 if(y>W.Lv.gy(x)-2||onSpikes(W.Lv,x,y,PR+1))return false;/* never inside the dirt, however deep */
 for(const s of W.segs)if(segHit(s,x,y,PR+.8))return false;
 for(const c of W.cr){const dx=x-c.x,dy=y-c.y;if(dx*dx+dy*dy<(CR+PR+1.5)*(CR+PR+1.5))return false}
 for(const B of W.Bs)if(x>B.bx0-12&&x<B.bx1+12&&y>B.by0-12&&y<B.by1+12)for(let i=0;i<B.n;i++){const dx=x-B.wx[i],dy=y-B.wy[i];if(dx*dx+dy*dy<(2*PR+.8)*(2*PR+.8))return false}
 return true}
/* the pencil follows the pointer in small steps and slides along anything solid instead of sticking to it */
function extendStroke(W,st,x,y){
 if(st.full)return;
 if(!st.pts.length){if(freeAt(W,x,y))st.pts.push([x,y]);return}
 const l=st.pts[st.pts.length-1];let gx=l[0],gy=l[1],adv=0;
 const n=Math.ceil(Math.hypot(x-gx,y-gy)/1.5)+3;
 for(let i=0;i<n;i++){
  const dx=x-gx,dy=y-gy,d=Math.hypot(dx,dy);if(d<.75)break;
  const sg=Math.min(1.5,d),ux=dx/d*sg,uy=dy/d*sg;let nx=gx+ux,ny=gy+uy,slid=false;
  if(!freeAt(W,nx,ny)){st.hit=true;slid=true;
   if(Math.abs(ux)>.35&&freeAt(W,gx+ux,gy)){nx=gx+ux;ny=gy}else if(Math.abs(uy)>.35&&freeAt(W,gx,gy+uy)){nx=gx;ny=gy+uy}else break}
  const m=Math.hypot(nx-gx,ny-gy);
  if(st.len+adv+m>W.ink-(W.used||0)){st.full=true;break}
  gx=nx;gy=ny;adv+=m;
  if(slid&&adv>=1.4){st.pts.push([gx,gy]);st.len+=adv;adv=0}}
 if(adv>=1.4||(st.full&&adv>0)){st.pts.push([gx,gy]);st.len+=adv}}
function resample(pts){const out=[pts[0].slice()];let need=SP;
 for(let i=1;i<pts.length;i++){let ax=pts[i-1][0],ay=pts[i-1][1];const bx=pts[i][0],by=pts[i][1];let d=Math.hypot(bx-ax,by-ay);
  while(d>=need){const f=need/d;ax+=(bx-ax)*f;ay+=(by-ay)*f;out.push([ax,ay]);d-=need;need=SP}need-=d}
 const e=pts[pts.length-1],o=out[out.length-1];if(Math.hypot(e[0]-o[0],e[1]-o[1])>1.5)out.push(e.slice());return out}
function release(W,st){
 const p=resample(st.pts),n=p.length;let cx=0,cy=0;for(const q of p){cx+=q[0];cy+=q[1]}cx/=n;cy/=n;
 const lx=new Float64Array(n),ly=new Float64Array(n);let I=0;
 for(let i=0;i<n;i++){lx[i]=p[i][0]-cx;ly[i]=p[i][1]-cy;I+=lx[i]*lx[i]+ly[i]*ly[i]}
 const j1=[],j2=[];for(let i=0;i<n;i++){j1.push(Math.sin(i*1.7)*1.3+Math.sin(i*.61)*.8);j2.push(Math.cos(i*2.3)*1.5)}
 W.B={x:cx,y:cy,a:0,x0:cx,y0:cy,a0:0,vx:0,vy:0,w:0,lx,ly,n,I:I/n+PR*PR*.5,m:Math.max(.4,st.len/100),wx:new Float64Array(n),wy:new Float64Array(n),still:0,asleep:false,j1,j2,land:0};
 cache(W.B);W.Bs.push(W.B);W.used=(W.used||0)+st.len;W.strokes--;W.phase='drop';W.pt=0;W.ev.push('release')}
function cache(B){const c=Math.cos(B.a),s=Math.sin(B.a);let a=1e9,b=-1e9,cc=1e9,d=-1e9;for(let i=0;i<B.n;i++){const x=B.x+c*B.lx[i]-s*B.ly[i],y=B.y+s*B.lx[i]+c*B.ly[i];B.wx[i]=x;B.wy[i]=y;if(x<a)a=x;if(x>b)b=x;if(y<cc)cc=y;if(y>d)d=y}B.bx0=a;B.bx1=b;B.by0=cc;B.by1=d}
/* one rigid positional correction at a shape point (XPBD style), with Coulomb friction */
function push(B,i,nx,ny,d,mu,wo,o){
 let c=Math.cos(B.a),s=Math.sin(B.a),rx=c*B.lx[i]-s*B.ly[i],ry=s*B.lx[i]+c*B.ly[i];
 const im=1/B.m,iI=1/(B.m*B.I),rn=rx*ny-ry*nx,w1=im+rn*rn*iI,lam=d/(w1+wo);
 B.x+=nx*lam*im;B.y+=ny*lam*im;B.a+=rn*lam*iI;
 if(o){o.x-=nx*lam*wo;o.y-=ny*lam*wo}
 if(mu<=0)return;
 c=Math.cos(B.a);s=Math.sin(B.a);rx=c*B.lx[i]-s*B.ly[i];ry=s*B.lx[i]+c*B.ly[i];
 const c0=Math.cos(B.a0),s0=Math.sin(B.a0),qx=B.x0+c0*B.lx[i]-s0*B.ly[i],qy=B.y0+s0*B.lx[i]+c0*B.ly[i];
 const tx=-ny,ty=nx;let dt=(B.x+rx-qx)*tx+(B.y+ry-qy)*ty;if(o)dt-=(o.x-o.x0)*tx+(o.y-o.y0)*ty;
 const mc=mu*lam*w1,cc=dt>mc?mc:dt<-mc?-mc:dt,rt=rx*ty-ry*tx,wt=im+rt*rt*iI,lt=-cc/(wt+wo);
 B.x+=tx*lt*im;B.y+=ty*lt*im;B.a+=rt*lt*iI;
 if(o){o.x-=tx*lt*wo;o.y-=ty*lt*wo}}
function shapeSolve(W,B){
 const segs=W.segs,multi=W.Bs.length>1;
 for(let i=0;i<B.n;i++){
  let c=Math.cos(B.a),s=Math.sin(B.a),px=B.x+c*B.lx[i]-s*B.ly[i],py=B.y+s*B.lx[i]+c*B.ly[i];
  for(const sg of segs){if(segHit(sg,px,py,PR)){if(hd>B.land)B.land=hd;push(B,i,hnx,hny,hd,sg.solid?.3:.4,0,null);c=Math.cos(B.a);s=Math.sin(B.a);px=B.x+c*B.lx[i]-s*B.ly[i];py=B.y+s*B.lx[i]+c*B.ly[i]}}
  if(px<PR)push(B,i,1,0,PR-px,.2,0,null);else if(px>WW-PR)push(B,i,-1,0,px-(WW-PR),.2,0,null);
  for(const o of W.cr){const dx=px-o.x,dy=py-o.y,d2=dx*dx+dy*dy,Rr=PR+CR;if(d2<Rr*Rr){const dd=Math.sqrt(d2)||1e-6;push(B,i,dx/dd,dy/dd,Rr-dd,.5,.5,o);c=Math.cos(B.a);s=Math.sin(B.a);px=B.x+c*B.lx[i]-s*B.ly[i];py=B.y+s*B.lx[i]+c*B.ly[i]}}
  for(const o of W.rocks){const dx=px-o.x,dy=py-o.y,d2=dx*dx+dy*dy,Rr=PR+RR;if(d2<Rr*Rr){const dd=Math.sqrt(d2)||1e-6;o.hit=1;push(B,i,dx/dd,dy/dd,Rr-dd,.15,1/RM,o);c=Math.cos(B.a);s=Math.sin(B.a);px=B.x+c*B.lx[i]-s*B.ly[i];py=B.y+s*B.lx[i]+c*B.ly[i]}}
  /* other lines (Big boards) are solid to this one */
  if(multi)for(const O of W.Bs){if(O===B||px<O.bx0-12||px>O.bx1+12||py<O.by0-12||py>O.by1+12)continue;
   for(let j=0;j<O.n;j++){const dx=px-O.wx[j],dy=py-O.wy[j],d2=dx*dx+dy*dy,Rr=2*PR;if(d2<Rr*Rr){const dd=Math.sqrt(d2)||1e-6;if(Rr-dd>B.land)B.land=Rr-dd;push(B,i,dx/dd,dy/dd,Rr-dd,.4,0,null);c=Math.cos(B.a);s=Math.sin(B.a);px=B.x+c*B.lx[i]-s*B.ly[i];py=B.y+s*B.lx[i]+c*B.ly[i]}}}
 }}
function circSolve(W,o,r,mu){
 for(const sg of W.segs){if(segHit(sg,o.x,o.y,r)){o.x+=hnx*hd;o.y+=hny*hd;if(hny<-.3)o.gr=true;
  const tx=-hny,ty=hnx,dt=(o.x-o.x0)*tx+(o.y-o.y0)*ty,mc=mu*hd,cc=dt>mc?mc:dt<-mc?-mc:dt;o.x-=tx*cc;o.y-=ty*cc}}
 if(o.x<r)o.x=r;else if(o.x>WW-r)o.x=WW-r}
function lose(W,why,i){if(W.phase==='won'||W.phase==='lost')return;W.phase='lost';W.pt=0;W.why=why;W.victim=i;W.ev.push('lost')}
function step(W){
 W.time+=H;if(W.phase==='ready'&&!W.Bs.length)return;W.pt+=H;
 const Bs=W.Bs,Lv=W.Lv;
 if(W.phase==='attack'){W.left-=H;W.at+=H;
  for(const r of W.sched)if(!r.done&&W.at>=r.t){r.done=1;W.rocks.push({x:r.x,y:WT-14,x0:r.x,y0:WT-14,vx:0,vy:80,gr:false,rot:0,hit:0});W.ev.push('rock')}
  if(W.left<=0){W.left=0;W.phase='won';W.pt=0;W.ev.push('won')}}
 /* wake */
 for(const B of Bs)if(B.asleep){for(const c of W.cr)if(c.vx*c.vx+c.vy*c.vy>144)B.asleep=false;
  for(const r of W.rocks)if(r.vx*r.vx+r.vy*r.vy>400&&r.x>B.bx0-30&&r.x<B.bx1+30&&r.y>B.by0-40&&r.y<B.by1+30)B.asleep=false;if(!B.asleep)B.still=0}
 for(const B of Bs){B.live=!B.asleep;
  if(B.live){B.vy+=G*H;const sp=Math.hypot(B.vx,B.vy);if(sp>900){B.vx*=900/sp;B.vy*=900/sp}B.w=clamp(B.w,-12,12);
   B.x0=B.x;B.y0=B.y;B.a0=B.a;B.x+=B.vx*H;B.y+=B.vy*H;B.a+=B.w*H;B.land=0}}
 for(const c of W.cr){c.vy+=G*H;c.x0=c.x;c.y0=c.y;c.x+=c.vx*H;c.y+=c.vy*H;c.gr=false;if(c.fl>0)c.fl-=H}
 for(const r of W.rocks){r.vy+=G*H;r.x0=r.x;r.y0=r.y;r.x+=r.vx*H;r.y+=r.vy*H;r.gr=false}
 for(let it=0;it<6;it++){
  for(const B of Bs)if(B.live)shapeSolve(W,B);
  for(const c of W.cr)circSolve(W,c,CR,1.2);
  for(const r of W.rocks){const qx=r.x,qy=r.y;circSolve(W,r,RR,.3);if(r.x!==qx||r.y!==qy)r.hit=1;
   for(const B of Bs)if(B.asleep&&r.x>B.bx0-20&&r.x<B.bx1+20&&r.y>B.by0-20&&r.y<B.by1+20)for(let i=0;i<B.n;i++){const dx=r.x-B.wx[i],dy=r.y-B.wy[i],d2=dx*dx+dy*dy,Rr=PR+RR;if(d2<Rr*Rr){const dd=Math.sqrt(d2)||1e-6;r.x+=dx/dd*(Rr-dd);r.y+=dy/dd*(Rr-dd);r.hit=1}}
   for(const c of W.cr){const dx=c.x-r.x,dy=c.y-r.y,d2=dx*dx+dy*dy,Rr=CR+RR;if(d2<Rr*Rr){r.hit=1;if(it===0)lose(W,'rock',c.i)}}}
 }
 for(let i=W.rocks.length-1;i>=0;i--){const r=W.rocks[i];if(r.hit||r.y>WB+30){W.shards.push([r.x,r.y]);W.rocks.splice(i,1);W.ev.push('crack')}}
 for(const B of Bs)if(B.live){B.vx=(B.x-B.x0)/H*.999;B.vy=(B.y-B.y0)/H*.999;B.w=(B.a-B.a0)/H*.995;cache(B);
  if(B.land>1.2&&!B.thud){B.thud=1;W.ev.push('thud')}
  if(B.vx*B.vx+B.vy*B.vy<30&&Math.abs(B.w)<.06){B.still+=H;if(B.still>.45){B.asleep=true;B.vx=B.vy=B.w=0}}else B.still=0}
 for(const c of W.cr){c.vx=(c.x-c.x0)/H;c.vy=(c.y-c.y0)/H;if(c.gr)c.vx*=.9;
  if(W.phase!=='lost')for(const s of Lv.spikes)if(c.x+CR*.6>s[0]&&c.x-CR*.6<s[1]&&Math.abs(c.y+CR-(s[2]||Lv.sup)(c.x))<10)lose(W,'spike',c.i)}
 for(const r of W.rocks){r.vx=(r.x-r.x0)/H;r.vy=(r.y-r.y0)/H;r.rot+=3*H}
 for(const B of Bs)if(B.live&&B.by0>WB+80){B.asleep=true;B.vx=B.vy=B.w=0}
 for(const B of Bs)if(B.live&&Lv.spikes.length&&W.phase!=='lost'&&W.phase!=='won')for(let i=0;i<B.n;i++)if(onSpikes(Lv,B.wx[i],B.wy[i],PR)){W.snap=[B.wx[i],B.wy[i]];W.snapB=B;lose(W,'snap',-1);break}
 if((W.tick++&1)===0)bugs(W,2*H);
 const B=W.B;
 if(W.phase==='drop'&&W.pt>.5&&(B.asleep||W.pt>3.6)){
  /* Big boards: more lines to draw before the swarm comes */
  if(W.strokes>0&&W.ink-W.used>=26){W.phase='ready';W.pt=0;W.ev.push('next');return}
  W.phase='attack';W.pt=0;W.ev.push('attack');
  const R=W.rng,ns=Lv.nests;for(let i=0;i<Lv.n;i++){const n=ns[i%ns.length];W.bugs.push({x:n[0],y:n[1]+6,vx:0,vy:0,nest:i%ns.length,delay:.15+i*.07+R()*.1,on:false,ph:R()*TAU,wf:7+R()*6,sp:.85+R()*.3,det:0,sgn:R()<.5?1:-1,tx:0,ty:0,tg:0,re:0,hit:0,dir:1})}}}
function clearAt(W,x,y){for(const s of W.segs)if(segHit(s,x,y,IR-.6))return false;for(const B of W.Bs)if(x>B.bx0-9&&x<B.bx1+9&&y>B.by0-9&&y<B.by1+9){const Rr=(PR+IR-.6)*(PR+IR-.6);for(let i=0;i<B.n;i++){const dx=x-B.wx[i],dy=y-B.wy[i];if(dx*dx+dy*dy<Rr)return false}}return true}
function bugs(W,dt){
 const R=W.rng,Lv=W.Lv,won=W.phase==='won';
 for(const b of W.bugs){
  if(!b.on){b.delay-=dt;if(b.delay>0)continue;b.on=true;const a=R()*TAU;b.vx=Math.cos(a)*70;b.vy=Math.sin(a)*70}
  if(b.gone||b===W.stinger)continue;
  b.re-=dt;if(b.re<=0){b.re=.8+R()*.6;let bd=1e9;for(const c of W.cr){const d=Math.hypot(c.x-b.x,c.y-b.y)*(.8+R()*.4);if(d<bd){bd=d;b.tg=c.i}}}
  const c=W.cr[b.tg];let ux=c.x-b.x,uy=c.y-b.y;const dist=Math.hypot(ux,uy)||1;ux/=dist;uy/=dist;
  let wx,wy,spd=Lv.speed*b.sp;if(dist>115)spd=Math.max(spd,235);const ox=b.x,oy=b.y;
  if(won){wx=(b.x<WW/2?-1:1)*.7;wy=-1;spd*=1.5}
  else{wx=ux;wy=uy;if(b.det>0){b.det-=dt;wx=b.tx+ux*.3;wy=b.ty+uy*.3}
   b.ph+=dt*b.wf;const wb=Math.sin(b.ph)*.45;wx+=-uy*wb;wy+=ux*wb}
  const wl=Math.hypot(wx,wy)||1,k=Math.min(1,7*dt);
  b.vx+=(wx/wl*spd-b.vx)*k;b.vy+=(wy/wl*spd-b.vy)*k;
  b.x+=b.vx*dt;b.y+=b.vy*dt;if(Math.abs(b.vx)>12)b.dir=b.vx>0?1:-1;
  if(won){if(b.y<WT-40||b.x<-20||b.x>WW+20)b.gone=true;continue}
  let nx=0,ny=0,hit=false;
  for(const r of W.rocks){const dx=b.x-r.x,dy=b.y-r.y,d2=dx*dx+dy*dy,Rr=RR+IR;if(d2<Rr*Rr){const dd=Math.sqrt(d2)||1e-6;b.x+=dx/dd*(Rr-dd);b.y+=dy/dd*(Rr-dd);nx+=dx/dd;ny+=dy/dd;hit=true}}
  for(const sg of W.segs)if(segHit(sg,b.x,b.y,IR)){b.x+=hnx*hd;b.y+=hny*hd;nx+=hnx;ny+=hny;hit=true}
  if(b.x<IR){b.x=IR;nx+=1;hit=true}else if(b.x>WW-IR){b.x=WW-IR;nx-=1;hit=true}
  if(b.y<WT+4){b.y=WT+4;ny+=1;hit=true}
  for(const B of W.Bs)if(b.x>B.bx0-10&&b.x<B.bx1+10&&b.y>B.by0-10&&b.y<B.by1+10){const Rr=PR+IR,wxs=B.wx,wys=B.wy;
   for(let i=0;i<B.n;i++){const dx=b.x-wxs[i],dy=b.y-wys[i],d2=dx*dx+dy*dy;if(d2<Rr*Rr){const dd=Math.sqrt(d2)||1e-6,p=Rr-dd;b.x+=dx/dd*p;b.y+=dy/dd*p;nx+=dx/dd;ny+=dy/dd;hit=true;b.hit=.12}}}
  /* squeezed or shoved too far in one frame: stay put rather than pop through a wall */
  if(hit&&!clearAt(W,b.x,b.y)||Math.hypot(b.x-ox,b.y-oy)>6.5){if(clearAt(W,ox,oy)){b.x=ox;b.y=oy}b.vx*=.3;b.vy*=.3}
  if(b.hit>0)b.hit-=dt;
  if(hit){const nl=Math.hypot(nx,ny)||1;nx/=nl;ny/=nl;const vn=b.vx*nx+b.vy*ny;if(vn<0){b.vx-=vn*nx;b.vy-=vn*ny}
   if(nx*ux+ny*uy<-.25){if(b.det<=0){if(R()<.4)b.sgn=-b.sgn;b.det=.6+R()*.9}b.tx=-ny*b.sgn;b.ty=nx*b.sgn}}
  if(W.phase==='attack'){
   for(const o of W.cr){const dx=o.x-b.x,dy=o.y-b.y,d2=dx*dx+dy*dy;if(d2<1600)o.fl=.25;if(d2<(CR+IR-1.5)*(CR+IR-1.5)){W.stinger=b;lose(W,'sting',o.i);break}}}
 }
 /* a little personal space keeps the swarm from collapsing into one dot */
 const bs=W.bugs;for(let i=0;i<bs.length;i++){const a=bs[i];if(!a.on||a.gone)continue;for(let j=i+1;j<bs.length;j++){const b=bs[j];if(!b.on||b.gone)continue;const dx=b.x-a.x,dy=b.y-a.y,d2=dx*dx+dy*dy;if(d2<49&&d2>.01){const d=Math.sqrt(d2),f=(7-d)*4;a.vx-=dx/d*f;a.vy-=dy/d*f;b.vx+=dx/d*f;b.vy+=dy/d*f}}}}

/* ================= scripted player ================= */
function cands(Lv){
 const xs=Lv.cr.map(c=>c[0]),x0=Math.min(...xs),x1=Math.max(...xs),out=[],WS=[21,24,27,30,34,38,43,48,54,60,68,76,92],RS=[0,5,10,16,22,28,34,40,48,58,68];
 for(const wl of WS)for(const wr of WS)for(const rise of RS)for(const ins of[0,.5,1]){
  const xl=x0-wl,xr=x1+wr;if(xl<10||xr>390)continue;
  const yl=Lv.sup(xl)-PR-1.6,yr=Lv.sup(xr)-PR-1.6,top=Math.min(yl,yr)-rise,p=[[xl,yl]];
  const il=ins*Math.min(yl-top,wl),ir=ins*Math.min(yr-top,wr);
  if(yl-top>1)p.push([xl+il,top]);else if(ins)continue;
  if(yr-top>1){if(xr-ir>xl+il+1)p.push([xr-ir,top]);p.push([xr,yr])}else p.push([xr,top]);
  let len=0;for(let i=1;i<p.length;i++)len+=Math.hypot(p[i][0]-p[i-1][0],p[i][1]-p[i-1][1]);
  out.push({pts:p,len})}
 /* second family: a roof that runs parallel to the ground under it (slopes, steps) */
 for(const wl of WS)for(const wr of WS)for(const h of[32,36,40,45,52,60])for(const ins of[0,.4,.8]){
  const xl=x0-wl,xr=x1+wr;if(xl<10||xr>WW-10)continue;
  const yl=Lv.sup(xl)-PR-1.6,yr=Lv.sup(xr)-PR-1.6;if(Math.abs(yl-yr)<4)continue;
  const p=[[xl,yl],[xl+ins*Math.min(h,wl),yl-h],[xr-ins*Math.min(h,wr),yr-h],[xr,yr]];
  let len=0;for(let i=1;i<p.length;i++)len+=Math.hypot(p[i][0]-p[i-1][0],p[i][1]-p[i-1][1]);
  out.push({pts:p,len})}
 out.sort((a,b)=>a.len-b.len);return out}
function trace(W,pts){const st={pts:[],len:0,full:false};for(const p of pts)extendStroke(W,st,p[0],p[1]);return st}
/* run a whole attempt headlessly: returns {win,why,used} or null if the stroke cannot be drawn as asked */
function simulate(Lv,pts,seed,ink){
 const W=newWorld(Lv,seed);if(ink)W.ink=ink;const st=trace(W,pts);
 let want=0;for(let i=1;i<pts.length;i++)want+=Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]);
 if(st.pts.length<2||st.len<want-2||st.hit)return null;
 release(W,st);for(let i=0;i<120*20&&W.phase!=='won'&&W.phase!=='lost';i++)step(W);
 return{win:W.phase==='won',why:W.why,used:st.len,W}}

/* ================= sound ================= */
let AC=null,buzzG=null,scrG=null;
function audio(){
 if(AC)return AC;
 try{const C=window.AudioContext||window.webkitAudioContext;if(!C)return null;AC=new C();
  buzzG=AC.createGain();buzzG.gain.value=0;const f=AC.createBiquadFilter();f.type='bandpass';f.frequency.value=820;f.Q.value=.7;
  [[158,27],[171,31],[244,19]].forEach(([fr,lf])=>{const o=AC.createOscillator();o.type='sawtooth';o.frequency.value=fr;const l=AC.createOscillator(),lg=AC.createGain();l.frequency.value=lf;lg.gain.value=14;l.connect(lg);lg.connect(o.frequency);o.connect(f);o.start();l.start()});
  f.connect(buzzG);buzzG.connect(AC.destination);
  const nb=AC.createBuffer(1,AC.sampleRate,AC.sampleRate),d=nb.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;
  const src=AC.createBufferSource();src.buffer=nb;src.loop=true;const bp=AC.createBiquadFilter();bp.type='bandpass';bp.frequency.value=3400;bp.Q.value=.6;
  scrG=AC.createGain();scrG.gain.value=0;src.connect(bp);bp.connect(scrG);scrG.connect(AC.destination);src.start();
 }catch(e){AC=null}
 return AC}
function vol(gn,v){if(!AC||!gn)return;try{if(store.get('mute',false))v=0;const t=AC.currentTime;gn.gain.cancelScheduledValues(t);gn.gain.setTargetAtTime(v,t,.04);gn.gain.setTargetAtTime(0,t+.3,.07)}catch(e){}}
function blip(f,d,type,v,f2){if(!AC||store.get('mute',false))return;try{const t=AC.currentTime,o=AC.createOscillator(),gn=AC.createGain();o.type=type;o.frequency.setValueAtTime(f,t);if(f2)o.frequency.exponentialRampToValueAtTime(f2,t+d);gn.gain.setValueAtTime(v,t);gn.gain.exponentialRampToValueAtTime(.0001,t+d);o.connect(gn);gn.connect(AC.destination);o.start(t);o.stop(t+d+.03)}catch(e){}}

/* ================= drawing ================= */
function drawPip(g,x,y,s,mood,t,lx,ly,col){
 g.save();g.translate(x,y);g.scale(s,s);
 let sq=1+Math.sin(t*3)*.02,by=0;
 if(mood==='cheer'){by=-Math.abs(Math.sin(t*8))*9;sq=1+Math.sin(t*16)*.06}
 else if(mood==='flinch')sq=.86;
 else if(mood==='scared')g.translate(Math.sin(t*51)*.7,0);
 g.fillStyle='rgba(70,45,20,.16)';ell(g,0,15.5,13-by*-.3,3);
 g.translate(0,by+15);g.scale(2-sq,sq);g.translate(0,-15);
 g.lineJoin=g.lineCap='round';g.strokeStyle=INKC;
 g.fillStyle='#f6a23c';g.lineWidth=1.5;for(const sx of[-6,6]){g.beginPath();g.ellipse(sx,14.6,5,3,0,0,TAU);g.fill();g.stroke()}
 if(mood==='cheer'){g.lineWidth=5.5;g.strokeStyle=INKC;g.beginPath();g.moveTo(-12,-4);g.lineTo(-19,-15);g.moveTo(12,-4);g.lineTo(19,-15);g.stroke();g.lineWidth=3;g.strokeStyle=col;g.beginPath();g.moveTo(-12,-4);g.lineTo(-19,-15);g.moveTo(12,-4);g.lineTo(19,-15);g.stroke();g.strokeStyle=INKC}
 const stung=mood==='stung';
 g.fillStyle=stung?'#ff8f8f':col;g.lineWidth=2;g.beginPath();g.arc(0,0,15,0,TAU);g.fill();g.stroke();
 g.fillStyle='rgba(255,255,255,.5)';ell(g,0,6,9.5,7);
 g.fillStyle='rgba(255,255,255,.55)';ell(g,-7,-9,3.6,2.2);
 g.lineWidth=1.8;g.beginPath();g.moveTo(0,-15);g.quadraticCurveTo(-3,-22,-8,-20.5);g.moveTo(0,-15);g.quadraticCurveTo(2,-24,7,-22);g.stroke();
 g.fillStyle='rgba(255,90,120,.45)';ell(g,-9.5,3.5,3,2);ell(g,9.5,3.5,3,2);
 if(stung){g.lineWidth=1.8;for(const sx of[-5.5,5.5]){g.beginPath();g.moveTo(sx-2.4,-5);g.lineTo(sx+2.4,-.2);g.moveTo(sx+2.4,-5);g.lineTo(sx-2.4,-.2);g.stroke()}
  g.beginPath();g.arc(0,9,3.4,Math.PI*1.15,Math.PI*1.85);g.stroke();
  g.fillStyle='#ff4757';g.beginPath();g.arc(9,-12,5,0,TAU);g.fill();g.stroke();g.fillStyle='#ffd0d0';dot(g,7.6,-13.4,1.4)}
 else if(mood==='flinch'){g.lineWidth=1.9;g.beginPath();g.moveTo(-8,-5);g.lineTo(-3.5,-2.6);g.lineTo(-8,-.2);g.moveTo(8,-5);g.lineTo(3.5,-2.6);g.lineTo(8,-.2);g.stroke();
  g.beginPath();g.moveTo(-3.5,7);g.quadraticCurveTo(-1.7,5,0,7);g.quadraticCurveTo(1.7,9,3.5,7);g.stroke()}
 else if(mood==='cheer'){g.lineWidth=2;g.beginPath();g.arc(-5.5,-2,2.8,Math.PI,TAU);g.moveTo(8.3,-2);g.arc(5.5,-2,2.8,0,Math.PI,true);g.stroke();
  g.fillStyle='#7a2b3a';g.beginPath();g.arc(0,4.5,4.2,0,Math.PI);g.closePath();g.fill();g.stroke();g.fillStyle='#ff8fa3';ell(g,0,7,2.2,1.3)}
 else{const sc=mood==='scared',er=sc?4.6:4.1;
  g.fillStyle='#fff';g.lineWidth=1.4;for(const sx of[-5.5,5.5]){g.beginPath();g.arc(sx,-3,er,0,TAU);g.fill();g.stroke()}
  g.fillStyle=INKC;const pr=sc?1.5:2.2;dot(g,-5.5+lx*2,-3+ly*2,pr);dot(g,5.5+lx*2,-3+ly*2,pr);
  g.lineWidth=1.7;
  if(sc){g.beginPath();g.moveTo(-3.6,7.4);g.quadraticCurveTo(-1.8,5.6,0,7.4);g.quadraticCurveTo(1.8,9.2,3.6,7.4);g.stroke();
   g.beginPath();g.moveTo(-9.5,-9.6);g.lineTo(-3,-8.6);g.moveTo(9.5,-9.6);g.lineTo(3,-8.6);g.stroke();
   const dr=(t*1.3)%1;g.fillStyle='rgba(110,190,255,.9)';g.beginPath();g.ellipse(13.5,-9+dr*9,1.7,2.6,0,0,TAU);g.fill()}
  else{g.beginPath();g.arc(0,5.4,2.4,.15*Math.PI,.85*Math.PI);g.stroke()}}
 g.restore()}
function drawBug(g,x,y,dir,t,s,rage){
 g.save();g.translate(x,y);g.scale(dir*s,s);g.rotate(Math.sin(t*23)*.12-.08);
 g.lineJoin=g.lineCap='round';
 const f=Math.sin(t*75)>0?1:.4;g.fillStyle='rgba(200,230,255,.8)';g.strokeStyle='rgba(60,60,90,.55)';g.lineWidth=.6;
 g.beginPath();g.ellipse(-2.4,-4.6,2.4,4.3*f,-.45,0,TAU);g.fill();g.stroke();g.beginPath();g.ellipse(.6,-4.9,2.2,4*f,.2,0,TAU);g.fill();g.stroke();
 g.fillStyle=INKC;g.beginPath();g.moveTo(-5.4,-1.2);g.lineTo(-9.6,.6);g.lineTo(-5.4,1.6);g.fill();
 g.fillStyle='#ffcf2e';g.strokeStyle=INKC;g.lineWidth=1.1;g.beginPath();g.ellipse(-.6,0,5.6,3.9,0,0,TAU);g.fill();g.stroke();
 g.save();g.beginPath();g.ellipse(-.6,0,5.6,3.9,0,0,TAU);g.clip();g.fillStyle=INKC;g.fillRect(-3.9,-5,1.9,10);g.fillRect(-.6,-5,1.9,10);g.restore();
 g.fillStyle=INKC;dot(g,4.7,-.2,3);
 g.fillStyle=rage?'#ff4757':'#fff';dot(g,5.6,-.7,1.25);
 g.strokeStyle=INKC;g.lineWidth=1;g.beginPath();g.moveTo(3.6,-3.6);g.lineTo(7.4,-1.9);g.stroke();
 g.restore()}
function drawNest(g,x,y,t,shake,ground){
 g.save();g.translate(x+Math.sin(t*38)*shake,y+Math.cos(t*31)*shake*.6);g.rotate(Math.sin(t*2.1)*.04*(ground?0:1));
 g.lineJoin='round';g.strokeStyle=INKC;g.lineWidth=2;
 const gr=g.createLinearGradient(-16,0,16,0);gr.addColorStop(0,'#e9b65a');gr.addColorStop(1,'#c98a2e');g.fillStyle=gr;
 g.beginPath();g.ellipse(0,0,16,ground?15:20,0,0,TAU);g.fill();g.stroke();
 g.save();g.beginPath();g.ellipse(0,0,16,ground?15:20,0,0,TAU);g.clip();g.strokeStyle='rgba(120,70,10,.55)';g.lineWidth=1.6;
 for(let i=-3;i<=3;i++){g.beginPath();g.moveTo(-18,i*6-2);g.quadraticCurveTo(0,i*6+3,18,i*6-2);g.stroke()}g.restore();
 g.fillStyle='#3a2410';g.beginPath();g.ellipse(0,6,5,6,0,0,TAU);g.fill();g.stroke();
 g.restore()}
function strokePath(g,xs,ys,n,off,j){g.beginPath();for(let i=0;i<n;i++){let x=xs[i],y=ys[i];if(off){const a=i>0?i-1:0,b=i<n-1?i+1:n-1,dx=xs[b]-xs[a],dy=ys[b]-ys[a],l=Math.hypot(dx,dy)||1;x+=-dy/l*j[i%j.length];y+=dx/l*j[i%j.length]}if(i)g.lineTo(x,y);else g.moveTo(x,y)}}
const JA=[],JB=[];for(let i=0;i<64;i++){JA.push(Math.sin(i*1.7)*1.3+Math.sin(i*.61)*.8);JB.push(Math.cos(i*2.3)*1.6)}
function drawPencilLine(g,xs,ys,n,solid){
 g.lineJoin=g.lineCap='round';
 if(solid){g.save();g.translate(2,3);g.strokeStyle='rgba(70,45,20,.16)';g.lineWidth=PR*2;strokePath(g,xs,ys,n);g.stroke();g.restore()}
 g.strokeStyle=solid?'#55515f':'#77737f';g.lineWidth=PR*2;strokePath(g,xs,ys,n);g.stroke();
 if(n===1){g.fillStyle=g.strokeStyle;dot(g,xs[0],ys[0],PR)}
 g.globalAlpha=.55;g.strokeStyle='#39353f';g.lineWidth=3;strokePath(g,xs,ys,n,1,JA);g.stroke();
 g.globalAlpha=.5;g.strokeStyle='#a09ca9';g.lineWidth=1.5;strokePath(g,xs,ys,n,1,JB);g.stroke();g.globalAlpha=1}
function drawPencil(g,x,y,ang,s){
 g.save();g.translate(x,y);g.rotate(ang);g.scale(s,s);g.lineJoin='round';g.strokeStyle=INKC;g.lineWidth=1.6;
 g.fillStyle='#f3d3a2';g.beginPath();g.moveTo(0,0);g.lineTo(11,-5);g.lineTo(11,5);g.closePath();g.fill();g.stroke();
 g.fillStyle='#4a4652';g.beginPath();g.moveTo(0,0);g.lineTo(4,-1.9);g.lineTo(4,1.9);g.closePath();g.fill();
 g.fillStyle='#ffc53d';g.fillRect(11,-5,34,10);g.strokeRect(11,-5,34,10);g.fillStyle='rgba(255,255,255,.35)';g.fillRect(11,-3.6,34,2.2);
 g.fillStyle='#c9ccd6';g.fillRect(45,-5,5,10);g.strokeRect(45,-5,5,10);
 g.fillStyle='#ff8fa3';rr(g,50,-5,8,10,3);g.fill();g.stroke();g.restore()}
function sketch(g,pts,close,j,seed){const R=mulberry(seed);g.beginPath();pts.forEach((p,i)=>{const x=p[0]+(R()-.5)*j,y=p[1]+(R()-.5)*j;if(i)g.lineTo(x,y);else g.moveTo(x,y)});if(close)g.closePath()}
function paper(g,w,h,seed){
 g.fillStyle=PAPER;g.fillRect(0,0,w,h);
 g.strokeStyle='rgba(120,160,200,.16)';g.lineWidth=1;g.beginPath();for(let y=20;y<h;y+=20){g.moveTo(0,y);g.lineTo(w,y)}for(let x=20;x<w;x+=20){g.moveTo(x,0);g.lineTo(x,h)}g.stroke();
 const R=mulberry(seed);g.fillStyle='rgba(150,120,70,.05)';for(let i=0;i<w*h/2600;i++)dot(g,R()*w,R()*h,R()*1.6+.3)}
function drawCloud(g,x,y,s){g.save();g.translate(x,y);g.scale(s,s);g.fillStyle='rgba(255,255,255,.75)';g.strokeStyle='rgba(90,110,150,.55)';g.lineWidth=1.6;g.lineJoin='round';
 g.beginPath();g.moveTo(-22,6);g.quadraticCurveTo(-30,-4,-17,-7);g.quadraticCurveTo(-13,-19,0,-12);g.quadraticCurveTo(12,-20,17,-7);g.quadraticCurveTo(30,-4,22,6);g.closePath();g.fill();g.stroke();g.restore()}
function drawRock(g,x,y,rot,s){g.save();g.translate(x,y);g.rotate(rot);g.scale(s,s);g.fillStyle='#9aa0ad';g.strokeStyle=INKC;g.lineWidth=2;g.lineJoin='round';g.beginPath();for(let i=0;i<8;i++){const a=i/8*TAU,rd=RR*(.86+.16*Math.sin(i*2.7));if(i)g.lineTo(Math.cos(a)*rd,Math.sin(a)*rd);else g.moveTo(Math.cos(a)*rd,Math.sin(a)*rd)}g.closePath();g.fill();g.stroke();
 g.fillStyle='rgba(255,255,255,.35)';ell(g,-3,-4,3.5,2);g.strokeStyle='rgba(60,50,60,.5)';g.lineWidth=1.2;g.beginPath();g.moveTo(1,2);g.lineTo(5,5);g.moveTo(-5,3);g.lineTo(-2,6);g.stroke();g.restore()}
function cam(g){g.translate(0,GYS-GY*S);g.scale(S,S)}
function toW(p){return{x:p.x/S,y:(p.y-GYS)/S+GY}}
function drawSpikes(g,x1,x2,gy){const n=Math.max(3,Math.round((x2-x1)/9)),w=(x2-x1)/n;g.lineJoin='round';
 for(let i=0;i<n;i++){const a=x1+i*w,ya=gy(a)+2,yb=gy(a+w)+2,ym=gy(a+w/2)-17;g.fillStyle='#b9bfcc';g.strokeStyle=INKC;g.lineWidth=1.5;g.beginPath();g.moveTo(a,ya);g.lineTo(a+w/2,ym);g.lineTo(a+w,yb);g.closePath();g.fill();g.stroke();
  g.fillStyle='#ff4757';g.beginPath();g.moveTo(a+w*.34,ym+6);g.lineTo(a+w/2,ym);g.lineTo(a+w*.66,ym+6);g.closePath();g.fill()}}
function drawTerrain(g,Lv){
 const R=mulberry(Lv.k*31+5),gp=Lv.ground,poly=gp.concat([[WW+20,WB+20],[-20,WB+20]]);
 /* doodled sky */
 g.strokeStyle='rgba(240,170,40,.7)';g.lineWidth=2;g.lineCap='round';let sx=R()<.5?40:WW-40;const busy=x=>Lv.nests.some(n=>Math.abs(n[0]-x)<72&&n[1]<365)||Lv.rocks.some(r=>Math.abs(r.x-x)<30);if(busy(sx))sx=WW-sx;const sy=busy(sx)?WT+190:WT+62;g.fillStyle='rgba(255,214,90,.55)';dot(g,sx,sy,15);g.beginPath();g.arc(sx,sy,15,0,TAU);g.stroke();
 for(let i=0;i<10;i++){const a=i/10*TAU+.2;g.beginPath();g.moveTo(sx+Math.cos(a)*20,sy+Math.sin(a)*20);g.lineTo(sx+Math.cos(a)*26,sy+Math.sin(a)*26);g.stroke()}
 for(let i=0;i<3;i++)drawCloud(g,30+R()*(WW-60),WT+90+R()*120+i*14,.6+R()*.45);
 /* ropes + planks */
 for(const p of Lv.planks){g.strokeStyle='#9a7a4a';g.lineWidth=2;for(const x of[p.x1+10,p.x2-10]){g.beginPath();g.moveTo(x,WT+9);g.lineTo(x,p.y1);g.stroke();g.fillStyle='#c9ccd6';g.strokeStyle=INKC;g.lineWidth=1.4;g.beginPath();g.arc(x,WT+8,3.2,0,TAU);g.fill();g.stroke();g.strokeStyle='#9a7a4a';g.lineWidth=2}
  const gr=g.createLinearGradient(0,p.y1-7,0,p.y1+7);gr.addColorStop(0,'#e8b877');gr.addColorStop(1,'#c58d4c');g.fillStyle=gr;rr(g,p.x1-7,p.y1-7,p.x2-p.x1+14,14,7);g.fill();
  g.strokeStyle='rgba(120,75,25,.5)';g.lineWidth=1.2;g.beginPath();for(let x=p.x1+6;x<p.x2-10;x+=26+R()*10){g.moveTo(x,p.y1-2+R()*3);g.lineTo(x+14,p.y1-2+R()*3)}g.stroke();
  g.strokeStyle=INKC;g.lineWidth=2.2;rr(g,p.x1-7,p.y1-7,p.x2-p.x1+14,14,7);g.stroke();
  g.fillStyle='#7a5a34';dot(g,p.x1+10,p.y1,2.2);dot(g,p.x2-10,p.y1,2.2)}
 /* ground */
 g.save();sketch(g,poly,true,0,1);g.clip();
 const gr=g.createLinearGradient(0,GY-120,0,WB);gr.addColorStop(0,'#d9a66c');gr.addColorStop(1,'#b98248');g.fillStyle=gr;g.fillRect(-20,WT,WW+40,WB-WT+20);
 g.strokeStyle='rgba(110,65,25,.22)';g.lineWidth=1.5;g.lineCap='round';g.beginPath();for(let i=0;i<110;i++){const x=R()*WW,y=GY-110+R()*(WB-GY+110),l=5+R()*8;g.moveTo(x,y);g.lineTo(x+l,y-l*.8)}g.stroke();
 for(let i=0;i<12;i++){const x=R()*WW,y=GY-60+R()*(WB-GY+40);g.fillStyle='rgba(120,80,40,.35)';ell(g,x,y,3+R()*4,2+R()*2.5)}
 g.strokeStyle='#7cc254';g.lineWidth=24;g.lineJoin='round';sketch(g,gp,false,0,1);g.stroke();
 g.strokeStyle='#a3dc6c';g.lineWidth=8;sketch(g,gp,false,0,1);g.stroke();
 g.restore();
 g.strokeStyle=INKC;g.lineJoin=g.lineCap='round';g.lineWidth=2.3;sketch(g,gp,false,0,1);g.stroke();
 g.globalAlpha=.35;g.lineWidth=1.2;sketch(g,gp,false,2.2,Lv.k+3);g.stroke();g.globalAlpha=1;
 /* grass tufts */
 g.strokeStyle='#4f9a34';g.lineWidth=1.6;for(let i=0;i<16;i++){const x=8+R()*(WW-16),y=Lv.gy(x);if(Math.abs(Lv.gy(x+4)-y)>6||Lv.spikes.some(s=>x>s[0]-6&&x<s[1]+6))continue;g.beginPath();g.moveTo(x-3,y);g.lineTo(x-4.5,y-6);g.moveTo(x,y);g.lineTo(x,y-8);g.moveTo(x+3,y);g.lineTo(x+5,y-6);g.stroke()}
 for(const s of Lv.spikes)drawSpikes(g,s[0],s[1],Lv.sup);
 /* nest branches */
 for(const n of Lv.nests){if(n[2])continue;const left=n[0]<WW/2,ex=left?-6:WW+6,by=n[1]-34;g.strokeStyle=INKC;g.lineWidth=8.5;g.lineCap='round';g.beginPath();g.moveTo(ex,by-6);g.quadraticCurveTo((ex+n[0])/2,by-12,n[0]+(left?14:-14),by);g.stroke();
  g.strokeStyle='#9c6b3c';g.lineWidth=5;g.stroke();
  g.fillStyle='#7cc254';g.strokeStyle=INKC;g.lineWidth=1.4;for(const o of[[left?10:-10,-7,.5],[left?-14:14,-12,-.4]]){g.save();g.translate(n[0]+o[0],by+o[1]);g.rotate(o[2]);g.beginPath();g.ellipse(0,0,7,3.5,0,0,TAU);g.fill();g.stroke();g.restore()}
  g.strokeStyle=INKC;g.lineWidth=1.8;g.beginPath();g.moveTo(n[0],by);g.lineTo(n[0],n[1]-18);g.stroke()}}

/* ================= the game ================= */
const Game={
 arc:null,level:1,t:0,W:null,Lv:null,st:null,fx:new FX(),fxs:new FX(),acc:0,bg:null,bgKey:'',endT:0,ptr:null,scr:0,shake:0,lastSec:0,bumpT:0,
 big:false,
 bestLine(){const m=store.get(AP.big&&AP.big()?'drawStarsBig':'drawStars',{});let n=0;for(const k in m)n+=m[k];return n?'★ '+n:''},
 lk(){return AP.lvKey?AP.lvKey('draw'):'drawLevel'},
 begin(arc){this.arc=arc||null;this.big=!this.arc&&!!(AP.big&&AP.big());this.level=arc?Math.min(20,1+Math.floor((arc.level-1)*1.5)):store.get(this.big?this.lk():'drawLevel',1);this.setup()},
 setup(){
  setScale(this.big?BW:270);const Lv=this.Lv=this.big?makeBig(this.level):makeLevel(this.level);if(this.arc)Lv.time=Math.min(Lv.time,7);
  this.W=newWorld(Lv,(Math.random()*1e9)|0);this.st=null;this.fx=new FX();this.fxs=new FX();this.acc=0;this.endT=0;this.ptr=null;this.scr=0;this.shake=0;this.lastSec=99;this.done=false;
  hud('Scribble Shield','Level '+this.level,'');
  if(this.big)setSub('Big · Level '+this.level+' · '+(Lv.rocks.length?'Rocks drop on the dotted lines':Lv.spikes.length?'Spikes snap lines: keep clear':'One line for each Pip, '+Lv.K+' lines in all'));
  else setSub((this.arc?'':'Level '+this.level+' · ')+(Lv.rocks.length?'Rocks drop on the dotted lines':Lv.spikes.length?'Spikes snap your line: keep clear':Lv.cr.length>1?'One line, two friends to shield':'Draw one line to shield Pip'))},
 down(p){
  p=toW(p);audio();if(AC&&AC.state==='suspended')try{AC.resume()}catch(e){}
  const W=this.W;if(!W||W.phase!=='ready'||this.done)return;
  this.st={pts:[],len:0,full:false};this.ptr=p;extendStroke(W,this.st,p.x,p.y)},
 move(p){
  const W=this.W,st=this.st;if(!st||!W||W.phase!=='ready')return;p=toW(p);this.ptr=p;
  const l0=st.len,was=st.full;extendStroke(W,st,p.x,p.y);
  if(st.len>l0){this.scr=Math.min(1,this.scr+(st.len-l0)*.06);if(Math.random()<.3){const q=st.pts[st.pts.length-1];this.fx.puff(q[0],q[1],'rgba(90,85,100,.35)',1,10,2)}}
  if(st.full&&!was){sfx.nope();const q=st.pts[st.pts.length-1];this.fx.text(clamp(q[0],40,WW-40),Math.max(WT+30,q[1]-22),'Out of ink!','#ff6b6b',12)}},
 up(){
  const W=this.W,st=this.st;if(!st||!W||W.phase!=='ready')return;this.st=null;this.ptr=null;
  if(st.pts.length<2||st.len<26){if(st.pts.length)toast('Too short: drag a longer line');return}
  release(W,st);sfx.whoosh();setSub(W.strokes>0&&W.ink-W.used>=26?'Landing… then draw the next one':'Here it comes…')},
 update(dt){
  this.t+=dt;this.fx.update(dt);this.fxs.update(dt);const W=this.W;if(!W)return;
  if(this.shake>0)this.shake-=dt;this.scr=Math.max(0,this.scr-dt*5);if(this.bumpT>0)this.bumpT-=dt;
  this.acc=Math.min(this.acc+dt,.1);while(this.acc>=H){step(W);this.acc-=H}
  for(const e of W.ev){
   if(e==='thud'){blip(120,.12,'sine',.12,60);const B=W.B;this.fx.puff(B.x,B.by1,'rgba(150,120,80,.5)',6,40,4)}
   else if(e==='attack'){sfx.go();setSub('Hold the line!')}
   else if(e==='next'){blip(520,.08,'triangle',.05,700);setSub('Line '+(W.Bs.length+1)+' of '+W.Lv.strokes+': shield the next Pip')}
   else if(e==='rock')blip(700,.25,'triangle',.05,240);
   else if(e==='crack'){blip(150,.1,'square',.07,70);for(const q of W.shards){this.fx.burst(q[0],q[1],['#9aa0ad','#c9ccd6','#6f7480'],9,120);this.fx.puff(q[0],q[1],'rgba(150,150,160,.6)',4,30,4)}W.shards.length=0;this.shake=Math.max(this.shake,.12)}
   else if(e==='won'){sfx.win();this.fxs.confetti();this.endT=1.5;setSub('Safe!');for(const c of W.cr)this.fx.burst(c.x,c.y-10,COL,10,150)}
   else if(e==='lost'){const c=W.why==='snap'?{x:W.snap[0],y:W.snap[1]}:W.cr[W.victim]||W.cr[0];sfx.lose();blip(900,.18,'square',.06,300);this.shake=.35;this.endT=1.4;this.fx.burst(c.x,c.y,['#ff4757','#ffc312','#fff'],16,190);
    this.fx.text(clamp(c.x,36,WW-36),c.y-34,W.why==='sting'?'OUCH!':W.why==='spike'?'YEOW!':W.why==='snap'?'SNAP!':'BONK!','#ff4757',16,1);setSub(W.why==='sting'?'Stung!':W.why==='spike'?'Spiked!':W.why==='snap'?'The line snapped!':'Bonked!')}}
  W.ev.length=0;
  if(W.phase==='attack'){
   const s=Math.ceil(W.left);if(s!==this.lastSec){this.lastSec=s;if(s<=3&&s>0)sfx.tick()}
   if(this.bumpT<=0)for(const b of W.bugs)if(b.hit>.1){this.bumpT=.09;blip(260+Math.random()*120,.04,'triangle',.035);this.fx.puff(b.x,b.y,'rgba(255,255,255,.7)',1,12,2.5);break}}
  let on=0;for(const b of W.bugs)if(b.on&&!b.gone)on++;
  vol(buzzG,W.phase==='ready'?.012:on?Math.min(.11,.035+on*.004)*(W.phase==='won'?.5:1):0);vol(scrG,this.scr*.09);
  if(this.endT>0&&!this.done){this.endT-=dt;if(this.endT<=0){this.done=true;this.finish()}}},
 finish(){
  const W=this.W,win=W.phase==='won',left=clamp(1-W.used/W.ink,0,1);
  if(this.arc){AP.arcade.end(win,win?Math.min(200,70+Math.round(left*300)):0);return}
  const menu={t:'Menu',f:()=>location.hash=''};
  if(win){const stars=left>=.2?3:left>=.07?2:1,sk=this.big?'drawStarsBig':'drawStars',m=store.get(sk,{});m[this.level]=Math.max(m[this.level]||0,stars);store.set(sk,m);
   const lv=this.level;this.level++;store.set(this.big?this.lk():'drawLevel',this.level);
   modal({title:'Safe and sound!',stars,text:`Level ${lv} held with ${Math.round(left*100)}% of the pencil left. ${stars===3?'Barely a scribble.':stars===2?'Tidy work.':'Used nearly every bit of lead.'}`,btns:[{t:'Next level',p:1,f:()=>this.setup()},menu]})}
  else{const T={sting:['Stung!','The swarm found a way in. Look for the gap they used and close it.'],spike:['Onto the spikes!','Your line shoved Pip into the spikes. Let it land without pushing.'],snap:['Snap!','Your line came down on the spikes and broke. Land it clear of them, or bridge right over the top.'],rock:['Bonk!','A rock landed on a head. Rocks fall straight down the dotted lines, so put a solid roof under each red one.']}[W.why]||['Oh no!',''];
   modal({title:T[0],text:T[1],btns:[{t:'Try again',p:1,f:()=>this.setup()},menu]})}},
 /* everything that lives in the world; drawn once for the screen and once more (lite) inside the loupe */
 scene(g,lite){
  const W=this.W,Lv=this.Lv,t=this.t,ph=W.phase,B=W.B;
  g.drawImage(this.bg,0,0,LW,LH);
  g.save();cam(g);
  /* where each rock will come down, shown before the player draws */
  for(const r of W.sched){if(r.done)continue;
   let y=Lv.sup(r.x),kind=0;
   for(const c of W.cr){const dx=Math.abs(r.x-c.x);if(dx<CR+RR-1){const yy=c.y-Math.sqrt((CR+RR)*(CR+RR)-dx*dx)+RR;if(yy<y){y=yy;kind=1}}}
   for(const B of W.Bs)for(let i=0;i<B.n;i++)if(Math.abs(B.wx[i]-r.x)<PR+RR-1&&B.wy[i]-PR<y){y=B.wy[i]-PR;kind=2}
   const soon=ph==='attack'&&r.t-W.at<1.1,col=kind===1?'235,50,70':kind===2?'40,150,85':'110,105,120',top=WT+31;
   g.lineCap='round';g.setLineDash([3,6]);g.strokeStyle=`rgba(${col},${soon?.55+.4*Math.sin(t*22):kind===1?.7:.5})`;g.lineWidth=kind===1?2.6:2;g.beginPath();g.moveTo(r.x,top);g.lineTo(r.x,Math.max(top,y-4));g.stroke();g.setLineDash([]);
   g.strokeStyle=`rgba(${col},.95)`;g.lineWidth=3;g.beginPath();
   if(kind===2){g.moveTo(r.x-6,y-7);g.lineTo(r.x-1.5,y-2.5);g.lineTo(r.x+7,y-11)}else{const q=kind===1?6:4.5,yy=y-(kind===1?2:5);g.moveTo(r.x-q,yy-q);g.lineTo(r.x+q,yy+q);g.moveTo(r.x+q,yy-q);g.lineTo(r.x-q,yy+q)}
   g.stroke();
   if(!lite)drawRock(g,r.x+(soon?Math.sin(t*46)*1.6:0),WT+17+(soon?0:Math.sin(t*2.2+r.x)*1.5),0,.95)}
  /* nests */
  for(const n of Lv.nests){const sh=ph==='ready'?.5+Math.max(0,Math.sin(t*1.7+n[0]))*1.1:ph==='drop'?2.6:ph==='attack'?1.6:.3;drawNest(g,n[0],n[1],t,sh,n[2]);
   if(ph==='ready'||ph==='drop'){for(let i=0;i<2;i++){const a=t*(2.4+i)+i*3+n[0];drawBug(g,clamp(n[0]+Math.cos(a)*(24+i*5),8,WW-8),n[1]+Math.sin(a*1.3)*14-2,Math.sin(a)<0?1:-1,t+i,1.05,ph==='drop')}}
   if(ph==='drop'){label(g,'!',clamp(n[0]+22,14,WW-14),n[1]-22+Math.sin(t*20)*2,20,'#ff4757','#fff',4)}}
  /* hint ghost on the first level */
  if(!lite&&ph==='ready'&&!this.st&&this.level<=1){const c=W.cr[this.big?Math.min(W.Bs.length,W.cr.length-1):0],u=(t*.45)%1,pts=[];for(let i=0;i<=24;i++){const a=Math.PI+i/24*Math.PI;pts.push([c.x+Math.cos(a)*34,GY-7+Math.sin(a)*46])}
   g.setLineDash([5,6]);g.strokeStyle='rgba(60,55,70,.45)';g.lineWidth=4;g.lineCap='round';g.beginPath();pts.forEach((p,i)=>i?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1]));g.stroke();g.setLineDash([]);
   const q=pts[Math.min(24,Math.floor(u*25))];drawPencil(g,q[0],q[1],-.9,.9)}
  /* creatures */
  W.cr.forEach((c,i)=>{let nd=1e9,near=null;for(const b of W.bugs)if(b.on&&!b.gone){const d=Math.hypot(b.x-c.x,b.y-c.y);if(d<nd){nd=d;near=b}}
   const tx=near?near.x:Lv.nests[0][0],ty=near?near.y:Lv.nests[0][1],dl=Math.hypot(tx-c.x,ty-c.y)||1;
   const mood=ph==='won'?'cheer':ph==='lost'?(W.victim===i?'stung':'scared'):c.fl>0?'flinch':ph==='ready'&&!this.st?'idle':'scared';
   drawPip(g,c.x,c.y,1,mood,t+i*.6,(tx-c.x)/dl,(ty-c.y)/dl,PIPC[i%2])});
  for(const r of W.rocks)drawRock(g,r.x,r.y,r.rot,1);
  /* the line */
  for(const L of W.Bs){if(W.why==='snap'&&W.snapB===L){g.globalAlpha=.4;drawPencilLine(g,L.wx,L.wy,L.n,false);g.globalAlpha=1;const u=(t*1.6)%1;g.strokeStyle='rgba(255,71,87,'+(1-u*.6)+')';g.lineWidth=2.5;g.beginPath();g.arc(W.snap[0],W.snap[1],10+u*7,0,TAU);g.stroke()}else drawPencilLine(g,L.wx,L.wy,L.n,true)}
  if(this.st&&this.st.pts.length){const p=this.st.pts,xs=p.map(q=>q[0]),ys=p.map(q=>q[1]);drawPencilLine(g,xs,ys,p.length,false);const l=p[p.length-1];if(lite){g.fillStyle='#ff4757';dot(g,l[0],l[1],2.2)}else drawPencil(g,l[0],l[1],-.95,.85)}
  /* swarm */
  for(const b of W.bugs)if(b.on&&!b.gone){drawBug(g,b.x,b.y,b.dir,t+b.ph,1.05,true);if(b.hit>.06){g.strokeStyle='rgba(255,71,87,.8)';g.lineWidth=1.5;g.beginPath();g.moveTo(b.x-7,b.y-8);g.lineTo(b.x-10,b.y-12);g.moveTo(b.x+7,b.y-8);g.lineTo(b.x+10,b.y-12);g.stroke()}}
  /* after a sting, circle the hornet that got through so the gap is obvious */
  if(ph==='lost'&&W.stinger){const b=W.stinger,u=(t*1.6)%1;g.strokeStyle='rgba(255,71,87,'+(1-u*.6)+')';g.lineWidth=2.5;g.beginPath();g.arc(b.x,b.y,11+u*7,0,TAU);g.stroke()}
  if(!lite)this.fx.draw(g);
  g.restore()},
 draw(g){
  const W=this.W,Lv=this.Lv,t=this.t;if(!W){g.fillStyle=PAPER;g.fillRect(0,0,LW,LH);return}
  const key=Lv.k+':'+Lv.tpl+(Lv.big?':big':'');
  if(this.bgKey!==key){if(!this.bg){this.bg=document.createElement('canvas');this.bg.width=LW*2;this.bg.height=LH*2}const bg=this.bg.getContext('2d');bg.setTransform(2,0,0,2,0,0);paper(bg,LW,LH,7);bg.save();cam(bg);drawTerrain(bg,Lv);bg.restore();this.bgKey=key}
  const ph=W.phase,B=W.B;
  g.save();if(this.shake>0)g.translate(Math.sin(t*90)*this.shake*10,Math.cos(t*70)*this.shake*8);
  this.scene(g,false);
  g.restore();
  if(ph==='ready'&&!this.st&&this.level<=1)label(g,this.big?'One shelter for each Pip':'Draw a shelter over Pip',200,this.big?GYS-200:GYS-150,20,'#fff',INKC,5);
  /* loupe: an unobstructed view of the pencil tip, parked away from the finger */
  if(this.st&&this.st.pts.length&&ph==='ready'){const l=this.st.pts[this.st.pts.length-1],tx=l[0]*S,ty=(l[1]-GY)*S+GYS,R0=56,lx=tx<200?LW-72:72;let ly=140;for(const yy of[140,262,384]){ly=yy;if(Math.abs(ty-yy)>130&&!Lv.nests.some(n=>Math.hypot(n[0]*S-lx,(n[1]-GY)*S+GYS-yy)<R0+34))break}
   g.save();g.fillStyle='rgba(60,45,30,.18)';dot(g,lx+2,ly+4,R0+3);g.beginPath();g.arc(lx,ly,R0,0,TAU);g.clip();g.translate(lx-tx,ly-ty);this.scene(g,true);g.restore();
   g.strokeStyle='#fff';g.lineWidth=5;g.beginPath();g.arc(lx,ly,R0,0,TAU);g.stroke();g.strokeStyle=INKC;g.lineWidth=2.2;g.beginPath();g.arc(lx,ly,R0+2.5,0,TAU);g.stroke()}
  this.fxs.draw(g);
  /* countdown ring */
  {const x=358,y=722,r=21,f=ph==='attack'||ph==='won'||ph==='lost'?clamp(W.left/Lv.time,0,1):1,hot=ph==='attack'&&W.left<=3,pu=hot?1+Math.sin(t*14)*.06:1;
   g.save();g.translate(x,y);g.scale(pu,pu);g.fillStyle='#fff';g.strokeStyle=INKC;g.lineWidth=2.2;g.beginPath();g.arc(0,0,r+5,0,TAU);g.fill();g.stroke();
   g.strokeStyle='#e8e0cc';g.lineWidth=6;g.beginPath();g.arc(0,0,r-2,0,TAU);g.stroke();
   g.strokeStyle=ph==='won'?'#2ed573':hot?'#ff4757':'#2e86ff';g.lineCap='round';g.beginPath();g.arc(0,0,r-2,-Math.PI/2,-Math.PI/2+TAU*Math.max(f,.001));if(f>0)g.stroke();
   label(g,ph==='won'?'✓':String(Math.ceil(ph==='ready'||ph==='drop'?Lv.time:W.left)),0,1.5,19,hot?'#ff4757':INKC,'#fff',0);g.restore()}
  /* ink meter: a pencil that wears down */
  /* Big boards: how many lines are still to draw */
  if(Lv.big&&(ph==='ready'||ph==='drop')){const n=W.strokes;g.fillStyle='rgba(255,255,255,.92)';g.strokeStyle=INKC;g.lineWidth=2;rr(g,14,676,150,26,13);g.fill();g.stroke();
   for(let i=0;i<Lv.strokes;i++){g.globalAlpha=i<n?1:.25;drawPencil(g,30+i*22,697,-1.2,.42)}g.globalAlpha=1;label(g,n?n+(n>1?' lines':' line')+' left':'all down',122,689,12,INKC,'#fff',0)}
  {const used=(W.used||0)+(this.st?this.st.len:0),f=clamp(1-used/W.ink,0,1),x0=44,x1=300,y=722;
   g.fillStyle='rgba(255,255,255,.92)';g.strokeStyle=INKC;g.lineWidth=2.2;rr(g,x0-30,y-17,x1-x0+42,34,17);g.fill();g.stroke();
   const body=x0+18+(x1-x0-84)*f;
   g.fillStyle='#ff8fa3';rr(g,x0-20,y-7,12,14,4);g.fill();g.stroke();g.fillStyle='#c9ccd6';g.fillRect(x0-8,y-7,7,14);g.strokeRect(x0-8,y-7,7,14);
   g.fillStyle=f<.15?'#ff7a59':'#ffc53d';g.fillRect(x0-1,y-7,body-x0+1,14);g.fillStyle='rgba(255,255,255,.4)';g.fillRect(x0-1,y-5,body-x0+1,3);g.strokeRect(x0-1,y-7,body-x0+1,14);
   g.fillStyle='#f3d3a2';g.beginPath();g.moveTo(body,y-7);g.lineTo(body+16,y);g.lineTo(body,y+7);g.closePath();g.fill();g.stroke();
   g.fillStyle='#4a4652';g.beginPath();g.moveTo(body+10,y-2.6);g.lineTo(body+16,y);g.lineTo(body+10,y+2.6);g.closePath();g.fill();
   label(g,Math.round(f*100)+'%',x1-10,y+1,13,INKC,'#fff',0);
   if(f>.3)label(g,'INK',x0+22,y+1,11,'rgba(60,50,60,.75)','#fff',0)}
 },
 art(g,t){
  paper(g,320,180,3);const cyc=t%7,gy=140;
  drawCloud(g,70,40,.8);drawCloud(g,215,58,.6);
  g.fillStyle='#cf9a5e';g.fillRect(0,gy,320,40);g.fillStyle='#7cc254';g.fillRect(0,gy,320,9);g.fillStyle='#a3dc6c';g.fillRect(0,gy,320,3);g.strokeStyle=INKC;g.lineWidth=2;g.beginPath();g.moveTo(0,gy);g.lineTo(320,gy);g.stroke();
  g.strokeStyle=INKC;g.lineWidth=7;g.lineCap='round';g.beginPath();g.moveTo(326,22);g.quadraticCurveTo(290,16,262,26);g.stroke();g.strokeStyle='#9c6b3c';g.lineWidth=4;g.stroke();
  g.strokeStyle=INKC;g.lineWidth=1.6;g.beginPath();g.moveTo(266,26);g.lineTo(266,38);g.stroke();
  const atk=cyc>2.4;drawNest(g,266,56,t,atk?1.2:.4,0);
  const cx=130,pr=clamp(cyc/2,0,1),n=Math.max(2,Math.round(pr*40)),xs=[],ys=[];
  for(let i=0;i<n;i++){const a=Math.PI+i/39*Math.PI;xs.push(cx+Math.cos(a)*36);ys.push(gy-6+Math.sin(a)*52)}
  drawPip(g,cx,gy-15,1,cyc>6.2?'cheer':atk&&Math.sin(t*5)>.6?'flinch':cyc>1?'scared':'idle',t,.7,-.6,PIPC[0]);
  drawPencilLine(g,xs,ys,n,pr>=1);
  if(pr<1)drawPencil(g,xs[n-1],ys[n-1],-.9,1);
  if(atk&&cyc<6.2)for(let i=0;i<9;i++){const a=t*(2.2+i*.23)+i*1.9,u=clamp((cyc-2.4-i*.08)*1.2,0,1),ox=cx+Math.cos(a)*(50+8*Math.sin(t*3+i)),oy=gy-34+Math.sin(a)*38-Math.max(0,Math.sin(a))*12;
   const x=lerp(266,ox,u),y=Math.min(gy-6,lerp(60,oy,u));drawBug(g,x,y,x<cx?1:-1,t+i,1.2,true)}
  else for(let i=0;i<2;i++){const a=t*2.5+i*3;drawBug(g,266+Math.cos(a)*24,54+Math.sin(a*1.3)*14,Math.sin(a)<0?1:-1,t+i,1.1,false)}
  label(g,'SCRIBBLE SHIELD',160,166,15,'#fff',INKC,4)}
};
Game._t={makeLevel,newWorld,extendStroke,release,step,cands,simulate,trace,SOL,layoutKey,makeBig,candsSite,simMulti,setScale,BIG,BW};
AP.register('draw',Game,{big:true,title:'Scribble Shield',blurb:'Pip is helpless and the nest is furious. Drag ONE pencil line before the ink runs out; it turns solid, drops into place, and has to keep every stinger off Pip until the clock runs down.'});
})();
