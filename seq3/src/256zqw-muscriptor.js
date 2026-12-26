/* ================= (v549) MuScriptor: the note reader that won Victory's blind listening test =================
   Ten real loops (his own TP-7 pack, his project 17 voice loop first), three readers, the order hidden per loop: MuScriptor
   medium (Kyutai x Mirelo) was picked 5 times, splitting the loop first + Basic Pitch once, Basic Pitch on the whole mix (what
   SEQ.3 used) once, none of them 3 times (a male voice and two full mixes). So the app reads loops with MuScriptor now.

   window.__msRead(sm, buf, say) → promise of {notes:[{s,e,p,v,inst}], src:'muscriptor', ms} or null when it cannot be used:
   - only in the app (iPad, iPhone, Mac): the model runs natively (Shell/Sources/MuscriptorBridge.swift, muscriptor.cpp with
     three fixes so it hears what the Python model hears). In Chrome there is no MuScriptor → null → Basic Pitch as before.
   - the model file (muscriptor-medium-F16.gguf, 614 MB, CC BY-NC 4.0: SEQ.3 is only for Victory; if it is ever sold this goes)
     lives in the library's core folder (iCloud Drive); the app copies it in once. Not there → null, and one hint says where.
   - the audio goes over as mono (mean of the channels) at its own rate, up to 40 s; the app resamples it to 16 kHz with the
     Python model's own resampler. Results are kept per sound (and its length).
   - the caller (256zqx) drops a reading with very few notes (MuScriptor often hears nothing in a solo voice, flute or lone synth
     line: 0–8 notes in the test) and falls back to Basic Pitch, which at least hears a line there. That fallback is NOT tested
     by ear yet.
   Connects to: 256zqx (from loop) only, for now. The native audio engine, saved projects and undo are not touched (it only
   reads). iPad/Mac layouts: nothing new on screen except the progress words in the idea screen's status line. ================= */
(()=>{
  const log=e=>{try{globalThis.__el&&globalThis.__el(e)}catch(_){}};
  const cache=new Map();let hinted=false,st=null,stAt=0;
  const N=()=>window.__blonda&&window.__blonda.ms;
  async function status(){if(st&&Date.now()-stAt<15000)return st;try{st=await N().status();stAt=Date.now()}catch(e){st={};log(e)}return st}
  /* the mean of the channels at the buffer's own rate: the app resamples it to 16 kHz with the same filter as the Python model
     (julius' sinc resampler) – the browser's own resampling gave measurably different readings */
  function mono(buf,maxS){const n=Math.min(buf.length,Math.ceil(maxS*buf.sampleRate)),out=new Float32Array(n),C=buf.numberOfChannels;
    for(let c=0;c<C;c++){const d=buf.getChannelData(c);for(let i=0;i<n;i++)out[i]+=d[i]/C}return out}
  window.__msRead=async function(sm,buf,say){say=say||(()=>{});
    if(!N()||!buf)return null;
    const key=(sm&&(sm.id||sm.name)||'?')+'|'+buf.length;if(cache.has(key))return cache.get(key);
    const s=await status();
    if(!s.built)return null;
    if(s.model!=='ready'&&s.model!=='in core folder'){
      if(!hinted){hinted=true;try{toast('MuScriptor · put muscriptor-medium-F16.gguf in the library\'s core folder to hear loops better')}catch(_){}}
      return null}
    say(s.model==='ready'?'MuScriptor · hearing the notes':'MuScriptor · getting the model ready (first time)');
    const x=mono(buf,40),t0=performance.now();
    /* never wait forever: the first load compiles the GPU code and copies 614 MB, a reading takes seconds – past 3 minutes
       something is stuck, and the caller goes on with Basic Pitch */
    const R=await Promise.race([N().read(x,buf.sampleRate,m=>say('MuScriptor · '+m)),new Promise((_,rej)=>setTimeout(()=>rej(new Error('MuScriptor took too long')),180000))]);
    st=null;   /* it is ready and loaded now */
    const notes=(R.notes||[]).map(([a,b,p,inst])=>({s:+a,e:Math.max(+b,+a+.03),p:p|0,v:1,inst:String(inst||'')})).filter(n=>n.s<buf.duration);
    const out={notes,src:'muscriptor',ms:R.ms||Math.round(performance.now()-t0)};
    try{globalThis.__el&&globalThis.__el('MuScriptor read '+notes.length+' notes in '+Math.round(out.ms)+' ms')}catch(_){}
    cache.set(key,out);if(cache.size>24)cache.delete(cache.keys().next().value);
    return out};
})();
