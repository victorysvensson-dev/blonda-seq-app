// BLONDA – a small FLAC decoder (v442) for the user's own Serum 2 sample, multisample and impulse files (most of them
// are .flac). Decodes a whole file into float channels: STREAMINFO, frames with constant / verbatim / fixed / LPC
// subframes, Rice-coded residuals (incl. escape partitions), independent / left-side / right-side / mid-side stereo,
// 8–32 bit. CRCs are not checked (a broken file stops at the bad frame and keeps what was decoded). Not real-time code.
#pragma once
#include <cstdint>
#include <string>
#include <vector>

namespace blonda { namespace flac {

struct Bits {
    const uint8_t* p; size_t n, pos = 0;   // pos in bits
    bool ok = true;
    uint32_t get(int k) {   // k <= 32
        uint64_t v = 0;
        for (int i = 0; i < k; ++i) { const size_t by = pos >> 3; if (by >= n) { ok = false; return 0; } v = (v << 1) | ((p[by] >> (7 - (pos & 7))) & 1); ++pos; }
        return (uint32_t)v;
    }
    int32_t sget(int k) { if (k == 0) return 0; const uint32_t v = get(k); return (int32_t)(v << (32 - k)) >> (32 - k); }
    uint32_t unary() { uint32_t c = 0; while (ok && get(1) == 0) ++c; return c; }
    void align() { pos = (pos + 7) & ~(size_t)7; }
};

inline bool decode(const std::string& file, std::vector<std::vector<float>>& out, int& rate) {
    const uint8_t* d = (const uint8_t*)file.data(); const size_t N = file.size();
    if (N < 42 || file.compare(0, 4, "fLaC") != 0) return false;
    size_t at = 4; int channels = 0, bps = 0; uint64_t total = 0; rate = 44100;
    for (;;) {   // metadata
        if (at + 4 > N) return false;
        const bool last = d[at] & 0x80; const int type = d[at] & 0x7f; const size_t len = (size_t)d[at + 1] << 16 | (size_t)d[at + 2] << 8 | d[at + 3]; at += 4;
        if (type == 0 && len >= 18) { Bits b{d + at, len}; b.get(16); b.get(16); b.get(24); b.get(24); rate = (int)b.get(20); channels = (int)b.get(3) + 1; bps = (int)b.get(5) + 1; total = (uint64_t)b.get(4) << 32 | b.get(32); }
        at += len; if (last) break;
    }
    if (channels < 1 || bps < 4) return false;
    out.assign(channels, {}); if (total > 0 && total < 200000000ull) for (auto& c : out) c.reserve((size_t)total);
    const float scale = 1.f / (float)(1u << (bps - 1));
    std::vector<int64_t> ch[8]; std::vector<int32_t> res;
    Bits b{d + at, N - at};
    while (b.ok) {
        b.align(); const size_t start = b.pos;
        // find the sync code (14 bits 11111111111110)
        if ((b.pos >> 3) + 2 > b.n) break;
        if (!(b.p[b.pos >> 3] == 0xFF && (b.p[(b.pos >> 3) + 1] & 0xFC) == 0xF8)) { b.pos += 8; continue; }
        b.get(15); b.get(1);
        const int bsCode = (int)b.get(4), srCode = (int)b.get(4), ca = (int)b.get(4), ssCode = (int)b.get(3); b.get(1);
        { uint32_t x = b.get(8); int more = 0; if (x >= 0xC0) { while (x & (0x80 >> (more + 1))) ++more; } for (int i = 0; i < more; ++i) b.get(8); }   // frame / sample number (UTF-8 style)
        int bs = 0;
        if (bsCode == 1) bs = 192; else if (bsCode >= 2 && bsCode <= 5) bs = 576 << (bsCode - 2); else if (bsCode == 6) bs = (int)b.get(8) + 1; else if (bsCode == 7) bs = (int)b.get(16) + 1; else if (bsCode >= 8) bs = 256 << (bsCode - 8);
        if (srCode == 12) b.get(8); else if (srCode == 13 || srCode == 14) b.get(16);
        static const int ssTab[8] = {0, 8, 12, 0, 16, 20, 24, 32}; const int fbps = ssCode ? ssTab[ssCode] : bps;
        b.get(8);   // CRC-8
        const int nch = ca < 8 ? ca + 1 : 2;
        if (bs <= 0 || fbps <= 0 || nch > 8 || nch != channels) { b.pos = start + 8; continue; }
        bool good = true;
        for (int c = 0; c < nch && good; ++c) {
            int sbps = fbps; if ((ca == 8 && c == 1) || (ca == 9 && c == 0) || (ca == 10 && c == 1)) ++sbps;   // the side channel has one more bit
            std::vector<int64_t>& s = ch[c]; s.assign(bs, 0);
            b.get(1); const int type = (int)b.get(6); int wasted = 0; if (b.get(1)) wasted = (int)b.unary() + 1; sbps -= wasted;
            if (type == 0) { const int64_t v = b.sget(sbps); for (int i = 0; i < bs; ++i) s[i] = v; }
            else if (type == 1) { for (int i = 0; i < bs; ++i) s[i] = b.sget(sbps); }
            else if ((type & 0x38) == 0x08 || (type & 0x20)) {
                const bool lpc = type & 0x20; const int order = lpc ? (type & 0x1f) + 1 : (type & 7);
                if (order > bs || (!lpc && order > 4)) { good = false; break; }
                for (int i = 0; i < order; ++i) s[i] = b.sget(sbps);
                int prec = 0, shift = 0; int32_t coef[32] = {};
                if (lpc) { prec = (int)b.get(4) + 1; shift = b.sget(5); for (int i = 0; i < order; ++i) coef[i] = b.sget(prec); if (shift < 0) shift = 0; }
                // residual
                const int method = (int)b.get(2); const int porder = (int)b.get(4), parts = 1 << porder; const int pbits = method == 0 ? 4 : 5, esc = method == 0 ? 15 : 31;
                res.assign(bs, 0); int idx = order;
                for (int pt = 0; pt < parts && good; ++pt) {
                    const int cnt = (bs >> porder) - (pt == 0 ? order : 0); if (cnt < 0) { good = false; break; }
                    const int k = (int)b.get(pbits);
                    if (k == esc) { const int raw = (int)b.get(5); for (int i = 0; i < cnt; ++i) res[idx++] = b.sget(raw); }
                    else for (int i = 0; i < cnt; ++i) { const uint32_t q = b.unary(); const uint32_t r = k ? b.get(k) : 0; const uint32_t u = (q << k) | r; res[idx++] = (int32_t)(u >> 1) ^ -(int32_t)(u & 1); }
                }
                if (!b.ok) { good = false; break; }
                if (lpc) for (int i = order; i < bs; ++i) { int64_t sum = 0; for (int j = 0; j < order; ++j) sum += (int64_t)coef[j] * s[i - 1 - j]; s[i] = res[i] + (sum >> shift); }
                else for (int i = order; i < bs; ++i) {
                    switch (order) { case 0: s[i] = res[i]; break; case 1: s[i] = res[i] + s[i - 1]; break; case 2: s[i] = res[i] + 2 * s[i - 1] - s[i - 2]; break;
                                     case 3: s[i] = res[i] + 3 * s[i - 1] - 3 * s[i - 2] + s[i - 3]; break; default: s[i] = res[i] + 4 * s[i - 1] - 6 * s[i - 2] + 4 * s[i - 3] - s[i - 4]; break; } }
            } else { good = false; break; }
            if (wasted) for (auto& v : s) v <<= wasted;
        }
        if (!good || !b.ok) break;
        if (ca == 8) for (int i = 0; i < bs; ++i) ch[1][i] = ch[0][i] - ch[1][i];
        else if (ca == 9) for (int i = 0; i < bs; ++i) ch[0][i] = ch[1][i] + ch[0][i];
        else if (ca == 10) for (int i = 0; i < bs; ++i) { int64_t mid = ch[0][i] << 1 | (ch[1][i] & 1); const int64_t side = ch[1][i]; ch[0][i] = (mid + side) >> 1; ch[1][i] = (mid - side) >> 1; }
        const float sc = fbps == bps ? scale : 1.f / (float)(1u << (fbps - 1));
        for (int c = 0; c < nch; ++c) for (int i = 0; i < bs; ++i) out[c].push_back((float)ch[c][i] * sc);
        b.align(); b.get(16);   // CRC-16
        if (total && out[0].size() >= total) break;
    }
    if (total && out[0].size() > total) for (auto& c : out) c.resize((size_t)total);
    return !out.empty() && !out[0].empty();
}

}} // namespace blonda::flac
