# BLONDA STUDIO – SEQ.3 som riktigt Mac-program

Beslut (dec 2026): Mac-delen byggs som ett eget program med Apples verktyg (AppKit + Swift), inte JUCE och inte
webbsidan i ett skal. iPad/iPhone fortsätter med SEQ.3-appen (Shell/) för idéer; STUDIO är där låten görs klar.

## Hur det hänger ihop
- **Ljudet:** samma C++-motor som SEQ.3-appen (`Core/`, `blonda::Host`). Bryggan är `Sources/StudioEngine.mm`
  (som `Shell/Sources/NativeAudio.mm`, men för macOS: ingen AVAudioSession). Ljudtråden anropar bara `host->render`.
- **Projektet:** samma JSON som webben/iPad sparar. STUDIO läser och skriver SEQ.3:s exportformat
  (`{blonda:'seq3', v, name, data}`, filändelse `.blonda.json`), så en fil kan gå fram och tillbaka mellan iPad och Mac.
  Fält som STUDIO inte känner till behålls orörda (`StudioProject.S` är hela ordboken).
- **Ändringar:** varje redigering gör `checkpoint()` (ångra) → ändrar → `commit()`. `commit()` skickar hela projektet
  till motorn med `Host::update` (utan att stoppa uppspelningen) en gång per varv i huvudloopen och ritar om vyerna.
- **Spelhuvudet:** `PlayClock` läser motorns steg en gång per skärmbild och räknar fram en jämn position.
  `Host::arrangementBar()` lades till i Core för detta (påverkar inte ljudet).
- **Mätare:** läses bara i `PlayClock` (motorn nollställer topparna vid läsning).

## Version 1 (den här)
- Transport: spela/stoppa (mellanslag var fokus än är, utom i textfält), tempo, position, mönster A–D, ARR, LOOP, ny del.
- Arrangemang som i Logic: spår × delar, varje ruta är spårets mönster i delen (MIDI-region). Klick öppnar den i
  redigeraren; alt-klick tystar spåret i delen; dra delens kant = längd; högerklick: mönster, döp om, duplicera,
  infoga, ta bort; klick i linjalen = startpunkt; cmd + rullning = zoom.
- Pianorulle: dubbelklick/cmd-klick = ny ton, dra = flytta, alt-dra = kopiera, kanten = längd, ruta = markera,
  pilar, cmd-C/V/X/D/A, Delete, ctrl = fint raster, provlyssning.
- Trumsteg: av/på/accent som SEQ.3, dra för att måla.
- Mixer: nivå, pan, tysta, solo, mätare, master. Även i eget fönster (Visa → Mixer in Own Window) för en andra skärm.
- Ångra/gör om för allt, Öppna/Spara/Spara som, frågar om att spara vid stängning.

## Beslut: SEED och FLÖDE byggs in i STUDIO (dec 2026)
Victory valde att allt blir ett Mac-program i stället för tre som överlappar (SEED SONG, FLÖDE-planen, STUDIO).
- **SEED** (v4): idégeneratorn körs med SEEDs egen kod (`Resources/seedgen.js`, kopierad oförändrad ur SEED SONG
  plus `studioGen()` som skriver en takt i SEQ.3:s format). Knappar i redigeraren: stil, GENERATE, ALL, NEW KEY.
- **FLÖDE** (planen i Docs, "BLONDA FLÖDE – plan för nya musikappen"): blir steg i STUDIO i stället för en egen app:
  1. Packs-biblioteket (Downloads/packs, ~60 000 WAV) som ljudbläddrare + samplingar på trumspår och loopar.
  2. Teorimotorn (ackord per del, röstföring, melodi/bas efter ackorden) – ersätter/utökar SEED-generatorn.
  3. Delar med energikurva och övergångar (STUDIOs arrangemang är redan delar × spår).
  4. Export: stems (24-bit WAV), MIDI med del- och ackordmarkörer (Core har `exporter.hpp`), mastring med MASTER.

## Beslut: allt i SEQ.3 byggs om på riktigt (dec 2026)
Victory: allt ska vara riktigt (C++-ljud, AppKit-vyer), man skapar på iPad/iPhone i SEQ.3 och öppnar samma projekt i STUDIO,
och STUDIO kan allt som SEQ.3 kan och mer. Ljudet finns redan i C++ (Core). Vyerna byggs om här, i SEQ.3:s utseende.
Beskrivningar (rattar, etiketter, intervall, värdeformat) hämtas ur SEQ.3:s egen kod med `tools/studio_specs.py`, så
de två håller ihop. Ordning (bocka av):
- [x] Arrangemang, pianorulle, trumsteg, mixer, export, SOUNDS (packs), idégenerator, NEW SONG (v1–v12)
- [x] SOUND: spårets grundrattar, motorval och motorns rattar i SEQ.3:s sektioner (v13)
- [x] Modulation per motor (LFO 1–2, mod-env, steg-sekvens; ringarna på rattarna) – S.mods (v15)
- [ ] Synthpanelerna: Moog, SH-101 och Bris med egna fronter; Wave-editorn (osc/filter/env/lfo/matrix/fx)
- [x] Steg-inspektören (velocity, sannolikhet, ratchet, accent) och polymeter (spårlängd) (v14)
- [ ] FX-racket (20 effekter) per spår och på master, mastering-kedjan (EQ, multiband, limiter), bussar och pump
- [x] Utseendet som SEQ.3: kort i tre kolumner (orbit, pads, pattern, synths, loops, starter, song, editor) (v18–v33)
- [x] Orbit (ringar, Euclid, SEQ.3:s generator via JavaScriptCore) (v22), pads (v33), loops (v21)
- [x] Starter: idéer, stilar, reglage, lager, rattar, effekter (v24–v32) – via SEQ3Brain (se nedan)
- [ ] Clips (sessionsgrid), Tracker, Glitch, starterns ackordredigering och notvy
- [ ] Sample-editorn, loopar per del, keyboard/ackord (BLONDA Chords), MIDI in/ut/learn, tärning/variation
- [ ] Senare: Suno-modulen, Claude-assistenten, Ableton Link

## Beslut: SEQ3Brain (dec 2026)
SEQ.3:s idékod (Startern, stilar, dice, random kit, variation …) är tusentals rader JS som hänger ihop med resten av sidan.
STUDIO laddar SEQ.3:s egen sida (Resources/seq3page.html, som CI kopierar från Shell/Web/index.html) i en dold, tyst
WKWebView via studioseq3:// och trycker på samma knappar; projektet går in via sidans lagring och hela S kommer tillbaka.
Ljudet spelar alltid C++-motorn. Idéerna blir därför exakt som i SEQ.3 och följer med när SEQ.3 uppdateras.
Självtestet kollar att sidan får STUDIO:s projekt (Orbits kit samma före och efter en idé) och att reglagen fungerar.

## Inte med än (påverkar)
- **Egna importerade ljud** (i SEQ.3:s webblagring) hörs inte än. Ljud ur BLONDA-paketet och Wave-ljud fungerar (v3,
  `SoundLoader.swift`).
- Ljudregioner (ljudfiler i arrangemanget), mönster/Orbit/loopar som pluggar, AU-pluggar, export.
- Syntharnas reglage (ljuddesign) finns bara i SEQ.3-appen än.
- TestFlight/App Store: kräver en egen app-post i App Store Connect (`se.blonda.studio`). Tills dess byggs en
  ad hoc-signerad app av CI (`.github/workflows/studio.yml`) som läggs på Victorys Mac.

## Bygga
`brew install xcodegen && cd Studio && xcodegen && open Studio.xcodeproj` · CI: `studio.yml` (bygger, självtest,
skärmbild, appen på grenen `studio-mac-<gren>`).
