/* ================= (v528) MOTION – every hit and every note a little different =================
   Victory: "mycket är att ljuden själva har random rörelse, lite som orbit men att allt kan låta så här med alla delar".
   Each channel – a drum track, a synth track, each of Orbit's eight sounds – can have motion (S.mo[key]; key = the track id, or
   "o0".."o7" for Orbit's sounds). Every sequenced hit then gets its own values, the amount (a) scaling them all:
     pitch  – drums and Orbit: the tune ± up to 12 semitones; synths: ± up to 35 cents (they stay in key)
     sweep  – a pitch glide into the hit, up to 24 semitones, up / down / either (dir), 15–215 ms – Orbit's sounds and drums on
              Orbit sounds (DUNK), and synths (not Wave, BRIS 6, Simple / Sampler, Sample+, MIDI: their engines in the app have no
              pitch input for it, so the browser leaves them out too and both sound alike)
     length – drums: the decay ±; synths: the note length × 2^±1.2
     tone   – drums and Orbit: the tone ±
     level  – up to 65 % quieter
     timing – up to 30 ms late
   Locked (lk), the values come from a hash of the seed (sd), the channel and the step within four bars, so a loop repeats
   exactly; "new" draws a new seed. Unlocked every hit draws anew. Only sequenced hits move – a key or a pad played live plays as
   it is.
   Connects to (checked before building):
   - 109 trigger0 (MOTION.hit: time, level, length; drums: tune / decay / tone / sweep on the voice's params), 233b orbStep (each
     Orbit sound) and its voice (the sweep, the same rule as dunk.hpp), 105 melVoice0 (a synth track's one detune node, as the
     wheels' 256zzb: sounding notes of the track follow it, the same as the app's MelodicTrack / Bris sweepAt);
   - the app engine: C++ motion.hpp computes the same numbers (the same hash), seq3.cpp trigger / dispatch / Orbit, dunk.hpp
     TrackMod.sweep, MelodicTrack / Bris sweepAt; S.mo goes in the project (135 PKEYS), so saving, undo and the app get it.
   - where it is set: the track's long-press / right-click menu ("motion", 256p), the synth screen (its own section, after fx),
     Orbit's card (a MOTION button beside FX: the selected sound). ================= */
(()=>{
  const obj=v=>!!v&&typeof v==='object'&&!Array.isArray(v),cl=(v,a,b)=>Math.max(a,Math.min(b,v));
  const DEF={a:.5,p:.25,s:.55,d:.3,t:.3,l:.25,j:.15,dir:0,lk:0};
  const SWEEP_ENG=new Set(['analog','acid','fm','sub','pluck','super','strak','sh101','mini','grime','chip','bris']);
  const mo=key=>{if(!obj(S.mo))S.mo={};return S.mo[key]};
  const on=m=>obj(m)&&+m.a>.0001;
  /* ---- the numbers (motion.hpp: the same) ---- */
  const fnv=s=>{let h=0x811c9dc5;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i)&255;h=Math.imul(h,0x01000193)>>>0}return h>>>0};
  const mix=h=>{h>>>=0;h^=h>>>16;h=Math.imul(h,0x85ebca6b)>>>0;h^=h>>>13;h=Math.imul(h,0xc2b2ae35)>>>0;h^=h>>>16;return h>>>0};
  const rnd=(sd,kid,g,k)=>mix((sd^Math.imul(kid,0x9E3779B1)^Math.imul(g,0x85EBCA77)^Math.imul(k+1,0xC2B2AE3D))>>>0)/4294967296;
  function compute(key,m,g){const a=cl(+m.a||0,0,1),f=k=>cl(+m[k]||0,0,1),kid=fnv(key),g64=(((g|0)%64)+64)%64,sd=(+m.sd>>>0),r=[];
    for(let k=0;k<8;k++)r.push(m.lk?rnd(sd,kid,g64,k):Math.random());const u=k=>r[k]*2-1,dir=+m.dir|0;
    const mag=a*f('s')*r[1],sign=dir===1?1:dir===2?-1:(r[2]<.5?-1:1);
    return {st:a*f('p')*12*u(0),ct:a*f('p')*35*u(0),sw:sign*mag*2400,tau:.015+.2*r[3],dc:a*f('d')*.35*u(4),lsMul:Math.pow(2,a*f('d')*1.2*u(4)),tn:a*f('t')*.4*u(5),lv:1-a*f('l')*.65*r[6],dl:a*f('j')*.03*r[7]}}
  const G=()=>typeof gstep==='number'?gstep:0;
  function hit(key){const m=mo(key);return on(m)?compute(key,m,G()):null}
  /* ---- a synth track's detune node (its sounding notes follow it, as the app's sweepAt) ---- */
  const BN={};let CUR=null;
  function node(id,c){c=c||ctx;if(!c)return null;let b=BN[id];if(b&&b.ctx===c)return b;const was=CUR;CUR=null;
    try{const cs=c.createConstantSource();cs.offset.value=0;cs.start();b=BN[id]={ctx:c,cs};return b}catch(e){globalThis.__el&&globalThis.__el(e);return null}finally{CUR=was}}
  function sweep(id,t,ct,sw,tau){if(!SWEEP_ENG.has(S.inst&&S.inst[id]))return;const b=node(id);if(!b)return;
    try{const o=b.cs.offset;o.cancelScheduledValues(t);o.setValueAtTime(ct+sw,t);if(Math.abs(sw)>.5)o.setTargetAtTime(ct,t,tau)}catch(e){globalThis.__el&&globalThis.__el(e)}}
  {const _m=melVoice0;melVoice0=function(id){const was=CUR;CUR=(typeof SCHED!=='undefined'&&SCHED&&on(mo(id))&&SWEEP_ENG.has(S.inst&&S.inst[id]))?id:null;try{return _m.apply(this,arguments)}finally{CUR=was}}}
  const hook=(proto,name)=>{const f=proto[name];if(!f||f.__mo)return;const w=function(){const n=f.apply(this,arguments);
      try{if(CUR&&n&&n.detune){const b=node(CUR,this);if(b&&b.ctx===this){b.cs.connect(n.detune);n.addEventListener('ended',()=>{try{b.cs.disconnect(n.detune)}catch(_){}})}}}catch(e){globalThis.__el&&globalThis.__el(e)}return n};
    w.__mo=1;proto[name]=w};
  {const P=(window.BaseAudioContext||window.AudioContext||{}).prototype;if(P){hook(P,'createOscillator');hook(P,'createBufferSource')}}
  /* ---- the editor ---- */
  const LBL=[['p','pitch'],['s','sweep'],['d','length'],['t','tone'],['l','level'],['j','timing']];
  const kindOf=key=>/^o\d$/.test(key)?'orbit':((TRACKS.find(t=>t.id===key)||{}).mel?'synth':'drum');
  const nameOf=key=>{if(/^o\d$/.test(key)){try{return 'orbit · '+String(S.dunk.p[+key[1]].name||('sound '+(+key[1]+1))).toLowerCase()}catch(e){return 'orbit '+(+key[1]+1)}}const i=TRACKS.findIndex(t=>t.id===key);return i<0?key:(typeof trkLabel==='function'?trkLabel(i,16):TRACKS[i].name).toLowerCase()};
  const colOf=key=>{if(/^o\d$/.test(key))return '#E9C54A';const t=TRACKS.find(t=>t.id===key);return (t&&t.hex)||'#E9C54A'};
  function ensure(key){let m=mo(key);if(!obj(m)){m=S.mo[key]=Object.assign({},DEF,{a:0,sd:(Math.random()*4294967296)>>>0})}return m}
  const touch=()=>{try{pushHist()}catch(e){}};
  /* the controls into a box: on / off, amount, the six, direction, lock, new seed. Used by the dialog and the synth screen. */
  function controls(box,key){const k=kindOf(key);box.innerHTML='';box.classList.add('mo-box');
    const head=document.createElement('div');head.className='mo-row';box.appendChild(head);
    const onB=document.createElement('button');onB.className='mo-on';head.appendChild(onB);
    const dirB=document.createElement('div');dirB.className='mo-seg';dirB.innerHTML=['either','up','down'].map((t,i)=>`<button data-d="${i}">${t}</button>`).join('');head.appendChild(dirB);
    const lkB=document.createElement('button');lkB.className='mo-lk';lkB.title='Locked: the same motion every time round (four bars) · unlocked: new every hit';head.appendChild(lkB);
    const nwB=document.createElement('button');nwB.className='mo-new';nwB.textContent='new';nwB.title='A new seed for the locked motion';head.appendChild(nwB);
    const kn=document.createElement('div');kn.className='mo-kn';box.appendChild(kn);const KN=[];
    const knob=(f,l,big)=>{const el=__dknob(kn,{label:l,min:0,max:1,def:f==='a'?DEF.a:DEF[f],cls:big?'':'sm',get:()=>{const m=mo(key);return obj(m)?(+m[f]||0):0},set:v=>{const m=ensure(key);m[f]=v;if(f==='a'&&v>0&&!m.p&&!m.s&&!m.d&&!m.t&&!m.l&&!m.j)Object.assign(m,DEF,{a:v})},end:()=>{save();paint()},fmt:v=>Math.round(v*100)+'%'});KN.push(el);return el};
    knob('a','amount',true);
    LBL.forEach(([f,l])=>{if(f==='t'&&k==='synth')return;const el=knob(f,l);if(f==='s'&&k==='drum'){const t=TRACKS.find(t=>t.id===key),dk=S.dk&&S.dk[key];if(!(dk&&String(dk).startsWith('dk:')))el.title='Sweep: drums on an Orbit sound (DUNK) only'}});
    const note=document.createElement('p');note.className='mo-note';box.appendChild(note);
    function paint(){const m=mo(key),o=on(m);onB.textContent=o?'on':'off';onB.classList.toggle('on',o);
      dirB.querySelectorAll('button').forEach(b=>b.classList.toggle('on',(obj(m)?(+m.dir|0):0)===+b.dataset.d));
      lkB.textContent=obj(m)&&m.lk?'locked':'free';lkB.classList.toggle('on',!!(obj(m)&&m.lk));nwB.disabled=!(obj(m)&&m.lk);
      KN.forEach(x=>x.refresh&&x.refresh());box.classList.toggle('off',!o);
      note.textContent=k==='synth'&&!SWEEP_ENG.has(S.inst&&S.inst[key])?'this synth takes level, length and timing – pitch and sweep need one of the classic synths or Bris':
        k==='drum'&&!(S.dk&&String(S.dk[key]||'').startsWith('dk:'))?'sweep needs an Orbit sound on this drum (its sound menu) – pitch, length, tone, level and timing work on every drum':
        'every hit its own pitch, sweep, length, tone, level and timing · only the pattern\'s hits move'}
    onB.onclick=()=>{touch();const m=ensure(key);if(on(m)){m.a0=m.a;m.a=0}else{m.a=m.a0>0?m.a0:DEF.a;if(!m.p&&!m.s&&!m.d&&!m.t&&!m.l&&!m.j)Object.assign(m,DEF,{a:m.a})}save();paint()};
    dirB.onclick=e=>{const b=e.target.closest('button[data-d]');if(!b)return;touch();ensure(key).dir=+b.dataset.d;save();paint()};
    lkB.onclick=()=>{touch();const m=ensure(key);m.lk=m.lk?0:1;save();paint()};
    nwB.onclick=()=>{touch();ensure(key).sd=(Math.random()*4294967296)>>>0;save();paint();try{toast('motion · a new seed')}catch(e){}};
    paint();box._paint=paint;return box}
  let dlg=null;
  function close(){if(dlg){dlg.bg.remove();dlg.el.remove();dlg=null}}
  function open(key,x,y){close();try{initAudio()}catch(e){}const bg=document.createElement('div');bg.className='mo-bg';bg.addEventListener('pointerdown',e=>{e.preventDefault();close()});
    const el=document.createElement('div');el.className='mo-dlg';el.style.setProperty('--c',colOf(key));
    el.innerHTML=`<div class="mo-h"><i></i><b>motion</b><small>${nameOf(key)}</small><button class="mo-x" aria-label="Close">×</button></div><div class="mo-in"></div>`;
    el.querySelector('.mo-x').onclick=close;controls(el.querySelector('.mo-in'),key);document.body.append(bg,el);
    const r=el.getBoundingClientRect(),W=innerWidth,H=innerHeight;let L=x!=null?x+12:(W-r.width)/2,T=y!=null?y-20:(H-r.height)/2;if(L+r.width>W-8)L=Math.max(8,(x||W)-r.width-12);if(L<8)L=8;if(T+r.height>H-8)T=H-r.height-8;if(T<8)T=8;el.style.left=L+'px';el.style.top=T+'px';
    dlg={bg,el}}
  addEventListener('keydown',e=>{if(dlg&&e.key==='Escape')close()},true);
  const st=document.createElement('style');st.textContent=`
.mo-bg{position:fixed;inset:0;z-index:9400}
.mo-dlg{position:fixed;z-index:9401;width:min(460px,calc(100vw - 16px));background:#1B1B1C;color:#ECEAE3;border-radius:14px;box-shadow:0 18px 50px rgba(0,0,0,.55),inset 0 0 0 1px rgba(255,255,255,.08);padding:12px 14px 14px;font-family:var(--f-mono)}
.mo-h{display:flex;align-items:center;gap:8px;margin-bottom:10px}.mo-h i{width:8px;height:8px;border-radius:50%;background:var(--c)}.mo-h b{font:600 11px var(--f-mono);letter-spacing:.16em;text-transform:uppercase}
.mo-h small{opacity:.55;font-size:10px;letter-spacing:.06em;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.mo-x{background:none;border:0;color:inherit;font-size:18px;opacity:.6;cursor:pointer}
.mo-box{--dm-ink:#ECEAE3}.mo-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-bottom:12px}
.mo-row button{height:26px;padding:0 10px;border-radius:7px;border:0;background:rgba(255,255,255,.06);box-shadow:inset 0 0 0 1px rgba(255,255,255,.12);color:#ECEAE3;font:500 10px var(--f-mono);letter-spacing:.08em;text-transform:uppercase;cursor:pointer}
.mo-row button.on{background:#E9C54A;color:#17181A;box-shadow:none}.mo-row button:disabled{opacity:.35;cursor:default}
.mo-seg{display:flex;gap:2px;padding:2px;border-radius:8px;background:rgba(255,255,255,.04)}.mo-seg button{height:22px;box-shadow:none;background:none}
.mo-kn{display:flex;flex-wrap:wrap;gap:10px 6px;align-items:flex-end}.mo-kn .dk:first-child{--dk-sz:64px;margin-right:6px}
.mo-box.off .mo-kn .dk:not(:first-child),.mo-box.off .mo-seg,.mo-box.off .mo-lk,.mo-box.off .mo-new{opacity:.4}
.mo-box .dk-l{color:#ECEAE3!important;opacity:.75}.mo-box .dk-v{color:#ECEAE3}
.mo-note{margin:10px 0 0;font:400 9.5px/1.45 var(--f-mono);opacity:.5;letter-spacing:.03em}
#rs .rs-mo .mo-box{max-width:720px}
.dk-top .dk-mo.on{background:#E9C54A;color:#17181A;box-shadow:none}`;document.head.appendChild(st);
  /* ---- the synth screen: its own section after fx (256zzc), for the channel shown ---- */
  {const R=document.getElementById('rs');if(R){const sec=document.createElement('section');sec.className='rs-sec rs-mo';sec.innerHTML='<h5>motion</h5><div class="mo-in"></div>';
    const css=document.createElement('style');css.textContent='#rs .rs-eng>.rs-mo{order:2;flex:1 1 100%;min-width:0;grid-column:1/-1}';document.head.appendChild(css);let shown='';
    setInterval(()=>{try{if(!document.body.classList.contains('rs-on')){if(sec.parentNode)sec.remove();shown='';return}const eng=R.querySelector('.rs-eng');if(!eng)return;if(sec.parentNode!==eng)eng.appendChild(sec);
      const i=typeof synT==='number'?synT:S.sel,t=TRACKS[i];if(!t||!t.mel)return;const k=t.id+'|'+(S.inst&&S.inst[t.id]);if(k!==shown){shown=k;controls(sec.querySelector('.mo-in'),t.id)}else{const b=sec.querySelector('.mo-box');if(b&&b._paint&&!b.querySelector('.dk.active'))b._paint()}}catch(e){globalThis.__el&&globalThis.__el(e)}},300)}}
  /* ---- Orbit: a MOTION button beside FX, for the selected sound ---- */
  {const card=document.querySelector('.card[data-card="dunk"]');if(card){const put=()=>{const fx=card.querySelector('.dk-fx')||card.querySelector('.dk-imp');if(!fx||card.querySelector('.dk-mo'))return;
      const b=document.createElement('button');b.className='dk-mo';b.textContent='MOTION';b.title='Motion on the selected Orbit sound';b.onclick=ev=>{ev.stopPropagation();const d=S.dunk||{},c=d.sel>=0&&d.sel<8?d.sel:0,r=b.getBoundingClientRect();open('o'+c,r.left,r.bottom+28)};fx.before(b)};
    const paint=()=>{const b=card.querySelector('.dk-mo');if(!b)return;let n=0;for(let c=0;c<8;c++)if(on(mo('o'+c)))n++;const t=n?'MOTION '+n:'MOTION';if(b.textContent!==t)b.textContent=t;b.classList.toggle('on',n>0)};
    put();new MutationObserver(put).observe(card,{childList:true,subtree:true});setInterval(paint,500)}}
  window.MOTION={hit,compute,sweep,open,close,controls,on:key=>on(mo(key)),_rnd:rnd,_fnv:fnv,SWEEP_ENG};
})();
