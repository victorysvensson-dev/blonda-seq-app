#pragma once
// Export in the app (native audio): the web export (piece 152) records the page's own audio, which is silent while the C++
// engine plays. Here a second Host renders the same project offline, faster than real time and away from the audio thread,
// tapped where the web taps (seq3.hpp TapSink), lined up the way the web lines its files up, written as the same 24-bit WAVs
// in the same stored zip.
#include "blonda/host.hpp"
#include <atomic>
#include <cstdint>
#include <functional>
#include <memory>
#include <string>
#include <vector>

namespace blonda {

struct ExportItem {        // one entry of the page's plan (152 expPlan)
    std::string k;         // "mix", "bus-dr" / "bus-sy" / "bus-lp" / "bus-or", "trk-<track id>", "fx", "stm" (Stämmor),
                           // or "file": not audio, a file the page made (MIDI, the project, README) put in the zip as it is
    std::string file;      // the file's path in the zip (folder + name + ".wav"), as the page names it
    bool hide = false;     // a track taken only to line the mix and buses up
    std::string data;      // k == "file": the file's bytes
};
struct ExportJob {
    std::string json;      // the project as the engine gets it (234c json())
    std::vector<ExportItem> plan;
    double secs = 8;       // music + tail (152 expSecs)
    bool song = false, tail = true;
    std::atomic<bool> cancel{false};
    std::function<void(double)> progress;   // 0..1, from the export thread
    // (v513) PLUG modules in the export: the app sets these (the JavaScript worker lives outside Core/src). onEngine gets
    // the offline Host once its engine is there, before it plays (load the modules into its plugBus); afterBlock runs after
    // every rendered block (let the worker catch up, so the export waits for the modules as the live engine does).
    std::function<void(Host&)> onEngine;
    std::function<void()> afterBlock;
};
struct ExportFile { std::string name; std::vector<uint8_t> data; };

// Two steps for the app: prepare on the thread that owns the live Host's samples (copies them, loads the project), then run
// anywhere (renders and packs). exportZip does both.
std::unique_ptr<Host> exportPrepare(const ExportJob& job, const Host& live, float sampleRate, std::string* err = nullptr);
std::vector<uint8_t> exportRun(ExportJob& job, Host& h, float sampleRate, std::string* err = nullptr,
                               std::vector<std::pair<std::string, int>>* shifts = nullptr);
// Renders and packs: returns the zip (empty if cancelled or the project would not load; err says why).
std::vector<uint8_t> exportZip(ExportJob& job, const Host& live, float sampleRate, std::string* err = nullptr,
                               std::vector<std::pair<std::string, int>>* shifts = nullptr);

// The pieces, as in 152 (also used by the tests)
std::vector<uint8_t> wav24(const std::vector<float>& l, const std::vector<float>& r, int sr);
uint32_t crc32(const uint8_t* p, size_t n);
std::vector<uint8_t> zipStore(const std::vector<ExportFile>& files);
int lagOf(const std::vector<float>& ref, const std::vector<float>& x, int sr);

}  // namespace blonda
