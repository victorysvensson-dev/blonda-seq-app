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
   only tfx.<id>.rack, the put-away sets are ignored there). The per-track knobs of TFX0 (drive, filter …) stay with the track.
   Drum tracks and buses are not touched. ================= */
(()=>{const uid=()=>Math.random().toString(36).slice(2,9);
  const copy=A=>(Array.isArray(A)?A:[]).filter(e=>e&&e.t).map(e=>{const c=JSON.parse(JSON.stringify(e));c.id=uid();delete c.auto;return c});
  function sync(){const r=window.__rk;if(!r||typeof tfxOf!=='function')return;
    TRACKS.forEach(t=>{if(!t||!t.mel)return;const id=t.id,e=S.inst&&S.inst[id];if(!e)return;const F=tfxOf(id);
      if(F.rackE===undefined){F.rackE=e;return}if(F.rackE===e)return;
      if(!F.byE||typeof F.byE!=='object'||Array.isArray(F.byE))F.byE={};
      const A=r.arrOf('c:'+id);if(A.length)F.byE[F.rackE]=A.slice();else delete F.byE[F.rackE];
      const nx=Array.isArray(F.byE[e])?F.byE[e]:[];delete F.byE[e];A.length=0;nx.forEach(x=>A.push(x));F.rackE=e;
      if(!Object.keys(F.byE).length)delete F.byE;
      r.changed(null,true,'c:'+id)})}
  window.__fxPre={
    get:id=>{try{sync();return copy(window.__rk.arrOf('c:'+id))}catch(e){globalThis.__el&&globalThis.__el(e);return undefined}},
    set:(id,x)=>{try{sync();const r=window.__rk,A=r.arrOf('c:'+id);A.length=0;copy(x).forEach(e=>A.push(e));r.changed(null,true,'c:'+id)}catch(e){globalThis.__el&&globalThis.__el(e)}},
    sync};
  if(typeof refreshInst==='function'){const o=refreshInst;refreshInst=function(){const v=o.apply(this,arguments);try{sync()}catch(e){globalThis.__el&&globalThis.__el(e)}return v}}
  setInterval(()=>{try{sync()}catch(e){globalThis.__el&&globalThis.__el(e)}},500);
})();
