/* ================= (v363) the panels that still had the older glass look get the studio look, like the cards, the menu
   and the project view: one dark grey, square corners, one hairline, mono captions, light fill for what is on, yellow for
   the main action. The sample editor (with chop), the sound editor (double-tap a track), the step details, the library,
   the MIDI panel and the keyboard's frame. Only the studio look: the glas look keeps its glass, the dots look its own.
   The yellow master deck and the export box are yellow on purpose and stay. Nothing here changes what anything does. ================= */
(()=>{const st=document.createElement('style');st.textContent=`
body.look-studio{--fp-bg:#1C1E20;--fp-deep:#141517;--fp-l:#373738;--fp-l2:#4E4F52;--fp-f:#F5F5F2;--fp-m:rgba(245,245,242,.5);--fp-y:#F2C418;--fp-on:#E8E6DC}
/* ---- shared: square buttons with a hairline ---- */
body.look-studio :is(.sed-b,.ded-f button,.lib-tabs button,.lib-flt button,.lib-act>button,.sins-act button,.sins-seg button,.sins-cg button){
  border-radius:0!important;background:transparent!important;color:var(--fp-f)!important;box-shadow:inset 0 0 0 1px var(--fp-l)!important;font-family:var(--f-mono)!important;font-weight:500}
body.look-studio :is(.sed-b,.ded-f button,.lib-tabs button,.lib-flt button,.lib-act>button,.sins-act button,.sins-seg button,.sins-cg button):hover{box-shadow:inset 0 0 0 1px var(--fp-l2)!important;background:rgba(255,255,255,.03)!important}
body.look-studio :is(.sed-b.tog.on,.lib-tabs button.cur,.lib-flt button.on,.sins-seg button.on,.sins-act button.on){background:var(--fp-on)!important;color:#141516!important;box-shadow:none!important}
body.look-studio :is(.sed-b.big,.sed-b.ok,.lib-act>button:not(.sec)){background:var(--fp-y)!important;color:#111211!important;box-shadow:none!important}

/* ---- sample editor + chop ---- */
body.look-studio .sed{background:rgba(8,8,10,.45);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px)}
body.look-studio .sed-in{border-radius:0;background:var(--fp-bg);box-shadow:inset 0 0 0 1px var(--fp-l),0 30px 80px -20px rgba(0,0,0,.7);color:var(--fp-f);font-family:var(--f-mono)}
body.look-studio .sed-h .dot{border-radius:0;width:24px;height:24px}
body.look-studio .sed-t h3{font:500 15px var(--f-mono);letter-spacing:.02em}
body.look-studio .sed-t small{font-size:9.5px;letter-spacing:.06em;color:var(--fp-m);opacity:1}
body.look-studio .sed-x{border-radius:0;width:34px;height:34px;background:transparent;box-shadow:inset 0 0 0 1px var(--fp-l)}
body.look-studio .sed-wave,body.look-studio .sed-ov{border-radius:0;background:#0F1011;box-shadow:inset 0 0 0 1px var(--fp-l)}
body.look-studio .sed-read{font-size:10px;letter-spacing:.04em;color:var(--fp-m);opacity:1}
body.look-studio .sed-read b{color:var(--fp-f)}
body.look-studio .sed-b{height:36px;padding:0 12px;font-size:10.5px!important;letter-spacing:.04em}
body.look-studio .sed-b.tog.chop.on{background:var(--fp-y)!important;color:#111211!important;box-shadow:none!important}
body.look-studio .sed-k{border-color:var(--fp-l)}
body.look-studio .sed-cbar{border-radius:0;background:transparent;box-shadow:inset 0 0 0 1px var(--fp-l);padding:8px}
body.look-studio .sed-cl,body.look-studio .sed-ckh,body.look-studio .sed-ct{font-size:9.5px;letter-spacing:.12em;text-transform:lowercase;color:var(--fp-m);opacity:1}
body.look-studio .sed-pads{gap:6px}
body.look-studio .sed-pad{border-radius:0;background:#17181A;box-shadow:inset 0 0 0 1px var(--fp-l);color:var(--fp-f);font:500 12px var(--f-mono);transition:background .1s}
body.look-studio .sed-pad b{font-weight:500;left:9px;top:8px}
body.look-studio .sed-pad:hover{box-shadow:inset 0 0 0 1px var(--fp-l2)}
body.look-studio .sed-pad.hit,body.look-studio .sed-pad.lit{background:var(--fp-y);color:#111211;transform:none;box-shadow:none}
body.look-studio .sed-pad.off{opacity:.18}
body.look-studio .sed-sl label{font-size:10px;letter-spacing:.06em;color:var(--fp-m)}
body.look-studio .sed-sl input{accent-color:var(--fp-y)}
body.look-studio .sed-sl em{color:var(--fp-f)}
body.look-studio .sed-hint{font-size:9.5px;letter-spacing:.04em}
/* with chop's pads open the wave is lower, so the pads fit on the screen */
.sed-in:has(#sedPads:not([hidden])) .sed-wave{height:clamp(170px,30vh,340px)}

/* ---- sound editor (double-tap a track) ---- */
body.look-studio .dedScrim{background:rgba(8,8,10,.45);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px)}
body.look-studio .ded{border-radius:0;background:var(--fp-bg);-webkit-backdrop-filter:none;backdrop-filter:none;box-shadow:inset 0 0 0 1px var(--fp-l),0 30px 80px -20px rgba(0,0,0,.7);font-family:var(--f-mono)}
body.look-studio .ded-h .dot{border-radius:0;width:28px;height:28px;box-shadow:none}
body.look-studio .ded-h h3{font:500 18px var(--f-mono);letter-spacing:.02em}
body.look-studio .ded-h small,body.look-studio .ded-lab{font-size:9.5px;letter-spacing:.1em;color:var(--fp-m)}
body.look-studio .ded-lab{display:flex;align-items:center;gap:10px}
body.look-studio .ded-lab::after{content:"";flex:1;height:1px;background:var(--fp-l)}
body.look-studio .ded-h .x{border-radius:0;background:transparent;box-shadow:inset 0 0 0 1px var(--fp-l)}
body.look-studio .dmod{border-radius:0;background:transparent;box-shadow:inset 0 0 0 1px var(--fp-l)}
body.look-studio .dmod:active{transform:none;background:rgba(255,255,255,.05)}
body.look-studio .dmod b{font:500 12.5px var(--f-mono);letter-spacing:.02em}
body.look-studio .dmod::after{border-radius:0;background:var(--tc);opacity:.6}
body.look-studio .dmod.on{background:var(--fp-on);color:#141516;box-shadow:none}
body.look-studio .dmod.on::after{opacity:1}
body.look-studio .dmod.smp,body.look-studio .dmod.sedit{border:0;box-shadow:inset 0 0 0 1px var(--fp-l2);background:transparent}
body.look-studio .dmod.smp.on{background:var(--fp-on);box-shadow:none}
body.look-studio .ded-f button{height:38px;font-size:11px!important;letter-spacing:.04em}
body.look-studio .ded-f button.mute.on{background:#E5484D!important;color:#fff!important;box-shadow:none!important}

/* ---- step details ---- */
body.look-studio .sins{border-radius:0;background:var(--fp-bg);color:var(--fp-f);-webkit-backdrop-filter:none;backdrop-filter:none;box-shadow:inset 0 0 0 1px var(--fp-l),0 24px 60px -20px rgba(0,0,0,.75);font-family:var(--f-mono)}
body.look-studio .sins-h b{font:500 16px var(--f-mono);letter-spacing:.02em}
body.look-studio .sins-h small{color:var(--fp-m);font-size:10px}
body.look-studio .sins-h small::before{border-radius:0;box-shadow:none}
body.look-studio .sins-x{border-radius:0;background:transparent;box-shadow:inset 0 0 0 1px var(--fp-l);color:var(--fp-f)}
body.look-studio .sins-row{color:var(--fp-m);font-size:9.5px;letter-spacing:.08em;text-transform:lowercase}
body.look-studio .sins-row b{font:500 14px var(--f-mono);color:var(--fp-f)}
body.look-studio .sins-vel{border-radius:0;background:#141517 repeating-linear-gradient(90deg,transparent 0 9px,rgba(245,245,242,.07) 9px 10px);box-shadow:inset 0 0 0 1px var(--fp-l)}
body.look-studio .sins-vel i{box-shadow:inset -2px 0 0 var(--fp-f)}
body.look-studio .sins-o{background:#141517}
body.look-studio .sins-o i{box-shadow:none}
body.look-studio .sins-o::after{background:rgba(245,245,242,.35)}
body.look-studio .sins-seg{gap:4px;padding:0;border-radius:0;background:transparent}
body.look-studio .sins-seg button{padding:0;height:30px;font-size:10.5px}
body.look-studio .sins-act button{height:32px;padding:0 11px;font-size:10.5px}
body.look-studio .sins-cg button{height:28px;font-size:10px}
body.look-studio .sins-cg button.on{background:var(--tc)!important;color:#111211!important;box-shadow:none!important}

/* ---- library ---- */
body.look-studio .lib{--lg:#F2C418;background:#141517;-webkit-backdrop-filter:none;backdrop-filter:none;font-family:var(--f-mono)}
body.look-studio .lib.drop::after{border-radius:0;border-width:1px;font:500 14px var(--f-mono);background:rgba(242,196,24,.05)}
body.look-studio .lib-top h2{font:500 12px var(--f-mono);letter-spacing:.1em;text-transform:lowercase;color:var(--fp-m);align-items:center}
body.look-studio .lib-top h2 small{font-size:9.5px;letter-spacing:.1em}
body.look-studio .lib-top .pj-pill{height:36px;border-radius:0;padding:0 13px;font:500 11px var(--f-mono);letter-spacing:.04em;text-transform:lowercase;background:transparent;color:var(--fp-f);box-shadow:inset 0 0 0 1px var(--fp-l)}
body.look-studio .lib-top .pj-pill:hover{box-shadow:inset 0 0 0 1px var(--fp-l2)}
body.look-studio .lib-top .pj-pill.x{width:36px;padding:0}
body.look-studio .sync{border-radius:0;height:36px;background:transparent;box-shadow:inset 0 0 0 1px var(--fp-l)}
body.look-studio .sync.on i{box-shadow:none}
body.look-studio .lib-tabs{gap:4px;padding:0;border-radius:0;background:transparent}
body.look-studio .lib-tabs button{height:34px;font-size:11px!important;letter-spacing:.04em}
body.look-studio .lib-flt button{height:28px;font-size:10px!important;color:var(--fp-m)!important}
body.look-studio .lib-flt button.on{color:#141516!important}
body.look-studio .lib-flt i{background:var(--fp-l)}
body.look-studio .lib-grid{gap:8px}
body.look-studio #lib .st{border-radius:0;background:var(--fp-bg);box-shadow:inset 0 0 0 1px var(--fp-l)}
body.look-studio #lib .st.hl{box-shadow:inset 0 0 0 1px var(--fp-y)}
body.look-studio #lib .st .wv{border-radius:0;background:#0F1011}
body.look-studio #lib .st .wv .pl{border-radius:0;background:var(--fp-on)}
body.look-studio #lib .st .nm{font:500 12px var(--f-mono);letter-spacing:.02em}
body.look-studio #lib .st .ch button{border-radius:0;background:transparent;box-shadow:inset 0 0 0 1px var(--fp-l);color:var(--fp-f)}
body.look-studio #lib .st .ch button.on{background:var(--fp-on);color:#141516;box-shadow:none}
body.look-studio #lib .st .ch button.go{background:var(--fp-y);color:#111211;box-shadow:none}
body.look-studio #lib .st .ch .bars{box-shadow:none}
body.look-studio #lib .st .ch .bars.on{background:transparent;box-shadow:inset 0 0 0 1px var(--fp-l2);color:var(--fp-f)}
body.look-studio #lib .st .ch .chopb{border:0!important;box-shadow:inset 0 0 0 1px rgba(242,196,24,.55)!important;color:var(--fp-y)}
body.look-studio #lib .st .ch .del.warn{background:rgba(229,72,77,.25)}

/* ---- MIDI panel ---- */
body.look-studio .mp{border-radius:0;background:var(--fp-bg);-webkit-backdrop-filter:none;backdrop-filter:none;box-shadow:inset 0 0 0 1px var(--fp-l),0 24px 60px -20px rgba(0,0,0,.7)}
body.look-studio .mp h3{font:500 12px var(--f-mono);letter-spacing:.1em;text-transform:lowercase;color:var(--fp-m)}
body.look-studio .mp h3 button{border-radius:0;background:transparent;box-shadow:inset 0 0 0 1px var(--fp-l);width:32px;height:32px}
body.look-studio .mp select{border-radius:0;background-color:#141517;box-shadow:inset 0 0 0 1px var(--fp-l)}
body.look-studio .mp .tg{border-bottom-color:var(--fp-l)}
body.look-studio .mp .tg i{border-radius:0}
body.look-studio .mp .tg i::after{border-radius:0}
body.look-studio .mp .tg.on i{background:var(--fp-y)}
body.look-studio .mp .note{border-radius:0;background:transparent;box-shadow:inset 0 0 0 1px var(--fp-l)}
body.look-studio .mp > .st{box-shadow:inset 0 0 0 1px var(--fp-l);border-radius:0}

/* ---- the keyboard's frame ---- */
body.look-studio .kb{border-radius:0}
body.look-studio .kb.sc .kk{border-radius:0}

/* ---- toasts: square like everything around them ---- */
body.look-studio .toast{border-radius:0;font-family:var(--f-mono)}`;
document.head.appendChild(st)})();
