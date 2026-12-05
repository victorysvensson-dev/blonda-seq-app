/* ================= (v414) Kits. A kit is the sound of every drum track (its sample or model, its knobs, its sample edit and
   chop). Save the drums you have as a kit (keyboard pads · save kit, or kits ▾ in the pattern module) and step through your
   kits with ‹ › in the keyboard pads; kits are kept in the app, so every project can use them.
   Connected to: S.dk / S.params / S.se / S.chop of the drum tracks (as random kit; the native engine gets them like any sound
   change), locked tracks are skipped, undo takes a kit back, the kit's name is saved with the project (S.kitName). ================= */
(()=>{const LS='blonda.kits';
  const all=()=>{try{const a=JSON.parse(localStorage.getItem(LS)||'[]');return Array.isArray(a)?a:[]}catch(e){return []}};
  const put=a=>{try{localStorage.setItem(LS,JSON.stringify(a));return true}catch(e){toast('Storage is full – the kit could not be saved');return false}};
  const drums=()=>(typeof trkDrums==='function'?trkDrums():TRACKS.map((t,i)=>i).filter(i=>!TRACKS[i].mel));
  const cp=o=>o==null?null:JSON.parse(JSON.stringify(o));
  function grab(name){const T={};drums().forEach(i=>{const id=TRACKS[i].id;T[id]={dk:S.dk[id]||null,p:cp(S.params[id]),se:cp(S.se&&S.se[id]),chop:cp(S.chop&&S.chop[id])}});return {name,t:Date.now(),tracks:T}}
  function apply(k){if(!k||!k.tracks)return;initAudio();if(typeof pushHist==='function')pushHist();
    let miss=0;TRACKS.forEach((t,i)=>{const x=k.tracks[t.id];if(!x||t.mel)return;if(S.lock&&S.lock[t.id])return;
      if(x.dk&&x.dk.startsWith('smp:')&&!SMP.has(x.dk.slice(4))){miss++;return}   /* its sample is gone from the library: the track keeps its sound */
      if(x.dk)S.dk[t.id]=x.dk;else delete S.dk[t.id];if(x.p)S.params[t.id]=Object.assign(S.params[t.id]||{},cp(x.p));
      if(!S.se)S.se={};if(x.se)S.se[t.id]=cp(x.se);else delete S.se[t.id];if(!S.chop)S.chop={};if(x.chop)S.chop[t.id]=cp(x.chop);else delete S.chop[t.id];
      const dm=S.dk[t.id];if(dm&&dm.startsWith('smp:')){const sm=SMP.get(dm.slice(4));if(sm)ensureBuf(sm).then(()=>{try{applyTrack(i)}catch(e){globalThis.__el&&globalThis.__el(e)}})}
      try{applyTrack(i)}catch(e){globalThis.__el&&globalThis.__el(e)}});
    S.kitName=k.name;save();try{refreshInst();renderSnd();renderDial();renderAll()}catch(e){globalThis.__el&&globalThis.__el(e)}toast('kit · '+k.name+(miss?' · '+miss+' sample'+(miss>1?'s':'')+' missing from the library, kept as they were':''))}
  function saveAs(name){name=String(name||'').trim().slice(0,40);if(!name)return;const a=all(),k=grab(name),i=a.findIndex(x=>x.name.toLowerCase()===name.toLowerCase());if(i>=0)a[i]=k;else a.push(k);
    if(put(a)){S.kitName=name;save();toast('kit saved · '+name)}}
  function saveAsk(anchor){const def=S.kitName||('kit '+(all().length+1));if(window.pickAsk)pickAsk(anchor,'Name of the kit',def,n=>saveAs(n));else saveAs(prompt('Name of the kit',def))}
  function step(d){const a=all();if(!a.length){toast('No kits yet · save kit keeps the drums you have');return}let i=a.findIndex(x=>x.name===S.kitName);i=i<0?(d>0?0:a.length-1):(i+d+a.length)%a.length;apply(a[i])}
  function random(){if(typeof randomKit==='function'){randomKit();S.kitName='random kit';save()}}
  function menu(anchor){const a=all(),L=a.map(x=>x.name),G=a.map(()=>'kits');L.push('save these drums as a kit …');G.push('');if(a.length){L.push('delete a kit …');G.push('')}
    if(!window.pickShow){step(1);return}
    pickShow(anchor,L,a.findIndex(x=>x.name===S.kitName),i=>{if(i<a.length)apply(a[i]);else if(i===a.length)saveAsk(anchor);
      else pickShow(anchor,a.map(x=>x.name),-1,j=>{const b=all();const n=b[j]&&b[j].name;b.splice(j,1);put(b);toast('kit deleted · '+n)},a.map(()=>'delete'))},G)}
  window.__kits={name:()=>S.kitName||'',list:all,apply,step,random,saveAs,saveAsk,menu};
  /* kits ▾ in the pattern module, next to random kit */
  {const k=document.getElementById('actKit');if(k){const b=document.createElement('button');b.className='chip kit-btn';b.id='actKits';b.title='Your kits: load one, or save the drums you have';b.textContent='kits ▾';b.onclick=e=>{e.stopPropagation();menu(b)};k.after(b)}}
})();
