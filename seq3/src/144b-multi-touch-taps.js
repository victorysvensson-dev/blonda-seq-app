/* ================= (v435) taps while another finger is down (multi-touch) =================
   iPad (WebKit) sends no "click" for a tap made while another finger is on the screen: holding a piano key (or a pad, a
   knob, a fader) and tapping a button with the other hand did nothing – e.g. changing the analog synth's waveform while
   playing. Every button in the app uses click, so this is fixed in one place instead of in every module:
   - each touch is followed from pointerdown to pointerup; when another finger was down at any moment during it and the
     finger did not move (under 10 px, under 600 ms), it is a tap, and a click is sent to what was tapped – the same click a
     single-finger tap gives, so every module's own handler runs (delegated handlers too, the click bubbles).
   - if the browser does send its own click as well (Chrome, Android, a Mac), that one is dropped, so nothing runs twice.
   - not for text fields and menus (they need the real focus), and not when the touch was a drag, a hold or a scroll.
   Thought through: knobs, faders, pads and the keyboard already follow each finger on their own (pointer events, 144's
   per-finger gate); only click needed this. Nothing in the project, the native engine, undo or the layouts changes.
   On a Mac with a mouse nothing changes (only touch pointers). */
(()=>{const T=new Map();let synth=null,pend=null;const SLOP=10,MAXT=600;
  const skip=el=>!el||!el.closest||!!el.closest('input,textarea,select,[contenteditable=""],[contenteditable="true"]');
  const others=id=>{for(const k of T.keys())if(k!==id)return true;return false};
  addEventListener('pointerdown',e=>{if(e.pointerType!=='touch'||e.__tg)return;const r={x:e.clientX,y:e.clientY,t:performance.now(),el:e.target,mv:false,multi:others(e.pointerId)};
    for(const o of T.values())o.multi=true;T.set(e.pointerId,r)},true);
  addEventListener('pointermove',e=>{const r=T.get(e.pointerId);if(!r||r.mv)return;if(Math.hypot(e.clientX-r.x,e.clientY-r.y)>SLOP)r.mv=true},true);
  const end=(e,cancel)=>{const r=T.get(e.pointerId);if(!r)return;T.delete(e.pointerId);
    if(!r.multi||r.mv||performance.now()-r.t>MAXT||skip(r.el)||!r.el.isConnected)return;
    if(!cancel&&Math.hypot(e.clientX-r.x,e.clientY-r.y)>SLOP)return;
    /* what is under the finger now must still be the thing that was touched (a list can have moved under it) */
    if(!cancel){const at=document.elementFromPoint(e.clientX,e.clientY);if(at&&at!==r.el&&!r.el.contains(at)&&!at.contains(r.el))return}
    /* wait a moment: if the browser clicks by itself in that time, it was enough; otherwise click for it */
    const el=r.el,p={el,done:false};pend=p;setTimeout(()=>{if(pend===p)pend=null;if(p.done||!el.isConnected)return;synth={el,t:performance.now()};
      const ev=new MouseEvent('click',{bubbles:true,cancelable:true,composed:true,view:window,clientX:r.x,clientY:r.y,detail:1});ev.__mt=1;el.dispatchEvent(ev)},40)};
  addEventListener('pointerup',e=>end(e,false),true);
  addEventListener('pointercancel',e=>end(e,true),true);
  /* the browser's own click after ours: drop it */
  const same=(el,t)=>t===el||el.contains(t)||(t&&t.contains&&t.contains(el));
  addEventListener('click',e=>{if(e.__mt)return;if(pend&&same(pend.el,e.target)){pend.done=true;pend=null;return}if(!synth)return;if(performance.now()-synth.t>500){synth=null;return}const el=synth.el;
    if(same(el,e.target)){e.stopImmediatePropagation();e.preventDefault();synth=null}},true);
  window.__mtTap={active:()=>T.size}})();
