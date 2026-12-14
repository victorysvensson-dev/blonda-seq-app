/* ================= (v473) loop editor: open any loop – from the library, a loop slot or Suno – and cut it =================
   A sheet over the app with the loop's waveform on its own beat grid (bars bright, beats faint). Drag on the wave to select
   (snapped to bars, beats or 16ths, or free); drag a selection's edge to move it.
   - keep: only the selection stays (truncate) · cut: the selection is taken out and the rest joins up · silence · reverse
     (the selection, or all) · fade in / fade out over the selection · louder / softer (1 dB) · find loop: it listens for the
     tempo, the downbeat and the bars that repeat best (256zcs findLoop) and selects them
   - play: the selection (or all) loops, at the loop's own tempo; undo / redo inside the editor
   - save: a new sound in the library ("<name> · edit", the original stays); opened from a loop slot it goes into that slot.
     A loop is saved as whole bars at its own tempo (what the loop slots play in time); a length that is not whole bars is
     filled with silence up to the next bar, and the note says so.
   Thought through: nothing changes until save, and save only adds a library sample (wav, as an import: saved on the device,
   in the cloud library when it is on, sent to the native engine like any sample), so projects, undo and both engines need
   nothing new. Playback in the app goes through the engine's preview (__natPrev), on the web through the page. iPad, Mac and
   phone: the sheet fills the screen; buttons wrap. ================= */
(()=>{if(typeof SMP==='undefined')return;
  const st=document.createElement('style');st.textContent=`
#loopEd{position:fixed;inset:0;z-index:120;background:rgba(10,10,10,.72);display:flex;align-items:center;justify-content:center;padding:max(14px,env(safe-area-inset-top)) 14px max(14px,env(safe-area-inset-bottom))}
#loopEd[hidden]{display:none}
#loopEd .le{width:min(1100px,100%);max-height:100%;overflow:auto;background:#17181A;border:1px solid #2A2B2D;border-radius:18px;padding:16px 16px 14px;display:flex;flex-direction:column;gap:12px;color:#E8E6DC;font:500 12px var(--f-mono,ui-monospace,monospace)}
#loopEd .le-top{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap}
#loopEd .le-top b{font:400 22px var(--f-dot,var(--f-mono));letter-spacing:1px;color:#E9C54A}
#loopEd .le-top .nm{font-size:13px;color:#E8E6DC;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:46ch}
#loopEd .le-top .inf{color:#8A8A86;font-size:11px}
#loopEd .le-top .x{margin-left:auto}
#loopEd .le-wv{position:relative;height:clamp(150px,34vh,300px);background:#0E0F10;border-radius:12px;touch-action:none;cursor:crosshair;overflow:hidden}
#loopEd canvas{position:absolute;inset:0;width:100%;height:100%}
#loopEd .le-row{display:flex;gap:6px;flex-wrap:wrap;align-items:center}
#loopEd .le-row .lb{color:#8A8A86;font-size:10px;letter-spacing:.06em;margin-right:4px}
#loopEd button{font:500 11px var(--f-mono,ui-monospace,monospace);height:32px;padding:0 12px;border-radius:9px;border:1px solid #2C2D2F;background:#1F2022;color:#E8E6DC;cursor:pointer}
#loopEd button.on{background:#E9C54A;color:#17181A;border-color:#E9C54A}
#loopEd button.go{background:#E9C54A;color:#17181A;border-color:#E9C54A}
#loopEd button:disabled{opacity:.35;cursor:default}
#loopEd .le-msg{color:#8A8A86;font-size:11px;min-height:14px}
.lp .ed{height:22px;padding:0 8px;border-radius:99px;font:500 10px var(--f-mono);background:rgba(255,255,255,.07);opacity:.8}
.lp.empty .ed{display:none}`;document.head.appendChild(st);
  const box=document.createElement('div');box.id='loopEd';box.hidden=true;box.innerHTML=`<div class="le" role="dialog" aria-label="Loop editor">
  <div class="le-top"><b>LOOP EDIT</b><span class="nm"></span><span class="inf"></span><button class="x" data-a="close">close</button></div>
  <div class="le-wv"><canvas></canvas></div>
  <div class="le-row"><span class="lb">SNAP</span><button data-snap="bar">bar</button><button data-snap="beat">beat</button><button data-snap="16">1/16</button><button data-snap="off">off</button>
    <span class="lb" style="margin-left:10px">SELECT</span><button data-a="all">all</button><button data-a="find">find loop</button></div>
  <div class="le-row"><button data-a="play" class="go">play</button><button data-a="keep">keep</button><button data-a="cut">cut</button><button data-a="silence">silence</button><button data-a="rev">reverse</button>
    <button data-a="fin">fade in</button><button data-a="fout">fade out</button><button data-a="down">−1 dB</button><button data-a="up">+1 dB</button>
    <button data-a="undo">undo</button><button data-a="redo">redo</button><button data-a="save" class="go" style="margin-left:auto">save</button></div>
  <div class="le-msg"></div></div>`;document.body.appendChild(box);
  const $q=s=>box.querySelector(s),cv=$q('canvas'),wv=$q('.le-wv');
  const E={sm:null,slot:-1,ch:null,sr:48000,bpm:120,sel:null,snap:'beat',undo:[],redo:[],ver:0,play:null,drag:null};
  const len=()=>E.ch?E.ch[0].length:0,dur=()=>len()/E.sr,beatS=()=>60/E.bpm;
  const say=(m)=>{$q('.le-msg').textContent=m||''};
  const info=()=>{const d=dur(),bars=d/(4*beatS());$q('.inf').textContent=`${(+E.bpm.toFixed(2))} bpm · ${+bars.toFixed(2)} bars · ${d.toFixed(2)} s`+(E.sel?` · selected ${((E.sel[1]-E.sel[0])/beatS()).toFixed(2)} beats`:'')};
  const snapT=t=>{const g=E.snap==='bar'?4*beatS():E.snap==='beat'?beatS():E.snap==='16'?beatS()/4:0;if(!g)return Math.max(0,Math.min(dur(),t));return Math.max(0,Math.min(dur(),Math.round(t/g)*g))};
  /* the wave: min / max per pixel, the beat grid, the selection, the playhead */
  let PK=null;function peaks(w){const n=len(),P=new Float32Array(w*2);const c0=E.ch[0],c1=E.ch[1]||c0;for(let x=0;x<w;x++){let a=1,b=-1;const i0=Math.floor(x*n/w),i1=Math.max(i0+1,Math.floor((x+1)*n/w));const st=Math.max(1,(i1-i0)>>8);
      for(let i=i0;i<i1;i+=st){const v=(c0[i]+c1[i])*.5;if(v<a)a=v;if(v>b)b=v}P[2*x]=a;P[2*x+1]=b}return P}
  function draw(){const r=wv.getBoundingClientRect(),dpr=devicePixelRatio||1,W=Math.max(1,Math.round(r.width*dpr)),H=Math.max(1,Math.round(r.height*dpr));if(cv.width!==W||cv.height!==H){cv.width=W;cv.height=H;PK=null}
    const c=cv.getContext('2d');c.clearRect(0,0,W,H);if(!E.ch)return;if(!PK||PK.length!==W*2)PK=peaks(W);const d=dur(),bs=beatS();
    for(let k=1;k*bs<d;k++){const x=Math.round(k*bs/d*W)+.5,bar=k%4===0;c.fillStyle=bar?'rgba(232,230,220,.22)':'rgba(232,230,220,.07)';c.fillRect(x,0,bar?1.5*dpr:dpr,H)}
    if(E.sel){const a=E.sel[0]/d*W,b=E.sel[1]/d*W;c.fillStyle='rgba(233,197,74,.16)';c.fillRect(a,0,b-a,H);c.fillStyle='#E9C54A';c.fillRect(a-dpr,0,2*dpr,H);c.fillRect(b-dpr,0,2*dpr,H)}
    const mid=H/2;c.fillStyle='#6BE28C';for(let x=0;x<W;x++){const a=PK[2*x],b=PK[2*x+1];const y0=mid-b*mid*.95,y1=mid-a*mid*.95;c.fillRect(x,y0,1,Math.max(1,y1-y0))}
    if(E.play){const t=E.play.pos();if(t!=null){c.fillStyle='#fff';c.fillRect(t/d*W-dpr*.75,0,1.5*dpr,H)}}}
  /* selecting: drag on the wave; near an edge (12 px) the edge moves */
  const tAt=e=>{const r=wv.getBoundingClientRect();return Math.max(0,Math.min(1,(e.clientX-r.left)/r.width))*dur()};
  wv.addEventListener('pointerdown',e=>{if(!E.ch)return;e.preventDefault();wv.setPointerCapture(e.pointerId);const t=tAt(e),r=wv.getBoundingClientRect(),px=d=>d/dur()*r.width;
    if(E.sel&&Math.abs(px(t-E.sel[0]))<12)E.drag={edge:0};else if(E.sel&&Math.abs(px(t-E.sel[1]))<12)E.drag={edge:1};else{const s=snapT(t);E.drag={from:s};E.sel=null}draw();info()});
  wv.addEventListener('pointermove',e=>{if(!E.drag)return;const t=snapT(tAt(e));if(E.drag.edge!=null){E.sel[E.drag.edge]=t;if(E.sel[0]>E.sel[1])E.sel.reverse(),E.drag.edge=1-E.drag.edge}else{const a=E.drag.from;E.sel=t>a?[a,t]:[t,a]}draw();info()});
  const up=()=>{if(!E.drag)return;E.drag=null;if(E.sel&&E.sel[1]-E.sel[0]<.005)E.sel=null;draw();info();paintBtns();if(E.play)playStart()};wv.addEventListener('pointerup',up);wv.addEventListener('pointercancel',up);
  /* editing: every change keeps the state before it (undo, at most 8 steps: a long loop is many MB) */
  const copy=()=>({ch:E.ch.map(a=>a.slice()),sel:E.sel&&E.sel.slice()});
  function change(fn,msg){E.undo.push(copy());if(E.undo.length>8)E.undo.shift();E.redo.length=0;fn();E.ver++;PK=null;draw();info();paintBtns();say(msg||'');if(E.play)playStart()}
  const range=()=>{const n=len();if(!E.sel)return [0,n];return [Math.max(0,Math.round(E.sel[0]*E.sr)),Math.min(n,Math.round(E.sel[1]*E.sr))]};
  const zero=(d,i)=>{const w=Math.round(E.sr*.003);let best=i,bd=1e9;for(let k=Math.max(1,i-w);k<Math.min(d.length-1,i+w);k++)if((d[k-1]<=0&&d[k]>0)||(d[k-1]>=0&&d[k]<0)){const dd=Math.abs(k-i);if(dd<bd){bd=dd;best=k}}return best};
  const fadeEdges=(arr,f)=>{const n=arr.length,k=Math.min(n>>1,Math.round(E.sr*f));for(let i=0;i<k;i++){const g=i/k;arr[i]*=g;arr[n-1-i]*=g}};
  const ACT={
    all:()=>{E.sel=[0,dur()];draw();info();paintBtns()},
    keep:()=>{if(!E.sel)return;const [a,b]=range();change(()=>{E.ch=E.ch.map(d=>{const o=d.slice(a,b);fadeEdges(o,.002);return o});E.sel=null},'kept the selection')},
    cut:()=>{if(!E.sel)return;const [a,b]=range();if(b-a>=len()-8)return say('that would leave nothing');change(()=>{E.ch=E.ch.map(d=>{const o=new Float32Array(d.length-(b-a));o.set(d.subarray(0,a));o.set(d.subarray(b),a);
      const k=Math.round(E.sr*.003);for(let i=0;i<k;i++){const g=i/k;if(a-1-i>=0)o[a-1-i]*=g;if(a+i<o.length)o[a+i]*=g}return o});E.sel=null},'cut out and joined')},
    silence:()=>{if(!E.sel)return;const [a,b]=range();change(()=>{E.ch.forEach(d=>d.fill(0,a,b))},'silenced')},
    rev:()=>{const [a,b]=range();change(()=>{E.ch.forEach(d=>{d.subarray(a,b).reverse()})},'reversed')},
    fin:()=>{const [a,b]=range();change(()=>{E.ch.forEach(d=>{for(let i=a;i<b;i++)d[i]*=(i-a)/Math.max(1,b-a)})},'faded in')},
    fout:()=>{const [a,b]=range();change(()=>{E.ch.forEach(d=>{for(let i=a;i<b;i++)d[i]*=(b-i)/Math.max(1,b-a)})},'faded out')},
    up:()=>{const [a,b]=range(),g=Math.pow(10,1/20);change(()=>{E.ch.forEach(d=>{for(let i=a;i<b;i++)d[i]=Math.max(-1,Math.min(1,d[i]*g))})},'+1 dB')},
    down:()=>{const [a,b]=range(),g=Math.pow(10,-1/20);change(()=>{E.ch.forEach(d=>{for(let i=a;i<b;i++)d[i]*=g})},'−1 dB')},
    undo:()=>{if(!E.undo.length)return;E.redo.push(copy());const s=E.undo.pop();E.ch=s.ch;E.sel=s.sel;E.ver++;PK=null;draw();info();paintBtns();if(E.play)playStart()},
    redo:()=>{if(!E.redo.length)return;E.undo.push(copy());const s=E.redo.pop();E.ch=s.ch;E.sel=s.sel;E.ver++;PK=null;draw();info();paintBtns();if(E.play)playStart()},
    find:async()=>{if(!(window.__song&&__song.findLoop))return say('loop finding is not available');say('listening…');try{const F=await __song.findLoop(toBuf(),E.bpm);
      if(!F||!(F.bpm>30))return say('no loop found');E.bpm=F.bpm;const end=Math.min(dur(),F.start_s+F.bars*240/F.bpm);E.sel=[F.start_s,end];draw();info();paintBtns();say(`found ${F.bars} bar${F.bars>1?'s':''} at ${+F.bpm.toFixed(2)} bpm · press keep, then save`)}catch(e){say('could not listen: '+(e.message||e))}},
    play:()=>{if(E.play){playStop();paintBtns();return}playStart();paintBtns()},
    save:()=>save(),close:()=>close()};
  box.addEventListener('click',e=>{const b=e.target.closest('button');if(!b||!box.contains(b))return;if(b.dataset.snap){E.snap=b.dataset.snap;paintBtns();return}const f=ACT[b.dataset.a];if(f)f()});
  function paintBtns(){box.querySelectorAll('[data-snap]').forEach(b=>b.classList.toggle('on',b.dataset.snap===E.snap));const has=!!E.sel;['keep','cut','silence'].forEach(k=>{const b=$q(`[data-a="${k}"]`);if(b)b.disabled=!has});
    $q('[data-a="undo"]').disabled=!E.undo.length;$q('[data-a="redo"]').disabled=!E.redo.length;$q('[data-a="play"]').textContent=E.play?'stop':'play';$q('[data-a="play"]').classList.toggle('on',!!E.play)}
  /* a buffer of the current state (for playing and listening) */
  function toBuf(){const n=Math.max(1,len()),b=new AudioBuffer({numberOfChannels:E.ch.length,length:n,sampleRate:E.sr});E.ch.forEach((d,c)=>b.copyToChannel(d,c));return b}
  /* play: the selection (or everything) looped, through the engine in the app */
  function playStop(){const P=E.play;E.play=null;if(!P)return;try{P.stop()}catch(e){globalThis.__el&&globalThis.__el(e)}draw()}
  function playStart(){playStop();try{initAudio();ctx.resume()}catch(e){globalThis.__el&&globalThis.__el(e)}const [a,b]=range(),d=(b-a)/E.sr;if(d<.01)return;
    const buf=toBuf(),NP=globalThis.__natPrev;
    if(NP&&NP.on()){const sm={id:'led:'+E.ver+':'+(E.sm&&E.sm.id)},t0=performance.now()/1000;let alive=true,tm=0;
      const go=()=>{if(!alive)return;NP.play(sm,buf,1,.8,a/E.sr,d);tm=setTimeout(go,d*1000)};go();
      E.play={stop(){alive=false;clearTimeout(tm);NP.stop()},pos:()=>a/E.sr+((performance.now()/1000-t0)%d)}}
    else{const s=ctx.createBufferSource(),g=ctx.createGain();s.buffer=buf;s.loop=true;s.loopStart=a/E.sr;s.loopEnd=b/E.sr;g.gain.value=.8;s.connect(g);g.connect(A.dry||ctx.destination);const t0=ctx.currentTime;s.start(t0,a/E.sr);
      E.play={stop(){s.stop()},pos:()=>a/E.sr+((ctx.currentTime-t0)%d)}}
    const loop=()=>{if(!E.play||box.hidden)return;draw();requestAnimationFrame(loop)};requestAnimationFrame(loop)}
  /* save: a new library loop of whole bars (filled with silence to the next bar), into the slot it was opened from */
  function wav16(chs,sr){const n=chs[0].length,c=chs.length,b=new ArrayBuffer(44+n*c*2),v=new DataView(b);const w=(o,s)=>{for(let i=0;i<s.length;i++)v.setUint8(o+i,s.charCodeAt(i))};
    w(0,'RIFF');v.setUint32(4,36+n*c*2,true);w(8,'WAVE');w(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,c,true);v.setUint32(24,sr,true);v.setUint32(28,sr*c*2,true);v.setUint16(32,c*2,true);v.setUint16(34,16,true);w(36,'data');v.setUint32(40,n*c*2,true);
    let o=44;for(let i=0;i<n;i++)for(let k=0;k<c;k++){const s=Math.max(-1,Math.min(1,chs[k][i]));v.setInt16(o,s<0?s*32768:s*32767,true);o+=2}return b}
  async function save(){if(!E.ch)return;playStop();const barN=Math.round(4*beatS()*E.sr),n=len();let bars=n/barN,padded=false,chs=E.ch;
    if(Math.abs(bars-Math.round(bars))>.01||bars<.99){bars=Math.max(1,Math.ceil(bars-.01));padded=true}else bars=Math.max(1,Math.round(bars));
    const N=bars*barN;chs=E.ch.map(d=>{const o=new Float32Array(N);o.set(d.subarray(0,Math.min(N,d.length)));return o});
    const base=String(E.sm.name||'loop').replace(/ · edit( \d+)?$/,'').replace(/\s+\d{2,3}(\.\d+)?\s*bpm/i,'').replace(/[\/\\:*?"<>|]+/g,' ').trim();
    const name=`${base} · edit ${Math.round(E.bpm)}bpm`;const file=new File([wav16(chs,E.sr)],name+'.wav',{type:'audio/wav'});
    const before=new Set(SMP.keys());await importFiles([file]);const sid=[...SMP.keys()].find(id=>!before.has(id)),sm=sid&&SMP.get(sid);if(!sm)return say('could not save it');
    /* exactly the bars and the tempo it was cut at (the import guesses them from the name and the length) */
    sm.kind='loop';sm.bars=bars;sm.bpm=240*bars/sm.dur;try{idbDo('readwrite',s=>{const r=s.get(sm.id);r.onsuccess=()=>{if(r.result){r.result.kind='loop';r.result.bars=bars;r.result.bpm=sm.bpm;s.put(r.result)}}})}catch(e){globalThis.__el&&globalThis.__el(e)}
    try{cloudMeta(sm)}catch(e){}
    if(E.slot>=0&&S.loops&&S.loops[E.slot])assignLoop(sm,E.slot);try{renderLib()}catch(e){}try{renderLoops()}catch(e){}
    say(`saved · ${bars} bar${bars>1?'s':''} at ${Math.round(sm.bpm)} bpm`+(padded?' · filled with silence to whole bars':'')+(E.slot>=0?' · in loop '+(E.slot+1):' · in the library'));toast('saved: '+sm.name)}
  async function open(sm,o){o=o||{};try{initAudio()}catch(e){}const buf=await ensureBuf(sm);if(!buf){toast('the sound is not downloaded yet');return}
    playStop();E.sm=sm;E.slot=o.slot!=null?o.slot:-1;E.sr=buf.sampleRate;E.ch=[...Array(Math.min(2,buf.numberOfChannels)).keys()].map(c=>buf.getChannelData(c).slice());
    E.bpm=sm.kind==='loop'&&sm.bpm>30?sm.bpm:(typeof S!=='undefined'&&S.bpm)||120;E.sel=null;E.undo=[];E.redo=[];E.ver++;PK=null;
    $q('.nm').textContent=sm.name;box.hidden=false;say('drag on the wave to select · snap '+E.snap);requestAnimationFrame(()=>{draw();info();paintBtns()})}
  function close(){playStop();box.hidden=true;E.ch=null;E.undo=[];E.redo=[]}
  box.addEventListener('pointerdown',e=>{if(e.target===box)close()});
  addEventListener('keydown',e=>{if(box.hidden)return;if(e.key==='Escape'){close();e.preventDefault()}else if(e.key===' '&&!(e.target&&/input|textarea/i.test(e.target.tagName))){ACT.play();e.preventDefault();e.stopPropagation()}},true);
  addEventListener('resize',()=>{if(!box.hidden){PK=null;draw()}});
  window.openLoopEditor=open;
  /* the loop slots: an edit button on each row that holds a sound */
  const addEd=()=>{document.querySelectorAll('.lp').forEach((row,k)=>{if(row.querySelector('.ed'))return;const x=row.querySelector('.x');if(!x)return;const b=document.createElement('button');b.className='ed';b.textContent='edit';b.title='Open the loop in the loop editor';
    b.onclick=ev=>{ev.stopPropagation();const L=S.loops[k],sm=L&&L.sid&&SMP.get(L.sid);if(sm)open(sm,{slot:k})};x.before(b)})};
  try{const _b=buildLoops;buildLoops=function(){_b.apply(this,arguments);addEd()}}catch(e){globalThis.__el&&globalThis.__el(e)}addEd()})();
