/* ================= (v449) Modulation you can see on the front panels (Bris, Moog, SH-101) =================
   Victory: an env with a long attack on Bris's filter should be seen moving the filter knob, in pink because the env is pink.
   The synth screen's own knobs already draw their modulation (189: the range as arcs and a live dot); the docked front panels
   (Bris, Moog, SH-101) only got a coloured outline. Now each modulated knob on a panel gets a ring around its face:
   - a thin arc per row in the source's colour from the knob to where the full amount would take it (the range), and
   - a bright arc and a dot in the first row's colour from the knob to where the modulation has it right now, so a slow env
     is seen rising and an LFO swinging, as the sound does.
   The live value follows the track's last note (rsNoteCtx in 189: the page's voice, or the app engine's hit with its real
   length), so the env is drawn for as long as the note is held. Only drawing: nothing here changes the sound, the project or
   undo. The rings follow the panel when the synth screen opens, the engine or track changes or the rows change. iPad and Mac
   alike (pointer-events: none, so the knobs are dragged as before). The web version works the same where it has these panels.
   ========================================================================================================== */
(()=>{
  const css=document.createElement('style');css.textContent=`
.mvo{position:absolute;left:50%;top:50%;width:calc(100% + 18px);height:calc(100% + 18px);transform:translate(-50%,-50%);pointer-events:none;overflow:visible;z-index:3}
.mvo.wvm{left:50%;top:23px;width:50px;height:50px}
.mvo.mvp{width:100%;height:100%}
.mvo.mvp .rg{stroke-width:4;opacity:.55}.mvo.mvp .lv{stroke-width:4.5}
[data-k].mvo-on{box-shadow:none!important}
.mvo path{fill:none;stroke-linecap:round}
.mvo .rg{stroke-width:2;opacity:.45}
.mvo .lv{stroke-width:3.2}
.mvo circle{stroke:#111211;stroke-width:1.2}
`;document.head.appendChild(css);
  const A0=-135,A1=135,R0=47;
  const arc=(r,a0,a1)=>{if(Math.abs(a1-a0)<.6)a1=a0+.6;const lo=Math.min(a0,a1),hi=Math.max(a0,a1),p=a=>[Math.sin(a*Math.PI/180)*r,-Math.cos(a*Math.PI/180)*r],[x0,y0]=p(lo),[x1,y1]=p(hi);
    return `M${x0.toFixed(2)} ${y0.toFixed(2)}A${r} ${r} 0 ${hi-lo>180?1:0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`};
  const ang=n=>A0+Math.max(0,Math.min(1,n))*(A1-A0);
  const FACE='.bk-w,.cl-kw';
  let last=0;
  function tick(now){requestAnimationFrame(tick);if(now-last<33)return;last=now;
    try{if(!document.body.classList.contains('rs-on')||typeof RS==='undefined'){return}
      const box=document.querySelector('#rs .rs-eng');if(!box)return;
      /* (v451) Wave's editor knobs: the same ring, on the knob's own circle (its value from the editor) */
      if(RS.e==='wave'){const M=modOf('wave'),T=ctx?ctx.currentTime:0,n=window.rsNoteCtx?rsNoteCtx(T):{t0:T,len:.5,vel:.8,rnd:0};
        box.querySelectorAll('.rs-wv .wk[data-mk]').forEach(el=>{const face=el.querySelector('.ring');if(!face)return;const rows=M.rows.filter(r=>r.dst===el.dataset.mk&&r.amt);let svg=el.querySelector(':scope>.mvo');
          if(!rows.length){if(svg)svg.remove();return}
          if(!svg){svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('class','mvo wvm');svg.setAttribute('viewBox','-50 -50 100 100');el.appendChild(svg)}
          const b=el._n?el._n():0,a=ang(b);let s=0;if(ctx)rows.forEach(r=>{s+=r.amt*modSrc(M,r.src,T,n)});const lv=ang(b+s),col=MOD_SC[rows[0].src]||'#F2C318';
          let h='';rows.forEach((r,i)=>{h+=`<path class="rg" d="${arc(R0-i*3.4,a,ang(b+r.amt))}" stroke="${MOD_SC[r.src]||'#fff'}"/>`});const p=lv*Math.PI/180;
          h+=`<path class="lv" d="${arc(R0,a,lv)}" stroke="${col}"/><circle cx="${(Math.sin(p)*R0).toFixed(2)}" cy="${(-Math.cos(p)*R0).toFixed(2)}" r="4" fill="${col}"/>`;if(svg._h!==h){svg.innerHTML=h;svg._h=h}});return}
      const card=box.querySelector('[data-clone]');if(!card)return;
      const e=RS.e,M=modOf(e),T=ctx?ctx.currentTime:0,n=window.rsNoteCtx?rsNoteCtx(T):{t0:T,len:.5,vel:.8,rnd:0};
      /* (v453) drawn ON the knob's own track (same centre, radius and start as its value arc), no extra outline: the source's
         colour shows the range, a bright arc from the knob's value to where the source has it now, and a dot there */
      card.querySelectorAll('[data-k]').forEach(el=>{const face=el.querySelector(FACE);if(!face)return;const k=el.dataset.k,rows=M.rows.filter(r=>r.dst===k&&r.amt);
        let svg=face.querySelector(':scope>.mvo');
        if(!rows.length){if(svg)svg.remove();el.classList.remove('mvo-on');return}
        if(!svg){if(getComputedStyle(face).position==='static')face.style.position='relative';svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('class','mvo mvp');svg.setAttribute('viewBox','-50 -50 100 100');face.appendChild(svg)}
        el.classList.add('mvo-on');
        const cs=getComputedStyle(el),av=parseFloat(cs.getPropertyValue('--a')),vv=parseFloat(cs.getPropertyValue('--v'));
        let b;if(isFinite(vv))b=vv;else if(isFinite(av))b=(av+135)/270;else{const mx=modMax(e,k)||1,v=rsGet(e,k);if(typeof v!=='number')return;b=v/mx}
        const W=face.clientWidth||50,R=face.matches('.cl-kw')?Math.max(30,50*(1-6/(W/2)))-2:47,a=ang(b);
        let s=0;if(ctx)rows.forEach(r=>{s+=r.amt*modSrc(M,r.src,T,n)});const lv=ang(b+s),col=MOD_SC[rows[0].src]||'#F2C318';
        let h='';rows.forEach((r,i)=>{h+=`<path class="rg" d="${arc(R-i*4,a,ang(b+r.amt))}" stroke="${MOD_SC[r.src]||'#fff'}"/>`});
        const p=lv*Math.PI/180;h+=`<path class="lv" d="${arc(R,a,lv)}" stroke="${col}"/><circle cx="${(Math.sin(p)*R).toFixed(2)}" cy="${(-Math.cos(p)*R).toFixed(2)}" r="4.5" fill="${col}"/>`;
        if(svg._h!==h){svg.innerHTML=h;svg._h=h}})}
    catch(err){globalThis.__el&&globalThis.__el(err)}}
  requestAnimationFrame(tick);
})();
