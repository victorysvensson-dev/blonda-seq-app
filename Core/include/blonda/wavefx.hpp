// BLONDA WAVE – the main effects rack of a Serum 2 preset (v441, step 2). Serum keeps the modules of FXRack0 in order;
// each one is rebuilt here from its plainParams (values that differ from the default). The units were read from the
// Serum 2 guide and the parameter statistics of ~700 presets; the effects are BLONDA's own DSP, tuned by ear and against
// renders from Serum, not copies of Serum's. Splitters (low/high, low/mid/high, mid/side) send the next modules to
// their bands. (v442) Convolve loads the preset's impulse response from Serum's Impulses folder (WAV or FLAC).
// Copyable (the host copies a synth for the engine); allocation only in build() / prepare(), never in process().
#pragma once
#include "blonda/convolver.hpp"
#include "blonda/json.hpp"
#include <functional>
#include <memory>
#include <string>
#include <vector>

namespace blonda { namespace wave {

struct FxModule {
    enum Kind { None, Dist, Comp, EQ, Filter, Reverb, Delay, Utils, Chorus, Hyper, Flanger, Phaser, Split, Split3, SplitMS, Conv, Bode };
    int kind = None, sub = 0, c1 = 0, c2 = 0, c3 = 0; bool off = false;   // (v448) off: switched off in the editor (not splitters)   // sub: mode / type; c*: modules in each band of a splitter
    float wet = 1, level = 1, p[16] = {};
    int src = -1; float mw = 0, ml = 0, mp[16] = {};   // (v445) src: its place in the preset's rack; m*: modulation this block (wet, level, params)
    std::vector<float> buf;                       // delay lines (one block for all of this module's lines)
    float st[64] = {};                            // filter and envelope state
    int pos = 0, len = 0; float ph = 0, ph2 = 0, hold[2] = {}; int cnt = 0;
    std::shared_ptr<const std::vector<std::vector<float>>> ir; float irRate = 44100; Convolver conv;   // Convolve
};
using FxLoader = std::function<bool(const std::string& rel, std::string& bytes)>;

struct FxRack {
    std::vector<FxModule> m;
    float sr = 48000, bpm = 120; int maxBlock = 512;
    std::vector<float> tL, tR, bL[3], bR[3];       // scratch: the dry copy and the splitter bands
    void build(const json::Value& rack, std::string* log, const FxLoader& load = nullptr);
    void prepare(float sampleRate, int maxBlock);
    void process(float* L, float* R, int n);
    bool empty() const { return m.empty(); }
    int find(int src) const { for (size_t i = 0; i < m.size(); ++i) if (m[i].src == src) return (int)i; return -1; }
    // a modulation target: -1 wet, -2 level, 0..15 a parameter; range = the knob's full range in the param's units, logHz: frequency in octaves (range = octaves)
    static int target(int kind, const std::string& name, float& range, bool& logHz);
    // (v448) the knobs the editor shows for a module kind: its name, and per knob the param index (-1 wet), label, range and unit
    struct Knob { int idx; const char* label; float lo, hi; const char* unit; };
    static const char* kindName(int kind);
    static int knobs(int kind, const Knob*& out);
  private:
    void run(int from, int to, float* L, float* R, int n);   // modules [from, to) in series, splitters inside
    void one(FxModule& x, float* L, float* R, int n);
    void oneRaw(FxModule& x, float* L, float* R, int n);
    void alloc(FxModule& x);
};

}} // namespace blonda::wave
