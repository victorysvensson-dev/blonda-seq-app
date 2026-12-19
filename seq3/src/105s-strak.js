/* ================= (v479) STRÅK: a string ensemble (a new synth engine) =================
   From BLONDA SOLAR (blonda-motor webb/atmosphere, strakVoice): per chord note two detuned saws and one an octave up, body
   formants (peaks at 520 Hz and 2.3 kHz), a lowpass that opens with the attack, a vibrato that comes in after the attack, and a
   BBD-style ensemble: three short delays, each moved by a slow and a fast LFO, spread left · middle · right. Same parameters and
   ranges as in SOLAR (attack, release, bright, ens, vib, oct, body), so a sound can be moved between the two.
   One difference, on purpose: in SOLAR the ensemble is shared by everything on the output; here every chord has its own (its
   LFOs start with the chord). That makes the web voice and the app's C++ voice (Core engines.cpp, Eng::Strak) the same graph,
   node for node, so they can be measured against each other.
   Thought through before building:
   - a normal engine: ENG / ENG_ORDER / melVoice (105), defaults in DEFS.eng (102), the full synth's sections (188), presets in
     the preset browser (189, STRAK_PRE below), the keyboard's release and ADSR strip (140, 235), modulation per engine (187,
     the app: S.mods slot 15) – so saving, undo, MIDI, automation and the mixer need nothing new.
   - ideas: it can play the air layer (198 BIG.luft, with these presets), an octave over the Starter's pad like Super Pad.
   - an older app build that meets 'strak' in a project plays that track with Analog (its engine list ends before it); the
     project is not harmed and plays right again in a build that has it.
   ================= */
const STRAK_PRE=[
  ['Ensemble','pad',{}],
  ['Solina','pad',{attack:.25,release:.45,bright:.62,ens:1,vib:.1,oct:.45,body:.35}],
  ['Chamber','strings',{attack:.4,release:.4,bright:.45,ens:.3,vib:.55,oct:.1,body:.8}],
  ['Dark ensemble','pad',{attack:.6,release:.7,bright:.25,ens:.8,vib:.2,oct:0,body:.6}],
  ['Slow swell','pad',{attack:.9,release:.85,bright:.4,ens:.75,vib:.25,oct:.2,body:.5}],
  ['Glass strings','pad',{attack:.3,release:.6,bright:.8,ens:.9,vib:.15,oct:.7,body:.2}],
  ['String stab','keys',{attack:.05,release:.25,bright:.6,ens:.6,vib:0,oct:.3,body:.5}]];
function strakVoice(t,v,p,out,note,len,vc){const E=engE('strak'),att=.04+E.attack*E.attack*2.5,rel=.15+E.release*E.release*5,te=t+Math.max(att,len),end=te+rel*1.6+.2;
  /* the ensemble (this chord's own): dry + three modulated delays, panned */
  const inp=ctx.createGain(),dry=ctx.createGain(),sum=ctx.createGain();dry.gain.value=1-E.ens*.4;inp.connect(dry);dry.connect(sum);sum.connect(out);
  [0,1,2].forEach(i=>{const d=ctx.createDelay(.05),g=ctx.createGain(),pn=ctx.createStereoPanner(),l1=ctx.createOscillator(),g1=ctx.createGain(),l2=ctx.createOscillator(),g2=ctx.createGain();
    d.delayTime.value=.0062+i*.0011;g.gain.value=E.ens*.55;pn.pan.value=[-.85,0,.85][i];l1.frequency.value=.53+i*.09;g1.gain.value=.0017;l2.frequency.value=5.7+i*.47;g2.gain.value=.00021;
    l1.connect(g1);g1.connect(d.delayTime);l2.connect(g2);g2.connect(d.delayTime);l1.start(t);l2.start(t);l1.stop(end);l2.stop(end);inp.connect(d);d.connect(g);g.connect(pn);pn.connect(sum)});
  const lo=hz(note+Math.min(...vc)+p.tune),mix=ctx.createGain(),hp=bq('highpass',Math.min(130,lo*.7),.6),b1=bq('peaking',520,.9),b2=bq('peaking',2300,1.1),lp=ctx.createBiquadFilter(),g=ctx.createGain();
  b1.gain.value=2+E.body*4;b2.gain.value=1+E.body*3;lp.type='lowpass';lp.Q.value=.6;const fc=Math.min(17000,(700+E.bright*E.bright*8000)*(.6+p.tone*.8));
  liveReg({fs:[lp],cc:()=>1200*Math.log2(Math.min(17000,(700+E.bright*E.bright*8000)*(.6+p.tone*.8))),qs:[],end});   /* (v500) bright / tone bend a sounding note */
  lp.frequency.setValueAtTime(fc*.45,t);lp.frequency.linearRampToValueAtTime(fc,t+att*1.2);lp.frequency.setTargetAtTime(fc*.5,Math.max(te,t+att*1.2),rel/3);
  const lvl=v*.36/Math.sqrt(vc.length);g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(lvl,t+att);g.gain.setTargetAtTime(lvl*(E.sustain??1),t+att,adsrT(E.decay??.5)/3);/* (v504) decay · sustain */g.gain.setTargetAtTime(0,te,rel/3.5);
  const vl=ctx.createOscillator(),vg=ctx.createGain();vl.frequency.value=5.1+Math.random()*.5;vg.gain.setValueAtTime(0,t);vg.gain.linearRampToValueAtTime(E.vib*14,t+att+.6);vl.connect(vg);vl.start(t);vl.stop(end);
  vc.forEach(iv=>{const fr=hz(note+iv+p.tune);[[-1,1],[1,1],[0,2]].forEach(([dd,mult])=>{if(mult===2&&E.oct<.02)return;const o=ctx.createOscillator(),og=ctx.createGain();o.type='sawtooth';o.frequency.value=fr*mult;
    o.detune.value=dd*(5+Math.random()*4);og.gain.value=mult===2?E.oct*.3:.5;vg.connect(o.detune);o.connect(og);og.connect(mix);o.start(t);o.stop(end)})});
  chain(mix,hp,b1,b2,lp,g);g.connect(inp)}
