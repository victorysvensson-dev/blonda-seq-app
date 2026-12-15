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
    {   // (v403) the mastering effects' pictures: the engine reports what calm, dynamic EQ and the clipper do right now
        const std::string mr = R"([{"id":"c1","t":"calm","on":1,"p":{"depth":1,"sharp":0.8,"speed":0.5,"delta":0,"mix":1}},{"id":"d1","t":"dyneq","on":1,"p":{"f1":120,"g1":-8,"f2":900,"g2":4,"f3":4500,"g3":-8,"thresh":-50,"speed":0.5,"mix":1}},{"id":"k1","t":"clipper","on":1,"p":{"drive":18,"ceiling":-6,"soft":0.5,"mix":1}}])";
        auto h = std::make_unique<blonda::Host>(); h->sampleRate = 48000; std::string err; h->load(with(R"({"rows":[]})", mr), &err); h->setPlaying(true);
        float L[128], R[128], x[blonda::kExtraMeters]; float calmMin = 0, dyLo = 0, clipMax = -99;
        for (int b = 0; b < 48000 * 4 / 128; ++b) { h->render(L, R, 128); if (b % 12 == 11) { h->extraMeters(x);
            if ((int)x[12] == (int)blonda::FxCalm) for (int i = 0; i < 16; ++i) calmMin = std::min(calmMin, x[13 + i]);
            if ((int)x[29] == (int)blonda::FxDyneq) dyLo = std::min(dyLo, x[30]);
            if ((int)x[46] == (int)blonda::FxClipper) clipMax = std::max(clipMax, x[47]); } }
        std::printf("     meters: calm %.2f dB, dyneq low %.2f dB, clipper peak %.2f dB over, slot 4 type %d\n", calmMin, dyLo, clipMax, (int)x[63]);
        expect((int)x[12] == (int)blonda::FxCalm && (int)x[29] == (int)blonda::FxDyneq && (int)x[46] == (int)blonda::FxClipper && (int)x[63] == -1, "the master rack's effects are reported in order");
        expect(calmMin < -0.3f && dyLo < -0.5f, "calm and the dynamic EQ report what they cut");
        expect(clipMax > 3.f, "the clipper reports how far over the ceiling it is driven");
    }
    {   // (v415) a drum step's pitch (web st.pt, the piano roll on a drum): +12 plays the kick an octave up
        auto kickOnly = [&](float pt) { V Q; blonda::json::parse(base, Q); V& pats = Q.at("pats");
            for (auto& pt0 : pats.arr) for (auto& row : pt0.arr) for (auto& c : row.arr) if (c.type == V::Object) { c.at("v") = V::number(0); c.erase("pt"); }
            for (int q : {0, 8}) { V& c = pats.arr[0].arr[0].arr[q]; c.at("v") = V::number(1); if (pt) c.at("pt") = V::number(pt); }
            if (Q.at("roll").type == V::Array) for (auto& r : Q.at("roll").arr) if (r.type == V::Object) for (auto& kv : r.obj) kv.second = V::array();
            if (Q.at("stx").type == V::Object) Q.at("stx").at("on") = V::number(0);
            if (Q.at("loops").type == V::Array) for (auto& L : Q.at("loops").arr) if (L.type == V::Object) L.at("on") = V::number(0);
            Q.at("song") = V::number(0); Q.at("pat") = V::number(0); if (Q.at("dk").type == V::Object) Q.at("dk").erase("kick");
            return blonda::json::dump(Q); };
        auto tuned = [&](float t) { V Q; blonda::json::parse(kickOnly(0), Q); Q.at("params").at("kick").at("tune") = V::number(t); return blonda::json::dump(Q); };
        const auto y0 = render(kickOnly(0), 1), y1 = render(kickOnly(12), 1), yT = render(tuned(12), 1);
        std::printf("     drum step pitch: +12 on the step vs tune +12 on the track: rms diff %.2g, vs as it is %.2g\n", diff(y1, yT), diff(y1, y0));
        expect(diff(y1, yT) < 1e-6 && diff(y1, y0) > 1e-3, "a drum step's pitch (+12) plays like the track tuned +12 (as the web adds it to tune)");
    }
    {   // (v416) choke groups (web S.ck[id] '1'…'4'): a hit cuts what rings only in its own group
        auto two = [&](const char* gk, const char* gc) { V Q; blonda::json::parse(base, Q); V& pats = Q.at("pats");
            for (auto& pt0 : pats.arr) for (auto& row : pt0.arr) for (auto& c : row.arr) if (c.type == V::Object) c.at("v") = V::number(0);
            pats.arr[0].arr[0].arr[0].at("v") = V::number(1); pats.arr[0].arr[2].arr[2].at("v") = V::number(1);   // kick on 1, clap on 3
            if (Q.at("roll").type == V::Array) for (auto& r : Q.at("roll").arr) if (r.type == V::Object) for (auto& kv : r.obj) kv.second = V::array();
            if (Q.at("stx").type == V::Object) Q.at("stx").at("on") = V::number(0);
            if (Q.at("loops").type == V::Array) for (auto& L : Q.at("loops").arr) if (L.type == V::Object) L.at("on") = V::number(0);
            Q.at("song") = V::number(0); Q.at("pat") = V::number(0); Q.at("params").at("kick").at("decay") = V::number(1);
            V ck = V::object(); if (*gk) ck.at("kick") = V::string_(gk); if (*gc) ck.at("clap") = V::string_(gc); Q.at("ck") = ck; return blonda::json::dump(Q); };
        const auto yN = render(two("", ""), 1), yD = render(two("1", "2"), 1), yS = render(two("2", "2"), 1), yO = render(two("on", "1"), 1);
        std::printf("     choke groups: different groups vs none %.2g, same group vs none %.2g, 'on' + 1 vs same group %.2g\n", diff(yD, yN), diff(yS, yN), diff(yO, yS));
        expect(diff(yD, yN) < 1e-6, "tracks in different choke groups do not cut each other");
        expect(diff(yS, yN) > 1e-3, "tracks in the same choke group cut each other");
        expect(diff(yO, yS) < 1e-6, "an old project's 'on' is choke group 1");
    }
    {   // (v423) crush is a true mix: at 100 % the dry sound is gone, so it sounds clearly different from 0 %
        auto cr = [&](double on, double mix) { V Q; blonda::json::parse(base, Q); V& X = Q.at("fx").at("crush"); X.at("on") = V::number(on); X.at("bits") = V::number(3); X.at("mix") = V::number(mix); return render(blonda::json::dump(Q), secs); };
        const auto yOff = cr(0, 1), yM0 = cr(1, 0), yM1 = cr(1, 1);
        double e = 0; for (float v : yOff) e += (double)v * v; e /= yOff.size();
        expect(diff(yM0, yOff) < 1e-9, "crush at mix 0 is the dry sound");
        expect(diff(yM1, yOff) > std::sqrt(e) * .3, "crush at mix 100 % (3 bits) changes the sound clearly");
    }
    {   // (v423) tape and crush as rack effects (the master's fixed stages moved into the rack): both change the sound, bypassed they do not
        const auto yB = render(base, secs);
        const auto yT = render(with(R"({"rows":[]})", R"([{"id":"t1","t":"tape","on":1,"p":{"drive":0.6,"tone":0.3,"mix":1}}])"), secs);
        const auto yC = render(with(R"({"rows":[]})", R"([{"id":"c1","t":"crush","on":1,"p":{"bits":4,"rate":4,"mix":1}}])"), secs);
        const auto yX = render(with(R"({"rows":[]})", R"([{"id":"c1","t":"crush","on":0,"p":{"bits":4,"rate":4,"mix":1}}])"), secs);
        double e = 0; for (float v : yB) e += (double)v * v; e = std::sqrt(e / yB.size());
        expect(diff(yT, yB) > e * .1, "the tape rack effect changes the sound");
        expect(diff(yC, yB) > e * .1, "the crush rack effect changes the sound");
        expect(diff(yX, yB) < 1e-6, "a bypassed crush changes nothing");
        expect(blonda::fxTypeOf("tape") == blonda::FxTape && blonda::fxTypeOf("crush") == blonda::FxCrush && blonda::fxKeyOf("bits") == blonda::FkBits, "tape, crush and bits are known by name");
    }
    {   // (v425) character effects: each changes the sound in the master rack, by name
        const auto yB = render(base, secs); double e = 0; for (float v : yB) e += (double)v * v; e = std::sqrt(e / yB.size());
        const char* fx[] = {R"({"id":"a","t":"tape","on":1,"p":{"drive":0.4,"tone":0.6,"mix":1,"wow":0.8,"flutter":0.6,"hiss":0.3}})",
                            R"({"id":"b","t":"lofi","on":1,"p":{"noise":0.5,"wobble":0.5,"tone":0.3,"drive":0.4,"bits":8,"mix":1}})",
                            R"({"id":"c","t":"punch","on":1,"p":{"punch":0.8,"sustain":-0.5,"drive":0.4,"sub":0.8,"freq":50,"clip":0.5}})",
                            R"({"id":"d","t":"drumbus","on":1,"p":{"boom":0.6,"punch":0.6,"crunch":0.5,"air":0.5,"glue":0.6,"mix":1}})",
                            R"({"id":"e","t":"grain","on":1,"p":{"size":150,"density":20,"spread":0.5,"pitch":5,"drift":0.3,"freeze":0,"mix":1}})"};
        const char* nm[] = {"tape (wow, flutter, hiss)", "lofi", "punch", "drum bus", "grain"};
        for (int i = 0; i < 5; ++i) { const auto y = render(with(R"({"rows":[]})", std::string("[") + fx[i] + "]"), secs); bool fin = true; for (float v : y) if (!std::isfinite(v)) fin = false;
            expect(fin && diff(y, yB) > e * .1, (std::string("the ") + nm[i] + " rack effect changes the sound, no NaN").c_str()); }
        expect(blonda::fxTypeOf("lofi") == blonda::FxLofi && blonda::fxTypeOf("grain") == blonda::FxGrain && blonda::fxKeyOf("freeze") == blonda::FkFreeze, "the new effects and knobs are known by name");
    }
    {   // (v426) tape: wow rate, drift, age and bump each change it; at their defaults it is the v425 tape
        const auto tp = [&](const char* extra) { return render(with(R"({"rows":[]})", std::string(R"([{"id":"t","t":"tape","on":1,"p":{"drive":0.4,"tone":0.6,"mix":1,"wow":0.5,"flutter":0.3,"hiss":0)") + extra + "}}]"), secs); };
        const auto y0 = tp(""), yd = tp(R"(,"rate":0.55,"drift":0,"age":0,"bump":0)"); double e = 0; for (float v : y0) e += (double)v * v; e = std::sqrt(e / y0.size());
        expect(diff(y0, yd) < 1e-9, "tape: the new knobs at their defaults change nothing");
        expect(diff(tp(R"(,"rate":2)"), y0) > e * .02, "tape: wow rate changes it");
        expect(diff(tp(R"(,"drift":1)"), y0) > e * .05, "tape: drift changes it");
        expect(diff(tp(R"(,"age":1)"), y0) > e * .02, "tape: age (dropouts) changes it");
        expect(diff(tp(R"(,"bump":1)"), y0) > e * .05, "tape: bump changes it");
    }
    {   // (v464) butter: changes the drums, no NaN; amount 0 leaves them nearly as they were (only the slow level match moves)
        const auto yB = render(base, secs); double e = 0; for (float v : yB) e += (double)v * v; e = std::sqrt(e / yB.size());
        const auto bt = [&](const char* a) { return render(with(R"({"rows":[]})", std::string(R"([{"id":"b","t":"butter","on":1,"p":{"amount":)") + a + R"(,"boom":0.6,"shack":0.5,"punch":0.6,"sustain":0.4,"drive":0.5,"glue":0.6,"air":0.5,"mix":1}}])"), secs); };
        const auto y1 = bt("0.8"), y0 = bt("0"); bool fin = true; for (float v : y1) if (!std::isfinite(v)) fin = false;
        expect(fin && diff(y1, yB) > e * .1, "the butter rack effect changes the sound, no NaN");
        expect(diff(y0, yB) < e * .02, "butter at amount 0 leaves the sound as it was");
        expect(blonda::fxTypeOf("butter") == blonda::FxButter && blonda::fxKeyOf("shack") == blonda::FkShack && blonda::fxKeyOf("amount") == blonda::FkAmount, "butter and its knobs are known by name");
    }
    {   // (v476) eq, dj eq, high pass, low pass: flat at their neutral settings, change the sound when turned, no NaN, known by name
        const auto yB = render(base, secs); double e = 0; for (float v : yB) e += (double)v * v; e = std::sqrt(e / yB.size());
        const auto fx = [&](const std::string& t, const std::string& p) { return render(with(R"({"rows":[]})", R"([{"id":"q","t":")" + t + R"(","on":1,"p":{)" + p + "}}]"), secs); };
        const auto eq0 = fx("eq", R"("lf":100,"lg":0,"lmf":400,"lmg":0,"hmf":2500,"hmg":0,"q":0.9,"hf":8000,"hg":0,"out":0)"), eq1 = fx("eq", R"("lf":100,"lg":6,"lmf":400,"lmg":-6,"hmf":2500,"hmg":4,"q":0.9,"hf":8000,"hg":-6,"out":0)");
        const auto dj0 = fx("djeq", R"("low":0,"mid":0,"high":0)"), dj1 = fx("djeq", R"("low":-1,"mid":0,"high":0)");
        const auto hp = fx("hpf", R"("freq":600,"reso":0.3,"slope":1)"), lp = fx("lpf", R"("freq":800,"reso":0.3,"slope":0)");
        bool fin = true; for (const auto* y : {&eq1, &dj1, &hp, &lp}) for (float v : *y) if (!std::isfinite(v)) fin = false;
        std::printf("     eq flat %.2g · eq turned %.3f · dj eq flat (allpass) %.3f · low killed %.3f · high pass %.3f · low pass %.3f (of %.3f)\n", diff(eq0, yB), diff(eq1, yB), diff(dj0, yB), diff(dj1, yB), diff(hp, yB), diff(lp, yB), e);
        expect(fin && diff(eq0, yB) < 1e-6 && diff(eq1, yB) > e * .05, "eq: flat at 0 dB, changes the sound when turned, no NaN");
        expect(diff(dj1, yB) > e * .2 && diff(hp, yB) > e * .1 && diff(lp, yB) > e * .1, "dj eq kills a band, high and low pass cut");
        expect(blonda::fxTypeOf("eq") == blonda::FxEq && blonda::fxTypeOf("djeq") == blonda::FxDjeq && blonda::fxTypeOf("hpf") == blonda::FxHpf && blonda::fxTypeOf("lpf") == blonda::FxLpf
               && blonda::fxKeyOf("hmg") == blonda::FkHmg && blonda::fxKeyOf("slope") == blonda::FkSlope, "eq, dj eq, high and low pass are known by name");
    }
    std::puts(fails ? "MFXTEST FAIL" : "MFXTEST OK");
    return fails ? 1 : 0;
}
