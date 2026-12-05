/* ================= (v402) mix · mastering with more air, and the analysis fills its full screen =================
   - the mastering chain: more room between and inside the modules; in full screen the multiband picture is taller.
   - analysis in full screen: under the spectrum, loudness and stereo come a vectorscope (left/right as a picture: a line up = mono,
     wide = stereo, sideways = out of phase), three band meters (low < 200 Hz, mid, high > 4 kHz, with peak hold) and a spectrogram
     (the last seconds of the spectrum scrolling, bright = loud). ================= */
(()=>{
  const st=document.createElement('style');st.textContent=`
.card.master .m2-chain{gap:14px!important}
.card.master .m2-tile{padding:14px 16px 16px!important}
.card.master .m2-tile .m2-th2{margin-bottom:10px!important}
.card.master .m2-tile .m2-tk{margin-top:12px!important;row-gap:12px!important}
.card.master .m2-tile.eq .pq-box{margin:4px 0 6px}
.fullhost .card.master .m2-tile .mb-cv{height:110px!important}
.fullhost .card.master .m2-lanes{gap:14px!important}
.an-x{display:none}
.fullhost .card.ana .an-x{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr) minmax(0,2fr);gap:14px;margin-top:14px}
.fullhost .card.ana .an-x>div{display:flex;flex-direction:column;gap:6px;min-width:0}
.fullhost .card.ana .an-x canvas{width:100%;height:clamp(150px,24vh,260px);border-radius:4px;background:rgba(0,0,0,.25)}
.fullhost .card.ana .an-sp{height:clamp(180px,26vh,320px)!important}`;document.head.appendChild(st);
  const card=document.querySelector('.card[data-card="plugins"]'),box=card&&card.querySelector('.an2');if(!box)return;
  const x=document.createElement('div');x.className='an-x';
  x.innerHTML=`<div><div class="an-h"><span>vectorscope</span><small>up = mono · wide = stereo</small></div><canvas class="ax-vs"></canvas></div>
    <div><div class="an-h"><span>bands</span><small>low · mid · high · peak hold</small></div><canvas class="ax-bd"></canvas></div>
    <div><div class="an-h"><span>spectrogram</span><small>last seconds · bright = loud</small></div><canvas class="ax-sg"></canvas></div>`;
  box.appendChild(x);const vs=x.querySelector('.ax-vs'),bd=x.querySelector('.ax-bd'),sg=x.querySelector('.ax-sg');
  const size=cv=>{const r=cv.getBoundingClientRect(),d=Math.min(2,devicePixelRatio||1),w=Math.round(r.width*d),h=Math.round(r.height*d);if(w<4||h<4)return null;if(cv.width!==w||cv.height!==h){cv.width=w;cv.height=h}return [cv.getContext('2d'),w,h,d]};
  let tL=null,tR=null,fb=null,hold=[-90,-90,-90],holdT=[0,0,0];
  (function loop(){requestAnimationFrame(loop);if(!card.closest('.fullhost')||typeof A==='undefined'||!A.an||!ctx)return;
    if(A.anL&&A.anR){if(!tL||tL.length!==A.anL.fftSize){tL=new Float32Array(A.anL.fftSize);tR=new Float32Array(A.anR.fftSize)}A.anL.getFloatTimeDomainData(tL);A.anR.getFloatTimeDomainData(tR)}
    if(!fb||fb.length!==A.an.frequencyBinCount)fb=new Float32Array(A.an.frequencyBinCount);A.an.getFloatFrequencyData(fb);
    const ink=getComputedStyle(card).color||'#ECEAE3';
    /* vectorscope: mid up, side across */
    let s=size(vs);if(s&&tL){const [g,w,h,d]=s;g.fillStyle='rgba(14,15,16,.35)';g.fillRect(0,0,w,h);g.strokeStyle='rgba(236,234,227,.12)';g.lineWidth=d;g.beginPath();g.moveTo(w/2,0);g.lineTo(w/2,h);g.moveTo(w/2-h/2,h);g.lineTo(w/2+h/2,0);g.moveTo(w/2+h/2,h);g.lineTo(w/2-h/2,0);g.stroke();
      g.fillStyle='rgba(242,195,24,.55)';const sc=h*.42;for(let i=0;i<tL.length;i+=2){const m=(tL[i]+tR[i])*.7071,sd=(tR[i]-tL[i])*.7071;g.fillRect(w/2+sd*sc,h/2-m*sc,1.4*d,1.4*d)}}
    /* bands: low / mid / high RMS from the spectrum, peak hold 1.5 s */
    s=size(bd);if(s){const [g,w,h,d]=s;g.clearRect(0,0,w,h);const ny=ctx.sampleRate/2,N=fb.length,band=(a,b)=>{let e=0,n=0;for(let i=Math.max(1,Math.floor(a/ny*N));i<=Math.min(N-1,Math.ceil(b/ny*N));i++){e+=Math.pow(10,fb[i]/10);n++}return 10*Math.log10(e+1e-12)};
      const v=[band(20,200),band(200,4000),band(4000,20000)],L=['low','mid','high'],now=performance.now(),bw=w/3;
      for(let k=0;k<3;k++){const db=Math.max(-90,Math.min(0,v[k]));if(db>hold[k]||now-holdT[k]>1500){hold[k]=db;holdT[k]=now}const y=h-20*d-(db+90)/90*(h-34*d),x0=k*bw+bw*.25,ww=bw*.5;
        g.fillStyle='rgba(236,234,227,.06)';g.fillRect(x0,10*d,ww,h-30*d);g.fillStyle=k===0?'#E9C54A':k===1?'rgba(236,234,227,.85)':'#7FD3E8';g.fillRect(x0,y,ww,h-20*d-y);
        const hy=h-20*d-(hold[k]+90)/90*(h-34*d);g.fillStyle='#FF5A46';g.fillRect(x0,hy,ww,2*d);g.fillStyle='rgba(236,234,227,.6)';g.font=(9*d)+'px ui-monospace,monospace';g.textAlign='center';g.fillText(L[k]+' '+Math.round(db),x0+ww/2,h-6*d)}}
    /* spectrogram: one column per frame scrolling left, log frequency up */
    s=size(sg);if(s){const [g,w,h,d]=s;g.drawImage(sg,-2*d,0);const ny=ctx.sampleRate/2,N=fb.length;for(let y=0;y<h;y+=d){const f=20*Math.pow(1000,1-y/h),i=Math.max(1,Math.min(N-1,Math.round(f/ny*N))),v=Math.max(0,Math.min(1,(fb[i]+100)/80));
        g.fillStyle=v<.02?'#0E0F10':'rgba('+Math.round(40+v*202)+','+Math.round(40+v*155)+','+Math.round(30+v*-6+v*v*0)+','+(0.25+v*.75).toFixed(2)+')';g.fillRect(w-2*d,y,2*d,d)}}})()})();
