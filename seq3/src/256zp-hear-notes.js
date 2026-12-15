/* ================= (v477) hear notes: audio to MIDI and chords, free and on the device =================
   A sound (a loop, a stem, a song, a selection in the loop editor) is played into Spotify's Basic Pitch (stems/seqpitch.js, a
   small worker: the 230 kB model ships with the app, the runtime is the one the stems already use) and comes back as the notes
   it hears, polyphonic, with start, end, pitch and strength. From the notes:
   - chords: per beat the notes that sound (time × strength), matched against 16 chord kinds on all 12 roots, the lowest note
     for the root (or a slash chord), extensions only when they are really there; Viterbi so a chord does not flicker, then
     merged into chord changes. Much sharper than the chroma (256j / 256zc) on pads, pianos and stacks.
   - the key: Krumhansl's profiles on the notes (time-weighted), the bass counting extra.
   - parts: the bass (the lowest notes, under E3), the top line (the highest note over the chord notes with it, or a lone high
     note) and the chords.
   - steps: notes on the 16th grid of the sound's tempo, bar by bar (what S.roll holds), for writing into a synth track.
   Thought through before building:
   - only reads audio (ensureBuf); nothing in the project changes here. Writing notes is the loop editor's "midi" panel and the
     assistant (both go through pushHist / undo and syncCells as any note edit); the Starter gets chords through
     __keyFromLoop (its own undo, stxHistPush). Saved projects hold the result as ordinary notes and chords, nothing new.
   - native engine: nothing to port, the result is notes the engine already plays (NATIVE.md notes it).
   - the model is Apache-2.0 (Spotify), bundled with its LICENSE; no network, no credits. The first use loads the runtime
     (the same 24 MB wasm as stems, from the app itself), then it stays loaded.
   - one sound at a time; results are kept per sound (id) for the session, so the editor, the Starter and the assistant share them.
   ================= */
(()=>{
  const NN=typeof STX_NN!=='undefined'?STX_NN:['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
  const nm=m=>NN[((m%12)+12)%12]+(Math.floor(m/12)-1);
  let W=null,wReady=null,wId=0;const wait=new Map();
  function worker(onInfo){if(wReady)return wReady;
    wReady=new Promise((res,rej)=>{let w;try{w=new Worker('stems/seqpitch.js')}catch(e){wReady=null;rej(new Error('hearing notes is not available here'));return}W=w;
      w.onmessage=e=>{const m=e.data;if(m.type==='ready')res(true);else if(m.type==='error'&&m.cmd==='init'){wReady=null;try{w.terminate()}catch(x){}W=null;rej(new Error(m.message))}
        else{const h=wait.get(m.id);if(h)h(m)}};
      w.onerror=e=>{wReady=null;W=null;rej(new Error('the note worker stopped'+(e&&e.message?': '+e.message:'')))};
      onInfo&&onInfo('loading the note model');w.postMessage({cmd:'init',base:String(location.href).replace(/[^/]*$/,'')+'stems/'})});return wReady}
  /* mono at 22050 Hz (the model's rate), a .. b seconds of the buffer, through the browser's own resampler */
  async function mono22(buf,a,b){a=Math.max(0,a||0);b=Math.min(buf.duration,b==null?buf.duration:b);const n=Math.max(1,Math.ceil((b-a)*22050));
    const oc=new OfflineAudioContext(1,n,22050),s=oc.createBufferSource();s.buffer=buf;s.connect(oc.destination);s.start(0,a,b-a);const r=await oc.startRendering();return r.getChannelData(0).slice()}
  const cache=new Map();
  /* the notes of a sound: [{s,e,p,v}] in seconds from the start of the sound (or of a .. b) */
  async function notes(src,o,onInfo){o=o||{};const sm=src&&src.getChannelData?null:src,buf=sm?await ensureBuf(sm):src;if(!buf)throw new Error('the sound could not be read');
    const key=sm&&o.a==null&&o.b==null?sm.id+'|'+(o.clean===false?0:1):null;if(key&&cache.has(key))return cache.get(key);
    await worker(onInfo);const x=await mono22(buf,o.a,o.b);
    const r=await new Promise((res,rej)=>{const id=++wId;wait.set(id,m=>{if(m.type==='prog')onInfo&&onInfo('hearing notes '+Math.round(m.p*100)+' %');else{wait.delete(id);m.type==='done'?res(m.notes):rej(new Error(m.message))}});
      W.postMessage({cmd:'notes',id,x,o:{clean:o.clean!==false}},[x.buffer])});
    if(key){cache.set(key,r);if(cache.size>12)cache.delete(cache.keys().next().value)}return r}

  /* ---- chords from notes ---- */
  const Q=typeof STX_Q!=='undefined'?STX_Q:{'':[0,4,7],m:[0,3,7],'7':[0,4,7,10],maj7:[0,4,7,11],m7:[0,3,7,10],sus2:[0,2,7],sus4:[0,5,7]};
  const QN=typeof STX_QN!=='undefined'?STX_QN:{};
  /* the kinds it may hear, with what each extra note costs (a plain triad wins unless the extra notes really sound) */
  const KINDS=[['',0],['m',0],['7',.05],['maj7',.05],['m7',.05],['sus2',.09],['sus4',.09],['dim',.1],['m7b5',.1],['6',.1],['m6',.1],['add9',.08],['madd9',.08],['9',.1],['m9',.1],['maj9',.1]].filter(([q])=>Q[q]);
  const PCS=KINDS.map(([q,c])=>({q,c,pc:[...new Set(Q[q].map(i=>i%12))]}));
  /* time × strength per pitch class in [a, b), and the lowest note there */
  function weights(N,a,b){const w=new Float64Array(12),lo=new Float64Array(12);const on=N.filter(n=>n.e>a&&n.s<b);
    on.forEach(n=>{const d=Math.min(b,n.e)-Math.max(a,n.s);if(d<=0)return;w[n.p%12]+=d*n.v});
    /* the bass: at a few points in the stretch, the lowest note that sounds */
    for(let k=0;k<4;k++){const t=a+(k+.5)*(b-a)/4;let L=null;on.forEach(n=>{if(n.s<=t&&n.e>t&&(!L||n.p<L.p))L=n});if(L)lo[L.p%12]+=(L.p<55?1:.5)*L.v}
    return {w,lo}}
  function score(W,r,K){const {w,lo}=W;let tot=0,mx=0;for(let i=0;i<12;i++){tot+=w[i];if(w[i]>mx)mx=w[i]}if(tot<=0)return -9;
    const inC=new Set(K.pc.map(i=>(r+i)%12));let v=0;
    K.pc.forEach((i,j)=>{const x=w[(r+i)%12];v+=x*(j<3?1:.85);if(x<.2*mx)v-=.22*tot*(i===0?1.4:1)});
    for(let pc=0;pc<12;pc++)if(!inC.has(pc))v-=1.1*w[pc];
    let lt=0;for(let i=0;i<12;i++)lt+=lo[i];if(lt>0){v+=.35*tot*lo[r]/lt;let other=0;for(let i=0;i<12;i++)if(!inC.has(i))other+=lo[i];v-=.25*tot*other/lt}
    return v/tot-K.c}
  /* chords over a beat grid (bpm, t0 = the first downbeat); returns the changes: [{t, d, r, q, bass, name, bar, beat}] */
  function chords(N,o){o=o||{};const bpm=o.bpm||120,bs=60/bpm,t0=o.t0||0,end=o.end!=null?o.end:Math.max(0,...N.map(n=>n.e));
    /* the top line (the melody) says less about the chord than the notes under it */
    const P=split(N),top=new Set(P.top),NW=N.map(n=>top.has(n)?Object.assign({},n,{v:n.v*.35}):n);
    const nB=Math.max(1,Math.ceil((end-t0)/bs-.01)),seg=[];for(let k=0;k<nB;k++)seg.push(weights(NW,t0+k*bs,t0+(k+1)*bs));
    const C=[];for(let r=0;r<12;r++)PCS.forEach(K=>C.push({r,K}));const nc=C.length,SW=.32;
    /* Viterbi: the score of each chord per beat, a cost for changing; a beat with nothing in it keeps what was there */
    let prev=new Float64Array(nc),back=[];
    for(let k=0;k<nB;k++){const sc=C.map(c=>score(seg[k],c.r,c.K)),empty=sc[0]===-9,cur=new Float64Array(nc),bk=new Int32Array(nc);
      let bi=0;for(let j=1;j<nc;j++)if(prev[j]>prev[bi])bi=j;
      /* chords change most often on the bar, then on its middle, seldom on beats 2 and 4 */const sk=SW*(k%4===0?.55:k%4===2?.85:1.5);
      for(let j=0;j<nc;j++){const stay=prev[j],sw=prev[bi]-sk;if(stay>=sw){cur[j]=stay;bk[j]=j}else{cur[j]=sw;bk[j]=bi}cur[j]+=empty?0:sc[j]}
      back.push(bk);prev=cur}
    let j=0;for(let i=1;i<nc;i++)if(prev[i]>prev[j])j=i;const path=new Array(nB);for(let k=nB-1;k>=0;k--){path[k]=j;j=back[k][j]}
    const out=[];path.forEach((ci,k)=>{const last=out[out.length-1];if(last&&last.ci===ci){last.d+=bs;last.n++}else out.push({ci,t:t0+k*bs,d:bs,k,n:1})});
    /* G then Gmaj9 is one G chord heard twice: neighbours on the same root and of the same family join (the longer names it) */
    const fam=q=>/^m(?!aj)/.test(q)?'m':q==='dim'||q==='m7b5'?'d':/sus/.test(q)?'s':'M';
    for(let i=out.length-1;i>0;i--){const a=out[i-1],b=out[i],A=C[a.ci],B=C[b.ci];if(A.r===B.r&&fam(A.K.q)===fam(B.K.q)){if(b.n>a.n)a.ci=b.ci;a.d+=b.d;a.n+=b.n;out.splice(i,1)}}
    return out.map(x=>{const {r,K}=C[x.ci];let lo=new Float64Array(12);for(let k=x.k;k<x.k+x.n;k++)for(let i=0;i<12;i++)lo[i]+=seg[k].lo[i];
      let b=r,bv=-1;for(let i=0;i<12;i++)if(lo[i]>bv){bv=lo[i];b=i}const inC=K.pc.some(i=>(r+i)%12===b),slash=inC&&b!==r&&lo[b]>1.5*lo[r];
      return {t:+x.t.toFixed(4),d:+x.d.toFixed(4),bar:Math.floor(x.k/4)+1,beat:x.k%4+1,beats:x.n,r,q:K.q,bass:slash?b:r,name:NN[r]+(QN[K.q]??K.q)+(slash?'/'+NN[b]:'')}})}
  /* the key: Krumhansl–Kessler on the time-weighted notes, the bass counting extra */
  const KMAJ=[6.35,2.23,3.48,2.33,4.38,4.09,2.52,5.19,2.39,3.66,2.29,2.88],KMIN=[6.33,2.68,3.52,5.38,2.6,3.53,2.54,4.75,3.98,2.69,3.34,3.17];
  function corr(c,P,r){let sa=0,sb=0;for(let i=0;i<12;i++){sa+=c[(i+r)%12];sb+=P[i]}sa/=12;sb/=12;let n=0,da=0,db=0;for(let i=0;i<12;i++){const x=c[(i+r)%12]-sa,y=P[i]-sb;n+=x*y;da+=x*x;db+=y*y}return n/Math.sqrt(da*db||1)}
  function key(N,ch){const c=new Float64Array(12);N.forEach(n=>{c[n.p%12]+=(n.e-n.s)*n.v*(n.p<55?1.5:1)});let best={root:0,mode:'moll',v:-9};
    for(let r=0;r<12;r++){const a=corr(c,KMAJ,r),m=corr(c,KMIN,r);if(a>best.v)best={root:r,mode:'dur',v:a};if(m>best.v)best={root:r,mode:'moll',v:m}}
    /* major and its relative minor share their notes: the first chord says which is home */
    if(ch&&ch.length){const f=ch[0];if(best.mode==='dur'&&f.r===(best.root+9)%12&&/^m/.test(f.q))best={root:f.r,mode:'moll',v:best.v};
      else if(best.mode==='moll'&&f.r===(best.root+3)%12&&!/^m/.test(f.q)&&f.q!=='dim')best={root:f.r,mode:'dur',v:best.v}}
    return {root:best.root,mode:best.mode,name:NN[best.root]+(best.mode==='moll'?' minor':' major'),conf:+best.v.toFixed(3)}}
  /* parts: bass (the lowest notes under E3), top (from C4: 3+ semitones over the chord notes with it, or alone and 5+ over their middle), chords (the rest) */
  function split(N){const bass=[],top=[],rest=[];const up=N.filter(n=>n.p>=52).map(n=>n.p).sort((a,b)=>a-b),M=up.length?up[up.length>>1]:64;
    N.forEach(n=>{const at=N.filter(m=>m!==n&&m.s<=n.s+.03&&m.e>n.s+.03),mid=at.filter(m=>m.p>=52);
      if(n.p<52&&!at.some(m=>m.p<n.p))bass.push(n);
      /* the top line: over the chord notes that sound with it, or alone and high (a broken chord in the middle stays chords) */
      else if(n.p>=60&&mid.length&&mid.every(m=>m.p<=n.p-3))top.push(n);
      else if(n.p>=60&&!mid.length&&n.p>=M+5)top.push(n);
      else rest.push(n)});
    return {bass,chords:rest,top}}
  /* steps: bar by bar on the 16th grid (q '16' snaps starts and lengths to 16ths, 'off' keeps 1/64 steps) */
  function toSteps(N,o){o=o||{};const st=60/(o.bpm||120)/4,t0=o.t0||0,q=o.q==='off'?.25:1,out=[];
    N.forEach(n=>{let s=Math.round((n.s-t0)/st/q)*q;if(s<0)return;let l=Math.max(q,Math.round((n.e-n.s)/st/q)*q);if(q===1&&l<1)l=1;
      const bar=Math.floor(s/16);out.push({bar,s:+(s-bar*16).toFixed(2),l:Math.min(16,+l.toFixed(2)),n:n.p,v:Math.max(.3,Math.min(1,+(.35+n.v*.9).toFixed(2)))})});
    /* the same pitch twice on one step (a note heard as two) is one note */
    const seen=new Set();return out.filter(x=>{const k=x.bar+'|'+x.s+'|'+x.n;if(seen.has(k))return false;seen.add(k);return true})}
  /* everything about a sound at once (the editor, the Starter and the assistant use this) */
  async function read(src,o,onInfo){o=o||{};const N=await notes(src,o,onInfo);const ch=chords(N,{bpm:o.bpm,t0:o.t0||0,end:o.end});
    return {notes:N,chords:ch,key:key(N,ch),parts:split(N)}}
  /* a standard MIDI file of notes (in seconds), one track per part */
  function midiFile(parts,bpm,name){if(typeof midiSMF!=='function')return null;const st=60/bpm/4;
    return midiSMF(Object.entries(parts).filter(([,N])=>N.length).map(([k,N],i)=>({name:k,ch:i,notes:N.map(n=>({t:n.s/st,d:(n.e-n.s)/st,n:n.p,v:n.v}))})),bpm,name)}
  window.__pitch={notes,chords,key,split,toSteps,read,midiFile,nm};
})();
