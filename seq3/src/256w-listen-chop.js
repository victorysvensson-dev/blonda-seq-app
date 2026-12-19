/* ================= (v411) rec · listen: a drum records itself into a chop. SEQ.3 listens to the microphone (or the app's audio
   input); every sound loud enough is recorded until it goes quiet and becomes the next part of one sample, chopped at each
   sound, on the drum you are on. Start it from the editor module (● rec) or the sample editor (● rec next to chop).
   The sensitivity sets how loud a sound must be; it stops by itself after 8 or 16 parts, or when you press "use". ================= */
(()=>{const st=document.createElement('style');st.textContent=`
.lc-ov{position:fixed;left:50%;bottom:calc(18px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:1200;width:min(560px,calc(100vw - 24px));background:#151615;color:#ECEAE3;
  box-shadow:0 0 0 1px rgba(255,255,255,.12),0 20px 60px rgba(0,0,0,.6);border-radius:12px;padding:14px 16px 14px;font:500 11px var(--f-mono,ui-monospace,monospace)}
.lc-ov[hidden]{display:none}
.lc-hd{display:flex;align-items:center;gap:8px;margin-bottom:10px}.lc-hd b{font-weight:500;letter-spacing:.04em}.lc-hd i{width:9px;height:9px;border-radius:50%;background:#E5484D;opacity:.35}
.lc-ov.lc-on .lc-hd i{opacity:1;animation:lcb 1s infinite}@keyframes lcb{50%{opacity:.35}}
.lc-st{margin-left:auto;opacity:.6}
.lc-m{position:relative;height:30px;border-radius:4px;background:rgba(255,255,255,.06);overflow:hidden;cursor:pointer;touch-action:none}
.lc-m s{position:absolute;left:0;top:0;bottom:0;width:0;background:#7FD3E8;text-decoration:none}.lc-ov.lc-cap .lc-m s{background:#F2C418}
.lc-m u{position:absolute;top:0;bottom:0;width:2px;background:#E5484D;text-decoration:none}
.lc-m em{position:absolute;right:6px;top:8px;font-style:normal;font-size:9px;opacity:.55;pointer-events:none}
.lc-parts{display:grid;grid-template-columns:repeat(16,minmax(0,1fr));gap:3px;margin:10px 0}
.lc-parts span{height:22px;border-radius:3px;background:rgba(255,255,255,.06)}.lc-parts span.got{background:#F2C418}.lc-parts span.off{opacity:.25}
.lc-row{display:flex;gap:6px;align-items:center;flex-wrap:wrap}.lc-row .sp{flex:1}
.lc-row button{font:inherit;height:30px;padding:0 12px;border:0;border-radius:4px;background:transparent;color:inherit;box-shadow:inset 0 0 0 1px rgba(255,255,255,.18);cursor:pointer}
.lc-row button.on{background:#ECEAE3;color:#111211;box-shadow:none}.lc-row button.go{background:#F2C418;color:#111211;box-shadow:none}.lc-row button:disabled{opacity:.35}
.lc-hint{opacity:.5;font-size:9.5px;margin-top:8px}`;document.head.appendChild(st);
  const ov=document.createElement('div');ov.className='lc-ov';ov.hidden=true;ov.innerHTML=`<div class="lc-hd"><i></i><b class="lc-t">listen</b><span class="lc-st"></span></div>
    <div class="lc-m" title="Drag to set how loud a sound must be"><s></s><u></u><em></em></div><div class="lc-parts"></div>
    <div class="lc-row"><button data-n="8">8 parts</button><button data-n="16">16 parts</button><span class="sp"></span><button data-a="x">cancel</button><button class="go" data-a="ok">use</button></div>
    <div class="lc-hint">make a sound: every sound over the red line becomes the next part · drag in the meter to move the line</div>`;
  document.body.appendChild(ov);
  const $o=q=>ov.querySelector(q);let L=null;
  const dbX=db=>(db+60)/60;   /* the meter: −60 … 0 dB */
  const pref=()=>{try{return JSON.parse(localStorage.getItem('blonda.listen')||'{}')}catch(e){return {}}};
  const keep=o=>{try{localStorage.setItem('blonda.listen',JSON.stringify(Object.assign(pref(),o)))}catch(e){globalThis.__el&&globalThis.__el(e)}};
  function paint(){if(!L)return;$o('.lc-t').textContent='listen · track '+(typeof trkNo==='function'?trkNo(L.i):L.i+1);ov.classList.toggle('lc-on',L.state==='rec');ov.classList.toggle('lc-cap',!!L.cap);
    $o('.lc-st').textContent=L.state==='wait'?'starting …':L.state==='rec'?(L.cap?'recording …':'listening'):L.msg||'';
    $o('.lc-m u').style.left=(dbX(L.db)*100)+'%';$o('.lc-m em').textContent=Math.round(L.db)+' dB';
    $o('.lc-parts').innerHTML=Array.from({length:16},(_,k)=>`<span class="${k<L.parts.length?'got':''}${k>=L.max?' off':''}"></span>`).join('');
    ov.querySelectorAll('[data-n]').forEach(b=>b.classList.toggle('on',+b.dataset.n===L.max));$o('[data-a="ok"]').disabled=!L.parts.length}
  async function open(i){const t=TRACKS[i];if(!t||t.mel){toast('Choose a drum track first');return}
    const api=window.TEX&&TEX.recApi;if(!api){toast('Recording is not available here');return}if(L)await finish(false);
    const P=pref();L={i,state:'wait',db:P.db??-36,max:P.max||16,parts:[],cap:null,pos:0,R:null,lvl:0,msg:''};ov.hidden=false;paint();
    try{if(window.BLONDA_NATIVE&&BLONDA_NATIVE.audioIn){BLONDA_NATIVE.audioIn.open();await new Promise(r=>setTimeout(r,400))}
      L.R=await api.start(null);L.pos=L.R.frames;L.state='rec';paint();loop()}
    catch(e){if(L){L.state='err';L.msg=String(e&&e.message||e||'no input');paint()}toast('Listen: '+(e&&e.message||'no input'))}}
  function loop(){if(!L||L.state!=='rec')return;const api=TEX.recApi,R=L.R,sr=R.sr||48000,B=256,thr=Math.pow(10,L.db/20),pre=Math.round(.008*sr),hold=Math.round(.14*sr),mx=Math.round(2.5*sr);
    while(L.pos+B<=R.frames){const [a,b]=api.grab(R,L.pos,L.pos+B);let pk=0;for(let k=0;k<B;k++){const v=Math.max(Math.abs(a[k]),Math.abs(b[k]));if(v>pk)pk=v}L.lvl=Math.max(pk,L.lvl*.96);
      if(!L.cap){if(pk>thr)L.cap={s:Math.max(R.base||0,L.pos-pre),q:0}}
      else{L.cap.q=pk<thr*.3?L.cap.q+B:0;const len=L.pos+B-L.cap.s;
        if(L.cap.q>=hold||len>=mx){const e=L.pos+B-Math.max(0,L.cap.q-Math.round(.05*sr));const [pa,pb]=api.grab(R,L.cap.s,e);L.parts.push([pa,pb]);L.cap=null;
          if(L.parts.length>=L.max){L.pos+=B;finish(true);return}}}
      L.pos+=B}
    api.drop(R,(L.cap?L.cap.s:L.pos)-Math.round(.2*sr));
    const m=$o('.lc-m s');if(m)m.style.width=Math.max(0,Math.min(100,dbX(20*Math.log10(Math.max(1e-5,L.lvl)))*100))+'%';paint();setTimeout(loop,40)}
  async function finish(use){if(!L)return;const S0=L;L=null;S0.state='done';try{await TEX.recApi.stop()}catch(e){globalThis.__el&&globalThis.__el(e)}try{if(window.BLONDA_NATIVE&&BLONDA_NATIVE.audioIn)BLONDA_NATIVE.audioIn.close()}catch(e){globalThis.__el&&globalThis.__el(e)}
    ov.hidden=true;if(!use||!S0.parts.length)return;
    try{initAudio();const sr=S0.R.sr||48000,gap=Math.round(.02*sr),fd=Math.round(.004*sr);let N=0;S0.parts.forEach(p=>N+=p[0].length+gap);
      const buf=ctx.createBuffer(2,N,sr),c0=buf.getChannelData(0),c1=buf.getChannelData(1),cuts=[];let o=0;
      S0.parts.forEach(([a,b])=>{cuts.push(o/N);const n=a.length;for(let k=0;k<n;k++){const f=Math.min(1,k/fd,(n-1-k)/fd);c0[o+k]=a[k]*f;c1[o+k]=b[k]*f}o+=n+gap});
      const wav=TEX._wav(buf),ab=wav.buffer.slice(wav.byteOffset,wav.byteOffset+wav.byteLength),{pk,max}=peaksOf(buf),t=TRACKS[S0.i];
      const sm={id:uidS(),name:'rec '+new Date().toTimeString().slice(0,5),kind:'hit',bars:0,bpm:0,dur:buf.duration,pk,norm:Math.min(4,.89/(max||1)),mime:'audio/wav',asset:null,t:Date.now(),buf,size:ab.byteLength};
      SMP.set(sm.id,sm);try{await idbPut(Object.assign(smpRec(sm),{data:ab}))}catch(e){globalThis.__el&&globalThis.__el(e)}try{cloudPushSample(sm,ab,true)}catch(e){globalThis.__el&&globalThis.__el(e)}
      /* (v485) the recording goes to the chop module (256zq) with its own cuts, not onto the drum track */
      if(window.__chp){try{renderLib()}catch(e){globalThis.__el&&globalThis.__el(e)}await __chp.load(sm,cuts);return}
      assignHit(sm,S0.i);S.chop[t.id]={sid:sm.id,cuts};save();try{renderLib()}catch(e){globalThis.__el&&globalThis.__el(e)}try{renderAll()}catch(e){globalThis.__el&&globalThis.__el(e)}
      toast(cuts.length+' parts recorded into a chop')}
    catch(e){globalThis.__el&&globalThis.__el(e);toast('Listen: could not make the sample')}}
  ov.addEventListener('click',e=>{const b=e.target.closest('button');if(!b||!L)return;if(b.dataset.n){L.max=+b.dataset.n;keep({max:L.max});if(L.parts.length>=L.max)finish(true);else paint();return}
    if(b.dataset.a==='x')finish(false);else if(b.dataset.a==='ok')finish(true)});
  {const m=$o('.lc-m');const set=e=>{if(!L)return;const r=m.getBoundingClientRect();L.db=Math.max(-60,Math.min(-3,((e.clientX-r.left)/r.width)*60-60));keep({db:L.db});paint()};
    m.addEventListener('pointerdown',e=>{try{m.setPointerCapture(e.pointerId)}catch(_){}set(e);const mv=ev=>set(ev),up=()=>{m.removeEventListener('pointermove',mv);m.removeEventListener('pointerup',up)};m.addEventListener('pointermove',mv);m.addEventListener('pointerup',up)})}
  addEventListener('keydown',e=>{if(e.key==='Escape'&&L){finish(false)}});
  window.__listenChop=open;window.__listen={state:()=>L&&{state:L.state,parts:L.parts.length,db:L.db,max:L.max},finish};
  /* the buttons: next to chop in the sample editor */
  {const c=document.getElementById('sedChop');if(c){const b=document.createElement('button');b.className='sed-b';b.id='sedListen';b.title='Record sounds from the microphone, each one becomes a part';b.textContent='● rec';c.after(b);
    b.onclick=()=>{if(typeof SE!=='undefined'&&SE.i!=null)open(SE.i)}}}
})();
