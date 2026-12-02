/* ================= (v362) the project view in the same flat look as the menu and the cards: one dark grey, square
   corners, hairlines, mono captions, yellow only where it means something (the open project, the card in focus, the
   main button). The fan of cards and how it moves stay as they were. Also: the versions row, the "unsaved changes"
   question, the dot after the project name while something is unsaved, and toasts above the menu (a save pressed in
   the menu showed its toast behind it). ================= */
(()=>{const st=document.createElement('style');st.textContent=`
body #proj{--pf:#F5F5F2;--pm:rgba(245,245,242,.5);--pr:#373738;--pr2:#4E4F52;--pg2:#17181A;--pc:#1C1E20;--py:#F2C418;
  background:#141517;-webkit-backdrop-filter:none;backdrop-filter:none;color:var(--pf)}
body #proj *{font-family:var(--f-mono)}
body #proj::before{background-image:radial-gradient(rgba(245,245,242,.05) 1px,transparent 1.2px);background-size:24px 24px}
body #proj .pj-top h2{font:500 12px var(--f-mono);letter-spacing:.1em;text-transform:lowercase;color:var(--pm);align-items:center}
body #proj .pj-top h2 small{font-size:9.5px;letter-spacing:.12em;color:var(--pm);opacity:.8}
body #proj .pj-pill{height:36px;border-radius:0;padding:0 13px;font:500 11px var(--f-mono);letter-spacing:.04em;text-transform:lowercase;
  background:transparent;color:var(--pf);box-shadow:inset 0 0 0 1px var(--pr)}
body #proj .pj-pill:hover{box-shadow:inset 0 0 0 1px var(--pr2);background:rgba(255,255,255,.03)}
body #proj .pj-pill:active{transform:none;background:rgba(255,255,255,.06)}
body #proj .pj-pill svg{width:13px;height:13px;stroke-width:1.5}
body #proj .pj-pill.go{background:var(--py);color:#111211;box-shadow:none}
body #proj .pj-pill.go:hover{background:#FFD53A}
body #proj .pj-pill.warn{background:rgba(255,74,51,.12);color:#FF8A78;box-shadow:inset 0 0 0 1px rgba(255,90,70,.5)}
body #proj .pj-arc{border-color:var(--pr)}
body #proj .pj-arc i{background:var(--py);box-shadow:none;border-radius:0;width:6px;height:6px;margin-left:-3px;top:-3.5px}
body #proj .pj-card{border-radius:0;padding:14px;background:var(--pc);color:var(--pf);-webkit-backdrop-filter:none;backdrop-filter:none;
  box-shadow:inset 0 0 0 1px var(--pr),0 26px 50px -22px rgba(0,0,0,.8)}
body #proj .pj-card::before{left:-0px;top:-11px;width:42%;height:11px;border-radius:0;background:var(--pc);box-shadow:inset 1px 1px 0 var(--pr),inset -1px 0 0 var(--pr)}
body #proj .pj-card .pc-n{font:500 13px/1.25 var(--f-mono);letter-spacing:.02em}
body #proj .pj-card .pc-d{font-size:9.5px;letter-spacing:.06em;color:var(--pm);opacity:1}
body #proj .pj-card canvas{border-radius:0;opacity:.9}
body #proj .pj-card .pc-b b{font:300 34px var(--f-mono);letter-spacing:-.04em}
body #proj .pj-card .pc-b small{letter-spacing:.08em;color:var(--pm);opacity:1}
body #proj .pj-card .pc-now{width:auto;height:18px;border-radius:0;background:none;padding:0 0 0 6px;right:12px;top:13px}
body #proj .pj-card .pc-now::after{width:6px;height:6px;border-radius:50%;background:var(--py)}
body #proj .pj-card.focus{background:var(--pc);color:var(--pf);box-shadow:inset 0 0 0 1px var(--py),0 30px 60px -22px rgba(0,0,0,.85)}
body #proj .pj-card.focus::before{box-shadow:inset 1px 1px 0 var(--py),inset -1px 0 0 var(--py)}
body #proj .pj-card.focus .pc-b b{color:var(--py)}
body #proj .pj-card.focus .pc-now{background:none}body #proj .pj-card.focus .pc-now::after{background:var(--py)}
body #proj .pj-hint{font-size:9.5px;letter-spacing:.1em;color:var(--pm);text-transform:lowercase}
body #proj .pj-sheet{border-radius:0;background:var(--pc);box-shadow:inset 0 0 0 1px var(--pr);padding:16px 16px 12px}
body #proj .pj-name input{height:40px;box-sizing:border-box;padding:0 12px;border:0;border-radius:0;background:var(--pg2);box-shadow:inset 0 0 0 1px var(--pr);
  font:500 16px var(--f-mono);letter-spacing:.02em;color:var(--pf)}
body #proj .pj-name input:focus{box-shadow:inset 0 0 0 1px var(--pr2)}
body #proj .pj-meta{font-size:9.5px;letter-spacing:.08em;color:var(--pm);margin-top:8px}
body #proj .pj-meta.un{color:var(--py)}
body #proj .pj-acts{gap:6px;margin-top:12px}
body #proj .pj-vl{display:flex;align-items:center;gap:10px;font:500 9.5px var(--f-mono);letter-spacing:.14em;text-transform:lowercase;color:var(--pm);margin:16px 0 8px}
body #proj .pj-vl::after{content:"";flex:1;height:1px;background:var(--pr)}
.pj-vers{display:flex;gap:6px;overflow-x:auto;scrollbar-width:none;padding:1px}
.pj-vers::-webkit-scrollbar{display:none}
.pj-v{flex:none;display:inline-flex;align-items:center;gap:8px;height:36px;padding:0 6px 0 12px;border:0;border-radius:0;background:transparent;color:var(--pf,#F5F5F2);
  box-shadow:inset 0 0 0 1px var(--pr,#373738);font:500 11px var(--f-mono);cursor:pointer;transition:background .2s,box-shadow .2s}
.pj-v:hover{box-shadow:inset 0 0 0 1px var(--pr2,#4E4F52);background:rgba(255,255,255,.03)}
.pj-v b{font-weight:500;color:var(--py,#F2C418)}
.pj-v small{font-size:9.5px;letter-spacing:.04em;color:var(--pm,rgba(245,245,242,.5))}
.pj-v .x{font-style:normal;min-width:24px;height:24px;display:grid;place-items:center;color:var(--pm,rgba(245,245,242,.5));font-size:13px;padding:0 4px}
.pj-v .x:hover{color:var(--pf,#F5F5F2)}
.pj-v.warn{box-shadow:inset 0 0 0 1px rgba(255,90,70,.5)}.pj-v.warn .x{color:#FF8A78;font-size:10px}
.pj-v.add{padding:0 12px;gap:6px}.pj-v.add b{color:var(--pf,#F5F5F2)}
.pj-v.add svg{width:12px;height:12px;stroke:currentColor;fill:none;stroke-width:1.6}
.pj-v.new{background:rgba(242,196,24,.14);box-shadow:inset 0 0 0 1px var(--py,#F2C418)}
.pj-v0{align-self:center;font:500 9.5px var(--f-mono);letter-spacing:.06em;color:var(--pm,rgba(245,245,242,.5));padding:0 6px;white-space:nowrap}
body #proj .pj-tl{height:50px;margin-top:10px}
body #proj .pj-tl .here{height:18px;padding:0 8px;border-radius:0;background:var(--py);color:#111211;font:500 9.5px var(--f-mono);letter-spacing:.06em}
/* the menu's save answers in the button itself */
body .mmenu .dk-row button.done{background:#6BE28C!important;color:#0B1A0F!important;box-shadow:none!important}
body .mmenu .dk-row button.done svg{color:#0B1A0F!important}
body .mmenu .dk-name small{transition:color .2s}
body.pj-unsaved .mmenu .dk-name small{color:var(--my,#F2C418)!important}
/* a small yellow dot before the project name in the header while something is unsaved */
body.pj-unsaved #projName::before{content:"";display:inline-block;width:5px;height:5px;border-radius:50%;background:#F2C418;margin:0 5px 1px 0;vertical-align:middle}
/* save, don't save, cancel */
.pj-ask{position:fixed;inset:0;z-index:6700;display:grid;place-items:center;padding:16px;background:rgba(8,8,10,.45);
  -webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);animation:mmIn .18s ease both}
.pj-ask .pa-box{width:min(400px,100%);box-sizing:border-box;padding:18px;background:#1C1E20;color:#F5F5F2;box-shadow:inset 0 0 0 1px #373738,0 30px 80px -20px rgba(0,0,0,.7);font-family:var(--f-mono)}
.pj-ask .pa-t{font:500 9.5px var(--f-mono);letter-spacing:.14em;text-transform:lowercase;color:rgba(245,245,242,.5)}
.pj-ask .pa-m{font:500 14px/1.45 var(--f-mono);margin:10px 0 16px}
.pj-ask .pa-r{display:flex;gap:6px;flex-wrap:wrap}
.pj-ask button{flex:1;height:38px;border:0;border-radius:0;background:transparent;color:#F5F5F2;box-shadow:inset 0 0 0 1px #373738;font:500 11px var(--f-mono);letter-spacing:.04em;cursor:pointer;white-space:nowrap;padding:0 10px}
.pj-ask button:hover{box-shadow:inset 0 0 0 1px #4E4F52;background:rgba(255,255,255,.03)}
.pj-ask button.go{background:#F2C418;color:#111211;box-shadow:none}
body.look-dots .pj-ask{filter:grayscale(1) invert(1) contrast(8)}
/* toasts above the menu and the project view (they sat under both) */
body .toast{z-index:6800}`;
document.head.appendChild(st)})();
