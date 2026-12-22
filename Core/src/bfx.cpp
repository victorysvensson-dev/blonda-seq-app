// BLONDA fx – see bfx.hpp. Each effect is the page's worklet code (BFX_SRC) line for line; the three stompboxes are the page's
// Web Audio graph (biquads + a 4x oversampled WaveShaper with its 192-frame latency, as Chrome / WebKit).
#include "blonda/bfx.hpp"
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstring>

namespace blonda {

namespace {
constexpr double kPi = 3.14159265358979323846, TAU = 2 * kPi;

const char* kTypeNames[FxTypes] = {"chorus", "flanger", "phaser", "tremolo", "autopan", "vibrato", "rotary", "plate", "hall", "room", "spring", "shimmer",
                                   "pingpong", "tapeecho", "overdrive", "distortion", "fuzz", "autowah", "autofilter", "ringmod",
                                   "calm", "dyneq", "deess", "clipper", "tape", "crush", "lofi", "punch", "drumbus", "grain", "butter", "eq", "djeq", "hpf", "lpf",
                                   "split", "unison", "harmony", "formant", "ott", "fold", "repeat", "tapestop", "stretch", "scratch"};
const char* kKeyNames[FkKeys] = {"rate", "depth", "delay", "voices", "width", "mix", "manual", "feedback", "stereo", "center", "stages", "sync", "shape", "speed",
                                 "drive", "decay", "predelay", "size", "damp", "tone", "mod", "lowcut", "early", "tension", "drip", "shimmer", "time", "wow",
                                 "level", "sens", "freq", "range", "reso", "mode", "type", "drift",
                                 "sharp", "delta", "thresh", "f1", "f2", "f3", "g1", "g2", "g3", "ceiling", "soft", "bits", "flutter", "hiss", "wobble", "noise", "punch", "sustain", "sub", "clip", "boom", "crunch", "air", "glue", "density", "spread", "pitch", "freeze", "age", "bump", "amount", "shack", "lf", "lg", "lmf", "lmg", "hmf", "hmg", "q", "hf", "hg", "out", "low", "mid", "high", "slope", "l0", "l1", "l2", "detune", "up", "i1", "i2", "i3", "vowel", "shift", "bias", "down", "hold", "div", "gate"};
// the page's DEFS: knob, default, discrete (opts / int)
struct KD { int k; float d; bool disc; };
struct TD { int n; KD ps[12]; };
const TD kDefs[FxTypes] = {
    {6, {{FkRate, .6f, 0}, {FkDepth, .4f, 0}, {FkDelay, 12, 0}, {FkVoices, 3, 1}, {FkWidth, .8f, 0}, {FkMix, .5f, 0}}},
    {6, {{FkRate, .25f, 0}, {FkDepth, .7f, 0}, {FkManual, 1, 0}, {FkFeedback, .55f, 0}, {FkStereo, 90, 1}, {FkMix, .5f, 0}}},
    {7, {{FkRate, .35f, 0}, {FkDepth, .7f, 0}, {FkCenter, 700, 0}, {FkFeedback, .45f, 0}, {FkStages, 6, 1}, {FkStereo, 90, 1}, {FkMix, .5f, 0}}},
    {5, {{FkRate, 5, 0}, {FkSync, 0, 1}, {FkDepth, .6f, 0}, {FkShape, .2f, 0}, {FkStereo, 0, 0}}},
    {5, {{FkRate, .5f, 0}, {FkSync, 0, 1}, {FkDepth, .8f, 0}, {FkShape, 0, 0}, {FkStereo, 1, 0}}},
    {4, {{FkRate, 5, 0}, {FkDepth, .3f, 0}, {FkStereo, 0, 0}, {FkMix, 1, 0}}},
    {4, {{FkSpeed, 0, 1}, {FkDrive, .2f, 0}, {FkWidth, .8f, 0}, {FkMix, 1, 0}}},
    {8, {{FkDecay, .55f, 0}, {FkPredelay, 10, 1}, {FkSize, 1, 0}, {FkDamp, .3f, 0}, {FkTone, .7f, 0}, {FkMod, .4f, 0}, {FkLowcut, 120, 0}, {FkMix, .25f, 0}}},
    {7, {{FkDecay, 3.2f, 0}, {FkPredelay, 25, 1}, {FkSize, 1.2f, 0}, {FkDamp, .45f, 0}, {FkMod, .4f, 0}, {FkLowcut, 100, 0}, {FkMix, .25f, 0}}},
    {8, {{FkDecay, .8f, 0}, {FkPredelay, 4, 1}, {FkSize, 1, 0}, {FkDamp, .35f, 0}, {FkEarly, .6f, 0}, {FkMod, .2f, 0}, {FkLowcut, 120, 0}, {FkMix, .25f, 0}}},
    {5, {{FkDecay, .6f, 0}, {FkTone, 3500, 0}, {FkTension, 33, 1}, {FkDrip, .5f, 0}, {FkMix, .3f, 0}}},
    {8, {{FkDecay, 6, 0}, {FkShimmer, .5f, 0}, {FkPredelay, 20, 1}, {FkSize, 1.3f, 0}, {FkDamp, .4f, 0}, {FkMod, .5f, 0}, {FkLowcut, 200, 0}, {FkMix, .3f, 0}}},
    {6, {{FkSync, 4, 1}, {FkTime, .3f, 0}, {FkFeedback, .45f, 0}, {FkTone, 5000, 0}, {FkWidth, 1, 0}, {FkMix, .3f, 0}}},
    {7, {{FkSync, 6, 1}, {FkTime, .35f, 0}, {FkFeedback, .45f, 0}, {FkWow, .3f, 0}, {FkTone, 3500, 0}, {FkDrive, .3f, 0}, {FkMix, .3f, 0}}},
    {4, {{FkDrive, .5f, 0}, {FkTone, .5f, 0}, {FkLevel, .5f, 0}, {FkMix, 1, 0}}},
    {4, {{FkDrive, .5f, 0}, {FkTone, .5f, 0}, {FkLevel, .5f, 0}, {FkMix, 1, 0}}},
    {4, {{FkDrive, .6f, 0}, {FkTone, .45f, 0}, {FkLevel, .5f, 0}, {FkMix, 1, 0}}},
    {7, {{FkSens, .5f, 0}, {FkFreq, 300, 0}, {FkRange, 4, 0}, {FkReso, 4, 0}, {FkMode, 1, 1}, {FkDecay, .15f, 0}, {FkMix, 1, 0}}},
    {8, {{FkRate, 1, 0}, {FkSync, 0, 1}, {FkFreq, 800, 0}, {FkDepth, .6f, 0}, {FkReso, 2, 0}, {FkType, 0, 1}, {FkStereo, 0, 0}, {FkMix, 1, 0}}},
    {3, {{FkFreq, 220, 0}, {FkDrift, .2f, 0}, {FkMix, .5f, 0}}},
    {5, {{FkDepth, .5f, 0}, {FkSharp, .5f, 0}, {FkSpeed, .5f, 0}, {FkDelta, 0, 1}, {FkMix, 1, 0}}},                                       // calm
    {9, {{FkF1, 120, 0}, {FkG1, -3, 0}, {FkF2, 900, 0}, {FkG2, 0, 0}, {FkF3, 4500, 0}, {FkG3, -4, 0}, {FkThresh, -30, 0}, {FkSpeed, .5f, 0}, {FkMix, 1, 0}}},   // dynamic eq
    {5, {{FkFreq, 6500, 0}, {FkThresh, -32, 0}, {FkRange, 8, 0}, {FkDelta, 0, 1}, {FkMix, 1, 0}}},                                      // de-esser
    {4, {{FkDrive, 3, 0}, {FkCeiling, -1, 0}, {FkSoft, .5f, 0}, {FkMix, 1, 0}}},                                                        // clipper
    {10, {{FkDrive, .3f, 0}, {FkTone, .75f, 0}, {FkMix, 1, 0}, {FkWow, 0, 0}, {FkFlutter, 0, 0}, {FkHiss, 0, 0}, {FkRate, .55f, 0}, {FkDrift, 0, 0}, {FkAge, 0, 0}, {FkBump, 0, 0}}},   // (v423) tape (v425 wow, flutter, hiss; v426 wow rate, drift, age, bump)
    {3, {{FkBits, 5, 1}, {FkRate, 3, 1}, {FkMix, .6f, 0}}},                                                                            // (v423) crush
    {6, {{FkNoise, .35f, 0}, {FkWobble, .3f, 0}, {FkTone, .45f, 0}, {FkDrive, .25f, 0}, {FkBits, 12, 1}, {FkMix, 1, 0}}},               // (v425) lofi
    {6, {{FkPunch, .5f, 0}, {FkSustain, 0, 0}, {FkDrive, .2f, 0}, {FkSub, 0, 0}, {FkFreq, 50, 0}, {FkClip, .3f, 0}}},                   // (v425) punch
    {6, {{FkBoom, .3f, 0}, {FkPunch, .4f, 0}, {FkCrunch, .2f, 0}, {FkAir, .25f, 0}, {FkGlue, .3f, 0}, {FkMix, 1, 0}}},                  // (v425) drum bus
    {7, {{FkSize, 120, 0}, {FkDensity, 15, 0}, {FkSpread, .4f, 0}, {FkPitch, 0, 1}, {FkDrift, .1f, 0}, {FkFreeze, 0, 1}, {FkMix, .5f, 0}}},   // (v425) grain
    {9, {{FkAmount, .5f, 0}, {FkBoom, .4f, 0}, {FkShack, .25f, 0}, {FkPunch, .45f, 0}, {FkSustain, .2f, 0}, {FkDrive, .3f, 0}, {FkGlue, .4f, 0}, {FkAir, .3f, 0}, {FkMix, 1, 0}}},   // (v464) butter
    {10, {{FkLf, 100, 0}, {FkLg, 0, 0}, {FkLmf, 400, 0}, {FkLmg, 0, 0}, {FkHmf, 2500, 0}, {FkHmg, 0, 0}, {FkQ, .9f, 0}, {FkHf, 8000, 0}, {FkHg, 0, 0}, {FkOut, 0, 0}}},   // (v476) eq
    {3, {{FkLow, 0, 0}, {FkMid, 0, 0}, {FkHigh, 0, 0}}},                                                                                // (v476) dj eq
    {3, {{FkFreq, 120, 0}, {FkReso, 0, 0}, {FkSlope, 1, 1}}},                                                                          // (v476) high pass
    {3, {{FkFreq, 6000, 0}, {FkReso, 0, 0}, {FkSlope, 1, 1}}},                                                                         // (v476) low pass
    {9, {{FkMode, 0, 1}, {FkF1, 150, 0}, {FkF2, 2500, 0}, {FkSens, .5f, 0}, {FkSpeed, .4f, 0}, {FkL0, 1, 0}, {FkL1, 1, 0}, {FkL2, 1, 0}, {FkMix, 1, 0}}},   // (v534) split
    {7, {{FkVoices, 5, 1}, {FkDetune, 14, 0}, {FkWidth, .85f, 0}, {FkDrift, .3f, 0}, {FkSub, 0, 0}, {FkUp, 0, 0}, {FkMix, .7f, 0}}},                        // unison
    {9, {{FkI1, 12, 1}, {FkG1, .6f, 0}, {FkI2, 7, 1}, {FkG2, .4f, 0}, {FkI3, -12, 1}, {FkG3, 0, 0}, {FkSize, 60, 0}, {FkWidth, .7f, 0}, {FkMix, .5f, 0}}},   // harmony
    {8, {{FkVowel, 0, 0}, {FkDepth, .35f, 0}, {FkRate, .6f, 0}, {FkSync, 0, 1}, {FkShift, 0, 0}, {FkReso, .45f, 0}, {FkDrive, .2f, 0}, {FkMix, .8f, 0}}},    // formant
    {8, {{FkDepth, .5f, 0}, {FkTime, .3f, 0}, {FkUp, 1, 0}, {FkDown, 1, 0}, {FkLow, 0, 0}, {FkMid, 0, 0}, {FkHigh, 0, 0}, {FkOut, 0, 0}}},                  // ott
    {6, {{FkMode, 2, 1}, {FkDrive, .4f, 0}, {FkBias, 0, 0}, {FkTone, .7f, 0}, {FkOut, -6, 0}, {FkMix, 1, 0}}},                                             // fold
    {5, {{FkHold, 0, 0}, {FkDiv, 3, 1}, {FkGate, 1, 0}, {FkDecay, 0, 0}, {FkShift, 0, 0}}},   // (v537) repeat
    {2, {{FkHold, 0, 0}, {FkTime, .5f, 0}}},                                                  // tape stop
    {3, {{FkHold, 0, 0}, {FkSpeed, .25f, 0}, {FkSize, 90, 0}}},                               // stretch
    {3, {{FkHold, 0, 0}, {FkDiv, 1, 1}, {FkDepth, .4f, 0}}},                                  // scratch
};
const KD* kdOf(int t, int k) { if (t < 0 || t >= FxTypes) return nullptr; for (int i = 0; i < kDefs[t].n; ++i) if (kDefs[t].ps[i].k == k) return &kDefs[t].ps[i]; return nullptr; }

// ---- the worklet's building blocks ----
struct DL {   // delay line, power-of-two buffer, Hermite reads (as the page's DL)
    std::vector<float> b; int m = 0, w = 0;
    void make(double n) { int s = 8; while (s < n + 8) s <<= 1; b.assign(s, 0.f); m = s - 1; w = 0; }
    void clear() { std::fill(b.begin(), b.end(), 0.f); w = 0; }
    inline void push(double x) { b[w] = (float)x; w = (w + 1) & m; }
    inline double tap(int d) const { return b[(w - d) & m]; }
    inline double rd(double d) const {
        if (d < 3) d = 3; const double p = w - d; const int i = (int)std::floor(p); const double f = p - i;
        const double x0 = b[(i - 1) & m], x1 = b[i & m], x2 = b[(i + 1) & m], x3 = b[(i + 2) & m];
        const double c1 = .5 * (x2 - x0), c2 = x0 - 2.5 * x1 + 2 * x2 - .5 * x3, c3 = .5 * (x3 - x0) + 1.5 * (x1 - x2);
        return ((c3 * f + c2) * f + c1) * f + x1;
    }
};
struct AP {   // Schroeder allpass on a delay line; mod = extra delay (interpolated read)
    DL d; int n = 0; double g = 0;
    void make(int n_, double g_, int ex = 0) { d.make(n_ + ex + 8); n = n_; g = g_; }
    inline double run(double x, double mod = 0) { const double z = mod != 0 ? d.rd(n + mod) : d.tap(n), w = x + g * z; d.push(w); return z - g * w; }
    inline double tap(int k) const { return d.tap(k); }
};
struct SVF {   // topology-preserving state variable filter
    double a = 0, b = 0, lp = 0, bp = 0, hp = 0;
    inline double run(double x, double g, double k) { const double a1 = 1 / (1 + g * (g + k)), a2 = g * a1, a3 = g * a2, v3 = x - b, v1 = a1 * a + a2 * v3, v2 = b + a2 * a + a3 * v3;
        a = 2 * v1 - a; b = 2 * v2 - b; lp = v2; bp = v1; hp = x - k * v1 - v2; return v2; }
};
inline double sclip(double x) { return x > 1.5 ? 1 : x < -1.5 ? -1 : x - x * x * x * .148148; }
const double DIVS[8] = {.25, 1. / 3, .5, .75, 2. / 3, 1, 1.5, 2};
inline double syncHz(int i, double bpm) { return std::max(0, std::min(4, i)) * bpm / 60; }
inline int rnd(double x) { return (int)std::floor(x + .5); }   // JS Math.round

// ---- Web Audio pieces for the stompboxes ----
void designBQ(int type, double f, double q, double sr, double* c) {   // 0 LP / 1 HP (Q in dB), 5 peaking (gain dB in q2)
    f = std::max(1.0, std::min(sr * .5 - 1, f)); const double w = TAU * f / sr, cs = std::cos(w), sn = std::sin(w);
    const double al = sn / (2 * std::pow(10.0, q / 20)), a0 = 1 + al, a1 = -2 * cs, a2 = 1 - al; double b0, b1, b2;
    if (type == 0) { b0 = (1 - cs) * .5; b1 = 1 - cs; b2 = b0; } else { b0 = (1 + cs) * .5; b1 = -(1 + cs); b2 = b0; }
    c[0] = b0 / a0; c[1] = b1 / a0; c[2] = b2 / a0; c[3] = a1 / a0; c[4] = a2 / a0;
}
void designPeak(double f, double q, double gainDb, double sr, double* c) {
    f = std::max(1.0, std::min(sr * .5 - 1, f)); const double A = std::pow(10.0, gainDb / 40), w = TAU * f / sr, cs = std::cos(w), sn = std::sin(w), al = sn / (2 * q);
    const double b0 = 1 + al * A, b1 = -2 * cs, b2 = 1 - al * A, a0 = 1 + al / A, a1 = -2 * cs, a2 = 1 - al / A;
    c[0] = b0 / a0; c[1] = b1 / a0; c[2] = b2 / a0; c[3] = a1 / a0; c[4] = a2 / a0;
}
inline double runBQ(const double* c, double* z, double x) { const double y = c[0] * x + z[0]; z[0] = c[1] * x - c[3] * y + z[1]; z[1] = c[2] * x - c[4] * y; return y; }
struct Smooth { double v = 0, t = 0, k = 0; void tau(double s, double sr) { k = std::exp(-1 / (s * sr)); } inline double next() { v = t + (v - t) * k; return v; } };
// half-band FIR decimator (2 in, 1 out)
struct HB {
    static constexpr int N = 63; double h[N]; double x[2 * N] = {}; int p = 0;
    HB() { const int M = N - 1; const double beta = 9;
        auto i0 = [](double v) { double s = 1, t = 1; for (int k = 1; k < 30; ++k) { t *= (v / (2 * k)) * (v / (2 * k)); s += t; } return s; };
        double sum = 0; for (int n = 0; n < N; ++n) { const double mm = n - M / 2.0, fc = .25, sc = mm == 0 ? 2 * fc : std::sin(2 * kPi * fc * mm) / (kPi * mm), r = 2.0 * n / M - 1;
            h[n] = sc * i0(beta * std::sqrt(std::max(0.0, 1 - r * r))) / i0(beta); sum += h[n]; }
        for (auto& c : h) c /= sum; }
    void clear() { std::memset(x, 0, sizeof x); p = 0; }
    inline void push(double s) { p = p == 0 ? N - 1 : p - 1; x[p] = s; x[p + N] = s; }
    inline double run(double a, double b) { push(a); push(b); double acc = 0; const double* v = &x[p]; for (int n = 0; n < N; ++n) acc += h[n] * v[n]; return acc; }
};
// half-band FIR interpolator (1 in, 2 out): the same filter on the zero-stuffed input, x2 gain
struct HBUp {
    HB f; double x[HB::N] = {}; int p = 0;   // the base-rate history
    void clear() { std::memset(x, 0, sizeof x); p = 0; }
    inline void run(double v, double& a, double& b) {
        p = p == 0 ? HB::N - 1 : p - 1; x[p] = v;
        double e = 0, o = 0; for (int k = 0; 2 * k < HB::N; ++k) { const double s = x[(p + k) % HB::N]; e += f.h[2 * k] * s; if (2 * k + 1 < HB::N) o += f.h[2 * k + 1] * s; }
        a = 2 * e; b = 2 * o;   // y[2n] from the even taps, y[2n+1] from the odd ones
    }
};
// (v534) the modular effects' pieces, as the page's BFX_MOD (211z)
inline double shiftRd(const DL& d, double ph, double W) { const double p2 = ph + .5 >= 1 ? ph - .5 : ph + .5; return d.rd(3 + ph * W) * (1 - std::fabs(2 * ph - 1)) + d.rd(3 + p2 * W) * (1 - std::fabs(2 * p2 - 1)); }
inline double lcosh(double x) { const double a = std::fabs(x); return a + std::log1p(std::exp(-2 * a)) - 0.69314718055994530942; }
inline double shF(int m, double x, double b) { return m == 0 ? std::tanh(x) : m == 1 ? (x > 1 ? 1 : x < -1 ? -1 : x) : m == 2 ? std::sin(x) : m == 3 ? std::fabs(x) : std::tanh(x + b) - std::tanh(b); }
inline double shA(int m, double x, double b) { if (m == 0) return lcosh(x); if (m == 1) { const double a = std::fabs(x); return a <= 1 ? x * x * .5 : a - .5; } if (m == 2) return -std::cos(x); if (m == 3) return x * std::fabs(x) * .5; return lcosh(x + b) - x * std::tanh(b); }
inline void xo3(SVF* F, double x, double a, double b, double* o) { const double K = 1.4142135623730951; F[0].run(x, a, K); F[1].run(F[0].lp, a, K); const double lo0 = F[1].lp; F[2].run(x, a, K); F[3].run(F[2].hp, a, K); const double up = F[3].hp;
    F[4].run(up, b, K); F[5].run(F[4].lp, b, K); o[1] = F[5].lp; F[6].run(up, b, K); F[7].run(F[6].hp, b, K); o[2] = F[7].hp; F[8].run(lo0, b, K); o[0] = lo0 - 2 * K * F[8].bp; }
const double kVow[5][3] = {{730, 1090, 2440}, {530, 1840, 2480}, {270, 2290, 3010}, {570, 840, 2410}, {300, 870, 2240}}, kVA[3] = {1, .63, .4};
}  // namespace

bool fxLaneOk(int t) { return t >= 0 && t < FxTypes && !(t >= FxOverdrive && t <= FxFuzz) && !(t >= FxCalm && t <= FxClipper) && t != FxSplit; }

int fxTypeOf(const std::string& t) { for (int i = 0; i < FxTypes; ++i) if (t == kTypeNames[i]) return i; return -1; }
int fxKeyOf(const std::string& k) { for (int i = 0; i < FkKeys; ++i) if (k == kKeyNames[i]) return i; return -1; }
bool fxHasKey(int t, int k) { return kdOf(t, k) != nullptr; }
float fxDefault(int t, int k) { const KD* d = kdOf(t, k); return d ? d->d : 0.f; }
bool fxDiscrete(int t, int k) { const KD* d = kdOf(t, k); return d && d->disc; }

// ---------------------------------------------------------------- the effect
struct Fx::Impl {
    int type; double SR; double bpm = 120;
    double p[FkKeys] = {}, c[FkKeys] = {}; bool has[FkKeys] = {};
    int byp = 0; double bk = 0; bool hasMix = false;
    float oL[128], oR[128];
    // state (each effect uses its own part)
    DL dl[2]; double ph = 0, ph2 = 0; double f2[2] = {}; double lp2[2] = {}, hp2[2] = {}; double t = 0;
    float xp[2][40] = {}, yp[2][40] = {}; double fb2[2] = {};
    SVF sv[2]; double env = 0;
    double lp = 0, fh = .8, fd = .7; DL dh, dd;   // rotary
    double w1 = 0, w2 = 0;                          // tape echo wow
    // plate
    DL pre; double bw = 0; AP ap4[4], mL, mR, aL, aR; DL d1L, d1R, d2L, d2R; double lpL = 0, lpR = 0, fL = 0, fR = 0, hpl = 0, hpr = 0, k1 = 1;
    // fdn
    const double* ms = nullptr; DL L8[8]; float z8[8] = {}, y8[8] = {}; AP di[4], diR[4]; DL ps; double pp = 0;
    // spring
    double hi2[2] = {};
    // stompbox
    Smooth sDry, sWet, sDrv, sLvl, sBlg, sTone; double cPre[5], cMid[5], cDc[5], cTone[5], cBl[5], zPre[2][2] = {}, zMid[2][2] = {}, zDc[2][2] = {}, zTone[2][2] = {}, zBl[2][2] = {};
    double lastTone = -1; float curve[4096]; HBUp upA[2], upB[2]; HB hbA[2], hbB[2]; std::vector<float> lat; int li = 0;
    // (v400) calm / dynamic eq / de-esser: a detector and two apply filters per band (the page keeps e, g and G in Float32Arrays)
    SVF dv[16], bL[16], bR[16]; float de[16] = {}, dg[16] = {}, dG[16] = {}; float clipPk = 0;
    double ts[4] = {}; int cn = 0; double hl = 0, hr = 0;   // (v423) tape's two one-pole stages per side, crush's sample hold
    // (v425) tape wobble, lofi, punch, drum bus, grain (the page keeps the same state in plain numbers)
    double q1 = 0, q2 = 0; uint32_t rs = 0; double hp1[2] = {}, ck = 0, ckl = 0;
    double ef = 0, es = 0, lo[2] = {}, lf = 0, lsv = 0, sp = 0; int arm = 1; SVF slx[2], shx[2]; double dcb[2] = {}, ce = 0;
    SVF snx[2], sdx; double he = 0, ei = 0, eo = 0, mg = 1;   // (v464) butter: the shack noise filters, its detector, the level match
    SVF eqf[2][9];   // (v476) eq / dj eq / high and low pass: up to nine filters per side (dj eq)
    struct Gr { int on = 0; double pos = 0, r = 1; int N = 1, k = 0; double gl = 1, gr = 1; } gv[24]; double W = 0, cd = 0;
    // (v534) modular: unison / harmony (one delay line, many readers), formant, fold, ott, split (lanes of sub effects)
    DL md; double mph[10] = {}, mdr[8] = {}, mdv[8] = {}, mrv[10] = {}, mpg[16] = {}; uint32_t mrs = 77777;
    SVF ff[2][3]; double fph = 0;
    double fx1[2] = {}, fa1[2] = {}, fdx[2] = {}, fdy[2] = {}; SVF ft[2]; int fm0 = -1;
    SVF xf[2][9]; double oe[3] = {}, oo[2][3] = {};
    DL tb2[2]; int ton = 0; double tx = 0, tpos = 0, tg2 = 1, tsp = 1, trd = 0, tph = 0; int trep = 0, tan = 0;   // (v537) the time effects (the page's tInit)
    Fx* sub[3][4] = {}; int ns[3] = {}; float laL[3][128] = {}, laR[3][128] = {}; double sef = 0, ses = 0, stg = 0;
    inline double rng() { uint32_t r = rs; r ^= r << 13; r ^= r >> 17; r ^= r << 5; rs = r; return r / 4294967296.0; }
    // (v426) tape: head bump, drift (a slow random wander) and dropouts, with their own random numbers (the page's this.r2)
    double tb[4] = {}; uint32_t rs2 = 55555; int tdc = 0, tdn = 0; double tdt = 0, td1 = 0, td2 = 0, tdg_t = 1, tdg = 1;
    inline double rng2() { uint32_t r = rs2; r ^= r << 13; r ^= r >> 17; r ^= r << 5; rs2 = r; return r / 4294967296.0; }
    static double svfG(double f, double sr) { return std::tan(kPi * std::min(std::max(f, 10.0), sr * .45) / sr); }
    void dynTimes(double& at, double& rl, double& gs) const { at = 1 - std::exp(-1 / (SR * (.0015 + (1 - c[FkSpeed]) * .01))); rl = 1 - std::exp(-1 / (SR * (.02 + (1 - c[FkSpeed]) * .2))); gs = 1 - std::exp(-1 / (SR * .004)); }

    void init() {   // the page's init(): everything back to its start (delay lines were sized at construction)
        for (auto& d : dl) d.clear(); ph = ph2 = 0; f2[0] = f2[1] = 0; lp2[0] = lp2[1] = hp2[0] = hp2[1] = 0; std::memset(xp, 0, sizeof xp); std::memset(yp, 0, sizeof yp); fb2[0] = fb2[1] = 0;
        for (int b = 0; b < 16; ++b) { dv[b] = bL[b] = bR[b] = SVF{}; de[b] = 0; dg[b] = 1; dG[b] = (float)svfG(300 * std::pow(40.0, b / 15.0), SR); }
        sv[0] = sv[1] = SVF{}; ts[0] = ts[1] = ts[2] = ts[3] = 0; cn = 0; hl = hr = 0;
        for (auto& side : eqf) for (auto& f : side) f = SVF{}; q1 = q2 = 0; rs = type == FxTape ? 22222 : type == FxLofi ? 33333 : type == FxButter ? 66666 : 44444; hp1[0] = hp1[1] = 0; ck = ckl = 0; ef = es = 0; lo[0] = lo[1] = 0; lf = lsv = sp = 0; arm = 1;
        slx[0] = slx[1] = shx[0] = shx[1] = SVF{}; dcb[0] = dcb[1] = 0; ce = 0; snx[0] = snx[1] = sdx = SVF{}; he = ei = eo = 0; mg = 1; for (auto& g : gv) g = Gr{}; W = 0; cd = 0;
        tb[0] = tb[1] = tb[2] = tb[3] = 0; rs2 = 55555; tdc = tdn = 0; tdt = td1 = td2 = 0; tdg_t = tdg = 1; env = 0; lp = 0; fh = .8; fd = .7; dh.clear(); dd.clear(); w1 = w2 = 0; hi2[0] = hi2[1] = 0;
        if (type == FxUnison || type == FxHarmony) { md.clear(); for (int v = 0; v < 10; ++v) mph[v] = type == FxUnison ? std::fmod(v * .37, 1.0) : 0; for (int v = 0; v < 8; ++v) mdr[v] = mdv[v] = 0; mrs = 77777; }
        for (auto& side : ff) for (auto& f : side) f = SVF{}; fph = 0; fx1[0] = fx1[1] = fa1[0] = fa1[1] = fdx[0] = fdx[1] = fdy[0] = fdy[1] = 0; ft[0] = ft[1] = SVF{}; fm0 = -1;
        for (auto& side : xf) for (auto& f : side) f = SVF{}; oe[0] = oe[1] = oe[2] = 0; sef = ses = stg = 0;
        tb2[0].clear(); tb2[1].clear(); ton = 0; tx = 0; tpos = 0; tg2 = 1; tsp = 1; trd = 0; tph = 0; trep = 0; tan = 0;
        switch (type) {
            case FxPingpong: t = SR * .25; break;
            case FxTapeecho: t = SR * .3; break;
            default: t = 0;
        }
        if (type == FxPlate) { pre.clear(); bw = 0; for (auto& a : ap4) a.d.clear(); mL.d.clear(); mR.d.clear(); aL.d.clear(); aR.d.clear(); d1L.clear(); d1R.clear(); d2L.clear(); d2R.clear(); lpL = lpR = fL = fR = hpl = hpr = 0; }
        if (type == FxHall || type == FxRoom || type == FxShimmer) { for (auto& d : L8) d.clear(); std::memset(z8, 0, sizeof z8); std::memset(y8, 0, sizeof y8); pre.clear(); for (auto& a : di) a.d.clear(); for (auto& a : diR) a.d.clear(); hpl = hpr = 0; ps.clear(); pp = 0; }
    }
    void make() {   // allocations: the page's constructor / init
        switch (type) {
            case FxChorus: dl[0].make(SR * .06); dl[1].make(SR * .06); break;
            case FxFlanger: dl[0].make(SR * .02); dl[1].make(SR * .02); break;
            case FxVibrato: dl[0].make(SR * .03); dl[1].make(SR * .03); break;
            case FxRotary: dh.make(SR * .01); dd.make(SR * .01); break;
            case FxPingpong: dl[0].make(SR * 2.2); dl[1].make(SR * 2.2); break;
            case FxTapeecho: dl[0].make(SR * 2.6); dl[1].make(SR * 2.6); break;
            case FxSpring: dl[0].make(SR * .12); dl[1].make(SR * .12); break;
            case FxTape: dl[0].make(SR * .04); dl[1].make(SR * .04); break;      // (v425, v426 room for drift)
            case FxLofi: dl[0].make(SR * .03); dl[1].make(SR * .03); break;
            case FxGrain: dl[0].make(SR * 3.2); dl[1].make(SR * 3.2); break;
            case FxUnison: md.make(SR * .2); break;     // (v534)
            case FxHarmony: md.make(SR * .4); break;
            case FxRepeat: case FxTapestop: case FxScratch: tb2[0].make(SR * 4.5); tb2[1].make(SR * 4.5); break;   // (v537)
            case FxStretch: tb2[0].make(SR * 6); tb2[1].make(SR * 6); break;
            case FxPlate: { const double k = SR / 29761 * 1.5; k1 = SR / 29761; auto R = [&](double v) { return (int)std::lround(v * k); };
                pre.make(SR * .26); ap4[0].make(R(142), .75); ap4[1].make(R(107), .75); ap4[2].make(R(379), .625); ap4[3].make(R(277), .625);
                mL.make(R(672), -.7, R(24)); mR.make(R(908), -.7, R(24)); d1L.make(R(4453)); d1R.make(R(4217)); aL.make(R(1800), .5); aR.make(R(2656), .5); d2L.make(R(3720)); d2R.make(R(3163)); break; }
            case FxHall: case FxRoom: case FxShimmer: {
                static const double H[8] = {37.1, 41.9, 47.3, 53.3, 59.9, 67.1, 73.7, 79.3}, RM[8] = {11.3, 13.7, 16.1, 19.3, 22.7, 25.9, 29.3, 33.1}, SH[8] = {43.1, 49.7, 55.3, 61.9, 67.3, 71.9, 79.1, 86.3};
                ms = type == FxHall ? H : type == FxRoom ? RM : SH;
                for (int j = 0; j < 8; ++j) L8[j].make(std::lround(ms[j] * SR * .001 * 2.2 + 64));
                pre.make(SR * .26); const double dl1[4] = {.0047, .0036, .0127, .0093}, dr1[4] = {.0053, .0031, .0119, .0101}, g[4] = {.7, .7, .62, .62};
                for (int k = 0; k < 4; ++k) { di[k].make((int)std::lround(SR * dl1[k] * 2), g[k]); diR[k].make((int)std::lround(SR * dr1[k] * 2), g[k]); }
                ps.make(SR * .2); break; }
            case FxOverdrive: case FxDistortion: case FxFuzz: {
                for (int i = 0; i < 4096; ++i) { const double x = i / 4095.0 * 2 - 1; double y;
                    if (type == FxOverdrive) y = x >= 0 ? std::tanh(x * 1.2) / std::tanh(1.2) : std::tanh(x * 1.05) / std::tanh(1.05) * .92;
                    else if (type == FxDistortion) y = std::max(-1.0, std::min(1.0, 1.15 * std::tanh(2.2 * x) / std::tanh(2.2)));
                    else { const double b = x + .18; y = b >= 0 ? 1 - std::exp(-b * 3.2) : -(1 - std::exp(b * 5.5)) * .75; y -= .4; }
                    curve[i] = (float)y; }
                const double hpF = type == FxOverdrive ? 720 : type == FxDistortion ? 260 : 90;
                designBQ(1, hpF, .6, SR, cPre); designPeak(type == FxOverdrive ? 900 : type == FxDistortion ? 1200 : 600, .8, type == FxOverdrive ? 4 : type == FxDistortion ? 2 : -3, SR, cMid);
                designBQ(1, 18, 1, SR, cDc);   // dc and bl keep Web Audio's default Q (1 dB)
                designBQ(0, hpF, 1, SR, cBl);
                for (auto* s : {&sDry, &sWet, &sDrv, &sLvl, &sBlg, &sTone}) s->tau(.02, SR);
                sDry.v = sDry.t = 0; sWet.v = sWet.t = 1; sDrv.v = sDrv.t = 1; sLvl.v = sLvl.t = 1; sBlg.v = sBlg.t = type == FxFuzz ? 0 : .9; sTone.v = sTone.t = 350;
                lat.assign(2 * 256, 0.f); li = 0; break; }
            default: break;
        }
        init();
    }

    // ---- the worklet's run() for each effect ----
    void run(const float* iL, const float* iR, int n) {
        switch (type) {
        case FxChorus: { const int V = std::max(1, std::min(4, rnd(c[FkVoices]))); const double norm = 1 / std::sqrt((double)V), base = c[FkDelay], dep = c[FkDepth] * 6, w = c[FkWidth] * .25;
            for (int i = 0; i < n; ++i) { ph += c[FkRate] / SR; if (ph >= 1) ph -= 1; dl[0].push(iL[i]); dl[1].push(iR[i]); double a = 0, b = 0;
                for (int v = 0; v < V; ++v) { const double o = (double)v / V; a += dl[0].rd((base + dep * .5 * (1 + std::sin(TAU * (ph + o)))) * SR * .001); b += dl[1].rd((base + dep * .5 * (1 + std::sin(TAU * (ph + o + w)))) * SR * .001); }
                oL[i] = (float)(a * norm); oR[i] = (float)(b * norm); } break; }
        case FxFlanger: { const double st = c[FkStereo] / 360;
            for (int i = 0; i < n; ++i) { ph += c[FkRate] / SR; if (ph >= 1) ph -= 1;
                for (int ch = 0; ch < 2; ++ch) { const double x = ch ? iR[i] : iL[i], u = .5 - .5 * std::cos(TAU * (ph + (ch ? st : 0))), d = std::max(.08, c[FkManual] + c[FkDepth] * 5 * u) * SR * .001;
                    DL& D = dl[ch]; D.push(x + sclip(c[FkFeedback] * f2[ch])); const double y = D.rd(d); f2[ch] = y; (ch ? oR : oL)[i] = (float)y; } } break; }
        case FxPhaser: { const int S = std::max(2, std::min(12, rnd(c[FkStages] / 2) * 2)); const double st = c[FkStereo] / 360;
            for (int i = 0; i < n; ++i) { ph += c[FkRate] / SR; if (ph >= 1) ph -= 1;
                for (int ch = 0; ch < 2; ++ch) { const double lfo = std::sin(TAU * (ph + (ch ? st : 0))); double f = c[FkCenter] * std::pow(2.0, c[FkDepth] * 3 * lfo); if (f < 20) f = 20; else if (f > SR * .45) f = SR * .45;
                    const double tt = std::tan(kPi * f / SR), a = (tt - 1) / (tt + 1); float* X = xp[ch]; float* Y = yp[ch]; double v = (ch ? iR[i] : iL[i]) + sclip(c[FkFeedback] * fb2[ch]);
                    for (int k = 0; k < S; ++k) { const double y = a * v + X[k] - a * Y[k]; X[k] = (float)v; Y[k] = (float)y; v = y; }   // the arrays are Float32, v stays a double
                    fb2[ch] = v; (ch ? oR : oL)[i] = (float)v; } } break; }
        case FxTremolo: case FxAutopan: { const double hz = c[FkSync] > 0 ? syncHz(rnd(c[FkSync]), bpm) : c[FkRate], st = c[FkStereo] * .5;
            for (int i = 0; i < n; ++i) { ph += hz / SR; if (ph >= 1) ph -= 1;
                const double s1 = std::sin(TAU * ph), s2 = std::sin(TAU * (ph + st)), sh = c[FkShape];
                const double m1 = (1 - sh) * s1 + sh * std::max(-1.0, std::min(1.0, s1 * 6)), m2 = (1 - sh) * s2 + sh * std::max(-1.0, std::min(1.0, s2 * 6));
                oL[i] = (float)(iL[i] * (1 - c[FkDepth] * (.5 - .5 * m1))); oR[i] = (float)(iR[i] * (1 - c[FkDepth] * (.5 - .5 * m2))); } break; }
        case FxVibrato: { const double st = c[FkStereo] * .25;
            for (int i = 0; i < n; ++i) { ph += c[FkRate] / SR; if (ph >= 1) ph -= 1; dl[0].push(iL[i]); dl[1].push(iR[i]);
                oL[i] = (float)dl[0].rd((5 + c[FkDepth] * 4 * std::sin(TAU * ph)) * SR * .001); oR[i] = (float)dl[1].rd((5 + c[FkDepth] * 4 * std::sin(TAU * (ph + st))) * SR * .001); } break; }
        case FxRotary: { const bool fast = c[FkSpeed] > .5; const double th = fast ? 6.8 : .8, td = fast ? 5.9 : .7, kh = 1 - std::exp(-1 / (SR * .7)), kd = 1 - std::exp(-1 / (SR * 2.6)), a = 1 - std::exp(-TAU * 800 / SR);
            const double dr = 1 + c[FkDrive] * 8, dn = 1 / std::tanh(dr), wd = c[FkWidth] * kPi * .5;
            for (int i = 0; i < n; ++i) { fh += (th - fh) * kh; fd += (td - fd) * kd; ph += fh / SR; if (ph >= 1) ph -= 1; ph2 += fd / SR; if (ph2 >= 1) ph2 -= 1;
                double x = (iL[i] + (double)iR[i]) * .5; if (c[FkDrive] > .01) x = std::tanh(x * dr) * dn; lp += a * (x - lp); const double lo = lp, hi = x - lo; dh.push(hi); dd.push(lo);
                const double h = TAU * ph, d = TAU * ph2, msr = SR * .001;
                const double hl = dh.rd((1.2 + .6 * std::sin(h + wd)) * msr) * (.68 + .32 * (.5 + .5 * std::cos(h + wd))), hr = dh.rd((1.2 + .6 * std::sin(h - wd)) * msr) * (.68 + .32 * (.5 + .5 * std::cos(h - wd)));
                const double ll = dd.rd((1 + .2 * std::sin(d + wd)) * msr) * (.8 + .2 * std::cos(d + wd)), lr = dd.rd((1 + .2 * std::sin(d - wd)) * msr) * (.8 + .2 * std::cos(d - wd));
                oL[i] = (float)((hl + ll) * .5); oR[i] = (float)((hr + lr) * .5); } break; }
        case FxCalm: { const double k = 1 / (1.5 + c[FkSharp] * 6), gmin = std::pow(10.0, -c[FkDepth] * 12 / 20); double at, rl, gs; dynTimes(at, rl, gs); const bool dl = c[FkDelta] > .5;
            for (int i = 0; i < n; ++i) { const double xl = iL[i], xr = iR[i], m = (xl + xr) * .5;
                for (int b = 0; b < 16; ++b) { dv[b].run(m, dG[b], k); const double a = std::fabs(dv[b].bp * k), e = de[b]; de[b] = (float)(e + (a > e ? at : rl) * (a - e)); }
                double yl = xl, yr = xr;
                for (int b = 0; b < 16; ++b) { double s = 0; int q = 0; for (int j = b - 2; j <= b + 2; ++j) { if (j == b || j < 0 || j > 15) continue; s += de[j]; ++q; }
                    const double ov = de[b] / (s / q + 1e-7), tg = ov > 1.25 ? std::max(gmin, 1.25 / ov) : 1; dg[b] = (float)(dg[b] + gs * (tg - dg[b]));
                    const double cut = 1 - dg[b]; bL[b].run(xl, dG[b], k); bR[b].run(xr, dG[b], k); yl -= cut * bL[b].bp * k; yr -= cut * bR[b].bp * k; }
                if (dl) { oL[i] = (float)(xl - yl); oR[i] = (float)(xr - yr); } else { oL[i] = (float)yl; oR[i] = (float)yr; } } break; }
        case FxDyneq: { const double k = 1 / 1.4, F[3] = {c[FkF1], c[FkF2], c[FkF3]}, Rg[3] = {c[FkG1], c[FkG2], c[FkG3]}; float G[3]; for (int b = 0; b < 3; ++b) G[b] = (float)svfG(F[b], SR);
            double at, rl, gs; dynTimes(at, rl, gs); const double th = c[FkThresh];
            for (int i = 0; i < n; ++i) { const double xl = iL[i], xr = iR[i], m = (xl + xr) * .5; double yl = xl, yr = xr;
                for (int b = 0; b < 3; ++b) { dv[b].run(m, G[b], k); const double a = std::fabs(dv[b].bp * k), e = de[b]; de[b] = (float)(e + (a > e ? at : rl) * (a - e));
                    const double ov = std::max(0.0, 20 * std::log10(de[b] + 1e-9) - th), tg = std::pow(10.0, Rg[b] * std::min(1.0, ov / 12) / 20); dg[b] = (float)(dg[b] + gs * (tg - dg[b]));
                    const double d = dg[b] - 1; bL[b].run(xl, G[b], k); bR[b].run(xr, G[b], k); yl += d * bL[b].bp * k; yr += d * bR[b].bp * k; }
                oL[i] = (float)yl; oR[i] = (float)yr; } break; }
        case FxDeess: { const double k = 1 / 1.5, G = svfG(c[FkFreq], SR), at = 1 - std::exp(-1 / (SR * .0008)), rl = 1 - std::exp(-1 / (SR * .06)), gs = 1 - std::exp(-1 / (SR * .002)); const bool dl = c[FkDelta] > .5;
            for (int i = 0; i < n; ++i) { const double xl = iL[i], xr = iR[i]; dv[0].run((xl + xr) * .5, G, k); const double a = std::fabs(dv[0].bp * k), e = de[0]; de[0] = (float)(e + (a > e ? at : rl) * (a - e));
                const double ov = std::max(0.0, 20 * std::log10(de[0] + 1e-9) - c[FkThresh]), tg = std::pow(10.0, -std::min(c[FkRange], ov * .8) / 20); dg[0] = (float)(dg[0] + gs * (tg - dg[0]));
                bL[0].run(xl, G, k); bR[0].run(xr, G, k); const double bl = bL[0].bp * k, br = bR[0].bp * k;
                if (dl) { oL[i] = (float)bl; oR[i] = (float)br; } else { const double d = dg[0] - 1; oL[i] = (float)(xl + d * bl); oR[i] = (float)(xr + d * br); } } break; }
        case FxClipper: { const double d = std::pow(10.0, c[FkDrive] / 20), cl = std::pow(10.0, c[FkCeiling] / 20), s = c[FkSoft];
            for (int i = 0; i < n; ++i) for (int ch = 0; ch < 2; ++ch) { const double u = (ch ? iR[i] : iL[i]) * d / cl; if (std::fabs(u) > clipPk) clipPk = (float)std::fabs(u); const double h = u > 1 ? 1 : u < -1 ? -1 : u, y = cl * ((1 - s) * h + s * std::tanh(u)); (ch ? oR : oL)[i] = (float)y; } break; }
        case FxTape: {   // (v423, v425 wow / flutter / hiss, v426 wow rate / drift / age / bump) as the page's FX.tape
            const double g = 1 + c[FkDrive] * 7, nm = std::pow(g, -.75), f = std::min(3500 * std::pow(5.5, c[FkTone]), SR * .45), a = 1 - std::exp(-TAU * f / SR);
            const double dw = c[FkWow] * 3e-3 * SR, df = c[FkFlutter] * .25e-3 * SR, hs = c[FkHiss] * .012, wr = (c[FkRate] > 0 ? c[FkRate] : .55) / SR, dd = c[FkDrift] * 6e-3 * SR, ag = c[FkAge];
            const double bu = c[FkBump] * 1.4, ab = 1 - std::exp(-TAU * 100 / SR), kd = 1 - std::exp(-TAU * .6 / SR), ka = 1 - std::exp(-1 / (SR * .006));
            for (int i = 0; i < n; ++i) { const double yl = std::tanh(g * iL[i]) * nm, yr = std::tanh(g * iR[i]) * nm;
                ts[0] += a * (yl - ts[0]); ts[1] += a * (ts[0] - ts[1]); ts[2] += a * (yr - ts[2]); ts[3] += a * (ts[2] - ts[3]);
                tb[0] += ab * (ts[1] - tb[0]); tb[1] += ab * (tb[0] - tb[1]); tb[2] += ab * (ts[3] - tb[2]); tb[3] += ab * (tb[2] - tb[3]);
                q1 += wr; if (q1 >= 1) q1 -= 1; q2 += 6.5 / SR; if (q2 >= 1) q2 -= 1;
                if (--tdc <= 0) { tdc = rnd(SR / 3); tdt = rng2() * 2 - 1; } td1 += kd * (tdt - td1); td2 += kd * (td1 - td2);
                if (tdn > 0) { if (--tdn == 0) tdg_t = 1; } else if (rng2() < ag * 1.5 / SR) { tdn = rnd(SR * (.03 + .12 * rng2())); tdg_t = 1 - ag * .8 * (.5 + .5 * rng2()); }
                tdg += ka * (tdg_t - tdg);
                const double d = 3 + dw * (1 + std::sin(TAU * q1)) + df * (1 + std::sin(TAU * q2)) + dd * (1 + td2); dl[0].push(ts[1] + bu * tb[1]); dl[1].push(ts[3] + bu * tb[3]);
                const double nl = rng() - .5, nr = rng() - .5; oL[i] = (float)(dl[0].rd(d) * tdg + hs * nl); oR[i] = (float)(dl[1].rd(d) * tdg + hs * nr); } break; }
        case FxLofi: {   // (v425) as the page's FX.lofi
            const double g = 1 + c[FkDrive] * 6, nm = std::pow(g, -.75), f = std::min(1200 * std::pow(16.0, c[FkTone]), SR * .45), a = 1 - std::exp(-TAU * f / SR), ah = 1 - std::exp(-TAU * 150 / SR);
            const double dw = c[FkWobble] * 4e-3 * SR, df = c[FkWobble] * .3e-3 * SR, st = std::pow(2.0, rnd(c[FkBits]) - 1), hs = c[FkNoise] * .01, cp = c[FkNoise] * 12 / SR, ca = 1 - std::exp(-TAU * 2500 / SR);
            for (int i = 0; i < n; ++i) { double xl = std::tanh(g * iL[i]) * nm, xr = std::tanh(g * iR[i]) * nm; hp1[0] += ah * (xl - hp1[0]); hp1[1] += ah * (xr - hp1[1]); xl -= hp1[0]; xr -= hp1[1];
                ts[0] += a * (xl - ts[0]); ts[1] += a * (ts[0] - ts[1]); ts[2] += a * (xr - ts[2]); ts[3] += a * (ts[2] - ts[3]);
                q1 += .4 / SR; if (q1 >= 1) q1 -= 1; q2 += 5.5 / SR; if (q2 >= 1) q2 -= 1;
                const double d = 3 + dw * (1 + std::sin(TAU * q1)) + df * (1 + std::sin(TAU * q2)); dl[0].push(ts[1]); dl[1].push(ts[3]);
                double yl = dl[0].rd(d), yr = dl[1].rd(d); yl = yl > 1 ? 1 : yl < -1 ? -1 : yl; yr = yr > 1 ? 1 : yr < -1 ? -1 : yr; yl = rnd(yl * st) / st; yr = rnd(yr * st) / st;
                const double r1 = rng(), r2 = rng(), r3 = rng(); if (r1 < cp) ck = (r2 - .5) * .6 * c[FkNoise]; ckl += ca * (ck - ckl); ck *= .5;
                oL[i] = (float)(yl + hs * (r3 - .5) + ckl); oR[i] = (float)(yr + hs * (r2 - .5) + ckl); } break; }
        case FxPunch: {  // (v425) as the page's FX.punch
            const double af = 1 - std::exp(-1 / (SR * .0005)), rf = 1 - std::exp(-1 / (SR * .02)), as = 1 - std::exp(-1 / (SR * .015)), rs_ = 1 - std::exp(-1 / (SR * .12));
            const double g = 1 + c[FkDrive] * 5, nm = std::pow(g, -.7), al = 1 - std::exp(-TAU * 120 / SR), la = 1 - std::exp(-1 / (SR * .002)), lr = 1 - std::exp(-1 / (SR * .15)), ls_ = 1 - std::exp(-1 / (SR * .04));
            const double cg = 1 + c[FkClip], pp = 2 + c[FkClip] * 18, fq = c[FkFreq] / SR, pu = c[FkPunch] * 1.5, su = c[FkSustain] * 1.5, sb = c[FkSub] * 1.5;
            for (int i = 0; i < n; ++i) { const double xl = iL[i], xr = iR[i], x = std::max(std::fabs(xl), std::fabs(xr));
                ef += (x > ef ? af : rf) * (x - ef); es += (x > es ? as : rs_) * (x - es);
                const double r = ef / (es + 1e-5); double gn = 1; if (r > 1) gn *= std::min(4.0, std::pow(r, pu)); else gn *= std::max(.25, std::min(4.0, std::pow(1 / (r + 1e-5), su)));
                double yl = std::tanh(g * xl * gn) * nm, yr = std::tanh(g * xr * gn) * nm;
                const double m = .5 * (xl + xr); lo[0] += al * (m - lo[0]); lo[1] += al * (lo[0] - lo[1]); const double lv = std::fabs(lo[1]);
                lf += (lv > lf ? la : lr) * (lv - lf); lsv += ls_ * (lv - lsv);
                if (arm && lf > lsv * 1.6 + .003) { sp = 0; arm = 0; } else if (lf < lsv * 1.1) arm = 1;
                sp += fq; if (sp >= 1) sp -= 1; const double sv = std::sin(TAU * sp) * lf * sb; yl += sv; yr += sv;
                if (c[FkClip] > 0) { yl *= cg; yr *= cg; yl = yl / std::pow(1 + std::pow(std::fabs(yl), pp), 1 / pp); yr = yr / std::pow(1 + std::pow(std::fabs(yr), pp), 1 / pp); }
                oL[i] = (float)yl; oR[i] = (float)yr; } break; }
        case FxDrumbus: {   // (v425) as the page's FX.drumbus
            const double gl = std::tan(kPi * 90 / SR), gh = std::tan(kPi * std::min(6000.0, SR * .45) / SR), af = 1 - std::exp(-1 / (SR * .0008)), rf = 1 - std::exp(-1 / (SR * .03));
            const double as = 1 - std::exp(-1 / (SR * .02)), rs_ = 1 - std::exp(-1 / (SR * .15)), gc = 1 + c[FkCrunch] * 8, nc = std::pow(gc, -.6), o = std::tanh(gc * .1), adc = 1 - std::exp(-TAU * 12 / SR);
            const double ca = 1 - std::exp(-1 / (SR * .01)), cr = 1 - std::exp(-1 / (SR * .12)), th = .18, ex = 1 - 1 / (1 + c[FkGlue] * 3), mk = 1 + c[FkGlue] * .7, bo = c[FkBoom] * 2.2, ai = c[FkAir] * 1.6, pu = c[FkPunch] * 1.2;
            for (int i = 0; i < n; ++i) { double xl = iL[i], xr = iR[i];
                slx[0].run(xl, gl, 1.2); slx[1].run(xr, gl, 1.2); xl += bo * slx[0].lp; xr += bo * slx[1].lp;
                const double x = std::max(std::fabs(xl), std::fabs(xr)); ef += (x > ef ? af : rf) * (x - ef); es += (x > es ? as : rs_) * (x - es);
                const double r = ef / (es + 1e-5), gn = r > 1 ? std::min(3.0, std::pow(r, pu)) : 1; xl *= gn; xr *= gn;
                if (c[FkCrunch] > 0) { xl = (std::tanh(gc * (xl + .1)) - o) * nc; xr = (std::tanh(gc * (xr + .1)) - o) * nc; dcb[0] += adc * (xl - dcb[0]); dcb[1] += adc * (xr - dcb[1]); xl -= dcb[0]; xr -= dcb[1]; }
                shx[0].run(xl, gh, 1.4); shx[1].run(xr, gh, 1.4); xl += ai * shx[0].hp; xr += ai * shx[1].hp;
                const double v = std::max(std::fabs(xl), std::fabs(xr)); ce += (v > ce ? ca : cr) * (v - ce); const double gr = ce > th ? std::pow(th / ce, ex) : 1;
                oL[i] = (float)(xl * gr * mk); oR[i] = (float)(xr * gr * mk); } break; }
        case FxEq: {   // (v476) as the page's FX.eq: low shelf, two bells, high shelf (Cytomic SVF forms), output
            auto F = [&](double f) { return std::tan(kPi * std::min(f, SR * .45) / SR); }; auto DBA = [](double d) { return std::pow(10.0, d / 40); };
            const double A1 = DBA(c[FkLg]), A2 = DBA(c[FkLmg]), A3 = DBA(c[FkHmg]), A4 = DBA(c[FkHg]), Q = std::max(.1, (double)c[FkQ]);
            const double g1 = F(c[FkLf]) / std::sqrt(A1), k1 = std::sqrt(2.0), g2 = F(c[FkLmf]), k2 = 1 / (Q * A2), g3 = F(c[FkHmf]), k3 = 1 / (Q * A3), g4 = F(c[FkHf]) * std::sqrt(A4), k4 = std::sqrt(2.0), og = std::pow(10.0, c[FkOut] / 20);
            for (int ch = 0; ch < 2; ++ch) { const float* I = ch ? iR : iL; float* O = ch ? oR : oL; SVF* E = eqf[ch];
                for (int i = 0; i < n; ++i) { double x = I[i];
                    E[0].run(x, g1, k1); x = x + k1 * (A1 - 1) * E[0].bp + (A1 * A1 - 1) * E[0].lp;
                    E[1].run(x, g2, k2); x = x + k2 * (A2 * A2 - 1) * E[1].bp;
                    E[2].run(x, g3, k3); x = x + k3 * (A3 * A3 - 1) * E[2].bp;
                    E[3].run(x, g4, k4); x = A4 * A4 * x + k4 * (1 - A4) * A4 * E[3].bp + (1 - A4 * A4) * E[3].lp;
                    O[i] = (float)(x * og); } } break; }
        case FxDjeq: {   // (v476) as the page's FX.djeq: Linkwitz-Riley 4 crossovers at 300 Hz / 3 kHz, the low band through the second's allpass; -40 dB = off
            auto G = [](double v) { return v <= -.99 ? 0.0 : std::pow(10.0, (v < 0 ? -40 * v * v : 6 * v) / 20); };   /* -1 kill, 0 = 0 dB, +1 = +6 dB */ const double gl = G(c[FkLow]), gm = G(c[FkMid]), gh = G(c[FkHigh]);
            const double a = std::tan(kPi * std::min(300.0, SR * .45) / SR), b = std::tan(kPi * std::min(3000.0, SR * .45) / SR), K = std::sqrt(2.0);
            for (int ch = 0; ch < 2; ++ch) { const float* I = ch ? iR : iL; float* O = ch ? oR : oL; SVF* F = eqf[ch];
                for (int i = 0; i < n; ++i) { const double x = I[i];
                    F[0].run(x, a, K); F[1].run(F[0].lp, a, K); const double lo0 = F[1].lp; F[2].run(x, a, K); F[3].run(F[2].hp, a, K); const double up = F[3].hp;
                    F[4].run(up, b, K); F[5].run(F[4].lp, b, K); const double mi = F[5].lp; F[6].run(up, b, K); F[7].run(F[6].hp, b, K); const double hi = F[7].hp;
                    F[8].run(lo0, b, K); const double lo = lo0 - 2 * K * F[8].bp;
                    O[i] = (float)(lo * gl + mi * gm + hi * gh); } } break; }
        case FxHpf: case FxLpf: {   // (v476) as the page's FX.hpf / FX.lpf: 12 dB (one stage) or 24 dB (two, Butterworth), resonance on the last
            const bool hp = type == FxHpf, two = c[FkSlope] >= .5; const double g = std::tan(kPi * std::min(std::max(10.0, (double)c[FkFreq]), SR * .45) / SR), r = std::max(0.0, std::min(1.0, (double)c[FkReso]));
            const double kA = two ? 1.8478 : 1.4142 * (1 - r) + .1 * r, kB = .7654 * (1 - r) + .1 * r;
            for (int ch = 0; ch < 2; ++ch) { const float* I = ch ? iR : iL; float* O = ch ? oR : oL; SVF* E = eqf[ch];
                for (int i = 0; i < n; ++i) { E[0].run(I[i], g, kA); double y = hp ? E[0].hp : E[0].lp; if (two) { E[1].run(y, g, kB); y = hp ? E[1].hp : E[1].lp; } O[i] = (float)y; } } break; }
        case FxButter: {   // (v464) as the page's FX.butter
            const double A = c[FkAmount], gl = std::tan(kPi * 70 / SR), gh = std::tan(kPi * std::min(7500.0, SR * .45) / SR), gd = std::tan(kPi * std::min(5000.0, SR * .45) / SR), gz = std::tan(kPi * std::min(6000.0, SR * .45) / SR);
            const double af = 1 - std::exp(-1 / (SR * .0008)), rf = 1 - std::exp(-1 / (SR * .03)), as = 1 - std::exp(-1 / (SR * .02)), rs_ = 1 - std::exp(-1 / (SR * .15)), ha = 1 - std::exp(-1 / (SR * .0005)), hr = 1 - std::exp(-1 / (SR * .06));
            const double ca = 1 - std::exp(-1 / (SR * .01)), cr = 1 - std::exp(-1 / (SR * .12)), th = .2, ex = 1 - 1 / (1 + c[FkGlue] * A * 3), mk = 1 + c[FkGlue] * A * .6, la = 1 - std::exp(-1 / (SR * .3));
            const double bo = c[FkBoom] * A * 2.4, sk = c[FkShack] * A * 1.2, pu = c[FkPunch] * A * 1.3, su = c[FkSustain] * A * 1.2, dr = c[FkDrive] * A, gs = 1 + dr * 5, ns = std::pow(gs, -.6), ai = c[FkAir] * A * 1.5;
            for (int i = 0; i < n; ++i) { const double xl0 = iL[i], xr0 = iR[i]; double xl = xl0, xr = xr0;
                slx[0].run(xl, gl, 1.3); slx[1].run(xr, gl, 1.3); xl += bo * slx[0].lp; xr += bo * slx[1].lp;
                const double x = std::max(std::fabs(xl), std::fabs(xr)); ef += (x > ef ? af : rf) * (x - ef); es += (x > es ? as : rs_) * (x - es);
                const double r = ef / (es + 1e-5), g = r > 1 ? std::min(3.0, std::pow(r, pu)) : std::min(3.0, std::pow(1 / (r + 1e-5), su)); xl *= g; xr *= g;
                if (sk > 0) { sdx.run(.5 * (xl0 + xr0), gd, 1.4); const double h = std::fabs(sdx.hp); he += (h > he ? ha : hr) * (h - he);
                    const double z1 = rng() * 2 - 1, z2 = rng() * 2 - 1; snx[0].run(z1, gz, 1.6); snx[1].run(z2, gz, 1.6); xl += sk * he * snx[0].hp; xr += sk * he * snx[1].hp; }
                if (dr > 0) { xl = std::tanh(gs * xl) * ns; xr = std::tanh(gs * xr) * ns; }
                shx[0].run(xl, gh, 1.4); shx[1].run(xr, gh, 1.4); xl += ai * shx[0].hp; xr += ai * shx[1].hp;
                const double v = std::max(std::fabs(xl), std::fabs(xr)); ce += (v > ce ? ca : cr) * (v - ce); const double gr = ce > th ? std::pow(th / ce, ex) : 1; xl *= gr * mk; xr *= gr * mk;
                ei += la * (.5 * (xl0 * xl0 + xr0 * xr0) - ei); eo += la * (.5 * (xl * xl + xr * xr) - eo);
                const double t2 = eo > 1e-9 ? std::min(4.0, std::max(.25, std::sqrt((ei + 1e-12) / eo))) : 1; mg += la * (t2 - mg);
                oL[i] = (float)(xl * mg); oR[i] = (float)(xr * mg); } break; }
        case FxGrain: {  // (v425) as the page's FX.grain
            const int N = std::max(16, rnd(c[FkSize] * .001 * SR)); const double dens = c[FkDensity]; const bool fz = c[FkFreeze] >= .5; const double lim = dl[0].m - 16;
            const double norm = 1 / std::sqrt(std::max(1.0, dens * c[FkSize] * .001 * .6));
            for (int i = 0; i < n; ++i) { if (!fz) { dl[0].push(iL[i]); dl[1].push(iR[i]); W += 1; }
                if (--cd <= 0) { const double r1 = rng(), r2 = rng(), r3 = rng(), r4 = rng(); cd = SR / dens * (.5 + r1);
                    double r = std::pow(2.0, (c[FkPitch] + (r2 - .5) * 2 * c[FkDrift] * 7) / 12); r = r < .25 ? .25 : r > 4 ? 4 : r;
                    double back = 3 + (fz ? N * r : std::max(0.0, N * (r - 1))) + c[FkSpread] * r3 * SR; if (back + N * std::max(0.0, 1 - r) > lim) back = lim - N * std::max(0.0, 1 - r);
                    for (int k = 0; k < 24; ++k) { Gr& v = gv[k]; if (v.on) continue; const double p = (r4 - .5) * c[FkSpread]; v.on = 1; v.pos = W - back; v.r = r; v.N = N; v.k = 0; v.gl = 1 - std::max(0.0, p); v.gr = 1 + std::min(0.0, p); break; } }
                double a = 0, b = 0;
                for (int k = 0; k < 24; ++k) { Gr& v = gv[k]; if (!v.on) continue; const double w = .5 - .5 * std::cos(TAU * v.k / v.N), d = W - v.pos;
                    if (d >= 3 && d < lim) { a += dl[0].rd(d) * w * v.gl; b += dl[1].rd(d) * w * v.gr; }
                    v.pos += v.r; if (++v.k >= v.N) v.on = 0; }
                oL[i] = (float)(a * norm); oR[i] = (float)(b * norm); } break; }
        case FxCrush: {  // (v423) fewer bits and a sample hold (rate = hold every n samples), as the page's FX.crush
            const double st = std::pow(2.0, rnd(c[FkBits]) - 1); const int h = std::max(1, rnd(c[FkRate]));
            auto q = [st](double x) { x = x > 1 ? 1 : x < -1 ? -1 : x; return rnd(x * st) / st; };
            for (int i = 0; i < n; ++i) { if (cn <= 0) { hl = q(iL[i]); hr = q(iR[i]); cn = h; } --cn; oL[i] = (float)hl; oR[i] = (float)hr; } break; }
        case FxRingmod: {
            for (int i = 0; i < n; ++i) { ph2 += .13 / SR; if (ph2 >= 1) ph2 -= 1; const double f = c[FkFreq] * (1 + c[FkDrift] * .15 * std::sin(TAU * ph2)); ph += f / SR; if (ph >= 1) ph -= 1;
                const double m = std::sin(TAU * ph); oL[i] = (float)(iL[i] * m); oR[i] = (float)(iR[i] * m); } break; }
        case FxAutowah: { const double at = 1 - std::exp(-1 / (SR * .003)), rl = 1 - std::exp(-1 / (SR * c[FkDecay])), k = 1 / c[FkReso]; const bool bp = c[FkMode] > .5;
            for (int i = 0; i < n; ++i) { const double r = std::fabs(iL[i] + (double)iR[i]) * .5; env += (r > env ? at : rl) * (r - env);
                double f = c[FkFreq] * std::pow(2.0, c[FkRange] * std::min(1.0, env * c[FkSens] * 10)); if (f > SR * .45) f = SR * .45;
                const double g = std::tan(kPi * f / SR); sv[0].run(iL[i], g, k); sv[1].run(iR[i], g, k);
                oL[i] = (float)(bp ? sv[0].bp * k * 2.2 : sv[0].lp * 1.4); oR[i] = (float)(bp ? sv[1].bp * k * 2.2 : sv[1].lp * 1.4); } break; }
        case FxAutofilter: { const double hz = c[FkSync] > 0 ? syncHz(rnd(c[FkSync]), bpm) : c[FkRate], k = 1 / c[FkReso], st = c[FkStereo] * .5; const int ty = rnd(c[FkType]);
            for (int i = 0; i < n; ++i) { ph += hz / SR; if (ph >= 1) ph -= 1;
                for (int ch = 0; ch < 2; ++ch) { double f = c[FkFreq] * std::pow(2.0, c[FkDepth] * 3 * std::sin(TAU * (ph + (ch ? st : 0)))); if (f < 20) f = 20; else if (f > SR * .45) f = SR * .45;
                    SVF& F = sv[ch]; F.run(ch ? iR[i] : iL[i], std::tan(kPi * f / SR), k); const double y = ty == 0 ? F.lp : ty == 1 ? F.bp * k : F.hp; (ch ? oR : oL)[i] = (float)y; } } break; }
        case FxPingpong: { const int si = rnd(c[FkSync]); const double tgt = (si > 0 ? DIVS[std::min(8, si) - 1] * 60 / bpm : c[FkTime]) * SR, kt = 1 - std::exp(-1 / (SR * .08)), a = 1 - std::exp(-TAU * c[FkTone] / SR), ah = 1 - std::exp(-TAU * 90 / SR), w = c[FkWidth];
            for (int i = 0; i < n; ++i) { t += (tgt - t) * kt; const double yl = dl[0].rd(t), yr = dl[1].rd(t);
                lp2[0] += a * (yl - lp2[0]); lp2[1] += a * (yr - lp2[1]); hp2[0] += ah * (lp2[0] - hp2[0]); hp2[1] += ah * (lp2[1] - hp2[1]);
                const double fl = lp2[0] - hp2[0], fr = lp2[1] - hp2[1], m = (iL[i] + (double)iR[i]) * .5;
                dl[0].push(m + sclip(c[FkFeedback] * fr)); dl[1].push(sclip(c[FkFeedback] * fl));
                oL[i] = (float)(yl * (.5 + .5 * w) + yr * (.5 - .5 * w)); oR[i] = (float)(yr * (.5 + .5 * w) + yl * (.5 - .5 * w)); } break; }
        case FxTapeecho: { const int si = rnd(c[FkSync]); const double tgt = (si > 0 ? DIVS[std::min(8, si) - 1] * 60 / bpm : c[FkTime]) * SR, kt = 1 - std::exp(-1 / (SR * .25)), a = 1 - std::exp(-TAU * c[FkTone] / SR), ah = 1 - std::exp(-TAU * 110 / SR);
            const double dr = 1 + c[FkDrive] * 4, dn = 1 / std::tanh(dr);
            for (int i = 0; i < n; ++i) { t += (tgt - t) * kt; w1 += .6 / SR; if (w1 >= 1) w1 -= 1; w2 += 5.7 / SR; if (w2 >= 1) w2 -= 1;
                const double mod = 1 + c[FkWow] * (.004 * std::sin(TAU * w1) + .0012 * std::sin(TAU * w2));
                for (int ch = 0; ch < 2; ++ch) { DL& D = dl[ch]; const double y = D.rd(t * mod * (ch ? 1.003 : 1)); lp2[ch] += a * (y - lp2[ch]); hp2[ch] += ah * (lp2[ch] - hp2[ch]); const double f = lp2[ch] - hp2[ch];
                    D.push((ch ? iR[i] : iL[i]) + std::tanh(c[FkFeedback] * f * dr) * dn); (ch ? oR : oL)[i] = (float)y; } } break; }
        case FxPlate: { const double z = k1 * c[FkSize]; auto N = [&](double v) { return std::max(4, rnd(v * z)); };
            const double dec = .25 + .72 * c[FkDecay], dmp = .0005 + c[FkDamp] * .75, bwc = .9995 - .35 * (1 - c[FkTone]), pr = std::max(1.0, c[FkPredelay] * SR * .001), ex = c[FkMod] * 16 * z, ah = 1 - std::exp(-TAU * c[FkLowcut] / SR);
            const int n1L = N(4453), n1R = N(4217), n2L = N(3720), n2R = N(3163); ap4[0].n = N(142); ap4[1].n = N(107); ap4[2].n = N(379); ap4[3].n = N(277); mL.n = N(672); mR.n = N(908); aL.n = N(1800); aR.n = N(2656);
            for (int i = 0; i < n; ++i) { ph += 1 / SR; if (ph >= 1) ph -= 1; pre.push((iL[i] + (double)iR[i]) * .5); const double xpv = pre.rd(pr); bw = bwc * xpv + (1 - bwc) * bw;
                double d = bw; for (int k = 0; k < 4; ++k) d = ap4[k].run(d);
                const double fl = fL, fr = fR, s = std::sin(TAU * ph), co = std::cos(TAU * ph);
                double a = mL.run(d + dec * fr, ex * (1 + s)); d1L.push(a); double b = d1L.tap(n1L); lpL = (1 - dmp) * b + dmp * lpL; double e = aL.run(lpL * dec); d2L.push(e); fL = d2L.tap(n2L);
                a = mR.run(d + dec * fl, ex * (1 + co)); d1R.push(a); b = d1R.tap(n1R); lpR = (1 - dmp) * b + dmp * lpR; e = aR.run(lpR * dec); d2R.push(e); fR = d2R.tap(n2R);
                const double L = .6 * (d1R.tap(N(266)) + d1R.tap(N(2974)) - aR.tap(N(1913)) + d2R.tap(N(1996)) - d1L.tap(N(1990)) - aL.tap(N(187)) - d2L.tap(N(1066)));
                const double R = .6 * (d1L.tap(N(353)) + d1L.tap(N(3627)) - aL.tap(N(1228)) + d2L.tap(N(2673)) - d1R.tap(N(2111)) - aR.tap(N(335)) - d2R.tap(N(121)));
                hpl += ah * (L - hpl); hpr += ah * (R - hpr); oL[i] = (float)(L - hpl); oR[i] = (float)(R - hpr); } break; }
        case FxHall: case FxRoom: case FxShimmer: { const double sz = c[FkSize]; double len[8], g[8]; static const int H[8] = {1, -1, 1, -1, 1, -1, 1, -1}, K[8] = {1, 1, -1, -1, 1, 1, -1, -1};
            const double rt = std::max(.05, c[FkDecay]);
            for (int j = 0; j < 8; ++j) { len[j] = ms[j] * sz * SR * .001; g[j] = std::pow(10.0, -3 * len[j] / (SR * rt)); }
            const double fc = std::min(SR * .45, 20000 * std::pow(2.0, -c[FkDamp] * 6)), a = 1 - std::exp(-TAU * fc / SR), pr = std::max(1.0, c[FkPredelay] * SR * .001), md = c[FkMod] * 12, ah = 1 - std::exp(-TAU * c[FkLowcut] / SR);
            const double er = type == FxRoom ? c[FkEarly] : 0, sh = type == FxShimmer ? c[FkShimmer] : 0, W = SR * .06;
            for (int i = 0; i < n; ++i) { ph += .37 / SR; if (ph >= 1) ph -= 1; const double s1 = std::sin(TAU * ph), s2 = std::cos(TAU * ph * 1.31);
                pre.push((iL[i] + (double)iR[i]) * .5); double xl = pre.rd(pr) * .5 + (iL[i] - (double)iR[i]) * 0, xr = xl;
                for (int k = 0; k < 4; ++k) { xl = di[k].run(xl); xr = diR[k].run(xr); }
                double s = 0; for (int j = 0; j < 8; ++j) { const double mo = (j == 0 ? s1 : j == 2 ? -s1 : j == 5 ? s2 : j == 7 ? -s2 : 0) * md; const double y = L8[j].rd(len[j] + mo + (md > 0 ? md + 2 : 0)); y8[j] = (float)y;
                    z8[j] = (float)(z8[j] + a * (y - z8[j])); s += z8[j] * g[j]; }
                double fbx = 0;
                if (sh > 0) { const double m = (y8[0] + (double)y8[3] + y8[5] + y8[6]) * .25; ps.push(m); pp += 1 / W; if (pp >= 1) pp -= 1; const double p2 = std::fmod(pp + .5, 1.0);
                    fbx = sclip(sh * .55 * (std::sin(kPi * pp) * ps.rd((1 - pp) * W + 4) + std::sin(kPi * p2) * ps.rd((1 - p2) * W + 4))); }
                const double hs = s * .25; for (int j = 0; j < 8; ++j) { const double v = z8[j] * g[j] - hs; L8[j].push(v + ((j & 1) ? xr : xl) + fbx * (j < 4 ? 1 : -1)); }
                double L = 0, R = 0; for (int j = 0; j < 8; ++j) { L += H[j] * (double)y8[j]; R += K[j] * (double)y8[j]; } L *= .35; R *= .35;
                if (er > 0) { const DL& P = pre; L += er * (.5 * P.rd(pr + SR * .007 * sz) - .35 * P.rd(pr + SR * .017 * sz) + .28 * P.rd(pr + SR * .029 * sz) - .2 * P.rd(pr + SR * .043 * sz));
                    R += er * (.45 * P.rd(pr + SR * .011 * sz) - .33 * P.rd(pr + SR * .023 * sz) + .25 * P.rd(pr + SR * .037 * sz) - .18 * P.rd(pr + SR * .053 * sz)); }
                hpl += ah * (L - hpl); hpr += ah * (R - hpr); oL[i] = (float)(L - hpl); oR[i] = (float)(R - hpr); } break; }
        case FxSpring: { const double a = -(.3 + c[FkDrip] * .55), la = 1 - std::exp(-TAU * c[FkTone] / SR), ah = 1 - std::exp(-TAU * 140 / SR), T[2] = {c[FkTension] * SR * .001, c[FkTension] * SR * .001 * 1.17}, dec = c[FkDecay] * .92;
            for (int i = 0; i < n; ++i) { ph += .8 / SR; if (ph >= 1) ph -= 1;
                for (int ch = 0; ch < 2; ++ch) { const double x = ch ? iR[i] : iL[i]; hi2[ch] += ah * (x - hi2[ch]); double v = (x - hi2[ch]) + fb2[ch]; float* X = xp[ch]; float* Y = yp[ch];
                    for (int k = 0; k < 40; ++k) { const double y = a * v + X[k] - a * Y[k]; X[k] = (float)v; Y[k] = (float)y; v = y; }
                    DL& D = dl[ch]; D.push(v); const double o = D.rd(T[ch] * (1 + .002 * std::sin(TAU * ph + ch))); lp2[ch] += la * (o - lp2[ch]); fb2[ch] = sclip(lp2[ch] * dec);
                    const double y = lp2[ch] * .9 + v * .25; (ch ? oR : oL)[i] = (float)y; } } break; }
        case FxUnison: case FxHarmony: case FxFormant: case FxFold: case FxOtt: case FxSplit: case FxRepeat: case FxTapestop: case FxStretch: case FxScratch: runMod(iL, iR, n); break;
        default: break;
        }
    }
    // the stompboxes: the page's natNode graph, per sample
    inline double shape(double x) const { const double v = (4096 - 1) * .5 * (x + 1); const int k = (int)std::floor(v); if (k < 0) return curve[0]; if (k >= 4095) return curve[4095]; const double f = v - k; return curve[k] + (curve[k + 1] - curve[k]) * f; }
    void stomp(float* L, float* R, int n) {
        for (int i = 0; i < n; ++i) {
            const double dry = sDry.next(), wet = sWet.next(), drv = sDrv.next(), lvl = sLvl.next(), blg = sBlg.next(), tf = sTone.next();
            if (std::fabs(tf - lastTone) > 1e-3) { designBQ(0, tf, .6, SR, cTone); lastTone = tf; }
            for (int ch = 0; ch < 2; ++ch) {
                const double x = ch ? R[i] : L[i];
                double v = runBQ(cPre, zPre[ch], x); v = runBQ(cMid, zMid[ch], v) * drv;
                // 4x oversampled shaper (two half-band stages up, two down) with the browser's 192-frame latency
                double u1, u2, q0, q1, q2, q3; upA[ch].run(v, u1, u2); upB[ch].run(u1, q0, q1); upB[ch].run(u2, q2, q3);
                const double d0 = hbA[ch].run(shape(q0), shape(q1)), d1 = hbA[ch].run(shape(q2), shape(q3));   // in this order (not as two arguments: their order is unspecified)
                const double y = hbB[ch].run(d0, d1);
                float* lb = lat.data() + ch * 256; const double o = lb[li]; lb[li] = (float)y;
                double w = runBQ(cDc, zDc[ch], o); w = runBQ(cTone, zTone[ch], w);
                const double bl = runBQ(cBl, zBl[ch], x) * blg;
                const double out = x * dry + (w + bl) * lvl * wet;
                (ch ? R : L)[i] = (float)out;
            }
            li = li + 1 >= 146 ? 0 : li + 1;   // + the four half-band stages (46.5 frames): lines up with the browser (measured)
        }
    }
    // (v534) the modular effects, as the page's BFX_MOD (211z) line for line
    void runMod(const float* iL, const float* iR, int n) {
        switch (type) {
        case FxUnison: { const int N = std::max(1, std::min(8, rnd(c[FkVoices]))); const double W = SR * .045, W2 = SR * .06, det = c[FkDetune], wid = c[FkWidth], drf = c[FkDrift];
            for (int v = 0; v < N; ++v) { uint32_t s = mrs; s ^= s << 13; s ^= s >> 17; s ^= s << 5; mrs = s; mdv[v] += ((s / 4294967296.0) * 2 - 1) * .06; if (mdv[v] > 1) mdv[v] = 1; if (mdv[v] < -1) mdv[v] = -1; mdr[v] += (mdv[v] - mdr[v]) * .02; }
            for (int v = 0; v < N; ++v) { const double pos = N > 1 ? (double)v / (N - 1) * 2 - 1 : 0, ct = det * pos + drf * det * .6 * mdr[v]; mrv[v] = (1 - std::pow(2.0, ct / 1200)) / W; const double pn = pos * wid; mpg[v * 2] = std::sqrt(.5 * (1 - pn)); mpg[v * 2 + 1] = std::sqrt(.5 * (1 + pn)); }
            const double rs = (1 - .5) / W2, ru = (1 - 2.0) / W2, nm = std::sqrt(2.0 / N) * 1.4, sb = c[FkSub] * .8, up = c[FkUp] * .55;
            for (int i = 0; i < n; ++i) { md.push((iL[i] + iR[i]) * .5); double l = 0, r = 0;
                for (int v = 0; v < N; ++v) { double p = mph[v] + mrv[v]; p -= std::floor(p); mph[v] = p; const double y = shiftRd(md, p, W); l += y * mpg[v * 2]; r += y * mpg[v * 2 + 1]; }
                double s = 0; if (sb > 0) { double p = mph[8] + rs; p -= std::floor(p); mph[8] = p; s += shiftRd(md, p, W2) * sb; }
                if (up > 0) { double p = mph[9] + ru; p -= std::floor(p); mph[9] = p; s += shiftRd(md, p, W2) * up; }
                oL[i] = (float)(l * nm + s); oR[i] = (float)(r * nm + s); } break; }
        case FxHarmony: { const double W = SR * std::max(.02, std::min(.15, c[FkSize] * .001)), I[3] = {c[FkI1], c[FkI2], c[FkI3]}, G[3] = {c[FkG1], c[FkG2], c[FkG3]}, wid = c[FkWidth], pans[3] = {-wid, wid, 0};
            double rt[3], gl[3], gr[3]; for (int v = 0; v < 3; ++v) { rt[v] = (1 - std::pow(2.0, rnd(I[v]) / 12.0)) / W; gl[v] = G[v] * std::sqrt(.5 * (1 - pans[v])) * 1.414; gr[v] = G[v] * std::sqrt(.5 * (1 + pans[v])) * 1.414; }
            for (int i = 0; i < n; ++i) { md.push((iL[i] + iR[i]) * .5); double l = 0, r = 0;
                for (int v = 0; v < 3; ++v) { if (G[v] <= 0) continue; double p = mph[v] + rt[v]; p -= std::floor(p); mph[v] = p; const double y = shiftRd(md, p, W); l += y * gl[v]; r += y * gr[v]; }
                oL[i] = (float)l; oR[i] = (float)r; } break; }
        case FxFormant: { const double hz = c[FkSync] > 0 ? syncHz(rnd(c[FkSync]), bpm) / 4 : c[FkRate]; fph += hz * n / SR; fph -= std::floor(fph);
            double v = c[FkVowel] + c[FkDepth] * 2 * std::sin(TAU * fph); if (v < 0) v = 0; if (v > 4) v = 4; const int i0 = std::min(3, (int)std::floor(v)); const double fr = v - i0, sh = std::pow(2.0, c[FkShift] / 12), Q = 3 + c[FkReso] * 17, k = 1 / Q;
            double g[3]; for (int j = 0; j < 3; ++j) g[j] = svfG(std::exp(std::log(kVow[i0][j]) * (1 - fr) + std::log(kVow[i0 + 1][j]) * fr) * sh, SR);
            const double dg = 1 + c[FkDrive] * 8, dn = 1 / std::sqrt(dg);
            for (int ch = 0; ch < 2; ++ch) { const float* I = ch ? iR : iL; float* O = ch ? oR : oL; SVF* F = ff[ch];
                for (int i = 0; i < n; ++i) { const double x = std::tanh(I[i] * dg) * dn; double y = 0; for (int j = 0; j < 3; ++j) { F[j].run(x, g[j], k); y += F[j].bp * k * kVA[j]; } O[i] = (float)(y * 4); } } break; }
        case FxFold: { const int m = std::max(0, std::min(4, rnd(c[FkMode]))); const double g = std::pow(10.0, c[FkDrive] * 36 / 20), b = c[FkBias], pre = m == 4 ? 0 : b * .8, og = std::pow(10.0, c[FkOut] / 20) * std::pow(g, -.5), tg = svfG(500 * std::pow(40.0, c[FkTone]), SR);
            if (m != fm0) { fm0 = m; for (int ch = 0; ch < 2; ++ch) fa1[ch] = shA(m, fx1[ch], b); }
            for (int ch = 0; ch < 2; ++ch) { const float* I = ch ? iR : iL; float* O = ch ? oR : oL; SVF& T = ft[ch]; double x1 = fx1[ch], a1 = fa1[ch], dx = fdx[ch], dy = fdy[ch];
                for (int i = 0; i < n; ++i) { const double x = I[i] * g + pre, A = shA(m, x, b), df = x - x1, y = std::fabs(df) > 1e-5 ? (A - a1) / df : shF(m, (x + x1) * .5, b); x1 = x; a1 = A;
                    const double yd = y - dx + .995 * dy; dx = y; dy = yd; T.run(yd, tg, 1.4142); O[i] = (float)(T.lp * og); }
                fx1[ch] = x1; fa1[ch] = a1; fdx[ch] = dx; fdy[ch] = dy; } break; }
        case FxOtt: { const double a = svfG(88, SR), b = svfG(2500, SR), at = 1 - std::exp(-1 / (SR * (.0005 + c[FkTime] * .02))), rl = 1 - std::exp(-1 / (SR * (.02 + c[FkTime] * .3))), dn = c[FkDown] * c[FkDepth], up = c[FkUp] * c[FkDepth];
            const double bg[3] = {std::pow(10.0, c[FkLow] / 20), std::pow(10.0, c[FkMid] / 20), std::pow(10.0, c[FkHigh] / 20)}, og = std::pow(10.0, c[FkOut] / 20), Td[3] = {-26, -24, -24}, Tu[3] = {-44, -42, -42};
            for (int i = 0; i < n; ++i) { xo3(xf[0], iL[i], a, b, oo[0]); xo3(xf[1], iR[i], a, b, oo[1]); double l = 0, r = 0;
                for (int k = 0; k < 3; ++k) { const double x = std::max(std::fabs(oo[0][k]), std::fabs(oo[1][k])); oe[k] += (x - oe[k]) * (x > oe[k] ? at : rl); const double lev = 20 * std::log10(oe[k] + 1e-9); double gd = 0;
                    if (lev > Td[k]) gd -= (lev - Td[k]) * .75 * dn; if (lev < Tu[k] && lev > -72) gd += std::min(24.0, (Tu[k] - lev) * .667) * up; const double gg = std::pow(10.0, gd / 20) * bg[k]; l += oo[0][k] * gg; r += oo[1][k] * gg; }
                oL[i] = (float)(l * og); oR[i] = (float)(r * og); } break; }
        case FxSplit: { const int mo = std::max(0, std::min(3, rnd(c[FkMode]))), nl = mo == 0 || mo == 3 ? 3 : 2;
            if (mo == 0) { const double a = svfG(std::max(20.0, c[FkF1]), SR), b = svfG(std::max(c[FkF1] * 1.2, c[FkF2]), SR); double o[3];
                for (int ch = 0; ch < 2; ++ch) { const float* I = ch ? iR : iL; for (int i = 0; i < n; ++i) { xo3(xf[ch], I[i], a, b, o); (ch ? laR : laL)[0][i] = (float)o[0]; (ch ? laR : laL)[1][i] = (float)o[1]; (ch ? laR : laL)[2][i] = (float)o[2]; } } }
            else if (mo == 1) { const double af = 1 - std::exp(-1 / (SR * .0005)), rf = 1 - std::exp(-1 / (SR * .03)), as = 1 - std::exp(-1 / (SR * .02)), rs = 1 - std::exp(-1 / (SR * (.08 + c[FkSpeed] * .4))), gs = 1 - std::exp(-1 / (SR * .002)), sn = 1 + c[FkSens] * 7;
                for (int i = 0; i < n; ++i) { const double x = std::max(std::fabs((double)iL[i]), std::fabs((double)iR[i])); sef += (x - sef) * (x > sef ? af : rf); ses += (x - ses) * (x > ses ? as : rs);
                    double t = (sef - ses) / (sef + 1e-6) * sn; t = t < 0 ? 0 : t > 1 ? 1 : t; stg += (t - stg) * gs; const double g = stg;
                    laL[0][i] = (float)(iL[i] * g); laR[0][i] = (float)(iR[i] * g); laL[1][i] = (float)(iL[i] * (1 - g)); laR[1][i] = (float)(iR[i] * (1 - g)); } }
            else if (mo == 2) { for (int i = 0; i < n; ++i) { const double M = (iL[i] + iR[i]) * .5, S = (iL[i] - iR[i]) * .5; laL[0][i] = laR[0][i] = (float)M; laL[1][i] = (float)S; laR[1][i] = (float)-S; } }
            else { for (int j = 0; j < 3; ++j) { std::memcpy(laL[j], iL, n * sizeof(float)); std::memcpy(laR[j], iR, n * sizeof(float)); } }
            for (int j = 0; j < nl; ++j) for (int k = 0; k < ns[j]; ++k) sub[j][k]->process(laL[j], laR[j], n);
            const double pn = mo == 3 ? 1.0 / 3 : 1, g0 = c[FkL0] * pn, g1 = c[FkL1] * pn, g2 = nl > 2 ? c[FkL2] * pn : 0;
            for (int i = 0; i < n; ++i) { oL[i] = (float)(laL[0][i] * g0 + laL[1][i] * g1 + (nl > 2 ? laL[2][i] * g2 : 0)); oR[i] = (float)(laR[0][i] * g0 + laR[1][i] * g1 + (nl > 2 ? laR[2][i] * g2 : 0)); } break; }
        // (v537) the time effects, as the page's FX.repeat / tapestop / stretch / scratch
        case FxRepeat: { static const double DB[6] = {1, .5, 1. / 3, .25, 1. / 6, .125}; const int L = std::max(32, (int)std::lround(DB[std::max(0, std::min(5, rnd(c[FkDiv])))] * 60 / bpm * SR)); const bool want = c[FkHold] > .5;
            const int fd = std::max(16, (int)std::lround(SR * .0015)), gl = std::max(fd * 2, (int)std::lround(L * std::max(.05, c[FkGate]))); const double dc = 1 - c[FkDecay] * .5, pr = std::pow(2.0, c[FkShift] / 12);
            if (want && !ton) { ton = 1; tan = tb2[0].w; tpos = 0; trep = 0; tg2 = 1; } if (!want && ton && tx <= 0) ton = 0;
            const double x0 = tx, st = n / (SR * .006), x1 = want ? std::min(1.0, x0 + st) : std::max(0.0, x0 - st); tx = x1;
            for (int i = 0; i < n; ++i) { tb2[0].push(iL[i]); tb2[1].push(iR[i]); double l = iL[i], r = iR[i];
                if (ton) { const double p = tpos, e = p < fd ? p / fd : p > gl - fd ? std::max(0.0, (gl - p) / fd) : 1, rate = std::pow(pr, trep), q = p * rate, d = ((tb2[0].w - tan) & tb2[0].m) + L - q;
                    const double wl = p < gl ? tb2[0].rd(d) * e * tg2 : 0, wr = p < gl ? tb2[1].rd(d) * e * tg2 : 0, m = x0 + (x1 - x0) * ((double)i / n); l = l * (1 - m) + wl * m; r = r * (1 - m) + wr * m;
                    tpos++; if (tpos >= L) { tpos = 0; trep++; tg2 *= dc; } }
                oL[i] = (float)l; oR[i] = (float)r; } break; }
        case FxTapestop: { const bool want = c[FkHold] > .5; const double ds = n / (SR * std::max(.03, c[FkTime]));
            if (want && !ton) { ton = 1; tsp = 1; trd = 0; } if (!want && ton && tx <= 0) ton = 0;
            const double x0 = tx, st = n / (SR * .006), x1 = want ? std::min(1.0, x0 + st) : std::max(0.0, x0 - st); tx = x1; const double s0 = tsp, s1 = ton && want ? std::max(0.0, s0 - ds * (.4 + .6 * s0)) : s0; tsp = s1;
            for (int i = 0; i < n; ++i) { tb2[0].push(iL[i]); tb2[1].push(iR[i]); double l = iL[i], r = iR[i];
                if (ton) { const double sp = s0 + (s1 - s0) * ((double)i / n); trd += 1 - sp; const double d = 3 + trd, m = x0 + (x1 - x0) * ((double)i / n), k = std::min(1.0, sp * 4 + .15); l = l * (1 - m) + tb2[0].rd(d) * m * k; r = r * (1 - m) + tb2[1].rd(d) * m * k; }
                oL[i] = (float)l; oR[i] = (float)r; } break; }
        case FxStretch: { const bool want = c[FkHold] > .5; const int G = std::max(256, (int)std::lround(SR * c[FkSize] * .001)); const double sp = c[FkSpeed];
            if (want && !ton) { ton = 1; trd = SR * .05 + G; tph = 0; } if (!want && ton && tx <= 0) ton = 0;
            const double x0 = tx, st = n / (SR * .006), x1 = want ? std::min(1.0, x0 + st) : std::max(0.0, x0 - st); tx = x1;
            for (int i = 0; i < n; ++i) { tb2[0].push(iL[i]); tb2[1].push(iR[i]); double l = iL[i], r = iR[i];
                if (ton) { trd += 1 - sp; if (trd > SR * 5.5) trd = SR * 5.5; tph += 1.0 / G; if (tph >= 1) tph -= 1; double wl = 0, wr = 0;
                    for (int k = 0; k < 2; ++k) { const double p = k ? std::fmod(tph + .5, 1.0) : tph, w = std::sin(kPi * p), d = trd - (1 - sp) * p * G; wl += tb2[0].rd(d) * w * w; wr += tb2[1].rd(d) * w * w; }
                    const double m = x0 + (x1 - x0) * ((double)i / n); l = l * (1 - m) + wl * m; r = r * (1 - m) + wr * m; }
                oL[i] = (float)l; oR[i] = (float)r; } break; }
        case FxScratch: { static const double DB[6] = {1, .5, 1. / 3, .25, 1. / 6, .125}; const bool want = c[FkHold] > .5; const double cyc = DB[std::max(0, std::min(5, rnd(c[FkDiv])))] * 60 / bpm, dep = (.02 + c[FkDepth] * .3) * SR;
            if (want && !ton) { ton = 1; tan = tb2[0].w; tph = 0; } if (!want && ton && tx <= 0) ton = 0;
            const double x0 = tx, st = n / (SR * .006), x1 = want ? std::min(1.0, x0 + st) : std::max(0.0, x0 - st); tx = x1;
            for (int i = 0; i < n; ++i) { tb2[0].push(iL[i]); tb2[1].push(iR[i]); double l = iL[i], r = iR[i];
                if (ton) { tph += 1 / (cyc * SR); if (tph >= 1) tph -= 1; const double off = dep * (.5 - .5 * std::cos(TAU * tph)), d = ((tb2[0].w - tan) & tb2[0].m) + 3 + off, m = x0 + (x1 - x0) * ((double)i / n); l = l * (1 - m) + tb2[0].rd(d) * m; r = r * (1 - m) + tb2[1].rd(d) * m; }
                oL[i] = (float)l; oR[i] = (float)r; } break; }
        default: break;
        }
    }
    void stompSet() {
        const double d = c[FkDrive], g = type == FxOverdrive ? std::pow(10.0, d * 36 / 20) : type == FxDistortion ? std::pow(10.0, (6 + d * 44) / 20) : std::pow(10.0, (14 + d * 40) / 20);
        const double mk = 1 / std::min(std::max(1.0, g * .25), 5.0);
        sDrv.t = g; sLvl.t = c[FkLevel] * 2.4 * mk * (type == FxFuzz ? 1.4 : type == FxDistortion ? 1.7 : 1); sBlg.t = (type == FxFuzz ? 0 : .9) * mk * g * .12;
        sTone.t = (type == FxFuzz ? 400 : 700) * std::pow(type == FxFuzz ? 20.0 : 13.0, c[FkTone]);
        const double m = c[FkMix]; sDry.t = byp ? 1 : 1 - m; sWet.t = byp ? 0 : m;
    }
};

Fx::Fx(int type, double sr, const FxEntry& e, double bpm) : type_(type), m_(new Impl()) {
    Impl& M = *m_; M.type = type; M.SR = sr; M.make();
    for (int k = 0; k < FkKeys; ++k) { M.has[k] = fxHasKey(type, k); const double v = e.has[k] ? e.p[k] : k == FkMix ? 1.0 : fxDefault(type, k); M.p[k] = M.c[k] = v; }   // no mix saved: the worklet's 1
    M.hasMix = e.has[FkMix]; M.byp = e.on ? 0 : 1; M.bk = M.byp; M.bpm = bpm > 0 ? bpm : 120;
    if (type == FxSplit) for (int j = 0; j < 3; ++j) for (const auto& s : e.lanes[j]) if (M.ns[j] < 4 && fxLaneOk(s.type)) M.sub[j][M.ns[j]++] = new Fx(s.type, sr, s, bpm);   // (v534) the lanes' effects, made here (off the audio thread)
    if (type >= FxOverdrive && type <= FxFuzz) { M.stompSet(); M.sDrv.v = M.sDrv.t; M.sLvl.v = M.sLvl.t; M.sBlg.v = M.sBlg.t; M.sTone.v = M.sTone.t; M.sDry.v = M.sDry.t; M.sWet.v = M.sWet.t; }
}
Fx::~Fx() { for (int j = 0; j < 3; ++j) for (int k = 0; k < m_->ns[j]; ++k) delete m_->sub[j][k]; delete m_; }

void Fx::meter(float* m) const {   // read on another thread: plain floats, a picture may be one block old
    Impl& M = *m_; for (int i = 0; i < 16; ++i) m[i] = 0;
    auto db = [](float g) { return 20.f * std::log10(std::max(1e-6f, g)); };
    switch (type_) {
        case FxCalm: for (int b = 0; b < 16; ++b) m[b] = M.byp ? 0 : db(M.dg[b]); break;
        case FxDyneq: for (int b = 0; b < 3; ++b) m[b] = M.byp ? 0 : db(M.dg[b]); break;
        case FxDeess: m[0] = M.byp ? 0 : db(M.dg[0]); break;
        case FxClipper: { const float p = M.clipPk; M.clipPk = 0; m[0] = M.byp ? -60.f : std::max(-60.f, 20.f * std::log10(std::max(1e-6f, p)));   /* peak against the ceiling: > 0 = clipping */ break; }
        default: break;
    }
}

void Fx::set(const FxEntry& e, double bpm) {
    Impl& M = *m_;
    for (int k = 0; k < FkKeys; ++k) { if (!M.has[k] || !e.has[k]) continue; M.p[k] = e.p[k]; if (fxDiscrete(type_, k)) M.c[k] = e.p[k]; }
    M.byp = e.on ? 0 : 1; if (bpm > 0) M.bpm = bpm;
    if (type_ == FxSplit) for (int j = 0; j < 3; ++j) { const auto& L = e.lanes[j]; if ((int)L.size() != M.ns[j]) continue; for (int k = 0; k < M.ns[j]; ++k) if (M.sub[j][k]->type() == L[k].type) M.sub[j][k]->set(L[k], bpm); }   // (v534) a set without lanes (a modulation copy) leaves them
    if (type_ >= FxOverdrive && type_ <= FxFuzz) { for (int k = 0; k < FkKeys; ++k) if (M.has[k]) M.c[k] = M.p[k]; M.stompSet(); }   // the page sets these with setTargetAtTime .02
}

void Fx::process(float* L, float* R, int n) {
    Impl& M = *m_;
    if (type_ >= FxOverdrive && type_ <= FxFuzz) { M.stomp(L, R, n); return; }
    // glide every knob (about 15 ms), once per block as the worklet
    const double k = 1 - std::exp(-n / (M.SR * .015)); for (int q = 0; q < FkKeys; ++q) if (M.has[q]) M.c[q] += (M.p[q] - M.c[q]) * k;
    const double bstep = n / (M.SR * .02);
    if (M.byp && M.bk >= 1) return;   // bypassed: passes as it is (the effect waits)
    M.run(L, R, n);
    const double m = M.has[FkMix] ? M.c[FkMix] : 1; double dg, wg;
    const bool none = M.type == FxTremolo || M.type == FxAutopan || (M.type >= FxRepeat && M.type <= FxScratch), eq = (M.type >= FxPlate && M.type <= FxTapeecho) || M.type == FxHarmony;
    if (none) { dg = 0; wg = 1; } else if (eq) { dg = std::min(1.0, 2 - 2 * m); wg = std::min(1.0, 2 * m); } else { dg = 1 - m; wg = m; }
    const double b0 = M.bk; M.bk += (M.byp - M.bk) * std::min(1.0, bstep * 4); if (std::fabs(M.byp - M.bk) < .001) M.bk = M.byp;
    for (int i = 0; i < n; ++i) {
        const double b = b0 + (M.bk - b0) * ((double)i / n); double l = dg * L[i] + wg * M.oL[i], r = dg * R[i] + wg * M.oR[i];
        if (!(l == l) || !(r == r) || std::fabs(l) > 64 || std::fabs(r) > 64) { M.init(); l = L[i]; r = R[i]; }   // a blow-up never reaches the speakers
        L[i] = (float)(l * (1 - b) + L[i] * b); R[i] = (float)(r * (1 - b) + R[i] * b);
    }
}

}  // namespace blonda
