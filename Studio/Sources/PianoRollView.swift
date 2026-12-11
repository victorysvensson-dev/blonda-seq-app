import AppKit

/// Pianorulle för ett melodispår i ett mönster (16 steg = 1 takt).
/// Dubbelklick eller cmd-klick: ny ton. Dra: flytta (alt-dra = kopiera). Dra högra kanten: längd.
/// Shift-klick: välj flera; dra i tom yta: markera med ruta. Delete: ta bort. Pilar: flytta/transponera (shift = oktav).
/// cmd-C / cmd-V / cmd-D / cmd-A: kopiera, klistra in, duplicera, välj alla. ctrl under drag: fint raster (1/4 steg).
final class PianoRollView: NSView {
    static let keyW: CGFloat = 52, rowH: CGFloat = 14
    private static var clipboard: [RollNote] = []

    private var p: StudioProject { StudioProject.current }
    private var notes: [RollNote] = []
    private var sel = Set<Int>()
    private var lastLen = 1.0
    private var track: Int { p.rollTrack }
    private var pat: Int { p.editPattern }

    private enum Drag { case none, move(orig: [Int: RollNote], start: NSPoint), resize(orig: [Int: RollNote], start: NSPoint), band(start: NSPoint, base: Set<Int>) }
    private var drag = Drag.none
    private var band: NSRect?
    private var checkpointed = false
    private let playhead = NSView()

    override var isFlipped: Bool { true }
    override var acceptsFirstResponder: Bool { true }

    override init(frame: NSRect) {
        super.init(frame: frame)
        playhead.wantsLayer = true
        playhead.layer?.backgroundColor = Theme.accent.cgColor
        playhead.isHidden = true
        addSubview(playhead)
        NotificationCenter.default.addObserver(self, selector: #selector(reload), name: StudioProject.changed, object: nil)
        NotificationCenter.default.addObserver(self, selector: #selector(selectionMoved), name: StudioProject.selectionChanged, object: nil)
        NotificationCenter.default.addObserver(self, selector: #selector(tick), name: PlayClock.tick, object: nil)
        reload()
    }
    required init?(coder: NSCoder) { fatalError() }

    private var lastKey = ""
    @objc private func selectionMoved() {
        let k = "\(pat):\(track)"
        if k != lastKey { sel.removeAll(); lastKey = k }
        reload()
    }
    @objc func reload() {
        if case .none = drag { notes = p.notes(pat, track) }
        sel = sel.filter { $0 < notes.count }
        needsDisplay = true
    }

    /// Visar tonerna mitt i bild (anropas när ett nytt spår öppnas).
    func scrollToNotes() {
        let ns = notes.map(\.n)
        let mid = ns.isEmpty ? (track == 6 ? 45 : 60) : (ns.min()! + ns.max()!) / 2
        guard let sv = enclosingScrollView else { return }
        let y = rowY(mid) - sv.contentSize.height / 2
        scroll(NSPoint(x: 0, y: max(0, min(y, bounds.height - sv.contentSize.height))))
    }

    // geometri
    private var stepW: CGFloat { (bounds.width - Self.keyW - 6) / 16 }
    private func stepX(_ s: Double) -> CGFloat { Self.keyW + CGFloat(s) * stepW }
    private func rowY(_ n: Int) -> CGFloat { CGFloat(127 - n) * Self.rowH }
    private func noteRect(_ n: RollNote) -> NSRect { NSRect(x: stepX(n.s) + 0.5, y: rowY(n.n) + 1, width: max(4, CGFloat(n.l) * stepW - 1), height: Self.rowH - 2) }
    private func pitchAt(_ y: CGFloat) -> Int { max(0, min(127, 127 - Int(floor(y / Self.rowH)))) }
    private func stepAt(_ x: CGFloat) -> Double { Double((x - Self.keyW) / stepW) }
    private static let black: Set<Int> = [1, 3, 6, 8, 10]
    private static let names = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"]

    override func setFrameSize(_ newSize: NSSize) { super.setFrameSize(NSSize(width: newSize.width, height: 128 * Self.rowH)) }

    override func draw(_ dirtyRect: NSRect) {
        Theme.card.setFill(); dirtyRect.fill()
        let lo = max(0, pitchAt(dirtyRect.maxY) - 1), hi = min(127, pitchAt(dirtyRect.minY) + 1)
        let c = Theme.track(track)   // spårets färg som i SEQ.3
        for n in lo...hi {
            let y = rowY(n)
            if Self.black.contains(n % 12) { NSColor(white: 1, alpha: 0.025).setFill(); NSRect(x: Self.keyW, y: y, width: bounds.width - Self.keyW, height: Self.rowH).fill() }
            (n % 12 == 0 ? Theme.lineStrong : Theme.line).setFill(); NSRect(x: Self.keyW, y: y + Self.rowH - 0.5, width: bounds.width, height: 0.5).fill()
        }
        for s in 0...16 {
            let x = stepX(Double(s))
            (s % 4 == 0 ? Theme.lineStrong : Theme.line).setFill(); NSRect(x: x, y: dirtyRect.minY, width: s % 4 == 0 ? 1 : 0.5, height: dirtyRect.height).fill()
        }
        // toner
        for (i, n) in notes.enumerated() {
            let r = noteRect(n)
            guard r.intersects(dirtyRect) else { continue }
            let on = sel.contains(i)
            c.withAlphaComponent(0.35 + 0.65 * n.v).setFill()
            NSBezierPath(roundedRect: r, xRadius: 3, yRadius: 3).fill()
            if on { Theme.text.setStroke(); let b = NSBezierPath(roundedRect: r.insetBy(dx: 0.5, dy: 0.5), xRadius: 3, yRadius: 3); b.lineWidth = 1.5; b.stroke() }
            Theme.bg.withAlphaComponent(0.55).setFill(); NSRect(x: r.maxX - 3, y: r.minY + 3, width: 1, height: r.height - 6).fill()
        }
        if let b = band { Theme.accent.withAlphaComponent(0.12).setFill(); b.fill(); Theme.accent.setStroke(); NSBezierPath(rect: b).stroke() }
        // klaviatur
        for n in lo...hi {
            let y = rowY(n), black = Self.black.contains(n % 12)
            (black ? NSColor(white: 0.13, alpha: 1) : NSColor(white: 0.82, alpha: 1)).setFill()
            NSRect(x: 0, y: y, width: Self.keyW - 1, height: Self.rowH - 0.5).fill()
            if n % 12 == 0 { Theme.draw("\(Self.names[0])\(n / 12 - 1)", at: NSPoint(x: Self.keyW - 26, y: y + 1), font: Theme.mono(9), color: NSColor(white: 0.2, alpha: 1)) }
        }
        Theme.line.setFill(); NSRect(x: Self.keyW - 1, y: dirtyRect.minY, width: 1, height: dirtyRect.height).fill()
    }

    @objc private func tick() {
        let c = PlayClock.shared
        var show = false
        if c.playing, c.stepF >= 0 {
            let playingPat: Int
            if p.arrOn, c.bar >= 0 {
                var acc = 0, idx = -1
                for (i, s) in p.sections.enumerated() { acc += s.bars; if c.bar < acc { idx = i; break } }
                playingPat = idx >= 0 ? p.sections[idx].p : -1
            } else { playingPat = p.pattern }
            show = playingPat == pat
        }
        playhead.isHidden = !show
        if show {
            let vr = visibleRect
            playhead.frame = NSRect(x: round(stepX(c.stepF) * 2) / 2 - 0.75, y: vr.minY, width: 1.5, height: vr.height)
        }
    }

    // MARK: redigering
    private func write() {
        if !checkpointed { p.checkpoint(); checkpointed = true }
        p.setNotes(pat, track, notes)
        p.commit()
    }
    private func audition(_ n: Int, _ v: Double = 0.8) {
        let e = StudioEngine.shared(), t = track
        e.noteOn(track: t, note: n, velocity: Float(v))
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.22) { e.noteOff(track: t, note: n) }
    }
    private func noteIndex(at pt: NSPoint) -> Int? {
        for i in notes.indices.reversed() where noteRect(notes[i]).insetBy(dx: -1, dy: 0).contains(pt) { return i }
        return nil
    }
    private func snap(_ v: Double, _ fine: Bool) -> Double { let g = fine ? 0.25 : 1.0; return (v / g).rounded(.down) * g }
    private func snapRound(_ v: Double, _ fine: Bool) -> Double { let g = fine ? 0.25 : 1.0; return (v / g).rounded() * g }

    override func mouseDown(with event: NSEvent) {
        window?.makeFirstResponder(self)
        checkpointed = false
        guard Tracks.isMel(track) else { return }
        let pt = convert(event.locationInWindow, from: nil)
        let fine = event.modifierFlags.contains(.control)
        if pt.x < Self.keyW { audition(pitchAt(pt.y)); return }
        if let i = noteIndex(at: pt) {
            if event.modifierFlags.contains(.shift) { if sel.contains(i) { sel.remove(i) } else { sel.insert(i) }; needsDisplay = true; return }
            if !sel.contains(i) { sel = [i] }
            if event.clickCount == 2 && !event.modifierFlags.contains(.command) {   // dubbelklick på en ton tar bort den
                notes.remove(at: i); sel.removeAll(); write(); return
            }
            if event.modifierFlags.contains(.option) {   // alt-dra: kopiera de valda och dra kopiorna
                var copies: [Int] = []
                for j in sel.sorted() { var c = notes[j]; c.raw.removeValue(forKey: "id"); c.raw.removeValue(forKey: "g"); notes.append(c); copies.append(notes.count - 1) }
                sel = Set(copies); write()
            }
            let orig = Dictionary(uniqueKeysWithValues: sel.map { ($0, notes[$0]) })
            let hitIdx = sel.contains(i) ? i : (sel.first ?? i)
            let hr = noteRect(notes[hitIdx])
            drag = pt.x > hr.maxX - 7 && hr.width > 10 ? .resize(orig: orig, start: pt) : .move(orig: orig, start: pt)
            audition(notes[hitIdx].n, notes[hitIdx].v)
            needsDisplay = true
            return
        }
        if event.modifierFlags.contains(.command) || event.clickCount == 2 {   // ny ton
            let s = max(0, min(15.75, snap(stepAt(pt.x), fine)))
            let n = RollNote(s: s, l: min(lastLen, 16 - s), n: pitchAt(pt.y), v: 0.8)
            notes.append(n); sel = [notes.count - 1]
            write()
            audition(n.n)
            drag = .move(orig: [notes.count - 1: n], start: pt)
            return
        }
        drag = .band(start: pt, base: event.modifierFlags.contains(.shift) ? sel : [])
        if !event.modifierFlags.contains(.shift) { sel.removeAll() }
        needsDisplay = true
    }

    override func mouseDragged(with event: NSEvent) {
        let pt = convert(event.locationInWindow, from: nil)
        let fine = event.modifierFlags.contains(.control)
        _ = autoscroll(with: event)
        switch drag {
        case .move(let orig, let start):
            let ds = snapRound(Double((pt.x - start.x) / stepW), fine)
            let dn = Int(((start.y - pt.y) / Self.rowH).rounded())
            let minS = orig.values.map(\.s).min() ?? 0, maxE = orig.values.map(\.end).max() ?? 0
            let dsC = max(-minS, min(16 - maxE, ds))
            let minN = orig.values.map(\.n).min() ?? 0, maxN = orig.values.map(\.n).max() ?? 127
            let dnC = max(-minN, min(127 - maxN, dn))
            var changed = false
            for (i, o) in orig where i < notes.count {
                var n = o; n.s = o.s + dsC; n.n = o.n + dnC
                if n != notes[i] { notes[i] = n; changed = true }
            }
            if changed {
                if let f = orig.keys.first, dnC != 0, notes[f].n != lastHeard { lastHeard = notes[f].n; audition(notes[f].n, notes[f].v) }
                write()
            }
        case .resize(let orig, let start):
            let dl = snapRound(Double((pt.x - start.x) / stepW), fine)
            var changed = false
            for (i, o) in orig where i < notes.count {
                var n = o; n.l = max(fine ? 0.25 : 1, min(16 - o.s, o.l + dl))
                if n != notes[i] { notes[i] = n; changed = true; lastLen = n.l }
            }
            if changed { write() }
        case .band(let start, let base):
            let r = NSRect(x: min(start.x, pt.x), y: min(start.y, pt.y), width: abs(pt.x - start.x), height: abs(pt.y - start.y))
            band = r
            sel = base.union(notes.indices.filter { noteRect(notes[$0]).intersects(r) })
            needsDisplay = true
        case .none: break
        }
    }
    private var lastHeard = -1

    override func mouseUp(with event: NSEvent) {
        if case .move(let orig, _) = drag, orig.count == 1, let i = orig.keys.first, i < notes.count { lastLen = notes[i].l }
        drag = .none; band = nil; lastHeard = -1
        needsDisplay = true
        reload()
    }

    override func keyDown(with event: NSEvent) {
        checkpointed = false
        let shift = event.modifierFlags.contains(.shift)
        switch event.keyCode {
        case 51, 117: delete(nil)                                   // backsteg, delete
        case 126: transpose(shift ? 12 : 1)                         // upp
        case 125: transpose(shift ? -12 : -1)                       // ned
        case 123: shiftTime(shift ? -4 : -1)                        // vänster
        case 124: shiftTime(shift ? 4 : 1)                          // höger
        default: super.keyDown(with: event)
        }
    }
    private func transpose(_ d: Int) {
        guard !sel.isEmpty else { return }
        let lo = sel.map { notes[$0].n }.min()!, hi = sel.map { notes[$0].n }.max()!
        guard lo + d >= 0, hi + d <= 127 else { return }
        for i in sel { notes[i].n += d }
        write()
        if let f = sel.first { audition(notes[f].n) }
    }
    private func shiftTime(_ d: Double) {
        guard !sel.isEmpty else { return }
        let lo = sel.map { notes[$0].s }.min()!, hi = sel.map { notes[$0].end }.max()!
        guard lo + d >= 0, hi + d <= 16 else { return }
        for i in sel { notes[i].s += d }
        write()
    }

    @objc func delete(_ sender: Any?) {
        guard !sel.isEmpty else { return }
        checkpointed = false
        notes = notes.enumerated().filter { !sel.contains($0.offset) }.map(\.element)
        sel.removeAll(); write()
    }
    @objc override func selectAll(_ sender: Any?) { sel = Set(notes.indices); needsDisplay = true }
    @objc func copy(_ sender: Any?) {
        Self.clipboard = sel.sorted().map { var n = notes[$0]; n.raw.removeValue(forKey: "id"); n.raw.removeValue(forKey: "g"); return n }
    }
    @objc func cut(_ sender: Any?) { copy(sender); delete(sender) }
    /// Klistrar in på samma plats i takten (så går det att föra över toner mellan mönster och spår).
    @objc func paste(_ sender: Any?) {
        guard Tracks.isMel(track), !Self.clipboard.isEmpty else { return }
        checkpointed = false
        let start = notes.count
        notes.append(contentsOf: Self.clipboard)
        sel = Set(start..<notes.count); write()
    }
    /// Lägger en kopia av de valda direkt efter dem.
    @objc func duplicate(_ sender: Any?) {
        guard !sel.isEmpty else { return }
        checkpointed = false
        let lo = sel.map { notes[$0].s }.min()!, hi = sel.map { notes[$0].end }.max()!
        let len = max(1, (hi - lo).rounded(.up))
        guard hi + len <= 16.0001 else { NSSound.beep(); return }
        let start = notes.count
        for i in sel.sorted() { var n = notes[i]; n.s += len; n.raw.removeValue(forKey: "id"); n.raw.removeValue(forKey: "g"); notes.append(n) }
        sel = Set(start..<notes.count); write()
    }

    @objc func validateMenuItem(_ item: NSMenuItem) -> Bool {
        switch item.action {
        case #selector(copy(_:)), #selector(cut(_:)), #selector(delete(_:)), #selector(duplicate(_:)): return !sel.isEmpty
        case #selector(paste(_:)): return !Self.clipboard.isEmpty && Tracks.isMel(track)
        default: return true
        }
    }
}
