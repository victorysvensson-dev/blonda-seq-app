/* ================= (v505) PLUG: a module that takes other people's modules =================
   Victory: "en modul som kan ta emot andras moduler … ett tomt skal med kopplingar med midi och ljud in och ut … en SDK
   nästan". Four slots; each holds one module made by someone else (or another AI): a synth, an effect or a MIDI tool.
   A module is ONE small JavaScript file (seq3/PLUG-SDK.md): BLONDA.module({name, kind, params, create(host){ return
   {noteOn, noteOff, cc, param, transport, process(inL, inR, outL, outR, n)} }}). It is loaded from a file or a link.
   - Where it runs: as an AudioWorklet in the page's own audio context. That scope has no page, no network and no storage,
     so a stranger's module can make sound and send notes but cannot read the project or reach the app's bridges; all it
     can do to the page is post messages, which are read as plain numbers / short strings here. Its output is clamped.
   - Looks: the module only lists its knobs (name, range, start value); the host draws them, so every module looks BLONDA.
   - Notes in: "notes from" a track (every note the sequencer or the keys play on it – also when the track is muted, so
     mute the track to hear only the module), or none. Notes out: host.midiOut(status, d1, d2) goes to MIDI out (v510: sent with the right length for its status, so a clock 0xF8 is one byte).
   - Sound in: none, the device's audio input, or (in the browser version) a track's sound as a send.
   - Sound out: straight to the output with the slot's level.
   Thought through (connections):
   - app engine (v511, Victory: "köra modulerna i appens motor"): in the app the page's own audio is suspended while the
     C++ engine plays, so a worklet there was silent (and MORPH / KNASTER never worked). Now, with native audio on, a slot
     runs in the app instead: the code goes to NativeAudio (BLONDA_NATIVE.native.plug), JavaScriptCore runs it on its own
     thread (Core/plug/plugjs.cpp) and its sound joins the engine's dry mix (Core/include/blonda/plug.hpp) – through the
     master, in the meters, about 25 ms late (the delay that keeps the audio thread safe). The engine itself hands it the
     track's notes (sequencer and keys) and a track's sound for "sound in"; its MIDI out is stamped with the time its block
     is heard. This card only sends the code, the knobs and the routing (from / sound in / level) and shows what the module
     says (info, errors, load). (v513) An export in the app renders the slots too: spec() hands their code, routing and knobs
     to NativeAudio, which runs them in the offline engine (its own worker). Not there yet: the audio input as sound in. A module that
     proves good can still be ported into the engine as a real module (the "inbyggd" road).
   - project: S.plug = four slots {h, name, from, inp, lv, vals} (PKEYS, so it is saved and undo covers the knobs). The code
     itself is kept on this device by its hash (localStorage "blonda.plug.lib"), not in the project: undo copies the project
     on every change and would copy the code each time. A song opened on another device shows "load it again".
   - timing: notes are handed to the module with the time they should sound; it gets them at the next block (2.7 ms steps).
   - iPad / Mac / phone: one card, the slots under each other; knobs are dragged up / down.
   (v512) Sound in as sends (Victory: "skicka ljud till den som en aux eller som en send"): S.plug.slots[k].sends =
     {trackId: amount 0..1} – any number of tracks, each after its fader and pan, summed into the module – and .mode =
     'send' (the tracks stay in the mix, the module adds to them) or 'insert' (the sending tracks leave the mix: heard only
     through the module). An old slot's inp 'track:<id>' becomes sends {id: 1}. "sound in" keeps none / the audio input.
     Timing: in the app the engine delays the rest of its mix as much as the module (plug.hpp, PDC), so a kick sent into a
     filter lands with the dry kick; in the browser the module's return goes into the master's input (A.pre) instead of
     straight to the speakers, so it passes the same master (and its 6 ms look-ahead) as the dry sound.
   (v515) A loaded module has a face of its own (Victory: "att det borde bli någon design i seq med dom"): its kind as an icon
     (synth: a wave, effect: a filter curve, midi: a clock), its name thin and large, its kind / version / author, and a live
     picture – a row of BLONDA dots that light with the module's output level (synth / effect) or pulse with each MIDI message
     it sends (midi). Its knobs are the synth screen's tiles (label, a big number, a thin line). The SDK may give a knob
     `options` (names for its whole-number values, e.g. ['Dubstep', 'Grime', …]: tap the tile to pick, drag to step) and
     `step`. The picture's data: in the browser an analyser on the slot's gain; in the app the engine's peak per slot and the
     worker's MIDI count, sent 4× a second (NativeAudio plugActivity → __blonda.plugAct).
   (v516) Not only tracks (Victory: "att man kan skicka bussar eller enstaka ljud eller hela mixen dit"): a bus ('b:dr' drums,
     'b:sy' synths, 'b:lp' loops, 'b:or' orbit – after its pump / duck, where it joins the mix) or the whole mix ('mix': all
     buses + echo + space, before beat repeat, glitch and the master) sends too, with the same send / insert. The modules'
     returns join at that same mix point (browser: A.rp.dry + A.rp.inp, where A.bus goes; app: Seq3::render before beat repeat),
     so beat repeat, glitch and the master take them too, and a mix insert leaves only the modules. App: sources 0..23 tracks,
     24..27 buses, 28 the mix (plug.hpp kPlugSrc). Saved projects: new keys in S.plug.slots[k].sends; an older SEQ.3 drops
     them (it keeps only track ids). Connects to: 104 (A.bus, A.rp, A.duck, A.dry, A.buses), 148 (mkBus pg), the native
     route (NativeAudio plugRoute), export (native spec: the same sends), NATIVE.md.
   Not yet: chords spread over voices (it gets the notes the track's steps hold). */
(()=>{
  const card=document.querySelector('.card[data-card="plug"]'),body=card&&card.querySelector('.plg');if(!body)return;
  const NS=4,MAXB=400000,LIBK='blonda.plug.lib';
  const st=document.createElement('style');st.textContent=`
.plg{display:flex;flex-direction:column;gap:10px;padding:2px 0 4px;font:500 10px var(--f-mono,ui-monospace,monospace)}
.plg-s{box-shadow:inset 0 0 0 1px rgba(232,230,220,.14);padding:10px 12px}
.plg-h{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.plg-h b{font:400 15px var(--f-linje,'BLONDA Linje'),var(--f-mono,monospace);margin-right:auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.plg-h i{width:6px;height:6px;background:#3A3C3E;flex:none}.plg-s.on .plg-h i{background:#F2C318}.plg-s.bad .plg-h i{background:#F2A08A}
.plg-h small{opacity:.5;letter-spacing:.06em}
/* (v515) a loaded module's face */
.plg-s.has{padding:14px 14px 12px;background:#18191B}
.plg-s.has .plg-h{flex-wrap:wrap;align-items:flex-start;gap:12px}
.plg-s.has .plg-h>i{display:none}
.plg-ic{width:40px;height:40px;flex:none;display:grid;place-items:center;box-shadow:inset 0 0 0 1px rgba(232,230,220,.16);color:var(--pk,#F2C318)}
.plg-ic svg{width:24px;height:24px;display:block}
.plg-s.bad .plg-ic{color:#F2A08A}
.plg-nm{flex:1 1 200px;min-width:0;display:flex;flex-direction:column;gap:5px}
.plg-s.has .plg-nm b{font:200 26px/1 'BLONDA Sans','Helvetica Neue',Helvetica,Arial,sans-serif!important;letter-spacing:-.02em;color:#F4F2EA;margin:0}
.plg-s.has .plg-nm small{font:500 9px var(--f-mono,ui-monospace,monospace);text-transform:uppercase;letter-spacing:.12em;opacity:.5}
.plg-btns{display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end;margin-left:auto}
.plg-viz{display:block;width:100%;height:30px;margin:12px 0 2px}
.plg-s.has .plg-r>span{text-transform:uppercase;letter-spacing:.12em;font-size:9px;min-width:74px}
.plg-s.has .plg-k{grid-template-columns:repeat(auto-fill,minmax(96px,1fr));gap:0;margin-top:12px;box-shadow:inset 0 1px 0 rgba(232,230,220,.08)}
.plg-s.has .plg-d{padding:10px 12px 12px;box-shadow:-1px 0 0 rgba(232,230,220,.08)}
.plg-s.has .plg-d small{font:500 9px var(--f-mono,ui-monospace,monospace);letter-spacing:.07em}
.plg-s.has .plg-d b{font:400 20px/1.15 var(--f-linje,'BLONDA Linje'),var(--f-mono,monospace);margin:7px 0 9px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.plg-s.has .plg-d b em{font-style:normal;font:500 8px var(--f-mono,ui-monospace,monospace);opacity:.6;margin-left:3px;vertical-align:top;position:relative;top:.25em}
.plg-s.has .plg-d.opt b{font-size:15px;line-height:1.55}
.plg-s.has .plg-d u{margin-top:0}
.plg-s.has .plg-d.act b{color:#F2C318}
.plg-s.has .plg-d.lvl u s{background:var(--pk,#ECEAE3)}
.plg button{height:26px;padding:0 10px;border:0;background:transparent;color:inherit;font:inherit;cursor:pointer;box-shadow:inset 0 0 0 1px rgba(232,230,220,.18);white-space:nowrap}
.plg button:hover{background:rgba(255,255,255,.06)}
.plg-r{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px;align-items:center}
.plg-r>span{opacity:.5;letter-spacing:.06em}
.plg-k{display:grid;grid-template-columns:repeat(auto-fill,minmax(74px,1fr));gap:8px 10px;margin-top:10px}
.plg-d{touch-action:none;cursor:ns-resize;user-select:none;-webkit-user-select:none;min-width:0}
.plg-d small{display:block;opacity:.5;letter-spacing:.04em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.plg-d b{display:block;font:400 15px/1.3 var(--f-linje,'BLONDA Linje'),var(--f-mono,monospace)}
.plg-d u{display:block;height:2px;background:rgba(232,230,220,.14);margin-top:4px;text-decoration:none}.plg-d u s{display:block;height:100%;background:#ECEAE3}.plg-d.act u s{background:#F2C318}
.plg-e{margin-top:8px;color:#F2A08A;line-height:1.5;word-break:break-word}
.plg-st{display:block;margin-top:8px;opacity:.45;letter-spacing:.04em}
.plg-paste{position:fixed;inset:0;z-index:9000;background:rgba(10,10,11,.6);display:flex;align-items:center;justify-content:center;padding:20px}
.plg-paste>div{width:min(720px,100%);background:#1B1C1E;box-shadow:inset 0 0 0 1px #34363A;padding:16px;display:flex;flex-direction:column;gap:10px;font:500 11px var(--f-mono,ui-monospace,monospace);color:#ECEAE3}
.plg-paste textarea{height:min(50vh,360px);resize:vertical;background:#121314;color:#ECEAE3;border:0;box-shadow:inset 0 0 0 1px #2E3032;padding:10px;font:400 11px/1.5 var(--f-mono,ui-monospace,monospace);outline:none}
.plg-paste span{display:flex;gap:8px;justify-content:flex-end}.plg-paste button{height:30px;padding:0 14px;border:0;background:#2A2B2E;color:#ECEAE3;font:inherit;cursor:pointer}.plg-paste button[data-ok]{background:#ECEAE3;color:#141516}
.plg-sd{display:inline-flex;align-items:center;gap:6px;height:26px;padding:0 0 0 10px;background:#2A2B2E;touch-action:none;cursor:ns-resize;user-select:none;-webkit-user-select:none}
.plg-sd b{font:500 10px var(--f-mono,ui-monospace,monospace)}.plg-sd small{opacity:.6;min-width:30px}.plg-sd.act small{color:#F2C318;opacity:1}
.plg .plg-sd button{box-shadow:none;height:26px;padding:0 8px;opacity:.55}.plg .plg-sd button:hover{opacity:1}
.plg .plg-mode.on{background:#ECEAE3;color:#141516;box-shadow:none}
.plg-f{display:flex;gap:6px;flex-wrap:wrap;align-items:center;opacity:.85}.plg-f small{opacity:.55;line-height:1.5;flex:1 1 180px}`;
  document.head.appendChild(st);
  /* ---- the code library on this device (by hash) ---- */
  const hashOf=s=>{let h=5381;for(let i=0;i<s.length;i++)h=((h<<5)+h+s.charCodeAt(i))|0;return 'p'+(h>>>0).toString(36)+s.length.toString(36)};
  const lib=()=>{try{const o=JSON.parse(localStorage.getItem(LIBK)||'{}');return o&&typeof o==='object'?o:{}}catch(e){return {}}};
  const libPut=(h,code)=>{try{const o=lib();delete o[h];o[h]=code;const K=Object.keys(o);while(K.length>12)delete o[K.shift()];localStorage.setItem(LIBK,JSON.stringify(o))}catch(e){globalThis.__el&&globalThis.__el(e)}};
  const P=()=>{if(!S.plug||!Array.isArray(S.plug.slots))S.plug={slots:[]};while(S.plug.slots.length<NS)S.plug.slots.push(null);return S.plug.slots};
  /* ---- what runs in the worklet around the module's own code ---- */
  const wrap=(id,code)=>`(()=>{let __def=null;const BLONDA={module(d){__def=d}};
try{(function(){"use strict";
${code}
})()}catch(e){__def={name:'error',create(){throw e}}}
if(!__def)__def={name:'error',create(){throw new Error('the file never calls BLONDA.module({...})')}};
registerProcessor(${JSON.stringify(id)},class extends AudioWorkletProcessor{
constructor(){super();const d=__def;this.bad=0;this.q=[];this.z=new Float32Array(128);
 this.h={sampleRate,midiOut:(a,b,c)=>{a&=255;if(a<0x80)return;const n=a>=0xF8||a===0xF6||a===0xF7?1:(a===0xF1||a===0xF3||(a&0xF0)===0xC0||(a&0xF0)===0xD0)?2:3;this.port.postMessage({t:'midi',d:[a,b&127,c&127].slice(0,n)})},log:(...a)=>this.port.postMessage({t:'log',m:a.map(String).join(' ').slice(0,300)})};
 try{this.m=(d.create&&d.create(this.h))||{}}catch(e){this.m={};this.err(e);this.bad=99}
 this.port.postMessage({t:'info',name:String(d.name||'module').slice(0,40),kind:String(d.kind||'synth').slice(0,12),version:String(d.version||'').slice(0,12),author:String(d.author||'').slice(0,40),
  params:(Array.isArray(d.params)?d.params:[]).slice(0,24).map(p=>({id:String(p.id).slice(0,24),name:String(p.name||p.id).slice(0,24),min:+p.min||0,max:p.max==null?1:+p.max,def:p.def==null?0:+p.def,unit:String(p.unit||'').slice(0,6),step:+p.step>0?+p.step:0,options:Array.isArray(p.options)?p.options.slice(0,32).map(o=>String(o).slice(0,16)):null}))});
 this.port.onmessage=e=>{const x=e.data;if(x&&x.at!=null)this.q.push(x);else this.run(x)}}
err(e){this.bad++;if(this.bad<6)this.port.postMessage({t:'err',m:String(e&&e.message||e).slice(0,300)})}
run(x){const m=this.m;try{if(x.k==='on')m.noteOn&&m.noteOn(x.n,x.v);else if(x.k==='off')m.noteOff&&m.noteOff(x.n);else if(x.k==='cc')m.cc&&m.cc(x.n,x.v);else if(x.k==='param')m.param&&m.param(x.id,x.v);
 else if(x.k==='transport')m.transport&&m.transport({playing:!!x.playing,bpm:+x.bpm,step:+x.step});else if(x.k==='alloff'){if(m.allOff)m.allOff();else if(m.noteOff)for(let n=0;n<128;n++)m.noteOff(n)}}catch(e){this.err(e)}}
process(I,O){const o=O[0],n=o[0].length;if(this.bad>20)return true;
 const q=this.q;if(q.length){const t1=currentTime+n/sampleRate;let k=0;for(let i=0;i<q.length;i++){if(q[i].at<t1)this.run(q[i]);else q[k++]=q[i]}q.length=k}
 const i=I[0],iL=(i&&i[0])||this.z,iR=(i&&(i[1]||i[0]))||this.z,oR=o[1]||o[0];
 try{if(this.m.process)this.m.process(iL,iR,o[0],oR,n)}catch(e){this.err(e);o[0].fill(0);oR.fill(0)}
 for(let c=0;c<o.length;c++){const b=o[c];for(let s=0;s<n;s++){const v=b[s];if(!(v>-8&&v<8))b[s]=v!==v?0:(v>0?8:-8)}}
 return true}});})();`;
  /* ---- the running slots ---- */
  const RT=[];   /* per slot: {h, node, gain, info, err, src} */
  let uid=0,micP=null,midiAcc=null;
  const nat=()=>!!(window.NATIVE&&NATIVE.on&&NATIVE.on());
  /* (v511) in the app with native audio on, the slots run in the app's engine (see the header) */
  const NP=()=>{const N=window.BLONDA_NATIVE;return nat()&&N&&N.native&&N.native.plug?N.native:null};
  /* (v512) an old slot's single track becomes a send; sends are kept only for tracks that exist */
  const BK={'b:dr':0,'b:sy':1,'b:lp':2,'b:or':3},BN={'b:dr':'drums bus','b:sy':'synths bus','b:lp':'loops bus','b:or':'orbit bus',mix:'whole mix'};
  const okSrc=id=>id==='mix'||id in BK||TRACKS.some(t=>t.id===id);   /* (v516) a track, a bus or the whole mix */
  const mig=s=>{if(!s)return s;if(s.inp&&String(s.inp).startsWith('track:')){s.sends=s.sends||{};s.sends[s.inp.slice(6)]=1;s.inp='none'}
    if(!s.sends||typeof s.sends!=='object'||Array.isArray(s.sends))s.sends={};for(const id in s.sends){const v=+s.sends[id];if(!(v>0)||!okSrc(id))delete s.sends[id];else s.sends[id]=Math.min(1,v)}
    if(s.mode!=='insert')s.mode='send';return s};
  /* (v516) the engine's source order: 0..23 tracks, 24..27 buses (dr sy lp or), 28 the mix (plug.hpp kPlugSrc) */
  const srcArr=(s,ti)=>{const a=new Array(29).fill(0);for(const id in s.sends){const i=id==='mix'?28:id in BK?24+BK[id]:ti(id);if(i>=0&&i<29)a[i]=+s.sends[id]||0}return a};
  const route=k=>{const s=mig(P()[k]),r=RT[k],N=NP();if(!s||!r||!r.nat||!N)return;const ti=id=>TRACKS.findIndex(t=>t.id===id);
    const from=s.from&&s.from!=='none'?ti(s.from):-1,lv=s.lv??.8,ins=s.mode==='insert',sends=srcArr(s,ti);
    const key=from+'|'+lv+'|'+ins+'|'+sends.join(',');if(r.rk!==key){r.rk=key;N.plug('route',k,{from,lv,ins,sends})}};
  const post=(k,m)=>{const r=RT[k];if(r&&r.nat){const N=NP();if(N&&m&&m.k==='param')N.plug('param',k,{id:String(m.id),v:+m.v||0});return}   /* notes and transport come from the engine itself */
    if(r&&r.node)try{r.node.port.postMessage(m)}catch(e){globalThis.__el&&globalThis.__el(e)}};
  /* (v512) the browser's sends: a gain per sending track into the module; an insert takes the track off its bus */
  const unwire=r=>{if(!r)return;(r.sn||[]).forEach(x=>{try{x.src.disconnect(x.g);x.g.disconnect()}catch(e){}});r.sn=[];(r.ins||[]).forEach(x=>{try{x.from.connect(x.to)}catch(e){}});r.ins=[]};
  function kill(k){const r=RT[k];if(!r)return;unwire(r);if(r.nat){const N=NP()||(window.BLONDA_NATIVE&&BLONDA_NATIVE.native);try{N&&N.plug&&N.plug('kill',k)}catch(e){}RT[k]=null;return}try{post(k,{k:'alloff'});r.src&&r.src.disconnect(r.node)}catch(e){}try{r.node&&r.node.disconnect();r.gain&&r.gain.disconnect()}catch(e){}RT[k]=null}
  function midiOut(d){try{if(!midiAcc){if(!navigator.requestMIDIAccess)return;midiAcc=navigator.requestMIDIAccess();midiAcc.then(a=>{midiAcc=a},()=>{midiAcc=null});return}if(midiAcc.outputs)midiAcc.outputs.forEach(o=>{try{o.send(d)}catch(e){}})}catch(e){globalThis.__el&&globalThis.__el(e)}}
  async function wireIn(k){const r=RT[k],s=P()[k];if(!r||!s||!r.node)return;try{r.src&&r.src.disconnect(r.node)}catch(e){}r.src=null;const inp=s.inp||'none';
    if(inp==='input'){try{if(!micP)micP=navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false}});const ms=await micP;if(RT[k]!==r)return;r.src=ctx.createMediaStreamSource(ms);r.src.connect(r.node)}catch(e){micP=null;r.err='audio input: '+(e&&e.message||e);paint()}}
    unwire(r);mig(s);
    for(const id in s.sends){
      /* (v516) a bus: where it joins the mix (the synth bus after its duck); the whole mix: A.bus (an insert takes it off beat repeat's inputs) */
      if(id==='mix'||id in BK){let from=null,cut=[];if(id==='mix'){from=A.bus;if(A.rp)cut=[A.rp.dry,A.rp.inp]}else{const bk=id.slice(2),BB=A.buses&&A.buses[bk];if(!BB)continue;from=bk==='sy'&&A.duck?A.duck:BB.pg;cut=[A.dry]}
        if(!from)continue;const g=ctx.createGain();g.gain.value=+s.sends[id]||0;try{from.connect(g);g.connect(r.node);r.sn.push({src:from,g,id})}catch(e){globalThis.__el&&globalThis.__el(e)}
        if(s.mode==='insert')cut.forEach(to=>{if(!to)return;try{from.disconnect(to);r.ins.push({from,to})}catch(e){}});continue}
      const i=TRACKS.findIndex(t=>t.id===id),c=A.ch&&A.ch[i];if(i<0||!c)continue;const from=c.pan||c.g,g=ctx.createGain();g.gain.value=+s.sends[id]||0;
      try{from.connect(g);g.connect(r.node);r.sn.push({src:from,g,id})}catch(e){globalThis.__el&&globalThis.__el(e)}
      if(s.mode==='insert'){const BB=A.buses&&A.buses[TRACKS[i].mel?'sy':'dr'];if(BB&&BB.in){try{from.disconnect(BB.in);r.ins.push({from,to:BB.in})}catch(e){}}}}}
  async function start(k){kill(k);const s=P()[k];if(!s||!s.h)return;const code=lib()[s.h];const N=NP();const r=RT[k]={h:s.h,info:null,err:'',nat:!!N};if(!code){r.err="this module's file is not on this device: load it again";paint();return}
    if(N){N.plug('load',k,{code});route(k);return}   /* (v511) the app's engine runs it; its info comes back through onPlug */
    try{initAudio();const id='blonda-plug-'+(++uid)+'-'+s.h;await wkAdd(ctx,wrap(id,code));if(RT[k]!==r)return;
      const node=new AudioWorkletNode(ctx,id,{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[2]}),g=ctx.createGain();g.gain.value=s.lv??.8;node.connect(g);if(A&&A.rp){g.connect(A.rp.dry);g.connect(A.rp.inp)}else g.connect(A&&A.pre?A.pre:ctx.destination);/* (v516) the return joins the mix point (as A.bus), so beat repeat, glitch and the master take it */r.node=node;r.gain=g;try{r.an=ctx.createAnalyser();r.an.fftSize=512;g.connect(r.an)}catch(e){}
      node.onprocessorerror=()=>{r.err='the module stopped (an error in its code)';paint()};
      node.port.onmessage=e=>{const x=e.data||{};if(x.t==='info'){r.info=x;s.name=x.name;s.vals=s.vals||{};(x.params||[]).forEach(p=>{const v=typeof s.vals[p.id]==='number'?s.vals[p.id]:p.def;post(k,{k:'param',id:p.id,v})});paint()}
        else if(x.t==='err'){r.err=String(x.m||'error');paint()}else if(x.t==='midi'&&Array.isArray(x.d)){r.mo=(r.mo||0)+1;midiOut(x.d.map(v=>v&255))}};
      wireIn(k)}catch(e){r.err=String(e&&e.message||e);paint()}}
  /* a module from its text */
  function load(k,code,src){code=String(code||'');if(!code.trim()){toast('plug · the file is empty');return}if(code.length>MAXB){toast('plug · the file is too big (max 400 kB)');return}
    if(!/BLONDA\s*\.\s*module\s*\(/.test(code)){toast('plug · not a BLONDA module (no BLONDA.module)');return}
    const h=hashOf(code);libPut(h,code);const old=P()[k]||{};P()[k]={h,name:'loading…',src:String(src||'').slice(0,200),from:old.from||'none',inp:old.inp||'none',lv:old.lv??.8,vals:{}};try{save()}catch(e){}start(k);paint()}
  /* (v511) what the modules in the app's engine say: info (its name and knobs), err, log, stat (load) */
  {const N=window.BLONDA_NATIVE;if(N)N.onPlug=a=>{let dirty=false;for(const x of a){const k=x.k|0,r=RT[k],s=P()[k];if(!r||!r.nat||!s)continue;
      if(x.t==='info'){try{const o=JSON.parse(x.m);r.info=o;s.name=String(o.name||'module');s.vals=s.vals||{};(o.params||[]).forEach(p=>post(k,{k:'param',id:p.id,v:typeof s.vals[p.id]==='number'?s.vals[p.id]:p.def}));r.sent=JSON.stringify(s.vals);
          if(!midiAcc&&navigator.requestMIDIAccess){midiAcc=navigator.requestMIDIAccess();midiAcc.then(m=>{midiAcc=m},()=>{midiAcc=null})}}catch(e){r.err='the module sent no readable info'}dirty=true}
      else if(x.t==='err'){r.err=String(x.m||'error');dirty=true}
      else if(x.t==='stat'){try{const o=JSON.parse(x.m);r.stat=o;const el=body.querySelector('.plg-s[data-k="'+k+'"] .plg-st');if(el)el.textContent=statTxt(o)}catch(e){}}}
    if(dirty)paint()}}
  const statTxt=o=>o?'app engine · '+(o.ms||0).toFixed(2)+' of '+(o.budget||2.67).toFixed(2)+' ms a block'+(o.under?' · waited '+o.under+'×':'')+' · all sound '+Math.round(1000*(o.lat||0)/48000)+' ms later':'app engine · starting';
  /* ---- notes ---- */
  function noteTo(id,on,n,v,at){P().forEach((s,k)=>{if(s&&s.from===id&&RT[k]&&RT[k].node)post(k,on?{k:'on',n,v,at}:{k:'off',n,at})})}
  {const _t=trigger;trigger=function(i,t,vel,note,ls){try{const tr=TRACKS[i];if(tr&&ctx&&P().some(s=>s&&s.from===tr.id)){const n=tr.mel&&note!=null?Math.round(note+((S.params[tr.id]||{}).tune||0)):36+i,len=60/S.bpm/4*(ls||1);noteTo(tr.id,true,n,vel,t);noteTo(tr.id,false,n,0,t+Math.max(.03,len*.9))}}catch(e){globalThis.__el&&globalThis.__el(e)}return _t.apply(this,arguments)}}
  /* the keys: in the app through NATIVE.note, in the browser through the engine call (STX_LIVE = a held key) and SIMPLE.release */
  const hookNat=()=>{const N=window.NATIVE;if(!N||!N.note||N._plg)return;const f=N.note;N._plg=1;N.note=function(i,n,v,on,t){try{const tr=TRACKS[i];if(tr&&ctx)noteTo(tr.id,!!on,n,v,t||ctx.currentTime)}catch(e){}return f.apply(this,arguments)}};hookNat();setTimeout(hookNat,1500);
  {const _mv=melVoice;melVoice=function(id,t,v,p,out,note,len){try{if(window.STX_LIVE!=null)noteTo(id,true,window.STX_LIVE,v,t)}catch(e){}return _mv.apply(this,arguments)}}
  const hookRel=()=>{const X=window.SIMPLE;if(!X||!X.release||X._plg)return;const f=X.release;X._plg=1;X.release=function(id,kb,at){try{noteTo(id,false,kb,0,at)}catch(e){}return f.apply(this,arguments)}};hookRel();setTimeout(hookRel,1500);
  /* the transport, four times a second, and all notes off on stop */
  let wasP=false;setInterval(()=>{if(!ctx)return;const any=RT.some(r=>r&&r.node);if(!any){wasP=playing;return}const m={k:'transport',playing:!!playing,bpm:S.bpm,step:playing?Math.max(0,gstep):0};RT.forEach((r,k)=>{if(r&&r.node){post(k,m);if(wasP&&!playing)post(k,{k:'alloff'})}});wasP=playing},250);
  /* the project changed under us (another song, undo): the slots follow */
  setInterval(()=>{const L=P();for(let k=0;k<NS;k++){const s=L[k],r=RT[k];if(!s){if(r){kill(k);paint()}continue}if(!r||r.h!==s.h||!!r.nat!==!!NP()){start(k);paint();continue}
      if(r.nat){{const b4=JSON.stringify([s.inp,s.sends,s.mode]);mig(s);if(JSON.stringify([s.inp,s.sends,s.mode])!==b4)paint()}route(k);if(r.info&&r.sent!==JSON.stringify(s.vals||{})){r.sent=JSON.stringify(s.vals||{});(r.info.params||[]).forEach(p=>post(k,{k:'param',id:p.id,v:typeof (s.vals||{})[p.id]==='number'?s.vals[p.id]:p.def}))}continue}
      if(r.gain&&Math.abs(r.gain.gain.value-(s.lv??.8))>.004)r.gain.gain.setTargetAtTime(s.lv??.8,ctx.currentTime,.02);
      if(r.info&&r.sent!==JSON.stringify(s.vals||{})){r.sent=JSON.stringify(s.vals||{});(r.info.params||[]).forEach(p=>post(k,{k:'param',id:p.id,v:typeof (s.vals||{})[p.id]==='number'?s.vals[p.id]:p.def}))}
      {const b4=JSON.stringify([s.inp,s.sends,s.mode]);mig(s);if(JSON.stringify([s.inp,s.sends,s.mode])!==b4)paint()}const want=(s.inp||'none')+'|'+nat()+'|'+s.mode+'|'+JSON.stringify(s.sends);if(r.node&&r.inW!==want){r.inW=want;wireIn(k)}}},400);
  /* ---- the two built-in examples (also the SDK's examples) ---- */
  const EX={synth:`// BLONDA module · example synth (a soft saw with a lowpass). Copy it and change it.
BLONDA.module({name:'Example synth',kind:'synth',version:'1',author:'BLONDA',
 params:[{id:'cut',name:'cutoff',min:0,max:1,def:.55},{id:'rel',name:'release',min:0,max:1,def:.3},{id:'det',name:'detune',min:0,max:1,def:.25}],
 create(host){const sr=host.sampleRate,V=[],P={cut:.55,rel:.3,det:.25};
  return {param(id,v){P[id]=v},
   noteOn(n,v){if(V.length>11)V.shift();V.push({n,f:440*Math.pow(2,(n-69)/12),p1:0,p2:.5,g:0,t:v*.25,on:true,z:0})},
   noteOff(n){for(const o of V)if(o.n===n)o.on=false},
   process(inL,inR,outL,outR,N){outL.fill(0);outR.fill(0);const a=Math.min(.99,(60+P.cut*P.cut*9000)*6.283/sr),rk=Math.exp(-1/((.02+P.rel*P.rel*3)*sr));
    for(let k=V.length-1;k>=0;k--){const o=V[k],d1=o.f/sr,d2=o.f*(1+P.det*.012)/sr;
     for(let i=0;i<N;i++){o.g=o.on?o.g+(o.t-o.g)*.002:o.g*rk;o.p1+=d1;if(o.p1>=1)o.p1-=1;o.p2+=d2;if(o.p2>=1)o.p2-=1;o.z+=((o.p1+o.p2-1)-o.z)*a;const s=o.z*o.g;outL[i]+=s;outR[i]+=s}
     if(!o.on&&o.g<1e-4)V.splice(k,1)}}}}});`,
   fx:`// BLONDA module · example effect (a lowpass filter with drive). Give it sound: "sound in".
BLONDA.module({name:'Example filter',kind:'fx',version:'1',author:'BLONDA',
 params:[{id:'cut',name:'cutoff',min:0,max:1,def:.4},{id:'drv',name:'drive',min:0,max:1,def:.2},{id:'mix',name:'mix',min:0,max:1,def:1}],
 create(host){const sr=host.sampleRate,P={cut:.4,drv:.2,mix:1};let zl=0,zr=0;
  return {param(id,v){P[id]=v},
   process(inL,inR,outL,outR,N){const a=Math.min(.99,(40+P.cut*P.cut*12000)*6.283/sr),g=1+P.drv*6;
    for(let i=0;i<N;i++){zl+=(Math.tanh(inL[i]*g)-zl)*a;zr+=(Math.tanh(inR[i]*g)-zr)*a;outL[i]=zl*P.mix+inL[i]*(1-P.mix);outR[i]=zr*P.mix+inR[i]*(1-P.mix)}}}}});`};
  /* ---- the card ---- */
  /* (v509) no accept list on the file input, as in 135 (v360) and 233b (v286): iPadOS greyed out a .js module in the picker
     (Victory could not choose BLONDA-MORPH.js), because it does not match the file's type to the list. The content decides:
     load() refuses an empty file, one over 400 kB and one without BLONDA.module( with a toast. */
  /* (v510) the input carries data-pick="code": in the app the bridge opens the app's own picker for code files (.js/.mjs/
     .txt) and hands the file back as if picked here; in a browser it is the ordinary picker. It sits in the page while open
     (a detached input may never report the choice in WebKit). */
  const KIND={synth:{c:'#F2C318',i:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M2 12c2.5-7 5-7 7.5 0s5 7 7.5 0 3.5-4 5-2"/></svg>'},
    fx:{c:'#F2C318',i:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M2 8h9c3 0 4 1 5.5 4S19 20 22 20"/><circle cx="16.5" cy="11.5" r="1.6" fill="currentColor" stroke="none"/></svg>'},
    midi:{c:'#F2C318',i:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="12" cy="12" r="9"/><path d="M12 6.5V12l3.5 2.5"/><circle cx="12" cy="3" r="1" fill="currentColor" stroke="none"/></svg>'}};
  const kindOf=r=>{const k=String(r&&r.info&&r.info.kind||'synth').toLowerCase();return KIND[k]?k:/fx|effect|filter/.test(k)?'fx':/midi|sync|clock/.test(k)?'midi':'synth'};
  /* (v515) the live picture: level history (synth / fx) or MIDI pulses (midi), drawn as BLONDA dots */
  const ACT=[0,0,0,0].map(()=>({lv:0,mi:0,pulse:0,hist:new Array(512).fill(0)}));   /* (v518) 512, not 64: a wide card has more dot columns than 64, and the rest showed the oldest value flat (half the row) */
  {const N=window.BLONDA_NATIVE;if(N)N.onPlugAct=a=>{(a||[]).forEach((x,k)=>{if(!ACT[k]||!Array.isArray(x))return;const A=ACT[k];A.lv=Math.max(A.lv,+x[0]||0);const m=+x[1]||0;if(m!==A.mi){A.pulse=1;A.mi=m}})}}
  let vizT=0;const vizLoop=()=>{vizT=0;let any=false;
    body.querySelectorAll('canvas.plg-viz').forEach(cv=>{const k=+cv.dataset.k,A=ACT[k],r=RT[k];if(!A||!r)return;any=true;
      if(r.an){const d=r.ad||(r.ad=new Float32Array(r.an.fftSize));r.an.getFloatTimeDomainData(d);let m=0;for(let i=0;i<d.length;i++)m=Math.max(m,Math.abs(d[i]));A.lv=Math.max(A.lv,m)}
      if(r.mo){if(r.mo!==A.mi){A.pulse=1;A.mi=r.mo}}
      A.hist.push(kindOf(r)==='midi'?A.pulse:Math.min(1,Math.sqrt(A.lv)));A.hist.shift();A.lv*=.6;A.pulse*=.55;
      const w=cv.clientWidth,h=cv.clientHeight,dpr=Math.min(2,devicePixelRatio||1);if(!w)return;if(cv.width!==Math.round(w*dpr)){cv.width=Math.round(w*dpr);cv.height=Math.round(h*dpr)}
      const c=cv.getContext('2d');c.setTransform(dpr,0,0,dpr,0,0);c.clearRect(0,0,w,h);const col=KIND[kindOf(r)].c,step=6,cols=Math.floor(w/step),rows=Math.floor(h/step);
      for(let x=0;x<cols;x++){const v=A.hist[Math.max(0,A.hist.length-cols+x)]||0,lit=Math.round(v*rows);for(let y=0;y<rows;y++){const on=rows-1-y<lit;c.fillStyle=on?col:'rgba(232,230,220,.10)';c.globalAlpha=on?.35+.65*((rows-1-y)/Math.max(1,lit)):1;c.beginPath();c.arc(x*step+3,y*step+3,on?1.6:1.1,0,6.283);c.fill()}}c.globalAlpha=1});
    if(any)vizT=setTimeout(()=>requestAnimationFrame(vizLoop),66)};
  const vizKick=()=>{if(!vizT)vizT=setTimeout(()=>requestAnimationFrame(vizLoop),66)};
  const mkIn=k=>{const i=document.createElement('input');i.type='file';i.dataset.pick='code';i.hidden=true;document.body.appendChild(i);setTimeout(()=>{try{i.remove()}catch(e){}},600000);i.onchange=()=>{const f=i.files&&i.files[0];try{i.remove()}catch(e){}if(!f){toast('plug · no file came back');return}const r=new FileReader();r.onload=()=>load(k,r.result,f.name);r.onerror=()=>toast('plug · could not read the file');r.readAsText(f)};return i};
  const pickF=k=>mkIn(k).click();
  /* (v515) the app's self-test: the whole way a chosen file takes after the picker (the bridge's picked(), DataTransfer, change, FileReader, load) */
  const pickTest=async(k,code)=>{const N=window.BLONDA_NATIVE;if(!N||!N.picked||!N.picks)return 'no bridge';const i=mkIn(k),id=987000+k;N.picks[id]=i;await N.picked({id,files:[{u:'data:text/plain;base64,'+btoa(unescape(encodeURIComponent(code))),name:'selftest.js',type:''}]});return 'ok'};
  /* (v514) paste: the module's code straight in (a text box; works where a file cannot be chosen or a link is not at hand) */
  const pasteF=k=>{const o=document.createElement('div');o.className='plg-paste';o.innerHTML='<div><b>paste the module\'s code</b><textarea spellcheck="false" autocapitalize="off" autocomplete="off" placeholder="BLONDA.module({ … })"></textarea><span><button type="button" data-x>cancel</button><button type="button" data-ok>load</button></span></div>';
    const ta=o.querySelector('textarea'),close=()=>o.remove();o.querySelector('[data-x]').onclick=close;o.addEventListener('pointerdown',e=>{if(e.target===o)close()});
    o.querySelector('[data-ok]').onclick=()=>{const t=ta.value;close();load(k,t,'pasted')};document.body.appendChild(o);setTimeout(()=>ta.focus(),30);
    if(navigator.clipboard&&navigator.clipboard.readText)navigator.clipboard.readText().then(t=>{if(t&&/BLONDA\.module\s*\(/.test(t)&&!ta.value)ta.value=t}).catch(()=>{})};
  const pickU=(k,b)=>{const go=u=>{u=String(u||'').trim();if(!u)return;if(!/^https:\/\//i.test(u)){toast('plug · the link must start with https://');return}toast('plug · fetching…');fetch(u,{credentials:'omit'}).then(r=>{if(!r.ok)throw new Error('the link answered '+r.status);return r.text()}).then(t=>load(k,t,u)).catch(e=>toast('plug · could not fetch: '+(e&&e.message||e)))};
    if(window.pickAsk)pickAsk(b,'Link to the module (https://…)','',go);else go(prompt('Link to the module (https://…)'))};
  const dial=(k,p)=>{const s=P()[k],el=document.createElement('div');el.className='plg-d';el.innerHTML='<small></small><b></b><u><s></s></u>';el.querySelector('small').textContent=p.name;
    /* (v515) options: names for whole-number values (tap to pick, drag to step); step: snap; a whole-number step shows whole numbers */
    const opts=Array.isArray(p.options)&&p.options.length?p.options:null,stp=+p.step>0?+p.step:opts?1:0,isInt=opts||(stp>0&&Number.isInteger(stp));if(opts)el.classList.add('opt');
    const snap=v=>{v=Math.max(p.min,Math.min(p.max,v));if(stp)v=p.min+Math.round((v-p.min)/stp)*stp;return Math.max(p.min,Math.min(p.max,v))};
    const fmt=v=>{if(opts)return String(opts[Math.max(0,Math.min(opts.length-1,Math.round(v-p.min)))]??Math.round(v));const r=(p.max-p.min)||1;
      if(isInt)return String(Math.round(v));if(Math.abs(r)>=20)return String(Math.round(v));if(r<=1.001&&!p.unit)return Math.round((v-p.min)/r*100)+'<em>%</em>';return (Math.abs(v)>=10?v.toFixed(1):v.toFixed(2))};
    const get=()=>{const v=(s.vals||{})[p.id];return typeof v==='number'?v:p.def},rng=(p.max-p.min)||1,upd=()=>{const v=get();el.querySelector('b').innerHTML=fmt(v)+(p.unit&&!opts?'<em>'+String(p.unit).replace(/</g,'')+'</em>':'');el.querySelector('s').style.width=((v-p.min)/rng*100)+'%'};upd();
    const setV=v=>{s.vals=s.vals||{};s.vals[p.id]=v;post(k,{k:'param',id:p.id,v});if(RT[k])RT[k].sent=JSON.stringify(s.vals);upd()};
    let y0=0,v0=0,moved=false;el.addEventListener('pointerdown',e=>{e.preventDefault();el.setPointerCapture(e.pointerId);y0=e.clientY;v0=get();moved=false;el.classList.add('act')});
    el.addEventListener('pointermove',e=>{if(!el.hasPointerCapture(e.pointerId))return;if(Math.abs(y0-e.clientY)>3)moved=true;if(!moved)return;const v=snap(v0+(y0-e.clientY)/(opts?24*rng:180)*rng*(opts?1:1));if(v!==get())setV(v)});
    const up=()=>{if(el.classList.contains('act')){el.classList.remove('act');if(!moved&&opts&&window.pickShow){pickShow(el,opts.map(String),Math.round(get()-p.min),i=>{setV(snap(p.min+i));try{save()}catch(e){}});return}try{save()}catch(e){}}};el.addEventListener('pointerup',up);el.addEventListener('pointercancel',up);
    el.addEventListener('dblclick',()=>{s.vals=s.vals||{};s.vals[p.id]=p.def;post(k,{k:'param',id:p.id,v:p.def});upd();try{save()}catch(e){}});return el};
  function paint(){const L=P();body.innerHTML='';body.setAttribute('data-noi18n','');
    for(let k=0;k<NS;k++){const s=L[k],r=RT[k],d=document.createElement('div');d.className='plg-s'+(s&&r&&(r.node||(r.nat&&r.info))&&!r.err?' on':'')+(r&&r.err?' bad':'');d.dataset.k=k;
      const h=document.createElement('div');h.className='plg-h';const btn=(t,f)=>{const b=document.createElement('button');b.type='button';b.textContent=t;b.onclick=e=>f(e.currentTarget);return b};
      if(s){const kd=kindOf(r);d.classList.add('has');d.style.setProperty('--pk',KIND[kd].c);h.innerHTML='<span class="plg-ic"></span><span class="plg-nm"><b></b><small></small></span><span class="plg-btns"></span>';h.querySelector('.plg-ic').innerHTML=KIND[kd].i;
        h.querySelector('b').textContent=s.name||'module';h.querySelector('small').textContent=r&&r.info?['slot '+(k+1),r.info.kind,r.info.version&&'v'+r.info.version,r.info.author].filter(Boolean).join(' · '):'slot '+(k+1)+' · starting';
        const bs=h.querySelector('.plg-btns');bs.appendChild(btn('file',()=>pickF(k)));bs.appendChild(btn('link',b=>pickU(k,b)));bs.appendChild(btn('remove',()=>{kill(k);P()[k]=null;try{save()}catch(e){}paint()}))}
      else{h.innerHTML='<i></i><b></b><small></small>';h.querySelector('b').textContent='slot '+(k+1)+' · empty';h.appendChild(btn('file',()=>pickF(k)));h.appendChild(btn('link',b=>pickU(k,b)))}
      if(!s)h.appendChild(btn('paste',()=>pasteF(k)));
      if(!s)h.appendChild(btn('example',b=>{const N=['example synth','example filter (effect)'];if(window.pickShow)pickShow(b,N,-1,i=>load(k,i?EX.fx:EX.synth,'example'));else load(k,EX.synth,'example')}));
      d.appendChild(h);
      if(s){const cv=document.createElement('canvas');cv.className='plg-viz';cv.dataset.k=k;d.appendChild(cv)}
      if(s){const row=document.createElement('div');row.className='plg-r';
        const mel=TRACKS.map((t,i)=>({t,i})).filter(x=>x.t.mel),nmOf=id=>{if(BN[id])return BN[id];const i=TRACKS.findIndex(t=>t.id===id);return i<0?id:(typeof trkLabel==='function'?trkLabel(i,12):TRACKS[i].name).toLowerCase()};
        const sp=t=>{const x=document.createElement('span');x.textContent=t;return x};
        row.appendChild(sp('notes from'));row.appendChild(btn(s.from&&s.from!=='none'?nmOf(s.from):'none',b=>{const ids=['none'].concat(TRACKS.map(t=>t.id));if(window.pickShow)pickShow(b,['none'].concat(TRACKS.map((t,i)=>nmOf(t.id))),Math.max(0,ids.indexOf(s.from||'none')),i=>{post(k,{k:'alloff'});s.from=ids[i];try{save()}catch(e){}paint()})}));
        row.appendChild(sp('sound in'));row.appendChild(btn(s.inp==='input'?'audio input'+(NP()?' (browser only)':''):'none',b=>{const ids=['none','input'],nm=['none','audio input (mic / line)'+(NP()?' · browser only':'')];
          if(window.pickShow)pickShow(b,nm,Math.max(0,ids.indexOf(s.inp||'none')),i=>{s.inp=ids[i];try{save()}catch(e){}paint()})}));
        d.appendChild(row);
        /* (v512) sends: any tracks into the module, each with its amount; send (the tracks stay) or insert (only through the module) */
        {mig(s);const r2=document.createElement('div');r2.className='plg-r plg-sends';r2.appendChild(sp('sends'));
          Object.keys(s.sends).forEach(id=>{const c=document.createElement('span');c.className='plg-sd';c.innerHTML='<b></b><small></small><button type="button" aria-label="remove">×</button>';
            const upd=()=>{c.querySelector('b').textContent=nmOf(id);c.querySelector('small').textContent=Math.round((+s.sends[id]||0)*100)+'%'};upd();let y0=0,v0=0;
            c.addEventListener('pointerdown',e=>{if(e.target.closest('button'))return;e.preventDefault();c.setPointerCapture(e.pointerId);y0=e.clientY;v0=+s.sends[id]||0;c.classList.add('act')});
            c.addEventListener('pointermove',e=>{if(!c.hasPointerCapture(e.pointerId))return;s.sends[id]=Math.max(.01,Math.min(1,v0+(y0-e.clientY)/180));const x=RT[k]&&(RT[k].sn||[]).find(q=>q.id===id);if(x)x.g.gain.setTargetAtTime(s.sends[id],ctx.currentTime,.02);route(k);upd()});
            const up=()=>{if(c.classList.contains('act')){c.classList.remove('act');try{save()}catch(e){}}};c.addEventListener('pointerup',up);c.addEventListener('pointercancel',up);
            c.querySelector('button').onclick=e=>{e.stopPropagation();delete s.sends[id];try{save()}catch(er){}route(k);paint()};r2.appendChild(c)});
          const free=[['mix','mix'],...Object.keys(BK).map(b=>[b,'bus']),...TRACKS.map(t=>[t.id,'track'])].filter(x=>!(x[0] in s.sends));   /* (v516) tracks, buses, the whole mix */
          if(free.length)r2.appendChild(btn('+ sound',b=>{if(window.pickShow)pickShow(b,free.map(x=>nmOf(x[0])),-1,i=>{s.sends[free[i][0]]=1;try{save()}catch(e){}route(k);paint()},free.map(x=>x[1]))}));
          const md=btn(s.mode==='insert'?'insert':'send',()=>{s.mode=s.mode==='insert'?'send':'insert';try{save()}catch(e){}route(k);paint();toast('plug · '+(s.mode==='insert'?'insert: what sends is heard only through the module':'send: what sends stays, the module adds to it'))});
          md.className='plg-mode'+(s.mode==='insert'?' on':'');md.title='send: what sends stays in the mix · insert: only through the module';r2.appendChild(md);d.appendChild(r2)}
        const ks=document.createElement('div');ks.className='plg-k';
        /* the level is the slot's own, not a module knob */
        {const el=document.createElement('div');el.className='plg-d lvl';el.innerHTML='<small>level</small><b></b><u><s></s></u>';const upd=()=>{const v=s.lv??.8;el.querySelector('b').innerHTML=Math.round(v*100)+'<em>%</em>';el.querySelector('s').style.width=(v*100)+'%'};upd();let y0=0,v0=0;
          el.addEventListener('pointerdown',e=>{e.preventDefault();el.setPointerCapture(e.pointerId);y0=e.clientY;v0=s.lv??.8;el.classList.add('act')});el.addEventListener('pointermove',e=>{if(!el.hasPointerCapture(e.pointerId))return;s.lv=Math.max(0,Math.min(1,v0+(y0-e.clientY)/180));if(RT[k]&&RT[k].gain)RT[k].gain.gain.setTargetAtTime(s.lv,ctx.currentTime,.02);route(k);upd()});
          const up=()=>{if(el.classList.contains('act')){el.classList.remove('act');try{save()}catch(e){}}};el.addEventListener('pointerup',up);el.addEventListener('pointercancel',up);ks.appendChild(el)}
        if(r&&r.info)(r.info.params||[]).forEach(p=>ks.appendChild(dial(k,p)));d.appendChild(ks);
        if(r&&r.err){const e=document.createElement('div');e.className='plg-e';e.textContent=r.err;d.appendChild(e)}
        if(r&&r.nat){const e=document.createElement('small');e.className='plg-st';e.textContent=statTxt(r.stat);d.appendChild(e)}}
      body.appendChild(d)}
    const f=document.createElement('div');f.className='plg-f';const cp=document.createElement('button');cp.type='button';cp.textContent='copy a module to start from';cp.onclick=()=>{const t=EX.synth;(navigator.clipboard&&navigator.clipboard.writeText?navigator.clipboard.writeText(t):Promise.reject()).then(()=>toast('plug · the example module is copied: paste it to an AI and ask for your own'),()=>toast('plug · could not copy here'))};
    vizKick();
    const sm=document.createElement('small');sm.textContent=NP()?'a module plays in the app engine, through the master and the meters · while one runs, all sound waits for it (about 15–20 ms) so everything stays in time · also in an export':nat()?'a module sounds beside the app engine: not through the master, the meters or an export':'a module joins the mix before the master · in the browser: not in an export';f.appendChild(cp);f.appendChild(sm);body.appendChild(f)}
  /* (v513) what an export in the app needs to render the slots offline: the code, the routing and the knobs */
  const spec=()=>{const L=P(),out=[],ti=id=>TRACKS.findIndex(t=>t.id===id);for(let k=0;k<NS;k++){const s=L[k];if(!s||!s.h)continue;const code=lib()[s.h];if(!code)continue;mig(s);
      const sends=srcArr(s,ti);   /* (v516) tracks, buses, the mix – as route() */
      const vals={};const r=RT[k];((r&&r.info&&r.info.params)||[]).forEach(p=>{vals[p.id]=typeof (s.vals||{})[p.id]==='number'?s.vals[p.id]:p.def});
      out.push({k,code,from:s.from&&s.from!=='none'?ti(s.from):-1,lv:s.lv??.8,ins:s.mode==='insert',sends,vals})}return out};
  /* (v517) a MIDI CC to a module (the MIDI synth's knobs, 256zy): module.cc(n, v), v 0..127; in the app as param "\u0001<n>" (plugjs __param) */
  const cc=(k,n,v)=>{const r=RT[k];if(!r)return;n=Math.max(0,Math.min(127,n|0));v=Math.max(0,Math.min(127,Math.round(v)));post(k,r.nat?{k:'param',id:'\u0001'+n,v}:{k:'cc',n,v})};
  window.__plug={load,start,kill,paint,rt:RT,slots:P,examples:EX,noteTo,spec,pickTest,cc,route,save:()=>{try{save()}catch(e){}}};
  paint();
})();
