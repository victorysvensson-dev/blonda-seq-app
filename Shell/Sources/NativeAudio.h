// The C++ sound engine (Core/: Seq3 + Host) in the SEQ.3 app – "native audio". The page stays the editor and
// sends its project; the engine plays it in the system's audio thread (AVAudioEngine, 48 kHz).
#import <Foundation/Foundation.h>

NS_ASSUME_NONNULL_BEGIN
@interface NativeAudio : NSObject
+ (instancetype)shared;
@property (nonatomic, readonly) BOOL running;
- (BOOL)start:(NSError **)error;
- (void)stop;
/// after the background, an interruption or an audio change: if it is on but stopped, build the engine again
/// (at most once a second; called also from the status timer)
- (void)resumeIfNeeded;
/// how many times the engine has been built again since the start
@property (nonatomic, readonly) NSInteger restarts;
/// the page's project (the web S object as JSON); the first one loads, later ones update the running engine
- (BOOL)setProjectJSON:(NSString *)json error:(NSError **)error;
- (void)setPlaying:(BOOL)on;
/// a sample from the page (float32 L and R at the engine's rate); the engine binds it where the project uses it
- (void)addSample:(NSString*)sid left:(NSData*)L right:(NSData*)R NS_SWIFT_NAME(addSample(_:left:right:));
- (BOOL)hasSample:(NSString*)sid;
/// instrument notes the engine played without having them ("ins:<name>:<note>", comma separated); empty when none
- (NSString*)takeWants;
/// start with the first step at this engine time (seconds of the engine's clock, see engineTime)
- (void)playAtEngineTime:(double)t NS_SWIFT_NAME(playAtEngineTime(_:));
/// the engine's own clock: seconds of sound it has made (the page's clock follows it)
@property (nonatomic, readonly) double engineTime;
/// start `delay` seconds from now with its first step `preroll` seconds after that, so the sound starts on the page's step
- (void)setPlaying:(BOOL)on in:(double)delay preroll:(double)pre NS_SWIFT_NAME(setPlaying(_:in:preroll:));
/// a note played live (pads, keyboard): track 0..23, note, velocity 0..1
- (void)noteOn:(NSInteger)track note:(NSInteger)note velocity:(float)vel NS_SWIFT_NAME(noteOn(track:note:velocity:));
- (void)noteOff:(NSInteger)track note:(NSInteger)note NS_SWIFT_NAME(noteOff(track:note:));
- (void)knob:(NSString *)key value:(float)v NS_SWIFT_NAME(knob(_:value:));
/// a live note at a time on the engine's clock (engineTime, seconds): note repeat and other notes played ahead
- (void)note:(NSInteger)track note:(NSInteger)note velocity:(float)vel on:(BOOL)on atEngineTime:(double)t NS_SWIFT_NAME(note(track:note:velocity:on:atEngineTime:));
/// the clip grid's queue as JSON (see Host::clipQueue)
- (void)clipQueue:(NSString*)json;
/// the page's glitch pads (src 0 = none, mods bit 6 crush / bit 7 gate; slice and gate in steps; value 0 = default; bits 0 = default)
/// the live card: XY pad (f −1..1, fx 0..1) and beat repeat (mode 1 engage, 2 change, 0 release; div 0–8)
- (void)livePerform:(BOOL)on f:(float)f fx:(float)fx;
- (void)beatRepeat:(NSInteger)mode div:(NSInteger)div;
/// a Starter fx held on the page (1–5, 7, 8)
- (void)stxLive:(NSInteger)fx on:(BOOL)on;
/// a DUNK channel played once, into a track (−1: past the tracks)
- (void)dunkAudition:(NSInteger)ch track:(NSInteger)track vel:(float)vel tune:(float)tune delay:(double)delay;
/// the sample library's preview: a sample already sent with sample:…, played once (an empty id stops it)
- (void)previewSample:(NSString*)sid rate:(float)rate gain:(float)gain;
/// the sample editor: from a point (seconds) for at most dur seconds
- (void)previewSample:(NSString*)sid rate:(float)rate gain:(float)gain off:(double)off dur:(double)dur;
- (void)glitchPads:(NSInteger)src mods:(NSInteger)mods slice:(float)sl value:(float)p gate:(float)gs bits:(NSInteger)cb;
/// (v440) BLONDA WAVE: a Serum 2 preset (its bytes) for melodic track k; `files` reads a file the preset names, relative to
/// the Serum 2 presets folder ("Tables/Analog/Acid.wav"). Call on a background queue: it parses and builds the wavetables
/// there, then hands the synth to the engine on the main queue. Returns name, log (missing files, unsupported parts) and err.
- (NSDictionary *)loadWave:(NSInteger)track preset:(NSData *)bytes trim:(nullable NSNumber *)trim files:(NSData * _Nullable (^)(NSString *rel))files NS_SWIFT_NAME(loadWave(track:preset:trim:files:));
- (void)clearWave:(NSInteger)track NS_SWIFT_NAME(clearWave(track:));
/// loudest sample the engine sent to the speakers lately (0..1+), and the rate it runs at
@property (nonatomic, readonly) double peak;
@property (nonatomic, readonly) double sampleRate;
@property (nonatomic, readonly) BOOL playing;
@property (nonatomic, readonly) NSInteger currentStep;
/// share of the audio time the engine used in the last second (0..1)
@property (nonatomic, readonly) double load;
/// Export (the web export records the page, which is silent while the engine plays): a second engine renders the project
/// offline on a background queue, tapped as the web export taps it, and packs the same 24-bit WAVs in a zip.
/// plan: [{k, file, hide}] as the page plans it. progress (0..1) and done come on the main queue; done gets nil when cancelled.
- (void)exportJSON:(NSString *)json plan:(NSArray<NSDictionary *> *)plan secs:(double)secs song:(BOOL)song tail:(BOOL)tail
          progress:(void (^)(double))progress done:(void (^)(NSData * _Nullable zip, NSString * _Nullable error))done
    NS_SWIFT_NAME(exportAudio(json:plan:secs:song:tail:progress:done:));
- (void)cancelExport;
/// (v539) Capture: the master's last secs (the engine always keeps ~87 s) as a 16-bit stereo WAV; empty when nothing has played
- (NSData *)captureWav:(double)secs NS_SWIFT_NAME(captureWav(secs:));
/// The page's meters (its analysers hear nothing while the engine plays): the last n master samples (Float32, left then right,
/// base64 in "s"), and per track / bus the peak since the last call ("tp", "bp") and the rms now ("tr", "br").
- (NSDictionary *)meters:(NSInteger)n NS_SWIFT_NAME(meters(scope:));
/// (v511) PLUG modules in the engine (Core/include/blonda/plug.hpp, plugjs.hpp): a stranger's JavaScript module runs on
/// its own thread (JavaScriptCore) and its sound joins the engine's dry mix. Slot k 0..3.
- (void)plugLoad:(NSInteger)k code:(NSString *)code NS_SWIFT_NAME(plugLoad(_:code:));
- (void)plugKill:(NSInteger)k NS_SWIFT_NAME(plugKill(_:));
- (void)plugParam:(NSInteger)k id:(NSString *)pid value:(double)v NS_SWIFT_NAME(plugParam(_:id:value:));
/// notes from track (−1 none), level 0..2, insert (the sending tracks leave the mix), each track's send 0..1 (24 numbers)
- (void)plugRoute:(NSInteger)k from:(NSInteger)from level:(float)lv insert:(BOOL)ins sends:(NSArray<NSNumber *> *)sends NS_SWIFT_NAME(plugRoute(_:from:level:insert:sends:));
/// what the modules said since the last call: [{k, t: info|err|log|stat, m}]
- (NSArray<NSDictionary *> *)plugTake;
/// (v515) each slot's peak since the last call (0..1+) and its MIDI message count: [[peak, midi] × 4]
- (NSArray<NSArray<NSNumber *> *> *)plugActivity;
/// a module's MIDI out: the bytes and when (host clock, mach ticks); called on the PLUG thread
@property (nonatomic, copy, nullable) void (^plugMidi)(NSData *bytes, uint64_t ticks);
/// (v513) the PLUG slots for the next export: [{k, code, from, lv, ins, sends:[24], vals:{id: v}}] (taken by exportJSON)
@property (nonatomic, copy, nullable) NSArray<NSDictionary *> *exportPlug;
@end
NS_ASSUME_NONNULL_END
