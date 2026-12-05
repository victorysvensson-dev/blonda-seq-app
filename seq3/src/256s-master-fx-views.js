/* ================= (v401) the mastering effects get pictures that show what they do; the master section fills the screen =================
   In the fx window each mastering effect has a picture on top, as wide as two cards:
   - Dynamic EQ: an EQ: the curve its three bands reach at full range (filled) over the live spectrum, with a handle per band to
     drag (sideways = frequency, up / down = range). The threshold line is written beside it.
   - Calm: the live spectrum with the 16 bands it watches; a band that sticks out gets a red mark showing how much it cuts there
     (worked out from the spectrum on screen with the same rule as the effect, so it is a good picture, not a meter).
   - De-esser: the top of the spectrum, the band it listens to and how much it would take there.
   - Clipper: the curve from what goes in to what comes out, the ceiling and how soft the corner is.
   The off / on choices (delta, listen) are buttons. The master section window (eq, multi, fx, mod) fills the screen under the top
   menu, like every other full screen. ================= */
(()=>{
  const st=document.createElement('style');st.textContent=`
.pq-ov.pq-ov{top:var(--hdrH,0px)!important;padding:0!important;background:#111211!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important;align-items:stretch!important;justify-content:stretch!important;overscroll-behavior:contain}
.pq-ov.pq-ov .pq-win{width:100%!important;max-width:none!important;height:100%!important;max-height:none!important;border-radius:0!important;overscroll-behavior:contain}
.pq-ov.pq-ov .rk-card.rk-wide,.rk-card.rk-wide{min-width:540px;max-width:640px;flex-basis:560px}
.rk-viz{position:relative;height:170px;border-radius:3px;background:#0E0F10;box-shadow:inset 0 0 0 1px #34353A;overflow:hidden;touch-action:none}
.rk-viz canvas{position:absolute;inset:0;width:100%;height:100%}
.rk-viz .rv-t{position:absolute;left:8px;top:6px;font:500 9px var(--f-mono);letter-spacing:.08em;color:rgba(232,230,224,.55);pointer-events:none}
.rk-viz .rv-r{position:absolute;right:8px;bottom:6px;font:500 9px var(--f-mono);letter-spacing:.06em;color:rgba(232,230,224,.55);pointer-events:none}
.rk-k .rk-tgl{align-self:center;justify-self:center;height:30px;padding:0 14px;border:0;border-radius:3px;background:#141416;color:rgba(232,230,224,.75);font:600 9.5px var(--f-mono);letter-spacing:.12em;text-transform:uppercase;
  box-shadow:inset 0 0 0 1px #45464B;cursor:pointer}
.rk-k .rk-tgl.on{background:#E9C54A;color:#141414;box-shadow:none}`;document.head.appendChild(st);
  /* the header's height, for the master section window */
  const hdr=()=>{const h=document.querySelector('header.top');if(h)document.documentElement.style.setProperty('--hdrH',Math.round(h.getBoundingClientRect().bottom)+'px')};hdr();addEventListener('resize',hdr);setInterval(hdr,1500);
  const KINDS={dyneq:1,calm:1,deess:1,clipper:1};
  const LO=20,HI=20000,lx=(f,w)=>Math.log(f/LO)/Math.log(HI/LO)*w,fx=(x,w)=>LO*Math.pow(HI/LO,x/w);
  let fb=null;const spec=()=>{if(typeof A==='undefined'||!A.an||!ctx)return null;if(!fb||fb.length!==A.an.frequencyBinCount)fb=new Float32Array(A.an.frequencyBinCount);A.an.getFloatFrequencyData(fb);return fb};
  const dbAt=(f)=>{const s=fb;if(!s||!ctx)return -120;const i=Math.max(1,Math.min(s.length-1,Math.round(f/(ctx.sampleRate/2)*s.length)));return s[i]};
  const bandDb=(f,oct)=>{if(!fb||!ctx)return -120;const ny=ctx.sampleRate/2,a=Math.max(1,Math.floor(f*Math.pow(2,-oct/2)/ny*fb.length)),b=Math.min(fb.length-1,Math.ceil(f*Math.pow(2,oct/2)/ny*fb.length));let e=0,n=0;for(let i=a;i<=b;i++){e+=Math.pow(10,fb[i]/10);n++}return 10*Math.log10(e/Math.max(1,n)+1e-12)};
  function drawSpec(g,w,h,d,f0,f1,top){if(!fb)return;g.beginPath();for(let x=0;x<=w;x+=2*d){const f=f0*Math.pow(f1/f0,x/w),v=dbAt(f),y=h-(Math.max(-100,Math.min(0,v))+100)/100*(h-top);x?g.lineTo(x,y):g.moveTo(x,y)}g.lineTo(w,h);g.lineTo(0,h);g.closePath();g.fillStyle='rgba(232,230,224,.08)';g.fill()}
  /* |1 + Σ (g−1)·bp(f)| for the dynamic eq's three normalised bandpasses (Q 1.4), in dB */
  function dyneqDb(e,f){let re=1,im=0;const k=1/1.4;[[e.p.f1,e.p.g1],[e.p.f2,e.p.g2],[e.p.f3,e.p.g3]].forEach(([f0,gd])=>{const g=Math.pow(10,gd/20)-1,x=f/f0,dr=1-x*x,di=k*x,den=dr*dr+di*di,br=(k*x*di)/den,bi=(k*x*dr)/den;re+=g*br;im+=g*bi});return 20*Math.log10(Math.hypot(re,im)+1e-9)}
  /* (v403) what the effect does right now: from the engine in the app (master rack, first four), else from the worklet */
  const meterOf=(o)=>{const e=o.e;let m=null;try{const R=window.__mrack;if(o.tg==='m'&&globalThis.__natFxMeter&&R){const i=R.list().indexOf(e);if(i>=0&&i<4)m=globalThis.__natFxMeter(i)}if(!m&&R&&R.meter)m=R.meter(e.id)}catch(err){globalThis.__el&&globalThis.__el(err)}
    if(m){o.mh=o.mh||new Float32Array(16);for(let k=0;k<16&&k<m.length;k++){const v=+m[k]||0;o.mh[k]=Math.abs(v)>Math.abs(o.mh[k])?v:o.mh[k]*.92}}return m};
  function dyneqLive(e,g,f){let re=1,im=0;const k=1/1.4;[[e.p.f1,g[0]],[e.p.f2,g[1]],[e.p.f3,g[2]]].forEach(([f0,gd])=>{const gg=Math.pow(10,(gd||0)/20)-1,x=f/f0,dr=1-x*x,di=k*x,den=dr*dr+di*di;re+=gg*(k*x*di)/den;im+=gg*(k*x*dr)/den});return 20*Math.log10(Math.hypot(re,im)+1e-9)}
  const views=new Set();
  window.__rkView=(card,e,tg,commit)=>{if(!KINDS[e.t])return;card.classList.add('rk-wide');const v=document.createElement('div');v.className='rk-viz';v.innerHTML='<canvas></canvas><span class="rv-t"></span><span class="rv-r"></span>';
    const kb=card.querySelector('.rk-k');card.insertBefore(v,kb);const cv=v.querySelector('canvas'),T=v.querySelector('.rv-t'),Rr=v.querySelector('.rv-r');const o={card,e,v,cv,T,Rr,commit,tg};views.add(o);
    if(e.t==='dyneq'){let drag=-1;const B=[['f1','g1',40,400],['f2','g2',200,4000],['f3','g3',2000,16000]];
      const pos=(ev)=>{const r=cv.getBoundingClientRect();return [ev.clientX-r.left,ev.clientY-r.top,r.width,r.height]};
      v.addEventListener('pointerdown',ev=>{const [x,y,w,h]=pos(ev);let best=-1,bd=1e9;B.forEach((b,i)=>{const bx=lx(e.p[b[0]],w),by=h/2-e.p[b[1]]/12*(h/2-14),dd=Math.hypot(bx-x,by-y);if(dd<bd){bd=dd;best=i}});if(bd<40){drag=best;v.setPointerCapture(ev.pointerId);ev.preventDefault()}});
      v.addEventListener('pointermove',ev=>{if(drag<0)return;const [x,y,w,h]=pos(ev),b=B[drag];e.p[b[0]]=Math.round(Math.max(b[2],Math.min(b[3],fx(x,w))));e.p[b[1]]=Math.round(Math.max(-12,Math.min(12,-(y-h/2)/(h/2-14)*12))*2)/2;commit()});
      const up=()=>{if(drag>=0){drag=-1;commit();card.querySelectorAll('.dknob,.knob').forEach(k=>k.refresh&&k.refresh())}};v.addEventListener('pointerup',up);v.addEventListener('pointercancel',up)}};
  function draw(o){if(!o.card.isConnected){views.delete(o);return}const r=o.cv.getBoundingClientRect(),d=Math.min(2,devicePixelRatio||1),w=Math.round(r.width*d),h=Math.round(r.height*d);if(w<4||h<4)return;
    if(o.cv.width!==w||o.cv.height!==h){o.cv.width=w;o.cv.height=h}const g=o.cv.getContext('2d'),e=o.e,p=e.p,acc='#E9C54A';g.clearRect(0,0,w,h);
    g.fillStyle='rgba(232,230,224,.07)';[100,1000,10000].forEach(f=>g.fillRect(Math.round(lx(f,w)),0,1,h));
    if(e.t==='dyneq'){o.T.textContent='DYNAMIC EQ · yellow = range · blue = now';o.Rr.textContent='threshold '+Math.round(p.thresh)+' dB';drawSpec(g,w,h,d,LO,HI,16*d);
      g.fillStyle='rgba(232,230,224,.1)';g.fillRect(0,Math.round(h/2),w,1);
      g.beginPath();for(let x=0;x<=w;x+=2*d){const y=h/2-dyneqDb(e,fx(x,w))/12*(h/2-14*d);x?g.lineTo(x,y):g.moveTo(x,y)}g.strokeStyle=acc;g.lineWidth=1.5*d;g.setLineDash([5*d,4*d]);g.stroke();g.setLineDash([]);
      g.lineTo(w,h/2);g.lineTo(0,h/2);g.closePath();g.fillStyle='rgba(233,197,74,.14)';g.fill();
      const m=meterOf(o);if(m){g.beginPath();for(let x=0;x<=w;x+=2*d){const y=h/2-dyneqLive(e,m,fx(x,w))/12*(h/2-14*d);x?g.lineTo(x,y):g.moveTo(x,y)}g.strokeStyle='#7FD3E8';g.lineWidth=2.5*d;g.stroke();
        o.Rr.textContent='now  L '+(m[0]>=0?'+':'')+m[0].toFixed(1)+'  M '+(m[1]>=0?'+':'')+m[1].toFixed(1)+'  H '+(m[2]>=0?'+':'')+m[2].toFixed(1)+' dB  ·  threshold '+Math.round(p.thresh);
        [['f1',0],['f2',1],['f3',2]].forEach(([fk,i])=>{const x=lx(p[fk],w),y=h/2-m[i]/12*(h/2-14*d);g.beginPath();g.arc(x,y,4*d,0,Math.PI*2);g.fillStyle='#7FD3E8';g.fill()})}
      [['f1','g1','L'],['f2','g2','M'],['f3','g3','H']].forEach(([fk,gk,l])=>{const x=lx(p[fk],w),y=h/2-p[gk]/12*(h/2-14*d);g.beginPath();g.arc(x,y,8*d,0,Math.PI*2);g.fillStyle='#141416';g.fill();g.strokeStyle=acc;g.lineWidth=1.6*d;g.stroke();
        g.fillStyle='#E8E6E0';g.font=(9*d)+'px ui-monospace,monospace';g.textAlign='center';g.textBaseline='middle';g.fillText(l,x,y+.5*d)})}
    else if(e.t==='calm'&&meterOf(o)){o.T.textContent='CALM · red = what it cuts now, per band';drawSpec(g,w,h,d,LO,HI,16*d);const M=o.mh;let mx=0;
      g.fillStyle='rgba(255,90,70,.25)';g.fillRect(0,20*d,w,1);
      for(let b=0;b<16;b++){const f0=300*Math.pow(40,b/15),x=lx(f0,w),cut=Math.max(0,-M[b]),bw=Math.max(6*d,lx(f0*1.12,w)-lx(f0/1.12,w));mx=Math.max(mx,cut);g.fillStyle='rgba(232,230,224,.18)';g.fillRect(x-1*d,h-8*d,2*d,8*d);
        if(cut>.05){const hh=Math.min(1,cut/12)*(h-36*d);g.fillStyle='rgba(255,90,70,'+(.45+Math.min(.5,cut/12)).toFixed(2)+')';g.fillRect(x-bw/2,20*d,bw,hh);if(cut>1){g.fillStyle='#FFB4A8';g.font=(8*d)+'px ui-monospace,monospace';g.textAlign='center';g.fillText('-'+cut.toFixed(1),x,24*d+hh+8*d)}}}
      o.Rr.textContent=(p.delta?'DELTA · ':'')+'depth '+(p.depth*12).toFixed(1)+' dB · cutting '+mx.toFixed(1)+' dB'}
    else if(e.t==='calm'){o.T.textContent='CALM · 16 bands · red = cut now';drawSpec(g,w,h,d,LO,HI,16*d);let mx=0;
      const fs=[],E=[];for(let b=0;b<16;b++){fs.push(300*Math.pow(40,b/15));E.push(fb?Math.pow(10,bandDb(fs[b],1/3)/20):0)}
      for(let b=0;b<16;b++){let s=0,q=0;for(let j=b-2;j<=b+2;j++){if(j===b||j<0||j>15)continue;s+=E[j];q++}const ov=E[b]/(s/q+1e-9),cut=ov>1.25?Math.min(p.depth*12,20*Math.log10(ov/1.25)):0;mx=Math.max(mx,cut);
        const x=lx(fs[b],w);g.fillStyle='rgba(232,230,224,.18)';g.fillRect(x-1*d,h-8*d,2*d,8*d);if(cut>.05){const hh=cut/12*(h-30*d);g.fillStyle='rgba(255,90,70,.85)';g.fillRect(x-3*d,20*d,6*d,hh)}}
      o.Rr.textContent=(p.delta?'DELTA · ':'')+'max '+(p.depth*12).toFixed(1)+' dB · now '+mx.toFixed(1)+' dB'}
    else if(e.t==='deess'){const f0=1000,f1=20000;o.T.textContent='DE-ESSER · '+(p.freq>=1000?(p.freq/1000).toFixed(1)+' kHz':Math.round(p.freq)+' Hz');
      if(fb){g.beginPath();for(let x=0;x<=w;x+=2*d){const f=f0*Math.pow(f1/f0,x/w),y=h-(Math.max(-100,Math.min(0,dbAt(f)))+100)/100*(h-16*d);x?g.lineTo(x,y):g.moveTo(x,y)}g.lineTo(w,h);g.lineTo(0,h);g.closePath();g.fillStyle='rgba(232,230,224,.08)';g.fill()}
      const x=Math.log(p.freq/f0)/Math.log(f1/f0)*w,bw=w*Math.log(Math.pow(2,.5))/Math.log(f1/f0);g.fillStyle='rgba(233,197,74,.14)';g.fillRect(x-bw/2,0,bw,h);g.fillStyle=acc;g.fillRect(x-d,0,2*d,h);
      const ty=h-(p.thresh+100)/100*(h-16*d);g.fillStyle='rgba(255,90,70,.8)';g.fillRect(0,ty,w,1.5*d);const m=meterOf(o),cut=m?Math.max(0,-o.mh[0]):Math.min(p.range,Math.max(0,(bandDb(p.freq,.7)-p.thresh)*.8));o.Rr.textContent=(p.delta?'LISTEN · ':'')+'cutting '+cut.toFixed(1)+' dB';
      const bx=w-18*d,bh=h-40*d;g.fillStyle='rgba(232,230,224,.08)';g.fillRect(bx,20*d,10*d,bh);g.fillStyle='#FF5A46';g.fillRect(bx,20*d,10*d,Math.min(1,cut/Math.max(1,p.range))*bh)}
    else if(e.t==='clipper'){o.T.textContent='CLIPPER · in → out';o.Rr.textContent='ceiling '+p.ceiling.toFixed(1)+' dB · drive +'+p.drive.toFixed(1)+' dB';
      const dr=Math.pow(10,p.drive/20),cl=Math.pow(10,p.ceiling/20),s=p.soft,X=t=>(t+1.6)/3.2*w,Y=t=>h/2-t/1.6*(h/2-10*d);
      g.fillStyle='rgba(232,230,224,.1)';g.fillRect(0,Math.round(Y(0)),w,1);g.fillRect(Math.round(X(0)),0,1,h);g.fillStyle='rgba(255,90,70,.6)';g.fillRect(0,Y(cl),w,1);g.fillRect(0,Y(-cl),w,1);
      g.beginPath();for(let x=0;x<=w;x+=d){const t=x/w*3.2-1.6,u=t*dr/cl,hh=u>1?1:u<-1?-1:u,y=cl*((1-s)*hh+s*Math.tanh(u));x?g.lineTo(x,Y(y)):g.moveTo(x,Y(y))}g.strokeStyle=acc;g.lineWidth=2*d;g.stroke();
      const m=meterOf(o);if(m){const pk=+m[0]||-60;o.ch=Math.max(pk,(o.ch==null?-60:o.ch)-.6);const ov=Math.max(0,o.ch),u=Math.pow(10,o.ch/20)*cl/dr,hh=Math.min(1.6,u),uu=hh*dr/cl,yy=cl*((1-s)*Math.max(-1,Math.min(1,uu))+s*Math.tanh(uu));
        g.beginPath();g.arc(X(hh),Y(yy),5*d,0,Math.PI*2);g.fillStyle=ov>.05?'#FF5A46':'#7FD3E8';g.fill();o.Rr.textContent=(ov>.05?'CLIPPING '+ov.toFixed(1)+' dB over · ':'clean · ')+'ceiling '+p.ceiling.toFixed(1)+' dB';
        g.fillStyle='rgba(232,230,224,.08)';g.fillRect(w-18*d,20*d,10*d,h-40*d);g.fillStyle='#FF5A46';const fh=Math.min(1,ov/12)*(h-40*d);g.fillRect(w-18*d,h-20*d-fh,10*d,fh)}
      g.beginPath();g.moveTo(X(-1.6),Y(-1.6));g.lineTo(X(1.6),Y(1.6));g.strokeStyle='rgba(232,230,224,.18)';g.setLineDash([4*d,4*d]);g.lineWidth=d;g.stroke();g.setLineDash([])}}
  (function loop(){requestAnimationFrame(loop);if(!views.size)return;spec();views.forEach(draw)})()})();
