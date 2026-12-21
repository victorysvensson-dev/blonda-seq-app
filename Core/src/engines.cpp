// Ports of the web version's voice functions (synthVoice, acidVoice, subVoice, fmVoice, pluckVoice, superVoice,
// chipVoice, sh101Voice, miniVoice). Each block mirrors the JavaScript line by line so the sound stays identical.
#include <cstring>
#include "blonda/engines.hpp"

namespace blonda {
using namespace wg;

static inline float hz(float m) { return 440.f * std::exp2((m - 69.f) / 12.f); }
static inline float acidHz(float v) { return 22.f * std::exp2(v * 9.6f); }
static inline float shT(float v, float mx) { return .0015f + v * v * mx; }
static const float FM_R[7] = {.5f, 1.f, 1.5f, 2.f, 3.f, 3.5f, 7.f};
static const WaveId MG_W12[6] = {W_MG_TRI, W_MG_SHARK, W_MG_SAW, W_MG_SQ, W_MG_WIDE, W_MG_NARROW};
static const WaveId MG_W3[6] = {W_MG_TRI, W_MG_SHARK, W_MG_RSAW, W_MG_SAW, W_MG_SQ, W_MG_WIDE};
static WaveId builtinWave(int w) { return w == 0 ? W_SINE : w == 1 ? W_SQUARE : w == 3 ? W_TRI : W_SAW; }

enum LiveKind { L_ANALOG, L_ACID, L_SH101, L_MINI, L_FM, L_SUPER,
    L_SUB, L_PLUCK, L_STRAK, L_GRIME };   // (v500) every engine with a filter knob: the sounding note follows it (Sub tone, Pluck bright, Stråk bright, Grime cutoff + reso)   // (v399) FM and Super: their lowpass (bright) follows too

void MelodicTrack::prepare(float sampleRate, bool isBassTrack) {
    sr_ = sampleRate; bass_ = isBassTrack; now_ = 0; rng_.seed(isBassTrack ? 0xBA55u : 0x1EADu);
    warmWaves(); int n; noiseBuffer(n, sampleRate);
    for (auto& g : g_) g.reset(sampleRate);
    liveNote_.fill(-1);
}

void MelodicTrack::trigger(float velocity, int note, float lenSec, const int* iv, int n, int offset, const Glide* glide, bool live) {
    if (nPend_ >= (int)pend_.size()) return;
    Pending& p = pend_[nPend_++]; p.off = offset; p.vel = velocity; p.note = note; p.len = lenSec; p.n = std::min(n, 6);
    for (int i = 0; i < p.n; ++i) p.iv[i] = iv[i];
    if (p.n == 0) { p.iv[0] = 0; p.n = 1; }
    if (glide) p.gl = *glide; else p.gl.n = 0;
    p.live = live;
}

void MelodicTrack::releaseLive(int note, float relIn) {
    // web relTime(): the engine's release knob (v383), else super .35, pluck / chip .05, others .12 (setTargetAtTime(0, at, rel/3), freed after rel*4+.4)
    const float rel = relIn > 0 ? relIn : (engine == Eng::Super || engine == Eng::Strak) ? .35f : (engine == Eng::Pluck || engine == Eng::Chip) ? .05f : .12f;
    const double at = now_;
    for (int i = 0; i < kGraphs; ++i)
        if (liveNote_[i] == note && g_[i].active()) { g_[i].release(at, rel / 3.f, at + rel * 4.f + .4f); liveNote_[i] = -1; }
    // a note-on queued in this same block that has not started yet: drop it
    for (int k = 0; k < nPend_; ++k) if (pend_[k].live && pend_[k].note == note) { pend_[k].live = false; pend_[k].len = std::min(pend_[k].len, .03f); }
}

// (v452) the synth screen's voice row (web 105 melVoice, v272): mono / legato play one note at a time and cut the last one (6 ms),
// a glide comes from the track's last note (legato: only when the notes touch; the glide knob sets the time). Before every note.
void MelodicTrack::voiceMode(Pending& p, double t) {
    vmOn_ = vmM > 0 || vmGl > 0; vgl_.on = false; if (!vmOn_) return;
    const bool has = vms_.n >= 0, touch = has && t < vms_.end + .012 && t >= vms_.t;
    const bool g = has && t > vms_.t && (vmM == 2 ? touch : t - vms_.t < 4);
    const float time = vmGl > 0 ? .006f + vmGl * vmGl * 1.4f : vmM == 2 ? .045f : 0.f;
    if (g && time > 0 && vms_.n != p.note) { vgl_.on = true; vgl_.iv = (float)(vms_.n - p.note); vgl_.time = time; }
    if (vmM > 0) {
        if (has && vms_.graph >= 0 && g_[vms_.graph].active()) g_[vms_.graph].release(t, .006f, t + .06);   // the last note is cut
        p.n = 1; p.iv[0] = 0;   // one note: a chord's voicing collapses to the note (web VMONO)
    }
}
// glideOsc(): slide the parameter through the chain of tied notes
void MelodicTrack::glide(Param& prm, float f0, double t) {
    if (vgl_.on && f0 > 0) { prm.setValueAtTime(f0 * std::exp2(vgl_.iv / 12.f), t); prm.exponentialRampToValueAtTime(f0, t + vgl_.time); }   // (v452) the voice row's glide, before any glide drawn in the notes
    if (!gl_ || gl_->n == 0) return; float last = f0;
    for (int i = 0; i < gl_->n; ++i) { const double tt = t + gl_->at[i] * gl_->sd; const float f = f0 * std::exp2((gl_->note[i] - gl_->n0) / 12.f);
        prm.setValueAtTime(last, std::max(t + .002, tt - gl_->gt)); prm.exponentialRampToValueAtTime(f, tt); last = f; }
}

int MelodicTrack::newGraph(double t) {
    int slot = -1; uint32_t oa = UINT32_MAX;
    for (int i = 0; i < kGraphs; ++i) { if (!g_[i].active()) { slot = i; break; } if (age_[i] < oa) { oa = age_[i]; slot = i; } }
    g_[slot].reset(sr_); age_[slot] = ++ages_; live_[slot] = Live{}; liveNote_[slot] = -1; lastGraph_ = slot; (void)t;
    return slot;
}

void MelodicTrack::killLast(Last& L, double t, float tau) {
    if (!L.has || L.graph < 0 || L.gnode < 0 || age_[L.graph] != L.age || !g_[L.graph].active() || !(t > L.t)) return;
    Param& p = g_[L.graph].param(L.gnode, P0); p.cancelAndHold(t); p.setTargetAtTime(.0001f, t, tau);
}

float MelodicTrack::liveCents(const Live& L) const {
    const EngineParams& E = *params; const float tone = sound.tone;
    switch (L.kind) {
        case L_ANALOG: return 8786.f * analog->cut + 1200.f * std::log2(.55f + tone * .9f);
        case L_ACID: return 1200.f * std::log2(acidHz(E.acid.cut) * (.6f + tone * .8f));
        case L_SH101: return 1200.f * (9.8f * E.sh101.cut + std::log2(.6f + tone * .8f));
        case L_MINI: return 1200.f * (9.6f * E.mini.cut + std::log2(.6f + tone * .8f));
        case L_FM: return 1200.f * std::log2((1200.f + E.fm.bright * 12000.f) * (.6f + tone * .8f));
        case L_SUPER: return 1200.f * std::log2((400.f + E.super_.bright * 7000.f) * (.6f + tone * .8f));
        case L_SUB: return 1200.f * std::log2(150.f + E.sub.tone * E.sub.tone * 6000.f);
        case L_PLUCK: return 1200.f * std::log2(2000.f + tone * 12000.f) + 3600.f * E.pluck.bright;   // the string's own brightness is set when it is plucked; on a sounding note the knob moves the voice's lowpass instead (three octaves over the knob)
        case L_STRAK: return 1200.f * std::log2(std::min(17000.f, (700.f + E.strak.bright * E.strak.bright * 8000.f) * (.6f + tone * .8f)));
        case L_GRIME: return 10800.f * E.grime.cut;
    }
    return 0;
}
// (v399) the same with the cutoff-like knob (cut / bright) set to x
float MelodicTrack::liveCentsAt(const Live& L, float x) const {
    const float tone = sound.tone;
    switch (L.kind) {
        case L_ANALOG: return 8786.f * x + 1200.f * std::log2(.55f + tone * .9f);
        case L_ACID: return 1200.f * std::log2(acidHz(x) * (.6f + tone * .8f));
        case L_SH101: return 1200.f * (9.8f * x + std::log2(.6f + tone * .8f));
        case L_MINI: return 1200.f * (9.6f * x + std::log2(.6f + tone * .8f));
        case L_FM: return 1200.f * std::log2((1200.f + x * 12000.f) * (.6f + tone * .8f));
        case L_SUPER: return 1200.f * std::log2((400.f + x * 7000.f) * (.6f + tone * .8f));
        case L_SUB: return 1200.f * std::log2(150.f + x * x * 6000.f);
        case L_PLUCK: return 1200.f * std::log2(2000.f + tone * 12000.f) + 3600.f * x;
        case L_STRAK: return 1200.f * std::log2(std::min(17000.f, (700.f + x * x * 8000.f) * (.6f + tone * .8f)));
        case L_GRIME: return 10800.f * x;
    }
    return 0;
}
float MelodicTrack::liveQ(const Live& L) const {
    const EngineParams& E = *params;
    switch (L.kind) {
        case L_ANALOG: return .5f + analog->res * 16.f;
        case L_ACID: return (.7f + std::pow(E.acid.res, 1.15f) * 30.f) * (L.acc ? 1.f + E.acid.acc * .35f : 1.f);
        case L_SH101: return .6f + std::pow(E.sh101.res, 1.25f) * 19.f;
        case L_MINI: return .6f + std::pow(E.mini.emph, 1.3f) * 18.f;
        case L_GRIME: return .5f + E.grime.res * 15.f;
    }
    return 1;
}
// (v398) the knob values and how many cents one unit of cutoff is, per engine (liveCents is linear in the cutoff)
float MelodicTrack::liveCut(const Live& L) const { const EngineParams& E = *params; switch (L.kind) { case L_ANALOG: return analog->cut; case L_ACID: return E.acid.cut; case L_SH101: return E.sh101.cut; case L_MINI: return E.mini.cut; case L_SUB: return E.sub.tone; case L_PLUCK: return E.pluck.bright; case L_STRAK: return E.strak.bright; case L_GRIME: return E.grime.cut; case L_FM: return E.fm.bright; case L_SUPER: return E.super_.bright; } return 0; }
// (v500) Sub and Grime: no rows followed inside the note here (the page follows none for Sub's tone, and Grime's cutoff rows are curves in the note already)
static inline const char* liveCutKey(int kind) { return kind == L_SUB || kind == L_GRIME ? "" : kind == L_FM || kind == L_SUPER || kind == L_PLUCK || kind == L_STRAK ? "bright" : "cut"; }
static inline const char* liveResKey(int kind) { return kind == L_MINI ? "emph" : (kind >= L_FM ? "" : "res"); }
float MelodicTrack::liveRes(const Live& L) const { const EngineParams& E = *params; switch (L.kind) { case L_ANALOG: return analog->res; case L_ACID: return E.acid.res; case L_SH101: return E.sh101.res; case L_MINI: return E.mini.emph; case L_GRIME: return E.grime.res; } return 0; }
float MelodicTrack::liveQAt(const Live& L, float r) const {
    const EngineParams& E = *params;
    switch (L.kind) {
        case L_ANALOG: return .5f + r * 16.f;
        case L_ACID: return (.7f + std::pow(r, 1.15f) * 30.f) * (L.acc ? 1.f + E.acid.acc * .35f : 1.f);
        case L_SH101: return .6f + std::pow(r, 1.25f) * 19.f;
        case L_MINI: return .6f + std::pow(r, 1.3f) * 18.f;
        case L_GRIME: return .5f + r * 15.f;
    }
    return 1;
}
// the sum of the rows that modulate knob k at time T for the note in L (in knob units), 0 if none; *mx = the knob's range
float MelodicTrack::modSum(const char* k, double T, const Live& L, float* mx) const {
    if (!mod) return 0; const ModSet& M = *mod; float s = 0; *mx = 0;
    for (int i = 0; i < M.nrows; ++i) { const ModSet::Row& R = M.rows[i]; if (!R.amt || R.x != ModSet::XNONE || R.pitch || std::strcmp(R.dst, k)) continue; s += R.amt * modSrc(R.src, T, L.mt0, L.ml, L.mv, L.mr) * R.max; *mx = R.max; }
    return s;
}
// cutoff / resonance moves bend notes that are already sounding (like liveReg/liveTick in the web version)
void MelodicTrack::updateLive() {
    // (v500) the efter chain follows its knobs under a sounding note: a voice that has the chain slides to the new values, and a voice
    // that started without one (every knob was at rest then) gets it the moment a knob leaves rest – without its rows, which belong to
    // a note's start. Before, the filter after the engine only reached the next note.
    if (mod) { const ModSet& M = *mod;
        for (int i = 0; i < kGraphs; ++i) { if (!g_[i].active()) continue; ModVoice& V = mv_[i];
            if (V.on) { if (now_ < V.end) modKnobs(V, M, true); }
            else if (M.xOn) { V.on = true; V.drvOn = false; V.t0 = now_; V.dur = 1; V.end = 1e30; V.n = 2; for (bool& h : V.has) h = false; V.cnt = 0; V.dirty = false; V.iq = 1; V.pp = 0; V.pgl = V.pgr = 1;
                for (auto& zc : V.z) zc[0] = zc[1] = 0; V.base = 20000; V.q0 = .5f; V.pre0 = 1; V.post = 1; V.pan0 = 0; V.amp0 = 1; V.dk = 0; modKnobs(V, M, true); } } }
    for (int i = 0; i < kGraphs; ++i) {
        Live& L = live_[i]; if (L.kind < 0 || !g_[i].active()) continue;
        float d = liveCents(L) - L.c0;
        // (v398) modulation on the engine's cutoff / resonance moves inside the note (as the page: the knob + the rows now, held in 0..range)
        float rq = -1;
        if (L.md && mod) {
            const double T = now_ + .03; float mx = 0; const float s = modSum(liveCutKey(L.kind), T, L, &mx);
            if (mx > 0) { const float b = liveCut(L); d += liveCentsAt(L, clampf(b + s, 0.f, mx)) - liveCentsAt(L, b) - L.off0; }
            const char* rk = liveResKey(L.kind); float rx = 0; const float sr = *rk ? modSum(rk, T, L, &rx) : 0.f;
            if (rx > 0) rq = liveQAt(L, clampf(liveRes(L) + sr, 0.f, rx));
        }
        if (std::fabs(d - L.lc) > 1.5f) { L.lc = d; for (int k = 0; k < L.nf; ++k) g_[i].setLiveDetune(L.f[k], clampf(d, -9600.f, 9600.f)); }
        if (L.q >= 0) { if (rq >= 0) { if (std::fabs(rq - L.lq) > .005f) { L.lq = rq; g_[i].setLiveQ(L.q, rq); } }
            else { const float q = liveQ(L); if (std::fabs(q - L.q0) > .01f && std::fabs(q - L.lq) > .005f) { L.lq = q; if (L.kind == L_GRIME) g_[i].param(L.q, P1).setDefault(q);   /* Grime's reso can carry a modulation curve: move the knob's own value under it */ else g_[i].setLiveQ(L.q, q); } } }
    }
}

void MelodicTrack::process(float* L, float* R, int frames) {
    updateLive();
    const double dt = 1.0 / sr_;
    for (int i = 0; i < frames; ++i) {
        const double t = now_ + i * dt;
        for (int k = 0; k < nPend_; ++k) if (pend_[k].off == i) { gl_ = pend_[k].gl.n ? &pend_[k].gl : nullptr; voiceMode(pend_[k], t); if (mod && (mod->rowsAny || mod->xOn)) modBuild(pend_[k].vel, pend_[k].note, pend_[k].len, pend_[k].iv, pend_[k].n, t);   // web: modulation wraps melVoice
            else { build(pend_[k].vel, pend_[k].note, pend_[k].len, pend_[k].iv, pend_[k].n, t); mv_[lastGraph_].on = false; } gl_ = nullptr; if (pend_[k].live && lastGraph_ >= 0) liveNote_[lastGraph_] = pend_[k].note;
            if (vmOn_) { vms_.t = t; vms_.end = t + (pend_[k].len > 0 ? pend_[k].len : .2f); vms_.n = pend_[k].note; vms_.graph = lastGraph_; } vgl_.on = false; }
        float l = 0, r = 0;
        if (swPend_ == i) { swC_ = swPc_; swS_ = swPs_; swTau_ = swPt_; swT0_ = t; swPend_ = -1; }   // (v528) motion: a note's own pitch and sweep
        float mc = swC_; if (swS_ != 0.f) { const float sv = swS_ * (float)std::exp(-(t - swT0_) / swTau_); if (std::fabs(sv) < .3f) swS_ = 0.f; else mc += sv; }
        if (bendC != 0.f || vibC != 0.f || mc != 0.f || prLast_ != 1.f) {   // (v520) pitch wheel and vibrato: one ratio for every voice this frame
            const float pr = (bendC != 0.f || vibC != 0.f || mc != 0.f) ? std::exp2((bendC + mc + vibC * std::sin(6.2831853 * 5.5 * t)) * (1.f / 1200.f)) : 1.f;
            for (int gi = 0; gi < kGraphs; ++gi) g_[gi].pitchRatio(pr); prLast_ = pr; }
        for (int gi = 0; gi < kGraphs; ++gi) { Graph& g = g_[gi]; if (!g.active()) continue;
            if (!mv_[gi].on) { g.tick(t, l, r); continue; }
            float gl = 0, gr = 0; g.tick(t, gl, gr); modTick(mv_[gi], t, gl, gr); l += gl; r += gr; }
        L[i] += l; R[i] += r;
    }
    nPend_ = 0; now_ += frames * dt; if (swPend_ >= 0) swPend_ = std::max(0, swPend_ - frames);
}

// ============================================================================ voices
// (v504) the amp envelope every engine shares (web 105 ampEnv): up to lvl in A (a line), down to lvl × S with a time constant of D / 3,
// and from the note's end te (never before the attack is done) to silence with R / 4. Returns when it is silent enough to stop.
static double ampEnv(Param& g, double t, double te, float lvl, float A, float D, float S, float R) {
    const double ta = t + A, tr = std::max(te, ta);
    g.setValueAtTime(.0001f, t); g.linearRampToValueAtTime(lvl, ta); g.setTargetAtTime(std::max(.0001f, lvl * S), ta, D / 3); g.setTargetAtTime(.0001f, tr, R / 4);
    return tr + R * 1.6 + .05;
}

void MelodicTrack::build(float v, int note, float len, const int* vc, int nvc, double t) {
    const EngineParams& EP = *params; const TrackSound& p = sound;
    const int gi = newGraph(t); Graph& G = g_[gi]; Live& LV = live_[gi];

    switch (engine) {
    // ------------------------------------------------------------------ Analog (synthVoice)
    case Eng::Analog: {
        const AnalogP& sy = *analog; const bool sub = bass_;
        const float gate = std::max(.06f, len * (.6f + p.decay * 3.4f)), a = sy.a, d = sy.d, s = sy.s, r = sy.r;
        const float base = std::min(16000.f, 70.f * std::pow(160.f, sy.cut) * (.55f + p.tone * .9f)), peak = std::min(18000.f, base * (1 + sy.env * 7) * (.7f + v * .3f));
        const int f = G.biquad(BQ_LP, base, .5f + sy.res * 16.f), g = G.gain(1);
        Param& ff = G.param(f, P0); ff.setValueAtTime(base, t); ff.linearRampToValueAtTime(peak, t + a); ff.setTargetAtTime(base + (peak - base) * s * .5f, t + a, std::max(.01f, d / 3));
        const float lvl = v * (sub ? .5f : .42f) / std::sqrt((float)nvc); const double te = t + std::max(gate, a + .01f), end = te + r + .2;
        Param& gg = G.param(g, P0); gg.setValueAtTime(.0001f, t); gg.linearRampToValueAtTime(lvl, t + a); gg.setTargetAtTime(lvl * std::max(.001f, s), t + a, std::max(.01f, d / 3));
        gg.setTargetAtTime(.0001f, te, std::max(.01f, r / 4)); ff.setTargetAtTime(base, te, std::max(.01f, r / 4));
        for (int k = 0; k < nvc; ++k) {
            const float fr = 440.f * std::exp2((note + vc[k] - 69 + p.tune) / 12.f);
            static const float kDet2[2] = {-7.f, 7.f}, kDet1[1] = {0.f};
            const float* dets = sub ? kDet1 : kDet2; const int nd = sub ? 1 : 2;
            for (int di = 0; di < nd; ++di) { const float dtn = dets[di];
                const int o = G.osc(builtinWave(sy.wave), fr, t, end), og = G.gain(sub ? 1.f : (k == 0 ? .9f : .55f) / (1 + k * .2f));
                G.param(o, P1).setDefault(dtn); glide(G.param(o, P0), fr, t); G.connect(o, og); G.connect(og, f);
            }
        }
        if (sub) { const float f2 = 440.f * std::exp2((note - 81 + p.tune) / 12.f); const int o2 = G.osc(W_SQUARE, f2, t, end), g2 = G.gain(sy.wave == 0 ? .15f : .35f); glide(G.param(o2, P0), f2, t); G.connect(o2, g2); G.connect(g2, f); }
        G.connect(f, g); G.toOut(g); G.finalize(end + .05);
        LV.kind = L_ANALOG; LV.nf = 1; LV.f[0] = (int16_t)f; LV.q = (int16_t)f; LV.c0 = liveCents(LV); LV.q0 = liveQ(LV);
        break; }

    // ------------------------------------------------------------------ Acid (acidVoice)
    case Eng::Acid: {
        const AcidP& E = EP.acid; const float fr = hz(note + p.tune); const bool acc = v >= .95f;
        const int o = G.osc(E.wave == 1 ? W_SQUARE : W_SAW, fr, t, 0);
        Param& of = G.param(o, P0); of.setDefault(440.f);
        if (E.slide && acidLast_.has && t > acidLast_.t && t - acidLast_.t < len * 1.6) { of.setValueAtTime(acidLast_.f, t); of.exponentialRampToValueAtTime(fr, t + .02 + E.st * .28); }
        else of.setValueAtTime(fr, t);
        acidLast_.has = true; acidLast_.t = t; acidLast_.f = fr; glide(of, fr, t);
        const float ny = sr_ * .45f; const bool open = E.cut > .97f; const float rs = std::pow(E.res, 1.15f);
        const float base = std::min(ny, acidHz(E.cut) * (.6f + p.tone * .8f)), peak = std::min(ny, base * (1 + E.env * (acc ? 1 + E.acc : 1) * 14)), dec = (.06f + E.dec * .9f) * (acc ? .7f : 1.f);
        const int f1 = G.biquad(BQ_LP, 350, .55f), f = G.biquad(BQ_LP, 350, 1);
        const float q = .7f + rs * 30.f; G.param(f, P1).setValueAtTime(acc ? q * (1 + E.acc * .35f) : q, t);
        const int dc = G.biquad(BQ_HP, 28, .6f);
        for (int n : {f1, f}) { Param& pf = G.param(n, P0); pf.setValueAtTime(peak, t); pf.setTargetAtTime(base, t + .003, dec / 3); }
        if (open) { Param& pf = G.param(f1, P0); pf.reset(350); pf.setValueAtTime(ny, t); }
        const int sh = G.shaper(C_DIST, E.drive, 4);
        const int dt = G.biquad(BQ_LP, std::min(ny, 2200.f * std::exp2(E.dtone * 3.2f) * (1 + (1 - E.drive) * 1.5f)), .5f);
        const int g = G.gain(1); const float gate = std::max(.05f, len * (.5f + p.decay * 2.2f)), lvl = v * (acc ? .75f + E.acc * .35f : .65f) / (1 + rs * 1.5f) / (1 + E.drive * .9f);
        const double aEnd = ampEnv(G.param(g, P0), t, t + gate, lvl, adsrA(E.aA), adsrT(E.aD), E.aS, adsrT(E.aR));   // (v504) attack · decay · sustain · release
        G.setStop(o, aEnd);
        G.connect(o, f1); G.connect(f1, f); G.connect(f, sh); G.connect(sh, dt); G.connect(dt, dc); G.connect(dc, g); G.toOut(g);
        G.finalize(aEnd + .02);
        LV.kind = L_ACID; LV.acc = acc; if (open) { LV.nf = 1; LV.f[0] = (int16_t)f; } else { LV.nf = 2; LV.f[0] = (int16_t)f1; LV.f[1] = (int16_t)f; }
        LV.q = (int16_t)f; LV.c0 = liveCents(LV); LV.q0 = liveQ(LV);
        break; }

    // ------------------------------------------------------------------ Sub 808 (subVoice)
    case Eng::Sub: {
        const SubP& E = EP.sub; const float fr = hz(note - 12 + p.tune);
        const bool gl = E.glide > 0 && subLast_.has && t > subLast_.t && t - subLast_.t < len * 3;
        killLast(subLast_, t, .012f);
        const int o = G.osc(W_SINE, fr, t, 0); Param& of = G.param(o, P0); of.setDefault(440.f);
        of.setValueAtTime(gl ? subLast_.f : fr * std::exp2(E.punch * 2), t); of.exponentialRampToValueAtTime(fr, t + (gl ? .02 + E.glide * .25 : .03 + E.punch * .06)); glide(of, fr, t);
        const int sh = G.shaper(C_DRIVE, E.drive, 1), lp = G.biquad(BQ_LP, 150 + E.tone * E.tone * 6000, 1);
        LV.kind = L_SUB; LV.nf = 1; LV.f[0] = (int16_t)lp; LV.q = -1; LV.c0 = liveCents(LV); LV.q0 = 0;   // (v500) the tone knob bends a sounding note
        const int g = G.gain(1); const float dec = .1f + E.decay * 2.5f, lvl = v * .32f, sA = adsrA(E.att);
        // (v504) attack · decay · sustain · release: with sustain at 0 it is the 808 that dies away by itself, with sustain it holds under the key
        const double eEnd = ampEnv(G.param(g, P0), t, t + std::max(.05f, len), lvl, sA, dec, E.sus, adsrT(E.rel));
        const double stop = E.sus < .01f ? std::min(eEnd, t + sA + dec * 1.7 + .1) : eEnd; G.setStop(o, stop);
        G.connect(o, sh); G.connect(sh, lp); G.connect(lp, g); G.toOut(g);
        if (E.click > 0) {
            const int n = G.noise(t, t + .02 + .05, rng_.uni() * .4f), nf = G.biquad(BQ_HP, 1800, 1), ng = G.gain(1);
            Param& pg = G.param(ng, P0); pg.setValueAtTime(.0001f, t); pg.linearRampToValueAtTime(v * E.click * .3f, t + .001); pg.exponentialRampToValueAtTime(.0001f, t + .013);
            G.connect(n, nf); G.connect(nf, ng); G.toOut(ng);
        }
        G.finalize(stop + .02);
        subLast_.has = true; subLast_.t = t; subLast_.f = fr; subLast_.graph = gi; subLast_.gnode = g; subLast_.age = age_[gi];
        break; }

    // ------------------------------------------------------------------ FM Glass (fmVoice)
    case Eng::FM: {
        const FMP& E = EP.fm; const float r = FM_R[std::min(6, std::max(0, (int)std::lround(E.ratio)))], dec = .2f + E.decay * 2.5f, rel = .05f + E.rel * 1.5f;
        const double te = t + std::max(.05f, len * (.6f + p.decay * 4));
        const int lp = G.biquad(BQ_LP, (1200 + E.bright * 12000) * (.6f + p.tone * .8f), .3f); G.toOut(lp);
        LV.kind = L_FM; LV.nf = 1; LV.f[0] = (int16_t)lp; LV.q = -1; LV.c0 = liveCents(LV); LV.q0 = 0;   // (v399) bright / tone bend a sounding note (web liveReg)
        const double end = te + rel + .25;
        for (int k = 0; k < nvc; ++k) {
            const float fr = hz(note + vc[k] + p.tune), I = E.index * 10 * fr * (.6f + v * .4f);
            const int c = G.osc(W_SINE, fr, t, end), m = G.osc(W_SINE, fr * r, t, end), mg = G.gain(1), g = G.gain(1);
            Param& pm = G.param(mg, P0); pm.setValueAtTime(I, t); pm.setTargetAtTime(I * .12f, t, dec / 2.5f);
            glide(G.param(c, P0), fr, t); glide(G.param(m, P0), fr * r, t);
            G.connect(m, mg); G.connectParam(mg, c, P0);
            if (E.bell > 0) { const int b = G.osc(W_SINE, fr * 14, t, t + .4), bg = G.gain(1); Param& pb = G.param(bg, P0); pb.setValueAtTime(fr * E.bell * 6, t); pb.setTargetAtTime(0, t, .04f);
                              G.connect(b, bg); G.connectParam(bg, c, P0); }
            const float lvl = v * .4f / std::sqrt((float)nvc) * (k ? .8f : 1.f);
            ampEnv(G.param(g, P0), t, te, lvl, adsrA(E.att), dec, E.sus, rel);   // (v504) attack and sustain are knobs now (they were 3 ms and 25 %)
            G.connect(c, g); G.connect(g, lp);
        }
        G.finalize(end + .05);
        break; }

    // ------------------------------------------------------------------ Pluck (pluckVoice + ksBuf)
    case Eng::Pluck: {
        const PluckP& E = EP.pluck;
        const int sh = G.shaper(C_DRIVE, E.drive * .6f, 1), lp = G.biquad(BQ_LP, 2000 + p.tone * 12000, 1); G.connect(sh, lp); G.toOut(lp);
        LV.kind = L_PLUCK; LV.nf = 1; LV.f[0] = (int16_t)lp; LV.q = -1; LV.c0 = liveCents(LV); LV.q0 = 0;   // (v500) bright / tone bend a sounding note
        double end = t;
        for (int k = 0; k < nvc; ++k) {
            const double st = t + k * .012 * E.width;
            const int src = G.karplus(hz(note + vc[k] + p.tune), E.damp, E.bright, E.body, E.len, st, rng_.s ^ (uint32_t)(k * 7919 + note)); rng_.next();
            glide(G.param(src, P0), 1.f, t);
            const int g = G.gain(v * .42f / std::sqrt((float)nvc));
            // (v504) attack (a soft start) and release (after the note's end; at full it rings out as before). A string cannot be held: no sustain.
            { const float pl = v * .42f / std::sqrt((float)nvc), pA = adsrA(E.att); Param& pg = G.param(g, P0); if (pA > .0015f) { pg.setValueAtTime(.0001f, st); pg.linearRampToValueAtTime(pl, st + pA); }
              pg.setTargetAtTime(.0001f, std::max(t + std::max(.05f, len), st + pA), adsrT(E.rel) / 4); }
            const float pn = nvc > 1 ? (((float)k / (nvc - 1)) * 2 - 1) * E.width * .7f : (rng_.uni() * 2 - 1) * E.width * .25f;
            const int pnode = G.pan(pn); G.connect(src, g); G.connect(g, pnode); G.connect(pnode, sh);
            end = std::max(end, st + .4 + E.len * 2.6);
        }
        G.finalize(end + .05);
        break; }

    // ------------------------------------------------------------------ Super Pad (superVoice)
    case Eng::Super: {
        const SuperP& E = EP.super_; const float att = .01f + E.attack * 1.5f, rel = (.1f + E.release * 3) * (.45f + p.decay * .7f);   // as the page today
        const double te = t + std::max(att + .05f, len * (.92f + p.decay * .12f)), end = te + rel + .3;
        const int lp = G.biquad(BQ_LP, (400 + E.bright * 7000) * (.6f + p.tone * .8f), .6f), hs = G.biquad(BQ_HS, 6000, 1, E.air * 12), g = G.gain(1);
        LV.kind = L_SUPER; LV.nf = 1; LV.f[0] = (int16_t)lp; LV.q = -1; LV.c0 = liveCents(LV); LV.q0 = 0;   // (v399) as FM
        const float lvl = v * .62f / std::sqrt((float)nvc);
        ampEnv(G.param(g, P0), t, te, lvl, att, adsrT(E.decay), E.sustain, rel);   // (v504) decay and sustain are knobs now (they were 0.9 s and 80 %)
        G.connect(lp, hs); G.connect(hs, g); G.toOut(g);
        for (int k = 0; k < nvc; ++k) {
            const float fr = hz(note + vc[k] + p.tune);
            for (float dd : {-1.f, -.66f, -.33f, 0.f, .33f, .66f, 1.f}) {
                const int o = G.osc(W_SAW, fr, t, end), og = G.gain(dd == 0 ? .22f : .14f), pn = G.pan(dd * E.width);
                G.param(o, P1).setDefault(dd * E.detune * 40 + (rng_.uni() - .5f) * 3); glide(G.param(o, P0), fr, t);
                G.connect(o, og); G.connect(og, pn); G.connect(pn, lp);
            }
        }
        G.finalize(end + .05);
        break; }

    // ------------------------------------------------------------------ Stråk (strakVoice, web 105s): the same graph, node for node
    case Eng::Strak: {
        const StrakP& E = EP.strak; const float att = .04f + E.attack * E.attack * 2.5f, rel = .15f + E.release * E.release * 5;
        const double te = t + std::max(att, len), end = te + rel * 1.6 + .2;
        const int inp = G.gain(1), dry = G.gain(1 - E.ens * .4f), sum = G.gain(1);
        G.connect(inp, dry); G.connect(dry, sum); G.toOut(sum);
        for (int i = 0; i < 3; ++i) {   // the ensemble: three short delays, each with a slow and a fast LFO, left · middle · right
            const int d = G.delay(.016f, .0062f + i * .0011f), g = G.gain(E.ens * .55f), pn = G.pan(i == 0 ? -.85f : i == 1 ? 0.f : .85f);
            const int l1 = G.osc(W_SINE, .53f + i * .09f, t, end), g1 = G.gain(.0017f), l2 = G.osc(W_SINE, 5.7f + i * .47f, t, end), g2 = G.gain(.00021f);
            G.connect(l1, g1); G.connectParam(g1, d, P0); G.connect(l2, g2); G.connectParam(g2, d, P0);
            G.connect(inp, d); G.connect(d, g); G.connect(g, pn); G.connect(pn, sum);
        }
        int lowest = vc[0]; for (int k = 1; k < nvc; ++k) lowest = std::min(lowest, vc[k]);
        const float lo = hz(note + lowest + p.tune), fc = std::min(17000.f, (700 + E.bright * E.bright * 8000) * (.6f + p.tone * .8f));
        const int mix = G.gain(1), hp = G.biquad(BQ_HP, std::min(130.f, lo * .7f), .6f), b1 = G.biquad(BQ_PK, 520, .9f, 2 + E.body * 4), b2 = G.biquad(BQ_PK, 2300, 1.1f, 1 + E.body * 3),
                  lp = G.biquad(BQ_LP, fc, .6f), g = G.gain(1);
        LV.kind = L_STRAK; LV.nf = 1; LV.f[0] = (int16_t)lp; LV.q = -1; LV.c0 = liveCents(LV); LV.q0 = 0;   // (v500) bright / tone bend a sounding note
        { Param& pf = G.param(lp, P0); pf.setValueAtTime(fc * .45f, t); pf.linearRampToValueAtTime(fc, t + att * 1.2); pf.setTargetAtTime(fc * .5f, std::max(te, t + att * 1.2), rel / 3); }
        const float lvl = v * .36f / std::sqrt((float)nvc);
        { Param& pg = G.param(g, P0); pg.setValueAtTime(0.f, t); pg.linearRampToValueAtTime(lvl, t + att); pg.setTargetAtTime(lvl * E.sustain, t + att, adsrT(E.decay) / 3);   /* (v504) decay · sustain */ pg.setTargetAtTime(0.f, te, rel / 3.5f); }
        const int vl = G.osc(W_SINE, 5.1f + rng_.uni() * .5f, t, end), vg = G.gain(0);
        { Param& pv = G.param(vg, P0); pv.setValueAtTime(0.f, t); pv.linearRampToValueAtTime(E.vib * 14, t + att + .6); }
        G.connect(vl, vg);
        for (int k = 0; k < nvc; ++k) {
            const float fr = hz(note + vc[k] + p.tune);
            for (int j = 0; j < 3; ++j) {
                const float dd = j == 0 ? -1.f : j == 1 ? 1.f : 0.f, mult = j == 2 ? 2.f : 1.f; if (j == 2 && E.oct < .02f) continue;
                const int o = G.osc(W_SAW, fr * mult, t, end), og = G.gain(j == 2 ? E.oct * .3f : .5f);
                G.param(o, P1).setDefault(dd * (5 + rng_.uni() * 4)); G.connectParam(vg, o, P1);
                G.connect(o, og); G.connect(og, mix);
            }
        }
        G.connect(mix, hp); G.connect(hp, b1); G.connect(b1, b2); G.connect(b2, lp); G.connect(lp, g); G.connect(g, inp);
        G.finalize(end + .05);
        break; }

    // ------------------------------------------------------------------ Chip (chipVoice)
    case Eng::Chip: {
        const ChipP& E = EP.chip; const float gate = std::max(.05f, len * (.55f + p.decay * 2.4f)), dec = .05f + E.dec * 1.4f, cA = adsrA(E.att), cR = adsrT(E.rel); const double end = t + gate + std::max(.15f, cR + .12f);
        const float base = note + 12 * E.oct + p.tune;
        float arp[6]; int na = 0;
        switch (E.arpm) { case 1: arp[0] = 0; arp[1] = 4; arp[2] = 7; na = 3; break; case 2: arp[0] = 0; arp[1] = 3; arp[2] = 7; na = 3; break; case 3: arp[0] = 0; arp[1] = 12; na = 2; break;
                          case 4: arp[0] = 0; na = 1; break; default: if (nvc > 1) { for (int i = 0; i < nvc && i < 6; ++i) arp[i] = (float)vc[i]; na = std::min(nvc, 6); } else { arp[0] = 0; na = 1; } }
        const WaveId w = E.duty == 3 ? W_TRI : (E.duty == 0 ? W_CHIP_125 : E.duty == 2 ? W_CHIP_50 : W_CHIP_25);
        const int o = G.osc(w, hz(base), t, end); G.param(o, P0).setDefault(440.f);
        const double stp = 1.0 / (10 + E.arp * 40);
        // the web loop schedules steps for tt < t+gate+.1; the last scheduled value then holds
        const double lastStep = t + std::floor((gate + .1 - 1e-9) / stp) * stp;
        if (na > 1) G.setArp(o, arp, na, base, t, stp, lastStep); else { G.param(o, P0).setValueAtTime(hz(base + arp[0]), t); glide(G.param(o, P0), hz(base), t); }
        if (E.vib > 0) { const int l = G.osc(W_SINE, 5.5f, t, end), lg = G.gain(0); Param& pl = G.param(lg, P0); pl.setValueAtTime(0, t); pl.linearRampToValueAtTime(E.vib * 30, t + .18);
                         G.connect(l, lg); G.connectParam(lg, o, P1); }
        const int q = G.shaper(C_CRUSH, (float)std::lround(8 - E.crush * 5), 1), g = G.gain(1);
        // the page's envelope: a step every ~30 ms (8..64 steps) along exp(-x/dec), floored at .25, as a stepped curve into the gain; then .25 and a 30 ms fade
        const float lvl = v * .42f; Param& pg = G.param(g, P0); pg.setDefault(0.f); pg.setValueAtTime(0.f, t);
        // (v502) the steps are spread over at most max(1.92 s, 2 × decay), not over the whole note: a key held for a long time (a live note is
        // long now) stretched the 64 steps so far apart that the decay knob did nothing under the finger. Notes up to 1.92 s are as before.
        { const float span = std::min(gate, std::max(1.92f, dec * 2)); const int steps = std::max(8, std::min(64, (int)std::ceil(span / .03f))); float* pts; const int c = G.curve(steps, t, span, t + gate, true, pts);
          // (v504) attack · decay · sustain · release, still in steps: the floor (it was 25 %) is the sustain knob, a slow attack climbs in steps,
          // and the note's end fades over the release (it was 30 ms)
          auto at = [&](float x) { return lvl * std::max(E.sus, std::exp(-x / dec)) * (cA > .0015f ? std::min(1.f, x / cA) : 1.f); };
          if (c >= 0) { for (int i = 0; i < steps; ++i) pts[i] = at(span * i / steps); G.connectParam(c, g, P0); }
          else pg.setValueAtTime(lvl, t);
          pg.setValueAtTime(at(std::min(gate, span)), t + gate); pg.linearRampToValueAtTime(0, t + gate + cR); }
        G.connect(o, q); G.connect(q, g); G.toOut(g); G.finalize(end + .02);
        break; }

    // ------------------------------------------------------------------ SH-101 (sh101Voice)
    case Eng::SH101: {
        const SH101P& E = EP.sh101; const int octs[4] = {-1, 0, 1, 2}; const int oct = octs[std::min(3, std::max(0, E.range))];
        const float fr = hz(note + p.tune + 12 * oct), gate = std::max(.04f, len * (.55f + p.decay * 2.4f));
        const float aA = shT(E.A, 4), aD = shT(E.D, 10), aR = shT(E.R, 10); const double end = t + gate + aR * 5 + .15; const bool acc = v >= .95f;
        const Last& last = shLast_;
        const bool legato = last.has && t > last.t && t - last.t < (last.gate > 0 ? last.gate : len) + .01;
        const bool glOn = E.portaMode == 1 || (E.portaMode == 2 && legato); const float gt = .004f + E.porta * E.porta * 1.6f;
        killLast(shLast_, t, .006f);
        auto setF = [&](Param& prm, float m) { if (glOn && last.has && E.porta > .01f) { prm.setValueAtTime(last.f * m, t); prm.exponentialRampToValueAtTime(fr * m, t + gt); } else prm.setValueAtTime(fr * m, t); glide(prm, fr * m, t); };
        // LFO (shLfo)
        const float rate = .1f * std::exp2(E.lfoR * 7.2f); int lfo;
        if (E.lfoW == 2) lfo = G.sampleHold(rate, t, end, rng_.s ^ 0x5151u);
        else if (E.lfoW == 3) lfo = G.noise(t, end, 0);
        else lfo = G.osc(E.lfoW == 1 ? W_SQUARE : W_TRI, rate, t, end);
        rng_.next();
        const int mix = G.gain(1);
        // VCO: saw + variable pulse (saw minus delayed saw)
        const int saw = G.osc(W_SAW, fr, t, end), ps = G.osc(W_SAW, fr, t, end), dl = G.delay(.2f, 0), inv = G.gain(-1), pg = G.gain(1), sg = G.gain(E.saw * .5f);
        G.param(saw, P0).setDefault(440.f); G.param(ps, P0).setDefault(440.f); setF(G.param(saw, P0), 1); setF(G.param(ps, P0), 1);
        G.connect(ps, pg); G.connect(ps, dl); G.connect(dl, inv); G.connect(inv, pg);
        const float w0 = E.pwmSrc == 1 ? .5f + E.pw * .45f : .5f; Param& pd = G.param(dl, P0); pd.setValueAtTime(w0 / fr, t);
        if (E.pwmSrc == 0 && E.pw > .01f) { const int lg = G.gain(E.pw * .42f / fr); G.connect(lfo, lg); G.connectParam(lg, dl, P0); }
        if (E.pwmSrc == 2 && E.pw > .01f) { pd.linearRampToValueAtTime((.5f + E.pw * .45f) / fr, t + aA); pd.setTargetAtTime((.5f + E.pw * .45f * E.S) / fr, t + aA, aD / 3); pd.setTargetAtTime(.5f / fr, t + gate, aR / 3); }
        G.param(pg, P0).setDefault(E.pulse * .44f); G.connect(saw, sg); G.connect(sg, mix); G.connect(pg, mix);
        // sub: -1 oct square, -2 oct square, -2 oct 25 % pulse
        const int sub = G.osc(E.subMode == 2 ? W_CHIP_25 : W_SQUARE, fr, t, end), ub = G.gain(E.sub * .45f);
        G.param(sub, P0).setDefault(440.f); setF(G.param(sub, P0), E.subMode == 0 ? .5f : .25f); G.connect(sub, ub); G.connect(ub, mix);
        if (E.noise > .01f) { const int n = G.noise(t, end, rng_.uni() * 1.5f), ng = G.gain(E.noise * .35f); G.connect(n, ng); G.connect(ng, mix); }
        if (E.vcoMod > .01f) { const int vg = G.gain(E.vcoMod * E.vcoMod * 700); G.connect(lfo, vg); for (int oo : {saw, ps, sub}) G.connectParam(vg, oo, P1); }
        // VCF: 24 dB, env, LFO mod, keyboard follow
        const int f1 = G.biquad(BQ_LP, 350, .55f), f2 = G.biquad(BQ_LP, 350, .6f + std::pow(E.res, 1.25f) * 19);
        const float kt = std::exp2((note - 60) / 12.f * E.kybd), base = std::min(18000.f, 22 * std::exp2(E.cut * 9.8f) * kt * (.6f + p.tone * .8f)), oc = E.env * 7 * (acc ? 1.25f : 1.f);
        const float peak = std::min(19000.f, base * std::exp2(oc)), sus = std::min(19000.f, base * std::exp2(oc * E.S));
        for (int f : {f1, f2}) { Param& pf = G.param(f, P0); pf.setValueAtTime(base, t); pf.linearRampToValueAtTime(peak, t + std::max(.003f, aA)); pf.setTargetAtTime(sus, t + std::max(.003f, aA), aD / 3); /* (v383) the decay starts where the attack ends (web 106) */ pf.setTargetAtTime(base, t + gate, aR / 3); }
        if (E.vcfMod > .01f) { const int fm = G.gain(E.vcfMod * E.vcfMod * base * 3); G.connect(lfo, fm); G.connectParam(fm, f1, P0); G.connectParam(fm, f2, P0); }
        // VCA: envelope or gate
        const int g = G.gain(1); const float lvl = v * (acc ? .66f : .54f) / (1 + E.res * .8f) * (.4f + E.vol * .9f);
        Param& pgg = G.param(g, P0); pgg.setValueAtTime(.0001f, t);
        if (E.vcaMode == 1) { pgg.linearRampToValueAtTime(lvl, t + .003); pgg.setValueAtTime(lvl, t + gate); pgg.linearRampToValueAtTime(.0001f, t + gate + .006); }
        else { pgg.linearRampToValueAtTime(lvl, t + std::max(.003f, aA)); pgg.setTargetAtTime(std::max(.0001f, lvl * E.S), t + std::max(.003f, aA), aD / 3); pgg.setTargetAtTime(.0001f, t + std::max(gate, aA), aR / 3); }
        G.connect(mix, f1); G.connect(f1, f2); G.connect(f2, g); G.toOut(g); G.finalize(end + .02);
        shLast_.has = true; shLast_.t = t; shLast_.f = fr; shLast_.gate = gate; shLast_.graph = gi; shLast_.gnode = g; shLast_.age = age_[gi];
        LV.kind = L_SH101; LV.nf = 2; LV.f[0] = (int16_t)f1; LV.f[1] = (int16_t)f2; LV.q = (int16_t)f2; LV.c0 = liveCents(LV); LV.q0 = liveQ(LV);
        break; }

    // ------------------------------------------------------------------ Minimoog Model D (miniVoice)
    case Eng::Mini: {
        const MiniP& E = EP.mini; const float gate = std::max(.04f, len * (.6f + p.decay * 3));
        const float fA = shT(E.fA, 6), fD = shT(E.fD, 10), aA = shT(E.aA, 6), aD = shT(E.aD, 10), fR = E.decSw ? fD : .012f, aR = E.decSw ? aD : .012f;
        const double end = t + gate + std::max(aR, fR) * 5 + .15;
        Last& last = mgLast_;
        const bool gl = E.glideOn && E.glide > .01f && last.has && t > last.t && t - last.t < 4; const float gt = .004f + E.glide * E.glide * 2;
        killLast(mgLast_, t, .006f);
        const float key = note + p.tune; const int mix = G.gain(1);
        auto oscF = [&](int r, float fine, bool track) -> float {
            if (!track) return r == 0 ? .12f * std::exp2((fine + 7) / 2) : hz(48 + 12 * (r - 3) + fine);
            return r == 0 ? hz(key) / 256 * std::exp2(fine / 12) : hz(key + 12 * (r - 3) + fine); };
        if (gl) last.f0r = hz(last.key) / hz(key);
        auto mk = [&](int r, int w, float fine, float lvl, int on, const WaveId* waves, bool track) -> int {
            const float f = oscF(r, fine, track); const int o = G.osc(waves[std::min(5, std::max(0, w))], f, t, end), g = G.gain(on ? lvl * lvl * .36f : 0);
            Param& pf = G.param(o, P0); pf.setDefault(440.f);
            if (track && gl) { pf.setValueAtTime(oscF(r, fine, true) * last.f0r, t); pf.exponentialRampToValueAtTime(f, t + gt); } else pf.setValueAtTime(f, t);
            if (track) glide(pf, f, t);
            G.param(o, P1).setDefault((rng_.uni() - .5f) * 4); G.connect(o, g); G.connect(g, mix); return o; };
        const int O1 = mk(E.o1r, E.o1w, 0, E.m1, E.m1on, MG_W12, true), O2 = mk(E.o2r, E.o2w, E.o2f, E.m2, E.m2on, MG_W12, true);
        const int O3 = mk(E.o3r, E.o3w, E.o3f, E.m3, E.m3on, MG_W3, !E.o3lfo);
        int nzOut = -1;
        if ((E.mnon && E.mn > .01f) || E.modmix > .01f) {
            const int nz = G.noise(t, end, rng_.uni() * 1.5f); nzOut = nz;
            if (E.ncol) { const int pk = G.biquad(BQ_LP, 1200, .4f); G.connect(nz, pk); nzOut = pk; }
            if (E.mnon && E.mn > .01f) { const int ng = G.gain(E.mn * E.mn * .3f); G.connect(nzOut, ng); G.connect(ng, mix); }
        }
        // overload: hot mixer levels drive the ladder like the original
        const float hot = (E.m1on ? E.m1 : 0) + (E.m2on ? E.m2 : 0) + (E.m3on ? E.m3 : 0);
        const int pre = G.gain(1 + std::max(0.f, hot - 1.4f) * 1.6f), sh = G.shaper(C_DRIVE, std::min(.9f, .1f + std::max(0.f, hot - 1.2f) * .35f), 1);
        const int fs[3] = {G.biquad(BQ_LP, 350, .5f), G.biquad(BQ_LP, 350, .5f), G.biquad(BQ_LP, 350, .6f + std::pow(E.emph, 1.3f) * 18)};
        const float ktAmt = (E.kt1 ? 1.f / 3 : 0) + (E.kt2 ? 2.f / 3 : 0);
        const float base = std::min(18000.f, 30 * std::exp2(E.cut * 9.6f) * std::exp2((note - 60) / 12.f * ktAmt) * (.6f + p.tone * .8f));
        const float oc = E.contour * 7, peak = std::min(19000.f, base * std::exp2(oc)), sus = std::min(19000.f, base * std::exp2(oc * E.fS));
        for (int f : fs) { Param& pf = G.param(f, P0); pf.setValueAtTime(base, t); pf.linearRampToValueAtTime(peak, t + std::max(.004f, fA)); pf.setTargetAtTime(sus, t + std::max(.004f, fA), fD / 3); /* (v383) web 107 */ pf.setTargetAtTime(base, t + gate, fR / 3); }
        // modulation mix: osc 3 <-> noise -> osc pitch and/or filter
        if (E.modAmt > .01f && (E.oscMod || E.filtMod)) {
            const int mm = G.gain(1), a3 = G.gain(1 - E.modmix), an = G.gain(E.modmix);
            G.connect(O3, a3); G.connect(a3, mm); if (nzOut >= 0) { G.connect(nzOut, an); G.connect(an, mm); }
            const float a = E.modAmt * E.modAmt;
            if (E.oscMod) { const int og = G.gain(a * 1200); G.connect(mm, og); G.connectParam(og, O1, P1); G.connectParam(og, O2, P1); if (!E.o3lfo) G.connectParam(og, O3, P1); }
            if (E.filtMod) { const int fg = G.gain(a * base * 3); G.connect(mm, fg); for (int f : fs) G.connectParam(fg, f, P0); }
        }
        const int g = G.gain(1); const float lvl = v * .3f * (.4f + E.vol * .9f) / (1 + E.emph * .5f);
        Param& pg = G.param(g, P0); pg.setValueAtTime(.0001f, t); pg.linearRampToValueAtTime(lvl, t + std::max(.003f, aA)); pg.setTargetAtTime(std::max(.0001f, lvl * E.aS), t + std::max(.003f, aA), aD / 3);
        pg.setTargetAtTime(.0001f, t + std::max(gate, aA), aR / 3);
        G.connect(mix, pre); G.connect(pre, sh); G.connect(sh, fs[0]); G.connect(fs[0], fs[1]); G.connect(fs[1], fs[2]); G.connect(fs[2], g); G.toOut(g);
        G.finalize(end + .02);
        last.has = true; last.t = t; last.key = key; last.graph = gi; last.gnode = g; last.age = age_[gi]; last.f0r = 1;
        LV.kind = L_MINI; LV.nf = 3; for (int k = 0; k < 3; ++k) LV.f[k] = (int16_t)fs[k]; LV.q = (int16_t)fs[2]; LV.c0 = liveCents(LV); LV.q0 = liveQ(LV);
        break; }

    // ------------------------------------------------------------------ Grime (grimeVoice, web piece 154; without its modulation curves)
    case Eng::Grime: {
        const GrimeP& E = EP.grime; static const float GR_RATE[6] = {4, 2, 4.f / 3, 1, 2.f / 3, .5f}, GR_TR[5] = {16, 8, 4, 2, 1}, GR_RAT[7] = {0, .5f, 1, 1.5f, 2, 3, 4};
        static const float GR_F1[5] = {300, 430, 760, 520, 300}, GR_F2[5] = {800, 880, 1220, 1760, 2260};
        auto ri = [](float x) { return (int)std::floor(x + .5f); };   // JS Math.round
        const float fr = hz(note + 12.f * E.oct + p.tune), sd = 60.f / bpm / 4.f, L = std::max(.05f, len), gA = adsrA(E.aA), gR = adsrT(E.aR); const double end = std::max(t + L, t + gA) + std::max(.35f, gR * 1.6f + .05f);
        Last& last = grLast_; float from = 0;
        if (last.has && t >= last.t - 1e-4) { if (last.end > t - .003 && E.glide > .01f) from = last.f;
            if (last.graph >= 0 && last.gnode >= 0 && age_[last.graph] == last.age && g_[last.graph].active()) { Param& lp = g_[last.graph].param(last.gnode, P0); lp.cancelAndHold(t); lp.setTargetAtTime(0.f, t, .006f); } }
        const float uni = E.uni, vol = E.vol;
        const WaveId w1 = E.wave == 1 ? W_SQUARE : E.wave == 2 ? W_SINE : W_SAW;
        const int o1 = G.osc(w1, fr, t, end), o2 = G.osc(W_SAW, fr, t, end), o3 = uni > .01f ? G.osc(E.wave == 1 ? W_SQUARE : W_SAW, fr, t, end) : -1, sb = G.osc(W_SINE, fr, t, end), fm = G.osc(W_SINE, fr, t, end);
        const int fmg = G.gain(0), g1 = G.gain(E.wave == 2 ? .62f : .48f * (1 - uni * .25f)), g2 = G.gain(E.wave == 2 ? 0.f : .34f * (1 - uni * .2f)), g3 = o3 >= 0 ? G.gain(.3f * uni) : -1, gs = G.gain(E.sub * .95f);
        G.param(o2, P1).setDefault(9 + E.growl * 6 + uni * 14); if (o3 >= 0) G.param(o3, P1).setDefault(-(11 + uni * 24));
        const float glT = .008f + E.glide * E.glide * .55f, dvT = .03f + E.dt * E.dt * 1.4f, up = std::exp2(E.dive * 2);
        auto pitch = [&](int o, float m) { Param& prm = G.param(o, P0); const float f = fr * m; prm.setDefault(440.f);   // createOscillator()'s 440 until the note's own value (Chrome's first partial quantum reads it)
            if (E.dive > .01f) { prm.setValueAtTime(f * up, t); prm.exponentialRampToValueAtTime(f, t + dvT); } else if (from) { prm.setValueAtTime(from * m, t); prm.exponentialRampToValueAtTime(f, t + glT); } else prm.setValueAtTime(f, t);
            glide(prm, f, t); };
        const int rr = ri((float)E.ratio); const float rat = (rr >= 0 && rr < 7 && GR_RAT[rr] > 0) ? GR_RAT[rr] : (E.wave == 2 ? 2.f : 1.f);
        pitch(o1, 1); pitch(o2, 1); if (o3 >= 0) pitch(o3, 1); const float sm = fr * .5f >= 40 ? .5f : 1.f; pitch(sb, sm); pitch(fm, rat);
        // the growl grows: a curve from 0 to 1 over "växttid" (the page's values at i/100 s, spread over the note as setValueCurveAtTime)
        const float grTau = .1f + E.grT * E.grT * 3, gw = E.grow; const double dur = end - t; const int gN0 = std::max(2, (int)std::ceil(dur * 100)), gN = std::min(gN0, Graph::kCurveN);
        auto grAt = [&](int i) { const double idx = gN == gN0 ? i : (double)i * (gN0 - 1) / (gN - 1); return gw * (1 - std::exp(-(idx / 100) / (grTau / 2.2))); };
        const bool grC = gw > .01f;
        auto grCurve = [&](float scale) { float* pts; const int c = G.curve(gN, t, dur, end + .05, false, pts); if (c >= 0) for (int i = 0; i < gN; ++i) pts[i] = (float)grAt(i) * scale; return c; };
        // the modulation's curves inside the note (web modCurveFor: the rows on one knob summed, × its range × scale, 100 points a second)
        const ModSet* MC = mcur_;
        auto mcHas = [&](const char* k) { if (!MC) return false; for (int q = 0; q < MC->nrows; ++q) if (MC->rows[q].amt && !std::strcmp(MC->rows[q].dst, k)) return true; return false; };
        auto mcAt = [&](const char* k, int i) { const double idx = gN == gN0 ? i : (double)i * (gN0 - 1) / (gN - 1), T = t + idx / 100; float sum = 0;
            for (int q = 0; q < MC->nrows; ++q) { const ModSet::Row& R = MC->rows[q]; if (!R.amt || std::strcmp(R.dst, k)) continue; sum += R.amt * modSrcOf(*MC, R.src, T, t, mLen_, mVel_, mRnd_, bpm, modT0) * R.max; } return sum; };
        auto mcCurve = [&](const char* k, float sc, const char* k2 = nullptr, float sc2 = 0) -> int { const bool a = mcHas(k); if (!a && !(k2 && sc2 != 0)) return -1;
            float* pts; const int c = G.curve(gN, t, dur, end + .05, false, pts); if (c < 0) return -1;
            for (int i = 0; i < gN; ++i) pts[i] = (a ? mcAt(k, i) * sc : 0.f) + (k2 ? (float)grAt(i) * sc2 : 0.f); return c; };
        auto mod = [&](int node, ParamId pid, const char* k, float sc) { if (!mcHas(k)) return; const int c = mcCurve(k, sc); if (c >= 0) G.connectParam(c, node, pid); };
        if (mcHas("pitch")) { const int c = mcCurve("pitch", 2400); if (c >= 0) for (int o : {o1, o2, o3, fm, sb}) if (o >= 0) G.connectParam(c, o, P1); }
        const float fmBase = fr * E.growl * (E.wave == 2 ? 5 : 2.2f); G.param(fmg, P0).setDefault(fmBase);
        if (grC) { const int c = grCurve(fr * (E.wave == 2 ? 4 : 2.4f)); if (c >= 0) G.connectParam(c, fmg, P0); }
        mod(fmg, P0, "growl", fr * (E.wave == 2 ? 5 : 2.2f));
        G.connect(fm, fmg); G.connectParam(fmg, o1, P0); G.connectParam(fmg, o2, P0); if (o3 >= 0) G.connectParam(fmg, o3, P0);
        const int pre = G.gain(1 + E.drive * 3), ws = G.shaper(C_DRIVE, E.drive, 2), post = G.gain(1 / (1 + E.drive * 1.6f));
        if (grC) { const int c = grCurve(1.6f); if (c >= 0) G.connectParam(c, pre, P0); }
        mod(pre, P0, "drive", 3);
        G.connect(o1, g1); G.connect(o2, g2); if (o3 >= 0) { G.connect(o3, g3); G.connect(g3, pre); } G.connect(g1, pre); G.connect(g2, pre); G.connect(pre, ws); G.connect(ws, post);
        int src = post; const float fo = E.fold;
        if (fo > .01f || grC || mcHas("fold")) { const int fw = G.shaper(C_FOLD, std::max(.15f, fo), 2), fd = G.gain(1 - fo * .75f), fwet = G.gain(fo * .9f), fmix = G.gain(1);
            G.connect(post, fd); G.connect(post, fw); G.connect(fw, fwet); G.connect(fd, fmix); G.connect(fwet, fmix);
            if (grC) { const int c = grCurve(.45f); if (c >= 0) G.connectParam(c, fwet, P0); } mod(fwet, P0, "fold", .9f); src = fmix; }
        const int f1 = G.biquad(BQ_LP, 350, .7f), f2 = G.biquad(BQ_LP, 350, .5f + E.res * 15); G.connect(src, f1); G.connect(f1, f2);
        LV.kind = L_GRIME; LV.nf = 2; LV.f[0] = (int16_t)f1; LV.f[1] = (int16_t)f2; LV.q = (int16_t)f2; LV.c0 = liveCents(LV); LV.q0 = liveQ(LV);   // (v500) cutoff / reso bend a sounding note
        const float base = 35 * std::exp2(E.cut * 9) * std::pow(std::max(.5f, fr / 110), .5f), ctr = std::min(16000.f, base * std::exp2(E.wob * 2.2f)), pk = std::min(17000.f, ctr * std::exp2(E.env * 5)), tau = .02f + E.dec * .5f;
        for (int f : {f1, f2}) { Param& pf = G.param(f, P0); pf.setValueAtTime(pk, t); pf.setTargetAtTime(ctr, t + .003, tau); }
        { const int c = mcCurve("cut", 9 * 1200.f, grC ? "grow" : nullptr, grC ? 1500.f : 0.f); if (c >= 0) { G.connectParam(c, f1, P2); G.connectParam(c, f2, P2); } }   // the page sums the two curves
        mod(f2, P1, "res", 15);
        // the LFO, restarted on the note so the wobble is on the grid
        const int rti = ri((float)E.rate); const float hzL = 1.f / (sd * ((rti >= 0 && rti < 6) ? GR_RATE[rti] : 2.f)); int lfo;
        if (E.shape == 3) { int n = 0; for (double tt = t; tt < end && n < Graph::kCurveN; tt += 1.0 / hzL) ++n; float* pts; lfo = G.curve(std::max(1, n), t, std::max(1, n) / (double)hzL, end, true, pts);
            if (lfo >= 0) for (int k = 0; k < n; ++k) { const double x = std::sin(k * 12.9898 + note) * 43758.5453, fx = std::fmod(std::fmod(x, 1.0) + 1, 1.0); pts[k] = (float)(fx * 2 - 1); } else lfo = G.constant(0, t, end); }
        else lfo = G.osc(E.shape == 1 ? W_SQUARE : E.shape == 2 ? W_SAW : W_SINE, hzL, t, end);
        const int lfg = G.gain(E.wob * 2600); G.connect(lfo, lfg); G.connectParam(lfg, f1, P2); G.connectParam(lfg, f2, P2); mod(lfg, P0, "wob", 2600);
        const int vca = G.gain(1 - E.amp * .45f), lag = G.gain(E.amp * .45f); G.connect(lfo, lag); G.connectParam(lag, vca, P0);
        // the vowel bank: two band-passes beside the lowpass; "prata" moves the vowel with its own LFO
        const float fmx = E.form; const bool fmc = mcHas("form"), vcm = mcHas("vowel");
        if (fmx > .01f || fmc) { const int ti = ri((float)E.trate); const float tp = sd * ((ti >= 0 && ti < 5) ? GR_TR[ti] : 4.f), tk = E.talk;
            float* p1; float* p2; const int c1 = G.curve(gN, t, dur, end + .05, false, p1), c2 = G.curve(gN, t, dur, end + .05, false, p2);
            for (int i = 0; i < gN && p1 && p2; ++i) { const double idx = gN == gN0 ? i : (double)i * (gN0 - 1) / (gN - 1), tt = idx / 100;
                const float vv = E.vowel + tk * .5f * (float)std::sin(2 * kPi * tt / tp) + (grC ? (float)grAt(i) * .5f : 0.f) + (vcm ? mcAt("vowel", i) : 0.f);
                const float x = clampf(vv, 0.f, 1.f) * 4; const int k = std::min(3, (int)std::floor(x)); const float u = x - k;
                p1[i] = GR_F1[k] + (GR_F1[k + 1] - GR_F1[k]) * u; p2[i] = GR_F2[k] + (GR_F2[k + 1] - GR_F2[k]) * u; }
            const int b1 = G.biquad(BQ_BP, 0, 5 + E.res * 6), b2 = G.biquad(BQ_BP, 0, 7 + E.res * 8), bg2 = G.gain(.75f), fg = G.gain(fmx * 2.1f), dry = G.gain(1 - fmx * .6f);
            if (c1 >= 0) G.connectParam(c1, b1, P0); if (c2 >= 0) G.connectParam(c2, b2, P0);   // the page's setValueCurveAtTime on the frequency
            G.connect(src, b1); G.connect(src, b2); G.connect(b1, fg); G.connect(b2, bg2); G.connect(bg2, fg); G.connect(fg, vca); G.connect(f2, dry); G.connect(dry, vca);
            if (fmc) { mod(fg, P0, "form", 2.1f); mod(dry, P0, "form", -.6f); } }
        else G.connect(f2, vca);
        mod(vca, P0, "amp", .8f); mod(gs, P0, "sub", .95f);
        const int g = G.gain(0); const float pk2 = .42f * v * vol; G.connect(vca, g); G.connect(sb, gs); G.connect(gs, g);
        const int hp = G.biquad(BQ_HP, 28, .6f); G.connect(g, hp); G.toOut(hp);
        ampEnv(G.param(g, P0), t, t + L, pk2, gA, adsrT(E.aD), E.aS, gR);   // (v504) attack · decay · sustain · release (it was 4 ms on, full, 25 ms off)
        G.finalize(end + .02);
        last.has = true; last.t = t; last.f = fr; last.graph = gi; last.gnode = g; last.age = age_[gi]; last.end = t + L;
        break; }
    }
}

} // namespace blonda

// ============================================================================ modulation (web piece 187)
namespace blonda {

bool engField(EngineParams& E, AnalogP& A, Eng e, const char* k, float** f, int** i) {
    *f = nullptr; *i = nullptr;   // runs on the audio thread when a note starts: no strings (no allocation)
#define F(o, n) if (std::strcmp(k, #n) == 0) { *f = &o.n; return true; }
#define I(o, n) if (std::strcmp(k, #n) == 0) { *i = &o.n; return true; }
    switch (e) {
    case Eng::Analog: { auto& o = A; I(o, wave) F(o, a) F(o, d) F(o, s) F(o, r) F(o, cut) F(o, res) F(o, env) break; }
    case Eng::Grime: { auto& o = E.grime; I(o, wave) F(o, cut) F(o, res) F(o, wob) I(o, rate) I(o, shape) F(o, amp) F(o, env) F(o, dec) F(o, dive) F(o, dt) F(o, glide) F(o, sub) F(o, drive) F(o, growl) F(o, vol)
        I(o, oct) F(o, uni) I(o, ratio) F(o, fold) F(o, form) F(o, vowel) F(o, talk) I(o, trate) F(o, grow) F(o, grT) F(o, aA) F(o, aD) F(o, aS) F(o, aR) break; }
    case Eng::Acid: { auto& o = E.acid; F(o, cut) F(o, res) F(o, env) F(o, dec) F(o, acc) F(o, drive) F(o, dtone) F(o, st) I(o, slide) F(o, aA) F(o, aD) F(o, aS) F(o, aR) break; }
    case Eng::Sub: { auto& o = E.sub; F(o, decay) F(o, punch) F(o, drive) F(o, tone) F(o, glide) F(o, click) F(o, att) F(o, sus) F(o, rel) break; }
    case Eng::FM: { auto& o = E.fm; F(o, ratio) F(o, index) F(o, decay) F(o, bell) F(o, rel) F(o, bright) F(o, att) F(o, sus) break; }
    case Eng::Pluck: { auto& o = E.pluck; F(o, damp) F(o, bright) F(o, body) F(o, len) F(o, width) F(o, drive) F(o, att) F(o, rel) break; }
    case Eng::Super: { auto& o = E.super_; F(o, detune) F(o, attack) F(o, release) F(o, bright) F(o, width) F(o, air) F(o, decay) F(o, sustain) break; }
    case Eng::Strak: { auto& o = E.strak; F(o, attack) F(o, release) F(o, bright) F(o, ens) F(o, vib) F(o, oct) F(o, body) F(o, decay) F(o, sustain) break; }
    case Eng::Chip: { auto& o = E.chip; I(o, duty) F(o, dec) F(o, vib) F(o, arp) F(o, crush) I(o, oct) I(o, arpm) F(o, att) F(o, sus) F(o, rel) break; }
    case Eng::SH101: { auto& o = E.sh101; F(o, lfoR) I(o, lfoW) F(o, vcoMod) I(o, range) F(o, pw) I(o, pwmSrc) F(o, pulse) F(o, saw) F(o, sub) I(o, subMode)
        F(o, noise) F(o, cut) F(o, res) F(o, env) F(o, vcfMod) F(o, kybd) I(o, vcaMode) F(o, A) F(o, D) F(o, S) F(o, R) F(o, porta) I(o, portaMode) F(o, vol) break; }
    case Eng::Mini: { auto& o = E.mini; I(o, o1r) I(o, o1w) I(o, o2r) I(o, o2w) F(o, o2f) I(o, o3r) I(o, o3w) F(o, o3f) I(o, o3lfo) F(o, m1) I(o, m1on) F(o, m2) I(o, m2on)
        F(o, m3) I(o, m3on) F(o, mn) I(o, mnon) I(o, ncol) F(o, cut) F(o, emph) F(o, contour) F(o, fA) F(o, fD) F(o, fS) F(o, aA) F(o, aD) F(o, aS) I(o, decSw) I(o, kt1) I(o, kt2)
        F(o, glide) I(o, glideOn) F(o, modmix) I(o, oscMod) I(o, filtMod) F(o, modAmt) F(o, vol) break; }
    }
#undef F
#undef I
    return false;
}

static const double kModRates[9] = {64, 32, 16, 8, 4, 2, 4.0 / 3.0, 1, .5};
static double modHash(double n) { const double x = std::sin(n * 127.1 + 311.7) * 43758.5453; return x - std::floor(x); }

// a source's value at absolute time T for a note (lfo / rnd -1..1, env / stp / vel 0..1), as modSrc() in the page
float MelodicTrack::modSrc(int s, double T, double t0, float len, float vel, float rnd) const { return modSrcOf(*mod, s, T, t0, len, vel, rnd, bpm, modT0); }
float modSrcOf(const ModSet& M, int s, double T, double t0, float len, float vel, float rnd, double bpm, double modT0) {
    const double bps = bpm / 15.0;
    if (s == ModSet::L1 || s == ModSet::L2) {
        const ModSet::Lfo& L = M.l[s == ModSet::L2]; const double per = kModRates[(L.rate >= 0 && L.rate < 9) ? L.rate : 5] / bps;
        const double el = L.retrig ? T - t0 : T - modT0, cy = el / per, p = cy - std::floor(cy); const double off = s == ModSet::L2 ? 99 : 0;
        switch (L.shape) {
        case 1: return (float)(1 - 4 * std::fabs(p - .5));
        case 2: return (float)(2 * p - 1);
        case 3: return (float)(1 - 2 * p);
        case 4: return p < .5 ? 1.f : -1.f;
        case 5: return (float)(modHash(std::floor(cy) + off) * 2 - 1);
        case 6: { const double i = std::floor(cy), a = modHash(i + off), b = modHash(i + 1 + off), u = (1 - std::cos(p * kPi)) / 2; return (float)((a + (b - a) * u) * 2 - 1); }
        default: return (float)std::sin(p * 2 * kPi);
        }
    }
    if (s == ModSet::ENV) {
        const double a = .002 + M.ea * M.ea * 3, d = .01 + M.ed * M.ed * 3, r = .01 + M.er * M.er * 4, el = T - t0, g = std::max(.02, (double)len);
        if (el < 0) return 0;
        auto lv = [&](double x) { return x < a ? x / a : M.es + (1 - M.es) * std::exp(-(x - a) / (d / 3)); };
        return (float)(el < g ? lv(el) : lv(g) * std::exp(-(el - g) / (r / 3)));
    }
    if (s == ModSet::STP) {
        const double st = kModRates[(M.srate >= 0 && M.srate < 9) ? M.srate : 7], x = (T - modT0) * bps / st, i = std::floor(x), u = x - i;
        const int k = (((long long)i % 16) + 16) % 16; const float a = M.sv[k], b = M.sv[(k + 1) % 16]; const double gl = std::max(.001, (double)M.sglide);
        return u < 1 - gl ? a : (float)(a + (b - a) * ((u - (1 - gl)) / gl));
    }
    if (s == ModSet::RND) return rnd;
    if (s == ModSet::VEL) return vel;
    return 0;
}

// a melodic note with modulation: the params it reads at the start, then the efter chain on its graph
void MelodicTrack::modBuild(float v, int note, float len, const int* iv, int n, double t) {
    const ModSet& M = *mod; const float nlen = std::max(.05f, len); const float rnd = testRnd >= -1 && testRnd <= 1 ? testRnd : rng_.next();   // Math.random()*2-1
    const double dur = std::min(12.0, std::max(.3, (double)len) * 1.5 + 3.5);
    EngineParams* p0 = params; AnalogP* a0 = analog; EngineParams cp = *params; AnalogP ca = *analog; bool changed = false;
    static const char* kGrCont[10] = {"cut", "res", "wob", "growl", "form", "vowel", "drive", "fold", "sub", "amp"};   // web MOD_CONT.grime (+ pitch): curves inside the note
    for (int k = 0; k < M.nrows; ++k) {
        const ModSet::Row& R = M.rows[k]; if (!R.amt || R.x != ModSet::XNONE || R.pitch) continue;
        if (engine == Eng::Grime) { bool c = false; for (const char* q : kGrCont) c = c || !std::strcmp(R.dst, q); if (c) continue; }
        float* f; int* ip; if (!engField(cp, ca, engine, R.dst, &f, &ip)) continue;
        const float cur = f ? *f : (float)*ip; float x = clampf(cur + R.amt * modSrc(R.src, t, t, nlen, v, rnd) * R.max, 0.f, R.max);
        if (R.step > 0) x = std::round(x / R.step) * R.step;
        if (f) *f = x; else *ip = (int)std::lround(x);
        changed = true;
    }
    if (changed) { params = &cp; analog = &ca; }
    mcur_ = &M; mRnd_ = rnd; mVel_ = v; mLen_ = nlen;
    build(v, note, len, iv, n, t);
    mcur_ = nullptr; params = p0; analog = a0; mv_[lastGraph_].on = false;
    if (changed) { Live& LV = live_[lastGraph_]; if (LV.kind >= 0) { LV.c0 = liveCents(LV); LV.q0 = liveQ(LV); LV.lc = 0; LV.lq = 0; } }   // knob follow: from the knob as it is, so it doesn't undo the modulation
    { Live& LV = live_[lastGraph_]; LV.md = false;
      if (LV.kind >= 0) { LV.mt0 = t; LV.ml = nlen; LV.mv = v; LV.mr = rnd; float mx = 0, rx = 0; const float s = modSum(liveCutKey(LV.kind), t, LV, &mx); const char* rk = liveResKey(LV.kind); if (*rk) modSum(rk, t, LV, &rx);
        if (mx > 0 || rx > 0) { LV.md = true; const float b = liveCut(LV); LV.off0 = mx > 0 ? liveCentsAt(LV, clampf(b + s, 0.f, mx)) - liveCentsAt(LV, b) : 0; if (rx > 0) LV.lq = -1; } } }
    if (!M.xOn) return;
    ModVoice& V = mv_[lastGraph_]; V = ModVoice{}; V.on = true; V.t0 = t; V.dur = dur; V.end = t + dur + 1.5;   // the page disconnects the chain 1.5 s after
    V.n = std::max(2, (int)std::ceil(dur * 100)); if (V.n > 1201) V.n = 1201;
    V.dk = 0; modKnobs(V, M, false);
    for (int x = 0; x < 5; ++x) {
        bool any = false; for (int k = 0; k < M.nrows; ++k) if (M.rows[k].x == x && M.rows[k].amt) any = true;
        V.has[x] = any; if (!any) continue;
        for (int i = 0; i < V.n; ++i) { const double T = t + i / 100.0; float s = 0; for (int k = 0; k < M.nrows; ++k) { const ModSet::Row& R = M.rows[k]; if (R.x == x && R.amt) s += R.amt * modSrc(R.src, T, t, nlen, v, rnd); } V.cv[x][i] = s; }
    }
    V.drvOn = M.xd > .001f || V.has[ModSet::XDRV];
}

// (v500) the efter chain's knobs (the synth screen's cutoff, reso, drive, pan and level after the engine) in a voice. glide: a sounding
// voice slides to them (about 15 ms for the cutoff) instead of jumping; the voice is marked so modTick works its filter out again.
void MelodicTrack::modKnobs(ModVoice& V, const ModSet& M, bool glide) {
    const float base = std::min(20000.f, 20.f * std::exp2(M.xc * 10.f)), q0 = .5f + M.xr * 14.f, pre0 = 1 + M.xd * 4, post = 1 / (1 + M.xd * 2), pan0 = M.xp * 2 - 1, amp0 = M.xa;
    if (!glide) { V.base = base; V.q0 = q0; V.pre0 = pre0; V.post = post; V.pan0 = pan0; V.amp0 = amp0; }
    else {
        const bool same = std::fabs(V.base - base) < base * 1e-4f && std::fabs(V.q0 - q0) < 1e-4f && std::fabs(V.pre0 - pre0) < 1e-4f && std::fabs(V.pan0 - pan0) < 1e-4f && std::fabs(V.amp0 - amp0) < 1e-4f;
        if (same) return;
        const float k = .18f; V.base *= std::pow(base / std::max(1.f, V.base), k); if (std::fabs(V.base - base) < base * 2e-4f) V.base = base;
        auto to = [&](float& a, float b) { a += (b - a) * k; if (std::fabs(a - b) < 2e-4f) a = b; };
        to(V.q0, q0); to(V.pre0, pre0); to(V.post, post); to(V.pan0, pan0); to(V.amp0, amp0); V.dirty = true;
        if (M.xd > .001f) V.drvOn = true;
    }
    { const float a = std::max(.05f, M.xd), k = 1.f + std::round(a * 20.f) / 20.f * 6.f; if (k != V.dk) { V.dk = k; V.dkn = 1.f / std::tanh(k); } }
}

void MelodicTrack::modTick(ModVoice& V, double t, float& l, float& r) {
    if (t >= V.end) { l = r = 0; return; }
    const bool dy = V.dirty; if (dy) { V.dirty = false; V.iq = -1; }
    auto valAt = [&](int x, double T) {
        if (!V.has[x]) return 0.f; const double pos = std::max(0.0, std::min((double)(V.n - 1), (V.n - 1) * (T - V.t0) / V.dur)); const int i0 = (int)pos; const float fr = (float)(pos - i0);
        const float* c = V.cv[x]; return i0 + 1 < V.n ? c[i0] + (c[i0 + 1] - c[i0]) * fr : c[V.n - 1]; };
    auto val = [&](int x) { return valAt(x, t); };
    // lowpass: frequency + detune (curve × 12000 cents), Q in dB (Web Audio lowpass). When it moves, the coefficients are
    // worked out every 4 samples and slid linearly in between (the page computes them per sample: same within 0.1 dB, a quarter of the work)
    auto coefs = [&](double T, float* co) {
        const float f = clampf(V.base * std::exp2(valAt(ModSet::XCUT, T) * 10.f), 0.f, sr_ * .5f);
        if (V.has[ModSet::XRES] || V.iq < 0) { const float q = V.q0 + valAt(ModSet::XRES, T) * 14.f; V.iq = 1.f / (2.f * std::pow(10.f, q / 20.f)); }
        if (f >= sr_ * .5f - 1e-3f) { co[0] = 1; co[1] = co[2] = co[3] = co[4] = 0; return; }
        const float w = kTwoPi * std::max(f, 1e-3f) / sr_, cs = std::cos(w), sn = std::sin(w), al = sn * V.iq, a0 = 1 + al;
        co[0] = (1 - cs) * .5f / a0; co[1] = (1 - cs) / a0; co[2] = co[0]; co[3] = -2 * cs / a0; co[4] = (1 - al) / a0; };
    const bool moving = V.has[ModSet::XCUT] || V.has[ModSet::XRES];
    if (V.cnt == 0 || (dy && !moving)) { V.iq = -1; coefs(t, V.co); for (int k = 0; k < 5; ++k) V.dco[k] = 0; }
    if (moving) {
        if ((V.cnt & 3) == 0) { float nx[5]; coefs(t + 4.0 / sr_, nx); for (int k = 0; k < 5; ++k) V.dco[k] = (nx[k] - V.co[k]) * .25f; }
        else for (int k = 0; k < 5; ++k) V.co[k] += V.dco[k];
    }
    ++V.cnt;
    float io[2] = {l, r};
    for (int c = 0; c < 2; ++c) { const float x = io[c], y = V.co[0] * x + V.z[c][0]; V.z[c][0] = V.co[1] * x - V.co[3] * y + V.z[c][1]; V.z[c][1] = V.co[2] * x - V.co[4] * y; io[c] = y; }
    if (V.drvOn) { const float pre = V.pre0 + val(ModSet::XDRV) * 4.f;
        for (int c = 0; c < 2; ++c) io[c] = std::tanh(V.dk * clampf(io[c] * pre, -1.f, 1.f) * kDriveH) * V.dkn * (1.f / kDriveH) * V.post; }
    { if (V.cnt == 1 || dy || V.has[ModSet::XPAN]) { V.pp = clampf(V.pan0 + val(ModSet::XPAN) * 2.f, -1.f, 1.f); const float x = V.pp <= 0 ? V.pp + 1 : V.pp; V.pgl = std::cos(x * kPi * .5f); V.pgr = std::sin(x * kPi * .5f); }   // equal-power pan (only worked out again when it moves)
      const float p = V.pp, gl = V.pgl, gr = V.pgr;
      if (p <= 0) { const float L = io[0] + io[1] * gl, R = io[1] * gr; io[0] = L; io[1] = R; } else { const float L = io[0] * gl, R = io[1] + io[0] * gr; io[0] = L; io[1] = R; } }
    const float g = V.amp0 + val(ModSet::XAMP); l = io[0] * g; r = io[1] * g;
}


void modChainBuild(ModChain& V, const ModSet& M, double t, float len, float vel, float rnd, double bpm, double modT0) {
    const float nlen = std::max(.05f, len); const double dur = std::min(12.0, std::max(.3, (double)len) * 1.5 + 3.5);
    V = ModChain{}; V.on = true; V.t0 = t; V.dur = dur; V.end = t + dur + 1.5;   // the page disconnects the chain 1.5 s after
    V.n = std::max(2, (int)std::ceil(dur * 100)); if (V.n > 1201) V.n = 1201;
    V.base = std::min(20000.f, 20.f * std::exp2(M.xc * 10.f)); V.q0 = .5f + M.xr * 14.f;
    for (int x = 0; x < 5; ++x) {
        bool any = false; for (int k = 0; k < M.nrows; ++k) if (M.rows[k].x == x && M.rows[k].amt) any = true;
        V.has[x] = any; if (!any) continue;
        for (int i = 0; i < V.n; ++i) { const double T = t + i / 100.0; float s = 0; for (int k = 0; k < M.nrows; ++k) { const ModSet::Row& R = M.rows[k]; if (R.x == x && R.amt) s += R.amt * modSrcOf(M, R.src, T, t, nlen, vel, rnd, bpm, modT0); } V.cv[x][i] = s; }
    }
    V.drvOn = M.xd > .001f || V.has[ModSet::XDRV];
    { const float a = std::max(.05f, M.xd), k = 1.f + std::round(a * 20.f) / 20.f * 6.f; V.dk = k; V.dkn = 1.f / std::tanh(k); }
    V.pre0 = 1 + M.xd * 4; V.post = 1 / (1 + M.xd * 2); V.pan0 = M.xp * 2 - 1; V.amp0 = M.xa;
}
void modChainKnobs(ModChain& V, const ModSet& M) {   // as MelodicTrack::modKnobs with glide
    const float base = std::min(20000.f, 20.f * std::exp2(M.xc * 10.f)), q0 = .5f + M.xr * 14.f, pre0 = 1 + M.xd * 4, post = 1 / (1 + M.xd * 2), pan0 = M.xp * 2 - 1, amp0 = M.xa;
    if (std::fabs(V.base - base) < base * 1e-4f && std::fabs(V.q0 - q0) < 1e-4f && std::fabs(V.pre0 - pre0) < 1e-4f && std::fabs(V.pan0 - pan0) < 1e-4f && std::fabs(V.amp0 - amp0) < 1e-4f) return;
    const float k = .18f; V.base *= std::pow(base / std::max(1.f, V.base), k); if (std::fabs(V.base - base) < base * 2e-4f) V.base = base;
    auto to = [&](float& a, float b) { a += (b - a) * k; if (std::fabs(a - b) < 2e-4f) a = b; };
    to(V.q0, q0); to(V.pre0, pre0); to(V.post, post); to(V.pan0, pan0); to(V.amp0, amp0); V.dirty = true;
    if (M.xd > .001f) V.drvOn = true;
    { const float a = std::max(.05f, M.xd), kk = 1.f + std::round(a * 20.f) / 20.f * 6.f; if (kk != V.dk) { V.dk = kk; V.dkn = 1.f / std::tanh(kk); } }
}
void modChainTick(ModChain& V, double t, float sr_, float& l, float& r) {
    if (t >= V.end) { V.on = false; l = r = 0; return; }
    const bool dy = V.dirty; if (dy) { V.dirty = false; V.iq = -1; }
    auto valAt = [&](int x, double T) {
        if (!V.has[x]) return 0.f; const double pos = std::max(0.0, std::min((double)(V.n - 1), (V.n - 1) * (T - V.t0) / V.dur)); const int i0 = (int)pos; const float fr = (float)(pos - i0);
        const float* c = V.cv[x]; return i0 + 1 < V.n ? c[i0] + (c[i0 + 1] - c[i0]) * fr : c[V.n - 1]; };
    auto val = [&](int x) { return valAt(x, t); };
    auto coefs = [&](double T, float* co) {
        const float f = clampf(V.base * std::exp2(valAt(ModSet::XCUT, T) * 10.f), 0.f, sr_ * .5f);
        if (V.has[ModSet::XRES] || V.iq < 0) { const float q = V.q0 + valAt(ModSet::XRES, T) * 14.f; V.iq = 1.f / (2.f * std::pow(10.f, q / 20.f)); }
        if (f >= sr_ * .5f - 1e-3f) { co[0] = 1; co[1] = co[2] = co[3] = co[4] = 0; return; }
        const float w = kTwoPi * std::max(f, 1e-3f) / sr_, cs = std::cos(w), sn = std::sin(w), al = sn * V.iq, a0 = 1 + al;
        co[0] = (1 - cs) * .5f / a0; co[1] = (1 - cs) / a0; co[2] = co[0]; co[3] = -2 * cs / a0; co[4] = (1 - al) / a0; };
    const bool moving = V.has[ModSet::XCUT] || V.has[ModSet::XRES];
    if (V.cnt == 0 || (dy && !moving)) { V.iq = -1; coefs(t, V.co); for (int k = 0; k < 5; ++k) V.dco[k] = 0; }
    if (moving) {
        if ((V.cnt & 3) == 0) { float nx[5]; coefs(t + 4.0 / sr_, nx); for (int k = 0; k < 5; ++k) V.dco[k] = (nx[k] - V.co[k]) * .25f; }
        else for (int k = 0; k < 5; ++k) V.co[k] += V.dco[k];
    }
    ++V.cnt;
    float io[2] = {l, r};
    for (int c = 0; c < 2; ++c) { const float x = io[c], y = V.co[0] * x + V.z[c][0]; V.z[c][0] = V.co[1] * x - V.co[3] * y + V.z[c][1]; V.z[c][1] = V.co[2] * x - V.co[4] * y; io[c] = y; }
    if (V.drvOn) { const float pre = V.pre0 + val(ModSet::XDRV) * 4.f;
        for (int c = 0; c < 2; ++c) io[c] = std::tanh(V.dk * clampf(io[c] * pre, -1.f, 1.f) * kDriveH) * V.dkn * (1.f / kDriveH) * V.post; }
    { if (V.cnt == 1 || dy || V.has[ModSet::XPAN]) { V.pp = clampf(V.pan0 + val(ModSet::XPAN) * 2.f, -1.f, 1.f); const float x = V.pp <= 0 ? V.pp + 1 : V.pp; V.pgl = std::cos(x * kPi * .5f); V.pgr = std::sin(x * kPi * .5f); }
      const float p = V.pp, gl = V.pgl, gr = V.pgr;
      if (p <= 0) { const float L = io[0] + io[1] * gl, R = io[1] * gr; io[0] = L; io[1] = R; } else { const float L = io[0] * gl, R = io[1] + io[0] * gr; io[0] = L; io[1] = R; } }
    const float g = V.amp0 + val(ModSet::XAMP); l = io[0] * g; r = io[1] * g;
}

} // namespace blonda
