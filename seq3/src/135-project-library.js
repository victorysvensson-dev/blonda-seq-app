/* ---------------- project library ---------------- */
const PKEYS=['dmap'/* (v538) drum maps (256zzj) */,'xy','mac'/* (v536) perform: XY pads, macros (256zzi) */,'links'/* (v535) links (256zzh) */,'mo'/* (v528) motion (256zzf) */,'et','mt','rp','eg','mg','rpg'/* (v526) every channel's own synth (256zze) */,'vm'/* (v521) the synth screen's voice (poly / mono / legato) and glide: before this it was neither saved with a project nor sent to the app engine, which then always played poly */,'tname'/* (v518) track names the user gave (101 uName) */,'mid'/* (v517) the MIDI synth per track (256zy) */,'plug'/* (v505) the PLUG card's four slots (256zw); the modules' code is kept on the device by hash */,'nfx'/* (v491) note tools per synth track (256zt) */,'chp','wv','midiMap','kitName','chopHold','nrep','dunk','orb','stxw','smpk','enk','trk','ck','gxEx','clips','duoMem','stxSnap','mods','userPre','rsPre','arr','mot','motL','stx','gfx','bus','solos','chop','se','glitch','eu','len','lock','tfx','dk','loops','bpm','pats','roll','inst','params','master','world','eng','synth','fx','chain','song','chord','glideT','mute','solo','pat','sel'];
const LIBK=KEY+'-lib',CURK=KEY+'-cur';
const pjData=()=>{const o={};PKEYS.forEach(k=>{if(S[k]!==undefined)o[k]=S[k]});return JSON.parse(JSON.stringify(o))};
const pjId=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,6);
let LIB=[],CUR=null;
try{LIB=JSON.parse(localStorage.getItem(LIBK)||'[]');CUR=localStorage.getItem(CURK)}catch(e){globalThis.__el&&globalThis.__el(e)}
if(!Array.isArray(LIB))LIB=[];
if(!LIB.length||!LIB.some(p=>p.id===CUR)){CUR=pjId();LIB.push({id:CUR,name:'Project '+(LIB.length+1),t:Date.now(),c:Date.now(),data:pjData()})}
/* (v362) autosave is a choice, off unless turned on: the working state still survives a restart (it is kept on its own),
   but the project in the library changes only on save. pjBase is what the open project looked like when last saved or
   opened; anything else is an unsaved change (which pattern or track is selected does not count) */
const AUTOK=KEY+'-autosave';let AUTO=false;try{AUTO=localStorage.getItem(AUTOK)==='1'}catch(e){globalThis.__el&&globalThis.__el(e)}
/* one string per part; a part that is still empty (null) in the starting point counts as unchanged when it fills in,
   because some cards set theirs up a moment after a project opens (Orbit, the studio's clips) */
const pjCmp=d=>{const o={};for(const k in d)if(k!=='sel'&&k!=='pat')o[k]=JSON.stringify(d[k]);return o};
let pjBase=null,pjForce=false;const UNK=KEY+'-unsaved';
function pjDirty(){if(pjBase==null)return false;if(pjForce)return true;const c=pjCmp(pjData());
  for(const k in c){const b=pjBase[k];if(b===undefined||b==='null'){pjBase[k]=c[k];continue}if(b!==c[k])return true}
  for(const k in pjBase)if(!(k in c)&&pjBase[k]!=='null')return true;return false}
function pjPaint(){const d=!AUTO&&pjDirty();try{if(pjBase!=null){if(d)localStorage.setItem(UNK,CUR);else localStorage.removeItem(UNK)}}catch(e){globalThis.__el&&globalThis.__el(e)}document.body.classList.toggle('pj-unsaved',d);const m=$('#dkMeta'),p=curP();if(m&&p)m.textContent=d?'unsaved changes':(AUTO?'autosave · ':'')+'sparat '+fmtD(p.t);
  const pv=document.getElementById('proj');if(pv&&!pv.hidden&&typeof pjSheet==='function')pjSheet()}
window.__pjDiff=()=>{if(pjBase==null)return null;pjDirty();const c=pjCmp(pjData());return Object.keys(Object.assign({},pjBase,c)).filter(k=>pjBase[k]!==c[k])};
function libAuto(){if(AUTO)libSync();else pjPaint()}
function setAuto(v){AUTO=!!v;try{localStorage.setItem(AUTOK,AUTO?'1':'0')}catch(e){globalThis.__el&&globalThis.__el(e)}if(AUTO)libSync();else pjPaint()}
/* ask before leaving a project with unsaved changes: save, don't save, or stay */
function pjAsk(name){return new Promise(res=>{const w=document.createElement('div');w.className='pj-ask';
  w.innerHTML='<div class="pa-box" role="dialog" aria-modal="true"><div class="pa-t">unsaved changes</div><div class="pa-m"></div><div class="pa-r"><button class="go" data-r="save">save</button><button data-r="discard">don\'t save</button><button data-r="">cancel</button></div></div>';
  w.querySelector('.pa-m').textContent='Save the changes in "'+name+'" first?';
  const done=r=>{w.remove();removeEventListener('keydown',kd,true);res(r||null)};
  const kd=e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();done(null)}};addEventListener('keydown',kd,true);
  w.addEventListener('click',e=>{const b=e.target.closest('button');if(b)done(b.dataset.r);else if(e.target===w)done(null)});
  document.body.appendChild(w);setTimeout(()=>{const g=w.querySelector('.go');if(g)g.focus({preventScroll:true})},30)})}
async function pjLeave(){if(AUTO){libSync();return true}if(!pjDirty())return true;const p=curP(),a=await pjAsk(p?p.name:'project');
  if(!a)return false;if(a==='save')libSync();return true}
function libWrite(){try{localStorage.setItem(LIBK,JSON.stringify(LIB));localStorage.setItem(CURK,CUR)}catch(e){toast('Lagringen är full – radera något projekt')}}
function curP(){return LIB.find(p=>p.id===CUR)}
function libSync(){const p=curP();if(!p)return;p.data=pjData();p.t=Date.now();libWrite();$('#projName').textContent=p.name.toLowerCase();pjBase=pjCmp(p.data);pjForce=false;pjPaint()}
libWrite();$('#projName').textContent=curP().name.toLowerCase();
/* (v362) the starting point is the state once the whole page has set itself up (the saved copy can lack fields that newer
   code adds when it loads); changes left unsaved when the app was closed are remembered by a flag */
addEventListener('load',()=>setTimeout(()=>{if(pjBase!=null)return;pjBase=pjCmp(pjData());try{pjForce=localStorage.getItem(UNK)===CUR}catch(e){globalThis.__el&&globalThis.__el(e)}pjPaint()},0));
function loadProject(p,data){if(playing)stop();
  /* (v434) keys still down (the keyboard, hold, the arp, MIDI) let go before the project changes: their note-off would otherwise
     reach the new project's sound and the old note would ring on (in the native engine too, which also lets go on its side) */
  try{window.__kb&&__kb.allOff&&__kb.allOff()}catch(e){globalThis.__el&&globalThis.__el(e)}
  try{if(window.NATIVE&&NATIVE.on()&&NATIVE.allOff)TRACKS.forEach((t,i)=>{if(t.mel)NATIVE.allOff(i)})}catch(e){globalThis.__el&&globalThis.__el(e)}try{killLive()}catch(e){}
  /* (v401) another project: held glitch pads, beat repeat, half time and the native engine's glitch / repeat buffers all let go,
     so nothing of the old song can be played back (it came back stuttering when ● started the new one) */
  try{if(typeof GX!=='undefined'&&GX&&Array.isArray(GX.hs)&&GX.hs.length){GX.hs.length=0;gxSend()}}catch(e){globalThis.__el&&globalThis.__el(e)}
  try{globalThis.__liveNat&&globalThis.__liveNat.rpt(0,0);window.__natHalf&&window.__natHalf(0);window.__natPerfReset&&window.__natPerfReset()}catch(e){globalThis.__el&&globalThis.__el(e)}
const d=JSON.parse(JSON.stringify(data||p.data));
  PKEYS.forEach(k=>{if(d[k]!==undefined)S[k]=d[k]});try{window.__clipsFollowReset&&window.__clipsFollowReset()}catch(e){globalThis.__el&&globalThis.__el(e)}if(!d.nfx||typeof d.nfx!=='object')S.nfx={};if(!d.tname||typeof d.tname!=='object')S.tname={};if(!d.vm||typeof d.vm!=='object')S.vm={};if(!d.mo||typeof d.mo!=='object')S.mo={};if(!Array.isArray(d.links))S.links=[];if(!d.xy||typeof d.xy!=='object')S.xy={};if(!d.dmap||typeof d.dmap!=='object')S.dmap={};if(!d.mac||typeof d.mac!=='object')S.mac={};if(!d.et||typeof d.et!=='object'){S.et=null;S.mt=null;S.rp=null;S.eg=null;S.mg=null;S.rpg=null}/* (v526) a project from before: its shared synth settings become each channel's (256zze) */if(!d.mid||typeof d.mid!=='object')S.mid={};/* (v518) names and MIDI synth settings belong to their project *//* (v491) a project without note tools must not keep the last project's */if(!Array.isArray(d.midiMap))S.midiMap=[];/* (v427) a project saved before mappings were per project starts without them */try{window.__mlSync&&window.__mlSync()}catch(e){globalThis.__el&&globalThis.__el(e)}window.__healed=[];window.__healNoted=0;try{stateHeal()}catch(e){console.error('stateHeal',e)}if(!d.glitch)S.glitch={amt:0,mask:127};if(!d.se)S.se={};if(!d.ck)S.ck={};if(!d.trk)S.trk=null;if(!d.enk)S.enk={};if(!d.stxw)S.stxw={};if(!d.nrep)S.nrep={};if(!d.smpk)S.smpk={};if(!d.chop)S.chop={};if(!d.chopHold)S.chopHold={};if(!d.bus)S.bus=null;if(!d.gfx)S.gfx={};if(!d.stx)S.stx=null;if(!d.arr)S.arr=null;if(!d.clips)S.clips=null;if(!d.gxEx)S.gxEx={};if(!d.mods)S.mods=null;if(!d.mot)S.mot={};if(!d.motL)S.motL={};if(!d.solos){S.solos=[];if(d.solo>=0)S.solos[d.solo]=1}S.solo=-1;if(!d.dk)S.dk={};if(!d.orb)S.orb=null;if(!d.tfx)S.tfx={};if(!d.len)S.len={};if(!d.lock)S.lock={};if(!d.loops)S.loops=[0,1,2,3].map(()=>({sid:null,on:1,vol:.8,bars:0}));if(typeof loopsKill==='function'){loopsKill();renderLoops();warmSamples()}
  TRACKS.forEach(t=>{if(!S.params[t.id])S.params[t.id]=JSON.parse(JSON.stringify(DEF_P[t.id]))});while(S.mute.length<TRACKS.length)S.mute.push(0);
  for(const e in DEFS.eng)S.eng[e]=Object.assign({},DEFS.eng[e],S.eng[e]||{});
  try{stateHealEng()}catch(e){console.error('stateHealEng',e)}healNote();if(window.trkFix)trkFix();CUR=p.id;HIST.length=0;REDO.length=0;if(typeof rSel!=='undefined')rSel.clear();
  refreshSound();renderAll();renderChain();applyMaster();save();libWrite();$('#projName').textContent=p.name.toLowerCase();
  /* (v362) a project opens clean; a version opens as an unsaved change to its project (save to keep it) */
  pjForce=!!data;pjBase=pjCmp(pjData());pjPaint()}
/* (v387) a new project starts from the app's own start state, not as a copy of the open project with a few things cleared:
   every module is reset (Orbit/DUNK kit and its animation, Starter, loops, samples on tracks, chop, fx, motions, modulation,
   the idea memories …). Only your own saved presets (userPre, rsPre) carry over, as they belong to you, not to a project. */
function freshData(){const KEEP=new Set(['userPre','rsPre']),d={};
  PKEYS.forEach(k=>{if(KEEP.has(k)){if(S[k]!==undefined)d[k]=JSON.parse(JSON.stringify(S[k]))}else d[k]=S_DEF[k]!==undefined?JSON.parse(JSON.stringify(S_DEF[k])):null});d.pats=demo().map(pt=>pt.map((row,ti)=>row.map(()=>({v:0,n:defN((TRACKS[ti]||{}).id)}))));
  d.roll=d.pats.map(()=>{const o={};TRACKS.forEach(t=>{if(t.mel)o[t.id]=[]});return o});d.chain=[0,0,0,0,0,0,0,0];d.song=0;d.pat=0;
  d.duoMem=[null,null,null,null];   /* (v403) the idea memories, empty (null broke the idea screen) */
  /* (v438) a new project starts on the studio drums (deep kick, snare with a body, silk hats); saved projects keep theirs */
  d.dk={kick:'deep',snare:'body',hat:'silk',ohat:'silk'};
  d.mute=TRACKS.map(()=>0);d.solo=-1;d.trk=null;/* a new project starts with 10 drums and 4 synths */d.orb=null;/* (v348) and an empty Orbit */
  /* (v355) and an empty studio: no clips from the project before, and a song of one part on A (was: the old clip grid and four parts on empty patterns) */
  /* (v355) and a mixer at its start: every channel's fader and pan as a fresh start has them, the buses at their defaults, master at .75 */
  try{const P=JSON.parse(JSON.stringify(d.params||{}));Object.keys(DEF_P).forEach(id=>{const df=DEF_P[id];if(!df)return;P[id]=P[id]||JSON.parse(JSON.stringify(df));if(df.level!=null)P[id].level=df.level;if(df.pan!=null)P[id].pan=df.pan});d.params=P}catch(e){globalThis.__el&&globalThis.__el(e)}
  /* (v403) the mixer starts level: every channel at the same fader, in the middle, no echo or space, tone flat */
  if(d.params)for(const id in d.params){const q=d.params[id];if(!q||typeof q!=='object')continue;if('level' in q)q.level=.8;if('pan' in q)q.pan=0;if('echo' in q)q.echo=0;if('space' in q)q.space=0;if('tone' in q)q.tone=.5}
  d.stx=null;   /* (v403) no Starter until it is asked for (opening idea no longer fills the synths of a new project) */
  d.chord={keys:0,pad:0};   /* (v512) one note plays one note in a new project: the auto-chord on keys / pad is off (switch it on as 'chord · auto' in the synth's notes row) */
  d.bus=null;if(d.master)d.master=Object.assign({},d.master,{vol:.75});
  d.clips=null;d.arr={on:0,loop:1,sel:0,secs:[{nm:'intro',p:0,bars:4,m:[],stx:1,lp:1}]};
  /* (v386) and empty loop slots (the loops of the project before stayed) */
  d.loops=[0,1,2,3].map(()=>({sid:null,on:1,vol:.8,bars:0}));
  /* (v427) and no MIDI mappings (they belong to the project now, 142) */
  d.midiMap=[];
  /* (v544) and glitch at rest: no slump, no chosen values, no written blocks (S_DEF is taken before glitch exists, so this was null and healed later) */
  d.glitch={amt:0,mask:127};d.gfx={};return d}

/* fan UI */
const pj=$('#proj'),stage=$('#pjStage');let pjFocus=0,pjF=0,pjV=0,pjRaf=0,pjEls=[],pjOrder=[],delArm=0;
const fmtD=t=>{const d=new Date(t),n=new Date(),same=d.toDateString()===n.toDateString();
  return same?'idag '+d.toLocaleTimeString('sv-SE',{hour:'2-digit',minute:'2-digit'}):d.toLocaleDateString('sv-SE',{day:'numeric',month:'short'})+' '+d.toLocaleTimeString('sv-SE',{hour:'2-digit',minute:'2-digit'})};
function thumb(cv,d){const W=cv.width=160,H=cv.height=74,c=cv.getContext('2d');c.clearRect(0,0,W,H);const pt=d.pats&&d.pats[0];if(!pt)return;
  const rows=pt.length,cw=W/16,rh=H/rows;for(let r=0;r<rows;r++)for(let s=0;s<16;s++){const v=pt[r][s].v;c.beginPath();c.arc(cw*(s+.5),rh*(r+.5),v?Math.min(cw,rh)*.34:1.1,0,6.2832);
    c.fillStyle=v?(v===2?'rgba(255,255,255,1)':'rgba(255,255,255,.8)'):'rgba(255,255,255,.28)';c.fill()}}
function pjBuild(){stage.querySelectorAll('.pj-card').forEach(e=>e.remove());pjOrder=LIB.slice().sort((a,b)=>a.c-b.c);
  pjEls=pjOrder.map((p,i)=>{const el=document.createElement('div');el.className='pj-card';el.innerHTML='<div class="pc-now" title="öppet nu"></div><div class="pc-n"></div><div class="pc-d"></div><canvas></canvas><div class="pc-b"><b></b><small>bpm</small></div>';
    el.querySelector('.pc-n').textContent=p.name;el.querySelector('.pc-d').textContent=fmtD(p.t);el.querySelector('b').textContent=p.data.bpm||'—';thumb(el.querySelector('canvas'),p.data);
    el.classList.toggle('cur',p.id===CUR);el.dataset.i=i;stage.appendChild(el);return el});
  $('#pjCount').textContent=String(LIB.length).padStart(2,'0')+' sparade';pjPose();pjSheet()}
function pjPose(){const n=pjEls.length,sp=Math.min(innerWidth*.035,46);pjEls.forEach((el,i)=>{const d=i-pjF,a=Math.abs(d),sg=Math.sign(d),e=Math.min(a,1);
  const x=sg*(e*Math.min(innerWidth*.28,170)+Math.max(0,a-1)*sp),z=-e*140-Math.max(0,a-1)*18,ry=-sg*e*64,sc=1-e*.12;
  el.style.transform=`translate3d(${x}px,0,${z}px) rotateY(${ry}deg) scale(${sc})`;el.style.zIndex=1000-Math.round(a*10);el.style.opacity=a>9?0:1-Math.max(0,a-6)*.25;
  el.classList.toggle('focus',Math.round(pjF)===i)})}
function pjTick(){const tgt=pjFocus;pjV=(pjV+(tgt-pjF)*.16)*.62;pjF+=pjV;if(Math.abs(tgt-pjF)<.001&&Math.abs(pjV)<.001){pjF=tgt;pjPose();pjRaf=0;return}pjPose();pjRaf=requestAnimationFrame(pjTick)}
function pjGo(i,snap=true){const n=pjEls.length;pjFocus=clamp(snap?Math.round(i):i,0,n-1);delArm=0;$('#pjDel').classList.remove('warn');pjSheet();if(!pjRaf)pjRaf=requestAnimationFrame(pjTick)}
function dupName(n){const b=n.replace(/ kopia( \d+)?$/,'');let k=1,nm=b+' kopia';while(LIB.some(p=>p.name===nm))nm=b+' kopia '+(++k);return nm}
function pjSel(){return pjOrder[Math.round(pjFocus)]}
function pjSheet(){const p=pjSel();if(!p)return;const inp=$('#pjNameIn');if(document.activeElement!==inp)inp.value=p.name;
  const nPat=p.data.pats?p.data.pats.filter(pt=>pt.some(r=>r.some(c=>c.v))).length:0;
  const un=p.id===CUR&&!AUTO&&pjDirty();$('#pjMeta').textContent=(p.id===CUR?'öppet nu · ':'')+(un?'unsaved changes · ':'')+'sparat '+fmtD(p.t)+' · '+(p.data.bpm||'?')+' bpm · '+nPat+'/4 mönster';$('#pjMeta').classList.toggle('un',un);pjVers();
  $('#pjOpen').firstChild.textContent=p.id===CUR?'tillbaka ':'öppna ';pjTl()}
function pjTl(){const cv=$('#pjTl'),r=cv.getBoundingClientRect();if(!r.width)return;const dpr=devicePixelRatio||1;cv.width=r.width*dpr;cv.height=r.height*dpr;const c=cv.getContext('2d');c.scale(dpr,dpr);
  const W=r.width,H=r.height,y=H-14,n=pjOrder.length,X=i=>n<2?W/2:14+(W-28)*i/(n-1);
  for(let x=4;x<W-4;x+=6){const big=Math.round((x-4)/6)%8===0;c.fillStyle=big?'rgba(255,255,255,.4)':'rgba(255,255,255,.16)';c.fillRect(x,y-(big?9:5),1,big?9:5)}
  const cols=['#F2C318','#6BE28C','#F255A8','#B9A6FF','#F27A2E','#A8C2A0'];
  pjOrder.forEach((p,i)=>{const sel=i===Math.round(pjFocus);c.beginPath();c.arc(X(i),y-18,sel?5:3.2,0,6.2832);c.fillStyle=p.id===CUR?'#F2C418':'rgba(245,245,242,.6)';/* (v362) one colour: yellow is the open project */c.globalAlpha=sel?1:.75;c.fill();c.globalAlpha=1});
  const ci=pjOrder.findIndex(p=>p.id===CUR),h=$('#pjHere');h.style.left=clamp(X(ci<0?0:ci),40,W-40)+'px';h.style.top=(y-48)+'px'}
function openProj(){if(AUTO)libSync();pj.hidden=false;requestAnimationFrame(()=>pj.classList.add('show'));pjBuild();const ci=pjOrder.findIndex(p=>p.id===CUR);pjF=pjFocus=Math.max(0,ci);pjPose();pjSheet()}
function closeProj(){pj.classList.remove('show');setTimeout(()=>{pj.hidden=true},300)}
$('#projBtn').onclick=openProj;$('#pjBtn2').onclick=openProj;$('#pjX').onclick=closeProj;
document.addEventListener('keydown',e=>{if(pj.hidden||document.activeElement===$('#pjNameIn'))return;
  if(e.key==='Escape')closeProj();else if(e.key==='ArrowLeft')pjGo(pjFocus-1);else if(e.key==='ArrowRight')pjGo(pjFocus+1);else if(e.key==='Enter')$('#pjOpen').click()});
(()=>{let on=false,x0=0,f0=0,moved=0,lastX=0,lastT=0,vel=0;
  stage.addEventListener('pointerdown',e=>{on=true;moved=0;x0=lastX=e.clientX;lastT=performance.now();f0=pjFocus;vel=0;stage.setPointerCapture(e.pointerId)});
  stage.addEventListener('pointermove',e=>{if(!on)return;const dx=e.clientX-x0;moved=Math.max(moved,Math.abs(dx));const now=performance.now();vel=(e.clientX-lastX)/Math.max(1,now-lastT);lastX=e.clientX;lastT=now;
    if(moved>4)pjGo(f0-dx/70,false)});
  stage.addEventListener('pointerup',e=>{if(!on)return;on=false;if(moved<=4){const el=document.elementsFromPoint(e.clientX,e.clientY).find(n=>n.classList&&n.classList.contains('pj-card'));
      if(el){const i=+el.dataset.i;if(i===Math.round(pjFocus))$('#pjOpen').click();else pjGo(i)}return}
    pjGo(pjFocus-vel*4)});
  stage.addEventListener('pointercancel',()=>{on=false;pjGo(pjFocus)});
  stage.addEventListener('wheel',e=>{e.preventDefault();pjGo(pjFocus+(Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY)/120,false);clearTimeout(stage._w);stage._w=setTimeout(()=>pjGo(pjFocus),120)},{passive:false})})();
$('#pjNameIn').addEventListener('input',e=>{const p=pjSel();if(!p)return;p.name=e.target.value.trim()||'Utan namn';libWrite();const el=pjEls[Math.round(pjFocus)];if(el)el.querySelector('.pc-n').textContent=p.name;if(p.id===CUR)$('#projName').textContent=p.name.toLowerCase()});
$('#pjNameIn').addEventListener('keydown',e=>{if(e.key==='Enter')e.target.blur()});
$('#pjOpen').onclick=async()=>{const p=pjSel();if(!p)return;if(p.id!==CUR){if(!await pjLeave())return;loadProject(p);toast('Öppnade '+p.name)}closeProj()};
$('#pjNew').onclick=async()=>{if(!await pjLeave())return;const p={id:pjId(),name:'Project '+(LIB.length+1),t:Date.now(),c:Date.now(),data:freshData()};LIB.push(p);loadProject(p);pjBuild();pjF=pjFocus=pjOrder.indexOf(p);pjPose();pjSheet();toast('Nytt tomt projekt')};
/* (v362) a copy of the open project is what you see now, saved or not (the original keeps what was last saved) */
$('#pjDup').onclick=()=>{const src=pjSel();if(!src)return;const p={id:pjId(),name:dupName(src.name),t:Date.now(),c:Date.now(),data:src.id===CUR?pjData():JSON.parse(JSON.stringify(src.data))};LIB.push(p);libWrite();pjBuild();pjGo(pjOrder.indexOf(p));toast('Duplicerat')};
$('#pjDel').onclick=()=>{const p=pjSel();if(!p)return;if(LIB.length<2){toast('Det sista projektet kan inte raderas');return}
  if(!delArm){delArm=1;$('#pjDel').classList.add('warn');$('#pjDel').lastChild.textContent='säker?';setTimeout(()=>{delArm=0;$('#pjDel').classList.remove('warn');$('#pjDel').lastChild.textContent='radera'},2500);return}
  delArm=0;$('#pjDel').classList.remove('warn');$('#pjDel').lastChild.textContent='radera';const i=Math.round(pjFocus);LIB=LIB.filter(q=>q!==p);
  if(p.id===CUR){const next=LIB.slice().sort((a,b)=>a.c-b.c)[Math.min(i,LIB.length-1)];loadProject(next)}libWrite();pjBuild();pjF=pjFocus=clamp(i,0,pjEls.length-1);pjPose();pjSheet();toast('Raderat '+p.name)};
$('#pjExp').onclick=async()=>{const p=pjSel();if(!p)return;const txt=JSON.stringify({blonda:'seq3',v:1,name:p.name,data:p.id===CUR?pjData():p.data,vers:p.vers||undefined}),fn=(p.name.replace(/[^\wåäöÅÄÖ -]/g,'')||'project')+'.blonda.json';
  const dl=window.claude&&window.claude.use?await window.claude.use('downloads').catch(()=>null):null;
  if(dl){try{await dl.save({filename:fn,data:txt});toast('Sparade '+fn)}catch(e){toast(e&&e.code==='declined'?'Export avbruten':'Export stöds inte här')}return}
  try{const f=new File([txt],fn,{type:'application/json'});if(navigator.canShare&&navigator.canShare({files:[f]})){navigator.share({files:[f],title:p.name}).catch(()=>{});return}}catch(e){globalThis.__el&&globalThis.__el(e)}
  try{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([txt],{type:'application/json'}));a.download=fn;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),4000);toast('Exporterar '+fn)}catch(e){toast('Export stöds inte här')}};
$('#pjImp').onclick=()=>$('#pjFile').click();
/* (v360) no accept list on the file input: iPadOS greys out a file it does not see as JSON (a project sent from the iPhone could not be picked on the iPad); the content decides */
$('#pjFile').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;try{const o=JSON.parse(await f.text()),d=o.data||o;if(!d.pats||d.pats.length!==4)throw 0;
  /* (v361) the imported project takes the file's name (a project called "Project 1" sent as "iOS test" is "iOS test"); the name inside only when the file has none */
  const fnm=f.name.replace(/\.blonda\.json$/i,'').replace(/\.json$/i,'').trim();
  const p={id:pjId(),name:fnm||o.name||'project',t:Date.now(),c:Date.now(),data:d};if(Array.isArray(o.vers))p.vers=o.vers.filter(v=>v&&v.data&&v.data.pats);LIB.push(p);libWrite();pjBuild();pjGo(pjOrder.indexOf(p));toast('Importerade '+p.name)}catch(err){toast('Kunde inte läsa filen – det är inget SEQ.3-projekt')}};
/* (v362) versions: snapshots kept inside a project. + version keeps what you see now; a version opens as an unsaved
   change to its project; × (twice) deletes one */
const VMAX=30;
function pjVerAdd(){const p=curP();if(!p)return null;p.vers=p.vers||[];const n=p.vers.reduce((m,v)=>Math.max(m,v.n||0),0)+1;
  const v={id:pjId(),n,t:Date.now(),data:pjData()};p.vers.push(v);if(p.vers.length>VMAX)p.vers.splice(0,p.vers.length-VMAX);libWrite();return v}
let verArm=null;
function pjVers(){const box=$('#pjVers');if(!box)return;const p=pjSel();box.innerHTML='';if(!p)return;const vs=(p.vers||[]).slice().reverse();
  if(p.id===CUR){const a=document.createElement('button');a.className='pj-v add';a.innerHTML='<svg viewBox="0 0 16 16"><path d="M8 3v10M3 8h10"/></svg><b>version</b>';
    a.onclick=()=>{const v=pjVerAdd();if(!v)return;pjVers();const n=box.querySelector('.pj-v:not(.add)');if(n){n.classList.add('new');setTimeout(()=>n.classList.remove('new'),900)}toast('Version v'+v.n+' saved')};box.appendChild(a)}
  if(!vs.length){const e=document.createElement('span');e.className='pj-v0';e.textContent=p.id===CUR?'no versions yet':'no versions';box.appendChild(e);return}
  vs.forEach(v=>{const b=document.createElement('button');b.className='pj-v';b.innerHTML='<b></b><small></small><i class="x" aria-label="Delete version">×</i>';
    b.querySelector('b').textContent='v'+v.n;b.querySelector('small').textContent=fmtD(v.t);b.title='Open v'+v.n;
    const x=b.querySelector('.x');
    x.onclick=e=>{e.stopPropagation();if(verArm!==v.id){verArm=v.id;x.textContent='delete?';b.classList.add('warn');setTimeout(()=>{if(verArm===v.id){verArm=null;pjVers()}},2500);return}
      verArm=null;p.vers=p.vers.filter(q=>q!==v);libWrite();pjVers();toast('Deleted v'+v.n)};
    b.onclick=async()=>{if(!await pjLeave())return;loadProject(p,v.data);closeProj();toast(AUTO?'Opened v'+v.n:'Opened v'+v.n+' · save to keep it')};box.appendChild(b)})}
addEventListener('resize',()=>{if(!pj.hidden){pjPose();pjTl()}});
/* smooth playhead band over the step grid */
const phb=document.createElement('div');phb.className='phband';const gridCard=document.querySelector('.card[data-card="grid"]');gridCard.appendChild(phb);
function updPhBand(){if(!playing||curStep<0||!gridEl.offsetParent){if(phb.style.opacity!=='0')phb.style.opacity='0';return}
  const cells=gridEl.querySelector('.cells');if(!cells)return;const r=cells.getBoundingClientRect(),cr=gridCard.getBoundingClientRect(),gr=gridEl.getBoundingClientRect(),cw=r.width/16,pos=playPos()??curStep;
  phb.style.opacity='1';phb.style.width=cw+'px';phb.style.height=gr.height+'px';phb.style.transform=`translate(${(r.left-cr.left+pos*cw).toFixed(1)}px,${(gr.top-cr.top).toFixed(1)}px)`}

