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
}  // namespace blonda
