/* ================= (v538) MAP – a drum track's sound as a map, played by a path (modular step 5, after Neutone Terra) =================
   Victory: "kolla in och ta insp från … neutone terra": the drum sound is a place on a map; points chained into a path (and an orbit
   round them) make every hit a little different and keep a beat alive.
   - The map: left ⇄ right = dark ⇄ bright (the drum's tone, and with "pitch" a little of its tune), down ⇄ up = short ⇄ long (decay).
   - A path: up to 16 points; each sequenced hit takes the next one – forward, backward, ping-pong, random or a random walk.
   - Orbit: round the point, a circle as big as "orbit" (bigger = more variation), a step round it every hit ("speed").
   - Drift: the whole path wanders slowly, so a loop never repeats exactly.
   Saved in S.dmap[track id] = {p: [[x, y] …], m: mode 0–4, o: orbit 0–1, s: speed 0–1, d: drift 0–1, t: pitch 0–12 st}.
   How: an offset added to the hit exactly where motion's is (109 trigger0 through MOTION.hit; C++ Seq3::trigger, mapHit in motion.hpp),
   so it reaches every drum the way motion does (the drum's tune / decay / tone, DUNK's too). The hit count per track starts at 0 with
   every play (both engines count only sequenced hits, so the page and the app take the same points; random uses motion's hash).
   Where: the long-press menu of a drum track → "map" (a dialog: the map – tap to add a point, drag to move, double-tap to remove –
   the path's mode, orbit, speed, drift, pitch and dice for a new path).
   Thought through: undo (pushHist), projects (PKEYS 'dmap'), a track without points plays as before, motion and the map add up. ================= */
(()=>{const log=e=>{globalThis.__el&&globalThis.__el(e)},cl=(v,a,b)=>Math.max(a,Math.min(b,v));
  if(!window.MOTION)return;
  const DM=()=>{if(!S.dmap||typeof S.dmap!=='object')S.dmap={};return S.dmap};
  const CNT={},WALK={};
  /* the offsets of hit n (the C++ engine: mapHit, the same arithmetic) */
  function mapHit(id,n){const m=DM()[id];if(!m||!Array.isArray(m.p)||!m.p.length)return null;const P=m.p,N=P.length,kid=MOTION._fnv(id),rr=(k)=>MOTION._rnd(12345,kid,((n%64)+64)%64,k);
    let i=0;const md=m.m|0;
    if(md===1)i=N-1-(n%N);else if(md===2)i=N>1?(()=>{const q=n%(2*N-2);return q<N?q:2*N-2-q})():0;else if(md===3)i=Math.min(N-1,Math.floor(rr(0)*N));
    else if(md===4){const w=WALK[id]|0;i=((w%N)+N)%N;WALK[id]=w+(rr(0)<.5?-1:1)}else i=n%N;
    let x=+P[i][0]||0,y=+P[i][1]||0;const o=cl(+m.o||0,0,1);
    if(o>0){const th=n*(.35+cl(+m.s||0,0,1)*2.2);x+=o*.6*Math.cos(th);y+=o*.6*Math.sin(th)}
    const d=cl(+m.d||0,0,1);if(d>0){const ph=(kid%1000)/1000*6.2832;x+=d*.4*Math.sin(n*.071+ph);y+=d*.4*Math.cos(n*.053+ph)}
    x=cl(x,-1,1);y=cl(y,-1,1);return {st:x*cl(+m.t||0,0,12),dc:y*.35,tn:x*.45,x,y,i}}
  /* every sequenced hit: motion's offsets plus the map's */
  const DEF={st:0,ct:0,sw:0,tau:.05,dc:0,lsMul:1,tn:0,lv:1,dl:0};
  {const _h=MOTION.hit;MOTION.hit=function(key){const h=_h.apply(this,arguments);try{const tr=TRACKS.find(t=>t.id===key);if(!tr||tr.mel)return h;const m=DM()[key];if(!m||!Array.isArray(m.p)||!m.p.length)return h;
    const n=CNT[key]|0;CNT[key]=n+1;const mp=mapHit(key,n);if(!mp)return h;LAST[key]=mp;const o=Object.assign({},h||DEF);o.st+=mp.st;o.dc+=mp.dc;o.tn+=mp.tn;return o}catch(e){log(e);return h}}}
  const LAST={};
  /* the count starts again with every play */
  if(typeof play==='function'){const _p=play;play=function(){for(const k in CNT)delete CNT[k];for(const k in WALK)delete WALK[k];return _p.apply(this,arguments)}}
  /* ---- the dialog ---- */
  let dlg=null;const close=()=>{if(dlg){dlg.bg.remove();dlg.el.remove();dlg=null}};
  const MODES=['forward','backward','ping-pong','random','walk'];
  function open(id,x0,y0){close();try{initAudio()}catch(e){}const tr=TRACKS.find(t=>t.id===id);if(!tr)return;const M=DM();let m=M[id];if(!m)m=M[id]={p:[],m:0,o:0,s:.3,d:0,t:0};
    const bg=document.createElement('div');bg.className='mo-bg';bg.addEventListener('pointerdown',e=>{e.preventDefault();close()});
    const el=document.createElement('div');el.className='mo-dlg dm-dlg';el.style.setProperty('--c','#E9C54A');
    el.innerHTML=`<div class="mo-h"><i></i><b>map</b><small>${tr.name.toLowerCase()} · tap to add a point, drag to move, double-tap to remove</small><button class="mo-x" aria-label="Close">×</button></div>
      <div class="dm-map"><canvas></canvas><span class="dm-l dm-l0">dark</span><span class="dm-l dm-l1">bright</span><span class="dm-l dm-l2">long</span><span class="dm-l dm-l3">short</span></div>
      <div class="mo-row dm-modes">${MODES.map((n,i)=>`<button data-m="${i}">${n}</button>`).join('')}<button class="dm-dice">dice</button><button class="dm-clr">clear</button></div><div class="dm-k mo-box knobs"></div>`;
    el.querySelector('.mo-x').onclick=close;document.body.append(bg,el);
    const cv=el.querySelector('canvas'),box=el.querySelector('.dm-map');
    const draw=()=>{const W=box.clientWidth,H=box.clientHeight,d=Math.min(2,devicePixelRatio||1);if(cv.width!==W*d){cv.width=W*d;cv.height=H*d}const c=cv.getContext('2d');c.setTransform(d,0,0,d,0,0);c.clearRect(0,0,W,H);
      const X=x=>(x+1)/2*W,Y=y=>(1-y)/2*H;
      for(let i=0;i<=14;i++)for(let j=0;j<=10;j++){c.fillStyle='rgba(236,232,220,.1)';c.beginPath();c.arc(W*i/14,H*j/10,1.2,0,6.2832);c.fill()}
      if(m.p.length>1){c.strokeStyle='rgba(233,197,74,.45)';c.lineWidth=1.2;c.beginPath();m.p.forEach((q,i)=>i?c.lineTo(X(q[0]),Y(q[1])):c.moveTo(X(q[0]),Y(q[1])));if((m.m|0)===0)c.closePath();c.stroke()}
      m.p.forEach((q,i)=>{if(+m.o>0){c.strokeStyle='rgba(233,197,74,.25)';c.beginPath();c.arc(X(q[0]),Y(q[1]),+m.o*.6*W/2,0,6.2832);c.stroke()}c.fillStyle='#E9C54A';c.beginPath();c.arc(X(q[0]),Y(q[1]),6,0,6.2832);c.fill();c.fillStyle='#17181A';c.font='600 8px "BLONDA Mono",monospace';c.textAlign='center';c.textBaseline='middle';c.fillText(String(i+1),X(q[0]),Y(q[1])+.5)});
      const L=LAST[id];if(L&&typeof playing!=='undefined'&&playing){c.strokeStyle='#ECEAE3';c.lineWidth=1.5;c.beginPath();c.arc(X(L.x),Y(L.y),10,0,6.2832);c.stroke()}
      el.querySelectorAll('[data-m]').forEach(b=>b.classList.toggle('on',+b.dataset.m===(m.m|0)))};
    let drag=-1,lastTap=0,lastIdx=-1;const pos=ev=>{const r=box.getBoundingClientRect();return [cl((ev.clientX-r.left)/r.width*2-1,-1,1),cl(1-(ev.clientY-r.top)/r.height*2,-1,1)]};
    const near=(p)=>{let b=-1,bd=.12;m.p.forEach((q,i)=>{const d=Math.hypot(q[0]-p[0],q[1]-p[1]);if(d<bd){bd=d;b=i}});return b};
    cv.addEventListener('pointerdown',ev=>{ev.preventDefault();const p=pos(ev),i=near(p),now=performance.now();try{pushHist()}catch(e){log(e)}
      if(i>=0&&i===lastIdx&&now-lastTap<300){m.p.splice(i,1);lastIdx=-1;save();draw();return}lastTap=now;lastIdx=i;
      if(i>=0)drag=i;else if(m.p.length<16){m.p.push([+p[0].toFixed(3),+p[1].toFixed(3)]);drag=m.p.length-1;lastIdx=drag}try{cv.setPointerCapture(ev.pointerId)}catch(_){}draw()});
    cv.addEventListener('pointermove',ev=>{if(drag<0)return;const p=pos(ev);m.p[drag]=[+p[0].toFixed(3),+p[1].toFixed(3)];draw()});
    const up=()=>{if(drag>=0){drag=-1;save()}};cv.addEventListener('pointerup',up);cv.addEventListener('pointercancel',up);
    el.querySelector('.dm-modes').onclick=ev=>{const b=ev.target.closest('button');if(!b)return;try{pushHist()}catch(e){log(e)}
      if(b.dataset.m!=null)m.m=+b.dataset.m;else if(b.classList.contains('dm-dice')){const n=3+Math.floor(Math.random()*6),cx=Math.random()*1.2-.6,cy=Math.random()*1.2-.6;m.p=[];for(let k=0;k<n;k++)m.p.push([+cl(cx+(Math.random()*2-1)*.55,-1,1).toFixed(3),+cl(cy+(Math.random()*2-1)*.55,-1,1).toFixed(3)]);m.m=Math.floor(Math.random()*5)}
      else if(b.classList.contains('dm-clr'))m.p=[];save();draw()};
    const kb=el.querySelector('.dm-k'),K=(lab,k,o)=>window.__dknob&&__dknob(kb,Object.assign({label:lab,min:0,max:1,def:0,get:()=>+m[k]||0,set:v=>{m[k]=+v.toFixed(3);draw();clearTimeout(kb._t);kb._t=setTimeout(()=>save(),300)},fmt:v=>Math.round(v*100)+'%'},o));
    K('orbit','o');K('speed','s',{def:.3});K('drift','d');K('pitch','t',{min:0,max:12,fmt:v=>'±'+v.toFixed(1)+' st'});
    const r=el.getBoundingClientRect(),W=innerWidth,H=innerHeight;let L=x0!=null?x0+12:(W-r.width)/2,T=y0!=null?y0-20:(H-r.height)/2;if(L+r.width>W-8)L=Math.max(8,(x0||W)-r.width-12);if(L<8)L=8;if(T+r.height>H-8)T=H-r.height-8;if(T<8)T=8;el.style.left=L+'px';el.style.top=T+'px';
    const tm=setInterval(()=>{if(!dlg){clearInterval(tm);return}draw()},80);dlg={bg,el};requestAnimationFrame(draw)}
  addEventListener('keydown',e=>{if(dlg&&e.key==='Escape')close()},true);
  window.__dmap={open,close,hit:mapHit,count:CNT};
  const st=document.createElement('style');st.textContent=`
.dm-map{position:relative;height:220px;border-radius:10px;box-shadow:inset 0 0 0 1px rgba(255,255,255,.1);background:rgba(0,0,0,.2);margin-bottom:10px}
.dm-map canvas{position:absolute;inset:0;width:100%;height:100%;touch-action:none;cursor:crosshair}
.dm-l{position:absolute;font:600 8px var(--f-mono);letter-spacing:.14em;text-transform:uppercase;opacity:.45;pointer-events:none}
.dm-l0{left:6px;top:50%;transform:translateY(-50%)}.dm-l1{right:6px;top:50%;transform:translateY(-50%)}.dm-l2{top:5px;left:50%;transform:translateX(-50%)}.dm-l3{bottom:5px;left:50%;transform:translateX(-50%)}
.dm-modes button{font:500 10px var(--f-mono);padding:5px 9px;border:0;border-radius:5px;background:rgba(255,255,255,.04);box-shadow:inset 0 0 0 1px rgba(255,255,255,.14);color:inherit;cursor:pointer}
.dm-modes button.on{background:#E9C54A;color:#17181A;box-shadow:none}.dm-modes .dm-dice{margin-left:auto;box-shadow:inset 0 0 0 1px rgba(233,197,74,.5)}
.dm-k{display:grid!important;grid-template-columns:repeat(4,1fr);gap:6px}`;document.head.appendChild(st);
})();
