// (v358) The Starter's atmosphere bed (vinyl / rain / room) stops with the transport: play, stop, and a few seconds later the
// output is silent. Before, the bed's level events scheduled ahead (look-ahead) came after the stop's fade and the noise stayed
// on the synth bus for good.
#include "blonda/host.hpp"
#include <cmath>
#include <cstdio>
#include <fstream>
#include <sstream>
#include <vector>
using namespace blonda;
int main(int argc, char** argv) {
    std::ifstream f(argc > 1 ? argv[1] : "../App/Resources/default_project.json"); std::stringstream ss; ss << f.rdbuf(); std::string js = ss.str();
    // the Starter playing with its bed at .31 (as a project where new chords was pressed), its engine built by the page
    const size_t at = js.find('{'); js.insert(at + 1, "\"_stxE\":true,\"stx\":{\"on\":1,\"atmK\":\"vinyl\",\"k\":{\"atm\":0.31,\"vol\":0.72}},");
    Host h; h.sampleRate = 48000; std::string err; if (!h.load(js, &err)) { std::printf("load: %s\n", err.c_str()); return 2; }
    std::vector<float> nz(48000 * 2); uint32_t x = 1; for (auto& v : nz) { x ^= x << 13; x ^= x >> 17; x ^= x << 5; v = (x / 4294967296.f * 2 - 1) * .5f; }
    h.addSample("atm:vinyl", nz.data(), nz.data(), (int)nz.size()); h.rebindSamples();
    std::vector<float> L(256), R(256);
    auto sec = [&](double s) { double q = 0; int n = 0; for (int i = 0; i < (int)(48000 * s) / 256; ++i) { h.render(L.data(), R.data(), 256); h.collect(); for (int k = 0; k < 256; ++k) { q += L[k] * L[k]; ++n; } } return 10 * std::log10(q / std::max(1, n) + 1e-24); };
    sec(.2); h.setPlaying(true); const double playing = sec(3); h.setPlaying(false); sec(4); const double after = sec(2); h.shutdown();
    const bool ok = playing > -60 && after < -120;
    std::printf("playing %.1f dB  4 s after stop %.1f dB\n%s\n", playing, after, ok ? "ATMTEST OK" : "ATMTEST FAIL"); return ok ? 0 : 1;
}
