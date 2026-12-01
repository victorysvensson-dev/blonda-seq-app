/* ================= (v356) a column never moves by itself =================
   Standing at the bottom of a column, the column jumped up when play was pressed and while it played (iPad). A card drawn anew
   (the pattern changes when the chain starts from A, numbers and meters appear …) can make the column shorter for a moment;
   standing at the bottom, the browser then has to move the scroll up, and it stays there when the card is back at full height.
   Here a column can never become shorter than the part you see: an invisible marker lies at the bottom of what is in view, so
   the column's scroll length always reaches it, and the browser never has to move it. The marker follows only your own
   scrolling (finger, wheel, the rail, the app jumping to a card) and a change of the column's own height – nothing else moves it.
   Below the marker the column is as long as its cards: you can scroll down as far as there are cards. ================= */
(()=>{try{const panes=document.getElementById('panes');if(!panes)return;const st=document.createElement('style');
  st.textContent='#panes>.pane{position:relative}#panes>.pane>.pane-keep,#panes>.pane-keep{position:absolute;left:0;width:1px;height:1px;pointer-events:none;visibility:hidden}';document.head.appendChild(st);
  const M=new WeakMap();/* scroller -> its marker */
  const scrollers=()=>{const l=[...panes.querySelectorAll(':scope>.pane')].filter(p=>p.clientHeight>0);if(panes.scrollHeight>panes.clientHeight+1&&getComputedStyle(panes).overflowY!=='visible')l.push(panes);return l};
  const touch=new Set();
  const keep=p=>{let m=M.get(p);if(!m||m.parentElement!==p){m=document.createElement('i');m.className='pane-keep';m.setAttribute('aria-hidden','true');p.appendChild(m);M.set(p,m)}
    /* never past the column's own end: when iOS bounces beyond the bottom the view goes below the cards for a moment, and the
       marker following it there made the column longer each time (v356: you could scroll forever). The end is measured from
       the cards themselves (offsetTop/offsetHeight, not the screen), so it does not depend on the scroll. */
    let end=0;for(const c of (p===panes?panes.querySelectorAll(':scope>*,:scope>.pane>*'):p.children)){if(c===m||c.classList.contains('pane-keep')||!c.getClientRects().length||getComputedStyle(c).display==='contents')continue;end=Math.max(end,c.offsetTop+c.offsetHeight)}
    end+=parseFloat(getComputedStyle(p).paddingBottom)||0;
    const bottom=Math.min(p.scrollTop+p.clientHeight,Math.max(end,p.clientHeight));
    /* while a finger is on it (iOS may tell the page the scroll late) the marker only goes down; once let go it follows exactly */
    const was=parseFloat(m.style.top)||0,y=touch.has(p)?Math.max(was,bottom-1):bottom-1;if(Math.abs(y-was)>.5)m.style.top=y.toFixed(1)+'px'};
  const all=()=>scrollers().forEach(keep);
  document.addEventListener('scroll',e=>{const p=e.target;if(p&&(p===panes||p.parentElement===panes))keep(p)},{passive:true,capture:true});
  const paneOf=e=>{let x=e.target;while(x&&x!==panes&&x.parentElement!==panes)x=x.parentElement;return x&&(x===panes||x.classList.contains('pane'))?x:null};
  document.addEventListener('touchstart',e=>{const p=paneOf(e);if(p)touch.add(p)},{passive:true,capture:true});
  const lift=e=>{if(e.touches&&e.touches.length)return;const l=[...touch];touch.clear();setTimeout(()=>l.forEach(keep),400)};
  document.addEventListener('touchend',lift,{passive:true,capture:true});document.addEventListener('touchcancel',lift,{passive:true,capture:true});
  /* the column itself taller or shorter (window, keyboard, layout): the marker to the new bottom of the view */
  if(window.ResizeObserver){const ro=new ResizeObserver(all);const obs=()=>{ro.observe(panes);panes.querySelectorAll(':scope>.pane').forEach(p=>ro.observe(p))};obs();new MutationObserver(()=>{obs();all()}).observe(panes,{childList:true})}
  addEventListener('resize',all);setTimeout(all,300);setTimeout(all,1500)}catch(e){console.warn('keep',e)}})();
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
  const fix=p=>{const a=A.get(p);if(a&&a.el.isConnected&&a.el.parentElement===p&&!touching(p)&&p.scrollTop>0){const d=a.el.getBoundingClientRect().top-base(p)-a.at;if(Math.abs(d)>.5){busy=true;p.scrollTop+=d;OWN.set(p,p.scrollTop);busy=false}}pick(p)};
  const OWN=new WeakMap();/* the scroll the page set itself – its scroll event comes later and is not a finger */
  const ro=new ResizeObserver(es=>{const ps=new Set();es.forEach(e=>{const p=e.target.parentElement;if(p&&p.parentElement===panes)ps.add(p)});ps.forEach(fix)});
  const seen=new WeakSet();
  const watch=()=>{panes.querySelectorAll(':scope>.pane').forEach(p=>{if(!seen.has(p)){seen.add(p);pick(p)}
    p.querySelectorAll(':scope>.card').forEach(c=>{if(!seen.has(c)){seen.add(c);ro.observe(c)}})})};
  /* where you are: noted on every scroll of a column (one listener for all of them, so a column added later counts too) */
  document.addEventListener('scroll',e=>{const p=e.target;if(!busy&&p&&p.parentElement===panes){const mine=OWN.has(p)&&Math.abs(p.scrollTop-OWN.get(p))<1;OWN.delete(p);if(!mine&&!touch.has(p))T.set(p,Math.max(T.get(p)||0,performance.now()+(TOUCHED.has(p)?250:0)));pick(p)}},{passive:true,capture:true});
  const touch=new Set(),TOUCHED=new WeakSet(),paneOf=e=>{let x=e.target;while(x&&x.parentElement!==panes)x=x.parentElement;return x};
  document.addEventListener('touchstart',e=>{const p=paneOf(e);if(p){touch.add(p);TOUCHED.add(p);T.set(p,Infinity)}},{passive:true,capture:true});
  const lift=e=>{if(e.touches&&e.touches.length)return;touch.forEach(p=>{T.set(p,performance.now()+250);pick(p)});touch.clear()};
  document.addEventListener('touchend',lift,{passive:true,capture:true});document.addEventListener('touchcancel',lift,{passive:true,capture:true});
  watch();new MutationObserver(()=>{watch();panes.querySelectorAll(':scope>.pane').forEach(pick)}).observe(panes,{childList:true,subtree:false});
  panes.querySelectorAll(':scope>.pane').forEach(p=>new MutationObserver(()=>{watch();pick(p)}).observe(p,{childList:true}));
  setTimeout(()=>{const x=panes.querySelector(':scope>.pane.extra');if(x&&!x.__anc){x.__anc=1;new MutationObserver(()=>{watch();pick(x)}).observe(x,{childList:true});watch()}},400)}catch(e){console.warn('anchor',e)}})();

