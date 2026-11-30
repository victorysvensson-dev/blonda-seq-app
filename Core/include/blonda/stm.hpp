// Stämmor (web piece 207): a chord module where every note of the chord is a voice that glides to its note in the next
// chord. The page works out the chords and their voicings (its own voice leading) and sends them; this plays them as the
// page's Web Audio graph does: 11 voices × three free-running oscillators → a lowpass → an envelope → a panner, a shared
// highpass 38 / lowpass, a 3 s room, the kick's duck, the mute / solo gate and the neutral bus (a ratio-1 compressor) into
// the dry mix.
#pragma once
#include "convolver.hpp"
#include "dsp.hpp"
#include "dynamics.hpp"
#include "webparam.hpp"
#include <array>
#include <cstdint>
#include <vector>

namespace blonda {

struct StmState {
    bool on = false, bloom = true, silent = false, bassOff = false;
    int per = 16, loop = 0;                       // steps per chord; 64 when it follows the Starter's loop, 0 = it counts on
    float gl = .6f, ton = .55f, rum = .4f, lv = .7f, sc = .35f;
    struct Snd { int t[3] = {1, 1, 0}; float dt[3] = {0, 0, 1200}, g[3] = {.42f, .3f, .55f}, cut = 2600, q = .5f, a = .008f, d = 1.1f, s = .42f, r = .6f, v = 2.8f; } snd;
    int nch = 0; std::array<std::array<int8_t, 12>, 16> vs{};   // voicings: per chord up to 11 notes (vs[k][11] = count)
};

class Stm {
public:
    void prepare(float sr);
    void set(const StmState& s, double now);      // a new state from the project (sound knobs follow as the page's setParams)
    void tick(double t, int gstep, double now);   // one 16th (web beatPump → tick): a new chord on every chord boundary
    void kick(double t, double now);              // the kick was scheduled: the duck (web duck)
    void stop(double now);                        // web stop → release
    // renders n frames from t0 and adds them into the dry mix
    void process(float* L, float* R, int n, double t0);
    bool active() const { return live_; }
private:
    float sr_ = 48000; StmState S_{}; bool live_ = false, built_ = false;
    struct Voice { float ph[3]{}, det[3]{}, mul[3]{1, 1, 1}; WebParam f{261.6f}, amp{0.f}, pan{0.f}, cut{350.f}; float lc[5]{}, lz[2][2]{}, lastC = -1; int p = -1; bool on = false; };
    std::array<Voice, 11> V_{};
    WebParam sc_{1.f}, gate_{1.f}, out_{0.f}, lpF_{1200.f}, wet_{0.f}, dry_{1.f};
    float hp_[5]{}, hz_[2][2]{}, lp_[5]{}, lz_[2][2]{}, lastLp_ = -1;
    Convolver room_; WebCompressor comp_; std::vector<float> wL_, wR_, cL_, cR_, sL_, sR_;
    float g0_ = -1; double killT_ = 0;
    void chordAt(double t, int k, bool bloom, double now);
    void setParams(double now);
    static void compact(WebParam& g, double t) { if (g.count() > 24) { const float v = g.valueAt(t); g.reset(v); } }
};

}  // namespace blonda
