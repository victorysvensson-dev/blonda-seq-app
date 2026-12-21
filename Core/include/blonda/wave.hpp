// BLONDA WAVE – a wavetable synth that plays Serum 2 presets (.SerumPreset) from the user's own Serum 2 library.
// (v440, step 1) The preset file: "XferJson\0" + u64 length + JSON metadata, then a small header and a zstd frame with the
// patch as CBOR (named modules with "plainParams"; only values that differ from the default are stored). Wavetables are
// read from the user's Serum 2 "Tables" folder by the path the preset names (or from data embedded in the preset); nothing
// from Serum is shipped in the app.
// Step 1: three wavetable oscillators (band-limited mip-maps, frame morphing, unison with detune / blend / width, a few
// warp modes), sub and noise oscillators, two voice filters with routing, four envelopes with curves, ten LFOs (drawn
// curves, trigger / free / envelope modes), the mod matrix (sources and destinations used most in presets, aux source),
// macros, mono / legato / glide. (v441) The effects racks (main + buses 1 and 2) are in wavefx.hpp. Real-time safe:
// all allocation happens in setPreset() / prepare().
#pragma once
#include "blonda/json.hpp"
#include "blonda/wavefx.hpp"
#include <algorithm>
#include <array>
#include <cmath>
#include <cstdint>
#include <functional>
#include <memory>
#include <string>
#include <vector>

namespace blonda { namespace wave {

using Value = blonda::json::Value;

// The decoded patch (CBOR → the same Value tree the JSON code uses; byte strings land in str).
struct PresetFile { Value meta, patch; };
bool readPreset(const std::string& fileBytes, PresetFile& out, std::string* err = nullptr);

// A wavetable: frames of 2048 samples, with band-limited copies. Mip level k keeps 1024 >> k harmonics and is stored at
// len[k] = max(16, 2048 >> k) samples per frame (about twice the memory of the table itself). Shared between copies of a
// synth (the host keeps one, the engine plays another); never changed after it is built.
struct Table {
    int frames = 0;
    static constexpr int N = 2048, Mips = 11;
    std::vector<float> mip[Mips]; int len[Mips] = {};
    bool loadWav(const std::string& wavBytes);
    void fromSamples(const float* s, size_t n);
  private:
    std::vector<float> src_;
    void build();
};

// Loads a file by the path a preset names, relative to the Serum 2 presets folder ("Tables/…", "Samples/…").
using FileLoader = std::function<bool(const std::string& rel, std::string& bytes)>;

// (v442) a sample or a multisample (SFZ regions) for an oscillator; the audio is shared between copies
struct SampleSet {
    struct Audio { std::vector<float> L, R; float rate = 44100; };   // R empty: mono
    struct Reg { int lo = 0, hi = 127, lv = 0, hv = 127, key = 60, a = 0, ls = -1, le = -1, mode = 0; float tune = 0, gain = 1; };   // mode: sfz loop (0 none, 1 loop)
    std::vector<Reg> reg; std::vector<std::shared_ptr<const Audio>> au;
    int pick(int note, int vel) const;
};

struct Curve { std::vector<float> x, y, c; float value(float ph) const; bool empty() const { return x.size() < 2; } };

struct Synth {
    void prepare(float sampleRate, int maxBlock = 512);
    bool setPreset(const PresetFile& p, const FileLoader& load, std::string* log = nullptr);
    void noteOn(int note, float vel);
    void noteOff(int note);
    void allNotesOff();
    void setTempo(float bpm) { bpm_ = bpm > 20 ? bpm : 120; }
    void setModWheel(float v) { modWheel_ = v; }
    void setBend(float semis) { bend_ = semis; }   // (v520) the pitch wheel, on every sounding voice
    // (v445) what the player changes on the card (written from the audio thread through Seq3::motSet, plain floats)
    struct User { float macro[8] = {-1, -1, -1, -1, -1, -1, -1, -1}, cut = 0, res = 0, atk = 0, rel = 0, fx = 1, gain = 1;
                  int vm = 0; float glide = 0, tone = .5f; } user;   // macro -1 = the preset's value. (v451) vm / glide: SEQ.3's voice row (0 = the preset's own, 1 mono, 2 legato; glide 0 = the preset's); tone: the track's tone (.5 = as the preset)
    // (v451) SEQ.3's modulation (lfo, env, step, random, velocity) on editor knobs: per block the host calls beginMods(), setMod() for every
    // knob a row moves (the offset in the knob's own travel, -1..1: log for frequencies, cube-root for times, as the editor's knob) and
    // endMods(); a knob no longer moved goes back to its value. The player's own changes (setParam) move the knob under the modulation.
    void beginMods() { for (auto& u : umod_) u.live = false; }
    bool setMod(const char* key, float off);
    void endMods();
    // (v451) SEQ.3's "out" row after the synth (filter, reso, drive, pan, level, 0..1 as the page's chain), set per block; on = false: bypassed
    struct Post { bool on = false; float cut = 1, res = 0, drv = 0, pan = .5f, amp = 1; } post;
    void setUser(const char* name, float v);
    // (v448) the editor: every knob of the patch by a short key – "o0.pos" (oscillator A), "sub.vol", "nz.color", "f1.freq"
    // (filter 2), "e0.a" (envelope 1), "l2.rate" (LFO 3), "m5.amt" (mod slot 6), "x3.wet" / "x3.p1" / "x3.on" (main fx
    // module 4), "g.master". params() lists them with the preset's values (off the audio thread); setParam() writes one
    // (real-time safe: no allocation, plain stores). Kinds: 'f' float, 'i' integer, 'b' on/off, 'e' a choice (opts, "|"-separated,
    // index = value - lo). Units steer the knob: "s" times (cube-root), "hz" frequency (log), "st" semitones, "ct" cents.
    struct ParamInfo { std::string key, label, sect, unit, opts; float lo = 0, hi = 1, v = 0; char kind = 'f'; };
    std::vector<ParamInfo> params() const;
    bool setParam(const char* key, float v);
    bool effMono() const { return user.vm >= 1 ? true : mono; }
    bool effLegato() const { return user.vm == 2 ? true : user.vm == 1 ? false : legato; }
    float effPorta() const { return user.glide > .004f ? .006f + user.glide * user.glide * 1.4f : (user.vm == 2 && porta <= 0 ? .045f : porta); }   // (v451) web 105 melVoice's glide times
    // (v445) renders a test note on a copy and sets the output trim so the preset plays at about -20 dBFS RMS (call off the audio thread)
    void matchLevel(int note = 48);
    float trimDb() const { return 20.f * std::log10(trim_); }
    // (v497) a trim measured before for this same preset (matchLevel's own answer, in dB): skips the test render. Same limits as matchLevel.
    void setTrimDb(float db) { trim_ = std::min(15.85f, std::max(.063f, std::pow(10.f, db / 20.f))); }
    void process(float* L, float* R, int n);   // adds into L / R
    std::string name;

    // ---- the patch, as plain numbers (filled by setPreset) ----
    struct Osc { bool on = false; int table = -1; float vol = .75f, pan = 0, oct = 0, semi = 0, fine = 0, coarse = 0, pos = 1, warp = 0, warp2 = 0;
                 int warpMode = 0, warpMode2 = 0, uni = 1; float detune = .25f, blend = .75f, width = 1, randPhase = 1, phase = 0; int route = 0; float bal = -1, bus[2] = {0, 0};
                 int kind = 0; std::shared_ptr<const SampleSet> ss; float sStart = 0, sEnd = 1, lStart = 0, lEnd = 1, speed = 1, randStart = 0; int loop = -1; bool keytrack = true;
                 float gDens = 0, gLen = 1, gRandPos = 0, gRandPan = 0, gRandPitch = 0, gPos = 0; bool gManual = false; };   // kind 3: granular   // kind: 0 wavetable, 1 sample (also spectral, played as a sample), 2 multisample, 3 granular; loop -1 = as the file says
    struct Sub { bool on = false; int shape = 0; float vol = .75f, oct = 0, pan = 0; int route = 1; float bal = -1, bus[2] = {0, 0}; };
    struct Noise { bool on = false; int type = 0; float vol = .75f, color = .5f, pan = 0; int route = 1; float bal = -1, bus[2] = {0, 0}; };
    struct Filt { bool on = false; int type = 0; float freq = .5f, reso = .1f, drive = 0, var = 0, wet = 1, level = 1; bool keytrack = false; int route = 0; };   // route: 0 main, 1 into filter 2 (filter 1 only), -1 none
    struct Env { float a = .0005f, h = 0, d = 1, s = 1, r = .015f, c1 = 50, c2 = 66.6f, c3 = 66.6f; };
    struct Lfo { Curve shape; bool sync = true; float rate = 1; int mode = 0; float rise = 0, delay = 0, smooth = 0, phase = 0; bool dotted = false, triplet = false, x10 = false; };
    struct Mod { int src = 0, aux = 0; int dtype = -1, did = 0, dparam = -1; float amount = 0; bool bipolar = false, auxInv = false; Curve curve; };   // curve: the slot's own response curve (v444)
    Osc osc[3]; Sub sub; Noise noise; Filt filt[2]; Env env[4]; Lfo lfo[10]; float macro[8] = {}; std::vector<Mod> mods;
    float master = .7f, porta = 0; bool mono = false, legato = false, portaAlways = false; int poly = 8; float transpose = 0;

  private:
    template <class F> void visitParams(char only, F&& f);
    bool writeParam(const char* key, float v);
    struct UMod { char key[24] = {}; float off = 0, base = 0, lo = 0, hi = 1; float* f = nullptr; const Synth* owner = nullptr; uint8_t map = 0; bool used = false, live = false; };   // map: 0 linear, 1 log, 2 cube
    std::array<UMod, 24> umod_{};
    bool resolveMod(UMod& u);
    float pz_[2][2] = {};   // the out row's filter state
    struct EnvState { int stage = 0; float v = 0, t = 0, from = 0; };
    struct Voice {
        bool active = false, released = false; int note = 0; float vel = 0, pitch = 0, target = 0; uint32_t age = 0;
        float ph[3][16] = {}; double spos[3][16] = {}; signed char sdir[3][16] = {}; int sreg[3] = {-1, -1, -1}; double gStart[3][12] = {}; float gRate[3][12] = {}, gPl[3][12] = {}, gPr[3][12] = {}; int gAge[3][12] = {}, gLenS[3][12] = {}; double gNext = 0; float gDc[3][2] = {}; float subPh = 0, npos = 0; float nz = 0, nzb[3] = {}; EnvState env[4]; float lfoPh[10] = {}, lfoT = 0, lfoOut[10] = {};
        float rnd1 = 0, rnd2 = 0, alt = 0; float f1[2][4] = {}, f2[2][4] = {}; float lastSrc[64] = {};
    };
    float sr_ = 48000, bpm_ = 120, modWheel_ = 0, bend_ = 0; uint32_t age_ = 0; uint32_t rng_ = 22222; float alt_ = 0;
    std::vector<std::shared_ptr<const Table>> tables_;
    struct FxMod { int src = 0, aux = 0, slot = -1, param = -100; float amount = 0, range = 1, base = 0; bool bipolar = false, auxInv = false, logHz = false; Curve curve; };
    std::vector<FxMod> fxMods_; float trim_ = 1; int newest_ = -1;
    std::shared_ptr<const std::vector<float>> nsmp_; float nsmpRate_ = 44100;   // the noise oscillator's sample (mono)
    std::array<Voice, 32> v_{};
    std::vector<int> held_;
    float rnd() { rng_ ^= rng_ << 13; rng_ ^= rng_ >> 17; rng_ ^= rng_ << 5; return (rng_ & 0xffffff) / 16777216.f; }
    void start(Voice& v, int note, float vel, bool retrig);
    void renderVoice(Voice& v, float* L, float* R, float* xL, float* xR, int n);
    std::shared_ptr<const SampleSet> loadSamples(const Value& O, int i, int kind, const FileLoader& load, std::string* log);
    FxRack fx_, busFx_[2]; bool busOn_[2] = {false, false}; std::vector<float> mL_, mR_, xL_, xR_, dryL_, dryR_, busL_[2], busR_[2]; int maxBlock_ = 512, fxTail_ = 0;
    float envNext(EnvState& e, const Env& p, bool released, float dt, float aM, float dM, float sM, float rM);
};

}} // namespace blonda::wave
