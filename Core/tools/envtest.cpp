// (v383) every time knob does something: each synth engine on the keys track plays one held note (0.8 s, then let go) with a
// knob at its low and at its high end; the envelope (rise time, level after 0.4 s, sound after the release) must differ.
// The drums: each drum track's decay must change the length of its hit. Prints the knobs that change nothing.
#include "blonda/host.hpp"
#include "blonda/json.hpp"
#include <cmath>
#include <cstring>
#include <cstdlib>
#include <cstdio>
#include <fstream>
#include <memory>
#include <sstream>
#include <string>
#include <vector>
using blonda::json::Value;
struct Env { double t50 = 0, lv04 = 0, tail = 0, peak = 0, len = 0; };
static Value base;
static bool DUMP = false;
static Env measure(const Value& P, int track, bool drum, double hold) {
    auto h = std::make_unique<blonda::Host>(); std::string err; if (!h->load(blonda::json::dump(P), &err)) { std::printf("load: %s\n", err.c_str()); return {}; }
    float L[128], R[128]; const double sr = 48000; std::vector<double> e; int blk = 0;
    auto run = [&](double secs) { const int n = (int)(secs * sr / 128); for (int i = 0; i < n; ++i) { h->render(L, R, 128); h->collect(); double s = 0; for (int j = 0; j < 128; ++j) s += L[j] * L[j] + R[j] * R[j]; e.push_back(std::sqrt(s / 256)); ++blk; } };
    run(.3); e.clear();
    h->noteOn(track, drum ? 1000 : 60, .9f); run(hold); if (!drum) h->noteOff(track, 60); run(3.0);
    if (DUMP) { for (size_t i = 0; i < e.size(); i += 40) std::printf("%.2f ", e[i]); std::puts(""); }
    Env r; for (double v : e) r.peak = std::max(r.peak, v); if (r.peak < 1e-5) return r;
    const double bt = 128 / sr; int i50 = 0; while (i50 < (int)e.size() && e[i50] < r.peak * .5) ++i50; r.t50 = i50 * bt;
    const int i04 = (int)(.4 / bt); r.lv04 = i04 < (int)e.size() ? e[i04] / r.peak : 0;
    const int io = (int)(hold / bt); double tl = 0, all = 0; for (size_t i = 0; i < e.size(); ++i) { all += e[i] * e[i]; if ((int)i > io) tl += e[i] * e[i]; } r.tail = tl / all;
    int il = (int)e.size() - 1; while (il > 0 && e[il] < r.peak * .01) --il; r.len = il * bt;
    return r;
}
static bool differs(const Env& a, const Env& b) {
    auto rel = [](double x, double y) { return std::fabs(x - y) / std::max(1e-6, std::max(std::fabs(x), std::fabs(y))); };
    return std::fabs(a.t50 - b.t50) > .012 || rel(a.lv04, b.lv04) > .15 || rel(a.tail, b.tail) > .15 || std::fabs(a.len - b.len) > .04 || rel(a.peak, b.peak) > .25;
}

int main(int argc, char** argv) {
    std::ifstream fi(argc > 1 ? argv[1] : "../App/Resources/default_project.json"); std::stringstream ss; ss << fi.rdbuf();
    if (!blonda::json::parse(ss.str(), base)) return 2;
    // only the sound itself: no echo, room or pump on the master or the tracks
    Value& M = base.at("master"); M.at("echo") = Value::number(0); M.at("space") = Value::number(0); M.at("pump") = Value::number(0);
    for (auto& kv : base.at("params").obj) { kv.second.at("echo") = Value::number(0); kv.second.at("space") = Value::number(0); }
    struct T { const char* eng; const char* key; double lo, hi; };
    const T tests[] = {
        {"analog", "a", .002, .5}, {"analog", "d", .05, 1.2}, {"analog", "s", .05, .95}, {"analog", "r", .03, 1.5},
        {"acid", "dec", .05, .95},   // (acid env, grime dec and amp shape the filter / the wobble, not the loudness: not tested here)
        {"sub", "decay", .05, .95},
        {"fm", "decay", .05, .95}, {"fm", "rel", .05, .95},
        {"pluck", "damp", .05, .95}, {"pluck", "len", .05, .95},
        {"super", "attack", .02, .95}, {"super", "release", .02, .95},
        {"chip", "dec", .05, .95},
        {"sh101", "A", .01, .9}, {"sh101", "D", .05, .95}, {"sh101", "S", .05, .95}, {"sh101", "R", .05, .95},
        {"mini", "aA", .01, .9}, {"mini", "aD", .05, .95}, {"mini", "aS", .05, .95},
        {"bris", "aA", .02, .95}, {"bris", "aD", .05, .95}, {"bris", "aS", .05, .95}, {"bris", "aR", .05, .95},
    };
    int bad = 0, n = 0; const int keys = 7; DUMP = std::getenv("ENVDUMP") != nullptr; const char* only = std::getenv("ENVONLY");
    auto setEng = [](Value& P, const char* eng, const char* key, double v) { if (!std::strcmp(eng, "analog")) P.at("synth").at("keys").at(key) = Value::number(v); else P.at("eng").at(eng).at(key) = Value::number(v); };
    for (const auto& t : tests) { if (only && std::strcmp(only, t.eng)) continue;
        Value A = base, B = base; A.at("inst").at("keys") = Value::string_(t.eng); B.at("inst").at("keys") = Value::string_(t.eng);
        if (!std::strcmp(t.eng, "bris") && std::strcmp(t.key, "aA")) { setEng(A, "bris", "aA", .02); setEng(B, "bris", "aA", .02); }   // a short attack, so the decay is heard
        if (!std::strcmp(t.eng, "bris") && !std::strcmp(t.key, "aD")) { setEng(A, "bris", "aS", .1); setEng(B, "bris", "aS", .1); }   // a low sustain, so the decay time shows
        setEng(A, t.eng, t.key, t.lo); setEng(B, t.eng, t.key, t.hi);
        const Env a = measure(A, keys, false, .8), b = measure(B, keys, false, .8); ++n;
        const bool ok = a.peak > 1e-5 && b.peak > 1e-5 && differs(a, b); if (!ok) ++bad;
        std::printf("%s %-7s %-8s lo: rise %.3f lv %.2f tail %.2f len %.2f | hi: rise %.3f lv %.2f tail %.2f len %.2f\n", ok ? "ok  " : "NONE", t.eng, t.key, a.t50, a.lv04, a.tail, a.len, b.t50, b.lv04, b.tail, b.len);
    }
    // the track's own decay knob on each engine
    const char* engs[] = {"analog", "acid", "sub", "fm", "pluck", "super", "chip", "sh101", "mini", "grime", "bris"};
    for (const char* e : engs) {
        Value A = base, B = base; A.at("inst").at("keys") = Value::string_(e); B.at("inst").at("keys") = Value::string_(e);
        A.at("params").at("keys").at("decay") = Value::number(.05); B.at("params").at("keys").at("decay") = Value::number(.95);
        const Env a = measure(A, keys, false, .8), b = measure(B, keys, false, .8); ++n; const bool ok = differs(a, b);
        std::printf("%s %-7s track decay   lo len %.2f lv %.2f | hi len %.2f lv %.2f\n", ok ? "ok  " : "info", e, a.len, a.lv04, b.len, b.lv04);
    }
    // drums: decay changes the hit
    const char* drums[] = {"kick", "snare", "clap", "hat", "ohat", "perc"};
    for (int d = 0; d < 6; ++d) {
        Value A = base, B = base; A.at("params").at(drums[d]).at("decay") = Value::number(.05); B.at("params").at(drums[d]).at("decay") = Value::number(.95);
        A.erase("orb"); B.erase("orb"); A.erase("dunk"); B.erase("dunk");
        const Env a = measure(A, d, true, .01), b = measure(B, d, true, .01); ++n; const bool ok = a.peak > 1e-5 && differs(a, b); if (!ok) ++bad;
        std::printf("%s drum %-6s decay  lo len %.2f | hi len %.2f\n", ok ? "ok  " : "NONE", drums[d], a.len, b.len);
    }
    std::printf("%d of %d knobs change nothing\n", bad, n); return bad ? 1 : 0;
}
