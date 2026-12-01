// KORN – the granular synth (web piece 256e-korn-granular-synth.js). Every note is a voice that cuts the source into grains:
// where (pos), how long (size), how many per second (dens), how far they stray (scat), their pitch drift and octave, backwards,
// stereo spread, the place moving through the sound (motion) or frozen; a one-pole tone filter and a linear envelope.
// The steps are the same as the page's AudioWorklet processor 'blonda-korn' (KORN_WK): the same random numbers in the same
// order per grain, the same window table, the same linear reading. Change both.
// The source is a sample the page sends ("korn:<name>" for the built-in ones, a library sample's own id otherwise).
#pragma once
#include "blonda/sampler.hpp"
#include <array>
#include <cmath>
#include <cstdint>

namespace blonda {

struct KornParams {   // web S.eng.korn, 0..1 each
    float pos = .3f, size = .45f, dens = .5f, scat = .25f, spread = .5f, pjit = .08f, oct = 0, rev = .1f, motion = .58f, tone = .8f, att = .25f, rel = .45f;
    bool key = true, frz = false;
};

class KornTrack {
public:
    const SampleData* buf = nullptr; KornParams P; float tune = 0;
    void prepare(float sr) { sr_ = sr; for (auto& v : v_) v.on = false; seed_ = 1;
        static bool wt = false; if (!wt) { for (int i = 0; i <= 1024; ++i) WT()[i] = (float)(.5 - .5 * std::cos(2 * 3.14159265358979323846 * i / 1024)); wt = true; } }
    // a note (with the chord's intervals): starts `offset` frames into the next block, lasts `len` seconds (live: until releaseLive)
    void trigger(float vel, int note, float len, const int* iv, int n, int offset, int live = -1) {
        if (live >= 0) for (auto& v : v_) if (v.on && v.live == live && !v.rel) v.off = std::min(v.off, now_ + offset);   // the same key again: the old one lets go
        for (int x = 0; x < n; ++x) {
            V* s = nullptr; for (auto& v : v_) if (!v.on) { s = &v; break; }
            if (!s) { s = &v_[0]; for (auto& v : v_) if (v.t0 < s->t0) s = &v; }   // all busy: the oldest makes room
            const int nn = note + iv[x]; start(*s, nn + tune, vel * (x ? .8f : 1.f), now_ + offset, live >= 0 ? (long long)(sr_ * 600) : std::max<long long>(1, (long long)std::llround(std::max(.02f, len) * sr_)), live);
        }
    }
    void releaseLive(int key, int offset) { for (auto& v : v_) if (v.on && v.live == key) { v.off = std::min(v.off, now_ + offset); v.live = -1; } }
    void allOff() { for (auto& v : v_) v.on = false; }
    void dropSample(const SampleData* s) { if (buf == s) { buf = nullptr; allOff(); } }
    void setSeed(uint32_t s) { seed_ = s ? s : 1; }   // tests: the same random numbers as the page's voice
    bool active() const { for (const auto& v : v_) if (v.on) return true; return false; }
    // adds into the track's channel (stereo)
    void process(float* L, float* R, int frames) {
        const SampleData* B = buf;
        if (!B || B->frames < 2) { now_ += frames; if (!B) for (auto& v : v_) if (v.on && now_ > v.t0 + (long long)(sr_ * 2)) v.on = false; return; }
        const int N = B->frames; const float* sL = B->L.data(); const float* sR = B->R.empty() ? sL : B->R.data(); const float* W = WT();
        for (auto& v : v_) { if (!v.on) continue;
            if (v.ph < 0) v.ph = v.pos * N;
            for (int i = 0; i < frames; ++i) {
                const long long f = now_ + i; if (f < v.t0) continue;
                if (!v.rel && f >= v.off) v.rel = true;
                if (v.rel) { v.env -= v.rd; if (v.env <= 0) { v.env = 0; v.on = false; break; } } else if (v.env < 1) { v.env += v.ad; if (v.env > 1) v.env = 1; }
                if (v.cd <= 0) {
                    const double r0 = rnd(v), r1 = rnd(v), r2 = rnd(v), r3 = rnd(v), r4 = rnd(v), r5 = rnd(v); v.cd += v.iv * (.7 + .6 * r0);
                    G* s = nullptr; for (auto& q : v.g) if (!q.on) { s = &q; break; }
                    if (s) { double st = v.ph + (r1 * 2 - 1) * v.jit * N; st -= std::floor(st / N) * N;
                        const double pj = (r2 * 2 - 1) * v.pj; const bool up = r3 < v.oct, bk = r4 < v.rev; const double pn = (r5 * 2 - 1) * v.spread;
                        const double rate = v.kr * std::pow(2.0, pj / 12) * (up ? 2 : 1);
                        s->on = true; s->pos = st; s->inc = bk ? -rate : rate; s->k = 0; s->L = v.gl; s->ws = 1024.0 / v.gl; s->gl = std::sqrt(.5 * (1 - pn)); s->gr = std::sqrt(.5 * (1 + pn)); }
                }
                v.cd -= 1; double aL = 0, aR = 0;
                for (auto& q : v.g) { if (!q.on) continue; const double x = q.k * q.ws; const int xi = (int)x; const double w = W[xi] + (W[xi + 1] - W[xi]) * (x - xi);
                    double ps = q.pos; ps -= std::floor(ps / N) * N; const int j = (int)ps; const double fr = ps - j; const int j2 = j + 1 < N ? j + 1 : 0;
                    aL += (sL[j] + (sL[j2] - sL[j]) * fr) * w * q.gl; aR += (sR[j] + (sR[j2] - sR[j]) * fr) * w * q.gr; q.pos += q.inc; if (++q.k >= q.L) q.on = false; }
                v.ph += v.sp; if (v.ph >= N || v.ph < 0) v.ph -= std::floor(v.ph / N) * N;
                const double e = v.env * v.nm; v.yl += v.la * (aL * e - v.yl); v.yr += v.la * (aR * e - v.yr);
                L[i] += (float)v.yl; R[i] += (float)v.yr;
            }
        }
        now_ += frames;
    }
private:
    struct G { bool on = false; double pos = 0, inc = 0, ws = 0, gl = 0, gr = 0; int k = 0, L = 1; };
    struct V { bool on = false, rel = false; int live = -1; uint32_t x = 1; long long t0 = 0, off = 0; double env = 0, cd = 0, ph = -1, yl = 0, yr = 0;
        double pos = 0, iv = 1, jit = 0, pj = 0, oct = 0, rev = 0, spread = 0, sp = 0, kr = 1, nm = 0, la = 1, ad = 1, rd = 1; int gl = 16; std::array<G, 32> g{}; };
    static float* WT() { static float t[1025]; return t; }
    static double rnd(V& v) { uint32_t x = v.x; x ^= x << 13; x ^= x >> 17; x ^= x << 5; v.x = x; return x / 4294967296.0; }
    // web kornPlan: the numbers a voice needs, from the knobs
    void start(V& v, float note, float vel, long long t0, long long len, int live) {
        const KornParams& E = P; const double sr = sr_;
        const double sz = .01 * std::pow(100.0, E.size), gps = 2 * std::pow(50.0, E.dens);
        double sp = 0; if (!E.frz) { const double s = (E.motion - .5) * 2; sp = s < 0 ? -s * s : s * s; }
        const double fc = std::min(150 * std::pow(120.0, E.tone), sr * .45);
        v = V{}; v.on = true; v.live = live; v.t0 = t0; v.off = t0 + len;
        v.pos = E.pos; v.gl = std::max(16, (int)std::lround(sz * sr)); v.iv = sr / gps; v.jit = E.scat * .25; v.pj = E.pjit * E.pjit * 7; v.oct = E.oct * .6; v.rev = E.rev; v.spread = E.spread; v.sp = sp;
        v.kr = E.key ? std::pow(2.0, (note - 60) / 12.0) : 1; v.nm = .6 / std::sqrt(std::max(1.0, gps * sz)) * (.25 + .75 * vel); v.la = 1 - std::exp(-2 * 3.14159265358979323846 * fc / sr);
        v.ad = 1 / ((.002 + E.att * E.att * 4) * sr); v.rd = 1 / ((.02 + E.rel * E.rel * 8) * sr);
        v.x = (uint32_t)((uint32_t)(note + 1) * 2654435761u ^ (uint32_t)(seed_++ * 40503u)); if (!v.x) v.x = 1;
    }
    std::array<V, 16> v_{}; float sr_ = 48000; long long now_ = 0; uint32_t seed_ = 1;
};

}   // namespace blonda
