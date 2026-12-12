#import "StudioEngine.h"
#import <AVFoundation/AVFoundation.h>
#include <mach/mach_time.h>
#include <atomic>
#include <memory>
#include <algorithm>
#include <cmath>
#include <string>
#include "blonda/host.hpp"
#include "blonda/wave.hpp"
#include "blonda/exporter.hpp"

// Som Shell/Sources/NativeAudio.mm men för macOS: ingen AVAudioSession, samplingsfrekvensen kommer från utgången.
// Ljudtråden anropar bara host->render (ingen allokering, inga lås).
@implementation StudioEngine {
    std::shared_ptr<blonda::Host> _host;
    std::shared_ptr<blonda::ExportJob> _pageExport;
    AVAudioEngine *_engine;
    AVAudioSourceNode *_source;
    std::shared_ptr<std::atomic<double>> _load, _peak;
    NSString *_json;      // senaste projektet (laddas om om samplingsfrekvensen ändras)
    double _loadedRate;
    id _observer;
}

+ (instancetype)shared { static StudioEngine *e; static dispatch_once_t once; dispatch_once(&once, ^{ e = [StudioEngine new]; }); return e; }

- (instancetype)init {
    if ((self = [super init])) {
        _host = std::make_shared<blonda::Host>();
        _load = std::make_shared<std::atomic<double>>(0.0);
        _peak = std::make_shared<std::atomic<double>>(0.0);
    }
    return self;
}

- (void)dealloc { if (_observer) [NSNotificationCenter.defaultCenter removeObserver:_observer]; }

- (BOOL)start {
    if (_engine.isRunning) return YES;
    _engine = [AVAudioEngine new];
    double sr = [_engine.outputNode outputFormatForBus:0].sampleRate;
    if (!(sr > 8000)) sr = 48000;
    _host->sampleRate = (float)sr;
    AVAudioFormat *fmt = [[AVAudioFormat alloc] initStandardFormatWithSampleRate:sr channels:2];
    std::shared_ptr<blonda::Host> host = _host; std::shared_ptr<std::atomic<double>> load = _load, peak = _peak;
    static mach_timebase_info_data_t tb; if (!tb.denom) mach_timebase_info(&tb);
    _source = [[AVAudioSourceNode alloc] initWithFormat:fmt renderBlock:^OSStatus(BOOL *isSilence, const AudioTimeStamp *ts, AVAudioFrameCount frames, AudioBufferList *out) {
        if (frames == 0 || out->mNumberBuffers == 0) return noErr;
        const uint64_t t0 = mach_absolute_time();
        float *L = (float *)out->mBuffers[0].mData;
        float *R = out->mNumberBuffers > 1 ? (float *)out->mBuffers[1].mData : L;
        host->render(L, R, (int)frames);
        float pk = 0; for (AVAudioFrameCount i = 0; i < frames; ++i) pk = std::max(pk, std::max(std::fabs(L[i]), std::fabs(R[i])));
        peak->store(std::max((double)pk, peak->load(std::memory_order_relaxed) * .97), std::memory_order_relaxed);
        const double used = (double)(mach_absolute_time() - t0) * tb.numer / tb.denom / 1e9, avail = frames / sr;
        double prev = load->load(std::memory_order_relaxed); if (!std::isfinite(prev)) prev = 0;
        const double r = used / avail; if (std::isfinite(r)) load->store(prev + (r - prev) * .02, std::memory_order_relaxed);
        return noErr;
    }];
    [_engine attachNode:_source];
    [_engine connect:_source to:_engine.mainMixerNode format:fmt];
    [_engine prepare];
    NSError *err = nil;
    const BOOL ok = [_engine startAndReturnError:&err];
    if (!ok) NSLog(@"STUDIO: ljudet startade inte: %@", err);
    // Byts utgång (hörlurar, ljudkort) startas motorn om; projektet laddas om om frekvensen ändrats.
    if (!_observer) {
        __weak StudioEngine *weakSelf = self;
        _observer = [NSNotificationCenter.defaultCenter addObserverForName:AVAudioEngineConfigurationChangeNotification object:nil queue:NSOperationQueue.mainQueue usingBlock:^(NSNotification *n) {
            StudioEngine *s = weakSelf; if (!s || n.object != s->_engine) return;
            [s rebuild];
        }];
    }
    if (_json && std::fabs(_loadedRate - sr) > 1) [self loadJSON:_json error:nil];
    return ok;
}

- (void)rebuild {
    const BOOL was = _host->isPlaying();
    [_engine stop]; _engine = nil; _source = nil;
    [self start];
    if (was) _host->setPlaying(true);
}

- (BOOL)loadJSON:(NSString *)json error:(NSString **)error {
    std::string err;
    if (!_host->load(std::string(json.UTF8String ?: ""), &err)) { if (error) *error = [NSString stringWithUTF8String:err.c_str()]; return NO; }
    _json = [json copy]; _loadedRate = _host->sampleRate;
    return YES;
}

- (BOOL)updateJSON:(NSString *)json {
    std::string err;
    if (!_host->update(std::string(json.UTF8String ?: ""), &err)) { NSLog(@"STUDIO: projektet gick inte att läsa: %s", err.c_str()); return NO; }
    _json = [json copy];
    return YES;
}

- (void)setPlaying:(BOOL)on { _host->setPlaying(on); }
- (BOOL)playing { return _host->isPlaying(); }
- (NSInteger)currentStep { return _host->currentStep(); }
- (NSInteger)arrangementBar { return _host->arrangementBar(); }
- (double)peak { return _peak->load(std::memory_order_relaxed); }
- (double)load { return _load->load(std::memory_order_relaxed); }
- (double)sampleRate { return _engine.isRunning ? _host->sampleRate : 0; }

- (NSArray<NSNumber *> *)trackPeaks {
    float tp[blonda::kTracks], tr[blonda::kTracks], bp[blonda::kBuses], br[blonda::kBuses];
    _host->meters(tp, tr, bp, br);
    NSMutableArray *a = [NSMutableArray arrayWithCapacity:blonda::kTracks];
    for (int i = 0; i < blonda::kTracks; ++i) [a addObject:@(std::isfinite(tp[i]) ? tp[i] : 0.f)];
    return a;
}

- (NSArray<NSString *> *)missingSamples {
    NSMutableArray *a = [NSMutableArray array];
    const std::string s = _host->missingSamples(); size_t i = 0;
    while (i < s.size()) { size_t j = s.find('\n', i); if (j == std::string::npos) j = s.size(); if (j > i) [a addObject:[NSString stringWithUTF8String:s.substr(i, j - i).c_str()] ?: @""]; i = j + 1; }
    return a;
}
- (void)addSample:(NSString *)sid left:(NSData *)L right:(NSData *)R {
    const int n = (int)std::min(L.length, R.length) / (int)sizeof(float);
    _host->addSample(sid.UTF8String ?: "", (const float *)L.bytes, (const float *)R.bytes, n);   // huvudtråden: banken allokerar här, aldrig i ljudtråden
    _host->rebindSamples();
}
- (NSDictionary *)loadWave:(NSInteger)track preset:(NSData *)bytes files:(NSData * _Nullable (^)(NSString *rel))files {
    blonda::wave::PresetFile pf; std::string err, log;
    const std::string b((const char *)bytes.bytes, bytes.length);
    if (!blonda::wave::readPreset(b, pf, &err)) return @{@"err": [NSString stringWithUTF8String:err.c_str()] ?: @"unreadable"};
    auto s = std::make_unique<blonda::wave::Synth>(); s->prepare(_host->sampleRate);
    s->setPreset(pf, [&](const std::string &rel, std::string &out) {
        NSData *d = files ? files([NSString stringWithUTF8String:rel.c_str()] ?: @"") : nil;
        if (!d) return false; out.assign((const char *)d.bytes, d.length); return true;
    }, &log);
    s->matchLevel(48);   // som SEQ.3 (v445): alla ljud på ungefär samma nivå
    NSString *name = [NSString stringWithUTF8String:s->name.c_str()] ?: @"";
    blonda::wave::Synth *raw = s.release(); std::shared_ptr<blonda::Host> host = _host; const int k = (int)track;
    dispatch_async(dispatch_get_main_queue(), ^{ host->setWave(k, std::unique_ptr<blonda::wave::Synth>(raw)); });
    return @{@"name": name, @"log": [NSString stringWithUTF8String:log.c_str()] ?: @""};
}
- (void)previewSample:(NSString *)sid rate:(float)rate gain:(float)gain { _host->previewSample(std::string(sid.UTF8String ?: ""), rate, gain); }
- (BOOL)hasSample:(NSString *)sid { return _host->hasSample(std::string(sid.UTF8String ?: "")); }
- (void)removeSample:(NSString *)sid { _host->removeSample(std::string(sid.UTF8String ?: "")); }
- (void)exportJSON:(NSString *)json plan:(NSArray<NSArray<NSString *> *> *)plan secs:(double)secs song:(BOOL)song
          progress:(void (^)(double))progress completion:(void (^)(NSData *, NSString *))completion {
    auto job = std::make_shared<blonda::ExportJob>();
    job->json = json.UTF8String ?: "{}"; job->secs = secs; job->song = song; job->tail = true;
    for (NSArray<NSString *> *it in plan) if (it.count >= 2) { blonda::ExportItem e; e.k = it[0].UTF8String ?: ""; e.file = it[1].UTF8String ?: ""; job->plan.push_back(e); }
    void (^prog)(double) = [progress copy];
    job->progress = [prog](double v) { dispatch_async(dispatch_get_main_queue(), ^{ if (prog) prog(v); }); };
    const float sr = _host->sampleRate;
    std::string err;
    std::shared_ptr<blonda::Host> h(blonda::exportPrepare(*job, *_host, sr, &err).release());   // huvudtråden: kopierar samplingarna och Wave-ljuden
    if (!h) { NSString *m = [NSString stringWithUTF8String:err.c_str()] ?: @"export failed"; completion(nil, m); return; }
    void (^done)(NSData *, NSString *) = [completion copy];
    dispatch_async(dispatch_get_global_queue(QOS_CLASS_USER_INITIATED, 0), ^{
        std::string e2;
        std::vector<uint8_t> z = blonda::exportRun(*job, *h, sr, &e2);
        h->shutdown();
        NSData *d = z.empty() ? nil : [NSData dataWithBytes:z.data() length:z.size()];
        NSString *m = z.empty() ? ([NSString stringWithUTF8String:e2.c_str()] ?: @"export failed") : nil;
        dispatch_async(dispatch_get_main_queue(), ^{ done(d, m); });
    });
}
- (void)clearWave:(NSInteger)track { _host->setWave((int)track, nullptr); }
- (void)knob:(NSString *)key value:(float)value { _host->knob(key.UTF8String, value); }

- (void)noteOn:(NSInteger)track note:(NSInteger)note velocity:(float)velocity { _host->noteOn((int)track, (int)note, velocity); }
- (void)noteOff:(NSInteger)track note:(NSInteger)note { _host->noteOff((int)track, (int)note); }
// ---- SEQ.3-sidan (kopierat från Shell/Sources/NativeAudio.mm, samma motor) ----
- (void)setPlaying:(BOOL)on in:(double)delay preroll:(double)pre { _host->setPlayingIn(on, delay, pre); }
- (void)playAtEngineTime:(double)t { _host->setPlayingAtFrame((long long)llround(t * _host->sampleRate)); }
- (double)engineTime { return (double)_host->blockFrame() / _host->sampleRate; }
- (void)note:(NSInteger)track note:(NSInteger)note velocity:(float)vel on:(BOOL)on atEngineTime:(double)t { _host->noteAt((int)track, (int)note, vel, on, (long long)llround(t * _host->sampleRate)); }
- (void)clipQueue:(NSString *)json { _host->clipQueue(std::string(json.UTF8String ?: "")); }
- (void)livePerform:(BOOL)on f:(float)f fx:(float)fx { _host->perform(on, f, fx); }
- (void)beatRepeat:(NSInteger)mode div:(NSInteger)div { _host->beatRepeat((int)mode, (int)div); }
- (void)stxLive:(NSInteger)fx on:(BOOL)on { _host->stxLive((int)fx, on); }
- (void)dunkAudition:(NSInteger)ch track:(NSInteger)track vel:(float)vel tune:(float)tune delay:(double)delay { _host->dunkAudition((int)ch, (int)track, vel, tune, delay); }
- (void)previewSample:(NSString *)sid rate:(float)rate gain:(float)gain off:(double)off dur:(double)dur { _host->previewSample(std::string(sid.UTF8String ?: ""), rate, gain, off, dur); }
- (void)glitchPads:(NSInteger)src mods:(NSInteger)mods slice:(float)sl value:(float)p gate:(float)gs bits:(NSInteger)cb { _host->glitchPads((int)src, (int)mods, sl, p, gs, (int)cb); }
- (NSString *)takeWants { return [NSString stringWithUTF8String:_host->takeWants().c_str()] ?: @""; }
- (NSDictionary *)pageMeters:(NSInteger)n {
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
- (void)pageExportJSON:(NSString *)json plan:(NSArray<NSDictionary *> *)plan secs:(double)secs song:(BOOL)song tail:(BOOL)tail
              progress:(void (^)(double))progress done:(void (^)(NSData * _Nullable, NSString * _Nullable))done {
    if (_pageExport) _pageExport->cancel = true;
    auto job = std::make_shared<blonda::ExportJob>(); job->json = json.UTF8String ?: ""; job->secs = std::max(0.25, std::min(1800.0, secs)); job->song = song; job->tail = tail;
    for (NSDictionary *p in plan) { blonda::ExportItem it; it.k = [p[@"k"] UTF8String] ?: ""; it.file = [p[@"file"] UTF8String] ?: "x.wav"; it.hide = [p[@"hide"] boolValue]; job->plan.push_back(it); }
    auto lastSent = std::make_shared<double>(-1);
    void (^prog)(double) = [progress copy];
    job->progress = [prog, lastSent](double v) { if (v - *lastSent < .01 && v < 1) return; *lastSent = v; dispatch_async(dispatch_get_main_queue(), ^{ if (prog) prog(v); }); };
    _pageExport = job;
    const float sr = _host->sampleRate > 0 ? _host->sampleRate : 48000.f; std::string err;
    std::shared_ptr<blonda::Host> h(blonda::exportPrepare(*job, *_host, sr, &err).release());
    void (^fin)(NSData *, NSString *) = [done copy];
    if (!h) { NSString *e = [NSString stringWithUTF8String:err.c_str()]; dispatch_async(dispatch_get_main_queue(), ^{ fin(nil, e.length ? e : @"failed"); }); _pageExport = nullptr; return; }
    __weak StudioEngine *weakSelf = self;
    dispatch_async(dispatch_get_global_queue(QOS_CLASS_USER_INITIATED, 0), ^{
        std::string e2; std::vector<uint8_t> zip = blonda::exportRun(*job, *h, sr, &e2);
        h->shutdown();
        NSData *d = (zip.empty() || job->cancel) ? nil : [NSData dataWithBytes:zip.data() length:zip.size()];
        NSString *es = e2.empty() ? nil : [NSString stringWithUTF8String:e2.c_str()];
        dispatch_async(dispatch_get_main_queue(), ^{ StudioEngine *s = weakSelf; if (s && s->_pageExport == job) s->_pageExport = nullptr; fin(d, es); });
    });
}
- (void)cancelPageExport { if (_pageExport) _pageExport->cancel = true; }
@end
