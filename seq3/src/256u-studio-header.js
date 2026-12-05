/* (v404) The studio's top row looks like SEQ.3's own menu row: the logo shows the version and the project, the
   buttons sit at the same height, undo/redo are bare arrows and the position / tempo read like the swing and bpm
   fields (thin ring, no fill). The tracker's columns go all the way down even when it shows only one bar. */
(()=>{
  const st=document.createElement('style');st.id='studioHdrV404';
  st.textContent=`
body .daw .dw-top{height:42px!important;align-items:center!important}
body .daw .dw-top .dw-logo{display:flex!important;flex-direction:column;justify-content:center;gap:3px;padding:4px 8px 4px 4px;margin-right:4px;font:inherit!important;line-height:1!important}
body .daw .dw-top .dw-logo b{display:flex;align-items:baseline;white-space:nowrap}
body .daw .dw-top .dw-logo .dwl-sub{white-space:nowrap}
body .daw .dw-top .ux{background:none!important;box-shadow:none!important;padding:0!important;gap:2px!important}
body .daw .dw-top .ux button{width:28px!important;height:28px!important;background:none!important;box-shadow:none!important}
body .daw .dw-top :is(.dw-pos,.dw-bpm){background:none!important;box-shadow:inset 0 0 0 1px rgba(255,255,255,.14)!important}
body .daw .tq-body{min-height:100%}
body .daw .dw-top>*{flex:none!important;white-space:nowrap!important}
body .daw .dw-top .dw-sp{flex:1 1 auto!important;min-width:0}
body .daw .dw-top .dw-len{flex:0 1 auto!important;min-width:0;overflow:hidden;text-overflow:ellipsis}
@media (max-width:1300px){body .daw .dw-top .dw-len{display:none!important}body .daw .dw-top{gap:6px!important}}
body .daw .dw-tabs{overflow:hidden!important}
body .daw .dw-tabs button{flex:1 1 auto!important;min-width:0!important;padding-left:6px!important;padding-right:6px!important;overflow:hidden;text-overflow:clip}
@media (max-width:1300px){body .daw .dw-tabs{gap:3px!important}body .daw .dw-tabs button{padding-left:3px!important;padding-right:3px!important;font-size:10px!important;letter-spacing:0!important}}
`;
  document.head.appendChild(st);
  const D=document.getElementById('daw');if(!D)return;
  const copy=(from,to)=>{if(!from||!to)return;const c=getComputedStyle(from);['fontFamily','fontSize','fontWeight','letterSpacing','color','textTransform','lineHeight','marginLeft'].forEach(k=>{to.style[k]=c[k]})};
  function logo(){const L=D.querySelector('.dw-top .dw-logo');if(!L)return;
    const ver=((document.querySelector('#projBtn .ver')||{}).textContent||'').trim(),pn=((document.getElementById('projName')||{}).textContent||'').trim();
    if(!L.querySelector('.dwl-ver')){L.innerHTML='<b>BLONDA<small class="dwl-ver"></small></b><span class="dwl-sub">studio · <em class="dwl-pn"></em></span>'}
    L.querySelector('.dwl-ver').textContent=ver;L.querySelector('.dwl-pn').textContent=pn;
    copy(document.querySelector('#projBtn b'),L.querySelector('b'));copy(document.querySelector('#projBtn .ver'),L.querySelector('.dwl-ver'));
    copy(document.querySelector('#projBtn span'),L.querySelector('.dwl-sub'));copy(document.querySelector('#projBtn em'),L.querySelector('em'));
    L.querySelector('.dwl-ver').style.fontStyle='normal';L.querySelector('em').style.fontStyle='normal'}
  try{logo()}catch(e){globalThis.__el&&globalThis.__el(e)}
  try{new MutationObserver(()=>{if(!D.hidden)try{logo()}catch(e){globalThis.__el&&globalThis.__el(e)}}).observe(D,{attributes:true,attributeFilter:['hidden']})}catch(e){globalThis.__el&&globalThis.__el(e)}
})();
