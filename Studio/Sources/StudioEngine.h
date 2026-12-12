// BLONDA STUDIO – bryggan till C++-ljudmotorn (Core: blonda::Host), samma motor som SEQ.3-appen spelar med.
// Projektet skickas som SEQ.3-JSON (samma format som webben sparar). Allt här anropas från huvudtråden.
#import <Foundation/Foundation.h>

NS_ASSUME_NONNULL_BEGIN

@interface StudioEngine : NSObject
+ (instancetype)shared;
/// Startar ljudet (standardutgången). Laddar om senaste projektet om samplingsfrekvensen ändrats.
- (BOOL)start;
/// Nytt projekt: bygger motorn från början (används när en fil öppnas).
- (BOOL)loadJSON:(NSString *)json error:(NSString * _Nullable * _Nullable)error;
/// Ändrat projekt: går till den spelande motorn utan att stoppa den.
- (BOOL)updateJSON:(NSString *)json;
- (void)setPlaying:(BOOL)on;
@property (readonly) BOOL playing;
/// Steget som hörs nu (0–15), -1 när det är stoppat.
@property (readonly) NSInteger currentStep;
/// Takten i arrangemanget som spelas (schemaläggs lite före ljudet), -1 utanför arrangemanget.
@property (readonly) NSInteger arrangementBar;
@property (readonly) double peak;
@property (readonly) double sampleRate;
@property (readonly) double load;
/// Toppvärden per spår (24) sedan förra anropet.
- (NSArray<NSNumber *> *)trackPeaks;
/// Samplingar som projektet använder men som motorn inte har än (id:n).
- (NSArray<NSString *> *)missingSamples;
/// En sampling till motorn: float32 vänster/höger i motorns samplingsfrekvens. Binds in direkt.
- (void)addSample:(NSString *)sid left:(NSData *)left right:(NSData *)right NS_SWIFT_NAME(addSample(_:left:right:));
/// Ett Serum 2-ljud (BLONDA WAVE) på melodispår 0–7. Läses och byggs utanför huvudtråden; `files` hämtar vågtabeller.
- (NSDictionary *)loadWave:(NSInteger)track preset:(NSData *)bytes files:(NSData * _Nullable (^)(NSString *rel))files NS_SWIFT_NAME(loadWave(track:preset:files:));
- (void)clearWave:(NSInteger)track NS_SWIFT_NAME(clearWave(track:));
/// Ett reglage direkt till motorn (t.ex. Wave: "w.<spår>.<namn>").
- (void)knob:(NSString *)key value:(float)value NS_SWIFT_NAME(knob(_:value:));
/// Förhandslyssning av en sampling i banken (tomt id stoppar).
- (void)previewSample:(NSString *)sid rate:(float)rate gain:(float)gain NS_SWIFT_NAME(previewSample(_:rate:gain:));
- (BOOL)hasSample:(NSString *)sid NS_SWIFT_NAME(hasSample(_:));
- (void)removeSample:(NSString *)sid NS_SWIFT_NAME(removeSample(_:));
/// Export: renderar projektet offline (en egen motor, snabbare än realtid) till en zip med 24-bit WAV.
/// plan: [[nyckel, filnamn], …] med nycklar som SEQ.3:s export ("mix", "trk-<spår>"). Svaret kommer på huvudtråden.
- (void)exportJSON:(NSString *)json plan:(NSArray<NSArray<NSString *> *> *)plan secs:(double)secs song:(BOOL)song
          progress:(void (^)(double))progress completion:(void (^)(NSData * _Nullable zip, NSString * _Nullable error))completion
          NS_SWIFT_NAME(export(json:plan:secs:song:progress:completion:));
- (void)noteOn:(NSInteger)track note:(NSInteger)note velocity:(float)velocity NS_SWIFT_NAME(noteOn(track:note:velocity:));
- (void)noteOff:(NSInteger)track note:(NSInteger)note NS_SWIFT_NAME(noteOff(track:note:));
// ---- SEQ.3-sidan (SEQ3Window): samma anrop som SEQ.3-appens NativeAudio, på samma motor som STUDIO ----
- (void)setPlaying:(BOOL)on in:(double)delay preroll:(double)pre NS_SWIFT_NAME(setPlaying(_:in:preroll:));
- (void)playAtEngineTime:(double)t NS_SWIFT_NAME(playAtEngineTime(_:));
@property (readonly) double engineTime;
- (void)note:(NSInteger)track note:(NSInteger)note velocity:(float)vel on:(BOOL)on atEngineTime:(double)t NS_SWIFT_NAME(note(track:note:velocity:on:atEngineTime:));
- (void)clipQueue:(NSString *)json;
- (void)livePerform:(BOOL)on f:(float)f fx:(float)fx;
- (void)beatRepeat:(NSInteger)mode div:(NSInteger)div;
- (void)stxLive:(NSInteger)fx on:(BOOL)on;
- (void)dunkAudition:(NSInteger)ch track:(NSInteger)track vel:(float)vel tune:(float)tune delay:(double)delay;
- (void)previewSample:(NSString *)sid rate:(float)rate gain:(float)gain off:(double)off dur:(double)dur;
- (void)glitchPads:(NSInteger)src mods:(NSInteger)mods slice:(float)sl value:(float)p gate:(float)gs bits:(NSInteger)cb;
- (NSString *)takeWants;
- (NSDictionary *)pageMeters:(NSInteger)n NS_SWIFT_NAME(pageMeters(_:));
/// SEQ.3-sidans export: plan [{k, file, hide}] som sidan planerar den
- (void)pageExportJSON:(NSString *)json plan:(NSArray<NSDictionary *> *)plan secs:(double)secs song:(BOOL)song tail:(BOOL)tail
              progress:(void (^)(double))progress done:(void (^)(NSData * _Nullable zip, NSString * _Nullable error))done
    NS_SWIFT_NAME(pageExport(json:plan:secs:song:tail:progress:done:));
- (void)cancelPageExport;
@end

NS_ASSUME_NONNULL_END
