import AppKit

/// Pads-kortet som i SEQ.3: en pad per trumspår som syns i mönstret (upp till 16, fyra i bredd).
/// Tryck = spela trumman (motorns noteOn, som stegens förlyssning) och välj spåret. Padden lyser när spåret slår.
/// Under padden: ljudet spåret har (ett ljud ur biblioteket, eller BLONDAs egna). "random kit" görs av SEQ.3:s kod.
/// Kopplingar: läser bara projektet (S.dk, synliga spår) och mätarna; ändrar valt spår. Inget sparas av padsen själva.
final class PadsView: NSView {
    private var hits: [(NSRect, Int)] = []
    private var p: StudioProject { StudioProject.current }
    override var isFlipped: Bool { true }
    override init(frame: NSRect) {
        super.init(frame: frame)
        for n in [StudioProject.changed, StudioProject.selectionChanged] { NotificationCenter.default.addObserver(self, selector: #selector(redraw), name: n, object: nil) }
        NotificationCenter.default.addObserver(self, selector: #selector(redraw), name: PlayClock.tick, object: nil)
    }
    required init?(coder: NSCoder) { fatalError() }
    @objc private func redraw() { needsDisplay = true }

    static let rowH: CGFloat = 44
    var wantedHeight: CGFloat { CGFloat((p.visibleDrums.count + 3) / 4) * Self.rowH + 8 }

    /// Ljudets namn: ett biblioteksljud (smp:…) får filens namn, annars SEQ.3:s egna trummor.
    static func soundName(_ S: [String: Any], _ t: Int) -> String {
        let v = (S["dk"] as? [String: Any])?[Tracks.ids[t]] as? String ?? ""
        if v.hasPrefix("smp:") { return LoopsView.name(String(v.dropFirst(4))) }
        if v.hasPrefix("dk:") { return "orbit " + v.dropFirst(3) }
        return v.isEmpty ? "blonda" : v
    }

    override func draw(_ dirtyRect: NSRect) {
        Theme.card.setFill(); dirtyRect.fill()
        hits.removeAll()
        let ds = p.visibleDrums, w = (bounds.width - 12 - 12) / 4
        for (i, t) in ds.enumerated() {
            let r = NSRect(x: 6 + CGFloat(i % 4) * (w + 4), y: 4 + CGFloat(i / 4) * Self.rowH, width: w, height: Self.rowH - 4)
            let col = Theme.track(t), m = PlayClock.shared.meters[t], sel = t == p.editTrack
            Theme.cell.setFill(); NSBezierPath(roundedRect: r, xRadius: 6, yRadius: 6).fill()
            if m > 0.05 { col.withAlphaComponent(min(0.55, CGFloat(m) * 0.9)).setFill(); NSBezierPath(roundedRect: r, xRadius: 6, yRadius: 6).fill() }
            if sel { Theme.text.setStroke(); let b = NSBezierPath(roundedRect: r.insetBy(dx: 0.75, dy: 0.75), xRadius: 6, yRadius: 6); b.lineWidth = 1.5; b.stroke() }
            Theme.draw(Tracks.ids[t], at: NSPoint(x: r.minX + 7, y: r.minY + 5), font: Theme.mono(10, medium: true), color: Theme.text, maxWidth: r.width - 18)
            Theme.draw(Self.soundName(p.S, t), at: NSPoint(x: r.minX + 7, y: r.minY + 21), font: Theme.mono(8.5), color: Theme.dim, maxWidth: r.width - 12)
            col.setFill(); NSBezierPath(ovalIn: NSRect(x: r.maxX - 11, y: r.minY + 7, width: 5, height: 5)).fill()
            hits.append((r, t))
        }
    }
    override func mouseDown(with event: NSEvent) {
        let pt = convert(event.locationInWindow, from: nil)
        guard let t = hits.first(where: { $0.0.contains(pt) })?.1 else { return }
        p.editTrack = t
        let e = StudioEngine.shared(); e.noteOn(track: t, note: 60, velocity: 0.9)
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.25) { e.noteOff(track: t, note: 60) }
    }
}
