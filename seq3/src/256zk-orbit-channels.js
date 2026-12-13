/* ================= (v468) Orbit's eight sounds get their own channels in the mixer, and Orbit gets fx =================
   One strip per Orbit sound ("orbit" group, after the loops, before the buses), shown while Orbit plays something (a ring with a
   hit) or a sound has effects:
   - fader = S.orb.ch[c].v (0–2, 1 = 0 dB), pan = S.orb.ch[c].p, M = S.orb.ch[c].m, S = solo S.solos[60 + c] (a sound's solo
     keeps Orbit open and silences the tracks, the loops and the other sounds, as a loop channel's solo)
   - fx: insert effects per sound (213 target 'o:c', saved in S.tfx['@or<c+1>'].rack) through the mixer's fx slots (256n);
     Orbit's bus has its own rack ('b:or', S.tfx['@or'].rack, after Orbit's low cut, level and mute): the fx slots on the
     orbit bus strip and the FX button on the Orbit card open it
   - the meter shows the sound after its level, pan and mute (web: an analyser on 233b OB.ch[c].gate; in the app the engine's
     Orbit channel peaks, extra meters 88 + 2c)
   Thought through:
   - audio: 233b OB.ch[c] sits between each sound's voices and Orbit's sum (OB.inp), so the low cut, level, mute, the orbit bus,
     its pump and export work as before; a sound without level, pan, mute, solo or effects sounds exactly as before (both
     engines; orbtest checks the native one bit for bit). Pads, note repeat, MIDI and fills all go through the sound's channel.
   - native engine (seq3.cpp renderOrbit, Dunk::renderTrackCh, racks kOrbSlotRack + c and kOrbRack, _orbOn from the page):
     the same chain, tested in orbtest. Recorded in seq3/NATIVE.md.
   - saved projects: old projects have no S.orb.ch / '@or' racks and get the defaults (0 dB, centre, on, no fx); everything is in
     S.orb, S.tfx and S.solos, which are already saved, undone and loaded with the project.
   - layouts: no strips while Orbit is empty, so a project without Orbit looks as before; the mixer row scrolls when wider.
   - the assistant can put effects on 'orbit' and 'orbit1'..'orbit8' (256zb). ================= */
(()=>{if(typeof mxEl==='undefined'||!mxEl||!window.__orbx)return;const X=window.__orbx;
  {const st=document.createElement('style');st.textContent='.dk-top .dk-fx.on{background:#E9C54A;color:#17181A;box-shadow:none}';document.head.appendChild(st)}
  const col=c=>(X.OCOL&&X.OCOL[c])||'#E9C54A';
  const chOf=c=>X.ost().ch[c];
  const after=()=>{X.apply();save()};
  const hasFx=c=>{try{return window.__rk&&__rk.arrOf('o:'+c).length>0}catch(e){return false}};
  const openCard=c=>{X.select(c);const card=document.querySelector('.card[data-card="dunk"]');if(card&&card.offsetParent)card.scrollIntoView({behavior:'smooth',block:'center'})};
  /* level: the fader is the square root, 0.707 = 0 dB (as the tracks), top +6 dB */
  const toU=v=>Math.sqrt(Math.max(0,v)/2),fromU=u=>+(2*u*u).toFixed(4);
  function mk(){if(mxEl.querySelector('.ms.orch'))return;const before=mxEl.querySelector('.ms-sep:not(.sx-sep):not(.lp-sep):not(.or-sep),.ms.bus,.ms.master');if(!before)return;
    const sep=document.createElement('div');sep.className='ms-sep or-sep';sep.innerHTML='<span>orbit</span>';mxEl.insertBefore(sep,before);
    for(let c=0;c<8;c++){const el=document.createElement('div');el.className='ms orch';el.dataset.oc=c;el.style.setProperty('--tc',col(c));
      el.innerHTML=`<div class="nm"><i>o${c+1}</i><span data-noi18n></span></div><div class="mks"></div><div class="pn" title="Pan"><b></b></div><div class="fd"><div class="tr"><div class="fl"></div><div class="cap0"></div></div><div class="mt"><i></i></div></div><div class="db"></div><div class="bt"><button class="m" aria-label="Mute Orbit sound ${c+1}">M</button><button class="s" aria-label="Solo Orbit sound ${c+1}">S</button></div><div class="mlab" data-noi18n></div>`;
      {const ks=el.querySelector('.mks');for(let j=0;j<4;j++){const w=document.createElement('div');w.className='mk';w.style.visibility='hidden';w.innerHTML='<span class="mk-k"><i></i></span><em>-</em><b>-</b>';ks.appendChild(w)}}
      el.querySelector('.nm').onclick=()=>openCard(c);
      mxDrag(el.querySelector('.fd'),()=>toU(chOf(c).v),u=>{chOf(c).v=fromU(u);X.apply()},'y',toU(1));
      mxDrag(el.querySelector('.pn'),()=>(chOf(c).p+1)/2,v=>{let p=v*2-1;if(Math.abs(p)<.04)p=0;chOf(c).p=+p.toFixed(3);X.apply()},'x',.5);
      el.querySelector('.m').onclick=()=>{try{pushHist()}catch(e){globalThis.__el&&globalThis.__el(e)}const C=chOf(c);C.m=C.m?0:1;after()};
      el.querySelector('.s').onclick=()=>{try{pushHist()}catch(e){globalThis.__el&&globalThis.__el(e)}soloTog(X.OCS+c);applyAll();if(typeof renderSel==='function')renderSel();try{applyBuses()}catch(e){globalThis.__el&&globalThis.__el(e)}after()};
      el._x={tr:el.querySelector('.tr'),pn:el.querySelector('.pn'),mt:el.querySelector('.mt i'),db:el.querySelector('.db'),m:el.querySelector('.m'),s:el.querySelector('.s'),nm:el.querySelector('.nm span'),dot:el.querySelector('.nm i'),lab:el.querySelector('.mlab'),key:'',pk:0};
      mxEl.insertBefore(el,before)}}
  {const _b=buildMixer;buildMixer=function(){_b.apply(this,arguments);mk()}}mk();
  /* the pad lights (233b) also light the strip's number, as the tracks' */
  (function loop(){requestAnimationFrame(loop);const card=mxEl.closest('.card');if(!card||!card.offsetParent)return;
    const act=X.active();let any=false;
    mxEl.querySelectorAll('.ms.orch').forEach(el=>{const c=+el.dataset.oc,x=el._x;if(!x)return;const show=act||hasFx(c);el.style.display=show?'':'none';if(!show)return;any=true;
      const C=chOf(c),so=soloOn(X.OCS+c),on=X.chOn(c)&&!window.__orbClosed()&&busOn('or'),nm=X.name(c).toLowerCase(),key=C.v+'|'+C.p+'|'+so+'|'+on+'|'+C.m+'|'+nm;
      if(key!==x.key){x.key=key;x.tr.style.setProperty('--fv',toU(C.v).toFixed(4));x.db.textContent=toDb(C.v);x.pn.style.setProperty('--pv',((C.p+1)/2).toFixed(3));x.pn.title='Pan '+(Math.abs(C.p)<.01?'C':(C.p<0?'L':'R')+Math.round(Math.abs(C.p)*100));
        x.m.classList.toggle('on',!!C.m);x.s.classList.toggle('on',so);el.classList.toggle('muted',!on);x.nm.textContent=nm;x.lab.textContent=nm;el.title='Orbit · '+nm}
      let q=0;const an=X.an(c);if(an){if(!x.buf||x.buf.length!==an.fftSize)x.buf=new Float32Array(an.fftSize);an.getFloatTimeDomainData(x.buf);for(let i=0;i<x.buf.length;i+=2){const a=Math.abs(x.buf[i]);if(a>q)q=a}}
      x.pk=Math.max(q,x.pk*.9);x.mt.style.setProperty('--lv',lvOf(x.pk).toFixed(3));x.mt.classList.toggle('hot',x.pk>.89);
      const pad=document.querySelectorAll('.card.dunk .dk-pad')[c];x.dot.classList.toggle('hit',!!(pad&&pad.classList.contains('lit')))});
    const sep=mxEl.querySelector('.ms-sep.or-sep');if(sep)sep.style.display=any?'':'none'})();
  /* the Orbit card: an FX button beside IMPORT opens Orbit's bus rack (the mixer's fx slots open each sound's) */
  (function fxBtn(){const card=document.querySelector('.card[data-card="dunk"]');if(!card){return}
    const put=()=>{const imp=card.querySelector('.dk-imp');if(!imp||card.querySelector('.dk-fx'))return;const b=document.createElement('button');b.className='dk-fx';b.title='Effects on Orbit · each sound has its own in the mixer';
      b.onclick=ev=>{ev.stopPropagation();const r=window.__rk;if(!r)return;try{initAudio()}catch(e){globalThis.__el&&globalThis.__el(e)}r.openWin(false,null,'b:or')};imp.before(b);paint()};
    const paint=()=>{const b=card.querySelector('.dk-fx');if(!b)return;let n=0;try{n=window.__rk?__rk.arrOf('b:or').length:0}catch(e){}const t=n?'FX '+n:'FX';if(b.textContent!==t)b.textContent=t;b.classList.toggle('on',n>0)};
    put();new MutationObserver(put).observe(card,{childList:true,subtree:true});setInterval(paint,500)})();
  window.__orbch={mk}})();
