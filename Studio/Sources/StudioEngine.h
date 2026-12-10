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
- (void)noteOn:(NSInteger)track note:(NSInteger)note velocity:(float)velocity NS_SWIFT_NAME(noteOn(track:note:velocity:));
- (void)noteOff:(NSInteger)track note:(NSInteger)note NS_SWIFT_NAME(noteOff(track:note:));
@end

NS_ASSUME_NONNULL_END
