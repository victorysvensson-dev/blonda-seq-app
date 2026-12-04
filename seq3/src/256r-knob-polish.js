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
body .knob:active .face{filter:drop-shadow(0 0 6px rgba(242,195,24,.35))}`;document.head.appendChild(st)})();
