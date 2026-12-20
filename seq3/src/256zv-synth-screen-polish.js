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
   the boxes did; the big knob takes two columns when there is room. Nothing is saved.
   (v507) The card's look, top to toe. Victory: the synth card on the main page (thin big name, the wave, every value as
   a label + a big number + a thin line, rings only in the sound row) is how the whole synth screen should look. So here:
   - every knob of the panel is drawn as that tile: label, number in BLONDA Linje, a 2 px line that fills with the value.
     It is the same element as before (189 knob): drag up / down, double-tap to reset, modulation links (drop a source on
     it, or arm and drag), MIDI learn and undo are unchanged; only its ring is hidden. What the ring showed is on the
     line instead: each link's depth as a coloured piece above the line, and the moving dot where the modulation has
     the value now. The main knob of a section (cutoff / bright / tone) is a double-wide tile with a bigger number.
   - the picture on top is the card's: the engine's name thin and big (BLONDA Sans 200), its tag to the right, the wave
     under it across the whole box; no coloured gradient box.
   - section headings are the card's (capitals + a line), the boxes share hairlines.
   Connections: looks only; nothing is sent to the engine, nothing saved, no project field. The tile reads the value
   from the knob's own pointer angle after its paint(), so it is right for every knob (also glide and the efter filter).
   Moog, SH-101, Bris and Wave keep their own panels (they get the new top row only). The mix section's rings are the
   card's own sound-row rings (133) and stay rings, as on the card. Narrow screens: tiles are at least 92 px, so a
   phone gets three in a row. ================= */
(()=>{
  const R=document.getElementById('rs'),box=R&&R.querySelector('.rs-eng');if(!box)return;
  const st=document.createElement('style');st.textContent=`
#rs .rs-eng.pz{gap:0!important;align-items:stretch}
#rs .rs-eng.pz>.rs-sec{margin:0 -1px -1px 0;background:#191A1C;box-shadow:inset 0 0 0 1px #2E3032;padding:14px 16px 16px}
#rs .rs-eng.pz>.rs-sec>h5{display:flex;align-items:center;gap:8px;margin-bottom:12px;color:rgba(232,230,220,.62);letter-spacing:.1em}
#rs .rs-eng.pz>.rs-sec>h5::before{display:block!important;content:"";width:6px;height:6px;flex:none;background:var(--ac,#E8E6DC)}
#rs .rs-eng.pz>.rs-sec>h5::after{content:"";flex:1;height:1px;background:rgba(232,230,220,.08)}
#rs .rs-eng.pz>.rs-sec>h5{text-transform:uppercase;letter-spacing:.14em!important;font:500 9.5px var(--f-mono,ui-monospace,monospace)!important;color:rgba(232,230,220,.55)!important;gap:10px!important}
#rs .rs-eng.pz>.rs-sec>h5::before{display:none!important}
#rs .rs-eng.pz>.rs-sec:not(.rs-chan) .rs-row{grid-template-columns:repeat(auto-fill,minmax(92px,1fr))!important;gap:0!important;overflow:hidden;align-items:stretch!important}
#rs .rs-eng.pz>.rs-sec:not(.rs-chan) .rs-row>.rs-ch{margin:0 0 10px}
#rs .rs-eng.pz .rk{width:auto!important;justify-self:stretch!important;align-items:stretch;gap:0;padding:10px 12px 12px;box-shadow:-1px 0 0 rgba(232,230,220,.09);min-width:0}
#rs .rs-eng.pz .rk>svg{display:none}
#rs .rs-eng.pz .rk>small{order:0;text-align:left;font:500 9px/1.2 var(--f-mono,ui-monospace,monospace);letter-spacing:.07em;color:rgba(232,230,220,.5);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#rs .rs-eng.pz .rk>b{order:1;text-align:left;font:400 21px/1.15 var(--f-linje,'BLONDA Linje'),var(--f-mono,ui-monospace,monospace)!important;letter-spacing:0;color:#ECEAE3;margin:7px 0 9px;overflow:hidden;text-overflow:ellipsis;font-variant-numeric:tabular-nums}
#rs .rs-eng.pz .rk>b sup{font:500 8px var(--f-mono,ui-monospace,monospace)!important;margin-left:3px;vertical-align:top;position:relative;top:.25em;color:rgba(232,230,220,.6)}
#rs .rs-eng.pz .rk>.pz-bar{order:2;position:relative;height:2px;background:rgba(232,230,220,.12)}
#rs .rs-eng.pz .rk>.pz-bar>i{position:absolute;left:0;top:0;bottom:0;width:0;background:#ECEAE3}
#rs .rs-eng.pz .rk>.pz-bar>u{position:absolute;height:2px;border-radius:1px}
#rs .rs-eng.pz .rk>.pz-bar>s{position:absolute;top:-3px;width:8px;height:8px;margin-left:-4px;border-radius:50%;display:none;box-shadow:0 0 0 1.5px #191A1C}
#rs .rs-eng.pz .rk>.badge{top:9px;right:10px}
#rs .rs-eng.pz .rk:active>b{color:#F2C318}
#rs .rs-eng.pz .rk:active>.pz-bar>i{background:#F2C318}
#rs .rs-eng.pz .rk.pz-big{grid-column:span 2}
#rs .rs-eng.pz .rk.pz-big>b{font-size:34px!important;line-height:1.05;margin:5px 0 8px}
#rs .rs-eng.pz .rk.pz-big>b sup{font-size:10px!important}
#rs .rs-eng.pz .rk.pz-big>.pz-bar>i{background:var(--ac,#ECEAE3)}
#rs .rs-eng.pz .rk.pz-big:active>.pz-bar>i{background:#F2C318}
#rs.arming .rs-eng.pz .rk::after{border-radius:0}
#rs .rs-eng.pz .rk.pz-txt>b{font-size:15px!important;line-height:1.62}
#rs .rs-eng.pz .rk.pz-big.pz-txt>b{font-size:22px!important;line-height:1.6}
/* the mix section's three (tone, echo, space) are the same tiles; their value is the knob's own --v */
#rs .rs-chan .sy-x .ed-k[data-s="snd"]{grid-template-columns:repeat(3,minmax(92px,170px))!important;justify-content:start;justify-items:stretch!important;overflow:hidden}
#rs .rs-chan .sy-x .ed-k>.knob{align-items:stretch!important;padding:10px 12px 12px!important;box-shadow:-1px 0 0 rgba(232,230,220,.09)!important;min-width:0;cursor:ns-resize}
#rs .rs-chan .sy-x .ed-k>.knob .face{display:none!important}
#rs .rs-chan .sy-x .ed-k>.knob .kl{order:0!important;text-align:left;font:500 9px/1.2 var(--f-mono,ui-monospace,monospace)!important;letter-spacing:.07em;opacity:.5;margin:0!important}
#rs .rs-chan .sy-x .ed-k>.knob .kv{order:1!important;text-align:left;font:400 21px/1.15 var(--f-linje,'BLONDA Linje'),var(--f-mono,ui-monospace,monospace)!important;margin:7px 0 9px!important}
#rs .rs-chan .sy-x .ed-k>.knob::after{content:""!important;display:block!important;order:2;height:2px;position:static!important;width:auto!important;transform:none!important;opacity:1!important;border-radius:0!important;background:linear-gradient(90deg,#ECEAE3 calc(var(--v,0)*100%),rgba(232,230,220,.12) 0)!important}
#rs .rs-chan .sy-x .ed-k>.knob:active .kv{color:#F2C318!important}
#rs .rs-eng.pz .pz-g{display:block;width:100%;height:56px;margin:0 0 10px;background:transparent}
#rs .rs-eng.pz .pz-g path.l{fill:none;stroke:var(--ac,#ECEAE3);stroke-width:1.6;stroke-linejoin:round;stroke-linecap:round;vector-effect:non-scaling-stroke}
#rs .rs-eng.pz .pz-g path.f{fill:var(--ac,#ECEAE3);opacity:.1;stroke:none}
#rs .rs-eng.pz .pz-g.env{height:84px;cursor:pointer;touch-action:none}
#rs .rs-eng.pz .pz-g ellipse.h{fill:#ECEAE3;stroke:#131415;stroke-width:1;vector-effect:non-scaling-stroke}
#rs .rs-eng.pz .pz-g.drag ellipse.h{fill:#F2C318}
#rs .rs-eng.pz .pz-g line{stroke:rgba(232,230,220,.07);stroke-width:1;vector-effect:non-scaling-stroke}
/* (v502) the sections are plain blocks again: as column flex boxes (v501) the mix section collapsed to its heading in Safari on the
   iPhone Duo held upright, and the links box landed on top of its knobs. And on one column the links come first, right after
   the synth's picture (Victory: "link kanske alltid ska vara efter grafiken"), so they never sit under a long panel. */
/* (v506) Victory's sketch: the synth's picture smaller, the links moved up beside it and the presets between them; the panel
   below then has the whole width. On a narrow screen the three sit under each other: picture, presets, links. */
#rs .rs-upper{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,.9fr) minmax(0,.85fr);gap:12px;align-items:stretch;margin-bottom:12px}
#rs .rs-upper>.rs-hero{margin:0!important;min-width:0;grid-template-columns:minmax(0,190px) minmax(0,1fr)!important}
#rs .rs-upper>.rs-hero .rh-n{font-size:30px!important}
#rs .rs-upper>.rs-side{min-width:0;max-height:164px;overflow:auto!important;scrollbar-width:thin}
#rs .rs-upper>.rs-side .rs-mat{flex:1 1 auto}
#rs .rs-main{grid-template-columns:minmax(0,1fr)!important}
#rs .rs-pre{min-width:0;max-height:164px;display:flex;flex-direction:column;background:#191A1C;box-shadow:inset 0 0 0 1px #2E3032;font:500 10px var(--f-mono,ui-monospace,monospace)}
#rs .rs-pre-h{display:flex;align-items:center;gap:6px;padding:8px 10px 6px;flex:none}
#rs .rs-pre-h span{letter-spacing:.1em;color:rgba(232,230,220,.62);margin-right:auto;display:flex;align-items:center;gap:8px}
#rs .rs-pre-h span::before{content:"";width:6px;height:6px;background:var(--ac,#E8E6DC)}
#rs .rs-pre button{border:0;background:transparent;color:inherit;font:inherit;cursor:pointer}
#rs .rs-pre-h button{height:24px;min-width:26px;padding:0 8px;box-shadow:inset 0 0 0 1px rgba(232,230,220,.16)}
#rs .rs-pre-h button:hover{background:rgba(255,255,255,.06)}
#rs .rs-pre-l{flex:1;min-height:0;overflow:auto;scrollbar-width:thin;display:grid;grid-template-columns:repeat(auto-fill,minmax(104px,1fr));align-content:start;gap:1px;padding:2px 6px 6px}
#rs .rs-pre-l button{height:26px;padding:0 8px;text-align:left;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:rgba(232,230,220,.78)}
#rs .rs-pre-l button:hover{background:rgba(255,255,255,.06)}
#rs .rs-pre-l button.on{background:#ECEAE3;color:#111211}
#rs .rs-pre-l i{grid-column:1/-1;font-style:normal;opacity:.4;letter-spacing:.08em;padding:6px 8px 2px}
#rs .rs-pre-e{padding:6px 10px;opacity:.5;line-height:1.5}
@media (max-width:980px){#rs .rs-upper{grid-template-columns:minmax(0,1fr)}#rs .rs-pre{max-height:150px}}
/* (v507) the top box is the card's head: name thin and big, tag to the right, the wave under it */
#rs .rs-upper>.rs-hero{display:flex!important;flex-direction:column;gap:6px!important;height:auto!important;min-height:150px;padding:12px 14px 10px!important;border-radius:0!important;background:#191A1C!important;box-shadow:inset 0 0 0 1px #2E3032!important}
#rs .rs-upper>.rs-hero .rh-l{display:grid!important;grid-template-columns:minmax(0,1fr) auto;grid-template-areas:"k k" "n t";align-items:baseline;gap:8px 12px;flex:none}
#rs .rs-upper>.rs-hero .rh-k{grid-area:k;text-transform:none;letter-spacing:.06em;font:500 10px var(--f-mono,ui-monospace,monospace)}
#rs .rs-upper>.rs-hero .rh-k i{box-shadow:none;width:8px;height:8px}
#rs .rs-upper>.rs-hero .rh-n{grid-area:n;font:200 40px/.95 'BLONDA Sans','Helvetica Neue',Helvetica,Arial,sans-serif!important;letter-spacing:-.03em;color:#F4F2EA;padding-bottom:2px}
#rs .rs-upper>.rs-hero .rh-t{grid-area:t;text-align:right;font:500 9.5px var(--f-mono,ui-monospace,monospace);opacity:.55;max-width:150px}
#rs .rs-upper>.rs-hero .rh-c{flex:1 1 auto;min-height:74px;background:transparent!important;border-radius:0!important}
#rs .rs-pre-h span,#rs .rs-upper>.rs-side .rs-mat>h5>span{text-transform:uppercase;letter-spacing:.14em!important;font:500 9.5px var(--f-mono,ui-monospace,monospace)!important;color:rgba(232,230,220,.55)!important}
#rs .rs-pre-h span::before{display:none}
#rs .rs-pre-l button{font-size:10.5px}
/* (v508) calmer, closer to the card: no frames around the parts (headings with a line carry the structure), the top row
   always the same height whatever the number of presets, and the rows above it (tracks, engines, buttons) in the card's
   own controls: a grey segmented strip, filled square buttons, the engines as a quiet row of names. */
#rs .rs-upper{grid-auto-rows:172px;gap:28px!important;margin-bottom:18px!important}
#rs .rs-upper>*{height:100%;max-height:none!important;box-sizing:border-box}
#rs .rs-upper>.rs-hero,#rs .rs-pre,#rs .rs-upper>.rs-side,#rs .rs-upper>.rs-side .rs-mat{background:transparent!important;box-shadow:none!important}
#rs .rs-upper>.rs-hero{padding:4px 0 0!important;min-height:0}
#rs .rs-pre-h{padding:6px 0 8px!important}
#rs .rs-pre-h span{flex:1;margin-right:4px!important;gap:10px!important}
#rs .rs-pre-h span::after{content:"";flex:1;height:1px;background:rgba(232,230,220,.1)}
#rs .rs-pre-h button{box-shadow:none!important;background:#2A2B2E!important;height:26px!important}
#rs .rs-pre-h button:hover{background:#34363A!important}
#rs .rs-pre-l{padding:0!important;gap:2px!important}
#rs .rs-upper>.rs-side{padding:0!important}
#rs .rs-upper>.rs-side .rs-mat{padding:0!important}
#rs .rs-upper>.rs-side .rs-mat>h5{padding:6px 0 8px;margin:0;display:flex;align-items:center;gap:10px}
#rs .rs-upper>.rs-side .rs-mat>h5>span{flex:1;display:flex;align-items:center;gap:10px}
#rs .rs-upper>.rs-side .rs-mat>h5>span::after{content:"";flex:1;height:1px;background:rgba(232,230,220,.1)}
#rs .rs-upper>.rs-side .rs-add{box-shadow:none!important;background:#2A2B2E!important;height:26px}
#rs .rs-eng.pz{column-gap:28px!important;row-gap:10px!important}
#rs .rs-eng.pz>.rs-sec{background:transparent!important;box-shadow:none!important;margin:0!important;padding:6px 0 14px!important}
#rs .rs-eng.pz>.rs-sec>h5::after{background:rgba(232,230,220,.1)!important}
#rs .rs-eng.pz .rk:first-child,#rs .rs-chan .sy-x .ed-k>.knob{padding-left:12px}
#rs .rs-top{border-bottom:0!important;padding-bottom:6px!important;row-gap:8px!important}
#rs .rs-trk{box-shadow:none!important;background:#2A2B2E;padding:3px;gap:2px!important}
#rs .rs-trk button{height:26px!important;padding:0 11px!important;color:rgba(232,230,220,.7)}
#rs .rs-trk button.on{color:#141516!important}
#rs .rs-pb{box-shadow:none!important;background:#2A2B2E!important;height:32px!important}
#rs .rs-pb:hover{background:#34363A!important}
#rs .rs-x{height:32px!important}
#rs .rs-dock .rs-src{box-shadow:none!important;background:#232528!important}
#rs .rs-dock .rs-dk{box-shadow:none!important;background:#2A2B2E!important}
#rs .rs-eng-sel{gap:2px!important}
#rs .rs-eng-sel button{background:transparent!important;box-shadow:none!important;height:28px!important;padding:0 10px!important}
#rs .rs-eng-sel button:hover{background:#232528!important}
#rs .rs-eng-sel button.on{background:#ECEAE3!important;color:#141516!important}
@media (max-width:980px){#rs .rs-upper{grid-auto-rows:auto;gap:14px!important}#rs .rs-upper>*{height:auto}#rs .rs-upper>.rs-hero{min-height:150px}#rs .rs-pre{height:150px}#rs .rs-upper>.rs-side{max-height:164px!important}}
@media (max-width:560px){#rs .rs-upper>.rs-hero .rh-n{font-size:32px!important}#rs .rs-eng.pz .rk{padding:9px 9px 11px}#rs .rs-eng.pz .rk>b{font-size:18px!important}#rs .rs-eng.pz .rk.pz-big>b{font-size:28px!important}}`;
  document.head.appendChild(st);
  const NS='http://www.w3.org/2000/svg',A0=-135,A1=135;
  const BIG=new Set(['cut','bright','tone','x.cut','ton']);
  const ENVK={a:['a','attack','aA','att'],d:['d','decay','dec','D','aD'],s:['s','S','sus','aS','sustain'],r:['r','release','rel','aR']},CUTK=['cut','bright','x.cut'],RESK=['res','emph','x.res'];
  const val=(e,k)=>{try{const q=rsQ(e,k),v=rsGet(e,k);if(typeof v!=='number'||!q)return null;return Math.max(0,Math.min(1,v/(q.max||1)))}catch(_){return null}};
  /* (v507) the tile's line: the value from the knob's own pointer angle, each link's depth as a coloured piece above it */
  const frac=el=>{const m=/rotate\((-?[\d.]+)/.exec((el.querySelector('.ptr')||{getAttribute(){return ''}}).getAttribute('transform')||'');return m?Math.max(0,Math.min(1,(+m[1]-A0)/(A1-A0))):null};
  function bar(el){const B=el._pzBar;if(!B)return;const f=frac(el);if(f==null)return;const lb=el.querySelector('b'),tx=lb&&lb.firstChild&&lb.firstChild.nodeType===3?lb.firstChild.nodeValue:'';el.classList.toggle('pz-txt',tx.length>5||/[a-z]{4}/i.test(tx));B.i.style.width=(f*100).toFixed(1)+'%';
    const rows=el._rows||[],md=el.querySelectorAll('.mds .md');while(B.u.length>rows.length)B.u.pop().remove();
    rows.forEach((r,i)=>{let u=B.u[i];if(!u){u=B.u[i]=document.createElement('u');B.el.insertBefore(u,B.s)}const g=Math.max(0,Math.min(1,f+r.amt)),a=Math.min(f,g),w=Math.abs(g-f);
      u.style.left=(a*100).toFixed(1)+'%';u.style.width=(w*100).toFixed(1)+'%';u.style.top=(-4-i*3)+'px';u.style.background=(md[i]&&md[i].getAttribute('stroke'))||'#F2C318'})}
  function liveDot(el){const B=el._pzBar,lv=el.querySelector('.live');if(!B||!lv)return;if(lv.style.display==='none'){if(B.on){B.on=0;B.s.style.display='none'}return}
    const x=+lv.getAttribute('cx'),y=+lv.getAttribute('cy'),a=Math.atan2(x,-y)*180/Math.PI,f=Math.max(0,Math.min(1,(a-A0)/(A1-A0)));B.on=1;B.s.style.display='block';B.s.style.left=(f*100).toFixed(1)+'%';B.s.style.background=lv.style.fill||'#F2C318'}
  /* the envelope's picture and its three handles (attack, decay / sustain, release); the same numbers are used to drag them */
  function envGeo(e,K){const a=K.a?val(e,K.a):0,d=K.d?val(e,K.d):null,s=K.s?val(e,K.s):(K.d?0:1),r=K.r?val(e,K.r):null,W=200,H=56,top=7,bot=H-6;
    const xa=6+(a||0)*52,xd=xa+(d==null?0:6+d*50),ys=bot-(bot-top)*(K.d||K.s?(s==null?1:s):1),xs=Math.max(xd+18,138),xr=Math.min(W-2,xs+(r==null?10:6+r*50));return {xa,xd,ys,xs,xr,top,bot,W}}
  function envPath(e,K){const g=envGeo(e,K);let p=`M2 ${g.bot}L${g.xa.toFixed(1)} ${g.top}`;if(K.d)p+=`Q${(g.xa+(g.xd-g.xa)*.25).toFixed(1)} ${g.ys.toFixed(1)} ${g.xd.toFixed(1)} ${g.ys.toFixed(1)}`;else if(K.s)p+=`L${g.xa.toFixed(1)} ${g.ys.toFixed(1)}`;
    p+=`L${g.xs} ${g.ys.toFixed(1)}Q${(g.xs+(g.xr-g.xs)*.25).toFixed(1)} ${g.bot} ${g.xr.toFixed(1)} ${g.bot}`;return p}
  function filPath(e,K){const c=val(e,K.c)??1,q=K.q?(val(e,K.q)||0):0,W=200,H=56,base=22,bot=H-5,x=14+c*172,pk=base-q*17;
    return `M2 ${base}L${Math.max(2,x-34).toFixed(1)} ${base}Q${(x-12).toFixed(1)} ${base} ${(x-5).toFixed(1)} ${pk.toFixed(1)}Q${x.toFixed(1)} ${(pk-q*3).toFixed(1)} ${(x+5).toFixed(1)} ${(pk+6).toFixed(1)}L${Math.min(W+30,x+30).toFixed(1)} ${bot}`}
  function graph(sec,e){const g=sec._pzG;if(!g)return;try{const p=g.kind==='env'?envPath(e,g.K):filPath(e,g.K);g.l.setAttribute('d',p);g.f.setAttribute('d',p+(g.kind==='env'?'L2 51Z':'L230 51L2 51Z'));if(g.kind==='env'&&g.h){const q=envGeo(e,g.K),sx=200/Math.max(60,g.w||300),P=[[q.xa,q.top],[g.K.d||g.K.s?q.xd:q.xs,q.ys],[q.xr,q.bot]];g.h.forEach((c,i)=>{c.setAttribute('cx',P[i][0].toFixed(1));c.setAttribute('cy',P[i][1].toFixed(1));c.setAttribute('rx',(3.4*sx*(84/56)).toFixed(2));c.setAttribute('ry','2.3')})}}catch(_){globalThis.__el&&globalThis.__el(_)}}
  function decorate(){
    const own=box.querySelector(':scope>.card,:scope>.rs-wv');box.classList.toggle('pz',!own);if(own)return;
    const e=RS.e;
    box.querySelectorAll(':scope>.rs-sec').forEach(sec=>{if(sec._pz)return;sec._pz=1;const ks=[...sec.querySelectorAll('.rk')],by={};ks.forEach(k=>by[k.dataset.mk]=k);
      ks.forEach(el=>{if(el._pzBar)return;const be=document.createElement('span');be.className='pz-bar';be.innerHTML='<i></i><s></s>';el.appendChild(be);el._pzBar={el:be,i:be.firstChild,s:be.lastChild,u:[],on:0};
        if(BIG.has(el.dataset.mk))el.classList.add('pz-big');
        const p=el.paint;el.paint=function(){const r=p&&p.apply(this,arguments);try{bar(el);graph(sec,RS.e)}catch(_){globalThis.__el&&globalThis.__el(_)}return r};
        const lv=el.live;if(lv)el.live=function(){const r=lv.apply(this,arguments);try{liveDot(el)}catch(_){}return r};bar(el)});
      /* the section's picture: an envelope (two or more of attack / decay / sustain / release) or a filter (a cutoff-like knob) */
      const find=L=>L.find(k=>by[k]),K={a:find(ENVK.a),d:find(ENVK.d),s:find(ENVK.s),r:find(ENVK.r)},nEnv=['a','d','s','r'].filter(x=>K[x]).length,c=find(CUTK);
      let kind=null,KK=null;if(c&&!(nEnv>=3)){kind='fil';KK={c,q:find(RESK)}}else if(nEnv>=2){kind='env';KK=K}
      if(kind){const svg=document.createElementNS(NS,'svg');svg.setAttribute('class','pz-g');svg.setAttribute('viewBox','0 0 200 56');svg.setAttribute('preserveAspectRatio','none');svg.setAttribute('aria-hidden','true');
        svg.innerHTML='<line x1="0" y1="22" x2="200" y2="22"/><line x1="0" y1="50.5" x2="200" y2="50.5"/><path class="f"/><path class="l"/>';sec.querySelector('h5').after(svg);const G=sec._pzG={kind,K:KK,l:svg.querySelector('.l'),f:svg.querySelector('.f')};
        if(kind==='env'){/* (v504) the curve can be dragged: the three dots are attack (sideways), decay + sustain (sideways + up / down) and release (sideways); they move the same knobs */
          svg.classList.add('env');G.h=[0,1,2].map(i=>{const c=document.createElementNS(NS,'ellipse');c.setAttribute('class','h');svg.appendChild(c);return c});
          const setK=(k,n)=>{if(!k)return;const q=rsQ(RS.e,k);if(!q)return;let v=Math.max(0,Math.min(1,n))*(q.max||1);if(q.step)v=Math.round(v/q.step)*q.step;rsSet(RS.e,k,v);const el=by[k];if(el&&el.paint)el.paint()};
          let drag=-1;const pos=ev=>{const r=svg.getBoundingClientRect();G.w=r.width;return [(ev.clientX-r.left)/r.width*200,(ev.clientY-r.top)/r.height*56]};
          svg.addEventListener('pointerdown',ev=>{ev.preventDefault();const [x,y]=pos(ev),q=envGeo(RS.e,KK),P=[[q.xa,q.top],[KK.d||KK.s?q.xd:q.xs,q.ys],[q.xr,q.bot]];let bd=1e9;drag=-1;
            P.forEach((p,i)=>{if(i===0&&!KK.a)return;if(i===1&&!KK.d&&!KK.s)return;if(i===2&&!KK.r)return;const d=Math.hypot((x-p[0])*(G.w/200),(y-p[1])*(84/56));if(d<bd){bd=d;drag=i}});
            if(drag>=0){try{svg.setPointerCapture(ev.pointerId)}catch(_){}svg.classList.add('drag')}});
          svg.addEventListener('pointermove',ev=>{if(drag<0)return;const [x,y]=pos(ev),q=envGeo(RS.e,KK);
            if(drag===0)setK(KK.a,(x-6)/52);else if(drag===1){if(KK.d)setK(KK.d,(x-q.xa-6)/50);if(KK.s)setK(KK.s,(q.bot-y)/(q.bot-q.top))}else setK(KK.r,(x-q.xs-6)/50);graph(sec,RS.e)});
          const up=()=>{drag=-1;svg.classList.remove('drag')};svg.addEventListener('pointerup',up);svg.addEventListener('pointercancel',up);
          requestAnimationFrame(()=>{try{G.w=svg.getBoundingClientRect().width;graph(sec,RS.e)}catch(_){}})}
        graph(sec,e)}});
  }
  /* ---- (v506) the top row: picture · presets · links ----
     The hero and the links box are the same elements as before, moved into one row (189 finds them by class inside #rs, so
     nothing else changes); the preset strip is new: the engine's presets as buttons (the list and the pick are the PRESET
     button's own, 189 rsPreList / rsPreDo – so undo, the ear, favorites' data and the app's engine behave the same), ‹ › steps
     through them and "all" opens the full browser. Wave lists the first 200 of the folder. */
  const hero=R.querySelector('.rs-hero'),side=R.querySelector('.rs-side'),pre=document.createElement('div');pre.className='rs-pre';pre.setAttribute('data-noi18n','');
  pre.innerHTML='<div class="rs-pre-h"><span>presets</span><button type="button" data-p="-1" aria-label="Previous preset">‹</button><button type="button" data-p="1" aria-label="Next preset">›</button><button type="button" data-p="all">all</button></div><div class="rs-pre-l"></div>';
  if(hero&&side&&!hero.parentNode.classList.contains('rs-upper')){const up=document.createElement('div');up.className='rs-upper';hero.before(up);up.appendChild(hero);up.appendChild(pre);up.appendChild(side)}
  let PL=[],psig='';
  function paintPre(){if(!pre.isConnected||!window.rsPreList)return;let L=[];try{L=rsPreList()||[]}catch(e){globalThis.__el&&globalThis.__el(e)}const cur=(S.rsPre||{})[RS.e],sig=RS.e+'|'+RS.id+'|'+L.length+'|'+cur+'|'+(L[0]&&L[0].l);if(sig===psig)return;psig=sig;PL=L;
    const box2=pre.querySelector('.rs-pre-l');box2.innerHTML='';if(!L.length){const e=document.createElement('div');e.className='rs-pre-e';e.textContent='no presets for this synth yet';box2.appendChild(e);return}
    /* no group headings here (they took a row each for one or two sounds): the kind is in the tooltip, the full browser has the groups */
    L.slice(0,200).forEach((x,i)=>{const g={grund:'basic',sparade:'saved'}[x.g]||x.g||'';const b=document.createElement('button');b.type='button';b.textContent=x.l;b.title=x.l+(g?' · '+g:'');if(x.l===cur)b.className='on';b.onclick=()=>pickPre(i);box2.appendChild(b)});
    const on=box2.querySelector('.on');if(on)try{box2.scrollTop=Math.max(0,on.offsetTop-box2.offsetTop-30)}catch(e){}}
  function pickPre(i){const x=PL[i];if(!x)return;try{rsPreDo(x)}catch(e){globalThis.__el&&globalThis.__el(e)}psig='';paintPre()}
  pre.querySelector('.rs-pre-h').addEventListener('click',ev=>{const b=ev.target.closest('[data-p]');if(!b)return;const p=b.dataset.p;if(p==='all'){const t=R.querySelector('.rs-top [data-a="pre"]');if(t)t.click();return}
    if(!PL.length)return;const cur=(S.rsPre||{})[RS.e],c=PL.findIndex(x=>x.l===cur),n=Math.min(PL.length,200);pickPre(((c<0?(+p>0?-1:0):c)+(+p)+n)%n)});
  setInterval(()=>{if(RS.open)try{paintPre()}catch(e){globalThis.__el&&globalThis.__el(e)}},700);
  /* (v508) decorated in the observer itself (it runs before the screen is drawn): waiting for the next frame showed the bare
     panel for a frame every time 189 rebuilt it – the flicker in Victory's recording when the pattern changed */
  new MutationObserver(()=>{try{decorate();paintPre()}catch(e){globalThis.__el&&globalThis.__el(e)}}).observe(box,{childList:true});
  try{decorate()}catch(e){globalThis.__el&&globalThis.__el(e)}
})();
