// Stämmor (web piece 207) – see stm.hpp
#include "blonda/stm.hpp"
#include <algorithm>
#include <cmath>
#include <cstring>

namespace blonda {

static void stmBQ(int hp, float f, float qdb, float sr, float* c) {   // RBJ low / highpass, Q in dB as Web Audio's
    f = std::max(1.f, std::min(sr * .5f - 1, f)); const float w = 6.28318530718f * f / sr, cs = std::cos(w), al = std::sin(w) / (2 * std::pow(10.f, qdb / 20)), a0 = 1 + al;
    if (hp) { c[0] = (1 + cs) * .5f / a0; c[1] = -(1 + cs) / a0; } else { c[0] = (1 - cs) * .5f / a0; c[1] = (1 - cs) / a0; } c[2] = c[0]; c[3] = -2 * cs / a0; c[4] = (1 - al) / a0;
}
static inline float stmRun(const float* c, float* z, float v) { const float y = c[0] * v + z[0]; z[0] = c[1] * v - c[3] * y + z[1]; z[1] = c[2] * v - c[4] * y; return y; }
static inline float stmMtof(float p) { return 440.f * std::pow(2.f, (p - 69.f) / 12.f); }

void Stm::prepare(float sr) {
    sr_ = sr; built_ = live_ = false;
    {   // web ir(c, 3): noise × (1 − i/n)^2.6 with a 12 ms fade-in, per channel, normalised like a ConvolverNode
        const int n = (int)std::floor(sr * 3); std::vector<float> a(n), b(n); Noise nz; nz.seed(0x5743A1u);
        for (int ch = 0; ch < 2; ++ch) { std::vector<float>& d = ch ? b : a; for (int i = 0; i < n; ++i) d[i] = nz.next() * std::pow(1.f - (float)i / n, 2.6f) * (i < sr * .012f ? i / (sr * .012f) : 1.f); }
        room_.setIR(a.data(), b.data(), n, sr, true);
    }
    comp_.threshold = 0; comp_.ratio = 1; comp_.attack = .01f; comp_.release = .2f; comp_.knee = 8; comp_.prepare(sr);   // mkBus: a neutral strip
    stmBQ(1, 38.f, 1.f, sr, hp_);
    for (auto* v : {&wL_, &wR_, &cL_, &cR_, &sL_, &sR_}) v->assign(128, 0.f);
    WebWaves::get();
}

void Stm::setParams(double now) {   // web setParams
    const StmState::Snd& s = S_.snd; const float t = (float)now;
    compact(lpF_, now); lpF_.setTargetAtTime(1200.f * std::pow(2.f, S_.ton * 3.6f), t, .05f);
    compact(wet_, now); wet_.setTargetAtTime(S_.rum * .9f, t, .05f);
    compact(dry_, now); dry_.setTargetAtTime(1 - S_.rum * .35f, t, .05f);
    compact(out_, now); out_.setTargetAtTime(S_.lv * 1.15f, t, .05f);
    for (int i = 0; i < 11; ++i) { const float ch[3] = {-7 + i * .7f, 7 - i * .5f, 0}; for (int j = 0; j < 3; ++j) { V_[i].det[j] = ch[j] + s.dt[j]; V_[i].mul[j] = std::exp2(V_[i].det[j] / 1200.f); } }
}

void Stm::set(const StmState& s, double now) {
    const bool wasOn = S_.on, sndChg = std::memcmp(&s.snd, &S_.snd, sizeof s.snd) != 0 || s.ton != S_.ton || s.rum != S_.rum || s.lv != S_.lv;
    S_ = s;
    if (built_ && wasOn && !s.on) { compact(out_, now); out_.setTargetAtTime(0.f, now, .05f); built_ = false; killT_ = now + .45; }   // web kill: the module fades out and is rebuilt when it plays again
    if (built_ && sndChg) setParams(now);
    if (built_) { const float g = s.silent ? 0.f : 1.f; if (g != g0_) { g0_ = g; compact(gate_, now); gate_.setTargetAtTime(g, now, .015f); } }
}

void Stm::chordAt(double t, int k, bool bloom, double now) {   // web chordAt
    if (!built_) {   // web ensure(): a fresh module, its oscillators already running, its knobs gliding in from the defaults
        for (auto& v : V_) { const float ph[3] = {v.ph[0], v.ph[1], v.ph[2]}; v = Voice{}; for (int j = 0; j < 3; ++j) v.ph[j] = ph[j]; }
        out_.reset(1.f); wet_.reset(1.f); dry_.reset(1.f); lpF_.reset(350.f); sc_.reset(1.f); gate_.reset(1.f); g0_ = -1;
        built_ = live_ = true; setParams(now); const float g = S_.silent ? 0.f : 1.f; g0_ = g; if (g < 1) gate_.setTargetAtTime(g, now, .015f);
    }
    if (S_.nch <= 0) return;
    const StmState::Snd& s = S_.snd; const auto& row = S_.vs[((k % S_.nch) + S_.nch) % S_.nch]; const int N = row[11];
    const float gT = .05f + S_.gl * .42f; const int th = (int)std::lround(1 + S_.gl * 6);
    t = std::max(t, now + .005);
    const float peak = .34f * (s.v ? s.v : 1.f) / std::sqrt((float)std::max(1, N)), cut = s.cut * std::pow(2.f, (S_.ton - .5f) * 1.6f);
    for (int i = 0; i < 11; ++i) {
        Voice& v = V_[i];
        if (i >= N) { if (v.on) { compact(v.amp, t); v.amp.cancelAndHold(t); v.amp.setTargetAtTime(0, t, s.r / 3); v.on = false; } continue; }
        const int q = row[i]; const float fr = stmMtof((float)q); const bool bm = i == 0 && S_.bassOff;
        const bool glide = !bloom && v.on && v.p >= 0 && std::abs(q - v.p) <= th; const double st = bloom ? i * .045 : (glide ? 0 : i * .006);
        compact(v.pan, t); v.pan.setTargetAtTime(i == 0 ? 0.f : ((float)(i - 1) / std::max(1, N - 2) * 2 - 1) * .55f, t, .1f);
        compact(v.f, t); v.f.cancelAndHold(t);
        if (bloom) { v.f.setValueAtTime(stmMtof(60), t); v.f.setTargetAtTime(fr, t + .12, .45f); }
        else if (glide) v.f.setTargetAtTime(fr, t, gT / 3);
        else v.f.setValueAtTime(fr, t + st);
        if (!glide) {
            const double t0 = std::max(now, t - .014); compact(v.amp, t0); v.amp.cancelAndHold(t0); if (v.on) v.amp.setTargetAtTime(0, t0, .004f);
            const float pk = bm ? 0.f : peak * (i == 0 ? 1.15f : 1.f);
            v.amp.setTargetAtTime(pk, t + st, s.a / 3 + (bloom ? .15f : 0.f)); v.amp.setTargetAtTime(pk * s.s, t + st + s.a + .02, s.d / 3);
            compact(v.cut, t); v.cut.cancelAndHold(t); v.cut.setTargetAtTime(std::min(16000.f, cut * 2.2f), t + st, .008f); v.cut.setTargetAtTime(cut, t + st + .03, s.d / 2.5f);
        }
        v.p = q; v.on = true;
    }
}

void Stm::tick(double t, int g, double now) {   // web tick(t): t is the step's time before swing
    if (!S_.on || S_.nch <= 0) return; const int cs = std::max(1, S_.per); if (g % cs) return;
    const int k = S_.loop ? ((g % S_.loop) / cs) % S_.nch : g / cs;
    chordAt(t, k, g == 0 && S_.bloom, now);
}

void Stm::kick(double t, double now) {   // web duck(t)
    if (!built_ || !S_.on) return; const float a = S_.sc; if (!(a > 0)) return; t = std::max(now, t);
    compact(sc_, t); sc_.cancelAndHold(t); sc_.setTargetAtTime(1 - a * .9f, t, .004f); sc_.setTargetAtTime(1, t + .03, .06f + a * .1f);
}

void Stm::stop(double now) {   // web stop → release()
    if (!built_ || !S_.on) return; const float r = S_.snd.r;
    for (auto& v : V_) if (v.on) { compact(v.amp, now); v.amp.cancelAndHold(now); v.amp.setTargetAtTime(0, now, r / 3); v.on = false; }
}

void Stm::process(float* L, float* R, int n, double t0) {
    if (!live_) return;
    if (!built_ && t0 > killT_) { live_ = false; return; }   // web kill: the module is gone 0.4 s after it was switched off
    const WebWaves& W = WebWaves::get(); const StmState::Snd& s = S_.snd; const double dt = 1.0 / sr_;
    // the voices → the sum (stereo, after their panners)
    for (int x = 0; x < n; ++x) { sL_[x] = sR_[x] = 0; }
    for (int i = 0; i < 11; ++i) {
        Voice& v = V_[i];
        for (int x = 0; x < n; ++x) {
            const double t = t0 + x * dt; const float f = v.f.valueAt(t), a = v.amp.valueAt(t);
            float o = 0;
            for (int j = 0; j < 3; ++j) { const float inc = f * v.mul[j] / sr_; const int ty = s.t[j];
                const float w = ty == 0 ? std::sin(6.28318530718f * v.ph[j]) : W.read(ty == 1 ? WebWaves::Saw : ty == 2 ? WebWaves::Tri : WebWaves::Square, v.ph[j], inc);
                o += w * s.g[j]; v.ph[j] += inc; v.ph[j] -= std::floor(v.ph[j]); }
            if (std::fabs(a) < 1e-9f && v.amp.empty()) continue;   // silent from the start: only the phases move
            if ((x & 15) == 0 || v.lastC < 0) { const float c = v.cut.valueAt(t); if (std::fabs(c - v.lastC) > .05f) { stmBQ(0, c, s.q, sr_, v.lc); v.lastC = c; } }
            const float y = stmRun(v.lc, v.lz[0], o) * a;
            const float p = std::max(-1.f, std::min(1.f, v.pan.valueAt(t))), xx = (p + 1) * .5f * 1.57079633f;
            sL_[x] += y * std::cos(xx); sR_[x] += y * std::sin(xx);
        }
    }
    // the shared highpass 38 → lowpass → dry + room → out → duck → gate → the neutral bus
    for (int x = 0; x < n; ++x) {
        const double t = t0 + x * dt;
        if ((x & 15) == 0) { const float f = lpF_.valueAt(t); if (std::fabs(f - lastLp_) > .05f) { stmBQ(0, f, .25f, sr_, lp_); lastLp_ = f; } }
        float io[2] = {sL_[x], sR_[x]}; for (int c = 0; c < 2; ++c) io[c] = stmRun(lp_, lz_[c], stmRun(hp_, hz_[c], io[c]));
        cL_[x] = io[0]; cR_[x] = io[1];
    }
    std::fill(wL_.begin(), wL_.begin() + n, 0.f); std::fill(wR_.begin(), wR_.begin() + n, 0.f);   // the convolver adds into its output
    room_.process(cL_.data(), cR_.data(), wL_.data(), wR_.data(), n);
    for (int x = 0; x < n; ++x) {
        const double t = t0 + x * dt; const float dr = dry_.valueAt(t), we = wet_.valueAt(t), g = out_.valueAt(t) * sc_.valueAt(t) * gate_.valueAt(t);
        sL_[x] = (cL_[x] * dr + wL_[x] * we) * g; sR_[x] = (cR_[x] * dr + wR_[x] * we) * g;
    }
    comp_.process(sL_.data(), sR_.data(), n);
    for (int x = 0; x < n; ++x) { L[x] += sL_[x]; R[x] += sR_[x]; }
}

}  // namespace blonda
