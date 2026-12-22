/* ================= DUNK – BLONDA drum machine (v285) =================
   Eight synthesized drum channels, no samples. Each channel is one voice of the same small architecture, in the
   spirit of classic drum synths such as Microtonic:
     oscillator (sine / triangle / saw, attack + decay) whose pitch is swept by a decay envelope, a sine LFO or noise
     + noise (low / band / high pass, stereo option, exp / linear / clap envelope)
     → mix → drive → EQ → level → pan.
   BLONDA additions for weight: SUB (a sine an octave under the oscillator), CRUSH (bit steps) and the card's FAT
   (more drive and a low shelf on every channel).
   - Each channel is monophonic: a new hit cuts its last one; CHOKE groups cut each other (open / closed hat).
   - A drum track plays a channel when S.dk[track] = 'dk:<channel>' (trigger0, piece 109). The card's ON switch puts
     channels 1–8 on kick, snare, clap, hat, open hat, perc, toms, rim and puts back the old sounds when switched off.
   - The track's own tune / decay / tone still work on top (tune: pitch, decay: length, tone: noise colour).
   - Kits are stored in the project (S.dunk). Microtonic files ((.mtpreset / .mtpg kit + patterns, .mtdrum one channel) can be
     read: the eight patches become the kit, the patterns can go into SEQ.3's patterns A–D.
   Parameters keep Microtonic's units (Hz, ms, semitones, dB) so an imported preset needs no conversion.
   (v338) ORBIT: DUNK and the Orbit rings are one module, "Orbit", that plays on its own (not through the pattern):
   - S.orb = {r: 8 rings {s: 16 steps 0/1/2 (2 = accent), l: length 1–16, rot}, lc: low cut Hz (20 = off), lv: level, mu: mute, v: 'c' circle | 'e' edit, sty}
   - every ring plays its channel on the 16ths (step = global step mod its length, swing as the pattern's), into its own bus:
     voices → low cut (highpass, Butterworth) → level → mute → the drum bus. Solo id 51 (the module's S, as the mixer's).
   - a generator writes patterns (a style: the grooves, or Euclid rings) and sounds (a kit varied from one of ours).
   - the old ON switch (DUNK on the pattern's drum tracks) is gone; projects that use it still play it (trigger0, piece 109). ================= */
(()=>{
  const MAP=['kick','snare','clap','hat','ohat','perc','tom','rim'];
  const WAVES=['sine','triangle','sawtooth'],WN=['SINE','TRI','SAW'],MN=['DECAY','SINE','NOISE'],FT=['lowpass','bandpass','highpass'],FN=['LP','BP','HP'],EN=['EXP','LIN','CLAP'];
  const P0={name:'init',wave:0,freq:60,atk:0,dcy:300,mod:0,rate:50,amt:0,nf:0,nfreq:2000,q:.7071,st:0,ne:0,natk:0,ndcy:50,mix:50,dist:0,eqf:1000,eqg:0,lvl:0,pan:0,ov:0,nv:0,mv:0,ck:0,sub:0,crush:0};
  const RNG={wave:[0,2],freq:[20,20000],atk:[0,10000],dcy:[1,20000],mod:[0,2],rate:[.01,20000],amt:[-96,96],nf:[0,2],nfreq:[20,20000],q:[.1,8000],st:[0,1],ne:[0,2],natk:[0,10000],ndcy:[1,20000],mix:[0,100],dist:[0,100],eqf:[20,20000],eqg:[-40,40],lvl:[-60,12],pan:[-100,100],ov:[0,200],nv:[0,200],mv:[0,200],ck:[0,4],sub:[0,1],crush:[0,1]};
  const fix=o=>{const p=Object.assign({},P0);if(o&&typeof o==='object'){for(const k in P0){if(k==='name'){if(typeof o.name==='string')p.name=o.name.slice(0,24);continue}const v=+o[k];if(isFinite(v))p[k]=Math.max(RNG[k][0],Math.min(RNG[k][1],v))}}return p};

  /* ---------------- the kits (our own sounds) ---------------- */
  const B={
    kick:{name:'Kick',wave:0,freq:50,dcy:480,mod:0,rate:45,amt:28,nf:0,nfreq:1600,q:.7,ne:0,ndcy:10,mix:90,dist:22,eqf:80,eqg:3,lvl:0},
    snare:{name:'Snare',wave:1,freq:190,dcy:120,mod:0,rate:18,amt:8,nf:1,nfreq:2600,q:.8,ne:0,ndcy:170,mix:40,dist:15,eqf:5000,eqg:3,lvl:3},
    clap:{name:'Clap',wave:0,freq:900,dcy:8,mod:0,rate:5,amt:0,nf:1,nfreq:1250,q:1.5,ne:2,ndcy:220,mix:3,dist:10,eqf:2400,eqg:2,lvl:2},
    hat:{name:'Hat',wave:2,freq:7800,dcy:16,mod:1,rate:2900,amt:30,nf:2,nfreq:8000,q:1.1,st:1,ne:0,ndcy:38,mix:20,dist:5,eqf:11000,eqg:3,lvl:-6,ck:1},
    ohat:{name:'Open hat',wave:2,freq:7800,dcy:90,mod:1,rate:2900,amt:30,nf:2,nfreq:8000,q:1.1,st:1,ne:0,ndcy:320,mix:20,dist:5,eqf:11000,eqg:3,lvl:-7,ck:1},
    perc:{name:'Perc',wave:1,freq:620,dcy:110,mod:0,rate:25,amt:12,nf:1,nfreq:3000,q:4,ne:0,ndcy:25,mix:82,dist:8,eqf:1200,eqg:2,lvl:0},
    tom:{name:'Tom',wave:0,freq:110,dcy:360,mod:0,rate:70,amt:12,nf:0,nfreq:900,q:.7,ne:0,ndcy:35,mix:88,dist:12,eqf:200,eqg:2,lvl:-3},
    rim:{name:'Rim',wave:1,freq:1700,dcy:20,mod:0,rate:4,amt:7,nf:1,nfreq:4800,q:3,ne:0,ndcy:16,mix:60,dist:22,eqf:3000,eqg:2,lvl:1}};
  const kit=(name,fat,o)=>({name,fat,p:MAP.map(k=>fix(Object.assign({},B[k],o[k]||{})))});
  const KITS=[
    kit('Orbit',.35,{kick:{sub:.2}}),   /* (v359) the start kit is called Orbit, like the module (it was Dunk, read as the module's name) */
    kit('Tonal',.1,{kick:{freq:56,dcy:300,amt:22,rate:30,dist:8},snare:{freq:220,mix:60,nfreq:1800,ndcy:120,dist:6},clap:{nfreq:1600,ndcy:180},
      hat:{wave:0,freq:4200,mod:1,rate:1310,amt:48,mix:60,nfreq:9000,ndcy:26,lvl:-8},ohat:{wave:0,freq:4200,mod:1,rate:1310,amt:48,mix:60,nfreq:9000,dcy:160,ndcy:220,lvl:-9},
      perc:{name:'Pluck',wave:0,freq:820,mod:0,rate:12,amt:24,dcy:70,mix:95,dist:2},tom:{name:'Tone',wave:1,freq:160,dcy:260,amt:7},rim:{wave:0,freq:2400,dcy:30,mod:2,rate:900,amt:4,mix:80}}),
    kit('Grit',.7,{kick:{dist:70,dcy:600,crush:.25,eqf:120,eqg:5},snare:{nf:2,nfreq:1500,dist:60,crush:.2},clap:{dist:50,crush:.3},hat:{crush:.5,dist:30},ohat:{crush:.5,dist:30},
      perc:{wave:2,freq:300,dist:60,crush:.35,name:'Metal'},tom:{dist:50,crush:.2},rim:{crush:.6,dist:40}}),
    kit('Deep',.2,{kick:{freq:45,dcy:650,amt:18,rate:60,dist:6,eqf:60,eqg:4,sub:.35},snare:{freq:200,nf:0,nfreq:6000,ndcy:140,mix:30,dist:4,eqg:0},clap:{ndcy:300,nfreq:1100,lvl:-2},
      hat:{wave:0,mod:0,amt:0,mix:4,nfreq:9000,ndcy:30,lvl:-9},ohat:{wave:0,mod:0,amt:0,mix:4,nfreq:9000,ndcy:260,lvl:-10},
      perc:{name:'Conga',wave:0,freq:330,amt:6,rate:20,dcy:180,mix:97,dist:3},tom:{wave:0,freq:140,dcy:300},rim:{name:'Clave',wave:0,freq:2500,dcy:25,mix:96,amt:2}}),
    kit('Electro',.4,{kick:{wave:1,freq:55,dcy:420,amt:36,rate:25,dist:30},snare:{freq:240,nf:2,nfreq:2200,dist:20},
      hat:{mod:2,rate:6000,amt:24},ohat:{mod:2,rate:6000,amt:24},perc:{name:'Cowbell',wave:2,freq:560,mod:1,rate:270,amt:7,nf:1,nfreq:800,q:3,dcy:180,mix:92},
      tom:{wave:1,freq:120,amt:16,rate:40}}),
    kit('Boom',.5,{kick:{name:'808',freq:42,dcy:1600,amt:12,rate:90,dist:35,sub:.4,eqf:50,eqg:4,ndcy:6,lvl:-4},snare:{freq:210,ndcy:130,nfreq:3200,dist:25},clap:{ndcy:350,lvl:0},
      hat:{dcy:10,ndcy:22},ohat:{ndcy:240},perc:{wave:0,freq:700,dcy:90,amt:18,rate:10,mix:96,name:'Pluck'},tom:{name:'808 tom',freq:80,dcy:900,amt:9,rate:80,mix:98},rim:{dist:30}}),
    kit('Glass',.15,{kick:{freq:70,dcy:180,amt:40,rate:15,dist:10},snare:{wave:0,freq:330,mod:2,rate:40,amt:12,nfreq:6000,q:6,mix:45},clap:{nfreq:3000,q:3},
      hat:{wave:0,freq:10000,mod:1,rate:7000,amt:60,mix:50,ndcy:20},ohat:{wave:0,freq:10000,mod:1,rate:7000,amt:60,mix:50,dcy:200,ndcy:200},
      perc:{name:'Bell',wave:0,freq:1500,mod:1,rate:2200,amt:30,dcy:260,mix:98,dist:0},tom:{wave:0,freq:280,amt:18},rim:{wave:0,freq:3200,dcy:12}}),
    kit('Psy',.45,{kick:{freq:52,dcy:260,amt:34,rate:22,dist:35,eqf:1200,eqg:4},snare:{nfreq:3200,ndcy:110,mix:25},clap:{ndcy:140},
      hat:{wave:0,mod:0,amt:0,mix:2,nfreq:10000,ndcy:20},ohat:{wave:0,mod:0,amt:0,mix:2,nfreq:10000,ndcy:160},perc:{name:'Zap',wave:2,freq:1100,mod:0,rate:8,amt:30,dcy:60,crush:.2},tom:{freq:150,amt:20,rate:30}}),
    kit('Lo-Fi',.3,{kick:{crush:.45,nf:0,dist:20},snare:{crush:.5,nf:0,nfreq:4500},clap:{crush:.5,nf:0,nfreq:2000,q:1},hat:{crush:.6,nf:1,nfreq:7000},ohat:{crush:.6,nf:1,nfreq:7000},
      perc:{crush:.5},tom:{crush:.45},rim:{crush:.55}}),
    kit('Micro',.1,{kick:{freq:60,dcy:150,amt:20,rate:12,dist:12},snare:{dcy:60,ndcy:70,nfreq:4200,mix:30},clap:{ndcy:110,nfreq:2200},
      hat:{dcy:6,ndcy:9,nfreq:11000,lvl:-5},ohat:{dcy:30,ndcy:90,nfreq:11000},perc:{name:'Tick',wave:0,freq:1800,dcy:15,amt:14,rate:3,mix:90},tom:{freq:190,dcy:120},rim:{dcy:10,ndcy:8}})];

  /* ---------------- grooves (our own) ---------------- */
  const GROOVES=[
    ['Four floor',{kick:'X...x...X...x...',clap:'....x.......x...',hat:'x.x.x.x.x.x.x.x.',ohat:'..x...x...x...x.'}],
    ['Minimal',{kick:'X...x...X...x..x',clap:'....x.......x...',hat:'..x...x...x...x.',perc:'...x..x....x..x.',rim:'.x.....x..x.....'}],
    ['Breaks',{kick:'X.....x...x.....',snare:'....X.......X...',hat:'x.x.x.x.x.x.x.x.',ohat:'.......x........',tom:'..........x..x..'}],
    ['Electro',{kick:'X.....X...x.....',snare:'....X.......X...',hat:'X.x.X.x.X.x.X.x.',perc:'......x.......x.'}],
    ['Psy',{kick:'X...X...X...X...',clap:'....x.......x...',hat:'..x...x...x...x.',perc:'.x.x...x.x.x...x'}],
    ['Trap',{kick:'X......x..x.....',snare:'........X.......',hat:'xxxxxxxxXxxxXxXx',ohat:'..............x.',tom:'...........x....'}],
    ['Shuffle',{kick:'X...x...X...x...',clap:'....x.......x...',hat:'..x...x...x...x.',perc:'..x..x..x..x.x..',rim:'...x.......x....'}],
    ['Broken',{kick:'X..x....x.x.....',snare:'....X..x....X...',hat:'x.xxx.x.x.xxx.x.',perc:'..x.......x...x.'}],
    ['Dub',{kick:'X...x...X...x...',clap:'....x.......x...',hat:'..x...x...x...x.',perc:'...x..x....x....',rim:'......x.......x.'}],
    ['Tom roll',{kick:'X...x...X...x...',snare:'....X.......X...',hat:'x.x.x.x.x.x.x.x.',tom:'x..x..x.xx.x.xxx'}]];

  /* ---------------- state ---------------- */
  const st=()=>{if(!S.dunk||typeof S.dunk!=='object'||!Array.isArray(S.dunk.p)||S.dunk.p.length!==8){const k=KITS[0];S.dunk={kit:k.name,fat:k.fat,p:k.p.map(fix),on:false,prev:{},sel:0}}if(S.dunk.kit==='Dunk')S.dunk.kit='Orbit';
    const d=S.dunk;if(!d.p.every(x=>x&&typeof x==='object'))d.p=d.p.map(fix);if(!(d.sel>=0&&d.sel<8))d.sel=0;if(!d.prev||typeof d.prev!=='object')d.prev={};if(!isFinite(+d.fat))d.fat=.3;return d};

  /* ---------------- the voice ---------------- */
  const tanhC=new Map(),stepC=new Map();
  /* drive: soft at low settings, a hard overdrive at the top; a little offset adds even harmonics (warmth) */
  const tanhCurve=k=>{k=Math.round(k*4)/4;let c=tanhC.get(k);if(c)return c;const n=4096,a=.12,f=x=>Math.tanh(k*(x+a))-Math.tanh(k*a),d=Math.max(Math.abs(f(1)),Math.abs(f(-1)));c=new Float32Array(n);for(let i=0;i<n;i++){const x=i/(n-1)*2-1;c[i]=f(x)/d}tanhC.set(k,c);return c};
  const stepCurve=a=>{const L=Math.max(3,Math.round(3+Math.pow(1-a,2)*125));let c=stepC.get(L);if(c)return c;const n=4096;c=new Float32Array(n);for(let i=0;i<n;i++){const x=i/(n-1)*2-1;c[i]=Math.round(x*L)/L}stepC.set(L,c);return c};
  const last=new Array(8).fill(null);
  /* Microtonic's oscillator "triggers at full force" with attack 0, a distinct click: the sine starts at its peak (cosine phase) */
  const cosW=new WeakMap();const cosWave=c=>{let w=cosW.get(c);if(!w){w=c.createPeriodicWave(new Float32Array([0,1]),new Float32Array([0,0]),{disableNormalization:true});cosW.set(c,w)}return w};
  const cut=(v,t)=>{try{v.vg.gain.cancelAndHoldAtTime(t);v.vg.gain.setTargetAtTime(0,t,.003)}catch(e){globalThis.__el&&globalThis.__el(e)}stopV(v,t+.03)};
  const CAL=.75;
  /* a Microtonic kit plays about 9 dB louder here than in Microtonic (A/B against a recording of the same preset), so imports are trimmed */
  const IMPORT_TRIM=-9;
  /* constants of the Microtonic match, kept together so the A/B tests can try values */
  const TUNE={cosStart:true,expAtk:true,modLin:false,eqQ:.4,eqQn:.4,eqK:.85,eqFree:6,mixRev:false,dcyK:4.6,ndcyK:4.6,modK:4.6};/* level match with SEQ.3's own drums (same peak for the default kick) */
  let SRC=null;/* the sources of the voice being built */
  const nz=(c,t,end)=>{const s=c.createBufferSource();s.buffer=A.noise;s.loop=true;s.start(t,Math.random()*Math.max(.01,A.noise.duration-.05));SRC.push(s);return s};
  function voice(ch,t,vel,tp,out){const c=ctx;if(!c||!A.noise)return;const d=st(),P=d.p[ch];if(!P)return;
    tp=tp||{};const tune=+tp.tune||0,dsc=Math.pow(2,((tp.decay??.45)-.45)*2.2),tsc=Math.pow(2,((tp.tone??.5)-.5)*2.5);
    vel=Math.max(0,Math.min(1,vel==null?.8:vel));
    /* Microtonic: a step without accent plays at velocity 64, with accent 127. SEQ.3's steps are .72 and 1, so they map onto that */
    const mv=vel<=.72?vel/.72*.5:.5+(vel-.72)/.28*.5,sens=P.ov||P.nv||P.mv;const vs=s=>Math.max(0,1-s/100*(1-mv));
    /* the channel's own last hit, and its choke group */
    if(last[ch])cut(last[ch],t);if(P.ck)for(let j=0;j<8;j++)if(j!==ch&&last[j]&&d.p[j].ck===P.ck)cut(last[j],t);
    SRC=[];
    const atk=P.atk/1000,dcy=Math.max(.001,P.dcy/1000*dsc),natk=P.natk/1000,ndcy=Math.max(.001,P.ndcy/1000*dsc);
    const oLen=atk+dcy*1.5,nLen=natk+(P.ne===1?ndcy:ndcy*1.5)+(P.ne===2?.03:0),end=t+Math.max(oLen,nLen)+.06;
    const sum=c.createGain();const mixO=TUNE.mixRev?1-P.mix/100:P.mix/100,mixN=1-mixO;
    /* oscillator (+ sub) */
    if(mixO>.0005){const f=Math.max(5,Math.min(20000,P.freq*Math.pow(2,tune/12)));const o=c.createOscillator();if(TUNE.cosStart&&(P.wave|0)===0)o.setPeriodicWave(cosWave(c));else o.type=WAVES[P.wave|0]||'sine';o.frequency.setValueAtTime(f,t);
      const og=c.createGain(),pk=Math.max(1e-6,mixO*vs(P.ov));og.gain.setValueAtTime(0,t);
      if(atk>.0005){if(TUNE.expAtk){og.gain.setValueAtTime(pk*.001,t);og.gain.exponentialRampToValueAtTime(Math.max(1e-5,pk),t+atk)}else og.gain.linearRampToValueAtTime(pk,t+atk)}else og.gain.setValueAtTime(pk,t);
      og.gain.setTargetAtTime(0,t+Math.max(atk,.0004),dcy/TUNE.dcyK);
      const oscs=[o];o.connect(og);
      if(P.sub>.001){const s=c.createOscillator();s.type='sine';s.frequency.setValueAtTime(f/2,t);const sg=c.createGain();sg.gain.value=P.sub*1.2;s.connect(sg).connect(og);oscs.push(s)}
      /* (v528) motion's sweep (dunk.hpp the same): added to the decay pitch envelope; a sound without one gets its own (the sweep's time);
         a sound whose pitch moves by sine or noise keeps that and no sweep */
      const amt0=P.amt*vs(P.mv)*100,swc=+tp.sw||0,swOwn=Math.abs(swc)>.5&&!(Math.abs(amt0)>.5&&P.mod!==0),amt=amt0+(swOwn?swc:0);
      if(swOwn&&!(Math.abs(amt0)>.5)){oscs.forEach(x=>{x.detune.setValueAtTime(amt,t);x.detune.setTargetAtTime(0,t,Math.max(.002,+tp.swT||.05))})}
      else if(Math.abs(amt)>.5){
        if(P.mod===0){const r=Math.max(.0005,P.rate/1000*dsc)/TUNE.modK;oscs.forEach(x=>{x.detune.setValueAtTime(amt,t);if(TUNE.modLin)x.detune.linearRampToValueAtTime(0,t+Math.max(.0005,P.rate/1000*dsc));else x.detune.setTargetAtTime(0,t,r)})}
        else{let src;if(P.mod===1){src=c.createOscillator();src.type='sine';src.frequency.value=Math.max(.01,P.rate);src.start(t);SRC.push(src)}
          else{const n=nz(c,t,end),lp=c.createBiquadFilter();lp.type='lowpass';lp.frequency.value=Math.max(1,Math.min(20000,P.rate));lp.Q.value=.5;n.connect(lp);src=lp}
          const mg=c.createGain();mg.gain.value=P.mod===2?amt*Math.min(6,Math.sqrt(c.sampleRate/2/Math.max(1,P.rate))*.6):amt;src.connect(mg);oscs.forEach(x=>mg.connect(x.detune))}}
      oscs.forEach(x=>{x.start(t);SRC.push(x)});og.connect(sum)}
    /* noise */
    if(mixN>.0005){const ng=c.createGain(),pk=Math.max(1e-6,mixN*vs(P.nv));const g=ng.gain;g.setValueAtTime(0,t);
      if(P.ne===2){/* clap: bursts for the attack time (Microtonic: the attack sets the number of triggers and the time between them), then the tail */
        const span=natk>.002?natk:.03,nb=Math.max(2,Math.min(8,Math.round(span/.01))),sp=span/nb;
        for(let k=0;k<nb;k++){const a=t+k*sp;g.setValueAtTime(0,a);g.linearRampToValueAtTime(pk,a+.0006);g.setTargetAtTime(pk*.08,a+.0006,sp/3)}
        const a=t+nb*sp;g.setValueAtTime(0,a);g.linearRampToValueAtTime(pk,a+.0006);g.setTargetAtTime(0,a+.0006,ndcy/6.9)}
      else{if(natk>.0005&&P.ne===0&&TUNE.expAtk){g.setValueAtTime(pk*.001,t);g.exponentialRampToValueAtTime(Math.max(1e-5,pk),t+natk)}else if(natk>.0005)g.linearRampToValueAtTime(pk,t+natk);else g.setValueAtTime(pk,t);if(P.ne===1)g.linearRampToValueAtTime(0,t+natk+ndcy);else g.setTargetAtTime(0,t+Math.max(natk,.0004),ndcy/TUNE.ndcyK)}
      const mk=()=>{const n=nz(c,t,end),f=c.createBiquadFilter();f.type=FT[P.nf|0]||'lowpass';f.frequency.value=Math.max(20,Math.min(c.sampleRate*.45,P.nfreq*tsc*Math.pow(2,tune/24)));f.Q.value=P.nf===1?Math.min(300,Math.max(.1,P.q)):Math.max(-20,Math.min(40,20*Math.log10(Math.max(.1,P.q))));/* Web Audio: LP/HP Q is in dB */n.connect(f);if(P.nf!==1)return f;
        /* band pass as a state-variable filter: its peak rises with Q, so a narrow band still sounds (low BP noise kicks) */
        const q=Math.max(.1,P.q),bg=c.createGain();bg.gain.value=q<=30?q:30*Math.sqrt(q/30);f.connect(bg);return bg};
      if(P.st){const m=c.createChannelMerger(2);mk().connect(m,0,0);mk().connect(m,0,1);m.connect(ng)}else mk().connect(ng);
      ng.connect(sum)}
    /* drive → EQ → fat shelf → crush → level → pan */
    let node=sum;const fat=+d.fat||0,drv=P.dist/100*13+fat*4;
    if(drv>.05){const w=c.createWaveShaper();w.curve=tanhCurve(1+drv);w.oversample='none';/* Microtonic: the only part not made alias-free */node.connect(w);node=w}
    if(Math.abs(P.eqg)>.05){const e=c.createBiquadFilter();e.type='peaking';e.frequency.value=Math.max(20,Math.min(c.sampleRate*.45,P.eqf));e.Q.value=P.eqg<0?TUNE.eqQn:TUNE.eqQ;e.gain.value=P.eqg;node.connect(e);node=e}
    /* as in Microtonic: a strong EQ boost turns the channel down so the volume stays about the same */
    const eqComp=P.eqg>TUNE.eqFree?Math.pow(10,-(P.eqg-TUNE.eqFree)*TUNE.eqK/20):1;
    if(fat>.01){const e=c.createBiquadFilter();e.type='lowshelf';e.frequency.value=95;e.gain.value=fat*5;node.connect(e);node=e}
    if(P.crush>.01){const w=c.createWaveShaper();w.curve=stepCurve(P.crush);node.connect(w);node=w}
    const vg=c.createGain();vg.gain.value=CAL*Math.pow(10,(+d.trim||0)/20)*eqComp*Math.pow(10,P.lvl/20)*(sens?1:.5+.5*vel);/* a patch without velocity settings still hears the accent */node.connect(vg);
    if(Math.abs(P.pan)>.5){const pn=c.createStereoPanner();pn.pan.value=Math.max(-1,Math.min(1,P.pan/100));vg.connect(pn).connect(out)}else vg.connect(out);
    /* when the sources stop: a short voice at its end; a long one (a tail of seconds) as soon as the channel's next hit or its choke
       cuts it, else at its end (the housekeeping below) */
    const v={vg,srcs:SRC,end,stopped:false};SRC=null;if(RENDER||end-t<.6)stopV(v,end);last[ch]=v;if(!RENDER)LIVE.add(v);
    if(ch===0&&!RENDER&&typeof pump==='function')pump(t)}
  const LIVE=new Set();
  function stopV(v,at){if(v.stopped)return;v.stopped=true;const a=Math.min(v.end,at);for(const s of v.srcs)try{s.stop(a)}catch(e){globalThis.__el&&globalThis.__el(e)}}
  setInterval(()=>{if(!ctx)return;const now=ctx.currentTime;for(const v of LIVE){if(!v.stopped&&v.end<=now+1)stopV(v,v.end);if(v.stopped&&v.end<now-1)LIVE.delete(v)}},250);
  let RENDER=false;
  /* offline render for tests: one channel of the current kit (or a list of [channel, time, velocity]) → [L,R] */
  window.__dunkRender=async(ch,dur,sr,vel,tp)=>{sr=sr||48000;const oc=new OfflineAudioContext(2,Math.ceil(dur*sr),sr),real=ctx,rn=A.noise,keep=last.slice();
    const nb=oc.createBuffer(1,sr*1.5,sr),nd=nb.getChannelData(0);for(let i=0;i<nd.length;i++)nd[i]=Math.random()*2-1;
    try{ctx=oc;A.noise=nb;RENDER=true;last.fill(null);if(Array.isArray(ch)){for(const [c,t,v] of ch)voice(c,t,v,tp||null,oc.destination)}else if(typeof ch==='string'){const id=ch,P=S.params[id],v=vel==null?.9:vel;if(id==='hat'||id==='ohat')VOICE.hat(.01,v,P,oc.destination,id==='ohat');else VOICE[id](.01,v,P,oc.destination,null,57,.2)}else voice(ch,.01,vel==null?.9:vel,tp||null,oc.destination)}finally{ctx=real;A.noise=rn;RENDER=false;keep.forEach((v,i)=>last[i]=v)}
    const b=await oc.startRendering();return [b.getChannelData(0),b.getChannelData(1)]};

  /* ---------------- Microtonic files ---------------- */
  /* Microtonic's text: "Key: value" with { } blocks (version 3), "Key = value" in older files */
  function parseTree(txt){const root={},stack=[root];
    for(const raw of String(txt).split(/\r?\n/)){const line=raw.trim();if(!line)continue;if(line==='}'){if(stack.length>1)stack.pop();continue}
      const i=line.search(/[:=]/);if(i<=0)continue;const k=line.slice(0,i).trim(),v=line.slice(i+1).trim();const cur=stack[stack.length-1];
      if(v==='{'){const o={};cur[k]=o;stack.push(o)}else cur[k]=v.length>1&&v[0]==='"'&&v[v.length-1]==='"'?v.slice(1,-1):v.replace(/[,;]$/,'').trim()}
    return root}
  const num=(v,def)=>{if(v==null)return def;if(/^\s*\+?inf/i.test(String(v)))return 1e9;if(/^\s*-inf/i.test(String(v)))return -1e9;const m=/^\s*([+-]?[\d.]+(?:e[+-]?\d+)?)\s*([a-z%]*)/i.exec(String(v));if(!m)return def;let x=parseFloat(m[1]);const u=m[2].toLowerCase();
    if(u==='khz')x*=1000;else if(u==='s')x*=1000;return isFinite(x)?x:def};
  const unit=v=>{const m=/[\d.]\s*([a-z]+)/i.exec(String(v||''));return m?m[1].toLowerCase():''};
  const pick=(v,list,def)=>{const s=String(v||'').toLowerCase();const i=list.findIndex(x=>s.startsWith(x));return i>=0?i:def};
  function toPatch(o){const mix=String(o.Mix||'').split('/');const mo=mix.length===2?num(mix[0],50):num(o.Mix,50);
    const mod=pick(o.ModMode,['decay','sine','noise'],0);let rate=num(o.ModRate,50);const u=unit(o.ModRate);
    if(mod===0&&u==='hz')rate=1000/Math.max(.01,rate);if(mod>0&&(u==='ms'||u==='s'))rate=1000/Math.max(.01,rate);
    const pan=num(o.Pan,0);
    return fix({name:o.Name||o.name||'patch',wave:pick(o.OscWave,['sin','tri','saw'],0),freq:num(o.OscFreq,60),atk:num(o.OscAtk,0),dcy:num(o.OscDcy,300),mod,rate,amt:num(o.ModAmt,0),
      nf:pick(o.NFilMod,['lp','bp','hp'],0),nfreq:num(o.NFilFrq,2000),q:num(o.NFilQ,.7071),st:/on|true|1/i.test(String(o.NStereo||''))?1:0,ne:pick(o.NEnvMod,['exp','lin','mod'],0),
      natk:num(o.NEnvAtk,0),ndcy:num(o.NEnvDcy,50),mix:mo,dist:num(o.DistAmt,0),eqf:num(o.EQFreq,1000),eqg:num(o.EQGain,0),lvl:num(o.Level,0),pan,
      ov:num(o.OscVel,0),nv:num(o.NVel,0),mv:num(o.ModVel,0),ck:/^\s*on/i.test(String(o.Choke||''))?1:0})}
  const isPatch=o=>o&&typeof o==='object'&&('OscFreq' in o||'OscWave' in o||'NFilFrq' in o);
  function stepsOf(v){if(v==null)return null;if(typeof v==='object')return Object.keys(v).sort((a,b)=>a-b).map(k=>/^(1|on|true|#|x)$/i.test(String(v[k]).trim()));
    const s=String(v).trim();if(/^0x[0-9a-f]+$/i.test(s)){const n=parseInt(s,16);return Array.from({length:16},(_,i)=>!!(n&(1<<i)))}
    const c=s.replace(/[\s"]/g,'');if(!c)return null;return [...c].map(ch=>/[#xX*1oO]/.test(ch))}
  function readFile(txt){const T=parseTree(txt);const top=Object.values(T).find(v=>v&&typeof v==='object')||T;
    if(isPatch(top))return {patch:toPatch(top)};
    const dp=top.DrumPatches||top.Patches;if(!dp||typeof dp!=='object')return null;
    const p=[];for(let i=1;i<=8;i++){const o=dp[String(i)]||dp[String(i-1)]||Object.values(dp)[i-1];p.push(isPatch(o)?toPatch(o):fix({}))}
    const mu=String(top.Mutes||'').replace(/[{}]/g,'').split(',').map(x=>/^\s*on/i.test(x));/* muted channels stay silent, as in Microtonic */
    const pats=[];const PT=top.Patterns;if(PT&&typeof PT==='object')for(const key of Object.keys(PT)){const P=PT[key];if(!P||typeof P!=='object')continue;
      const len=Math.max(1,Math.min(16,Math.round(num(P.Length,16))));const rows=[],fills=[];
      for(let i=1;i<=8;i++){const r=P[String(i)]||{};const tg=stepsOf(r.Triggers)||[],ac=stepsOf(r.Accents)||[],fl=stepsOf(r.Fills)||[];rows.push(Array.from({length:16},(_,s)=>!mu[i-1]&&s<len&&tg[s]?(ac[s]?2:1):0));
        fills.push(Array.from({length:16},(_,s)=>!mu[i-1]&&s<len&&fl[s]&&tg[s]?1:0))}/* a fill is a roll on a step that has a trigger */
      if(rows.some(r=>r.some(x=>x)))pats.push({key,len,rows,fills,swing:num(P.Swing,0)})}
    const sr=String(top.StepRate||'1/16').replace(/\s/g,'');const m=/^1\/(\d+)(T?)$/i.exec(sr);let k16=1;if(m){k16=16/(+m[1]);if(m[2])k16*=2/3}
    return {p,pats,fillRate:Math.max(1,Math.min(8,num(top.FillRate,2))),tempo:num(top.Tempo,0),swing:num(top.Swing,0),k16,stepRate:sr,name:typeof top.Name==='string'?top.Name:''}}

  /* ---------------- applying ---------------- */
  const tIdx=id=>TRACKS.findIndex(t=>t.id===id);
  /* ---------------- (v338) Orbit: the rings, the bus, the sequencer ---------------- */
  const OSOLO=51,CHN=['kick','snare','clap','hat','open hat','perc','toms','rim']   /* 'toms': the page's Swedish word list reads 'tom' as empty */;
  const ost=()=>{let o=S.orb;if(!o||typeof o!=='object'||!Array.isArray(o.r)||o.r.length!==8)o=S.orb={r:MAP.map(()=>({s:Array(16).fill(0),l:16,rot:0})),lc:20,lv:1,mu:0,v:'c',sty:0,fe:0};
    for(let c=0;c<8;c++){let R=o.r[c];if(!R||typeof R!=='object')R=o.r[c]={};if(!Array.isArray(R.s))R.s=[];for(let k=0;k<16;k++)R.s[k]=Math.max(0,Math.min(2,R.s[k]|0));R.s.length=16;
      R.l=Math.max(1,Math.min(16,(R.l|0)||16));R.rot=R.rot|0}
    if(!Array.isArray(o.ch))o.ch=[];for(let c=0;c<8;c++){const C=o.ch[c]&&typeof o.ch[c]==='object'?o.ch[c]:(o.ch[c]={});C.v=Math.max(0,Math.min(2,C.v==null||!isFinite(+C.v)?1:+C.v));C.p=Math.max(-1,Math.min(1,+C.p||0));C.m=C.m?1:0}o.ch.length=8;   /* (v468) each sound's own channel */
    o.lc=Math.max(20,Math.min(2000,+o.lc||20));o.lv=Math.max(0,Math.min(1.5,o.lv==null||!isFinite(+o.lv)?1:+o.lv));o.mu=o.mu?1:0;o.v=o.v==='e'?'e':'c';o.sty=Math.max(0,o.sty|0);return o};
  /* (v468) every Orbit sound has its own mixer channel: S.orb.ch[c] = {v: level 0–2 (1 = 0 dB), p: pan, m: mute}, solo S.solos[60 + c].
     A sound's solo keeps Orbit open and silences the tracks, the loops and the other sounds (as a loop channel's solo, 256zd). */
  const OCS=60,orbSoloAny=()=>{for(let c=0;c<8;c++)if(typeof soloOn==='function'&&soloOn(OCS+c))return true;return false};
  const chOn=c=>{const o=S.orb,C=o&&Array.isArray(o.ch)&&o.ch[c];return !(C&&C.m)&&(!orbSoloAny()||soloOn(OCS+c))};
  const orbClosed=()=>{const o=S.orb;return !!(o&&o.mu)||(typeof anySolo==='function'&&anySolo()&&!soloOn(OSOLO)&&!orbSoloAny())};
  const orbKey=()=>{const o=S.orb;if(!o)return '';return o.lc+'/'+o.lv+'/'+JSON.stringify(o.ch||null)+'/'+[0,1,2,3,4,5,6,7].map(c=>chOn(c)?1:0).join('')};
  let OB=null;
  function orbBus(){if(!ctx||!A||!A.buses||!A.buses.or)return null;if(OB&&OB.ctx===ctx)return OB;
    const inp=ctx.createGain(),hp=ctx.createBiquadFilter(),lv=ctx.createGain(),mu=ctx.createGain(),rk=ctx.createGain(),post=ctx.createGain();hp.type='highpass';hp.Q.value=-3.0103;   /* Q in dB: Butterworth */
    /* (v468) mute → rk … post: Orbit's bus rack ('b:or', 213) sits between them; each sound: in … post ('o:c' rack) → level → pan → gate → inp */
    inp.connect(hp);hp.connect(lv);lv.connect(mu);mu.connect(rk);rk.connect(post);post.connect(A.buses.or.in);
    const ch=MAP.map(()=>{const x={in:ctx.createGain(),post:ctx.createGain(),vol:ctx.createGain(),pan:ctx.createStereoPanner(),gate:ctx.createGain(),an:ctx.createAnalyser()};x.an.fftSize=512;
      x.in.connect(x.post);x.post.connect(x.vol);x.vol.connect(x.pan);x.pan.connect(x.gate);x.gate.connect(inp);x.gate.connect(x.an);return x});
    ch.forEach((x,c)=>x.an.__tap='o'+c);   /* in the app the engine's channel meters stand in (234c) */
    OB={ctx,inp,hp,lv,mu,rk,post,ch,closed:null,key:''};orbApply(true);
    try{const r=window.__rk;if(r&&r.rebuild)['b:or',...MAP.map((_,c)=>'o:'+c)].forEach(t=>r.rebuild(t))}catch(e){globalThis.__el&&globalThis.__el(e)}
    return OB}
  function orbApply(now){if(!OB||OB.ctx!==ctx)return;const o=ost(),t=ctx.currentTime,f=o.lc<=20.5?1:o.lc,cl=orbClosed();OB.closed=cl;OB.key=orbKey();
    OB.ch.forEach((x,c)=>{const C=o.ch[c],g=chOn(c)?1:0;if(now){x.vol.gain.value=C.v;x.pan.pan.value=C.p;x.gate.gain.value=g}
      else{x.vol.gain.setTargetAtTime(C.v,t,.015);x.pan.pan.setTargetAtTime(C.p,t,.015);x.gate.gain.setTargetAtTime(g,t,.015)}});
    if(now){OB.hp.frequency.value=f;OB.lv.gain.value=o.lv;OB.mu.gain.value=cl?0:1}
    else{OB.hp.frequency.setTargetAtTime(f,t,.02);OB.lv.gain.setTargetAtTime(o.lv,t,.02);OB.mu.gain.setTargetAtTime(cl?0:1,t,.015)}}
  /* the page's sequencer calls this on every 16th (piece 110): g = the global step, t0 = its time before swing */
  /* (v350) the hits of a global step: the rings, or a fill – in the last beat of every o.fe-th bar (fe 0 = off), or every step while
     the fill button is held (o.fh). A fill: kick on the beat, a snare roll that grows (two hits on the last 16th), toms in the
     middle, clap and open hat on the last; hats, perc and rim keep their rings. The C++ engine does the same (seq3.cpp). */
  const ringV=(o,c,g)=>{const R=o.r[c];if(!R||!Array.isArray(R.s))return 0;const L=Math.max(1,Math.min(16,(R.l|0)||16));return R.s[((g%L)+L)%L]|0};
  function orbFill(o,g){const q=((g%16)+16)%16,bar=(g-q)/16,fe=o.fe|0;return !!o.fh||(fe>0&&(bar+1)%fe===0&&q>=12)}
  function orbHits(o,g){const out=[];if(!orbFill(o,g)){for(let c=0;c<8;c++){const v=ringV(o,c,g);if(v)out.push([c,v===2?1:.72,0])}return out}
    const p=((g%4)+4)%4,u=p/3;[3,5,7].forEach(c=>{const v=ringV(o,c,g);if(v)out.push([c,v===2?1:.72,0])});
    if(p===0)out.push([0,1,0]);out.push([1,.45+.5*u,0]);if(p===3)out.push([1,1,.5]);if(p===1||p===2)out.push([6,.7+.2*u,0]);if(p===3){out.push([2,1,0]);out.push([4,.8,0])}return out}
  /* (v467) what plays when, as the pattern's pads: every hit's time is kept here (orbStep) and the frame loop lights the pad
     (.lit, as the Pads module) and the ring of each sound while it sounds. Only the view: nothing saved, the sound is unchanged. */
  const OLIT=[],LITN=new Array(8).fill(false);
  function orbLit(){const ct=ctx?ctx.currentTime:0,run=typeof playing!=='undefined'&&playing,on=new Array(8).fill(false);
    if(!run)OLIT.length=0;for(let i=OLIT.length-1;i>=0;i--){const [c,t]=OLIT[i];if(ct-t>.2){OLIT.splice(i,1);continue}if(ct>=t&&ct-t<.12)on[c]=true}
    const pads=body?body.querySelectorAll('.dk-pad'):[];for(let c=0;c<8;c++){if(on[c]!==LITN[c]&&pads[c])pads[c].classList.toggle('lit',on[c]);LITN[c]=on[c]}return on}
  let FHELD=false;   /* the fill button really held (a saved o.fh from a project saved mid-press never sticks) */
  window.orbStep=(g,t0,sd)=>{const o=S.orb;if(!o||!Array.isArray(o.r)||RENDER)return;if(o.fh&&!FHELD){o.fh=0;save()}const t=t0+((g%2)?S.master.swing*sd*.66:0),nat=!!(globalThis.__natOn&&globalThis.__natOn());
    if(!orbClosed())orbHits(o,g).forEach(([c,v,f])=>OLIT.push([c,t+f*sd]));if(OLIT.length>256)OLIT.splice(0,OLIT.length-256);   /* (v467) the pads and rings light when their sound plays (web and native) */
    if(nat)return;   /* native audio: the engine plays the rings (and the fills) itself */
    const hs=orbHits(o,g);if(!hs.length)return;const b=orbBus();if(!b)return;hs.forEach(([c,v,f])=>{/* (v528) each sound's motion (256zzf), as seq3.cpp orbHit */const m=window.MOTION?MOTION.hit('o'+c):null;
      voice(c,Math.max(ctx.currentTime,t+f*sd+(m?m.dl:0)),v*(m?m.lv:1),m?{tune:m.st,decay:Math.max(0,Math.min(1,.45+m.dc)),tone:Math.max(0,Math.min(1,.5+m.tn)),sw:m.sw,swT:m.tau}:null,b.ch[c].in)});
    if(orbFill(o,g)&&body&&!(g%4)){const fb=body.querySelector('.ob-fh');if(fb){fb.classList.add('hit');setTimeout(()=>fb.classList.remove('hit'),Math.max(60,(t-ctx.currentTime)*1000+sd*4000))}}};
  window.__orbClosed=orbClosed;
  /* (v468) for the mixer's Orbit channels (256zk), the fx racks (213) and the native engine (234c) */
  window.__orbx={OCOL:null,OCS,chOn,orbSoloAny,ost,name:c=>{const n=String(((st().p||[])[c]||{}).name||CHN[c]);return /^tom$/i.test(n.trim())?n.trim()+'s':n},   /* 'tom' alone reads as Swedish 'empty' to the word list */apply:()=>{try{initAudio();orbBus();orbApply()}catch(e){globalThis.__el&&globalThis.__el(e)}},
    io:tg=>{const b=orbBus();if(!b)return null;if(tg==='b:or')return [b.rk,b.post];const c=/^o:[0-7]$/.test(tg)?+tg[2]:-1;return c<0?null:[b.ch[c].in,b.ch[c].post]},
    an:c=>{const b=OB&&OB.ctx===ctx?OB:null;return b?b.ch[c].an:null},onArr:()=>[0,1,2,3,4,5,6,7].map(c=>chOn(c)?1:0),
    active:()=>{const o=S.orb;return !!(o&&Array.isArray(o.r)&&o.r.some(R=>R&&Array.isArray(R.s)&&R.s.slice(0,R.l||16).some(Boolean)))},
    select:c=>{try{selSound(c)}catch(e){globalThis.__el&&globalThis.__el(e)}}};
  /* (v339) the drum map, MIDI channel 10 (C3 = 60): A0 B0 C1 D1 = patterns A–D · F1–C2 = Orbit's eight sounds · C3–B3 = the selected
     Orbit sound played chromatically (C3 its own pitch) · C4 and up = the pattern's drum tracks in order (as their pads, recorded with ● ▶).
     Returns true when the note is the map's. Note offs are taken too (the sounds are one-shots). */
  window.orbMidi=(n,vel,on)=>{const P={33:0,35:1,36:2,38:3};
    if(!(n in P)&&!(n>=41&&n<=48)&&!(n>=60&&n<=71)&&n<72)return false;if(!on)return true;
    if(n in P){const b=document.querySelector('.pat[data-p="'+P[n]+'"]');if(b&&P[n]<(S.pats||[]).length)b.click();return true}
    if(n<72){const c=n<=48?n-41:st().sel,tune=n<=48?0:n-60;orbPlay(c,vel,tune);flash(c);return true}
    const drums=TRACKS.map((t,i)=>i).filter(i=>!TRACKS[i].mel&&(typeof trkOn!=='function'||trkOn(i))),i=drums[n-72];if(i==null)return true;
    if(typeof hitPad==='function')hitPad(i,vel);return true};
  function orbPlay(c,vel,tune,t){try{initAudio();ctx.resume()}catch(e){globalThis.__el&&globalThis.__el(e)}if(!ctx)return;const at=t!=null?Math.max(ctx.currentTime,t):ctx.currentTime+.005;
    if(globalThis.__natDunk&&globalThis.__natDunk(c,-1,vel,tune,Math.max(0,at-ctx.currentTime-.005)))return;   /* native audio: the engine plays it (dl: how far ahead) */
    const b=orbBus();if(b)voice(c,at,vel,tune?{tune}:null,b.ch[c].in)}
  const isOn=()=>MAP.some(id=>String((S.dk||{})[id]||'').startsWith('dk:'));
  function setOn(on){const d=st();if(on===isOn())return;d.on=on;
    /* channels 7 and 8 (toms, rim) are drum tracks 7–8: a project with only 6 drum tracks gets them back, or they would stay silent */
    if(on)try{const c=trkCfg();while(c.nd<8){const i=TRK_D[c.nd];trkClear(i);c.nd++;if(ctx&&typeof applyTrack==='function')applyTrack(i)}}catch(e){globalThis.__el&&globalThis.__el(e)}
    MAP.forEach((id,c)=>{if(tIdx(id)<0)return;if(on){if(!String(S.dk[id]||'').startsWith('dk:'))d.prev[id]=S.dk[id]||'';S.dk[id]='dk:'+c}
      else if(String(S.dk[id]||'').startsWith('dk:')){const pv=d.prev[id];if(pv)S.dk[id]=pv;else delete S.dk[id]}});
    if(!on)d.prev={}}
  function loadKit(k){const d=st();d.fill=null;d.trim=0;d.kit=k.name;d.p=k.p.map(fix);if(k.fat!=null)d.fat=k.fat}
  function writeRows(pi,rows){const pat=S.pats[pi];if(!pat)return;MAP.forEach((id,c)=>{const i=tIdx(id);if(i<0||!pat[i])return;const r=rows[c];if(!r)return;
    for(let s=0;s<16;s++){const old=pat[i][s]||{};pat[i][s]={v:r[s]|0,n:old.n}}})}
  const fromGroove=g=>MAP.map(id=>{const s=g[id]||'';return Array.from({length:16},(_,i)=>s[i]==='X'?2:s[i]==='x'?1:0)});
  const done=()=>{try{renderAll()}catch(e){globalThis.__el&&globalThis.__el(e)}try{save()}catch(e){globalThis.__el&&globalThis.__el(e)}build()};

  /* ---------------- the card ---------------- */
  const card=document.querySelector('.card[data-card="dunk"]');const body=card&&card.querySelector('.dkb');
  /* (v338) a pad or a ring tapped: the channel into Orbit's own bus (its low cut, level and mute) */
  const audition=c=>{try{initAudio();ctx.resume()}catch(e){globalThis.__el&&globalThis.__el(e)}if(!ctx)return;
    if(globalThis.__natDunk&&globalThis.__natDunk(c,-1))return;   /* native audio: the engine plays it (the page's audio is suspended) */
    const b=orbBus();if(b)voice(c,ctx.currentTime+.015,.9,null,b.ch[c].in)};
  let sig='';const sigNow=()=>{const d=st();return JSON.stringify([d.kit,d.p,d.fat,d.sel,S.orb||null])};
  let dirty=false;const touch=()=>{if(!dirty){try{pushHist()}catch(e){globalThis.__el&&globalThis.__el(e)}dirty=true}};const settle=()=>{dirty=false;sig=sigNow();try{save()}catch(e){globalThis.__el&&globalThis.__el(e)}};
  const LOG=(a,b)=>({toN:v=>Math.log(Math.max(a,v)/a)/Math.log(b/a),fromN:u=>a*Math.pow(b/a,u)});
  const POW=(b,e)=>({toN:v=>Math.pow(Math.max(0,v)/b,1/e),fromN:u=>b*Math.pow(u,e)});
  const hz=v=>v>=1000?(v/1000).toFixed(v>=10000?1:2)+'k':v>=100?Math.round(v)+'':v.toFixed(1);
  const ms=v=>v>=1000?(v/1000).toFixed(2)+'s':v>=10?Math.round(v)+'ms':v.toFixed(1)+'ms';
  const pc=v=>Math.round(v)+'%';
  const DEFS={
    OSC:[['freq','Pitch',20,12000,hz,LOG(20,12000)],['atk','Attack',0,2000,ms,POW(2000,3)],['dcy','Decay',1,8000,ms,LOG(1,8000)],['sub','Sub',0,1,v=>pc(v*100)],['ov','Vel',0,100,pc]],
    MOD:[['rate','Rate',.1,8000,null,LOG(.1,8000)],['amt','Amount',-96,96,v=>(v>0?'+':'')+v.toFixed(1)+'st'],['mv','Vel',0,100,pc]],
    NOISE:[['nfreq','Filter',20,20000,hz,LOG(20,20000)],['q','Q',.1,30,v=>v.toFixed(2),LOG(.1,30)],['natk','Attack',0,2000,ms,POW(2000,3)],['ndcy','Decay',1,8000,ms,LOG(1,8000)],['nv','Vel',0,100,pc]],
    OUT:[['mix','Osc/noise',0,100,v=>Math.round(v)+'/'+Math.round(100-v)],['dist','Drive',0,100,pc],['eqf','EQ freq',20,20000,hz,LOG(20,20000)],['eqg','EQ gain',-24,24,v=>(v>0?'+':'')+v.toFixed(1)+'dB'],
      ['crush','Crush',0,1,v=>pc(v*100)],['lvl','Level',-40,12,v=>(v>0?'+':'')+v.toFixed(1)+'dB'],['pan','Pan',-100,100,v=>Math.abs(v)<.5?'C':(v<0?'L':'R')+Math.round(Math.abs(v))]]};
  const SEG={wave:WN,mod:MN,nf:FN,ne:EN,st:['MONO','STEREO'],ck:['—','A','B','C','D']};
  let knobs=[];
  function paint(){if(!body)return;const d=st();const rd=card.querySelector('#dkRead');if(rd)rd.textContent=d.kit||'kit';
    body.querySelector('.dk-kit b').textContent=d.kit||'kit';const o=ost();body.dataset.v=o.v;body.querySelectorAll('.ob-view button').forEach(b=>b.classList.toggle('on',b.dataset.v===o.v));
    body.querySelectorAll('.ob-sty button').forEach(b=>b.classList.toggle('on',+b.dataset.s===o.sty));
    body.querySelectorAll('.dk-pad').forEach((b,c)=>{b.classList.toggle('sel',c===d.sel);b.querySelector('b').textContent=d.p[c].name;b.querySelector('i').textContent=OKEY[c]+' · '+CHN[c];const rt=nrOf(c),nr=b.querySelector('.nr');nr.textContent=rt==='av'?'':rt;nr.classList.toggle('on',rt!=='av');b.querySelector('.nrg').classList.toggle('on',rt!=='av')});
    paintOrb();
    const P=d.p[d.sel];body.querySelectorAll('[data-seg]').forEach(g=>{const k=g.dataset.seg;g.querySelectorAll('button').forEach((b,i)=>b.classList.toggle('on',(P[k]|0)===i))});
    knobs.forEach(k=>k.refresh());body.querySelector('.dk-name').value=P.name}
  /* (v341) the sound editor (switches and knobs of the selected sound), rebuilt alone when a sound with another MOD type is
     picked (the rate knob is set up by the type): the pads, the circle and the rest of the card stay as they are */
  let EDK=[];
  function buildEd(){const segs=body.querySelector('.dk-segs'),secs=body.querySelector('.dk-secs');if(!segs||!secs)return;segs.innerHTML='';secs.innerHTML='';
    knobs=knobs.filter(k=>!EDK.includes(k));EDK=[];
    const addSeg=(host,k,lab)=>{const g=document.createElement('span');g.className='dk-seg';g.dataset.seg=k;g.innerHTML=(lab?`<i>${lab}</i>`:'')+SEG[k].map((n,i)=>`<button data-i="${i}">${n}</button>`).join('');
      g.onclick=e=>{const b=e.target.closest('button');if(!b)return;touch();st().p[st().sel][k]=+b.dataset.i;settle();paint();if(k==='mod'){const keep=scrollKeep();buildEd();keep();paint()}else audition(st().sel)};host.appendChild(g)};
    for(const sec of Object.keys(DEFS)){const s=document.createElement('div');s.className='dk-sec';s.innerHTML=`<div class="dk-h">${sec}</div><div class="dk-segrow"></div><div class="dk-kn"></div>`;secs.appendChild(s);
      const sr=s.querySelector('.dk-segrow'),kn=s.querySelector('.dk-kn');
      if(sec==='OSC')addSeg(sr,'wave');if(sec==='MOD')addSeg(sr,'mod');if(sec==='NOISE'){addSeg(sr,'nf');addSeg(sr,'ne');addSeg(sr,'st')}if(sec==='OUT')addSeg(sr,'ck','CHOKE');
      for(const [k,l,mn,mx,f,map] of DEFS[sec]){let o={label:l,min:mn,max:mx,def:P0[k]??0,cls:'sm',get:()=>st().p[st().sel][k],set:v=>{touch();st().p[st().sel][k]=Math.max(mn,Math.min(mx,v))},end:()=>{settle();audition(st().sel)},fmt:f||(v=>String(Math.round(v)))};
        if(k==='rate'){const dec=st().p[st().sel].mod===0;o=Object.assign(o,dec?{label:'Time',min:1,max:2000,fmt:ms}:{min:.1,max:8000},LOG(dec?1:.1,dec?2000:8000));if(!dec)o.fmt=v=>hz(v)+'Hz'}
        else if(map)Object.assign(o,map);
        if(k==='amt'||k==='eqg'||k==='pan')o.bi=true;
        const el=__dknob(kn,o);EDK.push(el);try{mlReg(el,{key:()=>'d.'+st().sel+'.'+k,label:()=>'orbit '+(st().sel+1)+' '+String(o.label).toLowerCase(),min:o.min,max:o.max,paint:()=>el.refresh()})}catch(e){globalThis.__el&&globalThis.__el(e)}}}
    {const s=document.createElement('div');s.className='dk-sec dk-fat';s.innerHTML='<div class="dk-h">KIT</div><div class="dk-kn"></div>';secs.appendChild(s);
      EDK.push(__dknob(s.querySelector('.dk-kn'),{label:'Fat',min:0,max:1,def:.3,cls:'sm',get:()=>+st().fat||0,set:v=>{touch();st().fat=v},end:()=>{settle();audition(0)},fmt:v=>pc(v*100)}));const fk=EDK[EDK.length-1];try{mlReg(fk,{key:'d.fat',label:'dunk fat',min:0,max:1,paint:()=>fk.refresh()})}catch(e){globalThis.__el&&globalThis.__el(e)}}
    knobs.push(...EDK)}
  function build(){if(!body)return;const keepScroll=scrollKeep();const d=st();
    const CTL=[['k','hits','Fewer hits','More hits'],['r','rotate','Rotate back','Rotate forward'],['l','length','Shorter','Longer']];
    body.innerHTML=`<div class="dk-top"><div class="ob-view"><button data-v="c">CIRCLE</button><button data-v="e">EDIT</button></div>
      <button class="dk-arw" data-k="-1" aria-label="Previous kit">‹</button><div class="dk-kit"><small>KIT</small><b data-noi18n></b></div><button class="dk-arw" data-k="1" aria-label="Next kit">›</button>
      <button class="dk-imp">IMPORT</button><input type="file" class="dk-file" hidden></div>
      <div class="ob-circ"><div class="orb-wrap"><div class="orb ob-orb"><canvas></canvas><div class="orb-mid"><div class="orb-big ob-big"></div><small class="ob-sub" data-noi18n></small></div></div>
        <div class="orb-side">${CTL.map(([k,l,a,b])=>`<div class="orb-ctl ob-ctl" data-k="${k}"><span>${l}</span><button data-d="-1" aria-label="${a}">−</button><b></b><button data-d="1" aria-label="${b}">+</button></div>`).join('')}
          <p class="orb-hint">tap a ring to pick its sound · tap a dot: on, accent (ringed), off</p></div>
        <div class="ob-list" data-noi18n></div></div>
      </div>
      <div class="ob-pads"><div class="ob-pg">${MAP.map((_,c)=>`<button class="pad dk-pad" data-c="${c}" style="--tc:${OCOL[c]};grid-row:${2-(c>>2)};grid-column:${(c&3)+1}"><i></i><b data-noi18n></b><span class="nrw"><em class="nr"></em><span class="nrg" title="Note repeat · tap = on/off · drag up/down for the rate">${GRIP}</span></span></button>`).join('')}</div></div>
      <div class="ob-edit">
        <div class="dk-ed"><div class="dk-row"><input class="dk-name" maxlength="24" aria-label="Sound name" spellcheck="false"><span class="dk-segs"></span></div><div class="dk-secs"></div></div>
        <div class="dk-mv"><small>MOVES · press ● and ▶, then turn a knob · it plays back in the pattern</small><div class="dk-mvl"></div></div></div>
      <div class="ob-gen"><div class="ob-gl"><small>GENERATOR · style</small><div class="dk-grl ob-sty">${STYLES.map((g,i)=>`<button data-s="${i}">${g}</button>`).join('')}</div>
        <div class="ob-go"><button data-gen="p">NEW PATTERN</button><button data-gen="s">NEW SOUND</button><button data-gen="a">BOTH</button><button data-gen="x">CLEAR</button></div></div>
        <div class="ob-fl"><small>FILL · hold for a fill now</small><div class="ob-flr"><button class="ob-fh">FILL</button><button class="ob-fe"></button></div></div>
        <div class="dk-kn ob-kn"></div></div>
      <div class="dk-msg" aria-live="polite"></div>`;
    knobs=[];EDK=[];buildEd();
    body.querySelectorAll('.dk-arw').forEach(b=>b.onclick=()=>{const d=st();let i=KITS.findIndex(k=>k.name===d.kit);i=(i+(+b.dataset.k)+KITS.length)%KITS.length;try{pushHist()}catch(e){globalThis.__el&&globalThis.__el(e)}loadKit(KITS[i]);done();audition(0)});
    orbPads();
    body.querySelectorAll('.ob-view button').forEach(b=>b.onclick=()=>{ost().v=b.dataset.v;settle();paint()});
    body.querySelectorAll('.ob-sty button').forEach(b=>b.onclick=()=>{ost().sty=+b.dataset.s;settle();paint()});
    body.querySelectorAll('[data-gen]').forEach(b=>b.onclick=()=>{const k=b.dataset.gen,o=ost();try{pushHist()}catch(e){globalThis.__el&&globalThis.__el(e)}
      if(k==='x'){o.r.forEach(R=>{R.s.fill(0);R.l=16;R.rot=0});done();msg('Rings cleared');return}
      if(k==='p'||k==='a')genPattern(o.sty);if(k==='s'||k==='a')genSound();done();if(k!=='p')audition(0);
      msg(k==='p'?'New '+STYLES[o.sty]+' pattern':k==='s'?'New sound: '+st().kit:'New '+STYLES[o.sty]+' pattern and sound')});
    /* (v350) fill: held = a fill on every step until you let go; the second button = an automatic fill every 2 / 4 / 8 bars or off */
    {const fh=body.querySelector('.ob-fh'),fe=body.querySelector('.ob-fe'),FE=[0,4,8,2],lab=()=>{const n=ost().fe|0;fe.textContent=n?'EVERY '+n+' BARS':'AUTO OFF';fe.classList.toggle('on',n>0)};lab();
      const down=ev=>{ev.preventDefault();initAudio();const o=ost();o.fh=1;FHELD=true;fh.classList.add('on');try{fh.setPointerCapture(ev.pointerId)}catch(_){}save()},up=()=>{FHELD=false;const o=ost();if(!o.fh)return;o.fh=0;fh.classList.remove('on');save()};
      fh.addEventListener('pointerdown',down);fh.addEventListener('pointerup',up);fh.addEventListener('pointercancel',up);fh.addEventListener('lostpointercapture',up);
      fe.onclick=()=>{const o=ost();o.fe=FE[(FE.indexOf(o.fe|0)+1)%FE.length];save();lab();msg(o.fe?'A fill in the last beat of every '+o.fe+' bars':'Automatic fill off')}}
    orbCtl();orbPtr();
    {const ok=body.querySelector('.ob-kn');
      const lc=__dknob(ok,Object.assign({label:'Low cut',min:20,max:2000,def:20,cls:'sm',get:()=>ost().lc,set:v=>{touch();ost().lc=v;orbApply()},end:()=>settle(),fmt:v=>v<=20.5?'OFF':hz(v)+'Hz'},LOG(20,2000)));
      const lv=__dknob(ok,{label:'Level',min:0,max:1.5,def:1,cls:'sm',get:()=>ost().lv,set:v=>{touch();ost().lv=v;orbApply()},end:()=>settle(),fmt:v=>v<.001?'-inf':(v>=1?'+':'')+(20*Math.log10(v)).toFixed(1)+'dB'});
      knobs.push(lc,lv)}
    body.querySelector('.dk-name').onchange=e=>{touch();st().p[st().sel].name=String(e.target.value||'').slice(0,24)||'sound';settle();paint()};
    const fi=body.querySelector('.dk-file');body.querySelector('.dk-imp').onclick=()=>fi.click();
    fi.onchange=async()=>{const f=fi.files&&fi.files[0];fi.value='';if(!f)return;let txt='';try{txt=await f.text()}catch(e){globalThis.__el&&globalThis.__el(e)}importText(txt,f.name)};
    paint();moves();sig=sigNow();keepScroll()}
  /* ---------------- (v338) Orbit: the circle ---------------- */
  const OCOL=['#E9C54A','#FF6B5B','#F2A541','#6BE28C','#5BD1C9','#5B9BFF','#B48CFF','#E87BC4'];window.__orbx.OCOL=OCOL;
  const OKEY=['F1','F#1','G1','G#1','A1','A#1','B1','C2'];   /* (v339) the drum map on MIDI channel 10 (C3 = 60) */
  const GRIP='<svg viewBox="0 0 14 9" fill="currentColor" aria-hidden="true"><circle cx="2" cy="2" r="1.3"/><circle cx="7" cy="2" r="1.3"/><circle cx="12" cy="2" r="1.3"/><circle cx="2" cy="7" r="1.3"/><circle cx="7" cy="7" r="1.3"/><circle cx="12" cy="7" r="1.3"/></svg>';
  /* (v340) note repeat on Orbit's pads, as the Pads module's (piece 221): hold a pad and it plays at the rate, on the grid while
     playing (classic swing on the 16ths since v382, triplets straight); recording + playing writes the hits into its ring. S.orb.nr[c] = the rate. */
  const NRR=[['av',0],['1/4',4],['1/8',2],['1/8T',4/3],['1/16',1],['1/16T',2/3],['1/32',.5],['1/32T',1/3],['1/64',.25]];
  const nrOf=c=>{const o=S.orb,v=o&&o.nr&&o.nr[c];return NRR.some(x=>x[0]===v)?v:'av'};
  const nrSet=(c,v)=>{const o=ost();if(!o.nr||typeof o.nr!=='object')o.nr={};if(v==='av'){if(o.nr[c]&&o.nr[c]!=='av')o.nr['_'+c]=o.nr[c];delete o.nr[c]}else o.nr[c]=v;settle();paint()};
  const ORP={};
  function orbRepStart(c){orbRepStop(c);const st0=(NRR.find(x=>x[0]===nrOf(c))||NRR[0])[1];if(!st0||!ctx)return;let stp=st0;const sd=stepDur(),iv=stp*sd,t0=ctx.currentTime;
    let k,g;if(playing){k=Math.floor((t0-startT)/iv)+1;g=startT+k*iv}else{k=1;g=t0+iv}const R={g,k,timer:0,t0};ORP[c]=R;
    const tri=x=>Math.abs(x*3-Math.round(x*3))<1e-6&&Math.abs(x*2-Math.round(x*2))>1e-6;
    const run=()=>{if(ORP[c]!==R)return;const cur=(NRR.find(x=>x[0]===nrOf(c))||NRR[0])[1];if(!cur){orbRepStop(c);return}
      if(cur!==stp){stp=cur;if(playing){const i3=stp*stepDur(),kk=Math.ceil((R.g-startT)/i3-1e-6);R.g=startT+kk*i3;R.k=kk}}
      /* (v382) classic swing, as the Pads module (piece 221, v381): only the off 16ths move, so 1/8 and 1/4 stay straight */
      const now=ctx.currentTime,sd2=stepDur(),iv2=stp*sd2;
      while(true){const x=(R.g-(playing?startT:R.t0))/sd2,tg=R.g+(tri(stp)?0:swOff(Math.round(x*64)/64)*sd2);if(tg>=now+.1)break;const t=Math.max(tg,now+.003);orbPlay(c,.88,0,t);
        if(recording&&playing){const Rg=ost().r[c],q=((Math.round((R.g-startT)/sd2)%Rg.l)+Rg.l)%Rg.l;if(!Rg.s[q]){Rg.s[q]=1;R.wrote=true;sig=sigNow();paintOrb()}}
        const d=Math.max(0,(t-now)*1000);setTimeout(()=>flash(c),d);R.g+=iv2;R.k++}
      R.timer=setTimeout(run,20)};run()}
  function orbRepStop(c){const R=ORP[c];if(!R)return;clearTimeout(R.timer);delete ORP[c];if(R.wrote){try{settle();paintOrb()}catch(e){globalThis.__el&&globalThis.__el(e)}}}
  function orbPads(){body.querySelectorAll('.ob-pg .pad').forEach(p=>{const c=+p.dataset.c,nr=p.querySelector('.nr'),g=p.querySelector('.nrg');
    p.addEventListener('pointerdown',e=>{if(e.target.closest('.nrw'))return;e.preventDefault();try{p.setPointerCapture(e.pointerId)}catch(_){globalThis.__el&&globalThis.__el(_)}
      selSound(c);
      audition(c);flash(c);if(recording&&playing&&ctx){const Rg=ost().r[c],q=((Math.round((ctx.currentTime-startT)/stepDur())%Rg.l)+Rg.l)%Rg.l;try{pushHist()}catch(_){globalThis.__el&&globalThis.__el(_)}if(!Rg.s[q])Rg.s[q]=1;settle()}
      orbRepStart(c)});
    const up=()=>orbRepStop(c);p.addEventListener('pointerup',up);p.addEventListener('pointercancel',up);p.addEventListener('lostpointercapture',()=>orbRepStop(c));
    nr.addEventListener('pointerdown',e=>{e.stopPropagation();e.preventDefault()});
    nr.addEventListener('click',e=>{e.stopPropagation();try{pushHist()}catch(_){globalThis.__el&&globalThis.__el(_)}const cur=nrOf(c);nrSet(c,cur==='av'?((S.orb.nr&&S.orb.nr['_'+c])||'1/16'):'av');toast(st().p[c].name+' · note repeat '+nrOf(c))});
    let y0=0,k0=0,on=false,moved=false;
    g.addEventListener('pointerdown',e=>{e.stopPropagation();e.preventDefault();on=true;moved=false;y0=e.clientY;k0=NRR.findIndex(x=>x[0]===nrOf(c));try{g.setPointerCapture(e.pointerId)}catch(_){globalThis.__el&&globalThis.__el(_)}try{pushHist()}catch(_){globalThis.__el&&globalThis.__el(_)}g.classList.add('drag')});
    g.addEventListener('pointermove',e=>{if(!on)return;if(Math.abs(y0-e.clientY)>5)moved=true;if(!moved)return;const k=Math.max(0,Math.min(NRR.length-1,k0+Math.round((y0-e.clientY)/14)));if(NRR[k][0]!==nrOf(c))nrSet(c,NRR[k][0])});
    const gu=()=>{if(!on)return;on=false;g.classList.remove('drag');if(!moved){const cur=nrOf(c);nrSet(c,cur==='av'?((S.orb.nr&&S.orb.nr['_'+c])||'1/16'):'av')}toast(st().p[c].name+' · note repeat '+nrOf(c))};
    g.addEventListener('pointerup',gu);g.addEventListener('pointercancel',gu);g.addEventListener('click',e=>e.stopPropagation())})}
  /* the Pads module's look, exactly: every rule written for its pads (.card[data-card="pads"] .pad …) is copied for Orbit's
     (full screen and the phone's big card left out), once the page's styles are in. A change to the Pads module follows. */
  function copyPadLook(){try{const out=[],K='.card[data-card="pads"]';
    const conv=sel=>sel.split(',').map(x=>x.trim()).filter(x=>x.includes(K+' .pad')&&!/fullhost|mhero/.test(x)).map(x=>x.replace(K,'.card.dunk .ob-pads')).join(',');
    const walk=(rules,wrap)=>{for(const ru of rules){if(ru.selectorText){const sl=conv(ru.selectorText);if(sl)out.push(wrap(sl+'{'+ru.style.cssText+'}'))}
      else if(ru.cssRules&&ru.conditionText!=null){const kind=ru.constructor.name==='CSSContainerRule'?'@container':ru.constructor.name==='CSSSupportsRule'?'@supports':'@media';const pre=kind+' '+(ru.containerName?ru.containerName+' ':'')+ru.conditionText;walk(ru.cssRules,t=>wrap(pre+'{'+t+'}'))}}};
    for(const sh of document.styleSheets){let rl;try{rl=sh.cssRules}catch(e){continue}if(rl)walk(rl,t=>t)}
    let el=document.getElementById('orbPadLook');if(!el){el=document.createElement('style');el.id='orbPadLook';document.head.appendChild(el)}el.textContent=out.join('\n')}catch(e){globalThis.__el&&globalThis.__el(e)}}
  setTimeout(copyPadLook,0);window.addEventListener('load',()=>setTimeout(copyPadLook,50));
  /* (v341) a rebuild replaces the card's content; while it is half built the page is shorter and the browser pulls the scroll
     up ("the page jumps to show the module"). Every scrolled box around the card gets its position back afterwards. */
  function scrollKeep(){const L=[];for(let e=card&&card.parentElement;e;e=e.parentElement)if(e.scrollTop)L.push([e,e.scrollTop]);const se=document.scrollingElement,y=se?se.scrollTop:0;
    return ()=>{for(const [e,t] of L)if(e.scrollTop!==t)e.scrollTop=t;if(se&&se.scrollTop!==y)se.scrollTop=y}}
  /* (v341) pick a sound without rebuilding: the knobs, name and switches read the selected sound (paint refreshes them); only
     the MOD rate knob is set up by the mod type, so a change of type rebuilds (keeping the scroll) */
  function selSound(c){const d=st();if(d.sel===c)return;const was=(d.p[d.sel]||{}).mod===0;d.sel=c;sig=sigNow();if(((d.p[c]||{}).mod===0)!==was){const keep=scrollKeep();buildEd();keep()}paint()}
  function flash(c){const p=body&&body.querySelectorAll('.dk-pad')[c];if(!p)return;p.classList.add('hit');clearTimeout(p._h);p._h=setTimeout(()=>p.classList.remove('hit'),90)}
  const ringHits=R=>R.s.slice(0,R.l).filter(Boolean).length;
  /* (v489) a wide card (three or four columns on a big screen) left the circle alone in the middle of an empty row. There the
     row is filled with the eight rings as a list: colour, sound, the pattern as steps, hits / length and rotation – tap a
     row to pick that ring (the − + beside it then work on it). Read-only otherwise: it shows S.orb, nothing new is saved. */
  let listKey='';function paintList(){const el=body&&body.querySelector('.ob-list');if(!el||!card.classList.contains('dk-wide'))return;const o=ost(),d=st();
    const key=JSON.stringify(o.r.map(R=>[R.l,R.rot,R.s.slice(0,R.l).join('')]))+'|'+d.sel+'|'+d.p.map(p=>p.name).join(',');if(key===listKey&&el.firstChild)return;listKey=key;
    el.innerHTML='<div class="ob-lh"><span></span><span>ring</span><span>pattern</span><span>hits</span><span>rot</span></div>'+o.r.map((R,k)=>`<button class="ob-lr${k===d.sel?' on':''}" data-c="${k}" style="--tc:${OCOL[k]}"><i></i><b>${String(d.p[k].name||'').replace(/[<&]/g,'')}</b><span class="ob-ls" style="--n:${R.l}">${R.s.slice(0,R.l).map(v=>`<u class="${v===2?'a':v?'h':''}"></u>`).join('')}</span><em>${ringHits(R)}/${R.l}</em><em>${((R.rot%R.l)+R.l)%R.l}</em></button>`).join('')}
  function paintOrb(){if(!body)return;try{paintList()}catch(e){globalThis.__el&&globalThis.__el(e)}const o=ost(),c=st().sel,R=o.r[c],big=body.querySelector('.ob-big');if(!big)return;
    const v={k:ringHits(R),r:((R.rot%R.l)+R.l)%R.l,l:R.l};body.querySelectorAll('.ob-ctl').forEach(el=>{el.querySelector('b').textContent=v[el.dataset.k]});
    try{setDM(big,v.k+'/'+R.l,26)}catch(e){big.textContent=v.k+'/'+R.l}body.querySelector('.ob-sub').textContent=st().p[c].name.toLowerCase();
}
  function ringStep(key,d){const o=ost(),c=st().sel,R=o.r[c],L=R.l;touch();
    if(key==='k'){const k=Math.max(0,Math.min(L,ringHits(R)+d)),E=euclid(k,L,R.rot);for(let q=0;q<L;q++)R.s[q]=E[q]?(R.s[q]||1):0}
    else if(key==='r'){R.rot=((R.rot+d)%L+L)%L;const seg=R.s.slice(0,L);for(let q=0;q<L;q++)R.s[q]=seg[((q-d)%L+L)%L]}
    else R.l=Math.max(1,Math.min(16,L+d));
    settle();paintOrb()}
  function orbCtl(){body.querySelectorAll('.ob-ctl').forEach(el=>{const key=el.dataset.k,bv=el.querySelector('b');
    el.querySelectorAll('button').forEach(b=>b.onclick=()=>{try{initAudio()}catch(e){globalThis.__el&&globalThis.__el(e)}ringStep(key,+b.dataset.d)});
    let y0=0,acc=0,on=false;bv.addEventListener('pointerdown',e=>{e.preventDefault();on=true;y0=e.clientY;acc=0;bv.setPointerCapture(e.pointerId)});
    bv.addEventListener('pointermove',e=>{if(!on)return;const dd=(y0-e.clientY)/14;while(dd-acc>=1){acc++;ringStep(key,1)}while(dd-acc<=-1){acc--;ringStep(key,-1)}});
    bv.addEventListener('pointerup',()=>on=false);bv.addEventListener('pointercancel',()=>on=false)})}
  function orbGeo(cv){const r=cv.getBoundingClientRect(),W=r.width,c=W/2,R0=c*.3,R1=c*.94,gap=(R1-R0)/7;return {r,W,c,R0,R1,gap,ringR:k=>R1-k*gap}}
  function orbPtr(){const el=body.querySelector('.ob-orb'),cv=el&&el.querySelector('canvas');if(!el)return;
    el.addEventListener('pointerdown',e=>{try{initAudio()}catch(er){globalThis.__el&&globalThis.__el(er)}const g=orbGeo(cv),x=e.clientX-g.r.left-g.c,y=e.clientY-g.r.top-g.c,dist=Math.hypot(x,y);
      let best=-1,bd=1e9;for(let k=0;k<8;k++){const dd=Math.abs(dist-g.ringR(k));if(dd<bd){bd=dd;best=k}}if(best<0||bd>g.gap*.7)return;
      const o=ost(),R=o.r[best],L=R.l,ang=(Math.atan2(y,x)+Math.PI/2+Math.PI*2)%(Math.PI*2),q=Math.round(ang/(Math.PI*2)*L)%L,
        ax=Math.cos(q/L*Math.PI*2-Math.PI/2)*g.ringR(best),ay=Math.sin(q/L*Math.PI*2-Math.PI/2)*g.ringR(best);
      selSound(best);
      if(Math.hypot(x-ax,y-ay)<Math.max(9,g.gap*.55)){touch();R.s[q]=(R.s[q]+1)%3;settle();if(R.s[q])audition(best)}else audition(best);paint()})}   /* (v339) a dot: off → hit → accent → off */
  function drawOrb(){const cv=body&&body.querySelector('.ob-orb canvas');if(!cv||!cv.offsetParent||card.classList.contains('min'))return;
    const dpr=Math.min(2,window.devicePixelRatio||1),r=cv.getBoundingClientRect(),w=Math.round(r.width*dpr);if(w<10)return;if(cv.width!==w||cv.height!==w){cv.width=w;cv.height=w}
    const lit=LITN,c=cv.getContext('2d');c.setTransform(dpr,0,0,dpr,0,0);const W=r.width,cx=W/2,g=orbGeo(cv),o=ost(),sel=st().sel,run=typeof playing!=='undefined'&&playing,G=run&&typeof curG==='number'?curG:-1;
    c.clearRect(0,0,W,W);const SI=typeof visMode==='function'&&visMode()==='simple';   /* (v487) the visual setting (178): 'simple' = thin lines and flat dots like the Starter, no glow */
    if(G>=0){const a=((G%16)/16)*Math.PI*2-Math.PI/2,gr=c.createLinearGradient(cx,cx,cx+Math.cos(a)*g.R1,cx+Math.sin(a)*g.R1);gr.addColorStop(0,'rgba(233,197,74,0)');gr.addColorStop(1,'rgba(233,197,74,.5)');
      c.strokeStyle=gr;c.lineWidth=1.5;c.beginPath();c.moveTo(cx+Math.cos(a)*g.R0*.7,cx+Math.sin(a)*g.R0*.7);c.lineTo(cx+Math.cos(a)*(g.R1+6),cx+Math.sin(a)*(g.R1+6));c.stroke()}
    for(let k=0;k<8;k++){const R=o.r[k],Rr=g.ringR(k),L=R.l,col=OCOL[k],isSel=k===sel,pos=G>=0?G%L:-1,dot=SI?Math.min(g.gap*.3,4.2):Math.min(g.gap*.36,5.5);
      c.beginPath();c.arc(cx,cx,Rr,0,Math.PI*2);/* (v488) simple: the rings never light up (the Starter's do not either) */if(lit[k]&&!SI){c.strokeStyle=col;c.lineWidth=2;c.shadowColor=col;c.shadowBlur=10}else{c.strokeStyle=isSel?'rgba(233,197,74,.35)':'rgba(232,230,220,.06)';c.lineWidth=1}c.stroke();c.shadowBlur=0;c.globalAlpha=1;
      for(let q=0;q<L;q++){const a=q/L*Math.PI*2-Math.PI/2,x=cx+Math.cos(a)*Rr,y=cx+Math.sin(a)*Rr,v=R.s[q],cur=q===pos;
        c.beginPath();c.arc(x,y,v?dot*(cur?(SI?1.15:1.35):v===2?1.12:1):Math.max(1.2,dot*.4),0,Math.PI*2);
        if(v){c.fillStyle=cur?'#fff':col;c.shadowColor=col;c.shadowBlur=SI?0:cur?14:isSel?6:3;c.globalAlpha=cur?1:isSel?1:.82}else{c.fillStyle=cur&&!SI?'rgba(232,230,220,.6)':'rgba(232,230,220,.16)';c.shadowBlur=0;c.globalAlpha=1}
        c.fill();c.shadowBlur=0;c.globalAlpha=1;
        if(v===2){c.beginPath();c.arc(x,y,dot*(cur?(SI?1.15:1.35):1.12)+(SI?2:2.6),0,Math.PI*2);c.strokeStyle=cur?'#fff':col;c.lineWidth=SI?1:1.2;c.globalAlpha=isSel||cur?1:.8;c.stroke();c.globalAlpha=1}}}}   /* (v339) a ring around an accent */
  try{if(window.ResizeObserver)new ResizeObserver(()=>{const w=card.getBoundingClientRect().width,on=w>=980&&!card.closest('.fullhost')&&!document.body.classList.contains('mob');if(on!==card.classList.contains('dk-wide')){card.classList.toggle('dk-wide',on);listKey='';try{paintList()}catch(e){globalThis.__el&&globalThis.__el(e)}}}).observe(card);
    card.addEventListener('click',e=>{const r=e.target.closest('.ob-lr');if(r){try{initAudio()}catch(er){globalThis.__el&&globalThis.__el(er)}selSound(+r.dataset.c);audition(+r.dataset.c)}})}catch(e){globalThis.__el&&globalThis.__el(e)}
  /* every frame: the circle, and the bus follows mute / solo set anywhere (the mixer, the card's M / S) */
  (function loop(){try{orbLit();drawOrb();if(OB&&OB.ctx===ctx&&(OB.closed!==orbClosed()||(S.orb&&OB.key!==orbKey())))orbApply()   /* also undo, a loaded project */}catch(e){globalThis.__el&&globalThis.__el(e)}requestAnimationFrame(loop)})();
  /* ---------------- (v338) Orbit: the generator ---------------- */
  const STYLES=[...GROOVES.map(g=>g[0]),'Euclid'];
  const rr=()=>Math.random(),pk=a=>a[Math.floor(rr()*a.length)%a.length],clp=(v,a,b)=>Math.max(a,Math.min(b,v));
  function putE(R,k,L,rot){R.s.fill(0);R.l=L;R.rot=rot;euclid(k,L,rot).forEach((v,q)=>R.s[q]=v)}
  /* (v348) a new idea gives Orbit a new pattern too, in the idea's style – when Orbit is in use (an empty Orbit stays empty,
     so it never adds drums nobody asked for). Its sounds are the kit, which the idea already changes. */
  const IDEA_GR={house:0,techno:0,disco:0,minimal:1,brk:2,breaks:2,electro:3,synthwave:3,psy:4,trap:5,drill:5,ostgrime:5,hiphop:6,lofi:6,garage:7,afro:7,dub:8};
  window.orbIdea=()=>{const o=ost();if(!o.r.some(R=>R.s.some(x=>x)))return false;const st=S.dice&&S.dice.style,g=st!=null&&IDEA_GR[st]!=null?IDEA_GR[st]:o.sty;
    o.sty=g;genPattern(g);done();return true};
  /* (v447) the generator breeds, the way Sonic Charge's Patternarium does (every pattern there is the cross of two others,
     then mutated): Victory found that new patterns and sounds were too alike, because each one was one of our grooves or kits
     with a few small changes.
     - pattern: every ring is bred from two parent rows – one from the chosen style's groove, one from any groove and a channel of
       a related role (hats ↔ perc ↔ rim, snare ↔ clap, tom ↔ perc) – crossed beat by beat, then mutated (steps flip, moves a step,
       accents, now and then an odd ring length so it phases against the bar). The kick keeps the downbeat most of the time and the
       backbeat stays where the style has one, so it still grooves. Euclid stays its own style (bred lengths and rotations).
     - sound: every channel is bred from the same channel of two of our kits, by groups (oscillator, its pitch envelope, noise,
       mix) so a patch stays a whole sound, then mutated much more widely (pitch, lengths, filter and envelope types, waves); the
       last three channels (perc, tom, rim) can borrow a whole voice from another role. The kit gets a made-up name.
     Connections: only the data the generator writes changes – S.orb.r (rings) and S.dunk.p/kit/fat – with the same fields and the
     ranges fix() keeps, so the native C++ engine (it reads the same params), saved projects, undo (the buttons push history first),
     the idea button (orbIdea calls genPattern), fill and the iPad / Mac layouts are untouched. Levels stay near the parents'
     and come down when the bred drive goes up, so no channel jumps out. */
  const ROLE=[[0],[1,2],[2,1],[3,5,7,4],[4,3],[5,7,6,3],[6,5],[7,5,3]];
  const rowOf=(g,c)=>{const t=GROOVES[g][1][MAP[c]];if(!t)return null;const r=new Array(16).fill(0);for(let q=0;q<16;q++)r[q]=t[q]==='X'?2:t[q]==='x'?1:0;return r};
  const DENS=[.45,.3,.3,.85,.4,.5,.4,.4];   /* the most a ring is allowed to fill, by role */
  function genPattern(si){const o=ost();
    if(si<GROOVES.length){const wild=.04+rr()*.08;
      MAP.forEach((id,c)=>{const R=o.r[c];let A=rowOf(si,c);let B=null;for(let t=0;t<6&&!B;t++)B=rowOf(Math.floor(rr()*GROOVES.length),pk(ROLE[c]));
        if(!B)B=new Array(16).fill(0);if(!A)A=c>4&&rr()<.4?new Array(16).fill(0):B;
        const pa=c===0||c===1||c===2?.7:.5,row=new Array(16).fill(0);
        for(let beat=0;beat<4;beat++){const P=rr()<pa?A:B;for(let q=beat*4;q<beat*4+4;q++)row[q]=P[q]}   /* crossover, beat by beat */
        const back=(c===1||c===2)&&(A[4]||A[12]);
        for(let q=0;q<16;q++){if(c===0&&q%4===0&&A[q])continue;if(back&&(q===4||q===12))continue;
          if(rr()<wild*(c===3?1.4:1))row[q]=row[q]?0:(rr()<.15?2:1)}   /* mutation: flip */
        if(rr()<.25){const q=Math.floor(rr()*16),d=rr()<.5?1:-1,q2=(q+d+16)%16;if(row[q]&&!row[q2]&&!(c===0&&q%4===0)){row[q2]=row[q];row[q]=0}}   /* a hit moves a step */
        for(let q=0;q<16;q++)if(row[q])row[q]=(c===0&&q%8===0)||rr()<(q%4===0?.3:.08)?2:1;   /* accents */
        let n=row.filter(Boolean).length;const mx=Math.max(1,Math.round(16*DENS[c]));while(n>mx){const q=Math.floor(rr()*16);if(row[q]&&!(c===0&&q===0)&&!(back&&(q===4||q===12))){row[q]=0;n--}}
        let L=16;if(c>2&&rr()<(c>4?.3:.12))L=pk([12,10,14,7,9,11,13,15,6]);   /* now and then a ring that phases against the bar */
        R.l=L;R.rot=0;for(let q=0;q<16;q++)R.s[q]=q<L?row[q]:0});
      const K=o.r[0];if(!K.s.slice(0,K.l).some(x=>x)){K.s[0]=2}if(rr()<.85&&!K.s[0])K.s[0]=2;
      if(o.r.filter(R=>R.s.some(x=>x)).length<3){const R=o.r[3];R.l=16;for(let q=2;q<16;q+=4)R.s[q]=1}}
    else{const D=[[[4,16],[3,16],[5,16],[5,16]],[[2,16],[3,16]],[[2,16],[3,16],[1,16]],[[8,16],[6,16],[11,16],[7,12],[9,16],[5,8]],[[4,16],[2,16],[3,16],[3,10]],[[3,8],[5,12],[4,10],[5,7],[3,16],[7,15],[4,9]],[[1,16],[2,12],[3,10],[2,7],[3,13]],[[2,8],[3,7],[5,13],[4,11],[2,9],[5,14]]];
      MAP.forEach((id,c)=>{const R=o.r[c],[k,L]=pk(D[c]),rot=c===0?0:c===1||c===2?4%L:c===4?2:Math.floor(rr()*L);putE(R,k,L,rot);
        for(let q=0;q<L;q++)if(R.s[q]&&rr()<.18)R.s[q]=2;if(c===0&&R.s[0])R.s[0]=2;if(c>4&&rr()<.25)R.s.fill(0)})}}
  /* a made-up kit name, two invented words (as Patternarium names its patterns) */
  const SYL=['ka','lo','ver','dun','pal','ize','cre','ness','tor','mi','sa','bri','gon','ul','zen','rak','oto','fa','lum','dex','ar','qui','bel','nox'];
  const word=()=>{let w='';const n=2+(rr()<.4?1:0);for(let i=0;i<n;i++)w+=pk(SYL);return w[0].toUpperCase()+w.slice(1)};
  const GRP=[['wave','freq','atk','dcy','sub'],['mod','rate','amt'],['nf','nfreq','q','st','ne','natk','ndcy'],['mix','dist','eqf','eqg','crush']];
  function genSound(){const d=st(),J=(v,oc)=>v*Math.pow(2,(rr()*2-1)*oc),ka=pk(KITS),kb=pk(KITS),wild=.5+rr()*.8;
    d.kit=(word()+' '+word()).slice(0,24);d.fat=clp(((+ka.fat||.3)+(+kb.fat||.3))/2+(rr()-.5)*.35,0,.8);d.fill=null;d.trim=0;
    d.p=MAP.map((id,c)=>{let pa=ka.p[c],pb=kb.p[c];
      if(c>4&&rr()<.3){const oc=pk(ROLE[c].slice(1).concat([1,3]));pb=pk(KITS).p[oc]}   /* perc, tom, rim can borrow a voice from another role */
      const p=fix(pa),lv=(pa.lvl+pb.lvl)/2,d0=(pa.dist+pb.dist)/2;
      GRP.forEach(g=>{if(rr()<.5)g.forEach(k=>p[k]=pb[k])});   /* crossover by groups, so a patch stays a whole sound */
      const big=c===0||c===6;
      p.freq=J(p.freq,(big?.3:.6)*wild);p.dcy=J(p.dcy,.8*wild);p.nfreq=J(p.nfreq,.8*wild);p.ndcy=J(p.ndcy,.8*wild);
      p.rate=J(p.rate,.9*wild);p.q=clp(J(p.q,.9*wild),.3,12);p.amt=clp(p.amt*(.4+rr()*1.4),-96,96);
      p.dist=clp(p.dist+(rr()-.5)*40*wild,0,80);p.mix=clp(p.mix+(rr()-.5)*40*wild,0,100);p.eqf=J(p.eqf,.6*wild);p.eqg=clp(p.eqg+(rr()-.5)*6,-12,12);
      if(rr()<.2*wild)p.wave=Math.floor(rr()*3);if(c>0&&rr()<.15*wild)p.mod=Math.floor(rr()*3);if(c>0&&rr()<.18*wild)p.nf=Math.floor(rr()*3);if(c>0&&rr()<.12*wild)p.ne=Math.floor(rr()*3);if(c>0&&rr()<.12)p.st=p.st?0:1;
      if(c===0){p.freq=clp(p.freq,32,95);p.dcy=clp(p.dcy,90,1800);p.mix=clp(p.mix,60,100);p.mod=pa.mod;p.sub=clp(rr()*.45,0,1)}
      if(c===3||c===4){p.nfreq=clp(p.nfreq,2500,16000);p.ck=1;if(c===3)p.dcy=Math.min(p.dcy,80),p.ndcy=Math.min(p.ndcy,90)}
      if(c===6)p.freq=clp(p.freq,50,500);
      p.crush=rr()<.15?clp(rr()*.4,0,1):(rr()<.5?pa.crush:0);
      p.lvl=clp(lv-Math.max(0,p.dist-d0)*.08+(rr()-.5)*2,-30,6);p.name=(pa.name||'').slice(0,24);
      return fix(p)})}
  /* (v356) a plain message is the same toast as new chords and dice (one style everywhere); only a question with buttons stays in the card */
  function msg(t,btns){if(!btns&&typeof toast==='function'){toast(t);return}const m=body&&body.querySelector('.dk-msg');if(!m)return;m.innerHTML='';const s=document.createElement('span');s.textContent=t;m.appendChild(s);
    (btns||[]).forEach(([l,f])=>{const b=document.createElement('button');b.textContent=l;b.onclick=()=>{m.innerHTML='';f()};m.appendChild(b)});if(!btns){clearTimeout(msg._t);msg._t=setTimeout(()=>{if(m.firstChild===s)m.innerHTML=''},4000)}}
  /* (v286) the file input has no accept list: iPadOS greys out file types it doesn't know (.mtpreset), so any file can be
     picked and the content decides */
  function importText(txt,name){let r=null;try{r=readFile(txt)}catch(e){globalThis.__el&&globalThis.__el(e)}
    if(!r){msg('Could not read '+(name||'the file')+' (Microtonic .mtpreset or .mtdrum, version 3)');return}
    if(r.patch){try{pushHist()}catch(e){globalThis.__el&&globalThis.__el(e)}const d=st();d.p[d.sel]=fix(Object.assign({},r.patch,{lvl:Math.max(-60,r.patch.lvl+(IMPORT_TRIM-(+d.trim||0)))}));done();build();msg('"'+r.patch.name+'" on channel '+(d.sel+1));audition(d.sel);return}
    const kitName=String(r.name||name||'Import').replace(/\.(mtpreset|mtpg|txt)$/i,'').replace(/^SC\s+/,'').slice(0,24);
    const go=withPats=>{try{pushHist()}catch(e){globalThis.__el&&globalThis.__el(e)}const d=st();d.kit=kitName;d.p=r.p;d.fill=null;d.trim=IMPORT_TRIM;
      let tx='';if(withPats){/* (v338) Microtonic's first pattern into Orbit's rings (all eight over the pattern's length) */
        const P=r.pats[0],L=Math.max(1,Math.min(16,P.len|0||16)),o=ost();MAP.forEach((id,c)=>{const row=P.rows[c]||[],R=o.r[c];R.l=L;R.rot=0;for(let q=0;q<16;q++){const v=row[q]|0;R.s[q]=v>1?2:v?1:0}});if(L<16)tx+=' · '+L+' steps';
        /* the same speed as in Microtonic: SEQ.3's steps are 16ths, so the tempo carries the preset's step rate */
        if(r.tempo>0){S.bpm=Math.round(Math.max(40,Math.min(300,r.tempo/r.k16))*100)/100;try{setDM($('#bpmNum'),String(Math.round(S.bpm)));applyMaster()}catch(e){globalThis.__el&&globalThis.__el(e)}tx+=' · '+Math.round(S.bpm)+' bpm'}
        if(isFinite(r.swing)){S.master.swing=Math.max(0,Math.min(1,r.swing/100/.66));tx+=' · swing '+Math.round(r.swing)+'%'}}done();build();
      msg('Kit "'+kitName+'" loaded'+(withPats?' with its first pattern'+tx:''));audition(0)};
    if(r.pats.length)askImport(kitName,r,go);else go(false)}
  /* the choice as a small window in the export window's BLONDA yellow */
  function askImport(kitName,r,go){const esc=x=>String(x).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
    const n=Math.min(r.pats.length,S.pats.length),bpm=r.tempo>0?Math.round(r.tempo/r.k16):0;
    try{if(window.__dock&&__dock.isOpen())__dock.toggle(false)}catch(e){globalThis.__el&&globalThis.__el(e)}/* the menu must not lie over the window */
    const scrim=document.createElement('div');scrim.className='ex-scrim';const el=document.createElement('div');el.className='dk-dlg';el.setAttribute('role','dialog');el.setAttribute('aria-modal','true');
    el.innerHTML=`<div class="dkd-top"><small>BLONDA / ORBIT / IMPORT</small><button class="dkd-x" aria-label="Close">CLOSE ×</button></div>
      <h2 class="dkd-t">${esc(kitName)}</h2>
      <div class="dkd-info"><span><b>8</b>sounds</span><span><b>${r.pats.length}</b>patterns</span>${bpm?`<span><b>${bpm}</b>bpm</span>`:''}${r.swing?`<span><b>${Math.round(r.swing)}%</b>swing</span>`:''}</div>
      <p class="dkd-note">Kit + pattern puts Microtonic's first pattern into Orbit's rings and sets the tempo and swing. Undo takes it back.</p>
      <div class="dkd-go"><button class="dkd-kit">KIT ONLY</button><button class="dkd-all">KIT + PATTERN</button></div>`;
    const close=()=>{el.remove();scrim.remove();document.removeEventListener('keydown',key,true)};const key=e=>{if(e.key==='Escape'){e.preventDefault();close()}};
    scrim.onclick=close;el.querySelector('.dkd-x').onclick=close;el.querySelector('.dkd-kit').onclick=()=>{close();go(false)};el.querySelector('.dkd-all').onclick=()=>{close();go(true)};
    document.addEventListener('keydown',key,true);document.body.appendChild(scrim);document.body.appendChild(el);el.querySelector('.dkd-all').focus({preventScroll:true})}
  {const _bp=beatPump;beatPump=function(t,stp){const r=_bp.apply(this,arguments);try{const d=S.dunk,F=d&&d.fill,rows=F&&F.pats&&F.pats[S.pat];
    if(rows&&isOn()){MAP.forEach((id,c)=>{const i=tIdx(id);if(i<0||!trkOn(i)||String(S.dk[id]||'')!=='dk:'+c)return;const L=trkLen(i),q=gstep%L,round=Math.floor(gstep/L);
      if(!(rows[c]&&rows[c][q]))return;const st0=S.pats[S.pat]&&S.pats[S.pat][i]&&S.pats[S.pat][i][q];if(!st0||!st0.v)return;
      const sd=stepDur()/tapeRate,t0=t+((q%2)?S.master.swing*sd*.66:0),gap=sd/Math.max(1,F.rate);let v=st0.v===2?1:.72;
      for(let k=1;k*gap<sd-1e-4;k++){v*=.8;trigger(i,t0+k*gap,v)}})}}catch(e){globalThis.__el&&globalThis.__el(e)}return r}}
  /* recorded moves (SEQ.3's "rörelser", piece 169): keys d.<channel>.<param> and d.fat. A move changes the value the next hit uses */
  {const _g=motGet,_w=motWrite;
    motGet=function(key){if(String(key).startsWith('d.')){const q=key.split('.'),d=st();if(q[1]==='fat')return +d.fat||0;const P=d.p[+q[1]];return P&&typeof P[q[2]]==='number'?P[q[2]]:null}return _g.apply(this,arguments)};
    motWrite=function(key,v){if(!String(key).startsWith('d.'))return _w.apply(this,arguments);const q=key.split('.'),d=st();if(q[1]==='fat')d.fat=v;else{const P=d.p[+q[1]];if(P&&q[2] in P)P[q[2]]=Math.max(RNG[q[2]][0],Math.min(RNG[q[2]][1],v))}
      sig=sigNow();/* a played-back move is not a reason to rebuild the card */MOT.pend.add(key);if(!MOT.rq)MOT.rq=requestAnimationFrame(motRepaint)};
    const _l=motList;motList=function(){const r=_l.apply(this,arguments);try{moves()}catch(e){globalThis.__el&&globalThis.__el(e)}return r}}
  /* the card's own list of DUNK moves, with × per move and one to clear them all */
  function moves(){const box=body&&body.querySelector('.dk-mvl');if(!box)return;const M=S.mot||{},rows=[];
    for(const g of Object.keys(M).sort())for(const k of Object.keys(M[g]||{}))if(k.startsWith('d.')&&M[g][k]&&M[g][k].some(v=>v!=null))rows.push([g,k]);
    box.innerHTML=rows.map(([g,k])=>`<span class="dk-mvr"><b>${'ABCDEFGH'[+g.slice(1)]||g}</b>${String((S.motL||{})[k]||k).replace(/[<>&]/g,'')}<button data-g="${g}" data-k="${k}" aria-label="Remove move">×</button></span>`).join('')+(rows.length>1?'<button class="dk-mvc">CLEAR ALL</button>':'');
    box.querySelectorAll('[data-k]').forEach(b=>b.onclick=()=>{try{pushHist()}catch(e){globalThis.__el&&globalThis.__el(e)}delete M[b.dataset.g][b.dataset.k];try{save();motList();motBadges()}catch(e){globalThis.__el&&globalThis.__el(e)}});
    const c=box.querySelector('.dk-mvc');if(c)c.onclick=()=>{try{pushHist()}catch(e){globalThis.__el&&globalThis.__el(e)}for(const [g,k] of rows)delete M[g][k];try{save();motList();motBadges()}catch(e){globalThis.__el&&globalThis.__el(e)}};
    try{motBadges()}catch(e){globalThis.__el&&globalThis.__el(e)}}
  window.DUNK={TUNE,voice,KITS,GROOVES,readFile,importText,setOn,loadKit:i=>{loadKit(KITS[i]);done()},state:st,_last:last,_live:LIVE};
  /* undo, a loaded project: the card follows */
  setInterval(()=>{if(!body||dirty||!body.offsetParent||Object.keys(ORP).length||body.querySelector('.pad:active'))return;if(sigNow()!==sig)build()},1000);
  if(body){build();const css=document.createElement('style');css.textContent=`
/* (v338) Orbit: DUNK + the rings */
.card.dunk{container-type:inline-size;--o-line:#2F3034;--o-ink:#E8E6DC;--o-y:#E9C54A}
.dk-top{flex-wrap:wrap}.ob-view{display:inline-flex;box-shadow:inset 0 0 0 1px #3A3C3F}.ob-view button{box-shadow:none!important;padding:0 10px!important}
.ob-view button.on{background:#E8E6DC!important;color:#141517!important}
.card.dunk .dkb[data-v="c"] .ob-edit,.card.dunk .dkb[data-v="e"] .ob-circ{display:none}
.ob-edit{display:flex;flex-direction:column;gap:10px;margin-top:10px}
.ob-list{display:none}
.card.dunk.dk-wide .orb-wrap{grid-template-columns:minmax(260px,420px) minmax(360px,1fr) 150px;gap:28px}   /* (v492) the list's column keeps the list's own width, see 168 */
.card.dunk.dk-wide .ob-list{overflow:hidden}
.card.dunk.dk-wide .ob-list{display:flex;flex-direction:column;gap:2px;order:1;min-width:0;align-self:center}
.card.dunk.dk-wide .orb-side{order:2}
.ob-lh,.ob-lr{display:grid;grid-template-columns:10px minmax(70px,.9fr) minmax(120px,2.4fr) 46px 30px;align-items:center;gap:12px;padding:0 10px;font:500 10px var(--f-mono);letter-spacing:.04em;text-align:left}
.ob-lh{height:22px;font-size:8px;letter-spacing:.14em;text-transform:uppercase;color:rgba(232,230,220,.4)}
.ob-lr{height:32px;border:0;background:none;color:rgba(232,230,220,.78);cursor:pointer;box-shadow:inset 0 -1px 0 #2A2C2E}
.ob-lr:hover{background:rgba(255,255,255,.04)}.ob-lr.on{background:rgba(255,255,255,.06);color:#F5F5F2;box-shadow:inset 2px 0 0 #F2C318,inset 0 -1px 0 #2A2C2E}
.ob-lr i{width:8px;height:8px;border-radius:50%;background:var(--tc)}.ob-lr b{font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ob-lr em{font-style:normal;font-variant-numeric:tabular-nums;color:rgba(232,230,220,.6);text-align:right}
.ob-ls{display:grid;grid-template-columns:repeat(var(--n,16),minmax(0,1fr));gap:3px;align-items:center}
.ob-ls u{height:10px;background:rgba(232,230,220,.1);text-decoration:none}.ob-ls u.h{background:var(--tc)}.ob-ls u.a{background:var(--tc);box-shadow:0 0 0 1.5px #F5F5F2}
.ob-gen{display:flex;flex-wrap:wrap;gap:10px 14px;align-items:flex-end;padding-top:10px;border-top:1px solid #2E3032}
.ob-gl{flex:1 1 260px;min-width:0;display:flex;flex-direction:column;gap:6px}.ob-gl small{font-size:8px;letter-spacing:.14em;opacity:.5}
.ob-sty button.on{background:#E8E6DC;color:#141517}
/* (v350) on a phone the colour mark is a small dot (as the Pads card does in a narrow card), so the sound's name has room */
@media (max-width:600px){html body .card.dunk .ob-pads .pad.dk-pad::after,html body.mob .card.dunk .ob-pads .pad.dk-pad::after{width:6px!important;height:6px!important;border-radius:50%!important;right:6px!important;top:8px!important}.card.dunk .ob-pads .pad b{max-width:calc(100% - 18px);overflow:hidden;text-overflow:ellipsis}}
.ob-fl{display:flex;flex-direction:column;gap:6px}.ob-fl small{font-size:8px;letter-spacing:.14em;opacity:.5}.ob-flr{display:flex;gap:4px}
.ob-flr button{height:30px;padding:0 12px;font:600 9.5px var(--f-mono);letter-spacing:.06em;border:0;color:inherit;background:none;box-shadow:inset 0 0 0 1px #3A3C3F;touch-action:none;user-select:none;-webkit-user-select:none}
.ob-flr .ob-fh{min-width:72px}.ob-flr .ob-fh.on,.ob-flr .ob-fh.hit{background:#F2C318;color:#141517;box-shadow:none}.ob-flr .ob-fe.on{background:#E8E6DC;color:#141517;box-shadow:none}
.ob-go{display:flex;flex-wrap:wrap;gap:4px}.ob-go button{height:30px;padding:0 11px;font:600 9.5px var(--f-mono);letter-spacing:.06em;color:#141517;background:#F2C318;border:0}
.ob-go button[data-gen="x"]{background:none;color:inherit;box-shadow:inset 0 0 0 1px #3A3C3F}
.card.dunk .dkb{display:flex;flex-direction:column;gap:10px;font-family:var(--f-mono);color:#E8E6DC}
.dk-top{display:flex;align-items:center;gap:6px}.dk-top button{height:30px;padding:0 10px;font:600 10px var(--f-mono);letter-spacing:.1em;color:inherit;background:none;border:0;box-shadow:inset 0 0 0 1px #3A3C3F}
.dk-arw{width:30px;padding:0!important;font-size:15px!important}.dk-kit{flex:1;min-width:0;display:flex;flex-direction:column;gap:1px;padding:0 4px}.dk-kit small{font-size:8px;letter-spacing:.14em;opacity:.5}
.dk-kit b{font:600 14px var(--f-mono);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.dk-on.on{background:#F2C318!important;color:#141517!important;box-shadow:none!important}
/* (v340) the pads: exactly the Pads module's (its rules are copied onto .ob-pads when the page has loaded), four and four */
.ob-pads{margin-top:10px}.ob-pg{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));grid-template-rows:repeat(2,auto);gap:5px}   /* (v341) classic: 1 (kick) bottom left, 5–8 the row above */
.card.dunk .ob-pads .pad.sel{box-shadow:inset 0 0 0 1.5px #F2C318}
.dk-row{display:flex;align-items:center;gap:8px}.dk-name{flex:1;min-width:0;height:28px;padding:0 8px;font:600 12px var(--f-mono);color:inherit;background:#141517;border:0;box-shadow:inset 0 0 0 1px #2E3032;border-radius:0}
.dk-secs{display:flex;flex-wrap:wrap;gap:10px 14px}.dk-sec{display:flex;flex-direction:column;gap:6px;min-width:0}.dk-h{font:600 8.5px var(--f-mono);letter-spacing:.16em;opacity:.55}
.dk-segrow{display:flex;flex-wrap:wrap;gap:6px;min-height:22px}.dk-seg{display:inline-flex;align-items:center;box-shadow:inset 0 0 0 1px #2E3032}.dk-seg i{font:normal 8px var(--f-mono);letter-spacing:.12em;opacity:.5;padding:0 6px}
.dk-seg button{height:22px;padding:0 7px;font:600 8.5px var(--f-mono);letter-spacing:.08em;color:inherit;background:none;border:0;opacity:.6}.dk-seg button.on{background:#E8E6DC;color:#141517;opacity:1}
.dk-kn{display:flex;flex-wrap:wrap;gap:4px}.card.dunk .dk-l{color:#E8E6DC!important;opacity:.62}.dk-kn .dk.sm{--dk-sz:40px;min-width:48px}
.dk-gr small{font-size:8px;letter-spacing:.14em;opacity:.5}.dk-grl{display:flex;flex-wrap:wrap;gap:4px;margin-top:5px}.dk-grl button{height:26px;padding:0 9px;font:600 9.5px var(--f-mono);color:inherit;background:none;border:0;box-shadow:inset 0 0 0 1px #2E3032}
.dk-grl button:active{background:#F2C318;color:#141517}
.dk-dlg{position:fixed;z-index:80;left:50%;top:50%;transform:translate(-50%,-50%);width:min(520px,calc(100vw - 32px));max-height:calc(100vh - 40px);overflow:auto;box-sizing:border-box;padding:20px 22px 20px;border-radius:26px;background:#EFCB4A;color:#17181A;box-shadow:0 40px 90px rgba(0,0,0,.55);font-family:var(--f-mono)}
.dkd-top{display:flex;align-items:flex-start;justify-content:space-between;gap:10px}.dkd-top small{font:500 9px var(--f-mono);letter-spacing:.12em;opacity:.7;padding-top:4px}
.dkd-x{height:34px;padding:0 16px;border:0;border-radius:999px;background:transparent;color:#17181A;font:600 10.5px var(--f-mono);letter-spacing:.06em;box-shadow:inset 0 0 0 1.5px #17181A}
.dkd-t{margin:6px 0 14px;font:500 clamp(26px,4.4vw,38px)/1.05 var(--f-display);letter-spacing:-.035em;word-break:break-word}
.dkd-info{display:flex;flex-wrap:wrap;gap:6px 22px;padding:12px 0;border-top:1px solid rgba(23,24,26,.25);border-bottom:1px solid rgba(23,24,26,.25)}.dkd-info span{display:flex;flex-direction:column;gap:2px;font:500 9px var(--f-mono);letter-spacing:.12em;text-transform:uppercase;opacity:.8}.dkd-info b{font:400 26px var(--f-mono);letter-spacing:-.02em;opacity:1}
.dkd-note{margin:12px 0 16px;font:400 10.5px/1.5 var(--f-mono);opacity:.75}
.dkd-go{display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap}.dkd-go button{height:42px;padding:0 18px;border:0;border-radius:999px;font:600 10.5px var(--f-mono);letter-spacing:.06em}
.dk-dlg button:focus{outline:none}.dk-dlg button:focus-visible{outline:2px solid #17181A;outline-offset:2px}
.dkd-kit{background:transparent;color:#17181A;box-shadow:inset 0 0 0 1.5px #17181A}.dkd-all{background:#17181A;color:#EFCB4A}
.dk-mv small{font-size:8px;letter-spacing:.14em;opacity:.5}.dk-mvl{display:flex;flex-wrap:wrap;gap:4px;margin-top:5px}.dk-mvl:empty{display:none}
.dk-mvr{display:inline-flex;align-items:center;gap:6px;height:26px;padding:0 0 0 8px;font:500 9.5px var(--f-mono);box-shadow:inset 0 0 0 1px #2E3032}.dk-mvr b{color:#F2C318;font-weight:600}
.dk-mvr button{width:26px;height:26px;border:0;background:none;color:inherit;font-size:13px;opacity:.7}.dk-mvc{height:26px;padding:0 9px;font:600 9px var(--f-mono);color:inherit;background:none;border:0;box-shadow:inset 0 0 0 1px #3A3C3F}
/* (v354) the message lies over the bottom edge of the card instead of being a row of its own – the card no longer grows for a few seconds when it says something */
.dkb{position:relative}.dk-msg{position:absolute;left:0;right:0;bottom:0;z-index:4;display:flex;flex-wrap:wrap;align-items:center;gap:6px;font-size:10px;min-height:0;padding:8px 10px;background:#1E1E20;border:1px solid #3A3A3D;box-shadow:0 -8px 18px rgba(0,0,0,.45)}.dk-msg:empty{display:none}.dk-msg button{height:26px;padding:0 9px;font:600 9.5px var(--f-mono);color:#141517;background:#F2C318;border:0}`;document.head.appendChild(css)}
})();
