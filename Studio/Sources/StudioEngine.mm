#import "StudioEngine.h"
#import <AVFoundation/AVFoundation.h>
#include <mach/mach_time.h>
#include <atomic>
#include <memory>
#include <algorithm>
#include <cmath>
#include <string>
#include "blonda/host.hpp"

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

- (void)noteOn:(NSInteger)track note:(NSInteger)note velocity:(float)velocity { _host->noteOn((int)track, (int)note, velocity); }
- (void)noteOff:(NSInteger)track note:(NSInteger)note { _host->noteOff((int)track, (int)note); }
@end
