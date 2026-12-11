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
@end
