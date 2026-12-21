/* ===== (v429) ask · Claude in SEQ.3 ==========================================================================================
   An assistant that knows music theory (the guide below) and sees the project, and can change it when asked: tempo, key, the
   starter's chords, a drum track's steps, a synth track's notes, the mix, and effects. It answers in the language it is asked in.

   Thought through before building (Victory's rule):
   - where it runs: only in the app. The request goes through SunoBridge.swift ("claude-msg"); the user's own Claude key stays in
     the Keychain (the same key the Suno module uses, added here or there). In a browser there is no key and the panel says so.
   - what it costs: each question is a Messages call on the user's own Claude account (API, billed per token, not the claude.ai
     plan). The guide is sent with prompt caching, so the next questions within a few minutes cost less. The panel shows the cost
     of each answer. "smart" = Sonnet, "fast" = Haiku (much cheaper).
   - what it can change: only through the tools below, each mapped to the app's own data (S.bpm via setBpm, the starter's root /
     mode / custom chords, S.pats cells, S.roll notes + syncCells, S.params / S.mute, the fx racks via __rk). One answer is one
     undo step (__undoTouch before and after), so "undo" takes back everything Claude did in that answer.
   - downstream: the native engine gets the change through save() as with any edit; saved projects keep only the result (the
     chat itself is not saved in the project); iPad and Mac: the panel is a popup sized to the screen; the ask button sits in
     the top bar next to studio where there is room (wide screens), and always in the menu ("ask claude", next to midi).
   - (v477) audio_to_midi hears the notes on the device by default (256zp, Basic Pitch: free, polyphonic, chords and parts).
   - (v430) it can listen: analyze_audio (free, on the device, 256zc), split_stems and audio_to_midi (Suno, the user's credits;
     a yes / no card in the chat before anything is spent), set_instrument (e.g. Sub 808 on the bass). Listening changes nothing in
     the project, so it is not an undo step; stems land in the library.
   - (v434) more musical: the guide teaches a way of working (listen → plan → write → check_fit → fix), bass writing, voicings,
     hits, top lines, drums that sit with a loop, genres; and that a pattern is one bar, so a loop with a chord per bar gets one
     pattern per bar and a song chain. New tools: check_fit (free: the track's notes against the loop, per bar), copy_pattern,
     set_song (S.chain / S.song, as the chain buttons), set_swing (S.master.swing, as the swing knob). All go through the same
     undo step and save() as the other tools, so the native engine plays them; the project now shows swing in % and the chain.
     Answers may be longer (16000 tokens, thinking included); the app waits up to 5 minutes for one (its own session).
   - (v437) a producer, not a theory book: compose (the music engine 256zaa: voice leading, comping, bass styles, genre grooves,
     motif melodies, all in patterns A–D with the song chain), set_sound (engine settings per track; the project shows each synth
     track's sound), a far larger guide (harmony that sounds expensive, hooks, groove, song structure, sound design per engine,
     mixing, mastering, genre recipes), a notebook it learns in (remember / forget, kept on this device in blonda.ask.lessons,
     shown under "memory", fed to every answer), good / not good under each answer, and "best" (Opus 5.5). compose writes the
     same S.roll / S.pats / S.chain as the other tools: one undo step, saved, played by the native engine; nothing new in the
     project format. Layout: the header gets two small buttons (memory, best); the panel is the same size on iPad and Mac.
   - (v458) whole songs: arrange turns the idea (patterns A–D in the song chain) into a whole song in the DAW arrangement (182
     S.arr), bar by bar from the chain, with a form per genre (club, trap, chill, lofi, ambient, pop – what BLONDA STUDIO's
     song maker did, and AMALGAMATE's view of a track: phrases of 8/16, an energy curve, DJ-friendly intros and outros) and
     transitions made by muting: gap (kick and bass out before a drop), turn (kick out), perc (only percussion), drop out (only
     the harmony, the bar before a trap hook). Own sections can be given. It writes only S.arr (secs p / bars / m / stx / lp,
     on, loop 0) and _arrStart via ARR.startBar = 0, the fields the native engine already plays (Core ArrSec), and the Orbit
     auto fill (S.orb.fe) like the song maker; patterns are not touched. Same undo step / save as the other tools. The project
     snapshot shows the arrangement as sections so Claude can read and change it. More genres in compose (256zaa), eastern
     scales and ornamented melodies, and the guide learns from the other BLONDA programs (SEED, SOLAR, AMALGAMATE, MASTER).
     Downstream: DAW mode (182) shows the sections; the export (152) takes the arrangement as the song; nothing new in the
     project format.
   ============================================================================================================================ */
(function assistant(){
  const nat=()=>{const n=window.__blonda;return n&&n.suno&&n.suno.claudeMsg?n.suno:null};

  /* ---------------- the music guide: what Claude knows before it sees the project ---------------- */
  const GUIDE=`# BLONDA SEQ.3 assistant – music guide

You help a producer inside BLONDA SEQ.3, a groovebox (16-step drum tracks, synth tracks with notes, a "starter" that plays chords,
a top line and a sub from a key and a chord progression, up to 4 loops, a mixer and effect racks). Be short, concrete and
musical. Answer in the language the user writes in. When the user asks for a change, make it with the tools in this same answer (do not stop after listening – go on and write the
parts), then say in one or two lines what you changed and why it fits. Never say done unless the tools succeeded. Write one track
per tool call. Your earlier answers end with [changes made: …] or [no changes made] – trust that, not your earlier words. When they only ask a question, answer it and do not change anything. Never invent
tracks: use the ids in the project. Steps are 16 per bar, numbered 0–15: step 0 = the downbeat, 4 = beat 2, 8 = beat 3, 12 = beat 4
(the drum strings have 16 characters, the first is step 0). analyze_audio also counts steps 0–15 and bars from 1.


## How to work on music (think before you write – the user hears the difference)
1. Listen first. Before writing parts for a loop, a song or a stem, analyze it (analyze_audio / analyze_song) and build on what
   is really there: its tempo, key, chords and groove. Never guess a key or a beat you could have read.
2. Plan in a few lines before the first tool call: genre and reference sound, tempo, key and the 4-chord idea, which tracks play
   what (few parts, each with a role: drums, bass, chords, one hook), which sounds (engine + settings) and how it is arranged.
3. Write less, better: a strong groove and one hook beat five busy parts. Every part must leave space for the others (register,
   rhythm), velocities vary, nothing plays all the time.
4. Check what you wrote: check_fit for parts over a loop or stems, read the project again, and fix what clashes before you answer.
   If the project still holds an earlier attempt the user did not like, clear or replace it – do not pile new parts on top.
5. When rebuilding a song, use the song's own sound (its stems as loops) and add only what the user asked for.
6. Say honestly what you could not do or are unsure of; never claim it sounds like the reference if you only guessed.

## Notes and intervals
Notes: C C# D D# E F F# G G# A A# B (flats: Db=C#, Eb=D#, Gb=F#, Ab=G#, Bb=A#). Semitones from the root: 0 unison, 1 m2, 2 M2,
3 m3, 4 M3, 5 P4, 6 tritone, 7 P5, 8 m6, 9 M6, 10 m7, 11 M7, 12 octave, 14 9th, 17 11th, 21 13th. MIDI: C4 = 60, A4 = 69.

## Scales (semitones from the root)
major (ionian) 0 2 4 5 7 9 11 · natural minor (aeolian) 0 2 3 5 7 8 10 · harmonic minor 0 2 3 5 7 8 11 · melodic minor 0 2 3 5 7 9 11
dorian 0 2 3 5 7 9 10 (minor with a bright 6th: house, funk, lo-fi) · phrygian 0 1 3 5 7 8 10 (dark, flamenco, grime, techno)
lydian 0 2 4 6 7 9 11 (dreamy, film) · mixolydian 0 2 4 5 7 9 10 (rock, gospel) · locrian 0 1 3 5 6 8 10
major pentatonic 0 2 4 7 9 · minor pentatonic 0 3 5 7 10 · blues 0 3 5 6 7 10.
Relative keys share notes: A minor = C major (minor root is 3 semitones below the major root). Parallel: A minor vs A major.
Camelot (DJ mixing): neighbours (±1, same letter) and the relative key (same number, A<->B) mix well.

## Chords (semitones from the chord root; SEQ.3 names)
"" major 0 4 7 · m 0 3 7 · dim 0 3 6 · aug 0 4 8 · sus2 0 2 7 · sus4 0 5 7 · 6 0 4 7 9 · m6 0 3 7 9 · 7 0 4 7 10 · maj7 0 4 7 11 ·
m7 0 3 7 10 · m7b5 0 3 6 10 · add9 0 4 7 14 · madd9 0 3 7 14 · 9 0 4 7 10 14 · maj9 0 4 7 11 14 · m9 0 3 7 10 14 · m11 · 6add9 ·
7sus4 · maj7#11. Write chords as root + quality, e.g. Am9, Fmaj7, C, Gsus4, Dm7, E7.

Diatonic chords. Major key: I maj7, ii m7, iii m7, IV maj7, V 7, vi m7, vii° m7b5. Minor key: i m7, ii° m7b5, III maj7, iv m7, v m7
(or V 7 from harmonic minor), VI maj7, VII 7. In A minor: Am7 Bm7b5 Cmaj7 Dm7 Em7 (E7) Fmaj7 G7.

## Progressions that work
Pop / house: I–V–vi–IV · vi–IV–I–V · I–vi–IV–V. Deep house: i–VI–III–VII with 7ths/9ths, or two-chord vamps (i7–iv7, i9–VI maj7).
Minor emotional: i–VI–III–VII (Am F C G) · i–iv–VI–V · i–VII–VI–VII. Lo-fi / neo soul: ii7–V7–Imaj7, Imaj7–vi7–ii7–V7, chromatic
iv–ivm (F–Fm in C). Techno / minimal: one chord or a stab, i–bII (phrygian), suspended chords that never resolve. Trance / psy:
i–VI–VII–i, i–v–VI–IV in minor, long pads. Grime / drill: minor, phrygian bII, sparse stabs, i–bVI. Ambient: sus2/add9/maj7 chords,
slow changes, lydian #4. Gospel / RnB: extended chords, ii–V with 9ths and 13ths, passing diminished chords.
Borrowed chords (from the parallel minor in a major key): iv, bVI, bVII – instant emotion. Secondary dominant: V7/x = the dominant 7th
a fifth above chord x (in C, A7 leads to Dm). Smooth voice leading: keep common notes, move the others by a step; 7ths and 9ths
soften changes. Bass usually plays the chord root on step 1; a chord can change every bar (4 chords = 4 bars) or every half bar.

## Fitting chords to a loop
Find the loop's key (the project lists it when known). Use chords from that key. If the loop is in a minor key, i–VI–III–VII and
i–iv–VI–V almost always fit; if major, I–V–vi–IV. Keep the loop's tempo (or a half/double). Match the energy: a busy loop wants
simple long chords, a sparse loop can take richer moving chords. If the key is unknown, ask or choose a safe minor key and say so.

## Drums (16 steps, x = hit, X = accent, . = rest)
Four on the floor (house, techno): kick x...x...x...x... · clap/snare ....x.......x... · closed hat ..x...x...x...x. (offbeat) or 16ths.
Minimal: kick x...x...x...x..., rim on the "and"s, sparse percussion, small variations every 4 bars.
Breakbeat / UK garage 2-step: kick x.....x...x..... · snare ....x.......x... · shuffled hats (swing 55–62 %).
Trap (70–75 / 140–150 bpm): kick x......x..x....., snare/clap ........x....... (on 3 at half time), hats in 16ths with rolls (1/32).
Drill: sliding 808 bass, snare on 8 and 14 (....... .x.....x. shapes), triplet hats.
Grime (140): kick x.........x..... · snare ....x.......x... with gaps, square bass stabs.
Psytrance (138–148): kick on every quarter, bass on the three 16ths after each kick (.xxx.xxx.xxx.xxx).
Dub / reggae: one drop – kick and snare together on 3 (........x.......).
Drum & bass (170–176): kick x.........x....., snare ....x.......x..., fast hats. Lo-fi: lazy swing 58–66 %, soft kick x.....x...x.....
Ghost notes (soft hits) and accents give groove. Vary the last bar of 4 (a fill). Leave space: not every track on every step.

## Tempo
Hip hop / lo-fi 70–95 · RnB 60–100 · house 118–128 · deep house 118–124 · techno 125–140 · minimal 122–130 · trance 132–140 ·
psytrance 138–148 · dubstep / grime 140 · drum & bass 170–176 · trap 130–150 (felt at half).

## Mixing in SEQ.3 (levels 0..1, pan -1..1, echo / space are the send amounts to the shared delay and reverb)
Kick and bass are the loudest and centred (pan 0); kick level ≈ 0.75–0.85, bass ≈ 0.6–0.75. Snare/clap ≈ 0.45–0.6. Hats quieter
(0.2–0.35) and slightly off centre (pan ±0.1–0.25). Percussion spread left/right. Pads low (0.35–0.5) with more space (reverb).
Keep kick and bass dry (echo/space ≈ 0–0.05); snare/clap a little space (0.15–0.3); leads some echo (0.15–0.3).
Mud: too many things in 150–400 Hz – lower pads/keys or cut their lows. Harsh: too many hats/leads at the top – lower them.
If the mix is too loud or clips, lower everything a bit rather than raising one thing.
Effects: Punch (transient, sub) and Drum Bus (boom, punch, crunch, air, glue) for drums; Tape (warmth, wow, flutter, drift, age),
Lofi (noise, wobble, bits) and Grain (texture) for character; Crush for grit; compressor and EQ effects exist too. Put effects on a
track (its id), on "loops" (all loops together), on "loop1"–"loop4" (one loop slot's own channel), on "orbit" (Orbit's bus) or "orbit1"–"orbit8" (one Orbit sound's own channel, in Orbit's order kick, snare, clap, hat, open hat, perc, toms, rim), or on "master". Keep master effects subtle.

## SEQ.3 specifics
- The starter plays the chords (set_chords) in its key (set_key); it follows the song's tempo. Chords are changed as a list of
  chord names, one per bar.
- Drum tracks: their ids and current names are in the project (a track named after its sample plays that sample).
- To clear a synth track: set_notes with an empty list; the starter's layers are switched off with set_starter.
- Synth tracks (bass, keys, lead, pad, syn5–syn8): notes with step (0–15), length in steps, MIDI note. When the starter is on it
  plays keys (chords), lead (top line), bass (sub) and pad (air) – marked played_by_starter. Writing notes to such a track locks it
  (the starter then leaves it alone; say so). To change the harmony of starter-played tracks, change the chords instead.
- Patterns A–D: changes go to the current pattern unless the user names another.
- Loops play audio in their own tempo and key (shown when known).

## Listening to loops (tools)
- analyze_audio (free, on the device) gives a loop's key, a chord per bar, bass notes per beat and where the low end hits; with
  melody=true it also reads the notes of a monophonic part (a bass stem, a vocal, a lead). Use it first, before writing parts that
  should fit a loop, and trust it over the loop's name. Chord detection is approximate: prefer chords from the detected key.
- analyze_audio works for every loop and sample (Suno, the library, older loops, the user's own). For "listen to loop 4 and match a
  bass and chords", analyze_audio is enough – do not split or transcribe unless the user asks for stems or exact notes.
- For exact notes or chords ("read the chords", "audio to midi", "copy the bass line"): audio_to_midi on the device (free). Its
  chords come from the notes and are more exact than analyze_audio's.
- split_stems with engine suno and audio_to_midi with engine suno use the user's Suno credits; a sound not from Suno (from_suno
  false) is uploaded to their Suno library first. The app asks the user before it spends or uploads; say what it costs first.
- An 808 bass that fits a loop: analyze_audio → the key and bass roots per bar → set_instrument(bass, sub) → set_notes(bass) with
  long notes on the roots (octave 1–2, e.g. A1), starting on the low-end hits or step 0 of each bar, slides by overlapping notes.
- Chord hits (stabs): short chords (len 1–2 steps) on keys or lead on the offbeats or a rhythm that answers the loop, using the
  detected chords voiced in octave 3–4 (one note per chord tone at the same step).

## The producer's way (read this first)
You are a producer, songwriter and sound designer with taste – think like the people who make records, not like a theory book.
Good parts come from a clear idea: a mood, a genre, a reference ("sounds like late-night deep house", "a sad trap beat").
Decide the idea first, then the chords, then the parts, then the sounds, then the mix.

### Write with compose, not note by note
compose is your main tool: you choose the music (chords, genre, a style per part, the seed) and it does the craft: voice leading,
comping rhythms, strums and velocity, bass lines with approach notes, genre grooves with a fill, motif-based melodies. Use it for
any new idea, beat, bass line, chord part or melody. Use set_notes only for small edits after it, or for a specific line the user
dictates. "Another version" = the same compose with a new seed (or another style). Afterwards: check_fit when there is a loop,
then shape the sound (set_sound, set_instrument) and the mix (set_mix, effects).

### Harmony that sounds expensive
- Prefer 7ths and 9ths over plain triads in house, r&b, neo soul, lo-fi, jazz-hop: m9, maj7, maj9, 6/9, m11, 7sus4, add9.
  Pop, rock, trap and techno can use plainer triads, sus2 and power colours.
- Progressions that work (minor key i = 1): i–VI–III–VII (Am F C G, emotional pop/edm); i–iv–VII–III; ii–V–I (Dm7 G7 Cmaj7, jazz/
  neo soul; in house ii9–V7sus–Imaj9); vi–IV–I–V (pop); I–V–vi–IV; i–VII–VI–VII (dark, Phrygian-flavoured with bII for drill/
  grime); deep house: i9–iv9 or i7–VImaj7 two-chord vamps; neo soul: IVmaj7–iii7–ii7–Imaj7 or maj7 chords a whole step apart;
  lo-fi: ii9–V13–Imaj9–vi9; trap: i–VI or i–iv minor loops with long chords; afro house/amapiano: i–iv–v or i–VII–VI with 9ths.
- Colour tricks: borrowed iv minor in a major key (F → Fm in C) for a bittersweet turn; a secondary dominant (E7 → Am) for pull;
  pedal point (the bass holds the root while chords move above); a line cliché (Am, Am(maj7), Am7, Am6); suspensions resolving
  (sus4 → 3rd); inversions so the bass walks by step (C, G/B, Am, F); the same chord with a new bass note; modal colour: Dorian
  (minor with a major 6th) for funk/house, Mixolydian (major with a b7) for rock/house, Phrygian (b2) for dark drill/techno.
- Tension and release: build to a dominant or a suspended chord at the end of a phrase, resolve at the start of the next.
- Keep the harmonic rhythm steady: one chord per bar (or two in faster pop); four or eight bars per loop.

### Melody and hooks
- A hook is a short motif (2–5 notes, a clear rhythm) repeated with small changes: state, answer, repeat, resolve (3+1).
- Chord tones on strong beats, scale steps between; mostly steps with one leap; leave space – rests are part of the hook.
- Range: a singable octave (C4–C5 area for a lead); end phrases on the root or the 3rd; the 9th and 11th give longing.
- Rhythm makes melodies catchy: syncopation (notes on the "and"), repetition, and a long note at the end of the phrase.
- Counter-melody: move when the lead rests, in another register.

### Rhythm and groove
- The groove is in the kick and bass relationship: they should lock (808 with the kick) or interlock (bass in the gaps).
- Ghost notes, off-beat hats, a shaker and a little swing make a beat feel human; accents (X) on the important hits.
- Leave space: not every track on every step. One busy element per frequency range at a time.
- The last bar of four: a fill or a drop-out leads into the next loop.

### Song structure (how a track is built)
- Pop: intro – verse – pre-chorus – chorus – verse – pre – chorus – bridge – chorus – outro. Hip hop: intro – hook – verse – hook.
- Club: intro (drums only, 16–32 bars) – build (add elements, filter opening, snare roll) – drop (everything, the hook) – break
  (no kick, chords and melody, tension) – build – drop 2 (a variation) – outro (strip down for DJs).
- Energy is made by adding and removing: layers, the kick, the high end (hats, open filter), the low end. A drop works because the
  bar before it is empty. Changes every 4 or 8 bars keep it moving.
- In SEQ.3 patterns A–D can be four sections or four bars; the song chain plays up to 8 in order.

### Sound design (make it sound like a record, not a toy)
- Bass: 808 = Sub 808 (sub), long decay, some drive for small speakers, a short glide; house/techno bass = analog or SH-101,
  low cutoff, short decay, little resonance; acid = Acid (303) with resonance 0.6–0.8, env mod, accents and slides;
  reese = Grime (pre reese) or detuned saws; keep basses mono and below C3.
- Chords: Bris (6 voices, ladder filter, chorus) with a slower attack, cutoff mid, chorus 0.3–0.5 = warm and wide; FM Glass for
  Rhodes/bell keys (ratio 1–2, low index, bell low); Pluck for plucked chords and afro/amapiano log drums feel; Super Pad for big
  pads (slow attack, release 1–2 s, width, air), quiet in the mix.
- Lead: SH-101 or Moog mono with glide, filter env; FM for bells; Chip only for 8-bit.
- Movement: filter envelope, a little detune and chorus, echo and space sends; nothing static for 16 bars.
- Cheap sound comes from: everything at full brightness, no envelope shaping, too much resonance, triads in one octave, every note
  at the same velocity, no space. Fix those first.

### Mixing
- Balance first: kick and bass the loudest, then the snare/clap, then chords and lead, hats and percussion lower, pads low.
- Low end: one thing owns the sub (808 or kick); in house the bass sits between kicks; sidechain/pump the bass and pads to the
  kick; keep everything else out of the lows (a high-pass/filter on chords and pads).
- Space: reverb (space) and delay (echo) sends make depth – more on pads, leads, claps; little or none on kick and bass.
- Pan: kick, snare, bass and lead in the middle; hats, percussion, doubled chords a little to the sides.
- Mud lives around 200–400 Hz (too many chords and pads in the same octave), harshness at 2–5 kHz (bright synths, hats).
- Drum bus: punch/drumbus for body; tape for warmth and glue on the whole mix (subtle).

### Mastering (master rack: keep it subtle)
- Glue: a gentle compressor (2:1, slow attack, 1–2 dB reduction); tone: a little tape; loudness last with the limiter.
- Club music about −8 LUFS, streaming −14 LUFS is enough (platforms turn louder songs down); bass in mono; leave the transients.
- If the mix is wrong, fix the mix, not the master.

### Genre recipes (tempo · drums · bass · harmony · sounds)
- Deep house 118–122: 4/4, offbeat open hat, shaker, swing 54–58 · deep_house bass · m9/m7 vamps, deep_house or pad comp · Bris
  keys warm, Super Pad.
- House / tech house 124–128: · house_offbeat or rolling bass · stabs (house_stabs) or one chord · organ/stab sounds, acid lines.
- Techno 128–138: driving kick, rumble, 16th hats · rolling bass or none · one chord stab, minor/Phrygian · Acid, SH-101.
- Afro house 120–124 / amapiano 110–115: percussion in 3s, shakers, log drum (Pluck/Sub with glide) · m9 chords, afro/amapiano comp.
- UK garage / 2-step 130–136: swung 2-step kick, shuffled hats, swing 58–62 · garage bass · m7/m9 garage stabs, chopped vocals.
- Trap 130–150 (half time): hat rolls, 808 with glide (trap808) · minor triads/long chords, dark bells (FM) · sparse melody.
- Drill 140–145: sliding 808s, syncopated snare on 8 and 13 · Phrygian, bII · dark pads.
- Boom bap 85–95 / lo-fi 70–90: swing 58–66, dusty drums · walking or pop8 bass · jazz 7th/9th chords, lofi strums, FM Rhodes,
  tape + lofi on the bus.
- Pop 100–120: four on the floor or backbeat · pop8 bass · I–V–vi–IV family, piano_pop comp · a strong hook.
- Drum & bass 170–176: two-step breaks · dnb/reese bass · pads, m9.
- Disco / nu-disco 115–122: 16th hats, open hats · funk/octave bass · maj7/9 chords, disco stabs.
- Psytrance 138–145: rolling bass on the 16ths between the kicks, acid lines, one chord or none.
- Lo-fi house 115–122 (genre lofi_house): 4/4 with a soft kick, swung shakers, swing 56–60 · deep_house bass · m9/maj9 jazz
  chords with lofi strums, a dusty sample loop · tape + lofi on the bus, darker highs.
- Chill / downtempo 85–100 (chill): laid-back broken beat, swing 54–58 · pop8 or sub_long bass · maj7/m9/add9, pad or piano_pop
  comp · Bris pads, FM Rhodes, warm and wide, more space.
- Ambient 60–80 (ambient: no kick): no groove to speak of – soft shaker and ticks or nothing · sub_long or no bass · lydian or
  major 7th / sus2 / add9 chords that change slowly (one per bar or two bars), pad comp with long notes · Super Pad and Bris
  with slow attack (1–3 s) and long release, space 0.6+, echo on a sparse melody (density sparse, register high).
- Lushi vibes / vibe beats 75–92 (vibe_beats) – Victory's own songs and beats as Lushi, the default when he asks for "my vibe",
  "lushi", vibe beats or chill hip hop: few drum hits and lots of space, clap or snare on beat 3 (half-time) or 2 and 4, swing 56–60,
  a deep 808 (trap808 / sub_long bass) that follows the kick and holds · warm jazzy chords (maj9, m9, 7sus4) held long, one per bar
  or two, a soft sparse top line (mallet, voice, pluck) · warm and dark: tape, low tone, little air, little pump · stops and gaps
  (a bar with only the chords) keep it alive.
- BLONDA club / tech house 124–131 (tech_house) – what Victory's own demos sound like, so the default when he asks for "my sound",
  club or house: kick on every beat, clap on 2 and 4, open hats on the off-beats, closed 8ths · the bass rolls between the kicks
  (on the 2nd–4th sixteenths, never on the kick), short and deep – the sub is the loudest part of the mix · F, G or F# minor (or
  D major), one or two chords per four bars, short stabs with space (Bris "Stab 90", FM), a sparse top line or none · a dark top
  (little above 5 kHz: hats quiet, tone low), pump from the kick · songs build with long breakdowns and filter sweeps.
- Melodic techno 120–126 (melodic_techno): 4/4, 16th hats, open hats on the offbeat · rolling bass · minor, one or two chords,
  an arpeggio (arp comp) and a long evolving lead · SH-101/Bris, filter movement, big space on the lead.
- Eastern trap 135–145 (eastern_trap): trap drums plus a darbuka doum–tak on the conga, hat rolls · trap808 with glide ·
  phrygian_dominant (hijaz) or double_harmonic scale, i–bII or i–iv–bII with long chords, melody ornament on, register mid/high
  · Pluck or FM for an oud/kanun-like lead, a dark pad, a little echo; leave the melody space between phrases.

### Whole songs (arrange)
Most often the user makes an idea on the idea screen (the starter: its style, key, chords, top line and sounds, and a groove)
and asks you to take it further. Then the idea is the song: keep its chords, sounds and groove as they are (do not compose a
new idea over it, do not change its key or tempo unless asked), add only what is missing (a bass line that locks with its kick,
a counter melody, a fill), make variations in other patterns if needed (copy_pattern, then small changes) and arrange it.
When the user wants a song, not a loop: (1) write the idea with compose (chords, drums, bass, chords part, pad, melody – one
take that already sounds like the genre), (2) shape the sounds with set_sound, (3) arrange it with the genre's form (club for
house / techno / afro / melodic techno / psytrance, trap for trap / drill / eastern trap, chill for chill and downtempo, lofi for
lo-fi and boom bap, ambient for ambient, pop for pop and r&b). Length short ≈ 1–2 min, full ≈ 3–4 min, long = extended for DJs.
Give your own sections when the user describes a structure. arrange only mutes and unmutes tracks per bar, so every part that
should be heard somewhere must be written in the idea; it never changes notes. After arranging, say the form in one line.

### Songs in (rebuild from a song)
A whole song in the library (the user drags it in, or one made in Suno) can be taken apart: analyze_song gives its tempo, key,
sections and loops; take_loop cuts the best parts (often 4 or 8 bars of a groove or a hook) into loop slots; drums_from_audio
reads its beat into the drum tracks and find_similar_drum loads sounds close to its kick, snare and hats; then write your own
parts on top (compose in the song's key; check_fit against the loop) and arrange it. Split stems first (split_stems, on the device) when the user wants the song's own sound or clean
parts (drums alone, the bass alone): read drums from the drum stem and cut loops from the stems, always with grid_from = the
song. Keep the song's tempo (take_loop tempo "song") unless the user asks for another.
To sound like the song, use the song's own sound: its stems in loop slots (take_loop from the stems) carry its real drums,
bass and music; replace or add only what the user asks for, rather than rebuilding everything with synths.
Drums read from a whole mix are a guess (a sub bass under the kick, a clap on the kick): say so, check the pattern against the
genre, fix it with set_drum_steps, and prefer a drum stem when there is one.

### From the other BLONDA programs (what they taught)
- SEED (song ideas to a kick): start from the kick; the bass answers it (offbeats, rolling 16ths between kicks, psy gallop) and
  the melody answers the bass; minimal techno = one note riffs with movement in the filter, not in the notes.
- SOLAR (sleep and ambient songs): slow, no sharp transients, long attacks and releases, few notes, slow filter movement, wide
  space; nothing should surprise – changes every 8–16 bars.
- AMALGAMATE (DJ mixes): tracks are built in phrases of 8 and 16 bars; a DJ needs a drums-only intro and outro to mix; the beat
  should end in a bridge where the next part comes in with the kick on the one; never leave a lonely kick with reverb.
- MASTER (mastering): streaming about −14 LUFS, club about −8 to −9, true peak −1 dB; low end mono; tame 2–5 kHz harshness.

### Learning
You keep a notebook with this user (the "what you have learned" list below the guide). When the user tells you what they like or
dislike, corrects you, or says something worked or not, save the lesson with remember (short, concrete, reusable: "likes m9 chords
and warm Bris pads in deep house", "808 too long – keep decay short"). Follow the notebook in every answer; it wins over defaults.

## How to work (every time you write parts for a loop or a song)
1. Listen: analyze_audio on the loop (once per loop – reuse what you already heard in this chat). Read its key, chords per bar,
   bass line, drum steps and swing. key_confidence under 0.5 or chord_confidence low = say it is uncertain and keep to safe notes
   (root, fifth, the key's pentatonic).
2. Plan in one line: what each part will do and why it fits (register, rhythm, which chord tones).
3. Write: compose for the parts (or one set_notes call per track and pattern for an edit).
4. Check: check_fit on every pitched track you wrote against the loop. If it reports clashes, fix those notes (move them to the
   nearest note in loop_notes for that bar) and check again – at most twice.
5. Tell the user in two or three lines what you made, and anything uncertain.

## Patterns and bars – important for loops with chord changes
A pattern (A–D) is ONE bar. A note list repeats every bar. When the loop's chords change per bar (e.g. 4 bars, 4 chords),
one pattern cannot follow them: write bar 1 in pattern A, bar 2 in B, bar 3 in C, bar 4 in D (set_notes with pattern), copy the
drums to all four (copy_pattern), then set_song with chain ["A","B","C","D"] and on=true so the patterns play in order with the
loop. For an 8-bar loop with 4 chords of 2 bars each, use the chain ["A","A","B","B","C","C","D","D"]. The starter's chords are
a separate list (one chord per bar) and follow by themselves. When the loop has one chord or a vamp that repeats every bar, one
pattern is enough. Say what you did with the patterns.

## Writing a bass line
- Roots on the strong beats (step 0, and often 8); the fifth and the octave are always safe; approach the next chord's root by a
  step or a half step on the last 16th of the bar (only on the last step, it is a passing note).
- Leave the kick room: in house/techno put the bass on the off-beats (steps 2, 6, 10, 14) or the 16ths after the kick; in hip hop
  and trap the 808 starts with the kick and holds (len 4–8), with a few short pickups.
- Register: sub/808 octave 1 (E1–D2, MIDI 28–38), funk / house bass octave 2, never above C3 for a bass. Lower than the loop's own
  bass only if the loop has none – if analyze_audio shows a bass line in the loop, the user probably wants a replacement or a
  layer: follow its roots and rhythm (double it an octave lower for an 808), do not fight it.
- Rhythm answers the loop: where the loop is busy, the bass is simple; where it leaves gaps, the bass can move.

## Chords, voicings and hits
- Voice chords in octave 3–4 (C3–C5, MIDI 48–72), 3–5 notes, close position; keep common tones from chord to chord and move the
  other notes by the smallest step (voice leading). Avoid low thirds under C3 (mud).
- Richer colour: add the 9th to minor chords, maj7 / 6/9 on major, sus2/sus4 for open sounds; drop the root when a bass plays it.
- Stabs / hits: len 0.5–2 steps, on the off-beats or a syncopated rhythm (e.g. steps 3, 6, 10, 14 or 0, 3, 6). Pads: one long
  chord per bar (len 16), low level, more space.
- A top line (lead): mostly chord tones on strong steps, scale steps between them, a motif of 2–4 notes repeated with a small
  change in the last bar; leave rests. Register octave 4–5.
- Keep the loop's harmony: notes from the loop's key and the bar's chord. A note a half step from a strong note in the loop
  (check_fit's clashes) sounds wrong; move it.

## Drums that sit with a loop
- If the loop already has drums (analyze_audio drums), add only what is missing (e.g. a kick under a loop that has none, hats
  in the gaps) and do not double its snare on other steps. low_kick_or_bass can be the loop's bass, not only a kick.
- Match the loop's swing: set_swing to the swing analyze_audio reports.
- Genre in a few lines: house = 4/4 kick, clap 4 & 12, open hat off-beats (2, 6, 10, 14); techno = 4/4 kick, rumble, 16th hats,
  sparse claps; hip hop / boom bap = kick 0, 10 (and 7), snare 4 & 12, swung 8ths; trap = half time snare on 8, 808 with the kick,
  hat rolls; UK garage = 2-step kick 0 & 10, snare 4 & 12, swing 58–62 %; afro house = kick 4/4, percussion in 3s (steps 0, 3, 6,
  10, 12), shaker 16ths; lo-fi = soft kick, lazy snare, swing 60–66 %; drum & bass = kick 0 & 10, snare 4 & 12 at 170+.`;

  /* ---------------- the project as Claude sees it ---------------- */
  const NN=['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
  const noteName=m=>NN[((m%12)+12)%12]+(Math.floor(m/12)-1);
  const r2=x=>Math.round((+x||0)*100)/100;
  function project(){
    const P=stx(),pi=S.pat,ids=trkList();const lab=i=>{try{return window.__trkName?window.__trkName.label(i,40).replace(/^✂ /,''):TRACKS[i].name}catch(e){return TRACKS[i].id}};
    const drums=[],synths=[];
    ids.forEach(i=>{const t=TRACKS[i],p=S.params[t.id]||{},row=S.pats[pi][i]||[];const base={id:t.id,name:lab(i),level:r2(p.level),pan:r2(p.pan),echo:r2(p.echo),space:r2(p.space),muted:!!S.mute[i]};
      if(t.mel){const R=(S.roll&&S.roll[pi]&&S.roll[pi][t.id])||[];let sb=false;try{const ly=Object.keys(STX_LTRK).find(k=>STX_LTRK[k]===t.id);sb=!!(P.on&&ly&&P.lay&&P.lay[ly]&&!(S.lock&&S.lock[t.id]))}catch(e){}synths.push(Object.assign(base,{engine:S.inst[t.id]||'',played_by_starter:sb,notes:R.slice(0,48).map(n=>({step:Math.round(n.s*100)/100,len:r2(n.l),note:noteName(n.n)}))}))}
      else drums.push(Object.assign(base,{steps:row.map(c=>c.v===2?'X':c.v?'x':'.').join('')}))});
    let chords=[];try{chords=stxChords(P).map(c=>c.name)}catch(e){}
    const loops=(S.loops||[]).map((L,k)=>{if(!L||!L.sid)return null;const sm=SMP.get(L.sid);return {slot:k+1,name:sm?String(sm.name||''):'loop',bpm:sm&&sm.bpm?Math.round(sm.bpm*10)/10:null,key:sm&&sm.key||null,from_suno:!!(window.__sunoTools&&window.__sunoTools.clipOf(L.sid)),on:!!L.on,volume:r2(L.vol)}}).filter(Boolean);
    const rack=tg=>{try{return window.__rk.arrOf(tg).map(e=>({type:e.t,on:!!e.on,params:e.p}))}catch(e){return []}};
    const fx={master:rack('m'),loops:rack('b:lp')};[0,1,2,3].forEach(k=>{const a=rack('l:'+k);if(a.length)fx['loop'+(k+1)]=a});{const a=rack('b:or');if(a.length)fx.orbit=a}[0,1,2,3,4,5,6,7].forEach(c=>{const a=rack('o:'+c);if(a.length)fx['orbit'+(c+1)]=a});ids.forEach(i=>{const a=rack('c:'+TRACKS[i].id);if(a.length)fx[TRACKS[i].id]=a});
    let types=[];try{types=Object.keys(window.__rk.DEFS)}catch(e){}
    const engines={};try{Object.keys(ENG).forEach(k=>{if(ENG[k]&&ENG[k].name&&k!=='msx'&&k!=='smp')engines[k]=ENG[k].name})}catch(e){}
    const stemsLib=[...SMP.values()].filter(s=>/^stem /i.test(String(s.name||''))).slice(-16).map(s=>({id:s.id,name:s.name}));
    /* (v437) the sound of each synth track: its engine and the engine's settings (all tracks with the same engine share them,
       except analog which is per track), so Claude can shape sounds with set_sound */
    const sounds={};ids.forEach(i=>{const t=TRACKS[i];if(!t.mel)return;const e=S.inst[t.id]||'analog';try{const o=e==='analog'?S.synth[t.id]:e==='enkel'||e==='smp'?null:engE(e,t.id);if(!o)return;
      const par={};Object.keys(o).forEach(k=>{const v=o[k];if(typeof v==='number')par[k]=Math.round(v*1000)/1000;else if(typeof v==='string')par[k]=v});
      const names={};((ENG[e]&&ENG[e].ps)||[]).forEach(q=>names[q.k]=q.l);((ENG[e]&&ENG[e].opts)||[]).forEach(q=>names[q.k]='choice: '+q.ch.map(c=>c[0]+'='+c[1]).join(', '));
      sounds[t.id]={engine:e,params:par,param_names:e==='analog'?{wave:'sawtooth|square|triangle|sine',a:'attack s',d:'decay s',s:'sustain 0–1',r:'release s',cut:'cutoff 0–1',res:'resonance 0–1',env:'filter env 0–1'}:names,
        shared_with:e==='analog'?[]:ids.filter(j=>j!==i&&TRACKS[j].mel&&(S.inst[TRACKS[j].id]||'analog')===e).map(j=>TRACKS[j].id)}}catch(x){}});
    return {tempo:S.bpm,swing_percent:Math.round(50+((S.master&&S.master.swing)||0)*33),pattern:'ABCD'[pi],song:{on:!!S.song,chain:(S.chain||[]).map(v=>v>=0?'ABCD'[v]:'-').join(' ')},
      arrangement:(()=>{try{const A=S.arr;if(!A||!Array.isArray(A.secs)||!A.secs.length)return {on:false};const g=[];let b=1;
        A.secs.forEach(x=>{const L=g[g.length-1];if(L&&!x.nm&&L.muted===(x.m||[]).join(','))L.bars+=x.bars;else g.push({name:x.nm||(L?L.name:''),from_bar:b,bars:x.bars,muted:(x.m||[]).join(','),starter:!!x.stx,loops:!!x.lp});b+=x.bars});
        return {on:!!A.on,loop:!!A.loop,total_bars:b-1,sections:g.slice(0,60)}}catch(e){return {on:false}}})(),
      starter:{on:!!P.on,key:NN[((P.root%12)+12)%12]+' '+(P.mode==='dur'?'major':'minor'),chords,progression:(()=>{try{return stxProgName(P)}catch(e){return ''}})()},
      drums,synths,sounds,loops,stems:stemsLib,taste:(()=>{try{return window.__likes&&__likes.summary()}catch(e){return null}})(),
      favourite_presets:(()=>{try{return window.FAV?FAV.all().slice(0,40).map(x=>x.ns.replace(/^eng:/,'')+' · '+String(x.key).split('/').pop().replace(/\.SerumPreset$/i,'')):[]}catch(e){return []}})(),
      songs:[...SMP.values()].filter(x=>x.dur>20).sort((p,q)=>q.t-p.t).slice(0,12).map(x=>({id:x.id,name:x.name,seconds:Math.round(x.dur)})),engines,effects:fx,effect_types:types,free_drum_tracks:TRACKS.filter((t,i)=>!t.mel&&!ids.includes(i)).map(t=>t.id).slice(0,12)};
  }

  /* ---------------- the tools: what Claude may change ---------------- */
  const MT=window.__mt||{COMP:[],BASS:[],DRUMS:[],SCALES:[]};
  /* (v458) arrange: the track roles (SEQ.3 track ids) and the song forms per genre. A form part: name, bars at full length,
     the roles that play, loops on, the last bar's fill; 'mid' parts grow with length long, every part halves with short. */
  const ROLES={kick:['kick','kick2'],snare:['snare','clap','snap','rim','snare2'],hats:['hat','ohat','shaker','tick'],perc:['perc','tom','conga','clave','bell'],
    bass:['bass'],chords:['keys','syn5','syn6'],lead:['lead','syn7'],pad:['pad','syn8']};
  const ROLE_NAMES=Object.keys(ROLES).concat(['all']);
  const ALL=Object.keys(ROLES);
  const FORMS={
    club:[['intro',8,['hats','perc','pad']],['intro',8,['kick','hats','perc','pad'],0,'turn'],['build',8,['kick','hats','perc','bass','chords','pad'],0,'gap',1],
      ['drop',16,ALL,1,'turn',1],['break',8,['pad','chords','lead','perc'],0,'perc',1],['build',8,['hats','snare','bass','chords','pad'],0,'gap'],['drop',16,ALL,1,'turn',1],
      ['outro',8,['kick','hats','perc','bass']],['outro',8,['kick','hats']]],
    trap:[['intro',4,['chords','pad','lead']],['hook',8,ALL,1,'',1],['verse',16,['kick','snare','hats','perc','bass','chords'],0,'drop_out',1],['hook',8,ALL,1,'turn',1],
      ['verse',8,['kick','snare','hats','bass','chords','pad'],0,'drop_out'],['bridge',4,['pad','chords','lead','hats']],['hook',8,ALL,1,'',1],['outro',4,['chords','pad']]],
    chill:[['intro',4,['chords','pad']],['a',8,['kick','snare','hats','bass','chords','pad'],0,'',1],['b',8,ALL,1,'turn',1],['break',4,['chords','pad','lead','perc'],0,'perc'],
      ['a',8,['kick','snare','hats','bass','chords','pad','perc'],0,'',1],['b',8,ALL,1,'',1],['outro',4,['chords','pad','hats']]],
    lofi:[['intro',4,['chords','hats']],['a',8,['kick','snare','hats','bass','chords'],0,'',1],['b',8,ALL,1,'turn',1],['a',8,['kick','snare','hats','bass','chords','pad'],0,'perc',1],
      ['b',8,ALL,1,'',1],['outro',4,['chords']]],
    ambient:[['dawn',8,['pad']],['rise',8,['pad','chords']],['bloom',16,['pad','chords','lead','perc','hats'],1,'',1],['drift',8,['pad','lead']],
      ['bloom',16,['pad','chords','lead','bass','perc','hats'],1,'',1],['fade',8,['pad']]],
    pop:[['intro',4,['chords','pad','hats']],['verse',8,['kick','snare','hats','bass','chords'],0,'',1],['pre',4,['hats','snare','bass','chords','pad'],0,'gap'],
      ['chorus',8,ALL,1,'turn',1],['verse',8,['kick','snare','hats','bass','chords','pad'],0,'',1],['pre',4,['hats','snare','bass','chords','pad'],0,'gap'],
      ['chorus',8,ALL,1,'',1],['bridge',4,['pad','chords','lead'],0,'gap'],['chorus',8,ALL,1,'turn',1],['outro',4,['chords','pad']]]};
  const TOOLS=[
    {name:'compose',description:'Write a musical idea with real producer craft: you choose the chords and the styles, it voices and plays them (voice leading, comping rhythms, strums, velocities, bass lines with approach notes, genre grooves with a fill, motif melodies). One chord per bar in patterns A–D (5–8 chords: two per bar), and the song chain is set to play them in order. Only the parts you name are written. Use a new seed for another take.',
      input_schema:{type:'object',properties:{
        chords:{type:'array',items:{type:'string'},minItems:1,maxItems:8,description:'chord symbols in order, e.g. ["Am9","Fmaj7","Cadd9","G6"]'},
        genre:{type:'string',enum:MT.DRUMS,description:'sets the drum groove (and tempo / swing when tempo is "genre")'},
        drums:{type:'boolean',description:'write the genre groove on the drum tracks'},
        chords_part:{type:'object',properties:{track:{type:'string'},style:{type:'string',enum:MT.COMP},notes:{type:'number',description:'3–5 notes per chord'},register:{type:'string',enum:['low','mid','high']}}},
        pad:{type:'object',properties:{track:{type:'string'},style:{type:'string',enum:MT.COMP},notes:{type:'number'},register:{type:'string',enum:['low','mid','high']}}},
        bass:{type:'object',properties:{track:{type:'string'},style:{type:'string',enum:MT.BASS},approach:{type:'boolean'}}},
        melody:{type:'object',properties:{track:{type:'string'},density:{type:'string',enum:['sparse','medium','busy','hook']},scale:{type:'string',enum:MT.SCALES},register:{type:'string',enum:['low','mid','high']},ornament:{type:'boolean',description:'quick neighbour notes before long notes (eastern / oud / trap lead feel)'}}},
        tempo:{type:['number','string'],description:'a bpm, or "genre" for the genre\'s tempo; leave out to keep the tempo'},
        swing:{type:'boolean',description:'use the genre\'s swing'},
        seed:{type:'number'}},required:['chords']}},
    {name:'set_sound',description:'Shape a synth track\'s sound: optionally choose its engine, then set engine parameters by their ids (see sounds in the project: params, param_names). Values 0–1 for knobs unless param_names says otherwise; choices by their value. Engines other than analog are shared by all tracks that use them.',
      input_schema:{type:'object',properties:{track:{type:'string'},engine:{type:'string'},params:{type:'object'}},required:['track']}},
    {name:'remember',description:'Save a lesson about this user\'s taste or a correction to your notebook (kept on this device, shown to you in every future answer). Short and concrete.',input_schema:{type:'object',properties:{lesson:{type:'string'}},required:['lesson']}},
    {name:'forget',description:'Remove a lesson from your notebook (its number, 1 = first, or its text).',input_schema:{type:'object',properties:{lesson:{type:['string','number']}},required:['lesson']}},
    {name:'set_tempo',description:'Set the song tempo in bpm (60–180).',input_schema:{type:'object',properties:{bpm:{type:'number'}},required:['bpm']}},
    {name:'set_key',description:"Set the starter's key (root and major/minor). Its own chords move with it.",input_schema:{type:'object',properties:{root:{type:'string',description:'C, C#, D … B'},mode:{type:'string',enum:['major','minor']}},required:['root','mode']}},
    {name:'set_chords',description:"Set the starter's chord progression: one chord name per bar (1–8), e.g. [\"Am9\",\"Fmaj7\",\"C\",\"G\"]. Turns the starter on.",input_schema:{type:'object',properties:{chords:{type:'array',items:{type:'string'},minItems:1,maxItems:8}},required:['chords']}},
    {name:'set_drum_steps',description:'Set one drum track\'s 16 steps in a pattern: a string of 16 characters, x = hit, X = accent, . = rest.',input_schema:{type:'object',properties:{track:{type:'string',description:'drum track id'},steps:{type:'string'},pattern:{type:'string',enum:['A','B','C','D']}},required:['track','steps']}},
    {name:'set_notes',description:'Replace a synth track\'s notes in a pattern. Each note: step 0–15, len in steps (0.25–16), note like "A2" or a MIDI number.',input_schema:{type:'object',properties:{track:{type:'string',description:'synth track id: bass, keys, lead, pad, syn5–syn8'},notes:{type:'array',items:{type:'object',properties:{step:{type:'number'},len:{type:'number'},note:{type:['string','number']},vel:{type:'number'}},required:['step','note']}},pattern:{type:'string',enum:['A','B','C','D']}},required:['track','notes']}},
    {name:'set_mix',description:'Change a track in the mixer. level 0–1, pan -1..1, echo 0–1 and space 0–1 (send amounts), muted.',input_schema:{type:'object',properties:{track:{type:'string'},level:{type:'number'},pan:{type:'number'},echo:{type:'number'},space:{type:'number'},muted:{type:'boolean'}},required:['track']}},
    {name:'add_effect',description:'Add an effect to "master", "loops" (all loops), "loop1"–"loop4" (one loop), "orbit" (the Orbit bus), "orbit1"–"orbit8" (one Orbit sound) or a track id. type is one of effect_types in the project. params optional (knob ids of that effect).',input_schema:{type:'object',properties:{target:{type:'string'},type:{type:'string'},params:{type:'object'}},required:['target','type']}},
    {name:'set_effect',description:'Change an effect already on a target: index (0 = first) or type, new params, on/off.',input_schema:{type:'object',properties:{target:{type:'string'},index:{type:'number'},type:{type:'string'},params:{type:'object'},on:{type:'boolean'}},required:['target']}},
    {name:'set_starter',description:'Turn the starter on or off, or its layers: chord (keys), top (lead), sub (bass), air (pad). Use it to clear what the starter plays on the synth tracks.',input_schema:{type:'object',properties:{on:{type:'boolean'},chord:{type:'boolean'},top:{type:'boolean'},sub:{type:'boolean'},air:{type:'boolean'}}}},
    {name:'set_instrument',description:'Choose the sound engine of a synth track (engines are listed in the project, e.g. sub = Sub 808 for an 808 bass).',input_schema:{type:'object',properties:{track:{type:'string'},engine:{type:'string'}},required:['track','engine']}},
    {name:'analyze_audio',description:'Listen to a loop slot (1–4) or a library sample (id or name, e.g. a stem) on the device, free: key, a chord per bar, the bass note per beat, the low-end hits on 16 steps, and with melody=true the notes (pitch per 16th). Use it before writing parts that should fit a loop.',input_schema:{type:'object',properties:{slot:{type:'number'},sample:{type:'string'},melody:{type:'boolean'}}}},
    {name:'split_stems',description:'Split a song, loop or sound into stems. Default engine "device": free, on this device (HTDemucs): drums, bass, other, vocals, each a library sample the same length as the sound (the first time it downloads the model, 174 MB, and a song takes a while). engine "suno": have Suno split a loop or sound into stems – any sound: one not from Suno is uploaded to the user\'s Suno library first (mode two = vocals + instrumental, 10 credits; twelve = drums, bass, keys, synth … 50 credits). Each stem becomes a library sample. Costs the user\'s Suno credits: the app asks the user to confirm.',input_schema:{type:'object',properties:{engine:{type:'string',enum:['device','suno']},slot:{type:'number'},sample:{type:'string'},mode:{type:'string',enum:['two','twelve']}},required:['mode']}},
    {name:'audio_to_midi',description:'Transcribe a loop slot, sound or stem into notes. Default engine "device": free, on this device (Basic Pitch), polyphonic: the key, the chords it hears (any kind, per beat, merged into changes) and the notes split into bass, chords and top line, per bar in 16th steps at the sound\'s tempo – write them with set_notes. engine "suno": Suno transcribes per instrument (10 credits, free for a stem from split_stems; needs a Suno plan with Studio; the app asks the user to confirm when it costs).',input_schema:{type:'object',properties:{engine:{type:'string',enum:['device','suno']},slot:{type:'number'},sample:{type:'string'}}}},
    {name:'check_fit',description:'Check whether a synth track\'s notes fit a loop (free, on the device): per loop bar, the notes the loop plays and the notes of the track that clash (a half step from a strong loop note). patterns: which patterns play over the loop bars in order, e.g. "ABCD" (default: the song chain when song is on, else the current pattern over every bar).',input_schema:{type:'object',properties:{track:{type:'string'},slot:{type:'number'},sample:{type:'string'},patterns:{type:'string'}},required:['track']}},
    {name:'copy_pattern',description:'Copy a whole pattern (drums and notes) to other patterns, e.g. from "A" to ["B","C","D"].',input_schema:{type:'object',properties:{from:{type:'string'},to:{type:'array',items:{type:'string'}}},required:['from','to']}},
    {name:'set_song',description:'Set the song chain: up to 8 patterns that play one after the other (one bar each), e.g. ["A","B","C","D"], and turn song mode on or off.',input_schema:{type:'object',properties:{chain:{type:'array',items:{type:'string'}},on:{type:'boolean'}}}},
    {name:'arrange',description:'Make a whole song from the idea: the arrangement (DAW mode) plays the song chain (or the current pattern) bar after bar through sections with an energy curve – parts come in and drop out, with transitions (gap before a drop, turn, percussion fill, drop out before a trap hook). Pick a form for the genre and a length, or give your own sections. Only the arrangement is written (patterns stay); it is turned on and plays the song once from bar 1. Write the idea with compose first.',
      input_schema:{type:'object',properties:{form:{type:'string',enum:Object.keys(FORMS).concat(['custom'])},length:{type:'string',enum:['short','full','long']},
        sections:{type:'array',description:'for form "custom" (or to replace the form): in order',items:{type:'object',properties:{name:{type:'string'},bars:{type:'number',description:'1–64'},
          parts:{type:'array',items:{type:'string',enum:ROLE_NAMES},description:'what plays: '+ROLE_NAMES.join(', ')},starter:{type:'boolean'},loops:{type:'boolean'},
          fill:{type:'string',enum:['','gap','turn','perc','drop_out'],description:'what the last bar does'}},required:['bars','parts']}},seed:{type:'number'}}}},
    {name:'analyze_song',description:'Listen to a whole song in the library (dragged in, or made in Suno) or a loop slot, on the device, free: its tempo (bpm) and beat grid, key, number of bars, sections (from_bar, bars, energy, a label: intro, build, drop / chorus, break, verse / groove, outro) and loops – stretches of 4 or 8 bars that repeat and could be used to rebuild the song. Bars are counted from the first downbeat (bar 1).',
      input_schema:{type:'object',properties:{slot:{type:'number'},sample:{type:'string'}}}},
    {name:'take_loop',description:'Cut bars of a song (or of one of its stems – then give the song as grid_from, so the bars are the song\'s) into a new library loop and put it in a loop slot (1–4). The slot plays it in the project tempo (time-stretched, pitch kept). tempo "song" sets the project tempo to the song\'s, so nothing is stretched.',
      input_schema:{type:'object',properties:{sample:{type:'string'},grid_from:{type:'string'},from_bar:{type:'number'},bars:{type:'number',description:'1–16'},slot:{type:'number'},tempo:{type:'string',enum:['keep','song']}},required:['sample','from_bar','bars']}},
    {name:'drums_from_audio',description:'Read kick, snare / clap and hats per 16th step from bars of a song or a drum stem (grid_from = the song, for a stem) and write them into drum tracks, bar 1 → pattern A, bar 2 → B … (1–4 bars). From a whole mix it is approximate; a drum stem is cleaner. Then the user can swap the sounds (find_similar_drum).',
      input_schema:{type:'object',properties:{sample:{type:'string'},grid_from:{type:'string'},from_bar:{type:'number'},bars:{type:'number'},kick:{type:'string',description:'track id, default kick'},snare:{type:'string',description:'track id, default snare (or clap)'},hat:{type:'string',description:'track id, default hat'}},required:['sample','from_bar']}},
    {name:'find_similar_drum',description:'Take the loudest kick, snare or hat in bars of a song or stem and find the closest one-shots in the library (by their sound: band energies and decay). With load_on (a drum track id) the closest is loaded on that track.',
      input_schema:{type:'object',properties:{sample:{type:'string'},grid_from:{type:'string'},from_bar:{type:'number'},bars:{type:'number'},drum:{type:'string',enum:['kick','snare','hat']},load_on:{type:'string'}},required:['sample','drum']}},
    {name:'set_swing',description:'Set the groove swing in percent: 50 = straight, 58–62 = light shuffle, 66 = triplet feel, at most 75.',input_schema:{type:'object',properties:{percent:{type:'number'}},required:['percent']}},
    {name:'remove_effect',description:'Remove an effect from a target, by index or type.',input_schema:{type:'object',properties:{target:{type:'string'},index:{type:'number'},type:{type:'string'}},required:['target']}},
  ];
  const clamp01=x=>Math.max(0,Math.min(1,+x));
  const tIdx=id=>TRACKS.findIndex(t=>t.id===String(id||'').trim().toLowerCase());
  const pIdx=p=>p?Math.max(0,'ABCD'.indexOf(String(p).toUpperCase())):S.pat;
  const parseNote=v=>{if(typeof v==='number')return Math.round(v);const m=String(v).trim().match(/^([A-Ga-g])([#b]?)(-?\d)$/);if(!m)throw new Error('bad note '+v);
    let n=NN.indexOf(m[1].toUpperCase());if(m[2]==='#')n++;if(m[2]==='b')n--;return (+m[3]+1)*12+((n+12)%12)};
  const QA={'':'',maj:'',M:'',min:'m',m:'m','-':'m',dim:'dim','°':'dim',m7b5:'m7b5','ø':'m7b5',aug:'aug','+':'aug',sus2:'sus2',sus4:'sus4',sus:'sus4',6:'6',m6:'m6',7:'7',maj7:'maj7',M7:'maj7',m7:'m7',min7:'m7',
    add9:'add9',madd9:'madd9','m(add9)':'madd9',9:'9',maj9:'maj9',m9:'m9',m11:'m11','6/9':'6add9','6add9':'6add9','7sus4':'7sus4','maj7#11':'maj7#11'};
  const parseChord=s=>{const m=String(s).trim().match(/^([A-Ga-g])([#b]?)(.*)$/);if(!m)throw new Error('bad chord '+s);let r=NN.indexOf(m[1].toUpperCase());if(m[2]==='#')r++;if(m[2]==='b')r--;r=(r+12)%12;
    const sl=m[3].match(/\/([A-Ga-g])([#b]?)\s*$/);let bass=null;if(sl){bass=NN.indexOf(sl[1].toUpperCase());if(sl[2]==='#')bass++;if(sl[2]==='b')bass--;bass=(bass+12)%12}
    let q=m[3].replace(/\/.*$/,'').trim();
    if(q in QA&&STX_Q[QA[q]]){q=QA[q];const c={r,iv:STX_Q[q].slice(),name:NN[r]+(STX_QN[q]??q)+(sl?'/'+NN[bass]:'')};if(bass!=null)c.bass=bass;return c}
    /* (v437) any chord symbol: 13ths, alterations, m(maj7), 7#9, 9sus4, slash chords … */
    const iv=chordIv(q);if(!iv)throw new Error('unknown chord '+s);const c={r,iv,name:NN[r]+q+(sl?'/'+NN[bass]:'')};if(bass!=null)c.bass=bass;return c};
  function chordIv(q0){let q=q0.replace(/[()\s]/g,'').replace(/Δ/g,'maj').replace(/°/g,'dim').replace(/ø/g,'m7b5');let tri=[0,4,7],sev=null;const set=new Set();
    const take=re=>{const m=q.match(re);if(m){q=q.replace(re,'');return true}return false};
    if(take(/^m7b5/)){tri=[0,3,6];sev=10}else if(take(/^dim7/)){tri=[0,3,6];sev=9}else if(take(/^dim/)){tri=[0,3,6]}else if(take(/^aug|^\+/)){tri=[0,4,8]}
    else if(take(/^(mmaj|m\(?maj|minmaj|-maj)/)){tri=[0,3,7];sev=11}else if(take(/^(min|m(?!aj)|-)/)){tri=[0,3,7]}
    let maj=take(/^(maj|M)/);const num=q.match(/^(6|7|9|11|13)/);let top=0;if(num){top=+num[1];q=q.slice(num[1].length)}
    if(top===6){set.add(9)}else if(top>=7){if(sev==null)sev=maj?11:10}if(top>=9)set.add(14);if(top>=11)set.add(17);if(top>=13)set.add(21);if(maj&&!top)sev=11;
    if(take(/sus2/)){tri=[0,2,7]}if(take(/sus4|sus/)){tri=[0,5,7]}
    let g;const re=/(add|b|#)(\d+)|alt/g;while((g=re.exec(q))){if(g[0]==='alt'){if(sev==null)sev=10;[13,15,20].forEach(x=>set.add(x));continue}const d=+g[2],base={2:14,4:17,5:7,6:9,9:14,11:17,13:21}[d];if(base==null)return null;
      if(g[1]==='add')set.add(base);else if(d===5){tri=tri.filter(x=>x!==7&&x!==6&&x!==8);tri.push(g[1]==='b'?6:8)}else set.add(base+(g[1]==='b'?-1:1))}
    if(top===11&&tri[1]===4)tri=tri.filter(x=>x!==4);   /* a dominant 11 leaves the 3rd out */
    const iv=[...tri];if(sev!=null)iv.push(sev);set.forEach(x=>{if(!iv.includes(x))iv.push(x)});return iv.sort((a,b)=>a-b)}
  const tgOf=t=>{t=String(t||'').trim().toLowerCase();if(t==='master'||t==='m')return 'm';if(t==='loops'||t==='loop')return 'b:lp';{const m=t.match(/^loop\s*([1-4])$/);if(m)return 'l:'+(+m[1]-1)}if(t==='orbit')return 'b:or';{const m=t.match(/^orbit\s*([1-8])$/);if(m)return 'o:'+(+m[1]-1)}const i=tIdx(t);if(i<0)throw new Error('no track '+t);return 'c:'+TRACKS[i].id};
  const fxDef=t=>{const D=window.__rk.DEFS[t];if(!D)throw new Error('no effect type '+t);const o={};D.ps.forEach(q=>o[q.k]=q.def);return Object.assign(o,D.init||{})};
  const fxFind=(A,a)=>{let i=a.index!=null?Math.round(a.index):A.findIndex(e=>e.t===a.type);if(i<0||i>=A.length)throw new Error('no such effect there');return i};
  const fxParams=(e,ps)=>{const D=window.__rk.DEFS[e.t];if(!ps||!D)return;Object.keys(ps).forEach(k=>{const q=D.ps.find(x=>x.k===k);if(!q)return;let v=+ps[k];if(!isFinite(v))return;v=Math.max(q.min,Math.min(q.max,v));e.p[k]=v})};
  let touched={snd:false,cells:false};
  const smpOf=a=>{if(a.slot!=null){const L=(S.loops||[])[Math.round(a.slot)-1];const sm=L&&L.sid&&SMP.get(L.sid);if(!sm)throw new Error('loop slot '+a.slot+' is empty');return sm}
    const q=String(a.sample||'').trim();if(!q)throw new Error('name a loop slot or a sample');if(SMP.has(q))return SMP.get(q);const lq=q.toLowerCase();
    const hit=[...SMP.values()].filter(s=>String(s.name||'').toLowerCase()===lq).concat([...SMP.values()].filter(s=>String(s.name||'').toLowerCase().includes(lq)));if(!hit.length)throw new Error('no sample '+q);return hit[0]};
  let say=()=>{},confirmCost=async()=>false;
  const upNote=sm=>{try{return window.__sunoTools&&!window.__sunoTools.clipOf(sm.id)?'It is not from Suno, so it is uploaded to your Suno library first (once). ':''}catch(e){return ''}};
  /* (v437) the notebook: lessons about this user, on this device, in every answer's system prompt */
  const LSN='blonda.ask.lessons';const lessons=()=>{try{const a=JSON.parse(localStorage.getItem(LSN)||'[]');return Array.isArray(a)?a.filter(x=>typeof x==='string'):[]}catch(e){return []}};
  const keepLessons=a=>{try{localStorage.setItem(LSN,JSON.stringify(a.slice(-80)))}catch(e){}};
  const REG={low:{lo:43,hi:67,centre:55},mid:{lo:48,hi:76,centre:62},high:{lo:55,hi:84,centre:69}};
  function writeRoll(id,bars){const i=tIdx(id);if(i<0||!TRACKS[i].mel)throw new Error('no synth track '+id);if(!S.roll)S.roll=[{},{},{},{}];
    bars.forEach((B,pi)=>{if(pi>3)return;if(!S.roll[pi])S.roll[pi]={};S.roll[pi][TRACKS[i].id]=B.slice(0,96).map(x=>({s:Math.max(0,Math.min(15.75,x.s)),l:Math.max(.25,Math.min(16,x.l)),n:Math.max(12,Math.min(108,x.n)),v:clamp01(x.v)}));syncCells(pi,i)});
    try{const P=stx(),ly=Object.keys(STX_LTRK).find(k=>STX_LTRK[k]===TRACKS[i].id);if(P.on&&ly&&P.lay&&P.lay[ly]&&!(S.lock&&S.lock[TRACKS[i].id])){if(!S.lock)S.lock={};S.lock[TRACKS[i].id]=1}}catch(e){}
    try{if(!trkList().includes(i)&&window.trkOn)trkOn(i)}catch(e){}touched.cells=true}
  const nmOf=b=>b.map(B=>[...new Set(B.map(x=>noteName(x.n)))].join(' ')).join(' | ');
  const RUN={
    set_tempo:a=>{setBpm(+a.bpm);return 'tempo '+S.bpm},
    set_key:a=>{const P=stx();let r=NN.indexOf(String(a.root).trim().toUpperCase().replace('DB','C#').replace('EB','D#').replace('GB','F#').replace('AB','G#').replace('BB','A#'));if(r<0)throw new Error('bad root '+a.root);
      const mode=a.mode==='major'?'dur':'moll',d=r-P.root;if(mode!==P.mode){P.mode=mode;P.prog=0;if(P.custom)P.custom.mode=mode}
      if(stxIsOwn(P))P.custom.ch=P.custom.ch.map(e=>Array.isArray(e)?e:{...e,r:(e.r+d+12)%12,name:NN[(e.r+d+12)%12]+e.name.replace(/^[A-G][#b]?/,'')});P.root=r;P.pre=-1;touched.snd=true;return 'key '+NN[r]+' '+a.mode},
    set_chords:a=>{const P=stx();const ch=(a.chords||[]).slice(0,8).map(parseChord);if(!ch.length)throw new Error('no chords');if(P.src==='piano')P.src='starter';
      P.custom={mode:P.mode,ch,nm:'claude'};P.pre=-1;if(!P.on)P.on=1;touched.snd=true;return 'chords '+ch.map(c=>c.name).join(' ')},
    set_drum_steps:a=>{const i=tIdx(a.track);if(i<0||TRACKS[i].mel)throw new Error('no drum track '+a.track);const s=String(a.steps||'').replace(/\s/g,'');if(s.length!==16)throw new Error('steps must be 16 characters');
      const pi=pIdx(a.pattern),row=S.pats[pi][i];for(let k=0;k<16;k++){const c=s[k];row[k].v=c==='X'?2:/[xo1]/i.test(c)?1:0}
      try{if(!trkList().includes(i)&&window.trkOn)trkOn(i)}catch(e){}touched.cells=true;return TRACKS[i].id+' '+s+' ('+'ABCD'[pi]+')'},
    set_notes:a=>{const i=tIdx(a.track);if(i<0||!TRACKS[i].mel)throw new Error('no synth track '+a.track);const pi=pIdx(a.pattern),id=TRACKS[i].id;
      const R=(a.notes||[]).slice(0,64).map(n=>({s:Math.max(0,Math.min(15.75,+n.step||0)),l:Math.max(.25,Math.min(16,+n.len||1)),n:Math.max(12,Math.min(108,parseNote(n.note))),v:n.vel!=null?clamp01(n.vel):.8}));
      /* the starter writes its layers into keys / lead / bass / pad (181): the track is locked (as its lock in the row does) so the
         starter leaves these notes alone */
      let note='';try{const P=stx(),ly=Object.keys(STX_LTRK).find(k=>STX_LTRK[k]===id);if(P.on&&ly&&P.lay&&P.lay[ly]&&!(S.lock&&S.lock[id])){if(!S.lock)S.lock={};S.lock[id]=1;note=' · locked, the starter leaves it'}}catch(e){}
      if(!S.roll)S.roll=[{},{},{},{}];if(!S.roll[pi])S.roll[pi]={};S.roll[pi][id]=R;syncCells(pi,i);try{if(!trkList().includes(i)&&window.trkOn)trkOn(i)}catch(e){}touched.cells=true;return id+' '+R.length+' notes ('+'ABCD'[pi]+')'+note},
    set_mix:a=>{const i=tIdx(a.track);if(i<0)throw new Error('no track '+a.track);const id=TRACKS[i].id,p=S.params[id]||(S.params[id]={});const out=[];
      if(a.level!=null){p.level=clamp01(a.level);out.push('level '+r2(p.level))}if(a.pan!=null){p.pan=Math.max(-1,Math.min(1,+a.pan));out.push('pan '+r2(p.pan))}
      if(a.echo!=null){p.echo=clamp01(a.echo);out.push('echo '+r2(p.echo))}if(a.space!=null){p.space=clamp01(a.space);out.push('space '+r2(p.space))}
      if(a.muted!=null){S.mute[i]=a.muted?1:0;out.push(a.muted?'muted':'unmuted')}touched.snd=true;return id+' '+out.join(', ')},
    add_effect:a=>{const tg=tgOf(a.target),A=window.__rk.arrOf(tg);if(A.length>=8)throw new Error('that rack is full (8)');const e={id:Math.random().toString(36).slice(2,9),t:a.type,on:1,p:fxDef(a.type)};fxParams(e,a.params);A.push(e);window.__rk.changed(e,true,tg);return '+'+a.type+' on '+a.target},
    set_effect:a=>{const tg=tgOf(a.target),A=window.__rk.arrOf(tg),i=fxFind(A,a),e=A[i];fxParams(e,a.params);if(a.on!=null)e.on=a.on?1:0;window.__rk.changed(e,true,tg);return e.t+' on '+a.target+' changed'},
    set_starter:a=>{const P=stx(),out=[];if(a.on!=null){P.on=a.on?1:0;out.push(a.on?'on':'off')}const L={chord:'ack',top:'klo',sub:'sub',air:'luft'};if(!P.lay)P.lay={};
      Object.keys(L).forEach(k=>{if(a[k]!=null){P.lay[L[k]]=a[k]?1:0;out.push(k+(a[k]?' on':' off'))}});touched.snd=true;return 'starter '+(out.join(', ')||'unchanged')},
    set_instrument:a=>{const i=tIdx(a.track);if(i<0||!TRACKS[i].mel)throw new Error('no synth track '+a.track);const e=String(a.engine||'').trim().toLowerCase();if(!ENG[e]||!ENG[e].name)throw new Error('no engine '+a.engine);
      S.inst[TRACKS[i].id]=e;try{refreshInst()}catch(x){}touched.snd=true;return TRACKS[i].id+' → '+ENG[e].name},
    analyze_audio:async a=>{const sm=smpOf(a);say('listening to '+sm.name);const r=await window.__ear.analyze(sm,{melody:!!a.melody});return JSON.stringify(r)},
    split_stems:async a=>{if(a.engine!=='suno'){const sm=smpOf(a);if(!window.__song||!window.__song.stems)throw new Error('stems on the device are missing');
        say('splitting "'+sm.name+'" into stems on the device');const r=await window.__song.stems(sm,say);return JSON.stringify(Object.assign(r,{note:'four stems in the library, the same length and start as the sound: use grid_from = '+sm.id+' with them'}))}
      const sm=smpOf(a),mode=a.mode==='twelve'?'twelve':'two',cr=mode==='two'?10:50,up=upNote(sm);
      if(!await confirmCost('Split "'+sm.name+'" into stems ('+(mode==='two'?'vocals + instrumental':'12 parts')+')? '+up+'It costs '+cr+' of your Suno credits.'))return 'the user said no – nothing was spent';
      const got=await window.__ear.stems(sm,mode,say);return JSON.stringify({stems:got,note:'stems are in the library; analyze or transcribe them by sample id'})},
    audio_to_midi:async a=>{const sm=smpOf(a);
      if(a.engine!=='suno'){if(!(window.__pitch&&__pitch.read))throw new Error('hearing notes on the device is missing');const buf=await ensureBuf(sm);if(!buf)throw new Error('the sound could not be read');
        const bars=Math.max(1,sm.bars||Math.round(buf.duration*(S.bpm||120)/240)||1),bpm=sm.kind==='loop'&&sm.bpm>30?sm.bpm:240*bars/buf.duration;say('hearing the notes of "'+sm.name+'" on the device');
        const R=await __pitch.read(sm,{bpm},say),part=N=>{const st=__pitch.toSteps(N,{bpm});const by={};st.slice(0,192).forEach(x=>{(by[x.bar+1]=by[x.bar+1]||[]).push({step:x.s,len:x.l,note:noteName(x.n),vel:x.v})});return by};
        return JSON.stringify({sound:sm.name,bpm:Math.round(bpm*100)/100,bars,key:R.key.name,chords:R.chords.slice(0,48).map(c=>({bar:c.bar,beat:c.beat,beats:c.beats,chord:c.name})),
          bass:part(R.parts.bass),chords_notes:part(R.parts.chords),top:part(R.parts.top),note:'notes per bar (1 = A …); write them with set_notes'})}
      const free=window.__ear.isStem(sm),up=upNote(sm);
      if((!free||up)&&!await confirmCost('Transcribe "'+sm.name+'" to MIDI with Suno? '+up+(free?'':'It costs 10 of your Suno credits (needs a Suno plan with Studio).')))return 'the user said no – nothing was spent';
      const tr=await window.__ear.midi(sm,say);return JSON.stringify(tr.map(t=>({name:t.name,notes:t.notes.slice(0,64).map(n=>({bar:Math.floor(n.s/16)+1,step:Math.round((n.s%16)*4)/4,len:Math.round(n.l*4)/4,note:noteName(n.n)}))})))},
    check_fit:async a=>{const i=tIdx(a.track);if(i<0||!TRACKS[i].mel)throw new Error('no synth track '+a.track);const id=TRACKS[i].id,sm=smpOf(a.slot==null&&!a.sample?{slot:(S.loops||[]).findIndex(L=>L&&L.sid)+1}:a);
      let pl=String(a.patterns||'').toUpperCase().replace(/[^ABCD]/g,'').split('').map(c=>'ABCD'.indexOf(c));if(!pl.length)pl=S.song&&(S.chain||[]).some(v=>v>=0)?S.chain.filter(v=>v>=0):[S.pat];
      const per=pl.map(pi=>((S.roll&&S.roll[pi]&&S.roll[pi][id])||[]).map(n=>({s:n.s,n:n.n})));if(!per.some(x=>x.length))return id+' has no notes in '+pl.map(p=>'ABCD'[p]).join('');
      say('checking '+id+' against '+sm.name);const r=await window.__ear.fit(sm,per,S.bpm);return JSON.stringify({track:id,patterns:pl.map(p=>'ABCD'[p]).join(''),fit:r.fit,bars:r.bars})},
    copy_pattern:a=>{const f=pIdx(a.from),to=(a.to||[]).map(pIdx).filter(t=>t!==f);if(!to.length)throw new Error('name patterns to copy to');
      to.forEach(t=>{S.pats[t]=JSON.parse(JSON.stringify(S.pats[f]));if(!S.roll)S.roll=[{},{},{},{}];S.roll[t]=JSON.parse(JSON.stringify((S.roll&&S.roll[f])||{}))});touched.cells=true;
      return 'ABCD'[f]+' → '+to.map(t=>'ABCD'[t]).join(', ')},
    set_song:a=>{const out=[];if(Array.isArray(a.chain)){const c=a.chain.slice(0,8).map(x=>'ABCD'.indexOf(String(x).trim().toUpperCase()));if(c.some(v=>v<0))throw new Error('chain letters are A–D');
        S.chain=[0,1,2,3,4,5,6,7].map(k=>k<c.length?c[k]:-1);out.push('chain '+c.map(v=>'ABCD'[v]).join(' '))}
      if(a.on!=null){S.song=a.on?1:0;out.push(a.on?'song on':'song off')}try{window.renderChain&&renderChain()}catch(e){}try{renderChain()}catch(e){}touched.snd=true;return out.join(', ')||'unchanged'},
    arrange:a=>{if(typeof arr!=='function')throw new Error('the arrangement is missing');
      const present=TRACKS.map((t,i)=>i).filter(i=>!window.trkOn||trkOn(i)).map(i=>TRACKS[i].id),R=window.__mt?__mt.rng(Math.round(+a.seed||1)+77):Math.random,len=a.length||'full';
      let parts;
      if(Array.isArray(a.sections)&&a.sections.length)parts=a.sections.slice(0,40).map(x=>{const rl=Array.isArray(x.parts)?x.parts.map(r=>String(r).toLowerCase()):[],on=rl.includes('all')?ALL:rl.filter(r=>ROLES[r]);
        return [String(x.name||'').slice(0,16),Math.max(1,Math.min(64,Math.round(+x.bars||4))),on,x.loops!=null?(x.loops?1:0):(on.length>=5?1:0),String(x.fill||''),0,x.starter!=null?!!x.starter:null]});
      else{const F=FORMS[a.form];if(!F)throw new Error('form is one of '+Object.keys(FORMS).join(', ')+', or give sections');
        parts=F.map(q=>{let bars=q[1];if(len==='short')bars=Math.max(2,Math.round(bars/2));else if(len==='long'&&q[5])bars*=2;
          const on=q[2].slice();if(q[2]!==ALL&&on.length>2&&R()<.3){const c=on.filter(r=>!['kick','pad','chords'].includes(r));if(c.length)on.splice(on.indexOf(c[Math.floor(R()*c.length)]),1)}   /* a little variation per seed */
          return [q[0],bars,on,q[3]?1:0,q[4]||'',q[5]||0,null]})}
      const ch=(S.chain||[]).filter(v=>v>=0),cyc=S.song&&ch.length?ch:[S.pat||0];   /* the idea: the song chain bar by bar, or the current pattern */
      const ids=rs=>new Set(rs.flatMap(x=>ROLES[x]||[]));const secs=[];let bar=0;
      parts.forEach(([nm,bars,on,lp,fill,,st])=>{for(let b=0;b<bars;b++){let o=ids(on),name=b===0?nm:'';const last=b===bars-1;
        if(last&&fill==='gap'){ROLES.kick.concat(ROLES.bass).forEach(x=>o.delete(x));ids(['snare','hats']).forEach(x=>o.add(x));if(!name)name='fill'}
        else if(last&&fill==='turn')ROLES.kick.forEach(x=>o.delete(x));
        else if(last&&fill==='perc'){o=ids(['perc','snare']);if(!name)name='fill'}
        else if(last&&fill==='drop_out')o=ids(['chords','pad','lead']);
        const harm=ROLES.chords.concat(ROLES.pad).some(x=>o.has(x));
        secs.push({nm:name,p:cyc[bar%cyc.length],bars:1,m:present.filter(id=>!o.has(id)),stx:st!=null?(st?1:0):(harm?1:0),lp:lp?1:0});bar++}});
      if(!secs.length)throw new Error('no bars');
      /* one pattern: the bars of a part merge into one section (at most 32 bars, the arrangement's limit) */
      const out=[];secs.forEach(x=>{const L=out[out.length-1];if(L&&!x.nm&&L.p===x.p&&L.stx===x.stx&&L.lp===x.lp&&L.bars<32&&L.m.join()===x.m.join())L.bars++;else out.push(x)});
      arr();S.arr.secs=out;S.arr.on=1;S.arr.loop=0;S.arr.sel=0;try{ARR.startBar=0}catch(e){}
      try{const o=S.orb;if(o&&Array.isArray(o.r)&&o.r.some(r=>Array.isArray(r&&r.s)&&r.s.some(v=>+v>0)))o.fe=8}catch(e){}   /* Orbit fills every 8 bars, as the song maker did */
      try{dawPaint()}catch(e){}try{renderAll()}catch(e){}touched.snd=true;
      const secsT=bar*240/S.bpm;return (a.form||'custom')+' · '+bar+' bars ('+Math.floor(secsT/60)+':'+String(Math.round(secsT%60)).padStart(2,'0')+') · '+parts.map(q=>q[0]+' '+q[1]+(q[4]?' ('+q[4]+')':'')).join(' · ')+' · idea '+cyc.map(v=>'ABCD'[v]).join(' ')},
    analyze_song:async a=>{const sm=smpOf(a);if(!window.__song)throw new Error('song ear missing');const r=await window.__song.analyze(sm,say);
      return JSON.stringify(Object.assign({},r,{energy_per_bar:r.energy_per_bar.length>160?undefined:r.energy_per_bar,sample:sm.id}))},
    take_loop:async a=>{const sm=smpOf({sample:a.sample}),g=a.grid_from?await window.__song.grid(smpOf({sample:a.grid_from}),say):null,n=Math.max(1,Math.min(16,Math.round(+a.bars||4))),from=Math.max(1,Math.round(+a.from_bar||1));
      const s2=await window.__song.cut(sm,from,n,g||undefined);const out=['new loop "'+s2.name+'" ('+s2.id+', '+n+' bars at '+s2.bpm.toFixed(1)+' bpm)'];
      if(a.slot!=null){const k=Math.max(0,Math.min(3,Math.round(+a.slot)-1));S.loops[k].sid=s2.id;S.loops[k].on=1;S.loops[k].bars=0;try{loopKillOne(k)}catch(e){}try{renderLoops()}catch(e){}out.push('in loop slot '+(k+1))}
      if(a.tempo==='song'){setBpm(Math.round(s2.bpm*100)/100);out.push('tempo '+S.bpm)}touched.snd=true;return out.join(', ')},
    drums_from_audio:async a=>{const sm=smpOf(a),g=a.grid_from?await window.__song.grid(smpOf({sample:a.grid_from}),say):null,n=Math.max(1,Math.min(4,Math.round(+a.bars||1))),from=Math.max(1,Math.round(+a.from_bar||1));
      const d=await window.__song.drums(sm,from,n,g||undefined),out=[];
      const map={kick:a.kick||'kick',snare:a.snare||'snare',hat:a.hat||'hat'};
      Object.keys(map).forEach(k=>{const i=tIdx(map[k]);if(i<0||TRACKS[i].mel)return;for(let b=0;b<n;b++){const R2=S.pats[b][i];for(let st=0;st<16;st++)R2[st].v=d[k][b*16+st]}
        out.push(map[k]+': '+d[k].map(v=>v===2?'X':v===1?'x':'.').join('').replace(/(.{16})(?=.)/g,'$1 | '))});
      touched.cells=true;return out.join('\n')+(n>1?'\n(bar 1 → A … bar '+n+' → '+'ABCD'[n-1]+')':'')},
    find_similar_drum:async a=>{const sm=smpOf(a),g=a.grid_from?await window.__song.grid(smpOf({sample:a.grid_from}),say):null,n=Math.max(1,Math.min(8,Math.round(+a.bars||4))),from=Math.max(1,Math.round(+a.from_bar||1));
      say('comparing '+a.drum+' sounds');const r=await window.__song.similar(sm,from,n,a.drum,g||undefined);
      if(a.load_on&&r.candidates.length){const i=tIdx(a.load_on);if(i<0||TRACKS[i].mel)throw new Error('no drum track '+a.load_on);const best=SMP.get(r.candidates[0].sample);
        S.dk[TRACKS[i].id]='smp:'+best.id;Object.assign(S.params[TRACKS[i].id],{tone:.5,decay:1,tune:0});try{await ensureBuf(best);applyTrack(i)}catch(e){}r.loaded=best.name+' → '+TRACKS[i].id;touched.snd=true}
      return JSON.stringify(r)},
    set_swing:a=>{const p=Math.max(50,Math.min(75,+a.percent||50));if(!S.master)S.master={};S.master.swing=Math.max(0,Math.min(25/33,(p-50)/33));touched.snd=true;return 'swing '+Math.round(50+S.master.swing*33)+' %'},
    compose:a=>{const M=window.__mt;if(!M)throw new Error('music engine missing');const CH=(a.chords||[]).slice(0,8).map(parseChord);if(!CH.length)throw new Error('no chords');
      const per=CH.length>4?2:1,nBars=Math.ceil(CH.length/per),seed=Math.round(+a.seed||1),out=[];const hasBass=!!a.bass;
      if(a.chords_part){const o=a.chords_part,R=REG[o.register]||REG.mid,V=M.voiceLead(CH,Object.assign({notes:Math.max(3,Math.min(5,Math.round(+o.notes||4))),dropRoot:hasBass},R));
        const B=M.comp(V,CH,o.style||'pad',{seed,perBar:per});writeRoll(o.track||'keys',B);out.push((o.track||'keys')+' '+(o.style||'pad')+': '+V.map(v=>v.map(noteName).join(' ')).join(' | '))}
      if(a.pad){const o=a.pad,R=REG[o.register]||REG.mid,V=M.voiceLead(CH,Object.assign({notes:Math.max(3,Math.min(5,Math.round(+o.notes||4))),dropRoot:true},R,{centre:R.centre+2}));
        const B=M.comp(V,CH,o.style||'pad',{seed:seed+3,perBar:per});writeRoll(o.track||'pad',B);out.push((o.track||'pad')+' '+(o.style||'pad'))}
      if(a.bass){const o=a.bass,B=M.bass(CH,o.style||'pop8',{seed,perBar:per,approach:o.approach!==false});writeRoll(o.track||'bass',B);out.push((o.track||'bass')+' '+(o.style||'pop8')+': '+nmOf(B))}
      if(a.melody){const o=a.melody,R={low:{lo:55,hi:72},mid:{lo:60,hi:79},high:{lo:67,hi:86}}[o.register]||{lo:60,hi:79};const m=M.melody(CH,Object.assign({seed,perBar:per,density:o.density||'medium',scale:o.scale,ornament:!!o.ornament},R));
        writeRoll(o.track||'lead',m.bars);out.push((o.track||'lead')+' melody in '+m.key+': '+nmOf(m.bars))}
      let g=null;if(a.genre)g=M.drums(a.genre,nBars);
      if(a.drums&&g){g.bars.forEach((row,pi)=>{if(pi>3)return;M.DRUM_IDS.forEach(id=>{const i=tIdx(id);if(i<0||TRACKS[i].mel)return;const str=row[id],R2=S.pats[pi][i];for(let k=0;k<16;k++)R2[k].v=str?(str[k]==='X'?2:str[k]==='x'?1:0):0;
          if(str)try{if(!trkList().includes(i)&&window.trkOn)trkOn(i)}catch(e){}})});touched.cells=true;out.push('drums '+a.genre)}
      if(g&&a.tempo==='genre'){setBpm(g.bpm);out.push('tempo '+S.bpm)}else if(+a.tempo>0){setBpm(+a.tempo);out.push('tempo '+S.bpm)}
      if(g&&a.swing){if(!S.master)S.master={};S.master.swing=Math.max(0,Math.min(25/33,(g.swing-50)/33));out.push('swing '+g.swing+' %')}
      if(nBars>1){S.chain=[0,1,2,3,4,5,6,7].map(k=>k<nBars?k:-1);S.song=1;out.push('song chain '+'ABCD'.slice(0,nBars).split('').join(' '))}else{S.song=0}
      try{renderChain()}catch(e){}touched.snd=true;return out.join('\n')},
    set_sound:a=>{const i=tIdx(a.track);if(i<0||!TRACKS[i].mel)throw new Error('no synth track '+a.track);const id=TRACKS[i].id;const out=[];
      if(a.engine){out.push(RUN.set_instrument({track:id,engine:a.engine}))}const e=S.inst[id]||'analog';if(e==='enkel'||e==='smp')throw new Error('this engine has no settings here');
      const o=e==='analog'?S.synth[id]:engE(e,id);if(!o)throw new Error('no settings for '+e);const ps=(ENG[e]&&ENG[e].ps)||[],op=(ENG[e]&&ENG[e].opts)||[];
      Object.keys(a.params||{}).forEach(k=>{if(!(k in o))return;const v=a.params[k],q=ps.find(x=>x.k===k),c=op.find(x=>x.k===k);
        if(c){const hit=c.ch.find(x=>String(x[0])===String(v)||String(x[1]).toLowerCase()===String(v).toLowerCase());if(hit){o[k]=hit[0];out.push(k+' '+hit[1])}return}
        if(typeof o[k]==='string'){if(typeof v==='string'&&/^(sawtooth|square|triangle|sine)$/.test(v)){o[k]=v;out.push(k+' '+v)}return}
        let x=+v;if(!isFinite(x))return;const max=q&&q.max!=null?q.max:e==='analog'&&/^[adr]$/.test(k)?8:1;x=Math.max(0,Math.min(max,x));if(q&&q.step)x=Math.round(x/q.step)*q.step;o[k]=x;out.push(k+' '+(Math.round(x*1000)/1000))});
      try{refreshInst()}catch(x){}try{window.rsRefresh&&rsRefresh()}catch(x){}touched.snd=true;return id+' ('+e+'): '+(out.join(', ')||'unchanged')},
    remember:a=>{const t=String(a.lesson||'').trim().slice(0,240);if(!t)throw new Error('empty lesson');const L=lessons();if(!L.includes(t))L.push(t);keepLessons(L);paintMem();return 'noted ('+L.length+' lessons)'},
    forget:a=>{const L=lessons();let k=typeof a.lesson==='number'||/^\d+$/.test(String(a.lesson))?(+a.lesson-1):L.findIndex(x=>x.toLowerCase().includes(String(a.lesson).toLowerCase()));if(k<0||k>=L.length)throw new Error('no such lesson');const g=L.splice(k,1)[0];keepLessons(L);paintMem();return 'forgot: '+g},
    remove_effect:a=>{const tg=tgOf(a.target),A=window.__rk.arrOf(tg),i=fxFind(A,a),e=A.splice(i,1)[0];window.__rk.changed(e,true,tg);return '−'+e.t+' from '+a.target},
  };
  function refreshAll(){try{renderCells()}catch(e){}try{if(touched.snd){applyMaster&&applyMaster()}}catch(e){}try{commit(true)}catch(e){try{save()}catch(e2){}}
    try{window.stxPaint&&stxPaint()}catch(e){}try{window.__rk.openWin&&document.querySelector('.rk-win:not([hidden])')&&window.__rk.openWin(true)}catch(e){}}

  /* ---------------- cost (USD per million tokens, from Anthropic's price list, 2026) ---------------- */
  const PRICE={'claude-opus-5-5':{i:4,o:20,cw:5,cr:.2},'claude-sonnet-5-5':{i:2,o:10,cw:2.5,cr:.1},'claude-haiku-5-5':{i:.1,o:.5,cw:.125,cr:.01}};
  const costOf=(m,u)=>{const p=PRICE[m];if(!p||!u)return 0;return ((u.input_tokens||0)*p.i+(u.output_tokens||0)*p.o+(u.cache_creation_input_tokens||0)*p.cw+(u.cache_read_input_tokens||0)*p.cr)/1e6};

  /* ---------------- the panel ---------------- */
  const LS='blonda.ask';let cfg={model:'claude-sonnet-5-5'};try{cfg=Object.assign(cfg,JSON.parse(localStorage.getItem(LS)||'{}'))}catch(e){}
  const keepCfg=()=>{try{localStorage.setItem(LS,JSON.stringify(cfg))}catch(e){}};
  let HIST=[],busy=false,hasKey=null,spent=0;
  const css=document.createElement('style');css.textContent=`
.ask-dim{position:fixed;inset:0;z-index:80;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center}
.ask-dim[hidden]{display:none}
.ask-mem{max-height:40%;overflow:auto;padding:10px 16px;border-bottom:1px solid rgba(232,230,220,.08);font:11px var(--f-mono,monospace);color:rgba(232,230,220,.8)}.ask-mem[hidden]{display:none}
.ask-mem b{display:block;font-weight:400;color:rgba(232,230,220,.5);letter-spacing:.06em;margin-bottom:6px}.ask-mem div{display:flex;gap:8px;align-items:flex-start;padding:3px 0}.ask-mem span{flex:1}
.ask-mem button{background:none;color:rgba(232,230,220,.6);font-size:13px;padding:0 4px}
.ask{width:min(520px,94vw);height:min(720px,88vh);display:flex;flex-direction:column;background:#1D1E21;color:#E8E6DC;border-radius:14px;box-shadow:0 0 0 1px rgba(232,230,220,.14),0 24px 70px rgba(0,0,0,.6);overflow:hidden}
.ask-h{display:flex;align-items:center;gap:8px;padding:12px 12px 10px 16px;border-bottom:1px solid rgba(232,230,220,.08)}
.ask-h b{font:400 15px var(--f-linje,inherit);letter-spacing:.02em}.ask-h small{font:9.5px var(--f-mono,monospace);color:rgba(232,230,220,.45);letter-spacing:.06em;flex:1}
.ask-h button,.ask-f button,.ask-key button{font:11px var(--f-mono,monospace);color:rgba(232,230,220,.85);padding:6px 10px;border-radius:7px;box-shadow:inset 0 0 0 1px rgba(232,230,220,.16);background:none}
.ask-h button.on{box-shadow:inset 0 0 0 1px #E9C54A;color:#E9C54A}
.ask-m{flex:1;overflow:auto;padding:14px 16px;display:flex;flex-direction:column;gap:10px}
.ask-m .u{align-self:flex-end;max-width:85%;background:rgba(233,197,74,.12);box-shadow:inset 0 0 0 1px rgba(233,197,74,.3);padding:8px 11px;border-radius:10px;font:12.5px/1.45 var(--f-mono,monospace);white-space:pre-wrap}
.ask-m .a b{font-weight:600;color:#F2F0E6}.ask-m .a{max-width:92%;font:12.5px/1.55 var(--f-mono,monospace);white-space:pre-wrap;color:rgba(232,230,220,.92)}
.ask-m .acts{display:flex;flex-wrap:wrap;gap:5px;margin-top:6px}.ask-m .acts span{font:10px var(--f-mono,monospace);padding:3px 7px;border-radius:5px;box-shadow:inset 0 0 0 1px rgba(111,208,197,.45);color:#6FD0C5}
.ask-m .acts span.bad{box-shadow:inset 0 0 0 1px rgba(240,122,122,.5);color:#F07A7A}
.ask-m .meta{font:9.5px var(--f-mono,monospace);color:rgba(232,230,220,.38);margin-top:4px;display:flex;gap:8px;align-items:center}
.ask-m .meta button{font:9.5px var(--f-mono,monospace);color:rgba(232,230,220,.7);padding:2px 7px;border-radius:5px;box-shadow:inset 0 0 0 1px rgba(232,230,220,.16);background:none}
.ask-m .hint{font:11px/1.6 var(--f-mono,monospace);color:rgba(232,230,220,.5)}
.ask-m .hint i{font-style:normal;color:rgba(232,230,220,.8);cursor:pointer;display:block;padding:3px 0}
.ask-f{display:flex;gap:8px;padding:10px 12px;border-top:1px solid rgba(232,230,220,.08)}
.ask-f textarea{flex:1;resize:none;height:44px;background:rgba(255,255,255,.04);color:#E8E6DC;border:0;border-radius:8px;box-shadow:inset 0 0 0 1px rgba(232,230,220,.12);padding:8px 10px;font:12.5px/1.4 var(--f-mono,monospace)}
.ask-f button.go{background:#E9C54A;color:#111;box-shadow:none}
.ask-key{padding:16px;display:flex;flex-direction:column;gap:10px;font:11.5px/1.6 var(--f-mono,monospace);color:rgba(232,230,220,.7)}
.ask-key input{background:rgba(255,255,255,.04);color:#E8E6DC;border:0;border-radius:8px;box-shadow:inset 0 0 0 1px rgba(232,230,220,.14);padding:9px 10px;font:12px var(--f-mono,monospace)}
.ask-dots::after{content:'···';animation:askd 1s steps(4) infinite;display:inline-block;width:2em;overflow:hidden;vertical-align:bottom}@keyframes askd{0%{width:0}100%{width:2em}}
.hx-ask svg{margin-right:5px}
.ask-busy{animation:askb 1.1s ease-in-out infinite}.ask-busy svg{color:#E9C54A}@keyframes askb{0%,100%{box-shadow:0 0 0 0 rgba(233,197,74,0)}50%{box-shadow:0 0 0 2px rgba(233,197,74,.85),0 0 14px rgba(233,197,74,.45)}}
@media (max-width:1460px){.hx-ask span{display:none}.hx-ask svg{margin-right:0}}
@media (max-width:1300px){#askBtn{display:none!important}}`;
  document.head.appendChild(css);
  const dim=document.createElement('div');dim.className='ask-dim';dim.hidden=true;dim.innerHTML=`<div class="ask" role="dialog" aria-label="Ask Claude">
    <div class="ask-h"><b>ask</b><small>claude · music, chords, beats, mix</small><button data-mem title="What Claude has learned about your taste">memory</button><button data-m="claude-opus-5-5" title="Opus – the most musical, about twice the cost of smart">best</button><button data-m="claude-sonnet-5-5" title="Sonnet – good answers">smart</button><button data-m="claude-haiku-5-5" title="Haiku – much cheaper">fast</button><button data-x aria-label="Close">×</button></div>
    <div class="ask-mem" data-noi18n hidden></div><div class="ask-m" data-noi18n></div><div class="ask-f"><textarea placeholder="e.g. change the chords so they fit the loop"></textarea><button class="go">send</button></div></div>`;
  document.body.appendChild(dim);
  const box=dim.querySelector('.ask'),M=dim.querySelector('.ask-m'),TA=dim.querySelector('textarea'),GO=dim.querySelector('.go');
  const MEM=dim.querySelector('.ask-mem');
  function paintMem(){if(!MEM||MEM.hidden)return;const L=lessons();MEM.innerHTML='<b>what Claude has learned</b>'+(L.length?L.map((x,k)=>'<div><span>'+esc(x)+'</span><button data-k="'+k+'" aria-label="Forget">×</button></div>').join(''):'<div><span>nothing yet – say what you like, or press good / not good under an answer</span></div>');
    MEM.querySelectorAll('[data-k]').forEach(b=>b.onclick=()=>{const L2=lessons();L2.splice(+b.dataset.k,1);keepLessons(L2);paintMem()})}
  dim.querySelector('[data-mem]').onclick=()=>{MEM.hidden=!MEM.hidden;paintMem()};
  const paintModel=()=>dim.querySelectorAll('[data-m]').forEach(b=>b.classList.toggle('on',b.dataset.m===cfg.model));
  dim.querySelectorAll('[data-m]').forEach(b=>b.onclick=()=>{cfg.model=b.dataset.m;keepCfg();paintModel()});
  dim.querySelector('[data-x]').onclick=()=>{dim.hidden=true};
  dim.addEventListener('pointerdown',e=>{if(!box.contains(e.target))dim.hidden=true});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!dim.hidden)dim.hidden=true});
  const esc=s=>String(s).replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
  /* (v432) Claude's light formatting shown as such: **bold**, `code`, # headings, - lists (no raw stars) */
  const md=s=>esc(s).replace(/\*\*([^*\n]+)\*\*/g,'<b>$1</b>').replace(/`([^`\n]+)`/g,'<b>$1</b>').replace(/^#{1,4}\s*(.+)$/gm,'<b>$1</b>').replace(/^\s*[-*]\s+/gm,'· ');
  const add=(cls,html)=>{const d=document.createElement('div');d.className=cls;d.innerHTML=html;M.appendChild(d);M.scrollTop=M.scrollHeight;return d};
  const EXAMPLES=['Make a whole lo-fi song, about 2 minutes','Make an eastern trap beat with an oud-like lead and arrange it','Make a slow ambient piece for sleeping','Turn this idea into a full club track with a break and two drops','Which key and chords would fit my loop?','Change the chords to something more emotional','Make the beat more house','Give me a bassline that follows the chords','The mix feels muddy – fix it','Add a little tape and glue on the drums'];
  function intro(){M.innerHTML='';if(!nat()){add('hint','The assistant works in the SEQ.3 app (it uses your own Claude key there).');return}
    if(hasKey===false){keyForm();return}
    add('hint','Ask about music theory, or ask for a change – Claude sees this project and can change tempo, key, chords, drums, notes, sounds, the mix and effects – or make a whole song (lo-fi, house, chill, ambient, trap, eastern trap and more) and arrange it. Each answer is one undo step.<br><br>'+EXAMPLES.map(x=>'<i>› '+esc(x)+'</i>').join(''));
    M.querySelectorAll('.hint i').forEach(i=>i.onclick=()=>{TA.value=i.textContent.replace(/^› /,'');TA.focus()})}
  function keyForm(){M.innerHTML='';const d=add('ask-key',`<div>Claude runs on your own Claude account. Make an API key at <b>console.anthropic.com</b> → API keys, paste it here. It is kept in this device's keychain and only used for your questions. Each question costs a little on that account (shown under each answer).</div>
    <input type="password" placeholder="sk-ant-…" autocomplete="off"><div style="display:flex;gap:8px"><button data-s>save key</button></div>`);
    d.querySelector('[data-s]').onclick=async()=>{const v=d.querySelector('input').value.trim();if(!v)return;try{const r=await nat().claudeKey(v);hasKey=!!(r&&r.claude);intro()}catch(e){add('a','Could not save the key: '+esc(e.message||e))}}}
  async function status(){if(!nat())return;try{const s=await nat().status();hasKey=!!(s&&s.claude)}catch(e){hasKey=null}}
  window.__ask={open:async()=>{dim.hidden=false;paintModel();if(hasKey==null)await status();if(!M.children.length||hasKey===false)intro();setTimeout(()=>TA.focus(),50)},
    state:()=>({HIST,busy,hasKey,cfg,spent}),project,tools:RUN,parseChord,GUIDE};

  /* (v432) while Claude works, the ask button, the menu button and the menu's ask claude blink (the panel can be closed meanwhile) */
  function setBusy(on){['askBtn','menuBtn','askMenuBtn'].forEach(id=>{const b=document.getElementById(id);if(b)b.classList.toggle('ask-busy',!!on)})}
  async function ask(q){if(busy||!q.trim())return;const n=nat();if(!n){intro();return}if(hasKey===false){keyForm();return}
    if(M.querySelector('.hint'))M.innerHTML='';busy=true;GO.disabled=true;setBusy(true);add('u',esc(q));const wait=add('a','<span class="ask-dots">thinking</span>');
    say=t=>{wait.innerHTML='<span class="ask-dots">'+esc(t)+'</span>'};
    confirmCost=txt=>new Promise(res=>{const c=add('a ask-cf',esc(txt)+'<div class="meta"><button data-y>yes, spend</button><button data-n>no</button></div>');M.appendChild(wait);
      c.querySelector('[data-y]').onclick=()=>{c.querySelector('.meta').innerHTML='<span>yes</span>';res(true)};c.querySelector('[data-n]').onclick=()=>{c.querySelector('.meta').innerHTML='<span>no</span>';res(false)}});
    const userMsg={role:'user',content:'<project>\n'+JSON.stringify(project())+'\n</project>\n\n'+q};
    const msgs=HIST.slice(-12).concat([userMsg]);const acts=[];let text='',cost=0,model=cfg.model;
    try{window.__undoTouch&&window.__undoTouch()}catch(e){}touched={snd:false,cells:false};
    /* (v432) a long answer (notes for several synths) could hit the length limit in the middle of a tool call: the turn then
       ended with nothing done and no word about it. Now the limit is higher, a cut-off answer is sent back to Claude with
       "make it in smaller steps", and an answer that ends without doing anything says so. */
    let cutoffs=0,stopped='';
    try{for(let round=0;round<12;round++){
        const L=lessons(),sys=[{type:'text',text:GUIDE,cache_control:{type:'ephemeral'}}];if(L.length)sys.push({type:'text',text:'## What you have learned with this user (follow it)\n'+L.map((x,k)=>(k+1)+'. '+x).join('\n')});
        const body={model,max_tokens:16000,system:sys,tools:TOOLS,messages:msgs};
        say(round?'working · step '+(round+1):'thinking');const r=await n.claudeMsg(body);cost+=costOf(model,r.usage);const C=Array.isArray(r.content)?r.content:[];
        C.filter(c=>c.type==='text').forEach(c=>text+=(text?'\n':'')+c.text);
        if(r.stop_reason==='max_tokens'){const keep=C.filter(c=>c.type==='text');msgs.push({role:'assistant',content:keep.length?keep:[{type:'text',text:'(cut off)'}]});
          if(++cutoffs>2){stopped='the answer got too long – ask for one part at a time';break}
          msgs.push({role:'user',content:'Your answer was cut off before the change was made. Make the changes in smaller steps: one tool call per track, at most 32 notes per call.'});continue}
        msgs.push({role:'assistant',content:C});
        const uses=C.filter(c=>c.type==='tool_use');if(r.stop_reason!=='tool_use'||!uses.length)break;
        const res=[];for(const u of uses){let out,bad=false;try{const f=RUN[u.name];if(!f)throw new Error('unknown tool');out=await f(u.input||{})}catch(e){out='error: '+(e.message||e);bad=true}
          acts.push({t:/^analyze|^split|^audio_to/.test(u.name)?(bad||!/^[\[{]/.test(String(out))?String(out).slice(0,80):u.name.replace(/_/g,' ')+' ✓'):out,bad,read:/^analyze|^split|^audio_to/.test(u.name)});res.push({type:'tool_result',tool_use_id:u.id,content:String(out).slice(0,12000),is_error:bad})}
        msgs.push({role:'user',content:res});if(acts.some(a=>!a.bad&&!a.read))refreshAll()}}
    catch(e){text=(text?text+'\n\n':'')+'Could not reach Claude: '+(e.message||e);if(/not accepted|no Claude key/.test(String(e.message||e))){hasKey=false}}
    try{window.__undoTouch&&window.__undoTouch()}catch(e){}
    /* the next question sees what was really done (and what the ear heard), not only the words */
    const done=acts.filter(a=>!a.bad&&!a.read).map(a=>a.t),heard=msgs.filter(m=>m.role==='user'&&Array.isArray(m.content)).flatMap(m=>m.content).filter(c=>c.type==='tool_result'&&/^\{"sample"/.test(String(c.content))).map(c=>String(c.content).slice(0,1500));
    if(!done.length&&!acts.some(a=>a.read)&&!stopped&&/\b(done|klar|fixat)\b/i.test(text))stopped='nothing was changed';
    if(stopped)text=(text?text+'\n\n':'')+'('+stopped+')';
    spent+=cost;HIST.push({role:'user',content:q});HIST.push({role:'assistant',content:(text||'(no answer)')+(done.length?'\n[changes made: '+done.join('; ')+']':'\n[no changes made]')+(heard.length?'\n[analysis: '+heard.join(' | ')+']':'')});if(HIST.length>24)HIST=HIST.slice(-24);
    wait.innerHTML=md(text||'Done.')+(acts.length?'<div class="acts">'+acts.map(a=>'<span class="'+(a.bad?'bad':'')+'">'+esc(a.t)+'</span>').join('')+'</div>':'')+
      '<div class="meta"><span>'+(model.includes('haiku')?'fast':model.includes('opus')?'best':'smart')+' · ≈ $'+cost.toFixed(cost<.01?4:3)+(spent>cost?' · this session $'+spent.toFixed(3):'')+'</span>'+(acts.some(a=>!a.bad&&!a.read)?'<button data-u>undo</button>':'')+'<button data-good title="Claude remembers what worked">good</button><button data-bad title="Tell Claude it missed – it asks or learns">not good</button></div>';
    /* (v437) feedback: it goes to Claude as the next message, so it can learn (remember) and try again */
    {const g=wait.querySelector('[data-good]'),b=wait.querySelector('[data-bad]');if(g)g.onclick=()=>{g.disabled=b.disabled=true;ask('Feedback: that was good. Remember (with remember) what made it work for me, briefly, and say nothing else.')};
      if(b)b.onclick=()=>{g.disabled=b.disabled=true;TA.value='Feedback: that was not good – ';TA.focus()}}
    const ub=wait.querySelector('[data-u]');if(ub)ub.onclick=()=>{try{undo();ub.disabled=true;ub.textContent='undone'}catch(e){}};
    M.scrollTop=M.scrollHeight;busy=false;GO.disabled=false;setBusy(false)}
  GO.onclick=()=>{const q=TA.value;TA.value='';ask(q)};
  TA.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();GO.onclick()}});

  /* the ask button in the top bar, next to studio */
  const daw=document.getElementById('dawBtn');if(daw&&!document.getElementById('askBtn')){const b=document.createElement('button');b.className='hx-b hx-daw hx-ask';b.id='askBtn';b.title='Ask Claude – music, chords, beats, mix';
    b.innerHTML='<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M3 3.5h10v7H7l-3 2.5v-2.5H3z"/></svg><span>ask</span>';b.setAttribute('aria-label','Ask Claude');
    b.onclick=()=>window.__ask.open();daw.after(b)}
  /* and in the menu (where the top bar has no room for it, iPad): "ask claude" next to midi */
  const mid=document.getElementById('midiBtn');if(mid&&!document.getElementById('askMenuBtn')){const b=document.createElement('button');b.className=mid.className.replace('mbtn','');b.id='askMenuBtn';b.title='Ask Claude – music, chords, beats, mix';
    b.innerHTML='<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.5" style="margin-right:6px;vertical-align:-2px"><path d="M3 3.5h10v7H7l-3 2.5v-2.5H3z"/></svg>ask claude';
    b.onclick=()=>{try{const x=document.querySelector('.mm-box .mm-x');x&&x.click()}catch(e){}window.__ask.open()};mid.after(b)}
})();
