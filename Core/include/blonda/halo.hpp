// HALO – the granular instrument (web piece 256e-halo-granular.js; until v358 KORN). Every voice cuts the source into grains:
// where (pos), how long (size), how many per second (dens), how far they stray (scat), sway (the place swinging), motion through
// the sound (or frozen, or held by the finger: hold), backwards, pitch drift and octave, stereo spread, a one-pole tone filter and
// a linear envelope. Every voice reads the knobs at each block (they move while it plays). PLAY (P.play) starts one voice that is
// the sound itself at its own pitch (following the chords: P.fol + P.trn); keys play it in tune from the sound's key (P.root).
// The steps are the same as the page's AudioWorklet processor 'blonda-halo' (HALO_WK): the same random numbers in the same order
// per grain, the same window table, the same linear reading. Change both.
// The source is a sample the page sends ("halo:<name>" for the built-in ones, a library sample's own id otherwise).
#pragma once
#include "blonda/sampler.hpp"
#include <array>
#include <cmath>
#include <cstdint>

namespace blonda {

struct HaloParams {   // web S.eng.halo, 0..1 each (root 0..11, trn semitones)
    float pos = .3f, size = .45f, dens = .5f, scat = .25f, spread = .5f, pjit = .08f, oct = 0, rev = .1f, motion = .58f, sway = 0, swr = .4f, tone = .8f, att = .25f, rel = .45f;
    bool key = true, frz = false, fol = false, play = false, hold = false; int root = 0; float trn = 0;
};

class HaloTrack {
public:
    const SampleData* buf = nullptr; HaloParams P; float tune = 0;
    void prepare(float sr) { sr_ = sr; for (auto& v : v_) v.on = false; seed_ = 1;
        static bool wt = false; if (!wt) { for (int i = 0; i <= 1024; ++i) WT()[i] = (float)(.5 - .5 * std::cos(2 * 3.14159265358979323846 * i / 1024)); wt = true; } }
    // a note (with the chord's intervals): starts `offset` frames into the next block, lasts `len` seconds (live: until releaseLive)
    void trigger(float vel, int note, float len, const int* iv, int n, int offset, int live = -1) {
        if (live >= 0) for (auto& v : v_) if (v.on && v.live == live && !v.rel) v.off = std::min(v.off, now_ + offset);   // the same key again: the old one lets go
        for (int x = 0; x < n; ++x)
            start(note + iv[x] + tune, vel * (x ? .8f : 1.f), now_ + offset, live >= 0 ? (long long)(sr_ * 600) : std::max<long long>(1, (long long)std::llround(std::max(.02f, len) * sr_)), live, false);
    }
    void releaseLive(int key, int offset) { for (auto& v : v_) if (v.on && v.live == key) { v.off = std::min(v.off, now_ + offset); v.live = -1; } }
    void allOff() { for (auto& v : v_) v.on = false; }
    void dropSample(const SampleData* s) { if (buf == s) { buf = nullptr; allOff(); } }
    void setSeed(uint32_t s) { seed_ = s ? s : 1; }   // tests: the same random numbers as the page's voice
    bool active() const { for (const auto& v : v_) if (v.on) return true; return false; }
    // the page's PLAY voice for a test (the C++ engine starts its own from P.play)
    void startDrone(int offset) { start((float)ref(), .85f, now_ + offset, (long long)4e15, -2, true); }
    // adds into the track's channel (stereo)
    void process(float* L, float* R, int frames) {
        // PLAY: one voice while P.play is on, let go when it goes off
        bool dr = false; for (auto& v : v_) if (v.on && v.drone && !v.rel) { if (!P.play) v.off = std::min(v.off, now_); else dr = true; }
        if (P.play && !dr) startDrone(0);
        const SampleData* B = buf;
        if (!B || B->frames < 2) { now_ += frames; if (!B) for (auto& v : v_) if (v.on && now_ > v.t0 + (long long)(sr_ * 2)) v.on = false; return; }
        const int N = B->frames; const float* sL = B->L.data(); const float* sR = B->R.empty() ? sL : B->R.data(); const float* W = WT();
        for (auto& v : v_) { if (!v.on) continue;
            const Plan p = plan(v);
            if (v.ph < 0) v.ph = p.pos * N;
            for (int i = 0; i < frames; ++i) {
                const long long f = now_ + i; if (f < v.t0) continue;
                if (!v.rel && f >= v.off) v.rel = true;
                if (v.rel) { v.env -= p.rd; if (v.env <= 0) { v.env = 0; v.on = false; break; } } else if (v.env < 1) { v.env += p.ad; if (v.env > 1) v.env = 1; }
                if (p.hold) v.ph = p.pos * N;
                if (v.cd <= 0) {
                    const double r0 = rnd(v), r1 = rnd(v), r2 = rnd(v), r3 = rnd(v), r4 = rnd(v), r5 = rnd(v); v.cd += p.iv * (.7 + .6 * r0);
                    G* s = nullptr; for (auto& q : v.g) if (!q.on) { s = &q; break; }
                    if (s) { double st = v.ph + std::sin(2 * 3.14159265358979323846 * v.lp) * p.sw * N + (r1 * 2 - 1) * p.jit * N; st -= std::floor(st / N) * N;
                        const double pj = (r2 * 2 - 1) * p.pj; const bool up = r3 < p.oct, bk = r4 < p.rev; const double pn = (r5 * 2 - 1) * p.spread;
                        const double rate = p.kr * std::pow(2.0, pj / 12) * (up ? 2 : 1);
                        s->on = true; s->pos = st; s->inc = bk ? -rate : rate; s->k = 0; s->L = p.gl; s->ws = 1024.0 / p.gl; s->gl = std::sqrt(.5 * (1 - pn)); s->gr = std::sqrt(.5 * (1 + pn)); }
                }
                v.cd -= 1; double aL = 0, aR = 0;
                for (auto& q : v.g) { if (!q.on) continue; const double x = q.k * q.ws; const int xi = (int)x; const double w = W[xi] + (W[xi + 1] - W[xi]) * (x - xi);
                    double ps = q.pos; ps -= std::floor(ps / N) * N; const int j = (int)ps; const double fr = ps - j; const int j2 = j + 1 < N ? j + 1 : 0;
                    aL += (sL[j] + (sL[j2] - sL[j]) * fr) * w * q.gl; aR += (sR[j] + (sR[j2] - sR[j]) * fr) * w * q.gr; q.pos += q.inc; if (++q.k >= q.L) q.on = false; }
                if (!p.hold) { v.ph += p.sp; if (v.ph >= N || v.ph < 0) v.ph -= std::floor(v.ph / N) * N; }
                v.lp += p.sf; if (v.lp >= 1) v.lp -= 1;
                const double e = v.env * p.nm; v.yl += p.la * (aL * e - v.yl); v.yr += p.la * (aR * e - v.yr);
                L[i] += (float)v.yl; R[i] += (float)v.yr;
            }
        }
        now_ += frames;
    }
private:
    struct G { bool on = false; double pos = 0, inc = 0, ws = 0, gl = 0, gr = 0; int k = 0, L = 1; };
    struct V { bool on = false, rel = false, drone = false; int live = -1; uint32_t x = 1; long long t0 = 0, off = 0; double env = 0, cd = 0, ph = -1, lp = 0, yl = 0, yr = 0;
        double note = 60, vel = 1; std::array<G, 32> g{}; };
    struct Plan { int gl; double iv, jit, pj, oct, rev, spread, sp, kr, sw, sf, nm, la, ad, rd, pos; bool hold; };
    static float* WT() { static float t[1025]; return t; }
    static double rnd(V& v) { uint32_t x = v.x; x ^= x << 13; x ^= x >> 17; x ^= x << 5; v.x = x; return x / 4294967296.0; }
    int ref() const { int r = ((P.root % 12) + 12) % 12; return 60 + (r > 5 ? r - 12 : r); }   // the sound's own pitch, nearest middle C
    // web V.plan: the numbers a voice needs, from the knobs (every block)
    Plan plan(const V& v) const {
        const HaloParams& E = P; const double sr = sr_;
        const double sz = .01 * std::pow(100.0, E.size), gps = 2 * std::pow(50.0, E.dens);
        double sp = 0; if (!E.frz && !E.hold) { const double s = (E.motion - .5) * 2; sp = s < 0 ? -s * s : s * s; }
        const double kr = v.drone ? (E.fol ? std::pow(2.0, E.trn / 12.0) : 1.0) : (E.key ? std::pow(2.0, (v.note - ref()) / 12.0) : 1.0);
        Plan p; p.gl = std::max(16, (int)std::lround(sz * sr)); p.iv = sr / gps; p.jit = E.scat * .25; p.pj = E.pjit * E.pjit * 7; p.oct = E.oct * .6; p.rev = E.rev; p.spread = E.spread; p.sp = sp; p.kr = kr;
        p.sw = E.sway * E.sway * .25; p.sf = .03 * std::pow(100.0, E.swr) / sr; p.nm = .6 / std::sqrt(std::max(1.0, gps * sz)) * (.25 + .75 * v.vel);
        p.la = 1 - std::exp(-2 * 3.14159265358979323846 * std::min(150 * std::pow(120.0, E.tone), sr * .45) / sr);
        p.ad = 1 / ((.002 + E.att * E.att * 4) * sr); p.rd = 1 / ((.02 + E.rel * E.rel * 8) * sr); p.hold = E.hold; p.pos = E.pos; return p;
    }
    void start(float note, float vel, long long t0, long long len, int live, bool drone) {
        V* s = nullptr; for (auto& v : v_) if (!v.on) { s = &v; break; }
        if (!s) { s = &v_[0]; for (auto& v : v_) if (!v.drone && v.t0 < s->t0) s = &v; }   // all busy: the oldest (not PLAY) makes room
        V& v = *s; v = V{}; v.on = true; v.live = live; v.drone = drone; v.t0 = t0; v.off = t0 + len; v.note = note; v.vel = vel;
        v.x = (uint32_t)((uint32_t)((int)note + 1) * 2654435761u ^ (uint32_t)(seed_++ * 40503u)); if (!v.x) v.x = 1;
    }
    std::array<V, 16> v_{}; float sr_ = 48000; long long now_ = 0; uint32_t seed_ = 1;
};

}   // namespace blonda
