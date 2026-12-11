import AppKit

/// Trumstegen för ett mönster: ett spår per rad, 16 steg. Klick: av → på → accent → av (som SEQ.3).
/// Dra över flera steg: de får samma värde som det första. Klick på namnet: provlyssna.
final class StepGridView: NSView {
    static let nameW: CGFloat = 110, rowH: CGFloat = 28
    private var p: StudioProject { StudioProject.current }
    private var paint: Int?
    private var painted = Set<Int>()
    private var playCol = -1

    override var isFlipped: Bool { true }

    override init(frame: NSRect) {
        super.init(frame: frame)
        NotificationCenter.default.addObserver(self, selector: #selector(redraw), name: StudioProject.changed, object: nil)
        NotificationCenter.default.addObserver(self, selector: #selector(redraw), name: StudioProject.selectionChanged, object: nil)
        NotificationCenter.default.addObserver(self, selector: #selector(tick), name: PlayClock.tick, object: nil)
    }
    required init?(coder: NSCoder) { fatalError() }
    @objc private func redraw() { invalidateIntrinsicContentSize(); needsDisplay = true }

    override var intrinsicContentSize: NSSize { NSSize(width: NSView.noIntrinsicMetric, height: CGFloat(p.visibleDrums.count) * Self.rowH + 8) }

    private var cellW: CGFloat { (bounds.width - Self.nameW - 10) / 16 }
    private func cellRect(_ r: Int, _ s: Int) -> NSRect {
        NSRect(x: Self.nameW + CGFloat(s) * cellW + 2 + (s >= 8 ? 0 : 0), y: 4 + CGFloat(r) * Self.rowH + 3, width: cellW - 4, height: Self.rowH - 6)
    }

    @objc private func tick() {
        let c = PlayClock.shared
        var col = -1
        if c.playing, c.stepF >= 0 {
            var playingPat = p.pattern
            if p.arrOn, c.bar >= 0 {
                var acc = 0; playingPat = -1
                for s in p.sections { acc += s.bars; if c.bar < acc { playingPat = s.p; break } }
            }
            if playingPat == p.editPattern { col = Int(c.stepF) }
        }
        if col != playCol { playCol = col; needsDisplay = true }
    }

    override func draw(_ dirtyRect: NSRect) {
        Theme.bg.setFill(); dirtyRect.fill()
        let pat = p.editPattern
        let c = Theme.patternColor(pat)
        for (r, t) in p.visibleDrums.enumerated() {
            let y = 4 + CGFloat(r) * Self.rowH
            let sel = t == p.editTrack
            Theme.draw(Tracks.name(t), at: NSPoint(x: 12, y: y + 7), font: Theme.mono(11, medium: sel), color: sel ? Theme.text : Theme.dim, maxWidth: Self.nameW - 20)
            let L = p.trackLen(t), hx = Self.nameW + CGFloat(L) * cellW - 1
            MixerView.color(t).withAlphaComponent(L < 16 ? 0.9 : 0.25).setFill()
            NSBezierPath(roundedRect: NSRect(x: hx - 1.5, y: y + 5, width: 3, height: Self.rowH - 10), xRadius: 1.5, yRadius: 1.5).fill()
            if p.isMuted(t) { Theme.draw("M", at: NSPoint(x: Self.nameW - 18, y: y + 7), font: Theme.mono(10, medium: true), color: Theme.red) }
            for s in 0..<16 {
                let rr = cellRect(r, s)
                let v = p.stepValue(pat, t, s)
                let base: NSColor = s / 4 % 2 == 0 ? Theme.panel2 : Theme.panel
                (v == 0 ? base : c.withAlphaComponent(v == 2 ? 1 : 0.5)).setFill()
                NSBezierPath(roundedRect: rr, xRadius: 4, yRadius: 4).fill()
                let c = p.cell(pat, t, s)
                if v > 0, num(c["r"], 1) > 1 { Theme.draw("\(Int(num(c["r"], 1)))×", at: NSPoint(x: rr.midX, y: rr.minY + 4), font: Theme.mono(9, medium: true), color: Theme.bg, center: true) }
                if v > 0, num(c["p"], 1) < 1 { Theme.bg.withAlphaComponent(0.55).setFill(); NSRect(x: rr.minX + 3, y: rr.maxY - 4, width: (rr.width - 6) * CGFloat(num(c["p"], 1)), height: 2).fill() }
                if s >= p.trackLen(t) { Theme.bg.withAlphaComponent(0.6).setFill(); NSBezierPath(roundedRect: rr, xRadius: 4, yRadius: 4).fill() }
                if s == playCol { Theme.text.withAlphaComponent(v > 0 ? 0.55 : 0.12).setFill(); NSBezierPath(roundedRect: rr, xRadius: 4, yRadius: 4).fill() }
            }
        }
    }

    private func hit(_ pt: NSPoint) -> (Int, Int)? {
        let r = Int(floor((pt.y - 4) / Self.rowH))
        let drums = p.visibleDrums
        guard r >= 0, r < drums.count else { return nil }
        if pt.x < Self.nameW { return (drums[r], -1) }
        let s = Int(floor((pt.x - Self.nameW) / cellW))
        return s >= 0 && s < 16 ? (drums[r], s) : nil
    }

    override func rightMouseDown(with event: NSEvent) { openInspector(event) }
    /// Steg-inspektören (SEQ.3 134) i en popover vid steget.
    private func openInspector(_ event: NSEvent) {
        let pt = convert(event.locationInWindow, from: nil)
        guard let h = hit(pt), h.1 >= 0 else { return }
        let (t, s) = h
        p.editTrack = t
        if p.stepValue(p.editPattern, t, s) == 0 { p.checkpoint(); p.setStep(p.editPattern, t, s, 1); p.commit() }   // som SEQ.3: ett tomt steg slås på
        let vc = NSViewController(); vc.view = StepInspectorView(pattern: p.editPattern, track: t, step: s)
        let pop = NSPopover(); pop.contentViewController = vc; pop.behavior = .transient; pop.appearance = NSAppearance(named: .darkAqua)
        if let row = p.visibleDrums.firstIndex(of: t) { pop.show(relativeTo: cellRect(row, s), of: self, preferredEdge: .maxY) }
    }
    private var lenDrag: Int?
    override func mouseDown(with event: NSEvent) {
        if event.modifierFlags.contains(.control) { openInspector(event); return }
        let pt = convert(event.locationInWindow, from: nil)
        // spårets längd: dra strecket efter sista steget (polymeter)
        let r = Int(floor((pt.y - 4) / Self.rowH)), drums = p.visibleDrums
        if r >= 0, r < drums.count {
            let t = drums[r], hx = Self.nameW + CGFloat(p.trackLen(t)) * cellW - 1
            if abs(pt.x - hx) < 5 { p.checkpoint(); lenDrag = t; return }
        }
        guard let h = hit(pt) else { return }
        let (t, s) = h
        p.editTrack = t
        if s < 0 {
            let e = StudioEngine.shared(); e.noteOn(track: t, note: 60, velocity: 0.9)
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) { e.noteOff(track: t, note: 60) }
            return
        }
        let v = (p.stepValue(p.editPattern, t, s) + 1) % 3
        p.checkpoint()
        paint = v; painted = [t * 16 + s]
        p.setStep(p.editPattern, t, s, v); p.commit()
    }
    override func mouseDragged(with event: NSEvent) {
        if let t = lenDrag {
            let x = convert(event.locationInWindow, from: nil).x
            let n = max(1, min(16, Int(((x - Self.nameW) / cellW).rounded())))
            if n != p.trackLen(t) { p.setTrackLen(t, n); p.commit() }
            return
        }
        guard let v = paint, let h = hit(convert(event.locationInWindow, from: nil)) else { return }
        let (t, s) = h
        guard s >= 0, !painted.contains(t * 16 + s) else { return }
        painted.insert(t * 16 + s)
        if p.stepValue(p.editPattern, t, s) != v { p.setStep(p.editPattern, t, s, v); p.commit() }
    }
    override func mouseUp(with event: NSEvent) { paint = nil; painted.removeAll(); lenDrag = nil }
}
