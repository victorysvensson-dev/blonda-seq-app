import AppKit

/// Arrangemanget som i Logic: spår uppifrån och ned, delar (sektioner) från vänster till höger.
/// Varje ruta = ett spårs mönster i den delen (en MIDI-region). Klick väljer regionen och öppnar den i redigeraren
/// under; alt-klick tystar/startar spåret i den delen; dra delens högra kant för att ändra längden.
/// Linjalen: klick sätter var uppspelningen börjar. Spårhuvudet till vänster: M (tysta) och S (solo).
final class ArrangementView: NSView {
    static let headerW: CGFloat = 170, rulerH: CGFloat = 22, secH: CGFloat = 24, rowH: CGFloat = 30, energyH: CGFloat = 46
    static var topH: CGFloat { rulerH + secH + energyH }
    var barW: CGFloat = 36 { didSet { updateSize(); needsDisplay = true } }

    private var p: StudioProject { StudioProject.current }
    private let playhead = NSView()
    private enum Drag { case none, resize(Int, Int, CGFloat), ruler }
    private var drag = Drag.none

    override var isFlipped: Bool { true }
    override var acceptsFirstResponder: Bool { true }

    override init(frame: NSRect) {
        super.init(frame: frame)
        playhead.wantsLayer = true
        playhead.layer?.backgroundColor = Theme.accent.cgColor
        playhead.isHidden = true
        addSubview(playhead)
        NotificationCenter.default.addObserver(self, selector: #selector(changed), name: StudioProject.changed, object: nil)
        NotificationCenter.default.addObserver(self, selector: #selector(changed), name: StudioProject.selectionChanged, object: nil)
        NotificationCenter.default.addObserver(self, selector: #selector(tick), name: PlayClock.tick, object: nil)
    }
    required init?(coder: NSCoder) { fatalError() }

    @objc private func changed() { updateSize(); needsDisplay = true; window?.invalidateCursorRects(for: self) }

    func updateSize() {
        let bars = max(p.totalBars, 8)
        let w = Self.headerW + CGFloat(bars) * barW + 240
        let h = Self.topH + CGFloat(p.visibleTracks.count) * Self.rowH + 40
        let sv = enclosingScrollView?.contentSize ?? .zero
        let size = NSSize(width: max(w, sv.width), height: max(h, sv.height))
        if frame.size != size { setFrameSize(size) }
    }

    @objc private func tick() {
        let vr = visibleRect
        CATransaction.begin(); CATransaction.setDisableActions(true)
        if p.arrOn, let pos = PlayClock.shared.arrPosition {
            let x = Self.headerW + CGFloat(pos) * barW
            playhead.isHidden = x < vr.minX + Self.headerW || x > vr.maxX
            playhead.frame = NSRect(x: round(x * 2) / 2 - 0.75, y: vr.minY, width: 1.5, height: vr.height)
        } else {
            playhead.isHidden = true
        }
        CATransaction.commit()
    }

    private func barX(_ bar: Double) -> CGFloat { Self.headerW + CGFloat(bar) * barW }
    private func sectionRect(_ i: Int, top: CGFloat) -> NSRect {
        let s = p.sections
        return NSRect(x: barX(Double(p.sectionStart(i))), y: top, width: CGFloat(s[i].bars) * barW, height: Self.secH)
    }

    override func draw(_ dirtyRect: NSRect) {
        let vr = visibleRect
        Theme.card.setFill(); dirtyRect.fill()
        let secs = p.sections
        let tracks = p.visibleTracks
        let top = vr.minY + Self.topH   // första spårraden (spåren rullar under linjalen)
        let gridTop = Self.topH
        let total = p.totalBars

        // spårrader
        for (r, t) in tracks.enumerated() {
            let y = gridTop + CGFloat(r) * Self.rowH
            if y + Self.rowH < vr.minY + gridTop - Self.rowH || y > vr.maxY { continue }
            (r % 2 == 0 ? Theme.bg : NSColor(white: 1, alpha: 0.012)).setFill()
            NSRect(x: vr.minX, y: y, width: vr.width, height: Self.rowH).fill()
            // regioner
            for (i, s) in secs.enumerated() {
                let x = barX(Double(p.sectionStart(i))), w = CGFloat(s.bars) * barW
                if x > vr.maxX || x + w < vr.minX + Self.headerW { continue }
                let rr = NSRect(x: x + 1.5, y: y + 2, width: w - 3, height: Self.rowH - 4)
                drawRegion(rr, section: s, track: t, selected: i == p.selectedSection && t == p.editTrack)
            }
            Theme.line.setFill(); NSRect(x: vr.minX, y: y + Self.rowH - 0.5, width: vr.width, height: 0.5).fill()
        }
        // taktlinjer
        if total > 0 {
            for b in 0...max(total, 8) {
                let x = barX(Double(b))
                if x < vr.minX + Self.headerW || x > vr.maxX { continue }
                (b % 4 == 0 ? Theme.lineStrong : Theme.line).setFill()
                NSRect(x: x, y: top, width: 0.5, height: vr.maxY - top).fill()
            }
        }
        if secs.isEmpty {
            Theme.draw("No arrangement yet – press + SECTION to add the first part (uses pattern A).",
                       at: NSPoint(x: vr.minX + Self.headerW + 20, y: top + 20), font: Theme.mono(12), color: Theme.dim)
        }

        // linjal + delar (fast överst)
        Theme.panel.setFill(); NSRect(x: vr.minX, y: vr.minY, width: vr.width, height: Self.topH).fill()
        for b in 0..<max(total, 8) {
            let x = barX(Double(b))
            if x < vr.minX + Self.headerW - barW || x > vr.maxX { continue }
            Theme.lineStrong.setFill(); NSRect(x: x, y: vr.minY + Self.rulerH - 7, width: 0.5, height: 7).fill()
            if b % (barW < 24 ? 4 : 1) == 0 { Theme.draw("\(b + 1)", at: NSPoint(x: x + 3, y: vr.minY + 4), font: Theme.mono(10), color: b < total ? Theme.dim : Theme.faint) }
        }
        if total > 0 {   // startpunkt
            let sx = barX(Double(min(p.arrStart, total - 1)))
            Theme.accent.setFill()
            let tri = NSBezierPath(); tri.move(to: NSPoint(x: sx, y: vr.minY + Self.rulerH - 9)); tri.line(to: NSPoint(x: sx + 9, y: vr.minY + Self.rulerH - 9)); tri.line(to: NSPoint(x: sx, y: vr.minY + Self.rulerH)); tri.close(); tri.fill()
        }
        for (i, s) in secs.enumerated() {
            let r = sectionRect(i, top: vr.minY + Self.rulerH).insetBy(dx: 1.5, dy: 2)
            let c = Theme.patternColor(s.p), sel = i == p.selectedSection
            c.withAlphaComponent(sel ? 0.9 : 0.28).setFill(); NSBezierPath(roundedRect: r, xRadius: 4, yRadius: 4).fill()
            let label = "\(Theme.patternLetters[s.p])  \(s.name.uppercased())"
            Theme.draw(label, at: NSPoint(x: r.minX + 6, y: r.minY + 3), font: Theme.mono(10.5, medium: true), color: sel ? Theme.bg : c, maxWidth: r.width - 12)
            (sel ? Theme.bg : c).withAlphaComponent(0.5).setFill(); NSRect(x: r.maxX - 4, y: r.minY + 5, width: 1.5, height: r.height - 10).fill()   // grepp för längden
        }
        drawEnergy(vr)
        Theme.line.setFill(); NSRect(x: vr.minX, y: vr.minY + Self.topH - 1, width: vr.width, height: 1).fill()

        // spårhuvuden (fast till vänster)
        Theme.panel.setFill(); NSRect(x: vr.minX, y: vr.minY, width: Self.headerW, height: vr.height).fill()
        for (r, t) in tracks.enumerated() {
            let y = gridTop + CGFloat(r) * Self.rowH
            if y + Self.rowH < vr.minY || y > vr.maxY { continue }
            let sel = t == p.editTrack
            if sel { Theme.panel2.setFill(); NSRect(x: vr.minX, y: y, width: Self.headerW, height: Self.rowH).fill() }
            let tc = Theme.track(t), m = PlayClock.shared.meters[t]
            for i in 0..<4 { (Double(i) < m * 6 ? tc : Theme.cellDot).setFill(); NSBezierPath(ovalIn: NSRect(x: vr.minX + 12 + CGFloat(i) * 5, y: y + Self.rowH / 2 - 2, width: 3.5, height: 3.5)).fill() }
            Theme.draw(Tracks.ids[t], at: NSPoint(x: vr.minX + 38, y: y + 8), font: Theme.mono(11.5, medium: sel), color: sel ? tc : Theme.text, maxWidth: 72)
            drawMS(header: vr.minX, y: y, t: t)
            Theme.line.setFill(); NSRect(x: vr.minX, y: y + Self.rowH - 0.5, width: Self.headerW, height: 0.5).fill()
        }
        Theme.panel.setFill(); NSRect(x: vr.minX, y: vr.minY, width: Self.headerW, height: Self.topH).fill()
        Theme.draw("arrangement", at: NSPoint(x: vr.minX + 12, y: vr.minY + 15), font: Theme.mono(10), color: Theme.faint)
        Theme.draw("energy", at: NSPoint(x: vr.minX + 12, y: vr.minY + Self.rulerH + Self.secH + 15), font: Theme.mono(11), color: Theme.dim)
        Theme.line.setFill(); NSRect(x: vr.minX + Self.headerW - 1, y: vr.minY, width: 1, height: vr.height).fill()
    }

    /// Energin i en del: hur stor del av de synliga spåren som spelar något där (inte tystade, har toner/steg).
    private func energy(_ s: Section) -> Double {
        let tr = p.visibleTracks
        guard !tr.isEmpty else { return 0 }
        var on = 0.0
        for t in tr where !p.isMuted(t) && !s.isMuted(t) {
            let has = Tracks.isMel(t) ? !p.notes(s.p, t).isEmpty : (0..<16).contains { p.stepValue(s.p, t, $0) > 0 }
            if has { on += Tracks.isMel(t) ? 1.2 : 1 }
        }
        let full = tr.reduce(0.0) { $0 + (Tracks.isMel($1) ? 1.2 : 1) }
        return min(1, on / max(1, full))
    }
    /// Energikurvan (FLÖDE-planen) i Slate + Ash-stil: ett prickrutnät och en kurva av små fyrkanter, en per taktfjärdedel.
    /// Lila när energin stiger, rosa när den sjunker, vit där den står still. Följer delarna och vilka spår som spelar.
    private func drawEnergy(_ vr: NSRect) {
        let top = vr.minY + Self.rulerH + Self.secH, h = Self.energyH
        Theme.bg.setFill(); NSRect(x: vr.minX, y: top, width: vr.width, height: h).fill()
        let secs = p.sections
        let lilac = NSColor(srgbRed: 0.69, green: 0.63, blue: 1, alpha: 1)
        // prickrutnät
        NSColor(white: 1, alpha: 0.09).setFill()
        let step = max(6, barW / 4)
        var gx = Self.headerW
        while gx < vr.maxX { if gx >= vr.minX + Self.headerW - 1 { for gy in stride(from: top + 6, through: top + h - 6, by: 8) { NSRect(x: gx - 0.75, y: gy - 0.75, width: 1.5, height: 1.5).fill() } }; gx += step }
        guard !secs.isEmpty else { return }
        // energi per del → mjuk kurva mellan delarnas mitt
        var pts: [(Double, Double)] = []   // (takt, energi)
        var acc = 0
        for s in secs { pts.append((Double(acc) + Double(s.bars) / 2, energy(s))); acc += s.bars }
        let total = Double(acc)
        func value(_ b: Double) -> Double {
            if b <= pts[0].0 { return pts[0].1 }
            if b >= pts[pts.count - 1].0 { return pts[pts.count - 1].1 }
            for i in 1..<pts.count where b <= pts[i].0 {
                let a = pts[i - 1], z = pts[i], t = (b - a.0) / max(1e-6, z.0 - a.0), sm = t * t * (3 - 2 * t)
                return a.1 + (z.1 - a.1) * sm
            }
            return pts[pts.count - 1].1
        }
        var b = 0.0
        while b < total {
            let x = barX(b)
            if x >= vr.minX + Self.headerW && x <= vr.maxX {
                let v = value(b + 0.125), d = value(b + 0.375) - value(b - 0.125)
                let y = top + h - 7 - CGFloat(v) * (h - 14)
                (d > 0.004 ? lilac : d < -0.004 ? Theme.pink : NSColor(white: 0.92, alpha: 1)).setFill()
                NSRect(x: x - 1.75, y: y - 1.75, width: 3.5, height: 3.5).fill()
            }
            b += 0.25
        }
    }

    private func msRects(header: CGFloat, y: CGFloat) -> (NSRect, NSRect) {
        let m = NSRect(x: header + Self.headerW - 56, y: y + 6, width: 20, height: Self.rowH - 12)
        return (m, m.offsetBy(dx: 24, dy: 0))
    }
    private func drawMS(header: CGFloat, y: CGFloat, t: Int) {
        let (m, s) = msRects(header: header, y: y)
        let mOn = p.isMuted(t), sOn = p.isSolo(t)
        (mOn ? Theme.red : Theme.panel2).setFill(); NSBezierPath(roundedRect: m, xRadius: 3, yRadius: 3).fill()
        Theme.draw("m", at: NSPoint(x: m.midX, y: m.minY + 1), font: Theme.mono(10, medium: true), color: mOn ? Theme.bg : Theme.dim, center: true)
        (sOn ? Theme.accent : Theme.panel2).setFill(); NSBezierPath(roundedRect: s, xRadius: 3, yRadius: 3).fill()
        Theme.draw("s", at: NSPoint(x: s.midX, y: s.minY + 1), font: Theme.mono(10, medium: true), color: sOn ? Theme.bg : Theme.dim, center: true)
    }

    private func drawRegion(_ r: NSRect, section s: Section, track t: Int, selected: Bool) {
        let c = Theme.track(t)   // klipp i spårets färg, som SEQ.3:s klipp
        let off = s.isMuted(t)
        let path = NSBezierPath(roundedRect: r, xRadius: 4, yRadius: 4)
        if off {
            Theme.line.setStroke(); path.lineWidth = 1; path.stroke()
            return
        }
        c.withAlphaComponent(selected ? 0.42 : 0.2).setFill(); path.fill()
        // mönstrets bokstav i ruta (som SEQ.3:s A/B/C/D-märken)
        if r.width > 22 && r.height > 18 {
            let tag = NSRect(x: r.minX + 4, y: r.minY + 4, width: 12, height: 12)
            Theme.patternColor(s.p).setFill(); NSBezierPath(roundedRect: tag, xRadius: 2, yRadius: 2).fill()
            Theme.draw(Theme.patternLetters[s.p], at: NSPoint(x: tag.midX, y: tag.minY), font: Theme.mono(8.5, medium: true), color: Theme.bg, center: true)
        }
        if selected { c.setStroke(); path.lineWidth = 1.5; path.stroke() }
        let stepW = barW / 16
        NSGraphicsContext.saveGraphicsState(); path.addClip()
        c.withAlphaComponent(0.95).setFill()
        if Tracks.isMel(t) {
            let notes = p.notes(s.p, t)
            guard !notes.isEmpty else { NSGraphicsContext.restoreGraphicsState(); return }
            let lo = notes.map(\.n).min()!, hi = max(notes.map(\.n).max()!, lo + 6)
            for b in 0..<s.bars {
                let bx = r.minX - 1.5 + CGFloat(b) * barW
                for n in notes {
                    let yy = r.maxY - 4 - CGFloat(n.n - lo) / CGFloat(hi - lo) * (r.height - 9)
                    NSRect(x: bx + CGFloat(n.s) * stepW, y: yy - 1, width: max(1.5, CGFloat(n.l) * stepW - 0.5), height: 2).fill()
                }
            }
        } else {
            var steps: [Int] = []
            for st in 0..<Tracks.steps where p.stepValue(s.p, t, st) > 0 { steps.append(st) }
            for b in 0..<s.bars {
                let bx = r.minX - 1.5 + CGFloat(b) * barW
                for st in steps {
                    let acc = p.stepValue(s.p, t, st) == 2
                    NSRect(x: bx + CGFloat(st) * stepW, y: r.minY + (acc ? 4 : 8), width: max(1, stepW - 0.6), height: r.height - (acc ? 8 : 16)).fill()
                }
            }
        }
        NSGraphicsContext.restoreGraphicsState()
    }

    // MARK: mus
    private func trackAt(_ y: CGFloat) -> Int? {
        let r = Int(floor((y - Self.topH) / Self.rowH))
        let tr = p.visibleTracks
        return r >= 0 && r < tr.count ? tr[r] : nil
    }
    private func sectionAt(_ x: CGFloat) -> Int? {
        let bar = Double((x - Self.headerW) / barW)
        guard bar >= 0 else { return nil }
        var acc = 0
        for (i, s) in p.sections.enumerated() { acc += s.bars; if bar < Double(acc) { return i } }
        return nil
    }

    override func mouseDown(with event: NSEvent) {
        window?.makeFirstResponder(self)
        let pt = convert(event.locationInWindow, from: nil)
        let vr = visibleRect
        let inHeader = pt.x < vr.minX + Self.headerW
        let inRuler = pt.y < vr.minY + Self.rulerH
        let inSecs = !inRuler && pt.y < vr.minY + Self.rulerH + Self.secH
        if inHeader {
            if inRuler || inSecs { return }
            guard let t = trackAt(pt.y) else { return }
            let row = p.visibleTracks.firstIndex(of: t) ?? 0
            let (m, s) = msRects(header: vr.minX, y: Self.topH + CGFloat(row) * Self.rowH)
            if m.contains(pt) { p.checkpoint(); p.setMuted(t, !p.isMuted(t)); p.commit(); return }
            if s.contains(pt) { p.checkpoint(); p.setSolo(t, !p.isSolo(t)); p.commit(); return }
            p.editTrack = t
            if event.clickCount == 2 { NotificationCenter.default.post(name: MainWindowController.openSound, object: nil) }   // dubbelklick på namnet: spårets ljud
            if let i = p.sections.indices.contains(p.selectedSection) ? p.selectedSection : nil, p.arrOn { p.editPattern = p.sections[i].p } else { p.editPattern = p.pattern }
            return
        }
        if inRuler {
            let total = p.totalBars
            guard total > 0 else { return }
            let b = Int(floor((pt.x - Self.headerW) / barW))
            p.checkpoint(); p.arrStart = max(0, min(total - 1, b)); p.commit()
            drag = .ruler
            return
        }
        if !inRuler && !inSecs && pt.y < vr.minY + Self.topH { return }   // energikurvan (visning)
        if inSecs {
            guard let i = sectionAt(pt.x) else { return }
            let r = sectionRect(i, top: vr.minY + Self.rulerH)
            if pt.x > r.maxX - 8 {   // dra kanten: ändra längden
                p.checkpoint(); drag = .resize(i, p.sections[i].bars, pt.x)
            }
            p.selectedSection = i; p.editPattern = p.sections[i].p
            if event.clickCount == 2 { rename(i) }
            return
        }
        guard let t = trackAt(pt.y), let i = sectionAt(pt.x) else { return }
        if event.modifierFlags.contains(.option) {
            p.checkpoint()
            var list = p.sections
            var m = list[i].muted
            if let j = m.firstIndex(of: Tracks.ids[t]) { m.remove(at: j) } else { m.append(Tracks.ids[t]) }
            list[i].muted = m; p.sections = list; p.commit()
            return
        }
        p.selectedSection = i; p.editTrack = t; p.editPattern = p.sections[i].p
    }

    override func mouseDragged(with event: NSEvent) {
        let pt = convert(event.locationInWindow, from: nil)
        switch drag {
        case .resize(let i, let bars0, let x0):
            let nb = max(1, min(32, bars0 + Int(((pt.x - x0) / barW).rounded())))
            var list = p.sections
            if i < list.count, list[i].bars != nb { list[i].bars = nb; p.sections = list; p.commit() }
        case .ruler:
            let total = p.totalBars
            let b = max(0, min(total - 1, Int(floor((pt.x - Self.headerW) / barW))))
            if b != p.arrStart { p.arrStart = b; p.commit() }
        case .none: break
        }
    }
    override func mouseUp(with event: NSEvent) { drag = .none }

    override func resetCursorRects() {
        let vr = visibleRect
        for i in p.sections.indices {
            let r = sectionRect(i, top: vr.minY + Self.rulerH)
            addCursorRect(NSRect(x: r.maxX - 8, y: r.minY, width: 8, height: r.height), cursor: .resizeLeftRight)
        }
    }

    override func scrollWheel(with event: NSEvent) {
        if event.modifierFlags.contains(.command) {   // cmd + rullning: zooma i tid
            barW = max(10, min(120, barW * (event.scrollingDeltaY > 0 ? 1.1 : 1 / 1.1)))
            return
        }
        super.scrollWheel(with: event)
    }

    override func menu(for event: NSEvent) -> NSMenu? {
        let pt = convert(event.locationInWindow, from: nil)
        guard pt.x >= visibleRect.minX + Self.headerW, pt.y >= visibleRect.minY + Self.rulerH, let i = sectionAt(pt.x) else { return nil }
        p.selectedSection = i
        let m = NSMenu()
        for k in 0..<4 {
            let it = NSMenuItem(title: "Pattern \(Theme.patternLetters[k])", action: #selector(setPattern(_:)), keyEquivalent: "")
            it.tag = k; it.target = self; it.state = p.sections[i].p == k ? .on : .off; m.addItem(it)
        }
        m.addItem(.separator())
        if pt.y >= visibleRect.minY + Self.topH, let t = trackAt(pt.y) {
            let it = NSMenuItem(title: p.sections[i].isMuted(t) ? "Play \(Tracks.name(t)) in This Section" : "Mute \(Tracks.name(t)) in This Section", action: #selector(toggleMuteHere(_:)), keyEquivalent: "")
            it.tag = t; it.target = self; m.addItem(it); m.addItem(.separator())
        }
        for (title, sel) in [("Rename…", #selector(renameSel)), ("Duplicate Section", #selector(duplicateSel)), ("Insert Section After", #selector(insertSel)), ("Delete Section", #selector(deleteSel))] {
            let it = NSMenuItem(title: title, action: sel, keyEquivalent: ""); it.target = self; m.addItem(it)
        }
        return m
    }
    @objc private func setPattern(_ s: NSMenuItem) {
        let i = p.selectedSection; var list = p.sections; guard i < list.count else { return }
        p.checkpoint(); list[i].p = s.tag; p.sections = list; p.commit(); p.editPattern = s.tag
    }
    @objc private func toggleMuteHere(_ s: NSMenuItem) {
        let i = p.selectedSection; var list = p.sections; guard i < list.count else { return }
        p.checkpoint(); var m = list[i].muted; let id = Tracks.ids[s.tag]
        if let j = m.firstIndex(of: id) { m.remove(at: j) } else { m.append(id) }
        list[i].muted = m; p.sections = list; p.commit()
    }
    @objc private func renameSel() { rename(p.selectedSection) }
    @objc private func duplicateSel() {
        let i = p.selectedSection; var list = p.sections; guard i < list.count else { return }
        p.checkpoint(); list.insert(list[i], at: i + 1); p.sections = list; p.commit(); p.selectedSection = i + 1
    }
    @objc private func insertSel() {
        let i = p.selectedSection; var list = p.sections
        p.checkpoint(); list.insert(p.newSection(after: i), at: min(list.count, i + 1)); p.sections = list; p.commit(); p.selectedSection = min(list.count - 1, i + 1)
    }
    @objc private func deleteSel() {
        let i = p.selectedSection; var list = p.sections; guard i < list.count else { return }
        p.checkpoint(); list.remove(at: i); p.sections = list
        if p.arrStart >= max(1, p.totalBars) { p.arrStart = 0 }
        p.commit(); p.selectedSection = max(0, min(i, list.count - 1))
    }
    private func rename(_ i: Int) {
        guard i < p.sections.count else { return }
        let a = NSAlert(); a.messageText = "Section name"; a.addButton(withTitle: "OK"); a.addButton(withTitle: "Cancel")
        let f = NSTextField(frame: NSRect(x: 0, y: 0, width: 220, height: 24)); f.stringValue = p.sections[i].name; a.accessoryView = f
        a.window.initialFirstResponder = f
        if a.runModal() == .alertFirstButtonReturn {
            var list = p.sections; p.checkpoint(); list[i].name = f.stringValue; p.sections = list; p.commit()
        }
    }
}
