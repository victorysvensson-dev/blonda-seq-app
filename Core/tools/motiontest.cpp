// (v528) motion (motion.hpp, web 256zzf): every sequenced hit of a channel a little different.
// Checks: Orbit's kick with motion – the hits differ from each other (pitch / sweep), locked they repeat exactly after four bars;
// without motion every hit is the same; timing makes hits late (never early); a synth's sweep up makes the start of its notes
// higher than their end and leaves the later part alone; the hash is the page's (the same numbers as 256zzf for a known seed).
#include "blonda/host.hpp"
#include "blonda/json.hpp"
#include "blonda/motion.hpp"
#include <cmath>
#include <cstdio>
#include <fstream>
#include <memory>
#include <sstream>
#include <vector>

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
static double zcr(const std::vector<float>& y, size_t a, size_t b) { int n = 0; for (size_t i = a + 1; i < b && i < y.size(); ++i) if ((y[i - 1] < 0) != (y[i] < 0)) ++n; return n / ((double)(b - a) / 48000); }
static double peakHz(const std::vector<float>& y, size_t a, size_t n) {   // the strongest frequency 30–800 Hz (Goertzel, 2 Hz steps)
    double best = 0, bf = 0; for (double f = 30; f <= 800; f += 2) { const double w = 2 * M_PI * f / 48000, c = 2 * std::cos(w); double s1 = 0, s2 = 0;
        for (size_t i = a; i < a + n && i < y.size(); ++i) { const double s = y[i] + c * s1 - s2; s2 = s1; s1 = s; } const double e = s1 * s1 + s2 * s2 - c * s1 * s2; if (e > best) { best = e; bf = f; } }
    return bf; }
static double rms(const std::vector<float>& y, size_t a, size_t b) { double e = 0; for (size_t i = a; i < b && i < y.size(); ++i) e += (double)y[i] * y[i]; return std::sqrt(e / std::max<size_t>(1, b - a)); }
static size_t onset(const std::vector<float>& y, size_t from, size_t to, float thr) { for (size_t i = from; i < to && i < y.size(); ++i) if (std::fabs(y[i]) > thr) return i; return to; }

int main(int argc, char** argv) {
    std::ifstream fi(argc > 1 ? argv[1] : "../App/Resources/default_project.json"); std::stringstream ss; ss << fi.rdbuf();
    V base; if (!blonda::json::parse(ss.str(), base)) { std::puts("bad project"); return 2; }
    {   // the page's numbers (node: 256zzf compute('o3', {a:.7,p:.4,s:.8,d:.3,t:.5,l:.4,j:.2,dir:0,lk:1,sd:3735928559}, 5))
        blonda::Motion m; m.a = .7f; m.p = .4f; m.s = .8f; m.d = .3f; m.t = .5f; m.l = .4f; m.j = .2f; m.lk = 1; m.sd = 3735928559u; m.kid = blonda::moFnv("o3");
        const auto h = blonda::moHit(m, 5, [] { return .5f; });
        std::printf("     g 5: st %.5f sw %.3f tau %.5f lv %.5f (page: -1.30670 -194.969 0.10504 0.82966)\n", h.st, h.sw, h.tau, h.lv);
        expect(std::fabs(h.st + 1.30670f) < 1e-4f && std::fabs(h.sw + 194.969f) < .01f && std::fabs(h.tau - .10504f) < 1e-5f && std::fabs(h.lv - .82966f) < 1e-5f, "the same numbers as the page");
    }
    const double bpm = base["bpm"].numOr(118), st = 60.0 / bpm / 4;
    auto make = [&](const std::string& mo, bool orbit) { V p = base; V m = V::array(); for (int i = 0; i < blonda::kTracks; ++i) m.arr.push_back(V::number(orbit || i != 6 ? 1 : 0)); p.at("mute") = m;
        p.at("master").at("echo") = V::number(0); p.at("master").at("space") = V::number(0); p.at("master").at("swing") = V::number(0);
        if (orbit) { V o; blonda::json::parse(R"({"r":[{"s":[2,0,0,0,2,0,0,0,2,0,0,0,2,0,0,0],"l":16},{"s":[],"l":16},{"s":[],"l":16},{"s":[],"l":16},{"s":[],"l":16},{"s":[],"l":16},{"s":[],"l":16},{"s":[],"l":16}],"lc":20,"lv":1,"mu":0})", o); p.at("orb") = o; }
        if (!mo.empty()) { V x; blonda::json::parse(mo, x); p.at("mo") = x; }
        return blonda::json::dump(p); };
    {   // Orbit's kick, a hit every 4 steps, 4 bars twice
        const double T = 2 * 64 * st + .4; auto hitAt = [&](int k) { return (size_t)((.06 + k * 4 * st) * 48000); };
        auto feats = [&](const std::vector<float>& y, std::vector<double>& z, std::vector<double>& on) { for (int k = 0; k < 32; ++k) { const size_t a = hitAt(k), o = onset(y, a > 240 ? a - 240 : 0, a + 3000, .02f);
                on.push_back(((double)o - (double)a) / 48. ); z.push_back(peakHz(y, o, 4800)); } };
        const auto off = render(make("", true), T);
        const auto lk = render(make(R"({"o0":{"a":1,"p":.6,"s":.9,"d":.3,"t":.3,"l":0,"j":.6,"dir":0,"lk":1,"sd":12345}})", true), T);
        const auto fr = render(make(R"({"o0":{"a":1,"p":.6,"s":.9,"d":.3,"t":.3,"l":0,"j":.6,"dir":0,"lk":0,"sd":12345}})", true), T);
        std::vector<double> z0, o0, z1, o1, z2, o2; feats(off, z0, o0); feats(lk, z1, o1); feats(fr, z2, o2);
        auto sd = [](const std::vector<double>& v, int a, int b) { double m = 0; for (int i = a; i < b; ++i) m += v[i]; m /= (b - a); double e = 0; for (int i = a; i < b; ++i) e += (v[i] - m) * (v[i] - m); return std::sqrt(e / (b - a)); };
        double rep = 0, lat = 1e9, latMax = 0; for (int k = 0; k < 16; ++k) { rep = std::max(rep, std::fabs(z1[k] - z1[k + 16])); lat = std::min(lat, o1[k] - o0[k]); latMax = std::max(latMax, o1[k] - o0[k]); }
        std::printf("     hit pitch (strongest Hz, first 100 ms) spread: off %.1f · locked %.1f · free %.1f; locked loop 2 vs 1: %.1f Hz; lateness %.2f..%.2f ms\n", sd(z0, 0, 32), sd(z1, 0, 32), sd(z2, 0, 32), rep, lat, latMax);
        expect(sd(z0, 0, 32) < 2, "without motion every hit is the same");
        expect(sd(z1, 0, 32) > 8 && sd(z2, 0, 32) > 8, "with motion the hits differ");
        expect(rep <= 2.5, "locked: the second four bars repeat the first (within a 2 Hz bin)");
        expect(lat > -.3 && latMax > 1 && latMax < 19, "timing: hits late, never early (at most 30 ms × .6)");
    }
    {   // a synth's sweep: bass (analog), up, one note – the start higher than without, the end alike
        const auto a = render(make("", false), 1.4), b = render(make(R"({"bass":{"a":1,"p":0,"s":1,"d":0,"t":0,"l":0,"j":0,"dir":1,"lk":1,"sd":7}})", false), 1.4);
        const size_t oa = onset(a, 0, a.size(), .01f), ob = onset(b, 0, b.size(), .01f);
        const double s0 = zcr(a, oa, oa + 1200), s1 = zcr(b, ob, ob + 1200), e0 = zcr(a, oa + 9600, oa + 14400), e1 = zcr(b, ob + 9600, ob + 14400);
        std::printf("     bass first 25 ms: %.0f → %.0f crossings/s; 200–300 ms: %.0f → %.0f (rms %.3f %.3f)\n", s0, s1, e0, e1, rms(a, oa, oa + 4800), rms(b, ob, ob + 4800));
        expect(s1 > s0 * 1.5, "a sweep up: the note starts higher");
        expect(std::fabs(e1 - e0) < .15 * e0 + 20, "… and settles on its pitch");
    }
    std::puts(fails ? "MOTIONTEST FAIL" : "MOTIONTEST OK"); return fails ? 1 : 0;
}
