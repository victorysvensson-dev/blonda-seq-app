// Samples through Host: a one-shot replaces the kick synth, a loop restarts on the downbeat and is repitched to the
// tempo, the preview plays, removing a sample while it plays is safe, and the slots survive saving.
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

int main(int argc, char** argv) {
    std::ifstream fi(argc > 1 ? argv[1] : "../App/Resources/default_project.json"); std::stringstream ss; ss << fi.rdbuf();
    auto h = std::make_unique<blonda::Host>(); std::string err; if (!h->load(ss.str(), &err)) { std::puts(err.c_str()); return 2; }
    const double sr = 48000; float L[128], R[128];
    auto run = [&](int blocks) { std::vector<float> y; for (int i = 0; i < blocks; ++i) { h->render(L, R, 128); h->collect(); y.insert(y.end(), L, L + 128); } return y; };
    run(4);
    // only the kick plays
    for (int t = 1; t < 10; ++t) h->setMute(t, true);
    // a 1 kHz one-shot (0.3 s)
    std::vector<float> a(14400), b(14400); for (int i = 0; i < 14400; ++i) a[i] = b[i] = (float)(.5 * std::sin(2 * M_PI * 1000 * i / sr) * std::exp(-i / 6000.0));
    h->addSample("hit1", a.data(), b.data(), (int)a.size());
    h->togglePlay(); const auto synth = run(1500);
    h->assignDrum(0, "hit1"); h->bindDrum(0, 1.f); const auto smp = run(1500);
    const double g0 = goertzel(synth, 1000, sr), g1 = goertzel(smp, 1000, sr);
    std::printf("     kick 1 kHz energy: synth %.5f  sample %.5f\n", g0, g1);
    expect(g1 > g0 * 5, "one-shot replaces the kick synth");
    h->assignDrum(0, ""); h->bindDrum(0, 1.f); h->togglePlay(); run(100);
    // a one-bar loop recorded at half the tempo plays an octave up (rate = bpm / srcBpm)
    h->setMute(0, true);
    const int barF = (int)std::lround(240.0 / h->ui.bpm * sr);
    std::vector<float> l(barF / 2), r(barF / 2); for (size_t i = 0; i < l.size(); ++i) l[i] = r[i] = (float)(.4 * std::sin(2 * M_PI * 440 * i / sr));
    h->addSample("loop1", l.data(), r.data(), (int)l.size());
    h->assignLoop(0, "loop1"); h->bindLoop(0, h->ui.bpm / 2, 1, 1.f);
    h->togglePlay(); const auto lp = run(1600);
    const double g440 = goertzel(lp, 440, sr), g880 = goertzel(lp, 880, sr);
    std::printf("     loop: 440 Hz %.5f  880 Hz %.5f\n", g440, g880);
    expect(g880 > g440 * 10 && g880 > .02, "loop repitched to the tempo");
    // the loop starts on the downbeat: silence before the first downbeat, sound right after
    h->togglePlay(); run(200); h->togglePlay();
    const auto st = run(100); double pre = 0, post = 0; const int d0 = (int)(.06 * sr);
    for (int i = 0; i < d0 - 200; ++i) pre = std::max(pre, (double)std::abs(st[i]));
    for (int i = d0 + 400; i < d0 + 2400; ++i) post = std::max(post, (double)std::abs(st[i]));
    std::printf("     downbeat: before %.4f after %.4f\n", pre, post);
    expect(pre < .002 && post > .05, "loop starts on the downbeat");
    // volume and off
    h->setLoopVol(0, .2f); const auto q = run(800); double pk = 0; for (size_t i = 4000; i < q.size(); ++i) pk = std::max(pk, (double)std::abs(q[i]));
    {   // (v419) the level of a playing loop moved through a project update (the page sends the whole project): heard at once
        blonda::json::Value P; blonda::json::parse(h->toJSON(), P); P.at("loops").arr[0].at("vol") = blonda::json::Value::number(1.0); std::string er;
        h->update(blonda::json::dump(P), &er); const auto q2 = run(400); double pk3 = 0; for (size_t i = 8000; i < q2.size(); ++i) pk3 = std::max(pk3, (double)std::abs(q2[i]));
        std::printf("     vol .2 -> 1 while playing (project update): peak %.4f -> %.4f\n", pk, pk3);
        expect(pk3 > pk * 3, "a playing loop follows its new level from a project update (no stop and start)");        h->setLoopVol(0, .2f); run(100);   // back to .2 for the checks below
    }
    h->setLoopOn(0, false); const auto off = run(400); double pk2 = 0; for (size_t i = 12000; i < off.size(); ++i) pk2 = std::max(pk2, (double)std::abs(off[i]));
    std::printf("     vol .2 peak %.4f, off peak %.5f\n", pk, pk2);
    expect(pk > .01 && pk < .2 && pk2 < 1e-4, "loop volume and off");
    // saved slots
    { blonda::Project p; expect(p.loadJSON(h->toJSON(), &err) && p.loops[0].sid == "loop1" && !p.loops[0].on && std::abs(p.loops[0].vol - .2f) < 1e-5f, "loops saved"); }
    // remove a sample while it plays
    h->setLoopOn(0, true); run(800); h->removeSample("loop1"); const auto after = run(400);
    bool fin = true; for (float v : after) fin &= std::isfinite(v);
    expect(fin && h->loop(0).sid.empty() && !h->hasSample("loop1"), "remove while playing");
    // preview
    // (stopped, so only the preview can sound; the drum track plays the same sample)
    if (h->isPlaying()) h->togglePlay(); run(400); expect(goertzel(run(60), 1000, sr) < 1e-4, "silent before the preview");
    h->previewSample("hit1", 1.f, .8f); const auto pv = run(60);
    expect(goertzel(pv, 1000, sr) > .01, "preview plays");
    h->previewSample("hit1", 1.f, .8f); run(10); h->previewSample("", 1.f, 0.f); run(30); expect(goertzel(run(60), 1000, sr) < 1e-4, "an empty id stops the preview");
    // the sample editor plays from a point: later in the decaying sample = quieter, and it stops after dur
    {   auto pk = [](const std::vector<float>& y) { float m = 0; for (float v : y) m = std::max(m, std::fabs(v)); return m; };
        run(400); h->previewSample("hit1", 1.f, .8f, 0.0, 2.0); const float p0 = pk(run(20)); run(400);
        h->previewSample("hit1", 1.f, .8f, 0.2, 2.0); const float p2 = pk(run(20)); run(400);
        h->previewSample("hit1", 1.f, .8f, 0.0, 0.05); run(30); const float pe = pk(run(30));
        std::printf("     preview from 0 s peak %.3f, from 0.2 s %.3f, after a 0.05 s length %.5f\n", p0, p2, pe);
        expect(p0 > .05 && p2 < .6f * p0 && p2 > .02 * p0 && pe < 1e-4, "the preview starts at the point and stops after its length"); }
    // DUNK audition (web 233b: a pad that is not its track's sound), past the tracks and into drum track 0 (which plays a sample)
    {   auto rms = [](const std::vector<float>& y) { double e = 0; for (float v : y) e += v * v; return std::sqrt(e / std::max<size_t>(1, y.size())); };
        run(400); const double q0 = rms(run(40));
        h->dunkAudition(0, -1); const double a1 = rms(run(60)); run(400);
        h->dunkAudition(0, 0); const double am = rms(run(60)); run(600);   // track 0 is muted here: silent, as on the web
        h->setMute(0, false); run(50); h->dunkAudition(0, 0); const double a2 = rms(run(60)); run(600); const double q1 = rms(run(40)); h->setMute(0, true); run(50);
        std::printf("     dunk audition: quiet %.5f  past the tracks %.4f  muted track %.5f  track 0 %.4f  after %.5f\n", q0, a1, am, a2, q1);
        expect(q0 < 1e-4 && a1 > .003 && am < 1e-4 && a2 > .003 && q1 < 1e-3 && std::isfinite(a1 + a2), "DUNK audition plays once, both ways"); }
    // ---- sample editor + chop on a drum track (web: S.se / S.chop)
    {
        if (h->isPlaying()) h->togglePlay(); run(50);
        for (int t = 0; t < 10; ++t) h->setMute(t, t != 0);
        const int N = 24000;   // 0.5 s: first half 500 Hz, second half 2 kHz
        std::vector<float> x(N), y(N); for (int i = 0; i < N; ++i) x[i] = y[i] = (float)(.5 * std::sin(2 * M_PI * (i < N / 2 ? 500 : 2000) * i / sr));
        h->addSample("two", x.data(), y.data(), N); h->assignDrum(0, "two"); h->bindDrum(0, 1.f);
        h->setParam(0, 0, 2, 1.f);   // decay: whole sample
        auto hit = [&](int note) { h->noteOn(0, note, .9f); return run(150); };
        auto ratio = [&](const std::vector<float>& v) { return goertzel(v, 2000, sr) / std::max(1e-9, goertzel(v, 500, sr)); };
        const double plain = ratio(hit(60));
        h->setChop(0, {0.f, .5f});
        const double s0 = ratio(hit(1000)), s1 = ratio(hit(1001));
        std::printf("     chop: plain %.2f  slice 1 %.2f  slice 2 %.2f\n", plain, s0, s1);
        expect(s0 < .2 && s1 > 5, "chop: a slice plays only its part");
        h->setChop(0, {});
        blonda::SampleEdit e = h->sampleEdit(0); e.st = .5f; h->setSampleEdit(0, e);
        const double tr = ratio(hit(60)); std::printf("     trim start .5: %.2f\n", tr);
        expect(tr > 5, "trim: the start moves");
        // reverse: a 1 kHz tone that grows; backwards it starts loud
        std::vector<float> g(N), g2(N); for (int i = 0; i < N; ++i) g[i] = g2[i] = (float)(std::sin(2 * M_PI * 1000 * i / sr) * i / N);
        h->addSample("grow", g.data(), g2.data(), N); h->assignDrum(0, "grow"); h->bindDrum(0, 1.f);
        expect(h->sampleEdit(0).st == 0, "a new sample starts without the old edit");
        auto early = [&](const std::vector<float>& v) { double pk = 0; size_t i0 = 0; while (i0 < v.size() && std::abs(v[i0]) < 1e-4) ++i0; for (size_t i = i0; i < std::min(v.size(), i0 + 960); ++i) pk = std::max(pk, (double)std::abs(v[i])); return pk; };
        const double fwd = early(hit(60)); e = h->sampleEdit(0); e.rev = 1; h->setSampleEdit(0, e); const double bwd = early(hit(60));
        std::printf("     first 20 ms: forward %.3f  reversed %.3f\n", fwd, bwd);
        expect(bwd > fwd * 4, "reverse plays it backwards");
        // the sequencer: a step plays the slice it picked
        h->assignDrum(0, "two"); h->bindDrum(0, 1.f); h->setChop(0, {0.f, .5f});
        h->clearTrack(0); h->cycleStep(0, 0); h->setStepSlice(0, 0, 1);
        h->togglePlay(); const double sq = ratio(run(400)); h->togglePlay(); run(100);
        std::printf("     step picks slice 2: %.2f\n", sq);
        expect(sq > 5, "a step plays its slice");
        // saved and loaded again
        e = h->sampleEdit(0); e.fo = 12; e.g = 3; h->setSampleEdit(0, e);
        { blonda::Project p; const bool ok = p.loadJSON(h->toJSON(), &err);
          expect(ok && p.chop[0].sid == "two" && p.chop[0].cuts.size() == 2 && std::abs(p.chop[0].cuts[1] - .5f) < .01f && p.cells[p.pat][0][0].c == 1 && p.se[0].sid == "two" && std::abs(p.se[0].fo - 12) < 1e-4f && std::abs(p.se[0].g - 3) < 1e-4f, "edit, chop and step slices saved"); }
        // auto cuts: two hits → two slices
        std::vector<float> hh(N, 0.f), hh2; for (int k : {0, N / 2}) for (int i = 0; i < 4000; ++i) hh[k + i] = (float)(std::sin(2 * M_PI * 300 * i / sr) * std::exp(-i / 800.0));
        hh2 = hh; h->addSample("hits", hh.data(), hh2.data(), N);
        const auto cuts = h->chopAuto("hits", 0); std::printf("     auto cuts:"); for (float c : cuts) std::printf(" %.3f", c); std::printf("\n");
        expect(cuts.size() == 2 && std::abs(cuts[1] - .5f) < .02f, "chop finds the hits");
        // glitch: two pads at once
        h->togglePlay(); run(50); h->glitchHoldSet(1, 1 << 6); run(40);
        const int m = h->glitchActiveMask(); std::printf("     glitch mask %d\n", m);
        expect((m & 2) && (m & 64), "glitch: stutter and crush held together");
        h->glitchHoldSet(0, 0); run(40); expect(h->glitchActiveMask() == 0, "glitch: let go"); h->togglePlay(); run(20);
    }
    // MIDI out: start, a step event every 16th, the notes, stop
    {
        if (h->isPlaying()) h->togglePlay(); run(20);
        for (int t = 0; t < 10; ++t) h->setMute(t, false);
        blonda::MidiOutEv e; while (h->popMidiOut(e)) {}
        h->togglePlay(); run(375); h->togglePlay(); run(5);   // 1 s
        int starts = 0, stops = 0, steps = 0, notes = 0; long long lastStep = -1; bool order = true;
        while (h->popMidiOut(e)) { if (e.kind == 2) ++starts; if (e.kind == 3) ++stops; if (e.kind == 1) { if (e.f <= lastStep) order = false; lastStep = e.f; ++steps; } if (e.kind == 0) ++notes; }
        std::printf("     midi out: start %d stop %d steps %d notes %d\n", starts, stops, steps, notes);
        const int want = (int)(1.0 / (60.0 / h->ui.bpm / 4));
        expect(starts == 1 && stops == 1 && order && steps >= want - 1 && steps <= want + 3 && notes > 0, "midi out: start, steps, notes, stop");
        h->noteOn(0, 60, .9f); run(4); int live = 0; while (h->popMidiOut(e)) live += e.kind == 0; expect(live == 0, "midi out: live pads are not echoed");
    }
    h->shutdown();
    {   // (v417) adsr on a drum sample (web 220 / S.chopHold + S.chopEnv): a step lets go after one step, then the release
        auto mk = [&](bool adsr, double att) { blonda::json::Value P; blonda::json::parse(ss.str(), P); using V = blonda::json::Value;
            for (auto& pt0 : P.at("pats").arr) for (auto& row : pt0.arr) for (auto& c : row.arr) if (c.type == V::Object) c.at("v") = V::number(0);
            P.at("pats").arr[0].arr[0].arr[0].at("v") = V::number(1); P.at("pat") = V::number(0); P.at("song") = V::number(0); P.at("bpm") = V::number(120);
            if (P.at("stx").type == V::Object) P.at("stx").at("on") = V::number(0);
            if (P.at("loops").type == V::Array) for (auto& L : P.at("loops").arr) if (L.type == V::Object) L.at("on") = V::number(0);
            if (P.at("roll").type == V::Array) for (auto& r : P.at("roll").arr) if (r.type == V::Object) for (auto& kv : r.obj) kv.second = V::array();
            P.at("params").at("kick").at("decay") = V::number(1);
            if (adsr) { V h = V::object(); h.at("kick") = V::number(1); P.at("chopHold") = h; V e = V::object(), k = V::object(); k.at("a") = V::number(att); k.at("d") = V::number(0); k.at("s") = V::number(1); k.at("r") = V::number(.05); e.at("kick") = k; P.at("chopEnv") = e; }
            auto H = std::make_unique<blonda::Host>(); std::string er; H->load(blonda::json::dump(P), &er);
            std::vector<float> q(48000), w(48000); for (int i = 0; i < 48000; ++i) q[i] = w[i] = (float)(.5 * std::sin(2 * M_PI * 1000 * i / sr));   // 1 s of tone
            H->addSample("long", q.data(), w.data(), 48000); H->assignDrum(0, "long"); H->bindDrum(0, 1.f); H->setPlaying(true);
            std::vector<float> y; for (int b = 0; b < 48000 / 128; ++b) { H->render(L, R, 128); y.insert(y.end(), L, L + 128); } return y; };
        auto rms = [](const std::vector<float>& y, size_t a, size_t b) { double e = 0; for (size_t i = a; i < b && i < y.size(); ++i) e += y[i] * y[i]; return std::sqrt(e / std::max<size_t>(1, b - a)); };
        const auto off = mk(false, 0), on = mk(true, 0), slow = mk(true, .1);
        size_t s0 = 0; while (s0 < on.size() && std::fabs(on[s0]) < 1e-3) ++s0;   // the hit's start (the run-up before the first step)
        const size_t step = 6000, rel = 2400;   // one step at 120 = 125 ms; release 50 ms
        const double oMid = rms(off, s0 + 1000, s0 + 5000), nMid = rms(on, s0 + 1000, s0 + 5000), oAft = rms(off, s0 + step + rel + 600, s0 + step + rel + 6000), nAft = rms(on, s0 + step + rel + 600, s0 + step + rel + 6000);
        const double sAtk = rms(slow, s0, s0 + 600), nAtk = rms(on, s0, s0 + 600);
        std::printf("     adsr: held part %.3f vs one shot %.3f · after release %.4f vs one shot %.3f · first 12 ms with 100 ms attack %.3f vs none %.3f\n", nMid, oMid, nAft, oAft, sAtk, nAtk);
        expect(std::fabs(nMid - oMid) < oMid * .05, "adsr holds the part like one shot while the step is held");
        expect(nAft < 1e-3 && oAft > .05, "adsr lets a step go after one step (one shot plays on)");
        expect(sAtk < nAtk * .3, "the attack fades the part in");
    }
    std::puts(fails ? "SAMPTEST FAIL" : "SAMPTEST OK"); return fails ? 1 : 0;
}
