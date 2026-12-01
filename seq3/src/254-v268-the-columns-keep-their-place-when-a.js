/* ================= (v268) the columns keep their place when a card above changes height =================
   Chrome keeps what you look at in place when something above it grows or shrinks (scroll anchoring). Safari – and so the
   Mac, iPad and iPhone app – does not: a card higher up that changed height (when the sound starts, a meter or a text that
   appears …) pushed everything below it down, so the bottom of a column slid out of view. Here the same thing is done by
   hand, only where the browser does not do it itself. ================= */
(()=>{try{if(window.CSS&&CSS.supports&&CSS.supports('overflow-anchor','auto'))return;const panes=document.getElementById('panes');if(!panes||!window.ResizeObserver)return;
  const A=new WeakMap();/* pane -> {el, off}: the first card that reaches into view and where its top was */
  const vis=c=>c.getClientRects().length>0;
  /* (v353) where a card sits is measured from the column's first element, not from the screen: on the iPad the scrolling
     runs outside the page, so screen positions already include a scroll the page has not heard about yet – measured from the
     screen, your own scroll looked like a card moving, and was undone (the column jumped back up when the sound started or
     while it played). Measured inside the column, only a real change of height above moves anything. */
  const base=p=>{const f=p.firstElementChild;return f?f.getBoundingClientRect().top:p.getBoundingClientRect().top};
  const pick=p=>{const pt=p.getBoundingClientRect().top,b0=base(p);for(const c of p.children){if(!c.classList||!c.classList.contains('card')||!vis(c))continue;const r=c.getBoundingClientRect();if(r.bottom>pt+1){A.set(p,{el:c,at:r.top-b0});return}}A.delete(p)};
  /* while a finger is on a column, or it still glides, the page leaves its scroll alone */
  const T=new WeakMap(),touching=p=>(T.get(p)||0)>performance.now();
  let busy=false;
  /* (v354) where you put the column yourself. When the cards are drawn anew (the pattern changes, e.g. when play starts the
     chain from A) the iPad can show the column a moment shorter than it is; standing at the bottom, the browser then has to move
     the scroll up, and it stayed there when the cards were back at full height. Such a forced move is not taken as where you
     want to be: once the column is long enough again it goes back (for a short while – after that the shorter column counts). */
  const WANT=new WeakMap(),CL=new WeakMap(),maxOf=p=>Math.max(0,p.scrollHeight-p.clientHeight);
  const fix=p=>{if(touching(p)){pick(p);return}const a=A.get(p);let d=0;if(a&&a.el.isConnected&&a.el.parentElement===p&&p.scrollTop>0)d=a.el.getBoundingClientRect().top-base(p)-a.at;
    const now=performance.now(),st=p.scrollTop,ww=WANT.get(p);
    /* only a column the browser itself pushed up a moment ago goes back; anything else starts from where it is
       (on the iPad a scroll the page has not heard about yet must never be undone) */
    const dd=Math.abs(d)>.5?d:0,back=ww!=null&&ww>st+.5&&now-(CL.get(p)||-1e9)<1200;let w=(back?ww:st)+dd;
    const t=Math.min(w,maxOf(p));if(Math.abs(t-p.scrollTop)>.5){busy=true;p.scrollTop=t;OWN.set(p,p.scrollTop);busy=false}
    /* the browser's own scroll event may still be on its way: a place above where the column now is is kept until that is known */
    WANT.set(p,!back&&ww!=null&&ww>st+.5?ww+dd:w);pick(p)};
  const OWN=new WeakMap();/* the scroll the page set itself – its scroll event comes later and is not a finger */
  const ro=new ResizeObserver(es=>{const ps=new Set();es.forEach(e=>{const p=e.target.parentElement;if(p&&p.parentElement===panes)ps.add(p)});ps.forEach(fix)});
  const seen=new WeakSet();
  const watch=()=>{panes.querySelectorAll(':scope>.pane').forEach(p=>{if(!seen.has(p)){seen.add(p);pick(p)}
    p.querySelectorAll(':scope>.card').forEach(c=>{if(!seen.has(c)){seen.add(c);ro.observe(c)}})})};
  /* where you are: noted on every scroll of a column (one listener for all of them, so a column added later counts too) */
  document.addEventListener('scroll',e=>{const p=e.target;if(!busy&&p&&p.parentElement===panes){const mine=OWN.has(p)&&Math.abs(p.scrollTop-OWN.get(p))<1;OWN.delete(p);if(!mine){const w=WANT.get(p),st=p.scrollTop;
      /* a move with no hand on that column (finger, wheel, keys, its rail, or the app jumping to a card) and upwards is the
         browser's own: the column got shorter for a moment. Not where you want to be. */
      if(yours(p)){WANT.set(p,st);CL.delete(p);if(!touch.has(p))T.set(p,Math.max(T.get(p)||0,performance.now()+(TOUCHED.has(p)?250:0)))}
      else if(w!=null&&st<w-1){if(!CL.has(p)||performance.now()-CL.get(p)>1200)CL.set(p,performance.now());requestAnimationFrame(()=>fix(p))}else WANT.set(p,st)}pick(p)}},{passive:true,capture:true});
  const touch=new Set(),TOUCHED=new WeakSet(),paneOf=e=>{let x=e.target;while(x&&x.parentElement!==panes)x=x.parentElement;return x};
  const IN=new WeakMap();let APP=-1e9;const hand=e=>{const p=paneOf(e);if(p)IN.set(p,performance.now())};
  const yours=p=>touch.has(p)||touching(p)||performance.now()-(IN.get(p)||-1e9)<700||performance.now()-APP<1000;
  ['wheel','pointerdown','keydown'].forEach(t=>document.addEventListener(t,e=>{if(e.target&&e.target.closest&&e.target.closest('.srail'))APP=performance.now();else hand(e)},{passive:true,capture:true}));
  document.addEventListener('pointermove',e=>{if(e.buttons&&e.target&&e.target.closest&&e.target.closest('.srail'))APP=performance.now()},{passive:true,capture:true});
  {const siv=Element.prototype.scrollIntoView;Element.prototype.scrollIntoView=function(...a){APP=performance.now();return siv.apply(this,a)}}
  document.addEventListener('touchstart',e=>{const p=paneOf(e);if(p){touch.add(p);TOUCHED.add(p);T.set(p,Infinity)}},{passive:true,capture:true});
  const lift=e=>{if(e.touches&&e.touches.length)return;touch.forEach(p=>{T.set(p,performance.now()+250);pick(p)});touch.clear()};
  document.addEventListener('touchend',lift,{passive:true,capture:true});document.addEventListener('touchcancel',lift,{passive:true,capture:true});
  watch();new MutationObserver(()=>{watch();panes.querySelectorAll(':scope>.pane').forEach(pick)}).observe(panes,{childList:true,subtree:false});
  panes.querySelectorAll(':scope>.pane').forEach(p=>new MutationObserver(()=>{watch();pick(p)}).observe(p,{childList:true}));
  setTimeout(()=>{const x=panes.querySelector(':scope>.pane.extra');if(x&&!x.__anc){x.__anc=1;new MutationObserver(()=>{watch();pick(x)}).observe(x,{childList:true});watch()}},400)}catch(e){console.warn('anchor',e)}})();

