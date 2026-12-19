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

  /* (v487) A narrow studio (iPad standing, a small window): the top row was wider than the screen and "close" ended up
     outside it, so the studio could not be closed. Now the row never overflows: what does not fit moves into a menu (the
     three-dot button beside close), least needed first – length, arrangement / loop, undo / redo, part, tempo, position,
     and last song | clips. Logo, play, stop and close always stay. The things themselves are moved (not copies), into a
     panel that is still inside .dw-top, so every button, read-out and style rule keeps working; they go back in their
     places as soon as there is room. Nothing is saved; nothing in the sound. */
  try{const top=D.querySelector('.dw-top');if(top&&window.ResizeObserver){
    const cs=document.createElement('style');cs.textContent=`
body .daw .dw-top{position:relative}
body .daw .dw-top .dw-more{display:none;width:34px;height:32px;padding:0!important;place-items:center}
body .daw .dw-top.has-more .dw-more{display:grid}
body .daw .dw-top .dw-more svg{width:16px;height:16px;display:block}
body .daw .dw-top .dw-more.on{box-shadow:inset 0 0 0 1px rgba(233,197,74,.8)!important;color:#E9C54A}
body .daw .dw-top .dw-ovp{position:absolute;top:calc(100% + 6px);right:0;z-index:60;display:none;flex-direction:column;align-items:stretch;gap:8px;padding:10px;min-width:190px;background:#1C1E20;box-shadow:inset 0 0 0 1px #373738,0 14px 40px rgba(0,0,0,.55);border-radius:var(--dk-r,4px)}
body .daw .dw-top .dw-ovp.show{display:flex}
body .daw .dw-top .dw-ovp>*{flex:none;white-space:nowrap;justify-content:center}
body .daw .dw-top .dw-ovp>.ux{justify-content:flex-start;gap:8px!important}
body.look-dots .daw .dw-top .dw-ovp{background:#E8E6DC;box-shadow:inset 0 0 0 1px #111211,0 14px 40px rgba(0,0,0,.3)}`;document.head.appendChild(cs);
    const closeB=[...top.children].reverse().find(c=>c.classList.contains('dw-b')&&/close|stäng|×/i.test(c.textContent||''))||top.lastElementChild;
    const more=document.createElement('button');more.className='dw-b dw-more';more.title='More';more.setAttribute('aria-label','More');
    more.innerHTML='<svg viewBox="0 0 16 16" fill="currentColor"><rect x="2" y="7" width="2.4" height="2.4"/><rect x="6.8" y="7" width="2.4" height="2.4"/><rect x="11.6" y="7" width="2.4" height="2.4"/></svg>';
    const panel=document.createElement('div');panel.className='dw-ovp';top.insertBefore(more,closeB);top.appendChild(panel);
    /* what may move, first to go first; each keeps a marker where it stood */
    const ORDER=['.dw-len','.dw-tg','.ux','.dw-now','.dw-bpm','.dw-pos','.dw-view'],moved=[];
    const cands=()=>{const out=[];ORDER.forEach(q=>top.querySelectorAll(':scope>'+q).forEach(e=>{if(!out.includes(e)&&e!==more&&e!==closeB&&getComputedStyle(e).display!=='none')out.push(e)}));return out};
    const over=()=>top.scrollWidth>top.clientWidth+1;
    const out1=e=>{const m=document.createComment('ov');e.before(m);const w=e.getBoundingClientRect().width;panel.appendChild(e);moved.push({e,m,w})};
    const back1=()=>{const o=moved.pop();o.m.replaceWith(o.e);return o};
    const free=()=>{const g=parseFloat(getComputedStyle(top).columnGap)||0,pad=parseFloat(getComputedStyle(top).paddingLeft)+parseFloat(getComputedStyle(top).paddingRight)||0;let u=pad,n=0;
      [...top.children].forEach(c=>{if(c===panel||c.classList.contains('dw-sp')||getComputedStyle(c).display==='none')return;u+=c.getBoundingClientRect().width;n++});return top.clientWidth-u-g*n};
    let busy=false,failW=-1,rq=0;
    function fit(){if(busy||D.hidden||!top.offsetParent)return;busy=true;try{
      /* room again? the last one moved goes back first (only tried again when the row's width has changed) */
      if(moved.length&&top.clientWidth!==failW){while(moved.length){const o=moved[moved.length-1],need=o.w+(parseFloat(getComputedStyle(top).columnGap)||0)-(moved.length===1?more.getBoundingClientRect().width:0);
        if(free()<need+2)break;back1();top.classList.toggle('has-more',moved.length>0);if(over()){out1(o.e);top.classList.add('has-more');break}}
        if(moved.length)failW=top.clientWidth}
      let guard=12;while(over()&&guard--){const c=cands()[0];if(!c)break;top.classList.add('has-more');out1(c);failW=top.clientWidth}
      top.classList.toggle('has-more',moved.length>0);if(!moved.length){panel.classList.remove('show');more.classList.remove('on');failW=-1}
    }catch(e){globalThis.__el&&globalThis.__el(e)}busy=false}
    const ask=()=>{if(rq)return;rq=requestAnimationFrame(()=>{rq=0;fit()})};
    const ro=new ResizeObserver(ask);ro.observe(top);[...top.children].forEach(c=>{if(c!==panel)ro.observe(c)});
    new MutationObserver(()=>{failW=-1;ask()}).observe(D,{attributes:true,attributeFilter:['hidden','class']});
    addEventListener('resize',()=>{failW=-1;ask()});
    more.addEventListener('click',e=>{e.stopPropagation();const on=!panel.classList.contains('show');panel.classList.toggle('show',on);more.classList.toggle('on',on)});
    document.addEventListener('pointerdown',e=>{if(panel.classList.contains('show')&&!panel.contains(e.target)&&!more.contains(e.target)){panel.classList.remove('show');more.classList.remove('on')}},true);
    ask()}}catch(e){globalThis.__el&&globalThis.__el(e)}
})();
