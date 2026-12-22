// BLONDA fx – the SEQ.3 page's FX rack (web piece 213 + its worklet BFX_SRC in piece 212), ported effect for effect.
// One Fx = one effect in a rack (master, or a mixer channel between its make-up gain and its pump / fader).
// Made (and its delay lines allocated) off the audio thread; process() allocates nothing.
#pragma once
#include <array>
#include <cstdint>
#include <memory>
#include <string>
#include <vector>

namespace blonda {

// the effects, in the page's ORDER
enum FxType : int { FxChorus, FxFlanger, FxPhaser, FxTremolo, FxAutopan, FxVibrato, FxRotary, FxPlate, FxHall, FxRoom, FxSpring, FxShimmer,
                    FxPingpong, FxTapeecho, FxOverdrive, FxDistortion, FxFuzz, FxAutowah, FxAutofilter, FxRingmod,
                    FxCalm, FxDyneq, FxDeess, FxClipper,   // (v400) mastering
                    FxTape, FxCrush,                       // (v423) the master's old tape and crush as effects you choose
                    FxLofi, FxPunch, FxDrumbus, FxGrain,          // (v425) character effects
                    FxButter,                              // (v464) butter, for drums
                    FxEq, FxDjeq, FxHpf, FxLpf,              // (v476) EQ, DJ EQ, high pass, low pass
                    FxSplit, FxUnison, FxHarmony, FxFormant, FxOtt, FxFold,
                    FxRepeat, FxTapestop, FxStretch, FxScratch, FxTypes };   // (v537) time effects   // (v534) modular: split lanes and the ensemble effects   // (v476) EQ, DJ EQ, high pass, low pass
// every knob name any effect has (the page's p keys)
enum FxKey : int { FkRate, FkDepth, FkDelay, FkVoices, FkWidth, FkMix, FkManual, FkFeedback, FkStereo, FkCenter, FkStages, FkSync, FkShape, FkSpeed,
                   FkDrive, FkDecay, FkPredelay, FkSize, FkDamp, FkTone, FkMod, FkLowcut, FkEarly, FkTension, FkDrip, FkShimmer, FkTime, FkWow,
                   FkLevel, FkSens, FkFreq, FkRange, FkReso, FkMode, FkType, FkDrift,
                   FkSharp, FkDelta, FkThresh, FkF1, FkF2, FkF3, FkG1, FkG2, FkG3, FkCeiling, FkSoft, FkBits,
                   FkFlutter, FkHiss, FkWobble, FkNoise, FkPunch, FkSustain, FkSub, FkClip, FkBoom, FkCrunch, FkAir, FkGlue, FkDensity, FkSpread, FkPitch, FkFreeze, FkAge, FkBump, FkAmount, FkShack,
                   FkLf, FkLg, FkLmf, FkLmg, FkHmf, FkHmg, FkQ, FkHf, FkHg, FkOut, FkLow, FkMid, FkHigh, FkSlope,
                   FkL0, FkL1, FkL2, FkDetune, FkUp, FkI1, FkI2, FkI3, FkVowel, FkShift, FkBias, FkDown, FkHold, FkDiv, FkGate, FkKeys };   // (v534)   // (v476)

int fxTypeOf(const std::string& t);          // -1 if unknown
int fxKeyOf(const std::string& k);           // -1 if unknown
bool fxHasKey(int type, int key);            // does this effect have that knob
float fxDefault(int type, int key);          // the page's default (DEFS)
bool fxDiscrete(int type, int key);          // opts / int knobs: jump, never glide

/// one effect as the project has it (S.master.rack[i], S.tfx[id].rack[i])
struct FxEntry { std::string id; int type = -1; bool on = true; std::array<float, FkKeys> p{}; std::array<bool, FkKeys> has{};
    std::vector<FxEntry> lanes[3];   // (v534) a split's lanes: each up to four effects (the page's e.lanes), filtered as the page does (fxLaneOk)
};
/// (v534) may this effect sit in a split's lane (the page's LANE_OK: no stompbox graph, no mastering, no split)
bool fxLaneOk(int type);

class Fx {
public:
    Fx(int type, double sr, const FxEntry& e, double bpm);
    ~Fx();
    int type() const { return type_; }
    /// new knob values / bypass / tempo (from the project; no allocation)
    void set(const FxEntry& e, double bpm);
    /// in place, n <= 128 (the page's render quantum: knobs glide once per call)
    void process(float* L, float* R, int n);
    /// (v403) what a mastering effect does right now, for its picture: calm 16 band gains (dB), dynamic eq 3, de-esser 1, clipper [dB over the ceiling]
    void meter(float* m16) const;
    struct Impl;
private:
    int type_;
    Impl* m_;
};

/// a rack: up to eight effects in order
struct FxRack {
    int n = 0; Fx* fx[8] = {};
    ~FxRack() { for (int i = 0; i < n; ++i) delete fx[i]; }
    void process(float* L, float* R, int frames) { for (int i = 0; i < n; ++i) fx[i]->process(L, R, frames); }
};

}  // namespace blonda
