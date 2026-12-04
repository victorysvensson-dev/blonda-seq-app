/* ================= M and S on the module cards (v191): mute and solo right in the card, the very same as in the mixer.
   Starter = its "total" strip · Stämmor = its own strip · Loops = the loop bus · a synth card (Bris, Moog, SH-101 …) = every
   channel that plays that synth right now (the pattern tracks and the Starter layers routed to it). ================= */
(()=>{
  const css=document.createElement('style');css.textContent=`
.card .cap .mms{display:inline-flex;gap:4px;margin:0 6px 0 8px;align-items:center;flex-shrink:0}
/* (v335) one look on every card (a card's own header styles must not change them) */
.card .cap .mms button{width:26px;height:26px;border-radius:50%;border:0;background:rgba(255,255,255,.1);color:inherit;font:600 10px var(--f-mono,monospace);cursor:pointer;display:grid;place-items:center;padding:0;box-shadow:none}
.card .cap .mms button:hover{background:rgba(255,255,255,.18)}
.card .cap .mms button.m.on{background:#FF6B5B;color:#111211}.card .cap .mms button.s.on{background:#F2C318;color:#111211}
.card .cap .mms.none button{opacity:.35}
body.bg-light .card .cap .mms button{background:rgba(17,18,17,.08)}
/* (v334) narrow cards whose header carries its own controls (the pattern's A–D, random kit): those drop to a second row,
   so the title, M / S and the window buttons keep their room */
.card[data-card="grid"]:not(.min),.card[data-card="pads"]:not(.min){container-type:inline-size}
@container (max-width:560px){.card:not(.min) .cap:has(>.gpats,>.kit-cap){flex-wrap:wrap;row-gap:8px}.card:not(.min) .cap>.gpats,.card:not(.min) .cap>.kit-cap{order:9}}`;document.head.appendChild(css);
  const SX={all:40,ack:41,klo:42,sub:43,luft:44};
  const P=()=>{try{return stx()}catch(e){return null}};
  const stxApply=()=>{try{const p=P();if(STX.E&&p)STX.E.apply(p)}catch(e){globalThis.__el&&globalThis.__el(e)}};
  const after=()=>{try{applyAll()}catch(e){globalThis.__el&&globalThis.__el(e)}try{applyBuses()}catch(e){globalThis.__el&&globalThis.__el(e)}try{if(typeof renderSel==='function')renderSel()}catch(e){globalThis.__el&&globalThis.__el(e)}try{save()}catch(e){globalThis.__el&&globalThis.__el(e)}stxApply()};
  /* what a synth card controls: track indexes playing engine e, and Starter layers routed to it */
  function engCh(e){const tr=[],ly=[];TRACKS.forEach((t,i)=>{if(t.mel&&S.inst&&S.inst[t.id]===e)tr.push(i)});
    const p=P();if(p&&p.ls&&p.lay)for(const l in p.ls){const sn=p.ls[l].snd;if(p.lay[l]&&sn==='e:'+e)ly.push(l)}return {tr,ly}}
  const MOD={
    starter:{m:()=>{const p=P();return !!(p&&p.mx&&p.mx.all)},s:()=>soloOn(SX.all),
      tm:()=>{const p=P();if(!p)return;if(!p.mx||typeof p.mx!=='object')p.mx={};p.mx.all=p.mx.all?0:1;after()},ts:()=>{soloTog(SX.all);after()}},
    stammor:{m:()=>!!(window.__stm&&__stm.isMuted()),s:()=>!!(window.__stm&&__stm.isSolo()),tm:()=>window.__stm&&__stm.togMute(),ts:()=>window.__stm&&__stm.togSolo()},
    /* (v338) Orbit (DUNK + the rings) plays on its own: S.orb.mu, solo id 51 (piece 233b) */
    orbit:{m:()=>!!(S.orb&&S.orb.mu),s:()=>soloOn(51),tm:()=>{if(!S.orb||typeof S.orb!=='object')return;S.orb.mu=S.orb.mu?0:1;after()},ts:()=>{soloTog(51);after()}},
    /* (v361) the loops card's S is a module solo (id 52, as Orbit's 51) – with synths solo too both play; the mixer's bus S stays a bus solo */
    loops:{m:()=>!!busOf('lp').mute,s:()=>soloOn(52),tm:()=>{const b=busOf('lp');b.mute=b.mute?0:1;after()},ts:()=>{soloTog(52);after()}}};
  function engMod(e){return {
    none:()=>{const c=engCh(e);return !c.tr.length&&!c.ly.length},
    m:()=>{const c=engCh(e),p=P();const all=[...c.tr.map(i=>!!S.mute[i]),...c.ly.map(l=>!!(p&&p.mx&&p.mx[l]))];return all.length>0&&all.every(Boolean)},
    s:()=>{const c=engCh(e);const all=[...c.tr.map(i=>soloOn(i)),...c.ly.map(l=>soloOn(SX[l]))];return all.length>0&&all.every(Boolean)},
    tm:function(){const c=engCh(e),p=P(),on=!this.m();c.tr.forEach(i=>{S.mute[i]=on?1:0});if(p&&c.ly.length){if(!p.mx||typeof p.mx!=='object')p.mx={};c.ly.forEach(l=>{p.mx[l]=on?1:0})}after()},
    ts:function(){const c=engCh(e),on=!this.s();[...c.tr,...c.ly.map(l=>SX[l])].forEach(i=>{if(soloOn(i)!==on)soloTog(i)});after()}}}
  /* (v334) a group of channels: M mutes them all, S solos them all (on when all of them are) */
  function grpMod(trs){return {
    none:()=>!trs().length,
    m:()=>{const t=trs();return t.length>0&&t.every(i=>!!S.mute[i])},
    s:()=>{const t=trs();return t.length>0&&t.every(i=>soloOn(i))},
    tm:function(){const on=!this.m();trs().forEach(i=>{S.mute[i]=on?1:0});after()},
    ts:function(){const on=!this.s();trs().forEach(i=>{if(soloOn(i)!==on)soloTog(i)});after()}}}
  const idx=f=>TRACKS.map((t,i)=>f(t,i)?i:-1).filter(i=>i>=0);
  const GRP={
    dunk:()=>idx(t=>!t.mel&&String((S.dk||{})[t.id]||'').startsWith('dk:')),   /* the drum tracks DUNK plays */
    drums:()=>idx(t=>!t.mel),
    synths:()=>idx(t=>t.mel),
    sampler:()=>idx(t=>t.mel&&S.inst&&S.inst[t.id]==='msx'),
    sel:()=>{const i=S.sel|0;return TRACKS[i]?[i]:[]},
    syn:()=>{const i=typeof synT==='number'?synT:-1;return TRACKS[i]?[i]:[]}};   /* the synth card edits one synth track */
  const made=[];
  function add(card,mod){if(!card||card.querySelector('.mms'))return;const cap=card.querySelector('.cap');if(!cap)return;const box=cap.querySelector('.cbtns');
    const w=document.createElement('span');w.className='mms';w.innerHTML='<button class="m" title="Mute this module" aria-label="Mute">M</button><button class="s" title="Solo this module" aria-label="Solo">S</button>';
    w.querySelector('.m').onclick=e=>{e.stopPropagation();mod.tm();paint()};w.querySelector('.s').onclick=e=>{e.stopPropagation();mod.ts();paint()};
    w.addEventListener('dblclick',e=>e.stopPropagation());
    /* (v335) a fixed place on every card, open or collapsed: right before the drag handle */
    const grab=cap.querySelector('.grab');if(grab)grab.before(w);else cap.appendChild(w);made.push([w,mod]);
    {const kc=box&&box.querySelector('.kit-cap');if(kc)box.before(kc)}}   /* random kit sits beside the title, not among the window buttons */
  function paint(){made.forEach(([w,mod])=>{if(!w.isConnected)return;let m=false,s=false,n=false;try{m=mod.m();s=mod.s();n=mod.none?mod.none():false}catch(e){globalThis.__el&&globalThis.__el(e)}
    w.querySelector('.m').classList.toggle('on',m);w.querySelector('.s').classList.toggle('on',s);w.classList.toggle('none',n);if(n)w.title='Nothing plays here right now'})}
  function scan(){add(document.querySelector('.card[data-card="starter"]'),MOD.starter);add(document.querySelector('.card[data-card="stammor"]'),MOD.stammor);add(document.querySelector('.card[data-card="loops"]'),MOD.loops);add(document.querySelector('.card[data-card="dunk"]'),MOD.orbit);
    document.querySelectorAll('.card[data-clone]').forEach(c=>add(c,engMod(c.dataset.clone)));
    /* (v334) every other module that makes sound gets its M and S too */
    [['grid','drums'],['pads','drums'],['synths','synths'],['sampler','sampler'],['sound','sel'],['editor','sel'],['knobs','sel'],['steps','sel'],['synth','syn']].forEach(([c,g])=>add(document.querySelector(`.card[data-card="${c}"]`),grpMod(GRP[g])))}
  scan();setTimeout(scan,800);setTimeout(scan,2500);setInterval(paint,300);
  window.__mms={scan,paint,engCh,muted:i=>isMuted(i),anySolo:()=>anySolo()};
})();

