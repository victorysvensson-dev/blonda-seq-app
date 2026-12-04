/* ================= (v388) the mixer, tidied =================
   - the master is always the last thing at the right edge: nothing scrolls out beside it any more (the soft fade and the extra
     space on narrow cards let channels show to the right of the master).
   - while the Starter is off its layer strips fold away: only its "total" strip stays (it opens again when the Starter plays),
     so the row is shorter and, in full screen, usually fits without scrolling.
   - full screen: the strips share the width evenly and get narrower before the row has to scroll. */
(()=>{const mx=document.getElementById('mx');if(!mx)return;const card=mx.closest('.card'),wrap=mx.closest('.mx-wrap');if(!card||!wrap)return;
  const st=document.createElement('style');st.textContent=`
.card.mixer .mx-wrap{-webkit-mask-image:none!important;mask-image:none!important;padding-right:0!important;margin-right:0}
.card.mixer .mx>.ms.master{right:0;margin-left:8px}
.card.mixer.sx-off .mx>.ms.sx:not(.sx-all){display:none}
.card.mixer.sx-off .mx>.ms.sx-all .nm span{font-size:0}
.card.mixer.sx-off .mx>.ms.sx-all .nm span::after{content:"starter";font-size:9.5px}
.fullhost .card.mixer .mx>.ms{min-width:48px}
.fullhost .card.mixer .mx>.ms-sep{flex:0 0 12px}
.fullhost .card.mixer .ms .mlab{font-size:9px;letter-spacing:0;padding:5px 1px;text-overflow:clip}
.card.mixer.sx-off .mx>.ms.sx-all .mlab{font-size:0}
.card.mixer.sx-off .mx>.ms.sx-all .mlab::after{content:"starter";font-size:9px}`;
  document.head.appendChild(st);
  let last=null;const tick=()=>{const S=window.__seq&&window.__seq.S,on=!!(S&&S.stx&&S.stx.on);if(on!==last){last=on;card.classList.toggle('sx-off',!on);wrap.dispatchEvent(new Event('scroll'))}};
  setInterval(tick,400);tick()})();
