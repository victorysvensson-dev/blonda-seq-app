/* ================= (v394) the synth module: simple when small, everything in full screen =================
   - small: the track tabs, the engine's own picture and knobs (as before), and under them the track's SOUND (level, tone,
     pan, echo, space) and FX (drive, filter, insert effects) in the same layout as the drum editor. The row of every engine is
     gone from the small view (it is in the full screen editor), and so is the separate "synth" button.
   - full screen (the ⤢ button) opens the synth editor with everything: engines, all knobs, modulation, presets. */
(()=>{const card=document.querySelector('.card[data-card="synth"]');if(!card)return;
  const st=document.createElement('style');st.textContent=`
.card[data-card="synth"] #engs,.card[data-card="synth"] #rsOpen{display:none!important}
.card[data-card="synth"] .sy-x{padding:0 2px 4px}
.card[data-card="synth"] .sy-x .ed-sec{display:flex;align-items:center;gap:8px;margin:14px 0 8px;font:500 9px var(--f-mono);letter-spacing:.12em;text-transform:uppercase;color:rgba(var(--dk-ink,236,234,227),.5)}
.card[data-card="synth"] .sy-x .ed-sec::after{content:"";flex:1;height:1px;background:var(--dk-line,rgba(255,255,255,.12))}
.card[data-card="synth"] .sy-x .ed-sec b{font-weight:500;color:rgba(var(--dk-ink,236,234,227),.85);letter-spacing:.06em;text-transform:none}
.card[data-card="synth"] .sy-x .ed-k{display:grid;grid-template-columns:repeat(var(--n,5),minmax(0,1fr));justify-items:center;align-items:start}
.card[data-card="synth"] .sy-x .ed-k>.knob{width:100%;padding:2px 0}
.card[data-card="synth"] .sy-x .ed-k>.knob+.knob{box-shadow:inset 1px 0 0 var(--dk-line,rgba(255,255,255,.08))}
.card[data-card="synth"] .sy-x .ed-fx2{display:grid;grid-template-columns:minmax(0,2fr) minmax(0,3fr);align-items:center}
.card[data-card="synth"] .sy-x .ed-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center;padding-left:12px;min-height:56px;align-content:center;box-shadow:inset 1px 0 0 var(--dk-line,rgba(255,255,255,.08))}
.card[data-card="synth"] .sy-x .ed-row button{font:500 10px var(--f-mono);height:26px;padding:0 10px;border:0;border-radius:var(--dk-r2,4px);background:transparent;color:inherit;cursor:pointer;box-shadow:inset 0 0 0 1px var(--dk-line,rgba(255,255,255,.16));opacity:.75}
.card[data-card="synth"] .sy-x .ed-row button.on{background:#ECEAE3;color:#111211;box-shadow:none;opacity:1}
.card[data-card="synth"] .sy-eng{display:flex;align-items:center;gap:8px;margin:2px 0 10px;font:500 10px var(--f-mono);letter-spacing:.04em}
.card[data-card="synth"] .sy-eng i{width:7px;height:7px;border-radius:50%;background:var(--tc,#F2C318)}
.card[data-card="synth"] .sy-eng button{margin-left:auto;font:500 10px var(--f-mono);height:24px;padding:0 10px;border:0;border-radius:var(--dk-r2,4px);background:transparent;color:inherit;opacity:.7;box-shadow:inset 0 0 0 1px var(--dk-line,rgba(255,255,255,.16));cursor:pointer}`;
  document.head.appendChild(st);
  /* full screen = the synth editor */
  card.addEventListener('click',e=>{const f=e.target.closest('.cfull');if(!f||!card.contains(f)||card.closest('.fullhost'))return;e.stopPropagation();e.preventDefault();const o=document.getElementById('rsOpen');if(o)o.click()},true);
  /* the engine line (replaces the row of every engine) and the sound / fx section */
  const engs=document.getElementById('engs');const line=document.createElement('div');line.className='sy-eng';line.innerHTML='<i></i><span></span><button>engines + presets</button>';
  if(engs)engs.after(line);line.querySelector('button').onclick=e=>{e.stopPropagation();const o=document.getElementById('rsOpen');if(o)o.click()};
  const x=document.createElement('div');x.className='sy-x';x.innerHTML=`<div class="ed-sec">sound</div><div class="ed-k" data-s="snd" style="--n:5"></div>
    <div class="ed-sec">fx</div><div class="ed-fx2"><div class="ed-k" data-s="fx" style="--n:2"></div><div class="ed-row"></div></div>`;
  (card.querySelector('.syn-in')||card).appendChild(x);
  const TI=()=>{const i=typeof synT==='number'?synT:S.sel;return TRACKS[i]&&TRACKS[i].mel?i:TRACKS.findIndex(t=>t.mel)};
  const at=(f)=>{const o=S.sel;S.sel=TI();try{return f()}finally{S.sel=o}};
  const pct=v=>String(Math.round(v*100));
  const F={level:pct,tone:v=>Math.abs(v-.5)<.01?'0':(v<.5?'−':'+')+Math.round(Math.abs(v-.5)*200),pan:v=>Math.abs(v)<.02?'C':(v<0?'L':'R')+Math.round(Math.abs(v)*50),echo:pct,space:pct};
  let built=-1,knobs=[],insKey='';
  function build(){built=TI();knobs=[];const t=TRACKS[built];if(!t)return;card.style.setProperty('--tc',t.hex);const sn=x.querySelector('[data-s="snd"]'),fx=x.querySelector('[data-s="fx"]');sn.innerHTML=fx.innerHTML='';
    ['level','tone','pan','echo','space'].forEach(k=>{const [a,b]=SKEY[k];knobs.push(knob(sn,{label:k,min:a,max:b,def:DEF_P[t.id]?DEF_P[t.id][k]:0,fmt:F[k],ml:'p.'+t.id+'.'+k,mll:k+' · '+t.name.toLowerCase(),get:()=>S.params[TRACKS[TI()].id][k],set:v=>at(()=>sndSet(k,v))}))});
    [['drive','drive'],['filt','filter']].forEach(([k,l])=>{const [a,b]=FXR[k];knobs.push(knob(fx,{label:l,min:a,max:b,def:0,fmt:v=>k==='filt'?(Math.abs(v)<.03?'off':(v<0?'LP':'HP')+Math.round(Math.abs(v)*100)):(v<.005?'off':pct(v)),get:()=>at(()=>dlGet(k)),set:v=>at(()=>dlSet(k,v))}))});
    knobs.forEach(k=>k.style.setProperty('--kc',t.hex));insKey=''}
  function paint(){const i=TI(),t=TRACKS[i];if(!t)return;if(built!==i)build();
    const en=(document.getElementById('synName')||{}).textContent||'';line.querySelector('span').textContent=en.toLowerCase()||t.name.toLowerCase();
    knobs.forEach(k=>{if(!k.classList.contains('active'))k.refresh()});
    const r=window.__rk;if(!r)return;const tg='c:'+t.id,A=r.arrOf(tg),key=i+'|'+JSON.stringify(A.map(e=>[e.id,e.t,e.on]));if(key===insKey)return;insKey=key;
    const row=x.querySelector('.ed-row');row.innerHTML='';A.slice(0,3).forEach(e=>{const b=document.createElement('button');const d=r.DEFS[e.t];b.textContent=(d?d.n:e.t).toLowerCase();if(e.on)b.className='on';b.onclick=ev=>{ev.stopPropagation();r.openWin(false,e.id,tg)};row.appendChild(b)});
    const add=document.createElement('button');add.textContent=A.length>3?'+'+(A.length-3)+' · fx':'+ fx';add.onclick=ev=>{ev.stopPropagation();r.openWin(!A.length,null,tg)};row.appendChild(add)}
  setInterval(()=>{if(card.offsetParent||card.closest('.fullhost'))paint()},300);paint()})();
