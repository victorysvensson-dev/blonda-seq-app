/* ================= (v390) the mixer: insert effects up top, glitch at the bottom =================
   - every channel's insert effects sit right under its knobs: in full screen one slot per effect (its name, lit when on) and
     a "+ fx", as many as there is room for; in the small card one button ("fx" / "fx 2"). A tap opens the channel's effects window.
   - at the bottom (where fx was): "glitch": lit = the channel goes through the glitch engine; tap to keep it out (S.gxEx,
     the same switch as in the glitch card; the native engine follows it). The Starter's total strip and the loops bus have it too. */
(()=>{if(typeof mxEl==='undefined'||!mxEl)return;
  const st=document.createElement('style');st.textContent=`
.mixer .ms .fxb{display:none!important}
.mixer .ms .fxz{display:flex;flex-direction:column;min-height:0}
.mixer .ms .fxs{display:flex;flex-direction:column;gap:3px;margin:2px 3px 0}
.mixer .ms .fxs button,.mixer .ms .gxb{font:500 8.5px var(--f-mono)!important;letter-spacing:.03em;height:17px;flex:none;padding:0 2px!important;border:0;border-radius:var(--dk-r2,3px);background:transparent;color:inherit;
  box-shadow:inset 0 0 0 1px var(--dk-line,rgba(255,255,255,.14));opacity:.55;cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
.mixer .ms .fxs button.has{opacity:.9}.mixer .ms .fxs button.on{background:#ECEAE3;color:#111211;box-shadow:none;opacity:1}
.mixer .ms .fxs button.e2{display:none}
.fullhost .mixer .ms .fxs button.e2{display:block}.fullhost .mixer .ms .fxs button.e2.x{display:none}
.mixer .ms .gxb{margin:2px 3px 0}.mixer .ms .gxb.on{opacity:.9;color:var(--tc,#ECEAE3);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--tc,#fff) 55%,transparent)}
.mixer .ms .gxb.off{text-decoration:line-through;opacity:.35}
.mixer .ms .gxb.sp,.mixer .ms .fxs.sp{visibility:hidden;pointer-events:none}
.mixer .ms .mlab{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}`;document.head.appendChild(st);
  const RK=()=>window.__rk;
  const short=e=>{const d=RK()&&RK().DEFS[e.t];return (d?d.n:e.t).toLowerCase()};
  const tgOf=el=>{if(el.dataset.lp!=null)return 'l:'+el.dataset.lp;   /* (v435) a loop's own channel (256zd) */
    if(el.dataset.oc!=null)return 'o:'+el.dataset.oc;if(el.matches('.chch'))return 'b:ch';   /* (v482) the chop module's strip (256zq) */
    if(el.matches('.bus')&&el.dataset.b==='or')return 'b:or';if(el.matches('.bus')&&el.dataset.b==='lp')return 'b:lp';   /* (v468) Orbit's sounds (256zk), the orbit and loops buses */
    const i=el.dataset.ti==null?NaN:+el.dataset.ti;return Number.isFinite(i)&&TRACKS[i]?'c:'+TRACKS[i].id:null};
  const gxIdOf=el=>{if(el.dataset.ti!=null&&TRACKS[+el.dataset.ti])return TRACKS[+el.dataset.ti].id;if(el.matches('.sx-all'))return '@stx';if(el.matches('.bus')&&el.dataset.b==='lp')return '@lp';return null};
  function ensure(el){
    const tg=tgOf(el),before=el.querySelector(':scope>.fd');if(!before)return;
    if(!el.querySelector(':scope>.fxz')){const z=document.createElement('div');z.className='fxz';const s=document.createElement('div');s.className='fxs'+(tg?'':' sp');
      for(let k=0;k<4;k++){const b=document.createElement('button');b.className=k?'e2':'';b.textContent='fx';
        if(tg){b.title='Insert effects';b.onclick=ev=>{ev.stopPropagation();const r=RK();if(!r)return;const e=r.arrOf(tg)[k];r.openWin(false,e?e.id:null,tg)}}else{b.tabIndex=-1;b.setAttribute('aria-hidden','true')}s.appendChild(b)}
      z.appendChild(s);el.insertBefore(z,before)}
    if(!el.querySelector(':scope>.gxb')){const id=gxIdOf(el),b=document.createElement(id?'button':'span');b.className='gxb'+(id?'':' sp');b.textContent='glitch';
      if(id)b.onclick=ev=>{ev.stopPropagation();const E=gxEx();if(E[id])delete E[id];else E[id]=1;try{initAudio();gxrApply()}catch(_){globalThis.__el&&globalThis.__el(_)}save();paint();window.gxrPaint&&window.gxrPaint()};
      el.insertBefore(b,el.querySelector(':scope>.mlab')||null)}}
  function paint(){const r=RK(),E=gxEx();
    mxEl.querySelectorAll(':scope>.ms').forEach(el=>{ensure(el);const tg=tgOf(el);
      const g=el.querySelector(':scope>.gxb:not(.sp)');if(g){const id=gxIdOf(el),out=!!E[id];g.classList.toggle('on',!out);g.classList.toggle('off',out);g.title=out?'Kept out of glitch · tap to let it through':'Goes through glitch · tap to keep it out'}
      if(!tg||!r)return;const A2=r.arrOf(tg),full=!!el.closest('.fullhost');
      el.querySelectorAll(':scope>.fxz>.fxs>button').forEach((b,k)=>{let txt,has,on;if(k===0&&!full){txt=A2.length?'fx '+A2.length:'fx';has=A2.length>0;on=A2.some(x=>x.on)}else{const e=A2[k];txt=e?short(e):(k===A2.length?'+ fx':'fx');has=!!e;on=!!(e&&e.on)}
        if(b.textContent!==txt)b.textContent=txt;b.classList.toggle('has',has);b.classList.toggle('on',on);b.classList.toggle('x',k>0&&k>A2.length)})})}
  setInterval(paint,400);paint();window.__mxFxPaint=paint;
  {const _b=buildMixer;buildMixer=function(){const r=_b.apply(this,arguments);try{paint()}catch(e){globalThis.__el&&globalThis.__el(e)}return r}}})();
