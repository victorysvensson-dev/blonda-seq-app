#include "blonda/exporter.hpp"
#include "blonda/json.hpp"
#include <algorithm>
#include <cmath>
#include <cstring>
#include <ctime>
#include <memory>

namespace blonda {

std::vector<uint8_t> wav24(const std::vector<float>& l, const std::vector<float>& r, int sr) {   // 152 wav24
    const uint32_t n = (uint32_t)l.size(); std::vector<uint8_t> b(44 + (size_t)n * 6);
    auto u32 = [&](size_t o, uint32_t v) { for (int i = 0; i < 4; ++i) b[o + i] = (uint8_t)(v >> (8 * i)); };
    auto u16 = [&](size_t o, uint16_t v) { b[o] = (uint8_t)v; b[o + 1] = (uint8_t)(v >> 8); };
    std::memcpy(&b[0], "RIFF", 4); u32(4, 36 + n * 6); std::memcpy(&b[8], "WAVEfmt ", 8); u32(16, 16); u16(20, 1); u16(22, 2); u32(24, (uint32_t)sr);
    u32(28, (uint32_t)sr * 6); u16(32, 6); u16(34, 24); std::memcpy(&b[36], "data", 4); u32(40, n * 6);
    size_t o = 44;
    for (uint32_t i = 0; i < n; ++i) for (const auto* c : {&l, &r}) {
        const float v = i < c->size() ? (*c)[i] : 0.f; const int x = (int)std::lround(std::max(-1.f, std::min(1.f, v)) * 8388607.0);
        b[o] = (uint8_t)(x & 255); b[o + 1] = (uint8_t)((x >> 8) & 255); b[o + 2] = (uint8_t)((x >> 16) & 255); o += 3; }
    return b;
}

uint32_t crc32(const uint8_t* p, size_t n) {
    static uint32_t T[256]; static bool init = false;
    if (!init) { for (uint32_t k = 0; k < 256; ++k) { uint32_t c = k; for (int j = 0; j < 8; ++j) c = (c & 1) ? 0xEDB88320u ^ (c >> 1) : c >> 1; T[k] = c; } init = true; }
    uint32_t c = 0xFFFFFFFFu; for (size_t i = 0; i < n; ++i) c = T[(c ^ p[i]) & 255] ^ (c >> 8); return c ^ 0xFFFFFFFFu;
}

std::vector<uint8_t> zipStore(const std::vector<ExportFile>& files) {   // 152 zipStore: stored, UTF-8 names (flag 0x0800)
    std::vector<uint8_t> out, cen; std::time_t now = std::time(nullptr); std::tm t{}; localtime_r(&now, &t);
    const uint16_t dt = (uint16_t)((t.tm_hour << 11) | (t.tm_min << 5) | (t.tm_sec >> 1)), dd = (uint16_t)(((t.tm_year + 1900 - 1980) << 9) | ((t.tm_mon + 1) << 5) | t.tm_mday);
    auto p16 = [](std::vector<uint8_t>& v, uint16_t x) { v.push_back((uint8_t)x); v.push_back((uint8_t)(x >> 8)); };
    auto p32 = [](std::vector<uint8_t>& v, uint32_t x) { for (int i = 0; i < 4; ++i) v.push_back((uint8_t)(x >> (8 * i))); };
    for (const auto& f : files) {
        const uint32_t crc = crc32(f.data.data(), f.data.size()), sz = (uint32_t)f.data.size(), off = (uint32_t)out.size(); const uint16_t nl = (uint16_t)f.name.size();
        p32(out, 0x04034b50); p16(out, 20); p16(out, 0x0800); p16(out, 0); p16(out, dt); p16(out, dd); p32(out, crc); p32(out, sz); p32(out, sz); p16(out, nl); p16(out, 0);
        out.insert(out.end(), f.name.begin(), f.name.end()); out.insert(out.end(), f.data.begin(), f.data.end());
        p32(cen, 0x02014b50); p16(cen, 20); p16(cen, 20); p16(cen, 0x0800); p16(cen, 0); p16(cen, dt); p16(cen, dd); p32(cen, crc); p32(cen, sz); p32(cen, sz);
        p16(cen, nl); p16(cen, 0); p16(cen, 0); p16(cen, 0); p16(cen, 0); p32(cen, 0); p32(cen, off); cen.insert(cen.end(), f.name.begin(), f.name.end());
    }
    const uint32_t cOff = (uint32_t)out.size(), cSz = (uint32_t)cen.size(); out.insert(out.end(), cen.begin(), cen.end());
    p32(out, 0x06054b50); p16(out, 0); p16(out, 0); p16(out, (uint16_t)files.size()); p16(out, (uint16_t)files.size()); p32(out, cSz); p32(out, cOff); p16(out, 0);
    return out;
}

int lagOf(const std::vector<float>& ref, const std::vector<float>& x, int sr) {   // 152 lagOf: envelope cross-correlation, then sample by sample
    const int N = (int)std::min({ref.size(), x.size(), (size_t)std::lround(sr * 1.6)}), D = 8, M = N / D, maxL = (int)std::lround(sr * .06 / D);
    if (M <= 0) return 0;
    auto env = [&](const std::vector<float>& a) { std::vector<float> o(M); for (int i = 0; i < M; ++i) { float q = 0; for (int j = 0; j < D; ++j) q += std::fabs(a[i * D + j]); o[i] = q; } return o; };
    const auto er = env(ref), ex = env(x); int best = 0; double bv = -1;
    for (int L = 0; L <= maxL; ++L) { double c = 0; for (int i = 0; i + L < M; ++i) c += (double)er[i] * ex[i + L]; if (c > bv) { bv = c; best = L; } }
    int fb = best * D; double fv = -1e30;
    for (int L = std::max(0, best * D - D); L <= best * D + D; ++L) { double c = 0; for (int i = 0; i + L < N; i += 2) c += (double)ref[i] * x[i + L]; if (c > fv) { fv = c; fb = L; } }
    return fb;
}

std::unique_ptr<Host> exportPrepare(const ExportJob& job, const Host& live, float sr, std::string* err) {
    // the project as it plays, the song switched on when the export asks for it (web: S.song = true while it records)
    json::Value P; if (!json::parse(job.json, P)) { if (err) *err = "bad project"; return nullptr; }
    if (job.song) P.at("song") = json::Value::number(1);
    auto h = std::make_unique<Host>(); h->sampleRate = sr;
    live.forEachSample([&](const std::string& id, const SampleData& d) { h->addSample(id, d.L.data(), d.R.data(), d.frames); });
    for (int k = 0; k < kMel; ++k) if (auto w = live.waveClone(k, sr)) h->setWave(k, std::move(w));   // the Serum presets too (else Wave tracks are silent in the export)
    if (!h->load(json::dump(P), err)) return nullptr;
    return h;
}
std::vector<uint8_t> exportZip(ExportJob& job, const Host& live, float sr, std::string* err, std::vector<std::pair<std::string, int>>* shifts) {
    auto h = exportPrepare(job, live, sr, err); if (!h) return {};
    auto z = exportRun(job, *h, sr, err, shifts); h->shutdown(); return z;
}
std::vector<uint8_t> exportRun(ExportJob& job, Host& hh, float sr, std::string* err, std::vector<std::pair<std::string, int>>* shifts) {
    Host* h = &hh; std::vector<float> bl(128), br(128);
    h->render(bl.data(), br.data(), 128);   // the engine arrives (Swap)
    Seq3* e = h->offlineEngine(); if (!e) { if (err) *err = "no engine"; return {}; }
    if (job.onEngine) job.onEngine(*h);   // (v513) PLUG modules join the offline engine
    TapSink taps; std::vector<float> mixL, mixR; e->setTaps(&taps);
    const long long f0 = e->frame();   // tap index 0 = this engine frame (the mix the same)
    const int isr = (int)std::lround(sr);
    const long long len = (long long)std::llround(job.secs * sr);
    h->setPlaying(true);
    long long first = -1, need = (long long)std::lround(sr), musicEnd = 0, done = 0; bool stopped = false;
    while (done < need) {
        if (job.cancel.load()) { e->setTaps(nullptr); return {}; }
        if (first < 0 && e->playing()) {   // the first step's frame, once play() has run (after any run-up)
            first = e->playStartFrame(); need = (first - f0) + len + 4096 + (long long)std::lround(.03 * sr);
            musicEnd = (first - f0) + (long long)std::llround((job.secs - (job.tail ? 2 : 0)) * sr); }
        if (first >= 0 && !stopped && job.tail && done >= musicEnd - (long long)std::lround(.05 * sr)) { stopped = true; h->setPlaying(false); }   // the tail: stop the sequencer, let echo and space ring out
        const int n = (int)std::min<long long>(128, need - done); h->render(bl.data(), br.data(), n); if (job.afterBlock) job.afterBlock();
        mixL.insert(mixL.end(), bl.begin(), bl.begin() + n); mixR.insert(mixR.end(), br.begin(), br.begin() + n); done += n;
        if (job.progress && first >= 0 && (done & 0x3FFF) < 128) job.progress((double)done / need);
    }
    if (first < 0) { e->setTaps(nullptr); if (err) *err = "did not start"; return {}; }
    e->setTaps(nullptr);
    // everything from the first step on (web: armed at startT)
    const size_t s0 = (size_t)std::max<long long>(0, first - f0);
    auto from = [&](const std::vector<float>& v) { return s0 < v.size() ? std::vector<float>(v.begin() + s0, v.end()) : std::vector<float>(); };
    struct Rec { const ExportItem* it; std::vector<float> l, r; int ti = -1; };
    std::vector<Rec> recs;
    for (const auto& it : job.plan) {
        Rec R; R.it = &it;
        if (it.k == "mix") { R.l = from(mixL); R.r = from(mixR); }
        else if (it.k == "fx") { R.l = from(taps.fx[0]); R.r = from(taps.fx[1]); }
        else if (it.k == "stm") { R.l = from(taps.stm[0]); R.r = from(taps.stm[1]); }
        else if (it.k.rfind("bus-", 0) == 0) { const std::string b = it.k.substr(4); const int bi = b == "dr" ? 0 : b == "sy" ? 1 : b == "lp" ? 2 : b == "or" ? 3 : -1; if (bi < 0) continue; R.l = from(taps.bus[bi][0]); R.r = from(taps.bus[bi][1]); }
        else if (it.k.rfind("trk-", 0) == 0) { const std::string id = it.k.substr(4); for (int i = 0; i < kTracks; ++i) if (id == trackIdOf(i)) R.ti = i; if (R.ti < 0) continue; R.l = from(taps.trk[R.ti][0]); R.r = from(taps.trk[R.ti][1]); }
        else continue;
        recs.push_back(std::move(R));
    }
    // line up as the web does: the compressors' 6 ms off every file; a bus or the mix matched to the sum of its tracks
    const int L0 = (int)std::lround(.006 * sr);
    auto mono = [](const Rec& r) { std::vector<float> m(r.l.size()); for (size_t i = 0; i < m.size(); ++i) m[i] = r.l[i] + r.r[i]; return m; };
    auto isMelT = [](int i) { return (i >= 6 && i <= 9) || i >= 20; };
    std::vector<ExportFile> files;
    for (const auto& R : recs) {
        int sh = L0;
        const std::string& k = R.it->k;
        if (k == "mix" || k.rfind("bus-", 0) == 0) {
            std::vector<const Rec*> ids;
            for (const auto& T : recs) if (T.ti >= 0 && (k == "mix" || (k == "bus-dr" && !isMelT(T.ti)) || (k == "bus-sy" && isMelT(T.ti)))) ids.push_back(&T);
            if (!ids.empty()) { size_t n = SIZE_MAX; for (auto* T : ids) n = std::min(n, T->l.size()); std::vector<float> ref(n, 0.f);
                for (auto* T : ids) for (size_t j = 0; j < n; ++j) ref[j] += T->l[j] + T->r[j];
                sh = L0 + lagOf(ref, mono(R), isr); }
            else sh = L0 + (int)std::lround(.006 * sr);
        }
        if (shifts) shifts->push_back({k, sh});
        if (R.it->hide) continue;
        std::vector<float> l((size_t)len, 0.f), r((size_t)len, 0.f);
        for (long long j = 0; j < len && sh + j < (long long)R.l.size(); ++j) { l[(size_t)j] = R.l[(size_t)(sh + j)]; r[(size_t)j] = R.r[(size_t)(sh + j)]; }
        files.push_back({R.it->file, wav24(l, r, isr)});
    }
    for (const auto& it : job.plan) if (it.k == "file") files.push_back({it.file, std::vector<uint8_t>(it.data.begin(), it.data.end())});   // (v457) MIDI, the project, README
    if (job.progress) job.progress(1);
    return zipStore(files);
}

}  // namespace blonda
