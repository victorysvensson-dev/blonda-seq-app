/* ================= (v536) PERFORM – an XY pad, Roll, Evolve, ANIMATE and four macros on every fx chain (modular step 3) =================
   Victory: "mer modular och mer fx driven" (Exo Audio Strukt: the XY pad that morphs the whole chain, Roll / Evolve; Phase Fiasco
   KAZU: ANIMATE – one press and the whole rack moves; Annulus: four macros across the chain).
   Every rack (master, a channel, loops, Orbit, chop) gets a PERFORM card first in its chain (213 cardsInto, so the fx window and the
   synth screen show the same):
   - XY: the middle is the chain as its knobs are; each corner is a variation (DRY, BRIGHT, DARK, BUSY). Dragging morphs every knob
     the corners hold, by distance (256zzh xyW: 0 in the middle, 1 on a corner, two corners shared on an edge). Double-click = middle.
     A corner's name can be tapped to lock it (Roll leaves it). Saved in S.xy[tg] = {x, y, c: four {'<fx id>.<knob>': 0..1},
     rg: {'<fx id>.<knob>': [lo, hi, log, int]}, lk: four 0 / 1}; the morph is added on top of the knobs (as the links are), so
     the saved knob values never change and turning a knob edits the middle.
   - ROLL: new corners from the chain as it is now – each corner a themed random variation of every knob (dry: less wet; bright /
     dark: tone, cutoff, damping …; busy: rate, depth, feedback, drive, voices …). Locked corners stay.
   - EVOLVE: one change to the chain itself per press – an effect swapped for another of its kind, one added, one taken away, two
     swapped round, a curve / mode changed, or an effect put into one of a Split's lanes. Undo takes it back.
   - ANIMATE: links of the lfo kind (256zzh) on two to four knobs across the chain, in time (half a bar to four bars), with spread
     phases – the chain moves by itself. Press again: they go.
   - MACROS: four knobs (tone, space, drive, motion); MAP links each to the knobs of that kind in the chain (links of the macro kind,
     S.mac[tg] holds the four values). Turning a macro moves all of its knobs at once.
   Native: S.xy, S.mac and the links go with the project; while the pad or a macro moves, the engine gets the value at once
   (234c knob 'xy.<tg>.x|y', 'mc.<tg>.<i>'; Seq3::motSet) and does the morph per block (Seq3::linksBlock: XY first, then links).
   Thought through: undo (pushHist before every change), project loads (PKEYS 'xy', 'mac'), an effect removed (its corner entries
   and links are skipped everywhere), the Split's lanes (not morphed yet – their knobs live inside the Split). ================= */
(()=>{const log=e=>{globalThis.__el&&globalThis.__el(e)},cl=(v,a,b)=>Math.max(a,Math.min(b,v)),R=Math.random,uid=()=>Math.random().toString(36).slice(2,9);
  const rk=()=>window.__rk,LK=()=>window.__links;
  const XY=tg=>{if(!S.xy||typeof S.xy!=='object')S.xy={};let X=S.xy[tg];if(!X||typeof X!=='object')X=S.xy[tg]={x:0,y:0,c:[{},{},{},{}],rg:{},lk:[0,0,0,0]};if(!Array.isArray(X.c))X.c=[{},{},{},{}];if(!X.rg)X.rg={};if(!Array.isArray(X.lk))X.lk=[0,0,0,0];return X};
  const MAC=tg=>{if(!S.mac||typeof S.mac!=='object')S.mac={};let m=S.mac[tg];if(!Array.isArray(m))m=S.mac[tg]=[0,0,0,0];return m};
  const CN=['dry','bright','dark','busy'],MN=['tone','space','drive','motion'];
  const nat=(k,v)=>{try{window.NATIVE&&NATIVE.knob&&NATIVE.knob(k,v)}catch(e){log(e)}};
  const toN=(q,v)=>q.log?Math.log(Math.max(1e-9,v)/q.min)/Math.log(q.max/q.min):(v-q.min)/(q.max-q.min);
  /* the knobs a corner may hold: the continuous ones (a choice or a whole number stays as it is) */
  const kOf=e=>{const d=rk().DEFS[e.t];return d?d.ps.filter(q=>!q.opts&&!q.int&&!(q.hideIf&&q.hideIf(e.p))):[]};
  const isA=(q,re)=>re.test(q.k)||re.test(String(q.l||''));
  /* ---- ROLL ---- */
  const BRIGHT=/^(tone|freq|cutoff|center|hf|high|air|shimmer|lf|f2|f3)$/,DAMP=/^(damp|lowcut)$/,BUSY=/^(rate|depth|feedback|drive|detune|density|voices|decay|spread|wobble|drift|punch|crunch|up|down|reso|width)$/;
  function roll(tg){const A=rk().arrOf(tg);if(!A.length)return;const X=XY(tg);try{pushHist()}catch(e){log(e)}
    const keep=new Set(A.map(e=>e.id));for(const k of Object.keys(X.rg))if(!keep.has(k.slice(0,k.indexOf('.'))))delete X.rg[k];
    for(let c=0;c<4;c++){if(X.lk[c])continue;const C={};
      A.forEach(e=>{if(!e.on)return;kOf(e).forEach(q=>{const u0=cl(toN(q,e.p[q.k]),0,1),j=(R()*2-1);let u=u0+j*.06;
        if(c===0){if(q.k==='mix')u=u0*(.25+R()*.2)}
        else if(c===1){if(BRIGHT.test(q.k))u=u0+.22+R()*.2;else if(DAMP.test(q.k))u=u0-.25-R()*.15}
        else if(c===2){if(BRIGHT.test(q.k))u=u0-.28-R()*.2;else if(DAMP.test(q.k))u=u0+.25+R()*.15}
        else{if(BUSY.test(q.k))u=u0+.22+R()*.25;else if(q.k==='mix')u=u0+.12+R()*.12}
        const key=e.id+'.'+q.k;C[key]=+cl(u,0,1).toFixed(4);X.rg[key]=[q.min,q.max,q.log?1:0,q.int?1:0]})});X.c[c]=C}
    save();try{toast('roll · new corners'+(X.lk.some(Boolean)?' · locked ones kept':''))}catch(_){}}
  /* ---- EVOLVE ---- */
  const ADD=['unison','formant','fold','chorus','phaser','plate','pingpong','autofilter','grain','harmony','tapeecho','lofi'];
  function evolve(tg){const r=rk(),A=r.arrOf(tg),D=r.DEFS,ok=t=>D[t]&&!D[t].nat&&D[t].cat!=='mst';try{pushHist()}catch(e){log(e)}
    const defP=t=>{const o={};D[t].ps.forEach(q=>o[q.k]=q.def);return o},mk=t=>({id:uid(),t,on:1,p:defP(t)});
    const moves=[];
    const free=A.map((e,j)=>j).filter(j=>!(D[A[j].t]&&D[A[j].t].split));   /* a Split is the chain's frame: evolve never swaps it out or takes it away (its lanes evolve instead) */
    if(free.length)moves.push(['swap',3]);if(A.length<r.MAX)moves.push(['add',A.length<2?5:2]);if(A.length>2&&free.length)moves.push(['drop',1]);if(A.length>1)moves.push(['order',1]);
    if(A.some(e=>D[e.t]&&D[e.t].ps.some(q=>q.opts&&q.k!=='sync'&&!D[e.t].split)))moves.push(['mode',2]);if(A.some(e=>D[e.t]&&D[e.t].split))moves.push(['lane',3]);
    let tot=moves.reduce((a,m)=>a+m[1],0),pick=R()*tot,mv='add';for(const [m,w] of moves){if((pick-=w)<0){mv=m;break}}
    let msg='';
    if(mv==='swap'){const j=free[Math.floor(R()*free.length)],e=A[j],c=D[e.t]&&D[e.t].cat,alt=r.ORDER.filter(t=>t!==e.t&&ok(t)&&D[t].cat===c&&!D[t].split);const t=alt.length?alt[Math.floor(R()*alt.length)]:ADD[Math.floor(R()*ADD.length)];A[j]=mk(t);msg=D[e.t].n+' → '+D[t].n}
    else if(mv==='add'){const t=ADD.filter(t=>!A.some(e=>e.t===t));const x=t.length?t[Math.floor(R()*t.length)]:ADD[0];A.splice(Math.floor(R()*(A.length+1)),0,mk(x));msg='+ '+D[x].n}
    else if(mv==='drop'){const j=free[Math.floor(R()*free.length)];msg='− '+D[A[j].t].n;A.splice(j,1)}
    else if(mv==='order'){const j=Math.floor(R()*(A.length-1));[A[j],A[j+1]]=[A[j+1],A[j]];msg=D[A[j+1].t].n+' ⇄ '+D[A[j].t].n}
    else if(mv==='mode'){const es=A.filter(e=>D[e.t]&&!D[e.t].split&&D[e.t].ps.some(q=>q.opts&&q.k!=='sync'));const e=es[Math.floor(R()*es.length)],q=D[e.t].ps.find(q=>q.opts&&q.k!=='sync');let v=Math.round(e.p[q.k]),n=q.opts.length;v=(v+1+Math.floor(R()*(n-1)))%n;e.p[q.k]=v;msg=D[e.t].n+' · '+q.l+' '+q.opts[v]}
    else if(mv==='lane'){const sp=A.filter(e=>D[e.t].split),e=sp[Math.floor(R()*sp.length)];if(!Array.isArray(e.lanes))e.lanes=[[],[],[]];const md=Math.round(e.p.mode||0),nl=md===1||md===2?2:3,j=Math.floor(R()*nl),L=e.lanes[j]||(e.lanes[j]=[]);
      const cand=ADD.filter(t=>r.LANE_OK&&r.LANE_OK(t)),t=cand[Math.floor(R()*cand.length)];if(L.length>=4||(L.length&&R()<.4)){const k=Math.floor(R()*L.length);msg='lane '+(j+1)+' · '+D[L[k].t].n+' → '+D[t].n;L[k]=mk(t)}else{L.push(mk(t));msg='lane '+(j+1)+' + '+D[t].n}}
    r.changed(null,true,tg);try{toast('evolve · '+msg)}catch(_){}}
  /* ---- ANIMATE ---- */
  const MOVE=/^(freq|tone|cutoff|center|mix|vowel|depth|drive|detune|width|shift|reso|bias|feedback|f1|f2|l0|l1|l2|size|spread)$/;
  const animOn=tg=>LK()&&LK().list().some(r=>r&&r.an===tg);
  function animate(tg){const L=LK();if(!L)return;try{pushHist()}catch(e){log(e)}const list=L.list();
    if(animOn(tg)){for(let i=list.length-1;i>=0;i--)if(list[i]&&list[i].an===tg)list.splice(i,1);save();L.paint();try{toast('animate · off')}catch(_){}return}
    const A=rk().arrOf(tg).filter(e=>e.on),cand=[];A.forEach(e=>kOf(e).forEach(q=>{if(MOVE.test(q.k))cand.push({e,q})}));
    if(!cand.length){try{toast('animate · nothing here moves yet · add an effect')}catch(_){}return}
    for(let i=cand.length-1;i>0;i--){const j=Math.floor(R()*(i+1));[cand[i],cand[j]]=[cand[j],cand[i]]}
    const n=Math.min(cand.length,2+Math.floor(R()*3)),base=[2,4,8,16][Math.floor(R()*4)];
    for(let k=0;k<n&&list.length<32;k++){const {e,q}=cand[k],bt=k===0?base:[2,4,8,16][Math.floor(R()*4)],sh=R()<.2?4:R()<.3?1:0,amt=+((R()<.5?-1:1)*(.08+R()*.2)).toFixed(3);
      const row={id:uid(),src:'',how:'lfo',bt,sh,ph:+(k/n).toFixed(3),tg,fx:e.id,k:q.k,amt,a:.005,r:.2,an:tg};L.stamp(row);list.push(row)}
    save();L.paint();try{toast('animate · '+n+' knobs move')}catch(_){}}
  /* ---- MACROS ---- */
  const MRE=[/^(tone|freq|cutoff|center|hf|vowel|f2)$/,/^(mix|decay|size|feedback|predelay)$/,/^(drive|amount|punch|crunch|bits|bias)$/,/^(rate|depth|detune|width|density|spread|drift)$/];
  function mapMac(tg){const L=LK();if(!L)return;try{pushHist()}catch(e){log(e)}const list=L.list();for(let i=list.length-1;i>=0;i--)if(list[i]&&list[i].mk===tg)list.splice(i,1);
    const A=rk().arrOf(tg).filter(e=>e.on),D=rk().DEFS;let n=0;
    MRE.forEach((re,mi)=>{A.forEach(e=>kOf(e).forEach(q=>{if(!re.test(q.k)||list.length>=32)return;if(mi===1&&q.k==='mix'&&!/verb|dly/.test(D[e.t].cat))return;
      const row={id:uid(),src:'',how:'mac',mt:tg,mi,tg,fx:e.id,k:q.k,amt:q.k==='bits'?-.5:.5,a:.005,r:.2,mk:tg};L.stamp(row);list.push(row);n++}))});
    save();L.paint();try{toast('macros · '+n+' knobs mapped')}catch(_){}}
  /* ---- the PERFORM card ---- */
  function card(tg,after){const el=document.createElement('div');el.className='rk-card pf-card';el.style.setProperty('--cc','#E9C54A');
    el.innerHTML=`<div class="rk-ch"><span class="rk-n"><b>Perform</b></span><small class="rk-cg">xy · macros</small></div>
      <div class="pf-row"><div class="pf-xy"><canvas></canvas>${CN.map((n,c)=>`<button class="pf-c pf-c${c}" data-c="${c}" title="Tap to lock this corner (Roll keeps it)">${n}</button>`).join('')}</div>
      <div class="pf-btns"><button data-a="roll" title="New corners for the pad">roll</button><button data-a="evolve" title="One change to the chain itself">evolve</button><button data-a="anim" title="The chain moves by itself, in time">animate</button><button data-a="map" title="Link the four macros to the chain's knobs">map</button></div></div>
      <div class="pf-mac knobs"></div>`;
    const X=XY(tg),cv=el.querySelector('canvas'),xy=el.querySelector('.pf-xy');
    const draw=()=>{const W=xy.clientWidth||150,H=xy.clientHeight||150,d=Math.min(2,devicePixelRatio||1);if(cv.width!==W*d){cv.width=W*d;cv.height=H*d}const c=cv.getContext('2d');c.setTransform(d,0,0,d,0,0);c.clearRect(0,0,W,H);
      const has=X.c.some(o=>o&&Object.keys(o).length),px=(X.x+1)/2*W,py=(1-X.y)/2*H;
      for(let i=0;i<=10;i++)for(let j=0;j<=10;j++){const x=W*i/10,y=H*j/10,dd=Math.hypot(x-px,y-py),a=has?.12+.5*Math.max(0,1-dd/(W*.35)):.1;c.fillStyle=`rgba(236,232,220,${a.toFixed(3)})`;c.beginPath();c.arc(x,y,1.3,0,6.2832);c.fill()}
      c.strokeStyle='rgba(233,197,74,.35)';c.lineWidth=1;c.beginPath();c.moveTo(px,0);c.lineTo(px,H);c.moveTo(0,py);c.lineTo(W,py);c.stroke();
      c.fillStyle=has?'#E9C54A':'rgba(236,232,220,.4)';c.beginPath();c.arc(px,py,7,0,6.2832);c.fill();c.fillStyle='#17181A';c.beginPath();c.arc(px,py,2.2,0,6.2832);c.fill();
      el.querySelectorAll('.pf-c').forEach(b=>b.classList.toggle('lk',!!X.lk[+b.dataset.c]))};
    let dn=false,id=null,tSave=0,lastTap=0;
    const put=ev=>{const r=xy.getBoundingClientRect();X.x=+cl((ev.clientX-r.left)/r.width*2-1,-1,1).toFixed(3);X.y=+cl(1-(ev.clientY-r.top)/r.height*2,-1,1).toFixed(3);nat('xy.'+tg+'.x',X.x);nat('xy.'+tg+'.y',X.y);draw()};
    cv.addEventListener('pointerdown',ev=>{ev.preventDefault();const n=performance.now();if(n-lastTap<280){X.x=0;X.y=0;nat('xy.'+tg+'.x',0);nat('xy.'+tg+'.y',0);draw();save();lastTap=0;return}lastTap=n;
      if(!X.c.some(o=>o&&Object.keys(o).length))roll(tg);try{initAudio()}catch(e){log(e)}dn=true;id=ev.pointerId;try{cv.setPointerCapture(id)}catch(_){}put(ev)});
    cv.addEventListener('pointermove',ev=>{if(dn&&ev.pointerId===id)put(ev)});
    const up=()=>{if(!dn)return;dn=false;clearTimeout(tSave);tSave=setTimeout(()=>save(),150)};cv.addEventListener('pointerup',up);cv.addEventListener('pointercancel',up);
    el.querySelectorAll('.pf-c').forEach(b=>b.onclick=()=>{const c=+b.dataset.c;X.lk[c]=X.lk[c]?0:1;save();draw()});
    el.querySelector('.pf-btns').onclick=ev=>{const b=ev.target.closest('button[data-a]');if(!b)return;try{initAudio()}catch(e){log(e)}const a=b.dataset.a;
      if(a==='roll'){roll(tg);draw()}else if(a==='evolve'){evolve(tg);after(true)}else if(a==='anim'){animate(tg);b.classList.toggle('on',animOn(tg))}else if(a==='map'){mapMac(tg)}};
    el.querySelector('[data-a="anim"]').classList.toggle('on',animOn(tg));
    const mb=el.querySelector('.pf-mac'),M=MAC(tg);MN.forEach((n,i)=>{const k=window.__dknob&&__dknob(mb,{label:n,min:0,max:1,def:0,get:()=>M[i],set:v=>{M[i]=+v.toFixed(3);nat('mc.'+tg+'.'+i,M[i]);clearTimeout(mb._t);mb._t=setTimeout(()=>save(),300)},fmt:v=>Math.round(v*100)+'%'});if(k)k.classList.add('rk-kn')});
    requestAnimationFrame(draw);el._draw=draw;return el}
  window.__perf={card,roll,evolve,animate,mapMac,XY,MAC};
  const st=document.createElement('style');st.textContent=`
.rk-card.pf-card{min-width:300px;max-width:380px}
.pf-row{display:flex;gap:10px;align-items:stretch}
.pf-xy{position:relative;width:150px;height:150px;flex:0 0 150px;border-radius:var(--dk-r2,8px);box-shadow:inset 0 0 0 1px rgba(255,255,255,.12);background:rgba(0,0,0,.18)}
.pf-xy canvas{position:absolute;inset:0;width:100%;height:100%;touch-action:none;cursor:crosshair}
.pf-c{position:absolute;font:600 8px var(--f-mono);letter-spacing:.12em;text-transform:uppercase;padding:2px 4px;border:0;background:transparent;color:inherit;opacity:.55;cursor:pointer}
.pf-c:hover{opacity:1}.pf-c.lk{opacity:1;color:#E9C54A}.pf-c.lk::after{content:' •'}
.pf-c0{left:2px;top:2px}.pf-c1{right:2px;top:2px}.pf-c2{left:2px;bottom:2px}.pf-c3{right:2px;bottom:2px}
.pf-btns{display:flex;flex-direction:column;gap:6px;flex:1}
.pf-btns button{font:600 10px var(--f-mono);letter-spacing:.1em;text-transform:uppercase;padding:7px 8px;border:0;border-radius:var(--dk-r2,5px);background:rgba(255,255,255,.04);box-shadow:inset 0 0 0 1px rgba(255,255,255,.14);color:inherit;cursor:pointer;text-align:left}
.pf-btns button:hover{box-shadow:inset 0 0 0 1px #E9C54A}.pf-btns button.on{background:#E9C54A;color:#17181A;box-shadow:none}
.pf-mac{display:grid!important;grid-template-columns:repeat(4,minmax(52px,1fr));gap:6px}
.pq-ov.dots .pf-btns button.on{background:#ECEAE3}`;document.head.appendChild(st);
})();
