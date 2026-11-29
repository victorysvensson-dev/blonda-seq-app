# SEQ.3 – ändringslogg

En rad per version, nyast först, så att alla chattar ser vad som ändrats. Skriv en rad här i samma commit som varje ny
version (datum · version · vad som ändrats). Detaljerna står i commit-meddelandet och i kommentaren överst i den bit som
ändrats. Vad C++-motorn har och saknar står i `NATIVE.md`.

Versioner före v283 (när koden delades upp i `seq3/src/`) beskrivs i kommentarerna överst i varje bit, med versionsnummer.

- 2026-11-29 · SEQ.3 v315 (iPad test): native audio plays the FX rack on the master and on every track, all 20 effects, as the page
- 2026-11-29 · SEQ.3 v314 (iPad test): native audio keeps the sounds chosen in the glitch card (tracks, Starter, loops) out of the glitch, as the page: the glitch works on the rest and they pass clean
- 2026-11-29 · SEQ.3 v313 (iPad test): native audio plays the written glitches (glitch sequence), the glitch pads live and each effect's chosen value (speed, stop length, bits, slice); note repeat and other notes played ahead land exactly on the engine's clock instead of by timer
- 2026-11-29 · SEQ.3 v312 (iPad test): native audio plays the arrangement (DAW mode): sections in order from the chosen bar, each section's pattern, its mutes landing exactly on its bar, loops on/off per section, loop or stop at the end
- 2026-11-29 · SEQ.3 v311 (iPad test): native audio plays the recorded knob moves (S.mot) itself, four values a step on the exact sample (engines, Simple, Sample+, analog per track, track sound, track FX, master, the Starter's x.k knobs); the page still turns its knobs on screen but no longer sends those turns back while playing (at stop it sends the last values). Not yet: moves on bris and the Starter's own layers
- 2026-11-29 · SEQ.3 v310 (iPad test): native audio plays Simple's modulation (S.mods.enkel, applied per step as the page does: the engine knobs, then the note's knobs) and glides (each note in a glide starts at the last one's pitch, the last one is cut), and Sample+'s modulation of its envelope knobs. Not yet: Sample+'s filter/drive/pan/level modulation chain
- 2026-11-29 · SEQ.3 v309 (iPad test): native audio plays Sample+ (msx): each synth track's multisampled instrument (regions by key, loop, attack · decay · sustain · release); the page sends the regions like samples. Sample+ modulation not yet (listed in the panel)
- 2026-11-29 · SEQ.3 v308 (iPad test): native audio plays Simple's rendered instruments (rhodes, flygel, gitarr, marimba, vibrafon, kalimba, fingerbas, dx-piano, dx-klocka, dx-mallet, korn, dx-bas): the page renders the notes at the engine's rate and sends them; the engine asks for each note it plays that it does not have yet and meanwhile plays the nearest one pitched (as the page does)
- 2026-11-29 · SEQ.3 v307 (iPad test): native audio plays the Simple engine (enkel: all 17 synth recipes, per-track chain, the Starter's shared glue with drive, filter, chorus, tape, echo, room, pump) and the Sampler (smp: the Starter's two sample slots, kits and sliced samples; the page sends the slot sounds). Echo/room only once the page has built the Starter engine, as on the web. Not yet: Simple's rendered instruments (play as juno), Simple modulation and glides
- 2026-11-28 · SEQ.3 v306 (iPad test): native audio gets the project's samples (drum one-shots, loops) from the page, once each, resampled to the engine's rate; same level as the page (within 0.1 dB)
- 2026-11-28 · SEQ.3 v305 (iPad test): native audio plays the synth modulation (S.mods: LFOs, mod envelope, steps, random, velocity → efter chain and engine params), within 0.1 dB of the page; not yet on bris
- 2026-11-28 · SEQ.3 v304 (iPad test): fixed an error thrown every frame by the master analysis meter (round meter with a negative radius when its box is small); NATIVE.md and this log added
- 2026-11-28 · SEQ.3 v303 (iPad test): the native panel lists what the C++ engine doesn't play yet
- 2026-11-28 · SEQ.3 v302 (iPad test): native audio has the same balance as the page
- 2026-11-27 · SEQ.3 v301: Swift name for playAtEngineTime (fix the app build)
- 2026-11-27 · SEQ.3 v301 (iPad test): with native audio the page runs on the engine's clock
- 2026-11-27 · SEQ.3 v300 (iPad test): native audio keeps the screen in step
- 2026-11-27 · SEQ.3 v299 (iPad test): native audio builds its engine again when iOS stops it
- 2026-11-27 · SEQ.3 v298 (iPad test): native audio follows play/stop from every button; a meter in web mode
- 2026-11-27 · SEQ.3 v297: native audio is never switched on by itself at the start (beta)
- 2026-11-27 · SEQ.3 v297 (iPad test): native audio reports each start step; no broken numbers
- 2026-11-27 · SEQ.3 v296: self-test waits until the C++ engine has started (up to 5 s)
- 2026-11-27 · SEQ.3 v296: Swift names for the live-note calls (fix the app build)
- 2026-11-27 · SEQ.3 v296 (iPad test): native audio plays pads and the keyboard, shows its output level
- 2026-11-27 · SEQ.3 v295 (iPad test): fix crash at start (v294)
- 2026-11-26 · SEQ.3 v294 (iPad test): sound comes back after leaving the app
- 2026-11-26 · SEQ.3 v293 (iPad test): DUNK and the sequencer work together
- 2026-11-26 · SEQ.3 v292 (iPad test): native audio (beta) – the C++ engine plays, the page edits
- 2026-11-26 · SEQ.3 v291 (iPad test): DUNK much lighter; DUNK knob moves can be recorded
- 2026-11-26 · SEQ.3 v290 (iPad test): DUNK import asks in a small yellow window
- 2026-11-26 · SEQ.3 v289 (iPad test): DUNK matched against a Microtonic recording
- 2026-11-26 · SEQ.3 v288 (iPad test): DUNK closer to Microtonic; export closes the menu
- 2026-11-26 · SEQ.3 v287 (iPad test): DUNK reads real Microtonic files
- 2026-11-26 · SEQ.3 v286 (iPad test): DUNK import can pick .mtpreset on iPad
- 2026-11-26 · SEQ.3 v285 (iPad test): DUNK, a BLONDA drum machine
- 2026-11-26 · SEQ.3 v284 (iPad test): Ableton Link in the app
- 2026-11-26 · SEQ.3 v283 (iPad test only): source split back into pieces; hidden error log
- 2026-11-24 · SEQ.3 v282 (iPad test only): English everywhere, fixes found in a sweep
- 2026-11-22 · SEQ.3 v281 (iPad test only): the column scroll dots stay under the yellow menu
- 2026-11-22 · SEQ.3 v280 (iPad test only): a key held on the keyboard keeps Sample+ sounding (the loop holds it) – it stopped after 24 steps
- 2026-11-22 · SEQ.3 v279 (iPad test only): master meter stays put – top, comp, ceiling on three fixed rows, loudness number fixed width; 'tak' is 'ceiling'
- 2026-11-22 · SEQ.3 v278 (iPad test only): an idea says when locked synth tracks or the song mode keep it from changing things
- 2026-11-22 · SEQ.3 v277 (iPad test only): ideas vary again
- 2026-11-22 · SEQ.3 v276: clearer chords, more chord rhythms, Simple presets with modulation
- 2026-11-22 · SEQ.3 v275: Simple remembers you and gets factory sounds; auto loop in Sample+; mod row at the bottom
- 2026-11-22 · SEQ.3 v274: BLONDA SAMPLER instruments into Sample+ (app picker takes .json), Wavea Brass built in
- 2026-11-22 · SEQ.3 v272: voice modes, Starter engine with ADSR, modulation stays at the bottom
- 2026-11-22 · SEQ.3 v271: the coloured dot is the handle on mod sources; the hint drags too
- 2026-11-22 · SEQ.3 v270: the sound never stays late; BLONDA SYNTHS / SAMPLER import
- 2026-11-22 · SEQ.3 v268: song view – playhead, alignment, live updates, piano roll; columns keep their place
- 2026-11-22 · SEQ.3 v267: sample fx per step in the tracker
- 2026-11-22 · SEQ.3 v266: envelope knobs that did nothing now work
- 2026-11-22 · SEQ.3 v265: bigger arrows on the tracker's touch pad (bigger still in full screen)
- 2026-11-22 · SEQ.3 v264: tracker touch pad like a game controller, chords up to 8 notes
- 2026-11-22 · SEQ.3 v263: scroll rails in three columns (touch)
- 2026-11-21 · SEQ.3 v262: own chords open for editing only through an edit button
- 2026-11-21 · SEQ.3 v261: touch keys in the tracker (iPad)
- 2026-11-21 · SEQ.3 v260: wubbas – wobble bass sample (C) in the sound pack
- 2026-11-17 · SEQ.3 v259: mindre jobb under uppspelning – ett dämpat eller bortsolat spår bygger inga röster längre (MIDI ut skickas som förut) och dukar som är utscrollade (orbit, ljudkurva, ratt, synthkurva, perform-padden) ritas inte 60 gånger i sekunden; v258:s worker-klocka är borta (med den fastnade sidan efter start på iPhone/iPad-simulatorn – utpekad med bisekt i CI: utan worker grönt, med worker rött)
- 2026-11-17 · SEQ.3 v258 (justerad): bara röstrensningens läckfix – modulen "keeping up under load" (worker-klocka, dämpade spår utan röster, utscrollade dukar ritas inte) är borttagen tills vidare: med den fastnade sidan efter start i självtestet på iPhone- och iPad-simulatorn (3 av 3 körningar; utan den gröna)
- 2026-11-17 · SEQ.3 v258: orkar mer under lång uppspelning – röstrensningen höll kvar varje spelad ton (listan över vad som matar en ljudbuss fick aldrig släppa en färdig ton, och samplekällor – hihat, virvel, samplern – fångades inte alls eftersom AudioBufferSourceNode har en egen start()), så ljudgrafen och minnet växte hela tiden (mätt efter skräpsamling: v257 4 443 → 25 727 ljudnoder efter 2,5 min, v258 1 497 → 1 497; lyssnare 5 305 → 14 738 mot 4 074 → 4 074); nivån på utgången oförändrad (inom skillnaden mellan körningar); ett dämpat eller bortsolat spår bygger inga röster längre (MIDI ut skickas som förut); en extra klocka i en worker väcker schemaläggaren när sidans timer bromsas (vid 3x långsammare CPU: 365 körningar mot 207 på 8 s, lookahead 0,24 mot 0,38 s); dukar som är utscrollade (orbit, ljudkurva, ratt, synthkurva, perform-padden) ritas inte 60 gånger i sekunden
- 2026-11-16 · SEQ.3 v257: telefonens pads-flik är själva stora pad-vyn – 4×4 som en MPC med pad 1 nere till vänster plus glitch-padsen, exakt så hög att allt får plats utan att scrolla (liggande: två rader om åtta); helskärmsknappen behövs inte där; helskärm på telefonen utan den suddiga bakgrunden (blur 22 px över den rörliga bakgrunden kostade mest av allt och gjorde att uppspelningen hackade – mätt: 544 → 213 ms/s i pads-vyn); telefonlayouten var 10 px högre än skärmen så transportens nederkant klipptes; orbit (step) anpassas så hits/rotate/length och spårknapparna får plats; längdhandtagen placeras om vid vybyte
- 2026-11-15 · SEQ.3 v256: genomgång – längdhandtagen i synthkortet hamnade utanför kortet (i stort kort räknades zoomen fel, efter vybyte på telefonen stod de kvar från en gammal bredd); större tryckytor för orbitens −/+, effektprickarna och A–D; pads i smalt kort (iPad stående) visar hela namnet; stora pads på telefonen i fyra jämna kolumner med läsbara namn; loopar i smalt kort får volymen på egen rad så namnet syns; live-padens taggar ligger inte över kantetiketterna på telefonen; vald vit spårknapp i orbit visar sin färgruta; "Keyboard ·Bass" och "the song ·" fick tillbaka mellanslaget; "Loopvolym" översatt
- 2026-11-15 · SEQ.3 v255: kort som dras skakar och zoomar inte längre när det spelar – dragfjädern (k 900) stegades en gång per bildruta och blev instabil vid låg bildfrekvens (33 ms), nu delas varje ruta i steg om högst 4 ms (testat med 6x långsammare CPU under uppspelning: v254 skala upp till 31 000, v255 1,018–1,020); idé i BLONDA-stil – trummor och starter, stora knappar, minnen, ångra och tempo får raka hörn och hårfina kanter som appens spårtaggar, fönster och panel mindre rundade; ut-modulen ("out · level": vågform i prickar, topp i dB, prickmätare L/R) fyller övre delen av högra panelen på iPad och dator
- 2026-11-15 · SEQ.3 v254: idé – trackern ligger inte längre svagt i bakgrunden (den byts fortfarande in i cirkelns ställe med "tracker"/T, nu även i stående iPad där den blev osynlig); panelen till höger är lika hög som cirkeln/trackern; "new chords" gör en hel ny Starter (stil, tonart, ackord, rytm, topplinje, ljud) men rör inte trummorna; tonartsknapp under tempolåset (K): fri som förut, valfri moll/dur, eller låst till en tonart (t.ex. G minor) – sparas, och allt i idén görs i den tonarten
- 2026-11-15 · SEQ.3 v253: idé blir ett fönster på iPad och dator med appen suddig bakom (trycka utanför stänger), trackern ligger svagt i bakgrunden och rullar med musiken, "tracker" (T) tar fram den i cirkelns ställe; cirkeln och håll-knapparna hamnar rätt efter tracker av/på (ritas om när cirkelns ruta ändras); studions toppmeny som appens (prickfont, runda pillerknappar 32 px, rund spela/stopp); hela synthen ordnad (sektionerna fyller raderna, rattarna i rutnät, mod-källorna fyller raden); sine/dive på engelska
- 2026-11-14 · SEQ.3 v252: alla syntar i samma mörka BLONDA-stil – Bris (var blå metall), Moog (valnöt) och SH-101 (grå hårdvara) får platta mörka paneler med hårfin kant, en sorts ratt (ring som fylls, platt mitt, vit visare), ett reglage, en brytare, en presetrad och ett slags knappar för spår, kategorier och motorer; synthkortet, klaviaturens ljudrad och väljare, Sampler-kortet och listor får samma raka hörn; SH-101-texter på engelska; MIDI-klocka: ljudklockans läge läses robust (median av riktiga tidsstämplar, annars buffertkanten minus latens) – i ett WebKit-likt test 22 ± 5 ms fel → 2 ± 1 ms; MIDI-panelen får sync offset (−80…+80 ms) och visar tempo, klockans jitter och hur nära SEQ.3 ligger
- 2026-11-14 · SEQ.3 v251: Program Change på Bris visar nya presetnamnet på Bris-kortet (en senare del ersatte Bris-kortets load-funktion så bara ljudet byttes); Bank Select flyttar klaviaturens spår till motorn direkt (även för enheter som räknar bank i CC 32); fabriksljud för Acid (10) och Analog (10); i fullskärm – ett kort eller hela synthen – är toppraden alltid med och klaviaturen syns under om den är öppen; klaviaturens ljudväljare hamnar aldrig utanför skärmen; engelska i analog-taggen och vågformen sine
- 2026-11-14 · SEQ.3 v250: hela synthen (fullskärm) i BLONDA-stil som resten – platta mörka kort med hårfin kant, mono-rubriker, färg bara på varje mod-källas prick och linje, en sida som rullar (Bris-, Moog- och 101-panelerna klipps inte längre av modulationen), motorlistan på egen rad; Sample+ får en ljud-ruta med samplet och väljaren; en preset är hela ljudet: fabriksljud börjar utan modulation, varje Sample+-ljud minns sina LFO:er, envelope och länkar
- 2026-11-14 · SEQ.3 v249: ljudkortet mindre (612 → 442 px: decay-siffran, kurvan, texten och rutorna lägre); bussar: när mixern är två kolumner bred tar drums hela första raden och synth och loops ligger bredvid varandra under (ingen tom ruta); startskärmen: "tap to start" mitt emellan SEQ.3 och texten under
- 2026-11-14 · SEQ.3 v248: Sample+ – de samplade instrumenten blir en egen synth bland de andra (synthlistan, hela synthen, klaviaturens väljare, bank 12): ljudet väljs som en preset, attack · decay · sustain · release, kurva med samplet i kortet, varje instrument minns sitt envelope; Sampler-kortets instrumentflik visar ett ljud i taget med en lista i stället för alla under varandra
- 2026-11-14 · SEQ.3 v247: toppradens 16 stegprickar blir en 4 × 4-ruta lika hög som klockan (18 px), fylls rad för rad uppifrån – tar mindre plats (iPad liggande får plats utan att krympa raden)
