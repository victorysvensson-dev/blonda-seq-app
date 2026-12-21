/* ================= (v524) effects per synth, and saved with a sound =================
   Victory: "det blir samma fx på alla synthar då, det ska vara att det är fx per synth, så dom kan ha olika, och fx måste sparas
   med presets".
   - Per synth: a synth track's insert effects (its rack, S.tfx[id].rack, 213 'c:<id>') belong to the engine it plays. When the
     track changes engine (Analog → Wave …) the effects it had are put away with the old engine and the new engine's own come
     back (none the first time). Going back to Analog brings Analog's effects back. Each track keeps its own set per engine.
   - Saved with a sound: "save sound" (189) and Wave's "my sounds" (256zf) keep the effects too (x: a copy of the rack); picking
     that sound again puts them on the track. Factory presets have no effects of their own, so they leave the track's effects
     as they are (only your saved sounds carry effects).
   How (and why it is safe): the bookkeeping is in the project's own data – S.tfx[id].rackE (the engine the rack belongs to) and
   S.tfx[id].byE {engine: rack} – so a project load, undo and redo always bring rack, engine and the put-away sets back together
   and nothing has to guess what changed. sync() compares rackE with S.inst[id]; it runs after every refreshInst() (every engine
   change goes through it) and twice a second for engine changes that don't. An old project without rackE adopts its rack for
   the engine it plays. The rack array keeps its identity (emptied and refilled), so the mixer's slots (256n), the fx window and
   the synth screen's cards (256zzc) see the change; 213 changed() rebuilds the browser chain and the native engine (C++ reads
   only tfx.<id>.rack, the put-away sets are ignored there). Drum tracks and buses are not touched.
   (v525) Victory: "voices följer också med när man byter synth … dom ska vara ensamstående". Each synth now also keeps its own
   voice (S.vm[id]: poly / mono / legato and glide – native reads it per track, so a swap reaches the app engine through save →
   234c sync) and the track's colour knobs (TFX0 drive, filter, reso, crush, comp, pump, applied with applyTfx). A synth that has
   never been on the track starts clean: no effects, poly, no glide, knobs at zero. What stays with the TRACK (the mixer
   channel, the same for every synth on it): level, pan, tone, echo and space (S.params), the note tools (scale, chord, arp,
   strum, human – they change the pattern, not the sound), mute / solo and the track's name. ================= */
(()=>{const uid=()=>Math.random().toString(36).slice(2,9);
  const copy=A=>(Array.isArray(A)?A:[]).filter(e=>e&&e.t).map(e=>{const c=JSON.parse(JSON.stringify(e));c.id=uid();delete c.auto;return c});
  /* (v525) what belongs to the synth, not the track: its effects (rack), its voice (S.vm: poly / mono / legato, glide) and the
     track's colour knobs (TFX0: drive, filter, reso, crush, comp, pump). Kept per engine in S.tfx[id].byE[engine] = {r, vm, k};
     v524's plain arrays there are read as {r}. */
  const KN=()=>Object.keys(typeof TFX0==='object'?TFX0:{});
  function kit(id,F,A){const k={};let any=A.length>0;KN().forEach(n=>{k[n]=F[n];if(F[n]!==TFX0[n])any=true});const vm=S.vm&&S.vm[id];
    if(vm&&((vm.m|0)!==0||+vm.gl>0))any=true;return any?{r:A.slice(),vm:vm?JSON.parse(JSON.stringify(vm)):null,k}:null}
  function sync(){const r=window.__rk;if(!r||typeof tfxOf!=='function')return;
    TRACKS.forEach((t,i)=>{if(!t||!t.mel)return;const id=t.id,e=S.inst&&S.inst[id];if(!e)return;const F=tfxOf(id);
      if(F.rackE===undefined){F.rackE=e;return}if(F.rackE===e)return;
      if(!F.byE||typeof F.byE!=='object'||Array.isArray(F.byE))F.byE={};
      const A=r.arrOf('c:'+id),put=kit(id,F,A);if(put)F.byE[F.rackE]=put;else delete F.byE[F.rackE];
      let nx=F.byE[e];delete F.byE[e];if(Array.isArray(nx))nx={r:nx};if(!nx||typeof nx!=='object')nx={};
      A.length=0;(Array.isArray(nx.r)?nx.r:[]).forEach(x=>A.push(x));
      if(!S.vm||typeof S.vm!=='object')S.vm={};if(nx.vm&&typeof nx.vm==='object')S.vm[id]=nx.vm;else delete S.vm[id];
      KN().forEach(n=>{F[n]=nx.k&&typeof nx.k[n]==='number'?nx.k[n]:TFX0[n]});
      F.rackE=e;if(!Object.keys(F.byE).length)delete F.byE;
      try{typeof applyTfx==='function'&&applyTfx(i)}catch(err){globalThis.__el&&globalThis.__el(err)}
      r.changed(null,true,'c:'+id)})}
  window.__fxPre={
    get:id=>{try{sync();return copy(window.__rk.arrOf('c:'+id))}catch(e){globalThis.__el&&globalThis.__el(e);return undefined}},
    set:(id,x)=>{try{sync();const r=window.__rk,A=r.arrOf('c:'+id);A.length=0;copy(x).forEach(e=>A.push(e));r.changed(null,true,'c:'+id)}catch(e){globalThis.__el&&globalThis.__el(e)}},
    sync};
  if(typeof refreshInst==='function'){const o=refreshInst;refreshInst=function(){const v=o.apply(this,arguments);try{sync()}catch(e){globalThis.__el&&globalThis.__el(e)}return v}}
  setInterval(()=>{try{sync()}catch(e){globalThis.__el&&globalThis.__el(e)}},500);
})();
