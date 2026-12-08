/* ================= (v388) the mixer, tidied =================
   - the master is always the last thing at the right edge: nothing scrolls out beside it any more (the soft fade and the extra
     space on narrow cards let channels show to the right of the master).
   - while the Starter is off its layer strips fold away: only its "total" strip stays (it opens again when the Starter plays),
     so the row is shorter and, in full screen, usually fits without scrolling.
   - (v389) zoom: the zoom button in the card's header (1x, 1.25x, 1.5x, 1.75x) or a two-finger pinch on the desk makes the
     channels bigger; the row scrolls. Kept on the device, not in the project.
   - (v391) full screen fills the whole screen under the top menu (no margin round the card).
   - full screen: the strips share the width evenly and get narrower before the row has to scroll. */
(()=>{const mx=document.getElementById('mx');if(!mx)return;const card=mx.closest('.card'),wrap=mx.closest('.mx-wrap');if(!card||!wrap)return;
  const st=document.createElement('style');st.textContent=`
.card.mixer .mx-wrap{-webkit-mask-image:none!important;mask-image:none!important;padding-right:0!important;margin-right:0}
.card.mixer .mx>.ms.master{right:0;margin-left:8px}
.card.mixer .mx-wrap.ovf .mx>.ms.master{box-shadow:-16px 0 0 #121215,-24px 0 14px -6px rgba(0,0,0,.55)}
body .card.mixer .mx-wrap.ovf .mx>.ms.master,body :is(#panes,#fullHost,.daw .dw-slot,.daw .dw-cl) .card.mixer .mx-wrap.ovf .mx>.ms.master{box-shadow:inset 1px 0 0 var(--dk-line,#333),-16px 0 0 var(--dk-solid,#121215),-26px 0 14px -6px rgba(0,0,0,.5)!important}
.card.mixer.sx-off .mx>.ms.sx:not(.sx-all){display:none}
.card.mixer.sx-off .mx>.ms.sx-all .nm span{font-size:0}
.card.mixer.sx-off .mx>.ms.sx-all .nm span::after{content:"starter";font-size:9.5px}
#fullHost:has(>.card.mixer){padding:0 env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)!important}
#fullHost>.card.mixer{width:100%!important;max-width:none!important;height:100%;max-height:100%;border-radius:0!important;border-left:0!important;border-right:0!important;border-bottom:0!important}
.fullhost .card.mixer .mx>.ms{min-width:54px}
.fullhost .card.mixer .mx{gap:4px}
.fullhost .card.mixer .mx>.ms{display:flex;flex-direction:column;gap:5px}
.fullhost .card.mixer .mx>.ms>.fxz{flex:0 0 calc(clamp(39px,calc(100vh - 780px),79px));overflow:hidden}
#fullHost>.card.mixer{display:flex;flex-direction:column}
#fullHost>.card.mixer>.mx-wrap{flex:1 1 0;min-height:0;display:flex}
#fullHost>.card.mixer>.mx-wrap>.mx{flex:1 0 auto;align-items:stretch}
.fullhost .card.mixer .mx>.ms:not(:has(>.fxz)){justify-content:flex-end}
.fullhost .card.mixer .mx>.ms>.fd{flex:1 1 0;min-height:120px}
.fullhost .card.mixer .mx>.ms-sep{flex:0 0 12px}
.card.mixer .mx{zoom:var(--mxz,1)}
.card.mixer .mxz{min-width:44px;font-variant-numeric:tabular-nums}
.fullhost .card.mixer .ms .mlab{font-size:9px;letter-spacing:0;padding:5px 1px;text-overflow:clip}
.card.mixer.sx-off .mx>.ms.sx-all .mlab{font-size:0}
.card.mixer.sx-off .mx>.ms.sx-all .mlab::after{content:"starter";font-size:9px}`;
  document.head.appendChild(st);
  let last=null;const tick=()=>{const S=window.__seq&&window.__seq.S,on=!!(S&&S.stx&&S.stx.on);if(on!==last){last=on;card.classList.toggle('sx-off',!on);wrap.dispatchEvent(new Event('scroll'))}};
  setInterval(tick,400);tick()
  /* zoom */
  const ZK='seq3-mxzoom',ZS=[1,1.25,1.5,1.75];let z=1;try{z=+localStorage.getItem(ZK)||1}catch(e){globalThis.__el&&globalThis.__el(e)}
  let zb=null;const setZ=(v,keep)=>{z=Math.round(Math.min(1.75,Math.max(1,v))*100)/100;card.style.setProperty('--mxz',z);if(zb)zb.textContent=(Math.round(z*100)/100)+'×';
    if(!keep)try{localStorage.setItem(ZK,z)}catch(e){globalThis.__el&&globalThis.__el(e)}wrap.dispatchEvent(new Event('scroll'))};
  const addZ=()=>{const box=card.querySelector('.cap .cbtns');if(!box||box.querySelector('.mxz'))return;zb=document.createElement('button');zb.className='kit-cap mxz';zb.title='Zoom: bigger channels (or pinch with two fingers)';
    zb.onclick=e=>{e.stopPropagation();const i=ZS.findIndex(x=>x>=z-.01);setZ(ZS[(i+1)%ZS.length])};box.insertBefore(zb,box.firstChild);setZ(z,true)};
  addZ();setInterval(addZ,1500);setZ(z,true);
  let pd=0,pz=1;const dist=t=>Math.hypot(t[0].clientX-t[1].clientX,t[0].clientY-t[1].clientY);
  /* (v435) a pinch is two fingers that both started on the desk, and not on a fader, pan or knob: a finger on the piano (or on
     another fader) is not half a pinch any more – before, holding a key and moving a fader zoomed and dropped the fader */
  const ctl=t=>!!(t.target&&t.target.closest&&t.target.closest('.fd,.pn,.mk,button'));
  const two=e=>{const t=e.targetTouches;return t.length===2&&!ctl(t[0])&&!ctl(t[1])?t:null};
  wrap.addEventListener('touchstart',e=>{const t=two(e);if(t){pd=dist(t);pz=z;window.__mxPinch=1}},{passive:true});
  wrap.addEventListener('touchmove',e=>{const t=pd&&two(e);if(t){e.preventDefault();setZ(pz*dist(t)/pd,true)}},{passive:false});
  wrap.addEventListener('touchend',e=>{if(pd&&e.targetTouches.length<2){pd=0;setZ(z)}if(e.targetTouches.length<2)window.__mxPinch=0},{passive:true});
  wrap.addEventListener('touchcancel',()=>{pd=0;window.__mxPinch=0},{passive:true});
  ['gesturestart','gesturechange'].forEach(t=>wrap.addEventListener(t,e=>e.preventDefault()))})();
