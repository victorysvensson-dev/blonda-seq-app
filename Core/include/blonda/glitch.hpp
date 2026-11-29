#pragma once
// BLONDA GLITCH — master glitch effects on the bus, tempo-synced.
// Hold a pad (stutter, roll, reverse, tape stop, half speed, crush, gate) or let "auto" throw random glitches
// on the steps. Real-time safe: the ring buffer is allocated in prepare(), process() never allocates.
#include <algorithm>
#include <atomic>
#include <cmath>
#include <cstdint>
#include <vector>

namespace blonda {

enum GlitchFx : int { GxNone = 0, GxStutter, GxRoll, GxReverse, GxStop, GxHalf, GxCrush, GxGate, GxCount };

class Glitch {
public:
    static constexpr int kRing = 1 << 17;   // ~2.7 s at 48 kHz

    void prepare(double sr) {
        sr_ = sr; L_.assign(kRing, 0.f); R_.assign(kRing, 0.f); xf_ = std::max(16, (int)(sr * .003));
        ev_ = Ev{}; next_ = Ev{}; held_ = 0; md_[0] = md_[1] = Mod{};
    }
    void reset() { std::fill(L_.begin(), L_.end(), 0.f); std::fill(R_.begin(), R_.end(), 0.f); ev_ = Ev{}; next_ = Ev{}; held_ = 0; md_[0] = md_[1] = Mod{}; }

    // a glitch that starts at frame `start` and lasts `len` frames; `slice` = the repeated piece (stutter/roll/gate)
    // p = the effect's value as the page's GXP: reverse speed, how fast the stop is, half's speed, crush bits (0 = default)
    void queue(int fx, long long start, long long len, int slice, float p = 0) {
        if (fx <= GxNone || fx >= GxCount || len <= 0) return;
        next_ = Ev{fx, start, start + len, std::max(32, std::min(slice, kRing / 2))}; next_.p = p;
    }
    // hold (pads): fx > 0 starts now and lasts until hold(0)
    void hold(int fx, long long now, int slice) {
        if (fx > GxNone && fx < GxCount) { held_ = fx; ev_ = Ev{fx, now, (long long)1 << 62, std::max(32, std::min(slice, kRing / 2))}; ev_.pos = 0; ev_.cur = ev_.slice; next_ = Ev{}; }
        else if (held_) { held_ = 0; if (ev_.fx) ev_.end = std::max(ev_.start + 1, now + xf_); }
    }
    // several pads held at once (web: gxSend): src = the last held of stutter/roll/reverse/stop/half (0 none),
    // mods bit 6 = crush, bit 7 = gate, played on top of whatever sounds
    void holdSet(int src, int mods, long long now, int slice, float p = 0, int gateSlice = 0, int crushBits = 0) {
        if (src < GxNone || src > GxHalf) src = 0;
        if (src != held_) { if (src) { held_ = src; ev_ = Ev{src, now, (long long)1 << 62, std::max(32, std::min(slice, kRing / 2))}; ev_.pos = 0; ev_.cur = ev_.slice; ev_.p = p; next_ = Ev{}; }
                            else { held_ = 0; if (ev_.fx) ev_.end = std::max(ev_.start + 1, now + xf_); } }
        for (int k = 0; k < 2; ++k) {
            const bool want = (mods >> (6 + k)) & 1; Mod& m = md_[k];
            if (want && !(m.on && m.end > ((long long)1 << 61))) { m = Mod{}; m.on = true; m.start = now; m.end = (long long)1 << 62; m.slice = std::max(32, std::min(k == 1 && gateSlice > 0 ? gateSlice : slice, kRing / 2)); m.bits = k == 0 ? crushBits : 0; }
            else if (!want && m.on && m.end > ((long long)1 << 61)) m.end = now + xf_;
        }
    }
    int activeMask() const { return shownMask_.load(std::memory_order_relaxed); }   // bit fx = sounding now
    bool busy(long long f) const { return (ev_.fx && f < ev_.end) || (next_.fx != 0); }
    int active() const { return shown_.load(std::memory_order_relaxed); }

    // kL/kR (may be null): what is kept out of the glitch (web: its second input) – taken out first, added back clean after
    void process(float* L, float* R, int n, long long b0, const float* kL = nullptr, const float* kR = nullptr) {
        int show = 0, mask = 0;
        for (int x = 0; x < n; ++x) {
            const long long f = b0 + x;
            const int wi = (int)(f & (kRing - 1));
            if (kL) { L[x] -= kL[x]; R[x] -= kR[x]; }
            const float inL = L[x], inR = R[x];
            L_[wi] = inL; R_[wi] = inR;
            if (next_.fx && f >= next_.start && (!ev_.fx || f >= ev_.end)) { ev_ = next_; ev_.pos = 0; ev_.cur = ev_.slice; next_ = Ev{}; }
            if (ev_.fx && f >= ev_.end) ev_ = Ev{};
            if (ev_.fx && f >= ev_.start) source(L[x], R[x], inL, inR, f), show = ev_.fx;
            layers(L[x], R[x], f, mask);
            if (kL) { L[x] += kL[x]; R[x] += kR[x]; }
        }
        shown_.store(show ? show : (ev_.fx && b0 + n >= ev_.start ? ev_.fx : 0), std::memory_order_relaxed);
        if (ev_.fx && b0 + n >= ev_.start) mask |= 1 << ev_.fx;
        shownMask_.store(mask, std::memory_order_relaxed);
    }

private:
    struct Mod { bool on = false; long long start = 0, end = 0; int slice = 0, pos = 0; float hL = 0, hR = 0; int bits = 0; };
    // crush: bits → (levels, hold) as the page's CR table; anything else = 4 bits
    static void crushOf(int bits, float& lv, int& hold) { switch (bits) { case 2: lv = 2; hold = 15; break; case 3: lv = 4; hold = 11; break; case 6: lv = 32; hold = 5; break; case 8: lv = 128; hold = 3; break; default: lv = 12; hold = 7; } }
    Mod md_[2];
    std::atomic<int> shownMask_{0};
    // crush (6) and gate (7) held as layers on top of the output
    void layers(float& L, float& R, long long f, int& mask) {
        for (int k = 0; k < 2; ++k) {
            Mod& m = md_[k]; if (!m.on) continue; if (f >= m.end) { m.on = false; continue; } if (f < m.start) continue;
            const long long dm = f - m.start; const float em = (float)std::min<long long>(std::min<long long>(dm, m.end - f), xf_) / (float)xf_;
            const float a = L, b = R; float wa, wb;
            if (k == 0) { if (m.pos-- <= 0) { float lv; int hd; crushOf(m.bits, lv, hd); m.pos = hd; m.hL = std::round(a * lv) / lv; m.hR = std::round(b * lv) / lv; } wa = m.hL; wb = m.hR; }
            else { const int h = std::max(16, m.slice / 2); const bool g = (dm / h) % 2; wa = g ? 0.f : a; wb = g ? 0.f : b; }
            L = a + (wa - a) * em; R = b + (wb - b) * em; mask |= 1 << (6 + k);
        }
    }
    void source(float& outL, float& outR, float inL, float inR, long long f) {
            {
            const long long d = f - ev_.start;
            float wL = inL, wR = inR;
            switch (ev_.fx) {
                case GxStutter: { const long long p = ev_.start - ev_.slice + d % ev_.slice; read(p, wL, wR); break; }
                case GxRoll: {   // repeats get shorter: slice, slice/2, slice/4 … (a build-up roll)
                    const long long p = ev_.start - ev_.cur + ev_.pos; read(p, wL, wR);
                    if (++ev_.pos >= ev_.cur) { ev_.pos = 0; if (++ev_.reps >= 2) { ev_.reps = 0; ev_.cur = std::max<long long>(ev_.slice / 8, ev_.cur / 2); } }
                    break;
                }
                case GxReverse: readFrac((double)ev_.start - 1 - (double)d * (ev_.p > 0 ? ev_.p : 1), wL, wR); break;
                case GxStop: {   // tape stop: speed falls from 1 to 0 over the glitch
                    const double pp = ev_.p > 0 ? ev_.p : 1; const double len = held_ ? sr_ * .9 * pp : std::max(1.0, (double)(ev_.end - ev_.start) * std::min(1.0, pp));
                    const double u = std::min(1.0, d / len); ev_.rpos += std::max(0.0, 1.0 - u);
                    readFrac((double)ev_.start + ev_.rpos - 1, wL, wR);   // falls behind the write head as it slows
                    if (u >= 1) { wL = wR = 0; }
                    break;
                }
                case GxHalf: {   // everything at half speed, continuously (not a looped half-bar): the read point falls behind by half the held time
                    if (ev_.h0 == 0) ev_.h0 = ev_.start;
                    long long dd = f - ev_.h0;
                    const double hr = ev_.p > 0 ? ev_.p : .5;
                    if (dd * hr > kRing * .7) { ev_.h0 = f; dd = 0; }   // held so long the ring would run out: start over from now
                    readFrac((double)ev_.h0 + dd * hr, wL, wR); break; }
                case GxCrush: {
                    if (ev_.pos-- <= 0) { float lv; int hd; crushOf((int)ev_.p, lv, hd); ev_.pos = hd; ev_.hL = std::round(inL * lv) / lv; ev_.hR = std::round(inR * lv) / lv; }
                    wL = ev_.hL; wR = ev_.hR; break;
                }
                case GxGate: { const int half = std::max(16, ev_.slice / 2); if ((d / half) % 2) { wL = wR = 0; } break; }
                default: break;
            }
            // 3 ms crossfade in and out so nothing clicks
            const float e = (float)std::min<long long>(std::min<long long>(d, ev_.end - f), xf_) / (float)xf_;
            outL = inL + (wL - inL) * e; outR = inR + (wR - inR) * e;
            }
    }

    struct Ev { int fx = 0; long long start = 0, end = 0; int slice = 0; long long pos = 0, cur = 0; int reps = 0; double rpos = 0; float hL = 0, hR = 0; long long h0 = 0; float p = 0; };   // p: the effect's value (0 = its default)
    void read(long long p, float& l, float& r) const { const int i = (int)(p & (kRing - 1)); l = L_[i]; r = R_[i]; }
    void readFrac(double p, float& l, float& r) const {
        const double fl = std::floor(p); const float fr = (float)(p - fl); const long long i0 = (long long)fl;
        float l0, r0, l1, r1; read(i0, l0, r0); read(i0 + 1, l1, r1); l = l0 + (l1 - l0) * fr; r = r0 + (r1 - r0) * fr;
    }
    double sr_ = 48000; int xf_ = 144;
    std::vector<float> L_, R_;
    Ev ev_, next_; int held_ = 0;
    std::atomic<int> shown_{0};
};

}  // namespace blonda
