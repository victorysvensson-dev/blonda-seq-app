/* ================= (v535) LINKS – one channel moves a knob anywhere (modular step 2) =================
   Victory: "mer att saker kan påverka varandra, mer ihop kopplat" (Strukt, KAZU, Modular Fiasco: everything can modulate
   everything). A link takes a source on one channel and moves something on another:
   - source: a track's hits (an envelope started by every hit / note: attack, then a release; the hit's level scales it) or its
     level (a follower on what the channel sounds like, −48…0 dB → 0…1, with its own attack and release);
   - destination: any knob of any fx rack (master, every channel, loops, Orbit, chop – the effects' own knobs, the Split's too),
     or a channel's volume (×, so −100 % at full = silent: ducking / pumping) or its pan;
   - amount −100…+100 % of the knob's whole range, on top of the knob's own value (as the modulation does, 256d): the saved value
     never changes, the link is added while it plays and taken away when it goes.
   Saved in S.links (PKEYS: projects, undo). Each row: {id, src, how 'hit'|'level', tg, fx (an effect's id, or '' for the channel),
   k (the knob, or 'vol' / 'pan'), amt, a, r (seconds)}; a knob row also keeps the knob's range (lo, hi, lg, int) for the engine.
   The C++ engine (Seq3::linksBlock) does the same per block (2.7 ms): hits from trigger(), the level from the channel's meter,
   the same envelope; this page does it every 10 ms for its own audio (and leaves it to the engine when native audio is on).
   Where: the "links" tab in the mastering window (templates, the list, a meter per row), and a "link" button on every rack card.
   Thought through: rack knobs go through the rack's own send (213 __mrack.send, the node of that effect id) – a knob that the
   master modulation (256d) also moves is moved by the link while the link is on; the volume is a gain of its own after the
   pump (lk, inserted once between pg and the fader), so the fader, mute and solo stay as they are; the pan is the channel's own
   panner (base + link) and goes back to the channel's pan (applyTrack) when the link goes. A link whose source or target is
   gone (a track not in use, an effect removed) does nothing. Undo / project load replace S.links, the next tick follows. ================= */
(()=>{const log=e=>{globalThis.__el&&globalThis.__el(e)},cl=(v,a,b)=>Math.max(a,Math.min(b,v));
  const LS=()=>{if(!Array.isArray(S.links))S.links=[];return S.links};
  const uid=()=>Math.random().toString(36).slice(2,9);
  /* ---- the hits: every trigger (drums and synth notes), its time and level ---- */
  const HIT={};
  if(typeof trigger0==='function'){const _t=trigger0;trigger0=function(i,t,vel){try{const tr=TRACKS[i];if(tr&&ctx){const h=HIT[tr.id]||(HIT[tr.id]=[]);h.push({t,v:cl(+vel||1,0,1)});if(h.length>8)h.shift()}}catch(e){log(e)}return _t.apply(this,arguments)}}
  /* the envelope of the latest hit at time T (the C++ engine: the same function) */
  const hitEnv=(id,T,a,r)=>{const h=HIT[id];if(!h)return 0;for(let k=h.length-1;k>=0;k--){const x=h[k];if(x.t>T)continue;const dt=T-x.t;if(dt>20)return 0;return x.v*(dt<a?dt/Math.max(1e-4,a):Math.exp(-(dt-a)/Math.max(1e-3,r)))}return 0};
  /* (v536) an lfo in time (bipolar), and its sample and hold (the C++ engine: lkRnd, the same numbers) */
  const seedOf=id=>{let h=2166136261;for(const ch of String(id||''))h=Math.imul(h^(ch.charCodeAt(0)&255),16777619)>>>0;return (h|1)>>>0};
  const lkRnd=(seed,n)=>{let x=(seed^Math.imul(n|0,2654435761|0))>>>0;for(let k=0;k<2;k++){x^=x<<13;x>>>=0;x^=x>>>17;x^=x<<5;x>>>=0}return x/4294967296*2-1};
  const lfoAt=(r,T)=>{const beats=(typeof playing!=='undefined'&&playing?T-startT:T)*S.bpm/60,c=beats/Math.max(.0625,+r.bt||4)+(+r.ph||0),f=c-Math.floor(c),sh=r.sh|0;
    return sh===1?4*Math.abs(f-.5)-1:sh===2?2*f-1:sh===3?(f<.5?1:-1):sh===4?lkRnd(seedOf(r.id),Math.floor(c)):Math.sin(2*Math.PI*f)};
  /* (v537) a pattern in time: 16 steps (0..1), rt steps a beat (4 = sixteenths), gl = how much of a step glides into the next */
  const seqAt=(r,T)=>{const st=Array.isArray(r.st)?r.st:[],beats=(typeof playing!=='undefined'&&playing?T-startT:T)*S.bpm/60,pos=beats*Math.max(.25,+r.rt||4),fl=Math.floor(pos),f=pos-fl,k=((fl%16)+16)%16,v=+st[k]||0,v2=+st[(k+1)%16]||0,gl=cl(+r.gl||0,0,1);
    return gl>0&&f>1-gl?v+(v2-v)*(f-(1-gl))/gl:v};
  /* (v536) the XY pad's corner weights: 0 in the middle, 1 on a corner (TL, TR, BL, BR) – the C++ engine the same */
  const xyW=(x,y)=>[[-1,1],[1,1],[-1,-1],[1,-1]].map(([cx,cy])=>Math.max(0,1-Math.hypot(x-cx,y-cy)/Math.SQRT2));
  /* ---- the levels: an analyser on the channel (after its fader), read when a link needs it ---- */
  const AN={},buf=new Float32Array(1024);
  const levelOf=i=>{const c=A&&A.ch&&A.ch[i];if(!c)return 0;let an=AN[i];if(!an||an.c!==ctx){an=ctx.createAnalyser();an.fftSize=1024;an.c=ctx;try{c.g.connect(an)}catch(e){log(e)}AN[i]=an}
    an.getFloatTimeDomainData(buf);let q=0;for(let x=0;x<buf.length;x++)q+=buf[x]*buf[x];const db=10*Math.log10(q/buf.length+1e-12);return cl((db+48)/48,0,1)};
  /* ---- targets ---- */
  const rk=()=>window.__rk;
  const TGS=()=>['m',...TRACKS.map((t,i)=>({t,i})).filter(({i})=>!window.trkOn||trkOn(i)).map(({t})=>'c:'+t.id),'b:lp','l:0','l:1','l:2','l:3','b:or','o:0','o:1','o:2','o:3','o:4','o:5','o:6','o:7','b:ch'];
  const tgName=tg=>tg==='m'?'master':tg==='b:lp'?'loops':/^l:/.test(tg)?'loop '+(+tg[2]+1):tg==='b:or'?'orbit':/^o:/.test(tg)?'orbit '+(+tg[2]+1):tg==='b:ch'?'chop':((TRACKS.find(t=>'c:'+t.id===tg)||{}).name||tg).toLowerCase();
  const fxOf=(tg,id)=>{try{return rk().arrOf(tg).find(e=>e.id===id)||null}catch(e){return null}};
  const knobs=e=>{const d=e&&rk().DEFS[e.t];return d?d.ps.filter(q=>!q.opts):[]};
  const toN=(q,v)=>q.log?Math.log(Math.max(1e-9,v)/q.min)/Math.log(q.max/q.min):(v-q.min)/(q.max-q.min);
  const fromN=(q,u)=>{u=cl(u,0,1);let v=q.log?q.min*Math.pow(q.max/q.min,u):q.min+u*(q.max-q.min);if(q.int)v=Math.round(v);return v};
  /* a row keeps its knob's range, for the engine */
  const stamp=r=>{if(!r.fx){delete r.lo;delete r.hi;delete r.lg;delete r.int;return}const e=fxOf(r.tg,r.fx),q=e&&knobs(e).find(x=>x.k===r.k);if(q){r.lo=q.min;r.hi=q.max;r.lg=q.log?1:0;r.int=q.int?1:0}};
  /* ---- the sound (this page's audio) ---- */
  const lk=i=>{const c=A.ch[i];if(!c)return null;if(c.lk&&c.lk.context===ctx)return c.lk;const g=ctx.createGain();try{c.pg.disconnect(c.g)}catch(e){log(e)}c.pg.connect(g);g.connect(c.g);c.lk=g;return g};
  const ENV={},SV={};let was={fx:new Map(),vol:new Set(),pan:new Set()},last=0;
  function tick(){if(typeof ctx==='undefined'||!ctx||!A||!A.ch)return;const L=LS(),nat=!!(window.__natOn&&__natOn());
    const now=performance.now(),dt=last?Math.min(.1,(now-last)/1000):.01;last=now;const T=ctx.currentTime;
    const fx=new Map(),vol={},pan={};
    /* (v536) the XY pads first: what each corner wants, by the pad's place (on top of the knobs' own values) */
    const fxo=(tg,e)=>{const key=tg+'|'+e.id;let o=fx.get(key);if(!o){o={e,xv:{},acc:{}};fx.set(key,o)}return o};
    if(!nat&&S.xy)for(const tg in S.xy){const X=S.xy[tg];if(!X||!(Math.abs(+X.x||0)>1e-4||Math.abs(+X.y||0)>1e-4)||!X.rg||!Array.isArray(X.c))continue;const w=xyW(+X.x||0,+X.y||0);
      for(const key in X.rg){const j=key.indexOf('.'),id=key.slice(0,j),k=key.slice(j+1),e=fxOf(tg,id),g=X.rg[key];if(!e||!Array.isArray(g))continue;const q={min:g[0],max:g[1],log:g[2],int:g[3]},u0=toN(q,e.p[k]);let u=u0;
        for(let c=0;c<4;c++){const C=X.c[c];if(C&&typeof C[key]==='number')u+=w[c]*(C[key]-u0)}fxo(tg,e).xv[k]=fromN(q,u)}}
    if(!nat)L.forEach(r=>{if(!r||!r.amt)return;const si=TRACKS.findIndex(t=>t.id===r.src);if(si<0&&r.how!=='lfo'&&r.how!=='mac'&&r.how!=='seq')return;let s=0;const a=Math.max(.0005,+r.a||.005),rl=Math.max(.005,+r.r||.2);
      if(r.how==='lfo')s=lfoAt(r,T);else if(r.how==='seq')s=seqAt(r,T);else if(r.how==='mac'){const m=S.mac&&S.mac[r.mt];s=m?cl(+m[r.mi|0]||0,0,1):0}
      else if(r.how==='level'){const x=levelOf(si),e=ENV[r.id]||0;ENV[r.id]=e+(x-e)*(1-Math.exp(-dt/(x>e?a:rl)));s=ENV[r.id]}else s=hitEnv(r.src,T,a,rl);
      const d=r.amt*s;SV[r.id]=s;
      if(!r.fx){const ti=TRACKS.findIndex(t=>'c:'+t.id===r.tg);if(ti<0)return;if(r.k==='pan')pan[ti]=(pan[ti]||0)+d;else vol[ti]=(vol[ti]||0)+d;return}
      const e=fxOf(r.tg,r.fx);if(!e)return;const o=fxo(r.tg,e);if(r.op==='mul'){o.mul=o.mul||{};o.mul[r.k]=(o.mul[r.k]==null?1:o.mul[r.k])*(1+r.amt*(s-1))}else o.acc[r.k]=(o.acc[r.k]||0)+d});   /* (v537) mul: the knob × (1 + amt·(s − 1)) – a pattern that gates an effect */
    const R=window.__mrack;
    fx.forEach((o,key)=>{const d=rk().DEFS[o.e.t];if(!d||!R)return;const p2=Object.assign({},o.e.p,o.xv);const ks=new Set([...Object.keys(o.acc),...Object.keys(o.mul||{})]);
      ks.forEach(k=>{const q=d.ps.find(x=>x.k===k);if(!q)return;const m=o.mul&&o.mul[k]!=null?o.mul[k]:1;p2[k]=fromN(q,toN(q,p2[k])*m+(o.acc[k]||0))});R.send(o.e,p2)});
    was.fx.forEach((e,key)=>{if(!fx.has(key)&&R)R.sendP(e)});
    for(const i in vol){const g=lk(+i);if(g)g.gain.setTargetAtTime(cl(1+vol[i],0,2),ctx.currentTime,.004)}
    was.vol.forEach(i=>{if(vol[i]==null){const g=A.ch[i]&&A.ch[i].lk;if(g)g.gain.setTargetAtTime(1,ctx.currentTime,.01)}});
    for(const i in pan){const c=A.ch[+i];if(c&&c.pan)c.pan.pan.setTargetAtTime(cl((S.params[TRACKS[+i].id].pan||0)+pan[i],-1,1),ctx.currentTime,.004)}
    was.pan.forEach(i=>{if(pan[i]==null)try{applyTrack(+i)}catch(e){log(e)}});
    was={fx:new Map([...fx].map(([k,o])=>[k,o.e])),vol:new Set(Object.keys(vol)),pan:new Set(Object.keys(pan))}}
  setInterval(()=>{try{tick()}catch(e){log(e)}},10);
  /* ---- making links ---- */
  function add(r){const L=LS();if(L.length>=32){try{toast('Max 32 links')}catch(_){}return null}const row=Object.assign({id:uid(),src:'kick',how:'hit',tg:'c:bass',fx:'',k:'vol',amt:-.6,a:.004,r:.18},r||{});stamp(row);try{pushHist()}catch(e){log(e)}L.push(row);save();paint(true);return row}
  /* templates: one tap, set up (an effect the link needs is added to the target when it has none) */
  const ensureFx=(tg,t,p)=>{const A2=rk().arrOf(tg);let e=A2.find(x=>x.t===t);if(!e)e=rk().addFx(tg,t);if(e&&p){Object.assign(e.p,p);rk().changed(e,false,tg)}return e};
  const firstMel=()=>{const t=TRACKS.find((t,i)=>t.mel&&(!window.trkOn||trkOn(i)));return t?t.id:'bass'};
  const TPL=[
    {n:'kick ducks bass',do:()=>add({src:'kick',how:'hit',tg:'c:bass',fx:'',k:'vol',amt:-.75,a:.002,r:.16})},
    {n:'kick pumps the synths',do:()=>TRACKS.forEach((t,i)=>{if(t.mel&&(!window.trkOn||trkOn(i))&&t.id!=='bass')add({src:'kick',how:'hit',tg:'c:'+t.id,fx:'',k:'vol',amt:-.5,a:.004,r:.22})})},
    {n:'kick opens bass filter',do:()=>{const e=ensureFx('c:bass','lpf',{freq:900,reso:.35});if(e)add({src:'kick',how:'hit',tg:'c:bass',fx:e.id,k:'freq',amt:.45,a:.003,r:.25})}},
    {n:'snare throws reverb',do:()=>{const tg='c:'+firstMel(),e=ensureFx(tg,'plate',{mix:.05});if(e)add({src:'snare',how:'hit',tg,fx:e.id,k:'mix',amt:.5,a:.01,r:.6})}},
    {n:'hat moves the lead',do:()=>add({src:'hat',how:'hit',tg:'c:lead',fx:'',k:'pan',amt:.35,a:.005,r:.12})},
    {n:'bass drives the pad',do:()=>{const e=ensureFx('c:pad','fold',{drive:.1});if(e)add({src:'bass',how:'level',tg:'c:pad',fx:e.id,k:'drive',amt:.4,a:.02,r:.3})}}];
  /* from a rack card: a link onto that effect (its first knob) from the first drum that plays */
  function newFor(tg,id){const e=fxOf(tg,id);if(!e)return;const q=knobs(e)[0];if(!q)return;const src=(TRACKS.find((t,i)=>!t.mel&&(!window.trkOn||trkOn(i)))||{id:'kick'}).id;
    add({src,how:'hit',tg,fx:id,k:q.k,amt:.4,a:.005,r:.25});open()}
  /* ---- the "links" tab ---- */
  let pane=null;
  function open(){if(!window.__pqOv)return;__pqOv.open('links');paint(true)}
  const opt=(v,t,sel)=>`<option value="${v}"${sel?' selected':''}>${t}</option>`;
  function rowEl(r){const el=document.createElement('div');el.className='lk-row';el.dataset.id=r.id;
    const srcs=TRACKS.map((t,i)=>({t,i})).filter(({i})=>!window.trkOn||trkOn(i)||TRACKS[i].id===r.src).map(({t})=>opt(t.id,t.name.toLowerCase(),t.id===r.src)).join('');
    const tgs=TGS().concat(TGS().includes(r.tg)?[]:[r.tg]).map(tg=>opt(tg,tgName(tg),tg===r.tg)).join('');
    const fxs=[opt('','channel',!r.fx),...(()=>{try{return rk().arrOf(r.tg).map(e=>opt(e.id,rk().DEFS[e.t].n.toLowerCase(),e.id===r.fx))}catch(e){return []}})()].join('');
    const e=r.fx?fxOf(r.tg,r.fx):null,ks=r.fx?knobs(e).map(q=>opt(q.k,q.l,q.k===r.k)).join(''):[opt('vol','volume',r.k!=='pan'),opt('pan','pan',r.k==='pan')].join('');
    const SH=['sine','triangle','saw','square','random'],first=r.how==='lfo'?`<select data-f="sh">${SH.map((n,i)=>opt(i,n,(r.sh|0)===i)).join('')}</select>`:r.how==='mac'?`<select data-f="mi">${[0,1,2,3].map(i=>opt(i,'macro '+(i+1)+' · '+['tone','space','drive','motion'][i],(r.mi|0)===i)).join('')}</select>`:`<select data-f="src">${srcs}</select>`;
    el.innerHTML=`<i class="lk-m"></i><div class="lk-src">${first}<select data-f="how">${opt('hit','hits',r.how==='hit'||!r.how)}${opt('level','level',r.how==='level')}${opt('lfo','lfo',r.how==='lfo')}${opt('mac','macro',r.how==='mac')}</select></div><span class="lk-ar">→</span>
      <div class="lk-dst"><select data-f="tg">${tgs}</select><select data-f="fx">${fxs}</select><select data-f="k">${ks}</select></div><div class="lk-kn"></div><button class="lk-x" title="Remove">✕</button>`;
    el.querySelectorAll('select').forEach(s=>s.onchange=()=>{const f=s.dataset.f;try{pushHist()}catch(e){log(e)}r[f]=f==='sh'||f==='mi'?+s.value:s.value;if(r.an==='idea')delete r.an;
      if(f==='how'){if(r.how==='lfo'){r.bt=r.bt||4;r.sh=r.sh|0;r.ph=r.ph||0}if(r.how==='mac'){r.mt=r.mt||r.tg;r.mi=r.mi|0}if((r.how==='hit'||r.how==='level')&&!r.src)r.src=(TRACKS.find((t,i)=>!t.mel&&(!window.trkOn||trkOn(i)))||{id:'kick'}).id}
      if(f==='tg'){r.fx='';r.k='vol'}if(f==='fx'){const e2=fxOf(r.tg,r.fx),q=knobs(e2)[0];r.k=r.fx?(q?q.k:''):'vol'}stamp(r);save();paint(true)});
    el.querySelector('.lk-x').onclick=()=>{try{pushHist()}catch(e){log(e)}const L=LS(),j=L.indexOf(r);if(j>=0)L.splice(j,1);save();paint(true)};
    const kb=el.querySelector('.lk-kn'),K=(lab,get,set,o)=>window.__dknob&&__dknob(kb,Object.assign({label:lab,get,set:v=>{set(v);if(r.an==='idea')delete r.an;clearTimeout(el._t);el._t=setTimeout(()=>save(),300)}},o));   /* (v539) a link an idea made, turned by hand, is yours */
    K('amount',()=>r.amt,v=>r.amt=+v.toFixed(3),{min:-1,max:1,def:0,bi:1,fmt:v=>Math.round(v*100)+'%'});
    if(r.how==='lfo'){K('rate',()=>r.bt||4,v=>r.bt=+v.toFixed(4),{min:.25,max:32,def:4,toN:v=>Math.log(v/.25)/Math.log(128),fromN:u=>{const v=.25*Math.pow(128,u),st=[.25,.5,1,2,3,4,6,8,12,16,24,32];return st.reduce((a,b)=>Math.abs(b-v)<Math.abs(a-v)?b:a)},fmt:v=>v>=4?(v/4)+(v===4?' bar':' bars'):v+(v===1?' beat':' beats')});
      K('phase',()=>r.ph||0,v=>r.ph=+v.toFixed(3),{min:0,max:1,def:0,fmt:v=>Math.round(v*360)+'°'});return el}
    if(r.how==='mac')return el;
    K('attack',()=>r.a,v=>r.a=+v.toFixed(4),{min:.0005,max:.5,def:.005,toN:v=>Math.log(v/.0005)/Math.log(1000),fromN:u=>.0005*Math.pow(1000,u),fmt:v=>v<1?Math.round(v*1000)+' ms':v.toFixed(2)+' s'});
    K('release',()=>r.r,v=>r.r=+v.toFixed(4),{min:.01,max:3,def:.2,toN:v=>Math.log(v/.01)/Math.log(300),fromN:u=>.01*Math.pow(300,u),fmt:v=>v<1?Math.round(v*1000)+' ms':v.toFixed(2)+' s'});
    return el}
  function paint(full){if(!pane||pane.hidden)return;const L=LS();
    if(full){const list=pane.querySelector('.lk-list');list.innerHTML='';L.forEach(r=>list.appendChild(rowEl(r)));pane.querySelector('.lk-empty').hidden=L.length>0}
    pane.querySelectorAll('.lk-row').forEach(el=>{const r=L.find(x=>x.id===el.dataset.id);if(!r)return;const m=el.querySelector('.lk-m');m.style.setProperty('--v',String(cl(SV[r.id]||0,0,1)))})}
  if(window.__pqOv){pane=__pqOv.addTab('links','links',()=>paint(true));
    pane.innerHTML=`<div class="lk-top"><b>links</b><span>one channel moves a knob anywhere – hits or level, onto any effect, a channel's volume or pan</span></div>
      <div class="lk-tpl">${TPL.map((t,i)=>`<button data-i="${i}">${t.n}</button>`).join('')}<button class="lk-new">+ link</button></div><div class="lk-list"></div><div class="lk-empty">no links yet · pick one above</div>`;
    pane.querySelector('.lk-tpl').onclick=ev=>{const b=ev.target.closest('button');if(!b)return;if(b.classList.contains('lk-new')){add({});return}const t=TPL[+b.dataset.i];if(t){try{initAudio()}catch(e){log(e)}t.do();paint(true);try{toast('link · '+t.n)}catch(_){}}}}
  /* keep in step: undo and project loads replace S.links; the meters move while it plays */
  {let k0='';setInterval(()=>{const k=JSON.stringify(LS().map(r=>[r.id,r.src,r.how,r.tg,r.fx,r.k]));if(k!==k0){k0=k;paint(true)}else paint(false)},120)}
  /* ---- (v537) patterns on the fx cards (KAZU: the effects get a rhythm) ---- */
  const patOf=(tg,id)=>LS().find(r=>r&&r.pt&&r.tg===tg&&r.fx===id);
  const PDEF={hold:[0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1],gate:[1,1,0,1,1,0,1,1,1,1,0,1,1,0,1,0]};
  function togglePat(tg,id){const L=LS(),r=patOf(tg,id);try{pushHist()}catch(e){log(e)}if(r){L.splice(L.indexOf(r),1);save();paint(true);return}
    const e=fxOf(tg,id);if(!e)return;const ks=knobs(e),hasHold=ks.some(q=>q.k==='hold'),hasMix=ks.some(q=>q.k==='mix'),k=hasHold?'hold':hasMix?'mix':(ks[0]&&ks[0].k);if(!k)return;
    const row={id:uid(),src:'',how:'seq',st:(hasHold?PDEF.hold:PDEF.gate).slice(),rt:4,gl:0,tg,fx:id,k,op:hasHold?'add':'mul',amt:1,a:.005,r:.2,pt:1};stamp(row);L.push(row);save();paint(true)}
  function dice(r){const hold=r.op!=='mul',st=new Array(16).fill(0);
    if(hold){const n=1+Math.floor(Math.random()*3);for(let k=0;k<n;k++){const at=[14,12,15,6,10,7,13][Math.floor(Math.random()*7)];st[at]=1;if(Math.random()<.4&&at<15)st[at+1]=1}}
    else{for(let k=0;k<16;k++)st[k]=k%4===0?1:Math.random()<(k%2?.45:.7)?1:Math.random()<.2?.5:0}
    r.st=st}
  function patStrip(card,tg,e){const r=patOf(tg,e.id);if(!r)return;const el=document.createElement('div');el.className='lk-pat';
    el.innerHTML=`<div class="lk-ph"><b>pattern</b><small>${r.k}</small><select>${[[4,'1/16'],[2,'1/8'],[1,'1/4']].map(([v,n])=>opt(v,n,(+r.rt||4)===v)).join('')}</select><button class="lk-dice" title="A new rhythm">dice</button></div><div class="lk-cells">${r.st.map((v,i)=>`<i data-i="${i}" style="--v:${cl(+v||0,0,1)}"></i>`).join('')}</div>`;
    const cells=el.querySelector('.lk-cells');let dn=false,set=null;
    const at=ev=>{const c=ev.target.closest('i[data-i]');return c?+c.dataset.i:-1};
    cells.addEventListener('pointerdown',ev=>{const i=at(ev);if(i<0)return;ev.preventDefault();try{pushHist()}catch(e2){log(e2)}dn=true;set=(+r.st[i]||0)>.5?0:1;r.st[i]=set;paintCells();try{cells.setPointerCapture(ev.pointerId)}catch(_){}});
    cells.addEventListener('pointermove',ev=>{if(!dn)return;const b=cells.getBoundingClientRect(),i=Math.floor((ev.clientX-b.left)/b.width*16);if(i>=0&&i<16&&r.st[i]!==set){r.st[i]=set;paintCells()}});
    const up=()=>{if(dn){dn=false;save()}};cells.addEventListener('pointerup',up);cells.addEventListener('pointercancel',up);
    el.querySelector('select').onchange=ev=>{r.rt=+ev.target.value;save()};
    el.querySelector('.lk-dice').onclick=()=>{try{pushHist()}catch(e2){log(e2)}dice(r);paintCells();save()};
    const paintCells=()=>cells.querySelectorAll('i').forEach((c,i)=>c.style.setProperty('--v',String(cl(+r.st[i]||0,0,1))));
    el._r=r;card.appendChild(el)}
  /* the playhead on every pattern strip */
  setInterval(()=>{const strips=document.querySelectorAll('.lk-pat');if(!strips.length||typeof ctx==='undefined'||!ctx)return;strips.forEach(el=>{const r=el._r;if(!r)return;const beats=(typeof playing!=='undefined'&&playing?ctx.currentTime-startT:-1)*S.bpm/60,k=beats<0?-1:((Math.floor(beats*(+r.rt||4))%16)+16)%16;
    el.querySelectorAll('.lk-cells i').forEach((c,i)=>c.classList.toggle('now',i===k))})},60);
  window.__links={add,newFor,open,list:LS,env:hitEnv,TPL,togglePat,patOf,patStrip,dice,seqAt,lfoAt,xyW,toN,fromN,knobs,fxOf,stamp,paint:()=>paint(true)};
  const st=document.createElement('style');st.textContent=`
.lk-top{display:flex;align-items:baseline;gap:10px;font:11px var(--f-mono)}.lk-top b{font:600 12px var(--f-mono);letter-spacing:.08em;text-transform:uppercase}.lk-top span{opacity:.5}
.lk-tpl{display:flex;flex-wrap:wrap;gap:6px;margin:10px 0}
.lk-tpl button{font:500 10px var(--f-mono);padding:6px 10px;border:0;border-radius:var(--dk-r2,5px);background:rgba(255,255,255,.04);box-shadow:inset 0 0 0 1px rgba(233,197,74,.35);color:inherit;cursor:pointer}
.lk-tpl button:hover{box-shadow:inset 0 0 0 1px #E9C54A}.lk-tpl .lk-new{box-shadow:inset 0 0 0 1px rgba(255,255,255,.2)}
.lk-list{display:flex;flex-direction:column;gap:8px}
.lk-row{display:flex;align-items:center;gap:10px;padding:8px 10px;border-radius:var(--dk-r2,8px);box-shadow:inset 0 0 0 1px rgba(255,255,255,.1)}
.lk-m{flex:0 0 8px;height:44px;border-radius:4px;background:linear-gradient(to top,#E9C54A calc(var(--v,0)*100%),rgba(255,255,255,.08) 0)}
.lk-src,.lk-dst{display:flex;flex-direction:column;gap:4px}
.lk-row select{font:500 10px var(--f-mono);padding:4px 6px;border:0;border-radius:var(--dk-r2,4px);background:rgba(255,255,255,.05);box-shadow:inset 0 0 0 1px rgba(255,255,255,.12);color:inherit;max-width:150px}
.lk-ar{font:14px var(--f-mono);opacity:.5}
.lk-kn{display:flex;gap:6px;margin-left:auto}
.lk-x{width:24px;height:24px;border:0;border-radius:var(--dk-r2,4px);background:transparent;box-shadow:inset 0 0 0 1px rgba(255,255,255,.12);color:inherit;opacity:.55;cursor:pointer}.lk-x:hover{opacity:1}
.lk-empty{font:11px var(--f-mono);opacity:.45;padding:16px 4px}.lk-empty[hidden]{display:none}
.lk-pat{display:flex;flex-direction:column;gap:5px;padding-top:6px;border-top:1px solid rgba(255,255,255,.08)}
.lk-ph{display:flex;align-items:center;gap:6px}.lk-ph b{font:600 9px var(--f-mono);letter-spacing:.1em;text-transform:uppercase}.lk-ph small{flex:1;font:9px var(--f-mono);opacity:.5}
.lk-ph select{font:500 9px var(--f-mono);padding:2px 4px;border:0;border-radius:3px;background:rgba(255,255,255,.05);box-shadow:inset 0 0 0 1px rgba(255,255,255,.12);color:inherit}
.lk-dice{font:600 9px var(--f-mono);letter-spacing:.08em;text-transform:uppercase;padding:3px 7px;border:0;border-radius:3px;background:transparent;box-shadow:inset 0 0 0 1px rgba(233,197,74,.4);color:inherit;cursor:pointer}
.lk-cells{display:grid;grid-template-columns:repeat(16,1fr);gap:3px;height:26px;touch-action:none}
.lk-cells i{border-radius:2px;background:linear-gradient(to top,var(--cc,#E9C54A) calc(var(--v)*100%),rgba(255,255,255,.07) 0);cursor:pointer}
.lk-cells i:nth-child(4n+1){box-shadow:inset 0 -2px 0 rgba(255,255,255,.18)}.lk-cells i.now{outline:1px solid #ECEAE3}
@media (max-width:760px){.lk-row{flex-wrap:wrap}.lk-kn{margin-left:0}}`;document.head.appendChild(st);
})();
