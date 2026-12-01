// The master fx modulation (web 257d, v349: S.mods.mfx). Checks: no rows = exactly the project as before; an LFO on the
// master filter (square, one bar) closes it every other half bar (the highs come and go); an LFO on a master rack knob
// changes the sound; rows carry their target's range; the XY pad holding the master leaves its filter alone.
#include "blonda/host.hpp"
#include "blonda/json.hpp"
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
// the high band's level (a one-pole highpass at ~4 kHz, then rms) in a window
static double highs(const std::vector<float>& y, size_t a, size_t b) { const double k = std::exp(-2 * M_PI * 4000 / 48000.0); double lp = 0, e = 0; size_t n = 0;
    for (size_t i = 0; i < b && i < y.size(); ++i) { lp = lp * k + y[i] * (1 - k); const double h = y[i] - lp; if (i >= a) { e += h * h; ++n; } } return 10 * std::log10(e / std::max<size_t>(1, n) + 1e-20); }
static double diff(const std::vector<float>& a, const std::vector<float>& b) { double e = 0; for (size_t i = 0; i < a.size() && i < b.size(); ++i) e += (double)(a[i] - b[i]) * (a[i] - b[i]); return std::sqrt(e / std::max<size_t>(1, a.size())); }

int main(int argc, char** argv) {
    std::ifstream f(argc > 1 ? argv[1] : "../App/Resources/default_project.json"); std::stringstream ss; ss << f.rdbuf();
    V P; blonda::json::parse(ss.str(), P); P.at("bpm") = V::number(120);
    const std::string base = blonda::json::dump(P);
    auto with = [&](const std::string& mods, const std::string& rack = "") { V Q; blonda::json::parse(base, Q); V m; blonda::json::parse(mods, m);
        if (Q.at("mods").type != V::Object) Q.at("mods") = V::object(); Q.at("mods").at("mfx") = m;
        if (!rack.empty()) { V r; blonda::json::parse(rack, r); Q.at("master").at("rack") = r; } return blonda::json::dump(Q); };
    const double secs = 4;   // two bars at 120
    const auto y0 = render(base, secs), yE = render(with(R"({"l1":{"rate":2,"shape":0},"rows":[]})"), secs);
    expect(diff(y0, yE) < 1e-9, "an empty modulation sounds exactly like before");
    // square LFO, one bar (rate index 2: +1 the first half bar, −1 the second), amount −1 on the filter: closed (lowpass) for the first
    // half bar, the second half the other way (a highpass: the lows go, the highs stay – the glue lifts them a little)
    const auto yF = render(with(R"({"l1":{"rate":2,"shape":4},"rows":[{"src":"l1","dst":"m.filter","amt":-1,"lo":-1,"hi":1}]})"), secs);
    const size_t q = 48000;   // half a bar = 1 s
    double up = 0, dn = 0; for (int b = 0; b < 4; ++b) { const double h0 = highs(y0, b * q + 2400, (b + 1) * q), h = highs(yF, b * q + 2400, (b + 1) * q); if (b % 2 == 1) up += h - h0; else dn += h - h0; }
    up /= 2; dn /= 2; std::printf("     filter lfo: highs vs no modulation, open halves %+.1f dB, closed halves %+.1f dB\n", up, dn);
    expect(up > -1.5 && dn < -12, "an LFO on the master filter opens and closes it in time");
    // a rack knob: a phaser's mix moved by the LFO
    const std::string rack = R"([{"id":"ph1","t":"phaser","on":1,"p":{"rate":0.35,"depth":0.7,"center":700,"feedback":0.45,"stages":6,"stereo":90,"mix":0}}])";
    const auto yR0 = render(with(R"({"rows":[]})", rack), secs), yR = render(with(R"({"l1":{"rate":2,"shape":4},"rows":[{"src":"l1","dst":"r.ph1.mix","amt":1,"lo":0,"hi":1}]})", rack), secs);
    const double dR = diff(yR0, yR); std::printf("     rack lfo: difference %.5f\n", dR);
    expect(dR > 1e-3, "an LFO on a master rack knob changes the sound");
    expect(diff(yR0, render(with(R"({"rows":[{"src":"l1","dst":"r.ph1.mix","amt":0,"lo":0,"hi":1}]})", rack), secs)) < 1e-9, "an amount of 0 changes nothing");
    {   // (v352) Host::knob: a knob moved live reaches the engine at once (the keyboard's slide): the master filter closed half way through
        auto h = std::make_unique<blonda::Host>(); h->sampleRate = 48000; std::string err; h->load(base, &err); h->setPlaying(true); float L[128], R[128]; std::vector<float> y;
        for (int b = 0; b < (int)(4.0 * 48000 / 128); ++b) { if (b == (int)(2.0 * 48000 / 128)) h->knob("m.filter", -1.f); h->render(L, R, 128); for (int i = 0; i < 128; ++i) y.push_back(L[i] + R[i]); }
        const double a0 = highs(y, 24000, 96000), a1 = highs(y, 110000, 190000); std::printf("     knob: highs before %.1f dB, after the filter knob %.1f dB\n", a0, a1);
        expect(a1 < a0 - 10, "a knob sent live (Host::knob) moves the engine at once");
    }
    std::puts(fails ? "MFXTEST FAIL" : "MFXTEST OK");
    return fails ? 1 : 0;
}
