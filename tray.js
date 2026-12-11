'use strict';
/* TRAY BIEN: tap free tiles off a layered pile into a seven-slot tray. Three alike in the tray pop.
   Fill the tray without a triple and the service is over. */
(()=>{
const{LW,LH,TAU,rand,clamp,lerp,smooth,store,shade,rr,dot,ell,label,sprite,blit,sfx,FX,modal,closeModal,hud,setSub,setPill,dock,dockSet}=AP;

/* ---- own little synth (core only exposes fixed tones); respects the shell's mute switch ---- */
let AC=null;
function snd(f,d,type='sine',v=.05,f2=0,delay=0){if(store.get('mute',false))return;try{AC=AC||new(window.AudioContext||window.webkitAudioContext)();if(AC.state==='suspended')AC.resume();const t=AC.currentTime+delay,o=AC.createOscillator(),gn=AC.createGain();o.type=type;o.frequency.setValueAtTime(f,t);if(f2)o.frequency.exponentialRampToValueAtTime(f2,t+d);gn.gain.setValueAtTime(v,t);gn.gain.exponentialRampToValueAtTime(.0001,t+d);o.connect(gn).connect(AC.destination);o.start(t);o.stop(t+d+.03)}catch(e){}}
const S={
 tap:()=>{snd(760,.045,'triangle',.05,520);snd(1900,.02,'sine',.015)},
 land:i=>{snd(300+i*22,.07,'sine',.07,200+i*14);snd(1300+i*40,.025,'triangle',.012)},
 chime:c=>{const b=[523,587,659,740,784,880,988,1047][Math.min(c,7)];[1,1.26,1.5,2].forEach((m,i)=>snd(b*m,.18,'triangle',.045,0,i*.055));snd(b*4,.3,'sine',.018,0,.22)},
 pop:()=>{snd(980,.07,'sine',.08,240);snd(160,.05,'square',.02,90)},
 nope:()=>snd(175,.1,'square',.035,120),
 warn:()=>{snd(300,.1,'square',.028,280);snd(250,.16,'square',.028,230,.12)},
 flip:()=>snd(1250,.05,'triangle',.03,760),
 whoosh:()=>snd(280,.26,'sine',.045,1000),
 back:()=>snd(950,.2,'sine',.045,320),
 park:()=>{snd(520,.08,'triangle',.05,780);snd(780,.1,'triangle',.04,1040,.07)}
};

/* ================= baked levels =================
   Made offline: tile positions laid out in layers, a removal order simulated, and icons dealt three at a time along that
   order so that following it never holds more than H tiles in the tray; checked by a solver, then picked from many
   candidates by scripted careless / careful players. Per level: cap digit, then 5 chars per tile:
   x (half-cells x2), y (half-cells x4), layer, icon, flags (1 face-down, 2 side stack). */
const BAKE=/*BAKE*/["7-##$#1##%#5##%#)+#$#-+#%#1+###5+#$#9+###)3###-3###13#$#53#$#93#%#-;###1;#$#5;#%#5/$%#17$##",
 "7)##%#-####1##&#5##$#9##$#)+#&#-+#&#1+###5+#$#9+###)3#$#-3#&#13###53#%#93#&#+/$##7/$%#/'$$#3'$##+'$&#7'$$#",
 "7)##%#-####5##&#9##%#)+###-+#$#1+#'#5+#'#9+#%#)3#'#-3###13###53#$#93#$#-;#%#1;#'#5;#'#/'$##3'$&#+7$##77$$#+'$$#7'$$#+/$&#7/$%#/7$'#37$%#",
 "7'##%#+##%#/##&#3##$#7##%#;##'#'+###++###/+#'#3+#&#7+#(#;+#&#'3#&#+3#$#/3###33#$#73#&#;3#&#)'$(#9'$$#-/$$#5/$##1/$(#1'$###*#'%#-$(%#0%(%?*#$%?-$#%?0%(%",
 "7'####+####/##&#3##(#7####;##$#'+#%#;+#%#'3###;3#$#';#&#;;###'C#'#+C#'#/C#'#3C#%#7C#&#;C#%#)/$'#9/$)#1'$&#-'$&#5'$$#)?$(#9?$$#1?$%#-?$)#5?$$#)'$$#9'$###5#(%#8$'%#;%&%?5#%%?8$'%?;%)%",
 "7)##&#-##&#1##'#5##%#9##'#)+#(#-+#)#1+#&#5+#)#9+#)#)3#%#-3#'#13#%#53###93#%#);#$#-;#(#1;#$#5;###9;#&#)C#(#-C#(#1C#$#5C#$#9C#)#)K#$#-K#'#1K#%#5K###9K#&#1?$)#)/$$#9/$(#1'$'##9#)%#<$#%#?%%%#B&&%?9#(%?<$#%??%'%?B&#%",
 "7)##)#-##*#1##&#5##'#9##*#)+###-+#'#1+#%#5+#'#9+#(#)3#'#-3#*#13#(#53#*#93###);#$#-;#&#1;#$#5;#&#9;#%#)C###-C###1C#&#5C#)#9C#'#)K#&#9K#*#)S#(#9S#%#+;$$#7;$'#+C$)#7C$%##:#)%#=$)%#@%(%#C&(%#F'&%#I(#%?:#)%?=$(%?@%%%?C&#%?F'*%?I(%%",
 "7-##(#1##(#5##&#)+#'#-+#&#1+#(#5+#)#9+#$#)3#(#-3#(#13#$#53#&#93#%#);#'#-;#&#1;###5;#%#9;#)#)C#'#-C#$#1C#%#5C#*#9C#*#)K###-K#'#1K#*#5K#'#9K#$#-S###1S#&#5S#(#+/$'#7/$&#+G$)#7G$%#+?$###:#)%#=$%%#@%*%#C&$%#F'*%#I()%?:#)%?=$%%?@%$%?C&#%?F'*%?I(#%",
 "7)##*#-##$#5####9##&#)+#%#-+#$#1+#'#5+#)#9+#$#)3#(#-3#)#13#%#53#&#93#&#);#%#-;#'$1;#'#5;#&#9;#+#)C#&#-C#(#1C#(#5C#*#9C#$#-K#+#1K#)#5K#*#+'$##7'$'#/?$&#3?$*#+G$(#7G$%#/'$'#3'$##+7$+#77$'##2#%%#5$#%#8%$%#;&$%#>'(%#A((%#D)*%?2#%%?5$#%?8%)%?;&)%?>'*%?A()%?D)#%",
 "7/##*#3####++#$#/+#$#3+#&#7+#)#+3#*#/3#%#33#'#73#$#';#*$+;#+#/;#%#3;#)#7;#)#;;#&#+C#$#/C#+#3C#+#7C#%#+K#*$/K#&#3K###7K#$#/S#$#3S#$#-7$&#57$(#-/$)#5/$##)?$+#9?$'#1G$##1O$##1'$'#-?$&#5?$)#)/$%#9/$##-O$%#5O$+#1?$'##:#'%#=$(%#@%%%#C&$%#F'&%#I('%?:#$%?=$)%?@%*%?C&+%?F'*%?I((%",
 "7)##(#-##&#1##%#5##'#9##*#)+#&#-+#&#1+###5+#$#9+#$$)3#'#-3#$#13#,#53#&#93#)$);#,#-;#)#1;#+#5;#%#9;#+#)C#'#-C#'#1C#&#5C#)#9C#(#)K#,#-K#(#1K###5K#%#9K#$#+#$)#7#$*#+3$*#73$(#+K$$#7K$##++$$#7+$,#+C$+#7C$+#+;$##7;$'#+G%%##2#,%#5$%%#8%%%#;&)%#>')%#A((%#D)+%?2#,%?5$+%?8%(%?;&#%?>''%?A(#%?D)&%",
 "7'##&#+##(#/##,#3##%#7##$#;##*#'+#'#++#)#/+#,#3+#%#7+#($;+#(#+3#)#/3#)#33#,#73#$#/;#+#3;###+C#'#/C#'#3C#+#7C###'K#*#+K#'#/K#,#3K#)#7K###;K#*#'S#$#+S#$#/S###3S#&#7S#)#;S#%#/G$*#3G$+#//$)#3/$,#+/$'#7/$&#1/%%#1G%$##4#+%#7$%%#:%$%#=&+%#@'(%#C(,%#F)(%#I*%%#L+(%?4#&%?7$#%?:%#%?=&&%?@'*%?C(*%?F)+%?I*&%?L+'%",
 "7)##*#-##)$1##,#5##(#9##*#)+#$#-+#)#1+#(#5+#&#9+#&#)3#'#-3#*#13#)#53###93#(#);#,#-;#&#1;###5;#&#9;#'#)C###-C#*$1C#$#5C#%#9C###)K#$#-K#,#1K#)#5K#)#9K#'#)S#,#-S#$#1S#%#5S#,#9S#*#+C$'#7C$(#++$)#+K$$#7K$##+S$%#7S$+#+3$&#73$+#+#$(#7#$+##8#$%#;$+%#>%'%#A&%%#D'&%#G(%%#J)(%?8#+%?;$+%?>%*%?A&#%?D',%?G('%?J)%%",
 "7-##+#1####5##-#)+#$$-+#'#1+#%#5+#'#9+#%#)3#)#-3#)#13#(#53###93###);#,#-;#)#1;#&#5;#%#9;#+#)C#$#-C#,#1C#*$5C#&#9C#*#)K#*#-K#$$1K#%#5K#(#9K#+#-S#)#1S#$#5S#+#/O$-#3O$'#+7$'#77$*#//$*#3/$(#+/$(#7/$%#+G$$#7G$##+O$##7O$)#/?$(#3?$,#1O%+#1?%'##6#(%#9$,%#<%'%#?&-%#B',%#E(&%#H)#%#K**%?6#+%?9$)%?<%$%??&%%?B'&%?E(&%?H),%?K*&%",
 "6)##&#-####5##+#9##+#)+#)#-+#($1+#'#5+#*#9+#,$)3#(#-3#,#13#$#53#(#93###);#&#-;#'#1;#+#5;#&#9;#-#)C#,#-C#(#1C#%#5C#(#9C#'#)K#-#-K#(#1K#+#5K#,$9K#)#)S#)#-S#'#1S#%#5S#%#9S###-[###1[#-#5[#&#+#$'#7#$)#+S$*#7S$$#+3$)#73$$#++$*#7+$&#+C$&#7C$'#+K$%#7K$%##>#$%#A$-%#D%-%#G&%%#J',%#M(+%#P)+%?>#$%?A$-%?D%#%?G&,%?J'#%?M()%?P)$%",
 "7'####+##&#/##)#3##*#7##%#;##-#'+#%$;+#$#'3#-#;3#&#';#'#;;#($'C#'#;C#'#'K#+#;K#,#'S#-#;S#+#'[#)#+[#)#/[#-#3[#(#7[#'#;[###1W$*#-W$*#5W$+#)'$*#9'$)#)/$&#9/$&#)G$$#9G$%#-'$##5'$$#1'$)$)7$%#97$,#)?$*#9?$(#)O$'$9O$##+C%(#7C%*#+S%$#7S%'#+K%(#7K%(#/+%)#3+%-##<#+%#?$,%#B%%%#E&$%#H'+%#K(+%#N)&%#Q*'%?<#-%??$'%?B%&%?E&%%?H'#%?K('%?N)#%?Q*$%",
 "7)##)#-##%#1##&#5##$#9##.#)+#$#-+#+$1+#(#5+#-#9+#'#)3#(#-3#&#13#'#53###93#)#);#*#-;#*#1;#,#5;#*#9;#)$)C#%#-C#(#1C###5C#*#9C#*#)K#%#-K#(#1K#%#5K#,#9K#-#)S#)#-S#+#1S#)#5S###9S###)[#&#-[#-$1[#-#5[#)#9[###++$(#7+$$#+C$'#7C$&#+#$.#7#$-#+[$(#7[$,#+;$'#7;$+#+K$%##9#.%#<$.%#?%'%#B&&%#E'&%#H(+%#K)+%#N**%#Q+$%?9#'%?<$.%??%+%?B&$%?E'#%?H(-%?K)$%?N*.%?Q+%%",
 "6'##$#+##-#7##'#;##(#'+#%#++#'#/+#&#3+#+#7+#+#;+#*#'3#*#+3#-#/3#)$33#,#73#,#;3###';#)#+;#(#/;#-#3;#$#7;#,#;;###'C#)#+C#*#/C#+#3C#&#7C#$$;C#&#'K#,#+K#($/K###3K#+#7K#&#;K#,#+S##$/S#(#3S#,#7S#(#-7$'#57$##1/$%#-?$&#5?$'#)'$##9'$%#1O$'#-G$.#5G$*#)O$)#9O$%##0#*%#3$*%#6%-%#9&+%#<'-%#?(+%#B).%#E*.%#H+&%#K,.%#N--%?0#.%?3$$%?6%)%?9&)%?<'$%??(%%?B)(%?E*%%?H+.%?K,$%?N-'%",
 "7'##'#+##&#7##$#;##$#'+###++#%#/+#+#3+#(#7+#&#;+#-#'3#-#+3#*$/3#-#33#&#73#,#;3#(#';#(#+;#%#/;##$3;#+#7;#+#;;#,#'C#+#+C###/C#(#3C#)$7C#)#;C#'#'K#$#+K#+$/K#,#3K#&#7K#&#;K#'#+S#'#/S#(#3S#-#7S#%#)K$$#9K$*#1;$.#-+$-#5+$*#);$##9;$)#-C$(#5C$*#)#$-#9#$)#)3$.#93$,#13$&$1K$.#/G%%#3G%$#+/%)#7/%.#//%&#3/%&##6#'%#9$*%#<%#%#?&&%#B'*%#E(,%#H)+%#K*$%?6#.%?9$%%?<%.%??&%%?B',%?E(#%?H))%?K*'%",
 "7'##$#+##.#/##)#3##(#7##/#;##'#'+#'#++#$#/+###3+#)$7+#,#;+#.#'3#+#+3#%#/3#+$33#)#73#'#;3#%#';#,#+;#(#/;#(#3;#,#7;#&#;;#/#'C#&#+C#,#/C#'$3C#)#7C#/#;C#&#'K#+#+K#+#/K#)#3K#(#7K#%#;K#+#'S#.#+S#%#/S#-#3S#($7S#'#;S#'#-C$%#5C$)#-;$.#5;$$#1+$&#)K$##9K$##)+$'#9+$/#9S$,#)3$/#93$(#)#$/#9#$-#13$##1S$-##2#'%#5$'%#8%-%#;&$%#>'*%#A(*%#D)%%#G*.%#J+-%#M,*%?2##%?5$#%?8%$%?;&-%?>',%?A($%?D)+%?G*&%?J+.%?M,&%",
 "6)##+#-##-#5##,#9##/$)+#(#-+#(#1+###5+#'#9+#)#)3#'#-3#.#13#(#53#/#93#'$);#*#-;#&#1;#$#5;#(#9;##$)C#'#-C#&#1C#)#5C#$#9C#%#)K###-K#)#1K#'#5K#&#9K#.$)S#*#-S#-#1S#,#5S#-#9S#)$-[#&#1[#'#5[#&#+?$$#7?$,#/7$*#37$+#/W$+#3W$-#+7$$#77$%#/G$(#3G$##+G$/#7G$+#+/$,#7/$/#/'$%#3'$,#+O$(#7O$%#+W$/#7W$+#+'$,#7'$##1W%.##9#)%#<$*%#?%*%#B&)%#E'/%#H(.%#K).%#N*$%#Q+-%?9#*%?<$$%??%.%?B&%%?E'#%?H(%%?K)&%?N*+%?Q+-%",
 "7'##-#+##($/##.#3##)#7##,#;##$#'+#$#++#)#/+###3+###7+#$#;+#(#'3#.#+3#,#/3#$#33#.#73#(#;3#-#';#,$+;#.#/;#'$3;###7;#*#;;#+#'C#+#+C#,$/C#$$3C#,#7C#)#;C#(#'K#'#+K#*#/K#*#3K#%#7K#-#;K#-#'S#,#+S#%#/S#/#3S#*#7S#*#;S#-#1O$&#57$(#-?$'#5?$$#)/$)#9/$%#)7$+#97$/#1G$&#1?$(#)'$'#9'$*#-O$+#5O$%#-'$%#5'$)#)G$&#9G$.#1/$/##2#+%#5$'%#8%#%#;&/%#>'/%#A(%%#D)&%#G*)%#J++%#M,/%?2##%?5$'%?8%+%?;&-%?>'+%?A(+%?D)#%?G*.%?J+&%?M,&%",
 "7'##.#+##)#7####;##*$'+#/#++#+#/+#%#3+#.#7+#$#;+#.#'3#-#+3#(#/3#.#33#'#73#%#;3#$#';#)#+;#%#/;#+#3;#$#7;###;;#'$'C#%#+C#(#/C#&$3C#&#7C#-#;C#&#'K#$#+K#+#/K#)#3K#,$7K#,#;K#-#'S#(#+S#/#/S#/#3S#&#7S#*#;S#$#+[#$#/[#%#3[#)#7[#'#13$/#-K$##5K$'#);$##9;$-#1C$+#)#$(#9#$'#1S$%#-[$,#5[$+#)+$'#9+$*#)3$*#93$*#1;$##/?%,#3?%*##5#.%#8$.%#;%/%#>&/%#A',%#D((%#G)%%#J*%%#M+/%#P,-%#S-&%?5#,%?8$(%?;%%%?>&&%?A'/%?D()%?G)#%?J*)%?M+/%?P,+%?S--%",
 "6'##(#+##+#7##&#;##'#'+###++#/#/+#*#3+#$#7+#-#;+#/#'3###+3#+#/3#)#33#$#73#(#;3#&#';#'#+;#/$/;###3;#'$7;#%#;;#(#'C#,#+C#.#/C#$#3C#*#7C#&#;C#/#'K#,#+K#,#/K#&#3K#,$7K#%#;K#%$'S#)#+S#/#/S#$#3S#+#7S#.$;S#(#+[###/[#.#3[#*#7[#*#+G$)#7G$.#/G$(#3G$+#+7$-#77$+#'/$+#;/$&#+'$-#7'$%#'G$%#;G$'#+W$%#7W$$#/7$&#37$&#)K%$#9K%.#)3%##93%)##7#-%#:$-%#=%*%#@&&%#C',%#F(#%#I)'%#L*-%#O+(%#R,)%?7#&%?:$*%?=%#%?@&#%?C')%?F(,%?I)#%?L*.%?O+/%?R,'%",
 "7+##+#/##,#3##.#7##)#++#.#/+#'#3+#$#7+#-#'3#/#+3#$#/3#'#33#$#73#*#;3#&#';#/#+;#%$/;#(#3;##$7;#)#;;#($'C#.#+C#0#/C#*#3C#$#7C###;C#'#'K#,#+K#-#/K#&#3K#&#7K#&#;K#+#+S#+#/S#.#3S#-#7S#+#+[#&$/[#-#3[###7[#0$17$%#-W$##5W$.#-?$+#5?$)#1/$(#-/$)#5/$/#-G$/#5G$'#-'$0#5'$(#1?$,#)/$,#9/$,#-O$-#5O$)#)?$0#9?$%#1W$&#)7$'#97$%#+?%(##3#0%#6$$%#9%%%#<&%%#?'*%#B(*%#E)(%#H*'%#K+-%#N,*%#Q-#%#T.)%?3#$%?6$#%?9%#%?<&0%??'/%?B(/%?E)#%?H*,%?K+*%?N,+%?Q-.%?T.#%",
 "7'##)#+####/####3##,#7##-$;##(#'+#'$++#+$/+#-#3+###7+#-#;+#.#'3#$#+3#+#/3#-#33#(#73#*#;3#0#';###+;#/#/;#/#3;#.#7;#,#;;#%#'C#0#+C#'#/C#*#3C#(#7C#+#;C#/#'K###+K#*#/K#-#3K#&#7K#/#;K#,#'S#-$+S#'#/S#&#3S#$#7S#,#;S#)#'[#+#+[#)$/[#(#3[#$#7[#0#;[#+#+G$%#7G$*#/O$-#3O$(#''$'#;'$)#+7$*#77$##+W$*#7W$&#/?$$#3?$+#'O$%#;O$(#'?$0#;?$,#/'$&#3'$$#+'$%#7'$'#)+%%#9+%0##7#.%#:$(%#=%/%#@&/%#C''%#F(&%#I)(%#L*-%#O+$%#R,,%?7#'%?:$(%?=%)%?@&-%?C'0%?F('%?I))%?L*&%?O+%%?R,'%",
 "6'##+#+####/##%#3##+#7##'#;####'+#0#++#0#/+#(#3+#$#7+#(#;+#&#'3#,#+3#.#/3#*#33#+#73#'#;3#)#';#.#+;##$/;#&#3;#*#7;#%#;;#0#'C#/#+C#%#/C#($3C#,$7C#$$;C###'K#0#+K#(#/K#/#3K#%#7K#-#;K#.#'S#.#+S#&#/S#0#3S#/#7S#)#;S#&#'[#/$+[#$#/[#(#3[#'#7[#,#;[#,#)/$0#9/$.#1W$$#1O$/#-?$+#5?$+#)W$##9W$'#)O$*#9O$)#-/$$#5/$-#-G$/#5G$,#-7$*#57$'#-O$'#5O$+#1/$-#1'$###5#-%#8$,%#;%,%#>&)%#A'*%#D(,%#G)%%#J*$%#M+,%#P,)%#S-(%?5#-%?8$0%?;%0%?>&.%?A'0%?D()%?G)*%?J*&%?M+%%?P,&%?S--%",
 "7'##%#+##*#/##.#3####7##*#;##'#'+#&#++#(#/+###3+#,#7+#/#;+###'3#$#+3#)#/3#$#33#/#73#&#;3#$#';###+;#.$/;#'#3;#.$7;#%#;;#0#'C#*#+C#%#/C#$#3C#'#7C###;C#-#'K#0#+K#)$/K#/#3K#*#7K#-#;K#'#'S#-#+S###/S#.#3S#.#7S#*$;S#&#'[#)#+[#)#/[#0#3[#)#7[#&#;[#&#-+$/#5+$.#-3$(#53$'#-;$)#5;$(#-[$##5[$%#)#$'#9#$%#)C$##9C$0#1C$($1S$(#1#$/#)K$-#9K$##)S$%#9S$,#1K$&$/G%.#3G%*#+G%+#7G%(#+W%0##7#+%#:$*%#=%.%#@&%%#C'0%#F($%#I).%#L*/%#O+,%#R,$%?7#+%?:$%%?=%*%?@&,%?C',%?F(%%?I)*%?L*-%?O+,%?R,-%",
 "7'##)#+##,#7##'#;##0#'+#/#++#(#/+#(#3+#,#7+#)#;+#+#'3#'#+3#&#/3#$#33#*#73#-#;3#*$';#$#+;#$$/;#/$3;#-#7;#0$;;#+#'C###+C#0#/C#/#3C#*$7C#,#;C#/#'K#$#+K#'#/K#)#3K#.#7K#*#;K#/#'S#+#+S###/S#0#3S#0#7S#.#;S#+#+[#$#/[#*$3[#$#7[#,#/?$)#3?$##'O$(#;O$-#+7$%#77$&#/W$##3W$(#//$%#3/$$#+O$.#7O$.#+'$##7'$'#'/$&#;/$+#'?$$#;?$'#-3%(#53%-#1;%&#-+%-#5+%%#);%%#9;%,#1C%,#-S%.#5S%&##3#%%#6$,%#9%'%#<&'%#?',%#B(-%#E)%%#H*'%#K+#%#N,'%#Q-&%#T.+%?3#%%?6$)%?9%)%?<&$%??'%%?B(%%?E)*%?H*.%?K+0%?N,,%?Q-(%?T./%",
 "6'##.#+##%#/##)#3##/$7##,#;##$#'+#'#++#)#/+#-#3+#)#7+###;+#/#'3#$#+3#-#/3#-#33#*#73#%#;3#%#';#/#+;#&#/;#0#3;#&#7;#0#;;#(#'C#*#+C#-#/C#0$3C#$$7C#)#;C#)#'K#.#+K#+#/K#*#3K###7K#.#;K#/#'S#,#+S#$$/S###3S#'#7S#,#;S#*#'[#,$+[#+#/[#+$3[#&#7[#.#;[#(#1G$%#1O$.#17$##-O$&#5O$(#)'$(#9'$+#1W$-#)7$,#97$,#)G$'#9G$-#-/$(#5/$##-'$$#5'$(#-?$##5?$'#1'$'#1?$+#)W$/#9W$&#)O$)#9O$&#)?$)#9?$%##5#*%#8$$%#;%)%#>&0%#A'0%#D(*%#G))%#J**%#M+,%#P,0%#S-'%?5#-%?8$-%?;%,%?>&,%?A'*%?D(-%?G)+%?J**%?M+.%?P,%%?S-/%"]/*END*/;
const dec=c=>{let v=c.charCodeAt(0)-35;if(v>57)v--;return v};
function decode(s){const cap=+s[0],T=[];for(let i=1;i+4<s.length+0;i+=5)T.push({x:dec(s[i])/2,y:dec(s[i+1])/4,z:dec(s[i+2]),k:dec(s[i+3]),fd:dec(s[i+4])&1,st:(dec(s[i+4])&2)>>1});return{cap,T}}
function rng(seed){let a=seed>>>0;return()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
const EPS=1e-6;
function cover(T){for(const t of T){t.cov=[];t.cc=0}
 for(let i=0;i<T.length;i++)for(let j=0;j<T.length;j++){if(i===j)continue;const a=T[i],b=T[j];if(a.z>b.z&&Math.abs(a.x-b.x)<2-EPS&&Math.abs(a.y-b.y)<2-EPS){a.cov.push(j);b.cc++}}}
/* level number -> {cap,T} with the icon set and mirroring for that level (arcade passes its own random seed) */
function levelData(L,seed){const n=BAKE.length;let base=L,mir=false;
 if(L>n){base=n-9+((L-n-1)%10);mir=Math.floor((L-n-1)/10)%2===0}
 const R=rng(seed||L*7349+11);if(seed)mir=R()<.5;
 const d=decode(BAKE[Math.max(1,Math.min(n,base))-1]);
 /* icon sets: the first two levels always use the four plainest icons, later levels a seeded pick of all fourteen */
 let perm=[0,1,2,3,4,5,6,7,8,9,10,11,12,13];if(L>2||seed){for(let i=13;i>0;i--){const j=Math.floor(R()*(i+1));[perm[i],perm[j]]=[perm[j],perm[i]]}}
 for(const t of d.T){t.k=perm[t.k];if(mir)t.x=14-t.x}
 return d}

/* ================= rules on plain arrays (also used by the headless tests) =================
   A state: T tiles {k,cov,cc} plus alive[], ccs[] (live cover counts), cnt[] per icon in the tray, occ tray size, cap. */
function stateFrom(T,alive,trayKs,holdKs,cap){
 const n=T.length,items=T.map(t=>({k:t.k,cov:t.cov})),al=alive.slice(),cc=new Array(n).fill(0);
 for(let i=0;i<n;i++)if(al[i])for(const j of items[i].cov)cc[j]++;
 for(const k of holdKs){items.push({k,cov:[]});al.push(1);cc.push(0)}
 const cnt=new Array(16).fill(0);for(const k of trayKs)cnt[k]++;
 return{items,al,cc,cnt,occ:trayKs.length,cap,left:al.reduce((a,b)=>a+b,0)}}
function sPick(S,i){S.al[i]=0;S.left--;for(const j of S.items[i].cov)S.cc[j]--;const k=S.items[i].k;S.cnt[k]++;S.occ++;if(S.cnt[k]===3){S.cnt[k]=0;S.occ-=3;return 1}return S.occ>=S.cap?-1:0}
function sUnpick(S,i,r){const k=S.items[i].k;if(r===1){S.cnt[k]=2;S.occ+=2}else{S.cnt[k]--;S.occ--}S.al[i]=1;S.left++;for(const j of S.items[i].cov)S.cc[j]++}
function sFree(S){const f=[];for(let i=0;i<S.al.length;i++)if(S.al[i]&&!S.cc[i])f.push(i);return f}
/* depth-first search with a memo of dead positions. ok: a way through was found; cut: gave up (budget) */
function solve(S,budget){const dead=new Set(),n=S.al.length;let nodes=0;const path=[];
 const key=()=>{let s='';for(let i=0;i<n;i+=30){let v=0;for(let b=0;b<30&&i+b<n;b++)v=v*2+S.al[i+b];s+=v.toString(36)+','}return s};
 const sc=i=>S.cnt[S.items[i].k]*10+S.items[i].cov.length;
 function rec(){if(!S.left)return true;if(++nodes>budget)return false;const k=key();if(dead.has(k))return false;
  const f=sFree(S).sort((a,b)=>sc(b)-sc(a));
  for(const i of f){const r=sPick(S,i);if(r>=0){path.push(i);if(rec())return true;path.pop()}sUnpick(S,i,r);if(nodes>budget)return false}
  dead.add(k);return false}
 const ok=rec();return{ok,cut:!ok&&nodes>budget,nodes,path:ok?path:null}}
/* how a careful player rates taking item i: completes a triple, makes a pair, what it uncovers, how full the tray gets.
   seen(j) says whether the player can see item j's icon (face-down tiles cannot be read) */
function rate(S,i,seen){const k=S.items[i].k,cap=S.cap;
 if(S.cnt[k]===2)return 1000;
 if(S.occ+1>=cap)return -1e9;
 const U=[];for(const j of S.items[i].cov)if(S.al[j]&&S.cc[j]===1)U.push(j);
 const av=new Array(16).fill(0);for(let j=0;j<S.al.length;j++)if(j!==i&&S.al[j]&&(!S.cc[j]||U.includes(j))&&seen(j))av[S.items[j].k]++;
 const c2=S.cnt.slice();c2[k]++;let can=false;for(let q=0;q<16;q++)if(c2[q]===2&&av[q]>=1)can=true;
 if(S.occ+1===cap-1&&!can)return -1e6;
 let s=S.cnt[k]===1?40:-6-7*S.occ;
 if(c2[k]===2&&av[k]>=1)s+=30;else if(c2[k]===1&&av[k]>=2)s+=18;else if(c2[k]===1&&av[k]===1)s+=6;
 for(const j of U){s+=3;if(seen(j)&&c2[S.items[j].k]>0)s+=10*c2[S.items[j].k]}
 if(S.occ+1>=cap-2&&!can)s-=60;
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
];
/* ================= sprites ================= */
const HX=23,HY=25,TW=46,TH=50,DEP=7,LZ=4,TR=10;
const SP={};
function iconSpr(k){return SP['i'+k]||(SP['i'+k]=sprite(40,40,20,20,g=>ICN[k].d(g),3))}
function bodySpr(){return SP.body||(SP.body=sprite(TW+2,TH+DEP+2,1,1,g=>{
 g.fillStyle='#7b5230';rr(g,0,DEP,TW,TH,TR);g.fill();
 const sd=g.createLinearGradient(0,TH-6,0,TH+DEP);sd.addColorStop(0,'#d3a46d');sd.addColorStop(1,'#a8743f');g.fillStyle=sd;rr(g,.6,DEP-.6,TW-1.2,TH,TR);g.fill();
 const fc=g.createLinearGradient(0,0,0,TH);fc.addColorStop(0,'#fffdf7');fc.addColorStop(1,'#f3e3c4');g.fillStyle=fc;rr(g,0,0,TW,TH,TR);g.fill();
 g.fillStyle='rgba(255,255,255,.95)';rr(g,5,2.2,TW-10,3,1.5);g.fill();
 g.strokeStyle='rgba(150,105,60,.4)';g.lineWidth=1.1;rr(g,1.5,1.5,TW-3,TH-3,TR-1.5);g.stroke();
 g.strokeStyle='rgba(70,40,20,.65)';g.lineWidth=1.4;rr(g,0,0,TW,TH+DEP,TR);g.stroke()}))}
function backSpr(){return SP.back||(SP.back=sprite(TW+2,TH+DEP+2,1,1,g=>{
 g.fillStyle='#7b5230';rr(g,0,DEP,TW,TH,TR);g.fill();g.fillStyle='#a8743f';rr(g,.6,DEP-.6,TW-1.2,TH,TR);g.fill();
 const fc=g.createLinearGradient(0,0,0,TH);fc.addColorStop(0,'#4fb9b0');fc.addColorStop(1,'#2f8b88');g.fillStyle=fc;rr(g,0,0,TW,TH,TR);g.fill();
 g.save();rr(g,3,3,TW-6,TH-6,TR-3);g.clip();g.fillStyle='rgba(255,255,255,.12)';for(let i=-4;i<8;i++){g.beginPath();g.moveTo(i*9,0);g.lineTo(i*9+5,0);g.lineTo(i*9+5+TH,TH);g.lineTo(i*9+TH,TH);g.fill()}g.restore();
 g.strokeStyle='#e9fff9';g.lineWidth=1.6;g.setLineDash([3,3]);rr(g,4.5,4.5,TW-9,TH-9,TR-4);g.stroke();g.setLineDash([]);
 label(g,'?',TW/2,TH/2+1.5,25,'#fff','#1f5f5c',5);
 g.fillStyle='rgba(255,255,255,.55)';rr(g,5,2.2,TW-10,3,1.5);g.fill();
 g.strokeStyle='rgba(30,40,40,.7)';g.lineWidth=1.4;rr(g,0,0,TW,TH+DEP,TR);g.stroke()}))}
function dimSpr(){return SP.dim||(SP.dim=sprite(TW+2,TH+DEP+2,1,1,g=>{g.fillStyle='rgba(32,22,58,.52)';rr(g,0,0,TW,TH+DEP,TR);g.fill()}))}
function glowSpr(){return SP.glow||(SP.glow=sprite(TW+24,TH+DEP+24,12,12,g=>{for(let i=10;i>0;i--){g.fillStyle=`rgba(255,240,170,${.05})`;rr(g,-i,-i,TW+2*i,TH+DEP+2*i,TR+i);g.fill()}}))}
function shadowSpr(){return SP.sh||(SP.sh=sprite(TW+20,TH+DEP+20,10,10,g=>{for(let i=0;i<7;i++){g.fillStyle='rgba(20,10,30,.07)';rr(g,-i+2,-i+5,TW+2*i-2,TH+DEP+2*i-4,TR+i);g.fill()}}))}
/* one tile at its face's top-left (x,y), size factor s. o: dim (0..1), mini (icon peeks from the top strip), back (face down), flip 0..1 */
function drawTile(g,k,x,y,s,o){o=o||{};const w=TW*s,h=(TH+DEP)*s;let sx=1,back=o.back;
 if(o.flip>0){const f=o.flip;sx=Math.abs(Math.cos(f*Math.PI));back=f<.5?1:0;if(sx<.02)return}
 const sc=o.sc||1;g.save();g.translate(x+w/2,y+h/2);g.scale(sx*sc,sc);if(o.rot)g.rotate(o.rot);g.translate(-w/2,-h/2);
 if(o.shadow!==false)blit(g,shadowSpr(),0,0,s);
 if(o.glow)blit(g,glowSpr(),0,0,s);
 if(back)blit(g,backSpr(),0,0,s);
 else{blit(g,bodySpr(),0,0,s);
  /* a covered tile shows its icon small, wherever part of it can still be seen */
  let isz=.95,ix=w/2,iy=TH*s/2;
  if(o.mini){isz=.42;iy=7.6*s}else if(o.q!=null&&o.q>=0){isz=.5;ix=(o.q&1?.75:.25)*w;iy=(o.q&2?.74:.27)*TH*s}
  if(isz>.9){g.fillStyle=ICN[k].c+'2a';dot(g,ix,iy,15.5*s)}else if(!o.mini){g.fillStyle='rgba(255,255,255,.7)';dot(g,ix,iy,8.5*s)}
  blit(g,iconSpr(k),ix,iy,s*isz)}
 if(o.dim>0){g.globalAlpha=o.dim;blit(g,dimSpr(),0,0,s);g.globalAlpha=1}
 if(o.flash>0){g.globalAlpha=o.flash;g.fillStyle='#fff';rr(g,0,0,w,TH*s,TR*s);g.fill();g.globalAlpha=1}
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
/* the wooden serving tray; n slots centred on cx; danger 0..1 tints the well */
const SLOT=50,TRY=660,TS=.92;
function trayArt(g,cx,cy,n,danger,t,sc=1){const w=n*SLOT*sc,x0=cx-w/2,h=58*sc;
 g.fillStyle='rgba(10,8,25,.35)';rr(g,x0-22*sc,cy-h/2-6*sc,w+44*sc,h+24*sc,20*sc);g.fill();
 const wd=g.createLinearGradient(0,cy-h/2-10*sc,0,cy+h/2+10*sc);wd.addColorStop(0,'#d99a5a');wd.addColorStop(1,'#a2642f');g.fillStyle=wd;rr(g,x0-20*sc,cy-h/2-10*sc,w+40*sc,h+20*sc,18*sc);g.fill();
 g.strokeStyle='#6e3f1c';g.lineWidth=2*sc;g.stroke();
 g.fillStyle='rgba(255,230,190,.5)';rr(g,x0-12*sc,cy-h/2-7.5*sc,w+24*sc,3*sc,1.5*sc);g.fill();
 for(const hx of[x0-13*sc,x0+w+13*sc]){g.fillStyle='#5a3216';rr(g,hx-4*sc,cy-12*sc,8*sc,24*sc,4*sc);g.fill();g.fillStyle='rgba(0,0,0,.25)';rr(g,hx-4*sc,cy-12*sc,8*sc,6*sc,3*sc);g.fill()}
 const wl=g.createLinearGradient(0,cy-h/2,0,cy+h/2);wl.addColorStop(0,'#55331b');wl.addColorStop(1,'#6e4524');g.fillStyle=wl;rr(g,x0-3*sc,cy-h/2,w+6*sc,h,12*sc);g.fill();
 if(danger>0){g.fillStyle=`rgba(255,60,80,${danger*(.28+.16*Math.sin(t*12))})`;rr(g,x0-3*sc,cy-h/2,w+6*sc,h,12*sc);g.fill()}
 for(let i=0;i<n;i++){const sx=x0+i*SLOT*sc+SLOT*sc/2;g.fillStyle='rgba(0,0,0,.22)';rr(g,sx-21*sc,cy-24*sc,42*sc,48*sc,9*sc);g.fill();g.fillStyle='rgba(255,220,170,.1)';rr(g,sx-21*sc,cy+19*sc,42*sc,5*sc,2.5*sc);g.fill()}}

const ICON={undo:'<path d="M9 6.5L4.5 11 9 15.5" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M5.5 11H14a5 5 0 0 1 0 10h-3.5" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/>',
 shuf:'<path d="M3.5 7h3.5c4.5 0 5.5 10 10 10h3.5M3.5 17h3.5c4.5 0 5.5-10 10-10h3.5" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/><path d="M18 4l3 3-3 3M18 14l3 3-3 3" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>',
 pop:'<rect x="3" y="13" width="5" height="7" rx="1.5" fill="currentColor"/><rect x="9.5" y="13" width="5" height="7" rx="1.5" fill="currentColor"/><rect x="16" y="13" width="5" height="7" rx="1.5" fill="currentColor" opacity=".45"/><path d="M8.5 9.5L12 4l3.5 5.5" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>'};
const TIPS={1:['Tap a tile to send it to the tray.','Three alike in the tray pop. Clear the table!'],
 2:['Dim tiles are covered.','Take the tiles on top first to free them.'],
 3:['The tray holds 7. Fill it with no three','alike and the service is over.'],
 4:['Side stacks: only the front tile is free.','The icons peeking out show what is next.'],
 6:['Stuck? Undo, Shuffle, and Pop-out','(parks 3 tray tiles aside) are below.'],
 9:['Tiles with a ? turn face up','once nothing covers them.'],
 15:['Short tray tonight: only 6 slots.','Keep it tidy.']};
const HOLD=[150,200,250],HOLDY=594;

const Game={
 _decode:decode,_levelData:levelData,_stateFrom:stateFrom,_solve:solve,_rate:rate,_pick:sPick,_unpick:sUnpick,_free:sFree,_cover:cover,_BAKE:BAKE,
 bestLine(){const m=store.get('trayStars',{});let n=0;for(const k in m)n+=m[k];return n?'★ '+n:''},
 begin(arc){this.arc=arc||null;this.level=arc?Math.min(3+(arc.round||1),9):store.get('trayLevel',1);this.seed=arc?1+Math.floor(Math.random()*1e6):0;this.setup()},
 setup(){
  const d=levelData(this.level,this.seed);this.cap=d.cap;this.T=d.T;cover(this.T);
  const T=this.T;for(const t of T){t.alive=true;t.seen=!t.fd;t.pop=0;t.wig=0;t.flip=0;t.hl=0;t.flash=0;t.ret=null;t.ap=0;t.by=[]}
  for(let i=0;i<T.length;i++)for(const j of T[i].cov)T[j].by.push(i);
  this.fit();
  /* drawing order: lower layers first, then top to bottom */
  this.ord=T.map((_,i)=>i).sort((a,b)=>T[a].z-T[b].z||T[a].y-T[b].y||T[a].x-T[b].x);
  T.forEach(t=>t.ap=-(t.z*.07+(t.y/20)*.25));
  Object.assign(this,{tm:0,over:false,done:false,winT:0,loseT:0,why:'',tray:[],hold:[null,null,null],popping:[],hist:[],idle:0,combo:0,lastPop:-9,triples:0,
   dirty:true,dead:false,deadWhy:'',hint:-1,shake:0,warned:false,dangerT:0,chips:[],slideT:0,used:0,tipT:0,dangerTip:0,stuckT:0});
  this.fx=new FX();this.fxS=new FX();this.sp=[];this.qdirty=1;
  const u=this.arc?{undo:1,shuf:1,pop:1}:{undo:this.level<=10?3:2,shuf:1,pop:1};this.uses=u;
  hud('Tray Bien','','');
  dock([{id:'undo',label:'Undo',icon:ICON.undo,n:u.undo,fn:()=>this.undo(),aria:'Return the last tile to the table'},
   {id:'shuf',label:'Shuffle',icon:ICON.shuf,n:u.shuf,fn:()=>this.shuffle(),aria:'Shuffle the icons on the table'},
   {id:'pop',label:'Pop-out',icon:ICON.pop,n:u.pop,fn:()=>this.popOut(),aria:'Move three tray tiles to a side holder'}]);
  this.tip=!this.arc?TIPS[this.level]||(this.cap===6?['Short tray: only 6 slots.','']:null):null;
  this.left=T.length;this.N=T.length;
 },
 fit(){const T=this.T;let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9;
  for(const t of T){const X=t.x*HX,Y=t.y*HY-t.z*LZ;x0=Math.min(x0,X);x1=Math.max(x1,X);y0=Math.min(y0,Y);y1=Math.max(y1,Y)}
  const w=x1-x0+TW,h=y1-y0+TH+DEP,s=Math.min(1.35,384/w,(566-70)/h);this.bs=s;
  const ox=200-w*s/2-x0*s,oy=70+((566-70)-h*s)/2-y0*s;
  for(const t of T){t.X=ox+t.x*HX*s;t.Y=oy+(t.y*HY-t.z*LZ)*s}},
 /* ---- logic ---- */
 trayKs(){return this.tray.map(e=>e.k)},
 cntOf(k){let n=0;for(const e of this.tray)if(e.k===k)n++;return n},
 slotX(i){return 200+(i-(this.cap-1)/2)*SLOT},
 snap(){this.hist.push({al:this.T.map(t=>t.alive),tray:this.tray.map(e=>({tid:e.tid,k:e.k})),hold:this.hold.map(e=>e&&{tid:e.tid,k:e.k})});if(this.hist.length>60)this.hist.shift()},
 /* which quarter of a covered tile is still in view (-1: none covered, show the icon whole) */
 quad(t){if(t.st||!t.cc)return -1;let m=0;for(const j of t.by){const u=this.T[j];if(!u.alive)continue;
   for(let q=0;q<4;q++){const qx=t.x+(q&1),qy=t.y+(q&2?1:0);if(u.x<qx+1-EPS&&u.x+2>qx+EPS&&u.y<qy+1-EPS&&u.y+2>qy+EPS)m|=1<<q}}
  if(!m)return -1;for(const q of[0,1,2,3])if(!(m&1<<q))return q;return -2},
 freeTile(i){const t=this.T[i];return t.alive&&t.cc===0},
 hitTile(p){for(let q=this.ord.length-1;q>=0;q--){const i=this.ord[q],t=this.T[i];if(!t.alive)continue;const s=this.bs;if(p.x>=t.X-2&&p.x<=t.X+TW*s+2&&p.y>=t.Y-2&&p.y<=t.Y+(TH+DEP)*s+2)return i}return -1},
 down(p){if(this.over||this.winT||this.tm<.35)return;this.idle=0;
  for(const c of this.chips)if(Math.abs(p.x-c.x)<=c.w/2+4&&Math.abs(p.y-c.y)<=23){sfx.tap();c.fn();return}
  for(let s=0;s<3;s++){const e=this.hold[s];if(e&&!e.fly&&Math.abs(p.x-HOLD[s])<25&&Math.abs(p.y-HOLDY)<28){this.takeHold(s);return}}
  const i=this.hitTile(p);if(i<0)return;
  const t=this.T[i];if(t.cc>0){this.refuse(i);return}
  this.take(i)},
 refuse(i){const t=this.T[i];t.wig=1;S.nope();for(const j of t.by)if(this.T[j].alive)this.T[j].hl=1},
 take(i){const t=this.T[i],s=this.bs;this.snap();S.tap();
  t.alive=false;this.left--;this.qdirty=1;
  for(const j of t.cov){const u=this.T[j];u.cc--;if(!u.cc&&u.alive)this.freed(u)}
  const e={tid:i,k:t.k,x:t.X+TW*s/2,y:t.Y+(TH+DEP)*s/2,sc:s,fly:{t:0,d:.3,x0:t.X+TW*s/2,y0:t.Y+(TH+DEP)*s/2,s0:s,r:rand(-.5,.5)},land:0};
  this.insert(e)},
 freed(u){if(!u.seen){u.seen=true;u.flip=.001;S.flip()}else{u.pop=1}u.flash=.6},
 takeHold(s){const e=this.hold[s];this.snap();this.hold[s]=null;S.tap();e.fly={t:0,d:.26,x0:e.x,y0:e.y,s0:e.sc,r:0};this.insert(e)},
 insert(e){if(this.slideT>0){this.slideT=0;this.reslot()}
  let idx=this.tray.length;for(let q=this.tray.length-1;q>=0;q--)if(this.tray[q].k===e.k){idx=q+1;break}
  this.tray.splice(idx,0,e);this.reslot();
  const same=this.tray.filter(x=>x.k===e.k);this.dirty=true;this.idle=0;
  if(same.length===3){for(const x of same){x.px=this.slotX(x.si);x.match=1}
   this.tray=this.tray.filter(x=>x.k!==e.k);this.popping.push({ents:same,t:0,ph:0});this.slideT=.001;this.triples++}
  else if(this.tray.length>=this.cap){this.over=true;this.loseT=.001;this.why='full'}},
 reslot(){this.tray.forEach((x,q)=>x.si=q)},
 undo(){if(this.winT||this.uses.undo<=0||!this.hist.length||this.popping.length){S.nope();return}
  const h=this.hist.pop();this.restore(h);dockSet('undo',--this.uses.undo);this.used++;closeModal();S.back()},
 restore(h){const T=this.T,s=this.bs;const old=new Map();for(const e of this.tray)old.set(e.tid,e);for(const e of this.hold)if(e)old.set(e.tid,e);
  for(let i=0;i<T.length;i++){const t=T[i];if(h.al[i]&&!t.alive){const e=old.get(i);t.ret=e?{t:0,x:e.x-TW*s/2,y:e.y-(TH+DEP)*s/2}:null;if(!e)t.pop=1}t.alive=h.al[i]}
  for(const t of T)t.cc=0;for(const t of T)if(t.alive)for(const j of t.cov)T[j].cc++;this.qdirty=1;
  this.left=T.filter(t=>t.alive).length;
  const mk=o=>{const e=old.get(o.tid);if(e){e.fly=null;e.match=0;return e}return{tid:o.tid,k:o.k,x:200,y:TRY,sc:TS,fly:null,land:.6,pin:1}};
  this.tray=h.tray.map(mk);this.reslot();for(const e of this.tray)if(e.pin){e.x=this.slotX(e.si);e.pin=0}
  this.hold=h.hold.map((o,q)=>{if(!o)return null;const e=mk(o);if(e.pin){e.x=HOLD[q];e.y=HOLDY;e.pin=0}return e});
  this.popping=[];this.over=false;this.loseT=0;this.dead=false;this.dirty=true;this.idle=0;this.slideT=0;this.stuckT=0},
 shuffle(){if(this.winT||this.uses.shuf<=0||this.popping.length){S.nope();return}
  const T=this.T,live=T.map((t,i)=>i).filter(i=>T[i].alive);if(live.length<2){S.nope();return}
  const ks=live.map(i=>T[i].k);let best=null;
  for(let a=0;a<14;a++){for(let i=ks.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[ks[i],ks[j]]=[ks[j],ks[i]]}
   const al=T.map(t=>t.alive),tmp=T.map(t=>({k:t.k,cov:t.cov}));live.forEach((i,q)=>tmp[i].k=ks[q]);
   const r=solve(stateFrom(tmp,al,this.trayKs(),this.hold.filter(Boolean).map(e=>e.k),this.cap),2500);best=ks.slice();if(r.ok)break}
  live.forEach((i,q)=>{const t=T[i];t.k=best[q];if(t.seen||!t.fd){t.flip=.001}});
  this.uses.shuf--;dockSet('shuf',this.uses.shuf);this.used++;this.hist=[];this.dirty=true;this.dead=false;closeModal();if(this.over&&this.why==='full'){}S.whoosh();
  this.fx.text(200,300,'Shuffled!','#ffe08a',24,1)},
 popOut(){if(this.winT||this.uses.pop<=0||this.popping.length||!this.tray.length||this.hold.some(Boolean)){S.nope();if(this.hold.some(Boolean)&&this.uses.pop>0)this.fx.text(200,HOLDY-34,'Holder is still in use','#ffb3c0',15,1);return}
  const n=Math.min(3,this.tray.length),mv=this.tray.splice(0,n);this.reslot();
  mv.forEach((e,q)=>{e.fly={t:0,d:.32,x0:e.x,y0:e.y,s0:e.sc,r:0,hold:q};this.hold[q]=e});
  this.uses.pop--;dockSet('pop',this.uses.pop);this.used++;this.hist=[];this.over=false;this.loseT=0;this.dead=false;this.dirty=true;closeModal();S.park()},
 /* items the player could take now, as a solver state */
 state(){return stateFrom(this.T,this.T.map(t=>t.alive),this.trayKs(),this.hold.filter(Boolean).map(e=>e.k),this.cap)},
 check(){const st=this.state(),n=this.T.length,hidx=[];this.hold.forEach((e,q)=>{if(e)hidx.push(q)});
  const seen=j=>j>=n||this.T[j].seen;const f=sFree(st);
  let best=-1,bs=-Infinity;for(const i of f){const r=rate(st,i,seen);if(r>bs){bs=r;best=i}}
  this.hint=best<0?null:best<n?{tile:best}:{hold:hidx[best-n]};
  this.dead=false;
  if(!f.length)return;
  if(st.occ===this.cap-1&&!f.some(i=>st.cnt[st.items[i].k]===2)){this.dead=true;this.deadWhy='Any tile you take now fills the tray.';return}
  if(st.occ>=this.cap-3||st.left<=24){const r=solve(st,2500);if(!r.ok&&!r.cut){this.dead=true;this.deadWhy="Dead end: this table can't be cleared from here."}}},
 /* ---- per frame ---- */
 update(dt){this.tm+=dt;this.idle+=dt;if(this.shake>0)this.shake=Math.max(0,this.shake-dt);
  const T=this.T;
  for(const t of T){if(t.ap<1)t.ap=Math.min(1,t.ap+dt/.32);if(t.pop>0)t.pop=Math.max(0,t.pop-dt*3.2);if(t.wig>0)t.wig=Math.max(0,t.wig-dt*2.6);if(t.hl>0)t.hl=Math.max(0,t.hl-dt*1.3);if(t.flash>0)t.flash=Math.max(0,t.flash-dt*2.2);
   if(t.flip>0){t.flip+=dt/.36;if(t.flip>=1){t.flip=0;t.pop=1}}
   if(t.ret){t.ret.t+=dt/.3;if(t.ret.t>=1){t.ret=null;t.pop=1}}}
  /* tray entries: fly in, then slide to their slot */
  const k14=1-Math.exp(-dt*16);
  const step=(e,tx,ty,ts)=>{if(e.fly){const f=e.fly;f.t+=dt/f.d;if(f.t>=1){e.fly=null;e.x=tx;e.y=ty;e.sc=ts;e.land=1;if(f.hold==null){S.land(this.tray.length);this.fx.puff(tx,ty+24,'rgba(255,240,210,.7)',4,30,3)}}
    else{const u=f.t,ex=1-Math.pow(1-u,3);e.x=lerp(f.x0,tx,ex);e.y=lerp(f.y0,ty,u*u*(3-2*u))-Math.sin(u*Math.PI)*(f.hold!=null?30:70);e.sc=lerp(f.s0,ts,u)}}
   else{e.x=lerp(e.x,tx,k14);e.y=lerp(e.y,ty,k14);e.sc=lerp(e.sc,ts,k14)}if(e.land>0)e.land=Math.max(0,e.land-dt*4)};
  for(const e of this.tray)step(e,this.slotX(e.si),TRY,TS);
  this.hold.forEach((e,q)=>{if(e)step(e,HOLD[q],HOLDY,.84)});
  if(this.slideT>0){const busy=this.popping.some(p=>p.ph===0);if(!busy){this.slideT+=dt;if(this.slideT>.12){this.slideT=0;this.reslot()}}}
  for(const p of this.popping){const E=p.ents;
   if(p.ph===0){for(const e of E)step(e,e.px,TRY,TS);if(E.every(e=>!e.fly)){p.t+=dt;if(p.t>.06){p.ph=1;p.t=0;p.mx=E[1].px}}}
   else{p.t+=dt/.2;const u=Math.min(1,p.t);for(const e of E){e.x=lerp(e.px,p.mx,u*u);e.sc=TS*(1+.22*Math.sin(u*Math.PI*.9))}
    if(p.t>=1){p.done=1;this.burst(p.mx,TRY,E[0].k)}}}
  if(this.popping.length)this.popping=this.popping.filter(p=>!p.done);
  for(const q of this.sp){q.t+=dt;q.vy+=q.g*dt;q.x+=q.vx*dt;q.y+=q.vy*dt}if(this.sp.length)this.sp=this.sp.filter(q=>q.t<q.life);
  this.fx.update(dt);this.fxS.update(dt);
  /* tray danger: one odd tile from full */
  const danger=!this.over&&this.tray.length===this.cap-1&&!this.popping.length;
  this.dangerT=clamp(this.dangerT+(danger?dt*4:-dt*4),0,1);
  if(danger&&!this.warned){this.warned=true;S.warn();if(!this.arc&&this.level<=5&&!this.dangerTip)this.dangerTip=3.5}
  if(!danger&&this.tray.length<this.cap-2)this.warned=false;
  if(this.dangerTip>0)this.dangerTip-=dt;
  const tl=`${this.left} ${this.left===1?'tile':'tiles'} left`;setSub(this.arc?tl:`Level ${this.level} · ${tl}`);
  setPill(`${this.tray.length}/${this.cap}`,this.tray.length>=this.cap-1);
  if(this.winT){this.winT+=dt;if(this.winT>1.7&&!this.done){this.done=true;this.win()}return}
  if(this.over){if(this.loseT>0){this.loseT+=dt;if(this.loseT>.5&&!this.tray.some(e=>e.fly)){this.loseT=0;this.lose()}}return}
  const idle=!this.popping.length&&!this.tray.some(e=>e.fly)&&!this.hold.some(e=>e&&e.fly);
  if(!this.left&&!this.hold.some(Boolean)&&!this.tray.length&&idle){this.winT=.001;sfx.win();this.fxS.confetti();return}
  if(this.dirty&&idle){this.dirty=false;this.check()}
 },
 burst(x,y,k){const c=ICN[k].c,now=this.tm;this.combo=now-this.lastPop<4?this.combo+1:0;this.lastPop=now;S.pop();S.chime(this.combo);
  this.fx.ring(x,y,22,'#fff');this.fx.ring(x,y,14,c);this.fx.burst(x,y,[c,'#fff',shade(c,.4)],18,200);
  for(let n=0;n<12;n++){const a=rand(0,TAU),v=rand(60,190);this.sp.push({x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v-80,g:160,t:0,life:rand(.45,.9),r:rand(3,7),c:n%3?'#fff':shade(c,.45),rot:rand(0,3)})}
  const words=['','Nice!','Sweet!','Delicious!','Tray bien!'];if(this.combo>0)this.fx.text(x,y-46,words[Math.min(this.combo,4)],'#ffe08a',20,.9);
  this.shake=.06},
 lose(){sfx.lose();this.shake=.4;const b=[],n=this.cap;
  if(this.uses.pop>0&&!this.hold.some(Boolean))b.push({t:'Pop out 3 tiles',p:1,ad:false,f:()=>this.popOut()});
  if(this.uses.undo>0&&this.hist.length)b.push({t:'Undo last tile',p:!b.length,ad:false,f:()=>this.undo()});
  const text=`${n} tiles in the tray and no three alike, so nothing could pop.`;
  if(this.arc){if(!b.length){AP.arcade.end(false);return}b.push({t:'Give up this round',f:()=>AP.arcade.end(false)})}
  else b.push({t:'Try again',p:!b.length,f:()=>this.setup()},{t:'Menu',f:()=>location.hash=''});
  modal({title:'Tray full!',text,btns:b})},
 win(){const st=this.used===0?3:this.used===1?2:1;
  if(this.arc){AP.arcade.end(true,60+this.level*10+(this.used?0:20));return}
  const M=store.get('trayStars',{});M[this.level]=Math.max(st,M[this.level]||0);store.set('trayStars',M);
  this.level++;store.set('trayLevel',this.level);
  modal({title:'Table cleared!',stars:st,text:`${this.N} tiles, ${this.triples} triples${this.used?`, ${this.used} booster${this.used>1?'s':''} used`:', no boosters'}.`,btns:[{t:'Next level',p:1,f:()=>this.setup()},{t:'Menu',f:()=>location.hash=''}]})},
 /* ---- drawing ---- */
 draw(g){const t=this.tm,T=this.T,s=this.bs;blit(g,bg(),0,0);
  g.save();if(this.shake>0)g.translate(Math.sin(t*70)*this.shake*10,0);
  const hl=this.hint&&!this.arc&&this.level<=2&&!this.over&&!this.winT&&this.tm>1&&this.idle>(this.level===1?1.3:7)?this.hint:null;
  for(const i of this.ord){const u=T[i];if(!u.alive)continue;
   const a=u.ap;if(a<=0)continue;const e=a>=1?1:1-Math.pow(1-a,3);
   let x=u.X,y=u.Y-(1-e)*26;if(u.ret){const r=smooth(u.ret.t);x=lerp(u.ret.x,u.X,r);y=lerp(u.ret.y,u.Y,r)-Math.sin(r*Math.PI)*50}
   if(u.wig>0)x+=Math.sin(u.wig*28)*u.wig*4;
   const free=!u.cc,sc=1+(u.pop>0?Math.sin(u.pop*Math.PI)*.08:0);
   g.globalAlpha=Math.min(1,a*2);
   if(u.qd===undefined||this.qdirty)u.qd=this.quad(u);
   drawTile(g,u.k,x,y,s,{dim:free?0:1,mini:u.st&&!free,q:free?-1:u.qd,back:!u.seen,flip:u.flip,sc,flash:u.flash,hl:u.hl,glow:hl&&hl.tile===i});
   g.globalAlpha=1}
  this.qdirty=0;
  /* holder */
  if(this.hold.some(Boolean)){g.fillStyle='rgba(10,8,25,.3)';rr(g,118,HOLDY-29,164,62,16);g.fill();g.fillStyle='rgba(255,243,220,.16)';rr(g,118,HOLDY-31,164,60,16);g.fill();
   g.setLineDash([4,4]);g.strokeStyle='rgba(255,243,220,.5)';g.lineWidth=1.5;for(const x of HOLD){rr(g,x-20,HOLDY-23,40,46,8);g.stroke()}g.setLineDash([]);
   label(g,'parked',200,HOLDY-38,12,'#ffe8c4','#1d4b57',3)}
  for(let q=0;q<3;q++){const e=this.hold[q];if(e&&!e.fly)this.drawEnt(g,e,0,hl&&hl.hold===q)}
  /* tray */
  const dg=this.dangerT,wob=dg?Math.sin(t*22)*1.6*dg:0;
  g.save();g.translate(200,TRY);g.rotate(wob*.006);g.translate(-200+wob,-TRY);
  trayArt(g,200,TRY,this.cap,Math.max(dg,this.over&&this.why==='full'?1:0),t);
  for(const e of this.tray)if(!e.fly)this.drawEnt(g,e,wob);
  if(dg>0){const x=this.slotX(this.cap-1);g.globalAlpha=dg*(.5+.4*Math.sin(t*10));g.strokeStyle='#ff5a6e';g.lineWidth=3;rr(g,x-21,TRY-24,42,48,9);g.stroke();g.globalAlpha=1}
  g.restore();
  for(const p of this.popping)for(const e of p.ents)this.drawEnt(g,e,0);
  for(const e of this.tray)if(e.fly)this.drawEnt(g,e,0);
  for(const e of this.hold)if(e&&e.fly)this.drawEnt(g,e,0);
  for(const q of this.sp){const u=q.t/q.life,k=Math.sin(Math.min(1,u*1.2)*Math.PI);star(g,q.x,q.y,q.r*k,q.rot+q.t*4,q.c)}
  this.fx.draw(g);
  if(hl){let hx,hy;if(hl.tile!=null){const u=T[hl.tile];hx=u.X+TW*s/2;hy=u.Y+TH*s*.6}else{hx=HOLD[hl.hold];hy=HOLDY}hand(g,hx,hy,Math.max(0,Math.sin(t*5)))}
  /* tips live in the gap between the table and the tray */
  this.chips=[];
  if(this.dead&&!this.over&&!this.winT){const cs=[];if(this.uses.undo>0&&this.hist.length)cs.push({t:'Undo',w:84,p:1,fn:()=>this.undo()});
   if(this.uses.pop>0&&this.tray.length&&!this.hold.some(Boolean))cs.push({t:'Pop-out',w:96,p:!cs.length,fn:()=>this.popOut()});
   if(this.uses.shuf>0)cs.push({t:'Shuffle',w:92,p:!cs.length,fn:()=>this.shuffle()});
   cs.push(this.arc?{t:'Give up',w:90,fn:()=>{this.over=true;AP.arcade.end(false)}}:{t:'Restart',w:90,p:!cs.length,fn:()=>this.setup()});
   g.fillStyle='rgba(22,16,48,.92)';rr(g,8,68,LW-16,72,16);g.fill();g.strokeStyle='#ff6b81';g.lineWidth=2;rr(g,8,68,LW-16,72,16);g.stroke();
   label(g,this.deadWhy,LW/2,84,14,'#fff','',0);
   let tw=-8;for(const c of cs)tw+=c.w+8;let x=LW/2-tw/2;
   for(const c of cs){c.x=x+c.w/2;c.y=115;x+=c.w+8;const pu=c.p?1+.03*Math.sin(t*5):1;g.save();g.translate(c.x,c.y);g.scale(pu,pu);g.fillStyle='rgba(0,0,0,.35)';rr(g,-c.w/2,-15,c.w,36,12);g.fill();g.fillStyle=c.p?'#ff4f6d':'#efe7d3';rr(g,-c.w/2,-18,c.w,36,12);g.fill();label(g,c.t,0,.5,16,c.p?'#fff':'#2b1d3a','',0);g.restore()}
   this.chips=cs}
  else if(!this.hold.some(Boolean)&&!this.over&&!this.winT){let L=null,a=0;
   if(this.dangerTip>0){L=['One more odd tile fills the tray!','Take a tile that makes three.'];a=clamp(this.dangerTip*2,0,1)}
   else if(this.tip){a=clamp(Math.min((t-1)*3,(this.N-this.left>=4?0:14-t)*1.5),0,1);L=this.tip}
   if(L&&a>0){g.globalAlpha=a;g.fillStyle='rgba(22,16,48,.84)';rr(g,22,HOLDY-26,LW-44,L[1]?50:32,14);g.fill();
    L.forEach((ln,k)=>ln&&label(g,ln,LW/2,HOLDY-11+k*20,14.5,k?'#ffe6a8':'#fff','',0));g.globalAlpha=1}}
  g.restore();
  this.fxS.draw(g);
  if(t<1.4){const a=clamp((1.4-t)*2.5,0,1),z=1+Math.max(0,.25-t)*2.4;g.globalAlpha=a;g.save();g.translate(LW/2,300);g.scale(z,z);label(g,this.arc?'Clear the table!':'Level '+this.level,0,0,this.arc?36:46,'#fff','#2b1d3a',9);g.restore();g.globalAlpha=1}
  if(this.winT>0){const u=clamp(this.winT/.35,0,1),z=.5+smooth(u)*.5+Math.max(0,.2-Math.abs(this.winT-.35))*.8;g.globalAlpha=u;g.save();g.translate(LW/2,300);g.scale(z,z);label(g,'Table cleared!',0,0,40,'#ffd23f','#2b1d3a',8);g.restore();g.globalAlpha=1}
 },
 drawEnt(g,e,dx,glow){const s=e.sc,w=TW*s,h=(TH+DEP)*s,sq=e.land>0?Math.sin(e.land*Math.PI)*.08:0;
  g.save();g.translate(e.x+dx,e.y+h/2);g.scale(1+sq,1-sq);
  const r=e.fly?Math.sin(e.fly.t*Math.PI)*(e.fly.r||0)*.5:0;
  drawTile(g,e.k,-w/2,-h,s,{rot:r,shadow:true,glow});g.restore()},
 /* animated card for the menu (320x180): a strawberry tile hops into the tray beside its two twins and they pop */
 art(g,t){cloth(g,320,180,.7);const v=g.createRadialGradient(160,80,30,160,80,220);v.addColorStop(0,'rgba(255,230,180,.08)');v.addColorStop(1,'rgba(0,0,20,.35)');g.fillStyle=v;g.fillRect(0,0,320,180);
  const P=3.6,u=(t%P)/P,s=.7,w=TW*s,ts=.6,tw=TW*ts,TY=148;
  const pile=[[0,0,0,1],[2,0,0,2],[4,0,0,5],[0,2,0,6],[2,2,0,3],[4,2,0,7],[1,1,1,4],[3,1,1,0]];
  const take=u>.12,px=160-(4*HX+TW)*s/2,py=10;
  const live=pile.filter((q,i)=>!(i===7&&take));
  /* a little side stack on each flank */
  for(const[sx0,ks]of[[34,[9,11,8]],[244,[12,10,13]]])ks.forEach((k,j)=>drawTile(g,k,sx0+(j?0:0),py+18+j*13,s*.9,{dim:j<2?1:0,mini:j<2}));
  for(const q of live){const[x,y,z,k]=q;const X=px+x*HX*s,Y=py+(y*HY-z*LZ)*s;
   const covered=live.some(o=>o[2]>z&&Math.abs(o[0]-x)<2&&Math.abs(o[1]-y)<2);
   const fresh=take&&x>=2&&z===0&&u<.3&&!covered?Math.sin(clamp((u-.12)/.18,0,1)*Math.PI)*.08:0;
   drawTile(g,k,X,Y,s,{dim:covered?1:0,sc:1+fresh})}
  trayArt(g,160,TY,7,0,t,ts);
  const sx=i=>160+(i-3)*SLOT*ts;
  const popU=u>.5?clamp((u-.5)/.12,0,1):0,gone=u>.62&&u<.95,pu=1+.25*Math.sin(popU*Math.PI*.9),ty=TY-(TH+DEP)*ts*.95/2;
  drawTile(g,1,sx(0)-tw*.95/2,ty,ts*.95);
  for(const i of[1,2]){if(gone)continue;const x=popU>0?lerp(sx(i),sx(2),popU*popU):sx(i);drawTile(g,0,x-tw*.95/2,ty,ts*.95,{sc:pu})}
  if(take&&!gone){const f=clamp((u-.12)/.3,0,1),x0=px+3*HX*s+w/2,y0=py+(HY-LZ)*s+(TH+DEP)*s/2,x1=sx(3);
   let x=lerp(x0,x1,1-Math.pow(1-f,3));const y=lerp(y0,TY,smooth(f))-Math.sin(f*Math.PI)*40,sc=lerp(s,ts*.95,f);if(popU>0)x=lerp(x1,sx(2),popU*popU);
   drawTile(g,0,x-TW*sc/2,y-(TH+DEP)*sc/2,sc,{sc:pu,rot:Math.sin(f*Math.PI)*.3})}
  if(u>.62&&u<.9){const k=(u-.62)/.28;for(let i=0;i<8;i++){const an=i*.8+.3,d=10+k*44;star(g,sx(2)+Math.cos(an)*d,TY+Math.sin(an)*d*.7-k*12,6.5*Math.sin(k*Math.PI),t*3+i,i%2?'#fff':'#ffd2d8')}
   g.globalAlpha=1-k;g.strokeStyle='#fff';g.lineWidth=3*(1-k)+.5;g.beginPath();g.arc(sx(2),TY,10+k*30,0,TAU);g.stroke();g.globalAlpha=1}
  if(u>.95){g.fillStyle=`rgba(29,75,87,${(u-.95)/.05})`;g.fillRect(0,0,320,180)}
}
};
AP.register('tray',Game,{title:'Tray Bien',blurb:"A café pile of chunky tiles. Tap a free one and it hops into your seven-slot tray; three alike pop. Pick carefully: what you take decides what you uncover, and a full tray with no triple ends the shift. Later: side stacks, face-down tiles and a shorter tray."});
})();
