/* ================= (v392) EDITOR: one module for the selected track, in place of Sound and FX =================
   The track picked in the pattern (S.sel) is shown here:
   - on top its sound as a picture: a sample's waveform (the part that plays lit, chop cuts, fades), or for a drum without a
     sample its shape (how loud it is over time, from decay); a line runs through it while the sound plays (also with the
     native engine: it follows the page's clock, like the pads).
   - small: the knobs used most (level, decay, tune, tone, pan, space, drive, filter) and the track's insert effects.
   - full screen: everything: the sample editor itself (trim, fades, zoom, reverse, chop, choke, gain) is built in, all sound
     knobs, all fx knobs and every insert effect.
   Sound and FX are hidden while the editor is tested (a button in full screen shows them again). They are to be removed
   later. ================= */
(()=>{const card=document.querySelector('.card[data-card="editor"]'),body=document.getElementById('edBody'),title=document.getElementById('edTitle');if(!card||!body)return;
  const st=document.createElement('style');st.textContent=`
body:not(.ed-classic) .card[data-card="sound"],body:not(.ed-classic) .card[data-card="knobs"]{display:none!important}
.edcard .ed{display:flex;flex-direction:column;gap:0;padding:0 2px 4px}
.edcard .ed-hd{display:flex;align-items:center;gap:8px;height:22px;font:500 9.5px var(--f-mono);letter-spacing:.04em}
.ed-lc{margin-left:4px;font:500 9.5px var(--f-mono);height:22px;padding:0 9px;border:0;border-radius:4px;background:transparent;color:inherit;cursor:pointer;box-shadow:inset 0 0 0 1px rgba(255,255,255,.18)}
.ed-lc:hover{box-shadow:inset 0 0 0 1px #E5484D}
.edcard .ed-hd .ed-tag{opacity:.8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
.edcard .ed-hd .ed-len{margin-left:auto;opacity:.45;white-space:nowrap}
.edcard .ed-hd .ed-led{width:6px;height:6px;border-radius:50%;flex:none;box-shadow:inset 0 0 0 1px rgba(var(--dk-ink,236,234,227),.35)}
.edcard .ed-hd .ed-led.on{background:var(--tc,#F2C318);box-shadow:none}
.edcard .ed-wave{position:relative;height:96px;border-radius:var(--dk-r2,4px);background:rgba(0,0,0,.22);box-shadow:inset 0 0 0 1px var(--dk-line,rgba(255,255,255,.12));overflow:hidden}
.edcard .ed-wave canvas{position:absolute;inset:0;width:100%;height:100%}
.edcard .ed-sec{display:flex;align-items:center;gap:8px;margin:14px 0 8px;font:500 9px var(--f-mono);letter-spacing:.12em;text-transform:uppercase;color:rgba(var(--dk-ink,236,234,227),.5)}
.edcard .ed-sec::after{content:"";flex:1;height:1px;background:var(--dk-line,rgba(255,255,255,.12))}
.edcard .ed-k{display:grid;grid-template-columns:repeat(var(--n,6),minmax(0,1fr));justify-items:center;align-items:start}
.edcard .ed-k>.knob{width:100%;padding:2px 0}
.edcard .ed-k>.knob+.knob{box-shadow:inset 1px 0 0 var(--dk-line,rgba(255,255,255,.08))}
.edcard .ed-fx2{display:grid;grid-template-columns:minmax(0,2fr) minmax(0,4fr);align-items:center;gap:0}
.edcard .ed-fx2>.ed-row{padding-left:12px;box-shadow:inset 1px 0 0 var(--dk-line,rgba(255,255,255,.08));min-height:56px;align-content:center}
.edcard .ed-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.edcard .ed-row button{font:500 10px var(--f-mono);height:26px;padding:0 10px;border:0;border-radius:var(--dk-r2,4px);background:transparent;color:inherit;cursor:pointer;
  box-shadow:inset 0 0 0 1px var(--dk-line,rgba(255,255,255,.16));opacity:.75}
.edcard .ed-row button.on{background:#ECEAE3;color:#111211;box-shadow:none;opacity:1}
.edcard .ed-row button.has{opacity:1}
.edcard .ed-full{display:none}
.fullhost .edcard .ed-full{display:flex;flex-direction:column;gap:12px}
.fullhost .edcard .ed-small{display:none}
.fullhost .edcard .ed-wave{height:clamp(140px,26vh,280px)}
.fullhost .edcard.emb .ed-wave,.fullhost .edcard.emb .ed-snd{display:none}
.fullhost .edcard .ed-k{--n:7}.fullhost .edcard .ed-k[data-set="fx"]{--n:6;max-width:860px}
.edcard .ed-sed{position:static!important;inset:auto!important;display:block!important;background:none!important;padding:0!important;z-index:auto!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important;opacity:1!important}
.edcard .ed-sed .sed-in{position:static!important;width:auto!important;max-width:none!important;max-height:none!important;margin:0!important;transform:none!important;box-shadow:none!important;border:0!important;background:transparent!important;padding:0!important;animation:none!important}
.edcard .ed-sed .sed-h,.edcard .ed-sed #sedOk{display:none!important}
.edcard .ed-sed .sed-wave{height:clamp(150px,30vh,320px)!important}
#sed.ed-emb{display:none!important}
.edcard .ed-empty{font:500 10px var(--f-mono);opacity:.5;padding:4px 0}
.fullhost .edcard .ed-full .ed-sec:first-of-type{margin-top:6px}`;document.head.appendChild(st);
  try{if(localStorage.getItem('seq3-edclassic')==='1')document.body.classList.add('ed-classic')}catch(e){globalThis.__el&&globalThis.__el(e)}
  body.innerHTML=`<div class="ed-hd"><i class="ed-led"></i><span class="ed-tag"></span><span class="ed-len"></span><button class="ed-lc" title="Record sounds from the microphone into a chop on this drum">● rec chop</button></div>
    <div class="ed-wave"><canvas></canvas></div>
    <div class="ed-small"><div class="ed-sec">sound</div><div class="ed-k" data-set="small" style="--n:6"></div>
      <div class="ed-sec">fx</div><div class="ed-fx2"><div class="ed-k" data-set="smallfx" style="--n:2"></div><div class="ed-row" data-ins="small"></div></div></div>
    <div class="ed-full"><div class="ed-sed sed" hidden></div>
      <div class="ed-sec ed-snd">sound</div><div class="ed-k ed-snd" data-set="snd"></div>
      <div class="ed-sec">fx</div><div class="ed-k" data-set="fx"></div>
      <div class="ed-sec">insert effects</div><div class="ed-row" data-ins="full"></div>
      <div class="ed-sec">modules</div><div class="ed-row"><button class="ed-cl">show the old sound + fx modules</button></div></div>`;
  const cv=body.querySelector('.ed-wave canvas'),tag=body.querySelector('.ed-tag'),lenEl=body.querySelector('.ed-len'),led=body.querySelector('.ed-led'),holder=body.querySelector('.ed-sed');
  body.querySelector('.ed-lc').onclick=e=>{e.stopPropagation();if(window.__listenChop)__listenChop(dsel())};
  const pct=v=>String(Math.round(v*100));
  const SND={level:['level',pct],decay:['decay',v=>{const s=.025+Math.pow(v,1.7)*2.6;return v>=.97?'full':(s<1?String(Math.round(s*1000)):s.toFixed(1)+'s')}],tune:['tune',v=>{const r=Math.round(v);return (r>0?'+':'')+r}],
    tone:['tone',v=>Math.abs(v-.5)<.01?'0':(v<.5?'−':'+')+Math.round(Math.abs(v-.5)*200)],pan:['pan',v=>Math.abs(v)<.02?'C':(v<0?'L':'R')+Math.round(Math.abs(v)*50)],echo:['echo',pct],space:['space',pct]};
  const FXL={drive:'drive',filt:'filter',reso:'reso',crush:'crush',comp:'comp',pump:'pump'};
  const fxFmt=k=>v=>k==='filt'?(Math.abs(v)<.03?'off':(v<0?'LP ':'HP ')+Math.round(Math.abs(v)*100)):(v<.005?'off':pct(v));
  let built=-1,knobs=[],DS=0;
  /* (v393) drums only: a synth track picked in the pattern leaves the editor on the last drum (synths have their own module) */
  const dsel=()=>{const t=TRACKS[S.sel];if(t&&!t.mel)DS=S.sel;if(!TRACKS[DS]||TRACKS[DS].mel)DS=TRACKS.findIndex(x=>!x.mel);return DS};
  const sk=(par,k)=>{const [a,b]=SKEY[k],[l,f]=SND[k];const t=TRACKS[dsel()];return knob(par,{label:l,min:a,max:b,def:DEF_P[t.id]?DEF_P[t.id][k]:0,fmt:f,ml:'p.'+t.id+'.'+k,mll:l+' · '+t.name.toLowerCase(),get:()=>S.params[TRACKS[dsel()].id][k],set:v=>{const o=S.sel;S.sel=dsel();try{sndSet(k,v)}finally{S.sel=o}}})};
  const fk=(par,k)=>{const [a,b]=FXR[k];return knob(par,{label:FXL[k],min:a,max:b,def:0,fmt:fxFmt(k),get:()=>{const o=S.sel;S.sel=dsel();try{return dlGet(k)}finally{S.sel=o}},set:v=>{const o=S.sel;S.sel=dsel();try{dlSet(k,v)}finally{S.sel=o}}})};
  function build(){built=dsel();knobs=[];const t=TRACKS[built];if(!t)return;title.textContent=(typeof trkLabel==='function'?trkLabel(built,18):t.name).replace(/^✂ /,'').toLowerCase();card.style.setProperty('--tc',t.hex);
    const sm=body.querySelector('[data-set="small"]'),sf=body.querySelector('[data-set="smallfx"]'),sn=body.querySelector('[data-set="snd"]'),fx=body.querySelector('[data-set="fx"]');sm.innerHTML=sf.innerHTML=sn.innerHTML=fx.innerHTML='';
    ['level','decay','tune','tone','pan','space'].forEach(k=>knobs.push(sk(sm,k)));['drive','filt'].forEach(k=>knobs.push(fk(sf,k)));
    Object.keys(SND).forEach(k=>knobs.push(sk(sn,k)));Object.keys(FXL).forEach(k=>knobs.push(fk(fx,k)));
    knobs.forEach(k=>k.style.setProperty('--kc',t.hex));paintIns(true)}
  let insKey='';
  function paintIns(force){const r=window.__rk,t=TRACKS[dsel()];if(!r||!t)return;const tg='c:'+t.id,A=r.arrOf(tg),key=dsel()+'|'+JSON.stringify(A.map(e=>[e.id,e.t,e.on]));if(!force&&key===insKey)return;insKey=key;
    const nm=e=>{const d=r.DEFS[e.t];return (d?d.n:e.t).toLowerCase()};
    body.querySelectorAll('[data-ins]').forEach(row=>{const small=row.dataset.ins==='small';row.innerHTML='';
      const list=small?A.slice(0,3):A;list.forEach(e=>{const b=document.createElement('button');b.textContent=nm(e);b.className=e.on?'on':'has';b.onclick=ev=>{ev.stopPropagation();r.openWin(false,e.id,tg)};row.appendChild(b)});
      if(small&&A.length>3){const m=document.createElement('button');m.textContent='+'+(A.length-3);m.onclick=ev=>{ev.stopPropagation();r.openWin(false,null,tg)};row.appendChild(m)}
      const add=document.createElement('button');add.textContent='+ fx';add.onclick=ev=>{ev.stopPropagation();r.openWin(true,null,tg)};row.appendChild(add)})}
  body.querySelector('.ed-cl').onclick=e=>{e.stopPropagation();const on=document.body.classList.toggle('ed-classic');try{localStorage.setItem('seq3-edclassic',on?'1':'0')}catch(_){globalThis.__el&&globalThis.__el(_)}toast(on?'Sound and FX are shown again':'Sound and FX hidden')};
  /* the sample editor, built in while the editor is in full screen */
  let emb=null;
  const smpOfSel=()=>{const t=TRACKS[dsel()];if(!t)return null;const id=seCur(t.id);return id?SMP.get(id)||null:null};
  async function embed(){const i=dsel(),t=TRACKS[i];if(!smpOfSel()||emb===t.id)return;emb=t.id;try{await openSampleEditor(i)}catch(e){globalThis.__el&&globalThis.__el(e);emb=null;return}
    const box=document.getElementById('sed'),inn=box&&box.querySelector('.sed-in');if(!inn||!SE.open||dsel()!==i||!card.closest('.fullhost')){unembed();return}
    box.classList.add('ed-emb');holder.appendChild(inn);holder.hidden=false;card.classList.add('emb');setTimeout(()=>dispatchEvent(new Event('resize')),30)}
  function unembed(){const box=document.getElementById('sed'),inn=holder.querySelector('.sed-in');if(inn&&box)box.appendChild(inn);holder.hidden=true;card.classList.remove('emb');
    if(box){box.classList.remove('ed-emb');if(SE.open&&emb){const x=document.getElementById('sedX');if(x)x.click()}}emb=null}
  /* the picture */
  function size(){const r=cv.getBoundingClientRect(),d=Math.min(2,devicePixelRatio||1),w=Math.round(r.width*d),h=Math.round(r.height*d);if(w<2||h<2)return null;if(cv.width!==w||cv.height!==h){cv.width=w;cv.height=h}return [w,h,d]}
  const peaks=new WeakMap();
  function peaksOf(buf,n){let p=peaks.get(buf);if(p&&p.length===n)return p;const d0=buf.getChannelData(0),d1=buf.numberOfChannels>1?buf.getChannelData(1):d0,L=buf.length;p=new Float32Array(n);
    for(let x=0;x<n;x++){const a=Math.floor(x*L/n),z=Math.min(L,Math.floor((x+1)*L/n)),s=Math.max(1,Math.floor((z-a)/300));let m=0;for(let k=a;k<z;k+=s){const v=Math.abs(d0[k]+d1[k])*.5;if(v>m)m=v}p[x]=m}peaks.set(buf,p);return p}
  function draw(){const sz=size();if(!sz)return;const [w,h,d]=sz,g=cv.getContext('2d'),DI=dsel(),t=TRACKS[DI];if(!t)return;g.clearRect(0,0,w,h);const col=t.hex||'#ECEAE3',mid=h/2,P=S.params[t.id];
    const sm=smpOfSel(),now=ctx?ctx.currentTime:0,hit=hitT.get(DI);let pos=-1;
    if(sm&&sm.buf){const D=sm.buf.duration,E=seGet(t.id),C=chopOf(t.id),pk=peaksOf(sm.buf,Math.max(64,Math.min(2048,w)));tag.textContent=(sm.name||'sample').toLowerCase();lenEl.textContent=(D<1?Math.round(D*1000)+' ms':D.toFixed(2)+' s')+(C?' · '+C.cuts.length+' cuts':'');
      const xs=E.st*w,xe=E.en*w;g.fillStyle='rgba(255,255,255,.035)';g.fillRect(xs,0,xe-xs,h);
      for(let x=0;x<pk.length;x++){const X=x*w/pk.length,inP=X>=xs&&X<=xe,a=pk[x]*mid*.9*(sm.norm||1);g.fillStyle=inP?col:'rgba(255,255,255,.18)';g.fillRect(X,mid-a,Math.max(1,w/pk.length),Math.max(1,a*2))}
      g.fillStyle='rgba(255,255,255,.5)';g.fillRect(xs,0,1.5*d,h);g.fillRect(xe-1.5*d,0,1.5*d,h);
      if(C){g.fillStyle='rgba(242,195,24,.8)';C.cuts.forEach(c=>g.fillRect(c*w,0,1*d,h))}
      if(E.fi){const fx=Math.min(xe,xs+(E.fi/1000)/D*w);g.strokeStyle='rgba(255,255,255,.6)';g.lineWidth=d;g.beginPath();g.moveTo(xs,h);g.lineTo(fx,0);g.stroke()}
      if(E.fo){const fx=Math.max(xs,xe-(E.fo/1000)/D*w);g.strokeStyle='rgba(255,255,255,.6)';g.lineWidth=d;g.beginPath();g.moveTo(fx,0);g.lineTo(xe,h);g.stroke()}
      const L=SE.last&&SE.last.tid===t.id&&hit&&Math.abs(SE.last.t-hit.t)<.05?SE.last:null;let kk=-1;
      if(L){const el=(now-L.t)*L.rate;if(el>=0&&el<=L.end*L.rate+.01){const tt=L.rev?L.en-el:L.st+el;pos=tt/D}}
      else if(hit){const rate=Math.pow(2,(P.tune||0)/12),el=(now-hit.t)*rate,ck=C&&CHOPT.get(DI);kk=ck&&Math.abs(ck.t-hit.t)<.05?(((ck.k|0)%C.cuts.length)+C.cuts.length)%C.cuts.length:-1;const st=kk>=0?C.cuts[kk]*D:E.st*D,en=kk>=0?(kk+1<C.cuts.length?C.cuts[kk+1]:1)*D:E.en*D,len=P.decay>=.97?en-st:Math.min(en-st,.025+Math.pow(P.decay,1.7)*2.6);if(el>=0&&el<=len&&!(C&&kk<0))pos=(E.rev?en-el:st+el)/D}}   /* (v412) a chop we do not know: no line (never the start) */
    else{/* a drum without a sample: its shape (level over time from decay; brighter tone = a sharper start) */
      const len=.025+Math.pow(P.decay??.4,1.7)*2.6,span=Math.max(.35,Math.min(3,len*1.25)),k=5/len,atk=.002+(1-(P.tone??.5))*.006;tag.textContent=(t.name||'').toLowerCase()+' · synthesized';lenEl.textContent=(len<1?Math.round(len*1000)+' ms':len.toFixed(1)+' s');
      g.beginPath();g.moveTo(0,h);for(let x=0;x<=w;x+=2){const tt=x/w*span,a=tt<atk?tt/atk:Math.exp(-(tt-atk)*k);g.lineTo(x,h-a*(h-10*d)*(.35+.65*(P.level??.7)))}g.lineTo(w,h);g.closePath();
      g.fillStyle=col+'44';g.fill();g.strokeStyle=col;g.lineWidth=1.5*d;g.stroke();
      if(hit){const el=now-hit.t;if(el>=0&&el<=len)pos=el/span}}
    led.classList.toggle('on',pos>=0&&pos<=1);if(pos>=0&&pos<=1){g.fillStyle='#F2C318';g.fillRect(pos*w-d,0,2*d,h)}
    g.fillStyle='rgba(255,255,255,.12)';for(let q=1;q<8;q++)g.fillRect(Math.round(q*w/8),h-5*d,1,5*d)}
  /* keep in step */
  let raf=0;const vis=()=>!!card.offsetParent||!!card.closest('.fullhost');
  (function loop(){raf=requestAnimationFrame(loop);if(!vis())return;draw()})();
  setInterval(()=>{if(!vis())return;if(built!==dsel()){if(emb)unembed();build()}knobs.forEach(k=>{if(!k.classList.contains('active'))k.refresh()});paintIns(false);
    const full=!!card.closest('.fullhost');if(full&&!emb&&smpOfSel())embed();else if((!full||!smpOfSel())&&emb)unembed();else if(emb&&!SE.open)unembed()},300);
  build()})();
