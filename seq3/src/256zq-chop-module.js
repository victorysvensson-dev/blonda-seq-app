/* ================= CHOP – a module of its own for chopped sounds (v482) =================
   Before this a chopped sound took a drum track: its parts were written into the pattern's steps, so they stayed behind and
   stacked up when a new idea was made, and the drum track was no longer a drum. Now a chop lives here, beside loops and Orbit.
   What it is: one sound cut in parts (max 16), pads that play the parts, and its own row of steps (1–64) that follows the
   global 16ths like Orbit's rings (not patterns A–D, so a new idea or a pattern change never touches it).
   A step: p = the part (-1 none), v = 1 / 2 (accent), r = reversed, t = semitones.
   Connections (checked before building):
   - state S.chp (in PKEYS: saved, loaded and undone with the project), its rack S.tfx['@ch'].rack (213 target 'b:ch'),
     its solo S.solos[70]. Old projects: S.chp is missing = an empty module. The drum tracks' own chop (147, the sample
     editor) is left as it is, so old projects sound the same.
   - sound: voices → in → level → pan → mute / solo → rack → post → the loops' bus (after the loops' own rack), so the loop
     bus's fader, mute, pump and the master see it. The voice follows a drum's sample voice (147): the part, tune, gate (the
     decay law), tone, 3 ms fade; mono: a new part cuts the one that sounds (8 ms).
   - sequencer: chpStep(gstep, t, stepDur) from 110, beside orbStep; swing on the odd steps.
   - native engine (seq3.cpp Project::ChopMod, startChop, renderChop, rack kChopRack, meters x[104..105]): plays the steps
     itself; the page sends S.chp, _chpOn (mute + solo worked out here) and the sample (234c needIds). Pads in the app play
     through the engine's preview. See seq3/NATIVE.md.
   - library: "chop" on a sound sends it here (147 chopBtn). (v485) every way to make a chop ends here: the library also when
     it was opened for a drum track, the sample editor's chop button, Suno's chop and rec chop (load(sm, cuts) keeps its cuts).
   - a new idea (256zn) empties the module unless it is locked; the idea screen's undo brings it back.
   - mixer: one strip "chop" (level, pan, M, S, fx), shown when the module has a sound or effects. Studio: its own tab.
   - layouts: the card is one column of rows that wrap; pads and steps are grids that fit narrow (phone) and wide. ================= */
(()=>{const card=document.querySelector('.card[data-card="chop"]');if(!card)return;const body=card.querySelector('.chb');if(!body)return;
  const CS=70,log=e=>{globalThis.__el&&globalThis.__el(e)},cl=(v,a,b)=>Math.max(a,Math.min(b,v)),num=(v,d)=>typeof v==='number'&&isFinite(v)?v:d;
  const blank=()=>({p:-1,v:1,r:0,t:0});
  const cst=()=>{let c=S.chp;if(!c||typeof c!=='object')c=S.chp={};
    if(typeof c.sid!=='string')c.sid='';if(!Array.isArray(c.cuts))c.cuts=[];c.cuts=c.cuts.filter(x=>typeof x==='number'&&isFinite(x)).slice(0,16);
    if(!Array.isArray(c.st)||c.st.length!==64)c.st=Array.from({length:64},(_,q)=>(Array.isArray(c.st)&&c.st[q])||blank());
    c.st.forEach((s,q)=>{if(!s||typeof s!=='object')s=c.st[q]=blank();s.p=Math.round(num(s.p,-1));if(s.p>=c.cuts.length)s.p=-1;s.v=s.v===2?2:1;s.r=s.r?1:0;s.t=cl(Math.round(num(s.t,0)),-24,24)});
    c.len=cl(Math.round(num(c.len,16)),1,64);c.lv=cl(num(c.lv,1),0,2);c.pan=cl(num(c.pan,0),-1,1);c.tune=cl(num(c.tune,0),-24,24);c.gate=cl(num(c.gate,1),0,1);c.tone=cl(num(c.tone,.5),0,1);
    c.mu=c.mu?1:0;c.mono=c.mono===0?0:1;c.lock=c.lock?1:0;if(typeof c.mode!=='string'&&typeof c.mode!=='number')c.mode='smart';return c};
  const smp=()=>{const c=cst();return c.sid?SMP.get(c.sid)||null:null};
  const isOn=()=>{const c=cst();return !c.mu&&(typeof anySolo!=='function'||!anySolo()||soloOn(CS))};
  const active=()=>{const c=cst();return !!c.sid&&c.cuts.length>0};
  const nat=()=>!!(globalThis.__natOn&&globalThis.__natOn());

  /* ---- the channel ---- */
  let CB=null,LAST=null;
  function bus(){if(typeof ctx==='undefined'||!ctx||!A||!A.buses||!A.buses.lp)return null;if(CB&&CB.ctx===ctx)return CB;
    const g=()=>ctx.createGain(),inp=g(),vol=g(),pan=ctx.createStereoPanner(),mu=g(),rk=g(),post=g(),an=ctx.createAnalyser();an.fftSize=512;an.__tap='c0';
    inp.connect(vol);vol.connect(pan);pan.connect(mu);mu.connect(rk);rk.connect(post);post.connect(loopPost());post.connect(an);
    CB={ctx,inp,vol,pan,mu,rk,post,an};apply(true);try{const r=window.__rk;if(r&&r.rebuild)r.rebuild('b:ch')}catch(e){log(e)}return CB}
  function apply(now){if(!CB||CB.ctx!==ctx)return;const c=cst(),t=ctx.currentTime,g=isOn()?1:0;
    if(now){CB.vol.gain.value=c.lv;CB.pan.pan.value=c.pan;CB.mu.gain.value=g}
    else{CB.vol.gain.setTargetAtTime(c.lv,t,.015);CB.pan.pan.setTargetAtTime(c.pan,t,.015);CB.mu.gain.setTargetAtTime(g,t,.015)}}
  function voice(k,t,vel,semis,rev){const c=cst(),sm=smp(),b=bus();if(!sm||!b)return;if(!sm.buf){ensureBuf(sm);return}
    const n=c.cuts.length;if(!n)return;k=((k%n)+n)%n;const D=sm.buf.duration,st=c.cuts[k]*D,en=Math.max(st+.002,(k+1<n?c.cuts[k+1]:1)*D);
    const rate=Math.pow(2,(c.tune+(semis||0))/12),len=(en-st)/rate,end=c.gate>=.97?len:Math.min(len,.025+Math.pow(c.gate,1.7)*2.6);
    const src=ctx.createBufferSource(),g=ctx.createGain(),lp=ctx.createBiquadFilter(),hp=ctx.createBiquadFilter();src.buffer=rev?revBuf(sm):sm.buf;src.playbackRate.value=rate;
    lp.type='lowpass';hp.type='highpass';const tn=c.tone;lp.frequency.value=tn>=.5?20000:180*Math.pow(110,tn*2);hp.frequency.value=tn<=.5?18:18*Math.pow(45,(tn-.5)*2);
    const lv=vel*(sm.norm||1)*.95,fo=Math.min(end,.003/rate);g.gain.setValueAtTime(lv,t);
    if(fo>.0005){g.gain.setValueAtTime(lv,t+end-fo);g.gain.linearRampToValueAtTime(0,t+end)}
    if(c.mono&&LAST){try{LAST.gain.cancelAndHoldAtTime(t);LAST.gain.setTargetAtTime(.0001,t,.008)}catch(e){log(e)}}LAST=g;
    src.connect(lp);lp.connect(hp);hp.connect(g);g.connect(b.inp);src.start(t,Math.max(0,rev?D-en:st));src.stop(t+end+.02)}

  /* ---- the steps ---- */
  const LIT=[];let CUR=[];   /* [part, time] for the pads' lights · [step, time] for the playhead */
  window.chpStep=(g,t0,sd)=>{const c=S.chp;if(!c||!c.sid||!Array.isArray(c.st)||!Array.isArray(c.cuts)||!c.cuts.length)return;const L=cl(c.len|0,1,64),q=((g%L)+L)%L,s=c.st[q];
    const t=t0+((g%2)?S.master.swing*sd*.66:0);CUR.push([q,t]);if(CUR.length>64)CUR.splice(0,CUR.length-64);
    if(!s||!(s.p>=0)||s.p>=c.cuts.length)return;if(isOn()){LIT.push([s.p,t]);if(LIT.length>128)LIT.splice(0,LIT.length-128)}
    if(nat())return;   /* the app's engine plays the steps itself */
    voice(s.p,Math.max(ctx.currentTime,t),s.v===2?1:.72,s.t,s.r)};

  /* ---- loading a sound, cutting, laying out ---- */
  let SEL=0,EDIT=-1;   /* the chosen part · the step whose reverse / pitch the tools change */
  const cutsFor=(sm,mode)=>{let cuts=[];try{cuts=chopAuto(sm,mode==='slag'||mode==='smart'?mode:+mode||16)}catch(e){log(e)}
    if(!cuts||cuts.length<2){cuts=[];for(let k=0;k<8;k++)cuts.push(k/8)}return cuts.slice(0,16).map(x=>+cl(x,0,1).toFixed(6))};
  /* the parts where they sit in the sound: a loop with a tempo keeps its own timing (bars × 16 steps, max 64); a sound
     without one gets its parts spread over one bar */
  function layout(){const c=cst(),sm=smp();if(!sm)return;const n=c.cuts.length,bars=sm.kind==='loop'?Math.max(1,sm.bars||1):0,tot=bars?bars*16:16;
    c.len=Math.min(64,tot);c.st=Array.from({length:64},blank);
    c.cuts.forEach((f,k)=>{const s=bars?Math.round(f*tot):Math.round(k*16/n);if(s>=0&&s<c.len&&c.st[s].p<0)c.st[s]={p:k,v:1,r:0,t:0}})}
  async function load(sm,cuts){if(!sm)return;try{initAudio()}catch(e){log(e)}await ensureBuf(sm);if(!sm.buf){toast('Could not read the sound');return}
    try{pushHist()}catch(e){log(e)}const c=cst();c.sid=sm.id;c.mode=sm.kind==='loop'||sm.buf.duration>1.2?'smart':'slag';c.cuts=Array.isArray(cuts)&&cuts.length?cuts.slice(0,16).map(x=>+cl(x,0,1).toFixed(6)):cutsFor(sm,c.mode);c.mu=0;layout();SEL=0;EDIT=-1;
    done();toast(sm.name+' · '+c.cuts.length+' parts in the chop module');show()}
  function show(){try{if(typeof ARR!=='undefined'&&ARR.open){const b=document.querySelector('#daw .dw-tabs [data-tab="chop"]');if(b)b.click()}else if(card.offsetParent)card.scrollIntoView({behavior:'smooth',block:'center'})}catch(e){log(e)}}
  function done(){try{bus();apply()}catch(e){log(e)}try{save()}catch(e){log(e)}paint(true)}
  function empty(){const c=cst();c.sid='';c.cuts=[];c.st=Array.from({length:64},blank);c.len=16;c.mu=0;SEL=0;EDIT=-1}

  /* ---- the card ---- */
  {const st=document.createElement('style');st.textContent=`
.card.chop{container:chb/inline-size}
.card.chop .chb{display:flex;flex-direction:column;gap:9px;font-family:var(--f-mono);font-size:10px;--cl:color-mix(in srgb,currentColor 20%,transparent);--cy:var(--yellow,#E9C54A)}
.chb .ch-row{display:flex;flex-wrap:wrap;align-items:center;gap:5px}
.chb .ch-sp{flex:1 1 4px}
.chb button{height:26px;min-width:26px;padding:0 9px;border-radius:99px;background:transparent;color:inherit;font:inherit;box-shadow:inset 0 0 0 1px var(--cl);cursor:pointer;white-space:nowrap}
.chb button.on{background:var(--cy);color:#17181A;box-shadow:none}
.chb button:disabled{opacity:.35}
.chb .ch-lab{opacity:.55;letter-spacing:.1em;text-transform:uppercase;font-size:8.5px}
.chb .ch-nm{opacity:.8;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:46%}
.chb .ch-wv{position:relative;height:74px;box-shadow:inset 0 0 0 1px var(--cl);touch-action:none;cursor:pointer}
.chb .ch-wv canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
.chb .ch-wv em{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-style:normal;opacity:.5;pointer-events:none}
.chb .ch-pads{display:grid;grid-template-columns:repeat(8,1fr);gap:4px}
.chb .ch-pads button{height:34px;padding:0;border-radius:3px;font-size:11px}
.chb .ch-pads button.sel{box-shadow:inset 0 0 0 2px var(--cy)}
.chb .ch-pads button.lit{background:var(--cy);color:#17181A}
.chb .ch-steps{display:grid;grid-template-columns:repeat(16,1fr);gap:3px}
.chb .ch-steps button{height:28px;min-width:0;padding:0;border-radius:2px;font-size:9.5px;position:relative}
.chb .ch-steps button:nth-child(4n+1){box-shadow:inset 0 0 0 1px color-mix(in srgb,currentColor 42%,transparent)}
.chb .ch-steps button.f{background:color-mix(in srgb,var(--cy) 55%,transparent);box-shadow:none}
.chb .ch-steps button.f.a{background:var(--cy);color:#17181A}
.chb .ch-steps button.r{text-decoration:underline}
.chb .ch-steps button.ed{outline:1px solid currentColor;outline-offset:1px}
.chb .ch-steps button.now::after{content:"";position:absolute;left:2px;right:2px;bottom:2px;height:2px;background:currentColor}
.chb .ch-steps button.t::before{content:"";position:absolute;right:2px;top:2px;width:4px;height:4px;border-radius:50%;background:currentColor}
.chb .ch-kn{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:6px 16px}
.chb .ch-k{display:grid;grid-template-columns:38px 1fr 46px;align-items:center;gap:6px;touch-action:none;cursor:ew-resize}
.chb .ch-k span{opacity:.55;letter-spacing:.1em;text-transform:uppercase;font-size:8.5px}
.chb .ch-k div{height:14px;box-shadow:inset 0 0 0 1px var(--cl);position:relative}
.chb .ch-k div i{position:absolute;top:0;bottom:0;left:0;width:calc(var(--v,0)*100%);background:color-mix(in srgb,var(--cy) 70%,transparent)}
.chb .ch-k.mid div i{left:calc(min(var(--v),.5)*100%);width:calc(max(var(--v) - .5,.5 - var(--v))*100%)}
.chb .ch-k b{font-weight:400;text-align:right;white-space:nowrap}
.chb.off .ch-need{opacity:.3;pointer-events:none}
@container chb (max-width:470px){.chb .ch-steps{grid-template-columns:repeat(8,1fr)}.chb .ch-pads{grid-template-columns:repeat(4,1fr)}.chb .ch-nm{max-width:30%}}`;document.head.appendChild(st)}
  body.setAttribute('data-noi18n','');
  body.innerHTML=`<div class="ch-row"><button data-a="pick">pick sound</button><span class="ch-nm"></span><span class="ch-sp"></span><button data-a="fx">FX</button><button data-a="m" aria-label="Mute chop">M</button><button data-a="s" aria-label="Solo chop">S</button><button data-a="lock" title="Locked: a new idea leaves the chop as it is">lock</button></div>
<div class="ch-wv ch-need"><canvas></canvas><em></em></div>
<div class="ch-row ch-need"><span class="ch-lab">cut</span><button data-m="slag" title="A part for every hit">hits</button><button data-m="smart" title="The hits that fall on the loop's own grid">grid</button><button data-m="4">4</button><button data-m="8">8</button><button data-m="16">16</button><span class="ch-sp"></span><button data-a="lay" title="Put the parts where they sit in the sound">lay out</button><button data-a="shuf" title="Other parts on the same steps">shuffle</button><button data-a="clr" title="Empty the steps">clear</button></div>
<div class="ch-pads ch-need"></div>
<div class="ch-row ch-need"><span class="ch-lab">steps</span><button data-l="-">−</button><b class="ch-len"></b><button data-l="+">+</button><button data-l="16">16</button><button data-l="32">32</button><button data-l="64">64</button></div>
<div class="ch-row ch-need"><span class="ch-lab ch-ed"></span><button data-e="rev" title="Play the chosen step backwards">rev</button><button data-e="t-" title="Pitch of the chosen step, down">−</button><b class="ch-pt"></b><button data-e="t+" title="Pitch of the chosen step, up">+</button><span class="ch-sp"></span><span class="ch-lab">tap a step: part · accent · off</span></div>
<div class="ch-steps ch-need"></div>
<div class="ch-kn ch-need"></div>
<div class="ch-row"><span class="ch-sp"></span><button data-a="mono" class="ch-need" title="A new part cuts the one that sounds">mono</button><button data-a="rm" class="ch-need" title="Take the sound out of the module">empty</button></div>`;
  const $q=s=>body.querySelector(s),wv=$q('.ch-wv'),cv=wv.querySelector('canvas'),hint=wv.querySelector('em'),padsEl=$q('.ch-pads'),stepsEl=$q('.ch-steps'),knEl=$q('.ch-kn');
  /* the sliders: level (square-root fader, as the mixer), pan, tune (semitones), gate, tone */
  const toU=v=>Math.sqrt(Math.max(0,v)/2),fromU=u=>+(2*u*u).toFixed(4);
  const KN=[['lv','level',c=>toU(c.lv),(c,u)=>{c.lv=fromU(u)},toU(1),c=>(typeof toDb==='function'?toDb(c.lv):c.lv.toFixed(2))+' dB',0],
    ['pan','pan',c=>(c.pan+1)/2,(c,u)=>{let p=u*2-1;if(Math.abs(p)<.04)p=0;c.pan=+p.toFixed(3)},.5,c=>Math.abs(c.pan)<.01?'C':(c.pan<0?'L':'R')+Math.round(Math.abs(c.pan)*100),1],
    ['tune','tune',c=>(c.tune+12)/24,(c,u)=>{c.tune=Math.round(u*24-12)},.5,c=>(c.tune>0?'+':'')+c.tune+' st',1],
    ['gate','gate',c=>c.gate,(c,u)=>{c.gate=+u.toFixed(3)},1,c=>c.gate>=.97?'full':Math.round((.025+Math.pow(c.gate,1.7)*2.6)*1000)+' ms',0],
    ['tone','tone',c=>c.tone,(c,u)=>{let t=u;if(Math.abs(t-.5)<.03)t=.5;c.tone=+t.toFixed(3)},.5,c=>Math.abs(c.tone-.5)<.01?'flat':c.tone<.5?'dark':'thin',1]];
  KN.forEach(([id,name,get,set,def,,mid])=>{const el=document.createElement('div');el.className='ch-k'+(mid?' mid':'');el.dataset.k=id;el.innerHTML='<span>'+name+'</span><div><i></i></div><b></b>';knEl.appendChild(el);
    let on=false,x0=0,u0=0,lastT=0,hist=false;
    el.addEventListener('pointerdown',e=>{e.preventDefault();try{initAudio()}catch(er){log(er)}const n=performance.now();if(n-lastT<300){try{pushHist()}catch(er){log(er)}set(cst(),def);lastT=0;done();return}lastT=n;on=true;hist=false;x0=e.clientX;u0=get(cst());try{el.setPointerCapture(e.pointerId)}catch(er){log(er)}});
    el.addEventListener('pointermove',e=>{if(!on)return;const w=Math.max(60,el.querySelector('div').getBoundingClientRect().width),d=(e.clientX-x0)/w;if(!hist&&Math.abs(e.clientX-x0)<3)return;if(!hist){hist=true;try{pushHist()}catch(er){log(er)}}set(cst(),cl(u0+d,0,1));try{bus();apply()}catch(er){log(er)}paintKn()});
    const up=()=>{if(!on)return;on=false;if(hist)done()};el.addEventListener('pointerup',up);el.addEventListener('pointercancel',up)});
  function paintKn(){const c=cst();KN.forEach(([id,,get,,,txt])=>{const el=knEl.querySelector('[data-k="'+id+'"]');if(!el)return;el.style.setProperty('--v',cl(get(c),0,1).toFixed(4));const b=el.querySelector('b'),t=txt(c);if(b.textContent!==t)b.textContent=t})}

  /* the waveform: the parts with their numbers; tap = choose and play, drag a line = move the cut, double-tap = add a cut (on a line: take it away) */
  let PK=null;
  function peaks(sm,W){if(PK&&PK.b===sm.buf&&PK.W===W)return PK.d;const b=sm.buf,c0=b.getChannelData(0),n=b.length,d=new Float32Array(W*2),hop=n/W;
    for(let x=0;x<W;x++){let lo=1,hi=-1;const a=Math.floor(x*hop),e=Math.min(n,Math.floor((x+1)*hop)+1),stp=Math.max(1,Math.floor((e-a)/64));for(let i=a;i<e;i+=stp){const v=c0[i];if(v<lo)lo=v;if(v>hi)hi=v}d[x*2]=lo;d[x*2+1]=hi}
    PK={b,W,d};return d}
  function drawWv(){const c=cst(),sm=smp(),r=wv.getBoundingClientRect(),dpr=Math.min(2,window.devicePixelRatio||1),W=Math.max(10,Math.round(r.width*dpr)),H=Math.max(10,Math.round(r.height*dpr));
    if(cv.width!==W||cv.height!==H){cv.width=W;cv.height=H}const g=cv.getContext('2d');g.clearRect(0,0,W,H);
    hint.textContent=!c.sid?'pick a sound, or press chop on a sound in the library':(!sm?'the sound is not in the library on this device':(!sm.buf?'reading the sound':''));
    if(!sm||!sm.buf)return;const ink=getComputedStyle(wv).color,yel=getComputedStyle(body).getPropertyValue('--cy').trim()||'#E9C54A',n=c.cuts.length;
    if(n){const a=c.cuts[SEL%n]*W,b=(SEL%n+1<n?c.cuts[SEL%n+1]:1)*W;g.globalAlpha=.22;g.fillStyle=yel;g.fillRect(a,0,b-a,H);g.globalAlpha=1}
    const d=peaks(sm,W),m=H/2;g.fillStyle=ink;g.globalAlpha=.8;for(let x=0;x<W;x++){const lo=d[x*2],hi=d[x*2+1],y0=m-hi*m*.92,y1=m-lo*m*.92;g.fillRect(x,y0,1,Math.max(1,y1-y0))}
    g.globalAlpha=1;g.font=Math.round(9*dpr)+'px monospace';g.textBaseline='top';
    c.cuts.forEach((f,k)=>{const x=Math.round(f*W);g.fillStyle=yel;g.fillRect(x,0,Math.max(1,Math.round(dpr)),H);g.fillStyle=ink;g.fillText(String(k+1),x+3*dpr,2*dpr)})}
  {let dn=null,lastTap=0;const fAt=e=>{const r=wv.getBoundingClientRect();return cl((e.clientX-r.left)/Math.max(1,r.width),0,1)};
    const near=e=>{const c=cst(),r=wv.getBoundingClientRect(),f=fAt(e);let best=-1,bd=10/Math.max(1,r.width);c.cuts.forEach((x,k)=>{if(k>0&&Math.abs(x-f)<bd){bd=Math.abs(x-f);best=k}});return best};
    const partAt=f=>{const c=cst();let k=0;c.cuts.forEach((x,i)=>{if(f>=x)k=i});return k};
    wv.addEventListener('pointerdown',e=>{if(!active()||!smp()||!smp().buf)return;e.preventDefault();try{wv.setPointerCapture(e.pointerId)}catch(er){log(er)}dn={k:near(e),x:e.clientX,moved:false,hist:false}});
    wv.addEventListener('pointermove',e=>{if(!dn||dn.k<1)return;if(!dn.moved&&Math.abs(e.clientX-dn.x)<4)return;const c=cst(),sm=smp();if(!dn.hist){dn.hist=true;try{pushHist()}catch(er){log(er)}}dn.moved=true;
      const lo=c.cuts[dn.k-1]+.002,hi=(dn.k+1<c.cuts.length?c.cuts[dn.k+1]:1)-.002;c.cuts[dn.k]=+cl(fAt(e),lo,hi).toFixed(6);drawWv()});
    const up=e=>{if(!dn)return;const d=dn;dn=null;const c=cst(),sm=smp();if(!sm||!sm.buf)return;
      if(d.moved){try{const D=sm.buf.duration,lo=c.cuts[d.k-1]+.002,hi=(d.k+1<c.cuts.length?c.cuts[d.k+1]:1)-.002;c.cuts[d.k]=+cl(seZero(sm,c.cuts[d.k]*D)/D,lo,hi).toFixed(6)}catch(er){log(er)}done();return}
      const now=performance.now(),dbl=now-lastTap<320;lastTap=dbl?0:now;
      if(dbl){try{pushHist()}catch(er){log(er)}
        if(d.k>0){c.cuts.splice(d.k,1);c.st.forEach(s=>{if(s.p===d.k)s.p=d.k-1;else if(s.p>d.k)s.p--});SEL=Math.max(0,Math.min(SEL,c.cuts.length-1))}
        else if(c.cuts.length<16){const D=sm.buf.duration,f=+cl(seZero(sm,fAt(e)*D)/D,0,1).toFixed(6),j=partAt(f)+1;if(f-c.cuts[j-1]>.002&&(j>=c.cuts.length||c.cuts[j]-f>.002)){c.cuts.splice(j,0,f);c.st.forEach(s=>{if(s.p>=j)s.p++});SEL=j}}
        else toast('16 parts is the most');
        done();return}
      hit(partAt(fAt(e)))};
    wv.addEventListener('pointerup',up);wv.addEventListener('pointercancel',()=>{dn=null})}

  /* a pad: choose the part and hear it; while recording and playing it is written on the step that plays */
  function hit(k){const c=cst(),sm=smp();if(!sm||!c.cuts.length)return;SEL=k;try{initAudio();ctx.resume()}catch(e){log(e)}
    if(sm.buf){const NP=globalThis.__natPrev;
      if(NP&&NP.on()){const D=sm.buf.duration,n=c.cuts.length,st=c.cuts[k]*D,en=(k+1<n?c.cuts[k+1]:1)*D,rate=Math.pow(2,c.tune/12),len=(en-st)/rate;try{NP.play(sm,sm.buf,rate,(sm.norm||1)*.95*.9*c.lv,st,c.gate>=.97?len:Math.min(len,.025+Math.pow(c.gate,1.7)*2.6))}catch(e){log(e)}}
      else voice(k,ctx.currentTime+.005,.9,0,0);LIT.push([k,ctx.currentTime])}
    else ensureBuf(sm).then(()=>paint(true));
    try{if(recording&&playing){pushHist();const q=((Math.round((ctx.currentTime-startT)/stepDur())%c.len)+c.len)%c.len;c.st[q]={p:k,v:1,r:0,t:0};EDIT=q;done();return}}catch(e){log(e)}
    paint(true)}
  padsEl.addEventListener('pointerdown',e=>{const b=e.target.closest('button[data-p]');if(!b)return;e.preventDefault();hit(+b.dataset.p)});
  /* a step: empty → the chosen part · the same part → accent → off · another part → the chosen part */
  stepsEl.addEventListener('click',e=>{const b=e.target.closest('button[data-q]');if(!b)return;const c=cst(),q=+b.dataset.q,s=c.st[q];if(!c.cuts.length)return;try{pushHist()}catch(er){log(er)}
    if(s.p<0){c.st[q]={p:SEL,v:1,r:0,t:0};EDIT=q}else if(s.p!==SEL){s.p=SEL;EDIT=q}else if(s.v===1){s.v=2;EDIT=q}else{c.st[q]=blank();if(EDIT===q)EDIT=-1}
    done()});
  body.addEventListener('click',e=>{const b=e.target.closest('button');if(!b||b.closest('.ch-pads')||b.closest('.ch-steps'))return;const c=cst(),d=b.dataset,H=()=>{try{pushHist()}catch(er){log(er)}};
    if(d.a==='pick'){try{openLib('loop',{type:'chop'})}catch(er){log(er)}return}
    if(d.a==='fx'){const r=window.__rk;if(!r)return;try{initAudio();bus()}catch(er){log(er)}r.openWin(false,null,'b:ch');return}
    if(d.a==='m'){H();c.mu=c.mu?0:1;done();return}
    if(d.a==='s'){H();soloTog(CS);try{applyAll()}catch(er){log(er)}try{if(typeof renderSel==='function')renderSel()}catch(er){log(er)}try{applyBuses()}catch(er){log(er)}done();return}
    if(d.a==='lock'){H();c.lock=c.lock?0:1;done();return}
    if(d.a==='mono'){H();c.mono=c.mono?0:1;done();return}
    if(!active())return;const sm=smp();
    if(d.a==='rm'){H();empty();done();return}
    if(d.m){if(!sm||!sm.buf){if(sm)ensureBuf(sm).then(()=>paint(true));return}H();c.mode=d.m;c.cuts=cutsFor(sm,d.m);layout();SEL=0;EDIT=-1;done();return}
    if(d.a==='lay'){H();layout();EDIT=-1;done();return}
    if(d.a==='clr'){H();c.st=Array.from({length:64},blank);EDIT=-1;done();return}
    if(d.a==='shuf'){H();const n=c.cuts.length;let any=false;for(let q=0;q<c.len;q++)if(c.st[q].p>=0){any=true;c.st[q].p=Math.floor(Math.random()*n)}
      if(!any)for(let q=0;q<c.len;q+=2)if(Math.random()<.7)c.st[q]={p:Math.floor(Math.random()*n),v:q%4?1:2,r:0,t:0};done();return}
    if(d.l){H();c.len=d.l==='-'?Math.max(1,c.len-1):d.l==='+'?Math.min(64,c.len+1):+d.l;if(EDIT>=c.len)EDIT=-1;done();return}
    if(d.e){const s=EDIT>=0?c.st[EDIT]:null;if(!s||s.p<0)return;H();if(d.e==='rev')s.r=s.r?0:1;else s.t=cl(s.t+(d.e==='t+'?1:-1),-24,24);done();return}});

  let KEY='';
  function paint(force){const c=cst(),sm=smp(),n=c.cuts.length,so=typeof soloOn==='function'&&soloOn(CS);let fx=0;try{fx=window.__rk?__rk.arrOf('b:ch').length:0}catch(e){}
    const key=[c.sid,c.cuts.join(','),c.len,c.mu,c.mono,c.lock,so,fx,SEL,EDIT,c.mode,sm&&sm.buf?1:0,c.st.slice(0,c.len).map(s=>s.p<0?'.':s.p+':'+s.v+s.r+s.t).join('')].join('|');
    paintKn();if(!force&&key===KEY)return;KEY=key;
    body.classList.toggle('off',!active());{const r=card.querySelector('#chRead');if(r){const t=sm?String(sm.name).toLowerCase():'empty';if(r.textContent!==t)r.textContent=t}}
    $q('.ch-nm').textContent=sm?sm.name:(c.sid?'missing sound':'');
    const tg=(sel,on,txt)=>{const b=$q(sel);if(!b)return;b.classList.toggle('on',!!on);if(txt!=null&&b.textContent!==txt)b.textContent=txt};
    tg('[data-a="m"]',c.mu);tg('[data-a="s"]',so);tg('[data-a="lock"]',c.lock);tg('[data-a="mono"]',c.mono);tg('[data-a="fx"]',fx>0,fx?'FX '+fx:'FX');
    body.querySelectorAll('[data-m]').forEach(b=>b.classList.toggle('on',String(c.mode)===b.dataset.m));
    body.querySelectorAll('[data-l]').forEach(b=>{if(/^\d+$/.test(b.dataset.l))b.classList.toggle('on',c.len===+b.dataset.l)});
    $q('.ch-len').textContent=String(c.len);
    if(padsEl.children.length!==n){padsEl.innerHTML='';for(let k=0;k<n;k++){const b=document.createElement('button');b.dataset.p=k;b.textContent=String(k+1);b.setAttribute('aria-label','Part '+(k+1));padsEl.appendChild(b)}}
    [...padsEl.children].forEach((b,k)=>b.classList.toggle('sel',k===SEL));
    if(stepsEl.children.length!==c.len){stepsEl.innerHTML='';for(let q=0;q<c.len;q++){const b=document.createElement('button');b.dataset.q=q;b.setAttribute('aria-label','Step '+(q+1));stepsEl.appendChild(b)}}
    [...stepsEl.children].forEach((b,q)=>{const s=c.st[q],f=s.p>=0,t=f?String(s.p+1):'';if(b.textContent!==t)b.textContent=t;b.className=(f?'f':'')+(f&&s.v===2?' a':'')+(f&&s.r?' r':'')+(f&&s.t?' t':'')+(q===EDIT?' ed':'')});
    const es=EDIT>=0&&EDIT<c.len&&c.st[EDIT].p>=0?c.st[EDIT]:null;$q('.ch-ed').textContent=es?'step '+(EDIT+1):'step';$q('.ch-pt').textContent=es?(es.t>0?'+':'')+es.t:'0';
    body.querySelectorAll('[data-e]').forEach(b=>{b.disabled=!es;if(b.dataset.e==='rev')b.classList.toggle('on',!!(es&&es.r))});
    if(sm&&!sm.buf&&!sm._chq){sm._chq=1;ensureBuf(sm).then(()=>{sm._chq=0;paint(true)},()=>{sm._chq=0})}
    drawWv()}
  /* the lights: the pad of the part that sounds, the step that plays */
  let nowQ=-1;
  (function loop(){requestAnimationFrame(loop);if(!card.offsetParent)return;paint(false);const t=typeof ctx!=='undefined'&&ctx?ctx.currentTime:0;
    const on=new Set();for(let i=LIT.length-1;i>=0;i--){const [k,at]=LIT[i];if(t>at+.14)LIT.splice(i,1);else if(t>=at)on.add(k)}
    [...padsEl.children].forEach((b,k)=>{const l=on.has(k);if(b.classList.contains('lit')!==l)b.classList.toggle('lit',l)});
    let q=-1;if(typeof playing!=='undefined'&&playing){for(let i=0;i<CUR.length;i++)if(t>=CUR[i][1])q=CUR[i][0];while(CUR.length>1&&t>=CUR[1][1])CUR.shift()}else CUR=[];
    if(q!==nowQ){const a=stepsEl.children[nowQ],b=stepsEl.children[q];if(a)a.classList.remove('now');if(b)b.classList.add('now');nowQ=q}})();
  new ResizeObserver(()=>{PK=null;if(card.offsetParent)drawWv()}).observe(wv);

  /* ---- the mixer: one strip ---- */
  const lit=()=>{const t=typeof ctx!=='undefined'&&ctx?ctx.currentTime:0;return LIT.some(([,at])=>t>=at&&t<at+.14)};
  function mk(){if(typeof mxEl==='undefined'||!mxEl||mxEl.querySelector('.ms.chch'))return;const before=mxEl.querySelector('.ms-sep:not(.sx-sep):not(.sm-sep):not(.lp-sep):not(.or-sep),.ms.bus,.ms.master');if(!before)return;
    const sep=document.createElement('div');sep.className='ms-sep ch-sep';sep.innerHTML='<span data-noi18n>chop</span>';mxEl.insertBefore(sep,before);
    const el=document.createElement('div');el.className='ms chch';el.style.setProperty('--tc','#E9C54A');
    el.innerHTML='<div class="nm"><i>ch</i><span data-noi18n></span></div><div class="mks"></div><div class="pn" title="Pan"><b></b></div><div class="fd"><div class="tr"><div class="fl"></div><div class="cap0"></div></div><div class="mt"><i></i></div></div><div class="db"></div><div class="bt"><button class="m" aria-label="Mute chop">M</button><button class="s" aria-label="Solo chop">S</button></div><div class="mlab" data-noi18n></div>';
    {const ks=el.querySelector('.mks');for(let j=0;j<4;j++){const w=document.createElement('div');w.className='mk';w.style.visibility='hidden';w.innerHTML='<span class="mk-k"><i></i></span><em>-</em><b>-</b>';ks.appendChild(w)}}
    el.querySelector('.nm').onclick=show;
    mxDrag(el.querySelector('.fd'),()=>toU(cst().lv),u=>{cst().lv=fromU(u);bus();apply()},'y',toU(1));
    mxDrag(el.querySelector('.pn'),()=>(cst().pan+1)/2,v=>{let p=v*2-1;if(Math.abs(p)<.04)p=0;cst().pan=+p.toFixed(3);bus();apply()},'x',.5);
    el.querySelector('.m').onclick=()=>{try{pushHist()}catch(e){log(e)}const c=cst();c.mu=c.mu?0:1;done()};
    el.querySelector('.s').onclick=()=>{try{pushHist()}catch(e){log(e)}soloTog(CS);try{applyAll()}catch(e){log(e)}try{if(typeof renderSel==='function')renderSel()}catch(e){log(e)}try{applyBuses()}catch(e){log(e)}done()};
    el._x={tr:el.querySelector('.tr'),pn:el.querySelector('.pn'),mt:el.querySelector('.mt i'),db:el.querySelector('.db'),m:el.querySelector('.m'),s:el.querySelector('.s'),nm:el.querySelector('.nm span'),dot:el.querySelector('.nm i'),lab:el.querySelector('.mlab'),key:'',pk:0};
    mxEl.insertBefore(el,before)}
  if(typeof buildMixer==='function'){const _b=buildMixer;buildMixer=function(){_b.apply(this,arguments);try{mk()}catch(e){log(e)}};try{mk()}catch(e){log(e)}}
  (function loop(){requestAnimationFrame(loop);if(typeof mxEl==='undefined'||!mxEl)return;const mc=mxEl.closest('.card');if(!mc||!mc.offsetParent)return;const el=mxEl.querySelector('.ms.chch'),sep=mxEl.querySelector('.ms-sep.ch-sep');if(!el||!el._x)return;
    let fx=0;try{fx=window.__rk?__rk.arrOf('b:ch').length:0}catch(e){}const showIt=active()||fx>0;el.style.display=showIt?'':'none';if(sep)sep.style.display=showIt?'':'none';if(!showIt)return;
    const c=cst(),x=el._x,so=soloOn(CS),on=isOn()&&(typeof busOn!=='function'||busOn('lp')),sm=smp(),nm=sm?String(sm.name).toLowerCase():'chop',key=c.lv+'|'+c.pan+'|'+so+'|'+on+'|'+c.mu+'|'+nm;
    if(key!==x.key){x.key=key;x.tr.style.setProperty('--fv',toU(c.lv).toFixed(4));x.db.textContent=toDb(c.lv);x.pn.style.setProperty('--pv',((c.pan+1)/2).toFixed(3));x.pn.title='Pan '+(Math.abs(c.pan)<.01?'C':(c.pan<0?'L':'R')+Math.round(Math.abs(c.pan)*100));
      x.m.classList.toggle('on',!!c.mu);x.s.classList.toggle('on',so);el.classList.toggle('muted',!on);x.nm.textContent=nm;x.lab.textContent=nm;el.title='Chop · '+nm}
    let q=0;const an=CB&&CB.ctx===ctx?CB.an:null;if(an){if(!x.buf||x.buf.length!==an.fftSize)x.buf=new Float32Array(an.fftSize);an.getFloatTimeDomainData(x.buf);for(let i=0;i<x.buf.length;i+=2){const a=Math.abs(x.buf[i]);if(a>q)q=a}}
    x.pk=Math.max(q,x.pk*.9);x.mt.style.setProperty('--lv',lvOf(x.pk).toFixed(3));x.mt.classList.toggle('hot',x.pk>.89);x.dot.classList.toggle('hit',lit())})();

  /* after undo, a loaded project, a new idea: the channel follows the state again */
  {const _ra=renderAll;renderAll=function(){const r=_ra.apply(this,arguments);try{const c=cst();if(SEL>=c.cuts.length)SEL=0;if(EDIT>=c.len)EDIT=-1;if(CB)apply();else if(active()&&typeof ctx!=='undefined'&&ctx){bus()}}catch(e){log(e)}return r}}
  {const _aa=applyAll;applyAll=function(){const r=_aa.apply(this,arguments);try{if(active())bus();apply()}catch(e){log(e)}return r}}
  window.__chp={cst,load,layout,empty,hit,voice,bus,apply,isOn,active,io:()=>{const b=bus();return b?[b.rk,b.post]:null},an:()=>CB&&CB.ctx===ctx?CB.an:null,SOLO:CS,
    /* a new idea (256zn): the module starts empty unless it is locked; its rack too */
    clean:()=>{const c=cst();if(c.lock)return false;empty();try{const F=S.tfx&&S.tfx['@ch'];if(F&&Array.isArray(F.rack)&&F.rack.length){F.rack.length=0;if(window.__rk)__rk.changed(null,true,'b:ch')}}catch(e){log(e)}if(Array.isArray(S.solos))S.solos[CS]=0;try{apply()}catch(e){log(e)}return true},
    paint:()=>paint(true)};
  paint(true)})();
