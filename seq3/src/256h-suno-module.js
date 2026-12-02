/* ================= (v365) SUNO – loops made by Suno on the user's own Suno account, straight into SEQ.3. Only in the app
   (iPad, iPhone, Mac): the app signs in to the user's suno.com account (SunoBridge.swift) and every sound uses their own Suno
   credits and lands in their own Suno library; nothing of BLONDA's is involved. Suno's Sounds needs a Pro plan.
   You write what you look for; Suno gets it with the song's tempo and key and makes two sounds. Each is downloaded, cut to
   whole bars at the song's tempo (a loop) and put in the sound library; the first goes into an empty loop slot.
   Claude is optional: with the user's own Claude key (from the Claude Console) the text is first turned into a sharper
   description for Suno, and Claude may pick the key. Without a key the text goes to Suno as written. ================= */
(()=>{const N=window.BLONDA_NATIVE,card=document.querySelector('.card[data-card="suno"]');if(!card)return;
  /* the card is in the page from the start (so it can be dragged, folded and so on like every card); outside the app it goes */
  if(!N||!N.suno){card.remove();return}
  const st=document.createElement('style');st.textContent=`
.card.suno .sn-b{display:flex;flex-direction:column;gap:10px;font-family:var(--f-mono)}
.sn-row{display:flex;gap:6px;flex-wrap:wrap;align-items:center}
.sn-in{width:100%;box-sizing:border-box;min-height:64px;resize:vertical;padding:10px 12px;border:0;border-radius:0;background:#141517;color:#F5F5F2;
  box-shadow:inset 0 0 0 1px #373738;font:500 13px/1.4 var(--f-mono);outline:none;-webkit-user-select:text;user-select:text}
.sn-in:focus{box-shadow:inset 0 0 0 1px #4E4F52}
.sn-in::placeholder{color:rgba(245,245,242,.35)}
.sn-bt{height:34px;padding:0 12px;border:0;border-radius:0;background:transparent;color:#F5F5F2;box-shadow:inset 0 0 0 1px #373738;font:500 10.5px var(--f-mono);letter-spacing:.04em;cursor:pointer;white-space:nowrap}
.sn-bt:hover{box-shadow:inset 0 0 0 1px #4E4F52;background:rgba(255,255,255,.03)}
.sn-bt.on{background:#E8E6DC;color:#141516;box-shadow:none}
.sn-bt.go{background:#F2C418;color:#111211;box-shadow:none}
.sn-bt[disabled]{opacity:.35;pointer-events:none}
.sn-bt.sm{height:28px;padding:0 9px;font-size:10px}
.sn-lab{display:flex;align-items:center;gap:10px;font:500 9.5px var(--f-mono);letter-spacing:.14em;text-transform:lowercase;color:rgba(245,245,242,.5)}
.sn-lab::after{content:"";flex:1;height:1px;background:#373738}
.sn-st{font-size:10px;letter-spacing:.04em;color:rgba(245,245,242,.6);min-height:14px;line-height:1.5}
.sn-st.err{color:#FF8A78}.sn-st.busy::before{content:"";display:inline-block;width:6px;height:6px;margin-right:7px;background:#F2C418;vertical-align:middle;animation:snP 1s steps(2) infinite}
@keyframes snP{50%{opacity:.2}}
.sn-res{display:flex;flex-direction:column;gap:6px}
.sn-it{display:grid;grid-template-columns:34px minmax(0,1fr) auto;gap:10px;align-items:center;padding:8px;box-shadow:inset 0 0 0 1px #373738}
.sn-it .pl{width:34px;height:34px;padding:0;display:grid;place-items:center}
.sn-it .pl svg{width:12px;height:12px;fill:currentColor}
.sn-it b{display:block;font:500 11.5px var(--f-mono);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sn-it small{display:block;font-size:9.5px;color:rgba(245,245,242,.5);margin-top:2px}
.sn-it .to{display:flex;gap:4px}
.sn-tr{margin:0;padding:8px 10px;max-height:240px;overflow:auto;white-space:pre-wrap;word-break:break-all;font:500 9.5px/1.5 var(--f-mono);color:rgba(245,245,242,.75);background:#141517;box-shadow:inset 0 0 0 1px #373738;-webkit-user-select:text;user-select:text}
.sn-hint{font-size:9.5px;line-height:1.55;color:rgba(245,245,242,.45)}
.sn-key{display:flex;gap:6px}.sn-key input{flex:1;min-width:0;height:34px;box-sizing:border-box;padding:0 10px;border:0;border-radius:0;background:#141517;color:#F5F5F2;box-shadow:inset 0 0 0 1px #373738;font:500 11px var(--f-mono);outline:none}
body.look-dots .card.suno .sn-bt.go{background:#E8E6DC;color:#17181A}`;document.head.appendChild(st);

  /* a saved layout from before the card existed: it goes right after the loops card */
  const lpCard=document.querySelector('.card[data-card="loops"]');
  if(lpCard&&S.layout&&!Object.values(S.layout).flat().includes('suno'))lpCard.after(card);
  const B=card.querySelector('.sn-b');
  const PK='blonda.suno';let P={q:'',loop:1,key:1};try{Object.assign(P,JSON.parse(localStorage.getItem(PK)||'{}'))}catch(e){globalThis.__el&&globalThis.__el(e)}
  const keepP=()=>{try{localStorage.setItem(PK,JSON.stringify(P))}catch(e){globalThis.__el&&globalThis.__el(e)}};
  let logging=false,TR=[];/* (v366) the app tells each step of the sign-in */N._snStep=m=>{if(logging)say(m)};
  let ST={suno:false,claude:false},busy=false,RES=[],settings=false,msg='',err=false;

  /* the song's key: the Starter's key (root 0–11 from C, its mode) */
  const NOTES=['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
  function songKey(){try{const p=stx(),r=((Math.round(p.root||0)%12)+12)%12,minor=!/^(dur|lyd|mix|maj)/i.test(String(p.mode||'moll'));return NOTES[r]+(minor?'m':'')}catch(e){return null}}
  const bpmNow=()=>Math.max(1,Math.min(300,Math.round(S.bpm||120)));

  const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  function render(){
    if(!ST.suno){B.innerHTML=`<div class="sn-hint">Make loops and sounds with Suno, in the song's tempo and key, straight into the loop slots.
      It uses your own Suno account (Pro plan): each sound costs 1 Suno credit and is saved in your Suno library too.</div>
      <div class="sn-row"><button class="sn-bt go" data-a="login" ${logging?'disabled':''}>connect suno</button></div><div class="sn-st${err?' err':''}${logging?' busy':''}">${esc(msg)}</div>
      ${TR.length?`<div class="sn-lab">what suno answered</div><pre class="sn-tr">${esc(TR.join('\n'))}</pre><div class="sn-row"><button class="sn-bt sm" data-a="copytr">copy</button></div>`:''}`;$('#snRead').textContent='not connected';bind();return}
    const k=songKey();
    B.innerHTML=`<textarea class="sn-in" id="snQ" maxlength="400" placeholder="what are you looking for? e.g. dusty boom bap drums, warm rhodes chords, airy vocal chops"></textarea>
      <div class="sn-row"><button class="sn-bt${P.loop?' on':''}" data-a="loop">${P.loop?'loop':'one-shot'}</button>
        <button class="sn-bt on" data-a="noop" title="Suno makes it in the song's tempo">${bpmNow()} bpm</button>
        <button class="sn-bt${P.key&&k?' on':''}" data-a="key" title="Suno makes it in the song's key">${k?(P.key?'key '+k:'any key'):'any key'}</button>
        <button class="sn-bt go" data-a="gen" ${busy?'disabled':''} style="margin-left:auto">generate</button></div>
      <div class="sn-st${err?' err':''}${busy?' busy':''}">${esc(msg)}</div>
      ${RES.length?'<div class="sn-lab">made</div>'+(RES.some(r=>r.todo)?'<div class="sn-hint">get brings a sound into SEQ.3 · each uses 1 Suno download credit</div>':'')+'<div class="sn-res" id="snRes"></div>':''}
      <div class="sn-row"><button class="sn-bt sm" data-a="set">${settings?'close':'settings'}</button><span class="sn-hint">claude ${ST.claude?'on · sharper descriptions':'off'}</span></div>
      ${settings?`<div class="sn-lab">claude (optional)</div><div class="sn-hint">With your own Claude API key (from console.anthropic.com) Claude turns your words into a sharper description for Suno. The key stays on this device.</div>
        <div class="sn-key"><input id="snK" type="password" autocomplete="off" placeholder="${ST.claude?'key saved · paste a new one to replace':'sk-ant-…'}"><button class="sn-bt" data-a="ksave">save</button>${ST.claude?'<button class="sn-bt" data-a="kdel">remove</button>':''}</div>
        <div class="sn-lab">suno</div><div class="sn-row"><button class="sn-bt" data-a="logout">sign out of suno</button></div>`:''}`;
    const q=$('#snQ');q.value=P.q||'';q.oninput=()=>{P.q=q.value;keepP()};q.onkeydown=e=>{if(e.key==='Enter'&&(e.metaKey||e.ctrlKey))gen()};
    $('#snRead').textContent=busy?'making…':'loops';
    const box=$('#snRes');if(box)RES.forEach((r,i)=>{const it=document.createElement('div');it.className='sn-it';
      it.innerHTML=`<button class="sn-bt pl" title="listen"><svg viewBox="0 0 16 16"><path d="M4.5 3v10l8.5-5z"/></svg></button><div><b></b><small></small></div><div class="to"></div>`;
      it.querySelector('b').textContent=r.name;it.querySelector('small').textContent=r.info;
      it.querySelector('.pl').onclick=()=>preview(r);
      const to=it.querySelector('.to');
      if(r.todo){const g=document.createElement('button');g.className='sn-bt sm go';g.textContent=r.busy?'…':'get';g.title='Bring it into SEQ.3 (uses 1 Suno download credit)';g.onclick=()=>getOne(r);to.appendChild(g);
        const pl=it.querySelector('.pl');pl.title='listen in the Suno app or Safari (free)';pl.onclick=()=>listen(r);box.appendChild(it);return}
      if(r.sid&&SMP.get(r.sid)&&SMP.get(r.sid).kind==='loop'){[0,1,2,3].forEach(k=>{const b=document.createElement('button');b.className='sn-bt sm'+(S.loops[k]&&S.loops[k].sid===r.sid?' on':'');b.textContent='L'+(k+1);b.title='Put it in loop slot '+(k+1);
        b.onclick=()=>{const sm=SMP.get(r.sid);if(sm){assignLoop(sm,k);render()}};to.appendChild(b)})}
      const c=document.createElement('button');c.className='sn-bt sm';c.textContent='chop';c.title='Chop it into parts on a free drum track';c.onclick=()=>chopIt(r);to.appendChild(c);
      /* (v376) key: the Starter (and the synths that follow it) take key and chords from this sound */
      const kb=document.createElement('button');kb.className='sn-bt sm';kb.textContent='key';kb.title='Key and chords from this sound to the Starter, so the synths play in the same key';
      kb.onclick=async()=>{const sm=SMP.get(r.sid);if(!sm)return;initAudio();await ensureBuf(sm);if(!sm.buf)return;const A=window.__keyFromLoop&&window.__keyFromLoop.apply(sm,(S.loops||[]).find(l=>l&&l.sid===sm.id));if(A)say(`${STX_NN[A.root]} ${A.mode==='moll'?'minor':'major'} · ${A.names.join(' ')} → Starter`)};to.appendChild(kb);
      box.appendChild(it)});
    bind()}
  function bind(){B.querySelectorAll('[data-a]').forEach(b=>b.onclick=()=>act(b.dataset.a))}
  const say=(m,e)=>{msg=m||'';err=!!e;render()};

  async function act(a){
    if(a==='login'){logging=true;TR=[];say('connecting…');try{await N.suno.login();ST.suno=true;logging=false;say('connected · write what you look for')}catch(e){logging=false;try{TR=N.suno.trace?await N.suno.trace():[]}catch(_){TR=[]}say(e.message==='cancelled'?'sign-in closed · what Suno answered is below':'could not connect: '+e.message,1)}}
    else if(a==='copytr'){try{await navigator.clipboard.writeText(TR.join('\n'));say('copied')}catch(e){say('could not copy',1)}}
    else if(a==='logout'){await N.suno.logout().catch(()=>{});ST.suno=false;settings=false;say('')}
    else if(a==='loop'){P.loop=P.loop?0:1;keepP();render()}
    else if(a==='key'){P.key=P.key?0:1;keepP();render()}
    else if(a==='set'){settings=!settings;render()}
    else if(a==='ksave'){const v=($('#snK')||{}).value||'';if(!v.trim())return;try{const r=await N.suno.claudeKey(v.trim());ST.claude=!!r.claude;say('Claude key saved')}catch(e){say(e.message,1)}}
    else if(a==='kdel'){const r=await N.suno.claudeKey('').catch(()=>({claude:false}));ST.claude=!!r.claude;say('Claude key removed')}
    else if(a==='gen')gen()}

  /* reads a field anywhere in Suno's answer */
  function dig(o,key,d=0){if(!o||typeof o!=='object'||d>6)return undefined;if(key in o)return o[key];for(const v of Object.values(o)){const r=dig(v,key,d+1);if(r!==undefined)return r}return undefined}
  function audioUrl(c){if(!c)return null;for(const k of ['audio_url','audioUrl','wav_url','url','stream_audio_url'])if(typeof c[k]==='string'&&/^https:/.test(c[k])&&!/suno\.com\/song\//.test(c[k]))return c[k];
    let hit=null;(function walk(o,d){if(hit||!o||typeof o!=='object'||d>4)return;for(const v of Object.values(o)){if(typeof v==='string'&&/^https:\/\/\S+\.(mp3|wav|m4a)(\?|$)/i.test(v)){hit=v;return}walk(v,d+1)}})(c,0);return hit}

  async function describe(q,k){if(!ST.claude)return null;
    const sys='You write descriptions for Suno\'s Sounds generator, which makes short loops and one-shots (not songs). Answer with JSON only: {"description": string under 200 characters, concrete about instruments, sound, feel and genre, no artist names, no tempo or key in it}, "key": one of C C# D D# E F F# G G# A A# B with an optional m for minor, or null to keep the song\'s key}.';
    const pr=`The producer wants: ${q}\nThe song: ${bpmNow()} bpm${k?', key '+k:''}. It should be ${P.loop?'a seamless loop':'a one-shot'}.`;
    try{const t=await N.suno.claude(sys,pr),m=t.match(/\{[\s\S]*\}/);if(!m)return null;const o=JSON.parse(m[0]);return o&&typeof o.description==='string'?o:null}catch(e){say('Claude did not answer ('+e.message+') · sending your words as they are');return null}}

  async function gen(){if(busy)return;const q=(P.q||'').trim();if(!q){say('write what you look for first',1);return}
    busy=true;RES=[];const k0=P.key?songKey():null;const tempo=bpmNow();
    try{say(ST.claude?'Claude is writing the description…':'asking Suno…');
      let desc=q,key=k0;const c=await describe(q,k0);if(c){desc=c.description;/* the song's key wins; Claude's key only when the key is free */if(!k0&&c.key&&/^[A-G]#?m?$/.test(c.key))key=c.key}
      say('Suno is making two sounds…');
      const args={description:desc.slice(0,500),loop:!!P.loop,tempo,title:q.slice(0,60)};if(key)args.key=key;
      const r=await N.suno.call('sounds-create',args);
      let ids=dig(r,'clip_ids');if(!Array.isArray(ids)){const one=dig(r,'id');ids=one?[one]:[]}
      /* (v373) whatever shape the answer has: the clips' ids are the uuids in it */
      if(!ids.length)ids=[...new Set((JSON.stringify(r)||'').match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi)||[])].slice(0,4);
      if(!ids.length)throw new Error('Suno gave no sounds back: '+String(typeof r==='string'?r:JSON.stringify(r)).slice(0,160));
      let clips=null;
      for(let tries=0;tries<8;tries++){const w=await N.suno.call('audio-wait',{ids:ids.slice(0,12),until:'complete'});
        clips=Array.isArray(w&&w.clips)?w.clips:(w&&typeof w==='object'?[w]:ids.map(id=>({id})));if(clips.every(c=>c&&(c.status==='complete'||c.status==='error'||c.error)))break;say('Suno is still making them…')}
      const ok=(clips||[]).filter(c=>c&&c.status!=='error'&&!c.error);if(!ok.length)throw new Error('Suno could not make the sounds');
      /* (v373) bringing a sound into SEQ.3 is a download on Suno's side, and it uses one of the user's Suno download credits:
         each sound waits under "made" with a get button that says so; nothing is spent without the user pressing it */
      for(const c of ok)RES.push({id:c.id,name:String(c.title||q).slice(0,48),info:'made · in your Suno library',tempo,key,todo:1});
      busy=false;say(`${ok.length} sound${ok.length>1?'s':''} made · press get to bring one into SEQ.3`)}
    catch(e){busy=false;say(e.message||String(e),1)}}

  /* (v374) listen before get: Suno's stream of the clip (as suno.com plays it, no credit), played here and never saved */
  const LIS={a:null,r:null};
  function listenStop(){if(LIS.a){try{LIS.a.pause()}catch(e){}LIS.a=null}LIS.r=null}
  /* (v375) Suno answered 403 to the app playing its stream: listening opens the sound's own page on suno.com in a sheet */
  async function listen(r){listenStop();try{if(N.suno.open)await N.suno.open(r.id);else throw new Error('update the app')}catch(e){say('could not open it on suno.com: '+(e.message||e),1)}}
  /* get: download one made sound (1 Suno download credit), cut it and put it in the library / an empty loop slot */
  async function getOne(r){if(r.busy)return;r.busy=1;r.info='downloading…';render();
    try{let d=null,url=null;
      for(let t=0;t<6;t++){d=await N.suno.call('audio-download',{id:r.id,format:'wav',confirm:true});const st=String(dig(d,'status')||'');url=typeof d==='object'?(d.url||dig(d,'url')):null;if(url||st!=='processing')break;await new Promise(z=>setTimeout(z,1500))}
      if(!url)throw new Error(String(dig(d,'message')||dig(d,'reason')||'Suno gave no file'));
      const f=await N.suno.fetch(url,r.name);const blob=await (await fetch(f.u)).blob();
      const res=await addSound(blob,r.name,r.tempo,r.key);if(!res)throw new Error('the sound could not be read');
      Object.assign(r,res,{todo:0});
      if(res.kind==='loop'){const k=(S.loops||[]).findIndex(L=>!L.sid);const sm=SMP.get(res.sid);if(k>=0&&sm){assignLoop(sm,k);r.info+=' · in loop '+(k+1)}}
      say('in the library'+(r.info.includes('in loop')?'':' · put it in a loop slot'))}
    catch(e){r.info='could not get it: '+(e.message||e);say(r.info,1)}
    r.busy=0;render()}

  /* cut to whole bars at the song's tempo (a loop), save as wav and add to the library like a dropped file */
  async function addSound(blob,title,tempo,key){
    let buf;try{buf=await decode(await blob.arrayBuffer())}catch(e){say('the sound could not be read',1);return null}
    const loop=!!P.loop&&buf.duration>1;let out=buf,bars=0;
    if(loop){const fb=buf.duration*tempo/240;bars=[16,8,4,2,1].find(b=>b<=fb+.06)||1;const n=Math.min(buf.length,Math.round(bars*240/tempo*buf.sampleRate));out=cut(buf,n)}
    const name=('suno '+title).replace(/[\/\\:*?"<>|]+/g,' ').trim()+(loop?` ${tempo}bpm`:'')+(key?' '+key:'');
    const file=new File([wav(out)],name+'.wav',{type:'audio/wav'});
    const before=new Set(SMP.keys());await importFiles([file]);
    const sid=[...SMP.keys()].find(id=>!before.has(id));const sm=sid&&SMP.get(sid);if(!sm)return null;
    return {sid,name:sm.name,kind:sm.kind,info:(sm.kind==='loop'?`${sm.bars} bar${sm.bars>1?'s':''} · ${Math.round(sm.bpm)} bpm`:'one-shot')+(key?' · '+key:'')}}
  function cut(buf,n){const ctxO=new OfflineAudioContext(buf.numberOfChannels,Math.max(1,n),buf.sampleRate),o=ctxO.createBuffer(buf.numberOfChannels,Math.max(1,n),buf.sampleRate),fade=Math.min(n,Math.round(buf.sampleRate*.004));
    for(let c=0;c<buf.numberOfChannels;c++){const s=buf.getChannelData(c).subarray(0,n),d=o.getChannelData(c);d.set(s);for(let i=0;i<fade;i++)d[n-1-i]*=i/fade}return o}
  function wav(b){const ch=b.numberOfChannels,n=b.length,sr=b.sampleRate,dv=new DataView(new ArrayBuffer(44+n*ch*2)),W=(o,s)=>{for(let i=0;i<s.length;i++)dv.setUint8(o+i,s.charCodeAt(i))};
    W(0,'RIFF');dv.setUint32(4,36+n*ch*2,true);W(8,'WAVE');W(12,'fmt ');dv.setUint32(16,16,true);dv.setUint16(20,1,true);dv.setUint16(22,ch,true);dv.setUint32(24,sr,true);dv.setUint32(28,sr*ch*2,true);dv.setUint16(32,ch*2,true);dv.setUint16(34,16,true);W(36,'data');dv.setUint32(40,n*ch*2,true);
    const data=[];for(let c=0;c<ch;c++)data.push(b.getChannelData(c));let o=44;for(let i=0;i<n;i++)for(let c=0;c<ch;c++){const v=Math.max(-1,Math.min(1,data[c][i]));dv.setInt16(o,v<0?v*32768:v*32767,true);o+=2}return dv.buffer}

  /* listen: the library's own preview (it goes to the engine when native audio plays) */
  async function preview(r){const sm=SMP.get(r.sid);if(!sm)return;try{if(typeof previewSample==='function'){previewSample(sm);return}initAudio();await ctx.resume();const b=await ensureBuf(sm);if(!b)return;
    const NP=globalThis.__natPrev;if(NP&&NP.on()){NP.play(sm,b,1,(sm.norm||1)*.8,0,Math.min(8,b.duration));return}
    const s=ctx.createBufferSource(),g=ctx.createGain();s.buffer=b;g.gain.value=(sm.norm||1)*.8;s.connect(g);g.connect(A.dry);s.start()}catch(e){globalThis.__el&&globalThis.__el(e)}}
  /* chop: the sound on the perc track, cut into parts, the sample editor open */
  async function chopIt(r){const sm=SMP.get(r.sid);if(!sm)return;const i=chopFreeDrum();if(i<0){say('all 16 drum tracks are in use · remove one first',1);return}initAudio();await ensureBuf(sm);if(!sm.buf)return;
    assignHit(sm,i);const id=TRACKS[i].id;S.chop[id]={sid:sm.id,cuts:chopAuto(sm,sm.kind==='loop'||sm.buf.duration>1.2?16:'slag')};Object.assign(S.params[id],{decay:1,tone:.5,tune:0});save();openSampleEditor(i)}

  render();N.suno.status().then(s=>{ST.suno=!!(s&&s.suno);ST.claude=!!(s&&s.claude);render()}).catch(e=>{globalThis.__el&&globalThis.__el(e)});
  /* the tempo and key on the buttons follow the song */
  let lastK='';setInterval(()=>{if(busy||!ST.suno||document.activeElement&&document.activeElement.closest&&document.activeElement.closest('.card.suno'))return;const k=bpmNow()+(songKey()||'');if(k!==lastK){lastK=k;render()}},1500);
  window.__suno={render,gen,state:()=>({ST,P,RES,busy,msg})};
})();
