// (v398) Modulation on a synth engine's own cutoff / resonance moves INSIDE the note (before, it was read only when the note
// started, so an LFO on cutoff did nothing on a long note). Checks, on a long analog bass note with the drums silent:
// no rows = exactly as before; a sine LFO (1/4) on cutoff makes the highs rise and fall within the note; the same on
// resonance changes the sound; an amount of 0 changes nothing.
#include "blonda/host.hpp"
#include "blonda/json.hpp"
#include <cmath>
#include <cstdlib>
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
static double highs(const std::vector<float>& y, size_t a, size_t b) { const double k = std::exp(-2 * M_PI * 2000 / 48000.0); double lp = 0, e = 0; size_t n = 0;
    for (size_t i = 0; i < b && i < y.size(); ++i) { lp = lp * k + y[i] * (1 - k); const double h = y[i] - lp; if (i >= a) { e += h * h; ++n; } } return 10 * std::log10(e / std::max<size_t>(1, n) + 1e-20); }
static double diff(const std::vector<float>& a, const std::vector<float>& b) { double e = 0; for (size_t i = 0; i < a.size() && i < b.size(); ++i) e += (double)(a[i] - b[i]) * (a[i] - b[i]); return std::sqrt(e / std::max<size_t>(1, a.size())); }
// the spread (max − min, dB) of the highs in 1/16 s windows over the held part of the note
static double spreadVs(const std::vector<float>& y, const std::vector<float>& r) { double lo = 1e9, hi = -1e9; for (int w = 0; w < 24; ++w) { const size_t a = 24000 + w * 3000; const double h = highs(y, a, a + 3000) - highs(r, a, a + 3000); lo = std::min(lo, h); hi = std::max(hi, h); } return hi - lo; }
static double spread(const std::vector<float>& y) { double lo = 1e9, hi = -1e9; for (int w = 0; w < 24; ++w) { const size_t a = 24000 + w * 3000; const double h = highs(y, a, a + 3000); lo = std::min(lo, h); hi = std::max(hi, h); } return hi - lo; }
int main(int argc, char** argv) {
    std::ifstream f(argc > 1 ? argv[1] : "../../App/Resources/default_project.json"); std::stringstream ss; ss << f.rdbuf();
    V P; blonda::json::parse(ss.str(), P); P.at("bpm") = V::number(120);
    if (!std::getenv("NOMUTE")) { V m = V::array(); for (int i = 0; i < 10; ++i) m.arr.push_back(V::number(i < 6 ? 1 : (i == 6 ? 0 : 1))); P.at("mute") = m; }   // only the bass (track 6) plays
    { V r; blonda::json::parse(R"([{"bass":[{"s":0,"l":16,"n":45,"v":0.8}],"keys":[],"lead":[],"pad":[]},{"bass":[{"s":0,"l":16,"n":45,"v":0.8}],"keys":[],"lead":[],"pad":[]},{"bass":[],"keys":[],"lead":[],"pad":[]},{"bass":[],"keys":[],"lead":[],"pad":[]}])", r); P.at("roll") = r; }
    P.at("synth").at("bass").at("s") = V::number(.8);
    const std::string base = blonda::json::dump(P);
    auto with = [&](const std::string& mods) { V Q; blonda::json::parse(base, Q); V m; blonda::json::parse(mods, m); if (Q.at("mods").type != V::Object) Q.at("mods") = V::object(); Q.at("mods").at("analog") = m; return blonda::json::dump(Q); };
    const double secs = 2.0;
    const auto y0 = render(base, secs), yE = render(with(R"({"rows":[]})"), secs);
    expect(diff(y0, yE) < 1e-9, "no rows sounds exactly like before");
    const auto yC = render(with(R"({"l1":{"rate":4,"shape":0},"rows":[{"src":"l1","dst":"cut","amt":0.5}]})"), secs);
    const double s0 = spread(y0), sC = spread(yC); std::printf("     highs within the note: no modulation %.1f dB, lfo on cutoff %.1f dB\n", s0, sC);
    expect(sC > s0 + 6, "an LFO on cutoff moves the filter inside a long note");
    const auto yR = render(with(R"({"l1":{"rate":4,"shape":0},"rows":[{"src":"l1","dst":"res","amt":0.6}]})"), secs);
    const double dR = diff(y0, yR); std::printf("     lfo on resonance: difference %.5f\n", dR);
    expect(dR > 1e-3, "an LFO on resonance changes the sound");
    expect(diff(y0, render(with(R"({"rows":[{"src":"l1","dst":"cut","amt":0}]})"), secs)) < 1e-9, "an amount of 0 changes nothing");
    // (v399) FM and Super: an LFO on their "bright" (the lowpass) moves inside the note too
    for (const char* eng : {"fm", "super"}) {
        V Q; blonda::json::parse(base, Q); Q.at("inst").at("bass") = V::string_(eng); if (eng[0] == 'f') { Q.at("roll").at((size_t)0).at("bass").arr[0].at("n") = V::number(69); Q.at("roll").at((size_t)1).at("bass").arr[0].at("n") = V::number(69); Q.at("eng").at("fm").at("index") = V::number(1); Q.at("eng").at("fm").at("decay") = V::number(1); Q.at("eng").at("fm").at("bright") = V::number(.15); }   // FM: a bright tone that stays (its index falls fast otherwise, and there is little for the lowpass to take)
        const std::string b2 = blonda::json::dump(Q);
        auto w2 = [&](const std::string& mods) { V Z; blonda::json::parse(b2, Z); V m; blonda::json::parse(mods, m); if (Z.at("mods").type != V::Object) Z.at("mods") = V::object(); Z.at("mods").at(eng) = m; return blonda::json::dump(Z); };
        const auto a0 = render(b2, secs), a1 = render(w2(R"({"l1":{"rate":4,"shape":0},"rows":[{"src":"l1","dst":"bright","amt":0.6}]})"), secs);
        const double s1 = spreadVs(a1, a0); std::printf("     %s: lfo on bright, highs against no modulation move %.1f dB within the note\n", eng, s1);
        expect(s1 > 4, eng[0] == 'f' ? "FM: an LFO on bright moves inside the note" : "Super: an LFO on bright moves inside the note");
        expect(diff(a0, render(w2(R"({"rows":[]})"), secs)) < 1e-9, "no rows: exactly as before");
    }
    // (v449) Bris: rows on its own knobs move inside the note (before, read only when the note started: an env with a long
    // attack did nothing, an LFO did not move a held note)
    {
        V Q; blonda::json::parse(base, Q); Q.at("inst").at("bass") = V::string_("bris");
        if (Q.at("eng").type != V::Object) Q.at("eng") = V::object();
        { V b; blonda::json::parse(R"({"cut":0.25,"res":0.3,"fenv":0,"lfoAmt":0,"cho":0,"dly":0,"aA":0.1,"aS":1})", b); Q.at("eng").at("bris") = b; }
        const std::string b2 = blonda::json::dump(Q);
        auto w2 = [&](const std::string& mods) { V Z; blonda::json::parse(b2, Z); V m; blonda::json::parse(mods, m); if (Z.at("mods").type != V::Object) Z.at("mods") = V::object(); Z.at("mods").at("bris") = m; return blonda::json::dump(Z); };
        const auto a0 = render(b2, secs), aL = render(w2(R"({"l1":{"rate":4,"shape":0},"rows":[{"src":"l1","dst":"cut","amt":0.5}]})"), secs);
        const double sL = spreadVs(aL, a0); std::printf("     bris: lfo on cutoff, highs against no modulation move %.1f dB within the note\n", sL);
        expect(sL > 6, "Bris: an LFO on cutoff moves the filter inside a long note");
        const auto aE = render(w2(R"({"env":{"a":0.8,"d":0.4,"s":1,"r":0.3},"rows":[{"src":"env","dst":"cut","amt":0.6}]})"), secs);
        const double e1 = highs(aE, 12000, 18000) - highs(a0, 12000, 18000), e2 = highs(aE, 60000, 66000) - highs(a0, 60000, 66000);
        std::printf("     bris: env (long attack) on cutoff, highs against none: early %.1f dB, later %.1f dB\n", e1, e2);
        expect(e2 > e1 + 6, "Bris: an env with a long attack opens the filter as it rises");
        expect(diff(a0, render(w2(R"({"rows":[]})"), secs)) < 1e-9, "Bris: no rows, exactly as before");
        expect(diff(a0, render(w2(R"({"rows":[{"src":"l1","dst":"cut","amt":0}]})"), secs)) < 1e-9, "Bris: an amount of 0 changes nothing");
    }
    // (v452) the voice row (S.vm: mono / legato / glide) in the app's engine, as the page's melVoice: no row = as before; mono cuts the
    // first note when the second starts; glide bends into the second note; the same on Bris
    for (const char* eng : {"analog", "bris"}) {
        V Q; blonda::json::parse(base, Q); Q.at("inst").at("bass") = V::string_(eng);
        { V r; blonda::json::parse(R"([{"bass":[{"s":0,"l":16,"n":45,"v":0.8},{"s":6,"l":8,"n":52,"v":0.8}],"keys":[],"lead":[],"pad":[]},{"bass":[],"keys":[],"lead":[],"pad":[]},{"bass":[],"keys":[],"lead":[],"pad":[]},{"bass":[],"keys":[],"lead":[],"pad":[]}])", r); Q.at("roll") = r; }
        const std::string b3 = blonda::json::dump(Q);
        auto vm = [&](const char* j) { V Z; blonda::json::parse(b3, Z); V v; blonda::json::parse(j, v); Z.at("vm") = v; return blonda::json::dump(Z); };
        const auto p0 = render(b3, secs), pP = render(vm(R"({"bass":{"m":0,"gl":0}})"), secs), pM = render(vm(R"({"bass":{"m":1,"gl":0}})"), secs), pG = render(vm(R"({"bass":{"m":0,"gl":0.5}})"), secs);
        // the first note's tail after the second starts (step 6 at 120 bpm = 0.75 s): mono leaves only the second note
        const size_t a = 48000 * 9 / 10, b2 = 48000 * 13 / 10; double eP = 0, eM = 0; for (size_t i = a; i < b2 && i < pP.size(); ++i) { eP += pP[i] * pP[i]; eM += pM[i] * pM[i]; }
        std::printf("     %s voice row: poly vs none %.6f, mono vs poly %.4f (energy after the 2nd note %.1f / %.1f), glide vs poly %.4f\n", eng, diff(p0, pP), diff(pP, pM), eP, eM, diff(pP, pG));
        expect(diff(p0, pP) < 1e-9, eng[0] == 'a' ? "analog: voice row poly, no glide = exactly as before" : "bris: voice row poly, no glide = exactly as before");
        expect(diff(pP, pM) > 1e-3 && eM < eP, eng[0] == 'a' ? "analog: mono cuts the first note" : "bris: mono cuts the first note");
        expect(diff(pP, pG) > 1e-3, eng[0] == 'a' ? "analog: glide bends into the next note" : "bris: glide bends into the next note");
    }
    std::puts(fails ? "LFOTEST FAIL" : "LFOTEST OK");
    return fails ? 1 : 0;
}
