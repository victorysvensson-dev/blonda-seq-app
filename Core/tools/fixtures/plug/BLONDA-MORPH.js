/* BLONDA MORPH — evolving rhythmic autofilter for BLONDA PLUG SDK v1.
   Load as an FX module in SEQ.3. All processing is stereo, in real time.
   Style 0 Dubstep / 1 Grime / 2 Movement / 3 Pumping / 4 Garage /
         5 Trance / 6 Glitch / 7 Organic.
   Curve -1 Auto / 0 Sine / 1 Triangle / 2 Rise / 3 Fall / 4 Pump /
         5 Gate / 6 Skew / 7 Double / 8 Steps.
   Filter 0 LP / 1 BP / 2 HP / 3 Notch (continuous morph).
*/
BLONDA.module({
  name: 'BLONDA — MORPH',
  kind: 'fx',
  version: '1.0',
  author: 'BLONDA',
  params: [
    { id: 'style',    name: 'Style',       min: 0,    max: 7,     def: 0,    unit: '', options: ['Dubstep', 'Grime', 'Movement', 'Pumping', 'Garage', 'Trance', 'Glitch', 'Organic'] },
    { id: 'motion',   name: 'Motion',      min: 0,    max: 100,   def: 77,   unit: '%' },
    { id: 'evolve',   name: 'Evolve',      min: 0,    max: 100,   def: 100,  unit: '%' },
    { id: 'speed',    name: 'Speed',       min: .25,  max: 4,     def: 1,    unit: 'x' },
    { id: 'scene',    name: 'Scene beats', min: 1,    max: 4,     def: 1,    unit: 'bt' },
    { id: 'curve',    name: 'Curve',       min: -1,   max: 8,     def: -1,   unit: '', options: ['Auto', 'Sine', 'Triangle', 'Rise', 'Fall', 'Pump', 'Gate', 'Skew', 'Double', 'Steps'] },
    { id: 'cutoff',   name: 'Cutoff',      min: 80,   max: 8000,  def: 1000, unit: 'Hz' },
    { id: 'res',      name: 'Resonance',   min: 0,    max: 100,   def: 34,   unit: '%' },
    { id: 'filter',   name: 'LP/BP/HP/N',  min: 0,    max: 3,     def: 0,    unit: '' },
    { id: 'follow',   name: 'Input follow',min: -100,max: 100,   def: 26,   unit: '%' },
    { id: 'attack',   name: 'Env attack',  min: 1,    max: 120,   def: 8,    unit: 'ms' },
    { id: 'release',  name: 'Env release', min: 20,   max: 800,   def: 155,  unit: 'ms' },
    { id: 'pump',     name: 'Pump',        min: 0,    max: 100,   def: 75,   unit: '%' },
    { id: 'accent',   name: 'Accent',      min: 0,    max: 100,   def: 65,   unit: '%' },
    { id: 'stereo',   name: 'Stereo',      min: 0,    max: 100,   def: 22,   unit: '%' },
    { id: 'swing',    name: 'Swing',       min: 0,    max: 100,   def: 10,   unit: '%' },
    { id: 'smooth',   name: 'Smoothing',   min: 1,    max: 50,    def: 6,    unit: 'ms' },
    { id: 'drive',    name: 'Drive',       min: 0,    max: 24,    def: 3,    unit: 'dB' },
    { id: 'bass',     name: 'Bass keep',   min: 0,    max: 100,   def: 18,   unit: '%' },
    { id: 'sync',     name: 'Sync',        min: 0,    max: 1,     def: 1,    unit: '', options: ['Free', 'Synced'] },
    { id: 'bpm',      name: 'Free BPM',    min: 40,   max: 220,   def: 120,  unit: 'BPM' },
    { id: 'retrigger',name: 'MIDI retrig',  min: 0,    max: 1,     def: 0,    unit: '', options: ['Off', 'On'] },
    { id: 'mix',      name: 'Mix',         min: 0,    max: 100,   def: 100,  unit: '%' },
    { id: 'output',   name: 'Output',      min: -18,  max: 6,     def: 0,    unit: 'dB' }
  ],
  create(host) {
    const sr = Number.isFinite(host.sampleRate) && host.sampleRate > 1000 ? host.sampleRate : 48000;
    const TAU = 2 * Math.PI;
    const LN2 = Math.LN2;
    const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
    const frac = x => x - Math.floor(x);
    const coef = ms => -Math.expm1(-1000 / (sr * ms));
    const lerp = (a, b, t) => a + (b - a) * t;

    /* Each preset is a 16-scene phrase. Four coordinated lanes change rate,
       shape, accent and baseline; prefix sums preserve phase across scenes.
       Rates are cycles per musical beat, not per second. */
    const patterns = [
      { base: 1, shape: 6, amp: .30, bias: -.12, spread: 1,
        rate: [1,2,4,2, .5,1,3,6, 1,4,2,8, 2,1,4,.5],
        wave: [6,0,1,5, 6,7,0,5, 3,1,7,5, 6,0,8,4],
        accents: [1,.75,.9,.65, .95,.8,1,.6, 1,.8,.9,.7, .85,1,.7,.95] },
      { base: 2, shape: 5, amp: .44, bias: -.08, spread: .85,
        rate: [2,3,2,6, 1,4,3,2, 4,1.5,3,8, 2,6,1,3],
        wave: [5,3,6,8, 2,5,7,3, 5,1,8,5, 3,7,2,6],
        accents: [1,.58,.88,.72, .92,.65,1,.5, 1,.73,.6,.92, .8,.96,.65,.9] },
      { base: .5, shape: 0, amp: .09, bias: .13, spread: 1.25,
        rate: [.25,.5,.5,1, .5,.25,1,1, .5,1,.25,.5, 1,2,.5,.25],
        wave: [0,0,1,6, 0,1,2,0, 6,0,1,3, 0,7,1,0],
        accents: [.8,.95,.7,.9, .8,1,.65,.9, .9,.75,1,.7, .9,.65,.95,.8] },
      { base: 1, shape: 4, amp: 1, bias: .19, spread: .22,
        rate: [1,1,1,1, 1,1,1,2, 1,1,1,1, 1,1,2,1],
        wave: [4,4,4,4, 4,4,4,4, 4,4,4,4, 4,4,4,4],
        accents: [1,1,1,1, 1,.88,1,.82, 1,1,1,1, 1,.92,.78,1] },
      { base: 2, shape: 6, amp: .60, bias: .09, spread: .85,
        rate: [2,1,3,2, 1.5,2,4,1, 2,3,1,2, 4,2,1.5,3],
        wave: [6,4,5,2, 3,6,5,4, 6,7,4,2, 5,3,6,4],
        accents: [1,.62,.91,.72, .8,1,.65,.87, 1,.73,.9,.56, .92,.74,1,.65] },
      { base: 2, shape: 2, amp: .55, bias: .03, spread: .75,
        rate: [2,2,4,2, 2,4,4,2, 2,2,4,8, 2,4,2,1],
        wave: [2,2,5,2, 6,2,5,4, 2,6,5,5, 2,7,2,4],
        accents: [1,.85,.85,.9, 1,.9,.85,.9, 1,.85,.8,.7, 1,.9,.87,1] },
      { base: 4, shape: 8, amp: .78, bias: -.06, spread: 1.35,
        rate: [4,8,1,6, 3,2,8,4, 1,6,2,4, 8,3,1.5,2],
        wave: [8,5,3,7, 5,6,8,5, 2,5,8,7, 5,8,3,4],
        accents: [1,.5,.92,.7, .84,.9,.6,1, .8,.7,.96,.5, .92,.64,1,.8] },
      { base: .5, shape: 0, amp: .08, bias: .10, spread: 1.4,
        rate: [.25,.5,.75,.25, .5,1,.25,.5, .75,.25,.5,1, .25,.75,.5,.25],
        wave: [0,6,1,0, 2,0,1,6, 0,3,1,0, 6,0,1,0],
        accents: [.95,.7,.8,1, .7,.85,1,.67, .9,.8,.95,.75, 1,.65,.9,.8] }
    ];
    for (let j = 0; j < patterns.length; j++) {
      const p = patterns[j];
      p.prefix = new Float64Array(17);
      for (let i = 0; i < 16; i++) p.prefix[i + 1] = p.prefix[i] + p.rate[i];
    }

    // Values in 0..1. Discontinuous shapes become smooth via the motion lag.
    function shape(id, x) {
      x = frac(x);
      switch (id) {
        case 0: return .5 - .5 * Math.cos(TAU * x); // sine wobble
        case 1: return 1 - Math.abs(2 * x - 1);    // triangle
        case 2: return x;                         // upward ramp
        case 3: return 1 - x;                     // downward ramp
        case 4: return 1 - Math.exp(-4.7 * x);     // sidechain recovery
        case 5: return x < .38 ? 1 : .06;         // rhythmic gate
        case 6: {                                 // asymmetric round wobble
          const q = x < .26 ? x / .26 : (1 - x) / .74;
          return q * q * (3 - 2 * q);
        }
        case 7: return .5 - .5 * Math.cos(2 * TAU * x) * (.78 + .22 * Math.cos(TAU * x));
        case 8: return x < .125 ? .12 : x < .375 ? .95 : x < .625 ? .34 : x < .875 ? .73 : .08;
        default: return .5;
      }
    }

    // Quantise Speed to musically useful ratios (the host only provides knobs).
    const speeds = [.25, .5, .75, 1, 1.5, 2, 3, 4];
    function nearestSpeed(x) {
      let best = speeds[0], dist = Math.abs(x - best);
      for (let i = 1; i < speeds.length; i++) {
        const d = Math.abs(x - speeds[i]);
        if (d < dist) { best = speeds[i]; dist = d; }
      }
      return best;
    }

    let preset = patterns[0], motion = .77, evolve = 1, speed = 1, scene = 1, curve = -1;
    let center = Math.log(1000), res = .34, filter = 0, follow = .26;
    let envA = coef(8), envR = coef(155), pump = .75, accent = .65, stereo = .22, swing = .1;
    let lag = coef(6), drive = 3, bass = .18, sync = true, freeBpm = 120, retrigger = false, mix = 1, output = 1;
    let hostBpm = 120, playing = false, lastStep = -1, beat = 0, origin = 0, correction = 0;
    let envelope = 0, lfoL = .5, lfoR = .5, logL = center, logR = center;
    let ampL = 1, ampR = 1, zL1 = 0, zL2 = 0, zR1 = 0, zR2 = 0, lowL = 0, lowR = 0;
    let sRes = res, sType = filter, sMix = mix, sOut = output, sDrive = drive, sBass = bass;
    const knobLag = coef(12);
    const lowCoef = -Math.expm1(-TAU * 115 / sr);
    const minLog = Math.log(24), maxLog = Math.log(Math.min(18500, sr * .41));

    function setParam(id, value) {
      if (!Number.isFinite(value)) return;
      switch (id) {
        case 'style': preset = patterns[clamp(Math.round(value), 0, 7)]; break;
        case 'motion': motion = clamp(value / 100, 0, 1); break;
        case 'evolve': evolve = clamp(value / 100, 0, 1); break;
        case 'speed': speed = nearestSpeed(value); break;
        case 'scene': scene = clamp(Math.round(value), 1, 4); break;
        case 'curve': curve = clamp(Math.round(value), -1, 8); break;
        case 'cutoff': center = Math.log(clamp(value, 80, 8000)); break;
        case 'res': res = clamp(value / 100, 0, 1); break;
        case 'filter': filter = clamp(value, 0, 3); break;
        case 'follow': follow = clamp(value / 100, -1, 1); break;
        case 'attack': envA = coef(clamp(value, 1, 120)); break;
        case 'release': envR = coef(clamp(value, 20, 800)); break;
        case 'pump': pump = clamp(value / 100, 0, 1); break;
        case 'accent': accent = clamp(value / 100, 0, 1); break;
        case 'stereo': stereo = clamp(value / 100, 0, 1); break;
        case 'swing': swing = clamp(value / 100, 0, 1); break;
        case 'smooth': lag = coef(clamp(value, 1, 50)); break;
        case 'drive': drive = clamp(value, 0, 24); break;
        case 'bass': bass = clamp(value / 100, 0, 1); break;
        case 'sync': sync = value >= .5; correction = 0; break;
        case 'bpm': freeBpm = clamp(value, 40, 220); break;
        case 'retrigger': retrigger = value >= .5; break;
        case 'mix': mix = clamp(value / 100, 0, 1); break;
        case 'output': output = Math.pow(10, clamp(value, -18, 6) / 20); break;
      }
    }

    function transport(t) {
      if (!t) return;
      if (Number.isFinite(t.bpm)) hostBpm = clamp(t.bpm, 20, 320);
      const usable = Number.isFinite(t.step) && t.step >= 0;
      const active = !!t.playing;
      if (active && usable && sync) {
        const pos = t.step * .25;
        // Coarse host steps are not a sample-accurate timestamp. Only hard-lock
        // at start/seek; gently steer between updates instead of restarting LFOs.
        if (!playing || t.step < lastStep || Math.abs(pos - beat) > 1.25) {
          beat = pos;
          origin = 0;
          correction = 0;
        } else {
          const error = pos + .125 - beat;
          correction = Math.abs(error) < .14 ? 0 : clamp(error * .22, -.035, .035);
        }
      }
      if (!active || !sync) correction = 0;
      if (usable) lastStep = t.step;
      playing = active;
    }

    // Continuous LP -> BP -> HP -> notch. The notch sums HP and LP.
    function morph(lp, bp, hp, m) {
      if (m < 1) return lerp(lp, bp, m);
      if (m < 2) return lerp(bp, hp, m - 1);
      return lerp(hp, lp + hp, m - 2);
    }
    function softLimit(x) {
      if (x > .86) return .86 + .139 * Math.tanh((x - .86) / .139);
      if (x < -.86) return -.86 + .139 * Math.tanh((x + .86) / .139);
      return x;
    }

    return {
      param: setParam,
      transport,
      noteOn(note, velocity) { if (retrigger && velocity > 0) origin = beat; },
      // An FX is never gated by incoming MIDI; it continues processing on stop.
      process(inL, inR, outL, outR, n) {
        const delta = (sync ? hostBpm : freeBpm) / (60 * sr) * (1 + (sync && playing ? correction : 0));
        const phr = preset;
        const extent = motion * 4.5;
        const phaseWidth = stereo * phr.spread * .32;
        const phraseBeats = scene * 16;
        const patternCycles = phr.prefix[16] * scene;
        for (let i = 0; i < n; i++) {
          const xL = Number.isFinite(inL[i]) ? clamp(inL[i], -4, 4) : 0;
          const xR = Number.isFinite(inR[i]) ? clamp(inR[i], -4, 4) : 0;
          // Stereo-linked peak follower; positive opens the filter on transients,
          // negative closes it. Independent attack and release avoid zipper noise.
          const peak = Math.min(1, Math.max(Math.abs(xL), Math.abs(xR)));
          envelope += (peak - envelope) * (peak > envelope ? envA : envR);
          const envMotion = Math.sqrt(Math.max(0, envelope)) * follow * 3.2;

          const t = Math.max(0, beat - origin);
          const cycleIndex = Math.floor(t / phraseBeats);
          const b = t - cycleIndex * phraseBeats;
          const idx = Math.min(15, Math.floor(b / scene));
          const local = b - idx * scene;
          const half = .5 + swing * .18;
          const f = frac(local);
          const swung = Math.floor(local) + (f < half ? .5 * f / half : .5 + .5 * (f - half) / (1 - half));
          const cumulative = cycleIndex * patternCycles + phr.prefix[idx] * scene + phr.rate[idx] * swung;
          // Blend cumulative clocks, not just current rate, so rate switches
          // don't reset phase. When Evolve=0 the preset becomes a regular LFO.
          // Swing applies to the regular clock as well.
          const regular = (cycleIndex * phraseBeats + idx * scene + swung) * phr.base;
          const phase = lerp(regular, cumulative, evolve) * speed;
          const tL = phase - phaseWidth, tR = phase + phaseWidth;
          const autoL = lerp(shape(phr.shape, tL), shape(phr.wave[idx], tL), evolve);
          const autoR = lerp(shape(phr.shape, tR), shape(phr.wave[idx], tR), evolve);
          const rawL = curve < 0 ? autoL : shape(curve, tL);
          const rawR = curve < 0 ? autoR : shape(curve, tR);
          const a = lerp(1, phr.accents[idx], accent * evolve);
          const targetL = clamp(.5 + (rawL - .5) * a + phr.bias * motion, 0, 1);
          const targetR = clamp(.5 + (rawR - .5) * a + phr.bias * motion, 0, 1);
          lfoL += (targetL - lfoL) * lag;
          lfoR += (targetR - lfoR) * lag;

          const targetLogL = clamp(center + ((lfoL * 2 - 1) * extent + envMotion) * LN2, minLog, maxLog);
          const targetLogR = clamp(center + ((lfoR * 2 - 1) * extent + envMotion) * LN2, minLog, maxLog);
          logL += (targetLogL - logL) * knobLag;
          logR += (targetLogR - logR) * knobLag;
          sType += (filter - sType) * knobLag;
          sRes += (res - sRes) * knobLag;
          sMix += (mix - sMix) * knobLag;
          sOut += (output - sOut) * knobLag;
          sDrive += (drive - sDrive) * knobLag;
          sBass += (bass - sBass) * knobLag;

          const gain = Math.exp(sDrive * .11512925465);
          const driveBlend = Math.min(1, sDrive / 6);
          // Normalised, parallel saturation; 0 dB drive is clean.
          const norm = 1 / Math.tanh(gain);
          const srcL = lerp(xL, Math.tanh(xL * gain) * norm, driveBlend);
          const srcR = lerp(xR, Math.tanh(xR * gain) * norm, driveBlend);

          // Topology-preserving-transform state variable filter, stable under
          // rapid cutoff modulation. Two integrators per channel.
          const k = 1 / (.707 + 5.3 * sRes * sRes);
          const gL = Math.tan(Math.PI * Math.exp(logL) / sr);
          const hL = 1 / (1 + gL * (gL + k));
          const vL = srcL - zL2;
          const bpL = hL * (zL1 + gL * vL);
          const lpL = zL2 + gL * bpL;
          const hpL = srcL - k * bpL - lpL;
          zL1 = 2 * bpL - zL1;
          zL2 = 2 * lpL - zL2;
          const gR = Math.tan(Math.PI * Math.exp(logR) / sr);
          const hR = 1 / (1 + gR * (gR + k));
          const vR = srcR - zR2;
          const bpR = hR * (zR1 + gR * vR);
          const lpR = zR2 + gR * bpR;
          const hpR = srcR - k * bpR - lpR;
          zR1 = 2 * bpR - zR1;
          zR2 = 2 * lpR - zR2;

          const comp = 1 / (1 + .85 * sRes * sRes);
          let wetL = morph(lpL, bpL, hpL, sType) * comp;
          let wetR = morph(lpR, bpR, hpR, sType) * comp;
          // Preserve sub fundamentals using a slow parallel low-pass path.
          lowL += (srcL - lowL) * lowCoef;
          lowR += (srcR - lowR) * lowCoef;
          wetL = wetL * (1 - .20 * sBass) + lowL * .70 * sBass;
          wetR = wetR * (1 - .20 * sBass) + lowR * .70 * sBass;
          const depth = pump * phr.amp;
          ampL += ((1 - depth * (1 - rawL)) - ampL) * lag;
          ampR += ((1 - depth * (1 - rawR)) - ampR) * lag;
          outL[i] = softLimit(lerp(xL, wetL * ampL, sMix) * sOut);
          outR[i] = softLimit(lerp(xR, wetR * ampR, sMix) * sOut);
          beat += delta;
        }
        // Prevent denormal stalls when processing silence.
        if (Math.abs(zL1) < 1e-20) zL1 = 0;
        if (Math.abs(zL2) < 1e-20) zL2 = 0;
        if (Math.abs(zR1) < 1e-20) zR1 = 0;
        if (Math.abs(zR2) < 1e-20) zR2 = 0;
      }
    };
  }
});
