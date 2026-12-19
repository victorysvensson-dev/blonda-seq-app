/* ================= (v450) The preset browser, with favorites, for every synth =================
   Victory wanted presets handled like in SINE (his pictures): a search on top, "all / by pack / by type", favorites and
   categories on the left, the list on the right, a pin on every row, and favorites on all synths.
   - window.presetBrowser(anchor, {title, ns, items, cur, onPick, onSave}) opens it. items: {l name, g group, key (stable id,
     default the name), pack, type, f}. ns: where the favorites are kept ("eng:bris", "eng:wave" …).
   - window.FAV: favorites and recent picks, kept on this device for every project (localStorage "blonda.fav" / "blonda.recent";
     a preference, not part of a song, so not in the project or undo). FAV.icon(on) is the pin's own BLONDA-style mark (no emoji).
   - Used by the synth screen's PRESET button (189, every engine; Wave lists the Serum folder), the Wave editor and card (256zf),
     and the keyboard's sound picker (235: a pin on each sound, a "favorites" bank over every engine, a search).
   Thought through: picking runs the item's own f (the same code the old list ran), so undo, saving, the native engine and
   preset loading behave exactly as before; only the list is new. iPad and Mac: one panel, two columns from 640 px, one column
   (categories as a row of pills) on a narrow screen; arrows and Enter pick, Esc closes. Nothing here plays or changes sound.
   ========================================================================================================== */
(()=>{
  /* ---- favorites and recent picks ---- */
  const LS=(k,d)=>{try{const v=JSON.parse(localStorage.getItem(k)||'null');return v&&typeof v==='object'?v:d}catch(e){return d}};
  const SV=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch(e){globalThis.__el&&globalThis.__el(e)}};
  const FAV={
    list(ns){const F=LS('blonda.fav',{});return Array.isArray(F[ns])?F[ns]:[]},
    has(ns,key){return FAV.list(ns).includes(key)},
    toggle(ns,key){const F=LS('blonda.fav',{});const L=Array.isArray(F[ns])?F[ns]:[];const i=L.indexOf(key);if(i>=0)L.splice(i,1);else L.push(key);F[ns]=L;SV('blonda.fav',F);return i<0},
    all(){const F=LS('blonda.fav',{}),out=[];for(const ns in F)if(Array.isArray(F[ns]))F[ns].forEach(key=>out.push({ns,key}));return out},
    recent(ns){const R=LS('blonda.recent',{});return Array.isArray(R[ns])?R[ns]:[]},
    used(ns,key){const R=LS('blonda.recent',{});const L=(Array.isArray(R[ns])?R[ns]:[]).filter(k=>k!==key);L.unshift(key);R[ns]=L.slice(0,16);SV('blonda.recent',R)},
    icon(on){return `<svg class="fav-ic" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1.8l1.75 3.95 4.3.4-3.25 2.85.97 4.2L8 11l-3.77 2.2.97-4.2L1.95 6.15l4.3-.4z" ${on?'fill="currentColor"':'fill="none"'} stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/></svg>`}};
  window.FAV=FAV;
  /* a Serum preset's type, from the way packs name them ("BA - …", "UN_ALLR_SY_…", "…_bass_lead_…") */
  const TYPES={BA:'bass',BS:'bass',BASS:'bass',SB:'bass',LD:'lead',LEAD:'lead',PD:'pad',PAD:'pad',PL:'pluck',PLK:'pluck',PLUCK:'pluck',SY:'synth',SYN:'synth',SYNTH:'synth',KY:'keys',KEY:'keys',KEYS:'keys',
    AR:'arp',ARP:'arp',SQ:'sequence',SEQ:'sequence',FX:'fx',SFX:'fx',CH:'chord',CHD:'chord',CHORD:'chord',BL:'bell',BELL:'bell',BR:'brass',ST:'strings',STR:'strings',VX:'vocal',VOX:'vocal',VO:'vocal',
    DR:'drums',DRM:'drums',PERC:'drums',KK:'drums',KICK:'drums',SN:'drums',HH:'drums',OR:'organ',ORG:'organ',AT:'texture',ATM:'texture',TX:'texture',TEX:'texture',LOOP:'loop',LP:'loop',GT:'guitar',GTR:'guitar'};
  const WORDS=['bass','lead','pad','pluck','keys','arp','chord','bell','brass','string','vocal','drum','perc','kick','organ','texture','atmos','loop','seq','fx','synth'];
  window.presetType=name=>{const n=String(name||'');let m=/^([A-Za-z]{2,5})\s*[-–]\s/.exec(n);if(m&&TYPES[m[1].toUpperCase()])return TYPES[m[1].toUpperCase()];
    m=/^([A-Z]{2,5})[\s_]/.exec(n);if(m&&TYPES[m[1]])return TYPES[m[1]];
    for(const mm of n.matchAll(/(?:^|_)([A-Z]{2,5})(?=_)/g))if(TYPES[mm[1]])return TYPES[mm[1]];const low=n.toLowerCase();for(const w of WORDS)if(low.includes(w))return w==='string'?'strings':w==='drum'||w==='perc'||w==='kick'?'drums':w==='atmos'?'texture':w==='seq'?'sequence':w;return 'other'};

  const css=document.createElement('style');css.textContent=`
.pb{position:fixed;z-index:130;display:flex;flex-direction:column;width:min(880px,96vw);height:min(640px,82vh);background:#1A1B1E;color:#EDEBE3;border-radius:18px;
  box-shadow:0 30px 80px -20px rgba(0,0,0,.8),inset 0 0 0 1px rgba(255,255,255,.08);font:500 11px var(--f-mono,ui-monospace,monospace);overflow:hidden;animation:pbIn .16s ease-out}
@keyframes pbIn{from{opacity:0;transform:translateY(-6px) scale(.99)}}
.pb-hd{display:flex;align-items:center;gap:8px;padding:12px 12px 8px}
.pb-hd input{flex:1;height:36px;border:0;border-radius:999px;background:rgba(255,255,255,.07);color:inherit;font:inherit;font-size:12px;padding:0 16px;outline:none}
.pb-hd input:focus{box-shadow:inset 0 0 0 1px rgba(255,255,255,.28)}
.pb-hd .pb-t{font:400 15px var(--f-linje,'BLONDA Linje'),var(--f-mono,monospace);padding:0 6px;white-space:nowrap}
.pb-x{width:34px;height:34px;border:0;border-radius:50%;background:rgba(255,255,255,.07);color:inherit;font-size:16px;cursor:pointer}
.pb-tabs{display:flex;gap:2px;margin:0 12px 10px;padding:3px;border-radius:999px;background:rgba(255,255,255,.05)}
.pb-tabs button{flex:1;height:30px;border:0;border-radius:999px;background:none;color:inherit;font:inherit;letter-spacing:.08em;text-transform:uppercase;cursor:pointer;opacity:.65}
.pb-tabs button.on{background:#ECEAE3;color:#121314;opacity:1}
.pb-b{flex:1;min-height:0;display:grid;grid-template-columns:230px minmax(0,1fr);gap:10px;padding:0 12px 12px}
.pb-side{display:flex;flex-direction:column;gap:10px;overflow:auto;scrollbar-width:thin;min-height:0}
.pb-box{border-radius:14px;background:rgba(255,255,255,.04);padding:6px}
.pb-box h6{margin:4px 8px 6px;font:500 9px var(--f-mono,monospace);letter-spacing:.14em;text-transform:uppercase;color:rgba(237,235,227,.45)}
.pb-c{display:flex;align-items:center;gap:8px;width:100%;padding:8px 10px;border:0;border-radius:9px;background:none;color:inherit;font:inherit;text-align:left;cursor:pointer}
.pb-c span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.pb-c em{font-style:normal;opacity:.45}
.pb-c:hover{background:rgba(255,255,255,.06)}.pb-c.on{background:rgba(255,255,255,.12)}
.pb-list{overflow:auto;scrollbar-width:thin;border-radius:14px;background:rgba(255,255,255,.04);padding:6px;min-height:0}
.pb-g{display:flex;align-items:center;gap:8px;padding:10px 10px 4px;font:500 9px var(--f-mono,monospace);letter-spacing:.14em;text-transform:uppercase;color:rgba(237,235,227,.42)}
.pb-r{display:flex;align-items:center;gap:10px;width:100%;padding:7px 8px 7px 12px;border-radius:9px;cursor:pointer}
.pb-r:hover,.pb-r.kb{background:rgba(255,255,255,.07)}
.pb-r.on{background:#ECEAE3;color:#121314}
.pb-r .d{width:7px;height:7px;border-radius:50%;background:currentColor;opacity:.35;flex:none}.pb-r.on .d{opacity:1}
.pb-r b{flex:1;min-width:0;font-weight:500;font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pb-r small{opacity:.45;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:40%}
.pb-f{width:28px;height:28px;flex:none;border:0;border-radius:8px;background:none;color:inherit;cursor:pointer;opacity:.28;display:grid;place-items:center}
.pb-r:hover .pb-f{opacity:.7}.pb-f.on{opacity:1!important;color:#F2C418}.pb-r.on .pb-f.on{color:#121314}
.fav-ic{width:15px;height:15px;display:block}
.pb-empty{padding:20px;opacity:.5;text-align:center}
.pb-ft{display:flex;align-items:center;gap:8px;padding:0 12px 12px;opacity:.6}
.pb-ft button{height:28px;padding:0 12px;border:0;border-radius:999px;background:rgba(255,255,255,.08);color:inherit;font:inherit;cursor:pointer}
@media (max-width:640px){.pb-b{grid-template-columns:1fr;grid-template-rows:auto minmax(0,1fr)}.pb-side{flex-direction:row;overflow:auto hidden}.pb-box{display:flex;gap:4px;padding:4px;flex:none}.pb-box h6{display:none}.pb-c{white-space:nowrap;width:auto}}
`;document.head.appendChild(css);

  let pop=null;const close=()=>{if(pop){pop.remove();pop=null}};
  addEventListener('pointerdown',ev=>{if(pop&&!pop.contains(ev.target)&&!(ev.target.closest&&ev.target.closest('.pk-pop')))close()},true);
  function open(anchor,o){close();const items=(o.items||[]).map((x,i)=>Object.assign({i,key:x.key||x.l},x));const ns=o.ns||'misc';
    const hasPack=items.some(x=>x.pack),hasType=items.some(x=>x.type);
    const st={q:'',tab:'all',cat:'*',kb:-1};
    pop=document.createElement('div');pop.className='pb';pop.setAttribute('role','dialog');
    pop.innerHTML=`<div class="pb-hd"><span class="pb-t"></span><input placeholder="search" aria-label="Search"><button class="pb-x" aria-label="Close">×</button></div>
      ${hasPack||hasType?`<div class="pb-tabs"><button data-t="all" class="on">all</button>${hasPack?'<button data-t="pack">by pack</button>':''}${hasType?'<button data-t="type">by type</button>':''}</div>`:''}
      <div class="pb-b"><div class="pb-side"></div><div class="pb-list"></div></div>${o.onSave?'<div class="pb-ft"><button data-save>save the current sound</button></div>':''}`;
    try{if(window.__ear)pop.querySelector('.pb-x').before(__ear.btn('pb-ear'))}catch(e){globalThis.__el&&globalThis.__el(e)}   /* (v497) the ear: hear each pick, or change silently (256zu) */
    document.body.appendChild(pop);pop.querySelector('.pb-t').textContent=o.title||'presets';
    const side=pop.querySelector('.pb-side'),list=pop.querySelector('.pb-list'),inp=pop.querySelector('input');
    const catOf=x=>st.tab==='pack'?(x.pack||'other'):st.tab==='type'?(x.type||'other'):(x.g||'presets');
    const pick=x=>{close();try{FAV.used(ns,x.key)}catch(e){globalThis.__el&&globalThis.__el(e)}o.onPick(x)};
    let shown=[];
    function draw(){const favs=new Set(FAV.list(ns)),rec=FAV.recent(ns);
      /* the left side: quick access and the categories of this tab */
      const cats=[];const cnt={};items.forEach(x=>{const c=catOf(x);if(!(c in cnt)){cnt[c]=0;cats.push(c)}cnt[c]++});if(st.tab!=='all')cats.sort((a,b)=>a==='other'?1:b==='other'?-1:a.localeCompare(b));
      const nFav=items.filter(x=>favs.has(x.key)).length,nRec=rec.filter(k=>items.some(x=>x.key===k)).length;
      const cb=(id,label,n)=>`<button class="pb-c${st.cat===id?' on':''}" data-c="${String(id).replace(/"/g,'&quot;')}"><span></span><em>${n}</em></button>`;
      side.innerHTML=`<div class="pb-box"><h6>quick access</h6>${cb('*','all',items.length)}${cb('★','favorites',nFav)}${nRec?cb('↺','recent',nRec):''}</div><div class="pb-box"><h6>${st.tab==='pack'?'packs':st.tab==='type'?'types':'categories'}</h6>${cats.map(c=>cb('c:'+c,c,cnt[c])).join('')}</div>`;
      side.querySelectorAll('.pb-c').forEach(b=>{const id=b.dataset.c;b.querySelector('span').textContent=id==='*'?'all':id==='★'?'favorites':id==='↺'?'recent':id.slice(2);
        if(id==='★')b.querySelector('span').insertAdjacentHTML('beforebegin',FAV.icon(true));b.onclick=()=>{st.cat=id;st.kb=-1;draw()}});
      /* the right side: the filtered list, in groups */
      const q=st.q.toLowerCase();let L=items.filter(x=>(!q||x.l.toLowerCase().includes(q)||String(x.g||'').toLowerCase().includes(q))&&(st.cat==='*'||(st.cat==='★'&&favs.has(x.key))||(st.cat==='↺'&&rec.includes(x.key))||(st.cat.startsWith('c:')&&catOf(x)===st.cat.slice(2))));
      if(st.cat==='↺')L.sort((a,b)=>rec.indexOf(a.key)-rec.indexOf(b.key));
      shown=L;let h='',lg=null;const groupBy=st.cat==='★'||st.cat==='↺'||st.cat==='*'||st.tab!=='all';
      L.slice(0,2500).forEach((x,j)=>{const g=groupBy?catOf(x):null;if(g!==lg&&groupBy&&st.cat!=='↺'){lg=g;h+=`<div class="pb-g">${String(g).replace(/</g,'&lt;')}</div>`}
        const on=o.cur!=null&&(x.key===o.cur||x.l===o.cur),fv=favs.has(x.key);
        h+=`<div class="pb-r${on?' on':''}${j===st.kb?' kb':''}" data-j="${j}"><i class="d"></i><b>${String(x.l).replace(/</g,'&lt;')}</b>${st.tab!=='all'&&x.g?`<small>${String(x.g).replace(/</g,'&lt;')}</small>`:''}<button class="pb-f${fv?' on':''}" data-f="${j}" aria-label="${fv?'Remove from favorites':'Add to favorites'}" title="favorite">${FAV.icon(fv)}</button></div>`});
      list.innerHTML=h||`<div class="pb-empty">${st.cat==='★'?'No favorites yet: tap the pin on a sound to keep it here.':'Nothing found.'}</div>`;
      const on=list.querySelector('.pb-r.on');if(on&&st.first){on.scrollIntoView({block:'center'});st.first=false}}
    list.onclick=ev=>{const f=ev.target.closest('[data-f]');if(f){ev.stopPropagation();const x=shown[+f.dataset.f];if(x){FAV.toggle(ns,x.key);const sc=list.scrollTop;draw();list.scrollTop=sc}return}
      const r=ev.target.closest('[data-j]');if(r){const x=shown[+r.dataset.j];if(x)pick(x)}};
    inp.oninput=()=>{st.q=inp.value.trim();st.kb=-1;draw()};
    inp.onkeydown=ev=>{if(ev.key==='ArrowDown'||ev.key==='ArrowUp'){ev.preventDefault();st.kb=Math.max(0,Math.min(shown.length-1,st.kb+(ev.key==='ArrowDown'?1:-1)));draw();const k=list.querySelector('.kb');if(k)k.scrollIntoView({block:'nearest'})}
      else if(ev.key==='Enter'){const x=shown[st.kb>=0?st.kb:0];if(x)pick(x)}else if(ev.key==='Escape'){ev.preventDefault();close()}};
    pop.querySelectorAll('.pb-tabs button').forEach(b=>b.onclick=()=>{st.tab=b.dataset.t;st.cat='*';pop.querySelectorAll('.pb-tabs button').forEach(x=>x.classList.toggle('on',x===b));draw()});
    pop.querySelector('.pb-x').onclick=close;{const s=pop.querySelector('[data-save]');if(s)s.onclick=()=>{close();o.onSave(anchor)}}
    st.first=true;draw();
    /* place: under the anchor when there is room, else centred */
    const r=anchor&&anchor.getBoundingClientRect?anchor.getBoundingClientRect():null,w=pop.offsetWidth,hh=pop.offsetHeight;
    let x=r?r.left+r.width/2-w/2:(innerWidth-w)/2,y=r?r.bottom+8:(innerHeight-hh)/2;if(y+hh>innerHeight-8)y=Math.max(8,(innerHeight-hh)/2);
    pop.style.left=Math.max(8,Math.min(innerWidth-w-8,x))+'px';pop.style.top=Math.max(8,y)+'px';
    if(matchMedia('(pointer:fine)').matches)setTimeout(()=>inp.focus(),30)}
  addEventListener('keydown',ev=>{if(pop&&ev.key==='Escape'){ev.stopPropagation();ev.preventDefault();close()}},true);
  window.presetBrowser=open;window.presetBrowserClose=close;
})();
