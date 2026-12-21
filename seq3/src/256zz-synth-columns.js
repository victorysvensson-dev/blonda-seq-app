/* ================= (v519) the full synth screen in columns on a big window =================
   Victory: "i mac i stort fönster så blir det väldigt mycket space här … kanal, synthar till vänster, sen kommer själva synthen
   och sen en kolumn till med presets … lite mer som main".
   From 1500 px wide (and 700 high) the full synth screen (#rs, 188/189 + 256x/256zv) is laid out like the main page's columns:
   - left: the synth tracks (name, the engine each plays) and under them the engines, as lists;
   - middle: the synth itself – its picture and name, then its sections (wrapping in columns), the notes tools;
   - right: the presets as a list, and the modulation links.
   The modulation dock stays at the bottom across the width. A smaller window gets the screen as before.
   How: the parts are moved (not copied) into three columns and put back where they were when the window gets small or the
   screen closes, so every handler and paint (paintAll rewrites their insides) keeps working; nothing else changes – the same
   buttons, the same lists. The track list shows each track's engine (a small line, re-added when 189 repaints the list).
   Connects to: 189 (rs-top, rs-trk, rs-eng-sel, rs-main, rs-side, paintAll), 256x (rs-hero), 256zv (rs-upper, rs-pre),
   256zy / 256zg (sections added to .rs-eng), iPad landscape (≥ 1500 px only on a 13" iPad; it gets the columns too). */
(()=>{const R=document.getElementById('rs');if(!R)return;
  const MINW=1500,MINH=700;
  const st=document.createElement('style');st.textContent=`
#rs.rs-cols-on .rs-upper{display:none!important}
#rs .rs-cols{flex:1 1 auto;min-height:0;display:grid;grid-template-columns:232px minmax(0,1fr) 340px;gap:0;margin-top:6px}
#rs .rs-cols>div{min-height:0;overflow:auto;scrollbar-width:none;padding:0 22px 120px}
#rs .rs-cols>div::-webkit-scrollbar{display:none}
#rs .rs-cols>.rs-cl{padding-left:0;box-shadow:inset -1px 0 0 rgba(232,230,220,.08)}
#rs .rs-cols>.rs-cr{padding-right:0;box-shadow:inset 1px 0 0 rgba(232,230,220,.08)}
#rs .rs-cols .rs-ch5{display:flex;align-items:center;gap:8px;margin:4px 0 10px;font:500 9px var(--f-mono);letter-spacing:.12em;text-transform:uppercase;color:rgba(232,230,220,.5)}
#rs .rs-cols .rs-ch5::after{content:"";flex:1;height:1px;background:rgba(232,230,220,.1)}
#rs .rs-cols .rs-ch5+*{margin-bottom:22px}
/* left: lists */
#rs .rs-cl .rs-trk{background:none!important;padding:0!important;display:flex!important;flex-direction:column;gap:2px;flex-wrap:nowrap!important}
#rs .rs-cl .rs-trk button{width:100%;height:auto!important;min-height:40px;padding:6px 10px!important;justify-content:flex-start;text-align:left;border-radius:0!important;box-shadow:none!important;background:transparent;font:500 11px var(--f-mono)!important;display:grid!important;grid-template-columns:10px minmax(0,1fr);column-gap:10px;align-items:center}
#rs .rs-cl .rs-trk button i{grid-row:1/3}
#rs .rs-cl .rs-trk button small{grid-column:2;font:500 9px var(--f-mono);opacity:.5;letter-spacing:.06em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#rs .rs-cl .rs-trk button:hover{background:rgba(255,255,255,.04)}
#rs .rs-cl .rs-trk button.on{background:#E8E6DC!important;color:#141516!important}
#rs .rs-cl .rs-eng-sel{display:flex!important;flex-direction:column;gap:2px;max-width:none!important;overflow:visible!important;order:0;padding:0!important;background:none!important}
#rs .rs-cl .rs-eng-sel button{width:100%;height:32px!important;justify-content:flex-start;padding:0 10px!important;background:transparent!important;box-shadow:none!important;border-radius:0!important}
#rs .rs-cl .rs-eng-sel button:hover{background:rgba(255,255,255,.04)!important}
#rs .rs-cl .rs-eng-sel button.on{background:#E8E6DC!important;color:#141516!important}
/* middle: the synth */
#rs .rs-cc .rs-hero{height:190px!important;margin:0 0 18px!important;grid-template-columns:minmax(0,260px) minmax(0,1fr)!important}
#rs .rs-cc .rs-hero .rh-n{font-size:52px!important}
#rs .rs-cc .rs-main{display:block!important}
#rs .rs-cc .rs-eng{display:grid!important;grid-template-columns:repeat(auto-fill,minmax(400px,1fr));gap:22px 28px;align-items:start}
#rs .rs-cc .rs-eng>.rs-sec{min-width:0}
#rs .rs-cc .rs-eng>.rs-sec.rs-chan,#rs .rs-cc .rs-eng>.rs-wv,#rs .rs-cc .rs-eng>.rs-md,#rs .rs-cc .rs-eng>.card{grid-column:1/-1}
/* right: presets and links */
#rs .rs-cr .rs-pre{display:block!important;min-width:0;height:auto!important;max-height:none!important;overflow:visible!important}
#rs .rs-cr .rs-pre-h{margin-top:4px}
#rs .rs-cr .rs-pre-l{display:grid!important;grid-template-columns:1fr 1fr;gap:0 10px;max-height:none!important;overflow:visible!important}
#rs .rs-cr .rs-side{display:block!important;overflow:visible!important;margin-top:24px}`;document.head.appendChild(st);
  let cols=null;const HOME=new Map();
  const part=k=>({trk:R.querySelector('.rs-trk'),eng:R.querySelector('.rs-eng-sel'),hero:R.querySelector('.rs-hero'),main:R.querySelector('.rs-main'),pre:R.querySelector('.rs-pre'),side:R.querySelector('.rs-side')})[k];
  const wide=()=>R.classList.contains('show')&&innerWidth>=MINW&&innerHeight>=MINH&&!document.body.classList.contains('mob');
  function put(el,into){if(!el)return;if(!HOME.has(el)){const ph=document.createComment('rs-home');el.before(ph);HOME.set(el,ph)}into.appendChild(el)}
  function head(into,t){const h=document.createElement('div');h.className='rs-ch5';h.textContent=t;into.appendChild(h)}
  function on(){if(cols)return;const top=R.querySelector('.rs-top');if(!top||!part('main'))return;
    cols=document.createElement('div');cols.className='rs-cols';cols.innerHTML='<div class="rs-cl"></div><div class="rs-cc"></div><div class="rs-cr"></div>';
    const [L,C,Rt]=cols.children;top.after(cols);
    head(L,'tracks');put(part('trk'),L);head(L,'engines');put(part('eng'),L);
    put(part('hero'),C);put(part('main'),C);
    put(part('pre'),Rt);   /* it has its own "presets" head */put(part('side'),Rt);
    R.classList.add('rs-cols-on');tag()}
  function off(){if(!cols)return;HOME.forEach((ph,el)=>{if(ph.parentNode)ph.replaceWith(el)});HOME.clear();cols.remove();cols=null;R.classList.remove('rs-cols-on');
    R.querySelectorAll('.rs-trk button small.rs-en').forEach(x=>x.remove())}
  /* the engine each track plays, under its name (189 rewrites the list: added again) */
  function tag(){if(!cols)return;const b=R.querySelectorAll('.rs-trk button[data-j]');b.forEach(x=>{if(x.querySelector('small.rs-en'))return;const t=TRACKS[+x.dataset.j];if(!t)return;const e=S.inst[t.id]||'analog';
    const s=document.createElement('small');s.className='rs-en';s.textContent=(ENG[e]?ENG[e].name:e).toLowerCase();x.appendChild(s)})}
  function apply(){try{if(wide())on();else off();tag()}catch(e){globalThis.__el&&globalThis.__el(e)}}
  addEventListener('resize',apply);
  try{new MutationObserver(apply).observe(R,{attributes:true,attributeFilter:['class']})}catch(e){globalThis.__el&&globalThis.__el(e)}
  try{new MutationObserver(()=>{if(cols)tag()}).observe(R,{childList:true,subtree:true})}catch(e){globalThis.__el&&globalThis.__el(e)}
  apply();
  window.__rsCols={apply,get on(){return !!cols}};
})();
