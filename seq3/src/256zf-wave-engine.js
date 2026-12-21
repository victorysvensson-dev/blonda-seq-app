/* ================= (v440) BLONDA WAVE: Serum 2 presets on a synth track (only in the app) =================
   A new engine, "Wave", in the synth card's engine row. It plays a Serum 2 preset (.SerumPreset) from your own Serum 2
   library with the app's C++ engine (Core/src/wave.cpp): wavetable oscillators with unison and warps, sub and noise,
   the voice filters, envelopes, LFOs, the mod matrix and macros. Not yet: Serum's effects rack, granular / spectral /
   multisample oscillators (the card says which parts of a preset are missing).
   The Serum folder is picked once per device with the app's folder picker (Shell LibraryBridge, kind "serum"): on the
   Mac /Library/Audio/Presets/Xfer Records/Serum 2 Presets, on the iPad a copy of that folder in Files or iCloud Drive.
   Pick the folder that holds both "Presets" and "Tables": a preset names its wavetables by a path inside "Tables".
   Nothing from Serum is copied into the app or the project.
   Thought through:
   - project: S.inst[id]='wave' and S.wv[id]={rel,name} (the preset's path in the Serum folder). Saved with the project
     (PKEYS 'wv'); undo (piece 225, every PKEYS key) restores S.wv, and the watcher below loads what S.wv says.
   - native engine: the page never plays Wave itself. Choosing a preset switches the app engine on (234c __natSetOn); the
     host keeps the loaded preset and gives it to a new engine on project load (Core host.hpp setWave). A project that
     names a preset this device does not have keeps the name and stays silent, and the card says so.
   - other devices / the browser: without the app the engine is not offered (105 registers it only with BLONDA_NATIVE);
     a project with 'wave' opened in the browser falls back to the track's default engine (stateHealEng), as with any
     unknown engine. On another device the same relative path is looked up in that device's Serum folder.
   - (v445) knobs: the preset's eight macros (with its own names) and cutoff, reso, attack, release, fx and level, in
     S.wv[id].c; each preset is level-matched on load (about -20 dBFS). A new preset starts from its own macro values.
   - iPad and Mac: the picker list (190 pickShow, with search and folder groups) and the card's own option row are used,
     so the layout is the synth card's own on both.
   - (v448) the full editor is piece 256zg (S.wv[id].e: changed knobs by key); a new preset starts with no changes.
   ========================================================================================================== */
(()=>{if(!window.BLONDA_NATIVE||typeof ENG==='undefined'||!ENG.wave)return;
  const N=()=>{const n=window.__blonda;return n&&n.lib?n.lib:null};
  const MEL_IDS=['bass','keys','lead','pad','syn5','syn6','syn7','syn8'];
  if(typeof ROLE!=='undefined')ROLE.wave='Wave';
  const ST={idx:null,loading:{},loaded:{},info:{},root:null};   /* loaded[k]: the rel the engine has for melodic track k */
  const wv=()=>{if(!S.wv||typeof S.wv!=='object')S.wv={};return S.wv};
  async function roots(){try{const o=await N().call('roots');ST.root=o.roots&&o.roots.serum||null}catch(e){globalThis.__el&&globalThis.__el(e)}return ST.root}
  async function index(force){if(ST.idx&&!force)return ST.idx;
    try{const r=await fetch('__lib/idx/serum.json'+(force?'?t='+Date.now():''));if(!r.ok)return null;const j=await r.json();
      ST.idx=j.files.map(([rel])=>{const parts=rel.split('/'),file=parts.pop().replace(/\.SerumPreset$/i,''),grp=parts.filter(p=>p!=='Presets').slice(-2).join(' · ')||'presets';return {rel,name:file,grp}})
        .sort((a,b)=>a.grp.localeCompare(b.grp)||a.name.localeCompare(b.name));return ST.idx}catch(e){globalThis.__el&&globalThis.__el(e);return null}}
  async function pickFolder(){const ok=await N().call('pick',{kind:'serum'});if(!ok||!ok.ok)return false;toast('Reading the Serum folder…');
    const s=await N().call('scan',{kind:'serum'});ST.idx=null;await index(true);await roots();toast(s.err?'Could not read the folder: '+s.err:(s.n||0)+' presets found');refresh();return !s.err}
  /* load what S.wv says into the engine (each melodic track that plays Wave) */
  /* (v497) quicker preset changes.
     - The level test (the engine renders 1.6 s of every preset to set its level, most of the wait) is done once per preset:
       its answer is kept on this device (localStorage "blonda.wave.trim", by the preset's path) and handed back the next
       time, so the engine skips the render. Only kept when the preset loaded whole (no missing table in the log), so a
       preset whose tables come later is measured again. The level itself is the same number as before.
     - One load at a time per track, and only the newest waits: stepping fast with ‹ › used to start a load for every
       press, all at once, and an older one finishing last could leave the engine on another preset than the one shown.
     Connections: nothing in the project (S.wv as before), so undo and saved songs are untouched; the native reply's
     "ms" (build, level test) is kept in ST.info[k].ms for checking. */
  const TRIM={get m(){try{const o=JSON.parse(localStorage.getItem('blonda.wave.trim')||'{}');return o&&typeof o==='object'?o:{}}catch(e){return {}}},
    of(rel){const v=TRIM.m[rel];return typeof v==='number'&&isFinite(v)?v:null},
    put(rel,db){try{const o=TRIM.m;if(o[rel]===db)return;delete o[rel];o[rel]=db;const K=Object.keys(o);if(K.length>4000)K.slice(0,K.length-4000).forEach(x=>delete o[x]);localStorage.setItem('blonda.wave.trim',JSON.stringify(o))}catch(e){globalThis.__el&&globalThis.__el(e)}}};
  const RUNQ={},WAITQ={};
  /* resolves true when this preset is the one the engine ended up with (false: a newer pick took its place, or it failed) */
  function load(k,rel){ST.loading[k]=rel;refresh();
    if(RUNQ[k]){if(WAITQ[k])WAITQ[k].done(false);return new Promise(done=>{WAITQ[k]={rel,done}})}
    return (RUNQ[k]=load1(k,rel)).then(ok=>{RUNQ[k]=null;const w=WAITQ[k];if(w){WAITQ[k]=null;load(k,w.rel).then(w.done);return false}return ok})}
  async function load1(k,rel){const id=MEL_IDS[k];let ok=false;
    try{const q={kind:'serum',rel,tr:k},t=TRIM.of(rel);if(t!=null)q.trim=t;const o=await N().call('wave',q);if(ST.loading[k]!==rel)return false;
      if(o.err){ST.info[k]={err:o.err};ST.loaded[k]=null}else{ST.loaded[k]=rel;ST.info[k]={log:o.log||'',name:o.name||'',macros:o.macros||[],trim:o.trim,params:Array.isArray(o.params)?o.params:[],ms:o.ms};sendAll(k);const W=wv()[id];if(W&&W.rel===rel&&o.name&&!W.name)W.name=o.name;ok=true;
        if(typeof o.trim==='number'&&isFinite(o.trim)&&!o.log)TRIM.put(rel,+o.trim.toFixed(3))}}
    catch(e){ST.info[k]={err:String(e&&e.message||e)}}finally{if(ST.loading[k]===rel)delete ST.loading[k];refresh()}return ok}
  /* (v445) the knobs: the preset's eight macros (named as in the preset) and six of our own; kept in S.wv[id].c, sent live
     to the engine as w.<track>.<name> (Seq3::motSet → Synth::setUser) and again after every load */
  const OWN=[['cut','cutoff',-.5,.5,0,v=>(v>0?'+':'')+Math.round(v*100)],['res','reso',-.5,.5,0,v=>(v>0?'+':'')+Math.round(v*100)],['atk','attack',-.5,.5,0,v=>(v>0?'+':'')+Math.round(v*100)],
    ['rel','release',-.5,.5,0,v=>(v>0?'+':'')+Math.round(v*100)],['fx','fx',0,1,1,v=>Math.round(v*100)+'%'],['gain','level',0,2,1,v=>v<=0?'off':((v>=1?'+':'')+(20*Math.log10(v)).toFixed(1)+' dB')]];
  const ctl=id=>{const W=wv()[id];if(!W)return {};if(!W.c||typeof W.c!=='object')W.c={};return W.c};
  function send(k,name,v){try{if(window.NATIVE&&NATIVE.knob)NATIVE.knob('w.'+k+'.'+name,v)}catch(e){globalThis.__el&&globalThis.__el(e)}}
  function sendAll(k){const c=ctl(MEL_IDS[k]);for(const n in c)if(typeof c[n]==='number')send(k,n,c[n]);
    /* (v448) the editor's changes (S.wv[id].e, piece 256zg), after the macros */const W=wv()[MEL_IDS[k]],E=W&&W.e;if(E&&typeof E==='object')for(const n in E)if(typeof E[n]==='number')send(k,'p:'+n,E[n]);try{window.__wvEdSent&&__wvEdSent(k)}catch(e){globalThis.__el&&globalThis.__el(e)}}
  function dials(id){const box=document.getElementById('engDials');if(!box)return;box.innerHTML='';const k=MEL_IDS.indexOf(id),inf=ST.info[k]||{},c=ctl(id);if(!wv()[id])return;
    const list=[];(inf.macros||[]).forEach((m,i)=>{if(m&&m.name)list.push(['m'+i,m.name.toLowerCase(),0,1,m.v,v=>Math.round(v*100)])});OWN.forEach(o=>list.push(o));
    list.forEach(([n,l,lo,hi,def,f])=>{const el=document.createElement('div');el.className='edial';el.title='Drag up / down · double-tap: back to the preset';
      el.innerHTML=`<small></small><b><span></span><sup></sup></b><div class="bar"><i></i></div>`;el.querySelector('small').textContent=l;box.appendChild(el);
      const get=()=>typeof c[n]==='number'?c[n]:def,upd=()=>{const v=get();el.querySelector('span').textContent=f(v);el.querySelector('.bar i').style.width=((v-lo)/(hi-lo)*100)+'%';el.classList.toggle('wv-set',typeof c[n]==='number')};upd();
      let y0=0,v0=0,moved=false;
      el.addEventListener('pointerdown',ev=>{ev.preventDefault();el.setPointerCapture(ev.pointerId);y0=ev.clientY;v0=get();moved=false;el.classList.add('act')});
      el.addEventListener('pointermove',ev=>{if(!el.hasPointerCapture(ev.pointerId))return;const v=Math.min(hi,Math.max(lo,v0+(y0-ev.clientY)/200*(hi-lo)));if(Math.abs(v-get())>1e-4){c[n]=v;moved=true;upd();send(k,n,v)}});
      const up=()=>{if(el.classList.contains('act')){el.classList.remove('act');if(moved)save()}};el.addEventListener('pointerup',up);el.addEventListener('pointercancel',up);
      el.addEventListener('dblclick',()=>{delete c[n];upd();send(k,n,n[0]==='m'&&n.length===2?-1:def);save()})})}
  function sync(){MEL_IDS.forEach((id,k)=>{const W=wv()[id],want=S.inst[id]==='wave'&&W&&W.rel?W.rel:null;
    if(want&&ST.loaded[k]!==want&&ST.loading[k]!==want)load(k,want);
    else if(!want&&S.inst[id]==='wave'&&ST.loaded[k]&&ST.loading[k]==null){ST.loaded[k]=null;delete ST.info[k];N().call('wave-clear',{tr:k}).catch(()=>{})}})}   /* a project without a preset on this track: silence, not the last one */
  setInterval(()=>{try{sync()}catch(e){globalThis.__el&&globalThis.__el(e)}},700);
  function choose(id,f){const k=MEL_IDS.indexOf(id);if(k<0)return;pushHist();const old=(wv()[id]&&wv()[id].c)||{},keep={};OWN.forEach(o=>{if(typeof old[o[0]]==='number')keep[o[0]]=old[o[0]]});wv()[id]={rel:f.rel,name:f.name,c:keep};if(S.inst[id]!=='wave')S.inst[id]='wave';if(window.__fxPre&&Array.isArray(m.x))__fxPre.set(id,m.x);/* (v524) your sound's effects */save();
    if(window.__natIsOn&&!__natIsOn()&&window.__natSetOn){__natSetOn(true);toast('App engine on: Wave plays there')}
    load(k,f.rel).then(ok=>{try{if(ok&&(!window.__ear||__ear.on()))synPreview()}catch(e){globalThis.__el&&globalThis.__el(e)}})}
  async function browse(anchor){if(window.presetBrowser)return browse2(anchor);const id=TRACKS[synT].id;if(!await roots()){pickFolder();return}
    const L=await index();if(!L||!L.length){toast('No presets in the index yet: rescanning');const s=await N().call('scan',{kind:'serum'});await index(true);if(!ST.idx||!ST.idx.length){toast('No .SerumPreset files in '+(ST.root&&ST.root.name||'the folder')+(s.err?': '+s.err:''));return}}
    const cur=ST.idx.findIndex(f=>wv()[id]&&f.rel===wv()[id].rel);
    if(window.pickShow)pickShow(anchor,ST.idx.map(f=>f.name),cur,i=>choose(id,ST.idx[i]),ST.idx.map(f=>f.grp))}
  /* (v450) the preset browser (256zi): the Serum folder by pack and by type, favorites, and your own saved Wave sounds
     ("my sounds": the preset's path plus your knob changes, kept on this device for every project) */
  const MINE='blonda.wave.mine';
  const mine=()=>{try{const v=JSON.parse(localStorage.getItem(MINE)||'[]');return Array.isArray(v)?v.filter(m=>m&&m.rel&&m.n):[]}catch(e){return []}};
  const packOf=rel=>{const p=String(rel).split('/').slice(1,-1);if(!p.length)return 'presets';if(p[0]==='Factory')return 'Factory';if(/^(Packs|User|Splice)$/.test(p[0]))return p.slice(1).join(' · ')||p[0];return p.join(' · ')};
  function items(){const L=(ST.idx||[]).map(f=>({l:f.name,g:f.grp,key:f.rel,pack:packOf(f.rel),type:window.presetType?presetType(f.name):'',f:()=>choose(RS.id,f)}));
    mine().forEach(m=>L.unshift({l:m.n,g:'my sounds',key:'mine:'+m.n,pack:'my sounds',type:window.presetType?presetType(m.name||m.n):'',f:()=>chooseMine(RS.id,m)}));return L}
  function chooseMine(id,m){const k=MEL_IDS.indexOf(id);if(k<0)return;pushHist();wv()[id]={rel:m.rel,name:m.n,c:JSON.parse(JSON.stringify(m.c||{})),e:JSON.parse(JSON.stringify(m.e||{}))};if(S.inst[id]!=='wave')S.inst[id]='wave';if(window.__fxPre&&Array.isArray(m.x))__fxPre.set(id,m.x);/* (v524) your sound's effects */save();
    if(window.__natIsOn&&!__natIsOn()&&window.__natSetOn){__natSetOn(true);toast('App engine on: Wave plays there')}
    load(k,m.rel).then(ok=>{try{if(ok&&(!window.__ear||__ear.on()))synPreview()}catch(e){globalThis.__el&&globalThis.__el(e)}})}
  function saveMine(anchor){const id=(typeof RS!=='undefined'&&RS.open)?RS.id:TRACKS[synT].id,W=wv()[id];if(!W||!W.rel){toast('Pick a Serum preset first');return}
    const ask=n=>{n=String(n||'').trim().slice(0,60);if(!n)return;const L=mine().filter(m=>m.n!==n);L.push({n,rel:W.rel,name:W.name,c:JSON.parse(JSON.stringify(W.c||{})),e:JSON.parse(JSON.stringify(W.e||{})),x:window.__fxPre?__fxPre.get(id):undefined,at:Date.now()});
      try{localStorage.setItem(MINE,JSON.stringify(L))}catch(e){globalThis.__el&&globalThis.__el(e);toast('Could not save');return}W.name=n;save();toast('Saved: '+n+' · in my sounds');try{refresh()}catch(e){globalThis.__el&&globalThis.__el(e)}};
    if(window.pickAsk)pickAsk(anchor||document.body,'Name of the sound',(W.name||'wave')+(W.e&&Object.keys(W.e).length?' · mine':''),ask);else ask(W.name)}
  async function browse2(anchor){const id=(typeof RS!=='undefined'&&RS.open)?RS.id:TRACKS[synT].id;if(!await roots()){pickFolder();return}
    if(!ST.idx||!ST.idx.length){await index();if(!ST.idx||!ST.idx.length){const s=await N().call('scan',{kind:'serum'});await index(true);if(!ST.idx||!ST.idx.length){toast('No .SerumPreset files in '+(ST.root&&ST.root.name||'the folder')+(s.err?': '+s.err:''));return}}}
    const W=wv()[id],cur=W?(mine().some(m=>m.n===W.name&&m.rel===W.rel)?'mine:'+W.name:W.rel):null;
    presetBrowser(anchor,{title:'wave presets',ns:'eng:wave',items:items(),cur,onPick:x=>x.f(),onSave:a=>saveMine(a)})}
  function step(d){const id=(typeof RS!=='undefined'&&RS.open)?RS.id:TRACKS[synT].id;if(!ST.idx||!ST.idx.length)return;const cur=ST.idx.findIndex(f=>wv()[id]&&f.rel===wv()[id].rel);
    const i=((cur<0?0:cur+d)%ST.idx.length+ST.idx.length)%ST.idx.length;choose(id,ST.idx[i])}
  /* the synth card: preset, ‹ ›, the folder, and what the engine says about the preset */
  function card(){const id=TRACKS[synT].id;if((S.inst[id]||'analog')!=='wave')return;const ob=document.getElementById('engOpts');if(!ob)return;
    const k=MEL_IDS.indexOf(id),W=wv()[id],inf=ST.info[k]||{},busy=ST.loading[k]!=null;ob.hidden=false;ob.innerHTML='';
    const mk=(txt,fn,cls)=>{const b=document.createElement('button');b.className='eopt'+(cls?' '+cls:'');b.textContent=txt;b.onclick=fn;ob.appendChild(b);return b};
    mk('‹',()=>step(-1));const p=mk((busy?'loading · ':'preset · ')+(W&&W.name?W.name:'pick a Serum preset')+' ▾',ev=>browse(ev.currentTarget),'on');mk('›',()=>step(1));if(window.__ear)ob.appendChild(__ear.btn('eopt'));   /* (v497) hear each preset as you change, or not */
    mk(ST.root?'folder · '+ST.root.name:'choose the Serum folder',()=>pickFolder());
    const msg=!W?'Pick the folder that holds Presets and Tables.':inf.err?(inf.err==='no Serum folder'?'Choose your Serum folder on this device.':'Not loaded: '+inf.err):
      window.__natIsOn&&!__natIsOn()?'Wave plays in the app engine: it switches on when you pick a preset.':
      inf.log?inf.log.trim().split('\n').map(l=>l.replace(/^missing table /,'missing table: ').replace(/ not yet$/,' (coming)')).slice(0,3).join(' · '):'';
    if(msg){const s=document.createElement('small');s.className='wv-msg';s.textContent=msg;ob.appendChild(s)}p.title=W?W.rel:''}
  function refresh(){try{if(TRACKS[synT]&&S.inst[TRACKS[synT].id]==='wave'){card();dials(TRACKS[synT].id)}}catch(e){globalThis.__el&&globalThis.__el(e)}}
  {const _ri=refreshInst;refreshInst=function(){const r=_ri.apply(this,arguments);try{card();if(S.inst[TRACKS[synT].id]==='wave')dials(TRACKS[synT].id)}catch(e){globalThis.__el&&globalThis.__el(e)}return r}}
  /* the engine picture: the preset's name */
  {const _d=drawEng;drawEng=function(now){const id=TRACKS[synT].id;if(S.inst[id]!=='wave')return _d.apply(this,arguments);const f=fit($('#engCv'));if(!f)return;const {c,w,h}=f;
    const W=wv()[id],k=MEL_IDS.indexOf(id),hh=hitT.get(synT),el=hh&&ctx?ctx.currentTime-hh.t:99,a=el>=0&&el<2?Math.exp(-el*2):0;
    c.strokeStyle=rgba(engCol.acc,.25+a*.5);c.lineWidth=1.4;c.beginPath();for(let x=0;x<=w;x+=3){const u=x/w,y=h*.5+Math.sin(u*Math.PI*6+now/600)*h*.18*(.4+a)*Math.sin(u*Math.PI);x?c.lineTo(x,y):c.moveTo(x,y)}c.stroke();
    c.fillStyle=engCol.fg;c.font='300 22px "BLONDA Sans",system-ui';c.fillText((W&&W.name)||'Wave',10,30);
    c.font='500 9px "BLONDA Mono",monospace';c.globalAlpha=.6;c.fillText(ST.loading[k]!=null?'loading…':W?'serum 2 preset · app engine':'pick a preset below',10,h-10);c.globalAlpha=1}}
  const css=document.createElement('style');css.textContent='.edial.wv-set small::after{content:" ·"}.wv-msg{flex-basis:100%;font:10px var(--f-mono,monospace);color:rgba(232,230,220,.55);padding:2px 2px 0}';document.head.appendChild(css);
  roots().then(()=>{index();sync()});
  window.__wave={st:ST,sync,load,index,browse,step,choose,pickFolder,send,sendAll,save:()=>save(),MEL_IDS,items,saveMine,chooseMine};   /* (v448) the editor (256zg) uses these */
})();
