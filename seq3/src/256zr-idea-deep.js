/* ================= (v483) IDEA: TWO WAYS TO FIND SOUNDS – fast and deep =================
   The idea screen gets a switch: "fast" (as before: the idea and its sounds come at once, mostly the Starter's own sounds
   from the style's short lists) and "deep". Deep makes the same idea first – you hear it at once – and then goes looking:
   - every free layer (chords, top, sub, air) gets a wide choice: the Starter's own sounds of every family, and every preset
     the big synths have for that role (Bris, Moog, SH-101, Stråk);
   - each candidate is played by the idea's own part for two bars, off screen (an OfflineAudioContext at 24 kHz), and
     measured: where its weight sits (five bands, centre of weight), how much of it is in the harsh range (2.5–7 kHz) and
     how loud it is;
   - the layers are then chosen together: each one must fit its role in the style's family (a sub is low, chords are not
     heavy in the lows, a top line is not shrill), the top line and the chords must sit apart from each other, a sound you liked (256zj) counts
     for more, one from the last three ideas for less – and a little chance so two searches differ;
   - a chosen sound that measured far softer or louder than its kind gets its level moved towards it (at most +30 % / −20 %),
     and one too weak to carry its layer is passed over.
   While it looks a ring spins round the idea button and the small text says how far it is. A new idea, undo, a memory or
   closing the screen stops the search. What a sound measured is remembered (this device, localStorage
   'blonda.deep.v1'), so later searches are quicker and reach further.
   Connections (checked before building):
   - it only sets what an idea already sets: P.ls[layer].snd / ch / lv / oct, S.inst of the layer's track and the engine's
     preset (engLoad) – so saved projects, undo (the idea's own step: the search ends inside it), likes and the native
     engine need nothing new. A locked or muted synth track keeps its sound; an engine plays at most one layer.
   - the measuring borrows the engines for a moment: the engine's values are put back at once, and nothing is played or
     shown. It is skipped for Grime (its presets redraw its card) and for Wave.
   - "new sounds" searches too in deep; "new chords" and "new groove" are as before. The switch is kept on this device
     ('blonda.duo.deep'), not in the project. ================= */
(()=>{const act=window.__duoActs,B=window.__duoBig;if(!act||typeof act.idea!=='function'||!B)return;
  const {BIG,BIG_LV,ROLE_TRK,octOf,engLoad,engRefresh}=B,log=e=>{globalThis.__el&&globalThis.__el(e)},R=Math.random,cl=(v,a,b)=>Math.max(a,Math.min(b,v));
  const LS='blonda.duo.deep',CK='blonda.deep.v1',SR=24000,BARS=2,LAYERS=['sub','ack','klo','luft'];
  let deep=false;try{deep=localStorage.getItem(LS)==='1'}catch(e){}
  /* ---- what a sound measured: remembered per layer ---- */
  let MEM={};try{MEM=JSON.parse(localStorage.getItem(CK)||'{}')||{}}catch(e){MEM={}}
  let memT=0;const memSave=()=>{clearTimeout(memT);memT=setTimeout(()=>{try{const k=Object.keys(MEM);if(k.length>600)k.slice(0,k.length-600).forEach(x=>delete MEM[x]);localStorage.setItem(CK,JSON.stringify(MEM))}catch(e){}},800)};
  /* ---- measuring: a small FFT ---- */
  const NF=1024,HOP=512,WIN=new Float32Array(NF);for(let i=0;i<NF;i++)WIN[i]=.5-.5*Math.cos(2*Math.PI*i/NF);
  const COS=new Float32Array(NF/2),SIN=new Float32Array(NF/2);for(let i=0;i<NF/2;i++){COS[i]=Math.cos(2*Math.PI*i/NF);SIN[i]=Math.sin(2*Math.PI*i/NF)}
  const REV=new Uint16Array(NF);{const bits=Math.log2(NF);for(let i=0;i<NF;i++){let r=0;for(let b=0;b<bits;b++)r|=((i>>b)&1)<<(bits-1-b);REV[i]=r}}
  const re=new Float32Array(NF),im=new Float32Array(NF);
  function fft(){for(let i=0;i<NF;i++){const j=REV[i];if(j>i){const t=re[i];re[i]=re[j];re[j]=t}}im.fill(0);
    for(let sz=2;sz<=NF;sz<<=1){const h=sz>>1,st=NF/sz;for(let i=0;i<NF;i+=sz)for(let k=0;k<h;k++){const c=COS[k*st],s=SIN[k*st],a=i+k,b=a+h,tr=re[b]*c+im[b]*s,ti=im[b]*c-re[b]*s;re[b]=re[a]-tr;im[b]=im[a]-ti;re[a]+=tr;im[a]+=ti}}}
  const EDGE=[160,500,2000,6000];
  function measure(L,Rr){const n=L.length,m=new Float32Array(n);let sq=0,pk=0;for(let i=0;i<n;i++){const v=(L[i]+Rr[i])*.5;m[i]=v;sq+=v*v;const a=Math.abs(v);if(a>pk)pk=a}
    const rms=Math.sqrt(sq/Math.max(1,n));if(!(rms>1e-5)||!isFinite(rms))return null;
    const bands=[0,0,0,0,0],hz=SR/NF;let cw=0,ct=0,harsh=0,tot=0;
    for(let o=0;o+NF<=n;o+=HOP){for(let i=0;i<NF;i++)re[i]=m[o+i]*WIN[i];fft();
      for(let k=1;k<NF/2;k++){const p=re[k]*re[k]+im[k]*im[k],f=k*hz;tot+=p;cw+=p*Math.log2(f);ct+=p;if(f>=2500&&f<7000)harsh+=p;bands[f<EDGE[0]?0:f<EDGE[1]?1:f<EDGE[2]?2:f<EDGE[3]?3:4]+=p}}
    if(!(tot>0))return null;
    /* how long it sustains: the middle loudness of 20 ms slices against the loudest */
    const sl=Math.round(SR*.02),env=[];for(let o=0;o+sl<=n;o+=sl){let q=0;for(let i=0;i<sl;i++)q+=m[o+i]*m[o+i];env.push(Math.sqrt(q/sl))}
    const srt=env.slice().sort((a,b)=>a-b),mx=srt[srt.length-1]||1e-9;
    return {r:+rms.toFixed(5),c:Math.round(Math.pow(2,cw/ct)),b:bands.map(x=>+(x/tot).toFixed(4)),h:+(harsh/tot).toFixed(4),s:+((srt[srt.length>>1]||0)/mx).toFixed(3),p:+pk.toFixed(4)}}
  /* a context that is used once must end everything it started. A source still playing when the render ends (the Starter's
     three slow oscillators, a voice whose release is longer than the two bars) makes the browser keep the whole context
     alive – 10 to 25 MB each, measured. So every source made in such a context is noted and stopped at the render's end. */
  function once(len){const OC=window.OfflineAudioContext||window.webkitOfflineAudioContext,oc=new OC(2,len,SR),src=[];
    ['createOscillator','createBufferSource','createConstantSource'].forEach(k=>{if(typeof oc[k]!=='function')return;const f=oc[k].bind(oc);oc[k]=function(){const n=f.apply(null,arguments),st=n.stop.bind(n);n.stop=function(t){n.__st=t==null?0:+t;return st.apply(null,arguments)};src.push(n);return n}});
    /* only those that would still play: a stop the voice set itself, in time, is left as it is (a later stop replaces an earlier one) */
    oc.__end=()=>{const t=Math.max(0,len/SR-.003);src.forEach(n=>{if(n.__st!=null&&n.__st<=t)return;try{n.stop(t)}catch(_){}});src.length=0};return oc}
  /* ---- the idea's own parts: what each layer plays in its first bars (the Starter's engine, run without sound) ---- */
  function parts(P){const oc=once(Math.round(SR*.05)),sd=60/S.bpm/4,Q=JSON.parse(JSON.stringify(P));
    LAYERS.forEach(l=>{if(Q.ls[l]){Q.ls[l].snd='e:bris';Q.ls[l].oct=0;Q.ls[l].lv=.75}});Q.on=1;
    const E=stxEngine(oc,oc.destination),ev={sub:[],ack:[],klo:[],luft:[]};E.trk=(lay,t,ns,vel,dur)=>{if(ev[lay])ev[lay].push([t,ns.slice(),vel,dur])};
    E.apply(Q);const plan=stxPlan(Q);let G=0;const all={sub:[],ack:[],klo:[],luft:[]};E.trk=(lay,t,ns,vel,dur)=>{if(all[lay])all[lay].push([G,t,ns.slice(),vel,dur])};
    for(G=0;G<64;G++)E.tick(.05+G*sd,G,sd,plan);oc.__end();oc.startRendering().catch(log);
    /* a layer may rest in the first bars (the form): take the two bars where it plays most */
    LAYERS.forEach(l=>{let best=0,bn=-1;[0,16,32].forEach(w=>{const n=all[l].filter(x=>x[0]>=w&&x[0]<w+BARS*16).length;if(n>bn){bn=n;best=w}});
      ev[l]=all[l].filter(x=>x[0]>=best&&x[0]<best+BARS*16).map(x=>[x[1]-best*sd,x[2],x[3],x[4]]);ev[l].w=best});return ev}
  /* one of the Starter's own sounds, alone, with the idea's own part */
  async function ownRender(P,l,snd,w){w=w|0;const sd=60/S.bpm/4,len=Math.ceil((BARS*16*sd+.6)*SR),oc=once(len),Q=JSON.parse(JSON.stringify(P));
    LAYERS.forEach(x=>{Q.lay[x]=x===l?1:0});Q.lay.v=0;if(Q.smp)Q.smp.forEach(s=>{if(s)s.on=0});Q.on=1;Q.ls[l].snd=snd;delete Q.ls[l].ch;delete Q.ls[l].st;if(String(P.ls[l].snd||'').startsWith('e:'))Q.ls[l].oct=0;Q.ls[l].lv=.75;Q.fx={};
    const E=stxEngine(oc,oc.destination);E.apply(Q);const plan=stxPlan(Q);for(let g=0;g<BARS*16;g++)E.tick(.05+g*sd,w+g,sd,plan);oc.__end();
    const b=await oc.startRendering();return measure(b.getChannelData(0),b.getChannelData(1))}
  /* a big synth's preset with the same part: the engine's values are borrowed and put back before anything else runs */
  const AID='__deep';
  async function engRender(ev,l,e,pn){const sd=60/S.bpm/4,len=Math.ceil((BARS*16*sd+.6)*SR),oc=once(len);
    const real=ctx,kE=JSON.stringify(S.eng[e]),kR=S.rsPre?JSON.stringify(S.rsPre):null,kC=S.clP?JSON.stringify(S.clP):null,hadI=Object.prototype.hasOwnProperty.call(S.inst,AID),kV=VOIC1,oct=l==='klo'?Math.min(0,octOf(e,l,pn)):octOf(e,l,pn);
    const p=Object.assign({},S.params[ROLE_TRK[l]]||{tone:.5,tune:0,decay:.5});let ok=true;
    try{if(pn)engLoad(e,pn);S.inst[AID]=e;ctx=oc;VOIC1=true;
      ev.forEach(([t,ns,vel,dur])=>ns.forEach(n=>melVoice(AID,t,Math.min(1,vel),p,oc.destination,n+12*oct,Math.max(.03,dur))))}
    catch(err){ok=false;log(err)}
    finally{ctx=real;VOIC1=kV;if(!hadI)delete S.inst[AID];S.eng[e]=JSON.parse(kE);if(kR)S.rsPre=JSON.parse(kR);else delete S.rsPre;if(kC)S.clP=JSON.parse(kC);else delete S.clP;try{delete VMS[AID]}catch(_){}}
    oc.__end();if(!ok){oc.startRendering().catch(log);return null}const b=await oc.startRendering();return measure(b.getChannelData(0),b.getChannelData(1))}
  /* ---- the choice ---- */
  const FAMS=['club','vibe','synth','any'],PALS=window.__ideaPal||null;if(!PALS)return;
  /* where a layer should sit per family: its centre of weight (Hz, weighted by power – so near the fundamentals) and the most
     of it that may be harsh. Set from measuring every candidate with 5 ideas' parts (v483): the style lists' own sounds
     sit inside, the outliers (a bass with its weight at 225 Hz, a lead with a quarter of its power at 2.5–7 kHz) outside. */
  const WANT={sub:{any:{c:[48,112],h:.02}},
    ack:{club:{c:[230,650],h:.03},vibe:{c:[230,720],h:.03},synth:{c:[230,700],h:.04},any:{c:[230,700],h:.03}},
    klo:{club:{c:[420,1500],h:.2},vibe:{c:[420,1200],h:.12},synth:{c:[420,1500],h:.25},any:{c:[420,1400],h:.18}},
    luft:{club:{c:[165,600],h:.05},vibe:{c:[165,760],h:.04},synth:{c:[165,650],h:.06},any:{c:[165,700],h:.05}}};
  const oct2=(c,[a,b])=>c<a?Math.log2(a/c):c>b?Math.log2(c/b):0;
  function fit(l,fam,m){const W=WANT[l][fam]||WANT[l].any;let s=1-Math.min(1,oct2(m.c,W.c)*1.4);
    s-=Math.max(0,m.h-W.h)*2.2;if(l==='sub')s-=Math.max(0,.7-m.b[0])*.8;return s}
  /* how loud a candidate is where it will play: an engine's preset is scaled by the engine's own layer level */
  const loud=c=>c.m.r*(c.e?(BIG_LV[c.e]||.7):1);
  /* the level of one of the Starter's own sounds on a layer that a big synth had (where an idea's mix puts them, about) */
  const OWN_LV={sub:.65,ack:.55,klo:.55,luft:.3};
  const keyOf=c=>c.e?'e:'+c.e+(c.pn?':'+c.pn:''):c.snd,likeKey=c=>c.e?('e:'+c.e)+(c.pn?' · '+c.pn:''):c.snd;
  const recent={sub:[],ack:[],klo:[],luft:[]};
  function taste(){const t={};try{const a=window.__likes?__likes.all():[];a.forEach(x=>Object.values(x.lay||{}).forEach(L=>{if(!L||!L.snd)return;const k=L.pre?L.snd+' · '+L.pre:L.snd;t[k]=(t[k]||0)+(x.v>0?1:-1)}))}catch(e){log(e)}return t}
  function pool(l,fam,used){const own=new Set(),pri=new Set();
    if(PALS){FAMS.forEach(f=>(PALS[f][l]||[]).forEach(s=>{own.add(s);if(f===fam)pri.add(s)}))}
    if(l==='klo'){own.delete('röst');own.delete('sinus')}
    const out=[...own].map(s=>({snd:s,pri:pri.has(s)}));
    const E=BIG[l]||{};Object.keys(E).forEach(e=>{if(e==='grime'||e==='acid'||used.has(e)||!Array.isArray(E[e]))return;
      const fl=PALS&&PALS[fam]&&PALS[fam].big&&PALS[fam].big[e]||[],fs=e==='strak'&&PALS&&PALS[fam]?PALS[fam].strak||[]:[];
      E[e].forEach(pn=>out.push({e,pn,pri:fl.includes(pn)||fs.includes(pn)}))});
    if(l==='luft'&&typeof STRAK_PRE!=='undefined'&&!used.has('strak'))STRAK_PRE.forEach(p=>{if(p[0]!=='Slow swell'&&p[0]!=='String stab'&&!out.some(c=>c.e==='strak'&&c.pn===p[0]))out.push({e:'strak',pn:p[0],pri:false})});
    for(let i=out.length-1;i>0;i--){const j=Math.floor(R()*(i+1));[out[i],out[j]]=[out[j],out[i]]}return out}
  const trkFree=l=>{const id=ROLE_TRK[l],i=TRACKS.findIndex(t=>t.id===id);return i>=0&&!(S.lock&&S.lock[id])&&!S.mute[i]};

  /* ---- the search ---- */
  let GEN=0,RUN=null;
  const ui={set(){},done(){}};
  async function search(kind){const my=++GEN,P=stx(),L=P&&P.ls;if(!L||!P.lay)return;const sig=()=>{const q=stx();return q?[q.root,q.mode,JSON.stringify(q.prog||q.ch||''),S.bpm].join('|'):''},sig0=sig();const fam=(window.__ideaFam?__ideaFam():'any'),T=taste(),t0=performance.now();
    const todo=LAYERS.filter(l=>P.lay[l]&&L[l]&&trkFree(l)&&String(L[l].snd||'')!=='e:wave'&&!String(L[l].snd||'').startsWith('t:'));if(!todo.length)return;
    RUN={my,kind};ui.set(0,'finding sounds');let ev;try{ev=parts(P)}catch(e){log(e);RUN=null;ui.done();return}
    /* engines held by layers the search leaves alone */
    const held=new Set(LAYERS.filter(l=>!todo.includes(l)&&P.lay[l]&&String(L[l]&&L[l].snd).startsWith('e:')).map(l=>L[l].snd.slice(2)));
    for(let i=todo.length-1;i>=0;i--)if(!ev[todo[i]]||!ev[todo[i]].length)todo.splice(i,1);if(!todo.length){RUN=null;ui.done();return}
    /* the big synths about as often as an idea uses them (a third of the layers), and always where the idea already chose one:
       with every preset in the choice they won most layers, and the idea lost the Starter's own character and its mix */
    const C={};let total=0;todo.forEach(l=>{const wasE=String(L[l].snd||'').startsWith('e:'),eng=wasE||R()<.3;C[l]=pool(l,fam,held).filter(c=>eng||!c.e);total+=C[l].length});
    /* measure. What is remembered comes at once; new ones are played one by one for about 7 s at most (at least two per
       layer), and a few remembered ones are played again with this idea's part and averaged in, so the memory stays true. */
    const BUDGET=7000;let n=0,fresh=0;const mix=(a,b)=>{const k=Math.min(6,a.n||1);return {r:+Math.exp((Math.log(a.r)*k+Math.log(b.r))/(k+1)).toFixed(5),c:Math.round(Math.exp((Math.log(a.c)*k+Math.log(b.c))/(k+1))),
      b:a.b.map((x,q)=>+((x*k+b.b[q])/(k+1)).toFixed(4)),h:+((a.h*k+b.h)/(k+1)).toFixed(4),s:b.s,p:b.p,n:k+1}};
    const play=async(l,c)=>{try{return c.e?await engRender(ev[l],l,c.e,c.pn):await ownRender(P,l,c.snd,ev[l].w)}catch(e){log(e);return null}};
    for(let round=0;round<40;round++){let any=false;
      for(const l of todo){const c=C[l][round];if(!c)continue;any=true;const k=l+'|'+keyOf(c),old=MEM[k]&&MEM[k].c?MEM[k]:null;
        if(old&&!(fresh<4&&(old.n||1)<3&&performance.now()-t0<BUDGET*.6))c.m=old;
        else if(performance.now()-t0<BUDGET||round<2){const m=await play(l,c);if(my!==GEN)return;if(old)fresh++;
          if(m){m.n=1;c.m=MEM[k]=old?mix(old,m):m;memSave()}else c.m=old}
        n++;ui.set(n/total,'finding sounds · '+n+' / '+total)}
      if(!any)break;if(round%2===1)await new Promise(r=>setTimeout(r,0));if(my!==GEN)return}
    if(my!==GEN||stx()!==P||sig()!==sig0||(window.__duo&&!__duo.open))return;
    /* choose: sub, chords, top, air – each against the ones already chosen */
    const used=new Set(held),got={},med=a=>{const s=a.slice().sort((x,y)=>x-y);return s.length?s[s.length>>1]:0};
    for(const l of todo){const cs=C[l].filter(c=>c.m&&!(c.e&&used.has(c.e)));if(!cs.length)continue;
      const mOwn=med(cs.filter(c=>!c.e).map(loud)),mEng=med(cs.filter(c=>c.e).map(loud)),mid=c=>(c.e?mEng:mOwn)||0;
      /* too weak to carry the layer (some presets measure 12 dB under their kind): out, when there are others */
      {const strong=cs.filter(c=>!(mid(c)>0&&loud(c)<mid(c)*.4));if(strong.length>=2){cs.length=0;strong.forEach(c=>cs.push(c))}}
      cs.forEach(c=>{let s=fit(l,fam,c.m)+(c.pri?.14:0)+cl(T[likeKey(c)]||0,-2,3)*.08+R()*.2;if(recent[l].includes(keyOf(c)))s-=.5;
        if(l==='klo'&&got.ack){s+=Math.min(.22,Math.abs(Math.log2(c.m.c/got.ack.m.c))*.22);if(!c.e&&c.snd===got.ack.snd)s-=1}
        if(l==='luft'&&got.ack){s+=Math.min(.1,Math.abs(Math.log2(c.m.c/got.ack.m.c))*.1);if(!c.e&&c.snd===got.ack.snd)s-=.6}
        if(l==='ack'&&got.sub)s-=Math.max(0,c.m.b[0]-.3)*.8;   /* chords heavy in the lows fight the sub */
        c.sc=s});
      cs.sort((a,b)=>b.sc-a.sc);const c=cs[0];got[l]=c;if(c.e)used.add(c.e);
      /* its level: evened against the middle of its kind (the Starter's own sounds, or that engine's presets) */
      /* only the outliers: under 60 % of its kind it is lifted (at most +30 %), over 190 % it is taken down (at most −20 %). In between the
         level is left alone – evening everything out made the subs thinner (measured against the fast ideas) */
      const n2=cs.filter(x=>!!x.e===!!c.e).length,m=mid(c),q=m>0&&n2>=3?m/loud(c):1;c.k=q>1.66?cl(q*.6,1,1.3):q<.53?cl(q*1.9,.8,1):1}
    /* set them, the way an idea sets its sounds (256k vary) */
    const names=[];
    for(const l of todo){const c=got[l];if(!c)continue;const Ly=L[l],was=String(Ly.snd||''),id=ROLE_TRK[l];
      if(c.e){Ly.snd='e:'+c.e;Ly.ch=id;S.inst[id]=c.e;Ly.lv=+cl((BIG_LV[c.e]||.7)*c.k,.1,1).toFixed(2);Ly.oct=l==='klo'?Math.min(0,octOf(c.e,l,c.pn)):octOf(c.e,l,c.pn);engLoad(c.e,c.pn)}
      else{Ly.snd=c.snd;delete Ly.ch;if(was.startsWith('e:')){Ly.oct=0;if(l==='klo'&&S.inst.lead!=='enkel'&&S.inst.lead!=='smp')S.inst.lead='enkel'}
        Ly.lv=+cl((was.startsWith('e:')||!(Ly.lv>0)?OWN_LV[l]:Ly.lv)*c.k,.15,.95).toFixed(2);if(Ly.st&&Ly.st.snd===c.snd)delete Ly.st}
      Ly.tw=Math.floor(R()*1e6);const r=recent[l];r.push(keyOf(c));if(r.length>3)r.shift();names.push(c.e?(c.pn||c.e):c.snd)}
    try{engRefresh()}catch(e){log(e)}
    try{if(window.__duoCommit)__duoCommit();else{save();if(STX.E)STX.E.apply(stx());renderAll()}}catch(e){log(e)}
    window.__deepLast={ms:Math.round(performance.now()-t0),n,total,fam,got:Object.fromEntries(Object.entries(got).map(([l,c])=>[l,{key:keyOf(c),m:c.m,sc:+c.sc.toFixed(3),k:+c.k.toFixed(2)}]))};
    if(names.length)toast('deep · '+names.join(' · '))}
  const stop=()=>{GEN++;if(RUN){RUN=null;ui.done()}};
  const go=kind=>{search(kind).catch(log).finally(()=>{if(RUN&&RUN.my===GEN||!RUN){RUN=null;ui.done()}})};
  /* an idea or new sounds in deep: the search starts when the idea is in place (after the click's own commit) */
  Object.keys(act).forEach(k=>{const f=act[k];if(typeof f!=='function')return;act[k]=function(){stop();const m=f.apply(this,arguments);if(deep&&(k==='idea'||k==='snd'))setTimeout(()=>go(k),30);return m}});

  /* ---- the switch and the ring ---- */
  const st=document.createElement('style');st.textContent=`
.duo .d-mode{display:inline-flex;gap:0;margin-left:8px;border-radius:99px;box-shadow:inset 0 0 0 1px rgba(255,255,255,.14);overflow:hidden;vertical-align:middle;flex:none}
.duo .d-mode button{all:unset;cursor:pointer;padding:0 10px;height:24px;line-height:24px;font:500 9px/24px var(--f-mono,monospace);letter-spacing:.12em;text-transform:uppercase;color:rgba(236,232,220,.5)}
body .duo.duo .d-mode.d-mode button.on.on{background:rgba(236,232,220,.9)!important;box-shadow:inset 0 0 0 99px rgba(236,232,220,.9)!important;color:#17181A!important}
.duo .d-big .idea{position:relative}
.duo .d-big button .d-ring{position:absolute;right:10px;top:50%;width:22px;height:22px;margin-top:-11px;border-radius:50%;box-sizing:border-box;border:2px solid rgba(23,24,26,.22);border-top-color:#17181A;display:none;pointer-events:none}
.duo .d-big button:not(.idea) .d-ring{border-color:rgba(236,232,220,.2);border-top-color:rgba(236,232,220,.9)}
.duo .d-big button{position:relative}
.duo .d-big button.d-deep .d-ring{display:block;animation:dDeepSpin .55s linear infinite}
@keyframes dDeepSpin{to{transform:rotate(360deg)}}
/* a narrow screen (a phone): the top row is full, so the switch gets a line of its own under it */
@media (max-width:520px){body .duo.duo .d-top{flex-wrap:wrap!important}body .duo.duo .d-mode{order:9;flex:0 0 auto;margin:6px 0 0 auto;width:max-content}body .duo.duo .d-top::after{content:"";order:8;flex:0 0 100%;height:0}}
@media (prefers-reduced-motion:reduce){.duo .d-big button.d-deep .d-ring{animation-duration:1.6s}}`;document.head.appendChild(st);
  function mount(){const el=document.querySelector('.duo');if(!el||el.querySelector('.d-mode'))return!!el;const pre=el.querySelector('.d-pre');if(!pre)return false;
    const w=document.createElement('div');w.className='d-mode';w.setAttribute('data-noi18n','');w.innerHTML='<button data-dm="0" title="Fast: the idea and its sounds at once">fast</button><button data-dm="1" title="Deep: the idea first, then a search through many more sounds, measured against the idea">deep</button>';
    pre.insertAdjacentElement('afterend',w);
    const paint=()=>w.querySelectorAll('button').forEach(b=>b.classList.toggle('on',(b.dataset.dm==='1')===deep));paint();
    w.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;deep=b.dataset.dm==='1';try{localStorage.setItem(LS,deep?'1':'0')}catch(_){}if(!deep)stop();paint();toast(deep?'deep · an idea goes looking for its sounds':'fast · ideas at once')});
    el.querySelectorAll('.d-big [data-a="idea"],.d-big [data-a="snd"]').forEach(b=>{if(!b.querySelector('.d-ring')){const r=document.createElement('i');r.className='d-ring';b.appendChild(r)}});
    /* undo, redo, a memory: the search stops */
    const bot=el.querySelector('.d-bot');if(bot)bot.addEventListener('pointerdown',e=>{if(e.target.closest('[data-u],[data-m]'))stop()},true);
    return true}
  let keepSm=null;
  ui.set=(f,txt)=>{const el=document.querySelector('.duo');if(!el||!RUN)return;const b=el.querySelector('.d-big [data-a="'+(RUN.kind==='snd'?'snd':'idea')+'"]');if(!b)return;b.classList.add('d-deep');
    const sm=b.querySelector('small');if(sm){if(!keepSm)keepSm={sm,t:sm.textContent};sm.textContent=txt}};
  ui.done=()=>{document.querySelectorAll('.duo .d-big button.d-deep').forEach(b=>b.classList.remove('d-deep'));if(keepSm){const cur=keepSm.sm.textContent;if(/^finding sounds/.test(cur))keepSm.sm.textContent=keepSm.t;keepSm=null}};
  if(!mount()){const mo=new MutationObserver(()=>{if(mount())mo.disconnect()});mo.observe(document.body,{childList:true,subtree:true})}
  window.__ideaDeep={get on(){return deep},set:v=>{deep=!!v;try{localStorage.setItem(LS,deep?'1':'0')}catch(_){}const w=document.querySelector('.duo .d-mode');if(w)w.querySelectorAll('button').forEach(b=>b.classList.toggle('on',(b.dataset.dm==='1')===deep))},
    search:k=>search(k||'idea'),stop,busy:()=>!!RUN,mem:()=>MEM,measure,parts:()=>parts(stx()),own:(l,s,w)=>ownRender(stx(),l,s,w|0),free:l=>trkFree(l),eng:(l,e,pn)=>engRender(parts(stx())[l],l,e,pn),eng2:engRender,pool};
})();
