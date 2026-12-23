/* ================= (v541) RESIZE OBSERVERS A FRAME LATER. Safari reports "ResizeObserver loop completed with undelivered
   notifications" (it showed as a BLONDA fel bar over the mixer) when an observer's callback changes the size of something that
   is observed in the same frame – here many do (the mixer's columns, the cards, the tracker, the header all measure and then
   resize). The cause is that the callbacks run inside the layout pass; this runs every observer's callback in the next animation
   frame instead (the entries of one frame together), so a resize made by a callback is simply seen in the next frame – the loop
   can no longer happen. Every observer in the app goes through this (it is set before any of them is made). ================= */
(()=>{const RO=window.ResizeObserver;if(!RO||RO.__blonda)return;
  class BRO extends RO{constructor(cb){let raf=0,q=[],self=null;super(es=>{for(const e of es)q.push(e);if(raf)return;raf=requestAnimationFrame(()=>{raf=0;const b=q;q=[];try{cb(b,self)}catch(e){globalThis.__el&&globalThis.__el(e)}})});self=this}}
  BRO.__blonda=1;window.ResizeObserver=BRO})();
