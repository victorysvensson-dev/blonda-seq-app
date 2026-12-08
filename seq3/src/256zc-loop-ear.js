/* ===== (v430) the ear: listening to a loop for the assistant (256zb) ==========================================================
   Free and on the device: analyze() reads a loop or sample from the library and finds its key, a chord per bar, the bass note
   per beat, where the kick hits (16 steps) and, when asked, a melody (pitch per 16th, as a simple Melodyne). With Suno (the
   user's own account, credits): stems() splits a Suno sound into stems (each one becomes a library sample, as get does) and
   midi() has Suno transcribe a sound or stem into MIDI, which is read here into notes.

   Thought through before building:
   - the audio is only read (ensureBuf), nothing in the project changes here; the assistant decides what to write (set_notes,
     set_chords …) and that goes through undo as before.
   - Suno costs credits: the assistant asks in the chat (a yes / no card) before stems or MIDI, with the price Suno states
     (stems 10 for two, 50 for twelve; MIDI 10, free for a stem from Get Stems; MIDI needs a Suno plan with Studio).
   - stems land in the library like any Suno sound (cut to whole bars at the loop's tempo), so they play in the native engine,
     are saved with the library and can go in a loop slot or a drum track.
   - the MIDI file comes through SunoBridge's fetch (it keeps .mid files, v430) and is read by a small parser below.
   - (v431) any sound works: one that is not from Suno (the library, older loops) is uploaded to the user's Suno library first
     (SunoBridge "upload" PUTs the wav to Suno's upload link), once; the chat says so before anything happens.
   ============================================================================================================================ */
(function ear(){
  const NN=['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
  const nm=m=>NN[((m%12)+12)%12]+(Math.floor(m/12)-1);

  /* radix-2 FFT, in place (re, im) */
  function fft(re,im){const n=re.length;for(let i=1,j=0;i<n;i++){let b=n>>1;for(;j&b;b>>=1)j^=b;j^=b;if(i<j){let t=re[i];re[i]=re[j];re[j]=t;t=im[i];im[i]=im[j];im[j]=t}}
    for(let len=2;len<=n;len<<=1){const a=-2*Math.PI/len,wr=Math.cos(a),wi=Math.sin(a);for(let i=0;i<n;i+=len){let cr=1,ci=0;for(let j=0;j<len/2;j++){const k=i+j,l=k+len/2,tr=re[l]*cr-im[l]*ci,ti=re[l]*ci+im[l]*cr;
      re[l]=re[k]-tr;im[l]=im[k]-ti;re[k]+=tr;im[k]+=ti;const nr=cr*wr-ci*wi;ci=cr*wi+ci*wr;cr=nr}}}}
  /* mono at about 22 kHz */
  function mono(buf){const ch=buf.numberOfChannels,sr=buf.sampleRate,d=sr>30000?2:1,n=Math.floor(buf.length/d),x=new Float32Array(n);
    for(let c=0;c<ch;c++){const s=buf.getChannelData(c);for(let i=0;i<n;i++){let v=0;for(let k=0;k<d;k++)v+=s[i*d+k];x[i]+=v/(d*ch)}}return {x,sr:sr/d}}
  function spec(x,at,N,win){const re=new Float32Array(N),im=new Float32Array(N);for(let i=0;i<N;i++){const j=at+i;re[i]=(j>=0&&j<x.length?x[j]:0)*win[i]}fft(re,im);const m=new Float32Array(N/2);for(let k=0;k<N/2;k++)m[k]=Math.hypot(re[k],im[k]);return m}
  const hann=N=>{const w=new Float32Array(N);for(let i=0;i<N;i++)w[i]=.5-.5*Math.cos(2*Math.PI*i/(N-1));return w};
  /* Krumhansl–Kessler key profiles */
  const KMAJ=[6.35,2.23,3.48,2.33,4.38,4.09,2.52,5.19,2.39,3.66,2.29,2.88],KMIN=[6.33,2.68,3.52,5.38,2.6,3.53,2.54,4.75,3.98,2.69,3.34,3.17];
  const corr=(a,b)=>{const ma=a.reduce((s,v)=>s+v,0)/12,mb=b.reduce((s,v)=>s+v,0)/12;let n=0,da=0,db=0;for(let i=0;i<12;i++){n+=(a[i]-ma)*(b[i]-mb);da+=(a[i]-ma)**2;db+=(b[i]-mb)**2}return n/Math.sqrt(da*db+1e-12)};
  const CH=[['',[0,4,7]],['m',[0,3,7]],['7',[0,4,7,10]],['maj7',[0,4,7,11]],['m7',[0,3,7,10]],['sus2',[0,2,7]],['sus4',[0,5,7]],['dim',[0,3,6]]];

  /* (v434) the ear, much sharper:
     - harmony: a beat-synced chroma from spectral peaks only (whitened, so drums and noise count little; a short median over time
       takes the hits out), matched against chord templates that include the notes' own overtones, per half bar, smoothed with
       Viterbi so a chord does not flicker; 14 chord kinds; the key from the chords and the chroma together (two key profiles)
     - bass: the notes per 16th (YIN on the low band, decimated so it reaches 27 Hz for 808s), gated by low energy so chord
       leakage is not a note, octave slips and kick blips cleaned; the bass line also votes for the chord roots
     - drums: low (kick or bass), snare/clap (hat bleed taken off) and hats on 16 steps (onsets per band, aligned to the frame
       centre), swing in SEQ.3's own scale, and the tempo checked by the onsets
     - colour: brightness and how busy it is, so parts can answer it
     - fit() takes one note list (a pattern over every bar) or one per bar (the song chain), for the assistant's check_fit
     Downstream: only reading, nothing in the project, native engine, undo or layouts changes. Tested with a rendered loop of known
     chords, bass, drums and swing (F#m7 Dmaj7 A E at 96 bpm: all chords, the key, the bass line and the snare found). */
  const QUAL=[['',[0,4,7]],['m',[0,3,7]],['7',[0,4,7,10]],['maj7',[0,4,7,11]],['m7',[0,3,7,10]],['sus2',[0,2,7]],['sus4',[0,5,7]],['dim',[0,3,6]],
    ['m7b5',[0,3,6,10]],['6',[0,4,7,9]],['m6',[0,3,7,9]],['add9',[0,2,4,7]],['madd9',[0,2,3,7]],['5',[0,7]]];
  /* each chord tone brings its overtones: the octave (same class), the 12th (+7) and the 17th (+4) */
  const TPL=[];for(let r=0;r<12;r++)for(const [q,iv] of QUAL){const t=new Float32Array(12);iv.forEach((x,k)=>{const w=k===0?1.15:1;t[(r+x)%12]+=w;t[(r+x+7)%12]+=.33*w;t[(r+x+4)%12]+=.18*w});
    let n=0;for(let i=0;i<12;i++)n+=t[i]*t[i];n=Math.sqrt(n);for(let i=0;i<12;i++)t[i]/=n;TPL.push({r,q,name:NN[r]+q,t,n:iv.length,root:r,pcs:iv.map(x=>(r+x)%12)})}
  const PMAJ=[5,2,3.5,2,4.5,4,2,4.5,2,3.5,1.5,4],PMIN=[5,2,3.5,4.5,2,4,2,4.5,3.5,2,1.5,4];   // Temperley
  function lp2(x,sr,f){const a=1-Math.exp(-2*Math.PI*f/sr),y=new Float32Array(x.length);let s1=0,s2=0;for(let i=0;i<x.length;i++){s1+=a*(x[i]-s1);s2+=a*(s1-s2);y[i]=s2}return y}
  async function analyze(sm,opt){opt=opt||{};const buf=await ensureBuf(sm);if(!buf)throw new Error('the sound could not be read');
    const {x,sr}=mono(buf);let bpm=sm.kind==='loop'&&sm.bpm?sm.bpm:(typeof bpmNow==='function'?bpmNow():S.bpm);
    /* onsets (spectral flux, per band) on a fine grid: tempo check, drums, swing */
    const n2=1024,h2=256,w2=hann(n2),nf=Math.max(1,Math.floor((x.length-n2)/h2));const fl={k:new Float32Array(nf),s:new Float32Array(nf),h:new Float32Array(nf),a:new Float32Array(nf)};
    {let prev=null;const bk=f=>Math.round(f*n2/sr);const K=[bk(35),bk(130)],Sn=[bk(150),bk(350)],Sn2=[bk(1800),bk(5000)],H=[bk(6500),Math.min(n2/2-1,bk(14000))];
      for(let f=0;f<nf;f++){const m=spec(x,f*h2,n2,w2);for(let k=0;k<m.length;k++)m[k]=Math.log1p(40*m[k]);if(prev){let a=0,b=0,c=0,d=0;
        for(let k=1;k<m.length;k++){const df=Math.max(0,m[k]-prev[k]);d+=df;if(k>=K[0]&&k<=K[1])a+=df;else if((k>=Sn[0]&&k<=Sn[1])||(k>=Sn2[0]&&k<=Sn2[1]))b+=df;else if(k>=H[0]&&k<=H[1])c+=df}
        fl.k[f]=a;fl.s[f]=b;fl.h[f]=c;fl.a[f]=d}prev=m}}
    /* tempo by the onsets: autocorrelation 60..180 bpm, near the known tempo (or its half / double) */
    let tDet=null;{const fps=sr/h2,A=fl.a,mean=A.reduce((a,b)=>a+b,0)/nf;let best=-1,bt=0;for(let t=60;t<=180;t+=.5){const lag=fps*60/t;let c=0;for(let f=0;f+lag*4<nf;f++){const v=A[f]-mean;c+=v*((A[Math.round(f+lag)]||0)-mean)+.5*v*((A[Math.round(f+2*lag)]||0)-mean)}if(c>best){best=c;bt=t}}tDet=bt}
    const known=!!(sm.kind==='loop'&&sm.bpm);if(!known&&tDet){bpm=tDet}
    const beat=60/bpm*sr,bar=beat*4,bars=Math.max(1,Math.min(16,Math.round(x.length/bar)||1));
    const out={sample:sm.name,tempo:Math.round(bpm*10)/10,tempo_by_onsets:tDet,bars,seconds:Math.round(buf.duration*100)/100};
    /* harmony: whitened peak chroma per beat */
    const N=8192,W=hann(N),half=N/2,binHz=sr/N,lo=Math.ceil(55/binHz),hi=Math.floor(2600/binHz),pcOf=f=>((Math.round(12*Math.log2(f/440))+69)%12+12)%12;
    const PC=new Int8Array(half),BW=new Float32Array(half);for(let k=lo;k<=hi;k++){PC[k]=pcOf(k*binHz);BW[k]=k*binHz<200?.55:1}
    const beats=bars*4,cb=[],lowB=[];
    for(let q=0;q<beats;q++){const acc=new Float32Array(12),lacc=new Float32Array(12),frames=[];for(const fr of [.2,.5,.8]){const at=Math.floor(q*beat+fr*beat-N/2);frames.push(spec(x,at,N,W))}
      /* the median of the three frames per bin: a drum hit in one frame does not count */
      const m=new Float32Array(half);for(let k=lo;k<=hi;k++){const a=frames[0][k],b=frames[1][k],c=frames[2][k];m[k]=Math.max(Math.min(a,b),Math.min(Math.max(a,b),c))}
      /* whitening: each bin against its neighbourhood (a third of an octave); only peaks above it count */
      for(let k=lo+1;k<hi;k++){if(!(m[k]>m[k-1]&&m[k]>=m[k+1]))continue;const wd=Math.max(2,Math.round(k*.12));let s=0,c=0;for(let j=Math.max(lo,k-wd);j<=Math.min(hi,k+wd);j++){s+=m[j];c++}const r=m[k]/(s/c+1e-9);if(r<1.4)continue;
        const v=Math.log1p(m[k]*20)*Math.min(4,r-1)*BW[k];acc[PC[k]]+=v;if(k*binHz<260)lacc[PC[k]]+=v}
      cb.push(acc);lowB.push(lacc)}
    let bassN=[];
    /* bass line per 16th: YIN on the low band, merged */
    {/* low-pass, then every 8th sample (the band is under 300 Hz), so YIN can reach down to 27 Hz (808s) cheaply */
      const xf=lp2(lp2(x,sr,260),sr,300),D=8,sd=sr/D,xl=new Float32Array(Math.floor(xf.length/D));for(let i=0;i<xl.length;i++)xl[i]=xf[i*D];
      const st=beat/4/D,win=Math.ceil(sd*.04),notes=[];let cur=null;
      /* a step must carry real low energy (a tenth of the loud steps): chord leakage through the filter is not a bass note */
      const nS=Math.min(bars,4)*16,en=new Float32Array(nS);for(let i=0;i<nS;i++){const at=Math.floor(i*st);let e=0;for(let j=0;j<win&&at+j<xl.length;j++)e+=xl[at+j]*xl[at+j];en[i]=e/win}
      const es=Array.from(en).sort((u,v)=>u-v),eTop=es[Math.floor(es.length*.9)]||0;
      for(let i=0;i<nS;i++){const f=en[i]>eTop*.1?yin(xl,Math.floor(i*st),win,sd,27):0,m=f&&f<330?Math.round(69+12*Math.log2(f/440)):null;
        if(m!=null&&cur&&cur.n===m&&cur.s+cur.l===i)cur.l++;else{if(cur)notes.push(cur);cur=m!=null?{s:i,l:1,n:m}:null}}if(cur)notes.push(cur);
      /* a loud step that YIN could not read (a kick on top) right before a note: the note starts there */
      notes.forEach(q=>{if(q.s>0&&!notes.some(o=>o!==q&&o.s+o.l===q.s)&&en[q.s-1]>eTop*.3){q.s--;q.l++}});
      /* octave slips (YIN can jump an octave for a moment): a note an octave from the one before it, right after it, joins it */
      for(let k=1;k<notes.length;k++){const p0=notes[k-1],q=notes[k];if(Math.abs(q.n-p0.n)===12&&q.s<=p0.s+p0.l+1)q.n=p0.n}
      /* a snare body or a kick tail can read as a short note far from the line: drop short notes far above the line's middle,
         and a 1-step blip between two notes of the same pitch takes their pitch */
      {const ws=[];notes.forEach(q=>{for(let j=0;j<q.l;j++)ws.push(q.n)});ws.sort((u,v)=>u-v);const med=ws[ws.length>>1];
        for(let k=notes.length-1;k>=0;k--){const q=notes[k];if(q.l<=2&&(q.n>med+14||q.n<med-14))notes.splice(k,1)}
        for(let k=1;k<notes.length-1;k++){const q=notes[k];if(q.l===1&&notes[k-1].n===notes[k+1].n&&q.n!==notes[k-1].n&&q.s===notes[k-1].s+notes[k-1].l)q.n=notes[k-1].n}}
      for(let k=notes.length-1;k>0;k--){const p0=notes[k-1],q=notes[k];if(q.n===p0.n&&q.s===p0.s+p0.l){p0.l+=q.l;notes.splice(k,1)}}
      bassN=notes;out.bassline=notes.slice(0,48).map(n=>({bar:Math.floor(n.s/16)+1,step:n.s%16,len:n.l,note:nm(n.n)}))}
    /* chords per half bar, smoothed (Viterbi: staying on a chord is cheaper than moving) */
    const segs=[],segLow=[];for(let b=0;b<bars;b++)for(let hh=0;hh<2;hh++){const a=new Float32Array(12),l=new Float32Array(12);for(let q=0;q<2;q++){const qi=b*4+hh*2+q;for(let i=0;i<12;i++){a[i]+=cb[qi][i];l[i]+=lowB[qi][i]}}segs.push(a);segLow.push(l)}
    /* the bass line per half bar (its notes, by length): the chord's root is very often the bass note */
    const bassH=segs.map(()=>new Float32Array(12));bassN.forEach(q=>{for(let j=0;j<q.l;j++){const si=Math.floor((q.s+j)/8);if(bassH[si])bassH[si][((q.n%12)+12)%12]+=1}});
    const tot=new Float32Array(12);segs.forEach(a=>{for(let i=0;i<12;i++)tot[i]+=a[i]});
    const score=segs.map((a,si)=>{let n=0;for(let i=0;i<12;i++)n+=a[i]*a[i];n=Math.sqrt(n)||1;const l=segLow[si],ls=l.reduce((u,v)=>u+v,0)||1;
      return TPL.map(T=>{let d=0;for(let i=0;i<12;i++)d+=T.t[i]*a[i]/n;const bh=bassH[si],bt=bh.reduce((u,v)=>u+v,0);if(bt>0){d+=.3*bh[T.root]/bt;for(let i=0;i<12;i++)if(!T.pcs.includes(i))d-=.12*bh[i]/bt}return d+.22*l[T.root]/ls-(T.n>3?.035:0)-(T.q==='5'?.06:0)})});
    const nT=TPL.length,path=new Int16Array(segs.length);{let V=score[0].slice(),B=[];for(let s2=1;s2<segs.length;s2++){const bi=new Int16Array(nT),nv=new Array(nT);let mx=-1e9,am=0;for(let j=0;j<nT;j++)if(V[j]>mx){mx=V[j];am=j}
        for(let j=0;j<nT;j++){const stay=V[j]+.06;if(stay>=mx){nv[j]=stay+score[s2][j];bi[j]=j}else{nv[j]=mx+score[s2][j];bi[j]=am}}B.push(bi);V=nv}
      let e=0;for(let j=1;j<nT;j++)if(V[j]>V[e])e=j;path[segs.length-1]=e;for(let s2=segs.length-1;s2>0;s2--)path[s2-1]=B[s2-1][path[s2]]}
    const PA=Array.from(path),segName=PA.map(k=>TPL[k].name),conf=PA.map((k,i)=>Math.round(score[i][k]*100)/100);
    out.chords=[];for(let b=0;b<bars;b++){const a=segName[b*2],c=segName[b*2+1];out.chords.push(a===c?a:a+' | '+c)}
    out.chord_confidence=Math.round(conf.reduce((u,v)=>u+v,0)/conf.length*100)/100;
    /* key: the chroma against both profiles, plus the chords' roots and kinds (a minor tonic chord votes for the minor key) */
    {const T=Array.from(tot),c0=new Float32Array(24);for(let r=0;r<12;r++){const rot=P=>T.map((_,i)=>P[((i-r)%12+12)%12]);c0[r]=corr(T,rot(KMAJ))+corr(T,rot(PMAJ));c0[12+r]=corr(T,rot(KMIN))+corr(T,rot(PMIN))}
      PA.forEach((k,i)=>{const C=TPL[k],w=.12*(i===0?3:i===PA.length-1?1.6:1);if(C.q===''||C.q==='maj7'||C.q==='6'||C.q==='add9'){c0[C.r]+=w;c0[12+(C.r+9)%12]+=w*.4}if(C.q==='m'||C.q==='m7'||C.q==='m6'||C.q==='madd9'){c0[12+C.r]+=w*1.2;c0[(C.r+3)%12]+=w*.3}if(C.q==='7'){c0[(C.r+5)%12]+=w*.6;c0[12+(C.r+5)%12]+=w*.6}});
      let b0=0;for(let i=1;i<24;i++)if(c0[i]>c0[b0])b0=i;const sorted=Array.from(c0).sort((a,b)=>b-a);
      const b00=b0;{const fc=TPL[PA[0]];if(b0<12&&fc&&(fc.q==='m'||fc.q==='m7'||fc.q==='madd9')&&fc.r===(b0+9)%12)b0=12+fc.r;else if(b0>=12&&fc&&(fc.q===''||fc.q==='maj7')&&fc.r===(b0+3)%12)b0=fc.r}
      out.key=NN[b0%12]+(b0<12?' major':' minor');out.key_confidence=Math.round(Math.max(0,Math.min(1,(sorted[0]-sorted[1])*2+.5))*100)/100;
      const alt=Array.from(c0).map((v,i)=>[v,i]).sort((a,b)=>b[0]-a[0])[1][1];out.key_alternative=b0!==b00?NN[b00%12]+(b00<12?' major':' minor'):NN[alt%12]+(alt<12?' major':' minor')}
    /* drums on 16 steps (all bars folded), and swing */
    {const fps=sr/h2,st=fps*60/bpm/4,lag=n2/h2/2,pat=b=>{const v=new Float32Array(16);for(let i=0;i<bars*16;i++){const c=i*st-lag;let mx=0;for(let f=Math.max(0,Math.round(c-st*.45));f<Math.min(nf,Math.round(c+st*.45));f++)mx=Math.max(mx,b[f]);v[i%16]+=mx}
        const top=Math.max(...v)||1;return Array.from(v).map(y=>y>top*.66?'X':y>top*.38?'x':'.').join('')};
      /* hats leak into the snare band: take off the smallest snare/hat ratio seen on hat steps */
      const raw=b=>{const v=new Float32Array(16);for(let i=0;i<bars*16;i++){const c=i*st-lag;let mx=0;for(let f=Math.max(0,Math.round(c-st*.45));f<Math.min(nf,Math.round(c+st*.45));f++)mx=Math.max(mx,b[f]);v[i%16]+=mx}return v};
      const vs=raw(fl.s),vh=raw(fl.h),hm=Math.max(...vh)||1;let r=1e9;for(let i=0;i<16;i++)if(vh[i]>hm*.3)r=Math.min(r,vs[i]/vh[i]);if(!isFinite(r)||r===1e9)r=0;
      const vs2=vs.map((y,i)=>Math.max(0,y-r*vh[i])),txt=v=>{const top=Math.max(...v)||1;return Array.from(v).map(y=>y>top*.66?'X':y>top*.38?'x':'.').join('')};
      out.drums={low_kick_or_bass:pat(fl.k),snare_clap:Math.max(...vs2)>Math.max(...vs)*.15?txt(vs2):'................',hats:pat(fl.h)};
      let ds=0,dn=0;for(let i=0;i<bars*16;i++){if(i%2!==1)continue;const c=i*st-lag,lo2=Math.round(c-st*.3),hi2=Math.round(c+st*.6);let mx=0,at=c;for(let f=Math.max(0,lo2);f<Math.min(nf,hi2);f++){const v=fl.h[f]+fl.s[f];if(v>mx){mx=v;at=f}}if(mx>0){ds+=(at-c)/st;dn++}}
      /* swing on the 8ths too (the off-beat 8th) */
      let d8=0,n8=0;for(let i=0;i<bars*16;i++){if(i%4!==2)continue;const c=i*st-lag,lo2=Math.round(c-st*.3),hi2=Math.round(c+st*1.2);let mx=0,at=c;for(let f=Math.max(0,lo2);f<Math.min(nf,hi2);f++){const v=fl.h[f]+fl.s[f];if(v>mx){mx=v;at=f}}if(mx>0){d8+=(at-c)/(2*st);n8++}}
      const s16=Math.max(0,Math.min(.5,dn?ds/dn:0)),s8=Math.max(0,Math.min(.5,n8?d8/n8:0)),pc=v=>Math.round(50+v*50);
      out.swing=(s16<.06&&s8<.06)?'straight (50 %)':pc(Math.max(s16,s8))+' % on the '+(s8>s16?'8ths':'16ths')+' (SEQ.3 swing scale: 50 = straight, 66 = triplet)'}
    /* colour */
    {let e=0,c=0;const m=spec(x,Math.floor(x.length/2-N/2),N,W);for(let k=1;k<half;k++){e+=m[k];c+=m[k]*k*binHz}const cen=c/(e||1);out.brightness=cen<900?'dark':cen<2200?'warm':cen<4000?'bright':'very bright';
      const busy=fl.a.reduce((u,v,i)=>u+(v>(fl.a[i-1]||0)*1.6&&v>0?1:0),0)/(buf.duration||1);out.busyness=busy<4?'sparse':busy<9?'medium':'busy'}
    if(opt.melody)out.melody=melody(x,sr,beat,Math.min(bars,4));
    return out}

  /* (v434) how well a track's notes fit the loop: per bar, the notes against the loop's own chroma there */
  async function fit(sm,notes,bpmIn){const buf=await ensureBuf(sm);if(!buf)throw new Error('the sound could not be read');const {x,sr}=mono(buf),bpm=sm.kind==='loop'&&sm.bpm?sm.bpm:bpmIn,bar=60/bpm*4*sr,bars=Math.max(1,Math.round(x.length/bar));
    const N=8192,W=hann(N),half=N/2,binHz=sr/N,res=[];const pcOf=f=>((Math.round(12*Math.log2(f/440))+69)%12+12)%12;
    for(let b=0;b<Math.min(bars,8);b++){const a=new Float32Array(12);for(const fr of [.2,.45,.7]){const m=spec(x,Math.floor((b+fr)*bar-N/2),N,W);for(let k=Math.ceil(55/binHz);k<Math.floor(2600/binHz);k++)if(m[k]>m[k-1]&&m[k]>=m[k+1])a[pcOf(k*binHz)]+=m[k]}
      const mx=Math.max(...a)||1;const inBar=Array.isArray(notes[0])?(notes[b%notes.length]||[]):notes;   /* one list = one pattern over every bar; a list of lists = one per bar (song chain) */const bad=[];
      inBar.forEach(n=>{const pc=((n.n%12)+12)%12,v=a[pc]/mx,semi=[(pc+1)%12,(pc+11)%12].map(q=>a[q]/mx);if(v<.2&&Math.max(...semi)>.35)bad.push(nm(n.n)+' (a half step from '+NN[semi[0]>semi[1]?(pc+1)%12:(pc+11)%12]+' in the loop)')});
      res.push({bar:b+1,loop_notes:NN.filter((_,i)=>a[i]/mx>.3).join(' '),clashes:bad.slice(0,6)})}
    const nb=res.reduce((u,r)=>u+r.clashes.length,0);return {fit:nb===0?'good':nb<3?'a few clashes':'clashes',bars:res}}

  /* a melody: YIN pitch per 16th, merged into notes (for a bass stem, a vocal, a lead) */
  function melody(x,sr,beat,bars){const st=beat/4,win=Math.floor(sr*.046),notes=[];let cur=null;
    for(let i=0;i<bars*16;i++){const at=Math.floor(i*st),f=yin(x,at,win,sr),m=f?Math.round(69+12*Math.log2(f/440)):null;
      if(m!=null&&cur&&cur.n===m&&cur.s+cur.l===i)cur.l++;else{if(cur)notes.push(cur);cur=m!=null?{s:i,l:1,n:m}:null}}
    if(cur)notes.push(cur);return notes.filter(n=>n.l>=1).slice(0,64).map(n=>({step:n.s%16,bar:Math.floor(n.s/16)+1,len:n.l,note:nm(n.n)}))}
  function yin(x,at,W,sr,fmin){if(at+2*W>=x.length)return 0;let e=0;for(let i=0;i<W;i++)e+=x[at+i]*x[at+i];if(e/W<1e-5)return 0;
    const minT=Math.floor(sr/1000),maxT=Math.min(W-1,Math.floor(sr/(fmin||40))),d=new Float32Array(maxT+1);
    for(let t=1;t<=maxT;t++){let s=0;for(let i=0;i<W;i++){const v=x[at+i]-x[at+i+t];s+=v*v}d[t]=s}
    let run=0;for(let t=1;t<=maxT;t++){run+=d[t];d[t]=d[t]*t/(run||1)}
    for(let t=minT;t<=maxT;t++){if(d[t]<.15){while(t+1<=maxT&&d[t+1]<d[t])t++;const a=d[t-1]||d[t],b=d[t],c=d[t+1]||d[t],p=(a-c)/(2*(a-2*b+c)||1);return sr/(t+(isFinite(p)?p:0))}}return 0}

  /* a small Standard MIDI File reader: notes per track, in 16ths */
  function readMidi(ab){const v=new DataView(ab);let p=0;const str=n=>{let s='';for(let i=0;i<n;i++)s+=String.fromCharCode(v.getUint8(p+i));p+=n;return s};
    if(str(4)!=='MThd')throw new Error('not a MIDI file');const hl=v.getUint32(p);p+=4;const ntr=v.getUint16(p+2),div=v.getUint16(p+4);p+=hl;const ppq=div&0x8000?480:div,out=[];
    for(let t=0;t<ntr&&p<v.byteLength;t++){if(str(4)!=='MTrk')break;const len=v.getUint32(p);p+=4;const end=p+len;let tick=0,rs=0,name='',on={},notes=[];
      const vlq=()=>{let n=0,b;do{b=v.getUint8(p++);n=(n<<7)|(b&127)}while(b&128);return n};
      while(p<end){tick+=vlq();let s=v.getUint8(p);if(s<128)s=rs;else p++;
        if(s===0xFF){const ty=v.getUint8(p++),l=vlq();if(ty===3||ty===4){name=str(l)}else p+=l}
        else if(s===0xF0||s===0xF7){p+=vlq()}
        else{rs=s;const hi=s&0xF0,ch=s&15,a=v.getUint8(p++),b=(hi===0xC0||hi===0xD0)?0:v.getUint8(p++);
          if(hi===0x90&&b>0)on[ch*128+a]={t:tick,vel:b/127};else if(hi===0x80||(hi===0x90&&b===0)){const o=on[ch*128+a];if(o){notes.push({s:o.t/(ppq/4),l:Math.max(.25,(tick-o.t)/(ppq/4)),n:a,v:o.vel});delete on[ch*128+a]}}}}
      p=end;if(notes.length)out.push({name:name||('track '+(t+1)),notes})}
    return out}

  /* ---------------- Suno: stems and MIDI ---------------- */
  const T=()=>window.__sunoTools;
  const wait=ms=>new Promise(z=>setTimeout(z,ms));
  async function stems(sm,mode,onInfo){const st=T();if(!st||!st.ready())throw new Error('Suno is not connected in this app');let id=st.clipOf(sm.id);if(!id)id=await st.upload(sm,onInfo);
    const g=await st.call('audio-stems-create',{id,mode,idempotency_key:'seq3-'+Math.random().toString(36).slice(2)+Date.now().toString(36)});
    const gid=st.dig(g,'group_id')||st.dig(g,'id');if(!gid)throw new Error('Suno did not start the split');let r=g,t0=Date.now();
    while(Date.now()-t0<300000){const s=String(st.dig(r,'status')||'pending');if(s!=='pending'&&s!=='processing')break;onInfo&&onInfo('Suno is splitting · '+Math.round((Date.now()-t0)/1000)+' s');await wait(5000);r=await st.call('audio-stems-retrieve',{id,group_id:gid})}
    const all=[];(function walk(o,d){if(!o||typeof o!=='object'||d>6)return;if(Array.isArray(o)){o.forEach(e=>walk(e,d+1));return}if(o.audio_id){all.push(o);return}Object.values(o).forEach(e=>walk(e,d+1))})(r,0);
    if(!all.length)throw new Error('Suno gave no stems ('+String(st.dig(r,'status')||'?')+')');
    const take1=all.filter(s=>!s.take||s.take===1||s.take==='1'||s.take===all[0].take);const got=[];
    for(const s of take1){const part=String(s.stem||s.part||s.name||s.title||s.type||'stem').toLowerCase();onInfo&&onInfo('downloading '+part);
      try{const res=await st.getClip(s.audio_id,'stem '+part+' · '+String(sm.name||'').replace(/^suno /,'').slice(0,28),sm.kind==='loop'?sm.bpm:null,null,sm.kind==='loop');const s2=SMP.get(res.sid);got.push({part,sample:res.sid,name:res.name,quiet:!!(s2&&s2.pk!=null&&s2.pk<.02)})}
      catch(e){got.push({part,error:String(e.message||e)})}}
    return got}
  async function midi(sm,onInfo){const st=T();if(!st||!st.ready())throw new Error('Suno is not connected in this app');let id=st.clipOf(sm.id);if(!id)id=await st.upload(sm,onInfo);
    let r=null,t0=Date.now();for(;;){r=await st.call('audio-midi',{id});const s=String(st.dig(r,'status')||'');if(s==='ok'||st.dig(r,'url'))break;if(s==='failed')throw new Error('Suno could not transcribe it (nothing was charged)');
      const why=st.dig(r,'reason');if(why&&s!=='processing')throw new Error('Suno: '+why+(why==='plan_required'?' – MIDI needs a Suno plan with Studio':''));if(Date.now()-t0>240000)throw new Error('Suno took too long');onInfo&&onInfo('Suno is transcribing · '+Math.round((Date.now()-t0)/1000)+' s');await wait(4000)}
    const url=st.dig(r,'url');const f=await st.fetch(url,'midi '+sm.name);const ab=await (await fetch(f.u)).arrayBuffer();return readMidi(ab)}

  window.__ear={analyze,fit,melody,readMidi,stems,midi,isStem:sm=>/^stem /i.test(String(sm&&sm.name||''))};
})();
