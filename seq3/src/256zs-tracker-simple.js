/* ================= Studio tracker: full | simple (v486) =================
   The studio's tracker (185) is the big Renoise-style editor. The idea screen has a much simpler one (200 / 201): the six
   drums and the Starter's chord · sub · top, one bar at a time. Victory wants that simple one in the studio as well, with
   both to choose from. A switch in the tracker's top row: full | simple.

   Connections (checked before building):
   - It is the idea tracker itself, not a copy of its code: 200's trkView makes a second view (through __duo.trk) with its
     own bar / follow state. Both views read and write the same things – the drums in S.pats[S.pat], the Starter's own edit
     layer (P.ed / P.custom) – so nothing new is saved, old projects are untouched and undo works as for the idea tracker
     (the studio's ↶ ↷ stay in the top row). The sound is not touched, so nothing changes for the native engine.
   - Looks: the idea tracker's styles are written for ".duo …". They are read once from the page's style sheets and added
     again for ".tqs …" (the rules that hold for the idea box with its tracker open), so the two always look the same,
     also after the idea's styles change. Only the frame is the studio's own (the tracker card).
   - 185 keeps running underneath (its render / live loop); it is only hidden. Its keys (notes, cursor) are stopped while
     simple shows, so nothing is typed into a grid that cannot be seen. Full screen (⤢) and the tracker | steps switch work
     as before. The choice is remembered (blonda.trk.simple); a new install starts in full, as before.
   - It shows the pattern that plays (S.pat), like idea; the full tracker's scene title is hidden in simple.
   - iPad / Mac / phone: the card's size decides; the rows share the height and scroll if the card is very low. */
(()=>{const D=document.getElementById('daw'),T=D&&D.querySelector('.tq'),K=window.__duo&&window.__duo.trk,src=document.querySelector('.duo .d-trk');
  if(!D||!T||!K||!src)return;const top=T.querySelector('.tq-top');if(!top)return;
  const LS='blonda.trk.simple';let on=(()=>{try{return localStorage.getItem(LS)==='1'}catch(e){return false}})();
  const st=document.createElement('style');st.textContent=`
.tqs{display:none;flex:1;min-height:0;min-width:0;overflow:auto;scrollbar-width:thin;padding:6px 10px 10px}
.daw.tqsimple .tq>.tqs{display:flex}
.daw.tqsimple .tq>:not(.tq-top):not(.tqs){display:none!important}
.daw.tqsimple .tq-top>:not(.tq-sm):not([data-u]):not([data-fs]){display:none!important}
.daw.tqsimple .tq-top>[data-fs]{margin-left:auto}
.tq-top .tq-sm{display:inline-flex;padding:2px;margin-right:6px;border-radius:var(--dk-r);box-shadow:inset 0 0 0 1px rgba(var(--dk-ink),.14)}
.tq-top .tq-sm button{box-shadow:none!important;background:none!important;color:rgba(var(--dk-ink),.55)}
body .daw .tq .tq-top .tq-sm button.sm-on{background:rgb(var(--dk-ink))!important;color:var(--dk-on)!important}
.tq .tqs .d-r{min-height:13px}
.tq .tqs>.d-trk{display:flex!important;flex:1;min-width:0;min-height:296px;width:100%;max-width:820px;margin:0 auto;background:none!important;box-shadow:none!important;border-radius:0!important;padding:8px 4px 4px!important}`;
  document.head.appendChild(st);
  const sw=document.createElement('span');sw.className='tq-sm';   /* not .tq-seg: 185 owns that class's "on" (1 bar | 4 bars) */
  sw.setAttribute('data-noi18n','');
  sw.innerHTML='<button data-sm="0" title="The full tracker: every track, notes, volume and fx">full</button><button data-sm="1" title="The simple tracker from idea: the drums and the Starter\'s chord, sub and top">simple</button>';
  top.insertBefore(sw,top.firstChild);
  const host=document.createElement('div');host.className='tqs';host.innerHTML='<div class="d-trk">'+src.innerHTML+'</div>';host.querySelector('.d-tr').innerHTML='';T.appendChild(host);
  const state={bar:0,fol:true,key:'',row:-1};
  const vis=()=>on&&!D.hidden&&D.classList.contains('clipv')&&D.classList.contains('tqon')&&host.offsetParent!==null;
  K.view(host.firstChild,vis,state);
  /* the idea tracker's looks, for .tqs: every ".duo… .d-x" rule that holds for the idea box with its tracker open */
  let cssDone=false;const HAS=new Set(['box','boxw','trk']),CLS=/\.d-(?:trk|th|bars|fol|tc|tr|r|tf)(?![\w-])/;
  function conv(sel){const out=[];
    for(const part of sel.split(/,(?![^()]*\))/)){const p=part.trim(),m=/^(.*?)\.duo((?:\.[\w-]+|:not\(\.[\w-]+\))*)\s+(\.d-.*)$/.exec(p);
      if(!m||!CLS.test(m[3])||/\.duo/.test(m[3]))continue;let ok=true;
      (m[2].match(/\.[\w-]+|:not\(\.[\w-]+\)/g)||[]).forEach(t=>{if(t[0]==='.'){if(!HAS.has(t.slice(1)))ok=false}else if(HAS.has(t.slice(6,-1)))ok=false});
      if(ok)out.push(m[1]+'.tqs '+m[3])}
    return out.join(',')}
  function walk(rules,wrap,acc){for(const r of rules){
    if(r.type===1){if(r.selectorText&&r.selectorText.includes('.duo')&&CLS.test(r.selectorText)){const s=conv(r.selectorText);if(s)acc.push(wrap(s+'{'+r.style.cssText+'}'))}}
    else if(r.type===4&&r.cssRules)walk(r.cssRules,x=>wrap('@media '+r.conditionText+'{'+x+'}'),acc)}}
  function cloneCss(){if(cssDone)return;cssDone=true;const acc=[];
    for(const sh of document.styleSheets){let rules=null;try{rules=sh.cssRules}catch(e){rules=null}if(rules)try{walk(rules,x=>x,acc)}catch(e){globalThis.__el&&globalThis.__el(e)}}
    const c=document.createElement('style');c.textContent=acc.join('\n');document.head.insertBefore(c,st)}
  function set(v){on=!!v;try{localStorage.setItem(LS,on?'1':'0')}catch(e){globalThis.__el&&globalThis.__el(e)}
    D.classList.toggle('tqsimple',on);sw.querySelectorAll('button').forEach(b=>b.classList.toggle('sm-on',(b.dataset.sm==='1')===on));
    if(on){cloneCss();state.key='';lk=''}else setTimeout(()=>{try{dispatchEvent(new Event('resize'))}catch(e){globalThis.__el&&globalThis.__el(e)}},40)}
  sw.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;e.stopPropagation();set(b.dataset.sm==='1')});
  /* the full tracker's keys rest while simple shows (space, esc and ⌘ / ctrl shortcuts go on as usual) */
  addEventListener('keydown',e=>{if(!on||!D.classList.contains('tqsimple')||!T.contains(e.target))return;if(e.metaKey||e.ctrlKey||e.altKey||e.code==='Space'||e.key==='Escape')return;e.stopImmediatePropagation()},true);
  /* painting: when the step, the pattern or play / stop changes, and a few times a second for changes made elsewhere */
  let lk='',lt=0;const tick=()=>{requestAnimationFrame(tick);if(!on)return;if(!vis()){lk='';return}
    const g=playing&&window.__visG?__visG():-1,k=(playing?1:0)+':'+g+':'+S.pat,now=performance.now();
    if(k!==lk||now-lt>300){const first=lk==='';lk=k;lt=now;try{K.paint(first)}catch(e){globalThis.__el&&globalThis.__el(e)}}};
  set(on);requestAnimationFrame(tick);
  window.__tqSimple={set,on:()=>on};
})();
