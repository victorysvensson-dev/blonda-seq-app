/* ================= (v374) PADS in the keyboard: the same keyboard button, a "pads" switch in its bar. Instead of the piano
   it shows pads for the pattern: one per drum track in use (as the pattern's pads: tap plays, while recording it is written
   into the pattern), or, for a chopped track, one per part (tap plays the part; while recording the part is written into the
   step). Choose the source at the top left: drums, or "chop · <track>" for each chopped track. Rec and play sit in the bar too,
   so you can play and record without leaving the pads. Saved per project (S.kb.pads, S.kb.padsrc). ================= */
(()=>{const kb=$('#kb'),bar=kb&&kb.querySelector('.kb-bar'),keys=$('#kbKeys');if(!kb||!bar||!keys)return;
  const st=document.createElement('style');st.textContent=`
#kb .kb-t.kbp-sw.on{background:#E8E6DC;color:#141516}
#kb.kbpads #kbKeys,#kb.kbpads #kc,#kb.kbpads .kx{display:none!important}
#kb.kbpads .kb-trk,#kb.kbpads .kb-oct,#kb.kbpads #kbChord,#kb.kbpads #kbScale,#kb.kbpads #kbHold,#kb.kbpads #kbY,#kb.kbpads #kbArp,#kb.kbpads #kbArpR{display:none!important}
.kbp{display:none;padding:8px 10px 12px;box-sizing:border-box}
#kb.kbpads .kbp{display:block}
.kbp-top{display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-bottom:8px;font-family:var(--f-mono)}
.kbp-src{display:flex;gap:4px;flex-wrap:wrap;flex:1;min-width:0}
.kbp-b{height:30px;padding:0 10px;border:0;border-radius:0;background:transparent;color:#F5F5F2;box-shadow:inset 0 0 0 1px #373738;font:500 10.5px var(--f-mono);letter-spacing:.04em;cursor:pointer;white-space:nowrap}
.kbp-b.on{background:#E8E6DC;color:#141516;box-shadow:none}
.kbp-b.kbp-rec{display:inline-flex;align-items:center;gap:6px}.kbp-b.kbp-rec i{width:8px;height:8px;border-radius:50%;background:#E5484D}
.kbp-b.kbp-rec.on{background:#E5484D;color:#fff}.kbp-b.kbp-rec.on i{background:#fff}
.kbp-b.ply svg{width:10px;height:10px;fill:currentColor;vertical-align:-1px}
.kbp-g{display:grid;grid-template-columns:repeat(var(--c,8),minmax(0,1fr));gap:6px}
.kbp-p{position:relative;height:var(--h,64px);border:0;border-radius:0;background:#17181A;box-shadow:inset 0 0 0 1px #373738;color:#F5F5F2;font:500 11px var(--f-mono);text-align:left;padding:8px 9px;cursor:pointer;touch-action:none;-webkit-user-select:none;user-select:none;transition:background .08s}
.kbp-p b{font-weight:500;display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.kbp-p i{position:absolute;right:8px;top:9px;width:7px;height:7px;border-radius:50%;background:var(--tc,#888)}
.kbp-p small{position:absolute;left:9px;bottom:7px;font-size:9px;color:rgba(245,245,242,.4)}
.kbp-p.hit{background:#F2C418;color:#111211;box-shadow:none}.kbp-p.hit small{color:rgba(17,18,17,.6)}
.kbp-p.lit{box-shadow:inset 0 0 0 1px #F2C418}
.kbp-none{font:500 10px var(--f-mono);color:rgba(245,245,242,.5);padding:14px 2px}`;document.head.appendChild(st);

  /* the switch in the bar, before midi */
  const sw=document.createElement('button');sw.className='kb-t kbp-sw';sw.id='kbPads';sw.textContent='pads';sw.title='Pads for the pattern instead of the piano';
  const midi=$('#kbMidi');bar.insertBefore(sw,midi||bar.querySelector('.kb-x'));
  const box=document.createElement('div');box.className='kbp';box.id='kbPadsBox';keys.after(box);

  const K=()=>{if(!S.kb||typeof S.kb!=='object')S.kb={};return S.kb};
  const chopped=()=>(typeof trkDrums==='function'?trkDrums():[]).filter(i=>{const C=typeof chopOf==='function'&&chopOf(TRACKS[i].id);return C&&C.cuts&&C.cuts.length});
  function src(){const s=K().padsrc;if(s&&s!=='drums'){const i=TRACKS.findIndex(t=>t.id===s);if(i>=0&&chopped().includes(i))return i}return -1}
  const PLAY='<svg viewBox="0 0 10 10"><path d="M2 1v8l7-4z"/></svg>',STOP='<svg viewBox="0 0 10 10"><path d="M2 2h6v6H2z"/></svg>';

  function paint(){const on=!!K().pads;kb.classList.toggle('kbpads',on);sw.classList.toggle('on',on);if(!on){box.innerHTML='';return}
    const ci=src(),ch=chopped(),w=box.clientWidth||kb.clientWidth||800;
    let h=`<div class="kbp-top"><div class="kbp-src"><button class="kbp-b${ci<0?' on':''}" data-src="drums">drums</button>`;
    ch.forEach(i=>{h+=`<button class="kbp-b${ci===i?' on':''}" data-src="${TRACKS[i].id}">chop · ${esc(TRACKS[i].name.toLowerCase())}</button>`});
    h+=`</div><button class="kbp-b kbp-rec${recording?' on':''}" data-a="rec"><i></i>rec</button><button class="kbp-b ply${playing?' on':''}" data-a="play">${playing?STOP:PLAY} ${playing?'stop':'play'}</button></div>`;
    let pads=[];
    if(ci<0)pads=(typeof trkDrums==='function'?trkDrums():[]).map(i=>({i,name:TRACKS[i].name.toLowerCase(),col:trkCol?trkCol(i):'',sub:''}));
    else{const C=chopOf(TRACKS[ci].id);pads=C.cuts.map((_,k)=>({i:ci,k,name:String(k+1),col:trkCol?trkCol(ci):'',sub:TRACKS[ci].name.toLowerCase()}))}
    const cols=w>=760?8:4,rows=Math.ceil(pads.length/cols)||1,ph=Math.max(48,Math.min(78,Math.floor((Math.min(innerHeight*.34,300)-(rows-1)*6)/rows)));
    h+=pads.length?`<div class="kbp-g" style="--c:${cols};--h:${ph}px">`+pads.map((p,n)=>`<button class="kbp-p" data-n="${n}" style="--tc:${p.col}"><b>${esc(p.name)}</b>${p.k==null?'<i></i>':''}<small>${esc(p.sub)}</small></button>`).join('')+'</div>'
      :'<div class="kbp-none">no drum tracks</div>';
    box.innerHTML=h;
    box.querySelectorAll('[data-src]').forEach(b=>b.onclick=()=>{K().padsrc=b.dataset.src;save();paint()});
    box.querySelector('[data-a="rec"]').onclick=()=>{$('#recBtn').click();paint()};
    box.querySelector('[data-a="play"]').onclick=()=>{try{playing?stop():play()}catch(e){globalThis.__el&&globalThis.__el(e)}setTimeout(paint,60)};
    box.querySelectorAll('.kbp-p').forEach(el=>{const p=pads[+el.dataset.n];
      el.addEventListener('pointerdown',e=>{e.preventDefault();try{if(p.k!=null)chopHit(p.i,p.k);else hitPad(p.i,.9)}catch(x){globalThis.__el&&globalThis.__el(x)}
        el.classList.add('hit');setTimeout(()=>el.classList.remove('hit'),110)})})}
  const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  sw.onclick=()=>{K().pads=K().pads?0:1;save();paint();toast(K().pads?'Pads · tap to play, rec writes into the pattern':'Piano')};
  /* follow: a new chop, a track added, rec/play pressed elsewhere, the keyboard opened, the window resized */
  let sig='';setInterval(()=>{if(kb.hidden||!K().pads)return;const s=[recording,playing,chopped().join(','),(typeof trkDrums==='function'?trkDrums().length:0),src()].join('|');if(s!==sig){sig=s;paint()}},400);
  new MutationObserver(()=>{if(!kb.hidden)paint()}).observe(kb,{attributes:true,attributeFilter:['hidden']});
  addEventListener('resize',()=>{if(!kb.hidden&&K().pads)paint()});
  window.__kbPads={paint};
})();
