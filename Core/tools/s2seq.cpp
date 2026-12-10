// s2seq: renders Victory's Logic test phrase with BLONDA WAVE (A/B against Serum renders of the same phrase).
// Three groups, one octave apart from <top> down, each 3 bars: a long note (0.734 bar), then four 1/32 notes on bars +1, +1.25, +1.5, +1.75.
// s2seq <preset> <serum folder> <top note> <velocity 1-127> <bpm> <seconds> <out.wav> [match]
#include "blonda/wave.hpp"
#include <algorithm>
#include <cstdio>
#include <fstream>
#include <sstream>
#include <vector>
static bool readFile(const std::string& p, std::string& o) { std::ifstream f(p, std::ios::binary); if (!f) return false; std::stringstream s; s << f.rdbuf(); o = s.str(); return true; }
int main(int c, char** v) {
    if (c < 8) { std::fprintf(stderr, "s2seq preset root top vel bpm seconds out.wav [match]\n"); return 1; }
    std::string b, err, log; if (!readFile(v[1], b)) return 1;
    blonda::wave::PresetFile pf; if (!blonda::wave::readPreset(b, pf, &err)) { std::fprintf(stderr, "%s\n", err.c_str()); return 1; }
    const std::string root = v[2]; const int top = std::atoi(v[3]); const float vel = std::atof(v[4]) / 127.f, bpm = std::atof(v[5]), secs = std::atof(v[6]);
    blonda::wave::Synth s; const int sr = 48000; s.prepare(sr); s.setTempo(bpm);
    s.setPreset(pf, [&](const std::string& r, std::string& o) { return readFile(root + "/" + r, o); }, &log);
    if (c > 8) s.matchLevel(48);
    std::fprintf(stderr, "%s%s trim %.1f dB\n", log.c_str(), s.name.c_str(), s.trimDb());
    struct Ev { long f; int note; bool on; }; std::vector<Ev> ev; const double bar = 240.0 / bpm;
    for (int g = 0; g < 3; ++g) { const int n = top - 12 * g; const double t0 = g * 3 * bar;
        ev.push_back({(long)(t0 * sr), n, true}); ev.push_back({(long)((t0 + .734 * bar) * sr), n, false});
        for (int k = 0; k < 4; ++k) { const double t = t0 + (1 + .25 * k) * bar; ev.push_back({(long)(t * sr), n, true}); ev.push_back({(long)((t + bar / 32) * sr), n, false}); } }
    std::sort(ev.begin(), ev.end(), [](const Ev& a, const Ev& b) { return a.f < b.f || (a.f == b.f && !a.on && b.on); });
    const long N = (long)(secs * sr); std::vector<float> L(N), R(N); size_t e = 0;
    for (long i = 0; i < N; ) { while (e < ev.size() && ev[e].f <= i) { if (ev[e].on) s.noteOn(ev[e].note, vel); else s.noteOff(ev[e].note); ++e; }
        long n = std::min<long>(128, N - i); if (e < ev.size()) n = std::min<long>(n, std::max<long>(1, ev[e].f - i)); s.process(&L[i], &R[i], (int)n); i += n; }
    std::ofstream o(v[7], std::ios::binary); auto w32 = [&](uint32_t x) { o.write((char*)&x, 4); }; auto w16 = [&](uint16_t x) { o.write((char*)&x, 2); };
    o.write("RIFF", 4); w32(36 + N * 8); o.write("WAVEfmt ", 8); w32(16); w16(3); w16(2); w32(sr); w32(sr * 8); w16(8); w16(32); o.write("data", 4); w32(N * 8);
    for (long i = 0; i < N; ++i) { o.write((char*)&L[i], 4); o.write((char*)&R[i], 4); }
}
