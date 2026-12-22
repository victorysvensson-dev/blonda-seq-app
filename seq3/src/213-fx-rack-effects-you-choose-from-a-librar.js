/* ================= FX rack: effects you choose from a library, in the master before the mastering EQ. Only the ones you add show
   (as tiles next to echo · space · tape · crush); up to eight, in any order. Modulation, reverbs, delays, stompboxes and filters,
   made for sound quality: the modulation, reverb, delay and filter effects run in their own AudioWorklet (interpolated delay
   lines, smoothed parameters, crossfaded bypass), the stompboxes are native 4× oversampled waveshapers with tone filters.
   ⤢ / the "fx" tab in the mastering window has every knob. Saved with the project (S.master.rack). ================= */
/* (v423) Tape and Crush are effects you choose here (stompbox), no longer fixed tiles in the master: the panel keeps only the two
   send effects (echo, space). Thought through before building:
   - sound: FX.tape / FX.crush in the worklet (212 BFX_SRC) and FxTape / FxCrush in the C++ rack (Core bfx.cpp), the same math;
     they work on the master and in every mixer channel's insert slots, and their knobs can be modulated (256d 'r.' targets).
   - saved projects: 103 moves an old project's master tape (on, with drive or tone) and crush (on) into the master rack, first in
     line (where the fixed stages sat), and turns the fixed stages off; their modulation rows follow. The fixed stages still exist
     in the page (104) and in C++ so a project the rack cannot take (eight effects already) keeps its sound.
   - new projects start without tape (102 / 135); the sound worlds' tape drive no longer adds tape.
   - other places: 131 tiles, 122 mini panel, 256d targets drop tape / crush; undo and save carry the rack as before. */
/* (v425) character effects (category 'character'): Tape gets wow, flutter and hiss (added at the end, 0 = the v424 sound), and
   Lofi (worn: age, a narrow band, wobble, fewer bits, hiss and crackle), Punch (a drum maker: transient punch / sustain, saturation
   with level kept, a sub tone under the kick, a clipper), Drum Bus (boom, punch, crunch, air, glue) and Grain (pieces of the last
   seconds at random: size, density, spread, pitch, drift, freeze). Thought through: each is FX.<id> in the worklet (212) and Fx<Id>
   in C++ (Core bfx.cpp) with the same math and the same random numbers (xorshift), so the app plays what the page plays; they work
   on the master and in every mixer channel; their knobs can be modulated ('r.' targets); saved projects keep working (a tape saved
   before v425 has no wow / flutter / hiss and gets 0). Older app versions skip an effect type they do not know. */
/* (v426) Tape gets wow rate, drift (a slow random wander), age (dropouts) and bump (head bump), added at the end with defaults that
   keep the v425 sound. The loops get their own rack: target 'b:lp', saved in S.tfx['@lp'].rack (tfx is in PKEYS, so undo, save and
   projects carry it). Thought through: in the page it sits between loopBus and loopPost (118), before the loop bus's own
   filter / drive / pump; the glitch's keep path (186) taps loopPost so loops kept out of the glitch keep their fx; in C++ it is
   racks[kLoopRack] on bus 2 right after renderLoops (the same place), and the glitch keep copy is the processed sound. The fx
   window shows a 'loops' tab when loops are loaded or the rack has effects; the loops card has an fx button. */
/* (v534) modular (Victory: "ett singel ljud kan bli en hel grime bass ensamble med rätt fx kedja"): the effects Split, Unison,
   Harmony, Formant, OTT and Fold (worklet 211z BFX_MOD, C++ bfx.cpp – sample-identical, measured with Core/tools/fxab), and chains
   (CHAINS: whole set-ups added at once, at the top of the library here and in the synth screen 256zzc). A Split keeps its lanes in
   e.lanes (three arrays of {id,t,on,p}); the node gets them at creation (__lanes) and their knobs with every send (__sub); a lane
   change (an effect added, removed or moved) makes a new node, as a rack change does (sk / lsig count the lanes). Thought through:
   - saved projects and undo: e.lanes is part of the rack, which tfx / master already carry (PKEYS); old projects have no splits;
   - native: fxjson.hpp reads the lanes with the same filter (fxLaneOk = LANE_OK) and the rack signature counts them (host.hpp);
   - per synth (256zzd) and saved sounds (189 x) copy the rack with JSON, lanes included; modulation ('r.' 256d) reaches the
     Split's own knobs, not yet its lanes' knobs; older app versions skip an effect type they do not know (the sound is dry). */
(()=>{const fxBox=document.querySelector('.card.master .m2-fx'),grid=fxBox&&fxBox.querySelector('.ptiles');if(!fxBox||!grid)return;
  const SYNC_LFO=['off','1/4','1/8','1/8t','1/16'],SYNC_DLY=['off','1/16','1/8t','1/8','1/8d','1/4t','1/4','1/4d','1/2'];
  const P=(k,l,min,max,def,o)=>Object.assign({k,l,min,max,def},o||{});
  const CAT={mdl:{n:'modular',c:'#ECEAE3'},ens:{n:'ensemble',c:'#E9C54A'},time:{n:'time',c:'#7FE0C8'},eq:{n:'eq · filter',c:'#8FD3E8'},mod:{n:'modulation',c:'#72CF9E'},verb:{n:'reverb',c:'#B9A6FF'},dly:{n:'delay',c:'#7FB7E8'},drv:{n:'stompbox',c:'#F4A27A'},chr:{n:'character',c:'#E88FB8'},flt:{n:'filter',c:'#EED27A'},mst:{n:'mastering',c:'#F2C318'}};
  const MIX=(d)=>P('mix','mix',0,1,d,{u:'%'});
  const DEFS={
    /* (v534) modular: Split – the sound divided into lanes, each with its own effects (211z worklet, C++ bfx.cpp) */
    split:{n:'Split',cat:'mdl',split:1,ps:[P('mode','split',0,3,0,{opts:['bands','transient','mid/side','parallel']}),P('f1','low ⇄ mid',40,1000,150,{log:1,u:'Hz',hideIf:p=>Math.round(p.mode)!==0}),P('f2','mid ⇄ high',500,10000,2500,{log:1,u:'Hz',hideIf:p=>Math.round(p.mode)!==0}),
      P('sens','sens',0,1,.5,{u:'%',hideIf:p=>Math.round(p.mode)!==1}),P('speed','body',0,1,.4,{u:'%',hideIf:p=>Math.round(p.mode)!==1}),P('l0','lane 1',0,1.5,1,{u:'×'}),P('l1','lane 2',0,1.5,1,{u:'×'}),P('l2','lane 3',0,1.5,1,{u:'×',hideIf:p=>Math.round(p.mode)===1||Math.round(p.mode)===2}),MIX(1)]},
    /* (v534) ensemble: one sound into many */
    unison:{n:'Unison',cat:'ens',ps:[P('voices','voices',1,8,5,{int:1}),P('detune','detune',0,60,14,{u:'ct'}),P('width','width',0,1,.85,{u:'%'}),P('drift','drift',0,1,.3,{u:'%'}),P('sub','oct down',0,1,0,{u:'%'}),P('up','oct up',0,1,0,{u:'%'}),MIX(.7)]},
    harmony:{n:'Harmony',cat:'ens',ps:[P('i1','voice 1',-24,24,12,{int:1,u:'st'}),P('g1','level 1',0,1,.6,{u:'%'}),P('i2','voice 2',-24,24,7,{int:1,u:'st'}),P('g2','level 2',0,1,.4,{u:'%'}),P('i3','voice 3',-24,24,-12,{int:1,u:'st'}),P('g3','level 3',0,1,0,{u:'%'}),P('size','window',20,150,60,{u:'ms'}),P('width','width',0,1,.7,{u:'%'}),MIX(.5)]},
    formant:{n:'Formant',cat:'ens',ps:[P('vowel','vowel',0,4,0,{vow:1}),P('depth','talk',0,1,.35,{u:'%'}),P('rate','rate',.05,8,.6,{log:1,u:'Hz',hideIf:p=>p.sync>0}),P('sync','sync',0,4,0,{opts:['off','1 bar','1/2 bar','1/3 bar','1/4 bar']}),P('shift','shift',-12,12,0,{u:'st'}),P('reso','reso',0,1,.45,{u:'%'}),P('drive','drive',0,1,.2,{u:'%'}),MIX(.8)]},
    ott:{n:'OTT',cat:'ens',ps:[P('depth','depth',0,1,.5,{u:'%'}),P('time','time',0,1,.3,{u:'%'}),P('up','upward',0,1,1,{u:'%'}),P('down','downward',0,1,1,{u:'%'}),P('low','low',-12,12,0,{u:'dB'}),P('mid','mid',-12,12,0,{u:'dB'}),P('high','high',-12,12,0,{u:'dB'}),P('out','output',-12,12,0,{u:'dB'})]},
    /* (v537) time: the effect performs the sound while 'hold' is up (a pattern or a link moves it) */
    repeat:{n:'Repeat',cat:'time',ps:[P('hold','hold',0,1,0,{u:'%'}),P('div','length',0,5,3,{opts:['1/4','1/8','1/8T','1/16','1/16T','1/32']}),P('gate','gate',.05,1,1,{u:'%'}),P('decay','decay',0,1,0,{u:'%'}),P('shift','pitch',-12,12,0,{u:'st'})]},
    tapestop:{n:'Tape stop',cat:'time',ps:[P('hold','hold',0,1,0,{u:'%'}),P('time','time',.03,2,.5,{log:1,u:'s'})]},
    stretch:{n:'Stretch',cat:'time',ps:[P('hold','hold',0,1,0,{u:'%'}),P('speed','speed',0,1,.25,{u:'×'}),P('size','grain',40,250,90,{u:'ms'})]},
    scratch:{n:'Scratch',cat:'time',ps:[P('hold','hold',0,1,0,{u:'%'}),P('div','rate',0,5,1,{opts:['1/4','1/8','1/8T','1/16','1/16T','1/32']}),P('depth','depth',0,1,.4,{u:'%'})]},
    fold:{n:'Fold',cat:'drv',ps:[P('mode','curve',0,4,2,{opts:['soft','hard','fold','rectify','asym']}),P('drive','drive',0,1,.4,{u:'%'}),P('bias','bias',-1,1,0,{u:'%'}),P('tone','tone',0,1,.7,{u:'%'}),P('out','output',-12,12,-6,{u:'dB'}),MIX(1)]},
    /* (v476) the plain tools, always in the list (worklet 212, C++ bfx.cpp) */
    eq:{n:'EQ',cat:'eq',ps:[P('lf','low',30,500,100,{log:1,u:'Hz'}),P('lg','low gain',-15,15,0,{u:'dB'}),P('lmf','low mid',100,2000,400,{log:1,u:'Hz'}),P('lmg','low mid gain',-15,15,0,{u:'dB'}),
      P('hmf','high mid',800,8000,2500,{log:1,u:'Hz'}),P('hmg','high mid gain',-15,15,0,{u:'dB'}),P('q','width (Q)',.3,4,.9,{log:1}),P('hf','high',2000,16000,8000,{log:1,u:'Hz'}),P('hg','high gain',-15,15,0,{u:'dB'}),P('out','output',-12,12,0,{u:'dB'})]},
    djeq:{n:'DJ EQ',cat:'eq',ps:[P('low','low',-1,1,0,{u:'dj'}),P('mid','mid',-1,1,0,{u:'dj'}),P('high','high',-1,1,0,{u:'dj'})]},   /* as a DJ mixer: the middle is 0 dB, left down to kill, right +6 dB */
    hpf:{n:'High pass',cat:'eq',ps:[P('freq','cutoff',20,2000,120,{log:1,u:'Hz'}),P('reso','resonance',0,1,0,{u:'%'}),P('slope','slope',0,1,1,{opts:['12 dB','24 dB']})]},
    lpf:{n:'Low pass',cat:'eq',ps:[P('freq','cutoff',200,20000,6000,{log:1,u:'Hz'}),P('reso','resonance',0,1,0,{u:'%'}),P('slope','slope',0,1,1,{opts:['12 dB','24 dB']})]},
    chorus:{n:'Chorus',cat:'mod',ps:[P('rate','rate',.05,5,.6,{log:1,u:'Hz'}),P('depth','depth',0,1,.4,{u:'%'}),P('delay','delay',5,30,12,{u:'ms'}),P('voices','voices',1,4,3,{int:1}),P('width','width',0,1,.8,{u:'%'}),MIX(.5)]},
    flanger:{n:'Flanger',cat:'mod',ps:[P('rate','rate',.02,4,.25,{log:1,u:'Hz'}),P('depth','depth',0,1,.7,{u:'%'}),P('manual','manual',.1,5,1,{log:1,u:'ms'}),P('feedback','feedback',-.95,.95,.55,{u:'%'}),P('stereo','stereo',0,180,90,{u:'°',int:1}),MIX(.5)]},
    phaser:{n:'Phaser',cat:'mod',ps:[P('rate','rate',.03,5,.35,{log:1,u:'Hz'}),P('depth','depth',0,1,.7,{u:'%'}),P('center','center',100,4000,700,{log:1,u:'Hz'}),P('feedback','feedback',0,.9,.45,{u:'%'}),P('stages','stages',4,12,6,{int:1,step:2}),P('stereo','stereo',0,180,90,{u:'°',int:1}),MIX(.5)]},
    tremolo:{n:'Tremolo',cat:'mod',ps:[P('rate','rate',.1,20,5,{log:1,u:'Hz'}),P('sync','sync',0,4,0,{opts:SYNC_LFO}),P('depth','depth',0,1,.6,{u:'%'}),P('shape','shape',0,1,.2,{u:'%'}),P('stereo','stereo',0,1,0,{u:'%'})]},
    autopan:{n:'Auto pan',cat:'mod',type:'tremolo',ps:[P('rate','rate',.05,10,.5,{log:1,u:'Hz'}),P('sync','sync',0,4,0,{opts:SYNC_LFO}),P('depth','depth',0,1,.8,{u:'%'}),P('shape','shape',0,1,0,{u:'%'}),P('stereo','stereo',0,1,1,{u:'%'})]},
    vibrato:{n:'Vibrato',cat:'mod',ps:[P('rate','rate',.1,12,5,{log:1,u:'Hz'}),P('depth','depth',0,1,.3,{u:'%'}),P('stereo','stereo',0,1,0,{u:'%'}),MIX(1)]},
    rotary:{n:'Rotary',cat:'mod',ps:[P('speed','speed',0,1,0,{opts:['slow','fast']}),P('drive','drive',0,1,.2,{u:'%'}),P('width','width',0,1,.8,{u:'%'}),MIX(1)]},
    plate:{n:'Plate',cat:'verb',ps:[P('decay','decay',0,1,.55,{u:'%'}),P('predelay','predelay',0,200,10,{u:'ms',int:1}),P('size','size',.5,1.5,1,{u:'×'}),P('damp','damp',0,1,.3,{u:'%'}),P('tone','tone',0,1,.7,{u:'%'}),P('mod','mod',0,1,.4,{u:'%'}),P('lowcut','low cut',20,600,120,{log:1,u:'Hz'}),MIX(.25)]},
    hall:{n:'Hall',cat:'verb',ps:[P('decay','decay',.3,12,3.2,{log:1,u:'s'}),P('predelay','predelay',0,200,25,{u:'ms',int:1}),P('size','size',.5,2,1.2,{u:'×'}),P('damp','damp',0,1,.45,{u:'%'}),P('mod','mod',0,1,.4,{u:'%'}),P('lowcut','low cut',20,600,100,{log:1,u:'Hz'}),MIX(.25)]},
    room:{n:'Room',cat:'verb',ps:[P('decay','decay',.1,3,.8,{log:1,u:'s'}),P('predelay','predelay',0,100,4,{u:'ms',int:1}),P('size','size',.5,2,1,{u:'×'}),P('damp','damp',0,1,.35,{u:'%'}),P('early','early',0,1,.6,{u:'%'}),P('mod','mod',0,1,.2,{u:'%'}),P('lowcut','low cut',20,600,120,{log:1,u:'Hz'}),MIX(.25)]},
    spring:{n:'Spring',cat:'verb',ps:[P('decay','decay',0,1,.6,{u:'%'}),P('tone','tone',1000,8000,3500,{log:1,u:'Hz'}),P('tension','tension',15,80,33,{u:'ms',int:1}),P('drip','drip',0,1,.5,{u:'%'}),MIX(.3)]},
    shimmer:{n:'Shimmer',cat:'verb',ps:[P('decay','decay',1,20,6,{log:1,u:'s'}),P('shimmer','shimmer',0,1,.5,{u:'%'}),P('predelay','predelay',0,200,20,{u:'ms',int:1}),P('size','size',.5,2,1.3,{u:'×'}),P('damp','damp',0,1,.4,{u:'%'}),P('mod','mod',0,1,.5,{u:'%'}),P('lowcut','low cut',20,800,200,{log:1,u:'Hz'}),MIX(.3)]},
    pingpong:{n:'Ping pong',cat:'dly',ps:[P('sync','time',0,8,4,{opts:SYNC_DLY}),P('time','ms',.02,2,.3,{log:1,u:'s',hideIf:p=>p.sync>0}),P('feedback','feedback',0,.95,.45,{u:'%'}),P('tone','tone',500,16000,5000,{log:1,u:'Hz'}),P('width','width',0,1,1,{u:'%'}),MIX(.3)]},
    tapeecho:{n:'Tape echo',cat:'dly',ps:[P('sync','time',0,8,6,{opts:SYNC_DLY}),P('time','ms',.03,2.4,.35,{log:1,u:'s',hideIf:p=>p.sync>0}),P('feedback','feedback',0,1.1,.45,{u:'%'}),P('wow','wow',0,1,.3,{u:'%'}),P('tone','tone',500,12000,3500,{log:1,u:'Hz'}),P('drive','drive',0,1,.3,{u:'%'}),MIX(.3)]},
    overdrive:{n:'Overdrive',cat:'drv',nat:1,ps:[P('drive','drive',0,1,.5,{u:'%'}),P('tone','tone',0,1,.5,{u:'%'}),P('level','level',0,1,.5,{u:'%'}),MIX(1)]},
    distortion:{n:'Distortion',cat:'drv',nat:1,ps:[P('drive','drive',0,1,.5,{u:'%'}),P('tone','tone',0,1,.5,{u:'%'}),P('level','level',0,1,.5,{u:'%'}),MIX(1)]},
    tape:{n:'Tape',cat:'chr',ps:[P('drive','drive',0,1,.3,{u:'%'}),P('tone','tone',0,1,.75,{u:'%'}),P('wow','wow',0,1,0,{u:'%'}),P('flutter','flutter',0,1,0,{u:'%'}),P('hiss','hiss',0,1,0,{u:'%'}),P('rate','wow rate',.1,4,.55,{log:1,u:'Hz'}),P('drift','drift',0,1,0,{u:'%'}),P('age','age',0,1,0,{u:'%'}),P('bump','bump',0,1,0,{u:'%'}),MIX(1)],init:{wow:.3,flutter:.2,hiss:.1,drift:.2,bump:.3}},
    lofi:{n:'Lofi',cat:'chr',ps:[P('noise','noise',0,1,.35,{u:'%'}),P('wobble','wobble',0,1,.3,{u:'%'}),P('tone','tone',0,1,.45,{u:'%'}),P('drive','age',0,1,.25,{u:'%'}),P('bits','bits',4,16,12,{int:1,u:'bit'}),MIX(1)]},
    punch:{n:'Punch',cat:'chr',ps:[P('punch','punch',0,1,.5,{u:'%'}),P('sustain','sustain',-1,1,0,{u:'%'}),P('drive','saturate',0,1,.2,{u:'%'}),P('sub','sub',0,1,0,{u:'%'}),P('freq','sub tone',30,90,50,{u:'Hz'}),P('clip','clip',0,1,.3,{u:'%'})]},
    drumbus:{n:'Drum Bus',cat:'chr',ps:[P('boom','boom',0,1,.3,{u:'%'}),P('punch','punch',0,1,.4,{u:'%'}),P('crunch','crunch',0,1,.2,{u:'%'}),P('air','air',0,1,.25,{u:'%'}),P('glue','glue',0,1,.3,{u:'%'}),MIX(1)]},
    butter:{n:'Butter',cat:'chr',ps:[P('amount','amount',0,1,.5,{u:'%'}),P('boom','boom',0,1,.4,{u:'%'}),P('shack','shack',0,1,.25,{u:'%'}),P('punch','punch',0,1,.45,{u:'%'}),P('sustain','sustain',0,1,.2,{u:'%'}),P('drive','drive',0,1,.3,{u:'%'}),P('glue','glue',0,1,.4,{u:'%'}),P('air','air',0,1,.3,{u:'%'}),MIX(1)]},
    grain:{n:'Grain',cat:'chr',ps:[P('size','size',20,500,120,{log:1,u:'ms'}),P('density','density',2,60,15,{log:1,u:'/s'}),P('spread','spread',0,1,.4,{u:'%'}),P('pitch','pitch',-12,12,0,{int:1,u:'st'}),P('drift','drift',0,1,.1,{u:'%'}),P('freeze','freeze',0,1,0,{opts:['off','on']}),MIX(.5)]},
    crush:{n:'Crush',cat:'chr',ps:[P('bits','bits',2,12,5,{int:1,u:'bit'}),P('rate','rate',1,16,3,{int:1,u:'×'}),MIX(.6)]},
    fuzz:{n:'Fuzz',cat:'drv',nat:1,ps:[P('drive','drive',0,1,.6,{u:'%'}),P('tone','tone',0,1,.45,{u:'%'}),P('level','level',0,1,.5,{u:'%'}),MIX(1)]},
    autowah:{n:'Auto wah',cat:'flt',ps:[P('sens','sens',0,1,.5,{u:'%'}),P('freq','freq',100,1500,300,{log:1,u:'Hz'}),P('range','range',1,6,4,{u:'oct'}),P('reso','reso',.7,12,4,{log:1}),P('mode','mode',0,1,1,{opts:['lp','bp']}),P('decay','decay',.03,.6,.15,{log:1,u:'s'}),MIX(1)]},
    autofilter:{n:'Auto filter',cat:'flt',ps:[P('rate','rate',.05,10,1,{log:1,u:'Hz'}),P('sync','sync',0,4,0,{opts:SYNC_LFO}),P('freq','freq',60,8000,800,{log:1,u:'Hz'}),P('depth','depth',0,1,.6,{u:'%'}),P('reso','reso',.5,10,2,{log:1}),P('type','type',0,2,0,{opts:['lp','bp','hp']}),P('stereo','stereo',0,1,0,{u:'%'}),MIX(1)]},
    ringmod:{n:'Ring mod',cat:'flt',ps:[P('freq','freq',20,3000,220,{log:1,u:'Hz'}),P('drift','drift',0,1,.2,{u:'%'}),MIX(.5)]},
    /* (v400) mastering */
    calm:{n:'Calm',cat:'mst',ps:[P('depth','depth',0,1,.5,{u:'%'}),P('sharp','sharp',0,1,.5,{u:'%'}),P('speed','speed',0,1,.5,{u:'%'}),P('delta','delta',0,1,0,{opts:['off','on']}),MIX(1)]},
    dyneq:{n:'Dynamic EQ',cat:'mst',ps:[P('f1','low',40,400,120,{log:1,u:'Hz'}),P('g1','low range',-12,12,-3,{u:'dB'}),P('f2','mid',200,4000,900,{log:1,u:'Hz'}),P('g2','mid range',-12,12,0,{u:'dB'}),
      P('f3','high',2000,16000,4500,{log:1,u:'Hz'}),P('g3','high range',-12,12,-4,{u:'dB'}),P('thresh','threshold',-60,0,-30,{u:'dB'}),P('speed','speed',0,1,.5,{u:'%'}),MIX(1)]},
    deess:{n:'De-esser',cat:'mst',ps:[P('freq','freq',3000,12000,6500,{log:1,u:'Hz'}),P('thresh','threshold',-60,0,-32,{u:'dB'}),P('range','range',0,18,8,{u:'dB'}),P('delta','listen',0,1,0,{opts:['off','on']}),MIX(1)]},
    clipper:{n:'Clipper',cat:'mst',ps:[P('drive','drive',0,18,3,{u:'dB'}),P('ceiling','ceiling',-6,0,-1,{u:'dB'}),P('soft','soft',0,1,.5,{u:'%'}),MIX(1)]}};
  const ORDER=['split','unison','harmony','formant','ott','fold','repeat','tapestop','stretch','scratch','eq','djeq','hpf','lpf','chorus','flanger','phaser','tremolo','autopan','vibrato','rotary','plate','hall','room','spring','shimmer','pingpong','tapeecho','overdrive','distortion','fuzz','tape','lofi','crush','punch','drumbus','butter','grain','autowah','autofilter','ringmod','calm','dyneq','deess','clipper'];
  const MAX=8;
  /* (v534) chains: whole set-ups added at once – one sound into a grime bass ensemble, a reese wall, a talking lead … */
  const CHAINS=[
    {n:'Grime bass ensemble',fx:[['split',{mode:0,f1:140,f2:2200,l2:.6},[[],[['fold',{mode:2,drive:.55,bias:.15,tone:.6}],['formant',{vowel:0,depth:.5,sync:2,reso:.55,drive:.3,mix:.7}],['unison',{voices:5,detune:16,width:.9,drift:.4,mix:.65}]],[['fold',{mode:1,drive:.5,tone:.55}],['unison',{voices:3,detune:22,mix:.6}]]]],['ott',{depth:.4}]]},
    {n:'Reese wall',fx:[['unison',{voices:7,detune:24,width:.7,drift:.5,mix:.8}],['split',{mode:0,f1:120,f2:3000,l2:.5},[[],[['phaser',{rate:.12,depth:.6,mix:.4}],['fold',{mode:0,drive:.35}]],[['lpf',{freq:6000}]]]],['ott',{depth:.3}]]},
    {n:'Talking lead',fx:[['fold',{mode:0,drive:.3}],['formant',{depth:.6,sync:1,reso:.6,mix:.9}],['pingpong',{mix:.2}]]},
    {n:'Octave choir',fx:[['harmony',{i1:12,g1:.5,i2:-12,g2:.4,i3:7,g3:.25,mix:.5}],['unison',{voices:4,detune:10,mix:.5}],['shimmer',{mix:.25}]]},
    {n:'Transient crunch',fx:[['split',{mode:1,sens:.6},[[['fold',{mode:1,drive:.5}]],[['room',{mix:.35}]],[]]]]},
    {n:'Wide mid / side',fx:[['split',{mode:2,l1:1.2},[[['fold',{mode:0,drive:.25}]],[['chorus',{mix:.6}],['hall',{mix:.3}]],[]]]]},
    /* (v537) time chains: the effect plays a pattern (a step row on its card, 256zzh) */
    {n:'Stutter fill',fx:[['repeat',{div:3,decay:.2},null,{pat:[0,0,0,0,0,0,0,0,0,0,0,0,1,1,1,1]}]]},
    {n:'Tape stop end',fx:[['tapestop',{time:.45},null,{pat:[0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1]}]]},
    {n:'Freeze wash',fx:[['stretch',{speed:0,size:120},null,{pat:[0,0,0,0,0,0,0,0,1,1,1,1,1,1,1,1]}],['hall',{mix:.25}]]},
    {n:'Scratch break',fx:[['scratch',{div:1,depth:.5},null,{pat:[0,0,0,0,0,0,0,0,0,0,1,1,0,0,1,1]}]]},
    {n:'Gated grain',fx:[['grain',{mix:.7,density:30},null,{pat:[1,0,1,1,0,1,1,0,1,0,1,1,0,1,0,1],gate:1}]]},
    /* (v540) from Victory's Suno stems: granular cuts, delayed fragments, long hollow reverb tails */
    {n:'Delayed fragments',fx:[['repeat',{div:1,gate:.6,decay:.35},null,{pat:[0,0,0,0,0,0,1,0,0,0,0,0,0,0,1,1]}],['pingpong',{sync:4,feedback:.55,tone:2600,mix:.35}],['hall',{decay:6,lowcut:350,damp:.3,mix:.22}]]},
    {n:'Granular cuts',fx:[['grain',{size:60,density:40,spread:.7,drift:.3,mix:.75},null,{pat:[1,0,0,1,0,0,1,0,1,1,0,0,1,0,1,0]}],['stretch',{speed:.5,size:70},null,{pat:[0,0,0,0,0,0,0,0,0,0,0,0,1,1,0,0]}]]},
    {n:'Hollow tail',fx:[['hpf',{freq:180}],['hall',{decay:9,predelay:60,size:1.8,damp:.25,mod:.6,lowcut:420,mix:.42}]]},
    {n:'Pad bloom',fx:[['unison',{voices:6,detune:12,width:1,sub:.3}],['split',{mode:0,f1:150,f2:4000},[[['hpf',{freq:90}]],[],[['shimmer',{mix:.4}]]]],['ott',{depth:.25}]]}];
  const mkFx=([t,p,lanes])=>{const e={id:uid(),t,on:1,p:Object.assign(defP(t),p||{})};if(lanes)e.lanes=lanes.map(L=>L.map(([t2,p2])=>({id:uid(),t:t2,on:1,p:Object.assign(defP(t2),p2||{})})));return e};
  function addChain(tg,i){const C=CHAINS[i];if(!C)return false;const A2=arrOf(tg);if(A2.length+C.fx.length>MAX){toast('Room for '+(MAX-A2.length)+' more effects · this chain has '+C.fx.length);return false}initAudio();C.fx.forEach(x=>{const e=mkFx(x);A2.push(e);const m=x[3];if(m&&m.pat&&window.__links)try{__links.togglePat(tg,e.id);const r=__links.patOf(tg,e.id);if(r)r.st=m.pat.slice()}catch(err){globalThis.__el&&globalThis.__el(err)}});changed(null,true,tg);toast(C.n+' · '+tgName(tg));return true}
  const libHTML=()=>`<div class="rk-cat rk-chains" style="--cc:#E9C54A"><b>chains</b>${CHAINS.map((c,i)=>`<button data-chain="${i}">${c.n}</button>`).join('')}</div>`+Object.keys(CAT).map(c=>`<div class="rk-cat" style="--cc:${CAT[c].c}"><b>${CAT[c].n}</b>${ORDER.filter(t=>DEFS[t].cat===c).map(t=>`<button data-t="${t}">${DEFS[t].n}</button>`).join('')}</div>`).join('');
  const R=()=>{if(!Array.isArray(S.master.rack))S.master.rack=[];return S.master.rack};
  const defP=t=>{const o={};DEFS[t].ps.forEach(q=>o[q.k]=q.def);return Object.assign(o,DEFS[t].init||{})};   /* (v426) init: where a new one starts, when that differs from the knob's default (which old saved effects keep) */
  const uid=()=>Math.random().toString(36).slice(2,9);
  const disc=t=>DEFS[t].ps.filter(q=>q.opts||q.int).map(q=>q.k);
  /* ---------- sound ---------- */
  let ready=false,loading=false;const NODES=new Map();
  const loadW=()=>{if(ready||loading||!ctx||!ctx.audioWorklet)return;loading=true;wkLoad(ctx,'bfx',BFX_SRC).then(()=>{ready=true;rebuild()}).catch(e=>{loading=false;console.warn('fx',e)})};
  const curve=(kind)=>{const N=4096,c=new Float32Array(N);for(let i=0;i<N;i++){const x=i/(N-1)*2-1;let y;
      if(kind==='overdrive')y=x>=0?Math.tanh(x*1.2)/Math.tanh(1.2):Math.tanh(x*1.05)/Math.tanh(1.05)*.92;
      else if(kind==='distortion')y=Math.max(-1,Math.min(1,1.15*Math.tanh(2.2*x)/Math.tanh(2.2)));
      else{const b=x+.18;y=b>=0?1-Math.exp(-b*3.2):-(1-Math.exp(b*5.5))*.75;y-=.4}
      c[i]=y}return c};
  function natNode(e){const c=ctx,G=v=>{const g=c.createGain();g.gain.value=v;return g},t=e.t;
    const n={in:G(1),out:G(1),dry:G(0),wet:G(1),pre:c.createBiquadFilter(),mid:c.createBiquadFilter(),drv:G(1),sh:c.createWaveShaper(),dc:c.createBiquadFilter(),tone:c.createBiquadFilter(),lvl:G(1),nat:1};
    n.pre.type='highpass';n.pre.frequency.value=t==='overdrive'?720:t==='distortion'?260:90;n.pre.Q.value=.6;
    n.mid.type='peaking';n.mid.frequency.value=t==='overdrive'?900:t==='distortion'?1200:600;n.mid.gain.value=t==='overdrive'?4:t==='distortion'?2:-3;n.mid.Q.value=.8;
    n.sh.curve=curve(t);n.sh.oversample='4x';n.dc.type='highpass';n.dc.frequency.value=18;n.tone.type='lowpass';n.tone.Q.value=.6;
    /* overdrive keeps the lows: a clean low band goes round the clipping, like the classic green pedal */
    n.bl=c.createBiquadFilter();n.bl.type='lowpass';n.bl.frequency.value=t==='overdrive'?720:t==='distortion'?260:90;n.blg=G(t==='fuzz'?0:.9);
    n.in.connect(n.dry);n.dry.connect(n.out);n.in.connect(n.pre);n.pre.connect(n.mid);n.mid.connect(n.drv);n.drv.connect(n.sh);n.sh.connect(n.dc);n.dc.connect(n.tone);n.tone.connect(n.lvl);n.in.connect(n.bl);n.bl.connect(n.blg);n.blg.connect(n.lvl);n.lvl.connect(n.wet);n.wet.connect(n.out);
    return n}
  function natSet(n,e){const t=e.t,p=e.p,tm=ctx.currentTime,tg=(a,v)=>{a.cancelAndHoldAtTime(tm);a.setTargetAtTime(v,tm,.02)};
    const g=t==='overdrive'?Math.pow(10,(p.drive*36)/20):t==='distortion'?Math.pow(10,(6+p.drive*44)/20):Math.pow(10,(14+p.drive*40)/20);
    const mk=1/Math.min(Math.max(1,g*.25),5);tg(n.drv.gain,g);tg(n.lvl.gain,p.level*2.4*mk*(t==='fuzz'?1.4:t==='distortion'?1.7:1));tg(n.blg.gain,(t==='fuzz'?0:.9)*mk*g*.12);
    tg(n.tone.frequency,(t==='fuzz'?400:700)*Math.pow(t==='fuzz'?20:13,p.tone));
    const on=!!e.on,m=p.mix;tg(n.dry.gain,on?1-m:1);tg(n.wet.gain,on?m:0)}
  function nodeFor(e,tg){let n=NODES.get(e.id);const ls=lsig(e);if(n&&n.t===e.t&&n.ls===ls){n.tg=tg;return n}if(n)kill(n);const d=DEFS[e.t];
    if(d.nat){n=natNode(e)}else{if(!ready)return null;const w=new AudioWorkletNode(ctx,'blonda-fx',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[2],channelCount:2,channelCountMode:'explicit',channelInterpretation:'speakers',processorOptions:{type:d.type||e.t,p:pOpt(e),byp:e.on?0:1,bpm:S.bpm,disc:disc(e.t)}});n={in:w,out:w,w};const nn=n;w.port.onmessage=ev=>{if(ev.data&&ev.data.m)nn.m=ev.data.m}}
    n.t=e.t;n.tg=tg;n.ls=ls;NODES.set(e.id,n);return n}
  /* (v534) Split: its lanes' effects go with the node's first values (__lanes), their knobs with every send (__sub) */
  const lsig=e=>Array.isArray(e.lanes)?e.lanes.map(L=>(L||[]).map(x=>x.id+x.t).join(';')).join('|'):'';
  const LANE_OK=t=>!!DEFS[t]&&!DEFS[t].nat&&DEFS[t].cat!=='mst'&&!DEFS[t].split;
  const lanesOf=e=>{if(!Array.isArray(e.lanes))e.lanes=[[],[],[]];while(e.lanes.length<3)e.lanes.push([]);return e.lanes};
  const pOpt=e=>{const p=Object.assign({},e.p);if(DEFS[e.t]&&DEFS[e.t].split)p.__lanes=lanesOf(e).map(L=>L.filter(x=>x&&LANE_OK(x.t)).slice(0,4).map(x=>({t:DEFS[x.t].type||x.t,on:x.on?1:0,p:Object.assign({},x.p),disc:disc(x.t)})));return p};
  const subOf=e=>lanesOf(e).map(L=>L.filter(x=>x&&LANE_OK(x.t)).slice(0,4).map(x=>({p:Object.assign({},x.p),on:x.on?1:0})));
  function kill(n){try{n.in.disconnect()}catch(e){globalThis.__el&&globalThis.__el(e)}try{n.out.disconnect()}catch(e){globalThis.__el&&globalThis.__el(e)}if(n.w)try{n.w.port.postMessage({kill:1})}catch(e){globalThis.__el&&globalThis.__el(e)}}
  /* every rack: the master's (S.master.rack, before the mastering EQ) and one per mixer channel (tfx[id].rack, inside the channel
     strip between its make-up gain and its pump / fader, like inserts on a desk). A rack that was never used leaves the wiring
     exactly as it was. */
  /* (v435) 'l:0'..'l:3': each loop slot's own channel (118 loopCh), saved in S.tfx['@lp1'..'@lp4'].rack */
  const TG=()=>['m',...TRACKS.map(t=>'c:'+t.id),'b:lp','l:0','l:1','l:2','l:3','b:or','o:0','o:1','o:2','o:3','o:4','o:5','o:6','o:7','b:ch'];   /* (v482) 'b:ch': the chop module (S.tfx['@ch'].rack, 256zq) */
  /* (v468) 'b:or': Orbit's bus (S.tfx['@or'].rack, after its mute) · 'o:0'..'o:7': each Orbit sound's own channel (S.tfx['@or1'..'@or8'].rack), piece 233b */
  const orK=tg=>/^o:[0-7]$/.test(tg)?+tg[2]:-1;
  const lpK=tg=>/^l:[0-3]$/.test(tg)?+tg[2]:-1;
  const arrOf=tg=>{if(tg==='m')return R();const F=tfxOf(tg==='b:ch'?'@ch':tg==='b:lp'?'@lp':lpK(tg)>=0?'@lp'+(lpK(tg)+1):tg==='b:or'?'@or':orK(tg)>=0?'@or'+(orK(tg)+1):tg.slice(2));if(!Array.isArray(F.rack))F.rack=[];return F.rack};
  const ioOf=tg=>{if(!ctx||!A.mst)return null;if(tg==='m')return A.mst.fxIn?[A.mst.fxIn,A.mst.fxOut]:null;if(tg==='b:lp')return [loopOut(),loopPost()];if(lpK(tg)>=0){const c=loopCh(lpK(tg));return [c.in,c.post]}if(tg==='b:or'||orK(tg)>=0)return window.__orbx?__orbx.io(tg):null;if(tg==='b:ch')return window.__chp?__chp.io():null;const i=TRACKS.findIndex(t=>'c:'+t.id===tg),c=A.ch&&A.ch[i];return c&&c.mk&&c.pg?[c.mk,c.pg]:null};
  const sk=tg=>arrOf(tg).map(e=>e.id+e.t+(Array.isArray(e.lanes)?'['+e.lanes.map(L=>(L||[]).map(x=>x.id+x.t).join(';')).join('|')+']':'')).join(','),lastS={};
  function rebuild(tg){if(tg==null){TG().forEach(rebuild);return}const io=ioOf(tg);if(!io)return;loadW();const rack=arrOf(tg),[I,O]=io;
    const ids=new Set(rack.map(e=>e.id));for(const [id,n] of NODES)if(n.tg===tg&&!ids.has(id)){kill(n);NODES.delete(id)}
    if(!rack.length&&!lastS[tg]){lastS[tg]='';return}
    try{I.disconnect()}catch(e){globalThis.__el&&globalThis.__el(e)}NODES.forEach(n=>{if(n.tg===tg)try{n.out.disconnect()}catch(e){globalThis.__el&&globalThis.__el(e)}});
    let prev=I;rack.forEach(e=>{const n=nodeFor(e,tg);if(!n)return;prev.connect(n.in);prev=n.out;sendP(e)});prev.connect(O);lastS[tg]=sk(tg)}
  function sendP(e){const n=NODES.get(e.id);if(!n)return;if(n.nat){natSet(n,e);return}n.w.port.postMessage({p:DEFS[e.t]&&DEFS[e.t].split?Object.assign({},e.p,{__sub:subOf(e)}):e.p,byp:e.on?0:1,bpm:S.bpm})}
  let lastBpm=0;
  {const _m=applyMastering;applyMastering=function(){const r=_m.apply(this,arguments);try{if(ctx&&A.mst&&A.mst.fxIn){if(!NODES.size&&TG().some(t=>arrOf(t).length))rebuild();if(S.bpm!==lastBpm){lastBpm=S.bpm;NODES.forEach(n=>{if(n.w)n.w.port.postMessage({bpm:S.bpm})})}}}catch(e){globalThis.__el&&globalThis.__el(e)}return r}}
  /* (v349) for the master fx modulation (256d): the master rack, its definitions, and sending knob values without saving them */
  window.__mrack={DEFS,list:()=>R(),sendP,meter:id=>{const n=NODES.get(id);return n&&n.m||null},send:(e,p)=>{const n=NODES.get(e.id);if(!n)return;if(n.nat){natSet(n,Object.assign({},e,{p}));return}n.w.port.postMessage({p})}};
  /* (v478) an effect an idea put there (auto: butter on the drums 199, the layers' chains 256zm) that is changed by hand is the user's from then on */
  const changed=(e,struct,tg)=>{tg=tg||'m';if(e&&!struct&&e.auto)delete e.auto;if(struct||sk(tg)!==lastS[tg])rebuild(tg);else if(e)sendP(e);save();paint()};
  /* ---------- value formatting / mapping ---------- */
  const fmt=(q,v)=>{if(q.vow){const r=Math.max(0,Math.min(4,Math.round(v)));return {n:'aeiou'[r]+(Math.abs(v-r)>.08?(v>r?'→':'←')+'aeiou'[Math.max(0,Math.min(4,v>r?r+1:r-1))]:''),u:''}}if(q.opts)return {n:q.opts[Math.round(v)]||'–',u:''};if(q.u==='dj'){if(v<=-.99)return {n:'kill',u:''};const d=v<0?-40*v*v:6*v;return {n:(Math.abs(d)<.05?0:d).toFixed(1),u:'dB'}}if(q.u==='%')return {n:String(Math.round(v*100)),u:'%'};
    if(q.u==='s'&&v<1)return {n:String(Math.round(v*1000)),u:'ms'};if(q.u==='Hz'&&v>=1000)return {n:(v/1000).toFixed(v>=10000?1:2).replace(/\.?0+$/,''),u:'kHz'};
    if(q.int)return {n:String(Math.round(v)),u:q.u||''};return {n:v<10?v.toFixed(2).replace(/0$/,''):v<100?v.toFixed(1):String(Math.round(v)),u:q.u||''}};
  const toN=(q,v)=>q.log?Math.log(v/q.min)/Math.log(q.max/q.min):(v-q.min)/(q.max-q.min);
  const fromN=(q,u)=>{u=Math.max(0,Math.min(1,u));let v=q.log?q.min*Math.pow(q.max/q.min,u):q.min+u*(q.max-q.min);if(q.opts||q.int){v=Math.round(v);if(q.step)v=q.min+Math.round((v-q.min)/q.step)*q.step}return v};
  const visPs=e=>DEFS[e.t].ps.filter(q=>!(q.hideIf&&q.hideIf(e.p)));
  /* ---------- tiles next to the classic four ---------- */
  const ICON={mod:'<path d="M2 9c2-5 4-5 6 0s4 5 6 0"/>',verb:'<path d="M3 14a6 6 0 0 1 12 0M5.6 14a3.4 3.4 0 0 1 6.8 0"/>',dly:'<circle cx="5" cy="9" r="3"/><circle cx="10.5" cy="9" r="2"/><circle cx="14.5" cy="9" r="1.2"/>',drv:'<path d="M2 12h3l2-6 3 8 2-5h4"/>',chr:'<circle cx="4" cy="6" r="1.3"/><circle cx="9" cy="11" r="1.6"/><circle cx="14" cy="7" r="1.1"/><path d="M2 15h14"/>',flt:'<path d="M2 6h7c3 0 4 2 5 6l2 2"/>'};
  const sel={};let tiles=new Map();
  const addTile=document.createElement('div');addTile.className='ptile rk-add';addTile.innerHTML='<div class="rk-plus">+</div><div class="nm">effect</div>';addTile.title='Add an effect';
  addTile.onclick=()=>openWin(true);
  function paintTiles(){const rack=R();
    for(const [id,t] of tiles)if(!rack.find(e=>e.id===id)){t.remove();tiles.delete(id)}
    rack.forEach(e=>{let t=tiles.get(e.id);const d=DEFS[e.t];if(!t){t=document.createElement('div');t.className='ptile rk';tiles.set(e.id,t);
        t.innerHTML=`<div class="ptl-h"><svg class="ic" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.4">${ICON[d.cat]}</svg><div class="nm">${d.n}<br>${CAT[d.cat].n[0].toUpperCase()+CAT[d.cat].n.slice(1)}</div></div>
          <button class="pedit" aria-label="Change parameter"><svg viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.2"><path d="M9.5 2.5l2 2L5 11H3V9z"/></svg></button>
          <div class="pfoot"><div><div class="pcap"></div><div class="pnum" title="Drag up / down"><span></span><sup></sup></div></div><button class="pact"><svg viewBox="0 0 10 10" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M2 5.2l2 2 4-4.4"/></svg><span>active</span></button></div>`;
        t.style.setProperty('--pc',CAT[d.cat].c);
        t.querySelector('.pedit').onclick=ev=>{ev.stopPropagation();const ps=visPs(e);sel[e.id]=((sel[e.id]||0)+1)%ps.length;paintTiles()};
        t.querySelector('.pact').onclick=ev=>{ev.stopPropagation();initAudio();e.on=e.on?0:1;changed(e);toast(d.n+(e.on?' active':' bypass'))};
        t.querySelector('.ptl-h').ondblclick=()=>openWin(false,e.id);t.querySelector('.ptl-h').title='Double-click: every knob';
        const num=t.querySelector('.pnum');let y0=0,u0=0,dn=false;
        num.addEventListener('pointerdown',ev=>{ev.preventDefault();ev.stopPropagation();const ps=visPs(e),q=ps[(sel[e.id]||0)%ps.length];dn=true;y0=ev.clientY;u0=toN(q,e.p[q.k]);try{num.setPointerCapture(ev.pointerId)}catch(_){globalThis.__el&&globalThis.__el(_)}});
        num.addEventListener('pointermove',ev=>{if(!dn)return;const ps=visPs(e),q=ps[(sel[e.id]||0)%ps.length];e.p[q.k]=fromN(q,u0+(y0-ev.clientY)*(ev.shiftKey?.25:1)/(q.opts?40:200));sendP(e);paintTiles()});
        const up=()=>{if(dn){dn=false;save();paintWin()}};num.addEventListener('pointerup',up);num.addEventListener('pointercancel',up)}
      const ps=visPs(e),i=(sel[e.id]||0)%ps.length,q=ps[i],f=fmt(q,e.p[q.k]);t.classList.toggle('off',!e.on);t.querySelector('.pact span').textContent=e.on?'active':'bypass';
      t.querySelector('.pnum span').textContent=f.n;t.querySelector('.pnum sup').textContent=f.u;t.querySelector('.pcap').textContent=q.l+' · '+(i+1)+'/'+ps.length});
    addTile.hidden=rack.length>=MAX;
    /* only move tiles when the order really changed: moving an element while it is being dragged drops the drag */
    const want=[...rack.map(e=>tiles.get(e.id)),addTile],have=[...grid.children].filter(x=>x.classList.contains('rk')||x===addTile);
    if(want.length!==have.length||want.some((x,i)=>x!==have[i]))want.forEach(x=>grid.appendChild(x))}
  /* (v523) the effect cards of one target, built the same wherever they show: the fx window, and the synth screen (256zzc).
     after(full): repaint the place they are in (a card added, moved or taken away rebuilds it; on / bypass only updates). */
  function cardsInto(box,tg,rack,after){
  if(rack.length&&window.__perf)try{box.appendChild(__perf.card(tg,after))}catch(err){globalThis.__el&&globalThis.__el(err)}   /* (v536) PERFORM first in every chain (256zzi) */
  rack.forEach((e,i)=>{const d=DEFS[e.t],card=document.createElement('div');card.className='rk-card';card.dataset.id=e.id;card.style.setProperty('--cc',CAT[d.cat].c);
        card.innerHTML=`<div class="rk-ch"><span class="rk-n"><b>${d.n}</b></span><small class="rk-cg">${CAT[d.cat].n}</small><button class="rk-b rk-pt" data-a="p" title="Pattern: the effect plays in steps">▦</button><button class="rk-b rk-lnk" data-a="k" title="Link: let another channel move this effect">⟜</button><button class="rk-b" data-a="l" title="Move left">◀</button><button class="rk-b" data-a="r" title="Move right">▶</button><button class="rk-b" data-a="x" title="Ta bort">✕</button></div><button class="rk-on"></button><div class="rk-k knobs"></div>`;
        const kb=card.querySelector('.rk-k');
        d.ps.forEach(q=>{if(q.hideIf&&q.hideIf(e.p))return;
          /* (v401) an off / on choice (delta, listen) is a button, not a knob */
          if(q.opts&&q.opts.length===2&&q.opts[0]==='off'){const b=document.createElement('button');b.className='rk-tgl'+(e.p[q.k]?' on':'');b.textContent=q.l;b.title=q.k==='delta'?'Hear only what it takes away':'Hear only the band';b.onclick=()=>{e.p[q.k]=e.p[q.k]?0:1;b.classList.toggle('on',!!e.p[q.k]);changed(e,false,tg)};kb.appendChild(b);return}
          const k=__dknob(kb,{light:q.k==='mix',label:d.split&&/^l[0-2]$/.test(q.k)?LANE_N[Math.max(0,Math.min(3,Math.round(e.p.mode||0)))][+q.k[1]]+' level':q.l,min:0,max:1,def:toN(q,q.def),fmt:u=>{const f=fmt(q,fromN(q,u));return f.n+(f.u&&f.u!=='%'?' '+f.u:f.u)},get:()=>toN(q,e.p[q.k]),set:u=>{const v=fromN(q,u);if(v===e.p[q.k])return;e.p[q.k]=v;sendP(e);paintTiles();clearTimeout(card._t);const later=()=>{if(box.querySelector('.dk.active')){card._t=setTimeout(later,200);return}save();if(q.k==='sync'||(d.split&&q.k==='mode'))after(true)};card._t=setTimeout(later,300)}});k.classList.add('rk-kn')});
        card.querySelector('.rk-on').onclick=()=>{e.on=e.on?0:1;changed(e,false,tg);after(false)};
        card.querySelectorAll('.rk-b').forEach(b=>b.onclick=()=>{const a=b.dataset.a,r=arrOf(tg),j=r.indexOf(e);if(a==='k'){if(window.__links)__links.newFor(tg,e.id);return}if(a==='p'){if(window.__links)__links.togglePat(tg,e.id);after(true);return}if(a==='x'){r.splice(j,1);changed(null,true,tg);after(true);return}const k2=a==='l'?j-1:j+1;if(k2<0||k2>=r.length)return;[r[j],r[k2]]=[r[k2],r[j]];changed(null,true,tg);after(true)});
        try{window.__links&&__links.patStrip(card,tg,e)}catch(err){globalThis.__el&&globalThis.__el(err)}
        if(d.split)try{laneUI(card,e,tg,after,box)}catch(err){globalThis.__el&&globalThis.__el(err)}
        if(window.__rkView)try{window.__rkView(card,e,tg,()=>changed(e,false,tg))}catch(err){globalThis.__el&&globalThis.__el(err)}
        box.appendChild(card)});
  }
  /* (v534) Split's lanes on its card: one row per lane (its name, its effects as chips, + to add one); a chip opens its knobs
     below. A chip's knobs reach the node through the Split's own send (__sub); adding, removing or moving an effect in a lane
     makes a new node (the lanes are fixed in a node), as adding an effect to the rack does. */
  const LANE_N=[['low','mid','high'],['attack','body'],['mid','side'],['A','B','C']],OPEN={};
  function laneUI(card,e,tg,after,box){const L=lanesOf(e),md=Math.max(0,Math.min(3,Math.round(e.p.mode||0))),nl=md===1||md===2?2:3,wrap=document.createElement('div');wrap.className='rk-lanes';card.classList.add('rk-split');
    for(let j=0;j<nl;j++){const row=document.createElement('div');row.className='rk-lane';row.innerHTML=`<span class="rk-ln">${LANE_N[md][j]}</span><div class="rk-lfx"></div><button class="rk-ladd" title="Add an effect to this lane">+</button>`;
      const fx=row.querySelector('.rk-lfx');(L[j]||[]).forEach((x,k)=>{if(!DEFS[x.t])return;const c=document.createElement('button');const op=OPEN[e.id]&&OPEN[e.id].j===j&&OPEN[e.id].k===k;c.className='rk-chip'+(x.on?' on':'')+(op?' open':'');c.style.setProperty('--cc',CAT[DEFS[x.t].cat].c);
        c.innerHTML=`<i></i>${DEFS[x.t].n}<b title="Remove">✕</b>`;c.onclick=ev=>{if(ev.target.tagName==='B'){L[j].splice(k,1);delete OPEN[e.id];changed(e,true,tg);after(true);return}if(ev.target.tagName==='I'){x.on=x.on?0:1;sendP(e);save();after(true);return}OPEN[e.id]=op?null:{j,k};after(true)};fx.appendChild(c)});
      if(!(L[j]||[]).length){const em=document.createElement('span');em.className='rk-lem';em.textContent=md===0&&j===0?'clean':'dry';fx.appendChild(em)}
      const add=row.querySelector('.rk-ladd');add.hidden=(L[j]||[]).length>=4;add.onclick=ev=>{ev.stopPropagation();let m=card.querySelector('.rk-lmenu');if(m){m.remove();return}m=document.createElement('div');m.className='rk-lmenu';
        m.innerHTML=Object.keys(CAT).filter(cg=>ORDER.some(t=>DEFS[t].cat===cg&&LANE_OK(t))).map(cg=>`<div class="rk-cat" style="--cc:${CAT[cg].c}"><b>${CAT[cg].n}</b>${ORDER.filter(t=>DEFS[t].cat===cg&&LANE_OK(t)).map(t=>`<button data-t="${t}">${DEFS[t].n}</button>`).join('')}</div>`).join('');
        m.onclick=ev2=>{const b=ev2.target.closest('button[data-t]');if(!b)return;initAudio();const t=b.dataset.t;L[j].push({id:uid(),t,on:1,p:defP(t)});OPEN[e.id]={j,k:L[j].length-1};changed(e,true,tg);after(true)};row.after(m)};
      wrap.appendChild(row)}
    const o=OPEN[e.id],x=o&&L[o.j]&&L[o.j][o.k];
    if(x&&DEFS[x.t]){const kp=document.createElement('div');kp.className='rk-lk';kp.innerHTML=`<div class="rk-lkh"><b>${DEFS[x.t].n}</b><small>${LANE_N[md][o.j]||''}</small><button class="rk-b" data-a="l" title="Earlier in the lane">◀</button><button class="rk-b" data-a="r" title="Later in the lane">▶</button></div><div class="rk-k knobs"></div>`;
      kp.querySelectorAll('.rk-b').forEach(b=>b.onclick=()=>{const A3=L[o.j],k2=b.dataset.a==='l'?o.k-1:o.k+1;if(k2<0||k2>=A3.length)return;[A3[o.k],A3[k2]]=[A3[k2],A3[o.k]];OPEN[e.id]={j:o.j,k:k2};changed(e,true,tg);after(true)});
      const kb=kp.querySelector('.rk-k');DEFS[x.t].ps.forEach(q=>{if(q.hideIf&&q.hideIf(x.p))return;
        const k=__dknob(kb,{light:q.k==='mix',label:q.l,min:0,max:1,def:toN(q,q.def),fmt:u=>{const f=fmt(q,fromN(q,u));return f.n+(f.u&&f.u!=='%'?' '+f.u:f.u)},get:()=>toN(q,x.p[q.k]),set:u=>{const v=fromN(q,u);if(v===x.p[q.k])return;x.p[q.k]=v;sendP(e);clearTimeout(kp._t);const later=()=>{if(box.querySelector('.dk.active')){kp._t=setTimeout(later,200);return}save();if(q.k==='sync'||q.k==='mode')after(true)};kp._t=setTimeout(later,300)}});k.classList.add('rk-kn')});
      wrap.appendChild(kp)}
    card.appendChild(wrap)}
  function cardState(box,rack){box.querySelectorAll('.rk-card').forEach(card=>{const e=rack.find(x=>x.id===card.dataset.id);if(!e)return;card.classList.toggle('off',!e.on);const b=card.querySelector('.rk-on');b.textContent=e.on?'on':'bypass';b.classList.toggle('on',!!e.on)})}
  /* ---------- the fx tab in the mastering window ---------- */
  let pane=null,lib=null,chainEl=null,tgEl=null,libOpen=false,curT='m';
  const tgName=tg=>tg==='m'?'master':tg==='b:ch'?'chop':tg==='b:lp'?'loops':lpK(tg)>=0?'loop '+(lpK(tg)+1):tg==='b:or'?'orbit':orK(tg)>=0?'orbit · '+(window.__orbx?__orbx.name(orK(tg)):'').toLowerCase():(TRACKS.find(t=>'c:'+t.id===tg)||{name:'?'}).name.toLowerCase();
  if(window.__pqOv){pane=__pqOv.addTab('fx','fx',()=>paintWin(true));
    pane.innerHTML='<div class="rk-tg"></div><div class="rk-chain"></div><div class="rk-lib" hidden></div>';chainEl=pane.querySelector('.rk-chain');lib=pane.querySelector('.rk-lib');tgEl=pane.querySelector('.rk-tg');
    tgEl.addEventListener('click',ev=>{const b=ev.target.closest('button[data-tg]');if(!b)return;curT=b.dataset.tg;libOpen=!arrOf(curT).length;paintWin(true)});
    lib.innerHTML=libHTML();
    lib.addEventListener('click',ev=>{const ch=ev.target.closest('button[data-chain]');if(ch){if(addChain(curT,+ch.dataset.chain)){libOpen=false;paintWin(true)}return}const b=ev.target.closest('button[data-t]');if(!b)return;const A2=arrOf(curT);if(A2.length>=MAX){toast('Max '+MAX+' effects');return}initAudio();const t=b.dataset.t,e={id:uid(),t,on:1,p:defP(t)};A2.push(e);libOpen=false;changed(e,true,curT);paintWin(true);toast(DEFS[t].n+' · '+tgName(curT))})}
  /* (v390) the mixer's insert slots and their knobs use the rack directly */
  /* (v523) add an effect to a target from elsewhere (the synth screen's "+ add effect") */
  const addFx=(tg,t)=>{const A2=arrOf(tg);if(A2.length>=MAX){toast('Max '+MAX+' effects');return null}initAudio();const e={id:uid(),t,on:1,p:defP(t)};A2.push(e);changed(e,true,tg);toast(DEFS[t].n+' · '+tgName(tg));return e};
  window.__rk={arrOf,DEFS,CAT,ORDER,MAX,CHAINS,addChain,libHTML,LANE_OK,changed,fmt,rebuild,openWin:(...a)=>openWin(...a),cardsInto,cardState,addFx,paint:()=>{try{paint()}catch(e){globalThis.__el&&globalThis.__el(e)}}};
  function openWin(withLib,focus,tg){if(!window.__pqOv)return;curT=tg||'m';libOpen=!!withLib||!arrOf(curT).length;__pqOv.open('fx');paintWin(true);if(focus){const c=chainEl.querySelector(`[data-id="${focus}"]`);if(c)c.scrollIntoView({inline:'center',block:'nearest'})}}
  function paintWin(full){if(!pane||pane.hidden)return;const rack=arrOf(curT),tg=curT;
    const lpOn=(Array.isArray(S.loops)&&S.loops.some(l=>l&&(l.id||l.sid||l.name)))||arrOf('b:lp').length||curT==='b:lp';
    if(full)tgEl.innerHTML=['m',...(window.trkList?trkList():TRACKS.map((_,i)=>i)).map(i=>'c:'+TRACKS[i].id),...(lpOn?['b:lp']:[]),...[0,1,2,3].filter(k=>(S.loops&&S.loops[k]&&S.loops[k].sid)||arrOf('l:'+k).length||curT==='l:'+k).map(k=>'l:'+k),...(()=>{const on=!!(window.__orbx&&__orbx.active());return ['b:or',...[0,1,2,3,4,5,6,7].map(c=>'o:'+c)].filter(t=>on||arrOf(t).length||curT===t)})(),...((window.__chp&&__chp.active())||arrOf('b:ch').length||curT==='b:ch'?['b:ch']:[])].map(t=>{const n=arrOf(t).length;return `<button data-tg="${t}" class="${t===curT?'on':''}${n?' has':''}">${tgName(t)}${n?`<sup>${n}</sup>`:''}</button>`}).join('');
    if(full){chainEl.innerHTML='';cardsInto(chainEl,tg,rack,f=>paintWin(f));
      const add=document.createElement('button');add.className='rk-addc';add.innerHTML='<b>+</b><span>add effect</span>';add.hidden=rack.length>=MAX;add.onclick=()=>{libOpen=!libOpen;paintWin()};chainEl.appendChild(add);
      if(!rack.length){const em=document.createElement('div');em.className='rk-empty';em.textContent=(tg==='m'?'Master':tgName(tg))+' · no effects yet · pick one below';chainEl.prepend(em)}}
    cardState(chainEl,rack);
    lib.hidden=!libOpen}
  function paint(){paintTiles();paintWin();paintStrips()}
  /* the mixer: an fx button on every channel strip (how many inserts it has; lit when it has any) */
  function addStripBtns(){if(typeof MXS==='undefined')return;TRACKS.forEach((t,i)=>{const X=MXS[i];if(!X||!X.el||X.el.querySelector('.fxb'))return;const b=document.createElement('button');b.className='fxb';b.title='Insert effects on '+t.name.toLowerCase();
      b.onclick=ev=>{ev.stopPropagation();openWin(false,null,'c:'+t.id)};const lab=X.el.querySelector('.mlab');X.el.insertBefore(b,lab||null)});
    /* the other strips (Starter, buses, master) get an empty space of the same height, so every fader lines up */
    setTimeout(()=>mxEl.querySelectorAll('.ms').forEach(el=>{if(el.querySelector('.fxb'))return;const sp=document.createElement('span');sp.className='fxb fxb-sp';sp.setAttribute('aria-hidden','true');el.insertBefore(sp,el.querySelector('.mlab')||null)}),0);paintStrips()}
  /* (v426) the loops card: an fx button for the loops' own rack (target 'b:lp'), lit with how many effects it has */
  {const f=document.querySelector('.card.loops .lps-f'),lb=f&&f.querySelector('#loopLib');if(f&&!f.querySelector('.lp-fx')){const b=document.createElement('button');b.className='lp-fx';b.textContent='fx';b.title='Effects on the loops';
    b.onclick=ev=>{ev.stopPropagation();openWin(false,null,'b:lp')};f.insertBefore(b,lb||null)}}
  function paintLpFx(){const b=document.querySelector('.card.loops .lp-fx');if(!b)return;const n=arrOf('b:lp').length,t=n?'fx '+n:'fx';if(b.textContent!==t)b.textContent=t;b.classList.toggle('on',n>0)}
  function paintStrips(){paintLpFx();if(typeof MXS==='undefined')return;TRACKS.forEach((t,i)=>{const b=MXS[i]&&MXS[i].el&&MXS[i].el.querySelector('.fxb');if(!b)return;const r=arrOf('c:'+t.id),n=r.length,txt=n?'fx '+n:'fx';if(b.textContent!==txt)b.textContent=txt;b.classList.toggle('has',n>0);b.classList.toggle('act',r.some(e=>e.on))})}
  {const _b=buildMixer;buildMixer=function(){_b.apply(this,arguments);addStripBtns()}}addStripBtns();
  /* keep in step: project loads, undo, and the audio starting */
  /* keep in step with project loads and undo. The window's cards are only rebuilt when effects are added, removed or moved;
     a value that changed (a knob being turned) only repaints, so the knob in your hand is never replaced mid-drag */
  const lastK={},lastW={};setInterval(()=>{let any=false,struct=false;TG().forEach(tg=>{const k=JSON.stringify(arrOf(tg));if(k===lastK[tg])return;lastK[tg]=k;any=true;
      const s2=sk(tg);if(s2!==lastW[tg]){lastW[tg]=s2;struct=true}
      if(ctx&&A.mst){if(s2!==(lastS[tg]||''))rebuild(tg);else arrOf(tg).forEach(sendP)}});
    if(any){paintTiles();paintStrips();if(struct)paintWin(true);else{paintWin();if(pane&&!pane.hidden&&!pane.querySelector('.dk.active'))pane.querySelectorAll('.rk-card .dk').forEach(k=>k.refresh&&k.refresh())}}
    if(ctx&&A.mst&&!NODES.size&&TG().some(t=>arrOf(t).length))rebuild();if(ctx&&!ready)loadW()},400);
  paintTiles();
  const st=document.createElement('style');st.textContent=`
.ptile.rk .ptl-h{cursor:default}
.card.master.mx2 .m2-fx .ptiles{grid-template-columns:repeat(auto-fill,minmax(150px,1fr))!important}
.card.master.mx2 .m2-fx .ptiles>.ptile{justify-self:stretch;width:auto;min-width:0;box-sizing:border-box}
.card.master.mx2 .m2-fx .ptiles>.ptile:not(.rk-add)>:is(.ptl-h,.pfoot){align-self:stretch}
.ptile.rk-add{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;cursor:pointer;opacity:.7;box-shadow:inset 0 0 0 1px rgba(255,255,255,.14)!important;background:transparent!important;min-height:0!important}
.ptile.rk-add:hover{opacity:1}.ptile.rk-add[hidden]{display:none}
.rk-plus{font:300 26px/1 var(--f-linje,inherit)}.ptile.rk-add .nm{font:400 10px var(--f-mono)!important}
.rk-tg{display:flex;flex-wrap:wrap;gap:4px}
.rk-tg button{font:500 10px var(--f-mono);letter-spacing:.04em;padding:4px 10px;border:0;border-radius:var(--dk-r2,4px);background:transparent;box-shadow:inset 0 0 0 1px rgba(255,255,255,.12);color:inherit;opacity:.55;cursor:pointer}
.rk-tg button.has{opacity:.85}.rk-tg button.on{opacity:1;background:#ECEAE3;color:#111211;box-shadow:none}.rk-tg sup{font-size:8px;margin-left:3px}
.mixer .ms .fxb{font:500 8.5px var(--f-mono)!important;letter-spacing:.04em;height:16px;margin:2px 4px 0;padding:0!important;border:0;border-radius:var(--dk-r2,3px);background:transparent;box-shadow:inset 0 0 0 1px rgba(255,255,255,.14);color:inherit;opacity:.5;cursor:pointer}
.mixer .ms .fxb.fxb-sp{display:block;visibility:hidden;pointer-events:none}
.mixer .ms .fxb:hover{opacity:.9}.mixer .ms .fxb.has{opacity:.85}.mixer .ms .fxb.act{background:#ECEAE3;color:#111211;box-shadow:none;opacity:1}
body.look-studio .mixer .ms .fxb,.daw .mixer .ms .fxb{border-radius:0;box-shadow:inset 0 0 0 1px var(--dk-line,rgba(255,255,255,.14))}
.pq-ov.dots .rk-tg button.on{background:#ECEAE3}
.rk-chain{display:flex;gap:8px;overflow-x:auto;padding-bottom:4px;min-height:210px;align-items:stretch;scrollbar-width:thin}
.rk-card{flex:0 0 auto;min-width:240px;max-width:360px;display:flex;flex-direction:column;gap:8px;padding:10px 12px 12px;border-radius:var(--dk-r2,10px);box-shadow:inset 0 0 0 1px rgba(255,255,255,.1),inset 0 2px 0 var(--cc)}
.pq-ov.studio .rk-card{border-radius:2px;box-shadow:inset 0 0 0 1px #373738,inset 0 2px 0 var(--cc)}
.rk-card.off .rk-k{opacity:.4}
.rk-ch{display:flex;align-items:center;gap:4px}.rk-n{flex:1;display:flex;flex-direction:column}.rk-n b{font:600 12px var(--f-mono)}.rk-n small{font:9px var(--f-mono);color:var(--cc)}
.rk-b{font:10px var(--f-mono);width:22px;height:22px;border:0;border-radius:var(--dk-r2,4px);background:transparent;color:inherit;opacity:.55;cursor:pointer;box-shadow:inset 0 0 0 1px rgba(255,255,255,.12)}.rk-b:hover{opacity:1}
.rk-on{align-self:flex-start;font:500 9px var(--f-mono);letter-spacing:.06em;padding:3px 9px;border:0;border-radius:var(--dk-r2,4px);background:transparent;box-shadow:inset 0 0 0 1px rgba(255,255,255,.18);color:inherit;cursor:pointer;opacity:.7}
.rk-on.on{background:var(--cc);color:#111211;box-shadow:none;opacity:1}
.rk-k{display:grid!important;grid-template-columns:repeat(4,minmax(52px,1fr));gap:10px 6px}
.rk-addc{flex:0 0 120px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;border:0;border-radius:var(--dk-r2,10px);background:transparent;box-shadow:inset 0 0 0 1px rgba(255,255,255,.14);color:inherit;cursor:pointer;opacity:.7;font:10px var(--f-mono)}
.rk-addc b{font:300 28px/1 var(--f-linje,inherit)}.rk-addc:hover{opacity:1}.rk-addc[hidden]{display:none}
.lps-f .lp-fx{margin-left:auto;margin-right:6px}.lps-f .lp-fx.on{box-shadow:inset 0 0 0 1px currentColor}
.rk-card.rk-split{min-width:340px;max-width:560px}
.rk-lanes{display:flex;flex-direction:column;gap:6px;padding-top:4px;border-top:1px solid rgba(255,255,255,.08)}
.rk-lane{display:flex;align-items:center;gap:6px;min-height:26px}
.rk-ln{flex:0 0 52px;font:600 9px var(--f-mono);letter-spacing:.08em;text-transform:uppercase;opacity:.6}
.rk-lfx{flex:1;display:flex;flex-wrap:wrap;gap:4px;align-items:center}
.rk-lem{font:10px var(--f-mono);opacity:.35}
.rk-chip{display:inline-flex;align-items:center;gap:6px;font:500 10px var(--f-mono);padding:4px 6px 4px 7px;border:0;border-radius:var(--dk-r2,5px);background:rgba(255,255,255,.04);box-shadow:inset 0 0 0 1px rgba(255,255,255,.12);color:inherit;cursor:pointer}
.rk-chip i{width:7px;height:7px;border-radius:50%;box-shadow:inset 0 0 0 1px var(--cc)}.rk-chip.on i{background:var(--cc)}
.rk-chip b{font-weight:400;opacity:.45;font-size:9px}.rk-chip b:hover{opacity:1}
.rk-chip.open{box-shadow:inset 0 0 0 1px var(--cc)}
.rk-ladd{width:24px;height:24px;border:0;border-radius:var(--dk-r2,5px);background:transparent;box-shadow:inset 0 0 0 1px rgba(255,255,255,.14);color:inherit;cursor:pointer;opacity:.6;font:300 15px/1 var(--f-linje,inherit)}.rk-ladd:hover{opacity:1}.rk-ladd[hidden]{display:none}
.rk-lmenu{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;padding:6px 0}
.rk-lmenu .rk-cat button{padding:5px 8px;font-size:10px}
.rk-lk{display:flex;flex-direction:column;gap:6px;padding:8px;border-radius:var(--dk-r2,8px);box-shadow:inset 0 0 0 1px rgba(255,255,255,.08)}
.rk-lkh{display:flex;align-items:center;gap:4px}.rk-lkh b{font:600 11px var(--f-mono);flex:0 0 auto}.rk-lkh small{flex:1;font:9px var(--f-mono);opacity:.5;margin-left:6px;text-transform:uppercase;letter-spacing:.08em}
.pq-ov.dots .rk-chip i{box-shadow:inset 0 0 0 1px #ECEAE3}.pq-ov.dots .rk-chip.on i{background:#ECEAE3}
.rk-empty{align-self:center;font:11px var(--f-mono);opacity:.5;padding:0 12px}
.rk-lib{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:8px}
.rk-chains button{box-shadow:inset 0 0 0 1px rgba(233,197,74,.35)}.rk-lib[hidden]{display:none}
.rk-cat{display:flex;flex-direction:column;gap:4px}.rk-cat b{font:600 10px var(--f-mono);letter-spacing:.08em;color:var(--cc);padding:2px 0 4px}
.rk-cat button{font:11px var(--f-mono);text-align:left;padding:7px 10px;border:0;border-radius:var(--dk-r2,6px);background:rgba(255,255,255,.04);box-shadow:inset 0 0 0 1px rgba(255,255,255,.08);color:inherit;cursor:pointer}
.rk-cat button:hover{box-shadow:inset 0 0 0 1px var(--cc)}
@media (max-width:700px){.rk-lib{grid-template-columns:repeat(2,minmax(0,1fr))}}
.pq-ov.dots .rk-n small,.pq-ov.dots .rk-cat b{color:#ECEAE3}.pq-ov.dots .rk-k .knob{--kc:#ECEAE3!important}.pq-ov.dots .rk-cat button{box-shadow:inset 0 0 0 1px #ECEAE3}.pq-ov.dots .rk-on.on{background:#ECEAE3}`;document.head.appendChild(st);
  window.__rack={DEFS,R,arrOf,NODES:()=>NODES,rebuild,ready:()=>ready,paint,openWin}})();

