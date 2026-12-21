// BLONDA PLUG in the app's engine (v511): PlugRunner – see Core/include/blonda/plugjs.hpp.
// JavaScriptCore's C API (the same on Apple and in javascriptcoregtk, so the Linux tests run the real thing).
#include "blonda/plugjs.hpp"
#include <JavaScriptCore/JavaScript.h>
#include <algorithm>
#include <chrono>
#include <cmath>
#include <cstdio>
#include <cstring>
#if defined(__APPLE__)
#include <pthread.h>
#endif

namespace blonda {

namespace {
// the wrapper around a module (the browser's 256zw wrap(), without the AudioWorklet)
const char* kPrelude = R"JS(
var __def=null,__m={},__bad=0;
var BLONDA={module:function(d){__def=d}};
var console={log:function(){var a=[];for(var i=0;i<arguments.length;i++)a.push(String(arguments[i]));__log(a.join(' ').slice(0,300))}};
console.warn=console.error=console.info=console.log;
function __e(e){__bad++;if(__bad<6)__err(String(e&&e.message||e).slice(0,300))}
)JS";
const char* kSetup = R"JS(
if(!__def)__def={name:'error',create:function(){throw new Error('the file never calls BLONDA.module({...})')}};
(function(){var d=__def,h={sampleRate:sampleRate,midiOut:function(a,b,c){__midi(+a||0,+b||0,+c||0)},log:console.log};
 try{__m=(d.create&&d.create(h))||{}}catch(e){__m={};__e(e);__bad=99}
 __info(JSON.stringify({name:String(d.name||'module').slice(0,40),kind:String(d.kind||'synth').slice(0,12),version:String(d.version||'').slice(0,12),author:String(d.author||'').slice(0,40),
  params:(Array.isArray(d.params)?d.params:[]).slice(0,24).map(function(p){return {id:String(p.id).slice(0,24),name:String(p.name||p.id).slice(0,24),min:+p.min||0,max:p.max==null?1:+p.max,def:p.def==null?0:+p.def,unit:String(p.unit||'').slice(0,6),step:+p.step>0?+p.step:0,options:Array.isArray(p.options)?p.options.slice(0,32).map(function(o){return String(o).slice(0,16)}):null}})}))})();
function __ev(t,a,b,v){var m=__m;try{if(t===0)m.noteOn&&m.noteOn(a,v);else if(t===1)m.noteOff&&m.noteOff(a);else if(t===2)m.transport&&m.transport({playing:!!a,bpm:v,step:b});else if(t===3){if(m.allOff)m.allOff();else if(m.noteOff)for(var n=0;n<128;n++)m.noteOff(n)}}catch(e){__e(e)}}
function __param(id,v){try{if(id.charCodeAt(0)===1){__m.cc&&__m.cc(+id.slice(1)|0,v)}else __m.param&&__m.param(id,v)}catch(e){__e(e)}}   // (v517) id \u0001<n>: a MIDI CC (the MIDI synth's knobs)
function __p(n){if(__bad>20)return 0;try{if(__m.process)__m.process(__iL,__iR,__oL,__oR,n);return 1}catch(e){__e(e);return 0}}
)JS";

std::string str(JSContextRef c, JSValueRef v) {
    if (!v) return "";
    JSStringRef s = JSValueToStringCopy(c, v, nullptr); if (!s) return "";
    const size_t n = JSStringGetMaximumUTF8CStringSize(s); std::string o(n, '\0');
    o.resize(JSStringGetUTF8CString(s, &o[0], n)); if (!o.empty() && o.back() == '\0') o.pop_back();
    JSStringRelease(s); return o;
}
double now() { return std::chrono::duration<double>(std::chrono::steady_clock::now().time_since_epoch()).count(); }
}  // namespace

struct PlugRunner::Ctx {
    PlugRunner* run = nullptr; int k = 0;
    JSContextGroupRef group = nullptr; JSGlobalContextRef js = nullptr;
    JSObjectRef fnP = nullptr, fnEv = nullptr, fnParam = nullptr;
    alignas(16) float iL[kPlugBlock] = {}, iR[kPlugBlock] = {}, oL[kPlugBlock] = {}, oR[kPlugBlock] = {};
    std::vector<PlugEv> pend;
    long long blockF = 0;
    double tSum = 0, tMax = 0, tStat = 0; int tN = 0;
    ~Ctx() {
        if (js) { for (JSObjectRef f : {fnP, fnEv, fnParam}) if (f) JSValueUnprotect(js, f); JSGlobalContextRelease(js); }
        if (group) JSContextGroupRelease(group);
    }
};

namespace {
thread_local PlugRunner::Ctx* gCur = nullptr;   // the slot whose JavaScript runs right now (one worker thread)
std::string arg0(JSContextRef c, size_t n, const JSValueRef a[]) { return n > 0 ? str(c, a[0]) : std::string(); }
}

PlugRunner::PlugRunner(PlugBus& bus) : bus_(bus) { th_ = std::thread([this] { loop(); }); }
PlugRunner::~PlugRunner() {
    { std::lock_guard<std::mutex> g(mu_); quit_ = true; } cv_.notify_one();
    if (th_.joinable()) th_.join();
}
void PlugRunner::load(int k, const std::string& code) { if (k < 0 || k >= kPlugSlots) return; { std::lock_guard<std::mutex> g(mu_); cmds_.push_back({1, k, code, 0}); } cv_.notify_one(); }
void PlugRunner::kill(int k) { if (k < 0 || k >= kPlugSlots) return; std::lock_guard<std::mutex> g(mu_); cmds_.push_back({2, k, "", 0}); }
void PlugRunner::cc(int k, int n, double v) { param(k, std::string(1, '\x01') + std::to_string(std::max(0, std::min(127, n))), v); }   // (v517) module.cc(n, v): the page sends it as param \u0001<n>
void PlugRunner::param(int k, const std::string& id, double v) { if (k < 0 || k >= kPlugSlots || !std::isfinite(v)) return; std::lock_guard<std::mutex> g(mu_); cmds_.push_back({3, k, id, v}); }
void PlugRunner::route(int k, int from, float level, bool insert, const float* sends) {
    if (k < 0 || k >= kPlugSlots) return; PlugSlot& s = bus_.slot[k];
    s.from.store(from, std::memory_order_relaxed); s.insert.store(insert, std::memory_order_relaxed);
    for (int t = 0; t < kPlugSrc; ++t) { const float v = sends && std::isfinite(sends[t]) ? std::max(0.f, std::min(2.f, sends[t])) : 0.f; s.send[t].store(v, std::memory_order_relaxed); }
    s.level.store(std::isfinite(level) ? std::max(0.f, std::min(2.f, level)) : 0.f, std::memory_order_relaxed);
}
bool PlugRunner::take(Msg& m) { std::lock_guard<std::mutex> g(mu_); if (msgs_.empty()) return false; m = std::move(msgs_.front()); msgs_.pop_front(); return true; }
void PlugRunner::post(int k, const char* type, const std::string& text) { std::lock_guard<std::mutex> g(mu_); if (msgs_.size() < 200) msgs_.push_back({k, type, text}); }
void PlugRunner::settle(int ms) {
    const double end = now() + ms / 1000.0;
    while (now() < end) {
        bool busy; { std::lock_guard<std::mutex> g(mu_); busy = !cmds_.empty() || working_; }
        for (int k = 0; k < kPlugSlots && !busy; ++k) busy = ctx_[k] && bus_.slot[k].run.load() && bus_.slot[k].in.avail() >= (uint64_t)kPlugBlock;
        if (!busy) return;
        cv_.notify_one(); std::this_thread::sleep_for(std::chrono::microseconds(100));
    }
}

void PlugRunner::loop() {
#if defined(__APPLE__)
    pthread_set_qos_class_self_np(QOS_CLASS_USER_INTERACTIVE, 0);
    pthread_setname_np("BLONDA PLUG");
#endif
    for (;;) {
        Cmd c; bool have = false;
        { std::lock_guard<std::mutex> g(mu_); if (quit_) break; if (!cmds_.empty()) { c = std::move(cmds_.front()); cmds_.pop_front(); have = true; working_ = true; } }
        if (have) {
            if (c.op == 1) doLoad(c.k, c.s);
            else if (c.op == 2) doKill(c.k);
            else if (c.op == 3 && ctx_[c.k] && ctx_[c.k]->fnParam) {
                Ctx* x = ctx_[c.k]; gCur = x;
                JSStringRef id = JSStringCreateWithUTF8CString(c.s.c_str());
                JSValueRef a[2] = {JSValueMakeString(x->js, id), JSValueMakeNumber(x->js, c.v)}; JSStringRelease(id);
                JSObjectCallAsFunction(x->js, x->fnParam, nullptr, 2, a, nullptr); gCur = nullptr;
            }
            { std::lock_guard<std::mutex> g(mu_); working_ = false; }
            continue;
        }
        {   // (v512) the delay follows the callbacks and grows when the engine had to wait (silence for a slot)
            unsigned u = 0; for (auto& s : bus_.slot) u += s.under.load(std::memory_order_relaxed);
            if (u < underSeen_) underSeen_ = u;   // a slot started again (its count is new)
            if (u > underSeen_) { underSeen_ = u; if (bus_.margin < 3072) bus_.margin += 256; }
            if (bus_.any.load(std::memory_order_relaxed)) bus_.raise();
        }
        bool did = false;
        for (int k = 0; k < kPlugSlots; ++k) did = runSlot(k) || did;
        if (!did) { std::unique_lock<std::mutex> g(mu_); if (!quit_ && cmds_.empty()) cv_.wait_for(g, std::chrono::milliseconds(1)); }
    }
    for (int k = 0; k < kPlugSlots; ++k) doKill(k);
}

void PlugRunner::doKill(int k) {
    bus_.halt(k, [] { std::this_thread::sleep_for(std::chrono::milliseconds(1)); });
    delete ctx_[k]; ctx_[k] = nullptr;
}

void PlugRunner::doLoad(int k, const std::string& code) {
    doKill(k);
    Ctx* x = new Ctx; x->run = this; x->k = k; ctx_[k] = x;
    x->group = JSContextGroupCreate(); x->js = JSGlobalContextCreateInGroup(x->group, nullptr);
    JSContextRef js = x->js; JSObjectRef G = JSContextGetGlobalObject(js);
    auto setG = [&](const char* name, JSValueRef v) { JSStringRef n = JSStringCreateWithUTF8CString(name); JSObjectSetProperty(js, G, n, v, kJSPropertyAttributeDontDelete, nullptr); JSStringRelease(n); };
    auto fn = [&](const char* name, JSObjectCallAsFunctionCallback cb) { JSStringRef n = JSStringCreateWithUTF8CString(name); JSObjectRef f = JSObjectMakeFunctionWithCallback(js, n, cb); JSStringRelease(n); setG(name, f); };
    setG("sampleRate", JSValueMakeNumber(js, bus_.sr));
    const char* names[4] = {"__iL", "__iR", "__oL", "__oR"}; float* bufs[4] = {x->iL, x->iR, x->oL, x->oR};
    for (int i = 0; i < 4; ++i) setG(names[i], JSObjectMakeTypedArrayWithBytesNoCopy(js, kJSTypedArrayTypeFloat32Array, bufs[i], sizeof(float) * kPlugBlock, nullptr, nullptr, nullptr));
    fn("__log", [](JSContextRef c, JSObjectRef, JSObjectRef, size_t n, const JSValueRef a[], JSValueRef*) -> JSValueRef { if (gCur) gCur->run->post(gCur->k, "log", arg0(c, n, a).substr(0, 300)); return JSValueMakeUndefined(c); });
    fn("__err", [](JSContextRef c, JSObjectRef, JSObjectRef, size_t n, const JSValueRef a[], JSValueRef*) -> JSValueRef { if (gCur) gCur->run->post(gCur->k, "err", arg0(c, n, a).substr(0, 300)); return JSValueMakeUndefined(c); });
    fn("__info", [](JSContextRef c, JSObjectRef, JSObjectRef, size_t n, const JSValueRef a[], JSValueRef*) -> JSValueRef { if (gCur) gCur->run->post(gCur->k, "info", arg0(c, n, a)); return JSValueMakeUndefined(c); });
    fn("__midi", [](JSContextRef c, JSObjectRef, JSObjectRef, size_t n, const JSValueRef a[], JSValueRef*) -> JSValueRef {
        Ctx* x = gCur; if (!x || n < 1) return JSValueMakeUndefined(c);
        if (!x->run->midiOut) { x->run->bus_.slot[x->k].midiN.fetch_add(1, std::memory_order_relaxed); return JSValueMakeUndefined(c); }
        auto num = [&](size_t i) { if (i >= n) return 0; const double v = JSValueToNumber(c, a[i], nullptr); return std::isfinite(v) ? (int)v : 0; };
        const int st = num(0) & 255; if (st < 0x80) return JSValueMakeUndefined(c);
        const int len = st >= 0xF8 || st == 0xF6 || st == 0xF7 ? 1 : (st == 0xF1 || st == 0xF3 || (st & 0xF0) == 0xC0 || (st & 0xF0) == 0xD0) ? 2 : 3;
        const unsigned char d[3] = {(unsigned char)st, (unsigned char)(num(1) & 127), (unsigned char)(num(2) & 127)};
        PlugBus& B = x->run->bus_;   // when this block is heard: the engine's clock plus the delay
        const double t = B.clockT.load(std::memory_order_acquire) + (double)(x->blockF + B.Lnow.load(std::memory_order_relaxed) - B.clockF.load(std::memory_order_relaxed)) / B.sr;
        B.slot[x->k].midiN.fetch_add(1, std::memory_order_relaxed);
        x->run->midiOut(d, len, t);
        return JSValueMakeUndefined(c);
    });
    gCur = x;
    auto run = [&](const std::string& src, const char* url) -> bool {
        JSStringRef s = JSStringCreateWithUTF8CString(src.c_str()), u = JSStringCreateWithUTF8CString(url); JSValueRef exc = nullptr;
        JSEvaluateScript(js, s, nullptr, u, 1, &exc); JSStringRelease(s); JSStringRelease(u);
        if (exc) { post(k, "err", str(js, exc).substr(0, 300)); return false; }
        return true;
    };
    run(kPrelude, "plug-prelude");
    // the module itself, inside a function (strict), its own errors kept for create()
    const std::string body = std::string("try{(function(){\"use strict\";\n") + code + "\n})()}catch(e){__def={name:'error',create:function(){throw e}}}";
    if (!run(body, "module.js")) run("__def={name:'error',create:function(){throw new Error('the file could not be read as JavaScript')}}", "plug");
    run(kSetup, "plug-setup");
    auto get = [&](const char* name) -> JSObjectRef { JSStringRef n = JSStringCreateWithUTF8CString(name); JSValueRef v = JSObjectGetProperty(js, G, n, nullptr); JSStringRelease(n);
        if (!v || !JSValueIsObject(js, v)) return nullptr; JSObjectRef o = JSValueToObject(js, v, nullptr); if (o) JSValueProtect(js, o); return o; };
    x->fnP = get("__p"); x->fnEv = get("__ev"); x->fnParam = get("__param");
    gCur = nullptr;
    x->tStat = now();
    bus_.begin(k);
}

bool PlugRunner::runSlot(int k) {
    Ctx* x = ctx_[k]; if (!x) return false;
    PlugSlot& s = bus_.slot[k];
    if (!s.on.load(std::memory_order_acquire) || !s.run.load(std::memory_order_acquire)) return false;
    bool did = false;
    for (int guard = 0; guard < 64 && s.in.avail() >= (uint64_t)kPlugBlock && s.out.space() >= (uint64_t)kPlugBlock; ++guard) {
        const uint64_t r = s.in.r.load(std::memory_order_relaxed);
        const long long F = s.startF.load(std::memory_order_relaxed) + (long long)r;
        gCur = x; x->blockF = F;
        const double t0 = now();
        PlugEv e; while (s.ev.pop(e)) x->pend.push_back(e);
        if (!x->pend.empty() && x->fnEv) {
            std::stable_sort(x->pend.begin(), x->pend.end(), [](const PlugEv& a, const PlugEv& b) { return a.f < b.f; });
            size_t used = 0;
            for (; used < x->pend.size() && x->pend[used].f < F + kPlugBlock; ++used) {
                const PlugEv& q = x->pend[used];
                JSValueRef a[4] = {JSValueMakeNumber(x->js, q.type), JSValueMakeNumber(x->js, q.a), JSValueMakeNumber(x->js, q.b), JSValueMakeNumber(x->js, q.v)};
                JSObjectCallAsFunction(x->js, x->fnEv, nullptr, 4, a, nullptr);
            }
            x->pend.erase(x->pend.begin(), x->pend.begin() + used);
            if (x->pend.size() > 4096) x->pend.erase(x->pend.begin(), x->pend.end() - 4096);
        }
        for (int i = 0; i < kPlugBlock; ++i) { const uint64_t j = (r + i) & (PlugSlot::kRing - 1); x->iL[i] = s.in.L[j]; x->iR[i] = s.in.R[j]; }
        std::memset(x->oL, 0, sizeof(x->oL)); std::memset(x->oR, 0, sizeof(x->oR));
        bool ok = false;
        if (x->fnP) { JSValueRef a[1] = {JSValueMakeNumber(x->js, kPlugBlock)}; JSValueRef res = JSObjectCallAsFunction(x->js, x->fnP, nullptr, 1, a, nullptr); ok = res && JSValueToNumber(x->js, res, nullptr) > 0; }
        const uint64_t w = s.out.w.load(std::memory_order_relaxed);
        for (int i = 0; i < kPlugBlock; ++i) {
            float l = ok ? x->oL[i] : 0.f, rr = ok ? x->oR[i] : 0.f;
            // (v516) ±8 (18 dB headroom), not ±1: a bus or the whole mix before the master often peaks above 1, and a module that passes it on must not clip it
            if (!(l > -8.f && l < 8.f)) l = l != l ? 0.f : (l > 0 ? 8.f : -8.f);
            if (!(rr > -8.f && rr < 8.f)) rr = rr != rr ? 0.f : (rr > 0 ? 8.f : -8.f);
            const uint64_t j = (w + i) & (PlugSlot::kRing - 1); s.out.L[j] = l; s.out.R[j] = rr;
        }
        s.out.w.store(w + kPlugBlock, std::memory_order_release);
        s.in.r.store(r + kPlugBlock, std::memory_order_release);
        gCur = nullptr; did = true;
        const double dt = (now() - t0) * 1000.0; x->tSum += dt; x->tMax = std::max(x->tMax, dt); ++x->tN;
    }
    const double t = now();
    if (t - x->tStat >= 1.0) {   // once a second: how heavy it is and whether the engine had to wait
        char b[200]; std::snprintf(b, sizeof b, "{\"ms\":%.3f,\"max\":%.3f,\"budget\":%.3f,\"under\":%u,\"skip\":%u,\"lost\":%u,\"lat\":%d}",
            x->tN ? x->tSum / x->tN : 0.0, x->tMax, 1000.0 * kPlugBlock / bus_.sr, s.under.load(), s.skip.load(), s.lost.load(), bus_.Lnow.load());
        post(k, "stat", b); x->tStat = t; x->tSum = 0; x->tMax = 0; x->tN = 0;
    }
    return did;
}

}  // namespace blonda
