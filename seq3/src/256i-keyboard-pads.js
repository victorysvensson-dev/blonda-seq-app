/* ================= (v374) PADS in the keyboard: the same keyboard button, a "pads" switch in its bar. Instead of the piano
   it shows pads for the pattern: one per drum track in use (as the pattern's pads: tap plays, while recording it is written
   into the pattern), or, for a chopped track, one per part (tap plays the part; while recording the part is written into the
   step). Choose the source at the top left: drums, or "chop · <track>" for each chopped track. Rec and play sit in the bar too,
   so you can play and record without leaving the pads. Saved per project (S.kb.pads, S.kb.padsrc). ================= */
(()=>{const kb=$('#kb'),bar=kb&&kb.querySelector('.kb-bar'),keys=$('#kbKeys');if(!kb||!bar||!keys)return;
  const st=document.createElement('style');st.textContent=`
#kb .kb-t.kbp-sw.on{background:#E8E6DC;color:#141516}
#kb.kbpads #kbKeys{display:none!important}

.kbp{display:none;padding:0 0 10px;box-sizing:border-box}
.kbp-g{gap:3px!important}
#kb.kbpads .kb-trk:not(.kbp-trk),#kb:not(.kbpads) .kbp-trk,#kb.kbpads .kx{display:none!important}
.kbp-kit{display:none;align-items:center;gap:8px;margin:0 0 10px;height:58px;box-shadow:inset 0 0 0 1px #2A2B2D;background:#141516;padding:0 8px 0 0}#kb.kbpads .kbp-kit{display:flex}
.kbp-kit .kk-a{width:34px;height:100%;border:0;background:#1C1D1F;color:#F5F5F2;font-size:16px;cursor:pointer}
.kbp-kit .kk-m{flex:1;min-width:0;display:flex;flex-direction:column;gap:3px;padding:0 6px}.kbp-kit small{font:500 9px var(--f-mono);letter-spacing:.12em;text-transform:uppercase;opacity:.5}
.kbp-kit b{font:500 14px var(--f-mono);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.kbp-kit .kk-b{font:500 10.5px var(--f-mono);height:30px;padding:0 12px;border:0;background:transparent;color:#F5F5F2;box-shadow:inset 0 0 0 1px #373738;cursor:pointer;white-space:nowrap}
.kbp-src button{font:500 10px var(--f-mono);height:24px;padding:0 10px;border:0;border-radius:4px;background:transparent;color:#F5F5F2;box-shadow:inset 0 0 0 1px #373738;cursor:pointer;display:inline-flex;align-items:center;gap:6px}
.kbp-src button i{width:6px;height:6px;border-radius:50%;background:var(--c,#888)}.kbp-src button.on{background:#E8E6DC;color:#141516;box-shadow:none}
.kbp-p b{position:absolute;left:9px;bottom:7px;right:9px}.kbp-p small{display:none}
.kbp-p i{box-shadow:0 0 0 1px rgba(20,21,22,.3)}
.kbp-hint{font:500 9.5px var(--f-mono);opacity:.5;align-self:center;padding:0 8px;white-space:nowrap}
#kb.kbpads .kbp{display:block}
.kbp-top{display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-bottom:8px;font-family:var(--f-mono)}
.kbp-src{display:flex;gap:4px;flex-wrap:wrap;flex:1;min-width:0}
.kbp-b{height:30px;padding:0 10px;border:0;border-radius:0;background:transparent;color:#F5F5F2;box-shadow:inset 0 0 0 1px #373738;font:500 10.5px var(--f-mono);letter-spacing:.04em;cursor:pointer;white-space:nowrap}
.kbp-b.on{background:#E8E6DC;color:#141516;box-shadow:none}
.kbp-b.kbp-rec{display:inline-flex;align-items:center;gap:6px}.kbp-b.kbp-rec i{width:8px;height:8px;border-radius:50%;background:#E5484D}
.kbp-b.kbp-rec.on{background:#E5484D;color:#fff}.kbp-b.kbp-rec.on i{background:#fff}
.kbp-b.ply svg{width:10px;height:10px;fill:currentColor;vertical-align:-1px}
.kbp-g{display:grid;grid-template-columns:repeat(var(--c,8),minmax(0,1fr));gap:6px}
.kbp-p{position:relative;height:var(--h,64px);border:0;border-radius:0 0 6px 6px;background:#ECEAE3;box-shadow:inset 0 0 0 1px #2A2B2D;color:#141516;font:500 11px var(--f-mono);text-align:left;padding:8px 9px;cursor:pointer;touch-action:none;-webkit-user-select:none;user-select:none;transition:background .08s}
.kbp-p b{font-weight:500;display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.kbp-p i{position:absolute;right:8px;top:9px;width:7px;height:7px;border-radius:50%;background:var(--tc,#888)}
.kbp-p small{position:absolute;left:9px;bottom:7px;font-size:9px;color:rgba(20,21,22,.45)}
.kbp-p.hit{background:#F2C418;color:#111211;box-shadow:none}.kbp-p.hit small{color:rgba(17,18,17,.6)}
.kbp-p.lit{box-shadow:inset 0 0 0 1px #F2C418}
.kbp-none{font:500 10px var(--f-mono);color:rgba(245,245,242,.5);padding:14px 2px}`;document.head.appendChild(st);

  /* the switch in the bar, before midi */
  const sw=document.createElement('button');sw.className='kb-t kbp-sw';sw.id='kbPads';sw.textContent='pads';sw.title='Pads for the pattern instead of the piano';
  const midi=$('#kbMidi');bar.insertBefore(sw,midi||bar.querySelector('.kb-x'));
  const box=document.createElement('div');box.className='kbp';box.id='kbPadsBox';keys.after(box);
  /* (v409) the pads keep the keyboard's look: the source sits where the track tabs are (drums, chop · <track>), and the pads take
     the place and height of the piano and its sound strip */
  /* (v414) in pads: the drums / chops take the place of the synth tracks on the left, and the kit (with save) the place of the
     sound and its presets; everything else in the bar stays. Pads count like a drum machine: 1–8 in the bottom row, 9–16 above */
  const tabs=document.createElement('div');tabs.className='kb-trk kbp-trk';bar.insertBefore(tabs,bar.firstChild);let keysH=0;
  const kitBar=document.createElement('div');kitBar.className='kbp-kit';kitBar.innerHTML='<button class="kk-a" data-d="-1">‹</button><div class="kk-m"><small>kit · drums</small><b class="kk-n">kit</b></div><button class="kk-a" data-d="1">›</button><button class="kk-b" data-a="rnd">random kit</button><button class="kk-b" data-a="save">save kit</button>';
  {const kx=kb.querySelector('.kx');if(kx)kx.after(kitBar);else box.before(kitBar)}

  const K=()=>{if(!S.kb||typeof S.kb!=='object')S.kb={};return S.kb};
  const chopped=()=>(typeof trkDrums==='function'?trkDrums():[]).filter(i=>{const C=typeof chopOf==='function'&&chopOf(TRACKS[i].id);return C&&C.cuts&&C.cuts.length});
  function src(){const s=K().padsrc;if(s&&s!=='drums'){const i=TRACKS.findIndex(t=>t.id===s);if(i>=0&&chopped().includes(i))return i}return -1}
  const PLAY='<svg viewBox="0 0 10 10"><path d="M2 1v8l7-4z"/></svg>',STOP='<svg viewBox="0 0 10 10"><path d="M2 2h6v6H2z"/></svg>';

  function paint(){if(!kb.classList.contains('kbpads')&&!kb.hidden){const kk=keys.getBoundingClientRect().height;if(kk>40)keysH=kk}const on=!!K().pads;kb.classList.toggle('kbpads',on);sw.classList.toggle('on',on);if(!on){box.innerHTML='';return}
    const ci=src(),ch=chopped(),w=box.clientWidth||kb.clientWidth||800;
    let tb=`<button data-src="drums" class="${ci<0?'on':''}" style="--c:#F2C418"><i></i><span>drums</span></button>`;
    ch.forEach(i=>{tb+=`<button data-src="${TRACKS[i].id}" class="${ci===i?'on':''}" style="--c:${trkCol?trkCol(i):'#888'}"><i></i><span>chop · ${esc(lbl(i))}</span></button>`});
    if(!ch.length)tb+='<span class="kbp-hint">no chops yet</span>';
    tabs.innerHTML=tb;kitBar.querySelector('.kk-n').textContent=(window.__kits&&__kits.name())||'kit';let h='';   /* (v377) rec and play live in the top menu, which stays in view */
    let pads=[];
    if(ci<0)pads=(typeof trkDrums==='function'?trkDrums():[]).map(i=>({i,name:lbl(i),col:trkCol?trkCol(i):'',sub:''}));
    else{const C=chopOf(TRACKS[ci].id);pads=C.cuts.map((_,k)=>({i:ci,k,name:String(k+1),col:trkCol?trkCol(ci):'',sub:lbl(ci)}))}
    const cols=w>=760?8:4,rows=Math.ceil(pads.length/cols)||1,H=Math.max(80,(keysH||Math.min(innerHeight*.3,200))-30),ph=Math.max(40,Math.floor((H-(rows-1)*3)/rows));
    h+=pads.length?`<div class="kbp-g" style="--c:${cols};--h:${ph}px">`+pads.map((p,n)=>`<button class="kbp-p" data-n="${n}" style="--tc:${p.col};grid-row:${rows-Math.floor(n/cols)};grid-column:${n%cols+1}"><b>${esc(p.name)}</b>${p.k==null?'<i></i>':''}<small>${esc(p.sub)}</small></button>`).join('')+'</div>'
      :'<div class="kbp-none">no drum tracks</div>';
    box.innerHTML=h;
    tabs.querySelectorAll('[data-src]').forEach(b=>b.onclick=()=>{K().padsrc=b.dataset.src;save();paint()});
    kitBar.onclick=e=>{const b=e.target.closest('button');if(!b||!window.__kits)return;if(b.dataset.d)__kits.step(+b.dataset.d);else if(b.dataset.a==='rnd')__kits.random();else if(b.dataset.a==='save')__kits.saveAsk(b);paint()};
    box.querySelectorAll('.kbp-p').forEach(el=>{const p=pads[+el.dataset.n];
      el.addEventListener('pointerdown',e=>{e.preventDefault();try{el.setPointerCapture(e.pointerId)}catch(_){}try{if(aOn()){el._arp=1;aDown(p)}else if(p.k!=null){chopHit(p.i,p.k);el._held=1}else hitPad(p.i,.9)}catch(x){globalThis.__el&&globalThis.__el(x)}
        el.classList.add('hit');setTimeout(()=>el.classList.remove('hit'),110)});
      /* (v383) hold mode: letting go stops the part */
      const up=()=>{if(el._arp){el._arp=0;aUp(p)}if(el._held){el._held=0;chopRelease(p.i,p.k)}};el.addEventListener('pointerup',up);el.addEventListener('pointercancel',up);el.addEventListener('lostpointercapture',up)})}
  const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  /* (v418) names: a track is named after what it plays (its sample), as the pattern's rows – never a fixed name like shaker */
  const lbl=i=>(typeof trkLabel==='function'?trkLabel(i,16):TRACKS[i].name).replace(/^✂ /,'').toLowerCase();
  /* (v418) the keyboard's arp plays the held pads: the rate and direction from the bar, in time with the pattern */
  const ARPD={'1/8':2,'1/16':1,'1/32':.5,'1/16T':2/3};let aHeld=[],aT=0,aNext=0,aIx=0;
  const aOn=()=>{try{const a=window.__kb&&__kb.arp();return a&&a.r!=='av'?a:null}catch(e){return null}};
  function aHit(p,t){window.__padArpN=(window.__padArpN||0)+1;try{initAudio();if(p.k!=null){CHOPK=p.k;CHOPT.set(p.i,{t,k:p.k});try{trigger(p.i,t,.85,60)}finally{CHOPK=null}}else trigger(p.i,t,.85,typeof firstNote==='function'?firstNote(p.i):60)}catch(e){globalThis.__el&&globalThis.__el(e)}}
  function aTick(){const a=aOn();if(!aHeld.length||!a){clearInterval(aT);aT=0;return}const sd=stepDur()*(ARPD[a.r]||1);
    while(aNext<ctx.currentTime+.1){const L=aHeld.length;let p;if(a.dir==='ner')p=aHeld[L-1-(aIx%L)];else if(a.dir==='slump')p=aHeld[Math.floor(Math.random()*L)];
      else if(a.dir==='upp-ner'){const per=Math.max(1,2*L-2),k=aIx%per;p=aHeld[k<L?k:per-k]}else p=aHeld[aIx%L];aHit(p,aNext);aIx++;aNext+=sd}}
  function aDown(p){aHeld.push(p);if(aT)return;initAudio();ctx.resume();const a=aOn(),sd=stepDur()*(ARPD[a.r]||1),now=ctx.currentTime+.01;aNext=playing?startT+Math.ceil((now-startT)/sd)*sd:now;aIx=0;aT=setInterval(aTick,20);aTick()}
  function aUp(p){const k=aHeld.indexOf(p);if(k>=0)aHeld.splice(k,1)}
  sw.onclick=()=>{K().pads=K().pads?0:1;save();paint();toast(K().pads?'Pads · tap to play, rec writes into the pattern':'Piano')};
  /* follow: a new chop, a track added, rec/play pressed elsewhere, the keyboard opened, the window resized */
  let sig='';setInterval(()=>{if(kb.hidden||!K().pads)return;const s=[chopped().join(','),(typeof trkDrums==='function'?trkDrums().length:0),src()].join('|');if(s!==sig){sig=s;paint()}},400);
  new MutationObserver(()=>{if(!kb.hidden)paint()}).observe(kb,{attributes:true,attributeFilter:['hidden']});
  addEventListener('resize',()=>{if(!kb.hidden&&K().pads)paint()});
  window.__kbPads={paint};
})();
