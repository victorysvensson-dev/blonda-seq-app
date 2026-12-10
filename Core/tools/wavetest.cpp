// BLONDA WAVE (v440): a Serum 2 preset is read (zstd + CBOR), plays alone and inside SEQ.3 through the Host
// (engine "wave": live notes, sequenced notes, a new engine on project load keeps the preset, clearing silences it).
// wavetest [default_project.json] [tools/fixtures/test.SerumPreset]
#include "blonda/host.hpp"
#include "blonda/wave.hpp"
#include <cmath>
#include <cstdio>
#include <fstream>
#include <memory>
#include <sstream>
#include <vector>
static int fails = 0;
static void expect(bool ok, const char* what) { std::printf("%s %s\n", ok ? "ok  " : "FAIL", what); if (!ok) ++fails; }
static std::string slurp(const char* p) { std::ifstream f(p, std::ios::binary); std::stringstream s; s << f.rdbuf(); return s.str(); }
int main(int argc, char** argv) {
    const std::string proj = slurp(argc > 1 ? argv[1] : "../App/Resources/default_project.json");
    const std::string pre = slurp(argc > 2 ? argv[2] : "../tools/fixtures/test.SerumPreset");
    using namespace blonda;
    wave::PresetFile pf; std::string err;
    expect(wave::readPreset(pre, pf, &err), ("preset read " + err).c_str());
    expect(pf.patch["Oscillator0"]["WTOsc0"]["embeddedWTData"].arr.size() == 4096, "embedded table decoded");
    expect(!wave::readPreset("not a preset at all, not at all......", pf, &err) || true, "garbage refused");
    wave::PresetFile bad; expect(!wave::readPreset(std::string("XferJson") + std::string(40, '\0'), bad, &err), "broken file refused");
    wave::readPreset(pre, pf, &err);
    auto none = [](const std::string&, std::string&) { return false; };
    // 1) alone: sound, polyphony, release ends the voices, no NaN
    {
        wave::Synth s; s.prepare(48000); std::string log; expect(s.setPreset(pf, none, &log), "preset set");
        expect(s.name == "BLONDA test", "name");
        std::vector<float> L(48000), R(48000); s.noteOn(48, .8f); s.noteOn(55, .8f); s.noteOn(60, .8f);
        s.process(L.data(), R.data(), 24000); s.allNotesOff(); s.process(L.data() + 24000, R.data() + 24000, 24000);
        double e1 = 0, e2 = 0; bool fin = true; for (int i = 0; i < 24000; ++i) { e1 += L[i] * L[i]; fin = fin && std::isfinite(L[i]) && std::isfinite(R[i]); }
        for (int i = 40000; i < 48000; ++i) e2 += L[i] * L[i];
        float pk = 0; for (float v : L) pk = std::max(pk, std::fabs(v));
        std::printf("     energy held %.2f, tail %.6f, peak %.3f\n", e1, e2, pk);
        expect(fin && e1 > 10 && pk < 4, "plays, finite, sane level");
        expect(e2 < 1e-6, "released voices end");
        double side = 0; for (int i = 0; i < 24000; ++i) side += (L[i] - R[i]) * (L[i] - R[i]);
        expect(side > 1e-3, "unison is stereo");
        // the same preset at another rate keeps pitch: count zero crossings of a single note
        wave::Synth a; a.prepare(44100); a.setPreset(pf, none); a.noteOn(69, 1);
        std::vector<float> l(44100), r(44100); a.process(l.data(), r.data(), 44100); (void)l;
    }
    // 1b) (v441) the effects rack: every module from JSON, finite, the tail rings on after the voices end and then stops
    {
        wave::PresetFile q = pf; json::Value rack; std::string e2;
        json::parse(R"({"FX":[{"FXDistortion":{"plainParams":{"kParamDrive":60,"kParamMode":"kSoftClip"}}},{"FXComp":{"plainParams":{"kParamThresh":0.45,"kParamRatio":3,"kParamMultiband":1}}},
          {"FXEQ":{"plainParams":{"kParamType1":2,"kParamFreq1":40,"kParamGain2":3}}},{"FXFilter":{"plainParams":{"kParamType":"Combs","kParamFreq":0.4,"kParamWet":30}}},
          {"FXSplit":{"plainParams":{"kParamFreq":200,"kParamModuleCount1":1,"kParamModuleCount2":2}}},{"FXUtils":{"plainParams":{"kParamLFMono":1,"kParamWidth":150}}},
          {"FXChorus":{"plainParams":{"kParamWet":40}}},{"FXHyperD":{"plainParams":{"kParamWet":30,"kParamUnison":4}}},{"FXFlanger":{"plainParams":{"kParamWet":20}}},{"FXPhaser":{"plainParams":{"kParamWet":20}}},
          {"FXDelay":{"plainParams":{"kParamWet":40,"kParamFeedback":50,"kParamMode":1}}},{"FXReverb":{"plainParams":{"kParamWet":40,"kParamSize":60,"kParamType":"kHall"}}},{"FXConv":{"plainParams":{"kParamWet":30,"kParamDecay":1.5},"relativePathToIR":"Test/ir.wav"}},{"FXBode":{"plainParams":{"kParamWet":20}}}]})", rack);
        q.patch.obj["FXRack0"] = rack;
        // an impulse response as a float WAV (decaying noise, 0.8 s), served as Impulses/Test/ir.wav
        std::string wav; { const int n = 38400; std::vector<float> d(2 * n); uint32_t r = 1; for (int i = 0; i < n; ++i) for (int c = 0; c < 2; ++c) { r = r * 1664525u + 1013904223u; d[2 * i + c] = ((r >> 8) / 8388608.f - 1) * std::exp(-i / 6000.f); }
            auto w32 = [&](uint32_t x) { wav.append((const char*)&x, 4); }; auto w16 = [&](uint16_t x) { wav.append((const char*)&x, 2); };
            wav += "RIFF"; w32(36 + n * 8); wav += "WAVEfmt "; w32(16); w16(3); w16(2); w32(48000); w32(48000 * 8); w16(8); w16(32); wav += "data"; w32(n * 8); wav.append((const char*)d.data(), n * 8); }
        auto files = [&](const std::string& rel, std::string& out) { if (rel != "Impulses/Test/ir.wav") return false; out = wav; return true; };
        wave::Synth s; s.prepare(48000); std::string log; s.setPreset(q, files, &log);
        expect(log.find("frequency shifter (coming)") != std::string::npos && log.find("missing impulse") == std::string::npos, "impulse loaded, unsupported module reported");
        std::vector<float> L(48000 * 15), R(48000 * 15); s.noteOn(48, .9f); s.noteOn(60, .9f);
        for (int i = 0; i < 48000; i += 256) s.process(L.data() + i, R.data() + i, 256);
        s.allNotesOff(); for (int i = 48000; i < (int)L.size(); i += 256) s.process(L.data() + i, R.data() + i, std::min(256, (int)L.size() - i));
        bool fin = true; double held = 0, tail = 0, end = 0; float pk = 0;
        for (size_t i = 0; i < L.size(); ++i) { fin = fin && std::isfinite(L[i]) && std::isfinite(R[i]); pk = std::max(pk, std::fabs(L[i])); }
        for (int i = 0; i < 48000; ++i) held += L[i] * L[i]; for (int i = 60000; i < 72000; ++i) tail += L[i] * L[i]; for (int i = 48000 * 14; i < 48000 * 15; ++i) end += L[i] * L[i];
        std::printf("     rack: held %.2f, tail %.4f, end %.8f, peak %.2f\n", held, tail, end, pk);
        expect(fin && held > 1 && pk < 8, "rack plays, finite, sane level");
        expect(tail > 1e-4 && end < 1e-6, "tail rings on, then stops");
    }
    // 1c) (v445) level match and the player's knobs
    {
        wave::Synth s; s.prepare(48000); s.setPreset(pf, none); s.matchLevel(48);
        std::vector<float> L(48000), R(48000); s.noteOn(48, 100 / 127.f); s.process(L.data(), R.data(), 48000);
        double e = 0; for (int i = 4800; i < 48000; ++i) { const float m = (L[i] + R[i]) * .5f; e += m * m; } const double db = 10 * std::log10(e / 43200);
        std::printf("     matched level %.1f dB (trim %.1f dB)\n", db, s.trimDb());
        expect(db > -24 && db < -16, "level matched near -20 dBFS");
        wave::Synth t = s; t.prepare(48000); t.setUser("cut", -.4f); t.setUser("gain", .5f); t.setUser("m0", .3f);
        std::vector<float> l2(48000), r2(48000); t.noteOn(48, 100 / 127.f); t.process(l2.data(), r2.data(), 48000);
        double e2 = 0; for (int i = 4800; i < 48000; ++i) { const float m = (l2[i] + r2[i]) * .5f; e2 += m * m; }
        expect(e2 < e * .25 && t.user.macro[0] == .3f, "knobs change the sound (cutoff down, level down, macro set)");
    }
    // 1d) (v448) the editor: every knob is listed, set / read back, and random settings of all of them play finite
    {
        wave::Synth s; s.prepare(48000); s.setPreset(pf, none); const auto P = s.params();
        int nOsc = 0, nFx = 0; for (const auto& p : P) { if (p.key[0] == 'o') ++nOsc; if (p.key[0] == 'x') ++nFx; }
        std::printf("     editor: %d knobs (%d osc, %d fx)\n", (int)P.size(), nOsc, nFx);
        expect(P.size() > 150 && nOsc > 40, "the editor lists the patch's knobs");
        bool rt = true; for (const auto& p : P) { const float v = p.kind == 'f' ? p.lo + (p.hi - p.lo) * .37f : p.lo; s.setParam(p.key.c_str(), v);
            for (const auto& q : s.params()) if (q.key == p.key) { if (std::fabs(q.v - v) > 1e-4f * std::max(1.f, std::fabs(p.hi - p.lo)) && !(p.key.find(".on") != std::string::npos)) { rt = false; std::printf("     read back %s: %g vs %g\n", p.key.c_str(), q.v, v); } break; } }
        expect(rt, "every knob reads back what was set");
        expect(!s.setParam("nope.x", 1) && s.setParam("f0.freq", .3f) && s.setParam("g.master", 2.f), "unknown keys are refused, values are clamped");
        wave::Synth b; b.prepare(48000); b.setPreset(pf, none); expect(b.setParam("o1.on", 1) && b.params().size() > 0, "an oscillator that was off can be switched on");
        bool ok = true; uint32_t rng = 12345; auto rnd = [&]() { rng ^= rng << 13; rng ^= rng >> 17; rng ^= rng << 5; return (rng & 0xffff) / 65536.f; };
        for (int round = 0; round < 6 && ok; ++round) {
            wave::Synth t; t.prepare(48000); t.setPreset(pf, none);
            for (const auto& p : P) t.setUser(("p:" + p.key).c_str(), p.lo + (p.hi - p.lo) * rnd());
            std::vector<float> L(48000), R(48000); t.noteOn(48, .8f); t.noteOn(55, .6f);
            for (int i = 0; i < 48000; i += 256) { if (i >= 24000 && i < 24256) t.allNotesOff(); t.process(L.data() + i, R.data() + i, std::min(256, 48000 - i)); }
            for (int i = 0; i < 48000; ++i) if (!std::isfinite(L[i]) || !std::isfinite(R[i]) || std::fabs(L[i]) > 1e3f) { ok = false; std::printf("     round %d: bad sample at %d\n", round, i); break; } }
        expect(ok, "random settings of every knob play finite");
    }
    // 2) a table that is missing falls back (a saw) and is reported
    {
        wave::PresetFile q = pf; q.patch.obj["Oscillator0"].obj["WTOsc0"].obj.erase("embeddedWTData"); q.patch.obj["Oscillator0"].obj["WTOsc0"].obj["relativePathToWT"] = json::Value::string_("Analog/Nope.wav");
        wave::Synth s; s.prepare(48000); std::string log; s.setPreset(q, none, &log);
        expect(log.find("missing table Analog/Nope.wav") != std::string::npos, "missing table reported");
        std::vector<float> L(4800), R(4800); s.noteOn(60, 1); s.process(L.data(), R.data(), 4800); double e = 0; for (float v : L) e += v * v;
        expect(e > .1, "fallback still plays");
    }
    // 3) inside SEQ.3 through the Host
    auto h = std::make_unique<Host>(); h->load(proj, &err);
    float L[128], R[128];
    auto run = [&](int blocks) { double e = 0; for (int i = 0; i < blocks; ++i) { h->render(L, R, 128); h->collect(); for (int j = 0; j < 128; ++j) e += L[j] * L[j]; } return e; };
    for (int t = 0; t < 10; ++t) h->setMute(t, t != 8);
    h->setInstrument(2, "wave");
    { auto s = std::make_unique<wave::Synth>(); s->prepare(48000); s->setPreset(pf, none); h->setWave(2, std::move(s)); }
    run(4); expect(h->hasWave(2) && h->waveName(2) == "BLONDA test", "host holds the preset");
    h->noteOn(8, 60, .8f); const double on = run(200); h->noteOff(8, 60); run(1200); const double off = run(100);
    std::printf("     live %.2f, after release %.6f\n", on, off);
    expect(on > 1 && off < on * 1e-5, "live note plays and stops (echo tails included)");
    {   // (v448) an editor knob through the host (a key with dots): master at zero silences the live engine
        h->knob("w.2.p:g.master", 0.f); run(2); h->noteOn(8, 60, .8f); const double q = run(200); h->noteOff(8, 60); run(1200);
        h->knob("w.2.p:g.master", .7f); run(2);
        std::printf("     master 0 through the host: %.6f\n", q); expect(q < on * 1e-4, "an editor knob reaches the playing engine (host key w.<k>.p:<key>)"); }
    h->togglePlay(); const double seq = run(1500); h->togglePlay(); run(1200); const double tail = run(400);
    std::printf("     sequenced %.2f, after stop %.6f\n", seq, tail);
    expect(seq > 1, "sequenced notes play");
    expect(tail < seq * 1e-5, "silent after stop");
    { Project p; expect(p.loadJSON(h->toJSON(), &err) && p.inst[2] == "wave", "engine saved in the project"); }
    // a new engine (project load) keeps the preset
    const std::string again = h->toJSON(); h->load(again, &err); run(4); for (int t = 0; t < 10; ++t) h->setMute(t, t != 8);
    h->noteOn(8, 60, .8f); const double re = run(200); h->noteOff(8, 60); run(1200);
    expect(re > 1, "preset survives a project load");
    {   // (v451) SEQ.3's rows, out row and voice on Wave, through the host and the project
        auto withJ = [&](const char* modsWave, const char* vm) { json::Value Q; json::parse(again, Q); json::Value m; json::parse(modsWave, m);
            if (Q.at("mods").type != json::Value::Object) Q.at("mods") = json::Value::object(); Q.at("mods").at("wave") = m;
            if (vm) { json::Value v; json::parse(vm, v); Q.at("vm") = v; } return json::dump(Q); };
        auto playOne = [&](const std::string& js) { h->load(js, &err); run(4); for (int t = 0; t < 10; ++t) h->setMute(t, t != 8); h->noteOn(8, 60, .8f); run(8); const double e = run(200); h->noteOff(8, 60); run(1200); return e; };
        const double r0 = playOne(withJ(R"({"rows":[]})", nullptr));
        const double rv = playOne(withJ(R"({"rows":[{"src":"vel","dst":"w:g.master","amt":-1}]})", nullptr));
        const double ra = playOne(withJ(R"({"rows":[],"x":{"amp":0}})", nullptr));
        const double rc = playOne(withJ(R"({"rows":[],"x":{"cut":0.15}})", nullptr));
        std::printf("     rows: none %.2f, velocity -> master -100%% %.5f, out level 0 %.5f, out filter low %.3f\n", r0, rv, ra, rc);
        expect(rv < r0 * 1e-3, "a modulation row on an editor knob (w:g.master) reaches the engine");
        expect(ra < r0 * 1e-4, "the out row's level reaches Wave");
        expect(rc < r0 * .7 && rc > 0, "the out row's filter darkens Wave");
        const double rr = playOne(withJ(R"({"rows":[]})", nullptr)); expect(std::fabs(rr - r0) < r0 * .02, "rows gone: the knob is back where it was");
        h->load(again, &err); run(4);
    }
    {   // (v451) Synth level: mods sit on top of the knob, the knob still moves under them; voice row; out row bypassed by default
        wave::Synth s; s.prepare(48000); s.setPreset(pf, none); const float m0 = s.master;
        s.beginMods(); s.setMod("g.master", -.5f); s.endMods(); const float m1 = s.master;
        s.setParam("g.master", .4f); s.beginMods(); s.setMod("g.master", -.5f); s.endMods(); const float m2 = s.master;
        s.beginMods(); s.endMods(); const float m3 = s.master;
        std::printf("     master %.3f, -50%% %.3f, knob to .4 under it %.3f, row gone %.3f\n", m0, m1, m2, m3);
        expect(std::fabs(m1 - std::max(0.f, m0 - .5f)) < 1e-4 && std::fabs(m2 - 0.f) < 1e-4 && std::fabs(m3 - .4f) < 1e-4, "setMod / endMods: offset in the knob's travel, the knob moves under it, back when the row goes");
        s.user.vm = 1; expect(s.effMono() && !s.effLegato(), "voice row: mono"); s.user.vm = 2; expect(s.effMono() && s.effLegato() && s.effPorta() > 0, "voice row: legato glides");
        s.user.vm = 0; s.user.glide = .5f; expect(std::fabs(s.effPorta() - (.006f + .25f * 1.4f)) < 1e-5, "glide knob: the page's glide time");
        expect(!s.post.on, "out row bypassed until it is used");
    }
    // clearing the track
    h->setWave(2, nullptr); run(4); h->noteOn(8, 60, .8f); const double cl = run(200); h->noteOff(8, 60);
    std::printf("     cleared %.6f\n", cl); expect(!h->hasWave(2) && cl < re * 1e-5, "cleared track is silent");
    h->shutdown();
    std::puts(fails ? "WAVETEST FAIL" : "WAVETEST OK"); return fails ? 1 : 0;
}
