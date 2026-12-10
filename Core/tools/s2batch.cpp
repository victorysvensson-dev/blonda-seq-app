// s2batch: renders every .SerumPreset under a folder with BLONDA WAVE and prints level, peak and what was missing (test tool).
// s2batch <serum folder> <list file with relative preset paths> [note]
#include "blonda/wave.hpp"
#include <cmath>
#include <cstdio>
#include <fstream>
#include <sstream>
#include <vector>
static bool readFile(const std::string& p, std::string& o) { std::ifstream f(p, std::ios::binary); if (!f) return false; std::stringstream s; s << f.rdbuf(); o = s.str(); return true; }
int main(int c, char** v) {
    const std::string root = v[1]; std::ifstream list(v[2]); const int note = c > 3 ? std::atoi(v[3]) : 48; std::string rel;
    while (std::getline(list, rel)) {
        std::string b, err, log; if (!readFile(root + "/" + rel, b)) { std::printf("ERR\t%s\tunreadable\n", rel.c_str()); continue; }
        blonda::wave::PresetFile pf; if (!blonda::wave::readPreset(b, pf, &err)) { std::printf("ERR\t%s\t%s\n", rel.c_str(), err.c_str()); continue; }
        auto s = std::make_unique<blonda::wave::Synth>(); s->prepare(48000);
        s->setPreset(pf, [&](const std::string& r, std::string& o) { return readFile(root + "/" + r, o); }, &log); if (c > 4) s->matchLevel(note);
        const int N = 48000 * 2; std::vector<float> L(N), R(N); s->noteOn(note, 100 / 127.f);
        double e = 0, eh = 0; float pk = 0;
        for (int i = 0; i < N; i += 256) { if (i == 48000 + 256 * 0) {} if (i >= 48000 * 3 / 2 && i < 48000 * 3 / 2 + 256) s->noteOff(note); s->process(&L[i], &R[i], 256); }
        for (int i = 0; i < N; ++i) { const float m = (L[i] + R[i]) * .5f; if (i < 72000) e += m * m; pk = std::max(pk, std::max(std::fabs(L[i]), std::fabs(R[i]))); if (i >= 12000 && i < 72000) eh += m * m; }
        const double rms = 10 * std::log10(eh / 60000 + 1e-12);
        for (auto& ch : log) if (ch == '\n') ch = '|';
        std::printf("OK\t%s\t%.1f\t%.1f\t%s\n", rel.c_str(), rms, 20 * std::log10(pk + 1e-9), log.c_str());
        std::fflush(stdout);
    }
}
