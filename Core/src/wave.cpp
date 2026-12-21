// BLONDA WAVE – see blonda/wave.hpp. (v440, step 1)
#include "blonda/wave.hpp"
#include "blonda/audiofile.hpp"
#include <algorithm>
#include <cmath>
#include <complex>
#include <cstring>
#include <cstdlib>
#include <cctype>

extern "C" {
typedef struct ZSTD_DCtx_s ZSTD_DCtx;
typedef struct { const void* src; size_t size; size_t pos; } ZSTD_inBuffer;
typedef struct { void* dst; size_t size; size_t pos; } ZSTD_outBuffer;
ZSTD_DCtx* ZSTD_createDCtx(void);
size_t ZSTD_freeDCtx(ZSTD_DCtx*);
size_t ZSTD_decompressStream(ZSTD_DCtx*, ZSTD_outBuffer*, ZSTD_inBuffer*);
unsigned ZSTD_isError(size_t);
}

namespace blonda { namespace wave {

static constexpr float kPi = 3.14159265358979f, kTwoPi = 6.28318530717959f;

// ------------------------------------------------------------------ CBOR → Value
namespace {
struct Cbor {
    const uint8_t* p; const uint8_t* e; bool ok = true;
    uint64_t arg(uint8_t ai) {
        if (ai < 24) return ai;
        int n = ai == 24 ? 1 : ai == 25 ? 2 : ai == 26 ? 4 : ai == 27 ? 8 : 0;
        if (!n || p + n > e) { ok = false; return 0; }
        uint64_t v = 0; for (int i = 0; i < n; ++i) v = (v << 8) | *p++; return v;
    }
    static float half(uint16_t h) { int ex = (h >> 10) & 31, m = h & 1023; float v = ex == 0 ? std::ldexp((float)m, -24) : ex == 31 ? (m ? NAN : INFINITY) : std::ldexp((float)(m + 1024), ex - 25); return (h & 0x8000) ? -v : v; }
    bool item(Value& out, int depth = 0) {
        if (!ok || p >= e || depth > 64) { ok = false; return false; }
        const uint8_t b = *p++, mt = b >> 5, ai = b & 31;
        switch (mt) {
        case 0: out = Value::number((double)arg(ai)); return ok;
        case 1: out = Value::number(-1.0 - (double)arg(ai)); return ok;
        case 2: case 3: {
            out.type = Value::String; out.str.clear();
            if (ai == 31) { while (p < e && *p != 0xff) { Value c; if (!item(c, depth + 1)) return false; out.str += c.str; } ++p; return ok; }
            const uint64_t n = arg(ai); if (!ok || p + n > e) { ok = false; return false; }
            out.str.assign((const char*)p, (size_t)n); p += n; return true; }
        case 4: { out = Value::array();
            if (ai == 31) { while (p < e && *p != 0xff) { out.arr.emplace_back(); if (!item(out.arr.back(), depth + 1)) return false; } ++p; return ok; }
            const uint64_t n = arg(ai); if (n > 50000000) { ok = false; return false; } out.arr.resize((size_t)n);
            for (auto& x : out.arr) if (!item(x, depth + 1)) return false; return ok; }
        case 5: { out = Value::object(); const bool ind = ai == 31; const uint64_t n = ind ? UINT64_MAX : arg(ai);
            for (uint64_t i = 0; i < n; ++i) { if (ind && p < e && *p == 0xff) { ++p; break; }
                Value k, v; if (!item(k, depth + 1) || !item(v, depth + 1)) return false;
                out.obj[k.type == Value::String ? k.str : json::dump(k)] = std::move(v); }
            return ok; }
        case 6: arg(ai); return item(out, depth + 1);
        default:
            if (ai == 20 || ai == 21) { out.type = Value::Bool; out.b = ai == 21; return true; }
            if (ai == 22 || ai == 23) { out = Value(); return true; }
            if (ai == 25) { const uint64_t h = arg(ai); out = Value::number(half((uint16_t)h)); return ok; }
            if (ai == 26) { const uint64_t u = arg(ai); uint32_t w = (uint32_t)u; float f; std::memcpy(&f, &w, 4); out = Value::number(f); return ok; }
            if (ai == 27) { const uint64_t u = arg(ai); double d; std::memcpy(&d, &u, 8); out = Value::number(d); return ok; }
            out = Value::number((double)arg(ai)); return ok;
        }
    }
};
}

bool readPreset(const std::string& b, PresetFile& out, std::string* err) {
    auto fail = [&](const char* m) { if (err) *err = m; return false; };
    if (b.size() < 32 || b.compare(0, 8, "XferJson") != 0) return fail("not a Serum 2 preset");
    uint64_t n = 0; for (int i = 0; i < 8; ++i) n |= (uint64_t)(uint8_t)b[9 + i] << (8 * i);
    if (17 + n > b.size()) return fail("bad header");
    json::parse(b.substr(17, (size_t)n), out.meta);
    const size_t z = b.find("\x28\xb5\x2f\xfd", 17 + (size_t)n);
    if (z == std::string::npos) return fail("no patch data");
    std::string raw; raw.reserve(1 << 20);
    ZSTD_DCtx* d = ZSTD_createDCtx(); std::vector<char> buf(1 << 18);
    ZSTD_inBuffer in{b.data() + z, b.size() - z, 0}; bool bad = false;
    while (in.pos < in.size) { ZSTD_outBuffer o{buf.data(), buf.size(), 0}; const size_t r = ZSTD_decompressStream(d, &o, &in); if (ZSTD_isError(r)) { bad = true; break; } raw.append(buf.data(), o.pos); if (r == 0 && in.pos >= in.size) break; if (o.pos == 0 && r == 0) break; }
    ZSTD_freeDCtx(d);
    if (bad || raw.empty()) return fail("could not unpack the patch");
    Cbor c{(const uint8_t*)raw.data(), (const uint8_t*)raw.data() + raw.size()};
    if (!c.item(out.patch) || out.patch.type != Value::Object) return fail("could not read the patch");
    return true;
}

// ------------------------------------------------------------------ wavetables
static void fft(std::vector<std::complex<float>>& a, bool inv) {
    const size_t n = a.size();
    for (size_t i = 1, j = 0; i < n; ++i) { size_t bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) std::swap(a[i], a[j]); }
    for (size_t len = 2; len <= n; len <<= 1) {
        const float ang = kTwoPi / (float)len * (inv ? 1.f : -1.f); const std::complex<float> wl(std::cos(ang), std::sin(ang));
        for (size_t i = 0; i < n; i += len) { std::complex<float> w(1); for (size_t j = 0; j < len / 2; ++j) { auto u = a[i + j], v = a[i + j + len / 2] * w; a[i + j] = u + v; a[i + j + len / 2] = u - v; w *= wl; } }
    }
    if (inv) for (auto& x : a) x /= (float)n;
}

void Table::fromSamples(const float* s, size_t n) {
    frames = std::max<int>(1, (int)(n / N)); frames = std::min(frames, 256);
    src_.assign((size_t)frames * N, 0.f);
    if (n < (size_t)N) {   // a single cycle shorter than 2048: resample it to 2048
        for (int i = 0; i < N; ++i) { const float x = (float)i * n / N; const size_t a = (size_t)x; const float f = x - a; src_[i] = s[a % n] * (1 - f) + s[(a + 1) % n] * f; }
    } else std::memcpy(src_.data(), s, sizeof(float) * frames * N);
    build(); src_.clear(); src_.shrink_to_fit();
}

void Table::build() {
    std::vector<std::complex<float>> a(N), b;
    for (int k = 0; k < Mips; ++k) { len[k] = std::max(16, N >> k); mip[k].assign((size_t)frames * len[k], 0.f); }
    for (int f = 0; f < frames; ++f) {
        const float* src = &src_[(size_t)f * N];
        for (int i = 0; i < N; ++i) a[i] = src[i];
        fft(a, false);
        for (int k = 0; k < Mips; ++k) {
            const int M = len[k], keep = std::min((N / 2) >> k, M / 2 - (M < N ? 1 : 0));
            b.assign(M, 0.f); const float sc = (float)M / N;
            for (int h = 1; h <= keep; ++h) { b[h] = a[h] * sc; if (h < M / 2 || M == N) b[M - h] = a[N - h] * sc; }
            if (M == N) b[N / 2] = a[N / 2] * sc;
            fft(b, true); float* d = &mip[k][(size_t)f * M]; for (int i = 0; i < M; ++i) d[i] = b[i].real();
        }
    }
}

static bool decodeWav(const std::string& b, std::vector<float>& s, int& rate) {   // the first channel (wavetables, noise); FLAC too
    std::vector<std::vector<float>> ch; if (!audiofile::decode(b, ch, rate) || ch.empty()) return false; s = std::move(ch[0]); return !s.empty();
}

bool Table::loadWav(const std::string& b) {
    std::vector<float> s; int rate = 0; if (!decodeWav(b, s, rate)) return false;
    fromSamples(s.data(), s.size());
    return frames > 0;
}

// ------------------------------------------------------------------ curves (LFO shapes): points with a bend per segment
float Curve::value(float ph) const {
    if (x.size() < 2) return 0.5f + 0.5f * std::sin(kTwoPi * ph - kPi / 2);
    size_t i = 0; while (i + 1 < x.size() && x[i + 1] <= ph) ++i; if (i + 1 >= x.size()) i = x.size() - 2;
    const float x0 = x[i], x1 = x[i + 1], w = x1 - x0; float t = w > 1e-6f ? (ph - x0) / w : 1.f; t = std::min(1.f, std::max(0.f, t));
    const float cv = i + 1 < c.size() ? c[i + 1] : .5f;   // 0.5 = straight; towards 0 / 1 bends the segment
    if (std::fabs(cv - .5f) > 1e-3f) { const float k = std::pow(2.f, (cv - .5f) * 10.f); t = std::pow(t, k); }
    return 1.f - (y[i] + (y[i + 1] - y[i]) * t);   // Serum stores y downwards (0 = top)
}

// ------------------------------------------------------------------ the patch
namespace {
const Value& pp(const Value& m) { static Value none; const Value& v = m["plainParams"]; return v.type == Value::Object ? v : none; }
float num(const Value& m, const char* k, float d) { const Value& v = pp(m)[k]; return v.type == Value::Number ? (float)v.num : v.type == Value::Bool ? (v.b ? 1.f : 0.f) : d; }
std::string str(const Value& m, const char* k, const char* d) { const Value& v = pp(m)[k]; return v.type == Value::String ? v.str : d; }
int warpId(const std::string& s) {
    static const char* n[] = {"", "kSync", "kSyncWin", "kBendPos", "kBendNeg", "kBendPlusMinus", "kPWM", "kAsymPos", "kAsymNeg", "kAsymPlusMinus", "kFlip", "kMirror", "kRemap", "kQuantize",
                              "kFilterLPF", "kFilterHPF", "kDistTube", "kDistSoft", "kDistHard", "kDistFold", "kPD_OSC", "kPD_OSC2", "kFM_OSC", "kFM_NOISE", "kEvenOdd"};
    for (int i = 1; i < (int)(sizeof n / sizeof *n); ++i) if (s == n[i]) return i; return 0;
}
enum FT { LP12, LP24, LP6, HP12, HP24, BP12, NT12, ML6, ML12, ML18, ML24 };
int filtId(const std::string& s) {
    if (s.empty()) return ML12;
    if (s == "L12") return LP12;
    if (s == "MgL6") return ML6; if (s == "MgL12") return ML12; if (s == "MgL18") return ML18; if (s == "MgL24") return ML24;
    if (s == "L24") return LP24; if (s == "L6") return LP6; if (s == "H12" || s == "HP12") return HP12; if (s == "H24" || s == "HP24") return HP24;
    if (s == "B12" || s == "BP12") return BP12; if (s == "N12" || s == "BandReject") return NT12; if (s[0] == 'H') return HP12; if (s[0] == 'B') return BP12;
    if (s == "LadderMg" || s == "DirtyMg") return ML24;
    return LP12;   // the many special types (reverb, scream, combs, formants ...) are a 12 dB low-pass for now
}
int modType(const std::string& s) {
    static const char* n[] = {"Oscillator", "WTOsc", "VoiceFilter", "Env", "LFO", "Global", "SubOsc", "NoiseOsc"};
    for (int i = 0; i < 8; ++i) if (s == n[i]) return i; return -1;
}
int modParam(int t, const std::string& s) {
    static const char* osc[] = {"kParamVolume", "kParamPan", "kParamFine", "kParamCoarsePit", "kParamOctave", "kParamPitch", "kParamDetune", "kParamUnisonStereo", "kParamDetuneWid"};
    static const char* wt[] = {"kParamTablePos", "kParamWarp", "kParamWarp2"};
    static const char* vf[] = {"kParamFreq", "kParamReso", "kParamDrive", "kParamWet", "kParamVar"};
    static const char* en[] = {"kParamAttack", "kParamHold", "kParamDecay", "kParamSustain", "kParamRelease"};
    static const char* lf[] = {"kParamRate"};
    static const char* gl[] = {"kParamMasterVolume", "kParamVoiceAmp", "kParamMasterTuning"};
    const char** L = nullptr; int n = 0;
    switch (t) { case 0: L = osc; n = 9; break; case 1: L = wt; n = 3; break; case 2: L = vf; n = 5; break; case 3: L = en; n = 5; break; case 4: L = lf; n = 1; break; case 5: L = gl; n = 3; break; default: break; }
    for (int i = 0; i < n; ++i) if (s == L[i]) return i; return -1;
}
// times: the knob is cube-root shaped over 0..32 s, so modulation moves them the way the knob does
inline float timeKnob(float t) { return std::cbrt(std::max(0.f, t) / 32.f); }
inline float knobTime(float k) { k = std::min(1.f, std::max(0.f, k)); return 32.f * k * k * k; }
}

// ------------------------------------------------------------------ samples and multisamples (v442)
int SampleSet::pick(int note, int vel) const {
    int best = -1, bd = 1 << 30;
    for (size_t i = 0; i < reg.size(); ++i) { const Reg& r = reg[i]; const int dk = note < r.lo ? r.lo - note : note > r.hi ? note - r.hi : 0, dv = vel < r.lv ? r.lv - vel : vel > r.hv ? vel - r.hv : 0, d = dk * 1000 + dv;
        if (d < bd) { bd = d; best = (int)i; } }
    return best;
}
namespace {
std::string normPath(std::string p) { for (auto& c : p) if (c == '\\') c = '/'; std::string o; for (char c : p) { if (c == '/' && !o.empty() && o.back() == '/') continue; o += c; } while (!o.empty() && o[0] == '/') o.erase(0, 1); return o; }
std::string dirOf(const std::string& p) { const size_t k = p.rfind('/'); return k == std::string::npos ? std::string() : p.substr(0, k + 1); }
int noteNum(const std::string& v) {   // "60", "c4", "C#3", "eb2" (C4 = 60)
    if (v.empty()) return 60; if (std::isdigit((unsigned char)v[0]) || v[0] == '-') return std::atoi(v.c_str());
    static const int st[7] = {9, 11, 0, 2, 4, 5, 7}; const char c = (char)std::tolower(v[0]); if (c < 'a' || c > 'g') return 60; int n = st[c - 'a'], i = 1;
    if (i < (int)v.size() && (v[i] == '#' || v[i] == 's')) { ++n; ++i; } else if (i < (int)v.size() && v[i] == 'b') { --n; ++i; }
    return n + 12 * (std::atoi(v.c_str() + i) + 1);
}
}
std::shared_ptr<const SampleSet> Synth::loadSamples(const Value& O, int i, int kind, const FileLoader& load, std::string* log) {
    auto set = std::make_shared<SampleSet>(); size_t frames = 0; int missing = 0; std::string firstMissing;
    auto readAudio = [&](const std::vector<std::string>& paths, const std::string& shown) -> int {
        std::string bytes; std::vector<std::vector<float>> ch; int rate = 44100;
        for (const auto& p : paths) if (load && load(p, bytes) && audiofile::decode(bytes, ch, rate) && !ch.empty()) {
            auto a = std::make_shared<SampleSet::Audio>(); a->rate = (float)rate; a->L = std::move(ch[0]); if (ch.size() > 1) a->R = std::move(ch[1]);
            frames += a->L.size(); set->au.push_back(a); return (int)set->au.size() - 1; }
        if (!missing++) firstMissing = shown; return -1; };
    if (kind == 1) {
        const std::string ty = pp(O)["kParamType"].strOr("kOsc_Sample"); const Value& S = O[(ty == "kOsc_Granular" ? "GranularOsc" : ty == "kOsc_Spectral" ? "SpectralOsc" : "SampleOsc") + std::to_string(i)]; SampleSet::Reg r; r.key = (int)S["baseNote"].numOr(60); int a = -1;
        const Value& E = S["embedded_audio"]["data"];
        if (E.type == Value::Array && !E.arr.empty() && E.arr[0].type == Value::Array) {
            auto au = std::make_shared<SampleSet::Audio>(); au->rate = (float)S["embedded_audio"]["sampleRate"].numOr(S["sampleRate"].numOr(44100));
            for (const auto& x : E.arr[0].arr) au->L.push_back((float)x.num); if (E.arr.size() > 1) for (const auto& x : E.arr[1].arr) au->R.push_back((float)x.num);
            if (au->R.size() != au->L.size()) au->R.clear(); set->au.push_back(au); a = 0;
        } else { const std::string rel = normPath(S["samplePathRelative"].strOr(""));
            if (!rel.empty()) a = readAudio({"Samples/" + rel, rel}, rel); }
        if (a >= 0) { r.a = a; set->reg.push_back(r); }
    } else {
        const Value& S = O["MultiSampleOsc" + std::to_string(i)]; const std::string sfz = S["embedded_sfz"].strOr(""), base = dirOf("Multisamples/" + normPath(S["sfzPathRelative"].strOr("")));
        SampleSet::Reg grp, cur; bool inRegion = false; std::vector<std::pair<SampleSet::Reg, std::string>> regs; std::string gSample, rSample;
        auto flush = [&]() { if (inRegion && !rSample.empty()) regs.push_back({cur, rSample}); inRegion = false; };
        size_t p = 0;
        while (p < sfz.size()) {
            size_t e = sfz.find('\n', p); if (e == std::string::npos) e = sfz.size(); std::string line = sfz.substr(p, e - p); p = e + 1;
            const size_t cm = line.find("//"); if (cm != std::string::npos && (cm == 0 || line[cm - 1] == ' ' || line[cm - 1] == '\t')) line = line.substr(0, cm);
            size_t q = 0;
            while (q < line.size()) {
                if (line[q] == '<') { const size_t z = line.find('>', q); const std::string h = line.substr(q + 1, z == std::string::npos ? 0 : z - q - 1);
                    if (h == "region") { flush(); cur = grp; rSample = gSample; inRegion = true; } else if (h == "group" || h == "global" || h == "master") { flush(); grp = SampleSet::Reg{}; gSample.clear(); }
                    q = z == std::string::npos ? line.size() : z + 1; continue; }
                if (std::isspace((unsigned char)line[q])) { ++q; continue; }
                const size_t eq = line.find('=', q); if (eq == std::string::npos) break;
                const std::string k = line.substr(q, eq - q);
                size_t ve = eq + 1, nx = line.size();   // the value runs to the next "word=" (sample paths may hold spaces)
                for (size_t j = eq + 1; j < line.size(); ++j) if (line[j] == '<') { nx = j; break; } else if (std::isspace((unsigned char)line[j])) { size_t w = j; while (w < line.size() && std::isspace((unsigned char)line[w])) ++w; size_t t = w; while (t < line.size() && (std::isalnum((unsigned char)line[t]) || line[t] == '_')) ++t; if (t < line.size() && line[t] == '=' && t > w) { nx = j; break; } }
                std::string v = line.substr(ve, nx - ve); while (!v.empty() && std::isspace((unsigned char)v.back())) v.pop_back();
                SampleSet::Reg& R = inRegion ? cur : grp;
                if (k == "sample") (inRegion ? rSample : gSample) = v;
                else if (k == "lokey") R.lo = noteNum(v); else if (k == "hikey") R.hi = noteNum(v); else if (k == "key") { R.lo = R.hi = R.key = noteNum(v); }
                else if (k == "pitch_keycenter") R.key = noteNum(v); else if (k == "lovel") R.lv = std::atoi(v.c_str()); else if (k == "hivel") R.hv = std::atoi(v.c_str());
                else if (k == "tune") R.tune = (float)std::atof(v.c_str()); else if (k == "volume") R.gain = std::pow(10.f, (float)std::atof(v.c_str()) / 20.f);
                else if (k == "loop_start" || k == "loopstart") R.ls = std::atoi(v.c_str()); else if (k == "loop_end" || k == "loopend") R.le = std::atoi(v.c_str());
                else if (k == "loop_mode" || k == "loopmode") R.mode = (v == "loop_continuous" || v == "loop_sustain") ? 1 : 0;
                q = nx;
            }
        }
        flush();
        // a huge set (many velocity layers) keeps only the loudest layer, so it fits on an iPad
        int top = 0; for (auto& r : regs) top = std::max(top, r.first.hv);
        const bool trim = regs.size() > 48;
        std::vector<std::string> names; std::vector<int> idx;
        for (auto& r : regs) { if (trim && r.first.hv < top) continue; const std::string rel = normPath(base + r.second); int a = -1;
            for (size_t j = 0; j < names.size(); ++j) if (names[j] == rel) { a = idx[j]; break; }
            if (a < 0) { if (frames > 40000000) break; a = readAudio({rel}, r.second); names.push_back(rel); idx.push_back(a); }
            if (a >= 0) { r.first.a = a; set->reg.push_back(r.first); } }
        if (trim && log) *log += "multisample: loudest layer only\n";
    }
    if (missing && log) *log += (missing == 1 ? "missing sample " + firstMissing : std::to_string(missing) + " samples missing (" + firstMissing + " …)") + "\n";
    return set;
}

void Synth::prepare(float sr, int maxBlock) { sr_ = sr; maxBlock_ = std::max(16, maxBlock); mL_.assign(maxBlock_, 0.f); mR_.assign(maxBlock_, 0.f); xL_.assign(maxBlock_, 0.f); xR_.assign(maxBlock_, 0.f); dryL_.assign(maxBlock_, 0.f); dryR_.assign(maxBlock_, 0.f); fx_.prepare(sr_, maxBlock_); fxTail_ = 0;
    for (int b = 0; b < 2; ++b) { busL_[b].assign(maxBlock_, 0.f); busR_[b].assign(maxBlock_, 0.f); busFx_[b].prepare(sr_, maxBlock_); } for (auto& v : v_) v = Voice{}; held_.clear(); held_.reserve(128); }

bool Synth::setPreset(const PresetFile& f, const FileLoader& load, std::string* log) {
    const Value& P = f.patch; tables_.clear(); tables_.reserve(4); mods.clear();
    name = f.meta["presetName"].strOr(P["presetName"].strOr("serum"));
    auto L = [&](const std::string& m) { if (log) *log += m + "\n"; };
    for (int i = 0; i < 3; ++i) {
        const Value& O = P["Oscillator" + std::to_string(i)]; const Value& W = O["WTOsc" + std::to_string(i)]; Osc& o = osc[i]; o = Osc{};
        o.on = num(O, "kParamEnable", i == 0 ? 1.f : 0.f) > .5f;
        o.vol = num(O, "kParamVolume", .75f); o.pan = num(O, "kParamPan", 0) / 50.f; o.oct = num(O, "kParamOctave", 0); o.semi = num(O, "kParamPitch", 0);
        o.fine = num(O, "kParamFine", 0); o.coarse = num(O, "kParamCoarsePit", 0); o.uni = std::max(1, std::min(16, (int)std::lround(num(O, "kParamUnison", 1))));
        o.detune = num(O, "kParamDetune", .25f); o.blend = num(O, "kParamDetuneWid", 75) / 100.f; o.width = num(O, "kParamUnisonStereo", 100) / 100.f;
        o.pos = num(W, "kParamTablePos", 1); o.warp = num(W, "kParamWarp", 0); o.warp2 = num(W, "kParamWarp2", 0);
        o.warpMode = warpId(str(W, "kParamWarpMenu", "")); o.warpMode2 = warpId(str(W, "kParamWarpMenu2", ""));
        o.randPhase = num(W, "kParamRandomPhase", 100) / 100.f; o.phase = num(W, "kParamInitialPhase", 0) / 360.f;
        const Value& R = P["RoutingSlot" + std::to_string(i)]; const std::string rd = str(R, "kParamRoutingDest", i == 0 ? "kRoutingDestFilter" : "kRoutingDestMaster");   // osc A into filter 1, the rest to main (guide p. 31)
        o.route = rd == "kRoutingDestFilter" ? 1 : rd == "kRoutingDestNone" ? -1 : rd == "kRoutingDestDirect" ? 2 : 0; o.bal = num(R, "kParamFilterBalance", -100) / 100.f; o.bus[0] = num(R, "kParamFXBus1Level", 0) / 100.f; o.bus[1] = num(R, "kParamFXBus2Level", 0) / 100.f;
        { const std::string ty = str(O, "kParamType", "kOsc_WT");
          if (ty == "kOsc_Sample" || ty == "kOsc_MultiSample" || ty == "kOsc_Spectral" || ty == "kOsc_Granular") { o.kind = ty == "kOsc_MultiSample" ? 2 : ty == "kOsc_Granular" ? 3 : 1;
              if (ty == "kOsc_Spectral" && o.on) L("osc " + std::to_string(i) + ": spectral played as a sample (close, not exact)");
              if (ty == "kOsc_Spectral" && std::fabs(num(O, "kParamScanRate", 100)) < 50) {   // (v446) a frozen / slow spectral scan: pitched grains at the position (a plain sample read barely moved and gave rumble)
                  o.kind = 3; o.gDens = 45; o.gLen = .6f; o.gRandPos = .02f; o.gRandPan = .3f; o.gRandPitch = 0; o.gManual = true; o.gPos = num(O, "kParamStart", 0) / 100.f; }
              if (o.kind == 3 && ty == "kOsc_Granular") { const Value& G = O["GranularOsc" + std::to_string(i)]; o.gDens = num(G, "kParamDensity", 0); o.gLen = num(G, "kParamGrainLength", 1); o.gRandPos = num(G, "kParamRandomOffset", 0) / 100.f;
                  o.gRandPan = num(G, "kParamRandomPan", 0) / 100.f; o.gRandPitch = num(G, "kParamRandomPitch", 0); o.gPos = num(O, "kParamPosition", 0) / 100.f; o.gManual = num(O, "kParamManualPositionMode", 0) > .5f; }
              o.sStart = num(O, "kParamStart", 0) / 100.f; o.sEnd = num(O, "kParamEnd", 100) / 100.f; o.lStart = num(O, "kParamLoopStart", 0) / 100.f; o.lEnd = num(O, "kParamLoopEnd", 100) / 100.f;
              o.speed = num(O, "kParamScanRate", 100) / 100.f; o.randStart = num(O, "kParamRandomStart", 0) / 100.f; o.keytrack = num(O, "kParamPitchTrack", 1) > .5f;
              const std::string lm = str(O, "kParamLoopMode", ty == "kOsc_Spectral" ? "kForward" : ""); o.loop = lm == "kForward" ? 1 : lm == "kPingPong" ? 2 : lm == "kReverse" ? 3 : lm == "kTailed" ? 4 : lm == "kOff" ? 0 : -1;
              if (o.on) { o.ss = loadSamples(O, i, o.kind == 2 ? 2 : 1, load, log); if (!o.ss || o.ss->reg.empty()) { L("osc " + std::to_string(i) + ": samples missing"); o.on = false; } }
              continue; }
          if (ty != "kOsc_WT" && ty != "kOsc_Wavetable") { if (o.on) L("osc " + std::to_string(i) + " type " + ty + " not yet"); o.on = false; } }
        // (v448) an oscillator that is off still gets its table, so the editor can switch it on
        auto tp = std::make_shared<Table>(); Table& t = *tp; bool ok = false;
        const Value& emb = W["embeddedWTData"];
        if (emb.type == Value::Array && emb.arr.size() >= 64) { std::vector<float> s(emb.arr.size()); for (size_t k = 0; k < s.size(); ++k) s[k] = (float)emb.arr[k].num; t.fromSamples(s.data(), s.size()); ok = true; }
        else if (emb.type == Value::String && emb.str.size() >= 256) { t.fromSamples((const float*)emb.str.data(), emb.str.size() / 4); ok = true; }
        std::string rel = W["relativePathToWT"].strOr("");
        if (!ok && !rel.empty()) { while (!rel.empty() && rel[0] == '/') rel.erase(0, 1); std::string bytes; if (load && load("Tables/" + rel, bytes) && t.loadWav(bytes)) ok = true; else if (o.on) L("missing table " + rel); }
        if (!ok) { std::vector<float> saw(Table::N); for (int k = 0; k < Table::N; ++k) saw[k] = 1.f - 2.f * k / Table::N; t.fromSamples(saw.data(), saw.size()); }
        o.table = (int)tables_.size(); tables_.push_back(std::move(tp));
    }
    { const Value& O = P["Oscillator4"]; sub = Sub{}; sub.on = num(O, "kParamEnable", 0) > .5f; sub.vol = num(O, "kParamVolume", .75f); sub.oct = num(O, "kParamOctave", 0); sub.pan = num(O, "kParamPan", 0) / 50.f;
      const std::string s = str(O["SubOsc4"], "kParamShape", "kSine"); sub.shape = s == "kTriangle" ? 1 : s == "kSaw" ? 2 : s == "kSquare" ? 3 : s == "kPulse" ? 4 : s == "kRoundRect" ? 5 : 0;
      const Value& R = P["RoutingSlot4"]; const std::string rd = str(R, "kParamRoutingDest", "kRoutingDestMaster"); sub.route = rd == "kRoutingDestFilter" ? 1 : rd == "kRoutingDestNone" ? -1 : rd == "kRoutingDestDirect" ? 2 : 0; sub.bal = num(R, "kParamFilterBalance", -100) / 100.f; sub.bus[0] = num(R, "kParamFXBus1Level", 0) / 100.f; sub.bus[1] = num(R, "kParamFXBus2Level", 0) / 100.f; }
    { const Value& O = P["Oscillator3"]; noise = Noise{}; noise.on = num(O, "kParamEnable", 0) > .5f; noise.vol = num(O, "kParamVolume", .75f); noise.pan = num(O, "kParamPan", 0) / 50.f;
      const std::string s = str(O["NoiseOsc3"], "kParamNoiseType", ""); noise.type = s == "Pink" ? 1 : s == "Brown" ? 2 : s == "Geiger" ? 3 : 0; noise.color = num(O["NoiseOsc3"], "kParamColor", .5f);
      { std::string rel = O["NoiseOsc3"]["relativePathToNoiseSample"].strOr(""); while (!rel.empty() && rel[0] == '/') rel.erase(0, 1); nsmp_.reset();
        if (noise.on && pp(O["NoiseOsc3"])["kParamNoiseType"].type != Value::String && !rel.empty()) {   // a noise sample (Serum's Noises folder)
            std::string bytes; auto v = std::make_shared<std::vector<float>>(); int rate = 44100; bool ok = false;
            for (const std::string& pre : {std::string("Samples/Factory Non-Tonal/Noises/"), std::string("Samples/"), std::string()})
                if (load && load(pre + rel, bytes) && decodeWav(bytes, *v, rate)) { ok = true; break; }
            if (ok) { nsmp_ = v; nsmpRate_ = (float)rate; noise.type = 4; } else L("missing noise " + rel);
        } }
      const Value& R = P["RoutingSlot3"]; const std::string rd = str(R, "kParamRoutingDest", "kRoutingDestMaster"); noise.route = rd == "kRoutingDestFilter" ? 1 : rd == "kRoutingDestNone" ? -1 : rd == "kRoutingDestDirect" ? 2 : 0; noise.bal = num(R, "kParamFilterBalance", -100) / 100.f; noise.bus[0] = num(R, "kParamFXBus1Level", 0) / 100.f; noise.bus[1] = num(R, "kParamFXBus2Level", 0) / 100.f; }
    for (int i = 0; i < 2; ++i) { const Value& F = P["VoiceFilter" + std::to_string(i)]; Filt& q = filt[i]; q = Filt{};
        q.on = num(F, "kParamEnable", 0) > .5f; q.type = filtId(str(F, "kParamType", "")); q.freq = num(F, "kParamFreq", .5f); q.reso = num(F, "kParamReso", 10) / 100.f;
        q.drive = num(F, "kParamDrive", 0) / 100.f; q.var = num(F, "kParamVar", 0) / 100.f; q.wet = num(F, "kParamWet", 100) / 100.f; q.keytrack = num(F, "kParamKeyTrack", 0) > .5f;
        const std::string rd = str(P["RoutingSlot" + std::to_string(5 + i)], "kParamRoutingDest", "kRoutingDestMaster");   // slots 5 / 6: the filters' own outputs
        q.route = rd == "kRoutingDestNone" ? -1 : (rd == "kRoutingDestFilter" && i == 0) ? 1 : rd == "kRoutingDestDirect" ? 2 : 0; }
    for (int i = 0; i < 4; ++i) { const Value& E = P["Env" + std::to_string(i)]; Env& e = env[i]; e = Env{};
        e.a = num(E, "kParamAttack", .0005f); e.h = num(E, "kParamHold", 0); e.d = num(E, "kParamDecay", 1); e.s = num(E, "kParamSustain", 1); e.r = num(E, "kParamRelease", .015f);
        e.c1 = num(E, "kParamCurve1", 50); e.c2 = num(E, "kParamCurve2", 66.6f); e.c3 = num(E, "kParamCurve3", 66.6f); }
    for (int i = 0; i < 10; ++i) { const Value& F = P["LFO" + std::to_string(i)]; Lfo& l = lfo[i]; l = Lfo{};
        l.sync = num(F, "kParamBeatSync", 1) > .5f; l.rate = num(F, "kParamRate", 1); l.x10 = num(F, "kParamRate10x", 0) > .5f; l.dotted = num(F, "kParamDotted", 0) > .5f; l.triplet = num(F, "kParamTriplets", 0) > .5f;
        const std::string m = str(F, "kParamMode", "Trigger"); l.mode = m == "Free" ? 1 : m == "Envelope" ? 2 : 0; l.rise = num(F, "kParamRise", 0); l.delay = num(F, "kParamDelay", 0); l.smooth = num(F, "kParamSmooth", 0) / 100.f; l.phase = num(F, "kParamPhase", 0) / 360.f;
        const Value& C = F["curveData"]; const Value &X = C["xVals"], &Y = C["yVals"], &K = C["curveVals"];
        if (X.arr.size() >= 2 && X.arr.size() == Y.arr.size()) for (size_t k = 0; k < X.arr.size(); ++k) { l.shape.x.push_back((float)X.arr[k].num); l.shape.y.push_back((float)Y.arr[k].num); l.shape.c.push_back(k < K.arr.size() ? (float)K.arr[k].num : .5f); } }
    for (int i = 0; i < 8; ++i) macro[i] = num(P["Macro" + std::to_string(i)], "kParamValue", 0) / 100.f;
    for (int i = 0; i < 64; ++i) { const Value& M = P["ModSlot" + std::to_string(i)]; if (!M.has("source")) continue; Mod m;
        m.src = (int)M["source"][0].numOr(0); m.aux = (int)M["source"][1].numOr(0); m.dtype = modType(M["destModuleTypeString"].strOr("")); m.did = (int)M["destModuleID"].numOr(0);
        m.dparam = m.dtype >= 0 ? modParam(m.dtype, M["destModuleParamName"].strOr("")) : -1; m.amount = num(M, "kParamAmount", 0) / 100.f; m.bipolar = num(M, "kParamBipolar", 0) > .5f; m.auxInv = num(M, "kParamAuxInverted", 0) > .5f;
        if (num(M, "kParamMainCurveData", 0) > .5f) { const Value& C = M["flex"][0]; const Value &X = C["xVals"], &Y = C["yVals"], &K = C["curveVals"];   // (v444) the slot's curve
            if (X.arr.size() >= 2 && X.arr.size() == Y.arr.size()) for (size_t k = 0; k < X.arr.size(); ++k) { m.curve.x.push_back((float)X.arr[k].num); m.curve.y.push_back((float)Y.arr[k].num); m.curve.c.push_back(k < K.arr.size() ? (float)K.arr[k].num : .5f); } }
        if (num(M, "kParamBypass", 0) > .5f || m.dparam < 0 || m.src <= 0 || m.amount == 0) continue; mods.push_back(m); }
    const Value& G = P["Global0"];
    master = num(G, "kParamMasterVolume", .7f); mono = num(G, "kParamMonoToggle", 0) > .5f; legato = num(G, "kParamLegato", 0) > .5f; porta = num(G, "kParamPortamentoTime", 0);
    portaAlways = num(G, "kParamPortaAlways", 0) > .5f; poly = std::max(1, std::min(32, (int)std::lround(num(G, "kParamPolyCount", 8)))); transpose = num(G, "kParamTranspose", 0);
    fx_ = FxRack{}; fx_.build(P["FXRack0"], log, load); fx_.prepare(sr_, maxBlock_); fxTail_ = 0;   // (v441) the main effects rack
    fxMods_.clear();   // (v445) modulation of the main rack's knobs
    for (int i = 0; i < 64; ++i) { const Value& M = P["ModSlot" + std::to_string(i)]; if (!M.has("source")) continue; const std::string ty = M["destModuleTypeString"].strOr("");
        if (ty.compare(0, 2, "FX") != 0 || num(M, "kParamBypass", 0) > .5f) continue;
        FxMod f; f.slot = fx_.find((int)M["destModuleID"].numOr(-1)); if (f.slot < 0) continue;
        f.param = FxRack::target(fx_.m[f.slot].kind, M["destModuleParamName"].strOr(""), f.range, f.logHz); if (f.param == -100) continue;
        f.src = (int)M["source"][0].numOr(0); f.aux = (int)M["source"][1].numOr(0); f.amount = num(M, "kParamAmount", 0) / 100.f; f.bipolar = num(M, "kParamBipolar", 0) > .5f; f.auxInv = num(M, "kParamAuxInverted", 0) > .5f;
        if (f.src <= 0 || f.amount == 0) continue;
        if (num(M, "kParamMainCurveData", 0) > .5f) { const Value& C = M["flex"][0]; const Value &X = C["xVals"], &Y = C["yVals"], &K = C["curveVals"];
            if (X.arr.size() >= 2 && X.arr.size() == Y.arr.size()) for (size_t k = 0; k < X.arr.size(); ++k) { f.curve.x.push_back((float)X.arr[k].num); f.curve.y.push_back((float)Y.arr[k].num); f.curve.c.push_back(k < K.arr.size() ? (float)K.arr[k].num : .5f); } }
        f.base = f.param >= 0 ? fx_.m[f.slot].p[f.param] : 0; fxMods_.push_back(f); }
    trim_ = 1;
    for (int b = 0; b < 2; ++b) { busFx_[b] = FxRack{}; busOn_[b] = osc[0].bus[b] > 0 || osc[1].bus[b] > 0 || osc[2].bus[b] > 0 || sub.bus[b] > 0 || noise.bus[b] > 0;
        if (busOn_[b]) busFx_[b].build(P["FXRack" + std::to_string(b + 1)], log, load); busFx_[b].prepare(sr_, maxBlock_); }
    for (auto& v : v_) v = Voice{}; held_.clear();
    return true;
}

void Synth::start(Voice& v, int note, float vel, bool retrig) {
    v.note = note; v.vel = vel; v.target = (float)note + transpose; v.released = false;
    if (retrig || !v.active) {
        if (!v.active || effPorta() <= 0 || !(portaAlways || effMono())) v.pitch = v.target;
        v.active = true; v.age = ++age_;
        for (int e = 0; e < 4; ++e) { v.env[e].stage = 1; v.env[e].t = 0; v.env[e].from = v.env[e].v; }
        for (int l = 0; l < 10; ++l) if (lfo[l].mode != 1) v.lfoPh[l] = lfo[l].phase;
        v.lfoT = 0; v.rnd1 = rnd(); v.rnd2 = rnd(); alt_ = 1 - alt_; v.alt = alt_;
        for (int o = 0; o < 3; ++o) for (int u = 0; u < 16; ++u) { const float ph0 = osc[o].randPhase > 0 ? osc[o].phase + osc[o].randPhase * rnd() : osc[o].phase; v.ph[o][u] = ph0 - std::floor(ph0); }
        v.subPh = 0; if (nsmp_ && !nsmp_->empty()) v.npos = rnd() * nsmp_->size();
        for (int o = 0; o < 3; ++o) { v.sreg[o] = -1; const Osc& O = osc[o]; if (!O.kind || !O.ss) continue;   // (v442) the region for this key and velocity, the read heads
            v.sreg[o] = O.ss->pick(note, (int)std::lround(vel * 127)); if (v.sreg[o] < 0) continue;
            for (int g = 0; g < 12; ++g) v.gAge[o][g] = v.gLenS[o][g] = 0; v.gNext = 0;
            const int N = (int)O.ss->au[O.ss->reg[v.sreg[o]].a]->L.size(); const bool rev = O.loop == 3;
            for (int u = 0; u < 16; ++u) { const double st = std::min(.999, (double)O.sStart + O.randStart * rnd()) * N; v.spos[o][u] = rev && O.sStart <= 0 ? N - 3 : st; v.sdir[o][u] = rev ? -1 : 1; } }
    }
}

void Synth::noteOn(int note, float vel) {
    held_.erase(std::remove(held_.begin(), held_.end(), note), held_.end()); held_.push_back(note);
    if (effMono()) { Voice& v = v_[0]; const bool wasOn = v.active && !v.released; const bool leg = effLegato(); start(v, note, vel, !(leg && wasOn)); if (leg && wasOn) { v.target = (float)note + transpose; } return; }
    Voice* best = nullptr;
    for (int i = 0; i < poly; ++i) { Voice& v = v_[i]; if (!v.active) { best = &v; break; } }
    if (!best) { uint32_t oa = UINT32_MAX; for (int i = 0; i < poly; ++i) { Voice& v = v_[i]; const uint32_t a = v.age + (v.released ? 0 : 0x40000000u); if (a < oa) { oa = a; best = &v; } } }
    start(*best, note, vel, true);
}

void Synth::noteOff(int note) {
    held_.erase(std::remove(held_.begin(), held_.end(), note), held_.end());
    if (effMono()) { Voice& v = v_[0]; if (v.note != note) return; if (!held_.empty()) { const int n = held_.back(); if (effLegato()) { v.note = n; v.target = (float)n + transpose; } else start(v, n, v.vel, true); return; } v.released = true; return; }
    for (auto& v : v_) if (v.active && !v.released && v.note == note) v.released = true;
}
void Synth::allNotesOff() { held_.clear(); for (auto& v : v_) if (v.active) v.released = true; }

// one envelope step: attack (curve 1), hold, decay to sustain (curve 2), release (curve 3); 50 = straight
float Synth::envNext(EnvState& e, const Env& p, bool released, float dt, float aM, float dM, float sM, float rM) {
    auto shape = [](float t, float c) { const float k = std::pow(2.f, (c - 50.f) / 12.5f); return std::pow(std::min(1.f, std::max(0.f, t)), k); };
    const float A = knobTime(timeKnob(p.a) + aM), D = knobTime(timeKnob(p.d) + dM), R = knobTime(timeKnob(p.r) + rM), S = std::min(1.f, std::max(0.f, p.s + sM));
    if (released && e.stage > 0 && e.stage < 4) { e.stage = 4; e.t = 0; e.from = e.v; }
    e.t += dt;
    switch (e.stage) {
    case 1: if (A <= 1e-5f || e.t >= A) { e.v = 1; e.stage = 2; e.t = 0; } else e.v = e.from + (1 - e.from) * (1 - shape(1 - e.t / A, p.c1)); break;
    case 2: if (e.t >= p.h) { e.stage = 3; e.t = 0; } e.v = 1; break;
    case 3: e.v = D <= 1e-5f ? S : S + (1 - S) * shape(1 - e.t / D, p.c2); break;
    case 4: e.v = R <= 1e-5f ? 0 : e.from * shape(1 - e.t / R, p.c3); if (e.t >= R) { e.v = 0; e.stage = 0; } break;
    default: e.v = 0;
    }
    return e.v;
}

namespace {
inline float subWave(int s, float p) {
    switch (s) { case 1: return p < .5f ? 4 * p - 1 : 3 - 4 * p; case 2: return 1 - 2 * p; case 3: return p < .5f ? 1 : -1; case 4: return p < .25f ? 1 : -1;
                 case 5: { const float x = std::sin(kTwoPi * p); return std::tanh(3 * x) / std::tanh(3.f); } default: return std::sin(kTwoPi * p); }
}
// zero-delay state-variable filter (12 dB) and a 4-pole ladder (6 / 12 / 18 / 24 dB taps)
struct SVF { static void run(float* s, float x, float g, float k, float& lp, float& bp, float& hp) {
    const float a1 = 1 / (1 + g * (g + k)); hp = (x - (k + g) * s[0] - s[1]) * a1; const float v1 = g * hp + s[0]; bp = v1; const float v2 = g * v1 + s[1]; lp = v2; s[0] = g * hp + v1; s[1] = g * v1 + v2; } };
}

void Synth::renderVoice(Voice& v, float* outL, float* outR, float* xL, float* xR, int n) {
    const int blk = 16; float dt = 1.f / sr_;
    for (int i0 = 0; i0 < n; i0 += blk) {
        const int m = std::min(blk, n - i0), mb = m; const float bdt = m * dt;
        // ---- control rate: pitch glide, envelopes, LFOs, the mod matrix
        if (effPorta() > 0 && v.pitch != v.target) { const float c = 1 - std::exp(-bdt / std::max(1e-4f, effPorta() * .4f)); v.pitch += (v.target - v.pitch) * c; if (std::fabs(v.pitch - v.target) < 1e-3f) v.pitch = v.target; } else v.pitch = v.target;
        float src[64] = {}; v.lfoT += bdt;
        for (int l = 0; l < 10; ++l) { const Lfo& L = lfo[l]; float hz = L.sync ? L.rate * bpm_ / 60.f / 4.f : L.rate * (L.x10 ? 10.f : 1.f); if (L.dotted && L.sync) hz /= 1.5f; if (L.triplet && L.sync) hz *= 1.5f;
            if (L.mode == 2 && v.lfoPh[l] >= 1) v.lfoPh[l] = 1; else { v.lfoPh[l] += hz * bdt; if (L.mode != 2) v.lfoPh[l] -= std::floor(v.lfoPh[l]); else v.lfoPh[l] = std::min(1.f, v.lfoPh[l]); }
            float y = L.shape.value(std::min(.99999f, v.lfoPh[l])); if (v.lfoT < L.delay) y = L.shape.value(0); else if (L.rise > 0 && v.lfoT < L.delay + L.rise) { const float r = (v.lfoT - L.delay) / L.rise; y = L.shape.value(0) * (1 - r) + y * r; }
            if (L.smooth > 0) { const float c = 1 - std::exp(-bdt / (L.smooth * .05f + 1e-4f)); v.lfoOut[l] += (y - v.lfoOut[l]) * c; } else v.lfoOut[l] = y; src[6 + l] = v.lfoOut[l]; }
        src[1] = v.env[0].v; src[2] = v.env[0].v; src[3] = v.env[1].v; src[4] = v.env[2].v; src[5] = v.env[3].v;   // 2 behaves as env 1 in the presets that use it
        src[16] = v.vel; src[17] = (v.note - 60) / 60.f + .5f; src[18] = modWheel_; src[21] = v.rnd1; src[22] = v.rnd2; src[23] = v.alt; src[24] = 1 - v.alt; for (int k = 0; k < 8; ++k) src[25 + k] = user.macro[k] >= 0 ? user.macro[k] : macro[k]; src[38] = 1;
        std::memcpy(v.lastSrc, src, sizeof v.lastSrc);   // (v445) the effects follow the newest voice's sources
        // modulation sums per destination
        float oVol[5] = {}, oPan[5] = {}, oFine[5] = {}, oCoarse[5] = {}, oOct[5] = {}, oSemi[5] = {}, oDet[5] = {}, oWid[5] = {}, oBl[5] = {}, wPos[3] = {}, wW[3] = {}, wW2[3] = {}, fF[2] = {}, fR[2] = {}, fD[2] = {}, fWet[2] = {},
              eA[4] = {}, eD[4] = {}, eS[4] = {}, eR[4] = {}, gVol = 0, gAmp = 0, gTune = bend_;   // (v520) the pitch wheel
        for (const Mod& M : mods) {
            float s = src[std::min(63, M.src)]; if (!M.curve.empty()) s = M.curve.value(std::min(1.f, std::max(0.f, s))); if (M.bipolar) s = s * 2 - 1;
            if (M.aux > 0) { float a = src[std::min(63, M.aux)]; if (M.auxInv) a = 1 - a; s *= a; }
            const float x = s * M.amount; const int id = M.did;
            switch (M.dtype) {
            case 0: if (id >= 0 && id < 5) switch (M.dparam) { case 0: oVol[id] += x; break; case 1: oPan[id] += x * 2; break; case 2: oFine[id] += x * 200; break; case 3: oCoarse[id] += x * 128; break;
                                                       case 4: oOct[id] += x * 8; break; case 5: oSemi[id] += x * 24; break; case 6: oDet[id] += x; break; case 7: oWid[id] += x * 2; break; case 8: oBl[id] += x; break; } break;
            case 1: if (id >= 0 && id < 3) { if (M.dparam == 0) wPos[id] += x * 255; else if (M.dparam == 1) wW[id] += x; else wW2[id] += x; } break;
            case 2: if (id >= 0 && id < 2) { if (M.dparam == 0) fF[id] += x; /* (v446) linear, like the other targets (fitted on Victory's five Logic renders; the old quadratic law made filters far too dark) */ else if (M.dparam == 1) fR[id] += x; else if (M.dparam == 2) fD[id] += x; else if (M.dparam == 3) fWet[id] += x; } break;
            case 3: if (id >= 0 && id < 4) { if (M.dparam == 0) eA[id] += x; else if (M.dparam == 2) eD[id] += x; else if (M.dparam == 3) eS[id] += x; else if (M.dparam == 4) eR[id] += x; } break;
            case 5: if (M.dparam == 0) gVol += x; else if (M.dparam == 1) gAmp += x; else gTune += x * 24; break;
            default: break;
            }
        }
        // envelopes advance (amp env decides when the voice ends)
        for (int e = 0; e < 4; ++e) envNext(v.env[e], env[e], v.released, bdt, eA[e] + (e == 0 ? user.atk : 0), eD[e], eS[e], eR[e] + (e == 0 ? user.rel : 0));
        if (v.env[0].stage == 0) { v.active = false; return; }
        const float amp0 = v.env[0].v, ampEnd = amp0;
        // ---- audio rate
        float bufF[2][blk] = {}, bufFR[2][blk] = {}, bufD[blk] = {}, bufDR[blk] = {}, bufX[blk] = {}, bufXR[blk] = {};
        float bufB[2][blk] = {}, bufBR[2][blk] = {};
        auto mix = [&](int route, float bal, float l, float r, int k, const float* bus) {
            if (bus[0] > 0) { bufB[0][k] += l * bus[0]; bufBR[0][k] += r * bus[0]; } if (bus[1] > 0) { bufB[1][k] += l * bus[1]; bufBR[1][k] += r * bus[1]; }
            if (route < 0) return; if (route == 0) { bufD[k] += l; bufDR[k] += r; return; } if (route == 2) { bufX[k] += l; bufXR[k] += r; return; }
            const float b = std::min(1.f, std::max(-1.f, bal)), a2 = (1 + b) * .5f, a1 = 1 - a2; bufF[0][k] += l * a1; bufFR[0][k] += r * a1; bufF[1][k] += l * a2; bufFR[1][k] += r * a2; };
        for (int o = 0; o < 3; ++o) {
            const Osc& O = osc[o];
            if (O.kind) {   // (v442) a sample / multisample: read heads per unison voice, looped as the preset says
                if (!O.on || !O.ss || v.sreg[o] < 0) continue;
                const SampleSet& SS = *O.ss; const SampleSet::Reg& Rg = SS.reg[v.sreg[o]]; const SampleSet::Audio& A = *SS.au[Rg.a]; const int N = (int)A.L.size(); if (N < 4) continue;
                const bool st = !A.R.empty();
                if (O.kind == 3) {   // granular: windowed grains from the sample, spawned at the density, around the position
                    const float noteG = (O.keytrack ? v.pitch : (float)Rg.key) + O.oct * 12 + oOct[o] * 12 + O.semi + oSemi[o] + (O.coarse + oCoarse[o]) + (O.fine + oFine[o]) / 100.f + gTune;
                    const double rate0 = std::exp2((noteG - Rg.key) / 12.f) * A.rate / sr_;
                    const float vol = std::max(0.f, O.vol + oVol[o]) * Rg.gain, dens = O.gDens > .05f ? O.gDens : 12.f, glen = std::min(1.f, .02f + .1f * std::max(0.f, O.gLen));
                    const int glenS = std::max(32, (int)(glen * sr_)); const double spawn = sr_ / std::max(1.f, dens);
                    const double centre = (O.gManual ? (double)O.gPos : std::fmod(O.gPos + v.lfoT * .05 * O.speed, 1.0)) * N;
                    for (int k = 0; k < m; ++k) {
                        v.gNext -= 1; if (v.gNext <= 0) { v.gNext += spawn; int g = 0; while (g < 12 && v.gAge[o][g] < v.gLenS[o][g]) ++g;
                            if (g < 12) { v.gAge[o][g] = 0; v.gLenS[o][g] = glenS; v.gStart[o][g] = std::min((double)N - 2, std::max(0.0, centre + (rnd() * 2 - 1) * O.gRandPos * N * .5));
                                v.gRate[o][g] = (float)(rate0 * std::exp2((rnd() * 2 - 1) * O.gRandPitch)); const float pn = std::min(1.f, std::max(-1.f, O.pan / 1.f + (rnd() * 2 - 1) * O.gRandPan));
                                v.gPl[o][g] = std::cos((pn + 1) * kPi / 4) * 1.41421f; v.gPr[o][g] = std::sin((pn + 1) * kPi / 4) * 1.41421f; } }
                        float l = 0, r = 0;
                        for (int g = 0; g < 12; ++g) { const int age = v.gAge[o][g], len = v.gLenS[o][g]; if (age >= len) continue;
                            const double at = v.gStart[o][g] + age * (double)v.gRate[o][g]; if (at >= N - 2) { v.gAge[o][g] = len; continue; }
                            const int a = (int)at; const float f = (float)(at - a), w = .5f - .5f * std::cos(2 * kPi * age / len);
                            const float sl = A.L[a] + (A.L[a + 1] - A.L[a]) * f, sr2 = st ? A.R[a] + (A.R[a + 1] - A.R[a]) * f : sl;
                            l += sl * w * v.gPl[o][g]; r += sr2 * w * v.gPr[o][g]; v.gAge[o][g] = age + 1; }
                        const float g2 = vol * .6f / std::sqrt(std::max(1.f, dens * glen));
                        const float hl = l - v.gDc[o][0], hr = r - v.gDc[o][1]; v.gDc[o][0] += hl * .0026f; v.gDc[o][1] += hr * .0026f;   // no DC / sub rumble from the grain windows
                        mix(O.route, O.bal, hl * g2, hr * g2, k, O.bus);
                    }
                    continue;
                }
                const float note = (O.keytrack ? v.pitch : (float)Rg.key) + O.oct * 12 + oOct[o] * 12 + O.semi + oSemi[o] + (O.coarse + oCoarse[o]) + (O.fine + oFine[o]) / 100.f + gTune;
                const double base = std::exp2((note - Rg.key + Rg.tune / 100.f) / 12.f) * A.rate / sr_ * O.speed;
                const float vol = std::max(0.f, O.vol + oVol[o]) * Rg.gain, pan = std::min(1.f, std::max(-1.f, O.pan + oPan[o]));
                const int U = O.uni; const float det = std::max(0.f, O.detune + oDet[o]), cents = 100.f * std::pow(det, 1.4f), wid = std::min(1.f, std::max(-1.f, O.width + oWid[o])), bl = std::min(1.f, std::max(0.f, O.blend + oBl[o]));
                const int lm = O.loop >= 0 ? O.loop : (Rg.mode ? 1 : 0);
                double ls = O.loop >= 0 ? O.lStart * N : (Rg.ls >= 0 ? Rg.ls : 0), le = O.loop >= 0 ? O.lEnd * N : (Rg.le > 0 ? Rg.le : N - 1); if (le > N - 2) le = N - 2; if (le <= ls + 2) { ls = 0; le = N - 2; }
                const double end = std::min((double)N - 2, std::max(2.0, (double)O.sEnd * N));
                float gsum = 0, ug[16], gl[16], gr[16]; double rate[16];
                for (int u = 0; u < U; ++u) { const float off = U > 1 ? (2.f * u / (U - 1) - 1.f) : 0.f; const bool center = U == 1 || (U % 2 == 1 && u == U / 2);
                    rate[u] = base * std::exp2(off * cents / 1200.f); ug[u] = center ? 1.f : (U == 2 ? 1.f : bl); gsum += ug[u] * ug[u];
                    const float pp2 = std::min(1.f, std::max(-1.f, pan + off * wid)); gl[u] = std::cos((pp2 + 1) * kPi / 4) * 1.41421f; gr[u] = std::sin((pp2 + 1) * kPi / 4) * 1.41421f; }
                const float norm = vol / std::sqrt(std::max(1e-6f, gsum));
                for (int u = 0; u < U; ++u) {
                    double ps = v.spos[o][u]; signed char dir = v.sdir[o][u]; if (!dir) continue; const float g = ug[u] * norm;
                    for (int k = 0; k < m; ++k) {
                        const int a = (int)ps; const float f = (float)(ps - a); const int b2 = std::min(N - 1, a + 1);
                        const float l = A.L[a] + (A.L[b2] - A.L[a]) * f, r = st ? A.R[a] + (A.R[b2] - A.R[a]) * f : l;
                        mix(O.route, O.bal, l * g * gl[u], r * g * gr[u], k, O.bus);
                        ps += rate[u] * dir;
                        if (lm == 0) { if (ps >= end || ps < 0) { dir = 0; break; } }
                        else if (lm == 2) { if (ps >= le) { ps = 2 * le - ps; dir = -1; } else if (dir < 0 && ps <= ls) { ps = 2 * ls - ps; dir = 1; } }
                        else if (dir > 0) { if (ps >= le) ps -= le - ls; }
                        else { if (ps <= ls) ps += le - ls; }
                        if (ps < 0) ps = 0; if (ps > N - 2) ps = N - 2;
                    }
                    v.spos[o][u] = ps; v.sdir[o][u] = dir;
                }
                continue;
            }
            if (!O.on || O.table < 0) continue; const Table& T = *tables_[O.table];
            const float note = v.pitch + O.oct * 12 + oOct[o] * 12 + O.semi + oSemi[o] + (O.coarse + oCoarse[o]) + (O.fine + oFine[o]) / 100.f + gTune;
            const float f0 = 440.f * std::exp2((note - 69.f) / 12.f);
            const float vol = std::max(0.f, O.vol + oVol[o]), pan = std::min(1.f, std::max(-1.f, O.pan + oPan[o]));
            const float pos = std::min(1.f, std::max(0.f, (O.pos + wPos[o] - 1.f) / 255.f)) * (T.frames - 1);
            const int fa = (int)pos, fb = std::min(T.frames - 1, fa + 1); const float ff = pos - fa;
            const float warp = std::min(1.f, std::max(0.f, O.warp + wW[o])), warp2 = std::min(1.f, std::max(0.f, O.warp2 + wW2[o]));
            const int U = O.uni; const float det = std::max(0.f, O.detune + oDet[o]), cents = 100.f * std::pow(det, 1.4f), wid = std::min(1.f, std::max(-1.f, O.width + oWid[o])), bl = std::min(1.f, std::max(0.f, O.blend + oBl[o]));
            float gsum = 0; float ug[16], upL[16], upR[16], uinc[16]; int mipk[16];
            for (int u = 0; u < U; ++u) {
                const float off = U > 1 ? (2.f * u / (U - 1) - 1.f) : 0.f; const bool center = U == 1 || (U % 2 == 1 && u == U / 2);
                const float fr = f0 * std::exp2(off * cents / 1200.f); uinc[u] = fr / sr_;
                ug[u] = center ? 1.f : (U == 2 ? 1.f : bl); gsum += ug[u] * ug[u];
                const float p = std::min(1.f, std::max(-1.f, pan + off * wid)); upL[u] = std::cos((p + 1) * kPi / 4) * 1.41421f; upR[u] = std::sin((p + 1) * kPi / 4) * 1.41421f;
                const float harm = sr_ * .5f / std::max(1.f, fr); int k = 0; while (k < Table::Mips - 1 && (float)((Table::N / 2) >> k) > harm) ++k; mipk[u] = k;
            }
            const float norm = vol / std::sqrt(std::max(1e-6f, gsum));
            for (int u = 0; u < U; ++u) {
                const int M = T.len[mipk[u]], msk = M - 1; const float* A = &T.mip[mipk[u]][(size_t)fa * M]; const float* B = &T.mip[mipk[u]][(size_t)fb * M];
                float ph = v.ph[o][u]; const float inc = uinc[u], g = ug[u] * norm;
                for (int k = 0; k < m; ++k) {
                    float p = ph;
                    auto warpPh = [&](int mode, float w, float q) -> float { q = q < 0 ? 0 : q >= 1 ? .99999f : q;   // (v445) a phase past 1 made pow() of a negative number (NaN)
                        switch (mode) { case 1: case 2: return std::fmod(q * (1 + w * 15), 1.f);
                                        case 3: return std::pow(q, 1.f / (1 + w * 4)); case 4: return 1 - std::pow(1 - q, 1.f / (1 + w * 4));
                                        case 5: return q < .5f ? .5f * std::pow(2 * q, 1.f / (1 + w * 4)) : 1 - .5f * std::pow(2 - 2 * q, 1.f / (1 + w * 4));
                                        case 6: return std::min(.99999f, q / std::max(.02f, 1 - w * .98f));
                                        case 11: return q < .5f ? 2 * q : 2 - 2 * q;
                                        case 20: case 21: { const float pd = q < (.5f - w * .45f) ? q * .5f / (.5f - w * .45f) : .5f + (q - (.5f - w * .45f)) * .5f / (.5f + w * .45f); return pd; }
                                        default: return q; } };
                    if (O.warpMode && O.warpMode < 14) p = warpPh(O.warpMode, warp, p); else if (O.warpMode >= 20 && O.warpMode <= 21) p = warpPh(O.warpMode, warp, p);
                    if (O.warpMode2 && O.warpMode2 < 14) p = warpPh(O.warpMode2, warp2, p); else if (O.warpMode2 >= 20 && O.warpMode2 <= 21) p = warpPh(O.warpMode2, warp2, p);
                    const float x = p * M; int i = (int)x; const float fr = x - i; i &= msk; const int j = (i + 1) & msk;
                    float s = (A[i] + (A[j] - A[i]) * fr) * (1 - ff) + (B[i] + (B[j] - B[i]) * fr) * ff;
                    auto dist = [](int mode, float w, float y) { if (mode == 16 || mode == 17) { const float d = 1 + w * 8; return std::tanh(y * d) / std::tanh(d); } if (mode == 18) return std::max(-1.f, std::min(1.f, y * (1 + w * 8))); if (mode == 19) return std::sin(y * (1 + w * 6) * kPi / 2); return y; };
                    s = dist(O.warpMode, warp, s); s = dist(O.warpMode2, warp2, s);
                    mix(O.route, O.bal, s * g * upL[u], s * g * upR[u], k, O.bus);
                    ph += inc; if (ph >= 1) ph -= 1;
                }
                v.ph[o][u] = ph;
            }
            // the table's own low-pass / high-pass warp: a 12 dB filter on this oscillator (stored with the voice's filter state 2..3)
        }
        if (sub.on) { const float note = v.pitch + sub.oct * 12 + oOct[4] * 12 + oCoarse[4] + oFine[4] / 100.f + gTune, inc = 440.f * std::exp2((note - 69.f) / 12.f) / sr_, vol = std::max(0.f, sub.vol + oVol[4]);
            const float p = std::min(1.f, std::max(-1.f, sub.pan + oPan[4])), gl = std::cos((p + 1) * kPi / 4) * 1.41421f, gr = std::sin((p + 1) * kPi / 4) * 1.41421f;
            for (int k = 0; k < m; ++k) { const float s = subWave(sub.shape, v.subPh) * vol; mix(sub.route, sub.bal, s * gl, s * gr, k, sub.bus); v.subPh += inc; if (v.subPh >= 1) v.subPh -= 1; } }
        if (noise.on) { const float vol = std::max(0.f, noise.vol + oVol[3]);
            for (int k = 0; k < m; ++k) { float w = rnd() * 2 - 1; if (noise.type == 1) { v.nzb[0] = .997f * v.nzb[0] + .03f * w; v.nzb[1] = .985f * v.nzb[1] + .03f * w; w = (v.nzb[0] + v.nzb[1] + w * .2f) * 2.f; }
                else if (noise.type == 2) { v.nz = std::max(-1.f, std::min(1.f, v.nz + w * .04f)); w = v.nz; } else if (noise.type == 3) w = rnd() < .002f ? (rnd() * 2 - 1) : 0;
                else if (noise.type == 4 && nsmp_) { const auto& S = *nsmp_; const size_t N = S.size(); size_t a = (size_t)v.npos; const float f = v.npos - a; a %= N;
                    w = S[a] + (S[(a + 1) % N] - S[a]) * f; v.npos += nsmpRate_ / sr_; if (v.npos >= N) v.npos -= N; }
                mix(noise.route, noise.bal, w * vol, w * vol, k, noise.bus); } }
        // ---- the two voice filters: in series (a signal routed to filter 2 enters after filter 1)
        float key = (v.pitch - 60.f) / 12.f;
        for (int fi = 0; fi < 2; ++fi) {
            const Filt& F = filt[fi];
            if (fi == 1) { if (filt[0].route == 1) for (int k = 0; k < m; ++k) { bufF[1][k] += bufF[0][k]; bufFR[1][k] += bufFR[0][k]; } else if (filt[0].route == 0) for (int k = 0; k < m; ++k) { bufD[k] += bufF[0][k]; bufDR[k] += bufFR[0][k]; } else if (filt[0].route == 2) for (int k = 0; k < m; ++k) { bufX[k] += bufF[0][k]; bufXR[k] += bufFR[0][k]; } }
            float* xl = bufF[fi]; float* xr = bufFR[fi];
            if (F.on) {
                const float fn = std::min(1.f, std::max(0.f, F.freq + fF[fi] + user.cut)); const float fk = .75f;   /* (v446) cutoff curve fitted on the five Logic renders */ float hz = 8.f * std::pow(2750.f, std::pow(fn, fk)) * (.6f + std::min(1.f, std::max(0.f, user.tone)) * .8f);   /* (v451) the track's tone, as on the other engines */ if (F.keytrack) hz *= std::exp2(key);
                hz = std::min(hz, sr_ * .45f); const float g = std::tan(kPi * hz / sr_), res = std::min(.99f, std::max(0.f, F.reso + fR[fi] + user.res)), drive = std::max(0.f, F.drive + fD[fi]), wet = std::min(1.f, std::max(0.f, F.wet + fWet[fi]));
                const bool ladder = F.type >= ML6; const float k2 = 2.f - 1.95f * res;
                for (int c = 0; c < 2; ++c) {
                    float* x = c ? xr : xl; float* s = c ? v.f2[fi] : v.f1[fi];
                    for (int k = 0; k < m; ++k) {
                        float in = x[k]; if (drive > 0) in = std::tanh(in * (1 + drive * 6)) / (1 + drive * 2);
                        float y;
                        if (ladder) {   // 4 one-pole stages with feedback (tanh in the loop)
                            const float G = g / (1 + g), fb = res * 3.9f; float u = std::tanh(in - fb * s[3]);
                            float y1 = G * (u - s[0]) + s[0]; s[0] = 2 * y1 - s[0]; (void)0;
                            float y2 = G * (y1 - s[1]) + s[1]; s[1] = 2 * y2 - s[1];
                            float y3 = G * (y2 - s[2]) + s[2]; s[2] = 2 * y3 - s[2];
                            float y4 = G * (y3 - s[3]) + s[3]; s[3] = 2 * y4 - s[3];
                            y = F.type == ML6 ? y1 : F.type == ML12 ? y2 : F.type == ML18 ? y3 : y4; y *= 1 + fb * .5f;
                        } else {
                            float lp, bp, hp; SVF::run(s, in, g, k2, lp, bp, hp);
                            if (F.type == LP24 || F.type == HP24) { float lp2, bp2, hp2; SVF::run(s + 2, F.type == LP24 ? lp : hp, g, k2, lp2, bp2, hp2); y = F.type == LP24 ? lp2 : hp2; }
                            else y = F.type == HP12 ? hp : F.type == BP12 ? bp : F.type == NT12 ? lp + hp : F.type == LP6 ? (lp + bp * .5f) : lp;
                        }
                        x[k] = y * wet + in * (1 - wet);
                    }
                }
            }
        }
        if (filt[1].route < 0) for (int k = 0; k < m; ++k) bufF[1][k] = bufFR[1][k] = 0;
        else if (filt[1].route == 2) for (int k = 0; k < m; ++k) { bufX[k] += bufF[1][k]; bufXR[k] += bufFR[1][k]; bufF[1][k] = bufFR[1][k] = 0; }
        // ---- out: main (oscillators routed there, filter 1 unless it feeds filter 2) + filter 2, the amp envelope, master
        const float mv = std::max(0.f, master + gVol) * std::max(0.f, 1 + gAmp);
        for (int k = 0; k < mb; ++k) { const float a = amp0 + (ampEnd - amp0) * k / mb, g = a * mv;
            outL[i0 + k] += (bufF[1][k] + bufD[k]) * g; outR[i0 + k] += (bufFR[1][k] + bufDR[k]) * g; xL[i0 + k] += bufX[k] * g; xR[i0 + k] += bufXR[k] * g;
            for (int b = 0; b < 2; ++b) { busL_[b][i0 + k] += bufB[b][k] * g; busR_[b][i0 + k] += bufBR[b][k] * g; } }
    }
}

void Synth::setUser(const char* n, float v) {
    if (n[0] == 'p' && n[1] == ':') { setParam(n + 2, v); return; }   // (v448) an editor knob
    if (n[0] == 'm' && n[1] >= '0' && n[1] <= '7' && !n[2]) { user.macro[n[1] - '0'] = v; return; }
    if (!std::strcmp(n, "cut")) user.cut = v; else if (!std::strcmp(n, "res")) user.res = v; else if (!std::strcmp(n, "atk")) user.atk = v;
    else if (!std::strcmp(n, "rel")) user.rel = v; else if (!std::strcmp(n, "fx")) user.fx = v; else if (!std::strcmp(n, "gain")) user.gain = v;
}

void Synth::matchLevel(int note) {
    Synth t(*this); t.prepare(sr_, 512); t.trim_ = 1; t.user = User{}; const int N = (int)(sr_ * 1.6f); std::vector<float> L(N), R(N);
    t.noteOn(note, 100 / 127.f); for (int i = 0; i < N; i += 256) t.process(&L[i], &R[i], std::min(256, N - i));
    double e = 0; float pk = 0; for (int i = 0; i < N; ++i) { const float mm = (L[i] + R[i]) * .5f; e += mm * mm; pk = std::max(pk, std::max(std::fabs(L[i]), std::fabs(R[i]))); }
    const double rms = std::sqrt(e / N);
    // about -20 dBFS RMS over the note, never a peak above -6 dBFS (short plucks and hits are not pushed up into clicks), at most +-24 dB
    float g = rms < 1e-7 ? 1.f : (float)(.1 / rms); if (pk > 1e-6f) g = std::min(g, .5f / pk);
    trim_ = std::min(15.85f, std::max(.063f, g));
}

// voices into the main bus (through the effects rack) and the direct bus (past it); then both onto L / R
void Synth::process(float* L, float* R, int n) {
    const int B = (int)mL_.size(); if (B == 0) return;
    for (int at = 0; at < n; at += B) {
        const int m = std::min(B, n - at); bool any = false;
        std::fill(mL_.begin(), mL_.begin() + m, 0.f); std::fill(mR_.begin(), mR_.begin() + m, 0.f); std::fill(xL_.begin(), xL_.begin() + m, 0.f); std::fill(xR_.begin(), xR_.begin() + m, 0.f);
        for (int b = 0; b < 2; ++b) { std::fill(busL_[b].begin(), busL_[b].begin() + m, 0.f); std::fill(busR_[b].begin(), busR_[b].begin() + m, 0.f); }
        for (auto& v : v_) if (v.active) { renderVoice(v, mL_.data(), mR_.data(), xL_.data(), xR_.data(), m); any = true; }
        if (!fxMods_.empty()) {   // (v445) the rack's knobs follow the newest voice's mod sources
            const Voice* nv = nullptr; for (const auto& v : v_) if (v.active && (!nv || v.age > nv->age)) nv = &v;
            for (auto& x : fx_.m) { x.mw = x.ml = 0; std::memset(x.mp, 0, sizeof x.mp); }
            if (nv) for (const FxMod& f : fxMods_) {
                float s = nv->lastSrc[std::min(63, f.src)]; if (!f.curve.empty()) s = f.curve.value(std::min(1.f, std::max(0.f, s))); if (f.bipolar) s = s * 2 - 1;
                if (f.aux > 0) { float a = nv->lastSrc[std::min(63, f.aux)]; if (f.auxInv) a = 1 - a; s *= a; }
                const float d = s * f.amount; FxModule& x = fx_.m[f.slot];
                if (f.param == -1) x.mw += d; else if (f.param == -2) x.ml += d; else x.mp[f.param] += f.logHz ? f.base * (std::exp2(d * f.range) - 1) : d * f.range; }
        }
        if (!fx_.empty() && (any || fxTail_ > 0)) {   /* the racks stop 12 s after the last voice (reverb and delay tails) */ fx_.bpm = bpm_;
            const float fxm = std::min(1.f, std::max(0.f, user.fx));
            if (fxm < .999f) { std::copy(mL_.begin(), mL_.begin() + m, dryL_.begin()); std::copy(mR_.begin(), mR_.begin() + m, dryR_.begin()); }
            fx_.process(mL_.data(), mR_.data(), m);
            if (fxm < .999f) for (int k = 0; k < m; ++k) { mL_[k] = mL_[k] * fxm + dryL_[k] * (1 - fxm); mR_[k] = mR_[k] * fxm + dryR_[k] * (1 - fxm); } fxTail_ = any ? (int)(sr_ * 12) : fxTail_ - m; }
        for (int b = 0; b < 2; ++b) if (busOn_[b]) { busFx_[b].bpm = bpm_; busFx_[b].process(busL_[b].data(), busR_[b].data(), m); for (int k = 0; k < m; ++k) { mL_[k] += busL_[b][k]; mR_[k] += busR_[b][k]; } }   // buses 1 / 2: their own racks
        const float og = trim_ * std::max(0.f, user.gain);
        // (v448) a safety ceiling: an edit pushed to extremes (fx gains, drive, unison at full) can not get louder than +12 dBFS;
        // below +6 dBFS nothing changes (a level-matched preset peaks at -6 dBFS), above it bends softly towards 4.0
        auto ceil = [](float x) { const float a = std::fabs(x); if (a <= 2.f) return x; const float y = 2.f + 2.f * std::tanh((a - 2.f) * .5f); return x < 0 ? -y : y; };
        if (post.on) {   // (v451) SEQ.3's out row: lowpass (TPT state variable), drive, pan, level – as the page's chain (187 modChain)
            const float hz = std::min(20000.f, std::min(sr_ * .45f, 20.f * std::pow(2.f, std::min(1.f, std::max(0.f, post.cut)) * 10.f))), g = std::tan(kPi * hz / sr_), q = .5f + std::min(1.f, std::max(0.f, post.res)) * 14.f, kk = 1.f / q;
            const float a1 = 1.f / (1.f + g * (g + kk)), drv = std::min(1.f, std::max(0.f, post.drv)), pre = 1.f + drv * 4.f, pst = 1.f / (1.f + drv * 2.f), pan = std::min(1.f, std::max(0.f, post.pan)) * 2.f - 1.f, amp = std::max(0.f, post.amp);
            const float gl = pan <= 0 ? 1.f : 1.f - pan, gr = pan >= 0 ? 1.f : 1.f + pan;   // balance for a stereo source (as Web Audio's StereoPanner on two channels, roughly)
            for (int k = 0; k < m; ++k) { float io[2] = {mL_[k] + xL_[k], mR_[k] + xR_[k]};
                for (int c = 0; c < 2; ++c) { float& s1 = pz_[c][0]; float& s2 = pz_[c][1]; const float v3 = io[c] - s2, v1 = a1 * (s1 + g * v3), v2 = s2 + g * v1; s1 = 2 * v1 - s1; s2 = 2 * v2 - s2; float y = v2;
                    if (drv > .001f) y = std::tanh(y * pre) * pst; io[c] = y; }
                if (!std::isfinite(pz_[0][0] + pz_[0][1] + pz_[1][0] + pz_[1][1])) { pz_[0][0] = pz_[0][1] = pz_[1][0] = pz_[1][1] = 0; }
                L[at + k] += ceil(io[0] * gl * amp * og); R[at + k] += ceil(io[1] * gr * amp * og); }
        } else
        for (int k = 0; k < m; ++k) { L[at + k] += ceil((mL_[k] + xL_[k]) * og); R[at + k] += ceil((mR_[k] + xR_[k]) * og); }
    }
}


// ------------------------------------------------------------------ (v448) the editor's parameters
namespace {
const char* kWarp = "off|sync|sync win|bend +|bend -|bend +/-|pwm|asym +|asym -|asym +/-|flip|mirror|remap|quantize|lpf|hpf|tube|soft|hard|fold|pd|pd 2|fm|fm noise|even / odd";
const char* kFilt = "lp 12|lp 24|lp 6|hp 12|hp 24|bp 12|notch|moog 6|moog 12|moog 18|moog 24";
const char* kRoute = "off|main|filter|direct";
const char* srcName(int s, char* b, size_t n) {
    if (s == 1 || s == 2) return "env 1"; if (s >= 3 && s <= 5) { std::snprintf(b, n, "env %d", s - 1); return b; }
    if (s >= 6 && s <= 15) { std::snprintf(b, n, "lfo %d", s - 5); return b; } if (s == 16) return "velocity"; if (s == 17) return "note"; if (s == 18) return "mod wheel";
    if (s == 21 || s == 22) return "random"; if (s == 23 || s == 24) return "alternate"; if (s >= 25 && s <= 32) { std::snprintf(b, n, "macro %d", s - 24); return b; }
    if (s == 38) return "fixed"; std::snprintf(b, n, "source %d", s); return b;
}
void destName(int t, int id, int prm, char* b, size_t n) {
    static const char* osc[] = {"level", "pan", "fine", "coarse", "octave", "semi", "detune", "stereo", "blend"};
    static const char* wt[] = {"position", "warp", "warp 2"};
    static const char* vf[] = {"cutoff", "reso", "drive", "mix", "var"};
    static const char* en[] = {"attack", "hold", "decay", "sustain", "release"};
    static const char* gl[] = {"master", "amp", "tuning"};
    const char* on = "abc";
    switch (t) {
    case 0: std::snprintf(b, n, "osc %c %s", on[std::max(0, std::min(2, id))], prm >= 0 && prm < 9 ? osc[prm] : "?"); break;
    case 1: std::snprintf(b, n, "osc %c %s", on[std::max(0, std::min(2, id))], prm >= 0 && prm < 3 ? wt[prm] : "?"); break;
    case 2: std::snprintf(b, n, "filter %d %s", id + 1, prm >= 0 && prm < 5 ? vf[prm] : "?"); break;
    case 3: std::snprintf(b, n, "env %d %s", id + 1, prm >= 0 && prm < 5 ? en[prm] : "?"); break;
    case 4: std::snprintf(b, n, "lfo %d rate", id + 1); break;
    case 5: std::snprintf(b, n, "%s", prm >= 0 && prm < 3 ? gl[prm] : "global"); break;
    case 6: std::snprintf(b, n, "sub %s", prm >= 0 && prm < 9 ? osc[prm] : "?"); break;
    case 7: std::snprintf(b, n, "noise %s", prm >= 0 && prm < 9 ? osc[prm] : "?"); break;
    default: std::snprintf(b, n, "?"); }
}
struct PRef { float* f = nullptr; int* i = nullptr; bool* b = nullptr; };
} // namespace

// f(key, label, section, unit, opts, lo, hi, kind, ref) for every knob; only = the key's first letter (0: all)
template <class F> void Synth::visitParams(char only, F&& f) {
    char k[24], l[64], sct[40];
    auto FL = [&](float& r, const char* key, const char* lab, const char* u, float lo, float hi) { PRef p; p.f = &r; f(key, lab, sct, u, "", lo, hi, 'f', p); };
    auto IN = [&](int& r, const char* key, const char* lab, const char* u, float lo, float hi, const char* opts) { PRef p; p.i = &r; f(key, lab, sct, u, opts ? opts : "", lo, hi, opts ? 'e' : 'i', p); };
    auto BO = [&](bool& r, const char* key, const char* lab) { PRef p; p.b = &r; f(key, lab, sct, "", "", 0, 1, 'b', p); };
#define KEY(...) (std::snprintf(k, sizeof k, __VA_ARGS__), k)
    if (!only || only == 'o') for (int i = 0; i < 3; ++i) { Osc& o = osc[i]; std::snprintf(sct, sizeof sct, "osc %c", "abc"[i]);
        BO(o.on, KEY("o%d.on", i), "on"); FL(o.vol, KEY("o%d.vol", i), "level", "%", 0, 1); FL(o.pan, KEY("o%d.pan", i), "pan", "", -1, 1);
        FL(o.oct, KEY("o%d.oct", i), "octave", "", -4, 4); FL(o.semi, KEY("o%d.semi", i), "semi", "st", -12, 12); FL(o.fine, KEY("o%d.fine", i), "fine", "ct", -100, 100);
        if (o.kind == 0) { FL(o.pos, KEY("o%d.pos", i), "position", "", 1, 256); IN(o.warpMode, KEY("o%d.wm", i), "warp", "", 0, 24, kWarp); FL(o.warp, KEY("o%d.warp", i), "warp amount", "%", 0, 1);
            IN(o.warpMode2, KEY("o%d.wm2", i), "warp 2", "", 0, 24, kWarp); FL(o.warp2, KEY("o%d.warp2", i), "warp 2 amount", "%", 0, 1); FL(o.phase, KEY("o%d.ph", i), "phase", "%", 0, 1); FL(o.randPhase, KEY("o%d.rph", i), "rand phase", "%", 0, 1); }
        else if (o.kind == 3) { FL(o.gPos, KEY("o%d.gpos", i), "position", "%", 0, 1); FL(o.gDens, KEY("o%d.gden", i), "density", "", 1, 100); FL(o.gLen, KEY("o%d.glen", i), "grain length", "", 0, 10);
            FL(o.gRandPos, KEY("o%d.grp", i), "rand position", "%", 0, 1); FL(o.gRandPitch, KEY("o%d.grt", i), "rand pitch", "", 0, 2); FL(o.gRandPan, KEY("o%d.grn", i), "rand pan", "%", 0, 1); }
        else { FL(o.sStart, KEY("o%d.ss", i), "start", "%", 0, 1); FL(o.sEnd, KEY("o%d.se", i), "end", "%", 0, 1); FL(o.randStart, KEY("o%d.rs", i), "rand start", "%", 0, 1); }
        IN(o.uni, KEY("o%d.uni", i), "unison", "", 1, 16, nullptr); FL(o.detune, KEY("o%d.det", i), "detune", "%", 0, 1); FL(o.blend, KEY("o%d.bl", i), "blend", "%", 0, 1); FL(o.width, KEY("o%d.wid", i), "stereo", "%", 0, 1);
        IN(o.route, KEY("o%d.rt", i), "to", "", -1, 2, kRoute); FL(o.bal, KEY("o%d.bal", i), "filter 1 / 2", "", -1, 1); }
    if (!only || only == 's') { std::snprintf(sct, sizeof sct, "sub"); BO(sub.on, "sub.on", "on"); IN(sub.shape, "sub.sh", "shape", "", 0, 5, "sine|triangle|saw|square|pulse|round"); FL(sub.vol, "sub.vol", "level", "%", 0, 1);
        FL(sub.oct, "sub.oct", "octave", "", -4, 4); FL(sub.pan, "sub.pan", "pan", "", -1, 1); IN(sub.route, "sub.rt", "to", "", -1, 2, kRoute); }
    if (!only || only == 'n') { std::snprintf(sct, sizeof sct, "noise"); BO(noise.on, "nz.on", "on"); if (noise.type < 4) IN(noise.type, "nz.ty", "type", "", 0, 3, "white|pink|brown|geiger");
        FL(noise.vol, "nz.vol", "level", "%", 0, 1); FL(noise.color, "nz.col", "color", "%", 0, 1); FL(noise.pan, "nz.pan", "pan", "", -1, 1); IN(noise.route, "nz.rt", "to", "", -1, 2, kRoute); }
    if (!only || only == 'f') for (int i = 0; i < 2; ++i) { Filt& q = filt[i]; std::snprintf(sct, sizeof sct, "filter %d", i + 1);
        BO(q.on, KEY("f%d.on", i), "on"); IN(q.type, KEY("f%d.ty", i), "type", "", 0, 10, kFilt); FL(q.freq, KEY("f%d.freq", i), "cutoff", "%", 0, 1); FL(q.reso, KEY("f%d.res", i), "reso", "%", 0, 1);
        FL(q.drive, KEY("f%d.drv", i), "drive", "%", 0, 1); FL(q.var, KEY("f%d.var", i), "var", "%", 0, 1); FL(q.wet, KEY("f%d.mix", i), "mix", "%", 0, 1); BO(q.keytrack, KEY("f%d.kt", i), "key track");
        if (i == 0) IN(q.route, "f0.rt", "to", "", -1, 2, "off|main|filter 2|direct"); else IN(q.route, "f1.rt", "to", "", -1, 2, "off|main|main|direct"); }
    if (!only || only == 'e') for (int i = 0; i < 4; ++i) { Env& e = env[i]; std::snprintf(sct, sizeof sct, "env %d", i + 1);
        FL(e.a, KEY("e%d.a", i), "attack", "s", 0, 32); FL(e.h, KEY("e%d.h", i), "hold", "s", 0, 32); FL(e.d, KEY("e%d.d", i), "decay", "s", 0, 32); FL(e.s, KEY("e%d.s", i), "sustain", "%", 0, 1); FL(e.r, KEY("e%d.r", i), "release", "s", 0, 32);
        FL(e.c1, KEY("e%d.c1", i), "attack curve", "", 0, 100); FL(e.c2, KEY("e%d.c2", i), "decay curve", "", 0, 100); FL(e.c3, KEY("e%d.c3", i), "release curve", "", 0, 100); }
    if (!only || only == 'l') for (int i = 0; i < 10; ++i) { Lfo& q = lfo[i]; std::snprintf(sct, sizeof sct, "lfo %d", i + 1);
        BO(q.sync, KEY("l%d.sync", i), "sync"); FL(q.rate, KEY("l%d.rate", i), q.sync ? "per bar" : "rate", q.sync ? "" : "hz", .01f, 64); IN(q.mode, KEY("l%d.mode", i), "mode", "", 0, 2, "trigger|free|envelope");
        FL(q.rise, KEY("l%d.rise", i), "rise", "s", 0, 8); FL(q.delay, KEY("l%d.dly", i), "delay", "s", 0, 8); FL(q.smooth, KEY("l%d.sm", i), "smooth", "%", 0, 1); FL(q.phase, KEY("l%d.ph", i), "phase", "%", 0, 1); }
    if (!only || only == 'm') { std::snprintf(sct, sizeof sct, "matrix"); char a[24];
        for (size_t i = 0; i < mods.size() && i < 64; ++i) { Mod& m = mods[i]; char d[40]; destName(m.dtype, m.did, m.dparam, d, sizeof d); std::snprintf(l, sizeof l, "%s → %s", srcName(m.src, a, sizeof a), d);
            FL(m.amount, KEY("m%d.amt", (int)i), l, "%", -1, 1); } }
    if (!only || only == 'x') for (size_t i = 0; i < fx_.m.size() && i < 32; ++i) { FxModule& x = fx_.m[i];
        if (x.kind == FxModule::Split || x.kind == FxModule::Split3 || x.kind == FxModule::SplitMS || x.kind == FxModule::None) continue;
        std::snprintf(sct, sizeof sct, "fx %d · %s", (int)i + 1, FxRack::kindName(x.kind));
        { PRef p; p.b = &x.off; f(KEY("x%d.on", (int)i), "on", sct, "", "", 0, 1, 'B', p); }   // 'B': on/off shown inverted (the module stores "off")
        const FxRack::Knob* kn = nullptr; const int nk = FxRack::knobs(x.kind, kn);
        for (int j = 0; j < nk; ++j) { if (kn[j].idx < 0) FL(x.wet, KEY("x%d.wet", (int)i), kn[j].label, kn[j].unit, kn[j].lo, kn[j].hi); else FL(x.p[kn[j].idx], KEY("x%d.p%d", (int)i, kn[j].idx), kn[j].label, kn[j].unit, kn[j].lo, kn[j].hi); } }
    if (!only || only == 'g') { std::snprintf(sct, sizeof sct, "global"); FL(master, "g.master", "master", "%", 0, 1); BO(mono, "g.mono", "mono"); BO(legato, "g.leg", "legato");
        FL(porta, "g.porta", "glide", "s", 0, 5); BO(portaAlways, "g.pall", "glide always"); IN(poly, "g.poly", "voices", "", 1, 32, nullptr); FL(transpose, "g.tr", "transpose", "st", -24, 24); }
#undef KEY
}

std::vector<Synth::ParamInfo> Synth::params() const {
    std::vector<ParamInfo> out; out.reserve(320);
    const_cast<Synth*>(this)->visitParams(0, [&](const char* key, const char* lab, const char* sct, const char* u, const char* opts, float lo, float hi, char kind, const PRef& r) {
        ParamInfo p; p.key = key; p.label = lab; p.sect = sct; p.unit = u; p.opts = opts; p.lo = lo; p.hi = hi; p.kind = kind == 'B' ? 'b' : kind;
        p.v = r.f ? *r.f : r.i ? (float)*r.i : r.b ? (kind == 'B' ? (*r.b ? 0.f : 1.f) : (*r.b ? 1.f : 0.f)) : 0.f; out.push_back(std::move(p)); });
    return out;
}

bool Synth::setParam(const char* key, float v) {
    if (!key || !key[0] || !std::isfinite(v)) return false;
    for (auto& u : umod_) if (u.used && !std::strcmp(u.key, key)) { u.base = std::min(u.hi, std::max(u.lo, v)); return true; }   // (v451) under modulation: the knob moves, the row stays on top (applied in endMods)
    return writeParam(key, v);
}
bool Synth::writeParam(const char* key, float v) {
    if (!key || !key[0] || !std::isfinite(v)) return false;
    bool hit = false;
    visitParams(key[0] == 'n' ? 'n' : key[0] == 's' ? 's' : key[0], [&](const char* k, const char*, const char*, const char*, const char*, float lo, float hi, char kind, const PRef& r) {
        if (hit || std::strcmp(k, key)) return; hit = true;
        const float x = std::min(hi, std::max(lo, v));
        if (r.f) *r.f = x;
        else if (r.i) { int n = (int)std::lround(x);
            if (std::strstr(k, ".ty") && k[0] == 'n' && n == 4 && !nsmp_) n = 0;   // no noise sample loaded: no sample type
            *r.i = n; }
        else if (r.b) { bool b = x > .5f; if (kind == 'B') b = !b;
            if (b && k[0] == 'o' && kind == 'b') { const Osc& o = osc[k[1] - '0']; if (o.kind == 0 ? o.table < 0 : !o.ss) b = false; }   // an oscillator without a table / sample stays off
            *r.b = b; } });
    return hit;
}

// ------------------------------------------------------------------ (v451) SEQ.3's modulation on editor knobs
bool Synth::resolveMod(UMod& u) {
    u.f = nullptr; u.owner = this;
    visitParams(u.key[0], [&](const char* k, const char* lab, const char*, const char* unit, const char*, float lo, float hi, char kind, const PRef& r) {
        if (u.f || kind != 'f' || !r.f || std::strcmp(k, u.key)) return;
        u.f = r.f; u.lo = lo; u.hi = hi;
        const bool lg = (!std::strcmp(unit, "hz") || !std::strcmp(lab, "per bar") || std::strstr(k, ".rate")) && lo > 0;
        u.map = lg ? 1 : !std::strcmp(unit, "s") ? 2 : 0; });
    return u.f != nullptr;
}
bool Synth::setMod(const char* key, float off) {
    if (!key || !key[0] || !std::isfinite(off)) return false;
    UMod* hit = nullptr; for (auto& u : umod_) if (u.used && !std::strcmp(u.key, key)) { hit = &u; break; }
    if (!hit) { for (auto& u : umod_) if (!u.used) { hit = &u; break; } if (!hit) return false;
        std::snprintf(hit->key, sizeof hit->key, "%s", key); if (!resolveMod(*hit)) { hit->key[0] = 0; return false; }
        hit->base = *hit->f; hit->used = true; }
    else if (hit->owner != this && !resolveMod(*hit)) { hit->used = false; return false; }   // a copy of the synth: its own fields
    hit->off = std::max(-2.f, std::min(2.f, off)); hit->live = true; return true;
}
void Synth::endMods() {
    for (auto& u : umod_) { if (!u.used) continue;
        if (u.owner != this && !resolveMod(u)) { u.used = false; continue; }
        if (!u.live) { *u.f = u.base; u.used = false; continue; }   // no row any more: back to the knob
        const float lo = u.lo, hi = u.hi; float n;
        if (u.map == 1) n = std::log(std::max(lo, u.base) / lo) / std::log(hi / lo); else if (u.map == 2) n = std::cbrt(std::max(0.f, (u.base - lo) / (hi - lo))); else n = (u.base - lo) / (hi - lo);
        n = std::min(1.f, std::max(0.f, n + u.off));
        *u.f = u.map == 1 ? lo * std::pow(hi / lo, n) : u.map == 2 ? lo + (hi - lo) * n * n * n : lo + (hi - lo) * n; }
}
}} // namespace blonda::wave
