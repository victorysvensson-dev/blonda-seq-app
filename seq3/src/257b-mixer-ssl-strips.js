/* ================= (v468) the full-screen mixer on the iPhone Duo (open): wider strips, knobs in SSL pairs =================
   On a large-format console (SSL 4000 / 9000) a channel's knobs sit two by two, each pair offset diagonally: one knob on the
   left, the next on the right a little lower, and so on down the strip. That uses the strip's width instead of its height.
   Here (touch screens up to 1000 px wide, or up to 760 px high, i.e. the Duo open either way round and phones held sideways):
   - every strip is wider (82 px) and its four knobs zig-zag in two columns, each knob half a knob lower than the one before,
     so the knob block is about half as tall and a whole channel – knobs, fx, fader, M / S, glitch, name – fits on the screen
     without scrolling down; the row still scrolls sideways when there are more channels than room.
   - the fader keeps at least 120 px; the effect slots keep their own (shorter) space.
   Thought through: CSS only, nothing saved, no sound; every strip kind has the same four knob places (tracks, Starter, voices,
   buses; loops and Orbit's sounds have four hidden ones), so the faders stay in line. iPad, Mac and the small mixer card are
   unchanged. The zoom button still scales on top of it. ================= */
(()=>{const st=document.createElement('style');st.textContent=`
@media (pointer:coarse) and (max-width:1000px),(pointer:coarse) and (max-height:760px){
  .fullhost .card.mixer .mx>.ms{min-width:82px}
  .fullhost .card.mixer .mx>.ms>.mks{display:grid;grid-template-columns:1fr 1fr;grid-auto-rows:27px;column-gap:0;row-gap:0;align-items:start;justify-items:center;gap:0;padding-bottom:8px}
  .fullhost .card.mixer .mx>.ms>.mks>.mk:nth-child(1){grid-column:1;grid-row:1/3}
  .fullhost .card.mixer .mx>.ms>.mks>.mk:nth-child(2){grid-column:2;grid-row:2/4}
  .fullhost .card.mixer .mx>.ms>.mks>.mk:nth-child(3){grid-column:1;grid-row:3/5}
  .fullhost .card.mixer .mx>.ms>.mks>.mk:nth-child(4){grid-column:2;grid-row:4/6}
  .fullhost .card.mixer .mx>.ms>.mks>.mk:nth-child(n+5){grid-column:auto;grid-row:auto}
  .fullhost .card.mixer .mx>.ms>.fxz{flex-basis:clamp(22px,calc(100vh - 740px),79px)}
}`;document.head.appendChild(st)})();
