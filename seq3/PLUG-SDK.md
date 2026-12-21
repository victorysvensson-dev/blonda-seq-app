# BLONDA PLUG — module SDK (v1)

A BLONDA module is **one JavaScript file**. SEQ.3's PLUG card loads it from a file or an `https://` link and runs it
as an audio module: a synth, an effect or a MIDI tool. This page is all you (or an AI) need to write one.

## The whole format

```js
BLONDA.module({
  name: 'My synth',          // shown on the slot (max 40 characters)
  kind: 'synth',             // 'synth' | 'fx' | 'midi' — picks the slot's icon and its live picture (level or MIDI pulses)
  version: '1',
  author: 'you',
  params: [                  // up to 24 knobs; the host draws them
    { id: 'cut', name: 'cutoff', min: 0, max: 1, def: 0.5, unit: '' },
    { id: 'mode', name: 'mode', min: 0, max: 2, def: 0, options: ['soft', 'hard', 'fold'] },  // (v515) names: tap the knob to pick
    { id: 'semi', name: 'semitones', min: -12, max: 12, def: 0, step: 1 },                  // (v515) step: the knob snaps
  ],
  create(host) {             // called once; return the module's functions (all optional)
    // host.sampleRate            — 48000 in the app
    // host.midiOut(status, d1, d2) — send a MIDI message to the MIDI outputs
    // host.log('text')           — a short line for debugging
    return {
      noteOn(note, velocity) {},      // note 0–127, velocity 0–1
      noteOff(note) {},
      allOff() {},                    // stop everything (on stop)
      cc(number, value) {},           // MIDI CC 0–127 (v517: the MIDI synth's knobs, when a synth track plays this module)
      param(id, value) {},            // a knob moved (also sent once at start for every knob)
      transport({ playing, bpm, step }) {},   // four times a second; step = 16th notes since start
      process(inL, inR, outL, outR, n) {},    // n samples (128): read inL / inR, write outL / outR
    };
  },
});
```

## Rules

- Plain JavaScript, no `import`, no libraries. The file runs inside an **AudioWorklet**: there is no `window`,
  `document`, `fetch`, storage or network. Keep all state in variables inside `create`.
- `process` runs about 375 times a second on the audio thread. **Do not create objects or arrays in it** (no `new`,
  no `[]`, no `{}`, no string work): allocate everything in `create` and reuse it. Do not throw.
- Write every sample of `outL` and `outR` on every call (silence = fill with 0). The host clamps the output to ±8 (v516: room for a
  whole mix before the master, which often peaks above 1) and turns `NaN` into 0. After 20 errors the module is silenced.
- A synth ignores `inL` / `inR`. An effect reads them; with nothing connected they are silence.
- (v516) What reaches `inL` / `inR` is chosen on the card ('+ sound'): tracks, a bus (drums, synths, loops, orbit) or the
  whole mix, each with an amount; as a send (the sound stays in the mix) or an insert (only through the module). A module
  that is an insert on the whole mix should pass its input on (a silent one leaves only the other modules).
- Notes arrive at the block they should sound in (2.7 ms steps). Chords: you get the notes the steps hold.
- Maximum file size 400 kB.

## Where it sounds

- **In the SEQ.3 app** (from v511) the module runs in the app's own engine: JavaScriptCore on a separate thread, its
  sound added to the mix before the master, so it goes through the master's effects and shows in the meters. The module
  runs a fixed delay ahead of the speakers (about 15–20 ms, what keeps the audio thread safe), and while a module is loaded
  the engine delays the rest of the mix by the same amount, so the module's sound and the dry tracks stay in time.
  "Notes from" a track takes the sequencer's notes and the keys. **Sends**: any tracks can send into a module, each with
  its own amount, as a send (the tracks stay in the mix) or an insert (only through the module). An export renders the
  modules too (in the mix and bus files; the track files are the tracks themselves). Not yet: the device's audio input
  as sound in.
- **In the browser version** the module runs as an AudioWorklet and its sound goes into the master's input with the
  slot's level. Sends from tracks (send or insert) as in the app, and "sound in" can be the device's audio input.
- The module sees the same things in both: no page, no network, no storage — only `host` and the numbers it is given.
- MIDI out goes to every MIDI output, with the right number of bytes for its status (a clock `0xF8` is one byte).
- A module that proves good can be ported into the app's engine as a built-in module (C++): `process` is written so
  that this is a straight translation.

## Two complete examples

They are built into the PLUG card ("example"), and "copy a module to start from" puts the synth on the clipboard.
See `EX.synth` and `EX.fx` in `seq3/src/256zw-plug-host.js`.
