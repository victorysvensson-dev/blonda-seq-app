// (v534) the modular effects: a split with its lanes is read from the page's JSON, every new effect makes sound, nothing blows up
#include "blonda/fxjson.hpp"
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <string>
#include <vector>
using namespace blonda;
static double run(const std::string& js, int& bad) {
    json::Value v; json::parse(js, v); FxEntry e; if (!fxEntryOf(v, e)) { bad++; std::printf("parse failed: %s\n", js.c_str()); return 0; }
    Fx fx(e.type, 48000, e, 120); const int N = 48000; std::vector<float> L(128), R(128); double sq = 0; uint32_t s = 1;
    for (int o = 0; o < N; o += 128) { for (int i = 0; i < 128; ++i) { s ^= s << 13; s ^= s >> 17; s ^= s << 5; const double t = (o + i) / 48000.0, ph = std::fmod(t * 55, 1.0);
            L[i] = (float)((2 * ph - 1) * .3 + ((s / 4294967296.0) - .5) * .05); R[i] = L[i] * .9f; }
        fx.process(L.data(), R.data(), 128); for (int i = 0; i < 128; ++i) { if (!std::isfinite(L[i]) || !std::isfinite(R[i])) { bad++; return 0; } sq += L[i] * L[i]; } }
    fx.set(e, 120); return 10 * std::log10(sq / N + 1e-12);
}
int main() {
    int bad = 0; const char* T[] = {"unison", "harmony", "formant", "ott", "fold", "repeat", "tapestop", "stretch", "scratch"};
    for (const char* t : T) { const double db = run(std::string("{\"id\":\"a\",\"t\":\"") + t + "\",\"on\":1,\"p\":{}}", bad); std::printf("%-8s %.1f dB\n", t, db); if (db < -40) { bad++; std::printf("  too quiet\n"); } }
    const std::string sp = "{\"id\":\"s\",\"t\":\"split\",\"on\":1,\"p\":{\"mode\":0,\"f1\":140,\"f2\":2200},\"lanes\":[[],[{\"id\":\"a\",\"t\":\"fold\",\"on\":1,\"p\":{\"mode\":2}},{\"id\":\"b\",\"t\":\"unison\",\"on\":1,\"p\":{}},{\"id\":\"c\",\"t\":\"overdrive\",\"on\":1,\"p\":{}}],[{\"id\":\"d\",\"t\":\"formant\",\"on\":1,\"p\":{}}]]}";
    json::Value v; json::parse(sp, v); FxEntry e; fxEntryOf(v, e);
    if (e.lanes[0].size() != 0 || e.lanes[1].size() != 2 || e.lanes[2].size() != 1) { bad++; std::printf("lanes read wrong: %d %d %d (the stompbox must be left out)\n", (int)e.lanes[0].size(), (int)e.lanes[1].size(), (int)e.lanes[2].size()); }
    std::string a, b; fxSig(e, a); e.lanes[1].pop_back(); fxSig(e, b); if (a == b) { bad++; std::printf("the signature misses a lane change\n"); }
    for (int m = 0; m < 4; ++m) { std::string js = sp; js.replace(js.find("\"mode\":0"), 8, "\"mode\":" + std::to_string(m)); const double db = run(js, bad); std::printf("split %d  %.1f dB\n", m, db); if (db < -40) bad++; }
    std::printf(bad ? "MODTEST FAILED\n" : "MODTEST OK\n"); return bad ? 1 : 0;
}
