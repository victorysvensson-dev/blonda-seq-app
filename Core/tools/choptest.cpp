// The chop module (web 256zq, S.chp) through Host: its steps play the right parts of its sample at the right pitch, level and
// mute work, a missing sample is silent, and the module does not need a drum track.
// choptest <default_project.json>                    the checks
// choptest <default_project.json> <page.json> <out.f32> [seconds]   renders a project from the page (sample id "tst1") for an A/B
#include "blonda/host.hpp"
#include <cmath>
#include <cstdio>
#include <fstream>
#include <memory>
#include <sstream>
#include <vector>

static int fails = 0;
static void expect(bool ok, const char* what) { std::printf("%s %s\n", ok ? "ok  " : "FAIL", what); if (!ok) ++fails; }
static double goertzel(const std::vector<float>& x, double f, double sr) {
    const double w = 2 * M_PI * f / sr, c = 2 * std::cos(w); double s1 = 0, s2 = 0;
    for (float v : x) { const double s = v + c * s1 - s2; s2 = s1; s1 = s; }
    return std::sqrt(s1 * s1 + s2 * s2 - c * s1 * s2) / x.size();
}
static double rms(const std::vector<float>& x) { double q = 0; for (float v : x) q += v * v; return std::sqrt(q / std::max<size_t>(1, x.size())); }
// the test sound: 2 s, eight parts of a quarter second, part k = a decaying sine of 110 · (k + 1) Hz
static void sound(double sr, std::vector<float>& a) { a.assign((size_t)(sr * 2), 0.f);
    for (int k = 0; k < 8; ++k) { const double f = 110.0 * (k + 1); const size_t o = (size_t)std::llround(k * sr / 4);
        for (size_t i = 0; i < (size_t)(sr * .2); ++i) a[o + i] = (float)(std::sin(2 * M_PI * f * i / sr) * std::exp(-(double)i / (sr * .05)) * .8); } }
static std::string with(const std::string& base, const std::string& chp) { const size_t e = base.rfind('}'); return base.substr(0, e) + ",\"chp\":" + chp + "}"; }

int main(int argc, char** argv) {
    std::ifstream fi(argc > 1 ? argv[1] : "../App/Resources/default_project.json"); std::stringstream ss; ss << fi.rdbuf(); const std::string base = ss.str();
    const double sr = 48000; float L[128], R[128]; std::vector<float> a; sound(sr, a);
    if (argc > 3) {   // A/B: the page's project as it is
        std::ifstream fp(argv[2]); std::stringstream sp; sp << fp.rdbuf();
        auto h = std::make_unique<blonda::Host>(); std::string err; if (!h->load(sp.str(), &err)) { std::puts(err.c_str()); return 2; }
        h->addSample("tst1", a.data(), a.data(), (int)a.size()); h->rebindSamples(); h->render(L, R, 128); h->collect();
        h->togglePlay(); const int N = (int)((argc > 4 ? atof(argv[4]) : 4) * sr); FILE* o = std::fopen(argv[3], "wb");
        for (int i = 0; i < N; i += 128) { h->render(L, R, 128); h->collect(); for (int x = 0; x < 128; ++x) { std::fwrite(&L[x], 4, 1, o); std::fwrite(&R[x], 4, 1, o); } }
        std::fclose(o); return 0;
    }
    const std::string cuts = "\"cuts\":[0,0.125,0.25,0.375,0.5,0.625,0.75,0.875]";
    auto st = [](const std::string& s0, const std::string& s4) { std::string s = "\"st\":["; for (int q = 0; q < 64; ++q) { s += q == 0 ? s0 : q == 4 ? s4 : "{\"p\":-1}"; if (q < 63) s += ","; } return s + "]"; };
    auto run = [&](const std::string& chp, bool sample) { auto h = std::make_unique<blonda::Host>(); std::string err; if (!h->load(with(base, chp), &err)) { std::puts(err.c_str()); std::exit(2); }
        for (int t = 0; t < blonda::kTracks; ++t) h->setMute(t, true);
        if (sample) { h->addSample("tst1", a.data(), a.data(), (int)a.size()); h->rebindSamples(); }   // as the app does (NativeAudio addSample)
        std::vector<float> y; for (int i = 0; i < 4; ++i) { h->render(L, R, 128); h->collect(); }
        h->togglePlay(); for (int i = 0; i < 1500; ++i) { h->render(L, R, 128); h->collect(); y.insert(y.end(), L, L + 128); } return y; };
    const std::string two = st("{\"p\":2,\"v\":2}", "{\"p\":5,\"v\":2}");
    const auto y = run("{\"sid\":\"tst1\"," + cuts + ",\"len\":8," + two + ",\"lv\":1}", true);
    const double g330 = goertzel(y, 330, sr), g660 = goertzel(y, 660, sr), g440 = goertzel(y, 440, sr), g110 = goertzel(y, 110, sr);
    std::printf("     330 %.5f  660 %.5f  440 %.5f  110 %.5f  rms %.4f\n", g330, g660, g440, g110, rms(y));
    expect(g330 > 1e-3 && g660 > 1e-3, "the steps play their parts (3 and 6)");
    expect(g440 < g330 * .05 && g110 < g330 * .15, "no other part sounds");   // 110 Hz: only what the short parts spread there
    const auto up = run("{\"sid\":\"tst1\"," + cuts + ",\"len\":8," + st("{\"p\":1,\"v\":2,\"t\":12}", "{\"p\":-1}") + "}", true);
    std::printf("     part 2 an octave up: 440 %.5f  220 %.5f\n", goertzel(up, 440, sr), goertzel(up, 220, sr));
    expect(goertzel(up, 440, sr) > goertzel(up, 220, sr) * 8, "a step's pitch (+12) plays the part an octave up");
    const auto tu = run("{\"sid\":\"tst1\"," + cuts + ",\"len\":8,\"tune\":-12," + st("{\"p\":3,\"v\":2}", "{\"p\":-1}") + "}", true);
    expect(goertzel(tu, 220, sr) > goertzel(tu, 440, sr) * 8, "the module's tune (-12) plays an octave down");
    const auto half = run("{\"sid\":\"tst1\"," + cuts + ",\"len\":8," + two + ",\"lv\":0.5}", true);
    std::printf("     level 1 rms %.4f  level .5 rms %.4f\n", rms(y), rms(half));
    expect(rms(half) > rms(y) * .35 && rms(half) < rms(y) * .85, "a lower level is softer");   // the master's compressor and limiter make it less than half
    const auto mu = run("{\"sid\":\"tst1\"," + cuts + ",\"len\":8," + two + ",\"mu\":1}", true);
    expect(rms(mu) < rms(y) * .01, "mute is silent");
    const auto soft = run("{\"sid\":\"tst1\"," + cuts + ",\"len\":8," + st("{\"p\":2,\"v\":1}", "{\"p\":5,\"v\":1}") + "}", true);
    std::printf("     accent rms %.4f  soft rms %.4f (x%.3f)\n", rms(y), rms(soft), rms(soft) / rms(y));
    expect(rms(soft) < rms(y) * .95 && rms(soft) > rms(y) * .5, "a step without accent is softer");   // (v521) .95: the master limiter (not the tape stage any more) evens the loud hits
    const auto gate = run("{\"sid\":\"tst1\"," + cuts + ",\"len\":8,\"gate\":0," + two + "}", true);
    std::printf("     gate 0 rms %.4f\n", rms(gate));
    expect(rms(gate) < rms(y) * .9 && rms(gate) > 0, "a short gate cuts the part");
    const auto none = run("{\"sid\":\"gone\"," + cuts + ",\"len\":8," + two + "}", true);
    expect(rms(none) < 1e-5, "a sound that is not there is silent");
    const auto nos = run("{\"sid\":\"tst1\"," + cuts + ",\"len\":8," + two + "}", false);
    expect(rms(nos) < 1e-5, "no sample loaded: silent, no crash");
    const auto rev = run("{\"sid\":\"tst1\"," + cuts + ",\"len\":8,\"mono\":0," + st("{\"p\":2,\"v\":2,\"r\":1}", "{\"p\":5,\"v\":2}") + "}", true);
    expect(goertzel(rev, 330, sr) > 1e-3 && std::isfinite(rms(rev)), "a reversed step plays");
    bool fin = true; for (float v : y) if (!std::isfinite(v)) fin = false; expect(fin, "finite output");
    std::puts(fails ? "CHOPTEST FAILED" : "CHOPTEST OK"); return fails ? 1 : 0;
}
