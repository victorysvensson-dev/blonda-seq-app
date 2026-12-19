/* ================= (v439) the library's folders: your sound packs on the iPad and the Mac =================
   A new tab in the library ("folders") browses two folders of this device, chosen once with the app's folder picker
   (Shell/Sources/LibraryBridge.swift):
   - core: the standard library, a folder in iCloud Drive (pick the same folder on the iPad and the Mac: iCloud syncs it)
   - your folder: the big collections where they already are (e.g. Downloads/packs on the Mac, a disk or Files on the iPad)
   The app scans a folder into an index; here it is searched (words, a sound-type chip, bpm and key read from the file and
   folder names) and listed. A row plays on tap (the engine's library preview), "add" imports the sound into SEQ.3's own
   library (the same import as "add sounds": IndexedDB, then it is usable everywhere – drums, sampler, loops, the assistant)
   and, when the library was opened for a track or a loop slot, gives it straight to that track / slot. "keep" copies a
   sound from your folder into the core folder, so it follows you to the other device.
   Thought through: nothing here changes a project – only "add" does what an import always did (and the assign that
   follows is the library's own assignHit / assignLoop, with undo and save as before). The files stay where they are; the
   packs' licences cover making music, not shipping them inside the app, so nothing is bundled. Only in the app (the
   browser version has no folder access: the tab says so). Layout: it uses the library panel's own space on iPad and Mac.
   ========================================================================================================== */
(()=>{const tabs=document.getElementById('libTabs');if(!tabs||tabs.querySelector('[data-t="fold"]'))return;
  const N=()=>{const n=window.__blonda;return n&&n.lib?n.lib:null};
  const fav=tabs.querySelector('[data-t="fav"]'),tb=document.createElement('button');tb.dataset.t='fold';tb.textContent='folders';(fav||tabs.lastChild).before(tb);
  tb.onclick=()=>{libTab='fold';renderLib()};
  const css=document.createElement('style');css.textContent=`
.fl-bar{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:2px 0 8px}.fl-bar .src button,.fl-chip{font:11px var(--f-mono,monospace);padding:5px 9px;border-radius:999px;background:rgba(232,230,220,.06);color:rgba(232,230,220,.75)}
.fl-bar .src{display:flex;gap:4px}.fl-bar .src button.on,.fl-chip.on{background:var(--acc,#E9C54A);color:#151515}.fl-bar small{font:10px var(--f-mono,monospace);color:rgba(232,230,220,.5)}
.fl-bar input{flex:1;min-width:140px;background:rgba(232,230,220,.06);border:1px solid rgba(232,230,220,.1);border-radius:8px;color:inherit;padding:7px 10px;font:12px var(--f-mono,monospace)}
/* (v463) the folder view fills the library's whole width: its parts are not tiles in the sound grid (the chips were squeezed into
   one tile column and stretched to the list's height, the list into a narrow column) */
#libGrid>.fl-bar,#libGrid>.fl-chips,#libGrid>.fl-list,#libGrid>.fl-empty{grid-column:1/-1}
.fl-chips{display:flex;flex-wrap:wrap;gap:4px;margin-bottom:8px;align-items:flex-start}.fl-list{display:flex;flex-direction:column;gap:2px}
.fl-row{display:flex;align-items:center;gap:8px;padding:6px 8px;border-radius:8px;background:rgba(232,230,220,.03);cursor:pointer}.fl-row:hover{background:rgba(232,230,220,.07)}
.fl-row.fl-on{outline:1px solid var(--acc,#E9C54A)}.fl-row .nm{flex:1;min-width:0}.fl-row .nm b{display:block;font-weight:400;font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.fl-row .nm i{display:block;font:10px var(--f-mono,monospace);font-style:normal;color:rgba(232,230,220,.45);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.fl-row .tg{font:10px var(--f-mono,monospace);color:rgba(232,230,220,.6)}.fl-row button{font:10px var(--f-mono,monospace);padding:4px 8px;border-radius:6px;background:rgba(232,230,220,.08);color:inherit}
.fl-row button.go{background:var(--acc,#E9C54A);color:#151515}.fl-empty{padding:18px 4px;color:rgba(232,230,220,.6);font-size:12px;line-height:1.5}.fl-more{margin:8px auto;display:block}`;
  document.head.appendChild(css);
  /* what a sound is, read from its folders and its name (the packs are sorted that way) */
  const CATS=[['kick',/\bkicks?\b|\bbd\b|bass ?drum/],['snare',/snare|\bsd\b/],['clap',/clap|snap/],['hat',/hi-?hats?|\bhh\b|\bhats?\b|open ?hat|closed ?hat/],['perc',/perc|conga|bongo|shaker|rim|tamb|clave|cowbell|tom\b|toms\b/],['cymbal',/cymbal|crash|ride/],
    ['808',/\b808s?\b/],['bass',/\bbass\b|\bsub\b/],['keys',/keys|piano|rhodes|organ|epiano|wurli/],['pad',/\bpads?\b|texture|atmos|drone/],['synth',/synth|lead|pluck|arp|stab|chord/],['vocal',/vocal|vox|voice|acapella|chant/],
    ['guitar',/guitar|strum/],['strings',/string|violin|cello|orchestra/],['fx',/\bfx\b|riser|impact|sweep|whoosh|noise|downlifter|uplifter|sfx/]];
  const catOf=p=>{for(const [c,re] of CATS)if(re.test(p))return c;return ''};
  const meta=(rel,size)=>{const low=rel.toLowerCase(),parts=rel.split('/'),file=parts[parts.length-1],name=file.replace(/\.[a-z0-9]+$/i,'');
    const bm=low.match(/(?:^|[^0-9])(\d{2,3})\s?(?:bpm)/)||name.match(/(?:^|[_ -])(\d{2,3})(?:[_ -]|$)/),bpm=bm?+bm[1]:0;
    const km=name.match(/(?:^|[_ \-(])([A-G])([#b]|sharp|flat)?\s?(maj(?:or)?|min(?:or)?|m)?(?=$|[_ \-)])/);
    const key=km?km[1]+(km[2]==='#'||km[2]==='sharp'?'#':km[2]==='b'||km[2]==='flat'?'b':'')+(km[3]&&/^m(in|$)/.test(km[3])?'m':''):'';
    return {rel,size,name,dir:parts.slice(0,-1).join(' / '),cat:catOf(low.replace(/_/g,' ')),loop:/\/loops?\//.test(low)||/\bloop\b/.test(low.replace(/_/g,' ')),bpm:bpm>=60&&bpm<=200?bpm:0,key,low}};
  const IDX={},ST={kind:'core',q:'',cat:'',lim:300,busy:''};let roots=null;
  async function loadIdx(kind){if(IDX[kind])return IDX[kind];try{const r=await fetch('__lib/idx/'+kind+'.json');if(!r.ok)return null;const j=await r.json();IDX[kind]={name:j.name,count:j.count,files:j.files.map(([rel,size])=>meta(rel,size))};return IDX[kind]}catch(e){return null}}
  async function refreshRoots(){const n=N();if(!n)return;const o=await n.call('roots');roots=o.roots||{}}
  async function scan(kind){const n=N();if(!n)return;ST.busy='scanning…';draw();n.onProgress=o=>{ST.busy='scanning… '+o.n;draw()};
    const o=await n.call('scan',{kind});ST.busy='';delete IDX[kind];roots=o.roots||roots;if(o.err)toast('Could not read the folder: '+o.err);draw()}
  async function pick(kind){const n=N();if(!n)return;const o=await n.call('pick',{kind});roots=o.roots||roots;delete IDX[kind];if(o.ok)await scan(kind);else draw()}
  async function fileOf(f){const kind=ST.kind,r=await fetch(N().url(kind,f.rel));if(!r.ok)throw new Error('could not read '+f.name);const b=await r.blob();
    const ext=(f.rel.match(/\.([a-z0-9]+)$/i)||[])[1]||'wav';return new File([b],f.name+'.'+ext.toLowerCase(),{type:b.type||'audio/'+(ext.toLowerCase()==='mp3'?'mpeg':ext.toLowerCase())})}
  let playing=null;
  async function play(f,el){try{if(playing&&playing.f===f&&playing.sm){previewSmp(playing.sm,null);el.classList.remove('fl-on');playing=null;return}
      grid().querySelectorAll('.fl-row.fl-on').forEach(x=>x.classList.remove('fl-on'));el.classList.add('fl-on');   /* (v485) not "play": that is the transport button's class (58 px round), which turned the row into a circle */
      
      const file=await fileOf(f),ab=await file.arrayBuffer(),buf=await decode(ab);let mx=0;for(let c=0;c<buf.numberOfChannels;c++){const d=buf.getChannelData(c);for(let i=0;i<d.length;i+=4)mx=Math.max(mx,Math.abs(d[i]))}
      const sm={id:'fl:'+ST.kind+':'+f.rel,name:f.name,kind:buf.duration>1.6?'loop':'hit',bpm:f.bpm||120,bars:0,dur:buf.duration,buf,norm:Math.min(4,.89/(mx||1))};playing={f,sm};await previewSmp(sm,null);setTimeout(()=>{if(playing&&playing.sm===sm){el.classList.remove('fl-on');playing=null}},Math.min(30,buf.duration)*1000)}
    catch(e){el.classList.remove('fl-on');toast(String(e.message||e))}}
  async function add(f,btn){btn.disabled=true;btn.textContent='…';try{const before=new Set(SMP.keys()),file=await fileOf(f),tg=libTarget;await importFiles([file]);
      const id=[...SMP.keys()].find(k=>!before.has(k)),sm=id&&SMP.get(id);
      if(sm&&f.bpm&&sm.kind==='loop'&&!sm.bpm)sm.bpm=f.bpm;
      if(sm&&tg){if(tg.type==='loop')assignLoop(sm,tg.k);else if(tg.type==='drum')assignHit(sm,tg.i);else if(tg.type==='chop'&&window.__chp)__chp.load(sm)}
      btn.textContent=sm?'added':'add';if(libTab==='fold')draw()}catch(e){btn.disabled=false;btn.textContent='add';toast(String(e.message||e))}}
  async function keep(f,btn){btn.disabled=true;const o=await N().call('keep',{rel:f.rel});btn.textContent=o.ok?'in core':'keep';if(!o.ok){btn.disabled=false;toast('Could not copy: '+(o.err||''))}delete IDX.core}
  const grid=()=>document.getElementById('libGrid'),act=()=>document.getElementById('libAct');
  function match(f,words){if(ST.cat==='loop'?!f.loop:ST.cat==='hit'?f.loop:ST.cat&&f.cat!==ST.cat)return false;for(const w of words)if(!f.low.includes(w))return false;return true}
  async function draw(){if(libTab!=='fold')return;const G=grid(),A=act();if(!G||!A)return;
    if(!N()){A.innerHTML='';G.innerHTML='<div class="fl-empty">Folders work in the SEQ.3 app on the iPad and the Mac: it reads your sound folders (the core library in iCloud Drive, and a folder of your own).</div>';return}
    if(!roots)await refreshRoots();const R=roots[ST.kind];
    A.innerHTML=`<div class="fl-bar"><div class="src"><button data-k="core" class="${ST.kind==='core'?'on':''}">core · icloud</button><button data-k="big" class="${ST.kind==='big'?'on':''}">your folder</button></div>
      <small>${R?esc(R.name)+(R.count>=0?' · '+R.count+' sounds':''):'no folder chosen'}${ST.busy?' · '+esc(ST.busy):''}</small>
      <button class="fl-chip" data-a="pick">${R?'change folder':'choose folder'}</button>${R?'<button class="fl-chip" data-a="scan">rescan</button>':''}</div>`;
    A.querySelectorAll('[data-k]').forEach(b=>b.onclick=()=>{ST.kind=b.dataset.k;ST.lim=300;draw()});
    const pa=A.querySelector('[data-a="pick"]');if(pa)pa.onclick=()=>pick(ST.kind);const sa=A.querySelector('[data-a="scan"]');if(sa)sa.onclick=()=>scan(ST.kind);
    if(!R){G.innerHTML='<div class="fl-empty">'+(ST.kind==='core'?'Choose a folder in iCloud Drive as your core library (e.g. iCloud Drive / SEQ3 Library). Choose the same folder on the iPad and the Mac – iCloud keeps it the same on both.':'Choose the folder with your sound packs on this device (on the Mac e.g. Downloads / packs). It is read where it is – nothing is copied until you add a sound.')+'</div>';return}
    if(R.count<0&&!ST.busy){scan(ST.kind);return}
    const ix=await loadIdx(ST.kind);if(!ix){G.innerHTML='<div class="fl-empty">'+(ST.busy?'Reading the folder…':'Not read yet – press rescan.')+'</div>';return}
    if(!G.querySelector('.fl-search')){G.innerHTML=`<div class="fl-bar fl-search"><input type="search" placeholder="search: e.g. kick punchy, rhodes Am, 124 loop" value="${esc(ST.q)}"></div><div class="fl-chips"></div><div class="fl-list"></div>`;
      const inp=G.querySelector('input');let t=0;inp.oninput=()=>{clearTimeout(t);t=setTimeout(()=>{ST.q=inp.value;ST.lim=300;list()},160)}}
    const chips=G.querySelector('.fl-chips'),C=[['','all'],['hit','one-shots'],['loop','loops'],...CATS.map(c=>[c[0],c[0]])];
    chips.innerHTML=C.map(([k,l])=>`<button class="fl-chip ${ST.cat===k?'on':''}" data-c="${k}">${l}</button>`).join('');chips.querySelectorAll('[data-c]').forEach(b=>b.onclick=()=>{ST.cat=b.dataset.c;ST.lim=300;draw()});
    list()}
  function list(){const G=grid(),L=G&&G.querySelector('.fl-list'),ix=IDX[ST.kind];if(!L||!ix)return;const words=ST.q.toLowerCase().split(/\s+/).filter(Boolean);
    const hits=[];for(const f of ix.files){if(match(f,words)){hits.push(f);if(hits.length>ST.lim)break}}
    const tg=libTarget;L.innerHTML='';hits.slice(0,ST.lim).forEach(f=>{const r=document.createElement('div');r.className='fl-row';
      r.innerHTML=`<div class="nm"><b>${esc(f.name)}</b><i>${esc(f.dir)}</i></div><span class="tg">${[f.cat,f.bpm?f.bpm+' bpm':'',f.key].filter(Boolean).join(' · ')}</span>`+
        `<button class="go" data-a="add">${tg?(tg.type==='chop'?'→ chop':tg.type==='loop'?'→ loop '+(tg.k+1):'→ '+TRACKS[tg.i].name.toLowerCase()):'add'}</button>`+(ST.kind==='big'&&roots&&roots.core?'<button data-a="keep">keep</button>':'');
      r.onclick=e=>{const b=e.target.closest('button');if(!b){play(f,r);return}e.stopPropagation();if(b.dataset.a==='add')add(f,b);else keep(f,b)};L.appendChild(r)});
    if(!hits.length)L.innerHTML='<div class="fl-empty">Nothing found.</div>';
    if(hits.length>ST.lim){const m=document.createElement('button');m.className='fl-chip fl-more';m.textContent='more';m.onclick=()=>{ST.lim+=300;list()};L.appendChild(m)}}
  const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  {const _r=renderLib;renderLib=function(){if(libTab==='fold'){[...tabs.children].forEach(b=>b.classList.toggle('cur',b.dataset.t==='fold'));const g=grid();if(g&&!g.querySelector('.fl-search')&&!g.querySelector('.fl-empty'))g.innerHTML='';draw();return}return _r.apply(this,arguments)}}
  window.__folders={meta,catOf,loadIdx,state:()=>ST}})();
