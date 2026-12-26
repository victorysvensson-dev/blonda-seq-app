/* ================= (v546) IDEA FROM A LOOP: deep listens to loop 1 and builds the idea around it =================
   Victory: "kan man göra en deep variant … from loop … så man kan klicka i en funktion som gör att deep gör en ny idé fast den
   analyserar loop 1 och lyssnar och tar ut ackord och sånt fast riktigt riktigt noga och bra, sen bygger upp saker som passar
   till den loopen, och om man klickar deep igen så hittar den på något annat som passar".

   A switch "loop" beside fast / deep on the idea screen, and a small "loop" pill after the deep button in the top row (not on a
   phone, where the idea screen's switch is the way). While it is on, every new idea (deep or fast) is built around the loop in
   loop slot 1 (or the first slot that holds a sound):
   - listening, once per loop (kept for the session per sound and slot transpose), everything the app can hear, together:
     · the ear (256zc): tempo by the onsets, bars, chords per half bar (Viterbi), the key with its confidence, the bass line per
       16th, drums on 16 steps (low / snare / hats), swing, brightness, how busy;
     · the notes (256zp, Basic Pitch on the device): every note, chords per beat with their bass (slash chords), the key from the
       notes, the parts (bass / chords / top);
     · the chroma (256j): key, chords and how tonal the loop is (a drum loop is not);
     · the kick, checked on its own: a low band (under 140 Hz) per step – an onset that dies within 120 ms is a kick, one that
       holds is a bass note (the ear's low band cannot tell them apart);
     · the loop's weight in five bands, measured as deep measures a sound (256zr __deepMeasure), so the search can keep the
       idea's sounds out of the loop's way.
     The key is a vote of the three (notes count most when there are enough of them); the chords are one per bar, the one that
     sounds longest in the bar by the notes (the ear's, then the chroma's, when the notes are not there), with its bass note
     (from the notes or the ear's bass line) – a chord over another bass note becomes an inversion with that bass. A loop of 1 or
     2 bars repeats its chords over the Starter's 4; 8 bars or more give 8 (the Starter plays one chord per bar).
   - building (every press, so every idea is a new fit): the idea is made as always (style, groove, top line, sounds), then
     · the tempo is the loop's own (it plays unstretched; the style is made again up to 3 times to find one whose tempo lies
       near the loop's), the swing the loop's when it has drums;
     · the key, the scale (plain: the loop's chords as heard) and the chords are the loop's, the top line moved onto the new
       scale (transposed with the loop slot's transpose, as 256j does);
     · what the loop already plays is left to it: chords in the loop – the idea's chord layer and pad mostly stay out; a bass in
       the loop – no sub; a top line in the loop – the idea's top line plays less, an octave away when it would sit on it; kick,
       snare / clap, hats in the loop – those drum tracks stay empty (the rest of the kit plays). Never everything out: at least
       one layer always plays. Chance keeps each press different;
     · in deep, the search (256zr) counts the loop as one more layer the idea's sounds must sit apart from.
   - when the loop is not heard yet the idea waits for it: in deep the box says what it hears ("listening to loop 1 …") and the
     idea plays when it is built; in fast the idea is built around the loop as soon as it is heard. A loop with no clear key (a drum
     loop) gives its tempo, swing and drums only – the idea keeps its own key and chords.
   (v547) Victory: "jag tror inte den lyssnar så noga?". Measured instead of guessed: 100 of his own pack loops with the key in the
   file name (the key was right in 42, now 56; the rest mostly never play their home note clearly) and his own export of project
   17 (a Suno vocal chop loop): the voice was taken for chords and a bass, the idea's top line sat an octave over it and shrill
   (median MIDI 90), the drums 10 dB over the loop. Now: a better key (below), roles from how the notes stack and from the sound
   itself (low share, pitch clarity), the idea's top line kept to the loop's own notes and away from its melody (at most C6),
   chords and bass answering a melody in its gaps or locking to a chord loop's accents, never a doubled top line, and the loop
   heard: its slot up, the idea's drum and synth buses a step down. The search, undo, projects and the native engine: as above.

   Thought through before building:
   - it only sets what an idea already sets (S.bpm, S.master.swing, S.stx: root, mode, sc, custom chords, layers, top line, drum
     steps in S.pats) inside the idea's own undo step (push() before act.idea; in deep the building happens before the search,
     still inside that step), so undo, idea memories (197 snapI: stx, bpm, swing, pats), saved projects and the native engine
     need nothing new (NATIVE.md notes it). The switch is kept on this device ('blonda.duo.fromloop'), not in the project.
   - the loop itself: v461 turns off loops cut from a song when an idea comes – not this one (199 asks srcSlot); a slot that is
     off is turned on (the idea is built for it). Its effects and slot stay (256zn keeps loops). The tempo and key locks give way
     to the loop while the switch is on (the loop decides); the eastern scales and drops still work on the idea's own parts.
   - Orbit, chop, PLUG, the library: untouched. "new chords" / "new groove" / "new sounds" do not rebuild around the loop.
   - iPad / Mac: the switch sits in the idea screen's top row beside fast / deep (on a phone it wraps with it); the top-row pill is
     hidden under 760 px. ================= */
(()=>{
  const LS='blonda.duo.fromloop',NN=typeof STX_NN!=='undefined'?STX_NN:['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
  const log=e=>{try{globalThis.__el&&globalThis.__el(e)}catch(_){}};
  let on=(()=>{try{return localStorage.getItem(LS)==='1'}catch(e){return false}})();
  const cache=new Map();let job=null,pending=false,lastMsg='';

  /* the loop: slot 1, or the first slot with a sound */
  function srcSlot(){const L=S.loops||[];const ok=k=>{const l=L[k];return !!(l&&l.sid&&typeof SMP!=='undefined'&&SMP.get(l.sid))};if(ok(0))return 0;for(let k=1;k<L.length;k++)if(ok(k))return k;return -1}
  const keyOf=k=>{const l=S.loops[k];return l.sid+'|'+(l.tr||0)};

  /* ---------- listening ---------- */
  const pcOf=s=>{const m=/^([A-G]#?)/.exec(String(s||''));return m?NN.indexOf(m[1]):-1};
  const QOK=q=>typeof STX_Q!=='undefined'&&STX_Q[q]?q:(q==='5'?'':null);
  function parseChord(name){const s=String(name||'').split('|')[0].trim();const r=pcOf(s);if(r<0)return null;const rest=s.slice(NN[r].length).split('/')[0];let q=QOK(rest);
    if(q==null&&typeof STX_QN!=='undefined')for(const k in STX_QN)if(STX_QN[k]===rest){q=k;break}return {r,q:q==null?(rest.startsWith('m')?'m':''):q}}
  /* drums by band, on their own (the ear's bands also catch bass and chord onsets): per 16th step an onset that dies fast is a hit.
     kick: under 140 Hz, gone within 120 ms (a bass note holds); snare / clap: 1.5–6 kHz on beats 2 and 4; hats: over 7 kHz. */
  async function bandHits(buf,bpm,bars,o){const sr=o.sr,dur=Math.min(buf.duration,bars*240/bpm),len=Math.max(64,Math.ceil(dur*sr));
    const oc=new OfflineAudioContext(1,len,sr),s=oc.createBufferSource();s.buffer=buf;let node=s;
    for(const [ty,fq] of o.f){const f=oc.createBiquadFilter();f.type=ty;f.frequency.value=fq;f.Q.value=.7;node.connect(f);node=f}node.connect(oc.destination);s.start(0);
    const x=(await oc.startRendering()).getChannelData(0),hop=Math.round(sr*.005),env=[];for(let i=0;i+hop<=x.length;i+=hop){let q=0;for(let j=0;j<hop;j++)q+=x[i+j]*x[i+j];env.push(Math.sqrt(q/hop))}
    const fps=sr/hop,stF=fps*60/bpm/4,mx=env.reduce((a,b)=>Math.max(a,b),0)||1e-9,dk=Math.round(o.decay*fps),hit=new Array(bars*16).fill(0),amp=new Array(bars*16).fill(0);let held=0;
    for(let s2=0;s2<bars*16;s2++){const c=Math.round(s2*stF);let pk=0,at=c;for(let f=Math.max(0,c-2);f<=Math.min(env.length-1,c+4);f++)if(env[f]>pk){pk=env[f];at=f}
      amp[s2]=pk/mx;const before=env[Math.max(0,c-4)]||0;if(!(pk>mx*.3&&pk>before*1.8))continue;const later=env[Math.min(env.length-1,at+dk)]||0;if(later/pk<.4)hit[s2]=1;else held++}
    return {hit,amp,held:held/Math.max(1,bars),loud:mx}}
  async function drumCheck(buf,bpm,bars){const B=Math.min(bars,4),out={kick:false,snare:false,hats:false,per:0};
    try{const k=await bandHits(buf,bpm,B,{sr:4000,f:[['lowpass',140],['lowpass',140]],decay:.12});const n=k.hit.reduce((a,b)=>a+b,0)/B;out.per=n;out.kick=n>=1.5&&n>=k.held*.8}catch(e){log(e)}
    try{const sn=await bandHits(buf,bpm,B,{sr:16000,f:[['highpass',1500],['lowpass',6000]],decay:.1});let on=0,ab=0,ak=0;for(let b=0;b<B;b++){if(sn.hit[b*16+4]||sn.hit[b*16+12])on++;ab+=sn.amp[b*16+4]+sn.amp[b*16+12];ak+=sn.amp[b*16]+sn.amp[b*16+8]}const all=sn.hit.reduce((a,b)=>a+b,0)/B;
      /* the backbeat must stand out over the kick's own click on 1 and 3 */out.snare=on>=Math.ceil(B/2)&&all<=8&&ab>ak*1.6}catch(e){log(e)}
    try{const h=await bandHits(buf,bpm,B,{sr:22050,f:[['highpass',7000],['highpass',7000]],decay:.06});out.hats=h.hit.reduce((a,b)=>a+b,0)/B>=4&&h.hit.filter((v,i)=>v&&i%4).length/B>=2}   /* hats play between the beats too, not only a click on each beat */catch(e){log(e)}
    return out}
  /* (v547) what kind of sound the loop is, measured on its own: how much of it lies under 150 Hz (a bass, not a voice whose low
     notes the ear's bass line can mistake for one), and how clear its pitch is in the middle band – a voice, a lead or a pluck
     line has one clear pitch at a time (autocorrelation close to 1), chords and stacks do not – with that pitch's register. */
  async function voiceCheck(buf,useS){const out={low:0,clar:0,f0:null};try{const sr=11025,n=Math.max(2048,Math.ceil(useS*sr));
      const oc=new OfflineAudioContext(2,n,sr),s=oc.createBufferSource();s.buffer=buf;const sp=oc.createChannelSplitter(2),mg=oc.createChannelMerger(2),lp=oc.createBiquadFilter(),hp=oc.createBiquadFilter(),lp2=oc.createBiquadFilter();
      lp.type='lowpass';lp.frequency.value=150;hp.type='highpass';hp.frequency.value=150;lp2.type='lowpass';lp2.frequency.value=1800;
      s.connect(lp);s.connect(hp);hp.connect(lp2);lp.connect(mg,0,0);lp2.connect(mg,0,1);mg.connect(oc.destination);s.start(0);
      const r=await oc.startRendering(),lo=r.getChannelData(0),mid=r.getChannelData(1);let el=0,em=0;for(let i=0;i<n;i++){el+=lo[i]*lo[i];em+=mid[i]*mid[i]}out.low=el/((el+em)||1e-12);
      const W=1024,H=512,tMin=Math.floor(sr/900),tMax=Math.ceil(sr/90),cl=[],f=[];let mx=0;const E=[];for(let o=0;o+W<=n;o+=H){let e=0;for(let i=0;i<W;i++)e+=mid[o+i]*mid[o+i];E.push(e);if(e>mx)mx=e}
      for(let k=0,o=0;o+W<=n;k++,o+=H){if(E[k]<mx*.03)continue;let best=0,bt=0;for(let t=tMin;t<=tMax;t++){let a=0,b=0,c=0;for(let i=0;i+t<W;i+=2){const x=mid[o+i],y=mid[o+i+t];a+=x*y;b+=x*x;c+=y*y}const v=a/Math.sqrt(b*c||1e-12);if(v>best){best=v;bt=t}}cl.push(best);if(best>.75)f.push(69+12*Math.log2(sr/bt/440))}
      cl.sort((a,b)=>a-b);out.clar=cl.length?cl[cl.length>>1]:0;f.sort((a,b)=>a-b);out.f0=f.length>4?f[f.length>>1]:null}catch(e){log(e)}return out}
  async function bandsOf(buf,bpm){if(typeof window.__deepMeasure!=='function')return null;const SR=24000,dur=Math.min(buf.duration,2*240/bpm),n=Math.max(256,Math.ceil(dur*SR));
    const oc=new OfflineAudioContext(2,n,SR),s=oc.createBufferSource();s.buffer=buf;s.connect(oc.destination);s.start(0);const r=await oc.startRendering();
    return __deepMeasure(r.getChannelData(0),r.getChannelData(1))}
  const cover=(N,a,b)=>{const iv=N.map(n=>[Math.max(a,n.s),Math.min(b,n.e)]).filter(([x,y])=>y>x).sort((p,q)=>p[0]-q[0]);let t=0,cs=-1,ce=-1;
    iv.forEach(([x,y])=>{if(x>ce){if(ce>cs)t+=ce-cs;cs=x;ce=y}else ce=Math.max(ce,y)});if(ce>cs)t+=ce-cs;return t/Math.max(1e-6,b-a)};
  async function listen(k,say){say=say||(()=>{});const L=S.loops[k],sm=SMP.get(L.sid);try{initAudio()}catch(e){}
    const buf=await ensureBuf(sm);if(!buf)throw new Error('the loop could not be read');
    say('listening to loop '+(k+1)+' · '+sm.name);
    let E=null;try{if(window.__ear)E=await __ear.analyze(sm)}catch(e){log(e)}
    const bpm=sm.bpm>30?+sm.bpm:(E&&E.tempo>30?E.tempo:240*(sm.bars||4)/buf.duration);
    const bars=Math.max(1,Math.min(16,sm.bars||(E&&E.bars)||Math.round(buf.duration*bpm/240)||4)),barS=240/bpm,useB=Math.min(bars,8),useS=Math.min(buf.duration,useB*barS);
    say('tempo '+Math.round(bpm*10)/10+' bpm · '+bars+' bars'+(E&&E.swing&&!/straight/.test(E.swing)?' · swing '+E.swing.split(' ')[0]+' %':''));
    /* (v549) the notes: MuScriptor where the app has it (it won the blind test 5–1 over Basic Pitch, 256zqw); a reading with fewer
       than two notes per bar (it can miss a solo voice or lead completely) → Basic Pitch, as before v549 */
    let N=null,heard='';try{if(window.__msRead){const R=await __msRead(sm,buf,say);if(R&&R.notes.length>=Math.max(6,2*useB)){N=R;heard='MuScriptor'}}}catch(e){log(e)}
    if(!N){say('hearing the notes');try{if(window.__pitch&&__pitch.read){N=await __pitch.read(sm,{bpm});heard='Basic Pitch'}}catch(e){log(e)}}
    let C=null;try{if(window.__keyFromLoop)C=__keyFromLoop.analyze(sm)}catch(e){log(e)}
    let K=null;try{K=await drumCheck(buf,bpm,useB)}catch(e){log(e)}
    let M=null;try{M=await bandsOf(buf,bpm)}catch(e){log(e)}
    const V=await voiceCheck(buf,useS);
    /* the key (v547, measured on 100 of Victory's own pack loops whose key is in the file name: 42 right before, 56 now – the rest
       are mostly loops that never play their home note clearly, pentatonic or modal, where only the composer's name tells):
       the notes, with the harmonics the note model hears as notes taken out (a 12th or a 17th over a louder note), against
       Albrecht & Shanahan's key profiles, the chroma against the same, how much of the loop lies in the key's scale (twice),
       and a little for the first chord being the key's own. Without the note model: the old vote of the ear and the chroma. */
    const nN=N&&N.notes?N.notes.length:0;
    const AS={dur:[.238,.006,.111,.006,.137,.094,.016,.214,.009,.080,.008,.081],moll:[.220,.006,.104,.123,.019,.103,.012,.214,.062,.022,.061,.052]},SCL={dur:[0,2,4,5,7,9,11],moll:[0,2,3,5,7,8,10]};
    const corrR=(v,P,r)=>{let sa=0,sb=0;for(let i=0;i<12;i++){sa+=v[(i+r)%12];sb+=P[i]}sa/=12;sb/=12;let a=0,da=0,db=0;for(let i=0;i<12;i++){const x=v[(i+r)%12]-sa,y=P[i]-sb;a+=x*y;da+=x*x;db+=y*y}return a/Math.sqrt(da*db||1e-12)};
    const pcw=new Array(12).fill(0);if(nN){const NS=N.notes.filter(n=>n.s<useS);NS.forEach(n=>{let w=1;for(const m of NS){if(m===n||m.e<=n.s||m.s>=n.e||(m.v||1)<(n.v||1)*.5)continue;const d=n.p-m.p;if(d===19||d===31)w=Math.min(w,.15);else if(d===28)w=Math.min(w,.3)}pcw[n.p%12]+=(Math.min(n.e,useS)-n.s)*(n.v||1)*w})}
    let chAll=null;try{if(window.__keyFromLoop&&__keyFromLoop.chroma)chAll=Array.from(__keyFromLoop.chroma(buf,0,useS,C?C.tune:0)[0])}catch(e){log(e)}
    let best=null;
    if(nN>=8){const tot=pcw.reduce((a,b)=>a+b,0)||1,fc=(N.chords||[]).find(c=>c.t<useS&&c.q!=='dim'&&c.q!=='m7b5');let bs=-1e9;
      for(let r=0;r<12;r++)for(const m of ['dur','moll']){let v=corrR(pcw,AS[m],r)+(chAll?corrR(chAll,AS[m],r):0)+2*SCL[m].reduce((a,i)=>a+pcw[(r+i)%12],0)/tot;
        if(fc){const mi=/^m(?!aj)/.test(fc.q);if(fc.r===r&&mi===(m==='moll'))v+=.3}if(v>bs){bs=v;best=r+'|'+m}}}
    else{const vote=new Map(),add=(r,m,w)=>{if(r<0||!(w>0))return;const kk=r+'|'+m;vote.set(kk,(vote.get(kk)||0)+w)};
      if(E&&E.key){const r=pcOf(E.key);add(r,/minor/.test(E.key)?'moll':'dur',.8+(E.key_confidence||0))}
      if(C)add(C.root,C.mode,C.clear?1:.4);let bv=0;vote.forEach((v,kk)=>{if(v>bv){bv=v;best=kk}})}
    /* no third at all (a bass of roots and fifths, a power riff): minor, as most such loops are meant */
    if(best&&nN>=8){const [r0]=best.split('|').map(Number),tt=pcw.reduce((a,b)=>a+b,0)||1;if(pcw[(r0+3)%12]/tt<.03&&pcw[(r0+4)%12]/tt<.03)best=r0+'|moll'}
    /* the loop's own notes (weight per pitch class): the idea's top line keeps to them, so even where the home note is a guess
       nothing the idea plays clashes with the loop */
    /* where the loop's notes start, per 16th over 4 bars – the idea's chords and bass can then play in its gaps */
    const ons=[0,1,2,3].map(()=>new Array(16).fill(0));if(nN){const st=barS/16,nb=Math.min(4,bars);N.notes.forEach(n=>{if(n.s>=nb*barS)return;const i=Math.round(n.s/st),b=Math.floor(i/16)%nb,j=i%16;for(let k=b;k<4;k+=nb)ons[k][j]+=(n.v||1)*Math.min(1,(n.e-n.s)/st)})
      /* only its accents count: per bar the steps with at least half the strongest start, at most six */
      ons.forEach((on,b)=>{const mx=Math.max(...on)||1,keep=on.map((v,j)=>[v,j]).filter(([v])=>v>=mx*.5).sort((a,c)=>c[0]-a[0]).slice(0,6).map(x=>x[1]);ons[b]=on.map((_,j)=>keep.includes(j)?1:0)})}
    const pcs=(()=>{const v=nN>=8?pcw:(chAll||new Array(12).fill(0));const t=v.reduce((a,b)=>a+b,0)||1;return v.map(x=>+(x/t).toFixed(3))})();
    let root=-1,mode='moll';if(best){const [r,m]=best.split('|');root=+r;mode=m}
    /* the chords, one per bar */
    const per=[];for(let b=0;b<useB;b++){const a=b*barS,e=(b+1)*barS;let ch=null;
      if(N&&N.chords&&N.chords.length&&nN>=6){let bo=0;N.chords.forEach(c=>{const o=Math.min(e,c.t+c.d)-Math.max(a,c.t);if(o>bo){bo=o;ch=c}});if(ch&&bo<barS*.25)ch=null;if(ch)ch={r:ch.r,q:QOK(ch.q)??'',bass:ch.bass!=null?ch.bass:ch.r,name:ch.name,src:'notes'}}
      if(!ch&&E&&E.chords&&E.chords[b]){const p=parseChord(E.chords[b]);if(p)ch={r:p.r,q:p.q,bass:p.r,name:NN[p.r]+((STX_QN&&STX_QN[p.q])??p.q)}}
      if(!ch&&C&&C.ch&&C.ch.length){const n=C.ch.length,i=Math.min(n-1,Math.floor(b*n/useB)),c=C.ch[i];const r=(C.root+c[0])%12;ch={r,q:QOK(c[1])??'',bass:r,name:NN[r]+((STX_QN&&STX_QN[c[1]])??c[1])}}
      /* the bass note of the bar from the ear's bass line, when the notes did not give one */
      if(ch&&ch.bass===ch.r&&E&&E.bassline&&E.bassline.length){const h=new Array(12).fill(0);E.bassline.forEach(q=>{if(q.bar===b+1){const pc=pcOf(q.note);if(pc>=0)h[pc]+=q.len}});
        let bb=-1,bm=0;h.forEach((v,i)=>{if(v>bm){bm=v;bb=i}});const tones=(STX_Q[ch.q]||STX_Q['']).map(x=>(ch.r+x)%12);if(bb>=0&&bb!==ch.r&&tones.includes(bb)&&bm>=8)ch.bass=bb}
      /* every candidate (notes, ear: both halves, chroma) is measured against the bar's own sound: the chord tones against the
         rest of the bar's notes, its bass against the bar's low notes; the notes' chord gets a head start (it heard the actual notes) */
      try{const cands=[];if(ch)cands.push(Object.assign({w:ch.src==='notes'?.12:0},ch));
        if(E&&E.chords&&E.chords[b])String(E.chords[b]).split('|').forEach(nm=>{const p=parseChord(nm);if(p)cands.push({r:p.r,q:p.q,bass:p.r,w:0})});
        if(C&&C.ch&&C.ch.length){const n=C.ch.length,i=Math.min(n-1,Math.floor(b*n/useB)),c=C.ch[i];cands.push({r:(C.root+c[0])%12,q:QOK(c[1])??'',bass:(C.root+c[0])%12,w:0})}
        if(cands.length>1&&window.__keyFromLoop&&__keyFromLoop.chroma){const [cv,lo]=__keyFromLoop.chroma(buf,a,Math.min(e,buf.duration),C?C.tune:0),tot=cv.reduce((x,y)=>x+y,0)||1,lt=lo.reduce((x,y)=>x+y,0)||1;
          const sc=c=>{const tones=(STX_Q[c.q]||STX_Q['']).map(x=>(c.r+x)%12),set2=new Set(tones);let v=0;tones.forEach((t,ix)=>v+=(ix===0?1:ix<3?.8:.45)*cv[t]/tot);for(let pc=0;pc<12;pc++)if(!set2.has(pc))v-=.35*cv[pc]/tot;return v+.6*lo[c.bass]/lt+.4*lo[c.r]/lt+c.w-(tones.length>3?.02:0)};
          let bc=null,bs2=-9;cands.forEach(c=>{const v=sc(c);if(v>bs2){bs2=v;bc=c}});if(bc&&(!ch||bc!==cands[0]))ch={r:bc.r,q:bc.q,bass:bc.bass,name:NN[bc.r]+((STX_QN&&STX_QN[bc.q])??bc.q)}}}catch(e2){log(e2)}
      per.push(ch)}
    /* (v548) the chord of each bar, chosen by what fits the loop's own notes in that bar: every root and kind, scored by how much of
       the bar's notes it holds, minus every chord tone a semitone from a note the loop plays (that is what clashes), a little for
       fewer notes, for the bar's bass note as root and for staying in the key. Measured on project 17: the old pick (A#m7 in bar 1,
       whose F the voices hardly sing next to their F#) clashed twice as much as the loop does with itself; the new one (G#sus4,
       D#m, D#m7, D#m) does not. Used whenever the note model heard the loop. */
    if(nN>=6&&root>=0){const KQ=['','m','7','maj7','m7','sus2','sus4','6','m6','add9','madd9'].filter(q=>STX_Q[q]),scl=new Set((mode==='dur'?[0,2,4,5,7,9,11]:[0,2,3,5,7,8,10]).map(i=>(root+i)%12));
      const NS=N.notes.filter(n=>n.s<useS).map(n=>{let w=1;for(const m of N.notes){if(m===n||m.e<=n.s||m.s>=n.e||(m.v||1)<(n.v||1)*.5)continue;const d=n.p-m.p;if(d===19||d===31)w=Math.min(w,.15);else if(d===28)w=Math.min(w,.3)}return {s:n.s,e:n.e,p:n.p,v:(n.v||1)*w}});
      for(let b=0;b<useB;b++){const a=b*barS,e=Math.min(useS,(b+1)*barS),w=new Array(12).fill(0),lo=new Array(12).fill(0);let low=999;
        NS.forEach(n=>{const o=Math.min(e,n.e)-Math.max(a,n.s);if(o<=0)return;w[n.p%12]+=o*n.v;if(n.p<low)low=n.p});
        NS.forEach(n=>{const o=Math.min(e,n.e)-Math.max(a,n.s);if(o>0&&n.p<=low+5)lo[n.p%12]+=o*n.v});
        const tot=w.reduce((x,y)=>x+y,0);if(!(tot>0))continue;const lt=lo.reduce((x,y)=>x+y,0)||1;let bc=null,bs=-9;
        for(let r=0;r<12;r++)for(const q of KQ){const iv=STX_Q[q].map(x=>x%12),tones=[...new Set(iv.map(x=>(r+x)%12))];let cov=0,cl=0;tones.forEach(t=>{cov+=w[t];cl+=w[(t+1)%12]+w[(t+11)%12]});
          let v=cov/tot-1.2*cl/tot-.02*(tones.length-3)+.06*lo[r]/lt+(tones.every(t=>scl.has(t))?.03:0);if(v>bs){bs=v;bc={r,q}}}
        if(bc){let bass=bc.r;const tones=STX_Q[bc.q].map(x=>(bc.r+x)%12);let bm=0;lo.forEach((v,i)=>{if(v>bm&&tones.includes(i)){bm=v;bass=i}});if(lo[bc.r]>=bm*.6)bass=bc.r;
          per[b]={r:bc.r,q:bc.q,bass,name:NN[bc.r]+((STX_QN&&STX_QN[bc.q])??bc.q)}}}}
    /* (v547) a bass line alone (most of it under 150 Hz, almost never three notes at once): its chords are the key's own triad on
       the bar's main bass note – read as chords, a bass gave nonsense (C#m7 A# A7 … for a D minor bass) */
    const bassOnly=V.low>.5&&nN>=6&&(()=>{let p3=0,vv=0;for(let t=0;t<useS;t+=.05){const s2=new Set(N.notes.filter(n=>n.s<=t&&n.e>t).map(n=>n.p%12));if(s2.size){vv++;if(s2.size>=3)p3++}}return vv>0&&p3/vv<.12})();
    if(bassOnly&&root>=0){const scl=mode==='dur'?[0,2,4,5,7,9,11]:[0,2,3,5,7,8,10];
      for(let b=0;b<useB;b++){const h=new Array(12).fill(0);N.notes.forEach(n=>{const a=b*barS,e=(b+1)*barS,o=Math.min(e,n.e)-Math.max(a,n.s);if(o>0)h[n.p%12]+=o*(n.v||1)*(n.p<55?2:1)});
        let bp=-1,bm=0;h.forEach((v,i)=>{if(v>bm){bm=v;bp=i}});if(bp<0)continue;const di=scl.indexOf(((bp-root)%12+12)%12);if(di<0)continue;
        const t3=(scl[(di+2)%7]-scl[di]+12)%12,t5=(scl[(di+4)%7]-scl[di]+12)%12,q=t3===3&&t5===6?'dim':t3===3?'m':'';per[b]={r:bp,q,bass:bp,name:NN[bp]+((STX_QN&&STX_QN[q])??q)}}}
    /* parts: what the loop already plays */
    const P=N&&N.parts?N.parts:{bass:[],chords:[],top:[]};
    /* (v547) the roles, from how the notes stack (when the note model ran) and from the sound itself (always):
       chords = three or more different notes at once for a real share of the loop; a melody = one or two at a time; a bass = real
       energy under 150 Hz. Before, a vocal chop loop counted as chords and bass (the ear's bass line read its low notes, and a
       tonal loop without the note model counted as chords), so the idea left out its chords, pad and sub and kept only a top line. */
    let poly3=0,mono=0,voiced=0;if(nN>=6){const dt=.05;for(let t=0;t<useS;t+=dt){const pcs=new Set(N.notes.filter(n=>n.s<=t&&n.e>t&&(n.v||1)>.15).map(n=>n.p%12));if(!pcs.size)continue;voiced++;if(pcs.size>=3)poly3++;else mono++}}
    const byNotes=voiced>=8,lowOk=V.low>.12;
    let chordCov=byNotes?poly3/Math.max(1,useS/.05):(V.clar<.6&&C&&C.clear?.5:0);
    let topCov=byNotes?mono/Math.max(1,useS/.05):(V.clar>=.72?.6:0);
    if(!byNotes&&V.clar>=.72)chordCov=Math.min(chordCov,.15);
    const bassCov=lowOk?Math.max(cover(P.bass||[],0,useS),E&&E.bassline?Math.min(1,E.bassline.reduce((u,q)=>u+q.len,0)/(Math.min(bars,4)*16)):0,.35):0;
    const topMed=(()=>{const src=byNotes&&topCov>chordCov?N.notes:(P.top||[]);const a=src.map(n=>n.p).filter(p=>p>=52).sort((x,y)=>x-y);return a.length?a[a.length>>1]:(V.f0!=null?Math.round(V.f0):null)})();
    const hasKick=!!(K&&K.kick),hasSnare=!!(K&&K.snare),hasHats=!!(K&&K.hats);
    let swing=null;if((hasHats||hasSnare)&&E&&E.swing){const m=/^(\d+)/.exec(E.swing);swing=/straight/.test(E.swing)?0:m?Math.max(0,Math.min(.5,(+m[1]-50)/33)):null}
    const keyClear=root>=0&&per.length&&per.every(Boolean)&&(nN>=8||(C&&C.clear)||(E&&E.key_confidence>=.55));
    const A={sid:sm.id,name:sm.name,heard,bpm,bars,root,mode,per,pcs,ons:nN?ons:null,keyClear,bassCov,chordCov,topCov,topMed,low:V.low,clar:V.clar,hasKick,hasSnare,hasHats,swing,m:M,
      by:nN>=8?'notes':E?'ear':'chroma'};
    if(keyClear)say('key '+NN[root].toLowerCase()+' '+(mode==='moll'?'minor':'major')+' · chords '+per.map(c=>c.name+(c.bass!==c.r?'/'+NN[c.bass]:'')).join(' '));
    else say('no clear key · a drum loop – the idea keeps its own key');
    const dl=[hasKick&&'kick',hasSnare&&'snare',hasHats&&'hats'].filter(Boolean),pl=[bassCov>.3&&'bass',chordCov>.3&&'chords',topCov>.3&&chordCov<=.3&&'a melody'].filter(Boolean);
    if(dl.length||pl.length)say('in the loop: '+dl.concat(pl).join(', ')+' · left to it');
    if(topMed!=null&&topCov>.3)say('its melody sits around '+NN[((Math.round(topMed)%12)+12)%12].toLowerCase()+Math.floor(Math.round(topMed)/12-1)+' · the idea plays around it');
    return A}
  function ensure(k,say){const key=keyOf(k);if(cache.has(key))return Promise.resolve(cache.get(key));if(job&&job.key===key)return job.p;
    const p=listen(k,say).then(A=>{cache.set(key,A);if(cache.size>8)cache.delete(cache.keys().next().value);return A}).finally(()=>{if(job&&job.key===key)job=null});job={key,p};return p}

  /* ---------- building ---------- */
  /* the top line's notes: the loop's own pitch classes (every one with 5 % or more of its notes), filled up to five from the key's
     scale – so a guessed home note never makes the idea play a note the loop does not have */
  function snapTop(P,A){const m=P.pat&&P.pat.klo;if(!m||typeof m!=='object'||Array.isArray(m))return;let sc=stxScale(P);
    if(A&&A.pcs){const own=[];for(let i=0;i<12;i++)if(A.pcs[i]>=.05)own.push(((i-P.root)%12+12)%12);if(own.length>=3){const set=new Set(own);for(const v of sc){if(set.size>=5)break;set.add(v)}sc=[...set].sort((a,b)=>a-b)}}
    for(const pos in m){const n=m[pos];if(typeof n!=='number')continue;const o=Math.floor(n/12),pc=((n%12)+12)%12;let bp=sc[0],bd=99;sc.forEach(v=>{const d=Math.min(Math.abs(v-pc),12-Math.abs(v-pc));if(d<bd){bd=d;bp=v}});m[pos]=o*12+bp}}
  const TR=id=>typeof TRACKS!=='undefined'?TRACKS.findIndex(t=>t.id===id):-1;
  function clearDrum(id){const i=TR(id);if(i<0||(S.lock&&S.lock[id]))return false;let any=false;for(let b=0;b<4;b++){const row=S.pats[b]&&S.pats[b][i];if(!row)continue;row.forEach(c=>{if(c&&c.v>0){c.v=0;any=true}})}return any}
  function apply(A,k){const P=stx();if(!P||!A)return '';const L=S.loops[k],R=Math.random,out=[];
    if(L&&!L.on){L.on=1;try{renderLoops()}catch(e){}}
    const bpm=Math.max(60,Math.min(180,A.bpm));if(Math.round(bpm)!==S.bpm)try{setBpm(bpm)}catch(e){log(e)}
    if(A.swing!=null){S.master.swing=+A.swing.toFixed(3);try{applyMaster()}catch(e){}}
    if(A.keyClear){const sh=((L&&L.tr?Math.round(L.tr):0)%12+12)%12,root=(A.root+sh)%12,n=A.bars>=8?8:4,src=A.per;
      const ch=[];for(let i=0;i<n;i++){const c=src[i%src.length],r=(c.r+sh)%12,bs=(c.bass+sh)%12;
        if(bs===r)ch.push([((r-root)%12+12)%12,c.q]);
        else{const tones=[...new Set((STX_Q[c.q]||STX_Q['']).map(x=>((r+x-bs)%12+12)%12))].filter(x=>x!==0).sort((a,b)=>a-b);ch.push({r:bs,iv:[0,...tones],name:NN[r]+((STX_QN&&STX_QN[c.q])??c.q)+'/'+NN[bs]})}}
      P.root=root;P.mode=A.mode;P.sc='';P.prog=0;P.src='starter';P.custom={mode:A.mode,ch,nm:'from loop'};snapTop(P,{pcs:A.pcs&&A.pcs.map((_,i)=>A.pcs[((i-sh)%12+12)%12])});
      out.push(NN[root]+(A.mode==='moll'?' minor':' major'))}
    /* what the loop plays is left to it, with chance so each press differs */
    const lay=P.lay||{},ls=P.ls||{},own=l=>ls[l]&&!String(ls[l].snd||'').startsWith('e:');
    const melody=A.topCov>.3&&A.chordCov<=.3,chords=A.chordCov>.3,bass=A.bassCov>.3;
    /* (v547) the idea plays the part the loop does not have:
       - a melody in the loop (a voice, a lead, a pluck line): the idea is its bed – chords under it (mostly), a pad now and then,
         the sub when the loop has no bass; its own top line mostly stays out (and never doubles it), and when it plays it keeps
         a sixth or more away from the loop's melody, never shrill (at most C6);
       - chords in the loop: the idea's chords and pad mostly stay out; a top line over them and the sub play;
       - a bass in the loop: no sub. */
    if(melody){if(ls.ack&&R()<.85)lay.ack=1;if(ls.luft&&R()<.45)lay.luft=1;if(lay.klo&&R()<.7)lay.klo=0;if(ls.klo)delete ls.klo.st;if(P.mel&&P.mel.dens!=null)P.mel.dens=+Math.min(P.mel.dens,.3).toFixed(2)}
    if(chords){if(lay.ack&&R()<.85)lay.ack=0;if(lay.luft&&R()<.7)lay.luft=0;if(ls.klo&&!lay.klo&&!(A.topCov>.3)&&R()<.75)lay.klo=1}
    /* (v548) a loop that also carries a melody on top of its chords (stacked voices, a vocal chop loop): the idea's top line stays
       out most of the time – measured on Victory's project 17, a Wave top line in the voice's range made v547 clash more */
    if(A.topCov>.3&&lay.klo&&R()<.85)lay.klo=0;
    /* the Starter's own sample slots (voice chops, a one-shot sound) never play over a loop: the loop is the sample, and a fixed
       one-shot ("synth stop low E" in D# minor) clashed with it */
    if(Array.isArray(P.smp))P.smp.forEach(q=>{if(q&&q.on)q.on=0});
    if(bass){if(lay.sub&&R()<.9)lay.sub=0}else if(ls.sub&&!lay.sub&&R()<.85)lay.sub=1;
    /* registers: the idea's top line away from the loop's melody; its chords under the melody */
    const kl=P.pat&&P.pat.klo&&typeof P.pat.klo==='object'?Object.values(P.pat.klo).filter(v=>typeof v==='number').sort((a,b)=>a-b):[],klMed=kl.length?kl[kl.length>>1]:0;
    /* every top line, the big synths and Wave too (v548: those were skipped, so a Wave top line sat in the loop's melody): its
       written octave moves by whole octaves (an engine's own octave correction stays inside it) */
    if(lay.klo&&ls.klo){const o0=ls.klo.oct|0,corr=String(ls.klo.snd||'')==='e:wave'?o0:0,at=o=>72+P.root+klMed+12*(o-corr);let best=o0,bs=-1e9;
      for(const o of [o0-1,o0,o0+1].filter(o=>own('klo')?o>=-1&&o<=1:true)){const m=at(o),d=A.topMed!=null?Math.abs(m-A.topMed):12;let sc2=-Math.abs(o)*.5;if(d<9)sc2-=10-d;if(m>84)sc2-=(m-84)*1.5;if(m<55)sc2-=(55-m);if(sc2>bs){bs=sc2;best=o}}ls.klo.oct=best;if(ls.klo.st)ls.klo.st.oct=Math.min(ls.klo.st.oct|0,0)}
    /* chords and pad under the loop's voices, not in them (v548: measured, they sat within a third of the voices a fifth of the time) */
    if((melody||A.topCov>.3||chords)&&A.topMed!=null&&A.topMed<74)['ack','luft'].forEach(l=>{if(lay[l]&&own(l))ls[l].oct=Math.min(ls[l].oct|0,-1)});
    /* rhythm: under a melody the idea's chords and bass answer it – they play on the one and in the loop's gaps (where no note of
       the loop starts), about a third of the steps, instead of the style's own pulse on top of the melody */
    if(melody&&A.ons&&Array.isArray(P.rh)&&(lay.ack||lay.sub)){P.rh=A.ons.map(on=>{let o='';for(let j=0;j<16;j++){const gap=!on[j]&&!on[(j+15)%16];o+=(j===0||(gap&&j%2===0&&R()<.6))?'x':'.'}if((o.match(/x/g)||[]).length<3)o='x.......x.......';return o})}
    /* over the loop's chords the idea's bass and top lock to the loop's own hits (where its chords start), so they push together */
    else if(chords&&A.ons&&Array.isArray(P.rh)){P.rh=A.ons.map(on=>{let o='';for(let j=0;j<16;j++)o+=(j===0||on[j])?'x':'.';if((o.match(/x/g)||[]).length<2)o='x.......x.......';return o})}
    if(ls.klo)delete ls.klo.st;   /* never a doubled top line over a loop: it already fills that room */
    if(!['ack','klo','sub','luft'].some(l=>lay[l]&&ls[l])){const l=melody&&ls.ack?'ack':ls.sub?'sub':'klo';lay[l]=1}
    /* the mix: the loop is what the idea is built around, so it is heard – its slot up, the idea's drums and synths a step down
       (the buses, which a new idea sets again anyway) */
    try{if(L){L.vol=Math.max(L.vol||0,.95);try{loopVolLive(k)}catch(_){}}
      if(typeof busOf==='function'){const d=busOf('dr'),y=busOf('sy');d.lv=+Math.min(d.lv==null?1:d.lv,A.hasKick?.85:.62).toFixed(2);y.lv=+Math.min(y.lv==null?1:y.lv,melody?.72:.8).toFixed(2);try{applyBuses()}catch(_){}}}catch(e){log(e)}
    const cl=[];if(A.hasKick&&clearDrum('kick'))cl.push('kick');if(A.hasSnare){if(clearDrum('snare'))cl.push('snare');if(clearDrum('clap'))cl.push('clap')}if(A.hasHats&&clearDrum('hat'))cl.push('hats');
    let msg='from loop '+(k+1)+' · '+Math.round(bpm)+' bpm';if(out.length){const sh=((L&&L.tr?Math.round(L.tr):0)%12+12)%12;msg+=' · '+out[0]+' · '+(stxChords(P)||[]).map(c=>c.name).join(' ')}else msg+=' · its drums and tempo';
    if(cl.length)msg+=' · '+cl.join(', ')+' left to the loop';if(A&&A.heard)msg+=' · heard by '+A.heard;lastMsg=msg;return msg}

  /* ---------- the idea ---------- */
  const act=window.__duoActs;if(!act||typeof act.idea!=='function')return;
  {const f=act.idea;act.idea=function(){pending=false;if(!on)return f.apply(this,arguments);const k=srcSlot();if(k<0)return f.apply(this,arguments)+' · from loop: no loop in a slot – a free idea';
    window.__fromLoopSlot=k;let m;
    /* a style near the loop's tempo: made again up to 3 times (the idea is only state; push() before it keeps one undo step) */
    const A0=cache.get(keyOf(k)),want=A0?A0.bpm:null;
    for(let t=0;t<4;t++){m=f.apply(this,arguments);if(!want||(typeof bpmLock!=='undefined'&&bpmLock))break;const r=S.bpm/want;if(r>.88&&r<1.12)break}
    if(A0){const s=apply(A0,k);if(A0.keyClear)m=String(m||'').replace(/ · [A-G]#?m?(?: (?:minor|major|hijaz|dubbel|frygisk|ungersk))? · \d+ bpm/,'');return (m||'')+' · '+s}
    pending=true;ensure(k).catch(log);return (m||'')+' · listening to loop '+(k+1)+' …'}}
  /* deep: before its search, the idea waits for the loop and is built around it (256zr go) */
  async function settle(say){if(!on)return;if(!pending){if(lastMsg&&say&&srcSlot()>=0)say(lastMsg);return}pending=false;const k=srcSlot();if(k<0)return;
    let A=null;try{A=await ensure(k,say)}catch(e){log(e);say&&say('the loop could not be heard · a free idea');return}
    apply(A,k);try{if(window.__duoCommit)__duoCommit(true)}catch(e){log(e)}say&&say(lastMsg)}
  /* fast: built when the loop is heard */
  setInterval(()=>{try{if(!on||!pending)return;if(window.__deepIsOn&&__deepIsOn())return;const k=srcSlot();if(k<0){pending=false;return}const A=cache.get(keyOf(k));if(!A)return;
    pending=false;apply(A,k);if(window.__duoCommit)__duoCommit(true);toast(lastMsg)}catch(e){log(e)}},400);
  /* heard ahead: while the switch is on, the loop in its slot is listened to as soon as it is there */
  setInterval(()=>{try{if(!on||job||document.hidden)return;const k=srcSlot();if(k<0||cache.has(keyOf(k)))return;ensure(k).catch(log)}catch(e){log(e)}},2500);
  window.__fromLoop={on:()=>on,srcSlot:()=>on?srcSlot():-1,settle,ensure,apply,occupied:()=>{if(!on)return null;const k=srcSlot();if(k<0)return null;const A=cache.get(keyOf(k));return A&&A.m?A:null},last:()=>lastMsg};

  /* ---------- the switch ---------- */
  const set=v=>{on=!!v;try{localStorage.setItem(LS,on?'1':'0')}catch(e){}paint();
    if(on){const k=srcSlot();toast(k<0?'from loop · put a loop in loop 1 first':'from loop · new ideas are built around loop '+(k+1));if(k>=0)ensure(k).catch(log)}else toast('from loop off · free ideas')};
  const st=document.createElement('style');st.textContent=`
body .duo.duo .d-fl.d-fl{all:unset;box-sizing:border-box;cursor:pointer;margin-left:6px;padding:0 12px;height:24px;line-height:24px;border-radius:99px!important;background:transparent!important;box-shadow:inset 0 0 0 1px rgba(255,255,255,.14)!important;font:500 9px/24px var(--f-mono,monospace)!important;letter-spacing:.12em;text-transform:uppercase;color:rgba(236,232,220,.5)!important;flex:none;vertical-align:middle;display:inline-block}
body .duo.duo .d-fl.d-fl.on{background:#E9C54A!important;box-shadow:inset 0 0 0 99px #E9C54A!important;color:#17181A!important}
#deepLoopBtn{margin-left:-2px}#deepLoopBtn.on{color:var(--accent,#E9C54A)}
@media (max-width:760px){#deepLoopBtn{display:none!important}}
@media (max-width:520px){body .duo.duo .d-fl.d-fl{order:10!important;margin:6px 0 0 6px!important}}`;document.head.appendChild(st);
  function paint(){document.querySelectorAll('.duo .d-fl,#deepLoopBtn').forEach(b=>{b.classList.toggle('on',on);b.setAttribute('aria-pressed',on?'true':'false')})}
  const tip='From loop: new ideas listen to loop 1 (key, chords, tempo, what it plays) and are built around it – each press another fit';
  function mount(){let ok=true;const el=document.querySelector('.duo');if(el&&!el.querySelector('.d-fl')){const md=el.querySelector('.d-mode');if(md){const b=document.createElement('button');b.className='d-fl';b.setAttribute('data-noi18n','');b.title=tip;b.textContent='loop';b.onclick=()=>set(!on);md.insertAdjacentElement('afterend',b)}else ok=false}
    const db=document.getElementById('deepBtn');if(db&&!document.getElementById('deepLoopBtn')){const b=document.createElement('button');b.id='deepLoopBtn';b.className=db.className;b.setAttribute('data-noi18n','');b.title=tip;b.textContent='loop';b.onclick=()=>set(!on);db.insertAdjacentElement('afterend',b)}else if(!db)ok=false;
    paint();return ok}
  if(!mount()){let n=0;const t=setInterval(()=>{if(mount()||++n>40)clearInterval(t)},500)}
  new MutationObserver(()=>{if(!document.querySelector('.duo .d-fl')&&document.querySelector('.duo .d-mode'))mount()}).observe(document.body,{childList:true,subtree:false});
})();
