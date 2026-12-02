/* ================= (v360) every card's drag handle (⠿) looks the same as the pattern card's: no fill, a thin line, light dots.
   Some cards had their own (white fill, lighter, a dark one on the live card that hardly showed). The dots look keeps its own. ================= */
(()=>{const st=document.createElement('style');st.textContent=`
body:not(.look-dots) :is(#panes,#fullHost) .card .cap .grab{border-radius:0!important;background:none!important;box-shadow:inset 0 0 0 1px #2F3034!important;color:#E8E6DC!important;opacity:1!important}
/* the live card is drawn inverted (a light card with invert(1)): the same handle in the colours that invert to it */
body:not(.look-dots) :is(#panes,#fullHost) .card[data-card="perform"] .cap .grab{box-shadow:inset 0 0 0 1px #D0CFCB!important;color:#171923!important}`;
document.head.appendChild(st)})();
