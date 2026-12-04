/* ================= (v395) the knobs, tidied: one BLONDA ring everywhere =================
   The synth editor's knobs (and the other big ones made the same way, .rk) lose the black cap and pointer and become the
   same ring as the rest of the studio: a thin track, the value as a rounded arc (yellow while you turn it) and the value
   under it in BLONDA Linje. The small rings get a little more room for their value. */
(()=>{const st=document.createElement('style');st.textContent=`
body .rk .cap{fill:transparent!important;stroke:none!important}
body .rk .ptr{display:none!important}
html body .rk svg path.tr{stroke:rgba(236,234,227,.16)!important;fill:none!important;stroke-width:4!important;stroke-linecap:round}
body .rk .vl{stroke:#ECEAE3!important;stroke-width:4!important;stroke-linecap:round}
body .rk:active .vl,body .rk.drag .vl,body .rk.active .vl{stroke:#F2C318!important}
body .rk b{font:400 15px/1.1 var(--f-linje,'BLONDA Linje'),var(--f-mono)!important;letter-spacing:-.02em!important}
body .rk b sup{font:500 8px var(--f-mono)!important;opacity:.55;margin-left:1px}
body .rk small{font:500 9px var(--f-mono)!important;letter-spacing:.06em!important;opacity:.55}
body .knob .kv{font-size:9.5px!important;letter-spacing:-.04em!important}
body .knob .face{transition:filter .15s}
body .knob:active .face{filter:drop-shadow(0 0 6px rgba(242,195,24,.35))}
/* (v396) every full screen fills the whole screen under the top menu (the menu stays) */
#fullHost{padding:0 env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)!important}
#fullHost>.card{width:100%!important;max-width:none!important;height:100%!important;max-height:100%!important;border-radius:0!important;border-left:0!important;border-right:0!important;border-bottom:0!important}
#mxBtn.on{color:#F2C318}
/* (v400) a full screen is solid and holds its own scrolling: pulling it down no longer shows the modules (and their dotted column lines) behind */
#fullHost{background:#111211!important;overscroll-behavior:contain}
#fullHost>.card{overscroll-behavior:contain}
html:has(#fullHost>.card),html:has(#fullHost>.card) body{overscroll-behavior:none}`;document.head.appendChild(st);
  /* (v396) the mixer button beside the master deck's: opens the mixer in full screen, a second press closes it */
  const b=document.getElementById('mxBtn');if(!b)return;
  b.onclick=e=>{e.stopPropagation();const fh=document.getElementById('fullHost'),inFull=fh&&fh.querySelector('.card.mixer');const c=document.querySelector('.card.mixer');if(!c)return;const f=c.querySelector('.cfull');if(inFull){if(f)f.click();return}
    const other=fh&&fh.classList.contains('show')&&fh.querySelector('.card .cfull');if(other)other.click();setTimeout(()=>{const f2=document.querySelector('.card.mixer .cfull');if(f2)f2.click()},other?60:0)};
  setInterval(()=>{const fh=document.getElementById('fullHost');b.classList.toggle('on',!!(fh&&fh.querySelector('.card.mixer')))},300)})();
