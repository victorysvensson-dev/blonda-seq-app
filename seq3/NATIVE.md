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
| **Choke på alla trumspår** (v377): spåren med choke på stryper varandra, också sampel och ett choppat spårs delar (förut stryptes bara öppen hihat av stängd i C++) | 220 | `songrender` med choke på kick, perc, clap: utgången ändras som väntat; alla tester gröna |
| **Halvtempo** (v386): idea-skärmens half-knapp gör stegen dubbelt så långa i C++ också (sidan skickar det på beat repeat-kanalen, läge 10); förut saktade bara sidans egen sequencer ned, så i appen hände inget | 199 | alla tester gröna |
| **Hold-läge för chop** (v383): en pad som släpps stoppar sin del (motorn tonar ut de levande träffarna med den tonen, 1000 + del) | 147 | webbtest: hållen −14 dB, efter släpp −60 dB |
| **Envelopes** (v383): decay/sustain startar där attacken slutar i Minimoog, SH-101 och bris (en attack under 3–8 ms tappade hela decayn, nivån låg kvar till release); tangentbordets release följer motorns egen release-ratt (analog r, fm rel, super release, SH-101 R, Minimoog) i stället för fasta 0,12 s | 106, 107, 109, 140 | ny `envtest`: alla 41 tidsrattar ändrar ljudet; `livetest` grön |
| **Klassisk swing** (v381): bara sextondelarna mellan åttondelarna flyttas; en ton mellan dem (32-del, förskjuten ton) flyttas i proportion och tonens slut följer med. Samma som webben (110 `swOff`) | 110 | alla tester gröna; steg på jämna/udda sextondelar oförändrade |
| **Loopars tonhöjd** (v380): transponering (− / +) och låst ton. Sidan räknar ut hur loopen ska spelas (153 `loopBuf`): takten, och för en låst loop en tidssträckt kopia som skickas som sampel `lpst:<plats>`. Förut spelade C++ alltid loopen uppsnabbad till tempot och struntade i transponeringen | 153 | `lptest`: utan takt 440 Hz, fri +2 st 494 Hz, låst utan kopia 440 Hz, låst med kopia 494 Hz |
| **Solo på Startern** (v377): solo på Startern eller ett av dess lager håller synthspåren som bär lagrets toner öppna (förut tystnade Startern helt vid sin egen solo) | 104, 205 | `songrender`: −240 dB före, −9,7 dB efter (trummorna tysta, synthspåren spelar) |
| Synthmotorer analog, acid, fm, sub, pluck, super, sh101, mini, chip, bris | 105–109 | inom 1 dB (chip: nivå inom 0,03 dB med nya envelopen, v321) |
| Kanalremsor, bussar (trummor, synth, loopar, orbit från v345), master (filter, eko, space, tape, pump, swing, volym) | 104, 148 | hela mixen: alla oktavband inom 1 dB (31 Hz 1,7 dB), samma stereobredd |
| Mastring: 3-bands-EQ, glue, width, loud | 148 | ingår i mixmätningen |
| Glitch (mängd, mask, värde per effekt), skrivna glitchar (glitch-sekvensen), padsen live och ljud som hålls utanför (`gxEx`) | 146, 176, 186 | skrivna glitchar: kurvan följer webben (korrelation 0,97); utanför-glitch: effekten följer webben (0,8–0,87), allt utanför = helt orört (webben 0,3 dB kvar) |
| DUNK | 233b | median 0,12 dB per slag |
| **Orbit** (v338: DUNK + ringarna, en egen trummaskin bredvid mönstret): åtta ringar (slag, rotera, längd 1–16) på DUNK:s åtta ljud, på sextondelarna med mönstrets swing; low cut (highpass, Butterworth), nivå, mute och solo (id 51, sidan skickar `_orbMute`); padsen och ringarna förlyssnas genom Orbits kedja | 233b, 110 | hela mixen inom 0,14 dB, varje band inom 0,7 dB (low cut av, 300 Hz med nivå 0,6, 1200 Hz); mute tyst; `orbtest` |
| **Chop-paddar spelar rätt del** (v364): en pad i sampeleditorn (och annat som spelas live på ett hackat trumspår) skickar delen som ton 1000 + k till motorn; förut skickades spårets vanliga ton och motorn spelade alltid del 1. Stegen i mönstret var redan rätt (`st.c`) | 234c, 147 | – |
| **Solo stänger looparna** (v361): loop-bussen stängs när en kanal eller modul är solo och looparna inte är det (loops-kortets S = solo-id 52) | 148, 208 | `solotest` |
| **Starterns atmosfärsbädd stannar vid stop** (v358): bäddens nivåhändelser för stegen som redan schemalagts framåt tas bort först (förut slog de på bädden igen efter stoppets nedtoning, och vinylbruset låg kvar på synth-bussen för gott) | 163 | `atmtest`: spelar −14,9 dB, 4 s efter stop −124,7 dB (förut −39,6 dB) |
| **Rattar live** (v352): keyboardets slide och MIDI-inlärda rattar går direkt till motorn (`Host::knob` → `motSet`, samma nycklar som rattrörelser: e., s., p., f., m., x.); projektet följer vid nästa sync | 140, 142, 234c | `mfxtest`: masterfiltret skickat live stänger diskanten direkt |
| **Orbit fill** (v350): `orb.fe` (automatisk fill sista taktslaget var fe:e takt), `orb.fh` (fill-knappen hålls); kick på slaget, växande virvelrulle med två slag på sista 16-delen, tom i mitten, clap och öppen hihat sist; hihat, perc och rim behåller sina ringar | 233b | `orbtest`: ingen skillnad före fillen, fill i takt 4:s sista slag, hela tiden när den hålls |
| **Orbits egen buss** (v345): Orbit går till bussen `or` (nivå, filter, drive, glue, mute, solo; från v346 pump som loopbussen: följ kick eller takt, mängd, kurva, release – indikatorn `x[11]`) i stället för trumbussen; mätare (`bp[3]`) och exportens `bus-or` | 104, 148, 233b, 257, 150, 152 | `orbtest`: trumbussen mutad rör inte Orbit, orbit-bussens mute/nivå/en annan buss solo verkar, sparas; `exptest`: orbit-bussen är en egen stem, trumbussens stem tom; pumpen sänker orbit-stemmen 3 dB med mängd 0,8 |
| **Modulation på master-fx** (v349, `mods.mfx`): lfo 1, lfo 2 och steg flyttar eko, rymd, tejp, crush, masterfiltret och masterrackets rattar (normaliserat, logaritmiskt där ratten är det; raden bär målets intervall); XY-paddens grepp om mastern går före | 256d | `mfxtest`: tom modulation = exakt som förut; lfo på filtret stänger det varannan halvtakt (−14,7 dB diskant); lfo på en rackratt ändrar ljudet; mängd 0 ändrar inget |
| **Levande toner på Simple, samplern och Sample+** (v347): tonen ligger så länge tangenten hålls och släpps med ljudets egen release (Simple: ADSR:ens R; instrumenten: deras release; samplern: en kort fade; Sample+: dess release); levande toner klipps inte av nästa steg | 140, 165, 181 | `livetest`: Simple orgel/juno/sinus, kort ton tyst efter släpp, lång ton låter vid 6,6 s |
| **Keyboardets arp utanför ackordläget** (v345): fart, riktning, 1–3 oktaver | 140 | tonerna går till motorn med sin tid (`at`, mer än 20 ms framåt), så de landar på takten; ackordarpen likaså |
| **Trumkartan på MIDI-kanal 10** (v339): F1–C2 Orbits ljud, C3–B3 det valda Orbit-ljudet kromatiskt, C4 och uppåt mönstrets trumspår, A0 B0 C1 D1 mönster A–D | 233b, 141 | Orbit-ljuden spelas av motorn med anslag och tonhöjd (`dunkaud` med v, tu); +12 = en oktav upp, `orbtest` |
| **Orbits note repeat** (v340): håll en pad, takten med greppet; slagen schemaläggs upp till 0,1 s framåt | 233b | `dunkaud` med fördröjning (`dl`); `orbtest`: 0,1 s fördröjning = exakt 100 ms senare |
| **Sample-editorn: spela från en punkt** (tryck i vågformen, högst 2 s) | 147 | `preview` med `off`/`dur`; `samptest`: rätt punkt (nivån följer ljudets avklingning) och stopp efter längden |
| **Export** (v342): mixen, bussarna, spåren och eko + rymd som 24-bit WAV i en zip, mönstret eller låten, med svans | 152 | en egen motor renderar offline på en bakgrundstråd (snabbare än realtid), avtappad där webben tappar, uppradad som webben (6 ms + lag mot spårens summa); `exptest`: mixen = motorns ljud (134 dB isär, 24-bitars avrundning), nedslaget på sample 0, avbryt; appens självtest gör en export. Simples renderade instrument (rhodes …) kommer med bara för toner motorn redan bett om |
| **Mätare och visualisering** (v343): masterdeckens vågform, stereo, spektrum och loudness, mixerns kanalmätare, masterns busslinjer, master-EQ:ns spektrum, Pro mix nivåer | 104, 119, 136, 150, 151, 210, 211, 257 | motorn skickar ~30 gånger/s medan något läser: masterns senaste samples (upp till 8192) och varje spårs/bussens topp och rms där webben tappar; sidans analysatorer läser dem (spektrum enligt Web Audio-specen: samma värden som webbläsarens på samma samples, testat). |
| **Resten av mätarna** (v344): Starterns lager (= synthspårens toner, v215) och hela utgång, Stämmors buss, gain reduction i glue, limiter och multiband, bussarnas pumpindikator | 205, 207, 150, 212, 257 | motorn mäter Starterns kedja och Stämmors buss (det de lägger till), läser kompressorernas reduktion i dB och kick-duck / loop-pump; sidan läser dem i stället för sina noder (testat i Chrome med inmatade värden, och i motorn) |
| **Solo på modulerna utanför spåren** (Startern 40–44, Stämmor 50, Orbit 51): motorn läser dem nu, så en sådan solo tystar mönstrets spår i appen som på webben (före v338 spelade spåren vidare) | 104 | `orbtest` |
| Sampel på trumspår och loopar (sidan skickar ljuden till appen, en gång per ljud) | 118 | trumsampel −8,86 / −8,89 dB, mix −9,01 / −9,12 dB |
| **FX-racket** på master och varje spår, alla 20 effekter (`Core/src/bfx.cpp`) | 212, 213 | varje effekt ensam: de 17 i workleten nollar mot webben under −87 dB, overdrive/distortion/fuzz inom 0,3 dB i alla band (null −15 dB, oversamplingen); hela mixen inom 0,3 dB |
| **Master-EQ, 8 band** (low cut, shelfar, fyra klockor, high cut, av/på per band, bypass) och **multiband-kompressorn** (3 band, LR24-delning) | 211, 212 | hela mixen med alla band ändrade: nivå inom 0,05 dB, banden som utan EQ |
| **Grime** (alla 13 ljud, växt, vokaler, fold, wob, dyk, glid) | 154 | ensam på bas-spåret i mixen inom 0,1 dB i alla band; ljuden ett och ett: nivå inom 0,25 dB, de flesta nollar −22 till −48 dB, de med kraftig FM (growl, jaws, neuro, skrik) −10 dB |
| Modulation på **bris**: bris egna rattar, lästa när tonen börjar | 187 | modulationens effekt på banden som webben (+17 / +45 dB i diskanten båda), klangkurvan följer bättre med än utan |
| Modulation på **bris**: efterkedjan (filter, drive, pan, nivå) per ackord före bris chorus/delay, som blir stereo när kedjan matar den (Web Audios StereoPanner-regel för två kanaler). Pitch erbjuds bara för grime; på bris gör den inget, varken på webben eller här | 187 | inom 0,25 dB, banden inom cirka 1,5 dB (som bris utan kedja) |
| Rattrörelser på **bris** (`e.bris.*`) | 169 | klangkurvan följer webben (korrelation 0,93), medelklangen 2466 / 2461 Hz |
| Modulation på **Sample+**: efterkedjan per ton (filter, drive, pan, nivå) | 187, 233 | nivå −0,04 dB, stereobredd −5,1 / −5,0 dB, banden inom 0,2 dB (8 kHz 0,8) |
| Modulation på **grime**: kurvorna inne i tonen (cut, res, wob, growl, formant, vokal, drive, fold, sub, nivå, pitch), övriga rattar vid tonens start, efterkedjan | 154, 187 | ljuden med egen modulation: växer −22,8 dB null, sub-andas −45,6, neuro −8; varje mål för sig −22 till −36 dB |
| **Clips** (sessionsrutnätet): scener, varje spår sitt eget mönster, loopar av/på; kön från sidan spelas på motorns nästa takt | 184 | hela mixen som webben (nivå inom 0,03 dB, banden som utan clips) |
| Spelar live: pads, klaviatur, note repeat (tonerna skickas i förväg med tiden på motorns klocka) | 140, 221 | trumslag på exakt sampel, synthar inom 128 sampel |
| **Live-kortet**: XY-paddan (filter, eko + rymd) och beat repeat (håll och dra 1/2 … 1/64) – motorn hade dem, men appen kopplade inte fram dem förrän v335 | 128, 129 | upprepningen loopar exakt en sextondel (6102 sampel vid 118 bpm); XY:s lowpass sänker diskanten som på webben |
| **Förlyssning**: ljudbibliotekets ▶ (ljud och loopar, tryck igen = stopp) och Orbits pads (DUNK-ljuden) – sidans ljud är avstängt i appen, så båda var tysta före v336 | 118, 233b | förlyssningen går som på webben förbi loopbussens duck till torra mixen; en pad går genom Orbits kedja (low cut, nivå, mute), som på webben från v338. En loop som förlyssnas under uppspelning startar direkt, inte på nästa slag som på webben |
| **Modulation per synthmotor** (2 LFO, mod-envelope, steg, slump, velocity; efterkedjan filter/drive/pan/nivå och motorns egna parametrar) | 187 | analog, acid, fm, sub, sh101, mini: inom 0,1 dB (nivå, envelope, band); super, pluck: samma små skillnader som utan modulation (slump per ton) |
| **Simple (enkel)**: de 17 syntrecepten (13 poly, 4 subbar), rösterna, kedjan per spår (LEQ, nivå) och Starterns delade kedja (drive, filter, chorus, tejp, eko, rum, pump) | 165, 181 | per röst inom 0,5 dB; ensamt spår inom 0,5 dB (bas, pad), keys/lead inom 0,3 dB utan bredd (v333; skillnaden som syntes förut var Starterns eko som webben tystar vid solo, och att leadens vänster/höger-växling kan börja på olika sida) |
| **Simple: instrumenten** (rhodes, flygel, gitarr, marimba, vibrafon, kalimba, fingerbas, dx-piano, dx-klocka, dx-mallet, korn, dx-bas): sidan renderar tonerna och skickar dem; en ton som inte kommit än spelas av närmaste ton, tonhöjdsflyttad, som på webben | 159, 162, 165 | rhodes −10,3 / −10,2 dB, marimba −10,9 / −10,8 dB, fingerbas −8,7 / −8,7 dB |
| **Inspelade rattrörelser** (`mot`): fyra värden per steg spelas i C++-motorn på rätt sampel: motorernas rattar, Simple, Sample+, analog per spår, spårens ljud (nivå, ton, tune, decay, pan, eko, space), spårens effekter, mastern, Starterns rattar (`x.k`). Sidan vrider sina rattar som förut men skickar inte tillbaka dem medan det spelar | 169 | analog cut + nivå: −20,6 / −20,6 dB (rörelserna ändrar nivån 3,2 dB) |
| **Arrangemang** (DAW-läget): delarna i ordning från vald takt, mönster per del, delens mutes på exakt takten, loopar av/på per del, loop eller stopp i slutet | 182 | per takt inom 0,2 dB (mutad takt −6,6 / −6,7 dB i basbandet) |
| **Simple: modulation och glid**: `mods.enkel` flyttar rattarna per ton som sidan gör (två gånger: motorns rattar, sedan tonens), glid i tonerna (från förra tonens höjd, den förra klipps) | 181, 187 | med modulation −11,9 / −11,7 dB; glidlinje −5,3 / −5,3 dB |
| **Sample+ (msx)**: det multisamplade instrumentet per spår (regioner, loop, attack · decay · sustain · release); sidan skickar regionerna | 233 | testinstrument −15,0 / −14,8 dB, med loop och envelope −15,6 / −15,4 dB |
| **Sampler (smp)**: Starterns två sampelplatser, kit och skivade sampel, tonval som sidan | 165, 181 | kit −28,6 / −28,2 dB, skivat sampel −17,8 / −17,5 dB |
| **Startern på syntbussen**: effekterna inskrivna i loopen och hållna live (stutter, roll, rev, tejpstopp, gate, filtersvep, dipp), eko-kastet och frasgrindarna på Starterns eko och rum | 158, 165, 181 | varje effekt inom cirka 1 dB per band, nivå inom 0,2 dB (118 och 170 bpm); grindarna närmare webben i tysta partier (−0,2 dB mot +0,3 dB utan) |
| **Starterns atmosfärbädd och svällning** (sug, fx 9, inskriven och hållen): bädden görs av sidan (seedad, samma varje gång) och skickas som sampel `atm:<sort>`; svällningen med Chromes sågtandstabeller och startegenheten | 161, 165, 181 | bädden ensam inom 0,3 dB (vinyl, regn, rum); svällningen ensam inom 0,1 dB, banden inom 1 dB |
| **Startern av/på per del** i arrangemanget och **Starter-kolumnen** i clips: Starterns effekter, grindar, bädd och svällning följer delen / kolumnen (som `stxTick`) | 165, 182, 184 | samma förändring som webben mellan del med och utan Starter (inom 0,6 dB per takt) |
| **Rattrörelser på Starterns lager**: bäddens nivå (`x.k.atm`), svällningens lagernivå (`x.ls.ack.lv`), sampelplatsernas nivå (`x.smp.<plats>.lv`); övriga lagerrattar ändrar planen, som sidan skriver in i spåren som på webben. bris6 finns inte att välja på sidan, så där spelas inga rörelser in | 169 | en inspelad bädd-rörelse följer loopen (tyst / +4,4 dB som räknat) |
| **Stämmor** (ackordmodul): sidan skickar ackordens röstföring och rattarna (`_stm`); C++ spelar de 11 rösterna (tre fritt löpande oscillatorer, lowpass och kuvert per röst, glid, blom), det gemensamma highpass/lowpass, rummet, kickens duck, mute/solo och den neutrala bussen till dry | 207 | alla åtta ljud ensamma inom 0,2 dB, banden inom cirka 1 dB; utan rum exakt (0,00 dB); duckens djupaste punkt 1,3 dB grundare än webben |
| **Starterns mute och solo i mixern**: mute på Startern, eller en solo som lämnar Startern utanför, tystar dess egen utgång (eko, rum, bädd); ackordlagret tystar svällningen | 205 | leaden ensam med Startern utanför: tystnaden mellan tonerna som webben (−71 till −78 dB) |

## Saknas i C++ (spelas inte, eller fel)

| Del | Webbens bit | Projektnyckel | Hörs som |
|---|---|---|---|

Panelen för Native audio (MIDI-menyn) visar vilka av dessa ett projekt använder.

## Ordning

Efter Victorys projekt 15 (v305: Bass, Lead, Pad på Simple, tre samplers och Sample+, rattrörelser, Starter):

1. ~~Modulation (`mods`)~~ klar i v305 (utom bris).
2. ~~Sampel till C++~~ klar i v306 (trumsampel, loopar).
3. ~~Starterns motor (Simple och Sampler)~~ klar i v307; ~~Sample+ (`msx`)~~ klar i v309.
4. **Simple (enkel)**: ~~recepten och kedjan~~ klart i v307; ~~instrumenten~~ klart i v308, ~~modulation och glid~~ i v310; sedan Starter-modulen.
5. ~~Inspelade rattrörelser~~ klart i v311, ~~arrangemang~~ i v312, ~~glitch-sekvens och pads~~ i v313; ~~note repeat~~ i v313, ~~spår utanför glitch~~ i v314.
6. ~~FX-racket (20 effekter)~~ klart i v315, ~~master-EQ 8 band och multiband~~ i v316, ~~grime~~ i v317, ~~bris-modulation (rattarna)~~ i v318, ~~rattrörelser på bris~~ i v319, ~~Sample+:s efterkedja~~ i v320, ~~chip-envelopen~~ i v321, ~~grime-modulationen~~ i v323, ~~clips~~ i v324.
