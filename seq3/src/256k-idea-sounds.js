/* ================= (v377) NEW IDEAS CHANGE THEIR SOUNDS MORE: every idea (and "new sounds") picks the layers' sounds from a
   wider choice and never the same top sound as in the last three ideas. The top line plays one of the big synths' lead
   presets (SH-101, Moog, Bris) in about a third of the ideas, otherwise one of the Starter's own top sounds; the chords, the
   sub and the air change their sound more often than before, within the same kind of sound (keys stay keys, a bass stays a bass).
   A locked or muted synth track keeps its sound, and an engine never plays two layers at once. ================= */
(()=>{
  const act=window.__duoActs,B=window.__duoBig;if(!act||typeof act.idea!=='function'||!B)return;
  const {BIG,BIG_LV,ROLE_TRK,octOf,engLoad,engRefresh}=B;
  const R=Math.random,pk=a=>a[Math.floor(R()*a.length)];
  /* (v475) the sounds follow the style. Each family of styles has its own palette per layer (the Starter's own sounds, and the
     big synths' presets that suit it); the vowel voice "röst" (it slides a → o: "miaow") and the plain sine are no longer
     drawn for the top line, and no whistle or chip lead. A style preset keeps its own sounds more often: its top line changes
     in 4 of 10 ideas, the other layers in 3 of 10 – always to sounds of the style's family, never the last three tops. */
  const FAMILY={techhouse:'club',house:'club',techno:'club',afro:'club',disco:'club',garage:'club',electro:'club',brk:'club',
    vibe:'vibe',hiphop:'vibe',lofi:'vibe',trap:'vibe',drill:'vibe',synthwave:'synth',dnb:'synth',ostgrime:'east'};
  const PAL={
    club:{klo:['glas','dx-mallet','plock','klocka','mallet','marimba'],ack:['juno','stack','keys','dx-piano','rhodes','plock','orgel'],sub:['kort','sinus','moog','dx-bas'],luft:['moln','mjuk','juno'],
      big:{bris:['Glaspluck','Arp-klocka'],mini:['Prog lead'],sh101:['Arp-bubbla']},bigP:.25,strak:['Dark ensemble','Solina','Ensemble'],strakP:.3},
    vibe:{klo:['rhodes','dx-mallet','vibrafon','kalimba','marimba','gitarr','flygel','mallet','glas'],ack:['rhodes','dx-piano','flygel','gitarr','juno','keys','mjuk','korn'],sub:['808','sinus','fingerbas','kort'],luft:['mjuk','moln','korn','kör'],
      big:{bris:['Glaspluck']},bigP:.12,strak:['Ensemble','Dark ensemble','Chamber','Solina'],strakP:.35},
    synth:{klo:['glas','plock','klocka','mallet'],ack:['juno','stack','keys','plock'],sub:['moog','kort','sinus','dx-bas'],luft:['moln','juno','mjuk'],
      big:{sh101:['Lead 101','PWM-sträng'],mini:['Prog lead','Mässing','Svep'],bris:['Solo såg','Fyrkant lead']},bigP:.4,strak:['Solina','Glass strings','Ensemble'],strakP:.35},
    /* (v540) eastern bass (Victory's Suno stems): plucked and gliding tops (oud-like plucks, a Moog flute or lead, a 101), analog keys,
       hollow airs; the sub stays the style's grime bass most of the time */
    east:{klo:['plock','kalimba','gitarr','dx-mallet','glas','klocka'],ack:['plock','juno','stack','keys','gitarr'],sub:['808','sinus','kort'],luft:['moln','kör','mjuk'],
      big:{mini:['Prog lead','Flöjt'],sh101:['Lead 101'],bris:['Glaspluck','Solo såg']},bigP:.45,strak:['Dark ensemble','Chamber'],strakP:.3},
    any:{klo:['dx-mallet','marimba','kalimba','vibrafon','gitarr','rhodes','glas','klocka','plock','mallet','flygel'],ack:['dx-piano','rhodes','flygel','gitarr','juno','keys','stack','mjuk','plock','vibrafon','korn','moln'],sub:['sinus','kort','808','moog','fingerbas','dx-bas'],luft:['mjuk','moln','kör','korn','juno'],
      big:null,bigP:.3,strak:['Ensemble','Solina','Dark ensemble','Glass strings'],strakP:.3}};
  const famOf=()=>PAL[FAMILY[(S.dice&&S.dice.style)||'']||'any'];window.__ideaFam=()=>FAMILY[(S.dice&&S.dice.style)||'']||'any';window.__ideaPal=PAL;   /* (v483) the palettes, for the deep search (256zr) */
  const CHANGE={ack:.6,sub:.5,luft:.55};
  /* (v478) these three lines were lost in v475, so vary() stopped at its first line ever since ("trkFree is not defined" in the
     error log) and no idea got the style's palette or a changed sound */
  const recent={klo:[],ack:[],sub:[],luft:[]},remember=(l,s)=>{const r=recent[l];r.push(s);if(r.length>3)r.shift()};
  const trkFree=l=>{const id=ROLE_TRK[l],i=TRACKS.findIndex(t=>t.id===id);return i>=0&&!(S.lock&&S.lock[id])&&!S.mute[i]};
  /* after "new idea" and "new sounds" have made their choice (whatever path made it: a style, the dice, a fatter idea) */
  function vary(P){try{const L=P&&P.ls;if(!L||!P.lay)return;
      const used=new Set(['ack','klo','sub','luft'].filter(l=>P.lay[l]&&String(L[l]&&L[l].snd).startsWith('e:')).map(l=>L[l].snd.slice(2)));
      /* the top line */
      if(P.lay.klo&&L.klo&&trkFree('klo')){const cur=String(L.klo.snd||'');
        if(cur.startsWith('e:'))used.delete(cur.slice(2));
        const F=famOf(),styled=!!(P.styNm&&S.dice&&typeof S.dice.si==='number'),BK=F.big||BIG.klo;
        /* a Serum (Wave) top chosen for this idea just before (199 waveLayers) stays in 7 of 10 */
        const keepTop=(cur==='e:wave'&&(R()<.7||(window.__soundBank&&__soundBank.octOf((S.wv&&S.wv.lead&&S.wv.lead.rel)||'')!=null)))||   /* (v542) a bank sound always stays */
          (styled&&!cur.startsWith('e:')&&cur!=='röst'&&cur!=='sinus'&&R()>=.4);
        const engs=Object.keys(BK).filter(e=>BK[e]&&BIG.klo[e]&&!used.has(e));
        if(keepTop){remember('klo',cur)}
        else if(engs.length&&R()<F.bigP){const e=pk(engs),pn=pk(BK[e]);L.klo.snd='e:'+e;L.klo.ch='lead';S.inst.lead=e;L.klo.lv=BIG_LV[e]||.7;L.klo.oct=Math.min(0,octOf(e,'klo',pn));engLoad(e,pn,'lead');used.add(e);remember('klo','e:'+e+':'+pn)}
        else{const opts=F.klo.filter(s=>!recent.klo.includes(s)&&s!==L.ack.snd);const s=pk(opts.length?opts:F.klo);
          L.klo.snd=s;delete L.klo.ch;if(S.inst.lead!=='enkel'&&S.inst.lead!=='smp')S.inst.lead='enkel';L.klo.oct=0;L.klo.lv=+(.66+R()*.14).toFixed(2);remember('klo',s)}}
      /* (v479) the air now and then on Stråk (the string ensemble, 105s), with a preset that suits the family */
      if(P.lay.luft&&L.luft&&trkFree('luft')&&!String(L.luft.snd||'').startsWith('e:')&&!used.has('strak')&&typeof STRAK_PRE!=='undefined'){const F=famOf();
        if(R()<(F.strakP||0)){const pn=pk(F.strak);L.luft.snd='e:strak';L.luft.ch=ROLE_TRK.luft;S.inst[ROLE_TRK.luft]='strak';L.luft.lv=BIG_LV.strak||.7;L.luft.oct=octOf('strak','luft',pn);engLoad('strak',pn,ROLE_TRK.luft);used.add('strak');remember('luft','e:strak:'+pn)}}
      /* the chords, the sub and the air: their own sounds change more often (a big synth chosen by the style stays) */
      ['ack','sub','luft'].forEach(l=>{const c=L[l];if(!P.lay[l]||!c||!trkFree(l))return;const sn=String(c.snd||'');if(sn.startsWith('e:'))return;
        const F=famOf(),styled=!!(P.styNm&&S.dice&&typeof S.dice.si==='number');
        if(R()>=(styled?.3:CHANGE[l])&&!recent[l].includes(sn)){remember(l,sn);return}
        const opts=F[l].filter(s=>s!==sn&&!recent[l].includes(s)&&(l!=='ack'||s!==L.klo.snd));if(!opts.length)return;const s=pk(opts);c.snd=s;remember(l,s)});
      /* the chords and the top line never on the same sound, and a doubling never doubles with the same sound */
      if(P.lay.klo&&P.lay.ack&&L.klo&&L.ack&&L.klo.snd===L.ack.snd&&!String(L.klo.snd).startsWith('e:')){const o=famOf().klo.filter(s=>s!==L.ack.snd&&!recent.klo.includes(s));if(o.length)L.klo.snd=pk(o)}
      ['klo','ack'].forEach(l=>{const c=L[l];if(c&&c.st&&c.st.snd===c.snd){const o=['korn','vibrafon','kalimba','marimba','dx-mallet','rhodes'].filter(s=>s!==c.snd);c.st.snd=pk(o)}});
      for(const l in L)if(L[l])L[l].tw=Math.floor(R()*1e6);
      engRefresh()}catch(e){globalThis.__el&&globalThis.__el(e)}}
  ['idea','snd'].forEach(k=>{const f=act[k];if(typeof f!=='function')return;act[k]=function(){const m=f.apply(this,arguments);try{vary(stx())}catch(e){globalThis.__el&&globalThis.__el(e)}return m}});
  window.__ideaVary=vary;
})();
