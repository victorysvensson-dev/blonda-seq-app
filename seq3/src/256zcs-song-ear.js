/* ===== (v459) the song ear: a whole song in, its parts out (for the assistant, 256zb) ==================================
   A song dropped in the library (any length, drag it in as before: importFiles) or made in Suno is read here, free and
   on the device:
   - tempo and beat grid: an onset envelope (spectral flux), its autocorrelation for the tempo (70–180 bpm, a soft pull
     towards 120), then a fine search of tempo and phase over the whole song (produced and Suno songs keep one tempo); the
     downbeat is the beat of four where the low end (kick) and the changes land.
   - bars: loudness, low / high energy and a chroma per bar; sections from a novelty curve over the bars (a checkerboard
     kernel on the bar-to-bar similarity), snapped to 4 bars, named by their energy (intro, build, drop/chorus, break, outro).
   - loops: stretches of 4 or 8 bars that repeat (the next 4/8 bars sound the same) and keep a steady level – the parts a
     song can be rebuilt from.
   - cut(): bars of the song (or of a stem) become a new library loop at the song's tempo; a loop slot plays it in the
     project's tempo as every loop does (153, time-stretched with the pitch kept) and the native engine gets it as any
     library sample (234c).
   - drums(): kick, snare / clap and hats per 16th step from the bands of the song (or a drum stem: cleaner), written by the
     assistant into drum tracks (one bar per pattern, A–D).
   - similar(): the sound of one hit (the loudest kick, snare or hat in the bars) compared with the library's one-shots
     (band energies and how fast they fall): the closest ones, which the assistant can load on a drum track (S.dk 'smp:').
   Thought through before building: nothing in the project changes here; the assistant's tools write (loop slot, drum steps,
   drum sound, tempo), inside its one undo step. A new loop is a library sample like an imported one (saved in the library,
   synced as before), so saved projects and the native engine need nothing new. Stems from a model on the device come later
   (they will be library samples too, so everything here works on them unchanged).
   ============================================================================================================================ */
(function songEar(){
  const NN=['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
  function fft(re,im){const n=re.length;for(let i=1,j=0;i<n;i++){let b=n>>1;for(;j&b;b>>=1)j^=b;j^=b;if(i<j){let t=re[i];re[i]=re[j];re[j]=t;t=im[i];im[i]=im[j];im[j]=t}}
    for(let len=2;len<=n;len<<=1){const a=-2*Math.PI/len,wr=Math.cos(a),wi=Math.sin(a);for(let i=0;i<n;i+=len){let cr=1,ci=0;for(let j=0;j<len/2;j++){const k=i+j,l=k+len/2,tr=re[l]*cr-im[l]*ci,ti=re[l]*ci+im[l]*cr;
      re[l]=re[k]-tr;im[l]=im[k]-ti;re[k]+=tr;im[k]+=ti;const nr=cr*wr-ci*wi;ci=cr*wi+ci*wr;cr=nr}}}}
  const hann=N=>{const w=new Float32Array(N);for(let i=0;i<N;i++)w[i]=.5-.5*Math.cos(2*Math.PI*i/(N-1));return w};
  /* mono at about 22 kHz */
  function mono(buf){const ch=buf.numberOfChannels,sr=buf.sampleRate,d=sr>30000?2:1,n=Math.floor(buf.length/d),x=new Float32Array(n);
    for(let c=0;c<ch;c++){const s=buf.getChannelData(c);for(let i=0;i<n;i++){let v=0;for(let k=0;k<d;k++)v+=s[i*d+k];x[i]+=v/(d*ch)}}return {x,sr:sr/d}}
  const tick=()=>new Promise(r=>setTimeout(r,0));

  /* frames: flux per band (low = kick, mid = snare body, high = hats), the whole-band flux, rms and a chroma */
  const N=1024,H=256,W=hann(N);
  async function frames(x,sr){const nf=Math.max(1,Math.floor((x.length-N)/H)),bk=f=>Math.round(f*N/sr);
    const B={lo:[bk(30),bk(140)],mid:[bk(160),bk(400)],sn:[bk(1500),bk(5000)],hi:[bk(6000),Math.min(N/2-1,bk(14000))]};
    const F={all:new Float32Array(nf),lo:new Float32Array(nf),mid:new Float32Array(nf),sn:new Float32Array(nf),hi:new Float32Array(nf),rms:new Float32Array(nf),
      elo:new Float32Array(nf),ehi:new Float32Array(nf),chroma:new Float32Array(nf*12)};
    const pc=new Int16Array(N/2).fill(-1);for(let k=1;k<N/2;k++){const f=k*sr/N;if(f>=60&&f<=2000)pc[k]=((Math.round(12*Math.log2(f/440))+69)%12+12)%12}
    const re=new Float32Array(N),im=new Float32Array(N);let prev=new Float32Array(N/2),cur=new Float32Array(N/2);
    for(let f=0;f<nf;f++){const at=f*H;let e=0;for(let i=0;i<N;i++){const v=x[at+i]||0;re[i]=v*W[i];im[i]=0;e+=v*v}fft(re,im);F.rms[f]=Math.sqrt(e/N);
      let a=0,lo=0,mi=0,sn=0,hi=0,el=0,eh=0;for(let k=1;k<N/2;k++){const m=Math.log1p(40*Math.hypot(re[k],im[k]));cur[k]=m;const d=m-prev[k];const df=d>0?d:0;a+=df;
        if(k>=B.lo[0]&&k<=B.lo[1]){lo+=df;el+=m}else if(k>=B.mid[0]&&k<=B.mid[1])mi+=df;else if(k>=B.sn[0]&&k<=B.sn[1])sn+=df;else if(k>=B.hi[0]&&k<=B.hi[1]){hi+=df;eh+=m}
        if(pc[k]>=0)F.chroma[f*12+pc[k]]+=m}
      F.all[f]=a;F.lo[f]=lo;F.mid[f]=mi;F.sn[f]=sn;F.hi[f]=hi;F.elo[f]=el;F.ehi[f]=eh;const t=prev;prev=cur;cur=t;if((f&2047)===2047)await tick()}
    return {F,nf,fps:sr/H}}

  /* tempo: a comb over the whole onset envelope for every tempo from 70 to 180 bpm (the mean onset at the beats, at the best
     phase), with a soft pull towards 120; then finer around the winner. (v460: the autocorrelation it replaced picked a wrong
     tempo on a 40 s excerpt; the comb picks the right one on whole songs and excerpts alike.) */
  function tempo(env,fps){const n=env.length,m=new Float32Array(n);let mu=0;for(let i=0;i<n;i++)mu+=env[i];mu/=n;let mp=0;for(let i=0;i<n;i++){m[i]=Math.max(0,env[i]-mu);mp+=m[i]}mp=mp/n||1;
    const lag=b=>60*fps/b;
    const score=(b,stepPh)=>{const l=lag(b);let best=-1,bp=0;for(let ph=0;ph<l;ph+=stepPh){let s=0,c=0;for(let t=ph;t<n-1;t+=l){const i=t|0,f=t-i;s+=m[i]*(1-f)+m[i+1]*f;c++}s=c?s/c:0;if(s>best){best=s;bp=ph}}return {s:best,ph:bp}};
    let top={b:120,s:-1,ph:0};for(let b=70;b<=180;b+=.25){const r=score(b,.5),w=r.s/mp*Math.exp(-.5*Math.pow(Math.log2(b/120)/1.2,2));if(w>top.s)top={b,s:w,ph:r.ph}}
    let fin={b:top.b,s:-1,ph:top.ph};for(let b=top.b-.3;b<=top.b+.3;b+=.01){const r=score(b,.25);if(r.s>fin.s)fin={b,s:r.s,ph:r.ph}}
    /* a whole number when it is within reach (most songs are made at one) */
    const R=Math.round(fin.b);if(Math.abs(R-fin.b)<.08){const r=score(R,.25);if(r.s>fin.s*.97)fin={b:R,s:r.s,ph:r.ph}}
    return {bpm:fin.b,phase:fin.ph}}

  const cos=(a,b)=>{let s=0,x=0,y=0;for(let i=0;i<a.length;i++){s+=a[i]*b[i];x+=a[i]*a[i];y+=b[i]*b[i]}return s/Math.sqrt(x*y||1)};
  const KMAJ=[6.35,2.23,3.48,2.33,4.38,4.09,2.52,5.19,2.39,3.66,2.29,2.88],KMIN=[6.33,2.68,3.52,5.38,2.6,3.53,2.54,4.75,3.98,2.69,3.34,3.17];
  function keyOf(ch){let best=null;for(let r=0;r<12;r++)for(const [P,m] of [[KMAJ,'major'],[KMIN,'minor']]){const p=P.map((_,i)=>P[(i-r+12)%12]);const c=cos(ch,p.map(v=>v-3.5));if(!best||c>best.c)best={c,key:NN[r]+' '+m}}return best.key}

  const CACHE=new Map();
  async function analyze(sm,onInfo){if(CACHE.has(sm.id))return CACHE.get(sm.id);const buf=await ensureBuf(sm);if(!buf)throw new Error('the sound could not be read');
    onInfo&&onInfo('listening to '+sm.name+' ('+Math.round(buf.duration)+' s)');
    const r=await analyzeBuf(buf);CACHE.set(sm.id,r);return r}
  /* (v473) the same for a buffer that is not in the library yet (a Suno loop before it is cut, the loop editor) */
  async function analyzeBuf(buf){
    const {x,sr}=mono(buf),{F,nf,fps}=await frames(x,sr);
    const env=new Float32Array(nf);for(let i=0;i<nf;i++)env[i]=F.all[i]+2*F.lo[i];
    const T=tempo(env,fps),bl=60*fps/T.bpm;
    /* (v473) the beat's phase from the kick itself: in club music the bass rolls between the kicks and its low end moved the
       comb's phase onto the bass (Victory's demos: the grid sat on the 3rd sixteenth). Below 100 Hz the kick is the biggest
       sharp rise in each beat, so its rises (time domain, two one-pole low-passes) place the beat; kept only when they agree
       clearly (no kick, as in ambient: the comb's phase stays). */
    {const k1=Math.exp(-2*Math.PI*100/sr);let y1=0,y2=0;const kd=new Float32Array(nf);let prev=0;
      for(let f=0;f<nf;f++){let m=0;for(let i=f*H,z=Math.min(x.length,f*H+H);i<z;i++){y1=x[i]+(y1-x[i])*k1;y2=y1+(y2-y1)*k1;const v=Math.abs(y2);if(v>m)m=v}kd[f]=Math.max(0,m-prev);prev=m}
      const at=t=>{const i=Math.round(t);let m=0;for(let q=-1;q<=1;q++){const v=kd[i+q]||0;if(v>m)m=v}return m};
      let best=-1,bp=T.phase,sum=0,cnt=0;for(let ph=0;ph<bl;ph+=bl/48){let sc=0;for(let t=ph;t<nf-1;t+=bl)sc+=at(t);sum+=sc;cnt++;if(sc>best){best=sc;bp=ph}}
      if(best>1.6*(sum/Math.max(1,cnt)))T.phase=bp}
    /* the downbeat: which beat of four carries the low end and the changes */
    const at=(arr,t)=>{const i=Math.round(t);let m=0;for(let k=-2;k<=2;k++){const v=arr[i+k]||0;if(v>m)m=v}return m};
    let db=0,dbs=-1;for(let q=0;q<4;q++){let s=0;for(let t=T.phase+q*bl;t<nf;t+=4*bl)s+=at(F.lo,t)*1.5+at(F.all,t);if(s>dbs){dbs=s;db=q}}
    let t0=T.phase+db*bl;while(t0-4*bl>=0)t0-=4*bl;   /* the first downbeat in the song (bar 1 may hold a pickup) */
    const barF=4*bl,nb=Math.max(1,Math.floor((nf-t0)/barF));
    const bars=[];const chAll=new Float32Array(12);
    for(let b=0;b<nb;b++){const a=Math.floor(t0+b*barF),z=Math.min(nf,Math.floor(t0+(b+1)*barF));let r=0,lo=0,hi=0,on=0;const ch=new Float32Array(12);
      for(let f=a;f<z;f++){r+=F.rms[f]*F.rms[f];lo+=F.elo[f];hi+=F.ehi[f];on+=F.all[f];for(let k=0;k<12;k++)ch[k]+=F.chroma[f*12+k]}
      const n=Math.max(1,z-a);for(let k=0;k<12;k++){ch[k]/=n;chAll[k]+=ch[k]}bars.push({rms:Math.sqrt(r/n),lo:lo/n,hi:hi/n,on:on/n,ch})}
    const mx=k=>Math.max(1e-9,...bars.map(b=>b[k]));const MR=mx('rms'),ML=mx('lo'),MH=mx('hi'),MO=mx('on');
    bars.forEach(b=>{b.e=+(.5*b.rms/MR+.2*b.lo/ML+.15*b.hi/MH+.15*b.on/MO).toFixed(3);b.v=[...b.ch.map(v=>v/(Math.max(...b.ch)||1)),b.rms/MR*2,b.lo/ML*2,b.hi/MH*2,b.on/MO*2]});
    /* novelty over the bars (checkerboard kernel, 4 bars each side), boundaries snapped to 4 bars */
    const K=4,nov=new Float32Array(nb);for(let b=K;b<=nb-K;b++){let s=0;for(let i=-K;i<0;i++)for(let j=0;j<K;j++)s+=1-cos(bars[b+i].v,bars[b+j].v);
      let w=0;for(let i=-K;i<0;i++)for(let j=i+1;j<0;j++)w+=1-cos(bars[b+i].v,bars[b+j].v);for(let i=0;i<K;i++)for(let j=i+1;j<K;j++)w+=1-cos(bars[b+i].v,bars[b+j].v);nov[b]=s/(K*K)-w/(K*(K-1));}
    const cuts=[0];const thr=(()=>{const v=[...nov].filter(x=>x>0).sort((a,b)=>a-b);return v.length?v[Math.floor(v.length*.6)]:1})();
    for(let b=4;b<nb-3;b+=4){let m=-1;for(let d=-1;d<=1;d++){const v=nov[b+d]||0;if(v>m)m=v}if(m>=thr&&b-cuts[cuts.length-1]>=4)cuts.push(b)}
    const secs=cuts.map((c,i)=>{const e=(i+1<cuts.length?cuts[i+1]:nb);const seg=bars.slice(c,e);return {from_bar:c+1,bars:e-c,energy:+(seg.reduce((s,b)=>s+b.e,0)/seg.length).toFixed(2)}});
    const eMax=Math.max(...secs.map(s=>s.energy)),eMin=Math.min(...secs.map(s=>s.energy));
    secs.forEach((s,i)=>{const r=(s.energy-eMin)/Math.max(.01,eMax-eMin);s.label=i===0&&r<.6?'intro':i===secs.length-1&&r<.6?'outro':r>.75?'drop / chorus':r<.35?'break':(i+1<secs.length&&secs[i+1].energy>s.energy+.08?'build':'verse / groove')});
    /* loops: 4 or 8 bars that the next 4 or 8 bars repeat, at a steady level */
    const loops=[];for(const L of [8,4])for(let b=0;b+2*L<=nb;b+=4){let s=0;for(let i=0;i<L;i++)s+=cos(bars[b+i].v,bars[b+L+i].v);s/=L;
      const es=bars.slice(b,b+L).map(x=>x.e),steady=1-(Math.max(...es)-Math.min(...es));const sc=s*.75+steady*.25;loops.push({from_bar:b+1,bars:L,score:+sc.toFixed(3),energy:+(es.reduce((a,v)=>a+v,0)/L).toFixed(2)})}
    loops.sort((a,b)=>b.score-a.score);const pick=[];for(const l of loops){if(pick.length>=8)break;if(pick.some(p=>l.from_bar<p.from_bar+p.bars&&p.from_bar<l.from_bar+l.bars))continue;pick.push(l)}
    const r={bpm:+T.bpm.toFixed(2),key:keyOf([...chAll]),bars:nb,first_downbeat_s:+(t0/fps).toFixed(3),bar_s:+(barF/fps).toFixed(3),seconds:+buf.duration.toFixed(1),
      sections:secs,loops:pick.sort((a,b)=>a.from_bar-b.from_bar),energy_per_bar:bars.map(b=>b.e),_F:F,_fps:fps,_t0:t0,_barF:barF,_bars:bars};
    return r}
  /* (v473) where a loop really is in a sound: its tempo (heard, or the one given when it agrees), the downbeat it starts on and
     how many whole bars repeat best – instead of taking the file from its first sample. Tries the first downbeats that carry
     sound and 16 / 8 / 4 / 2 / 1 bars; scores length, a steady level and how well the loop's end runs into its start. */
  async function findLoop(buf,givenBpm){const A=await analyzeBuf(buf);let bpm=A.bpm,t0=A.first_downbeat_s,barS=A.bar_s;
    if(givenBpm>30){for(const m of [1,2,.5]){const g=givenBpm*m;if(Math.abs(g/bpm-1)<.04){/* the given tempo, on the heard grid */barS=240/givenBpm;bpm=givenBpm;break}}}
    const bars=A._bars||[],nb=Math.floor((buf.duration-t0)/barS+.02),eMax=Math.max(.001,...bars.map(b=>b.e));
    let best=null;for(let s=0;s<Math.min(4,nb);s++){if(bars[s]&&bars[s].e<.35*eMax)continue;
      for(const L of [16,8,4,2,1]){if(s+L>nb)continue;const seg=bars.slice(s,s+L);if(seg.length<L)continue;
        const es=seg.map(b=>b.e),steady=1-(Math.max(...es)-Math.min(...es))/eMax,seam=bars[s+L]?cos(bars[s].v,bars[s+L].v):(L>1?cos(bars[s].v,bars[s+L-1].v)*.8:.6);
        const sc=.4*Math.log2(L+1)/Math.log2(17)+.3*steady+.3*seam;if(!best||sc>best.sc)best={s,L,sc}}}
    if(!best)best={s:0,L:Math.max(1,Math.min(16,2**Math.floor(Math.log2(Math.max(1,nb))))),sc:0};
    return {bpm:+bpm.toFixed(2),start_s:+(t0+best.s*barS).toFixed(4),bars:best.L,bar_s:barS,key:A.key}}
  /* the bands of another sound (a stem) on a song's grid: the stem's own frames, the song's beats */
  const FCACHE=new Map();
  async function onGrid(sm,grid){if(!grid)return await analyze(sm);if(CACHE.get(sm.id)===grid)return grid;let F=FCACHE.get(sm.id);
    if(!F){const buf=await ensureBuf(sm);if(!buf)throw new Error('the sound could not be read');const {x,sr}=mono(buf);F=(await frames(x,sr)).F;FCACHE.set(sm.id,F)}
    return Object.assign({},grid,{_F:F})}
  const pub=r=>{const o=Object.assign({},r);Object.keys(o).forEach(k=>{if(k[0]==='_')delete o[k]});return o};

  /* wav 16-bit for a cut (the library keeps the bytes and decodes them as any import) */
  function wav16(chs,sr){const n=chs[0].length,c=chs.length,b=new ArrayBuffer(44+n*c*2),v=new DataView(b);const w=(o,s)=>{for(let i=0;i<s.length;i++)v.setUint8(o+i,s.charCodeAt(i))};
    w(0,'RIFF');v.setUint32(4,36+n*c*2,true);w(8,'WAVE');w(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,c,true);v.setUint32(24,sr,true);v.setUint32(28,sr*c*2,true);v.setUint16(32,c*2,true);v.setUint16(34,16,true);w(36,'data');v.setUint32(40,n*c*2,true);
    let o=44;for(let i=0;i<n;i++)for(let k=0;k<c;k++){const s=Math.max(-1,Math.min(1,chs[k][i]));v.setInt16(o,s<0?s*32768:s*32767,true);o+=2}return b}
  /* bars of a song (or a stem of it, on the song's grid) as a new library loop */
  async function cut(sm,fromBar,nBars,grid){const A=grid||await analyze(sm);const buf=await ensureBuf(sm);if(!buf)throw new Error('the sound could not be read');
    const sr=buf.sampleRate,barS=A.bar_s,a=Math.round((A.first_downbeat_s+(fromBar-1)*barS)*sr),len=Math.round(nBars*barS*sr);
    if(a<0||a+len>buf.length+sr*.05)throw new Error('bars '+fromBar+'–'+(fromBar+nBars-1)+' are outside the song ('+A.bars+' bars)');
    const fade=Math.round(sr*.004),chs=[];for(let c=0;c<buf.numberOfChannels;c++){const s=buf.getChannelData(c),o=new Float32Array(len);for(let i=0;i<len;i++)o[i]=s[a+i]||0;
      for(let i=0;i<fade;i++){o[i]*=i/fade;o[len-1-i]*=i/fade}chs.push(o)}
    const ab=wav16(chs,sr),b2=await decode(ab),{pk,max}=peaksOf(b2);
    const name=String(sm.name||'song').replace(/^suno /,'').slice(0,30)+' · bars '+fromBar+'–'+(fromBar+nBars-1);
    const s2={id:uidS(),name,kind:'loop',bars:nBars,bpm:240*nBars/b2.duration,dur:b2.duration,pk,norm:Math.min(4,.89/(max||1)),mime:'audio/wav',asset:null,t:Date.now(),buf:b2,size:ab.byteLength};
    SMP.set(s2.id,s2);await idbPut(Object.assign(smpRec(s2),{data:ab}));try{cloudPushSample(s2,ab)}catch(e){}try{renderLib()}catch(e){}return s2}

  /* drums per 16th step from the bands, for bars of the song (or a drum stem on the song's grid) */
  async function drums(sm,fromBar,nBars,grid){const A=await onGrid(sm,grid);const F=A._F,st=A._barF/16;
    /* per step: the strongest flux near the step in each band, scaled 0..1 over the bars read */
    const per=arr=>{const v=[];for(let s=0;s<nBars*16;s++){const t=A._t0+((fromBar-1)*16+s)*st;let m=0;for(let d=-2;d<=2;d++){const x=arr[Math.round(t)+d]||0;if(x>m)m=x}v.push(m)}
      const so=v.slice().sort((a,b)=>a-b),hi=so[Math.floor(so.length*.97)]||1,lo=so[Math.floor(so.length*.4)]||0;return v.map(x=>Math.max(0,Math.min(1,(x-lo)/Math.max(1e-9,hi-lo))))};
    const lo=per(F.lo),all=per(F.all),sn=per(F.sn),mid=per(F.mid),hi=per(F.hi);
    /* a kick is low end that starts with a transient (a sustained sub bass under it does not); a snare / clap is noise in the
       middle highs with body, louder than the kick's click; hats are the top */
    const kick=lo.map((x,i)=>Math.sqrt(x*all[i])),snare=sn.map((x,i)=>Math.sqrt(x*Math.max(mid[i],.3))*(1-.35*kick[i]));
    const q=(v,a2,b2)=>v.map(x=>x>b2?2:x>a2?1:0);
    return {kick:q(kick,.45,.75),snare:q(snare,.5,.78),hat:q(hi,.42,.75)}}

  /* the sound of a hit: band energies (24 log bands) over the first 120 ms and how fast it falls */
  function feat(buf,at,len){const {x,sr}=mono(buf);const a=Math.max(0,Math.round(at*sr)),n=1024,re=new Float32Array(n),im=new Float32Array(n),v=new Float32Array(26);
    for(const [o,w] of [[0,1],[n,.6],[2*n,.35]]){for(let i=0;i<n;i++){re[i]=(x[a+o+i]||0)*W[i];im[i]=0}fft(re,im);
      for(let k=1;k<n/2;k++){const f=k*sr/n;if(f<25)continue;const bi=Math.min(23,Math.floor(Math.log2(f/25)/Math.log2(16000/25)*24));v[bi]+=w*Math.log1p(10*Math.hypot(re[k],im[k]))}}
    const env=[];for(let i=0;i<8;i++){let e=0;const z=Math.round(sr*.04);for(let j=0;j<z;j++){const s=x[a+i*z+j]||0;e+=s*s}env.push(Math.sqrt(e/z))}
    const e0=env[0]||1e-9;v[24]=3*(env[2]/e0);v[25]=3*(env[6]/e0);const m=Math.max(...v.slice(0,24))||1;for(let i=0;i<24;i++)v[i]/=m;return v}
  const GROUP={kick:/kick|bd|bass ?drum|808/i,snare:/snare|clap|sd|rim|snap/i,hat:/hat|hh|shaker|cym/i};
  async function similar(sm,fromBar,nBars,kind,grid){const A=await onGrid(sm,grid);const buf=await ensureBuf(sm);const F=A._F,arr=kind==='kick'?F.lo:kind==='hat'?F.hi:F.sn;
    let best=-1,bt=0;const a=Math.floor(A._t0+(fromBar-1)*A._barF),z=Math.min(arr.length,Math.floor(A._t0+(fromBar-1+nBars)*A._barF));for(let f=a;f<z;f++)if(arr[f]>best){best=arr[f];bt=f}
    const q=feat(buf,bt/A._fps-.005);const pool=[...SMP.values()].filter(s=>s.kind==='hit'&&(GROUP[kind].test(String(s.name||''))||GROUP[kind].test(String(s.group||'')))).slice(0,400);
    const res=[];for(const s of pool){try{if(!s._feat){const b=await ensureBuf(s);if(!b)continue;s._feat=feat(b,0)}let d=0;for(let i=0;i<26;i++)d+=(q[i]-s._feat[i])**2;res.push({sample:s.id,name:s.name,distance:+Math.sqrt(d).toFixed(3)})}catch(e){}}
    res.sort((a,b)=>a.distance-b.distance);return {hit_at_s:+(bt/A._fps).toFixed(3),candidates:res.slice(0,6),searched:pool.length}}

  /* (v460) stems on the device: HTDemucs (the model BLONDA AMALGAMATE uses) in a worker (stems/seqstem.js, onnxruntime-web,
     WebGPU when the view has it). The model (174 MB) is downloaded the first time and kept in the worker's IndexedDB. The song
     goes through in windows of 30 s with 4 s on each side for the model's context, so memory stays bounded on the iPad;
     each window comes back as drums, bass, other, vocals and is written into 16-bit stems. "other" is what is left, so the
     four stems add up to the song. The stems become library sounds named "stem <part> · <song>", the same length and start
     as the song, so the song's grid (grid_from) holds for them and loops cut from them line up. */
  let SW=null,swReady=null,swId=0;const swWait=new Map();
  function worker(onInfo){if(swReady)return swReady;
    swReady=new Promise((res,rej)=>{let w;try{w=new Worker('stems/seqstem.js')}catch(e){swReady=null;rej(new Error('stems are not available here'));return}SW=w;
      w.onmessage=e=>{const m=e.data;if(m.type==='load'){onInfo&&onInfo('stem model: '+m.label+' '+Math.round(m.p*100)+' %')}else if(m.type==='ready'){res(m.ep)}
        else if(m.type==='prog'||m.type==='done'||m.type==='error'){if(m.type==='error'&&m.cmd==='init'){swReady=null;try{w.terminate()}catch(x){}SW=null;rej(new Error(m.message));return}const h=swWait.get(m.id);if(h)h(m)}};
      w.onerror=e=>{swReady=null;SW=null;rej(new Error('the stem worker stopped'+(e&&e.message?': '+e.message:'')))};
      const base=String(location.href).replace(/[^/]*$/,'')+'stems/';w.postMessage({cmd:'init',base})});return swReady}
  function sepWin(L,R,sr,onP){return new Promise((res,rej)=>{const id=++swId;swWait.set(id,m=>{if(m.type==='prog')onP&&onP(m.p);else{swWait.delete(id);m.type==='done'?res(m.st):rej(new Error(m.message))}});
    SW.postMessage({cmd:'sep',id,L,R,sr},[L.buffer,R.buffer])})}
  const PARTS=['drums','bass','other','vocals'];
  async function stemsLocal(sm,onInfo){const buf=await ensureBuf(sm);if(!buf)throw new Error('the sound could not be read');const sr=buf.sampleRate;
    if(sr!==48000&&sr!==44100)throw new Error('stems need 44.1 or 48 kHz audio');
    const ep=await worker(onInfo);const n=buf.length,cL=buf.getChannelData(0),cR=buf.numberOfChannels>1?buf.getChannelData(1):cL;
    const OUT=PARTS.map(()=>new Int16Array(n*2)),PK=[0,0,0,0];const win=Math.round(30*sr),pad=Math.round(4*sr),t0=Date.now();
    for(let a=0;a<n;a+=win){const b=Math.min(n,a+win),s0=Math.max(0,a-pad),s1=Math.min(n,b+pad);const L=cL.slice(s0,s1),R=cR.slice(s0,s1);
      const done0=a/n;const st=await sepWin(L,R,sr,p=>onInfo&&onInfo('splitting into stems ('+(ep==='webgpu'?'GPU':'CPU')+') '+Math.round((done0+p*(b-a)/n)*100)+' %'));
      for(let k=0;k<4;k++){const sl=st[2*k],sr2=st[2*k+1],o=OUT[k];for(let i=a;i<b;i++){const j=i-s0;const l=Math.max(-1,Math.min(1,sl[j]||0)),r=Math.max(-1,Math.min(1,sr2[j]||0));
        const al=Math.abs(l),ar=Math.abs(r);if(al>PK[k])PK[k]=al;if(ar>PK[k])PK[k]=ar;o[2*i]=l<0?l*32768:l*32767;o[2*i+1]=r<0?r*32768:r*32767}}}
    const nm=String(sm.name||'song').replace(/^suno /,'').slice(0,32),got=[];
    for(let k=0;k<4;k++){const ab=new ArrayBuffer(44+n*4),v=new DataView(ab),w=(o,t)=>{for(let i=0;i<t.length;i++)v.setUint8(o+i,t.charCodeAt(i))};
      w(0,'RIFF');v.setUint32(4,36+n*4,true);w(8,'WAVE');w(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,2,true);v.setUint32(24,sr,true);v.setUint32(28,sr*4,true);v.setUint16(32,4,true);v.setUint16(34,16,true);w(36,'data');v.setUint32(40,n*4,true);
      new Int16Array(ab,44).set(OUT[k]);OUT[k]=null;
      /* peaks for the library's little waveform, from the 16-bit data */
      const d=new Int16Array(ab,44),pkN=96,pk=[];for(let q=0;q<pkN;q++){let m=0;const aa=Math.floor(q*n/pkN),zz=Math.floor((q+1)*n/pkN);for(let i=aa;i<zz;i+=8){const x=Math.abs(d[2*i]);if(x>m)m=x}pk.push(+(m/32768/(PK[k]||1)).toFixed(3))}
      const s2={id:uidS(),name:'stem '+PARTS[k]+' · '+nm,kind:'loop',bars:sm.bars||1,bpm:sm.bpm||120,dur:n/sr,pk,norm:Math.min(4,.89/(PK[k]||1)),mime:'audio/wav',asset:null,t:Date.now(),buf:null,size:ab.byteLength,stemOf:sm.id};
      SMP.set(s2.id,s2);await idbPut(Object.assign(smpRec(s2),{data:ab}));try{cloudPushSample(s2,ab)}catch(e){}
      got.push({part:PARTS[k],sample:s2.id,name:s2.name,quiet:PK[k]<.02})}
    try{renderLib()}catch(e){}onInfo&&onInfo('stems ready in '+Math.round((Date.now()-t0)/1000)+' s');return {engine:ep,seconds:Math.round((Date.now()-t0)/1000),stems:got}}

  window.__song={analyze:async(sm,on)=>pub(await analyze(sm,on)),grid:analyze,cut,drums,similar,stems:stemsLocal,analyzeBuf,findLoop};
})();
