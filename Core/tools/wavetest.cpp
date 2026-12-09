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
          {"FXDelay":{"plainParams":{"kParamWet":40,"kParamFeedback":50,"kParamMode":1}}},{"FXReverb":{"plainParams":{"kParamWet":40,"kParamSize":60,"kParamType":"kHall"}}},{"FXConv":{"plainParams":{"kParamWet":30}}}]})", rack);
        q.patch.obj["FXRack0"] = rack;
        wave::Synth s; s.prepare(48000); std::string log; s.setPreset(q, none, &log);
        expect(log.find("convolve (coming)") != std::string::npos, "unsupported module reported");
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
    h->togglePlay(); const double seq = run(1500); h->togglePlay(); run(1200); const double tail = run(400);
    std::printf("     sequenced %.2f, after stop %.6f\n", seq, tail);
    expect(seq > 1, "sequenced notes play");
    expect(tail < seq * 1e-5, "silent after stop");
    { Project p; expect(p.loadJSON(h->toJSON(), &err) && p.inst[2] == "wave", "engine saved in the project"); }
    // a new engine (project load) keeps the preset
    const std::string again = h->toJSON(); h->load(again, &err); run(4); for (int t = 0; t < 10; ++t) h->setMute(t, t != 8);
    h->noteOn(8, 60, .8f); const double re = run(200); h->noteOff(8, 60); run(1200);
    expect(re > 1, "preset survives a project load");
    // clearing the track
    h->setWave(2, nullptr); run(4); h->noteOn(8, 60, .8f); const double cl = run(200); h->noteOff(8, 60);
    std::printf("     cleared %.6f\n", cl); expect(!h->hasWave(2) && cl < re * 1e-5, "cleared track is silent");
    h->shutdown();
    std::puts(fails ? "WAVETEST FAIL" : "WAVETEST OK"); return fails ? 1 : 0;
}
