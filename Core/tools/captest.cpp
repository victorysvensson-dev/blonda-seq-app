// (v539) capture (Host::captureWav, web 256zzk): the master's last seconds come back as a WAV file, newest last
#include "blonda/host.hpp"
#include <cmath>
#include <cstdio>
#include <fstream>
#include <memory>
#include <sstream>
int main(int argc, char** argv) {
    std::ifstream fi(argc > 1 ? argv[1] : "../App/Resources/default_project.json"); std::stringstream ss; ss << fi.rdbuf();
    auto h = std::make_unique<blonda::Host>(); h->sampleRate = 48000; std::string err; if (!h->load(ss.str(), &err)) { std::printf("load: %s\nCAPTEST FAILED\n", err.c_str()); return 1; }
    int fails = 0; const auto none = h->captureWav(5); if (!none.empty()) { std::puts("FAIL nothing played yet, yet a file"); ++fails; }
    h->setPlaying(true); float L[128], R[128], last = 0; for (int b = 0; b < 48000 * 3 / 128; ++b) { h->render(L, R, 128); last = L[127]; }
    const auto w = h->captureWav(2); const bool hdr = w.size() == 44 + 48000 * 2 * 4 && !std::memcmp(w.data(), "RIFF", 4) && !std::memcmp(w.data() + 8, "WAVE", 4);
    double e = 0; for (size_t i = 44; i + 1 < w.size(); i += 2) { const int16_t v = (int16_t)(w[i] | (w[i + 1] << 8)); e += (double)v * v; }
    const int16_t lastL = (int16_t)(w[w.size() - 4] | (w[w.size() - 3] << 8)), expect = (int16_t)std::lround(std::max(-1.f, std::min(1.f, last)) * 32767.f);
    const auto more = h->captureWav(60);
    std::printf("     2 s: %zu bytes, rms %.0f, last sample %d (engine %d); 60 s asked after 3 s played: %zu bytes\n", w.size(), std::sqrt(e / ((w.size() - 44) / 2)), lastL, expect, more.size());
    if (!hdr) { std::puts("FAIL a 2 s stereo 16-bit WAV"); ++fails; } if (e <= 0) { std::puts("FAIL it holds the music"); ++fails; } if (lastL != expect) { std::puts("FAIL newest last"); ++fails; }
    if (more.size() != 44 + (size_t)48000 * 3 / 128 * 128 * 4) { std::puts("FAIL only what was played"); ++fails; }
    std::printf(fails ? "CAPTEST FAILED\n" : "CAPTEST OK\n"); return fails ? 1 : 0;
}
