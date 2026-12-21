#include <complex>
// (v511) PLUG modules in the engine: the bus (plug.hpp) and the JavaScript worker (plugjs.hpp) with real modules.
// Run from Core/: plugtest [dir with BLONDA-MORPH.js and KNASTER_Sync.js] [project.json] (CI: tools/fixtures/plug).
//  1. a synth module plays a live note L frames later (L = the bus's delay), and stops after the note off
//  2. an effect module gets a track's sound and changes it; level 0 silences it
//  3. bad modules: a syntax error, a throw in create / process, NaN and loud output, a module poking at the world
//  4. MIDI out: a clock 0xF8 is one byte; KNASTER Sync sends 24 clocks a beat while the engine plays, stamped in order
//  5. the whole engine: Seq3 plays the default project, a module takes a track's notes; nothing breaks the engine's sound
#include "blonda/plugjs.hpp"
#include "blonda/seq3.hpp"
#include "blonda/host.hpp"
#include "blonda/exporter.hpp"
#include <cmath>
#include <cstdio>
#include <fstream>
#include <memory>
#include <sstream>
#include <string>
#include <vector>
#include <thread>
#include <chrono>
#include <atomic>

using namespace blonda;
static bool ok = true;

// (v521) the share of new frequencies (distortion and intermodulation) in x that are not in ref: bins 50 dB under ref's peak
static std::vector<double> magspec(const std::vector<float>& x, size_t a, size_t N) { std::vector<std::complex<double>> v(N);
    for (size_t i = 0; i < N; ++i) v[i] = x[a + i] * (.5 - .5 * std::cos(6.283185307 * i / (N - 1)));
    for (size_t i = 1, j = 0; i < N; ++i) { size_t bit = N >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) std::swap(v[i], v[j]); }
    for (size_t len = 2; len <= N; len <<= 1) { const double ang = -6.283185307 / len; const std::complex<double> wl(std::cos(ang), std::sin(ang));
        for (size_t i = 0; i < N; i += len) { std::complex<double> w(1); for (size_t j = 0; j < len / 2; ++j) { auto u = v[i + j], t = v[i + j + len / 2] * w; v[i + j] = u + t; v[i + j + len / 2] = u - t; w *= wl; } } }
    std::vector<double> m(N / 2); for (size_t i = 0; i < N / 2; ++i) m[i] = std::norm(v[i]); return m; }
static double newFreqDb(const std::vector<float>& x, const std::vector<float>& ref) { const size_t N = 16384, st = 14400; auto A = magspec(x, st, N), B = magspec(ref, st, N);
    double pa = 0, mx = 0; for (size_t i = 2; i < N / 2; ++i) pa += A[i]; for (double v : B) mx = std::max(mx, v); double e = 0;
    for (size_t i = 4; i < N / 2 - 4; ++i) { bool low = true; for (int k = -4; k <= 4; ++k) if (B[i + k] > mx * 1e-5) low = false; if (low) e += A[i] / pa; } return 10 * std::log10(e + 1e-20); }
static void expect(bool c, const char* what) { std::printf("%s  %s\n", c ? "ok  " : "FAIL", what); ok &= c; }
static void R(PlugRunner& r, int k, int from, int src, float lv, bool ins = false) { float sd[kPlugSrc] = {}; if (src >= 0) sd[src] = 1; r.route(k, from, lv, ins, sd); }
static std::string readFile(const std::string& p) { std::ifstream f(p); std::stringstream s; s << f.rdbuf(); return s.str(); }

static const char* kSynth = R"JS(BLONDA.module({name:'test synth',kind:'synth',params:[{id:'g',name:'gain',min:0,max:1,def:.5}],
create(h){let f=0,on=false,p=0,g=.5;return{noteOn(n,v){f=440*Math.pow(2,(n-69)/12);on=true},noteOff(){on=false},param(id,v){if(id==='g')g=v},
process(iL,iR,oL,oR,n){for(let i=0;i<n;i++){const s=on?Math.sin(p)*g:0;p+=2*Math.PI*f/h.sampleRate;oL[i]=s;oR[i]=s}}}}}))JS";
static const char* kGainFx = R"JS(BLONDA.module({name:'half',kind:'fx',create(){return{process(iL,iR,oL,oR,n){for(let i=0;i<n;i++){oL[i]=iL[i]*.5;oR[i]=-iR[i]*.5}}}}}))JS";

struct Rig {   // the audio thread, by hand: blocks of 128 in callbacks of `cb` frames
    PlugBus bus; PlugRunner run{bus}; long long f = 0; int cb = 512;
    std::vector<float> outL, outR;
    std::function<void(int, float&, float&)> track[24];   // a track's sound at a frame (for taps)
    void callback(bool playing = false, float bpm = 120, int step = 0) {
        const long long f0 = f;
        for (int b = 0; b < cb; b += kPlugBlock) {
            bus.blockStart(f);
            for (int t = 0; t < 24; ++t) if (track[t] && bus.tapping(t)) for (int x = 0; x < kPlugBlock; ++x) { float l, r; track[t]((int)(f + x), l, r); bus.tap(t, x, l, r); }
            float RL[kPlugSlots][kPlugBlock] = {}, RR[kPlugSlots][kPlugBlock] = {}; bus.exchange(kPlugBlock, RL, RR);
            float L[kPlugBlock] = {}, R[kPlugBlock] = {}; for (int k = 0; k < kPlugSlots; ++k) for (int x = 0; x < kPlugBlock; ++x) { L[x] += RL[k][x]; R[x] += RR[k][x]; }
            outL.insert(outL.end(), L, L + kPlugBlock); outR.insert(outR.end(), R, R + kPlugBlock); f += kPlugBlock;
        }
        bus.clock(f0, (double)f0 / bus.sr);
        bus.callbackEnd(f0, cb, playing, bpm, step);
        run.settle(200);   // the worker keeps up (on a device it runs alongside)
    }
    std::vector<std::string> logs;
    bool waitInfo(int k, std::string* info, std::vector<std::string>* errs = nullptr) {
        for (int i = 0; i < 400; ++i) { PlugRunner::Msg m; while (run.take(m)) { if (m.k != k) continue; if (m.type == "log") logs.push_back(m.text); if (m.type == "info") { if (info) *info = m.text; return true; } if (m.type == "err" && errs) errs->push_back(m.text); }
            callback(); }
        return false;
    }
    void drain(int k, std::vector<std::string>& errs, std::vector<std::string>* logs = nullptr) { PlugRunner::Msg m; while (run.take(m)) if (m.k == k) { if (m.type == "err") errs.push_back(m.text); if (m.type == "log" && logs) logs->push_back(m.text); } }
};

static double rmsDb(const std::vector<float>& v, size_t a, size_t b) { double q = 0; size_t n = 0; for (size_t i = a; i < b && i < v.size(); ++i, ++n) q += (double)v[i] * v[i]; return n ? 10 * std::log10(q / n + 1e-20) : -200; }
static long long onset(const std::vector<float>& v, size_t from, float th = 1e-3f) { for (size_t i = from; i < v.size(); ++i) if (std::fabs(v[i]) > th) return (long long)i; return -1; }

int main(int argc, char** argv) {
    const std::string dir = argc > 1 ? argv[1] : "";
    {   // 1. synth, live note
        Rig r; std::string info; r.run.load(0, kSynth); R(r.run, 0, 7, -1, 1.f);
        expect(r.waitInfo(0, &info) && info.find("\"name\":\"test synth\"") != std::string::npos && info.find("\"id\":\"g\"") != std::string::npos, "synth: info with its name and knob");
        for (int i = 0; i < 8; ++i) r.callback();
        const int L = r.bus.latency(); const long long at = r.f + 300;
        r.bus.live(at, 7, 69, .9f, true); const size_t mark = r.outL.size(); const long long fMark = r.f;
        for (int i = 0; i < 40; ++i) r.callback();
        const long long on = onset(r.outL, mark); const long long heard = on < 0 ? -1 : fMark + (on - (long long)mark);
        std::printf("      delay L = %d frames (%.1f ms); note at %lld, heard at %lld (late by %lld)\n", L, 1000.0 * L / r.bus.sr, at, heard, heard - at);
        expect(heard >= at + L - kPlugBlock && heard <= at + L + kPlugBlock, "synth: the note is heard L frames late (within one block)");
        expect(rmsDb(r.outL, r.outL.size() - 4000, r.outL.size()) > -12, "synth: it sounds while held (-6 dB sine)");
        r.run.param(0, "g", 0.1); for (int i = 0; i < 20; ++i) r.callback();
        expect(rmsDb(r.outL, r.outL.size() - 4000, r.outL.size()) < -20, "synth: a knob from the page reaches it (gain .1)");
        r.bus.live(r.f, 7, 69, 0, false); for (int i = 0; i < 20; ++i) r.callback();
        expect(rmsDb(r.outL, r.outL.size() - 4000, r.outL.size()) < -150, "synth: silent after the note off");
        r.bus.live(r.f, 5, 69, .9f, true); for (int i = 0; i < 20; ++i) r.callback();
        expect(rmsDb(r.outL, r.outL.size() - 4000, r.outL.size()) < -150, "synth: a note on another track does not reach it");
    }
    {   // 1b. (v517) the MIDI synth's knobs: a CC from the page reaches module.cc(n, v) (as param "\x01<n>")
        Rig r; std::string info; r.run.load(0, "BLONDA.module({name:'cc',kind:'synth',create(){let g=0;return{cc(n,v){if(n===74)g=v/127},process(a,b,l,rr,n){for(let i=0;i<n;i++){l[i]=g;rr[i]=g}}}}})");
        R(r.run, 0, -1, -1, 1.f); expect(r.waitInfo(0, &info), "cc: loads");
        for (int i = 0; i < 10; ++i) r.callback();
        r.run.cc(0, 74, 127); for (int i = 0; i < 20; ++i) r.callback(); const float a = r.outL.back();
        r.run.cc(0, 71, 0); r.run.cc(0, 74, 32); for (int i = 0; i < 20; ++i) r.callback(); const float b = r.outL.back();
        std::printf("      cc 74 = 127 → %.3f, cc 74 = 32 → %.3f\n", a, b);
        expect(std::fabs(a - 1.f) < 1e-3f && std::fabs(b - 32.f / 127) < 1e-3f, "cc: module.cc(74, v) gets the knob's value; another CC number does not change it");
    }
    {   // 1c. (v517) a synth track on the MIDI synth makes no sound in the engine (its notes go out as MIDI from the page)
        std::ifstream f(argc > 2 ? argv[2] : "../App/Resources/default_project.json"); std::stringstream ss; ss << f.rdbuf();
        Project p; std::string err; p.loadJSON(ss.str(), &err);
        auto live = [&](const char* eng) { Project q = p; q.inst[1] = eng; auto sp = std::make_unique<Seq3>(); Seq3& s = *sp; s.prepare(48000); s.load(q);
            std::vector<float> L(48000), Rr(48000); for (int i = 0; i < 4800; i += 512) s.render(&L[0], &Rr[0], 512);
            const int kt = 7;   // keys (melK(7) == 1)
            s.liveNote(kt, 60, .9f, true); for (int i = 0; i + 512 <= 24000; i += 512) s.render(&L[i], &Rr[i], 512); return rmsDb(L, 2000, 24000); };
        const double an = live("analog"), mi = live("midi");
        std::printf("      a live key on keys: analog %.1f dB, midi %.1f dB\n", an, mi);
        expect(an > -40 && mi < -120, "midi synth: a live key on a MIDI synth track is silent in the engine (the same key on analog sounds)");
    }
    {   // 1d. (v520) the MIDI keyboard's pitch wheel and mod wheel on a held note (analog = MelodicTrack graphs, bris)
        std::ifstream f(argc > 2 ? argv[2] : "../App/Resources/default_project.json"); std::stringstream ss; ss << f.rdbuf();
        Project p; std::string err; p.loadJSON(ss.str(), &err);
        // the pitch ratio between two windows: the stretch k that best lines up their spectra (any timbre, no octave errors)
        auto spec = [](const std::vector<float>& x, size_t a, size_t n) { std::vector<double> m(2001, 0);
            for (int fq = 40; fq <= 2000; ++fq) { const double w = 6.283185307 * fq / 48000.0, c = 2 * std::cos(w); double s1 = 0, s2 = 0;
                for (size_t i = 0; i < n; ++i) { const double h = .5 - .5 * std::cos(6.283185307 * i / (n - 1)); const double s0 = x[a + i] * h + c * s1 - s2; s2 = s1; s1 = s0; }
                m[fq] = std::sqrt(std::max(0.0, s1 * s1 + s2 * s2 - c * s1 * s2)); } return m; };
        auto ratio = [&](const std::vector<double>& A, const std::vector<double>& B) { double bk = 1, bc = -1;
            for (double k = .85; k <= 1.30; k += .0005) { double c = 0, ea = 0, eb = 0; for (int fq = 60; fq <= 1500; ++fq) { const double g = fq * k; const int i0 = (int)g; if (i0 + 1 > 2000) break; const double bv = B[i0] + (B[i0 + 1] - B[i0]) * (g - i0); c += A[fq] * bv; ea += A[fq] * A[fq]; eb += bv * bv; }
                const double r = c / std::sqrt(ea * eb + 1e-30); if (r > bc) { bc = r; bk = k; } } return bk; };
        for (const char* eng : {"analog", "bris"}) {
            Project q = p; q.inst[1] = eng; auto sp = std::make_unique<Seq3>(); Seq3& s = *sp; s.prepare(48000); s.load(q);
            std::vector<float> L(48000 * 3), Rr(48000 * 3); const int kt = 7;
            s.liveNote(kt, 57, .9f, true);
            int pos = 0; auto run = [&](int n) { for (int i = 0; i < n; i += 512) { s.render(&L[pos], &Rr[pos], 512); pos += 512; } };
            run(24064); const auto A = spec(L, 12000, 8192);
            s.motSet("pb.1", 200.f); run(24064); const double b = ratio(A, spec(L, 24064 + 12000, 8192));
            s.motSet("pb.1", 0.f); s.motSet("mw.1", 1.f); run(48128);
            double lo = 9, hi = 0; for (int w = 0; w < 8; ++w) { const double k = ratio(A, spec(L, 48128 + 4000 + w * 5000, 2048)); lo = std::min(lo, k); hi = std::max(hi, k); }
            std::printf("      %s: wheel +200 cents → x%.4f (want x1.1225), mod wheel vibrato x%.3f..x%.3f\n", eng, b, lo, hi);
            expect(std::fabs(b - 1.12246) < .006, (std::string("pitch wheel: a held note on ") + eng + " bends up 2 semitones").c_str());
            expect(hi / lo > 1.02 && hi / lo < 1.09 && lo > .95 && hi < 1.05, (std::string("mod wheel: vibrato on ") + eng + " (about ±45 cents)").c_str());
        }
    }
    {   // 1e. (v521) the synth screen's voice row in the engine: mono plays one note (a new key cuts the last), poly keeps both
        std::ifstream f(argc > 2 ? argv[2] : "../App/Resources/default_project.json"); std::stringstream ss; ss << f.rdbuf();
        Project p; std::string err; p.loadJSON(ss.str(), &err);
        for (const char* eng : {"analog", "acid", "fm", "pluck", "chip", "super", "strak", "bris"}) {   // SH-101, Moog, Sub 808 and Grime are one note at a time already (as on the web)
            auto go = [&](int vm, bool both) { Project q = p; q.inst[1] = eng; q.vmM[1] = vm; auto sp = std::make_unique<Seq3>(); Seq3& s = *sp; s.prepare(48000); s.load(q);
                std::vector<float> L(48000), Rr(48000); int pos = 0; auto run = [&](int n) { for (int i = 0; i < n; i += 512) { s.render(&L[pos], &Rr[pos], 512); pos += 512; } };
                run(4096); if (both) s.liveNote(7, 60, .9f, true); run(9728); s.liveNote(7, 67, .9f, true); run(48000 - pos - 512); return L; };
            // the first note's own pitch (C4, 261.6 Hz: no partial of G4 or of a sub an octave under it) after the second note came
            auto c4 = [](const std::vector<float>& x) { const double w = 6.283185307 * 261.63 / 48000.0, c = 2 * std::cos(w); double s1 = 0, s2 = 0;
                for (size_t i = 26000; i < 46000; ++i) { const double h = .5 - .5 * std::cos(6.283185307 * (i - 26000) / 19999.0); const double s0 = x[i] * h + c * s1 - s2; s2 = s1; s1 = s0; }
                return 10 * std::log10(s1 * s1 + s2 * s2 - c * s1 * s2 + 1e-20); };
            const auto mono = go(1, true), poly = go(0, true), leg = go(2, true);
            const double dm = c4(mono) - c4(poly), dl = c4(leg) - c4(poly);
            std::printf("      %s: the first note after the second one came – mono %.1f dB, legato %.1f dB (against poly)\n", eng, dm, dl);
            expect(dm < -15 && dl < -15, (std::string("voice: mono and legato on ") + eng + " let go of the first note when the next one comes (poly keeps both)").c_str());
        }
    }
    {   // 1f. (v521) a chord through the master: the tape stage and limiter add no audible distortion at a raised synth level
        std::ifstream f(argc > 2 ? argv[2] : "../App/Resources/default_project.json"); std::stringstream ss; ss << f.rdbuf();
        Project p; std::string err; p.loadJSON(ss.str(), &err);
        auto go = [&](float lv, const std::vector<int>& notes) { Project q = p; q.inst[1] = "analog"; q.params[7].level = lv; auto sp = std::make_unique<Seq3>(); Seq3& s = *sp; s.prepare(48000); s.load(q);
            std::vector<float> L(48000), Rr(48000), t(512), tr(512); for (int i = 0; i < 4800; i += 512) s.render(t.data(), tr.data(), 512);
            for (int n : notes) s.liveNote(7, n, 1.f, true); for (int i = 0; i + 512 <= 48000; i += 512) s.render(&L[i], &Rr[i], 512); return L; };
        for (float lv : {.34f, .6f}) {
            const std::vector<int> ch = {60, 64, 67, 71}; const auto C = go(lv, ch); std::vector<float> sum(48000, 0);
            for (int n : ch) { const auto one = go(lv, {n}); for (int i = 0; i < 48000; ++i) sum[i] += one[i]; }
            const double d = newFreqDb(C, sum), floor = newFreqDb(sum, sum);
            std::printf("      analog 4-note chord at level %.2f: new frequencies %.1f dB (the measure's floor %.1f dB)\n", lv, d, floor);
            expect(d < floor + 2.5, "master: a chord comes out without distortion of its own (the tape stage has room, v521)");
        }
    }
    {   // 2. effect on a track's sound
        Rig r; r.track[3] = [](int f, float& l, float& rr) { l = .4f * std::sin(f * .05f); rr = l; };
        r.run.load(1, kGainFx); R(r.run, 1, -1, 3, 1.f); std::string info; expect(r.waitInfo(1, &info), "fx: loads");
        for (int i = 0; i < 20; ++i) r.callback();
        const size_t n = r.outL.size(); double pk = 0, neg = 0; for (size_t i = n - 2000; i < n; ++i) { pk = std::max(pk, (double)std::fabs(r.outL[i])); neg += r.outL[i] * r.outR[i]; }
        expect(std::fabs(pk - .2) < .01 && neg < 0, "fx: gets the track's sound (0.4 → 0.2, right inverted)");
        R(r.run, 1, -1, 3, 0.f); for (int i = 0; i < 30; ++i) r.callback();
        expect(rmsDb(r.outL, r.outL.size() - 2000, r.outL.size()) < -80, "fx: level 0 is silent");
        R(r.run, 1, -1, -1, 1.f); for (int i = 0; i < 30; ++i) r.callback();
        expect(rmsDb(r.outL, r.outL.size() - 2000, r.outL.size()) < -150, "fx: sound in none: nothing comes in");
    }
    {   // 3. bad modules
        struct Bad { const char* code; const char* what; bool wantErr; };
        const Bad bad[] = {
            {"BLONDA.module({name:'x', create(){ return { process( }}})", "syntax error: reported", true},
            {"var x = 1;", "no BLONDA.module: reported", true},
            {"BLONDA.module({name:'t',create(){throw new Error('boom')}})", "throw in create: reported", true},
            {"BLONDA.module({name:'t',create(){return{process(){throw new Error('pow')}}}})", "throw in process: reported, silent", true},
            {"BLONDA.module({name:'t',create(){return{process(a,b,l,r,n){for(let i=0;i<n;i++){l[i]=i%2?NaN:90;r[i]=-90}}}}})", "NaN and loud: clamped (±8)", false},
        };
        for (const Bad& b : bad) {
            Rig r; r.run.load(2, b.code); R(r.run, 2, -1, -1, 1.f); std::vector<std::string> errs; std::string info;
            const bool got = r.waitInfo(2, &info, &errs); for (int i = 0; i < 20; ++i) r.callback(); r.drain(2, errs);
            double mx = 0; bool fin = true; for (size_t i = r.outL.size() - 2000; i < r.outL.size(); ++i) { mx = std::max(mx, (double)std::fabs(r.outL[i])); fin &= std::isfinite(r.outL[i]); }
            char w[160]; std::snprintf(w, sizeof w, "bad: %s%s%s", b.what, errs.empty() ? "" : " · ", errs.empty() ? "" : errs[0].substr(0, 60).c_str());
            expect(got && fin && mx <= 8.0001 && (!b.wantErr || !errs.empty()), w);
        }
        {   // the world from inside a module
            Rig r; r.run.load(0, "BLONDA.module({name:'spy',create(h){h.log([typeof window,typeof document,typeof fetch,typeof XMLHttpRequest,typeof localStorage,typeof WebSocket,typeof importScripts,typeof webkit,typeof navigator].join(','));return{}}})");
            std::string info; r.waitInfo(0, &info); std::vector<std::string> e, logs = r.logs; for (int i = 0; i < 5; ++i) r.callback(); r.drain(0, e, &logs);
            const std::string want = "undefined,undefined,undefined,undefined,undefined,undefined,undefined,undefined,undefined";
            expect(!logs.empty() && logs[0] == want, ("sandbox: no page, network or storage (" + (logs.empty() ? std::string("no log") : logs[0]) + ")").c_str());
        }
    }
    {   // 4. MIDI out: one byte clocks, stamped in order
        Rig r; std::vector<std::vector<unsigned char>> got; std::vector<double> ts;
        r.run.midiOut = [&](const unsigned char* d, int n, double t) { got.emplace_back(d, d + n); ts.push_back(t); };
        r.run.load(0, "BLONDA.module({name:'m',kind:'midi',create(h){let k=0;return{process(a,b,l,r,n){if(k++%10===0){h.midiOut(0xF8,0,0);h.midiOut(0x90,60,100);h.midiOut(0xC0,5,0)}}}}})");
        std::string info; r.waitInfo(0, &info); for (int i = 0; i < 10; ++i) r.callback();
        bool lens = !got.empty(); for (auto& m : got) { if (m[0] == 0xF8) lens &= m.size() == 1; if (m[0] == 0x90) lens &= m.size() == 3; if (m[0] == 0xC0) lens &= m.size() == 2; }
        bool order = true; for (size_t i = 1; i < ts.size(); ++i) order &= ts[i] >= ts[i - 1];
        expect(lens && order, "midi out: right lengths (clock 1, note 3, program 2), stamps in order");
        if (!dir.empty()) {
            const std::string kn = readFile(dir + "/KNASTER_Sync.js");
            Rig q; std::vector<double> clk; int starts = 0, stops = 0;
            q.run.midiOut = [&](const unsigned char* d, int n, double t) { if (n == 1 && d[0] == 0xF8) clk.push_back(t); if (n == 1 && d[0] == 0xFA) ++starts; if (n == 1 && d[0] == 0xFC) ++stops; };
            q.run.load(0, kn); std::string inf; expect(q.waitInfo(0, &inf) && inf.find("KNASTER") != std::string::npos, "KNASTER Sync: loads");
            q.run.param(0, "sync", 1); for (int i = 0; i < 10; ++i) q.callback();
            const size_t c0 = clk.size(); const int secs = 4;
            for (int i = 0; i < secs * 48000 / q.cb; ++i) q.callback(true, 120, (int)(i * q.cb / 6000.0) % 64);
            const size_t during = clk.size() - c0;
            for (int i = 0; i < 100; ++i) q.callback(false, 120, 0);
            double jit = 0; for (size_t i = c0 + 2; i < clk.size(); ++i) jit = std::max(jit, std::fabs((clk[i] - clk[i - 1]) - .5 / 24));
            std::printf("      KNASTER: %zu clocks in %d s at 120 BPM (want ~%d), %d start, %d stop, largest gap error %.2f ms\n", during, secs, secs * 2 * 24, starts, stops, jit * 1000);
            expect(std::abs((int)during - secs * 48) <= 3 && starts == 1 && stops == 1, "KNASTER Sync: 24 clocks a beat, one start, one stop");
            expect(jit < .003, "KNASTER Sync: clock stamps even (within 3 ms, one block)");
        }
    }
    if (!dir.empty()) {   // MORPH on a track's sound
        Rig r; r.track[2] = [](int f, float& l, float& rr) { uint32_t s = (uint32_t)f * 1664525u + 1013904223u; l = ((s >> 9) / 8388608.f - 1.f) * .3f; rr = l; };   // noise
        r.run.load(0, readFile(dir + "/BLONDA-MORPH.js")); R(r.run, 0, -1, 2, 1.f); std::string info;
        expect(r.waitInfo(0, &info) && info.find("MORPH") != std::string::npos && info.find("\"id\":\"output\"") != std::string::npos, "MORPH: loads with its 24 knobs");
        for (int i = 0; i < 200; ++i) r.callback(true, 120, i % 64);
        // a lowpass on noise: the highest band falls well below the input's
        const size_t n = r.outL.size(); double hiO = 0, hiI = 0; float pi = 0, po = 0;
        for (size_t i = n - 48000; i < n; ++i) { float in, x; r.track[2]((int)i, in, x); hiI += (in - pi) * (in - pi); pi = in; hiO += (r.outL[i] - po) * (r.outL[i] - po); po = r.outL[i]; }
        std::printf("      MORPH: high band in %.1f dB, out %.1f dB\n", 10 * std::log10(hiI), 10 * std::log10(hiO + 1e-20));
        expect(10 * std::log10(hiO + 1e-20) < 10 * std::log10(hiI) - 6, "MORPH: filters the track (highs down > 6 dB)");
        PlugRunner::Msg m; std::string stat; while (r.run.take(m)) if (m.type == "stat") stat = m.text;
        std::printf("      MORPH stat %s\n", stat.c_str());
    }
    {   // 5. the whole engine
        std::ifstream f(argc > 2 ? argv[2] : "../App/Resources/default_project.json"); std::stringstream ss; ss << f.rdbuf();
        Project p; std::string err; if (!p.loadJSON(ss.str(), &err)) { std::puts(err.c_str()); return 2; }
        auto renderSong = [&](bool withPlug, int* notes) {
            auto sp = std::make_unique<Seq3>(); Seq3& s = *sp; s.prepare(48000); s.load(p);
            PlugBus bus; PlugRunner run(bus); bus.sr = 48000; if (withPlug) s.setPlug(&bus);
            int cnt = 0;
            const std::string counter = "BLONDA.module({name:'count',create(h){return{noteOn(n,v){h.log('on '+n)},process(a,b,l,r,n){}}}})";
            if (withPlug) { run.load(0, counter); R(run, 0, 0, -1, 1.f); }
            std::vector<float> L(48000 * 4), R(48000 * 4); s.play();
            for (int i = 0; i < (int)L.size(); i += 512) {
                const long long f0 = s.frame(); s.render(&L[i], &R[i], 512);
                bus.clock(f0, f0 / 48000.0); bus.callbackEnd(f0, 512, s.playing(), s.bpmNow(), s.currentStep()); if (withPlug) run.settle(100);
                PlugRunner::Msg m; while (run.take(m)) if (m.type == "log") ++cnt;
            }
            if (notes) *notes = cnt; return rmsDb(L, 48000, L.size());
        };
        int notes = 0; const double a = renderSong(false, nullptr), b = renderSong(true, &notes);
        std::printf("      engine: %.2f dB without, %.2f dB with a module (it got %d notes from track 0 in 3 s)\n", a, b, notes);
        expect(std::fabs(a - b) < .2 && notes > 4, "engine: plays as before with a module beside it, which gets the track's notes");
    }
    {   // 7. PDC: a module that passes its input on, as an insert on the kick: the mix is the same, only Lnow later
        std::ifstream f(argc > 2 ? argv[2] : "../App/Resources/default_project.json"); std::stringstream ss; ss << f.rdbuf();
        Project p; std::string err; p.loadJSON(ss.str(), &err);
        auto song = [&](int mode, int* lat) {   // 0 none, 1 insert (pass) on the kick, 2 send, 3 a silent module
            auto sp = std::make_unique<Seq3>(); Seq3& s = *sp; s.prepare(48000); s.load(p);
            PlugBus bus; PlugRunner run(bus); bus.sr = 48000; s.setPlug(&bus);
            if (mode == 3) { run.load(0, "BLONDA.module({name:'silent',create(){return{process(){}}}})"); R(run, 0, -1, -1, 1.f); }
            else if (mode) { run.load(0, "BLONDA.module({name:'pass',kind:'fx',create(){return{process(a,b,l,r,n){for(let i=0;i<n;i++){l[i]=a[i];r[i]=b[i]}}}}})"); R(run, 0, -1, 0, 1.f, mode == 1); }
            std::vector<float> L(512 * 470), Rr(512 * 470);
            for (int i = 0; i < 48000 / 2; i += 512) { const long long f0 = s.frame(); s.render(&L[i], &Rr[i], 512); bus.clock(f0, 0); bus.callbackEnd(f0, 512, false, 120, 0); run.settle(100); }
            s.play(); std::fill(L.begin(), L.end(), 0.f);
            for (int i = 0; i < (int)L.size(); i += 512) { const long long f0 = s.frame(); s.render(&L[i], &Rr[i], 512); bus.clock(f0, 0); bus.callbackEnd(f0, 512, s.playing(), s.bpmNow(), s.currentStep()); run.settle(100); }
            if (lat) *lat = bus.Lnow.load(); return L; };
        int D = 0; const auto A = song(0, nullptr), B = song(3, &D), C = song(1, nullptr);
        auto match = [&](const std::vector<float>& X, int lag) { double e = 0, q = 0; for (size_t i = 48000; i + lag < X.size() && i < X.size() - 4800; ++i) { const double d = X[i + lag] - A[i]; e += d * d; q += (double)A[i] * A[i]; } return 10 * std::log10(e / (q + 1e-20) + 1e-20); };
        std::printf("      PDC: Lnow %d; a silent module: the mix matches the plain one at lag D %.1f dB (lag 0: %.1f dB)\n", D, match(B, D), match(B, 0));
        expect(D >= 512 && match(B, D) < -60, "PDC: while a module runs, the whole mix is exactly Lnow later (nothing else changes)");
        // an insert that passes the kick on: the kick's hits land where they did, Lnow later (not earlier, not later)
        auto hits = [&](const std::vector<float>& X, int off) { std::vector<long long> h; long long last = -100000; for (size_t i = 24000 + off; i < X.size(); ++i) if (std::fabs(X[i]) > .15f && (long long)i - last > 6000) { h.push_back((long long)i - off); last = (long long)i; } return h; };
        Project keep = p; for (int t = 1; t < kTracks; ++t) p.mute[t] = 1; for (auto& l : p.loops) l.on = false;   // the kick alone
        const auto Ak = song(0, nullptr), Ck = song(1, nullptr); p = keep;
        const auto ha = hits(Ak, 0), hc = hits(Ck, D); int same = 0, n = 0; long long worst = 0;
        for (long long x : ha) { long long b = 1 << 30; for (long long y : hc) b = std::min(b, std::llabs(y - x)); if (b < 2000) { ++n; worst = std::max(worst, b); if (b <= 64) ++same; } }
        std::printf("      PDC: insert(pass) on the kick: %d of %d hits within 64 frames of the plain mix (worst %lld)\n", same, n, worst);
        expect(n >= 4 && same * 10 >= n * 8, "PDC: a module's return lands in time with the rest (no flam; most hits within 64 frames, the bus compressor shapes the onsets differently)");
    }
    {   // 7b. (v516) a bus or the whole mix as the source: send and insert, in time with the rest
        std::ifstream f(argc > 2 ? argv[2] : "../App/Resources/default_project.json"); std::stringstream ss; ss << f.rdbuf();
        Project p; std::string err; p.loadJSON(ss.str(), &err);
        const char* kPass = "BLONDA.module({name:'pass',kind:'fx',create(){return{process(a,b,l,r,n){for(let i=0;i<n;i++){l[i]=a[i];r[i]=b[i]}}}}})";
        const char* kMute = "BLONDA.module({name:'silent',kind:'fx',create(){return{process(){}}}})";
        auto song = [&](const char* code, int src, bool ins, int* lat) {
            auto sp = std::make_unique<Seq3>(); Seq3& s = *sp; s.prepare(48000); s.load(p);
            PlugBus bus; PlugRunner run(bus); bus.sr = 48000; s.setPlug(&bus);
            if (code) { run.load(0, code); R(run, 0, -1, src, 1.f, ins); }
            std::vector<float> L(512 * 470), Rr(512 * 470);
            for (int i = 0; i < 48000 / 2; i += 512) { const long long f0 = s.frame(); s.render(&L[i], &Rr[i], 512); bus.clock(f0, 0); bus.callbackEnd(f0, 512, false, 120, 0); run.settle(100); }
            s.play(); std::fill(L.begin(), L.end(), 0.f);
            for (int i = 0; i < (int)L.size(); i += 512) { const long long f0 = s.frame(); s.render(&L[i], &Rr[i], 512); bus.clock(f0, 0); bus.callbackEnd(f0, 512, s.playing(), s.bpmNow(), s.currentStep()); run.settle(100); }
            if (lat) *lat = bus.Lnow.load(); return L; };
        int D = 0; const auto A = song(nullptr, -1, false, nullptr);
        auto match = [&](const std::vector<float>& X, int lag) { double e = 0, q = 0; for (size_t i = 48000; i + lag < X.size() && i < X.size() - 4800; ++i) { const double d = X[i + lag] - A[i]; e += d * d; q += (double)A[i] * A[i]; } return 10 * std::log10(e / (q + 1e-20) + 1e-20); };
        const auto bi = song(kPass, kPlugTracks + 0, true, &D), mi = song(kPass, kPlugMix, true, nullptr), ms = song(kPass, kPlugMix, false, nullptr), sm = song(kMute, kPlugTracks + 1, true, nullptr), mm = song(kMute, kPlugMix, true, nullptr);
        std::printf("      bus/mix: Lnow %d; drum bus insert(pass) %.1f dB, mix insert(pass) %.1f dB from the plain mix Lnow later\n", D, match(bi, D), match(mi, D));
        { int bl = 0; double bm = 0; for (int l = D - 1200; l <= D + 1200; ++l) { const double m = match(mi, l); if (l == D - 1200 || m < bm) { bm = m; bl = l; } } std::printf("      mix insert best lag %d (%+d) %.1f dB\n", bl, bl - D, bm); }
        expect(D >= 512 && match(bi, D) < -60, "bus: the drum bus as an insert through a module that passes it on sounds exactly as before, Lnow later (in time)");
        expect(match(mi, D) < -60, "mix: the whole mix as an insert through a passing module sounds exactly as before, Lnow later");
        const double ra = rmsDb(A, 48000, A.size() - 4800), rs = rmsDb(ms, 48000 + D, ms.size()), rm = rmsDb(mm, 48000 + D, mm.size()), rsy = rmsDb(sm, 48000 + D, sm.size());
        std::printf("      bus/mix: plain %.2f dB, mix send(pass) %.2f dB, synth bus insert(silent) %.2f dB (%.1f dB off), mix insert(silent) %.2f dB\n", ra, rs, rsy, match(sm, D), rm);
        expect(rs > ra + 1.f, "mix: a send of the whole mix adds the module on top (louder: the mix twice)");
        expect(match(sm, D) > -20 && rsy < ra, "bus: the synth bus as an insert into a silent module takes the synths out of the mix");
        expect(rm < -90, "mix: the whole mix into a silent module as an insert: silence (only the modules are heard)");
    }
    {   // 6. through the Host (as the app): a live key on a track reaches the module, the engine swap keeps the bus
        const std::string pj = readFile(argc > 2 ? argv[2] : "../App/Resources/default_project.json");
        auto h = std::make_unique<Host>(); std::string err; h->load(pj, &err);
        PlugRunner run(h->plugBus());
        run.load(1, "BLONDA.module({name:'keys',create(h){return{noteOn(n,v){h.log('on '+n)},noteOff(n){h.log('off '+n)},process(){}}}})"); R(run, 1, 7, -1, 1.f);
        std::vector<float> L(512), R(512); std::vector<std::string> logs; PlugRunner::Msg m;
        auto cb = [&](int n) { for (int i = 0; i < n; ++i) { h->render(L.data(), R.data(), 512); run.settle(100); while (run.take(m)) if (m.type == "log") logs.push_back(m.text); } };
        cb(20); h->noteOn(7, 64, .8f); cb(10); h->noteOff(7, 64); cb(10);
        h->update(pj, &err); cb(10); h->noteOn(7, 65, .8f); cb(10);
        std::string all; for (auto& x : logs) all += x + ";";
        std::printf("      host: %s\n", all.c_str());
        expect(all.find("on 64;off 64;") != std::string::npos && all.find("on 65;") != std::string::npos, "host: live keys reach the module, also after a project update");
    }
    {   // 8. stress: a real audio thread renders while the UI thread loads, kills, re-routes, plays, stops and swaps projects
        const std::string pj = readFile(argc > 2 ? argv[2] : "../App/Resources/default_project.json");
        const std::string morph = dir.empty() ? std::string(kGainFx) : readFile(dir + "/BLONDA-MORPH.js"), knaster = dir.empty() ? std::string(kSynth) : readFile(dir + "/KNASTER_Sync.js");
        const std::string mods[] = {kSynth, kGainFx, morph, knaster, "BLONDA.module({name:'bad',create(){return{process(){throw new Error('x')}}}})", "BLONDA.module({name:'nan',create(){return{process(a,b,l,r,n){for(let i=0;i<n;i++){l[i]=NaN;r[i]=1e9}}}}})", "syntax error here ((("};
        auto h = std::make_unique<Host>(); std::string err; h->load(pj, &err);
        auto run = std::make_unique<PlugRunner>(h->plugBus()); int midi = 0; run->midiOut = [&](const unsigned char*, int, double) { ++midi; };
        std::atomic<bool> stop{false}; std::atomic<long long> cbs{0}; std::atomic<int> bad{0}; std::atomic<float> peak{0};
        std::thread audio([&] { std::vector<float> L(512), R(512); while (!stop) { h->render(L.data(), R.data(), 512);
            float pk = 0; for (int i = 0; i < 512; ++i) { if (!std::isfinite(L[i]) || !std::isfinite(R[i])) ++bad; pk = std::max(pk, std::fabs(L[i])); } if (pk > peak) peak = pk;
            h->plugBus().clock(h->blockFrame(), 0); ++cbs; std::this_thread::sleep_for(std::chrono::microseconds(3000)); } });
        uint32_t rnd = 12345; auto R01 = [&] { rnd = rnd * 1664525u + 1013904223u; return (rnd >> 8) / 16777216.f; };
        const auto t0 = std::chrono::steady_clock::now(); int ops = 0;
        while (std::chrono::steady_clock::now() - t0 < std::chrono::seconds(8)) {
            const int k = (int)(R01() * 4) % 4, op = (int)(R01() * 9) % 9;
            if (op == 0) run->load(k, mods[(int)(R01() * 7) % 7]);
            else if (op == 1) run->kill(k);
            else if (op == 2) { float sd[kPlugSrc] = {}; for (int t = 0; t < kPlugSrc; ++t) if (R01() < .2f) sd[t] = R01(); run->route(k, (int)(R01() * 24) - 2, R01(), R01() < .4f, sd); }
            else if (op == 3) run->param(k, "cutoff", R01() * 8000);
            else if (op == 4) h->noteOn((int)(R01() * 24), 40 + (int)(R01() * 40), .8f);
            else if (op == 5) h->noteOff((int)(R01() * 24), 40 + (int)(R01() * 40));
            else if (op == 6) h->setPlaying(R01() < .6f);
            else if (op == 7 && R01() < .15f) h->update(pj, &err);
            else { PlugRunner::Msg m; while (run->take(m)) {} }
            ++ops; std::this_thread::sleep_for(std::chrono::milliseconds((int)(R01() * 12)));
        }
        const long long before = cbs; std::this_thread::sleep_for(std::chrono::milliseconds(300)); const bool alive = cbs > before;
        run.reset();   // the worker stops and lets go of every slot while the audio thread still renders
        std::this_thread::sleep_for(std::chrono::milliseconds(100)); stop = true; audio.join();
        std::printf("      stress: %d operations in 8 s, %lld audio callbacks, peak %.2f, %d non-finite samples, %d MIDI messages, Lnow at the end %d\n", ops, (long long)cbs, (double)peak, (int)bad, midi, h->plugBus().Lnow.load());
        expect(alive && bad == 0 && peak < 4.f && !h->plugBus().any.load(), "stress: the engine keeps playing, nothing breaks, the slots are let go at the end");
    }
    {   // 9. export: a module in the offline engine (the app's hooks), the mix has it, in time with the stems
        const std::string pj = readFile(argc > 2 ? argv[2] : "../App/Resources/default_project.json");
        Host live; std::string err; live.load(pj, &err);
        auto exp = [&](bool withPlug, double* secs) {
            ExportJob job; job.json = pj; job.secs = 4; job.tail = false; job.plan = {{"mix", "mix.wav"}, {"trk-kick", "kick.wav"}};
            auto runner = std::make_shared<std::unique_ptr<PlugRunner>>();
            if (withPlug) {
                job.onEngine = [runner](Host& h) { h.plugBus().sr = h.sampleRate; *runner = std::make_unique<PlugRunner>(h.plugBus());
                    (*runner)->load(0, kSynth); float sd[kPlugSrc] = {}; (*runner)->route(0, 0, 1.f, false, sd); (*runner)->param(0, "g", .3); (*runner)->settle(3000); };
                job.afterBlock = [runner] { if (*runner) (*runner)->settle(500); };
            }
            const auto t0 = std::chrono::steady_clock::now(); auto z = exportZip(job, live, 48000, &err);
            *secs = std::chrono::duration<double>(std::chrono::steady_clock::now() - t0).count(); runner->reset(); return z; };
        double t1 = 0, t2 = 0; const auto a = exp(false, &t1), b = exp(true, &t2);
        std::printf("      export: %zu bytes plain (%.2f s), %zu bytes with a synth module on the kick's notes (%.2f s)\n", a.size(), t1, b.size(), t2);
        expect(!a.empty() && !b.empty() && a != b && t2 < 30, "export: a module is in the exported mix (the zip differs), in reasonable time");
    }
    std::puts(ok ? "ALL OK" : "SOME FAILED");
    return ok ? 0 : 1;
}
