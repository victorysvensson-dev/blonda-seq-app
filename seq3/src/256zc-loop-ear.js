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

  async function analyze(sm,opt){opt=opt||{};const buf=await ensureBuf(sm);if(!buf)throw new Error('the sound could not be read');
    const {x,sr}=mono(buf),bpm=sm.kind==='loop'&&sm.bpm?sm.bpm:(typeof bpmNow==='function'?bpmNow():S.bpm),beat=60/bpm*sr,bar=beat*4;
    const bars=Math.max(1,Math.min(16,Math.round(x.length/bar)||1));
    const N=4096,W=hann(N),hop=2048,NB=8192,WB=hann(NB),tot=new Float32Array(12),out={sample:sm.name,tempo:Math.round(bpm*10)/10,bars,seconds:Math.round(buf.duration*100)/100,chords:[],bass:[]};
    const pcOf=f=>((Math.round(12*Math.log2(f/440))+69)%12+12)%12;
    for(let b=0;b<bars;b++){const c=new Float32Array(12),lo=new Float32Array(12);const s0=Math.floor(b*bar),s1=Math.min(x.length,Math.floor((b+1)*bar));
      const beatBass=[];for(let q=0;q<4;q++)beatBass.push(new Float32Array(12));
      for(let at=s0;at+N/2<s1;at+=hop){const m=spec(x,at,N,W),q=Math.min(3,Math.floor((at+N/2-s0)/beat));
        for(let k=2;k<N/2;k++){const f=k*sr/N;if(f<35||f>2200)continue;const v=Math.sqrt(m[k]);if(f<190){lo[pcOf(f)]+=v;beatBass[q][pcOf(f)]+=v}else c[pcOf(f)]+=v}}
      for(let i=0;i<12;i++)tot[i]+=c[i]+lo[i]*.5;
      const sum=c.reduce((s,v)=>s+v,0)||1,lsum=lo.reduce((s,v)=>s+v,0)||1;let best=null;
      for(let r=0;r<12;r++)for(const [q,T] of CH){let sc=0;T.forEach(t=>sc+=c[(r+t)%12]/sum);sc=sc/Math.sqrt(T.length)+.35*lo[r]/lsum;if(!best||sc>best.sc)best={sc,name:NN[r]+q}}
      out.chords.push(best?best.name:'?');
      /* the bass note per beat: the strongest low peak late in the beat (past the kick), with a fine FFT and peak interpolation */
      const bn=[];for(let q=0;q<4;q++){const at=Math.floor(s0+q*beat+beat*.55-NB/2),m=spec(x,at,NB,WB);let k0=-1;
        for(let k=Math.ceil(35*NB/sr);k<=Math.floor(200*NB/sr);k++)if(k0<0||m[k]>m[k0])k0=k;
        let e=0;for(let k=1;k<NB/2;k++)e+=m[k];if(k0<1||m[k0]<e*.004){bn.push('-');continue}
        const a=m[k0-1],b2=m[k0],c2=m[k0+1],d=(a-c2)/(2*(a-2*b2+c2)||1),f=(k0+(isFinite(d)?Math.max(-.5,Math.min(.5,d)):0))*sr/NB;bn.push(nm(Math.round(69+12*Math.log2(f/440))))}
      out.bass.push(bn.join(' '))}
    let key=null;for(let r=0;r<12;r++){const rot=a=>a.map((_,i)=>a[((i-r)%12+12)%12]);const a=corr(Array.from(tot),rot(KMAJ)),m=corr(Array.from(tot),rot(KMIN));
      if(!key||a>key.s)key={s:a,k:NN[r]+' major'};if(m>key.s)key={s:m,k:NN[r]+' minor'}}
    /* major or its relative minor: the chords decide (a progression that starts on, or mostly sits on, the minor tonic is minor) */
    {const r0=NN.indexOf(key.k.split(' ')[0]);if(key.k.endsWith('major')){const rel=NN[(r0+9)%12],isRel=c=>c===rel+'m'||c===rel+'m7';const nRel=out.chords.filter(isRel).length,nMaj=out.chords.filter(c=>c===NN[r0]||c===NN[r0]+'maj7').length;
      if(isRel(out.chords[0])||nRel>nMaj)key.k=rel+' minor'}else{const rel=NN[(r0+3)%12],isRel=c=>c===rel||c===rel+'maj7';const nRel=out.chords.filter(isRel).length,nMin=out.chords.filter(c=>c===NN[r0]+'m'||c===NN[r0]+'m7').length;
      if(isRel(out.chords[0])&&nRel>nMin)key.k=rel+' major'}}
    out.key=key.k;out.key_confidence=Math.round(key.s*100)/100;
    /* where the low end hits: low-band onsets per 16th, over all bars */
    {const n2=1024,w2=hann(n2),st=beat/4,steps=new Float32Array(16);let prev=0;
      for(let i=0;i<bars*16;i++){const m=spec(x,Math.floor(i*st),n2,w2);let e=0;for(let k=1;k<n2/2;k++){const f=k*sr/n2;if(f>=40&&f<=130)e+=m[k];else if(f>130)break}steps[i%16]+=Math.max(0,e-prev);prev=e}
      const mx=Math.max(...steps)||1;out.low_end_hits=Array.from(steps).map(v=>v>mx*.45?'x':'.').join('')}
    if(opt.melody)out.melody=melody(x,sr,beat,Math.min(bars,4));
    return out}

  /* a melody: YIN pitch per 16th, merged into notes (for a bass stem, a vocal, a lead) */
  function melody(x,sr,beat,bars){const st=beat/4,win=Math.floor(sr*.046),notes=[];let cur=null;
    for(let i=0;i<bars*16;i++){const at=Math.floor(i*st),f=yin(x,at,win,sr),m=f?Math.round(69+12*Math.log2(f/440)):null;
      if(m!=null&&cur&&cur.n===m&&cur.s+cur.l===i)cur.l++;else{if(cur)notes.push(cur);cur=m!=null?{s:i,l:1,n:m}:null}}
    if(cur)notes.push(cur);return notes.filter(n=>n.l>=1).slice(0,64).map(n=>({step:n.s%16,bar:Math.floor(n.s/16)+1,len:n.l,note:nm(n.n)}))}
  function yin(x,at,W,sr){if(at+2*W>=x.length)return 0;let e=0;for(let i=0;i<W;i++)e+=x[at+i]*x[at+i];if(e/W<1e-5)return 0;
    const minT=Math.floor(sr/1000),maxT=Math.min(W-1,Math.floor(sr/40)),d=new Float32Array(maxT+1);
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

  window.__ear={analyze,melody,readMidi,stems,midi,isStem:sm=>/^stem /i.test(String(sm&&sm.name||''))};
})();
