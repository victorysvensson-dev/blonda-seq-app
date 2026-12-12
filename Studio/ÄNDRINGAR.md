# BLONDA STUDIO – ändringar

2026-12-10 · v1 · Första versionen: arrangemang (delar × spår, regioner), pianorulle, trumsteg, mixer (även eget fönster), mellanslag, öppna/spara SEQ.3-filer, ångra.
2026-12-10 · v2 · Tempofältet tar inte längre fokus vid start (mellanslag spelar direkt); pianorullen visar tonerna mitt i bild.
2026-12-11 · v3 · Samplingar ur BLONDA-paketet och Wave (Serum 2-ljud) spelar nu, med SEQ.3:s rattar; File → Choose Sound Pack/Serum Folder; statusraden visar ljud som saknas.
2026-12-11 · v4 · Idégeneratorn från BLONDA SEED i redigeraren: stil, GENERATE (det här spåret), ALL (trummor + bas + lead), NEW KEY.
2026-12-11 · v5 · SOUNDS: ditt packs-bibliotek i STUDIO – sök, typ, hits/loopar, lyssna (pilar), USE ON lägger ljudet på trumspåret.
2026-12-11 · v6 · File → Export Stems & MIDI: stems + mix (24-bit WAV, zip, via Core) och en MIDI-fil med delmarkörer. Core: Wave-ljud följer med i exporten (var tysta förut, även i SEQ.3-appen).
2026-12-11 · v7 · NEW SONG: en hel låt ur teorimotorn – fyra ackord (A–D) med pad i röstföring, keys, bas, lead och trummor, och ett arrangemang med energikurva (intro, bygg, drop, break, outro). Tempo efter stilen.
2026-12-11 · v8 · Mixern i Dot desk-stil (din mixerskiss): grupper DRUMS/SYNTHS, numrerade kanaler, prickmätare, space-ratt, pan, gult masterkort.
2026-12-11 · v9 · SOUNDS: loopar ur biblioteket i SEQ.3:s loopplatser (LOOP 1–4), tempo ur filnamnet eller längden.
2026-12-11 · v10 · Klar för TestFlight: egen ikon, sandlåda (mappar via bokmärken, Hämtade filer och Serum-mappen), BLONDA-paketet inuti TestFlight-versionen, CI laddar upp när appen finns i App Store Connect.
2026-12-11 · v11 · Energikurvan över arrangemanget (Slate + Ash-stil: prickrutnät, kurva av små fyrkanter, lila uppåt, rosa nedåt). Inspirationsbilden ligger i Studio/design/.
2026-12-11 · v12 · SOUNDS säger till när macOS väntar på tillåtelse till Hämtade filer; CPU-texten krockar inte med knapparna; energikurvan skalad mot alla spår.
2026-12-11 · v13 · SOUND: spårets ljud som i SEQ.3 – grundrattar (level, tune, decay, tone, pan, echo, space), välj motor och skruva motorns rattar i SEQ.3:s sektioner (etiketter och värden ur SEQ.3:s egen kod, tools/studio_specs.py). Dubbelklick på ett spårnamn öppnar SOUND. Ångra tillbaka till sparat läge räknas som osparat inte längre.
2026-12-11 · v14 · SOUND: modulation som i SEQ.3 (lfo 1–2, env, steg, slump, anslag): välj källa och dra en ratt, ringar i källans färg; "efter"-kedjan (filter, reso, drive, pan, nivå). Rattarnas bågar ritas rätt. Huvudfönstret minst 1180 brett.
2026-12-11 · v15 · Steg-inspektören som i SEQ.3: högerklick på ett trumsteg – velocity, ratchet 1–4×, chans 100–25 %, accent; stegen visar ratchet och chans.
2026-12-11 · v16 · FX: SEQ.3:s effektrack – master och varje spår, upp till åtta effekter ur biblioteket (30 st), på/av, flytta, ta bort, alla rattar (beskrivningar ur SEQ.3, tools/studio_specs.py). Knappen SOUNDS heter nu LIBRARY.
2026-12-11 · v17 · Polymeter: spårets längd (1–16 steg) som i SEQ.3 – dra strecket efter sista steget i trumstegen.
2026-12-11 · v18 · Utseendet som SEQ.3: SEQ.3:s färger och spårfärger, huvudet (BLONDA + version, tid i prickfont, A–D-pill, arr/loop/+ part/new song, swing och bpm med −/+, runda ikonknappar för vyerna och spela), trumstegen som SEQ.3:s prickrutor med stegnummer, spårnamn i gemener med fyra mätarprickar.
2026-12-11 · v19 · Klippen i arrangemanget har spårets färg med mönstrets bokstav, redigerarens huvud och generatorknappar i gemener som SEQ.3, bpm-rutan visar hela talet.
2026-12-11 · v20 · Huvudfönstret byggt av kort som SEQ.3: pattern (trumsteg, A–D, M/S) och synths till vänster, song (arrangemanget) och ett kort med flikarna roll · sound · fx · mixer · library till höger. Pianorullen visar valt synthspår (eller det senaste).
2026-12-12 · v21 · Loops-kortet som i SEQ.3: fyra platser med på/av, namn med takter och tempo, volym att dra i och ×; en tom plats öppnar biblioteket med loopar. Korten i vänsterkolumnen delar höjden och rullar om det blir trångt.
2026-12-12 · v22 · Orbit-kortet som i SEQ.3 i en egen vänsterkolumn (tre kolumner): åtta ringar för DUNK-ljuden (klicka en prick: slag, accent, av), circle/edit, hits/rotate/length (Euclid), pads, generatorn med SEQ.3:s egen kod (11 stilar, new pattern / new sound / both / clear), fill (håll) och auto fill, low cut och level, M på kortet. Fönstret är minst 1400 brett.
2026-12-12 · v23 · Orbit-kortets hjälptext får plats; CI tar skärmbilden när självtestet är klart.
2026-12-12 · v24 · Starter-kortet överst i högerkolumnen: ackordcirkeln (fyra lager, 64 steg), ackordet som spelas, stilen med ‹ ›, new idea / new chords / new groove / new sounds och ackorden per takt. Idéerna görs av SEQ.3:s egen kod (sidan laddas tyst i bakgrunden, SEQ3Brain) och skrivs som toner i synthspåren som i SEQ.3.
2026-12-12 · v25 · Korten klipper sitt innehåll (starter-cirkeln ritade över kortets huvud) och starter-kortet följer kortets storlek.
2026-12-12 · v26 · Starter-kortet får SEQ.3:s reglage: tone, scale, chord, rhythm, sound, mode, top, form (−/+), lagren och on, rattarna (tone, length, drive, tape, echo, room, width, pump, tail, atmos, volume) och effekterna (prick = med i loopen). Kortet rullar när det är lågt.
2026-12-12 · v27 · Starterns knappar köas i stället för att ignoreras när SEQ.3-sidan redan arbetar (första läsningen av reglagen tog bort den första idén).
2026-12-12 · v28 · SEQ.3-sidan bakom Startern får STUDIO:s projekt via en egen lagring i minnet (WebKit gav sidan inget projekt, så en idé kunde ersätta Orbit och trummor med SEQ.3:s start). Självtestet kollar att projektet följer med.
2026-12-12 · v29 · SEQ.3-sidan bakom Startern laddas från en egen adress (studioseq3://, som SEQ.3-appens blonda://) så att dess lagring fungerar och projektet följer med.
2026-12-12 · v30 · Sidan bakom Startern tar bara med idéernas inställningar mellan omladdningar, inte SEQ.3:s projektbibliotek (det öppnade sidans gamla projekt i stället för STUDIO:s).
2026-12-12 · v31 · Knapparna under pattern-kortet som i SEQ.3 (+ drum, −, dice, random kit, variation, move, clear track, undo, redo) och under synths (new chords, + synth, −), gjorda av SEQ.3:s egen kod på det valda spåret. Korten placerar sina rullvyer själva. Sandlådan tillåter WKWebView (nätverk ut) för TestFlight-bygget.
2026-12-12 · v32 · Rättat: om STUDIO ändrade projektet medan SEQ.3-sidan laddades kunde nästa idé utgå från det gamla projektet (Orbit och trummor tillbaka). Startern läser sina reglage först när inget spelas.
2026-12-12 · v33 · Pads-kortet under orbit som i SEQ.3: en pad per trumspår med ljudets namn, tryck spelar och väljer spåret, lyser när spåret slår; random kit. Knapparna under korten får plats (ångra/gör om finns i menyn, ⌘Z).
2026-12-12 · v34 · TestFlight igen: bygget tar bort gamla engångscertifikat som CI lämnat kvar (äldre än 3 timmar) när Apples gräns är nådd.
2026-12-12 · v35 · SEQ.3-fönstret: SEQ.3:s egen yta (samma kod som SEQ.3-appen) i ett eget fönster som spelar genom STUDIO:s C++-motor, med samma brygga som SEQ.3-appen. DAW-fönstret (arrangemang, pianorulle, mixer, export, bibliotek) bredvid – gärna på en andra skärm. Fönster ▸ SEQ.3 (⌘1) / DAW (⌘2). Projektet är detsamma i båda.
2026-12-12 · v36 · DAW-fönstret har bara DAW-delarna (song med arrangemanget, editorn med roll · sound · fx · mixer · library); SEQ.3:s kort finns i SEQ.3-fönstret. MIDI i SEQ.3-fönstret med SEQ.3-appens CoreMIDI-brygga (in, ut, klocka, porten BLONDA SEQ3).
2026-12-12 · v37 · DAW-fönstrets huvud: vyernas runda knappar borttagna (flikarna i editor-kortet gör samma sak), i stället en knapp till SEQ.3-fönstret; inget överlappar när fönstret är smalt.
2026-12-12 · v38 · make song: STUDIO gör en hel låt själv – SEQ.3:s egen idé (ackord, trummor, Orbit, Starter, ljud) och ett arrangemang med energikurva: intro, build, drop, break, build 2, drop 2 (ibland break 2 och drop 3), outro. Fill före varje drop (kick och bas ut sista takten), turn i slutet av droppar (kicken ut), slagverksfill sist i breaken, loopar bara i droppar, Orbit fyller var 8:e takt. Ackordföljden A–D går runt takt för takt.
2026-12-12 · v39 · make song: längre intro (intro med kick innan build), runt 3 minuter.
2026-12-12 · v40 · SEQ.3-fönstret med SEQ.3 v456: teman gray · dark · light med BLONDA MASTERs färger.
