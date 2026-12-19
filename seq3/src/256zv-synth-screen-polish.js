/* ================= (v501) The synth screen, less basic: every engine gets a real panel =================
   Victory: the synths look a bit basic (he meant the big synth screen). Moog, SH-101 and Bris have panels of their own;
   the others (Analog, Acid, Sub, FM, Pluck, Chip, Super Pad, Stråk, Grime, Sample+, Simple) were loose boxes with a few
   rings in each. They now read as one instrument, still in the BLONDA ring language (v395: one ring everywhere):
   - the sections sit together as one panel with shared lines, each with a small mark in the engine's colour;
   - the knob that matters most in a section (cutoff / bright / tone, and the filter after the engine) is bigger and its
     arc takes the engine's colour; every ring gets fine tick marks and a dot at the value;
   - a section with an envelope shows its curve, a section with a filter shows the filter's curve; they follow the knobs.
   Connections: looks only. It decorates what 189 builds (buildEng) – the same knob elements, so dragging, double-tap
   reset, modulation links, MIDI learn, undo and the engine are untouched; each knob's own paint() is called first and
   the additions are drawn after it. The panels of Moog, SH-101, Bris (their own cards) and Wave (256zg) are left alone.
   The curves are pictures of the knobs (their positions, not measured audio). iPad / Mac / phone: the panel wraps as
   the boxes did; the big knob takes two columns when there is room. Nothing is saved. ================= */
(()=>{
  const R=document.getElementById('rs'),box=R&&R.querySelector('.rs-eng');if(!box)return;
  const st=document.createElement('style');st.textContent=`
#rs .rs-eng.pz{gap:0!important;align-items:stretch}
#rs .rs-eng.pz>.rs-sec{margin:0 -1px -1px 0;background:#191A1C;box-shadow:inset 0 0 0 1px #2E3032;padding:14px 16px 16px}
#rs .rs-eng.pz>.rs-sec>h5{display:flex;align-items:center;gap:8px;margin-bottom:12px;color:rgba(232,230,220,.62);letter-spacing:.1em}
#rs .rs-eng.pz>.rs-sec>h5::before{display:block!important;content:"";width:6px;height:6px;flex:none;background:var(--ac,#E8E6DC)}
#rs .rs-eng.pz>.rs-sec>h5::after{content:"";flex:1;height:1px;background:rgba(232,230,220,.08)}
#rs .rs-eng.pz .rk .pz-tk circle{fill:rgba(236,234,227,.2)}
#rs .rs-eng.pz .rk .pz-tk circle.m{fill:rgba(236,234,227,.42)}
#rs .rs-eng.pz .rk .pz-th{fill:#ECEAE3;stroke:#191A1C;stroke-width:1.5}
#rs .rs-eng.pz .rk.pz-big{width:112px}
#rs .rs-eng.pz .rk.pz-big svg{width:92px;height:92px}
#rs .rs-eng.pz .rk.pz-big .vl{stroke:var(--ac,#ECEAE3)!important}
#rs .rs-eng.pz .rk.pz-big:active .vl{stroke:#F2C318!important}
#rs .rs-eng.pz .rk.pz-big b{font-size:19px!important}
#rs .rs-eng.pz .rs-row>.rk.pz-big{grid-column:span 2}
#rs .rs-eng.pz .pz-g{display:block;width:100%;height:56px;margin:0 0 12px;background:#131415;box-shadow:inset 0 0 0 1px #26282A}
#rs .rs-eng.pz .pz-g path.l{fill:none;stroke:var(--ac,#ECEAE3);stroke-width:1.6;stroke-linejoin:round;stroke-linecap:round;vector-effect:non-scaling-stroke}
#rs .rs-eng.pz .pz-g path.f{fill:var(--ac,#ECEAE3);opacity:.1;stroke:none}
#rs .rs-eng.pz .pz-g line{stroke:rgba(232,230,220,.07);stroke-width:1;vector-effect:non-scaling-stroke}
/* (v502) the sections are plain blocks again: as column flex boxes (v501) the mix section collapsed to its heading in Safari on the
   iPhone Duo held upright, and the links box landed on top of its knobs. And on one column the links come first, right after
   the synth's picture (Victory: "link kanske alltid ska vara efter grafiken"), so they never sit under a long panel. */
@media (max-width:900px){#rs .rs-main>.rs-side{order:-1}}
@media (max-width:560px){#rs .rs-eng.pz .rk.pz-big{width:96px}#rs .rs-eng.pz .rk.pz-big svg{width:78px;height:78px}}`;
  document.head.appendChild(st);
  const NS='http://www.w3.org/2000/svg',A0=-135,A1=135;
  const BIG=new Set(['cut','bright','tone','x.cut','ton']);
  const ENVK={a:['a','attack','aA','att'],d:['d','decay','dec','D','aD'],s:['s','S','sus','aS'],r:['r','release','rel','aR']},CUTK=['cut','bright','x.cut'],RESK=['res','emph','x.res'];
  const val=(e,k)=>{try{const q=rsQ(e,k),v=rsGet(e,k);if(typeof v!=='number'||!q)return null;return Math.max(0,Math.min(1,v/(q.max||1)))}catch(_){return null}};
  /* the dot at the value: at the end of the knob's own arc, so it is right for every knob (also those with a value of their own, as glide) */
  function thumb(el){const t=el._pzTh,vl=el.querySelector('.vl');if(!t||!vl)return;try{const L=vl.getTotalLength();if(!(L>0)){t.style.display='none';return}const p=vl.getPointAtLength(L);t.style.display='';t.setAttribute('cx',p.x.toFixed(2));t.setAttribute('cy',p.y.toFixed(2))}catch(_){t.style.display='none'}}
  function envPath(e,K){const a=K.a?val(e,K.a):0,d=K.d?val(e,K.d):null,s=K.s?val(e,K.s):(K.d?0:1),r=K.r?val(e,K.r):null,W=200,H=56,top=7,bot=H-6;
    const xa=6+(a||0)*52,xd=xa+(d==null?0:6+d*50),ys=bot-(bot-top)*(K.d?(s||0):1),xs=Math.max(xd+18,138),xr=xs+(r==null?10:6+r*50);
    let p=`M2 ${bot}L${xa.toFixed(1)} ${top}`;if(K.d)p+=`Q${(xa+(xd-xa)*.25).toFixed(1)} ${ys.toFixed(1)} ${xd.toFixed(1)} ${ys.toFixed(1)}`;p+=`L${xs} ${ys.toFixed(1)}Q${(xs+(xr-xs)*.25).toFixed(1)} ${bot} ${Math.min(W-2,xr).toFixed(1)} ${bot}`;return p}
  function filPath(e,K){const c=val(e,K.c)??1,q=K.q?(val(e,K.q)||0):0,W=200,H=56,base=22,bot=H-5,x=14+c*172,pk=base-q*17;
    return `M2 ${base}L${Math.max(2,x-34).toFixed(1)} ${base}Q${(x-12).toFixed(1)} ${base} ${(x-5).toFixed(1)} ${pk.toFixed(1)}Q${x.toFixed(1)} ${(pk-q*3).toFixed(1)} ${(x+5).toFixed(1)} ${(pk+6).toFixed(1)}L${Math.min(W+30,x+30).toFixed(1)} ${bot}`}
  function graph(sec,e){const g=sec._pzG;if(!g)return;try{const p=g.kind==='env'?envPath(e,g.K):filPath(e,g.K);g.l.setAttribute('d',p);g.f.setAttribute('d',p+(g.kind==='env'?'L2 51Z':'L230 51L2 51Z'))}catch(_){globalThis.__el&&globalThis.__el(_)}}
  function decorate(){
    const own=box.querySelector(':scope>.card,:scope>.rs-wv');box.classList.toggle('pz',!own);if(own)return;
    const e=RS.e;
    box.querySelectorAll(':scope>.rs-sec').forEach(sec=>{if(sec._pz)return;sec._pz=1;const ks=[...sec.querySelectorAll('.rk')],by={};ks.forEach(k=>by[k.dataset.mk]=k);
      ks.forEach(el=>{const svg=el.querySelector('svg');if(!svg||el._pzTh)return;
        const tk=document.createElementNS(NS,'g');tk.setAttribute('class','pz-tk');for(let i=0;i<=10;i++){const a=(A0+i/10*(A1-A0))*Math.PI/180,c=document.createElementNS(NS,'circle');c.setAttribute('cx',(Math.sin(a)*32).toFixed(2));c.setAttribute('cy',(-Math.cos(a)*32).toFixed(2));c.setAttribute('r',i%5?'.7':'1.05');if(i%5===0)c.setAttribute('class','m');tk.appendChild(c)}
        svg.insertBefore(tk,svg.firstChild);const th=document.createElementNS(NS,'circle');th.setAttribute('class','pz-th');th.setAttribute('r','3');(svg.querySelector('.live')||svg.lastChild).before(th);el._pzTh=th;
        if(BIG.has(el.dataset.mk))el.classList.add('pz-big');
        const p=el.paint;el.paint=function(){const r=p&&p.apply(this,arguments);try{thumb(el);graph(sec,RS.e)}catch(_){globalThis.__el&&globalThis.__el(_)}return r};thumb(el)});
      /* the section's picture: an envelope (two or more of attack / decay / sustain / release) or a filter (a cutoff-like knob) */
      const find=L=>L.find(k=>by[k]),K={a:find(ENVK.a),d:find(ENVK.d),s:find(ENVK.s),r:find(ENVK.r)},nEnv=['a','d','s','r'].filter(x=>K[x]).length,c=find(CUTK);
      let kind=null,KK=null;if(c&&!(nEnv>=3)){kind='fil';KK={c,q:find(RESK)}}else if(nEnv>=2){kind='env';KK=K}
      if(kind){const svg=document.createElementNS(NS,'svg');svg.setAttribute('class','pz-g');svg.setAttribute('viewBox','0 0 200 56');svg.setAttribute('preserveAspectRatio','none');svg.setAttribute('aria-hidden','true');
        svg.innerHTML='<line x1="0" y1="22" x2="200" y2="22"/><line x1="0" y1="50.5" x2="200" y2="50.5"/><path class="f"/><path class="l"/>';sec.querySelector('h5').after(svg);sec._pzG={kind,K:KK,l:svg.querySelector('.l'),f:svg.querySelector('.f')};graph(sec,e)}});
  }
  let t=0;new MutationObserver(()=>{if(t)return;t=requestAnimationFrame(()=>{t=0;try{decorate()}catch(e){globalThis.__el&&globalThis.__el(e)}})}).observe(box,{childList:true});
  try{decorate()}catch(e){globalThis.__el&&globalThis.__el(e)}
})();
