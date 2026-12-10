// BLONDA WAVE – Serum 2's main effects rack, rebuilt (v441). See blonda/wavefx.hpp.
#include "blonda/wavefx.hpp"
#include "blonda/audiofile.hpp"
#include <algorithm>
#include <cmath>
#include <cstring>

namespace blonda { namespace wave {

static constexpr float kPi = 3.14159265358979f;
using Value = json::Value;

namespace {
const Value& pp(const Value& m) { static Value none; const Value& v = m["plainParams"]; return v.type == Value::Object ? v : none; }
float num(const Value& m, const char* k, float d) { const Value& v = pp(m)[k]; return v.type == Value::Number ? (float)v.num : v.type == Value::Bool ? (v.b ? 1.f : 0.f) : d; }
std::string str(const Value& m, const char* k, const char* d) { const Value& v = pp(m)[k]; return v.type == Value::String ? v.str : d; }
inline float db(float x) { return std::pow(10.f, x / 20.f); }
inline float clampf(float x, float a, float b) { return x < a ? a : x > b ? b : x; }
inline float fhz(float n) { return 8.f * std::pow(2750.f, std::pow(clampf(n, 0, 1), 1.2f)); }   // the voice filter's curve

// RBJ biquad (transposed direct form II); state s[2]
struct BQ { float b0 = 1, b1 = 0, b2 = 0, a1 = 0, a2 = 0;
    void set(int t, float f, float q, float gdb, float sr) {   // 0 lp 1 hp 2 bp 3 notch 4 peak 5 lowshelf 6 highshelf
        f = clampf(f, 10, sr * .45f); q = std::max(.05f, q); const float w = 2 * kPi * f / sr, c = std::cos(w), s = std::sin(w), al = s / (2 * q), A = std::pow(10.f, gdb / 40);
        float B0, B1, B2, A0, A1, A2;
        switch (t) {
        case 1: B0 = (1 + c) / 2; B1 = -(1 + c); B2 = B0; A0 = 1 + al; A1 = -2 * c; A2 = 1 - al; break;
        case 2: B0 = al; B1 = 0; B2 = -al; A0 = 1 + al; A1 = -2 * c; A2 = 1 - al; break;
        case 3: B0 = 1; B1 = -2 * c; B2 = 1; A0 = 1 + al; A1 = -2 * c; A2 = 1 - al; break;
        case 4: B0 = 1 + al * A; B1 = -2 * c; B2 = 1 - al * A; A0 = 1 + al / A; A1 = -2 * c; A2 = 1 - al / A; break;
        case 5: { const float sq = 2 * std::sqrt(A) * al; B0 = A * ((A + 1) - (A - 1) * c + sq); B1 = 2 * A * ((A - 1) - (A + 1) * c); B2 = A * ((A + 1) - (A - 1) * c - sq);
                  A0 = (A + 1) + (A - 1) * c + sq; A1 = -2 * ((A - 1) + (A + 1) * c); A2 = (A + 1) + (A - 1) * c - sq; break; }
        case 6: { const float sq = 2 * std::sqrt(A) * al; B0 = A * ((A + 1) + (A - 1) * c + sq); B1 = -2 * A * ((A - 1) + (A + 1) * c); B2 = A * ((A + 1) + (A - 1) * c - sq);
                  A0 = (A + 1) - (A - 1) * c + sq; A1 = 2 * ((A - 1) - (A + 1) * c); A2 = (A + 1) - (A - 1) * c - sq; break; }
        default: B0 = (1 - c) / 2; B1 = 1 - c; B2 = B0; A0 = 1 + al; A1 = -2 * c; A2 = 1 - al; break;
        }
        b0 = B0 / A0; b1 = B1 / A0; b2 = B2 / A0; a1 = A1 / A0; a2 = A2 / A0; }
    float run(float x, float* s) const { const float y = b0 * x + s[0]; s[0] = b1 * x - a1 * y + s[1]; s[1] = b2 * x - a2 * y; return y; }
};
inline float lerpRead(const float* b, int len, float at) { while (at < 0) at += len; int i = (int)at; const float f = at - i; i %= len; const int j = (i + 1) % len; return b[i] + (b[j] - b[i]) * f; }

float shape(int mode, float x, float& z) {   // the distortion's curves (x already driven)
    switch (mode) {
    case 1: return std::tanh(x);                                             // soft clip
    case 2: return clampf(x, -1, 1);                                         // hard clip
    case 3: return x >= 0 ? 1 - std::exp(-x) : -(1 - std::exp(x * .6f)) / .9f;   // diode 1
    case 4: return x >= 0 ? std::tanh(x * 1.4f) : std::tanh(x * .5f);        // diode 2
    case 5: { float y = std::fmod(std::fabs(x + 1), 4.f); y = y > 2 ? 4 - y : y; return y - 1; }   // linear fold
    case 6: return std::sin(x);                                              // sine fold
    case 7: return x >= 0 ? std::sqrt(std::min(x, 4.f)) * .5f : -std::sqrt(std::min(-x, 4.f)) * .5f;   // zero-square
    case 9: return std::tanh(x + .3f) - std::tanh(.3f);                      // asym
    case 10: return std::fabs(std::tanh(x)) * 2 - 1;                          // rectify
    case 11: { const float y = clampf(x, -1.5f, 1.5f); return y - y * y * y / 6.75f; }   // x-shaper
    case 12: return x / (1 + std::fabs(x));                                   // soft sat
    case 13: { const float y = std::tanh(x * 1.2f + .1f) - std::tanh(.1f); return y; }   // overdrive
    case 14: { z += (std::tanh(x) - z) * .35f; return z; }                    // tape: soft + a little top rolled off
    default: return x >= 0 ? std::tanh(x) : std::tanh(x * .8f) / .8f * .9f;  // tube
    }
}
int distMode(const std::string& s) {
    static const char* n[] = {"kTube", "kSoftClip", "kHardClip", "kDiode1", "kDiode2", "kLinFold", "kSinFold", "kZeroSquare", "kDownsample", "kAsym", "kRectify", "kXShaper", "kSoftSat", "kOverdrive", "kTapeSat"};
    for (int i = 0; i < 15; ++i) if (s == n[i]) return i; return 0;
}
int filtType(const std::string& s) {   // 0 lp12 1 lp24 2 hp12 3 hp24 4 bp 5 notch 6 comb 7 allpass diffuser
    if (s == "L24" || s == "MgL24" || s == "MgL18" || s == "L18" || s == "LadderMg") return 1;
    if (s == "H12" || s == "HP12" || s == "H6") return 2; if (s == "H24" || s == "H18") return 3;
    if (s.size() && s[0] == 'B' && s != "BandReject") return 4; if (s == "BandReject" || s == "N12" || s == "N24") return 5;
    if (s == "Combs" || s == "Comb") return 6; if (s == "Diffuser" || s == "Allpasses" || s == "Reverb1") return 7; return 0;
}
}

// ------------------------------------------------------------------ reading the rack
void FxRack::build(const Value& rack, std::string* log, const FxLoader& load) {
    m.clear(); const Value& F = rack["FX"]; if (F.type != Value::Array) return;
    int at = -1;
    for (const Value& e : F.arr) {
        FxModule x; x.src = ++at; std::string key; for (const auto& kv : e.obj) if (kv.first.compare(0, 2, "FX") == 0) { key = kv.first; break; }
        const Value& M = e[key]; if (key.empty()) continue;
        if (num(M, "kParamEnable", 1) < .5f) continue;
        x.wet = num(M, "kParamWet", 100) / 100.f; x.level = num(M, "kParamLevelOut", 1);
        if (key == "FXDistortion") { x.kind = FxModule::Dist; x.sub = distMode(str(M, "kParamMode", "kTube")); x.p[0] = num(M, "kParamDrive", 25) / 100.f; x.p[1] = num(M, "kParamPrePost", 0);
            x.p[2] = num(M, "kParamFreq", .5f); x.p[3] = num(M, "kParamBW", 1.5f); x.p[4] = num(M, "kParamLPHP", 0) / 100.f; }
        else if (key == "FXComp") { x.kind = FxModule::Comp; const float th = num(M, "kParamThresh", .5f); x.p[0] = -120.f * std::pow(th, 3.3219f);   // 0 = 0 dB, 50 % ≈ −12 dB, 100 % = −120 dB (guide) x.p[1] = num(M, "kParamRatio", 4);
            x.p[2] = num(M, "kParamAttack", 10) / 1000.f; x.p[3] = num(M, "kParamRelease", 100) / 1000.f; x.p[4] = num(M, "kParamMakeup", 1); x.p[5] = num(M, "kParamMultiband", 0);
            x.p[6] = num(M, "kParamXoverLow", 120); x.p[7] = num(M, "kParamXoverHi", 2500); x.p[8] = db(num(M, "kParamGain0", 0)); x.p[9] = db(num(M, "kParamGain1", 0)); x.p[10] = db(num(M, "kParamGain2", 0)); }
        else if (key == "FXEQ") { x.kind = FxModule::EQ; x.p[0] = num(M, "kParamFreq1", 100); x.p[1] = num(M, "kParamGain1", 0); x.p[2] = num(M, "kParamReso1", 50); x.p[3] = num(M, "kParamType1", 0);
            x.p[4] = num(M, "kParamFreq2", 5000); x.p[5] = num(M, "kParamGain2", 0); x.p[6] = num(M, "kParamReso2", 50); x.p[7] = num(M, "kParamType2", 0); }
        else if (key == "FXFilter") { x.kind = FxModule::Filter; x.sub = filtType(str(M, "kParamType", "L12")); x.p[0] = num(M, "kParamFreq", .5f); x.p[1] = num(M, "kParamReso", 10) / 100.f; x.p[2] = num(M, "kParamDrive", 0) / 100.f; x.p[3] = num(M, "kParamVar", 0) / 100.f; }
        else if (key == "FXReverb") { x.kind = FxModule::Reverb; const std::string t = str(M, "kParamType", "kPlate"); x.sub = t == "kHall" ? 1 : t == "kVintage" ? 2 : t == "kAbyss" ? 3 : t == "kSpace" ? 4 : 0;
            x.wet = num(M, "kParamWet", 25) / 100.f; x.p[0] = num(M, "kParamSize", 50) / 100.f; x.p[1] = num(M, "kParamDelay", 30) / 100.f; x.p[2] = num(M, "kParamFreq", 20) / 100.f; x.p[3] = num(M, "kParamFreqB", 70) / 100.f;
            x.p[4] = num(M, "kParamWidth", 100) / 100.f; x.p[5] = num(M, "kParamPreDelay", 0); }
        else if (key == "FXDelay") { x.kind = FxModule::Delay; x.wet = num(M, "kParamWet", 25) / 100.f; const bool sync = num(M, "kParamBeatSync", 1) > .5f; const float tl = num(M, "kParamTimeL", .125f);
            const float tr = num(M, "kParamLink", 0) > .5f ? tl : num(M, "kParamTimeR", tl); x.p[0] = sync ? -tl : tl; x.p[1] = sync ? -tr : tr;   // negative: bars (resolved with the tempo)
            x.p[2] = num(M, "kParamFeedback", 40) / 100.f; x.p[3] = num(M, "kParamFreq", 1000); x.p[4] = num(M, "kParamBW", 3); x.sub = (int)num(M, "kParamMode", 0); }
        else if (key == "FXUtils") { x.kind = FxModule::Utils; x.p[0] = num(M, "kParamWidth", 100) / 100.f; x.p[1] = num(M, "kParamLFMono", 0); x.p[2] = num(M, "kParamLFXover", 120);
            x.p[3] = num(M, "kParamHPF", 0); x.p[4] = num(M, "kParamLPF", 0); x.p[5] = num(M, "kParamBalance", 0) / 100.f; }
        else if (key == "FXChorus") { x.kind = FxModule::Chorus; x.wet = num(M, "kParamWet", 50) / 100.f; x.p[0] = num(M, "kParamDelay", 2.5f); x.p[1] = num(M, "kParamDelay2", 1); x.p[2] = num(M, "kParamDepth", 6);
            x.p[3] = num(M, "kParamRate", .4f); x.p[4] = num(M, "kParamFeedback", 10) / 100.f; x.p[5] = num(M, "kParamFilt", 20000); x.p[6] = num(M, "kParamFiltMode", 0); }
        else if (key == "FXHyperD") { x.kind = FxModule::Hyper; x.wet = num(M, "kParamWet", 50) / 100.f; x.p[0] = std::max(0.f, num(M, "kParamUnison", 3)); x.p[1] = num(M, "kParamRate", 40) / 100.f;
            x.p[2] = num(M, "kParamDetune", 25) / 100.f; x.p[3] = num(M, "kParamDimESize", 50) / 100.f; x.p[4] = num(M, "kParamDimEWet", 50) / 100.f; }
        else if (key == "FXFlanger") { x.kind = FxModule::Flanger; x.wet = num(M, "kParamWet", 50) / 100.f; x.p[0] = num(M, "kParamRate", .3f); x.p[1] = num(M, "kParamDepth", 50) / 100.f; x.p[2] = num(M, "kParamFeedback", 50) / 100.f; x.p[3] = num(M, "kParamWidth", 90); }
        else if (key == "FXPhaser") { x.kind = FxModule::Phaser; x.wet = num(M, "kParamWet", 50) / 100.f; x.p[0] = num(M, "kParamFreq", 600); x.p[1] = num(M, "kParamRate", .3f); x.p[2] = num(M, "kParamDepth", 50) / 100.f;
            x.p[3] = num(M, "kParamFeedback", 50) / 100.f; x.p[4] = std::max(2.f, num(M, "kParamNumPoles", 4)); x.p[5] = num(M, "kParamWidth", 90); }
        else if (key == "FXSplit") { x.kind = FxModule::Split; x.p[0] = num(M, "kParamFreq", 200); x.c1 = (int)num(M, "kParamModuleCount1", 0); x.c2 = (int)num(M, "kParamModuleCount2", 0); }
        else if (key == "FXSplit3") { x.kind = FxModule::Split3; x.p[0] = num(M, "kParamFreq", 200); x.p[1] = num(M, "kParamFreq2", 2500); x.c1 = (int)num(M, "kParamModuleCount1", 0); x.c2 = (int)num(M, "kParamModuleCount2", 0); x.c3 = (int)num(M, "kParamModuleCount3", 0); }
        else if (key == "FXSplitMS") { x.kind = FxModule::SplitMS; x.c1 = (int)num(M, "kParamModuleCount1", 0); x.c2 = (int)num(M, "kParamModuleCount2", 0); }
        else if (key == "FXConv") { x.kind = FxModule::Conv; x.p[0] = num(M, "kParamSize", 100) / 100.f; x.p[1] = num(M, "kParamDecay", 0); x.p[2] = num(M, "kParamTone", 0) / 100.f;
            x.p[3] = db(num(M, "kParamIpTrim", 0)); x.p[4] = num(M, "kParamPredelay", 0); x.p[5] = num(M, "kParamAttack", 0);
            std::string rel = M["relativePathToIR"].strOr(""); while (!rel.empty() && rel[0] == '/') rel.erase(0, 1);
            if (x.wet > 0 && !rel.empty()) { std::string bytes; auto a = std::make_shared<std::vector<std::vector<float>>>(); int rate = 44100;
                if (load && load("Impulses/" + rel, bytes) && audiofile::decode(bytes, *a, rate) && !a->empty()) { x.ir = a; x.irRate = (float)rate; }
                else if (log) *log += "missing impulse " + rel + "\n"; } }
        else if (key == "FXBode") { x.kind = FxModule::Bode; if (log && x.wet > 0) *log += "frequency shifter (coming)\n"; }
        else { if (log) *log += key.substr(2) + " (coming)\n"; continue; }
        m.push_back(x);
    }
}

void FxRack::alloc(FxModule& x) {
    int n = 0;
    switch (x.kind) {
    case FxModule::Reverb: n = (int)(sr * 1.6f) + (int)(sr * std::min(2.5f, x.p[5])) + 16; break;   // 8 lines up to ~0.2 s + pre-delay
    case FxModule::Delay: n = 2 * ((int)(sr * 4.f) + 16); break;
    case FxModule::Chorus: case FxModule::Hyper: case FxModule::Flanger: n = 2 * ((int)(sr * .08f) + 16); break;
    case FxModule::Filter: if (x.sub == 6 || x.sub == 7) n = 2 * ((int)(sr * .1f) + 16); break;
    case FxModule::Conv: n = 2 * maxBlock; break;   // scratch for the wet signal
    default: break;
    }
    if (x.kind == FxModule::Conv && x.ir) {   // the impulse at this rate, stretched by Size, with pre-delay, attack and decay
        const auto& A = *x.ir; const float step = x.irRate / sr / std::max(.1f, x.p[0]); const size_t srcN = A[0].size();
        const int pre = (int)(std::max(0.f, x.p[4]) * sr), len = std::min((int)(srcN / step) + pre, (int)(sr * 20));
        std::vector<float> L(std::max(1, len), 0.f), R(std::max(1, len), 0.f);
        for (int i = pre; i < len; ++i) { const double at = (i - pre) * (double)step; const size_t a = (size_t)at; if (a + 1 >= srcN) break; const float f = (float)(at - a);
            const std::vector<float>& cl = A[0]; const std::vector<float>& cr = A.size() > 1 ? A[1] : A[0];
            float g = 1; const float t = (float)(i - pre) / sr; if (x.p[5] > 0 && t < x.p[5]) g = t / x.p[5]; if (x.p[1] > 0) g *= std::pow(10.f, -3.f * t / x.p[1]);
            L[i] = (cl[a] + (cl[a + 1] - cl[a]) * f) * g; R[i] = (cr[a] + (cr[a + 1] - cr[a]) * f) * g; }
        x.conv = Convolver(); x.conv.setIR(L.data(), R.data(), len, sr, true);
    }
    x.buf.assign((size_t)n, 0.f); x.len = n; x.pos = 0; std::memset(x.st, 0, sizeof x.st);
}

void FxRack::prepare(float s, int mb) {
    sr = s; maxBlock = std::max(16, mb);
    tL.assign(maxBlock, 0); tR.assign(maxBlock, 0); for (int b = 0; b < 3; ++b) { bL[b].assign(maxBlock, 0); bR[b].assign(maxBlock, 0); }
    for (auto& x : m) alloc(x);
}

void FxRack::process(float* L, float* R, int n) { if (!m.empty()) run(0, (int)m.size(), L, R, n); }

// a splitter's bands: the next c1 modules on the first band, then c2 on the next, ...; everything is added back
void FxRack::run(int from, int to, float* L, float* R, int n) {
    for (int i = from; i < to; ++i) {
        FxModule& x = m[i];
        if (x.kind != FxModule::Split && x.kind != FxModule::Split3 && x.kind != FxModule::SplitMS) { if (!x.off) one(x, L, R, n); continue; }
        const int nb = x.kind == FxModule::Split3 ? 3 : 2, cnt[3] = {x.c1, x.c2, x.c3};
        float *aL = bL[0].data(), *aR = bR[0].data(), *hL = bL[1].data(), *hR = bR[1].data(), *mL = bL[2].data(), *mR = bR[2].data();
        if (x.kind == FxModule::SplitMS) { for (int k = 0; k < n; ++k) { const float mid = (L[k] + R[k]) * .5f, side = (L[k] - R[k]) * .5f; aL[k] = aR[k] = mid; hL[k] = side; hR[k] = -side; } }
        else {   // Linkwitz-Riley 24 dB crossovers (two Butterworth biquads)
            BQ lp, hp; lp.set(0, x.p[0], .7071f, 0, sr); hp.set(1, x.p[0], .7071f, 0, sr);
            for (int k = 0; k < n; ++k) { aL[k] = lp.run(lp.run(L[k], x.st), x.st + 2); aR[k] = lp.run(lp.run(R[k], x.st + 4), x.st + 6); hL[k] = hp.run(hp.run(L[k], x.st + 8), x.st + 10); hR[k] = hp.run(hp.run(R[k], x.st + 12), x.st + 14); }
            if (nb == 3) { BQ l2, h2; l2.set(0, x.p[1], .7071f, 0, sr); h2.set(1, x.p[1], .7071f, 0, sr);
                for (int k = 0; k < n; ++k) { const float l = hL[k], r = hR[k]; mL[k] = l2.run(l2.run(l, x.st + 16), x.st + 18); mR[k] = l2.run(l2.run(r, x.st + 20), x.st + 22); hL[k] = h2.run(h2.run(l, x.st + 24), x.st + 26); hR[k] = h2.run(h2.run(r, x.st + 28), x.st + 30); }
                std::swap(hL, mL); std::swap(hR, mR); }   // order: low, mid, high
        }
        float* bandsL[3] = {aL, hL, mL}; float* bandsR[3] = {aR, hR, mR};
        int at = i + 1;
        for (int b = 0; b < nb; ++b) { const int e = std::min(to, at + std::max(0, cnt[b])); if (e > at) run(at, e, bandsL[b], bandsR[b], n); at = e; }
        for (int k = 0; k < n; ++k) { L[k] = R[k] = 0; for (int b = 0; b < nb; ++b) { L[k] += bandsL[b][k]; R[k] += bandsR[b][k]; } }
        if (x.kind == FxModule::SplitMS) for (int k = 0; k < n; ++k) { const float mid = (L[k] + R[k]) * .5f, side = (aL[k] - aR[k]) * 0 + (hL[k] - hR[k]) * .5f; (void)mid;   // mid / side back to left / right
            const float M = aL[k] * .5f + aR[k] * .5f, S2 = side; L[k] = M + S2; R[k] = M - S2; }
        i = at - 1;
    }
}

int FxRack::target(int kind, const std::string& n, float& range, bool& logHz) {
    range = 1; logHz = false;
    if (n == "kParamWet") return -1; if (n == "kParamLevelOut") return -2;
    switch (kind) {
    case FxModule::Dist: if (n == "kParamDrive") return 0; if (n == "kParamFreq") return 2; break;
    case FxModule::EQ: if (n == "kParamGain1") { range = 48; return 1; } if (n == "kParamGain2") { range = 48; return 5; } if (n == "kParamFreq1") { logHz = true; range = 10; return 0; } if (n == "kParamFreq2") { logHz = true; range = 10; return 4; } break;
    case FxModule::Filter: if (n == "kParamFreq") return 0; if (n == "kParamReso") return 1; if (n == "kParamDrive") return 2; if (n == "kParamVar") return 3; break;
    case FxModule::Reverb: if (n == "kParamSize") return 0; if (n == "kParamFreq") return 2; if (n == "kParamFreqB") return 3; break;
    case FxModule::Delay: if (n == "kParamFeedback") return 2; if (n == "kParamFreq") { logHz = true; range = 10; return 3; } break;
    case FxModule::Utils: if (n == "kParamWidth") { range = 2; return 0; } if (n == "kParamHPF") { logHz = true; range = 10; return 3; } if (n == "kParamLPF") { logHz = true; range = 10; return 4; } break;
    case FxModule::Conv: if (n == "kParamTone") { range = 2; return 2; } break;
    case FxModule::Flanger: if (n == "kParamFeedback") return 2; if (n == "kParamDepth") return 1; break;
    case FxModule::Phaser: if (n == "kParamFreq") { logHz = true; range = 10; return 0; } if (n == "kParamFeedback") return 3; break;
    default: break;
    }
    return -100;
}

// the module with this block's modulation on top, then back to its own values
void FxRack::one(FxModule& x, float* L, float* R, int n) {
    bool any = x.mw != 0 || x.ml != 0; for (int i = 0; i < 16 && !any; ++i) any = x.mp[i] != 0;
    if (!any) { oneRaw(x, L, R, n); return; }
    const float w = x.wet, l = x.level; float p[16]; std::memcpy(p, x.p, sizeof p);
    x.wet = clampf(w + x.mw, 0, 1); x.level = std::max(0.f, l + x.ml);
    for (int i = 0; i < 16; ++i) if (x.mp[i] != 0) { x.p[i] += x.mp[i]; }
    oneRaw(x, L, R, n);
    x.wet = w; x.level = l; std::memcpy(x.p, p, sizeof p);
}

void FxRack::oneRaw(FxModule& x, float* L, float* R, int n) {
    if (x.kind == FxModule::Bode || x.kind == FxModule::None || (x.kind == FxModule::Conv && !x.ir)) return;
    const float wet = clampf(x.wet, 0, 1); if (wet <= 0 && x.kind != FxModule::Utils && x.kind != FxModule::EQ) { if (x.level != 1) for (int k = 0; k < n; ++k) { L[k] *= x.level; R[k] *= x.level; } return; }
    float* dL = tL.data(); float* dR = tR.data(); std::memcpy(dL, L, sizeof(float) * n); std::memcpy(dR, R, sizeof(float) * n);
    switch (x.kind) {
    case FxModule::Dist: {
        const float g = db(x.p[0] * 24.f), comp = std::pow(g, -.25f); BQ f; const int pre = (int)x.p[1];   // comp: more drive is louder, but not by the whole drive (matched on two renders)
        if (pre) { const float hz = fhz(x.p[2]), q = 1.f / (2 * std::sinh(std::log(2.f) / 2 * std::max(.05f, x.p[3]))); f.set(x.p[4] > .5f ? 1 : 0, hz, std::max(.3f, q), 0, sr); }
        for (int c = 0; c < 2; ++c) { float* s = c ? R : L; float* fs = x.st + c * 4; float& z = x.st[20 + c];
            for (int k = 0; k < n; ++k) { float v = s[k]; if (pre == 1) v = f.run(v, fs);
                if (x.sub == 8) { const int hold = 1 + (int)(x.p[0] * x.p[0] * 40); if (x.cnt % hold == 0 || c == 1) x.hold[c] = v; if (c == 0) ++x.cnt; v = x.hold[c]; }
                else v = shape(x.sub, v * g, z) * comp;
                if (pre == 2) v = f.run(v, fs); s[k] = v; } }
        break; }
    case FxModule::Comp: {
        const float th = x.p[0], ratio = std::max(1.f, x.p[1]), limit = ratio > 1000.f, at = std::exp(-1.f / (std::max(1e-4f, x.p[2]) * sr)), rl = std::exp(-1.f / (std::max(1e-3f, x.p[3]) * sr));
        const float mk = x.p[4]; float& env = x.st[0];
        if (x.p[5] > .5f) {   // multiband: three bands each compressed, with their own gain
            BQ l1, h1, l2, h2; l1.set(0, x.p[6], .7071f, 0, sr); h1.set(1, x.p[6], .7071f, 0, sr); l2.set(0, x.p[7], .7071f, 0, sr); h2.set(1, x.p[7], .7071f, 0, sr);
            for (int k = 0; k < n; ++k) { float out[2] = {0, 0}; const float in[2] = {L[k], R[k]};
                float bands[3][2];
                for (int c = 0; c < 2; ++c) { float* s = x.st + 8 + c * 16; const float lo = l1.run(l1.run(in[c], s), s + 2), rest = h1.run(h1.run(in[c], s + 4), s + 6);
                    bands[1][c] = l2.run(l2.run(rest, s + 8), s + 10); bands[2][c] = h2.run(h2.run(rest, s + 12), s + 14); bands[0][c] = lo; }
                for (int b = 0; b < 3; ++b) { const float lv = std::max(std::fabs(bands[b][0]), std::fabs(bands[b][1])); float& e = x.st[1 + b]; e = lv > e ? at * e + (1 - at) * lv : rl * e + (1 - rl) * lv;
                    const float edb = 20 * std::log10(e + 1e-9f), over = edb - th, gr = over > 0 ? (limit ? -over : -over * (1 - 1 / ratio)) : 0, g = db(gr) * x.p[8 + b];
                    out[0] += bands[b][0] * g; out[1] += bands[b][1] * g; }
                L[k] = out[0]; R[k] = out[1]; }   /* multiband: the bands' own gains, no makeup (matched on two renders) */
        } else for (int k = 0; k < n; ++k) { const float lv = std::max(std::fabs(L[k]), std::fabs(R[k])); env = lv > env ? at * env + (1 - at) * lv : rl * env + (1 - rl) * lv;
            const float edb = 20 * std::log10(env + 1e-9f), over = edb - th, gr = over > 0 ? (limit ? -over : -over * (1 - 1 / ratio)) : 0, g = db(gr) * mk; L[k] *= g; R[k] *= g; }
        break; }
    case FxModule::EQ: {
        BQ b[2]; for (int i = 0; i < 2; ++i) { const float f = x.p[i * 4], g = x.p[i * 4 + 1], q = .3f + std::pow(clampf(x.p[i * 4 + 2], 0, 100) / 100.f, 2.f) * 12.f; const int t = (int)x.p[i * 4 + 3];
            b[i].set(t == 1 ? 4 : t == 2 ? (i == 0 ? 1 : 0) : (i == 0 ? 5 : 6), f, t == 0 ? .7071f : q, g, sr); }
        for (int c = 0; c < 2; ++c) { float* s = c ? R : L; for (int k = 0; k < n; ++k) s[k] = b[1].run(b[0].run(s[k], x.st + c * 8), x.st + c * 8 + 2); }
        break; }
    case FxModule::Filter: {
        const float hz = 20.f * std::pow(1000.f, clampf(x.p[0], 0, 1)), q = .5f + x.p[1] * x.p[1] * 20.f, drv = 1 + x.p[2] * 4.f, dn = 1.f / drv;   // 20 Hz–20 kHz (matched on a render)   // drive saturates without making it louder
        if (x.sub == 6 || x.sub == 7) { const int half = x.len / 2; const float dt = x.sub == 6 ? sr / std::max(20.f, hz) : sr * (.002f + x.p[0] * .03f), fb = x.sub == 6 ? .2f + x.p[1] * .75f : .6f;
            for (int k = 0; k < n; ++k) { for (int c = 0; c < 2; ++c) { float* b = x.buf.data() + c * half; const float d = lerpRead(b, half, (float)x.pos - dt * (c ? 1.07f : 1.f));
                    float* s = c ? R : L; const float in = std::tanh(s[k] * drv) * dn;
                    if (x.sub == 6) { b[x.pos % half] = in + d * fb; s[k] = (in + d) * .5f; } else { const float v = in + d * fb; b[x.pos % half] = v; s[k] = d - v * fb; } }
                x.pos = (x.pos + 1) % half; }
        } else {   // (v445) zero-delay state-variable filters: stable when the frequency and resonance move fast (the biquads blew up)
            const float g = std::tan(kPi * std::min(hz, sr * .45f) / sr), kq = 1.f / q, k1 = 1.4142f;
            auto svf = [&](float in, float* z, float kk, float& lp, float& bp, float& hp) { const float a1 = 1 / (1 + g * (g + kk)); hp = (in - (kk + g) * z[0] - z[1]) * a1; const float v1 = g * hp + z[0]; bp = v1; const float v2 = g * v1 + z[1]; lp = v2; z[0] = g * hp + v1; z[1] = g * v1 + v2; };
            const bool two = x.sub == 1 || x.sub == 3;
            for (int c = 0; c < 2; ++c) { float* sg = c ? R : L; float* z = x.st + c * 4;
                for (int k = 0; k < n; ++k) { float v = drv > 1.001f ? std::tanh(sg[k] * drv) * dn : sg[k]; float lp, bp, hp;
                    if (two) { svf(v, z, k1, lp, bp, hp); v = x.sub == 1 ? lp : hp; }
                    svf(v, z + 2, kq, lp, bp, hp);
                    v = x.sub == 2 || x.sub == 3 ? hp : x.sub == 4 ? bp * kq : x.sub == 5 ? lp + hp : lp;
                    sg[k] = std::isfinite(v) ? v : 0.f; if (!std::isfinite(z[0] + z[1] + z[2] + z[3])) { z[0] = z[1] = z[2] = z[3] = 0; } } } }
        break; }
    case FxModule::Reverb: {   // 8-line feedback delay network; size sets the room, the type the colour
        static const float base[8] = {.0297f, .0371f, .0411f, .0437f, .0533f, .0599f, .0671f, .0773f};
        const float size = .35f + x.p[0] * 1.3f + (x.sub == 3 ? .6f : x.sub == 4 ? .9f : 0), t60 = (.3f + x.p[0] * x.p[0] * 6.f) * (x.sub == 1 ? 1.4f : x.sub == 3 ? 2.5f : x.sub == 4 ? 3.5f : 1.f) * (.6f + x.p[1] * .8f);
        const float damp = clampf(std::exp(-2 * kPi * fhz(.4f + x.p[3] * .6f) / sr), 0, .99f), lowc = fhz(x.p[2] * .6f);
        const int seg = (int)(sr * .2f) + 1, pre = std::max(0, (int)(x.p[5] * sr)), preLen = x.len - seg * 8; float* pd = x.buf.data() + seg * 8;
        int ln[8]; float g[8]; for (int j = 0; j < 8; ++j) { ln[j] = std::min(seg - 1, (int)(base[j] * size * sr)); g[j] = std::pow(10.f, -3.f * ln[j] / sr / std::max(.1f, t60)); }
        BQ hp; hp.set(1, lowc, .7f, 0, sr); const float w = clampf(x.p[4], 0, 1);
        for (int k = 0; k < n; ++k) {
            float in = (L[k] + R[k]) * .5f; in = hp.run(in, x.st + 40);
            if (preLen > 1) { pd[x.cnt % preLen] = in; in = pd[(x.cnt + preLen - std::min(pre, preLen - 1)) % preLen]; } ++x.cnt;
            float o[8]; for (int j = 0; j < 8; ++j) o[j] = x.buf[(size_t)j * seg + (x.pos + seg - ln[j]) % seg];
            float h[8]; for (int j = 0; j < 8; ++j) h[j] = o[j];   // Hadamard 8
            for (int s2 = 1; s2 < 8; s2 <<= 1) for (int j = 0; j < 8; ++j) if (!(j & s2)) { const float a = h[j], b = h[j + s2]; h[j] = a + b; h[j + s2] = a - b; }
            for (int j = 0; j < 8; ++j) { float v = h[j] * .35355f * g[j]; x.st[j] = v + (x.st[j] - v) * damp; x.buf[(size_t)j * seg + x.pos] = in * (j & 1 ? -1.f : 1.f) * .5f + x.st[j]; }
            x.pos = (x.pos + 1) % seg;
            const float oL = (o[0] + o[2] + o[4] + o[6]) * .5f, oR = (o[1] + o[3] + o[5] + o[7]) * .5f, mid = (oL + oR) * .5f, side = (oL - oR) * .5f * w;
            L[k] = mid + side; R[k] = mid - side; }
        break; }
    case FxModule::Delay: {
        const int half = x.len / 2; const float bar = 240.f / std::max(20.f, bpm);
        const float tl = clampf((x.p[0] < 0 ? -x.p[0] * bar : x.p[0]) * sr, 1, half - 2), tr = clampf((x.p[1] < 0 ? -x.p[1] * bar : x.p[1]) * sr, 1, half - 2), fb = clampf(x.p[2], 0, .98f);
        BQ f; f.set(2, x.p[3], 1.f / (2 * std::sinh(std::log(2.f) / 2 * std::max(.3f, x.p[4]))), 0, sr);
        for (int k = 0; k < n; ++k) { float* bl = x.buf.data(); float* br = bl + half;
            const float yl = lerpRead(bl, half, (float)x.pos - tl), yr = lerpRead(br, half, (float)x.pos - tr);
            const float fl = f.run(yl, x.st), fr = f.run(yr, x.st + 2);
            if (x.sub == 1) { bl[x.pos] = (L[k] + R[k]) * .5f + fr * fb; br[x.pos] = fl * fb; }   // ping-pong
            else { bl[x.pos] = L[k] + fl * fb; br[x.pos] = R[k] + fr * fb; }
            L[k] = fl; R[k] = fr; x.pos = (x.pos + 1) % half; }
        break; }
    case FxModule::Utils: {
        BQ hp, lp, lx; if (x.p[3] > 1) hp.set(1, x.p[3], .7071f, 0, sr); if (x.p[4] > 1) lp.set(0, x.p[4], .7071f, 0, sr); lx.set(0, x.p[2], .7071f, 0, sr);
        const float w = x.p[0], bal = clampf(x.p[5], -1, 1);
        for (int k = 0; k < n; ++k) { float l = L[k], r = R[k];
            if (x.p[3] > 1) { l = hp.run(l, x.st); r = hp.run(r, x.st + 2); } if (x.p[4] > 1) { l = lp.run(l, x.st + 4); r = lp.run(r, x.st + 6); }
            float mid = (l + r) * .5f, side = (l - r) * .5f;
            if (x.p[1] > .5f) side -= lx.run(lx.run(side, x.st + 8), x.st + 10);   // bass in mono
            side *= w; l = mid + side; r = mid - side; L[k] = l * std::min(1.f, 1 - bal); R[k] = r * std::min(1.f, 1 + bal); }
        x.wet = 1; break; }
    case FxModule::Chorus: case FxModule::Hyper: case FxModule::Flanger: {
        const int half = x.len / 2; float* bl = x.buf.data(); float* br = bl + half;
        int voices = 2; float base = x.p[0] * .001f * sr, base2 = x.p[1] * .001f * sr, depth = x.p[2] * .001f * sr, rate = x.p[3], fb = x.p[4];
        if (x.kind == FxModule::Hyper) { voices = 1 + (int)std::min(7.f, x.p[0]); base = (.006f + x.p[2] * .01f) * sr; base2 = base * .6f; depth = (.0005f + x.p[2] * .003f) * sr; rate = .1f + x.p[1] * 3.f; fb = 0; }
        if (x.kind == FxModule::Flanger) { voices = 1; base = .0008f * sr; base2 = base; depth = (.0003f + x.p[1] * .004f) * sr; rate = x.p[0]; fb = x.p[2] * .95f; }
        BQ f; const bool filt = x.kind == FxModule::Chorus && (x.p[6] > .5f ? x.p[5] > 25 : x.p[5] < 19000); if (filt) f.set(x.p[6] > .5f ? 1 : 0, x.p[5], .7071f, 0, sr);
        const float inc = rate / sr, wph = x.kind == FxModule::Flanger ? x.p[3] / 360.f : .25f;
        for (int k = 0; k < n; ++k) {
            float yl = 0, yr = 0;
            for (int v = 0; v < voices; ++v) { const float off = (float)v / voices, b = v & 1 ? base2 : base;
                const float ml = std::sin(2 * kPi * (x.ph + off)), mr = std::sin(2 * kPi * (x.ph + off + wph));
                yl += lerpRead(bl, half, (float)x.pos - std::max(1.f, b + depth * (1 + ml) * .5f)); yr += lerpRead(br, half, (float)x.pos - std::max(1.f, b + depth * (1 + mr) * .5f)); }
            yl /= std::sqrt((float)voices); yr /= std::sqrt((float)voices);
            if (filt) { yl = f.run(yl, x.st); yr = f.run(yr, x.st + 2); }
            const float fbs = std::min(.9f, fb) / std::sqrt((float)voices);   // (v445) the feedback of the summed voices stays below 1 (it ran away)
            bl[x.pos] = L[k] + yl * fbs; br[x.pos] = R[k] + yr * fbs;
            L[k] = yl; R[k] = yr; x.pos = (x.pos + 1) % half; x.ph += inc; if (x.ph >= 1) x.ph -= 1; }
        if (x.kind == FxModule::Hyper && x.p[4] > 0 && x.p[3] > 0) {   // the dimension part: short crossed delays on the result
            const float dw = clampf(x.p[4], 0, 1), d = (.004f + x.p[3] * .02f) * sr;
            for (int k = 0; k < n; ++k) { const float l = L[k], r = R[k]; float& a = x.st[30]; float& b = x.st[31]; a += (r - a) * std::min(1.f, 300.f / d); b += (l - b) * std::min(1.f, 300.f / d); L[k] = l + (a - l * .2f) * dw * .5f; R[k] = r + (b - r * .2f) * dw * .5f; }
        }
        break; }
    case FxModule::Conv: {
        float* wl = x.buf.data(); float* wr = wl + maxBlock; const int nn = std::min(n, maxBlock);
        std::fill(wl, wl + nn, 0.f); std::fill(wr, wr + nn, 0.f);
        for (int k = 0; k < nn; ++k) { L[k] *= x.p[3]; R[k] *= x.p[3]; }
        x.conv.process(L, R, wl, wr, nn);
        const float tone = clampf(x.p[2], -1, 1), c = std::exp(-2 * kPi * 1200.f / sr);   // tone: tilt, darker below 0, brighter above
        for (int k = 0; k < nn; ++k) { float& zl = x.st[0]; float& zr = x.st[1]; zl = wl[k] + (zl - wl[k]) * c; zr = wr[k] + (zr - wr[k]) * c;
            L[k] = tone < 0 ? wl[k] + (zl - wl[k]) * -tone : wl[k] + (wl[k] - zl) * tone; R[k] = tone < 0 ? wr[k] + (zr - wr[k]) * -tone : wr[k] + (wr[k] - zr) * tone; }
        break; }
    case FxModule::Phaser: {
        const int poles = std::min(16, (int)x.p[4]); const float inc = x.p[1] / sr, depth = clampf(x.p[2], 0, 1), fb = clampf(x.p[3], 0, .95f), wph = x.p[5] / 360.f;
        for (int k = 0; k < n; ++k) { for (int c = 0; c < 2; ++c) { const float mod = std::sin(2 * kPi * (x.ph + (c ? wph : 0))), f = clampf(x.p[0] * std::pow(2.f, mod * depth * 3.f), 30, sr * .4f);
                const float t = std::tan(kPi * f / sr), a = (t - 1) / (t + 1); float* s = c ? R : L; float v = s[k] + x.st[40 + c] * fb;
                for (int p2 = 0; p2 < poles; ++p2) { float& z = x.st[c * 16 + p2]; const float y = a * v + z; z = v - a * y; v = y; } x.st[40 + c] = v; s[k] = v; }
            x.ph += inc; if (x.ph >= 1) x.ph -= 1; }
        break; }
    default: break;
    }
    const float dry = std::cos(wet * kPi * .5f), wg = std::sin(wet * kPi * .5f), lv = x.level;   // equal-power mix
    for (int k = 0; k < n; ++k) { L[k] = (L[k] * wg + dL[k] * dry) * lv; R[k] = (R[k] * wg + dR[k] * dry) * lv; }
}


const char* FxRack::kindName(int k) {
    static const char* n[] = {"none", "distortion", "compressor", "eq", "filter", "reverb", "delay", "utility", "chorus", "hyper / dimension", "flanger", "phaser", "split", "split 3", "mid / side", "convolve", "frequency shifter"};
    return k >= 0 && k <= FxModule::Bode ? n[k] : "?";
}
int FxRack::knobs(int k, const Knob*& out) {   // (v448) ranges in the units build() stores
    static const Knob dist[] = {{-1, "mix", 0, 1, "%"}, {0, "drive", 0, 1, "%"}, {2, "freq", 0, 1, "%"}, {3, "bw", 0, 7.6f, ""}, {4, "pre / post", 0, 1, "%"}};
    static const Knob comp[] = {{-1, "mix", 0, 1, "%"}, {0, "threshold", -60, 0, "db"}, {1, "ratio", 1, 20, ""}, {2, "attack", .0001f, .5f, "s"}, {3, "release", .001f, 2, "s"}};
    static const Knob eq[] = {{-1, "mix", 0, 1, "%"}, {0, "freq 1", 20, 20000, "hz"}, {1, "gain 1", -24, 24, "db"}, {2, "q 1", 0, 100, ""}, {4, "freq 2", 20, 20000, "hz"}, {5, "gain 2", -24, 24, "db"}, {6, "q 2", 0, 100, ""}};
    static const Knob filt[] = {{-1, "mix", 0, 1, "%"}, {0, "cutoff", 0, 1, "%"}, {1, "reso", 0, 1, "%"}, {2, "drive", 0, 1, "%"}, {3, "var", 0, 1, "%"}};
    static const Knob rev[] = {{-1, "mix", 0, 1, "%"}, {0, "size", 0, 1, "%"}, {1, "decay", 0, 1, "%"}, {2, "low cut", 0, 1, "%"}, {3, "high cut", 0, 1, "%"}, {4, "width", 0, 1, "%"}};
    static const Knob del[] = {{-1, "mix", 0, 1, "%"}, {2, "feedback", 0, 1, "%"}, {3, "filter", 20, 20000, "hz"}, {4, "bw", .1f, 8, ""}};
    static const Knob util[] = {{0, "width", 0, 2, "%"}, {5, "balance", -1, 1, ""}};
    static const Knob cho[] = {{-1, "mix", 0, 1, "%"}, {2, "depth", 0, 20, "ms"}, {3, "rate", .01f, 10, "hz"}, {4, "feedback", 0, 1, "%"}};
    static const Knob hyp[] = {{-1, "mix", 0, 1, "%"}, {1, "rate", 0, 1, "%"}, {2, "detune", 0, 1, "%"}, {3, "size", 0, 1, "%"}, {4, "dimension", 0, 1, "%"}};
    static const Knob fla[] = {{-1, "mix", 0, 1, "%"}, {0, "rate", .01f, 10, "hz"}, {1, "depth", 0, 1, "%"}, {2, "feedback", 0, 1, "%"}};
    static const Knob pha[] = {{-1, "mix", 0, 1, "%"}, {0, "freq", 20, 18000, "hz"}, {1, "rate", .01f, 10, "hz"}, {2, "depth", 0, 1, "%"}, {3, "feedback", 0, 1, "%"}};
    static const Knob conv[] = {{-1, "mix", 0, 1, "%"}, {0, "size", .1f, 2, "%"}, {1, "decay", 0, 1, "%"}, {2, "tone", -1, 1, ""}};
#define K_(a) out = a; return (int)(sizeof a / sizeof *a)
    switch (k) { case FxModule::Dist: K_(dist); case FxModule::Comp: K_(comp); case FxModule::EQ: K_(eq); case FxModule::Filter: K_(filt); case FxModule::Reverb: K_(rev);
                 case FxModule::Delay: K_(del); case FxModule::Utils: K_(util); case FxModule::Chorus: K_(cho); case FxModule::Hyper: K_(hyp); case FxModule::Flanger: K_(fla);
                 case FxModule::Phaser: K_(pha); case FxModule::Conv: K_(conv); default: out = nullptr; return 0; }
#undef K_
}
}} // namespace blonda::wave
