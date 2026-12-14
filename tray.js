'use strict';
/* TRAY BIEN: a café take on tile-pair solitaire. Tiles lie in layered stacks; a tile is free when nothing sits on it and
   its left or right side is open. Tap two free tiles with the same treat to clear them. Every treat comes in fours.
   Clear the table to win; if no free pair is left, the table is stuck. */
(()=>{
const{LW,LH,TAU,rand,clamp,lerp,smooth,store,shade,rr,dot,ell,label,sprite,blit,sfx,FX,modal,closeModal,hud,setSub,setPill,dock,dockSet}=AP;

/* ---- own little synth (core only exposes fixed tones); respects the shell's mute switch ---- */
let AC=null;
function snd(f,d,type='sine',v=.05,f2=0,delay=0){if(store.get('mute',false))return;try{AC=AC||new(window.AudioContext||window.webkitAudioContext)();if(AC.state==='suspended')AC.resume();const t=AC.currentTime+delay,o=AC.createOscillator(),gn=AC.createGain();o.type=type;o.frequency.setValueAtTime(f,t);if(f2)o.frequency.exponentialRampToValueAtTime(f2,t+d);gn.gain.setValueAtTime(v,t);gn.gain.exponentialRampToValueAtTime(.0001,t+d);o.connect(gn).connect(AC.destination);o.start(t);o.stop(t+d+.03)}catch(e){}}
const S={
 tap:()=>{snd(760,.045,'triangle',.05,520);snd(1900,.02,'sine',.015)},
 pick:()=>{snd(620,.06,'triangle',.05,900);snd(1500,.03,'sine',.014)},
 drop:()=>snd(700,.06,'triangle',.035,420),
 chime:c=>{const b=[523,587,659,740,784,880,988,1047][Math.min(c,7)];[1,1.26,1.5,2].forEach((m,i)=>snd(b*m,.18,'triangle',.045,0,i*.055));snd(b*4,.3,'sine',.018,0,.22)},
 pop:()=>{snd(980,.07,'sine',.08,240);snd(160,.05,'square',.02,90)},
 nope:()=>snd(175,.1,'square',.035,120),
 warn:()=>{snd(300,.1,'square',.028,280);snd(250,.16,'square',.028,230,.12)},
 whoosh:()=>snd(280,.26,'sine',.045,1000),
 back:()=>snd(950,.2,'sine',.045,320),
 hint:()=>{snd(880,.1,'sine',.04,1320);snd(1320,.12,'sine',.03,1760,.08)}
};

/* ================= baked levels =================
   Made offline: tile positions laid out in staggered layers (every tile keeps a corner in view), then pairs of free tiles
   removed at random from the full table until it was empty. Played forwards, that order always works. The pairs were
   grouped into sets of four (two pairs per treat), often so that one tile of a set lies under another - the "which two?"
   choice. Many candidates per level, picked by how often scripted careless and careful players clear them.
   5 chars per tile: x (half-cells x2), y (half-cells x4), layer, treat (14 = jam jar: any two jars match), spare. */
const BAKE=/*BAKE*/["+##%#/####3##$#7####++#$#/+#$#3+#%#7+#&#+3#%#/3#&#33#$#73#%#+;###/;#&#3;###7;#&#",
 ")####-##&#1####5####9##%#)+#'#-+#'#1+###5+#%#9+#$#)3#$#-3#'#13#'#53#$#93#%#++$&#+#$%#7#$&#+3$&#73$$#",
 "-##(#1##$#5##&#)+###-+#'#1+#%#5+#$#9+###)3#$#-3###13#'#53#'#93#&#);#%#-;#(#1;#(#5;#%#9;#(#-C###1C#&#5C#'#+7$%#77$&#37$$#",
 ")##&#-####5##(#9##)#)+###-+#)#1+###5+#(#9+#(#)3#%#-3#%#13#)#53#(#93#&#-;#%#1;#%#5;#)#/7$$#37$'#/'$'#3'$&#+/$$#7/$&#+7$##77$$#7'$'#%/#'#=/#$#",
 "'##%#+##'#/##(#3##)#7##&#;##(#'+#(#++#$#/+#$#3+#$#7+#$#;+#%#'3#%#+3#*#73#%#;3#*#';###+;#'#7;#*#;;#)#-'$)#5'$)#-7$*#57$&#1/$&#)/$&#9/$'#)'$'#9'$##1'$###/###?/#(#",
 ")####-##'#1##%#5##$#9##(#)+#$#-+###1+###5+#$#9+#(#)3#*#-3#'#13#'#53###93###);#'#-;#%#1;#$#5;###9;#(#)C#&#9C#(#)K#)#9K#&#//$##3/$&#+7$*#77$&#+G$)#7G$)#+'$##7'$%#/?$%#3?$*#%7#)#=7#*#",
 "'####+##)#/##(#3##'#7##)#;##+#++#(#/+#+#3+#'#7+#&#/3#*#33#*#/;#*#3;###+C#&#/C#+#3C#%#7C#(#'K###+K#'#/K#+#3K###7K#%#;K#&#17$$#-/$(#5/$&#1?$%#)'$##9'$##-'$$#5'$*#1G$##-7$%#57$$#7'%'#+7#)#77#$#'7###;7#)#",
 "'##$#+####/##%#3##%#7####;##'#++#)#/+#*#3+###7+#(#/3###33###+;#*#/;#%#3;###7;#&#'C#$#+C#'#/C#*#3C#+#7C#%#;C#*#-7$)#57$'#1'$&#-/$)#5/$(#1?$)#1/$##-?$'#5?$(#)'$$#9'$##)?$+#9?$&#1+%+#-;%$#5;%+#'7#&#;7#(#",
 "'##,#+##)#/##,#3##%#7####;##1#'+###;+#&#'3###;3#'#';#)#;;#1#'C#)#+C#1#/C#1#3C###7C###;C#'#)'$##9'$'#-'$+#5'$%#-?$)#5?$##1?$,#)?$%#9?$&#1'$##)/$%#9/$'#+;%+#7;%*#++%(#7+%&#/;%&#3;%(#/+%,#3+%(#-/&+#5/&(#-7&*#57&*##7#+#?7#*#",
 "'##)#+##'#/##&#3##1#7####;##,#'+#&#;+#&#'3#(#;3#(#';#*#;;#$#'C#)#+C###/C###3C#$#7C#(#;C#$#)?$)#9?$,#)/$1#9/$(#1'$&#)'$)#9'$,#-?$##5?$##-'$##5'$##1?$$#)7$$#97$##++%%#7+%*#+;%*#7;%*#/;%$#3;%1#/+%,#3+%1#-7&%#57&'#17&$#1/&'#-/&%#5/&'##7#%#?7#$#",
 "'####+##)#7####;##%#'+#$#++#1#/+#+#3+#,#7+#,#;+#%#'3#'#+3#,#/3#&#33###73#(#;3#-#';#'#+;#$#/;#&#3;#&#7;#&#;;#$#'C#-#+C###/C#,#3C###7C###;C#-#+K#)#/K#)#3K#$#7K#$#-?$##5?$+#1?$$#1'$+#-'$%#5'$+#)7$$#97$(#1/$'#17$##)?$'#9?$)#1G$$#)'$1#9'$-#)/$1#9/$%#7?%(##7#1#?7#(#",
 "'##&#+##*#/##'#3##'#7##'#;####'+###++#,#/+#1#3+#$#7+#1#;+#,#+3#-#/3#)#33#,#73#+#/;#$#3;#%#+C#1#/C###3C###7C###'K#)#+K#$#/K###3K#'#7K###;K#+#'S#-#+S#-#/S#$#3S#&#7S#*#;S#$#/?$$#3?$%#//$)#3/$$#/O$+#3O$&#+G$&#7G$1#+'$*#7'$$#''$%#;'$,#'O$-#;O$+#'?###;?#*##?#)#??#%#",
 "'##1#+##+#/##$#3##+#7##,#;##'#'+#*#++#(#/+#.#3+###7+###;+#.#+3#-#/3#'#33#)#73#'#/;#1#3;###+C#.#/C#'#3C#%#7C###'K###+K#*#/K#,#3K#.#7K#$#;K#*#'S#(#+S###/S#$#3S#$#7S#,#;S###-G$)#5G$%#1O$$#)/$-#9/$%#-?$)#5?$-#1'$%#)'$-#9'$1#1G$+#5'$+#1/$)#)G$*#9G$$#)O$(#9O$,#17$1#'?#$#;?####?#(#??#$#",
 "'##.#+##&#/##$#3##,#7##%#;##$#'+#+#++#+#/+#)#3+#*#7+#$#;+#)#+3#&#/3###33#(#73###/;#(#3;#$#+C#.#/C###3C#$#7C#.#'K#1#+K#$#/K#*#3K#*#7K###;K#*#'S#'#+S#$#/S#,#3S###7S#(#;S#'#-C$.#5C$)#1#$'#13$%#)S$%#9S$'#)#$&#9#$%#1;$(#)K$1#9K$##)+$+#9+$&#1+$)#1K$$#1S$##1O%1#17%##'?#1#;?#+##?#,#??#,#",
 "'##,#+##$#/##(#3##)#7####;##'#'+#*#++#$#/+#&#3+#-#7+#1#;+###+3#/#/3###33#,#73#1#/;#&#3;#%#+C#-#/C#$#3C#&#7C#&#'K#'#+K#1#/K#(#3K#$#7K#(#;K###'S#.#+S#/#/S#%#3S#$#7S#(#;S#.#)O$)#9O$.#-?$##5?$%#)/$/#9/$1#-'$##5'$)#-G$##5G$$#1'$/#-/$$#5/$-#1?$.#)G$##9G$,#17$,#1O$*#+/%*#7/%)#+G%'#7G%'#'?#$#;?#-##?#*#??#%#",
 "'##%#+##/#/##.#3##*#7##$#;##1#'+###++###/+###3+###7+#1#;+#/#+3#1#/3#&#33#+#73#%#/;###3;#,#+C#'#/C#$#3C#$#7C#$#'K#$#+K###/K#$#3K###7K#$#;K#*#'S#%#+S#1#/S#$#3S###7S#/#;S#%#1/$+#1O$&#1?$/#-'$'#5'$%#)G$)#9G$,#)O$.#9O$.#1G$%#-O$*#5O$,#)'$-#9'$,#)/$&#9/$%#-?$'#5?$.#1'$*#-7$&#57$)#-;%+#5;%+#1C%-#)K%)#9K%'#'?#%#;?#-##?#)#??#-#",
 "'####+##%#/##1#3##$#7##'#;##$#'+#)#++#$#/+#$#3+#+#7+###;+#1#+3#,#/3#%#33#'#73###/;#+#3;#-#+C#.#/C#*#3C#1#7C#)#'K#*#+K###/K#+#3K###7K#1#;K#)#'S#+#+S#-#/S#-#3S###7S#&#;S#*#)+$$#9+$(#1+$%#)K$*#9K$,#1C$$#-#$%#5#$/#-3$,#53$'#1;$(#1K$(#1S$-#)S$$#9S$&#/'%.#3'%/#+/%##7/%##+O%&#7O%)#/O%(#3O%&#3?%.#'O%$#;O%.#'?#/#;?#,##?#/#??#'#",
 "'##/#+##$#/##%#3##/#7##(#;##'#'+#*#++#)#/+###3+###7+###;+#,#+3###/3#/#33#/#73#'#/;#(#3;#$#+C###/C#,#3C#'#7C#(#'K###+K#$#/K#%#3K#%#7K#'#;K#$#'S#$#+S#*#/S#%#3S#%#7S#1#;S#$#1+$*#-S$*#5S$&#1;$(#1K$%#-3$%#53$##)#$$#9#$-#)+$)#9+$&#1C$&#1#$%#)K$,#9K$-#+'%0#7'%&#/?%$#3?%,#+O%##7O%.#/'%-#3'%)#/O%)#3O%1#''%.#;'%0#-'&1#5'&-#1?&.#'?#0#;?#1##?#.#??#0#",
 "'####+##$#/##0#3##/#7##$#;##&#'+#1#++#%#/+#$#3+#$#7+#0#;+#,#+3#-#/3#%#33#$#73#$#/;#+#3;#1#+C#.#/C###3C#)#7C#.#'K#+#+K#%#/K#)#3K#%#7K#,#;K#)#'S#-#+S#+#/S#,#3S#,#7S#-#;S#%#)#$&#9#$(#1K$%#1S$+#1+$%#1C$##-3$&#53$)#)S$-#9S$&#)+$.#9+$0#)K$/#9K$1#1;$&#1#$$#//%(#3/%%#+/%&#7/%1#/?%'#3?%(#'O%&#;O%##''%$#;'%(#+O%/#7O%/#/O%##3O%0#1?&'#5/&.#-O&'#5O&##'?###;?#&##?#'#??###",
 "'##0#+##*#/##%#3####7##+#;##)#'+#.#++#&#/+#$#3+#$#7+#$#;+###+3#,#/3#&#33#.#73#.#/;#-#3;#1#+C###/C#)#3C#%#7C#*#'K#-#+K#/#/K#1#3K#0#7K#1#;K#)#'S#)#+S#/#/S#1#3S#0#7S#+#;S#$#)#$/#9#$$#1;$%#)+$,#9+$##1S$%#)K$##9K$$#1+$%#1#$%#13$%#-C$&#5C$$#)S$(#9S$+#1K$&#+'%(#7'%/#/G%(#3G%-#+O%##7O%.#'O%,#;O%&#/'%-#3'%+#/7%&#37%##''%,#;'%$#1'&&#)'&&#9'&(#1G&##'?#0#;?#*##?#%#??#*#",
 "'##/#+####/##%#3##,#7####;##.#'+#$#++#/#/+#)#3+#%#7+#.#;+#%#+3#,#/3#0#33#,#73#.#/;#1#3;#-#+C#&#/C#,#3C#1#7C#%#'K#$#+K#-#/K#-#3K#$#7K###;K#1#'S###+S#-#/S###3S#*#7S#)#;S#1#1?$+#-/$$#5/$*#)O$##9O$+#-G$0#5G$&#1O$0#1/$0#)/$/#9/$##)G$&#9G$'#1G$$#1'$)#-7$&#57$.#)'$'#9'$*#1C%+#-3%$#53%*#1+%+#)+%'#9+%/#7/&$#'?#$#;?#)##?#'#??###",
 "'##.#+##(#/##(#3##*#7##%#;##&#'+#-#++#(#/+#,#3+#)#7+#*#;+#1#+3###/3#'#33#*#73#'#/;#,#3;###+C#*#/C#)#3C###7C#+#'K#)#+K###/K###3K###7K#)#;K#,#'S#$#+S#+#/S#$#3S#,#7S#$#;S#+#/'$&#3'$$#/7$'#37$1#/G$##3G$&#+/$(#7/$.#+O$##7O$-#'O$$#;O$'#''$.#;'$0#1C%&#1+%$#1#%0#)S%$#9S%0#13%.#)+%-#9+%0#1;%%#1K%%#)K%+#9K%%#'?#-#;?#1##?#1#??#$#",
 "'##$#+####/##.#3##0#7####;##$#'+#)#++#.#/+#%#3+###7+###;+#,#+3###/3#$#33#(#73#'#/;#%#3;#1#+C#-#/C#,#3C###7C#1#'K#/#+K#(#/K#/#3K#(#7K#/#;K#0#'S#%#+S#/#/S#0#3S###7S#.#;S#0#/G$,#3G$&#/7$$#37$)#/'$'#3'$.#+'$$#7'$-#''$-#;'$&#'O$,#;O$%#+O$(#7O$+#)#%$#)K%&#9K%+#1;%1#1+%##1#%'#1K%)#)+%-#9+%&#)S%+#9S%'#13%$#'?#$#;?#+##?#)#??#1#",
 "'##(#+##,#/##$#3##$#7##-#;##(#'+#/#++#*#/+#/#3+#$#7+#$#;+#&#+3#.#/3#+#33#.#73#+#/;#1#3;#$#+C#%#/C#'#3C#$#7C#-#'K#%#+K#/#/K###3K###7K#%#;K#,#'S#(#+S#0#/S###3S###7S#/#;S#,#)+$-#9+$$#-C$'#5C$1#1K$##)#$(#9#$*#1#$$#13$.#)K$%#9K$%#1+$-#1S$##)S$%#9S$'#1;$.#'O%0#;O%0#/'%&#3'%0#/7%1#37%+#''%*#;'%&#+O%&#7O%1#+'%%#7'%%#/O%+#3O%*#'?#'#;?#,##?###??###",
 "'##-#+##%#/##-#3##1#7##%#;##-#'+#%#++#/#/+#(#3+#(#7+#%#;+#1#+3#,#/3#*#33#(#73#)#/;#.#3;#%#+C###/C#+#3C#$#7C###'K#'#+K#&#/K#%#3K#1#7K#'#;K#%#'S#(#+S#'#/S#$#3S#)#7S#1#;S#$#)S$'#9S$$#13$,#1+$%#1;$.#1K$.#1#$-#)#$&#9#$&#-C$##5C$##)+$/#9+$/#1S$)#)K$##9K$.#'O%,#;O%##+'%)#7'%&#+O%##7O%$#/G%+#3G%##''%*#;'%$#/7%,#37%*#/'%+#3'%/#'?#$#;?#+##?#*#??#$#",
 "'##%#+##&#/##+#3##(#7####;##$#'+#%#++#*#/+#)#3+#*#7+#&#;+#0#+3#.#/3#'#33###73#+#/;#1#3;#$#+C#0#/C###3C###7C#-#'K#)#+K###/K#&#3K#&#7K###;K###'S#1#+S#(#/S#*#3S#*#7S#%#;S#1#)S$.#9S$/#)#$%#9#$'#)K$-#9K$%#-+$0#5+$'#1#$%#13$##1;$1#1K$+#1C$$#1S$)#//%'#3/%$#+O%(#7O%(#/?%%#3?%$#'O%-#;O%/#/O%$#3O%)#+'%/#7'%$#-O&.#5O&+#1/&0#1?&%#'?#-#;?#$##?#.#??#/#"]/*END*/;
/* Big mode: the same recipe on a wider table (about 2.25x the tiles of the Small level, up to 144); y is stored in half-cells x2 */
const BAKE_BIG=/*BIGBAKE*/["-##&#1##(#5####9##$#=##(#A##%#-'#$#1'#$#5'#$#9'#%#='#$#A'#'#-+#'#1+#%#5+#$#9+#&#=+#%#A+###-/#%#1/###5/#%#9/#&#=/#&#A/###-3#(#13#$#53#'#93###=3#(#A3#%#-7###17#'#57###97###=7#%#A7#$#",
 "+##(#/##'#3##%#7##$#;##'#?##'#C##&#+'#$#/'#(#3'#(#7'###;'#%#?'#)#C'#%#++#)#/+#%#3+#'#7+#)#;+#)#?+#%#C+#$#+/#&#//###3/###7/#*#;/###?/###C/#(#+3#*#/3#&#33#$#73###;3#&#?3#$#C3#*#+7#$#/7###37#%#77#%#;7###?7#*#C7#%#35$$#;5$$#",
 ")##'#-##%#1##*#5##*#9##%#=##&#A##'#E##(#)'#&#-'###1'#%#5'#$#9'#$#='#%#A'###E'###)+#&#-+#)#1+#*#5+#%#9+###=+#$#A+#+#E+#$#)/#%#-/###1/###5/#+#9/#*#=/#%#A/###E/###)3#,#-3#+#A3#,#E3#+#)7#(#-7#&#A7#$#E7#%#1)$$#=)$)#))$&#E)$)#)1$,#E1$)#--$(#A-$&#5%$$#9%$&#5-$,#9-$$#-5$(#A5$'#-%$'#A%$&#",
 ")####-##$#1##$#=##-#A##$#E##(#)'###-'#$#1'#,#5'#&#9'#&#='#&#A'#%#E'#*#)+#'#-+#&#1+#&#5+#&#9+#,#=+#*#A+#(#E+#*#)/#'#-/#+#1/#%#5/#&#9/#%#=/#%#A/#(#E/#*#)3#-#-3###13#%#53#%#93#&#=3#%#A3#)#E3#,#-7###17#'#57#+#97#'#=7#(#A7#'#7)$$#/)$)#?)$'#/1$##?1$%#/5$,#?5$$#3)$+#;)$+#+5$-#C5$##7-$-#71$)#+%$$#C%$$#+)$'#C)$'#7%$##%-#)#I-###",
 "%##%#)##,#-##+#1##,#5##'#9##'#=##%#A##/#E####I##)#)'#-#-'#/#1'#(#5'#%#9'#%#='###A'#'#E'#.#1+###5+#&#9+#(#=+###5/#+#9/#%#13#$#53#-#93#,#=3#$#)7#)#-7#/#17#%#57#)#97###=7#)#A7#$#E7#&#%;#%#);###-;#$#1;###5;###9;#&#=;#%#A;#,#E;#'#I;#*#31$-#;1$$#3)$*#;)$&#79$+#'%$&#G%$$#'9$.#G9$-#7-$/#/5$'#3%$'#;%$&#7%$(#3-$&#;-$$#+%$(#C%$.#/)$+#?)$*#35$$#;5$&#+9$'#C9$'#-1#.#A1#*#",
 "%##)#)##&#-##*#1##$#5##$#9##-#=##&#A####E##$#I##+#)'#$#-'#.#1'#%#5'#'#9'###='#,#A'#&#E'###-+#)#1+#%#5+#$#9+#'#=+#+#A+#0#1/#(#5/#$#9/#*#=/#'#13#&#53###93#'#=3#%#-7#,#17#'#57#%#97#.#=7#.#A7#(#);#,#-;#2#1;#/#5;#$#9;#$#=;#&#A;#/#E;#0#%?#/#)?#*#-?#'#1?#%#5?#(#9?###=?#2#A?#0#E?#-#I?#,#55$%#95$-#11$)#=1$'#)=$)#E=$.#5=$(#9=$%#-=$2#A=$0#-%$*#A%$&#19$/#=9$&#1)$2#=)$+#5%$##9%$##)%$-#E%$&#7%%##C%%'#-1#%#A1#+#",
 ")##+#-##*#1##,#5##-#9##*#=##.#A##,#E##+#)'#/#-'#'#1'#0#5'#'#9'#$#='#*#A'###E'#(#)+#-#-+#+#1+#'#5+#0#9+#$#=+#'#A+#0#E+#$#)/#)#-/#&#1/#+#5/#/#9/#(#=/#*#A/#)#E/###)3#%#-3#$#13#)#53#*#93#0#=3#%#A3#/#E3#$#)7###-7#(#17#.#57#&#97#)#=7#&#A7#-#E7#+#);#)#-;#%#A;#(#E;#'#)?###-?#'#A?#/#E?#+#3'$)#;'$)#//$+#?/$.#3+$,#;+$'#33$(#;3$##+?$$#C?$$#+#$*#C#$##+'$(#C'$%#37$&#;7$&#3#$,#;#$.#+3$&#C3$&#++$(#C+$%#+7$##C7$-#7/$*#95%##1-%+#=-%'#)5%*#E5%$#5%%)#9%%%#-1%%#A1%&#%1#%#I1#(#",
 "7##'#3'###7'#'#;'#*#/+#+#3+#%#7+#$#;+###?+#%#+/#$#//#+#3/#.#7/#0#;/#(#?/#+#C/###'3#+#+3#/#/3#)#33#%#73#*#;3###?3#'#C3#(#G3#0#'7#'#+7#*#/7#*#37#,#77#,#;7###?7#&#C7#(#G7#%#';#*#+;#0#/;#%#3;#(#7;#(#;;#%#?;#)#C;#0#G;#&#+?#)#/?#-#3?#(#7?#+#;?#)#??#+#C?###/C#.#3C#-#7C#&#;C#)#?C#+#3G#&#7G#*#;G#$#7K###-5$/#A5$'#)1$&#E1$)#)=$/#E=$'#15$,#=5$&#5=$(#9=$*#5I$&#9I$*#5)$'#9)$##-=$+#A=$/#51$.#91$%#1)$.#=)$%#=E$&#--$$#A-$'#1-$)#=-$$#19$)#=9$,#)9$-#E9$$#1=$-#==$$##9#$#K9#(#",
 "'####+##1#/##)#3##'#7##)#;##)#?##(#C##&#G##.#''#$#+'#4#/'#'#3'#)#7'#)#;'#%#?'#(#C'#,#G'#.#'+#0#++#5#/+#(#3+#%#7+#$#;+#-#?+#(#C+#%#G+#*#'/#(#+/#%#//#(#3/#-#7/#-#;/#'#?/#&#C/#%#G/#&#'3#&#+3#'#/3#+#33#)#73#.#;3#.#?3#)#C3#)#G3#'#'7#/#+7#(#/7#&#37#1#77#2#;7#+#?7#+#C7#%#G7#1#';#4#+;###/;#,#3;#&#7;#&#;;#-#?;#+#C;#(#G;###'?#$#+?#'#/?#4#3?#2#7?#'#;?#'#??#4#C?#,#G?#5#7-$$#79$2#+5$*#C5$&#'-$0#G-$*#+=$##C=$$#3-$0#;-$0#/5$2#?5$5#7%$%#/-$/#?-$##'9$/#G9$##3%$/#;%$%#+)$5#39$$#;9$##'%$$#G%$*#/=$,#?=$$##1###K1#1#",
 "'##(#+##1#/##&#3####;####?####C##$#G##5#''#&#+'#)#/'#5#3'#0#7'#*#;'###?'#(#C'#6#G'#*#'+#4#++#5#/+#$#3+#$#7+#(#;+###?+#'#C+#1#G+#+#'/#%#+/#%#//#%#3/#(#7/#&#;/#&#?/#(#C/#7#G/#)#'3#7#+3#%#/3#3#33#'#73#)#;3#'#?3#,#C3#-#G3#.#'7#4#+7#(#/7#7#37#3#77#'#;7#'#?7#1#C7#)#G7#2#';###+;#2#/;#&#3;#)#7;#$#;;#)#?;#*#C;#$#G;#2#+?#-#/?#6#3?#1#7?#7#;?#'#??#&#C?#,#-5$(#A5$$#-9$3#A9$*#-)$5#A)$6#51$)#91$%#)=$'#E=$2#-1$3#A1$-#1%$&#=%$0#19$%#=9$'#11$,#=1$,#)9$4#E9$+#-%$$#A%$##5)$0#9)$##)%$.#E%$$#1-$0#=-$-#)1$%#E1$.#5=$&#9=$(#)-$.#E-$+#1=$)#==$6#;1%4##1#+#K1#%#",
 ")##6#-##/#1##)#5##/#9##5#=##$#A##(#E##&#)'#'#-'#$#1'#%#5'#8#9'#8#='#)#A'#&#E'#&#-+#(#1+#7#5+#*#9+#)#=+#1#A+#0#-/#2#1/###5/#/#9/#5#=/#7#A/#.#13#-#53#3#93#&#=3#(#57#%#97#7#5;#%#9;#)#1?#2#5?#%#9?###=?#4#-C#*#1C#2#5C#)#9C#)#=C#%#AC#6#-G#'#1G#+#5G#(#9G#%#=G#2#AG#0#)K#1#-K#%#1K#5#5K#8#9K#/#=K###AK#6#EK#4#)O#+#-O#$#1O#&#5O#*#9O#(#=O#*#AO#(#EO###+I$'#CI$&#/-$.#?-$1#7M$3#/)$4#?)$0#7A$'#79$7#+M$$#CM$'#39$$#;9$.#/1$-#?1$.#7E$-#/%$$#?%$1#3-$##;-$(#7%$8#3%$)#;%$&#7=$'#71$##3I$+#;I$9#3A$%#;A$0#+E$6#CE$9#+%$'#C%$9#/A$(#?A$4#7I$'#/M$-#?M$3#35$3#;5$##/E$9#?E$$#7)$&#7-$+#19#)#=9#5#-9#$#A9###",
 ")##3#-##3#1##1#5##(#9##(#=##,#A##%#E##.#)'#6#-'#%#1'#+#5'#(#9'#'#='#'#A'#,#E'#$#-+#'#1+#$#5+#$#9+#&#=+#)#A+#/#-/#3#1/#)#5/#$#9/#1#=/#*#A/#-#13#$#53#7#93#+#=3#&#57#5#97#&#5;#(#9;#*#1?#5#5?#$#9?#5#=?#'#-C#)#1C#2#5C#(#9C#0#=C#2#AC#-#-G#,#1G#'#5G#&#9G#(#=G#)#AG#%#)K#.#-K#,#1K#(#5K#1#9K#+#=K#2#AK#)#EK#*#)O#%#-O#7#1O#5#5O#1#9O#7#=O#*#AO#+#EO#*#7%$(#79$2#7E$+#7-$&#/I$0#?I$-#75$7#+E$)#CE$.#31$$#;1$*#+%$+#C%$%#3%$'#;%$%#/E$##?E$&#7A$0#/%$*#?%$'#3)$##;)$)#3A$0#;A$/#3I$'#;I$##7=$*#+M$##CM$+#3-$)#;-$/#/A$##?A$-#/1$%#?1$##7I$$#35$6#;5$##3M$##;M$&#+)$6#C)$/#+-$3#C-$+#19#&#=9#.#-9#6#A9#%#",
 ")##7#-##3#1##8#5##&#9####=####A##9#E##3#)'#'#-'#%#1'#+#5'#'#9'#2#='#+#A'#'#E'#,#-+#*#1+#/#5+#/#9+#2#=+###A+#0#-/#,#1/#8#5/#+#9/#)#=/#&#A/#)#13#8#53#'#93#&#=3#(#57#.#97#+#5;###9;#%#1?#*#5?#&#9?#(#=?#0#-C#7#1C#&#5C#%#9C###=C#(#AC#/#-G#)#1G#&#5G#1#9G#%#=G#$#AG#*#)K#+#-K#,#1K#.#5K#*#9K#%#=K#(#AK#&#EK#-#)O#+#-O#+#1O#,#5O###9O#.#=O#.#AO#+#EO#'#)%$4#E%$,#-M$%#AM$$#-E$7#AE$*#1)$/#=)$##5A$9#9A$0#)M$(#EM$-#1I$(#=I$(#59$)#99$6#5-$%#9-$)#1A$,#=A$)#5I$2#9I$&#-)$*#A)$0#11$8#=1$(#5%$'#9%$2#3'%$#;'%##+K%%#CK%'#3/%4#;/%6#+'%4#C'%3#3G%1#;G%-#7+%6#3C%-#;C%1#7;%*#3K%$#;K%$#3?%9#;?%)#7#%)#/+%,#?+%'#+O%7#CO%$#77%6#3A&4#;A&*#+M&,#CM&$#19#$#=9#1#-9#3#A9#9#",
 "'##'#+##-#/##'#3##$#7##)#;##+#?##+#C##*#G##0#''#4#+'#)#/'#1#3'#*#7'#1#;'#+#?'#(#C'#,#G'###++#(#/+#-#3+#*#7+#+#;+#)#?+#6#C+#,#//#4#3/#*#7/#&#;/#)#?/#$#/3#+#33#*#73#-#;3#8#?3#1#37#)#77#1#;7#&#3;#'#7;#2#;;#.#/?#*#3?###7?#$#;?#,#??#7#/C#&#3C#4#7C#8#;C#5#?C#%#+G#9#/G#)#3G#%#7G#2#;G#6#?G#&#CG#$#'K#*#+K#3#/K#,#3K#'#7K###;K#2#?K#&#CK#,#GK#9#'O#*#+O#8#/O#'#3O#9#7O#)#;O#)#?O#$#CO#%#GO#(#1M$'#=M$%#5A$(#9A$,#1A$5#=A$5#5%$(#9%$$#-E$3#AE$%#5M$9#9M$##15$+#=5$7#-I$&#AI$0#-%$,#A%$,#1-$-#=-$6#19$##=9$.#1%$2#=%$(#-1$4#A1$##11$.#=1$6#-A$&#AA$+#)%$3#E%$0#1I$%#=I$(#5-$%#9-$0#-)$##A)$&#59$'#99$$#1=$##==$7#)I$3#EI$7#)M$%#EM$+#79%$#7A%(#/9#.#?9#5#+9#'#C9#8#",
 "'##.#+##$#/##(#3##&#7##,#;##*#?##$#C##0#G##%#''#)#+'#$#/'#8#3'#6#7'#,#;'#$#?'#8#C'#-#G'#1#++#.#/+#-#3+#(#7+#(#;+#'#?+#)#C+#2#//#%#3/#.#7/#&#;/#*#?/#7#/3#)#33#6#73#*#;3#(#?3#6#37#0#77#7#;7#0#3;#7#7;#(#;;#6#/?#,#3?#'#7?#'#;?#&#??#&#/C#9#3C#-#7C#0#;C#(#?C#.#+G#1#/G#(#3G#'#7G#&#;G#(#?G#&#CG#%#'K#8#+K#-#/K#*#3K#&#7K#)#;K#1#?K#%#CK#%#GK#)#'O#,#+O#&#/O#)#3O#%#7O#4#;O#-#?O#+#CO#,#GO#'#1I$1#=I$$#5)$-#9)$,#1A$,#=A$$#1E$'#=E$2#-M$3#AM$##-%$+#A%$8#))$##E)$##5M$4#9M$/#)I$/#EI$2#-A$$#AA$-#)%$%#E%$+#--$##A-$'#5E$'#9E$)#15$.#=5$+#55$4#95$4#11$9#=1$7#5=$.#9=$.#-1$##A1$*#19$3#=9$##-I$+#AI$%#1=$*#==$$#1%$)#=%$9#+%%+#C%%9#/1%##?1%*#7=%+#7M%/#;E%2#35%,#;5%+#/A%##?A%3#7)%*#/9#3#?9#-#+9#/#C9#.#",
 "'##4#+##&#/##-#3##(#7##2#;####?##5#C##+#G##)#''#/#+'###/'#)#3'#*#7'#*#;'#-#?'#4#C'#%#G'#8#++#8#/+#*#3+#,#7+#(#;+#'#?+#*#C+#3#//#)#3/#6#7/#$#;/#$#?/###/3#(#33#5#73#%#;3#(#?3#&#37###77#-#;7#)#3;#%#7;#+#;;#(#/?#)#3?#+#7?#.#;?#$#??#5#/C#2#3C#*#7C#,#;C#+#?C#%#+G#3#/G#&#3G#%#7G#,#;G#(#?G#'#CG#7#'K#&#+K#'#/K#$#3K#,#7K#,#;K#$#?K###CK#'#GK#*#'O#-#+O#$#/O###3O#-#7O#-#;O###?O#'#CO#(#GO#'#1M$##=M$6#15$/#=5$&#5=$-#9=$%#55$.#95$7#5-$(#9-$1#--$,#A-$*#5E$,#9E$%#1=$7#==$5#1-$$#=-$$#)%$/#E%$+#))$6#E)$3#-A$1#AA$*#5%$'#9%$2#11$6#=1$/#1%$+#=%$&#-I$&#AI$7#-)$8#A)$4#-M$1#AM$)#5M$+#9M$.#)M$-#EM$4#19$%#=9$&#7%%'#7E%)#+)%)#7-%1#3=%+#;=%.#/9#8#?9#2#+9#3#C9#,#",
 "'##)#+##'#/##6#3##+#7##%#;##5#?##'#C##1#G##*#''#'#+'#0#/'#0#3'#3#7'#8#;'#6#?'#,#C'#'#G'#$#++#1#/+#2#3+#,#7+#.#;+#6#?+#,#C+#,#//#.#3/#3#7/#(#;/#3#?/#.#/3#'#33#,#73#-#;3#-#?3#(#37#)#77#0#;7###3;#(#7;#)#;;#+#/?#)#3?#8#7?#6#;?#(#??#$#/C#,#3C#)#7C#)#;C#+#?C#'#+G#-#/G#,#3G#(#7G#&#;G#+#?G#2#CG#1#'K#%#+K#'#/K#7#3K#8#7K#0#;K#7#?K#8#CK#(#GK#&#'O#5#+O#%#/O#'#3O###7O#(#;O#(#?O###CO#)#GO###59$+#99$&#11$2#=1$-#5-$$#9-$*#1M$7#=M$+#1=$*#==$/#1E$%#=E$$#))$4#E)$##-1$%#A1$.#-%$&#A%$4#--$%#A-$+#)I$4#EI$/#1%$)#=%$5#-A$,#AA$*#-I$&#AI$4#-E$&#AE$1#5E$2#9E$&#)%$$#E%$$#1)$/#=)$*#-M$%#AM$+#15$%#=5$##5M$3#9M$7#5%$5#9%$*#19$*#=9$##7E%/#/E%*#/9###?9#$#+9#$#C9#&#",
 ")##2#-##$#1####5##&#9##&#=##$#A##,#E##6#)'#/#-'#'#1'#8#5'#&#9'#%#='#6#A'#/#E'#.#-+#%#1+#)#5+###9+#(#=+###A+#9#-/#-#1/#(#5/#)#9/#%#=/#0#A/#1#13#-#53#&#93#$#=3###57#,#97#&#5;#(#9;#&#1?#9#5?###9?#0#=?#+#-C#$#1C#9#5C#7#9C#$#=C#9#AC#7#-G#+#1G#0#5G#3#9G#5#=G#1#AG#+#)K#%#-K#(#1K#(#5K#)#9K#,#=K#+#AK#0#EK#'#)O#2#-O#5#1O#.#5O#(#9O#)#=O#8#AO#1#EO#-#3%$8#;%$)#/-$%#?-$1#75$*#+M$2#CM$'#7M$3#+E$,#CE$$#3-$(#;-$##/1$(#?1$&#7I$3#3=$)#;=$2#+-$-#C-$3#7E$5#7%$%#/I$+#?I$+#79$,#/)$*#?)$##/E$*#?E$+#/%$'#?%$/#/A$'#?A$*#7A$%#39$6#;9$/#3A$8#;A$.#7-$5#71$&#7)$+#3M$.#;M$,#+%$'#C%$,#/'%'#?'%6#7'%%#/G%*#?G%'#//%$#?/%##7C%)#77%*#7/%*#3?%)#;?%$#19#,#=9#7#-9#7#A9#*#",
 ")##*#-##*#1##,#5##%#9##5#=##3#A##,#E##$#)'#)#-'#&#1'#4#5'#1#9'#%#='#,#A'#&#E'#+#-+#+#1+#1#5+#$#9+#4#=+#,#A+###-/###1/#4#5/#4#9/#$#=/#1#A/#(#13#*#53###93#+#=3#$#57#&#97#'#5;#$#9;#%#1?#7#5?#+#9?#%#=?#(#-C#3#1C#&#5C#'#9C#,#=C#9#AC#6#-G#*#1G#*#5G#,#9G#$#=G#'#AG#&#)K#0#-K#+#1K#&#5K###9K#)#=K#1#AK#5#EK#0#)O#'#-O#8#1O#+#5O#5#9O#3#=O#%#AO#)#EO#6#-%$&#A%$)#5-$##9-$-#5E$(#9E$$#11$##=1$&#1E$)#=E$9#55$/#95$+#1)$%#=)$%#5%$-#9%$5#-M$8#AM$*#1M$(#=M$%#5M$'#9M$)#--$##A-$##)%$-#E%$$#5=$2#9=$7#)M$'#EM$0#7+%-#7;%7#3G%2#;G%8#7/%'#3'%7#;'%'#7#%8#33%0#;3%9#+K%6#CK%6#//%*#?/%(#7?%2#3K%/#;K%,#7C%,#/+%(#?+%9#+'%*#C'%)#+#%)#C#%+#7O%3#77%/#19#(#=9#(#-9#/#A9#2#",
 ")##4#-##,#1##-#5####9##5#=##*#A##2#E##)#)'#&#-'#*#1'###5'#5#9'#5#='#+#A'#8#E'#5#-+#$#1+#$#5+#9#9+#1#=+#8#A+#(#-/#&#1/#'#5/#$#9/#9#=/#(#A/#7#13#-#53#7#93#(#=3#,#57#2#97#'#5;#4#9;#-#1?#$#5?#8#9?#'#=?#3#-C###1C#+#5C#9#9C#+#=C#%#AC#&#-G###1G#(#5G#8#9G#%#=G#0#AG#)#)K#0#-K#%#1K#9#5K#$#9K#$#=K#$#AK#7#EK#,#)O#.#-O#%#1O#0#5O#%#9O#$#=O#0#AO#1#EO#,#7A$'#3I$##;I$,#+E$&#CE$)#35$.#;5$(#3)$(#;)$1#/E$+#?E$.#7=$&#/A$'#?A$'#7I$4#31$*#;1$,#+I$##CI$)#+)$,#C)$(#3M$*#;M$(#3-$/#;-$,#/)$4#?)$1#3%$##;%$*#+M$%#CM$)#75$##+-$7#C-$2#/M$3#?M$)#3A$*#;A$+#7)$-#39$'#;9$*#7E$3#/1$.#?1$%#37%'#;7%/#+G%3#CG%+#7G%&#++%*#C+%/#3+%/#;+%)#3K%)#;K%+#7?%&#19#%#=9#&#-9#+#A9#2#",
 "'##-#+##*#/##%#3##%#7##$#;##/#?##6#C##7#G##'#''#)#+'#1#/'#*#3'#%#7'#,#;'#-#?'#1#C'#(#G'#%#++#'#/+#4#3+#*#7+#*#;+#+#?+###C+#4#//#9#3/#,#7/#*#;/###?/#&#/3#&#33#6#73#5#;3#8#?3#2#37#1#77#/#;7#2#3;#,#7;#9#;;#-#/?#3#3?#1#7?#,#;?#(#??#$#/C###3C#+#7C#$#;C###?C#-#+G#(#/G#$#3G#,#7G#2#;G#)#?G#+#CG#)#'K###+K#)#/K#,#3K#4#7K#%#;K#9#?K#7#CK#$#GK#5#'O###+O#*#/O#.#3O#$#7O#.#;O#)#?O#*#CO#)#GO#,#7%$$#3I$4#;I$8#+M$)#CM$$#'M$,#GM$&#31$7#;1$&#75$/#7M$/#3A$%#;A$(#3)$%#;)$+#/M$'#?M$7#/-$9#?-$'#+)$3#C)$(#/A$3#?A$(#'%$+#G%$'#/%$%#?%$6#7-$*#7=$5#7E$2#39$'#;9$##)O%(#EO%&#)K%'#EK%5#1K%.#=K%8#)'%'#E'%(#1C%+#=C%##1'%&#='%+#1?%+#=?%8#1+%&#=+%&#/9#)#?9#6#+9#3#C9#.#",
 "'##6#+##/#/##)#3##'#7##+#;####?##1#C####G##%#''#'#+'#'#/'#)#3'#.#7'###;'#1#?'#,#C'#&#G'#(#++#)#/+#4#3+#+#7+#)#;+###?+#'#C+#%#//#)#3/#3#7/#7#;/#7#?/###/3#-#33#)#73#9#;3#5#?3###37#0#77#$#;7#'#3;#/#7;#*#;;#0#/?#1#3?#/#7?#%#;?#2#??#0#/C#5#3C#9#7C#2#;C#)#?C#/#+G###/G#9#3G#+#7G#3#;G#'#?G#2#CG#%#'K#&#+K#'#/K#+#3K#%#7K#9#;K#4#?K#'#CK#&#GK#+#'O#(#+O#+#/O#*#3O#2#7O#*#;O###?O#1#CO#(#GO#5#1=$&#==$0#1-$&#=-$7#1E$(#=E$%#1%$,#=%$,#-E$5#AE$,#5E$(#9E$3#19$$#=9$&#))$)#E)$(#1M$*#=M$%#1)$.#=)$*#-M$,#AM$(#)%$6#E%$$#)I$,#EI$-#5M$$#9M$*#5=$%#9=$$#-I$+#AI$&#-%$&#A%$,#5)$6#9)$.#-A$+#AA$(#-1$-#A1$*#55$$#95$6#--$4#A-$.#1'%-#='%,#)'%7#E'%$#/9#*#?9#3#+9#$#C9#4#",
 ")##-#-##&#1##8#5##&#9##(#=##2#A##,#E##%#)'#1#-'#&#1'#5#5'#,#9'#,#='#7#A'#0#E'#4#-+#6#1+#.#5+#-#9+#,#=+#$#A+#&#-/#+#1/#-#5/#'#9/#+#=/#(#A/###13#*#53#%#93#$#=3#1#57#7#97#(#5;#6#9;#&#1?#(#5?#/#9?###=?###-C#2#1C#(#5C#5#9C#8#=C#(#AC#6#-G###1G#)#5G#7#9G#-#=G#%#AG#6#)K###-K#5#1K#7#5K#(#9K#$#=K#9#AK#,#EK#*#)O#4#-O#.#1O#(#5O#,#9O#$#=O#&#AO#*#EO#9#7M$)#39$0#;9$4#/A$##?A$)#3M$/#;M$+#7)$)#35$+#;5$1#/E$2#?E$*#7E$+#7=$&#7%$,#/M$)#?M$*#3-$0#;-$1#3E$'#;E$%#/)$8#?)$$#/1$'#?1$*#7I$$#31$*#;1$'#7A$##+-$+#C-$$#+E$%#CE$/#3)$.#;)$,#75$$#+%$)#C%$4#+)$'#C)$0#/I$)#?I$9#3=$&#;=$##33%'#;3%'#/K%)#7G%8#3+%*#;+%+#3;%/#;;%+#7'%9#+'%'#C'%%#7?%2#19#5#=9#.#-9#%#A9#%#",
 "'##*#+##)#/##,#3##%#7##3#;##'#?##(#C####G##.#''#&#+'#8#/'#6#3'#$#7'#,#;'#/#?'#)#C'#5#G'###++#&#/+#1#3+#)#7+###;+#+#?+#6#C+#4#//#'#3/#/#7/#,#;/#'#?/#3#/3#'#33#+#73#$#;3#1#?3#4#37#1#77###;7#,#3;#5#7;#+#;;#,#/?#1#3?#(#7?#*#;?#2#??#%#/C#,#3C#4#7C#%#;C#2#?C#*#+G#$#/G#(#3G###7G###;G#2#?G#$#CG#&#'K#7#+K#/#/K#(#3K#.#7K#0#;K#5#?K#9#CK#&#GK#*#'O#.#+O#(#/O#%#3O#&#7O#0#;O#(#?O#(#CO#5#GO#9#5A$4#9A$*#--$'#A-$3#-1$##A1$8#1)$6#=)$/#-M$%#AM$9#5)$7#9)$,#1I$+#=I$)#1E$*#=E$*#51$2#91$'#5I$.#9I$0#11$%#=1$$#1A$,#=A$&#-%$8#A%$8#59$+#99$+#-A$$#AA$%#))$&#E)$##-)$'#A)$)#)M$7#EM$'#)I$7#EI$+#19$)#=9$$#1M$9#=M$)#1=$*#==$3#7A%%#71%+#/M%0#?M%)#/9#(#?9#$#+9#&#C9#6#",
 "'##'#+##(#/##(#3##%#7##(#;##%#?##%#C##6#G##9#''#+#+'#(#/'#.#3'#&#7'#$#;'#)#?'#6#C'#'#G'#-#++#*#/+#'#3+#+#7+#&#;+#%#?+#4#C+###//###3/#*#7/#8#;/###?/#,#/3#,#33###73#2#;3#'#?3#$#37#(#77#&#;7#%#3;#0#7;#,#;;#+#/?#*#3?#0#7?#*#;?#*#??#.#/C#+#3C#1#7C#1#;C#'#?C#,#+G#-#/G#)#3G#'#7G#8#;G#$#?G#,#CG#&#'K#(#+K#.#/K#9#3K#)#7K#,#;K#6#?K#6#CK#&#GK###'O#*#+O#.#/O#&#3O#+#7O#)#;O#%#?O#+#CO#7#GO#+#-%$(#A%$2#5M$3#9M$$#5=$-#9=$9#-M$'#AM$3#55$$#95$2#)%$)#E%$9#19$0#=9$7#1%$&#=%$$#-E$)#AE$%#-I$-#AI$##15$0#=5$%#)M$*#EM$2#1=$/#==$*#5-$8#9-$4#--$/#A-$4#1-$##=-$##-)$/#A)$)#-A$8#AA$1#-1$4#A1$,#5E$1#9E$$#/;%3#?;%7#+/%/#C/%$#+C%)#CC%&#/7%(#?7%'#/9#3#?9#+#+9#7#C9#,#",
 "'##7#+##+#/##(#3##&#7##'#;##2#?##$#C##)#G####''#/#+'#.#/'#+#3'#(#7'#%#;'#(#?'#/#C'#%#G'#-#++#5#/+#-#3+#'#7+#,#;+#(#?+#,#C+###//#)#3/#.#7/#0#;/#9#?/#-#/3###33#%#73#5#;3#3#?3#3#37#,#77###;7#.#3;#.#7;#+#;;#.#/?#'#3?#4#7?#,#;?#$#??#9#/C###3C#$#7C#0#;C#,#?C#6#+G#+#/G#1#3G#0#7G#0#;G#&#?G#5#CG#.#'K#+#+K#*#/K###3K#(#7K###;K#9#?K#5#CK#%#GK#7#'O#-#+O#(#/O#1#3O#(#7O#$#;O#.#?O#6#CO#)#GO#/#--$$#A-$$#-E$,#AE$*#1E$4#=E$&#-)$0#A)$2#5=$4#9=$/#1A$'#=A$+#1%$)#=%$/#)%$*#E%$*#1I$1#=I$2#1)$-#=)$,#11$3#=1$%#5E$/#9E$6#15$'#=5$0#1=$%#==$4#19$0#=9$*#5-$$#9-$&#-M$(#AM$.#5M$,#9M$)#5%$/#9%$'#-1$-#A1$'#)I$+#EI$7#55$&#95$3#))$/#E)$##)M$7#EM$)#1M$6#=M$9#/M%*#?M%&#75%&#7M%&#7=%+#7-%$#/1%%#?1%%#3E%1#;E%*#3%%)#;%%2#+)%0#C)%-#/9#'#?9#*#+9#)#C9#-#"]/*BIGEND*/;
const dec=c=>{let v=c.charCodeAt(0)-35;if(v>57)v--;return v};
function decode(s,yd){const T=[];for(let i=0;i+4<s.length;i+=5)T.push({x:dec(s[i])/2,y:dec(s[i+1])/(yd||4),z:dec(s[i+2]),k:dec(s[i+3])});return T}
function rng(seed){let a=seed>>>0;return()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
const EPS=1e-6,JAM=14;
/* neighbours: cov = tiles this one sits on; Rt = tiles touching its right side (it is their left neighbour); Lt = left side */
function prep(T){const n=T.length,G={n,cov:[],Rt:[],Lt:[]};
 for(let i=0;i<n;i++){G.cov.push([]);G.Rt.push([]);G.Lt.push([])}
 for(let i=0;i<n;i++)for(let j=0;j<n;j++){if(i===j)continue;const a=T[i],b=T[j];
  if(a.z>b.z&&Math.abs(a.x-b.x)<2-EPS&&Math.abs(a.y-b.y)<2-EPS)G.cov[i].push(j);
  if(a.z===b.z&&Math.abs(a.y-b.y)<2-EPS){if(Math.abs(b.x-a.x-2)<EPS)G.Rt[i].push(j);if(Math.abs(a.x-b.x-2)<EPS)G.Lt[i].push(j)}}
 return G}
/* level number -> tiles with that level's treats and mirroring (arcade passes its own random seed) */
function levelData(L,seed,big){const B=big&&BAKE_BIG.length?BAKE_BIG:BAKE,n=B.length,W=B===BAKE?14:20;let base=L,mir=false;
 if(L>n){base=n-9+((L-n-1)%10);mir=Math.floor((L-n-1)/10)%2===0}
 const R=rng(seed||L*7349+11);if(seed)mir=R()<.5;
 const T=decode(B[Math.max(1,Math.min(n,base))-1],B===BAKE?4:2);
 /* the first two levels use the four plainest treats; later levels a seeded pick of all fourteen (Big: all twenty-two) */
 let perm=[0,1,2,3,4,5,6,7,8,9,10,11,12,13];if(B!==BAKE)perm.push(15,16,17,18,19,20,21,22);
 if(L>2||seed){for(let i=perm.length-1;i>0;i--){const j=Math.floor(R()*(i+1));[perm[i],perm[j]]=[perm[j],perm[i]]}}
 let jv=0;for(const t of T){if(t.k===JAM)t.v=jv++%4;else{t.k=perm[t.k<JAM?t.k:t.k-1];t.v=0}if(mir)t.x=W-t.x}
 return T}

/* ================= rules on plain arrays (also used by the headless tests) =================
   A state: G neighbours, k[] treats, alive[], cc[] (live tiles on top), lc[]/rc[] (live side neighbours), left. */
function stateFrom(G,ks,alive){const n=G.n,S={G,k:ks.slice(),alive:alive.map(a=>a?1:0),cc:new Array(n).fill(0),lc:new Array(n).fill(0),rc:new Array(n).fill(0),left:0};
 for(let i=0;i<n;i++)if(S.alive[i]){S.left++;for(const j of G.cov[i])S.cc[j]++;for(const j of G.Rt[i])S.lc[j]++;for(const j of G.Lt[i])S.rc[j]++}
 return S}
const sIsFree=(S,i)=>S.alive[i]&&!S.cc[i]&&(!S.lc[i]||!S.rc[i]);
function sFree(S){const f=[];for(let i=0;i<S.G.n;i++)if(sIsFree(S,i))f.push(i);return f}
function sRem(S,i){const G=S.G;S.alive[i]=0;S.left--;for(const j of G.cov[i])S.cc[j]--;for(const j of G.Rt[i])S.lc[j]--;for(const j of G.Lt[i])S.rc[j]--}
function sUnrem(S,i){const G=S.G;S.alive[i]=1;S.left++;for(const j of G.cov[i])S.cc[j]++;for(const j of G.Rt[i])S.lc[j]++;for(const j of G.Lt[i])S.rc[j]++}
function sPairs(S,f){const by=new Map();for(const i of f||sFree(S)){const k=S.k[i];if(!by.has(k))by.set(k,[]);by.get(k).push(i)}
 const out=[];for(const[,a]of by)for(let p=0;p<a.length;p++)for(let q=p+1;q<a.length;q++)out.push([a[p],a[q]]);return out}
/* a treat whose every remaining copy is free (two or four of them) can be cleared without regret */
function safeMove(S,f){const by=new Map();for(const i of f){const k=S.k[i];if(!by.has(k))by.set(k,[]);by.get(k).push(i)}
 for(const[k,a]of by){if(a.length<2)continue;let tot=0;for(let i=0;i<S.G.n;i++)if(S.alive[i]&&S.k[i]===k)tot++;if(tot===a.length&&(tot===2||tot===4))return[a[0],a[1]]}return null}
/* depth-first search over pair moves with a memo of dead positions. ok: a way through; cut: gave up (budget) */
function solve(S,budget){const dead=new Set(),n=S.G.n;let nodes=0;
 const key=()=>{let s='';for(let i=0;i<n;i+=30){let v=0;for(let b=0;b<30&&i+b<n;b++)v=v*2+S.alive[i+b];s+=v.toString(36)+','}return s};
 const gain=([a,b])=>{const G=S.G;return G.cov[a].length+G.cov[b].length+G.Rt[a].length+G.Lt[a].length+G.Rt[b].length+G.Lt[b].length};
 function rec(){if(!S.left)return true;if(++nodes>budget)return false;const k=key();if(dead.has(k))return false;
  const f=sFree(S),sm=safeMove(S,f),mv=sm?[sm]:sPairs(S,f);if(!sm)mv.sort((A,B)=>gain(B)-gain(A));
  for(const[a,b]of mv){sRem(S,a);sRem(S,b);const ok=rec();sUnrem(S,b);sUnrem(S,a);if(ok)return true;if(nodes>budget)return false}
  dead.add(k);return false}
 const ok=rec();return{ok,cut:!ok&&nodes>budget,nodes}}
/* does tile a sit (directly or through others) on tile b? */
function above(S,a,b,seen){seen=seen||new Set();for(const j of S.G.cov[a]){if(!S.alive[j]||seen.has(j))continue;if(j===b)return true;seen.add(j);if(above(S,j,b,seen))return true}return false}
/* the last two copies side by side, each with a live neighbour on its outer side */
function rowLock(S,c,d,T){if(T[c].z!==T[d].z||Math.abs(T[c].y-T[d].y)>EPS)return false;if(T[c].x>T[d].x){const t=c;c=d;d=t}
 if(Math.abs(T[d].x-T[c].x-2)>EPS)return false;return S.lc[c]>0&&S.rc[d]>0}
/* how a careful player rates clearing pair a,b: what it frees, and whether it strands the other two of the set */
function ratePair(S,a,b,T){const k=S.k[a],al=[];for(let i=0;i<S.G.n;i++)if(S.alive[i]&&S.k[i]===k)al.push(i);
 const before=sFree(S).length;let s=0;sRem(S,a);sRem(S,b);const rest=al.filter(i=>i!==a&&i!==b);
 if(!rest.length)s+=30;
 else if(rest.length===2){if(above(S,rest[0],rest[1])||above(S,rest[1],rest[0]))s-=400;else if(rowLock(S,rest[0],rest[1],T))s-=150;else if(sIsFree(S,rest[0])&&sIsFree(S,rest[1]))s+=25}
 const f=sFree(S);s+=4*(f.length-before+2)+2*sPairs(S,f).length;sUnrem(S,b);sUnrem(S,a);
 for(const i of[a,b])for(const j of S.G.cov[i])if(S.alive[j]&&S.k[j]===k&&j!==a&&j!==b)s+=6;
 return s}

/* ================= icons: fourteen café treats, each its own colour and silhouette ================= */
const OUT='#3b2416';
function stroke(g,w=1.7){g.lineWidth=w;g.strokeStyle=OUT;g.lineJoin=g.lineCap='round';g.stroke()}
function shine(g,x,y,rx,ry,a=.55){g.fillStyle=`rgba(255,255,255,${a})`;ell(g,x,y,rx,ry)}
const ICN=[
 {n:'strawberry',c:'#ff4757',d(g){g.beginPath();g.moveTo(0,14);g.bezierCurveTo(-9,10,-14,1,-12.5,-5);g.bezierCurveTo(-11,-10,-4,-10.5,0,-8);g.bezierCurveTo(4,-10.5,11,-10,12.5,-5);g.bezierCurveTo(14,1,9,10,0,14);g.closePath();g.fillStyle='#f23a4c';g.fill();stroke(g);
  g.fillStyle='#ffe08a';for(const[x,y]of[[-6,-2],[0,-3],[6,-2],[-3,3],[3,3],[-6,5.5],[6,5.5],[0,8.5],[-1,-.2]])ell(g,x,y,.9,1.4);
  g.beginPath();for(let i=0;i<5;i++){const a=-Math.PI/2+(i-2)*.62;g.lineTo(Math.cos(a)*8.5,-9+Math.sin(a)*3+(i%2?0:-1.5));g.lineTo(Math.cos(a+.31)*2.6,-9.5+Math.sin(a+.31)*1.2)}g.closePath();g.fillStyle='#3cc46a';g.fill();stroke(g,1.4);
  shine(g,-6.5,-4,2.2,3.4,.5)}},
 {n:'lemon',c:'#ffc312',d(g){g.beginPath();g.arc(0,0,13,0,TAU);g.fillStyle='#ffc312';g.fill();stroke(g);g.fillStyle='#fff6c4';dot(g,0,0,10.6);
  for(let i=0;i<7;i++){const a=i*TAU/7;g.beginPath();g.moveTo(Math.cos(a+.1)*1.6,Math.sin(a+.1)*1.6);g.arc(0,0,9.2,a+.12,a+TAU/7-.12);g.closePath();g.fillStyle='#ffd84a';g.fill()}
  g.fillStyle='#fff6c4';dot(g,0,0,1.6);shine(g,-4,-5,1.6,2.6,.6)}},
 {n:'grapes',c:'#a55eea',d(g){g.strokeStyle='#6d4425';g.lineWidth=2.2;g.beginPath();g.moveTo(0,-8);g.quadraticCurveTo(1,-12,4,-14);g.stroke();
  g.beginPath();g.moveTo(1,-10);g.quadraticCurveTo(8,-15,12,-9);g.quadraticCurveTo(6,-7,1,-10);g.fillStyle='#3cc46a';g.fill();stroke(g,1.3);
  for(const[x,y]of[[-7,-5],[0,-5],[7,-5],[-3.5,1],[3.5,1],[0,7]]){g.beginPath();g.arc(x,y,4.6,0,TAU);g.fillStyle='#9b4fe0';g.fill();stroke(g,1.4);shine(g,x-1.6,y-1.6,1.2,1.5,.6)}}},
 {n:'macaron',c:'#2ed573',d(g){const sh=(y)=>{g.beginPath();g.ellipse(0,y,13,6.2,0,0,TAU);g.fillStyle='#5be39a';g.fill();stroke(g)};
  sh(6);g.fillStyle='#fff3da';rr(g,-12,-2,24,5,2.5);g.fill();g.beginPath();rr(g,-12,-2,24,5,2.5);stroke(g,1.3);sh(-5.5);
  g.fillStyle='#3fc983';for(let x=-10;x<=10;x+=4)dot(g,x,10.6,1.3);shine(g,-5,-8,4,1.6,.6)}},
 {n:'cupcake',c:'#2e86ff',d(g){g.beginPath();g.moveTo(-10,1);g.lineTo(10,1);g.lineTo(7.5,14);g.lineTo(-7.5,14);g.closePath();g.fillStyle='#ffd7a8';g.fill();stroke(g);
  g.strokeStyle='#e6a86b';g.lineWidth=1.4;for(let x=-6;x<=6;x+=4){g.beginPath();g.moveTo(x*1.15,2.5);g.lineTo(x*.85,12.5);g.stroke()}
  g.beginPath();g.moveTo(-12,2);g.quadraticCurveTo(-14,-4,-8,-5);g.quadraticCurveTo(-9,-11,-2,-10);g.quadraticCurveTo(2,-15,6,-9);g.quadraticCurveTo(13,-8,11,-3);g.quadraticCurveTo(15,1,12,2);g.closePath();g.fillStyle='#4b9dff';g.fill();stroke(g);
  g.fillStyle='#e8133a';dot(g,1,-12.5,3);g.beginPath();g.arc(1,-12.5,3,0,TAU);stroke(g,1.2);shine(g,-6,-3,3,1.4,.6);shine(g,0,-13.5,1,1,.8)}},
 {n:'donut',c:'#ff6fb5',d(g){g.beginPath();g.arc(0,0,13.2,0,TAU);g.fillStyle='#e0a15c';g.fill();stroke(g);
  g.beginPath();for(let i=0;i<=24;i++){const a=i*TAU/24,r=10.6+Math.sin(i*2.1)*1.2;g.lineTo(Math.cos(a)*r,Math.sin(a)*r-.6)}g.closePath();g.fillStyle='#ff7cc0';g.fill();
  g.globalCompositeOperation='destination-out';dot(g,0,0,4.2);g.globalCompositeOperation='source-over';g.beginPath();g.arc(0,0,4.2,0,TAU);stroke(g,1.4);
  const cs=['#fff','#2e86ff','#ffc312','#2ed573'];for(let i=0;i<9;i++){const a=i*2.4+.3,r=7.4+(i%2)*1.2;g.save();g.translate(Math.cos(a)*r,Math.sin(a)*r-.6);g.rotate(a*2);g.fillStyle=cs[i%4];rr(g,-1.8,-.6,3.6,1.3,.6);g.fill();g.restore()}}},
 {n:'croissant',c:'#e9a24c',d(g){const seg=(x,y,rx,ry,a)=>{g.save();g.translate(x,y);g.rotate(a);g.beginPath();g.ellipse(0,0,rx,ry,0,0,TAU);g.fillStyle='#f0b25e';g.fill();stroke(g,1.5);g.fillStyle='rgba(255,236,190,.6)';ell(g,-rx*.2,-ry*.35,rx*.5,ry*.28);g.restore()};
  seg(-10.5,3.5,3.6,4.8,.9);seg(10.5,3.5,3.6,4.8,-.9);seg(-6,-1,4.6,6,.45);seg(6,-1,4.6,6,-.45);seg(0,-3,5.4,7,0)}},
 {n:'egg',c:'#ffd166',d(g){g.beginPath();g.moveTo(-12,1);g.bezierCurveTo(-14,-9,-4,-13,2,-11);g.bezierCurveTo(10,-12,15,-4,12,3);g.bezierCurveTo(14,10,4,14,-2,12);g.bezierCurveTo(-9,13,-13,8,-12,1);g.closePath();g.fillStyle='#ffffff';g.fill();stroke(g);
  g.beginPath();g.arc(.5,-.5,5.6,0,TAU);g.fillStyle='#ffb21a';g.fill();stroke(g,1.4);shine(g,-1.4,-2.6,1.8,1.3,.85)}},
 {n:'coffee',c:'#8d6e63',d(g){g.strokeStyle='rgba(120,100,90,.75)';g.lineWidth=1.6;g.lineCap='round';for(const x of[-4,1.5]){g.beginPath();g.moveTo(x,-8);g.quadraticCurveTo(x-2.5,-11,x,-13.5);g.quadraticCurveTo(x+2.5,-16,x,-18);g.stroke()}
  g.beginPath();g.ellipse(-1,11,13,3.2,0,0,TAU);g.fillStyle='#f4efe9';g.fill();stroke(g,1.4);
  g.beginPath();g.arc(9,1.5,4.4,-1.3,1.3);g.lineWidth=4.6;g.strokeStyle=OUT;g.stroke();g.lineWidth=2.2;g.strokeStyle='#fbf7f2';g.stroke();
  g.beginPath();g.moveTo(-10,-5);g.lineTo(8,-5);g.quadraticCurveTo(8,10,-1,10);g.quadraticCurveTo(-10,10,-10,-5);g.closePath();g.fillStyle='#fbf7f2';g.fill();stroke(g);
  g.beginPath();g.ellipse(-1,-5,9,2.3,0,0,TAU);g.fillStyle='#7a4a2c';g.fill();stroke(g,1.2);g.fillStyle='#e6c7a0';ell(g,-1,-5.2,3.4,.9)}},
 {n:'avocado',c:'#7bb342',d(g){g.beginPath();g.moveTo(0,-13);g.bezierCurveTo(6,-13,7,-5,9,0);g.bezierCurveTo(12,7,7,14,0,14);g.bezierCurveTo(-7,14,-12,7,-9,0);g.bezierCurveTo(-7,-5,-6,-13,0,-13);g.closePath();g.fillStyle='#3f7d2c';g.fill();stroke(g);
  g.beginPath();g.moveTo(0,-10);g.bezierCurveTo(4,-10,5,-4,6.5,0);g.bezierCurveTo(9,6,5,11,0,11);g.bezierCurveTo(-5,11,-9,6,-6.5,0);g.bezierCurveTo(-5,-4,-4,-10,0,-10);g.closePath();g.fillStyle='#d6ec8c';g.fill();
  g.beginPath();g.arc(0,4,4.8,0,TAU);g.fillStyle='#9a5b2f';g.fill();stroke(g,1.4);shine(g,-1.5,2.4,1.5,1.2,.6)}},
 {n:'carrot',c:'#ff8c1a',d(g){g.save();g.rotate(.55);g.fillStyle='#3cc46a';for(const a of[-.5,0,.5]){g.save();g.translate(0,-9);g.rotate(a);g.beginPath();g.ellipse(0,-4.5,2.2,5.2,0,0,TAU);g.fill();stroke(g,1.2);g.restore()}
  g.beginPath();g.moveTo(-5.5,-9);g.quadraticCurveTo(0,-11,5.5,-9);g.lineTo(1,15);g.quadraticCurveTo(0,16.5,-1,15);g.closePath();g.fillStyle='#ff8c1a';g.fill();stroke(g);
  g.strokeStyle='#d0650c';g.lineWidth=1.3;for(const y of[-4,1,6]){g.beginPath();g.moveTo(-3.4+y*.18,y);g.lineTo(-.6+y*.1,y+.8);g.stroke()}g.restore()}},
 {n:'icecream',c:'#1ec8d6',d(g){g.beginPath();g.moveTo(-8,-1);g.lineTo(8,-1);g.lineTo(0,15);g.closePath();g.fillStyle='#f0b46a';g.fill();stroke(g);
  g.save();g.beginPath();g.moveTo(-8,-1);g.lineTo(8,-1);g.lineTo(0,15);g.closePath();g.clip();g.strokeStyle='#c88942';g.lineWidth=1.1;for(let i=-3;i<=3;i++){g.beginPath();g.moveTo(i*4-6,-1);g.lineTo(i*4+6,15);g.moveTo(i*4+6,-1);g.lineTo(i*4-6,15);g.stroke()}g.restore();
  g.beginPath();g.moveTo(-10,0);g.arc(0,-6,10,Math.PI*.95,Math.PI*.05);g.quadraticCurveTo(9,2,6,1);g.quadraticCurveTo(4,4.5,2,1);g.quadraticCurveTo(-1,2,-3,1);g.quadraticCurveTo(-6,5,-7,1);g.closePath();g.fillStyle='#46dbe6';g.fill();stroke(g);
  shine(g,-4,-10,2.6,1.6,.7);g.fillStyle='#ff4757';dot(g,2,-15,2.2)}},
 {n:'watermelon',c:'#ff5e7e',d(g){g.beginPath();g.moveTo(-14,-5);g.arc(0,-5,14,0,Math.PI);g.closePath();g.fillStyle='#2f9e4f';g.fill();stroke(g);
  g.beginPath();g.moveTo(-11.5,-5);g.arc(0,-5,11.5,0,Math.PI);g.closePath();g.fillStyle='#eaffd8';g.fill();
  g.beginPath();g.moveTo(-10,-5);g.arc(0,-5,10,0,Math.PI);g.closePath();g.fillStyle='#ff4d6d';g.fill();
  g.fillStyle='#2b1d1a';for(const[x,y]of[[-5,-1],[0,1],[5,-1],[-2.5,4],[2.5,4]])ell(g,x,y,.9,1.5);shine(g,-6,-3.5,2.2,.9,.4);
  g.beginPath();g.moveTo(-14,-5);g.lineTo(14,-5);stroke(g)}},
 {n:'cherries',c:'#c0143c',d(g){g.strokeStyle='#5a7a2a';g.lineWidth=1.9;g.lineCap='round';g.beginPath();g.moveTo(-6,4);g.quadraticCurveTo(-3,-6,3,-12);g.moveTo(6,5);g.quadraticCurveTo(5,-5,3,-12);g.stroke();
  g.beginPath();g.moveTo(3,-12);g.quadraticCurveTo(10,-16,13,-10);g.quadraticCurveTo(7,-8,3,-12);g.fillStyle='#3cc46a';g.fill();stroke(g,1.2);
  for(const[x,y]of[[-6,7],[6,8]]){g.beginPath();g.arc(x,y,6,0,TAU);g.fillStyle='#d0163f';g.fill();stroke(g);shine(g,x-2,y-2,1.6,2,.6)}}}
 ,{n:'jam jar',c:'#e8457a',d(g,v){const C=[['#d7263d','#ff8a98','#ffd0d6'],['#f07c12','#ffc074','#ffe4bf'],['#2f9e5e','#8fe0ad','#d6f5e1'],['#3767d8','#93b4ff','#dde7ff']][v||0];
  g.beginPath();rr(g,-10.5,-6,21,20,6);g.fillStyle='#eef8ff';g.fill();stroke(g);
  g.fillStyle=C[0];rr(g,-8.5,-1.5,17,13,4);g.fill();
  g.fillStyle='#fffaf0';rr(g,-6.5,1.5,13,6.5,2);g.fill();g.beginPath();rr(g,-6.5,1.5,13,6.5,2);stroke(g,1);g.fillStyle=C[0];dot(g,0,4.8,1.9);
  shine(g,-6.6,7,1.2,2.6,.6);
  g.beginPath();g.moveTo(-12.5,-6.5);g.quadraticCurveTo(0,-14,12.5,-6.5);g.lineTo(10.5,-3.5);g.quadraticCurveTo(0,-6.5,-10.5,-3.5);g.closePath();g.fillStyle=C[1];g.fill();
  g.save();g.clip();g.fillStyle=C[2];for(let x=-12;x<13;x+=5)g.fillRect(x,-14,2.4,12);g.restore();
  g.beginPath();g.moveTo(-12.5,-6.5);g.quadraticCurveTo(0,-14,12.5,-6.5);g.lineTo(10.5,-3.5);g.quadraticCurveTo(0,-6.5,-10.5,-3.5);g.closePath();stroke(g,1.4);
  g.beginPath();g.moveTo(-10.5,-4.6);g.quadraticCurveTo(0,-7,10.5,-4.6);g.lineWidth=2.2;g.strokeStyle=OUT;g.stroke()}}
 /* Big-mode extras (15-22): eight more treats so big tables keep sets of four rather than piles of copies */
 ,{n:'pretzel',c:'#a0622d',d(g){g.lineCap=g.lineJoin='round';const P=()=>{g.beginPath();g.moveTo(-9,9);g.bezierCurveTo(-16,2,-14,-11,-5,-11);g.bezierCurveTo(2,-11,3,-3,0,2);g.bezierCurveTo(-3,-3,-2,-11,5,-11);g.bezierCurveTo(14,-11,16,2,9,9);g.moveTo(-9,9);g.lineTo(6,-2);g.moveTo(9,9);g.lineTo(-6,-2)};
  P();g.lineWidth=7.4;g.strokeStyle=OUT;g.stroke();P();g.lineWidth=4.6;g.strokeStyle='#b8733a';g.stroke();
  g.fillStyle='#fff';for(const[x,y]of[[-10,-6],[8,-8],[-2,-9],[11,1],[-12,2],[0,4]])rr(g,x-1,y-.6,2,1.4,.5),g.fill()}},
 {n:'cookie',c:'#d9a35b',d(g){g.beginPath();for(let i=0;i<=20;i++){const a=i*TAU/20,r=13+(i%3?0:-1.1);g.lineTo(Math.cos(a)*r,Math.sin(a)*r)}g.closePath();g.fillStyle='#e2b26b';g.fill();stroke(g);
  g.fillStyle='#4a2a17';for(const[x,y,r]of[[-5,-5,2.4],[4,-6,2],[6,3,2.6],[-4,5,2.2],[0,0,1.8],[-9,0,1.6],[9,-2,1.5]])dot(g,x,y,r);shine(g,-6,-8,3,1.4,.45)}},
 {n:'pancakes',c:'#f2b33d',d(g){for(const y of[9,4,-1]){g.beginPath();g.ellipse(0,y,13,4.4,0,0,TAU);g.fillStyle='#e9a94f';g.fill();stroke(g,1.4);g.beginPath();g.ellipse(0,y-1.4,12,3.2,0,0,TAU);g.fillStyle='#f6cf86';g.fill()}
  g.beginPath();g.moveTo(-9,-3);g.quadraticCurveTo(0,-7,9,-3);g.quadraticCurveTo(10,3,7,4);g.quadraticCurveTo(6,0,4,-1);g.quadraticCurveTo(-2,-1,-5,1);g.quadraticCurveTo(-8,5,-9,-3);g.fillStyle='#a8521d';g.fill();
  g.fillStyle='#fff3b0';rr(g,-3.6,-8.6,7.2,4.6,1.4);g.fill();g.beginPath();rr(g,-3.6,-8.6,7.2,4.6,1.4);stroke(g,1.1)}},
 {n:'pear',c:'#b5d33d',d(g){g.beginPath();g.moveTo(0,-10);g.bezierCurveTo(5,-10,5,-4,8,1);g.bezierCurveTo(13,8,8,14,0,14);g.bezierCurveTo(-8,14,-13,8,-8,1);g.bezierCurveTo(-5,-4,-5,-10,0,-10);g.closePath();g.fillStyle='#c4dc4a';g.fill();stroke(g);
  g.strokeStyle='#6d4425';g.lineWidth=2;g.beginPath();g.moveTo(0,-10);g.quadraticCurveTo(1,-14,3,-15);g.stroke();
  g.beginPath();g.moveTo(1,-12);g.quadraticCurveTo(7,-17,10,-12);g.quadraticCurveTo(5,-10,1,-12);g.fillStyle='#3cc46a';g.fill();stroke(g,1.2);shine(g,-4,2,2.2,4,.5)}},
 {n:'cake slice',c:'#ff8fb1',d(g){g.beginPath();g.moveTo(-13,-2);g.lineTo(11,-9);g.lineTo(13,-4);g.lineTo(13,10);g.lineTo(-13,12);g.closePath();g.fillStyle='#fff1e0';g.fill();stroke(g);
  g.fillStyle='#ff8fb1';g.beginPath();g.moveTo(-13,3);g.lineTo(13,0);g.lineTo(13,3.6);g.lineTo(-13,6.6);g.closePath();g.fill();
  g.beginPath();g.moveTo(-13,-2);g.lineTo(11,-9);g.lineTo(13,-4);g.lineTo(-11,2);g.closePath();g.fillStyle='#ff6f9b';g.fill();stroke(g,1.3);
  g.fillStyle='#e8133a';dot(g,6,-10,3);g.beginPath();g.arc(6,-10,3,0,TAU);stroke(g,1.1);shine(g,5,-11,1,1,.8)}},
 {n:'ice lolly',c:'#8e5bea',d(g){g.fillStyle='#e8c08a';rr(g,-1.8,6,3.6,10,1.6);g.fill();g.beginPath();rr(g,-1.8,6,3.6,10,1.6);stroke(g,1.2);
  g.beginPath();g.moveTo(-8,8);g.lineTo(-8,-6);g.arc(0,-6,8,Math.PI,0);g.lineTo(8,8);g.closePath();g.fillStyle='#9b6cf0';g.fill();
  g.save();g.clip();g.fillStyle='#ff7eb6';g.fillRect(-9,-1,18,4);g.fillStyle='#ffd23f';g.fillRect(-9,4,18,4);g.restore();
  g.beginPath();g.moveTo(-8,8);g.lineTo(-8,-6);g.arc(0,-6,8,Math.PI,0);g.lineTo(8,8);g.closePath();stroke(g);shine(g,-4,-7,1.6,3.4,.55)}},
 {n:'banana',c:'#ffd84a',d(g){g.beginPath();g.moveTo(-12,-6);g.quadraticCurveTo(-10,12,12,8);g.quadraticCurveTo(13,5,10,5);g.quadraticCurveTo(-5,6,-8,-8);g.closePath();g.fillStyle='#ffd84a';g.fill();stroke(g);
  g.strokeStyle='rgba(180,130,20,.6)';g.lineWidth=1.2;g.beginPath();g.moveTo(-9,-4);g.quadraticCurveTo(-6,7,9,7);g.stroke();
  g.fillStyle='#5a3a1a';rr(g,-13.5,-9.5,4,4,1.2);g.fill();dot(g,12.4,7,1.4)}},
 {n:'sweet',c:'#e84393',d(g){for(const s of[-1,1]){g.beginPath();g.moveTo(s*7,0);g.lineTo(s*14,-6);g.lineTo(s*12.5,0);g.lineTo(s*14,6);g.closePath();g.fillStyle='#ff8cc6';g.fill();stroke(g,1.3)}
  g.beginPath();g.arc(0,0,8,0,TAU);g.fillStyle='#e84393';g.fill();stroke(g);
  g.save();g.beginPath();g.arc(0,0,7,0,TAU);g.clip();g.strokeStyle='#fff';g.lineWidth=2;for(let i=0;i<3;i++){g.beginPath();g.arc(0,0,2.2+i*2.4,i,i+2.4);g.stroke()}g.restore();shine(g,-3,-3,1.6,1.2,.7)}}
];
/* ================= sprites ================= */
const HX=23,HY=25,TW=46,TH=50,DEP=7,LZ=4,TR=10;
const SP={};
function iconSpr(k,v){const id='i'+k+'_'+(v||0);return SP[id]||(SP[id]=sprite(40,40,20,20,g=>ICN[k].d(g,v||0),3))}
function bodySpr(){return SP.body||(SP.body=sprite(TW+2,TH+DEP+2,1,1,g=>{
 g.fillStyle='#7b5230';rr(g,0,DEP,TW,TH,TR);g.fill();
 const sd=g.createLinearGradient(0,TH-6,0,TH+DEP);sd.addColorStop(0,'#d3a46d');sd.addColorStop(1,'#a8743f');g.fillStyle=sd;rr(g,.6,DEP-.6,TW-1.2,TH,TR);g.fill();
 const fc=g.createLinearGradient(0,0,0,TH);fc.addColorStop(0,'#fffdf7');fc.addColorStop(1,'#f3e3c4');g.fillStyle=fc;rr(g,0,0,TW,TH,TR);g.fill();
 g.fillStyle='rgba(255,255,255,.95)';rr(g,5,2.2,TW-10,3,1.5);g.fill();
 g.strokeStyle='rgba(150,105,60,.4)';g.lineWidth=1.1;rr(g,1.5,1.5,TW-3,TH-3,TR-1.5);g.stroke();
 g.strokeStyle='rgba(70,40,20,.65)';g.lineWidth=1.4;rr(g,0,0,TW,TH+DEP,TR);g.stroke()}))}
function dimSpr(){return SP.dim||(SP.dim=sprite(TW+2,TH+DEP+2,1,1,g=>{g.fillStyle='rgba(32,22,58,.52)';rr(g,0,0,TW,TH+DEP,TR);g.fill()}))}
function glowSpr(){return SP.glow||(SP.glow=sprite(TW+24,TH+DEP+24,12,12,g=>{for(let i=10;i>0;i--){g.fillStyle='rgba(255,240,170,.05)';rr(g,-i,-i,TW+2*i,TH+DEP+2*i,TR+i);g.fill()}}))}
function shadowSpr(){return SP.sh||(SP.sh=sprite(TW+20,TH+DEP+20,10,10,g=>{for(let i=0;i<7;i++){g.fillStyle='rgba(20,10,30,.07)';rr(g,-i+2,-i+5,TW+2*i-2,TH+DEP+2*i-4,TR+i);g.fill()}}))}
/* one tile at its face's top-left (x,y), size factor s. o: dim (0..1), q (quarter still in view on a covered tile, -1 whole),
   sel (picked, lifted with a gold rim), glow, hl (red rim: a blocker), flash, sc (scale), rot */
function drawTile(g,k,v,x,y,s,o){o=o||{};const w=TW*s,h=(TH+DEP)*s;
 const sc=o.sc||1;g.save();g.translate(x+w/2,y+h/2);g.scale(sc,sc);if(o.rot)g.rotate(o.rot);g.translate(-w/2,-h/2);
 if(o.shadow!==false)blit(g,shadowSpr(),0,0,s);
 if(o.glow)blit(g,glowSpr(),0,0,s);
 blit(g,bodySpr(),0,0,s);
 let isz=.95,ix=w/2,iy=TH*s/2;
 if(o.q!=null&&o.q>=0){isz=.56;ix=(o.q&1?.75:.25)*w;iy=(o.q&2?.74:.27)*TH*s}
 if(isz>.9){g.fillStyle=ICN[k].c+'2a';dot(g,ix,iy,15.5*s)}else{g.fillStyle='rgba(255,255,255,.7)';dot(g,ix,iy,8.5*s)}
 blit(g,iconSpr(k,v),ix,iy,s*isz);
 if(o.dim>0){g.globalAlpha=o.dim;blit(g,dimSpr(),0,0,s);g.globalAlpha=1}
 if(o.flash>0){g.globalAlpha=o.flash;g.fillStyle='#fff';rr(g,0,0,w,TH*s,TR*s);g.fill();g.globalAlpha=1}
 if(o.sel>0){g.strokeStyle=`rgba(255,196,40,${o.sel})`;g.lineWidth=3.5;rr(g,-1.5,-1.5,w+3,h+3,TR*s+1.5);g.stroke();g.strokeStyle=`rgba(255,255,255,${o.sel*.8})`;g.lineWidth=1.2;rr(g,1,1,w-2,TH*s-2,TR*s-1);g.stroke()}
 if(o.hl>0){g.strokeStyle=`rgba(255,90,110,${o.hl})`;g.lineWidth=3;rr(g,-1,-1,w+2,h+2,TR*s+1);g.stroke()}
 g.restore()}
/* background: a café tablecloth with a striped awning behind the HUD */
let BG=null;
function cloth(g,W,H,sc=1){const s=g.createLinearGradient(0,0,0,H);s.addColorStop(0,'#2c6d74');s.addColorStop(1,'#1d4b57');g.fillStyle=s;g.fillRect(0,0,W,H);
 const q=28*sc;g.fillStyle='rgba(255,255,255,.045)';for(let x=0;x<W;x+=q*2)g.fillRect(x,0,q,H);for(let y=0;y<H;y+=q*2)g.fillRect(0,y,W,q);
 g.fillStyle='rgba(255,255,255,.035)';for(let x=0;x<W;x+=q*2)for(let y=0;y<H;y+=q*2)g.fillRect(x,y,q,q)}
function bg(){return BG||(BG=sprite(LW,LH,0,0,g=>{cloth(g,LW,LH);
 const v=g.createRadialGradient(200,330,80,200,330,520);v.addColorStop(0,'rgba(255,230,180,.07)');v.addColorStop(1,'rgba(0,0,20,.35)');g.fillStyle=v;g.fillRect(0,0,LW,LH);
 g.fillStyle='rgba(8,10,30,.28)';g.fillRect(0,0,LW,66);
 g.fillStyle='#fff3dc';g.fillRect(0,0,LW,50);
 for(let x=0;x<LW;x+=40){g.fillStyle='#ff6f61';g.fillRect(x,40,20,12);g.beginPath();g.arc(x+10,52,10,0,Math.PI);g.fill();g.fillStyle='#fff3dc';g.beginPath();g.arc(x+30,52,10,0,Math.PI);g.fill()}
 g.fillStyle='rgba(0,0,0,.12)';for(let x=0;x<LW;x+=20){g.beginPath();g.arc(x+10,53.5,10,.2,Math.PI-.2);g.lineTo(x+10,52);g.fill()}
},2))}
function star(g,x,y,r,rot,c){g.save();g.translate(x,y);g.rotate(rot);g.fillStyle=c;g.beginPath();for(let i=0;i<8;i++){const q=i%2?r*.32:r,a=i*Math.PI/4;g.lineTo(Math.cos(a)*q,Math.sin(a)*q)}g.closePath();g.fill();g.restore()}
function hand(g,x,y,press){g.save();g.translate(x+3,y+4+press*3);g.rotate(-.4);g.translate(0,17);g.scale(1.25-press*.1,1.25-press*.1);
 g.lineJoin='round';g.beginPath();g.moveTo(-3.6,0);g.lineTo(-3.6,-15);g.quadraticCurveTo(0,-19.5,3.6,-15);g.lineTo(3.6,-4);g.quadraticCurveTo(13.5,-5,13.5,3);g.lineTo(12.5,12);g.quadraticCurveTo(10,19.5,2,19.5);g.lineTo(-3,19.5);g.quadraticCurveTo(-10,17,-11.5,8);g.quadraticCurveTo(-12.5,1.5,-7,3.5);g.lineTo(-3.6,6.5);g.closePath();
 g.strokeStyle='#2b1d3a';g.lineWidth=3.2;g.stroke();g.fillStyle='#fff';g.fill();g.restore()}

const ICON={undo:'<path d="M9 6.5L4.5 11 9 15.5" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M5.5 11H14a5 5 0 0 1 0 10h-3.5" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/>',
 shuf:'<path d="M3.5 7h3.5c4.5 0 5.5 10 10 10h3.5M3.5 17h3.5c4.5 0 5.5-10 10-10h3.5" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/><path d="M18 4l3 3-3 3M18 14l3 3-3 3" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>',
 hint:'<path d="M12 3a6 6 0 0 0-3.5 10.9V16h7v-2.1A6 6 0 0 0 12 3z" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/><path d="M9.5 19.5h5" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>'};
const TIPS={1:['Tap two matching bright tiles to clear them.','A tile is free if its left or right side is open.'],
 2:['Dim tiles are blocked: clear what sits','on top of them, or beside them, first.'],
 3:['Every treat comes in fours.','Choose which two to pair with care!'],
 4:['The lone tile at each end locks','the rows it touches. Free it early.'],
 6:['Stuck? Hint, Shuffle and Undo','are below.'],
 9:['Jam jars: any two jars match,','whatever the flavour.']};
const BY0=72,BY1=632,ZONE=640;

const Game={
 _decode:decode,_levelData:levelData,_prep:prep,_stateFrom:stateFrom,_solve:solve,_pairs:sPairs,_free:sFree,_rem:sRem,_unrem:sUnrem,_rate:ratePair,_safe:safeMove,_BAKE:BAKE,_BAKE_BIG:BAKE_BIG,
 bestLine(){let n=0;for(const sk of['trayStars','trayStarsBig']){const m=store.get(sk,{});for(const k in m)n+=m[k]}return n?'★ '+n:''},
 begin(arc){this.arc=arc||null;this.big=!this.arc&&!!(AP.big&&AP.big());this.lk=this.big&&AP.lvKey?AP.lvKey('tray'):'trayLevel';this.level=arc?Math.min(3+(arc.round||1),9):store.get(this.lk,1);this.seed=arc?1+Math.floor(Math.random()*1e6):0;this.setup()},
 setup(){
  const T=this.T=levelData(this.level,this.seed,this.big);const G=this.G=prep(T);
  for(const t of T){t.alive=true;t.pop=0;t.wig=0;t.hl=0;t.flash=0;t.ret=0;t.ap=0;t.by=[];t.lift=0}
  for(let i=0;i<T.length;i++)for(const j of G.cov[i])T[j].by.push(i);
  this.fit();this.recount();
  /* drawing order: lower layers first, then top to bottom, left to right */
  this.ord=T.map((_,i)=>i).sort((a,b)=>T[a].z-T[b].z||T[a].y-T[b].y||T[a].x-T[b].x);
  T.forEach(t=>t.ap=-(t.z*.07+(t.y/20)*.25));
  Object.assign(this,{tm:0,over:false,done:false,winT:0,loseT:0,sel:-1,anims:[],hist:[],idle:0,combo:0,lastPop:-9,pairsDone:0,
   dirty:true,dead:false,deadWhy:'',auto:null,hintP:null,hintT:0,shake:0,warned:false,chips:[],used:0,pairsN:0,stuck:false});
  this.fx=new FX();this.fxS=new FX();this.sp=[];this.qdirty=1;
  const u=this.arc?{undo:1,hint:1,shuf:1}:{undo:this.level<=10?3:2,hint:3,shuf:this.level>=15?2:1};this.uses=u;
  hud('Tray Bien','','');
  dock([{id:'undo',label:'Undo',icon:ICON.undo,n:u.undo,fn:()=>this.undo(),aria:'Put the last pair back'},
   {id:'hint',label:'Hint',icon:ICON.hint,n:u.hint,fn:()=>this.hint(),aria:'Show a good pair to clear'},
   {id:'shuf',label:'Shuffle',icon:ICON.shuf,n:u.shuf,fn:()=>this.shuffle(),aria:'Shuffle the treats on the table'}]);
  this.hasJam=T.some(t=>t.k===JAM);
  this.tip=this.arc?(this.hasJam?TIPS[9]:null):(this.level===9&&!this.hasJam?null:TIPS[this.level])||(this.hasJam&&this.level===10?TIPS[9]:null);
  this.left=T.length;this.N=T.length;
 },
 fit(){const T=this.T;let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9;
  for(const t of T){const X=t.x*HX,Y=t.y*HY-t.z*LZ;x0=Math.min(x0,X);x1=Math.max(x1,X);y0=Math.min(y0,Y);y1=Math.max(y1,Y)}
  const w=x1-x0+TW,h=y1-y0+TH+DEP,s=Math.min(1.55,384/w,(BY1-BY0)/h);this.bs=s;
  const ox=200-w*s/2-x0*s,oy=BY0+((BY1-BY0)-h*s)/2-y0*s;
  for(const t of T){t.X=ox+t.x*HX*s;t.Y=oy+(t.y*HY-t.z*LZ)*s}},
 /* ---- logic ---- */
 recount(){const T=this.T,G=this.G;for(const t of T){t.cc=0;t.lc=0;t.rc=0}
  for(let i=0;i<T.length;i++)if(T[i].alive){for(const j of G.cov[i])T[j].cc++;for(const j of G.Rt[i])T[j].lc++;for(const j of G.Lt[i])T[j].rc++}this.qdirty=1},
 free(i){const t=this.T[i];return t.alive&&!t.cc&&(!t.lc||!t.rc)},
 state(){return stateFrom(this.G,this.T.map(t=>t.k),this.T.map(t=>t.alive))},
 /* which quarter of a covered tile is still in view (-1: nothing on top, show the treat whole) */
 quad(t){if(!t.cc)return -1;let m=0;for(const j of t.by){const u=this.T[j];if(!u.alive)continue;
   for(let q=0;q<4;q++){const qx=t.x+(q&1),qy=t.y+(q&2?1:0);if(u.x<qx+1-EPS&&u.x+2>qx+EPS&&u.y<qy+1-EPS&&u.y+2>qy+EPS)m|=1<<q}}
  if(!m)return -1;for(const q of[0,1,2,3])if(!(m&1<<q))return q;return -2},
 hitTile(p){const s=this.bs;for(let q=this.ord.length-1;q>=0;q--){const i=this.ord[q],t=this.T[i];if(!t.alive)continue;if(p.x>=t.X-1&&p.x<=t.X+TW*s+1&&p.y>=t.Y-1&&p.y<=t.Y+(TH+DEP)*s+1)return i}return -1},
 down(p){if(this.over||this.winT||this.tm<.35)return;this.idle=0;
  for(const c of this.chips)if(Math.abs(p.x-c.x)<=c.w/2+4&&Math.abs(p.y-c.y)<=23){sfx.tap();c.fn();return}
  const i=this.hitTile(p);if(i<0){if(this.sel>=0){this.sel=-1;S.drop()}return}
  if(!this.free(i)){this.refuse(i);return}
  if(this.sel===i){this.sel=-1;S.drop();return}
  if(this.sel>=0&&this.T[this.sel].k===this.T[i].k){this.match(this.sel,i);return}
  this.sel=i;S.pick();this.T[i].pop=.6},
 /* a blocked tile wiggles and the tiles in its way light up */
 refuse(i){const t=this.T[i];t.wig=1;S.nope();let why;
  if(t.cc){for(const j of t.by)if(this.T[j].alive)this.T[j].hl=1;why='Something sits on top'}
  else{for(const j of this.G.Lt[i].concat(this.G.Rt[i]))if(this.T[j].alive)this.T[j].hl=1;why='Blocked on both sides'}
  if(this.arc||this.level<=6){const s=this.bs;this.fx.text(t.X+TW*s/2,t.Y-8,why,'#ffd0d8',14,.9)}},
 match(a,b){const T=this.T,s=this.bs;this.hist.push({a,b});this.sel=-1;
  const was=T.map((_,i)=>this.free(i));
  T[a].alive=T[b].alive=false;this.left-=2;this.recount();this.pairsDone++;
  for(let i=0;i<T.length;i++)if(T[i].alive&&!was[i]&&this.free(i)){T[i].flash=.6;T[i].pop=1}
  const A=T[a],B=T[b],l=A.X<=B.X?A:B,r=l===A?B:A;
  const mx=(A.X+B.X)/2+TW*s/2,my=Math.min(A.Y,B.Y)+TH*s*.5-14;
  this.anims.push({l:{k:l.k,v:l.v,x0:l.X,y0:l.Y},r:{k:r.k,v:r.v,x0:r.X,y0:r.Y},mx,my,t:0,done:false});
  S.tap();this.hintP=null;this.hintT=0;this.dirty=true;this.idle=0},
 undo(){if(this.winT||this.uses.undo<=0||!this.hist.length){S.nope();return}
  const h=this.hist.pop(),T=this.T;for(const i of[h.a,h.b]){T[i].alive=true;T[i].ret=1;T[i].pop=1}
  this.left+=2;this.pairsDone--;this.recount();this.sel=-1;this.anims=[];
  dockSet('undo',--this.uses.undo);this.used++;closeModal();S.back();
  Object.assign(this,{over:false,loseT:0,dead:false,stuck:false,dirty:true,idle:0,hintP:null,hintT:0})},
 /* hint: the best-rated pair that the solver can see a way on from (or simply the best-rated one) */
 bestPair(prove){const st=this.state(),mv=sPairs(st);if(!mv.length)return null;
  const sc=mv.map(([a,b])=>ratePair(st,a,b,this.T));const idx=mv.map((_,q)=>q).sort((p,q)=>sc[q]-sc[p]);
  if(prove&&st.left<=40)for(const q of idx.slice(0,4)){const[a,b]=mv[q];sRem(st,a);sRem(st,b);const r=solve(st,500);sUnrem(st,b);sUnrem(st,a);if(r.ok)return mv[q]}
  return mv[idx[0]]},
 hint(){if(this.winT||this.over||this.uses.hint<=0){S.nope();return}
  const p=this.bestPair(true);if(!p){S.nope();return}
  this.hintP=p;this.hintT=3.2;this.sel=-1;dockSet('hint',--this.uses.hint);this.used++;S.hint()},
 shuffle(){if(this.winT||this.uses.shuf<=0){S.nope();return}
  const T=this.T,live=T.map((t,i)=>i).filter(i=>T[i].alive);if(live.length<2){S.nope();return}
  const fs=live.map(i=>({k:T[i].k,v:T[i].v}));let best=null;
  for(let a=0;a<14;a++){for(let i=fs.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[fs[i],fs[j]]=[fs[j],fs[i]]}
   const ks=T.map(t=>t.k);live.forEach((i,q)=>ks[i]=fs[q].k);const st=stateFrom(this.G,ks,T.map(t=>t.alive));
   if(!sPairs(st).length){if(!best)best=fs.slice();continue}
   best=fs.slice();if(st.left>40||solve(st,700).ok)break}
  live.forEach((i,q)=>{const t=T[i];t.k=best[q].k;t.v=best[q].v;t.pop=1;t.flash=.5});
  this.uses.shuf--;dockSet('shuf',this.uses.shuf);this.used++;this.hist=[];this.sel=-1;
  Object.assign(this,{over:false,loseT:0,dead:false,stuck:false,dirty:true,hintP:null,hintT:0});closeModal();S.whoosh();
  this.fx.text(200,330,'Shuffled!','#ffe08a',24,1)},
 check(){const st=this.state(),mv=sPairs(st);this.pairsN=mv.length;this.dead=false;
  this.auto=!this.arc&&this.level<=2?this.bestPair(false):null;
  if(!this.left)return;
  if(!mv.length){this.stuck=true;this.over=true;this.loseT=.001;return}
  if(this.left<=40){const r=solve(st,4000);if(!r.ok&&!r.cut){this.dead=true;this.deadWhy="Dead end: this table can't be cleared from here."}}},
 /* ---- per frame ---- */
 update(dt){this.tm+=dt;this.idle+=dt;if(this.shake>0)this.shake=Math.max(0,this.shake-dt);
  const T=this.T,s=this.bs;
  for(let i=0;i<T.length;i++){const t=T[i];if(t.ap<1)t.ap=Math.min(1,t.ap+dt/.32);if(t.pop>0)t.pop=Math.max(0,t.pop-dt*3.2);if(t.wig>0)t.wig=Math.max(0,t.wig-dt*2.6);if(t.hl>0)t.hl=Math.max(0,t.hl-dt*1.3);if(t.flash>0)t.flash=Math.max(0,t.flash-dt*2.2);if(t.ret>0)t.ret=Math.max(0,t.ret-dt*3.5);
   const want=i===this.sel?1:0;t.lift+=(want-t.lift)*(1-Math.exp(-dt*22))}
  for(const a of this.anims){a.t+=dt;if(a.t>=.36&&!a.done){a.done=true;this.burst(a.mx,a.my+TH*s*.5,a.l.k)}}
  if(this.anims.length)this.anims=this.anims.filter(a=>a.t<.36);
  for(const q of this.sp){q.t+=dt;q.vy+=q.g*dt;q.x+=q.vx*dt;q.y+=q.vy*dt}if(this.sp.length)this.sp=this.sp.filter(q=>q.t<q.life);
  this.fx.update(dt);this.fxS.update(dt);
  if(this.hintT>0){this.hintT-=dt;if(this.hintT<=0)this.hintP=null}
  const tl=`${this.left} ${this.left===1?'tile':'tiles'} left`;setSub(this.arc?tl:`Level ${this.level} · ${tl}`);
  const pn=this.pairsN;setPill(this.left?`${pn} ${pn===1?"pair":"pairs"}`:"",this.left>0&&pn<=1);
  if(this.winT){this.winT+=dt;if(this.winT>1.7&&!this.done){this.done=true;this.win()}return}
  if(this.over){if(this.loseT>0){this.loseT+=dt;if(this.loseT>.55&&!this.anims.length){this.loseT=0;this.lose()}}return}
  if(!this.left&&!this.anims.length){this.winT=.001;sfx.win();this.fxS.confetti();return}
  if(this.dirty){this.dirty=false;this.check();
   if(this.left&&this.pairsN===1&&!this.warned&&!this.dead){this.warned=true;S.warn()}if(this.pairsN>2)this.warned=false}
 },
 burst(x,y,k){const c=ICN[k].c,now=this.tm;this.combo=now-this.lastPop<4?this.combo+1:0;this.lastPop=now;S.pop();S.chime(this.combo);
  this.fx.ring(x,y,22,'#fff');this.fx.ring(x,y,14,c);this.fx.burst(x,y,[c,'#fff',shade(c,.4)],18,200);
  for(let n=0;n<12;n++){const a=rand(0,TAU),v=rand(60,190);this.sp.push({x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v-80,g:160,t:0,life:rand(.45,.9),r:rand(3,7),c:n%3?'#fff':shade(c,.45),rot:rand(0,3)})}
  const words=['','Nice!','Sweet!','Delicious!','Tray bien!'];if(this.combo>0)this.fx.text(x,y-46,words[Math.min(this.combo,4)],'#ffe08a',20,.9);
  this.shake=.05},
 lose(){sfx.lose();this.shake=.4;const b=[];
  if(this.uses.shuf>0)b.push({t:'Shuffle the table',p:1,ad:false,f:()=>this.shuffle()});
  if(this.uses.undo>0&&this.hist.length)b.push({t:'Undo last pair',p:!b.length,ad:false,f:()=>this.undo()});
  const text=`${this.left} tiles left, but no two free tiles match, so nothing more can be cleared.`;
  if(this.arc){if(!b.length){AP.arcade.end(false);return}b.push({t:'Give up this round',f:()=>AP.arcade.end(false)})}
  else b.push({t:'Try again',p:!b.length,f:()=>this.setup()},{t:'Menu',f:()=>location.hash=''});
  modal({title:'No more pairs!',text,btns:b})},
 win(){const st=this.used===0?3:this.used===1?2:1;
  if(this.arc){AP.arcade.end(true,60+this.level*10+(this.used?0:20));return}
  const sk=this.big?'trayStarsBig':'trayStars',M=store.get(sk,{});M[this.level]=Math.max(st,M[this.level]||0);store.set(sk,M);
  this.level++;store.set(this.lk,this.level);
  modal({title:'Table cleared!',stars:st,text:`${this.N} tiles, ${this.N/2} pairs${this.used?`, ${this.used} help${this.used>1?'s':''} used`:', no help'}.`,btns:[{t:'Next level',p:1,f:()=>this.setup()},{t:'Menu',f:()=>location.hash=''}]})},
 /* ---- drawing ---- */
 draw(g){const t=this.tm,T=this.T,s=this.bs;blit(g,bg(),0,0);
  g.save();if(this.shake>0)g.translate(Math.sin(t*70)*this.shake*10,0);
  /* first levels: a pointing hand shows a pair after a pause */
  let point=-1;const ap=this.auto;
  if(ap&&!this.over&&!this.winT&&this.tm>1&&this.idle>(this.level===1?1.3:7)&&T[ap[0]].alive&&T[ap[1]].alive)point=this.sel===ap[0]?ap[1]:ap[0];
  const hp=this.hintP;if(hp&&T[hp[0]].alive&&T[hp[1]].alive)point=this.sel===hp[0]?hp[1]:hp[0];
  for(const i of this.ord){const u=T[i];if(!u.alive)continue;
   const a=u.ap;if(a<=0)continue;const e=a>=1?1:1-Math.pow(1-a,3);
   let x=u.X,y=u.Y-(1-e)*26-u.lift*6*s;
   if(u.wig>0)x+=Math.sin(u.wig*28)*u.wig*4;
   const free=!u.cc&&(!u.lc||!u.rc),sc=1+(u.pop>0?Math.sin(u.pop*Math.PI)*.08:0)+(u.ret>0?u.ret*.25:0);
   g.globalAlpha=Math.min(1,a*2)*(u.ret>0?1-u.ret*.6:1);
   if(u.qd===undefined||this.qdirty)u.qd=this.quad(u);
   const gl=(hp&&(hp[0]===i||hp[1]===i))||point===i;
   drawTile(g,u.k,u.v,x,y,s,{dim:free?0:u.cc?.82:.58,q:u.cc?u.qd:-1,sc,flash:u.flash,hl:u.hl,glow:gl||u.lift>.05,sel:u.lift});
   g.globalAlpha=1}
  this.qdirty=0;
  /* pairs flying together and popping */
  for(const a of this.anims){const u=Math.min(1,a.t/.24),e=1-Math.pow(1-u,3),w=TW*s;
   const m=a.t>.24?Math.min(1,(a.t-.24)/.12):0,gap=w*.5*(1-m*m);
   const lx=lerp(a.l.x0,a.mx-w/2-gap,e),rx=lerp(a.r.x0,a.mx-w/2+gap,e);
   const ly=lerp(a.l.y0,a.my,e)-Math.sin(u*Math.PI)*22,ry=lerp(a.r.y0,a.my,e)-Math.sin(u*Math.PI)*22;
   const sc=1+.12*e+.15*m,al=1-m*.5;g.globalAlpha=al;
   drawTile(g,a.l.k,a.l.v,lx,ly,s,{sc,rot:-.12*Math.sin(u*Math.PI),glow:true});drawTile(g,a.r.k,a.r.v,rx,ry,s,{sc,rot:.12*Math.sin(u*Math.PI),glow:true});g.globalAlpha=1}
  for(const q of this.sp){const u=q.t/q.life,k=Math.sin(Math.min(1,u*1.2)*Math.PI);star(g,q.x,q.y,q.r*k,q.rot+q.t*4,q.c)}
  this.fx.draw(g);
  if(point>=0){const u=T[point];hand(g,u.X+TW*s/2,u.Y+TH*s*.6,Math.max(0,Math.sin(t*5)))}
  /* messages live in the strip between the table and the dock */
  this.chips=[];
  if(this.dead&&!this.over&&!this.winT){const cs=[];if(this.uses.undo>0&&this.hist.length)cs.push({t:'Undo',w:84,p:1,fn:()=>this.undo()});
   if(this.uses.shuf>0)cs.push({t:'Shuffle',w:92,p:!cs.length,fn:()=>this.shuffle()});
   cs.push(this.arc?{t:'Give up',w:90,fn:()=>{this.over=true;AP.arcade.end(false)}}:{t:'Restart',w:90,p:!cs.length,fn:()=>this.setup()});
   g.fillStyle='rgba(22,16,48,.92)';rr(g,8,ZONE-2,LW-16,66,16);g.fill();g.strokeStyle='#ff6b81';g.lineWidth=2;rr(g,8,ZONE-2,LW-16,66,16);g.stroke();
   label(g,this.deadWhy,LW/2,ZONE+12,14,'#fff','',0);
   let tw=-8;for(const c of cs)tw+=c.w+8;let x=LW/2-tw/2;
   for(const c of cs){c.x=x+c.w/2;c.y=ZONE+42;x+=c.w+8;const pu=c.p?1+.03*Math.sin(t*5):1;g.save();g.translate(c.x,c.y);g.scale(pu,pu);g.fillStyle='rgba(0,0,0,.35)';rr(g,-c.w/2,-14,c.w,34,12);g.fill();g.fillStyle=c.p?'#ff4f6d':'#efe7d3';rr(g,-c.w/2,-17,c.w,34,12);g.fill();label(g,c.t,0,.5,16,c.p?'#fff':'#2b1d3a','',0);g.restore()}
   this.chips=cs}
  else if(this.tip&&!this.over&&!this.winT){const a=clamp(Math.min((t-1)*3,(this.N-this.left>=4?0:14-t)*1.5),0,1),L=this.tip;
   if(a>0){g.globalAlpha=a;g.fillStyle='rgba(22,16,48,.84)';rr(g,22,ZONE+4,LW-44,L[1]?50:32,14);g.fill();
    L.forEach((ln,k)=>ln&&label(g,ln,LW/2,ZONE+19+k*20,14.5,k?'#ffe6a8':'#fff','',0));g.globalAlpha=1}}
  g.restore();
  this.fxS.draw(g);
  if(t<1.4){const a=clamp((1.4-t)*2.5,0,1),z=1+Math.max(0,.25-t)*2.4;g.globalAlpha=a;g.save();g.translate(LW/2,330);g.scale(z,z);label(g,this.arc?'Clear the table!':'Level '+this.level,0,0,this.arc?36:46,'#fff','#2b1d3a',9);g.restore();g.globalAlpha=1}
  if(this.winT>0){const u=clamp(this.winT/.35,0,1),z=.5+smooth(u)*.5+Math.max(0,.2-Math.abs(this.winT-.35))*.8;g.globalAlpha=u;g.save();g.translate(LW/2,330);g.scale(z,z);label(g,'Table cleared!',0,0,40,'#ffd23f','#2b1d3a',8);g.restore();g.globalAlpha=1}
 },
 /* animated card for the menu (320x180): two strawberry tiles are picked, fly together and pop */
 art(g,t){cloth(g,320,180,.7);const vg=g.createRadialGradient(160,80,30,160,80,220);vg.addColorStop(0,'rgba(255,230,180,.08)');vg.addColorStop(1,'rgba(0,0,20,.35)');g.fillStyle=vg;g.fillRect(0,0,320,180);
  const P=3.8,u=(t%P)/P,s=.8,w=TW*s;
  const pile=[[0,0,0,3],[2,0,0,1],[4,0,0,5],[6,0,0,2],[8,0,0,0],[0,2,0,6],[2,2,0,4],[4,2,0,1],[6,2,0,7],[8,2,0,9],[0,4,0,2],[2,4,0,11],[4,4,0,10],[6,4,0,6],[8,4,0,3],[3,1,1,8],[5,1,1,0],[3,3,1,5],[5,3,1,12]];
  const A=4,B=16,gone=u>.5;
  const px=160-(8*HX+TW)*s/2,py=34;
  const live=pile.filter((q,i)=>!(gone&&(i===A||i===B)));
  const pos=q=>[px+q[0]*HX*s,py+(q[1]*HY-q[2]*LZ)*s];
  for(const q of live){const i=pile.indexOf(q);const[x,y,z,k]=q;
   const covered=live.some(o=>o[2]>z&&Math.abs(o[0]-x)<2&&Math.abs(o[1]-y)<2);
   const lt=live.some(o=>o[2]===z&&o[1]===y&&o[0]===x-2),rt=live.some(o=>o[2]===z&&o[1]===y&&o[0]===x+2);
   const sel=(i===A&&u>.12)||(i===B&&u>.28)?1:0;const[X,Y]=pos(q);
   drawTile(g,k,0,X,Y-sel*4,s,{dim:covered?1:lt&&rt?.5:0,sel,glow:sel>0})}
  if(gone&&u<.66){const f=clamp((u-.5)/.1,0,1),e=1-Math.pow(1-f,3),[ax,ay]=pos(pile[A]),[bx,by]=pos(pile[B]);
   const mx=(ax+bx)/2,my=Math.min(ay,by)-10,m=u>.6?clamp((u-.6)/.06,0,1):0,gap=w*.5*(1-m*m);
   drawTile(g,0,0,lerp(bx,mx-gap,e),lerp(by,my,e),s,{sc:1+.15*m,glow:true});drawTile(g,0,0,lerp(ax,mx+gap,e),lerp(ay,my,e),s,{sc:1+.15*m,glow:true})}
  const [ax,ay]=pos(pile[A]),[bx,by]=pos(pile[B]),cx=(ax+bx)/2+w/2,cy=Math.min(ay,by)+12;
  if(u>.66&&u<.92){const k=(u-.66)/.26;for(let i=0;i<8;i++){const an=i*.8+.3,d=10+k*44;star(g,cx+Math.cos(an)*d,cy+Math.sin(an)*d*.7-k*12,6.5*Math.sin(k*Math.PI),t*3+i,i%2?'#fff':'#ffd2d8')}
   g.globalAlpha=1-k;g.strokeStyle='#fff';g.lineWidth=3*(1-k)+.5;g.beginPath();g.arc(cx,cy,10+k*30,0,TAU);g.stroke();g.globalAlpha=1}
  if(u<.45){const tx=u<.28?pile[A]:pile[B],[hx,hy]=pos(tx);hand(g,hx+w/2,hy+TH*s*.6,Math.max(0,Math.sin(t*8)))}
  if(u>.95){g.fillStyle=`rgba(29,75,87,${(u-.95)/.05})`;g.fillRect(0,0,320,180)}
 }
};
AP.register('tray',Game,{title:'Tray Bien',blurb:"Café tile-pair solitaire. Treats are stacked in layers; a tile is free when nothing sits on it and its left or right side is open. Tap two free matching treats to clear them. Every treat comes in fours, so choose which two to pair. Hint, Shuffle and Undo help when you're stuck.",big:true});
})();
