/* ================= (v540) DROPS and the EASTERN BASS ideas =================
   From Victory's Suno stems ("… taut 130 BPM builds tension into sharply contrasted releases … long hollow reverb tails and abrupt
   drops into near-silence, afro beat grime, leftfield bass"). Measured on the stems: the drums and the bass leave for six bars
   while the synths go on (bars 9–14), and two- or three-bar holes where almost everything stops come again and again; then
   everything hits at once. SEQ.3's ideas were one loop that never stopped.
   1) DROPS: an idea can now make its own silences over 16 bars and come back. One map of 16 bars, a level per bar:
      0 = all plays · 1 = the drums and the bass out (the synths go on) · 2 = near silence (everything out, the air very low).
      It is made of links (256zzh): one "seq" row per channel that plays, one step a bar (rt .25 → 16 bars), on the channel's volume
      (amt −1: the step's 1 = silent). So it plays in the C++ engine exactly as on the page (Seq3::linksBlock, seq, counted from
      play), is saved with the project and undone with S.links (PKEYS), and needs no engine change. The volume gain sits after the
      channel's rack and before its sends (104: pg → lk → g → echo / space), so what is cut is the dry sound and its own rack, while
      the shared echo and space that were already sounding ring out into the silence: the "long tails into near silence".
      Rows are marked an:'drop'; the next idea, new chords, new groove or new sounds make them again for what plays then.
      When: the "drops" button in the idea screen's top bar – "style" (the default: the styles that have them, 164 drops:1, the
      eastern ones), "on" (every idea) or "off"; kept on this device. A link row moved by hand in the links tab loses the mark
      and stays (as the idea's links do, 256zzk).
   2) EASTERN BASS ideas (the family 'east', 256k): after the family's chains (256zm) the top line or the chords now and then get
      the stems' "granular cuts and delayed fragments" (213 chains: Delayed fragments / Granular cuts – time effects playing a
      pattern, marked auto:'idea' / an:'idea' like 256zzk's extras), and the top line, chords, air, snare and percussion send
      more to the shared echo and space so the drops have tails. The synth tracks' sends are put back as they were when an idea
      of another family comes (the drums' sends are set by every idea anyway, 210).
   Thought through: links max 32 (the rows stop there; one per playing channel is at most 14 with every track on); a locked track
   keeps its sound and is still dropped (a drop is the song's form, not the track's sound) – lock nothing to keep it out, or turn
   drops off; the idea screen's memories (197) keep the Starter and racks but not links, so going back to an older idea keeps the
   newest drops until the next idea (as 256zzk); the iPad / iPhone / Mac top bar gets one short button (checked at 390 px). ================= */
(()=>{const log=e=>{globalThis.__el&&globalThis.__el(e)},R=Math.random,uid=()=>Math.random().toString(36).slice(2,9);
  const act=window.__duoActs,RK=window.__rk;if(!act||typeof act.idea!=='function')return;
  const LT=typeof STX_LTRK!=='undefined'?STX_LTRK:{ack:'keys',klo:'lead',sub:'bass',luft:'pad'};
  /* the maps (16 bars): tension, then a sharp return – the stems' six-bar breakdown and their short holes */
  const MAPS=[[0,0,0,0,0,0,0,2,0,0,0,0,0,0,1,2],[0,0,0,0,0,0,0,0,1,1,1,1,1,1,0,2],[0,0,0,2,0,0,0,0,0,0,0,2,0,0,1,1],[0,0,0,0,0,0,2,2,0,0,0,0,0,0,0,1],
    [0,0,0,0,0,0,0,1,0,0,0,0,0,2,2,2],[0,0,0,0,0,0,0,2,0,0,0,0,1,1,1,2]];
  let mode=(()=>{try{const v=localStorage.getItem('blonda.duo.drops');return v==='on'||v==='off'?v:'style'}catch(e){return 'style'}})();
  const plays=i=>{const t=TRACKS[i];if(!t||!S.pats)return false;for(let p=0;p<4;p++){if(t.mel){const n=S.roll&&S.roll[p]&&S.roll[p][t.id];if(Array.isArray(n)&&n.length)return true}
      else{const c=S.pats[p]&&S.pats[p][i];if(Array.isArray(c)&&c.some(x=>x&&x.v>0))return true}}return false};
  const L=()=>window.__links;
  /* a synth track the Starter plays counts as playing even before its notes are written (the Starter writes on its tick, 181) */
  const starterPlays=id=>{try{const P=stx();if(!P||!P.on||!P.lay)return false;for(const l in LT)if(LT[l]===id&&P.lay[l])return true}catch(e){log(e)}return false};
  function clear(){const l=L();if(!l)return;const a=l.list();for(let i=a.length-1;i>=0;i--)if(a[i]&&a[i].an==='drop')a.splice(i,1)}
  function current(){const l=L();if(!l)return null;const r=l.list().find(x=>x&&x.an==='drop'&&Array.isArray(x.dm));return r?r.dm:null}
  /* the rows for a map: drums and the bass leave at 1, every other synth at 2 (the air stays very low) */
  function build(map){const l=L();if(!l)return 0;clear();const a=l.list();let n=0;
    TRACKS.forEach((t,i)=>{if(a.length>=32||!(plays(i)||(t.mel&&starterPlays(t.id))))return;const bassy=!t.mel||t.id===LT.sub,air=t.id===LT.luft,st=map.map(v=>bassy?(v>=1?1:0):(v>=2?1:0));if(!st.some(Boolean))return;
      a.push({id:uid(),src:'',how:'seq',st,rt:.25,gl:0,tg:'c:'+t.id,fx:'',k:'vol',op:'add',amt:air?-.85:-1,a:.003,r:.05,an:'drop',dm:map.slice()});n++});
    try{l.paint()}catch(e){log(e)}return n}
  const styleOf=()=>{const si=S.dice&&typeof S.dice.si==='number'?S.dice.si:null,P=stx();return si!=null&&STX_PRE[si]&&P&&P.styNm===STX_PRE[si].nm?STX_PRE[si]:null};
  const wants=()=>mode==='on'||(mode==='style'&&!!(styleOf()||{}).drops);
  const pick=()=>{const last=current();let m;do{m=MAPS[Math.floor(R()*MAPS.length)]}while(last&&MAPS.length>1&&m.join()===last.join());return m};
  /* ---- the eastern family's extras: granular cuts / delayed fragments, and sends for the tails ---- */
  const SND={lead:{space:.3,echo:.2},keys:{space:.24,echo:.14},pad:{space:.36,echo:.06}},DRS={snare:{space:.3},perc:{space:.3,echo:.3},clap:{space:.3}};
  const free=id=>!(S.lock&&S.lock[id]);
  function sends(east){try{for(const id in SND){const p=S.params&&S.params[id],i=TRACKS.findIndex(t=>t.id===id);if(!p||i<0||!free(id))continue;
        if(east){if(!p._eastPrev)p._eastPrev={space:p.space,echo:p.echo};Object.assign(p,SND[id])}
        else if(p._eastPrev){p.space=p._eastPrev.space;p.echo=p._eastPrev.echo;delete p._eastPrev}else continue;
        try{applyTrack(i)}catch(e){log(e)}}
      if(east)for(const id in DRS){const p=S.params&&S.params[id],i=TRACKS.findIndex(t=>t.id===id);if(!p||i<0||!free(id))continue;Object.assign(p,DRS[id]);try{applyTrack(i)}catch(e){log(e)}}}catch(e){log(e)}}
  function eastFx(){try{if(!RK||!RK.CHAINS||!RK.DEFS)return;const P=stx(),l=L();if(!P||!P.lay||!l)return;
      const one=(lay,name)=>{const id=LT[lay];if(!P.lay[lay]||!free(id))return;const C=RK.CHAINS.find(c=>c.n===name);if(!C)return;const tg='c:'+id,A=RK.arrOf(tg);
        const x=C.fx[0];if(A.length>=8||A.some(e=>e.t===x[0]))return;const p={};RK.DEFS[x[0]].ps.forEach(q=>p[q.k]=q.def);Object.assign(p,x[1]||{});
        const e={id:uid(),t:x[0],on:1,p,auto:'idea'};A.push(e);RK.changed(null,true,tg);
        if(x[3]&&x[3].pat){const PD=RK.DEFS[x[0]].ps.some(q=>q.k==='hold');const row={id:uid(),src:'',how:'seq',st:x[3].pat.slice(),rt:4,gl:0,tg,fx:e.id,k:PD?'hold':'mix',op:PD?'add':'mul',amt:1,a:.005,r:.2,pt:1,an:'idea'};l.stamp(row);l.list().push(row)}};
      const x=R();if(x<.3)one('klo','Delayed fragments');else if(x<.5)one('ack','Granular cuts');else if(x<.62)one('luft','Granular cuts');
      try{l.paint()}catch(e){globalThis.__el&&globalThis.__el(e)}}catch(e){log(e)}}
  const fam=()=>(window.__ideaFam&&__ideaFam())||'any';
  function after(kind){try{const east=fam()==='east';
      if(kind==='idea'||kind==='snd'){sends(east);if(east&&kind==='idea')eastFx()}
      if(kind==='idea'){if(wants())build(pick());else clear()}
      else{const m=current();if(m)build(m)}   /* new chords / groove / sounds: the same map for what plays now */
      paintBtn()}catch(e){log(e)}}
  ['idea','ch','gr','snd'].forEach(k=>{const f=act[k];if(typeof f!=='function')return;act[k]=function(){const m=f.apply(this,arguments);after(k);return m}});
  /* ---- the button in the idea screen's top bar ---- */
  const LBL={style:'drops · style',on:'drops · on',off:'drops · off'};
  function paintBtn(){const b=document.querySelector('.duo .d-drp');if(!b)return;b.classList.toggle('d-on',!!current());b.title='Drops – the idea goes quiet now and then and comes back (16 bars). Now: '+LBL[mode]+'. Tap to change.'}
  function mount(){const top=document.querySelector('.duo .d-top'),trk=top&&top.querySelector('[data-trk]');if(!top||!trk||top.querySelector('.d-drp'))return;
    const b=document.createElement('button');b.className='d-tb d-drp';b.textContent='drops';b.setAttribute('aria-label','Drops');top.insertBefore(b,trk);
    b.onclick=()=>{mode=mode==='style'?'on':mode==='on'?'off':'style';try{localStorage.setItem('blonda.duo.drops',mode)}catch(e){log(e)}
      try{pushHist()}catch(e){log(e)}
      if(mode==='off')clear();else if(wants())build(current()||pick());else clear();
      try{save()}catch(e){log(e)}paintBtn();
      try{toast(mode==='style'?'Drops: the styles that have them (eastern bass)':mode==='on'?'Drops: every idea goes quiet now and then':'Drops: off')}catch(e){log(e)}};
    const st=document.createElement('style');st.textContent='.duo .d-drp.d-on{box-shadow:inset 0 0 0 1px #E9C54A!important;color:#E9C54A!important}';document.head.appendChild(st);paintBtn()}
  mount();
  window.__drops={build,clear,current,MAPS,mode:()=>mode,setMode:m=>{mode=m},paint:paintBtn};
})();
