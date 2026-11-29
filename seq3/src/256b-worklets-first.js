/* ================= Worklets first (v322): when the sound starts, every AudioWorklet module the page has is loaded at once,
   while the context is held suspended (see wkLoad in 104). Loading one later, in the middle of playing, would have to
   pause the sound for a moment; WebKit restarting a running context for a new processor can freeze the page. ================= */
{const _ia=initAudio;initAudio=function(){const fresh=!ctx;const r=_ia.apply(this,arguments);
  if(fresh&&ctx&&ctx.audioWorklet)try{[['gx',GX_SRC],['bfx',BFX_SRC],['rec',REC_SRC],['glue',GLUE_SRC],['stx',STX_SRC]].forEach(([k,s])=>{if(typeof s==='string')wkLoad(ctx,k,s).catch(e=>{globalThis.__el&&globalThis.__el(e)})})}catch(e){globalThis.__el&&globalThis.__el(e)}
  return r}}
