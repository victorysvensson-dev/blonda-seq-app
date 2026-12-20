/* ================= (v514) Which synth you are playing. Victory: "när man spelar i pianot på bass i synths … så ser man inte att
   det är den man spelar". A note from the piano / the computer keys only flashed the track for a tenth of a second (124's hit),
   and in simple mode not even that showed. Now, while a key is held, that track is marked where it is shown: its row in the
   synths and pattern cards (the name filled with the track's colour) and its button in the synth card's track strip – in simple
   and in motion alike (simple: flat, no glow). 140 counts the held keys per track in window.__liveHeld (on in the held-key
   path, off in off(), all off on allOff); here a light loop paints the classes, only when something changed.
   Connections: looks only (no sound, nothing saved). Notes from the sequencer keep their own flash (124). ================= */
(()=>{const st=document.createElement('style');st.textContent=`
.row.live-k .rl{background:var(--tc)!important;color:#141516!important}
.row.live-k .rl::before{background:#141516!important;box-shadow:none!important}
.row.live-k .rl *{color:inherit!important}
#synSeg button.live-k{box-shadow:inset 0 -3px 0 var(--tc,#F2C318)!important}
body.vis-motion .row.live-k .rl{box-shadow:0 0 14px -4px var(--tc)}`;document.head.appendChild(st);
  let last='';
  function tick(){const H=window.__liveHeld||{},on=[];for(const k in H)if(H[k]>0)on.push(+k);const sig=on.join(',');
    if(sig!==last){last=sig;const set=new Set(on);
      (typeof TRACKS!=='undefined'?TRACKS:[]).forEach((t,i)=>{const rw=typeof trkRowEl==='function'?trkRowEl(i):null;if(rw)rw.classList.toggle('live-k',set.has(i))});
      document.querySelectorAll('#synSeg button[data-ti]').forEach(b=>{const i=+b.dataset.ti;b.classList.toggle('live-k',set.has(i));if(set.has(i)&&typeof TRACKS!=='undefined'&&TRACKS[i])b.style.setProperty('--tc',TRACKS[i].hex||'#F2C318')})}
    requestAnimationFrame(tick)}
  requestAnimationFrame(tick)})();
