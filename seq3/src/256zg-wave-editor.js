/* ================= (v448) BLONDA WAVE: the full editor in the synth screen (only in the app) =================
   Victory wanted Wave to be "nearly like Serum": every part of a preset can be changed in the synth screen (#rs), not only
   the eight macros and six quick knobs on the small card.
   - Tabs: osc (A, B, C, sub, noise) · filter (1, 2) · env (1–4, drawn) · lfo (1–4, all ten on request) · matrix (every
     mod route's amount) · fx (every module of the main rack, with on / off) · global (master, voices, glide, mono, transpose).
   - The knobs come from the engine itself: Core wave.cpp Synth::params() lists every knob with the preset's value, the app
     sends that list with the loaded preset (NativeAudio loadWave → "params"), so the editor always shows what this preset
     has (an oscillator's sample knobs, the preset's own fx chain, its own mod routes and their names).
   - Top: the preset (‹ name ▾ ›, the folder), how many knobs are changed and "reset all", then the macros (named as in the
     preset) and the six quick knobs of the small card (cutoff, reso, attack, release, fx, level).
   Thought through (connections):
   - project: changed knobs only, S.wv[id].e = {key: value} (key as in the engine: "o0.pos", "f1.freq", "x3.wet" …). Saved
     with the project (S.wv is in PKEYS); a new preset starts with none (256zf choose()). Values equal to the preset's are
     dropped, so "changed" stays honest.
   - native engine: each change goes to the playing engine and to the host's kept copy as the knob "w.<track>.p:<key>"
     (Host::knob → Synth::setUser → setParam; Seq3::motSet passes the key whole, with its dots). After a preset loads,
     256zf sendAll() sends every change again. Real-time safe on the engine side (plain stores, no allocation).
   - undo: S.wv is in PKEYS, so undo restores e; a watcher here compares e with what was last sent and sends the
     difference (removed keys go back to the preset's value), so the sound follows undo, redo and a loaded project.
   - the small synth card (#engDials, macros + quick knobs) uses the same S.wv[id].c, so both stay in step.
   - iPad and Mac: the cards wrap in a grid (auto-fill), knobs are dragged up / down (shift: fine), double-tap resets one
     knob, on the iPad the same gestures with a finger. The web version has no Wave (only the app), so nothing changes there.
   - what it does not do yet: change a wavetable or sample, add new mod routes or fx modules (the preset's own are edited).
   ========================================================================================================== */
(()=>{if(!window.BLONDA_NATIVE)return;
  const W=()=>window.__wave;
  const css=document.createElement('style');css.textContent=`
#rs .rs-wv{flex:1 1 100%!important;order:-1}
#rs .rs-wv-hide{display:none!important}
.rs-wv .wv-top{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin:0 0 10px}
.rs-wv .wv-pill{height:30px;padding:0 12px;border:0;border-radius:999px;background:rgba(255,255,255,.06);color:inherit;font:500 11px var(--f-mono,ui-monospace,monospace);cursor:pointer;white-space:nowrap}
.rs-wv .wv-pill:hover{background:rgba(255,255,255,.1)}
.rs-wv .wv-pill.on{background:#ECEAE3;color:#111211}
.rs-wv .wv-name{flex:none;width:min(340px,52vw);overflow:hidden;text-align:left;font:400 15px var(--f-linje,'BLONDA Linje'),var(--f-mono,monospace);height:34px;padding:0 14px;display:flex;align-items:center;gap:8px}
.rs-wv .wv-name .nm{flex:1;min-width:0;overflow:hidden;white-space:nowrap;-webkit-mask:linear-gradient(90deg,#000 88%,transparent);mask:linear-gradient(90deg,#000 88%,transparent)}
.rs-wv .wv-name .nm.fit{-webkit-mask:none;mask:none}
.rs-wv .wv-name .nm span{display:inline-block;will-change:transform}
.rs-wv .wv-name .nm.run span{animation:wvRun var(--d,8s) linear infinite}
@keyframes wvRun{0%,12%{transform:translateX(0)}50%,62%{transform:translateX(var(--x,0))}100%{transform:translateX(0)}}
.rs-wv .wv-name i{font-style:normal;opacity:.6;flex:none}
.rs-wv .wv-meta{font:500 10px var(--f-mono,monospace);opacity:.55;margin-left:4px}
.rs-wv .wv-sp{flex:1}
.rs-wv .wv-tabs{display:inline-flex;gap:2px;padding:3px;border-radius:999px;background:rgba(255,255,255,.05);margin:4px 0 12px;flex-wrap:wrap}
.rs-wv .wv-tabs button{height:28px;padding:0 14px;border:0;border-radius:999px;background:none;color:inherit;font:500 10.5px var(--f-mono,monospace);letter-spacing:.06em;text-transform:uppercase;cursor:pointer;opacity:.7}
.rs-wv .wv-tabs button.on{background:#ECEAE3;color:#111211;opacity:1}
.rs-wv .wv-tabs button i{font-style:normal;opacity:.55;margin-left:5px}
.rs-wv .wv-mac{display:grid;grid-template-columns:repeat(auto-fill,minmax(64px,1fr));gap:6px 4px;padding:10px 10px 8px;border-radius:14px;background:rgba(255,255,255,.03);margin-bottom:6px}
.rs-wv .wv-body{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:10px;align-items:start}
.rs-wv .wv-card{border-radius:14px;background:rgba(255,255,255,.035);padding:10px 12px 12px;min-width:0;transition:opacity .15s}
.rs-wv .wv-card.off .wv-kn,.rs-wv .wv-card.off .wv-ch{opacity:.4}
.rs-wv .wv-ch{display:flex;flex-wrap:wrap;gap:5px;margin:0 0 8px}
.rs-wv .wv-ch .wv-pill{height:26px;padding:0 10px;font-size:10px}
.rs-wv .wv-ch .wv-pill b{font-weight:500;opacity:.5;margin-right:5px}
.rs-wv .wv-hd{display:flex;align-items:center;gap:8px;margin:0 0 8px;font:500 9.5px var(--f-mono,monospace);letter-spacing:.12em;text-transform:uppercase;color:rgba(236,234,227,.75)}
.rs-wv .wv-hd span{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.rs-wv .wv-on{width:34px;height:18px;border-radius:999px;border:0;background:rgba(255,255,255,.12);position:relative;cursor:pointer;flex:none}
.rs-wv .wv-on::after{content:"";position:absolute;top:3px;left:3px;width:12px;height:12px;border-radius:50%;background:rgba(236,234,227,.6);transition:left .12s}
.rs-wv .wv-on.on{background:var(--ac,#F2C418)}.rs-wv .wv-on.on::after{left:19px;background:#111211}
.rs-wv .wv-kn{display:grid;grid-template-columns:repeat(auto-fill,minmax(58px,1fr));gap:8px 2px}
.rs-wv .wk{display:flex;flex-direction:column;align-items:center;gap:1px;cursor:ns-resize;touch-action:none;user-select:none;-webkit-user-select:none;min-width:0;position:relative}
.rs-wv .wk .ring{width:38px;height:38px;border-radius:50%;margin:2px 0 3px;background:conic-gradient(from 225deg,rgb(236,234,227) calc(var(--v,0)*270deg),rgba(236,234,227,.14) 0 270deg,transparent 0);
  -webkit-mask:radial-gradient(farthest-side,transparent calc(100% - 3.5px),#000 calc(100% - 3px));mask:radial-gradient(farthest-side,transparent calc(100% - 3.5px),#000 calc(100% - 3px))}
.rs-wv .wk.bi .ring{background:conic-gradient(from 0deg,rgb(236,234,227) 0 calc(max(var(--b,0),0)*135deg),transparent 0 calc(360deg + min(var(--b,0),0)*135deg),rgb(236,234,227) 0),
  conic-gradient(from 225deg,rgba(236,234,227,.14) 0 270deg,transparent 0)}
.rs-wv .wk.set .ring{background:conic-gradient(from 225deg,var(--ac,#F2C418) calc(var(--v,0)*270deg),rgba(236,234,227,.14) 0 270deg,transparent 0)}
.rs-wv .wk.bi.set .ring{background:conic-gradient(from 0deg,var(--ac,#F2C418) 0 calc(max(var(--b,0),0)*135deg),transparent 0 calc(360deg + min(var(--b,0),0)*135deg),var(--ac,#F2C418) 0),conic-gradient(from 225deg,rgba(236,234,227,.14) 0 270deg,transparent 0)}
.rs-wv .wk b{font:400 12.5px/14px var(--f-linje,'BLONDA Linje'),var(--f-mono,monospace);color:rgb(236,234,227);white-space:nowrap}
.rs-wv .wk small{font:500 8.5px var(--f-mono,monospace);opacity:.5;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}
.rs-wv .wk.act b{color:var(--ac,#F2C418)}
.rs-wv .wv-env{width:100%;height:64px;display:block;margin:0 0 8px;border-radius:8px;background:rgba(0,0,0,.18)}
.rs-wv .wv-mx{display:flex;flex-direction:column;gap:4px;grid-column:1/-1}
.rs-wv .wv-mr{display:grid;grid-template-columns:minmax(160px,1fr) minmax(160px,2fr) 56px;align-items:center;gap:12px;padding:6px 12px;border-radius:10px;background:rgba(255,255,255,.035);font:500 10.5px var(--f-mono,monospace)}
.rs-wv .wv-mr .bar{height:18px;border-radius:999px;background:rgba(255,255,255,.07);position:relative;cursor:ew-resize;touch-action:none}
.rs-wv .wv-mr .bar i{position:absolute;top:3px;bottom:3px;border-radius:999px;background:rgb(236,234,227)}
.rs-wv .wv-mr.set .bar i{background:var(--ac,#F2C418)}
.rs-wv .wv-mr .bar::after{content:"";position:absolute;left:50%;top:2px;bottom:2px;width:1px;background:rgba(255,255,255,.25)}
.rs-wv .wv-mr em{font-style:normal;text-align:right;opacity:.8}
.rs-wv .wv-note{grid-column:1/-1;font:500 10.5px var(--f-mono,monospace);opacity:.55;padding:6px 2px}
`;document.head.appendChild(css);

  const TABS=[['osc','osc',s=>/^osc |^sub$|^noise$/.test(s)],['filter','filter',s=>/^filter /.test(s)],['env','env',s=>/^env /.test(s)],['lfo','lfo',s=>/^lfo /.test(s)],
    ['matrix','matrix',s=>s==='matrix'],['fx','fx',s=>/^fx /.test(s)],['global','global',s=>s==='global']];
  const OWN=[['cut','cutoff',-.5,.5,0],['res','reso',-.5,.5,0],['atk','attack',-.5,.5,0],['rel','release',-.5,.5,0],['fx','fx',0,1,1],['gain','level',0,2,1]];
  const UI={tab:'osc',allLfo:false};
  const sent={};   /* per melodic track: the changes the engine has now (to send only the difference after undo / redo) */
  const MEL=()=>W().MEL_IDS;
  const wvOf=id=>S.wv&&S.wv[id]&&typeof S.wv[id]==='object'?S.wv[id]:null;
  const edits=id=>{const w=wvOf(id);if(!w)return null;if(!w.e||typeof w.e!=='object'||Array.isArray(w.e))w.e={};return w.e};
  const ctl=id=>{const w=wvOf(id);if(!w)return null;if(!w.c||typeof w.c!=='object')w.c={};return w.c};
  const infoK=k=>(W().st.info[k])||{};
  const send=(k,name,v)=>{try{W().send(k,name,v)}catch(e){globalThis.__el&&globalThis.__el(e)}};
  const copy=o=>{const r={};for(const n in o)if(typeof o[n]==='number')r[n]=o[n];return r};
  window.__wvEdSent=k=>{const id=MEL()[k],E=edits(id);sent[k]=E?copy(E):{}};
  /* undo / redo / a loaded project: send what changed in e since the last send (a removed key → the preset's value) */
  function flush(){const M=MEL();for(let k=0;k<M.length;k++){if(!W().st.loaded[k])continue;const E=edits(M[k])||{},was=sent[k]||{},P=infoK(k).params||[];let any=false;
      for(const n in E)if(typeof E[n]==='number'&&E[n]!==was[n]){send(k,'p:'+n,E[n]);any=true}
      for(const n in was)if(typeof E[n]!=='number'){const p=P.find(q=>q.k===n);if(p)send(k,'p:'+n,p.v);any=true}
      if(any||!sent[k])sent[k]=copy(E)}}
  setInterval(()=>{try{flush()}catch(e){globalThis.__el&&globalThis.__el(e)}},350);

  /* ---- knob scaling and text ---- */
  const isLog=p=>p.u==='hz'||p.l==='per bar'||p.k.endsWith('.rate');
  const isInt=p=>p.t==='i'||p.t==='e'||p.l==='octave'||p.l==='semi'||p.l==='transpose';
  const toN=(p,v)=>{const lo=+p.lo,hi=+p.hi;if(hi<=lo)return 0;if(isLog(p)&&lo>0)return Math.log(v/lo)/Math.log(hi/lo);if(p.u==='s')return Math.cbrt(Math.max(0,(v-lo)/(hi-lo)));return (v-lo)/(hi-lo)};
  const fromN=(p,n)=>{n=Math.max(0,Math.min(1,n));const lo=+p.lo,hi=+p.hi;let v=isLog(p)&&lo>0?lo*Math.pow(hi/lo,n):p.u==='s'?lo+(hi-lo)*n*n*n:lo+(hi-lo)*n;if(isInt(p))v=Math.round(v);return Math.max(lo,Math.min(hi,v))};
  function fmt(p,v){const u=p.u,lo=+p.lo,hi=+p.hi;
    if(p.l==='per bar'){return v>=1.5?'1/'+Math.round(v):v>=.75?'1 bar':Math.round(1/v)+' bars'}
    if(u==='%')return lo<0?(v>0?'+':'')+Math.round(v*100)+'%':Math.round(v*100)+'%';
    if(u==='s')return v<1?Math.round(v*1000)+' ms':v.toFixed(v<10?2:1)+' s';
    if(u==='hz')return v>=1000?(v/1000).toFixed(v>=10000?1:2)+' kHz':(v<10?v.toFixed(2):Math.round(v))+' Hz';
    if(u==='st')return (v>0?'+':'')+(Math.round(v*10)/10)+' st';if(u==='ct')return (v>0?'+':'')+Math.round(v)+' ct';
    if(u==='db')return v.toFixed(1)+' dB';if(u==='ms')return v.toFixed(1)+' ms';
    if(isInt(p))return (lo<0&&v>0?'+':'')+Math.round(v);return Math.abs(hi-lo)>=20?(Math.round(v*10)/10)+'':(Math.round(v*100)/100)+''}

  /* ---- one knob: drag up / down (shift: fine), double-tap: back to the preset ---- */
  function knob(o){const el=document.createElement('div');el.className='wk'+(o.bi?' bi':'');if(o.mk){el.dataset.mk=o.mk;el._n=()=>o.norm(o.get())}el.title=(o.tip||o.label)+' · drag up / down · double-tap: back to the preset';
    el.innerHTML='<div class="ring"></div><b></b><small></small>';el.querySelector('small').textContent=o.label;
    const paint=()=>{const v=o.get(),n=o.norm(v);el.style.setProperty('--v',n.toFixed(4));el.style.setProperty('--b',(n*2-1).toFixed(4));el.querySelector('b').textContent=o.text(v);el.classList.toggle('set',!!o.isSet())};paint();
    let y0=0,n0=0,moved=false,lt=0;
    let arow=null,a0=0;
    el.addEventListener('pointerdown',ev=>{ev.preventDefault();
      /* (v451) a source is armed (press its dot): dragging the knob sets how much it moves this knob, as on the other engines */
      if(o.mk&&typeof RS!=='undefined'&&RS.arm){const M=modOf('wave');arow=M.rows.find(r=>r.src===RS.arm&&r.dst===o.mk);if(!arow){try{pushHist()}catch(e){globalThis.__el&&globalThis.__el(e)}arow={src:RS.arm,dst:o.mk,amt:0};M.rows.push(arow)}a0=arow.amt;el.setPointerCapture(ev.pointerId);y0=ev.clientY;el.classList.add('act');return}
      arow=null;const t=performance.now();if(t-lt<300){o.reset();paint();lt=0;return}lt=t;el.setPointerCapture(ev.pointerId);y0=ev.clientY;n0=o.norm(o.get());moved=false;el.classList.add('act')});
    el.addEventListener('pointermove',ev=>{if(!el.hasPointerCapture(ev.pointerId))return;
      if(arow){arow.amt=Math.round(Math.max(-1,Math.min(1,a0+(y0-ev.clientY)/(ev.shiftKey?700:200)))*100)/100;try{window.rsPaint&&rsPaint()}catch(e){globalThis.__el&&globalThis.__el(e)}return}
      const n=n0+(y0-ev.clientY)/(ev.shiftKey?800:200);const v=o.denorm(n);if(Math.abs(v-o.get())>1e-7){if(!moved){try{pushHist()}catch(e){globalThis.__el&&globalThis.__el(e)}moved=true}o.set(v);paint()}});
    const up=()=>{if(!el.classList.contains('act'))return;el.classList.remove('act');if(arow){const M=modOf('wave');if(!arow.amt)M.rows=M.rows.filter(r=>r!==arow);arow=null;W().save();try{window.rsPaint&&rsPaint()}catch(e){globalThis.__el&&globalThis.__el(e)}return}if(moved){W().save()/* (v500) no note when a knob is let go: Wave's knobs are heard on the sounding notes */}};el.addEventListener('pointerup',up);el.addEventListener('pointercancel',up);
    el.paint=paint;return el}

  /* ---- the editor's values ---- */
  const cur=(p,E)=>typeof E[p.k]==='number'?E[p.k]:+p.v;
  function setP(k,id,p,v){const E=edits(id);if(!E)return;const same=Math.abs(v-(+p.v))<=1e-6*Math.max(1,Math.abs(+p.hi-(+p.lo)));if(same)delete E[p.k];else E[p.k]=v;
    send(k,'p:'+p.k,v);(sent[k]||(sent[k]={}));if(same)delete sent[k][p.k];else sent[k][p.k]=v}
  const preview=()=>{try{if(!playing&&window.rsPrevNote)rsPrevNote()}catch(e){globalThis.__el&&globalThis.__el(e)}};

  function pKnob(k,id,p,after){const E=edits(id);return knob({mk:p.t==='f'?'w:'+p.k:null,label:p.l,tip:p.s+' · '+p.l,bi:+p.lo<0&&Math.abs(+p.lo+(+p.hi))<1e-6,get:()=>cur(p,E),norm:v=>toN(p,v),denorm:n=>fromN(p,n),text:v=>fmt(p,v),
    isSet:()=>typeof E[p.k]==='number',set:v=>{setP(k,id,p,v);after&&after()},reset:()=>{try{pushHist()}catch(e){globalThis.__el&&globalThis.__el(e)}setP(k,id,p,+p.v);W().save();after&&after();preview()},after:preview})}
  function pChoice(k,id,p,rebuild){const E=edits(id),opts=String(p.o||'').split('|'),b=document.createElement('button');b.className='wv-pill';
    const paint=()=>{const v=Math.round(cur(p,E)),i=v-(+p.lo);b.innerHTML='<b></b><span></span> ▾';b.querySelector('b').textContent=p.l;b.querySelector('span').textContent=opts[i]!=null?opts[i]:String(v);b.classList.toggle('on',typeof E[p.k]==='number')};paint();
    b.onclick=()=>{const v=Math.round(cur(p,E));if(window.pickShow)pickShow(b,opts,v-(+p.lo),i=>{try{pushHist()}catch(e){globalThis.__el&&globalThis.__el(e)}setP(k,id,p,(+p.lo)+i);W().save();paint();rebuild&&rebuild();preview()})};return b}
  function pToggle(k,id,p,onChange){const E=edits(id),b=document.createElement('button');b.className='wv-pill';const paint=()=>{b.textContent=p.l;b.classList.toggle('on',cur(p,E)>.5)};paint();
    b.onclick=()=>{try{pushHist()}catch(e){globalThis.__el&&globalThis.__el(e)}setP(k,id,p,cur(p,E)>.5?0:1);W().save();paint();onChange&&onChange();preview()};return b}

  /* an envelope drawn from its knobs (attack, hold, decay to sustain, release; the curves bend the lines) */
  function drawEnv(cv,get){const w=cv.clientWidth,h=cv.clientHeight;if(!w||!h)return;const dpr=devicePixelRatio||1;cv.width=w*dpr;cv.height=h*dpr;const c=cv.getContext('2d');c.scale(dpr,dpr);
    const a=get('a'),hd=get('h'),d=get('d'),s=get('s'),r=get('r'),c1=get('c1'),c2=get('c2'),c3=get('c3');const T=x=>Math.cbrt(Math.max(0,x)/32);
    const ta=T(a),th=T(hd),td=T(d),tr=T(r),hold=.18,sum=ta+th+td+hold+tr||1,sx=(w-8)/sum,x0=4,top=6,bot=h-6,Y=v=>bot-(bot-top)*v;
    const k=c=>Math.pow(2,(c-50)/12.5);c.strokeStyle='rgb(236,234,227)';c.lineWidth=1.5;c.beginPath();c.moveTo(x0,Y(0));
    let x=x0;for(let i=1;i<=24;i++){const t=i/24;c.lineTo(x+ta*sx*t,Y(1-Math.pow(1-t,k(c1))))}x+=ta*sx;c.lineTo(x+th*sx,Y(1));x+=th*sx;
    for(let i=1;i<=24;i++){const t=i/24;c.lineTo(x+td*sx*t,Y(s+(1-s)*Math.pow(1-t,k(c2))))}x+=td*sx;c.lineTo(x+hold*sx,Y(s));x+=hold*sx;
    for(let i=1;i<=24;i++){const t=i/24;c.lineTo(x+tr*sx*t,Y(s*Math.pow(1-t,k(c3))))}c.stroke();
    c.lineTo(x+tr*sx,Y(0));c.lineTo(x0,Y(0));c.closePath();c.fillStyle='rgba(236,234,227,.07)';c.fill()}

  /* ---- the section ---- */
  let sec=null,builtSig='',builtE=null,builtC=null,boxObs=null;
  function engBox(){const R=document.getElementById('rs');return R&&R.querySelector('.rs-eng')}
  function wantWave(){return document.body.classList.contains('rs-on')&&typeof RS!=='undefined'&&S.inst&&S.inst[RS.id]==='wave'}
  function sig(){const k=MEL().indexOf(RS.id),w=wvOf(RS.id),inf=infoK(k);return [RS.id,w&&w.rel,(inf.params||[]).length,inf.name,W().st.loading[k]!=null,UI.tab,UI.allLfo].join('|')}
  function ensure(){const box=engBox();if(!box)return;
    if(!wantWave()){if(sec&&sec.parentNode)sec.remove();box.querySelectorAll('.rs-wv-hide').forEach(s=>s.classList.remove('rs-wv-hide'));builtSig='';return}
    /* the generic "sound" section is empty for Wave: hidden while the editor is there */
    box.querySelectorAll(':scope>.rs-sec:not(.rs-wv)').forEach(s=>{const row=s.querySelector('.rs-row');if(row&&!row.children.length&&!s.classList.contains('rs-vm'))s.classList.add('rs-wv-hide')});
    if(!boxObs){try{boxObs=new MutationObserver(()=>{try{if(wantWave()&&sec&&box.firstElementChild!==sec)ensure()}catch(e){globalThis.__el&&globalThis.__el(e)}});boxObs.observe(box,{childList:true})}catch(e){globalThis.__el&&globalThis.__el(e)}}
    /* rebuilt when the track, preset, tab or loaded knobs change, or when undo / a loaded project replaced S.wv (other objects) */
    const sg=sig();if(sec&&sec.parentNode===box&&sg===builtSig&&edits(RS.id)===builtE&&ctl(RS.id)===builtC){if(box.firstElementChild!==sec)box.prepend(sec);return}
    build();if(box.firstElementChild!==sec)box.prepend(sec);builtSig=sg;builtE=edits(RS.id);builtC=ctl(RS.id)}
  function build(){if(!sec){sec=document.createElement('section');sec.className='rs-sec rs-wv'}sec.innerHTML='';
    const id=RS.id,k=MEL().indexOf(id),w=wvOf(id),inf=infoK(k),P=inf.params||[],E=edits(id)||{},busy=W().st.loading[k]!=null;
    /* top: the preset */
    const top=document.createElement('div');top.className='wv-top';sec.appendChild(top);
    const pill=(t,fn,cls)=>{const b=document.createElement('button');b.className='wv-pill'+(cls?' '+cls:'');b.textContent=t;b.onclick=fn;top.appendChild(b);return b};
    pill('‹',()=>W().step(-1));
    /* (v451) the name keeps one width, so ‹ and › never move; a long name scrolls slowly inside it */
    {const nb=pill('',ev=>W().browse(ev.currentTarget),'wv-name');nb.innerHTML='<span class="nm"><span></span></span><i>▾</i>';nb.querySelector('.nm span').textContent=(busy?'loading · ':'')+(w&&w.name?w.name:'pick a Serum preset');nb.title=w&&w.name?w.name:'';
      requestAnimationFrame(()=>{const box=nb.querySelector('.nm'),t=box.firstChild,over=t.scrollWidth-box.clientWidth;if(over>2){box.classList.add('run');box.style.setProperty('--x',(-over-6)+'px');box.style.setProperty('--d',Math.max(6,over/18+4)+'s')}else box.classList.add('fit')})}
    pill('›',()=>W().step(1));if(window.__ear)top.appendChild(__ear.btn('wv-pill'));   /* (v497) hear each preset as you change, or not (256zu) */
    const meta=document.createElement('span');meta.className='wv-meta';const n=Object.keys(E).length;meta.textContent=w&&w.rel?w.rel.split('/').slice(1,-1).filter(x=>x!=='Presets').slice(-2).join(' · ')+(n?' · '+n+' changed':''):'';top.appendChild(meta);
    const sp=document.createElement('span');sp.className='wv-sp';top.appendChild(sp);
    if(n)pill('reset all',()=>{try{pushHist()}catch(e){globalThis.__el&&globalThis.__el(e)}const e=edits(id);for(const x in e)delete e[x];flush();W().save();builtSig='';ensure();preview()});
    pill(W().st.root?'folder · '+W().st.root.name:'choose the Serum folder',()=>W().pickFolder());
    if(!w||!P.length){const m=document.createElement('div');m.className='wv-note';m.textContent=!w?'Pick a preset from your Serum 2 folder to edit it.':busy?'Loading the preset…':inf.err?'Not loaded: '+inf.err:'Loading the preset…';sec.appendChild(m);return}
    /* macros (as named in the preset) and the six quick knobs */
    const mac=document.createElement('div');mac.className='wv-mac';sec.appendChild(mac);const C=ctl(id);
    (inf.macros||[]).forEach((m,i)=>{if(!m)return;const n='m'+i;mac.appendChild(knob({label:(m.name||'macro '+(i+1)).toLowerCase(),get:()=>typeof C[n]==='number'?C[n]:+m.v,norm:v=>v,denorm:x=>Math.max(0,Math.min(1,x)),text:v=>Math.round(v*100)+'',
      isSet:()=>typeof C[n]==='number',set:v=>{C[n]=v;send(k,n,v)},reset:()=>{try{pushHist()}catch(e){globalThis.__el&&globalThis.__el(e)}delete C[n];send(k,n,-1);W().save();preview()},after:preview}))});
    OWN.forEach(([n,l,lo,hi,def])=>mac.appendChild(knob({label:l,bi:lo<0,get:()=>typeof C[n]==='number'?C[n]:def,norm:v=>(v-lo)/(hi-lo),denorm:x=>lo+(hi-lo)*Math.max(0,Math.min(1,x)),
      text:v=>n==='gain'?(v<=0?'off':((v>=1?'+':'')+(20*Math.log10(v)).toFixed(1)+' dB')):n==='fx'?Math.round(v*100)+'%':(v>0?'+':'')+Math.round(v*100),
      isSet:()=>typeof C[n]==='number',set:v=>{C[n]=v;send(k,n,v)},reset:()=>{try{pushHist()}catch(e){globalThis.__el&&globalThis.__el(e)}delete C[n];send(k,n,def);W().save();preview()},after:preview})));
    /* tabs, with the number of changed knobs in each */
    const tabs=document.createElement('div');tabs.className='wv-tabs';sec.appendChild(tabs);
    TABS.forEach(([t,l,f])=>{const b=document.createElement('button');const ch=P.filter(p=>f(p.s)&&typeof E[p.k]==='number').length;b.innerHTML=l+(ch?'<i>'+ch+'</i>':'');b.classList.toggle('on',UI.tab===t);
      b.onclick=()=>{UI.tab=t;builtSig='';ensure()};tabs.appendChild(b)});
    const body=document.createElement('div');body.className='wv-body';sec.appendChild(body);
    const tab=TABS.find(t=>t[0]===UI.tab)||TABS[0],mine=P.filter(p=>tab[2](p.s));
    const rebuild=()=>{builtSig='';ensure()};
    if(UI.tab==='matrix'){matrix(body,k,id,mine);return}
    /* cards, one per section in the engine's order */
    const order=[];mine.forEach(p=>{if(!order.includes(p.s))order.push(p.s)});
    let lfos=order;if(UI.tab==='lfo'){const used=new Set();P.filter(p=>p.s==='matrix').forEach(p=>{const m=/^lfo (\d+)/.exec(p.l);if(m)used.add('lfo '+m[1])});
      lfos=order.filter((s,i)=>UI.allLfo||i<4||used.has(s))}
    lfos.forEach(s=>body.appendChild(card(k,id,s,mine.filter(p=>p.s===s),rebuild)));
    if(UI.tab==='lfo'&&order.length>lfos.length||UI.tab==='lfo'&&UI.allLfo){const b=document.createElement('button');b.className='wv-pill';b.textContent=UI.allLfo?'show the used lfos':'show all '+order.length+' lfos';b.onclick=()=>{UI.allLfo=!UI.allLfo;rebuild()};const d=document.createElement('div');d.className='wv-note';d.appendChild(b);body.appendChild(d)}
    if(!order.length){const m=document.createElement('div');m.className='wv-note';m.textContent=UI.tab==='fx'?'This preset has no effects in its main rack.':'Nothing here for this preset.';body.appendChild(m)}
    if(UI.tab==='fx'&&order.length){const m=document.createElement('div');m.className='wv-note';m.textContent='The preset\'s own effects chain, in order. Switching a module off takes it out of the chain.';body.appendChild(m)}}
  function card(k,id,s,ps,rebuild){const E=edits(id),c=document.createElement('div');c.className='wv-card';
    const hd=document.createElement('div');hd.className='wv-hd';const t=document.createElement('span');t.textContent=s;hd.appendChild(t);c.appendChild(hd);
    const onP=ps.find(p=>p.k.endsWith('.on'));
    const paintOn=()=>{if(onP)c.classList.toggle('off',cur(onP,E)<=.5)};
    if(onP){const b=document.createElement('button');b.className='wv-on';const pb=()=>b.classList.toggle('on',cur(onP,E)>.5);pb();b.title='on / off';
      b.onclick=()=>{try{pushHist()}catch(e){globalThis.__el&&globalThis.__el(e)}setP(k,id,onP,cur(onP,E)>.5?0:1);W().save();pb();paintOn();preview()};hd.appendChild(b)}
    paintOn();
    let envCv=null;const envDraw=()=>{if(envCv){const get=n=>{const p=ps.find(q=>q.k.endsWith('.'+n));return p?cur(p,E):0};drawEnv(envCv,get)}};
    if(/^env /.test(s)){envCv=document.createElement('canvas');envCv.className='wv-env';c.appendChild(envCv);requestAnimationFrame(envDraw)}
    const ch=document.createElement('div');ch.className='wv-ch';
    ps.forEach(p=>{if(p===onP)return;if(p.t==='e')ch.appendChild(pChoice(k,id,p,null));else if(p.t==='b')ch.appendChild(pToggle(k,id,p,()=>{if(/\.sync$/.test(p.k))rebuild()}))});
    if(ch.children.length)c.appendChild(ch);
    const kn=document.createElement('div');kn.className='wv-kn';
    ps.forEach(p=>{if(p.t==='f'||p.t==='i')kn.appendChild(pKnob(k,id,p,envDraw))});c.appendChild(kn);return c}
  function matrix(body,k,id,ps){const E=edits(id),box=document.createElement('div');box.className='wv-mx';body.appendChild(box);
    if(!ps.length){const m=document.createElement('div');m.className='wv-note';m.textContent='This preset has no modulation routes.';box.appendChild(m);return}
    ps.forEach(p=>{const r=document.createElement('div');r.className='wv-mr';r.innerHTML='<span></span><div class="bar"><i></i></div><em></em>';r.querySelector('span').textContent=p.l;
      const bar=r.querySelector('.bar'),fill=r.querySelector('.bar i'),em=r.querySelector('em');
      const paint=()=>{const v=cur(p,E);const a=50+Math.min(0,v)*50,b=50+Math.max(0,v)*50;fill.style.left=a+'%';fill.style.right=(100-b)+'%';em.textContent=fmt(p,v);r.classList.toggle('set',typeof E[p.k]==='number')};paint();
      let x0=0,v0=0,moved=false,lt=0;
      bar.addEventListener('pointerdown',ev=>{ev.preventDefault();const t=performance.now();if(t-lt<300){try{pushHist()}catch(e){globalThis.__el&&globalThis.__el(e)}setP(k,id,p,+p.v);W().save();paint();lt=0;return}lt=t;bar.setPointerCapture(ev.pointerId);x0=ev.clientX;v0=cur(p,E);moved=false});
      bar.addEventListener('pointermove',ev=>{if(!bar.hasPointerCapture(ev.pointerId))return;const v=Math.max(-1,Math.min(1,v0+(ev.clientX-x0)/(bar.clientWidth/2)*(ev.shiftKey?.25:1)));if(Math.abs(v-cur(p,E))>1e-4){if(!moved){try{pushHist()}catch(e){globalThis.__el&&globalThis.__el(e)}moved=true}setP(k,id,p,Math.round(v*1000)/1000);paint()}});
      const up=()=>{if(moved)W().save();moved=false};bar.addEventListener('pointerup',up);bar.addEventListener('pointercancel',up);
      bar.title='drag left / right · double-tap: back to the preset';box.appendChild(r)});
    const m=document.createElement('div');m.className='wv-note';m.textContent='The preset\'s own routes. Drag a bar to change how much the source moves its target.';box.appendChild(m)}

  /* (v451) SEQ.3's modulation (lfo 1, lfo 2, env, step, random, velocity) on Wave's editor knobs: the knobs are targets "w:<key>"
     (drag a source's dot onto one, or arm a source and drag the knob for the amount). The app's engine applies the rows on top of
     the knob (Seq3::waveMods → Synth::setMod), following the newest note on the track; 256zh draws the ring in the source's colour. */
  const wTargets=()=>{if(typeof RS==='undefined')return [];const k=MEL().indexOf(RS.id),P=(infoK(k).params||[]);return P.filter(p=>p.t==='f').map(p=>({k:'w:'+p.k,l:p.s+' · '+p.l,max:1}))};
  if(typeof rsParams==='function'){const _rp=rsParams;rsParams=function(e){const L=_rp.apply(this,arguments);if(e==='wave')wTargets().forEach(q=>L.push(q));return L}}
  if(typeof rsTargets==='function'){const _rt=rsTargets;rsTargets=function(e){const L=_rt.apply(this,arguments);if(e==='wave')wTargets().forEach(q=>{if(!L.includes(q.k))L.push(q.k)});return L}}
  /* keep the section where it belongs: the synth screen opening, another track or engine, a preset loading, undo */
  setInterval(()=>{try{ensure()}catch(e){globalThis.__el&&globalThis.__el(e)}},300);
  try{new MutationObserver(()=>{try{if(document.body.classList.contains('rs-on'))ensure()}catch(e){globalThis.__el&&globalThis.__el(e)}}).observe(document.body,{attributes:true,attributeFilter:['class']})}catch(e){globalThis.__el&&globalThis.__el(e)}
  window.__wvEd={ensure,flush,ui:UI};
})();
