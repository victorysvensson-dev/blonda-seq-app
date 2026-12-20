// BLONDA · KNASTER Sync 1.0 · PLUG v1
// Open KNASTER Link on the Mac and arm Playdate before enabling sync.
// PLUG v1 sends to ALL MIDI outputs. Turn off other clock senders.
// Optional bar lock: "notes from" a track with one note on step 1 of 16.
// The first bar counts in. Lead advances the clocks to compensate for lag.
BLONDA.module({
  name: 'KNASTER Sync',
  kind: 'midi',
  version: '1.0',
  author: 'BLONDA',
  params: [
    { id: 'sync', name: 'sync', min: 0, max: 1, def: 0, options: ['off', 'on'] },
    { id: 'lock', name: 'bar lock', min: 0, max: 1, def: 0, options: ['off', 'on'] },
    { id: 'lead', name: 'bar lead', min: 0, max: 100, def: 0, unit: 'ms' }
  ],
  create(host) {
    // Time is counted in frames * BPM. A clock is always 60/24 seconds
    // times the sample rate in these units. Carry fractions between blocks.
    const sr = host.sampleRate;
    const period = sr * 2.5;
    const bar = period * 96;
    const stale = sr * 1.25;
    const earlyNote = sr * 0.35;
    let enabled = false, lock = false, lead = 0;
    let playing = false, running = false, bpm = 120;
    let warmup = 0, age = 0, markerAge = -1;
    let left = 0, pulse = 0, correction = 0;

    function stop() {
      if (running) host.midiOut(0xfc, 0, 0);
      running = false;
      markerAge = -1;
      left = pulse = correction = 0;
    }

    function reset() {
      playing = false;
      stop();
    }

    return {
      param(id, v) {
        if (!Number.isFinite(v)) return;
        if (id === 'sync' && enabled !== (v >= 0.5)) {
          enabled = v >= 0.5;
          stop();
          if (enabled) {
            // The first message opens MIDI asynchronously in PLUG v1.
            // Link ignores a timing clock received before Start.
            host.midiOut(0xf8, 0, 0);
            warmup = sr * 0.08;
          }
        } else if (id === 'lock' && lock !== (v >= 0.5)) {
          lock = v >= 0.5;
          stop();
        } else if (id === 'lead') {
          lead = Math.round(Math.max(0, Math.min(100, v))) * sr / 1000;
        }
      },

      transport(t) {
        age = 0;
        if (!t.playing || !(t.bpm >= 35 && t.bpm <= 305)) {
          reset();
          return;
        }
        // A transport poll is not a beat boundary. Never restart on a
        // repeated poll, a pattern change or an ordinary BPM adjustment.
        if (lock && !running && markerAge >= 0) {
          left += lead * (bpm - t.bpm);
          if (!playing) left = bar - (markerAge + lead) * t.bpm;
        }
        bpm = t.bpm;
        playing = true;
      },

      noteOn(note, velocity) {
        if (!enabled || !lock || !(velocity > 0)) return;
        if (markerAge >= 0) {
          if (markerAge < sr * 0.12) return;
          if (!running && playing) {
            // The next downbeat can fall in the very block where the
            // count-in expires. It must not start another count-in.
            if (left <= 2 * period) left = 0;
            return;
          }
        }
        markerAge = 0;
        if (!running) {
          // A scheduled note may arrive before the first transport poll.
          // Wait one bar so Play can be confirmed without guessing phase.
          left = bar - lead * bpm;
          return;
        }
        // Correct small errors gradually. Ignore off-beat notes. Never
        // reset the pattern or add a burst of clocks on a new bar.
        let error = left + ((96 - pulse) % 96) * period + lead * bpm;
        error -= Math.round(error / bar) * bar;
        if (Math.abs(error) <= 8 * period) correction = error;
      },

      allOff: reset,

      process(inL, inR, outL, outR, n) {
        outL.fill(0, 0, n);
        outR.fill(0, 0, n);
        age += n;
        if (warmup > 0) warmup -= n;
        if (markerAge >= 0) markerAge += n;
        if (!playing) {
          if (markerAge > earlyNote) markerAge = -1;
          return;
        }
        if (age >= stale) {
          reset();
          return;
        }
        if (!enabled || (lock && !running && markerAge < 0)) return;
        if (!running && warmup > 0 && !lock) return;

        let elapsed = n * bpm;
        if (correction !== 0) {
          const limit = elapsed * 0.03;
          const amount = Math.max(-limit, Math.min(limit, correction));
          elapsed += amount;
          correction -= amount;
        }
        // Dispatch in the block containing each edge. The SDK has no
        // timestamp argument for MIDI out. A tick on the end belongs to
        // the next block, so stopping at a bar boundary sends 96 clocks.
        while (left < elapsed) {
          if (!running) {
            host.midiOut(0xfa, 0, 0);
            running = true;
          }
          host.midiOut(0xf8, 0, 0);
          pulse = (pulse + 1) % 96;
          left += period;
        }
        left -= elapsed;
      }
    };
  }
});
