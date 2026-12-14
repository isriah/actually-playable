'use strict';
/* FIT HAPPENS: drag jelly pieces onto an 8x8 tray (10x10 in Big mode). Full rows and columns melt away; free every star before the pieces run out. */
(()=>{
const{LW,TAU,rand,clamp,lerp,smooth,store,shade,rr,dot,label,sprite,blit,sfx,FX,modal,closeModal,hud,setSub,setPill,dock,dockSet}=AP;

/* ---- own little synth (core only exposes fixed tones); respects the shell's mute switch ---- */
let AC=null;
function snd(f,d,type='sine',v=.05,f2=0,delay=0){if(store.get('mute',false))return;try{AC=AC||new(window.AudioContext||window.webkitAudioContext)();if(AC.state==='suspended')AC.resume();const t=AC.currentTime+delay,o=AC.createOscillator(),gn=AC.createGain();o.type=type;o.frequency.setValueAtTime(f,t);if(f2)o.frequency.exponentialRampToValueAtTime(f2,t+d);gn.gain.setValueAtTime(v,t);gn.gain.exponentialRampToValueAtTime(.0001,t+d);o.connect(gn).connect(AC.destination);o.start(t);o.stop(t+d+.03)}catch(e){}}
const SCALE=[0,2,4,7,9,12,14,16,19,21,24,26,28,31];
const S={
 lift:()=>snd(640,.05,'triangle',.04,900),
 snap:()=>{snd(1400,.03,'square',.022,760);snd(190,.08,'sine',.1,85)},
 back:()=>snd(520,.09,'sine',.035,300),
 /* a line clear: one rising note per line, the whole run climbing with the combo */
 clear:(combo,n)=>{snd(260,.3,'sine',.03,1300);for(let i=0;i<n;i++){const f=523.25*Math.pow(2,SCALE[Math.min(13,combo+i*2)]/12);snd(f,.26,'triangle',.06,0,.05+i*.08);snd(f*2,.14,'sine',.022,0,.06+i*.08)}},
 gem:k=>{const f=1318*Math.pow(2,Math.min(k,8)/12);snd(f,.12,'triangle',.05);snd(f*1.5,.2,'sine',.03,0,.06)},
 ice:()=>{snd(2900,.05,'square',.018,1700);snd(2100,.08,'triangle',.03,800,.03)},
 nope:()=>snd(190,.12,'square',.03,120)
};

/* ================= pieces =================
   Shapes never rotate, so every orientation is its own piece. One letter each, so a level's sequence is a string. */
const SHAPES={a:'#',b:'##',c:'#/#',d:'###',e:'#/#/#',f:'.#/##',g:'#./##',h:'##/.#',i:'##/#.',j:'##/##',k:'####',l:'#/#/#/#',
 m:'#./#./##',n:'.#/.#/##',o:'###/#..',p:'###/..#',q:'###/.#.',r:'.#./###',s:'#./##/#.',t:'.#/##/.#',u:'##./.##',v:'.##/##.',w:'#./##/.#',x:'.#/##/#.',
 y:'#####',z:'#/#/#/#/#',A:'###/#../#..',B:'###/..#/..#',C:'#../#../###',D:'..#/..#/###',E:'###/###/###',F:'###/###',G:'##/##/##'};
/* colour per family, so the same shape always looks the same */
const FAM={a:6,b:6,c:6,d:5,e:5,f:2,g:2,h:2,i:2,j:0,k:1,l:1,m:4,n:4,o:4,p:4,q:3,r:3,s:3,t:3,u:2,v:2,w:2,x:2,y:1,z:1,A:5,B:5,C:5,D:5,E:0,F:4,G:4};
const P={};
for(const id in SHAPES){const rows=SHAPES[id].split('/'),cells=[],m=[];rows.forEach((s,y)=>{let b=0;for(let x=0;x<s.length;x++)if(s[x]==='#'){cells.push([x,y]);b|=1<<x}m.push(b)});
 P[id]={id,cells,m,w:rows[0].length,h:rows.length,n:cells.length,col:FAM[id]}}
const SMALL='abcdefghij',MED='klmnopqrstuvwx',AWK='yzABCDEFG',BIG=['E','y','z','A','D'];

/* ================= rules, on bit rows =================
   A board is four arrays of N row masks (bit x = column x): F filled, S stone (never clears), K iced (the first clear
   only cracks the ice), G star. S, K and G are always inside F. */
/* board side: 8 in Small, 10 in Big (set by setN before a level starts) */
let N=8,FULL=255;function setN(n){N=n;FULL=(1<<n)-1}
const pc=v=>{v=v-((v>>1)&0x55555555);v=(v&0x33333333)+((v>>2)&0x33333333);return(((v+(v>>4))&0x0F0F0F0F)*0x01010101)>>>24};
function fits(st,p,x,y){if(x<0||y<0||x+p.w>N||y+p.h>N)return false;for(let r=0;r<p.h;r++)if(st.F[y+r]&(p.m[r]<<x))return false;return true}
function anyFit(st,p){for(let y=0;y<=N-p.h;y++)for(let x=0;x<=N-p.w;x++){let ok=1;for(let r=0;r<p.h;r++)if(st.F[y+r]&(p.m[r]<<x)){ok=0;break}if(ok)return true}return false}
function spots(st,p){const o=[];for(let y=0;y<=N-p.h;y++)for(let x=0;x<=N-p.w;x++){let ok=1;for(let r=0;r<p.h;r++)if(st.F[y+r]&(p.m[r]<<x)){ok=0;break}if(ok)o.push(x,y)}return o}
/* drop piece p at (x,y): returns the new board and what cleared (rows/cols masks, stars freed, ice cracked, cells removed) */
function place(st,p,x,y){const F=st.F.slice();for(let r=0;r<p.h;r++)F[y+r]|=p.m[r]<<x;
 let cm=FULL,rm=0;for(let r=0;r<N;r++){cm&=F[r];if(F[r]===FULL)rm|=1<<r}
 const res={rows:rm,cols:cm,lines:pc(rm)+pc(cm),gems:0,ice:0,rem:null};
 if(!rm&&!cm)return{st:{F,S:st.S,K:st.K,G:st.G},res};
 const K=st.K.slice(),G=st.G.slice(),rem=new Array(N).fill(0);
 for(let r=0;r<N;r++){const C=((rm>>r)&1?FULL:0)|cm;if(!C)continue;const rv=C&~st.S[r]&~st.K[r];res.ice+=pc(C&st.K[r]);K[r]&=~C;F[r]&=~rv;res.gems+=pc(G[r]&rv);G[r]&=~rv;rem[r]=rv}
 res.rem=rem;return{st:{F,S:st.S,K,G},res}}
function gemsLeft(st){let n=0;for(let r=0;r<N;r++)n+=pc(st.G[r]);return n}
function stKey(st){return st.F.join(',')+'|'+st.K.join(',')+'|'+st.G.join(',')}
/* board quality for the bots and the level solver: stars left and how close each is to a clear, plus room to move */
function evalSt(st){const F=st.F;let cnt=new Array(N).fill(0),holes=0,rough=0,emp=0;
 for(let r=0;r<N;r++){const v=F[r];emp+=N-pc(v);for(let c=0;c<N;c++)if(v>>c&1)cnt[c]++;
  const e=~v&FULL,up=r?F[r-1]:FULL,dn=r<N-1?F[r+1]:FULL;holes+=pc(e&up&dn&((v<<1|1)&FULL)&(v>>1|(1<<(N-1))));const w=(v<<1)|(1<<(N+1))|1;rough+=pc((w^(w>>1))&((1<<(N+1))-1))}
 for(let c=0;c<N;c++){let pv=1;for(let r=0;r<N;r++){const b=F[r]>>c&1;if(b!==pv)rough++;pv=b}if(pv!==1)rough++}
 let gl=0,gd=0;for(let r=0;r<N;r++){const g=st.G[r];if(!g)continue;for(let c=0;c<N;c++)if(g>>c&1){gl++;const re=N-pc(F[r]),ce=N-cnt[c];gd+=Math.min(re,ce)+(st.K[r]>>c&1?5:0)}}
 let big=0;for(const id of BIG)if(anyFit(st,P[id]))big++;
 return -gl*400-gd*22-holes*16-rough*2.2+big*14+emp*1.2}

/* ================= levels =================
   Each level is baked offline (see the tests): a board, a fixed piece sequence, the piece budget, and a solution
   the solver found, so every level is provably winnable and starts instantly. Board chars: '.' empty, '#' stone,
   a-g jelly, A-G jelly with a star, h-n iced jelly, H-N iced jelly with a star. */
function cfgOf(L){const u=clamp((L-1)/19,0,1);
 return{gems:[1,2,2,3,3,3,3,4,4,4,4,4,5,5,5,5,5,6,6,6][Math.min(L,20)-1],dens:lerp(.2,.42,u),awk:L<3?0:lerp(.06,.3,clamp((L-3)/17,0,1)),small:lerp(.5,.22,u),
  ice:L<7?0:Math.min(6,2+Math.floor((L-7)/3)),iceGems:L<12?0:L<17?1:2,stones:L<10?0:L<15?2:4,preview:L>=6,undo:L<10?2:1}}
/* Big boards (10x10): more stars, more pieces, the same curve by level number */
function cfgOfB(L){const c=cfgOf(L);
 return{...c,dens:L<3?.12:L<5?.18:c.dens,awk:L>=17?c.awk*.7:c.awk,gems:[3,4,5,6,6,7,7,7,8,8,8,8,9,9,9,10,10,10,10,10][Math.min(L,20)-1],ice:c.ice?Math.round(c.ice*1.6):0,iceGems:c.iceGems?c.iceGems+1:0,stones:c.stones?c.stones+2:0}}
const LVB=/*BAKEB*/[
{b:'...c..C.....Cc..cc....cc..cc....ccCccc..............................................................',q:'cjueeufqsacpxbapojmsd',B:18,s:10,p:"182203063365558440680850700901"},
{b:'E...gg...ee...gG...ee...Gg...ee........E............................................................',q:'ogjsabjmvettucbfxfhjxiefwipqefujqpfj',B:31,s:10,p:"010270161521460332612782843971"},
{b:'.......................aaAa......addA......dddd......DDdd......aDda......aaaa.......................',q:'jceoeaqicgnlrwgjbmihvgfukhetgiphqweiggxvcrupcifpbEh',B:46,s:9,p:"038140290330551480858650768"},
{b:'.d.B..b.d.Dd.b..B.dd..Bb..bb.............aaaaaaAA...................................................',q:'jrrcwiuqbieajeuhroecFzhaeDcjbx',B:26,s:11,p:"041128225482303527723821614;71920"},
{b:'...eeEe....b.eeee.B..Beeeeeeb...aaAaaa....Aa..aa.....a..A...........................................',q:'fiaErsmdknduklbFirhhkqldwfsxwilwoabkfim',B:36,s:14,p:"082103202347552445832744682904:51;78=84<50"},
{b:'.dD....dD..CbffffBc..Cc.dD.cc...c.dd.c......dd......e....e....e....E................................',q:'dfavwdexcfvsaedDfplFoCbfqndpBffmspGaqrvlbfdkb',B:40,s:14,p:"030168274557348416754613818;83978:76>09<24"},
{b:'aa.gGgg.aa.aA.gg.aa...A....a......bB........bb.......dddd......Dkkd................g..g......n..G...',q:'eheuvvmhojkxEcdascohpivfdgufxlmDDmghiikvtw',B:39,s:14,p:"152057231414316541647718803:20;47978>09=98"},
{b:'.e......E..Ee....ee...ea..al....aaddaA......Dd......Ffkdff.....f..F......f..f......m..f......F..f...',q:'keivBvfArgemgkjeefecjgcsfbeuofwdb',B:30,s:15,p:"230004176464350578872686726941;47:15<18>02=00"},
{b:'..d....D...Dd....dd.....ff........fF....cf......Fcmf..CC..ff....cc......E.jc.e...bb....bi...b....b..',q:'eegrbvqCbusslGswCbgdqhxwmremwuuqn',B:29,s:13,p:"224074163372502423732606809:23;13910<72"},
{b:'....ha.......afFh....ibBFf#bB.nm.Bbbb.fgG...b#...g...f##F.....ff..fF................................',q:'tblksxwstedkhankjbvAnqilvgkdfl',B:26,s:22,p:"256036139423504300727863684933:36;50=44>41<75A32@08?23C15D82B63F01"},
{b:'gGg....#ggghah..#Aag..hf..fa..ff.F..#.Ff..........b........BBjC#..cccbi........b....................',q:'dlolAezgwzjzdvAuxkfacmcr',B:20,s:17,p:"143255015585440323651873701992:88;75>33<03=07A09@04"},
{b:'..C....c......B#.....bbbbibbB....B..b......jcc#......#CJc......i..B....bbibbbIb.....#i......c....c..',q:'eknggopkCcChsihslwprukrmlqjcegldirFqwbBxtv',B:37,s:28,p:"000282130568361438622746873;31925:06<60=23>21@44?67A15B76D65C15G05E65F04H96J27I63K45"},
{b:'....aa........aa......dkahdD.....dccD......Kj##.......#j......daCcad...Dda..Akd..#aa..haK...A....a..',q:'pwqdrdqdnmlrvzpfvohbhtopgbanwj',B:27,s:25,p:"061112210315448560863611704;73927:96<37>37=04A66?38@64B67D87C85E30F50G23H78"},
{b:'...........gngnggGg.............aaKD#a.....AkK#......#kdA.....a#dDaa.............Ggnngggg...........',q:'urxusmrgehrAplwnFuzalbfrnpxqjA',B:25,s:19,p:"003173206404375525893603773;32987:13=01<70>46?81@08A01C53"},
{b:'......................cCCcjc...c.#..d.C.#f.D..d.f##fm....fm#Jc..gG..jj...ggnG.....#N..gg....gg..gG..',q:'bwmeumjGsmdwuxvahbAhmtvxdarCbz',B:25,s:22,p:"181200026455587330635707871:60;65986=73>60<68@48A08?03C58D76B65F01"},
{b:'..G.kkF.....##..Ff.....G........Mmg#....Hhlfnaa...Aaefnaa.....mf#G.......g........Gg..##....g.ddf...',q:'jgADxuvtgwsiwscrifEitBctlDhvavhku',B:28,s:17,p:"207111062456541372802753650983;24:74>54=64<82@42A12"},
{b:'....................dIDd..d#i#.BDdk#dkb....#mFD......aaa#..............i#....Ib..icffffcB..Cc.mM.cj.',q:'tAejksfvacntfitBnabikApCDikpdauvochsGqnvovdpuAykbvu',B:48,s:22,p:"150240004300437502683713874907;85:64=61<68>14?77@07A39D09B69C75F78"},
{b:'...........#..a#.k...cf.H#Dddg.CAhae....eeNnn.....lEggG......jhaaE.....Cm.#eddd#.c..#L.d............',q:'kfusxuxnrwitCrnupoGfeuvnampsciGgC',B:28,s:25,p:"118210002453528312782664875906:88;14>84=58<54@40A45?43D01C34B73F03G04E32H08"},
{b:'..#ccjJc....gG..nn...#n#..gGg..ggg..ggG......................Ggn..gNn..Ggn..#n#...Ng..ng....cCjCc#..',q:'qlttgleqBpGeoAfgezgbGehfoxwimECFkmFuifmetkEbFGjj',B:43,s:25,p:"024106246474594336778625835:41954;23<26>55=01?18A62@05B58C70D15G80F55E44I74"},
{b:'..#dDdkd....Akb#dH....am#fFa.....ffMf..........................Fmfm.....Aff#mh....AD#ida....ddkkK#..',q:'BmeoxunCmFbBchnwAmAfbFwGcFtGzjevgiljfjxpfvuryuDE',B:43,s:20,p:"004111201334463524653721881908:89;76<38=84>42A73?61@74D70C77"},
{b:'...b..b.....bb..Bb...bIb..iib..#......L.#EnN..gne##lnG..gGe#.e......#..bBb..bib...Bb..ii.....B..i...',q:'BlpDzibcukBCeiwfqmoufjvkucntEsvlr',B:30,s:16,p:"023226154432563317620765842;23955:70<01>81=88?74"},
{b:'....aa.....eeA#hae#.le..hA..eenN......#gG........G.jjc..CcC....c..c.....l#eeeE.....eL#l......L#ll...',q:'qmmneguzqklmrilblfqkChpApaerwvmosubk',B:32,s:25,p:"105243008385445588753674844:32910;45<13=43>62A06?14@33D72B32C60E12G30F33I38"},
{b:'.....................cc....#c..Cc....#c.LeA....aee#fhc..chmLff#....HffAj#j..jAChaa......AAf#m....fhm',q:'xhhcepbxEswzrGawgvpCppDvrccGtiwbnGofbCrllqoxkGblfBw',B:47,s:26,p:"147234053492570314700674834;94913:20>64<38=50A67@03?53C16B45D75F72G46E48I78H50"},
{b:'...........ffJjjcFm..dE#..cL#.Dk#b..bbdD.d......k..D......k.dKbb..i#dd.#ec..#eD..fmCjjcff...........',q:'tlxsBFkDBkgnfDlouvgdhtkeprrjwCexpAxA',B:32,s:32,p:"042245101470500333619704873930:25;10<32=77>10A51@53?14C63D64B07F09E26G72I03J01H10L33M13K27N77P36"},
{b:'........a........AAa...fm..c#i..mf...Hii.ek#Dd.l#ee#E.dD#ke.bbA...fm..I#j..ff...aaH........A........',q:'glnEauEnetqhAeawvwsCBfgpotvlvsncpxvutpFGxg',B:37,s:22,p:"110210018377470537650877766;27:47986=86>04<36?63A02@15B07C27D00E84"},
{b:'......Gjje...#bnGcJe...Bb#G....e..bNc....Le.#......eE.b......e..ig#......iigg......bBg##jl......nCcl',q:'xlrnBegqnenGtwFkmwwDgdoqipwyjohCylAizrDcoqhgk',B:41,s:22,p:"063207120462365585800772601;61927:24=21<10>38?54A07@03B12C73D54E30"},
{b:'...........mf.ah.FM.I#Ff..ffbib..n..G..B#..G..g..##..n..g..#b..n..n..bibmf..fF#I.ff.aA.mf...........',q:'lvhwqpoyxrhbxgrdpesqCfehcormwfkpvgveinGiaqgof',B:40,s:25,p:"242112083462343570813673759;47:42921>51=56<15A01?40@54D37C10B44G47F75E81H84"},
{b:'.G......b..ha#AA#ci..h...acg...g.....nGj.....el.GJ.....eE.g#.g.....Gn#.H...hcg...hh#aa#cI..g......b.',q:'jpngDhriCvtinrunCdejteby',B:20,s:19,p:"004280115587374425700807605955:75;13<87>70=23?80A43@20B97"},
{b:'...bbbB.......iB......lnnG#l.....g..g.....im..F#....#kDddb....aJDkCa.....#..g...b..g#gN..bbI......#i',q:'ajvqhyptczhzFBshqrnmrbefblpinmdzb',B:30,s:25,p:"268061117447343529618743864910:05;14>84=45<60A48@68?85D10C45B80F50E56G28I03"},
{b:'........Af.lMFF.c.f#..em#Gb.#....Dnn.......da#.......d#g.......Dgn......efD#I.f..lmmM.c.fm........hf',q:'nsCsuekeokvigawnwnkrohDkemndhvqkpbnjsmgrxB',B:38,s:25,p:"073264101370592402750619800;30951:21<58>60=08?76@62A14B01D20C67G07F26E58H95"}
]/*ENDB*/;
const LV=/*BAKE*/[
{b:'...........................bb.....bbbb..........aaa...cA.aa..cc.',q:'dswiskmdl',B:5,s:1,p:'036'},
{b:'....f.f.....fff....Ff.f..................f.ff....fff.....F.f....',q:'ncnkdmljltml',B:9,s:5,p:'000211130414333'},
{b:'......f.......f..gg...Ff.G.......g.......gg...ff......f.......f.',q:'qtrevpmwthjt',B:8,s:4,p:'053222151301'},
{b:'.........fF..ff..bbffBb..b....b...........b..b...bb..bb..B....b.',q:'fdnjqbjxjcgvljb',B:12,s:6,p:'100026262404502312'},
{b:'......c.ccc...c.f.......fF......fF......F.......ccc...c.......c.',q:'icvwcxtbmiobiohbdm',B:15,s:10,p:'033243123563303412862700665;07'},
{b:'.................cc..cc....Bb.....bbbb..ggB..bgggG....gg........',q:'lnmuxfjtshevwgc',B:11,s:5,p:'125230000335525'},
{b:'.................f....f..f....f.bf....FibFk..dfbdd....dD........',q:'jrjtkjimrFeh',B:7,s:5,p:'000116260447562'},
{b:'.i....b..b.aa.b..b.aa.b....ah......Aa....B.aa.b..b.aA.b..b....B.',q:'ilGtbvzptlbxfijnlv',B:13,s:7,p:'063174254503414315602'},
{b:'..........................cfFC....ffff....bEeb....bleb....Bibb..',q:'ljiehxunrwwq',B:7,s:5,p:'163203020331430'},
{b:'.j.......#cc...d..gg...D.ng....kd....gG.D...gg..d...cC#.......c.',q:'jtprfEhfpDvgzvu',B:11,s:10,p:'164051220514334432764805653;01'},
{b:'aaa..A##Ga....agfF....ff........i......Bi......bb......i........',q:'snDnujdhDgyd',B:8,s:7,p:'120040232310513400843'},
{b:'..dDdd....Lkde..eel..#eE................Ee#..eel..edde....dddd..',q:'gBboehnsoGnz',B:8,s:7,p:'113232034304561401810'},
{b:'..c..c....C..C....c..c....j..C...........f.dk.#..Fddkdf..ffK#mf.',q:'ccwmgseyrcmAGhE',B:10,s:7,p:'054213176310530433806'},
{b:'..dahaa..#d......dC..J....j..j....c..c....C..cd......k#..aAaAd..',q:'znictgjmygmy',B:9,s:8,p:'124042231432301521662831'},
{b:'.kkDddd...d..K....................C..c...ac..C#..acl#c#..ha#eaA.',q:'sksoxjbApaAkzkk',B:12,s:10,p:'122012200460340563843711600961'},
{b:'...fFff............an.....a##gaI..a##Ghi...Ag..............Fmfm.',q:'kCarcjbzkqhf',B:7,s:7,p:'031114246404503302653'},
{b:'..e.....I#Eb...#.dkib..f.D.....M.d.....m.Ddbb..f#bl#...f..l.....',q:'cglvqfheqkyqmoapiy',B:13,s:10,p:'140061202345423556653775850921'},
{b:'..##f.....fg.cc...gnJC.....Nnn....ngG.....Ccgg...Cj.gf.....f##..',q:'GkmuckvGGupicCuqpC',B:14,s:10,p:'065203145435302507762621834;05'},
{b:'..le#l...le..eE.ffF..Mff..e..#....#eEe.....Ee....i....b.b#I..bii',q:'EewliqwoDwjCdkzskC',B:13,s:12,p:'225021162446522371614745835:41;00920'},
{b:'.........#.#f.h..a.eE.a..hLleeA...jeLC....cGgc....#g#m....gngg..',q:'shvqneziaCvEzGs',B:11,s:9,p:'140041244520463305704600853'},
{b:'.dk#dK#..dd#ddd.mf....fF..........l..e...eE..ee.lEe..eLlE#....el',q:'yrvcoejohzfiwivEbE',B:14,s:12,p:'112226016370573456853742656951:46;26'},
{b:'...........mF#ge..CMffbl...c#..e...#C..#..cffmbL...mmgGl........',q:'krzBCrBeaDlkDGc',B:10,s:10,p:'105201040423546320712877644925'},
{b:'..........H..#...aE..e#..El..el.clc..Jejb#b..bibBb#..hbbg......G',q:'yisydexfAzxlcDipar',B:13,s:11,p:'017110200424330571602760800;41931'},
{b:'................cC#..ccc.g#Ggnn..kd..#K..dele#D...eeEL....kled..',q:'DdrqjlyfipqaspacEy',B:14,s:13,p:'240132055502405340865636715952;34:33>74'},
{b:'kdk..dkk..........b..#...C#..IC.Ggb..#gg.c#..bJ..kd..dd...Ddkd..',q:'qAnojvrjzozxjFfzGp',B:13,s:13,p:'101024262433304516630745873;04:42935>65'},
{b:'..e#c#.....Jc...Ll.cc.Eel......le......Ele.cC.ee...Cj.....#c#l..',q:'AywcBskwrAtuszq',B:10,s:9,p:'051222132321500421634713834'},
{b:'...........#D...bb.kD.bib#.dk.iibi.dd.#BbI.dD.Ib...d#...........',q:'fjGyhgjblrBzFlkgei',B:13,s:10,p:'100006210337440544823660766944'},
{b:'..d..K....d..d....d#dd....k..k....Cgnc...dkD#dd.#m#..fMFF......m',q:'hswhabjgrpxsenBkfimEs',B:17,s:14,p:'103064235346467530754660853952;00:03<55>41'},
{b:'.......#Ffg..Elem#g......gdKd......dKdn......n#fele..GmF#.......',q:'piasFnjvlczbAiD',B:12,s:11,p:'136053203330403541662840725946;32'},
{b:'..El#k.....eed.....Kd#f.ggg...M.gGg...f....k#Dm....eEk....e#kd..',q:'FBhfqytpwBwahxchGBwCizwk',B:19,s:11,p:'033215151433513306810702602;73921'}
]/*END*/;
function lvOf(L,big){const T=big?LVB:LV;return T.length?T[L<=T.length?L-1:T.length-10+((L-T.length-1)%10)]:null}
function parse(b){const z=()=>new Array(N).fill(0),st={F:z(),S:z(),K:z(),G:z()},col=new Array(N*N).fill(-1);
 for(let i=0;i<N*N;i++){const ch=b[i],r=(i/N)|0,c=i%N,bit=1<<c;if(ch==='.')continue;st.F[r]|=bit;
  if(ch==='#'){st.S[r]|=bit;col[i]=7;continue}
  let k=ch.toLowerCase().charCodeAt(0)-97;if(k>=7){k-=7;st.K[r]|=bit}if(ch!==ch.toLowerCase())st.G[r]|=bit;col[i]=k}
 return{st,col}}
function decodePath(s){const o=[];for(let i=0;i<s.length;i+=3)o.push([s.charCodeAt(i)-48,+s[i+1],+s[i+2]]);return o}
/* the arcade walks up the solo curve two levels a round */
const arcLevel=r=>Math.min(2+(r-1)*2,18);

/* ================= drawing ================= */
const JC=['#ff5d7a','#4f8dff','#55d36b','#ffc838','#a96bff','#ff9142','#2fd3c4'];
const BY=114,RY=566,LIFT=50,SLOT=[72,200,328];
/* Small: 8 cells of 43px. Big: 10 cells of 34px in the same tray footprint, rack pieces drawn a little larger */
let CS=43,BX=28,RS=.5;
function setSize(big){setN(big?10:8);CS=big?34:43;BX=big?30:28;RS=big?.6:.5}
function jelly(g,x,y,s,c){const r=s*.24;
 g.fillStyle='rgba(20,10,50,.32)';rr(g,x+1.5,y+3,s-3,s-2.5,r);g.fill();
 g.fillStyle=shade(c,-.28);rr(g,x+1,y+1,s-2,s-2,r);g.fill();
 const gr=g.createLinearGradient(0,y,0,y+s);gr.addColorStop(0,shade(c,.22));gr.addColorStop(1,c);g.fillStyle=gr;rr(g,x+1,y+1,s-2,s-2-s*.11,r);g.fill();
 g.fillStyle='rgba(255,255,255,.3)';rr(g,x+s*.16,y+s*.13,s*.68,s*.26,s*.13);g.fill();
 g.fillStyle='rgba(255,255,255,.85)';dot(g,x+s*.26,y+s*.26,s*.065);
 g.strokeStyle=shade(c,.4);g.lineWidth=Math.max(.8,s*.035);rr(g,x+2,y+2,s-4,s-4-s*.11,r*.85);g.globalAlpha=.55;g.stroke();g.globalAlpha=1}
function stone(g,x,y,s){const r=s*.18;g.fillStyle='rgba(10,5,30,.4)';rr(g,x+1,y+3,s-2,s-2,r);g.fill();g.fillStyle='#4b4f63';rr(g,x+1,y+1,s-2,s-2,r);g.fill();
 const gr=g.createLinearGradient(x,y,x+s,y+s);gr.addColorStop(0,'#9aa0b6');gr.addColorStop(1,'#6b7088');g.fillStyle=gr;rr(g,x+1,y+1,s-2,s-2-s*.1,r);g.fill();
 g.fillStyle='rgba(40,40,60,.35)';for(const[a,b,q]of[[.3,.35,.06],[.68,.3,.05],[.55,.68,.07],[.25,.7,.04],[.75,.72,.04]])dot(g,x+s*a,y+s*b,s*q);
 g.strokeStyle='rgba(40,40,60,.45)';g.lineWidth=s*.04;g.lineCap='round';g.beginPath();g.moveTo(x+s*.12,y+s*.55);g.lineTo(x+s*.32,y+s*.5);g.lineTo(x+s*.42,y+s*.6);g.stroke();
 g.fillStyle='rgba(255,255,255,.25)';rr(g,x+s*.14,y+s*.1,s*.5,s*.08,s*.04);g.fill()}
function iceShell(g,x,y,s,t){g.fillStyle='rgba(214,240,255,.5)';rr(g,x+1,y+1,s-2,s-2-s*.11,s*.22);g.fill();
 g.strokeStyle='#f4fbff';g.lineWidth=s*.07;rr(g,x+2.5,y+2.5,s-5,s-5-s*.11,s*.18);g.stroke();
 g.save();rr(g,x+1,y+1,s-2,s-2,s*.22);g.clip();g.strokeStyle='rgba(255,255,255,.75)';g.lineWidth=s*.08;const o=((t||0)*.25%1)*s*1.6-s*.3;
 g.beginPath();g.moveTo(x+o,y+s);g.lineTo(x+o+s*.45,y);g.moveTo(x+o+s*.22,y+s);g.lineTo(x+o+s*.6,y);g.stroke();g.restore();
 g.strokeStyle='rgba(120,180,220,.8)';g.lineWidth=s*.035;g.beginPath();g.moveTo(x+s*.7,y+s*.16);g.lineTo(x+s*.78,y+s*.36);g.lineTo(x+s*.68,y+s*.5);g.stroke()}
function starPath(g,r,k){g.beginPath();for(let i=0;i<10;i++){const q=i%2?r*k:r,a=-Math.PI/2+i*Math.PI/5;g.lineTo(Math.cos(a)*q,Math.sin(a)*q)}g.closePath()}
function gem(g,x,y,s,t,glow){g.save();g.translate(x,y);const p=1+.07*Math.sin(t*4+x*.1);
 const hg=g.createRadialGradient(0,0,0,0,0,s*.62);hg.addColorStop(0,`rgba(255,246,180,${.75*glow})`);hg.addColorStop(1,'rgba(255,246,180,0)');g.fillStyle=hg;dot(g,0,0,s*.62);
 g.scale(p,p);g.rotate(Math.sin(t*1.7+y*.07)*.12);
 starPath(g,s*.36,.48);g.fillStyle='#b8730a';g.translate(0,s*.03);g.fill();g.translate(0,-s*.03);
 starPath(g,s*.36,.48);const gg=g.createLinearGradient(0,-s*.36,0,s*.36);gg.addColorStop(0,'#fff7c2');gg.addColorStop(.5,'#ffd23f');gg.addColorStop(1,'#f5a524');g.fillStyle=gg;g.fill();
 g.strokeStyle='#8a4f00';g.lineWidth=s*.045;g.lineJoin='round';g.stroke();
 g.fillStyle='rgba(255,255,255,.9)';dot(g,-s*.08,-s*.12,s*.05);g.restore()}
const SPR={};
function cellSpr(c){const k=CS+':'+c;return SPR[k]||(SPR[k]=sprite(CS+4,CS+6,2,2,g=>c===7?stone(g,0,0,CS):jelly(g,0,0,CS,JC[c])))}
function drawCell(g,c,x,y,s){if(c<0)return;blit(g,cellSpr(c),x,y,s/CS)}
function drawPiece(g,p,x,y,s,a,grey){g.globalAlpha=a;for(const[cx,cy]of p.cells){if(grey){g.fillStyle='#6d6688';rr(g,x+cx*s+1,y+cy*s+1,s-2,s-2,s*.22);g.fill();g.fillStyle='rgba(255,255,255,.12)';rr(g,x+cx*s+s*.16,y+cy*s+s*.13,s*.68,s*.24,s*.12);g.fill()}else drawCell(g,p.col,x+cx*s,y+cy*s,s)}g.globalAlpha=1}
const BGS={};
function bg(){return BGS[N]||(BGS[N]=sprite(400,760,0,0,g=>{const gr=g.createLinearGradient(0,0,0,760);gr.addColorStop(0,'#5a3fa0');gr.addColorStop(.55,'#2f2666');gr.addColorStop(1,'#1b1640');g.fillStyle=gr;g.fillRect(0,0,400,760);
 for(const[x,y,r,c]of[[50,180,70,'255,140,200'],[360,300,90,'120,200,255'],[80,600,90,'160,255,210'],[330,640,70,'255,210,120'],[200,420,160,'200,170,255']]){const q=g.createRadialGradient(x,y,0,x,y,r);q.addColorStop(0,`rgba(${c},.13)`);q.addColorStop(1,`rgba(${c},0)`);g.fillStyle=q;g.fillRect(x-r,y-r,r*2,r*2)}
 g.fillStyle='rgba(255,255,255,.05)';for(let i=0;i<40;i++){const x=(i*97)%400,y=(i*173)%760;dot(g,x,y,1+(i%3))}
 /* candy-stripe awning behind the HUD */
 g.fillStyle='rgba(10,5,30,.3)';g.fillRect(0,0,400,62);for(let x=0;x<400;x+=40){g.fillStyle='#fff0f6';g.fillRect(x,0,20,54);g.fillStyle='#ffd0e3';g.fillRect(x+20,0,20,54)}
 for(let x=10;x<410;x+=20){g.fillStyle=(x/20|0)%2?'#ffd0e3':'#fff0f6';dot(g,x,54,10)}
 /* the tray */
 g.fillStyle='rgba(8,4,30,.45)';rr(g,BX-12,BY-8,CS*N+24,CS*N+24,22);g.fill();
 g.fillStyle='#3a2f7c';rr(g,BX-12,BY-12,CS*N+24,CS*N+24,22);g.fill();g.fillStyle='#4a3d97';rr(g,BX-12,BY-12,CS*N+24,10,8);g.fill();
 g.fillStyle='#221a52';rr(g,BX-4,BY-4,CS*N+8,CS*N+8,14);g.fill();
 for(let r=0;r<N;r++)for(let c=0;c<N;c++){const x=BX+c*CS,y=BY+r*CS;g.fillStyle='rgba(255,255,255,.055)';rr(g,x+2,y+2,CS-4,CS-4,CS>40?8:6);g.fill();g.fillStyle='rgba(0,0,0,.18)';rr(g,x+2,y+2,CS-4,4,3);g.fill()}
 /* rack shelf */
 g.fillStyle='rgba(8,4,30,.35)';rr(g,10,RY-58,380,124,22);g.fill();g.fillStyle='rgba(255,255,255,.06)';rr(g,10,RY-62,380,124,22);g.fill();
 for(const x of SLOT){g.fillStyle='rgba(0,0,0,.12)';rr(g,x-58,RY-54,116,108,16);g.fill()}
},2))}
function hand(g,x,y,press){g.save();g.translate(x+3,y+4+press*3);g.rotate(-.4);g.translate(0,17);g.scale(1.25-press*.1,1.25-press*.1);
 g.lineJoin='round';g.beginPath();g.moveTo(-3.6,0);g.lineTo(-3.6,-15);g.quadraticCurveTo(0,-19.5,3.6,-15);g.lineTo(3.6,-4);g.quadraticCurveTo(13.5,-5,13.5,3);g.lineTo(12.5,12);g.quadraticCurveTo(10,19.5,2,19.5);g.lineTo(-3,19.5);g.quadraticCurveTo(-10,17,-11.5,8);g.quadraticCurveTo(-12.5,1.5,-7,3.5);g.lineTo(-3.6,6.5);g.closePath();
 g.strokeStyle='#2b1d3a';g.lineWidth=3.2;g.stroke();g.fillStyle='#fff';g.fill();g.restore()}
const ICON={undo:'<path d="M9 6.5L4.5 11 9 15.5" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M5.5 11H14a5 5 0 0 1 0 10h-3.5" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/>'};
const TIPS={1:['Drag a piece onto the tray.','Fill a whole row to melt it and free the ★'],2:['Columns melt too.','Free every ★ before your pieces run out'],
 3:['New pieces only come once all three are used','so plan where the big ones will go'],4:['Clearing two lines at once, or on','back-to-back drops, builds a combo'],
 6:['The faint pieces under the rack','are the next three: plan for them'],7:['Iced jelly needs two clears:','the first one only cracks the ice'],
 10:['Grey stone never melts, but it','still counts towards a full line'],12:['A ★ can be iced too: clear its line twice']};

const Game={
 _logic:{setN,setSize,cfgOfB,get LVB(){return LVB},get N(){return N},P,SHAPES,SMALL,MED,AWK,BIG,pc,fits,anyFit,spots,place,gemsLeft,stKey,evalSt,cfgOf,parse,decodePath,arcLevel,get LV(){return LV},lvOf},
 bestLine(){let n=0;for(const key of['fitStars','fitStarsBig']){const m=store.get(key,{});for(const k in m)n+=m[k]}return n?'★ '+n:''},
 /* Big is a 10x10 tray with its own levels and progress; arcade rounds are always Small */
 /* the key follows the mode this level was started in (AP.lvKey's names), not the menu toggle at save time */
 lvKey(){return this.big?'fitLevelBig':'fitLevel'},
 begin(arc){this.arc=arc||null;this.big=!this.arc&&!!(AP.big&&AP.big());this.level=arc?arcLevel(arc.round||arc.level||1):Math.max(1,store.get(AP.lvKey?AP.lvKey('fit'):this.lvKey(),1));this.setup()},
 setup(){
  setSize(this.big);const big=this.big;
  const lv=lvOf(this.level,big)||{b:big?'.'.repeat(70)+'aaaa..aaAa'+'.'.repeat(20):'.'.repeat(40)+'aaa..aAa'+'.'.repeat(16),q:'dabjdkbajdka',B:8,s:1,p:'000'},c=big?cfgOfB(this.level):cfgOf(this.level),pr=parse(lv.b);
  Object.assign(this,{lv,st:pr.st,col:pr.col,seq:lv.q,B:lv.B,sol:lv.s,used:0,qi:0,rack:[],G0:gemsLeft(pr.st),got:0,shown:0,preview:c.preview,
   tm:0,over:false,winT:0,deadT:0,dead:false,lost:null,drag:null,ghost:null,hist:[],undos:c.undo,combo:0,shake:0,anims:[],sweeps:[],fly:[],pop:new Array(N*N).fill(-9),chips:[],idle:0,moved:false,warnT:0,iceT:0});
  this.fx=new FX();this.fxS=new FX();
  this.tip=this.arc?null:TIPS[this.level]||null;this.path=decodePath(lv.p||'');
  this.refill(true);this.check();
  hud(big?'Fit Happens · Big':'Fit Happens','','');this.sub();
  dock([{id:'undo',label:'Undo',icon:ICON.undo,n:this.undos,fn:()=>this.undo(),aria:'Take back the last piece'}]);dockSet('undo',0);
 },
 sub(){const left=this.B-this.used;setSub(this.arc?`${this.G0-this.got}/${this.G0} ★ left`:`Level ${this.level} · ${this.G0-this.got} ★ left`);setPill(`${left} ${left===1?'piece':'pieces'}`,left<=3&&!this.winT)},
 refill(first){if(this.rack.length&&this.rack.some(r=>!r.used))return;this.rack=[];
  for(let k=0;k<3;k++){const id=this.seq[this.qi+k]||'a';this.rack.push({id,p:P[id],used:false,cx:SLOT[k]+(first?0:260+k*60),cy:RY,s:RS,ap:first?-.15-k*.08:-.05*k,no:false,wig:0})}
  this.qi+=3},
 /* which rack pieces have nowhere to go; nothing at all = dead end */
 check(){let any=false;for(const r of this.rack){if(r.used)continue;r.no=!anyFit(this.st,r.p);if(!r.no)any=true}
  if(!any&&!this.winT&&!this.over){this.dead=true;this.deadT=0;S.nope();this.shake=.25}},
 snapshot(){return{st:this.st,col:this.col.slice(),rack:this.rack.map(r=>({...r})),qi:this.qi,used:this.used,got:this.got,combo:this.combo}},
 undo(){if(this.winT||this.over&&!this.lost||this.undos<=0||!this.hist.length||this.drag){S.nope();return}
  const h=this.hist.pop();Object.assign(this,{st:h.st,col:h.col,rack:h.rack.map(r=>({...r,cx:SLOT[h.rack.indexOf(r)],ap:1})),qi:h.qi,used:h.used,got:h.got,shown:h.got,combo:h.combo,dead:false,over:false,lost:null,anims:[],sweeps:[],fly:[],ghost:null});
  this.rack.forEach((r,k)=>{r.cx=SLOT[k];r.cy=RY;r.s=RS});
  this.undos--;dockSet('undo',this.hist.length?this.undos:0);closeModal();sfx.whoosh();this.check();this.sub()},
 slotAt(p){for(let k=0;k<3;k++)if(Math.abs(p.x-SLOT[k])<64&&Math.abs(p.y-RY)<62)return k;return -1},
 /* where the held piece would land: its top-left rides LIFT above the finger */
 aim(p){const r=this.rack[this.drag.k],pc=r.p,fx=(p.x-pc.w*CS/2-BX)/CS,fy=(p.y-LIFT-pc.h*CS-BY)/CS;
  if(fx<-.75||fy<-.75||fx>N-pc.w+.75||fy>N-pc.h+.75)return null;const x=clamp(Math.round(fx),0,N-pc.w),y=clamp(Math.round(fy),0,N-pc.h);
  if(!fits(this.st,pc,x,y))return null;const o=place(this.st,pc,x,y);return{x,y,res:o.res}},
 down(p){this.idle=0;if(this.winT)return;
  for(const c of this.chips)if(Math.abs(p.x-c.x)<=c.w/2+4&&Math.abs(p.y-c.y)<=24){sfx.tap();c.fn();return}
  if(this.over||this.dead||this.lost)return;const k=this.slotAt(p);if(k<0)return;const r=this.rack[k];if(r.used||r.ap<.6)return;
  if(r.no){r.wig=1;S.nope();return}
  this.drag={k,x:p.x,y:p.y};this.ghost=this.aim(p);this.moved=false;S.lift()},
 move(p){if(!this.drag)return;this.drag.x=p.x;this.drag.y=p.y;this.moved=true;const gh=this.aim(p);
  if(gh&&(!this.ghost||gh.x!==this.ghost.x||gh.y!==this.ghost.y))snd(1900,.012,'square',.008);this.ghost=gh},
 up(){const d=this.drag;if(!d)return;this.drag=null;const gh=this.ghost;this.ghost=null;
  if(gh&&!this.over&&!this.dead&&!this.winT)this.drop(d.k,gh.x,gh.y);else if(this.moved)S.back()},
 drop(k,x,y){const r=this.rack[k],p=r.p;
  this.hist.push(this.snapshot());if(this.hist.length>40)this.hist.shift();if(this.undos>0)dockSet('undo',this.undos);
  const o=place(this.st,p,x,y),res=o.res;this.st=o.st;r.used=true;this.used++;
  for(const[cx,cy]of p.cells){const i=(y+cy)*N+x+cx;this.col[i]=p.col;this.pop[i]=this.tm}
  S.snap();const mx=BX+(x+p.w/2)*CS,my=BY+(y+p.h/2)*CS;this.fx.puff(mx,my+p.h*CS/2-4,'rgba(255,255,255,.5)',6,50,4);
  if(res.lines){this.combo++;this.clearFx(res,x+p.w/2-.5,y+p.h/2-.5);this.got+=res.gems}else this.combo=0;
  if(gemsLeft(this.st)===0){this.winT=.001;this.sub();return}
  if(this.used>=this.B){this.sub();this.lost='budget';this.deadT=0;return}
  this.refill(false);this.check();this.sub()},
 clearFx(res,ox,oy){const n=res.lines,cb=this.combo;S.clear(cb-1+(n-1),n);
  const lines=[];for(let r=0;r<N;r++)if(res.rows>>r&1)lines.push({h:1,i:r});for(let c=0;c<N;c++)if(res.cols>>c&1)lines.push({h:0,i:c});
  for(const L of lines)this.sweeps.push({...L,t:0,o:L.h?ox:oy});
  let gk=0;for(let r=0;r<N;r++)for(let c=0;c<N;c++){const i=r*N+c,inR=res.rows>>r&1,inC=res.cols>>c&1;if(!inR&&!inC)continue;
   const d=Math.min(inR?Math.abs(c-ox):99,inC?Math.abs(r-oy):99),del=.03+d*.035;
   if(res.rem[r]>>c&1){const g0=this.prevGem(r,c);this.anims.push({i,c:this.col[i],gem:g0,t:-del,x:BX+c*CS,y:BY+r*CS});if(g0)this.fly.push({x:BX+c*CS+CS/2,y:BY+r*CS+CS/2,t:-del-.05,slot:this.got+gk++});this.col[i]=-1}
   else if(this.iceWas(r,c))this.anims.push({i,ice:1,t:-del,x:BX+c*CS,y:BY+r*CS})}
  this.shake=Math.max(this.shake,n>=3?.5:n>=2||cb>=3?.3:0);
  const tx=BX+ox*CS+CS/2,ty=BY+oy*CS;
  if(n>=2)this.fx.text(tx,ty-10,n>=4?'Jellyquake!':n===3?'Triple!':'Double!','#ffe066',n>=3?30:24,1.1);
  if(cb>=2)this.fx.text(tx,ty+22,'Combo ×'+cb,'#7ff0e0',20,1.1)},
 /* the board has already moved on; read the cell's old star/ice from the last snapshot */
 prevGem(r,c){const h=this.hist[this.hist.length-1];return!!(h&&(h.st.G[r]>>c&1))},
 iceWas(r,c){const h=this.hist[this.hist.length-1];return!!(h&&(h.st.K[r]>>c&1))},
 gemSlot(k){const n=this.G0,w=Math.min(34,330/n);return{x:LW/2-(n-1)*w/2+k*w,y:84,w}},
 update(dt){
  this.tm+=dt;this.idle+=dt;if(this.shake>0)this.shake=Math.max(0,this.shake-dt);
  const kq=1-Math.exp(-dt*26),ks=1-Math.exp(-dt*14);
  this.rack.forEach((r,k)=>{if(r.ap<1)r.ap=Math.min(1,r.ap+dt/.3);if(r.wig>0)r.wig=Math.max(0,r.wig-dt*2.5);
   if(this.drag&&this.drag.k===k){const d=this.drag;r.cx=lerp(r.cx,d.x,kq);r.cy=lerp(r.cy,d.y-LIFT-r.p.h*CS/2,kq);r.s=lerp(r.s,1,ks)}
   else if(r.ap>0){r.cx=lerp(r.cx,SLOT[k],ks);r.cy=lerp(r.cy,RY,ks);r.s=lerp(r.s,RS,ks)}});
  for(const a of this.anims){const was=a.t;a.t+=dt;if(was<0&&a.t>=0){const cx=a.x+CS/2,cy=a.y+CS/2;
    if(a.ice){S.ice();for(let n=0;n<7;n++)this.fx.add({k:'conf',x:cx+rand(-12,12),y:cy+rand(-12,12),vx:rand(-120,120),vy:rand(-160,-20),g:600,size:rand(3,6),life:rand(.4,.7),c:n%2?'#e8f7ff':'#a8dcff',rot:rand(0,6),vr:rand(-12,12)})}
    else{const c=a.c===7?'#9aa0b6':JC[a.c]||'#fff';this.fx.burst(cx,cy,[c,shade(c,.45),'#fff'],7,150);this.fx.ring(cx,cy,10,'rgba(255,255,255,.8)')}}}
  if(this.anims.length)this.anims=this.anims.filter(a=>a.t<.35);
  for(const s of this.sweeps)s.t+=dt;if(this.sweeps.length)this.sweeps=this.sweeps.filter(s=>s.t<.6);
  for(const f of this.fly){const was=f.t;f.t+=dt;if(was<.55&&f.t>=.55){this.shown++;S.gem(this.shown);const q=this.gemSlot(this.shown-1);this.fxS.burst(q.x,q.y,['#ffd23f','#fff7c2','#fff'],12,140);this.fxS.ring(q.x,q.y,14,'#fff4b0')}}
  if(this.fly.length)this.fly=this.fly.filter(f=>f.t<.55);
  this.fx.update(dt);this.fxS.update(dt);
  if(this.dead||this.lost)this.deadT+=dt;
  if(this.winT>0){this.winT+=dt;if(this.winT>.5&&!this.conf){this.conf=1;sfx.win();this.fxS.confetti()}if(this.winT>1.9&&!this.over)this.win();return}
  this.conf=0;
  if(this.lost&&!this.over&&this.deadT>.75&&!this.fly.length)this.lose(this.lost);
  if(this.dead&&!this.over&&this.deadT>.6&&!(this.undos>0&&this.hist.length))this.lose('stuck')},
 lose(why){if(this.over)return;this.over=true;this.lost=why;sfx.lose();this.shake=.35;const left=gemsLeft(this.st),b=[];
  if(this.undos>0&&this.hist.length)b.push({t:'Undo last piece',p:1,ad:false,f:()=>this.undo()});
  if(this.arc)b.push({t:b.length?'Give up this round':'Continue',p:!b.length,ad:false,f:()=>AP.arcade.end(false)});
  else b.push({t:'Try again',p:!b.length,f:()=>this.setup()},{t:'Menu',f:()=>location.hash=''});
  modal(why==='budget'?{title:'Out of pieces',text:`All ${this.B} pieces are used and ${left} ★ ${left===1?'is':'are'} still stuck. It can be done in ${this.sol}.`,btns:b}
   :{title:'No room!',text:`None of the pieces in the rack fits anywhere on the tray, with ${left} ★ still stuck.`,btns:b})},
 win(){this.over=true;const sp=this.B-this.used,st=this.used<=this.sol+Math.floor((this.B-this.sol)/2)?3:sp>0?2:1;
  if(this.arc){AP.arcade.end(true,Math.min(200,70+sp*15+this.arc.round*5));return}
  const sk=this.big?'fitStarsBig':'fitStars',M=store.get(sk,{});M[this.level]=Math.max(st,M[this.level]||0);store.set(sk,M);
  this.level++;store.set(this.lvKey(),this.level);
  modal({title:'Stars freed!',stars:st,text:`${this.G0} ★ freed with ${this.used} ${this.used===1?'piece':'pieces'}${sp?`, ${sp} to spare`:', not one to spare'}.`,btns:[{t:'Next level',p:1,f:()=>this.setup()},{t:'Menu',f:()=>location.hash=''}]})},
 key(k,on){if(on&&(k==='z'||k==='u')){this.undo();return true}return false},
 draw(g){const t=this.tm;blit(g,bg(),0,0);
  g.save();if(this.shake>0){const a=this.shake*14;g.translate(Math.sin(t*73)*a,Math.cos(t*61)*a*.6)}
  this.drawGoal(g,t);
  const gh=this.ghost,res=gh&&gh.res,dr=this.drag&&this.rack[this.drag.k];
  /* the lines this drop would finish glow, so it is obvious what will melt */
  const band=(f)=>{for(let r=0;r<N;r++)if(res.rows>>r&1)f(BX-4,BY+r*CS-2,CS*N+8,CS+4);for(let c=0;c<N;c++)if(res.cols>>c&1)f(BX+c*CS-2,BY-4,CS+4,CS*N+8)};
  if(res&&res.lines){const a=.3+.12*Math.sin(t*10);g.fillStyle=`rgba(255,248,200,${a})`;band((x,y,w,h)=>{rr(g,x,y,w,h,11);g.fill()})}
  /* cells */
  for(let r=0;r<N;r++)for(let c=0;c<N;c++){const i=r*N+c,cl=this.col[i];if(cl<0)continue;const x=BX+c*CS,y=BY+r*CS,age=t-this.pop[i];
   let s=1;if(age<.22){const u=age/.22;s=u<.45?.82+u/.45*.28:1.1-(u-.45)/.55*.1}
   const hot=res&&res.lines&&((res.rows>>r&1)||(res.cols>>c&1));const by=hot?Math.sin(t*14+c*.7+r*.5)*1.5:0;
   g.save();g.translate(x+CS/2,y+CS/2+by);g.scale(s,s);drawCell(g,cl,-CS/2,-CS/2,CS);
   if(hot){g.fillStyle=`rgba(255,255,255,${.34+.14*Math.sin(t*10)})`;rr(g,-CS/2+1,-CS/2+1,CS-2,CS-2,10);g.fill()}
   if(this.st.K[r]>>c&1){iceShell(g,-CS/2,-CS/2,CS,t+i*.13);if(hot){g.strokeStyle='#fff';g.lineWidth=2;g.beginPath();g.moveTo(-10,-14);g.lineTo(-2,-2);g.lineTo(-8,6);g.moveTo(-2,-2);g.lineTo(10,4);g.stroke()}}
   if(this.st.G[r]>>c&1){const pick=hot&&!(this.st.K[r]>>c&1);gem(g,0,pick?-3-Math.abs(Math.sin(t*9))*4:0,CS,t,pick?1:.55);
    if(pick){g.strokeStyle=`rgba(255,240,150,${.6+.4*Math.sin(t*10)})`;g.lineWidth=2.5;g.beginPath();g.arc(0,0,CS*.46,0,TAU);g.stroke()}}
   if(this.lost&&this.st.G[r]>>c&1){g.strokeStyle=`rgba(255,80,100,${.6+.4*Math.sin(t*8)})`;g.lineWidth=3;g.beginPath();g.arc(0,0,CS*.5,0,TAU);g.stroke()}
   g.restore()}
  /* melting cells: they stay until the sweep reaches them, then flash and shrink */
  for(const a of this.anims){const cx=a.x+CS/2,cy=a.y+CS/2;
   if(a.ice){if(a.t<0)iceShell(g,a.x,a.y,CS,t);else{g.globalAlpha=1-a.t/.35;g.strokeStyle='#fff';g.lineWidth=3;g.beginPath();g.arc(cx,cy,CS*.3+a.t*60,0,TAU);g.stroke();g.globalAlpha=1}continue}
   if(a.t<0){drawCell(g,a.c,a.x,a.y,CS);g.fillStyle='rgba(255,255,255,.3)';rr(g,a.x+1,a.y+1,CS-2,CS-2,10);g.fill();if(a.gem)gem(g,cx,cy,CS,t,1);continue}
   const u=a.t/.35,s=u<.25?1+u*.8:1.2*(1-(u-.25)/.75);g.save();g.translate(cx,cy);g.scale(s,s);drawCell(g,a.c,-CS/2,-CS/2,CS);g.fillStyle=`rgba(255,255,255,${.9*(1-u)})`;rr(g,-CS/2+1,-CS/2+1,CS-2,CS-2,10);g.fill();g.restore()}
  for(const s of this.sweeps){const u=clamp(s.t/.45,0,1),a=Math.sin(u*Math.PI);g.globalAlpha=a*.85;
   if(s.h){const y=BY+s.i*CS+CS/2,w=CS*N*u;const gr=g.createLinearGradient(0,y-CS/2,0,y+CS/2);gr.addColorStop(0,'rgba(255,255,255,0)');gr.addColorStop(.5,'rgba(255,255,240,.9)');gr.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=gr;
    const cx=BX+(s.o+.5)*CS;g.fillRect(Math.max(BX,cx-w),y-CS*.4,Math.min(BX+CS*N,cx+w)-Math.max(BX,cx-w),CS*.8)}
   else{const x=BX+s.i*CS+CS/2,h=CS*N*u;const gr=g.createLinearGradient(x-CS/2,0,x+CS/2,0);gr.addColorStop(0,'rgba(255,255,255,0)');gr.addColorStop(.5,'rgba(255,255,240,.9)');gr.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=gr;
    const cy=BY+(s.o+.5)*CS;g.fillRect(x-CS*.4,Math.max(BY,cy-h),CS*.8,Math.min(BY+CS*N,cy+h)-Math.max(BY,cy-h))}
   g.globalAlpha=1}
  if(res&&res.lines){g.strokeStyle=`rgba(255,255,255,${.75+.25*Math.sin(t*10)})`;g.lineWidth=3;band((x,y,w,h)=>{rr(g,x,y,w,h,11);g.stroke()})}
  /* ghost */
  if(gh&&dr){const pc=dr.p;for(const[cx,cy]of pc.cells){const x=BX+(gh.x+cx)*CS,y=BY+(gh.y+cy)*CS;g.globalAlpha=.42;drawCell(g,pc.col,x,y,CS);g.globalAlpha=1;
    g.strokeStyle='rgba(255,255,255,.85)';g.lineWidth=2.2;g.setLineDash([5,4]);rr(g,x+3,y+3,CS-6,CS-6,9);g.stroke();g.setLineDash([])}}
  this.fx.draw(g);
  this.drawLower(g,t);
  g.restore();
  /* held piece rides above the finger, drawn last */
  if(dr){const s=dr.s*CS,pc=dr.p;g.fillStyle='rgba(10,5,30,.25)';for(const[cx,cy]of pc.cells){rr(g,dr.cx-pc.w*s/2+cx*s+6,dr.cy-pc.h*s/2+cy*s+10,s-4,s-4,8);g.fill()}
   drawPiece(g,pc,dr.cx-pc.w*s/2,dr.cy-pc.h*s/2,s,1)}
  for(const f of this.fly){if(f.t<0)continue;const u=smooth(clamp(f.t/.55,0,1)),q=this.gemSlot(f.slot),x=lerp(f.x,q.x,u),y=lerp(f.y,q.y,u)-Math.sin(u*Math.PI)*90;gem(g,x,y,CS*(1+Math.sin(u*Math.PI)*.4),t,1)}
  this.fxS.draw(g);
  this.drawOverlay(g,t)},
 drawGoal(g,t){const n=this.G0;g.fillStyle='rgba(10,5,30,.35)';rr(g,14,66,372,40,20);g.fill();
  for(let k=0;k<n;k++){const q=this.gemSlot(k);const sz=Math.min(30,q.w*1.02);if(k<this.shown)gem(g,q.x,q.y,sz,t,.6);else{g.save();g.translate(q.x,q.y);starPath(g,sz*.35,.48);g.fillStyle='rgba(255,255,255,.1)';g.fill();g.strokeStyle='rgba(255,255,255,.4)';g.lineWidth=1.8;g.setLineDash([3,3]);g.stroke();g.setLineDash([]);g.restore()}}},
 drawLower(g,t){
  /* tip strip between the tray and the rack */
  if(this.tip&&!this.winT){const a=clamp(Math.min((t-.8)*3,(this.used>=3?0:30-t)),0,1);if(a>0){g.globalAlpha=a;this.tip.forEach((ln,k)=>label(g,ln,LW/2,this.tip.length===1?490:481+k*18,14.5,k?'#ffe6a8':'#fff','#2b1d3a',3));g.globalAlpha=1}}
  else if(!this.winT&&!this.over&&!this.dead){const left=this.B-this.used;if(left<=3&&left>0)label(g,left===1?'Last piece!':`${left} pieces left`,LW/2,490,15,'#ffb3c0','#2b1d3a',3)}
  /* rack */
  this.rack.forEach((r,k)=>{if(r.used||(this.drag&&this.drag.k===k))return;if(r.ap<=0)return;const e=r.ap>=1?1:1+2.2*Math.pow(r.ap-1,3)+1.2*Math.pow(r.ap-1,2),s=r.s*CS*e,pc=r.p,wx=r.wig?Math.sin(r.wig*26)*r.wig*6:0;
   const x=r.cx-pc.w*s/2+wx,y=r.cy-pc.h*s/2;
   if(r.no){g.strokeStyle=`rgba(255,90,110,${.55+.35*Math.sin(t*6)})`;g.lineWidth=3;rr(g,SLOT[k]-56,RY-52,112,104,15);g.stroke()}
   drawPiece(g,pc,x,y,s,Math.min(1,r.ap*2)*(r.no?.6:1),r.no);
   if(r.no){g.save();g.translate(SLOT[k]+38,RY-36);g.fillStyle='#ff4f6d';dot(g,0,0,12);g.strokeStyle='#fff';g.lineWidth=3.2;g.lineCap='round';g.beginPath();g.moveTo(-5,-5);g.lineTo(5,5);g.moveTo(5,-5);g.lineTo(-5,5);g.stroke();g.restore();
    label(g,'no room',SLOT[k],RY+44,13,'#ffd0d8','#2b1d3a',3)}});
  /* next rack, faint */
  if(this.preview&&!this.winT){const nx=this.seq.slice(this.qi,this.qi+3);if(nx.length===3&&this.qi<this.B){label(g,'next',30,652,12.5,'rgba(255,255,255,.5)','',0);
   for(let k=0;k<3;k++){const pc=P[nx[k]],s=10;drawPiece(g,pc,SLOT[k]-pc.w*s/2,652-pc.h*s/2,s,.42)}}}
  /* first levels: a hand shows the solution's first drop */
  if(!this.arc&&this.level<=2&&!this.drag&&!this.over&&!this.winT&&this.used===0&&this.idle>(this.level===1?1.2:6)&&this.path.length){
   const[qi,x,y]=this.path[0],k=qi%3,pc=P[this.seq[qi]],u=(this.idle*.55)%1,e=smooth(clamp((u-.15)/.55,0,1));
   const sx=SLOT[k],sy=RY,tx=BX+(x+pc.w/2)*CS,ty=BY+(y+pc.h)*CS+LIFT;
   const hx=lerp(sx,tx,e),hy=lerp(sy,ty,e);if(e>0&&e<1){drawPiece(g,pc,hx-pc.w*CS/2,hy-LIFT-pc.h*CS,CS,.5)}
   g.globalAlpha=u>.9?(1-u)*10:1;hand(g,hx,hy,u<.15||u>.7?1:0);g.globalAlpha=1}},
 drawOverlay(g,t){this.chips=[];
  if(this.dead&&!this.over&&!this.winT){const cs=[];if(this.undos>0&&this.hist.length)cs.push({t:'Undo',w:84,p:1,fn:()=>this.undo()});
   cs.push(this.arc?{t:'Give up',w:96,p:!cs.length,fn:()=>{this.over=true;AP.arcade.end(false)}}:{t:'Restart',w:96,p:!cs.length,fn:()=>this.setup()});
   g.fillStyle='rgba(22,16,48,.95)';rr(g,10,62,LW-20,50,16);g.fill();g.strokeStyle='#ff6b81';g.lineWidth=2;rr(g,10,62,LW-20,50,16);g.stroke();
   let tw=-8;for(const c of cs)tw+=c.w+8;let x=LW-20-tw;
   label(g,'No room!',(22+x)/2,80,17,'#ffb3c0','',0);label(g,'nothing fits',(22+x)/2,98,12.5,'#fff','',0);
   for(const c of cs){c.x=x+c.w/2;c.y=89;x+=c.w+8;const pu=c.p?1+.03*Math.sin(t*5):1;g.save();g.translate(c.x,c.y);g.scale(pu,pu);g.fillStyle='rgba(0,0,0,.35)';rr(g,-c.w/2,-15,c.w,36,12);g.fill();g.fillStyle=c.p?'#ff4f6d':'#efe7d3';rr(g,-c.w/2,-18,c.w,36,12);g.fill();label(g,c.t,0,.5,16,c.p?'#fff':'#2b1d3a','',0);g.restore()}
   this.chips=cs}
  else if(this.lost==='budget'&&!this.over){g.fillStyle='rgba(22,16,48,.9)';rr(g,10,64,LW-20,44,16);g.fill();label(g,'Out of pieces!',LW/2,86,18,'#ffb3c0','',0)}
  if(t<1.3&&!this.arc){const a=clamp((1.3-t)*2.5,0,1),s=1+Math.max(0,.25-t)*2.4;g.globalAlpha=a;g.save();g.translate(LW/2,BY+CS*N/2);g.scale(s,s);label(g,(this.big?'Big ':'')+'Level '+this.level,0,0,this.big?40:46,'#fff','#2b1d3a',9);g.restore();g.globalAlpha=1}
  else if(t<1.3){const a=clamp((1.3-t)*2.5,0,1);g.globalAlpha=a;label(g,'Free the stars!',LW/2,BY+CS*N/2,36,'#fff','#2b1d3a',8);g.globalAlpha=1}
  if(this.winT>.3){const u=clamp((this.winT-.3)/.35,0,1),s=.5+smooth(u)*.5+Math.max(0,.2-Math.abs(this.winT-.65))*.8;g.globalAlpha=u;g.save();g.translate(LW/2,BY+CS*N/2);g.scale(s,s);label(g,'All stars free!',0,0,40,'#ffd23f','#2b1d3a',8);g.restore();g.globalAlpha=1}},
 /* menu card (320x180): a piece is dragged into the gap, the row melts and its star flies up */
 art(g,t){const gr=g.createLinearGradient(0,0,0,180);gr.addColorStop(0,'#5a3fa0');gr.addColorStop(1,'#241c55');g.fillStyle=gr;g.fillRect(0,0,320,180);
  g.fillStyle='rgba(255,180,230,.12)';dot(g,40,30,50);g.fillStyle='rgba(120,200,255,.12)';dot(g,290,150,60);
  const s=21,ox=14,oy=16;g.fillStyle='#3a2f7c';rr(g,ox-6,oy-6,s*7+12,s*7+12,12);g.fill();g.fillStyle='#221a52';rr(g,ox-2,oy-2,s*7+4,s*7+4,8);g.fill();
  for(let r=0;r<7;r++)for(let c=0;c<7;c++){g.fillStyle='rgba(255,255,255,.06)';rr(g,ox+c*s+1,oy+r*s+1,s-2,s-2,4);g.fill()}
  const T=4,u=(t%T)/T,grid=['.....b.','..a..b.','.aa....','dd.d.cc','eF..ffe','.ee.e..','..ee.cc'];
  const melt=u>.42&&u<.9,mu=clamp((u-.42)/.12,0,1);
  for(let r=0;r<7;r++)for(let c=0;c<7;c++){const ch=grid[r][c];if(ch==='.')continue;const k=ch.toLowerCase().charCodeAt(0)-97;
   if(r===4&&melt){const d=Math.abs(c-2.5)*.08;const q=clamp((u-.42-d)/.1,0,1);if(q>=1)continue;g.save();g.translate(ox+c*s+s/2,oy+r*s+s/2);g.scale(1+q*.3-q*q*1.3,1+q*.3-q*q*1.3);jelly(g,-s/2,-s/2,s,JC[k]);g.restore();continue}
   jelly(g,ox+c*s,oy+r*s,s,JC[k]);if(ch==='F'&&!melt)gem(g,ox+c*s+s/2,oy+r*s+s/2,s,t,.8)}
  /* the dropped piece: an L of three that fills (2,4),(3,4) and (3,3)? keep it simple: a domino into the row gap */
  const pc=[[0,0],[1,0]],home=[230,104],tgt=[ox+2*s,oy+4*s];
  let px,py,sc;if(u<.08){px=home[0];py=home[1];sc=.8}else if(u<.36){const e=smooth((u-.08)/.28);px=lerp(home[0],tgt[0],e);py=lerp(home[1],tgt[1],e)-Math.sin(e*Math.PI)*30;sc=lerp(.8,1,e)}else{px=tgt[0];py=tgt[1];sc=1}
  const show=!(melt&&mu>=1)&&u<.9;
  /* rack */
  g.fillStyle='rgba(255,255,255,.08)';rr(g,186,40,124,120,16);g.fill();
  for(const[cx,cy]of[[0,0],[1,0],[1,1]])jelly(g,262+cx*15,58+cy*15,15,JC[3]);
  for(let i=0;i<3;i++)jelly(g,206+i*15,136,15,JC[1]);
  if(u>.95||u<.05){}else if(show){if(u>=.36&&u<.42){g.fillStyle='rgba(255,250,210,.35)';rr(g,ox-2,oy+4*s-1,s*7+4,s+2,6);g.fill()}
   for(const[cx,cy]of pc)jelly(g,px+cx*s*sc,py+cy*s*sc,s*sc,JC[2])}
  if(!(u>.36)){const hx=px+s*1.2,hy=py+s*1.2;hand(g,hx,hy,u<.08?0:1)}
  if(melt){const fu=clamp((u-.47)/.3,0,1);if(fu<1){const x=lerp(ox+1*s+s/2,160,fu),y=lerp(oy+4*s+s/2,22,fu)-Math.sin(fu*Math.PI)*30;gem(g,x,y,s*(1+fu*.6),t,1)}
   const su=clamp((u-.42)/.2,0,1);if(su<1){g.globalAlpha=Math.sin(su*Math.PI);g.fillStyle='rgba(255,255,240,.9)';g.fillRect(ox,oy+4*s+4,s*7*su,s-8);g.globalAlpha=1}}
  if(u>.72&&u<.92){const a=Math.sin((u-.72)/.2*Math.PI);g.globalAlpha=a;label(g,'Combo!',160,26,20,'#ffe066','#2b1d3a',4);g.globalAlpha=1}}
};
AP.register('fit',Game,{title:'Fit Happens',blurb:'Drag chunky jelly pieces onto the tray. Fill a whole row or column and it melts away, freeing any stars stuck in it. Free every star before your pieces run out; later come iced jelly and stone that never melts.',big:true});
})();
