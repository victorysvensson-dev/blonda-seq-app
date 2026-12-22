/* ================= (v393) long press: a menu of shortcuts =================
   Hold a track's name (the pattern, the synths, the mixer, the pads) or a pattern button (A–D) for half a second: a small
   menu opens beside the finger with what you most often want to do there, so the modules can stay clean.
   Track: clear it in this pattern, roll the dice, a variation, copy / paste its steps, mute, solo, lock, open its editor or synth.
   (v433) Track: also clear in all patterns. Module (hold the pattern card's or the synths card's title): clear its drums / synths in
   this pattern or in all four. Undo takes it back (pushHist); synth notes (S.roll) are cleared too, and a starter layer that writes
   a cleared synth track turns off, or it would fill it again.
   Pattern: copy, paste, clear, duplicate to the next pattern. A tap still does what it did; only a held press opens the menu.
   (v518) A right-click (Mac, a mouse) opens the same menu at once – also on the synth card's track tabs and the piano roll's
   tracks. "rename" in a track's menu: its own name (S.tname, 101 uName) shows everywhere – rows, mixer, pads, tabs, menus,
   exports; empty or "original name" gives back the automatic one. Undo takes it back; it is saved with the project. */
/* (v408) the dice on a synth track (long press) rolls only that synth: new notes in the dice's style and chords, the drums
   and the other synths stay as they are (before, it rolled the whole pattern's drums) */
function diceSynth(i){const t=TRACKS[i];if(!t||!t.mel)return;const pi=S.pat;if(!S.roll[pi])return;pushHist();const d=dState(),G={bass:genBassS,keys:genKeysS,pad:genPadS,lead:genLeadS},src=G[t.id]?t.id:'lead';
  const keep=JSON.parse(JSON.stringify(S.roll[pi][src]||[])),keepRow=JSON.parse(JSON.stringify(S.pats[pi][TI(src)]));
  try{G[src](pi,d,4);if(src!==t.id){S.roll[pi][t.id]=JSON.parse(JSON.stringify(S.roll[pi][src]||[]));S.roll[pi][src]=keep;S.pats[pi][TI(src)].splice(0,16,...keepRow);syncCells(pi,i)}}
  catch(e){globalThis.__el&&globalThis.__el(e)}
  renderAll();save();toast((t.name||t.id).toLowerCase()+' · new notes')}
(()=>{
  const st=document.createElement('style');st.textContent=`
.lpm{position:fixed;z-index:400;min-width:208px;max-width:260px;padding:6px;border-radius:12px;background:#151615;color:#ECEAE3;
  box-shadow:0 0 0 1px rgba(255,255,255,.1),0 18px 50px rgba(0,0,0,.6);font:500 11px var(--f-mono);animation:lpmIn .16s cubic-bezier(.2,1.1,.4,1) both;-webkit-user-select:none;user-select:none}
@keyframes lpmIn{from{transform:scale(.94);opacity:0}to{transform:none;opacity:1}}
.lpm-h{display:flex;align-items:center;gap:8px;padding:8px 10px 10px;margin-bottom:4px;box-shadow:inset 0 -1px 0 rgba(255,255,255,.08)}
.lpm-h i{width:8px;height:8px;border-radius:50%;background:var(--c,#F2C318);flex:none}
.lpm-h b{font:400 15px var(--f-dot,'BLONDA Dot'),monospace;letter-spacing:.04em;font-weight:400}
.lpm-h small{margin-left:auto;opacity:.45;font-size:9px;letter-spacing:.1em;text-transform:uppercase}
.lpm button{display:flex;align-items:center;gap:10px;width:100%;height:36px;padding:0 10px;border:0;border-radius:8px;background:transparent;color:inherit;font:inherit;text-align:left;cursor:pointer}
.lpm button:hover,.lpm button:focus-visible{background:rgba(255,255,255,.07);outline:none}
.lpm button em{margin-left:auto;font-style:normal;opacity:.4;font-size:9.5px}
.lpm button.on em{opacity:1;color:#F2C318}
.lpm button.warn{color:#F2A08A}
.lpm hr{border:0;height:1px;background:rgba(255,255,255,.08);margin:4px 6px}
.lpm-bg{position:fixed;inset:0;z-index:399}
.lpm input{display:block;width:100%;box-sizing:border-box;height:38px;margin:4px 0 6px;padding:0 10px;border:0;border-radius:8px;background:rgba(255,255,255,.06);box-shadow:inset 0 0 0 1px rgba(255,255,255,.14);color:#ECEAE3;font:400 15px var(--f-linje,'BLONDA Linje'),var(--f-mono,monospace);outline:none}
.lpm input:focus{box-shadow:inset 0 0 0 1px #F2C318}
.lpm .lpm-row{display:flex;gap:6px}.lpm .lpm-row button{justify-content:center;box-shadow:inset 0 0 0 1px rgba(255,255,255,.14)}.lpm .lpm-row button.go{background:#ECEAE3;color:#111211}
html.coarse .row .rl,.ms .mlab,.ms .nm,.patseg .pat{-webkit-touch-callout:none;-webkit-user-select:none;user-select:none}`;document.head.appendChild(st);
  let clipTrack=null,clipPat=null;
  function close(){document.querySelectorAll('.lpm,.lpm-bg').forEach(e=>e.remove())}
  function open(x,y,head,items){close();const bg=document.createElement('div');bg.className='lpm-bg';bg.addEventListener('pointerdown',e=>{e.preventDefault();close()});
    const m=document.createElement('div');m.className='lpm';m.setAttribute('role','menu');
    m.innerHTML=`<div class="lpm-h"><i style="--c:${head.c||'#F2C318'}"></i><b>${head.t}</b><small>${head.s||''}</small></div>`;
    items.forEach(it=>{if(it==='-'){m.appendChild(document.createElement('hr'));return}const b=document.createElement('button');b.setAttribute('role','menuitem');b.className=(it.on?'on ':'')+(it.warn?'warn':'');
      b.innerHTML=`<span>${it.l}</span>${it.k!=null?`<em>${it.k}</em>`:''}`;b.onclick=e=>{e.stopPropagation();close();try{it.f()}catch(err){globalThis.__el&&globalThis.__el(err)}};m.appendChild(b)});
    document.body.append(bg,m);const r=m.getBoundingClientRect(),W=innerWidth,H=innerHeight;let L=x+12,T=y-20;if(L+r.width>W-8)L=x-r.width-12;if(L<8)L=8;if(T+r.height>H-8)T=H-r.height-8;if(T<8)T=8;
    m.style.left=L+'px';m.style.top=T+'px';const f=m.querySelector('button');if(f)f.focus({preventScroll:true});
    m.addEventListener('keydown',e=>{if(e.key==='Escape')close()})}
  const nm=i=>(typeof trkLabel==='function'?trkLabel(i,16):TRACKS[i].name).replace(/^✂ /,'').toLowerCase();
  const strip=i=>typeof mxEl!=='undefined'&&mxEl&&mxEl.querySelector(`.ms[data-ti="${i}"]`);
  /* (v433) clearing a track in one or all patterns: a synth's notes live in S.roll (its cells follow them), a drum's in its cells.
     A synth track the starter writes would fill up again, so that starter layer turns off (said in the toast). */
  function clearTrack(i,pats){const t=TRACKS[i];let n=0;pats.forEach(pi=>{if(t.mel){if(S.roll&&S.roll[pi]&&S.roll[pi][t.id]){n+=S.roll[pi][t.id].length;S.roll[pi][t.id]=[]}try{syncCells(pi,i)}catch(e){}}
      (S.pats[pi][i]||[]).forEach(c=>{if(c.v)n++;clrStep(c)})});
    let off='';if(t.mel){try{const P=stx(),ly=Object.keys(STX_LTRK).find(k=>STX_LTRK[k]===t.id);if(P.on&&ly&&P.lay&&P.lay[ly]&&!(S.lock&&S.lock[t.id])){P.lay[ly]=0;off=t.id}}catch(e){}}return off}
  const stepsIn=(i,pi)=>{const t=TRACKS[i];return t.mel?((S.roll&&S.roll[pi]&&S.roll[pi][t.id])||[]).length:(S.pats[pi][i]||[]).filter(c=>c.v).length};
  const after=(msg,offs)=>{try{commit(true)}catch(e){}renderCells();try{renderAll()}catch(e){}save();offs=offs.filter(Boolean);toast(msg+(offs.length?' · the starter stops playing '+offs.join(', '):''))};
  /* a module (the pattern card's drums, the synths card's synths): clear it in this pattern or in all four */
  function moduleMenu(card,x,y){const mel=card==='synths',P='ABCD'[S.pat],ids=(window.trkList?trkList():TRACKS.map((_,i)=>i)).filter(i=>!!TRACKS[i].mel===mel),name=mel?'synths':'drums';
    const cnt=pats=>ids.reduce((a,i)=>a+pats.reduce((b,pi)=>b+stepsIn(i,pi),0),0);
    open(x,y,{t:name,s:ids.length+' tracks'},[
      {l:'clear '+name+' in pattern '+P,k:cnt([S.pat])+(mel?' notes':' steps'),warn:true,f:()=>{pushHist();const o=ids.map(i=>clearTrack(i,[S.pat]));after(name+' cleared in '+P,o)}},
      {l:'clear '+name+' in all patterns',k:cnt([0,1,2,3])+(mel?' notes':' steps'),warn:true,f:()=>{pushHist();const o=ids.map(i=>clearTrack(i,[0,1,2,3]));after(name+' cleared in A–D',o)}}])}
  function trackMenu(i,x,y){const t=TRACKS[i];if(!t)return;const row=S.pats[S.pat][i]||[],n=row.filter(c=>c.v).length,P='ABCD'[S.pat];
    const card=t.mel?'synth':'editor',lockEl=document.querySelector(`.row[data-ti="${i}"] .lock`),locked=!!(S.lock&&S.lock[t.id]);
    open(x,y,{t:nm(i),c:t.hex,s:t.mel?'synth':'drum'},[
      {l:'clear in pattern '+P,k:stepsIn(i,S.pat)+(t.mel?' notes':' steps'),warn:true,f:()=>{pushHist();after(nm(i)+' cleared in '+P,[clearTrack(i,[S.pat])])}},
      {l:'clear in all patterns',k:[0,1,2,3].reduce((a,pi)=>a+stepsIn(i,pi),0)+(t.mel?' notes':' steps'),warn:true,f:()=>{pushHist();after(nm(i)+' cleared in A–D',[clearTrack(i,[0,1,2,3])])}},
      {l:'roll the dice',k:t.mel?'this synth':'drums',f:()=>{select(i);if(t.mel)diceSynth(i);else $('#actDice').click()}},
      {l:'variation',f:()=>{select(i);$('#actVar').click()}},'-',
      {l:'copy steps',f:()=>{clipTrack={mel:!!t.mel,row:JSON.parse(JSON.stringify(row))};toast(nm(i)+' copied')}},
      ...(clipTrack&&clipTrack.mel===!!t.mel?[{l:'paste steps',f:()=>{pushHist();const src=clipTrack.row;row.forEach((c,s)=>{clrStep(c);if(src[s])Object.assign(c,JSON.parse(JSON.stringify(src[s])))});renderCells();save();toast('pasted on '+nm(i))}}]:[]),'-',
      {l:'mute',on:!!S.mute[i],k:S.mute[i]?'on':'off',f:()=>{S.mute[i]=S.mute[i]?0:1;applyAll();renderSel();save()}},
      {l:'solo',on:!!(S.solos&&S.solos[i]),k:S.solos&&S.solos[i]?'on':'off',f:()=>{const s=strip(i);if(s&&s.querySelector('.s'))s.querySelector('.s').click();else{soloTog(i);applyAll();renderSel();save()}}},
      ...(lockEl?[{l:'lock from the dice',on:locked,k:locked?'on':'off',f:()=>lockEl.click()}]:[]),'-',
      {l:'motion',on:!!(window.MOTION&&MOTION.on(t.id)),k:window.MOTION&&MOTION.on(t.id)?Math.round(S.mo[t.id].a*100)+'%':'off',f:()=>{if(window.MOTION)MOTION.open(t.id,x,y)}},   /* (v528) 256zzf */
      ...(!t.mel&&window.__dmap?[{l:'map',on:!!(S.dmap&&S.dmap[t.id]&&S.dmap[t.id].p&&S.dmap[t.id].p.length),k:S.dmap&&S.dmap[t.id]&&S.dmap[t.id].p&&S.dmap[t.id].p.length?S.dmap[t.id].p.length+' points':'off',f:()=>__dmap.open(t.id,x,y)}]:[]),   /* (v538) 256zzj */
      {l:'rename',k:uName(t.id)?'own name':'',f:()=>renameDlg(i,x,y)},
      {l:t.mel?'open synth':'open editor',k:'full screen',f:()=>{select(i);const c=document.querySelector(`.card[data-card="${card}"]`);const fb=c&&c.querySelector('.cfull');if(fb&&!c.closest('.fullhost'))fb.click()}}])}
  /* (v518) rename a track */
  function renameDlg(i,x,y){const t=TRACKS[i];if(!t)return;close();const bg=document.createElement('div');bg.className='lpm-bg';bg.addEventListener('pointerdown',e=>{e.preventDefault();close()});
    const m=document.createElement('div');m.className='lpm';m.innerHTML=`<div class="lpm-h"><i style="--c:${t.hex||'#F2C318'}"></i><b>rename</b><small>${t.mel?'synth':'drum'}</small></div><input maxlength="24" spellcheck="false" autocomplete="off"><div class="lpm-row"><button class="go">save</button><button class="og">original name</button></div>`;
    const inp=m.querySelector('input');inp.value=uName(t.id)||nm(i);
    const set=v=>{v=String(v||'').trim().slice(0,24);const had=uName(t.id);if(v===had)return close();pushHist();if(!S.tname||typeof S.tname!=='object')S.tname={};if(v)S.tname[t.id]=v;else delete S.tname[t.id];close();
      try{renderCells();renderAll()}catch(e){}try{if(t.mel)refreshInst()}catch(e){}try{typeof relabel==='function'&&relabel()}catch(e){}save();toast(v?'renamed · '+v.toLowerCase():'original name · '+nm(i))};
    m.querySelector('.go').onclick=e=>{e.stopPropagation();set(inp.value)};m.querySelector('.og').onclick=e=>{e.stopPropagation();set('')};
    inp.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Enter'){e.preventDefault();set(inp.value)}else if(e.key==='Escape')close()});
    document.body.append(bg,m);const r=m.getBoundingClientRect(),W=innerWidth,H=innerHeight;let L=x+12,T=y-20;if(L+r.width>W-8)L=x-r.width-12;if(L<8)L=8;if(T+r.height>H-8)T=H-r.height-8;if(T<8)T=8;
    m.style.left=L+'px';m.style.top=T+'px';setTimeout(()=>{inp.focus();inp.select()},30)}
  function patMenu(k,x,y){const P='ABCD'[k],has=S.pats[k].some(r=>r.some(c=>c.v));
    open(x,y,{t:'pattern '+P,c:getComputedStyle(document.querySelector(`.patseg .pat[data-p="${k}"]`)).getPropertyValue('--c')||'#F2C318',s:has?'':'empty'},[
      {l:'copy pattern',f:()=>{clipPat=JSON.parse(JSON.stringify(S.pats[k]));toast('pattern '+P+' copied')}},
      ...(clipPat?[{l:'paste here',warn:true,f:()=>{pushHist();S.pats[k]=JSON.parse(JSON.stringify(clipPat));renderCells();renderAll();save();toast('pasted on '+P)}}]:[]),
      ...(k<3?[{l:'duplicate to '+'ABCD'[k+1],warn:true,f:()=>{pushHist();S.pats[k+1]=JSON.parse(JSON.stringify(S.pats[k]));renderAll();save();toast(P+' copied to '+'ABCD'[k+1])}}]:[]),'-',
      {l:'clear pattern '+P,warn:true,f:()=>{pushHist();S.pats[k].forEach(r=>r.forEach(clrStep));renderCells();renderAll();save();toast('pattern '+P+' cleared')}}])}
  /* the gesture: 480 ms held without moving; the click after it is swallowed */
  const SEL='.row[data-ti] .rl,.ms[data-ti] .mlab,.ms[data-ti] .nm,.pads [data-ti],.patseg .pat,.card[data-card="grid"]>.cap,.card[data-card="synths"]>.cap,#synSeg button[data-t],.rtk[data-t]';
  let T=0,sx=0,sy=0,el=null,fired=false;
  document.addEventListener('pointerdown',e=>{const t=e.target.closest&&e.target.closest(SEL);if(!t||e.button>0)return;if(t.matches('.cap')&&e.target.closest('button,input,select'))return;el=t;fired=false;sx=e.clientX;sy=e.clientY;clearTimeout(T);
    T=setTimeout(()=>{if(!el)return;fired=true;if(navigator.vibrate)try{navigator.vibrate(8)}catch(_){globalThis.__el&&globalThis.__el(_)}
      openFor(el,sx,sy)},480)},true);
  function openFor(el,x,y){if(el.matches('.patseg .pat'))patMenu(+el.dataset.p,x,y);else if(el.matches('.cap'))moduleMenu(el.closest('.card').dataset.card,x,y);else{const host=el.closest('[data-ti]'),ti=host?+host.dataset.ti:+el.dataset.t;if(TRACKS[ti])trackMenu(ti,x,y)}}
  document.addEventListener('pointermove',e=>{if(el&&Math.hypot(e.clientX-sx,e.clientY-sy)>8){clearTimeout(T);el=null}},true);
  const end=()=>{clearTimeout(T);el=null};document.addEventListener('pointerup',end,true);document.addEventListener('pointercancel',end,true);
  document.addEventListener('click',e=>{if(fired){fired=false;e.stopPropagation();e.preventDefault()}},true);
  /* (v518) right-click: the same menu at once (a mouse or trackpad; on touch the held press already opened it) */
  let lastPT='mouse';document.addEventListener('pointerdown',e=>{lastPT=e.pointerType||'mouse'},true);
  document.addEventListener('contextmenu',e=>{const t=e.target.closest&&e.target.closest(SEL);if(!t)return;e.preventDefault();if(lastPT==='touch'||fired||document.querySelector('.lpm'))return;clearTimeout(T);el=null;try{openFor(t,e.clientX,e.clientY)}catch(err){globalThis.__el&&globalThis.__el(err)}},true);
  window.__lpm={open,close,trackMenu,patMenu,moduleMenu,renameDlg}})();
