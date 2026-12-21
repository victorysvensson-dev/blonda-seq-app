/* ================= (v517) MIDI: a synth that plays something else =================
   Victory: "en midi synth som man kan välja i synths, om man vill spela tex något från plug så kan man ta den, eller om man
   vill spela en extern synth m.m. att man kan välja midi cc program m.m."
   A new engine, "MIDI", in the synth card's engine row (registered in 105 so saved projects keep it). It makes no sound of
   its own. Its notes – the steps, the piano / MIDI keyboard live, held as long as the key – go to:
   - "midi out": an external synth (or another app) on a MIDI output you pick (or all of them) and a channel (1–16); or
   - "plug N": a module in the PLUG card (the slot's "notes from" is set to this track, so the PLUG card shows the same).
   The card has: where it goes, output, channel, program (1–128), bank (MSB, LSB), "send" (program, bank and the knobs now),
   and eight CC knobs (tap a knob to choose its CC number, drag to set 0–127; an untouched knob sends nothing) plus velocity
   (how much the steps' velocity counts) and gate (note length). Program, bank and the knobs are sent when you change them
   and again when playback starts, so the synth is set right before the first note. Stop sends note offs and "all notes off".
   Thought through:
   - project: S.mid[trackId] = {to:'out'|'p0'..'p3', port:'' (all outputs) | output id, ch, prog, bank, lsb, cc:[{n,v}×8],
     vel, gate}; saved and undone with the project (PKEYS 'mid'); S.inst[id] = 'midi'.
   - sound: 105 melVoice0 'midi' makes nothing and calls MIDSYN.voice (browser engine: the steps, with the chord the track
     would play). App engine on: the page doesn't play voices, so the steps come from the trigger0 hook below, and the C++
     engine is silent for 'midi' (Seq3::dispatch, liveNote; plugtest 1c). A muted track sends nothing (253 returns first).
   - live keys: 140 voiceStart → MIDSYN.on, 140 off → MIDSYN.off (note off when let go, not after a length). They also reach
     a PLUG module: in the app through NATIVE.note (the host gives live keys to the modules; the engine stays silent), in the
     browser through __plug.noteTo. The steps reach a module as any track's do (Seq3::trigger, 256zw's trigger hook).
   - MIDI out: the same Web MIDI access as the MIDI panel (141 MIDIX.connect; in the app the shell's CoreMIDI bridge, which
     keeps the time stamps). Times: the page's clock as the MIDI panel's "send notes" (perf). An offline render (export) never
     sends (ctx is an OfflineAudioContext then).
   - CC to a module: __plug.cc → module.cc(n, v) (app: param "\u0001<n>", plugjs __param; plugtest 1b).
   - not here: the audio export has no sound from a MIDI track (nothing to record); MIDI export (173) has its notes as any
     track's. The knobs are not yet recorded as motion. Pitch bend and aftertouch: not yet.
   - iPad and Mac: the synth card's own option row and knob tiles (256zv dresses them), the picker list (pickShow).
   ========================================================================================================== */
(()=>{if(typeof ENG==='undefined'||!ENG.midi)return;
  const CCN={0:'bank',1:'mod wheel',2:'breath',4:'foot',5:'glide time',7:'volume',8:'balance',10:'pan',11:'expression',12:'fx 1',13:'fx 2',
    64:'sustain',65:'glide',66:'sostenuto',67:'soft',68:'legato',69:'hold 2',70:'variation',71:'resonance',72:'release',73:'attack',74:'cutoff',75:'decay',
    76:'vib rate',77:'vib depth',78:'vib delay',79:'sound 10',84:'glide ctrl',91:'reverb',92:'tremolo',93:'chorus',94:'detune',95:'phaser'};
  const ccName=n=>CCN[n]||'cc '+n;
  const DEF_CC=[74,71,73,72,1,7,10,91];
  const MID=()=>{if(!S.mid||typeof S.mid!=='object'||Array.isArray(S.mid))S.mid={};return S.mid};
  const cfg=id=>{const M=MID();let c=M[id];if(!c||typeof c!=='object')c=M[id]={};
    if(typeof c.to!=='string'||!/^(out|p[0-3])$/.test(c.to))c.to='out';if(typeof c.port!=='string')c.port='';
    c.ch=Math.max(0,Math.min(15,c.ch|0));for(const k of ['prog','bank','lsb'])c[k]=typeof c[k]==='number'?Math.max(-1,Math.min(127,c[k]|0)):-1;
    /* fixed in place (the knobs hold these objects; a new array here would lose what they set) */
    if(!Array.isArray(c.cc)||c.cc.length!==8)c.cc=DEF_CC.map(n=>({n,v:-1}));c.cc.forEach((x,i)=>{if(!x||typeof x!=='object'){c.cc[i]={n:DEF_CC[i],v:-1};return}
      const n=Math.max(0,Math.min(127,(x.n!=null?x.n:DEF_CC[i])|0)),v=typeof x.v==='number'&&isFinite(x.v)?Math.max(-1,Math.min(127,Math.round(x.v))):-1;if(x.n!==n)x.n=n;if(x.v!==v)x.v=v});
    if(typeof c.vel!=='number')c.vel=1;if(typeof c.gate!=='number')c.gate=.9;return c};
  const is=i=>{const tr=TRACKS[i];return !!(tr&&tr.mel&&S.inst[tr.id]==='midi')};
  const live=()=>typeof ctx!=='undefined'&&ctx&&!(typeof OfflineAudioContext!=='undefined'&&ctx instanceof OfflineAudioContext);
  /* ---- MIDI out ---- */
  let acc=null,asking=null,denied=false;
  const access=()=>{if(acc||asking||denied)return asking;if(!window.MIDIX||!MIDIX.connect)return null;asking=Promise.resolve(MIDIX.connect()).then(a=>{acc=a||null;if(!a)denied=true;asking=null;if(acc){try{acc.addEventListener&&acc.addEventListener('statechange',()=>refresh())}catch(e){}}refresh();return acc}).catch(()=>{denied=true;asking=null;refresh()});return asking};
  const outs=()=>acc?[...acc.outputs.values()]:[];
  const perf=t=>t==null||!live()?performance.now():performance.now()+Math.max(0,(t-ctx.currentTime)*1000);
  const ON=new Map();   /* 'ch:note' → when its note off goes out (perf ms; Infinity: a key still held) – stop lets go of what is still on or waiting */
  function raw(id,bytes,t){const c=cfg(id);if(c.to!=='out')return 0;if(!acc){access();return 0}const ts=perf(t);let n=0;
    for(const o of outs())if(!c.port||o.id===c.port){try{o.send(bytes,ts);n++}catch(e){globalThis.__el&&globalThis.__el(e)}}return n}
  const vel=(c,v)=>Math.max(1,Math.min(127,Math.round(127*((1-c.vel)*.8+c.vel*(v==null?.8:v)))));
  const noteOn=(id,n,v,t)=>{const c=cfg(id);n=Math.max(0,Math.min(127,Math.round(n)));if(raw(id,[0x90|c.ch,n,vel(c,v)],t))ON.set(c.ch+':'+n,Infinity);pulse(id)};
  const noteOff=(id,n,t)=>{const c=cfg(id);n=Math.max(0,Math.min(127,Math.round(n)));if(raw(id,[0x80|c.ch,n,0],t))ON.set(c.ch+':'+n,perf(t))};
  const tuneOf=id=>Math.round(((S.params||{})[id]||{}).tune||0);
  /* program, bank and the knobs: out, or the knobs to a PLUG module */
  function setup(id,t){const c=cfg(id);
    if(c.to==='out'){if(c.bank>=0)raw(id,[0xB0|c.ch,0,c.bank],t);if(c.lsb>=0)raw(id,[0xB0|c.ch,32,c.lsb],t);if(c.prog>=0)raw(id,[0xC0|c.ch,c.prog],t);c.cc.forEach(x=>{if(x.v>=0)raw(id,[0xB0|c.ch,x.n,x.v],t)})}
    else c.cc.forEach(x=>{if(x.v>=0)ccPlug(c,x.n,x.v)})}
  const ccPlug=(c,n,v)=>{const k=+c.to.slice(1);try{window.__plug&&__plug.cc(k,n,v)}catch(e){globalThis.__el&&globalThis.__el(e)}};
  function sendCC(id,n,v){const c=cfg(id);if(c.to==='out')raw(id,[0xB0|c.ch,n,v]);else ccPlug(c,n,v)}
  /* ---- notes ---- */
  /* the steps (browser engine: from 105 melVoice0, with the chord the track plays) */
  function voice(id,t,v,note,len,vc){if(!live())return;const c=cfg(id);if(c.to!=='out'){pulse(id);return}   /* to a module: Seq3::trigger / 256zw already gave it the note */
    const base=note+tuneOf(id),L=Math.max(.02,(len||.2)*c.gate);(Array.isArray(vc)&&vc.length?vc:[0]).forEach(iv=>{noteOn(id,base+iv,v,t);noteOff(id,base+iv,t+L)})}
  /* the steps with the app engine on (the page plays no voices then): the chord as 105 melVoice0 would choose it */
  function stepNat(i,t,v,note,ls){const id=TRACKS[i].id,M=(S.vm||{})[id],single=(S.chord&&S.chord[id]===0)||(M&&(M.m|0));
    const vc=single?[0]:id==='pad'&&typeof scaleChord==='function'?scaleChord(note):(typeof VOIC!=='undefined'&&VOIC[id])||[0];voice(id,t,v,note,60/S.bpm/4*(ls||1),vc)}
  {const _t=trigger0;trigger0=function(i,t,vel,note,ls){try{if(window.__natIsOn&&__natIsOn()&&SCHED&&is(i)&&!isMuted(i))stepNat(i,t,vel,note==null?60:note,ls)}catch(e){globalThis.__el&&globalThis.__el(e)}return _t.apply(this,arguments)}}
  /* live keys (140): held as long as the key */
  const NAT=()=>window.NATIVE&&NATIVE.on&&NATIVE.on();
  function on(i,n,v,t){const id=TRACKS[i].id,c=cfg(id);if(c.to==='out')noteOn(id,n+tuneOf(id),v,t);else pulse(id);
    try{if(NAT())NATIVE.note(i,n,v,true,t);else if(window.__plug)__plug.noteTo(id,true,n+tuneOf(id),v,t)}catch(e){globalThis.__el&&globalThis.__el(e)}}
  function off(i,n,t){const id=TRACKS[i].id,c=cfg(id);if(c.to==='out')noteOff(id,n+tuneOf(id),t);
    try{if(NAT())NATIVE.note(i,n,0,false);else if(window.__plug)__plug.noteTo(id,false,n+tuneOf(id),0,t)}catch(e){globalThis.__el&&globalThis.__el(e)}}
  /* play: program, bank and knobs just before the first note; stop: everything off */
  const midIds=()=>TRACKS.filter(t=>t.mel&&S.inst[t.id]==='midi').map(t=>t.id);
  /* stop: the notes still waiting (sent ahead with a time stamp) are dropped where the output can (Chrome, the app: clear),
     then a note off for every note sent on and "all notes off" (CC 123) on each channel in use */
  function panic(soft){const sent=new Set();if(!soft&&midIds().some(id=>cfg(id).to==='out'))outs().forEach(o=>{try{o.clear&&o.clear()}catch(e){}});
    midIds().forEach(id=>{const c=cfg(id);if(c.to!=='out')return;const key=c.port+'|'+c.ch;
      const now=performance.now();ON.forEach((at,k)=>{const [ch,n]=k.split(':').map(Number);if(ch===c.ch&&at>now-2)raw(id,[0x80|ch,n,0])});if(!sent.has(key)){sent.add(key);raw(id,[0xB0|c.ch,123,0]);raw(id,[0xE0|c.ch,0,64])}   /* (v520) and the pitch wheel back to the middle */});ON.clear()}
  if(window.MIDIX){const X=MIDIX,_s=X.start,_e=X.stop;X.start=function(t){const r=_s.apply(this,arguments);try{midIds().forEach(id=>setup(id,Math.max(0,(t||0)-.02)))}catch(e){globalThis.__el&&globalThis.__el(e)}return r};
    X.stop=function(){const r=_e.apply(this,arguments);try{panic()}catch(e){globalThis.__el&&globalThis.__el(e)}return r}}
  /* a stop while nothing else stops MIDIX (110 calls MIDIX.stop only while playing): the notes held by a key are let go by 140 */
  /* ---- destination: a PLUG slot follows ---- */
  function bindPlug(id,to){const L=window.__plug?__plug.slots():null;if(!L)return;
    for(let k=0;k<4;k++){const s=L[k];if(!s)continue;if(to==='p'+k){if(s.from!==id){s.from=id}}else if(s.from===id)s.from='none'}
    try{__plug.paint();__plug.save()}catch(e){globalThis.__el&&globalThis.__el(e)}}
  const plugName=k=>{try{const s=__plug.slots()[k];return s?(s.name||'module'):null}catch(e){return null}};
  /* ---- the card ---- */
  const touch=()=>{try{pushHist()}catch(e){}};
  const pick=(anchor,list,cur,f,groups)=>{if(window.pickShow)pickShow(anchor,list,cur,f,groups)};
  /* the settings row: the small synth card's #engOpts, or the full synth screen's MIDI section (v519) */
  function card(id,ob){id=id||TRACKS[synT].id;if((S.inst[id]||'analog')!=='midi')return;ob=ob||document.getElementById('engOpts');if(!ob)return;const c=cfg(id);ob.hidden=false;ob.innerHTML='';
    const mk=(txt,fn,cls)=>{const b=document.createElement('button');b.className='eopt'+(cls?' '+cls:'');b.textContent=txt;b.onclick=e=>{e.stopPropagation();fn(e.currentTarget)};ob.appendChild(b);return b};   /* stopPropagation: the small card's pop-up (256q) stays open while a list is chosen */
    /* the small card's button (256q: the text of the row's .on option) reads where it plays */
    {const sm=document.createElement('span');sm.className='eopt on md-sum';sm.textContent=c.to==='out'?'midi out · ch '+(c.ch+1)+(c.prog>=0?' · prog '+(c.prog+1):''):'plug '+(+c.to.slice(1)+1)+' · '+(plugName(+c.to.slice(1))||'empty');ob.appendChild(sm)}
    const toTxt=c.to==='out'?'midi out':'plug '+(+c.to.slice(1)+1)+(plugName(+c.to.slice(1))?' · '+plugName(+c.to.slice(1)):' · empty');
    mk('to · '+toTxt+' ▾',b=>{const L=[['out','midi out','out']];for(let k=0;k<4;k++){const n=plugName(k);if(n)L.push(['p'+k,'plug '+(k+1)+' · '+n,'plug'])}
      if(L.length===1)toast('midi · load a module in PLUG to play it from here');pick(b,L.map(x=>x[1]),L.findIndex(x=>x[0]===c.to),i=>{touch();c.to=L[i][0];bindPlug(id,c.to);save();if(c.to==='out')access();setup(id);refresh()},L.map(x=>x[2]))});
    if(c.to==='out'){
      const O=outs(),pn=c.port?(O.find(o=>o.id===c.port)||{}).name||'not connected':'all outputs';
      mk('output · '+pn+' ▾',async b=>{await access();const L=[['','all outputs'],...outs().map(o=>[o.id,o.name||'output'])];if(c.port&&!L.some(x=>x[0]===c.port))L.push([c.port,'(not connected)']);
        pick(b,L.map(x=>x[1]),L.findIndex(x=>x[0]===c.port),i=>{touch();c.port=L[i][0];save();refresh()})});
      mk('ch · '+(c.ch+1)+' ▾',b=>pick(b,Array.from({length:16},(_,i)=>'channel '+(i+1)),c.ch,i=>{touch();panic(true);c.ch=i;save();setup(id);refresh()}));
      mk('program · '+(c.prog<0?'off':c.prog+1)+' ▾',b=>pick(b,['off',...Array.from({length:128},(_,i)=>'program '+(i+1))],c.prog+1,i=>{touch();c.prog=i-1;save();if(c.prog>=0)raw(id,[0xC0|c.ch,c.prog]);refresh()}));
      mk('bank · '+(c.bank<0?'off':c.bank)+(c.lsb>=0?':'+c.lsb:'')+' ▾',b=>pick(b,['off',...Array.from({length:128},(_,i)=>'bank '+i)],c.bank+1,i=>{touch();c.bank=i-1;save();if(c.bank>=0){raw(id,[0xB0|c.ch,0,c.bank]);if(c.prog>=0)raw(id,[0xC0|c.ch,c.prog])}refresh()}));
      if(c.bank>=0)mk('lsb · '+(c.lsb<0?'off':c.lsb)+' ▾',b=>pick(b,['off',...Array.from({length:128},(_,i)=>'lsb '+i)],c.lsb+1,i=>{touch();c.lsb=i-1;save();if(c.lsb>=0){raw(id,[0xB0|c.ch,32,c.lsb]);if(c.prog>=0)raw(id,[0xC0|c.ch,c.prog])}refresh()}));
    }
    mk('send',()=>{if(c.to==='out'&&!acc){access().then(()=>setup(id))}else setup(id);toast('midi · '+(c.to==='out'?'program, bank and knobs sent':'knobs sent to the module'))});
    const msg=c.to!=='out'?(plugName(+c.to.slice(1))?'Plays the module in PLUG slot '+(+c.to.slice(1)+1)+': its "notes from" is this track. The knobs go to it as MIDI CC.':'That PLUG slot is empty: load a module there.')
      :denied?'MIDI is not available here (in the browser: Chrome or Edge on a computer; in the app it always is).':!acc?'Connecting to MIDI…':!outs().length?'No MIDI outputs found: connect a synth, or turn on the IAC bus on the Mac.':
      (c.port&&!outs().some(o=>o.id===c.port)?'The chosen output is not connected.':'');
    if(msg){const s=document.createElement('small');s.className='md-msg';s.textContent=msg;ob.appendChild(s)}}
  function dials(id,box){box=box||document.getElementById('engDials');if(!box)return;box.innerHTML='';const c=cfg(id);
    const tile=(label,sub,get,set,lo,hi,fmt,onTap,step)=>{const el=document.createElement('div');el.className='edial';el.innerHTML='<small></small><b><span></span><sup></sup></b><div class="bar"><i></i></div>';
      el.querySelector('small').textContent=label;el.querySelector('sup').textContent=sub||'';box.appendChild(el);
      const upd=()=>{const v=get();el.querySelector('span').textContent=fmt(v);el.querySelector('.bar i').style.width=(v<lo?0:(v-lo)/(hi-lo)*100)+'%';el.classList.toggle('md-off',v<lo)};upd();
      let y0=0,v0=0,moved=false;
      el.addEventListener('pointerdown',ev=>{ev.preventDefault();el.setPointerCapture(ev.pointerId);y0=ev.clientY;v0=Math.max(lo,get());moved=false;el.classList.add('act')});
      el.addEventListener('pointermove',ev=>{if(!el.hasPointerCapture(ev.pointerId))return;if(!moved&&Math.abs(ev.clientY-y0)<4)return;if(!moved){moved=true;touch()}
        let v=Math.min(hi,Math.max(lo,v0+(y0-ev.clientY)/200*(hi-lo)));if(step)v=Math.round(v/step)*step;if(v!==get()){set(v);upd()}});
      const up=()=>{if(!el.classList.contains('act'))return;el.classList.remove('act');if(moved)save();else if(onTap)onTap(el)};el.addEventListener('pointerup',up);el.addEventListener('pointercancel',up);return el};
    c.cc.forEach((x,i)=>tile(ccName(x.n),'cc '+x.n,()=>x.v,v=>{x.v=v;sendCC(id,x.n,v)},0,127,v=>v<0?'—':String(v),el=>{
      const L=Array.from({length:128},(_,n)=>n);pick(el,L.map(n=>n+' · '+ccName(n)),x.n,n=>{touch();x.n=n;save();if(x.v>=0)sendCC(id,x.n,x.v);refresh()})},1));
    tile('velocity','',()=>c.vel,v=>{c.vel=v},0,1,v=>Math.round(v*100)+'%');
    tile('gate','',()=>c.gate,v=>{c.gate=v},.05,1,v=>Math.round(v*100)+'%')}
  function refresh(){try{if(TRACKS[synT]&&S.inst[TRACKS[synT].id]==='midi'){card();dials(TRACKS[synT].id)}}catch(e){globalThis.__el&&globalThis.__el(e)}try{rsSig='';rsEnsure()}catch(e){globalThis.__el&&globalThis.__el(e)}}
  /* (v519) the full synth screen: a MIDI section first (where it plays, output, channel, program, bank, the CC knobs); the
     sound sections that do nothing for MIDI (the generic sound and out: filter, level …) are hidden while it is there. Voice
     (poly / mono: one note or the chord) and the notes tools stay. The same pattern as Wave's editor (256zg). */
  let rsSec=null,rsSig='';
  function rsBox(){const R=document.getElementById('rs');return R&&R.querySelector('.rs-eng')}
  function rsWant(){return document.body.classList.contains('rs-on')&&typeof RS!=='undefined'&&S.inst&&S.inst[RS.id]==='midi'}
  function rsEnsure(){const box=rsBox();if(!box)return;
    if(!rsWant()){if(rsSec&&rsSec.parentNode)rsSec.remove();box.querySelectorAll('.rs-md-hide').forEach(x=>x.classList.remove('rs-md-hide'));rsSig='';return}
    box.querySelectorAll(':scope>.rs-sec:not(.rs-md):not(.rs-vm):not(.rs-chan)').forEach(x=>x.classList.add('rs-md-hide'));
    const c=cfg(RS.id),sg=RS.id+'|'+JSON.stringify(c)+'|'+outs().map(o=>o.id).join(',')+'|'+(acc?1:0)+(denied?1:0)+'|'+[0,1,2,3].map(plugName).join(',');
    if(!rsSec){rsSec=document.createElement('section');rsSec.className='rs-sec rs-md'}
    if(rsSec.parentNode!==box||box.firstElementChild!==rsSec)box.prepend(rsSec);
    if(sg===rsSig||rsSec.querySelector('.edial.act'))return;rsSig=sg;
    rsSec.innerHTML='<h5>midi</h5><div class="md-opts"></div><div class="md-dials"></div>';card(RS.id,rsSec.querySelector('.md-opts'));dials(RS.id,rsSec.querySelector('.md-dials'))}
  setInterval(()=>{try{rsEnsure()}catch(e){globalThis.__el&&globalThis.__el(e)}},300);
  {const _ri=refreshInst;refreshInst=function(){const r=_ri.apply(this,arguments);try{const id=TRACKS[synT].id;if(S.inst[id]==='midi'){cfg(id);if(cfg(id).to==='out')access();card();dials(id)}}catch(e){globalThis.__el&&globalThis.__el(e)}return r}}
  /* the engine picture: where it plays, and a dot row that lights with each note */
  const PU={};const pulse=id=>{PU[id]=performance.now()};
  {const _d=drawEng;drawEng=function(now){const id=TRACKS[synT].id;if(S.inst[id]!=='midi')return _d.apply(this,arguments);const f=fit($('#engCv'));if(!f)return;const {c,w,h}=f;const C=cfg(id);
    const el=(performance.now()-(PU[id]||-9e9))/1000,a=el>=0&&el<1.5?Math.exp(-el*4):0;
    const step=7,cols=Math.max(1,Math.floor((w-20)/step)),y=h*.62;for(let x=0;x<cols;x++){const u=x/cols,lit=a>0&&Math.abs(u-((now/900)%1))<.08+a*.3;c.fillStyle=lit?engCol.acc:rgba(engCol.fg,.12);c.globalAlpha=lit?.4+.6*a:1;c.beginPath();c.arc(10+x*step+3,y,lit?1.8:1.1,0,6.283);c.fill()}c.globalAlpha=1;
    /* big: what it plays (the output, or the module); small: how */
    const pn=C.port?(outs().find(o=>o.id===C.port)||{}).name||'output not connected':'all outputs',big=C.to==='out'?pn:(plugName(+C.to.slice(1))||'empty slot');
    c.fillStyle=engCol.fg;c.font='300 22px "BLONDA Sans",system-ui';let tx=big;while(tx.length>3&&c.measureText(tx).width>w-20)tx=tx.slice(0,-2);if(tx!==big)tx=tx.replace(/.$/,'…');c.fillText(tx,10,30);
    c.font='500 9px "BLONDA Mono",monospace';c.globalAlpha=.6;
    c.fillText(C.to==='out'?('midi out · ch '+(C.ch+1)+(C.prog>=0?' · program '+(C.prog+1):'')+(C.bank>=0?' · bank '+C.bank:'')):('plug '+(+C.to.slice(1)+1)+' · notes and cc'),10,h-10);c.globalAlpha=1}}
  const css=document.createElement('style');css.textContent='#rs .rs-md{flex:1 1 100%!important;order:-1}#rs .rs-md-hide{display:none!important}#rs .rs-md .md-opts{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 12px}#rs .rs-md .md-opts .eopt{height:30px;padding:0 12px;border:0;background:#1C1E20;box-shadow:inset 0 0 0 1px #2E3032;color:rgba(232,230,220,.75);font:500 10.5px var(--f-mono);cursor:pointer}#rs .rs-md .md-dials{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:0}#rs .rs-md .edial{padding:10px 12px 12px;box-shadow:inset 1px 0 0 rgba(232,230,220,.08);cursor:ns-resize;touch-action:none}#rs .rs-md .edial small{font:500 9px var(--f-mono);opacity:.55;letter-spacing:.06em}#rs .rs-md .edial b{display:block;font:400 20px/1.2 var(--f-linje,\'BLONDA Linje\'),var(--f-mono);margin:6px 0 8px}#rs .rs-md .edial .bar{height:2px;background:rgba(232,230,220,.12)}#rs .rs-md .edial .bar i{display:block;height:100%;background:#ECEAE3}.md-sum{display:none!important}.md-msg{flex-basis:100%;font:10px var(--f-mono,monospace);color:rgba(232,230,220,.55);padding:2px 2px 0}.edial.md-off b span{opacity:.45}.edial sup{font:500 8px var(--f-mono,monospace);opacity:.5;margin-left:4px}';document.head.appendChild(css);
  /* a project with MIDI tracks: connect once so the first notes are not lost */
  setTimeout(()=>{try{if(midIds().some(id=>cfg(id).to==='out'))access()}catch(e){}},1200);
  /* (v520) the MIDI keyboard's wheels and knobs (256zzb): pitch bend and every CC straight on to the external synth on this
     track's channel; to a PLUG module the CCs (module.cc) – the module SDK has no pitch bend yet */
  function bend(i,v14){const id=TRACKS[i].id,c=cfg(id);if(c.to!=='out')return;const v=Math.max(0,Math.min(16383,Math.round(v14)+8192));raw(id,[0xE0|c.ch,v&127,v>>7])}
  function thru(i,n,v){const id=TRACKS[i].id,c=cfg(id);if(c.to==='out')raw(id,[0xB0|c.ch,n&127,v&127]);else ccPlug(c,n,v)}
  window.MIDSYN={is,voice,on,off,setup,panic,cfg,outs,access,raw,ccName,refresh,bend,thru,get acc(){return acc}};
})();
