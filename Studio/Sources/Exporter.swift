import AppKit
import UniformTypeIdentifiers

/// Export för DAW och släpp (FLÖDE-planens export, steg 4):
/// - **Stems + mix**: Core renderar projektet offline med en egen motor (samma ljud som du hör, Wave-ljud och samplingar
///   med), 24-bit WAV i motorns samplingsfrekvens, alla lika långa från takt 1, i en zip.
/// - **MIDI**: en fil med ett spår per använt spår, tempo, del-markörer; trummor på GM-noter (kanal 10).
/// Längd: arrangemanget om det är på, annars fyra varv av mönstret. Ändrar inget i projektet.
enum Exporter {
    private static var p: StudioProject { StudioProject.current }

    /// GM-trumnoter för SEQ.3:s trumspår.
    static let gm: [String: UInt8] = ["kick": 36, "kick2": 35, "snare": 38, "snare2": 40, "clap": 39, "rim": 37, "hat": 42, "ohat": 46,
                                      "perc": 47, "tom": 45, "shaker": 70, "bell": 56, "conga": 63, "clave": 75, "snap": 39, "tick": 76]

    /// Delarna som spelas: (mönster, takter, tystade spår, namn). Utan arrangemang: mönstret fyra takter.
    static func plan() -> [(p: Int, bars: Int, muted: Set<String>, name: String)] {
        if p.arrOn, !p.sections.isEmpty {
            return p.sections.map { ($0.p, $0.bars, Set($0.muted), $0.name) }
        }
        return [(p.pattern, 4, [], "pattern \(Theme.patternLetters[p.pattern])")]
    }
    /// Spår som har något att spela någonstans och inte är tystade.
    static func usedTracks() -> [Int] {
        let parts = plan()
        return p.visibleTracks.filter { t in
            if p.isMuted(t) { return false }
            return parts.contains { part in
                if part.muted.contains(Tracks.ids[t]) { return false }
                return Tracks.isMel(t) ? !p.notes(part.p, t).isEmpty : (0..<16).contains { p.stepValue(part.p, t, $0) > 0 }
            }
        }
    }
    static var musicSecs: Double { Double(plan().reduce(0) { $0 + $1.bars }) * 240 / p.bpm }

    static func baseName() -> String {
        (p.fileURL?.deletingPathExtension().deletingPathExtension().lastPathComponent ?? "STUDIO").replacingOccurrences(of: "/", with: "-")
    }

    // MARK: MIDI
    static func midi() -> Data {
        let ppq = 480, perStep = ppq / 4
        var tracks: [[UInt8]] = []
        func vlq(_ v: Int) -> [UInt8] { var n = max(0, v), b: [UInt8] = [UInt8(n & 127)]; n >>= 7; while n > 0 { b.insert(UInt8((n & 127) | 128), at: 0); n >>= 7 }; return b }
        func chunk(_ ev: [(Int, Int, [UInt8])]) -> [UInt8] {   // (tid, ordning, data)
            var d: [UInt8] = [], last = 0
            for e in ev.sorted(by: { $0.0 != $1.0 ? $0.0 < $1.0 : $0.1 < $1.1 }) { d += vlq(e.0 - last) + e.2; last = e.0 }
            d += [0, 255, 47, 0]
            let n = d.count
            return Array("MTrk".utf8) + [UInt8(n >> 24 & 255), UInt8(n >> 16 & 255), UInt8(n >> 8 & 255), UInt8(n & 255)] + d
        }
        func text(_ type: UInt8, _ s: String) -> [UInt8] { let b = Array(s.utf8); return [255, type] + vlq(b.count) + b }
        // spår 0: namn, tempo, taktart, delar
        let us = Int((60_000_000 / p.bpm).rounded())
        var t0: [(Int, Int, [UInt8])] = [(0, 0, text(3, baseName())), (0, 1, [255, 81, 3, UInt8(us >> 16 & 255), UInt8(us >> 8 & 255), UInt8(us & 255)]), (0, 2, [255, 88, 4, 4, 2, 24, 8])]
        var bar = 0
        let parts = plan()
        for part in parts { t0.append((bar * 16 * perStep, 4, text(6, part.name.isEmpty ? "part" : part.name))); bar += part.bars }
        let end = bar * 16 * perStep
        t0.append((end, 9, text(6, "end")))
        tracks.append(chunk(t0))
        var melCh: UInt8 = 0
        for t in usedTracks() {
            let mel = Tracks.isMel(t)
            let ch: UInt8 = mel ? melCh : 9
            if mel { melCh += 1; if melCh == 9 { melCh = 10 } }
            var ev: [(Int, Int, [UInt8])] = [(0, 0, text(3, Tracks.name(t)))]
            var b0 = 0
            for part in parts {
                defer { b0 += part.bars }
                if part.muted.contains(Tracks.ids[t]) { continue }
                for b in 0..<part.bars {
                    let base = (b0 + b) * 16 * perStep
                    if mel {
                        for n in p.notes(part.p, t) {
                            let a = base + Int((n.s * Double(perStep)).rounded()), z = base + Int((n.end * Double(perStep)).rounded())
                            let v = UInt8(max(1, min(127, Int((n.v * 127).rounded()))))
                            ev.append((a, 2, [0x90 | ch, UInt8(n.n), v])); ev.append((max(a + 1, z - 1), 1, [0x80 | ch, UInt8(n.n), 0]))
                        }
                    } else {
                        let note = gm[Tracks.ids[t]] ?? 47
                        for s in 0..<16 {
                            let v = p.stepValue(part.p, t, s); if v == 0 { continue }
                            let a = base + s * perStep
                            ev.append((a, 2, [0x99, note, v == 2 ? 120 : 96])); ev.append((a + perStep / 2, 1, [0x89, note, 0]))
                        }
                    }
                }
            }
            tracks.append(chunk(ev))
        }
        var out = Array("MThd".utf8) + [0, 0, 0, 6, 0, 1, UInt8(tracks.count >> 8), UInt8(tracks.count & 255), UInt8(ppq >> 8), UInt8(ppq & 255)]
        for tr in tracks { out += tr }
        return Data(out)
    }

    // MARK: stems
    static func stemsPlan() -> [[String]] {
        let name = baseName(), bpm = Int(p.bpm.rounded())
        var plan: [[String]] = [["mix", "mix/\(name)_mix_\(bpm)bpm.wav"]]
        for (i, t) in usedTracks().enumerated() {
            plan.append(["trk-" + Tracks.ids[t], String(format: "stems/%@_%02d_%@_%dbpm.wav", name, i + 1, Tracks.name(t), bpm)])
        }
        return plan
    }

    /// File → Export: väljer plats, skriver zip (stems + mix) och .mid bredvid. Visar förloppet.
    static func run(from window: NSWindow?) {
        guard !usedTracks().isEmpty else {
            let a = NSAlert(); a.messageText = "Nothing to export"; a.informativeText = "No track has notes or steps in the parts that play."; a.runModal(); return
        }
        let s = NSSavePanel()
        s.nameFieldStringValue = baseName() + " stems.zip"
        s.allowedContentTypes = [.zip]
        s.message = "Stems + mix (24-bit WAV) as a zip, and a MIDI file next to it"
        guard s.runModal() == .OK, let url = s.url else { return }
        let midiURL = url.deletingLastPathComponent().appendingPathComponent(baseName() + ".mid")
        // förlopp
        let panel = NSPanel(contentRect: NSRect(x: 0, y: 0, width: 360, height: 90), styleMask: [.titled], backing: .buffered, defer: false)
        panel.title = "Exporting"
        let bar = NSProgressIndicator(frame: NSRect(x: 20, y: 40, width: 320, height: 20)); bar.isIndeterminate = false; bar.minValue = 0; bar.maxValue = 1
        let label = NSTextField(labelWithString: "Rendering \(usedTracks().count) stems …"); label.frame = NSRect(x: 20, y: 14, width: 320, height: 18); label.font = Theme.mono(11)
        panel.contentView?.addSubview(bar); panel.contentView?.addSubview(label)
        window?.beginSheet(panel)
        StudioEngine.shared().export(json: p.engineJSON(), plan: stemsPlan(), secs: musicSecs + 2, song: p.arrOn,
                                     progress: { bar.doubleValue = $0 }, completion: { zip, err in
            window?.endSheet(panel)
            do {
                guard let zip else { throw NSError(domain: "STUDIO", code: 1, userInfo: [NSLocalizedDescriptionKey: err ?? "export failed"]) }
                try zip.write(to: url, options: .atomic)
                try midi().write(to: midiURL, options: .atomic)
                NSWorkspace.shared.activateFileViewerSelecting([url, midiURL])
            } catch {
                let a = NSAlert(); a.messageText = "Export failed"; a.informativeText = error.localizedDescription; a.runModal()
            }
        })
    }
}
