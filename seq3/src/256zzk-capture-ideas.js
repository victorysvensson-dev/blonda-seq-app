/* ================= (v539) CAPTURE and IDEAS THAT MOVE (modular step 6) =================
   1) CAPTURE (Exo Audio Strukt: "always records the last 60 seconds … there is no record button"): whatever SEQ.3 plays is kept
      for the last minute; the capture button in the menu (≡) saves it as a WAV.
      - in the app, with the C++ engine playing: the engine keeps its master (Host::captureWav, ~87 s, 16-bit), the bridge saves the
        file (Bridge.swift N.capture → ShellController "capture" → the same save as an export);
      - in the browser (the page's own audio): a small recorder worklet on the master output (A.out) keeps 60 s; the WAV is built here
        and saved like an export (152 saveBlob).
   2) IDEAS THAT MOVE (Victory: "ja, idéer får fx-kedjor"): after the idea's own chains (256zm), a new idea now and then adds one of the
      new modular pieces to a layer – unison width on the chords or the air, a talking formant or a harmony on the top line, a little
      fold on the sub (mono-safe), a stutter fill on the hats – and sometimes the movement: ANIMATE on the chords' chain (slow, small)
      or the kick pumping the synths a little (club). Everything is marked auto:'idea' (rack effects, 213) / an:'idea' (links), so the
      next idea or "new sounds" replaces it, and anything turned by hand becomes yours (213 drops the mark; a link moved in the links
      tab is kept as it is). Locked tracks are left alone. Odds kept low: Victory wants real sounds, not too much fx (memory).
   Thought through: the extras go through the same rack functions as a hand-added effect (213 changed → web worklet and native
   rack), links through 256zzh (native linksBlock). The idea screen's undo / memories keep rack chains (197 fxa) but not links:
   going back to an older idea keeps the newest idea links until the next idea (they are harmless where their effect is gone). ================= */
(()=>{const log=e=>{globalThis.__el&&globalThis.__el(e)},R=Math.random,uid=()=>Math.random().toString(36).slice(2,9);
  /* ---------------- 1) capture ---------------- */
  const SEC=60;let rec=null;
  const REC_W=`class BlondaCap extends AudioWorkletProcessor{constructor(o){super();const n=Math.ceil(sampleRate*${SEC});this.L=new Float32Array(n);this.R=new Float32Array(n);this.w=0;this.n=0;
    this.port.onmessage=e=>{if(e.data&&e.data.get){const N=Math.min(this.n,this.L.length),L=new Float32Array(N),R=new Float32Array(N),s=(this.w-N+this.L.length)%this.L.length;for(let k=0;k<N;k++){const i=(s+k)%this.L.length;L[k]=this.L[i];R[k]=this.R[i]}this.port.postMessage({L,R,sr:sampleRate},[L.buffer,R.buffer])}}}
    process(ins){const i=ins[0];if(i&&i[0]){const a=i[0],b=i[1]||a,M=this.L.length;for(let k=0;k<a.length;k++){this.L[this.w]=a[k];this.R[this.w]=b[k];this.w=(this.w+1)%M}this.n=Math.min(M,this.n+a.length)}return true}}
    registerProcessor('blonda-cap',BlondaCap);`;
  function ensureRec(){if(rec||typeof ctx==='undefined'||!ctx||!ctx.audioWorklet||!A||!A.out)return;rec={busy:true};
    wkLoad(ctx,'cap',REC_W).then(()=>{const n=new AudioWorkletNode(ctx,'blonda-cap',{numberOfInputs:1,numberOfOutputs:0,channelCount:2,channelCountMode:'explicit'});A.out.connect(n);rec={n}}).catch(e=>{rec=null;log(e)})}
  setInterval(()=>{try{ensureRec()}catch(e){log(e)}},1000);
  const wav=(L,Rr,sr)=>{const n=L.length,b=new ArrayBuffer(44+n*4),v=new DataView(b),s=(o,t)=>{for(let k=0;k<t.length;k++)v.setUint8(o+k,t.charCodeAt(k))};
    s(0,'RIFF');v.setUint32(4,36+n*4,true);s(8,'WAVEfmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,2,true);v.setUint32(24,sr,true);v.setUint32(28,sr*4,true);v.setUint16(32,4,true);v.setUint16(34,16,true);s(36,'data');v.setUint32(40,n*4,true);
    const q=x=>Math.round(Math.max(-1,Math.min(1,x))*32767);for(let k=0;k<n;k++){v.setInt16(44+k*4,q(L[k]),true);v.setInt16(46+k*4,q(Rr[k]),true)}return new Blob([b],{type:'audio/wav'})};
  const fname=()=>{const d=new Date(),p=x=>String(x).padStart(2,'0');return 'SEQ3 capture '+d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate())+' '+p(d.getHours())+'.'+p(d.getMinutes())+'.'+p(d.getSeconds())+'.wav'};
  async function capture(){const name=fname();try{
      const nat=!!(globalThis.__natOn&&__natOn()),N=window.__blonda;
      if(nat&&N&&typeof N.capture==='function'){await N.capture({secs:SEC,name});toast('Saved '+name);return true}
      if(!rec||!rec.n){toast('capture · nothing has played yet');return false}
      const d=await new Promise((res,rej)=>{const t=setTimeout(()=>rej(new Error('capture timed out')),4000);rec.n.port.onmessage=e=>{clearTimeout(t);res(e.data)};rec.n.port.postMessage({get:1})});
      if(!d||!d.L||d.L.length<1000){toast('capture · nothing has played yet');return false}
      return await saveBlob(wav(d.L,d.R,d.sr),name)}
    catch(e){const c=e&&e.code;toast(c==='declined'?'capture · cancelled':c==='empty'?'capture · nothing has played yet':'capture · could not save');log(e);return false}}
  /* the button: in the menu (≡), its own row (the top row is full: one more button there breaks it into two rows at 1400 px) */
  try{const set0=document.querySelector('.mmenu .dock-set'),dd=set0&&set0.parentNode,ref=document.getElementById('palBtn');if(dd&&!document.getElementById('capBtn')){
      const set=document.createElement('div');set.className='dock-set';set.innerHTML='<div class="dk-lab">capture · the last 60 seconds, always</div><div class="dk-row"></div>';
      const b=document.createElement('button');b.id='capBtn';b.setAttribute('data-noi18n','');b.className=(ref&&ref.className)||'hx-b';b.title='Capture: save the last 60 seconds as a WAV';
      b.innerHTML='<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><circle cx="8" cy="8" r="5.6"/><circle cx="8" cy="8" r="2" fill="currentColor" stroke="none"/></svg><span>save last 60 s</span>';
      b.addEventListener('click',async()=>{b.classList.add('cap-on');await capture();b.classList.remove('cap-on')});set.lastElementChild.appendChild(b);dd.appendChild(set);
      const st=document.createElement('style');st.textContent='#capBtn{display:inline-flex;align-items:center;gap:7px}#capBtn span{font:600 10px var(--f-mono);letter-spacing:.06em}#capBtn.cap-on{background:#E9C54A;color:#17181A}';document.head.appendChild(st)}}catch(e){log(e)}
  /* ---------------- 2) ideas that move ---------------- */
  const act=window.__duoActs,RK=window.__rk;
  const LT=typeof STX_LTRK!=='undefined'?STX_LTRK:{ack:'keys',klo:'lead',sub:'bass',luft:'pad'};
  const free=id=>!(S.lock&&S.lock[id]);
  const full=(t,p)=>{const d=RK.DEFS[t];if(!d)return null;const o={};d.ps.forEach(q=>o[q.k]=q.def);return Object.assign(o,p)};
  const putX=(id,t,p,first)=>{const tg='c:'+id,A=RK.arrOf(tg);if(A.length>=8||A.some(x=>x.t===t))return null;const e={id:uid(),t,on:1,p:full(t,p),auto:'idea'};if(first)A.unshift(e);else A.push(e);RK.changed(null,true,tg);return e};
  const r=(a,b)=>+(a+R()*(b-a)).toFixed(3);
  function extras(){try{const P=stx();if(!P||!P.ls)return;const fam=(window.__ideaFam&&__ideaFam())||'any',L=window.__links,on=l=>P.on&&P.lay&&P.lay[l]&&P.ls[l];
      if(L){const list=L.list();for(let i=list.length-1;i>=0;i--)if(list[i]&&list[i].an==='idea')list.splice(i,1)}
      if(on('ack')&&free(LT.ack)&&R()<.22)putX(LT.ack,'unison',{voices:3,detune:r(6,10),width:r(.5,.7),drift:.3,mix:r(.3,.42)},true);
      if(on('luft')&&free(LT.luft)&&R()<.3)putX(LT.luft,'unison',{voices:6,detune:r(10,16),width:1,drift:.4,mix:r(.4,.55)},true);
      if(on('klo')&&free(LT.klo)){const x=R();if(x<.12)putX(LT.klo,'formant',{vowel:r(0,4),depth:r(.2,.35),sync:1,reso:r(.35,.5),drive:.15,mix:r(.3,.42)},true);else if(x<.22)putX(LT.klo,'harmony',{i1:12,g1:r(.2,.3),i2:7,g2:0,i3:-12,g3:0,mix:r(.3,.4)},true)}
      if(on('sub')&&free(LT.sub)&&(fam==='club'||fam==='synth')&&R()<.15)putX(LT.sub,'fold',{mode:0,drive:r(.12,.22),bias:0,tone:.55,out:-3,mix:r(.35,.5)},true);
      /* a stutter fill on the hats, once in a while: the last two sixteenths of the bar */
      const hat=TRACKS.find(t=>t.id==='hat'),hi=TRACKS.indexOf(hat);
      if(L&&hat&&free('hat')&&hi>=0&&S.pats&&S.pats[S.pat]&&S.pats[S.pat][hi]&&S.pats[S.pat][hi].some(c=>c&&c.v>0)&&R()<.12){const e=putX('hat','repeat',{div:3,decay:.25},false);
        if(e){L.togglePat('c:hat',e.id);const row=L.patOf('c:hat',e.id);if(row){row.st=[0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1];row.an='idea'}}}
      /* movement: the chords' chain breathes (slow, small), or the kick pumps the synths a little */
      if(L&&on('ack')&&free(LT.ack)&&R()<.3){const A=RK.arrOf('c:'+LT.ack).filter(e=>e.on);const c=[];A.forEach(e=>(RK.DEFS[e.t]?RK.DEFS[e.t].ps:[]).forEach(q=>{if(!q.opts&&!q.int&&/^(freq|mix|depth|center|vowel)$/.test(q.k))c.push({e,q})}));
        c.slice(0,2).forEach(({e,q},k)=>{const row={id:uid(),src:'',how:'lfo',bt:[8,16][k%2],sh:0,ph:+(k*.5).toFixed(2),tg:'c:'+LT.ack,fx:e.id,k:q.k,amt:+((R()<.5?-1:1)*r(.06,.14)).toFixed(3),a:.005,r:.2,an:'idea'};L.stamp(row);L.list().push(row)})}
      if(L&&fam==='club'&&R()<.25)['keys','pad'].forEach(id=>{if(free(id)&&on(id==='keys'?'ack':'luft'))L.list().push({id:uid(),src:'kick',how:'hit',tg:'c:'+id,fx:'',k:'vol',amt:-r(.18,.3),a:.004,r:.2,an:'idea'})});
      try{L&&L.paint()}catch(e){log(e)}}catch(e){log(e)}}
  if(act&&RK)['idea','snd'].forEach(k=>{const f=act[k];if(typeof f!=='function')return;act[k]=function(){const m=f.apply(this,arguments);extras();return m}});
  /* a link the user turns in the links tab is theirs: it loses the idea mark (as an effect does in 213) */
  window.__capture={capture,wav};
})();
