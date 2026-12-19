/* ================= layout: two or three columns (a setting per device — big screens get a third pane) ================= */
/* (v487) visual: how the round modules (Orbit and the Starter) are drawn. Orbit has always been "motion" (rings that light up
   on a hit, glowing dots), the Starter "simple" (thin lines, small dots). The setting makes both follow one of them:
   'simple' | 'motion', or '' = not chosen, each module keeps its own look (as before v487). Kept on this device
   (blonda.visual), not in the project; only how things are drawn, nothing in the sound. Read by 168 (Starter) and 233b (Orbit). */
/* (v488) simple reaches the whole app, not only the two round modules: the body gets vis-simple (vis-motion for motion) and
   - no canvas anywhere draws a glow: the canvases' shadowBlur is held at 0 while simple is chosen (one place instead of
     every drawing routine: scope, synth, piano roll, glitch, idea, Starter, Orbit …);
   - the few glows that are left in the page's styles go (the pattern marker, the playing step, the dice);
   - Orbit is drawn as calmly as the Starter (233b): its rings never light up and the playhead does not flare.
   Nothing but drawing: no sound, nothing saved in a project. */
var VISM;function visMode(){if(VISM===undefined){try{const v=localStorage.getItem('blonda.visual');VISM=v==='simple'||v==='motion'?v:''}catch(e){VISM=''}visBody()}return VISM}
function visBody(){try{document.body.classList.toggle('vis-simple',VISM==='simple');document.body.classList.toggle('vis-motion',VISM==='motion')}catch(e){globalThis.__el&&globalThis.__el(e)}}
try{const CP=CanvasRenderingContext2D.prototype,d=Object.getOwnPropertyDescriptor(CP,'shadowBlur');
  if(d&&d.set&&d.get&&d.configurable)Object.defineProperty(CP,'shadowBlur',{configurable:true,enumerable:d.enumerable,get(){return d.get.call(this)},set(v){d.set.call(this,VISM==='simple'?0:v)}});
  const st=document.createElement('style');st.textContent=`
body.vis-simple .pind{box-shadow:none!important}
body.vis-simple .die i.p{box-shadow:none!important}
body.vis-simple .seqlite.dotm .cells .cell.on.ph{background:rgba(232,230,220,.12)!important;box-shadow:inset 0 0 0 1.5px rgba(232,230,220,.55)!important}
/* (v490) simple: what lights up when it plays (pads in Orbit, Pads, chop and the keyboard's pads, the playing step) does so
   with one plain light tone instead of the track's colour; the small colour mark stays. Motion and not chosen: as before. */
body.vis-simple .pad.hit,body.vis-simple .pad.lit{background:rgba(232,230,220,.14)!important;color:#F5F5F2!important;filter:none!important;box-shadow:inset 0 0 0 1px rgba(232,230,220,.4)!important}
body.vis-simple .pad.hit *,body.vis-simple .pad.lit *{color:inherit!important}
body.vis-simple .pad.lit::after,body.vis-simple .pad.hit::after{background:var(--tc)!important;box-shadow:none!important}
body.vis-simple .chb .ch-pads button.lit{background:rgba(232,230,220,.16)!important;color:#F5F5F2!important}
body.vis-simple .kbp-p.hit{background:rgba(232,230,220,.18)!important;color:#F5F5F2!important}body.vis-simple .kbp-p.hit small{color:rgba(245,245,242,.6)!important}`;document.head.appendChild(st);visMode()}catch(e){globalThis.__el&&globalThis.__el(e)}
function visSet(v){VISM=v==='simple'||v==='motion'?v:'';visBody();try{if(VISM)localStorage.setItem('blonda.visual',VISM);else localStorage.removeItem('blonda.visual')}catch(e){globalThis.__el&&globalThis.__el(e)}try{if(window.stxPaint)stxPaint(true)}catch(e){globalThis.__el&&globalThis.__el(e)}}
/* (v489) touch: big pads are right for a finger and too big for a mouse. 'blonda.touch' = '1' / '0', not set = the device
   decides (a touch screen = on). Off gives the body touch-off, and the pads in Orbit and the Pads card become low rows.
   The phone layout and a card in full screen are left alone. Only layout; kept on this device. */
function touchSet(){try{const v=localStorage.getItem('blonda.touch');return v==='1'||v==='0'?v:''}catch(e){return ''}}
function touchEff(){const v=touchSet();if(v)return v==='1';try{return matchMedia('(any-pointer:coarse)').matches||(navigator.maxTouchPoints|0)>0}catch(e){return true}}
function touchApply(){try{document.body.classList.toggle('touch-off',!touchEff())}catch(e){globalThis.__el&&globalThis.__el(e)}try{dispatchEvent(new Event('resize'))}catch(e){globalThis.__el&&globalThis.__el(e)}}
try{const st=document.createElement('style');st.textContent=`
body.touch-off:not(.mob) #panes .card.dunk:not(.mhero) .ob-pads .pad.dk-pad,body.touch-off:not(.mob) #panes .card[data-card="pads"]:not(.mhero) .pads .pad{aspect-ratio:auto!important;height:58px!important;min-height:0!important}
.set-row button.set-w{width:auto;padding:0 10px}`;document.head.appendChild(st);touchApply()}catch(e){globalThis.__el&&globalThis.__el(e)}
/* (v490) modules: which cards are shown. A list in the settings panel – a lit name is shown, a tap takes the module away or
   brings it back. Kept on this device ('blonda.mods.off', the cards' ids), not in the project: the saved layout (S.layout)
   still holds every card in its place, so a module comes back where it was, and nothing changes for older versions.
   Only the card is hidden: what it plays goes on playing (mute it first if it should be silent). It applies to the cards
   in the columns; a card in full screen or inside the studio is not touched. The list offers the modules that can be
   shown right now (a card that is hidden for its own reasons, like a synth that is not added, is not listed). */
function modsOff(){try{const v=JSON.parse(localStorage.getItem('blonda.mods.off')||'[]');return Array.isArray(v)?v.filter(x=>typeof x==='string'):[]}catch(e){return []}}
function modsApply(){try{const off=new Set(modsOff());document.querySelectorAll('.card[data-card]').forEach(c=>c.classList.toggle('mod-off',off.has(c.dataset.card)));dispatchEvent(new Event('resize'))}catch(e){globalThis.__el&&globalThis.__el(e)}}
function modName(c){const FIX={grid:'pattern',synth:'synth'};if(FIX[c.dataset.card])return FIX[c.dataset.card];   /* their titles show the pattern / the chosen track */
  let t='';try{t=((c.querySelector('.cap .t')||{}).textContent||'').split('·')[0].trim()}catch(e){t=''}return (t||c.dataset.card||'').toLowerCase().slice(0,18)}
try{const st=document.createElement('style');st.textContent=`
#panes .card.mod-off{display:none!important}
.set-mods{display:flex;flex-wrap:wrap;gap:5px;padding:2px 12px 8px}
.set-mods button{height:26px;padding:0 9px;border:0;border-radius:8px;background:rgba(255,255,255,.07);color:rgba(232,230,220,.5);font:10.5px var(--f-mono);cursor:pointer}
.set-mods button.on{background:#E8E6DC;color:#17181A}
.set-pop{max-height:calc(100vh - 90px);overflow:auto}`;document.head.appendChild(st);setTimeout(modsApply,80);setTimeout(modsApply,1200)}catch(e){globalThis.__el&&globalThis.__el(e)}
/* (v489) four columns (a wide Mac window): a fourth pane "extra2" after the third, shown from 1700 px. Like the third it is
   made here, its cards are saved with the layout under its own name (S.layout.extra2 – an older version just ignores that
   key, and a narrower window or a lower setting moves its cards back to the column before it), and its seam can be dragged
   (179 works per number of columns). */
function colsSet(){try{return Math.max(2,Math.min(4,+(localStorage.getItem('blonda.cols')||2)||2))}catch(e){return 2}}
const COLS={el:null,hinge:null,el2:null,hinge2:null,cur:2};
function colsEff(){const s=colsSet();return s>=4&&innerWidth>=1700?4:s>=3&&innerWidth>=1100?3:2}
function colsApply(force){const panes=document.getElementById('panes'),right=document.querySelector('.pane.right');if(!panes||!right)return;
  if(!COLS.el){COLS.hinge=document.createElement('div');COLS.hinge.className='hinge h2';COLS.hinge.setAttribute('aria-hidden','true');
    COLS.el=document.createElement('section');COLS.el.className='pane extra';COLS.el.dataset.pane='extra';right.after(COLS.hinge);COLS.hinge.after(COLS.el);
    /* cards saved in the third pane come back there */
    const ids=S.layout&&S.layout.extra;if(Array.isArray(ids))ids.forEach(id=>{const c=document.querySelector('.card[data-card="'+id+'"]');if(c&&!c.closest('.fullhost'))COLS.el.appendChild(c)});
    COLS.hinge2=document.createElement('div');COLS.hinge2.className='hinge h2 h3';COLS.hinge2.setAttribute('aria-hidden','true');
    COLS.el2=document.createElement('section');COLS.el2.className='pane extra extra2';COLS.el2.dataset.pane='extra2';COLS.el.after(COLS.hinge2);COLS.hinge2.after(COLS.el2);
    const ids2=S.layout&&S.layout.extra2;if(Array.isArray(ids2))ids2.forEach(id=>{const c=document.querySelector('.card[data-card="'+id+'"]');if(c&&!c.closest('.fullhost'))COLS.el2.appendChild(c)})}
  const n=colsEff();if(n===COLS.cur&&!force){panes.classList.toggle('c3',n>=3);panes.classList.toggle('c4',n===4);return}COLS.cur=n;panes.classList.toggle('c3',n>=3);panes.classList.toggle('c4',n===4);
  const cards=p=>[...p.querySelectorAll(':scope>.card')];
  if(n<4)cards(COLS.el2).forEach(c=>(n>=3?COLS.el:right).appendChild(c));
  if(n>=3){if(!cards(COLS.el).length){/* first time: the lower half of the right pane moves over */const rc=cards(right),k=Math.ceil(rc.length/2);rc.slice(k).forEach(c=>COLS.el.appendChild(c))}}
  else cards(COLS.el).forEach(c=>right.appendChild(c));
  if(n===4&&!cards(COLS.el2).length){/* first time: the lower half of the column with the most cards moves over */
    const src=[document.querySelector('.pane.left'),right,COLS.el].filter(Boolean).sort((a,b)=>cards(b).length-cards(a).length)[0],sc=cards(src),k=Math.ceil(sc.length/2);if(sc.length>1)sc.slice(k).forEach(c=>COLS.el2.appendChild(c))}
  try{saveLayout()}catch(e){globalThis.__el&&globalThis.__el(e)}try{renderAll()}catch(e){globalThis.__el&&globalThis.__el(e)}dispatchEvent(new Event('resize'))}
setTimeout(()=>colsApply(true),50);
{let rt=0;addEventListener('resize',()=>{clearTimeout(rt);rt=setTimeout(()=>colsApply(false),150)})}
/* the settings button in the header: columns (and a home for more settings later) */
(()=>{const hx=document.querySelector('header .hx');if(!hx)return;const b=document.createElement('button');b.className='hx-b';b.id='setBtn';b.title='Inställningar';
  b.innerHTML='<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="1.5" y="2.5" width="3.6" height="11" rx=".8"/><rect x="6.2" y="2.5" width="3.6" height="11" rx=".8"/><rect x="10.9" y="2.5" width="3.6" height="11" rx=".8"/></svg>';
  hx.prepend(b);let pop=null;
  const paint=()=>{if(!pop)return;pop.querySelectorAll('[data-vis]').forEach(x=>x.classList.toggle('on',x.dataset.vis===visMode()));pop.querySelector('.set-v').textContent=visMode()==='motion'?'orbit and the starter: rings that light up, glow':visMode()==='simple'?'the whole app: thin lines, calm, no glow':'not chosen: each module has its own look';pop.querySelectorAll('[data-cols]').forEach(x=>x.classList.toggle('on',+x.dataset.cols===colsSet()));pop.querySelector('.set-n').textContent=colsSet()>colsEff()?'the window is too narrow for '+colsSet()+' columns right now – '+colsEff()+' are shown':'';pop.querySelectorAll('[data-touch]').forEach(x=>x.classList.toggle('on',(x.dataset.touch==='1')===touchEff()));pop.querySelector('.set-t').textContent=(touchEff()?'big pads, for a touch screen':'low pads, for mouse and keys')+(touchSet()?'':' · chosen by the device')};
  b.onclick=e=>{e.stopPropagation();if(pop){pop.remove();pop=null;return}pop=document.createElement('div');pop.className='mo-pop set-pop';
    pop.innerHTML='<div class="mo-ph"><b>inställningar</b><small>sparas på den här datorn</small></div><div class="set-row"><span>kolumner</span><button data-cols="2">2</button><button data-cols="3">3</button><button data-cols="4">4</button></div><small class="set-n" data-noi18n></small><div class="set-row" data-noi18n><span>touch</span><button class="set-w" data-touch="0">off</button><button class="set-w" data-touch="1">on</button></div><small class="set-t" data-noi18n></small><div class="set-row" data-noi18n><span>modules</span></div><div class="set-mods" data-noi18n></div><small data-noi18n>tap a name to hide or show the module · hidden modules still play</small><div class="set-row" data-noi18n><span>visual</span><button data-vis="simple" style="width:auto;padding:0 10px">simple</button><button data-vis="motion" style="width:auto;padding:0 10px">motion</button></div><small class="set-v" data-noi18n></small><small class="set-h">dra korten mellan kolumnerna med ⠿</small>';
    document.body.appendChild(pop);const r=b.getBoundingClientRect(),w=pop.offsetWidth;pop.style.top=(r.bottom+8)+'px';pop.style.left=Math.max(8,Math.min(innerWidth-w-8,r.right-w))+'px';
    pop.querySelectorAll('[data-vis]').forEach(x=>x.onclick=()=>{visSet(visMode()===x.dataset.vis?'':x.dataset.vis);paint()});   /* the lit one again = back to each module's own look */
    pop.querySelectorAll('[data-cols]').forEach(x=>x.onclick=()=>{try{localStorage.setItem('blonda.cols',x.dataset.cols)}catch(e){globalThis.__el&&globalThis.__el(e)}colsApply(true);paint();toast(x.dataset.cols==='4'?'Four columns':x.dataset.cols==='3'?'Tre kolumner':'Två kolumner')});
    {const ml=pop.querySelector('.set-mods'),off=new Set(modsOff());
      [...document.querySelectorAll('#panes .card[data-card]')].filter(c=>c.classList.contains('mod-off')||getComputedStyle(c).display!=='none').forEach(c=>{const id=c.dataset.card,x=document.createElement('button');x.textContent=modName(c);x.classList.toggle('on',!off.has(id));
        x.onclick=()=>{const o=new Set(modsOff());if(o.has(id))o.delete(id);else o.add(id);try{localStorage.setItem('blonda.mods.off',JSON.stringify([...o]))}catch(e){globalThis.__el&&globalThis.__el(e)}x.classList.toggle('on',!o.has(id));modsApply();try{renderAll()}catch(e){globalThis.__el&&globalThis.__el(e)}};ml.appendChild(x)})}
    pop.querySelectorAll('[data-touch]').forEach(x=>x.onclick=()=>{try{localStorage.setItem('blonda.touch',x.dataset.touch)}catch(e){globalThis.__el&&globalThis.__el(e)}touchApply();paint()});paint()};
  document.addEventListener('pointerdown',e=>{if(pop&&!pop.contains(e.target)&&e.target!==b&&!b.contains(e.target)){pop.remove();pop=null}})})();

