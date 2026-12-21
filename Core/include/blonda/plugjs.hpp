// BLONDA PLUG in the app's engine (v511): the worker thread that runs PLUG modules (JavaScript) with JavaScriptCore.
//
// One thread for all four slots, one JavaScript context per slot (a module sees nothing but its own globals: no page, no
// network, no storage – as in the browser's AudioWorklet). The thread reads the engine's input frames and notes from the
// PlugBus (plug.hpp), calls the module's process() 128 frames at a time, and writes its output back, clamped. Everything a
// module does to the outside is a short message (info, err, log) taken by the UI thread with take(), or MIDI out, which is
// stamped with the host time the block is heard and handed to midiOut (set by the platform: CoreMIDI in the app).
//
// The module's API is the browser's (seq3/PLUG-SDK.md): BLONDA.module({name, kind, version, author, params,
// create(host){ return {noteOn, noteOff, allOff, cc, param, transport, process} }}); host = {sampleRate, midiOut, log}.
// The same wrapper rules: at most 24 knobs, output ±1, NaN → 0, silent after 20 errors, 5 errors reported.
//
// Built only where JavaScriptCore is (the SEQ.3 app; Linux tests with javascriptcoregtk), so it lives outside Core/src.
#pragma once
#include "plug.hpp"
#include <functional>
#include <string>
#include <vector>
#include <mutex>
#include <thread>
#include <deque>
#include <condition_variable>

namespace blonda {

class PlugRunner {
public:
    struct Msg { int k = 0; std::string type, text; };   // type: info (JSON), err, log, stat (JSON)
    explicit PlugRunner(PlugBus& bus);
    ~PlugRunner();
    // UI thread
    void load(int k, const std::string& code);           // (re)starts slot k with this module
    void kill(int k);
    void param(int k, const std::string& id, double v);
    void cc(int k, int n, double v);   // (v517) module.cc(n, v), 0..127 (the MIDI synth's knobs); the same as param "\x01<n>"
    void route(int k, int from, float level, bool insert, const float* sends);   // notes from track (−1: none), level, insert, each source's send (kPlugSrc: tracks, buses, the mix; may be null)
    bool take(Msg& m);
    // the platform's MIDI out (called on the worker thread): bytes, and when they should sound (host clock, seconds)
    std::function<void(const unsigned char* d, int n, double hostSec)> midiOut;
    // for tests: wait until the worker has nothing left to do (frames, commands)
    void settle(int ms);
    void kick() { cv_.notify_one(); }   // wake the worker now (not from the audio thread)

    struct Ctx;   // one module's JavaScript world (plugjs.cpp)
private:
    struct Cmd { int op = 0, k = 0; std::string s; double v = 0; };
    void loop();
    void doLoad(int k, const std::string& code);
    void doKill(int k);
    bool runSlot(int k);
    void post(int k, const char* type, const std::string& text);
    PlugBus& bus_;
    std::thread th_;
    std::mutex mu_;
    std::condition_variable cv_;
    std::deque<Cmd> cmds_;
    std::deque<Msg> msgs_;
    bool quit_ = false, working_ = false;
    unsigned underSeen_ = 0;
    Ctx* ctx_[kPlugSlots] = {};
};

}  // namespace blonda
