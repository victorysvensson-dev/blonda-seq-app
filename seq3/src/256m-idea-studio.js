/* ================= (v386) IDEA IN THE STUDIO LOOK: the idea screen gets the same flat BLONDA look as the rest of the app (the
   sample editor, the project view, the cards): straight corners, flat dark panels with hairline edges (#1C1E20 / #373738), the
   BLONDA yellow as the one accent (it had its own orange), the mono type on the buttons, the dot type for numbers. The half and
   stutter pads lose their soft gradient and colours and light yellow while held; the play button is the yellow one. ================= */
(()=>{
  const st=document.createElement('style');st.id='duostudio';st.textContent=`
body.look-studio .duo.box{border-radius:0!important;background:#141517!important;box-shadow:inset 0 0 0 1px #373738,0 30px 80px -30px rgba(0,0,0,.8)!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important}
body.look-studio .duo.box.boxw.boxw>.d-panel,body.look-studio .duo>.d-panel{border-radius:0!important;background:#1C1E20!important;box-shadow:inset 0 0 0 1px #373738!important}
body.look-studio .duo .d-brand b{font:500 15px/1 var(--f-mono,monospace);letter-spacing:.02em}
body.look-studio .duo .d-brand span{color:#E9C54A}
body.look-studio .duo .d-brand small{font:500 9.5px/1 var(--f-mono,monospace);letter-spacing:.08em;color:rgba(245,245,242,.45)}
body.look-studio .duo :is(.d-chip,.d-big button,.d-mem button,.d-bot .u,.d-tempo button,.d-tempo .d-key2,.d-pre button,.d-pre b,.d-top button){border-radius:0!important;background:transparent!important;box-shadow:inset 0 0 0 1px #373738!important;color:#F5F5F2}
body.look-studio .duo :is(.d-chip,.d-big button,.d-mem button,.d-bot .u,.d-tempo button,.d-pre button,.d-top button):hover{box-shadow:inset 0 0 0 1px #4E4F52!important}
body.look-studio .duo .d-chip{font:500 10.5px/1 var(--f-mono,monospace)!important;letter-spacing:.02em}
body.look-studio .duo .d-chip.d-press,body.look-studio .duo .d-chip.d-flash{background:rgba(233,197,74,.12)!important;box-shadow:inset 0 0 0 1px #E9C54A!important}
body.look-studio .duo .d-chip:is(.off,.mut,.tom){box-shadow:inset 0 0 0 1px #2A2B2D!important;color:rgba(245,245,242,.4)}
body.look-studio .duo .d-big button{font:500 13px/1.2 var(--f-mono,monospace)!important;letter-spacing:.02em}
body.look-studio .duo .d-big button small{font:500 9.5px/1.2 var(--f-mono,monospace)!important;color:rgba(245,245,242,.45)}
body.look-studio .duo .d-big .idea{background:#E9C54A!important;color:#111211!important;box-shadow:none!important}
body.look-studio .duo .d-big .idea small{color:rgba(17,18,17,.6)!important}
body.look-studio .duo .d-big .idea:hover{background:#F2D160!important}
body.look-studio .duo .d-mem button b{font-family:var(--f-dot,monospace)}
body.look-studio .duo .d-play{background:#E9C54A!important;color:#111211!important;box-shadow:none!important}
body.look-studio .duo .d-fx{border-radius:0!important;background:#1C1E20!important;box-shadow:inset 0 0 0 1px #373738!important}   /* (the mask that cuts the ring out stays) */
body.look-studio .duo .d-fx b{font:500 12px/1 var(--f-mono,monospace)!important;color:#F5F5F2!important}
body.look-studio .duo .d-fx small{color:rgba(245,245,242,.45)!important}
body.look-studio .duo .d-fx.on,body.look-studio .duo .d-fx:active{background:#E9C54A!important;box-shadow:none!important}
body.look-studio .duo .d-fx.on :is(b,small),body.look-studio .duo .d-fx:active :is(b,small){color:#111211!important}
body.look-studio .duo .d-lb{font:500 9px/1 var(--f-mono,monospace);letter-spacing:.14em;color:rgba(245,245,242,.45)}
body.look-studio .duo .d-tempo .d-lk.d-on{background:#E9C54A!important;color:#111211!important}
body.look-studio .duo.box.trk .d-tb{background:rgba(233,197,74,.14)!important;color:#E9C54A!important;box-shadow:inset 0 0 0 1px #E9C54A!important}
body.look-studio .duo .d-oc{border-radius:0!important;background:#141517!important;box-shadow:inset 0 0 0 1px #2A2B2D!important}
body.look-studio .duo .d-om i.hot::after{background:radial-gradient(circle,#E9C54A 1.3px,transparent 1.6px) 0 50%/6px 6px repeat-x}
body.look-studio .duo .d-hint,body.look-studio .duo .d-foot{font-family:var(--f-mono,monospace)}`;
  document.head.appendChild(st);
})();
