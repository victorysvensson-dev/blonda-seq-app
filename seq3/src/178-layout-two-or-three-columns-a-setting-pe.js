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
body.vis-simple .seqlite.dotm .cells .cell.on.ph{box-shadow:inset 0 0 0 1.5px color-mix(in srgb,var(--tc) 70%,#fff)!important}`;document.head.appendChild(st);visMode()}catch(e){globalThis.__el&&globalThis.__el(e)}
function visSet(v){VISM=v==='simple'||v==='motion'?v:'';visBody();try{if(VISM)localStorage.setItem('blonda.visual',VISM);else localStorage.removeItem('blonda.visual')}catch(e){globalThis.__el&&globalThis.__el(e)}try{if(window.stxPaint)stxPaint(true)}catch(e){globalThis.__el&&globalThis.__el(e)}}
function colsSet(){try{return +(localStorage.getItem('blonda.cols')||2)}catch(e){return 2}}
const COLS={el:null,hinge:null,cur:2};
function colsEff(){return colsSet()===3&&innerWidth>=1100?3:2}
function colsApply(force){const panes=document.getElementById('panes'),right=document.querySelector('.pane.right');if(!panes||!right)return;
  if(!COLS.el){COLS.hinge=document.createElement('div');COLS.hinge.className='hinge h2';COLS.hinge.setAttribute('aria-hidden','true');
    COLS.el=document.createElement('section');COLS.el.className='pane extra';COLS.el.dataset.pane='extra';right.after(COLS.hinge);COLS.hinge.after(COLS.el);
    /* cards saved in the third pane come back there */
    const ids=S.layout&&S.layout.extra;if(Array.isArray(ids))ids.forEach(id=>{const c=document.querySelector('.card[data-card="'+id+'"]');if(c&&!c.closest('.fullhost'))COLS.el.appendChild(c)})}
  const n=colsEff();if(n===COLS.cur&&!force){panes.classList.toggle('c3',n===3);return}COLS.cur=n;panes.classList.toggle('c3',n===3);
  const cards=p=>[...p.querySelectorAll(':scope>.card')];
  if(n===3){if(!cards(COLS.el).length){/* first time: the lower half of the right pane moves over */const rc=cards(right),k=Math.ceil(rc.length/2);rc.slice(k).forEach(c=>COLS.el.appendChild(c))}}
  else cards(COLS.el).forEach(c=>right.appendChild(c));
  try{saveLayout()}catch(e){globalThis.__el&&globalThis.__el(e)}try{renderAll()}catch(e){globalThis.__el&&globalThis.__el(e)}dispatchEvent(new Event('resize'))}
setTimeout(()=>colsApply(true),50);
{let rt=0;addEventListener('resize',()=>{clearTimeout(rt);rt=setTimeout(()=>colsApply(false),150)})}
/* the settings button in the header: columns (and a home for more settings later) */
(()=>{const hx=document.querySelector('header .hx');if(!hx)return;const b=document.createElement('button');b.className='hx-b';b.id='setBtn';b.title='Inställningar';
  b.innerHTML='<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="1.5" y="2.5" width="3.6" height="11" rx=".8"/><rect x="6.2" y="2.5" width="3.6" height="11" rx=".8"/><rect x="10.9" y="2.5" width="3.6" height="11" rx=".8"/></svg>';
  hx.prepend(b);let pop=null;
  const paint=()=>{if(!pop)return;pop.querySelectorAll('[data-vis]').forEach(x=>x.classList.toggle('on',x.dataset.vis===visMode()));pop.querySelector('.set-v').textContent=visMode()==='motion'?'orbit and the starter: rings that light up, glow':visMode()==='simple'?'the whole app: thin lines, calm, no glow':'not chosen: each module has its own look';pop.querySelectorAll('[data-cols]').forEach(x=>x.classList.toggle('on',+x.dataset.cols===colsSet()));pop.querySelector('.set-n').textContent=colsSet()===3&&innerWidth<1100?'fönstret är för smalt för tre just nu – två visas':''};
  b.onclick=e=>{e.stopPropagation();if(pop){pop.remove();pop=null;return}pop=document.createElement('div');pop.className='mo-pop set-pop';
    pop.innerHTML='<div class="mo-ph"><b>inställningar</b><small>sparas på den här datorn</small></div><div class="set-row"><span>kolumner</span><button data-cols="2">2</button><button data-cols="3">3</button></div><small class="set-n"></small><div class="set-row" data-noi18n><span>visual</span><button data-vis="simple" style="width:auto;padding:0 10px">simple</button><button data-vis="motion" style="width:auto;padding:0 10px">motion</button></div><small class="set-v" data-noi18n></small><small class="set-h">dra korten mellan kolumnerna med ⠿</small>';
    document.body.appendChild(pop);const r=b.getBoundingClientRect(),w=pop.offsetWidth;pop.style.top=(r.bottom+8)+'px';pop.style.left=Math.max(8,Math.min(innerWidth-w-8,r.right-w))+'px';
    pop.querySelectorAll('[data-vis]').forEach(x=>x.onclick=()=>{visSet(visMode()===x.dataset.vis?'':x.dataset.vis);paint()});   /* the lit one again = back to each module's own look */
    pop.querySelectorAll('[data-cols]').forEach(x=>x.onclick=()=>{try{localStorage.setItem('blonda.cols',x.dataset.cols)}catch(e){globalThis.__el&&globalThis.__el(e)}colsApply(true);paint();toast(x.dataset.cols==='3'?'Tre kolumner':'Två kolumner')});paint()};
  document.addEventListener('pointerdown',e=>{if(pop&&!pop.contains(e.target)&&e.target!==b&&!b.contains(e.target)){pop.remove();pop=null}})})();

