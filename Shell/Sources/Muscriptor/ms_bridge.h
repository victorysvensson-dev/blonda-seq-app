// (SEQ.3 v549) MuScriptor (Kyutai x Mirelo, weights CC BY-NC 4.0) through muscriptor.cpp (MIT, ggml): note reading of a loop,
// for "from loop" and the note readers. Plain C so Swift can call it through the bridging header.
// The library itself is built by tools/get_muscriptor.sh into Shell/Vendor/Muscriptor (not in git).
#pragma once
#ifdef __cplusplus
extern "C" {
#endif
/* 1 when the app was built with the library (0: a build without it; everything below then answers "not built") */
int ms_built(void);
/* backend: "metal", "cpu" or "" (best). Loads the GGUF once (about 0.6 GB in memory); 1 = ok, else err holds why */
int ms_load(const char* gguf_path, const char* backend, char* err, int errlen);
int ms_loaded(void);
void ms_unload(void);
/* name of the backend in use, e.g. "MTL0" or "CPU" */
const char* ms_backend_name(void);
/* mono float audio at any rate -> malloc'd JSON [[start,end,pitch,"instrument"],...] (drums left out), or NULL with err set.
   progress(done,total) is called after each 5 s chunk (may be NULL). Not re-entrant: one call at a time. */
char* ms_transcribe(const float* mono, long n, int sample_rate, void (*progress)(int, int, void*), void* ctx, char* err, int errlen);
void ms_free(char* p);
/* tiny random model, no weights: proves the library runs on this device (self-test). 1 = ok */
int ms_smoke(char* err, int errlen);
#ifdef __cplusplus
}
#endif
