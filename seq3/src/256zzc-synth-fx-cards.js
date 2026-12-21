/* ================= (v523) the track's effects as cards in the full synth screen =================
   Victory: "går det att få fx att lägga sig här, man ser att dom är där, men mer så som dom ser ut i fx".
   In the full synth screen (#rs) the track's insert effects were small name buttons (tape · overdrive · room · + fx, 256q) that
   opened the fx window. Now the same cards as in the fx window (name in the top line, on/bypass, ◀ ▶ ✕, every knob) sit in an
   "fx" section of their own right after the mix section, with an "add effect" tile that opens the effect list in place.
   How: 213 builds its cards with cardsInto(box,target,rack,after) – the fx window and this section share that one function, so a
   card here is the fx window's card (same knobs, same __rkView pictures, same save/undo through changed()). The fx window's
   studio look (214, scoped to .pq-ov) is copied once to this section by rewriting those CSS rules' scope, so the look follows any
   later change in 214 by itself; the section takes the same look classes (studio / dots) as the fx window.
   Connects to / checked:
   - the rack (S.fx…, 213 arrOf / changed): nothing new is saved; adding, moving, removing and bypass go through the same calls as
     the fx window, so saved projects, undo, the native engine (changed → rebuild / NATIVE fx) and the mixer's fx slots (256n)
     stay as they were. The fx window and this section repaint each other's changes (a 300 ms check of the rack: structure →
     rebuild, on/bypass → state, values → knob refresh, never while a knob is being turned).
   - 256q's small synth card keeps its name buttons; only inside #rs they are hidden (the cards replace them).
   - 256zz columns: the section spans the middle column like the mix section and comes after it (order:1); in the smaller screen it takes a full row and the
     cards wrap (no sideways scroll inside the page's scroll). iPhone: one card per row.
   - track rename (v518): the target name comes from 213 tgName → the track's own name. */
(()=>{const R=document.getElementById('rs');if(!R)return;
  const TI=()=>{const i=typeof synT==='number'?synT:S.sel;return TRACKS[i]&&TRACKS[i].mel?i:TRACKS.findIndex(t=>t.mel)};
  /* the fx window's look, re-scoped to this section */
  let cssDone=false;
  function copyLook(){if(cssDone)return;cssDone=true;const out=[];
    const scope=sel=>sel.replace(/\.pq-ov(?![\w-])/g,'.rs-fxc');
    const walk=rules=>{for(const r of rules){try{
      if(r.cssRules&&r.media){const inner=[];const save=out.length;walk(r.cssRules);const got=out.splice(save);if(got.length)out.push('@media '+r.media.mediaText+'{'+got.join('\n')+'}');continue}
      if(!r.selectorText||r.selectorText.indexOf('.pq-ov')<0)continue;if(!/rk-|\.dk/.test(r.selectorText))continue;
      out.push(scope(r.selectorText)+'{'+r.style.cssText+'}')}catch(e){}}};
    for(const sh of document.styleSheets){try{walk(sh.cssRules)}catch(e){}}
    const st=document.createElement('style');st.textContent=out.join('\n');document.head.appendChild(st)}
  const st=document.createElement('style');st.textContent=`
#rs .rs-chan .sy-x .ed-row{display:none!important}
#rs .rs-eng>.rs-fxc{order:1;flex:1 1 100%;min-width:0;grid-column:1/-1;--dm-bg:#1B1B1C;--dm-ink:#E8E6E0;--dm-dim:rgba(232,230,224,.5);--dm-edge:#55555A;--dm-led:#FF3B30;color:var(--dm-ink)}
#rs .rs-fxc .rk-chain{flex-wrap:wrap;overflow:visible;min-height:0;padding-top:12px;gap:18px 14px}
#rs .rs-fxc .rk-card{min-width:250px;max-width:none;flex:0 1 auto}
#rs .rs-fxc .rk-addc{min-height:150px;flex:0 0 130px;color:var(--dm-dim)}
#rs .rs-fxc .rk-lib{margin-top:14px;grid-template-columns:repeat(auto-fill,minmax(150px,1fr))}
#rs .rs-fxc .rk-empty{display:none}
@media (max-width:600px){#rs .rs-fxc .rk-card{flex:1 1 100%;min-width:0}#rs .rs-fxc .rk-k{grid-template-columns:repeat(4,minmax(0,1fr))}}`;document.head.appendChild(st);
  const sec=document.createElement('section');sec.className='rs-sec rs-fxc';sec.innerHTML='<h5>fx</h5><div class="rk-chain"></div><div class="rk-lib" hidden></div>';
  const chain=sec.querySelector('.rk-chain'),lib=sec.querySelector('.rk-lib');let libOpen=false,sKey='',vKey='',tg='';
  function look(){const b=document.body.classList;sec.classList.toggle('dots',b.contains('look-dots'));sec.classList.toggle('studio',b.contains('look-studio')||(b.contains('daw-on')&&!b.contains('look-dots')))}
  function bg(){let el=sec.parentNode;while(el&&el!==document.documentElement){const c=getComputedStyle(el).backgroundColor;if(c&&c!=='transparent'&&!/rgba\(.*,\s*0\)$/.test(c)){sec.style.setProperty('--dm-bg',c);return}el=el.parentNode}}
  function fillLib(r){if(lib.childElementCount)return;
    lib.innerHTML=Object.keys(r.CAT).map(c=>`<div class="rk-cat" style="--cc:${r.CAT[c].c}"><b>${r.CAT[c].n}</b>${r.ORDER.filter(t=>r.DEFS[t].cat===c).map(t=>`<button data-t="${t}">${r.DEFS[t].n}</button>`).join('')}</div>`).join('');
    lib.addEventListener('click',ev=>{const b=ev.target.closest('button[data-t]');if(!b||!tg)return;const e=window.__rk.addFx(tg,b.dataset.t);if(e){libOpen=false;build()}})}
  function build(){const r=window.__rk;if(!r||!r.cardsInto)return;const t=TRACKS[TI()];if(!t)return;tg='c:'+t.id;const A=r.arrOf(tg);
    chain.innerHTML='';r.cardsInto(chain,tg,A,full=>{if(full)build();else r.cardState(chain,A)});
    const add=document.createElement('button');add.className='rk-addc';add.innerHTML='<b>+</b><span>add effect</span>';add.hidden=A.length>=r.MAX;add.onclick=()=>{libOpen=!libOpen;lib.hidden=!libOpen};chain.appendChild(add);
    r.cardState(chain,A);fillLib(r);lib.hidden=!libOpen;sKey=key(A);vKey=vals(A);r.paint&&r.paint()}
  const key=A=>tg+'|'+A.map(e=>e.id+':'+e.t+':'+(e.p&&e.p.sync)).join(',');
  const vals=A=>JSON.stringify(A.map(e=>[e.on,e.p]));
  /* appended once; CSS order puts it after the mix section (256v keeps .rs-chan as the last child, so moving it would fight that) */
  function place(){const eng=R.querySelector('.rs-eng');if(eng&&sec.parentNode!==eng)eng.appendChild(sec)}
  function tick(){if(!document.body.classList.contains('rs-on')){if(sec.parentNode)sec.remove();return}
    const r=window.__rk;if(!r||!r.cardsInto)return;copyLook();place();look();
    const t=TRACKS[TI()];if(!t)return;const A=r.arrOf('c:'+t.id);
    if(!sec.isConnected)return;if('c:'+t.id!==tg||key(A)!==sKey){bg();build();return}
    const v=vals(A);if(v!==vKey&&!sec.querySelector('.dk.active')){vKey=v;r.cardState(chain,A);chain.querySelectorAll('.rk-card .dk').forEach(k=>k.refresh&&k.refresh())}}
  setInterval(()=>{try{tick()}catch(e){globalThis.__el&&globalThis.__el(e)}},300);
  try{new MutationObserver(()=>{try{tick()}catch(e){}}).observe(document.body,{attributes:true,attributeFilter:['class']})}catch(e){}
})();
