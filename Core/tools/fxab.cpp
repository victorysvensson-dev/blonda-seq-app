// one rack effect over /tmp/fxin.bin (two seconds, float L then R) -> /tmp/fxcpp_<type>.bin; for an A/B against the worklet
#include "blonda/bfx.hpp"
#include <cstdio>
#include <vector>
#include <string>
int main(int argc, char** argv) {
    const std::string t = argv[1]; const int N = 96000; std::vector<float> L(N), R(N);
    FILE* f = std::fopen("/tmp/fxin.bin", "rb"); std::fread(L.data(), 4, N, f); std::fread(R.data(), 4, N, f); std::fclose(f);
    blonda::FxEntry e; e.type = blonda::fxTypeOf(t); e.on = true;
    for (int i = 2; i + 1 < argc; i += 2) { int k = blonda::fxKeyOf(argv[i]); if (k >= 0) { e.p[k] = std::stof(argv[i + 1]); e.has[k] = true; } }
    blonda::Fx fx(e.type, 48000, e, 120);
    for (int o = 0; o < N; o += 128) fx.process(L.data() + o, R.data() + o, 128);
    f = std::fopen(("/tmp/fxcpp_" + t + ".bin").c_str(), "wb"); std::fwrite(L.data(), 4, N, f); std::fwrite(R.data(), 4, N, f); std::fclose(f);
}
