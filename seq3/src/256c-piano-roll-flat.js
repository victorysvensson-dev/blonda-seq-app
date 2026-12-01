
/* ================= (v348) the piano roll in the BLONDA look, and easier to reach =================
   The roll kept the old glass sheet (blur, a coloured glow, round pills). Now it is the same flat dark surface as the rest:
   square, one hairline, mono captions, light grey for what is on (colour only on the track dots and the notes).
   Ways in: "roll" in the header (next to lib), "roll" on the keyboard's bar (the keyboard's track), and P on the
   computer keyboard (when the keyboard is closed; P again or Esc closes it). */
(function(){const st=document.createElement('style');st.textContent=`#roll{background:#17181A;-webkit-backdrop-filter:none;backdrop-filter:none;border-radius:0;box-shadow:0 -1px 0 #2A2B2D,0 -18px 40px rgba(0,0,0,.45);padding-top:12px}#roll::before{display:none}#roll .roll-h{padding-bottom:12px;margin-bottom:10px;border-bottom:1px solid #2A2B2D}#roll .roll-title span{font:300 28px/1 var(--f-linje);letter-spacing:0}#roll .roll-title small{font:500 9.5px var(--f-mono);letter-spacing:.04em;color:rgba(232,230,220,.4)}#roll .rbtn{width:34px;height:34px;border-radius:0;background:#1C1E20;box-shadow:inset 0 0 0 1px #2E3032}#roll .rbtn:hover{background:#232528}#roll .rbtn:active{transform:none;background:#2A2C2F}#roll .rbtn i{border-radius:50%}#roll #rollClose{background:#E8E6DC;color:#141516;box-shadow:none}#roll #rollClose:hover{background:#fff}.playing #rollPlay{background:#F2C318;color:#141516;box-shadow:none}.recording #rollRec{background:#E8E6DC}#roll .roll-trk{gap:0;box-shadow:inset 0 0 0 1px #2E3032;width:auto}#roll .rtk{height:30px;padding:0 12px 0 10px;border-radius:0;background:transparent;font:500 10.5px var(--f-mono);letter-spacing:.04em;color:rgba(232,230,220,.6)}#roll .rtk:hover{color:#E8E6DC}#roll .rtk.on{background:#E8E6DC;color:#141516}#roll .rtk.on i{background:var(--c)}#roll .rtk i{width:8px;height:8px}#roll .roll-main,#roll .roll-vel{border-radius:0;background:#141517;box-shadow:inset 0 0 0 1px #2A2B2D}#roll .roll-lab{font:500 9px var(--f-mono);letter-spacing:.06em;color:rgba(232,230,220,.4)}#roll .roll-tools{gap:4px}#roll .rchip{height:30px;padding:0 12px;border-radius:0;background:#1C1E20;box-shadow:inset 0 0 0 1px #2E3032;font:500 10.5px var(--f-mono);letter-spacing:.04em;color:rgba(232,230,220,.75)}#roll .rchip:hover{background:#232528;color:#E8E6DC}#roll .rchip:active{transform:none}#roll .rchip.on{background:#E8E6DC;color:#141516;box-shadow:none}#roll .rchip.glide{box-shadow:inset 0 0 0 1px var(--rc);color:var(--rc);background:#1C1E20}#roll .roll-tools .seg{border-radius:0;background:#1C1E20;box-shadow:inset 0 0 0 1px #2E3032;padding:0}#roll .roll-tools .seg button{height:30px;border-radius:0;padding:0 12px;font:500 10.5px var(--f-mono)}#roll .roll-tools .seg button.on{background:#E8E6DC;color:#141516}
@media (min-width:720px){#roll{left:max(12px,env(safe-area-inset-left,0px));right:max(12px,env(safe-area-inset-right,0px))}}`;document.head.appendChild(st);
  const go=()=>{if(!window.openRoll)return;if(window.rollIsOpen&&rollIsOpen()){closeRoll();return}
    const kbOpen=window.__kb&&__kb.isOpen&&__kb.isOpen();let ti=-1;
    if(kbOpen){const b=document.querySelector('#kbTrk button.on');if(b&&b.dataset.i!=null)ti=+b.dataset.i}
    /* openRoll itself falls back to the selected synth track (or lead) when ti is not a synth track */
    openRoll(ti)};
  const b1=document.getElementById('rollBtn');if(b1)b1.onclick=go;
  const b2=document.getElementById('kbRoll');if(b2)b2.onclick=go;
  document.addEventListener('keydown',e=>{if(e.key.toLowerCase()!=='p'||e.metaKey||e.ctrlKey||e.altKey||e.repeat)return;const tg=e.target;
    if(tg&&(tg.tagName==='INPUT'||tg.tagName==='TEXTAREA'||tg.tagName==='SELECT'||tg.isContentEditable))return;
    if(window.__kb&&__kb.isOpen&&__kb.isOpen())return;   /* the open keyboard plays P as a note */
    {const ae=document.activeElement;if(ae&&ae!==document.body&&ae.tagName!=='BUTTON'&&ae.tabIndex>=0)return}   /* a focused editor (the tracker) types P itself */
    e.preventDefault();go()});
})();
