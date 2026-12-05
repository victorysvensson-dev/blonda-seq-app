/* ================= Choke (v211) =================
   Works for every drum track, built-in sound or sample. Set in the sound box (the first box that opens on a drum track) and in
   the sample editor; both change the same setting (S.ck, saved with the project).
     på = every track with choke on cuts what is still ringing on the tracks with choke on (itself included), like open and closed hat
   Each hit of a choking track gets its own little level stage; a choke is a 6 ms fade on it, so there is no click.
   In the pattern grid a choking track has a thin orange line before its name; on the phone's track chips a line under the name. ================= */
const CKV=[];
/* (v383) hold mode for chop (piece 147 chopHit/chopRelease): a live pad hit gets its own level stage too, so letting go of the pad can fade it */
let HOLDING=null;const HOLDG={};
/* (v416) choke groups, as on a drum machine (Maschine): S.ck[id] is the group, '1'…'4' ('on' from before = group 1). A hit cuts
   what still rings on the tracks of its own group – also the other parts of a chopped track. */
function ckG(tid){const v=S.ck&&S.ck[tid];return !v?0:v==='on'?1:Math.max(0,Math.min(4,+v||0))}window.ckG=ckG;
function ckOut(i,t,out){const tr=TRACKS[i];if(!tr||tr.mel||!ctx)return out;const cg=ckG(tr.id),m=cg>0,h=!!(HOLDING&&HOLDING.i===i),ev=chopHoldOn(i)&&String(S.dk&&S.dk[tr.id]||'').startsWith('smp:');if(!m&&!h&&!ev)return out;const c=ctx,now=c.currentTime;
  if(m)for(let k=CKV.length-1;k>=0;k--){const v=CKV[k];if(v.c!==c||v.t<now-8){CKV.splice(k,1);continue}
    if(v.cut||v.t>=t)continue;if(ckG(TRACKS[v.i].id)!==cg)continue;
    try{const G=v.g.gain;G.cancelAndHoldAtTime(t);G.setValueAtTime(1,t);G.linearRampToValueAtTime(0,t+.006)}catch(e){globalThis.__el&&globalThis.__el(e)}/* this stage only ever holds 1, so the fade starts exactly at t */v.cut=1}
  const g=c.createGain();g.gain.setValueAtTime(1,Math.max(now,t-.001));/* an anchor, so a later cut starts exactly at the cut */g.connect(out);
  /* (v417) adsr: attack, decay to sustain; a step lets go after one step, a held pad when it is let go (chopRelease) */
  if(ev){const E=chopEnvOf(tr.id);if(E.a>0){g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(1,t+E.a)}else g.gain.setValueAtTime(1,t);if(E.d>0)g.gain.linearRampToValueAtTime(E.s,t+E.a+E.d);else g.gain.setValueAtTime(E.s,t+E.a);
    if(!h){const gt=stepDur(),T=t+gt;g.gain.setValueAtTime(envAt(E,gt),T);g.gain.linearRampToValueAtTime(0,T+E.r)}}if(m){CKV.push({i,t,g,c});if(CKV.length>128)CKV.splice(0,CKV.length-128)}if(h)HOLDG[HOLDING.key]=g;return g}
(()=>{
  const ckSet=(tid,m)=>{pushHist();if(!S.ck)S.ck={};if(m&&m!=='0')S.ck[tid]=m==='on'?'1':String(m);else delete S.ck[tid];save();ckPaintAll()};
  const ckHint=tid=>{if(!ckG(tid))return 'varje slag klingar ut';const g=ckG(tid);
    const mates=TRACKS.map((tr,i)=>[tr,i]).filter(([tr,i])=>!tr.mel&&ckG(tr.id)===g&&(!window.trkOn||trkOn(i))).map(([tr,i])=>typeof trkLabel==='function'?trkLabel(i,16).replace(/^✂ /,'').toLowerCase():tr.name.toLowerCase());   /* (v378) the same names as the pattern's rows (a track that plays a sample is named after it) */return mates.length>1?'group '+g+' · cut each other: '+mates.join(' · '):'group '+g+' · a new hit cuts the last · put more tracks in group '+g+' to cut each other'};
  window.ckHint=ckHint;window.ckSet=ckSet;
  window.__ck={set:ckSet,hint:ckHint};
  /* the row in the sound box */
  const row=document.createElement('div');row.className='sed-bar sed-ckb ded-ck';row.id='dedCk';
  row.innerHTML='<span class="sed-cl">choke</span><button class="sed-b tog" data-ck="">av</button><button class="sed-b tog" data-ck="1" title="Choke group 1: the tracks in the same group cut each other">1</button><button class="sed-b tog" data-ck="2" title="Choke group 2">2</button><button class="sed-b tog" data-ck="3" title="Choke group 3">3</button><button class="sed-b tog" data-ck="4" title="Choke group 4">4</button><span class="sed-ckh"></span>';
  const box=document.getElementById('ded'),kn=document.getElementById('dedKnobs');
  if(box&&kn){kn.insertAdjacentElement('afterend',row)}
  const dedTid=()=>{const d=document.getElementById('dedDot'),n=d&&d.dataset.ti!=null?+d.dataset.ti:-1,tr=TRACKS[n];return tr&&!tr.mel?tr.id:''};
  function dedPaint(){const tid=dedTid();row.hidden=!tid;if(!tid)return;const m=String(ckG(tid)||'');row.querySelectorAll('[data-ck]').forEach(b=>b.classList.toggle('on',b.dataset.ck===m));row.querySelector('.sed-ckh').textContent=ckHint(tid)}
  row.querySelectorAll('[data-ck]').forEach(b=>b.onclick=()=>{const tid=dedTid();if(tid)ckSet(tid,b.dataset.ck)});
  if(box){new MutationObserver(()=>{if(!box.hidden)dedPaint()}).observe(box,{attributes:true,attributeFilter:['hidden']});const d=document.getElementById('dedDot');if(d)new MutationObserver(dedPaint).observe(d,{childList:true,characterData:true,subtree:true})}
  /* the mark in the pattern grid */
  const markOf=k=>{const tr=TRACKS[k];return tr&&!tr.mel&&ckG(tr.id)?String(ckG(tr.id)):''};
  const mark=(b,want)=>{if((b.dataset.ck||'')!==want){if(want)b.dataset.ck=want;else delete b.dataset.ck}};
  function gridPaint(){
    /* pattern grid: one .row per track, in track order */
    document.querySelectorAll('.row > .rl').forEach(b=>{const r=b.parentElement,ti=r&&r.dataset.ti;if(ti!=null)mark(b,markOf(+ti))});
    /* the track chips under the orbit (phone) */
    document.querySelectorAll('.orb-trk').forEach(w=>[...w.children].forEach((b,k)=>mark(b,markOf(b.dataset.ti!=null?+b.dataset.ti:k))))}
  function ckPaintAll(){try{dedPaint()}catch(e){globalThis.__el&&globalThis.__el(e)}try{gridPaint()}catch(e){globalThis.__el&&globalThis.__el(e)}}
  window.ckPaintAll=ckPaintAll;
  let last='';setInterval(()=>{const k=JSON.stringify(S.ck||{})+'|'+document.querySelectorAll('.row > .rl,.orb-trk > *').length+'|'+document.querySelectorAll('.row > .rl:not([data-ck]),.orb-trk > :not([data-ck])').length;if(k!==last){last=k;ckPaintAll()}},400);
  const css=document.createElement('style');css.textContent=`
.ded-ck{margin:10px 0 2px}
.row > .rl[data-ck] .nm{box-shadow:inset 2px 0 0 #FF6A1F;padding-left:6px}
.orb-trk > [data-ck]{box-shadow:inset 0 -2px 0 #FF6A1F}`;
  document.head.appendChild(css);
})();

