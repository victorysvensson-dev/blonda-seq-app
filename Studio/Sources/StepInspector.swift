import AppKit

/// Steg-inspektören som i SEQ.3 (134): högerklick (eller ctrl-klick) på ett trumsteg. Velocity (dra i stapeln),
/// ratchet 1×–4× (c.r), sannolikhet 100/75/50/25 % (c.p) och accent. Samma fält som SEQ.3 sparar, så iPad-appen
/// spelar steget likadant. Allt går att ångra.
final class StepInspectorView: NSView {
    private let pat: Int, track: Int, step: Int
    private var p: StudioProject { StudioProject.current }
    private var hits: [(NSRect, String)] = []
    private var velBar = NSRect.zero
    private var dragging = false
    init(pattern: Int, track: Int, step: Int) {
        pat = pattern; self.track = track; self.step = step
        super.init(frame: NSRect(x: 0, y: 0, width: 272, height: 214))
    }
    required init?(coder: NSCoder) { fatalError() }
    override var isFlipped: Bool { true }

    private var cell: [String: Any] { p.cell(pat, track, step) }
    private var vel: Double {
        let c = cell, v = num(c["vel"], -1)
        return v >= 0 ? v : (num(c["v"], 0) >= 2 ? 1 : 0.72)
    }
    private func edit(_ f: (inout [String: Any]) -> Void) {
        p.checkpoint()
        var c = cell; f(&c)
        p.edit { S in
            guard var pats = S["pats"] as? [Any], var tr = pats[self.pat] as? [Any], var cells = tr[self.track] as? [Any] else { return }
            cells[self.step] = c; tr[self.track] = cells; pats[self.pat] = tr; S["pats"] = pats
        }
        p.commit(); needsDisplay = true
        let e = StudioEngine.shared(), t = track
        e.noteOn(track: t, note: 60, velocity: Float(vel)); DispatchQueue.main.asyncAfter(deadline: .now() + 0.25) { e.noteOff(track: t, note: 60) }
    }

    override func draw(_ dirtyRect: NSRect) {
        Theme.panel.setFill(); bounds.fill()
        hits.removeAll()
        let col = MixerView.color(track), c = cell
        Theme.draw("step \(step + 1)", at: NSPoint(x: 16, y: 12), font: Theme.dot(20), color: col)
        Theme.draw(Tracks.ids[track], at: NSPoint(x: 120, y: 18), font: Theme.mono(11), color: Theme.dim)
        Theme.draw("velocity", at: NSPoint(x: 16, y: 46), font: Theme.mono(10), color: Theme.dim)
        Theme.draw(String(Int((vel * 100).rounded())), at: NSPoint(x: 232, y: 46), font: Theme.mono(10, medium: true), color: Theme.text)
        velBar = NSRect(x: 16, y: 62, width: 240, height: 14)
        NSColor(white: 1, alpha: 0.08).setFill(); NSBezierPath(roundedRect: velBar, xRadius: 7, yRadius: 7).fill()
        col.setFill(); NSBezierPath(roundedRect: NSRect(x: velBar.minX, y: velBar.minY, width: velBar.width * CGFloat(vel), height: velBar.height), xRadius: 7, yRadius: 7).fill()
        func row(_ title: String, _ y: CGFloat, _ items: [(String, String, Bool)]) {
            Theme.draw(title, at: NSPoint(x: 16, y: y), font: Theme.mono(10), color: Theme.dim)
            var x: CGFloat = 16
            for (label, id, on) in items {
                let r = NSRect(x: x, y: y + 16, width: 56, height: 24)
                (on ? col : NSColor(white: 1, alpha: 0.07)).setFill(); NSBezierPath(roundedRect: r, xRadius: 8, yRadius: 8).fill()
                Theme.draw(label, at: NSPoint(x: r.midX, y: r.minY + 5), font: Theme.mono(11, medium: true), color: on ? Theme.bg : Theme.text, center: true)
                hits.append((r, id)); x += 60
            }
        }
        let r = Int(num(c["r"], 1)), pr = num(c["p"], 1)
        row("ratchet", 86, (1...4).map { ("\($0)×", "r\($0)", r == $0) })
        row("chance", 132, [1, 0.75, 0.5, 0.25].map { ("\(Int($0 * 100))%", "p\($0)", abs(pr - $0) < 0.01) })
        let acc = NSRect(x: 16, y: 182, width: 240, height: 22)
        let isAcc = num(c["v"], 0) >= 2
        (isAcc ? col : NSColor(white: 1, alpha: 0.07)).setFill(); NSBezierPath(roundedRect: acc, xRadius: 8, yRadius: 8).fill()
        Theme.draw(isAcc ? "accent on" : "accent off", at: NSPoint(x: acc.midX, y: acc.minY + 4), font: Theme.mono(11, medium: true), color: isAcc ? Theme.bg : Theme.text, center: true)
        hits.append((acc, "acc"))
    }

    override func mouseDown(with event: NSEvent) {
        let pt = convert(event.locationInWindow, from: nil)
        if velBar.insetBy(dx: 0, dy: -6).contains(pt) { dragging = true; setVel(pt); return }
        guard let id = hits.first(where: { $0.0.contains(pt) })?.1 else { return }
        switch id {
        case "acc": edit { c in let a = num(c["v"], 0) >= 2; c["v"] = a ? 1 : 2; c["vel"] = -1 }
        default:
            if id.hasPrefix("r"), let v = Int(id.dropFirst()) { edit { c in if num(c["v"], 0) == 0 { c["v"] = 1 }; if v > 1 { c["r"] = v } else { c.removeValue(forKey: "r") } } }
            if id.hasPrefix("p"), let v = Double(id.dropFirst()) { edit { c in if num(c["v"], 0) == 0 { c["v"] = 1 }; if v < 1 { c["p"] = v } else { c.removeValue(forKey: "p") } } }
        }
    }
    override func mouseDragged(with event: NSEvent) { if dragging { setVel(convert(event.locationInWindow, from: nil)) } }
    override func mouseUp(with event: NSEvent) { dragging = false }
    private func setVel(_ pt: NSPoint) {
        let v = max(0.05, min(1, Double((pt.x - velBar.minX) / velBar.width)))
        edit { c in c["vel"] = (v * 100).rounded() / 100; c["v"] = v >= 0.95 ? 2 : 1 }   // som SEQ.3 setInspVel
    }
}
