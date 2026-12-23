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
   Not touched, on purpose: locked tracks (the lock is how you keep something), the loops you put in a slot yourself (v461
   already turns off loops cut from a song) with their own effects, the sounds in the library, your presets, the master volume
   and the swing (the swing has its own pill beside the tempo, like the tempo lock).
   (v544) Victory: "om jag har lagt någon fx på master, eller har lagt några % random i glitch så stannar allt de kvar om jag
   genererar nya idéer med deep, har sagt flera gånger förut att det inte får vara så". v481 left the master and glitch out on
   purpose – wrong. Now a new idea (fast, deep, the idea screen, the top row's deep button: all go through act.idea) also puts
   back, before it is made (fxClean):
   - the master: its fx rack emptied, the mastering chain (eq, glue, width, loud, the multiband, the master EQ's bands – every
     MST_DEF key) and the classic master knobs (filter, echo, space, drive, pump) back to a new project's (S_DEF); the master fx
     modulation (S.mods.mfx, 256d) emptied; the master's recorded knob moves removed (they were kept before)
   - the send effects (S.fx: echo feedback and time, space size, tape, crush) as a new project has them
   - the buses: drums, synth and Orbit back to their start (level, mute, solo, filter, drive, glue, pump); the loops' bus stays
     with the loops
   - glitch: slump 0 %, the chosen values per effect gone, the written glitch blocks in all four patterns gone (which effects
     slump may use – the dots – stay: a choice, and silent at 0 %)
   - Orbit's fx (its bus and its eight channels) and its motion: a new idea gives Orbit a new pattern (233b orbIdea)
   - links, XY pads, macros, motion and drum maps of everything that is not a locked track (those of a locked track stay with it)
   The idea then sets what it sets as before (pro mix 210: pump, glue, width, eq, the drum and synth buses; butter; the idea's
   chains and links 256zm / 256zzk; drops 256zzl), so a new idea sounds as the idea, never as the last idea plus what was left.
   Thought through: the idea screen's undo and memories (197 snapI / loadI through snap / load here) now keep all of this, so going
   back to an idea brings its master, glitch and links back; the native engine reads the same project (master, master.rack, fx,
   bus, glitch, gfx, links, xy, mac, mo, dmap, mods – all PKEYS) on the next save, and the racks are rebuilt through 213 changed;
   "new chords", "new groove" and "new sounds" still do not clean.
   Thought through before building:
   - the idea screen's own undo and its memories keep all of this with the idea (197 snapI / loadI: cl), so going back to the
     idea before brings its chop, effects, mutes and clips back.
   - the native engine reads the same project (pats, roll, chop, se, len, tfx, trk, clips), nothing new to port.
   - "new chords", "new groove" and "new sounds" do not clean: they change one part of the idea that is there.
   ================= */
(()=>{
  const act=window.__duoActs;if(!act||typeof act.idea!=='function')return;
  const locked=id=>!!(S.lock&&S.lock[id]),cp=o=>o==null?o:JSON.parse(JSON.stringify(o)),log=e=>{globalThis.__el&&globalThis.__el(e)};
  const KEYS=['nfx','chp','chop','chopHold','chopEnv','se','ck','eu','len','trk','tfx','mot','motL','mute','solo','solos','clips',
    'glitch','gfx','fx','links','xy','mac','mo','dmap'];   /* (v544) the idea's glitch, send effects and modular pieces too */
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
    /* recorded knob moves: only those of locked tracks stay (v544: the master's go too) */
    try{const keep=k=>{const q=String(k).split('.');return (q[0]==='p'||q[0]==='f'||q[0]==='s')&&locked(q[1])};
      if(S.mot&&typeof S.mot==='object')for(const g in S.mot){const M=S.mot[g];if(M&&typeof M==='object'&&!Array.isArray(M)){for(const k in M)if(!keep(k))delete M[k]}else if(!keep(g))delete S.mot[g]}
      if(S.motL&&typeof S.motL==='object')for(const k in S.motL)if(!keep(k))delete S.motL[k]}catch(e){log(e)}
    /* the tracks in use: the start's 10 + 4, or as many as a locked track needs */
    try{const c=trkCfg(),need=(L,min)=>{let n=min;L.forEach((i,k)=>{if(locked(TRACKS[i].id))n=Math.max(n,k+1)});return n};c.nd=need(TRK_D,TRK_DEF.nd);c.ns=need(TRK_S,TRK_DEF.ns);
      /* a track that is no longer in use comes back clean when it is added again (as when it is taken away by hand, 156 trkClear) */
      TRK_D.slice(c.nd).concat(TRK_S.slice(c.ns)).forEach(i=>{if(!locked(TRACKS[i].id))try{trkClear(i)}catch(e){log(e)}});
      if(typeof trkFix==='function')trkFix();if(typeof trkLayout==='function')trkLayout()}catch(e){log(e)}
    try{if(typeof renderLens==='function')renderLens()}catch(e){log(e)}}
  /* (v544) the master, the send effects, the buses, glitch, Orbit's fx and the modular pieces – see the header */
  const tgLocked=tg=>{const m=/^c:(.+)$/.exec(String(tg||''));return !!(m&&locked(m[1]))};
  const emptyRack=tg=>{try{const RK=window.__rk;if(!RK)return;const A=RK.arrOf(tg);if(A&&A.length){A.length=0;RK.changed(null,true,tg)}}catch(e){log(e)}};
  function fxClean(){
    const D=typeof S_DEF!=='undefined'?S_DEF:null;
    /* master */
    try{if(!S.master||typeof S.master!=='object')S.master={};emptyRack('m');
      const M0=D&&D.master?D.master:{filter:0,echo:.38,space:.4,drive:.12,pump:.4};
      ['filter','echo','space','drive','pump'].forEach(k=>{if(M0[k]!=null)S.master[k]=M0[k]});
      if(typeof MST_DEF!=='undefined')for(const k in MST_DEF)delete S.master[k]}catch(e){log(e)}
    try{if(S.mods&&S.mods.mfx&&typeof S.mods.mfx==='object')S.mods.mfx.rows=[]}catch(e){log(e)}
    /* the send effects */
    try{if(D&&D.fx)S.fx=cp(D.fx);if(typeof queueIR==='function')queueIR()}catch(e){log(e)}
    /* buses (the loops' bus stays with the loops) */
    try{if(S.bus&&typeof S.bus==='object'&&typeof BUS_DEF!=='undefined')['dr','sy','or'].forEach(k=>{S.bus[k]={...BUS_DEF}})}catch(e){log(e)}
    /* glitch */
    try{if(!S.glitch||typeof S.glitch!=='object')S.glitch={amt:0,mask:127};S.glitch.amt=0;delete S.glitch.par;S.gfx={};if(window.GXC)GXC.p=null}catch(e){log(e)}
    /* Orbit's fx and motion */
    ['b:or','o:0','o:1','o:2','o:3','o:4','o:5','o:6','o:7'].forEach(emptyRack);
    /* links, XY pads, macros, motion, drum maps – all but a locked track's */
    try{if(Array.isArray(S.links))S.links=S.links.filter(r=>r&&tgLocked(r.tg))}catch(e){log(e)}
    ['xy','mac'].forEach(k=>{try{const O=S[k];if(O&&typeof O==='object')for(const tg in O)if(!tgLocked(tg))delete O[tg]}catch(e){log(e)}});
    ['mo','dmap'].forEach(k=>{try{const O=S[k];if(O&&typeof O==='object')for(const id in O)if(!locked(id))delete O[id]}catch(e){log(e)}});
    try{if(typeof applyMaster==='function')applyMaster()}catch(e){log(e)}try{if(typeof applyMastering==='function')applyMastering()}catch(e){log(e)}
    try{if(typeof applyBuses==='function')applyBuses()}catch(e){log(e)}try{if(typeof gxPaintPads==='function')gxPaintPads();if(typeof gxPaintBig==='function')gxPaintBig()}catch(e){log(e)}
    try{if(typeof masterKnobs!=='undefined')masterKnobs.forEach(k=>k.refresh&&k.refresh())}catch(e){log(e)}try{if(window.busPaint)busPaint()}catch(e){log(e)}
    try{if(window.__rk)__rk.paint()}catch(e){log(e)}}
  /* the clip grid for the tracks that were cleaned: scene 1–4 = pattern A–D where there is something, the rest empty */
  function clips(){try{if(typeof clp!=='function')return;const C=clp();C.sc.forEach((s,r)=>{TRACKS.forEach((t,i)=>{if(locked(t.id))return;s.c[i]=r<4&&clHas(r,i)?r:-1})});
      if(window.__clipsFollowReset)__clipsFollowReset();if(window.clPaint)clPaint(true)}catch(e){log(e)}}
  {const f=act.idea;act.idea=function(){try{clean()}catch(e){log(e)}try{fxClean()}catch(e){log(e)}const m=f.apply(this,arguments);
    try{if(typeof applyAll==='function')applyAll()}catch(e){log(e)}clips();setTimeout(()=>{clips();try{save()}catch(e){log(e)}},0);   /* again after the drums are copied to B–D (the caller does that) */
    return m}}
  /* with the idea in the idea screen's undo and memories (197) */
  const snap=()=>{const o={};KEYS.forEach(k=>{o[k]=cp(S[k])});o.dkx={};o.px={};TRACKS.forEach(t=>{if(t.x){o.dkx[t.id]=S.dk?S.dk[t.id]??null:null;o.px[t.id]=cp(S.params[t.id])}});
    o.mst=cp(S.master);o.mfx=cp(S.mods&&S.mods.mfx||null);return o};   /* (v544) the whole master (its rack too) and its fx modulation */
  const load=o=>{try{if(!o)return;KEYS.forEach(k=>{if(k in o)S[k]=cp(o[k])});
      if(o.dkx)for(const id in o.dkx){if(o.dkx[id]==null)delete S.dk[id];else S.dk[id]=o.dkx[id]}if(o.px)for(const id in o.px)if(o.px[id])S.params[id]=cp(o.px[id]);
      if(o.mst&&typeof o.mst==='object'){const vol=S.master&&S.master.vol;S.master=cp(o.mst);if(vol!=null)S.master.vol=vol}   /* (v544) the listening level stays as it is now */
      if(o.mfx&&typeof o.mfx==='object'){if(!S.mods||typeof S.mods!=='object')S.mods={};S.mods.mfx=cp(o.mfx)}
      try{if(typeof queueIR==='function')queueIR();if(typeof applyMaster==='function')applyMaster();if(typeof applyMastering==='function')applyMastering();if(typeof gxPaintPads==='function')gxPaintPads();if(typeof masterKnobs!=='undefined')masterKnobs.forEach(k=>k.refresh&&k.refresh())}catch(e){log(e)}
      try{if(typeof trkFix==='function')trkFix();if(typeof trkLayout==='function')trkLayout()}catch(e){log(e)}
      try{if(window.__rk)__rk.rebuild()}catch(e){log(e)}try{if(typeof renderLens==='function')renderLens()}catch(e){log(e)}
      try{if(window.__clipsFollowReset)__clipsFollowReset();if(window.clPaint)clPaint(true)}catch(e){log(e)}}catch(e){log(e)}};
  window.__ideaClean={clean,clips,snap,load};
})();
