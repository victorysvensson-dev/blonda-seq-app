// Export in the app (exporter.cpp): a second Host renders the project offline, tapped as the web export taps it.
// Checks: the zip holds the files of the plan (names, CRC, 24-bit stereo WAV of the right length); the mix is the same
// sound as a normal render of the project (from its first step, the 6 ms + lag trimmed); stems are not silent and the
// drum tracks lie in the drum bus; the downbeat sits at the start; it renders faster than real time; cancel stops it.
#include "blonda/exporter.hpp"
#include "blonda/json.hpp"
#include <chrono>
#include <cmath>
#include <cstdio>
#include <cstring>
#include <fstream>
#include <memory>
#include <sstream>

static int fails = 0;
static void expect(bool ok, const char* what) { std::printf("%s %s\n", ok ? "ok  " : "FAIL", what); if (!ok) ++fails; }
using namespace blonda;

struct ZEntry { std::string name; uint32_t crc; std::vector<uint8_t> data; };
static std::vector<ZEntry> unzip(const std::vector<uint8_t>& z) {
    std::vector<ZEntry> out; size_t o = 0; auto u16 = [&](size_t p) { return (uint32_t)z[p] | ((uint32_t)z[p + 1] << 8); };
    auto u32 = [&](size_t p) { return u16(p) | (u16(p + 2) << 16); };
    while (o + 30 <= z.size() && u32(o) == 0x04034b50) { const uint32_t crc = u32(o + 14), sz = u32(o + 18), nl = u16(o + 26), xl = u16(o + 28);
        ZEntry e; e.name.assign((const char*)&z[o + 30], nl); e.crc = crc; e.data.assign(z.begin() + o + 30 + nl + xl, z.begin() + o + 30 + nl + xl + sz); out.push_back(e); o += 30 + nl + xl + sz; }
    return out;
}
static void wavRead(const std::vector<uint8_t>& w, std::vector<float>& l, std::vector<float>& r, int& sr) {
    sr = (int)(w[24] | (w[25] << 8) | (w[26] << 16)); const size_t n = (w.size() - 44) / 6; l.resize(n); r.resize(n);
    for (size_t i = 0; i < n; ++i) for (int c = 0; c < 2; ++c) { const uint8_t* p = &w[44 + i * 6 + c * 3]; int x = p[0] | (p[1] << 8) | (p[2] << 16); if (x & 0x800000) x -= 0x1000000; (c ? r : l)[i] = x / 8388607.f; }
}
static double rms(const std::vector<float>& y, size_t a = 0, size_t b = 0) { if (!b || b > y.size()) b = y.size(); double e = 0; for (size_t i = a; i < b; ++i) e += (double)y[i] * y[i]; return std::sqrt(e / std::max<size_t>(1, b - a)); }

int main(int argc, char** argv) {
    std::ifstream fi(argc > 1 ? argv[1] : "../App/Resources/default_project.json"); std::stringstream ss; ss << fi.rdbuf(); const std::string js = ss.str();
    const float sr = 48000; Host live; live.sampleRate = sr; std::string err; live.load(js, &err);
    json::Value P; json::parse(js, P); const double bpm = P["bpm"].numOr(120), secs = 2 * 240 / bpm + 2;   // two bars + the tail
    ExportJob job; job.json = js; job.secs = secs; job.tail = true;
    job.plan = {{"mix", "proj – mix.wav", false}, {"bus-dr", "stems bussar/proj – buss – trummor.wav", false}, {"bus-sy", "stems bussar/proj – buss – synth.wav", false},
                {"trk-kick", "stems spår/proj – 01 kick.wav", false}, {"trk-snare", "stems spår/proj – 02 snare.wav", false}, {"trk-hat", "stems spår/proj – 04 hat.wav", true},
                {"trk-bass", "stems spår/proj – 07 bass.wav", false}, {"fx", "stems/proj – eko + rymd.wav", false}};
    double lastP = 0; job.progress = [&](double p) { lastP = p; };
    std::vector<std::pair<std::string, int>> shifts;
    const auto t0 = std::chrono::steady_clock::now(); const auto zip = exportZip(job, live, sr, &err, &shifts);
    const double took = std::chrono::duration<double>(std::chrono::steady_clock::now() - t0).count();
    std::printf("     zip %zu bytes, %.2f s to render %.2f s of music (%.1f× real time), progress at %.2f%s\n", zip.size(), took, secs, secs / std::max(1e-6, took), lastP, err.empty() ? "" : (" · " + err).c_str());
#if defined(__SANITIZE_ADDRESS__)
    const bool slowBuild = true;   // ASan runs several times slower: the speed is reported, not required
#else
    const bool slowBuild = false;
#endif
    expect(!zip.empty() && (slowBuild || took < secs), "the export renders, faster than real time");
    const auto files = unzip(zip); bool crcOk = true; for (const auto& f : files) crcOk = crcOk && crc32(f.data.data(), f.data.size()) == f.crc;
    std::printf("     %zu files:", files.size()); for (const auto& f : files) std::printf(" [%s]", f.name.c_str()); std::printf("\n");
    expect(files.size() == 7 && crcOk, "the plan's files (the hidden track left out), every CRC right");
    std::vector<float> L[7], R[7]; int wsr = 0; bool lenOk = true; const size_t want = (size_t)std::llround(secs * sr);
    for (size_t k = 0; k < files.size() && k < 7; ++k) { wavRead(files[k].data, L[k], R[k], wsr); lenOk = lenOk && L[k].size() == want && wsr == 48000; }
    expect(lenOk, "24-bit stereo WAVs at 48 kHz, the length of the music and its tail");
    for (const auto& s : shifts) std::printf("     shift %s %d\n", s.first.c_str(), s.second);
    std::printf("     rms: mix %.4f · drums %.4f · synth %.4f · kick %.4f · snare %.4f · bass %.4f · fx %.5f\n", rms(L[0]), rms(L[1]), rms(L[2]), rms(L[3]), rms(L[4]), rms(L[5]), rms(L[6]));
    expect(rms(L[0]) > .01 && rms(L[1]) > .005 && rms(L[3]) > .002 && rms(L[4]) > .001, "the mix and the stems carry sound");

    {   // the same project rendered the normal way, from play: the export's mix is that sound, from its first step + the shift
        Host h; h.sampleRate = sr; h.load(js, &err); float bl[128], br[128]; h.render(bl, br, 128); Seq3* e = h.offlineEngine(); const long long f0 = e->frame();
        h.setPlaying(true); std::vector<float> y; long long first = -1;
        while ((long long)y.size() < (long long)(want + 9000)) { h.render(bl, br, 128); if (first < 0 && e->playing()) first = e->playStartFrame(); y.insert(y.end(), bl, bl + 128); }
        int sh = 0; for (const auto& s : shifts) if (s.first == "mix") sh = s.second;
        const size_t base = (size_t)(first - f0) + sh; double d = 0, ref = 0; const size_t cmpN = (size_t)std::llround((secs - 2.2) * sr);   // before the tail (the live one keeps playing)
        for (size_t i = 0; i < cmpN; ++i) { const double a = L[0][i], b = std::max(-1.f, std::min(1.f, y[base + i])); d += (a - b) * (a - b); ref += b * b; }
        const double snr = 10 * std::log10(ref / std::max(1e-30, d));
        std::printf("     the mix against a normal render: %.1f dB apart (24-bit rounding is about 140)\n", snr);
        expect(snr > 90, "the export's mix is the sound the engine plays");
    }
    {   // the downbeat at the start: the kick stem's first loud sample within the first 5 ms
        size_t on = 0; while (on < L[3].size() && std::fabs(L[3][on]) < .02) ++on;
        std::printf("     kick stem: first hit at %.2f ms\n", on / 48.0);
        expect(on < 240, "the downbeat sits at the start of the files");
    }
    {   // the meters for the page (Host::meters) sit where the stems are tapped: the loudest kick / drum bus reading = the stem's peak
        Host h; h.sampleRate = sr; h.load(js, &err); float bl[128], br[128]; h.render(bl, br, 128); h.setPlaying(true);
        float tp[kTracks], tr[kTracks], bp[kBuses], brm[kBuses], kMax = 0, dMax = 0, kR = 0, sR = 0; const long long N = (long long)((secs - 2.2) * sr);
        for (long long f = 0; f < N; f += 128) { h.render(bl, br, 128); if ((f / 128) % 12 == 0) { h.meters(tp, tr, bp, brm); kMax = std::max(kMax, tp[0]); dMax = std::max(dMax, bp[0]); kR = std::max(kR, tr[0]); sR = std::max(sR, tr[6]); } }
        float xm[blonda::kExtraMeters]; h.extraMeters(xm); float xs = 0; for (long long f = 0; f < (long long)(sr / 2); f += 128) { h.render(bl, br, 128); float y[blonda::kExtraMeters]; h.extraMeters(y); xs = std::max(xs, y[0]); xm[4] = std::min(xm[4], y[4]); xm[5] = std::min(xm[5], y[5]); }
        std::printf("     extra: Starter chain peak %.4f · Stämmor %.4f · glue GR %.2f dB · limiter GR %.2f dB · multiband %.2f %.2f %.2f\n", xs, xm[2], xm[4], xm[5], xm[6], xm[7], xm[8]);
        bool fin = true; for (float v : xm) fin = fin && std::isfinite(v);
        expect(fin && xm[4] <= 0 && xm[5] <= 0 && xm[6] <= 0, "the extra meters: the Starter's and Stämmor's levels and the compressors' reduction, in the web's units");
        float kS = 0, dS = 0; for (size_t i = 0; i < L[3].size() * 2 / 3; ++i) { kS = std::max({kS, std::fabs(L[3][i]), std::fabs(R[3][i])}); dS = std::max({dS, std::fabs(L[1][i]), std::fabs(R[1][i])}); }
        std::printf("     meters: kick peak %.4f (stem %.4f) · drum bus %.4f (stem %.4f) · kick rms %.4f · bass rms %.4f\n", kMax, kS, dMax, dS, kR, sR);
        expect(std::fabs(20 * std::log10(kMax / kS)) < .3 && (dS < .999f ? std::fabs(20 * std::log10(dMax / dS)) < .3 : dMax >= .999f) && kR > .01 && sR > .002,   /* a 24-bit file stops at 1.0, the bus does not */
           "the meters read the tracks and buses where the stems are tapped");
    }
    {   // v345: Orbit's own bus as a stem (bus-or); the drum bus stem no longer carries it
        json::Value Q = P; json::Value m = json::Value::array(); for (int i = 0; i < kTracks; ++i) m.arr.push_back(json::Value::number(1)); Q.at("mute") = m;
        json::Value o; json::parse(R"({"r":[{"s":[2,0,0,0,1,0,0,0,2,0,0,0,1,0,0,0],"l":16},{"s":[],"l":16},{"s":[],"l":16},{"s":[],"l":16},{"s":[],"l":16},{"s":[],"l":16},{"s":[],"l":16},{"s":[],"l":16}],"lc":20,"lv":1,"mu":0})", o); Q.at("orb") = o;
        ExportJob j3; j3.json = json::dump(Q); j3.secs = 2; j3.plan = {{"bus-or", "o.wav", false}, {"bus-dr", "d.wav", false}};
        const auto z3 = exportZip(j3, live, sr, &err); const auto f3 = unzip(z3); std::vector<float> oL, oR, dL, dR; int w3 = 0;
        if (f3.size() == 2) { wavRead(f3[0].data, oL, oR, w3); wavRead(f3[1].data, dL, dR, w3); }
        std::printf("     orbit bus stem rms %.4f · drum bus stem rms %.6f\n", rms(oL), rms(dL));
        expect(f3.size() == 2 && rms(oL) > .01 && rms(dL) < 1e-5, "Orbit's bus is its own stem");
    }
    {   // v346: Orbit's bus pumps like the loops' (follow kick): its stem (after the pump) is quieter with the pump on
        auto stem = [&](double amt) { json::Value Q = P; json::Value o; json::parse(R"({"r":[{"s":[],"l":16},{"s":[],"l":16},{"s":[],"l":16},{"s":[1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1],"l":16},{"s":[],"l":16},{"s":[],"l":16},{"s":[],"l":16},{"s":[],"l":16}],"lc":20,"lv":1,"mu":0})", o); Q.at("orb") = o;
            json::Value b; json::parse("{\"or\":{\"pump\":{\"src\":\"kick\",\"amt\":" + std::to_string(amt) + "}}}", b); Q.at("bus") = b;
            ExportJob j; j.json = json::dump(Q); j.secs = 3; j.plan = {{"bus-or", "o.wav", false}}; const auto f = unzip(exportZip(j, live, sr, &err)); std::vector<float> l, r; int w = 0; if (f.size() == 1) wavRead(f[0].data, l, r, w); return rms(l); };
        const double a0 = stem(0), a8 = stem(.8);
        std::printf("     orbit bus rms: no pump %.4f · pump .8 %.4f (%.1f dB)\n", a0, a8, 20 * std::log10(a8 / std::max(1e-9, a0)));
        expect(a0 > .005 && 20 * std::log10(a8 / a0) < -1, "the orbit bus pumps with the kick");
    }
    {   // v457: the package – files the page made (MIDI, project, README) go in the zip as they are; Stämmor's own bus is a stem
        json::Value Q = P; json::Value M = json::Value::object();
        M.at("on") = json::Value::number(1); M.at("lv") = json::Value::number(.8);
        json::Value vs = json::Value::array(); for (int c = 0; c < 2; ++c) { json::Value ch = json::Value::array(); for (int n : {57 + c * 5, 60 + c * 5, 64 + c * 5}) ch.arr.push_back(json::Value::number(n)); vs.arr.push_back(ch); }
        M.at("vs") = vs; json::Value snd = json::Value::object(); json::Value t = json::Value::array(), g = json::Value::array();
        for (const char* w : {"sawtooth", "triangle", "sine"}) t.arr.push_back(json::Value::string_(w)); for (double x : {.5, .3, .2}) g.arr.push_back(json::Value::number(x));
        snd.at("t") = t; snd.at("g") = g; M.at("snd") = snd; Q.at("_stm") = M;
        ExportJob j; j.json = json::dump(Q); j.secs = 3; ExportItem fi; fi.k = "file"; fi.file = "pkg/midi/proj.mid"; fi.data = std::string("MThd\0\x01\xffbytes", 12);
        j.plan = {{"stm", "pkg/stems/proj – chords.wav", false}, {"bus-sy", "pkg/stems/proj – synths.wav", false}, fi};
        const auto f = unzip(exportZip(j, live, sr, &err)); std::vector<float> l, r; int w = 0; double stmR = 0;
        size_t on = 0; if (f.size() == 2 + 1) { wavRead(f[0].data, l, r, w); stmR = rms(l); while (on < l.size() && std::fabs(l[on]) < 1e-4f) ++on; }
        const bool fileOk = f.size() == 3 && f[2].name == "pkg/midi/proj.mid" && std::string(f[2].data.begin(), f[2].data.end()) == fi.data && crc32(f[2].data.data(), f[2].data.size()) == f[2].crc;
        std::printf("     package: %zu files · Stämmor stem rms %.4f, starts at %.2f ms · extra file %s\n", f.size(), stmR, on / 48.0, fileOk ? "byte for byte" : "WRONG");
        expect(fileOk, "the page's own files (MIDI, project, README) are in the zip byte for byte");
        expect(stmR > .001 && on < 240, "Stämmor's own bus is its own stem (it is in no bus stem), lined up with bar 1");
        // the group stems add up to the mix before the master chain: the bus taps + Stämmor + fx against the engine's own bus, same render
        {   Host h; h.sampleRate = sr; h.load(j.json, &err); float bl[128], br[128]; h.render(bl, br, 128); Seq3* e = h.offlineEngine();
            TapSink tp; std::vector<float> bus; e->setTaps(&tp); e->dbgBus = &bus; h.setPlaying(true);
            for (int f = 0; f < (int)(2.5 * sr); f += 128) h.render(bl, br, 128);
            e->setTaps(nullptr); e->dbgBus = nullptr;
            double d = 0, ref = 0; const size_t n = std::min(bus.size() / 2, tp.fx[0].size());
            for (size_t q = 0; q < n; ++q) for (int c = 0; c < 2; ++c) { double y = tp.fx[c][q] + tp.stm[c][q]; for (int b = 0; b < kBuses; ++b) y += tp.bus[b][c][q]; const double x = bus[2 * q + c]; d += (x - y) * (x - y); ref += x * x; }
            const double snr = 10 * std::log10(ref / std::max(1e-30, d));
            std::printf("     the group stems' sum against the bus before the master: %.1f dB apart (%zu frames)\n", snr, n);
            expect(n > 0 && ref > 0 && snr > 100, "the group stems (buses, Stämmor, fx returns) add up to the mix before the master");
        }
    }
    {   // cancel
        ExportJob j2; j2.json = js; j2.secs = 60; j2.plan = job.plan; j2.progress = [&](double p) { if (p > .05) j2.cancel = true; };
        const auto z2 = exportZip(j2, live, sr, &err); expect(z2.empty(), "cancel stops the export");
    }
    std::puts(fails ? "EXPTEST FAIL" : "EXPTEST OK");
    return fails ? 1 : 0;
}
