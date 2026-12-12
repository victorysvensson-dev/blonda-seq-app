import AppKit

/// Självtest för CI (`STUDIO -selftest`): redigerar, ångrar, sparar och öppnar igen, spelar en stund och skriver
/// resultatet som JSON mellan STUDIO-SELFTEST-BEGIN/END. Ändrar inget hos användaren (filen läggs i en temp-mapp).
enum SelfTest {
    static var enabled: Bool { CommandLine.arguments.contains("-selftest") }

    static func run(main: MainWindowController) {
        var r: [String: Any] = ["version": Theme.version]
        let p = StudioProject.current
        let e = StudioEngine.shared()
        r["sampleRate"] = e.sampleRate
        r["tracksVisible"] = p.visibleTracks.count

        // 1. pianorulle: lägg till en ton, ångra, gör om
        let before = p.notes(0, 6).count
        p.checkpoint()
        p.setNotes(0, 6, p.notes(0, 6) + [RollNote(s: 3.5, l: 2, n: 50, v: 0.8)])
        p.commit()
        let added = p.notes(0, 6).count
        let cellOn = p.stepValue(0, 6, 3)
        p.undo()
        let undone = p.notes(0, 6).count
        p.redo()
        let redone = p.notes(0, 6).count
        r["roll"] = ["before": before, "added": added, "undone": undone, "redone": redone, "cell3": cellOn]
        r["rollOK"] = added == before + 1 && undone == before && redone == added && cellOn >= 1

        // 2. trumsteg
        p.checkpoint(); p.setStep(1, 0, 5, 2); p.commit()
        r["stepOK"] = p.stepValue(1, 0, 5) == 2

        // 3. arrangemang
        p.checkpoint()
        p.sections = [p.newSection(after: -1)]
        var list = p.sections; list.append(p.newSection(after: 0)); list[1].bars = 2; list[1].muted = ["kick"]; p.sections = list
        p.arrOn = true; p.commit()
        r["arrOK"] = p.totalBars == 6 && p.sections[1].isMuted(0) && p.sections[1].p == 1

        // 4. mixer
        p.checkpoint(); p.setParam(7, "level", 0.33); p.setMuted(2, true); p.setSolo(3, true); p.commit()
        r["mixOK"] = abs(p.param(7, "level") - 0.33) < 1e-9 && p.isMuted(2) && p.isSolo(3)
        p.setSolo(3, false); p.setMuted(2, false); p.commit()

        // 5. spara och öppna igen (samma omslag som SEQ.3:s export)
        let url = FileManager.default.temporaryDirectory.appendingPathComponent("studio-selftest.blonda.json")
        do {
            try p.fileData().write(to: url, options: .atomic)
            let (S, w) = try StudioProject.parse(Data(contentsOf: url))
            let q = StudioProject(S: S, wrapper: w)
            r["saveOK"] = q.notes(0, 6).count == redone && q.totalBars == 6 && (w?["blonda"] as? String) == "seq3" && ((S["pats"] as? [Any])?.count == 4)
        } catch { r["saveOK"] = false; r["saveError"] = "\(error)" }

        // 5b. generatorn (BLONDA SEED): bas, lead och trummor i mönster D
        let g = Generator.shared
        var genOK = g.available
        if genOK {
            p.checkpoint(); g.generateAll(pattern: 3); p.commit()
            let bassN = p.notes(3, 6).count, leadN = p.notes(3, 8).count
            let kicks = (0..<16).filter { p.stepValue(3, 0, $0) > 0 }.count
            genOK = bassN > 0 && leadN > 0 && kicks == 4 && g.keyName != nil
            r["gen"] = ["bass": bassN, "lead": leadN, "kicks": kicks, "key": g.keyName ?? "-", "genre": g.genre]
        }
        r["genOK"] = genOK
        // 5d. hel låt (teorimotorn): fyra ackord, arrangemang med energikurva
        if g.available {
            let before = p.S
            p.checkpoint()
            let chords = g.song() ?? []
            p.commit()
            let padOK = (0..<4).allSatisfy { p.notes($0, 9).count >= 3 }, bassOK = (0..<4).allSatisfy { !p.notes($0, 6).isEmpty }
            r["song"] = ["chords": chords, "sections": p.sections.count, "bars": p.totalBars, "bpm": p.bpm]
            r["songOK"] = chords.count == 4 && padOK && bassOK && p.sections.count >= 6 && p.arrOn
            p.undo()   // tillbaka till testprojektet (resten av testet bygger på det)
            r["songUndoOK"] = (p.S["bpm"] as? NSNumber)?.doubleValue == (before["bpm"] as? NSNumber)?.doubleValue && p.totalBars == 6
        }

        // 5c. packs-biblioteket: tolkning av filnamn, och en skanning av en mapp (CI: BLONDA-paketet som "packs")
        let m1 = PacksLibrary.meta("Loops/Drums/House/Pack/house_drum_loop_124_Am.wav")
        let m2 = PacksLibrary.meta("Drum Hits/Kick/Techno/Pack/BigKick_01.wav")
        r["metaOK"] = m1.loop && m1.bpm == 124 && m1.key == "Am" && !m2.loop && m2.cat == "kick"
        if let dir = ProcessInfo.processInfo.environment["STUDIO_PACK"] { PacksLibrary.shared.setRoot(URL(fileURLWithPath: dir)) }

        // 6. ett ljud ur BLONDA-paketet på kicken (om paketet finns på maskinen): ska laddas in i motorn
        var dk = p.S["dk"] as? [String: Any] ?? [:]
        let hadPack = FileManager.default.fileExists(atPath: FileManager.default.currentDirectoryPath + "/../Shell/Web/blonda-pack/pack.json")
        if let dir = ProcessInfo.processInfo.environment["STUDIO_PACK"] { SoundLoader.shared.setPackDir(URL(fileURLWithPath: dir)) }
        dk["kick"] = "smp:b-kick-context"
        p.checkpoint(); p.edit { $0["dk"] = dk }; p.commit()
        r["packFound"] = hadPack || ProcessInfo.processInfo.environment["STUDIO_PACK"] != nil

        // 7. spela: arrangemanget ska gå framåt
        e.setPlaying(true)
        // modulation: en rad lfo 1 → cutoff på basens Analog, och _modMeta till motorn
        p.edit { S in var mods = S["mods"] as? [String: Any] ?? [:]; mods["analog"] = ["rows": [["src": "l1", "dst": "cut", "amt": 0.3]]]; S["mods"] = mods; var inst = S["inst"] as? [String: Any] ?? [:]; inst["bass"] = "analog"; S["inst"] = inst }
        p.commit()
        r["modOK"] = p.engineJSON().contains("\"_modMeta\":{\"analog\":{\"cut\":[1,0]}}")
        // FX-racket: biblioteket ur SEQ.3 och en effekt på mastern
        SeqSpecs.shared.loadFx()
        r["fx"] = ["defs": SeqSpecs.shared.fx.count, "cats": SeqSpecs.shared.fxCats.count]
        r["fxOK"] = SeqSpecs.shared.fx.count == 30 && SeqSpecs.shared.fx["plate"]?.params.contains { $0.k == "predelay" && $0.int } == true
        p.editTrack = 0; p.editPattern = 0; main.setBottom("editor")   // skärmbilden i CI visar korten som i SEQ.3
        r["specs"] = ["engines": SeqSpecs.shared.engines.count, "order": SeqSpecs.shared.order.count]
        r["specsOK"] = SeqSpecs.shared.engines.count >= 13 && SeqSpecs.shared.format("acid", "cut", 0.5) == "613 hz"
        var steps = Set<Int>(), bars = Set<Int>()
        let t0 = Date()
        Timer.scheduledTimer(withTimeInterval: 0.02, repeats: true) { timer in
            let s = e.currentStep; if s >= 0 { steps.insert(s) }
            let b = PlayClock.shared.bar; if b >= 0 { bars.insert(b) }
            guard Date().timeIntervalSince(t0) > 5 else { return }
            timer.invalidate()
            e.setPlaying(false)
            r["play"] = ["steps": steps.count, "bars": Array(bars).sorted(), "load": e.load, "peak": e.peak]
            r["playOK"] = steps.count >= 12 && bars.count >= 2
            let miss = e.missingSamples()
            r["missingAfterPlay"] = miss
            r["packOK"] = (r["packFound"] as? Bool) == true ? !miss.contains("b-kick-context") : true
            let lib = PacksLibrary.shared
            let found = lib.search("kick", cat: "", loops: nil)
            r["packs"] = ["items": lib.items.count, "kickHits": found.count, "scanning": lib.scanning]
            r["packsOK"] = ProcessInfo.processInfo.environment["STUDIO_PACK"] == nil || (lib.items.count > 100 && !found.isEmpty)
            // 8. export: stems + mix via Core, och MIDI
            let mid = Exporter.midi()
            r["midiBytes"] = mid.count
            e.export(json: p.engineJSON(), plan: Exporter.stemsPlan(), secs: 3, song: p.arrOn, progress: { _ in }, completion: { zip, err in
            r["export"] = ["zipBytes": zip?.count ?? 0, "stems": Exporter.stemsPlan().count, "err": err ?? ""]
            r["exportOK"] = (zip?.count ?? 0) > 200_000 && mid.count > 100 && mid.prefix(4) == Data("MThd".utf8)
            // 9. fönstrets delar: huvudet syns och har rimlig storlek, korten ligger under det
            if let root = main.window?.contentView {
                r["layout"] = root.subviews.map { "\(type(of: $0)) \(NSStringFromRect($0.frame)) hidden=\($0.isHidden)" } + ["window \(NSStringFromRect(root.bounds))"]
                let t = main.transport.frame
                // ritar huvudet något? (räkna ljusa punkter i en bild av det)
                var lit = 0
                if let rep = main.transport.bitmapImageRepForCachingDisplay(in: main.transport.bounds) {
                    main.transport.cacheDisplay(in: main.transport.bounds, to: rep)
                    for y in stride(from: 0, to: rep.pixelsHigh, by: 2) { for x in stride(from: 0, to: rep.pixelsWide, by: 2) { if let c = rep.colorAt(x: x, y: y), c.brightnessComponent > 0.5 { lit += 1 } } }
                }
                r["transportLit"] = lit
                // och på skärmen: fönstrets bild, översta 100 punkterna under namnlisten
                var litScreen = 0
                if let w = main.window, let cg = CGWindowListCreateImage(.null, .optionIncludingWindow, CGWindowID(w.windowNumber), [.boundsIgnoreFraming, .bestResolution]) {
                    let rep = NSBitmapImageRep(cgImage: cg), sc = CGFloat(rep.pixelsWide) / w.frame.width
                    for y in stride(from: Int(30 * sc), to: Int(100 * sc), by: 2) { for x in stride(from: 0, to: min(rep.pixelsWide, Int(900 * sc)), by: 2) { if let c = rep.colorAt(x: x, y: y), c.brightnessComponent > 0.5 { litScreen += 1 } } }
                }
                r["transportLitScreen"] = litScreen
                r["layoutOK"] = lit > 200 && !main.transport.isHidden && abs(t.height - 64) < 1 && t.width <= root.bounds.width + 1 && t.width > 500
            }
            // Orbit: SEQ.3:s generator via JavaScriptCore skriver ringar och ett kit; ångra tar tillbaka det
            let orbBefore = p.S["orb"] == nil
            OrbitGen.shared.generate("b", style: 0)
            let orb = OrbitView.orb(p.S), rings = orb["r"] as? [[String: Any]] ?? []
            let hitsN = rings.reduce(0) { $0 + (($1["s"] as? [Int]) ?? []).filter { $0 > 0 }.count }
            let kitN = ((p.S["dunk"] as? [String: Any])?["p"] as? [Any])?.count ?? 0
            r["orbit"] = ["styles": OrbitGen.shared.styles.count, "hits": hitsN, "kit": OrbitView.kitName, "voices": kitN]
            p.undo()
            r["orbitOK"] = OrbitGen.shared.styles.count == 11 && hitsN > 6 && kitN == 8 && (p.S["orb"] == nil) == orbBefore
            OrbitGen.shared.generate("b", style: 0)   // låt ringarna stå kvar på skärmbilden
            // SongMaker: en del per takt, A–D runt, fills före droppar, alla mönster 0–3, inga okända spår
            let present = p.visibleTracks.map { Tracks.ids[$0] }
            let sm = SongMaker.sections(present: present, seed: 7)
            let fills = sm.filter { ($0["nm"] as? String) == "fill" }.count, turns = sm.filter { ($0["nm"] as? String) == "turn" }.count
            let chainOK = sm.enumerated().allSatisfy { i, s in Int(num(s["p"], -1)) == i % 4 && Int(num(s["bars"], 0)) == 1 }
            let mOK = sm.allSatisfy { (($0["m"] as? [String]) ?? []).allSatisfy { present.contains($0) } }
            r["songMaker"] = ["bars": sm.count, "fills": fills, "turns": turns]
            r["songMakerOK"] = sm.count >= 80 && fills >= 2 && turns >= 2 && chainOK && mOK
            r["loopsOK"] = LoopsView.loops(p.S).count == 4 && LoopsView.name("fl:big:Pack/Loops/Kick Loop 120.wav") == "Kick Loop 120"
            // Startern: SEQ.3:s egen sida i en dold WKWebView gör en ny idé (ackord och toner i synthspåren)
            let kitBefore = OrbitView.kitName   // Orbits kit ändras inte av en ny idé: samma kit efteråt = sidan fick STUDIO:s projekt
            let notesBefore = (0..<4).reduce(0) { $0 + p.notes($1, 7).count + p.notes($1, 6).count }
            var finished = false
            let finish0 = {
                // SEQ.3-fönstret: SEQ.3:s egen sida, startad, med C++-motorn på (sidan har skickat sitt projekt)
            let s3 = (NSApp.delegate as? AppDelegate)?.seq3
            r["seq3"] = ["ready": s3?.pageReady ?? false, "native": s3?.lastNative["on"] ?? false]
            r["seq3OK"] = (s3?.pageReady ?? false) && ((s3?.lastNative["on"] as? Bool) ?? false)
            let keys = ["songMakerOK", "seq3OK", "brainOK", "orbitOK", "loopsOK", "layoutOK", "exportOK", "rollOK", "stepOK", "arrOK", "mixOK", "saveOK", "playOK", "packOK", "genOK", "metaOK", "packsOK", "songOK", "songUndoOK", "specsOK", "modOK", "fxOK"]
                r["allOK"] = keys.allSatisfy { r[$0] as? Bool == true }
                if let d = try? JSONSerialization.data(withJSONObject: r, options: [.prettyPrinted, .sortedKeys]), let s = String(data: d, encoding: .utf8) {
                    print("STUDIO-SELFTEST-BEGIN\n\(s)\nSTUDIO-SELFTEST-END"); fflush(stdout)
                }
                // fönstret får stå kvar en stund så CI hinner ta en skärmbild
                DispatchQueue.main.asyncAfter(deadline: .now() + 12) { exit(0) }
            }
            // sist: SEQ.3-fönstret (SEQ.3:s egen sida) öppnas och får några sekunder att starta med motorn på
            let finish = {
                guard !finished else { return }; finished = true
                (NSApp.delegate as? AppDelegate)?.showSEQ3()
                var waited = 0
                func check() {
                    let s3 = (NSApp.delegate as? AppDelegate)?.seq3
                    if (s3?.pageReady ?? false) && ((s3?.lastNative["on"] as? Bool) ?? false) || waited >= 30 {
                        // vad sidan visar (för att se att ytan ritas): storlek, kort, startskärmen, fel
                        s3?.web.evaluateJavaScript("JSON.stringify({w:innerWidth,h:innerHeight,body:document.body.className,cards:[...document.querySelectorAll('.card')].filter(c=>c.offsetParent).length,start:(document.getElementById('start')||{}).hidden,errs:(window.__blonda||{}).errs||[],vis:document.visibilityState,ver:(document.querySelector('.ver')||{}).textContent||''})") { v, _ in
                            r["seq3page"] = (v as? String) ?? "?"
                            // bild av sidan som WebKit ritar den (seq3.png i CI:s utdata)
                            s3?.web.takeSnapshot(with: nil) { img, _ in
                                if let img, let out = ProcessInfo.processInfo.environment["STUDIO_OUT"], let t = img.tiffRepresentation,
                                   let png = NSBitmapImageRep(data: t)?.representation(using: .png, properties: [:]) {
                                    try? png.write(to: URL(fileURLWithPath: out).appendingPathComponent("seq3.png"))
                                }
                                // och DAW-fönstret (daw.png), ritat av AppKit
                                if let out = ProcessInfo.processInfo.environment["STUDIO_OUT"], let v = main.window?.contentView,
                                   let rep = v.bitmapImageRepForCachingDisplay(in: v.bounds) {
                                    v.cacheDisplay(in: v.bounds, to: rep)
                                    try? rep.representation(using: .png, properties: [:])?.write(to: URL(fileURLWithPath: out).appendingPathComponent("daw.png"))
                                }
                                finish0()
                            }
                        }
                    }
                    else { waited += 1; DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) { check() } }
                }
                check()
            }
            SEQ3Brain.shared.act("idea") { ok in
                let names = StarterView.chordNames(p.S["stx"] as? [String: Any] ?? [:])
                let notesAfter = (0..<4).reduce(0) { $0 + p.notes($1, 7).count + p.notes($1, 6).count }
                r["brain"] = ["ok": ok, "chords": names, "msg": SEQ3Brain.shared.message, "notes": [notesBefore, notesAfter], "bpm": p.bpm]
                let ideaOK = ok && !names.isEmpty && notesAfter > 0 && OrbitView.kitName == kitBefore
                r["brainKit"] = [kitBefore, OrbitView.kitName]
                r["brainDiag"] = SEQ3Brain.shared.diag
                // ett reglage i Startern: tone + (SEQ.3:s egen knapp) flyttar tonarten ett halvtonsteg
                let root0 = Int(num((p.S["stx"] as? [String: Any])?["root"], 0))
                SEQ3Brain.shared.act("sel:.card.stx .sx-side .sx-ctl[data-k=\"root\"] button[data-d=\"1\"]") { ok2 in
                    let root1 = Int(num((p.S["stx"] as? [String: Any])?["root"], 0))
                    let ctl = (SEQ3Brain.shared.ui["ctl"] as? [[String]]) ?? []
                    r["brainCtl"] = ["ok": ok2, "root": [root0, root1], "ctl": ctl.map { $0.joined(separator: " ") }, "fx": ((SEQ3Brain.shared.ui["fx"] as? [Any]) ?? []).count]
                    let ctlOK = ideaOK && ok2 && root1 == (root0 + 1) % 12 && ctl.count >= 6
                    // pattern-kortets "random kit" (SEQ.3:s knapp) byter trumljuden
                    let dk0 = (try? JSONSerialization.data(withJSONObject: p.S["dk"] ?? [:], options: [.sortedKeys])) ?? Data()
                    SEQ3Brain.shared.act("sel:#actKit", pre: "__seq.S.sel=0") { ok3 in
                        let dk1 = (try? JSONSerialization.data(withJSONObject: p.S["dk"] ?? [:], options: [.sortedKeys])) ?? Data()
                        r["brainKitBtn"] = ["ok": ok3, "changed": dk0 != dk1, "msg": SEQ3Brain.shared.message]
                        r["brainOK"] = ctlOK && ok3
                        finish()
                    }
                }
            }
            DispatchQueue.main.asyncAfter(deadline: .now() + 30) { r["brainOK"] = r["brainOK"] ?? false; r["brain"] = r["brain"] ?? ["timeout": true, "msg": SEQ3Brain.shared.message]; finish() }

            })
        }
    }
}
