/* ================= (v413) The synth editor, tidied. One clear top per engine (its colour, its big name, and its own live
   picture from the old sound module), nothing twice, and the end of every engine in one row: voice · out · mix.
   - Bris, SH-101 and Moog: their front panels lose their own card title, track buttons ("play on") and preset arrows –
     the editor's top already has the tracks, PRESET and save sound.
   - out (the engine's own filter / drive / pan / level, which can be modulated) stays; mix keeps tone, echo, space and the
     insert effects (level, pan, drive and filter of the channel are in the mixer).
   - Simple: "starter sound" (which sound) and "shape" (its envelope and tone, 0 % = as the sound is). ================= */
(()=>{const R=document.getElementById('rs');if(!R)return;
  const st=document.createElement('style');st.textContent=`
#rs .rs-top .rs-name,#rs .rs-top .rs-tag{display:none!important}
#rs .rs-hero{position:relative;flex:none!important;display:grid;grid-template-columns:minmax(220px,300px) minmax(0,1fr);gap:18px;align-items:stretch;height:132px;margin:0 0 12px;padding:16px 18px;border-radius:14px;overflow:hidden;
  background:linear-gradient(100deg,color-mix(in srgb,var(--ac,#F2C418) 22%,transparent),color-mix(in srgb,var(--ac,#F2C418) 4%,transparent) 55%,transparent);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--ac,#F2C418) 30%,transparent)}
#rs .rs-hero .rh-l{display:flex;flex-direction:column;justify-content:space-between;min-width:0}
#rs .rs-hero .rh-k{display:flex;align-items:center;gap:8px;font:500 9.5px var(--f-mono);letter-spacing:.12em;text-transform:uppercase;opacity:.7}
#rs .rs-hero .rh-k i{width:9px;height:9px;border-radius:50%;background:var(--ac,#F2C418);box-shadow:0 0 12px var(--ac,#F2C418)}
#rs .rs-hero .rh-n{font:400 40px/1 var(--f-linje,'BLONDA Linje'),var(--f-mono);color:#F5F5F2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#rs .rs-hero .rh-t{font:500 10px var(--f-mono);letter-spacing:.04em;opacity:.6;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#rs .rs-hero .rh-c{position:relative;min-width:0;border-radius:10px;overflow:hidden;background:rgba(0,0,0,.18)}
#rs .rs-hero .rh-c canvas{position:absolute;inset:0;width:100%!important;height:100%!important;max-height:none!important;display:block}
#rs .rs-hero .rh-c canvas[data-off]{display:none}
#rs .rs-eng>.card>.cap,#rs .rs-eng .br-play,#rs .rs-eng .cl-play,#rs .rs-eng .br-nav,#rs .rs-eng .br-cats,#rs .rs-eng .cl-nav,#rs .rs-eng .cl-head{display:none!important}
#rs .rs-eng>.card{box-shadow:none!important;background:none!important;border:0!important;padding-top:0!important}
#rs .rs-eng .rs-vm{flex:0 1 230px!important;min-width:200px}
#rs .rs-eng .rs-vm .rs-row{display:flex;align-items:center;gap:14px;flex-wrap:wrap}
#rs .rs-eng .rs-x-sec{flex:1 1 360px!important}
#rs .rs-eng .rs-chan{flex:1 1 360px!important}
#rs .rs-chan .knob[aria-label="level"],#rs .rs-chan .knob[aria-label="pan"],#rs .rs-chan .knob[aria-label="drive"],#rs .rs-chan .knob[aria-label="filter"]{display:none!important}
#rs .rs-chan .sy-x .ed-sec{display:none!important}
#rs .rs-chan .sy-x .ed-k>.knob{box-shadow:none!important}
#rs .rs-eng .rs-vm .rs-ch>small{display:none!important}
#rs .rs-chan .sy-x .ed-k[data-s="snd"]{--n:3!important}
#rs .rs-chan .sy-x .ed-fx2{display:block!important;margin-top:10px}
#rs .rs-chan .sy-x .ed-fx2 .ed-k[data-s="fx"]{display:none!important}
#rs .rs-chan .sy-x .ed-row{box-shadow:none!important;padding-left:0!important;min-height:0!important}`;document.head.appendChild(st);
  const hero=document.createElement('div');hero.className='rs-hero';hero.innerHTML='<div class="rh-l"><div class="rh-k"><i></i><span class="rh-trk"></span></div><div class="rh-n"></div><div class="rh-t"></div></div><div class="rh-c"></div>';
  const main=R.querySelector('.rs-main');if(main)main.parentNode.insertBefore(hero,main);
  const cvBox=hero.querySelector('.rh-c'),eCv=document.getElementById('engCv'),sCv=document.getElementById('synCv'),homes=[];
  const take=c=>{if(!c||c.parentNode===cvBox)return;homes.push([c,c.parentNode,c.nextSibling]);cvBox.appendChild(c)};
  const give=()=>{while(homes.length){const [c,p,n]=homes.pop();try{p.insertBefore(c,n&&n.parentNode===p?n:null)}catch(e){globalThis.__el&&globalThis.__el(e)}}};
  const cur=()=>{const b=R.querySelector('.rs-trk button.on'),j=b?+b.dataset.j:-1,t=TRACKS[j];return t?{t,e:S.inst[t.id]||'analog'}:null};
  const H={vm:'voice',x:'out',ch:'mix'};
  function paint(){if(!document.body.classList.contains('rs-on'))return;const c=cur();if(!c)return;const D=ENG[c.e]||{};
    hero.querySelector('.rh-n').textContent=c.e==='analog'?'Analog':(D.name||c.e);hero.querySelector('.rh-t').textContent=(D.tag||'').toLowerCase();hero.querySelector('.rh-trk').textContent=c.t.name.toLowerCase();
    take(eCv);take(sCv);const an=c.e==='analog';if(eCv)eCv.toggleAttribute('data-off',an);if(sCv)sCv.toggleAttribute('data-off',!an);
    const h=(q,v)=>{const x=R.querySelector(q);if(x&&x.textContent!==v)x.textContent=v};h('.rs-vm>h5',H.vm);h('.rs-x-sec>h5',H.x);h('.rs-chan>h5',H.ch)}
  try{new MutationObserver(()=>{if(document.body.classList.contains('rs-on'))paint();else give()}).observe(document.body,{attributes:true,attributeFilter:['class']})}catch(e){globalThis.__el&&globalThis.__el(e)}
  try{const eng=R.querySelector('.rs-eng');if(eng)new MutationObserver(()=>paint()).observe(eng,{childList:true})}catch(e){globalThis.__el&&globalThis.__el(e)}
  try{const tr=R.querySelector('.rs-trk');if(tr)new MutationObserver(()=>paint()).observe(tr,{subtree:true,attributes:true,attributeFilter:['class']})}catch(e){globalThis.__el&&globalThis.__el(e)}
})();
/* (v416) Voices (Stämmor) is hidden while it is off – the code stays; a project that has it on still shows the card */
(()=>{const st=document.createElement('style');st.textContent='.card[data-card="stammor"].stm-hid{display:none!important}';document.head.appendChild(st);
  const c=document.querySelector('.card[data-card="stammor"]');if(!c)return;const p=()=>{const on=!!(S.stm&&S.stm.on);c.classList.toggle('stm-hid',!on)};p();setInterval(p,800)})();
