// s2fuzz (v448): loads every .SerumPreset in a list, sets every editor knob to random values (three rounds) and checks that
// it still plays finite and bounded (test tool for the Wave editor).  s2fuzz <serum folder> <list file>
#include "blonda/wave.hpp"
#include <cmath>
#include <cstdio>
#include <fstream>
#include <sstream>
#include <vector>
static bool readFile(const std::string& p, std::string& o) { std::ifstream f(p, std::ios::binary); if (!f) return false; std::stringstream s; s << f.rdbuf(); o = s.str(); return true; }
int main(int, char** v) {
    const std::string root = v[1]; std::ifstream list(v[2]); std::string rel; uint32_t rng = 777; int bad = 0, n = 0;
    auto rnd = [&]() { rng ^= rng << 13; rng ^= rng >> 17; rng ^= rng << 5; return (rng & 0xffffff) / 16777216.f; };
    while (std::getline(list, rel)) {
        std::string b, err; if (!readFile(root + "/" + rel, b)) continue; blonda::wave::PresetFile pf; if (!blonda::wave::readPreset(b, pf, &err)) continue;
        blonda::wave::Synth base; base.prepare(48000); base.setPreset(pf, [&](const std::string& r, std::string& o) { return readFile(root + "/" + r, o); }); const auto P = base.params(); ++n;
        float worst = 0; bool fin = true;
        for (int round = 0; round < 3; ++round) {
            blonda::wave::Synth t(base); t.prepare(48000); const int N = 24000; std::vector<float> L(N), R(N); t.noteOn(48, .8f); t.noteOn(60, .7f);
            for (int i = 0; i < N; i += 256) { if (i == 256 * 8) for (const auto& p : P) if (rnd() < (round == 2 ? 1.f : .3f)) t.setUser(("p:" + p.key).c_str(), p.lo + (p.hi - p.lo) * rnd());
                if (i >= 16000 && i < 16256) t.allNotesOff(); t.process(&L[i], &R[i], std::min(256, N - i)); }
            for (int i = 0; i < N; ++i) { if (!std::isfinite(L[i]) || !std::isfinite(R[i])) fin = false; worst = std::max(worst, std::max(std::fabs(L[i]), std::fabs(R[i]))); } }
        if (!fin || worst > 4.01f) { ++bad; std::printf("BAD\t%s\tfinite %d peak %.1f\n", rel.c_str(), fin, worst); }
        std::fflush(stdout);
    }
    std::printf("DONE %d presets, %d bad\n", n, bad);
}
