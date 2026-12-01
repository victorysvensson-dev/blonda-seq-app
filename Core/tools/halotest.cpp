// HALO (granular, v356): a held note sounds and fades after release, a sequenced note stops after its length, the level stays
// sane over the knob ranges, frozen/backwards/octave grains work, the source comes from the sample bank by the project's id
// (a library sample too) and a missing source is silent, never noise. Optional: --parity <src.f32> <web.f32> compares with the
// page's worklet rendering (same source, seed and knobs).
#include "blonda/host.hpp"
#include "blonda/halo.hpp"
#include <cmath>
#include <cstdio>
#include <cstring>
#include <fstream>
#include <sstream>
#include <vector>
using namespace blonda;

static std::vector<float> saw(int n, float sr) { std::vector<float> v(n); double ph = 0; for (int i = 0; i < n; ++i) { ph += 261.6256 / sr; ph -= std::floor(ph); v[i] = (float)(.4 * (ph * 2 - 1) * std::min(1.0, std::min(i, n - 1 - i) / 960.0)); } return v; }
static double rmsDb(const std::vector<float>& L, const std::vector<float>& R, double a, double b, float sr) { double q = 0; int n = 0; for (int i = (int)(a * sr); i < (int)(b * sr) && i < (int)L.size(); ++i, ++n) q += (double)L[i] * L[i] + (double)R[i] * R[i]; return 10 * std::log10(q / std::max(1, n) / 2 + 1e-20); }

int main(int argc, char** argv) {
    const float sr = 48000; bool ok = true;
    if (argc > 3 && !std::strcmp(argv[1], "--parity")) {   // the page's numbers: HaloParams defaults, note 48, vel .9, 1.5 s, seed 1
        std::ifstream fs(argv[2], std::ios::binary), fw(argv[3], std::ios::binary); std::vector<float> src((std::istreambuf_iterator<char>(fs)), {}); (void)src;
        fs.clear(); fs.seekg(0, std::ios::end); const size_t nb = fs.tellg(); fs.seekg(0); std::vector<float> S(nb / 4); fs.read((char*)S.data(), nb);
        fw.seekg(0, std::ios::end); const size_t wb = fw.tellg(); fw.seekg(0); std::vector<float> W(wb / 4); fw.read((char*)W.data(), wb);
        const int half = (int)S.size() / 2; SampleData B; B.L.assign(S.begin(), S.begin() + half); B.R.assign(S.begin() + half, S.end()); B.frames = half;
        HaloTrack K; K.prepare(sr); K.setSeed(1); K.buf = &B; const int iv[1] = {0}; const int n = (int)W.size() / 2; std::vector<float> L(n), R(n);
        const bool live = argc > 4 && std::strcmp(argv[4], "note") != 0, moving = argc > 4 && !std::strcmp(argv[4], "live");   // the PLAY voice with sway, backwards, octave, FOLLOW (+3), root A, moving knobs
        if (live) { K.P.sway = .6f; K.P.swr = .5f; K.P.rev = .4f; K.P.oct = .5f; K.P.fol = true; K.P.trn = 3; K.P.root = 9; K.P.play = true; K.startDrone(0); }
        else K.trigger(.9f, 48, 1.5f, iv, 1, 0);
        for (int i = 0; i < n; i += 128) { if (moving && i == 128 * 200) { K.P.size = .7f; K.P.motion = .3f; } if (moving && i == 128 * 400) { K.P.hold = true; K.P.pos = .8f; }
            if (moving && i == 128 * 560) K.P.hold = false; K.process(&L[i], &R[i], std::min(128, n - i)); }
        double e = 0, s = 0, mx = 0; for (int i = 0; i < n; ++i) { const double dl = L[i] - W[i], dr = R[i] - W[n + i]; e += dl * dl + dr * dr; s += (double)W[i] * W[i] + (double)W[n + i] * W[n + i]; mx = std::max(mx, std::max(std::fabs(dl), std::fabs(dr))); }
        std::printf("parity: signal %.1f dB, difference %.1f dB below, max diff %.2e\n", 10 * std::log10(s / n / 2), 10 * std::log10(s / std::max(e, 1e-30)), mx);
        return 10 * std::log10(s / std::max(e, 1e-30)) > 60 ? 0 : 1;
    }
    std::ifstream f(argc > 1 ? argv[1] : "../App/Resources/default_project.json"); std::stringstream ss; ss << f.rdbuf();
    const std::vector<float> A = saw((int)(sr * 3), sr);
    auto run = [&](const std::string& tweak, const char* id, bool live, double& held, double& tail, double& pk, bool& fin) {
        Project p; std::string err; if (!p.loadJSON(ss.str(), &err)) { std::printf("load: %s\n", err.c_str()); std::exit(2); }
        p.inst[1] = "halo"; p.master.echo = 0; p.master.space = 0; p.params[7].echo = 0; p.params[7].space = 0;
        std::string kj = "\"halo\":{";   // S.eng.halo as the page writes it
        if (tweak == "frz") kj += "\"frz\":1,"; if (tweak == "rev") kj += "\"rev\":1,"; if (tweak == "oct") kj += "\"oct\":1,";
        if (tweak == "dense") kj += "\"dens\":1,\"size\":1,\"scat\":1,"; if (tweak == "sparse") kj += "\"dens\":0,\"size\":0,";
        kj += tweak == "smp" ? "\"src\":\"smp:lib1\"}," : "\"src\":\"vox\"},";
        std::string js = p.toJSON(ss.str()); const size_t at = js.find("\"eng\":{"); if (at == std::string::npos) { std::puts("no eng"); std::exit(2); } js.insert(at + 7, kj);
        Host h; h.sampleRate = sr; if (!h.load(js, &err)) { std::printf("load2: %s\n", err.c_str()); std::exit(2); }
        if (id) h.addSample(id, A.data(), A.data(), (int)A.size()); h.rebindSamples();
        std::vector<float> L((int)(sr * 4)), R((int)(sr * 4)); pk = 0; fin = true;
        for (int i = 0; i < (int)L.size(); i += 256) {
            if (i == 256 * 20) { if (live) h.midiNoteOn(7, 60, .85f); else h.noteOn(7, 60, .85f); }
            if (live && i == 256 * 113) h.midiNoteOff(7, 60);
            h.render(&L[i], &R[i], 256); h.collect();
        }
        for (size_t i = 0; i < L.size(); ++i) { if (!std::isfinite(L[i]) || !std::isfinite(R[i])) fin = false; pk = std::max(pk, (double)std::max(std::fabs(L[i]), std::fabs(R[i]))); }
        held = rmsDb(L, R, .3, .55, sr); tail = rmsDb(L, R, 3.4, 3.9, sr); h.shutdown();
    };
    struct T { const char* nm; const char* tw; const char* id; bool live; bool silent; } tests[] = {
        {"held note (vox)", "", "halo:vox", true, false}, {"frozen", "frz", "halo:vox", true, false}, {"backwards", "rev", "halo:vox", true, false},
        {"octave up", "oct", "halo:vox", true, false}, {"dense", "dense", "halo:vox", true, false}, {"sparse", "sparse", "halo:vox", true, false}, {"library sample", "smp", "lib1", true, false},
        {"missing source", "", nullptr, true, true}};
    for (const T& t : tests) { double held, tail, pk; bool fin; run(t.tw, t.id, t.live, held, tail, pk, fin);
        const bool sparse = !std::strcmp(t.tw, "sparse");   // 2 grains a second of 10 ms: some grains, quiet between them
        const bool good = fin && pk < 1.0 && (t.silent ? held < -120 && pk == 0 : sparse ? (pk > .002 && tail < -120) : (held > -45 && held < -6 && tail < held - 50));
        std::printf("%-16s held %6.1f dB  tail %7.1f dB  peak %.3f  %s\n", t.nm, held, tail, pk, good ? "ok" : "FAIL"); ok = ok && good; }
    {   // a sequenced note (length .3 s): it stops by itself – silent by .3 s + the release
        SampleData B; B.L = A; B.R = A; B.frames = (int)A.size(); HaloTrack K; K.prepare(sr); K.buf = &B; HaloParams kp; kp.rel = .2f; K.P = kp; const int iv[3] = {0, 4, 7};
        std::vector<float> L((int)(sr * 2)), R((int)(sr * 2)); K.trigger(.8f, 60, .3f, iv, 3, 64); for (size_t i = 0; i < L.size(); i += 128) K.process(&L[i], &R[i], 128);
        const double held = rmsDb(L, R, .1, .3, sr), tail = rmsDb(L, R, .7, 1.9, sr); const bool good = held > -45 && tail < -150 && !K.active();
        std::printf("%-16s held %6.1f dB  tail %7.1f dB  %s\n", "sequenced chord", held, tail, good ? "ok" : "FAIL"); ok = ok && good; }
    {   // PLAY: the sound plays with no key, FOLLOW moves it with the chord, the finger holds it; PLAY off: silent after the release
        Project p; std::string err; p.loadJSON(ss.str(), &err); p.inst[1] = "halo"; p.master.echo = 0; p.master.space = 0; p.params[7].echo = 0; p.params[7].space = 0;
        std::string js = p.toJSON(ss.str()); js.insert(js.find("\"eng\":{") + 7, "\"halo\":{\"src\":\"vox\",\"play\":1,\"rel\":0.2},");
        Host h; h.sampleRate = sr; h.load(js, &err); h.addSample("halo:vox", A.data(), A.data(), (int)A.size()); h.rebindSamples();
        std::vector<float> L((int)(sr * 4)), R((int)(sr * 4)); for (int i = 0; i < (int)L.size(); i += 256) {
            if (i == 256 * 190) { h.knob("e.halo.fol", 1); h.knob("e.halo.trn", 5); } if (i == 256 * 280) { h.knob("e.halo.hold", 1); h.knob("e.halo.pos", .9f); }
            if (i == 256 * 375) h.knob("e.halo.play", 0); h.render(&L[i], &R[i], 256); h.collect(); }
        const double on = rmsDb(L, R, .4, .95, sr), fol = rmsDb(L, R, 1.1, 1.45, sr), held = rmsDb(L, R, 1.6, 1.95, sr), off = rmsDb(L, R, 3.2, 3.9, sr); h.shutdown();
        const bool good = on > -45 && fol > -45 && held > -45 && off < -150;
        std::printf("%-16s on %6.1f  follow %6.1f  finger %6.1f  off %7.1f dB  %s\n", "PLAY", on, fol, held, off, good ? "ok" : "FAIL"); ok = ok && good; }
    std::puts(ok ? "HALOTEST OK" : "HALOTEST FAIL"); return ok ? 0 : 1;
}
