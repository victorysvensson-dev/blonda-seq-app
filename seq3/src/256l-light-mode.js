/* ================= (v382) LIGHT MODE: the menu's old colour worlds (Velvet, Acid, Chrome, Gul, Mörk, Sunset – from the glass look,
   they only changed the background) are gone; in their place one button: light / dark. Light turns the whole studio look light:
   the page is drawn inverted with the hues turned back, so the track colours keep their hue. (v384) The accent is turquoise in
   light mode (see below). Pictures and video are
   turned back. Saved on the device (localStorage seq3-light), not in the project. A first version: a real light theme with the
   exact yellow needs its own colours in every piece. ================= */
(()=>{
  const KEY='seq3-light';let on=false;try{on=localStorage.getItem(KEY)==='1'}catch(e){globalThis.__el&&globalThis.__el(e)}
  const st=document.createElement('style');st.textContent=`
/* (v383) retro grey, not white: the light page is toned down and a little warm (like grey hardware) */
html.light{filter:invert(1) hue-rotate(180deg) brightness(.86) sepia(.12) contrast(.96);background:#0d0d0d}
html.light :is(img,video,picture){filter:contrast(1.04) brightness(1.16) invert(1) hue-rotate(180deg)}
.lm-seg{display:inline-flex;gap:4px}.lm-seg button{width:auto;min-width:64px}
/* (v385) a chosen button in the yellow menu is dark with yellow text (it was yellow on yellow, so the chosen look could not be seen) */
body.look-studio .mmenu .dock-set button[aria-pressed="true"]{background:#111211!important;color:#F2C318!important;box-shadow:none!important}
#palBtn{display:none!important}`;document.head.appendChild(st);
  /* (v384) the accent in light mode is turquoise, as in BLONDA's other light apps. The page is drawn through the light filter, so
     every BLONDA yellow is swapped for the colour that comes out of the filter as turquoise (#0091AA in → about #278F9D out):
     the style sheets are read once and each rule with a yellow gets a light-mode copy with the swap; canvas drawing is swapped
     as it is drawn. */
  const ACC='#0091AA',ACCR=[0,145,170];
  const isY=(r,g,b)=>r>200&&g>150&&b<140&&r-b>90;
  const swapCol=v=>String(v).replace(/#([0-9a-f]{6}|[0-9a-f]{3})\b/gi,(m,h)=>{const x=h.length===3?h.split('').map(c=>c+c).join(''):h,r=parseInt(x.slice(0,2),16),g=parseInt(x.slice(2,4),16),b=parseInt(x.slice(4,6),16);return isY(r,g,b)?ACC:m})
    .replace(/rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)\s*(?:[,/]\s*([\d.]+%?))?\s*\)/gi,(m,r,g,b,a)=>isY(+r,+g,+b)?(a!=null?`rgba(${ACCR.join(',')},${a})`:ACC):m)
    .replace(/(^|[^\d])(2(?:3[0-9]|4[0-9]|5[0-5])\s*,\s*1(?:[5-9][0-9])\s*,\s*(?:[0-9]|[1-9][0-9]|1[0-3][0-9]))(?=\s*(?:[),;]|$))/g,(m,p0,t)=>{const [r,g,b]=t.split(',').map(x=>+x.trim());return isY(r,g,b)?p0+ACCR.join(','):m});   /* bare "233,197,74" (a variable used in rgba(var(--x),a)) */
  const SWC=new Map(),swapC=v=>{let r=SWC.get(v);if(r===undefined){r=swapCol(v);if(SWC.size>4000)SWC.clear();SWC.set(v,r)}return r};   /* canvas sets colours thousands of times a second: remembered */
  /* (v385) each rule with a yellow gets its light-mode copy right after it, in the same sheet, with no extra weight
     (:where(html.light)): so the cascade stays exactly as in dark mode, a later rule that covers the yellow still covers it
     (v384 put all copies at the end with !important, which brought back yellow surfaces that dark mode had replaced) */
  const DONE=new WeakSet();
  function pre(sel){return sel.split(',').map(q=>{q=q.trim();if(!q)return q;if(/^html\b/.test(q))return q.replace(/^html/,'html:where(.light)');if(/^:root\b/.test(q))return q.replace(/^:root/,':root:where(.light)');return ':where(html.light) '+q}).join(',')}
  function doRules(list){for(let i=0;i<list.cssRules.length;i++){const r=list.cssRules[i];if(DONE.has(r))continue;DONE.add(r);
      if(r.cssRules&&!r.selectorText){doRules(r);continue}
      if(!r.style||!r.selectorText)continue;let decl='';
      for(let k=0;k<r.style.length;k++){const n=r.style[k],v=r.style.getPropertyValue(n);if(!v)continue;const w=swapCol(v);if(w!==v)decl+=`${n}:${w}${r.style.getPropertyPriority(n)?' !important':''};`}
      if(!decl)continue;try{list.insertRule(`${pre(r.selectorText)}{${decl}}`,i+1);DONE.add(list.cssRules[i+1]);i++}catch(e){}}}
  function paintRules(){for(const sh of document.styleSheets){try{doRules(sh)}catch(e){}}}
  /* canvas: a yellow fill or stroke is drawn turquoise in light mode */
  {const P=CanvasRenderingContext2D.prototype;for(const k of ['fillStyle','strokeStyle','shadowColor']){const d=Object.getOwnPropertyDescriptor(P,k);if(!d||!d.set)continue;
    Object.defineProperty(P,k,{configurable:true,get(){return d.get.call(this)},set(v){d.set.call(this,on&&typeof v==='string'?swapC(v):v)}})}
    const cg=P.createLinearGradient,cr=P.createRadialGradient;const wrapG=g=>{const a=g.addColorStop;g.addColorStop=function(o,c){return a.call(this,o,on&&typeof c==='string'?swapC(c):c)};return g};
    P.createLinearGradient=function(){return wrapG(cg.apply(this,arguments))};P.createRadialGradient=function(){return wrapG(cr.apply(this,arguments))}}
  setInterval(()=>{if(on)paintRules()},2000);   /* a piece that adds a style sheet later gets its yellow swapped too */
  let btn=null;
  function set(v){on=!!v;document.documentElement.classList.toggle('light',on);if(on)paintRules();try{localStorage.setItem(KEY,on?'1':'0')}catch(e){globalThis.__el&&globalThis.__el(e)}
    if(btn)btn.querySelectorAll('button').forEach(b=>{const me=(b.dataset.lm==='1')===on;b.classList.toggle('on',me);b.setAttribute('aria-pressed',me?'true':'false')})}
  /* the button, where the colour worlds were (palBtn stays hidden: other pieces still write the world's name into it) */
  const pal=document.getElementById('palBtn');
  /* (v385) two buttons, dark and light, the chosen one marked: both always in view (before, one button that said what was on) */
  if(pal){btn=document.createElement('span');btn.id='lmBtn';btn.className='lm-seg';btn.setAttribute('role','group');btn.setAttribute('aria-label','Look');
    btn.innerHTML=`<button class="${pal.className}" data-lm="0">dark</button><button class="${pal.className}" data-lm="1">light</button>`;pal.after(btn);
    btn.querySelectorAll('button').forEach(b=>b.onclick=()=>{const v=b.dataset.lm==='1';if(v!==on){set(v);toast(on?'light mode':'dark mode')}})}
  set(on);window.__lightMode=set;
})();
