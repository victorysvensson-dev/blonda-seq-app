/* GENERERAD av tools/studio_specs.py ur seq3/src – ändra inte här. */
const brT=(v,mx)=>.002+v*v*mx;/* envelope time curve */
const shT=(v,mx)=>.0015+v*v*mx;
const pc=v=>[String(Math.round(v*100)),'%'],msF=x=>x<1?[String(Math.round(x*1000)),'ms']:[x.toFixed(2),'s'];
const FM_R=[.5,1,1.5,2,3,3.5,7];
function acidHz(v){return 22*Math.pow(2,v*9.6)}
const ENG={
 msx:{name:'Sample+',tag:'your sampled instruments · multisample',dot:'#EDEBE3',ps:[{k:'att',l:'attack',f:v=>msF(.001+v*v*2)},{k:'dec',l:'decay',f:v=>msF(.02+v*v*4)},{k:'sus',l:'sustain',f:pc},{k:'rel',l:'release',f:v=>msF(.02+v*v*4)}],opts:[]},
 analog:{name:'Analog',tag:'subtractive · envelope',dot:'#F2788E'},
 enkel:{name:'Enkel',tag:'starterns ljud · enkel synt',ps:[],opts:[]},
 smp:{name:'Sampler',tag:'starterns röst och ljud',ps:[],opts:[]},
 acid:{name:'Acid',tag:'303-bas · resonansfilter',dot:'#C9F23A',ps:[
   {k:'cut',l:'cutoff',f:v=>{const h=acidHz(v);return h>=1000?[(h/1000).toFixed(h>=10000?0:1),'khz']:[String(Math.round(h)),'hz']}},{k:'res',l:'reso',f:pc},{k:'env',l:'env mod',f:pc},
   {k:'dec',l:'decay',f:v=>msF(.06+v*.9)},{k:'acc',l:'accent',f:pc},{k:'drive',l:'dist',f:pc},{k:'dtone',l:'dist ton',f:pc},{k:'st',l:'slide tid',f:v=>msF(.02+v*.28)}],
   opts:[{k:'wave',ch:[['sawtooth','saw'],['square','square']]},{k:'slide',ch:[[0,'slide via kablar'],[1,'auto-slide']]}]},
 sub:{name:'Sub 808',tag:'sub · punch · glid',dot:'#FF3B2F',ps:[
   {k:'decay',l:'decay',f:v=>msF(.1+v*2.5)},{k:'punch',l:'punch',f:v=>[String(Math.round(v*24)),'st']},{k:'drive',l:'drive',f:pc},
   {k:'tone',l:'ton',f:pc},{k:'glide',l:'glid',f:v=>msF(v*.25)},{k:'click',l:'klick',f:pc}]},
 fm:{name:'FM Glass',tag:'2-operator · klockor',dot:'#8CCBFF',ps:[
   {k:'ratio',l:'ratio',max:6,step:1,f:v=>[String(FM_R[Math.round(v)]),'×']},{k:'index',l:'index',f:v=>[(v*10).toFixed(1),'']},{k:'decay',l:'decay',f:v=>msF(.2+v*2.5)},
   {k:'bell',l:'bell',f:pc},{k:'rel',l:'release',f:v=>msF(.05+v*1.5)},{k:'bright',l:'ljus',f:pc}]},
 pluck:{name:'Pluck',tag:'sträng · karplus-strong',dot:'#1F8A5B',ps:[
   {k:'damp',l:'sustain',f:pc},{k:'bright',l:'ljus',f:pc},{k:'body',l:'anslag',f:pc},{k:'len',l:'längd',f:v=>msF(.4+v*2.6)},{k:'width',l:'bredd',f:pc},{k:'drive',l:'värme',f:pc}]},
 bris:{name:'Bris',tag:'6 röster · ladder · chorus',dot:'#3D7BFF',ps:[
   {k:'cut',l:'cutoff',f:v=>{const h=24*Math.pow(2,v*9.6);return h>=1000?[(h/1000).toFixed(1),'khz']:[String(Math.round(h)),'hz']}},{k:'res',l:'reso',f:pc},{k:'fenv',l:'env',f:pc},
   {k:'aA',l:'attack',f:v=>msF(brT(v,6))},{k:'aR',l:'release',f:v=>msF(brT(v,10))},{k:'det',l:'detune',f:pc},{k:'sub',l:'sub',f:pc},{k:'choMix',l:'chorus',f:pc},{k:'dly',l:'delay',f:pc}],
   opts:[{k:'wave',ch:[[0,'såg'],[1,'fyrkant']]},{k:'vmode',ch:[[0,'poly 6'],[1,'mono'],[2,'unison']]}]},
 sh101:{name:'SH-101',tag:'mono · 1 vco · sub · 24 dB',dot:'#2F6FE0',ps:[
   {k:'cut',l:'freq',f:v=>{const h=22*Math.pow(2,v*9.8);return h>=1000?[(h/1000).toFixed(1),'khz']:[String(Math.round(h)),'hz']}},{k:'res',l:'res',f:pc},{k:'env',l:'env',f:pc},
   {k:'D',l:'decay',f:v=>msF(shT(v,10))},{k:'S',l:'sustain',f:pc},{k:'saw',l:'saw',f:pc},{k:'pulse',l:'puls',f:pc},{k:'sub',l:'sub',f:pc},{k:'pw',l:'pw',f:pc},{k:'porta',l:'portamento',f:v=>msF(.004+v*v*1.6)}],
   opts:[{k:'range',ch:[[0,"16′"],[1,"8′"],[2,"4′"],[3,"2′"]]},{k:'subMode',ch:[[0,'sub −1'],[1,'sub −2'],[2,'sub puls']]}]},
 mini:{name:'Moog',tag:'model d · 3 osc · ladder',dot:'#E89B3C',ps:[
   {k:'cut',l:'cutoff',f:v=>{const h=30*Math.pow(2,v*9.6);return h>=1000?[(h/1000).toFixed(1),'khz']:[String(Math.round(h)),'hz']}},{k:'emph',l:'emphasis',f:pc},{k:'contour',l:'contour',f:pc},
   {k:'fD',l:'filter decay',f:v=>msF(shT(v,10))},{k:'aD',l:'decay',f:v=>msF(shT(v,10))},{k:'aS',l:'sustain',f:pc},{k:'m1',l:'osc 1',f:pc},{k:'m2',l:'osc 2',f:pc},{k:'m3',l:'osc 3',f:pc},{k:'glide',l:'glide',f:v=>msF(.004+v*v*2)}],
   opts:[{k:'glideOn',ch:[[0,'glide av'],[1,'glide på']]},{k:'decSw',ch:[[0,'decay av'],[1,'decay på']]}]},
 grime:{name:'Grime',tag:'mono · wob · dyk · glid',dot:'#B8F23A',ps:[
   {k:'cut',l:'cutoff',f:v=>{const h=35*Math.pow(2,v*9);return h>=1000?[(h/1000).toFixed(1),'khz']:[String(Math.round(h)),'hz']}},{k:'res',l:'reso',f:pc},{k:'wob',l:'wob',f:pc},
   {k:'rate',l:'wob-takt',max:5,step:1,f:v=>[['1/4','1/8','1/8T','1/16','1/16T','1/32'][Math.round(v)],'']},{k:'amp',l:'wob nivå',f:pc},{k:'env',l:'env',f:pc},{k:'dec',l:'decay',f:v=>msF(.02+v*.5)},
   {k:'dive',l:'dyk',f:v=>[String(Math.round(v*24)),'st']},{k:'dt',l:'dyktid',f:v=>msF(.03+v*v*1.4)},{k:'glide',l:'glid',f:v=>msF(.008+v*v*.55)},{k:'sub',l:'sub',f:pc},{k:'drive',l:'drive',f:pc},{k:'growl',l:'growl',f:pc}],
   opts:[{k:'pre',ch:[[0,'wob'],[1,'evolver'],[2,'stabs'],[3,'growl'],[4,'dyk'],[5,'reese']]},{k:'oct',ch:[[-1,'okt −1'],[0,'okt 0'],[1,'okt +1'],[2,'okt +2']]},{k:'wave',ch:[[0,'osc såg'],[1,'osc fyrkant'],[2,'osc fm']]},{k:'shape',ch:[[0,'wob sinus'],[1,'wob fyrkant'],[2,'wob såg'],[3,'wob slump']]}]},
 chip:{name:'Chip',tag:'8-bit · puls · arpeggio',dot:'#8BAC0F',ps:[
   {k:'dec',l:'decay',f:v=>msF(.05+v*1.4)},{k:'vib',l:'vibrato',f:pc},{k:'arp',l:'arp-fart',f:v=>[String(Math.round(10+v*40)),'hz']},{k:'crush',l:'bitar',f:v=>[String(Math.round(8-v*5)),'bit']}],
   opts:[{k:'duty',ch:[[0,'puls 12%'],[1,'puls 25%'],[2,'fyrkant'],[3,'triangel']]},{k:'arpm',ch:[[0,'arp: ackord'],[1,'dur'],[2,'moll'],[3,'oktav'],[4,'av']]},{k:'oct',ch:[[0,'okt 0'],[1,'okt +1'],[-1,'okt −1']]}]},
 super:{name:'Super Pad',tag:'7 sågtänder · luft',dot:'#B9A6FF',ps:[
   {k:'detune',l:'detune',f:v=>[String(Math.round(v*40)),'ct']},{k:'attack',l:'attack',f:v=>msF(.01+v*1.5)},{k:'release',l:'release',f:v=>msF(.1+v*3)},
   {k:'bright',l:'ljus',f:pc},{k:'width',l:'bredd',f:pc},{k:'air',l:'luft',f:pc}]},
};
ENG.wave={name:'Wave',tag:'serum 2 presets · app engine',dot:'#7FE3D0',ps:[],opts:[]};
const ENG_ORDER=['analog','bris','acid','sh101','mini','grime','sub','fm','pluck','chip','super','msx'];ENG_ORDER.splice(1,0,'wave');
const pcF=v=>[String(Math.round(v*100)),'%'],msX=s=>s<1?[String(Math.round(s*1000)),'ms']:[s.toFixed(2),'s'];
const RS_EXTRA={
  analog:[{k:'cut',l:'cutoff',f:v=>{const h=70*Math.pow(160,v);return h>=1000?[(h/1000).toFixed(1),'khz']:[String(Math.round(h)),'hz']}},{k:'res',l:'reso',f:pcF},{k:'env',l:'env',f:pcF},
    {k:'a',l:'attack',max:1,f:msX},{k:'d',l:'decay',max:2,f:msX},{k:'s',l:'sustain',f:pcF},{k:'r',l:'release',max:3,f:msX}],
  mini:[{k:'o2f',l:'osc 2 stämn.',max:1,f:pcF},{k:'mn',l:'brus',f:pcF},{k:'fA',l:'filter attack',f:pcF},{k:'fS',l:'filter sustain',f:pcF},{k:'aA',l:'attack',f:pcF},{k:'modAmt',l:'mod-hjul',f:pcF},{k:'modmix',l:'mod-mix',f:pcF},{k:'vol',l:'volym',f:pcF}],
  sh101:[{k:'A',l:'attack',f:pcF},{k:'R',l:'release',f:pcF},{k:'noise',l:'brus',f:pcF},{k:'lfoR',l:'lfo-fart',f:pcF},{k:'vcoMod',l:'vco-mod',f:pcF},{k:'vcfMod',l:'vcf-mod',f:pcF},{k:'kybd',l:'tangent-följ',f:pcF},{k:'vol',l:'volym',f:pcF}],
  bris:[{k:'pw',l:'pulsbredd',f:pcF},{k:'noise',l:'brus',f:pcF},{k:'drift',l:'drift',f:pcF},{k:'kt',l:'tangent-följ',f:pcF},{k:'fA',l:'filter attack',f:pcF},{k:'fD',l:'filter decay',f:pcF},{k:'fS',l:'filter sustain',f:pcF},{k:'fR',l:'filter release',f:pcF},
    {k:'aD',l:'decay',f:pcF},{k:'aS',l:'sustain',f:pcF},{k:'lfoR',l:'lfo-fart',f:pcF},{k:'lfoAmt',l:'lfo-mängd',f:pcF},{k:'dlyFb',l:'delay-återkoppl.',f:pcF},{k:'vol',l:'volym',f:pcF}]};
const RS_SEC={
  analog:[['oscillator',['@wave']],['filter',['cut','res','env']],['envelope',['a','d','s','r']]],
  acid:[['oscillator',['@wave','@slide','st']],['filter',['cut','res','env','dec','acc']],['dist',['drive','dtone']]],
  sub:[['ton',['tone','click','punch']],['form',['decay','glide','drive']]],
  fm:[['operatorer',['ratio','index','bell']],['envelope',['decay','rel','bright']]],
  pluck:[['sträng',['damp','bright','body']],['kropp',['len','width','drive']]],
  chip:[['puls',['@duty','@oct','crush']],['rörelse',['@arpm','arp','vib','dec']]],
  super:[['oscillatorer',['detune','bright','air']],['form',['attack','release','width']]],
  msx:[['envelope',['att','dec','sus','rel']]],
  grime:[['oscillator',['@wave','@oct','uni','ratio','growl','sub']],['växt',['grow','grT','fold']],['filter',['cut','res','env','dec','drive']],['wob',['@shape','wob','rate','amp']],['formant',['form','vowel','talk','trate']],['tonhöjd',['dive','dt','glide']]]};
const RS_WAVE=[['sawtooth','såg'],['square','fyrkant'],['triangle','triangel'],['sine','sine']];
const DEF_P={
 kick:{level:.8,tune:0,decay:.45,tone:.35,pan:0,echo:0,space:.03},
 snare:{level:.48,tune:0,decay:.4,tone:.55,pan:0,echo:.06,space:.2},
 clap:{level:.4,tune:0,decay:.45,tone:.5,pan:.05,echo:.1,space:.28},
 hat:{level:.28,tune:0,decay:.3,tone:.6,pan:.18,echo:0,space:.05},
 ohat:{level:.22,tune:0,decay:.45,tone:.55,pan:-.18,echo:.05,space:.1},
 perc:{level:.34,tune:0,decay:.35,tone:.4,pan:-.3,echo:.35,space:.15},
 bass:{level:.5,tune:0,decay:.4,tone:.32,pan:0,echo:0,space:0},
 keys:{level:.34,tune:0,decay:.5,tone:.45,pan:0,echo:.28,space:.35},
 lead:{level:.36,tune:0,decay:.4,tone:.55,pan:.14,echo:.32,space:.28},
 pad:{level:.3,tune:0,decay:.8,tone:.45,pan:-.08,echo:.1,space:.5},
 tom:{level:.42,tune:0,decay:.45,tone:.35,pan:.22,echo:.04,space:.16},
 rim:{level:.36,tune:0,decay:.35,tone:.5,pan:-.12,echo:.08,space:.14},
 shaker:{level:.24,tune:0,decay:.35,tone:.5,pan:.28,echo:0,space:.08},
 bell:{level:.26,tune:0,decay:.35,tone:.45,pan:-.24,echo:.18,space:.14},
 conga:{level:.36,tune:0,decay:.4,tone:.4,pan:.34,echo:.06,space:.14},
 clave:{level:.3,tune:0,decay:.35,tone:.5,pan:-.34,echo:.12,space:.12},
 snap:{level:.34,tune:0,decay:.4,tone:.5,pan:.1,echo:.1,space:.24},
 tick:{level:.22,tune:0,decay:.3,tone:.6,pan:-.2,echo:0,space:.05},
 kick2:{level:.7,tune:0,decay:.45,tone:.35,pan:0,echo:0,space:.03},
 snare2:{level:.44,tune:0,decay:.4,tone:.55,pan:0,echo:.06,space:.2},
 syn5:{level:.32,tune:0,decay:.5,tone:.45,pan:-.1,echo:.24,space:.32},
 syn6:{level:.32,tune:0,decay:.4,tone:.55,pan:.12,echo:.28,space:.28},
 syn7:{level:.4,tune:0,decay:.4,tone:.4,pan:0,echo:.06,space:.1},
 syn8:{level:.4,tune:0,decay:.4,tone:.4,pan:0,echo:.1,space:.08},
};
const DEFS={
 synth:{bass:{wave:'sawtooth',a:.004,d:.22,s:.35,r:.12,cut:.42,res:.35,env:.55},keys:{wave:'sawtooth',a:.012,d:.7,s:.25,r:.35,cut:.5,res:.12,env:.35},
        lead:{wave:'square',a:.005,d:.3,s:.5,r:.2,cut:.55,res:.25,env:.4},pad:{wave:'sawtooth',a:.6,d:1,s:.7,r:1.2,cut:.45,res:.1,env:.2},
        syn5:{wave:'sawtooth',a:.012,d:.7,s:.25,r:.35,cut:.5,res:.12,env:.35},syn6:{wave:'square',a:.005,d:.3,s:.5,r:.2,cut:.55,res:.25,env:.4},syn7:{wave:'sawtooth',a:.004,d:.22,s:.35,r:.12,cut:.42,res:.35,env:.55},syn8:{wave:'sawtooth',a:.004,d:.22,s:.35,r:.12,cut:.42,res:.35,env:.55}},
 inst:{bass:'analog',keys:'analog',lead:'pluck',pad:'super',syn5:'bris',syn6:'fm',syn7:'sh101',syn8:'acid'},
 eng:{msx:{att:.03,dec:.5,sus:1,rel:.25},acid:{cut:.32,res:.72,env:.6,dec:.3,acc:.6,drive:.35,dtone:.5,st:.2,wave:'sawtooth',slide:0},fm:{ratio:3,index:.42,decay:.4,bell:.3,rel:.25,bright:.6},
      sub:{decay:.5,punch:.45,drive:.3,tone:.5,glide:.2,click:.4},pluck:{damp:.55,bright:.6,body:.35,len:.45,width:.5,drive:.2},
      super:{detune:.45,attack:.3,release:.5,bright:.5,width:.75,air:.4},
      sh101:{lfoR:.45,lfoW:0,vcoMod:0,range:1,pw:.35,pwmSrc:0,pulse:.55,saw:.7,sub:.45,subMode:0,noise:0,cut:.35,res:.45,env:.5,vcfMod:0,kybd:.5,vcaMode:0,A:.02,D:.35,S:.3,R:.18,porta:.2,portaMode:2,vol:.8},
      mini:{o1r:3,o1w:2,o2r:3,o2w:2,o2f:.08,o3r:2,o3w:3,o3f:-.05,o3lfo:0,m1:.85,m1on:1,m2:.7,m2on:1,m3:.5,m3on:1,mn:.3,mnon:0,ncol:0,cut:.4,emph:.35,contour:.5,fA:.02,fD:.42,fS:.45,aA:.01,aD:.45,aS:.85,decSw:1,kt1:1,kt2:0,glide:.15,glideOn:0,modmix:0,oscMod:0,filtMod:0,modAmt:.3,vol:.8},
      grime:{pre:0,oct:1,wave:0,cut:.15,res:.25,wob:.78,rate:1,shape:0,amp:.6,env:.12,dec:.3,dive:0,dt:.2,glide:.3,sub:.55,drive:.5,growl:.06,vol:.8},
      chip:{duty:1,dec:.4,vib:.25,arp:.55,crush:.5,oct:0,arpm:0},
      bris:{wave:0,pw:.5,det:.42,sub:.18,noise:0,glide:0,drift:.45,cut:.46,res:.14,fenv:.22,kt:.5,fvel:.3,fA:.55,fD:.6,fS:.55,fR:.6,aA:.55,aD:.6,aS:.85,aR:.62,lfoW:0,lfoR:.18,lfoSync:0,lfoDest:1,lfoAmt:.22,cho:2,choMix:.75,dly:.24,dlyT:1,dlyFb:.38,vmode:0,vol:.8},
      enkel:{drv:.2,br:.7,tejp:.45,ton:.34,len:.5,tail:.3,vol:.72},smp:{}}};
/* STUDIO: rattarna för en motor som enkel data (formatet görs med fmt) */
function studioParams(e){const D=ENG[e]||{},seen=new Set(),out=[];(D.ps||[]).concat(D.adv||[],RS_EXTRA[e]||[]).forEach(q=>{if(!seen.has(q.k)){seen.add(q.k);out.push({k:q.k,l:q.l,max:q.max==null?1:q.max,step:q.step||0})}});return out}
function studioEngine(e){const D=ENG[e]||{};return {name:D.name||e,tag:D.tag||'',dot:D.dot||'#EDEBE3',params:studioParams(e),opts:(D.opts||[]).map(o=>({k:o.k,ch:o.ch})),sections:RS_SEC[e]||null,defs:e==='analog'?DEFS.synth.bass:(DEFS.eng[e]||{})}}
function studioFmt(e,k,v){const q=(ENG[e]&&(ENG[e].ps||[]).concat(ENG[e].adv||[]).find(x=>x.k===k))||(RS_EXTRA[e]||[]).find(x=>x.k===k);if(!q||!q.f)return String(Math.round(v*100))+'%';try{const r=q.f(v);return r[0]+(r[1]?' '+r[1]:'')}catch(_){return String(v)}}
function studioAll(){return {order:ENG_ORDER,engines:Object.fromEntries(ENG_ORDER.concat(['enkel','smp']).map(e=>[e,studioEngine(e)])),defP:DEF_P}}
