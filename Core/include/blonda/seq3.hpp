// BLONDA SEQ — the whole groovebox: project model, sample-accurate sequencer, ten tracks (6 drums + 4 melodic),
// channel strips (drive, filter, crush, comp, pump, fader, pan, sends) and the master chain (echo, space,
// tape drive, crush, filter, glue compressor, limiter) — all matching the web version.
#pragma once
#include "blonda/motion.hpp"
#include "bris.hpp"
#include "dunk.hpp"
#include "convolver.hpp"
#include "drums.hpp"
#include "dynamics.hpp"
#include "engines.hpp"
#include "glitch.hpp"
#include "bfx.hpp"
#include "json.hpp"
#include "plug.hpp"
#include <algorithm>
#include <unordered_map>
#include "sampler.hpp"
#include "stx.hpp"
#include "stm.hpp"
#include "bris/bris.h"   // BLONDA motor (External/blonda-motor, pinned tag)
#include "wave.hpp"     // BLONDA WAVE: Serum 2 presets (v440)
#include <memory>
#include <array>
#include <bitset>
#include <unordered_map>
#include <string>
#include <vector>

namespace blonda {

constexpr int kTracks = 24, kSteps = 16, kPatterns = 4;
constexpr int kChopT = kTracks, kChopRack = kTracks + 15;   // (v482) the chop module (web 256zq): its sample voices' track number, and its fx rack (web 'b:ch', S.tfx['@ch'])
constexpr int kRacks = kTracks + 16, kLoopRack = kTracks + 1, kLoopSlotRack = kTracks + 2, kOrbRack = kTracks + 6, kOrbSlotRack = kTracks + 7;   // (v468) kOrbRack Orbit's bus rack (web 'b:or', S.tfx['@or']), kOrbSlotRack + c Orbit sound c's own channel (web 'o:c', S.tfx['@or<c+1>'])
//   // FX racks: 0 master, 1 + i channel i, kLoopRack the loops (v426, web 'b:lp'), kLoopSlotRack + k loop slot k's own channel (v435, web 'l:k', S.tfx['@lp<k+1>'])
// the web layout (v213+): drums 0–5 and 10–19, synths 6–9 and 20–23. Synth arrays use the synth index k (0–7);
// drum-side arrays are sized kTracks and indexed by the track itself.
constexpr int kMel = 8;
inline bool isMelT(int t) { return (t >= 6 && t <= 9) || (t >= 20 && t < kTracks); }
inline bool isDrumT(int t) { return t >= 0 && t < kTracks && !isMelT(t); }
inline int melK(int t) { return t <= 9 ? t - 6 : t - 16; }
inline int melT(int k) { return k < 4 ? 6 + k : 16 + k; }
enum TrackId { T_KICK, T_SNARE, T_CLAP, T_HAT, T_OHAT, T_PERC, T_BASS, T_KEYS, T_LEAD, T_PAD };

struct Cell { int v = 0, n = 0, r = 1; float p = 1.f, vel = -1.f, o = 0.f; int c = -1; float pt = 0.f; };   // (v415) pt: a drum step's pitch in semitones (web st.pt: the tracker's pitch, the piano roll on a drum)   // o: nudge, share of a step (-0.5 early … +0.5 late); c: chop slice (-1 = the step's own number)
struct RollNote { float s = 0, l = 1; int n = 60; float v = .72f; int id = -1, g = -1; };
struct TrackParams { float level = .5f, tune = 0, decay = .4f, tone = .5f, pan = 0, echo = 0, space = 0; };
struct TrackFX { float drive = 0, filt = 0, reso = 0, crush = 0, comp = 0, pump = 0; };
struct MasterParams { float filter = 0, echo = .38f, space = .4f, drive = .12f, pump = .4f, swing = .12f, vol = .75f;
                      float eqL = 0, eqM = 0, eqH = 0, glue = .5f, width = 1, loud = 0;
                      // the 8-band master EQ (web 211): low cut, low shelf, bells 1 2 (mid) 4, high shelf, high cut; slopes in dB/oct, cut Q linear
                      struct Eq { bool on = true, hpOn = false, lOn = true, p1On = true, p2On = true, mOn = true, p4On = true, hOn = true, lpOn = false;
                                  float hpF = 30, hpS = 24, hpQ = .71f, lF = 110, p1 = 0, p1F = 200, p1Q = 1, p2 = 0, p2F = 600, p2Q = 1, mF = 1500, mQ = .8f,
                                        p4 = 0, p4F = 3500, p4Q = 1, hF = 8000, lpF = 18000, lpS = 24, lpQ = .71f; } eq;
                      // the multiband compressor (web 212): crossovers, attack / release, per band threshold dB, ratio, make-up dB, on
                      struct Mb { bool on = false; float f1 = 200, f2 = 2500, a = .01f, rl = .15f, t[3]{-18, -18, -18}, r[3]{2.5f, 2.5f, 2.5f}, g[3]{0, 0, 0}; bool o[3]{true, true, true}; } mb; };   // mastering (web v104): EQ dB, glue 0..1 (.5 = the old fixed comp), width 0..2, loud 0..1 = +0..9 dB into the limiter
// buses (web S.bus, OP-XY style): 0 trummor (tracks 1–6), 1 synth (7–10), 2 loopar, 3 orbit (v345: Orbit's own bus)
struct PumpParams { int src = 0; int rate = 4; float shape = -1, rel = -1, amt = 0; };   // src 0 = follow kick, 1 = beat (every `rate` 16ths); shape/rel -1 = classic (web null); amt: loopar (synth uses master.pump)
struct BusParams { float lv = 1, filter = 0, drive = 0, glue = 0; int mute = 0, solo = 0; PumpParams pump; };
constexpr int kBuses = 4;
constexpr int kExtraMeters = 12 + 4 * 17 + 8 + 16 + 2;   // (v482) + the chop module's peak and rms (104, 105)
//   // (v468) + Orbit's eight sound channels' peak and rms (88 + 2c, 89 + 2c)
//   // (v435) + the four loop channels' peak and rms (80 + 2k, 81 + 2k); Seq3::extraMeters: see there (v403: + the master rack's first four effects, type then 16 values)
static const char* const kBusIds[kBuses] = {"dr", "sy", "lp", "or"};
struct FxParams { bool echoOn = true; float echoFb = .38f, echoTime = .75f; bool spaceOn = true; float spaceSize = 2.6f; bool tapeOn = true; float tapeColor = .75f;
                  bool crushOn = false; float crushBits = 6, crushMix = .4f; };

// parameter addressing for the UI / MIDI learn: group 0 = track sound, 1 = track FX, 2 = master
enum ParamGroup { PG_TRACK, PG_TFX, PG_MASTER, PG_BUS };   // PG_BUS: track = bus 0..3, field = lv filter drive glue

// BLONDA motor state per melodic track: chosen factory sound + every parameter (in the motor's own units)
struct MotorState { int preset = 1; std::array<double, bris::kNumParams> vals{}; bool set = false; };

// sample editor per drum track (web: S.se[id]; fi/fo in ms, g in dB) and chop (web: S.chop[id]); both belong to the sample `sid`
struct SampleEdit { float st = 0, en = 1, fi = 0, fo = 0, g = 0; int rev = 0; std::string sid; };
struct ChopMap { std::string sid; std::vector<float> cuts; };
struct SampleMeta { float norm = 1, bpm = 120; int bars = 1; };   // the page's data for a library sample (SMP: norm, bpm, bars)
struct LoopSlot { std::string sid; bool on = true; float vol = .8f; int bars = 0; float pan = 0; bool mute = false;   // (v435) pan and mute: the slot's mixer channel (web S.loops[k].pan / .mute)
    float rate = 0; std::string sb, sbk; };   // (v380) from the page (web 153 loopBuf): the playback rate and, for a pitch-locked loop, its time-stretched copy (bank id 'lpst:<k>', key sbk)   // web: S.loops[k] (bars 0 = the sample's own)

struct Project {
    float bpm = 118; int pat = 0; int solo = -1; std::array<int, kTracks> mute{}; std::array<int, kTracks> solos{};   // solos: several channels at once (web S.solos)
    std::vector<int> soloX;   // the page's solos past the tracks (Starter 40–44, Stämmor 50, Orbit 51, loops 52): a solo there mutes the tracks too (web anySolo)
    std::array<BusParams, kBuses> bus;
    std::array<TrackParams, kTracks> params; std::array<TrackFX, kTracks> tfx; std::array<int, kTracks> len{};
    MasterParams master; FxParams fx;
    std::array<std::string, kMel> inst{"analog", "analog", "pluck", "pad", "bris", "fm", "sh101", "acid"};
    std::array<int, kMel> vmM{}; std::array<float, kMel> vmGl{};   // (v451) S.vm: the synth screen's voice (0 poly, 1 mono, 2 legato) and glide (0..1), per melodic track
    EngineParams eng; BrisParams bris; std::array<AnalogP, kMel> synth;
    std::array<ModSet, 16> mods;   /* 15: strak (v479) */   // + enkel (10), msx (11), grime (12), mfx (13: the master fx, v349), wave (14: v451)
    // (v526) every synth channel's own instance of the engine it plays (web 256zze S.et / S.mt): knobs, Bris, modulation. From the shared
    // ones above when the page sends none (an older project), so it plays as before. The shared ones stay for Simple / Sampler and the master fx.
    std::array<EngineParams, kMel> engT; std::array<BrisParams, kMel> brisT; std::array<ModSet, kMel> modsT;
    // (v528) motion (motion.hpp, web 256zzf S.mo): per track, and per Orbit sound
    std::array<Motion, kTracks> moT; std::array<Motion, 8> moO;
    // the Starter's engine for Simple / Sampler tracks: S.eng.enkel, S.enkT[id] over it, S.enk[id] (sound), S.smpk[id] (slot), S.stx (+ _stxSmp from the page)
    StxKnobs enkel; std::array<StxKnobs, kMel> enkT; std::array<uint16_t, kMel> enkMask{}; /* which knobs the track sets itself */ std::array<std::string, kMel> enk; std::array<int, kMel> smpk{}; StxState stx; StmState stm;
    struct StxSlotMeta { std::string id; bool kit = false, ett = false, bass = false, valid = false; float lv = .7f, norm = 1; std::vector<StxSlice> sl; std::vector<std::string> bufs; };
    struct MsxMeta { bool valid = false, loop = false, stereo = false; float att = .03f, dec = .5f, sus = 1, rel = .25f, ka = .03f, kd = .5f, ks = 1, kr = .25f; struct Rg { int lo, hi, root; double loopS, loopE, sr; std::string buf; }; std::vector<Rg> rg; };
    std::array<MsxMeta, kMel> msx;          // Sample+: each synth track's instrument as the page has it (regions by sample id, bound by the Host)
    // recorded knob moves (web S.mot, piece 169): per pattern 64 values (4 per step), the Starter's lanes 256 (its 4 bars); NaN = none
    struct MotLane { char key[48] = {}; float v[256]; int n = 64; };
    std::array<std::vector<MotLane>, kPatterns> motP; std::vector<MotLane> motX;
    // the arrangement (web S.arr, DAW mode): sections that each play a pattern for some bars, with their own mutes and loops on/off
    struct ArrSec { int p = 0, bars = 4; bool stx = true, lp = true; std::array<bool, kTracks> m{}; };
    bool arrOn = false, arrLoop = true; std::vector<ArrSec> arr; int arrStart = 0;
    // clips (web 184): a session grid, a scene per row; a clip = one of the track's own patterns (-1 none); stx / lp = Starter, loops
    struct ClipScene { std::array<int8_t, kTracks> c{}; bool stx = false, lp = false; };
    bool clipsOn = false; std::array<ClipScene, 8> clipSc{};   // arrStart: the bar the page starts from (ARR.startBar)
    std::array<StxSlotMeta, 2> stxSlots;   // the page's slicing of the two sample slots (buffers by sample id, bound by the Host)   // S.mods per engine: analog acid sub fm pluck chip super sh101 mini bris (Eng order, bris last)
    int chordKeys = 1, chordPad = 1; std::array<std::string, kTracks> kit{};
    bool song = false; std::array<int, 8> chain{{-1, -1, -1, -1, -1, -1, -1, -1}}; float glideT = .07f;
    std::array<LoopSlot, 4> loops;
    std::array<MotorState, kMel> motor;
    int world = 0;   // web: S.world (colour world, the sound does not change)
    float glitchAmt = 0; int glitchMask = 0x7F;
    // (v535) links (web 256zzh S.links): a track's hits or level moves a rack knob, a channel's volume or its pan
    struct LinkRow { int src = -1, how = 0, rack = -1, fx = -1, key = -1, kind = 0, trk = -1; float amt = 0, a = .005f, r = .2f, lo = 0, hi = 1; bool lg = false, isInt = false; std::string fxId;   // kind 0 knob, 1 volume, 2 pan
        float bt = 4, ph = 0; int sh = 0; uint32_t seed = 1; int macR = -1, macI = 0;
        float st[16] = {}, rt = 4, gl = 0; bool mul = false; };   // (v537) how 4 seq: a 16-step pattern (rt steps a beat, gl glide); mul: the knob × (1 + amt·(s − 1))   // (v536) how 2 lfo (beats per cycle, shape, phase), 3 macro (a rack's macro knob)
    // (v536) XY morph per rack (web S.xy[tg]): the pad's place and four corners, each a set of knob targets (normalized), morphed on top of the knobs
    struct XyRack { float x = 0, y = 0; struct K { int fx = -1, key = -1; float lo = 0, hi = 1; bool lg = false, isInt = false; float u[4] = {}; bool has[4] = {}; }; std::vector<K> ks; };
    std::array<DrumMap, kTracks> dmap;   // (v538) drum maps (web S.dmap)
    std::array<XyRack, kRacks> xy; std::array<std::array<float, 4>, kRacks> mac{};   // (v536) S.mac[tg]: a rack's four macro knobs (0..1)
    std::vector<LinkRow> links;
    std::array<std::vector<FxEntry>, kRacks> racks;   // FX racks: [0] the master's (S.master.rack), [1 + i] channel i's (S.tfx[id].rack), [kLoopRack] the loops' (S.tfx['@lp'].rack)
    std::array<bool, kTracks> gxEx{}; bool gxExStx = false, gxExLp = false;   // S.gxEx: sounds kept out of the glitch (a track, '@stx' the Starter, '@lp' the loops)
    std::array<int, 8> glitchPar{-1, -1, -1, -1, -1, -1, -1, -1};   // S.glitch.par[fx]: the chosen value index per effect (-1 none)
    struct GfxBlock { int s = 0, fx = 0; float len = 1, sl = .5f; int v = -1; };   // a written glitch (S.gfx[pattern]): step, effect, steps, slice, own value
    std::array<std::vector<GfxBlock>, kPatterns> gfx;   // BLONDA GLITCH: auto chance per step, which effects auto may pick (bits 0..6)
    std::array<SampleEdit, kTracks> se; std::array<ChopMap, kTracks> chop;
    struct ChopEnv { bool on = false; float a = 0, d = 0, s = 1, r = .012f; };   // (v417) web S.chopHold[id] (adsr on) + S.chopEnv[id]
    std::array<ChopEnv, kTracks> cenv{};
    std::array<bool, kTracks> stxSolo{};   // (v377) web 104 stxSoloOpen: the synth tracks a solo on the Starter (or a layer) keeps open
    std::array<int8_t, kTracks> ck{};   // (v416) the choke group 1–4 (0 = none); web S.ck[id] '1'…'4' ('on' = 1)
      // (v377) choke (web 220, S.ck): a hit on a choking drum track cuts what still rings on every choking drum track, itself included
    std::unordered_map<std::string, SampleMeta> smpMeta;   // _smpMeta, sent by the page with the project (app only; not saved)
    Cell cells[kPatterns][kTracks][kSteps];
    std::vector<RollNote> roll[kPatterns][kMel];
    // DUNK (web S.dunk): the kit, and Microtonic's fills (rolls of dunkFillRate hits on steps with a trigger)
    dunk::Kit dunk; float dunkFillRate = 0; uint8_t dunkFill[kPatterns][8][kSteps]{};
    // Orbit (web 233b, v338): DUNK's eight channels played by their own rings, not through the pattern.
    // s: 0 off / 1 hit / 2 accent; l: the ring's length; lc: low cut Hz (<= 20.5 off); lv: level; mute: S.orb.mu or a solo elsewhere (_orbMute)
    struct Orbit { bool any = false; uint8_t s[8][16]{}; int l[8] = {16, 16, 16, 16, 16, 16, 16, 16}; float lc = 20, lv = 1; bool mute = false;
                   int fe = 0; bool fh = false;
                   float chV[8] = {1, 1, 1, 1, 1, 1, 1, 1}, chP[8]{}; bool chOn[8] = {true, true, true, true, true, true, true, true}; } orb;   // (v468) each sound's own channel: S.orb.ch[c] = {v, p, m}, on = the page's _orbOn (mute + solo 60–67)   // fill (v350): fe = a fill in the last beat of every fe-th bar (0 off), fh = the fill button held
    // (v482) the chop module (web 256zq, S.chp): one sample cut in parts, its own steps (1–64, on the global 16ths like Orbit's rings).
    // A step: p = the part (-1 none), v = 1 soft / 2 accent, r = reversed, t = semitones. on = the page's _chpOn (mute + solo).
    struct ChopStep { int8_t p = -1; uint8_t v = 1; bool r = false; float t = 0; };
    struct ChopMod { std::string sid; std::vector<float> cuts; int len = 16; std::array<ChopStep, 64> st{}; float lv = 1, pan = 0, tune = 0, gate = 1, tone = .5f; bool mono = true, on = true, any = false; } chp;
    int trkND = 10, trkNS = 4;   // web S.trk: how many drum / synth tracks are in use (the rest are silent)
    bool loadJSON(const std::string& text, std::string* err = nullptr);   // the web version's S object
    // writes the project back in the web format; fields the app does not model are kept from `base` (the loaded file)
    std::string toJSON(const std::string& base) const;
};

// field order — track: level tune decay tone pan echo space · fx: drive filt reso crush comp pump ·
// master: filter echo space drive pump swing vol
inline float* paramPtr(Project& p, int group, int track, int field) {
    if (group == PG_MASTER) { MasterParams& m = p.master; float* f[] = {&m.filter, &m.echo, &m.space, &m.drive, &m.pump, &m.swing, &m.vol, &m.eqL, &m.eqM, &m.eqH, &m.glue, &m.width, &m.loud}; return field >= 0 && field < 13 ? f[field] : nullptr; }
    if (group == PG_BUS) { if (track < 0 || track >= kBuses) return nullptr; BusParams& b = p.bus[track]; float* f[] = {&b.lv, &b.filter, &b.drive, &b.glue}; return field >= 0 && field < 4 ? f[field] : nullptr; }
    if (track < 0 || track >= kTracks) return nullptr;
    if (group == PG_TRACK) { TrackParams& t = p.params[track]; float* f[] = {&t.level, &t.tune, &t.decay, &t.tone, &t.pan, &t.echo, &t.space}; return field >= 0 && field < 7 ? f[field] : nullptr; }
    if (group == PG_TFX) { TrackFX& t = p.tfx[track]; float* f[] = {&t.drive, &t.filt, &t.reso, &t.crush, &t.comp, &t.pump}; return field >= 0 && field < 6 ? f[field] : nullptr; }
    return nullptr;
}
// value ranges, as in the web version (SKEY / FXR / master)
inline void paramRange(int group, int field, float& lo, float& hi) {
    lo = 0; hi = 1;
    if (group == PG_TRACK && field == 1) { lo = -12; hi = 12; }
    if (group == PG_TRACK && field == 4) { lo = -1; }
    if (group == PG_TFX && field == 1) { lo = -1; }
    if (group == PG_TFX && field == 5) { hi = 1.5f; }
    if (group == PG_MASTER && field == 0) { lo = -1; }
    if (group == PG_MASTER && field >= 7 && field <= 9) { lo = -12; hi = 12; }
    if (group == PG_MASTER && field == 11) { hi = 2; }
    if (group == PG_BUS && field == 0) { hi = 1.5f; }
    if (group == PG_BUS && field == 1) { lo = -1; }
}

// pump curve (web pumpGain / pumpRel): b = 1 synth (amount = master pump), 2 loopar, 3 orbit (v346)
inline float pumpAmount(const Project& P, int b) { return b == 1 ? P.master.pump : (b == 2 || b == 3 ? P.bus[b].pump.amt : 0.f); }
inline float pumpRelease(const Project& P, int b) { const PumpParams& c = P.bus[b].pump; return c.rel >= 0 ? c.rel : .06f + std::min(pumpAmount(P, b), 1.f) * .33f; }
inline float pumpExponent(const Project& P, int b) { const float sh = P.bus[b].pump.shape < 0 ? .5f : P.bus[b].pump.shape; return std::pow(2.f, (sh - .5f) * 3.2f); }
inline float pumpCurve(const Project& P, int b, float u) { const float a = std::min(1.f, pumpAmount(P, b)), fl = 1 - std::pow(a, .7f); return fl + (1 - fl) * std::pow(std::max(0.f, std::min(1.f, u)), pumpExponent(P, b)); }

// engine names as stored in projects (S.inst); index = id used by the real-time instrument switch
constexpr int kNumKits = 15;
static const char* const kKitNames[kNumKits] = {"", "808", "909", "thump", "dist", "rim", "lofi", "snap", "stack", "shaker", "tick", "conga", "cowbell", "clave", "tom"};
constexpr int kNumEngines = 13;
// "bris6" = BLONDA BRIS from the shared BLONDA motor library (Bree6 clone, same code as the Max for Live plugin)
static const char* const kEngineNames[kNumEngines] = {"analog", "acid", "sub", "fm", "pluck", "super", "chip", "sh101", "mini", "bris", "bris6", "wave", "strak"};   // "wave" = BLONDA WAVE (v440): plays a Serum 2 preset the host loaded (setWave)
inline int engineIndex(const std::string& n) { for (int i = 0; i < kNumEngines; ++i) if (n == kEngineNames[i]) return i; return 0; }

// ---- engine parameters by (engine, field index): the sliders of the synth module (ENG[e].ps in the web version)
inline float* engFloat(Project& p, int k, int e, int f) {
    if (k < 0 || k >= 4 || f < 0) return nullptr;
    auto pick = [f](std::initializer_list<float*> l) -> float* { return f < (int)l.size() ? *(l.begin() + f) : nullptr; };
    switch (e) {
        case 0: { AnalogP& a = p.synth[k]; return pick({&a.cut, &a.res, &a.env, &a.a, &a.d, &a.s, &a.r}); }
        case 1: { AcidP& a = p.eng.acid; return pick({&a.cut, &a.res, &a.env, &a.dec, &a.acc, &a.drive, &a.dtone, &a.st}); }
        case 2: { SubP& a = p.eng.sub; return pick({&a.decay, &a.punch, &a.drive, &a.tone, &a.glide, &a.click}); }
        case 3: { FMP& a = p.eng.fm; return pick({&a.ratio, &a.index, &a.decay, &a.bell, &a.rel, &a.bright}); }
        case 4: { PluckP& a = p.eng.pluck; return pick({&a.damp, &a.bright, &a.body, &a.len, &a.width, &a.drive}); }
        case 5: { SuperP& a = p.eng.super_; return pick({&a.detune, &a.attack, &a.release, &a.bright, &a.width, &a.air}); }
        case 6: { ChipP& a = p.eng.chip; return pick({&a.dec, &a.vib, &a.arp, &a.crush}); }
        case 7: { SH101P& a = p.eng.sh101; return pick({&a.cut, &a.res, &a.env, &a.D, &a.S, &a.saw, &a.pulse, &a.sub, &a.pw, &a.porta}); }
        case 8: { MiniP& a = p.eng.mini; return pick({&a.cut, &a.emph, &a.contour, &a.fD, &a.aD, &a.aS, &a.m1, &a.m2, &a.m3, &a.glide}); }
        case 9: { BrisParams& a = p.bris; return pick({&a.cut, &a.res, &a.fenv, &a.aA, &a.aR, &a.det, &a.sub, &a.choMix, &a.dly}); }
    }
    return nullptr;
}
// slider range per field (web: analog envelope a .001–1 s, d .02–2 s, r .02–3 s; fm ratio is an index 0..6)
inline void engRange(int e, int f, float& lo, float& hi) {
    lo = 0.f; hi = 1.f;
    if (e == 3 && f == 0) hi = 6.f;
    if (e == 0) { if (f == 3) lo = .001f; if (f == 4) { lo = .02f; hi = 2.f; } if (f == 6) { lo = .02f; hi = 3.f; } }
}
// switch-like options (wave, slide, range ...): read/write as int
inline bool engOpt(Project& p, int k, int e, int f, int* get, const int* set) {
    if (k < 0 || k >= 4) return false;
    auto I = [&](int& r) { if (get) *get = r; if (set) r = *set; return true; };
    auto F = [&](float& r) { if (get) *get = (int)r; if (set) r = (float)*set; return true; };
    switch (e) {
        case 0: if (f == 0) return I(p.synth[k].wave); break;
        case 1: if (f == 0) return I(p.eng.acid.wave); if (f == 1) return I(p.eng.acid.slide); break;
        case 6: if (f == 0) return I(p.eng.chip.duty); if (f == 1) return I(p.eng.chip.arpm); if (f == 2) return I(p.eng.chip.oct); break;
        case 7: if (f == 0) return I(p.eng.sh101.range); if (f == 1) return I(p.eng.sh101.subMode); break;
        case 8: if (f == 0) return I(p.eng.mini.glideOn); if (f == 1) return I(p.eng.mini.decSw); break;
        case 9: if (f == 0) return F(p.bris.wave); if (f == 1) return F(p.bris.vmode); break;
    }
    return false;
}

void buildReverb(Convolver& c, float size, float sr);

// what drum track i plays of its sample: the edit and the chop only count while they belong to the sample on the track
inline std::string drumSid(const Project& p, int i) { return (isDrumT(i) && p.kit[i].rfind("smp:", 0) == 0) ? p.kit[i].substr(4) : std::string(); }
inline SampleRegion regionFor(const Project& p, int i) {
    SampleRegion r; if (!isDrumT(i)) return r; const std::string sid = drumSid(p, i); if (sid.empty()) return r;
    const SampleEdit& e = p.se[i];
    if (e.sid == sid) { r.st = std::max(0.f, std::min(1.f, e.st)); r.en = std::max(r.st, std::min(1.f, e.en)); r.fi = std::max(0.f, e.fi); r.fo = std::max(0.f, e.fo); r.g = std::max(-24.f, std::min(24.f, e.g)); r.rev = e.rev ? 1 : 0; }
    const ChopMap& c = p.chop[i];
    if (c.sid == sid && !c.cuts.empty()) { r.n = (int)std::min<size_t>(16, c.cuts.size()); for (int k = 0; k < r.n; ++k) r.cuts[k] = std::max(0.f, std::min(.999f, c.cuts[k])); }
    return r;
}

// what the sequencer plays, for MIDI out (clock and notes): kind 0 note, 1 step (len = step length s), 2 start, 3 stop
struct MidiOutEv { long long f = 0; int kind = 0, track = 0, note = 0; float vel = 0, len = 0; };

// Export (offline): the stems as the web export taps them (piece 152) – each track after its fader and pan, each bus after its
// pump (the synth bus before the kick duck), echo + space as their returns. The exporter appends every block; never set live.
const char* trackIdOf(int i);   // the web track id ("kick" …) of track i
struct TapSink { std::vector<float> trk[kTracks][2], bus[kBuses][2], fx[2], stm[2]; };   // stm: Stämmor's own bus (web 207 mkBus into the dry mix)
class Seq3 {
public:
    void prepare(float sampleRate);
    void load(const Project& p);     // call when not rendering (or swap safely between blocks)
    // take over an edited project while running (audio thread, no allocation): the old one is left in `p` to free elsewhere.
    // While playing, the pattern the engine is on stays (it follows the song itself).
    void adopt(Project& p);
    Project& project() { return P_; }
    void applyParams();              // after editing project() parameters
    void play(); void stop(); bool playing() const { return playing_; }
    /// time from play() to the first step for the next play() only (default .06 s, as the web page)
    void setPreroll(double s) { preroll_ = std::max(0.0, std::min(.06, s)); }
    void setTaps(TapSink* t) { taps_ = t; }   // export only (allocates while it runs)
    long long playStartFrame() const { return playF0_; }   // the frame of the first step of the last play()
    void queuePattern(int p) { queued_ = p; }
    // real-time safe edits (call from the audio thread, e.g. when draining a command queue)
    void setCell(int pat, int track, int step, const Cell& c) { if (pat >= 0 && pat < kPatterns && track >= 0 && track < kTracks && step >= 0 && step < kSteps) P_.cells[pat][track][step] = c; }
    void swapRoll(int pat, int melTrack, std::vector<RollNote>& notes) { if (pat >= 0 && pat < kPatterns && melTrack >= 0 && melTrack < kMel) P_.roll[pat][melTrack].swap(notes); }
    void setBPM(float bpm) { P_.bpm = std::max(40.f, std::min(240.f, bpm)); applyParams(); }
    void setPattern(int p) { if (playing_) queued_ = p; else P_.pat = p; }
    void setMute(int track, bool m) { if (track >= 0 && track < kTracks) { P_.mute[track] = m; applyParams(); } }
    int pattern() const { return P_.pat; }
    // switch a melodic track's instrument (short names fit std::string's small buffer: no allocation)
    void setInstrument(int k, int idx) { if (k >= 0 && k < kMel && idx >= 0 && idx < kNumEngines) { if (P_.inst[k] == "bris6" && idx != 10) mot_[k].allNotesOff(); if (P_.inst[k] == "wave" && idx != 11 && wav_[k]) wav_[k]->allNotesOff(); P_.inst[k] = kEngineNames[idx]; applyParams(); } }
    void setEngParam(int k, int e, int f, float v) { if (float* x = engFloat(P_, k, e, f)) { *x = v; if (e == 9) applyParams(); } }
    void setEngOpt(int k, int e, int f, int v) { if (engOpt(P_, k, e, f, nullptr, &v) && e == 9) applyParams(); }
    // live (web: XY pad + beat repeat). f −1..1 = lowpass/highpass, fx 0..1 = echo + space throw.
    void setPerform(bool on, float f, float fx);
    // beat repeat: mode 1 engage, 2 change length, 0 release; div 0..8 = 1/2 1/4 1/8 1/8T 1/16 1/16T 1/32 1/32T 1/64
    void repeat(int mode, int div);
    bool repeating() const { return rpPh_ != 0; }
    // plugins (web: S.fx) — 0 echo on, 1 echo feedback, 2 echo time, 3 space on, 4 space size, 5 tape on, 6 tape colour, 7 crush on, 8 crush bits, 9 crush mix
    void setFx(int field, float v);
    // a new reverb built off the audio thread (space size); returns the old one to free elsewhere (nullptr if built in)
    Convolver* swapReverb(Convolver* c);
    ~Seq3() { if (rev_ != &revA_) delete rev_; for (auto* r : rack_) delete r; }
    // samples (pointers owned by the Host; see sampler.hpp)
    void setLoop(int k, const SampleData* smp, float srcBpm, int bars, float norm);
    void setLoopOn(int k, bool on);
    void setLoopVol(int k, float v);
    void setChopSample(const SampleData* smp, float norm) { chpSmp_ = smp; chpNorm_ = norm; }   // (v482) the chop module's sample (nullptr: none)
    void startChop(long long f, float vel, int part, float semis, bool rev);
    void renderChop(int n);
    void setDrumSample(int i, const SampleData* smp, float norm);   // nullptr: back to the synth kit
    void previewSample(const SampleData* smp, float rate, float gain, double off = 0, double dur = -1);   // nullptr stops; off/dur in seconds (the sample editor plays from a point)
    void dropSample(const SampleData* smp);                          // nothing may play it after this returns
    void setRegion(int i, const SampleRegion& r) { if (isDrumT(i)) reg_[i] = r; }
    // BLONDA motor (engine "bris6")
    void setMotorPreset(int k, int i) { if (k < 0 || k >= kMel) return; mot_[k].loadPreset(i); P_.motor[k].preset = i; for (int p = 0; p < bris::kNumParams; ++p) P_.motor[k].vals[p] = mot_[k].getParam(p); }
    void setMotorParam(int k, int p, double v) { if (k < 0 || k >= kMel || p < 0 || p >= bris::kNumParams) return; mot_[k].setParam(p, v); P_.motor[k].vals[p] = mot_[k].getParam(p); }
    double motorMeter(int k) const { return (k >= 0 && k < kMel) ? motEnv_[k] : 0; }
    // BLONDA WAVE (engine "wave", v440): the host builds and prepares the synth off the audio thread and hands it over here;
    // the old one comes back so the host can free it (retire queue). Pending note events for the track are dropped.
    wave::Synth* setWave(int k, wave::Synth* s) { if (k < 0 || k >= kMel) return s; wave::Synth* o = wav_[k].release(); wav_[k].reset(s); wavN_[k] = 0; return o; }
    bool hasWave(int k) const { return k >= 0 && k < kMel && wav_[k] != nullptr; }
    // drum kit of track i (web: S.dk[id]); index into kKitNames
    void setKit(int i, int idx) { if (!isDrumT(i) || idx < 0 || idx >= kNumKits) return; dsmp_[i] = nullptr; P_.kit[i] = kKitNames[idx]; drums_[i].setKit(kKitNames[idx]); }
    void setGlideT(float v) { P_.glideT = v; }
    // BLONDA GLITCH (master): hold an effect (0 = let go), auto chance, which effects auto uses
    void dunkAudition(int ch, int track, float vel = .9f, float tune = 0, double delay = 0);   // delay: seconds ahead (note repeat schedules up to .1 s ahead)   // tune: semitones (the MIDI drum map's chromatic octave)   // web 233b audition: a DUNK channel played once (track < 0: past the tracks)
    void stxLive(int fx, bool on) { if (!P_.stx.eng) return; if (fx == 6) stxBus_.live6(on, (double)frame_ / sr_); else if (fx == 9) stxBus_.live9(on, (double)frame_ / sr_, stepDur()); else stxFx_.live(fx, on, stepDur(), frame_); }   // web E.live: the bus fx (1–5 worklet, 7 filter, 8 dip)
    void glitchHold(int fx) { glitch_.hold(fx, frame_, std::max(64, (int)std::lround(60.0 / P_.bpm / 4 * sr_))); }
    // several pads at once: src = the playing source (stutter … halv, 0 none), mods = bits 6 (crush) and 7 (gate) layered on top
    void glitchHoldSet(int src, int mods) { glitch_.holdSet(src, mods, frame_, std::max(64, (int)std::lround(60.0 / P_.bpm / 4 * sr_))); }
    // the page's pads (web gxSend): slices in steps, p the source's value, gate slice in steps, crush bits
    void glitchPads(int src, int mods, float slSteps, float p, float gateSteps, int bits) { const double sd = 60.0 / P_.bpm / 4 * sr_; heldPads_ = src > 0 || mods != 0;
        glitch_.holdSet(src, mods, frame_, std::max(64, (int)std::lround(slSteps * sd)), p, gateSteps > 0 ? std::max(32, (int)std::lround(gateSteps * sd)) : 0, bits); }
    bool heldPads_ = false;
    // a value per effect (web GXP / gxArgs): the slice in steps and the effect's value for value index i (-1: slDef, p 0)
    static void glitchArgs(int fx, int i, float slDef, float& sl, float& p);
    int glitchMaskNow() const { return glitch_.activeMask(); }
    void setGlitchAmt(float a) { P_.glitchAmt = std::max(0.f, std::min(1.f, a)); }
    void setGlitchMask(int m) { P_.glitchMask = m & 0x7F; }
    int glitchActive() const { return glitch_.active(); }
    void setChord(int t, bool on) { if (t == 7) P_.chordKeys = on; else if (t == 9) P_.chordPad = on; }
    void setSong(bool on) { P_.song = on; songStart_ = true; if (!on) chainIdx_ = -1; }
    void setChain(int k, int v) { if (k >= 0 && k < 8) P_.chain[k] = (v >= 0 && v < kPatterns) ? v : -1; }
    int chainIndex() const { return P_.song && playing_ ? chainIdx_ : -1; }
    void setSoloOn(int t, bool on) { if (P_.solo >= 0) { P_.solos[P_.solo] = 1; P_.solo = -1; } if (t >= 0 && t < kTracks) P_.solos[t] = on; else { P_.solos.fill(0); P_.soloX.clear(); } applyParams(); }   // several channels can be soloed; t < 0 clears
    void setBusPump(int b, int src, int rate, float shape, float rel, float amt) { if (b < 1 || b > 3) return; PumpParams& P = P_.bus[b].pump; P.src = src; P.rate = std::max(1, rate); P.shape = shape; P.rel = rel; P.amt = amt; }
    void setBusMute(int b, bool m) { if (b >= 0 && b < kBuses) { P_.bus[b].mute = m; applyParams(); } }
    void setBusSolo(int b, bool m) { if (b >= 0 && b < kBuses) { P_.bus[b].solo = m; applyParams(); } }
    // (v361) the loops bus (2) closes while any channel or module is solo and the loops are not (web busOn)
    bool soloX(int i) const { return std::find(P_.soloX.begin(), P_.soloX.end(), i) != P_.soloX.end(); }
    // (v435) a loop slot's mixer channel: S.loops[k].mute, and its solo (S.solos[53 + k]) – when any loop channel is solo only those play
    bool loopSlotOn(int k) const { if (P_.loops[k].mute) return false; bool any = false; for (int j = 0; j < 4; ++j) any = any || soloX(53 + j);
        if (soloX(70) && !any && !soloX(52)) return false;   // (v482) the chop module's solo (70) shares the loops' bus: the loops close unless they are soloed too
        return !any || soloX(53 + k); }
    bool busOn(int b) const { if (b == 2 && !P_.bus[2].solo && anySolo() && !soloX(52) && !soloX(53) && !soloX(54) && !soloX(55) && !soloX(56) && !soloX(70)) return false;   // 70 = the chop module (v482)
          // 52 = the loops card's S, 53–56 the loop channels' (v435)
        bool any = false; for (const auto& o : P_.bus) any = any || o.solo; return any ? P_.bus[b].solo != 0 : !P_.bus[b].mute; }
    float masterGR() const { return grDb_; }   // dB of gain reduction in the glue + limiter (for the meter)
    void setLen(int t, int L) { if (t >= 0 && t < kTracks) P_.len[t] = std::max(1, std::min(16, L)); }
    void setParam(int group, int track, int field, float v) {
        if (float* f = paramPtr(P_, group, track, field)) { float lo, hi; paramRange(group, field, lo, hi); *f = std::max(lo, std::min(hi, v)); applyParams(); }
    }
    // live notes from the keyboard / MIDI (lengthSec <= 0: held until noteOff)
    void liveNote(int track, int note, float vel, bool on);
    void releaseHeld(int k, bool all);   // (v434) let go of held live notes on synth k through the engine that has them (before it changes)
    // a live note at an engine frame (note repeat and other notes the page plays ahead): kept until its block, drums land on the frame
    void liveNoteAt(int track, int note, float vel, bool on, long long f);
    /// clips: what the page has queued (absolute targets per column, -2 = untouched) and its last scene; applied on the next bar
    struct ClipQ { std::array<int8_t, kTracks> c{}; int8_t stx = -2, lp = -2, scene = -1; int last = 0; bool has = false; };
    void clipQueue(const ClipQ& q);
    /// FX racks made off the audio thread (Host): racks[t] non-null replaces target t (0 master, 1 + i channel i); the old ones are
    /// put back into `racks` for the caller to free
    void swapRacks(std::array<FxRack*, kRacks>& racks);
    void render(float* L, float* R, int frames);
    int currentStep() const { return audible_; }   // the step you hear right now (-1 when stopped)
    int arrangementBar() const { return arrActive_ ? arrBar_ : -1; }   // (Studio) the arrangement's bar being played (scheduled a little ahead of the sound), -1 = not in the arrangement
    double timeSec() const { return (double)frame_ / sr_; }
    long long frame() const { return frame_; }
private:
    struct LiveAt { long long f = 0; int tr = 0, note = 0; float vel = 0; bool on = false; };
    std::array<LiveAt, 64> liveAt_{}; int liveN_ = 0; long long liveF_ = -1;
    void liveDue(long long end);
public:
    // MIDI out: what the last render scheduled (audio thread; the Host copies it into its queue after every block)
    int midiOutCount() const { return outN_; }
    const MidiOutEv* midiOut() const { return mout_; }
    void clearMidiOut() { outN_ = 0; }
    std::vector<float>* dbgBus = nullptr; const std::vector<float>* dbgInBus = nullptr; size_t dbgInPos = 0;   // tests: capture the bus before the master chain (interleaved)
    void bypassMasterDynamics() { dynBypass_ = true; comp_.threshold = 0; comp_.ratio = 1; comp_.knee = 0; }   // tests

private:
    Glitch glitch_;
    MidiOutEv mout_[256]; int outN_ = 0; bool liveCall_ = false; int liveKey_ = -1; float stepPt_ = 0; double tapeRate_ = 1;   // (v386) half time   // (v383) the live pad note being started (hold mode)
    void outPush(const MidiOutEv& e) { if (outN_ < 256) mout_[outN_++] = e; }
    double nowT_ = 0;   // start of the block being scheduled (nudged steps never land before it)
    struct Ev { long long f; int track; float vel; int note; float ls; int glide; float moC = 0, moSw = 0, moTau = 0; bool mo = false; };   // f = absolute frame; (v528) a note's motion: cents, sweep, its time
    struct Strip {
        WebParam pg{1.f};                 // pump duck
        Smoother g, pan, se, ss, dpre, dpost, mk, lpf, hpf, lpq, hpq;
        float bq[2][4]{};                 // lp/hp states (2 ch x 2 biquads)
        float lpc[5]{1, 0, 0, 0, 0}, hpc[5]{1, 0, 0, 0, 0}; float lastLp[2]{-1, -1}, lastHp[2]{-1, -1};
        float driveK = 0; float up[2]{}; HalfbandDecimator dec[2]; std::array<float, 2 * 128> lat{}; int li = 0; bool driveOn = false;
        int crushBits = 0; WebCompressor comp;
    };
    void schedule(long long blockEnd);
    void scheduleStep(long long f0);
    void trigger(int i, long long f, float vel, int note, float ls, int glide);
    void dispatch(long long blockStart, int frames);
    void duckAt(WebParam& g, double t, float a, float base);
    void pump(double t);
    static float web2lin(float);
    bool anySolo() const { if (P_.solo >= 0 || !P_.soloX.empty()) return true; for (int v : P_.solos) if (v) return true; return false; }
    bool soloOn(int i) const { return P_.solo == i || P_.solos[i] != 0 || (i >= 0 && i < kTracks && P_.stxSolo[i]); }
    bool isMuted(int i) const { return (anySolo() ? !soloOn(i) : P_.mute[i] != 0) || (arrActive_ && arrMute_[i]); }
    int trkLen(int i) const { int v = P_.len[i]; return v >= 1 && v <= 16 ? v : 16; }
    // web trkOn(): drums in use are the first nd of 0–5,10–19; synths the first ns of 6–9,20–23
    bool trkOn(int i) const { if (isMelT(i)) return melK(i) < P_.trkNS; const int k = i < 6 ? i : i - 4; return k < P_.trkND; }
    bool isDunk(int i) const { return i >= 0 && i < kTracks && dunkCh_[i] >= 0; }
    int dunkCh(int i) const { return dunkCh_[i]; }
    double stepDur() const { return 60.0 / P_.bpm / 4.0; }
    // (v511) PLUG modules in the engine (plug.hpp): the Host's bus, or none (export engines)
public:
    void setPlug(PlugBus* p) { plug_ = p; }
    float bpmNow() const { return P_.bpm; }
private:
    PlugBus* plug_ = nullptr;
    static constexpr int kPdcN = 8192; static_assert(kTracks == kPlugTracks && kBuses == kPlugBuses, "PLUG tracks and buses");
    std::vector<float> pdcL_, pdcR_, pdcKL_, pdcKR_; int pdcW_ = 0, pdcD_ = 0; float plugRL_[kPlugSlots][kPlugBlock] = {}, plugRR_[kPlugSlots][kPlugBlock] = {};   // pdcK: (v516) the glitch's keep copy waits with the mix
    static constexpr int kRetN = 1024; float retL_[kPlugSlots][kRetN] = {}, retR_[kPlugSlots][kRetN] = {}; int retW_ = 0;   // each slot's return delayed by what its tracks' path adds (comp look-ahead, drive)
    int plugPathLat(int k) const;

    struct StepMark { long long f; int step; }; std::array<StepMark, 32> marks_{}; int markW_ = 0; int audible_ = -1;
    Project P_; Noise prob_; float sr_ = 48000; long long frame_ = 0; bool playing_ = false; double preroll_ = .06; TapSink* taps_ = nullptr; size_t tapAt_ = 0; long long playF0_ = 0;
    // sequencer
    long long nextF_ = 0; double nextT_ = 0; int step_ = 0, gstep_ = 0, bar_ = 0, curStep_ = -1, queued_ = -1, chainIdx_ = -1; bool songStart_ = true;
    std::vector<Ev> evq_; std::vector<Glide> glides_; int glideN_ = 0;
    // instruments
    std::array<DrumTrack, kTracks> drums_; std::array<MelodicTrack, kMel> mel_; std::array<Bris, kMel> bris_;
    std::array<std::bitset<128>, kTracks> held_{};   // (v434) live notes that are down (keyboard / MIDI / the page), per track
    std::array<StxTrack, kMel> stx_; std::array<MsxTrack, kMel> msx_; std::array<bool, kMel> msxOn_{}; StxBus stxBus_; StxBusFx stxFx_; Stm stm_; bool stxWasOn_ = false; StxState stxSt_; std::array<bool, kMel> stxOn_{}; bool stxAny_ = false;
    std::array<float, 128> stxPL_{}, stxPR_{}, stxDL_{}, stxDR_{};
  public:
    // the Host binds the sample slots' buffers (UI thread builds the state, the audio thread swaps it in)
    void setStxState(const StxState& s) { stxSt_ = s; stxBus_.apply(); }   // the sends and gains follow the new state (eng, eko, rum, vol …)
    void setWant(StxWant* w) { want_ = w; }
    bool motSet(const char* key, float v);   // one recorded knob value (web motWrite): the project's param, true if the engine must re-apply
    bool arrActive_ = false, arrFresh_ = true, arrLp_ = true, arrStx_ = true; int arrBar_ = 0, arrIdx_ = -1; std::array<bool, kTracks> arrMute_{};
    struct ArrEv { long long f; int idx; }; std::array<ArrEv, 8> arrQ_{}; int arrW_ = 0, arrR_ = 0;   // a section's mutes land on its bar
    bool arrStep(double t);   // web arrBar: true while the arrangement plays
    struct KnobEv { long long f; int pat, idx, xidx; };
    std::array<KnobEv, 64> knobQ_{}; int knobW_ = 0, knobR_ = 0;
    void knobRun(long long upTo);   // the host's queue of instrument notes to render
    StxWant* want_ = nullptr;
  private:
    // mixing
    dunk::Dunk dunk_; std::array<int, kTracks> dunkCh_{}; std::array<bool, kTracks> dunkTail_{}; std::array<long long, kTracks> dunkAud_{}; std::vector<float> audL_, audR_;
    // Orbit (web 233b): its voices (DUNK track id kOrbT) → highpass (web BiquadFilter, Q −3.0103 dB) → level → mute → the drum bus
    static constexpr int kOrbT = kTracks + 1;
    std::array<std::vector<float>, 8> ocL_, ocR_; std::array<Smoother, 8> ocV_, ocP_, ocG_; float ocPk_[8] = {}, ocMs_[8] = {};   // (v468) Orbit's sound channels (web 233b OB.ch[c]: rack → level → pan → mute / solo)
    std::vector<float> chpL_, chpR_; const SampleData* chpSmp_ = nullptr; float chpNorm_ = 1, chpPk_ = 0, chpMs_ = 0; Smoother chpV_, chpP_, chpG_;   // (v482) the chop module: voices → level → pan → mute → rack → the loops' bus
    std::vector<float> orbL_, orbR_; double orbZ_[2][2]{}, orbF_ = 1, orbFc_ = -1, orbC_[5]{1, 0, 0, 0, 0}; float orbLv_ = 1, orbMu_ = 1;
    void renderOrbit(int n);
    std::array<Strip, kTracks> strips_;
    std::vector<float> chL_[kTracks], chR_[kTracks];
    WebParam duck_{1.f};
    // master
    std::array<bris::Bris, kMel> mot_;
    struct MotEv { long long f; int note; float vel; bool on; uint32_t gen; float len = 0; };   // len (v451): a Wave note's length for its modulation (0: held / live)
    std::array<std::array<MotEv, 128>, kMel> motQ_{}; std::array<int, kMel> motN_{};
    std::array<std::array<uint32_t, 128>, kMel> motGen_{}; std::array<double, kMel> motEnv_{};
    void motorEvent(int k, long long f, int note, float vel, bool on, uint32_t gen = 0) { if (motN_[k] < 128) motQ_[k][motN_[k]++] = {f, note, vel, on, gen}; }
    void renderMotor(int k, long long b0, int n, float* L, float* R);
    std::array<std::unique_ptr<wave::Synth>, kMel> wav_;
    std::array<std::array<MotEv, 128>, kMel> wavQ_{}; std::array<int, kMel> wavN_{}; std::array<std::array<uint32_t, 128>, kMel> wavGen_{};
    void waveEvent(int k, long long f, int note, float vel, bool on, uint32_t gen = 0, float len = 0) { if (wavN_[k] < 128) wavQ_[k][wavN_[k]++] = {f, note, vel, on, gen, len}; }
    // (v451) Wave's modulation (S.mods.wave): the newest note's start, length, velocity and random value per track
    std::array<double, kMel> wmT0_{}; std::array<float, kMel> wmLen_{}, wmVel_{}, wmRnd_{}; Noise wmRng_;
    void waveMods(int k, double T);
    int vmM_(int k) const { return P_.vmM[k]; } float vmGl_(int k) const { return P_.vmGl[k]; }
    void renderWave(int k, long long b0, int n, float* L, float* R);
    struct LoopRt { const SampleData* s = nullptr; float srcBpm = 120; int bars = 1; float norm = 1; };
    std::array<LoopRt, 4> loopRt_{}; std::array<const SampleData*, kTracks> dsmp_{}; std::array<float, kTracks> dnorm_{};
    std::array<SampleVoice, 32> svox_{}; std::array<bool, kTracks> sampleTail_{}; std::array<LoopVoice, 16> lvox_{}; long long sAge_ = 0;
    std::array<SampleRegion, kTracks> reg_{};
    void startSample(int i, long long f, float vel, int slice);
    LoopVoice* startLoop(int slot, const SampleData* s, long long f, double dur, double rate, float lv);
    void killLoops(int slot);   // -1: every loop, -2: the preview
    void renderSamples(long long b0, int n);
    void renderLoops(long long b0, int n);
    Smoother perf_, rpDry_, rpWet_; bool perfOn_ = false; float perfF_ = 0, perfFx_ = 0; void perfTargets();   // (v497) the held XY's own values, put back whenever the master's targets are set
    // (v349) the master fx modulation (web 257d, S.mods.mfx): each row's target resolved (0..7 the classic knobs, 100 + slot the
    // master rack's knob `key`), the rack entries it moves (copies without their id, so changing them allocates nothing)
    struct MfxT { int kind = -1, key = -1; }; std::array<MfxT, 24> mfxT_{}; bool mfxWas_ = false; std::array<FxEntry, 8> mfxE_{};
    float mfxDrive_ = 0; int mfxBits_ = 6;
    long long mapN_[kTracks] = {}; int mapW_[kTracks] = {};   // (v538) the drum maps' hit counts and walk places (from 0 at every play)
    void linksBlock(long long b0, int n);   // (v535) links: before the strips, so the racks and the channels have this block's values
    double hitT_[kTracks][2] = {}; float hitV_[kTracks][2] = {}; float lkEnv_[32] = {}, lkS_[32] = {}; float lkVol_[kTracks] = {}, lkVolT_[kTracks] = {}, lkPan_[kTracks] = {}, lkPanT_[kTracks] = {}; bool lkOn_[kRacks][8] = {}, lkVolOn_[kTracks] = {}, lkPanOn_[kTracks] = {}; std::array<std::array<FxEntry, 8>, kRacks> lkW_;
    void mfxResolve(); void mfxBlock(double t); void masterTargets(const MasterParams& m, const FxParams& X);
    std::vector<float> rpBuf_[2][2]; int rpPh_ = 0, rpCur_ = 0, rpCap_ = 1, rpW_ = 0, rpPos_ = 0, rpLen_ = 1, rpNew_ = 1, rpShort_ = 0; long long rpT_ = 0; bool rpLoop_ = false;
    std::vector<float> dlL_, dlR_; int dlW_ = 0; Smoother dlTime_, fb_, dRet_, rRet_, pre_, post_, tapeF_, crushWet_, crushDry_, lpF_, hpF_, out_;
    float dToneC_[5]{}, dToneZ_[2][2]{}, rHpC_[5]{}, rHpZ_[2][2]{}, tapeC_[5]{}, tapeZ_[2][2]{}, mLpC_[5]{}, mLpZ_[2][2]{}, mHpC_[5]{}, mHpZ_[2][2]{};
    float lastTape_ = -1, lastMLp_ = -1, lastMHp_ = -1;
    float shUp_[2]{}; HalfbandDecimator shDec_[2]; std::array<float, 2 * 128> shLat_{}; int shLi_ = 0;
    Convolver revA_; Convolver* rev_ = &revA_; WebCompressor comp_, lim_;
    std::vector<float> busL_, busR_, dInL_, dInR_, rInL_, rInR_, tmpL_, tmpR_;
    // buses (web mkBus): in -> drive (2x shaper) -> LP -> HP -> glue comp -> makeup -> level·on -> dry; sends gated by on
    struct BusRt { std::vector<float> L, R; Smoother lv, gate, dpre, dpost, lpf, hpf, mk; float lastLp = -1, lastHp = -1, lpc[5]{}, hpc[5]{}, z[2][4]{};
                   float up[2]{}; HalfbandDecimator dec[2]; std::array<float, 2 * 128> lat{}; int li = 0; bool driveOn = false; float driveK = 1; WebCompressor comp; };
    std::array<BusRt, kBuses> bus_; std::array<std::vector<float>, kBuses> gate_; bool dynBypass_ = false;
    void processBus(int b, int n);
    void runBus(BusRt& B, int n);   // a bus's filters, drive, compressor and level
    // what is kept out of the glitch (web 186): copies of the first three buses (Orbit is never kept out) (same settings and pump) that only the kept sounds go
    // through; the glitch works on the mix minus the copy and adds the copy back clean
    std::array<BusRt, 3> kb_; std::vector<float> keepL_, keepR_; bool gxKeep_ = false;
    struct VmsB { double t = -1, end = -1; int n = -1; }; std::array<VmsB, kMel> vmsB_{};   // (v452) Bris: the track's last note, for the voice row
    void brisVoiceMode(int k, int note, float len, double t, int& nn, float& iv, float& time, bool& cut);
    double brisModT0_ = 0; Noise brisRng_;   // bris modulation (web piece 187): song start for free LFOs / steps, the per-note random value
    bool brisMod(int k, float vel, float len, long long frame, BrisParams& out, float* rndOut = nullptr);   // this note's settings moved by S.mods.bris
    std::array<FxRack*, kRacks> rack_{};   // the racks playing (owned here, freed by the Host)
    // clips playing: per track pattern (-1 = silent), loops on/off, the queue and the last scene (web CLX)
    std::array<int8_t, kTracks> clipPlay_{}; bool clipLp_ = false, clipStx_ = false, clipActive_ = false; ClipQ clipQ_{}; int clipLast_ = 0;
    bool clipBar();
    void rackParams();   // knob values / bypass from the project into the racks (no allocation)
    // shaped pump (web pumpHit with a curve): dip to `floor` in 4 ms, then floor + (1-floor)·u^p over `rel`
    struct PumpEnv { struct E { double t0; float start, floor, rel, p; }; E e[8]; int n = 0;
        float at(double t) const { int k = -1; for (int i = 0; i < n; ++i) if (e[i].t0 <= t) k = i; if (k < 0) return n ? e[0].start : 1.f; const E& v = e[k]; const double d = t - v.t0;
            if (d < .004) return v.start + (v.floor - v.start) * (float)(d / .004); if (d < .005) return v.floor; const double u = (d - .005) / v.rel; return u >= 1 ? 1.f : v.floor + (1 - v.floor) * (float)std::pow(u, (double)v.p); }
        void push(double t0, float floor, float rel, float p) { const float st = at(t0); while (n > 0 && e[n - 1].t0 >= t0) --n; if (n == 8) { for (int i = 1; i < 8; ++i) e[i - 1] = e[i]; --n; } e[n++] = {t0, st, floor, std::max(.02f, rel), p}; }
        void prune(double now) { while (n > 1 && e[1].t0 <= now) { for (int i = 1; i < n; ++i) e[i - 1] = e[i]; --n; } }
        void clear() { n = 0; } };
    PumpEnv penv_[kBuses]; WebParam lpDuck_{1.f}, orDuck_{1.f};   // orDuck_: web A.buses.or.pg (v346)
    void pumpHit(int b, double t);
    double pumpLast_[kBuses] = {-9, -9, -9, -9};
    public: float busPeak(int b) const { return busPk_[b]; } private: float busPk_[kBuses] = {};
    // meters for the page in the app (its analysers hear nothing there): each track after fader + pan, each bus after its pump
    // (as the web's analysers tap them): this block's peak and a mean square smoothed over ~50 ms
    public: float trackPeak(int i) const { return trkPk_[i]; } float trackMs(int i) const { return trkMs_[i]; } float busPeakOut(int b) const { return busPo_[b]; } float busMsOut(int b) const { return busMo_[b]; }
    private: float trkPk_[kTracks] = {}, trkMs_[kTracks] = {}, trkAcc_[kTracks] = {}, busPo_[kBuses] = {}, busMo_[kBuses] = {};
    // the Starter's shared chain and Stämmor's bus (their output, as the web's E.an / E.bus.an hear it), and the compressors'
    // gain reduction in dB (web DynamicsCompressorNode.reduction, ≤ 0): glue, limiter, the multiband's three bands
    public: void extraMeters(float* x) const { x[0] = stxPo_; x[1] = std::sqrt(std::max(0.f, stxMo_)); x[2] = stmPo_; x[3] = std::sqrt(std::max(0.f, stmMo_));
        auto db = [](float g) { return -std::fabs(20.f * std::log10(std::max(1e-6f, g))); };
        x[4] = db(comp_.reduction()); x[5] = db(lim_.reduction()); for (int b = 0; b < 3; ++b) x[6 + b] = db(mb_.cp[b].reduction());
        const double t = (double)frame_ / sr_; x[9] = duck_.valueAt(t); x[10] = lpDuck_.valueAt(t) * penv_[2].at(t); x[11] = orDuck_.valueAt(t) * penv_[3].at(t); x[104] = chpPk_; x[105] = std::sqrt(std::max(0.f, chpMs_));
        for (int k = 0; k < 4; ++k) { x[80 + 2 * k] = lsPk_[k]; x[81 + 2 * k] = std::sqrt(std::max(0.f, lsMs_[k])); }
        for (int c = 0; c < 8; ++c) { x[88 + 2 * c] = ocPk_[c]; x[89 + 2 * c] = std::sqrt(std::max(0.f, ocMs_[c])); }   // (v468) Orbit's sound channels
        for (int s = 0; s < 4; ++s) { float* o = x + 12 + s * 17; const FxRack* R = rack_[0]; if (R && s < R->n && R->fx[s]) { o[0] = (float)R->fx[s]->type(); R->fx[s]->meter(o + 1); } else { o[0] = -1; for (int i = 1; i < 17; ++i) o[i] = 0; } } }   // the pump indicators: web A.duck.gain, A.buses.lp.pg.gain, A.buses.or.pg.gain
    private: float stxPo_ = 0, stxMo_ = 0, stmPo_ = 0, stmMo_ = 0;
    std::array<std::vector<float>, 4> lsL_, lsR_; std::array<Smoother, 4> lsPan_, lsGate_; float lsPk_[4] = {}, lsMs_[4] = {};   // (v435) the loop slots' own channels (web 118 loopCh)
    void measureAdd(const float* L0, const float* R0, const float* L1, const float* R1, int n, float& pk, float& ms);
    // mastering: EQ shelves/peak, M/S width, loudness gain between the filter and the glue / limiter
    Smoother eqLg_, eqMg_, eqHg_, width_, loud_; float lastEq_[3]{-99, -99, -99}, eqC_[3][5]{}, eqZ_[3][2][2]{}; float grDb_ = 0;
    Smoother eqLf_, eqMf_, eqMq_, eqHf_; float lastEqF_[3]{-1, -1, -1}, lastEqQ_ = -1;   // the old three's frequency and Q (web 211)
    struct EqBell { Smoother f, q, g; float lf = -1, lq = -1, lg = -99, c[5]{}, z[2][2]{}; };
    struct EqCut { Smoother f, q; int n = 0; float lf = -1, lq = -1, cl[5]{}, cm[5]{}, z[4][2][2]{}; };
    EqBell bell_[3]; EqCut cut_[2];   // bells 1 2 4; cuts: 0 low cut (HP), 1 high cut (LP)
    // multiband (web 212): LR24 crossovers (two Butterworth biquads each), an allpass at f2 on the low band, a compressor and make-up per band
    struct MbRt { Smoother dry, wet, f1, f2, mk[3]; float l1 = -1, l2 = -1, c1l[5]{}, c1h[5]{}, c2l[5]{}, c2h[5]{}, cap[5]{};
                  float z[2][9][2]{}; WebCompressor cp[3]; std::vector<float> b[3][2]; } mb_;
    void processMb(int n);
};

} // namespace blonda
