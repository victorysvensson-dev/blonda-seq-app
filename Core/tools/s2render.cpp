// s2render: render a Serum 2 preset with BLONDA WAVE (test tool). s2render <preset> <serum folder> <note> <seconds> <out.wav> [hold]
#include "blonda/wave.hpp"
#include <cstdio>
#include <fstream>
#include <sstream>
#include <vector>
static bool readFile(const std::string& p, std::string& o) { std::ifstream f(p, std::ios::binary); if (!f) return false; std::stringstream s; s << f.rdbuf(); o = s.str(); return true; }
int main(int c, char** v) {
    if (c < 6) { std::fprintf(stderr, "s2render preset root note seconds out.wav [hold]\n"); return 1; }
    std::string b, err, log; if (!readFile(v[1], b)) { std::fprintf(stderr, "cannot read\n"); return 1; }
    blonda::wave::PresetFile pf; if (!blonda::wave::readPreset(b, pf, &err)) { std::fprintf(stderr, "%s\n", err.c_str()); return 1; }
    const std::string root = v[2]; const int note = std::atoi(v[3]); const float secs = std::atof(v[4]); const float hold = c > 6 ? std::atof(v[6]) : secs * .6f;
    static blonda::wave::Synth s; const int sr = 48000; s.prepare(sr);
    s.setPreset(pf, [&](const std::string& rel, std::string& o) { return readFile(root + "/" + rel, o); }, &log);
    std::fprintf(stderr, "%s%s\n", log.c_str(), s.name.c_str());
    const int N = (int)(secs * sr); std::vector<float> L(N), R(N); s.noteOn(note, 100 / 127.f);
    for (int i = 0; i < N; i += 256) { const int n = std::min(256, N - i); if (i <= (int)(hold * sr) && i + n > (int)(hold * sr)) s.noteOff(note); s.process(&L[i], &R[i], n); }
    std::ofstream o(v[5], std::ios::binary); auto w32 = [&](uint32_t x) { o.write((char*)&x, 4); }; auto w16 = [&](uint16_t x) { o.write((char*)&x, 2); };
    o.write("RIFF", 4); w32(36 + N * 8); o.write("WAVEfmt ", 8); w32(16); w16(3); w16(2); w32(sr); w32(sr * 8); w16(8); w16(32); o.write("data", 4); w32(N * 8);
    for (int i = 0; i < N; ++i) { o.write((char*)&L[i], 4); o.write((char*)&R[i], 4); }
}
