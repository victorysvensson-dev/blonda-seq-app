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

## Inte med än (påverkar)
- **Samplingar** (trumljud som är samplingar, loopar) och **Wave/Serum-ljud** laddas inte än – de spåren hörs inte.
  Kräver att STUDIO läser biblioteket som `Shell/Sources/LibraryBridge.swift` gör och anropar `Host::addSample` /
  `loadWave`. Nästa steg.
- Ljudregioner (ljudfiler i arrangemanget), mönster/Orbit/loopar som pluggar, AU-pluggar, export.
- Syntharnas reglage (ljuddesign) finns bara i SEQ.3-appen än.
- TestFlight/App Store: kräver en egen app-post i App Store Connect (`se.blonda.studio`). Tills dess byggs en
  ad hoc-signerad app av CI (`.github/workflows/studio.yml`) som läggs på Victorys Mac.

## Bygga
`brew install xcodegen && cd Studio && xcodegen && open Studio.xcodeproj` · CI: `studio.yml` (bygger, självtest,
skärmbild, appen på grenen `studio-mac-<gren>`).
