// BLONDA SEQ — the Starter's sound engine, as the page plays it for synth tracks on "Simple" (enkel) and "Sampler" (smp):
// web pieces 165 (stxEngine: the voices E.free / E.freeSmp, the echo and the room), 181 (enkelVoice, each track's lane,
// the shared chain "glue": drive → filter → chorus ┐ sub/samples ─┴→ tape wow → saturation → roll-off → air → pump).
//
//   voices → lane (the role's EQ, level) → the track's channel strip → glue input P (Simple chords) or D (Simple subs,
//   the sampler) → glue → synth bus;  glue air → the Starter's echo and room (sends cut with the bar) → pump → volume → synth bus
//
// Not yet: the rendered instruments (rhodes, flygel …: the page renders them into buffers), glides, the Starter's own
// layers and its stack. Those notes fall back to "juno" (the page's fallback sound) and the panel says what is missing.
#pragma once
#include "convolver.hpp"
#include "dsp.hpp"
#include "sampler.hpp"
#include "wg.hpp"
#include <array>
#include <string>

namespace blonda {

// Simple's knobs (web S.eng.enkel, a track's S.enkT[id] over them)
struct StxKnobs { float drv = .2f, br = .7f, tejp = .45f, ton = .34f, len = .5f, tail = .3f, vol = .72f, a = .5f, d = .5f, s = .5f, r = .5f, eko = 1.f; };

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
    std::array<StxSlot, 2> smp{};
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
    // a step's notes (chord intervals), length in seconds, offset in this block
    void trigger(float vel, int note, float len, const int* iv, int n, int offset);
    void process(float* L, float* R, int frames);   // adds the lane output
    void dropSample(const SampleData* s) { for (auto& v : sv_) if (v.buf == s) v.on = false; }   // nothing plays it after this
    float level() const { return level_; }
    bool routeP() const { return !sampler && sound.compare(0, 2, "s:") != 0; }   // glue input: chords → P, subs and samples → D
private:
    struct Pend { int off; float vel; int note; float len; int iv[6]; int n; };
    std::array<Pend, 8> pend_{}; int nPend_ = 0;
    std::array<wg::Graph, kVoices> g_{}; std::array<double, kVoices> t0_{}; std::array<bool, kVoices> cut_{}; std::array<uint32_t, kVoices> age_{}; uint32_t ages_ = 0;
    struct SmpV { bool on = false; const SampleData* buf = nullptr; double pos = 0, rate = 1, t0 = 0, len = 0; float pv = 0; float hpc[5]{}; float z[2][2]{}; float ck = 1, ckTo = 1, ckStep = 0; double ckT = 0; double end = 0; };
    std::array<SmpV, 8> sv_{};
    float sr_ = 48000; int k_ = 0; double now_ = 0; Noise rng_; int leadSide_ = 1;
    // the lane: the role's EQ (keys / lead / pad), then the level
    int nEq_ = 0; float eqc_[2][5]{}; float eqz_[2][2][2]{}; float level_ = 1;
    int newGraph();
    void note(double t, int n, float vel, float dur, float ton, float lenK, float pan);
    void sampleNote(double t, int n, float vel, float dur);
    void stepCut(double t);
};

// the shared chain (glue) and the Starter's echo, room and pump, fed by every Simple / sampler track
class StxBus {
public:
    void prepare(float sr);
    StxKnobs K;              // S.eng.enkel
    const StxState* st = nullptr;
    void apply();            // after the knobs changed (targets of the smoothed gains, curves)
    void tick(double t, int gstep, double stepDur);   // every step: echo time, bar reset of the echo send, the beat pump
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
};

} // namespace blonda
