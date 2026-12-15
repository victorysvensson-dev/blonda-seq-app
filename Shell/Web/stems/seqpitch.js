// Worker: audio till MIDI på enheten (SEQ.3 v477).
// Modellen är Spotifys Basic Pitch (ICASSP 2022, "nmp.onnx", Apache License 2.0, Copyright 2022 Spotify AB, se bp/LICENSE),
// körd med onnxruntime-web (samma runtime som stems, rt/). Efterbehandlingen nedan är en port av basic_pitch/note_creation.py
// (output_to_notes_polyphonic med get_infered_onsets och "melodia trick") och inference.py (fönster, överlapp, unwrap).
(function () {
  'use strict';
  /* ===== cmd init {base}: loads the runtime (rt/) and the model (bp/nmp.onnx, 230 kB, part of the app).
     cmd notes {id, x (mono Float32Array at 22050 Hz), o:{onset, frame, minMs, minHz, maxHz, clean}}: the notes it hears,
     [{s, e, p, v}] (start / end in seconds, MIDI pitch, strength 0–1), polyphonic. ===== */
  const SR = 22050, HOP = 256, NS = SR * 2 - HOP /* 43844 */, OLAP = 30, OLEN = OLAP * HOP, WHOP = NS - OLEN, FPW = 172, MIDI0 = 21, NB = 88;
  let base = '', session = null, ready = null, ort = null;
  const post = (m, tr) => self.postMessage(m, tr || []);
  async function init(m) {
    base = m.base;
    const man = await (await fetch(base + 'rt/manifest.json')).json();
    const wasm = new Uint8Array(await (await fetch(base + man.wasm.parts[0].f)).arrayBuffer());
    ort = await import(base + man.ort);
    ort.env.wasm.numThreads = 1; ort.env.wasm.proxy = false; ort.env.wasm.wasmPaths = { mjs: base + man.glue }; ort.env.wasm.wasmBinary = wasm.buffer; ort.env.logLevel = 'error';
    const model = new Uint8Array(await (await fetch(base + 'bp/nmp.onnx')).arrayBuffer());
    session = await ort.InferenceSession.create(model, { executionProviders: ['wasm'] });
    post({ type: 'ready' });
  }
  /* the model over the whole sound: windows of 2 s, 30 frames of overlap (half cut from each side), as inference.py */
  async function frames(x, onP) {
    const pad = new Float32Array(OLEN / 2 + x.length); pad.set(x, OLEN / 2);
    const nWin = Math.max(1, Math.ceil(pad.length / WHOP)), half = OLAP / 2, per = FPW - OLAP;
    const nOut = Math.floor(x.length * Math.floor(SR / HOP) / SR) /* frames of the original, as unwrap_output (86 per second) */;
    const total = Math.min(nOut, nWin * per);
    const note = new Float32Array(total * NB), onset = new Float32Array(total * NB);
    const inName = session.inputNames[0];
    const names = session.outputNames;   // contour, note, onset (StatefulPartitionedCall:0 / :1 / :2)
    const byName = k => names.find(n => n.endsWith(':' + k));
    let f = 0;
    for (let w = 0; w < nWin && f < total; w++) {
      const seg = new Float32Array(NS); seg.set(pad.subarray(w * WHOP, Math.min(pad.length, w * WHOP + NS)));
      const feeds = {}; feeds[inName] = new ort.Tensor('float32', seg, [1, NS, 1]);
      const r = await session.run(feeds);
      const N = r[byName(1)].data, O = r[byName(2)].data;
      for (let t = half; t < FPW - half && f < total; t++, f++) { note.set(N.subarray(t * NB, t * NB + NB), f * NB); onset.set(O.subarray(t * NB, t * NB + NB), f * NB); }
      onP && onP((w + 1) / nWin);
    }
    return { note, onset, n: total };
  }
  /* model frame -> seconds (model_frames_to_time, with its magic offset per window) */
  const ANF = Math.floor(SR / HOP) * 2 /* 172 */, WOFF = (HOP / SR) * (ANF - NS / HOP) + 0.0018;
  const tOf = i => i * HOP / SR - WOFF * Math.floor(i / ANF);
  function toNotes(F, o) {
    const n = F.n, fr = F.note, on0 = F.onset, onT = o.onset != null ? o.onset : .5, frT = o.frame != null ? o.frame : .3;
    const minLen = Math.round((o.minMs != null ? o.minMs : 127.7) / 1000 * (SR / HOP)), tol = 11;
    const hz2i = h => Math.round(12 * Math.log2(h / 440) + 69 - MIDI0);
    const lo = o.minHz ? Math.max(0, hz2i(o.minHz)) : 0, hi = o.maxHz ? Math.min(NB, hz2i(o.maxHz)) : NB;
    const frames = new Float32Array(fr), onsets = new Float32Array(on0);
    for (let t = 0; t < n; t++) for (let k = 0; k < NB; k++) if (k < lo || k >= hi) { frames[t * NB + k] = 0; onsets[t * NB + k] = 0; }
    /* get_infered_onsets: also where the frames jump up (min of the 1- and 2-frame differences), scaled to the onsets' max */
    let mo = 0, md = 0; const diff = new Float32Array(n * NB);
    for (let t = 0; t < n; t++) for (let k = 0; k < NB; k++) { const i = t * NB + k; if (onsets[i] > mo) mo = onsets[i];
      if (t < 2) continue; const d1 = frames[i] - frames[i - NB], d2 = frames[i] - frames[i - 2 * NB], d = Math.max(0, Math.min(d1, d2)); diff[i] = d; if (d > md) md = d; }
    if (md > 0) for (let i = 0; i < n * NB; i++) { const v = mo * diff[i] / md; if (v > onsets[i]) onsets[i] = v; }
    /* peaks in time per pitch over the onset threshold, latest first */
    const peaks = [];
    for (let t = 1; t < n - 1; t++) for (let k = 0; k < NB; k++) { const i = t * NB + k, v = onsets[i]; if (v >= onT && v > onsets[i - NB] && v > onsets[i + NB]) peaks.push([t, k]); }
    peaks.sort((a, b) => b[0] - a[0] || b[1] - a[1]);
    const rem = new Float32Array(frames), out = [];
    const clear = (t, k) => { rem[t * NB + k] = 0; if (k < NB - 1) rem[t * NB + k + 1] = 0; if (k > 0) rem[t * NB + k - 1] = 0; };
    for (const [t0, k] of peaks) {
      if (t0 >= n - 1) continue;
      let i = t0 + 1, c = 0; while (i < n - 1 && c < tol) { if (rem[i * NB + k] < frT) c++; else c = 0; i++; } i -= c;
      if (i - t0 <= minLen) continue;
      for (let t = t0; t < i; t++) clear(t, k);
      let a = 0; for (let t = t0; t < i; t++) a += frames[t * NB + k];
      out.push([t0, i, k + MIDI0, a / (i - t0)]);
    }
    /* the melodia trick: notes left in the frames without an onset, from the strongest down */
    for (;;) {
      let bi = -1, bv = frT; for (let i = 0; i < n * NB; i++) if (rem[i] > bv) { bv = rem[i]; bi = i; }
      if (bi < 0) break;
      const tm = Math.floor(bi / NB), k = bi % NB; rem[bi] = 0;
      let i = tm + 1, c = 0; while (i < n - 1 && c < tol) { if (rem[i * NB + k] < frT) c++; else c = 0; clear(i, k); i++; } const iEnd = i - 1 - c;
      i = tm - 1; c = 0; while (i > 0 && c < tol) { if (rem[i * NB + k] < frT) c++; else c = 0; clear(i, k); i--; } const iStart = i + 1 + c;
      if (iEnd - iStart <= minLen) continue;
      let a = 0; for (let t = iStart; t < iEnd; t++) a += frames[t * NB + k];
      out.push([iStart, iEnd, k + MIDI0, a / (iEnd - iStart)]);
    }
    const notes = out.map(([a, b, p, v]) => ({ s: +tOf(a).toFixed(4), e: +tOf(b).toFixed(4), p, v: +v.toFixed(3) })).sort((x, y) => x.s - y.s || x.p - y.p);
    return o.clean === false ? notes : clean(notes);
  }
  /* (SEQ.3 addition, not in Basic Pitch) overtones heard as notes: a note an octave, an octave + fifth or two octaves over a
     note that already sounds when it starts, and clearly weaker than it (< 0.75), is that note's overtone, not a note */
  function clean(notes) {
    return notes.filter(n => !notes.some(l => l !== n && (n.p - l.p === 12 || n.p - l.p === 19 || n.p - l.p === 24) &&
      l.s <= n.s + 0.06 && l.e > n.s + 0.05 && n.v < 0.75 * l.v));
  }
  if (typeof self !== 'undefined') self.onmessage = async e => {
    const m = e.data;
    try {
      if (m.cmd === 'init') { ready = init(m); await ready; }
      else if (m.cmd === 'notes') {
        await ready;
        const F = await frames(m.x, p => post({ type: 'prog', id: m.id, p }));
        post({ type: 'done', id: m.id, notes: toNotes(F, m.o || {}) });
      }
    } catch (err) { post({ type: 'error', cmd: m.cmd, id: m.id, message: String(err && err.message || err) }); }
  };
  /* for the tests (node): the post-processing alone */
  if (typeof module !== 'undefined') module.exports = { toNotes };
})();
