// BLONDA SEQ — Bris: 6-voice analog-style polysynth (two detunable oscillators, sub, noise,
// 24 dB low-pass, filter + amp ADSR, key-synced LFO, Juno-style chorus I/II and tempo delay).
// Voices run at 2x the host rate and are decimated with a half-band FIR before the effects.
#pragma once
#include "dsp.hpp"
#include "webparam.hpp"
#include "engines.hpp"
#include <array>
#include <cstdint>

namespace blonda {

struct BrisParams {
    // oscillators
    float wave = 0;      // 0 saw, 1 pulse
    float pw = 0.5f, det = 0.42f, sub = 0.18f, noise = 0.0f, glide = 0.0f, drift = 0.45f;
    // filter
    float cut = 0.46f, res = 0.14f, fenv = 0.22f, kt = 0.5f, fvel = 0.3f;
    float fA = 0.55f, fD = 0.6f, fS = 0.55f, fR = 0.6f;
    // amp
    float aA = 0.55f, aD = 0.6f, aS = 0.85f, aR = 0.62f;
    // lfo: wave 0 tri, 1 ramp up, 2 ramp down, 3 square, 4 sample&hold. dest 0 pitch, 1 filter, 2 amp
    float lfoW = 0, lfoR = 0.18f, lfoSync = 0, lfoDest = 1, lfoAmt = 0.22f;
    // effects: cho 0 off, 1 = I, 2 = II
    float cho = 2, choMix = 0.75f, dly = 0.24f, dlyT = 1, dlyFb = 0.38f;
    // voice mode 0 poly 6, 1 mono, 2 unison
    float vmode = 0, vol = 0.8f;
};

struct BrisPreset { const char* category; const char* name; BrisParams params; };
// All 29 factory presets from the web version (defaults + overrides).
const BrisPreset* brisPresets(int& count);

class Bris {
public:
    static constexpr int kMaxVoices = 16;   // slots (6 sound at once, extra slots let stolen voices fade out)
    static constexpr int kOS = 2;           // oversampling factor for the voice section

    void prepare(float sampleRate);
    void reset();

    BrisParams params;          // edited by the host between blocks
    float bpm = 120.0f;         // for synced LFO and delay
    float trackTone = 0.5f;     // the track's "tone" parameter (scales cutoff like the web version)
    float trackTune = 0.0f;     // semitones
    float bendC = 0, vibC = 0;  // (v520) pitch wheel (cents) and mod wheel vibrato depth (cents, 5.5 Hz) on every sounding voice
    // (v528) motion: the channel's pitch `cents` + a sweep from `sweep` cents falling with tau (per block, from the next block)
    void sweepAt(float cents, float sweep, float tau) { swC_ = cents; swS_ = sweep; swTau_ = tau > .002f ? tau : .002f; swE_ = 0; }
    float swC_ = 0, swS_ = 0, swTau_ = .05f; double swE_ = 0;

    float trackDecay = 0.25f;
    // the page's "efter" chain (web 187 modChain on every voice, before Bris's chorus / delay): set by the host per block
    const ModSet* mod = nullptr;   // null = off
    double modT0 = 0, absT = 0;
    // (v449) the page's rows on Bris's own knobs move inside the note (an env with a long attack opens the filter as it rises, an
    // LFO keeps moving a held chord): set by the host per block, null = no rows. Knobs that sound continuously only (see liveMod).
    const ModSet* rows = nullptr;    // the modulation clock's start and the engine time at this block's start   // the track's "decay" parameter: gate = length * (0.5 + 2*decay), as in the web version

    // offset = sample position inside the next process() block; chordSize = notes triggered together (level scaling).
    // lengthSec > 0: sequenced note with known length (envelopes follow the web version's scheduled timeline exactly).
    // lengthSec <= 0: live note (keyboard / MIDI) - scheduled like the web keyboard (24 steps) and faded out on noteOff.
    // P: this note's own settings (the page's modulation, read when the note starts); null = the shared params
    void noteOn(int note, float velocity, int offset = 0, int chordSize = 1, float lengthSec = 0.f, const Glide* glide = nullptr, const BrisParams* P = nullptr, float modRnd = 0.f, float vglIv = 0.f, float vglTime = 0.f, bool cutPrev = false);
    void cutAll();   // (v452) the voice row's mono: the notes sounding now fade out in 6 ms (web 105 melVoice's cut)
    void noteOff(int note, int offset = 0);
    void allNotesOff();

    // Adds into L/R.
    void process(float* L, float* R, int frames);
    int activeVoices() const;
    float pr_ = 1.f; double vibPh_ = 0;   // (v520) this block's pitch ratio (wheel + vibrato)

private:
    enum Stage : uint8_t { Off, Attack, Decay, Release };
    struct Voice {
        bool used = false, held = false, stealing = false, pendingRelease = false;
        int note = 0; float vel = 0; uint32_t age = 0; int chord = 1;
        // pitch
        float freq = 440.f, glideFrom = 440.f; int glideLeft = 0, glideLen = 0;
        WebParamN<34> gr{1.f};   // sequencer glide: pitch ratio timeline (glideOsc), in voice time
        BlepOsc osc[3][2]; float driftC[3][2]{}; BlepOsc subOsc; Noise nz;
        // envelopes: emulate the Web Audio AudioParam timeline the web version schedules at note start
        double t = 0; float gate = 1.f, relAt = 1.f, endAt = 2.f;
        float av = 0, fx = 0;
        bool live = false, liveOff = false; float outer = 1.f;
        float steal = 1.0f;
        // lfo
        float lfoPh = 0, sh = 0; float shLeft = 0;
        // filter
        SvfLP f1, f2; int coefCount = 0;
        bool own = false; BrisParams P;   // the note's own (modulated) settings
        double mt0 = 0; float mlen = .5f, mrnd = 0;   // (v449) the note's start (engine clock), length and random value, for the rows inside the note
        int ch = -1; HalfbandDecimator vdec; float o2[2]{};   // its efter chain (a slot in chs), decimated on its own
    };
    struct Event { int frame; int note; float vel; int chord; bool on; float len; Glide gl; bool own = false; BrisParams P; float rnd = 0, vIv = 0, vTime = 0; bool cut = false; };

    void startVoice(int note, float vel, int chord, float lenSec, const Glide* gl, const BrisParams* P = nullptr, float rnd = 0.f, float vIv = 0.f, float vTime = 0.f);
    void liveMod(double T);   // (v449) the rows on the continuous knobs, for every voice with its own settings
    void releaseNote(int note);
    float renderVoice(Voice& v);   // one oversampled sample
    void runEvents(int frame);

    float sr = 48000, osr = 96000;
    std::array<Voice, kMaxVoices> voices{};
    uint32_t ageCounter = 0;
    float lastFreq = 0; double lastTime = -10; double now = 0;
    Noise rng;
    HalfbandDecimator dec;
    float dcX = 0, dcY = 0;                 // DC blocker after the voice sum (asymmetric pulse + drive creates DC)
    Drive shaper;

    // effects
    DelayLine<4096> choL, choR;             // chorus read taps (mono input; stereo once an efter chain feeds it)
    std::array<ModChain, kMaxVoices> chs{}; double evT_ = 0; int evChain_ = -1;   // one chain per chord (the page builds one per voice call, which plays the whole chord)
    float choPh[2]{0, 0};
    DelayLine<262144> dlyL, dlyR;           // up to ~5 s at 48 kHz
    Biquad dHpL, dHpR, dLpL, dLpR;
    Smoother sDry, sWet, sChoBase, sChoDepth, sChoRate[2], sDlyTime, sDlyFb, sDlyOut;
    bool fxInit = false;

    std::array<Event, 256> events{}; int nEvents = 0;
};

} // namespace blonda
