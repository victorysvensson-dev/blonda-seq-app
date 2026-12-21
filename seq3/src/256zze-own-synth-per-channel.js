/* ================= (v526) every channel has its own synth, like a DAW =================
   Victory: "dom ska vara helt fria från varandra, tänk att varje kanal kan ha en synth, och man väljer vilken synth man vill ha,
   precis som i alla andra daws".
   Before: the engines' knobs (S.eng.<engine>), their modulation (S.mods.<engine>) and the preset name shown (S.rsPre.<engine>)
   existed once per ENGINE, so two channels playing Moog shared one Moog: a knob on one moved the other. (Analog was already
   per channel, S.synth.<track>; v524/v525 made the effects, voice and colour knobs per channel and engine.)
   Now each synth channel owns an instance of every engine it has played: S.et[track][engine] (knobs), S.mt[track][engine]
   (modulation), S.rp[track] (preset names). Switching a channel to another synth gives that synth fresh (its defaults), and
   switching back brings the channel's own settings back – like a DAW where each channel has its own instrument.
   How – without rewriting the ~130 places that read S.eng.<engine> / engE() / S.mods / S.rsPre:
   - S.eng.<engine>, S.mods.<engine> and S.rsPre POINT at the instance of the channel being worked on (the synth screen's channel,
     else the synth card's). Everything that edits a synth (knobs, presets, MIDI learn, the assistant) therefore edits that
     channel's instance in place.
   - While a channel makes sound (melVoice, the outermost wrapper, so 187's modulation copy and every engine voice see it;
     liveTick for notes already sounding; brisApplyAll per channel) they point at THAT channel's instance, then back.
   - engE(engine, track) reaches a given channel directly (keyboard strip, Sample+, the native engine's json, the assistant).
   - Code that REPLACES one of these objects (S.mods[e] = {...} in a preset, S.rsPre = {...}) is noticed on the next look
     (ensure(): every engE / modOf / melVoice and 10 times a second) and the new object becomes the channel's instance. A
     project load or undo replaces S.et / S.mt / S.rp themselves: then nothing is adopted, everything is pointed afresh.
   - A project from before (no S.et): the shared values become every channel's starting point (S.eg / S.mg / S.rpg), so it
     sounds exactly as before; from then on the channels are separate. A new project starts every synth at its defaults.
   - Not per channel (on purpose): Simple (enkel) and Sampler (smp) are the Starter's shared engines; the master fx modulation.
   Connects to: 106 engE, 187 modOf / melVoice wrapper, 188 liveKnob (keys get @<track> for the app engine), 104 liveTick,
   109 brisApplyAll, 135 PKEYS + project load, 225 undo (PKEYS), 234c native json (et / mt per channel, _modMeta from every
   channel), C++ seq3.cpp (P_.engT / brisT / modsT per channel, keys "e.<engine>@<track>.<knob>" and "o.<engine>@<track>.<x>"),
   140 / 235 keyboard (engE(e,id)), 233 Sample+, 118 sound library, 137 glide, 142 MIDI learn / 169 motion ("e.<engine>.<k>"
   without a track: every channel that plays that engine), 197 / 198 / 164 / 256k / 256zr Starter + idea (engLoad on the
   channel that plays the engine), 256zb assistant. ================= */
(()=>{
  const PE=['msx','acid','fm','sub','pluck','super','strak','sh101','mini','grime','chip','bris','midi'];
  const PM=['analog','msx','acid','fm','sub','pluck','super','strak','sh101','mini','grime','chip','bris','wave','midi'];
  const obj=v=>!!v&&typeof v==='object'&&!Array.isArray(v),cp=o=>JSON.parse(JSON.stringify(o));
  const VS=[];let OVR=null,PT=null,GEN=null,SCR={};const PTR={e:{},m:{},r:null};
  const isMel=id=>{const t=TRACKS.find(x=>x.id===id);return !!(t&&t.mel)};
  const inst=id=>(S.inst&&S.inst[id])||'analog';
  function editT(){if(OVR)return OVR;try{if(typeof RS!=='undefined'&&RS.open&&RS.id&&isMel(RS.id))return RS.id}catch(e){}
    const i=typeof synT==='number'?synT:S.sel,t=TRACKS[i];if(t&&t.mel)return t.id;const f=TRACKS.find(x=>x.mel);return f?f.id:null}
  function migrate(){
    if(!obj(S.et)){S.et={};const g={};if(obj(S.eng))PE.forEach(e=>{if(obj(S.eng[e]))g[e]=cp(S.eng[e])});S.eg=g}
    if(!obj(S.mt)){S.mt={};const g={};if(obj(S.mods))PM.forEach(e=>{if(obj(S.mods[e]))g[e]=cp(S.mods[e])});S.mg=g}
    if(!obj(S.rp)){S.rp={};S.rpg=obj(S.rsPre)?cp(S.rsPre):{}}}
  const base=e=>Object.assign(cp((DEFS.eng&&DEFS.eng[e])||{}),obj(S.eg)&&obj(S.eg[e])?cp(S.eg[e]):{});
  function slot(id,e,make){let T=S.et[id];if(!obj(T)){if(!make)return null;T=S.et[id]={}}let o=T[e];if(!obj(o)){if(!make)return null;o=T[e]=base(e)}return o}
  const mslot=(id,e)=>{const T=S.mt[id];return obj(T)&&obj(T[e])?T[e]:null};
  function mbase(id,e){/* a channel's modulation the first time: the shared one of an old project, else none */const g=obj(S.mg)&&obj(S.mg[e])?cp(S.mg[e]):null;if(!g)return null;(obj(S.mt[id])?S.mt[id]:(S.mt[id]={}))[e]=g;return g}
  function rslot(id){let o=S.rp[id];if(!obj(o))o=S.rp[id]=obj(S.rpg)?cp(S.rpg):{};return o}
  const scr=e=>SCR[e]||(SCR[e]=base(e));
  function heal(){for(const id in S.et){const T=S.et[id];if(!obj(T)){delete S.et[id];continue}for(const e in T){const o=T[e],d=DEFS.eng&&DEFS.eng[e];if(!obj(o)){delete T[e];continue}if(obj(d))for(const k in d)if(o[k]==null)o[k]=cp(d[k])}}}
  function point(T){if(!obj(S.eng))S.eng={};if(!obj(S.mods))S.mods={};
    PE.forEach(e=>{const o=slot(T,e,e===inst(T))||scr(e);S.eng[e]=o;PTR.e[e]=o});
    PM.forEach(e=>{let o=mslot(T,e);if(!o&&e===inst(T))o=mbase(T,e);if(o)S.mods[e]=o;else delete S.mods[e];PTR.m[e]=o||undefined});
    if(!VS.length){S.rsPre=rslot(T);PTR.r=S.rsPre}
    PT=T;GEN={s:S,et:S.et,mt:S.mt,rp:S.rp}}
  /* something replaced the pointed object at the editing level: that is now the channel's own */
  function adopt(){if(!PT)return;const E=S.eng,M=S.mods;
    if(obj(E))PE.forEach(e=>{const o=E[e];if(o===PTR.e[e]||!obj(o))return;(obj(S.et[PT])?S.et[PT]:(S.et[PT]={}))[e]=o;PTR.e[e]=o});
    PM.forEach(e=>{const o=obj(M)?M[e]:undefined;if(o===PTR.m[e])return;if(obj(o))(obj(S.mt[PT])?S.mt[PT]:(S.mt[PT]={}))[e]=o;else if(obj(S.mt[PT]))delete S.mt[PT][e];PTR.m[e]=obj(o)?o:undefined});
    if(S.rsPre!==PTR.r&&obj(S.rsPre)){S.rp[PT]=S.rsPre;PTR.r=S.rsPre}}
  const isFresh=()=>!GEN||GEN.s!==S||GEN.et!==S.et||GEN.mt!==S.mt||GEN.rp!==S.rp||!obj(S.et)||!obj(S.mt)||!obj(S.rp);
  /* a borrowed engine (the idea's offline previews, 256zr): nothing is pointed or adopted meanwhile, and afterwards everything is
     pointed afresh, so what it did to S.eng / S.mods / S.rsPre never reaches a channel */
  let BOX=0;function sandbox(f){BOX++;try{return f()}finally{BOX--;if(!BOX){PT=null;GEN=null;ensure()}}}
  function ensure(){if(BOX)return;try{if(isFresh()){migrate();heal();SCR={};PT=null}
      if(VS.length){const T=VS[VS.length-1];if(T!==PT||!GEN||GEN.s!==S)point(T);return}
      if(PT)adopt();const T=editT();if(T&&(T!==PT||!GEN))point(T)}catch(e){globalThis.__el&&globalThis.__el(e)}}
  function pushV(id){ensure();VS.push(id);try{point(id)}catch(e){globalThis.__el&&globalThis.__el(e)}}
  function popV(){VS.pop();try{const T=VS.length?VS[VS.length-1]:editT();if(T)point(T)}catch(e){globalThis.__el&&globalThis.__el(e)}}
  /* edit a given channel (presets, Starter, assistant): the replacements made meanwhile become that channel's */
  function withEdit(id,f){const keep=OVR;ensure();OVR=id;ensure();try{return f()}finally{ensure();OVR=keep;ensure()}}
  /* every synth channel has its instance of the engine it plays (for the app engine, which reads each channel's) */
  function all(){ensure();TRACKS.forEach(t=>{if(!t.mel)return;const e=inst(t.id);if(PE.includes(e))slot(t.id,e,true);if(PM.includes(e)&&!mslot(t.id,e))mbase(t.id,e)})}

  /* the channel an engine's own card / knob means: the one being worked on if it plays that engine, else the (first open) channel
     that plays it (a Moog card on the main page edits the channel that plays Moog), else the one being worked on */
  function chanOf(k){const T=VS.length?VS[VS.length-1]:editT();if(!T||inst(T)===k||k==='analog')return T;
    const on=i=>typeof trkOn!=='function'||trkOn(i);let f=null;TRACKS.forEach((t,i)=>{if(!f&&t.mel&&S.inst[t.id]===k&&on(i))f=t.id});return f||T}
  const _engE=engE;
  engE=function(k,id){if(BOX)return _engE(k);ensure();if(!PE.includes(k))return _engE(k);if(id&&!isMel(id))id=null;if(!id&&!VS.length)id=chanOf(k);const T=id||PT;if(!T)return _engE(k);
    if(T===PT){let o=S.eng[k];if(obj(o)&&o!==SCR[k])return o;o=slot(T,k,true);S.eng[k]=o;PTR.e[k]=o;return o}
    return slot(T,k,true)};
  const _mo=modOf;modOf=function(e){ensure();const M=_mo.apply(this,arguments);if(!VS.length&&PM.includes(e))adopt();return M};
  {const _mv=melVoice;melVoice=function(id){if(BOX||!isMel(id))return _mv.apply(this,arguments);pushV(id);try{return _mv.apply(this,arguments)}finally{popV()}}}
  if(typeof window.__rsPresets==='function'){const _rp=window.__rsPresets;window.__rsPresets=(e,id)=>_rp(e,id).map(x=>{const f=x.f;return Object.assign({},x,{f:()=>id?withEdit(id,f):f()})})}
  if(typeof engLoad==='function'){const _el=engLoad;engLoad=function(e,name,id){if(BOX)return _el(e,name);const ids=id?[id]:TRACKS.filter(t=>t.mel&&S.inst[t.id]===e).map(t=>t.id);if(!ids.length)return _el(e,name);ids.forEach(t=>withEdit(t,()=>_el(e,name)))};window.__engLoad=engLoad}
  setInterval(ensure,100);
  window.__syn={ensure,all,pushV,popV,withEdit,editT,chanOf,sandbox,PE,PM,track:()=>PT};
  ensure();
})();
