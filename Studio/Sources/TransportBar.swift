import AppKit

/// Översta raden i SEQ.3:s stil: BLONDA + version, tid, mönster A–D, arr/loop/+ part/new song, swing och bpm, vyer och spela.
final class TransportBar: NSView, NSTextFieldDelegate {
    var onBottom: ((String) -> Void)?
    var bottomMode = "editor" { didSet { needsDisplay = true } }

    private let bpmField = NSTextField()
    private var hits: [(NSRect, String)] = []
    private var p: StudioProject { StudioProject.current }

    override var isFlipped: Bool { true }

    override init(frame: NSRect) {
        super.init(frame: frame)
        bpmField.isBordered = false
        bpmField.drawsBackground = true
        bpmField.backgroundColor = Theme.pill
        bpmField.textColor = Theme.text
        bpmField.font = Theme.dot(16)
        bpmField.alignment = .center
        bpmField.focusRingType = .none
        bpmField.delegate = self
        bpmField.target = self
        bpmField.action = #selector(bpmEntered)
        bpmField.toolTip = "Tempo (BPM)"
        addSubview(bpmField)
        NotificationCenter.default.addObserver(self, selector: #selector(refresh), name: StudioProject.changed, object: nil)
        NotificationCenter.default.addObserver(self, selector: #selector(tick), name: PlayClock.tick, object: nil)
        NotificationCenter.default.addObserver(self, selector: #selector(refresh), name: SoundLoader.changed, object: nil)
        refresh()
    }
    required init?(coder: NSCoder) { fatalError() }

    @objc private func refresh() {
        if bpmField.currentEditor() == nil { bpmField.stringValue = String(format: p.bpm.truncatingRemainder(dividingBy: 1) == 0 ? "%.0f" : "%.2f", p.bpm) }
        needsDisplay = true
    }
    private var lastShown = ""
    @objc private func tick() {
        let s = positionText()
        if s != lastShown || PlayClock.shared.playing != wasPlaying { lastShown = s; wasPlaying = PlayClock.shared.playing; needsDisplay = true }
    }
    private var wasPlaying = false

    private var entering = false
    @objc private func bpmEntered() {
        guard !entering else { return }
        entering = true; defer { entering = false }
        let v = Double(bpmField.stringValue.replacingOccurrences(of: ",", with: ".")) ?? p.bpm
        if abs(v - p.bpm) > 0.001 { p.checkpoint(); p.bpm = v; p.commit() }
        refresh()
        window?.makeFirstResponder(nil)   // mellanslag spelar igen direkt efter Enter
    }
    func controlTextDidEndEditing(_ obj: Notification) { bpmEntered() }

    private func positionText() -> String {
        let c = PlayClock.shared
        guard c.playing, c.stepF >= 0 else { return "– · –" }
        let st = Int(c.stepF)
        let beat = st / 4 + 1, six = st % 4 + 1
        if p.arrOn, c.bar >= 0 { return "\(c.bar + 1) · \(beat).\(six)" }
        return "\(Theme.patternLetters[p.pattern]) · \(beat).\(six)"
    }

    override func layout() {
        super.layout()
        bpmField.frame = bpmRect.insetBy(dx: 0, dy: 0)
    }
    private var bpmRect = NSRect(x: 0, y: 0, width: 44, height: 22)
    private var making = false

    /// Tiden som i SEQ.3:s huvud (mm:ss från start), med prickfonten.
    private func timeText() -> String {
        let c = PlayClock.shared
        guard c.playing, c.stepF >= 0 else { return "00:00" }
        let steps = Double(max(0, c.bar)) * 16 + c.stepF
        let secs = Int(steps * 60 / max(40, p.bpm) / 4)
        return String(format: "%02d:%02d", secs / 60, secs % 60)
    }

    // Egna ikoner (inga emojis): ritas med linjer i SEQ.3:s stil.
    private func icon(_ kind: String, in r: NSRect, color: NSColor) {
        color.setStroke(); color.setFill()
        let c = NSPoint(x: r.midX, y: r.midY)
        switch kind {
        case "grid":   // 3×3 prickar
            for i in 0..<3 { for j in 0..<3 { NSBezierPath(ovalIn: NSRect(x: c.x - 6 + CGFloat(i) * 5 - 1.4, y: c.y - 6 + CGFloat(j) * 5 - 1.4, width: 2.8, height: 2.8)).fill() } }
        case "mixer":  // tre reglar
            for i in 0..<3 {
                let x = c.x - 5 + CGFloat(i) * 5
                let l = NSBezierPath(); l.move(to: NSPoint(x: x, y: c.y - 6)); l.line(to: NSPoint(x: x, y: c.y + 6)); l.lineWidth = 1.2; l.stroke()
                NSRect(x: x - 2, y: c.y - 3 + CGFloat([2, -3, 1][i]), width: 4, height: 2.5).fill()
            }
        case "lib":    // böcker
            for i in 0..<3 { let x = c.x - 6 + CGFloat(i) * 4; let l = NSBezierPath(); l.move(to: NSPoint(x: x, y: c.y - 6)); l.line(to: NSPoint(x: x, y: c.y + 6)); l.lineWidth = 1.4; l.stroke() }
            let l = NSBezierPath(); l.move(to: NSPoint(x: c.x + 3, y: c.y - 6)); l.line(to: NSPoint(x: c.x + 7, y: c.y + 6)); l.lineWidth = 1.4; l.stroke()
        case "knob":   // ratt
            let o = NSBezierPath(ovalIn: NSRect(x: c.x - 6, y: c.y - 6, width: 12, height: 12)); o.lineWidth = 1.3; o.stroke()
            let l = NSBezierPath(); l.move(to: c); l.line(to: NSPoint(x: c.x + 3.5, y: c.y - 4)); l.lineWidth = 1.4; l.stroke()
        case "fx":     // våg
            let w = NSBezierPath(); w.move(to: NSPoint(x: c.x - 7, y: c.y))
            for i in 1...14 { let x = c.x - 7 + CGFloat(i); w.line(to: NSPoint(x: x, y: c.y - sin(CGFloat(i) / 14 * .pi * 2) * 5)) }
            w.lineWidth = 1.4; w.stroke()
        case "play":
            let t = NSBezierPath(); t.move(to: NSPoint(x: c.x - 4, y: c.y - 6)); t.line(to: NSPoint(x: c.x + 6, y: c.y)); t.line(to: NSPoint(x: c.x - 4, y: c.y + 6)); t.close(); t.fill()
        case "stop": NSRect(x: c.x - 5, y: c.y - 5, width: 10, height: 10).fill()
        default: break
        }
    }

    override func draw(_ dirtyRect: NSRect) {
        Theme.bg.setFill(); bounds.fill()
        Theme.line.setFill(); NSRect(x: 0, y: bounds.maxY - 1, width: bounds.width, height: 1).fill()
        hits.removeAll()
        let cy = bounds.midY
        // BLONDA + version, under: studio · projekt
        Theme.draw("BLONDA", at: NSPoint(x: 18, y: cy - 16), font: Theme.mono(15, medium: true), color: Theme.text)
        let ver = (Bundle.main.object(forInfoDictionaryKey: "CFBundleVersion") as? String).map { "v\($0)" } ?? ""
        Theme.draw(ver, at: NSPoint(x: 86, y: cy - 12), font: Theme.mono(10), color: Theme.dim)
        let pname = p.fileURL?.deletingPathExtension().deletingPathExtension().lastPathComponent ?? "untitled"
        Theme.draw("daw · " + pname, at: NSPoint(x: 18, y: cy + 3), font: Theme.mono(10), color: Theme.dim, maxWidth: 120)
        // tid
        Theme.draw(timeText(), at: NSPoint(x: 150, y: cy - 13), font: Theme.dot(24), color: PlayClock.shared.playing ? Theme.text : Theme.dim)
        // mönster A–D i en pill
        var x: CGFloat = 248
        let pr = NSRect(x: x, y: cy - 17, width: 4 * 28 + 8, height: 34)
        Theme.drawPill(pr)
        for i in 0..<4 {
            let r = NSRect(x: pr.minX + 4 + CGFloat(i) * 28, y: pr.minY + 4, width: 26, height: 26)
            let on = p.pattern == i
            if on { Theme.accent.setFill(); NSBezierPath(ovalIn: r).fill() }
            Theme.draw(Theme.patternLetters[i], at: NSPoint(x: r.midX, y: r.minY + 5), font: Theme.mono(13, medium: on), color: on ? Theme.bg : Theme.dim, center: true)
            hits.append((r, "pat\(i)"))
        }
        x = pr.maxX + 10
        // knappar (som SEQ.3:s lib / roll / idea / studio)
        func btn(_ title: String, _ id: String, on: Bool) {
            let w = NSAttributedString(string: title, attributes: Theme.attrs(Theme.mono(12), Theme.text)).size().width + 26
            let r = NSRect(x: x, y: cy - 17, width: w, height: 34)
            Theme.drawPill(r, on: on)
            Theme.draw(title, at: NSPoint(x: r.midX, y: r.minY + 9), font: Theme.mono(12), color: on ? Theme.bg : Theme.text, center: true)
            hits.append((r, id)); x = r.maxX + 6
        }
        btn("arr", "arr", on: p.arrOn)
        btn("loop", "loop", on: p.arrLoop)
        btn("+ part", "add", on: false)
        btn(making ? "making…" : "make song", "song", on: making)
        // swing och bpm som SEQ.3:s pills: − värde +
        x += 8
        func stepper(_ value: String, _ unit: String, _ id: String, field: Bool) {
            let r = NSRect(x: x, y: cy - 17, width: field ? 132 : 118, height: 34)
            Theme.drawPill(r)
            for (dx, sign) in [(CGFloat(4), "−"), (r.width - 30, "+")] {
                let b = NSRect(x: r.minX + dx, y: r.minY + 4, width: 26, height: 26)
                NSColor(white: 1, alpha: 0.06).setFill(); NSBezierPath(ovalIn: b).fill()
                Theme.draw(sign, at: NSPoint(x: b.midX, y: b.minY + 4), font: Theme.mono(13), color: Theme.text, center: true)
                hits.append((b, id + (sign == "−" ? "-" : "+")))
            }
            if field { bpmRect = NSRect(x: r.minX + 30, y: r.minY + 6, width: 44, height: 22) }
            else { Theme.draw(value, at: NSPoint(x: r.minX + 47, y: r.minY + 7), font: Theme.dot(17), color: Theme.text, center: true) }
            Theme.draw(unit, at: NSPoint(x: r.minX + (field ? 76 : 64), y: r.minY + 12), font: Theme.mono(9), color: Theme.dim)
            x = r.maxX + 6
        }
        let swing = num((p.S["master"] as? [String: Any])?["swing"], 0.12)
        stepper(String(Int((50 + swing * 33).rounded())), "swing", "sw", field: false)
        stepper("", "bpm", "bpm", field: true)
        if bpmField.frame != bpmRect { bpmField.frame = bpmRect }
        // höger: runda ikonknappar + spela
        var rx = bounds.maxX - 16
        let play = NSRect(x: rx - 36, y: cy - 18, width: 36, height: 36)
        let playing = PlayClock.shared.playing
        (playing ? Theme.accent : Theme.text).setFill(); NSBezierPath(ovalIn: play).fill()
        icon(playing ? "stop" : "play", in: play, color: Theme.bg)
        hits.append((play, "play")); rx = play.minX - 10
        // (v37) vyerna väljs med flikarna i editor-kortet; här bara en knapp till SEQ.3-fönstret (⌘1), om den får plats
        if rx - 36 > x + 8 {
            let r = NSRect(x: rx - 36, y: cy - 18, width: 36, height: 36)
            Theme.pill.setFill(); NSBezierPath(ovalIn: r).fill()
            icon("grid", in: r, color: Theme.text)
            hits.append((r, "seq3")); rx = r.minX - 6
        }
        // ljud som saknas / laddas
        if let st = SoundLoader.shared.statusText, rx - x > 120 {
            Theme.draw(st, at: NSPoint(x: x + 6, y: cy - 6), font: Theme.mono(10), color: Theme.pink, maxWidth: rx - x - 16)
        } else if StudioEngine.shared().load > 0.6, rx - x > 90 {
            let load = StudioEngine.shared().load
            Theme.draw(String(format: "cpu %.0f%%", load * 100), at: NSPoint(x: x + 6, y: cy - 6), font: Theme.mono(10), color: load > 0.85 ? Theme.red : Theme.dim)
        }
    }

    override func mouseDown(with event: NSEvent) {
        let pt = convert(event.locationInWindow, from: nil)
        guard let id = hits.first(where: { $0.0.contains(pt) })?.1 else { window?.makeFirstResponder(nil); return }
        switch id {
        case "play": PlayClock.shared.togglePlay()
        case "mixer", "sounds", "sound", "fx": onBottom?(id)
        case "editor": onBottom?("editor")   // tillbaka till redigeraren
        case "seq3": (NSApp.delegate as? AppDelegate)?.showSEQ3()
        case "bpm-", "bpm+": p.checkpoint(); p.bpm = (p.bpm + (id == "bpm+" ? 1 : -1)).rounded(); p.commit()
        case "sw-", "sw+":
            p.checkpoint()
            p.edit { S in var m = S["master"] as? [String: Any] ?? [:]; let v = num(m["swing"], 0.12) + (id == "sw+" ? 1 : -1) / 33.0; m["swing"] = max(0, min(0.7576, v)); S["master"] = m }
            p.commit()
        case "arr": p.checkpoint(); p.arrOn.toggle(); if p.arrOn && p.sections.isEmpty { p.sections = [p.newSection(after: -1)] }; p.commit()
        case "loop": p.checkpoint(); p.arrLoop.toggle(); p.commit()
        case "song":   // (v38) hel låt: SEQ.3:s idé + arrangemang med fills och övergångar (SongMaker)
            making = true; needsDisplay = true
            SongMaker.make { [weak self] _ in self?.making = false; self?.needsDisplay = true }
        case "add":
            p.checkpoint()
            var list = p.sections
            let i = list.isEmpty ? -1 : min(p.selectedSection, list.count - 1)
            list.insert(p.newSection(after: i), at: i + 1)
            p.sections = list
            if !p.arrOn { p.arrOn = true }
            p.commit(); p.selectedSection = i + 1
        default:
            if id.hasPrefix("pat"), let i = Int(id.dropFirst(3)) { p.checkpoint(); p.pattern = i; p.commit(); p.editPattern = i }
        }
        needsDisplay = true
    }
}
