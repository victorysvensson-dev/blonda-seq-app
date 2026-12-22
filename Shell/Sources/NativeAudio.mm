#import "NativeAudio.h"
#import <AVFoundation/AVFoundation.h>
#import <QuartzCore/QuartzCore.h>
#include <mach/mach_time.h>
#include <atomic>
#include <memory>
#include <algorithm>
#include <cmath>
#include "blonda/host.hpp"
#include "blonda/exporter.hpp"
#include "blonda/plugjs.hpp"

@implementation NativeAudio {
    std::shared_ptr<blonda::Host> _host;
    std::shared_ptr<blonda::ExportJob> _export;
    AVAudioEngine *_engine;
    AVAudioSourceNode *_source;
    BOOL _loaded, _wanted;
    NSInteger _restarts;
    double _lastFix;
    std::shared_ptr<std::atomic<double>> _load, _peak;
    std::unique_ptr<blonda::PlugRunner> _plug;   // (v511) made when the first module comes
}

+ (instancetype)shared { static NativeAudio *a; static dispatch_once_t once; dispatch_once(&once, ^{ a = [NativeAudio new]; }); return a; }

- (instancetype)init {
    if ((self = [super init])) { _host = std::make_shared<blonda::Host>(); _load = std::make_shared<std::atomic<double>>(0.0); _peak = std::make_shared<std::atomic<double>>(0.0); }
    return self;
}

- (BOOL)running { return _engine.isRunning; }

- (BOOL)start:(NSError **)error {
    _wanted = YES;
    if (_engine.isRunning) return YES;
    // The audio session is left exactly as the shell set it: changing its rate or buffer here interrupted the page's
    // own audio, which stopped the page's clock (playhead, pads) – and the page waking up again then stopped this engine.
    AVAudioSession *s = AVAudioSession.sharedInstance;
    _host->sampleRate = s.sampleRate > 0 ? (float)s.sampleRate : 48000.f;
    _engine = [AVAudioEngine new];
    AVAudioFormat *fmt = [[AVAudioFormat alloc] initStandardFormatWithSampleRate:_host->sampleRate channels:2];
    std::shared_ptr<blonda::Host> host = _host; std::shared_ptr<std::atomic<double>> load = _load, peak = _peak;
    static mach_timebase_info_data_t tb; if (!tb.denom) mach_timebase_info(&tb);
    const double sr = _host->sampleRate;
    _source = [[AVAudioSourceNode alloc] initWithFormat:fmt renderBlock:^OSStatus(BOOL *isSilence, const AudioTimeStamp *ts, AVAudioFrameCount frames, AudioBufferList *out) {
        if (frames == 0 || out->mNumberBuffers == 0) return noErr;   // iOS can ask for nothing: no division by zero below
        const uint64_t t0 = mach_absolute_time();
        float *L = (float *)out->mBuffers[0].mData;
        float *R = out->mNumberBuffers > 1 ? (float *)out->mBuffers[1].mData : L;
        host->render(L, R, (int)frames);
        if (ts && (ts->mFlags & kAudioTimeStampHostTimeValid)) host->plugBus().clock(host->blockFrame(), (double)ts->mHostTime * tb.numer / tb.denom / 1e9);   // (v511) PLUG: when this block is heard
        else host->plugBus().clock(host->blockFrame(), (double)mach_absolute_time() * tb.numer / tb.denom / 1e9);
        float pk = 0; for (AVAudioFrameCount i = 0; i < frames; ++i) { pk = std::max(pk, std::max(std::fabs(L[i]), std::fabs(R[i]))); }
        peak->store(std::max((double)pk, peak->load(std::memory_order_relaxed) * .97), std::memory_order_relaxed);   // held, falls slowly; read by the UI
        const double used = (double)(mach_absolute_time() - t0) * tb.numer / tb.denom / 1e9, avail = frames / sr;
        double prev = load->load(std::memory_order_relaxed); if (!std::isfinite(prev)) prev = 0;
        const double r = used / avail; if (std::isfinite(r)) load->store(prev + (r - prev) * .02, std::memory_order_relaxed);
        return noErr;
    }];
    [_engine attachNode:_source];
    [_engine connect:_source to:_engine.mainMixerNode format:fmt];
    [_engine prepare];
    return [_engine startAndReturnError:error];
}

/// When iOS changes the audio (another app, a route or session change, the page's own audio starting) the engine
/// stops and its connections may no longer fit the new hardware format. Restarting it as it was is not enough:
/// build it again from scratch (the C++ engine and its project stay as they are).
- (void)rebuild {
    if (!_wanted) return;
    [_engine stop]; _engine = nil; _source = nil;
    _restarts++;
    [self start:nil];
}
- (void)resumeIfNeeded {
    if (!_wanted || _engine.isRunning) return;
    const double now = CACurrentMediaTime(); if (now - _lastFix < 1.0) return;   // at most once a second
    _lastFix = now;
    [self rebuild];
}
- (NSInteger)restarts { return _restarts; }

- (void)stop {
    _wanted = NO;
    _host->setPlaying(false);
    [_engine stop]; _engine = nil; _source = nil;
}

- (BOOL)setProjectJSON:(NSString *)json error:(NSError **)error {
    std::string err; const std::string j = json.UTF8String ?: "";
    const bool ok = _loaded ? _host->update(j, &err) : _host->load(j, &err);
    if (ok) _loaded = YES;
    else if (error) *error = [NSError errorWithDomain:@"BLONDA" code:1 userInfo:@{NSLocalizedDescriptionKey: [NSString stringWithUTF8String:err.c_str()]}];
    return ok;
}

- (void)setPlaying:(BOOL)on { _host->setPlaying(on); }
- (void)setPlaying:(BOOL)on in:(double)delay preroll:(double)pre { _host->setPlayingIn(on, delay, pre); }
- (void)addSample:(NSString*)sid left:(NSData*)L right:(NSData*)R {
    const int n = (int)(L.length / sizeof(float)); if (n <= 0 || R.length != L.length) return;
    _host->addSample(sid.UTF8String, (const float*)L.bytes, (const float*)R.bytes, n);   // UI thread: the bank allocates here, never in audio
    _host->rebindSamples();
}
- (BOOL)hasSample:(NSString*)sid { return _host->hasSample(sid.UTF8String); }
- (NSString*)takeWants { return [NSString stringWithUTF8String:_host->takeWants().c_str()] ?: @""; }
- (void)playAtEngineTime:(double)t { _host->setPlayingAtFrame((long long)llround(t * _host->sampleRate)); }
- (double)engineTime { return (double)_host->blockFrame() / _host->sampleRate; }
- (void)noteOn:(NSInteger)track note:(NSInteger)note velocity:(float)vel { _host->noteOn((int)track, (int)note, vel); }
- (void)knob:(NSString *)key value:(float)v { if (key) _host->knob(key.UTF8String, v); }
- (void)noteOff:(NSInteger)track note:(NSInteger)note { _host->noteOff((int)track, (int)note); }
- (void)note:(NSInteger)track note:(NSInteger)note velocity:(float)vel on:(BOOL)on atEngineTime:(double)t { _host->noteAt((int)track, (int)note, vel, on, (long long)llround(t * _host->sampleRate)); }
- (void)clipQueue:(NSString*)json { _host->clipQueue(std::string(json.UTF8String ?: "")); }
- (void)livePerform:(BOOL)on f:(float)f fx:(float)fx { _host->perform(on, f, fx); }
- (void)beatRepeat:(NSInteger)mode div:(NSInteger)div { _host->beatRepeat((int)mode, (int)div); }
- (void)stxLive:(NSInteger)fx on:(BOOL)on { _host->stxLive((int)fx, on); }
- (void)dunkAudition:(NSInteger)ch track:(NSInteger)track vel:(float)vel tune:(float)tune delay:(double)delay { _host->dunkAudition((int)ch, (int)track, vel, tune, delay); }
- (void)previewSample:(NSString*)sid rate:(float)rate gain:(float)gain { _host->previewSample(std::string(sid.UTF8String ?: ""), rate, gain); }
- (void)previewSample:(NSString*)sid rate:(float)rate gain:(float)gain off:(double)off dur:(double)dur { _host->previewSample(std::string(sid.UTF8String ?: ""), rate, gain, off, dur); }
- (void)glitchPads:(NSInteger)src mods:(NSInteger)mods slice:(float)sl value:(float)p gate:(float)gs bits:(NSInteger)cb { _host->glitchPads((int)src, (int)mods, sl, p, gs, (int)cb); }
- (double)peak { return _peak->load(std::memory_order_relaxed); }
- (double)sampleRate { return _engine.isRunning ? _host->sampleRate : 0; }
- (BOOL)playing { return _host->isPlaying(); }
- (NSInteger)currentStep { return _host->currentStep(); }
- (double)load { return _load->load(std::memory_order_relaxed); }

// ---- (v511) PLUG modules ----
- (blonda::PlugRunner *)plug {
    if (!_plug) {
        _plug = std::make_unique<blonda::PlugRunner>(_host->plugBus());
        __weak NativeAudio *weakSelf = self;
        static mach_timebase_info_data_t tb; if (!tb.denom) mach_timebase_info(&tb);
        _plug->midiOut = [weakSelf](const unsigned char *d, int n, double hostSec) {
            NativeAudio *me = weakSelf; void (^f)(NSData *, uint64_t) = me.plugMidi; if (!f || n <= 0) return;
            const double nowSec = (double)mach_absolute_time() * tb.numer / tb.denom / 1e9;
            const uint64_t ticks = hostSec > nowSec ? (uint64_t)(hostSec * 1e9 * tb.denom / tb.numer) : 0;   // late: now
            f([NSData dataWithBytes:d length:(NSUInteger)n], ticks);
        };
    }
    return _plug.get();
}
- (void)plugLoad:(NSInteger)k code:(NSString *)code { _host->plugBus().sr = _host->sampleRate; [self plug]->load((int)k, std::string(code.UTF8String ?: "")); }
- (void)plugKill:(NSInteger)k { if (_plug) _plug->kill((int)k); }
- (void)plugParam:(NSInteger)k id:(NSString *)pid value:(double)v { if (_plug) _plug->param((int)k, std::string(pid.UTF8String ?: ""), v); }
- (void)plugRoute:(NSInteger)k from:(NSInteger)from level:(float)lv insert:(BOOL)ins sends:(NSArray<NSNumber *> *)sends {
    float sd[blonda::kPlugSrc] = {}; for (NSUInteger i = 0; i < sends.count && i < (NSUInteger)blonda::kPlugSrc; ++i) sd[i] = sends[i].floatValue;
    [self plug]->route((int)k, (int)from, lv, ins, sd);
}
- (NSArray<NSArray<NSNumber *> *> *)plugActivity {
    NSMutableArray *a = [NSMutableArray array]; auto &B = _host->plugBus();
    for (int k = 0; k < blonda::kPlugSlots; ++k) [a addObject:@[@(B.slot[k].peak.exchange(0.f)), @(B.slot[k].midiN.load())]];
    return a;
}
- (NSArray<NSDictionary *> *)plugTake {
    NSMutableArray *a = [NSMutableArray array]; if (!_plug) return a;
    blonda::PlugRunner::Msg m;
    while (a.count < 100 && _plug->take(m)) [a addObject:@{@"k": @(m.k), @"t": [NSString stringWithUTF8String:m.type.c_str()] ?: @"", @"m": [NSString stringWithUTF8String:m.text.c_str()] ?: @""}];
    return a;
}
- (void)exportJSON:(NSString *)json plan:(NSArray<NSDictionary *> *)plan secs:(double)secs song:(BOOL)song tail:(BOOL)tail
          progress:(void (^)(double))progress done:(void (^)(NSData * _Nullable, NSString * _Nullable))done {
    if (_export) _export->cancel = true;
    auto job = std::make_shared<blonda::ExportJob>(); job->json = json.UTF8String ?: ""; job->secs = std::max(0.25, std::min(1800.0, secs)); job->song = song; job->tail = tail;
    for (NSDictionary *p in plan) { blonda::ExportItem it; it.k = [p[@"k"] UTF8String] ?: ""; it.file = [p[@"file"] UTF8String] ?: "x.wav"; it.hide = [p[@"hide"] boolValue];
        if ([p[@"b64"] isKindOfClass:[NSString class]]) { NSData *d = [[NSData alloc] initWithBase64EncodedString:p[@"b64"] options:0]; if (d) it.data.assign((const char *)d.bytes, d.length); }   // (v457) k "file": MIDI, the project, README
        job->plan.push_back(it); }
    auto lastSent = std::make_shared<double>(-1);   // the export thread only
    void (^prog)(double) = [progress copy];
    job->progress = [prog, lastSent](double p) { if (p - *lastSent < .01 && p < 1) return; *lastSent = p; dispatch_async(dispatch_get_main_queue(), ^{ if (prog) prog(p); }); };
    // (v513) PLUG modules in the export: a worker of their own for the offline engine, the same code, routing and knobs
    NSArray<NSDictionary *> *spec = self.exportPlug; self.exportPlug = nil;
    auto runner = std::make_shared<std::unique_ptr<blonda::PlugRunner>>();
    if (spec.count) {
        struct PS { int k = 0; std::string code; int from = -1; float lv = .8f; bool ins = false; float sends[blonda::kPlugSrc] = {}; std::vector<std::pair<std::string, double>> vals; };
        auto specs = std::make_shared<std::vector<PS>>();
        for (NSDictionary *d in spec) { if (![d isKindOfClass:[NSDictionary class]] || ![d[@"code"] isKindOfClass:[NSString class]]) continue;
            PS p; p.k = [d[@"k"] intValue]; if (p.k < 0 || p.k >= blonda::kPlugSlots) continue; p.code = [d[@"code"] UTF8String] ?: ""; p.from = d[@"from"] ? [d[@"from"] intValue] : -1; p.lv = d[@"lv"] ? [d[@"lv"] floatValue] : .8f; p.ins = [d[@"ins"] boolValue];
            NSArray *sd = [d[@"sends"] isKindOfClass:[NSArray class]] ? d[@"sends"] : @[]; for (NSUInteger i = 0; i < sd.count && i < (NSUInteger)blonda::kPlugSrc; ++i) p.sends[i] = [sd[i] floatValue];
            NSDictionary *vs = [d[@"vals"] isKindOfClass:[NSDictionary class]] ? d[@"vals"] : @{}; for (NSString *key in vs) if ([vs[key] isKindOfClass:[NSNumber class]]) p.vals.push_back({key.UTF8String ?: "", [vs[key] doubleValue]});
            specs->push_back(std::move(p)); }
        job->onEngine = [runner, specs](blonda::Host &h) {
            h.plugBus().sr = h.sampleRate; *runner = std::make_unique<blonda::PlugRunner>(h.plugBus());
            for (const auto &p : *specs) { (*runner)->load(p.k, p.code); (*runner)->route(p.k, p.from, p.lv, p.ins, p.sends); for (const auto &v : p.vals) (*runner)->param(p.k, v.first, v.second); }
            (*runner)->settle(5000);
        };
        job->afterBlock = [runner] { if (*runner) (*runner)->settle(500); };
    }
    _export = job;
    // the samples are copied here, on the thread that owns them; the rendering runs on a background queue
    const float sr = _host->sampleRate > 0 ? _host->sampleRate : 48000.f; std::string err;
    std::shared_ptr<blonda::Host> h(blonda::exportPrepare(*job, *_host, sr, &err).release());
    if (!h) { NSString *e = [NSString stringWithUTF8String:err.c_str()]; dispatch_async(dispatch_get_main_queue(), ^{ done(nil, e.length ? e : @"failed"); }); _export = nullptr; return; }
    __weak NativeAudio *weakSelf = self;
    dispatch_async(dispatch_get_global_queue(QOS_CLASS_USER_INITIATED, 0), ^{
        std::string e2; std::vector<uint8_t> zip = blonda::exportRun(*job, *h, sr, &e2);
        runner->reset();   // (v513) the export's PLUG worker stops before its engine goes
        NSData *d = (zip.empty() || job->cancel) ? nil : [NSData dataWithBytes:zip.data() length:zip.size()];
        NSString *es = e2.empty() ? nil : [NSString stringWithUTF8String:e2.c_str()];
        dispatch_async(dispatch_get_main_queue(), ^{ NativeAudio *s = weakSelf; if (s && s->_export == job) s->_export = nullptr; done(d, es); });
    });
}
- (void)cancelExport { if (_export) _export->cancel = true; }
- (NSDictionary *)meters:(NSInteger)n {
    const int m = (int)std::max<NSInteger>(64, std::min<NSInteger>(n, blonda::Host::kScope));
    NSMutableData *d = [NSMutableData dataWithLength:(NSUInteger)m * 2 * sizeof(float)]; float *p = (float *)d.mutableBytes;
    _host->scope(p, p + m, m);
    float tp[blonda::kTracks], tr[blonda::kTracks], bp[blonda::kBuses], br[blonda::kBuses]; _host->meters(tp, tr, bp, br);
    NSMutableArray *a1 = [NSMutableArray array], *a2 = [NSMutableArray array], *a3 = [NSMutableArray array], *a4 = [NSMutableArray array];
    for (int i = 0; i < blonda::kTracks; ++i) { [a1 addObject:@(std::isfinite(tp[i]) ? tp[i] : 0.f)]; [a2 addObject:@(std::isfinite(tr[i]) ? tr[i] : 0.f)]; }
    for (int b = 0; b < blonda::kBuses; ++b) { [a3 addObject:@(std::isfinite(bp[b]) ? bp[b] : 0.f)]; [a4 addObject:@(std::isfinite(br[b]) ? br[b] : 0.f)]; }
    float x[blonda::kExtraMeters]; _host->extraMeters(x); NSMutableArray *a5 = [NSMutableArray array]; for (int k = 0; k < blonda::kExtraMeters; ++k) [a5 addObject:@(std::isfinite(x[k]) ? x[k] : 0.f)];
    return @{@"s": [d base64EncodedStringWithOptions:0], @"n": @(m), @"tp": a1, @"tr": a2, @"bp": a3, @"br": a4, @"x": a5};
}
// (v440) BLONDA WAVE
- (NSDictionary *)loadWave:(NSInteger)track preset:(NSData *)bytes trim:(NSNumber *)trim files:(NSData * _Nullable (^)(NSString *rel))files {
    blonda::wave::PresetFile pf; std::string err, log; const CFAbsoluteTime t0 = CFAbsoluteTimeGetCurrent();
    const std::string b((const char *)bytes.bytes, bytes.length);
    if (!blonda::wave::readPreset(b, pf, &err)) return @{@"err": [NSString stringWithUTF8String:err.c_str()] ?: @"unreadable"};
    auto s = std::make_unique<blonda::wave::Synth>(); s->prepare(_host->sampleRate);
    s->setPreset(pf, [&](const std::string &rel, std::string &out) {
        NSData *d = files ? files([NSString stringWithUTF8String:rel.c_str()] ?: @"") : nil;
        if (!d) return false; out.assign((const char *)d.bytes, d.length); return true;
    }, &log);
    const CFAbsoluteTime t1 = CFAbsoluteTimeGetCurrent();
    // (v445) every preset at about the same level. (v497) The level test renders 1.6 s of the preset and is most of the wait:
    // the page remembers its answer per preset and hands it back, then it is not rendered again.
    const double tdb = trim ? trim.doubleValue : NAN; const bool known = trim != nil && std::isfinite(tdb) && tdb >= -24.1 && tdb <= 24.1;
    if (known) s->setTrimDb((float)tdb); else s->matchLevel(48);
    const CFAbsoluteTime t2 = CFAbsoluteTimeGetCurrent();
    NSString *name = [NSString stringWithUTF8String:s->name.c_str()] ?: @"";
    NSMutableArray *macros = [NSMutableArray array];   // the preset's eight macros: name and value 0..1
    for (int i = 0; i < 8; ++i) { const std::string mn = pf.patch["Macro" + std::to_string(i)]["name"].strOr("");
        [macros addObject:@{@"name": [NSString stringWithUTF8String:mn.c_str()] ?: @"", @"v": @(s->macro[i])}]; }
    const float trimDb = s->trimDb();
    NSMutableArray *params = [NSMutableArray array];   // (v448) the editor: every knob with the preset's value
    for (const auto &p : s->params()) {
        [params addObject:@{@"k": [NSString stringWithUTF8String:p.key.c_str()] ?: @"", @"l": [NSString stringWithUTF8String:p.label.c_str()] ?: @"",
                            @"s": [NSString stringWithUTF8String:p.sect.c_str()] ?: @"", @"u": [NSString stringWithUTF8String:p.unit.c_str()] ?: @"",
                            @"o": [NSString stringWithUTF8String:p.opts.c_str()] ?: @"", @"lo": @(p.lo), @"hi": @(p.hi), @"v": @(p.v), @"t": [NSString stringWithFormat:@"%c", p.kind]}]; }
    blonda::wave::Synth *raw = s.release(); std::shared_ptr<blonda::Host> host = _host; const int k = (int)track;
    dispatch_async(dispatch_get_main_queue(), ^{ host->setWave(k, std::unique_ptr<blonda::wave::Synth>(raw)); });
    return @{@"name": name, @"log": [NSString stringWithUTF8String:log.c_str()] ?: @"", @"macros": macros, @"trim": @(trimDb), @"params": params,
             @"measured": @(!known), @"ms": @[@((int)std::lround((t1 - t0) * 1000)), @((int)std::lround((t2 - t1) * 1000))]};   // ms: build, level test
}
- (void)clearWave:(NSInteger)track { _host->setWave((int)track, nullptr); }
- (NSData *)captureWav:(double)secs {   // (v539) Host::captureWav (the audio thread keeps writing; the newest block may be torn)
    const std::vector<uint8_t> w = _host->captureWav(secs);
    return [NSData dataWithBytes:w.data() length:w.size()];
}
@end
