// (v526) Every synth channel has its own synth (web 256zze): two channels that play the same engine keep their own knobs, Bris
// and modulation. The page sends S.et[track][engine] / S.mt[track][engine]; a live knob "e.<engine>@<track>.<k>" moves that
// channel only, a key without a track (a recorded move from before) every channel that plays the engine. A project without et
// plays as before (the shared S.eng).
#include "blonda/seq3.hpp"
#include "blonda/json.hpp"
#include <cmath>
#include <cstdio>
#include <fstream>
#include <memory>
#include <sstream>
#include <vector>
using namespace blonda;
using V = json::Value;

// a note on one channel, alone: its loudness and its brightness (share of energy above 2 kHz, one-pole split)
struct Meas { double rms = 0, hi = 0; };
static Meas play(const Project& p, int track, Seq3* reuse = nullptr) {
    std::unique_ptr<Seq3> own; Seq3* s = reuse; if (!s) { own = std::make_unique<Seq3>(); s = own.get(); s->prepare(48000); s->load(p); }
    const int N = 128 * 282; std::vector<float> L(N), R(N);
    for (int i = 0; i < N; i += 128) { if (i == 128 * 8) s->liveNote(track, 45, .9f, true); if (i == 128 * 200) s->liveNote(track, 45, 0, false); s->render(&L[i], &R[i], 128); }
    double e = 0, eh = 0, lp = 0; const double a = 1 - std::exp(-2 * M_PI * 2000.0 / 48000);
    for (int i = 0; i < N; ++i) { const double x = L[i] + R[i]; lp += a * (x - lp); const double h = x - lp; e += x * x; eh += h * h; }
    Meas m; m.rms = std::sqrt(e / N); m.hi = e > 0 ? eh / e : 0; return m;
}

int main(int argc, char** argv) {
    std::ifstream f(argc > 1 ? argv[1] : "../App/Resources/default_project.json"); std::stringstream ss; ss << f.rdbuf();
    V S; if (!json::parse(ss.str(), S)) { std::puts("invalid JSON"); return 2; }
    bool ok = true; auto chk = [&](const char* what, bool good) { std::printf("%-62s %s\n", what, good ? "ok" : "FAIL"); ok = ok && good; };
    // bass (6) and keys (7) both play the Minimoog clone; dry
    S.at("inst").at("bass") = V::string_("mini"); S.at("inst").at("keys") = V::string_("mini");
    for (const char* id : {"bass", "keys"}) { S.at("params").at(id).at("echo") = V::number(0); S.at("params").at(id).at("space") = V::number(0); }
    S.at("master").at("echo") = V::number(0); S.at("master").at("space") = V::number(0);
    auto load = [](const V& j) { Project p; std::string err; if (!p.loadJSON(json::dump(j), &err)) std::printf("load: %s\n", err.c_str()); return p; };

    // 1) no et (an older project): both channels share the Moog, so they sound the same
    { Project p = load(S); const Meas a = play(p, 6), b = play(p, 7);
      std::printf("   shared:       bass rms %.4f hi %.4f | keys rms %.4f hi %.4f\n", a.rms, a.hi, b.rms, b.hi);
      chk("an older project: two channels on one engine sound alike (track tone aside)", a.rms > 1e-3 && std::fabs(a.hi - b.hi) < .15 * std::max(a.hi, b.hi) + 1e-4); }

    // 2) each channel its own Moog: bass dark, keys bright
    V E = S; E.at("et").at("bass").at("mini").at("cut") = V::number(.12); E.at("et").at("keys").at("mini").at("cut") = V::number(.95);
    E.at("et").at("bass").at("mini").at("emph") = V::number(0); E.at("et").at("keys").at("mini").at("emph") = V::number(0);
    Project p = load(E);
    chk("the two channels load their own cutoff", std::fabs(p.engT[0].mini.cut - .12f) < 1e-5f && std::fabs(p.engT[1].mini.cut - .95f) < 1e-5f);
    const Meas a = play(p, 6), b = play(p, 7);
    std::printf("   own:          bass rms %.4f hi %.4f | keys rms %.4f hi %.4f\n", a.rms, a.hi, b.rms, b.hi);
    chk("bass (cut .12) is darker than keys (cut .95)", a.rms > 1e-3 && b.rms > 1e-3 && b.hi > a.hi * 3);

    // 3) a live knob on keys only: "e.mini@keys.cut" → keys as dark as bass, bass unchanged
    { auto s = std::make_unique<Seq3>(); s->prepare(48000); s->load(p);
      if (s->motSet("e.mini@keys.cut", .12f)) s->applyParams();
      const Meas k2 = play(p, 7, s.get()); auto s2 = std::make_unique<Seq3>(); s2->prepare(48000); s2->load(p); if (s2->motSet("e.mini@keys.cut", .12f)) s2->applyParams();
      const Meas b2 = play(p, 6, s2.get());
      std::printf("   keys knob:    bass hi %.4f | keys hi %.4f\n", b2.hi, k2.hi);
      chk("a knob on keys moves keys", std::fabs(k2.hi - a.hi) < .15 * a.hi + 1e-4);
      chk("… and not bass", std::fabs(b2.hi - a.hi) < .05 * a.hi + 1e-4); }

    // 4) a recorded move from before (no track): every channel playing the engine
    { auto s = std::make_unique<Seq3>(); s->prepare(48000); s->load(p); if (s->motSet("e.mini.cut", .95f)) s->applyParams();
      const Meas b3 = play(p, 6, s.get());
      chk("an engine key without a track moves every channel on it", b3.hi > a.hi * 3); }

    // 5) modulation per channel: the efter chain's level off on bass only (o.mini@bass.amp = 0)
    { auto s = std::make_unique<Seq3>(); s->prepare(48000); s->load(p); if (s->motSet("o.mini@bass.amp", 0)) s->applyParams();
      const Meas b4 = play(p, 6, s.get()); auto s2 = std::make_unique<Seq3>(); s2->prepare(48000); s2->load(p); if (s2->motSet("o.mini@bass.amp", 0)) s2->applyParams();
      const Meas k4 = play(p, 7, s2.get());
      std::printf("   bass amp 0:   bass rms %.5f | keys rms %.5f\n", b4.rms, k4.rms);
      chk("the chain's level on bass silences bass", b4.rms < a.rms * .05);
      chk("… and keys plays on", k4.rms > b.rms * .8); }

    // 6) Bris on two channels: each its own (filter)
    { V B = S; B.at("inst").at("bass") = V::string_("bris"); B.at("inst").at("keys") = V::string_("bris");
      B.at("et").at("bass").at("bris").at("cut") = V::number(.1); B.at("et").at("keys").at("bris").at("cut") = V::number(.95);
      Project q = load(B); const Meas x = play(q, 6), y = play(q, 7);
      std::printf("   bris:         bass rms %.4f hi %.4f | keys rms %.4f hi %.4f\n", x.rms, x.hi, y.rms, y.hi);
      chk("Bris: each channel its own filter", x.rms > 1e-3 && y.hi > x.hi * 3); }

    // 7) saved: toJSON keeps each channel's own synth
    { Project q; std::string err; const bool l = q.loadJSON(p.toJSON(json::dump(E)), &err);
      chk("save keeps each channel's synth", l && std::fabs(q.engT[0].mini.cut - .12f) < 1e-5f && std::fabs(q.engT[1].mini.cut - .95f) < 1e-5f); }

    std::puts(ok ? "CHANTEST OK" : "CHANTEST FAIL"); return ok ? 0 : 1;
}
