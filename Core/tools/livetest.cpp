// Live-note release test: hold a note 0.4 s on the keys track for every engine, check that it sounds while held
// and has faded (< -50 dB relative) shortly after release, like the web keyboard.
#include "blonda/seq3.hpp"
#include <cmath>
#include <memory>
#include <cstdio>
#include <fstream>
#include <sstream>
#include <vector>

int main(int argc, char** argv) {
    std::ifstream f(argc > 1 ? argv[1] : "../App/Resources/default_project.json"); std::stringstream ss; ss << f.rdbuf();
    blonda::Project p; std::string err; if (!p.loadJSON(ss.str(), &err)) { std::puts(err.c_str()); return 2; }
    p.master.echo = 0; p.master.space = 0; p.params[7].echo = 0; p.params[7].space = 0;   // dry, so the tail is the voice itself
    const char* engines[] = {"analog", "acid", "sub", "fm", "pluck", "super", "chip", "sh101", "mini", "bris", "strak"};
    bool ok = true;
    for (const char* e : engines) {
        p.inst[1] = e; auto sp = std::make_unique<blonda::Seq3>(); blonda::Seq3& s = *sp; s.prepare(48000); s.load(p);
        std::vector<float> L(48000 * 6), R(48000 * 6);
        const int on = 128 * 38, off = 128 * 188;   // ~0.1 s .. ~0.5 s (block boundaries)
        for (int i = 0; i < (int)L.size(); i += 128) {
            if (i == on) s.liveNote(7, 57, .85f, true);
            if (i == off) s.liveNote(7, 57, 0, false);
            s.render(&L[i], &R[i], 128);
        }
        auto rms = [&](double a, double b) { double q = 0; int n = 0; for (int i = (int)(a * 48000); i < (int)(b * 48000); ++i, ++n) q += (double)L[i] * L[i] + (double)R[i] * R[i]; return 10 * std::log10(q / n + 1e-20); };
        const std::string en = e; const bool bris = en == "bris", own = en == "super" || en == "strak" || en == "mini" || en == "sh101" || en == "fm" || en == "analog" || en == "pluck" || en == "sub";   // (v504) Pluck and Sub have a release knob of their own now (Pluck rings out at its start value)
        const double held = rms(.2, .5), tail = (bris || own) ? rms(5.4, 5.9) : rms(1.4, 1.9);
        // bris uses its own amp release (aR); (v383) super, Minimoog, SH-101, FM and analog follow their own release knob too — measured later
        const bool good = held > -45 && tail < held - (bris ? 25 : own ? 40 : 50);   // bris: release up to 3 s (amp aR)
        std::printf("%-7s held %6.1f dB  after release %6.1f dB  %s\n", e, held, tail, good ? "ok" : "FAIL");
        ok &= good;
    }
    // (v347) Simple (enkel): a short note stops at release (its own R), a held note sounds past the old 24-step cap
    for (const char* snd : {"orgel", "juno", "s:sinus"}) {
        p.inst[1] = "enkel"; p.enk[1] = snd; auto sp = std::make_unique<blonda::Seq3>(); blonda::Seq3& s = *sp; s.prepare(48000); s.load(p);
        std::vector<float> L(48000 * 8), R(48000 * 8);
        const int on1 = 128 * 38, off1 = 128 * 94, on2 = 128 * 750, off2 = 128 * 2700;   // 0.1–0.25 s; 2.0–7.2 s
        for (int i = 0; i < (int)L.size(); i += 128) {
            if (i == on1 || i == on2) s.liveNote(7, 57, .85f, true);
            if (i == off1 || i == off2) s.liveNote(7, 57, 0, false);
            s.render(&L[i], &R[i], 128);
        }
        auto rms = [&](double a, double b) { double q = 0; int n = 0; for (int i = (int)(a * 48000); i < (int)(b * 48000); ++i, ++n) q += (double)L[i] * L[i] + (double)R[i] * R[i]; return 10 * std::log10(q / std::max(1, n) + 1e-20); };
        const double held = rms(.12, .24), after = rms(1.2, 1.9), late = rms(6.6, 7.1), tail = rms(7.6, 7.95);
        const bool good = held > -45 && after < held - 50 && late > -45 && tail < late - 50;
        std::printf("enkel %-7s short: held %6.1f after %6.1f · long: at 6.6 s %6.1f after %6.1f dB  %s\n", snd, held, after, late, tail, good ? "ok" : "FAIL");
        ok &= good;
    }
    // (v350) a chord played live (three notes on, three off, as the keyboard's chord modes send them): silent after release on every engine
    for (int tr : {6, 7}) for (const char* e : {"analog", "acid", "sub", "fm", "pluck", "super", "chip", "sh101", "mini", "bris", "enkel"}) {
        blonda::Project q = p; q.inst[tr == 6 ? 0 : 1] = e; q.enk[tr == 6 ? 0 : 1] = "orgel"; auto sp = std::make_unique<blonda::Seq3>(); blonda::Seq3& s = *sp; s.prepare(48000); s.load(q);
        std::vector<float> L(48000 * 6), R(48000 * 6);
        for (int i = 0; i < (int)L.size(); i += 128) {
            if (i == 128 * 40) { s.liveNote(tr, 36, .8f, true); s.liveNote(tr, 39, .8f, true); s.liveNote(tr, 43, .8f, true); }
            if (i == 128 * 120) { s.liveNote(tr, 36, 0, false); s.liveNote(tr, 39, 0, false); s.liveNote(tr, 43, 0, false); }
            s.render(&L[i], &R[i], 128);
        }
        auto rms = [&](double a, double b) { double z = 0; int n = 0; for (int i = (int)(a * 48000); i < (int)(b * 48000); ++i, ++n) z += (double)L[i] * L[i] + (double)R[i] * R[i]; return 10 * std::log10(z / std::max(1, n) + 1e-20); };
        const bool br = std::string(e) == "bris"; const double held = rms(.15, .3), tail = rms(5.4, 5.9); const bool good = held > -50 && tail < held - (br ? 25 : 45);   // bris: its own release up to 3 s
        std::printf("chord %d %-7s held %6.1f  after release %6.1f dB  %s\n", tr, e, held, tail, good ? "ok" : "FAIL"); ok &= good;
    }
    {   // (v434) a key held while the project changes (load) or the synth changes engine (adopt): it must not ring on (it did:
        // its note-off went to the new engine)
        for (int mode = 0; mode < 2; ++mode) {
            blonda::Project q = p; q.inst[1] = "bris"; auto sp = std::make_unique<blonda::Seq3>(); blonda::Seq3& s = *sp; s.prepare(48000); s.load(q);
            std::vector<float> L(48000 * 8), R(48000 * 8);
            for (int i = 0; i < (int)L.size(); i += 128) {
                if (i == 128 * 38) s.liveNote(7, 57, .85f, true);
                if (i == 128 * 375) { blonda::Project q2 = q; q2.inst[1] = "analog"; if (mode == 0) s.load(q2); else s.adopt(q2); }   // ~1 s: another project / another engine
                if (i == 128 * 750) s.liveNote(7, 57, 0, false);   // the key let go later
                s.render(&L[i], &R[i], 128);
            }
            auto rms = [&](double a, double b) { double z = 0; int n = 0; for (int i = (int)(a * 48000); i < (int)(b * 48000); ++i, ++n) z += (double)L[i] * L[i] + (double)R[i] * R[i]; return 10 * std::log10(z / n + 1e-20); };
            const double held = rms(.3, .7), tail = rms(7.4, 7.9); const bool good = held > -45 && tail < held - 40;
            std::printf("%s held %.1f dB  tail %.1f dB  %s\n", mode ? "engine change" : "project load ", held, tail, good ? "ok" : "STUCK");
            ok = ok && good;
        }
    }
    std::puts(ok ? "LIVETEST OK" : "LIVETEST FAIL");
    return ok ? 0 : 1;
}
