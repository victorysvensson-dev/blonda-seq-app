#include "blonda/seq3.hpp"
#include "blonda/fxjson.hpp"
#include <climits>
#include <cstring>
#include <map>
#include <cstdlib>
#include <cstdio>

namespace blonda {

static const char* kTrackIds[kTracks] = {"kick", "snare", "clap", "hat", "ohat", "perc", "bass", "keys", "lead", "pad",
    "tom", "rim", "shaker", "bell", "conga", "clave", "snap", "tick", "kick2", "snare2", "syn5", "syn6", "syn7", "syn8"};
const char* trackIdOf(int i) { return i >= 0 && i < kTracks ? kTrackIds[i] : ""; }
static const char* kMelIds[kMel] = {"bass", "keys", "lead", "pad", "syn5", "syn6", "syn7", "syn8"};
// the extra drum tracks play the voices of a drum kind, starting on their own model (web TRACKS kind / dm)
static DrumKind drumKindOf(int t) { static const DrumKind x[10] = {DrumKind::Perc, DrumKind::Snare, DrumKind::Hat, DrumKind::Perc, DrumKind::Perc, DrumKind::Perc, DrumKind::Clap, DrumKind::Hat, DrumKind::Kick, DrumKind::Snare};
    return t < 6 ? (DrumKind)t : (t >= 10 && t < 20 ? x[t - 10] : DrumKind::Perc); }
static const char* drumDefaultKit(int t) { static const char* d[10] = {"tom", "rim", "shaker", "cowbell", "conga", "clave", "snap", "tick", "808", "909"}; return t >= 10 && t < 20 ? d[t - 10] : ""; }

// ---------------------------------------------------------------- helpers
// Web Audio biquad designs (LP/HP: Q in dB; BP: linear Q)
static void designBQ(int type, float f, float q, float sr, float* c) {
    f = clampf(f, 1.f, sr * .5f - 1.f);
    const float w = kTwoPi * f / sr, cs = std::cos(w), sn = std::sin(w); float b0, b1, b2, a0, a1, a2;
    if (type == 2) { const float al = sn / (2 * q); b0 = al; b1 = 0; b2 = -al; a0 = 1 + al; a1 = -2 * cs; a2 = 1 - al; }
    else { const float al = sn / (2 * std::pow(10.f, q / 20.f)); a0 = 1 + al; a1 = -2 * cs; a2 = 1 - al;
        if (type == 0) { b0 = (1 - cs) * .5f; b1 = 1 - cs; b2 = b0; } else { b0 = (1 + cs) * .5f; b1 = -(1 + cs); b2 = b0; } }
    c[0] = b0 / a0; c[1] = b1 / a0; c[2] = b2 / a0; c[3] = a1 / a0; c[4] = a2 / a0;
}
// Web Audio lowshelf (3) / highshelf (4) / peaking (5); shelves ignore Q (S = 1), gain in dB
static void designEQ(int type, float f, float q, float gainDb, float sr, float* c) {
    f = clampf(f, 1.f, sr * .5f - 1.f);
    const float A = std::pow(10.f, gainDb / 40.f), w = kTwoPi * f / sr, cs = std::cos(w), sn = std::sin(w); float b0, b1, b2, a0, a1, a2;
    if (type == 5) { const float al = sn / (2 * q); b0 = 1 + al * A; b1 = -2 * cs; b2 = 1 - al * A; a0 = 1 + al / A; a1 = -2 * cs; a2 = 1 - al / A; }
    else { const float al = sn / 2 * std::sqrt(2.f), k = 2 * std::sqrt(A) * al;
        if (type == 3) { b0 = A * ((A + 1) - (A - 1) * cs + k); b1 = 2 * A * ((A - 1) - (A + 1) * cs); b2 = A * ((A + 1) - (A - 1) * cs - k); a0 = (A + 1) + (A - 1) * cs + k; a1 = -2 * ((A - 1) + (A + 1) * cs); a2 = (A + 1) + (A - 1) * cs - k; }
        else { b0 = A * ((A + 1) + (A - 1) * cs + k); b1 = -2 * A * ((A - 1) + (A + 1) * cs); b2 = A * ((A + 1) + (A - 1) * cs - k); a0 = (A + 1) - (A - 1) * cs + k; a1 = 2 * ((A - 1) - (A + 1) * cs); a2 = (A + 1) - (A - 1) * cs - k; } }
    c[0] = b0 / a0; c[1] = b1 / a0; c[2] = b2 / a0; c[3] = a1 / a0; c[4] = a2 / a0;
}
// Web Audio allpass (Q linear)
static void designAP(float f, float q, float sr, float* c) {
    f = clampf(f, 1.f, sr * .5f - 1.f); const float w = kTwoPi * f / sr, cs = std::cos(w), al = std::sin(w) / (2 * q), a0 = 1 + al;
    c[0] = (1 - al) / a0; c[1] = -2 * cs / a0; c[2] = (1 + al) / a0; c[3] = -2 * cs / a0; c[4] = (1 - al) / a0;
}
static inline float runBQ(const float* c, float* z, float x) { const float y = c[0] * x + z[0]; z[0] = c[1] * x - c[3] * y + z[1]; z[1] = c[2] * x - c[4] * y; return y; }
// web driveCurve(amt) = tanh(k·x·DRV_H) / tanh(k) / DRV_H on x in [-1, 1] (DRV_H = 4, the page's headroom); kn = 1/tanh(k)
// (v521) how much of the mix goes into the master tape stage (web 104 TAPE_IN), made up after it: .25 = 12 dB under the old
// full level (v<521: .5). A full mix with chords drove the tanh into clear distortion (intermodulation – Victory: "analog distar
// när man spelar ackord"); the small-signal gain and the drive knob's colour stay the same, only the clean range is 6 dB larger.
static constexpr float kTapeIn = .25f;
static inline float driveCurve(float x, float k, float kn) { x = clampf(x, -1.f, 1.f); return std::tanh(k * x * kDriveH) * kn * (1.f / kDriveH); }
static float crushCurve(float x, int bits) {   // 2048-point staircase, linearly interpolated like a WaveShaper
    const float st = (float)(1 << std::min(24, std::max(0, bits))) / 2.f; x = clampf(x, -1.f, 1.f);
    const float pos = (x + 1.f) * .5f * 2047.f; const int i0 = (int)pos; const float fr = pos - i0;
    auto cv = [&](int i) { const float u = i / 2047.f * 2.f - 1.f; return std::round(u * st) / st; };
    return i0 >= 2047 ? cv(2047) : cv(i0) + (cv(i0 + 1) - cv(i0)) * fr;
}
static void panStereo(float& l, float& r, float pan) {
    pan = clampf(pan, -1, 1); const float x = pan <= 0 ? pan + 1 : pan, gl = std::cos(x * kPi * .5f), gr = std::sin(x * kPi * .5f);
    if (pan <= 0) { const float L = l + r * gl, R = r * gr; l = L; r = R; } else { const float L = l * gl, R = r + l * gr; l = L; r = R; }
}
static int scaleIndex(const std::vector<int>& sc, int n) { for (size_t i = 0; i < sc.size(); ++i) if (sc[i] == n) return (int)i; for (size_t i = 0; i < sc.size(); ++i) if (sc[i] >= n) return (int)i; return -1; }
static const std::vector<int>& SCALE() { static std::vector<int> s; if (s.empty()) { const int st[7] = {0, 2, 3, 5, 7, 8, 10}; for (int o = 1; o < 7; ++o) for (int x : st) { int m = 9 + 12 * o + x; if (m >= 33 && m <= 81) s.push_back(m); } } return s; }

// ---------------------------------------------------------------- project loading
bool Project::loadJSON(const std::string& text, std::string* err) {
    json::Value S; if (!json::parse(text, S) || S.type != json::Value::Object) { if (err) *err = "invalid JSON"; return false; }
    bpm = (float)S["bpm"].numOr(118); pat = (int)S["pat"].numOr(0); solo = (int)S["solo"].numOr(-1);
    for (int i = 0; i < kTracks; ++i) {
        mute[i] = (int)S["mute"][i].numOr(0);
        const json::Value& p = S["params"][kTrackIds[i]];
        params[i] = {(float)p["level"].numOr(.5), (float)p["tune"].numOr(0), (float)p["decay"].numOr(.4), (float)p["tone"].numOr(.5), (float)p["pan"].numOr(0), (float)p["echo"].numOr(0), (float)p["space"].numOr(0)};
        const json::Value& f = S["tfx"][kTrackIds[i]];
        tfx[i] = {(float)f["drive"].numOr(0), (float)f["filt"].numOr(0), (float)f["reso"].numOr(0), (float)f["crush"].numOr(0), (float)f["comp"].numOr(0), (float)f["pump"].numOr(0)};
        len[i] = (int)S["len"][kTrackIds[i]].numOr(16);
    }
    const json::Value& m = S["master"];
    master = {(float)m["filter"].numOr(0), (float)m["echo"].numOr(.38), (float)m["space"].numOr(.4), (float)m["drive"].numOr(.12), (float)m["pump"].numOr(.4), (float)m["swing"].numOr(.12), (float)m["vol"].numOr(.75),
              (float)m["eqL"].numOr(0), (float)m["eqM"].numOr(0), (float)m["eqH"].numOr(0), (float)m["glue"].numOr(.5), (float)m["width"].numOr(1), (float)m["loud"].numOr(0)};
    { MasterParams::Eq& q = master.eq; auto B = [&](const char* k, bool d) { return m[k].numOr(d ? 1 : 0) != 0; }; auto F = [&](const char* k, float d) { return (float)m[k].numOr(d); };
      q.on = B("eqOn", 1); q.hpOn = B("eqHPon", 0); q.hpF = F("eqHPf", 30); q.hpS = F("eqHPs", 24); q.hpQ = F("eqHPq", .71f); q.lOn = B("eqLon", 1); q.lF = F("eqLf", 110);
      q.p1On = B("eqP1on", 1); q.p1 = F("eqP1", 0); q.p1F = F("eqP1f", 200); q.p1Q = F("eqP1q", 1); q.p2On = B("eqP2on", 1); q.p2 = F("eqP2", 0); q.p2F = F("eqP2f", 600); q.p2Q = F("eqP2q", 1);
      q.mOn = B("eqMon", 1); q.mF = F("eqMf", 1500); q.mQ = F("eqMq", .8f); q.p4On = B("eqP4on", 1); q.p4 = F("eqP4", 0); q.p4F = F("eqP4f", 3500); q.p4Q = F("eqP4q", 1);
      q.hOn = B("eqHon", 1); q.hF = F("eqHf", 8000); q.lpOn = B("eqLPon", 0); q.lpF = F("eqLPf", 18000); q.lpS = F("eqLPs", 24); q.lpQ = F("eqLPq", .71f); }
    { MasterParams::Mb& b = master.mb; b.on = m["mbOn"].numOr(0) != 0; b.f1 = (float)m["mbF1"].numOr(200); b.f2 = (float)m["mbF2"].numOr(2500); b.a = (float)m["mbA"].numOr(.01); b.rl = (float)m["mbRl"].numOr(.15);
      for (int i = 0; i < 3; ++i) { const std::string k = std::to_string(i); b.t[i] = (float)m["mbT" + k].numOr(-18); b.r[i] = (float)m["mbR" + k].numOr(2.5); b.g[i] = (float)m["mbG" + k].numOr(0); b.o[i] = m["mbO" + k].numOr(1) != 0; } }
    for (int b = 0; b < kBuses; ++b) { const json::Value& B = S["bus"][kBusIds[b]]; BusParams& o = bus[b];
        o.lv = (float)B["lv"].numOr(1); o.filter = (float)B["filter"].numOr(0); o.drive = (float)B["drive"].numOr(0); o.glue = (float)B["glue"].numOr(0); o.mute = (int)B["mute"].numOr(0); o.solo = (int)B["solo"].numOr(0);
        const json::Value& Pm = B["pump"]; o.pump.src = Pm["src"].strOr("") == "beat" ? 1 : 0; o.pump.rate = std::max(1, (int)Pm["rate"].numOr(4));
        o.pump.shape = Pm["shape"].type == json::Value::Number ? (float)Pm["shape"].numOr(.5) : -1.f; o.pump.rel = Pm["rel"].type == json::Value::Number ? (float)Pm["rel"].numOr(.2) : -1.f; o.pump.amt = (float)Pm["amt"].numOr(0); }
    // several soloed channels (web S.solos); an old single S.solo becomes one entry
    for (int i = 0; i < kTracks; ++i) solos[i] = (int)S["solos"][i].numOr(0) ? 1 : 0;
    if (solo >= 0 && solo < kTracks) { solos[solo] = 1; }
    soloX.clear(); { const json::Value& So = S["solos"]; if (So.type == json::Value::Array) for (int i = kTracks; i < (int)So.arr.size() && i < 128; ++i) if ((int)So[i].numOr(0)) soloX.push_back(i); }
    solo = -1;
    const json::Value& X = S["fx"];
    fx.echoOn = X["echo"]["on"].numOr(1) != 0; fx.echoFb = (float)X["echo"]["fb"].numOr(.38); fx.echoTime = (float)X["echo"]["time"].numOr(.75);
    fx.spaceOn = X["space"]["on"].numOr(1) != 0; fx.spaceSize = (float)X["space"]["size"].numOr(2.6);
    fx.tapeOn = X["tape"]["on"].numOr(1) != 0; fx.tapeColor = (float)X["tape"]["color"].numOr(.75);
    fx.crushOn = X["crush"]["on"].numOr(0) != 0; fx.crushBits = (float)X["crush"]["bits"].numOr(6); fx.crushMix = (float)X["crush"]["mix"].numOr(.4);
    for (int k = 0; k < kMel; ++k) {
        static const char* defI[kMel] = {"analog", "analog", "pluck", "super", "bris", "fm", "sh101", "acid"};
        inst[k] = S["inst"][kMelIds[k]].strOr(defI[k]);
        vmM[k] = (int)S["vm"][kMelIds[k]]["m"].numOr(0); vmGl[k] = (float)S["vm"][kMelIds[k]]["gl"].numOr(0);   // (v451) voice mode and glide (web 105 melVoice)
        const json::Value& sy = S["synth"][kMelIds[k]]; AnalogP& a = synth[k];
        const std::string w = sy["wave"].strOr("sawtooth"); a.wave = w == "sine" ? 0 : w == "square" ? 1 : w == "triangle" ? 3 : 2;
        a.a = (float)sy["a"].numOr(a.a); a.d = (float)sy["d"].numOr(a.d); a.s = (float)sy["s"].numOr(a.s); a.r = (float)sy["r"].numOr(a.r);
        a.cut = (float)sy["cut"].numOr(a.cut); a.res = (float)sy["res"].numOr(a.res); a.env = (float)sy["env"].numOr(a.env);
    }
#define NF(o, js, f) o.f = (float)js[#f].numOr(o.f);
#define NI(o, js, f) o.f = (int)js[#f].numOr(o.f);
    auto readEng = [](EngineParams& eng, BrisParams& bris, const json::Value& E) {
    { auto& o = eng.acid; const auto& j = E["acid"]; NF(o, j, cut) NF(o, j, res) NF(o, j, env) NF(o, j, dec) NF(o, j, acc) NF(o, j, drive) NF(o, j, dtone) NF(o, j, st) NI(o, j, slide) NF(o, j, aA) NF(o, j, aD) NF(o, j, aS) NF(o, j, aR) o.wave = j["wave"].strOr("sawtooth") == "square" ? 1 : 2; }
    { auto& o = eng.sub; const auto& j = E["sub"]; NF(o, j, decay) NF(o, j, punch) NF(o, j, drive) NF(o, j, tone) NF(o, j, glide) NF(o, j, click) NF(o, j, att) NF(o, j, sus) NF(o, j, rel) }
    { auto& o = eng.fm; const auto& j = E["fm"]; NF(o, j, ratio) NF(o, j, index) NF(o, j, decay) NF(o, j, bell) NF(o, j, rel) NF(o, j, bright) NF(o, j, att) NF(o, j, sus) }
    { auto& o = eng.pluck; const auto& j = E["pluck"]; NF(o, j, damp) NF(o, j, bright) NF(o, j, body) NF(o, j, len) NF(o, j, width) NF(o, j, drive) NF(o, j, att) NF(o, j, rel) }
    { auto& o = eng.super_; const auto& j = E["super"]; NF(o, j, detune) NF(o, j, attack) NF(o, j, release) NF(o, j, bright) NF(o, j, width) NF(o, j, air) NF(o, j, decay) NF(o, j, sustain) }
    { auto& o = eng.strak; const auto& j = E["strak"]; NF(o, j, attack) NF(o, j, release) NF(o, j, bright) NF(o, j, ens) NF(o, j, vib) NF(o, j, oct) NF(o, j, body) NF(o, j, decay) NF(o, j, sustain) }
    { auto& o = eng.chip; const auto& j = E["chip"]; NI(o, j, duty) NF(o, j, dec) NF(o, j, vib) NF(o, j, arp) NF(o, j, crush) NI(o, j, oct) NI(o, j, arpm) NF(o, j, att) NF(o, j, sus) NF(o, j, rel) }
    { auto& o = eng.sh101; const auto& j = E["sh101"]; NF(o, j, lfoR) NI(o, j, lfoW) NF(o, j, vcoMod) NI(o, j, range) NF(o, j, pw) NI(o, j, pwmSrc) NF(o, j, pulse) NF(o, j, saw) NF(o, j, sub) NI(o, j, subMode)
      NF(o, j, noise) NF(o, j, cut) NF(o, j, res) NF(o, j, env) NF(o, j, vcfMod) NF(o, j, kybd) NI(o, j, vcaMode) NF(o, j, A) NF(o, j, D) NF(o, j, S) NF(o, j, R) NF(o, j, porta) NI(o, j, portaMode) NF(o, j, vol) }
    { auto& o = eng.mini; const auto& j = E["mini"]; NI(o, j, o1r) NI(o, j, o1w) NI(o, j, o2r) NI(o, j, o2w) NF(o, j, o2f) NI(o, j, o3r) NI(o, j, o3w) NF(o, j, o3f) NI(o, j, o3lfo)
      NF(o, j, m1) NI(o, j, m1on) NF(o, j, m2) NI(o, j, m2on) NF(o, j, m3) NI(o, j, m3on) NF(o, j, mn) NI(o, j, mnon) NI(o, j, ncol) NF(o, j, cut) NF(o, j, emph) NF(o, j, contour)
      NF(o, j, fA) NF(o, j, fD) NF(o, j, fS) NF(o, j, aA) NF(o, j, aD) NF(o, j, aS) NI(o, j, decSw) NI(o, j, kt1) NI(o, j, kt2) NF(o, j, glide) NI(o, j, glideOn) NF(o, j, modmix) NI(o, j, oscMod) NI(o, j, filtMod) NF(o, j, modAmt) NF(o, j, vol) }
    { auto& o = eng.grime; const auto& j = E["grime"]; NI(o, j, wave) NF(o, j, cut) NF(o, j, res) NF(o, j, wob) NI(o, j, rate) NI(o, j, shape) NF(o, j, amp) NF(o, j, env) NF(o, j, dec) NF(o, j, dive) NF(o, j, dt)
      NF(o, j, glide) NF(o, j, sub) NF(o, j, drive) NF(o, j, growl) NF(o, j, vol) NI(o, j, oct) NF(o, j, uni) NI(o, j, ratio) NF(o, j, fold) NF(o, j, form) NF(o, j, vowel) NF(o, j, talk) NI(o, j, trate) NF(o, j, grow) NF(o, j, grT) NF(o, j, aA) NF(o, j, aD) NF(o, j, aS) NF(o, j, aR) }
    { auto& o = bris; const auto& j = E["bris"]; NF(o, j, wave) NF(o, j, pw) NF(o, j, det) NF(o, j, sub) NF(o, j, noise) NF(o, j, glide) NF(o, j, drift) NF(o, j, cut) NF(o, j, res) NF(o, j, fenv) NF(o, j, kt) NF(o, j, fvel)
      NF(o, j, fA) NF(o, j, fD) NF(o, j, fS) NF(o, j, fR) NF(o, j, aA) NF(o, j, aD) NF(o, j, aS) NF(o, j, aR) NF(o, j, lfoW) NF(o, j, lfoR) NF(o, j, lfoSync) NF(o, j, lfoDest) NF(o, j, lfoAmt)
      NF(o, j, cho) NF(o, j, choMix) NF(o, j, dly) NF(o, j, dlyT) NF(o, j, dlyFb) NF(o, j, vmode) NF(o, j, vol) }
    };
#undef NF
#undef NI
    readEng(eng, bris, S["eng"]);
    // (v526) every synth channel's own engine (web 256zze S.et[track][engine]); a project without it: the shared one, as before
    for (int k = 0; k < kMel; ++k) { engT[k] = eng; brisT[k] = bris; const json::Value& T = S["et"][kMelIds[k]]; if (T.type == json::Value::Object) readEng(engT[k], brisT[k], T); }
    {   // S.mods (web piece 187): modulation per engine; _modMeta (sent by the page) has each target's range and step
        static const char* kE[16] = {"analog", "acid", "sub", "fm", "pluck", "chip", "super", "sh101", "mini", "bris", "enkel", "msx", "grime", "mfx", "wave", "strak"};   // enkel, msx, grime after the Eng order; mfx the master fx (v349); wave (v451)
        static const char* kX[5] = {"x.cut", "x.res", "x.drv", "x.pan", "x.amp"};
        static const char* kS[6] = {"l1", "l2", "env", "stp", "rnd", "vel"};
        const json::Value& MS = S["mods"]; const json::Value& MM = S["_modMeta"];
        auto readMod = [&](ModSet& M, int e, const json::Value& j) {
            for (int q = 0; q < 2; ++q) { const json::Value& L = j[q ? "l2" : "l1"]; M.l[q].rate = (int)L["rate"].numOr(M.l[q].rate); M.l[q].shape = (int)L["shape"].numOr(M.l[q].shape); M.l[q].retrig = (int)L["retrig"].numOr(0); }
            const json::Value& En = j["env"]; M.ea = (float)En["a"].numOr(M.ea); M.ed = (float)En["d"].numOr(M.ed); M.es = (float)En["s"].numOr(M.es); M.er = (float)En["r"].numOr(M.er);
            const json::Value& St = j["stp"]; M.srate = (int)St["rate"].numOr(M.srate); M.sglide = (float)St["glide"].numOr(M.sglide);
            if (St["v"].type == json::Value::Array && St["v"].arr.size() == 16) for (int i = 0; i < 16; ++i) M.sv[i] = (float)St["v"].arr[i].numOr(0);
            const json::Value& X = j["x"]; M.xc = (float)X["cut"].numOr(1); M.xr = (float)X["res"].numOr(0); M.xd = (float)X["drv"].numOr(0); M.xp = (float)X["pan"].numOr(.5); M.xa = (float)X["amp"].numOr(1);
            bool xRow = false;
            if (j["rows"].type == json::Value::Array) for (const auto& r : j["rows"].arr) {
                if (M.nrows >= 24) break; ModSet::Row& R = M.rows[M.nrows]; R = ModSet::Row{};
                const std::string src = r["src"].strOr(""), dst = r["dst"].strOr(""); R.amt = (float)r["amt"].numOr(0);
                int si = -1; for (int k = 0; k < 6; ++k) if (src == kS[k]) si = k; if (si < 0 || dst.empty()) continue; R.src = (uint8_t)si;
                for (int k = 0; k < 5; ++k) if (dst == kX[k]) R.x = (int8_t)k;
                R.pitch = dst == "pitch"; std::snprintf(R.dst, sizeof R.dst, "%s", dst.c_str());
                const json::Value& mm = MM[kE[e]][dst]; if (mm.type == json::Value::Array && mm.arr.size() >= 2) { R.max = (float)mm.arr[0].numOr(1); R.step = (float)mm.arr[1].numOr(0); }
                if (R.x != ModSet::XNONE || R.pitch) R.max = 1;
                if (e == 13) { R.x = ModSet::XNONE; R.pitch = false; R.lo = (float)r["lo"].numOr(0); R.hi = (float)r["hi"].numOr(1); R.lg = r["lg"].numOr(0) != 0 && R.lo > 0 && R.hi > R.lo; R.isInt = r["int"].numOr(0) != 0; }
                if (R.x != ModSet::XNONE && R.amt) xRow = true;
                ++M.nrows;
            }
            M.rowsAny = M.nrows > 0;
            M.xOn = xRow || std::fabs(M.xc - 1) > .001f || std::fabs(M.xr) > .001f || std::fabs(M.xd) > .001f || std::fabs(M.xp - .5f) > .001f || std::fabs(M.xa - 1) > .001f;
        };
        for (int e = 0; e < 16; ++e) { ModSet& M = mods[e]; M = ModSet{}; const json::Value& j = MS[kE[e]]; if (j.type == json::Value::Object) readMod(M, e, j); }
        // (v526) every synth channel's own modulation for the engine it plays (web S.mt[track][engine]); none sent (an older project): the shared
        const json::Value& MT = S["mt"]; const bool own = MT.type == json::Value::Object;
        for (int k = 0; k < kMel; ++k) { int e = -1; for (int q = 0; q < 16; ++q) if (q != 13 && inst[k] == kE[q]) e = q;
            ModSet& M = modsT[k]; M = ModSet{}; if (e < 0) continue;
            if (!own) { M = mods[e]; continue; }
            const json::Value& j = MT[kMelIds[k]][kE[e]]; if (j.type == json::Value::Object) readMod(M, e, j); }
    }
    {   // Simple / Sampler (the Starter's engine)
        auto knobs = [](StxKnobs& o, const json::Value& j) {
#define KF(f) o.f = (float)j[#f].numOr(o.f);
            KF(drv) KF(br) KF(tejp) KF(ton) KF(len) KF(tail) KF(vol) KF(a) KF(d) KF(s) KF(r) KF(eko)
#undef KF
        };
        enkel = StxKnobs{}; knobs(enkel, S["eng"]["enkel"]);
        static const char* poly[] = {"juno", "keys", "plock", "orgel", "mjuk", "glas", "klocka", "k\xC3\xB6r", "sinus", "mallet", "stack", "r\xC3\xB6st", "moln",
                                     "rhodes", "flygel", "gitarr", "marimba", "vibrafon", "kalimba", "dx-piano", "dx-klocka", "dx-mallet", "korn"};
        static const char* subs[] = {"s:sinus", "s:808", "s:moog", "s:kort", "fingerbas", "dx-bas"};
        for (int k = 0; k < kMel; ++k) {
            const char* id = kTrackIds[melT(k)];
            enkT[k] = enkel; knobs(enkT[k], S["enkT"][id]);
            { static const char* kn[12] = {"drv", "br", "tejp", "ton", "len", "tail", "vol", "a", "d", "s", "r", "eko"}; uint16_t m = 0;
              for (int q = 0; q < 12; ++q) if (S["enkT"][id][kn[q]].type == json::Value::Number) m |= (uint16_t)(1u << q); enkMask[k] = m; }
            const std::string v = S["enk"][id].strOr(""); bool ok = false; for (auto* p : poly) if (v == p) ok = true; for (auto* p : subs) if (v == p) ok = true;
            enk[k] = ok ? v : (k == 0 ? "s:sinus" : "juno");
            smpk[k] = (int)S["smpk"][id].numOr(std::string(id) == "syn6" ? 1 : 0);
        }
        stx = StxState{}; const json::Value& sk = S["stx"]["k"];
#define SF(f) stx.f = (float)sk[#f].numOr(stx.f);
        SF(ton) SF(len) SF(drv) SF(tejp) SF(eko) SF(rum) SF(br) SF(pump) SF(tail) SF(vol)
#undef SF
        stx.fo = (float)S["stx"]["fo"].numOr(3.4);
        { const json::Value& o = S["stx"]["on"]; stx.on = (o.type == json::Value::Bool && o.b) || (o.type == json::Value::Number && o.num != 0); }
        stx.eng = S["_stxE"].type == json::Value::Bool && S["_stxE"].b;   // the page keeps stx.on as 1 / 0
        {   // Stämmor (web 207): the page sends its chords' voicings and its knobs as _stm
            stm = StmState{}; const json::Value& M = S["_stm"];
            if (M.type == json::Value::Object) {
                auto b = [&](const char* k) { const json::Value& v = M[k]; return (v.type == json::Value::Bool && v.b) || (v.type == json::Value::Number && v.num != 0); };
                stm.on = b("on"); stm.bloom = b("bloom"); stm.silent = b("sil"); stm.bassOff = b("bassOff");
                stm.per = std::max(1, (int)M["per"].numOr(16)); stm.loop = (int)M["loop"].numOr(0);
                stm.gl = (float)M["gl"].numOr(.6); stm.ton = (float)M["ton"].numOr(.55); stm.rum = (float)M["rum"].numOr(.4); stm.lv = (float)M["lv"].numOr(.7); stm.sc = (float)M["sc"].numOr(.35);
                const json::Value& D = M["snd"]; StmState::Snd& o = stm.snd;
                for (int j = 0; j < 3; ++j) { const std::string ty = D["t"][(size_t)j].strOr("sine"); o.t[j] = ty == "sawtooth" ? 1 : ty == "triangle" ? 2 : ty == "square" ? 3 : 0;
                    o.dt[j] = (float)D["dt"][(size_t)j].numOr(0); o.g[j] = (float)D["g"][(size_t)j].numOr(0); }
                o.cut = (float)D["cut"].numOr(2600); o.q = (float)D["q"].numOr(.5); o.a = (float)D["a"].numOr(.008); o.d = (float)D["d"].numOr(1.1); o.s = (float)D["s"].numOr(.42); o.r = (float)D["r"].numOr(.6); o.v = (float)D["v"].numOr(1);
                if (M["vs"].type == json::Value::Array) for (const auto& c : M["vs"].arr) { if (stm.nch >= 16) break; auto& row = stm.vs[stm.nch++]; int n = 0;
                    if (c.type == json::Value::Array) for (const auto& x : c.arr) { if (n >= 11) break; row[n++] = (int8_t)std::max(0., std::min(127., x.numOr(60))); } row[11] = (int8_t)n; }
            }
        }
        { const json::Value& Mu = S["_stxMute"]; stx.muteAll = Mu["all"].numOr(0) != 0; stx.muteAck = Mu["ack"].numOr(0) != 0; }
        stx.atm = (float)sk["atm"].numOr(0); { const std::string a = S["stx"]["atmK"].strOr("vinyl"); stx.atmK = a == "regn" ? 1 : a == "rum" ? 2 : 0; }
        { const json::Value& L = S["stx"]["ls"]["ack"]["lv"]; const float lv = L.type == json::Value::Number ? (float)L.num : -1; stx.lsAck = lv >= 0 ? (lv / .75f) * (lv / .75f) * .8f : 1.f; }   // web: E.lg.sw starts at 1, apply sets it from ls.ack
        { const json::Value& Q = S["_stxPl"];
          auto swOf = [](const json::Value& ns, float l, StxState::Sw& o) { o = StxState::Sw{}; o.l = l; if (ns.type != json::Value::Array) return; for (const auto& x : ns.arr) { if (o.nn >= 8) break; o.ns[o.nn++] = (uint8_t)std::max(0., std::min(127., x.numOr(60))); } };
          if (Q["sw"].type == json::Value::Array) for (const auto& e : Q["sw"].arr) { const int i = (int)e[0].numOr(-1); if (i >= 0 && i < 64) swOf(e[2], (float)e[1].numOr(4), stx.sw[i]); }
          swOf(Q["f0"], 4, stx.sw0); const std::string st = Q["st"].strOr(""); for (int k = 0; k < 64 && k < (int)st.size(); ++k) if (st[k] == '1') stx.steps |= 1ull << k;   // the plan's steps and each bar's last hit (from the page)
          if (Q["lx"].type == json::Value::Array) for (int k = 0; k < 4 && k < (int)Q["lx"].arr.size(); ++k) stx.lx[k] = (int8_t)Q["lx"].arr[k].numOr(-1); }
        { const json::Value& F = S["stx"]["fx"]; if (F.type == json::Value::Object) for (int k = 1; k <= 9; ++k) { const json::Value& v = F[std::to_string(k)]; if ((v.type == json::Value::Number && v.num != 0) || (v.type == json::Value::Bool && v.b)) stx.fx |= 1u << k; } }
        for (int q = 0; q < 2; ++q) { StxSlotMeta& M = stxSlots[q]; M = StxSlotMeta{}; const json::Value& j = S["_stxSmp"][q]; if (j.type != json::Value::Object) continue;
            M.valid = true; M.id = j["id"].strOr(""); M.kit = j["kit"].numOr(0) != 0; M.ett = j["ett"].numOr(0) != 0; M.bass = j["bass"].numOr(0) != 0; M.lv = (float)j["lv"].numOr(.7); M.norm = (float)j["norm"].numOr(1);
            if (j["sl"].type == json::Value::Array) for (const auto& x : j["sl"].arr) { StxSlice s; s.n = (int)x["n"].numOr(60); s.a = (float)x["a"].numOr(0); s.b = (float)x["b"].numOr(0); s.whole = x["whole"].numOr(0) != 0;
                M.sl.push_back(s); M.bufs.push_back(x["buf"].strOr("")); if (M.sl.size() >= 48) break; } }
    }
    for (int k = 0; k < kMel; ++k) { MsxMeta& M = msx[k]; M = MsxMeta{}; const json::Value& j = S["_msx"][kMelIds[k]]; if (j.type != json::Value::Object) continue;
        M.valid = true; M.loop = j["loop"].numOr(0) != 0; M.stereo = j["ch"].numOr(1) > 1; M.att = (float)j["att"].numOr(.03); M.dec = (float)j["dec"].numOr(.5); M.sus = (float)j["sus"].numOr(1); M.rel = (float)j["rel"].numOr(.25); M.ka = (float)j["ka"].numOr(.03); M.kd = (float)j["kd"].numOr(.5); M.ks = (float)j["ks"].numOr(1); M.kr = (float)j["kr"].numOr(.25);
        if (j["rg"].type == json::Value::Array) for (const auto& x : j["rg"].arr) { MsxMeta::Rg r{(int)x["lo"].numOr(0), (int)x["hi"].numOr(127), (int)x["root"].numOr(60), x["loopS"].numOr(0), x["loopE"].numOr(0), x["sr"].numOr(48000), x["buf"].strOr("")};
            M.rg.push_back(r); if (M.rg.size() >= 64) break; } }
    clipsOn = false; for (auto& sc : clipSc) { sc = ClipScene{}; sc.c.fill(-1); }
    if (S["clips"].type == json::Value::Object) { const json::Value& C = S["clips"]; clipsOn = C["on"].numOr(0) != 0;
        if (C["sc"].type == json::Value::Array) for (int r = 0; r < 8 && r < (int)C["sc"].arr.size(); ++r) { const json::Value& R = C["sc"].arr[r]; ClipScene& o = clipSc[r];
            o.stx = R["stx"].numOr(0) != 0; o.lp = R["lp"].numOr(0) != 0; for (int i = 0; i < kTracks; ++i) { const int v = (int)R["c"][(size_t)i].numOr(-1); o.c[i] = (int8_t)(v >= 0 && v < kPatterns ? v : -1); } } }
    arr.clear(); arrOn = false; arrLoop = true; arrStart = (int)S["_arrStart"].numOr(0);
    if (S["arr"].type == json::Value::Object && S["arr"]["secs"].type == json::Value::Array) { const json::Value& A = S["arr"]; arrOn = A["on"].numOr(0) != 0 || (A["on"].type == json::Value::Bool && A["on"].b);
        arrLoop = A["loop"].type == json::Value::Bool ? A["loop"].b : A["loop"].numOr(1) != 0;
        for (const auto& x : A["secs"].arr) { ArrSec q; q.p = std::max(0, std::min(kPatterns - 1, (int)x["p"].numOr(0))); q.bars = std::max(1, std::min(32, (int)x["bars"].numOr(4)));
            auto flag = [&](const char* k) { const json::Value& v = x[k]; return v.type == json::Value::Bool ? v.b : v.numOr(1) != 0; }; q.stx = flag("stx"); q.lp = flag("lp");
            if (x["m"].type == json::Value::Array) for (const auto& id : x["m"].arr) for (int i = 0; i < kTracks; ++i) if (id.type == json::Value::String && id.str == kTrackIds[i]) q.m[i] = true;
            arr.push_back(q); } }
    for (auto& v : motP) v.clear(); motX.clear();
    if (S["mot"].type == json::Value::Object) for (const auto& g : S["mot"].obj) {
        std::vector<MotLane>* dst = nullptr; int n = 64;
        if (g.first == "x") { dst = &motX; n = 256; } else if (g.first.size() >= 2 && g.first[0] == 'p') { const int pi = std::atoi(g.first.c_str() + 1); if (pi >= 0 && pi < kPatterns) dst = &motP[pi]; }
        if (!dst || g.second.type != json::Value::Object) continue;
        for (const auto& L : g.second.obj) { if (L.second.type != json::Value::Array || L.first.size() >= 47) continue; MotLane m; std::snprintf(m.key, sizeof m.key, "%s", L.first.c_str()); m.n = n;
            bool any = false; for (int i = 0; i < 256; ++i) { const json::Value& x = i < (int)L.second.arr.size() ? L.second.arr[i] : json::Value(); m.v[i] = x.type == json::Value::Number ? (float)x.num : NAN; if (x.type == json::Value::Number) any = true; }
            if (any) dst->push_back(m); }
    }
    smpMeta.clear();
    if (S["_smpMeta"].type == json::Value::Object) for (const auto& kv : S["_smpMeta"].obj) { SampleMeta m; m.norm = (float)kv.second["norm"].numOr(1); m.bpm = (float)kv.second["bpm"].numOr(120); m.bars = (int)kv.second["bars"].numOr(1); smpMeta[kv.first] = m; }
    world = (int)S["world"].numOr(0);
    glitchAmt = (float)S["glitch"]["amt"].numOr(0); glitchMask = (int)S["glitch"]["mask"].numOr(0x7F) & 0x7F;
    for (auto& r : racks) r.clear();
    auto rackOf = [](const json::Value& a, std::vector<FxEntry>& out) { if (a.type != json::Value::Array) return;
        for (const auto& e : a.arr) { if (out.size() >= 8) break; FxEntry f; if (!fxEntryOf(e, f)) continue; out.push_back(std::move(f)); } };   // (v534) fxjson.hpp: a split's lanes too
    rackOf(S["master"]["rack"], racks[0]); for (int i = 0; i < kTracks; ++i) rackOf(S["tfx"][kTrackIds[i]]["rack"], racks[1 + i]);
    rackOf(S["tfx"]["@lp"]["rack"], racks[kLoopRack]);   // (v426) the loops' rack (web 213 'b:lp')
    for (int k = 0; k < 4; ++k) rackOf(S["tfx"]["@lp" + std::to_string(k + 1)]["rack"], racks[kLoopSlotRack + k]);   // (v435) each loop slot's own rack (web 213 'l:k')
    rackOf(S["tfx"]["@ch"]["rack"], racks[kChopRack]);   // (v482) the chop module's rack (web 213 'b:ch')
    // (v535) links (web 256zzh): the rows resolved to a source track, a rack (and an effect in it) or a channel
    auto rackOfTg = [](const std::string& tg, int& trk) { trk = -1;
        if (tg == "m") return 0; if (tg == "b:lp") return kLoopRack; if (tg == "b:or") return kOrbRack; if (tg == "b:ch") return kChopRack;
        if (tg.size() == 3 && tg[0] == 'l' && tg[1] == ':' && tg[2] >= '0' && tg[2] <= '3') return kLoopSlotRack + (tg[2] - '0');
        if (tg.size() == 3 && tg[0] == 'o' && tg[1] == ':' && tg[2] >= '0' && tg[2] <= '7') return kOrbSlotRack + (tg[2] - '0');
        if (tg.size() > 2 && tg[0] == 'c' && tg[1] == ':') for (int i = 0; i < kTracks; ++i) if (tg.compare(2, std::string::npos, kTrackIds[i]) == 0) { trk = i; return 1 + i; }
        return -1; };
    // (v538) drum maps (web 256zzj)
    for (auto& d : dmap) d = DrumMap{};
    if (S["dmap"].type == json::Value::Object) for (int i = 0; i < kTracks; ++i) { const auto& M = S["dmap"][kTrackIds[i]]; if (M.type != json::Value::Object || M["p"].type != json::Value::Array) continue; DrumMap& d = dmap[i];
        for (const auto& q : M["p"].arr) { if (d.n >= 16) break; if (q.type != json::Value::Array || q.arr.size() < 2) continue; d.x[d.n] = (float)q.arr[0].numOr(0); d.y[d.n] = (float)q.arr[1].numOr(0); ++d.n; }
        d.mode = (int)M["m"].numOr(0); d.o = (float)M["o"].numOr(0); d.s = (float)M["s"].numOr(.3); d.d = (float)M["d"].numOr(0); d.t = (float)M["t"].numOr(0); d.kid = moFnv(kTrackIds[i]); }
    // (v536) macros and XY morph per rack (web 256zzi)
    for (auto& m : mac) m.fill(0); for (auto& X : xy) { X.x = X.y = 0; X.ks.clear(); }
    if (S["mac"].type == json::Value::Object) for (const auto& kv : S["mac"].obj) { int t2; const int r = rackOfTg(kv.first, t2); if (r < 0 || kv.second.type != json::Value::Array) continue;
        for (int i = 0; i < 4 && i < (int)kv.second.arr.size(); ++i) mac[r][i] = (float)std::max(0.0, std::min(1.0, kv.second.arr[i].numOr(0))); }
    if (S["xy"].type == json::Value::Object) for (const auto& kv : S["xy"].obj) { int t2; const int r = rackOfTg(kv.first, t2); const auto& X = kv.second; if (r < 0 || X.type != json::Value::Object) continue;
        XyRack& D = xy[r]; D.x = (float)std::max(-1.0, std::min(1.0, X["x"].numOr(0))); D.y = (float)std::max(-1.0, std::min(1.0, X["y"].numOr(0)));
        if (X["rg"].type != json::Value::Object || X["c"].type != json::Value::Array) continue;
        for (const auto& g : X["rg"].obj) { const auto dot = g.first.find('.'); if (dot == std::string::npos || g.second.type != json::Value::Array || g.second.arr.size() < 4) continue;
            const std::string id = g.first.substr(0, dot), kn = g.first.substr(dot + 1); XyRack::K k; const auto& R = racks[r];
            for (int q = 0; q < (int)R.size() && q < 8; ++q) if (R[q].id == id) k.fx = q; if (k.fx < 0) continue; k.key = fxKeyOf(kn); if (k.key < 0 || !fxHasKey(R[k.fx].type, k.key)) continue;
            k.lo = (float)g.second.arr[0].numOr(0); k.hi = (float)g.second.arr[1].numOr(1); k.lg = g.second.arr[2].numOr(0) != 0; k.isInt = g.second.arr[3].numOr(0) != 0; if (k.hi == k.lo || (k.lg && k.lo <= 0)) continue;
            bool any = false; for (int c = 0; c < 4 && c < (int)X["c"].arr.size(); ++c) { const auto& C = X["c"].arr[c]; if (C.type != json::Value::Object) continue; const auto& u = C[g.first]; if (u.type == json::Value::Number) { k.u[c] = (float)u.num; k.has[c] = true; any = true; } }
            if (any) D.ks.push_back(k); } }
    links.clear();
    if (S["links"].type == json::Value::Array) for (const auto& L : S["links"].arr) { if (links.size() >= 32) break; if (L.type != json::Value::Object) continue; LinkRow r;
        const std::string src = L["src"].strOr(""), tg = L["tg"].strOr(""), k = L["k"].strOr(""), how = L["how"].strOr("hit"); for (int i = 0; i < kTracks; ++i) if (src == kTrackIds[i]) r.src = i;
        r.how = how == "level" ? 1 : how == "lfo" ? 2 : how == "mac" ? 3 : how == "seq" ? 4 : 0; r.mul = L["op"].strOr("") == "mul";
        if (r.how == 2) { r.bt = (float)std::max(.0625, L["bt"].numOr(4)); r.ph = (float)L["ph"].numOr(0); r.sh = (int)L["sh"].numOr(0); uint32_t h = 2166136261u; for (char ch : L["id"].strOr("")) { h ^= (uint8_t)ch; h *= 16777619u; } r.seed = h | 1; }
        else if (r.how == 3) { int t2; r.macR = rackOfTg(L["mt"].strOr(""), t2); r.macI = (int)L["mi"].numOr(0); if (r.macR < 0 || r.macI < 0 || r.macI > 3) continue; }
        else if (r.how == 4) { r.rt = (float)std::max(.25, L["rt"].numOr(4)); r.gl = (float)std::max(0.0, std::min(1.0, L["gl"].numOr(0))); if (L["st"].type == json::Value::Array) for (int q = 0; q < 16 && q < (int)L["st"].arr.size(); ++q) r.st[q] = (float)L["st"].arr[q].numOr(0); }
        else if (r.src < 0) continue; r.amt = (float)L["amt"].numOr(0); r.a = (float)std::max(.0005, L["a"].numOr(.005)); r.r = (float)std::max(.005, L["r"].numOr(.2));
        r.rack = rackOfTg(tg, r.trk);
        if (r.rack < 0) continue; r.fxId = L["fx"].strOr("");
        if (r.fxId.empty()) { if (r.trk < 0) continue; r.kind = k == "pan" ? 2 : 1; }
        else { r.kind = 0; const auto& R = racks[r.rack]; for (int s = 0; s < (int)R.size() && s < 8; ++s) if (R[s].id == r.fxId) r.fx = s; if (r.fx < 0) continue; r.key = fxKeyOf(k); if (r.key < 0 || !fxHasKey(R[r.fx].type, r.key)) continue;
            r.lo = (float)L["lo"].numOr(0); r.hi = (float)L["hi"].numOr(1); r.lg = L["lg"].numOr(0) != 0; r.isInt = L["int"].numOr(0) != 0; if (r.hi == r.lo || (r.lg && r.lo <= 0)) continue; }
        links.push_back(r); }
    rackOf(S["tfx"]["@or"]["rack"], racks[kOrbRack]);   // (v468) Orbit's bus rack (web 213 'b:or')
    for (int c = 0; c < 8; ++c) rackOf(S["tfx"]["@or" + std::to_string(c + 1)]["rack"], racks[kOrbSlotRack + c]);   // (v468) each Orbit sound's own rack (web 213 'o:c')
    gxEx.fill(false); gxExStx = gxExLp = false;
    if (S["gxEx"].type == json::Value::Object) for (const auto& kv : S["gxEx"].obj) { if (!(kv.second.type == json::Value::Number ? kv.second.num != 0 : kv.second.type == json::Value::Bool ? kv.second.b : false)) continue;
        if (kv.first == "@stx") gxExStx = true; else if (kv.first == "@lp") gxExLp = true; else for (int i = 0; i < kTracks; ++i) if (kv.first == kTrackIds[i]) gxEx[i] = true; }
    glitchPar.fill(-1); if (S["glitch"]["par"].type == json::Value::Object) for (const auto& kv : S["glitch"]["par"].obj) { const int fx = std::atoi(kv.first.c_str()); if (fx >= 1 && fx <= 7 && kv.second.type == json::Value::Number) glitchPar[fx] = (int)kv.second.num; }
    else if (S["glitch"]["par"].type == json::Value::Array) { const auto& a = S["glitch"]["par"].arr; for (int fx = 1; fx <= 7 && fx < (int)a.size(); ++fx) if (a[fx].type == json::Value::Number) glitchPar[fx] = (int)a[fx].num; }
    for (auto& g : gfx) g.clear();
    if (S["gfx"].type == json::Value::Object) for (const auto& kv : S["gfx"].obj) { const int pi = std::atoi(kv.first.c_str()); if (pi < 0 || pi >= kPatterns || kv.second.type != json::Value::Array) continue;
        for (const auto& b : kv.second.arr) { GfxBlock g; g.s = (int)b["s"].numOr(0); g.fx = (int)b["fx"].numOr(0); g.len = (float)b["len"].numOr(1); g.sl = (float)b["sl"].numOr(.5); g.v = b["v"].type == json::Value::Number ? (int)b["v"].num : -1;
            if (g.fx >= 1 && g.fx <= 7) gfx[pi].push_back(g); } }
    chordKeys = (int)S["chord"]["keys"].numOr(1); chordPad = (int)S["chord"]["pad"].numOr(1);
    for (int i = 0; i < kTracks; ++i) kit[i] = isDrumT(i) ? S["dk"][kTrackIds[i]].strOr(S["dk"].has(kTrackIds[i]) ? "" : drumDefaultKit(i)) : std::string();
    for (int i = 0; i < kTracks; ++i) stxSolo[i] = S["_stxSolo"][i].numOr(0) != 0;   // (v377) web 104
    for (int i = 0; i < kTracks; ++i) { ck[i] = 0; const json::Value& c = S["ck"][kTrackIds[i]]; if (!isDrumT(i)) continue;   // (v416) web 220 ckG: 'on' = group 1, '1'…'4'
        const std::string g = c.type == json::Value::String ? c.strOr("") : c.type == json::Value::Number ? std::to_string((int)c.numOr(0)) : std::string();
        if (g == "on") ck[i] = 1; else if (!g.empty()) { const int n = std::atoi(g.c_str()); ck[i] = (int8_t)(n >= 1 && n <= 4 ? n : 0); } }
    for (int i = 0; i < kTracks; ++i) { cenv[i] = ChopEnv{}; if (!isDrumT(i)) continue;   // (v417) web 147 chopEnvOf: one shot, or adsr with these clamps
        const json::Value& h = S["chopHold"][kTrackIds[i]]; cenv[i].on = h.type == json::Value::Number ? h.numOr(0) != 0 : h.type == json::Value::Bool ? h.b : (h.type == json::Value::String && !h.strOr("").empty());
        const json::Value& e = S["chopEnv"][kTrackIds[i]]; auto cl = [](double v, double lo, double hi) { return (float)std::max(lo, std::min(hi, v)); };
        if (e.type == json::Value::Object) { cenv[i].a = cl(e["a"].numOr(0), 0, 4); cenv[i].d = cl(e["d"].numOr(0), 0, 4); cenv[i].s = cl(e["s"].numOr(1), 0, 1); cenv[i].r = cl(e["r"].numOr(.012), .003, 6); } }
    for (int i = 0; i < kTracks; ++i) { if (!isDrumT(i)) continue;   // sample editor + chop (web: S.se, S.chop)
        const json::Value& e = S["se"][kTrackIds[i]]; SampleEdit& o = se[i]; o = SampleEdit{};
        if (e.type == json::Value::Object) { o.st = (float)e["st"].numOr(0); o.en = (float)e["en"].numOr(1); o.fi = (float)e["fi"].numOr(0); o.fo = (float)e["fo"].numOr(0);
            o.g = (float)e["g"].numOr(0); o.rev = e["rev"].numOr(0) != 0; o.sid = e["sid"].strOr(""); if (o.sid.empty()) o.sid = drumSid(*this, i); }   // older edits had no sid
        const json::Value& c = S["chop"][kTrackIds[i]]; ChopMap& m = chop[i]; m = ChopMap{};
        if (c.type == json::Value::Object) { m.sid = c["sid"].strOr(""); for (size_t k = 0; k < c["cuts"].arr.size() && k < 16; ++k) m.cuts.push_back((float)c["cuts"][k].numOr(0)); }
    }
    for (int k = 0; k < kMel; ++k) {   // BLONDA motor (app field; the web version keeps it untouched)
        const json::Value& M = S["motor"][kMelIds[k]]; MotorState& o = motor[k];
        bris::Bris tmp; tmp.prepare(48000); o.preset = (int)M["preset"].numOr(1); tmp.loadPreset(o.preset);
        for (int p = 0; p < bris::kNumParams; ++p) { const json::Value& v = M["p"][bris::kParams[p].id]; if (v.type == json::Value::Number) tmp.setParam(p, v.num); o.vals[p] = tmp.getParam(p); }
        o.set = true;
    }
    for (int k = 0; k < 4; ++k) { const json::Value& L = S["loops"][k]; LoopSlot& o = loops[k];
        o.sid = L["sid"].strOr(""); o.on = L["on"].numOr(1) != 0; o.vol = (float)L["vol"].numOr(.8); o.bars = (int)L["bars"].numOr(0); o.pan = clampf((float)L["pan"].numOr(0), -1, 1); o.mute = L["mute"].numOr(0) != 0;
        o.rate = (float)L["_rate"].numOr(0); o.sb = L["_sb"].strOr(""); o.sbk = L["_sbk"].strOr(""); }   // (v380) the loop's pitch (transpose, locked to the tempo or not) as the page plays it
    {   // DUNK (web piece 233b): S.dunk = {p: [8 patches in Microtonic units], fat, trim, fill: {rate, pats: {pattern: [8 rows of 16]}}}
        const json::Value& D = S["dunk"]; dunk = dunk::Kit{}; dunkFillRate = 0; std::memset(dunkFill, 0, sizeof dunkFill);
        if (D.type == json::Value::Object) {
            dunk.fat = (float)D["fat"].numOr(.3); dunk.trim = (float)D["trim"].numOr(0);
            for (int c = 0; c < 8; ++c) { const json::Value& o = D["p"][c]; dunk::Patch& q = dunk.p[c]; auto n = [&](const char* k, float d) { return (float)o[k].numOr(d); };
                q.wave = (int)n("wave", 0); q.freq = n("freq", 60); q.atk = n("atk", 0); q.dcy = n("dcy", 300); q.mod = (int)n("mod", 0); q.rate = n("rate", 50); q.amt = n("amt", 0);
                q.nf = (int)n("nf", 0); q.nfreq = n("nfreq", 2000); q.q = n("q", .7071f); q.st = (int)n("st", 0); q.ne = (int)n("ne", 0); q.natk = n("natk", 0); q.ndcy = n("ndcy", 50);
                q.mix = n("mix", 50); q.dist = n("dist", 0); q.eqf = n("eqf", 1000); q.eqg = n("eqg", 0); q.lvl = n("lvl", 0); q.pan = n("pan", 0);
                q.ov = n("ov", 0); q.nv = n("nv", 0); q.mv = n("mv", 0); q.ck = (int)n("ck", 0); q.sub = n("sub", 0); q.crush = n("crush", 0); }
            const json::Value& F = D["fill"];
            if (F.type == json::Value::Object) { dunkFillRate = (float)F["rate"].numOr(0);
                for (int pi = 0; pi < kPatterns; ++pi) { const json::Value& rows = F["pats"][std::to_string(pi)]; if (rows.type != json::Value::Array) continue;
                    for (int c = 0; c < 8; ++c) for (int q = 0; q < kSteps; ++q) dunkFill[pi][c][q] = rows[c][q].numOr(0) != 0; } }
        }
    }
    {   // (v482) the chop module (web 256zq): S.chp = {sid, cuts, len, st: [{p, v, r, t}], lv, pan, mu, tune, gate, tone, mono}
        const json::Value& K = S["chp"]; chp = ChopMod{};
        if (K.type == json::Value::Object) {
            chp.sid = K["sid"].strOr("");
            if (K["cuts"].type == json::Value::Array) for (const auto& c : K["cuts"].arr) { if (chp.cuts.size() >= 32) break; chp.cuts.push_back((float)std::max(0.0, std::min(1.0, c.numOr(0)))); }
            chp.len = std::max(1, std::min(64, (int)K["len"].numOr(16)));
            for (int q = 0; q < 64; ++q) { const json::Value& E = K["st"][q]; ChopStep& s = chp.st[q]; if (E.type != json::Value::Object) continue;
                const int p = (int)E["p"].numOr(-1); s.p = (int8_t)(p < 0 || p >= (int)chp.cuts.size() ? -1 : p); s.v = (uint8_t)(E["v"].numOr(1) >= 2 ? 2 : 1); s.r = E["r"].numOr(0) != 0;
                s.t = (float)std::max(-24.0, std::min(24.0, E["t"].numOr(0))); if (s.p >= 0 && q < chp.len) chp.any = true; }
            chp.lv = (float)std::max(0.0, std::min(2.0, K["lv"].numOr(1))); chp.pan = clampf((float)K["pan"].numOr(0), -1, 1); chp.tune = (float)std::max(-24.0, std::min(24.0, K["tune"].numOr(0)));
            chp.gate = (float)std::max(0.0, std::min(1.0, K["gate"].numOr(1))); chp.tone = (float)std::max(0.0, std::min(1.0, K["tone"].numOr(.5))); chp.mono = K["mono"].numOr(1) != 0;
            chp.on = S["_chpOn"].type == json::Value::Number ? S["_chpOn"].numOr(1) != 0 : K["mu"].numOr(0) == 0;
            if (chp.sid.empty() || chp.cuts.empty()) chp.any = false;
        }
    }
    {   // Orbit (web 233b): S.orb = {r: [8 × {s: 16 steps, l}], lc, lv, mu}; the page works out mute + solo into _orbMute
        {   // (v528) motion (web 256zzf S.mo): per track id, and "o0".."o7" for Orbit's sounds
            auto rd = [&](const json::Value& j, const char* key) { Motion m; if (j.type != json::Value::Object) return m;
                auto f = [&](const char* k) { return std::max(0.f, std::min(1.f, (float)j[k].numOr(0))); };
                m.a = f("a"); m.p = f("p"); m.s = f("s"); m.d = f("d"); m.t = f("t"); m.l = f("l"); m.j = f("j");
                m.dir = std::max(0, std::min(2, (int)j["dir"].numOr(0))); m.lk = j["lk"].numOr(0) > .5 ? 1 : 0;
                m.sd = (uint32_t)(int64_t)j["sd"].numOr(1); m.kid = moFnv(key); return m; };
            const json::Value& MO = S["mo"];
            for (int i = 0; i < kTracks; ++i) moT[i] = rd(MO[kTrackIds[i]], kTrackIds[i]);
            for (int c = 0; c < 8; ++c) { char k[4] = {'o', (char)('0' + c), 0, 0}; moO[c] = rd(MO[k], k); }
        }
        const json::Value& O = S["orb"]; orb = Orbit{};
        if (O.type == json::Value::Object) {
            for (int c = 0; c < 8; ++c) { const json::Value& R = O["r"][c]; orb.l[c] = std::max(1, std::min(16, (int)R["l"].numOr(16)));
                for (int q = 0; q < 16; ++q) { const int v = (int)R["s"][q].numOr(0); orb.s[c][q] = (uint8_t)std::max(0, std::min(2, v)); if (v && q < orb.l[c]) orb.any = true; } }
            orb.lc = (float)std::max(20.0, std::min(2000.0, O["lc"].numOr(20))); orb.lv = (float)std::max(0.0, std::min(1.5, O["lv"].numOr(1)));
            orb.mute = S["_orbMute"].type == json::Value::Number ? S["_orbMute"].numOr(0) != 0 : O["mu"].numOr(0) != 0;
            orb.fe = std::max(0, std::min(16, (int)O["fe"].numOr(0))); orb.fh = O["fh"].numOr(0) != 0;
            for (int c = 0; c < 8; ++c) { const json::Value& C = O["ch"][c]; orb.chV[c] = (float)std::max(0.0, std::min(2.0, C["v"].numOr(1))); orb.chP[c] = clampf((float)C["p"].numOr(0), -1, 1);
                orb.chOn[c] = S["_orbOn"][c].type == json::Value::Number ? S["_orbOn"][c].numOr(1) != 0 : C["m"].numOr(0) == 0; }   // (v468) the page works out mute + solo (60–67) into _orbOn
        }
    }
    trkND = std::max(6, std::min(16, (int)S["trk"]["nd"].numOr(10))); trkNS = std::max(4, std::min(8, (int)S["trk"]["ns"].numOr(4)));
    song = S["song"].numOr(0) != 0; for (int k = 0; k < 8; ++k) chain[k] = (int)S["chain"][k].numOr(-1);
    glideT = (float)S["glideT"].numOr(.07);
    for (int pi = 0; pi < kPatterns; ++pi) {
        for (int ti = 0; ti < kTracks; ++ti) for (int s = 0; s < kSteps; ++s) {
            const json::Value& c = S["pats"][pi][ti][s]; Cell& x = cells[pi][ti][s];
            x.v = (int)c["v"].numOr(0); x.n = (int)c["n"].numOr(0); x.r = (int)c["r"].numOr(1); x.p = (float)c["p"].numOr(1); x.vel = (float)c["vel"].numOr(-1); x.o = std::max(-.5f, std::min(.5f, (float)c["o"].numOr(0))); x.c = (int)c["c"].numOr(-1); x.pt = std::max(-24.f, std::min(24.f, (float)c["pt"].numOr(0)));
        }
        for (int k = 0; k < kMel; ++k) {
            const json::Value& R = S["roll"][pi][kMelIds[k]]; roll[pi][k].clear(); std::map<std::string, int> ids;
            for (size_t i = 0; i < R.arr.size(); ++i) { const std::string id = R[i]["id"].strOr(""); if (!id.empty()) ids[id] = (int)i; }
            for (size_t i = 0; i < R.arr.size(); ++i) {
                const json::Value& n = R[i]; RollNote r; r.s = (float)n["s"].numOr(0); r.l = (float)n["l"].numOr(1); r.n = (int)n["n"].numOr(60); r.v = (float)n["v"].numOr(.72);
                const std::string id = n["id"].strOr(""), g = n["g"].strOr(""); r.id = id.empty() ? -1 : ids[id]; r.g = (!g.empty() && ids.count(g)) ? ids[g] : -1;
                roll[pi][k].push_back(r);
            }
        }
    }
    return true;
}

std::string Project::toJSON(const std::string& base) const {
    json::Value S; if (!json::parse(base, S) || S.type != json::Value::Object) S = json::Value::object();
    using V = json::Value;
    S.at("bpm") = V::number(std::round(bpm * 100) / 100); S.at("pat") = V::number(pat); S.at("solo") = V::number(solo);
    { V& X = S.at("fx");
      X.at("echo").at("on") = V::number(fx.echoOn ? 1 : 0); X.at("echo").at("fb") = V::number(fx.echoFb); X.at("echo").at("time") = V::number(fx.echoTime);
      X.at("space").at("on") = V::number(fx.spaceOn ? 1 : 0); X.at("space").at("size") = V::number(fx.spaceSize);
      X.at("tape").at("on") = V::number(fx.tapeOn ? 1 : 0); X.at("tape").at("color") = V::number(fx.tapeColor);
      X.at("crush").at("on") = V::number(fx.crushOn ? 1 : 0); X.at("crush").at("bits") = V::number(fx.crushBits); X.at("crush").at("mix") = V::number(fx.crushMix); }
    for (int k = 0; k < kMel; ++k) { V& M = S.at("motor").at(kMelIds[k]); M.at("preset") = V::number(motor[k].preset);
        for (int p = 0; p < bris::kNumParams; ++p) M.at("p").at(bris::kParams[p].id) = V::number(motor[k].vals[p]); }
    for (int i = 0; i < kTracks; ++i) { if (!isDrumT(i)) continue; if (!kit[i].empty()) S.at("dk").at(kTrackIds[i]) = V::string_(kit[i]); else if (S.has("dk")) S.at("dk").erase(kTrackIds[i]); }
    for (int i = 0; i < kTracks; ++i) { if (!isDrumT(i)) continue;
        const SampleEdit& e = se[i];
        if (!e.sid.empty() && (e.st != 0 || e.en != 1 || e.fi != 0 || e.fo != 0 || e.g != 0 || e.rev)) { V& o = S.at("se").at(kTrackIds[i]); o = V::object();
            o.at("st") = V::number(e.st); o.at("en") = V::number(e.en); o.at("fi") = V::number(e.fi); o.at("fo") = V::number(e.fo); o.at("rev") = V::number(e.rev); o.at("g") = V::number(e.g); o.at("sid") = V::string_(e.sid); }
        else if (S.has("se")) S.at("se").erase(kTrackIds[i]);
        const ChopMap& m = chop[i];
        if (!m.sid.empty() && !m.cuts.empty()) { V& o = S.at("chop").at(kTrackIds[i]); o = V::object(); o.at("sid") = V::string_(m.sid); V a = V::array(); for (float f : m.cuts) a.arr.push_back(V::number(f)); o.at("cuts") = a; }
        else if (S.has("chop")) S.at("chop").erase(kTrackIds[i]);
    }
    for (int k = 0; k < 4; ++k) { V& L = S.at("loops").at((size_t)k); const LoopSlot& o = loops[k];
        L.at("sid") = o.sid.empty() ? V() : V::string_(o.sid); L.at("on") = V::number(o.on ? 1 : 0); L.at("vol") = V::number(o.vol); L.at("bars") = V::number(o.bars); }
    S.at("glideT") = V::number(glideT); S.at("chord").at("keys") = V::number(chordKeys); S.at("chord").at("pad") = V::number(chordPad);
    S.at("world") = V::number(world);
    S.at("glitch").at("amt") = V::number(glitchAmt); S.at("glitch").at("mask") = V::number(glitchMask);
    S.at("song") = V::number(song ? 1 : 0); for (int k = 0; k < 8; ++k) S.at("chain").at((size_t)k) = V::number(chain[k]);
    for (int i = 0; i < kTracks; ++i) {
        S.at("mute").at((size_t)i) = V::number(mute[i]);
        if (len[i] >= 1 && len[i] < 16) S.at("len").at(kTrackIds[i]) = V::number(len[i]); else if (S.has("len")) S.at("len").erase(kTrackIds[i]);
        V& p = S.at("params").at(kTrackIds[i]); const TrackParams& t = params[i];
        p.at("level") = V::number(t.level); p.at("tune") = V::number(t.tune); p.at("decay") = V::number(t.decay); p.at("tone") = V::number(t.tone);
        p.at("pan") = V::number(t.pan); p.at("echo") = V::number(t.echo); p.at("space") = V::number(t.space);
        V& f = S.at("tfx").at(kTrackIds[i]); const TrackFX& x = tfx[i];
        f.at("drive") = V::number(x.drive); f.at("filt") = V::number(x.filt); f.at("reso") = V::number(x.reso);
        f.at("crush") = V::number(x.crush); f.at("comp") = V::number(x.comp); f.at("pump") = V::number(x.pump);
    }
    V& m = S.at("master");
    m.at("filter") = V::number(master.filter); m.at("echo") = V::number(master.echo); m.at("space") = V::number(master.space); m.at("drive") = V::number(master.drive);
    m.at("pump") = V::number(master.pump); m.at("swing") = V::number(master.swing); m.at("vol") = V::number(master.vol);
    m.at("eqL") = V::number(master.eqL); m.at("eqM") = V::number(master.eqM); m.at("eqH") = V::number(master.eqH);
    m.at("glue") = V::number(master.glue); m.at("width") = V::number(master.width); m.at("loud") = V::number(master.loud);
    for (int b = 0; b < kBuses; ++b) { V& B = S.at("bus").at(kBusIds[b]); const BusParams& o = bus[b]; B = V::object();
        B.at("lv") = V::number(o.lv); B.at("filter") = V::number(o.filter); B.at("drive") = V::number(o.drive); B.at("glue") = V::number(o.glue); B.at("mute") = V::number(o.mute); B.at("solo") = V::number(o.solo);
        if (b >= 1) { V& Pm = B.at("pump"); Pm = V::object(); Pm.at("src") = V::string_(o.pump.src ? "beat" : "kick"); Pm.at("rate") = V::number(o.pump.rate);
            Pm.at("shape") = o.pump.shape < 0 ? V() : V::number(o.pump.shape); Pm.at("rel") = o.pump.rel < 0 ? V() : V::number(o.pump.rel); if (b >= 2) Pm.at("amt") = V::number(o.pump.amt); } }
    { V a = V::array(); for (int i = 0; i < kTracks; ++i) a.arr.push_back(V::number(solos[i]));
      for (int i : soloX) { while ((int)a.arr.size() <= i) a.arr.push_back(V::number(0)); a.arr[i] = V::number(1); } S.at("solos") = a; }
    for (int k = 0; k < kMel; ++k) S.at("inst").at(kMelIds[k]) = V::string_(inst[k]);
    static const char* kWaves[4] = {"sine", "square", "sawtooth", "triangle"};
    for (int k = 0; k < kMel; ++k) {
        V& y = S.at("synth").at(kMelIds[k]); const AnalogP& a = synth[k];
        y.at("wave") = V::string_(kWaves[std::max(0, std::min(3, a.wave))]);
        y.at("a") = V::number(a.a); y.at("d") = V::number(a.d); y.at("s") = V::number(a.s); y.at("r") = V::number(a.r);
        y.at("cut") = V::number(a.cut); y.at("res") = V::number(a.res); y.at("env") = V::number(a.env);
    }
#define WF(o, js, f) js.at(#f) = V::number(o.f);
    auto writeEng = [](const EngineParams& eng, const BrisParams& bris, V& E) {
    { auto& o = eng.acid; V& j = E.at("acid"); WF(o, j, cut) WF(o, j, res) WF(o, j, env) WF(o, j, dec) WF(o, j, acc) WF(o, j, drive) WF(o, j, dtone) WF(o, j, st) WF(o, j, slide) WF(o, j, aA) WF(o, j, aD) WF(o, j, aS) WF(o, j, aR) j.at("wave") = V::string_(o.wave == 1 ? "square" : "sawtooth"); }
    { auto& o = eng.sub; V& j = E.at("sub"); WF(o, j, decay) WF(o, j, punch) WF(o, j, drive) WF(o, j, tone) WF(o, j, glide) WF(o, j, click) WF(o, j, att) WF(o, j, sus) WF(o, j, rel) }
    { auto& o = eng.fm; V& j = E.at("fm"); WF(o, j, ratio) WF(o, j, index) WF(o, j, decay) WF(o, j, bell) WF(o, j, rel) WF(o, j, bright) WF(o, j, att) WF(o, j, sus) }
    { auto& o = eng.pluck; V& j = E.at("pluck"); WF(o, j, damp) WF(o, j, bright) WF(o, j, body) WF(o, j, len) WF(o, j, width) WF(o, j, drive) WF(o, j, att) WF(o, j, rel) }
    { auto& o = eng.super_; V& j = E.at("super"); WF(o, j, detune) WF(o, j, attack) WF(o, j, release) WF(o, j, bright) WF(o, j, width) WF(o, j, air) WF(o, j, decay) WF(o, j, sustain) }
    { auto& o = eng.strak; V& j = E.at("strak"); WF(o, j, attack) WF(o, j, release) WF(o, j, bright) WF(o, j, ens) WF(o, j, vib) WF(o, j, oct) WF(o, j, body) WF(o, j, decay) WF(o, j, sustain) }
    { auto& o = eng.chip; V& j = E.at("chip"); WF(o, j, duty) WF(o, j, dec) WF(o, j, vib) WF(o, j, arp) WF(o, j, crush) WF(o, j, oct) WF(o, j, arpm) WF(o, j, att) WF(o, j, sus) WF(o, j, rel) }
    { auto& o = eng.sh101; V& j = E.at("sh101"); WF(o, j, lfoR) WF(o, j, lfoW) WF(o, j, vcoMod) WF(o, j, range) WF(o, j, pw) WF(o, j, pwmSrc) WF(o, j, pulse) WF(o, j, saw) WF(o, j, sub) WF(o, j, subMode)
      WF(o, j, noise) WF(o, j, cut) WF(o, j, res) WF(o, j, env) WF(o, j, vcfMod) WF(o, j, kybd) WF(o, j, vcaMode) WF(o, j, A) WF(o, j, D) WF(o, j, S) WF(o, j, R) WF(o, j, porta) WF(o, j, portaMode) WF(o, j, vol) }
    { auto& o = eng.mini; V& j = E.at("mini"); WF(o, j, o1r) WF(o, j, o1w) WF(o, j, o2r) WF(o, j, o2w) WF(o, j, o2f) WF(o, j, o3r) WF(o, j, o3w) WF(o, j, o3f) WF(o, j, o3lfo)
      WF(o, j, m1) WF(o, j, m1on) WF(o, j, m2) WF(o, j, m2on) WF(o, j, m3) WF(o, j, m3on) WF(o, j, mn) WF(o, j, mnon) WF(o, j, ncol) WF(o, j, cut) WF(o, j, emph) WF(o, j, contour)
      WF(o, j, fA) WF(o, j, fD) WF(o, j, fS) WF(o, j, aA) WF(o, j, aD) WF(o, j, aS) WF(o, j, decSw) WF(o, j, kt1) WF(o, j, kt2) WF(o, j, glide) WF(o, j, glideOn) WF(o, j, modmix) WF(o, j, oscMod) WF(o, j, filtMod) WF(o, j, modAmt) WF(o, j, vol) }
    { auto& o = bris; V& j = E.at("bris"); WF(o, j, wave) WF(o, j, pw) WF(o, j, det) WF(o, j, sub) WF(o, j, noise) WF(o, j, glide) WF(o, j, drift) WF(o, j, cut) WF(o, j, res) WF(o, j, fenv) WF(o, j, kt) WF(o, j, fvel)
      WF(o, j, fA) WF(o, j, fD) WF(o, j, fS) WF(o, j, fR) WF(o, j, aA) WF(o, j, aD) WF(o, j, aS) WF(o, j, aR) WF(o, j, lfoW) WF(o, j, lfoR) WF(o, j, lfoSync) WF(o, j, lfoDest) WF(o, j, lfoAmt)
      WF(o, j, cho) WF(o, j, choMix) WF(o, j, dly) WF(o, j, dlyT) WF(o, j, dlyFb) WF(o, j, vmode) WF(o, j, vol) }
    };
    writeEng(eng, bris, S.at("eng"));
    // (v526) every synth channel's own engine (web 256zze S.et[track][engine]): the one it plays now
    for (int k = 0; k < kMel; ++k) { V T = V::object(); writeEng(engT[k], brisT[k], T); const std::string& in = inst[k];
        if (T.has(in)) S.at("et").at(kMelIds[k]).at(in) = T.at(in); }
#undef WF
    for (int pi = 0; pi < kPatterns; ++pi) {
        for (int ti = 0; ti < kTracks; ++ti) for (int st = 0; st < kSteps; ++st) {
            V& c = S.at("pats").at((size_t)pi).at((size_t)ti).at((size_t)st); const Cell& x = cells[pi][ti][st];
            c.at("v") = V::number(x.v); c.at("n") = V::number(x.n);
            if (x.r > 1) c.at("r") = V::number(x.r); else c.erase("r");
            if (x.p < 1) c.at("p") = V::number(x.p); else c.erase("p");
            if (x.vel >= 0) c.at("vel") = V::number(x.vel); else c.erase("vel");
            if (x.o != 0) c.at("o") = V::number(x.o); else c.erase("o");
            if (x.c >= 0) c.at("c") = V::number(x.c); else c.erase("c");
            if (x.pt != 0) c.at("pt") = V::number(x.pt); else c.erase("pt");
        }
        for (int k = 0; k < kMel; ++k) {
            const auto& R = roll[pi][k]; V arr = V::array();
            std::vector<bool> target(R.size(), false); for (const auto& n : R) if (n.g >= 0 && n.g < (int)R.size()) target[n.g] = true;
            for (size_t i = 0; i < R.size(); ++i) {
                const RollNote& n = R[i]; V o = V::object();
                o.at("s") = V::number(n.s); o.at("l") = V::number(n.l); o.at("n") = V::number(n.n); o.at("v") = V::number(n.v);
                if (target[i] || (n.g >= 0 && n.g < (int)R.size())) o.at("id") = V::string_("r" + std::to_string(i));
                if (n.g >= 0 && n.g < (int)R.size()) o.at("g") = V::string_("r" + std::to_string(n.g));
                arr.arr.push_back(o);
            }
            S.at("roll").at((size_t)pi).at(kMelIds[k]) = arr;
        }
    }
    return json::dump(S);
}

// ---------------------------------------------------------------- engine setup
void Seq3::prepare(float sampleRate) {
    sr_ = sampleRate; frame_ = 0;
    glitch_.prepare(sr_);
    for (int i = 0; i < kTracks; ++i) if (isDrumT(i)) drums_[i].prepare(sr_, drumKindOf(i));
    dunk_.prepare(sr_);
    drums_[T_HAT].chokeTarget = &drums_[T_OHAT];
    for (auto& m : mot_) m.prepare(sr_);
    for (int k = 0; k < kMel; ++k) { mel_[k].prepare(sr_, k == 0); bris_[k].prepare(sr_); stx_[k].prepare(sr_, k); msx_[k].prepare(sr_, k); }
    stxBus_.prepare(sr_);
    stxFx_.prepare(sr_); stm_.prepare(sr_);
    const int maxB = 4096;
    for (int i = 0; i < kTracks; ++i) { chL_[i].assign(maxB, 0); chR_[i].assign(maxB, 0); strips_[i].comp.prepare(sr_); }
    audL_.assign(maxB, 0); audR_.assign(maxB, 0); dunkAud_.fill(0);
    chpL_.assign(maxB, 0); chpR_.assign(maxB, 0); chpV_.setTau(.015f, sr_); chpP_.setTau(.015f, sr_); chpG_.setTau(.015f, sr_); chpV_.snap(P_.chp.lv); chpP_.snap(P_.chp.pan); chpG_.snap(P_.chp.on ? 1.f : 0.f); chpPk_ = chpMs_ = 0;
    orbL_.assign(maxB, 0); orbR_.assign(maxB, 0); for (int c = 0; c < 8; ++c) { ocL_[c].assign(maxB, 0); ocR_[c].assign(maxB, 0); ocV_[c].setTau(.015f, sr_); ocP_[c].setTau(.015f, sr_); ocG_[c].setTau(.015f, sr_);
        ocV_[c].snap(P_.orb.chV[c]); ocP_[c].snap(P_.orb.chP[c]); ocG_[c].snap(P_.orb.chOn[c] ? 1.f : 0.f); ocPk_[c] = ocMs_[c] = 0; } std::memset(orbZ_, 0, sizeof orbZ_); orbF_ = 1; orbFc_ = -1;
    orbLv_ = P_.orb.lv; orbMu_ = P_.orb.mute ? 0.f : 1.f;
    for (auto* v : {&busL_, &busR_, &dInL_, &dInR_, &rInL_, &rInR_, &tmpL_, &tmpR_}) v->assign(maxB, 0);
    pdcL_.assign(kPdcN, 0.f); pdcR_.assign(kPdcN, 0.f); pdcKL_.assign(kPdcN, 0.f); pdcKR_.assign(kPdcN, 0.f); pdcW_ = 0; pdcD_ = 0;   // (v512) PLUG: the delay that keeps the mix with the modules
    for (auto& b : bus_) { b.L.assign(maxB, 0); b.R.assign(maxB, 0); b.comp.prepare(sr_); b.comp.attack = .01f; b.comp.release = .2f; b.comp.knee = 8; }
    for (auto& b : kb_) { b.L.assign(maxB, 0); b.R.assign(maxB, 0); b.comp.prepare(sr_); b.comp.attack = .01f; b.comp.release = .2f; b.comp.knee = 8; }
    keepL_.assign(maxB, 0); keepR_.assign(maxB, 0);
    for (int k = 0; k < 4; ++k) { lsL_[k].assign(maxB, 0); lsR_[k].assign(maxB, 0); lsPan_[k].setTau(.015f, sr_); lsGate_[k].setTau(.015f, sr_); lsPan_[k].snap(P_.loops[k].pan); lsGate_[k].snap(loopSlotOn(k) ? 1.f : 0.f); lsPk_[k] = lsMs_[k] = 0; }
    for (auto& g : gate_) g.assign(maxB, 1.f);
    dlL_.assign((size_t)(2.5 * sr_), 0); dlR_.assign((size_t)(2.5 * sr_), 0); dlW_ = 0;
    for (auto& b : rpBuf_) for (auto& c : b) c.assign((size_t)(4.1 * sr_), 0.f);
    perf_.setTau(.03f, sr_); perf_.snap(0); rpDry_.setTau(.0025f, sr_); rpDry_.snap(1); rpWet_.setTau(.0025f, sr_); rpWet_.snap(0); rpPh_ = 0; rpLoop_ = false;
    comp_.prepare(sr_); lim_.prepare(sr_);
    for (auto& c : mb_.cp) { c.prepare(sr_); c.knee = 6; } for (auto& bb : mb_.b) for (auto& v : bb) v.assign(maxB, 0);
    mb_.dry.snap(1); mb_.wet.snap(0);
    evq_.reserve(1024); glides_.resize(64);
    load(P_);
}

void buildReverb(Convolver& c, float size, float sr) {
    const int len = std::max(64, (int)(sr * size)); std::vector<float> a(len), b(len); Noise n; n.seed(0x5EACEu);
    for (int i = 0; i < len; ++i) { const float e = std::pow(1.f - (float)i / len, 2.8f); a[i] = n.next() * e; b[i] = n.next() * e; }
    c.setIR(a.data(), b.data(), len, sr, true);
}

void Seq3::setFx(int f, float v) {
    FxParams& X = P_.fx;
    switch (f) {
        case 0: X.echoOn = v != 0; break;
        case 1: X.echoFb = std::max(0.f, std::min(.85f, v)); break;
        case 2: X.echoTime = v; break;
        case 3: X.spaceOn = v != 0; break;
        case 4: X.spaceSize = std::max(.6f, std::min(6.f, v)); break;   // the new IR arrives through swapReverb
        case 5: X.tapeOn = v != 0; break;
        case 6: X.tapeColor = std::max(0.f, std::min(1.f, v)); break;
        case 7: X.crushOn = v != 0; break;
        case 8: X.crushBits = std::max(2.f, std::min(12.f, std::round(v))); break;
        case 9: X.crushMix = std::max(0.f, std::min(1.f, v)); break;
        default: return;
    }
    applyParams();
}

Convolver* Seq3::swapReverb(Convolver* c) {
    Convolver* old = rev_; rev_ = c ? c : &revA_;
    return old == &revA_ ? nullptr : old;
}

void Seq3::load(const Project& p) {
    for (int k = 0; k < kMel; ++k) releaseHeld(k, true);   // (v434) another project: a key still down would ring on forever (its note-off would go to the new project's engine)
    P_ = p; playing_ = false; evq_.clear(); for (auto& e : penv_) e.clear();
    chpV_.snap(P_.chp.lv); chpP_.snap(P_.chp.pan); chpG_.snap(P_.chp.on ? 1.f : 0.f);   // (v482) the chop module
    for (int c = 0; c < 8; ++c) { ocV_[c].snap(P_.orb.chV[c]); ocP_[c].snap(P_.orb.chP[c]); ocG_[c].snap(P_.orb.chOn[c] ? 1.f : 0.f); }   // (v468) Orbit's sound channels too
    orbLv_ = P_.orb.lv; orbMu_ = P_.orb.mute ? 0.f : 1.f; orbF_ = P_.orb.lc <= 20.5f ? 1 : P_.orb.lc; orbFc_ = -1;   // Orbit: a loaded project starts at its values (web: set when its bus is made)
    for (int i = 0; i < kTracks; ++i) reg_[i] = regionFor(P_, i);
    for (int k = 0; k < kMel; ++k) { mot_[k].reset(); motN_[k] = 0; for (int q = 0; q < bris::kNumParams; ++q) mot_[k].setParam(q, P_.motor[k].vals[q]); }
    // web: comp threshold -12 ratio 1.8 attack .025 release .25 knee 12; limiter -1.5 / 20 / .002 / .12 / 0
    comp_.threshold = -12; comp_.ratio = 1.8f; comp_.attack = .025f; comp_.release = .25f; comp_.knee = 12;
    lim_.threshold = -1.5f; lim_.ratio = 20; lim_.attack = .002f; lim_.release = .12f; lim_.knee = 0;
    // reverb IR (makeIR: noise * (1 - i/len)^2.8, independent per channel)
    if (rev_ != &revA_) { delete rev_; rev_ = &revA_; }
    buildReverb(revA_, P_.fx.spaceSize, sr_);
    designBQ(2, 1800, .6f, sr_, dToneC_); designBQ(1, 250, 1, sr_, rHpC_);
    applyParams();
    for (auto* s : {&dlTime_, &fb_, &dRet_, &rRet_, &pre_, &post_, &tapeF_, &crushWet_, &crushDry_, &lpF_, &hpF_, &out_}) s->snap(s->target);
    for (auto& s : strips_) for (auto* m : {&s.g, &s.pan, &s.se, &s.ss, &s.dpre, &s.dpost, &s.mk, &s.lpf, &s.hpf, &s.lpq, &s.hpq}) m->snap(m->target);
    for (auto& b : bus_) for (auto* m : {&b.lv, &b.gate, &b.dpre, &b.dpost, &b.lpf, &b.hpf, &b.mk}) m->snap(m->target);
    for (auto* m : {&eqLg_, &eqMg_, &eqHg_, &width_, &loud_}) m->snap(m->target);
    for (auto* m : {&eqLf_, &eqMf_, &eqMq_, &eqHf_}) m->snap(m->target);
    mb_.dry.snap(mb_.dry.target); mb_.wet.snap(mb_.wet.target); mb_.f1.snap(mb_.f1.target); mb_.f2.snap(mb_.f2.target); for (auto& g : mb_.mk) g.snap(g.target);
    for (auto& b : bell_) { b.f.snap(b.f.target); b.q.snap(b.q.target); b.g.snap(b.g.target); } for (auto& c : cut_) { c.f.snap(c.f.target); c.q.snap(c.q.target); }
}

void Seq3::adopt(Project& np) {
    for (int k = 0; k < kMel; ++k) if (P_.inst[k] != np.inst[k]) releaseHeld(k, true);   // (v434) a synth that changes engine lets go of its held notes first
    const int pat = P_.pat; std::swap(P_, np);
    if (playing_) { const int want = P_.pat; P_.pat = pat; if (!P_.song && want != pat && want >= 0 && want < kPatterns) queued_ = want; }   // a new pattern starts on the next bar
    for (int k = 0; k < kMel; ++k) for (int q = 0; q < bris::kNumParams; ++q) if (np.motor[k].vals[q] != P_.motor[k].vals[q]) mot_[k].setParam(q, P_.motor[k].vals[q]);
    // (v419) a loop's level moved while it plays (web 118: the playing loop glides to it), not only at its next start
    for (auto& L : lvox_) if (L.active && L.slot >= 0 && L.slot < 4 && !L.killing && P_.loops[L.slot].vol != np.loops[L.slot].vol) L.lt = P_.loops[L.slot].vol * loopRt_[L.slot].norm * .8f;
    applyParams();
}

// applyAll(): push parameters to the smoothers (time constants like the web's setTargetAtTime calls)
void Seq3::applyParams() {
    for (int k = 0; k < 4; ++k) { lsPan_[k].target = P_.loops[k].pan; lsGate_[k].target = loopSlotOn(k) ? 1.f : 0.f; }
    chpV_.target = P_.chp.lv; chpP_.target = P_.chp.pan; chpG_.target = P_.chp.on ? 1.f : 0.f;   // (v482) the chop module (web: setTargetAtTime .015)
    for (int c = 0; c < 8; ++c) { ocV_[c].target = P_.orb.chV[c]; ocP_[c].target = P_.orb.chP[c]; ocG_[c].target = P_.orb.chOn[c] ? 1.f : 0.f; }   // (v468) Orbit's sound channels (web orbApply: setTargetAtTime .015)   // (v435) the loop channels (web 118 loopChApply: setTargetAtTime .015)
    stm_.set(P_.stm, (double)frame_ / sr_);   // Stämmor's knobs, on / off, mute / solo
    for (int i = 0; i < kTracks; ++i) {
        Strip& s = strips_[i]; const TrackParams& p = P_.params[i]; const TrackFX& F = P_.tfx[i];
        s.g.setTau(.01f, sr_); s.g.target = isMuted(i) ? 0.f : p.level;
        s.pan.setTau(.02f, sr_); s.pan.target = p.pan; s.se.setTau(.02f, sr_); s.se.target = p.echo; s.ss.setTau(.02f, sr_); s.ss.target = p.space;
        s.driveOn = F.drive > .005f; s.driveK = 1 + F.drive * 1.6f * 6;
        s.dpre.setTau(.02f, sr_); s.dpre.target = 1 + F.drive * 1.5f; s.dpost.setTau(.02f, sr_); s.dpost.target = 1 / (1 + F.drive * 4.2f);
        const float f = F.filt, q = .7f + F.reso * 14;
        s.lpf.setTau(.03f, sr_); s.lpf.target = f < -.01f ? std::max(60.f, 180.f * std::pow(110.f, 1 + f)) : 20000.f;
        s.hpf.setTau(.03f, sr_); s.hpf.target = f > .01f ? 20.f * std::pow(110.f, f * 1.1f) : 18.f;
        s.lpq.setTau(.03f, sr_); s.lpq.target = f < -.01f ? q : .7f; s.hpq.setTau(.03f, sr_); s.hpq.target = f > .01f ? q : .7f;
        s.crushBits = F.crush > .01f ? (int)std::lround(14 - F.crush * 11) : 0;
        s.comp.threshold = -F.comp * 34; s.comp.ratio = 1 + F.comp * 9; s.comp.attack = .006f; s.comp.release = .12f; s.comp.knee = 6;
        s.mk.setTau(.03f, sr_); s.mk.target = 1 + F.comp * .55f;
    }
    const MasterParams& m = P_.master; const FxParams& X = P_.fx;
    masterTargets(m, X); mfxResolve();
    dlTime_.setTau(.05f, sr_); dlTime_.target = 60.f / P_.bpm * X.echoTime; out_.setTau(.03f, sr_); out_.target = m.vol;
    // buses (web applyBuses)
    for (int bb = 0; bb < kBuses + 3; ++bb) { const int b = bb < kBuses ? bb : bb - kBuses; BusRt& B = bb < kBuses ? bus_[b] : kb_[b]; const BusParams& o = P_.bus[b]; const float on = busOn(b) ? 1.f : 0.f, f = o.filter, dr = o.drive, g = o.glue;
        B.lv.setTau(.012f, sr_); B.lv.target = on * o.lv; B.gate.setTau(.012f, sr_); B.gate.target = on;
        B.lpf.setTau(.03f, sr_); B.lpf.target = f < 0 ? 200.f * std::pow(100.f, 1 + f) : 20000.f; B.hpf.setTau(.03f, sr_); B.hpf.target = f > 0 ? 20.f * std::pow(100.f, f * 1.15f) : 10.f;
        B.driveOn = dr > .005f; B.driveK = 1 + dr * 6; { const float h = B.driveOn ? kDriveH : 1.f;   // as the page: the curve's headroom taken out before, given back after
          B.dpre.setTau(.03f, sr_); B.dpre.target = (1 + dr * .8f) / h; B.dpost.setTau(.03f, sr_); B.dpost.target = h / (1 + dr * .75f); }
        B.comp.threshold = -30 * g; B.comp.ratio = 1 + 3 * g; B.mk.setTau(.03f, sr_); B.mk.target = 1 + g * .5f; }
    { bool any = P_.gxExStx || P_.gxExLp; for (int i = 0; i < kTracks; ++i) any = any || P_.gxEx[i];
      if (any && !gxKeep_) for (auto& b : kb_) { b.lv.snap(b.lv.target); b.gate.snap(b.gate.target); b.dpre.snap(b.dpre.target); b.dpost.snap(b.dpost.target); b.lpf.snap(b.lpf.target); b.hpf.snap(b.hpf.target); b.mk.snap(b.mk.target); }
      gxKeep_ = any; }
    rackParams();
    { const auto& b = m.mb; mb_.dry.setTau(.015f, sr_); mb_.wet.setTau(.015f, sr_); mb_.dry.target = b.on ? 0.f : 1.f; mb_.wet.target = b.on ? 1.f : 0.f;
      mb_.f1.setTau(.03f, sr_); mb_.f2.setTau(.03f, sr_); mb_.f1.target = b.f1; mb_.f2.target = b.f2;
      for (int i = 0; i < 3; ++i) { WebCompressor& c = mb_.cp[i]; c.threshold = b.o[i] ? b.t[i] : 0.f; c.ratio = b.o[i] ? b.r[i] : 1.f; c.attack = b.a; c.release = b.rl;
          mb_.mk[i].setTau(.03f, sr_); mb_.mk[i].target = std::pow(10.f, (b.o[i] ? b.g[i] : 0.f) / 20.f); } }
    // mastering (web applyMastering): glue .5 = the old fixed comp (-12 dB, 1.8:1)
    if (!dynBypass_) { comp_.threshold = -24 * m.glue; comp_.ratio = 1 + 1.6f * m.glue; }
    { const auto& q = m.eq; const bool on = q.on;   // web 211 setAudio: every target with setTargetAtTime .025; a band off (or the EQ bypassed) is flat
      eqLg_.setTau(.025f, sr_); eqLg_.target = on && q.lOn ? m.eqL : 0.f; eqMg_.setTau(.025f, sr_); eqMg_.target = on && q.mOn ? m.eqM : 0.f; eqHg_.setTau(.025f, sr_); eqHg_.target = on && q.hOn ? m.eqH : 0.f;
      for (auto* sm : {&eqLf_, &eqMf_, &eqMq_, &eqHf_}) sm->setTau(.025f, sr_);
      eqLf_.target = q.lF; eqMf_.target = q.mF; eqMq_.target = q.mQ; eqHf_.target = q.hF;
      const float bf[3] = {q.p1F, q.p2F, q.p4F}, bq[3] = {q.p1Q, q.p2Q, q.p4Q}, bg[3] = {on && q.p1On ? q.p1 : 0.f, on && q.p2On ? q.p2 : 0.f, on && q.p4On ? q.p4 : 0.f};
      for (int k = 0; k < 3; ++k) { EqBell& b = bell_[k]; b.f.setTau(.025f, sr_); b.q.setTau(.025f, sr_); b.g.setTau(.025f, sr_); b.f.target = bf[k]; b.q.target = bq[k]; b.g.target = bg[k]; }
      const bool con[2] = {on && q.hpOn, on && q.lpOn}; const float cf[2] = {q.hpF, q.lpF}, cq[2] = {q.hpQ, q.lpQ}, cs[2] = {q.hpS, q.lpS};
      for (int k = 0; k < 2; ++k) { EqCut& c = cut_[k]; c.f.setTau(.025f, sr_); c.q.setTau(.025f, sr_); c.f.target = cf[k]; c.q.target = cq[k];
          const int n = con[k] ? std::max(0, std::min(4, (int)std::lround(cs[k] / 12))) : 0; if (n != c.n) { if (c.n == 0) { c.f.snap(cf[k]); c.q.snap(cq[k]); } c.n = n; c.lf = -1; } } }
    width_.setTau(.03f, sr_); width_.target = m.width; loud_.setTau(.03f, sr_); loud_.target = std::pow(10.f, m.loud * 9 / 20);
    dunk_.setKit(P_.dunk); dunk_.warm();
    for (int i = 0; i < kTracks; ++i) { const std::string& k = P_.kit[i]; dunkCh_[i] = (isDrumT(i) && k.size() == 4 && k.compare(0, 3, "dk:") == 0 && k[3] >= '0' && k[3] <= '7') ? k[3] - '0' : -1; }
    for (int i = 0; i < kTracks; ++i) { if (!isDrumT(i)) continue; drums_[i].setKit(isDunk(i) ? "" : P_.kit[i].c_str()); drums_[i].params = {P_.params[i].tune, P_.params[i].decay, P_.params[i].tone}; }   // ohat has its own kit entry (S.dk.ohat)
    for (int k = 0; k < kMel; ++k) {
        const std::string& in = P_.inst[k]; MelodicTrack& M = mel_[k];
        M.engine = in == "acid" ? Eng::Acid : in == "sub" ? Eng::Sub : in == "fm" ? Eng::FM : in == "pluck" ? Eng::Pluck : in == "chip" ? Eng::Chip : in == "super" ? Eng::Super :
                   in == "sh101" ? Eng::SH101 : in == "mini" ? Eng::Mini : in == "grime" ? Eng::Grime : in == "strak" ? Eng::Strak : Eng::Analog;
        M.params = &P_.engT[k]; M.analog = &P_.synth[k]; M.bpm = P_.bpm; M.vmM = P_.vmM[k]; M.vmGl = P_.vmGl[k]; M.mod = &P_.modsT[k]; /* (v526) the channel's own engine and modulation */ const TrackParams& tp = P_.params[melT(k)]; M.sound = {tp.tone, tp.tune, tp.decay};
        Bris& B = bris_[k]; B.params = P_.brisT[k]; B.bpm = P_.bpm; B.trackTone = tp.tone; B.trackTune = tp.tune; B.trackDecay = tp.decay;
        StxTrack& X = stx_[k]; stxOn_[k] = in == "enkel" || in == "smp"; X.sampler = in == "smp"; X.sound = P_.enk[k]; X.slot = P_.smpk[k]; X.K = P_.enkT[k];
        X.shared_vol = P_.enkel.vol; X.tone = tp.tone; X.decay = tp.decay; X.tune = tp.tune; X.st = &stxSt_; X.want = want_;
        msxOn_[k] = in == "msx"; msx_[k].st = &stxSt_; msx_[k].tune = tp.tune; msx_[k].bpm = P_.bpm; msx_[k].mod = (P_.modsT[k].rowsAny || P_.modsT[k].xOn) ? &P_.modsT[k] : nullptr;
        X.mod = P_.mods[10].rowsAny ? &P_.mods[10] : nullptr; X.shared = P_.enkel; X.mask = P_.enkMask[k]; X.bpm = P_.bpm;
    }
    stxAny_ = false; for (int k = 0; k < kMel; ++k) if (stxOn_[k]) stxAny_ = true;
    stxAny_ = stxAny_ || P_.stx.eng;   // the Starter's own output (the atmosphere bed, its echo and room) runs once it exists, with or without tracks
    stxBus_.K = P_.enkel; stxBus_.st = &stxSt_; stxBus_.apply();
}

// the master's filter, tape, crush, echo and space as the knobs say (applyParams), or as the modulation moves them (mfxBlock)
void Seq3::masterTargets(const MasterParams& m, const FxParams& X) {
    lpF_.setTau(.03f, sr_); lpF_.target = m.filter < 0 ? 200.f * std::pow(100.f, 1 + m.filter) : 20000.f;
    hpF_.setTau(.03f, sr_); hpF_.target = m.filter > 0 ? 20.f * std::pow(100.f, m.filter * 1.15f) : 20.f;
    // as the page: 6 dB less into the tape stage and the curve's headroom taken out, both given back after it
    const float dr = X.tapeOn ? m.drive : 0.f; pre_.setTau(.03f, sr_); pre_.target = (1 + dr * .8f) * kTapeIn / kDriveH; post_.setTau(.03f, sr_); post_.target = kDriveH / (1 + dr * .75f) / kTapeIn;
    mfxDrive_ = m.drive; mfxBits_ = (int)X.crushBits;
    tapeF_.setTau(.05f, sr_); tapeF_.target = X.tapeOn ? 3500.f * std::pow(5.5f, X.tapeColor) : 20000.f;
    crushWet_.setTau(.03f, sr_); crushWet_.target = X.crushOn ? X.crushMix : 0.f; crushDry_.setTau(.03f, sr_); crushDry_.target = X.crushOn ? 1 - X.crushMix : 1.f;   // (v423) a true mix, as the page
    fb_.setTau(.05f, sr_); fb_.target = X.echoFb; dRet_.setTau(.03f, sr_); dRet_.target = X.echoOn ? m.echo : 0.f; rRet_.setTau(.03f, sr_); rRet_.target = X.spaceOn ? m.space * .7f : 0.f;
    // (v497) while the live XY is held its filter and sends win: anything that sets the master again (a project update when a glitch
    // comes in, an arrangement row, the master's modulation) used to put the filter back and cut the sweep off under the finger
    if (perfOn_) perfTargets();
}
// (v349) which knob each master fx modulation row moves (web 257d targets): the classic ones, or a knob of the master rack by its id
void Seq3::mfxResolve() {
    static const char* kCl[8] = {"m.echo", "f.echo.fb", "m.space", "m.drive", "f.tape.color", "f.crush.mix", "f.crush.bits", "m.filter"};
    const ModSet& M = P_.mods[13]; mfxT_.fill(MfxT{});
    for (int i = 0; i < M.nrows && i < 24; ++i) { const char* d = M.rows[i].dst;
        for (int c = 0; c < 8; ++c) if (!std::strcmp(d, kCl[c])) mfxT_[i].kind = c;
        if (d[0] == 'r' && d[1] == '.') { const char* id = d + 2; const char* dot = std::strchr(id, '.'); if (!dot) continue; const size_t L = (size_t)(dot - id);
            for (int s = 0; s < (int)P_.racks[0].size() && s < 8; ++s) { const std::string& eid = P_.racks[0][s].id;
                if (eid.size() == L && !std::strncmp(eid.c_str(), id, L)) { const int k = fxKeyOf(dot + 1); if (k >= 0) { mfxT_[i].kind = 100 + s; mfxT_[i].key = k; } } } } }
}
// every block: the rows' sum per knob (normalized: the amount × the source, on top of the knob's own value), then the master's targets
// and the rack's knobs with it; when the last row goes, everything back to the knobs
// (v535) links (web 256zzh tick): every row's source now – the latest hit's envelope (attack, then release, × its level) or a
// follower on the channel's level (its meter, −48…0 dB → 0…1) – times its amount, added to the knob's own value (normalized, as the
// page's fromN(toN(v) + d)); a channel's volume × (1 + Σ) (0…2) and its pan + Σ. What a link no longer moves goes back.
static float lkRnd(uint32_t seed, long long n) { uint32_t x = seed ^ (uint32_t)(n * 2654435761LL); x ^= x << 13; x ^= x >> 17; x ^= x << 5; x ^= x << 13; x ^= x >> 17; x ^= x << 5; return (float)(x / 4294967296.0 * 2 - 1); }   // (v536) the lfo's sample and hold (web lkRnd)
void Seq3::linksBlock(long long b0, int n) {
    const auto& Lk = P_.links; const double t = (double)b0 / sr_, dt = (double)n / sr_;
    bool vOn[kTracks] = {}, pOn[kTracks] = {}; float vS[kTracks] = {}, pS[kTracks] = {}; bool fxOn[kRacks][8] = {};
    for (int li = 0; li < (int)Lk.size() && li < 32; ++li) { const auto& L = Lk[li]; float s = 0;
        if (L.how == 1) { const float ms = trkMs_[L.src], x = std::max(0.f, std::min(1.f, (float)((10 * std::log10(ms + 1e-12) + 48) / 48))); float& e = lkEnv_[li]; e += (x - e) * (float)(1 - std::exp(-dt / (x > e ? L.a : L.r))); s = e; }
        else if (L.how == 2) { const double beats = (playing_ ? (double)(b0 - playF0_) : (double)b0) / sr_ * P_.bpm / 60, c = beats / L.bt + L.ph, f = c - std::floor(c);   // (v536) an lfo in time (web 256zzh lfoAt)
            s = L.sh == 1 ? (float)(4 * std::fabs(f - .5) - 1) : L.sh == 2 ? (float)(2 * f - 1) : L.sh == 3 ? (f < .5 ? 1.f : -1.f) : L.sh == 4 ? lkRnd(L.seed, (long long)std::floor(c)) : (float)std::sin(2 * 3.14159265358979 * f); }
        else if (L.how == 3) s = P_.mac[L.macR][L.macI];
        else if (L.how == 4) { const double pos = (playing_ ? (double)(b0 - playF0_) : (double)b0) / sr_ * P_.bpm / 60 * L.rt, fl = std::floor(pos), f = pos - fl; const int k = (int)(((long long)fl % 16 + 16) % 16);   // (v537) web seqAt
            const float v = L.st[k], v2 = L.st[(k + 1) % 16]; s = L.gl > 0 && f > 1 - L.gl ? (float)(v + (v2 - v) * (f - (1 - L.gl)) / L.gl) : v; }
        else for (int h = 0; h < 2; ++h) { const double th = hitT_[L.src][h]; if (th > t) continue; const double d = t - th; if (d <= 20) s = (float)(hitV_[L.src][h] * (d < L.a ? d / std::max(1e-4f, L.a) : std::exp(-(d - L.a) / std::max(1e-3f, L.r)))); break; }
        lkS_[li] = s; if (!L.amt) continue; const float d = L.amt * s;   // (a mul row uses lkS_ below)
        if (L.kind == 1) { vOn[L.trk] = true; vS[L.trk] += d; } else if (L.kind == 2) { pOn[L.trk] = true; pS[L.trk] += d; } else fxOn[L.rack][L.fx] = true; }
    for (int i = 0; i < kTracks; ++i) {
        if (vOn[i]) { lkVolT_[i] = std::max(-1.f, std::min(1.f, vS[i])); lkVolOn_[i] = true; } else if (lkVolOn_[i]) { lkVolT_[i] = 0; if (std::fabs(lkVol_[i]) < 1e-4f) { lkVol_[i] = 0; lkVolOn_[i] = false; } }   // the offset from ×1 (0…2)
        if (pOn[i]) { lkPanT_[i] = pS[i]; lkPanOn_[i] = true; } else if (lkPanOn_[i]) { lkPanT_[i] = 0; if (std::fabs(lkPan_[i]) < 1e-4f) { lkPan_[i] = 0; lkPanOn_[i] = false; } } }
    auto mv = [](float v, float lo, float hi, bool lg, bool in, float d) { float u = lg ? std::log(std::max(1e-9f, v) / lo) / std::log(hi / lo) : (v - lo) / (hi - lo);
        u = std::max(0.f, std::min(1.f, u + d)); float o = lg ? lo * std::pow(hi / lo, u) : lo + u * (hi - lo); return in ? std::round(o) : o; };
    auto toN = [](float v, float lo, float hi, bool lg) { return lg ? std::log(std::max(1e-9f, v) / lo) / std::log(hi / lo) : (v - lo) / (hi - lo); };
    auto fromN = [](float u, float lo, float hi, bool lg, bool in) { u = std::max(0.f, std::min(1.f, u)); const float o = lg ? lo * std::pow(hi / lo, u) : lo + u * (hi - lo); return in ? std::round(o) : o; };
    for (int r = 0; r < kRacks; ++r) { FxRack* rk = rack_[r]; const auto& E = P_.racks[r]; const bool ok = rk && rk->n == (int)E.size();
        // (v536) the XY pad: corner weights by distance (TL, TR, BL, BR; 0 in the middle, 1 on a corner)
        const Project::XyRack& X = P_.xy[r]; float w[4] = {}; const bool xyOn = !X.ks.empty() && (std::fabs(X.x) > 1e-4f || std::fabs(X.y) > 1e-4f);
        if (xyOn) { const float cx[4] = {-1, 1, -1, 1}, cy[4] = {1, 1, -1, -1}; for (int c = 0; c < 4; ++c) w[c] = std::max(0.f, 1 - std::hypot(X.x - cx[c], X.y - cy[c]) / 1.41421356f); for (const auto& k : X.ks) fxOn[r][k.fx] = true; }
        for (int s = 0; s < 8; ++s) {
            if (!fxOn[r][s]) { if (lkOn_[r][s]) { lkOn_[r][s] = false; if (ok && s < rk->n && rk->fx[s]->type() == E[s].type) rk->fx[s]->set(E[s], P_.bpm); } continue; }
            if (!ok || s >= rk->n || rk->fx[s]->type() != E[s].type) continue;
            const FxEntry& B = E[s]; FxEntry& W = lkW_[r][s]; W.type = B.type; W.on = B.on; W.p = B.p; W.has = B.has; bool done[FkKeys] = {};
            if (xyOn) for (const auto& k : X.ks) { if (k.fx != s) continue; const float base = B.has[k.key] ? B.p[k.key] : fxDefault(B.type, k.key), u0 = toN(base, k.lo, k.hi, k.lg); float u = u0;
                for (int c = 0; c < 4; ++c) if (k.has[c]) u += w[c] * (k.u[c] - u0); W.p[k.key] = fromN(u, k.lo, k.hi, k.lg, k.isInt); W.has[k.key] = true; }
            for (int li = 0; li < (int)Lk.size() && li < 32; ++li) { const auto& L = Lk[li]; if (L.kind || L.rack != r || L.fx != s || done[L.key]) continue; done[L.key] = true; float sum = 0, prod = 1;
                for (int lj = li; lj < (int)Lk.size() && lj < 32; ++lj) { const auto& M = Lk[lj]; if (!M.kind && M.amt && M.rack == r && M.fx == s && M.key == L.key) { if (M.mul) prod *= 1 + M.amt * (lkS_[lj] - 1); else sum += M.amt * lkS_[lj]; } }
                const float base = W.has[L.key] ? W.p[L.key] : fxDefault(B.type, L.key), u = toN(base, L.lo, L.hi, L.lg) * prod + sum; W.p[L.key] = fromN(u, L.lo, L.hi, L.lg, L.isInt); W.has[L.key] = true; }   // on top of the XY morph (web: toN · mul + add)
            rk->fx[s]->set(W, P_.bpm); lkOn_[r][s] = true; } }
}
void Seq3::mfxBlock(double t) {
    const ModSet& M = P_.mods[13]; bool any = false; for (int i = 0; i < M.nrows; ++i) if (M.rows[i].amt != 0 && mfxT_[i].kind >= 0) any = true;
    FxRack* rk = rack_[0]; const bool rackOk = rk && rk->n == (int)P_.racks[0].size();
    if (!any || perfOn_) { if (mfxWas_) { mfxWas_ = false; if (!perfOn_) masterTargets(P_.master, P_.fx); if (rackOk) for (int s = 0; s < rk->n; ++s) rk->fx[s]->set(P_.racks[0][s], P_.bpm); } return; }
    float acc[8] = {}; bool hasC[8] = {}; float racc[8][FkKeys]; bool hasR[8] = {}; for (auto& r : racc) for (auto& x : r) x = 0;
    for (int i = 0; i < M.nrows && i < 24; ++i) { const ModSet::Row& R = M.rows[i]; const MfxT& T = mfxT_[i]; if (!R.amt || T.kind < 0) continue;
        const float s = modSrcOf(M, R.src, t, t, 1.f, 1.f, 0.f, P_.bpm, brisModT0_) * R.amt;
        if (T.kind < 8) { acc[T.kind] += s; hasC[T.kind] = true; } else if (T.kind >= 100 && T.kind < 108 && T.key >= 0) { racc[T.kind - 100][T.key] += s; hasR[T.kind - 100] = true; } }
    auto mv = [](float v, float lo, float hi, bool lg, bool in, float d) { float u = lg ? std::log(std::max(1e-9f, v) / lo) / std::log(hi / lo) : (v - lo) / (hi - lo);
        u = std::max(0.f, std::min(1.f, u + d)); float o = lg ? lo * std::pow(hi / lo, u) : lo + u * (hi - lo); return in ? std::round(o) : o; };
    bool anyC = false; for (bool h : hasC) anyC = anyC || h;
    if (anyC) { MasterParams m = P_.master; FxParams X = P_.fx;
        if (hasC[0]) m.echo = mv(m.echo, 0, 1, false, false, acc[0]); if (hasC[1]) X.echoFb = mv(X.echoFb, 0, .85f, false, false, acc[1]);
        if (hasC[2]) m.space = mv(m.space, 0, 1, false, false, acc[2]); if (hasC[3]) m.drive = mv(m.drive, 0, 1, false, false, acc[3]);
        if (hasC[4]) X.tapeColor = mv(X.tapeColor, 0, 1, false, false, acc[4]); if (hasC[5]) X.crushMix = mv(X.crushMix, 0, 1, false, false, acc[5]);
        if (hasC[6]) X.crushBits = mv(X.crushBits, 2, 12, false, true, acc[6]); if (hasC[7]) m.filter = mv(m.filter, -1, 1, false, false, acc[7]);
        masterTargets(m, X); }
    if (rackOk) for (int s = 0; s < rk->n; ++s) { if (!hasR[s]) continue; const FxEntry& B = P_.racks[0][s]; FxEntry& W = mfxE_[s]; W.type = B.type; W.on = B.on; W.p = B.p; W.has = B.has;
        for (int i = 0; i < M.nrows && i < 24; ++i) { const MfxT& T = mfxT_[i]; if (T.kind != 100 + s || T.key < 0) continue; const ModSet::Row& R = M.rows[i];
            const float base = B.has[T.key] ? B.p[T.key] : fxDefault(B.type, T.key); W.p[T.key] = mv(base, R.lo, R.hi, R.lg, R.isInt, racc[s][T.key]); W.has[T.key] = true; racc[s][T.key] = 0; }
        rk->fx[s]->set(W, P_.bpm); }
    mfxWas_ = true;
}

void Seq3::setPerform(bool on, float f, float fx) {
    perfOn_ = on;
    const FxParams& X = P_.fx;
    if (!on) {   // web xyEnd: perf 0 (.12), feedback back (.4), filters and returns back to the master settings
        perf_.setTau(.12f, sr_); perf_.target = 0; applyParams(); fb_.setTau(.4f, sr_); fb_.target = X.echoFb; return;
    }
    perfF_ = std::max(-1.f, std::min(1.f, f)); perfFx_ = std::max(0.f, std::min(1.f, fx)); perfTargets();
}
void Seq3::perfTargets() {
    const MasterParams& m = P_.master; const FxParams& X = P_.fx; const float f = perfF_, fx = perfFx_;
    lpF_.setTau(.02f, sr_); lpF_.target = f < 0 ? 200.f * std::pow(100.f, 1 + f) : 20000.f;
    hpF_.setTau(.02f, sr_); hpF_.target = f > 0 ? 20.f * std::pow(100.f, f * 1.15f) : 20.f;
    perf_.setTau(.03f, sr_); perf_.target = fx * .45f;
    fb_.setTau(.05f, sr_); fb_.target = std::min(.85f, X.echoFb + fx * .42f);
    dRet_.setTau(.05f, sr_); dRet_.target = m.echo + fx * .45f;
    rRet_.setTau(.05f, sr_); rRet_.target = m.space * .7f + fx * .55f;
}

void Seq3::repeat(int mode, int div) {
    if (mode == 10) { tapeRate_ = div ? .5 : 1.; return; }
    // (v401) another project: every performance state goes and the glitch / repeat buffers are emptied, so nothing of the old song can come back
    if (mode == 11) { rpPh_ = 0; rpDry_.target = 1; rpWet_.target = 0; tapeRate_ = 1.; heldPads_ = false; glitch_.reset(); for (auto& a : rpBuf_) for (auto& b : a) std::fill(b.begin(), b.end(), 0.f); return; }   // (v386) half time on / off (web 199: tapeRate), sent on the beat-repeat channel
    static const double kBeats[9] = {2, 1, .5, 1. / 3, .25, 1. / 6, .125, 1. / 12, .0625};
    if (mode == 0) { if (rpPh_) { rpPh_ = 0; rpDry_.target = 1; rpWet_.target = 0; } return; }
    div = std::max(0, std::min(8, div));
    const int len = std::max(16, std::min((int)rpBuf_[0][0].size() - 1, (int)std::lround(kBeats[div] * 60.0 / P_.bpm * sr_)));
    if (mode == 2 && rpPh_ == 3 && len < rpLen_) { rpShort_ = len; return; }   // shorter: switch at the next loop boundary
    // next 16th on the grid (or right away when stopped), then capture `len` frames into the free buffer
    const double now = (double)frame_ / sr_ + .02, sd = 60.0 / P_.bpm / 4;
    double T = now;
    if (playing_) { T = nextT_ - std::floor((nextT_ - now) / sd) * sd; if (T < now) T += sd; }
    rpT_ = (long long)std::llround(T * sr_); rpNew_ = len; rpShort_ = 0; rpPh_ = 1;
}

// ---------------------------------------------------------------- samples
void Seq3::setLoop(int k, const SampleData* smp, float srcBpm, int bars, float norm) {
    if (k < 0 || k >= 4) return;
    if (loopRt_[k].s != smp) killLoops(k);
    loopRt_[k] = {smp, srcBpm, std::max(1, bars), norm};
}
void Seq3::setLoopOn(int k, bool on) { if (k < 0 || k >= 4) return; P_.loops[k].on = on; if (!on) killLoops(k); }
void Seq3::setLoopVol(int k, float v) {
    if (k < 0 || k >= 4) return; P_.loops[k].vol = std::max(0.f, std::min(1.f, v));
    for (auto& L : lvox_) if (L.active && L.slot == k && !L.killing) L.lt = P_.loops[k].vol * loopRt_[k].norm * .8f;
}
void Seq3::setDrumSample(int i, const SampleData* smp, float norm) {
    if (!isDrumT(i)) return;
    dsmp_[i] = smp; dnorm_[i] = norm;
    if (!smp) { P_.kit[i].clear(); drums_[i].setKit(""); }
}
void Seq3::previewSample(const SampleData* smp, float rate, float gain, double off, double dur) {
    killLoops(-2);
    if (!smp || smp->frames <= 0) return;
    rate = std::max(.05f, rate); const double len = smp->frames / (double)sr_; off = std::max(0.0, std::min(len, off));
    const double d = dur > 0 ? std::min(dur, (len - off) / rate) : (len - off) / rate; if (d <= 0) return;
    LoopVoice* v = startLoop(-2, smp, frame_ + 64, d, rate, gain); v->pos = off * sr_;   // the sample editor: from the point tapped (web src.start(t0, off, dur))
}
void Seq3::dropSample(const SampleData* smp) {
    for (auto& v : svox_) if (v.s == smp) v.active = false;
    if (chpSmp_ == smp) chpSmp_ = nullptr;
    for (auto& v : lvox_) if (v.s == smp) v.active = false;
    for (auto& R : loopRt_) if (R.s == smp) R.s = nullptr;
    for (int i = 0; i < kTracks; ++i) if (dsmp_[i] == smp) dsmp_[i] = nullptr;
    for (auto& I : stxSt_.ins) for (int n = 0; n < 128; ++n) if (I.b[n] == smp) I.b[n] = nullptr;
    for (auto& M : stxSt_.msx) for (int i = 0; i < M.nrg; ++i) if (M.rg[i].buf == smp) { M.rg[i].buf = nullptr; }
    for (auto& m : msx_) m.dropSample(smp);
    for (auto& Q : stxSt_.smp) { if (Q.buf == smp) { Q.buf = nullptr; Q.valid = false; } for (int i = 0; i < Q.nsl; ++i) if (Q.sl[i].buf == smp) { Q.sl[i].buf = nullptr; Q.valid = false; } }
    for (auto& T : stx_) T.dropSample(smp);
}
void Seq3::startSample(int i, long long f, float vel, int slice) {
    const SampleData* s = dsmp_[i]; if (!s || s->frames < 2) return;
    SampleVoice* v = nullptr; long long oldest = LLONG_MAX;
    for (auto& x : svox_) { if (!x.active) { v = &x; break; } if (x.start < oldest) { oldest = x.start; v = &x; } }
    const TrackParams& p = P_.params[i];
    *v = SampleVoice{}; v->s = s; v->track = i; v->active = true; v->start = f; v->liveKey = liveCall_ ? liveKey_ : -1;
    // the region (web: smpVoice with S.se / S.chop): a slice, or start/end; reversed plays it backwards
    const SampleRegion& R = reg_[i]; const double D = s->frames; double st, en;
    if (R.n > 0) { const int k = ((slice % R.n) + R.n) % R.n; st = R.cuts[k] * D; en = (k + 1 < R.n ? R.cuts[k + 1] : 1.f) * D; }
    else { st = R.st * D; en = R.en * D; }
    en = std::max(en, st + 2);
    const double rate = std::pow(2.0, (p.tune + stepPt_) / 12.0);
    v->rate = R.rev ? -rate : rate; v->stPos = st; v->enPos = en; v->pos = R.rev ? en - 1 : st;
    const double len = (en - st) / (double)sr_ / rate;
    v->len = p.decay >= .97f ? len : std::min(len, .025 + std::pow((double)p.decay, 1.7) * 2.6);
    v->fi = std::min(v->len * .9, R.fi / 1000.0 / rate); v->fo = std::min(v->len - v->fi, std::max(R.n > 0 ? .003 : 0.0, R.fo / 1000.0) / rate);
    v->holdEnd = std::max(v->fi, v->len * .55);
    { const auto& E = P_.cenv[i]; if (E.on) { v->env = true; v->ea = E.a; v->ed = E.d; v->es = E.s; v->er = E.r; v->relAt = liveCall_ ? -1 : f + (long long)std::llround(stepDur() * sr_); } }   // web 220: a step lets go after one step
    v->lv = vel * dnorm_[i] * .95f * std::pow(10.f, R.g / 20.f);
    const float tn = p.tone;
    designBQ(0, tn >= .5f ? 20000.f : 180.f * std::pow(110.f, tn * 2), 1.f, sr_, v->lpc);
    designBQ(1, tn <= .5f ? 18.f : 18.f * std::pow(45.f, (tn - .5f) * 2), 1.f, sr_, v->hpc);
    sampleTail_[i] = true;
    if (i == T_KICK) pump((double)f / sr_);
}
// (v482) the chop module's voice (web 256zq chpVoice): a part of its sample, the step's pitch and direction, the module's tune, gate
// and tone – the same laws as a drum's sample voice (startSample). mono: a new part cuts the one that sounds (8 ms, as a choke).
void Seq3::startChop(long long f, float vel, int part, float semis, bool rev) {
    const SampleData* s = chpSmp_; const Project::ChopMod& C = P_.chp; const int N = (int)C.cuts.size(); if (!s || s->frames < 2 || N < 1) return;
    if (C.mono) for (auto& x : svox_) if (x.active && x.track == kChopT && !x.choked && x.start <= f) { x.choked = true; x.chokeAt = f; }
    SampleVoice* v = nullptr; long long oldest = LLONG_MAX;
    for (auto& x : svox_) { if (!x.active) { v = &x; break; } if (x.start < oldest) { oldest = x.start; v = &x; } }
    *v = SampleVoice{}; v->s = s; v->track = kChopT; v->active = true; v->start = f; v->liveKey = -1;
    const double D = s->frames; const int k = ((part % N) + N) % N; const double st = C.cuts[k] * D, en = std::max((k + 1 < N ? C.cuts[k + 1] : 1.f) * D, st + 2);
    const double rate = std::pow(2.0, (C.tune + semis) / 12.0);
    v->rate = rev ? -rate : rate; v->stPos = st; v->enPos = en; v->pos = rev ? en - 1 : st;
    const double len = (en - st) / (double)sr_ / rate;
    v->len = C.gate >= .97f ? len : std::min(len, .025 + std::pow((double)C.gate, 1.7) * 2.6);
    v->fi = 0; v->fo = std::min(v->len, .003 / rate); v->holdEnd = std::max(v->fi, v->len * .55);
    v->lv = vel * chpNorm_ * .95f;
    const float tn = C.tone;
    designBQ(0, tn >= .5f ? 20000.f : 180.f * std::pow(110.f, tn * 2), 1.f, sr_, v->lpc);
    designBQ(1, tn <= .5f ? 18.f : 18.f * std::pow(45.f, (tn - .5f) * 2), 1.f, sr_, v->hpc);
}
// its channel (web CB): the voices → level → pan → mute / solo → its rack ('b:ch'); the sum goes on to the loops' bus
void Seq3::renderChop(int n) {
    float pk = 0, q = 0; float* l = chpL_.data(); float* r = chpR_.data();
    for (int x = 0; x < n; ++x) { const float v = chpV_.next(), p = chpP_.next(), g = chpG_.next(); float a = l[x] * v, b = r[x] * v; panStereo(a, b, p); l[x] = a * g; r[x] = b * g; }
    if (rack_[kChopRack] && rack_[kChopRack]->n > 0) rack_[kChopRack]->process(l, r, n);
    for (int x = 0; x < n; ++x) { pk = std::max(pk, std::max(std::fabs(l[x]), std::fabs(r[x]))); q += .5f * (l[x] * l[x] + r[x] * r[x]); }
    chpPk_ = std::max(chpPk_ * .9f, pk); chpMs_ += (q / std::max(1, n) - chpMs_) * (1.f - std::exp(-(float)n / (.05f * sr_)));
}
void Seq3::renderSamples(long long b0, int n) {
    std::memset(chpL_.data(), 0, sizeof(float) * n); std::memset(chpR_.data(), 0, sizeof(float) * n);
    for (int i = 0; i < kTracks; ++i) { if (!isDrumT(i)) continue; bool any = false; for (const auto& v : svox_) if (v.active && v.track == i) any = true; if (!any && !dsmp_[i]) sampleTail_[i] = false; }
    const float chk = std::exp(-1.f / (.008f * sr_));
    for (auto& v : svox_) {
        if (!v.active) continue;
        float* cl = v.track == kChopT ? chpL_.data() : chL_[v.track].data(); float* cr = v.track == kChopT ? chpR_.data() : chR_[v.track].data(); const SampleData& S = *v.s;
        const float lg = std::log(.0001f / std::max(1e-4f, v.lv));
        for (int x = 0; x < n; ++x) {
            const long long f = b0 + x; if (f < v.start) continue;
            const double tau = (double)(f - v.start) / sr_;
            if (tau >= v.len || (v.rate > 0 ? v.pos >= std::min<double>(v.enPos, S.frames - 1) : v.pos < v.stPos)) { v.active = false; break; }
            float g = v.lv;
            if (v.fi > 0 && tau < v.fi) g *= (float)(tau / v.fi);
            if (v.fo > .0005) { const double r = v.len - tau; if (r < v.fo) g *= (float)std::max(0.0, r / v.fo); }
            else if (tau > v.holdEnd) g = v.lv * std::exp(lg * (float)((tau - v.holdEnd) / std::max(1e-4, v.len - v.holdEnd)));
            if (v.env) {   // (v417) web 220: linear attack, linear decay to sustain, a linear release from where it was
                auto at = [&](double x) { return x <= 0 ? 0.0 : x < v.ea ? x / v.ea : x < (double)v.ea + v.ed ? 1.0 - (1.0 - v.es) * ((x - v.ea) / std::max(1e-9f, v.ed)) : (double)v.es; };
                if (v.relAt >= 0 && f >= v.relAt) { const double x0 = (double)(v.relAt - v.start) / sr_, rl = (double)(f - v.relAt) / sr_; if (rl >= v.er) { v.active = false; break; } g *= (float)(at(x0) * (1.0 - rl / v.er)); }
                else g *= (float)at(tau); }
            if (v.choked && f >= v.chokeAt) { v.chokeG *= chk; g *= v.chokeG; if (v.chokeG < 1e-4f) { v.active = false; break; } }
            float l = hermiteAt(S.L.data(), S.frames, v.pos), r = hermiteAt(S.R.data(), S.frames, v.pos); v.pos += v.rate;
            l = runBQ(v.hpc, &v.z[0][2], runBQ(v.lpc, &v.z[0][0], l)); r = runBQ(v.hpc, &v.z[1][2], runBQ(v.lpc, &v.z[1][0], r));
            cl[x] += l * g; cr[x] += r * g;
        }
    }
}
void Seq3::dunkAudition(int ch, int track, float vel, float tune, double delay) {
    // web: voice(c, now+.015, .9, i>=0 ? S.params[id] : null, i>=0 ? the track's input : the output)
    const bool onT = track >= 0 && track < kTracks && isDrumT(track) && trkOn(track);
    const int d = (int)std::lround((.005 + std::max(0.0, std::min(1.0, delay))) * sr_);   // web: now + .005 (+ how far ahead a note repeat hit is)
    vel = std::max(0.f, std::min(1.f, vel)); if (ch < 0 || ch > 7) return;
    if (onT) { const TrackParams& tp = P_.params[track]; dunk_.trigger(ch, d, vel, dunk::TrackMod{tp.tune + tune, tp.decay, tp.tone}, track); dunkAud_[track] = frame_ + (long long)(6 * sr_); }
    else dunk_.trigger(ch, d, vel, dunk::TrackMod{tune, .45f, .5f}, kOrbT);   // web v338: into Orbit's bus (its low cut, level and mute)
}
void Seq3::measureAdd(const float* L0, const float* R0, const float* L1, const float* R1, int n, float& pk, float& ms) {   // meters: the level of what a stage added
    float p = 0, s = 0; for (int x = 0; x < n; ++x) { const float l = L1[x] - L0[x], r = R1[x] - R0[x]; p = std::max(p, std::max(std::fabs(l), std::fabs(r))); s += .5f * (l * l + r * r); }
    pk = p; ms += (s / std::max(1, n) - ms) * (1.f - std::exp(-(float)n / (.05f * sr_)));
}
void Seq3::renderOrbit(int n) {
    std::memset(orbL_.data(), 0, sizeof(float) * n); std::memset(orbR_.data(), 0, sizeof(float) * n);
    // (v468) each sound on its own channel, as web 233b OB.ch[c]: its rack ('o:c') → level → pan (StereoPanner) → mute / solo gate → the sum
    const float ka = 1.f - std::exp(-(float)n / (.05f * sr_));
    for (int c = 0; c < 8; ++c) {
        float* l = ocL_[c].data(); float* r = ocR_[c].data(); std::memset(l, 0, sizeof(float) * n); std::memset(r, 0, sizeof(float) * n);
        dunk_.renderTrackCh(kOrbT, c, l, r, n);
        if (rack_[kOrbSlotRack + c] && rack_[kOrbSlotRack + c]->n > 0) rack_[kOrbSlotRack + c]->process(l, r, n);
        float pk = 0, q = 0;
        for (int x = 0; x < n; ++x) { const float v = ocV_[c].next(), p = ocP_[c].next(), g = ocG_[c].next(); float a = l[x] * v, b = r[x] * v; panStereo(a, b, p); a *= g; b *= g;
            orbL_[x] += a; orbR_[x] += b; pk = std::max(pk, std::max(std::fabs(a), std::fabs(b))); q += .5f * (a * a + b * b); }
        ocPk_[c] = std::max(ocPk_[c] * .9f, pk); ocMs_[c] += (q / std::max(1, n) - ocMs_[c]) * ka;
    }
    // web: setTargetAtTime(…, .02) on frequency and level, .015 on the mute; "off" is 1 Hz (the filter always runs, as on the web)
    const float target = P_.orb.lc <= 20.5f ? 1.f : P_.orb.lc, kf = 1.f - std::exp(-1.f / (.02f * sr_)), km = 1.f - std::exp(-1.f / (.015f * sr_)), lvT = P_.orb.lv, muT = P_.orb.mute ? 0.f : 1.f;
    orbF_ += (target - orbF_) * (1.0 - std::pow(1.0 - kf, n));   // the frequency per block (coefficients once a block)
    if (std::fabs(orbF_ - target) < 1e-3) orbF_ = target;
    if (orbF_ != orbFc_) {   // RBJ highpass, Q 1/sqrt(2)
        const double w = 2 * M_PI * std::min(orbF_, sr_ * .49) / sr_, cs = std::cos(w), al = std::sin(w) / (2 * 0.70710678), a0 = 1 + al;
        orbC_[0] = (1 + cs) / 2 / a0; orbC_[1] = -(1 + cs) / a0; orbC_[2] = (1 + cs) / 2 / a0; orbC_[3] = -2 * cs / a0; orbC_[4] = (1 - al) / a0; orbFc_ = orbF_; }
    for (int x = 0; x < n; ++x) {
        orbLv_ += (lvT - orbLv_) * kf; orbMu_ += (muT - orbMu_) * km; const float g = orbLv_ * orbMu_;
        float* io[2] = {orbL_.data(), orbR_.data()};
        for (int c = 0; c < 2; ++c) { double* z = orbZ_[c]; const double in = io[c][x], y = orbC_[0] * in + z[0]; z[0] = orbC_[1] * in - orbC_[3] * y + z[1]; z[1] = orbC_[2] * in - orbC_[4] * y; io[c][x] = (float)(y * g); }
    }
    if (rack_[kOrbRack] && rack_[kOrbRack]->n > 0) rack_[kOrbRack]->process(orbL_.data(), orbR_.data(), n);   // (v468) Orbit's bus rack, after its mute (web OB.mu → rack → OB.post → bus or)
}
LoopVoice* Seq3::startLoop(int slot, const SampleData* s, long long f, double dur, double rate, float lv) {
    LoopVoice* v = nullptr; long long oldest = LLONG_MAX;
    for (auto& x : lvox_) { if (!x.active) { v = &x; break; } if (x.start < oldest) { oldest = x.start; v = &x; } }
    *v = LoopVoice{}; v->s = s; v->slot = slot; v->active = true; v->start = f; v->end = f + (long long)std::llround(dur * sr_); v->rate = rate; v->lv = lv;
    return v;
}
void Seq3::killLoops(int slot) {
    for (auto& v : lvox_) if (v.active && (slot == -1 ? v.slot >= 0 : v.slot == slot)) { if (v.start > frame_) v.active = false; else v.killing = true; }
}
void Seq3::processBus(int b, int n) {
    runBus(bus_[b], n);
    float pk = 0; for (int x = 0; x < n; ++x) pk = std::max(pk, std::max(std::fabs(bus_[b].L[x]), std::fabs(bus_[b].R[x])));
    busPk_[b] = pk;
}
void Seq3::runBus(BusRt& B, int n) {
    float* l = B.L.data(); float* r = B.R.data();
    const float kn = 1.f / std::tanh(B.driveK);
    for (int x = 0; x < n; ++x) {
        const float dpre = B.dpre.next(), dpost = B.dpost.next(), lf = B.lpf.next(), hf = B.hpf.next();
        if (std::fabs(lf - B.lastLp) > 1e-2f) { designBQ(0, lf, .7f, sr_, B.lpc); B.lastLp = lf; }
        if (std::fabs(hf - B.lastHp) > 1e-3f) { designBQ(1, hf, .7f, sr_, B.hpc); B.lastHp = hf; }
        for (int c = 0; c < 2; ++c) {
            float v = (c ? r : l)[x] * dpre;
            if (B.driveOn) {   // driveCurve on a 2x-oversampled shaper, with its latency (as the master tape)
                const float mid = .5f * (B.up[c] + v); B.up[c] = v; const float y = B.dec[c].process(driveCurve(mid, B.driveK, kn), driveCurve(v, B.driveK, kn));
                float* lb = B.lat.data() + c * 128; const float o = lb[B.li]; lb[B.li] = y; v = o;
            }
            v *= dpost; v = runBQ(B.lpc, &B.z[c][0], v); v = runBQ(B.hpc, &B.z[c][2], v);
            (c ? r : l)[x] = v;
        }
        if (B.driveOn) B.li = B.li + 1 >= 112 ? 0 : B.li + 1;
    }
    B.comp.process(l, r, n);
    for (int x = 0; x < n; ++x) { const float g = B.mk.next() * B.lv.next(); l[x] *= g; r[x] *= g; }
}

void Seq3::renderLoops(long long b0, int n) {
    for (int k = 0; k < 4; ++k) { std::memset(lsL_[k].data(), 0, sizeof(float) * n); std::memset(lsR_[k].data(), 0, sizeof(float) * n); }
    const float kc = std::exp(-1.f / (.01f * sr_)), up = .004f * sr_, dn = .008f * sr_, kl = 1.f - std::exp(-1.f / (.02f * sr_));
    for (auto& v : lvox_) {
        if (!v.active) continue; const SampleData& S = *v.s;
        for (int x = 0; x < n; ++x) {
            const long long f = b0 + x; if (f < v.start) continue;
            if (f >= v.end) { v.active = false; break; }
            float env = 1; const float a = (float)(f - v.start), b = (float)(v.end - f);
            if (a < up) env = a / up; if (b < dn) env = std::min(env, b / dn);
            if (v.killing) { v.g = v.g == 0 ? 1 : v.g * kc; if (v.g < 1e-4f) { v.active = false; break; } env *= v.g; }
            if (v.lt >= 0) v.lv += (v.lt - v.lv) * kl;
            if (v.pos < S.frames - 1) {
                const float gg = env * v.lv;
                const float a = hermiteAt(S.L.data(), S.frames, v.pos) * gg, b = hermiteAt(S.R.data(), S.frames, v.pos) * gg;
                if (v.slot == -2) { audL_[x] += a; audR_[x] += b; }   // the library preview: web A.dry, past the loop bus and its duck
                else if (v.slot >= 0 && v.slot < 4) { lsL_[v.slot][x] += a; lsR_[v.slot][x] += b; }   // (v435) into the slot's own channel
                else { bus_[2].L[x] += a; bus_[2].R[x] += b; if (gxKeep_ && P_.gxExLp) { kb_[2].L[x] += a; kb_[2].R[x] += b; } }
            }
            v.pos += v.rate;
        }
    }
    // (v435) each loop slot's channel, as web 118 loopCh: its rack ('l:k') → pan (StereoPanner) → mute / solo gate → the loops' sum (loopBus)
    const float ka = 1.f - std::exp(-(float)n / (.05f * sr_));
    for (int k = 0; k < 4; ++k) {
        float* l = lsL_[k].data(); float* r = lsR_[k].data();
        if (rack_[kLoopSlotRack + k] && rack_[kLoopSlotRack + k]->n > 0) rack_[kLoopSlotRack + k]->process(l, r, n);
        float pk = 0, q = 0;
        for (int x = 0; x < n; ++x) { const float p = lsPan_[k].next(), g = lsGate_[k].next(); float a = l[x], b = r[x]; panStereo(a, b, p); a *= g; b *= g;
            bus_[2].L[x] += a; bus_[2].R[x] += b; if (gxKeep_ && P_.gxExLp) { kb_[2].L[x] += a; kb_[2].R[x] += b; }
            pk = std::max(pk, std::max(std::fabs(a), std::fabs(b))); q += .5f * (a * a + b * b); }
        lsPk_[k] = std::max(lsPk_[k] * .9f, pk); lsMs_[k] += (q / std::max(1, n) - lsMs_[k]) * ka;
    }
}

// ---------------------------------------------------------------- BLONDA motor
void Seq3::renderMotor(int k, long long b0, int n, float* L, float* R) {
    bris::Bris& m = mot_[k];
    if (P_.inst[k] != "bris6" && motN_[k] == 0 && motEnv_[k] < 1e-5) return;   // silent and not in use
    float bl[128], br[128]; int at = 0;
    auto run = [&](int to) { if (to > at) { m.process(bl + at, br + at, to - at); at = to; } };
    for (;;) {   // next event inside this block
        int best = -1; long long bf = LLONG_MAX;
        for (int i = 0; i < motN_[k]; ++i) if (motQ_[k][i].f < b0 + n && motQ_[k][i].f < bf) { bf = motQ_[k][i].f; best = i; }
        if (best < 0) break;
        const MotEv e = motQ_[k][best]; motQ_[k][best] = motQ_[k][--motN_[k]];
        run((int)std::max(0LL, e.f - b0));
        if (e.on) m.noteOn(e.note, std::max(1, std::min(127, (int)std::lround(e.vel * 127))));
        else if (e.gen == 0 || e.gen == motGen_[k][e.note]) m.noteOff(e.note);
    }
    run(n);
    for (int x = 0; x < n; ++x) { L[x] += bl[x]; R[x] += br[x]; }
    motEnv_[k] = m.envelope();
}

// ---------------------------------------------------------------- BLONDA WAVE (v440)
void Seq3::renderWave(int k, long long b0, int n, float* L, float* R) {
    wave::Synth* w = wav_[k].get();
    if (!w) { wavN_[k] = 0; return; }
    w->setTempo(P_.bpm); int at = 0;
    waveMods(k, (double)b0 / sr_);   // (v451) SEQ.3's voice, tone, out row and modulation rows
    for (;;) {
        int best = -1; long long bf = LLONG_MAX;
        for (int i = 0; i < wavN_[k]; ++i) if (wavQ_[k][i].f < b0 + n && wavQ_[k][i].f < bf) { bf = wavQ_[k][i].f; best = i; }
        if (best < 0) break;
        const MotEv e = wavQ_[k][best]; wavQ_[k][best] = wavQ_[k][--wavN_[k]];
        const int to = (int)std::max(0LL, e.f - b0); if (to > at) { w->process(L + at, R + at, to - at); at = to; }
        if (e.on) { w->noteOn(e.note, std::max(.01f, std::min(1.f, e.vel)));
            wmT0_[k] = (double)e.f / sr_; wmLen_[k] = e.len > 0 ? std::max(.05f, e.len) : 8.f; wmVel_[k] = std::max(.01f, std::min(1.f, e.vel)); wmRnd_[k] = wmRng_.uni() * 2 - 1; }   // the newest note leads the modulation
        else if (e.gen == 0 || e.gen == wavGen_[k][e.note]) w->noteOff(e.note);
    }
    if (n > at) w->process(L + at, R + at, n - at);
}
// (v451) Wave in SEQ.3's synth screen like the other engines: the voice row (poly / mono / legato, glide), the track's tone, the out row
// (filter, reso, drive, pan, level, and its rows) and the modulation rows on editor knobs ("w:<key>"). The rows follow the newest note
// on the track (Wave plays many voices; one shared modulation, like a mono synth's LFO and mod envelope), on the engine clock.
void Seq3::waveMods(int k, double T) {
    wave::Synth* w = wav_[k].get(); if (!w) return;
    w->user.vm = vmM_(k); w->user.glide = vmGl_(k); w->user.tone = P_.params[melT(k)].tone;
    const ModSet& M = P_.modsT[k];   // (v526) this channel's
    float x[5] = {M.xc, M.xr, M.xd, M.xp, M.xa}; bool xAny = M.xOn;
    w->beginMods();
    if (M.rowsAny) {
        char keys[24][24]; float sum[24]; int nk = 0;
        for (int q = 0; q < M.nrows; ++q) { const ModSet::Row& R = M.rows[q]; if (!R.amt) continue;
            const float sv = modSrcOf(M, R.src, T, wmT0_[k], wmLen_[k] > 0 ? wmLen_[k] : .5f, wmVel_[k] > 0 ? wmVel_[k] : .8f, wmRnd_[k], P_.bpm, brisModT0_) * R.amt;
            if (R.x != ModSet::XNONE) { x[(int)R.x] += sv; xAny = true; continue; }
            if (R.dst[0] != 'w' || R.dst[1] != ':') continue;
            int j = 0; while (j < nk && std::strcmp(keys[j], R.dst + 2)) ++j;
            if (j == nk) { if (nk >= 24) continue; std::snprintf(keys[nk], sizeof keys[nk], "%s", R.dst + 2); sum[nk++] = 0; }
            sum[j] += sv; }
        for (int j = 0; j < nk; ++j) w->setMod(keys[j], sum[j]);
    }
    w->endMods();
    w->post.on = xAny; w->post.cut = x[0]; w->post.res = x[1]; w->post.drv = x[2]; w->post.pan = x[3]; w->post.amp = x[4];
}

void Seq3::play() { if (playing_) { stop(); return; } arrFresh_ = true; arrR_ = arrW_; for (auto& m : marks_) m = {-1, -1}; playing_ = true; step_ = 0; gstep_ = 0; bar_ = 0; songStart_ = true; nextT_ = (double)frame_ / sr_ + preroll_; preroll_ = .06;
    brisModT0_ = nextT_ - .01;   // web MOD_T0 on the engine clock
    for (int k = 0; k < kMel; ++k) { const double lead = (nextT_ - (double)frame_ / sr_) - .01; mel_[k].modT0 = mel_[k].now() + lead; stx_[k].modT0 = stx_[k].now() + lead; msx_[k].modT0 = msx_[k].now() + lead; }   // web MOD_T0 = play + .05 (first step + .06), in each track's own clock
    for (int q = 0; q < kTracks; ++q) { mapN_[q] = 0; mapW_[q] = 0; }   // (v538) the drum maps start again
    nextF_ = (long long)std::llround(nextT_ * sr_); playF0_ = nextF_; outPush({nextF_, 2}); }
void Seq3::stop() { stm_.stop((double)frame_ / sr_); stxFx_.clear(); if (P_.stx.eng) stxBus_.kill((double)frame_ / sr_); stxBus_.stopAtm((double)frame_ / sr_);   // (v358) the bed stops whatever the Starter's state clipPlay_.fill(-1); clipLp_ = clipStx_ = false; clipActive_ = false; clipQ_ = ClipQ{};
    knobR_ = knobW_; arrR_ = arrW_; if (arrActive_) { arrActive_ = false; arrIdx_ = -1; applyParams(); } if (playing_) outPush({frame_, 3}); killLoops(-1); playing_ = false; curStep_ = -1; audible_ = -1; for (auto& m : marks_) m = {-1, -1}; if (queued_ >= 0) { P_.pat = queued_; queued_ = -1; } }

// ---------------------------------------------------------------- pump (duckAt)
void Seq3::duckAt(WebParam& g, double t, float a, float base) {
    const float dip = std::min(1.f, std::pow(a, .7f)), floor = dip >= .999f ? 0.f : std::max(0.f, 1 - dip), over = std::max(0.f, a - 1);
    const float hold = .02f + std::min(a, 1.f) * .13f + over * .3f, rel = .04f + std::min(a, 1.f) * .2f + over * 1.1f;
    g.cancelAndHold(t); g.linearRampToValueAtTime(floor * base, t + .004); g.setValueAtTime(floor * base, t + .004 + hold); g.setTargetAtTime(base, t + .004 + hold, rel / 3);
}
void Seq3::pumpHit(int b, double t) {   // web pumpHit: classic duck when shape and release are untouched, else the shaped curve
    const float a = pumpAmount(P_, b); if (a <= 0) return; pumpLast_[b] = t; const PumpParams& c = P_.bus[b].pump;
    if (c.shape < 0 && c.rel < 0) { duckAt(b == 1 ? duck_ : b == 2 ? lpDuck_ : orDuck_, t, a, 1); return; }
    const float fl = 1 - std::pow(std::min(1.f, a), .7f), sh = c.shape < 0 ? .5f : c.shape;
    (void)sh; penv_[b].push(t, fl, pumpRelease(P_, b), pumpExponent(P_, b));
}
void Seq3::pump(double t) {
    for (int i = 1; i < kTracks; ++i) { const float a = P_.tfx[i].pump; if (a > 0) duckAt(strips_[i].pg, t, a, 1); }
    for (int b = 1; b < kBuses; ++b) if (P_.bus[b].pump.src == 0) pumpHit(b, t);
}

// ---------------------------------------------------------------- sequencer (port of schedule())
void Seq3::trigger(int i, long long f, float vel, int note, float ls, int glide) {
    if (i >= 0 && i < kTracks) { hitT_[i][1] = hitT_[i][0]; hitV_[i][1] = hitV_[i][0]; hitT_[i][0] = (double)f / sr_; hitV_[i][0] = std::max(0.f, std::min(1.f, vel)); }   // (v535) links: the hits
    // (v528) motion (motion.hpp, web 109 trigger0 + 256zzf): a sequenced hit of a channel with motion gets its own pitch, sweep, length,
    // tone, level and a little lateness. Live notes (the keys, the pads) play as they are.
    MotionHit mh; bool mo = false;
    if (!liveCall_ && i >= 0 && i < kTracks && P_.moT[i].on()) { mo = true; mh = moHit(P_.moT[i], gstep_, [&] { return prob_.uni(); });
        f += (long long)std::llround(mh.dl * sr_); vel *= mh.lv; if (isMelT(i)) ls = (ls > 0 ? ls : 1.f) * mh.lsMul; }
    if (!liveCall_ && i >= 0 && i < kTracks && isDrumT(i) && P_.dmap[i].n > 0) { const MapHit mp = mapHit(P_.dmap[i], mapN_[i]++, mapW_[i]); if (!mo) { mo = true; mh = MotionHit{}; } mh.st += mp.st; mh.dc += mp.dc; mh.tn += mp.tn; }   // (v538) the drum map (web 256zzj)
    auto cl01 = [](float x) { return std::max(0.f, std::min(1.f, x)); };
    if (!liveCall_) { outPush({f, 0, i, note, vel, (float)(stepDur() * (ls > 0 ? ls : 1))}); if (plug_) plug_->note(f, i, isMelT(i) ? (int)std::lround(note + P_.params[i].tune) : 36 + i, vel, (float)std::max(.03, stepDur() * (ls > 0 ? ls : 1) * .9)); }   // (v511) and to a PLUG module that takes this track's notes (as the browser's 256zw: a drum track is note 36 + its number, off at 90 % of the length)
    if (i == T_KICK && !isMuted(i)) stm_.kick((double)f / sr_, nowT_);   // web 207: the kick ducks Stämmor
    if (isDrumT(i)) {   // drums are built at schedule time (like the web), so a later closed hat can choke a scheduled open hat
        if (i == T_KICK && isMuted(i)) return;
        if (isDunk(i)) {   // DUNK: the channel named in S.dk ('dk:<channel>') plays into this track's strip
            const TrackParams& tp = P_.params[i]; dunk::TrackMod tm{tp.tune + stepPt_, tp.decay, tp.tone};
            if (mo) { tm.tune += mh.st; tm.decay = cl01(tm.decay + mh.dc); tm.tone = cl01(tm.tone + mh.tn); tm.sweep = mh.sw; tm.swTau = mh.tau; }
            dunk_.trigger(dunkCh(i), (int)std::max(0LL, f - frame_), vel, tm, i);
            if (i == T_KICK) pump((double)f / sr_);
            return;
        }
        if (i == T_HAT) for (auto& v : svox_) if (v.active && v.track == T_OHAT && !v.choked) { v.choked = true; v.chokeAt = f; }   // web hatChoke
        if (P_.ck[i]) {   // (v377) web 220 ckOut: the new hit cuts what still rings on the choking drum tracks (a chopped track's parts cut each other)
            for (auto& v : svox_) if (v.active && !v.choked && v.start < f && v.track >= 0 && v.track < kTracks && P_.ck[v.track] == P_.ck[i]) { v.choked = true; v.chokeAt = f; }
            for (int j = 0; j < kTracks; ++j) if (P_.ck[j] == P_.ck[i] && isDrumT(j) && !dsmp_[j] && !isDunk(j)) drums_[j].chokeAllAt(f);
        }
        if (dsmp_[i]) { const TrackParams keep = P_.params[i];
            if (mo) { TrackParams& q = P_.params[i]; q.tune += mh.st; q.decay = cl01(q.decay + mh.dc); q.tone = cl01(q.tone + mh.tn); }
            startSample(i, f, vel, note >= 1000 ? note - 1000 : 0); P_.params[i] = keep; }
        else { const DrumParams keep = drums_[i].params; drums_[i].params.tune = keep.tune + stepPt_;
            if (mo) { DrumParams& q = drums_[i].params; q.tune += mh.st; q.decay = cl01(q.decay + mh.dc); q.tone = cl01(q.tone + mh.tn); }
            drums_[i].triggerAt(vel, f); drums_[i].params = keep; }
        if (i == T_KICK) pump((double)f / sr_);
        return;
    }
    if (evq_.size() < 1024) { Ev e{f, i, vel, note, ls, glide}; if (mo) { e.mo = true; e.moC = mh.ct; e.moSw = mh.sw; e.moTau = mh.tau; } evq_.push_back(e); }
}

void Seq3::scheduleStep(long long) {
    bool arrPlays = false;
    if (step_ == 0) { arrPlays = clipBar() || arrStep(nextT_); if (!playing_) return; }
    if (step_ == 0 && !arrPlays) {
        if (P_.song && std::any_of(P_.chain.begin(), P_.chain.end(), [](int v) { return v >= 0; })) {
            auto first = [&] { for (int k = 0; k < 8; ++k) if (P_.chain[k] >= 0) return k; return -1; };
            auto next = [&](int i) { for (int k = 1; k <= 8; ++k) { int j = ((i < 0 ? -1 : i) + k + 8) % 8; if (P_.chain[j] >= 0) return j; } return first(); };
            chainIdx_ = songStart_ ? first() : next(chainIdx_); songStart_ = false; P_.pat = P_.chain[chainIdx_]; queued_ = -1;
        } else if (queued_ >= 0) { P_.pat = queued_; queued_ = -1; }
    }
    if (step_ == 0 && (!arrPlays || (clipActive_ ? clipLp_ : arrLp_))) {   // web loopsBar(t, bar): every N bars each loop restarts on the downbeat (not in a section with loops off)
        const long long f0 = (long long)std::llround(nextT_ * sr_);
        for (int k = 0; k < 4; ++k) {
            const LoopRt& R = loopRt_[k]; const LoopSlot& o = P_.loops[k];
            if (!R.s || !o.on) continue; const int bars = std::max(1, R.bars); if (bar_ % bars) continue;
            startLoop(k, R.s, f0, bars * 240.0 / P_.bpm, P_.bpm / std::max(1.f, R.srcBpm), o.vol * R.norm * .8f);
        }
    }
    Noise& prob = prob_;
    const int ps = step_; const double sd = stepDur() / tapeRate_;   // (v386) half time (idea's half pad, web tapeRate .5): the steps take twice as long
    outPush({(long long)std::llround(nextT_ * sr_), 1, -1, ps, 0, (float)sd});   // MIDI clock: 6 ticks per step
    for (int b = 1; b < kBuses; ++b) { const PumpParams& c = P_.bus[b].pump; if (c.src == 1 && step_ % std::max(1, c.rate) == 0) pumpHit(b, nextT_); }   // web beatPump
    // (v381) web 110 swOff: classic swing, only the 16ths between the 8ths move; a note between them moves in proportion
    const double swD = P_.master.swing * .66;
    auto swOff = [swD](double x) { if (swD <= 0) return 0.0; double ph = std::fmod(x, 2.0); if (ph < 0) ph += 2; return ph <= 1 ? ph * swD : (2 - ph) * swD; };
    const double t = nextT_ + swOff(ps) * sd;
    // BLONDA GLITCH written fills (web gxFill, S.gfx[pattern]): a block starting on this step, unless pads are held
    if (!heldPads_ && P_.pat >= 0 && P_.pat < kPatterns) for (const auto& g : P_.gfx[P_.pat]) if (g.s == ps) {
        const int vi = g.v >= 0 ? g.v : P_.glitchPar[g.fx]; float sl, p; glitchArgs(g.fx, vi, g.sl > 0 ? g.sl : .5f, sl, p);
        glitch_.queue(g.fx, (long long)std::llround(nextT_ * sr_), (long long)std::llround(g.len * sd * sr_), (int)std::lround(sl * sd * sr_), p); }
    // BLONDA GLITCH auto: on the 8ths, a random effect from the chosen ones, 1–4 steps long, now and then
    if (!heldPads_ && P_.glitchAmt > 0 && P_.glitchMask && ps % 2 == 0) {
        const long long fs = (long long)std::llround(nextT_ * sr_);
        if (!glitch_.busy(fs) && prob_.uni() < P_.glitchAmt * .4f) {
            int pick[7], np = 0; for (int b = 0; b < 7; ++b) if (P_.glitchMask & (1 << b)) pick[np++] = b + 1;
            const int fx = pick[std::min(np - 1, (int)(prob_.uni() * np))];
            static const int kLen[4] = {1, 2, 2, 4}; static const double kSl[3] = {1, .5, .25};
            const int ls = kLen[std::min(3, (int)(prob_.uni() * 4))]; const double sl = kSl[std::min(2, (int)(prob_.uni() * 3))];
            glitch_.queue(fx, fs, (long long)std::llround(ls * sd * sr_), (int)std::lround(sl * sd * sr_));
        }
    }
    const int pat0 = std::min(3, std::max(0, P_.pat));
    for (int i = 0; i < kTracks; ++i) {
        const int L = trkLen(i), q = L < 16 ? gstep_ % L : ps;
        if (!trkOn(i)) continue;
        const int pat = clipActive_ ? clipPlay_[i] : pat0; if (pat < 0 || pat >= kPatterns) continue;   // clips: each track its own pattern (web CLIPP)
        if (isMelT(i)) {
            const int k = melK(i); const auto& RR = P_.roll[pat][k];
            // glide targets: notes pointed to by an earlier note's g
            std::array<bool, 256> tg{}; for (const auto& m : RR) if (m.g >= 0 && m.g < (int)RR.size() && RR[m.g].s > m.s && m.g < 256) tg[m.g] = true;
            const Cell& cl = P_.cells[pat][i][q]; const bool pass = prob.uni() < cl.p; const int rr = cl.r > 0 ? cl.r : 1;
            for (size_t ni = 0; ni < RR.size(); ++ni) {
                const RollNote& nt = RR[ni];
                if (!pass || (int)std::floor(nt.s + 1e-6) != q || (ni < 256 && tg[ni])) continue;
                const double fq = nt.s - q, tt = std::max(nowT_, nextT_ + (fq + swOff(ps + fq)) * sd + cl.o * sd);   // nudge moves the whole step; (v381) an offset note swings in proportion
                Glide G; G.n = 0; float end = nt.s + nt.l; const RollNote* cur = &nt; int guard = 0;
                while (cur->g >= 0 && guard++ < 16) { const RollNote& nx = RR[cur->g]; if (nx.s <= cur->s) break; if (G.n < 16) { G.at[G.n] = nx.s - nt.s; G.note[G.n] = nx.n; ++G.n; } end = nx.s + nx.l; cur = &nx; }
                if (rr > 1 && G.n == 0) {
                    for (int r = 0; r < rr; ++r) trigger(i, (long long)std::llround((tt + r * sd / rr) * sr_), nt.v * (r ? .82f : 1.f), nt.n, nt.l / rr, -1);
                } else {
                    int gi = -1;
                    if (G.n) { G.sd = (float)sd; G.n0 = nt.n; G.gt = (P_.inst[k] == "acid") ? .02f + P_.engT[k].acid.st * .28f : P_.glideT; gi = glideN_ % (int)glides_.size(); glides_[gi] = G; ++glideN_; }
                    const double a = ps + fq, b = a + (end - nt.s);   // (v381) the note ends where the swing puts its end
                    trigger(i, (long long)std::llround(tt * sr_), nt.v, nt.n, (float)std::max(.01, b + swOff(b) - a - swOff(a)), gi);
                }
            }
            continue;
        }
        const Cell& st = P_.cells[pat][i][q];
        if (st.v && prob.uni() < st.p) {
            const float vel = st.vel >= 0 ? st.vel : (st.v == 2 ? 1.f : .72f); const int rr = st.r > 0 ? st.r : 1;
            const double tn = std::max(nowT_, t + st.o * sd);   // nudged steps: early or late by a share of a step
            const int nn = isDrumT(i) ? 1000 + (st.c >= 0 ? st.c : q) : st.n;   // drums: which chop slice (the step's own number unless it picked one)
            stepPt_ = isDrumT(i) ? st.pt : 0.f;   // (v415) web SFX.pt: the step's pitch goes on the drum's tune
            for (int r = 0; r < rr; ++r) trigger(i, (long long)std::llround((tn + r * sd / rr) * sr_), vel * (r ? .8f : 1.f), nn, 1, -1);
            // DUNK fills (Microtonic): a roll of FillRate hits inside the step
            if (isDunk(i) && P_.dunkFillRate > 0 && pat < kPatterns) { const int c = dunkCh(i); if (c >= 0 && c < 8 && P_.dunkFill[pat][c][q]) { const double gap = sd / std::max(1.f, P_.dunkFillRate); float v = vel;
                for (int k = 1; k * gap < sd - 1e-4; ++k) { v *= .8f; trigger(i, (long long)std::llround((tn + k * gap) * sr_), v, nn, 1, -1); } } }
            stepPt_ = 0;
        }
    }
    if (P_.chp.any && chpSmp_) {   // (v482) the chop module (web chpStep): step = the global 16th mod its length, swing on the odd steps
        const double to = std::max(nowT_, nextT_ + ((gstep_ % 2) ? P_.master.swing * sd * .66 : 0.0)); const int L = P_.chp.len;
        const Project::ChopStep& s = P_.chp.st[(int)(((gstep_ % L) + L) % L)];
        if (s.p >= 0) startChop(std::max(frame_, (long long)std::llround(to * sr_)), s.v == 2 ? 1.f : .72f, s.p, s.t, s.r);
    }
    if (P_.orb.any || P_.orb.fe > 0 || P_.orb.fh) {   // Orbit (web orbStep / orbHits): each ring on the 16ths, step = global step mod its length, swing on the odd global steps
        const double to = std::max(nowT_, nextT_ + ((gstep_ % 2) ? P_.master.swing * sd * .66 : 0.0)); const int dl = (int)std::max(0LL, (long long)std::llround(to * sr_) - frame_);
        const long long g = gstep_, q = ((g % 16) + 16) % 16, bar = (g - q) / 16;
        const bool fill = P_.orb.fh || (P_.orb.fe > 0 && (bar + 1) % P_.orb.fe == 0 && q >= 12);
        // (v528) each Orbit sound's motion (S.mo.o<c>), as web 233b orbStep
        auto orbHit = [&](int c, int d, float v) { if (!P_.moO[c].on()) { dunk_.trigger(c, d, v, dunk::TrackMod{}, kOrbT); return; }
            const MotionHit h = moHit(P_.moO[c], gstep_, [&] { return prob_.uni(); }); dunk::TrackMod tm; tm.tune = h.st;
            tm.decay = std::max(0.f, std::min(1.f, .45f + h.dc)); tm.tone = std::max(0.f, std::min(1.f, .5f + h.tn)); tm.sweep = h.sw; tm.swTau = h.tau;
            dunk_.trigger(c, d + (int)std::lround(h.dl * sr_), v * h.lv, tm, kOrbT); };
        if (!fill) { for (int c = 0; c < 8; ++c) { const int L = P_.orb.l[c], v = P_.orb.s[c][(int)(((g % L) + L) % L)]; if (v) orbHit(c, dl, v == 2 ? 1.f : .72f); } }
        else {   // (v350) a fill: kick on the beat, a snare roll that grows (two hits on the last 16th), toms in the middle, clap and open hat on the last; hats, perc and rim keep their rings
            const int p = (int)(((g % 4) + 4) % 4); const float u = p / 3.f; const int half = (int)std::llround(sd * .5 * sr_);
            for (int c : {3, 5, 7}) { const int L = P_.orb.l[c], v = P_.orb.s[c][(int)(((g % L) + L) % L)]; if (v) orbHit(c, dl, v == 2 ? 1.f : .72f); }
            if (p == 0) orbHit(0, dl, 1.f);
            orbHit(1, dl, .45f + .5f * u); if (p == 3) orbHit(1, dl + half, 1.f);
            if (p == 1 || p == 2) orbHit(6, dl, .7f + .2f * u);
            if (p == 3) { orbHit(2, dl, 1.f); orbHit(4, dl, .8f); }
        }
    }
    stm_.tick(nextT_, gstep_, nowT_);   // Stämmor: a new chord on every chord boundary (web beatPump → tick, the step's time before swing)
    const bool stxHere = clipActive_ ? clipStx_ : arrActive_ ? arrStx_ : true;   // web stxTick: an arrangement section or the clip grid can leave the Starter out
    if (stxAny_ && stxHere) stxBus_.tick(t, gstep_, sd);   // the Starter's echo time, bar reset and beat pump
    if (P_.stx.eng && P_.stx.on && stxHere) stxFx_.tick(std::max(nowT_, t), gstep_, sd, P_.stx.fx);   // the Starter's fx written into the loop, on the synth bus
    if ((P_.pat >= 0 && P_.pat < kPatterns && !P_.motP[P_.pat].empty()) || (P_.stx.on && !P_.motX.empty()))   // recorded knob moves: four times a step
        for (int q = 0; q < 4; ++q) { if (knobW_ - knobR_ >= (int)knobQ_.size()) break; knobQ_[knobW_++ & 63] = {(long long)std::llround((t + q * sd / 4) * sr_), P_.pat, ps * 4 + q, (int)(((gstep_ % 64) + 64) % 64) * 4 + q}; }
    curStep_ = ps; marks_[markW_++ & 31] = {(long long)std::llround(nextT_ * sr_), ps}; nextT_ += sd; step_ = (step_ + 1) % 16; ++gstep_; if (step_ == 0) ++bar_;
}

void Seq3::schedule(long long blockStart) {
    // like the web scheduler: everything that starts within the next 120 ms is scheduled now
    const double now = (double)blockStart / sr_; nowT_ = now;
    while (playing_ && nextT_ < now + .12) scheduleStep(blockStart);
}

void Seq3::dispatch(long long blockStart, int frames) {
    const long long blockEnd = blockStart + frames;
    for (size_t e = 0; e < evq_.size();) {
        const Ev ev = evq_[e];
        if (ev.f >= blockEnd) { ++e; continue; }
        const int off = (int)std::max(0LL, ev.f - blockStart);
        const int i = ev.track; const double t = (double)(blockStart + off) / sr_;
        (void)t;
        {
            const int k = melK(i); const float len = (float)(60.0 / P_.bpm / 4.0 * (ev.ls > 0 ? ev.ls : 1));
            int iv[6]; int n = 0;
            const bool single = (k == 1 && P_.chordKeys == 0) || (k == 3 && P_.chordPad == 0);
            if (single || k == 0 || k == 2 || k >= 4) { iv[0] = 0; n = 1; }
            else if (k == 1) { const int v[5] = {0, 3, 7, 10, 14}; for (int x = 0; x < 5; ++x) iv[x] = v[x]; n = 5; }
            else { const auto& sc = SCALE(); const int idx = scaleIndex(sc, ev.note);
                   if (idx < 0 || idx + 6 >= (int)sc.size()) { iv[0] = 0; iv[1] = 7; iv[2] = 10; iv[3] = 15; }
                   else { iv[0] = 0; iv[1] = sc[idx + 2] - ev.note; iv[2] = sc[idx + 4] - ev.note; iv[3] = sc[idx + 6] - ev.note; } n = 4; }
            if (P_.inst[k] == "midi") {   // (v517) the MIDI synth: silent here (the page sends the notes to MIDI out; trigger() already gave them to a PLUG module)
            } else if (P_.inst[k] == "wave") {   // BLONDA WAVE: like the motor, note on now and off after the note length
                const long long f0 = blockStart + off, f1 = f0 + std::max<long long>(1, (long long)std::llround(len * sr_));
                const int tr = (int)std::lround(P_.params[melT(k)].tune);
                for (int x = 0; x < n; ++x) { const int nn = std::max(0, std::min(127, ev.note + iv[x] + tr)); const uint32_t g = ++wavGen_[k][nn];
                    waveEvent(k, f0, nn, ev.vel, true, 0, len); waveEvent(k, f1, nn, 0, false, g); }
            } else if (P_.inst[k] == "bris6") {   // BLONDA motor: note on now, note off after the note length (a newer hit of the same note wins)
                const long long f0 = blockStart + off, f1 = f0 + std::max<long long>(1, (long long)std::llround(len * sr_));
                const int tr = (int)std::lround(P_.params[melT(k)].tune);
                for (int x = 0; x < n; ++x) { const int nn = std::max(0, std::min(127, ev.note + iv[x] + tr)); const uint32_t g = ++motGen_[k][nn];
                    motorEvent(k, f0, nn, ev.vel, true); motorEvent(k, f1, nn, 0, false, g); }
            } else if (P_.inst[k] == "bris") {
                Bris& B = bris_[k]; BrisParams mp; float mr = 0; const bool md = brisMod(k, ev.vel, len, blockStart + off, mp, &mr);
                const float vm = md ? mp.vmode : B.params.vmode; int nn = vm > .5f && vm < 1.5f ? 1 : n;
                float gIv = 0, gT = 0; bool cut = false; brisVoiceMode(k, ev.note, len, (double)(blockStart + off) / sr_, nn, gIv, gT, cut);   // (v452) the voice row
                if (ev.mo) B.sweepAt(ev.moC, ev.moSw, ev.moTau);   // (v528) motion
                for (int x = 0; x < nn; ++x) B.noteOn(ev.note + iv[x], ev.vel, off, nn, len, ev.glide >= 0 ? &glides_[ev.glide] : nullptr, md ? &mp : nullptr, mr, gIv, gT, cut && x == 0);
            } else if (stxOn_[k]) stx_[k].trigger(ev.vel, ev.note, len, iv, n, off, ev.glide >= 0 ? &glides_[ev.glide] : nullptr);   // Simple / Sampler: the Starter's engine
            else if (msxOn_[k]) msx_[k].trigger(ev.vel, ev.note, len, iv, n, off);    // Sample+
            else { if (ev.mo) mel_[k].sweepAt(off, ev.moC, ev.moSw, ev.moTau);   // (v528) motion
                mel_[k].trigger(ev.vel, ev.note, len, iv, n, off, ev.glide >= 0 ? &glides_[ev.glide] : nullptr); }
        }
        evq_.erase(evq_.begin() + e);
    }
}

void Seq3::releaseHeld(int k, bool) {
    const int t = melT(k); if (t < 0 || t >= kTracks || held_[t].none()) return;
    for (int n = 0; n < 128; ++n) if (held_[t].test(n)) liveNote(t, n, 0.f, false);
    held_[t].reset();
}

void Seq3::liveNote(int track, int note, float vel, bool on) {
    if (track >= 0 && track < kTracks && note >= 0 && note < 128 && isMelT(track)) { if (on) held_[track].set(note); else held_[track].reset(note); }
    if (!isMelT(track)) { if (track < 0 || track >= kTracks) return;
        if (on) { liveCall_ = true; liveKey_ = note >= 1000 ? note : 1000; trigger(track, liveF_ >= 0 ? liveF_ : frame_, vel, liveKey_, 1, -1); liveCall_ = false; liveKey_ = -1; }   // note 1000 + k: chop slice k
        else {   // (v383) hold mode (the page sends a note-off only then): the pad's sound stops when the pad is let go, with a short fade
            const long long fo = liveF_ >= 0 ? liveF_ : frame_; const int key = note >= 1000 ? note : 1000;
            for (auto& v : svox_) if (v.active && !v.choked && v.track == track && v.liveKey == key && v.start <= fo) { if (v.env) { if (v.relAt < 0) v.relAt = fo; } else { v.choked = true; v.chokeAt = fo; } }
        }
        return; }
    const int k = melK(track);
    if (P_.inst[k] == "midi") return;   // (v517) the MIDI synth makes no sound: the page sends its notes to MIDI out, the host to a PLUG module
    if (P_.inst[k] == "bris") {   // (v449) a live note gets the modulation too (held: the rows' env sustains until it is let go)
        if (on) { BrisParams mp; float mr = 0; const long long lf = liveF_ >= 0 ? liveF_ : frame_; const bool md = brisMod(k, vel, 8.f, lf, mp, &mr); int nn = 1; float gIv = 0, gT = 0; bool cut = false; brisVoiceMode(k, note, .2f, (double)lf / sr_, nn, gIv, gT, cut);
            bris_[k].noteOn(note, vel, 0, 1, 0.f, nullptr, md ? &mp : nullptr, mr, gIv, gT, cut); }
        else bris_[k].noteOff(note, 0); return; }
    if (P_.inst[k] == "wave") { const int nn = std::max(0, std::min(127, note + (int)std::lround(P_.params[melT(k)].tune))); if (on) { ++wavGen_[k][nn]; waveEvent(k, frame_, nn, vel, true); } else waveEvent(k, frame_, nn, 0, false, wavGen_[k][nn]); return; }
    if (P_.inst[k] == "bris6") { const int nn = std::max(0, std::min(127, note + (int)std::lround(P_.params[melT(k)].tune))); if (on) { ++motGen_[k][nn]; motorEvent(k, frame_, nn, vel, true); } else motorEvent(k, frame_, nn, 0, false, motGen_[k][nn]); return; }
    if (stxOn_[k]) { if (on) { const int iv[1] = {0}; stx_[k].trigger(vel, note, 120.f, iv, 1, 0, nullptr, note); } else stx_[k].releaseLive(note, 0); return; }   // (v347) held as long as the key, then its own release
    if (msxOn_[k]) { if (on) { const int iv[1] = {0}; msx_[k].trigger(vel, note, 120.f, iv, 1, 0, note); } else msx_[k].releaseLive(note, 0); return; }   // (v347) as long as the key
    // (v502) a held key sounds as long as it is held (up to a minute): the note used to be 24 steps long, so it stopped by itself after
    // about three seconds under the finger. Engines that die away by nature (Sub, Pluck) still do; the key's release ends the others.
    if (on) { const int iv[1] = {0}; mel_[k].trigger(vel, note, 60.f, iv, 1, 0, nullptr, true); }
    else {   // (v383) web 140 relTime: the engine's own release knob
        const std::string& in = P_.inst[k]; const TrackParams& tp = P_.params[melT(k)]; auto shT = [](float v, float mx) { return .0015f + v * v * mx; }; float rel = -1;
        if (in == "analog") rel = std::min(4.f, std::max(.02f, P_.synth[k].r * .75f));
        else if (in == "fm") rel = std::min(4.f, (.05f + P_.engT[k].fm.rel * 1.5f) * .75f);
        else if (in == "super") rel = std::min(6.f, (.1f + P_.engT[k].super_.release * 3.f) * (.45f + tp.decay * .7f) * .75f);
        else if (in == "strak") rel = std::min(6.f, (.15f + P_.engT[k].strak.release * P_.engT[k].strak.release * 5.f) * .86f);
        else if (in == "sh101") rel = std::min(6.f, std::max(.012f, shT(P_.engT[k].sh101.R, 10)));
        // (v504) the new release knobs, on a key let go (the fade is rel / 3; the envelopes use R / 4)
        else if (in == "sub") rel = adsrT(P_.engT[k].sub.rel) * .75f; else if (in == "chip") rel = std::max(.03f, adsrT(P_.engT[k].chip.rel) * .75f); else if (in == "pluck") rel = adsrT(P_.engT[k].pluck.rel) * .75f;
        else if (in == "acid") rel = adsrT(P_.engT[k].acid.aR) * .75f; else if (in == "grime") rel = adsrT(P_.engT[k].grime.aR) * .75f;
        else if (in == "mini") rel = std::max(.012f, P_.engT[k].mini.decSw ? shT(P_.engT[k].mini.aD, 10) : .012f);
        mel_[k].releaseLive(note, rel);
    }
}

void Seq3::processMb(int n) {
    MbRt& M = mb_;
    if (M.wet.v < 1e-6f && M.wet.target == 0.f) { for (int x = 0; x < n; ++x) { M.f1.next(); M.f2.next(); } return; }   // off: straight past (the bands' output is 0 there)
    float* lo[2] = {M.b[0][0].data(), M.b[0][1].data()}; float* mi[2] = {M.b[1][0].data(), M.b[1][1].data()}; float* hi[2] = {M.b[2][0].data(), M.b[2][1].data()};
    const float qd = 20.f * std::log10(.70710678f);
    for (int x = 0; x < n; ++x) {
        const float f1 = M.f1.next(), f2 = M.f2.next();
        if (std::fabs(f1 - M.l1) > 1e-2f) { designBQ(0, f1, qd, sr_, M.c1l); designBQ(1, f1, qd, sr_, M.c1h); M.l1 = f1; }
        if (std::fabs(f2 - M.l2) > 1e-2f) { designBQ(0, f2, qd, sr_, M.c2l); designBQ(1, f2, qd, sr_, M.c2h); designAP(f2, .70710678f, sr_, M.cap); M.l2 = f2; }
        for (int c = 0; c < 2; ++c) { const float v = (c ? busR_ : busL_)[x]; auto& z = M.z[c];
            float a = runBQ(M.c1l, z[0], v); a = runBQ(M.c1l, z[1], a); a = runBQ(M.cap, z[2], a);   // low: LP f1 x2, allpass f2
            float h = runBQ(M.c1h, z[3], v); h = runBQ(M.c1h, z[4], h);                                // above f1
            float m = runBQ(M.c2l, z[5], h); m = runBQ(M.c2l, z[6], m);                                // mid: LP f2 x2
            float t = runBQ(M.c2h, z[7], h); t = runBQ(M.c2h, z[8], t);                                // high: HP f2 x2
            lo[c][x] = a; mi[c][x] = m; hi[c][x] = t; }
    }
    M.cp[0].process(lo[0], lo[1], n); M.cp[1].process(mi[0], mi[1], n); M.cp[2].process(hi[0], hi[1], n);
    for (int x = 0; x < n; ++x) { const float d = M.dry.next(), w = M.wet.next(), g0 = M.mk[0].next(), g1 = M.mk[1].next(), g2 = M.mk[2].next();
        busL_[x] = busL_[x] * d + (lo[0][x] * g0 + mi[0][x] * g1 + hi[0][x] * g2) * w; busR_[x] = busR_[x] * d + (lo[1][x] * g0 + mi[1][x] * g1 + hi[1][x] * g2) * w; }
}
// the page's modulation wrapper for bris: rows on bris's own knobs are read when the note starts (a copy of S.eng.bris)
// (v452) the synth screen's voice row on Bris (web 105 melVoice around brisVoice): mono / legato one note (the chord collapses), the last
// note cut; a glide from the track's last note (legato: only when the notes touch; the glide knob sets the time)
void Seq3::brisVoiceMode(int k, int note, float len, double t, int& nn, float& iv, float& time, bool& cut) {
    const int m = P_.vmM[k]; const float gl = P_.vmGl[k]; iv = 0; time = 0; cut = false; if (!m && !(gl > 0)) return;
    VmsB& L = vmsB_[k]; const bool has = L.n >= 0, touch = has && t < L.end + .012 && t >= L.t, g = has && t > L.t && (m == 2 ? touch : t - L.t < 4);
    const float tm = gl > 0 ? .006f + gl * gl * 1.4f : m == 2 ? .045f : 0.f;
    if (g && tm > 0 && L.n != note) { iv = (float)(L.n - note); time = tm; }
    if (m) { nn = 1; cut = has; }
    L.t = t; L.end = t + (len > 0 ? len : .2f); L.n = note;
}
bool Seq3::brisMod(int k, float vel, float len, long long frame, BrisParams& out, float* rndOut) {
    const ModSet& M = P_.modsT[k]; if (!M.rowsAny) return false;   // (v526) the channel's own
    bool any = false; for (int q = 0; q < M.nrows; ++q) { const ModSet::Row& R = M.rows[q]; if (R.amt && R.x == ModSet::XNONE && !R.pitch) any = true; }
    if (!any) return false;
    out = P_.brisT[k]; const double t = (double)frame / sr_; const float rnd = brisRng_.uni() * 2 - 1, nl = std::max(.05f, len); if (rndOut) *rndOut = rnd;
    auto field = [](BrisParams& o, const char* d) -> float* {
#define BF(f) if (!std::strcmp(d, #f)) return &o.f;
        BF(wave) BF(pw) BF(det) BF(sub) BF(noise) BF(glide) BF(drift) BF(cut) BF(res) BF(fenv) BF(kt) BF(fvel) BF(fA) BF(fD) BF(fS) BF(fR) BF(aA) BF(aD) BF(aS) BF(aR)
        BF(lfoW) BF(lfoR) BF(lfoSync) BF(lfoDest) BF(lfoAmt) BF(cho) BF(choMix) BF(dly) BF(dlyT) BF(dlyFb) BF(vmode) BF(vol)
#undef BF
        return nullptr; };
    for (int q = 0; q < M.nrows; ++q) { const ModSet::Row& R = M.rows[q]; if (!R.amt || R.x != ModSet::XNONE || R.pitch) continue; float* f = field(out, R.dst); if (!f) continue;
        float x = std::max(0.f, std::min(R.max, *f + R.amt * modSrcOf(M, R.src, t, t, nl, vel, rnd, P_.bpm, brisModT0_) * R.max)); if (R.step > 0) x = std::round(x / R.step) * R.step; *f = x; }
    return true;
}
void Seq3::swapRacks(std::array<FxRack*, kRacks>& r) {
    for (int t = 0; t < kRacks; ++t) if (r[t]) std::swap(rack_[t], r[t]);
    rackParams();
}
void Seq3::rackParams() {   // the project's knobs into the racks; a rack whose effects no longer match waits for its new rack
    for (int t = 0; t < kRacks; ++t) { FxRack* R = rack_[t]; if (!R) continue; const auto& E = P_.racks[t]; if ((int)E.size() != R->n) continue;
        bool same = true; for (int k = 0; k < R->n; ++k) same = same && R->fx[k]->type() == E[k].type; if (!same) continue;
        for (int k = 0; k < R->n; ++k) R->fx[k]->set(E[k], P_.bpm); }
}
void Seq3::liveNoteAt(int track, int note, float vel, bool on, long long f) {
    if (f <= frame_ || liveN_ >= (int)liveAt_.size()) { liveNote(track, note, vel, on); return; }   // already due (or the queue is full): now
    liveAt_[liveN_++] = LiveAt{f, track, note, vel, on};
}
void Seq3::liveDue(long long end) {   // the queued live notes that fall before `end`, in time order
    while (liveN_ > 0) {
        int b = -1; for (int i = 0; i < liveN_; ++i) if (liveAt_[i].f < end && (b < 0 || liveAt_[i].f < liveAt_[b].f)) b = i;
        if (b < 0) return;
        const LiveAt a = liveAt_[b]; liveAt_[b] = liveAt_[--liveN_];
        liveF_ = std::max(a.f, frame_); liveNote(a.tr, a.note, a.vel, a.on); liveF_ = -1;
    }
}

// (v512) PLUG: what the path of a slot's tracks adds before the PDC point, so its return lands with them. Every channel
// strip and every bus has a compressor with the web's 6 ms look-ahead, and a drive adds 112 frames (2x shaper). A send
// is tapped after its strip, so only its bus counts; a module that only plays a track's notes counts both (as that track's
// own synth would). (v516) A bus or the mix is tapped where it joins the mix, so it adds nothing.
int Seq3::plugPathLat(int k) const {
    if (!plug_) return 0;
    const PlugSlot& s = plug_->slot[k]; if (!s.live) return 0;
    const int la = std::min(1023, (int)(0.006f * sr_));
    auto busOf = [&](int i) { return isMelT(i) ? 1 : 0; };
    auto busLat = [&](int b) { return la + (bus_[b].driveOn ? 112 : 0); };
    if (s.anySend) { int m = 0; for (int i = 0; i < kTracks; ++i) if (s.sendB[i] > 0) m = std::max(m, busLat(busOf(i))); return m; }   // buses / the mix: 0
    const int t = s.fromB >= 0 && s.fromB < kTracks ? s.fromB : melT(0);
    return la + (strips_[t].driveOn ? 112 : 0) + busLat(busOf(t));
}

// ---------------------------------------------------------------- render
void Seq3::render(float* L, float* R, int frames) {
    while (frames > 0) {
        const int n = std::min(frames, 128);
        const long long b0 = frame_;
        if (plug_) plug_->blockStart(b0);   // (v511) PLUG: which slots run, what they tap (before the notes of this block)
        schedule(b0); liveDue(b0 + n); dispatch(b0, n); knobRun(b0 + n);
        linksBlock(b0, n);   // (v535) links: this block's knob, volume and pan values (after the hits of this block are known)
        while (arrR_ < arrW_ && arrQ_[arrR_ & 7].f < b0 + n) {   // a new section's mutes, on its first bar
            const int idx = arrQ_[arrR_++ & 7].idx; if (idx >= 0 && idx < (int)P_.arr.size()) arrMute_ = P_.arr[idx].m; applyParams(); }
        std::fill(std::begin(trkPk_), std::end(trkPk_), 0.f); std::fill(std::begin(trkAcc_), std::end(trkAcc_), 0.f);   // meters: this block
        if (taps_) {   // export: every tap grows by this block (zeros where nothing plays), so all stems stay sample-aligned
            tapAt_ = taps_->fx[0].size(); const size_t nz = tapAt_ + n;
            for (auto& t : taps_->trk) { t[0].resize(nz, 0.f); t[1].resize(nz, 0.f); } for (auto& t : taps_->bus) { t[0].resize(nz, 0.f); t[1].resize(nz, 0.f); } taps_->fx[0].resize(nz, 0.f); taps_->fx[1].resize(nz, 0.f); taps_->stm[0].resize(nz, 0.f); taps_->stm[1].resize(nz, 0.f); }
        // instruments into their channels
        for (int i = 0; i < kTracks; ++i) { std::memset(chL_[i].data(), 0, sizeof(float) * n); std::memset(chR_[i].data(), 0, sizeof(float) * n); }
        for (int i = 0; i < kTracks; ++i) if (isDrumT(i) && trkOn(i)) drums_[i].process(chL_[i].data(), n);
        for (int i = 0; i < kTracks; ++i) if (isDrumT(i) && (dsmp_[i] || sampleTail_[i])) std::memcpy(chR_[i].data(), chL_[i].data(), sizeof(float) * n);
        for (int i = 0; i < kTracks; ++i) if (isDrumT(i)) {
            if (isDunk(i)) { dunkTail_[i] = true; dunk_.renderTrack(i, chL_[i].data(), chR_[i].data(), n); }
            else if (dunkAud_[i] > b0) {   // an auditioned DUNK channel on a track that plays something else: the strip goes stereo
                if (!(dsmp_[i] || sampleTail_[i])) std::memcpy(chR_[i].data(), chL_[i].data(), sizeof(float) * n);
                dunk_.renderTrack(i, chL_[i].data(), chR_[i].data(), n); }
        }
        std::memset(audL_.data(), 0, sizeof(float) * n); std::memset(audR_.data(), 0, sizeof(float) * n);
        dunk_.renderTrack(kTracks, audL_.data(), audR_.data(), n);   // auditions past the tracks (into the dry mix with the preview)
        renderOrbit(n);   // Orbit's voices through its chain, added to the drum bus below
        dunk_.advance(n);
        renderSamples(b0, n);
        renderChop(n);   // (v482) the chop module's channel
        for (int k = 0; k < kMel; ++k) { const int t = melT(k); mel_[k].process(chL_[t].data(), chR_[t].data(), n);
            bris_[k].absT = (double)b0 / sr_; bris_[k].modT0 = brisModT0_; bris_[k].mod = P_.modsT[k].xOn ? &P_.modsT[k] : nullptr; bris_[k].rows = P_.modsT[k].rowsAny ? &P_.modsT[k] : nullptr;   // (v526) the channel's own   // (v449) rows inside the note   // web 187: the efter chain on every Bris voice
            bris_[k].process(chL_[t].data(), chR_[t].data(), n); if (stxOn_[k]) stx_[k].process(chL_[t].data(), chR_[t].data(), n); if (msxOn_[k]) msx_[k].process(chL_[t].data(), chR_[t].data(), n); }
        if (stxAny_) { std::memset(stxPL_.data(), 0, sizeof(float) * n); std::memset(stxPR_.data(), 0, sizeof(float) * n); std::memset(stxDL_.data(), 0, sizeof(float) * n); std::memset(stxDR_.data(), 0, sizeof(float) * n); }
        for (int k = 0; k < kMel; ++k) { renderMotor(k, b0, n, chL_[melT(k)].data(), chR_[melT(k)].data()); renderWave(k, b0, n, chL_[melT(k)].data(), chR_[melT(k)].data()); }
        std::memset(busL_.data(), 0, sizeof(float) * n); std::memset(busR_.data(), 0, sizeof(float) * n);
        std::memset(dInL_.data(), 0, sizeof(float) * n); std::memset(dInR_.data(), 0, sizeof(float) * n);
        std::memset(rInL_.data(), 0, sizeof(float) * n); std::memset(rInR_.data(), 0, sizeof(float) * n);
        std::memset(tmpL_.data(), 0, sizeof(float) * n); std::memset(tmpR_.data(), 0, sizeof(float) * n);
        for (int b = 0; b < kBuses; ++b) { BusRt& B = bus_[b]; std::memset(B.L.data(), 0, sizeof(float) * n); std::memset(B.R.data(), 0, sizeof(float) * n);
            float* g = gate_[b].data(); for (int x = 0; x < n; ++x) g[x] = B.gate.next(); }   // a muted bus mutes its sends too
        if (gxKeep_) for (auto& B : kb_) { std::memset(B.L.data(), 0, sizeof(float) * n); std::memset(B.R.data(), 0, sizeof(float) * n); B.gate.next(); }
        // channel strips
        for (int i = 0; i < kTracks; ++i) {
            if (!trkOn(i)) continue;   // a track not in use is silent (web trkOn): no strip work
            Strip& s = strips_[i]; float* cl = chL_[i].data(); float* cr = chR_[i].data();
            const bool pt = plug_ && plug_->tapping(i), pins = pt && plug_->inserted(i);   // (v512) a send to a PLUG module; an insert takes the track out of the mix
            const bool stereoSrc = (isMelT(i) && (P_.inst[melK(i)] == "pluck" || P_.inst[melK(i)] == "super" || P_.inst[melK(i)] == "strak" || P_.inst[melK(i)] == "bris" || P_.inst[melK(i)] == "bris6" || P_.inst[melK(i)] == "wave" || stxOn_[melK(i)] || (msxOn_[melK(i)] && (P_.msx[melK(i)].stereo || P_.mods[11].xOn)))) || (isDrumT(i) && (dsmp_[i] || sampleTail_[i] || isDunk(i) || dunkAud_[i] > b0));
            if (!stereoSrc) for (int x = 0; x < n; ++x) cr[x] = cl[x];
            const float kn = 1.f / std::tanh(s.driveK);
            for (int x = 0; x < n; ++x) {
                const float dpre = s.dpre.next(), dpost = s.dpost.next();
                for (int c = 0; c < 2; ++c) {
                    float v = (c ? cr : cl)[x] * dpre;
                    if (s.driveOn) {   // driveCurve(drive*1.6) on a 2x-oversampled WaveShaper (128-frame latency)
                        const float mid = .5f * (s.up[c] + v); s.up[c] = v; float y = s.dec[c].process(driveCurve(mid, s.driveK, kn), driveCurve(v, s.driveK, kn));
                        float* lb = s.lat.data() + c * 128; const float o = lb[s.li]; lb[s.li] = y; v = o;
                    }
                    (c ? cr : cl)[x] = v * dpost;
                }
                if (s.driveOn) s.li = s.li + 1 >= 112 ? 0 : s.li + 1;
                const float lf = s.lpf.next(), hf = s.hpf.next(), lq = s.lpq.next(), hq = s.hpq.next();
                if (std::fabs(lf - s.lastLp[0]) > 1e-3f || std::fabs(lq - s.lastLp[1]) > 1e-5f) { designBQ(0, lf, lq, sr_, s.lpc); s.lastLp[0] = lf; s.lastLp[1] = lq; }
                if (std::fabs(hf - s.lastHp[0]) > 1e-3f || std::fabs(hq - s.lastHp[1]) > 1e-5f) { designBQ(1, hf, hq, sr_, s.hpc); s.lastHp[0] = hf; s.lastHp[1] = hq; }
                for (int c = 0; c < 2; ++c) { float v = (c ? cr : cl)[x]; v = runBQ(s.lpc, &s.bq[c][0], v); v = runBQ(s.hpc, &s.bq[c][2], v); if (s.crushBits) v = crushCurve(v, s.crushBits); (c ? cr : cl)[x] = v; }
            }
            s.comp.process(cl, cr, n);
            FxRack* rk = rack_[1 + i]; const bool hasRack = rk && rk->n > 0;
            if (hasRack) { for (int x = 0; x < n; ++x) { const float m = s.mk.next(); cl[x] *= m; cr[x] *= m; } rk->process(cl, cr, n); }   // web: the rack sits between make-up gain and pump / fader
            for (int x = 0; x < n; ++x) {
                const double t = (double)(b0 + x) / sr_;
                const float bg = gate_[isMelT(i) ? 1 : 0][x];
                if (lkVolOn_[i]) lkVol_[i] += (lkVolT_[i] - lkVol_[i]) * .0052f; if (lkPanOn_[i]) lkPan_[i] += (lkPanT_[i] - lkPan_[i]) * .0052f;   // (v535) links (web setTargetAtTime .004)
                const float g = (hasRack ? 1.f : s.mk.next()) * s.pg.valueAt(t) * s.g.next() * (1 + lkVol_[i]), se = s.se.next() * bg, ss = s.ss.next() * bg, pan = std::max(-1.f, std::min(1.f, s.pan.next() + lkPan_[i]));
                float l = cl[x] * g, r = cr[x] * g;
                dInL_[x] += l * se; dInR_[x] += r * se; rInL_[x] += l * ss; rInR_[x] += r * ss;
                panStereo(l, r, pan);   // Chrome's per-track compressor always outputs stereo, so every panner sees two channels
                if (taps_) { taps_->trk[i][0][tapAt_ + x] = l; taps_->trk[i][1][tapAt_ + x] = r; }   // export: the track after its fader and pan
                { const float a = std::max(std::fabs(l), std::fabs(r)); if (a > trkPk_[i]) trkPk_[i] = a; trkAcc_[i] += .5f * (l * l + r * r); }   // meters
                if (pt) { plug_->tap(i, x, l, r); if (pins) continue; }   // (v511) PLUG: this track into a module's sound in (v512: summed sends; an insert: only through the module)
                if (gxKeep_ && P_.gxEx[i]) { BusRt& K = kb_[isMelT(i) ? 1 : 0]; K.L[x] += l; K.R[x] += r; }   // web: the strip's output into the bus copy
                if (isMelT(i) && stxOn_[melK(i)]) { if (stx_[melK(i)].routeP()) { stxPL_[x] += l; stxPR_[x] += r; } else { stxDL_[x] += l; stxDR_[x] += r; } continue; }   // into the Starter's shared chain
                BusRt& B = bus_[isMelT(i) ? 1 : 0]; B.L[x] += l; B.R[x] += r;
            }
        }
        if (stxAny_ && !(gxKeep_ && P_.gxExStx)) {
            std::memcpy(tmpL_.data(), bus_[1].L.data(), sizeof(float) * n); std::memcpy(tmpR_.data(), bus_[1].R.data(), sizeof(float) * n);
            stxBus_.process(stxPL_.data(), stxPR_.data(), stxDL_.data(), stxDR_.data(), bus_[1].L.data(), bus_[1].R.data(), n, (double)b0 / sr_);   // → the synth bus
            measureAdd(tmpL_.data(), tmpR_.data(), bus_[1].L.data(), bus_[1].R.data(), n, stxPo_, stxMo_);   // meters: what the Starter's chain added
        }
        else if (stxAny_) {   // the Starter kept out of the glitch: its output into the synth bus and its copy
            std::memset(tmpL_.data(), 0, sizeof(float) * n); std::memset(tmpR_.data(), 0, sizeof(float) * n);
            stxBus_.process(stxPL_.data(), stxPR_.data(), stxDL_.data(), stxDR_.data(), tmpL_.data(), tmpR_.data(), n, (double)b0 / sr_);
            for (int x = 0; x < n; ++x) { bus_[1].L[x] += tmpL_[x]; bus_[1].R[x] += tmpR_[x]; kb_[1].L[x] += tmpL_[x]; kb_[1].R[x] += tmpR_[x]; }
            {   // meters: the Starter's output (here on its own in tmp)
                float p = 0, q = 0; for (int x = 0; x < n; ++x) { p = std::max(p, std::max(std::fabs(tmpL_[x]), std::fabs(tmpR_[x]))); q += .5f * (tmpL_[x] * tmpL_[x] + tmpR_[x] * tmpR_[x]); }
                stxPo_ = p; stxMo_ += (q / n - stxMo_) * (1.f - std::exp(-(float)n / (.05f * sr_))); } }
        else { stxPo_ = 0; stxMo_ *= .9f; }
        for (int x = 0; x < n; ++x) { bus_[3].L[x] += orbL_[x]; bus_[3].R[x] += orbR_[x]; }   // Orbit → its own bus (web v345 A.buses.or.in)
        renderLoops(b0, n);   // web: loopBus -> loopar bus -> dry
        if (rack_[kLoopRack] && rack_[kLoopRack]->n > 0) {   // (v426) the loops' fx rack, between loopBus and the loop bus (web 118 loopOut -> rack -> loopPost)
            rack_[kLoopRack]->process(bus_[2].L.data(), bus_[2].R.data(), n);
            if (gxKeep_ && P_.gxExLp) { std::memcpy(kb_[2].L.data(), bus_[2].L.data(), sizeof(float) * n); std::memcpy(kb_[2].R.data(), bus_[2].R.data(), sizeof(float) * n); }   // the glitch's keep path taps loopPost
        }
        for (int x = 0; x < n; ++x) { bus_[2].L[x] += chpL_[x]; bus_[2].R[x] += chpR_[x]; if (gxKeep_ && P_.gxExLp) { kb_[2].L[x] += chpL_[x]; kb_[2].R[x] += chpR_[x]; } }   // (v482) the chop module joins the loops (web: CB.post → loopPost, after the loops' own rack)
        if (stxWasOn_ && !P_.stx.on) { stxFx_.clear(); if (P_.stx.eng) stxBus_.kill((double)b0 / sr_); } stxWasOn_ = P_.stx.on;   // web: turning the Starter off kills its fx
        if (P_.stx.eng) stxFx_.process(bus_[1].L.data(), bus_[1].R.data(), n, (long long)b0);   // web 181 busFx: filter → dip → the Starter's fx, at the synth bus input
        for (int b = 0; b < kBuses; ++b) processBus(b, n);
        if (gxKeep_) for (auto& B : kb_) runBus(B, n);
        // trummor + loopar -> dry; synth -> duck (pump) -> dry
        for (int b = 1; b < kBuses; ++b) penv_[b].prune((double)b0 / sr_);
        {   // meters: the tracks' mean square (~50 ms), the buses after their pump (as the web's B.an on pg)
            const float a = 1.f - std::exp(-(float)n / (.05f * sr_));
            for (int i = 0; i < kTracks; ++i) trkMs_[i] += (trkAcc_[i] / n - trkMs_[i]) * a;
            float pk[kBuses] = {}, ms[kBuses] = {};
            for (int x = 0; x < n; ++x) { const double t = (double)(b0 + x) / sr_; const float g[kBuses] = {1.f, penv_[1].at(t), lpDuck_.valueAt(t) * penv_[2].at(t), orDuck_.valueAt(t) * penv_[3].at(t)};
                for (int b = 0; b < kBuses; ++b) { const float l = bus_[b].L[x] * g[b], r = bus_[b].R[x] * g[b]; pk[b] = std::max(pk[b], std::max(std::fabs(l), std::fabs(r))); ms[b] += .5f * (l * l + r * r); } }
            for (int b = 0; b < kBuses; ++b) { busPo_[b] = pk[b]; busMo_[b] += (ms[b] / n - busMo_[b]) * a; }
        }
        if (taps_) for (int x = 0; x < n; ++x) { const double t = (double)(b0 + x) / sr_; const float p1 = duck_.valueAt(t) * penv_[1].at(t), dl = lpDuck_.valueAt(t) * penv_[2].at(t), dor = orDuck_.valueAt(t) * penv_[3].at(t);   // export: the buses after their pump (web pg); (v457) the synth bus with its classic duck too, as the mix has it
            taps_->bus[0][0][tapAt_ + x] = bus_[0].L[x]; taps_->bus[0][1][tapAt_ + x] = bus_[0].R[x];
            taps_->bus[1][0][tapAt_ + x] = bus_[1].L[x] * p1; taps_->bus[1][1][tapAt_ + x] = bus_[1].R[x] * p1;
            taps_->bus[2][0][tapAt_ + x] = bus_[2].L[x] * dl; taps_->bus[2][1][tapAt_ + x] = bus_[2].R[x] * dl;
            taps_->bus[3][0][tapAt_ + x] = bus_[3].L[x] * dor; taps_->bus[3][1][tapAt_ + x] = bus_[3].R[x] * dor; }
        for (int x = 0; x < n; ++x) { const double t = (double)(b0 + x) / sr_; const float d = duck_.valueAt(t) * penv_[1].at(t), dl = lpDuck_.valueAt(t) * penv_[2].at(t), dor = orDuck_.valueAt(t) * penv_[3].at(t);
            busL_[x] = bus_[0].L[x] + bus_[3].L[x] * dor + bus_[2].L[x] * dl + bus_[1].L[x] * d; busR_[x] = bus_[0].R[x] + bus_[3].R[x] * dor + bus_[2].R[x] * dl + bus_[1].R[x] * d;
            if (gxKeep_) { keepL_[x] = kb_[0].L[x] + kb_[2].L[x] * dl + kb_[1].L[x] * d; keepR_[x] = kb_[0].R[x] + kb_[2].R[x] * dl + kb_[1].R[x] * d; } }
        if (plug_) {   // (v516) PLUG: a bus sends to a module as it joins the mix (after its pump / duck); an insert takes it out of the mix
            bool bt[kBuses], bi[kBuses], anyB = false;
            for (int b = 0; b < kBuses; ++b) { bt[b] = plug_->tapping(kPlugTracks + b); bi[b] = bt[b] && plug_->inserted(kPlugTracks + b); anyB = anyB || bt[b]; }
            if (anyB) for (int x = 0; x < n; ++x) { const double t = (double)(b0 + x) / sr_; const float g[kBuses] = {1.f, duck_.valueAt(t) * penv_[1].at(t), lpDuck_.valueAt(t) * penv_[2].at(t), orDuck_.valueAt(t) * penv_[3].at(t)};
                for (int b = 0; b < kBuses; ++b) if (bt[b]) { const float l = bus_[b].L[x] * g[b], r = bus_[b].R[x] * g[b]; plug_->tap(kPlugTracks + b, x, l, r);
                    if (bi[b]) { busL_[x] -= l; busR_[x] -= r; if (gxKeep_ && b < 3) { keepL_[x] -= kb_[b].L[x] * g[b]; keepR_[x] -= kb_[b].R[x] * g[b]; } } } }
        }
        for (int x = 0; x < n; ++x) { busL_[x] += audL_[x]; busR_[x] += audR_[x]; }   // the library preview (web A.dry) and DUNK auditions past the tracks
        std::memcpy(tmpL_.data(), busL_.data(), sizeof(float) * n); std::memcpy(tmpR_.data(), busR_.data(), sizeof(float) * n);
        stm_.process(busL_.data(), busR_.data(), n, (double)b0 / sr_);   // Stämmor: its own bus into the dry mix (web mkBus(A.dry))
        measureAdd(tmpL_.data(), tmpR_.data(), busL_.data(), busR_.data(), n, stmPo_, stmMo_);   // meters: Stämmor's bus
        if (taps_) for (int x = 0; x < n; ++x) { taps_->stm[0][tapAt_ + x] = busL_[x] - tmpL_[x]; taps_->stm[1][tapAt_ + x] = busR_[x] - tmpR_[x]; }   // (v457) export: Stämmor's bus as its own stem
        // live throw (web: dry -> perf -> dIn + rIn)
        for (int x = 0; x < n; ++x) { const float g = perf_.next(); if (g > 1e-5f) { dInL_[x] += busL_[x] * g; dInR_[x] += busR_[x] * g; rInL_[x] += busL_[x] * g; rInR_[x] += busR_[x] * g; } }
        // echo: dIn -> delay -> bandpass 1800 -> feedback; return to bus
        const int DL = (int)dlL_.size();
        for (int x = 0; x < n; ++x) {
            const float dt = std::max(128.f, dlTime_.next() * sr_), fb = fb_.next(), ret = dRet_.next();
            float rp = (float)dlW_ - dt; while (rp < 0) rp += DL; const int i0 = (int)rp; const float fr = rp - i0; const int i1 = (i0 + 1) % DL;
            const float yl = runBQ(dToneC_, dToneZ_[0], dlL_[i0] + (dlL_[i1] - dlL_[i0]) * fr), yr = runBQ(dToneC_, dToneZ_[1], dlR_[i0] + (dlR_[i1] - dlR_[i0]) * fr);
            dlL_[dlW_] = dInL_[x] + yl * fb; dlR_[dlW_] = dInR_[x] + yr * fb; dlW_ = (dlW_ + 1) % DL;
            busL_[x] += yl * ret; busR_[x] += yr * ret;
            if (taps_) { taps_->fx[0][tapAt_ + x] += yl * ret; taps_->fx[1][tapAt_ + x] += yr * ret; }   // export: echo + space
        }
        // space: rIn -> HP 250 -> convolver -> return
        for (int x = 0; x < n; ++x) { rInL_[x] = runBQ(rHpC_, rHpZ_[0], rInL_[x]); rInR_[x] = runBQ(rHpC_, rHpZ_[1], rInR_[x]); }
        std::memset(tmpL_.data(), 0, sizeof(float) * n); std::memset(tmpR_.data(), 0, sizeof(float) * n);
        rev_->process(rInL_.data(), rInR_.data(), tmpL_.data(), tmpR_.data(), n);
        for (int x = 0; x < n; ++x) { const float g = rRet_.next(); busL_[x] += tmpL_[x] * g; busR_[x] += tmpR_[x] * g; if (taps_) { taps_->fx[0][tapAt_ + x] += tmpL_[x] * g; taps_->fx[1][tapAt_ + x] += tmpR_[x] * g; } }
        if (dbgInBus) for (int x = 0; x < n; ++x) { busL_[x] = dbgInPos + 1 < dbgInBus->size() ? (*dbgInBus)[dbgInPos] : 0.f; busR_[x] = dbgInPos + 1 < dbgInBus->size() ? (*dbgInBus)[dbgInPos + 1] : 0.f; dbgInPos += 2; }
        if (dbgBus) for (int x = 0; x < n; ++x) { dbgBus->push_back(busL_[x]); dbgBus->push_back(busR_[x]); }
        if (plug_) {   // (v516) PLUG: the mix point – all buses, echo and space, before beat repeat, glitch and the master (web A.bus)
            const bool mt = plug_->tapping(kPlugMix), mi = mt && plug_->inserted(kPlugMix);
            if (mt) for (int x = 0; x < n; ++x) plug_->tap(kPlugMix, x, busL_[x], busR_[x]);   // the whole mix into a module
            if (mi) { std::memset(busL_.data(), 0, sizeof(float) * n); std::memset(busR_.data(), 0, sizeof(float) * n); if (gxKeep_) { std::memset(keepL_.data(), 0, sizeof(float) * n); std::memset(keepR_.data(), 0, sizeof(float) * n); } }   // a mix insert: only the modules
            std::memset(plugRL_, 0, sizeof(plugRL_)); std::memset(plugRR_, 0, sizeof(plugRR_)); plug_->exchange(n, plugRL_, plugRR_);   // the taps in, the returns out
        }
        if (plug_) {   // (v512) PLUG: while a module runs the mix waits for it (its delay, Lnow), then its return joins (v516: here, before beat repeat and glitch, so they take the modules too)
            const int D = std::min(kPdcN - kPlugBlock, plug_->pdc());
            if (D > 0) {
                if (pdcD_ == 0) { std::fill(pdcL_.begin(), pdcL_.end(), 0.f); std::fill(pdcR_.begin(), pdcR_.end(), 0.f); std::fill(pdcKL_.begin(), pdcKL_.end(), 0.f); std::fill(pdcKR_.begin(), pdcKR_.end(), 0.f); }
                pdcD_ = D;
                int lat[kPlugSlots]; for (int k = 0; k < kPlugSlots; ++k) lat[k] = std::min(kRetN - 1, plugPathLat(k));
                for (int x = 0; x < n; ++x) { pdcL_[pdcW_] = busL_[x]; pdcR_[pdcW_] = busR_[x]; const int r = (pdcW_ - D + kPdcN) & (kPdcN - 1);
                    float aL = 0, aR = 0;
                    for (int k = 0; k < kPlugSlots; ++k) { retL_[k][retW_] = plugRL_[k][x]; retR_[k][retW_] = plugRR_[k][x]; const int q = (retW_ - lat[k] + kRetN) & (kRetN - 1); aL += retL_[k][q]; aR += retR_[k][q]; }
                    busL_[x] = pdcL_[r] + aL; busR_[x] = pdcR_[r] + aR;
                    if (gxKeep_) { pdcKL_[pdcW_] = keepL_[x]; pdcKR_[pdcW_] = keepR_[x]; keepL_[x] = pdcKL_[r]; keepR_[x] = pdcKR_[r]; }   // (v516) the glitch's keep copy stays with the mix
                    pdcW_ = (pdcW_ + 1) & (kPdcN - 1); retW_ = (retW_ + 1) & (kRetN - 1); }
            } else { if (pdcD_) { std::memset(retL_, 0, sizeof(retL_)); std::memset(retR_, 0, sizeof(retR_)); } pdcD_ = 0; }
        }
        // beat repeat (web: bus -> rpDry -> pre, bus -> rpIn -> delay(fb) -> rpWet -> pre)
        if (rpPh_ || rpLoop_ || rpWet_.target > 0 || rpDry_.v < .9999f) {
            for (int x = 0; x < n; ++x) {
                const long long f = (long long)(b0 + x);
                if (rpPh_ == 1 && f >= rpT_) { rpPh_ = 2; rpW_ = 0; rpCap_ = rpLoop_ ? 1 - rpCur_ : rpCap_; rpDry_.target = 1; rpWet_.target = 0; }
                const float inL = busL_[x], inR = busR_[x];
                if (rpPh_ == 2) {
                    rpBuf_[rpCap_][0][rpW_] = inL; rpBuf_[rpCap_][1][rpW_] = inR;
                    if (++rpW_ >= rpNew_) { rpPh_ = 3; rpCur_ = rpCap_; rpCap_ = 1 - rpCur_; rpLen_ = rpNew_; rpPos_ = 0; rpLoop_ = true; rpDry_.target = 0; rpWet_.target = 1; }
                }
                float lL = 0, lR = 0;
                if (rpLoop_) {
                    lL = rpBuf_[rpCur_][0][rpPos_]; lR = rpBuf_[rpCur_][1][rpPos_];
                    if (++rpPos_ >= rpLen_) { rpPos_ = 0; if (rpShort_) { rpLen_ = rpShort_; rpShort_ = 0; } }
                }
                const float d = rpDry_.next(), w = rpWet_.next();
                if (rpLoop_ && rpPh_ != 3 && w < 1e-4f && rpWet_.target == 0) rpLoop_ = false;
                busL_[x] = inL * d + lL * w; busR_[x] = inR * d + lR * w;
                if (gxKeep_) { keepL_[x] *= d; keepR_[x] *= d; }   // web: the copy follows the beat repeat's dry gain
            }
        }
        glitch_.process(busL_.data(), busR_.data(), n, (long long)b0, gxKeep_ ? keepL_.data() : nullptr, gxKeep_ ? keepR_.data() : nullptr);   // BLONDA GLITCH (hold pads / auto)
        // master: pre -> tape drive (2x shaper, 128 latency) -> post -> tape LP -> crush -> filter -> comp -> limiter -> out
        mfxBlock((double)b0 / sr_);   // (v349) the master fx modulation moves the targets below and the master rack's knobs
        const float dr = P_.fx.tapeOn ? mfxDrive_ : 0.f, k = 1 + dr * 6, kn = 1.f / std::tanh(k);
        for (int x = 0; x < n; ++x) {
            const float pre = pre_.next(), post = post_.next(), tf = tapeF_.next(), cw = crushWet_.next(), cd = crushDry_.next(), lf = lpF_.next(), hf = hpF_.next();
            if (std::fabs(tf - lastTape_) > 1e-2f) { designBQ(0, tf, .4f, sr_, tapeC_); lastTape_ = tf; }
            if (std::fabs(lf - lastMLp_) > 1e-2f) { designBQ(0, lf, .9f, sr_, mLpC_); lastMLp_ = lf; }
            if (std::fabs(hf - lastMHp_) > 1e-3f) { designBQ(1, hf, .9f, sr_, mHpC_); lastMHp_ = hf; }
            for (int c = 0; c < 2; ++c) {
                float v = (c ? busR_ : busL_)[x] * pre;
                static const int skipS = getenv("MASTER_SKIP") ? atoi(getenv("MASTER_SKIP")) : 0;
                const float mid = .5f * (shUp_[c] + v); shUp_[c] = v; float y = (skipS & 1) ? v : shDec_[c].process(driveCurve(mid, k, kn), driveCurve(v, k, kn));
                float* lb = shLat_.data() + c * 128; const float o = lb[shLi_]; lb[shLi_] = y; v = o * post;
                if (!(skipS & 2)) v = runBQ(tapeC_, tapeZ_[c], v);
                v = cw > 1e-6f ? v * cd + crushCurve(v, mfxBits_) * cw : v * cd;
                v = runBQ(mLpC_, mLpZ_[c], v); v = runBQ(mHpC_, mHpZ_[c], v);
                (c ? busR_ : busL_)[x] = v;
            }
            shLi_ = shLi_ + 1 >= 112 ? 0 : shLi_ + 1;
        }
        if (rack_[0] && rack_[0]->n > 0) rack_[0]->process(busL_.data(), busR_.data(), n);   // the master's FX rack, before the mastering EQ (web A.mst.fxIn)
        for (int x = 0; x < n; ++x) {
            // mastering EQ (110 Hz shelf, 1.5 kHz peak, 8 kHz shelf) and M/S width
            const float gl = eqLg_.next(), gm = eqMg_.next(), gh = eqHg_.next(), fl = eqLf_.next(), fm = eqMf_.next(), qm = eqMq_.next(), fh = eqHf_.next();
            if (std::fabs(gl - lastEq_[0]) > 1e-3f || std::fabs(fl - lastEqF_[0]) > 1e-2f) { designEQ(3, fl, 1, gl, sr_, eqC_[0]); lastEq_[0] = gl; lastEqF_[0] = fl; }
            if (std::fabs(gm - lastEq_[1]) > 1e-3f || std::fabs(fm - lastEqF_[1]) > 1e-2f || std::fabs(qm - lastEqQ_) > 1e-4f) { designEQ(5, fm, qm, gm, sr_, eqC_[1]); lastEq_[1] = gm; lastEqF_[1] = fm; lastEqQ_ = qm; }
            if (std::fabs(gh - lastEq_[2]) > 1e-3f || std::fabs(fh - lastEqF_[2]) > 1e-2f) { designEQ(4, fh, 1, gh, sr_, eqC_[2]); lastEq_[2] = gh; lastEqF_[2] = fh; }
            if (std::fabs(gl) > 1e-4f || std::fabs(gm) > 1e-4f || std::fabs(gh) > 1e-4f || std::fabs(lastEq_[0]) > 1e-4f || std::fabs(lastEq_[1]) > 1e-4f || std::fabs(lastEq_[2]) > 1e-4f)
                for (int c = 0; c < 2; ++c) { float v = (c ? busR_ : busL_)[x]; for (int e = 0; e < 3; ++e) v = runBQ(eqC_[e], eqZ_[e][c], v); (c ? busR_ : busL_)[x] = v; }
            // the new bands right after them (web pqIn): low cut stages, bells 1 2 4, high cut stages; a band not in use is skipped (it is unity)
            for (int k = 0; k < 2; ++k) { EqCut& C = cut_[k]; if (!C.n) continue; const float f = C.f.next(), q = C.q.next();
                if (std::fabs(f - C.lf) > 1e-2f || std::fabs(q - C.lq) > 1e-4f) { const int ty = k == 0 ? 1 : 0; designBQ(ty, f, 20.f * std::log10(std::max(1e-3f, q)), sr_, C.cl); designBQ(ty, f, 20.f * std::log10(.70710678f), sr_, C.cm); C.lf = f; C.lq = q; }
                if (k == 1) continue;   // the high cut goes after the bells
                for (int c = 0; c < 2; ++c) { float v = (c ? busR_ : busL_)[x]; for (int st = 0; st < C.n; ++st) v = runBQ(st == C.n - 1 ? C.cl : C.cm, C.z[st][c], v); (c ? busR_ : busL_)[x] = v; } }
            for (int k = 0; k < 3; ++k) { EqBell& b = bell_[k]; const float f = b.f.next(), q = b.q.next(), g = b.g.next(); if (std::fabs(g) < 1e-4f && std::fabs(b.lg) < 1e-4f) continue;
                if (std::fabs(f - b.lf) > 1e-2f || std::fabs(q - b.lq) > 1e-4f || std::fabs(g - b.lg) > 1e-3f) { designEQ(5, f, q, g, sr_, b.c); b.lf = f; b.lq = q; b.lg = g; }
                for (int c = 0; c < 2; ++c) { float* v = &(c ? busR_ : busL_)[x]; *v = runBQ(b.c, b.z[c], *v); } }
            if (cut_[1].n) { EqCut& C = cut_[1]; for (int c = 0; c < 2; ++c) { float v = (c ? busR_ : busL_)[x]; for (int st = 0; st < C.n; ++st) v = runBQ(st == C.n - 1 ? C.cl : C.cm, C.z[st][c], v); (c ? busR_ : busL_)[x] = v; } }
        }
        processMb(n);   // the multiband compressor (web: pqMid -> pqOut), then width
        for (int x = 0; x < n; ++x) { const float w = width_.next();
            if (std::fabs(w - 1) > 1e-4f) { const float l = busL_[x], r = busR_[x], a = (1 + w) * .5f, b = (1 - w) * .5f; busL_[x] = l * a + r * b; busR_[x] = r * a + l * b; } }
        { static const int skip = getenv("MASTER_SKIP") ? atoi(getenv("MASTER_SKIP")) : 0;
          static FILE* dc = getenv("DUMP_COMPIN") ? fopen(getenv("DUMP_COMPIN"), "wb") : nullptr; if (dc) for (int x = 0; x < n; ++x) { fwrite(&busL_[x], 4, 1, dc); fwrite(&busR_[x], 4, 1, dc); }
          if (!(skip & 4)) comp_.process(busL_.data(), busR_.data(), n);
          for (int x = 0; x < n; ++x) { const float g = loud_.next(); busL_[x] *= g; busR_[x] *= g; }   // loudness into the limiter
          if (!(skip & 8)) lim_.process(busL_.data(), busR_.data(), n);
          grDb_ = std::fabs(20.f * std::log10(std::max(1e-6f, comp_.reduction()))) + std::fabs(20.f * std::log10(std::max(1e-6f, lim_.reduction()))); }
        for (int x = 0; x < n; ++x) { const float o = out_.next(); L[x] = busL_[x] * o; R[x] = busR_[x] * o; }
        { long long best = -1; int st = -1; for (const auto& m : marks_) if (m.f <= frame_ + n && m.f > best) { best = m.f; st = m.step; } audible_ = playing_ ? st : -1; }
        L += n; R += n; frames -= n; frame_ += n;
    }
}


// ---- recorded knob moves (web 169: motPlay → motWrite) ----
void Seq3::knobRun(long long upTo) {
    bool re = false;
    while (knobR_ < knobW_ && knobQ_[knobR_ & 63].f < upTo) {
        const KnobEv e = knobQ_[knobR_++ & 63]; if (!playing_) continue;
        if (e.pat >= 0 && e.pat < kPatterns) for (const auto& L : P_.motP[e.pat]) { const float v = L.v[e.idx & 63]; if (v == v) re |= motSet(L.key, v); }
        if (P_.stx.on) for (const auto& L : P_.motX) { const float v = L.v[e.xidx & 255]; if (v == v) re |= motSet(L.key, v); }
    }
    if (re) applyParams();
}
// the keys MIDI learn knows: e.<engine>.<param>, s.<track>.<param>, p.<track>.<param>, f.<track>.<param>, m.<param>, x.k.<param>
bool Seq3::motSet(const char* key, float v) {
    auto part = [](const char*& s, char* out, int cap) { int n = 0; while (*s && *s != '.' && n < cap - 1) out[n++] = *s++; out[n] = 0; if (*s == '.') ++s; };
    const char* s = key; char a[8], b[24], c[24]; part(s, a, sizeof a); part(s, b, sizeof b); const char* rest = s; part(s, c, sizeof c);
    auto track = [&](const char* id) { for (int i = 0; i < kTracks; ++i) if (!std::strcmp(id, kTrackIds[i])) return i; return -1; };
    auto setF = [&](float& f) { if (std::fabs(f - v) < 1e-6f) return false; f = v; return true; };
    if (!std::strcmp(a, "xy") || !std::strcmp(a, "mc")) {   // (v536) an XY pad moved / a macro turned, live (web 256zzi): the project follows at the next sync
        int t2 = -1; const std::string tg = b; int r = -1;
        if (tg == "m") r = 0; else if (tg == "b:lp") r = kLoopRack; else if (tg == "b:or") r = kOrbRack; else if (tg == "b:ch") r = kChopRack;
        else if (tg.size() == 3 && tg[0] == 'l' && tg[1] == ':') r = kLoopSlotRack + (tg[2] - '0'); else if (tg.size() == 3 && tg[0] == 'o' && tg[1] == ':') r = kOrbSlotRack + (tg[2] - '0');
        else if (tg.size() > 2 && tg[0] == 'c' && tg[1] == ':') t2 = track(tg.c_str() + 2), r = t2 >= 0 ? 1 + t2 : -1;
        if (r < 0 || r >= kRacks) return false;
        if (a[0] == 'x') { if (c[0] == 'x') P_.xy[r].x = std::max(-1.f, std::min(1.f, v)); else if (c[0] == 'y') P_.xy[r].y = std::max(-1.f, std::min(1.f, v)); return false; }
        const int i = std::atoi(c); if (i >= 0 && i < 4) P_.mac[r][i] = std::max(0.f, std::min(1.f, v)); return false; }
    if (!std::strcmp(a, "pb") || !std::strcmp(a, "mw")) {   // (v520) the MIDI keyboard's pitch wheel (cents) / mod wheel (0..1) on a synth track (melK index)
        const int k = std::atoi(b); if (k < 0 || k >= kMel) return false;
        if (a[0] == 'p') { mel_[k].bendC = v; bris_[k].bendC = v; if (wav_[k]) wav_[k]->setBend(v / 100.f); }
        else { const float vib = std::max(0.f, std::min(1.f, v)) * 45.f; mel_[k].vibC = vib; bris_[k].vibC = vib; if (wav_[k]) wav_[k]->setModWheel(std::max(0.f, std::min(1.f, v))); }   // Wave: its presets' own mod wheel
        return false; }
    if (!std::strcmp(a, "w")) { const int k = std::atoi(b); if (k >= 0 && k < kMel && wav_[k]) wav_[k]->setUser(rest, v); return false; }   // (v448) the rest of the key whole: editor keys have dots ("p:o0.pos")   // (v445) BLONDA WAVE: w.<track>.<macro m0–m7 | cut res atk rel fx gain>
    // (v526) "<engine>@<track>": that channel's own synth (web 256zze); without a track (a recorded move, an older key) every channel
    // that plays the engine, and the shared one
    char eb[24]; int tk = -1; { const char* at = std::strchr(b, '@'); if (at) { const std::size_t n = std::min<std::size_t>((std::size_t)(at - b), sizeof eb - 1); std::memcpy(eb, b, n); eb[n] = 0;
            const int ti = track(at + 1); if (ti < 0 || !isMelT(ti)) return false; tk = melK(ti); } else std::snprintf(eb, sizeof eb, "%s", b); }
    auto chans = [&](const char* e, auto&& f) { bool ch = false; if (tk >= 0) return f(tk); for (int k = 0; k < kMel; ++k) if (P_.inst[k] == e) ch |= f(k); return ch; };
    if (!std::strcmp(a, "o")) {   // (v500) o.<engine>.<cut|res|drv|pan|amp>: the efter chain's knobs (the synth screen's filter after the engine), live under a sounding note
        static const char* en[13] = {"analog", "acid", "sub", "fm", "pluck", "chip", "super", "sh101", "mini", "bris", "msx", "grime", "strak"};
        static const int mi[13] = {0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 11, 12, 15};
        auto setX = [&](ModSet& M) -> bool {
            float* f = !std::strcmp(c, "cut") ? &M.xc : !std::strcmp(c, "res") ? &M.xr : !std::strcmp(c, "drv") ? &M.xd : !std::strcmp(c, "pan") ? &M.xp : !std::strcmp(c, "amp") ? &M.xa : nullptr;
            if (!f || !setF(*f)) return false;
            bool xRow = false; for (int r = 0; r < M.nrows; ++r) if (M.rows[r].x != ModSet::XNONE && M.rows[r].amt) xRow = true;
            const bool was = M.xOn; M.xOn = xRow || std::fabs(M.xc - 1) > .001f || std::fabs(M.xr) > .001f || std::fabs(M.xd) > .001f || std::fabs(M.xp - .5f) > .001f || std::fabs(M.xa - 1) > .001f;
            return was != M.xOn; };
        for (int q = 0; q < 13; ++q) if (!std::strcmp(eb, en[q])) { if (tk < 0) setX(P_.mods[mi[q]]);
            const bool flip = chans(en[q], [&](int k) { return setX(P_.modsT[k]); });
            return flip && mi[q] == 11; }   // Sample+ takes its chain's knobs through applyParams; the others read them every block
        return false;
    }
    if (!std::strcmp(a, "e")) {
        if (!std::strcmp(eb, "enkel")) {   // the shared Simple knobs, and every track that does not set that knob itself
            static const char* kn[12] = {"drv", "br", "tejp", "ton", "len", "tail", "vol", "a", "d", "s", "r", "eko"};
            auto fld = [](StxKnobs& o, int q) -> float& { float* f[12] = {&o.drv, &o.br, &o.tejp, &o.ton, &o.len, &o.tail, &o.vol, &o.a, &o.d, &o.s, &o.r, &o.eko}; return *f[q]; };
            for (int q = 0; q < 12; ++q) if (!std::strcmp(c, kn[q])) { bool ch = setF(fld(P_.enkel, q)); for (int k = 0; k < kMel; ++k) if (!(P_.enkMask[k] & (1u << q))) ch |= setF(fld(P_.enkT[k], q)); return ch; }
            return false;
        }
        if (!std::strcmp(eb, "msx")) { for (auto& I : stxSt_.msx) { if (!std::strcmp(c, "att")) I.ka = v; else if (!std::strcmp(c, "dec")) I.kd = v; else if (!std::strcmp(c, "sus")) I.ks = v; else if (!std::strcmp(c, "rel")) I.kr = v; } return false; }
        static const char* en[11] = {"analog", "acid", "sub", "fm", "pluck", "chip", "super", "sh101", "mini", "grime", "strak"};
        auto setE = [&](EngineParams& E, int e) -> bool { float* f; int* ip; if (!engField(E, P_.synth[0], (Eng)e, c, &f, &ip)) return false;
            if (f) return setF(*f); const int iv = (int)std::lround(v); if (*ip == iv) return false; *ip = iv; return true; };
        for (int e = 1; e < 11; ++e) if (!std::strcmp(eb, en[e])) { bool ch = false; if (tk < 0) ch |= setE(P_.eng, e); ch |= chans(en[e], [&](int k) { return setE(P_.engT[k], e); }); return ch; }
        if (!std::strcmp(eb, "bris")) {   // web: engE('bris')[c] = v, brisApplyAll(): sounding voices follow (applyParams copies them over)
            auto setB = [&](BrisParams& o) -> bool {
#define BK(f) if (!std::strcmp(c, #f)) return setF(o.f);
            BK(wave) BK(pw) BK(det) BK(sub) BK(noise) BK(glide) BK(drift) BK(cut) BK(res) BK(fenv) BK(kt) BK(fvel) BK(fA) BK(fD) BK(fS) BK(fR) BK(aA) BK(aD) BK(aS) BK(aR)
            BK(lfoW) BK(lfoR) BK(lfoSync) BK(lfoDest) BK(lfoAmt) BK(cho) BK(choMix) BK(dly) BK(dlyT) BK(dlyFb) BK(vmode) BK(vol)
#undef BK
            return false; };
            bool ch = false; if (tk < 0) ch |= setB(P_.bris); ch |= chans("bris", [&](int k) { return setB(P_.brisT[k]); }); return ch; }
        return false;   // the others: not yet
    }
    if (!std::strcmp(a, "s")) { const int i = track(b); if (i < 0 || !isMelT(i)) return false; float* f; int* ip; if (!engField(P_.eng, P_.synth[melK(i)], Eng::Analog, c, &f, &ip)) return false;
        if (f) return setF(*f); const int iv = (int)std::lround(v); if (*ip == iv) return false; *ip = iv; return true; }
    if (!std::strcmp(a, "p")) { const int i = track(b); if (i < 0) return false; TrackParams& t = P_.params[i];
        float* f = !std::strcmp(c, "level") ? &t.level : !std::strcmp(c, "tune") ? &t.tune : !std::strcmp(c, "decay") ? &t.decay : !std::strcmp(c, "tone") ? &t.tone : !std::strcmp(c, "pan") ? &t.pan : !std::strcmp(c, "echo") ? &t.echo : !std::strcmp(c, "space") ? &t.space : nullptr;
        return f ? setF(*f) : false; }
    if (!std::strcmp(a, "f")) { const int i = track(b); if (i < 0) return false; TrackFX& t = P_.tfx[i];
        float* f = !std::strcmp(c, "drive") ? &t.drive : !std::strcmp(c, "filt") ? &t.filt : !std::strcmp(c, "reso") ? &t.reso : !std::strcmp(c, "crush") ? &t.crush : !std::strcmp(c, "comp") ? &t.comp : !std::strcmp(c, "pump") ? &t.pump : nullptr;
        return f ? setF(*f) : false; }
    if (!std::strcmp(a, "m")) { MasterParams& m = P_.master;
        float* f = !std::strcmp(b, "filter") ? &m.filter : !std::strcmp(b, "echo") ? &m.echo : !std::strcmp(b, "space") ? &m.space : !std::strcmp(b, "drive") ? &m.drive : !std::strcmp(b, "pump") ? &m.pump
                 : !std::strcmp(b, "swing") ? &m.swing : !std::strcmp(b, "vol") ? &m.vol : !std::strcmp(b, "eqL") ? &m.eqL : !std::strcmp(b, "eqM") ? &m.eqM : !std::strcmp(b, "eqH") ? &m.eqH
                 : !std::strcmp(b, "glue") ? &m.glue : !std::strcmp(b, "width") ? &m.width : !std::strcmp(b, "loud") ? &m.loud : nullptr;
        return f ? setF(*f) : false; }
    if (!std::strcmp(a, "x") && !std::strcmp(b, "k")) {   // the Starter's knobs that its chain hears (echo, room, pump, volume …)
        StxState& S = stxSt_; float* f = !std::strcmp(c, "eko") ? &S.eko : !std::strcmp(c, "rum") ? &S.rum : !std::strcmp(c, "pump") ? &S.pump : !std::strcmp(c, "vol") ? &S.vol : !std::strcmp(c, "ton") ? &S.ton
                 : !std::strcmp(c, "drv") ? &S.drv : !std::strcmp(c, "tejp") ? &S.tejp : !std::strcmp(c, "br") ? &S.br : !std::strcmp(c, "len") ? &S.len : !std::strcmp(c, "tail") ? &S.tail : !std::strcmp(c, "atm") ? &S.atm : nullptr;
        if (f && setF(*f)) stxBus_.apply(); return false; }
    if (!std::strcmp(a, "x") && !std::strcmp(b, "ls")) {   // x.ls.ack.lv: the swell's layer gain (web E.apply: (lv/.75)²·.8); the other layer knobs change the plan, which the page writes into the tracks
        char d[16]; part(s, d, sizeof d); if (!std::strcmp(c, "ack") && !std::strcmp(d, "lv")) stxSt_.lsAck = (v / .75f) * (v / .75f) * .8f; return false; }
    if (!std::strcmp(a, "x") && !std::strcmp(b, "smp")) {   // x.smp.<slot>.lv: the sample slot's level (the other slot knobs change the plan)
        char d[16]; part(s, d, sizeof d); const int q = std::atoi(c); if (q >= 0 && q < 2 && !std::strcmp(d, "lv")) stxSt_.smp[q].lv = v; return false; }
    return false;
}


// ---- clips (web 184: the arrBar wrapper) ----
void Seq3::clipQueue(const ClipQ& q) {   // the page's queue (targets, so applying it again on the page's own bar changes nothing); an empty one keeps ours
    if (q.has) clipQ_ = q; clipLast_ = q.last;
}
bool Seq3::clipBar() {
    if (!P_.clipsOn || P_.arrOn) { if (clipActive_) { clipActive_ = false; clipPlay_.fill(-1); } return false; }
    if (!clipActive_) { clipPlay_.fill(-1); clipLp_ = clipStx_ = false; }
    bool idle = !clipQ_.has && !clipLp_ && !clipStx_; for (int i = 0; i < kTracks && idle; ++i) idle = clipPlay_[i] < 0;
    if (idle) {   // nothing playing and nothing asked for: the last scene (or the first if that one is empty)
        auto empty = [&](int r) { const auto& S = P_.clipSc[r]; if (S.stx || S.lp) return false; for (int i = 0; i < kTracks; ++i) if (S.c[i] >= 0) return false; return true; };
        const int r = (clipLast_ < 0 || clipLast_ >= 8 || empty(clipLast_)) ? 0 : clipLast_; const auto& S = P_.clipSc[r];
        clipQ_ = ClipQ{}; clipQ_.c = S.c; clipQ_.stx = S.stx; clipQ_.lp = S.lp; clipQ_.scene = (int8_t)r; clipQ_.has = true; }
    if (clipQ_.has) { for (int i = 0; i < kTracks; ++i) if (clipQ_.c[i] != -2) clipPlay_[i] = clipQ_.c[i];
        if (clipQ_.stx != -2) clipStx_ = clipQ_.stx > 0; if (clipQ_.lp != -2) clipLp_ = clipQ_.lp > 0; if (clipQ_.scene >= 0) clipLast_ = clipQ_.scene; clipQ_ = ClipQ{}; }
    clipActive_ = true; return true;
}

// ---- the arrangement (web 182 arrBar) ----
bool Seq3::arrStep(double t) {
    if (!P_.arrOn || P_.arr.empty()) { if (arrActive_) { arrActive_ = false; arrIdx_ = -1; applyParams(); } return false; }
    int tot = 0; for (const auto& q : P_.arr) tot += q.bars;
    if (arrFresh_) { arrBar_ = std::max(0, std::min(tot - 1, P_.arrStart)); arrFresh_ = false; } else ++arrBar_;
    if (arrBar_ >= tot) { if (P_.arrLoop) arrBar_ = 0; else { arrBar_ = tot - 1; stop(); return true; } }
    int b = arrBar_, idx = (int)P_.arr.size() - 1; for (int i = 0; i < (int)P_.arr.size(); ++i) { if (b < P_.arr[i].bars) { idx = i; break; } b -= P_.arr[i].bars; }
    const Project::ArrSec& sec = P_.arr[idx]; const bool chg = idx != arrIdx_ || !arrActive_;
    arrActive_ = true; arrIdx_ = idx; arrLp_ = sec.lp; arrStx_ = sec.stx; queued_ = -1; P_.pat = sec.p;
    if (chg && arrW_ - arrR_ < (int)arrQ_.size()) arrQ_[arrW_++ & 7] = {(long long)std::llround(t * sr_), idx};
    return true;
}


void Seq3::glitchArgs(int fx, int i, float slDef, float& sl, float& p) {
    static const float kSl[8][5] = {{}, {4, 2, 1, .5f, .25f}, {2, 1, .5f}, {}, {}, {}, {}, {2, 1, .5f, .25f}};
    static const float kP[8][5] = {{}, {}, {}, {1, .5f, 2}, {.35f, .65f, 1}, {.5f, .25f, .75f}, {2, 3, 4, 6, 8}, {}};
    static const int kN[8] = {0, 5, 3, 3, 3, 3, 5, 4};
    sl = slDef; p = 0; if (fx < 1 || fx > 7 || i < 0) return; i = std::min(i, kN[fx] - 1);
    if (kSl[fx][0] > 0) sl = kSl[fx][i]; if (kP[fx][0] > 0) p = kP[fx][i];
}

}

