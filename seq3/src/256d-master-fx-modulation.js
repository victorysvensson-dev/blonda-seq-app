
/* ================= (v349) modulation for the master fx: two LFOs and a 16-step sequence move echo, space, tape, crush, the
   master filter and every knob of the master's fx rack, so the effects come alive. S.mods.mfx (the synths' modulation shape:
   l1, l2, stp, rows {src, dst, amt}); a row also keeps its target's range (lo, hi, lg = log, int) so the C++ engine moves the
   same knob the same way. An amount of 1 = the whole knob; the LFOs swing both ways, the steps only up. The knobs keep their own
   value (that is what is saved); the modulation is added on top while it plays, and taken away when the row goes.
   The "mod" tab in the mastering window (or the "mod" tile next to the effects) has it all. ================= */
(function(){
  const SRC=[['l1','lfo 1','#B8F23A'],['l2','lfo 2','#6FD0C5'],['stp','steg','#E9C54A']];
  const M=()=>{const o=modOf('mfx');if(!Array.isArray(o.rows))o.rows=[];return o};
  const has=()=>{const o=S.mods&&S.mods.mfx;return !!(o&&Array.isArray(o.rows)&&o.rows.some(r=>r&&r.amt))};
  /* the targets (English: the list is marked noi18n, the rack's names are English): the four classic effects and the master filter, then every knob of the master rack */
  const CL=[
    {k:'m.echo',l:'echo · mix',lo:0,hi:1,get:()=>S.master.echo},{k:'f.echo.fb',l:'echo · feedback',lo:0,hi:.85,get:()=>S.fx.echo.fb},
    {k:'m.space',l:'space · mix',lo:0,hi:1,get:()=>S.master.space},{k:'m.drive',l:'tape · drive',lo:0,hi:1,get:()=>S.master.drive},
    {k:'f.tape.color',l:'tape · tone',lo:0,hi:1,get:()=>S.fx.tape.color},{k:'f.crush.mix',l:'crush · mix',lo:0,hi:1,get:()=>S.fx.crush.mix},
    {k:'f.crush.bits',l:'crush · bits',lo:2,hi:12,int:1,get:()=>S.fx.crush.bits},{k:'m.filter',l:'filter',lo:-1,hi:1,get:()=>S.master.filter}];
  function targets(){const out=CL.filter(c=>!/tape|crush|drive/.test(c.k+c.l)),/* (v423) tape and crush are rack effects now: their knobs come with the rack below */R=window.__mrack;if(R)R.list().forEach(e=>{const d=R.DEFS[e.t];if(!d)return;d.ps.forEach(q=>{if(q.opts)return;
    out.push({k:'r.'+e.id+'.'+q.k,l:d.n.toLowerCase()+' · '+q.l,lo:q.min,hi:q.max,lg:q.log?1:0,int:q.int?1:0,get:()=>e.p[q.k],e,q})})});return out}
  const tOf=k=>targets().find(t=>t.k===k);
  const toN=(t,v)=>t.lg?Math.log(Math.max(1e-9,v)/t.lo)/Math.log(t.hi/t.lo):(v-t.lo)/(t.hi-t.lo);
  const fromN=(t,u)=>{u=Math.max(0,Math.min(1,u));let v=t.lg?t.lo*Math.pow(t.hi/t.lo,u):t.lo+u*(t.hi-t.lo);if(t.int)v=Math.round(v);return v};
  /* each row carries its target's range for the engine */
  function stamp(r){const t=tOf(r.dst);if(t){r.lo=t.lo;r.hi=t.hi;r.lg=t.lg?1:0;r.int=t.int?1:0}}
  /* ---------- the sound (the page's own audio; in the app the engine does the same) ---------- */
  let was=false,lastBits=-1;const TC=.03;
  function values(T){const o=M(),acc={};o.rows.forEach(r=>{if(!r||!r.amt||!r.dst)return;const s=modSrc(o,r.src,T,{t0:T,len:1,rnd:0,vel:1});acc[r.dst]=(acc[r.dst]||0)+r.amt*s});return acc}
  function apply(acc){if(!ctx||!A||!A.dRet)return;const t=ctx.currentTime,m=S.master,X=S.fx,g=k=>{const tt=CL.find(c=>c.k===k);return acc[k]==null?tt.get():fromN(tt,toN(tt,tt.get())+acc[k])};
    const echo=g('m.echo'),space=g('m.space'),drive=g('m.drive'),fb=g('f.echo.fb'),color=g('f.tape.color'),cmix=g('f.crush.mix'),bits=g('f.crush.bits'),f=g('m.filter');
    A.dRet.gain.setTargetAtTime(X.echo.on?echo:0,t,TC);A.rRet.gain.setTargetAtTime(X.space.on?space*.7:0,t,TC);A.fb.gain.setTargetAtTime(fb,t,TC);
    const dr=X.tape.on?drive:0;if(acc['m.drive']!=null){A.shaper.curve=driveCurve(dr);A.pre.gain.setTargetAtTime((1+dr*.8)*TAPE_IN/DRV_H,t,TC);A.post.gain.setTargetAtTime(DRV_H/(1+dr*.75)/TAPE_IN,t,TC)}
    A.tapeLp.frequency.setTargetAtTime(X.tape.on?3500*Math.pow(5.5,color):20000,t,TC);
    A.crushWet.gain.setTargetAtTime(X.crush.on?cmix:0,t,TC);A.crushDry.gain.setTargetAtTime(X.crush.on?1-cmix:1,t,TC);if(bits!==lastBits){lastBits=bits;A.crush.curve=crushCurve(bits)}
    if(acc['m.filter']!=null){A.lp.frequency.setTargetAtTime(f<0?200*Math.pow(100,1+f):20000,t,TC);A.hp.frequency.setTargetAtTime(f>0?20*Math.pow(100,f*1.15):20,t,TC)}
    const R=window.__mrack;if(R){const by={};for(const k in acc){if(!k.startsWith('r.'))continue;const p=k.split('.');(by[p[1]]=by[p[1]]||{})[p.slice(2).join('.')]=acc[k]}
      R.list().forEach(e=>{const o=by[e.id];if(!o)return;const d=R.DEFS[e.t],p2=Object.assign({},e.p);for(const kk in o){const q=d.ps.find(x=>x.k===kk);if(!q)continue;const tt={lo:q.min,hi:q.max,lg:q.log?1:0,int:q.int?1:0};p2[kk]=fromN(tt,toN(tt,e.p[kk])+o[kk])}R.send(e,p2)})}}
  function restore(){lastBits=-1;try{applyMaster()}catch(e){globalThis.__el&&globalThis.__el(e)}const R=window.__mrack;if(R)R.list().forEach(e=>R.sendP(e))}
  setInterval(()=>{if(!ctx||typeof modSrc!=='function')return;const on=has()&&!(window.__natOn&&__natOn());
    if(!on){if(was){was=false;restore()}return}was=true;try{apply(values(ctx.currentTime+.03))}catch(e){globalThis.__el&&globalThis.__el(e)}},25);
  /* ---------- the "mod" tab in the mastering window ---------- */
  let pane=null;
  const fmtA=a=>(a>0?'+':'')+Math.round(a*100)+'%';
  function paint(full){if(!pane||pane.hidden)return;const o=M(),T=targets();
    if(full){pane.innerHTML=`<div class="mm-src">${SRC.map(([k,l,c])=>`<div class="mm-s" data-s="${k}" style="--c:${c}"><div class="mm-sh"><i class="mm-dot"></i><b>${l}</b>${k==='stp'?
        `<button data-f="rate">${(MOD_RATES[o.stp.rate]||MOD_RATES[7])[1]}</button>`:`<button data-f="rate">${(MOD_RATES[o[k].rate]||MOD_RATES[5])[1]}</button><button data-f="shape">${MOD_SH[o[k].shape|0]}</button>`}</div>
        ${k==='stp'?`<div class="mm-steps">${o.stp.v.map((v,i)=>`<span data-i="${i}"><i style="height:${Math.round(v*100)}%"></i></span>`).join('')}</div>`:'<canvas class="mm-wave" width="200" height="40"></canvas>'}</div>`).join('')}</div>
      <div class="mm-rows">${o.rows.map((r,i)=>{const t=T.find(x=>x.k===r.dst),s=SRC.find(x=>x[0]===r.src)||SRC[0];return `<div class="mm-r" data-i="${i}" style="--c:${s[2]}"><button class="mm-rs" data-f="src"><i></i>${s[1]}</button>
        <select data-f="dst" data-noi18n>${T.map(x=>`<option value="${x.k}"${x.k===r.dst?' selected':''}>${x.l}</option>`).join('')}${t?'':`<option value="${r.dst}" selected>(${r.dst} saknas)</option>`}</select>
        <input type="range" min="-100" max="100" step="1" value="${Math.round(r.amt*100)}" data-f="amt"><b class="mm-a">${fmtA(r.amt)}</b><button class="mm-x" data-f="x" title="Ta bort">×</button></div>`}).join('')}
        <button class="mm-add">+ lägg till modulation</button>${o.rows.length?'':'<div class="mm-empty">Välj en källa och en ratt: lfo:erna gungar ratten fram och tillbaka, steg följer sekvensen. Mängden är hur långt.</div>'}</div>`;
      wire()}
    drawLive()}
  function wire(){const o=M();
    pane.querySelectorAll('.mm-s button[data-f]').forEach(b=>b.onclick=e=>{const k=b.closest('.mm-s').dataset.s,f=b.dataset.f,L=o[k],d=e.shiftKey?-1:1;
      if(f==='rate')L.rate=((L.rate|0)+d+MOD_RATES.length)%MOD_RATES.length;else L.shape=((L.shape|0)+d+MOD_SH.length)%MOD_SH.length;save();paint(true)});
    pane.querySelectorAll('.mm-steps').forEach(box=>{let dn=false;const setAt=ev=>{const sp=ev.target.closest('span[data-i]');if(!sp)return;const r=sp.getBoundingClientRect(),v=Math.max(0,Math.min(1,1-(ev.clientY-r.top)/r.height));
        o.stp.v[+sp.dataset.i]=Math.round(v*20)/20;sp.firstChild.style.height=Math.round(o.stp.v[+sp.dataset.i]*100)+'%'};
      box.addEventListener('pointerdown',ev=>{dn=true;box.setPointerCapture(ev.pointerId);setAt(ev)});box.addEventListener('pointermove',ev=>{if(!dn)return;const el=document.elementFromPoint(ev.clientX,ev.clientY);if(el&&box.contains(el))setAt({target:el,clientY:ev.clientY})});
      const up=()=>{if(dn){dn=false;save()}};box.addEventListener('pointerup',up);box.addEventListener('pointercancel',up)});
    pane.querySelectorAll('.mm-r').forEach(row=>{const r=o.rows[+row.dataset.i];
      row.querySelector('[data-f="src"]').onclick=()=>{const i=SRC.findIndex(s=>s[0]===r.src);r.src=SRC[(i+1)%SRC.length][0];save();paint(true)};
      row.querySelector('[data-f="dst"]').onchange=ev=>{r.dst=ev.target.value;stamp(r);save()};
      const rg=row.querySelector('[data-f="amt"]'),lb=row.querySelector('.mm-a');rg.oninput=()=>{r.amt=(+rg.value)/100;lb.textContent=fmtA(r.amt)};rg.onchange=()=>save();rg.ondblclick=()=>{r.amt=0;rg.value=0;lb.textContent=fmtA(0);save()};
      row.querySelector('[data-f="x"]').onclick=()=>{o.rows.splice(+row.dataset.i,1);save();paint(true);paintTile()}});
    pane.querySelector('.mm-add').onclick=()=>{initAudio();const used=new Set(o.rows.map(r=>r.dst)),t=targets().find(x=>!used.has(x.k))||CL[0],r={src:SRC[o.rows.length%2][0],dst:t.k,amt:.3};stamp(r);o.rows.push(r);save();paint(true);paintTile()}}
  /* the sources moving, live */
  function drawLive(){if(!pane||pane.hidden||!ctx)return;const o=M(),T=ctx.currentTime;
    pane.querySelectorAll('.mm-s').forEach(sd=>{const k=sd.dataset.s,v=modSrc(o,k,T,{t0:T,len:1,rnd:0,vel:1}),dot=sd.querySelector('.mm-dot');if(dot)dot.style.transform=`scale(${.6+.6*Math.abs(k==='stp'?v:(v+1)/2)})`;
      const cv=sd.querySelector('.mm-wave');if(cv){const c=cv.getContext('2d'),W=cv.width,H=cv.height,per=(MOD_RATES[o[k].rate]||MOD_RATES[5])[0]/(S.bpm/15);c.clearRect(0,0,W,H);c.strokeStyle=sd.style.getPropertyValue('--c');c.lineWidth=1.5;c.beginPath();
        for(let x=0;x<W;x++){const y=modSrc(o,k,T-per+per*x/W,{t0:T,len:1,rnd:0,vel:1});x?c.lineTo(x,H/2-y*H*.42):c.moveTo(x,H/2-y*H*.42)}c.stroke()}
      if(k==='stp'){const st=(MOD_RATES[o.stp.rate]||MOD_RATES[7])[0],i=Math.floor((T-MOD_T0)*(S.bpm/15)/st);sd.querySelectorAll('.mm-steps span').forEach((s,j)=>s.classList.toggle('now',j===((i%16)+16)%16))}})}
  setInterval(()=>{try{drawLive()}catch(e){globalThis.__el&&globalThis.__el(e)}},50);
  /* ---------- the tile next to the effects on the master card ---------- */
  let tile=null;
  function paintTile(){if(!tile)return;const n=M().rows.filter(r=>r.amt).length;tile.querySelector('.mm-n').textContent=n?n+' ':'';tile.classList.toggle('on',n>0)}
  function boot(){if(window.__pqOv&&!pane)pane=__pqOv.addTab('mod','mod',()=>paint(true));
    const grid=document.querySelector('.card.master .m2-fx .ptiles');if(grid&&!tile){tile=document.createElement('div');tile.className='ptile mm-tile';tile.title='Modulation: lfo och steg på effekterna';
      tile.innerHTML='<div class="ptl-h"><svg class="ic" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M2 9c1.5-4 3-4 4.5 0s3 4 4.5 0 3-4 4.5 0"/></svg><div class="nm">Mod<br>LFO</div></div><div class="pfoot"><div><div class="pcap">modulation</div><div class="pnum"><span class="mm-n"></span><sup>rader</sup></div></div></div>';
      tile.onclick=()=>{if(window.__pqOv){__pqOv.open('mod');__pqOv.setTab('mod')}};grid.insertBefore(tile,grid.querySelector('.rk-add')||null)}
    paintTile()}
  boot();setTimeout(boot,600);setInterval(()=>{const g=document.querySelector('.card.master .m2-fx .ptiles');if(tile&&(!tile.isConnected||(g&&tile.parentNode!==g))){tile.remove();tile=null}boot()},500);
  window.__mfx={targets,values,has};
  const st=document.createElement('style');st.textContent=`
.mm-src{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:8px;margin-bottom:12px}
.mm-s{background:#1C1E20;box-shadow:inset 0 0 0 1px #2E3032;padding:10px 12px}
.mm-sh{display:flex;align-items:center;gap:6px;margin-bottom:8px;font:500 10.5px var(--f-mono);letter-spacing:.04em}
.mm-sh b{font-weight:600;color:var(--c);margin-right:auto}
.mm-dot{width:8px;height:8px;border-radius:50%;background:var(--c);transition:transform .05s linear}
.mm-sh button{height:26px;padding:0 10px;background:#141517;box-shadow:inset 0 0 0 1px #2E3032;color:#E8E6DC;font:500 10px var(--f-mono);border:0;border-radius:0}
.mm-sh button:hover{background:#232528}
.mm-wave{width:100%;height:40px;display:block}
.mm-steps{display:grid;grid-template-columns:repeat(16,1fr);gap:2px;height:40px;touch-action:none;cursor:ns-resize}
.mm-steps span{position:relative;background:#141517}.mm-steps span i{position:absolute;left:0;right:0;bottom:0;background:var(--c);opacity:.75}.mm-steps span.now i{opacity:1;box-shadow:0 0 0 1px #E8E6DC}
.mm-rows{display:flex;flex-direction:column;gap:6px}
.mm-r{display:grid;grid-template-columns:auto minmax(120px,1fr) minmax(90px,1.2fr) 48px 30px;gap:8px;align-items:center;background:#1C1E20;box-shadow:inset 0 0 0 1px #2E3032;padding:6px 8px}
.mm-rs{display:flex;align-items:center;gap:6px;height:28px;padding:0 10px;background:#141517;box-shadow:inset 0 0 0 1px #2E3032;color:#E8E6DC;font:500 10.5px var(--f-mono);border:0;border-radius:0;white-space:nowrap}
.mm-rs i{width:7px;height:7px;border-radius:50%;background:var(--c)}
.mm-r select{height:28px;background:#141517;color:#E8E6DC;border:0;box-shadow:inset 0 0 0 1px #2E3032;border-radius:0;font:500 10.5px var(--f-mono);padding:0 6px;min-width:0}
.mm-r input[type=range]{width:100%;accent-color:var(--c);min-width:0}
.mm-a{font:500 10.5px var(--f-mono);color:#E8E6DC;text-align:right}
.mm-x{height:28px;background:#141517;box-shadow:inset 0 0 0 1px #2E3032;color:#E8E6DC;border:0;border-radius:0}
.mm-add{align-self:flex-start;height:30px;padding:0 14px;background:#E8E6DC;color:#141516;border:0;border-radius:0;font:500 10.5px var(--f-mono)}
.mm-empty{font:500 10.5px var(--f-mono);color:rgba(232,230,220,.5);padding:6px 2px}
.ptile.mm-tile{cursor:pointer}.ptile.mm-tile:not(.on){opacity:.7}
@media (max-width:560px){.mm-r{display:flex;flex-wrap:wrap}.mm-r select{flex:1 1 0}.mm-r input[type=range]{flex:1 1 70%}}`;document.head.appendChild(st);
})();
