/* ================= (v377) NEW IDEAS CHANGE THEIR SOUNDS MORE: every idea (and "new sounds") picks the layers' sounds from a
   wider choice and never the same top sound as in the last three ideas. The top line plays one of the big synths' lead
   presets (SH-101, Moog, Bris) in about a third of the ideas, otherwise one of the Starter's own top sounds; the chords, the
   sub and the air change their sound more often than before, within the same kind of sound (keys stay keys, a bass stays a bass).
   A locked or muted synth track keeps its sound, and an engine never plays two layers at once. ================= */
(()=>{
  const act=window.__duoActs,B=window.__duoBig;if(!act||typeof act.idea!=='function'||!B)return;
  const {BIG,BIG_LV,ROLE_TRK,octOf,engLoad,engRefresh}=B;
  const R=Math.random,pk=a=>a[Math.floor(R()*a.length)];
  const POOL={
    klo:['dx-klocka','dx-mallet','marimba','kalimba','vibrafon','gitarr','rhodes','glas','klocka','plock','mallet','flygel','röst','sinus'],
    ack:['dx-piano','rhodes','flygel','gitarr','juno','keys','stack','mjuk','plock','vibrafon','korn','moln'],
    sub:['sinus','kort','808','moog','fingerbas','dx-bas'],
    luft:['mjuk','moln','kör','korn','juno']};
  const CHANGE={ack:.6,sub:.5,luft:.55};
  const recent={klo:[],ack:[],sub:[],luft:[]},remember=(l,s)=>{const r=recent[l];r.push(s);if(r.length>3)r.shift()};
  const trkFree=l=>{const id=ROLE_TRK[l],i=TRACKS.findIndex(t=>t.id===id);return i>=0&&!(S.lock&&S.lock[id])&&!S.mute[i]};
  /* after "new idea" and "new sounds" have made their choice (whatever path made it: a style, the dice, a fatter idea) */
  function vary(P){try{const L=P&&P.ls;if(!L||!P.lay)return;
      const used=new Set(['ack','klo','sub','luft'].filter(l=>P.lay[l]&&String(L[l]&&L[l].snd).startsWith('e:')).map(l=>L[l].snd.slice(2)));
      /* the top line */
      if(P.lay.klo&&L.klo&&trkFree('klo')){const cur=String(L.klo.snd||'');
        if(cur.startsWith('e:'))used.delete(cur.slice(2));
        const engs=Object.keys(BIG.klo).filter(e=>BIG.klo[e]&&!used.has(e));
        if(engs.length&&R()<.33){const e=pk(engs),pn=pk(BIG.klo[e]);L.klo.snd='e:'+e;L.klo.ch='lead';S.inst.lead=e;L.klo.lv=BIG_LV[e]||.7;L.klo.oct=octOf(e,'klo',pn);engLoad(e,pn);used.add(e);remember('klo','e:'+e+':'+pn)}
        else{const opts=POOL.klo.filter(s=>!recent.klo.includes(s)&&s!==L.ack.snd);const s=pk(opts.length?opts:POOL.klo);
          L.klo.snd=s;delete L.klo.ch;if(S.inst.lead!=='enkel'&&S.inst.lead!=='smp')S.inst.lead='enkel';L.klo.oct=0;L.klo.lv=+(.66+R()*.14).toFixed(2);remember('klo',s)}}
      /* the chords, the sub and the air: their own sounds change more often (a big synth chosen by the style stays) */
      ['ack','sub','luft'].forEach(l=>{const c=L[l];if(!P.lay[l]||!c||!trkFree(l))return;const sn=String(c.snd||'');if(sn.startsWith('e:'))return;
        if(R()>=CHANGE[l]&&!recent[l].includes(sn)){remember(l,sn);return}
        const opts=POOL[l].filter(s=>s!==sn&&!recent[l].includes(s)&&(l!=='ack'||s!==L.klo.snd));if(!opts.length)return;const s=pk(opts);c.snd=s;remember(l,s)});
      /* the chords and the top line never on the same sound, and a doubling never doubles with the same sound */
      if(P.lay.klo&&P.lay.ack&&L.klo&&L.ack&&L.klo.snd===L.ack.snd&&!String(L.klo.snd).startsWith('e:')){const o=POOL.klo.filter(s=>s!==L.ack.snd&&!recent.klo.includes(s));if(o.length)L.klo.snd=pk(o)}
      ['klo','ack'].forEach(l=>{const c=L[l];if(c&&c.st&&c.st.snd===c.snd){const o=['korn','dx-klocka','vibrafon','kalimba','marimba','dx-mallet','rhodes'].filter(s=>s!==c.snd);c.st.snd=pk(o)}});
      for(const l in L)if(L[l])L[l].tw=Math.floor(R()*1e6);
      engRefresh()}catch(e){globalThis.__el&&globalThis.__el(e)}}
  ['idea','snd'].forEach(k=>{const f=act[k];if(typeof f!=='function')return;act[k]=function(){const m=f.apply(this,arguments);try{vary(stx())}catch(e){globalThis.__el&&globalThis.__el(e)}return m}});
  window.__ideaVary=vary;
})();
