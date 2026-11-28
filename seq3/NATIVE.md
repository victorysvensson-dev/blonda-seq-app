# SEQ.3 – vad C++-motorn (Native audio) spelar

Webbsidan är facit för ljudet. C++-motorn (`Core/`) byggdes från en äldre webbversion och har inte allt som kommit till
sedan dess. Den här listan visar läget. Uppdatera den varje gång något flyttas till C++ eller något nytt läggs till i
webben som påverkar ljudet.

Mätning: samma projekt och toner i webben (headless Chromium) och i C++, nivå per spår och oktavband (se CLAUDE.md, A/B).

Senast kontrollerad: v305 (2026-11-28).

## Finns i C++ och stämmer (inom 1 dB)

| Del | Webbens bit | Mätt |
|---|---|---|
| Trummor (alla 16 trumspår, kit, choke) | 102, 104, 156, 220 | per spår inom 0,5 dB |
| Synthmotorer analog, acid, fm, sub, pluck, super, sh101, mini, chip, bris | 105–109 | inom 1 dB (chip cirka 1 dB, se nedan) |
| Kanalremsor, bussar (trummor, synth, loopar), master (filter, eko, space, tape, pump, swing, volym) | 104, 148 | hela mixen: alla oktavband inom 1 dB (31 Hz 1,7 dB), samma stereobredd |
| Mastring: 3-bands-EQ, glue, width, loud | 148 | ingår i mixmätningen |
| Glitch (mängd, mask) | 146 | – |
| DUNK | 233b | median 0,12 dB per slag |
| Sampel på trumspår och loopar (sidan skickar ljuden till appen, en gång per ljud) | 118 | trumsampel −8,86 / −8,89 dB, mix −9,01 / −9,12 dB |
| Spelar live: pads, klaviatur | 140 | – |
| **Modulation per synthmotor** (2 LFO, mod-envelope, steg, slump, velocity; efterkedjan filter/drive/pan/nivå och motorns egna parametrar) | 187 | analog, acid, fm, sub, sh101, mini: inom 0,1 dB (nivå, envelope, band); super, pluck, chip: samma små skillnader som utan modulation (slump per ton, chip-envelopen) |

## Saknas i C++ (spelas inte, eller fel)

| Del | Webbens bit | Projektnyckel | Hörs som |
|---|---|---|---|
| Modulation på **bris** | 187 | `mods.bris` | bris har en egen C++-motor; modulationen kopplas in där senare |
| **Arrangemang** (DAW-läget) | 182 | `arr` | låtens ordning |
| **FX-racket** (master och varje spår): Chorus, Flanger, Phaser, Tremolo, Auto pan, Vibrato, Rotary · Plate, Hall, Room, Spring, Shimmer · Ping pong, Tape echo · Overdrive, Distortion, Fuzz · Auto wah, Auto filter, Ring mod (20 effekter) | 213 | `master.rack`, `tfx.*.rack` | effekterna saknas |
| **Master-EQ, 8 band** | 211 | `master.eqHP*`, `eqP1*`, `eqP2*`, `eqP4*`, `eqLP*`, frekvenserna `eqLf/eqMf/eqHf` | EQ:n utöver de tre gamla banden |
| **Multiband-kompressor** | 212 | `master.mb*` | – |
| **Inspelade rattrörelser** (motions) | 169 | `mot`, `motL` | automation saknas |
| **Glitch-sekvens** och vad som går genom glitch | 176, 186 | `gfx`, `gxEx` | – |
| **Note repeat** | 221 | `nrep` | – |
| **Starter** (egen synthmodul, skriver synthar) | 158, 181, 191 | `stx`, `stxw`, `stxSnap` | Starter-spåret tyst |
| **Clips** (sessionsrutnät) | 184 | `clips` | – |
| **Sampler-motorn** (`smp` på synthspår, Starterns sampelplatser) och sample-kit | 181, 165, 233 | `smpk`, `stx` | tyst |
| **Motorn Simple (enkel)** = Starterns ljudmotor: 11 syntrecept (juno, keys, plock, orgel, mjuk, glas, klocka, sinus, mallet, stack, moln), 12 instrument som renderas ton för ton (rhodes, flygel, gitarr, marimba, vibrafon, kalimba, fingerbas, dx-piano, dx-klocka, dx-mallet, korn, dx-bas), subbar och Starterns kedja (drive, filter, chorus, tejp, eko, rum, pump) | 159, 165, 181 | `inst`, `enk`, `enkT`, `eng.enkel` | spelas som analog |
| **Motorer grime, msx** | 154, 105 | `inst` | spelas som analog |
| **Stämmor** (ackordmodul) | 207 | – | – |
| Chip: nya envelopen (upp till 64 steg) | 108 | – | cirka 1 dB för starkt |

Panelen för Native audio (MIDI-menyn) visar vilka av dessa ett projekt använder.

## Ordning

Efter Victorys projekt 15 (v305: Bass, Lead, Pad på Simple, tre samplers och Sample+, rattrörelser, Starter):

1. ~~Modulation (`mods`)~~ klar i v305 (utom bris).
2. ~~Sampel till C++~~ klar i v306 (trumsampel, loopar).
3. Starterns motor (Simple och Sampler går båda genom den): röster, sampelplatser, kedjan per spår och den delade kedjan; Sample+ (`msx`).
4. **Simple (enkel)**: instrumenten via 2, de 11 recepten och Starterns kedja portade; sedan Starter-modulen.
5. Inspelade rattrörelser, arrangemang, note repeat, glitch-sekvens.
6. FX-racket (20 effekter), master-EQ 8 band, multiband, grime, bris-modulation.
