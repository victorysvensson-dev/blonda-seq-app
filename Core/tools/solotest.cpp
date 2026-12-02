// (v361) Solo closes the loops: the loops bus is on with nothing solo, off while a channel, a module (Starter 40–44, Stämmor 50,
// Orbit 51) is solo and the loops are not, and on again when the loops bus itself is solo (web busOn).
#include "blonda/seq3.hpp"
#include <cstdio>
#include <fstream>
#include <memory>
#include <sstream>
using namespace blonda;
int main(int argc, char** argv) {
    std::ifstream f(argc > 1 ? argv[1] : "../App/Resources/default_project.json"); std::stringstream ss; ss << f.rdbuf();
    Project p; std::string err; if (!p.loadJSON(ss.str(), &err)) { std::printf("load: %s\n", err.c_str()); return 2; }
    auto s = std::make_unique<Seq3>(); s->prepare(48000); bool ok = true;
    auto chk = [&](const char* what, bool want) { s->load(p); const bool on = s->busOn(2); std::printf("%-34s loops %s  %s\n", what, on ? "on " : "off", on == want ? "ok" : "FAIL"); ok = ok && on == want; };
    for (auto& v : p.solos) v = 0; p.soloX.clear(); p.solo = -1; for (auto& b : p.bus) { b.solo = 0; b.mute = 0; }
    chk("nothing solo", true);
    p.solos[7] = 1; chk("a synth channel solo", false);
    p.solos[7] = 0; p.soloX = {51}; chk("Orbit solo", false);
    p.soloX = {40}; chk("the Starter solo", false);
    p.soloX.clear(); p.solos[7] = 1; p.soloX = {52}; chk("synth solo and the loops card solo", true);
    p.soloX.clear(); p.bus[2].solo = 1; chk("synth solo and the loops bus solo", true);
    p.solos[7] = 0; p.bus[2].solo = 0; p.bus[1].solo = 1; chk("the synth bus solo (bus solo)", false);
    p.bus[1].solo = 0; p.bus[2].mute = 1; chk("loops muted", false);
    std::puts(ok ? "SOLOTEST OK" : "SOLOTEST FAIL"); return ok ? 0 : 1;
}
