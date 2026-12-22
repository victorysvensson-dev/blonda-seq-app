/* ================= NOTE TOOLS – per synth track, in front of the synth (v491) =================
   What they are: five small tools that change the notes a synth track's pattern plays, without touching the notes you wrote:
     scale  – every note is moved to the nearest note of the Starter's key
     chord  – every note gets more notes above it: an octave, a fifth, or the triad / seventh that belongs to the key
     arp    – notes that sound together are played one at a time (up, down, up-down, random; 1/8, 1/16, 1/32; 1–3 octaves)
     strum  – the notes of a chord start a little after each other, from the lowest
     human  – small differences in timing and strength, the same every time it plays (not random again each bar)
   They work in that order. Off = the track plays exactly as before.

   Connections (checked before building):
   - state: S.nfx[trackId] = {sc, ch, arp, rate, oct, st, hu} (in PKEYS: saved, loaded and undone with the project). A project
     without it, or an older version opening a newer project, simply has no tools. Nothing else in the project changes:
     S.roll keeps the notes as written, so the piano roll, the tracker, the clips and the Starter's writing see what they
     always saw. The tools are a view of the roll at play time (roll(pi, id)), cached until the notes or settings change.
   - the page's sequencer (110) asks roll() for a melodic track's notes instead of reading S.roll directly; everything after
     that is the same (swing, nudge, ratchet, probability, glide when no tool makes new notes, the Starter's follow).
   - the app's C++ engine: the project it is sent (234c json()) carries the same worked-out notes in "roll" for the tracks
     that have a tool on, so it plays them with its own unchanged code – a note may start between steps there as here
     (seq3.cpp reads s as a float). Nothing to port. Export through the engine gets them the same way.
   - MIDI export (173) writes the worked-out notes, so the file matches what is heard.
   - not covered: notes played live on the keyboard / pads / MIDI in (they go straight to the synth), and the drum tracks.
   - UI: a "notes" row in the synth card (256q), for the track the card shows. iPad / Mac / phone: the row wraps.
   (v512) keys and pad also have the old auto-chord (S.chord[id], 105 melVoice0: a single note plays the key's chord; the
   C++ engine reads it as chord.keys / chord.pad). It was only switchable in the piano roll, so the row said "chord off"
   while a step on pad played a chord (Victory: "klickar i en ton i pad … så spelar den ackord?"). Now chord shows it as
   "auto" and picks it like the other values (auto = S.chord on, every other value = S.chord off); a new project starts
   with auto off (135 freshData), saved projects keep theirs. */
(()=>{const SC={dur:[0,2,4,5,7,9,11],moll:[0,2,3,5,7,8,10]};
  const key=()=>{try{const P=stx();return {root:(((P.root|0)%12)+12)%12,sc:typeof stxScale==='function'?stxScale(P):(SC[P.mode]||SC.moll),k:(P.root|0)+':'+P.mode+':'+(P.sc||'')}}   /* (v540) the Starter's scale, eastern ones too */catch(e){return {root:0,sc:SC.moll,k:'0'}}};
  const inSc=(K,n)=>K.sc.includes((((n-K.root)%12)+12)%12);
  const snap=(K,n)=>{if(inSc(K,n))return n;for(let d=1;d<7;d++){if(inSc(K,n-d))return n-d;if(inSc(K,n+d))return n+d}return n};
  const up=(K,n,deg)=>{let m=n;for(let k=0;k<deg;k++){do{m++}while(!inSc(K,m))}return m};
  const hash=(a,b,c)=>{let h=2166136261^(a*374761393+b*668265263+c*2246822519);h=Math.imul(h^(h>>>15),2246822507);h=Math.imul(h^(h>>>13),3266489909);return ((h^(h>>>16))>>>0)/4294967296};
  const cfg=id=>{const o=S.nfx&&typeof S.nfx==='object'&&S.nfx[id];return o&&typeof o==='object'?o:null};
  const active=c=>!!(c&&(c.sc||c.ch||c.arp||c.st||c.hu));
  function work(pi,id,src,c){const K=key(),tix=Math.max(0,TRACKS.findIndex(t=>t.id===id));
    let N=src.map((x,i)=>({s:+x.s||0,l:Math.max(.01,+x.l||1),n:x.n|0,v:x.v==null?.72:+x.v,id:x.id,g:x.g,_i:i}));
    if(c.sc)N.forEach(x=>{x.n=snap(K,x.n)});
    if(c.ch){const add=[];N.forEach(x=>{let ext;if(c.ch==='oct')ext=[12];else if(c.ch==='5th')ext=[7];else{const b=snap(K,x.n);ext=(c.ch==='7th'?[2,4,6]:[2,4]).map(d=>up(K,b,d)-x.n)}
        ext.forEach(d=>{if(x.n+d<=127)add.push({s:x.s,l:x.l,n:x.n+d,v:x.v*.9,_i:x._i})})});
      /* two written notes can ask for the same added note: it sounds once (the written note, or the first one, stays) */
      const seen=new Set(N.map(x=>Math.round(x.s*1000)+':'+x.n));add.forEach(x=>{const k=Math.round(x.s*1000)+':'+x.n;if(!seen.has(k)){seen.add(k);N.push(x)}})}
    if(c.arp){const r=+c.rate||1,oct=Math.max(1,Math.min(3,c.oct|0||1)),out=[];let idx=0,last='';
      /* a note joins at the first arp step at or after its start (never before it was written) and stays for at least one step */
      const span=N.map(x=>{const a=Math.ceil(x.s/r-1e-4)*r;return {a,b:Math.max(x.s+x.l,a+r),n:x.n,v:x.v}});
      for(let t=0;t*r<16-1e-6;t++){const ts=t*r,held=span.filter(x=>x.a<=ts+1e-4&&ts<x.b-1e-4);if(!held.length){last='';continue}
        const ns=[...new Set(held.map(x=>x.n))].sort((p,q)=>p-q),k=ns.join(',');if(k!==last){idx=0;last=k}
        let seq=[];for(let o=0;o<oct;o++)ns.forEach(n=>{if(n+12*o<=127)seq.push(n+12*o)});
        if(c.arp==='down')seq.reverse();else if(c.arp==='updown'&&seq.length>2)seq=seq.concat(seq.slice(1,-1).reverse());
        const n=c.arp==='rand'?seq[Math.floor(hash(tix,pi,t)*seq.length)%seq.length]:seq[idx%seq.length];idx++;
        out.push({s:ts,l:Math.max(.05,r*.8),n,v:Math.max(...held.map(x=>x.v)),_i:t})}
      N=out}
    else if(c.st){const by=new Map();N.forEach(x=>{const k=Math.round(x.s*1000);(by.get(k)||by.set(k,[]).get(k)).push(x)});
      by.forEach(g=>{if(g.length<2)return;g.sort((p,q)=>p.n-q.n);g.forEach((x,k)=>{const d=k*(+c.st)/g.length;x.s+=d;x.l=Math.max(.05,x.l-d)})})}
    if(c.hu){const a=[0,.025,.05,.09][c.hu|0]||0,vv=[0,.06,.11,.18][c.hu|0]||0;N.forEach((x,j)=>{const h1=hash(tix+11,pi,x._i*7+j),h2=hash(tix+29,pi,x._i*13+j);x.s=Math.max(0,x.s+(h1*2-1)*a);x.v=Math.max(.05,Math.min(1,x.v*(1+(h2*2-1)*vv)))})}
    const keep=!c.arp;return N.filter(x=>x.s<16).map(x=>{const o={s:+x.s.toFixed(4),l:+x.l.toFixed(4),n:x.n,v:+x.v.toFixed(3)};if(keep&&x.id){o.id=x.id;if(x.g)o.g=x.g}return o})}
  const cache=new Map();
  function roll(pi,id){const src=(S.roll&&S.roll[pi]&&S.roll[pi][id])||[],c=cfg(id);if(!active(c)||!src.length)return src;
    const k=JSON.stringify(c)+'|'+((c.sc||c.ch==='tri'||c.ch==='7th')?key().k:'')+'|'+JSON.stringify(src),ck=pi+':'+id,hit=cache.get(ck);if(hit&&hit.k===k)return hit.v;
    let v=src;try{v=work(pi,id,src,c)}catch(e){globalThis.__el&&globalThis.__el(e);v=src}cache.set(ck,{k,v});return v}
  const any=()=>{const o=S.nfx;if(!o||typeof o!=='object')return false;for(const id in o)if(active(o[id]))return true;return false};
  /* the whole roll as it plays (for the engine's project and the MIDI file); the tracks without a tool keep their own array */
  function all(){if(!any())return S.roll;return S.roll.map((p,pi)=>{const q=Object.assign({},p);for(const id in S.nfx)if(active(S.nfx[id])&&p&&p[id])q[id]=roll(pi,id);return q})}
  window.__nfx={roll,any,all,active:id=>active(cfg(id))};

  /* ---------- the row in the synth card ---------- */
  const card=document.querySelector('.card[data-card="synth"]'),x=card&&card.querySelector('.sy-x');if(!x)return;
  const st=document.createElement('style');st.textContent=`
.sy-x .nfx-row{display:flex;flex-wrap:wrap;gap:5px}
.sy-x .nfx-row button{height:30px;padding:0 10px;border:0;background:none;color:rgba(var(--dk-ink,236,234,227),.62);font:500 10px var(--f-mono);letter-spacing:.04em;box-shadow:inset 0 0 0 1px var(--dk-line,rgba(255,255,255,.14));cursor:pointer;white-space:nowrap}
.sy-x .nfx-row button b{font-weight:500;color:rgba(var(--dk-ink,236,234,227),.9);margin-left:6px}
.sy-x .nfx-row button.on{background:#E8E6DC;color:#17181A;box-shadow:none}.sy-x .nfx-row button.on b{color:#17181A}
.sy-x .nfx-row button[hidden]{display:none}
.sy-x .nfx-h{margin:6px 0 0;font:400 9px/1.4 var(--f-mono);color:rgba(var(--dk-ink,236,234,227),.4)}`;document.head.appendChild(st);
  const sec=document.createElement('div');sec.className='ed-sec';sec.setAttribute('data-noi18n','');sec.textContent='notes';
  const row=document.createElement('div');row.className='nfx-row';row.setAttribute('data-noi18n','');
  const hint=document.createElement('p');hint.className='nfx-h';hint.setAttribute('data-noi18n','');hint.textContent='change what the pattern plays · the notes you wrote stay as they are';
  x.appendChild(sec);x.appendChild(row);x.appendChild(hint);
  const TI=()=>{const i=typeof synT==='number'?synT:S.sel;return TRACKS[i]&&TRACKS[i].mel?i:TRACKS.findIndex(t=>t.mel)};
  const DEF=[['sc','scale',[[0,'off'],[1,'key']]],['ch','chord',[['','off'],['oct','octave'],['5th','fifth'],['tri','triad'],['7th','seventh']]],
    ['arp','arp',[['','off'],['up','up'],['down','down'],['updown','up-down'],['rand','random']]],['rate','rate',[[2,'1/8'],[1,'1/16'],[.5,'1/32']]],['oct','octaves',[[1,'1'],[2,'2'],[3,'3']]],
    ['st','strum',[[0,'off'],[.2,'light'],[.4,'medium'],[.7,'wide']]],['hu','human',[[0,'off'],[1,'little'],[2,'some'],[3,'loose']]]];
  const BASE={sc:0,ch:'',arp:'',rate:1,oct:1,st:0,hu:0};
  row.innerHTML=DEF.map(([k,l])=>`<button data-n="${k}">${l}<b></b></button>`).join('');
  const AUTO=id=>(id==='keys'||id==='pad')&&!(S.chord&&S.chord[id]===0);   /* the old auto-chord on (see the header) */
  const OPTS=(id,key,opts)=>key==='ch'&&(id==='keys'||id==='pad')?[['auto','auto']].concat(opts):opts;
  const cur=(id,key,c)=>key==='ch'&&AUTO(id)?'auto':c[key];
  let pk='';function paint(){const t=TRACKS[TI()];if(!t)return;const c=Object.assign({},BASE,cfg(t.id)||{}),k=t.id+JSON.stringify(c)+AUTO(t.id);if(k===pk)return;pk=k;
    DEF.forEach(([key,,opts0])=>{const opts=OPTS(t.id,key,opts0);c.__=cur(t.id,key,c);const b=row.querySelector('[data-n="'+key+'"]'),o=opts.find(e=>e[0]===c.__)||opts[0];b.querySelector('b').textContent=o[1];
      b.classList.toggle('on',key!=='rate'&&key!=='oct'&&!!c.__);if(key==='rate'||key==='oct')b.hidden=!c.arp;if(key==='st')b.hidden=!!c.arp})}
  row.addEventListener('click',e=>{const b=e.target.closest('[data-n]');if(!b||typeof pickShow!=='function')return;e.stopPropagation();const t=TRACKS[TI()];if(!t)return;
    const [key,label,opts0]=DEF.find(d=>d[0]===b.dataset.n),opts=OPTS(t.id,key,opts0),c=Object.assign({},BASE,cfg(t.id)||{}),sel=Math.max(0,opts.findIndex(o=>o[0]===cur(t.id,key,c)));
    pickShow(b,opts.map(o=>o[1]),sel,i=>{if(!S.nfx||typeof S.nfx!=='object'||Array.isArray(S.nfx))S.nfx={};const n=Object.assign({},BASE,cfg(t.id)||{});let v=opts[i][0];
      if(key==='ch'&&(t.id==='keys'||t.id==='pad')){if(!S.chord||typeof S.chord!=='object')S.chord={};S.chord[t.id]=v==='auto'?1:0;if(v==='auto')v=''}
      n[key]=v;
      if(active(n))S.nfx[t.id]=n;else delete S.nfx[t.id];try{save()}catch(er){globalThis.__el&&globalThis.__el(er)}pk='';paint();toast(t.name.toLowerCase()+' · '+label+' '+opts[i][1])})});
  setInterval(()=>{if(card.offsetParent||card.closest('.fullhost')||x.closest('#rs'))paint()},300);paint();
})();
