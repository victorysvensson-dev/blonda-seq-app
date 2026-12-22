// BLONDA SEQ — platform-independent host glue: a lock-free command queue from the UI thread to the audio thread,
// engine hot-swap and a retire queue so every allocation/free happens off the audio thread.
// Used by the iOS/macOS AVAudioEngine host (App/Sources/Engine/BLONDAEngine.mm) and tested on Linux (tools/hosttest.cpp).
#pragma once
#include "fxjson.hpp"
#include <set>
#include "seq3.hpp"
#include "dice.hpp"
#include <algorithm>
#include <array>
#include <climits>
#include <atomic>
#include <unordered_map>
#include <cmath>
#include <cstring>
#include <memory>
#include <vector>

namespace blonda {

template <class T, int N> struct SPSC {   // single producer / single consumer ring
    T buf[N]; std::atomic<int> w{0}, r{0};
    bool push(const T& v) { const int i = w.load(std::memory_order_relaxed), n = (i + 1) % N; if (n == r.load(std::memory_order_acquire)) return false; buf[i] = v; w.store(n, std::memory_order_release); return true; }
    bool pop(T& v) { const int i = r.load(std::memory_order_relaxed); if (i == w.load(std::memory_order_acquire)) return false; v = buf[i]; r.store((i + 1) % N, std::memory_order_release); return true; }
};

class Host {
public:
    enum Type : int { Update, PlayAt, Play, BPM, SetCell, SetRoll, Pattern, Mute, NoteOn, NoteOff, Swap, Param, Solo, Len, Inst, EngParam, EngOpt, Song, Chain, Perform, Repeat, Fx, Reverb, Loop, LoopOn, LoopVol, DrumSmp, Preview, Drop, GlideT, Chord, MotPreset, MotParam, Kit, GlitchHold, GlitchAmt, GlitchMask, GlitchSet, GlitchPads, NoteAt, Racks, ClipQueue, Region, BusFlag, BusPump, StxSt, StxLive, DunkAud, Knob, ChopSmp, WaveSet };
    struct Cmd { Type type = Play; int a = 0, b = 0, c = 0; float f = 0, g = 0; double d = 0; Cell cell; std::vector<RollNote>* roll = nullptr; Seq3* engine = nullptr; Convolver* rev = nullptr; SampleData* smp = nullptr; SampleRegion reg; Project* proj = nullptr; StxState* stx = nullptr; std::array<FxRack*, kRacks>* racks = nullptr; Seq3::ClipQ* clip = nullptr; wave::Synth* wav = nullptr; char key[48] = {}; };   // key: Knob (a knob's MIDI-learn key)

    ~Host() { shutdown(); }

    // ---- UI thread -------------------------------------------------------------------------------------------
    float sampleRate = 48000;
    bool load(const std::string& json, std::string* err) {
        Project p; if (!p.loadJSON(json, err)) return false;
        base_ = json; hist_.clear(); redo_.clear();   // undo does not reach into another project
        ui = p; auto* e = new Seq3(); e->setWant(&want_); e->prepare(sampleRate); e->load(p);   // allocations happen here, not in audio
        for (int k = 0; k < kMel; ++k) if (wavProto_[k]) e->setWave(k, waveCopy(k));   // (v440) the loaded Serum presets go on with the new engine
        { rackSig_.fill(std::string()); std::array<FxRack*, kRacks> r{}; buildRacks(p, r); e->swapRacks(r); for (auto* x : r) delete x; }
        Cmd c; c.type = Swap; c.engine = e; send(c); bindSig_.clear(); rebindSamples(); return true;
    }
    void togglePlay() { Cmd c; c.type = Play; send(c); }
    // the SEQ.3 app (Shell): the page is the editor, the engine follows it. A changed project goes to the running engine
    // without stopping it (voices, tails and the transport go on); parsing and the sample regions happen here, not in audio.
    bool update(const std::string& json, std::string* err) {
        auto* p = new Project(); if (!p->loadJSON(json, err)) { delete p; return false; }
        ui = *p; base_ = json;
        Cmd c; c.type = Update; c.proj = p; send(c);
        { auto* r = new std::array<FxRack*, kRacks>{}; if (buildRacks(ui, *r)) { Cmd f; f.type = Racks; f.racks = r; send(f); } else delete r; }
        for (int i = 0; i < kTracks; ++i) if (isDrumT(i)) { Cmd r; r.type = Region; r.a = i; r.reg = regionFor(ui, i); send(r); }
        rebindSamples();
        return true;
    }
    /// The SEQ.3 app: gives the engine the samples the project uses (drum one-shots, loops) that are in the bank, with the
    /// page's data for each (Project::smpMeta: norm, tempo, bars). Only sends when something changed; call after a sample
    /// arrives too.
    static std::string atmId(int k) { static const char* n[] = {"vinyl", "regn", "rum"}; return std::string("atm:") + n[k >= 0 && k < 3 ? k : 0]; }
    /// (STUDIO) the sample ids the project uses that are not in the bank yet: drum one-shots, loops, the Starter's sample
    /// slots and Sample+ regions. One id per line. Copies the page renders itself (stretched loops, the atmosphere bed) are
    /// not listed. UI thread.
    std::string missingSamples() const {
        std::string out; std::set<std::string> seen;
        auto add = [&](const std::string& id) { if (!id.empty() && !bank_.count(id) && seen.insert(id).second) { out += id; out += '\n'; } };
        for (int i = 0; i < kTracks; ++i) add(drumSample(i));
        for (int k = 0; k < 4; ++k) add(ui.loops[k].sid);
        for (int q = 0; q < 2; ++q) { const auto& M = ui.stxSlots[q]; if (!M.valid) continue; if (!M.kit) add(M.id); for (const auto& b : M.bufs) add(b); }
        for (int k = 0; k < kMel; ++k) { const auto& M = ui.msx[k]; if (!M.valid) continue; for (const auto& r : M.rg) add(r.buf); }
        return out;
    }
    void rebindSamples() {
        std::string sig;
        for (int i = 0; i < kTracks; ++i) { const std::string sid = drumSample(i); if (!sid.empty()) sig += "d" + std::to_string(i) + ":" + sid + (bank_.count(sid) ? "+" : "-") + ";"; }
        for (int k = 0; k < 4; ++k) { const LoopSlot& L = ui.loops[k]; const std::string& sid = L.sid; if (!sid.empty()) sig += "l" + std::to_string(k) + ":" + sid + (bank_.count(sid) ? "+" : "-") + std::to_string(L.bars)
            + "r" + std::to_string(L.rate) + L.sb + (L.sb.empty() ? "" : (bank_.count(L.sb) ? "+" : "-")) + L.sbk + ";"; }
        if (!ui.chp.sid.empty()) sig += "c:" + ui.chp.sid + (bank_.count(ui.chp.sid) ? "+" : "-") + ";";   // (v482) the chop module's sample
        sig += "b" + std::to_string(ui.bpm) + "g" + std::to_string(lpGen_) + ";";   // (v380) a loop's rate depends on the tempo; a replaced stretched copy must be bound again
        for (const auto& m : ui.smpMeta) sig += m.first + "=" + std::to_string(m.second.norm) + "," + std::to_string(m.second.bpm) + "," + std::to_string(m.second.bars) + ";";
        for (int q = 0; q < 2; ++q) { const auto& M = ui.stxSlots[q]; sig += "s" + std::to_string(q) + M.id + (M.valid ? "v" : "-") + std::to_string(M.sl.size()) + std::to_string(M.lv) + std::to_string(M.norm);
            for (const auto& b : M.bufs) sig += (bank_.count(b) ? "+" : "-"); }
        sig += "i" + std::to_string(insGen_) + ";";
        for (int k = 0; k < kMel; ++k) { const auto& M = ui.msx[k]; if (!M.valid) continue; sig += "m" + std::to_string(k) + (M.loop ? "L" : "") + std::to_string(M.att) + std::to_string(M.dec) + std::to_string(M.sus) + std::to_string(M.rel) + std::to_string(M.ka) + std::to_string(M.kd) + std::to_string(M.ks) + std::to_string(M.kr);
            for (const auto& r : M.rg) sig += r.buf + (bank_.count(r.buf) ? "+" : "-"); }
        { const StxState& S = ui.stx; sig += std::to_string(S.ton) + std::to_string(S.eko) + std::to_string(S.rum) + std::to_string(S.pump) + std::to_string(S.vol) + std::to_string(S.fo) + std::to_string(S.drv) + std::to_string(S.tejp)
            + std::to_string(S.tail) + std::to_string(S.br) + std::to_string(S.len) + (S.on ? "O" : "o") + (S.eng ? "E" : "e") + std::to_string(S.fx) + "p" + std::to_string(S.steps)
            + std::to_string(S.lx[0]) + "," + std::to_string(S.lx[1]) + "," + std::to_string(S.lx[2]) + "," + std::to_string(S.lx[3]) + "a" + std::to_string(S.atm) + std::to_string(S.atmK) + (S.muteAll ? "M" : "m") + (S.muteAck ? "K" : "k")
            + (bank_.count(atmId(S.atmK)) ? "+" : "-"); }   // everything StxBus reads from this copy
        if (sig == bindSig_) return; bindSig_ = sig;
        {   // the Starter's state with the sample slots' buffers (bank pointers; the bank keeps them alive)
            auto* S = new StxState(ui.stx);
            for (int q = 0; q < 2; ++q) { const auto& M = ui.stxSlots[q]; StxSlot& Q = S->smp[q]; Q = StxSlot{}; if (!M.valid) continue;
                Q.kit = M.kit; Q.ett = M.ett; Q.bass = M.bass; Q.lv = M.lv; Q.norm = M.norm; Q.nsl = 0;
                auto find = [&](const std::string& id) -> const SampleData* { auto it = bank_.find(id); return it == bank_.end() ? nullptr : it->second; };
                if (!M.kit) Q.buf = find(M.id);
                for (size_t i = 0; i < M.sl.size() && Q.nsl < 48; ++i) { StxSlice s = M.sl[i]; s.buf = M.kit ? find(M.bufs[i]) : nullptr; if (M.kit && !s.buf) continue; Q.sl[Q.nsl++] = s; }
                Q.valid = Q.nsl > 0 && (M.kit || Q.buf);
            }
            { auto it = bank_.find(atmId(S->atmK)); S->atmBuf = it == bank_.end() ? nullptr : it->second; }   // the atmosphere bed (rendered by the page)
            // the rendered instrument notes: "ins:<name>:<note>" (":m" mono)
            for (const auto& kv : bank_) { const std::string& id = kv.first; if (id.compare(0, 4, "ins:") != 0) continue;
                const size_t a = id.find(':', 4); if (a == std::string::npos) continue; const int ii = stxInsIndex(id.substr(4, a - 4)); if (ii < 0) continue;
                const int n = std::atoi(id.c_str() + a + 1); if (n < 0 || n > 127) continue;
                S->ins[ii].b[n] = kv.second; S->ins[ii].mono[n] = id.size() > 2 && id.compare(id.size() - 2, 2, ":m") == 0; S->ins[ii].count++; }
            // Sample+: each track's regions with their buffers (the loop points from the instrument's rate to the engine's)
            for (int k = 0; k < kMel && k < (int)S->msx.size(); ++k) { const auto& M = ui.msx[k]; MsxInst& I = S->msx[k]; I = MsxInst{}; if (!M.valid) continue;
                I.loop = M.loop; I.att = M.att; I.dec = M.dec; I.sus = M.sus; I.rel = M.rel; I.ka = M.ka; I.kd = M.kd; I.ks = M.ks; I.kr = M.kr;
                for (const auto& r : M.rg) { if (I.nrg >= 64) break; auto it = bank_.find(r.buf); if (it == bank_.end()) continue; MsxRegion& g = I.rg[I.nrg++];
                    const double q = sampleRate / std::max(1.0, r.sr); g.lo = r.lo; g.hi = r.hi; g.root = r.root; g.loopS = r.loopS * q; g.loopE = r.loopE * q; g.buf = it->second; }
                I.valid = I.nrg > 0; }
            Cmd c; c.type = StxSt; c.stx = S; send(c);
        }
        auto meta = [&](const std::string& id) { auto it = ui.smpMeta.find(id); return it == ui.smpMeta.end() ? SampleMeta{} : it->second; };
        for (int i = 0; i < kTracks; ++i) { const std::string sid = drumSample(i); if (!isDrumT(i)) continue; bindDrum(i, sid.empty() ? 1.f : meta(sid).norm); }
        { const std::string& sid = ui.chp.sid; auto it = sid.empty() ? bank_.end() : bank_.find(sid);   // (v482) the chop module's sample, or none
          Cmd c; c.type = ChopSmp; c.f = sid.empty() ? 1.f : meta(sid).norm; c.smp = it == bank_.end() ? nullptr : it->second; send(c); }
        for (int k = 0; k < 4; ++k) { const std::string& sid = ui.loops[k].sid;
            if (sid.empty()) { if (loopBound_[k]) { loopBound_[k] = false; Cmd c; c.type = Loop; c.a = k; c.b = 1; c.f = 120; c.g = 1; c.smp = nullptr; send(c); } continue; }   // (v427) an empty slot (a new project) stops the loop that was there
            const SampleMeta m = meta(sid);
            const LoopSlot& L = ui.loops[k]; const int bars = L.bars ? L.bars : std::max(1, m.bars);
            /* (v380) the page's pitch: rate = tempo / srcBpm, so srcBpm = tempo / rate. A locked loop plays its stretched copy;
               until that copy is here it plays as before (sped up to the tempo), as the page does */
            if (L.rate > 0 && (L.sb.empty() || bank_.count(L.sb))) bindLoopId(k, L.sb.empty() ? sid : L.sb, ui.bpm / L.rate, bars, m.norm);
            else bindLoop(k, m.bpm, bars, m.norm); }
    }
    // play / stop as the page says (on: start, off: stop) – not a toggle, so the two can never disagree
    void setPlaying(bool on) { Cmd c; c.type = PlayAt; c.a = on ? 1 : 0; send(c); }
    /// start in `delaySec` seconds from now (the page starts its first step a little ahead; the sound starts with it)
    /// `preroll`: time from that start to the first step (default .06 s like the page; less when the page's first step is sooner)
    /// start so that the first step falls on engine frame `firstStep` (the engine's own clock, see blockFrame()):
    /// exact whatever the message's delay; a time already past starts at once with the shortest run-up
    void setPlayingAtFrame(long long firstStep) { Cmd c; c.type = PlayAt; c.a = 1; c.b = 2; c.d = (double)firstStep; send(c); }
    void setPlayingIn(bool on, double delaySec, double preroll = .06) { Cmd c; c.type = PlayAt; c.a = on ? 1 : 0; c.f = (float)std::max(0.0, std::min(4.0, delaySec)); c.g = (float)preroll; send(c); }
    void setBPM(float bpm) { ui.bpm = std::max(40.f, std::min(240.f, bpm)); Cmd c; c.type = BPM; c.f = ui.bpm; send(c); }
    void selectPattern(int p) { if (p < 0 || p >= kPatterns) return; ui.pat = p; Cmd c; c.type = Pattern; c.a = p; send(c); }
    void setMute(int t, bool m) { if (t < 0 || t >= kTracks) return; ui.mute[t] = m; Cmd c; c.type = Mute; c.a = t; c.b = m; send(c); }
    float param(int group, int track, int field) { const float* f = paramPtr(ui, group, track, field); return f ? *f : 0.f; }
    void setParam(int group, int track, int field, float v) {
        float* f = paramPtr(ui, group, track, field); if (!f) return; float lo, hi; paramRange(group, field, lo, hi); *f = std::max(lo, std::min(hi, v));
        Cmd c; c.type = Param; c.a = group; c.b = track; c.c = field; c.f = *f; send(c);
    }
    void noteOn(int track, int note, float vel) { Cmd c; c.type = NoteOn; c.a = track; c.b = note; c.f = vel; send(c); }
    void noteOff(int track, int note) { Cmd c; c.type = NoteOff; c.a = track; c.b = note; send(c); }
    // (v352) a knob moved live (the keyboard's slide, a MIDI controller): the engine takes it at once, without waiting for the next project
    void knob(const char* key, float v) { if (!key) return;
        if (key[0] == 'w' && key[1] == '.' && key[2] >= '0' && key[2] <= '7' && key[3] == '.') { const int k = key[2] - '0'; if (wavProto_[k]) wavProto_[k]->setUser(key + 4, v); }   // (v445) a Wave knob: the kept preset too, so a new engine has it
        Cmd c; c.type = Knob; std::snprintf(c.key, sizeof c.key, "%s", key); c.f = v; send(c); }
    /// a live note on an engine frame (see blockFrame()): played on that frame, at once if it has passed
    void noteAt(int track, int note, float vel, bool on, long long frame) { Cmd c; c.type = NoteAt; c.a = track; c.b = note; c.c = on ? 1 : 0; c.f = vel; c.d = (double)frame; send(c); }
    // from the MIDI thread (a second producer, so it gets its own queue; notes never allocate)
    void midiNoteOn(int track, int note, float vel) { Cmd c; c.type = NoteOn; c.a = track; c.b = note; c.f = vel; midi_.push(c); }
    void midiNoteOff(int track, int note) { Cmd c; c.type = NoteOff; c.a = track; c.b = note; midi_.push(c); }

    // 0 off, 1 on, 2 accent (drums) / 0 empty, 1 note, 2 loud note (melodic) — for the current pattern
    int stepValue(int t, int s) const {
        if (t < 0 || t >= kTracks || s < 0 || s >= kSteps) return 0;
        if (isMelT(t)) { for (const auto& n : ui.roll[ui.pat][melK(t)]) if ((int)std::floor(n.s + 1e-4f) == s) return n.v >= .95f ? 2 : 1; return 0; }
        return ui.cells[ui.pat][t][s].v;
    }
    // off -> on -> accent -> off
    void cycleStep(int t, int s) {
        if (t < 0 || t >= kTracks || s < 0 || s >= kSteps) return;
        pushHist();
        const int pat = ui.pat;
        if (!isMelT(t)) {
            Cell& cell = ui.cells[pat][t][s]; cell.v = (cell.v + 1) % 3; cell.vel = -1;
            if (cell.v != 2) cell.o = 0;   // a removed or new step is back on the grid (accenting keeps its nudge)
            Cmd c; c.type = SetCell; c.a = pat; c.b = t; c.c = s; c.cell = cell; send(c); return;
        }
        auto& roll = ui.roll[pat][melK(t)];
        int found = -1; for (size_t i = 0; i < roll.size(); ++i) if ((int)std::floor(roll[i].s + 1e-4f) == s) { found = (int)i; break; }
        if (found < 0) {   // new one-step note, pitched like the nearest note on the track
            int note = t == 6 ? 45 : 57; float best = 1e9f;
            for (const auto& n : roll) { const float d = std::fabs(n.s - s); if (d < best) { best = d; note = n.n; } }
            RollNote n; n.s = (float)s; n.l = 1; n.n = note; n.v = .72f; roll.push_back(n);
            ui.cells[pat][t][s].o = 0;
        } else if (roll[found].v < .95f) roll[found].v = 1.f;
        else {
            ui.cells[pat][t][s].o = 0;
            roll.erase(roll.begin() + found);
            for (auto& n : roll) { if (n.g == found) n.g = -1; else if (n.g > found) --n.g; }   // glide links are indices
        }
        Cmd c; c.type = SetRoll; c.a = pat; c.b = melK(t); c.roll = new std::vector<RollNote>(roll); send(c);
        syncCell(pat, t, s);
    }
    // the web keeps a step cell per melodic step in sync with the piano roll (it reconciles them on load)
    void syncCell(int pat, int t, int s) {
        Cell& cell = ui.cells[pat][t][s]; const Cell before = cell; cell.v = 0;
        for (const auto& n : ui.roll[pat][melK(t)]) if ((int)std::floor(n.s + 1e-4f) == s) { cell.v = std::max(cell.v, n.v >= .95f ? 2 : 1); cell.n = n.n; }
        if (cell.v != before.v || cell.n != before.n) { Cmd c; c.type = SetCell; c.a = pat; c.b = t; c.c = s; c.cell = cell; send(c); }
    }
    // ---- BLONDA motor (engine "bris6") on melodic track k 0..3: factory sound + parameters in the motor's units
    int motorPreset(int k) const { return (k >= 0 && k < kMel) ? ui.motor[k].preset : 0; }
    double motorParam(int k, int p) const { return (k >= 0 && k < kMel && p >= 0 && p < bris::kNumParams) ? ui.motor[k].vals[p] : 0; }
    void setMotorPreset(int k, int i) {
        if (k < 0 || k >= 4 || i < 0 || i >= bris::kNumPresets) return;
        MotorState& m = ui.motor[k]; m.preset = i;   // same rule as Bris::loadPreset: unnamed parameters go to default, kept ones stay
        for (int p = 0; p < bris::kNumParams; ++p) if (!bris::kParams[p].keepOnPreset) m.vals[p] = bris::kParams[p].def;
        const PresetInfo& pr = bris::kPresets[i];
        for (int j = 0; j < pr.count; ++j) { const PresetValue& v = bris::kPresetValues[pr.first + j]; if (!bris::kParams[v.param].keepOnPreset) m.vals[v.param] = v.value; }
        for (int p = 0; p < bris::kNumParams; ++p) { const ParamInfo& q = bris::kParams[p]; m.vals[p] = std::min(q.max, std::max(q.min, q.integer ? std::round(m.vals[p]) : m.vals[p])); }
        Cmd c; c.type = MotPreset; c.a = k; c.b = i; send(c);
    }
    void setMotorParam(int k, int p, double v) {
        if (k < 0 || k >= 4 || p < 0 || p >= bris::kNumParams) return;
        const ParamInfo& q = bris::kParams[p]; v = std::min(q.max, std::max(q.min, v)); if (q.integer) v = std::round(v);
        ui.motor[k].vals[p] = v; Cmd c; c.type = MotParam; c.a = k; c.b = p; c.f = (float)v; send(c);
    }
    float motorMeter(int k) const { return (k >= 0 && k < 4) ? motMeter_[k].load(std::memory_order_relaxed) : 0.f; }   // loudest voice envelope 0..1
    // drum kits: "" (blonda) or a kit name; "smp:<id>" is a sample (see assignDrum)
    std::string kit(int i) const { return isDrumT(i) ? ui.kit[i] : std::string(); }
    void setKit(int i, const std::string& name) {
        if (!isDrumT(i)) return; int idx = -1; for (int k = 0; k < kNumKits; ++k) if (name == kKitNames[k]) idx = k; if (idx < 0) return;
        ui.kit[i] = kKitNames[idx]; Cmd c; c.type = Kit; c.a = i; c.b = idx; send(c);
        ui.se[i] = SampleEdit{}; ui.chop[i] = ChopMap{}; sendRegion(i);   // a new sound starts from scratch
    }
    // BLONDA GLITCH
    // DUNK: a pad tapped whose channel is not the sound of its track (web 233b audition): played once, into track `track`
    // (its params and strip) or, with track < 0, past the tracks
    void dunkAudition(int ch, int track, float vel = .9f, float tune = 0, double delay = 0) { Cmd c; c.type = DunkAud; c.a = ch; c.b = track; c.f = vel; c.g = tune; c.d = delay; send(c); }
    void stxLive(int fx, bool on) { Cmd c; c.type = StxLive; c.a = fx; c.b = on ? 1 : 0; send(c); }   // a Starter fx held on the page (web E.live)
    void glitchHold(int fx) { Cmd c; c.type = GlitchHold; c.a = fx; send(c); }
    /// several pads at once: `src` the playing source (1 stutter … 5 halv, 0 none), `mods` bit 6 crush, bit 7 gate
    void glitchHoldSet(int src, int mods) { Cmd c; c.type = GlitchSet; c.a = src; c.b = mods; send(c); }
    /// clips: the page's queue as JSON {c:[per track: -2 untouched, -1 stop, 0..3 pattern], stx, lp, scene, last}
    void clipQueue(const std::string& js) { json::Value j; if (!json::parse(js, j)) return; auto* q = new Seq3::ClipQ(); q->c.fill(-2);
        if (j["c"].type == json::Value::Array) for (int i = 0; i < kTracks && i < (int)j["c"].arr.size(); ++i) { const int v = (int)j["c"].arr[i].numOr(-2); q->c[i] = (int8_t)(v >= -2 && v < kPatterns ? v : -2); }
        q->stx = (int8_t)j["stx"].numOr(-2); q->lp = (int8_t)j["lp"].numOr(-2); q->scene = (int8_t)j["scene"].numOr(-1); q->last = (int)j["last"].numOr(0); q->has = j["has"].numOr(0) != 0;
        Cmd c; c.type = ClipQueue; c.clip = q; send(c); }
    /// the page's glitch pads: slices in steps, p the source's value, the gate's slice in steps, crush bits
    void glitchPads(int src, int mods, float slSteps, float p, float gateSteps, int bits) { Cmd c; c.type = GlitchPads; c.a = src; c.b = mods; c.c = bits; c.f = slSteps; c.g = p; c.d = gateSteps; send(c); }
    int glitchActiveMask() const { return glitchMask_.load(std::memory_order_relaxed); }   // bit fx = sounding now
    float glitchAmt() const { return ui.glitchAmt; }
    void setGlitchAmt(float a) { ui.glitchAmt = std::max(0.f, std::min(1.f, a)); Cmd c; c.type = GlitchAmt; c.f = ui.glitchAmt; send(c); }
    int glitchMask() const { return ui.glitchMask; }
    void setGlitchMask(int m) { ui.glitchMask = m & 0x7F; Cmd c; c.type = GlitchMask; c.a = ui.glitchMask; send(c); }
    int glitchActive() const { return glitchShown_.load(std::memory_order_relaxed); }   // which effect sounds now (0 none)
    // (v539) CAPTURE (web 256zzk, after Exo Audio Strukt): the master output is always kept for the last ~87 s (16-bit, written by the
    // audio thread next to the scope); captureWav(secs) gives the last secs as a WAV file (UI thread; the newest block may be torn)
    static constexpr unsigned kCap = 1u << 22;
    std::vector<uint8_t> captureWav(double secs) const {
        const unsigned w = capW_.load(std::memory_order_acquire), have = std::min<unsigned>(w, kCap), want = (unsigned)std::max(0.0, std::min((double)have, secs * sampleRate));
        std::vector<uint8_t> o; if (!want) return o; const uint32_t data = want * 4, sr = (uint32_t)sampleRate; o.resize(44 + data);
        auto u32 = [&](size_t at, uint32_t v) { for (int k = 0; k < 4; ++k) o[at + k] = (uint8_t)(v >> (8 * k)); }; auto u16 = [&](size_t at, uint16_t v) { o[at] = (uint8_t)v; o[at + 1] = (uint8_t)(v >> 8); };
        std::memcpy(&o[0], "RIFF", 4); u32(4, 36 + data); std::memcpy(&o[8], "WAVEfmt ", 8); u32(16, 16); u16(20, 1); u16(22, 2); u32(24, sr); u32(28, sr * 4); u16(32, 4); u16(34, 16); std::memcpy(&o[36], "data", 4); u32(40, data);
        for (unsigned k = 0; k < want; ++k) { const unsigned i = (w - want + k) & (kCap - 1); u16(44 + k * 4, (uint16_t)cap_[i * 2]); u16(46 + k * 4, (uint16_t)cap_[i * 2 + 1]); }
        return o;
    }
    // the last n (≤ kScope) master samples, oldest first (UI thread; a torn read only shows as one odd frame)
    static constexpr int kScope = 8192;
    int scope(float* l, float* r, int n) const {
        n = std::max(0, std::min(n, kScope)); const unsigned w = scopeW_.load(std::memory_order_acquire);
        for (int k = 0; k < n; ++k) { const unsigned i = (w - (unsigned)n + (unsigned)k) & (kScope - 1); l[k] = scopeL_[i]; r[k] = scopeR_[i]; }
        return n;
    }
    int world() const { return ui.world; }
    void setWorld(int w) { ui.world = w; }   // colour only: nothing for the audio thread
    // ---- piano roll: the whole note list of a melodic track (current pattern); g = index of the glide target or -1
    const std::vector<RollNote>& rollNotes(int t) const { static const std::vector<RollNote> none; return isMelT(t) ? ui.roll[ui.pat][melK(t)] : none; }
    void setRollNotes(int t, const std::vector<RollNote>& notes) {
        if (!isMelT(t)) return;
        auto& R = ui.roll[ui.pat][melK(t)]; R = notes;
        for (auto& n : R) { n.s = std::max(0.f, std::min(15.9375f, n.s)); n.l = std::max(.0625f, std::min(16.f - n.s, n.l)); n.n = std::max(0, std::min(127, n.n)); n.v = std::max(.05f, std::min(1.f, n.v));
                            if (n.g < -1 || n.g >= (int)R.size()) n.g = -1; }
        commitTrack(t);
        for (int s = 0; s < 16; ++s) sendCell(t, s);
    }
    float glideTime() const { return ui.glideT; }
    void setGlideTime(float v) { ui.glideT = std::max(.01f, std::min(1.f, v)); Cmd c; c.type = GlideT; c.f = ui.glideT; send(c); }
    bool chordOn(int t) const { return t == 7 ? ui.chordKeys != 0 : t == 9 ? ui.chordPad != 0 : false; }
    void setChord(int t, bool on) { if (t == 7) ui.chordKeys = on; else if (t == 9) ui.chordPad = on; else return; Cmd c; c.type = Chord; c.a = t; c.b = on; send(c); }
    // ---- step inspector (web: sins) — velocity, ratchet, probability, accent for one step -------------------
    float stepVel(int t, int s) const {
        if (t < 0 || t >= kTracks || s < 0 || s >= kSteps) return 0;
        if (isMelT(t)) { float v = -1; for (const auto& n : ui.roll[ui.pat][melK(t)]) if ((int)std::floor(n.s + 1e-4f) == s) v = std::max(v, n.v); return v < 0 ? .72f : v; }
        const Cell& c = ui.cells[ui.pat][t][s]; return c.vel >= 0 ? c.vel : (c.v == 2 ? 1.f : .72f);
    }
    int stepRatchet(int t, int s) const { return (t >= 0 && t < kTracks && s >= 0 && s < kSteps) ? std::max(1, ui.cells[ui.pat][t][s].r) : 1; }
    float stepProb(int t, int s) const { return (t >= 0 && t < kTracks && s >= 0 && s < kSteps) ? ui.cells[ui.pat][t][s].p : 1.f; }
    void setStepVel(int t, int s, float v) {
        if (t < 0 || t >= kTracks || s < 0 || s >= kSteps) return; v = std::max(.05f, std::min(1.f, v));
        if (isMelT(t)) { for (auto& n : ui.roll[ui.pat][melK(t)]) if ((int)std::floor(n.s + 1e-4f) == s) n.v = v; commitTrack(t); sendCell(t, s); return; }
        Cell& c = ui.cells[ui.pat][t][s]; if (!c.v) return; c.vel = v; c.v = v >= .95f ? 2 : 1; sendCell(t, s);
    }
    void setStepRatchet(int t, int s, int r) { if (t < 0 || t >= kTracks || s < 0 || s >= kSteps) return; ui.cells[ui.pat][t][s].r = std::max(1, std::min(4, r)); sendCell(t, s); }
    // nudge past half a step: the step moves into the free neighbour and keeps the rest as nudge; returns where it is now
    int nudgeStep(int t, int s, float o) {
        if (t < 0 || t >= kTracks || s < 0 || s >= kSteps) return s;
        const int d = o > .5f ? 1 : (o < -.5f ? -1 : 0);
        if (!d) { setStepNudge(t, s, o); return s; }
        const int s2 = (s + d + kSteps) % kSteps, pat = ui.pat;
        if (stepValue(t, s2) != 0) { setStepNudge(t, s, d * .5f); return s; }   // the neighbour is taken: stop at the edge
        Cell c = ui.cells[pat][t][s]; c.o = std::max(-.5f, std::min(.5f, o - d));
        ui.cells[pat][t][s] = Cell{}; ui.cells[pat][t][s2] = c;
        if (isMelT(t)) {
            for (auto& n : ui.roll[pat][melK(t)]) if ((int)std::floor(n.s + 1e-4f) == s) { n.s += d; if (n.s >= kSteps) n.s -= kSteps; if (n.s < 0) n.s += kSteps; }
            commitTrack(t);
        }
        sendCell(t, s); sendCell(t, s2);
        return s2;
    }
    // nudge: move one step early or late (share of a step, -0.5 … +0.5); 0 = on the grid
    float stepNudge(int t, int s) const { return (t >= 0 && t < kTracks && s >= 0 && s < kSteps) ? ui.cells[ui.pat][t][s].o : 0.f; }
    void setStepNudge(int t, int s, float o) { if (t < 0 || t >= kTracks || s < 0 || s >= kSteps) return; ui.cells[ui.pat][t][s].o = std::round(std::max(-.5f, std::min(.5f, o)) * 100.f) / 100.f; sendCell(t, s); }
    void setStepProb(int t, int s, float p) { if (t < 0 || t >= kTracks || s < 0 || s >= kSteps) return; ui.cells[ui.pat][t][s].p = std::max(0.f, std::min(1.f, p)); sendCell(t, s); }
    void toggleAccent(int t, int s) {
        if (t < 0 || t >= kTracks || s < 0 || s >= kSteps) return;
        if (isMelT(t)) { const bool acc = stepValue(t, s) != 2; for (auto& n : ui.roll[ui.pat][melK(t)]) if ((int)std::floor(n.s + 1e-4f) == s) n.v = acc ? 1.f : .72f; commitTrack(t); sendCell(t, s); return; }
        Cell& c = ui.cells[ui.pat][t][s]; const bool acc = c.v != 2; c.v = acc ? 2 : 1; c.vel = acc ? 1.f : .72f; sendCell(t, s);
    }
    void clearStep(int t, int s) {
        if (t < 0 || t >= kTracks || s < 0 || s >= kSteps) return;
        if (isMelT(t)) { auto& R = ui.roll[ui.pat][melK(t)]; std::vector<RollNote> keep; for (const auto& n : R) if ((int)std::floor(n.s + 1e-4f) != s) keep.push_back(n); R.swap(keep); for (auto& n : R) n.g = -1; }
        ui.cells[ui.pat][t][s] = Cell{}; if (isMelT(t)) commitTrack(t); sendCell(t, s);
    }
    // ---- track editing (the grid / orbit actions in the web version) ----------------------------------------
    int trackLen(int t) const { const int v = ui.len[t]; return v >= 1 && v <= 16 ? v : 16; }
    int hits(int t) const { int k = 0; for (int s = 0; s < trackLen(t); ++s) k += stepValue(t, s) > 0; return k; }
    int rotation(int t) const { return t >= 0 && t < kTracks ? rot_[t] : 0; }
    // several channels can be soloed (web S.solos); setSolo toggles one, setSolo(-1) clears them all
    void setSolo(int t) { if (t >= 0 && t < kTracks) { if (ui.solo >= 0) ui.solos[ui.solo] = 1; ui.solo = -1; ui.solos[t] = !ui.solos[t]; } else { ui.solos.fill(0); ui.soloX.clear(); ui.solo = -1; }
        Cmd c; c.type = Solo; c.a = t; c.b = t >= 0 ? ui.solos[t] : 0; send(c); }
    bool isSolo(int t) const { return t >= 0 && t < kTracks && (ui.solos[t] || ui.solo == t); }
    int solo() const { for (int t = 0; t < kTracks; ++t) if (isSolo(t)) return t; return -1; }   // the first soloed channel (-1 none)
    // buses: 0 trummor, 1 synth, 2 loopar, 3 orbit — mute / solo (flag 0 / 1), pump source / rate / shape / release / amount
    void setBusFlag(int b, int flag, bool on) { if (b < 0 || b >= kBuses) return; (flag ? ui.bus[b].solo : ui.bus[b].mute) = on; Cmd c; c.type = BusFlag; c.a = b; c.b = flag; c.c = on; send(c); }
    const BusParams& bus(int b) const { return ui.bus[std::max(0, std::min(kBuses - 1, b))]; }
    float pumpCurveUI(int b, float u) const { return pumpCurve(ui, b, u); }
    float pumpReleaseUI(int b) const { return pumpRelease(ui, b); }
    float masterGR() const { return gr_.load(std::memory_order_relaxed); }
    float busPeak(int b) const { return b >= 0 && b < kBuses ? busPk_[b].load(std::memory_order_relaxed) : 0.f; }
    // the page's meters in the app (UI thread): track / bus peaks since the last call (then reset) and rms now
    void meters(float* tPk, float* tRms, float* bPk, float* bRms) {
        for (int i = 0; i < kTracks; ++i) { tPk[i] = mTp_[i].exchange(0.f, std::memory_order_relaxed); tRms[i] = std::sqrt(std::max(0.f, mTm_[i].load(std::memory_order_relaxed))); }
        for (int b = 0; b < kBuses; ++b) { bPk[b] = mBp_[b].exchange(0.f, std::memory_order_relaxed); bRms[b] = std::sqrt(std::max(0.f, mBm_[b].load(std::memory_order_relaxed))); }
    }
    // [Starter chain peak, rms, Stämmor bus peak, rms, glue GR dB, limiter GR dB, multiband GR dB × 3, synth duck gain, loops pump gain] (peaks since the last call)
    void extraMeters(float* x) { x[0] = mX_[0].exchange(0.f, std::memory_order_relaxed); x[2] = mX_[2].exchange(0.f, std::memory_order_relaxed);
        for (int k : {1, 3, 4, 5, 6, 7, 8, 9, 10, 11}) x[k] = mX_[k].load(std::memory_order_relaxed);
        for (int k = 12; k < kExtraMeters; ++k) x[k] = mX_[k].load(std::memory_order_relaxed); for (int k = 80; k + 1 < kExtraMeters; k += 2) x[k] = mX_[k].exchange(0.f, std::memory_order_relaxed); clipRead_.fetch_add(1, std::memory_order_relaxed); }
    void setBusPump(int b, int src, int rate, float shape, float rel, float amt) { if (b < 1 || b > 3) return; PumpParams& P = ui.bus[b].pump; P.src = src; P.rate = std::max(1, rate); P.shape = shape; P.rel = rel; P.amt = amt;
        Cmd c; c.type = BusPump; c.a = b; c.b = src; c.c = P.rate; c.f = shape; c.g = rel; c.reg.st = amt; send(c); }
    void setLen(int t, int L) {
        if (t < 0 || t >= kTracks) return; pushHist(); ui.len[t] = std::max(1, std::min(16, L));
        Cmd c; c.type = Len; c.a = t; c.b = ui.len[t]; send(c);
    }
    // Euclidean rhythm: k hits spread over the track length, rotated (orbApply / euclid in the web version)
    void euclid(int t, int k) {
        if (t < 0 || t >= kTracks) return; pushHist();
        const int L = trackLen(t); k = std::max(0, std::min(L, k));
        bool want[16]{};
        for (int i = 0; i < L; ++i) want[(((i + rot_[t]) % L) + L) % L] = k > 0 && (i * k) % L < k;
        setSteps(t, want, L);
    }
    void rotate(int t, int d) {
        if (t < 0 || t >= kTracks) return; pushHist();
        const int L = trackLen(t); rot_[t] = ((rot_[t] + d) % L + L) % L;
        if (!isMelT(t)) {
            Cell row[16]; for (int s = 0; s < 16; ++s) row[s] = ui.cells[ui.pat][t][s];
            for (int s = 0; s < L; ++s) ui.cells[ui.pat][t][s] = row[((s - d) % L + L) % L];
            commitTrack(t);
        } else moveNotes(t, d, L);
    }
    void shift(int t) { if (t < 0 || t >= kTracks) return; pushHist();
        if (!isMelT(t)) { Cell last = ui.cells[ui.pat][t][15]; for (int s = 15; s > 0; --s) ui.cells[ui.pat][t][s] = ui.cells[ui.pat][t][s - 1]; ui.cells[ui.pat][t][0] = last; commitTrack(t); }
        else moveNotes(t, 1, 16);
    }
    void clearTrack(int t) { if (t < 0 || t >= kTracks) return; pushHist();
        for (auto& c : ui.cells[ui.pat][t]) c = Cell{};
        if (isMelT(t)) ui.roll[ui.pat][melK(t)].clear();
        commitTrack(t);
    }
    // random variation: drop / add / accent steps; melodic notes may move two scale steps
    void variation(int t, uint32_t seed) {
        if (t < 0 || t >= kTracks) return; pushHist();
        uint32_t x = seed | 1; auto rnd = [&] { x ^= x << 13; x ^= x >> 17; x ^= x << 5; return (x & 0xFFFFFF) / 16777216.f; };
        if (!isMelT(t)) {
            for (auto& c : ui.cells[ui.pat][t]) { const float p = rnd();
                if (c.v && p < .18f) c = Cell{}; else if (!c.v && p < .12f) { c.v = 1; c.vel = -1; } else if (c.v && p < .3f) { c.v = c.v == 2 ? 1 : 2; c.vel = -1; } }
        } else {
            static const int sc[7] = {0, 2, 3, 5, 7, 8, 10};   // A natural minor
            auto& R = ui.roll[ui.pat][melK(t)];
            for (int s = 0; s < 16; ++s) {
                int idx = -1; for (size_t i = 0; i < R.size(); ++i) if ((int)std::floor(R[i].s + 1e-4f) == s) { idx = (int)i; break; }
                const float p = rnd();
                if (idx >= 0 && p < .18f) { R.erase(R.begin() + idx); for (auto& n : R) { if (n.g == idx) n.g = -1; else if (n.g > idx) --n.g; } continue; }
                if (idx < 0 && p < .12f) { int note = t == 6 ? 45 : 57; float best = 1e9f; for (const auto& n : R) { const float d = std::fabs(n.s - s); if (d < best) { best = d; note = n.n; } }
                    RollNote n; n.s = (float)s; n.l = 1; n.n = note; n.v = .72f; R.push_back(n); continue; }
                if (idx >= 0 && p < .3f) R[idx].v = R[idx].v >= .95f ? .72f : 1.f;
                if (idx >= 0 && rnd() < .25f) {   // move ±2 scale degrees, staying in key
                    int deg = 0, oct = 0, best = 99; for (int o = 2; o < 8; ++o) for (int k = 0; k < 7; ++k) { const int m = 9 + 12 * o + sc[k]; if (std::abs(m - R[idx].n) < best) { best = std::abs(m - R[idx].n); deg = k; oct = o; } }
                    int d = deg + (rnd() < .5f ? -2 : 2); if (d < 0) { d += 7; --oct; } if (d > 6) { d -= 7; ++oct; }
                    R[idx].n = std::max(28, std::min(96, 9 + 12 * oct + sc[d]));
                }
            }
        }
        commitTrack(t);
    }
    void setInstrument(int k, const std::string& name) {
        if (k < 0 || k >= 4) return; const int idx = engineIndex(name); ui.inst[k] = kEngineNames[idx];
        Cmd c; c.type = Inst; c.a = k; c.b = idx; send(c);
    }
    // synth module: engine parameters of melodic track k (0..3); e = engine index (kEngineNames)
    float engParam(int k, int e, int f) { const float* x = engFloat(ui, k, e, f); return x ? *x : 0.f; }
    void setEngParam(int k, int e, int f, float v) {
        float* x = engFloat(ui, k, e, f); if (!x) return;
        float lo, hi; engRange(e, f, lo, hi); if (e == 3 && f == 0) v = std::round(v); *x = std::max(lo, std::min(hi, v));
        Cmd c; c.type = EngParam; c.a = k; c.b = e; c.c = f; c.f = *x; send(c);
    }
    int engOption(int k, int e, int f) { int v = 0; engOpt(ui, k, e, f, &v, nullptr); return v; }
    void setEngOption(int k, int e, int f, int v) { if (!engOpt(ui, k, e, f, nullptr, &v)) return; Cmd c; c.type = EngOpt; c.a = k; c.b = e; c.c = f; c.f = (float)v; send(c); }
    // the musical dice (1–6); returns a short description of what happened
    std::string dice(int n, uint32_t seed) {
        pushHist();
        const Project before = ui;
        Dice d(seed); d.apply(ui, std::max(1, std::min(6, n)), diceStyle_, diceProg_);
        for (int t = 0; t < kTracks; ++t) commitTrack(t);
        if (ui.master.swing != before.master.swing) { const float sw = ui.master.swing; ui.master.swing = before.master.swing; setParam(PG_MASTER, 0, 5, sw); }
        for (int k = 0; k < kMel; ++k) if (ui.inst[k] != before.inst[k]) setInstrument(k, ui.inst[k]);
        for (int t = 0; t < kTracks; ++t) if (ui.len[t] != before.len[t]) { Cmd c; c.type = Len; c.a = t; c.b = trackLen(t); send(c); }
        return d.message;
    }
    bool patternHasSteps(int p) const {
        if (p < 0 || p >= kPatterns) return false;
        for (int t = 0; t < kTracks; ++t) for (int s = 0; s < kSteps; ++s) if (ui.cells[p][t][s].v) return true;
        for (int k = 0; k < kMel; ++k) if (!ui.roll[p][k].empty()) return true;
        return false;
    }
    // dock "copy": this pattern into the next one
    void copyPatternToNext() {
        pushHist(); const int a = ui.pat, b = (a + 1) % kPatterns;
        for (int t = 0; t < kTracks; ++t) { for (int s = 0; s < 16; ++s) ui.cells[b][t][s] = ui.cells[a][t][s]; }
        for (int k = 0; k < kMel; ++k) ui.roll[b][k] = ui.roll[a][k];
        for (int t = 0; t < kTracks; ++t) commitTrack(t, b);
    }
    // ---- undo / redo (pattern data, lengths, mutes) --------------------------------------------------------
    void pushHist() { hist_.push_back(snap()); if (hist_.size() > 50) hist_.erase(hist_.begin()); redo_.clear(); }
    bool undo() { if (hist_.empty()) return false; redo_.push_back(snap()); restore(hist_.back()); hist_.pop_back(); return true; }
    bool redo() { if (redo_.empty()) return false; hist_.push_back(snap()); restore(redo_.back()); redo_.pop_back(); return true; }
    bool canUndo() const { return !hist_.empty(); }
    bool canRedo() const { return !redo_.empty(); }

    // the project in the web format (for saving); `base` keeps fields the app does not model
    std::string toJSON() const { return ui.toJSON(base_); }
    // ---- BLONDA WAVE (v440, UI thread): track k plays a Serum 2 preset. The host keeps the loaded synth (`proto`, never
    // played) and gives the engine a prepared copy; the wavetables are shared, so a copy is cheap. nullptr clears the track.
    /// (export) a copy of the Wave preset loaded on melodic track k, prepared at `sr`; nullptr when none.
    std::unique_ptr<wave::Synth> waveClone(int k, float sr) const {
        if (k < 0 || k >= kMel || !wavProto_[k]) return nullptr;
        auto s = std::make_unique<wave::Synth>(*wavProto_[k]); s->prepare(sr); return s;
    }
    void setWave(int k, std::unique_ptr<wave::Synth> proto) {
        if (k < 0 || k >= kMel) return; wavProto_[k] = std::move(proto);
        Cmd c; c.type = WaveSet; c.a = k; c.wav = wavProto_[k] ? waveCopy(k) : nullptr; send(c);
    }
    bool hasWave(int k) const { return k >= 0 && k < kMel && wavProto_[k] != nullptr; }
    std::string waveName(int k) const { return hasWave(k) ? wavProto_[k]->name : std::string(); }
    // ---- samples (UI thread). The bank owns the audio; the engine only borrows pointers.
    /// Adds (or replaces) a sample; L/R at `sampleRate`. Allocates here, never on the audio thread.
    void addSample(const std::string& id, const float* L, const float* R, int frames) {
        auto* d = new SampleData(); d->frames = std::max(0, frames); d->L.assign(L, L + d->frames); d->R.assign(R, R + d->frames);
        auto it = bank_.find(id); if (it != bank_.end()) dropPtr(it->second);
        bank_[id] = d; if (id.compare(0, 4, "ins:") == 0) ++insGen_; if (id.compare(0, 5, "lpst:") == 0) ++lpGen_;
    }
    bool hasSample(const std::string& id) const { return bank_.count(id) != 0; }
    void removeSample(const std::string& id) {
        auto it = bank_.find(id); if (it == bank_.end()) return;
        dropPtr(it->second); bank_.erase(it); if (id.compare(0, 4, "ins:") == 0) ++insGen_;
        for (auto& L : ui.loops) if (L.sid == id) L.sid.clear();
        for (auto& k : ui.kit) if (k == "smp:" + id) k.clear();
    }
    // loops: the slot remembers the sample id; bindLoop hands the engine the pointer plus the tempo data
    const LoopSlot& loop(int k) const { static LoopSlot none; return (k >= 0 && k < 4) ? ui.loops[k] : none; }
    void assignLoop(int k, const std::string& sid) { if (k < 0 || k >= 4) return; ui.loops[k].sid = sid; ui.loops[k].on = true; ui.loops[k].bars = 0; Cmd c; c.type = LoopOn; c.a = k; c.b = 1; send(c); }
    void bindLoop(int k, float srcBpm, int bars, float norm) {
        if (k < 0 || k >= 4) return; auto it = bank_.find(ui.loops[k].sid);
        Cmd c; c.type = Loop; c.a = k; c.b = bars; c.f = srcBpm; c.g = norm; c.smp = it == bank_.end() ? nullptr : it->second; loopBound_[k] = c.smp != nullptr; send(c);
    }
    void bindLoopId(int k, const std::string& id, float srcBpm, int bars, float norm) {
        if (k < 0 || k >= 4) return; auto it = bank_.find(id);
        Cmd c; c.type = Loop; c.a = k; c.b = bars; c.f = srcBpm; c.g = norm; c.smp = it == bank_.end() ? nullptr : it->second; loopBound_[k] = c.smp != nullptr; send(c);
    }
    void setLoopOn(int k, bool on) { if (k < 0 || k >= 4) return; ui.loops[k].on = on; Cmd c; c.type = LoopOn; c.a = k; c.b = on ? 1 : 0; send(c); }
    void setLoopVol(int k, float v) { if (k < 0 || k >= 4) return; ui.loops[k].vol = std::max(0.f, std::min(1.f, v)); Cmd c; c.type = LoopVol; c.a = k; c.f = ui.loops[k].vol; send(c); }
    void setLoopBars(int k, int bars) { if (k >= 0 && k < 4) ui.loops[k].bars = std::max(0, bars); }
    // one-shots on drum tracks (web: S.dk[id] = "smp:<id>")
    std::string drumSample(int i) const { return (isDrumT(i) && ui.kit[i].rfind("smp:", 0) == 0) ? ui.kit[i].substr(4) : std::string(); }
    void assignDrum(int i, const std::string& sid) {
        if (!isDrumT(i)) return; ui.kit[i] = sid.empty() ? std::string() : "smp:" + sid;
        if (ui.se[i].sid != sid) ui.se[i] = SampleEdit{};   // the edit and the chop belong to the sample they were made on
        if (ui.chop[i].sid != sid) ui.chop[i] = ChopMap{};
        sendRegion(i);
    }
    // ---- sample editor (web: S.se[id]) and chop (web: S.chop[id]) on drum track i
    SampleEdit sampleEdit(int i) const { SampleEdit e; if (!isDrumT(i)) return e; const std::string sid = drumSample(i); e = ui.se[i].sid == sid ? ui.se[i] : SampleEdit{}; e.sid = sid; return e; }
    void setSampleEdit(int i, const SampleEdit& e) {
        if (!isDrumT(i)) return; SampleEdit x = e; x.sid = drumSample(i); x.st = std::max(0.f, std::min(1.f, x.st)); x.en = std::max(x.st, std::min(1.f, x.en));
        x.fi = std::max(0.f, x.fi); x.fo = std::max(0.f, x.fo); x.g = std::max(-12.f, std::min(12.f, x.g)); ui.se[i] = x; sendRegion(i);
    }
    void resetSampleEdit(int i) { if (!isDrumT(i)) return; ui.se[i] = SampleEdit{}; sendRegion(i); }
    std::vector<float> chopCuts(int i) const { return (isDrumT(i) && !ui.chop[i].cuts.empty() && ui.chop[i].sid == drumSample(i)) ? ui.chop[i].cuts : std::vector<float>(); }
    void setChop(int i, std::vector<float> cuts) {
        if (!isDrumT(i)) return; std::sort(cuts.begin(), cuts.end()); if (cuts.size() > 16) cuts.resize(16);
        for (auto& f : cuts) f = std::max(0.f, std::min(.999f, f));
        ui.chop[i].sid = cuts.empty() ? std::string() : drumSample(i); ui.chop[i].cuts = cuts; sendRegion(i);
    }
    /// cuts for a sample: mode 0 = one per hit (onsets), otherwise mode equal parts
    std::vector<float> chopAuto(const std::string& id, int mode) const {
        std::vector<float> c; auto it = bank_.find(id); if (it == bank_.end() || it->second->frames < 2) return c; const SampleData& s = *it->second; const double D = s.frames / (double)sampleRate;
        if (mode <= 0) { c.push_back(0); for (double t : onsets(id)) { if (t <= .01) continue; if (c.size() >= 16) break; c.push_back((float)(zeroCross(id, std::max(0.0, t - .002)) / D)); } }
        else for (int k = 0; k < std::min(16, mode); ++k) c.push_back(k ? (float)(zeroCross(id, (double)k / mode * D) / D) : 0.f);
        return c;
    }
    // step slice (-1 = auto: the step's own number)
    int stepSlice(int t, int s) const { return (t >= 0 && !isMelT(t) && s >= 0 && s < kSteps) ? ui.cells[ui.pat][t][s].c : -1; }
    void setStepSlice(int t, int s, int c) { if (t < 0 || isMelT(t) || s < 0 || s >= kSteps) return; ui.cells[ui.pat][t][s].c = c < 0 ? -1 : std::min(15, c); sendCell(t, s); }
    /// lay the slices out in order on the track (a loop: where they sit in the bars; a hit: spread over the 16 steps)
    void chopToPattern(int i, int bars) {
        const auto cuts = chopCuts(i); if (cuts.empty()) return; pushHist();
        for (auto& c : ui.cells[ui.pat][i]) c = Cell{};
        const int n = (int)cuts.size();
        for (int k = 0; k < n; ++k) { const int s = bars > 0 ? (int)std::lround(cuts[k] * bars * 16) : (int)std::lround(k * 16.0 / n); if (s >= 0 && s < 16) { Cell& c = ui.cells[ui.pat][i][s]; c.v = 1; c.c = k; } }
        ui.len[i] = 0; Cmd c; c.type = Len; c.a = i; c.b = 16; send(c);
        commitTrack(i);
    }
    // ---- sample data for drawing and editing (UI thread; the bank never changes a sample in place)
    double sampleSeconds(const std::string& id) const { auto it = bank_.find(id); return it == bank_.end() ? 0 : it->second->frames / (double)sampleRate; }
    /// min/max per column between t0 and t1 seconds (mono mix)
    int samplePeaks(const std::string& id, double t0, double t1, int cols, float* mn, float* mx) const {
        auto it = bank_.find(id); if (it == bank_.end() || cols <= 0) return 0; const SampleData& s = *it->second;
        const double f0 = t0 * sampleRate, spp = std::max(1e-6, (t1 - t0) * sampleRate / cols);
        for (int x = 0; x < cols; ++x) {
            long long a = (long long)std::floor(f0 + x * spp), b = std::max(a + 1, (long long)std::floor(f0 + (x + 1) * spp));
            float lo = 0, hi = 0; const long long st = std::max<long long>(1, (b - a) / 400);
            for (long long k = std::max(0LL, a); k < std::min<long long>(s.frames, b); k += st) { const float v = (s.L[k] + s.R[k]) * .5f; lo = std::min(lo, v); hi = std::max(hi, v); }
            mn[x] = lo; mx[x] = hi;
        }
        return cols;
    }
    /// hits (web: seOnsets): a 2 ms energy envelope, a hit = a clear jump above what came just before
    std::vector<double> onsets(const std::string& id) const {
        std::vector<double> out; auto it = bank_.find(id); if (it == bank_.end()) return out; const SampleData& s = *it->second;
        const int hop = std::max(1, (int)std::lround(sampleRate * .002)), N = s.frames / hop; std::vector<float> env(std::max(0, N)); float mx = 0;
        for (int k = 0; k < N; ++k) { double e = 0; for (int j = k * hop, J = std::min(s.frames, j + hop * 2); j < J; ++j) { const float v = (s.L[j] + s.R[j]) * .5f; e += v * v; } env[k] = (float)std::sqrt(e / (hop * 2)); mx = std::max(mx, env[k]); }
        int last = -1000000000;
        for (int k = 3; k < N; ++k) { float pre = 0; for (int q = std::max(0, k - 10); q < k; ++q) pre = std::max(pre, env[q]); if (env[k] > mx * .06f && env[k] > pre * 1.9f + mx * .01f && k - last > 15) { out.push_back(k * hop / (double)sampleRate); last = k; } }
        return out;
    }
    /// the nearest zero crossing within 3 ms (so cuts do not click)
    double zeroCross(const std::string& id, double t) const {
        auto it = bank_.find(id); if (it == bank_.end()) return t; const SampleData& s = *it->second; const float* d = s.L.data();
        const long long i0 = (long long)std::llround(t * sampleRate), w = (long long)std::lround(sampleRate * .003); long long best = i0, bd = LLONG_MAX;
        for (long long k = std::max(1LL, i0 - w); k < std::min<long long>(s.frames - 1, i0 + w); ++k) if ((d[k - 1] <= 0 && d[k] > 0) || (d[k - 1] >= 0 && d[k] < 0)) { const long long dd = std::llabs(k - i0); if (dd < bd) { bd = dd; best = k; } }
        return best / (double)sampleRate;
    }
    void bindDrum(int i, float norm) {
        if (!isDrumT(i)) return; const std::string sid = drumSample(i); auto it = sid.empty() ? bank_.end() : bank_.find(sid);
        Cmd c; c.type = DrumSmp; c.a = i; c.f = norm; c.smp = it == bank_.end() ? nullptr : it->second; send(c); sendRegion(i);
    }
    void previewSample(const std::string& id, float rate, float gain, double off = 0, double dur = -1) {
        auto it = bank_.find(id); Cmd c; c.type = Preview; c.smp = it == bank_.end() ? nullptr : it->second; c.f = rate; c.g = gain; c.d = off; c.c = dur > 0 ? (int)std::llround(dur * 1000) : -1; send(c);
    }
    // plugins: echo / space / tape / crush (fields as Seq3::setFx)
    float fx(int f) const {
        const FxParams& X = ui.fx;
        switch (f) { case 0: return X.echoOn; case 1: return X.echoFb; case 2: return X.echoTime; case 3: return X.spaceOn; case 4: return X.spaceSize;
                     case 5: return X.tapeOn; case 6: return X.tapeColor; case 7: return X.crushOn; case 8: return X.crushBits; case 9: return X.crushMix; }
        return 0;
    }
    void setFx(int f, float v) {
        FxParams& X = ui.fx;
        switch (f) {
            case 0: X.echoOn = v != 0; break; case 1: X.echoFb = std::max(0.f, std::min(.85f, v)); break; case 2: X.echoTime = v; break;
            case 3: X.spaceOn = v != 0; break; case 4: X.spaceSize = std::max(.6f, std::min(6.f, v)); break;
            case 5: X.tapeOn = v != 0; break; case 6: X.tapeColor = std::max(0.f, std::min(1.f, v)); break;
            case 7: X.crushOn = v != 0; break; case 8: X.crushBits = std::max(2.f, std::min(12.f, std::round(v))); break; case 9: X.crushMix = std::max(0.f, std::min(1.f, v)); break;
            default: return;
        }
        Cmd c; c.type = Fx; c.a = f; c.f = fx(f); send(c);
    }
    /// After the space size settles: build the new reverb here (allocates) and hand it to the audio thread.
    void rebuildReverb() { auto* r = new Convolver(); buildReverb(*r, ui.fx.spaceSize, sampleRate); Cmd c; c.type = Reverb; c.rev = r; send(c); }
    // live: XY performance (f −1..1 lowpass/highpass, fx 0..1 echo + space) and beat repeat (mode 1 engage, 2 change, 0 release)
    void perform(bool on, float f, float fx) { Cmd c; c.type = Perform; c.a = on ? 1 : 0; c.f = f; c.g = fx; send(c); }
    void beatRepeat(int mode, int div) { Cmd c; c.type = Repeat; c.a = mode; c.b = div; send(c); }
    // song mode: the chain of patterns (A–D or empty) played bar by bar
    bool song() const { return ui.song; }
    void setSong(bool on) { ui.song = on; Cmd c; c.type = Song; c.a = on ? 1 : 0; send(c); }
    int chain(int k) const { return (k >= 0 && k < 8) ? ui.chain[k] : -1; }
    void setChain(int k, int v) { if (k < 0 || k >= 8) return; ui.chain[k] = (v >= 0 && v < kPatterns) ? v : -1; Cmd c; c.type = Chain; c.a = k; c.b = ui.chain[k]; send(c); }
    int chainIndex() const { return chainIdx_.load(std::memory_order_relaxed); }
    /// UI thread, once per frame: in song mode the pattern on screen follows the one playing. Returns true when it changed.
    bool followSong() {
        if (!ui.song || !isPlaying()) return false;
        const int p = audioPat_.load(std::memory_order_relaxed);
        if (p == ui.pat || p < 0 || p >= kPatterns) return false;
        ui.pat = p; return true;
    }
    // MIDI out (read by one MIDI thread): what was scheduled, and the engine frame at the start of the last block
    bool popMidiOut(MidiOutEv& e) { return midiOut_.pop(e); }
    long long blockFrame() const { return blockFrame_.load(std::memory_order_relaxed); }
    int currentStep() const { return step_.load(std::memory_order_relaxed); }
    int arrangementBar() const { return arrBar_.load(std::memory_order_relaxed); }   // (Studio) -1 when the arrangement is not playing
    bool isPlaying() const { return playing_.load(std::memory_order_relaxed); }
    void collect() { Cmd c; while (retire_.pop(c)) { delete c.wav; delete c.roll; delete c.engine; delete c.rev; delete c.smp; delete c.proj; delete c.stx; if (c.racks) { for (auto* x : *c.racks) delete x; delete c.racks; } delete c.clip; } }   // free what audio handed back
    // call after the audio callback can no longer run
    void shutdown() {
        collect(); Cmd c; while (toAudio_.pop(c)) { delete c.wav; delete c.roll; delete c.engine; delete c.rev; delete c.proj; delete c.stx; if (c.type == Drop) delete c.smp; }
        delete engine_; engine_ = nullptr;
        for (auto& kv : bank_) delete kv.second; bank_.clear();
    }
    Project ui;   // UI-thread mirror
    // ---- export (an offline Host on its own thread): the engine, every sample of another Host ----
    Seq3* offlineEngine() { return engine_; }
    template <class F> void forEachSample(F f) const { for (const auto& kv : bank_) f(kv.first, *kv.second); }

    // ---- audio thread ----------------------------------------------------------------------------------------
    void render(float* L, float* R, int frames) {
        Cmd c;
        while (toAudio_.pop(c) || midi_.pop(c)) {
            Seq3* e = engine_;
            switch (c.type) {
                case Swap: { Cmd r; r.type = Swap; r.engine = engine_; engine_ = c.engine; if (engine_) engine_->setPlug(plugBus_.get()); if (r.engine) { r.engine->setPlug(nullptr); retire_.push(r); } break; }
                case Play: if (e) e->play(); break;
                case PlayAt:
                    if (c.a && c.b == 2) {   // first step on an engine frame: run-up .06 s if there is time, else shorter
                        const long long now = e ? e->frame() : 0, first = (long long)c.d, pre = (long long)std::llround(.06 * sampleRate);
                        const long long at = first - pre;
                        if (at > now) { preroll_ = .06f; startIn_ = at - now; break; }
                        preroll_ = (float)std::max(0.0, (double)(first - now) / sampleRate); startIn_ = -1;
                        if (e && !e->playing()) { e->setPreroll(preroll_); e->play(); }
                        break;
                    }
                    if (c.a) preroll_ = c.g > 0 && c.g < .06f ? c.g : .06f;
                    if (c.a && c.f > 0) { startIn_ = (int64_t)std::llround((double)c.f * sampleRate); break; }   // start later, inside a block
                    startIn_ = -1;
                    if (e) { if (c.a && !e->playing()) { e->setPreroll(preroll_); e->play(); } else if (!c.a && e->playing()) e->stop(); } break;
                case WaveSet: { Cmd r; r.type = WaveSet; r.wav = e ? e->setWave(c.a, c.wav) : c.wav; if (r.wav) retire_.push(r); break; }
                case Update: { if (e) e->adopt(*c.proj); Cmd r; r.type = Update; r.proj = c.proj; retire_.push(r); break; }
                case ClipQueue: { if (e) e->clipQueue(*c.clip); Cmd r; r.type = ClipQueue; r.clip = c.clip; retire_.push(r); break; }
                case Racks: { if (e) e->swapRacks(*c.racks); Cmd r; r.type = Racks; r.racks = c.racks; retire_.push(r); break; }
                case StxSt: { if (e) e->setStxState(*c.stx); Cmd r; r.type = StxSt; r.stx = c.stx; retire_.push(r); break; }
                case BPM: if (e) e->setBPM(c.f); break;
                case SetCell: if (e) e->setCell(c.a, c.b, c.c, c.cell); break;
                case SetRoll: if (e) e->swapRoll(c.a, c.b, *c.roll); { Cmd r; r.type = SetRoll; r.roll = c.roll; retire_.push(r); } break;
                case Pattern: if (e) e->setPattern(c.a); break;
                case Mute: if (e) e->setMute(c.a, c.b != 0); break;
                case NoteOn: if (e) { e->liveNote(c.a, c.b, c.f, true); plugBus_->live(e->frame(), c.a, c.b, c.f, true); } break;
                case NoteOff: if (e) { e->liveNote(c.a, c.b, 0, false); plugBus_->live(e->frame(), c.a, c.b, 0, false); } break;
                case Knob: if (e && e->motSet(c.key, c.f)) e->applyParams(); break;
                case NoteAt: if (e) { e->liveNoteAt(c.a, c.b, c.c ? c.f : 0, c.c != 0, (long long)c.d); plugBus_->live(std::max((long long)c.d, e->frame()), c.a, c.b, c.c ? c.f : 0, c.c != 0); } break;
                case Param: if (e) e->setParam(c.a, c.b, c.c, c.f); break;
                case Solo: if (e) e->setSoloOn(c.a, c.b != 0); break;
                case BusFlag: if (e) { if (c.b) e->setBusSolo(c.a, c.c != 0); else e->setBusMute(c.a, c.c != 0); } break;
                case BusPump: if (e) e->setBusPump(c.a, c.b, c.c, c.f, c.g, c.reg.st); break;
                case Len: if (e) e->setLen(c.a, c.b); break;
                case Inst: if (e) e->setInstrument(c.a, c.b); break;
                case EngParam: if (e) e->setEngParam(c.a, c.b, c.c, c.f); break;
                case Loop: if (e) e->setLoop(c.a, c.smp, c.f, c.b, c.g); break;
                case LoopOn: if (e) e->setLoopOn(c.a, c.b != 0); break;
                case LoopVol: if (e) e->setLoopVol(c.a, c.f); break;
                case DrumSmp: if (e) e->setDrumSample(c.a, c.smp, c.f); break;
                case ChopSmp: if (e) e->setChopSample(c.smp, c.f); break;
                case Preview: if (e) e->previewSample(c.smp, c.f, c.g, c.d, c.c > 0 ? c.c / 1000.0 : -1); break;
                case Drop: { if (e) e->dropSample(c.smp); Cmd r; r.type = Drop; r.smp = c.smp; retire_.push(r); break; }
                case Kit: if (e) e->setKit(c.a, c.b); break;
                case GlitchHold: if (e) e->glitchHold(c.a); break;
                case StxLive: if (e) e->stxLive(c.a, c.b != 0); break;
                case DunkAud: if (e) e->dunkAudition(c.a, c.b, c.f, c.g, c.d); break;
                case GlitchAmt: if (e) e->setGlitchAmt(c.f); break;
                case GlitchMask: if (e) e->setGlitchMask(c.a); break;
                case GlitchSet: if (e) e->glitchHoldSet(c.a, c.b); break;
                case GlitchPads: if (e) e->glitchPads(c.a, c.b, c.f, c.g, (float)c.d, c.c); break;
                case Region: if (e) e->setRegion(c.a, c.reg); break;
                case MotPreset: if (e) e->setMotorPreset(c.a, c.b); break;
                case MotParam: if (e) e->setMotorParam(c.a, c.b, c.f); break;
                case GlideT: if (e) e->setGlideT(c.f); break;
                case Chord: if (e) e->setChord(c.a, c.b != 0); break;
                case Fx: if (e) e->setFx(c.a, c.f); break;
                case Reverb: { Cmd r; r.type = Reverb; r.rev = e ? e->swapReverb(c.rev) : c.rev; if (r.rev) retire_.push(r); break; }
                case Perform: if (e) e->setPerform(c.a != 0, c.f, c.g); break;
                case Repeat: if (e) e->repeat(c.a, c.b); break;
                case Song: if (e) e->setSong(c.a != 0); break;
                case Chain: if (e) e->setChain(c.a, c.b); break;
                case EngOpt: if (e) e->setEngOpt(c.a, c.b, c.c, (int)c.f); break;
            }
        }
        plugBus_->sr = sampleRate;
        if (!engine_) { std::memset(L, 0, sizeof(float) * frames); std::memset(R, 0, sizeof(float) * frames); step_.store(-1); playing_.store(false); plugBus_->callbackEnd(0, frames, false, 120.f, -1); return; }
        blockFrame_.store(engine_->frame(), std::memory_order_relaxed);
        if (startIn_ >= 0 && startIn_ < frames) {   // the start falls in this block: the part before, play, the rest
            const int k = (int)startIn_; startIn_ = -1;
            if (k > 0) engine_->render(L, R, k);
            if (!engine_->playing()) { engine_->setPreroll(preroll_); engine_->play(); }
            engine_->render(L + k, R + k, frames - k);
        } else {
            if (startIn_ >= 0) startIn_ -= frames;
            engine_->render(L, R, frames);
        }
        gr_.store(engine_->masterGR(), std::memory_order_relaxed); for (int b = 0; b < kBuses; ++b) busPk_[b].store(engine_->busPeak(b), std::memory_order_relaxed);
        {   // meters for the page: peaks held until the page reads them, mean squares as they are
            auto hold = [](std::atomic<float>& a, float v) { float o = a.load(std::memory_order_relaxed); while (v > o && !a.compare_exchange_weak(o, v, std::memory_order_relaxed)) {} };
            for (int i = 0; i < kTracks; ++i) { hold(mTp_[i], engine_->trackPeak(i)); mTm_[i].store(engine_->trackMs(i), std::memory_order_relaxed); }
            for (int b = 0; b < kBuses; ++b) { hold(mBp_[b], engine_->busPeakOut(b)); mBm_[b].store(engine_->busMsOut(b), std::memory_order_relaxed); }
            { const int r = clipRead_.load(std::memory_order_relaxed); if (r != clipSeen_) { clipSeen_ = r; for (float& c : clipHold_) c = -60.f; } }
            float x[kExtraMeters]; engine_->extraMeters(x); hold(mX_[0], x[0]); mX_[1].store(x[1], std::memory_order_relaxed); hold(mX_[2], x[2]); mX_[3].store(x[3], std::memory_order_relaxed);
            for (int k = 4; k < kExtraMeters; ++k) if (k < 80 || (k & 1)) mX_[k].store(x[k], std::memory_order_relaxed);
            for (int k = 80; k + 1 < kExtraMeters; k += 2) hold(mX_[k], x[k]);   // (v435) the loop channels' peaks, held until the page reads them
            for (int k = 12; k + 1 < kExtraMeters; k += 17) if ((int)x[k] == (int)FxClipper) { mX_[k + 1].store(clipHold_[(k - 12) / 17] = std::max(clipHold_[(k - 12) / 17], x[k + 1]), std::memory_order_relaxed); }   // (v403) a clipper's peak, held until the page reads it
        }
        for (int k = 0; k < engine_->midiOutCount(); ++k) midiOut_.push(engine_->midiOut()[k]); engine_->clearMidiOut();   // a full queue just drops (nobody reads it without MIDI out)
        step_.store(engine_->currentStep(), std::memory_order_relaxed); playing_.store(engine_->playing(), std::memory_order_relaxed); arrBar_.store(engine_->arrangementBar(), std::memory_order_relaxed);
        for (int k = 0; k < 4; ++k) motMeter_[k].store((float)engine_->motorMeter(k), std::memory_order_relaxed);
        glitchShown_.store(engine_->glitchActive(), std::memory_order_relaxed); glitchMask_.store(engine_->glitchMaskNow(), std::memory_order_relaxed);
        {   // master scope for the yellow deck (waveform, stereo, spectrum, peak/rms): the last kScope samples
            unsigned w = scopeW_.load(std::memory_order_relaxed);
            for (int x = 0; x < frames; ++x) { scopeL_[w & (kScope - 1)] = L[x]; scopeR_[w & (kScope - 1)] = R[x]; ++w; }
            scopeW_.store(w, std::memory_order_release);
        }
        {   // (v539) capture: the master, 16-bit, always
            unsigned w = capW_.load(std::memory_order_relaxed);
            auto q = [](float v) { const float c = std::max(-1.f, std::min(1.f, v)); return (int16_t)std::lround(c * 32767.f); };
            for (int x = 0; x < frames; ++x) { const unsigned i = w & (kCap - 1); cap_[i * 2] = q(L[x]); cap_[i * 2 + 1] = q(R[x]); ++w; }
            capW_.store(w, std::memory_order_release);
        }
        audioPat_.store(engine_->pattern(), std::memory_order_relaxed); chainIdx_.store(engine_->chainIndex(), std::memory_order_relaxed);
        plugBus_->callbackEnd(blockFrame_.load(std::memory_order_relaxed), frames, engine_->playing(), engine_->bpmNow(), engine_->currentStep());   // (v511) PLUG: transport, and this callback's input frames to the worker
    }
    // (v511) PLUG modules (plug.hpp): the bus the worker thread (PlugRunner) and the engine share
    PlugBus& plugBus() { return *plugBus_; }

private:
    float scopeL_[kScope] = {}, scopeR_[kScope] = {};
    std::atomic<unsigned> scopeW_{0};
    std::vector<int16_t> cap_ = std::vector<int16_t>(2 * (size_t)kCap); std::atomic<unsigned> capW_{0};   // (v539) capture
    struct Snap { Cell cells[kPatterns][kTracks][kSteps]; std::vector<RollNote> roll[kPatterns][4]; std::array<int, kTracks> len, mute, solos; int solo; };
    Snap snap() const { Snap s; std::memcpy(s.cells, ui.cells, sizeof(ui.cells)); for (int p = 0; p < kPatterns; ++p) for (int k = 0; k < 4; ++k) s.roll[p][k] = ui.roll[p][k];
        s.len = ui.len; s.mute = ui.mute; s.solos = ui.solos; s.solo = ui.solo; return s; }
    void restore(const Snap& s) {
        for (int p = 0; p < kPatterns; ++p) {
            for (int t = 0; t < kTracks; ++t) for (int st = 0; st < kSteps; ++st) {
                const Cell& a = s.cells[p][t][st]; Cell& b = ui.cells[p][t][st];
                if (a.v != b.v || a.n != b.n || a.r != b.r || a.p != b.p || a.vel != b.vel || a.o != b.o || a.c != b.c) { b = a; Cmd c; c.type = SetCell; c.a = p; c.b = t; c.c = st; c.cell = b; send(c); }
            }
            for (int k = 0; k < 4; ++k) {
                bool same = s.roll[p][k].size() == ui.roll[p][k].size();
                for (size_t i = 0; same && i < s.roll[p][k].size(); ++i) { const auto &x = s.roll[p][k][i], &y = ui.roll[p][k][i]; same = x.s == y.s && x.l == y.l && x.n == y.n && x.v == y.v && x.g == y.g; }
                if (!same) { ui.roll[p][k] = s.roll[p][k]; Cmd c; c.type = SetRoll; c.a = p; c.b = k; c.roll = new std::vector<RollNote>(ui.roll[p][k]); send(c); }
            }
        }
        for (int t = 0; t < kTracks; ++t) {
            if (s.len[t] != ui.len[t]) { ui.len[t] = s.len[t]; Cmd c; c.type = Len; c.a = t; c.b = trackLen(t); send(c); }
            if (s.mute[t] != ui.mute[t]) { ui.mute[t] = s.mute[t]; Cmd c; c.type = Mute; c.a = t; c.b = ui.mute[t]; send(c); }
        }
        if (s.solos != ui.solos || s.solo != ui.solo) { ui.solo = -1; ui.solos = s.solos; if (s.solo >= 0) ui.solos[s.solo] = 1;
            { Cmd c; c.type = Solo; c.a = -1; send(c); } for (int t = 0; t < kTracks; ++t) if (ui.solos[t]) { Cmd c; c.type = Solo; c.a = t; c.b = 1; send(c); } }
    }
    // set a drum track's steps (or the melodic notes on those steps) from a mask
    void setSteps(int t, const bool* want, int L) {
        if (!isMelT(t)) {
            for (int s = 0; s < 16; ++s) { Cell& c = ui.cells[ui.pat][t][s]; const bool w = s < L && want[s];
                if (w && !c.v) { c.v = 1; c.vel = -1; } else if (!w && c.v) c = Cell{}; }
        } else {
            auto& R = ui.roll[ui.pat][melK(t)];
            std::vector<RollNote> keep; int note = t == 6 ? 45 : 57; if (!R.empty()) note = R.front().n;
            for (int s = 0; s < 16; ++s) {
                const bool w = s < L && want[s]; bool had = false;
                for (const auto& n : R) if ((int)std::floor(n.s + 1e-4f) == s) { had = true; if (w) { RollNote m = n; m.g = -1; keep.push_back(m); } }
                if (w && !had) { RollNote n; n.s = (float)s; n.l = 1; n.n = note; n.v = .72f; keep.push_back(n); }
            }
            R.swap(keep);
        }
        commitTrack(t);
    }
    void moveNotes(int t, int d, int L) {
        auto& R = ui.roll[ui.pat][melK(t)];
        for (auto& n : R) { const float s = n.s; if (s < L) { float m = std::fmod(s + d, (float)L); if (m < 0) m += L; n.s = m; } }
        commitTrack(t);
    }
    // send a whole track (cells, and the roll for melodic tracks) to the engine
    void sendRegion(int i) { Cmd c; c.type = Region; c.a = i; c.reg = regionFor(ui, i); send(c); }
    void sendCell(int t, int s) { Cmd c; c.type = SetCell; c.a = ui.pat; c.b = t; c.c = s; c.cell = ui.cells[ui.pat][t][s]; send(c); }
    void commitTrack(int t, int pat = -1) {
        if (pat < 0) pat = ui.pat;
        if (isMelT(t)) {
            for (int s = 0; s < 16; ++s) {   // keep the step cells in sync with the roll, like the web version
                Cell& cell = ui.cells[pat][t][s]; cell.v = 0;
                for (const auto& n : ui.roll[pat][melK(t)]) if ((int)std::floor(n.s + 1e-4f) == s) { cell.v = std::max(cell.v, n.v >= .95f ? 2 : 1); cell.n = n.n; }
            }
            Cmd c; c.type = SetRoll; c.a = pat; c.b = melK(t); c.roll = new std::vector<RollNote>(ui.roll[pat][melK(t)]); send(c);
        }
        for (int s = 0; s < 16; ++s) { Cmd c; c.type = SetCell; c.a = pat; c.b = t; c.c = s; c.cell = ui.cells[pat][t][s]; send(c); }
    }
    std::array<int, kTracks> rot_{};
    int diceStyle_ = -1; std::pair<int, int> diceProg_{0, 8};
    std::vector<Snap> hist_, redo_;
    void send(const Cmd& c) { collect(); if (!toAudio_.push(c)) { delete c.roll; delete c.engine; delete c.proj; delete c.stx; if (c.racks) { for (auto* x : *c.racks) delete x; delete c.racks; } delete c.clip; } }
    // FX racks: what each target's rack holds (ids and effects); a target whose list changed gets new effects, made here
    std::array<std::string, kRacks> rackSig_;
    std::array<bool, 4> loopBound_{};   // (v427) which loop slots the engine has a sample for (an emptied slot is unbound)
    bool buildRacks(const Project& p, std::array<FxRack*, kRacks>& out) {
        bool any = false;
        for (int t = 0; t < kRacks; ++t) {
            std::string sig; for (const auto& e : p.racks[t]) fxSig(e, sig);   // (v534) a split's lanes count
            if (sig == rackSig_[t]) continue; rackSig_[t] = sig; any = true;
            auto* R = new FxRack(); for (const auto& e : p.racks[t]) if (R->n < 8) R->fx[R->n++] = new blonda::Fx(e.type, sampleRate, e, p.bpm);
            out[t] = R;
        }
        return any;
    }
    Seq3* engine_ = nullptr;   // touched only by the audio thread (and shutdown)
    std::unique_ptr<PlugBus> plugBus_ = std::make_unique<PlugBus>();
    StxWant want_;             // instrument notes the audio thread asked for (read by takeWants)
    int insGen_ = 0;           // bumps with every instrument note added (rebinds the Starter's state)
    int lpGen_ = 0;            // (v380) bumps with every stretched loop copy (lpst:k) replaced, so the loop is bound again
public:
    /// the instrument notes the engine played without having them rendered: "ins:<name>:<note>" joined by ","
    /// (the page renders and sends them; meanwhile the nearest rendered note plays pitched)
    std::string takeWants() {
        std::string out; uint16_t x; bool seen[kStxIns * 128] = {};
        while (want_.pop(x)) { if (x >= kStxIns * 128 || seen[x]) continue; seen[x] = true; if (!out.empty()) out += ',';
            out += "ins:"; out += stxInsDefs()[x / 128].nm; out += ':'; out += std::to_string(x % 128); }
        return out;
    }
private:
    std::string base_;
    std::array<std::unique_ptr<wave::Synth>, kMel> wavProto_;
    wave::Synth* waveCopy(int k) const { auto* s = new wave::Synth(*wavProto_[k]); s->prepare(sampleRate); return s; }
    std::unordered_map<std::string, SampleData*> bank_;
    std::string bindSig_;
    void dropPtr(SampleData* d) { Cmd c; c.type = Drop; c.smp = d; send(c); }
    SPSC<Cmd, 4096> toAudio_, retire_; SPSC<Cmd, 256> midi_; SPSC<MidiOutEv, 2048> midiOut_; std::atomic<long long> blockFrame_{0}; std::atomic<int> clipRead_{0}; int clipSeen_ = 0; float clipHold_[4] = {-60.f, -60.f, -60.f, -60.f}; std::atomic<float> gr_{0}, busPk_[kBuses]{}, mTp_[kTracks]{}, mTm_[kTracks]{}, mBp_[kBuses]{}, mBm_[kBuses]{}, mX_[kExtraMeters]{};
    int64_t startIn_ = -1; float preroll_ = .06f;   // audio thread: frames until a delayed start
    std::atomic<int> arrBar_{-1}; std::atomic<int> step_{-1}; std::atomic<bool> playing_{false}; std::atomic<int> audioPat_{0}, chainIdx_{-1}; std::atomic<float> motMeter_[4] = {}; std::atomic<int> glitchShown_{0}, glitchMask_{0};
};

} // namespace blonda
