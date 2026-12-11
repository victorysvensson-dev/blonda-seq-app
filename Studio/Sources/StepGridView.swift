import AppKit

/// Trumstegen för ett mönster: ett spår per rad, 16 steg. Klick: av → på → accent → av (som SEQ.3).
/// Dra över flera steg: de får samma värde som det första. Klick på namnet: provlyssna.
final class StepGridView: NSView {
    static let headH: CGFloat = 14
    /// Kompakt som SEQ.3:s pattern-kort. `melodic`: synthspårens rader (synths-kortet), där en tänd ruta är en ton som börjar på steget; klick väljer spåret för pianorullen.
    var nameW: CGFloat = 96, rowH: CGFloat = 26
    var melodic = false
    private var rows: [Int] { melodic ? p.visibleTracks.filter { Tracks.isMel($0) } : p.visibleDrums }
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

    override var intrinsicContentSize: NSSize { NSSize(width: NSView.noIntrinsicMetric, height: Self.headH + CGFloat(rows.count) * rowH + 10) }

    private var cellW: CGFloat { (bounds.width - nameW - 10) / 16 }
    private func cellRect(_ r: Int, _ s: Int) -> NSRect {
        let w = cellW, gap: CGFloat = 4
        return NSRect(x: nameW + CGFloat(s) * w + gap / 2 + (s >= 8 ? 0 : 0), y: Self.headH + 4 + CGFloat(r) * rowH + 3, width: w - gap, height: rowH - 6)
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

    /// Ett steg som SEQ.3:s prickruta: 4×4 prickar, tända i spårets färg (accent: alla och en ljus kant).
    static func drawPad(_ rr: NSRect, color: NSColor, value v: Int, vel: Double, playing: Bool, dim: Bool) {
        Theme.cell.setFill(); NSBezierPath(roundedRect: rr, xRadius: 4, yRadius: 4).fill()
        let n = 4, gap = min(rr.width, rr.height) * 0.62 / CGFloat(n - 1), rad = max(1.2, min(rr.width, rr.height) * 0.07)
        let x0 = rr.midX - gap * CGFloat(n - 1) / 2, y0 = rr.midY - gap * CGFloat(n - 1) / 2
        let lit = v == 0 ? 0 : (v == 2 ? n * n : max(4, Int((Double(n * n) * max(0.3, vel)).rounded())))
        for j in 0..<n { for i in 0..<n {
            let k = j * n + i, on = k >= n * n - lit   // fylls nerifrån som en mätare
            (on ? color.withAlphaComponent(dim ? 0.35 : (v == 2 ? 1 : 0.85)) : Theme.cellDot).setFill()
            NSBezierPath(ovalIn: NSRect(x: x0 + CGFloat(i) * gap - rad, y: y0 + CGFloat(j) * gap - rad, width: rad * 2, height: rad * 2)).fill()
        } }
        if v == 2 { let b = NSBezierPath(roundedRect: rr.insetBy(dx: 0.75, dy: 0.75), xRadius: 4, yRadius: 4); b.lineWidth = 1.5; Theme.text.setStroke(); b.stroke() }
        if playing { Theme.text.withAlphaComponent(v > 0 ? 0.28 : 0.08).setFill(); NSBezierPath(roundedRect: rr, xRadius: 4, yRadius: 4).fill() }
    }

    override func draw(_ dirtyRect: NSRect) {
        Theme.card.setFill(); dirtyRect.fill()
        let pat = p.editPattern
        // stegnummer överst (som SEQ.3: 1 … 16, slag 1/5/9/13 ljusare)
        for s in 0..<16 where Self.headH > 0 {
            let r = cellRect(0, s)
            Theme.draw("\(s + 1)", at: NSPoint(x: r.midX, y: 2), font: Theme.mono(8.5), color: s % 4 == 0 ? Theme.text : Theme.faint, center: true)
        }
        for (r, t) in rows.enumerated() {
            let y = Self.headH + 4 + CGFloat(r) * rowH
            let sel = t == p.editTrack, col = Theme.track(t)
            // fyra prickar (spårets mätare) och namnet i gemener, som SEQ.3
            let m = PlayClock.shared.meters[t]
            for i in 0..<4 { (Double(i) < m * 6 ? col : Theme.cellDot).setFill(); NSBezierPath(ovalIn: NSRect(x: 12 + CGFloat(i) * 5, y: y + rowH / 2 - 2, width: 3.5, height: 3.5)).fill() }
            Theme.draw(Tracks.ids[t], at: NSPoint(x: 38, y: y + rowH / 2 - 8), font: Theme.mono(10.5, medium: sel), color: sel ? col : Theme.text, maxWidth: nameW - 46)
            if p.isMuted(t) { Theme.draw("m", at: NSPoint(x: nameW - 16, y: y + rowH / 2 - 8), font: Theme.mono(10, medium: true), color: Theme.red) }
            let starts = melodic ? Set(p.notes(pat, t).map { Int(floor($0.s)) % 16 }) : []
            for s in 0..<16 {
                let rr = cellRect(r, s)
                let v = melodic ? (starts.contains(s) ? 1 : 0) : p.stepValue(pat, t, s)
                let c: [String: Any] = melodic ? [:] : p.cell(pat, t, s)
                let vel = num(c["vel"], -1) >= 0 ? num(c["vel"], 0.8) : (v == 2 ? 1 : 0.8)
                Self.drawPad(rr, color: col, value: v, vel: vel, playing: s == playCol, dim: !melodic && s >= p.trackLen(t))
                if v > 0, num(c["r"], 1) > 1 { Theme.draw("\(Int(num(c["r"], 1)))×", at: NSPoint(x: rr.maxX - 9, y: rr.minY + 1), font: Theme.mono(8, medium: true), color: Theme.text, center: true) }
                if v > 0, num(c["p"], 1) < 1 { Theme.text.withAlphaComponent(0.7).setFill(); NSRect(x: rr.minX + 3, y: rr.maxY - 3, width: (rr.width - 6) * CGFloat(num(c["p"], 1)), height: 1.5).fill() }
            }
            if melodic { continue }
            let L = p.trackLen(t), hx = nameW + CGFloat(L) * cellW - 1
            col.withAlphaComponent(L < 16 ? 0.9 : 0.25).setFill()
            NSBezierPath(roundedRect: NSRect(x: hx - 1.5, y: y + 6, width: 3, height: rowH - 12), xRadius: 1.5, yRadius: 1.5).fill()
        }
    }

    private func hit(_ pt: NSPoint) -> (Int, Int)? {
        let r = Int(floor((pt.y - Self.headH - 4) / rowH))
        let drums = rows
        guard r >= 0, r < drums.count else { return nil }
        if pt.x < nameW { return (drums[r], -1) }
        let s = Int(floor((pt.x - nameW) / cellW))
        return s >= 0 && s < 16 ? (drums[r], s) : nil
    }

    override func rightMouseDown(with event: NSEvent) { openInspector(event) }
    /// Steg-inspektören (SEQ.3 134) i en popover vid steget.
    private func openInspector(_ event: NSEvent) {
        if melodic { return }
        let pt = convert(event.locationInWindow, from: nil)
        guard let h = hit(pt), h.1 >= 0 else { return }
        let (t, s) = h
        p.editTrack = t
        if p.stepValue(p.editPattern, t, s) == 0 { p.checkpoint(); p.setStep(p.editPattern, t, s, 1); p.commit() }   // som SEQ.3: ett tomt steg slås på
        let vc = NSViewController(); vc.view = StepInspectorView(pattern: p.editPattern, track: t, step: s)
        let pop = NSPopover(); pop.contentViewController = vc; pop.behavior = .transient; pop.appearance = NSAppearance(named: .darkAqua)
        if let row = rows.firstIndex(of: t) { pop.show(relativeTo: cellRect(row, s), of: self, preferredEdge: .maxY) }
    }
    private var lenDrag: Int?
    override func mouseDown(with event: NSEvent) {
        if event.modifierFlags.contains(.control) { openInspector(event); return }
        let pt = convert(event.locationInWindow, from: nil)
        // spårets längd: dra strecket efter sista steget (polymeter)
        let r = Int(floor((pt.y - Self.headH - 4) / rowH)), drums = rows
        if !melodic, r >= 0, r < drums.count {
            let t = drums[r], hx = nameW + CGFloat(p.trackLen(t)) * cellW - 1
            if abs(pt.x - hx) < 5 { p.checkpoint(); lenDrag = t; return }
        }
        guard let h = hit(pt) else { return }
        let (t, s) = h
        p.editTrack = t
        if melodic { return }   // synths-kortet: väljer bara spåret, tonerna ritas i pianorullen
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
            let n = max(1, min(16, Int(((x - nameW) / cellW).rounded())))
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
