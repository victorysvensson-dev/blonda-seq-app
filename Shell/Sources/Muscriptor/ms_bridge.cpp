// (SEQ.3 v549) see ms_bridge.h. Compiled only when the library is present (MS_HAVE_LIB, set by project.yml when
// Shell/Vendor/Muscriptor exists); otherwise the stubs at the bottom keep the app building and answering "not built".
#include "ms_bridge.h"
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <string>

#ifdef MS_HAVE_LIB
#define GGML_MAX_NAME 128   /* as muscriptor.cpp is built (its CMakeLists): the tensor struct must match the library */
#include <memory>
#include <mutex>
#include <stdexcept>
#include <vector>
#include "muscriptor/pipeline.h"
#include "muscriptor/resample.h"
#include "muscriptor/backend.h"
#include "muscriptor/vocab.h"
#include "muscriptor/lm.h"
#include "ggml-backend.h"

static std::unique_ptr<muscriptor::TranscriptionModel> g_model;
static std::mutex g_mu;
static std::string g_backend;

static void put(char* err, int n, const std::string& s) { if (err && n > 0) { std::snprintf(err, (size_t)n, "%s", s.c_str()); } }
static void json_str(std::string& o, const std::string& s) {
  o += '"';
  for (char c : s) { if (c == '"' || c == '\\') { o += '\\'; o += c; } else if ((unsigned char)c < 0x20) o += ' '; else o += c; }
  o += '"';
}

extern "C" int ms_built(void) { return 1; }

static void choose_backend(const char* backend) {
  /* backend_init reads GGML_BACKEND once, at the first use */
  if (backend && *backend) setenv("GGML_BACKEND", std::strcmp(backend, "metal") == 0 ? "Metal" : "CPU", 1);
}

extern "C" int ms_load(const char* path, const char* backend, char* err, int errlen) {
  std::lock_guard<std::mutex> lk(g_mu);
  if (g_model) return 1;
  try {
    choose_backend(backend);
    auto& bp = muscriptor::global_backend_pair();
    g_backend = bp.backend ? ggml_backend_name(bp.backend) : "?";
    g_model.reset(new muscriptor::TranscriptionModel(muscriptor::TranscriptionModel::load_gguf(path)));
    return 1;
  } catch (const std::exception& e) { put(err, errlen, e.what()); }
  catch (...) { put(err, errlen, "unknown error while loading"); }
  g_model.reset();
  return 0;
}

extern "C" int ms_loaded(void) { return g_model ? 1 : 0; }
extern "C" void ms_unload(void) { std::lock_guard<std::mutex> lk(g_mu); g_model.reset(); }
extern "C" const char* ms_backend_name(void) { return g_backend.c_str(); }

extern "C" char* ms_transcribe(const float* mono, long n, int sr, void (*progress)(int, int, void*), void* ctx, char* err, int errlen) {
  std::lock_guard<std::mutex> lk(g_mu);
  if (!g_model) { put(err, errlen, "model not loaded"); return nullptr; }
  if (!mono || n <= 0 || sr <= 0) { put(err, errlen, "no audio"); return nullptr; }
  try {
    std::vector<float> wav(mono, mono + n);
    if (sr != 16000) wav = muscriptor::resample_frac(wav, sr, 16000);
    auto evs = g_model->transcribe(wav, {});
    std::string o = "[";
    bool first = true;
    for (auto& ev : evs) {
      if (auto* p = std::get_if<muscriptor::ProgressEvent>(&ev)) { if (progress) progress(p->completed, p->total, ctx); continue; }
      auto* e = std::get_if<muscriptor::NoteEndEvent>(&ev);
      if (!e) continue;
      const auto& s = e->start_event;
      if (s.instrument.find("drum") != std::string::npos) continue;
      char b[96];
      std::snprintf(b, sizeof b, "%s[%.4f,%.4f,%d,", first ? "" : ",", s.start_time, e->end_time, s.pitch);
      o += b; json_str(o, s.instrument); o += ']';
      first = false;
    }
    o += "]";
    char* r = (char*)std::malloc(o.size() + 1);
    std::memcpy(r, o.c_str(), o.size() + 1);
    return r;
  } catch (const std::exception& e) { put(err, errlen, e.what()); }
  catch (...) { put(err, errlen, "unknown error while reading"); }
  return nullptr;
}

extern "C" void ms_free(char* p) { std::free(p); }

extern "C" int ms_smoke(char* err, int errlen) {
  try {
    auto& bp = muscriptor::global_backend_pair();
    if (g_backend.empty()) g_backend = bp.backend ? ggml_backend_name(bp.backend) : "?";
    auto vocab = muscriptor::build_event_vocab(1001);
    if (vocab.size() != 1393) { put(err, errlen, "vocab size " + std::to_string(vocab.size())); return 0; }
    muscriptor::LMConfig cfg; cfg.card = 1393; cfg.dim = 32; cfg.num_heads = 4; cfg.num_layers = 1;
    auto lm = muscriptor::LMModel::create_random(cfg, 42);
    muscriptor::GenerateConfig g; g.max_gen_len = 8; g.early_stop_on_token = 1;
    auto toks = lm.generate({}, g);
    if (toks.empty()) { put(err, errlen, "generated nothing"); return 0; }
    return 1;
  } catch (const std::exception& e) { put(err, errlen, e.what()); }
  catch (...) { put(err, errlen, "unknown error"); }
  return 0;
}

#else  // a build without the library

extern "C" int ms_built(void) { return 0; }
extern "C" int ms_load(const char*, const char*, char* err, int n) { if (err && n > 0) std::snprintf(err, (size_t)n, "not built with MuScriptor"); return 0; }
extern "C" int ms_loaded(void) { return 0; }
extern "C" void ms_unload(void) {}
extern "C" const char* ms_backend_name(void) { return ""; }
extern "C" char* ms_transcribe(const float*, long, int, void (*)(int, int, void*), void*, char* err, int n) { if (err && n > 0) std::snprintf(err, (size_t)n, "not built with MuScriptor"); return nullptr; }
extern "C" void ms_free(char* p) { std::free(p); }
extern "C" int ms_smoke(char* err, int n) { if (err && n > 0) std::snprintf(err, (size_t)n, "not built with MuScriptor"); return 0; }

#endif
