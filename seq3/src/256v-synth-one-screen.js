/* ================= (v407) One synth screen. Opening a synth (tap a synth track, double-tap its card, ⤢) goes straight to the
   synth editor with everything: engines, presets, every knob, modulation – and now also the track's channel at the end of the
   editor (level, tone, pan, echo, space, drive, filter and the insert effects), which before were only on the small card that
   opened first. The small synth card stays as it is in the main view. ================= */
(()=>{const st=document.createElement('style');st.textContent=`
#rs .rs-chan{flex:1 1 100%!important}
#rs .rs-chan .sy-x .ed-sec:first-child{margin-top:4px}
#rs .rs-chan .knob{display:flex!important;flex-direction:column;align-items:center;gap:0}
#rs .rs-chan .knob .face{width:52px!important;height:52px!important;border-radius:50%!important;box-shadow:none!important;border:0!important;margin:4px 0 6px!important;
  background:conic-gradient(from 225deg,rgb(236,234,227) calc(var(--v,0)*270deg),rgba(236,234,227,.16) 0 270deg,transparent 0)!important;
  -webkit-mask:radial-gradient(farthest-side,transparent calc(100% - 4px),#000 calc(100% - 3.5px));mask:radial-gradient(farthest-side,transparent calc(100% - 4px),#000 calc(100% - 3.5px))}
#rs .rs-chan .knob .face::before,#rs .rs-chan .knob .face::after,#rs .rs-chan .knob .mark{display:none!important}
#rs .rs-chan .knob .kv{order:1;font:15px/16.5px "BLONDA Linje","BLONDA Mono",monospace!important;color:rgb(236,234,227)!important;opacity:1!important;margin:0!important}
#rs .rs-chan .knob .kl{order:2;font:500 9px "BLONDA Mono",ui-monospace,monospace!important;opacity:.5;margin:2px 0 0!important;text-transform:none!important}
#rs .rs-chan .knob::before,#rs .rs-chan .knob::after{display:none!important}
#rs .rs-chan .sy-x{padding:0 2px 4px}
#rs .rs-chan .sy-x .ed-sec{display:flex;align-items:center;gap:8px;margin:14px 0 8px;font:500 9px var(--f-mono);letter-spacing:.12em;text-transform:uppercase;color:rgba(var(--dk-ink,236,234,227),.5)}
#rs .rs-chan .sy-x .ed-sec::after{content:"";flex:1;height:1px;background:var(--dk-line,rgba(255,255,255,.12))}
#rs .rs-chan .sy-x .ed-sec b{font-weight:500;color:rgba(var(--dk-ink,236,234,227),.85);letter-spacing:.06em;text-transform:none}
#rs .rs-chan .sy-x .ed-k{display:grid;grid-template-columns:repeat(var(--n,5),minmax(0,1fr));justify-items:center;align-items:start}
#rs .rs-chan .sy-x .ed-k>.knob{width:100%;padding:2px 0}
#rs .rs-chan .sy-x .ed-k>.knob+.knob{box-shadow:inset 1px 0 0 var(--dk-line,rgba(255,255,255,.08))}
#rs .rs-chan .sy-x .ed-fx2{display:grid;grid-template-columns:minmax(0,2fr) minmax(0,3fr);align-items:center}
#rs .rs-chan .sy-x .ed-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center;padding-left:12px;min-height:56px;align-content:center;box-shadow:inset 1px 0 0 var(--dk-line,rgba(255,255,255,.08))}
#rs .rs-chan .sy-x .ed-row button{font:500 10px var(--f-mono);height:26px;padding:0 10px;border:0;border-radius:var(--dk-r2,4px);background:transparent;color:inherit;cursor:pointer;box-shadow:inset 0 0 0 1px var(--dk-line,rgba(255,255,255,.16));opacity:.75}
#rs .rs-chan .sy-x .ed-row button.on{background:#ECEAE3;color:#111211;box-shadow:none;opacity:1}
`;document.head.appendChild(st);
  const R=document.getElementById('rs'),card=document.querySelector('.card[data-card="synth"]');if(!R||!card)return;
  const X=card.querySelector('.sy-x');if(!X)return;const home=X.parentNode;
  const sec=document.createElement('section');sec.className='rs-sec rs-chan';sec.innerHTML='<h5>channel · sound · fx</h5>';
  const eng=R.querySelector('.rs-eng');
  const place=()=>{if(!document.body.classList.contains('rs-on'))return;if(X.parentNode!==sec)sec.appendChild(X);if(eng&&eng.lastElementChild!==sec)eng.appendChild(sec)};
  const back=()=>{if(X.parentNode!==home)home.appendChild(X);if(sec.parentNode)sec.remove()};
  try{new MutationObserver(()=>{document.body.classList.contains('rs-on')?place():back()}).observe(document.body,{attributes:true,attributeFilter:['class']})}catch(e){globalThis.__el&&globalThis.__el(e)}
  try{if(eng)new MutationObserver(()=>place()).observe(eng,{childList:true})}catch(e){globalThis.__el&&globalThis.__el(e)}
  /* the synth card never opens in full screen on its own: the editor opens instead (on the track that was chosen) */
  const _sf=setFull;setFull=function(c){if(c&&c===card&&!c.closest('.fullhost')&&window.rsOpen){if(document.body.classList.contains('rs-on')&&window.rsClose)rsClose();rsOpen();return}return _sf.apply(this,arguments)};
})();
