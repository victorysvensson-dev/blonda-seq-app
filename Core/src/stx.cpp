// BLONDA SEQ — the Starter's sound engine for Simple / Sampler tracks (see stx.hpp). Ported from the page: pieces 165 and 181.
#include "blonda/stx.hpp"
#include <algorithm>
#include <cmath>
#include <cstring>

namespace blonda {
using namespace wg;

namespace {
inline float f0(float n) { return 440.f * std::exp2((n - 69.f) / 12.f); }
// the page's envT / envS: a knob at .5 keeps the sound's own value, below/above bends it toward lo/hi (times) or 0/1 (sustain)
inline float envT(float v, float b, float lo, float hi) { return std::fabs(v - .5f) < .004f ? b : v < .5f ? lo * std::pow(b / lo, v / .5f) : b * std::pow(hi / b, (v - .5f) / .5f); }
inline float envS(float v, float b) { return std::fabs(v - .5f) < .004f ? b : v < .5f ? b * v / .5f : b + (1 - b) * (v - .5f) / .5f; }
// Web Audio biquads: 0 lowpass, 1 highpass (Q in dB), 2 bandpass (Q linear), 3 highshelf (gain dB), 4 peaking (Q linear, gain dB)
void bq(int type, float f, float q, float gdb, float sr, float* co) {
    f = std::min(std::max(f, 1e-3f), sr * .5f - 1e-3f); const float w = 2.f * kPi * f / sr, cs = std::cos(w), sn = std::sin(w); float b0, b1, b2, a0, a1, a2;
    if (type <= 1) { const float al = sn / (2.f * std::pow(10.f, q / 20.f)); a0 = 1 + al; a1 = -2 * cs; a2 = 1 - al; if (type == 0) { b0 = (1 - cs) * .5f; b1 = 1 - cs; b2 = b0; } else { b0 = (1 + cs) * .5f; b1 = -(1 + cs); b2 = b0; } }
    else if (type == 2) { const float al = sn / (2.f * std::max(q, 1e-4f)); b0 = al; b1 = 0; b2 = -al; a0 = 1 + al; a1 = -2 * cs; a2 = 1 - al; }
    else if (type == 3) { const float A = std::pow(10.f, gdb / 40.f), al = sn / 2.f * std::sqrt(2.f), sa = 2 * std::sqrt(A) * al;
        b0 = A * ((A + 1) + (A - 1) * cs + sa); b1 = -2 * A * ((A - 1) + (A + 1) * cs); b2 = A * ((A + 1) + (A - 1) * cs - sa); a0 = (A + 1) - (A - 1) * cs + sa; a1 = 2 * ((A - 1) - (A + 1) * cs); a2 = (A + 1) - (A - 1) * cs - sa; }
    else { const float A = std::pow(10.f, gdb / 40.f), al = sn / (2.f * std::max(q, 1e-4f)); b0 = 1 + al * A; b1 = -2 * cs; b2 = 1 - al * A; a0 = 1 + al / A; a1 = -2 * cs; a2 = 1 - al / A; }
    co[0] = b0 / a0; co[1] = b1 / a0; co[2] = b2 / a0; co[3] = a1 / a0; co[4] = a2 / a0;
}
inline float run(const float* co, float* z, float x) { const float y = co[0] * x + z[0]; z[0] = co[1] * x - co[3] * y + z[1]; z[1] = co[2] * x - co[4] * y; return y; }
inline void panMono(float& l, float& r, float pan) {   // StereoPanner: a mono source, equal power (the voices are mono until here)
    pan = std::max(-1.f, std::min(1.f, pan)); const float x = (pan + 1) * .5f; const float m = l; l = m * std::cos(x * kPi * .5f); r = m * std::sin(x * kPi * .5f);
}
const float kRL[8] = {1, .8f, .55f, 1, 1 / .84f, 1 / .84f, .8f, .8f};     // RL (missing = .8)
const bool kInRL[8] = {true, true, true, true, true, true, false, false};
const float kDefLevel[8] = {.5f, .34f, .36f, .3f, .32f, .32f, .4f, .4f};   // DEF_P[id].level
const float kCal[8] = {1, 1.02f, .96f, .94f, 1, 1, 1, 1};                // ENK_CALR
}

// ============================================================================ track
void StxTrack::prepare(float sr, int k) {
    sr_ = sr; k_ = k; now_ = 0; nPend_ = 0; rng_.seed(0x51A7u + k * 977u); gLive_.fill(-1); gLiveAny_.fill(false); curLive_ = -1;
    for (auto& g : g_) g.reset(sr); for (auto& v : sv_) v = SmpV{};
    // the lane EQ of the role (LEQ): keys hp 110; pad hp 190 + bell 420 -2.5; lead hp 260 + bell 2900 +2.5
    nEq_ = 0; std::memset(eqz_, 0, sizeof eqz_);
    if (k == 1) { bq(1, 110, .5f, 0, sr, eqc_[0]); nEq_ = 1; }
    else if (k == 3) { bq(1, 190, .6f, 0, sr, eqc_[0]); bq(4, 420, .9f, -2.5f, sr, eqc_[1]); nEq_ = 2; }
    else if (k == 2) { bq(1, 260, .6f, 0, sr, eqc_[0]); bq(4, 2900, .8f, 2.5f, sr, eqc_[1]); nEq_ = 2; }
}

void StxTrack::trigger(float vel, int note, float len, const int* iv, int n, int offset, const Glide* gl, int live) {
    if (nPend_ >= (int)pend_.size()) return; Pend& p = pend_[nPend_++]; p.off = offset; p.vel = vel; p.note = note; p.len = len; p.n = std::max(1, std::min(n, 6)); p.live = live; p.rel = false;
    p.hasGl = gl && gl->n > 0; if (p.hasGl) p.gl = *gl;
    for (int i = 0; i < p.n; ++i) p.iv[i] = n > 0 ? iv[i] : 0;
    if (sampler) { p.n = 1; p.iv[0] = 0; }   // the sampler plays the note itself, not the chord (web smpVoice2)
}

void StxTrack::releaseLive(int key, int offset) {
    if (nPend_ >= (int)pend_.size()) { doRelease(key, now_); return; }   // never a stuck note
    Pend& p = pend_[nPend_++]; p = Pend{}; p.off = offset; p.note = key; p.rel = true; p.n = 1;
}
// the key let go: each of its voices starts its own release now (the recipe's envelope: the ADSR's R; a rendered
// instrument: its release; a sample: a short fade), as the page does in SIMPLE.release
void StxTrack::doRelease(int key, double t) {
    for (int i = 0; i < kVoices; ++i) if (g_[i].active() && gLive_[i] == key) { gLive_[i] = -1;
        wg::Param& P = g_[i].param(gVa_[i], wg::P0); P.cancelAndHold(t); P.setTargetAtTime(0, t, gRt_[i]); g_[i].endAt(t + gStp_[i] + .02); }
    for (auto& v : sv_) if (v.on && v.live == key) { v.live = -1;
        if (v.ins) { if (v.nEnd > t) { v.nEnd = t; v.end = t + v.rtau * 6 + .1; v.len = v.end - v.t0; } }
        else if (v.ckStep == 0) { v.ckT = t; v.ckStep = 1.f / std::max(1.f, .02f * sr_); v.end = std::min(v.end, t + .03); } }
}

int StxTrack::newGraph() {
    int slot = -1; uint32_t oa = UINT32_MAX;
    for (int i = 0; i < kVoices; ++i) { if (!g_[i].active()) { slot = i; break; } if (age_[i] < oa) { oa = age_[i]; slot = i; } }
    g_[slot].reset(sr_); age_[slot] = ++ages_; cut_[slot] = false; gLive_[slot] = curLive_; gLiveAny_[slot] = curLive_ >= 0; return slot;
}

// the next step cuts the last notes (web flush): a linear fade, longer with the tail and the release
void StxTrack::stepCut(double t) {
    const float fd = std::min(.2f, (.006f + K.tail * .045f) * std::pow(4.f, std::max(0.f, K.r - .5f) * 2.f));
    for (int i = 0; i < kVoices; ++i) if (g_[i].active() && !cut_[i] && !gLiveAny_[i] && t > t0_[i] + 1e-4 && g_[i].endTime() > t) { cut_[i] = true; g_[i].cut(t, fd); }
    for (auto& v : sv_) if (v.on && !v.liveAny && t > v.t0 + 1e-4 && v.end > t && v.ckStep == 0) { v.ckT = t; v.ckStep = 1.f / std::max(1.f, fd * sr_); v.end = std::min(v.end, t + fd + .01); }
}

// one Simple note: the page's E.free for a recipe (the oscillators of the sound, its filter and envelope)
int StxTrack::note(double t, int nn, float vel, float dur, float ton, float lenK, float pan, int fromN) {
    const std::string& snd = sound; const bool sub = snd.compare(0, 2, "s:") == 0; std::string nm = sub ? snd.substr(2) : snd;
    { const int ii = stxInsIndex(nm); if (ii >= 0) { const int h = insNote(t, ii, nn, vel, dur, ton, lenK, pan, fromN); if (h) return h; nm = sub ? "sinus" : "keys"; } }   // nothing rendered yet: the page's fallback recipe
    if (sub) { if (nm != "sinus" && nm != "808" && nm != "kort" && nm != "moog") nm = "sinus"; }
    else { static const char* rec[] = {"juno", "keys", "plock", "orgel", "mjuk", "glas", "klocka", "k\xC3\xB6r", "sinus", "mallet", "stack", "r\xC3\xB6st", "moln"}; bool ok = false; for (auto* r : rec) if (nm == r) ok = true; if (!ok) nm = "juno"; }
    const float f = f0((float)nn), len = std::max(0.f, std::min(1.f, lenK)), tl = K.tail, v = vel, fr = fromN >= 0 ? f0((float)fromN) / f : 0.f;
    // the recipe: att, pk, sus(len), fb, fe(vel), ft(len), tau(len) (or the default), scoop
    float att = .009f, pk = .15f, sus = .08f + len * .3f, fb = 1, fe = 1.25f + .5f * v, ft = .12f + len * .2f, tau = .035f * std::exp2(len * 4.2f), sc = 0;
    #define R(a_, p_, s_, b_, e_, t_) { att = a_; pk = p_; sus = s_; fb = b_; fe = e_; ft = t_; }
    if (sub) {
        if (nm == "sinus") { R(.006f, .6f, .8f, 8, 1, .2f) tau = .2f; }
        else if (nm == "808") { R(.003f, .62f, .5f + len * .3f, 8, 1, .2f) tau = .35f; }
        else if (nm == "kort") { R(.004f, .72f, 0, 8, 1, .2f) tau = .07f + len * .36f; }
        else { R(.004f, .42f, .55f + len * .2f, 1, 4, .09f) }   // moog
    } else if (nm == "juno") { R(.009f, .15f, .08f + len * .3f, 1, 1.25f + .5f * v, .12f + len * .2f) sc = 1; }
    else if (nm == "keys") { R(.004f, .3f, .06f + len * .25f, 2.6f, 1.25f + .5f * v, .12f + len * .2f) sc = .6f; }
    else if (nm == "plock") { R(.003f, .2f, len * .08f, 1.1f, 1.5f + 1.5f * v, .04f + len * .08f) }
    else if (nm == "orgel") { R(.006f, .13f, .6f, 1.4f, 1.2f, .2f) }
    else if (nm == "mjuk") { R(.06f, .11f, .5f + len * .3f, .8f, 1.05f, .3f) sc = 1; }
    else if (nm == "glas") { R(.004f, .15f, .12f + len * .35f, 3, 1.2f, .2f) }
    else if (nm == "klocka") { R(.002f, .14f, 0, 4, 1, .3f) tau = .15f + len * .5f; }
    else if (nm == "k\xC3\xB6r") { R(.03f, .28f, .45f + len * .3f, 1.6f, 1.1f, .25f) sc = .5f; }
    else if (nm == "sinus") { R(.005f, .2f, .35f + len * .3f, 4, 1, .2f) }
    else if (nm == "mallet") { R(.002f, .34f, 0, 6, 1.4f + v, .03f) tau = .045f + len * .32f; }
    else if (nm == "stack") { R(.004f, .12f, .16f + len * .3f, 1.25f, 2.2f + 1.3f * v, .045f + len * .11f) sc = .7f; }
    else if (nm == "r\xC3\xB6st") { R(.004f, .3f, .08f + len * .25f, 2.6f, 1.3f, .1f) sc = .5f; }
    else if (nm == "moln") { R(.012f, .17f, .22f + len * .35f, 3, 1.15f, .25f) }
    #undef R
    const double end = t + dur;
    const float AT = envT(K.a, att, .001f, 2.5f), TAU = envT(K.d, tau, .01f, 4), RT = envT(K.r, .009f + tl * .11f, .003f, 2.5f);
    const float stp = std::max(.08f + tl * .55f, RT * 6);
    const int gi = newGraph(); Graph& G = g_[gi]; t0_[gi] = t;
    const float b0 = 160.f * std::exp2(.34f * 6.6f), base = std::min(16000.f, b0 * fb * std::exp2((ton - .5f) * 3)), pkf = std::min(17000.f, base * fe);
    const int vf = G.biquad(BQ_LP, pkf, .55f), va = G.gain(0), pn = G.pan(pan);
    { Param& P = G.param(vf, P0); P.setValueAtTime(pkf, t); P.setTargetAtTime(base, t + .004, ft); }
    const double stop = end + stp;
    int os[6]; float osF[6]; int nos = 0;
    // the detune as the page really ends up with it: its "a few cents off per note" writes detune.value now, which the
    // recipe's own detune (scheduled at the note) overrides; a recipe with the scoop reads detune.value back (still that
    // random offset, the scheduled detune not having happened yet) and slides to it, so there the recipe's detune is lost
    // (a gliding note skips the scoop, so there the recipe's detune stays)
    auto osc = [&](WaveId w, float det, float m) { const int o = G.osc(w, f * m, t, stop);
        const float r = (rng_.uni() - .5f) * 5.f, dj = (sc > 0 && !fr) ? r : det;
        if (dj != 0) G.param(o, P1).setValueAtTime(dj, t);
        if (nos < 6) { osF[nos] = f * m; os[nos++] = o; } return o; };
    auto gn = [&](float g) { return G.gain(g); };
    auto to = [&](int a, int b) { G.connect(a, b); return a; };
    auto fm = [&](int car, int mod, float g0, float g1, float tauM) { const int mg = gn(0); Param& P = G.param(mg, P0); P.setValueAtTime(g0, t); P.setTargetAtTime(g1, t, tauM); G.connect(mod, mg); G.connectParam(mg, car, P0); };
    if (sub) {
        if (nm == "sinus" || nm == "kort") { to(osc(W_SINE, 0, 1), vf); const int h = gn(nm == "sinus" ? .1f : .07f); to(osc(W_SINE, 0, 2), h); to(h, vf); }
        else if (nm == "808") { const int o = osc(W_SINE, 0, 1); Param& P = G.param(o, P0); P.setValueAtTime(f * 2.4f, t); P.exponentialRampToValueAtTime(f, t + .045);
            const int g = gn(1.6f), sh = G.shaper(C_DRIVE, .45f, 1), k = gn(.62f); to(o, g); to(g, sh); to(sh, k); to(k, vf); }
        else { const int lp = G.biquad(BQ_LP, f * 14, 2.2f); Param& P = G.param(lp, P0); P.setValueAtTime(f * 14, t); P.setTargetAtTime(f * 3, t, .07f);
            to(osc(W_SAW, 0, 1), lp); const int g2 = gn(.5f); to(osc(W_SQUARE, -6, 1), g2); to(g2, lp); to(lp, vf); }
    } else if (nm == "juno") { to(osc(W_SAW, -8, 1), vf); to(osc(W_SAW, 8, 1), vf); const int q = gn(.6f), s = gn(.22f); to(osc(W_SAW, 0, 1), q); to(osc(W_SQUARE, 0, .5f), s); to(q, vf); to(s, vf); }
    else if (nm == "keys") { const int car = osc(W_SINE, 0, 1), m = osc(W_SINE, 0, 1); fm(car, m, f * 1.25f * v, f * .1f, .18f); to(car, vf);
        const int hg = gn(.07f), g2 = gn(.5f); to(osc(W_SINE, 3, 2), hg); to(hg, vf); to(osc(W_SINE, 7, 1), g2); to(g2, vf); }
    else if (nm == "plock") { to(osc(W_SAW, -6, 1), vf); to(osc(W_SAW, 6, 1), vf); const int s = gn(.5f); to(osc(W_SINE, 0, .5f), s); to(s, vf); }
    else if (nm == "orgel") { const int ag = gn(.4f), bg = gn(.35f), sg = gn(.45f); to(osc(W_SQUARE, 0, 1), ag); to(ag, vf); to(osc(W_SINE, 0, 2), bg); to(bg, vf); to(osc(W_SINE, 0, .5f), sg); to(sg, vf); }
    else if (nm == "mjuk") { to(osc(W_SAW, -12, 1), vf); to(osc(W_SAW, 12, 1), vf); const int tg = gn(.6f); to(osc(W_TRI, 0, .5f), tg); to(tg, vf); }
    else if (nm == "glas") { const int car = osc(W_SINE, 0, 1), m = osc(W_SINE, 0, 2); fm(car, m, f * 1.3f * v, f * .05f, .06f); to(car, vf); const int hg = gn(.3f); to(osc(W_TRI, 4, 1), hg); to(hg, vf); }
    else if (nm == "klocka") { const int car = osc(W_SINE, 0, 1), m = osc(W_SINE, 0, 3.5f); fm(car, m, f * 2.2f * v, f * .2f, .05f); to(car, vf); const int g2 = gn(.18f); to(osc(W_SINE, 0, 2), g2); to(g2, vf); }
    else if (nm == "k\xC3\xB6r" || nm == "r\xC3\xB6st") { const bool rost = nm != "k\xC3\xB6r"; const int mix = gn(1); to(osc(W_SAW, rost ? -6.f : -7.f, 1), mix); to(osc(W_SAW, rost ? 6.f : 7.f, 1), mix);
        const float F[3][4] = {{730, 570, 7, 1}, {1090, 840, 9, .6f}, {2440, 2410, 12, .25f}}, FR[3][4] = {{730, 570, 8, 1}, {1090, 840, 10, .55f}, {2440, 2410, 12, .22f}};
        for (int i = 0; i < 3; ++i) { const float* q = rost ? FR[i] : F[i]; const int b = G.biquad(BQ_BP, q[0], q[2]);
            if (rost) { Param& P = G.param(b, P0); P.setValueAtTime(q[0], t); P.setTargetAtTime(q[1], t + .02, .07f); }
            const int gg = gn(q[3] * (rost ? 2.6f : 2.4f)); to(mix, b); to(b, gg); to(gg, vf); } }
    else if (nm == "sinus") { to(osc(W_SINE, 0, 1), vf); const int h = gn(.06f); to(osc(W_SINE, 0, 2), h); to(h, vf); }
    else if (nm == "mallet") { const int car = osc(W_SINE, 0, 1), m = osc(W_SINE, 0, 1); fm(car, m, f * 2.2f * v, f * .15f * v, .011f);
        const int hg = gn(0); { Param& P = G.param(hg, P0); P.setValueAtTime(.12f * v, t); P.setTargetAtTime(0, t, .012f); } to(osc(W_SINE, 0, 3), hg); to(hg, vf); to(car, vf);
        const int nz = G.noise(t, t + .06, 0), bp = G.biquad(BQ_BP, std::min(9000.f, std::max(2200.f, f * 6)), 1.4f), ng = gn(0);
        { Param& P = G.param(ng, P0); P.setValueAtTime(.12f * v, t); P.setTargetAtTime(0, t + .001, .007f); } to(nz, bp); to(bp, ng); to(ng, vf); }
    else if (nm == "stack") { to(osc(W_SAW, -11, 1), vf); to(osc(W_SAW, 11, 1), vf); const int up = gn(.34f), lo = gn(.22f); to(osc(W_SAW, 4, 2), up); to(up, vf); to(osc(W_SQUARE, 0, .5f), lo); to(lo, vf); }
    else if (nm == "moln") { to(osc(W_SINE, -7, 1), vf); to(osc(W_SINE, 7, 1), vf); const int tg = gn(.16f); to(osc(W_TRI, 0, 2), tg); to(tg, vf);
        const int nz = G.noise(t, t + .4, 0), bp = G.biquad(BQ_BP, std::min(12000.f, f * 3), 3), ng = gn(0);
        { Param& P = G.param(ng, P0); P.setValueAtTime(.09f * v, t); P.setTargetAtTime(0, t + .01, .05f); } to(nz, bp); to(bp, ng); to(ng, vf); }
    // the scoop: the oscillators start a little flat and slide up (the recipes that have it)
    if (fr) { for (int i = 0; i < nos; ++i) { Param& P = G.param(os[i], P0); P.cancelAndHold(t); P.setValueAtTime(osF[i] * fr, t); P.setTargetAtTime(osF[i], t, .028f); } }   // a glide: from the last note's pitch
    else if (sc > 0) { const float amt = (18.f * .45f + 6.f) * sc; for (int i = 0; i < nos; ++i) { Param& P = G.param(os[i], P1); const float d = P.valueAt(t); P.cancelScheduledValues(t); P.setValueAtTime(d - amt, t); P.linearRampToValueAtTime(d, t + .07); } }
    const float p = pk * vel, su = envS(K.s, sus);
    { Param& P = G.param(va, P0); P.setValueAtTime(fr ? p * .7f : 0, t); P.linearRampToValueAtTime(p, t + (fr ? .012f : AT)); P.setTargetAtTime(p * su, t + AT, TAU); P.setTargetAtTime(0, end - .004, RT); }
    G.connect(vf, va); G.connect(va, pn); G.toOut(pn);
    G.finalize(stop + .02);
    gVa_[gi] = va; gRt_[gi] = RT; gStp_[gi] = stp;
    return gi;
}

// a sampler note: the page's E.freeSmp – the slice (or kit sound) nearest the note, pitched to it
// a rendered instrument note (web E.free, INS branch): the note's own buffer, else the nearest within 7 semitones pitched to it
int StxTrack::insNote(double t, int ii, int n, float vel, float dur, float ton, float lenK, float pan, int fromN) {
    if (!st || n < 0 || n > 127) return 0; const StxIns& I = st->ins[ii]; const StxInsDef& D = stxInsDefs()[ii];
    const SampleData* bf = I.b[n]; bool mono = I.mono[n]; double pr = 1;
    if (!bf) { if (want) want->push((uint16_t)(ii * 128 + n));
        for (int dd = 1; dd <= 7 && !bf; ++dd) for (int m : {n - dd, n + dd}) if (m >= 0 && m < 128 && I.b[m]) { bf = I.b[m]; mono = I.mono[m]; pr = std::exp2((n - m) / 12.0); break; } }
    if (!bf || bf->frames < 2) return 0;
    const float tl = K.tail, ring = D.rel + lenK * .6f + tl * .45f, base = 160.f * std::exp2(.34f * 6.6f);
    int s = 0; double oe = 1e18; for (int i = 0; i < (int)sv_.size(); ++i) { if (!sv_[i].on) { s = i; break; } if (sv_[i].t0 < oe) { oe = sv_[i].t0; s = i; } }
    SmpV& V = sv_[s]; V = SmpV{}; V.on = true; V.ins = true; V.buf = bf; V.mono = mono; V.pos = 0; V.rateTo = pr; V.rate = fromN >= 0 ? pr * std::exp2((fromN - n) / 12.0) : pr; V.t0 = t; V.toLane = !D.sub && sound.compare(0, 2, "s:") != 0;
    bq(0, std::min(19000.f, base * 2.6f * std::exp2((ton - .5f) * 3) * (.55f + vel * .75f)), .45f, 0, sr_, V.lpc);
    V.pk = D.pk * vel; V.at = envT(K.a, .001f, .001f, 2.5f); V.sl = envS(K.s, 1); V.dtau = envT(K.d, .35f, .01f, 4); V.rtau = envT(K.r, std::max(.02f, ring / 3), .004f, 2.5f);
    V.e = V.at > .0015f ? 0.f : V.pk; V.live = curLive_; V.liveAny = curLive_ >= 0; V.nEnd = t + dur; V.end = t + dur + V.rtau * 6 + .1; V.len = V.end - t;
    pan = std::max(-1.f, std::min(1.f, pan));   // StereoPanner: a mono buffer pans equal power, a stereo one keeps its sides
    V.pan = pan;
    if (mono) { const float x = (pan + 1) * .5f; V.pl = std::cos(x * kPi * .5f); V.pr = std::sin(x * kPi * .5f); }
    else { const float x = pan <= 0 ? pan + 1 : pan; V.pl = std::cos(x * kPi * .5f); V.pr = std::sin(x * kPi * .5f); }
    return -(s + 1);
}

void StxTrack::cutVoice(int h, double at, float fd) {   // the page's cut of the last note in a glide: hold, then a straight line to 0
    if (h >= 0) { if (h < kVoices && g_[h].active() && !cut_[h]) { cut_[h] = true; g_[h].cut(at, fd); } return; }
    SmpV& v = sv_[-h - 1]; if (v.on && v.ckStep == 0) { v.ckT = at; v.ckStep = 1.f / std::max(1.f, fd * sr_); v.end = std::min(v.end, at + fd + .01); }
}

void StxTrack::sampleNote(double t, int n, float vel, float dur) {
    if (!st || slot < 0 || slot > 1) return; const StxSlot& Q = st->smp[slot]; if (!Q.valid || Q.nsl <= 0) return;
    int cand[48]; int nc = 0; for (int i = 0; i < Q.nsl; ++i) if (!Q.kit || dur >= .5f || !Q.sl[i].whole) cand[nc++] = i;
    if (!nc) for (int i = 0; i < Q.nsl; ++i) cand[nc++] = i;
    std::stable_sort(cand, cand + nc, [&](int a, int b) { return std::abs(n - Q.sl[a].n) < std::abs(n - Q.sl[b].n); });   // stable, like the page's sort
    int near[48]; int nn = 0; for (int i = 0; i < nc; ++i) if (std::abs(n - Q.sl[cand[i]].n) <= 1.5f) near[nn++] = cand[i];
    const int pick = nn > 1 ? near[(((long long)n * 7919 + (long long)std::llround(t * 1000)) % nn + nn) % nn] : cand[0];
    const StxSlice& x = Q.sl[pick]; const SampleData* buf = Q.kit ? x.buf : Q.buf; if (!buf || buf->frames < 2) return;
    const float bd = (float)(n - x.n); const double rate = std::exp2(bd / 12.0);
    const double a0 = Q.kit ? 0 : x.a, b1 = Q.kit ? buf->frames / (double)sr_ : x.b;
    const double len = std::min((b1 - a0) / rate, (double)dur + (Q.ett ? .25 : 0)); if (len < .02) return;
    int s = 0; double oe = 1e18; for (int i = 0; i < (int)sv_.size(); ++i) { if (!sv_[i].on) { s = i; break; } if (sv_[i].t0 < oe) { oe = sv_[i].t0; s = i; } }
    SmpV& V = sv_[s]; V = SmpV{}; V.on = true; V.buf = buf; V.pos = a0 * sr_; V.rate = rate; V.t0 = t; V.len = len; V.end = t + len + .02; V.live = curLive_; V.liveAny = curLive_ >= 0;
    V.pv = Q.norm * .78f * std::pow(Q.lv / .75f, 2.f) * std::min(1.f, vel / .85f);
    bq(1, Q.bass ? 30.f : 150.f, .6f, 0, sr_, V.hpc);
}

void StxTrack::process(float* L, float* R, int frames) {
    const double dt = 1.0 / sr_;
    float inL[128], inR[128], sbL[128], sbR[128]; frames = std::min(frames, 128);
    std::memset(inL, 0, sizeof(float) * frames); std::memset(inR, 0, sizeof(float) * frames); std::memset(sbL, 0, sizeof(float) * frames); std::memset(sbR, 0, sizeof(float) * frames);
    const bool subPath = sampler || sound.compare(0, 2, "s:") == 0;
    for (int i = 0; i < frames; ++i) {
        const double t = now_ + i * dt;
        for (int k = 0; k < nPend_; ++k) if (pend_[k].off == i) {
            if (pend_[k].rel) { doRelease(pend_[k].note, t); continue; }
            const Pend& P = pend_[k]; const StxKnobs K0 = K; curLive_ = P.live;
            if (!sampler && mod && mod->rowsAny) {   // the note's knobs with the modulation, as the page builds them (see mod above)
                const float rnd = rng_.uni() * 2 - 1, nl = std::max(.05f, P.len);
                auto field = [](StxKnobs& o, const char* d) -> float* {
#define KF(f) if (!std::strcmp(d, #f)) return &o.f;
                    KF(drv) KF(br) KF(tejp) KF(ton) KF(len) KF(tail) KF(vol) KF(a) KF(d) KF(s) KF(r) KF(eko)
#undef KF
                    return nullptr; };
                StxKnobs sh = shared;
                for (int q = 0; q < mod->nrows; ++q) { const ModSet::Row& R = mod->rows[q]; if (!R.amt || R.x != ModSet::XNONE || R.pitch) continue; float* f = field(sh, R.dst); if (!f) continue;
                    float x = std::max(0.f, std::min(R.max, *f + R.amt * modSrcOf(*mod, R.src, t, t, nl, P.vel, rnd, bpm, modT0) * R.max)); if (R.step > 0) x = std::round(x / R.step) * R.step; *f = x; }
                StxKnobs kn = sh;   // the track's own knobs over the moved shared ones
                { const char* kn12[12] = {"drv", "br", "tejp", "ton", "len", "tail", "vol", "a", "d", "s", "r", "eko"}; for (int q = 0; q < 12; ++q) if (mask & (1u << q)) *field(kn, kn12[q]) = *field(K, kn12[q]); }
                for (int q = 0; q < mod->nrows; ++q) { const ModSet::Row& R = mod->rows[q]; if (!R.amt || R.x != ModSet::XNONE || R.pitch) continue; float* f = field(kn, R.dst); if (!f) continue;
                    *f = std::max(0.f, std::min(1.f, *f + R.amt * modSrcOf(*mod, R.src, t, t, nl, P.vel, rnd, bpm, modT0))); }
                K = kn;
            }
            stepCut(t);
            int ns[6]; for (int j = 0; j < P.n; ++j) { int v = P.note + P.iv[j], q = j; while (q > 0 && ns[q - 1] > v) { ns[q] = ns[q - 1]; --q; } ns[q] = v; }   // sorted, low to high
            const float br = K.br, d = std::max(.03f, P.len);
            for (int j = 0; j < P.n; ++j) {
                float pan = 0; const int n = P.n;
                if (k_ == 1 || !kInRL[k_]) pan = n > 1 ? ((float)j / (n - 1) * 2 - 1) * std::min(1.f, br * 1.1f) * .9f : 0;
                else if (k_ == 3) pan = n > 1 ? (j % 2 ? 1.f : -1.f) * .4f * br : 0;
                else if (k_ == 2) { leadSide_ = -leadSide_; pan = leadSide_ * .5f * br; }
                const float nn = ns[j] + tune;
                if (sampler) sampleNote(t, (int)std::lround(nn), std::min(1.f, P.vel), d);
                else { const float ton = std::max(0.f, std::min(1.f, tone + (K.ton - .34f) * 2.2f)), lenK = std::max(0.f, std::min(1.f, K.len + (decay - .5f) * .9f));
                       const int n0 = (int)std::lround(nn);
                       if (!P.hasGl) note(t, n0, std::min(1.f, P.vel), d, ton, lenK, pan);
                       else {   // a glide (the Starter's top line or a drawn one): each note in the chain starts at the last one's pitch and slides in, the last one is cut
                           const Glide& G = P.gl; const int off = n0 - G.n0, ns = std::min(G.n, 16) + 1; double st[17]; int sn[17];
                           st[0] = t; sn[0] = n0; for (int q = 1; q < ns; ++q) { st[q] = t + G.at[q - 1] * G.sd; sn[q] = G.note[q - 1] + off; }
                           int prev = 0; bool hasPrev = false;
                           for (int q = 0; q < ns; ++q) { const float dq = (float)std::max(.03, (q + 1 < ns ? st[q + 1] : t + d) - st[q]);
                               if (hasPrev) cutVoice(prev, st[q], .012f);
                               prev = note(st[q], sn[q], q ? std::min(1.f, P.vel * .92f) : std::min(1.f, P.vel), dq, ton, lenK, pan, q ? sn[q - 1] : -1); hasPrev = true; } } }
            }
            K = K0; curLive_ = -1;
        }
        float l = 0, r = 0; for (auto& g : g_) if (g.active()) g.tick(t, l, r);
        if (subPath) { sbL[i] += l; sbR[i] += r; } else { inL[i] += l; inR[i] += r; }
        for (auto& V : sv_) if (V.on && V.ins) {   // a rendered instrument note
            const double el = t - V.t0; if (el < 0) continue; if (t >= V.end) { V.on = false; continue; }
            if (t < V.nEnd) { if (el < V.at && V.at > .0015f) V.e = V.pk * (float)(el / V.at); else if (V.sl < .999f) V.e += (V.pk * V.sl - V.e) * (1 - std::exp(-(float)dt / V.dtau)); else V.e = V.pk; }
            else V.e *= std::exp(-(float)dt / V.rtau);
            if (V.ckStep > 0 && t >= V.ckT) V.ck = std::max(0.f, V.ck - V.ckStep);
            const int i0 = (int)V.pos; if (i0 + 1 >= V.buf->frames) { V.on = false; continue; } const float fr = (float)(V.pos - i0); V.pos += V.rate;
            if (V.rate != V.rateTo) V.rate += (V.rateTo - V.rate) * (1 - std::exp(-dt / .028));   // a glide into the note
            const float g = V.e * V.ck;
            float a = run(V.lpc, V.lz[0], V.buf->L[i0] * (1 - fr) + V.buf->L[i0 + 1] * fr) * g, b = a;
            if (!V.mono) b = run(V.lpc, V.lz[1], V.buf->R[i0] * (1 - fr) + V.buf->R[i0 + 1] * fr) * g;
            float l, r;
            if (V.mono) { l = a * V.pl; r = a * V.pr; }
            else if (V.pan <= 0) { l = a + b * V.pl; r = b * V.pr; }   // the spec's stereo law
            else { l = a * V.pl; r = b + a * V.pr; }
            if (V.toLane) { inL[i] += l; inR[i] += r; } else { sbL[i] += l; sbR[i] += r; }
        }
        for (auto& V : sv_) if (V.on && !V.ins) {
            const double el = t - V.t0; if (el < 0) continue; if (t >= V.end) { V.on = false; continue; }
            float g = 0; const double hold = std::max(.004, V.len - .016);
            if (el < .003) g = V.pv * (float)(el / .003); else if (el < hold) g = V.pv; else if (el < V.len) g = V.pv * (float)(1 - (el - hold) / (V.len - hold)); else g = 0;
            if (V.ckStep > 0 && t >= V.ckT) { V.ck = std::max(0.f, V.ck - V.ckStep); }
            const int i0 = (int)V.pos; if (i0 + 1 >= V.buf->frames) { V.on = false; continue; } const float fr = (float)(V.pos - i0);
            float a = V.buf->L[i0] * (1 - fr) + V.buf->L[i0 + 1] * fr, b = V.buf->R[i0] * (1 - fr) + V.buf->R[i0 + 1] * fr; V.pos += V.rate;
            a = run(V.hpc, V.z[0], a * g) * V.ck; b = run(V.hpc, V.z[1], b * g) * V.ck; sbL[i] += a; sbR[i] += b;
        }
    }
    nPend_ = 0; now_ += frames * dt;
    // the lane: the role's EQ on the chord voices, the subs and samples straight; then the level (the shared volume² × .8 …)
    level_ = shared_vol * shared_vol * .8f * kRL[k_] / kDefLevel[k_] * kCal[k_];
    for (int i = 0; i < frames; ++i) {
        float a = inL[i], b = inR[i];
        for (int e = 0; e < nEq_; ++e) { a = run(eqc_[e], eqz_[e][0], a); b = run(eqc_[e], eqz_[e][1], b); }
        L[i] += (a + sbL[i]) * level_; R[i] += (b + sbR[i]) * level_;
    }
}

// ============================================================================ the shared chain
static void stxBQ(int hp, float f, float qdb, float sr, float* c);
void StxBus::prepare(float sr) {
    sr_ = sr;
    for (int c = 0; c < 2; ++c) { cL_[c].init((int)(sr * .06)); cR_[c].init((int)(sr * .06)); wow_[c].init((int)(sr * .3)); osD_[c] = OS2{}; osT_[c] = OS2{}; rIn_[c].assign(128, 0.f); rOut_[c].assign(128, 0.f); }
    eG_.reset(1.f); rG_.reset(1.f); eSO_.reset(0.f); eSEnd_ = -1;
    atmG_.reset(0.f); atmK_ = -1; atmPos_ = 0; atmOn_ = false; for (auto& v : sv_) v = SwVoice{}; sw_.assign(128, 0.f); atmL_.assign(128, 0.f); atmR_.assign(128, 0.f);
    stxBQ(1, 110.f, .5f, sr, swHp_); swHz_[0] = swHz_[1] = 0; WebWaves::get();
    eDl_.init((int)(sr * 2.05)); eDr_.init((int)(sr * 2.05)); phCh_ = phW1_ = phW2_ = 0; eFb_ = 0;
    std::memset(fltZ_, 0, sizeof fltZ_); std::memset(chHpZ_, 0, sizeof chHpZ_); std::memset(tlpZ_, 0, sizeof tlpZ_); std::memset(airZ_, 0, sizeof airZ_); std::memset(sHpZ_, 0, sizeof sHpZ_); std::memset(eLpZ_, 0, sizeof eLpZ_);
    bq(1, 240, .5f, 0, sr, chHp_); bq(3, 7000, 1, 3, sr, air_); bq(1, 300, 1, 0, sr, sHp_); bq(0, 2300, 1, 0, sr, eLp_);
    // the Starter's room: 1.1 s of soft noise (lowpassed twice), 10 ms fade-in, decay τ .17 s, normalised like a ConvolverNode
    { const int Lr = (int)std::lround(sr * 1.1); std::vector<float> a(Lr), b(Lr); Noise nz; nz.seed(0x57A12u);
      for (int ch = 0; ch < 2; ++ch) { float lp = 0, lp2 = 0; std::vector<float>& d = ch ? b : a;
        for (int i = 0; i < Lr; ++i) { const float t = i / sr; lp += (nz.next() - lp) * .2f; lp2 += (lp - lp2) * .35f; d[i] = lp2 * std::exp(-t / .17f) * (t < .01f ? t / .01f : 1.f); } }
      room_.setIR(a.data(), b.data(), Lr, sr, true); }
    preV_ = postV_ = dpre_ = dpost_ = tpre_ = tpost_ = snd_ = cw_ = chD_ = eS_ = rS_ = eVol_ = Sm{};
    eTime_ = Sm{}; eTime_.v = eTime_.to = 128.f / sr;   // web: a new DelayNode starts at 0, held to one render quantum inside the feedback loop, until the first tick sets it pumpE_.reset(1.f); pumpG_.reset(1.f);
    apply(); preV_.v = preV_.to; postV_.v = postV_.to; dpre_.v = dpre_.to; dpost_.v = dpost_.to; tpre_.v = tpre_.to; tpost_.v = tpost_.to; snd_.v = snd_.to; cw_.v = cw_.to; chD_.v = chD_.to; eS_.v = eS_.to; rS_.v = rS_.to; eVol_.v = eVol_.to;
    fltF_ = fltT_; tlpF_ = tlpT_; bq(0, fltF_, .6f, 0, sr_, flt_); bq(0, tlpF_, .5f, 0, sr_, tlp_);
}

void StxBus::apply() {
    const float v = std::max(.05f, K.vol * K.vol * .8f), sr = sr_;
    preV_.set(1 / v, .03f, sr); postV_.set(v, .03f, sr);
    const float fo = st ? st->fo : 3.4f; fltT_ = 160.f * std::exp2(K.ton * 6.6f) * fo;
    auto oldG = [](float k) { return k / std::tanh(k); };
    drvOn_ = K.drv > .01f; drvG_ = 1 + K.drv * 2.6f; drvO_ = 0;
    dpre_.set(drvOn_ ? .5f * (1 + K.drv * .8f) : 1.f, .03f, sr);
    dpost_.set((drvOn_ ? 2.f / (1 + K.drv * .45f) : 1.f) * (K.drv > .01f ? oldG(1 + K.drv * 1.3f * 6) / (1 + K.drv * 1.1f) : 1.f), .03f, sr);
    tapeOn_ = K.tejp > .01f; satG_ = 1 + K.tejp * 1.1f; satO_ = .05f * K.tejp;
    tpre_.set(tapeOn_ ? .5f : 1.f, .03f, sr); tpost_.set((tapeOn_ ? 2.f : 1.f) * oldG(1 + K.tejp * 3.2f), .03f, sr);
    tlpT_ = 16000 - K.tejp * 9500; wg1_ = K.tejp * .0011f; wg2_ = K.tejp * .00012f;
    snd_.set(K.eko, .05f, sr); cw_.set(K.br * .75f, .05f, sr); chD_.set(1 - K.br * .3f, .05f, sr);
    const StxState S = st ? *st : StxState{};
    eS_.set(S.eng ? S.eko * .7f : 0.f, .03f, sr); rS_.set(S.eng ? S.rum * .9f : 0.f, .03f, sr); if (S.muteAll) eVol_.set(0.f, .015f, sr); else eVol_.set(S.vol * S.vol * .8f, .03f, sr);   // web 205: a mute / a solo that leaves the Starter out silences its own output
}

void StxBus::tick(double t, int gs, double sd) {
    static const StxState kNone{}; const StxState& S = st ? *st : kNone;
    if (!S.on && !(S.pump > .01f && S.eng)) return;   // web: the Starter's tick runs only while it plays, or for its pump once it exists
    eTime_.set((float)std::min(1.9, sd * 3), .05f, sr_);
    const int s = ((gs % 16) + 16) % 16, Lg = ((gs % 64) + 64) % 64, b = Lg >> 4;
    if (s == 0 && S.eng) { eS_.v = eS_.to = S.eko * .7f;   // the echo send resets at the bar
        if (eSEnd_ >= 0) { compact(eSO_, t); eSO_.cancelAndHold(t); eSO_.setValueAtTime(S.eko * .7f, t); eSEnd_ = std::max(eSEnd_, t); } }
    if (s % 4 == 0 && S.pump > .01f) {             // the beat pump (on the Starter's echo/room and on the tracks' shared chain)
        for (WebParam* g : {&pumpE_, &pumpG_}) {
            compact(*g, t);
            g->cancelAndHold(t); g->setTargetAtTime(1 - std::min(.85f, S.pump * .9f), t, .003f); g->setTargetAtTime(1, t + .016, (float)(sd * 4 * .16));
        }
    }
    if (S.eng && (S.atm > 0 || atmOn_)) {   // web stxTick: E.atmSet(kind, atm²·.6, t) – a new kind starts its loop from the top
        if (S.atmK != atmK_) { atmK_ = S.atmK; atmPos_ = 0; } atmOn_ = true;
        compact(atmG_, t); atmG_.setTargetAtTime(S.atm * S.atm * .6f, t, .4f); }
    if (!S.on || !S.eng) return;
    if ((S.fx & (1u << 9)) && S.sw[Lg].nn) swell(t, S.sw[Lg], S.sw[Lg].l * sd);   // the swell written into the loop
    // the echo throw (fx 6): on the last hit of bars 1 and 3 the echo send jumps to .95 for most of a step
    if ((S.fx & (1u << 6)) && (b == 0 || b == 2) && s == S.lx[b]) {
        if (eSEnd_ < 0) eSO_.reset(eS_.v);
        compact(eSO_, t); eSO_.setValueAtTime(.95f, t); eSO_.setValueAtTime(S.eko * .7f, t + sd * .9); eSEnd_ = std::max(eSEnd_, t + sd * .9);
    }
    // the phrase gates: the echo and room fade out when the phrase stops, and come back when it starts
    const bool ev0 = (S.steps >> Lg) & 1, pv = (S.steps >> ((Lg + 63) % 64)) & 1;
    if (!ev0 && pv) { const bool thr = (S.fx & (1u << 6)) && (b == 0 || b == 2) && S.lx[b] == s - 1; const float tl = S.tail;
        compact(rG_, t); rG_.setTargetAtTime(0, t, .035f + tl * .5f); if (!thr) { compact(eG_, t); eG_.setTargetAtTime(0, t, .045f + tl * .6f); } }
    else if (ev0 && !pv) for (WebParam* g : {&eG_, &rG_}) { compact(*g, t); g->cancelAndHold(t); g->setTargetAtTime(1, t, .006f); }
}
void StxBus::live6(bool on, double t) {
    static const StxState kNone{}; const StxState& S = st ? *st : kNone;
    if (eSEnd_ < 0) eSO_.reset(eS_.v);
    compact(eSO_, t); eSO_.cancelAndHold(t); eSO_.setTargetAtTime(on ? .95f : S.eko * .7f, t, on ? .01f : .08f); eSEnd_ = on ? 1e18 : t + .8;
    for (WebParam* g : {&eG_, &rG_}) { compact(*g, t); g->cancelAndHold(t); g->setTargetAtTime(1, t, .01f); }
}
static void stxBQ(int hp, float f, float qdb, float sr, float* c) { f = std::max(1.f, std::min(sr * .5f - 1, f)); const float w = 6.28318530718f * f / sr, cs = std::cos(w), al = std::sin(w) / (2 * std::pow(10.f, qdb / 20)), a0 = 1 + al;
    if (hp) { c[0] = (1 + cs) * .5f / a0; c[1] = -(1 + cs) / a0; } else { c[0] = (1 - cs) * .5f / a0; c[1] = (1 - cs) / a0; } c[2] = c[0]; c[3] = -2 * cs / a0; c[4] = (1 - al) / a0; }
static inline float stxRun(const float* c, float* z, float v) { const float y = c[0] * v + z[0]; z[0] = c[1] * v - c[3] * y + z[1]; z[1] = c[2] * v - c[4] * y; return y; }
void StxBus::swell(double t, const StxState::Sw& w, double dur) {   // web E.swell(t, ns, dur)
    static const StxState kNone{}; const StxState& S = st ? *st : kNone;
    const double end = t + dur; const float k = 1.f / std::sqrt((float)std::max<int>(1, w.nn)), fd = .006f + S.tail * .045f;
    for (auto& v : sv_) if (v.on && !v.cut && t > v.t0 + 1e-4) { v.cut = true; v.ck.reset(1.f); v.ck.setValueAtTime(1, t); v.ck.linearRampToValueAtTime(0, t + fd); v.end = std::min(v.end, t + fd); }   // E.choke('sw', t)
    const float base = 160.f * std::pow(2.f, S.ton * 6.6f);
    for (int q = 0; q < w.nn; ++q) {
        SwVoice* v = nullptr; for (auto& x : sv_) if (!x.on) { v = &x; break; } if (!v) break;
        *v = SwVoice{}; v->on = true; v->t0 = t; v->end = end;
        { const long long f0 = (long long)std::llround(t * sr_), o = f0 % 128; v->qEnd = o ? (double)(f0 + std::min<long long>(o, 128 - o)) / sr_ - .5 / sr_ : t; }   // Chrome: the first frames of a mid-quantum start run at the default 440 Hz, no detune (as in wg)
        const float f = 440.f * std::pow(2.f, (w.ns[q] + 12 - 69) / 12.f);
        for (int o = 0; o < 2; ++o) v->inc[o] = f * std::pow(2.f, (o ? 9.f : -9.f) / 1200.f) / sr_;
        stxBQ(1, 500.f, 1.f, sr_, v->hp);
        v->lf.reset(600.f); v->lf.setValueAtTime(600.f, t); v->lf.exponentialRampToValueAtTime(std::min(9000.f, base * 3), end);
        v->g.reset(0.f); v->g.setValueAtTime(.0004f, t); v->g.exponentialRampToValueAtTime(.11f * k, end - .012); v->g.linearRampToValueAtTime(0.f, end);
    }
}
void StxBus::live9(bool on, double t, double sd) { static const StxState kNone{}; const StxState& S = st ? *st : kNone; if (on && S.sw0.nn) swell(t + .01, S.sw0, sd * 4); }
// (v358) the bed's level for the steps already scheduled ahead (the look-ahead, up to ~.1 s past the stop) is cancelled first:
// those later "level up" events came after this fade and brought the bed back for good – after a stop the vinyl/rain/room noise
// stayed on the synth bus forever (iPad: noise on synth and the Starter's "total" with nothing playing, even in a new project)
void StxBus::stopAtm(double t) { if (atmOn_) { compact(atmG_, t); atmG_.cancelAndHold(t); atmG_.setTargetAtTime(0.f, t, .3f); } }
void StxBus::kill(double t) {
    for (WebParam* g : {&eG_, &rG_, &pumpE_}) { compact(*g, t); g->cancelAndHold(t); g->setTargetAtTime(1, t, .02f); }
}

void StxBus::process(const float* pL, const float* pR, const float* dL, const float* dR, float* outL, float* outR, int n, double t0) {
    // the slow parameters move once a block (their own smoothing is τ .03–.05 s)
    if (std::fabs(fltT_ - fltF_) > .5f) { fltF_ += (fltT_ - fltF_) * std::min(1.f, 128.f / (.03f * sr_)); bq(0, fltF_, .6f, 0, sr_, flt_); }
    if (std::fabs(tlpT_ - tlpF_) > .5f) { tlpF_ += (tlpT_ - tlpF_) * std::min(1.f, 128.f / (.05f * sr_)); bq(0, tlpF_, .5f, 0, sr_, tlp_); }
    const double dt = 1.0 / sr_; const float kTwo = 2.f * kPi;
    // the swell's voices (mono) → its layer gain → the layer EQ (highpass 110) → a centred panner, into the drive input after its pre gain
    static const StxState kNone{}; const StxState& St = st ? *st : kNone;
    bool swAny = false; for (auto& v : sv_) if (v.on) swAny = true;
    if (St.muteAck) swG_.set(0.f, .015f, sr_); else swG_.set(St.lsAck, .03f, sr_);   // the chord layer's gain (E.lg.sw), silenced with the chord layer
    if (swAny) { const WebWaves& W = WebWaves::get();
        for (int i = 0; i < n; ++i) { const double t = t0 + i * dt; float m = 0;
            for (auto& v : sv_) { if (!v.on || t < v.t0) continue; if (t > v.end + .1) { v.on = false; continue; }
                if (((i & 15) == 0) || v.lastF < 0) { const float f = v.lf.valueAt(t); if (std::fabs(f - v.lastF) > .05f) { stxBQ(0, f, 1.f, sr_, v.lc); v.lastF = f; } }
                float x = 0; const bool q = t < v.qEnd; for (int o = 0; o < 2; ++o) { const float in = q ? 440.f / sr_ : v.inc[o]; x += W.read(WebWaves::Saw, v.ph[o], in); v.ph[o] += in; if (v.ph[o] >= 1) v.ph[o] -= 1; }
                x = stxRun(v.hp, v.hz, x); x = stxRun(v.lc, v.lz, x); m += x * v.g.valueAt(t) * v.ck.valueAt(t); }
            sw_[i] = stxRun(swHp_, swHz_, m * swG_.next()) * .70710678f; } }
    // the atmosphere bed, looped
    const bool atm = atmOn_ && St.atmBuf && St.atmBuf->frames > 0;
    if (atm) { const SampleData& B = *St.atmBuf; const int F = B.frames;
        for (int i = 0; i < n; ++i) { const double t = t0 + i * dt; const float g = atmG_.valueAt(t); const int p = (int)(atmPos_ % F);
            atmL_[i] = B.L[p] * g; atmR_[i] = (B.R.empty() ? B.L[p] : B.R[p]) * g; ++atmPos_; } }
    else if (atmOn_) atmPos_ += n;
    for (int i = 0; i < n; ++i) {
        const double t = t0 + i * dt;
        const float preV = preV_.next(), postV = postV_.next(), dpre = dpre_.next(), dpost = dpost_.next(), tpre = tpre_.next(), tpost = tpost_.next();
        const float snd = snd_.next(), cw = cw_.next(), chD = chD_.next(), eS0 = eS_.next(), rS = rS_.next(), eVol = eVol_.next(), eT = eTime_.next();
        const float lfoCh = std::sin(kTwo * (float)phCh_), w1 = std::sin(kTwo * (float)phW1_), w2 = std::sin(kTwo * (float)phW2_);
        phCh_ += .52 * dt; phW1_ += .47 * dt; phW2_ += 1.9 * dt; if (phCh_ > 1) phCh_ -= 1; if (phW1_ > 1) phW1_ -= 1; if (phW2_ > 1) phW2_ -= 1;
        float mix[2], chIn[2];
        for (int c = 0; c < 2; ++c) {
            float x = ((c ? pR : pL)[i] * preV + (swAny ? sw_[i] : 0.f)) * dpre;
            if (drvOn_) {   // drive: softCurve(1 + drv·2.6, 0) on a 2x WaveShaper
                OS2& o = osD_[c]; const float mid = .5f * (o.up + x); o.up = x;
                auto f = [&](float u) { u = std::max(-1.f, std::min(1.f, u)); return std::tanh(drvG_ * 2 * u) / drvG_ / 2; };
                const float y = o.dec.process(f(mid), f(x)); const float out = o.lat[o.li]; o.lat[o.li] = y; x = out;
            }
            x *= dpost; x = run(flt_, fltZ_[c], x);
            chIn[c] = run(chHp_, chHpZ_[c], x); mix[c] = x * chD;
        }
        if (drvOn_) for (int c = 0; c < 2; ++c) osD_[c].li = osD_[c].li + 1 >= 112 ? 0 : osD_[c].li + 1;
        // chorus: two delays (6.8 and 12.7 ms) swinging ±1.2 ms in opposite directions, each summed to mono, left and right
        { float a = 0, b = 0; const double dl = (.0068 + .0012 * lfoCh) * sr_, dr = (.0127 - .0012 * lfoCh) * sr_;
          for (int c = 0; c < 2; ++c) { cL_[c].push(chIn[c]); cR_[c].push(chIn[c]); a += cL_[c].read(dl); b += cR_[c].read(dr); }
          mix[0] += a * .5f * cw; mix[1] += b * .5f * cw; }
        mix[0] += dL[i] * preV; mix[1] += dR[i] * preV;
        // tape: wow (16 ms ± the two slow sines), saturation, roll-off, air, the level back, the pump
        const double wd = (.016 + wg1_ * w1 + wg2_ * w2) * sr_; const float pg = pumpG_.empty() ? 1.f : pumpG_.valueAt(t);
        float air[2];
        for (int c = 0; c < 2; ++c) {
            wow_[c].push(mix[c]); float x = wow_[c].read(wd) * tpre;
            if (tapeOn_) {
                OS2& o = osT_[c]; const float mid = .5f * (o.up + x); o.up = x;
                auto f = [&](float u) { u = std::max(-1.f, std::min(1.f, u)); return (std::tanh(satG_ * (2 * u + satO_)) / satG_ - std::tanh(satG_ * satO_) / satG_) / 2; };
                const float y = o.dec.process(f(mid), f(x)); const float out = o.lat[o.li]; o.lat[o.li] = y; x = out;
            }
            x *= tpost; x = run(tlp_, tlpZ_[c], x); x = run(air_, airZ_[c], x); air[c] = x;
            (c ? outR : outL)[i] += x * postV * pg;
        }
        if (tapeOn_) for (int c = 0; c < 2; ++c) osT_[c].li = osT_[c].li + 1 >= 112 ? 0 : osT_[c].li + 1;
        // the Starter's echo and room, fed from the air (the "eko" knob), through its 300 Hz highpass
        const float aL = atm ? atmL_[i] : 0.f, aR = atm ? atmR_[i] : 0.f;   // E.post: the bed, into the echo / room and straight out
        float hs[2]; for (int c = 0; c < 2; ++c) hs[c] = run(sHp_, sHpZ_[c], air[c] * snd + (c ? aR : aL));
        float eS = eS0; if (eSEnd_ >= 0) { eS = eSO_.valueAt(t); if (t > eSEnd_) { eS_.v = eS; eSEnd_ = -1; } }   // the throw / bar reset, timed
        const float ein = (hs[0] + hs[1]) * .5f * eS; const double ed = std::max(1.0, (double)eT * sr_);
        eDl_.push(ein + .28f * eFb_); const float dlo = eDl_.read(ed); const float fl = run(eLp_, eLpZ_, dlo); eDr_.push(fl); const float dro = eDr_.read(ed); eFb_ = dro;
        float eo[2] = {dlo * .75f, dro * .75f};
        rIn_[0][i] = hs[0] * rS; rIn_[1][i] = hs[1] * rS;
        const float pe = pumpE_.empty() ? 1.f : pumpE_.valueAt(t), eg = eG_.empty() ? 1.f : eG_.valueAt(t), rg = rG_.empty() ? 1.f : rG_.valueAt(t);
        outL[i] += (eo[0] * eg + aL) * pe * eVol; outR[i] += (eo[1] * eg + aR) * pe * eVol;
        rOut_[0][i] = pe * eVol * rg;   // keep the pump × volume for the room, added after the block's convolution
    }
    float cl[128] = {}, cr[128] = {}; room_.process(rIn_[0].data(), rIn_[1].data(), cl, cr, n);
    for (int i = 0; i < n; ++i) { outL[i] += cl[i] * .6f * rOut_[0][i]; outR[i] += cr[i] * .6f * rOut_[0][i]; }
}

// ---- Sample+ (web 233 TEX.play / voice) ----
void MsxTrack::trigger(float vel, int note, float len, const int* iv, int n, int offset, int live) {
    if (nPend_ >= (int)pend_.size()) return; Pend& p = pend_[nPend_++]; p.off = offset; p.vel = vel; p.note = note; p.len = len; p.n = std::max(1, std::min(n, 6)); p.live = live; p.rel = false;
    for (int i = 0; i < p.n; ++i) p.iv[i] = n > 0 ? iv[i] : 0;
}
void MsxTrack::releaseLive(int key, int offset) {
    if (nPend_ >= (int)pend_.size()) { doRelease(key, now_); return; }
    Pend& p = pend_[nPend_++]; p = Pend{}; p.off = offset; p.note = key; p.n = 1; p.rel = true;
}
void MsxTrack::doRelease(int key, double t) {   // the note's end is now: its release, then it stops (a loop rings its release, a one-shot too unless it ends first)
    for (auto& o : v_) if (o.on && o.live == key) { o.live = -1; if (o.end > t) { o.end = std::max(t, o.t0); o.jumped = true; o.stop = std::min(o.stop, o.end + o.rel * 2); } }
}
void MsxTrack::voice(const MsxInst& I, double t, float v, int n, float len, float att, float dec, float sus, float rel, int ch) {
    const MsxRegion* R = nullptr; for (int i = 0; i < I.nrg; ++i) if (n >= I.rg[i].lo && n <= I.rg[i].hi) { R = &I.rg[i]; break; }
    if (!R && I.nrg) R = &I.rg[0];
    if (!R || !R->buf || R->buf->frames < 2) return;
    int s = 0; double oe = 1e18; for (int i = 0; i < (int)v_.size(); ++i) { if (!v_[i].on) { s = i; break; } if (v_[i].t0 < oe) { oe = v_[i].t0; s = i; } }
    V& o = v_[s]; o = V{}; o.live = curLive_; o.on = true; o.ch = ch; o.buf = R->buf; o.rate = std::exp2((n - R->root + tune) / 12.0); o.t0 = t;
    o.loop = I.loop && R->loopE > R->loopS + 64 * sr_ / 48000.0; o.loopS = R->loopS; o.loopE = std::min(R->loopE, (double)R->buf->frames - 1);
    const float L = std::max(.02f, len); o.end = t + L; o.lv = std::max(.05f, v) * 1.1f; o.att = att; o.rel = rel;
    o.sus = std::max(0.f, std::min(1.f, sus)); o.dec = std::max(.005f, dec);
    o.decays = o.sus < 1 && o.end > t + o.att;   // else the page sets the full level at the note's end
    const double dur = R->buf->frames / (double)sr_ / o.rate;
    o.stop = o.loop ? o.end + o.rel * 2 : std::min(o.end + o.rel * 2, t + dur + .02);
}
void MsxTrack::process(float* L, float* R, int frames) {
    const double dt = 1.0 / sr_; frames = std::min(frames, 128);
    if (mod) for (auto& c : ch_) if (c.on) modChainKnobs(c, *mod);   // (v500) the efter chain of a sounding note follows its knobs
    const MsxInst* I = st && k_ >= 0 && k_ < (int)st->msx.size() ? &st->msx[k_] : nullptr;
    for (int i = 0; i < frames; ++i) {
        const double t = now_ + i * dt;
        for (int k = 0; k < nPend_; ++k) if (pend_[k].off == i && pend_[k].rel) doRelease(pend_[k].note, t);
        if (I && I->valid) for (int k = 0; k < nPend_; ++k) if (pend_[k].off == i && !pend_[k].rel) {
            const Pend& P = pend_[k]; curLive_ = P.live; const float v = P.vel / (P.n > 1 ? std::sqrt((float)P.n) : 1.f);
            float ka = I->ka, kd = I->kd, ks = I->ks, kr = I->kr;   // the engine's knobs, moved by S.mods.msx for this note (× range, step)
            const float rnd = (mod && (mod->rowsAny || mod->xOn)) ? rng_.uni() * 2 - 1 : 0.f;   // one random value per note (the page's n.rnd)
            if (mod && mod->rowsAny) { const float nl = std::max(.05f, P.len);
                for (int q = 0; q < mod->nrows; ++q) { const ModSet::Row& R = mod->rows[q]; if (!R.amt || R.x != ModSet::XNONE || R.pitch) continue;
                    float* f = !std::strcmp(R.dst, "att") ? &ka : !std::strcmp(R.dst, "dec") ? &kd : !std::strcmp(R.dst, "sus") ? &ks : !std::strcmp(R.dst, "rel") ? &kr : nullptr; if (!f) continue;
                    float x = std::max(0.f, std::min(R.max, *f + R.amt * modSrcOf(*mod, R.src, t, t, nl, P.vel, rnd, bpm, modT0) * R.max)); if (R.step > 0) x = std::round(x / R.step) * R.step; *f = x; } }
            const float att = .001f + ka * ka * 2, dec = .02f + kd * kd * 4, rel = .02f + kr * kr * 4;   // ENVT
            int ch = -1;
            if (mod && mod->xOn) {   // the efter chain for this note: a free slot, or the oldest (its voices then skip it)
                double oe = 1e18; for (int c = 0; c < (int)ch_.size(); ++c) { if (!ch_[c].on) { ch = c; break; } if (ch_[c].t0 < oe) { oe = ch_[c].t0; ch = c; } }
                for (auto& o : v_) if (o.ch == ch) { if (ch_[ch].on) o.ch = -1; else o.on = false; }   // a chain that ended had cut its voices off (the page disconnects it)
                modChainBuild(ch_[ch], *mod, t, P.len, P.vel, rnd, bpm, modT0); }
            for (int j = 0; j < P.n; ++j) voice(*I, t, v, P.note + P.iv[j], P.len, att, dec, ks, rel, ch);
            curLive_ = -1;
        }
        for (auto& o : v_) if (o.on) {
            const double el = t - o.t0; if (el < 0) continue;
            if (t >= o.stop) { o.on = false; continue; }
            // the envelope: a ramp to the level over the attack, then toward level × sustain (τ decay/3) held at the note's end,
            // then toward 0 (τ release/4); a note shorter than its attack jumps to the level at its end (as the page's events do)
            if (t < o.end) { if (el < o.att) o.e = o.lv * (float)(el / std::max(1e-6f, o.att)); else if (o.decays) o.e += (o.lv * o.sus - o.e) * (1 - std::exp(-(float)dt / (o.dec / 3))); else o.e = o.lv; }
            else { if (!o.jumped) { o.jumped = true; if (!o.decays) o.e = o.lv; } o.e *= std::exp(-(float)dt / (o.rel / 4)); }
            const int i0 = (int)o.pos; if (i0 + 1 >= o.buf->frames) { o.on = false; continue; }
            const float fr = (float)(o.pos - i0);
            const float a = o.buf->L[i0] * (1 - fr) + o.buf->L[i0 + 1] * fr, b = o.buf->R[i0] * (1 - fr) + o.buf->R[i0 + 1] * fr;
            if (o.ch >= 0) { ch_[o.ch].inL += a * o.e; ch_[o.ch].inR += b * o.e; } else { L[i] += a * o.e; R[i] += b * o.e; }
            o.pos += o.rate; if (o.loop && o.pos >= o.loopE) o.pos -= (o.loopE - o.loopS);
        }
        for (auto& c : ch_) if (c.on) { float l = c.inL, r = c.inR; c.inL = c.inR = 0; modChainTick(c, t, sr_, l, r); L[i] += l; R[i] += r; }
    }
    nPend_ = 0; now_ += frames * dt;
}

// ---------------------------------------------------------------- the Starter's fx on the synth bus (web 181 busFx + STX_SRC)
static void bfxLP(float f, float qdb, float sr, float* c) { f = std::max(1.f, std::min(sr * .5f - 1, f)); const float w = 6.28318530718f * f / sr, cs = std::cos(w), al = std::sin(w) / (2 * std::pow(10.f, qdb / 20)), a0 = 1 + al;
    c[0] = (1 - cs) * .5f / a0; c[1] = (1 - cs) / a0; c[2] = c[0]; c[3] = -2 * cs / a0; c[4] = (1 - al) / a0; }
void StxBusFx::prepare(float sr) {
    sr_ = sr; N_ = (int)std::ceil(sr * 6); bL_.assign(N_, 0.f); bR_.assign(N_, 0.f); for (auto& d : dl_) d.assign((size_t)(sr * .25f) + 4, 0.f); dw_ = 0;
    xf_ = (int)std::lround(sr * .003); rf_ = std::exp(-1.f / (sr * .04f)); rs_ = std::exp(-1.f / (sr * .35f)); clear(); flt_.reset(20000.f); dip_.reset(0.f); dipT0_ = -1; lastF_ = -1;
}
void StxBusFx::clear() { nq_ = 0; hasCur_ = hasLive_ = false; }   // web 'clr' reaches only the worklet; the bus filter and dip keep going
float StxBusFx::dipAt(double t) {   // the 64-point curve .02·sin(π·u^.7)² over the dip, read linearly (setValueCurveAtTime); then its last value (0)
    if (dipT0_ < 0 || t < dipT0_) return dip_.valueAt(t);
    const double u = (t - dipT0_) / std::max(1e-4, dipLen_); if (u >= 1) return 0.f;
    const double x = u * 63; const int i = (int)x; const double f = x - i;
    auto cv = [](int k) { const double uu = k / 63.0, w = std::sin(3.14159265358979 * std::pow(uu, .7)); return .02 * w * w; };
    return (float)(cv(i) + (cv(std::min(63, i + 1)) - cv(i)) * f);
}
void StxBusFx::tick(double t, int gs, double sd, uint32_t fx) {
    const int Lg = ((gs % 64) + 64) % 64, b = Lg >> 4, s = Lg & 15;
    struct D { int id, b, s; float len, sl; };
    static const D kFx[] = {{1, 1, 12, 4, .5f}, {2, 3, 8, 4, 1}, {3, 2, 14, 2, 1}, {4, 3, 13, 3, 1}, {8, 1, 4, 4, 1}, {5, 2, 8, 4, .5f}, {7, 3, 8, 8, 1}};   // web STX_FX (sug and eko-kast are elsewhere)
    for (const D& d : kFx) {
        if (!(fx & (1u << d.id)) || d.b != b || d.s != s) continue;
        if (d.id == 7) { flt_.cancelAndHold(t); flt_.setValueAtTime(20000.f, t); flt_.exponentialRampToValueAtTime(260.f, t + d.len * sd); flt_.setValueAtTime(20000.f, t + d.len * sd + .02); continue; }
        if (d.id == 8) { dipV0_ = dipAt(t); dip_.reset((float)dipV0_); dipT0_ = t + .001; dipLen_ = d.len * sd; continue; }
        if (nq_ < (int)q_.size()) { Ev e; e.fx = d.id; e.start = (long long)std::llround(t * sr_); e.len = (long long)std::llround(d.len * sd * sr_); e.sl = (int)std::lround(d.sl * sd * sr_);
            int k = nq_++; q_[k] = e; while (k > 0 && q_[k - 1].start > q_[k].start) { std::swap(q_[k - 1], q_[k]); --k; } }
    }
}
void StxBusFx::live(int fx, bool on, double sd, long long now) {
    const double t = (double)now / sr_;
    if (fx == 7) { flt_.cancelAndHold(t); flt_.setTargetAtTime(on ? 260.f : 20000.f, t, on ? .35f : .06f); return; }
    if (fx == 8) { const float v = dipAt(t); dipT0_ = -1; dip_.reset(v); dip_.setTargetAtTime(on ? .06f : 0.f, t, on ? .18f : .12f); return; }
    if (fx < 1 || fx > 5) return;
    if (on) { live_ = Ev{}; live_.fx = fx; live_.start = now; live_.len = 1LL << 50; live_.sl = std::max(64, (int)std::lround(sd * ((fx == 1 || fx == 5) ? .5 : 1) * sr_)); hasLive_ = true; }
    else if (hasLive_) live_.len = now - live_.start + xf_;
}
void StxBusFx::process(float* L, float* R, int n, long long b0) {
    const int DL = (int)dl_[0].size(); auto md = [&](long long p) { long long r = p % N_; return (int)(r < 0 ? r + N_ : r); };
    for (int x = 0; x < n; ++x) {
        const long long f = b0 + x; const double t = (double)f / sr_;
        // lowpass (Q .6 dB), then the dip delay (linear read, as a DelayNode)
        const float fr = flt_.valueAt(t); if (std::fabs(fr - lastF_) > .5f) { bfxLP(fr, .6f, sr_, fc_); lastF_ = fr; }
        const float dt = std::max(0.f, std::min(.2f, dipAt(t))) * sr_;
        float io[2] = {L[x], R[x]};
        for (int c = 0; c < 2; ++c) { const float v = io[c], y = fc_[0] * v + fz_[c][0]; fz_[c][0] = fc_[1] * v - fc_[3] * y + fz_[c][1]; fz_[c][1] = fc_[2] * v - fc_[4] * y;
            float* d = dl_[c].data(); d[dw_] = y; double rp = dw_ - dt; while (rp < 0) rp += DL; const int i0 = (int)rp; const float ff = (float)(rp - i0); io[c] = d[i0] + (d[(i0 + 1) % DL] - d[i0]) * ff; }
        dw_ = (dw_ + 1) % DL;
        // the fx worklet
        const float a = io[0], bb = io[1]; const int w = (int)(f % N_); bL_[w] = a; bR_[w] = bb;
        { const float v = std::max(std::fabs(a), std::fabs(bb)); ef_ = v > ef_ ? v : ef_ * rf_; es_ = v > es_ ? es_ + (v - es_) * .002f : es_ * rs_; if (ef_ > .004f && ef_ > es_ * 1.9f && f - on_ > sr_ * .06f) on_ = f; }
        Ev* e = nullptr;
        if (hasLive_) { if (f - live_.start >= live_.len) hasLive_ = false; else e = &live_; }
        if (!e) { if (hasCur_ && f - cur_.start >= cur_.len) hasCur_ = false;
            while (!hasCur_ && nq_ > 0 && q_[0].start <= f) { const Ev q = q_[0]; for (int k = 1; k < nq_; ++k) q_[k - 1] = q_[k]; --nq_; if (f - q.start < q.len) { cur_ = q; cur_.pos = 0; hasCur_ = true; } }
            if (hasCur_) e = &cur_; }
        if (e && !e->hasSrc) { e->src = (f - on_ < sr_ * 1.5f && on_ <= e->start) ? on_ - 64 : e->start; e->hasSrc = true;  }
        if (!e) { L[x] = a; R[x] = bb; continue; }
        const long long k = f - e->start; const float em = std::max(0.f, std::min(1.f, (float)std::min(k, e->len - k) / xf_)); float wa = a, wb = bb;
        if (e->fx == 1 || e->fx == 2) { int sl = e->sl; if (e->fx == 2) sl = std::max(48, (int)std::lround(e->sl * std::pow(.5, std::floor(3.0 * k / std::min((double)e->len, sr_ * 8.0)))));
            const long long j = k % sl; const float fd = std::min(1.f, (float)std::min(j, (long long)sl - j) / 32); const long long p = e->src + j; wa = bL_[md(p)] * fd * 1.12f; wb = bR_[md(p)] * fd * 1.12f; }
        else if (e->fx == 3) { const long long p = std::min(e->start - 1, e->src + e->len) - k; wa = bL_[md(p)]; wb = bR_[md(p)]; }
        else if (e->fx == 4) { const double Ln = std::min((double)e->len, sr_ * 2.0), r = std::max(0.0, 1 - k / Ln); e->pos += r * r; const double p = e->src + e->pos; const long long i = (long long)std::floor(p); const float fr2 = (float)(p - i);
            const float g = (float)std::min(1.0, r * 4); wa = (bL_[md(i)] + (bL_[md(i + 1)] - bL_[md(i)]) * fr2) * g; wb = (bR_[md(i)] + (bR_[md(i + 1)] - bR_[md(i)]) * fr2) * g; }
        else if (e->fx == 5) { const int h = std::max(32, e->sl >> 1); const float tg = ((k / h) % 2) ? 0.f : 1.f; gs_ += (tg - gs_) * .12f; wa = a * gs_; wb = bb * gs_; }
        L[x] = a + (wa - a) * em; R[x] = bb + (wb - bb) * em;
    }
}


} // namespace blonda
