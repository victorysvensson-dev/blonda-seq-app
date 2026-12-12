/* ================= (v456) THEMES: gray · dark · light, with BLONDA MASTER's colours (0.11.2, ui/style.css).
   gray  = the studio look as it was (the dark grey).
   dark  = BLONDA MASTER's dark: neutral, deeper greys (#121212 page, #1b1b1b surfaces, #ededed ink), accent #ffd400.
   light = BLONDA MASTER's light: #f5f5f5 page, #ececec surfaces, #141414 ink, #7d7d7d muted, the same yellow #ffd400
           (BLONDA MASTER keeps yellow in light too; v382–v385 drew the page through an inverting filter with a turquoise
           accent – a filter can't give a true yellow, so this is a real colour change instead).
   How: every colour in the style sheets is mapped once into a copy rule that only applies in the theme (html.t-dark /
   html.t-light, no extra weight, right after the original, so the cascade stays as it is). Neutral colours (greys, white,
   black) move to the theme's greys; colours with hue (track colours) stay; BLONDA yellow becomes #ffd400. In light, text on a
   yellow surface stays dark (a rule that paints yellow keeps its own text colour). Canvas drawing is mapped the same way as it
   is drawn, and inline colours set by pieces are mapped when they are set. Saved on the device (localStorage seq3-theme),
   not in the project; v382's seq3-light = 1 becomes light. Nothing here touches sound, the project or the native engine. ======== */
(()=>{
  const KEY='seq3-theme',THEMES=['gray','dark','light'];let theme='gray';
  try{theme=localStorage.getItem(KEY)||(localStorage.getItem('seq3-light')==='1'?'light':'gray');if(!THEMES.includes(theme))theme='gray'}catch(e){globalThis.__el&&globalThis.__el(e)}
  const ACC=[255,212,0];
  const isY=(r,g,b)=>r>200&&g>150&&b<140&&r-b>90;
  const clamp1=v=>Math.max(0,Math.min(1,v));
  /* one colour (0–255 + alpha) into the theme */
  function mapRGB(r,g,b,a,th){
    const al=a==null?1:a;
    if(isY(r,g,b))return [ACC[0],ACC[1],ACC[2],a];
    const mx=Math.max(r,g,b),mn=Math.min(r,g,b);
    if(mx-mn>26)return [r,g,b,a];                    /* a colour with hue (tracks, red, blue …) stays */
    const L=(r+g+b)/765;let M;
    if(th==='dark'){M=L<.5?L*.85:Math.min(.93,L+.04)}
    else{                                             /* light */
      if(al<1&&L<.06)return [r,g,b,al*.55];             /* a black shadow stays a (softer) shadow */
      if(al<1&&L>.9)return [20,20,20,al];               /* a white veil on dark becomes an ink veil on light */
      M=L<.5?clamp1(.96-1.4*(L-.09)):clamp1((1-L)*.73);
      if(L<.5&&M<.5)M=.5}
    const v=Math.round(clamp1(M)*255);return [v,v,v,a]}
  const hex2=x=>x.toString(16).padStart(2,'0');
  const fmt=(c,orig)=>c[3]==null?'#'+hex2(c[0])+hex2(c[1])+hex2(c[2]):`rgba(${c[0]},${c[1]},${c[2]},${+(+c[3]).toFixed(3)})`;
  function mapStr(v,th){
    const bare=/^\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*$/.exec(String(v));   /* a bare "r,g,b" (a variable used in rgba(var(--x),a)) */
    if(bare){if(+bare[1]>255||+bare[2]>255||+bare[3]>255)return v;const c=mapRGB(+bare[1],+bare[2],+bare[3],1,th);return c[0]+','+c[1]+','+c[2]}
    /* one pass over every colour in the value, so nothing is mapped twice */
    return String(v).replace(/#([0-9a-f]{6}|[0-9a-f]{3})\b|rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)\s*(?:[,/]\s*([\d.]+)(%?))?\s*\)|\b(white|black)\b/gi,(m,h,r,g,b,a,pc,w)=>{
      if(h){const x=h.length===3?h.split('').map(c=>c+c).join(''):h;return fmt(mapRGB(parseInt(x.slice(0,2),16),parseInt(x.slice(2,4),16),parseInt(x.slice(4,6),16),null,th))}
      if(w){const k=w.toLowerCase()==='white'?255:0;return fmt(mapRGB(k,k,k,null,th))}
      const al=a==null?null:(pc?+a/100:+a);const c=mapRGB(+r,+g,+b,al==null?1:al,th);return al==null?fmt([c[0],c[1],c[2],null]):fmt(c)})}
  const CACHE={dark:new Map(),light:new Map()};
  const mapC=(v,th)=>{const C=CACHE[th];let r=C.get(v);if(r===undefined){r=mapStr(v,th);if(C.size>6000)C.clear();C.set(v,r)}return r};
  const COLOR_PROPS=/color|background|border|shadow|fill|stroke|outline|caret|accent|^--/;
  /* each rule gets one copy per theme right after it (only the properties whose colour changes) */
  const DONE=new WeakSet();
  function pre(sel,th){return sel.split(',').map(q=>{q=q.trim();if(!q)return q;const c=`.t-${th}`;
    if(/^html\b/.test(q))return q.replace(/^html/,`html:where(${c})`);if(/^:root\b/.test(q))return q.replace(/^:root/,`:root:where(${c})`);return `:where(html${c}) `+q}).join(',')}
  function doRules(list){for(let i=0;i<list.cssRules.length;i++){const r=list.cssRules[i];if(DONE.has(r))continue;DONE.add(r);
      if(r.cssRules&&!r.selectorText){doRules(r);continue}
      if(!r.style||!r.selectorText||/t-(dark|light)/.test(r.selectorText))continue;
      let yellowBg=false;for(let k=0;k<r.style.length;k++){const n=r.style[k];if(/^background/.test(n)&&/ffd400|f2c318|e9c54a|233,\s*197,\s*74|242,\s*195,\s*24/i.test(r.style.getPropertyValue(n)))yellowBg=true}
      for(const th of ['dark','light']){let decl='';
        for(let k=0;k<r.style.length;k++){const n=r.style[k];if(!COLOR_PROPS.test(n))continue;const v=r.style.getPropertyValue(n);if(!v)continue;
          if(th==='light'&&yellowBg&&(n==='color'||n==='-webkit-text-fill-color'))continue;   /* dark text on yellow stays dark */
          if(th==='light'&&(n==='color'||n==='-webkit-text-fill-color')){const v0=v;const yt=/#(f2c318|ffd400|e9c54a)\b|rgba?\(\s*(242,\s*195,\s*24|255,\s*212,\s*0|233,\s*197,\s*74)\b/i.test(v0);
            if(yt){decl+=`${n}:#8a6f00${r.style.getPropertyPriority(n)?' !important':''};`;continue}}   /* yellow text can't be read on light grey: a dark gold */
          const w=mapC(v,th);if(w!==v)decl+=`${n}:${w}${r.style.getPropertyPriority(n)?' !important':''};`}
        if(!decl)continue;try{list.insertRule(`${pre(r.selectorText,th)}{${decl}}`,i+1);DONE.add(list.cssRules[i+1]);i++}catch(e){}}}}
  function paintRules(){for(const sh of document.styleSheets){try{doRules(sh)}catch(e){}}}
  /* canvas: colours mapped as they are drawn */
  const cur=()=>theme==='gray'?null:theme;
  {const P=CanvasRenderingContext2D.prototype;for(const k of ['fillStyle','strokeStyle','shadowColor']){const d=Object.getOwnPropertyDescriptor(P,k);if(!d||!d.set)continue;
    Object.defineProperty(P,k,{configurable:true,get(){return d.get.call(this)},set(v){const t=cur();d.set.call(this,t&&typeof v==='string'?mapC(v,t):v)}})}
    const cg=P.createLinearGradient,cr=P.createRadialGradient;const wrapG=g=>{const a=g.addColorStop;g.addColorStop=function(o,c){const t=cur();return a.call(this,o,t&&typeof c==='string'?mapC(c,t):c)};return g};
    P.createLinearGradient=function(){return wrapG(cg.apply(this,arguments))};P.createRadialGradient=function(){return wrapG(cr.apply(this,arguments))}}
  /* inline colours that pieces set (el.style.background = …) */
  {const SD=CSSStyleDeclaration.prototype,sp=SD.setProperty;
    SD.setProperty=function(n,v,p){const t=cur();return sp.call(this,n,t&&typeof v==='string'&&COLOR_PROPS.test(n)?mapC(v,t):v,p)};
    for(const k of ['color','background','backgroundColor','borderColor','boxShadow','fill','stroke']){const d=Object.getOwnPropertyDescriptor(SD,k);if(!d||!d.set)continue;
      Object.defineProperty(SD,k,{configurable:true,get(){return d.get.call(this)},set(v){const t=cur();d.set.call(this,t&&typeof v==='string'?mapC(v,t):v)}})}}
  setInterval(()=>{if(cur())paintRules()},2000);
  /* light: whatever sits on a yellow surface gets ink text (the yellow can come from one rule and the text colour from another) */
  {let tmr=0;const fix=()=>{tmr=0;if(theme!=='light')return;
      for(const e of document.querySelectorAll('body *')){if(!e.offsetParent&&e.tagName!=='BODY')continue;const bg=getComputedStyle(e).backgroundColor;
        const m=/^rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?/.exec(bg);const y=!!m&&(m[4]==null||+m[4]>.5)&&isY(+m[1],+m[2],+m[3]);e.classList.toggle('t-onY',y)}};
    const soon=()=>{if(!tmr&&theme==='light')tmr=setTimeout(fix,400)};
    new MutationObserver(soon).observe(document.documentElement,{subtree:true,childList:true,attributes:true,attributeFilter:['class','style','aria-pressed']});
    window.addEventListener('seq3-theme',soon)}   /* a piece that adds a style sheet later gets its theme copy too */
  const st=document.createElement('style');st.textContent=`
.lm-seg{display:inline-flex;gap:4px}.lm-seg button{width:auto;min-width:56px}
html.t-dark,html.t-dark body{background:#121212}
html.t-light,html.t-light body{background:#f5f5f5}
/* the dice chips are yellow with ink pips: their text colour is set where the mapping can't see the yellow */
html.t-light .chip.dice,html.t-light .chip.dice *{color:#141414!important}
html.t-light .t-onY,html.t-light .t-onY *{color:#141414!important;-webkit-text-fill-color:#141414!important}
/* a chosen button: ink with light text, as BLONDA MASTER marks a chosen switch */
html.t-light body.look-studio .mmenu .dock-set button[aria-pressed="true"],html.t-light body .lm-seg.lm-seg.lm-seg button[aria-pressed="true"]{background:#141414!important;color:#f5f5f5!important;box-shadow:none!important}
html.t-dark body .lm-seg.lm-seg.lm-seg button[aria-pressed="true"]{background:#ffd400!important;color:#141414!important}
/* (v385) a chosen button in the yellow menu is dark with yellow text (it was yellow on yellow, so the chosen look could not be seen) */
body.look-studio .mmenu .dock-set button[aria-pressed="true"]{background:#111211!important;color:#F2C318!important;box-shadow:none!important}
#palBtn{display:none!important}`;document.head.appendChild(st);
  let btn=null;
  function set(t){theme=THEMES.includes(t)?t:'gray';const h=document.documentElement;
    h.classList.toggle('t-dark',theme==='dark');h.classList.toggle('t-light',theme==='light');h.classList.remove('light');
    if(cur())paintRules();try{localStorage.setItem(KEY,theme);localStorage.removeItem('seq3-light')}catch(e){globalThis.__el&&globalThis.__el(e)}
    if(btn)btn.querySelectorAll('button').forEach(b=>{const me=b.dataset.th===theme;b.classList.toggle('on',me);b.setAttribute('aria-pressed',me?'true':'false')});
    try{window.dispatchEvent(new CustomEvent('seq3-theme',{detail:theme}))}catch(e){}}
  /* three buttons where the colour worlds were (palBtn stays hidden: other pieces still write the world's name into it) */
  const pal=document.getElementById('palBtn');
  if(pal){btn=document.createElement('span');btn.id='lmBtn';btn.className='lm-seg';btn.setAttribute('role','group');btn.setAttribute('aria-label','Theme');
    btn.innerHTML=THEMES.map(t=>`<button class="${pal.className}" data-th="${t}">${t}</button>`).join('');pal.after(btn);
    btn.querySelectorAll('button').forEach(b=>b.onclick=()=>{if(b.dataset.th!==theme){set(b.dataset.th);toast(theme+' theme')}})}
  set(theme);window.__theme=set;window.__lightMode=v=>set(v?'light':'gray');
})();
