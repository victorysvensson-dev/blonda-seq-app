// (v528) MOTION – every hit and every note of a channel a little different (web 256zzf). Victory: "mycket är att ljuden själva har
// random rörelse, lite som orbit men att allt kan låta så här med alla delar".
// A channel's motion (S.mo[key]: key = a track id, or "o0".."o7" for Orbit's sounds) gives each sequenced hit its own:
//   pitch  – drums: the tune ± up to 12 semitones; synths: ± up to 35 cents (in key)
//   sweep  – a pitch glide into the hit, up to 24 semitones, up / down / either, 15–215 ms (DUNK / Orbit sounds, synths)
//   length – drums: the decay ± ; synths: the note length × 2^±1.2
//   tone   – drums: the tone ±
//   level  – up to 65 % quieter
//   timing – up to 30 ms late
// every one scaled by the amount a. Locked (lk), the values come from a hash of the seed, the channel and the step within four
// bars, so a loop repeats exactly – the page computes the same numbers (the same hash), so the browser and the app agree.
// Unlocked, each hit draws anew. Real-time safe: plain arithmetic, no allocation.
#pragma once
#include <algorithm>
#include <cmath>
#include <cstdint>

namespace blonda {
struct Motion { float a = 0, p = 0, s = 0, d = 0, t = 0, l = 0, j = 0; int dir = 0, lk = 0; uint32_t sd = 1, kid = 0;
    bool on() const { return a > .0001f; } };
struct MotionHit { float st = 0, ct = 0, sw = 0, tau = .05f, dc = 0, lsMul = 1, tn = 0, lv = 1, dl = 0; };

inline uint32_t moFnv(const char* s) { uint32_t h = 0x811c9dc5u; for (; *s; ++s) { h ^= (uint8_t)*s; h *= 0x01000193u; } return h; }
inline uint32_t moMix(uint32_t h) { h ^= h >> 16; h *= 0x85ebca6bu; h ^= h >> 13; h *= 0xc2b2ae35u; h ^= h >> 16; return h; }
inline float moRnd(uint32_t sd, uint32_t kid, uint32_t g, uint32_t k) {
    return (float)((double)moMix(sd ^ (kid * 0x9E3779B1u) ^ (g * 0x85EBCA77u) ^ ((k + 1) * 0xC2B2AE3Du)) / 4294967296.0); }
// uni(): the engine's own random (0..1) for an unlocked channel; g: the global 16th step
template <class Uni> inline MotionHit moHit(const Motion& m, long long g, Uni&& uni) {
    float r[8]; const uint32_t g64 = (uint32_t)(((g % 64) + 64) % 64);
    for (int k = 0; k < 8; ++k) r[k] = m.lk ? moRnd(m.sd, m.kid, g64, (uint32_t)k) : uni();
    auto u = [&](int k) { return r[k] * 2 - 1; };
    MotionHit h; const float a = m.a;
    h.st = a * m.p * 12.f * u(0); h.ct = a * m.p * 35.f * u(0);
    const float mag = a * m.s * r[1], sign = m.dir == 1 ? 1.f : m.dir == 2 ? -1.f : (r[2] < .5f ? -1.f : 1.f);
    h.sw = sign * mag * 2400.f; h.tau = .015f + .2f * r[3];
    h.dc = a * m.d * .35f * u(4); h.lsMul = std::exp2(a * m.d * 1.2f * u(4));
    h.tn = a * m.t * .4f * u(5); h.lv = 1.f - a * m.l * .65f * r[6]; h.dl = a * m.j * .03f * r[7];
    return h;
}
// (v538) a drum track's map (web 256zzj S.dmap[id]): a path of up to 16 points (x dark..bright, y short..long); each sequenced hit takes the
// next (forward, backward, ping-pong, random, walk), with an orbit round it and a slow drift. The offsets add to motion's.
struct DrumMap { int n = 0; float x[16] = {}, y[16] = {}; int mode = 0; float o = 0, s = .3f, d = 0, t = 0; uint32_t kid = 0; };
struct MapHit { float st = 0, dc = 0, tn = 0; };
inline MapHit mapHit(const DrumMap& m, long long n, int& walk) {
    MapHit h; if (m.n <= 0) return h; const int N = m.n; const uint32_t g64 = (uint32_t)(((n % 64) + 64) % 64); auto rr = [&](uint32_t k) { return moRnd(12345u, m.kid, g64, k); };
    int i = 0;
    if (m.mode == 1) i = N - 1 - (int)(n % N); else if (m.mode == 2) { if (N > 1) { const int q = (int)(n % (2 * N - 2)); i = q < N ? q : 2 * N - 2 - q; } }
    else if (m.mode == 3) i = std::min(N - 1, (int)std::floor(rr(0) * N)); else if (m.mode == 4) { i = ((walk % N) + N) % N; walk += rr(0) < .5f ? -1 : 1; } else i = (int)(n % N);
    double x = m.x[i], y = m.y[i];
    if (m.o > 0) { const double th = n * (.35 + std::max(0.f, std::min(1.f, m.s)) * 2.2); x += m.o * .6 * std::cos(th); y += m.o * .6 * std::sin(th); }
    if (m.d > 0) { const double ph = (m.kid % 1000) / 1000.0 * 6.2832; x += m.d * .4 * std::sin(n * .071 + ph); y += m.d * .4 * std::cos(n * .053 + ph); }
    x = std::max(-1.0, std::min(1.0, x)); y = std::max(-1.0, std::min(1.0, y));
    h.st = (float)(x * std::max(0.f, std::min(12.f, m.t))); h.dc = (float)(y * .35); h.tn = (float)(x * .45); return h;
}
}  // namespace blonda
