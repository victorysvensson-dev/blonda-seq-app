// (v538) drum maps (web 256zzj, motion.hpp mapHit): the page's numbers for a known map in all five modes, and a map changes a drum's hits
#include "blonda/host.hpp"
#include "blonda/json.hpp"
#include "blonda/motion.hpp"
#include <cmath>
#include <cstdio>
#include <fstream>
#include <memory>
#include <sstream>
#include <vector>
static int fails = 0;
static void expect(bool ok, const char* what) { std::printf("%s %s\n", ok ? "ok  " : "FAIL", what); if (!ok) ++fails; }
// node / Chrome: __dmap.hit('snare', n) for S.dmap.snare = {p: [[-.5,.2],[.3,-.4],[.8,.6],[0,0]], m: mode, o: .4, s: .5, d: .3, t: 5}
static const float PAGE[5][6][3] = {
{{-1.86324,0.08448,-0.16769},{1.09745,-0.04007,0.09877},{2.30655,0.24866,0.20759},{-0.93221,-0.05801,-0.0839},{-1.92011,0.05342,-0.17281},{1.72527,-0.04656,0.15527}},
{{0.63676,0.01448,0.05731},{3.59745,0.30993,0.32377},{-0.19345,-0.10134,-0.01741},{-3.43221,0.01199,-0.3089},{0.57989,-0.01658,0.05219},{4.22527,0.30344,0.38027}},
{{-1.86324,0.08448,-0.16769},{1.09745,-0.04007,0.09877},{2.30655,0.24866,0.20759},{-0.93221,-0.05801,-0.0839},{4.57989,0.19342,0.41219},{1.72527,-0.04656,0.15527}},
{{-1.86324,0.08448,-0.16769},{-0.40255,0.09993,-0.03623},{2.30655,0.24866,0.20759},{-3.43221,0.01199,-0.3089},{4.57989,0.19342,0.41219},{0.22527,0.09344,0.02027}},
{{-1.86324,0.08448,-0.16769},{-0.40255,0.09993,-0.03623},{-4.19345,0.10866,-0.37741},{0.56779,-0.19801,0.0511},{-1.92011,0.05342,-0.17281},{1.72527,-0.04656,0.15527}}
};
int main(int argc, char** argv) {
    blonda::DrumMap m; const float X[4] = {-.5f, .3f, .8f, 0}, Y[4] = {.2f, -.4f, .6f, 0}; m.n = 4; for (int i = 0; i < 4; ++i) { m.x[i] = X[i]; m.y[i] = Y[i]; } m.o = .4f; m.s = .5f; m.d = .3f; m.t = 5; m.kid = blonda::moFnv("snare");
    double worst = 0; for (int md = 0; md < 5; ++md) { m.mode = md; int walk = 0; for (int n = 0; n < 6; ++n) { const auto h = blonda::mapHit(m, n, walk); worst = std::max({worst, (double)std::fabs(h.st - PAGE[md][n][0]), (double)std::fabs(h.dc - PAGE[md][n][1]), (double)std::fabs(h.tn - PAGE[md][n][2])}); } }
    std::printf("     largest difference to the page's numbers: %.2e\n", worst); expect(worst < 2e-4, "the same points and offsets as the page, all five modes");
    std::ifstream fi(argc > 1 ? argv[1] : "../App/Resources/default_project.json"); std::stringstream ss; ss << fi.rdbuf(); blonda::json::Value base; if (!blonda::json::parse(ss.str(), base)) { std::puts("bad project"); return 2; }
    auto render = [&](bool map) { blonda::json::Value p = base; if (map) { blonda::json::Value d; blonda::json::parse(R"({"kick":{"p":[[-1,-1],[1,1]],"m":0,"o":0,"s":0.3,"d":0,"t":7}})", d); p.at("dmap") = d; }
        auto h = std::make_unique<blonda::Host>(); h->sampleRate = 48000; std::string err; if (!h->load(blonda::json::dump(p), &err)) { ++fails; return std::vector<float>(); }
        h->setPlaying(true); float L[128], R[128]; std::vector<float> y; for (int b = 0; b < 48000 * 3 / 128; ++b) { h->render(L, R, 128); for (int i = 0; i < 128; ++i) y.push_back(L[i] + R[i]); } return y; };
    const auto a = render(false), b = render(true); double d = 0; bool fin = true; for (size_t i = 0; i < a.size() && i < b.size(); ++i) { d = std::max(d, (double)std::fabs(a[i] - b[i])); if (!std::isfinite(b[i])) fin = false; }
    std::printf("     the kick with a two-point map: largest difference %.3f\n", d); expect(fin && d > .01, "a map changes the drum's hits");
    std::printf(fails ? "MAPTEST FAILED\n" : "MAPTEST OK\n"); return fails ? 1 : 0;
}
