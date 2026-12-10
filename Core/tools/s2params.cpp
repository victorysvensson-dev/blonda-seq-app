// s2params (v448): prints a preset's editor knobs as JSON (what the app sends the page) – test tool.  s2params <serum folder> <preset path>
#include "blonda/wave.hpp"
#include <cstdio>
#include <fstream>
#include <sstream>
static bool readFile(const std::string& p, std::string& o) { std::ifstream f(p, std::ios::binary); if (!f) return false; std::stringstream s; s << f.rdbuf(); o = s.str(); return true; }
static std::string q(const std::string& s) { std::string o = "\""; for (char c : s) { if (c == '"' || c == '\\') o += '\\'; o += c; } return o + "\""; }
int main(int, char** v) {
    const std::string root = v[1]; std::string b, err, log; if (!readFile(v[2], b) && !readFile(root + "/" + v[2], b)) return 1;
    blonda::wave::PresetFile pf; if (!blonda::wave::readPreset(b, pf, &err)) return 2;
    blonda::wave::Synth s; s.prepare(48000); s.setPreset(pf, [&](const std::string& r, std::string& o) { return readFile(root + "/" + r, o); }, &log);
    std::printf("{\"name\":%s,\"log\":%s,\"macros\":[", q(s.name).c_str(), q(log).c_str());
    for (int i = 0; i < 8; ++i) std::printf("%s{\"name\":%s,\"v\":%g}", i ? "," : "", q(pf.patch["Macro" + std::to_string(i)]["name"].strOr("")).c_str(), s.macro[i]);
    std::printf("],\"trim\":0,\"params\":[");
    bool first = true; for (const auto& p : s.params()) { std::printf("%s{\"k\":%s,\"l\":%s,\"s\":%s,\"u\":%s,\"o\":%s,\"lo\":%g,\"hi\":%g,\"v\":%g,\"t\":\"%c\"}", first ? "" : ",", q(p.key).c_str(), q(p.label).c_str(), q(p.sect).c_str(), q(p.unit).c_str(), q(p.opts).c_str(), p.lo, p.hi, p.v, p.kind); first = false; }
    std::printf("]}\n");
}
