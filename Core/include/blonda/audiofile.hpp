// BLONDA – reads an audio file the user owns (WAV: PCM 8/16/24/32, float 32/64; FLAC) into float channels (v442).
// Not real-time code. Used by BLONDA WAVE for samples, multisamples, noise and impulse responses.
#pragma once
#include "blonda/flac.hpp"
#include <cstdint>
#include <cstring>
#include <string>
#include <vector>

namespace blonda { namespace audiofile {

inline bool decodeWav(const std::string& b, std::vector<std::vector<float>>& out, int& rate) {
    if (b.size() < 44 || b.compare(0, 4, "RIFF") != 0 || b.compare(8, 4, "WAVE") != 0) return false;
    int fmt = 1, ch = 1, bits = 16; rate = 44100; size_t pos = 12; const char* data = nullptr; size_t dlen = 0;
    auto u32 = [&](size_t i) { return (uint32_t)(uint8_t)b[i] | (uint32_t)(uint8_t)b[i + 1] << 8 | (uint32_t)(uint8_t)b[i + 2] << 16 | (uint32_t)(uint8_t)b[i + 3] << 24; };
    auto u16 = [&](size_t i) { return (int)((uint8_t)b[i] | (uint8_t)b[i + 1] << 8); };
    while (pos + 8 <= b.size()) {
        const std::string id = b.substr(pos, 4); const size_t sz = u32(pos + 4), body = pos + 8;
        if (body + sz > b.size()) { if (id == "data") { data = b.data() + body; dlen = b.size() - body; } break; }
        if (id == "fmt ") { fmt = u16(body); ch = u16(body + 2) < 1 ? 1 : u16(body + 2); rate = (int)u32(body + 4); bits = u16(body + 14); if (fmt == 0xFFFE && sz >= 26) fmt = u16(body + 24); }
        else if (id == "data") { data = b.data() + body; dlen = sz; }
        pos = body + sz + (sz & 1);
    }
    if (!data || ch > 8) return false;
    const int bps = bits / 8; if (bps < 1) return false; const size_t n = dlen / (size_t)(bps * ch);
    out.assign(ch, std::vector<float>(n, 0.f));
    for (size_t i = 0; i < n; ++i) for (int c = 0; c < ch; ++c) {
        const char* q = data + (i * ch + c) * bps; float v = 0;
        if (fmt == 3 && bits == 32) std::memcpy(&v, q, 4);
        else if (fmt == 3 && bits == 64) { double d; std::memcpy(&d, q, 8); v = (float)d; }
        else if (bits == 16) v = (int16_t)((uint8_t)q[0] | (uint8_t)q[1] << 8) / 32768.f;
        else if (bits == 24) { int32_t x = (uint8_t)q[0] | (uint8_t)q[1] << 8 | (int8_t)q[2] << 16; v = x / 8388608.f; }
        else if (bits == 32) { int32_t x; std::memcpy(&x, q, 4); v = x / 2147483648.f; }
        else if (bits == 8) v = ((uint8_t)q[0] - 128) / 128.f;
        out[c][i] = v;
    }
    return n > 0;
}

inline bool decode(const std::string& bytes, std::vector<std::vector<float>>& out, int& rate) {
    if (bytes.compare(0, 4, "fLaC") == 0) return flac::decode(bytes, out, rate);
    return decodeWav(bytes, out, rate);
}

}} // namespace blonda::audiofile
