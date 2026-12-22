/* ================= native audio (v292, only in the app, beta) =================
   The C++ sound engine in the app (Core/: the same sequencer, drums, DUNK, synths, strips, buses and master as the web
   version, ported) plays the project; the page stays the editor. The page sends its project whenever it changes
   (checked five times a second), and play / stop. Its own sound is cut off (nothing is built in Web Audio for the
   sequencer), but it keeps its clock for the screen (the playhead, the pads lighting up) and for MIDI out.
   Switched in the MIDI panel (v471: on from the start, see the end of this piece). Not yet in the C++ engine: samples and loops (silent),
   Grime, live glitch from the page. ================= */
(()=>{const N=window.BLONDA_NATIVE;if(!N||!N.native)return;const NA=N.native,LS='blonda.native';
  const K={on:false,last:'',st:{},muted:false,sent:null};
  /* the project for the engine; _modMeta: the range and step of every modulated engine param (from the engine definitions,
     modMax/modStepOf), so the C++ engine scales a row exactly as the page does */
  /* (v380) the loops' pitch (piece 153): the page works out each loop's playback (loopBuf: the rate, and for a pitch-locked loop a
     time-stretched copy made in its worker); the engine gets the rate, and the copy as sample 'lpst:<slot>' once it has been sent */
  const LPS={sent:[null,null,null,null],want:[null,null,null,null]};
  function loopNat(L,k){LPS.want[k]=null;try{if(!L||!L.sid||typeof loopBuf!=='function')return null;const sm=SMP.get(L.sid);if(!sm||!sm.buf)return null;
    const lb=loopBuf(L,sm);if(!lb)return null;const [buf,rate]=lb;if(buf===sm.buf)return {_rate:rate};
    const key=L.sid+'|'+S.bpm+'|'+(L.tr||0)+'|'+K.st.sr;LPS.want[k]={key,buf};return LPS.sent[k]===key?{_rate:rate,_sb:'lpst:'+k,_sbk:key}:null}catch(e){globalThis.__el&&globalThis.__el(e);return null}}
  const json=()=>{try{window.__syn&&__syn.all()}catch(e){globalThis.__el&&globalThis.__el(e)}/* (v526) every channel's own synth (256zze) */const o={};PKEYS.forEach(k=>{if(S[k]!==undefined)o[k]=S[k]});delete o.plug;   /* (v505) the PLUG slots are the page's own */
    try{if(window.__nfx&&__nfx.any())o.roll=__nfx.all()}catch(e){globalThis.__el&&globalThis.__el(e)}   /* (v491) note tools (256zt): the engine gets the notes as they play, its own code is unchanged */
    if(Array.isArray(S.loops))o.loops=S.loops.map((L,k)=>{const x=loopNat(L,k);return x?Object.assign({},L,x):L});
    try{const mm={},add=(e,M)=>{if(M&&Array.isArray(M.rows))M.rows.forEach(r=>{if(r&&r.dst&&!String(r.dst).startsWith('x.')){(mm[e]=mm[e]||{})[r.dst]=[modMax(e,r.dst),modStepOf(e,r.dst)]}})};Object.keys(S.mods||{}).forEach(e=>add(e,S.mods[e]));/* (v526) and every channel's own */if(S.mt&&typeof S.mt==='object')for(const id in S.mt){const T=S.mt[id];if(T&&typeof T==='object')for(const e in T)add(e,T[e])}o._modMeta=mm}catch(e){globalThis.__el&&globalThis.__el(e)}
    try{const sm={};needIds().forEach(id=>{const x=SMP.get(id);if(x)sm[id]={norm:x.norm||1,bpm:x.bpm||120,bars:x.bars||1}});o._smpMeta=sm}catch(e){globalThis.__el&&globalThis.__el(e)}
    /* Simple's per-track knobs (kept beside the project), and the Starter's two sample slots as the page has sliced them */
    if(S.enkT)o.enkT=S.enkT;
    try{o._stxE=!!(typeof STX!=='undefined'&&STX.E)}catch(e){globalThis.__el&&globalThis.__el(e)}
    try{if(o._stxE&&S.stx&&S.stx.on)o._stxPl=stxNatPl()}catch(e){globalThis.__el&&globalThis.__el(e)}
    try{if(S.stm&&window.__stmNat)o._stm=window.__stmNat()}catch(e){globalThis.__el&&globalThis.__el(e)}
    try{if(window.__chp)o._chpOn=window.__chp.isOn()?1:0}catch(e){globalThis.__el&&globalThis.__el(e)}   /* (v482) the chop module's mute / solo */
    try{if(window.__orbClosed)o._orbMute=window.__orbClosed()?1:0;if(window.__orbx)o._orbOn=window.__orbx.onArr()}catch(e){globalThis.__el&&globalThis.__el(e)}   /* (v468) + each Orbit sound's mute / solo */   /* (v338) Orbit's mute / solo, as the page works it out */
    /* the Starter's own output (its echo, room, bed) and its chord layer (the swell) are silenced by its mixer mute, or by a solo that leaves it out (piece 205) */
    try{const X=window.__mixstx,mx=(S.stx&&S.stx.mx)||{};if(X&&S.stx)o._stxMute={all:(mx.all||X.closed('all'))?1:0,ack:(mx.ack||X.closed('ack'))?1:0}}catch(e){globalThis.__el&&globalThis.__el(e)}
    try{const so=TRACKS.map((_,i)=>stxSoloOpen(i)?1:0);if(so.some(Boolean))o._stxSolo=so}catch(e){globalThis.__el&&globalThis.__el(e)}   /* (v377) the synth tracks a Starter solo keeps open (piece 104) */
    try{if(typeof ARR!=='undefined')o._arrStart=ARR.startBar||0}catch(e){globalThis.__el&&globalThis.__el(e)}
    try{const m=msxMeta();if(Object.keys(m).length)o._msx=m}catch(e){globalThis.__el&&globalThis.__el(e)}
    try{o._stxSmp=stxSlots().map(x=>x&&x.meta)}catch(e){globalThis.__el&&globalThis.__el(e)}
    /* recorded knob moves play in the C++ engine itself; the page still turns its knobs (so they are seen), but those turns
       are not sent back: the project goes over with each moved knob's value from before it started moving (until stop) */
    const mk=Object.keys(K.motBase||{});if(!mk.length)return JSON.stringify(o);
    const J=JSON.parse(JSON.stringify(o));mk.forEach(key=>{try{const q=key.split('.'),v=K.motBase[key];/* (v526) an engine knob's base goes to the channel(s) that play it */if(q[0]==='e'&&J.et){const [eg,tk]=String(q[1]).split('@');const ids=tk?[tk]:Object.keys(J.inst||{}).filter(id=>J.inst[id]===eg);ids.forEach(id=>{if(J.et[id]&&J.et[id][eg])J.et[id][eg][q[2]]=v})}const root={e:'eng',s:'synth',p:'params',f:'tfx',m:'master',x:'stx'}[q[0]];if(!root||!J[root])return;
      let x=J[root];const path=q[0]==='m'?[q[1]]:q.slice(1);for(let i=0;i<path.length-1;i++){if(x[path[i]]==null)return;x=x[path[i]]}x[path[path.length-1]]=v}catch(e){globalThis.__el&&globalThis.__el(e)}});
    return JSON.stringify(J)};
  /* the Starter's sample slots for the sampler tracks: each slot's slices (or kit sounds) and the buffers they play */
  /* Sample+ (msx): each synth track's multisampled instrument – its regions (sent as samples msx:<id>:<i>), loop and envelope */
  function msxInst(id){try{return window.TEX&&TEX.instruments&&S.ms?TEX.instruments.get(S.ms[id]):null}catch(e){return null}}
  function msxMeta(){const out={};TRACKS.forEach(t=>{if(!t.mel||S.inst[t.id]!=='msx')return;const I=msxInst(t.id);if(!I||!I.regions||!I.regions.length)return;
      const E=(typeof engE==='function'?engE('msx',t.id):(S.eng&&S.eng.msx))||{},kn=(k,d)=>E[k]??d,f=v=>.001+v*v*2,g=v=>.02+v*v*4;
      out[t.id]={id:I.meta.id,loop:I.meta.loop?1:0,ch:Math.max(...I.regions.map(r=>r.buf?r.buf.numberOfChannels:1)),att:f(kn('att',.03)),dec:g(kn('dec',.5)),sus:kn('sus',1),rel:g(kn('rel',.25)),ka:kn('att',.03),kd:kn('dec',.5),ks:kn('sus',1),kr:kn('rel',.25),
        rg:I.regions.map((r,i)=>({lo:r.lo,hi:r.hi,root:r.root,loopS:r.loopS||0,loopE:r.loopE||0,sr:r.sr||(r.buf&&r.buf.sampleRate)||48000,buf:'msx:'+I.meta.id+':'+i}))}});return out}
  function msxBufs(){const out=[];TRACKS.forEach(t=>{if(!t.mel||S.inst[t.id]!=='msx')return;const I=msxInst(t.id);if(!I||!I.regions)return;I.regions.forEach((r,i)=>{if(r.buf)out.push({id:'msx:'+I.meta.id+':'+i,buf:r.buf})})});return out}
  {if(typeof motWrite==='function'&&typeof motGet==='function'){const _mw=motWrite;motWrite=function(key,v){if(K.on&&playing){if(!K.motBase)K.motBase={};if(!(key in K.motBase)){const b=motGet(key);if(b!=null)K.motBase[key]=b}}return _mw.apply(this,arguments)}}}
  function stxSlots(){const used=TRACKS.some(t=>t.mel&&S.inst[t.id]==='smp');if(!used||typeof stx!=='function'||typeof STX==='undefined')return [null,null];const P=stx();
    return [0,1].map(q=>{const Q=P.smp&&P.smp[q];if(!Q||!Q.id)return null;stxSmpLoad(Q.id);const D=STX.sb[Q.id];if(!D||!D.sl||!D.sl.length)return null;
      let sm=null;try{sm=SMP.get(Q.id)}catch(e){globalThis.__el&&globalThis.__el(e)}const kit=!!D.kit,base='stx:'+Q.id,bufs=[];
      const sl=D.sl.map((x,i)=>{if(kit){const id=base+'#'+i;bufs.push({id,buf:x.buf});return {n:x.n,whole:x.whole?1:0,buf:id}}return {n:x.n,a:x.a,b:x.b}});
      if(!kit)bufs.push({id:base,buf:D.buf});
      return {meta:{id:kit?'':base,kit:kit?1:0,ett:Q.mode==='ett'?1:0,bass:sm&&sm.group==='bass'?1:0,lv:Q.lv??.7,norm:D.norm||1,sl},bufs}})}
  /* samples for the engine: every sound the project plays from the library (drum one-shots, loops), sent once each as
     float32 at the engine's rate (resampled here by the browser if the page runs at another rate). The app puts them in
     the engine's bank and the engine binds them where the project uses them. */
  function needIds(){const s=new Set();try{Object.values(S.dk||{}).forEach(k=>{if(typeof k==='string'&&k.startsWith('smp:'))s.add(k.slice(4))});
    (S.loops||[]).forEach(L=>{if(L&&L.sid)s.add(L.sid)});if(S.chp&&S.chp.sid)s.add(S.chp.sid)}catch(e){globalThis.__el&&globalThis.__el(e)}return [...s]}
  const SQ={have:new Set(),busy:false,want:new Set()};
  /* Simple's rendered instruments (rhodes, flygel …): the notes the C++ engine plays are rendered here at its rate and sent like
     samples ("ins:<name>:<note>", ":m" when mono). A coarse set goes first so the engine always has a note within a few
     semitones to pitch (as the page does while a note renders); the engine then asks for the exact notes it played. */
  function insItems(){const out=[];if(typeof INS==='undefined'||typeof insRender!=='function')return out;const used=new Set();
    TRACKS.forEach(t=>{if(t.mel&&S.inst[t.id]==='enkel'&&S.enk){const e=String(S.enk[t.id]||''),nm=e.startsWith('s:')?e.slice(2):e;if(INS[nm])used.add(nm)}});
    used.forEach(nm=>{const lo=INS[nm].kind==='sub'?24:36,hi=INS[nm].kind==='sub'?60:88;for(let n=lo;n<=hi;n+=4)out.push([nm,n])});
    SQ.want.forEach(id=>{const m=/^ins:([^:]+):(\d+)$/.exec(id);if(m&&INS[m[1]]&&used.has(m[1]))out.unshift([m[1],+m[2]])});
    return out.map(([nm,n])=>({base:'ins:'+nm+':'+n,get:()=>{const ch=insRender(nm,n,K.st.sr,0);return ch&&ch[0]&&ch[0].length?ch:null}}))}
  const b64=f=>{const u=new Uint8Array(f.buffer,f.byteOffset,f.byteLength);let s='';for(let i=0;i<u.length;i+=0x8000)s+=String.fromCharCode.apply(null,u.subarray(i,i+0x8000));return btoa(s)};
  async function pcm(buf,sr){if(buf.sampleRate===sr){const L=buf.getChannelData(0);return [L,buf.numberOfChannels>1?buf.getChannelData(1):L]}
    const oc=new OfflineAudioContext(2,Math.max(1,Math.ceil(buf.duration*sr)),sr),s=oc.createBufferSource();s.buffer=buf;s.connect(oc.destination);s.start(0);
    const r=await oc.startRendering();return [r.getChannelData(0),r.getChannelData(1)]}
  async function pumpSamples(){if(SQ.busy||!K.on||!(K.st.sr>0))return;SQ.busy=true;
    try{const list=needIds().map(id=>({id,get:async()=>{const sm=SMP.get(id);return sm?await ensureBuf(sm):null}}));
      stxSlots().forEach(s=>{if(s)s.bufs.forEach(b=>list.push({id:b.id,get:async()=>b.buf}))});
      msxBufs().forEach(b=>list.push({id:b.id,get:async()=>b.buf}));
      /* the Starter's atmosphere bed: the page makes it (seeded, the same every time) at the engine's rate */
      try{const P=S.stx;if(P&&+(P.k&&P.k.atm||0)>0&&typeof insAtmos==='function'){const kind=INS_ATM.includes(P.atmK)?P.atmK:'vinyl';list.push({id:'atm:'+kind,get:async()=>insAtmos(new OfflineAudioContext(2,1,K.st.sr),kind)})}}catch(e){globalThis.__el&&globalThis.__el(e)}
      for(const it of insItems()){if(!K.on)break;if(SQ.have.has(it.base)||SQ.have.has(it.base+':m'))continue;let ch=null;try{ch=it.get()}catch(e){globalThis.__el&&globalThis.__el(e)}
        SQ.want.delete(it.base);if(!ch){SQ.have.add(it.base);continue}const mono=ch.length<2,id=it.base+(mono?':m':'');
        NA.sample(id,b64(ch[0]),b64(mono?ch[0]:ch[1]));SQ.have.add(id);paint();await new Promise(r=>setTimeout(r,0))}
      for(const it of list){if(!K.on)break;if(SQ.have.has(it.id))continue;const buf=await it.get();if(!buf)continue;
      const [L,R]=await pcm(buf,K.st.sr);NA.sample(it.id,b64(L),b64(R));SQ.have.add(it.id);paint()}
      /* (v380) the loops' stretched copies (a new one replaces the slot's old one) */
      let lpNew=false;for(let k=0;k<4;k++){const w=LPS.want[k];if(!K.on||!w||LPS.sent[k]===w.key)continue;const [L,R]=await pcm(w.buf,K.st.sr);NA.sample('lpst:'+k,b64(L),b64(R));LPS.sent[k]=w.key;lpNew=true}
      if(lpNew)setTimeout(()=>sync(true),0)}
    catch(e){globalThis.__el&&globalThis.__el(e)}finally{SQ.busy=false}}
  function sync(force){if(!K.on)return;pumpSamples();let j='';try{j=json()}catch(e){globalThis.__el&&globalThis.__el(e);return}if(!force&&j===K.last)return;K.last=j;NA.project(j)}
  /* the page's own output: off while the C++ engine plays (the analyser before the speakers is its last node) */
  function mute(on){if(on===K.muted)return;if(!ctx||!A.an)return;try{if(on)A.an.disconnect(ctx.destination);else A.an.connect(ctx.destination);K.muted=on}catch(e){globalThis.__el&&globalThis.__el(e)}}
  /* The page's clock. Its own clock is its audio, and on the iPad the page's audio and the engine can't both run (each
     stops the other). So while the engine plays, the page's audio is suspended (nothing to compute twice) and the page
     reads a clock of its own, which follows the engine's clock (the app reports the engine's time four times a second;
     small differences are taken in slowly). Everything that asks ctx for the time, its state or a time stamp gets this
     clock; resume() does nothing. Back to web audio: the page starts again (saved first), because sounds the page
     timed on this clock would otherwise wait until its real audio clock caught up. */
  const VC={on:false,base:0,p0:0,corr:0,off:null},NOTE_T=new Map();   /* NOTE_T: a timed note-on's page time, per track·note */
  const vnow=()=>VC.base+(performance.now()-VC.p0)/1000+VC.corr;
  function clockOn(){if(VC.on||!ctx)return;VC.base=ctx.currentTime;VC.p0=performance.now();VC.corr=0;VC.off=null;VC.on=true;
    const P=Object.getPrototypeOf(ctx);
    Object.defineProperty(ctx,'currentTime',{get:vnow,configurable:true});
    Object.defineProperty(ctx,'state',{get:()=>'running',configurable:true});
    ctx.resume=()=>Promise.resolve();ctx.getOutputTimestamp=()=>({contextTime:vnow(),performanceTime:performance.now()});
    try{P.suspend.call(ctx)}catch(e){globalThis.__el&&globalThis.__el(e)}}
  function follow(s){if(!VC.on||!(s.et>0))return;const d=vnow()-s.et;   /* page clock minus engine clock: kept constant */
    if(VC.off==null||Math.abs(d-VC.off)>.25){VC.off=d;return}VC.corr-=(d-VC.off)*.1}
  function setOn(on){if(on===K.on)return;K.on=on;try{localStorage.setItem(LS,on?'1':'0')}catch(e){globalThis.__el&&globalThis.__el(e)}
    if(on){clockOn();K.last=json();NA.on(K.last);mute(true);K.sent=null;pushPlay();paint()}
    else{NA.off();paint();if(VC.on){if(playing)stop();try{save()}catch(e){globalThis.__el&&globalThis.__el(e)}setTimeout(()=>location.reload(),150)}else mute(false)}}
  /* play / stop: the buttons hold the page's own play() from before this piece, so wrapping it is not enough –
     the engine follows the page's 'playing' itself (checked every frame, and at once from the wrappers) */
  function pushPlay(){if(!K.on||playing===K.sent)return;K.sent=playing;if(!playing){NA.play(false);K.motBase={};sync(false);return}sync(false);mute(true);const s=startIn();
    if(VC.off!=null)NA.play(true,0,.06,s.t-VC.off);else NA.play(true,s.d,s.pre)}   /* the first step on the engine's clock */
  /* in step with the screen: both engines play their first step .06 s after 'play', so the engine is told how long to wait.
     The page's first step is at startT; switched on in the middle, the engine starts at the page's next bar. */
  function startIn(){if(!ctx)return {d:0,pre:.06};const now=ctx.currentTime,bar=16*stepDur();let t=startT;
    if(now>t-.005)t=startT+Math.ceil((now+.1-startT)/bar)*bar;   /* already past the first step: the next bar */
    const r=t-now;return r>=.06?{d:r-.06,pre:.06,t}:{d:0,pre:r,t}}   /* sooner than .06 s away: a shorter run-up */
  {const tick=()=>{try{pushPlay()}catch(e){globalThis.__el&&globalThis.__el(e)}requestAnimationFrame(tick)};requestAnimationFrame(tick)}
  {const _t0=trigger0;trigger0=function(i,t,vel,note,ls){if(!K.on)return _t0.apply(this,arguments);if(!ctx)return;
    /* (v364) a chopped drum: the engine takes the slice as note 1000 + k (the pads always played slice 1, the step's own note was sent) */
    {const tr0=TRACKS[i];if(tr0&&!tr0.mel&&typeof CHOPK!=='undefined'&&CHOPK!=null&&typeof chopOf==='function'){const C=chopOf(tr0.id);if(C){const n=C.cuts.length,k=(((CHOPK|0)%n)+n)%n;note=1000+k;
      if(typeof SE!=='undefined'&&SE.open&&SE.tid===tr0.id)SE.lastK={k,t:ctx.currentTime}}}
      if(tr0&&!tr0.mel&&typeof seMark==='function')seMark(i,t,CHOPK)}
    const len=60/S.bpm/4*(ls||1);if(SCHED&&window.MIDIX&&MIDIX.notesOut)MIDIX.note(i,t,vel,note,len);if(!isMuted(i))hitT.set(i,{t,v:vel,len});   /* (v449) len: the knobs' live modulation dots follow the real note */
    if(!SCHED)live(i,note,vel,len,t)}}
  /* played live (pads, auditions, the keyboard): straight to the C++ engine; a synth note is let go after its length */
  /* (v383) chop hold mode: a pad let go stops its part in the engine (the engine fades the live hits with that note) */
  /* (v533) the rendered instrument notes, asked for ahead: deep (256zzg) sends every note a new sound will play before it lets the
     idea play, so the engine never starts on the nearest note pitched (or silence) and changes a second later */
  window.__natIns={on:()=>!!(K.on&&K.st&&K.st.sr>0),want:ids=>{ids.forEach(x=>{if(!SQ.have.has(x)&&!SQ.have.has(x+':m'))SQ.want.add(x)});if(!SQ.busy)pumpSamples()},
    have:id=>SQ.have.has(id)||SQ.have.has(id+':m'),busy:()=>SQ.busy,pump:()=>{if(!SQ.busy)pumpSamples()}};
  window.__natIsOn=()=>K.on;window.__natSetOn=on=>setOn(!!on);   /* (v440) BLONDA WAVE switches the engine on when you pick a preset */
  window.__natNoteOff=(i,n)=>{if(K.on)try{NA.note(i,n,0,false)}catch(e){globalThis.__el&&globalThis.__el(e)}};
  function live(i,note,vel,len,t){if(!K.on)return;const tr=TRACKS[i];if(!tr)return;const n=note==null?60:Math.round(note),d=Math.max(0,(t||0)-(ctx?ctx.currentTime:0));
    const v=vel==null?.8:vel;
    /* ahead of time (note repeat, notes the page plays a little ahead): sent at once with the time on the engine's clock, so it lands exactly */
    if(d>.003&&VC.off!=null){const te=t-VC.off;NA.note(i,n,v,true,te);if(tr.mel)NA.note(i,n,0,false,te+Math.max(.03,len));return}
    const go=()=>{NA.note(i,n,v,true);if(tr.mel)setTimeout(()=>NA.note(i,n,0,false),Math.max(30,len*1000))};if(d>.01)setTimeout(go,d*1000);else go()}
  /* the live card: the XY pad (filter, echo + space) and the beat repeat */
  /* the sample library's preview: the page's audio is suspended while the engine plays, so the sample goes to the engine
     (once; samples are kept) and the engine plays it. Returns false when the engine is not on (the page plays it itself). */
  globalThis.__natPrev={on:()=>!!(K.on&&NA.preview&&K.st.sr>0),
    play:async(sm,b,rate,g,off,dur)=>{if(!SQ.have.has(sm.id)){const [L,R]=await pcm(b,K.st.sr);if(!K.on)return false;NA.sample(sm.id,b64(L),b64(R));SQ.have.add(sm.id);paint()}
      NA.preview(sm.id,rate,g,off||0,dur||-1);return true},
    stop:()=>{if(NA.preview)NA.preview('',1,0)}};
  /* (v343) meters in the app: the page's analysers hear nothing while the engine plays, so they read the engine instead –
     the master's last samples (the deck's waveform, stereo, spectrum, loudness), each track's and bus's peak and rms where the
     web's analysers tap them (mixer meters, the master's bus lanes, Pro mix's levels). Asked for only while something reads. */
  {const NM={d:null,t:0,want:0,on:false,last:0,sm:new WeakMap(),force:false};const ON=()=>K.on||NM.force;
    globalThis.__natMeters=d=>{try{const n=d.n|0,raw=atob(d.s),u=new Uint8Array(raw.length);for(let i=0;i<raw.length;i++)u[i]=raw.charCodeAt(i);const f=new Float32Array(u.buffer);
      NM.d={L:f.subarray(0,n),R:f.subarray(n,2*n),n,tp:d.tp,tr:d.tr,bp:d.bp,br:d.br,x:d.x||[]};NM.t=performance.now()}catch(e){globalThis.__el&&globalThis.__el(e)}};
    const B=globalThis.__blonda,wantIt=n=>{NM.last=performance.now();if(n>NM.want||!NM.on){NM.want=Math.max(NM.want,n,2048);NM.on=true;try{B&&B.metersOn&&B.metersOn(NM.want)}catch(e){globalThis.__el&&globalThis.__el(e)}}};
    setInterval(()=>{if(NM.on&&(performance.now()-NM.last>1500||!ON())){NM.on=false;NM.want=0;NM.d=null;try{B&&B.metersOff&&B.metersOff()}catch(e){globalThis.__el&&globalThis.__el(e)}}},700);
    const oc=AudioNode.prototype.connect;AudioNode.prototype.connect=function(dst,o){if(dst instanceof AnalyserNode&&!dst.__src){dst.__src=this;dst.__o=o|0}return oc.apply(this,arguments)};
    /* which engine signal an analyser stands for: 'm' the master (mono, as an analyser hears stereo), 'L'/'R', 't<i>' a track, 'b<k>' a bus */
    const tapOf=an=>{if(an.__tap)return an.__tap;if(typeof A==='undefined'||!A)return null;let t=null;const s=an.__src;
      if(an===A.an||s===A.out||(A.mst&&s===A.mst.pqMid))t='m';else if(an===A.anL)t='L';else if(an===A.anR)t='R';
      else{if(A.ch)A.ch.forEach((c,i)=>{if(c&&(s===c.g||s===c.pan))t='t'+i});
        if(!t&&A.buses&&typeof BUSES!=='undefined')BUSES.forEach((b,k)=>{const X=A.buses[b.k];if(X&&(an===X.an||s===X.pg))t='b'+k})}
      if(t)an.__tap=t;return t};
    const live=()=>ON()&&NM.d&&performance.now()-NM.t<400;
    /* (v403) the master rack's first four effects as the engine has them now (for the mastering effects' pictures): [type, 16 values] each */
    globalThis.__natFxMeter=slot=>{if(!K.on)return null;wantIt(2048);if(!live()||!NM.d.x||NM.d.x.length<12+(slot+1)*17)return null;const o=12+slot*17;return NM.d.x[o]<0?null:NM.d.x.slice(o+1,o+17)};
    const td=(an,arr)=>{const t=tapOf(an);if(!t)return false;wantIt(an.fftSize);if(!live())return false;const D=NM.d,N=arr.length;
      if(t==='m'||t==='L'||t==='R'){const n=Math.min(N,D.n),o=N-n;for(let i=0;i<o;i++)arr[i]=0;for(let i=0;i<n;i++){const j=D.n-n+i;arr[o+i]=t==='L'?D.L[j]:t==='R'?D.R[j]:.5*(D.L[j]+D.R[j])}return true}
      /* a track or a bus: no samples cross, its peak and rms do – written so that a peak or an rms read from them is the engine's */
      const k=+t.slice(1),pk=(t[0]==='c'?[D.x[104]]:t[0]==='o'?[0,1,2,3,4,5,6,7].map(c=>D.x[88+2*c]):t[0]==='l'?[D.x[80],D.x[82],D.x[84],D.x[86]]:t[0]==='t'?D.tp:t[0]==='b'?D.bp:[D.x[0],D.x[2]])[k]||0,rm=(t[0]==='c'?[D.x[105]]:t[0]==='o'?[0,1,2,3,4,5,6,7].map(c=>D.x[89+2*c]):t[0]==='l'?[D.x[81],D.x[83],D.x[85],D.x[87]]:t[0]==='t'?D.tr:t[0]==='b'?D.br:[D.x[1],D.x[3]])[k]||0,   /* (v435) 'l<k>' a loop channel */
      v=Math.sqrt(Math.max(0,(N*rm*rm-pk*pk)/Math.max(1,N-1)));
      arr[0]=pk;for(let i=1;i<N;i++)arr[i]=i&1?-v:v;return true};
    /* the spectrum, as the Web Audio spec computes it: Blackman window, FFT, |X|/N, smoothing over time, dB */
    const fft=(re,im)=>{const n=re.length;for(let i=1,j=0;i<n;i++){let b=n>>1;for(;j&b;b>>=1)j^=b;j^=b;if(i<j){[re[i],re[j]]=[re[j],re[i]];[im[i],im[j]]=[im[j],im[i]]}}
      for(let len=2;len<=n;len<<=1){const a=-2*Math.PI/len,wr=Math.cos(a),wi=Math.sin(a);for(let i=0;i<n;i+=len){let cr=1,ci=0;for(let j=0;j<len/2;j++){const ur=re[i+j],ui=im[i+j],xr=re[i+j+len/2]*cr-im[i+j+len/2]*ci,xi=re[i+j+len/2]*ci+im[i+j+len/2]*cr;
        re[i+j]=ur+xr;im[i+j]=ui+xi;re[i+j+len/2]=ur-xr;im[i+j+len/2]=ui-xi;const t2=cr*wr-ci*wi;ci=cr*wi+ci*wr;cr=t2}}}};
    const spec=an=>{const t=tapOf(an);if(!t||t[0]==='t'||t[0]==='b'||t[0]==='x'||t[0]==='l'||t[0]==='o')return null;wantIt(an.fftSize);if(!live())return null;const N=an.fftSize,x=new Float32Array(N);td(an,x);
      const re=new Float64Array(N),im=new Float64Array(N);for(let i=0;i<N;i++)re[i]=x[i]*(.42-.5*Math.cos(2*Math.PI*i/N)+.08*Math.cos(4*Math.PI*i/N));fft(re,im);
      let S=NM.sm.get(an);if(!S||S.length!==N/2){S=new Float64Array(N/2);NM.sm.set(an,S)}const tc=an.smoothingTimeConstant;
      for(let k=0;k<N/2;k++)S[k]=tc*S[k]+(1-tc)*Math.hypot(re[k],im[k])/N;return S};
    const P=AnalyserNode.prototype,oF=P.getFloatTimeDomainData,oB=P.getByteTimeDomainData,oFF=P.getFloatFrequencyData,oBF=P.getByteFrequencyData;
    P.getFloatTimeDomainData=function(a){if(ON()&&td(this,a))return;return oF.call(this,a)};
    P.getByteTimeDomainData=function(a){if(ON()){const f=new Float32Array(a.length);if(td(this,f)){for(let i=0;i<a.length;i++)a[i]=Math.max(0,Math.min(255,Math.floor(128*(1+f[i]))));return}}return oB.call(this,a)};
    P.getFloatFrequencyData=function(a){const S=ON()&&spec(this);if(S){for(let k=0;k<a.length&&k<S.length;k++)a[k]=20*Math.log10(S[k]);return}return oFF.call(this,a)};
    P.getByteFrequencyData=function(a){const S=ON()&&spec(this);if(S){const mn=this.minDecibels,mx=this.maxDecibels;for(let k=0;k<a.length&&k<S.length;k++){const db=20*Math.log10(S[k]);a[k]=Math.max(0,Math.min(255,Math.floor(255/(mx-mn)*(db-mn))))}return}return oBF.call(this,a)};
    {const d=Object.getOwnPropertyDescriptor(DynamicsCompressorNode.prototype,'reduction');if(d&&d.get){
      const idx=n=>{if(typeof A==='undefined'||!A)return -1;if(A.mst&&n===A.mst.comp)return 4;if(A.mst&&n===A.mst.lim)return 5;const M=window.__mb&&__mb.N&&__mb.N();if(M&&M.cp){const i=M.cp.indexOf(n);if(i>=0&&i<3)return 6+i}return -1};
      Object.defineProperty(DynamicsCompressorNode.prototype,'reduction',{configurable:true,get(){if(ON()){const i=idx(this);if(i>=0){wantIt(2048);if(live()&&NM.d.x.length>i)return NM.d.x[i]}}return d.get.call(this)}})}}
    /* the buses' pump indicators read A.duck.gain / A.buses.lp.pg.gain live: in the app those values come from the engine */
    {const pd=Object.getOwnPropertyDescriptor(AudioParam.prototype,'value'),done=new WeakSet();
      const patch=(prm,i)=>{if(!prm||done.has(prm)||!pd||!pd.get)return;done.add(prm);
        Object.defineProperty(prm,'value',{configurable:true,get(){if(ON()){wantIt(2048);if(live()&&NM.d.x.length>i)return NM.d.x[i]}return pd.get.call(this)},set(v){pd.set.call(this,v)}})};
      setInterval(()=>{if(typeof A==='undefined'||!A)return;if(A.duck)patch(A.duck.gain,9);if(A.buses&&A.buses.lp)patch(A.buses.lp.pg.gain,10);if(A.buses&&A.buses.or)patch(A.buses.or.pg.gain,11)},700)}
    globalThis.__natMeterState=()=>({on:NM.on,want:NM.want,age:NM.d?Math.round(performance.now()-NM.t):-1});
    /* for the tests (a browser has no engine): the adapter on, with data fed by hand, and the original readers */
    globalThis.__natMeterProbe={force:v=>{NM.force=!!v},tapOf,orig:{oF,oB,oFF,oBF}}}
  globalThis.__natOn=()=>!!K.on;
  globalThis.__natJson=()=>json();   /* (v342) the export: the project exactly as the engine has it */   /* (v338) Orbit: the engine plays the rings while it is on */
  globalThis.__natDunk=(c,i,v,tu,dl)=>{if(!(K.on&&NA.dunkAud))return false;NA.dunkAud(c,i>=0?i:-1,v,tu,dl);return true};   /* DUNK: a pad tapped that is not its track's sound */
  /* (v386) idea's half pad: half time in the engine too (before, only the page's own sequencer slowed down, so in the app nothing happened) */
  window.__natHalf=on=>{if(K.on&&NA.repeat)NA.repeat(10,on?1:0)};
  /* (v401) another project: the native engine drops every performance state and empties its glitch / repeat buffers */
  window.__natPerfReset=()=>{if(K.on&&NA.repeat)NA.repeat(11,0)};
  globalThis.__liveNat={xy:(on,f,fx)=>{if(K.on&&NA.perform)NA.perform(on,f,fx)},rpt:(m,i)=>{if(K.on&&NA.repeat)NA.repeat(m,i)}};
  /* the Starter's fx held on the page (stutter, roll, rev, tape stop, gate, echo throw, filter, dip): the engine plays them too */
  if(typeof stxEnsure==='function'){const _se=stxEnsure;stxEnsure=function(){const E=_se.apply(this,arguments);if(E&&!E._nl){E._nl=1;const lv=E.live;
    E.live=function(fx,on){const r=lv.apply(this,arguments);try{if(K.on&&NA.stxLive)NA.stxLive(fx,on)}catch(e){globalThis.__el&&globalThis.__el(e)}return r}}return E}}
  /* the glitch pads: the engine plays them too (the same choice as gxSend: last held of 1–5 plays, crush/gate on top) */
  if(typeof gxSend==='function'){const _g=gxSend,stp=(fx,d)=>{const P=GXP[fx-1],i=gxParOf(fx,null);return P&&P.sl&&i!=null?P.sl[i]:d},val=fx=>{const P=GXP[fx-1],i=gxParOf(fx,null);return P&&P.p&&i!=null?P.p[i]:0};
    gxSend=function(){const r=_g.apply(this,arguments);if(K.on){const src=[...GX.hs].reverse().find(f=>f<=5)||0;let m=0;GX.hs.forEach(f=>{if(f>5)m|=1<<f});
      NA.glitch(src,m,src?stp(src,1):1,src?val(src):0,stp(7,1),val(6)|0)}return r}}
  /* clips: the engine keeps its own copy of the grid's queue and plays it on its own bar (the page does the same on its bar) */
  if(typeof clQueue==='function'&&typeof CLX!=='undefined'){const send=()=>{if(!K.on||!NA.clips)return;try{const Q=CLX.q;
      NA.clips(JSON.stringify(Q?{has:1,c:TRACKS.map((_,i)=>Q.c[i]===undefined?-2:Q.c[i]),stx:Q.stx===undefined?-2:+Q.stx,lp:Q.lp===undefined?-2:+Q.lp,scene:Q.scene===undefined?-1:Q.scene,last:CLX.last|0}:{has:0,last:CLX.last|0}))}catch(e){globalThis.__el&&globalThis.__el(e)}};
    const _q=clQueue;clQueue=function(){const r=_q.apply(this,arguments);send();return r};
    if(typeof window.arrBar==='function'){const _ab=window.arrBar;window.arrBar=function(){const r=_ab.apply(this,arguments);send();return r}}}
  {const _p=play;play=function(){const r=_p.apply(this,arguments);pushPlay();return r};
    /* buttons made before this piece hold the original: give them this one, so the engine hears play at once */
    document.querySelectorAll('*').forEach(el=>{if(el.onclick===_p)el.onclick=play})}
  {const _s=stop;stop=function(){const r=_s.apply(this,arguments);pushPlay();return r}}
  setInterval(()=>{if(K.on){sync(false);if(!K.muted)mute(true);
    }},200);
  /* web mode meter: Safari gives no audio CPU figure, so two things that show strain: how busy the page is
     (how late a 50 ms timer fires, as a share of the time) and sound dropouts (the audio clock falling behind real time) */
  const W={busy:0,drops:0,t:0,ct:0,lag:0,n0:0};
  {let due=performance.now()+50;const tk=()=>{const now=performance.now();W.lag+=Math.max(0,now-due);due=now+50;setTimeout(tk,50)};setTimeout(tk,50);
   setInterval(()=>{const now=performance.now(),dt=now-(W.t||now);W.busy=dt>0?Math.min(1,W.lag/dt):0;W.lag=0;
     const run=!!(ctx&&ctx.state==='running');if(run){const ct=ctx.currentTime*1000;if(W.run&&W.t&&dt>200&&dt<3000&&(dt-(ct-W.ct))>40)W.drops++;W.ct=ct}W.run=run&&!document.hidden;W.t=now;if(!K.on)paint()},1000)}
  /* tracks whose engine the C++ engine doesn't have yet (they play as 'analog' there) */
  function missing(){const NO={},l=[];try{TRACKS.forEach((t,i)=>{const e=t.mel&&S.inst[t.id];if(e&&NO[e]&&!isMuted(i))l.push(String(t.name).toLowerCase()===e?t.name:t.name+' ('+e+')')})}catch(e){globalThis.__el&&globalThis.__el(e)}
    /* project features the C++ engine doesn't play yet (it plays the project without them) */
    try{const nz=a=>Array.isArray(a)&&a.length>0,m=S.master||{};
      }catch(e){globalThis.__el&&globalThis.__el(e)}
    return l.length?'<br><small>not in the C++ engine yet: '+l.join(', ')+'</small>':''}
  function stat(){const s=K.st;if(!K.on)return `off · web audio · page busy <b>${Math.round(W.busy*100)} %</b> · dropouts <b>${W.drops}</b>`;if(s.err)return 'error: '+String(s.err).replace(/[<>&]/g,'');
    if(s.on!==true)return (s.restarts?'the audio engine stopped · building it again ('+s.restarts+')':'starting the C++ engine… · '+String(s.stage||'waiting for the app').replace(/[<>&]/g,''));
    if(s.load<0||s.peak<0)return 'on · C++ engine · the engine reports broken numbers (load '+s.load+', out '+s.peak+')';
    const pk=s.peak>0?Math.round(20*Math.log10(s.peak)):null;
    return `on · C++ engine${s.sr?' · '+Math.round(s.sr/100)/10+' kHz':''} · load <b>${Math.round((s.load||0)*100)} %</b> · out <b>${pk==null||pk<-90?'silent':pk+' dB'}</b>${VC.off!=null?'':' · syncing the clock'}${missing()}${s.playing?' · playing':''}${s.restarts?' · rebuilt '+s.restarts+'×':''}${SQ.have.size?' · samples '+SQ.have.size:''}`}
  function paint(){const el=document.getElementById('naSt');if(el)el.innerHTML=stat();const b=document.getElementById('naBtn');if(b){b.textContent=K.on?'ON':'OFF';b.classList.toggle('on',K.on)}}
  NA.sub(s=>{K.st=s;follow(s);if(s.want){String(s.want).split(',').forEach(x=>{if(x&&!SQ.have.has(x)&&!SQ.have.has(x+':m'))SQ.want.add(x)});s.want=''}if(SQ.want.size&&!SQ.busy)pumpSamples();paint()});
  window.NATIVE={
    panelHTML(){return `<div class="lk-row"><span><b>Native audio · beta</b><small>the C++ engine plays (steadier, lighter) · on from the start · switching off restarts the page and stays off until the app starts again</small></span><button class="lk-btn na-btn" id="naBtn">${K.on?'ON':'OFF'}</button></div><div class="clk-st" id="naSt">${stat()}</div>`},
    bindPanel(el){const b=el.querySelector('#naBtn');if(b)b.onclick=()=>{try{initAudio();ctx.resume()}catch(e){globalThis.__el&&globalThis.__el(e)}const nv=!K.on;try{sessionStorage.setItem('blonda.native.off',nv?'0':'1')}catch(e){globalThis.__el&&globalThis.__el(e)}setOn(nv)}},
    on:()=>K.on,
    /* the keyboard holds notes: on at key down, off at key up */
    /* (v345) t: the page time the note is for. A note more than 20 ms ahead (the keyboard's arp) is sent with its time on the engine's clock, so it lands exactly */
    /* (v350) a note-off never overtakes its note-on: a note started ahead of time (an arp, a strummed chord) gets its off at
       its start or later, on the same clock; anything more than 2 s ahead plays now (a stale clock never delays a note) */
    note(i,n,v,on,t){if(!K.on)return;const vv=on?(v==null?.8:v):0,key=i*128+Math.round(n),now=ctx?ctx.currentTime:0,ok=VC.off!=null&&ctx;
      if(on){const d=t!=null?t-now:0;if(ok&&d>.02&&d<2){NOTE_T.set(key,t);NA.note(i,Math.round(n),vv,true,t-VC.off);return}NOTE_T.delete(key);NA.note(i,Math.round(n),vv,true);return}
      const t0=NOTE_T.get(key);NOTE_T.delete(key);let to=t!=null?t:now;if(t0!=null&&to<t0+.002)to=t0+.002;
      if(ok&&to-now>.002&&to-now<2.5){NA.note(i,Math.round(n),0,false,to-VC.off);return}NA.note(i,Math.round(n),0,false)},
    timed:()=>!!(K.on&&VC.off!=null),
    /* (v352) a knob moved live (the keyboard's slide, a learned MIDI knob): the engine takes it now, the project follows at the next sync */
    knob(key,v){if(!K.on||!NA.knob||!/^([espfmxwo]|pb|mw|xy|mc)\./.test(key))return;   /* (v536) xy / mc: a rack's XY pad and macros (256zzi) */   /* (v520) pb / mw: the MIDI keyboard's wheels (256zzb) */
    NA.knob(key,v)},   /* (v500) o.: the efter chain's knobs */   /* (v445) w.: BLONDA WAVE knobs */
    /* (v351) every note on a track off (the keyboard's all-off: nothing it started can ring on in the engine) */
    allOff(i){if(!K.on)return;for(let n=0;n<128;n++)NA.note(i,n,0,false);for(const k of [...NOTE_T.keys()])if(Math.floor(k/128)===i)NOTE_T.delete(k)},
    /* used by the app's self-test: switch on, a pad, the sequencer, read the engine's output, back as it was */
    async test(){const was=K.on,pl=playing,w=ms=>new Promise(r=>setTimeout(r,ms)),r={};try{setOn(true);for(let k=0;k<25&&K.st.on!==true;k++)await w(200);await w(400);
      /* (v471) the engine is on from the start, so the self-test's recording before this has just switched the audio session back:
         wait until the engine's clock moves again (it renders), as a player would hear it a moment later */
      {const e0=+K.st.et||0;for(let k=0;k<30&&!((+K.st.et||0)>e0+.15);k++)await w(200);r.waitEt=+((+K.st.et||0)-e0).toFixed(2);await w(300)}r.st=Object.assign({},K.st);
      /* (v499) the pad is listened for up to 4 s (struck again every second) instead of one fixed 0.7 s: on a slow first launch in the
         simulator the engine had not answered yet (v497: pad 0, and the start took 8.3 s, while the sequencer and meters were fine) */
      const pk0=K.st.peak||0;r.pad=0;for(let k=0;k<20;k++){if(k%5===0)live(0,60,.9,.2,0);await w(200);r.pad=Math.max(r.pad,K.st.peak||0);if(k>=3&&(r.pad>pk0+.005||r.pad>.01))break}r.padRose=r.pad>pk0+.005||r.pad>.01;
      /* (v511) PLUG in the engine: a module (a steady quiet tone, no notes needed) runs on the app's JavaScript thread and is
         heard from the engine; its info comes back. Slot 4, which the page leaves alone while it holds nothing. */
      try{const N=window.BLONDA_NATIVE&&BLONDA_NATIVE.native;if(N&&N.plug){const got=[],prev=BLONDA_NATIVE.onPlug;BLONDA_NATIVE.onPlug=a=>{(a||[]).forEach(x=>{if(x.k===3)got.push(x)});if(prev)prev(a)};
        for(let k=0;k<15&&(K.st.peak||0)>.01;k++)await w(200);const pb=K.st.peak||0;
        N.plug('load',3,{code:"BLONDA.module({name:'selftest tone',kind:'synth',create(h){let p=0;return{process(a,b,l,r,n){for(let i=0;i<n;i++){const v=Math.sin(p)*.25;p+=2*Math.PI*440/h.sampleRate;l[i]=v;r[i]=v}}}}})"});N.plug('route',3,{from:-1,src:-1,lv:1});
        let pk=0;for(let k=0;k<20;k++){await w(200);pk=Math.max(pk,K.st.peak||0);if(k>=4&&pk>pb+.05&&got.some(x=>x.t==='info'))break}
        N.plug('kill',3);BLONDA_NATIVE.onPlug=prev;
        /* (v515) a module file the way a picked one comes in (bridge picked → input → FileReader → load → the engine): slot 4 */
        try{const P=window.__plug;if(P&&P.pickTest){const code="/* selftest */\nBLONDA.module({name:'selftest file — ok',kind:'fx',params:[{id:'g',name:'gain',min:0,max:1,def:.5}],create(h){return{process(a,b,l,r,n){for(let i=0;i<n;i++){l[i]=a[i];r[i]=b[i]}}}}})";
          r.plugFile=await P.pickTest(3,code);for(let k=0;k<25;k++){await w(200);const s=P.slots()[3],q=P.rt[3];if(s&&q&&q.info)break}
          const s=P.slots()[3],q=P.rt[3];r.plugFile={how:r.plugFile,name:s&&s.name||'',info:!!(q&&q.info),nat:!!(q&&q.nat),err:(q&&q.err)||''};P.kill(3);P.slots()[3]=null;P.paint()}}catch(e){r.plugFile=String(e)}
        r.plug={info:got.some(x=>x.t==='info'&&/selftest tone/.test(x.m)),before:+pb.toFixed(3),peak:+pk.toFixed(3),err:(got.find(x=>x.t==='err')||{}).m||''};await w(400)}else r.plug='no plug bridge'}catch(e){r.plug=String(e)}
      /* (v489) wait until the engine says it plays (at most 6 s), then listen for 1.2 s: a fixed 1.8 s was too short on a slow first
         launch in the simulator (v487, v488: playing false, the meter full a moment later). playMs = how long the start took. */
      if(!playing)play();{const t0=performance.now();for(let k=0;k<30&&!K.st.playing;k++)await w(200);r.playMs=Math.round(performance.now()-t0);await w(1200)}r.play=K.st.peak||0;r.playing=!!K.st.playing;
      /* (v343) the meters: the master analyser reads the engine while it plays */
      try{const an=A.an,b=new Float32Array(an.fftSize);let m=0;for(let k=0;k<15;k++){an.getFloatTimeDomainData(b);for(const v of b)m=Math.max(m,Math.abs(v));await w(100)}r.meterPeak=+m.toFixed(4)}catch(e){r.meterPeak=String(e)}
      if(!pl&&playing)play();await w(300)}catch(e){r.err=String(e)}
      /* (v342) the export: the engine renders 1.5 s offline into a zip of three WAVs (the app reports its size) */
      try{if(window.__blonda&&__blonda.exportAudio){const t0=performance.now();await Promise.race([__blonda.exportAudio({json:json(),secs:1.5,song:false,tail:false,name:'selftest.zip',
        plan:[{k:'mix',file:'selftest – mix.wav'},{k:'bus-dr',file:'stems bussar/selftest – trummor.wav'},{k:'trk-kick',file:'stems spår/selftest – kick.wav'}]}),new Promise((_,j)=>setTimeout(()=>j(new Error('timeout')),20000))]);
        r.exportMs=Math.round(performance.now()-t0);r.export=true}else r.export='no exportAudio'}catch(e){r.export=String(e&&e.message||e)}
      return r},   /* left on: switching off restarts the page */
    _st:()=>({on:K.on,muted:K.muted,st:K.st,len:K.last.length})};
  const css=document.createElement('style');css.textContent='.na-btn.on{background:#F2C318!important;color:#141517!important;box-shadow:none!important}';document.head.appendChild(css);
  /* (v471) on from the start: everything plays in the engine now (NATIVE.md "Saknas i C++" is empty, and Wave only plays there).
     It switches on as soon as the page's audio exists (after the intro tap). Safety, so a crash in the engine can't lock you
     out of the app: a start mark is kept until the engine has run for 15 s; if the app closed before that, the next start
     stays on the page's own audio once (with a note) and the button turns it on again. Switched off by hand it stays off
     until the app is started again (the page reloads when it switches off). */
  const BOOT='blonda.native.boot',OFF='blonda.native.off';
  let crashed=false,userOff=false;
  try{localStorage.removeItem(LS);crashed=localStorage.getItem(BOOT)==='1'}catch(e){globalThis.__el&&globalThis.__el(e)}
  try{userOff=sessionStorage.getItem(OFF)==='1'}catch(e){globalThis.__el&&globalThis.__el(e)}
  if(crashed){try{localStorage.setItem(BOOT,'0')}catch(e){globalThis.__el&&globalThis.__el(e)}
    setTimeout(()=>{try{toast('Native audio is off this time: the app closed while it was starting · turn it on under MIDI › Native audio')}catch(e){globalThis.__el&&globalThis.__el(e)}},3000)}
  else if(!userOff){const go=()=>{if(K.on)return;if(typeof ctx==='undefined'||!ctx||!A||!A.an){setTimeout(go,300);return}
      try{localStorage.setItem(BOOT,'1')}catch(e){globalThis.__el&&globalThis.__el(e)}
      try{setOn(true)}catch(e){globalThis.__el&&globalThis.__el(e)}
      const ok=()=>{if(K.on&&K.st.on===true){try{localStorage.setItem(BOOT,'0')}catch(e){globalThis.__el&&globalThis.__el(e)}return}setTimeout(ok,5000)};setTimeout(ok,15000)};
    setTimeout(go,300)}
})();
