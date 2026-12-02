/* ================= (v376) KEY AND CHORDS FROM A LOOP: the Starter can take its key and chords from a loop in a loop slot
   (a Suno loop after get, or any loop). The loop is listened to: a chromagram of the whole loop gives the key (major or minor,
   against Krumhansl's key profiles), and one per bar (4 or 8 parts) gives the chord, picked from the key's own chords
   (minor: i m7 · III maj7 · iv m7 · v m7 · VI maj7 · VII 7; major: I maj7 · ii m7 · iii m7 · IV maj7 · V 7 · vi m7), the
   low notes counting extra for the root. The Starter gets the key, the scale and the chords as its own progression, so the
   synths that follow it ("patterns follow") play in the same key and on the same chords. Undo in the Starter brings back the old. ================= */
(()=>{
  const NN=typeof STX_NN!=='undefined'?STX_NN:['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
  /* radix-2 FFT, in place */
  function fft(re,im){const n=re.length;for(let i=1,j=0;i<n;i++){let b=n>>1;for(;j&b;b>>=1)j^=b;j^=b;if(i<j){let t=re[i];re[i]=re[j];re[j]=t;t=im[i];im[i]=im[j];im[j]=t}}
    for(let len=2;len<=n;len<<=1){const a=-2*Math.PI/len,wr=Math.cos(a),wi=Math.sin(a);for(let i=0;i<n;i+=len){let cr=1,ci=0;for(let k=0;k<len/2;k++){const u=i+k,v=u+len/2,xr=re[v]*cr-im[v]*ci,xi=re[v]*ci+im[v]*cr;re[v]=re[u]-xr;im[v]=im[u]-xi;re[u]+=xr;im[u]+=xi;const t=cr*wr-ci*wi;ci=cr*wi+ci*wr;cr=t}}}}
  /* chroma of one stretch of the sound: [all 12, bass 12] */
  function chroma(buf,a,b){const sr=buf.sampleRate,n=8192,hop=4096,ch=buf.numberOfChannels,L=buf.getChannelData(0),R=ch>1?buf.getChannelData(1):L,c=new Float64Array(12),lo=new Float64Array(12);
    const re=new Float64Array(n),im=new Float64Array(n),win=new Float64Array(n);for(let i=0;i<n;i++)win[i]=.5-.5*Math.cos(2*Math.PI*i/n);
    let pk=0,en=0;const s0=Math.max(0,Math.floor(a*sr)),s1=Math.min(L.length,Math.floor(b*sr));
    for(let st=s0;st+n<=s1||st===s0;st+=hop){for(let i=0;i<n;i++){const k=st+i;re[i]=k<L.length?(L[k]+R[k])*.5*win[i]:0;im[i]=0}fft(re,im);
      /* tonal or not: the share of the energy (100–2200 Hz) that sits in sharp spectral peaks; notes give peaks, drums and noise do not */
      {const k0=Math.ceil(100*n/sr),k1=Math.floor(2200*n/sr),M=new Float64Array(k1-k0+1),cs=new Float64Array(k1-k0+2);for(let k=k0;k<=k1;k++){M[k-k0]=Math.hypot(re[k],im[k]);cs[k-k0+1]=cs[k-k0]+M[k-k0]}
        for(let i=0;i<M.length;i++){const lo=Math.max(0,i-15),hi=Math.min(M.length,i+16),avg=(cs[hi]-cs[lo])/(hi-lo),e=M[i]*M[i];en+=e;if(M[i]>3*avg&&(i===0||M[i]>=M[i-1])&&(i===M.length-1||M[i]>=M[i+1]))pk+=e}}
      for(let k=2;k<n/2;k++){const f=k*sr/n;if(f<50||f>2200)continue;const m=69+12*Math.log2(f/440),mr=Math.round(m);if(Math.abs(m-mr)>.35)continue;
        const mag=Math.sqrt(re[k]*re[k]+im[k]*im[k]),pc=((mr%12)+12)%12;c[pc]+=mag;if(f<170)lo[pc]+=mag}
      if(st+n>s1)break}
    return [c,lo,pk/(en||1)]}
  const MAJ=[6.35,2.23,3.48,2.33,4.38,4.09,2.52,5.19,2.39,3.66,2.29,2.88],MIN=[6.33,2.68,3.52,5.38,2.6,3.53,2.54,4.75,3.98,2.69,3.34,3.17];
  function corr(c,P,r){let sa=0,sb=0;for(let i=0;i<12;i++){sa+=c[(i+r)%12];sb+=P[i]}sa/=12;sb/=12;let num=0,da=0,db=0;for(let i=0;i<12;i++){const x=c[(i+r)%12]-sa,y=P[i]-sb;num+=x*y;da+=x*x;db+=y*y}return num/Math.sqrt(da*db||1)}
  const IV={m7:[[0,1],[3,.8],[7,.6],[10,.4]],maj7:[[0,1],[4,.8],[7,.6],[11,.4]],'7':[[0,1],[4,.8],[7,.6],[10,.45]]};
  const DEG={moll:[[0,'m7'],[3,'maj7'],[5,'m7'],[7,'m7'],[8,'maj7'],[10,'7']],dur:[[0,'maj7'],[2,'m7'],[4,'m7'],[5,'maj7'],[7,'7'],[9,'m7']]};
  /* the whole analysis: {root, mode, ch:[[deg,q]…], names} */
  function analyze(sm){const b=sm&&sm.buf;if(!b)return null;const dur=b.duration,bars=Math.max(1,sm.bars||Math.round(dur*(S.bpm||120)/240)||1);
    const use=Math.min(bars,8)*(dur/bars),n=bars>=8?8:4,seg=use/n;
    const [all,,ton]=chroma(b,0,use);let best={r:0,m:'moll',v:-9};for(let r=0;r<12;r++){const a=corr(all,MAJ,r),m=corr(all,MIN,r);if(a>best.v)best={r,m:'dur',v:a};if(m>best.v)best={r,m:'moll',v:m}}
    const ch=[];for(let i=0;i<n;i++){const [c,lo]=chroma(b,i*seg,(i+1)*seg),tot=c.reduce((x,y)=>x+y,0)||1,lt=lo.reduce((x,y)=>x+y,0)||1;let pick=DEG[best.m][0],pv=-1;
      for(const [d,q] of DEG[best.m]){const root=(best.r+d)%12,inC=new Set(IV[q].map(([iv])=>(root+iv)%12));let v=0;for(const [iv,w] of IV[q])v+=w*c[(root+iv)%12]/tot;
        /* notes outside the chord count against it, the lowest notes for its root */for(let pc=0;pc<12;pc++)if(!inC.has(pc))v-=.3*c[pc]/tot;v+=.8*lo[root]/lt;if(d===0)v*=1.04;if(v>pv){pv=v;pick=[d,q]}}ch.push(pick)}
    /* major and its relative minor share their notes: the loop's first chord says which is home */
    if(best.m==='dur'&&ch[0][0]===9){best={r:(best.r+9)%12,m:'moll',v:best.v};for(const c2 of ch)c2[0]=(c2[0]+3)%12}
    else if(best.m==='moll'&&ch[0][0]===3){best={r:(best.r+3)%12,m:'dur',v:best.v};for(const c2 of ch)c2[0]=(c2[0]+9)%12}
    const names=ch.map(([d,q])=>NN[(best.r+d)%12]+q);
        return {root:best.r,mode:best.m,ch,names,conf:best.v,ton,clear:ton>.28&&best.v>.5}}
  /* into the Starter */
  /* L = the loop slot it plays in: its transpose (tr) and, when the pitch is not locked to the tempo, the tempo change move the key that is heard */
  function shiftOf(L,sm){if(!L)return 0;let st=L.tr||0;if(typeof loopLocked==='function'&&!loopLocked(L)&&sm.bpm)st+=12*Math.log2((S.bpm||120)/sm.bpm);return Math.round(st)}
  function apply(sm,L){const A0=analyze(sm);if(!A0){toast('The loop could not be read');return null}
    if(!A0.clear){toast('No clear key in '+sm.name+' · sounds like drums · the Starter is unchanged');return null}
    const sh=((shiftOf(L,sm)%12)+12)%12,A=Object.assign({},A0,{root:(A0.root+sh)%12});A.names=A.ch.map(([d,q])=>NN[(A.root+d)%12]+q);
    const P=stx();try{if(typeof stxHistPush==='function')stxHistPush()}catch(e){globalThis.__el&&globalThis.__el(e)}
    P.root=A.root;P.mode=A.mode;P.prog=0;P.src='starter';P.custom={mode:A.mode,ch:A.ch.map(e=>e.slice()),nm:'from loop'};
    if(window.__stxCommit)window.__stxCommit(true);else{save();if(STX.E)STX.E.apply(P)}
    toast(`${NN[A.root]} ${A.mode==='moll'?'minor':'major'} · ${A.names.join(' ')} → Starter`);return A}
  window.__keyFromLoop={analyze,apply};

  /* the button in the Starter card, next to "chords from": pick a loop slot that has a sound */
  const row=document.querySelector('.card[data-card="starter"] .sx-fol')||document.querySelector('.sx-fol');if(!row)return;
  const st=document.createElement('style');st.textContent=`.kfl-m{position:fixed;z-index:6600;min-width:220px;background:#1C1E20;box-shadow:inset 0 0 0 1px #373738,0 20px 50px -16px rgba(0,0,0,.7);padding:6px;display:flex;flex-direction:column;gap:4px;font-family:var(--f-mono)}
.kfl-m button{height:34px;border:0;border-radius:0;background:transparent;color:#F5F5F2;box-shadow:inset 0 0 0 1px #373738;font:500 10.5px var(--f-mono);text-align:left;padding:0 10px;cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.kfl-m button:hover{box-shadow:inset 0 0 0 1px #4E4F52}.kfl-m small{display:block;padding:4px 4px 2px;font-size:9.5px;color:rgba(245,245,242,.5)}`;document.head.appendChild(st);
  const btn=document.createElement('button');btn.dataset.kfl='';btn.title='Key and chords from a loop: the Starter (and the synths that follow it) take them from the loop';btn.textContent='key from loop';
  const mid=row.querySelector('[data-mid]');row.insertBefore(btn,mid||null);
  let menu=null;const close=()=>{if(menu){menu.remove();menu=null;removeEventListener('pointerdown',out,true)}};const out=e=>{if(menu&&!menu.contains(e.target)&&e.target!==btn)close()};
  btn.onclick=()=>{if(menu){close();return}const L=(S.loops||[]).map((l,k)=>({k,sm:l&&l.sid&&SMP.get(l.sid)})).filter(x=>x.sm),inSlot=new Set(L.map(x=>x.sm));
    /* then the other loops in the library (newest first), e.g. Suno sounds not in a slot */
    const more=[...SMP.values()].filter(sm=>sm&&sm.kind==='loop'&&!inSlot.has(sm)).reverse().slice(0,10);
    menu=document.createElement('div');menu.className='kfl-m';
    menu.innerHTML=L.length||more.length?'<small>key and chords from</small>':'<small>add a loop first (loops card or Suno)</small>';
    L.forEach(({k,sm})=>{const b=document.createElement('button');b.textContent=`loop ${k+1} · ${sm.name}`;b.onclick=async()=>{close();try{initAudio();await ensureBuf(sm)}catch(e){globalThis.__el&&globalThis.__el(e)}apply(sm,S.loops[k])};menu.appendChild(b)});
    more.forEach(sm=>{const b=document.createElement('button');b.textContent=sm.name;b.onclick=async()=>{close();try{initAudio();await ensureBuf(sm)}catch(e){globalThis.__el&&globalThis.__el(e)}apply(sm)};menu.appendChild(b)});
    document.body.appendChild(menu);const r=btn.getBoundingClientRect(),w=menu.offsetWidth,h=menu.offsetHeight;
    menu.style.left=Math.max(8,Math.min(innerWidth-w-8,r.left))+'px';menu.style.top=(r.bottom+h+8<innerHeight?r.bottom+6:Math.max(8,r.top-h-6))+'px';
    setTimeout(()=>addEventListener('pointerdown',out,true),0)};
})();
