/* ================= (v481) A NEW IDEA STARTS CLEAN: nearly a new project =================
   What went wrong: a new idea wrote new drums and Starter notes but left the rest of the old one in place. A chopped sample sat
   on an extra drum track (chop takes the first free one); the next idea treated that track as any extra drum and gave it one of
   the style's percussion patterns, so the chop's parts rattled along (every step plays "its own" part), in all four patterns.
   The same went for anything else left on a track: a sample, trims, lengths, effects, recorded knob moves, mutes, extra tracks.
   Now, before a new idea is made, every track that is not locked is put back to a fresh start:
   - its steps and notes in all four patterns; its chop, the sample edit (trim, fades, reverse), hold / adsr, choke group
   - an extra drum track gets its own sound and default knobs back (the six main drums get the idea's kit as before)
   - track length back to 16, the channel's drive / filter / crush / comp back to zero and its fx rack emptied
   - mute and solo off; recorded knob moves (169) are removed, except the master's and those on locked tracks
   - the tracks in use go back to 10 drums and 4 synths (more only if a locked track needs it), so a track a chop added is gone
   and after the idea is written the studio's clip grid is rebuilt for those tracks: scene 1–4 = pattern A–D where the track
   plays, nothing else (clips pointing at what the old idea had are gone).
   Not touched, on purpose: locked tracks (the lock is how you keep something), the loops and Orbit (v461 already turns off
   loops cut from a song), the master, the sounds in the library, your presets.
   Thought through before building:
   - the idea screen's own undo and its memories keep all of this with the idea (197 snapI / loadI: cl), so going back to the
     idea before brings its chop, effects, mutes and clips back.
   - the native engine reads the same project (pats, roll, chop, se, len, tfx, trk, clips), nothing new to port.
   - "new chords", "new groove" and "new sounds" do not clean: they change one part of the idea that is there.
   ================= */
(()=>{
  const act=window.__duoActs;if(!act||typeof act.idea!=='function')return;
  const locked=id=>!!(S.lock&&S.lock[id]),cp=o=>o==null?o:JSON.parse(JSON.stringify(o)),log=e=>{globalThis.__el&&globalThis.__el(e)};
  const KEYS=['nfx','chp','chop','chopHold','chopEnv','se','ck','eu','len','trk','tfx','mot','motL','mute','solo','solos','clips'];
  function clean(){
    const PN=(S.pats||[]).length;
    TRACKS.forEach((t,i)=>{const id=t.id;if(locked(id))return;
      for(let p=0;p<PN;p++){try{if(S.pats[p]&&S.pats[p][i])cellsClear(S.pats[p][i]);if(t.mel&&S.roll&&S.roll[p])S.roll[p][id]=[]}catch(e){log(e)}}
      if(!t.mel){['chop','chopHold','chopEnv','se','ck'].forEach(k=>{if(S[k]&&typeof S[k]==='object')delete S[k][id]});
        if(S.eu&&typeof S.eu==='object')delete S.eu[id];
        /* an extra drum track: its own model (a Tom is a tom, 156) and its default knobs */
        if(t.x){if(t.dm)S.dk[id]=t.dm;else if(S.dk)delete S.dk[id];if(typeof DEF_P!=='undefined'&&DEF_P[id])S.params[id]=cp(DEF_P[id])}
        else if(S.dk&&/^smp:/.test(String(S.dk[id]||'')))delete S.dk[id]}
      if(S.len&&typeof S.len==='object')delete S.len[id];
      if(S.nfx&&typeof S.nfx==='object')delete S.nfx[id];   /* (v491) the track's note tools (256zt) start off again */
      try{const F=S.tfx&&S.tfx[id];if(F){for(const k in TFX0)F[k]=TFX0[k];if(Array.isArray(F.rack)&&F.rack.length){F.rack.length=0;if(window.__rk)__rk.changed(null,true,'c:'+id)}}}catch(e){log(e)}
      if(Array.isArray(S.mute))S.mute[i]=0;if(Array.isArray(S.solos))S.solos[i]=0});
    S.solo=-1;
    /* (v482) the chop module (256zq) starts empty too, unless it is locked */
    try{if(window.__chp)__chp.clean()}catch(e){log(e)}
    /* recorded knob moves: only the master's and those of locked tracks stay */
    try{const keep=k=>{const q=String(k).split('.');return q[0]==='m'||((q[0]==='p'||q[0]==='f'||q[0]==='s')&&locked(q[1]))};
      if(S.mot&&typeof S.mot==='object')for(const g in S.mot){const M=S.mot[g];if(M&&typeof M==='object'&&!Array.isArray(M)){for(const k in M)if(!keep(k))delete M[k]}else if(!keep(g))delete S.mot[g]}
      if(S.motL&&typeof S.motL==='object')for(const k in S.motL)if(!keep(k))delete S.motL[k]}catch(e){log(e)}
    /* the tracks in use: the start's 10 + 4, or as many as a locked track needs */
    try{const c=trkCfg(),need=(L,min)=>{let n=min;L.forEach((i,k)=>{if(locked(TRACKS[i].id))n=Math.max(n,k+1)});return n};c.nd=need(TRK_D,TRK_DEF.nd);c.ns=need(TRK_S,TRK_DEF.ns);
      /* a track that is no longer in use comes back clean when it is added again (as when it is taken away by hand, 156 trkClear) */
      TRK_D.slice(c.nd).concat(TRK_S.slice(c.ns)).forEach(i=>{if(!locked(TRACKS[i].id))try{trkClear(i)}catch(e){log(e)}});
      if(typeof trkFix==='function')trkFix();if(typeof trkLayout==='function')trkLayout()}catch(e){log(e)}
    try{if(typeof renderLens==='function')renderLens()}catch(e){log(e)}}
  /* the clip grid for the tracks that were cleaned: scene 1–4 = pattern A–D where there is something, the rest empty */
  function clips(){try{if(typeof clp!=='function')return;const C=clp();C.sc.forEach((s,r)=>{TRACKS.forEach((t,i)=>{if(locked(t.id))return;s.c[i]=r<4&&clHas(r,i)?r:-1})});
      if(window.__clipsFollowReset)__clipsFollowReset();if(window.clPaint)clPaint(true)}catch(e){log(e)}}
  {const f=act.idea;act.idea=function(){try{clean()}catch(e){log(e)}const m=f.apply(this,arguments);
    try{if(typeof applyAll==='function')applyAll()}catch(e){log(e)}clips();setTimeout(()=>{clips();try{save()}catch(e){log(e)}},0);   /* again after the drums are copied to B–D (the caller does that) */
    return m}}
  /* with the idea in the idea screen's undo and memories (197) */
  const snap=()=>{const o={};KEYS.forEach(k=>{o[k]=cp(S[k])});o.dkx={};o.px={};TRACKS.forEach(t=>{if(t.x){o.dkx[t.id]=S.dk?S.dk[t.id]??null:null;o.px[t.id]=cp(S.params[t.id])}});return o};
  const load=o=>{try{if(!o)return;KEYS.forEach(k=>{if(k in o)S[k]=cp(o[k])});
      if(o.dkx)for(const id in o.dkx){if(o.dkx[id]==null)delete S.dk[id];else S.dk[id]=o.dkx[id]}if(o.px)for(const id in o.px)if(o.px[id])S.params[id]=cp(o.px[id]);
      try{if(typeof trkFix==='function')trkFix();if(typeof trkLayout==='function')trkLayout()}catch(e){log(e)}
      try{if(window.__rk)__rk.rebuild()}catch(e){log(e)}try{if(typeof renderLens==='function')renderLens()}catch(e){log(e)}
      try{if(window.__clipsFollowReset)__clipsFollowReset();if(window.clPaint)clPaint(true)}catch(e){log(e)}}catch(e){log(e)}};
  window.__ideaClean={clean,clips,snap,load};
})();
