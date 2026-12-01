// BLONDA SEQ — the Starter's sound engine, as the page plays it for synth tracks on "Simple" (enkel) and "Sampler" (smp):
// web pieces 165 (stxEngine: the voices E.free / E.freeSmp, the echo and the room), 181 (enkelVoice, each track's lane,
// the shared chain "glue": drive → filter → chorus ┐ sub/samples ─┴→ tape wow → saturation → roll-off → air → pump).
//
//   voices → lane (the role's EQ, level) → the track's channel strip → glue input P (Simple chords) or D (Simple subs,
//   the sampler) → glue → synth bus;  glue air → the Starter's echo and room (sends cut with the bar) → pump → volume → synth bus
//
// The rendered instruments (rhodes, flygel … web piece 159): the page renders each note into a buffer and sends it like a
// sample ("ins:<name>:<note>", ":m" when mono); a note not here yet plays the nearest one pitched to it (as the page does)
// and is asked for (StxWant). Not yet: glides, Simple's modulation, the Starter's own layers and its stack.
#pragma once
#include "convolver.hpp"
#include "engines.hpp"
#include "dsp.hpp"
#include "sampler.hpp"
#include "wg.hpp"
#include <array>
#include <atomic>
#include <cstdint>
#include <string>

namespace blonda {

// Simple's knobs (web S.eng.enkel, a track's S.enkT[id] over them)
struct StxKnobs { float drv = .2f, br = .7f, tejp = .45f, ton = .34f, len = .5f, tail = .3f, vol = .72f, a = .5f, d = .5f, s = .5f, r = .5f, eko = 1.f; };

// the rendered instruments (web INS): name, its release and peak, poly or sub
struct StxInsDef { const char* nm; float rel, pk; bool sub; };
constexpr int kStxIns = 12;
inline const StxInsDef* stxInsDefs() {
    static const StxInsDef d[kStxIns] = {{"rhodes", .16f, .24f, false}, {"flygel", .12f, .34f, false}, {"gitarr", .07f, .5f, false}, {"marimba", .05f, .36f, false},
        {"vibrafon", .25f, .22f, false}, {"kalimba", .06f, .29f, false}, {"fingerbas", .06f, .74f, true}, {"dx-piano", .18f, .29f, false},
        {"dx-klocka", .3f, .3f, false}, {"dx-mallet", .06f, .36f, false}, {"korn", .9f, .34f, false}, {"dx-bas", .05f, .82f, true}};
    return d;
}
inline int stxInsIndex(const std::string& nm) { for (int i = 0; i < kStxIns; ++i) if (nm == stxInsDefs()[i].nm) return i; return -1; }
struct StxIns { const SampleData* b[128]{}; bool mono[128]{}; int count = 0; };
// notes the audio thread wants rendered (instrument index × 128 + note): one writer (audio), one reader (the app)
struct StxWant {
    std::atomic<uint32_t> w{0}, r{0}; uint16_t v[256]{};
    void push(uint16_t x) { const uint32_t i = w.load(std::memory_order_relaxed); if (i - r.load(std::memory_order_acquire) >= 256) return; v[i & 255] = x; w.store(i + 1, std::memory_order_release); }
    bool pop(uint16_t& x) { const uint32_t i = r.load(std::memory_order_relaxed); if (i == w.load(std::memory_order_acquire)) return false; x = v[i & 255]; r.store(i + 1, std::memory_order_release); return true; }
};

// Sample+ (web piece 233, TEX.play): a multisampled instrument – regions (root, key range, loop) and the envelope knobs
struct MsxRegion { int lo = 0, hi = 127, root = 60; double loopS = 0, loopE = 0; const SampleData* buf = nullptr; };   // loop in engine frames
struct MsxInst { bool valid = false, loop = false; float att = .03f, dec = .5f, sus = 1, rel = .25f, ka = .03f, kd = .5f, ks = 1, kr = .25f; std::array<MsxRegion, 64> rg{}; int nrg = 0; };

// the Starter's own state (web S.stx) as far as the tracks hear it: its knobs (echo, room, pump, volume …) and the two sample slots
struct StxSlice { int n = 60; float a = 0, b = 0; bool whole = false; const SampleData* buf = nullptr; };   // kit: own buffer; else a range of the slot's buffer
struct StxSlot {
    bool valid = false, kit = false, ett = false, bass = false; float lv = .7f, norm = 1.f;
    const SampleData* buf = nullptr; std::array<StxSlice, 48> sl{}; int nsl = 0;
};
struct StxState {
    float ton = .34f, len = .5f, drv = .2f, tejp = .45f, eko = .15f, rum = .12f, br = .7f, pump = .35f, tail = .3f, vol = .72f, fo = 3.4f;
    bool on = false;    // the Starter is playing (web S.stx.on)
    bool eng = false;   // the page has built the Starter's engine (web STX.E): only then are its echo and room on the tracks' chain
    uint32_t fx = 0;    // the fx written into the loop (web S.stx.fx), a bit per id
    uint64_t steps = 0; // which of the loop's 64 steps have a Starter event (web plan.steps, sent by the page as _stxPl)
    int8_t lx[4] = {-1, -1, -1, -1};   // the last hit of each bar's rhythm (web stxRh(P)[b].lastIndexOf('x')), for the echo throw
    float atm = 0; int atmK = 0;   // the atmosphere bed: its level knob (web S.stx.k.atm) and kind (0 vinyl, 1 regn, 2 rum; web P.atmK)
    const SampleData* atmBuf = nullptr;
    const SampleData* kornBuf = nullptr;   // (v356) KORN's source (bound by the Host from Project::kornSrc)
    struct Sw { uint8_t nn = 0; float l = 0; uint8_t ns[8]{}; };
    std::array<Sw, 64> sw{};   // the swell ("sug", fx 9) written into the loop: per step its notes and length in steps (web plan.sw)
    Sw sw0{};                  // the first chord of the loop, for the swell held live
    float lsAck = .8f;         // the swell's layer gain: (ls.ack.lv / .75)² · .8
    bool muteAll = false, muteAck = false;   // the Starter's mixer mute / a solo that leaves it out (web 205): its own output, its chord layer (the swell)
    std::array<StxSlot, 2> smp{};
    std::array<StxIns, kStxIns> ins{};   // the rendered instrument notes the page has sent
    std::array<MsxInst, 8> msx{};          // Sample+: each synth track's multisampled instrument (web S.ms[id])
};

// one synth track on Simple or the sampler: its voices and its lane (EQ + level), rendered into the track's channel
class StxTrack {
public:
    static constexpr int kVoices = 24;
    void prepare(float sr, int k);   // k: melodic track index (0 bass, 1 keys, 2 lead, 3 pad, 4.. syn5..)
    bool sampler = false;            // smp instead of Simple
    std::string sound = "juno";      // Simple's sound (S.enk[id]): a recipe, or "s:<sub>"
    int slot = 0;                    // the sampler's slot (S.smpk[id])
    StxKnobs K;                      // this track's knobs
    float shared_vol = .72f;         // S.eng.enkel.vol (the lane level uses the shared one)
    float tone = .5f, decay = .5f, tune = 0;   // the track's sound box (S.params[id])
    const StxState* st = nullptr;
    StxWant* want = nullptr;         // where a missing instrument note is asked for
    // Simple's modulation (web 187 + enkelVoice): S.mods.enkel moves the shared knobs for the note (× range, step), the
    // track's own knobs stay, then enkelVoice adds the same rows once more to the note's knobs (0..1)
    const ModSet* mod = nullptr; StxKnobs shared; uint16_t mask = 0; float bpm = 120; double modT0 = 0;
    double now() const { return now_; }
    // a step's notes (chord intervals), length in seconds, offset in this block
    void trigger(float vel, int note, float len, const int* iv, int n, int offset, const Glide* gl = nullptr, int live = -1);   // gl: the top line's glide (web GL)
    // (v347) a live note (the keyboard, MIDI): trigger with live = the key and a long length; releaseLive starts the note's own
    // release (the ADSR's R) when the key is let go. Live notes are not cut by the next step (web 181 flush, v.kb)
    void releaseLive(int key, int offset);
    void process(float* L, float* R, int frames);   // adds the lane output
    void dropSample(const SampleData* s) { for (auto& v : sv_) if (v.buf == s) v.on = false; }   // nothing plays it after this
    float level() const { return level_; }
    bool routeP() const { return !sampler && sound.compare(0, 2, "s:") != 0; }   // glue input: chords → P, subs and samples → D
private:
    struct Pend { int off; float vel; int note; float len; int iv[6]; int n; bool hasGl; Glide gl; int live = -1; bool rel = false; };
    std::array<Pend, 8> pend_{}; int nPend_ = 0; int curLive_ = -1;
    std::array<int, kVoices> gLive_{}; std::array<bool, kVoices> gLiveAny_{}; std::array<int, kVoices> gVa_{}; std::array<float, kVoices> gRt_{}, gStp_{};
    void doRelease(int key, double t);
    std::array<wg::Graph, kVoices> g_{}; std::array<double, kVoices> t0_{}; std::array<bool, kVoices> cut_{}; std::array<uint32_t, kVoices> age_{}; uint32_t ages_ = 0;
    struct SmpV { bool on = false; const SampleData* buf = nullptr; double pos = 0, rate = 1, t0 = 0, len = 0; float pv = 0; float hpc[5]{}; float z[2][2]{}; float ck = 1, ckTo = 1, ckStep = 0; double ckT = 0; double end = 0;
        // a rendered instrument note (web E.free for INS): lowpass, the envelope (attack, decay to sustain, release at the note's end), pan, lane or sub
        int live = -1; bool liveAny = false;
        bool ins = false, mono = true, toLane = false; float lpc[5]{}; float lz[2][2]{}; float e = 0, pk = 0, at = 0, sl = 1, dtau = 1, rtau = .1f, pl = 1, pr = 1, pan = 0; double nEnd = 0, rateTo = 1; };
    std::array<SmpV, 8> sv_{};
    float sr_ = 48000; int k_ = 0; double now_ = 0; Noise rng_; int leadSide_ = 1;
    // the lane: the role's EQ (keys / lead / pad), then the level
    int nEq_ = 0; float eqc_[2][5]{}; float eqz_[2][2][2]{}; float level_ = 1;
    int newGraph();
    int note(double t, int n, float vel, float dur, float ton, float lenK, float pan, int fromN = -1);   // the voice: graph index, or -(sampler voice + 1); fromN: glide from
    void sampleNote(double t, int n, float vel, float dur);
    int insNote(double t, int ii, int n, float vel, float dur, float ton, float lenK, float pan, int fromN);   // -(voice + 1), or 0 when nothing rendered
    void cutVoice(int h, double at, float fd);
    void stepCut(double t);
};

// a synth track on Sample+: the instrument's regions played pitched, its envelope (attack, decay to sustain, release)
class MsxTrack {
public:
    void prepare(float sr, int k) { sr_ = sr; k_ = k; for (auto& v : v_) v = V{}; nPend_ = 0; now_ = 0; }
    const StxState* st = nullptr; float tune = 0;
    const ModSet* mod = nullptr; float bpm = 120; double modT0 = 0;   // S.mods.msx: the envelope knobs per note
    double now() const { return now_; }
    void trigger(float vel, int note, float len, const int* iv, int n, int offset, int live = -1);
    void releaseLive(int key, int offset);   // (v347) a live note let go: its own release from now
    void process(float* L, float* R, int frames);   // adds into the track's channel (stereo)
    void dropSample(const SampleData* s) { for (auto& v : v_) if (v.buf == s) v.on = false; }
private:
    struct Pend { int off; float vel; int note; float len; int iv[6]; int n; int live = -1; bool rel = false; };
    std::array<Pend, 8> pend_{}; int nPend_ = 0; int curLive_ = -1;
    void doRelease(int key, double t);
    struct V { int live = -1; bool on = false, loop = false, jumped = false; const SampleData* buf = nullptr; double pos = 0, rate = 1, t0 = 0, end = 0, stop = 0, loopS = 0, loopE = 0; float lv = 0, att = 0, sus = 1, dec = 1, rel = 1, e = 0; bool decays = false; int ch = -1; };
    std::array<ModChain, 12> ch_{};   // the efter chain per note (S.mods.msx x.* rows)
    std::array<V, 24> v_{}; float sr_ = 48000; int k_ = 0; double now_ = 0;
    void voice(const MsxInst& I, double t, float v, int n, float len, float att, float dec, float sus, float rel, int ch = -1);
    Noise rng_;
};

// the Starter's fx on the synth bus (web 181 busFx): a lowpass (the filter sweep), a short delay (the tape dip) and the Starter's
// fx worklet (STX_SRC: stutter, roll, rev, tape stop, gate), written into the loop (S.stx.fx) or held live
class StxBusFx {
public:
    void prepare(float sr);
    void clear();                          // web 'clr' (stop): queued and held fx gone, filter and dip back
    // one 16th of the Starter (web E.tick for the fx): gs = global step, t = its time (seconds), fx = the written fx (bit per id)
    void tick(double t, int gs, double sd, uint32_t fx);
    void live(int fx, bool on, double sd, long long now);   // held from the page (web E.live)
    void process(float* L, float* R, int n, long long b0);   // in place, on the synth bus input
private:
    float sr_ = 48000;
    WebParam flt_{20000.f}, dip_{0.f}; float fc_[5]{}, fz_[2][2]{}, lastF_ = -1;
    std::vector<float> dl_[2]; int dw_ = 0;
    double dipT0_ = -1, dipLen_ = 0, dipV0_ = 0;   // the dip curve (64 points as the page's setValueCurveAtTime), from its value at the start
    // the worklet
    struct Ev { int fx = 0; long long start = 0, len = 0; int sl = 64; double pos = 0; long long src = 0; bool hasSrc = false; };
    std::vector<float> bL_, bR_; int N_ = 0; std::array<Ev, 16> q_{}; int nq_ = 0; Ev cur_{}, live_{}; bool hasCur_ = false, hasLive_ = false;
    int xf_ = 144; float gs_ = 1, ef_ = 0, es_ = 0, rf_ = 0, rs_ = 0; long long on_ = -(1LL << 40);
    float dipAt(double t);
};

// the shared chain (glue) and the Starter's echo, room and pump, fed by every Simple / sampler track
class StxBus {
public:
    void prepare(float sr);
    StxKnobs K;              // S.eng.enkel
    const StxState* st = nullptr;
    void apply();            // after the knobs changed (targets of the smoothed gains, curves)
    void tick(double t, int gstep, double stepDur);   // every step: echo time, bar reset of the echo send, the beat pump, the phrase gates, the echo throw
    void live6(bool on, double t);   // the echo throw held on the page (web E.live(6))
    void kill(double t);             // web E.kill: the gates and the echo pump back to 1
    void live9(bool on, double t, double sd);   // the swell held on the page: the loop's first chord over a bar
    void stopAtm(double t);          // the transport stopped: the atmosphere bed fades out (web 163)
    // inputs (stereo, the tracks after their strips) and the output added into the synth bus
    void process(const float* pL, const float* pR, const float* dL, const float* dR, float* outL, float* outR, int n, double t0);
private:
    float sr_ = 48000;
    struct Sm { float v = 1, to = 1, k = .001f; void set(float x, float tau, float sr) { to = x; k = 1.f - std::exp(-1.f / (std::max(1e-4f, tau) * sr)); } float next() { v += (to - v) * k; return v; } };
    Sm preV_, postV_, dpre_, dpost_, tpre_, tpost_, snd_, cw_, chD_, eS_, rS_, eVol_;
    bool drvOn_ = false, tapeOn_ = false; float drvG_ = 1, drvO_ = 0, satG_ = 1, satO_ = 0;
    float flt_[5]{}, chHp_[5]{}, tlp_[5]{}, air_[5]{}, sHp_[5]{}, eLp_[5]{};
    float fltZ_[2][2]{}, chHpZ_[2][2]{}, tlpZ_[2][2]{}, airZ_[2][2]{}, sHpZ_[2][2]{}, eLpZ_[2]{};
    float fltF_ = 0, tlpF_ = 0, fltT_ = 0, tlpT_ = 0;
    // chorus, wow, echo delay lines
    struct Line { std::vector<float> b; int w = 0; void init(int n) { b.assign(n, 0.f); w = 0; } void push(float x) { b[w] = x; w = (w + 1) % (int)b.size(); }
        float read(double d) const { const int N = (int)b.size(); double p = w - d; while (p < 0) p += N; const int i0 = (int)p; const float f = (float)(p - i0); return b[i0 % N] * (1 - f) + b[(i0 + 1) % N] * f; } };
    Line cL_[2], cR_[2], wow_[2], eDl_, eDr_;
    double phCh_ = 0, phW1_ = 0, phW2_ = 0; float wg1_ = 0, wg2_ = 0;
    Sm eTime_; float eFb_ = 0;
    // 2x oversampled shapers, as Chrome's WaveShaper '2x' (linear up, half-band down, its latency)
    struct OS2 { float up = 0; HalfbandDecimator dec; std::array<float, 128> lat{}; int li = 0; };
    OS2 osD_[2], osT_[2];
    Convolver room_; std::vector<float> rIn_[2], rOut_[2];
    WebParam pumpE_{1.f}, pumpG_{1.f};
    WebParam eG_{1.f}, rG_{1.f};   // the echo and room cut with the phrase (web E.eG / E.rG)
    WebParam eSO_{0.f}; double eSEnd_ = -1;   // the echo send while the throw or the bar reset times it (else the knob's smoothed value)
    // the atmosphere bed (web E.atmSet): a looped buffer into the Starter's own output and its echo / room
    WebParam atmG_{0.f}; int atmK_ = -1; long long atmPos_ = 0; bool atmOn_ = false;
    // the swell (web E.swell): its voices, two detuned saws per note → highpass 500 → a lowpass sweep → its envelope
    struct SwVoice { bool on = false; double t0 = 0, end = 0, qEnd = 0; float ph[2]{}, inc[2]{}; float hp[5]{}, hz[2]{}, lz[2]{}, lc[5]{}, lastF = -1; WebParam g{0.f}, lf{600.f}, ck{1.f}; bool cut = false; };
    std::array<SwVoice, 12> sv_{}; Sm swG_; float swHp_[5]{}, swHz_[2]{}; std::vector<float> sw_, atmL_, atmR_;
    void swell(double t, const StxState::Sw& w, double dur);
    static void compact(WebParam& g, double t) { if (g.count() > 18) { const float v = g.valueAt(t); g.reset(v); } }
};

} // namespace blonda
