// BLONDA SEQ — melodic engines ported from the web version as web-graphs:
// Analog, Acid (303), Sub 808, FM Glass, Pluck (Karplus-Strong), Super Pad, Chip, SH-101 clone, Minimoog Model D clone.
// (Bris has its own dedicated implementation in bris.hpp.)
#pragma once
#include "wg.hpp"
#include <array>

namespace blonda {

enum class Eng : uint8_t { Analog, Acid, Sub, FM, Pluck, Chip, Super, SH101, Mini, Grime, Strak };   // Grime has no S.mods slot here (its modulation is not ported)

struct TrackSound { float tone = 0.5f, tune = 0.f, decay = 0.4f; };

struct AnalogP { int wave = 2; float a = .004f, d = .22f, s = .35f, r = .12f, cut = .42f, res = .35f, env = .55f; };   // wave: 0 sine 1 square 2 saw 3 tri
// (v504) every engine has a whole amp envelope: attack, decay, sustain, release. Knob 0..1 -> seconds: attack adsrA, decay / release adsrT
// (the knobs that were there keep their own scale). Web: 105 ampEnv.
inline float adsrA(float v) { return .001f + v * v * 2.f; }
inline float adsrT(float v) { return .02f + v * v * 4.f; }
struct AcidP { float cut = .32f, res = .72f, env = .6f, dec = .3f, acc = .6f, drive = .35f, dtone = .5f, st = .2f; int wave = 2; int slide = 0; float aA = .04f, aD = .3f, aS = 1, aR = .07f; };
struct SubP { float decay = .5f, punch = .45f, drive = .3f, tone = .5f, glide = .2f, click = .4f, att = .03f, sus = 0, rel = .35f; };
struct FMP { float ratio = 3, index = .42f, decay = .4f, bell = .3f, rel = .25f, bright = .6f, att = .03f, sus = .25f; };
struct PluckP { float damp = .55f, bright = .6f, body = .35f, len = .45f, width = .5f, drive = .2f, att = 0, rel = 1; };
struct SuperP { float detune = .45f, attack = .3f, release = .5f, bright = .5f, width = .75f, air = .4f, decay = .47f, sustain = .8f; };
struct StrakP { float attack = .5f, release = .55f, bright = .5f, ens = .7f, vib = .3f, oct = .25f, body = .5f, decay = .5f, sustain = 1; };   // Stråk (v479, web 105s): the string ensemble from SOLAR
struct ChipP { int duty = 1; float dec = .4f, vib = .25f, arp = .55f, crush = .5f; int oct = 0, arpm = 0; float att = 0, sus = .25f, rel = .05f; };
struct SH101P { float lfoR = .45f; int lfoW = 0; float vcoMod = 0; int range = 1; float pw = .35f; int pwmSrc = 0; float pulse = .55f, saw = .7f, sub = .45f; int subMode = 0;
                float noise = 0, cut = .35f, res = .45f, env = .5f, vcfMod = 0, kybd = .5f; int vcaMode = 0; float A = .02f, D = .35f, S = .3f, R = .18f, porta = .2f; int portaMode = 2; float vol = .8f; };
struct MiniP { int o1r = 3, o1w = 2, o2r = 3, o2w = 2; float o2f = .08f; int o3r = 2, o3w = 3; float o3f = -.05f; int o3lfo = 0;
               float m1 = .85f; int m1on = 1; float m2 = .7f; int m2on = 1; float m3 = .5f; int m3on = 1; float mn = .3f; int mnon = 0, ncol = 0;
               float cut = .4f, emph = .35f, contour = .5f, fA = .02f, fD = .42f, fS = .45f, aA = .01f, aD = .45f, aS = .85f; int decSw = 1, kt1 = 1, kt2 = 0;
               float glide = .15f; int glideOn = 0; float modmix = 0; int oscMod = 0, filtMod = 0; float modAmt = .3f, vol = .8f; };

// Grime (web piece 154): mono bass, wobble, dives, glides, the growl that grows, a vowel bank
struct GrimeP { int wave = 0; float cut = .15f, res = .25f, wob = .78f; int rate = 1, shape = 0; float amp = .6f, env = .12f, dec = .3f, dive = 0, dt = .2f, glide = .3f, sub = .55f, drive = .5f, growl = .06f, vol = .8f;
                int oct = 1; float uni = 0; int ratio = 0; float fold = 0, form = 0, vowel = .45f, talk = 0; int trate = 2; float grow = 0, grT = .45f; float aA = .04f, aD = .3f, aS = 1, aR = .14f; };

// Sequencer glide chain (the web's GL): note slides to later notes; `at` in steps from the note start.

struct EngineParams { AnalogP analog; AcidP acid; SubP sub; FMP fm; PluckP pluck; SuperP super_; ChipP chip; SH101P sh101; MiniP mini; GrimeP grime; StrakP strak; };

// Modulation for one engine, as the web's S.mods[engine] (piece 187): two LFOs, a mod envelope, a 16-step "steg",
// a random value per note and the velocity; rows link a source to a target with an amount (-1..1 of the target's range).
// Targets: the engine's own params (read when the note starts) and the "efter" chain after every voice
// (lowpass, drive, pan, level), which moves inside the note (a curve of 100 points a second).
struct ModSet {
    enum Src : uint8_t { L1, L2, ENV, STP, RND, VEL };
    enum X : int8_t { XNONE = -1, XCUT, XRES, XDRV, XPAN, XAMP };
    struct Lfo { int rate = 5, shape = 0, retrig = 0; };
    struct Row { uint8_t src = L1; int8_t x = XNONE; bool pitch = false; float amt = 0, max = 1, step = 0; char dst[32] = {};
                 float lo = 0, hi = 1; bool lg = false, isInt = false; };   // lo / hi / lg / isInt: the master fx modulation's target range (v349)
    bool rowsAny = false, xOn = false;    // web: rows.length ; modXOn(M)
    Lfo l[2]{{5, 0, 0}, {2, 1, 0}};
    float ea = .1f, ed = .4f, es = .5f, er = .3f; int srate = 7; float sglide = .2f;
    float sv[16] = {1, .2f, .6f, .2f, .9f, .3f, .5f, .1f, 1, .2f, .7f, .3f, .8f, .4f, .6f, .2f};
    float xc = 1, xr = 0, xd = 0, xp = .5f, xa = 1;
    Row rows[24]; int nrows = 0;
};
// a modulation source's value at absolute time T for a note (lfo / rnd -1..1, env / stp / vel 0..1), as modSrc() in the page;
// t0 the note's start, modT0 the song's start (free LFOs and the steps follow it)
float modSrcOf(const ModSet& M, int s, double T, double t0, float len, float vel, float rnd, double bpm, double modT0);
// the engine's params by name (for modulated params): a float or an int field, or none
bool engField(EngineParams& E, AnalogP& A, Eng e, const char* k, float** f, int** i);

// the "efter" chain of one note (lowpass, drive, pan, level, each with its curve), as the page's modChain(): for engines that
// are not web graphs (Sample+). Same maths as MelodicTrack's own chain.
struct ModChain {
    bool on = false, drvOn = false; double t0 = 0, dur = 0, end = 0; int n = 0;
    float base = 20000, q0 = .5f, pre0 = 1, post = 1, dk = 1, dkn = 1, pan0 = 0, amp0 = 1;
    bool has[5] = {}; float cv[5][1201];
    float co[5] = {1, 0, 0, 0, 0}, dco[5] = {}, z[2][2] = {}, iq = 1, pp = 0, pgl = 1, pgr = 1; int cnt = 0;
    float inL = 0, inR = 0;   // what the note's voices add this sample
    bool dirty = false;       // (v500) the knobs moved under the note
};
void modChainKnobs(ModChain& V, const ModSet& M);   // (v500) once a block: a sounding note's chain slides to the knobs as they are now
void modChainBuild(ModChain& V, const ModSet& M, double t, float len, float vel, float rnd, double bpm, double modT0);
void modChainTick(ModChain& V, double t, float sr, float& l, float& r);

// One melodic track: plays any of the engines, keeps the per-track mono state (slides, glide, legato).
class MelodicTrack {
public:
    static constexpr int kGraphs = 14;
    void prepare(float sampleRate, bool isBassTrack);
    Eng engine = Eng::Analog;
    EngineParams* params = nullptr;   // shared engine parameters (S.eng / S.synth in the web version)
    AnalogP* analog = nullptr;        // this track's own analog settings (S.synth[id])
    TrackSound sound;
    float bpm = 120.f;
    const ModSet* mod = nullptr;   // S.mods[engine], or none
    double modT0 = 0;              // web MOD_T0: free LFOs and the steps follow the song position from play
    float testRnd = 9;             // tests only: a fixed per-note random value (-1..1); outside that range = random
    float bendC = 0, vibC = 0;     // (v520) the pitch wheel (cents) and the mod wheel's vibrato depth (cents, 5.5 Hz) on every sounding note
    // (v528) motion (motion.hpp): from frame `off` of the next block the track's pitch is `cents` + a sweep that starts at `sweep` cents
    // and falls to 0 with the time constant tau – on every sounding note, as the page's one detune node per track (256zzf)
    void sweepAt(int off, float cents, float sweep, float tau) { swPend_ = off; swPc_ = cents; swPs_ = sweep; swPt_ = std::max(.002f, tau); }
    int vmM = 0; float vmGl = 0;   // (v452) the synth screen's voice row for this track: 0 poly, 1 mono, 2 legato; glide 0..1
    // intervals = chord voicing (semitones from note), len = note length in seconds (sequencer step length * steps)
    void trigger(float velocity, int note, float lenSec, const int* intervals, int nIntervals, int offset = 0, const Glide* glide = nullptr, bool live = false);
    // release a held live note (keyboard / MIDI): fades with the engine's release time, like the web keyboard
    void releaseLive(int note, float rel = -1);   // (v383) rel: the engine's own release (web 140 relTime), -1 = the old fixed time
    void process(float* L, float* R, int frames);   // adds
    double now() const { return now_; }

private:
    struct Live { int kind = -1; int nf = 0; int16_t f[3]{}; int16_t q = -1; float c0 = 0, q0 = 0, lc = 0, lq = 0; bool acc = false;
        bool md = false; double mt0 = 0; float ml = 0, mv = 0, mr = 0, off0 = 0; };   // md: the note's modulation moves cutoff/resonance inside the note (v398)
    struct Pending { int off; float vel; int note; float len; int iv[6]; int n; Glide gl; bool live; };
    struct Vms { double t = -1, end = -1; int n = -1, graph = -1; } vms_; struct Vgl { bool on = false; float iv = 0, time = 0; } vgl_; bool vmOn_ = false;
    void voiceMode(Pending& p, double t);
    const Glide* gl_ = nullptr;
    void glide(wg::Param& prm, float f0, double t);
    int newGraph(double t);
    void build(float v, int note, float len, const int* iv, int n, double t);
    void updateLive();
    float liveCut(const Live& L) const; float liveCentsAt(const Live& L, float x) const; float liveQAt(const Live& L, float res) const; float liveRes(const Live& L) const;
    float modSum(const char* k, double T, const Live& L, float* mx) const;
    float liveCents(const Live& L) const;
    float liveQ(const Live& L) const;

    std::array<wg::Graph, kGraphs> g_; std::array<Live, kGraphs> live_{}; std::array<int, kGraphs> liveNote_{}; int lastGraph_ = -1; std::array<uint32_t, kGraphs> age_{}; uint32_t ages_ = 0;
    int swPend_ = -1; float swPc_ = 0, swPs_ = 0, swPt_ = .05f, swC_ = 0, swS_ = 0, swTau_ = .05f; double swT0_ = 0;   // (v528) motion
    float sr_ = 48000; double now_ = 0; bool bass_ = false; Noise rng_; float prLast_ = 1.f;
    std::array<Pending, 16> pend_{}; int nPend_ = 0;
    // mono state, like acidLast / subLast / shLast / mgLast
    struct Last { bool has = false; double t = 0; float f = 0, gate = 0, key = 0; int graph = -1; int gnode = -1; uint32_t age = 0; float f0r = 1; double end = 0; };
    Last acidLast_, subLast_, shLast_, mgLast_, grLast_;
    void killLast(Last& L, double t, float tau);
    // the efter chain of one voice (one graph): curves for the five targets, like modChain() in the page
    struct ModVoice {
        bool on = false, drvOn = false; double t0 = 0, dur = 0, end = 0; int n = 0;
        float base = 20000, q0 = .5f, pre0 = 1, post = 1, dk = 1, dkn = 1, pan0 = 0, amp0 = 1;
        bool has[5] = {}; float cv[5][1201];   // curve per target (cut, res, drv, pan, amp)
        float co[5] = {1, 0, 0, 0, 0}, dco[5] = {}, z[2][2] = {}, iq = 1, pp = 0, pgl = 1, pgr = 1; int cnt = 0;
        bool dirty = false;   // (v500) the knobs moved under a sounding note: work the filter and pan out again
    };
    void modKnobs(ModVoice& V, const ModSet& M, bool glide);   // (v500) the efter chain's own knob values (cutoff, reso, drive, pan, level) into a voice
    std::array<ModVoice, kGraphs> mv_{};
    // the note being built under modulation (grime's curves inside the note need it): rnd, velocity, length; null = none
    const ModSet* mcur_ = nullptr; float mRnd_ = 0, mVel_ = 0, mLen_ = 0;
    void modBuild(float v, int note, float len, const int* iv, int n, double t);
    float modSrc(int s, double T, double t0, float len, float vel, float rnd) const;
    void modTick(ModVoice& M, double t, float& l, float& r);
};

} // namespace blonda
