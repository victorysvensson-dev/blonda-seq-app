// Orbit (web 233b, v338): DUNK's channels played by their own rings, past the pattern.
// Checks: the rings play with every pattern track muted; a ring's length makes it loop on its own; the low cut takes the
// kick's lows away; level 0 and the mute (S.orb.mu / _orbMute) are silent; a solo on Orbit (S.solos[51]) silences the
// pattern's tracks; an empty Orbit adds nothing (an old project sounds the same).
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

static std::vector<float> render(const std::string& js, double secs, std::vector<float>* right = nullptr) {
    auto h = std::make_unique<blonda::Host>(); h->sampleRate = 48000; std::string err;
    if (!h->load(js, &err)) { std::printf("load: %s\n", err.c_str()); ++fails; return {}; }
    h->setPlaying(true); float L[128], R[128]; std::vector<float> y; const int N = (int)(secs * 48000 / 128);
    for (int b = 0; b < N; ++b) { h->render(L, R, 128); for (int i = 0; i < 128; ++i) { y.push_back(L[i] + R[i]); if (right) right->push_back(L[i] - R[i]); } }
    return y;
}
static double rms(const std::vector<float>& y, size_t a = 0, size_t b = 0) { if (!b || b > y.size()) b = y.size(); double e = 0; for (size_t i = a; i < b; ++i) e += (double)y[i] * y[i]; return std::sqrt(e / std::max<size_t>(1, b - a)); }
static double band(const std::vector<float>& x, double f0, double f1) {   // energy between f0 and f1 (a sum of Goertzel bins)
    double e = 0; const double sr = 48000;
    for (double f = f0; f <= f1; f += 2) { const double w = 2 * M_PI * f / sr, c = 2 * std::cos(w); double s1 = 0, s2 = 0;
        for (float v : x) { const double s = v + c * s1 - s2; s2 = s1; s1 = s; } e += (s1 * s1 + s2 * s2 - c * s1 * s2) / ((double)x.size() * x.size()); }
    return 10 * std::log10(e + 1e-30);
}

int main(int argc, char** argv) {
    std::ifstream fi(argc > 1 ? argv[1] : "../App/Resources/default_project.json"); std::stringstream ss; ss << fi.rdbuf();
    V base; if (!blonda::json::parse(ss.str(), base)) { std::puts("bad project"); return 2; }
    // every pattern track muted, so only Orbit can sound
    auto make = [&](const std::string& orb, bool muteTracks, const std::string& solos = "", int orbMute = -1) {
        V p = base; if (muteTracks) { V m = V::array(); for (int i = 0; i < blonda::kTracks; ++i) m.arr.push_back(V::number(1)); p.at("mute") = m; }
        if (!orb.empty()) { V o; blonda::json::parse(orb, o); p.at("orb") = o; }
        if (!solos.empty()) { V s; blonda::json::parse(solos, s); p.at("solos") = s;
            V m; blonda::json::parse(R"({"all":1,"ack":1})", m); p.at("_stxMute") = m; }   // the page closes the Starter under another solo (piece 205)
        if (orbMute >= 0) p.at("_orbMute") = V::number(orbMute);
        return blonda::json::dump(p); };
    const std::string kick16 = R"({"r":[{"s":[2,0,0,0,1,0,0,0,2,0,0,0,1,0,0,0],"l":16},{"s":[],"l":16},{"s":[],"l":16},{"s":[],"l":16},{"s":[],"l":16},{"s":[],"l":16},{"s":[],"l":16},{"s":[],"l":16}],"lc":20,"lv":1,"mu":0})";
    auto with = [&](std::string o, const std::string& k, const std::string& v) { const size_t at = o.find("\"" + k + "\":"); const size_t e = o.find_first_of(",}", at); return o.substr(0, at) + "\"" + k + "\":" + v + o.substr(e); };

    const auto silent = render(make("", true), 2.0);
    const auto play = render(make(kick16, true), 2.0);
    std::printf("     tracks muted, no Orbit %.6f · Orbit kick %.4f\n", rms(silent), rms(play));
    expect(rms(silent) < 1e-5 && rms(play) > .01, "Orbit plays its rings past the muted pattern");

    {   // the hat ring, length 3 with one hit (a short sound, so each onset stands alone): hits every 3 steps (118 bpm: a 16th is 0.127 s)
        const std::string r3 = R"({"r":[{"s":[],"l":16},{"s":[],"l":16},{"s":[],"l":16},{"s":[1,0,0],"l":3},{"s":[],"l":16},{"s":[],"l":16},{"s":[],"l":16},{"s":[],"l":16}],"lc":20,"lv":1,"mu":0})";
        V pr = base; const double bpm = pr["bpm"].numOr(118), st = 60.0 / bpm / 4;
        const auto y = render(make(r3, true), 3.0); std::vector<double> on;
        const int fr = 128; std::vector<double> en; for (size_t i = 0; i + fr < y.size(); i += fr) en.push_back(rms(y, i, i + fr)); double mx = 0; for (double e : en) mx = std::max(mx, e);
        bool arm = true; for (size_t k = 0; k < en.size(); ++k) { if (arm && en[k] > .3 * mx) { on.push_back(k * fr / 48000.0); arm = false; } else if (en[k] < .03 * mx) arm = true; }
        bool ok = on.size() >= 4; for (size_t k = 2; k < on.size() && ok; ++k) ok = std::fabs((on[k] - on[k - 2]) - 6 * st) < .006;   // two gaps at a time: swing moves the odd steps
        std::printf("     length 3: %zu onsets, first gaps %.3f %.3f s (want %.3f)\n", on.size(), on.size() > 1 ? on[1] - on[0] : 0, on.size() > 2 ? on[2] - on[1] : 0, 3 * st);
        expect(ok, "a ring loops over its own length");
    }
    {   // low cut 400 Hz: the kick's lows (40–80 Hz) drop, its click stays
        const auto a = render(make(kick16, true), 2.0), b = render(make(with(kick16, "lc", "400"), true), 2.0);
        const double la = band(a, 40, 80), lb = band(b, 40, 80), ha = band(a, 2000, 2100), hb = band(b, 2000, 2100);
        std::printf("     low cut 400: 40–80 Hz %.1f → %.1f dB · 2 kHz %.1f → %.1f dB\n", la, lb, ha, hb);
        expect(la - lb > 15 && hb > ha - 1, "the low cut takes the lows (and leaves the click)");
    }
    {
        const auto lv0 = render(make(with(kick16, "lv", "0"), true), 2.0), mu = render(make(with(kick16, "mu", "1"), true), 2.0), mu2 = render(make(kick16, true, "", 1), 2.0);
        std::printf("     level 0 %.6f · S.orb.mu %.6f · _orbMute %.6f\n", rms(lv0, 4800), rms(mu, 4800), rms(mu2, 4800));
        expect(rms(lv0, 4800) < 1e-4 && rms(mu, 4800) < 1e-4 && rms(mu2, 4800) < 1e-4, "level 0 and the mute are silent");
    }
    {   // v350: the fill – automatic in the last beat of every 4th bar (fe), every step while held (fh); a kick ring alone
        auto bpm120 = [&](const std::string& js) { V p; blonda::json::parse(js, p); p.at("bpm") = V::number(120); return blonda::json::dump(p); };
        const auto a = render(bpm120(make(kick16, true)), 8.6), b = render(bpm120(make(with(kick16, "mu", "0,\"fe\":4"), true)), 8.6), h = render(bpm120(make(with(kick16, "mu", "0,\"fh\":1"), true)), 2.0);
        auto dd = [&](double t0, double t1) { double e = 0; size_t n = 0; for (size_t i = (size_t)(t0 * 48000); i < (size_t)(t1 * 48000) && i < a.size() && i < b.size(); ++i, ++n) e += (double)(a[i] - b[i]) * (a[i] - b[i]); return std::sqrt(e / std::max<size_t>(1, n)); };
        const double before = dd(0, 7.45), during = dd(7.5, 8.05), after = dd(8.1, 8.5);
        double dh = 0; for (size_t i = 0; i < h.size() && i < a.size(); ++i) dh += (double)(h[i] - a[i]) * (h[i] - a[i]); dh = std::sqrt(dh / std::max<size_t>(1, h.size()));
        std::printf("     auto fill every 4 bars: difference before %.6f · in bar 4's last beat %.4f · after %.6f · held %.4f\n", before, during, after, dh);
        expect(before < 1e-6 && during > .01 && dh > .01, "the fill plays in the last beat of every 4th bar, and all the time while held");
    }
    {   // v345: Orbit has its own bus (S.bus.or): the drum bus muted leaves it, its own bus mute / level / a solo on another bus act on it
        auto bus = [&](const std::string& js, const std::string& b) { V p; blonda::json::parse(js, p); V o; blonda::json::parse(b, o); p.at("bus") = o; return blonda::json::dump(p); };
        const std::string m = make(kick16, true);
        const auto dr0 = render(bus(m, R"({"dr":{"mute":1}})"), 2.0), or0 = render(bus(m, R"({"or":{"mute":1}})"), 2.0), orH = render(bus(m, R"({"or":{"lv":0.5}})"), 2.0),
                   soDr = render(bus(m, R"({"dr":{"solo":1}})"), 2.0), soOr = render(bus(m, R"({"or":{"solo":1}})"), 2.0);
        // level 0.5 is −6 dB into the master; its glue and limiter (on by default) bring that to about −4.5 dB at the output
        const double g = 20 * std::log10(rms(orH, 4800) / std::max(1e-9, rms(play, 4800)));
        std::printf("     drum bus muted %.4f · orbit bus muted %.6f · orbit bus 0.5: %.2f dB · drum bus soloed %.6f · orbit bus soloed %.4f\n", rms(dr0), rms(or0, 4800), g, rms(soDr, 4800), rms(soOr));
        expect(std::fabs(rms(dr0) - rms(play)) < 1e-6 && rms(soOr) > .01, "the drum bus does not touch Orbit (its own bus)");
        expect(rms(or0, 4800) < 1e-4 && rms(soDr, 4800) < 1e-4 && g < -3.5 && g > -7, "the orbit bus: mute, level and another bus's solo act on Orbit");
        blonda::Project q; std::string err; expect(q.loadJSON(bus(m, R"({"or":{"lv":0.7,"glue":0.3}})"), &err) && std::fabs(q.bus[3].lv - .7f) < 1e-5f
            && q.loadJSON(q.toJSON(bus(m, "{}")), &err) && std::fabs(q.bus[3].glue - .3f) < 1e-5f, "the orbit bus is read and saved");
    }
    {   // the pattern playing; Orbit soloed (S.solos[51]) silences it, Orbit with nothing in it adds nothing
        std::string s52 = "["; for (int i = 0; i < 52; ++i) s52 += (i ? "," : "") + std::string(i == 51 ? "1" : "0"); s52 += "]";
        const std::string empty = R"({"r":[{"s":[],"l":16},{"s":[],"l":16},{"s":[],"l":16},{"s":[],"l":16},{"s":[],"l":16},{"s":[],"l":16},{"s":[],"l":16},{"s":[],"l":16}],"lc":20,"lv":1,"mu":0})";
        const auto pat = render(make("", false), 2.0), patE = render(make(empty, false), 2.0), solo = render(make(empty, false, s52), 2.0);
        double d = 0; for (size_t i = 0; i < std::min(pat.size(), patE.size()); ++i) d = std::max(d, (double)std::fabs(pat[i] - patE[i]));
        std::printf("     pattern %.4f · with an empty Orbit max diff %.2g · Orbit soloed %.6f\n", rms(pat), d, rms(solo, 4800));
        expect(rms(pat) > .005 && d < 1e-6, "an empty Orbit leaves the pattern as it was");
        expect(rms(solo, 4800) < 1e-4, "a solo on Orbit mutes the pattern's tracks");
    }
    {   // the MIDI drum map's audition: the kick an octave up (tune +12) doubles its pitch; a softer hit is quieter
        auto hit = [&](float vel, float tune) { auto h = std::make_unique<blonda::Host>(); h->sampleRate = 48000; std::string err; h->load(make(kick16, true), &err);
            float L[128], R[128]; for (int b = 0; b < 4; ++b) h->render(L, R, 128); h->dunkAudition(0, -1, vel, tune); std::vector<float> y;
            for (int b = 0; b < 150; ++b) { h->render(L, R, 128); for (int i = 0; i < 128; ++i) y.push_back(L[i] + R[i]); } return y; };
        auto zc = [](const std::vector<float>& y) { int z = 0; for (size_t i = 4800; i + 1 < 14400 && i + 1 < y.size(); ++i) if ((y[i] < 0) != (y[i + 1] < 0)) ++z; return z; };
        const auto a0 = hit(.9f, 0), a12 = hit(.9f, 12), soft = hit(.4f, 0);
        std::printf("     chromatic: zero crossings %d → %d (+12) · vel .9 %.4f, .4 %.4f\n", zc(a0), zc(a12), rms(a0), rms(soft));
        expect(zc(a12) > 1.7 * zc(a0) && zc(a12) < 2.3 * zc(a0), "the chromatic octave: +12 is an octave up");
        expect(rms(soft) < .8 * rms(a0) && rms(soft) > .05 * rms(a0), "the velocity sets the level");
    }
    {   // note repeat schedules ahead: an audition with a delay starts exactly that much later (the chain's own latency cancels out)
        auto onset = [&](double dl) { auto h = std::make_unique<blonda::Host>(); h->sampleRate = 48000; std::string err; h->load(make(kick16, true), &err);
            float L[128], R[128]; for (int b = 0; b < 4; ++b) h->render(L, R, 128); h->dunkAudition(0, -1, .9f, 0, dl);
            std::vector<float> y; for (int b = 0; b < 80; ++b) { h->render(L, R, 128); for (int i = 0; i < 128; ++i) y.push_back(L[i] + R[i]); }
            size_t on = 0; while (on < y.size() && std::fabs(y[on]) < 1e-3) ++on; return on / 48.0; };
        const double a = onset(0), b = onset(.1);
        std::printf("     audition onset %.1f ms, with 0.1 s delay %.1f ms\n", a, b);
        expect(std::fabs((b - a) - 100) < 1.5, "a delayed audition lands on its time");
    }
    {   // v468: each Orbit sound has its own channel (S.orb.ch[c] = {v, p, m}, the page's _orbOn) and rack (S.tfx['@or<c+1>']), Orbit's bus a rack (S.tfx['@or'])
        auto setJ = [&](const std::string& js, const std::string& path1, const std::string& key, const std::string& val) { V p; blonda::json::parse(js, p); V v; blonda::json::parse(val, v);
            if (path1.empty()) p.at(key) = v; else { V& o = p.at(path1); o.at(key) = v; } return blonda::json::dump(p); };
        const std::string m = make(kick16, true);
        const std::string chDef = R"([{"v":1,"p":0,"m":0},{"v":1,"p":0,"m":0},{"v":1,"p":0,"m":0},{"v":1,"p":0,"m":0},{"v":1,"p":0,"m":0},{"v":1,"p":0,"m":0},{"v":1,"p":0,"m":0},{"v":1,"p":0,"m":0}])";
        const auto def = render(setJ(m, "orb", "ch", chDef), 2.0);
        double d = 0; for (size_t i = 0; i < std::min(def.size(), play.size()); ++i) d = std::max(d, (double)std::fabs(def[i] - play[i]));
        const auto muted = render(setJ(m, "orb", "ch", R"([{"v":1,"p":0,"m":1}])"), 2.0), off = render(setJ(m, "", "_orbOn", "[0,1,1,1,1,1,1,1]"), 2.0),
                   other = render(setJ(m, "", "_orbOn", "[1,0,0,0,0,0,0,0]"), 2.0), half = render(setJ(m, "orb", "ch", R"([{"v":0.5,"p":0,"m":0}])"), 2.0);
        std::vector<float> dl, dr; const auto le = render(setJ(m, "orb", "ch", R"([{"v":1,"p":-1,"m":0}])"), 2.0, &dl); render(m, 2.0, &dr);
        double rL = 0; for (size_t i = 0; i < le.size(); ++i) { const double r = .5 * (le[i] - dl[i]); rL += r * r; } rL = std::sqrt(rL / std::max<size_t>(1, le.size()));   // the right side
        const double g = 20 * std::log10(rms(half, 4800) / std::max(1e-9, rms(play, 4800)));
        std::printf("     channels at their defaults: max diff %.2g · kick muted %.6f · _orbOn off %.6f · another sound on %.4f · level 0.5: %.2f dB · panned left, right side %.6f of %.4f\n",
                    d, rms(muted, 4800), rms(off, 4800), rms(other), g, rL, rms(le));
        expect(d < 1e-5, "Orbit's sound channels at their defaults sound as before");
        expect(rms(muted, 4800) < 1e-4 && rms(off, 4800) < 1e-4 && std::fabs(rms(other) - rms(play)) < 1e-6, "a sound channel's mute and the page's _orbOn silence that sound only");
        expect(g < -3.5 && g > -7 && rL < .02 * rms(le), "a sound channel's level and pan");
        const std::string rk = R"({"rack":[{"id":"t1","t":"butter","on":1,"p":{"amount":1,"boom":0.8,"shack":0.6,"punch":0.7,"sustain":0.5,"drive":0.6,"glue":0.5,"air":0.5,"mix":1}}]})";
        auto tfx = [&](const std::string& key) { V p; blonda::json::parse(m, p); V r; blonda::json::parse(rk, r); p.at("tfx").at(key) = r; return blonda::json::dump(p); };
        const auto r1 = render(tfx("@or1"), 2.0), r2 = render(tfx("@or2"), 2.0), rb = render(tfx("@or"), 2.0);
        double d1 = 0, d2 = 0, db = 0; for (size_t i = 0; i < play.size() && i < r1.size(); ++i) { d1 += (double)(r1[i] - play[i]) * (r1[i] - play[i]); d2 = std::max(d2, (double)std::fabs(r2[i] - play[i])); db += (double)(rb[i] - play[i]) * (rb[i] - play[i]); }
        d1 = std::sqrt(d1 / play.size()); db = std::sqrt(db / play.size());
        std::printf("     rack on the kick's channel: diff %.4f · on the (empty) snare's %.2g · on Orbit's bus %.4f\n", d1, d2, db);
        expect(d1 > .005 && d2 < 1e-6 && db > .005, "a sound channel's rack acts on its sound only, Orbit's bus rack on all of it");
        blonda::Project q; std::string err; expect(q.loadJSON(tfx("@or3"), &err) && q.racks[blonda::kOrbSlotRack + 2].size() == 1 && q.loadJSON(tfx("@or"), &err) && q.racks[blonda::kOrbRack].size() == 1, "the racks are read");
    }
    std::puts(fails ? "ORBTEST FAIL" : "ORBTEST OK");
    return fails ? 1 : 0;
}
