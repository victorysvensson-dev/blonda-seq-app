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
    std::printf(fails ? "LINKTEST FAILED\n" : "LINKTEST OK\n"); return fails ? 1 : 0;
}
