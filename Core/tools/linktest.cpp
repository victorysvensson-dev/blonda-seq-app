// (v535) links (web 256zzh, Seq3::linksBlock): the kick's hits duck the bass channel and open a low pass in the bass's rack.
// The kick plays at level 0 (its hits still count), everything else but the bass is muted; the same project with and without the link.
#include "blonda/host.hpp"
#include "blonda/json.hpp"
#include <cmath>
#include <cstdio>
#include <fstream>
#include <memory>
#include <sstream>
#include <vector>

static const char* kIds[blonda::kTracks] = {"kick", "snare", "clap", "hat", "ohat", "perc", "bass", "keys", "lead", "pad",
    "tom", "rim", "shaker", "bell", "conga", "clave", "snap", "tick", "kick2", "snare2", "syn5", "syn6", "syn7", "syn8"};   // as seq3.cpp
static int fails = 0;
static void expect(bool ok, const char* what) { std::printf("%s %s\n", ok ? "ok  " : "FAIL", what); if (!ok) ++fails; }
using V = blonda::json::Value;
static std::vector<float> render(const std::string& js, double secs) {
    auto h = std::make_unique<blonda::Host>(); h->sampleRate = 48000; std::string err;
    if (!h->load(js, &err)) { std::printf("load: %s\n", err.c_str()); ++fails; return {}; }
    h->setPlaying(true); float L[128], R[128]; std::vector<float> y; const int N = (int)(secs * 48000 / 128);
    for (int b = 0; b < N; ++b) { h->render(L, R, 128); for (int i = 0; i < 128; ++i) y.push_back(L[i] + R[i]); }
    return y;
}
static double rms(const std::vector<float>& y, size_t a, size_t b) { double e = 0; for (size_t i = a; i < b && i < y.size(); ++i) e += (double)y[i] * y[i]; return std::sqrt(e / std::max<size_t>(1, b - a)); }
static double hf(const std::vector<float>& y) { double e = 0, d = 0; for (size_t i = 1; i < y.size(); ++i) { const double x = y[i] - y[i - 1]; d += x * x; e += (double)y[i] * y[i]; } return d / (e + 1e-12); }   // more highs = more difference energy

int main(int argc, char** argv) {
    std::ifstream fi(argc > 1 ? argv[1] : "../App/Resources/default_project.json"); std::stringstream ss; ss << fi.rdbuf();
    V base; if (!blonda::json::parse(ss.str(), base)) { std::puts("bad project"); return 2; }
    auto make = [&](const char* links, bool lpf) { V p = base; V m = V::array(); for (int i = 0; i < blonda::kTracks; ++i) { const std::string id = kIds[i]; m.arr.push_back(V::number(id == "kick" || id == "bass" ? 0 : 1)); }
        p.at("mute") = m; p.at("params").at("kick").at("level") = V::number(0); p.at("master").at("echo") = V::number(0); p.at("master").at("space") = V::number(0);
        if (lpf) { V r; blonda::json::parse(R"([{"id":"f1","t":"lpf","on":1,"p":{"freq":300,"reso":0,"slope":1}}])", r); p.at("tfx").at("bass").at("rack") = r; }
        if (links) { V l; blonda::json::parse(links, l); p.at("links") = l; }
        return blonda::json::dump(p); };
    const double T = 4.2;
    {   const auto a = render(make(nullptr, false), T), b = render(make(R"([{"id":"x","src":"kick","how":"hit","tg":"c:bass","fx":"","k":"vol","amt":-1,"a":0.001,"r":0.08}])", false), T);
        double lo = 9, hi = 0; int n = 0; for (size_t o = 4800; o + 480 < a.size(); o += 480) { const double ra = rms(a, o, o + 480); if (ra < 1e-3) continue; const double q = rms(b, o, o + 480) / ra; lo = std::min(lo, q); hi = std::max(hi, q); ++n; }
        std::printf("     bass with the link / without, per 10 ms where the bass sounds (%d windows): %.3f … %.3f\n", n, lo, hi);
        expect(n > 20, "the bass plays");
        expect(lo < .2, "a kick ducks the bass (nearly silent right on the hit)");
        expect(hi > .9 && hi < 1.05, "away from the hits the bass is as before (×1, never louder)"); }
    {   const auto a = render(make(nullptr, true), T), b = render(make(R"([{"id":"y","src":"kick","how":"hit","tg":"c:bass","fx":"f1","k":"freq","amt":0.8,"a":0.002,"r":0.4,"lo":200,"hi":20000,"lg":1,"int":0}])", true), T);
        const double ha = hf(a), hb = hf(b); std::printf("     bass through a 300 Hz low pass: highs without %.5f · with the kick opening it %.5f\n", ha, hb);
        expect(hb > ha * 1.5, "the kick opens the low pass in the bass's rack"); }
    {   const auto a = render(make(nullptr, true), T), b = render(make(R"([{"id":"z","src":"kick","how":"hit","tg":"c:bass","fx":"f1","k":"freq","amt":0,"a":0.002,"r":0.4,"lo":200,"hi":20000,"lg":1,"int":0}])", true), T);
        double d = 0; for (size_t i = 0; i < a.size(); ++i) d = std::max(d, (double)std::fabs(a[i] - b[i])); std::printf("     a link at 0 %%: largest difference %.2e\n", d);
        expect(d < 1e-6, "a link at 0 % changes nothing"); }
    {   // (v536) an lfo, a macro and the XY pad on the same low pass
        auto with = [&](const char* links, const char* extra) { V p; blonda::json::parse(make(links, true), p); if (extra) { V x; blonda::json::parse(extra, x); for (const auto& kv : x.obj) p.at(kv.first) = kv.second; } return blonda::json::dump(p); };
        const auto a = render(make(nullptr, true), T); const double ha = hf(a);
        const auto l = render(with(R"([{"id":"l","src":"","how":"lfo","bt":2,"sh":0,"ph":0.25,"tg":"c:bass","fx":"f1","k":"freq","amt":0.8,"lo":200,"hi":20000,"lg":1,"int":0}])", nullptr), T);
        const auto m0 = render(with(R"([{"id":"m","src":"","how":"mac","mt":"c:bass","mi":1,"tg":"c:bass","fx":"f1","k":"freq","amt":0.8,"lo":200,"hi":20000,"lg":1,"int":0}])", R"({"mac":{"c:bass":[0,0,0,0]}})"), T);
        const auto m1 = render(with(R"([{"id":"m","src":"","how":"mac","mt":"c:bass","mi":1,"tg":"c:bass","fx":"f1","k":"freq","amt":0.8,"lo":200,"hi":20000,"lg":1,"int":0}])", R"({"mac":{"c:bass":[0,1,0,0]}})"), T);
        const char* XY = R"({"xy":{"c:bass":{"x":XX,"y":XX,"c":[{},{"f1.freq":0.95},{},{}],"rg":{"f1.freq":[200,20000,1,0]},"lk":[0,0,0,0]}}})";
        auto xyAt = [&](const char* v) { std::string j = XY; for (size_t q; (q = j.find("XX")) != std::string::npos;) j.replace(q, 2, v); return render(with(nullptr, j.c_str()), T); };
        const auto x0 = xyAt("0"), x1 = xyAt("1"), xh = xyAt("0.5");
        double d0 = 0, dm = 0; for (size_t i = 0; i < a.size(); ++i) { d0 = std::max(d0, (double)std::fabs(a[i] - x0[i])); dm = std::max(dm, (double)std::fabs(a[i] - m0[i])); }
        std::printf("     highs: none %.5f · lfo %.5f · macro 0 / 1: %.5f / %.5f · xy middle / half / corner: %.5f / %.5f / %.5f\n", ha, hf(l), hf(m0), hf(m1), hf(x0), hf(xh), hf(x1));
        expect(hf(l) > ha * 1.3, "an lfo in time moves the low pass");
        expect(dm < 1e-6 && hf(m1) > ha * 3, "a macro at 0 changes nothing, at 1 it opens the low pass");
        expect(d0 < 1e-6, "the XY pad in the middle changes nothing");
        expect(hf(x1) > hf(xh) * 1.05 && hf(xh) > ha * 1.3, "towards the corner the morph grows (half way, then the corner)"); }
    {   // (v540) a drop (256zzl): a seq row on the volume, one step a bar (rt .25), amt -1 – bar 1 plays, bar 2 is silent, bar 3 plays again
        const double bpm = base.at("bpm").numOr(120), bar = 240.0 / bpm; const size_t B = (size_t)(bar * 48000);
        const auto y = render(make(R"([{"id":"d","src":"","how":"seq","st":[0,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0],"rt":0.25,"gl":0,"op":"add","tg":"c:bass","fx":"","k":"vol","amt":-1,"a":0.003,"r":0.05,"an":"drop"}])", false), bar * 3 + .1);
        const double r1 = rms(y, B / 8, B), r2 = rms(y, B + 4800, 2 * B), r3 = rms(y, 2 * B + B / 8, 3 * B);
        std::printf("     a drop on the bass: bar 1 %.4f · bar 2 %.6f · bar 3 %.4f\n", r1, r2, r3);
        expect(r1 > 1e-3 && r3 > 1e-3, "the bars around the drop play");
        expect(r2 < r1 * .01, "the dropped bar is silent (the bass's own sound)"); }
    {   // (v537) patterns: a seq row adds (all 0 = nothing, all 1 = opens), a mul row gates (all 1 = nothing, all 0 = closed)
        const auto a = render(make(nullptr, true), T); const double ha = hf(a);
        auto pat = [&](const char* st, const char* op) { std::string j = R"([{"id":"p","src":"","how":"seq","st":ST,"rt":4,"gl":0,"op":"OP","tg":"c:bass","fx":"f1","k":"freq","amt":AMT,"lo":200,"hi":20000,"lg":1,"int":0}])";
            j.replace(j.find("ST"), 2, st); j.replace(j.find("OP"), 2, op); j.replace(j.find("AMT"), 3, std::string(op) == "mul" ? "1" : "0.8"); return render(make(j.c_str(), true), T); };
        const auto s0 = pat("[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]", "add"), s1 = pat("[1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1]", "add"), sh = pat("[1,0,1,0,1,0,1,0,1,0,1,0,1,0,1,0]", "add");
        const auto m1 = pat("[1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1]", "mul"), m0 = pat("[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]", "mul");
        double d0 = 0, dm = 0; for (size_t i = 0; i < a.size(); ++i) { d0 = std::max(d0, (double)std::fabs(a[i] - s0[i])); dm = std::max(dm, (double)std::fabs(a[i] - m1[i])); }
        std::printf("     highs: none %.5f · seq add 0 / half / 1: %.5f / %.5f / %.5f · seq mul 1 / 0: %.5f / %.5f\n", ha, hf(s0), hf(sh), hf(s1), hf(m1), hf(m0));
        expect(d0 < 1e-6 && dm < 1e-6, "an empty add pattern and a full mul pattern change nothing");
        expect(hf(s1) > hf(sh) * 1.05 && hf(sh) > ha * 1.3, "a pattern opens the low pass on its steps");
        expect(hf(m0) < ha * .9, "a closed mul pattern pulls the knob to its bottom"); }
    {   // (v537) a time effect played by a pattern: repeat on the bass, the last two steps of every bar
        V p; blonda::json::parse(make(R"([{"id":"q","src":"","how":"seq","st":[0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1],"rt":4,"gl":0,"op":"add","tg":"c:bass","fx":"r1","k":"hold","amt":1,"lo":0,"hi":1,"lg":0,"int":0}])", false), p);
        V r; blonda::json::parse(R"([{"id":"r1","t":"repeat","on":1,"p":{"hold":0,"div":3,"gate":1,"decay":0,"shift":0}}])", r); p.at("tfx").at("bass").at("rack") = r;
        const auto a = render(make(nullptr, false), T), b = render(blonda::json::dump(p), T); bool fin = true; double d = 0; for (size_t i = 0; i < b.size(); ++i) { if (!std::isfinite(b[i])) fin = false; d = std::max(d, (double)std::fabs(a[i] - b[i])); }
        std::printf("     repeat by pattern: largest difference to the dry bass %.3f\n", d);
        expect(fin && d > .01, "a pattern plays the repeat (the bass changes on its steps)"); }
    std::printf(fails ? "LINKTEST FAILED\n" : "LINKTEST OK\n"); return fails ? 1 : 0;
}
