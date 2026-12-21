/* ================= (v520) the MIDI keyboard's pitch wheel and mod wheel =================
   Victory: "kolla så att det funkar med midi pitch och modulation, spelar min Komplete m32 och kan spela toner men inget
   händer när jag rör mod wheel eller pitch". 141 only took notes, sustain and MIDI-learned CCs; now:
   - pitch wheel (0xE0): bends every sounding note of the track the keys play (__kb.track()), ±2 semitones;
   - mod wheel (CC 1, unless it is MIDI-learned to a knob – a learned CC goes there first): vibrato, 5.5 Hz, up to ±45 cents;
     on Wave the preset's own mod wheel (its modulation matrix's "mod wheel" source);
   - a track on the MIDI synth (256zy) gets them as MIDI instead: pitch bend and every CC go out on its channel (a CC the
     keyboard sends passes through, so sustain, expression … reach the external synth), or CC to its PLUG module.
   Where it plays:
   - app engine on: the C++ engine (knob keys "pb.<k>" cents and "mw.<k>" 0..1, Seq3::motSet → MelodicTrack / Bris pitch
     ratio per frame, wave::Synth setBend / setModWheel; plugtest 1d measures the bend and the vibrato);
   - browser engine: one ConstantSource per track (the bend + a 5.5 Hz vibrato into its offset) connected to the detune of
     every oscillator and sample player a voice of that track makes (105 melVoice0 is wrapped to know the track; an
     OfflineAudioContext – an export – is left alone). The connection is undone when the oscillator ends.
   Not here: Sample+ (stx) and BLONDA BRIS 6 (the motor) in the app engine keep their pitch for now (NATIVE.md); the wheels
   are not recorded into the pattern; the bend range is fixed at 2 semitones.
   Connects to: 141 (MIDI in), 140 (__kb.track), 105 (melVoice0), 234c (NATIVE.knob), 256zy (MIDSYN), seq3.cpp motSet. */
(()=>{const RANGE=200,VIB=45;
  const st={bend:{},mod:{}};   /* per track id: cents, 0..1 */
  const melK=i=>i<=9?i-6:i-16;   /* the C++ engine's synth slot (seq3.hpp melK) */
  const NAT=()=>window.NATIVE&&NATIVE.on&&NATIVE.on();
  const kt=()=>{try{return window.__kb&&__kb.track?__kb.track():synT}catch(e){return synT}};
  /* ---- browser engine: a bend node per track ---- */
  const BN={};let CUR=null,CN=0;   /* CUR: the track whose voice is being made; CN: oscillators connected (tests) */
  function node(id){if(typeof ctx==='undefined'||!ctx)return null;let b=BN[id];if(b&&b.ctx===ctx)return b;
    const was=CUR;CUR=null;   /* its own LFO is not a voice (or it would hook itself) */
    try{const cs=ctx.createConstantSource();cs.offset.value=st.bend[id]||0;const lfo=ctx.createOscillator();lfo.frequency.value=5.5;const g=ctx.createGain();g.gain.value=(st.mod[id]||0)*VIB;lfo.connect(g);g.connect(cs.offset);cs.start();lfo.start();
      b=BN[id]={ctx,cs,g};return b}catch(e){globalThis.__el&&globalThis.__el(e);return null}finally{CUR=was}}
  {const _m=melVoice0;melVoice0=function(id){const was=CUR;CUR=id;try{return _m.apply(this,arguments)}finally{CUR=was}}}
  const hook=(proto,name)=>{const f=proto[name];if(!f||f.__wh)return;const w=function(){const n=f.apply(this,arguments);
      try{if(CUR&&!(typeof OfflineAudioContext!=='undefined'&&this instanceof OfflineAudioContext)&&n.detune){const id=CUR;
        {const b=node(id);   /* every voice of a synth track: a wheel moved while it sounds bends it too */if(b&&b.ctx===this){b.cs.connect(n.detune);CN++;n.addEventListener('ended',()=>{try{b.cs.disconnect(n.detune)}catch(e){}})}}}}catch(e){globalThis.__el&&globalThis.__el(e)}return n};
    w.__wh=1;proto[name]=w};
  const P=(window.BaseAudioContext||window.AudioContext||{}).prototype;if(P){hook(P,'createOscillator');hook(P,'createBufferSource')}
  function webSet(id){const b=node(id);if(!b||!ctx)return;const t=ctx.currentTime;
    try{b.cs.offset.setTargetAtTime(st.bend[id]||0,t,.008);b.g.gain.setTargetAtTime((st.mod[id]||0)*VIB,t,.02)}catch(e){globalThis.__el&&globalThis.__el(e)}}
  /* ---- the wheels ---- */
  function bend(v14){const i=kt(),tr=TRACKS[i];if(!tr||!tr.mel)return;
    if(window.MIDSYN&&MIDSYN.is(i)){MIDSYN.bend(i,v14);return}
    const c=Math.round(v14/8192*RANGE*10)/10;st.bend[tr.id]=c;
    if(NAT())try{NATIVE.knob('pb.'+melK(i),c)}catch(e){globalThis.__el&&globalThis.__el(e)}else webSet(tr.id)}
  function cc(n,v){const i=kt(),tr=TRACKS[i];if(!tr||!tr.mel)return false;
    if(window.MIDSYN&&MIDSYN.is(i)){MIDSYN.thru(i,n,v);return n!==64}   /* the external synth gets every CC; sustain also holds the keys here */
    if(n!==1)return false;const m=v/127;st.mod[tr.id]=m;
    if(NAT())try{NATIVE.knob('mw.'+melK(i),m)}catch(e){globalThis.__el&&globalThis.__el(e)}else webSet(tr.id);return true}
  /* a new keys track or the app engine switched on/off: the wheels start at rest there (as a synth does after a program change) */
  window.WHEELS={bend,cc,state:st,_node:node,get connected(){return CN},get cur(){return CUR}};
})();
