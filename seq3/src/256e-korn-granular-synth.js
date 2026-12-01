/* ================= (v356) KORN – a granular synth. A sound (a built-in source or one of your samples) is cut into small grains
   that play over each other: where in the sound (pos), how long each grain is (size), how many per second (density), how far
   they stray (scatter), their pitch and stereo spread, some backwards, the place moving through the sound (motion) or frozen.
   Every note is its own voice. The same algorithm runs in the app's C++ engine (Core/include/blonda/korn.hpp): change both.
   The built-in sources are made here (seeded, the same every time) and sent to the C++ engine like a sample ("korn:<name>"). ================= */
const KORN_DEF={src:'vox',pos:.3,size:.45,dens:.5,scat:.25,spread:.5,pjit:.08,oct:0,rev:.1,motion:.58,tone:.8,att:.25,rel:.45,key:1,frz:0};
const KORN_SRCS=[['vox','vox','a choir that turns from a to o to e'],['glass','glass','struck glass and a soft tone'],['string','string','bowed strings that open up'],['air','air','wind and a faint whistle']];
/* the six scenes: a starting point each (the rest of the knobs from KORN_DEF) */
const KORN_SCN=[
 ['fog','slow and wide, long soft grains',{src:'vox',pos:.35,size:.72,dens:.62,scat:.35,spread:.8,pjit:.06,oct:0,rev:.15,motion:.54,tone:.62,att:.6,rel:.7}],
 ['sand','tiny bright specks scattered in space',{src:'glass',pos:.2,size:.12,dens:.82,scat:.7,spread:1,pjit:.35,oct:.25,rev:.3,motion:.6,tone:.92,att:.2,rel:.55}],
 ['tape','one place in the sound, worn and wobbly',{src:'string',pos:.5,size:.5,dens:.45,scat:.08,spread:.25,pjit:.22,oct:0,rev:0,motion:.5,tone:.48,att:.1,rel:.35,frz:1}],
 ['halo','rising octaves, a shimmer above',{src:'vox',pos:.55,size:.58,dens:.6,scat:.3,spread:.7,pjit:.04,oct:.6,rev:.05,motion:.56,tone:.85,att:.45,rel:.8}],
 ['pulse','short grains in a steady stream',{src:'glass',pos:.1,size:.22,dens:.38,scat:.05,spread:.4,pjit:0,oct:0,rev:0,motion:.62,tone:.75,att:.02,rel:.2}],
 ['tide','the place drifts back and forth, half backwards',{src:'air',pos:.4,size:.62,dens:.55,scat:.45,spread:.9,pjit:.12,oct:.1,rev:.5,motion:.38,tone:.7,att:.5,rel:.75}]];
/* the derived numbers: the page's voice and the C++ engine use the same ones */
const kornN={size:v=>.01*Math.pow(100,v),dens:v=>2*Math.pow(50,v),speed:(v,frz)=>{if(frz)return 0;const s=(v-.5)*2;return s<0?-s*s:s*s},
  tone:v=>150*Math.pow(120,v),att:v=>.002+v*v*4,rel:v=>.02+v*v*8};
/* ---- the built-in sources (3 s, stereo, at the engine's rate), from a seeded random so they are the same everywhere ---- */
function kornRng(seed){let x=(seed>>>0)||1;return ()=>{x^=x<<13;x>>>=0;x^=x>>>17;x^=x<<5;x>>>=0;return x/4294967296}}
function kornSrcBuild(name,sr){const N=Math.round(sr*3),L=new Float32Array(N),R=new Float32Array(N),T=N/sr,TW=Math.PI*2,rnd=kornRng(0x4B0E1+name.length*977);
  const f0=261.6256;
  if(name==='glass'){const parts=[[1,1],[2.756,.55],[5.404,.32],[8.933,.2],[13.34,.12]],hits=[0,.42,.95,1.38,1.9,2.4];
    hits.forEach((h,j)=>{const base=f0*(j%3===1?1.5:j%3===2?2:1),pan=(rnd()*2-1)*.6,gL=Math.sqrt(.5*(1-pan)),gR=Math.sqrt(.5*(1+pan)),s0=Math.round(h*sr);
      parts.forEach(([r,a])=>{const f=base*r;if(f>sr*.45)return;const dec=1.6/Math.sqrt(r),w=TW*f/sr;for(let i=s0;i<N;i++){const t=(i-s0)/sr,e=a*Math.exp(-t/dec)*Math.min(1,t*400);if(e<1e-4)break;const v=Math.sin(w*(i-s0))*e;L[i]+=v*gL;R[i]+=v*gR}})});
    for(let i=0;i<N;i++){const t=i/sr,s=Math.sin(TW*f0*t)*.08*(.5+.5*Math.sin(TW*.33*t));L[i]+=s;R[i]+=s}}
  else if(name==='air'){let b1L=0,b2L=0,b1R=0,b2R=0;
    for(let i=0;i<N;i++){const t=i/sr,fc=500+1600*(.5+.5*Math.sin(TW*.21*t+.6)),q=6,w=TW*fc/sr,al=Math.sin(w)/(2*q),cs=Math.cos(w),a0=1+al;
      const nL=rnd()*2-1,nR=rnd()*2-1;/* a resonant band-pass (state-variable, two poles) on each side */
      const yL=(al*nL+2*cs*b1L-(1-al)*b2L)/a0;b2L=b1L;b1L=yL;const yR=(al*nR+2*cs*b1R-(1-al)*b2R)/a0;b2R=b1R;b1R=yR;
      const wh=Math.sin(TW*f0*4*t+.3*Math.sin(TW*4.2*t))*.05*(.5+.5*Math.sin(TW*.5*t));L[i]=yL*1.6+wh;R[i]=yR*1.6+wh*.8}}
  else{/* vox / string: harmonics with a moving spectrum, a little vibrato, the right side slightly apart */
    const H=Math.max(1,Math.floor(sr*.45/f0)),ph=[new Float64Array(H+1),new Float64Array(H+1)],amp=new Float64Array(H+1);
    const VOW=[[800,1150,2900],[450,800,2830],[400,2000,2550]],g=(x,b)=>Math.exp(-(x*x)/(2*b*b));
    let breath=0;
    for(let i=0;i<N;i++){const t=i/sr,u=t/T;
      if((i&63)===0){for(let h=1;h<=H;h++){const f=h*f0;let a;
          if(name==='string'){const br=.25+.75*(.5-.5*Math.cos(TW*u*.5+.2));a=Math.pow(h,-1)*Math.exp(-h*(1.2-br)*.18)}
          else{const k=Math.min(1.999,u*2),j=Math.floor(k),fr=k-j,F=VOW[j].map((x,m)=>x+(VOW[j+1][m]-x)*fr);
            a=.08/h+g(f-F[0],110)+.6*g(f-F[1],140)+.3*g(f-F[2],210)}amp[h]=a}}
      const vib=1+.004*Math.sin(TW*5.1*t)+(name==='string'?.002*Math.sin(TW*.7*t):0);
      for(let c=0;c<2;c++){const det=c?1.003:1,vb=c?1+.004*Math.sin(TW*5.1*t+1.3):vib;let s=0;
        for(let h=1;h<=H;h++){const P=ph[c];P[h]+=h*f0*det*vb/sr;if(P[h]>=1)P[h]-=Math.floor(P[h]);s+=Math.sin(TW*P[h])*amp[h]}(c?R:L)[i]=s}
      if(name==='vox'){breath+=.08*((rnd()*2-1)-breath);L[i]+=breath*.15;R[i]+=breath*.15}}}
  /* soft start and end, then all sources to the same loudness (rms .2, the peak never above .95) */
  let mx=0,ss=0;const fd=Math.round(sr*.02);for(let i=0;i<N;i++){const e=Math.min(1,i/fd,(N-1-i)/fd);L[i]*=e;R[i]*=e;mx=Math.max(mx,Math.abs(L[i]),Math.abs(R[i]));ss+=L[i]*L[i]+R[i]*R[i]}
  const rms=Math.sqrt(ss/(2*N)),k=rms>0?Math.min(.2/rms,.95/mx):1;for(let i=0;i<N;i++){L[i]*=k;R[i]*=k}return [L,R]}
const KORN_CACHE=new Map();/* "name@sr" -> [L, R] */
function kornSrc(name,sr){const k=name+'@'+sr;let v=KORN_CACHE.get(k);if(!v){v=kornSrcBuild(name,sr);KORN_CACHE.set(k,v)}return v}
/* ---- the voice: one AudioWorklet node per note (the same steps as KornVoice in the C++ engine) ---- */
const KORN_WK=`const KB=globalThis.__kornBuf||(globalThis.__kornBuf=new Map());
const WT=new Float32Array(1025);for(let i=0;i<=1024;i++)WT[i]=.5-.5*Math.cos(2*Math.PI*i/1024);
class Load extends AudioWorkletProcessor{constructor(){super();this.port.onmessage=e=>{const d=e.data;if(d&&d.id)KB.set(d.id,{L:d.L,R:d.R,n:d.L.length})}}process(){return true}}
registerProcessor('blonda-korn-load',Load);
class V extends AudioWorkletProcessor{constructor(o){super();const p=o.processorOptions;this.p=p;this.x=(p.seed>>>0)||1;this.g=[];for(let i=0;i<32;i++)this.g.push({on:false,pos:0,inc:0,k:0,L:1,ws:0,gl:0,gr:0});
    this.env=0;this.rel=false;this.cd=0;this.ph=-1;this.yl=0;this.yr=0;this.done=false;this.off=p.off;this.port.onmessage=e=>{if(e.data&&e.data.off!=null)this.off=Math.min(this.off,e.data.off)}}
  rnd(){let x=this.x;x^=x<<13;x>>>=0;x^=x>>>17;x^=x<<5;x>>>=0;this.x=x;return x/4294967296}
  process(_,outs){const o=outs[0],oL=o[0],oR=o[1]||o[0],n=oL.length,p=this.p,B=KB.get(p.src);if(this.done)return false;
    if(!B){if(currentFrame>p.t0+sampleRate*2)return false;return true}
    const N=B.n,sL=B.L,sR=B.R;if(this.ph<0)this.ph=p.pos*N;
    for(let i=0;i<n;i++){const f=currentFrame+i;if(f<p.t0){oL[i]=0;if(oR!==oL)oR[i]=0;continue}
      if(!this.rel&&f>=this.off)this.rel=true;
      if(this.rel){this.env-=p.rd;if(this.env<=0){this.env=0;this.done=true;for(let z=i;z<n;z++){oL[z]=0;if(oR!==oL)oR[z]=0}break}}else if(this.env<1){this.env+=p.ad;if(this.env>1)this.env=1}
      if(this.cd<=0){const r0=this.rnd(),r1=this.rnd(),r2=this.rnd(),r3=this.rnd(),r4=this.rnd(),r5=this.rnd();this.cd+=p.iv*(.7+.6*r0);
        let s=null;for(const q of this.g)if(!q.on){s=q;break}
        if(s){let st=this.ph+(r1*2-1)*p.jit*N;st-=Math.floor(st/N)*N;const pj=(r2*2-1)*p.pj,up=r3<p.oct,bk=r4<p.rev,pn=(r5*2-1)*p.spread;
          const rate=p.kr*Math.pow(2,pj/12)*(up?2:1);s.on=true;s.pos=st;s.inc=bk?-rate:rate;s.k=0;s.L=p.gl;s.ws=1024/p.gl;s.gl=Math.sqrt(.5*(1-pn));s.gr=Math.sqrt(.5*(1+pn))}}
      this.cd-=1;let aL=0,aR=0;
      for(const q of this.g){if(!q.on)continue;const x=q.k*q.ws,xi=x|0,w=WT[xi]+(WT[xi+1]-WT[xi])*(x-xi);
        let ps=q.pos;ps-=Math.floor(ps/N)*N;const j=ps|0,fr=ps-j,j2=j+1<N?j+1:0;
        aL+=(sL[j]+(sL[j2]-sL[j])*fr)*w*q.gl;aR+=(sR[j]+(sR[j2]-sR[j])*fr)*w*q.gr;q.pos+=q.inc;if(++q.k>=q.L)q.on=false}
      this.ph+=p.sp;if(this.ph>=N||this.ph<0)this.ph-=Math.floor(this.ph/N)*N;
      const e=this.env*p.nm;this.yl+=p.la*(aL*e-this.yl);this.yr+=p.la*(aR*e-this.yr);oL[i]=this.yl;if(oR!==oL)oR[i]=this.yr}
    return !this.done}}
registerProcessor('blonda-korn',V);`;
/* the numbers a voice needs, from the knobs (the C++ engine computes the same in KornVoice::start) */
function kornPlan(E,sr,note,vel){const sz=kornN.size(E.size),gps=kornN.dens(E.dens),gl=Math.max(16,Math.round(sz*sr));
  return {pos:E.pos,gl,iv:sr/gps,jit:E.scat*.25,pj:E.pjit*E.pjit*7,oct:E.oct*.6,rev:E.rev,spread:E.spread,sp:kornN.speed(E.motion,E.frz),
    kr:E.key?Math.pow(2,(note-60)/12):1,nm:.6/Math.sqrt(Math.max(1,gps*sz))*(.25+.75*vel),la:1-Math.exp(-2*Math.PI*Math.min(kornN.tone(E.tone),sr*.45)/sr),
    ad:1/(kornN.att(E.att)*sr),rd:1/(kornN.rel(E.rel)*sr)}}
const KORN={ld:new WeakMap(),live:new Map(),seed:1};
/* the source's id: built-in "korn:<name>", or a sample from the library (its own id, the same one the C++ engine is sent) */
function kornSrcId(E){const s=String(E.src||'vox');return s.startsWith('smp:')?s.slice(4):'korn:'+(KORN_SRCS.some(x=>x[0]===s)?s:'vox')}
async function kornBufOf(E,sr){const s=String(E.src||'vox');if(s.startsWith('smp:')){const sm=SMP.get(s.slice(4));if(!sm)return null;const b=await ensureBuf(sm);if(!b)return null;
    if(b.sampleRate===sr)return [b.getChannelData(0),b.numberOfChannels>1?b.getChannelData(1):b.getChannelData(0)];
    const oc=new OfflineAudioContext(2,Math.max(1,Math.ceil(b.duration*sr)),sr),n=oc.createBufferSource();n.buffer=b;n.connect(oc.destination);n.start(0);const r=await oc.startRendering();return [r.getChannelData(0),r.getChannelData(1)]}
  return kornSrc(KORN_SRCS.some(x=>x[0]===s)?s:'vox',sr)}
/* the context's loader node and the sources it has been given */
function kornCtx(c){let m=KORN.ld.get(c);if(m)return m;m={ready:null,node:null,has:new Set(),busy:new Map()};KORN.ld.set(c,m);
  m.ready=wkLoad(c,'korn',KORN_WK).then(()=>{m.node=new AudioWorkletNode(c,'blonda-korn-load',{numberOfInputs:0,numberOfOutputs:1});return m}).catch(e=>{globalThis.__el&&globalThis.__el(e);m.err=e;return m});return m}
function kornFeed(c,E){const m=kornCtx(c),id=kornSrcId(E);if(m.has.has(id)||m.busy.has(id))return;
  m.busy.set(id,(async()=>{try{await m.ready;if(!m.node)return;const ch=await kornBufOf(E,c.sampleRate);if(!ch)return;
    m.node.port.postMessage({id,L:new Float32Array(ch[0]),R:new Float32Array(ch[1])});m.has.add(id)}catch(e){globalThis.__el&&globalThis.__el(e)}finally{m.busy.delete(id)}})())}
function kornVoice(id,t,v,p,out,note,len,vc){if(!out||!out.context||!out.context.audioWorklet)return;const c=out.context,E=engE('korn');kornFeed(c,E);const m=kornCtx(c);
  const ivs=Array.isArray(vc)&&vc.length?vc:[0],live=window.STX_LIVE!=null,lk=live?id+':'+window.STX_LIVE:null;
  const go=()=>{if(!m.node)return;const sr=c.sampleRate,t0=Math.max(t,c.currentTime),f0=Math.round(t0*sr),nodes=[];
    if(lk){const was=KORN.live.get(lk);if(was)was.forEach(x=>{try{x.port.postMessage({off:f0})}catch(_){globalThis.__el&&globalThis.__el(_)}})}
    ivs.forEach((iv,j)=>{const nn=note+iv+(p&&p.tune||0),P=kornPlan(E,sr,nn,v*(j?.8:1));
      P.src=kornSrcId(E);P.t0=f0;P.off=live?f0+Math.round(sr*600):f0+Math.round(Math.max(.02,len||.2)*sr);P.seed=(Math.imul(nn+1,2654435761)^Math.imul(KORN.seed++,40503))>>>0;
      let n;try{n=new AudioWorkletNode(c,'blonda-korn',{numberOfInputs:0,numberOfOutputs:1,outputChannelCount:[2],processorOptions:P})}catch(e){globalThis.__el&&globalThis.__el(e);return}
      n.connect(out);nodes.push(n);
      if(!live){const life=(P.off-P.t0)/sr+kornN.rel(E.rel)+(t0-c.currentTime)+1;setTimeout(()=>{try{n.disconnect()}catch(_){globalThis.__el&&globalThis.__el(_)}},life*1000)}});
    if(lk)KORN.live.set(lk,nodes)};
  if(m.node)go();else m.ready.then(go)}
window.kornVoice=kornVoice;
/* a key let go: the held voice starts its release (the keyboard calls SIMPLE.release for every voice it plays itself) */
{const rel=(trk,n,at)=>{const k=trk+':'+n,nodes=KORN.live.get(k);if(!nodes)return;KORN.live.delete(k);
    nodes.forEach(node=>{const c=node.context;try{node.port.postMessage({off:Math.round(Math.max(at||0,c.currentTime)*c.sampleRate)})}catch(e){globalThis.__el&&globalThis.__el(e)}
      setTimeout(()=>{try{node.disconnect()}catch(e){globalThis.__el&&globalThis.__el(e)}},(kornN.rel(engE('korn').rel)+Math.max(0,(at||0)-c.currentTime)+1)*1000)})};
  const hook=()=>{const S0=window.SIMPLE;if(!S0||S0.__korn)return !!(S0&&S0.__korn);const r0=S0.release;S0.release=function(trk,n,at){try{rel(trk,n,at)}catch(e){globalThis.__el&&globalThis.__el(e)}return r0?r0.apply(this,arguments):undefined};S0.__korn=1;return true};
  if(!hook()){let k=0;const tm=setInterval(()=>{if(hook()||++k>40)clearInterval(tm)},250)}}
/* the sources load as soon as the sound starts, so the first note is not silent */
{const _ia=initAudio;initAudio=function(){const fresh=!ctx;const r=_ia.apply(this,arguments);
  if(fresh&&ctx&&ctx.audioWorklet)try{kornCtx(ctx);if(TRACKS.some(t=>t.mel&&S.inst[t.id]==='korn'))kornFeed(ctx,engE('korn'))}catch(e){globalThis.__el&&globalThis.__el(e)}return r}}
window.KORN_API={WK:KORN_WK,DEF:KORN_DEF,SRCS:KORN_SRCS,SCN:KORN_SCN,N:kornN,src:kornSrc,srcId:kornSrcId,bufOf:kornBufOf,plan:kornPlan,feed:kornFeed};
/* ================= the KORN card: the sound around a circle with its grains, four pages of knobs, six scenes, dice, freeze ================= */
(()=>{const card=document.querySelector('.card[data-card="korn"]');if(!card)return;const body=card.querySelector('.kn-body');const E=()=>engE('korn');
  const PAGES=[['grain',[['pos','position'],['size','size'],['dens','density'],['scat','scatter']]],['motion',[['motion','motion'],['rev','reverse'],['pjit','pitch drift'],['spread','spread']]],
    ['colour',[['tone','tone'],['oct','octave up'],['att','attack'],['rel','release']]],['space',[['p:echo','echo'],['p:space','space'],['p:level','level'],['p:pan','pan']]]];
  const st={page:0,scn:-1,peaks:null,pkId:'',grains:[],last:0,ph:0};
  const fmt=k=>{const D=(ENG.korn.ps||[]).find(q=>q.k===k);return D&&D.f?D.f(E()[k]).join(' '):''};
  const trk=()=>{const t=TRACKS[synT];return t&&t.mel?t:null};
  body.innerHTML=`<div class="kn-head"><b class="kn-logo">KORN</b><span class="kn-nav"><button data-d="-1" aria-label="Previous scene">‹</button><b class="kn-scn" data-noi18n>—</b><button data-d="1" aria-label="Next scene">›</button></span>
      <span class="kn-acts"><button class="kn-dice" title="Dice: new grains, the same sound">DICE</button><button class="kn-frz" title="Freeze the place in the sound">FREEZE</button><button class="kn-key" title="Pitch follows the key">KEY</button></span></div>
    <div class="kn-ring"><canvas></canvas><div class="kn-mid"><b data-noi18n></b><small data-noi18n></small></div></div>
    <div class="kn-src"><small>SOURCE</small><div class="kn-srcs">${KORN_SRCS.map(s=>`<button data-s="${s[0]}" title="${s[2]}">${s[1]}</button>`).join('')}<button data-s="lib" class="kn-lib">SAMPLE…</button></div></div>
    <div class="kn-list" hidden></div>
    <div class="kn-tabs">${PAGES.map((p,i)=>`<button data-p="${i}">${p[0]}</button>`).join('')}</div>
    <div class="kn-knobs"></div>`;
  const cv=body.querySelector('canvas'),g2=cv.getContext('2d'),knobs=body.querySelector('.kn-knobs'),list=body.querySelector('.kn-list');
  /* a knob: drag up/down (or sideways), double-click for the start value */
  const val=k=>{if(k.startsWith('p:')){const t=trk(),P=t&&S.params[t.id];const c=k.slice(2);if(!P)return 0;const v=+P[c]||0;return c==='pan'?(v+1)/2:v}return +E()[k]||0};
  const setV=(k,v)=>{v=Math.max(0,Math.min(1,v));if(k.startsWith('p:')){const t=trk();if(!t||!S.params[t.id])return;const c=k.slice(2);let x=c==='pan'?v*2-1:v;if(c==='pan'&&Math.abs(x)<.03)x=0;S.params[t.id][c]=x;try{applyTrack(tIx(t.id))}catch(e){globalThis.__el&&globalThis.__el(e)}}
    else E()[k]=v;st.scn=-1;paint();try{save()}catch(e){globalThis.__el&&globalThis.__el(e)}};
  const defOf=k=>k.startsWith('p:')?(k==='p:pan'?.5:k==='p:level'?.6:k==='p:echo'?.1:.2):(KORN_DEF[k]!=null?KORN_DEF[k]:.5);
  function buildKnobs(){knobs.innerHTML=PAGES[st.page][1].map(([k,l])=>`<div class="kn-k" data-k="${k}"><svg viewBox="0 0 40 40"><circle class="tr" cx="20" cy="20" r="15"/><path class="ar"/><line class="nd" x1="20" y1="20" x2="20" y2="8"/></svg><small>${l}</small><b data-noi18n></b></div>`).join('');
    knobs.querySelectorAll('.kn-k').forEach(el=>{const k=el.dataset.k;
      if(typeof mlReg==='function')mlReg(el.querySelector('svg'),k.startsWith('p:')?null:{key:'e.korn.'+k,label:'korn · '+el.querySelector('small').textContent,min:0,max:1});
      let y0=0,x0=0,v0=0,id=null;
      el.addEventListener('pointerdown',e=>{if(e.button)return;id=e.pointerId;try{el.setPointerCapture(id)}catch(_){globalThis.__el&&globalThis.__el(_)}y0=e.clientY;x0=e.clientX;v0=val(k);el.classList.add('on');try{pushHist()}catch(_){globalThis.__el&&globalThis.__el(_)}e.preventDefault()});
      el.addEventListener('pointermove',e=>{if(e.pointerId!==id)return;const d=((y0-e.clientY)+(e.clientX-x0))/(e.shiftKey?600:160);setV(k,v0+d)});
      const up=e=>{if(e.pointerId!==id)return;id=null;el.classList.remove('on')};el.addEventListener('pointerup',up);el.addEventListener('pointercancel',up);
      el.addEventListener('dblclick',()=>setV(k,defOf(k)))})}
  function paintKnobs(){knobs.querySelectorAll('.kn-k').forEach(el=>{const k=el.dataset.k,v=val(k),a0=-135,a=a0+270*v,r=15,P=d=>[20+r*Math.sin(d*Math.PI/180),20-r*Math.cos(d*Math.PI/180)];
    const [x1,y1]=P(a0),[x2,y2]=P(a);el.querySelector('.ar').setAttribute('d',`M${x1.toFixed(2)} ${y1.toFixed(2)}A${r} ${r} 0 ${a-a0>180?1:0} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`);
    el.querySelector('.nd').setAttribute('transform',`rotate(${a.toFixed(1)} 20 20)`);
    let txt;if(k.startsWith('p:')){const c=k.slice(2);txt=c==='pan'?(Math.abs(v-.5)<.02?'C':(v<.5?'L':'R')+Math.round(Math.abs(v-.5)*200)):Math.round(v*100)+' %'}else txt=fmt(k);el.querySelector('b').textContent=txt})}
  function paint(){const e=E();body.querySelectorAll('.kn-srcs button').forEach(b=>b.classList.toggle('on',b.dataset.s==='lib'?String(e.src).startsWith('smp:'):b.dataset.s===e.src));
    body.querySelectorAll('.kn-tabs button').forEach(b=>b.classList.toggle('on',+b.dataset.p===st.page));
    body.querySelector('.kn-frz').classList.toggle('on',!!e.frz);body.querySelector('.kn-key').classList.toggle('on',!!e.key);
    const sc=KORN_SCN[st.scn];body.querySelector('.kn-scn').textContent=sc?sc[0]:'own';
    const nm=String(e.src).startsWith('smp:')?((SMP.get(String(e.src).slice(4))||{}).name||'sample'):e.src;
    body.querySelector('.kn-mid b').textContent=sc?sc[0]:'korn';body.querySelector('.kn-mid small').textContent=sc?sc[1]:nm;paintKnobs();peaks()}
  /* the source's outline around the ring (from the same buffer the voices play) */
  async function peaks(){const e=E(),id=kornSrcId(e);if(st.pkId===id)return;st.pkId=id;let ch=null;try{ch=await kornBufOf(e,(ctx&&ctx.sampleRate)||48000)}catch(_){globalThis.__el&&globalThis.__el(_)}
    if(!ch||st.pkId!==id)return;const L=ch[0],n=144,out=new Float32Array(n);let mx=0;for(let b=0;b<n;b++){let m=0;const a=Math.floor(b*L.length/n),z=Math.floor((b+1)*L.length/n);for(let i=a;i<z;i+=8){const v=Math.abs(L[i]);if(v>m)m=v}out[b]=m;mx=Math.max(mx,m)}
    for(let b=0;b<n;b++)out[b]/=mx||1;st.peaks=out}
  /* the picture: ring, the place (moving with motion), the grains around it; they flare up while the track sounds */
  const COL=['#E9C54A','#E8E6DC','#6FD0C5','#F2788E','#8CCBFF'];
  function frame(now){requestAnimationFrame(frame);if(!card.offsetParent||card.classList.contains('cl-off'))return;const dt=Math.min(.1,(now-(st.last||now))/1000);st.last=now;
    const w=cv.clientWidth|0,h=cv.clientHeight|0,dpr=Math.min(2,devicePixelRatio||1);if(!w||!h)return;if(cv.width!==w*dpr||cv.height!==h*dpr){cv.width=w*dpr;cv.height=h*dpr}
    const e=E(),c=g2,cx=w/2,cy=h/2,R=Math.min(w,h)*.42;c.setTransform(dpr,0,0,dpr,0,0);c.clearRect(0,0,w,h);
    const t=trk(),i=t?TRACKS.indexOf(t):-1,lv=i>=0&&typeof mxPk!=='undefined'&&mxPk[i]?Math.min(1,mxPk[i]*2.2):0;
    st.ph+=kornN.speed(e.motion,e.frz)*dt/3;st.ph-=Math.floor(st.ph);const place=(e.pos+st.ph)%1;
    c.strokeStyle='#2F3034';c.lineWidth=1;c.beginPath();c.arc(cx,cy,R,0,Math.PI*2);c.stroke();c.beginPath();c.arc(cx,cy,R*.62,0,Math.PI*2);c.stroke();
    if(st.peaks){const n=st.peaks.length;c.strokeStyle='rgba(232,230,220,.38)';c.lineWidth=1.4;c.beginPath();for(let b=0;b<n;b++){const a=b/n*Math.PI*2-Math.PI/2,v=st.peaks[b],r0=R*.66,r1=r0+v*R*.3;c.moveTo(cx+Math.cos(a)*r0,cy+Math.sin(a)*r0);c.lineTo(cx+Math.cos(a)*r1,cy+Math.sin(a)*r1)}c.stroke()}
    /* new grains, as many as the density says (fewer drawn when it is very dense) */
    const gps=Math.min(40,kornN.dens(e.dens))*(.15+lv);st.acc=(st.acc||0)+gps*dt;
    while(st.acc>=1){st.acc-=1;const j=(Math.random()*2-1)*e.scat*.25,up=Math.random()<e.oct*.6,bk=Math.random()<e.rev;st.grains.push({a:((place+j)%1+1)%1,life:0,len:Math.max(.12,Math.min(1.4,kornN.size(e.size)*2)),r:R*(.98+Math.random()*.1+(up?.12:0)),c:COL[bk?2:up?3:Math.random()<.5?0:1],d:bk?-1:1,sp:(Math.random()*2-1)*e.spread})}
    if(st.grains.length>160)st.grains.splice(0,st.grains.length-160);
    st.grains=st.grains.filter(g=>{g.life+=dt;const u=g.life/g.len;if(u>=1)return false;const a=g.a*Math.PI*2-Math.PI/2+g.d*u*kornN.size(e.size)*.4,al=Math.sin(Math.PI*u)*(.35+.65*lv),r=g.r+g.sp*R*.08;
      c.globalAlpha=al;c.strokeStyle=g.c;c.lineWidth=2;c.beginPath();c.moveTo(cx+Math.cos(a)*r,cy+Math.sin(a)*r);c.lineTo(cx+Math.cos(a)*(r+6+8*lv),cy+Math.sin(a)*(r+6+8*lv));c.stroke();return true});c.globalAlpha=1;
    const pa=place*Math.PI*2-Math.PI/2;c.strokeStyle='#F2C318';c.lineWidth=2;c.beginPath();c.moveTo(cx+Math.cos(pa)*R*.55,cy+Math.sin(pa)*R*.55);c.lineTo(cx+Math.cos(pa)*R*1.08,cy+Math.sin(pa)*R*1.08);c.stroke();
    c.fillStyle='#F2C318';c.beginPath();c.arc(cx+Math.cos(pa)*R*1.12,cy+Math.sin(pa)*R*1.12,3.5,0,Math.PI*2);c.fill()}
  requestAnimationFrame(frame);
  /* scenes, dice, freeze, key, the source */
  function load(p,i){const e=E();Object.assign(e,JSON.parse(JSON.stringify(KORN_DEF)),{src:e.src},p[2]||p[1]);st.scn=i==null?KORN_SCN.indexOf(p):i;if(ctx)kornFeed(ctx,e);paint();try{save()}catch(_){globalThis.__el&&globalThis.__el(_)}}
  window.__korn={pre:KORN_SCN.map(s=>[s[0],s[2]]),load:p=>{const i=KORN_SCN.findIndex(s=>s[0]===p[0]);if(i>=0)load(KORN_SCN[i],i)},paint};
  body.querySelectorAll('.kn-nav button').forEach(b=>b.onclick=()=>{const n=KORN_SCN.length,i=((st.scn<0?(+b.dataset.d>0?-1:0):st.scn)+(+b.dataset.d)+n)%n;try{pushHist()}catch(_){globalThis.__el&&globalThis.__el(_)}load(KORN_SCN[i],i)});
  body.querySelector('.kn-dice').onclick=()=>{try{pushHist()}catch(_){globalThis.__el&&globalThis.__el(_)}const e=E(),r=(a,b)=>a+Math.random()*(b-a);
    Object.assign(e,{pos:r(0,1),size:r(.15,.8),dens:r(.25,.8),scat:r(0,.7),spread:r(.2,1),pjit:r(0,.35),oct:Math.random()<.3?r(.1,.6):0,rev:r(0,.5),motion:r(.35,.7),tone:r(.45,.95)});st.scn=-1;paint();try{save()}catch(_){globalThis.__el&&globalThis.__el(_)}};
  body.querySelector('.kn-frz').onclick=()=>{E().frz=E().frz?0:1;paint();try{save()}catch(_){globalThis.__el&&globalThis.__el(_)}};
  body.querySelector('.kn-key').onclick=()=>{E().key=E().key?0:1;paint();try{save()}catch(_){globalThis.__el&&globalThis.__el(_)}};
  const pickSrc=s=>{try{pushHist()}catch(_){globalThis.__el&&globalThis.__el(_)}E().src=s;list.hidden=true;if(ctx)kornFeed(ctx,E());paint();try{save()}catch(_){globalThis.__el&&globalThis.__el(_)}};
  body.querySelector('.kn-srcs').addEventListener('click',ev=>{const b=ev.target.closest('button');if(!b)return;if(b.dataset.s!=='lib'){pickSrc(b.dataset.s);return}
    if(!list.hidden){list.hidden=true;return}const L=[...SMP.values()].filter(x=>x&&x.id).sort((a,b)=>(a.pack===b.pack?0:a.pack?1:-1)||String(a.name).localeCompare(String(b.name)));
    list.innerHTML=L.length?L.map(x=>`<button data-id="${x.id}" class="${E().src==='smp:'+x.id?'on':''}" data-noi18n>${String(x.name).replace(/[<>&]/g,'')}<small>${x.pack?(x.group||x.kind||''):'yours'}</small></button>`).join(''):'<small>No samples yet – add one in the sampler</small>';list.hidden=false});
  list.addEventListener('click',ev=>{const b=ev.target.closest('button[data-id]');if(b)pickSrc('smp:'+b.dataset.id)});
  body.querySelector('.kn-tabs').addEventListener('click',ev=>{const b=ev.target.closest('button');if(!b)return;st.page=+b.dataset.p;buildKnobs();paint()});
  buildKnobs();paint();
  /* knobs turned elsewhere (the full synth, MIDI, undo) show here too */
  setInterval(()=>{if(card.offsetParent&&!card.classList.contains('cl-off'))paintKnobs(),peaks()},400);
  const css=document.createElement('style');css.textContent=`
.card.korn .kn-body{display:flex;flex-direction:column;gap:10px;font-family:var(--f-mono);color:#E8E6DC}
.card.korn .kn-head{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.card.korn .kn-logo{font:700 15px var(--f-mono);letter-spacing:.14em;color:#F2C318}
.card.korn .kn-nav{display:flex;align-items:center;gap:4px;margin-left:4px}.card.korn .kn-nav b{min-width:5ch;text-align:center;font-size:11px;text-transform:uppercase;letter-spacing:.08em}
.card.korn button{height:26px;padding:0 9px;font:600 9.5px var(--f-mono);letter-spacing:.06em;color:#E8E6DC;background:#1E1F22;border:1px solid #34363A;border-radius:0;cursor:pointer}
.card.korn button.on{background:#F2C318;color:#141517;border-color:#F2C318}
.card.korn .kn-nav button{width:26px;padding:0}
.card.korn .kn-acts{display:flex;gap:4px;margin-left:auto}
.card.korn .kn-ring{position:relative;width:100%;aspect-ratio:1/1;max-height:340px;margin:0 auto}.card.korn .kn-ring canvas{width:100%;height:100%;display:block}
.card.korn .kn-mid{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;pointer-events:none;text-align:center}
.card.korn .kn-mid b{font:700 14px var(--f-mono);letter-spacing:.2em;text-transform:uppercase}.card.korn .kn-mid small{font-size:9px;color:#8A8A86;max-width:44%;margin-top:3px;line-height:1.3}
.card.korn .kn-src small,.card.korn .kn-k small{font-size:8.5px;letter-spacing:.12em;color:#8A8A86;text-transform:uppercase}
.card.korn .kn-srcs{display:flex;gap:4px;flex-wrap:wrap;margin-top:4px}.card.korn .kn-srcs button{text-transform:uppercase}
.card.korn .kn-list{display:flex;flex-direction:column;max-height:180px;overflow:auto;border:1px solid #34363A}
.card.korn .kn-list button{display:flex;justify-content:space-between;border:0;border-bottom:1px solid #26282B;height:28px;text-align:left;font-weight:500;text-transform:none}
.card.korn .kn-list button small{color:#8A8A86}.card.korn .kn-list>small{padding:10px;color:#8A8A86}
.card.korn .kn-tabs{display:grid;grid-template-columns:repeat(4,1fr);gap:4px}.card.korn .kn-tabs button{text-transform:uppercase}
.card.korn .kn-knobs{display:grid;grid-template-columns:repeat(4,1fr);gap:6px}
.card.korn .kn-k{display:flex;flex-direction:column;align-items:center;gap:2px;cursor:ns-resize;touch-action:none;user-select:none;-webkit-user-select:none}
.card.korn .kn-k svg{width:44px;height:44px}.card.korn .kn-k .tr{fill:none;stroke:#2F3034;stroke-width:3}.card.korn .kn-k .ar{fill:none;stroke:#F2C318;stroke-width:3}
.card.korn .kn-k .nd{stroke:#E8E6DC;stroke-width:2;stroke-linecap:round}.card.korn .kn-k.on .ar{stroke:#FFD43A}
.card.korn .kn-k b{font:500 10px var(--f-mono);font-variant-numeric:tabular-nums;white-space:nowrap}
.card.korn.cl-off{display:none}`;document.head.appendChild(css)})();
