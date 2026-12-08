// (v380) loop pitch through Host, as the SEQ.3 app plays it: the page sends each loop's rate (_rate) and, for a pitch-locked
// loop, a time-stretched copy (_sb = "lpst:<slot>"). Without _rate the loop is sped up to the tempo (as before); with _rate
// and no copy it plays at that rate; with a copy that is not here yet it plays as before; with the copy it plays the copy.
#include "blonda/host.hpp"
#include "blonda/json.hpp"
#include <cmath>
#include <cstdio>
#include <fstream>
#include <memory>
#include <sstream>
#include <vector>
using blonda::json::Value;
static int fails = 0;
static void expect(bool ok, const char* what) { std::printf("%s %s\n", ok ? "ok  " : "FAIL", what); if (!ok) ++fails; }
static double goertzel(const std::vector<float>& x, double f, double sr) {
    const double w = 2 * M_PI * f / sr, c = 2 * std::cos(w); double s1 = 0, s2 = 0;
    for (float v : x) { const double s = v + c * s1 - s2; s2 = s1; s1 = s; }
    return std::sqrt(s1 * s1 + s2 * s2 - c * s1 * s2) / x.size();
}
int main(int argc, char** argv) {
    std::ifstream fi(argc > 1 ? argv[1] : "../App/Resources/default_project.json"); std::stringstream ss; ss << fi.rdbuf();
    Value P; if (!blonda::json::parse(ss.str(), P)) return 2;
    P.at("bpm") = Value::number(120); { Value m = Value::array(); for (int i = 0; i < 10; ++i) m.arr.push_back(Value::number(1)); P.at("mute") = m; }
    Value& M = P.at("_smpMeta").at("lp"); M.at("norm") = Value::number(1); M.at("bpm") = Value::number(120); M.at("bars") = Value::number(1);
    auto h = std::make_unique<blonda::Host>(); std::string err; if (!h->load(blonda::json::dump(P), &err)) { std::puts(err.c_str()); return 2; }
    const double sr = 48000; float L[128], R[128];
    auto run = [&](int blocks) { std::vector<float> y; for (int i = 0; i < blocks; ++i) { h->render(L, R, 128); h->collect(); y.insert(y.end(), L, L + 128); } return y; };
    const int n = 96000; std::vector<float> a(n); for (int i = 0; i < n; ++i) a[i] = (float)(.4 * std::sin(2 * M_PI * 440 * i / sr));
    h->addSample("lp", a.data(), a.data(), n);
    auto setLoop = [&](double rate, const char* sb) { Value& Lp = P.at("loops").at((size_t)0); Lp.at("sid") = Value::string_("lp"); Lp.at("on") = Value::number(1);
        if (rate > 0) Lp.at("_rate") = Value::number(rate); else Lp.erase("_rate"); if (sb) { Lp.at("_sb") = Value::string_(sb); Lp.at("_sbk") = Value::string_("k1"); } else { Lp.erase("_sb"); Lp.erase("_sbk"); }
        h->update(blonda::json::dump(P), &err); };
    const double up = std::pow(2.0, 2 / 12.0);
    auto pitch = [&]() { h->setPlaying(false); run(40); h->setPlaying(true); run(200); const auto y = run(400); const double a0 = goertzel(y, 440, sr), a2 = goertzel(y, 440 * up, sr); std::printf("     440: %.4f  494: %.4f\n", a0, a2); return a2 > a0 * 3 ? 2 : a0 > a2 * 3 ? 0 : -1; };
    setLoop(0, nullptr); expect(pitch() == 0, "no rate: the loop plays as it is (120 bpm at 120)");
    setLoop(up, nullptr); expect(pitch() == 2, "rate +2 st (free pitch): 2 semitones up");
    setLoop(up, "lpst:0"); expect(pitch() == 0, "locked, the copy not here yet: plays as before");
    std::vector<float> st((size_t)(n * up)); for (size_t i = 0; i < st.size(); ++i) st[i] = (float)(.4 * std::sin(2 * M_PI * 440 * i / sr));   // the stretched copy: longer, same pitch
    h->addSample("lpst:0", st.data(), st.data(), (int)st.size()); h->rebindSamples(); expect(pitch() == 2, "locked, with the copy: 2 semitones up");
    {   // (v426) the loops' own fx rack (S.tfx['@lp'].rack): a crush at 3 bits adds the 3rd harmonic to the 440 Hz loop
        setLoop(0, nullptr); h->setPlaying(false); run(40); h->setPlaying(true); run(200); const auto y0 = run(400);
        Value rk; blonda::json::parse(R"([{"id":"lc","t":"crush","on":1,"p":{"bits":3,"rate":1,"mix":1}}])", rk);
        P.at("tfx").at("@lp").at("rack") = rk; h->update(blonda::json::dump(P), &err); run(4);
        h->setPlaying(false); run(40); h->setPlaying(true); run(200); const auto y1 = run(400);
        const double h0 = goertzel(y0, 1320, sr), h1 = goertzel(y1, 1320, sr); std::printf("     1320 Hz: without %.5f  with %.5f\n", h0, h1);
        expect(h1 > h0 * 2.5, "a crush in the loops' rack changes the loop");
        P.at("tfx").at("@lp").at("rack") = Value::array(); h->update(blonda::json::dump(P), &err); run(4);
        h->setPlaying(false); run(40); h->setPlaying(true); run(200); const auto y2 = run(400);
        expect(goertzel(y2, 1320, sr) < h0 * 2 + 1e-5, "an empty loops rack: the loop as it was");
    }
    {   // (v427) a new project empties the loop slots: the loop that played stops (it went on before)
        setLoop(0, nullptr); h->setPlaying(false); run(40); h->setPlaying(true); run(200); const auto y0 = run(400);
        P.at("loops").at((size_t)0).at("sid") = Value(); h->update(blonda::json::dump(P), &err); run(4);
        h->setPlaying(false); run(40); h->setPlaying(true); run(200); const auto y1 = run(400);
        std::printf("     440 Hz: with the loop %.4f  slot emptied %.5f\n", goertzel(y0, 440, sr), goertzel(y1, 440, sr));
        expect(goertzel(y0, 440, sr) > .01 && goertzel(y1, 440, sr) < goertzel(y0, 440, sr) * .02, "an emptied loop slot is silent");
    }
    {   // (v435) each loop slot has its own channel: rack, pan, mute and solo per slot (web 118 loopCh, 213 'l:k')
        std::vector<float> b(n); for (int i = 0; i < n; ++i) b[i] = (float)(.4 * std::sin(2 * M_PI * 660 * i / sr));
        h->addSample("lp2", b.data(), b.data(), n); Value& M2 = P.at("_smpMeta").at("lp2"); M2.at("norm") = Value::number(1); M2.at("bpm") = Value::number(120); M2.at("bars") = Value::number(1);
        setLoop(0, nullptr); { Value& L1 = P.at("loops").at((size_t)1); L1.at("sid") = Value::string_("lp2"); L1.at("on") = Value::number(1); L1.at("vol") = Value::number(.8); }
        auto runLR = [&](std::vector<float>& yl, std::vector<float>& yr) { h->update(blonda::json::dump(P), &err); run(4); h->setPlaying(false); run(40); h->setPlaying(true); run(200);
            yl.clear(); yr.clear(); for (int i = 0; i < 400; ++i) { h->render(L, R, 128); h->collect(); yl.insert(yl.end(), L, L + 128); yr.insert(yr.end(), R, R + 128); } };
        std::vector<float> l0, r0, l1, r1; runLR(l0, r0);
        const double a440 = goertzel(l0, 440, sr), a660 = goertzel(l0, 660, sr); std::printf("     both slots: 440 %.4f  660 %.4f\n", a440, a660);
        expect(a440 > .01 && a660 > .01, "two loop slots play together");
        Value rk; blonda::json::parse(R"([{"id":"lc","t":"crush","on":1,"p":{"bits":3,"rate":1,"mix":1}}])", rk); P.at("tfx").at("@lp1").at("rack") = rk; runLR(l1, r1);
        std::printf("     crush on slot 1: 1320 %.5f -> %.5f   1980 %.5f -> %.5f\n", goertzel(l0, 1320, sr), goertzel(l1, 1320, sr), goertzel(l0, 1980, sr), goertzel(l1, 1980, sr));
        expect(goertzel(l1, 1320, sr) > goertzel(l0, 1320, sr) * 2.5 + 1e-4 && goertzel(l1, 1980, sr) < goertzel(l0, 1980, sr) * 2 + 1e-4, "a crush on loop 1's own rack changes loop 1, not loop 2");
        P.at("tfx").at("@lp1").at("rack") = Value::array();
        P.at("loops").at((size_t)0).at("pan") = Value::number(-1); runLR(l1, r1);
        std::printf("     loop 1 pan left: L 440 %.4f  R 440 %.5f  R 660 %.4f\n", goertzel(l1, 440, sr), goertzel(r1, 440, sr), goertzel(r1, 660, sr));
        expect(goertzel(r1, 440, sr) < goertzel(l1, 440, sr) * .02 && goertzel(r1, 660, sr) > .01, "loop 1 panned hard left: gone from the right, loop 2 stays");
        P.at("loops").at((size_t)0).at("pan") = Value::number(0); P.at("loops").at((size_t)0).at("mute") = Value::number(1); runLR(l1, r1);
        expect(goertzel(l1, 440, sr) < a440 * .02 && goertzel(l1, 660, sr) > a660 * .8, "loop 1 muted: silent, loop 2 plays");
        P.at("loops").at((size_t)0).at("mute") = Value::number(0); { Value so = Value::array(); for (int i = 0; i < 57; ++i) so.arr.push_back(Value::number(i == 54 ? 1 : 0)); P.at("solos") = so; } runLR(l1, r1);
        std::printf("     loop 2 solo: 440 %.5f  660 %.4f\n", goertzel(l1, 440, sr), goertzel(l1, 660, sr));
        expect(goertzel(l1, 440, sr) < a440 * .02 && goertzel(l1, 660, sr) > a660 * .8, "loop 2 solo: only loop 2 plays (and the loops bus stays open)");
        P.at("solos") = Value::array(); runLR(l1, r1);
        expect(std::fabs(goertzel(l1, 440, sr) - a440) < a440 * .05 && std::fabs(goertzel(l1, 660, sr) - a660) < a660 * .05, "all back: both as before");
    }
    std::printf("%s\n", fails ? "FAILED" : "all ok"); return fails ? 1 : 0;
}
