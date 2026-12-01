/* ================= (v359) HALO – a granular instrument to play live (until v358 KORN). A sound (a built-in source or one of
   your samples) is cut into small grains that play over each other: where in the sound (position), how long each grain is (size),
   how many per second (density), how far they stray (scatter), sway (the place swinging back and forth), motion through the
   sound (or frozen), backwards, pitch drift, octave up, stereo spread, tone. PLAY lets the sound itself play (no keys needed);
   a finger on the ring sets where it plays (round = place, in/out = grain size). Keys play it too, pitched from the sound's key,
   which HALO hears by itself; FOLLOW makes the played sound follow the song's chords.
   Every voice reads the knobs as they move. The same steps run in the app's C++ engine (Core/include/blonda/halo.hpp): change
   both. The built-in sources are made here (seeded) and sent to the C++ engine like a sample ("halo:<name>"). ================= */
const HALO_DEF={src:'vox',pos:.3,size:.45,dens:.5,scat:.25,spread:.5,pjit:.08,oct:0,rev:.1,motion:.58,sway:0,swr:.4,tone:.8,att:.25,rel:.45,key:1,frz:0,fol:0,root:0,minor:0,trn:0,play:0,hold:0};
const HALO_SRCS=[['vox','vox','a choir that turns from a to o to e'],['glass','glass','struck glass and a soft tone'],['string','string','bowed strings that open up'],['air','air','wind and a faint whistle']];
/* the six scenes: a starting point each (the rest from HALO_DEF; the source, the key and PLAY stay) */
const HALO_SCN=[
 ['fog','slow and wide, long soft grains',{pos:.35,size:.72,dens:.62,scat:.35,spread:.8,pjit:.06,oct:0,rev:.15,motion:.54,sway:.2,swr:.2,tone:.62,att:.6,rel:.7}],
 ['sand','tiny bright specks scattered in space',{pos:.2,size:.12,dens:.82,scat:.7,spread:1,pjit:.35,oct:.25,rev:.3,motion:.6,sway:.1,swr:.6,tone:.92,att:.2,rel:.55}],
 ['tape','one place in the sound, worn and wobbly',{pos:.5,size:.5,dens:.45,scat:.08,spread:.25,pjit:.22,oct:0,rev:0,motion:.5,sway:.35,swr:.55,tone:.48,att:.1,rel:.35,frz:1}],
 ['shine','rising octaves, a shimmer above',{pos:.55,size:.58,dens:.6,scat:.3,spread:.7,pjit:.04,oct:.6,rev:.05,motion:.56,sway:.15,swr:.3,tone:.85,att:.45,rel:.8}],
 ['pulse','short grains in a steady stream',{pos:.1,size:.22,dens:.38,scat:.05,spread:.4,pjit:0,oct:0,rev:0,motion:.62,sway:0,swr:.4,tone:.75,att:.02,rel:.2}],
 ['tide','the place swings back and forth, half backwards',{pos:.4,size:.62,dens:.55,scat:.45,spread:.9,pjit:.12,oct:.1,rev:.5,motion:.5,sway:.7,swr:.35,tone:.7,att:.5,rel:.75}]];
/* the derived numbers (the worklet and the C++ engine compute the same) */
const haloN={size:v=>.01*Math.pow(100,v),dens:v=>2*Math.pow(50,v),speed:(v,frz)=>{if(frz)return 0;const s=(v-.5)*2;return s<0?-s*s:s*s},
  tone:v=>150*Math.pow(120,v),att:v=>.002+v*v*4,rel:v=>.02+v*v*8,swr:v=>.03*Math.pow(100,v),ref:r=>{r=((Math.round(r)%12)+12)%12;return 60+(r>5?r-12:r)}};
const HALO_NOTE=['C','C#','D','Eb','E','F','F#','G','Ab','A','Bb','B'];
function haloRng(seed){let x=(seed>>>0)||1;return ()=>{x^=x<<13;x>>>=0;x^=x>>>17;x^=x<<5;x>>>=0;return x/4294967296}}
function haloSrcBuild(name,sr){const N=Math.round(sr*3),L=new Float32Array(N),R=new Float32Array(N),T=N/sr,TW=Math.PI*2,rnd=haloRng(0x4B0E1+name.length*977);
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
const HALO_CACHE=new Map();/* "name@sr" -> [L, R] */
function haloSrc(name,sr){const k=name+'@'+sr;let v=HALO_CACHE.get(k);if(!v){v=haloSrcBuild(name,sr);HALO_CACHE.set(k,v)}return v}
/* ---- the voice: one AudioWorklet node per note, and one for PLAY (the same steps as HaloTrack in the C++ engine) ---- */
const HALO_WK=`const KB=globalThis.__haloBuf||(globalThis.__haloBuf=new Map());
const WT=new Float32Array(1025);for(let i=0;i<=1024;i++)WT[i]=.5-.5*Math.cos(2*Math.PI*i/1024);
class Load extends AudioWorkletProcessor{constructor(){super();this.port.onmessage=e=>{const d=e.data;if(d&&d.id)KB.set(d.id,{L:d.L,R:d.R,n:d.L.length})}}process(){return true}}
registerProcessor('blonda-halo-load',Load);
class V extends AudioWorkletProcessor{constructor(o){super();const p=o.processorOptions;this.o=p;this.E=p.E;this.x=(p.seed>>>0)||1;this.g=[];for(let i=0;i<32;i++)this.g.push({on:false,pos:0,inc:0,k:0,L:1,ws:0,gl:0,gr:0});
    this.env=0;this.rel=false;this.cd=0;this.ph=-1;this.lp=0;this.yl=0;this.yr=0;this.done=false;this.off=p.off;
    this.port.onmessage=e=>{const d=e.data;if(!d)return;if(d.off!=null)this.off=Math.min(this.off,d.off);if(d.E)this.E=d.E}}
  rnd(){let x=this.x;x^=x<<13;x>>>=0;x^=x>>>17;x^=x<<5;x>>>=0;this.x=x;return x/4294967296}
  plan(){const E=this.E,o=this.o,sr=sampleRate,sz=.01*Math.pow(100,E.size),gps=2*Math.pow(50,E.dens);let sp=0;if(!E.frz&&!E.hold){const s=(E.motion-.5)*2;sp=s<0?-s*s:s*s}
    let r=((Math.round(E.root||0)%12)+12)%12;const ref=60+(r>5?r-12:r);
    const kr=o.drone?(E.fol?Math.pow(2,(E.trn||0)/12):1):(E.key?Math.pow(2,(o.note-ref)/12):1);
    return {gl:Math.max(16,Math.round(sz*sr)),iv:sr/gps,jit:E.scat*.25,pj:E.pjit*E.pjit*7,oct:E.oct*.6,rev:E.rev,spread:E.spread,sp,kr,
      sw:E.sway*E.sway*.25,sf:.03*Math.pow(100,E.swr)/sr,nm:.6/Math.sqrt(Math.max(1,gps*sz))*(.25+.75*o.vel),la:1-Math.exp(-2*Math.PI*Math.min(150*Math.pow(120,E.tone),sr*.45)/sr),
      ad:1/((.002+E.att*E.att*4)*sr),rd:1/((.02+E.rel*E.rel*8)*sr),hold:!!E.hold,pos:E.pos}}
  process(_,outs){const o=outs[0],oL=o[0],oR=o[1]||o[0],n=oL.length,B=KB.get(this.o.src);if(this.done)return false;
    if(!B){if(currentFrame>this.o.t0+sampleRate*2)return false;return true}
    const N=B.n,sL=B.L,sR=B.R,p=this.plan();if(this.ph<0)this.ph=p.pos*N;
    for(let i=0;i<n;i++){const f=currentFrame+i;if(f<this.o.t0){oL[i]=0;if(oR!==oL)oR[i]=0;continue}
      if(!this.rel&&f>=this.off)this.rel=true;
      if(this.rel){this.env-=p.rd;if(this.env<=0){this.env=0;this.done=true;for(let z=i;z<n;z++){oL[z]=0;if(oR!==oL)oR[z]=0}break}}else if(this.env<1){this.env+=p.ad;if(this.env>1)this.env=1}
      if(p.hold)this.ph=p.pos*N;
      if(this.cd<=0){const r0=this.rnd(),r1=this.rnd(),r2=this.rnd(),r3=this.rnd(),r4=this.rnd(),r5=this.rnd();this.cd+=p.iv*(.7+.6*r0);
        let s=null;for(const q of this.g)if(!q.on){s=q;break}
        if(s){let st=this.ph+Math.sin(2*Math.PI*this.lp)*p.sw*N+(r1*2-1)*p.jit*N;st-=Math.floor(st/N)*N;const pj=(r2*2-1)*p.pj,up=r3<p.oct,bk=r4<p.rev,pn=(r5*2-1)*p.spread;
          const rate=p.kr*Math.pow(2,pj/12)*(up?2:1);s.on=true;s.pos=st;s.inc=bk?-rate:rate;s.k=0;s.L=p.gl;s.ws=1024/p.gl;s.gl=Math.sqrt(.5*(1-pn));s.gr=Math.sqrt(.5*(1+pn))}}
      this.cd-=1;let aL=0,aR=0;
      for(const q of this.g){if(!q.on)continue;const x=q.k*q.ws,xi=x|0,w=WT[xi]+(WT[xi+1]-WT[xi])*(x-xi);
        let ps=q.pos;ps-=Math.floor(ps/N)*N;const j=ps|0,fr=ps-j,j2=j+1<N?j+1:0;
        aL+=(sL[j]+(sL[j2]-sL[j])*fr)*w*q.gl;aR+=(sR[j]+(sR[j2]-sR[j])*fr)*w*q.gr;q.pos+=q.inc;if(++q.k>=q.L)q.on=false}
      if(!p.hold){this.ph+=p.sp;if(this.ph>=N||this.ph<0)this.ph-=Math.floor(this.ph/N)*N}
      this.lp+=p.sf;if(this.lp>=1)this.lp-=1;
      const e=this.env*p.nm;this.yl+=p.la*(aL*e-this.yl);this.yr+=p.la*(aR*e-this.yr);oL[i]=this.yl;if(oR!==oL)oR[i]=this.yr}
    return !this.done}}
registerProcessor('blonda-halo',V);`;
const HALO={ld:new WeakMap(),live:new Map(),nodes:new Set(),drone:new Map(),seed:1,lastE:''};
/* the knobs as the voices get them (a plain copy, so the worklet never sees the page's object) */
function haloSnap(E){const o={};for(const k in HALO_DEF)if(k!=='src')o[k]=+E[k]||0;return o}
/* the source's id: built-in "halo:<name>", or a sample from the library (its own id, the same one the C++ engine is sent) */
function haloSrcId(E){const s=String(E.src||'vox');return s.startsWith('smp:')?s.slice(4):'halo:'+(HALO_SRCS.some(x=>x[0]===s)?s:'vox')}
async function haloBufOf(E,sr){const s=String(E.src||'vox');if(s.startsWith('smp:')){const sm=SMP.get(s.slice(4));if(!sm)return null;const b=await ensureBuf(sm);if(!b)return null;
    if(b.sampleRate===sr)return [b.getChannelData(0),b.numberOfChannels>1?b.getChannelData(1):b.getChannelData(0)];
    const oc=new OfflineAudioContext(2,Math.max(1,Math.ceil(b.duration*sr)),sr),n=oc.createBufferSource();n.buffer=b;n.connect(oc.destination);n.start(0);const r=await oc.startRendering();return [r.getChannelData(0),r.getChannelData(1)]}
  return haloSrc(HALO_SRCS.some(x=>x[0]===s)?s:'vox',sr)}
/* ---- the sound's key: a chromagram of the first 30 s against the major and minor key profiles (Krumhansl) ---- */
function haloKeyOf(L,R,sr){const n=16384,hop=8192,len=Math.min(L.length,Math.floor(sr*30)),chroma=new Float64Array(12),re=new Float64Array(n),im=new Float64Array(n),win=new Float64Array(n);
  for(let i=0;i<n;i++)win[i]=.5-.5*Math.cos(2*Math.PI*i/n);
  const fft=()=>{for(let i=1,j=0;i<n;i++){let b=n>>1;for(;j&b;b>>=1)j^=b;j^=b;if(i<j){let t=re[i];re[i]=re[j];re[j]=t;t=im[i];im[i]=im[j];im[j]=t}}
    for(let s=2;s<=n;s<<=1){const a=-2*Math.PI/s,wr=Math.cos(a),wi=Math.sin(a);for(let k=0;k<n;k+=s){let cr=1,ci=0;for(let m=0;m<s/2;m++){const u=k+m,v=u+s/2,tr=re[v]*cr-im[v]*ci,ti=re[v]*ci+im[v]*cr;
      re[v]=re[u]-tr;im[v]=im[u]-ti;re[u]+=tr;im[u]+=ti;const nc=cr*wr-ci*wi;ci=cr*wi+ci*wr;cr=nc}}}};
  /* each note from C2 to C7 is scored with its own overtones (harmonic sum), so a chord's root gets the weight and not the overtones
     of the notes in it (a third's fifth harmonic would otherwise pull the key away) */
  const mag=new Float64Array(n/2),hz=m=>440*Math.pow(2,(m-69)/12);
  for(let s=0;s+n<=len;s+=hop){for(let i=0;i<n;i++){re[i]=(L[s+i]+R[s+i])*.5*win[i];im[i]=0}fft();for(let k=1;k<n/2;k++)mag[k]=Math.sqrt(re[k]*re[k]+im[k]*im[k]);
    for(let m=36;m<=96;m++){const f0=hz(m);let sal=0;for(let h=1;h<=6;h++){const fk=f0*h;if(fk>sr*.45)break;const a=Math.max(1,Math.floor(fk*.985*n/sr)),z=Math.min(n/2-1,Math.ceil(fk*1.015*n/sr));let mx=0;for(let k=a;k<=z;k++)if(mag[k]>mx)mx=mag[k];sal+=mx*Math.pow(.8,h-1)}
      chroma[m%12]+=sal*(m<60?1.3:1)}}
  const MA=[6.35,2.23,3.48,2.33,4.38,4.09,2.52,5.19,2.39,3.66,2.29,2.88],MI=[6.33,2.68,3.52,5.38,2.6,3.53,2.54,4.75,3.98,2.69,3.34,3.17];
  const corr=(P,r)=>{let sa=0,sb=0;for(let i=0;i<12;i++){sa+=chroma[i];sb+=P[i]}sa/=12;sb/=12;let num=0,da=0,db=0;for(let i=0;i<12;i++){const a=chroma[(i+r)%12]-sa,b=P[i]-sb;num+=a*b;da+=a*a;db+=b*b}return num/Math.sqrt(da*db||1)};
  let best={root:0,minor:0,c:-2};for(let r=0;r<12;r++){const a=corr(MA,r),b=corr(MI,r);if(a>best.c)best={root:r,minor:0,c:a};if(b>best.c)best={root:r,minor:1,c:b}}return best}
/* the context's loader node and the sources it has been given */
function haloCtx(c){let m=HALO.ld.get(c);if(m)return m;m={ready:null,node:null,has:new Set(),busy:new Map()};HALO.ld.set(c,m);
  m.ready=wkLoad(c,'halo',HALO_WK).then(()=>{m.node=new AudioWorkletNode(c,'blonda-halo-load',{numberOfInputs:0,numberOfOutputs:1});return m}).catch(e=>{globalThis.__el&&globalThis.__el(e);m.err=e;return m});return m}
function haloFeed(c,E){const m=haloCtx(c),id=haloSrcId(E);if(m.has.has(id)||m.busy.has(id))return m.busy.get(id)||Promise.resolve();
  const pr=(async()=>{try{await m.ready;if(!m.node)return;const ch=await haloBufOf(E,c.sampleRate);if(!ch)return;
    m.node.port.postMessage({id,L:new Float32Array(ch[0]),R:new Float32Array(ch[1])});m.has.add(id)}catch(e){globalThis.__el&&globalThis.__el(e)}finally{m.busy.delete(id)}})();m.busy.set(id,pr);return pr}
/* one voice node; drone = the PLAY voice (the sound itself, its own pitch, following the chords if FOLLOW is on) */
function haloNode(c,out,E,note,vel,t0,offF,drone){const sr=c.sampleRate,P={src:haloSrcId(E),E:haloSnap(E),note,vel,drone:!!drone,t0:Math.round(t0*sr),off:offF,seed:(Math.imul((note|0)+1,2654435761)^Math.imul(HALO.seed++,40503))>>>0};
  let n;try{n=new AudioWorkletNode(c,'blonda-halo',{numberOfInputs:0,numberOfOutputs:1,outputChannelCount:[2],processorOptions:P})}catch(e){globalThis.__el&&globalThis.__el(e);return null}
  n.connect(out);HALO.nodes.add(n);n._end=Infinity;return n}
function haloRetire(n,at){/* the node lets go at `at` (context seconds) and is dropped after its release */const c=n.context,E=engE('halo');try{n.port.postMessage({off:Math.round(Math.max(at,c.currentTime)*c.sampleRate)})}catch(e){globalThis.__el&&globalThis.__el(e)}
  n._end=Math.max(at,c.currentTime)+haloN.rel(E.rel)+.3;setTimeout(()=>{try{n.disconnect()}catch(e){globalThis.__el&&globalThis.__el(e)}HALO.nodes.delete(n)},(n._end-c.currentTime+.5)*1000)}
function haloVoice(id,t,v,p,out,note,len,vc){if(!out||!out.context||!out.context.audioWorklet)return;const c=out.context,E=engE('halo');haloFeed(c,E);const m=haloCtx(c);
  const ivs=Array.isArray(vc)&&vc.length?vc:[0],live=window.STX_LIVE!=null,lk=live?id+':'+window.STX_LIVE:null;
  const go=()=>{if(!m.node)return;const sr=c.sampleRate,t0=Math.max(t,c.currentTime),nodes=[];
    if(lk){const was=HALO.live.get(lk);if(was)was.forEach(x=>haloRetire(x,t0))}
    ivs.forEach((iv,j)=>{const nn=note+iv+(p&&p.tune||0),off=live?Math.round((t0+600)*sr):Math.round(t0*sr)+Math.round(Math.max(.02,len||.2)*sr);
      const n=haloNode(c,out,E,nn,v*(j?.8:1),t0,off,false);if(!n)return;nodes.push(n);if(!live)haloRetire(n,t0+Math.max(.02,len||.2))});
    if(lk)HALO.live.set(lk,nodes)};
  if(m.node)go();else m.ready.then(go)}
window.haloVoice=haloVoice;
/* a key let go: the held voice starts its release (the keyboard calls SIMPLE.release for every voice it plays itself) */
{const rel=(trk,n,at)=>{const k=trk+':'+n,nodes=HALO.live.get(k);if(!nodes)return;HALO.live.delete(k);nodes.forEach(x=>haloRetire(x,at||0))};
  const hook=()=>{const S0=window.SIMPLE;if(!S0)return false;if(S0.__halo)return true;const r0=S0.release;S0.release=function(trk,n,at){try{rel(trk,n,at)}catch(e){globalThis.__el&&globalThis.__el(e)}return r0?r0.apply(this,arguments):undefined};S0.__halo=1;return true};
  if(!hook()){let k=0;const tm=setInterval(()=>{if(hook()||++k>40)clearInterval(tm)},250)}}
/* PLAY: one voice per track that runs HALO, as long as PLAY is on (Native audio: the C++ engine starts its own from the same knob) */
function haloDrones(){const E=engE('halo'),want=!!E.play&&!(window.NATIVE&&NATIVE.on()),ids=new Set();
  if(want&&ctx)TRACKS.forEach((t,i)=>{if(t.mel&&S.inst[t.id]==='halo'&&A.ch[i])ids.add(i)});
  HALO.drone.forEach((n,i)=>{if(!ids.has(i)||n.context!==ctx){haloRetire(n,ctx?ctx.currentTime:0);HALO.drone.delete(i)}});
  if(!ids.size)return;const m=haloCtx(ctx);haloFeed(ctx,E);
  m.ready.then(()=>{ids.forEach(i=>{if(HALO.drone.has(i)||!engE('halo').play)return;const n=haloNode(ctx,A.ch[i].inp||A.ch[i].g,engE('halo'),haloN.ref(E.root),.85,ctx.currentTime+.01,Number.MAX_SAFE_INTEGER,true);if(n)HALO.drone.set(i,n)})})}
/* every voice gets the knobs as they change (the card, the full synth, MIDI, undo); the finger and PLAY also go to the C++ engine at once */
function haloPush(keys){const E=engE('halo'),s=JSON.stringify(haloSnap(E))+E.src;if(s===HALO.lastE&&!keys)return;HALO.lastE=s;const snap=haloSnap(E);
  HALO.nodes.forEach(n=>{try{n.port.postMessage({E:snap})}catch(e){globalThis.__el&&globalThis.__el(e)}});
  if(keys&&window.NATIVE&&NATIVE.on())keys.forEach(k=>{try{NATIVE.knob('e.halo.'+k,+E[k]||0)}catch(e){globalThis.__el&&globalThis.__el(e)}});
  try{haloDrones()}catch(e){globalThis.__el&&globalThis.__el(e)}}
/* FOLLOW: the PLAY voice moves with the song's chords (the Starter's chord on the current step), the smallest step from the sound's key */
function haloFollow(){const E=S.eng&&S.eng.halo;if(!E)return;let trn=0;
  if(E.fol){try{const c=stxChordAt(typeof gstep==='number'?gstep:0);if(c){const d=((c.r-(Math.round(E.root)||0))%12+12)%12;trn=d>6?d-12:d}}catch(e){globalThis.__el&&globalThis.__el(e)}}
  if(trn!==(+E.trn||0)){E.trn=trn;haloPush(['trn'])}}
setInterval(()=>{try{if(S.eng&&S.eng.halo){haloFollow();haloPush();haloDrones()}}catch(e){globalThis.__el&&globalThis.__el(e)}},40);
/* a project loads with PLAY off (it is something you start, not something a file starts) */
try{if(S.eng&&S.eng.halo){S.eng.halo.play=0;S.eng.halo.hold=0}}catch(e){globalThis.__el&&globalThis.__el(e)}
/* the sources load as soon as the sound starts, so the first note is not silent */
{const _ia=initAudio;initAudio=function(){const fresh=!ctx;const r=_ia.apply(this,arguments);
  if(fresh&&ctx&&ctx.audioWorklet)try{haloCtx(ctx);if(TRACKS.some(t=>t.mel&&S.inst[t.id]==='halo'))haloFeed(ctx,engE('halo'))}catch(e){globalThis.__el&&globalThis.__el(e)}return r}}
window.HALO_API={WK:HALO_WK,DEF:HALO_DEF,SRCS:HALO_SRCS,SCN:HALO_SCN,N:haloN,src:haloSrc,srcId:haloSrcId,bufOf:haloBufOf,snap:haloSnap,feed:haloFeed,keyOf:haloKeyOf,push:haloPush};
/* ================= the HALO card: the sound around a ring – touch it to play there (round = place, in/out = grain size), PLAY, FOLLOW,
   KEY, FREEZE, DICE, six scenes, the sound's key, four pages of knobs ================= */
(()=>{const card=document.querySelector('.card[data-card="halo"]');if(!card)return;const body=card.querySelector('.ha-body');const E=()=>engE('halo');
  const PAGES=[['grain',[['pos','position'],['size','size'],['dens','density'],['scat','scatter']]],['motion',[['motion','motion'],['sway','sway'],['swr','sway rate'],['rev','reverse']]],
    ['colour',[['pjit','pitch drift'],['oct','octave up'],['spread','spread'],['tone','tone']]],['space',[['p:echo','echo'],['p:space','space'],['att','attack'],['rel','release']]]];
  const st={page:0,scn:-1,peaks:null,pkId:'',dur:3,grains:[],last:0,ph:0,lp:0,finger:null,keyId:''};
  const fmt=k=>{const D=(ENG.halo.ps||[]).find(q=>q.k===k);return D&&D.f?D.f(E()[k]).join(' '):''};
  const trk=()=>{const t=TRACKS[synT];return t&&t.mel?t:null};
  body.innerHTML=`<div class="ha-head"><b class="ha-logo">HALO</b><span class="ha-nav"><button data-d="-1" aria-label="Previous scene">‹</button><b class="ha-scn" data-noi18n>—</b><button data-d="1" aria-label="Next scene">›</button></span>
      <span class="ha-acts"><button class="ha-play" title="Let the sound play by itself (touch the ring to choose where)">PLAY</button><button class="ha-fol" title="The played sound follows the song's chords">FOLLOW</button><button class="ha-key" title="Keys play it in tune (from the sound's key)">KEY</button><button class="ha-frz" title="Freeze the place in the sound">FREEZE</button><button class="ha-dice" title="Dice: new grains, the same sound">DICE</button></span></div>
    <div class="ha-ring"><canvas></canvas><div class="ha-mid"><b data-noi18n></b><small data-noi18n></small><i data-noi18n></i></div></div>
    <div class="ha-src"><small>SOURCE</small><div class="ha-srcs">${HALO_SRCS.map(s=>`<button data-s="${s[0]}" title="${s[2]}">${s[1]}</button>`).join('')}<button data-s="lib" class="ha-lib">SAMPLE…</button></div></div>
    <div class="ha-list" hidden></div>
    <div class="ha-tabs">${PAGES.map((p,i)=>`<button data-p="${i}">${p[0]}</button>`).join('')}</div>
    <div class="ha-knobs"></div>`;
  const ring=body.querySelector('.ha-ring'),cv=body.querySelector('canvas'),g2=cv.getContext('2d'),knobs=body.querySelector('.ha-knobs'),list=body.querySelector('.ha-list');
  const save0=()=>{try{save()}catch(e){globalThis.__el&&globalThis.__el(e)}},hist=()=>{try{pushHist()}catch(e){globalThis.__el&&globalThis.__el(e)}};
  /* a knob: drag up/down (or sideways), double-click for the start value */
  const val=k=>{if(k.startsWith('p:')){const t=trk(),P=t&&S.params[t.id];return P?(+P[k.slice(2)]||0):0}return +E()[k]||0};
  const setV=(k,v)=>{v=Math.max(0,Math.min(1,v));if(k.startsWith('p:')){const t=trk();if(!t||!S.params[t.id])return;S.params[t.id][k.slice(2)]=v;try{applyTrack(tIx(t.id))}catch(e){globalThis.__el&&globalThis.__el(e)}}
    else{E()[k]=v;haloPush([k])}st.scn=-1;paint();save0()};
  const defOf=k=>k.startsWith('p:')?(k==='p:echo'?.1:.2):(HALO_DEF[k]!=null?HALO_DEF[k]:.5);
  function buildKnobs(){knobs.innerHTML=PAGES[st.page][1].map(([k,l])=>`<div class="ha-k" data-k="${k}"><svg viewBox="0 0 40 40"><circle class="tr" cx="20" cy="20" r="15"/><path class="ar"/><line class="nd" x1="20" y1="20" x2="20" y2="8"/></svg><small>${l}</small><b data-noi18n></b></div>`).join('');
    knobs.querySelectorAll('.ha-k').forEach(el=>{const k=el.dataset.k;
      if(typeof mlReg==='function'&&!k.startsWith('p:'))mlReg(el.querySelector('svg'),{key:'e.halo.'+k,label:'halo · '+el.querySelector('small').textContent,min:0,max:1});
      let y0=0,x0=0,v0=0,id=null;
      el.addEventListener('pointerdown',e=>{if(e.button)return;id=e.pointerId;try{el.setPointerCapture(id)}catch(_){globalThis.__el&&globalThis.__el(_)}y0=e.clientY;x0=e.clientX;v0=val(k);el.classList.add('on');hist();e.preventDefault()});
      el.addEventListener('pointermove',e=>{if(e.pointerId!==id)return;setV(k,v0+((y0-e.clientY)+(e.clientX-x0))/(e.shiftKey?600:160))});
      const up=e=>{if(e.pointerId!==id)return;id=null;el.classList.remove('on')};el.addEventListener('pointerup',up);el.addEventListener('pointercancel',up);
      el.addEventListener('dblclick',()=>setV(k,defOf(k)))})}
  function paintKnobs(){knobs.querySelectorAll('.ha-k').forEach(el=>{const k=el.dataset.k,v=val(k),a0=-135,a=a0+270*v,r=15,P=d=>[20+r*Math.sin(d*Math.PI/180),20-r*Math.cos(d*Math.PI/180)];
    const [x1,y1]=P(a0),[x2,y2]=P(a);el.querySelector('.ar').setAttribute('d',`M${x1.toFixed(2)} ${y1.toFixed(2)}A${r} ${r} 0 ${a-a0>180?1:0} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`);
    el.querySelector('.nd').setAttribute('transform',`rotate(${a.toFixed(1)} 20 20)`);el.querySelector('b').textContent=k.startsWith('p:')?Math.round(v*100)+' %':fmt(k)})}
  const keyTxt=()=>{const e=E();return HALO_NOTE[((Math.round(e.root)||0)%12+12)%12]+(e.minor?' minor':' major')};
  function paint(){const e=E();body.querySelectorAll('.ha-srcs button').forEach(b=>b.classList.toggle('on',b.dataset.s==='lib'?String(e.src).startsWith('smp:'):b.dataset.s===e.src));
    body.querySelectorAll('.ha-tabs button').forEach(b=>b.classList.toggle('on',+b.dataset.p===st.page));
    [['ha-play','play'],['ha-fol','fol'],['ha-key','key'],['ha-frz','frz']].forEach(([c,k])=>body.querySelector('.'+c).classList.toggle('on',!!e[k]));
    const sc=HALO_SCN[st.scn];body.querySelector('.ha-scn').textContent=sc?sc[0]:'own';
    const nm=String(e.src).startsWith('smp:')?((SMP.get(String(e.src).slice(4))||{}).name||'sample'):e.src;
    body.querySelector('.ha-mid b').textContent=sc?sc[0]:'halo';body.querySelector('.ha-mid small').textContent=nm;
    body.querySelector('.ha-mid i').textContent='key '+keyTxt()+(e.fol?' · follows the chords':'');paintKnobs();peaks()}
  /* the source's outline around the ring, its length (for the moving place) and its key */
  async function peaks(){const e=E(),id=haloSrcId(e);if(st.pkId===id)return;st.pkId=id;let ch=null;const sr=(ctx&&ctx.sampleRate)||48000;try{ch=await haloBufOf(e,sr)}catch(_){globalThis.__el&&globalThis.__el(_)}
    if(!ch||st.pkId!==id)return;const L=ch[0],n=144,out=new Float32Array(n);let mx=0;for(let b=0;b<n;b++){let m=0;const a=Math.floor(b*L.length/n),z=Math.floor((b+1)*L.length/n);for(let i=a;i<z;i+=8){const v=Math.abs(L[i]);if(v>m)m=v}out[b]=m;mx=Math.max(mx,m)}
    for(let b=0;b<n;b++)out[b]/=mx||1;st.peaks=out;st.dur=L.length/sr;
    /* the key: the built-in sources are made in C; a sample is heard (once per sample) */
    if(st.keyId!==id){st.keyId=id;const k=String(e.src).startsWith('smp:')?haloKeyOf(ch[0],ch[1],sr):{root:0,minor:0};if((+e.root||0)!==k.root||(+e.minor||0)!==k.minor){e.root=k.root;e.minor=k.minor;haloPush(['root']);save0()}paint()}}
  /* the picture: ring, the place (moving, swaying, or under the finger), the grains around it; they flare up while it sounds */
  const COL=['#E9C54A','#E8E6DC','#6FD0C5','#F2788E','#8CCBFF'];
  function frame(now){requestAnimationFrame(frame);if(!card.offsetParent||card.classList.contains('cl-off'))return;const dt=Math.min(.1,(now-(st.last||now))/1000);st.last=now;
    const w=cv.clientWidth|0,h=cv.clientHeight|0,dpr=Math.min(2,devicePixelRatio||1);if(!w||!h)return;if(cv.width!==w*dpr||cv.height!==h*dpr){cv.width=w*dpr;cv.height=h*dpr}
    const e=E(),c=g2,cx=w/2,cy=h/2,R=Math.min(w,h)*.42;c.setTransform(dpr,0,0,dpr,0,0);c.clearRect(0,0,w,h);
    const t=trk(),i=t?TRACKS.indexOf(t):-1,lv=Math.max(e.play?.6:0,i>=0&&typeof mxPk!=='undefined'&&mxPk[i]?Math.min(1,mxPk[i]*2.2):0);
    if(e.hold){st.ph=0}else{st.ph+=haloN.speed(e.motion,e.frz)*dt/Math.max(.2,st.dur);st.ph-=Math.floor(st.ph)}st.lp+=haloN.swr(e.swr)*dt;st.lp-=Math.floor(st.lp);
    const place=((e.pos+st.ph+Math.sin(2*Math.PI*st.lp)*e.sway*e.sway*.25)%1+1)%1;
    c.strokeStyle='#2F3034';c.lineWidth=1;c.beginPath();c.arc(cx,cy,R,0,Math.PI*2);c.stroke();c.beginPath();c.arc(cx,cy,R*.62,0,Math.PI*2);c.stroke();
    if(st.peaks){const n=st.peaks.length;c.strokeStyle='rgba(232,230,220,.38)';c.lineWidth=1.4;c.beginPath();for(let b=0;b<n;b++){const a=b/n*Math.PI*2-Math.PI/2,v=st.peaks[b],r0=R*.66,r1=r0+v*R*.3;c.moveTo(cx+Math.cos(a)*r0,cy+Math.sin(a)*r0);c.lineTo(cx+Math.cos(a)*r1,cy+Math.sin(a)*r1)}c.stroke()}
    const gps=Math.min(40,haloN.dens(e.dens))*(.15+lv);st.acc=(st.acc||0)+gps*dt;
    while(st.acc>=1){st.acc-=1;const j=(Math.random()*2-1)*e.scat*.25,up=Math.random()<e.oct*.6,bk=Math.random()<e.rev;st.grains.push({a:((place+j)%1+1)%1,life:0,len:Math.max(.12,Math.min(1.4,haloN.size(e.size)*2)),r:R*(.98+Math.random()*.1+(up?.12:0)),c:COL[bk?2:up?3:Math.random()<.5?0:1],d:bk?-1:1,sp:(Math.random()*2-1)*e.spread})}
    if(st.grains.length>160)st.grains.splice(0,st.grains.length-160);
    st.grains=st.grains.filter(g=>{g.life+=dt;const u=g.life/g.len;if(u>=1)return false;const a=g.a*Math.PI*2-Math.PI/2+g.d*u*haloN.size(e.size)*.4/Math.max(.2,st.dur),al=Math.sin(Math.PI*u)*(.35+.65*lv),r=g.r+g.sp*R*.08;
      c.globalAlpha=al;c.strokeStyle=g.c;c.lineWidth=2;c.beginPath();c.moveTo(cx+Math.cos(a)*r,cy+Math.sin(a)*r);c.lineTo(cx+Math.cos(a)*(r+6+8*lv),cy+Math.sin(a)*(r+6+8*lv));c.stroke();return true});c.globalAlpha=1;
    const pa=place*Math.PI*2-Math.PI/2;c.strokeStyle='#F2C318';c.lineWidth=2;c.beginPath();c.moveTo(cx+Math.cos(pa)*R*.55,cy+Math.sin(pa)*R*.55);c.lineTo(cx+Math.cos(pa)*R*1.08,cy+Math.sin(pa)*R*1.08);c.stroke();
    c.fillStyle='#F2C318';c.beginPath();c.arc(cx+Math.cos(pa)*R*1.12,cy+Math.sin(pa)*R*1.12,3.5,0,Math.PI*2);c.fill();
    if(st.finger){c.strokeStyle='#F2C318';c.lineWidth=1.5;c.beginPath();c.arc(st.finger.x,st.finger.y,14,0,Math.PI*2);c.stroke();c.globalAlpha=.25;c.fillStyle='#F2C318';c.beginPath();c.arc(st.finger.x,st.finger.y,14,0,Math.PI*2);c.fill();c.globalAlpha=1}}
  requestAnimationFrame(frame);
  /* the finger on the ring: round = where in the sound, from the middle out = grain size (small in the middle) */
  {let pid=null;const at=ev=>{const r=cv.getBoundingClientRect(),x=ev.clientX-r.left,y=ev.clientY-r.top,cx=r.width/2,cy=r.height/2,R=Math.min(r.width,r.height)*.42;
      const a=Math.atan2(y-cy,x-cx)+Math.PI/2,pos=((a/(2*Math.PI))%1+1)%1,d=Math.min(1,Math.hypot(x-cx,y-cy)/(R*1.1));st.finger={x,y};const e=E();e.pos=pos;e.size=.05+d*.85;e.hold=1;st.scn=-1;haloPush(['pos','size','hold'])};
    cv.addEventListener('pointerdown',ev=>{if(ev.button)return;pid=ev.pointerId;try{cv.setPointerCapture(pid)}catch(_){globalThis.__el&&globalThis.__el(_)}hist();at(ev);paintKnobs();ev.preventDefault()});
    cv.addEventListener('pointermove',ev=>{if(ev.pointerId!==pid)return;at(ev);paintKnobs()});
    const up=ev=>{if(ev.pointerId!==pid)return;pid=null;st.finger=null;const e=E();e.hold=0;st.ph=0;haloPush(['hold']);paint();save0()};cv.addEventListener('pointerup',up);cv.addEventListener('pointercancel',up)}
  /* scenes, dice, the switches, the source */
  function load(p,i){const e=E(),keep={src:e.src,root:e.root,minor:e.minor,play:e.play,fol:e.fol,key:e.key,trn:e.trn};Object.assign(e,JSON.parse(JSON.stringify(HALO_DEF)),p[2]||p[1],keep);
    st.scn=i==null?HALO_SCN.indexOf(p):i;haloPush(Object.keys(HALO_DEF).filter(k=>k!=='src'));paint();save0()}
  window.__halo={pre:HALO_SCN.map(s=>[s[0],s[2]]),load:p=>{const i=HALO_SCN.findIndex(s=>s[0]===p[0]);if(i>=0)load(HALO_SCN[i],i)},paint};
  body.querySelectorAll('.ha-nav button').forEach(b=>b.onclick=()=>{const n=HALO_SCN.length,i=((st.scn<0?(+b.dataset.d>0?-1:0):st.scn)+(+b.dataset.d)+n)%n;hist();load(HALO_SCN[i],i)});
  body.querySelector('.ha-dice').onclick=()=>{hist();const e=E(),r=(a,b)=>a+Math.random()*(b-a);
    Object.assign(e,{pos:r(0,1),size:r(.15,.8),dens:r(.25,.8),scat:r(0,.7),spread:r(.2,1),pjit:r(0,.35),oct:Math.random()<.3?r(.1,.6):0,rev:r(0,.5),motion:r(.38,.66),sway:Math.random()<.5?r(.1,.7):0,swr:r(.15,.7),tone:r(.45,.95)});
    st.scn=-1;haloPush(['pos','size','dens','scat','spread','pjit','oct','rev','motion','sway','swr','tone']);paint();save0()};
  const tog=k=>()=>{if(k==='play')initAudio();const e=E();e[k]=e[k]?0:1;if(k==='play'&&e.play&&ctx)ctx.resume();haloPush([k]);paint();if(k!=='play')save0()};
  body.querySelector('.ha-play').onclick=tog('play');body.querySelector('.ha-fol').onclick=tog('fol');body.querySelector('.ha-key').onclick=tog('key');body.querySelector('.ha-frz').onclick=tog('frz');
  const pickSrc=s=>{hist();E().src=s;list.hidden=true;if(ctx)haloFeed(ctx,E());haloPush(['root']);paint();save0()};
  body.querySelector('.ha-srcs').addEventListener('click',ev=>{const b=ev.target.closest('button');if(!b)return;if(b.dataset.s!=='lib'){pickSrc(b.dataset.s);return}
    if(!list.hidden){list.hidden=true;return}const L=[...SMP.values()].filter(x=>x&&x.id).sort((a,b)=>(a.pack===b.pack?0:a.pack?1:-1)||String(a.name).localeCompare(String(b.name)));
    list.innerHTML=L.length?L.map(x=>`<button data-id="${x.id}" class="${E().src==='smp:'+x.id?'on':''}" data-noi18n>${String(x.name).replace(/[<>&]/g,'')}<small>${x.pack?(x.group||x.kind||''):'yours'}</small></button>`).join(''):'<small>No samples yet – add one in the sampler</small>';list.hidden=false});
  list.addEventListener('click',ev=>{const b=ev.target.closest('button[data-id]');if(b)pickSrc('smp:'+b.dataset.id)});
  body.querySelector('.ha-tabs').addEventListener('click',ev=>{const b=ev.target.closest('button');if(!b)return;st.page=+b.dataset.p;buildKnobs();paint()});
  buildKnobs();paint();
  /* knobs turned elsewhere (the full synth, MIDI, undo) show here too */
  setInterval(()=>{if(card.offsetParent&&!card.classList.contains('cl-off')){paintKnobs();peaks();const e=E();[['ha-play','play'],['ha-fol','fol']].forEach(([c,k])=>body.querySelector('.'+c).classList.toggle('on',!!e[k]))}},400);
  const css=document.createElement('style');css.textContent=`
.card.halo .ha-body{display:flex;flex-direction:column;gap:10px;font-family:var(--f-mono);color:#E8E6DC}
.card.halo .ha-head{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.card.halo .ha-logo{font:700 15px var(--f-mono);letter-spacing:.14em;color:#F2C318}
.card.halo .ha-nav{display:flex;align-items:center;gap:4px;margin-left:4px}.card.halo .ha-nav b{min-width:5ch;text-align:center;font-size:11px;text-transform:uppercase;letter-spacing:.08em}
.card.halo button{height:26px;padding:0 9px;font:600 9.5px var(--f-mono);letter-spacing:.06em;color:#E8E6DC;background:#1E1F22;border:1px solid #34363A;border-radius:0;cursor:pointer}
.card.halo button.on{background:#F2C318;color:#141517;border-color:#F2C318}
.card.halo .ha-nav button{width:26px;padding:0}
.card.halo .ha-acts{display:flex;gap:4px;margin-left:auto;flex-wrap:wrap}
.card.halo .ha-play{min-width:58px}.card.halo .ha-play.on{background:#E8E6DC;border-color:#E8E6DC}
.card.halo .ha-ring{position:relative;width:100%;aspect-ratio:1/1;max-height:340px;margin:0 auto}.card.halo .ha-ring canvas{width:100%;height:100%;display:block;touch-action:none;cursor:crosshair}
.card.halo .ha-mid{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;pointer-events:none;text-align:center}
.card.halo .ha-mid b{font:700 14px var(--f-mono);letter-spacing:.2em;text-transform:uppercase}.card.halo .ha-mid small{font-size:9px;color:#8A8A86;max-width:44%;margin-top:3px;line-height:1.3}
.card.halo .ha-mid i{font-style:normal;font-size:9px;color:#E9C54A;margin-top:4px;max-width:46%;line-height:1.3}
.card.halo .ha-src small,.card.halo .ha-k small{font-size:8.5px;letter-spacing:.12em;color:#8A8A86;text-transform:uppercase}
.card.halo .ha-srcs{display:flex;gap:4px;flex-wrap:wrap;margin-top:4px}.card.halo .ha-srcs button{text-transform:uppercase}
.card.halo .ha-list{display:flex;flex-direction:column;max-height:180px;overflow:auto;border:1px solid #34363A}
.card.halo .ha-list button{display:flex;justify-content:space-between;border:0;border-bottom:1px solid #26282B;height:28px;text-align:left;font-weight:500;text-transform:none}
.card.halo .ha-list button small{color:#8A8A86}.card.halo .ha-list>small{padding:10px;color:#8A8A86}
.card.halo .ha-tabs{display:grid;grid-template-columns:repeat(4,1fr);gap:4px}.card.halo .ha-tabs button{text-transform:uppercase}
.card.halo .ha-knobs{display:grid;grid-template-columns:repeat(4,1fr);gap:6px}
.card.halo .ha-k{display:flex;flex-direction:column;align-items:center;gap:2px;cursor:ns-resize;touch-action:none;user-select:none;-webkit-user-select:none}
.card.halo .ha-k svg{width:44px;height:44px}.card.halo .ha-k .tr{fill:none;stroke:#2F3034;stroke-width:3}.card.halo .ha-k .ar{fill:none;stroke:#F2C318;stroke-width:3}
.card.halo .ha-k .nd{stroke:#E8E6DC;stroke-width:2;stroke-linecap:round}.card.halo .ha-k.on .ar{stroke:#FFD43A}
.card.halo .ha-k b{font:500 10px var(--f-mono);font-variant-numeric:tabular-nums;white-space:nowrap}
.card.halo.cl-off{display:none}`;document.head.appendChild(css)})();
