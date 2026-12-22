/* ================= (v533) every sound ready before it plays =================
   Victory: "när den tänker igenom ljud så kommer den gula rutan fram och sen börjar den spela, men ibland så har den inte hunnit
   hämta rätt ljud så den byter efter någon sekund".
   Why it changed: the Starter's rendered instruments (rhodes, flygel, gitarr … web 159) are rendered note by note in the
   background. A note not rendered yet plays the nearest rendered one pitched to it, or the plain keys sound (web 165), and the C++
   engine plays the nearest within seven semitones or nothing (Core stx.cpp insNote) – until the real notes arrive a moment
   later. Also the effects that belong to the synth a channel now plays (256zzd) came on at its next twice-a-second check.
   window.__soundsReady({ms, prog}) → Promise<{done,total}>:
   - first the Starter's notes are written into the tracks at once (181 stxWriteNow), so the tracks' sounds and notes are the new ones;
   - every note the tracks will play with a rendered instrument (S.inst 'enkel' with an INS sound in S.enk; the four bars of
     S.roll, + the track's tune, as enkelVoice and the C++ engine compute it) – and on the web the stack under the chords;
   - with native audio on: they are sent to the engine as "ins:<name>:<note>" (234c __natIns) and waited for; otherwise they are
     rendered for the page's own context (insWant, 163's worker) and waited for in INS_C;
   - the effects of every channel's synth are put in place now (__fxPre.sync).
   It waits at most ms (then plays anyway: never stuck). prog(done,total) for the deep box.
   Connections (checked): reads only; renders the same buffers playing would ask for anyway (same keys), so nothing is played or
   saved differently. Projects, undo, the native engine's own logic: unchanged. Used by deep (256zr) before it lets the idea play. ================= */
(()=>{const log=e=>{globalThis.__el&&globalThis.__el(e)},wait=ms=>new Promise(r=>setTimeout(r,ms));
  function needs(){const out=new Map();if(typeof INS==='undefined')return [];
    try{window.stxWriteNow&&stxWriteNow()}catch(e){log(e)}
    TRACKS.forEach(t=>{if(!t||!t.mel)return;const id=t.id;if(S.inst[id]!=='enkel'||!S.enk)return;const e=String(S.enk[id]||''),nm=e.startsWith('s:')?e.slice(2):e;if(!INS[nm])return;
      const tune=+(S.params[id]&&S.params[id].tune)||0;
      for(let b=0;b<4;b++){const r=S.roll&&S.roll[b]&&S.roll[b][id];(Array.isArray(r)?r:[]).forEach(o=>{const n=Math.round(+o.n+tune);if(n>=0&&n<128)out.set(nm+':'+n+':0',{nm,n,tw:0,id})})}});
    /* the stack under the chords (the page plays it; the C++ engine does not have stacks yet) */
    try{const P=typeof stx==='function'?stx():null,L=P&&P.on&&P.ls&&P.ls.ack,st=L&&L.st;if(st&&INS[st.snd]){const id=STX_LTRK.ack,tw=st.tw||0;
      for(let b=0;b<4;b++){const r=S.roll&&S.roll[b]&&S.roll[b][id];(Array.isArray(r)?r:[]).forEach(o=>{const n=Math.round(+o.n+12*(st.oct||0));if(n>=0&&n<128)out.set(st.snd+':'+n+':'+tw,{nm:st.snd,n,tw,web:1})})}}}catch(e){log(e)}
    return [...out.values()]}
  async function ready(o){o=o||{};const ms=o.ms||9000,prog=o.prog||(()=>{}),t0=performance.now();
    try{window.__fxPre&&__fxPre.sync()}catch(e){log(e)}
    let list=[];try{list=needs()}catch(e){log(e)}
    const nat=window.__natIns&&__natIns.on();let left,total;
    if(nat){const ids=[...new Set(list.filter(x=>!x.web).map(x=>'ins:'+x.nm+':'+x.n))];total=ids.length;__natIns.want(ids);
      left=()=>ids.filter(x=>!__natIns.have(x)).length;
      while(left()>0&&performance.now()-t0<ms){prog(total-left(),total);__natIns.pump();await wait(60)}}
    else if(typeof ctx!=='undefined'&&ctx&&typeof insWant==='function'&&typeof insKey==='function'){const ks=list.map(x=>({x,k:insKey(x.nm,x.n,x.tw,ctx.sampleRate)}));total=ks.length;
      ks.forEach(({x})=>{try{insWant(ctx,x.nm,x.n,x.tw)}catch(e){log(e)}});
      left=()=>ks.filter(q=>!INS_C.has(q.k)).length;
      while(left()>0&&performance.now()-t0<ms){prog(total-left(),total);await wait(50)}}
    else{total=0;left=()=>0}
    const l=left();prog(total-l,total);try{window.__fxPre&&__fxPre.sync()}catch(e){log(e)}
    return {done:total-l,total,ms:Math.round(performance.now()-t0),nat:!!nat}}
  window.__soundsReady=ready;window.__soundsNeed=needs;
})();
