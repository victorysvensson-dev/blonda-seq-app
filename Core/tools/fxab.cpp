// one rack effect over /tmp/fxin.bin (two seconds, float L then R) -> /tmp/fxcpp_<type>.bin; for an A/B against the worklet
#include "blonda/fxjson.hpp"
#include <fstream>
#include <sstream>
#include <cstdio>
#include <cstdlib>
#include <cmath>
#include <vector>
#include <string>
int main(int argc, char** argv) {
    const std::string t = argv[1]; const int N = 96000; std::vector<float> L(N), R(N);
    FILE* f = std::fopen("/tmp/fxin.bin", "rb"); std::fread(L.data(), 4, N, f); std::fread(R.data(), 4, N, f); std::fclose(f);
    blonda::FxEntry e; e.type = blonda::fxTypeOf(t); e.on = true;
    // (v534) "fxab json <file>": the whole effect (a split with its lanes) as the page saves it
    if (t == "json") { std::ifstream in(argv[2]); std::stringstream ss; ss << in.rdbuf(); blonda::json::Value v; blonda::json::parse(ss.str(), v); blonda::fxEntryOf(v, e); argc = 0; }
    for (int i = 2; i + 1 < argc; i += 2) { int k = blonda::fxKeyOf(argv[i]); if (k >= 0) { e.p[k] = std::stof(argv[i + 1]); e.has[k] = true; } }
    double holdAt = -1; if (const char* h = std::getenv("HOLDAT")) holdAt = std::atof(h);   // (v537) the time effects: 'hold' goes up at this time (the page: a message at the same quantum)
    blonda::Fx fx(e.type, 48000, e, 120);
    for (int o = 0; o < N; o += 128) { if (holdAt > 0 && o == (int)std::lround(holdAt * 48000 / 128) * 128) { const int k = blonda::fxKeyOf("hold"); e.p[k] = 1; e.has[k] = true; fx.set(e, 120); } fx.process(L.data() + o, R.data() + o, 128); }
    f = std::fopen(("/tmp/fxcpp_" + (t == "json" ? std::string(blonda::fxTypeOf("split") == e.type ? "split" : "json") : t) + ".bin").c_str(), "wb"); std::fwrite(L.data(), 4, N, f); std::fwrite(R.data(), 4, N, f); std::fclose(f);
}
