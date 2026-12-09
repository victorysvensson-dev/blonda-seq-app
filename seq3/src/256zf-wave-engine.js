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
   - iPad and Mac: the picker list (190 pickShow, with search and folder groups) and the card's own option row are used,
     so the layout is the synth card's own on both.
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
  async function load(k,rel){const id=MEL_IDS[k];ST.loading[k]=rel;refresh();
    try{const o=await N().call('wave',{kind:'serum',rel,tr:k});if(ST.loading[k]!==rel)return;
      if(o.err){ST.info[k]={err:o.err};ST.loaded[k]=null}else{ST.loaded[k]=rel;ST.info[k]={log:o.log||'',name:o.name||''};const W=wv()[id];if(W&&W.rel===rel&&o.name&&!W.name)W.name=o.name}}
    catch(e){ST.info[k]={err:String(e&&e.message||e)}}finally{if(ST.loading[k]===rel)delete ST.loading[k];refresh()}}
  function sync(){MEL_IDS.forEach((id,k)=>{const W=wv()[id],want=S.inst[id]==='wave'&&W&&W.rel?W.rel:null;
    if(want&&ST.loaded[k]!==want&&ST.loading[k]!==want)load(k,want);
    else if(!want&&S.inst[id]==='wave'&&ST.loaded[k]&&ST.loading[k]==null){ST.loaded[k]=null;delete ST.info[k];N().call('wave-clear',{tr:k}).catch(()=>{})}})}   /* a project without a preset on this track: silence, not the last one */
  setInterval(()=>{try{sync()}catch(e){globalThis.__el&&globalThis.__el(e)}},700);
  function choose(id,f){const k=MEL_IDS.indexOf(id);if(k<0)return;pushHist();wv()[id]={rel:f.rel,name:f.name};if(S.inst[id]!=='wave')S.inst[id]='wave';save();
    if(window.__natIsOn&&!__natIsOn()&&window.__natSetOn){__natSetOn(true);toast('App engine on: Wave plays there')}
    load(k,f.rel).then(()=>{try{synPreview()}catch(e){globalThis.__el&&globalThis.__el(e)}})}
  async function browse(anchor){const id=TRACKS[synT].id;if(!await roots()){pickFolder();return}
    const L=await index();if(!L||!L.length){toast('No presets in the index yet: rescanning');const s=await N().call('scan',{kind:'serum'});await index(true);if(!ST.idx||!ST.idx.length){toast('No .SerumPreset files in '+(ST.root&&ST.root.name||'the folder')+(s.err?': '+s.err:''));return}}
    const cur=ST.idx.findIndex(f=>wv()[id]&&f.rel===wv()[id].rel);
    if(window.pickShow)pickShow(anchor,ST.idx.map(f=>f.name),cur,i=>choose(id,ST.idx[i]),ST.idx.map(f=>f.grp))}
  function step(d){const id=TRACKS[synT].id;if(!ST.idx||!ST.idx.length)return;const cur=ST.idx.findIndex(f=>wv()[id]&&f.rel===wv()[id].rel);
    const i=((cur<0?0:cur+d)%ST.idx.length+ST.idx.length)%ST.idx.length;choose(id,ST.idx[i])}
  /* the synth card: preset, ‹ ›, the folder, and what the engine says about the preset */
  function card(){const id=TRACKS[synT].id;if((S.inst[id]||'analog')!=='wave')return;const ob=document.getElementById('engOpts');if(!ob)return;
    const k=MEL_IDS.indexOf(id),W=wv()[id],inf=ST.info[k]||{},busy=ST.loading[k]!=null;ob.hidden=false;ob.innerHTML='';
    const mk=(txt,fn,cls)=>{const b=document.createElement('button');b.className='eopt'+(cls?' '+cls:'');b.textContent=txt;b.onclick=fn;ob.appendChild(b);return b};
    mk('‹',()=>step(-1));const p=mk((busy?'loading · ':'preset · ')+(W&&W.name?W.name:'pick a Serum preset')+' ▾',ev=>browse(ev.currentTarget),'on');mk('›',()=>step(1));
    mk(ST.root?'folder · '+ST.root.name:'choose the Serum folder',()=>pickFolder());
    const msg=!W?'Pick the folder that holds Presets and Tables.':inf.err?(inf.err==='no Serum folder'?'Choose your Serum folder on this device.':'Not loaded: '+inf.err):
      window.__natIsOn&&!__natIsOn()?'Wave plays in the app engine: it switches on when you pick a preset.':
      inf.log?inf.log.trim().split('\n').map(l=>l.replace(/^missing table /,'missing table: ').replace(/ not yet$/,' (coming)')).slice(0,3).join(' · '):'';
    if(msg){const s=document.createElement('small');s.className='wv-msg';s.textContent=msg;ob.appendChild(s)}p.title=W?W.rel:''}
  function refresh(){try{if(TRACKS[synT]&&S.inst[TRACKS[synT].id]==='wave')card()}catch(e){globalThis.__el&&globalThis.__el(e)}}
  {const _ri=refreshInst;refreshInst=function(){const r=_ri.apply(this,arguments);try{card()}catch(e){globalThis.__el&&globalThis.__el(e)}return r}}
  /* the engine picture: the preset's name */
  {const _d=drawEng;drawEng=function(now){const id=TRACKS[synT].id;if(S.inst[id]!=='wave')return _d.apply(this,arguments);const f=fit($('#engCv'));if(!f)return;const {c,w,h}=f;
    const W=wv()[id],k=MEL_IDS.indexOf(id),hh=hitT.get(synT),el=hh&&ctx?ctx.currentTime-hh.t:99,a=el>=0&&el<2?Math.exp(-el*2):0;
    c.strokeStyle=rgba(engCol.acc,.25+a*.5);c.lineWidth=1.4;c.beginPath();for(let x=0;x<=w;x+=3){const u=x/w,y=h*.5+Math.sin(u*Math.PI*6+now/600)*h*.18*(.4+a)*Math.sin(u*Math.PI);x?c.lineTo(x,y):c.moveTo(x,y)}c.stroke();
    c.fillStyle=engCol.fg;c.font='300 22px "BLONDA Sans",system-ui';c.fillText((W&&W.name)||'Wave',10,30);
    c.font='500 9px "BLONDA Mono",monospace';c.globalAlpha=.6;c.fillText(ST.loading[k]!=null?'loading…':W?'serum 2 preset · app engine':'pick a preset below',10,h-10);c.globalAlpha=1}}
  const css=document.createElement('style');css.textContent='.wv-msg{flex-basis:100%;font:10px var(--f-mono,monospace);color:rgba(232,230,220,.55);padding:2px 2px 0}';document.head.appendChild(css);
  roots().then(()=>{index();sync()});
  window.__wave={st:ST,sync,load,index};
})();
