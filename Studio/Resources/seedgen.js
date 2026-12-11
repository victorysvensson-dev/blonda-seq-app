/* BLONDA STUDIO – idégeneratorn ur BLONDA SEED SONG (artifact 4885c13f, version 1796835073-484d), oförändrad:
   rng, stilarna (GENRES, KIT), harmony, genBass*, genMel, genDrums. Ljuddelen (genSound m.m.) används inte i STUDIO.
   Uppdatera genom att kopiera samma del ur SEED igen; studioGen() längst ned är STUDIOs enda tillägg. */
var VAG={},PRESETS={};
function rng(seed){let a=seed>>>0;return()=>{a=(a+0x6D2B79F5)>>>0;let t=a;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return((t^(t>>>14))>>>0)/4294967296}}
const pickW=(r,o)=>{let s=0;for(const k in o)s+=o[k];let x=r()*s;for(const k in o){x-=o[k];if(x<=0)return k}return Object.keys(o)[0]};
const lerp=(r,a,b)=>a+(b-a)*r();
const pick=(r,a)=>a[Math.floor(r()*a.length)];

/* ---- stilarna ----
   bassIv:   intervall mot grundtonen (halvtoner, negativa = under) och hur ofta de används
   bassStep: sannolikheten för en bastn på varje 16-del i takten (kicken ligger på 0, 4, 8, 12)
   barRoots: hur grundtonen flyttar sig takt för takt (fyra takter, upprepas)
   melIv:    melodins tonförråd mot grundtonen */
const GENRES={
 minimal:{name:'MINIMAL',bpm:124,range:[118,128],swing:.14,
   /* Blonda_001 + 002: grundton, liten sekund, liten septima, ledton under, tritonus */
   bassIv:{0:44,1:12,'-2':12,'-1':6,'-6':5,'-4':5,12:9,7:3,3:3},
   bassStep:[.12,.4,.55,.42,.08,.42,.62,.46,.12,.4,.55,.42,.08,.45,.62,.5],
   bassLen:{1:5,2:4,3:1},barLen:{1:4,2:5},
   barRoots:[[0,0,0,0],[0,0,0,0],[0,0,0,-2],[0,0,1,0],[0,0,0,3]],
   melIv:{0:14,1:4,2:4,3:8,5:20,7:18,8:12,10:15,12:6},
   melType:{blip:5,seq:3,groove:4,stab:2,stutter:1,lead:1},
   bassEng:{sub:2,acid:2,sh101:3,mini:3,bris:2},melEng:{pluck:3,fm:3,bris:3,acid:1},
   duck:[.48,.1],kick:{f0:[120,160],drop:[.028,.04],hold:[.095,.115],tau:[.028,.036],click:[.02,.06],drive:[.08,.2],lp:[1800,2800]},
   sub:{rel:[.02,.05],sat:[.05,.2],glide:.25},charDb:[-13,-7],melLp:[1900,3600],
   dna:{bands:[-2.5,-5.8,-10.3,-15.5,-17.7,-22.2,-24.2,-23.9,-23.5],width:.197,lufs:-10.1,lra:.9}},
 house:{name:'HOUSE',bpm:123,range:[118,127],swing:.16,
   /* Blonda_002: basen på offbeat (8-delarna mellan kickarna) */
   bassIv:{0:40,7:10,'-2':10,12:14,3:7,5:7,'-5':4,1:2,'-4':4},
   bassStep:[.04,.12,.92,.3,.05,.18,.88,.32,.04,.12,.92,.3,.05,.22,.85,.38],
   bassLen:{1:3,2:5,3:2},barLen:{1:3,2:5},
   barRoots:[[0,0,0,0],[0,0,-4,-2],[0,-2,-4,-5],[0,3,-2,0],[0,0,5,3],[0,-4,-2,0]],
   melIv:{0:16,2:8,3:12,5:12,7:18,10:14,12:10,14:4},
   melType:{stab:5,groove:4,stutter:3,blip:3,lead:2},
   bassEng:{mini:3,bris:3,sub:2,sh101:2},melEng:{bris:5,pluck:2,fm:2,super:1},
   duck:[.5,.11],kick:{f0:[120,150],drop:[.03,.042],hold:[.105,.125],tau:[.03,.04],click:[.02,.05],drive:[.08,.18],lp:[1600,2600]},
   sub:{rel:[.03,.07],sat:[.05,.15],glide:.15},charDb:[-11,-6],melLp:[2200,4200],
   dna:{bands:[-2.3,-6.2,-9.9,-16.1,-19,-23.5,-25.2,-23.7,-23.1],width:.182,lufs:-10.3,lra:.9}},
 rolling:{name:'ROLLING',bpm:130,range:[127,134],swing:.08,
   /* Blonda_04 + 05: rullande 16-delar, grundton med liten och stor sekund */
   bassIv:{0:42,1:22,2:16,'-1':8,3:5,12:5,'-2':2},
   bassStep:[0,.6,.78,.88,0,.6,.78,.88,0,.6,.78,.88,0,.62,.8,.9],
   bassLen:{1:9,2:1},barLen:{1:5,2:3},
   barRoots:[[0,0,0,0],[0,0,0,1],[0,0,0,-1],[0,0,2,0]],
   melIv:{0:20,7:36,12:10,2:6,3:6,5:6,10:6,1:3},
   melType:{seq:5,groove:4,blip:3},
   bassEng:{sub:2,acid:2,sh101:3,mini:3},melEng:{fm:3,pluck:3,acid:1,bris:2},
   duck:[.3,.07],kick:{f0:[125,165],drop:[.025,.035],hold:[.08,.1],tau:[.028,.036],click:[.03,.08],drive:[.12,.25],lp:[1800,3000]},
   sub:{rel:[.015,.03],sat:[.08,.22],glide:0},charDb:[-14,-8],melLp:[1800,3200],
   dna:{bands:[-1.8,-7.5,-10.3,-15.3,-18.2,-25.3,-27.6,-30.1,-29.1],width:.121,lufs:-11.9,lra:1.1}},
 psy:{name:'PSY',bpm:142,range:[136,148],swing:0,
   /* rullande psybas: kick – bas – bas – bas, grundton med frygiska steg i slutet av fraserna */
   bassIv:{0:80,1:7,12:5,'-2':3,3:2,'-1':3},
   bassStep:[0,.97,.97,.97,0,.97,.97,.97,0,.97,.97,.97,0,.97,.97,.97],
   bassLen:{1:1},barLen:{1:1},
   barRoots:[[0,0,0,0],[0,0,0,1],[0,0,1,0],[0,0,-2,0],[0,1,0,-2]],
   melIv:{0:18,1:12,3:10,5:7,7:16,8:10,11:5,12:14,13:4,15:4},
   melType:{seq:4,arp:4,groove:3,lead:3},
   bassEng:{acid:3,mini:3,sh101:3},melEng:{acid:4,fm:2,super:2,sh101:1,pluck:1},
   duck:[.2,.05],kick:{f0:[220,320],drop:[.018,.026],hold:[.045,.06],tau:[.02,.026],click:[.12,.25],drive:[.3,.45],lp:[4000,7000]},
   sub:{rel:[.01,.02],sat:[.1,.25],glide:0},charDb:[-6,-2],melLp:[3000,5500],
   /* psy finns inte bland låtarna: kurvan från Blonda_001 (den ljusaste) och lite högre nivå */
   dna:{bands:[-2.8,-5.1,-11.2,-14.3,-15.2,-19.6,-22.2,-24.4,-24.1],width:.227,lufs:-9.5,lra:.8}}};

/* grundtoner i Victorys låtar: G, G, G, F, F# – de väljs oftare när tonarten står på auto */
const KEY_W={0:2,1:2,2:2,3:2,4:2,5:5,6:5,7:7,8:2,9:3,10:2,11:2};

function harmony(seed,genre,opt){const r=rng(seed),G=GENRES[genre];
  const key=opt.key>=0?opt.key:+pickW(r,KEY_W);
  let roots=pick(r,G.barRoots);if(opt.rootSet!=null)roots=G.barRoots[((opt.rootSet%G.barRoots.length)+G.barRoots.length)%G.barRoots.length];const lo=G.range[0],hi=G.range[1];
  return {key,roots,bpm:opt.bpm>0?opt.bpm:Math.round(Math.min(hi,Math.max(lo,G.bpm+lerp(r,-2,2))))}}

/* ---- basen ----
   Fyra grundformer, ur hur producenterna bygger basgångar i stilarna:
   free    – det ursprungliga: ett litet tonförråd på stilens rytmmall (uppmätt i Victorys låtar)
   roll3   – den rullande tretonsgången i modern tech house/minimal (Chris Stussy-stil): grundton på kicken, kvint och oktav på offbeat
   offbeat – en ton mellan kickarna (Villalobos "Dexter", progressiv psy); i minimal med ett 16-delseko på klanglagret
   kbbb    – psy: kick + tre 16-delar, där den första efter kicken är svagast (galopp)
   Gemensamt: anslagsstyrka och tonlängd efter plats i slaget, 3–4 små tidsförskjutningar per takt (inte på slagen)
   och en kromatisk upptakt in i nästa fras ibland. */
const BASS_ARCH={minimal:{free:5,offbeat:3,roll3:2,synco:2},house:{free:4,roll3:3,offbeat:2,synco:2},rolling:{free:4,roll3:4,synco:3},psy:{kbbb:6,offbeat:1}};
function genBassFree(r,G,genre,bars,dens){const mlen=+pickW(r,G.barLen),N=mlen*16,motif=[];
  /* ett litet tonförråd per idé (2–4 toner) gör linjen hypnotisk i stället för slumpig */
  const pal={0:G.bassIv[0]};const want=genre==='psy'?1+Math.floor(r()*2):2+Math.floor(r()*3);let guard=0;
  while(Object.keys(pal).length<want&&guard++<40){const k=pickW(r,G.bassIv);pal[k]=G.bassIv[k]}
  const dm=.55+dens*.9;
  for(let s=0;s<N;s++){const p=Math.min(.99,G.bassStep[s%16]*dm);if(r()<p){
    const first=!motif.length||motif[motif.length-1].s<Math.floor(s/16)*16;
    const iv=first&&r()<.6?0:+pickW(r,pal);motif.push({s,iv,l:+pickW(r,G.bassLen),v:.8,acc:r()<.18})}}
  for(let b=0;b<mlen;b++){if(motif.filter(n=>Math.floor(n.s/16)===b).length<2){[b*16+2,b*16+10].forEach(s=>{if(!motif.some(n=>n.s===s))motif.push({s,iv:0,l:2,v:.8,acc:false})})}}
  motif.sort((a,b)=>a.s-b.s);const out=[];
  for(let b=0;b<bars;b+=mlen)motif.forEach(m=>{const s=b*16+m.s;if(s<bars*16)out.push(Object.assign({},m,{s}))});
  for(let b=3;b<bars;b+=4){const inBar=out.filter(n=>Math.floor(n.s/16)===b);
    const k=1+Math.floor(r()*2);for(let i=0;i<k&&inBar.length;i++){const n=pick(r,inBar);n.iv=+pickW(r,G.bassIv)}
    if(genre==='psy'&&r()<.7){inBar.filter(n=>n.s%16>=13).forEach(n=>{n.iv=pick(r,[1,3,12,-2])})}}
  return out}
function genBassRoll3(r,G,bars,dens){
  /* 0 och 8: grundton på kicken (kort), 4 och 12: kvint, 6 och 14: oktav, 5 7 13 15: grundton; 1–3 och 9–11 tomma eller svag grundton */
  const third=r()<.3,fill=dens>.45&&r()<.6,out=[];
  const cell={0:[0,.6,.95],4:[7,.95,.85],5:[0,.75,.75],6:[12,.95,.88],7:[0,.75,.75],8:[0,.6,.95],12:[third?3:7,.95,.85],13:[0,.75,.75],14:[12,.95,.88],15:[0,.75,.75]};
  if(fill)[2,10].forEach(s=>cell[s]=[0,.7,.6]);
  for(let b=0;b<bars;b++)for(const k in cell){const s=b*16+ +k;let [iv,l,v]=cell[k];
    if(b%4===1&&+k===6)iv=0;                          /* takt 2: oktaven blir grundton */
    out.push({s,iv,l,v,acc:+k===0||+k===8})}
  /* takt 3: steg 14 lite tidigare (30 ms) – sätts i tidsförskjutningen nedan */
  out.forEach(n=>{if(Math.floor(n.s/16)%4===2&&n.s%16===14)n.dt=-.03});
  return out}
function genBassOffbeat(r,G,genre,bars,dens){const out=[],pal={0:1};const k=+pickW(r,genre==='psy'?{0:1}:G.bassIv);pal[k]=1;
  const len=genre==='psy'?2:pick(r,[1,1,2]),extra=genre!=='psy'&&dens>.5&&r()<.5;
  for(let b=0;b<bars;b++){[2,6,10,14].forEach((st,i)=>{const s=b*16+st;let iv=0;if(b%2===1&&i===3&&r()<.7)iv=k;out.push({s,iv,l:len,v:i%2?.86:.92,acc:false})});
    if(extra)out.push({s:b*16+11,iv:0,l:1,v:.7,acc:false})}
  return out}
/* synkoperad bas, efter loopar Victory gav (Energy Saw, Adamant): 3–6–9 över takten och en rullning före ettan,
   grundton med kvint, liten septima och liten sext som genomgång. Mönstret är två takter, takt 2 en aning annorlunda */
const SYNCO=[
  {a:[[3,0,2],[6,0,2],[9,0,1],[10,0,1],[11,7,1],[12,0,1],[14,0,1]],b:[[0,0,1],[3,0,2],[6,0,2],[9,0,1],[10,-2,1],[12,0,1],[14,0,1]]},
  {a:[[2,0,1],[6,0,1],[8,0,2],[11,3,1],[14,0,1]],b:[[2,0,1],[6,0,1],[7,2,1],[9,0,1],[12,0,1]]},
  {a:[[3,0,2],[6,0,1],[9,0,2],[12,-4,1],[14,0,1]],b:[[3,0,2],[6,0,1],[9,0,2],[11,-2,1],[14,7,1]]}];
function genBassSynco(r,G,bars,dens){const T=pick(r,SYNCO),out=[],thin=dens<.35;
  for(let b=0;b<bars;b++)(b%2?T.b:T.a).forEach(([st,iv,l],i)=>{if(thin&&i%3===2)return;out.push({s:b*16+st,iv,l,v:.85,acc:st%4===3})});return out}
function genBass(seed,genre,H,bars,dens){const r=rng(seed),G=GENRES[genre],arch=pickW(r,BASS_ARCH[genre]);
  let out=arch==='roll3'?genBassRoll3(r,G,bars,dens):arch==='synco'?genBassSynco(r,G,bars,dens):arch==='offbeat'?genBassOffbeat(r,G,genre,bars,dens):genBassFree(r,G,genre,bars,dens);
  /* upptakt i fjärde/åttonde takten: en kort ton på sista 16-delen (free) */
  if(arch==='free'&&genre!=='psy')for(let b=3;b<bars;b+=4)if(r()<.5&&!out.some(n=>n.s===b*16+15))out.push({s:b*16+15,iv:pick(r,[12,-2,7,1]),l:1,v:.85,acc:true});
  out.sort((a,b)=>a.s-b.s);
  /* anslag och längd efter plats i slaget */
  const VEL={psy:[.95,.66,.8,.94],rolling:[.9,.62,.78,.92],house:[.92,.72,.88,.76],minimal:[.9,.7,.86,.74]}[genre];
  out.forEach(n=>{if(arch==='roll3')return;const q=n.s%4;n.v=Math.min(.97,VEL[q]*(arch==='offbeat'?1.05:1)*(.94+r()*.1));
    if(n.l===1&&arch!=='offbeat')n.l=q===0?.6:q===2?.95:genre==='psy'?.72:.8});
  out.forEach(n=>{n.v=Math.min(.97,n.v*(Math.floor(n.s/16)%2?.97:1))});   /* varannan takt en aning svagare */
  out.forEach((n,i)=>{const nx=out[i+1]?out[i+1].s:bars*16;n.l=Math.max(.5,Math.min(n.l,nx-n.s));n.iv+=H.roots[Math.floor(n.s/16)%4]});
  /* kromatisk gång in i nästa fras (takt 4 och 8), som en basist: tre halvtonssteg upp mot nästa grundton */
  if(genre!=='psy'&&arch!=='offbeat'&&r()<.4)for(let b=3;b<bars;b+=4){const nr=H.roots[(b+1)%4];
    out=out.filter(n=>!(Math.floor(n.s/16)===b&&n.s%16>=13));[13,14,15].forEach((st,i)=>out.push({s:b*16+st,iv:nr-3+i,l:.8,v:.8+i*.05,acc:i===2,walk:1}))}
  out.sort((a,b)=>a.s-b.s);
  /* små tidsförskjutningar: 3–4 toner per takt, aldrig på slagen, 5–15 ms tidigt eller sent (psy: stramt, inga) */
  if(genre!=='psy')for(let b=0;b<bars;b++){const c=out.filter(n=>Math.floor(n.s/16)===b&&n.s%4!==0&&n.dt==null);const k=Math.min(c.length,arch==='offbeat'?1+Math.floor(r()*2):3+Math.floor(r()*2));
    for(let i=0;i<k;i++){const n=c.splice(Math.floor(r()*c.length),1)[0];n.dt=(r()<.5?-1:1)*(.005+r()*.01)}}
  out.arch=arch;return out}

/* ---- melodin ---- */
const CHORDS={min7:[0,3,7,10],min9:[0,3,7,10,14],minor:[0,3,7],dub:[0,7,10,15],sus:[0,5,7,10],min11:[0,7,10,15,17]};
function melPalette(r,G,n){const pal={};let guard=0;while(Object.keys(pal).length<n&&guard++<60){const k=pickW(r,G.melIv);pal[k]=G.melIv[k]}return pal}
function genMel(seed,genre,H,bars,dens){const r=rng(seed),G=GENRES[genre],type=pickW(r,G.melType),out=[];
  const rootOf=s=>H.roots[Math.floor(s/16)%4];
  if(type==='seq'){
    /* en kort cell som snurrar på 16-delarna; 3, 5, 6 och 7 steg ger polymetri mot takten (som i minimal) */
    const L=+pickW(r,genre==='psy'?{4:3,8:3,6:2,3:1}:{3:4,5:3,6:2,7:2,4:1}),pal=melPalette(r,G,3+Math.floor(r()*2)),cell=[];
    const rest=genre==='psy'?.12+.25*(1-dens):.3+.4*(1-dens);
    for(let i=0;i<L;i++)cell.push(i===0||r()>rest?{iv:i===0?0:+pickW(r,pal),l:1+(r()<.25?1:0),v:.6+r()*.35}:null);
    /* minst två olika toner i cellen, annars blir det bara en ton som hackar */
    const on=cell.filter(Boolean);if(new Set(on.map(c=>c.iv)).size<2){const others=Object.keys(pal).map(Number).filter(k=>k!==0);
      const tgt=on.length>1?on[on.length-1]:(cell[L-1]=cell[L-1]||{iv:0,l:1,v:.75});tgt.iv=others.length?pick(r,others):7}
    for(let s=0;s<bars*16;s++){const c=cell[s%L];if(!c)continue;let iv=c.iv;
      if(Math.floor(s/16)%4===3&&s%16>=8&&r()<.5)iv=+pickW(r,pal)+(r()<.3?12:0);
      out.push({s,iv:iv+rootOf(s),l:c.l,v:c.v})}}
  else if(type==='stab'){
    /* ackordstötar: samma ackordtyp hela idén, grundtonen följer basens ackordrörelse */
    const ch=pickW(r,genre==='house'?{min7:3,min9:3,minor:1,sus:1,min11:1}:{dub:4,min7:2,minor:1,sus:1}),vc=CHORDS[ch];
    const W=[.05,.15,.8,.35,.08,.2,.7,.45,.05,.15,.8,.35,.08,.25,.6,.4],mlen=r()<.5?1:2,hits=[];
    for(let s=0;s<mlen*16;s++)if(r()<W[s%16]*(.45+dens*.8))hits.push({s,l:r()<.6?1:2,v:.65+r()*.3});
    if(!hits.length)hits.push({s:2,l:1,v:.8},{s:10,l:1,v:.8});
    /* push: ackord som ligger på slaget flyttas till 16-delen före (klassiskt house-grepp som ger driv) */
    const push=r()<.4;if(push)hits.forEach(h=>{if(h.s%16===0&&h.s>0)h.s-=1});
    for(let b=0;b<bars;b+=mlen)hits.forEach(h=>{const s=b*16+h.s;if(s<bars*16)out.push({s,iv:rootOf(Math.min(bars*16-1,s+1)),l:h.l,v:h.v,vc})});
    out.chord=ch+(push?' push':'')}
  else if(type==='groove'){
    /* rytmmallar ur looparna Victory gav: samma rytm varje takt (eller två takter), tonerna följer ackordet.
       carry: börjar efter ettan och lämnar kicken fri (house-pluck) · dotted: punkterade 8-delar förskjutna en 16-del (3-6-9-12)
       tresillo: 3-3-2 över takten · porta: tre långa toner som glider · callresp: fråga, fråga, fråga, tyst takt · follow: kort fras med upptakt */
    const T=pickW(r,genre==='house'?{carry:4,porta:3,dotted:2,tresillo:1}:genre==='psy'?{dotted:3,follow:3,tresillo:2}:genre==='rolling'?{dotted:3,tresillo:3,follow:2,carry:2}:{dotted:3,tresillo:2,callresp:3,follow:2,carry:1});
    const RH={carry:[[1,1],[3,1],[6,2],[9,1],[13,1],[14,2]],dotted:[[3,2],[6,2],[9,2],[12,2],[14,1]],tresillo:[[3,2],[6,1],[8,2],[11,2],[14,1]],porta:[[0,4],[6,2],[8,6],[14,2]],
      callresp:[[0,1],[2,3],[8,2]],follow:[[3,2],[6,1],[8,3]]}[T];
    const RHb={dotted:[[0,2],[3,2],[6,2],[9,2],[12,3]],follow:[[1,1],[3,2],[6,1],[8,3],[12,1]]}[T];
    const pal=melPalette(r,G,3+Math.floor(r()*2));if(T==='follow'&&genre==='psy')pal[1]=8;   /* psy: frygisk liten sekund */
    const mk=rh=>rh.map(([st,l],i)=>({st,l,iv:i===0?pick(r,[0,0,7,3]):+pickW(r,pal),v:(st%4===0?.88:.78)+r()*.1}));
    const A=mk(RH),B=RHb?mk(RHb):A.map(n=>Object.assign({},n,{iv:n.iv+(r()<.35?pick(r,[2,-2,5,12]):0)}));
    for(let b=0;b<bars;b++){if(T==='callresp'&&b%4===3)continue;const m=b%2?B:A;
      m.forEach(n=>{const s=b*16+n.st;let iv=n.iv;if(b%4===3&&n.st>=8&&r()<.4)iv+=pick(r,[12,2,-2]);out.push({s,iv:iv+rootOf(s),l:n.l,v:n.v})})}
    out.chord=T}
  else if(type==='stutter'){
    /* hackat ackord (som Stuttered Pad): 16-delen efter varje slag, så kicken får vara ensam; sista takten fylls med 16-delar */
    const ch=pickW(r,genre==='house'?{min7:3,min9:3,sus:1}:{dub:3,min7:2,minor:1}),vc=CHORDS[ch],extra=r()<.5;
    for(let s=0;s<bars*16;s++){const b=Math.floor(s/16),i=s%16,last=b===bars-1;
      if(i%4===1||(extra&&i===14&&b%2===0)||(last&&i>=9&&r()<.75))out.push({s,iv:rootOf(s),l:1,v:i%4===1?.85:.62,vc})}
    out.chord=ch}
  else if(type==='arp'){
    /* psy-arpeggio: 16-delar över ackordtonerna med oktavhopp; kicken lämnas ibland fri, figuren ändras i fjärde takten */
    const tones=pick(r,[[0,3,7,12],[0,7,12,15],[0,3,10,12],[0,5,7,12],[0,7,10,15]]),shape=pick(r,['up','updown','jump','pedal']),free=r()<.5;
    for(let s=0;s<bars*16;s++){if(free&&s%4===0)continue;const i=s%16;let iv;
      if(shape==='up')iv=tones[i%4];else if(shape==='updown')iv=tones[[0,1,2,3,2,1][i%6]];else if(shape==='jump')iv=tones[i%4]+(i%8>=4?12:0);else iv=i%2?tones[1+(i>>1)%3]:0;
      if(Math.floor(s/16)%4===3&&i>=8)iv+=pick(r,[0,1,-2,12]);
      out.push({s,iv:iv+rootOf(s),l:1,v:(i%4===2?.92:.72)+r()*.06})}}
  else if(type==='lead'){
    /* fras och svar över två takter: frågan slutar öppet, svaret landar på grundton eller kvint */
    const pal=melPalette(r,G,4),q=[],nq=3+Math.floor(r()*3);let s=Math.floor(r()*3)*2;
    for(let i=0;i<nq&&s<28;i++){const l=pick(r,[2,2,3,4,6]);q.push({s,iv:+pickW(r,pal),l,v:.7+r()*.25});s+=l+pick(r,[0,1,2,2])}
    if(q.length)q[q.length-1].iv=pick(r,[0,7,12]);
    for(let b=0;b<bars;b+=2)q.forEach(n=>{const ss=b*16+n.s;if(ss<bars*16)out.push({s:ss,iv:n.iv+rootOf(ss)+(b%4===2&&r()<.3?12:0),l:n.l,v:n.v})})}
  else{
    /* blip: några korta toner per takt, gärna på offbeat och synkoper */
    const W=[.25,.45,.85,.55,.25,.6,.85,.55,.3,.45,.8,.6,.25,.65,.85,.6],mlen=r()<.55?1:2,pal=melPalette(r,G,2+Math.floor(r()*3)),m=[];
    for(let s=0;s<mlen*16;s++)if(r()<W[s%16]*(.18+dens*.42))m.push({s,iv:+pickW(r,pal),l:pick(r,[1,1,2,3]),v:.6+r()*.35});
    if(m.length<2)m.push({s:6,iv:0,l:1,v:.8},{s:14,iv:+pickW(r,pal),l:1,v:.75});
    m.sort((a,b)=>a.s-b.s);
    for(let b=0;b<bars;b+=mlen)m.forEach(n=>{const s=b*16+n.s;if(s<bars*16)out.push({s,iv:n.iv+rootOf(s),l:n.l,v:n.v})});
    /* "dubbla och lägg till en": en enkel takt får en extra ton varannan takt, så mönstret blir två takter långt (fråga–svar) */
    if(mlen===1){const free=[...Array(16).keys()].filter(i=>i%4&&!m.some(n=>n.s===i));if(free.length){const st=pick(r,free),iv=+pickW(r,pal);
      for(let b=1;b<bars;b+=2)out.push({s:b*16+st,iv:iv+rootOf(b*16),l:1,v:.72})}}
    for(let b=3;b<bars;b+=4){const inBar=out.filter(n=>Math.floor(n.s/16)===b);if(inBar.length&&r()<.7)pick(r,inBar).iv+=pick(r,[12,-12,2,-2,5])}}
  /* ingen ton får hänga in i nästa ton på samma tonhöjd */
  out.sort((a,b)=>a.s-b.s);out.forEach((n,i)=>{const nx=out.find((m,j)=>j>i&&m.s>n.s);if(nx)n.l=Math.max(1,Math.min(n.l,nx.s-n.s+(type==='stab'?0:1)))});
  out.type=type;return out}

/* ---- ljuden: BLONDA VÅG ----
   Basen är två lager, som i Victorys låtar: SEED:s rena sub på grundtonen och ett VÅG-ljud på samma ton som klanglager
   (högpassat, så suben står för grundtonen). Melodin är ett VÅG-ljud. Varje idé får en egen variant av fabriksljudet:
   filter, kuvert, wavetable-position, detune och mättnad flyttas inom rimliga gränser. */
const VAG_PICK={
  bass:{minimal:{'deep pluck':3,'square blip':3,'stussy roll':2,'sub organ':2,'fm rumble':2,'rubber offbeat':2,'acid våg':1},
        house:{'stussy roll':4,'warm moog':3,'donk':3,'deep pluck':1,'sub organ':1},
        rolling:{'reese roll':3,'fm rumble':3,'stussy roll':2,'square blip':2,'warm moog':1},
        psy:{'psy roll':4,'psy tight':3,'acid våg':2}},
  /* melodityp → ljudroller */
  stab:{minimal:{'dub stab':4,'deep chord':2,'glass keys':2,'rave stab':1},house:{'deep chord':4,'soft stab':3,'dub stab':2,'tine keys':2,'glass keys':1},
        rolling:{'dub stab':3,'rave stab':2,'glass keys':1},psy:{'rave stab':2,'dub stab':1}},
  lead:{minimal:{'square lead':3,'fm twang':2,'acid lead':1},house:{'tine keys':2,'square lead':2,'glass keys':2},rolling:{'square lead':2,'acid lead':2,'fm twang':1},
        psy:{'psy saw lead':4,'sync lead':3,'acid lead':2,'psy zap':1}},
  stutter:{minimal:{'stutter pad':4,'dub stab':2,'deep chord':1},house:{'stutter pad':4,'deep chord':2,'soft stab':2,'glass keys':1},rolling:{'stutter pad':3,'dub stab':2},psy:{'stutter pad':1}},
  mel:{minimal:{'fm twang':3,'melodic pluck':3,'marimba blip':2,'vox blip':2,'wood click':2,'square lead':1},house:{'melodic pluck':3,'chord pluck':2,'porta pluck':2,'marimba blip':2,'glass keys':2,'fm twang':1},
       rolling:{'fm twang':3,'wood click':2,'vox blip':2,'melodic pluck':2,'marimba blip':1},psy:{'sync lead':3,'psy zap':3,'acid lead':2,'psy saw lead':2}}};
function vary(r,P,genre){const L=(a,b)=>lerp(r,a,b),X=JSON.parse(JSON.stringify(P)),psy=genre==='psy';
  if(X.filter){X.filter.cut*=Math.pow(2,L(-.35,.35));X.filter.res=Math.min(.9,Math.max(0,(X.filter.res||0)+L(-.06,.06)))}
  ['env1','env2'].forEach(k=>{if(X[k]){X[k].d*=L(.75,1.35)*(psy&&X.role==='bass'?.85:1);X[k].r*=L(.8,1.25)}});
  ['A','B','C'].forEach(k=>{const O=X[k];if(O&&O.on){O.pos=Math.min(1,Math.max(0,(O.pos||0)+L(-.1,.1)));if(O.det)O.det*=L(.7,1.3);if(O.warpAmt)O.warpAmt*=L(.7,1.3)}});
  if(X.dist&&X.dist.amt)X.dist.amt*=L(.6,1.3);
  ['lfo1','lfo2'].forEach(k=>{if(X[k]&&X[k].bars>=1)X[k].bars=pick(r,[1,2,4])});
  const F=X.fx||(X.fx={});if(F.dly){F.dly.mix*=L(.75,1.3);F.dly.fb=Math.min(.7,F.dly.fb*L(.85,1.15))}if(F.verb){F.verb.mix*=L(.75,1.3);F.verb.decay=Math.min(.9,F.verb.decay*L(.92,1.08))}
  if(F.cho!=null)F.cho*=L(.7,1.3);
  return X}
/* effektkedjan ur ljudets fx-spec (efter vary) */
function mel_fx(P,L){const F=P.fx||{},d=F.dly||{sync:4,fb:.3,mix:.22,tone:2400},v=F.verb||{decay:.7,mix:.28,pre:20,duck:.2};
  return {cho:F.cho!=null?F.cho:.3,dly:d.mix,sync:d.sync,fb:d.fb,tone:d.tone,type:d.type||'pingpong',plate:v.mix,decay:v.decay,pre:v.pre!=null?v.pre:20,duck:v.duck||0}}
/* makron: fyra rattar per lager som ändrar ljudet men inte tonerna (−1..1, 0 = som ljudet är) */
function applyMacro(part,m){if(!m)return;const P=part.patch;
  if(m.tone){const k=Math.pow(2,m.tone*1.2);if(P.filter)P.filter.cut=Math.min(16000,P.filter.cut*k);if(part.lp)part.lp=Math.min(16000,part.lp*Math.pow(2,m.tone*.8))}
  if(m.decay){const k=Math.pow(2,m.decay*1.3);['env1','env2'].forEach(e=>{if(P[e]){P[e].d*=k;P[e].r*=Math.pow(2,m.decay)}})}
  if(m.drive){const a=Math.max(0,m.drive);if(m.drive>0){P.dist=P.dist||{type:'soft',amt:0,mix:.7};P.dist.amt=Math.min(1,(P.dist.amt||0)+a*.6);P.dist.mix=Math.max(P.dist.mix||0,.4+a*.4);if(P.filter)P.filter.drive=Math.min(1,(P.filter.drive||0)+a*.4)}
    else if(P.dist)P.dist.amt*=1+m.drive}
  if(m.space){const k=Math.pow(2,m.space*1.2);if(part.fx){part.fx.dly=Math.min(.65,part.fx.dly*k);part.fx.plate=Math.min(.65,part.fx.plate*k);if(m.space>0)part.fx.decay=Math.min(.92,part.fx.decay+m.space*.08)}
    if(part.space!=null)part.space=Math.min(.4,(part.space||0)*k+(m.space>0?m.space*.05:0))}}
function genSound(seed,genre,melType,force,bassArch,melChord){const r=rng(seed),G=GENRES[genre],L=(a,b)=>lerp(r,a,b),LR=a=>lerp(r,a[0],a[1]),psy=genre==='psy';
  const bp=force&&force.bass&&VAG.PRESETS[force.bass]?force.bass:pickW(r,VAG_PICK.bass[genre]);   /* ljudet beror bara på ljudfröet: ny bas eller melodi behåller ljudet */
  const mp=force&&force.mel&&VAG.PRESETS[force.mel]?force.mel:(melChord==='porta'?'porta pluck':pickW(r,VAG_PICK[melType==='stutter'?'stutter':melType==='stab'?'stab':melType==='lead'?'lead':'mel'][genre]));
  const sub={rel:LR(G.sub.rel),sat:LR(G.sub.sat),glide:r()<G.sub.glide?L(.02,.06):0,att:L(.002,.005)};
  const ch={eng:'vag',preset:bp,patch:vary(r,VAG.PRESETS[bp],genre),db:LR(G.charDb),hp:psy?L(70,95):L(85,120),lp:psy?L(3200,5200):L(1800,3600),
    width:psy?L(.1,.25):L(.3,.6),space:psy?0:L(.04,.12),mod:{depth:psy?L(.1,.25):L(.15,.35),cycles:pick(r,[1,2]),phase:r()}};
  const bass={eng:'vag',sub,ch,preset:bp};
  if(ch.patch.fx){if(ch.patch.fx.cho!=null)ch.width=psy?Math.min(ch.width,ch.patch.fx.cho):ch.patch.fx.cho;if(ch.patch.fx.space!=null&&!psy)ch.space=ch.patch.fx.space}
  /* melodins effekter kommer från ljudet (varje preset har sin kedja: chorus → eko → rum), med lite variation per idé */
  const mel={eng:'vag',preset:mp,patch:vary(r,VAG.PRESETS[mp],genre),lp:LR(G.melLp),mod:{depth:L(.25,.6),cycles:pick(r,[1,1,2]),phase:r()}};
  mel.fx=mel_fx(mel.patch);
  const K=G.kick,kick={};for(const k in K)kick[k]=LR(K[k]);
  return {bass,mel,kick}}

/* kicken stäms till tonarten */
function kickHz(key){/* kickens svans på basens grundton (rådet i alla psy- och techno-guider), i oktaven närmast 50 Hz inom 38–65 Hz;
  bara om grundtonen inte ryms där tas kvinten */
  let best=50,bd=1e9;[0,7].forEach(iv=>{for(let o=-1;o<3;o++){const f=440*Math.pow(2,(key+iv+12*o+24-69)/12);if(f<38||f>65)continue;const d=Math.abs(Math.log2(f/50))+(iv?1:0);if(d<bd){bd=d;best=f}}});return best}


/* ---------- trummor: Victorys one-shots ----------
   Ljuden: kick_rome, kick_vintage (eller SEED:s egen syntkick), hat_lil (sluten), hat_axis och hat_scoter (öppna), clap_cluck, clap_grid,
   tom_low, och FX: fx_reverse in i ettan, fx_impact eller fx_abyss på ettan.
   Mönstren följer stilarna: öppen hihat på offbeat, slutna 16-delar som driver (mer i rolling och psy), clap på 2 och 4,
   en låg tom som studsar mellan kickarna, och en liten fill i loopens sista takt. */
const KIT={
  minimal:{kick:{synth:3,kick_rome:2,kick_vintage:2},open:{hat_scoter:2,hat_axis:1},clap:{clap_cluck:3,clap_grid:2},openOff:.5,six:.55,tom:.7,clapPat:{'24':3,'4':1,'24g':1},fx:{fx_abyss:1,fx_impact:1}},
  house:{kick:{synth:2,kick_rome:3,kick_vintage:3},open:{hat_axis:3,hat_scoter:2},clap:{clap_grid:3,clap_cluck:2},openOff:.9,six:.6,tom:.45,clapPat:{'24':5,'24g':2},fx:{fx_impact:2,fx_abyss:1}},
  rolling:{kick:{synth:3,kick_rome:2,kick_vintage:2},open:{hat_scoter:3,hat_axis:2},clap:{clap_grid:3,clap_cluck:2},openOff:.85,six:.9,tom:.55,clapPat:{'24':4,'4':1},fx:{fx_impact:1,fx_abyss:1}},
  psy:{kick:{synth:5,kick_rome:1,kick_vintage:1},open:{hat_axis:3,hat_scoter:1},clap:{clap_grid:2,clap_cluck:1},openOff:1,six:.95,tom:.12,clapPat:{'24':2,'none':2,'4':1},fx:{fx_impact:2,fx_abyss:1}}};
/* kickarnas kropp (uppmätt: tonhöjden runt 0,14 s efter anslaget) – stäms med uppspelningshastigheten till tonartens grundton eller kvint */
const KBODY={kick_rome:50,kick_vintage:55};
function kickTune(key,id){const f=KBODY[id];if(!f)return {rate:1,hz:f};let best=1,bd=9;
  [0,7].forEach(iv=>{for(let o=-1;o<4;o++){const c=440*Math.pow(2,(key+iv+12*o-69)/12),st=12*Math.log2(c/f);if(Math.abs(st)<Math.abs(bd)&&Math.abs(st)<=3.6){bd=st;best=c/f}}});
  return {rate:best,hz:f*best}}
function genDrums(seed,genre,bars,dens,force){const r=rng(seed),K=KIT[genre],out=[],N=bars*16,f=force||{};
  const kick=f.kick&&(f.kick==='synth'||KBODY[f.kick])?f.kick:pickW(r,K.kick),open=pickW(r,K.open),clap=f.clap&&/^clap_/.test(f.clap)?f.clap:pickW(r,K.clap),fxHit=f.fx&&/^fx_/.test(f.fx)?f.fx:pickW(r,K.fx);
  const d=Math.max(0,Math.min(1,dens)),hv=(a)=>Math.max(.15,Math.min(1,a+(r()-.5)*.12)),hd=()=>(r()-.5)*.006;
  /* öppen hihat på offbeat (annars den slutna, hårdare) */
  const offOpen=r()<K.openOff;
  /* slutna 16-delar: mall och hur många, efter täthet */
  const sixOn=r()<K.six*(.45+d*.9),tpl=pick(r,genre==='psy'||genre==='rolling'?['all','all','between','push']:['between','push','all','sparse']);
  const clapPat=pickW(r,K.clapPat);
  const tomOn=r()<K.tom,tomPos=[];if(tomOn&&genre!=='psy'&&r()<.35)tomPos.push(1,7,10,17,23,26,31);   /* slagverksloopen (Wax Dubs): runt slagen, aldrig på dem */
  else if(tomOn){const cand=[3,6,7,10,11,14,19,22,23,26,27,30];const k=1+Math.floor(r()*(genre==='minimal'?3:2));while(tomPos.length<k){const c=pick(r,cand);if(tomPos.indexOf(c)<0)tomPos.push(c)}}
  const fill=pickW(r,{none:2,clap:2,tom:tomOn?2:0,hat:1});
  for(let s=0;s<N;s++){const q=s%4,b=s%16,lastBar=s>=N-16;
    if(q===2)out.push({s,id:offOpen?open:'hat_lil',v:hv(offOpen?.85:.9),dt:hd(),kind:'hat'});
    if(sixOn&&q!==2){let on=false,v=.45;
      if(tpl==='all'){on=true;v=q===0?.5:q===1?.38:.55}else if(tpl==='between'){on=q===1||q===3;v=q===3?.55:.4}else if(tpl==='push'){on=q===3;v=.5}else{on=(q===3&&b%8===7)||(q===1&&r()<.3);v=.45}
      if(on&&d<.3&&q===1)on=false;if(on)out.push({s,id:'hat_lil',v:hv(v),dt:hd(),kind:'hat'})}
    if(clapPat!=='none'&&(b===12||(b===4&&clapPat!=='4')))out.push({s,id:clap,v:hv(.92),dt:0,kind:'clap'});
    if(clapPat==='24g'&&b===15&&s%32===31)out.push({s,id:clap,v:.42,dt:0,kind:'clap'});
    if(tomOn&&tomPos.indexOf(s%32)>=0)out.push({s,id:'tom_low',v:hv(.8),dt:hd(),kind:'tom'});
    if(lastBar){if(fill==='clap'&&(b===14||b===15))out.push({s,id:clap,v:b===15?.75:.55,dt:0,kind:'clap'});
      if(fill==='tom'&&b>=13&&b!==12)out.push({s,id:'tom_low',v:.55+(b-13)*.12,dt:0,kind:'tom'});
      if(fill==='hat'&&b>=12&&q!==2&&!(sixOn&&tpl==='all'))out.push({s,id:'hat_lil',v:.5,dt:0,kind:'hat'})}}
  /* samma steg två gånger (fill + mönster): behåll den starkaste */
  const seen={},hits=[];out.forEach(h=>{const k=h.s+h.id;if(seen[k]){if(h.v>seen[k].v)seen[k].v=h.v}else{seen[k]=h;hits.push(h)}});
  hits.sort((a,b)=>a.s-b.s);
  return {hits,kit:{kick,open:offOpen?open:'hat_lil',clap:clapPat==='none'?null:clap,tom:tomOn,six:sixOn?tpl:null,fill},fx:{hit:fxHit,rev:'fx_reverse'}}}


/* ---------- modulärt slagverk (efter Baychimo-loopen) ----------
   Korta, stämda blippar (2–25 ms) i tonartens skala, slumpvis panorerade, som ändras från takt till takt (takt 3 = takt 1),
   låga "klunk" på 6 och 14 (3-3-2 tillsammans med kicken), ibland en takt med täta tick, och en aning efter takten (+3–8 ms). */
const MOD_ON={minimal:.6,rolling:.45,house:.3,psy:.22};
/* ---- STUDIO: en takt (16 steg) i SEQ.3:s format ----
   o: {genre, seedH, seed, key (-1 = slumpa), what: 'bass'|'mel'|'drums', dens 0..1}
   Svar: {key, bpm, notes:[{s,l,n,v}]} för bas/melodi (MIDI-toner som SEED: bas runt E1–D#2 + en oktav för SEQ.3:s
   basljud, melodi en tretonsoktav ovanför) eller {drums:{kick:[v…16], hat, ohat, clap, tom}} för trummor. */
function studioGen(o){
  var g=GENRES[o.genre]?o.genre:'minimal',H=harmony(o.seedH>>>0,g,{key:o.key==null?-1:o.key,bpm:0}),dens=o.dens==null?.5:o.dens;
  var R=24+H.key;if(R<28)R+=12;
  if(o.what==='drums'){var d=genDrums(o.seed>>>0,g,1,dens),out={kick:[],hat:[],ohat:[],clap:[],tom:[]};
    for(var i=0;i<16;i++){out.kick.push(0);out.hat.push(0);out.ohat.push(0);out.clap.push(0);out.tom.push(0)}
    for(var s=0;s<16;s+=4)out.kick[s]=s===0?1:.95;
    d.hits.forEach(function(h){if(h.s<0||h.s>15)return;var k=h.kind==='hat'?(h.id===d.kit.open?'ohat':'hat'):h.kind;if(out[k])out[k][h.s]=Math.max(out[k][h.s],h.v)});
    return {key:H.key,bpm:H.bpm,drums:out}}
  var list,M;
  if(o.what==='bass'){list=genBass(o.seed>>>0,g,H,4,dens);list.forEach(function(n){n.n=R+n.iv;while(n.n<28)n.n+=12;while(n.n>R+19)n.n-=12;n.n+=12})}
  else{var mel=genMel(o.seed>>>0,g,H,4,dens);M=R+(mel.type==='stab'||mel.type==='stutter'?24:36)+(mel.type==='lead'&&R+36<50?12:0);
    list=mel;list.forEach(function(n){n.n=M+n.iv;while(n.n>98)n.n-=12;while(n.n<40)n.n+=12})}
  /* SEED skriver fyra takter; STUDIO tar den första takten som har minst två toner (en del melodier börjar senare) */
  var bar=0;for(var b=0;b<4;b++){if(list.filter(function(n){return Math.floor(n.s/16)===b}).length>=2){bar=b;break}}
  list=list.filter(function(n){return Math.floor(n.s/16)===bar}).map(function(n){var c={};for(var k in n)c[k]=n[k];c.s=n.s-bar*16;return c});
  var notes=[];list.forEach(function(n){if(n.s>=0&&n.s<16)notes.push({s:n.s,l:Math.max(.25,Math.min(16-n.s,n.l||1)),n:n.n,v:Math.max(.1,Math.min(1,n.v||.8))})});
  return {key:H.key,bpm:H.bpm,notes:notes}}

/* ---- STUDIO: en hel låt (FLÖDE-planens teorimotor, första versionen) ----
   Fyra mönster A–D = fyra ackord ur en ackordföljd i moll (en "scen" per ackord). Varje mönster får pad (ackordet med
   röstföring: närmaste omvändning mot förra ackordet), keys (stötar efter stilen), bas (SEEDs basgång på ackordets
   grundton, tonerna i tonarten), lead (SEEDs melodi i tonarten, betonade slag på ackordtoner) och trummor (SEED).
   Arrangemanget är en energikurva: delar som spelar ett mönster och tystar spår (intro → bygg → drop → break → drop → outro).
   o: {genre, seedH, seed, key (-1 = slumpa)} → {key, bpm, chords:[namn×4], patterns:[{notes:{bass,keys,lead,pad}, drums}], sections:[…]} */
var STUDIO_SCALE=[0,2,3,5,7,8,10];   /* naturlig moll */
var STUDIO_PROG={
  minimal:[[0,0,8,10],[0,5,0,8],[0,0,0,10],[0,8,0,5]],
  house:[[0,8,3,10],[0,5,8,7],[0,10,8,10],[8,10,0,0],[0,3,8,10]],
  rolling:[[0,8,3,10],[0,10,8,7],[0,5,8,10]],
  psy:[[0,0,1,0],[0,0,10,8],[0,8,10,0]]};
function studioChord(rootIv){ /* treklang/septimackord byggd på tonartens steg (moll) */
  var i=STUDIO_SCALE.indexOf(((rootIv%12)+12)%12);if(i<0)i=0;var out=[];
  for(var k=0;k<4;k++){var j=i+k*2;out.push(STUDIO_SCALE[j%7]+12*Math.floor(j/7))}return out} /* intervall från tonartens grundton */
function studioChordName(key,rootIv){var N=['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'],c=studioChord(rootIv),third=c[1]-c[0];
  return N[((key+rootIv)%12+12)%12]+(third===3?'m':'')+((c[2]-c[0])===6?'dim':'')}
function studioSnap(n,key,pcs){var best=n,bd=99;for(var d=-6;d<=6;d++){var pc=(((n+d-key)%12)+12)%12;if(pcs.indexOf(pc)>=0&&Math.abs(d)<bd){bd=Math.abs(d);best=n+d}}return best}
function studioVoice(prev,ivs,key){ /* röstföring: välj omvändning och oktav närmast förra ackordet, inom 53–76 */
  var cands=[];for(var inv=0;inv<4;inv++)for(var oct=3;oct<=6;oct++){var v=[];for(var k=0;k<4;k++){var iv=ivs[(k+inv)%4]+(k+inv>=4?12:0);v.push(oct*12+key+iv)}
    if(v[0]>=53&&v[3]<=78)cands.push(v)}
  if(!cands.length)cands=[ivs.map(function(i){return 60+key+i})];
  if(!prev)return cands.sort(function(a,b){return Math.abs(a[0]-60)-Math.abs(b[0]-60)})[0];
  var best=null,bd=1e9;cands.forEach(function(v){var d=0;for(var k=0;k<4;k++)d+=Math.abs(v[k]-prev[k]);if(d<bd){bd=d;best=v}});return best}
function studioSong(o){
  var g=GENRES[o.genre]?o.genre:'minimal',r=rng((o.seed>>>0)||1),H=harmony(o.seedH>>>0,g,{key:o.key==null?-1:o.key,bpm:0}),key=H.key;
  var prog=pick(r,STUDIO_PROG[g]),scalePcs=STUDIO_SCALE.slice(),pats=[],prev=null;
  for(var k=0;k<4;k++){var root=prog[k],ivs=studioChord(root),chordPcs=ivs.map(function(i){return ((i%12)+12)%12}).map(function(i){return (i+key)%12-key}).map(function(i){return ((i%12)+12)%12});
    /* pad: hela takten */
    var v=studioVoice(prev,ivs,key);prev=v;var pad=v.map(function(n){return {s:0,l:16,n:n,v:.62}});
    /* keys: stötar (house/rolling efter slagen, minimal glesa, psy inga) */
    var keys=[],stab=g==='house'?[2,6,10,14]:g==='rolling'?[2,5,10,13]:g==='minimal'?(r()<.5?[3,11]:[6,14]):[];
    stab.forEach(function(s){v.slice(0,3).forEach(function(n){keys.push({s:s,l:.75,n:n+12>84?n:n+12,v:.7})})});
    /* bas: SEED på ackordets grundton, i tonarten */
    var HB={key:((key+root)%12+12)%12,roots:[0,0,0,0],bpm:H.bpm},bl=genBass(((o.seed>>>0)+k*7919)>>>0,g,HB,4,.5);
    var R=24+HB.key;if(R<28)R+=12;var bass=[];
    bl.filter(function(n){return n.s<16}).forEach(function(n){var nn=R+n.iv;while(nn<28)nn+=12;while(nn>R+19)nn-=12;nn=studioSnap(nn+12,key,scalePcs);bass.push({s:n.s,l:Math.max(.25,Math.min(16-n.s,n.l||1)),n:nn,v:Math.min(1,n.v||.8)})});
    if(!bass.length)bass=[{s:0,l:2,n:R+12,v:.9}];
    /* lead: SEED i tonarten, betonade slag på ackordtoner */
    var ml=genMel(((o.seed>>>0)+k*104729)>>>0,g,H,4,.5),M=24+key;if(M<28)M+=12;M+=36;var lead=[];
    var bar=0;for(var b=0;b<4;b++){if(ml.filter(function(n){return Math.floor(n.s/16)===b}).length>=2){bar=b;break}}
    ml.filter(function(n){return Math.floor(n.s/16)===bar}).forEach(function(n){var s=n.s-bar*16,nn=M+n.iv;while(nn>96)nn-=12;while(nn<52)nn+=12;
      nn=studioSnap(nn,key,s%4===0?chordPcs:scalePcs);lead.push({s:s,l:Math.max(.25,Math.min(16-s,n.l||1)),n:nn,v:Math.min(1,n.v||.8)})});
    /* trummor: SEED, tätare mot slutet av följden */
    var d=studioGen({genre:g,seedH:o.seedH,seed:((o.seed>>>0)+k*31337)>>>0,what:'drums',dens:.35+k*.15,key:key}).drums;
    pats.push({chord:studioChordName(key,root),notes:{bass:bass,keys:keys,lead:lead,pad:pad},drums:d})}
  /* energikurvan: vilka spår som tystas i varje del */
  var all=['kick','snare','clap','hat','ohat','perc','tom','bass','keys','lead','pad'],keep=function(on){return all.filter(function(t){return on.indexOf(t)<0})};
  var form=g==='psy'?[['intro',0,8,['kick','hat','pad']],['bygg',1,8,['kick','hat','ohat','bass','pad']],['drop',2,16,all],['break',3,8,['pad','lead']],['drop 2',2,16,all],['outro',0,8,['kick','hat','bass']]]
                    :[['intro',0,8,['kick','hat','perc']],['bygg',1,8,['kick','hat','ohat','perc','bass','pad']],['drop',2,8,all],['drop',3,8,all],['break',1,8,['pad','keys','lead']],['drop 2',2,8,all],['drop 2',3,8,all],['outro',0,8,['kick','hat','perc','bass']]];
  var sections=form.map(function(f){return {nm:f[0]+' · '+pats[f[1]].chord,p:f[1],bars:f[2],m:keep(f[3]),stx:1,lp:1}});
  return {key:key,bpm:H.bpm,chords:pats.map(function(p){return p.chord}),patterns:pats,sections:sections}}
