import AppKit

/// Översta raden: spela/stoppa, tempo, position, mönster A–D, arrangemang på/av, loop, ny del, mixer, version.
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
        bpmField.backgroundColor = Theme.panel2
        bpmField.textColor = Theme.text
        bpmField.font = Theme.mono(15, medium: true)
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
        bpmField.frame = NSRect(x: 62, y: 11, width: 66, height: 24)
    }

    override func draw(_ dirtyRect: NSRect) {
        Theme.panel.setFill(); bounds.fill()
        Theme.line.setFill(); NSRect(x: 0, y: bounds.maxY - 1, width: bounds.width, height: 1).fill()
        hits.removeAll()
        let playing = PlayClock.shared.playing
        // spela/stoppa (egen ikon)
        let pr = NSRect(x: 14, y: 9, width: 38, height: 28)
        (playing ? Theme.accent : Theme.panel2).setFill(); NSBezierPath(roundedRect: pr, xRadius: 6, yRadius: 6).fill()
        let ic = playing ? Theme.bg : Theme.accent
        ic.setFill()
        if playing {
            NSRect(x: pr.midX - 6, y: pr.midY - 6, width: 12, height: 12).fill()
        } else {
            let t = NSBezierPath(); t.move(to: NSPoint(x: pr.midX - 5, y: pr.midY - 7)); t.line(to: NSPoint(x: pr.midX + 7, y: pr.midY)); t.line(to: NSPoint(x: pr.midX - 5, y: pr.midY + 7)); t.close(); t.fill()
        }
        hits.append((pr, "play"))
        Theme.draw("BPM", at: NSPoint(x: 134, y: 16), font: Theme.mono(10), color: Theme.dim)
        // position
        Theme.draw(positionText(), at: NSPoint(x: 166, y: 13), font: Theme.mono(15, medium: true), color: playing ? Theme.accent : Theme.dim)

        var x: CGFloat = 270
        Theme.draw("PATTERN", at: NSPoint(x: x, y: 16), font: Theme.mono(10), color: Theme.dim)
        x += 58
        for i in 0..<4 {
            let r = NSRect(x: x, y: 10, width: 26, height: 26)
            let on = p.pattern == i
            (on ? Theme.patternColor(i) : Theme.panel2).setFill(); NSBezierPath(roundedRect: r, xRadius: 5, yRadius: 5).fill()
            Theme.draw(Theme.patternLetters[i], at: NSPoint(x: r.midX, y: r.minY + 5), font: Theme.mono(13, medium: true), color: on ? Theme.bg : Theme.patternColor(i), center: true)
            hits.append((r, "pat\(i)")); x += 30
        }
        x += 16
        x = toggle("ARR", on: p.arrOn, x: x, id: "arr", tip: true)
        x = toggle("LOOP", on: p.arrLoop, x: x, id: "loop", tip: false)
        x = toggle("+ SECTION", on: false, x: x, id: "add", tip: false)
        if Generator.shared.available { x = toggle("NEW SONG", on: false, x: x, id: "song", tip: false) }

        // höger: mixer + version
        var rx = bounds.maxX - 14
        let vs = Theme.version
        let vw = NSAttributedString(string: vs, attributes: Theme.attrs(Theme.dot(12), Theme.accent)).size().width
        rx -= vw
        Theme.draw(vs, at: NSPoint(x: rx, y: 15), font: Theme.dot(12), color: Theme.accent)
        rx -= 20
        let mw: CGFloat = 62
        var mr = NSRect.zero
        for (title, id) in [("MIXER", "mixer"), ("LIBRARY", "sounds"), ("SOUND", "sound"), ("FX", "fx")] {
            let r = NSRect(x: rx - mw, y: 10, width: mw, height: 26)
            let on = bottomMode == id
            (on ? Theme.accent : Theme.panel2).setFill(); NSBezierPath(roundedRect: r, xRadius: 5, yRadius: 5).fill()
            Theme.draw(title, at: NSPoint(x: r.midX, y: r.minY + 6), font: Theme.mono(11, medium: true), color: on ? Theme.bg : Theme.text, center: true)
            hits.append((r, id)); rx = r.minX - 6; mr = r
        }
        // ljud som saknas eller laddas
        if let st = SoundLoader.shared.statusText {
            Theme.draw(st, at: NSPoint(x: x + 14, y: 16), font: Theme.mono(10), color: Theme.pink, maxWidth: max(0, mr.minX - x - 110))
        }
        // belastning på ljudtråden
        let load = StudioEngine.shared().load
        if load > 0.5, mr.minX - 80 > x + 10, SoundLoader.shared.statusText == nil { Theme.draw(String(format: "CPU %.0f%%", load * 100), at: NSPoint(x: mr.minX - 80, y: 16), font: Theme.mono(10), color: load > 0.85 ? Theme.red : Theme.dim) }
    }

    private func toggle(_ title: String, on: Bool, x: CGFloat, id: String, tip: Bool) -> CGFloat {
        let w = NSAttributedString(string: title, attributes: Theme.attrs(Theme.mono(11, medium: true), Theme.text)).size().width + 20
        let r = NSRect(x: x, y: 10, width: w, height: 26)
        (on ? Theme.accent : Theme.panel2).setFill(); NSBezierPath(roundedRect: r, xRadius: 5, yRadius: 5).fill()
        Theme.draw(title, at: NSPoint(x: r.midX, y: r.minY + 6), font: Theme.mono(11, medium: true), color: on ? Theme.bg : Theme.text, center: true)
        hits.append((r, id))
        return r.maxX + 6
    }

    override func mouseDown(with event: NSEvent) {
        let pt = convert(event.locationInWindow, from: nil)
        guard let id = hits.first(where: { $0.0.contains(pt) })?.1 else { window?.makeFirstResponder(nil); return }
        switch id {
        case "play": PlayClock.shared.togglePlay()
        case "mixer", "sounds", "sound", "fx": onBottom?(id)
        case "arr": p.checkpoint(); p.arrOn.toggle(); if p.arrOn && p.sections.isEmpty { p.sections = [p.newSection(after: -1)] }; p.commit()
        case "loop": p.checkpoint(); p.arrLoop.toggle(); p.commit()
        case "song":
            p.checkpoint()
            if Generator.shared.song() != nil { p.commit(); p.selectedSection = 0; p.editPattern = 0 }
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
