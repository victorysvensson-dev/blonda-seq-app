/* ===== (v466) like / skip on the idea screen: your ear teaches the ideas =====
   Two round buttons in the idea screen's bottom row, after undo / redo: like (a heart) and skip (a cross). Each press saves
   what the idea was made of – its style, drum style, tempo, key and chords, the starter's layers and their sounds (engine
   presets and Wave presets by name), the drum kit, the effects on the drum tracks and the starter's knobs – in this device's
   memory (localStorage 'blonda.likes.v1', at most 3000; nothing in the project). Skip also makes a new idea at once.
   Rating the same idea again replaces its rating.
   What it changes now:
   - the style dice in "all" and "all lo-fi": a style you liked comes back more often (weighted by its score), a style you
     skipped three times more than you liked it is rolled again once;
   - ask · Claude gets a summary of your taste in the project (liked and skipped styles and sounds) to steer its choices.
   Thought through: nothing in saved projects, undo or the native engine changes; the record is read from the state the
   idea left (S.dice, the starter, S.dk, S.tfx, S.rsPre, S.wv). Later the record can steer the sound picks as well, and be
   exported (window.__likes.all()) to learn from.
   ====================================================================================== */
(function ideaLikes(){
  const K='blonda.likes.v1',MAX=3000;
  const load=()=>{try{const a=JSON.parse(localStorage.getItem(K)||'[]');return Array.isArray(a)?a:[]}catch(e){return []}};
  const store=a=>{try{localStorage.setItem(K,JSON.stringify(a.slice(-MAX)))}catch(e){globalThis.__el&&globalThis.__el(e)}};
  const styleName=()=>{try{const si=S.dice&&S.dice.si;return typeof si==='number'&&STX_PRE[si]?STX_PRE[si].nm:'free'}catch(e){return 'free'}};
  function record(){const P=(typeof stx==='function'&&stx())||{},o={t:Date.now(),style:styleName(),drums:(S.dice&&S.dice.style)||'',bpm:Math.round(S.bpm),
      root:P.root,mode:P.mode,ch:P.ch||P.custom||P.prog,lay:{},kit:{},fx:{},k:P.k||null,ver:((document.querySelector('.ver')||{}).textContent||'').trim()};
    ['ack','klo','sub','luft'].forEach(l=>{const L=P.ls&&P.ls[l];if(!L||!(P.lay&&P.lay[l]))return;const sn=String(L.snd||''),e=sn.startsWith('e:')?sn.slice(2):null,id={ack:'keys',klo:'lead',sub:'bass',luft:'pad'}[l];
      o.lay[l]={snd:sn,pre:e==='wave'?(S.wv&&S.wv[id]&&S.wv[id].name)||'':e?(S.rsPre&&S.rsPre[e])||'':'',lv:L.lv}});
    ['kick','snare','clap','hat','ohat','perc'].forEach(id=>{const d=S.dk&&S.dk[id];if(d)o.kit[id]=String(d).startsWith('smp:')?((SMP.get(String(d).slice(4))||{}).name||d):d;
      const r=S.tfx&&S.tfx[id]&&S.tfx[id].rack;if(r&&r.length)o.fx[id]=r.filter(e=>e.on).map(e=>e.t)});
    o.sig=[o.style,o.drums,o.bpm,o.root,o.mode,JSON.stringify(o.ch),JSON.stringify(o.lay)].join('|');return o}
  function rate(v){try{const o=record();o.v=v;const a=load(),i=a.findIndex(x=>x.sig===o.sig);if(i>=0)a.splice(i,1);a.push(o);store(a);
      const n=a.filter(x=>x.v>0).length;if(v>0){toast('liked · '+o.style+' · '+n+' liked so far');flash(1)}else{flash(-1);const b=document.querySelector('.duo [data-a="idea"]');if(b)b.click()}}
    catch(e){globalThis.__el&&globalThis.__el(e)}}
  /* score per style: likes − skips */
  function scores(){const s={};load().forEach(x=>{s[x.style]=(s[x.style]||0)+(x.v>0?1:-1)});return s}
  function summary(){const a=load();if(!a.length)return null;const sc=scores(),top=Object.entries(sc).sort((p,q)=>q[1]-p[1]);
    const snd={};a.forEach(x=>Object.values(x.lay||{}).forEach(L=>{const k=(L.pre?L.snd+' · '+L.pre:L.snd);snd[k]=(snd[k]||0)+(x.v>0?1:-1)}));const ts=Object.entries(snd).sort((p,q)=>q[1]-p[1]);
    return {ratings:a.length,liked:a.filter(x=>x.v>0).length,liked_styles:top.filter(x=>x[1]>0).slice(0,8).map(x=>x[0]+' +'+x[1]),skipped_styles:top.filter(x=>x[1]<0).slice(-6).map(x=>x[0]+' '+x[1]),
      liked_sounds:ts.filter(x=>x[1]>0).slice(0,10).map(x=>x[0]),skipped_sounds:ts.filter(x=>x[1]<0).slice(-8).map(x=>x[0])}}
  window.__likes={rate,all:load,scores,summary};

  /* the style dice leans on the ratings (only the groups "all" and "all lo-fi"; a locked style stays locked) */
  /* (v477) through __ideaPick (199): pickStyle, DUO, PGRP and PDR live inside the idea screen, so the wrap here never took
     before (pickStyle was not defined out here) */
  try{if(!window.__ideaPick)throw new Error('the idea screen has no style hook');__ideaPick.wrap((orig,X)=>function(){let i=orig.apply(this,arguments);try{const DUO=X.DUO,PGRP=X.PGRP,PDR=X.PDR;if(!DUO||(DUO.pre!=='all'&&!(PGRP&&PGRP[DUO.pre]))||typeof i!=='number')return i;
      const sc=scores(),nm=k=>STX_PRE[k]&&STX_PRE[k].nm;if((sc[nm(i)]||0)<=-3){const j=orig.apply(this,arguments);if(typeof j==='number')i=j}
      const pool=STX_PRE.map((r,k)=>k).filter(k=>(sc[nm(k)]||0)>0&&(DUO.pre==='all'||PDR[nm(k)]===PGRP[DUO.pre][0])&&k!==(S.dice&&S.dice.si));
      if(pool.length&&Math.random()<.35){let t=0;pool.forEach(k=>t+=1+sc[nm(k)]);let x=Math.random()*t;for(const k of pool){x-=1+sc[nm(k)];if(x<=0){i=k;break}}}}catch(e){globalThis.__el&&globalThis.__el(e)}return i})}
  catch(e){globalThis.__el&&globalThis.__el(e)}

  /* the buttons */
  const css=document.createElement('style');css.textContent=`
.duo .d-bot .d-rate{display:flex;gap:6px;flex:none}
.duo .d-bot .d-rate .u{display:grid;place-items:center;padding:0;cursor:pointer}
.duo .d-bot .d-rate .u svg{width:18px;height:18px}
.duo .d-bot .d-rate .u.hit{background:#FFD400;color:#141414}
.duo .d-bot .d-rate .u.hit.no{background:rgba(255,255,255,.22);color:inherit}`;document.head.appendChild(css);
  const HEART='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/></svg>';
  const CROSS='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17"/></svg>';
  let wrap=null;
  function flash(v){if(!wrap)return;const b=wrap.querySelector(v>0?'.lk':'.sk');if(!b)return;b.classList.add('hit');setTimeout(()=>b.classList.remove('hit'),450)}
  function mount(){const bot=document.querySelector('.duo .d-bot');if(!bot||bot.querySelector('.d-rate'))return;
    wrap=document.createElement('span');wrap.className='d-rate';
    wrap.innerHTML=`<button class="u lk" title="Like this idea (L) – more like it" aria-label="Like this idea">${HEART}</button><button class="u sk no" title="Skip – not this, a new idea (X)" aria-label="Skip this idea">${CROSS}</button>`;
    wrap.querySelector('.lk').onclick=e=>{e.stopPropagation();rate(1)};wrap.querySelector('.sk').onclick=e=>{e.stopPropagation();rate(-1)};
    const us=[...bot.querySelectorAll(':scope>.u')];const after=us[us.length-1];if(after&&after.nextSibling)bot.insertBefore(wrap,after.nextSibling);else bot.appendChild(wrap)}
  mount();setTimeout(mount,500);
  addEventListener('keydown',e=>{const d=document.querySelector('.duo');if(!d||d.hidden||getComputedStyle(d).display==='none'||e.metaKey||e.ctrlKey||/INPUT|TEXTAREA/.test((document.activeElement||{}).tagName||''))return;
    const k=e.key.toLowerCase();if(k==='l'){e.preventDefault();rate(1)}else if(k==='x'){e.preventDefault();rate(-1)}});
})();
