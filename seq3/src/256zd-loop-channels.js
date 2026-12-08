/* ================= (v435) the loops get their own channels in the mixer =================
   One strip per filled loop slot ("loops" group, between the Starter and the buses), so each loop can have its own effects:
   - fader = S.loops[k].vol: the very same value as the volume bar on the loops card (they move together)
   - pan = S.loops[k].pan, M = S.loops[k].mute (a mixer mute: the loop keeps running in time, only its sound stops; the loop's
     own on / off button on the card is left as it is), S = solo in S.solos[53 + k] (saved, undone and loaded with the project
     like the other solos; a loop solo silences the tracks and the other loops, and keeps the loops bus open)
   - fx: insert effects per loop (213 target 'l:k', saved in S.tfx['@lp<k+1>'].rack) through the mixer's fx slots (256n);
     the loops bus keeps its own rack ('b:lp') after the sum
   - the meter shows the loop after its pan and mute (web: an analyser on 118 loopCh(k).gate; in the app: the engine's loop
     channel peaks, extra meters 80 + 2k)
   Thought through:
   - audio: 118 loopCh(k) sits between each loop's voices and the loops' sum (loopBus), so the loops rack, the loops bus,
     its pump, glitch keep-out ('@lp', for all loops together) and export work as before; a slot without pan, mute, solo or
     effects sounds exactly as before (both engines).
   - native engine (seq3.cpp renderLoops, racks kLoopSlotRack + k, LoopSlot.pan / .mute, solos 53–56): the same chain;
     tested in lptest (rack on one loop, pan, mute, solo). Recorded in seq3/NATIVE.md.
   - saved projects: old projects have no pan / mute / '@lp1..4' racks and get the defaults (centre, on, no fx). Everything is
     in S.loops, S.tfx and S.solos, which are already in PKEYS: undo, save, projects and the native engine follow.
   - layouts: empty slots have no strip, so a project without loops looks as before; the mixer row scrolls when it gets wider
     (iPad portrait, Mac small window), full screen gives the strips knob-space placeholders so the faders line up.
   - the assistant can put effects on 'loop1'..'loop4' (256zb). */
(()=>{if(typeof mxEl==='undefined'||!mxEl)return;
  const HEX=['#6BE28C','#5FD3B8','#8FD86A','#4FC4A0'];
  const nameOf=k=>{const L=S.loops[k],sm=L&&L.sid&&SMP.get(L.sid);if(!sm)return 'loop '+(k+1);const n=String(sm.name||'').replace(/\.[a-z0-9]{2,4}$/i,'').trim();return n||'loop '+(k+1)};
  const lpSolo=k=>soloOn(53+k);
  const after=()=>{try{initAudio();loopChApply();applyBuses()}catch(e){globalThis.__el&&globalThis.__el(e)}if(typeof renderLoops==='function')renderLoops();save()};
  const openCard=()=>{const c=document.querySelector('#panes .card[data-card="loops"],.card[data-card="loops"]');if(c&&c.offsetParent)c.scrollIntoView({behavior:'smooth',block:'center'})};
  function mk(){if(mxEl.querySelector('.ms.lpch'))return;const before=mxEl.querySelector('.ms-sep:not(.sx-sep),.ms.bus,.ms.master');if(!before)return;
    const sep=document.createElement('div');sep.className='ms-sep lp-sep';sep.innerHTML='<span>loops</span>';mxEl.insertBefore(sep,before);
    for(let k=0;k<4;k++){const el=document.createElement('div');el.className='ms lpch';el.dataset.lp=k;el.style.setProperty('--tc',HEX[k]);
      el.innerHTML=`<div class="nm"><i>L${k+1}</i><span></span></div><div class="mks"></div><div class="pn" title="Pan"><b></b></div><div class="fd"><div class="tr"><div class="fl"></div><div class="cap0"></div></div><div class="mt"><i></i></div></div><div class="db"></div><div class="bt"><button class="m" aria-label="Mute loop ${k+1}">M</button><button class="s" aria-label="Solo loop ${k+1}">S</button></div><div class="mlab"></div>`;
      {const ks=el.querySelector('.mks');for(let j=0;j<4;j++){const w=document.createElement('div');w.className='mk';w.style.visibility='hidden';w.innerHTML='<span class="mk-k"><i></i></span><em>-</em><b>-</b>';ks.appendChild(w)}}
      el.querySelector('.nm').onclick=openCard;
      mxDrag(el.querySelector('.fd'),()=>S.loops[k].vol??.8,v=>{S.loops[k].vol=+v.toFixed(4);loopVolLive(k);if(typeof renderLoops==='function')renderLoops()},'y',.8);
      mxDrag(el.querySelector('.pn'),()=>((+S.loops[k].pan||0)+1)/2,v=>{let p=v*2-1;if(Math.abs(p)<.04)p=0;S.loops[k].pan=+p.toFixed(3);loopChApply()},'x',.5);
      el.querySelector('.m').onclick=()=>{const L=S.loops[k];L.mute=L.mute?0:1;after()};
      el.querySelector('.s').onclick=()=>{soloTog(53+k);applyAll();if(typeof renderSel==='function')renderSel();after()};
      el._x={tr:el.querySelector('.tr'),pn:el.querySelector('.pn'),mt:el.querySelector('.mt i'),db:el.querySelector('.db'),m:el.querySelector('.m'),s:el.querySelector('.s'),nm:el.querySelector('.nm span'),lab:el.querySelector('.mlab'),key:'',pk:0};
      mxEl.insertBefore(el,before)}}
  {const _b=buildMixer;buildMixer=function(){_b.apply(this,arguments);mk()}}mk();
  /* the meter: the slot's analyser (made with its channel); in the app the engine's loop channel stands in for it (234c, tap 'l<k>') */
  const anOf=k=>{if(!ctx)return null;const c=loopCh(k);if(!c.an.__tap)c.an.__tap='l'+k;return c.an};
  (function loop(){requestAnimationFrame(loop);const card=mxEl.closest('.card');if(!card||!card.offsetParent)return;let any=false;
    mxEl.querySelectorAll('.ms.lpch').forEach(el=>{const k=+el.dataset.lp,L=S.loops&&S.loops[k],X=el._x;if(!X||!L)return;const sm=L.sid&&SMP.get(L.sid);
      el.style.display=sm?'':'none';if(!sm)return;any=true;
      const v=L.vol??.8,p=+L.pan||0,so=lpSolo(k),on=loopChOn(k)&&!!L.on&&busOn('lp'),nm=nameOf(k),key=v+'|'+p+'|'+so+'|'+on+'|'+!!L.mute+'|'+nm;
      if(key!==X.key){X.key=key;X.tr.style.setProperty('--fv',v.toFixed(4));X.db.textContent=toDb(v/.8);X.pn.style.setProperty('--pv',((p+1)/2).toFixed(3));X.pn.title='Pan '+(Math.abs(p)<.01?'C':(p<0?'L':'R')+Math.round(Math.abs(p)*100));
        X.m.classList.toggle('on',!!L.mute);X.s.classList.toggle('on',so);el.classList.toggle('muted',!on);X.nm.textContent=nm.toLowerCase();X.lab.textContent=nm.toLowerCase();el.title='Loop '+(k+1)+' · '+nm}
      let q=0;const an=anOf(k);if(an){if(!X.buf||X.buf.length!==an.fftSize)X.buf=new Float32Array(an.fftSize);an.getFloatTimeDomainData(X.buf);for(let i=0;i<X.buf.length;i+=2){const a=Math.abs(X.buf[i]);if(a>q)q=a}}
      X.pk=Math.max(q,X.pk*.9);X.mt.style.setProperty('--lv',lvOf(X.pk).toFixed(3));X.mt.classList.toggle('hot',X.pk>.89)});
    const sep=mxEl.querySelector('.ms-sep.lp-sep');if(sep)sep.style.display=any?'':'none'})();
  window.__lpch={nameOf,mk,ch:k=>lpCh[k]}})();
