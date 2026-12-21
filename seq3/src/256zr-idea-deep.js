/* ================= (v483, v484) IDEA: TWO WAYS TO FIND SOUNDS – fast and deep =================
   The idea screen has a switch: "fast" (as before: the idea and its sounds come at once, mostly the Starter's own sounds
   from the style's short lists) and "deep". Deep makes the same idea, holds it back, and goes looking – it plays when the
   sounds are found (v484; in v483 it played at once and the sounds changed under it):
   - every free layer (chords, top, sub, air) gets a wide choice: the Starter's own sounds of every family, and – for about
     a third of the layers, and always where the idea chose one – every preset the big synths have for that role (Bris,
     Moog, SH-101, Stråk);
   - each candidate is played by the idea's own part for two bars, off screen (an OfflineAudioContext at 24 kHz), and
     measured: where its weight sits (five bands, centre of weight), how much of it is in the harsh range (2.5–7 kHz) and
     how loud it is;
   - choosing (v484: together): each layer's five best on its own (fit to its role in the style's family, a liked sound
     (256zj) for more, one from the last three searches for less, a little chance), then every combination of them – the
     layers must sit apart (how much of their weight shares the same bands, how near their centres are) and the best whole
     wins. A preset too weak to carry its layer is left out; a clear outlier in level is moved towards its kind;
   - shaping (v484): where it helps, a chosen sound is played again and the change kept only if it measures better – a top
     line within half an octave of the chords an octave up; one of the Starter's own sounds outside its role's range with
     the layer's tone moved; and now and then a second sound under the chords, picked to fill what the first lacks.
   While it looks, the search is drawn on the idea's big rings (a canvas of its own on top, see visDraw), a ring spins on
   the button and the small text counts. A new idea, undo, a memory, closing the screen or switching to fast stops it.
   What a sound measured is remembered (this device, localStorage 'blonda.deep.v1'), so later searches are quicker.
   Connections (checked before building):
   - it only sets what an idea already sets: P.ls[layer].snd / ch / lv / oct / ton / st, S.inst of the layer's track and
     the engine's preset (engLoad) – so saved projects, undo (the idea's own step: the search ends inside it), likes and
     the native engine need nothing new. A locked or muted synth track keeps its sound; an engine plays at most one layer.
   - playing: while a search holds the idea back, play() does nothing (a note says why); the hold is always let go – when
     the search ends, fails or is stopped. Outside the idea screen an idea is never held.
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
  async function ownRender(P,l,snd,w,o){w=w|0;const sd=60/S.bpm/4,len=Math.ceil((BARS*16*sd+.6)*SR),oc=once(len),Q=JSON.parse(JSON.stringify(P));
    LAYERS.forEach(x=>{Q.lay[x]=x===l?1:0});Q.lay.v=0;if(Q.smp)Q.smp.forEach(s=>{if(s)s.on=0});Q.on=1;Q.ls[l].snd=snd;delete Q.ls[l].ch;delete Q.ls[l].st;if(String(P.ls[l].snd||'').startsWith('e:'))Q.ls[l].oct=0;Q.ls[l].lv=.75;Q.fx={};if(o){if(o.oct!=null)Q.ls[l].oct=o.oct;if(o.ton!=null)Q.ls[l].ton=o.ton}
    const E=stxEngine(oc,oc.destination);E.apply(Q);const plan=stxPlan(Q);for(let g=0;g<BARS*16;g++)E.tick(.05+g*sd,w+g,sd,plan);oc.__end();
    const b=await oc.startRendering();return measure(b.getChannelData(0),b.getChannelData(1))}
  /* a big synth's preset with the same part: the engine's values are borrowed and put back before anything else runs */
  const AID='__deep';
  async function engRender(ev,l,e,pn){const sd=60/S.bpm/4,len=Math.ceil((BARS*16*sd+.6)*SR),oc=once(len);
    const real=ctx,kE=JSON.stringify(S.eng[e]),kR=S.rsPre?JSON.stringify(S.rsPre):null,kC=S.clP?JSON.stringify(S.clP):null,hadI=Object.prototype.hasOwnProperty.call(S.inst,AID),kV=VOIC1,oct=l==='klo'?Math.min(0,octOf(e,l,pn)):octOf(e,l,pn);
    const p=Object.assign({},S.params[ROLE_TRK[l]]||{tone:.5,tune:0,decay:.5});let ok=true;
    /* (v526) in a sandbox (256zze): the borrowed engine is a copy, never a channel's own synth */
    const run=f=>window.__syn&&__syn.sandbox?__syn.sandbox(f):f();
    run(()=>{try{S.eng[e]=JSON.parse(kE);if(pn)engLoad(e,pn);S.inst[AID]=e;ctx=oc;VOIC1=true;
      ev.forEach(([t,ns,vel,dur])=>ns.forEach(n=>melVoice(AID,t,Math.min(1,vel),p,oc.destination,n+12*oct,Math.max(.03,dur))))}
    catch(err){ok=false;log(err)}
    finally{ctx=real;VOIC1=kV;if(!hadI)delete S.inst[AID];S.eng[e]=JSON.parse(kE);if(kR)S.rsPre=JSON.parse(kR);else delete S.rsPre;if(kC)S.clP=JSON.parse(kC);else delete S.clP;try{delete VMS[AID]}catch(_){}}});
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
  /* (v530) the taste: every liked / not liked idea counts for its sounds, and per layer too (a sound liked as top need not be good as chords); a rating of a deep idea (the thumbs) counts double */
  function taste(){const t={};try{const a=window.__likes?__likes.all():[];a.forEach(x=>{const w=(x.v>0?1:-1)*(x.deep?2:1);Object.entries(x.lay||{}).forEach(([l,L])=>{if(!L||!L.snd)return;const k=L.pre?L.snd+' · '+L.pre:L.snd;t[k]=(t[k]||0)+w;t[l+'|'+k]=(t[l+'|'+k]||0)+w})})}catch(e){log(e)}return t}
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
  let GEN=0,RUN=null,HOLD=false;
  const ui={set(){},done(){}},VIS={on:false};let APP=false;   /* (v493) APP: a deep idea started from the menu, outside the idea screen (see appRun) */
  /* (v484) in deep nothing plays until the sounds are found: the idea's own "play from the top" is held back, and let go when
     the search is done (or given up). Before, the idea played at once with its first sounds and they changed under it. */
  {const _play=play;play=function(){if(HOLD){try{toast('deep · finding the sounds first')}catch(_){}return}return _play.apply(this,arguments)};
   var playNow=()=>{HOLD=false;try{if(!playing)_play()}catch(e){log(e)}}}
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  async function search(kind){const my=++GEN,P=stx(),L=P&&P.ls;if(!L||!P.lay)return;const sig=()=>{const q=stx();return q?[q.root,q.mode,JSON.stringify(q.prog||q.ch||''),S.bpm].join('|'):''},sig0=sig();const fam=(window.__ideaFam?__ideaFam():'any'),T=taste(),t0=performance.now();
    const todo=LAYERS.filter(l=>P.lay[l]&&L[l]&&trkFree(l)&&String(L[l].snd||'')!=='e:wave'&&!String(L[l].snd||'').startsWith('t:'));if(!todo.length)return;
    RUN={my,kind};ui.set(0,'finding sounds');let ev;try{ev=parts(P)}catch(e){log(e);return}
    /* engines held by layers the search leaves alone */
    const held=new Set(LAYERS.filter(l=>!todo.includes(l)&&P.lay[l]&&String(L[l]&&L[l].snd).startsWith('e:')).map(l=>L[l].snd.slice(2)));
    for(let i=todo.length-1;i>=0;i--)if(!ev[todo[i]]||!ev[todo[i]].length)todo.splice(i,1);if(!todo.length)return;
    /* the big synths about as often as an idea uses them (a third of the layers), and always where the idea already chose one:
       with every preset in the choice they won most layers, and the idea lost the Starter's own character and its mix */
    const C={};let total=0;todo.forEach(l=>{const wasE=String(L[l].snd||'').startsWith('e:'),eng=wasE||R()<.5;   /* (v527) deeper: the big synths in half the layers */C[l]=pool(l,fam,held).filter(c=>eng||!c.e);total+=C[l].length});
    Object.assign(VIS,{on:true,t0:performance.now(),todo:todo.slice(),cur:null,dots:{},pick:{},n:0,total,stage:'finding sounds',end:0});todo.forEach(l=>VIS.dots[l]=[]);visStart();
    /* measure. What is remembered comes at once; new ones are played one by one for about 8 s at most (at least two per
       layer), and a few remembered ones are played again with this idea's part and averaged in, so the memory stays true. */
    const BUDGET=20000;let n=0,fresh=0;   /* (v527) deeper: about 20 s of new sounds played (was 8) */const mix=(a,b)=>{const k=Math.min(6,a.n||1);return {r:+Math.exp((Math.log(a.r)*k+Math.log(b.r))/(k+1)).toFixed(5),c:Math.round(Math.exp((Math.log(a.c)*k+Math.log(b.c))/(k+1))),
      b:a.b.map((x,q)=>+((x*k+b.b[q])/(k+1)).toFixed(4)),h:+((a.h*k+b.h)/(k+1)).toFixed(4),s:b.s,p:b.p,n:k+1}};
    const play1=async(l,c)=>{try{return c.e?await engRender(ev[l],l,c.e,c.pn):await ownRender(P,l,c.snd,ev[l].w)}catch(e){log(e);return null}};
    const nameOf=c=>c.e?(c.pn||c.e):c.snd,dot=(l,c)=>{if(c.m)VIS.dots[l].push({a:hash(keyOf(c))*6.2832,f:cl(fit(l,fam,c.m),0,1),t:performance.now(),c})};
    for(let round=0;round<40;round++){let any=false;
      for(const l of todo){const c=C[l][round];if(!c)continue;any=true;const k=l+'|'+keyOf(c),old=MEM[k]&&MEM[k].c?MEM[k]:null;VIS.cur={l,name:nameOf(c)};
        if(old&&!(fresh<10&&(old.n||1)<4&&performance.now()-t0<BUDGET*.6)){c.m=old;if(round%3===0)await wait(16)}
        else if(performance.now()-t0<BUDGET||round<2){await wait(0);const m=await play1(l,c);if(my!==GEN)return;if(old)fresh++;
          if(m){m.n=1;c.m=MEM[k]=old?mix(old,m):m;memSave()}else c.m=old}
        dot(l,c);n++;VIS.n=n;ui.set(n/total,'finding sounds · '+n+' / '+total)}
      if(!any)break;if(my!==GEN)return}
    if(my!==GEN||stx()!==P||sig()!==sig0||(window.__duo&&!__duo.open&&!APP))return;
    /* ---- choose (v484: together). Each layer's five best on its own, then every combination of them: the layers must sit apart
       from each other – by how much their weight shares the same bands and how near their centres are – and the best whole wins. */
    VIS.stage='choosing';VIS.cur=null;ui.set(1,'choosing');
    const med=a=>{const s=a.slice().sort((x,y)=>x-y);return s.length?s[s.length>>1]:0},top={};
    for(const l of todo){const cs=C[l].filter(c=>c.m&&!(c.e&&held.has(c.e)));if(!cs.length)continue;
      const mOwn=med(cs.filter(c=>!c.e).map(loud)),mEng=med(cs.filter(c=>c.e).map(loud)),mid=c=>(c.e?mEng:mOwn)||0;
      /* too weak to carry the layer (some presets measure 12 dB under their kind): out, when there are others */
      {const strong=cs.filter(c=>!(mid(c)>0&&loud(c)<mid(c)*.4));if(strong.length>=2){cs.length=0;strong.forEach(c=>cs.push(c))}}
      cs.forEach(c=>{let s=fit(l,fam,c.m)+(c.pri?.14:0)+cl(T[likeKey(c)]||0,-2,3)*.05+cl(T[l+'|'+likeKey(c)]||0,-4,6)*.1+R()*.2;   /* (v530) the taste, per layer counting most */if(recent[l].includes(keyOf(c)))s-=.5;
        if(l==='ack')s-=Math.max(0,c.m.b[0]-.3)*.8;   /* chords heavy in the lows fight the sub */
        c.sc=s;
        /* its level: only the outliers – under 60 % of its kind it is lifted (at most +30 %), over 190 % it is taken down (at most −20 %).
           In between the level is left alone: evening everything out made the subs thinner (measured against the fast ideas) */
        const n2=cs.filter(x=>!!x.e===!!c.e).length,m=mid(c),q=m>0&&n2>=3?m/loud(c):1;c.k=q>1.66?cl(q*.6,1,1.3):q<.53?cl(q*1.9,.8,1):1});
      cs.sort((a,b)=>b.sc-a.sc);top[l]=cs.slice(0,7);top[l].all=cs}   /* (v527) deeper: seven per layer into the combinations (was five) */
    const ls=todo.filter(l=>top[l]&&top[l].length),share=(a,b)=>{let s=0;for(let i=0;i<5;i++)s+=Math.min(a.m.b[i],b.m.b[i]);return s},near=(a,b)=>Math.max(0,1-Math.abs(Math.log2(a.m.c/b.m.c))/1.2);
    const PAIR={'ack|klo':.34,'ack|luft':.2,'klo|luft':.2,'sub|ack':.12,'sub|klo':.04,'sub|luft':.1},pw=(a,b)=>PAIR[a+'|'+b]||PAIR[b+'|'+a]||0;
    let best=null,bs=-1e9;const idx=ls.map(()=>0);
    if(ls.length)for(;;){const pick=ls.map((l,i)=>top[l][idx[i]]);let s=0,ok=true;const eng=new Set();
      pick.forEach(c=>{s+=c.sc;if(c.e){if(eng.has(c.e))ok=false;eng.add(c.e)}});
      if(ok){for(let i=0;i<pick.length;i++)for(let j=i+1;j<pick.length;j++){const a=pick[i],b=pick[j];s-=pw(ls[i],ls[j])*(share(a,b)*.6+near(a,b)*.4);if(!a.e&&!b.e&&a.snd===b.snd)s-=1}
        if(s>bs){bs=s;best=pick}}
      let q=0;while(q<ls.length&&++idx[q]>=top[ls[q]].length){idx[q]=0;q++}if(q>=ls.length)break}
    const got={};if(best)ls.forEach((l,i)=>got[l]=best[i]);
    for(const l of ls){if(!got[l])continue;VIS.pick[l]={t:performance.now(),a:hash(keyOf(got[l]))*6.2832,name:nameOf(got[l])};await wait(170);if(my!==GEN)return}
    /* ---- shape (v484): the chosen ones are played again where it helps, and kept only if the measure says it is better.
       - a top line that sits within half an octave of the chords is tried an octave up;
       - one of the Starter's own sounds whose weight is outside its role's range gets its layer's tone moved towards it. */
    VIS.stage='shaping';ui.set(1,'shaping');const shape={};let extra=0;
    const W=l=>WANT[l][fam]||WANT[l].any,oct0=l=>String(L[l].snd||'').startsWith('e:')?0:(L[l].oct|0);
    try{const k=got.klo,a=got.ack;
      if(k&&a&&!k.e&&Math.abs(Math.log2(k.m.c/a.m.c))<.5&&oct0('klo')<1&&extra<6){extra++;VIS.cur={l:'klo',name:k.snd+' +1 oct'};const m=await ownRender(P,'klo',k.snd,ev.klo.w,{oct:oct0('klo')+1});if(my!==GEN)return;
        if(m&&m.c<=W('klo').c[1]*1.1&&m.h<=W('klo').h&&Math.abs(Math.log2(m.c/a.m.c))>Math.abs(Math.log2(k.m.c/a.m.c))+.25){shape.klo={oct:oct0('klo')+1};k.m2=m}}
      for(const l of ls){const c=got[l];if(!c||c.e||extra>=3||shape[l])continue;const off=oct2(c.m.c,W(l).c);if(off<.15)continue;const t0n=num(L[l].ton,.5),tn=cl(t0n+(c.m.c<W(l).c[0]?.14:-.14),.2,.8);if(tn===t0n)continue;
        extra++;VIS.cur={l,name:c.snd+(tn>t0n?' brighter':' darker')};const m=await ownRender(P,l,c.snd,ev[l].w,{ton:tn});if(my!==GEN)return;
        if(m&&oct2(m.c,W(l).c)<off-.05&&m.h<=W(l).h+.02){shape[l]={ton:tn};c.m2=m}}}catch(e){log(e)}
    /* (v527) deeper: every chosen sound of the Starter's own that is still outside its role's range is tried an octave towards it
       (sub and chords down, top and air up), kept only if it then measures inside, not harsher */
    try{for(const l of ls){const c=got[l];if(!c||c.e||extra>=6||(shape[l]&&shape[l].oct!=null))continue;const w=W(l).c,cm=(c.m2||c.m).c;if(cm>=w[0]*.92&&cm<=w[1]*1.08)continue;
        const up=cm<w[0],o2=oct0(l)+(up?1:-1);if(o2<-2||o2>2)continue;extra++;VIS.cur={l,name:c.snd+(up?' +1 oct':' -1 oct')};
        const m=await ownRender(P,l,c.snd,ev[l].w,Object.assign({},shape[l]||{},{oct:o2}));if(my!==GEN)return;
        if(m&&oct2(m.c,w)<oct2(cm,w)-.1&&m.h<=W(l).h+.02){shape[l]=Object.assign({},shape[l]||{},{oct:o2});c.m2=m}}}catch(e){log(e)}
    VIS.cur=null;
    /* a second sound under the chords, chosen to fill what the first lacks (its weight at least half an octave away, not harsh) –
       an idea doubles its chords now and then by chance; here by measure */
    let stack=null;if(got.ack&&!got.ack.e&&R()<(fam==='club'?.25:fam==='any'?.35:.45)){const a=got.ack,cs=(top.ack.all||[]).filter(c=>!c.e&&c.snd!==a.snd&&c.m.h<=W('ack').h+.01&&Math.abs(Math.log2(c.m.c/a.m.c))>=.5&&!(got.klo&&!got.klo.e&&got.klo.snd===c.snd));
      if(cs.length){cs.sort((x,y)=>(y.sc+R()*.2)-(x.sc+R()*.2));stack=cs[0]}}
    if(my!==GEN||stx()!==P||sig()!==sig0||(window.__duo&&!__duo.open&&!APP))return;
    /* set them, the way an idea sets its sounds (256k vary) */
    const names=[];
    for(const l of ls){const c=got[l];if(!c)continue;const Ly=L[l],was=String(Ly.snd||''),id=ROLE_TRK[l];
      if(c.e){Ly.snd='e:'+c.e;Ly.ch=id;S.inst[id]=c.e;Ly.lv=+cl((BIG_LV[c.e]||.7)*c.k,.1,1).toFixed(2);Ly.oct=l==='klo'?Math.min(0,octOf(c.e,l,c.pn)):octOf(c.e,l,c.pn);engLoad(c.e,c.pn,id);delete Ly.st}
      else{Ly.snd=c.snd;delete Ly.ch;if(was.startsWith('e:')){Ly.oct=0;if(l==='klo'&&S.inst.lead!=='enkel'&&S.inst.lead!=='smp')S.inst.lead='enkel'}
        Ly.lv=+cl((was.startsWith('e:')||!(Ly.lv>0)?OWN_LV[l]:Ly.lv)*c.k,.15,.95).toFixed(2);if(Ly.st&&Ly.st.snd===c.snd)delete Ly.st;
        if(shape[l]){if(shape[l].oct!=null)Ly.oct=shape[l].oct;if(shape[l].ton!=null)Ly.ton=+shape[l].ton.toFixed(2)}
        if(l==='ack'){if(stack)Ly.st={snd:stack.snd,lv:+(.3+R()*.12).toFixed(2),oct:0};else delete Ly.st}}
      Ly.tw=Math.floor(R()*1e6);const r=recent[l];r.push(keyOf(c));if(r.length>3)r.shift();names.push(nameOf(c)+(l==='ack'&&stack&&!c.e?' + '+stack.snd:''))}
    try{engRefresh()}catch(e){log(e)}
    try{if(window.__duoCommit)__duoCommit();else{save();if(STX.E)STX.E.apply(stx());renderAll()}}catch(e){log(e)}
    window.__deepLast={at:Date.now(),sig:(()=>{try{const q=stx();return JSON.stringify(['ack','klo','sub','luft'].map(l=>q.ls&&q.ls[l]&&q.lay&&q.lay[l]?String(q.ls[l].snd||''):''))}catch(e){return ''}})(),ms:Math.round(performance.now()-t0),n,total,fam,shape,stack:stack?stack.snd:null,got:Object.fromEntries(Object.entries(got).map(([l,c])=>[l,{key:keyOf(c),m:c.m,sc:+c.sc.toFixed(3),k:+c.k.toFixed(2)}]))};
    VIS.stage='found';VIS.end=performance.now();await wait(520);
    if(names.length&&my===GEN)toast('deep · '+names.join(' · '))}
  /* halt: a new idea, undo, a memory, the switch – the search is given up (what is held back stays stopped unless told to play) */
  const halt=playIt=>{GEN++;const was=!!RUN;RUN=null;ui.done();VIS.on=false;if(HOLD){HOLD=false;if(playIt)playNow()}return was};
  const go=kind=>{const g=GEN+1;search(kind).catch(log).finally(()=>{if(GEN!==g)return;RUN=null;ui.done();VIS.on=false;if(HOLD)playNow()})};
  /* an idea or new sounds in deep: playing is held back at once, and the search starts when the idea is in place (after the
     click's own commit) */
  Object.keys(act).forEach(k=>{const f=act[k];if(typeof f!=='function')return;act[k]=function(){halt(false);const m=f.apply(this,arguments);
    if(deep&&(k==='idea'||k==='snd')&&window.__duo&&__duo.open){HOLD=true;try{if(playing)stop()}catch(e){log(e)}setTimeout(()=>{if(HOLD)go(k)},30)}return m}});

  /* ---- the switch, the small ring on the button, and the search drawn on the big rings ---- */
  const st=document.createElement('style');st.textContent=`
.duo .d-mode{display:inline-flex;gap:0;margin-left:8px;border-radius:99px;box-shadow:inset 0 0 0 1px rgba(255,255,255,.14);overflow:hidden;vertical-align:middle;flex:none}
.duo .d-mode button{all:unset;cursor:pointer;padding:0 10px;height:24px;line-height:24px;font:500 9px/24px var(--f-mono,monospace);letter-spacing:.12em;text-transform:uppercase;color:rgba(236,232,220,.5)}
body .duo.duo .d-mode.d-mode button.on.on{background:rgba(236,232,220,.9)!important;box-shadow:inset 0 0 0 99px rgba(236,232,220,.9)!important;color:#17181A!important}
.duo .d-big .idea{position:relative}
.duo .d-big button .d-spin{position:absolute;right:10px;top:50%;width:22px;height:22px;margin-top:-11px;border-radius:50%;box-sizing:border-box;border:2px solid rgba(23,24,26,.22);border-top-color:#17181A;display:none;pointer-events:none}
.duo .d-big button:not(.idea) .d-spin{border-color:rgba(236,232,220,.2);border-top-color:rgba(236,232,220,.9)}
.duo .d-big button{position:relative}
.duo .d-big button.d-deep .d-spin{display:block;animation:dDeepSpin .55s linear infinite}
@keyframes dDeepSpin{to{transform:rotate(360deg)}}
.duo .d-ring .d-deepcv{position:absolute;pointer-events:none;z-index:3;display:none}
/* a narrow screen (a phone): the top row is full, so the switch gets a line of its own under it */
@media (max-width:520px){body .duo.duo .d-top{flex-wrap:wrap!important}body .duo.duo .d-mode{order:9;flex:0 0 auto;margin:6px 0 0 auto;width:max-content}body .duo.duo .d-top::after{content:"";order:8;flex:0 0 100%;height:0}}
@media (prefers-reduced-motion:reduce){.duo .d-big button.d-deep .d-spin{animation-duration:1.6s}}`;document.head.appendChild(st);
  function mount(){const el=document.querySelector('.duo');if(!el||el.querySelector('.d-mode'))return!!el;const pre=el.querySelector('.d-pre');if(!pre)return false;
    const w=document.createElement('div');w.className='d-mode';w.setAttribute('data-noi18n','');w.innerHTML='<button data-dm="0" title="Fast: the idea and its sounds at once">fast</button><button data-dm="1" title="Deep: the sounds are searched for and measured against the idea first, then it plays">deep</button>';
    pre.insertAdjacentElement('afterend',w);
    const paint=()=>w.querySelectorAll('button').forEach(b=>b.classList.toggle('on',(b.dataset.dm==='1')===deep));paint();
    w.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;deep=b.dataset.dm==='1';try{localStorage.setItem(LS,deep?'1':'0')}catch(_){}if(!deep)halt(true);paint();toast(deep?'deep · an idea finds its sounds first, then plays':'fast · ideas at once')});
    el.querySelectorAll('.d-big [data-a="idea"],.d-big [data-a="snd"]').forEach(b=>{if(!b.querySelector('.d-spin')){const r=document.createElement('i');r.className='d-spin';b.appendChild(r)}});
    /* undo, redo, a memory, closing the screen: the search stops */
    const bot=el.querySelector('.d-bot');if(bot)bot.addEventListener('pointerdown',e=>{if(e.target.closest('[data-u],[data-m]'))halt(false)},true);
    const x=el.querySelector('.d-x');if(x)x.addEventListener('pointerdown',()=>halt(false),true);
    return true}
  let keepSm=null;
  ui.set=(f,txt)=>{const el=document.querySelector('.duo');if(!el||!RUN)return;const b=el.querySelector('.d-big [data-a="'+(RUN.kind==='snd'?'snd':'idea')+'"]');if(!b)return;b.classList.add('d-deep');
    const sm=b.querySelector('small');if(sm){if(!keepSm)keepSm={sm,t:sm.textContent};sm.textContent=txt}};
  ui.done=()=>{document.querySelectorAll('.duo .d-big button.d-deep').forEach(b=>b.classList.remove('d-deep'));if(keepSm){const cur=keepSm.sm.textContent;if(/^(finding sounds|choosing|shaping)/.test(cur))keepSm.sm.textContent=keepSm.t;keepSm=null}};
  /* ---- the search on the big rings. A canvas of its own over the idea's rings (nothing in the idea's own drawing is changed):
     the rings dim; a sweep turns over the drum rings; each layer that is searched gets a comet on its own ring, in its own
     colour, brighter while one of its sounds is played; every sound that has been measured stays as a dot on that ring (the
     better it fits, the brighter); the middle counts and names the sound being played. When the choice is made the winners'
     dots swell and their rings close, one after the other, and the picture fades as the idea starts to play. ---- */
  const LCOL={ack:'#F07AB0',klo:'#6FD0C5',sub:'#B9A6FF',luft:'#A9B3C6'},RK={ack:0,klo:1,sub:2,luft:3};
  const hash=s=>{let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)}return ((h>>>0)%10000)/10000};
  const num=(v,d)=>typeof v==='number'&&isFinite(v)?v:d;
  let vcv=null,vraf=0,vfade=0;
  function visStart(){if(vraf)return;const tick=()=>{vraf=0;let more=false;try{more=visDraw()}catch(e){log(e)}if(more)vraf=requestAnimationFrame(tick)};vraf=requestAnimationFrame(tick)}
  function visDraw(){const box=document.querySelector('.duo .d-ring'),base=box&&box.querySelector('canvas:not(.d-deepcv)');if(!box||!base)return false;
    if(!vcv||!vcv.isConnected){vcv=document.createElement('canvas');vcv.className='d-deepcv';box.appendChild(vcv)}
    const now=performance.now();if(VIS.on)vfade=Math.min(1,vfade+.08);else vfade=Math.max(0,vfade-.06);
    if(vfade<=0){vcv.style.display='none';return false}
    const sz=base.offsetWidth,d=Math.min(2,devicePixelRatio||1);if(sz<40)return VIS.on;
    vcv.style.display='block';vcv.style.left=base.offsetLeft+'px';vcv.style.top=base.offsetTop+'px';vcv.style.width=vcv.style.height=sz+'px';if(vcv.width!==Math.round(sz*d)){vcv.width=vcv.height=Math.round(sz*d)}
    const c=vcv.getContext('2d');c.setTransform(d,0,0,d,0,0);c.clearRect(0,0,sz,sz);ringPaint(c,sz,now,vfade);return VIS.on||vfade>0}
  /* (v493) the picture itself, in a square of sz at 0,0 – the idea screen draws it over its rings, the whole-app view (appDraw) in the middle of the screen */
  /* (v527) only: one layer – a card's own ring in the whole-app view, that layer's search alone, its name in the middle */
  const LNAME={sub:'sub',ack:'chords',klo:'top',luft:'air'};
  function ringPaint(c,sz,now,vfade,only,ph){const Rr=sz/2*.9,o=sz/2,t=(now-(VIS.t0||now))/1000+(ph||0),TAU=6.2832;
    const found=VIS.stage==='found',fe=found?Math.min(1,(now-VIS.end)/500):0;
    c.globalAlpha=vfade;
    /* the idea's own rings dim */
    c.fillStyle='rgba(17,18,20,'+(.74*(1-fe*.6)).toFixed(3)+')';c.beginPath();c.arc(o,o,Rr*1.02,0,TAU);c.fill();
    /* the drum rings: their dots breathe in a wave, and a sweep turns over them */
    const r0=Rr*.97,r1=Rr*.69,dr=(r0-r1)/6;
    for(let k=0;k<6;k++){const r=r0-dr*(k+.5);for(let s=0;s<16;s++){const a=-Math.PI/2+s/16*TAU,w=Math.max(0,Math.sin(a*2-t*3.2+k*.7));c.globalAlpha=vfade*(.1+.5*w*w*w)*(1-fe);c.fillStyle='#ECE8DC';c.beginPath();c.arc(o+Math.cos(a)*r,o+Math.sin(a)*r,dr*(.12+.2*w*w),0,TAU);c.fill()}}
    {const head=t*2.3,rm=(r0+r1)/2;c.lineWidth=r0-r1;for(let i=0;i<36;i++){const a=head-i*.045;c.globalAlpha=vfade*(1-fe)*.2*Math.pow(1-i/36,1.6);c.strokeStyle='#E9C54A';c.beginPath();c.arc(o,o,rm,a-.05,a);c.stroke()}
      c.globalAlpha=vfade*(1-fe)*.7;c.strokeStyle='#E9C54A';c.lineWidth=1.5;c.beginPath();c.moveTo(o+Math.cos(head)*r1,o+Math.sin(head)*r1);c.lineTo(o+Math.cos(head)*r0,o+Math.sin(head)*r0);c.stroke()}
    /* the layers' rings */
    const s0=Rr*.56,s1=Rr*.34,sdr=(s0-s1)/6;
    (VIS.todo||[]).filter(l=>!only||l===only).forEach((l,qi)=>{const r=only?(s0+s1)/2:s0-sdr*(RK[l]+.5),col=LCOL[l],cur=VIS.cur&&VIS.cur.l===l,pk=VIS.pick&&VIS.pick[l];
      c.globalAlpha=vfade*.16;c.strokeStyle=col;c.lineWidth=sdr*.55;c.beginPath();c.arc(o,o,r,0,TAU);c.stroke();
      /* measured sounds */
      (VIS.dots[l]||[]).forEach(dt=>{const age=Math.min(1,(now-dt.t)/260),win=pk&&dt.c===undefined;const a=dt.a-Math.PI/2;c.globalAlpha=vfade*(.25+.6*dt.f)*(pk?.35:1);c.fillStyle=col;c.beginPath();c.arc(o+Math.cos(a)*r,o+Math.sin(a)*r,sdr*(.14+.12*dt.f)*(1+(1-age)*1.4),0,TAU);c.fill()});
      if(pk){const e=Math.min(1,(now-pk.t)/420),a=pk.a-Math.PI/2,x=o+Math.cos(a)*r,y=o+Math.sin(a)*r;
        /* the ring closes from the winner, both ways */
        c.globalAlpha=vfade*(.35+.55*e);c.strokeStyle=col;c.lineWidth=sdr*.5;c.lineCap='round';c.beginPath();c.arc(o,o,r,a-Math.PI*e,a+Math.PI*e);c.stroke();c.lineCap='butt';
        c.globalAlpha=vfade*(1-e)*.5;c.fillStyle=col;c.beginPath();c.arc(x,y,sdr*(.5+2.2*e),0,TAU);c.fill();
        c.globalAlpha=vfade;c.fillStyle='#fff';c.beginPath();c.arc(x,y,sdr*.3,0,TAU);c.fill()}
      else{/* the comet */
        const dir=qi%2?-1:1,head=dir*t*(2.6+qi*.55)+qi*1.7,len=cur?1.5:.9;c.lineCap='round';c.lineWidth=sdr*(cur?.6:.42);c.strokeStyle=col;
        for(let i=0;i<22;i++){const a0=head-dir*len*(i/22),a1=head-dir*len*((i+1)/22);c.globalAlpha=vfade*(cur?.95:.5)*Math.pow(1-i/22,1.5);c.beginPath();c.arc(o,o,r,Math.min(a0,a1),Math.max(a0,a1));c.stroke()}
        c.lineCap='butt';if(cur){c.globalAlpha=vfade*.28;c.fillStyle=col;c.beginPath();c.arc(o+Math.cos(head)*r,o+Math.sin(head)*r,sdr*(1+.35*Math.sin(t*14)),0,TAU);c.fill()}
        c.globalAlpha=vfade;c.fillStyle='#fff';c.beginPath();c.arc(o+Math.cos(head)*r,o+Math.sin(head)*r,sdr*.22,0,TAU);c.fill()}});
    /* the middle: what is being done, how far, and the sound being played – then the chosen sounds, each in its layer's colour */
    c.globalAlpha=vfade;c.fillStyle='rgba(12,13,14,.94)';c.beginPath();c.arc(o,o,s1-5,0,TAU);c.fill();
    c.textAlign='center';
    if(only!==undefined){const sm=fs=>{c.font='500 '+fs+'px "BLONDA Mono",monospace'},mw=(s1-12)*1.8,fit=(txt,f0)=>{let fs=f0;sm(fs);while(fs>7&&c.measureText(txt).width>mw){fs--;sm(fs)}};
      c.fillStyle='rgba(236,232,220,.5)';sm(Math.max(8,Math.round(Rr*.075)));try{c.letterSpacing='1px'}catch(_){}c.fillText(String(only?LNAME[only]||only:(VIS.stage||'')).toUpperCase(),o,o-Rr*.13);try{c.letterSpacing='0px'}catch(_){}
      const pk=only&&VIS.pick&&VIS.pick[only],cu=VIS.cur&&VIS.cur.l===only?VIS.cur:null,col=only?LCOL[only]:'#ECE8DC';
      if(pk){fit(pk.name,Math.max(8,Math.round(Rr*.09)));c.globalAlpha=vfade*Math.min(1,(now-pk.t)/200);c.fillStyle=col;c.fillText(pk.name,o,o+Rr*.04)}
      else{c.fillStyle='#ECE8DC';c.font='400 '+Math.round(Rr*.17)+'px "BLONDA Dot","BLONDA Mono",monospace';c.fillText(only?String((VIS.dots[only]||[]).length):VIS.n+'/'+VIS.total,o,o+Rr*.07)}
      if(cu){c.globalAlpha=vfade;fit(cu.name,Math.max(8,Math.round(Rr*.07)));c.fillStyle=col;c.fillText(cu.name,o,o+Rr*.2)}
      c.globalAlpha=1;return}
    const pkl=(VIS.todo||[]).filter(l=>VIS.pick&&VIS.pick[l]),small=fs=>{c.font='500 '+fs+'px "BLONDA Mono",monospace'},mw=(s1-14)*1.8;
    c.fillStyle='rgba(236,232,220,.5)';small(Math.max(8,Math.round(Rr*.05)));c.fillText(String(VIS.stage||'').toUpperCase(),o,o-Rr*.15);
    if(pkl.length){const lh=Rr*.068,y0=o-Rr*.055+(4-pkl.length)*lh*.5;pkl.forEach((l,i)=>{let fs=Math.max(8,Math.round(Rr*.055));small(fs);const txt=VIS.pick[l].name;while(fs>7&&c.measureText(txt).width>mw){fs--;small(fs)}
        c.globalAlpha=vfade*Math.min(1,(now-VIS.pick[l].t)/200);c.fillStyle=LCOL[l];c.fillText(txt,o,y0+i*lh)});c.globalAlpha=vfade}
    else{c.fillStyle='#ECE8DC';c.font='400 '+Math.round(Rr*.15)+'px "BLONDA Dot","BLONDA Mono",monospace';c.fillText(VIS.n+'/'+VIS.total,o,o+Rr*.045);
      const cu=VIS.cur;if(cu){let fs=Math.max(8,Math.round(Rr*.055));small(fs);while(fs>7&&c.measureText(cu.name).width>mw){fs--;small(fs)}c.fillStyle=LCOL[cu.l];c.fillText(cu.name,o,o+Rr*.15)}}
    if(pkl.length&&VIS.cur){let fs=Math.max(8,Math.round(Rr*.048));small(fs);c.fillStyle='rgba(236,232,220,.6)';c.fillText(VIS.cur.name,o,o+Rr*.2)}
    c.globalAlpha=1}
  /* ---- (v493) DEEP IDEA FROM THE MENU: the whole program thinks ----
     A button in the top row (v495; it was in the ☰ menu in v493–494) makes a new idea and looks for its sounds the deep way without opening the idea screen. While
     it looks, the same picture as in idea is drawn in the middle of the screen, over the whole app: the app dims, every
     card on screen gets a light running round its edge, a band sweeps down the screen, and the ring in the middle shows
     the search (the sweep, a comet per layer, a dot per measured sound, the winners' names). A tap anywhere stops the
     search and plays the idea as it is.
     (v527) Victory: "att alla får en egen i den stilen": the ring is no longer one in the middle – every card on screen gets
     its own ring in that style, the searched layers shared out over the cards (each card: that layer's dots, comet, winner and
     name), and a line at the bottom says the stage, the count and "tap to stop". Deeper search (v527): ~20 s of new sounds,
     the big synths in half the layers, seven per layer into the combinations, and up to six shaping tries (octave towards the role).
     Connections: it is the idea screen's own search (search / go / HOLD), only allowed to run while that screen is closed
     (APP); the idea is made with duoAct('idea'), as the synth card's dice does – so "a new idea starts clean" (256zn),
     undo, likes and the native engine behave exactly as for an idea made in the idea screen. Nothing new is saved. The
     overlay is a canvas above the page that takes the taps while it shows; it is gone when the search ends. */
  let acv=null,araf=0,afade=0,alast=0,ARECT=[];
  const perim=(r,p)=>{const per=2*(r.w+r.h);p=((p%per)+per)%per;if(p<r.w)return [r.x+p,r.y];p-=r.w;if(p<r.h)return [r.x+r.w,r.y+p];p-=r.h;if(p<r.w)return [r.x+r.w-p,r.y+r.h];p-=r.w;return [r.x,r.y+r.h-p]};
  function appRects(){try{ARECT=[...document.querySelectorAll('#panes .card[data-card]')].map(c=>c.getBoundingClientRect()).filter(r=>r.width>60&&r.height>40&&r.bottom>0&&r.top<innerHeight&&r.right>0&&r.left<innerWidth).map(r=>({x:r.left,y:r.top,w:r.width,h:r.height}))}catch(e){ARECT=[]}}
  /* (v529) every card on screen with its type and its parts (measured again every 300 ms), for its own picture (CARDP) */
  let ACARD=[],acardT=0;const rr=el=>{const r=el.getBoundingClientRect();return {x:r.left,y:r.top,w:r.width,h:r.height}};
  const vis=el=>{if(!el)return false;const r=el.getBoundingClientRect();return r.width>2&&r.height>2&&r.bottom>0&&r.top<innerHeight};
  const PARTS={dunk:el=>({cv:el.querySelector('.ob-orb canvas')}),starter:el=>({cv:el.querySelector('.sx-orb canvas')}),
    grid:el=>({rows:[...el.querySelectorAll('.row')].filter(vis).map(r=>({ti:+r.dataset.ti,cells:[...r.querySelectorAll('.cell')].map(rr)}))}),
    synths:el=>({rows:[...el.querySelectorAll('.row')].filter(vis).map(r=>({ti:+r.dataset.ti,cells:[...r.querySelectorAll('.cell')].map(rr)}))}),
    pads:el=>({pads:[...el.querySelectorAll('.pad')].filter(vis).map(rr)}),editor:el=>({cv:el.querySelector('.ed-wave'),knobs:[...el.querySelectorAll('.knob .face')].filter(vis).map(rr)}),
    synth:el=>({cv:el.querySelector('.syn-cv'),knobs:[...el.querySelectorAll('.knob .face')].filter(vis).map(rr)}),scope:el=>({cv:el.querySelector('canvas')}),
    loops:el=>({ws:[...el.querySelectorAll('canvas.w,.w canvas,canvas')].filter(vis).map(rr)}),chop:el=>({cv:el.querySelector('canvas')}),sampler:el=>({tiles:[...el.querySelectorAll('.sm')].filter(vis).map(rr)}),
    perform:el=>({cv:el.querySelector('.xy canvas,canvas.xy,.xy')}),glitch:el=>({q:[...el.querySelectorAll('.q')].filter(vis).map(rr)}),song:el=>({slots:[...el.querySelectorAll('.slot')].filter(vis).map(rr)}),
    master:el=>({eq:el.querySelector('.pq-cv'),pk:el.querySelector('.m2-pk'),vis:[...el.querySelectorAll('canvas.m2-vis,.m2-vis canvas')].filter(vis).map(rr),knobs:[...el.querySelectorAll('.knob .face')].filter(vis).slice(0,24).map(rr)}),
    mixer:el=>({mt:[...el.querySelectorAll('.mt')].filter(vis).map(rr)}),plugins:el=>({cv:el.querySelector('.an-sp')}),plug:el=>({})};
  function acards(){const now=performance.now();if(now-acardT<300&&ACARD.length)return;acardT=now;try{ACARD=[...document.querySelectorAll('#panes .card[data-card]')].filter(vis).map((el,i)=>{const type=el.dataset.card,P=PARTS[type];let parts={};try{parts=P?P(el):{}}catch(e){}
      for(const k in parts){const v=parts[k];if(v&&v.getBoundingClientRect){parts[k]=vis(v)?rr(v):null}}return {el,type,i,r:rr(el),p:parts}})}catch(e){ACARD=[]}}
  /* ---- the pictures ---- */
  const TAU2=6.2832,Y='#E9C54A',INK='#ECE8DC',LOFT={bass:'sub',keys:'ack',lead:'klo',pad:'luft'};
  const layOfTi=ti=>{const t=TRACKS[ti];return t?LOFT[t.id]||null:null};
  const ring=(c,x,y,r,a0,a1,col,w,al)=>{c.globalAlpha=al;c.strokeStyle=col;c.lineWidth=w;c.beginPath();c.arc(x,y,r,a0,a1);c.stroke()};
  const dotAt=(c,x,y,r,col,al)=>{c.globalAlpha=al;c.fillStyle=col;c.beginPath();c.arc(x,y,r,0,TAU2);c.fill()};
  const comet=(c,x,y,r,head,dir,len,col,w,al)=>{c.lineCap='round';c.lineWidth=w;c.strokeStyle=col;for(let i=0;i<20;i++){const a0=head-dir*len*(i/20),a1=head-dir*len*((i+1)/20);c.globalAlpha=al*Math.pow(1-i/20,1.5);c.beginPath();c.arc(x,y,r,Math.min(a0,a1),Math.max(a0,a1));c.stroke()}c.lineCap='butt';dotAt(c,x+Math.cos(head)*r,y+Math.sin(head)*r,w*.55,'#fff',al)};
  const scan=(c,cells,t,speed,col,al)=>{if(!cells.length)return;const n=cells.length,pos=(t*speed)%n;cells.forEach((q,k)=>{const d=Math.min(Math.abs(k-pos),n-Math.abs(k-pos)),w=Math.max(0,1-d/2.2);if(w<=0)return;c.globalAlpha=al*w*.55;c.fillStyle=col;c.fillRect(q.x+1,q.y+1,q.w-2,q.h-2)})};
  const hash1=(a,b)=>{const x=Math.sin(a*127.1+b*311.7)*43758.5453;return x-Math.floor(x)};
  const CARDP={
    /* Orbit: its own eight rings, exactly where it draws them (233b orbGeo): a light runs round each ring at its own speed, and the hand sweeps */
    dunk(o,d){const q=o.p.cv;if(!q)return;const {c,t,fade}=d,cx=q.x+q.w/2,cy=q.y+q.h/2,cc=q.w/2,R0=cc*.3,R1=cc*.94,gap=(R1-R0)/7,OC=(window.__orbx&&__orbx.OCOL)||[];
      for(let k=0;k<8;k++){const r=R1-k*gap,col=OC[k]||Y,dir=k%2?-1:1;ring(c,cx,cy,r,0,TAU2,col,1,fade*.12);comet(c,cx,cy,r,dir*t*(1.1+k*.23)+k*.8,dir,1.1,col,Math.min(gap*.42,5),fade*.9);
        for(let s=0;s<16;s++){const a=s/16*TAU2-Math.PI/2,w=hash1(k,s+Math.floor(t*3))>.8?1:0;if(w)dotAt(c,cx+Math.cos(a)*r,cy+Math.sin(a)*r,Math.min(gap*.3,4),col,fade*.8)}}
      const h=t*1.6-Math.PI/2;c.globalAlpha=fade*.7;c.strokeStyle=Y;c.lineWidth=1.5;c.beginPath();c.moveTo(cx+Math.cos(h)*R0*.9,cy+Math.sin(h)*R0*.9);c.lineTo(cx+Math.cos(h)*R1,cy+Math.sin(h)*R1);c.stroke()},
    /* the Starter: its four layer rings (168: chords .8, top .71, sub .62, air .53 of its radius), each with that layer's search – its measured
       sounds as dots, a comet while it is played, and the ring closing round the winner; the middle says what it does */
    starter(o,d){const q=o.p.cv;if(!q)return;const {c,t,now,fade}=d,cx=q.x+q.w/2,cy=q.y+q.h/2,R0=q.w/2,RF={ack:.8,klo:.71,sub:.62,luft:.53};
      c.globalAlpha=fade*.55;c.fillStyle='rgba(12,13,14,.8)';c.beginPath();c.arc(cx,cy,R0*.86,0,TAU2);c.fill();
      ['ack','klo','sub','luft'].forEach((l,qi)=>{const r=R0*RF[l],col=LCOL[l],dots=(VIS.dots&&VIS.dots[l])||[],pk=VIS.pick&&VIS.pick[l],cur=VIS.cur&&VIS.cur.l===l,inS=(VIS.todo||[]).includes(l);
        ring(c,cx,cy,r,0,TAU2,col,1,fade*(inS?.22:.07));
        dots.forEach(dt=>{const a=dt.a-Math.PI/2,age=Math.min(1,(now-dt.t)/260);dotAt(c,cx+Math.cos(a)*r,cy+Math.sin(a)*r,Math.max(1.6,R0*.012)*(1+(1-age)*1.4)*(.7+.5*dt.f),col,fade*(.3+.6*dt.f)*(pk?.4:1))});
        if(pk){const e=Math.min(1,(now-pk.t)/420),a=pk.a-Math.PI/2;c.lineCap='round';ring(c,cx,cy,r,a-Math.PI*e,a+Math.PI*e,col,Math.max(2,R0*.014),fade*(.4+.5*e));c.lineCap='butt';dotAt(c,cx+Math.cos(a)*r,cy+Math.sin(a)*r,R0*.016,'#fff',fade)}
        else if(inS){const dir=qi%2?-1:1;comet(c,cx,cy,r,dir*t*(2.2+qi*.5)+qi*1.7,dir,cur?1.4:.8,col,Math.max(2,R0*(cur?.016:.011)),fade*(cur?.95:.5))}});
      c.globalAlpha=fade;c.textAlign='center';c.fillStyle='rgba(236,232,220,.55)';c.font='500 '+Math.max(9,Math.round(R0*.05))+'px "BLONDA Mono",monospace';c.fillText(String(VIS.stage||'').toUpperCase(),cx,cy-R0*.12);
      c.fillStyle=INK;c.font='400 '+Math.round(R0*.13)+'px "BLONDA Dot","BLONDA Mono",monospace';c.fillText((VIS.n||0)+'/'+(VIS.total||0),cx,cy+R0*.05);
      if(VIS.cur){c.fillStyle=LCOL[VIS.cur.l]||INK;c.font='500 '+Math.max(9,Math.round(R0*.05))+'px "BLONDA Mono",monospace';c.fillText(VIS.cur.name,cx,cy+R0*.18)}},
    /* the pattern: a light scans its steps, and steps here and there are tried */
    grid(o,d){const {c,t,fade}=d;(o.p.rows||[]).forEach((rw,k)=>{scan(c,rw.cells,t+k*.06,7,Y,fade);rw.cells.forEach((q,s)=>{if(hash1(k*17+s,Math.floor(t*5))>.93){c.globalAlpha=fade*.5;c.strokeStyle=INK;c.lineWidth=1;c.strokeRect(q.x+1.5,q.y+1.5,q.w-3,q.h-3)}})})},
    /* the synth lanes: each lane is its layer – its measured sounds fill its steps, a comet runs while it is played, the winner lights it */
    synths(o,d){const {c,t,now,fade}=d;(o.p.rows||[]).forEach((rw,k)=>{const l=layOfTi(rw.ti),cells=rw.cells;if(!cells.length)return;const col=l?LCOL[l]:INK;
        if(!l||!(VIS.todo||[]).includes(l)){scan(c,cells,t+k*.1,4,'rgba(236,232,220,.5)',fade*.5);return}
        const n=((VIS.dots&&VIS.dots[l])||[]).length,pk=VIS.pick&&VIS.pick[l],cur=VIS.cur&&VIS.cur.l===l;
        cells.forEach((q,s)=>{if(s<Math.min(cells.length,n)){c.globalAlpha=fade*(pk?.55:.35);c.fillStyle=col;c.fillRect(q.x+2,q.y+2,q.w-4,q.h-4)}});
        if(cur&&!pk)scan(c,cells,t,10,col,fade*1.2);
        if(pk){const a=cells[0],b=cells[cells.length-1],e=Math.min(1,(now-pk.t)/420);c.globalAlpha=fade*.9*e;c.strokeStyle=col;c.lineWidth=2;c.strokeRect(a.x,a.y,(b.x+b.w-a.x)*e,a.h);
          c.globalAlpha=fade*e;c.fillStyle='#fff';c.font='500 11px "BLONDA Mono",monospace';c.textAlign='left';c.fillText(pk.name,a.x+8,a.y+a.h/2+4)}})},
    /* the pads: a ripple runs across them */
    pads(o,d){const {c,t,fade}=d;const ps=o.p.pads||[];if(!ps.length)return;const cx=ps.reduce((a,q)=>a+q.x+q.w/2,0)/ps.length,cy=ps.reduce((a,q)=>a+q.y+q.h/2,0)/ps.length;
      ps.forEach((q,k)=>{const dd=Math.hypot(q.x+q.w/2-cx,q.y+q.h/2-cy)/120,w=Math.max(0,Math.sin(dd*2.4-t*4));c.globalAlpha=fade*w*w*.45;c.strokeStyle=k%3?INK:Y;c.lineWidth=1.5;c.strokeRect(q.x+1,q.y+1,q.w-2,q.h-2)})},
    /* a wave in a display: a trace that keeps changing its shape (the synth card, the drum editor, the scope, the chop) */
    synth(o,d){waveIn(o.p.cv,d,(()=>{const ti=typeof synT==='number'?synT:S.sel,l=layOfTi(ti);return l?LCOL[l]:Y})());knobsIn(o.p.knobs,d)},
    editor(o,d){waveIn(o.p.cv,d,Y);knobsIn(o.p.knobs,d)},scope(o,d){waveIn(o.p.cv,d,INK)},chop(o,d){waveIn(o.p.cv,d,Y,true)},
    loops(o,d){const {c,t,fade}=d;(o.p.ws||[]).forEach((q,k)=>{const x=q.x+((t*(.22+k*.07)+k*.3)%1)*q.w;c.globalAlpha=fade*.8;c.fillStyle=k%2?INK:Y;c.fillRect(x,q.y,2,q.h);c.globalAlpha=fade*.12;c.fillRect(q.x,q.y,x-q.x,q.h)})},
    sampler(o,d){const {c,t,fade}=d;(o.p.tiles||[]).forEach((q,k)=>{const w=Math.max(0,Math.sin(t*3-k*.9));c.globalAlpha=fade*w*.6;c.strokeStyle=Y;c.lineWidth=1.5;c.strokeRect(q.x+1,q.y+1,q.w-2,q.h-2)})},
    perform(o,d){const q=o.p.cv;if(!q)return;const {c,t,fade}=d;for(let i=0;i<24;i++){const tt=t-i*.03,x=q.x+q.w*(.5+.42*Math.sin(tt*1.3)*Math.cos(tt*.7)),y=q.y+q.h*(.5+.42*Math.sin(tt*.9+1));dotAt(c,x,y,i?3*(1-i/24):5,i?Y:'#fff',fade*(i?.5*(1-i/24):1))}},
    glitch(o,d){const {c,t,fade}=d;(o.p.q||[]).forEach((q,k)=>{if(hash1(k,Math.floor(t*6))>.82){c.globalAlpha=fade*.5;c.fillStyle=k%2?Y:INK;c.fillRect(q.x+1,q.y+1,q.w-2,q.h-2)}})},
    song(o,d){const {c,t,fade}=d;const sl=o.p.slots||[];sl.forEach((q,k)=>{const w=Math.max(0,1-Math.abs(((t*2)%sl.length)-k));c.globalAlpha=fade*w*.6;c.strokeStyle=Y;c.lineWidth=2;c.strokeRect(q.x+1,q.y+1,q.w-2,q.h-2)})},
    master(o,d){const {c,t,fade}=d,q=o.p.eq;if(q){c.globalAlpha=fade*.9;c.strokeStyle=Y;c.lineWidth=1.6;c.beginPath();for(let x=0;x<=q.w;x+=3){const u=x/q.w,f=Math.exp(-Math.pow((u-(.5+.4*Math.sin(t*.8)))*7,2)),g=Math.exp(-Math.pow((u-(.5+.4*Math.sin(t*1.3+2)))*9,2));const y=q.y+q.h/2-(f*.32-g*.22)*q.h*Math.sin(t*1.1+.5);x?c.lineTo(q.x+x,y):c.moveTo(q.x+x,y)}c.stroke()}
      if(o.p.pk){const p=o.p.pk,v=.5+.45*Math.sin(t*5)*Math.sin(t*1.7);c.globalAlpha=fade*.5;c.fillStyle=Y;c.fillRect(p.x,p.y,p.w*v,p.h)}
      (o.p.vis||[]).forEach((q,k)=>{for(let b=0;b<12;b++){const v=Math.abs(Math.sin(t*(2+k*.4)+b*.7));c.globalAlpha=fade*.5;c.fillStyle=b%3?INK:Y;const bw=q.w/12;c.fillRect(q.x+b*bw+1,q.y+q.h*(1-v),bw-2,q.h*v)}});knobsIn(o.p.knobs,d)},
    mixer(o,d){const {c,t,fade}=d;(o.p.mt||[]).forEach((q,k)=>{const v=.35+.6*Math.abs(Math.sin(t*(2.4+(k%5)*.5)+k)*Math.sin(t*.9+k*.3));c.globalAlpha=fade*.7;c.fillStyle=k%4?'#6BE28C':Y;if(q.h>=q.w)c.fillRect(q.x,q.y+q.h*(1-v),q.w,q.h*v);else c.fillRect(q.x,q.y,q.w*v,q.h)})},
    plugins(o,d){const q=o.p.cv;if(!q)return;const {c,t,fade}=d,n=48,bw=q.w/n;for(let b=0;b<n;b++){const v=Math.pow(Math.abs(Math.sin(t*1.7+b*.35)*Math.cos(t*.6+b*.11)),.8)*(1-b/n*.5);c.globalAlpha=fade*.55;c.fillStyle=b%6?INK:Y;c.fillRect(q.x+b*bw+.5,q.y+q.h*(1-v),bw-1,q.h*v)}}};
  function waveIn(q,d,col,marks){if(!q)return;const {c,t,fade}=d;c.globalAlpha=fade*.5;c.fillStyle='rgba(12,13,14,.7)';c.fillRect(q.x,q.y,q.w,q.h);c.globalAlpha=fade*.95;c.strokeStyle=col;c.lineWidth=1.5;c.beginPath();
    const m=(Math.sin(t*.7)+1)/2;for(let x=0;x<=q.w;x+=2){const ph=x/q.w*TAU2*(3+2*Math.sin(t*.4))+t*6,sn=Math.sin(ph),sw=((ph/TAU2)%1)*2-1,v=sn*(1-m)+sw*m;const y=q.y+q.h/2-v*q.h*.36*(.6+.4*Math.sin(x/q.w*3.14));x?c.lineTo(q.x+x,y):c.moveTo(q.x+x,y)}c.stroke();
    if(marks)for(let k=0;k<8;k++){const x=q.x+q.w*k/8;c.globalAlpha=fade*(hash1(k,Math.floor(t*4))>.6?.8:.15);c.fillStyle=Y;c.fillRect(x,q.y,1.5,q.h)}}
  function knobsIn(ks,d){if(!ks||!ks.length)return;const {c,t,fade}=d;const n=ks.length,pos=(t*3)%n;ks.forEach((q,k)=>{const dd=Math.min(Math.abs(k-pos),n-Math.abs(k-pos)),w=Math.max(0,1-dd/1.5);if(w<=0)return;const cx=q.x+q.w/2,cy=q.y+q.h/2,r=Math.min(q.w,q.h)/2+3;c.lineCap='round';ring(c,cx,cy,r,-Math.PI*1.25,-Math.PI*1.25+Math.PI*1.5*((t*.9+k*.13)%1),Y,2,fade*w);c.lineCap='butt'})}
  function appStart(){if(!acv){acv=document.createElement('canvas');acv.id='deepApp';acv.style.cssText='position:fixed;left:0;top:0;width:100vw;height:100vh;z-index:9000;display:none;cursor:pointer;touch-action:none';document.body.appendChild(acv);
      acv.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();halt(true)});addEventListener('resize',()=>{if(APP)appRects()})}
    appRects();if(araf)return;const tick=()=>{araf=0;let more=false;try{more=appDraw()}catch(e){log(e)}if(more)araf=requestAnimationFrame(tick);else if(acv)acv.style.display='none'};araf=requestAnimationFrame(tick)}
  function appDraw(){const now=performance.now();if(APP&&!(VIS.on||HOLD))APP=false;   /* (v494) the search is over: from here it only fades – a search started in the idea screen right after must not light it again */
    const live=APP,dt=Math.min(100,now-(alast||now));alast=now;if(live)afade=Math.min(1,afade+dt/300);else afade=Math.max(0,afade-dt/450);   /* by the clock, so it is as quick on a slow screen */
    if(afade<=0&&!live)return false;const W=innerWidth,H=innerHeight,d=Math.min(2,devicePixelRatio||1);acv.style.display='block';acv.style.pointerEvents=live?'auto':'none';   /* while it fades out the app is already free */
    if(acv.width!==Math.round(W*d)||acv.height!==Math.round(H*d)){acv.width=Math.round(W*d);acv.height=Math.round(H*d)}
    const c=acv.getContext('2d');c.setTransform(d,0,0,d,0,0);c.clearRect(0,0,W,H);const t=(now-(VIS.t0||now))/1000,found=VIS.stage==='found';acards();
    /* the app dims */
    c.globalAlpha=afade;c.fillStyle='rgba(12,13,14,.6)';c.fillRect(0,0,W,H);
    /* a band sweeps down the screen */
    {const y=((t*.2)%1)*(H+160)-80,g=c.createLinearGradient(0,y-80,0,y);g.addColorStop(0,'rgba(233,197,74,0)');g.addColorStop(1,'rgba(233,197,74,.10)');c.globalAlpha=afade*(found?.3:1);c.fillStyle=g;c.fillRect(0,y-80,W,80);
      c.fillStyle='rgba(233,197,74,.35)';c.fillRect(0,y,W,1)}
    /* every card: its edge, and a light running round it */
    ARECT.forEach((r,i)=>{c.globalAlpha=afade*.2;c.strokeStyle='#ECE8DC';c.lineWidth=1;c.strokeRect(r.x+.5,r.y+.5,r.w-1,r.h-1);
      const dir=i%2?-1:1,head=dir*(t*(380+(i%4)*85))+i*311,col=i%3===0?'#E9C54A':'#ECE8DC',N=28,seg=9;c.strokeStyle=col;c.lineWidth=2;c.lineCap='round';
      for(let j=0;j<N;j++){const a=perim(r,head-dir*j*seg),b=perim(r,head-dir*(j+1)*seg);if(Math.abs(a[0]-b[0])>seg*2||Math.abs(a[1]-b[1])>seg*2)continue;c.globalAlpha=afade*(found?.35:.9)*Math.pow(1-j/N,1.6);c.beginPath();c.moveTo(a[0],a[1]);c.lineTo(b[0],b[1]);c.stroke()}
      c.lineCap='butt';const hp=perim(r,head);c.globalAlpha=afade*(found?.4:1);c.fillStyle='#fff';c.beginPath();c.arc(hp[0],hp[1],2,0,6.2832);c.fill()});
    /* (v529) the search itself, in every card – each module its own picture, laid exactly on its own parts (Victory: "inte just den
       animeringen på alla, utan att alla har en egen … orbit har sin egen som ligger exakt för den"): Orbit's eight rings, the
       Starter's four layer rings, the pattern's cells, the synth lanes (each lane its layer's search), the pads, the mixer's meters,
       the master's curve, the waves of the loops, the chop and the scope, the XY, the song's slots … – see CARDP. A card without
       one keeps its running edge. */
    {const ctxd={c,t,now,fade:afade,found};ACARD.forEach(o=>{const f=CARDP[o.type];if(!f)return;const r=o.r,x0=Math.max(0,r.x),y0=Math.max(0,r.y),x1=Math.min(W,r.x+r.w),y1=Math.min(H-28,r.y+r.h);if(x1-x0<40||y1-y0<30)return;
      c.save();c.beginPath();c.rect(x0,y0,x1-x0,y1-y0);c.clip();try{f(o,ctxd)}catch(e){log(e)}c.restore()})}
    c.globalAlpha=afade*.6;c.fillStyle='#ECE8DC';c.textAlign='center';c.font='500 10px "BLONDA Mono",monospace';try{c.letterSpacing='2px'}catch(e){}c.fillText((String(VIS.stage||'')+' · '+VIS.n+' / '+VIS.total+' · tap to stop').toUpperCase(),W/2,H-16);try{c.letterSpacing='0px'}catch(e){}
    c.globalAlpha=1;return live||afade>0}
  function appRun(){if(RUN||HOLD)return false;try{if(window.__duo&&__duo.open)return false}catch(e){}if(typeof window.duoAct!=='function')return false;
    try{initAudio();ctx.resume()}catch(e){log(e)}
    try{window.duoAct('idea')}catch(e){log(e);return false}
    APP=true;Object.assign(VIS,{on:false,t0:performance.now(),todo:[],cur:null,dots:{},pick:{},n:0,total:0,stage:'new idea',end:0});afade=0;alast=0;appStart();
    HOLD=true;try{if(playing)stop()}catch(e){log(e)}setTimeout(()=>{if(HOLD)go('idea')},30);return true}
  /* the button: (v495) in the top row, right after "idea" – one press from anywhere. On a phone the calmer header (228)
     moves it into the menu with idea, studio and lib, as it does with those. */
  try{const b=document.createElement('button');b.id='deepBtn';b.setAttribute('data-noi18n','');b.title='Deep idea: a new idea whose sounds are searched for first – watch the app think';
    const duo=document.getElementById('duoBtn'),hx=document.querySelector('header .hx')||document.querySelector('.hx');b.className=duo?duo.className:'gbtn duo-btn';
    b.innerHTML='<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><circle cx="8" cy="8" r="6.2"/><circle cx="8" cy="8" r="3.1"/><circle cx="12.4" cy="3.6" r="1.3" fill="currentColor" stroke="none"/></svg><span>deep</span>';
    b.addEventListener('click',()=>{setTimeout(()=>{if(!appRun())try{toast(window.__duo&&__duo.open?'deep idea · use the idea screen\'s own button here':'deep idea · already looking')}catch(e){log(e)}},60)});
    if(duo&&duo.parentNode)duo.parentNode.insertBefore(b,duo.nextSibling);else if(hx)hx.prepend(b);
    {const st=document.createElement('style');st.textContent='@media (max-width:800px){body.topbar header.top #deepBtn span{display:none}}';document.head.appendChild(st)}   /* a narrow tablet held upright: the mark alone, so the top stays two rows */
    try{window.__hdrRefresh&&__hdrRefresh();dispatchEvent(new Event('resize'))}catch(e){log(e)}}catch(e){log(e)}
  if(!mount()){const mo=new MutationObserver(()=>{if(mount())mo.disconnect()});mo.observe(document.body,{childList:true,subtree:true})}
  window.__ideaDeep={get on(){return deep},set:v=>{deep=!!v;try{localStorage.setItem(LS,deep?'1':'0')}catch(_){}const w=document.querySelector('.duo .d-mode');if(w)w.querySelectorAll('button').forEach(b=>b.classList.toggle('on',(b.dataset.dm==='1')===deep))},
    app:appRun,want:WANT,search:k=>{const g=GEN+1;return search(k||'idea').finally(()=>{if(GEN!==g)return;RUN=null;ui.done();VIS.on=false;if(HOLD)playNow()})},stop:halt,busy:()=>!!RUN||HOLD,held:()=>HOLD,vis:VIS,mem:()=>MEM,measure,parts:()=>parts(stx()),own:(l,s,w,o)=>ownRender(stx(),l,s,w|0,o),free:l=>trkFree(l),eng:(l,e,pn)=>engRender(parts(stx())[l],l,e,pn),eng2:engRender,pool};
})();
