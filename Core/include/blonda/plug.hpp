// BLONDA PLUG in the app's engine (v511): where the C++ engine and the PLUG modules meet.
//
// Victory chose "köra modulerna i appens motor": a PLUG module (a stranger's JavaScript, seq3/PLUG-SDK.md) is heard with
// everything else, in the meters, through the master, and its MIDI out has exact timing. JavaScript cannot run in the
// audio thread (it allocates, collects garbage, may be slow), so a module runs on its own worker thread (plugjs.hpp,
// JavaScriptCore) and meets the engine here, in lock-free rings:
//
//   audio thread (Seq3::render, 128-frame blocks)            worker thread (PlugRunner)
//   - a track's sound (after its fader and pan) or zeros  →  in ring    → module.process(inL, inR, outL, outR, 128)
//   - its notes (the sequencer's, live keys), transport   →  event queue → noteOn / noteOff / transport, before the block
//   - out ring × level, added to the dry mix before the    ←  out ring   ← the module's output (clamped ±1, NaN → 0)
//     master (so: master fx, meters, scope)
//
// The out ring starts with L frames of silence, so a module is heard a constant L frames late. (v512) L is the largest
// audio callback + a margin (384 frames, raised by 256 whenever the worker made the engine wait; at least 512, at most
// 4096), the same for every slot (Lnow). And while any slot runs, the engine delays the rest of its mix by Lnow too, just
// before the master (Seq3::render, "PDC"): the module's return and the dry tracks land together again – a kick sent into
// a filter no longer flams (Victory: "det är fördröjning om jag tex skickar in en kick i test filtret"). The price, only
// while a module is loaded: everything is heard Lnow later (≈ 11–20 ms), also the keys.
// Sound in (v512): every track can send to a slot (Victory: "skicka ljud till den som en aux eller som en send"), each with
// its own amount, after its fader and pan; summed into the slot's input. A slot is a send (the tracks stay in the mix as
// well, the module adds to them) or an insert (the tracks that send to it leave the mix: you hear them only through the
// module). Their echo / space sends stay as they are.
// (v516) Not only tracks: a bus (after its pump / duck, as it goes into the mix) or the whole mix (all buses + echo + space,
// before beat repeat, glitch and master) can send too – the same send / insert. Sources: 0..23 tracks, 24..27 buses
// (dr sy lp or), 28 the mix. The returns join at that same point (Seq3::render "PDC"), so a module's sound goes through
// beat repeat, glitch and the master like everything else, and a mix insert leaves only the modules' returns.
// Notes reach it on their own frame (in 128-frame steps, as in the browser). If the worker falls behind the engine plays
// silence for that slot (counted: "under"); a backlog larger than needed is skipped so the delay stays Lnow. Nothing here
// allocates, locks or throws on the audio side.
//
// Connections: Host owns one PlugBus and gives the running Seq3 a pointer (also after a project swap); the export's offline
// engines have none (a module is not in an exported file yet). The page decides what a slot takes (from, src, level) and
// sends it through NativeAudio; the slots' code and knobs are the page's (S.plug), unchanged.
#pragma once
#include <atomic>
#include <cstdint>
#include <cstring>
#include <algorithm>
#include <cmath>

namespace blonda {

constexpr int kPlugSlots = 4;
constexpr int kPlugBlock = 128;
constexpr int kPlugTracks = 24;   // = kTracks (seq3.hpp checks it)
constexpr int kPlugBuses = 4;     // = kBuses
constexpr int kPlugMix = kPlugTracks + kPlugBuses;   // (v516) source index of the whole mix
constexpr int kPlugSrc = kPlugMix + 1;               // sources: tracks, buses, the mix

struct PlugEv { long long f = 0; int type = 0; int a = 0, b = 0; float v = 0; };   // type: 0 on (a note, v vel), 1 off (a note), 2 transport (a playing, b step, v bpm), 3 all off

template <int N> struct PlugQ {   // single producer / single consumer
    PlugEv buf[N]; std::atomic<int> w{0}, r{0};
    bool push(const PlugEv& e) { const int i = w.load(std::memory_order_relaxed), n = (i + 1) % N; if (n == r.load(std::memory_order_acquire)) return false; buf[i] = e; w.store(n, std::memory_order_release); return true; }
    bool pop(PlugEv& e) { const int i = r.load(std::memory_order_relaxed); if (i == w.load(std::memory_order_acquire)) return false; e = buf[i]; r.store((i + 1) % N, std::memory_order_release); return true; }
    void clear() { r.store(w.load(std::memory_order_acquire), std::memory_order_release); }
};

// stereo frames, one writer and one reader; positions count frames since the slot started (never wrap in practice)
template <int N> struct PlugRing {
    static_assert((N & (N - 1)) == 0, "power of two");
    float L[N], R[N]; std::atomic<uint64_t> w{0}, r{0};
    uint64_t avail() const { return w.load(std::memory_order_acquire) - r.load(std::memory_order_acquire); }
    uint64_t space() const { return N - avail(); }
    void reset() { w.store(0, std::memory_order_relaxed); r.store(0, std::memory_order_relaxed); }
};

struct PlugSlot {
    static constexpr int kRing = 16384;   // .34 s at 48 kHz
    // set by the page (UI thread) – read once a block by the audio thread
    std::atomic<int> from{-1};             // notes from track (0..23 / -1)
    std::atomic<float> level{.8f};
    std::atomic<float> send[kPlugSrc] = {};   // each source's send into the module (0 = none): tracks, buses, the mix
    std::atomic<bool> insert{false};       // insert: the sending sources leave the mix
    // the worker's switch: the audio thread only touches the rings while `on`; it answers with `run`
    std::atomic<bool> on{false}, run{false};
    std::atomic<long long> startF{0};      // engine frame of ring position 0 (written by the audio thread when it starts)
    std::atomic<unsigned> under{0}, skip{0}, lost{0};
    std::atomic<float> peak{0};            // (v515) the return's peak since the UI last looked (the card's picture)
    std::atomic<unsigned> midiN{0};        // MIDI messages the module sent (worker), for the card's pulse
    PlugRing<kRing> in, out;
    PlugQ<1024> ev;
    // audio thread only
    bool live = false, insB = false, anySend = false; uint64_t pend = 0; float lv = .8f; int fromB = -1; float sendB[kPlugSrc] = {};
    float tapL[kPlugBlock] = {}, tapR[kPlugBlock] = {};
};

struct PlugBus {
    PlugSlot slot[kPlugSlots];
    std::atomic<int> maxCb{0};             // the largest audio callback seen (frames)
    std::atomic<long long> clockF{0};      // engine frame of the latest callback's first sample …
    std::atomic<double> clockT{0};         // … and when it is heard (host clock, seconds)
    std::atomic<unsigned> callbacks{0};
    float sr = 48000.f;
    std::atomic<bool> any{false};          // some slot is on (one relaxed read a block when nothing runs)
    std::atomic<int> Lnow{0};              // the delay every running slot has now (frames; 0 = none runs)
    bool wasPlaying = false; long long lastT = -1;

    // ---------------- audio thread ----------------
    // once per Seq3 block, before the strips: which tracks are tapped
    // `src`: a source index (a track, kPlugTracks + bus, kPlugMix)
    bool tapping(int src) const { if (src < 0 || src >= kPlugSrc) return false; for (const auto& s : slot) if (s.live && s.sendB[src] > 0) return true; return false; }
    bool inserted(int src) const { if (src < 0 || src >= kPlugSrc) return false; for (const auto& s : slot) if (s.live && s.insB && s.sendB[src] > 0) return true; return false; }
    void tap(int src, int x, float l, float r) { for (auto& s : slot) if (s.live && s.sendB[src] > 0) { s.tapL[x] += l * s.sendB[src]; s.tapR[x] += r * s.sendB[src]; } }
    void blockStart(long long b0) {
        if (!any.load(std::memory_order_relaxed)) { for (auto& s : slot) if (s.live) stopSlot(s); return; }
        for (auto& s : slot) {
            const bool on = s.on.load(std::memory_order_acquire);
            if (!on) { if (s.live) stopSlot(s); continue; }
            if (!s.live) { s.live = true; s.pend = 0; s.lv = s.level.load(std::memory_order_relaxed); s.startF.store(b0, std::memory_order_relaxed); s.run.store(true, std::memory_order_release); }
            s.fromB = s.from.load(std::memory_order_relaxed); s.insB = s.insert.load(std::memory_order_relaxed); s.anySend = false;
            for (int t = 0; t < kPlugSrc; ++t) { const float v = s.send[t].load(std::memory_order_relaxed); s.sendB[t] = v > 0 && v <= 2 ? v : 0; s.anySend = s.anySend || s.sendB[t] > 0; }
        }
    }
    // after the dry mix is summed: the taps into the in rings, each slot's out ring into its own return (ret[k], added)
    void exchange(int n, float (*retL)[kPlugBlock], float (*retR)[kPlugBlock]) {
        if (n > kPlugBlock) n = kPlugBlock;
        const int L = Lnow.load(std::memory_order_relaxed);
        for (int k = 0; k < kPlugSlots; ++k) {
            PlugSlot& s = slot[k]; float* addL = retL[k]; float* addR = retR[k];
            if (!s.live) continue;
            if (s.in.space() >= s.pend + (uint64_t)n) {
                const uint64_t w = s.in.w.load(std::memory_order_relaxed) + s.pend;
                for (int x = 0; x < n; ++x) { const uint64_t i = (w + x) & (PlugSlot::kRing - 1); s.in.L[i] = s.tapL[x]; s.in.R[i] = s.tapR[x]; }
                s.pend += n;
            } else s.lost.fetch_add(1, std::memory_order_relaxed);
            std::memset(s.tapL, 0, sizeof(float) * n); std::memset(s.tapR, 0, sizeof(float) * n);
            uint64_t a = s.out.avail();
            const uint64_t keep = (uint64_t)L + 2 * (uint64_t)std::max(kPlugBlock, maxCb.load(std::memory_order_relaxed)) + 512;
            if (a > keep) { const uint64_t d = a - (uint64_t)L; s.out.r.store(s.out.r.load(std::memory_order_relaxed) + d, std::memory_order_release); a -= d; s.skip.fetch_add(1, std::memory_order_relaxed); }
            const float target = s.level.load(std::memory_order_relaxed);
            if (a >= (uint64_t)n) {
                const uint64_t r = s.out.r.load(std::memory_order_relaxed);
                float pk = s.peak.load(std::memory_order_relaxed);
                for (int x = 0; x < n; ++x) { s.lv += (target - s.lv) * .002f; const uint64_t i = (r + x) & (PlugSlot::kRing - 1); const float l = s.out.L[i] * s.lv, rr = s.out.R[i] * s.lv; addL[x] += l; addR[x] += rr; pk = std::max(pk, std::max(std::fabs(l), std::fabs(rr))); }
                s.peak.store(pk, std::memory_order_relaxed);
                s.out.r.store(r + n, std::memory_order_release);
            } else s.under.fetch_add(1, std::memory_order_relaxed);
        }
    }
    // the sequencer played a note on a track (frame f, length in seconds)
    void note(long long f, int track, int note, float vel, float len) {
        if (note < 0 || note > 127) return;
        for (auto& s : slot) if (s.live && s.fromB == track) {
            push(s, {f, 0, note, 0, vel});
            push(s, {f + std::max(1LL, (long long)std::llround(len * sr)), 1, note, 0, 0});
        }
    }
    // a live note (pads, keys): on at f, off when let go
    void live(long long f, int track, int note, float vel, bool on) {
        if (note < 0 || note > 127) return;
        for (auto& s : slot) if (s.live && s.from.load(std::memory_order_relaxed) == track) push(s, {f, on && vel > 0 ? 0 : 1, note, 0, vel});
    }
    // after the whole callback: transport now and then, then the new input frames become the worker's
    void callbackEnd(long long f0, int frames, bool playing, float bpm, int step) {
        if (frames > maxCb.load(std::memory_order_relaxed)) maxCb.store(frames, std::memory_order_relaxed);
        if (any.load(std::memory_order_relaxed)) {
            const long long gap = (long long)(sr * .25f);
            const bool due = playing != wasPlaying || lastT < 0 || f0 - lastT >= gap;
            if (due) { lastT = f0; for (auto& s : slot) if (s.live) { push(s, {f0, 2, playing ? 1 : 0, std::max(0, step), bpm}); if (wasPlaying && !playing) push(s, {f0, 3, 0, 0, 0}); } }
            wasPlaying = playing;
            for (auto& s : slot) if (s.live && s.pend) { s.in.w.store(s.in.w.load(std::memory_order_relaxed) + s.pend, std::memory_order_release); s.pend = 0; }
        }
        callbacks.fetch_add(1, std::memory_order_release);
    }
    void clock(long long f0, double hostSec) { clockF.store(f0, std::memory_order_relaxed); clockT.store(hostSec, std::memory_order_release); }

    // ---------------- both ----------------
    int margin = 384;   // worker thread: raised when the engine had to wait
    int latency() const { const int cb = maxCb.load(std::memory_order_relaxed); return std::min(4096, std::max(512, std::max(kPlugBlock, cb) + margin)); }
    // audio thread, once a block: the delay the rest of the mix needs (0: no module runs)
    int pdc() const { for (const auto& s : slot) if (s.live) return Lnow.load(std::memory_order_relaxed); return 0; }

    // ---------------- worker thread ----------------
    // switch a slot off and wait until the audio thread has let go of it (it answers on its next block); returns false if
    // no audio thread answers within the time (then the engine is not running and nobody touches the rings anyway)
    template <class Sleep> void halt(int k, Sleep sleep) {
        PlugSlot& s = slot[k]; s.on.store(false, std::memory_order_release);
        for (int i = 0; i < 200 && s.run.load(std::memory_order_acquire); ++i) sleep();
        s.run.store(false, std::memory_order_release);
        refreshAny(); if (!any.load(std::memory_order_relaxed)) { Lnow.store(0, std::memory_order_relaxed); margin = 384; }
    }
    // (after halt) empty rings, the delay as silence, then on. The delay is the one the others have (raised for all if
    // this callback size needs more).
    void begin(int k) {
        PlugSlot& s = slot[k]; s.in.reset(); s.out.reset(); s.ev.clear(); s.under = 0; s.skip = 0; s.lost = 0;
        raise(k);
        const int L = Lnow.load(std::memory_order_relaxed); for (int i = 0; i < L; ++i) { s.out.L[i] = 0; s.out.R[i] = 0; } s.out.w.store((uint64_t)L, std::memory_order_release);
        s.on.store(true, std::memory_order_release); refreshAny();
    }
    // worker: if the callbacks grew (or the margin did), every running slot gets the extra delay as silence, then Lnow
    // follows (the engine's PDC reads it on its next block). `except`: a slot being started (it is filled by begin).
    void raise(int except = -1) {
        const int want = latency(), cur = Lnow.load(std::memory_order_relaxed);
        if (want <= cur) return;
        const int d = cur == 0 ? 0 : want - cur;
        if (d > 0) for (int k = 0; k < kPlugSlots; ++k) { if (k == except) continue; PlugSlot& s = slot[k]; if (!s.on.load(std::memory_order_acquire) || s.out.space() < (uint64_t)d) continue;
            const uint64_t w = s.out.w.load(std::memory_order_relaxed); for (int i = 0; i < d; ++i) { const uint64_t j = (w + i) & (PlugSlot::kRing - 1); s.out.L[j] = 0; s.out.R[j] = 0; }
            s.out.w.store(w + d, std::memory_order_release); }
        Lnow.store(want, std::memory_order_release);
    }
    void refreshAny() { bool a = false; for (auto& s : slot) a = a || s.on.load(std::memory_order_relaxed); any.store(a, std::memory_order_relaxed); }

private:
    void push(PlugSlot& s, const PlugEv& e) { if (!s.ev.push(e)) s.lost.fetch_add(1, std::memory_order_relaxed); }
    void stopSlot(PlugSlot& s) { s.live = false; s.pend = 0; s.run.store(false, std::memory_order_release); }
};

}  // namespace blonda
