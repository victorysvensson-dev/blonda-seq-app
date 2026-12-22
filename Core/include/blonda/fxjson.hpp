// BLONDA fx – one rack effect from the project's JSON (S.master.rack[i], S.tfx[id].rack[i]), shared by the engine and the A/B tool.
// (v534) a split's lanes ("lanes": three arrays of effects) are read the same way, filtered as the page does (fxLaneOk, at most four).
#pragma once
#include "bfx.hpp"
#include "json.hpp"

namespace blonda {

inline bool fxEntryOf(const json::Value& e, FxEntry& f) {
    f = FxEntry{}; f.type = fxTypeOf(e["t"].strOr("")); if (f.type < 0) return false; f.id = e["id"].strOr(""); f.on = e["on"].numOr(1) != 0;
    if (e["p"].type == json::Value::Object) for (const auto& kv : e["p"].obj) { const int k = fxKeyOf(kv.first); if (k >= 0 && kv.second.type == json::Value::Number) { f.p[k] = (float)kv.second.num; f.has[k] = true; } }
    if (f.type == FxSplit && e["lanes"].type == json::Value::Array)
        for (int j = 0; j < 3 && j < (int)e["lanes"].arr.size(); ++j) { const auto& L = e["lanes"].arr[j]; if (L.type != json::Value::Array) continue;
            for (const auto& x : L.arr) { if (f.lanes[j].size() >= 4) break; FxEntry s; if (fxEntryOf(x, s) && fxLaneOk(s.type)) f.lanes[j].push_back(std::move(s)); } }
    return true;
}
/// what a rack holds, for knowing when it must be made anew (ids and types, the lanes' too)
inline void fxSig(const FxEntry& e, std::string& sig) {
    sig += e.id; sig += ':'; sig += std::to_string(e.type);
    if (e.type == FxSplit) { sig += '['; for (int j = 0; j < 3; ++j) { for (const auto& s : e.lanes[j]) fxSig(s, sig); sig += '|'; } sig += ']'; }
    sig += ',';
}

}  // namespace blonda
