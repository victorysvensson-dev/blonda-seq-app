import AppKit

/// Starter-kortet som i SEQ.3 (bitarna 158–199): ackordcirkeln och knapparna för nya idéer.
/// Cirkeln: fyra ringar med 64 steg (fyra takter, mönster A–D), en per lager – chord (keys), top (lead), sub (bass),
/// air (pad) – en prick där lagret har en ton som börjar. Mitten: ackordet som spelas nu, tonart och stil.
/// Höger: stilen (‹ › gör en idé i förra/nästa stil), new idea / new chords / new groove / new sounds, lagren.
/// Under: ackorden per takt.
/// Kopplingar: idéerna görs av SEQ.3:s egen kod (SEQ3Brain), som skriver S.stx och tonerna i synthspåren precis som i
/// SEQ.3 (Startern skriver, synthspåren spelar – bit 181), så C++-motorn spelar dem som vanliga toner. Kortet läser
/// bara projektet; allt som ändras går genom SEQ3Brain (checkpoint/commit: ångra och spara fungerar).
final class StarterView: NSView {
    static let NN = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"]
    static let layers: [(id: String, label: String, track: String)] = [("ack", "chord", "keys"), ("klo", "top", "lead"), ("sub", "sub", "bass"), ("luft", "air", "pad")]
    private var hits: [(NSRect, String)] = []
    private var p: StudioProject { StudioProject.current }
    override var isFlipped: Bool { true }

    override init(frame: NSRect) {
        super.init(frame: frame)
        for n in [StudioProject.changed, SEQ3Brain.changed] { NotificationCenter.default.addObserver(self, selector: #selector(redraw), name: n, object: nil) }
        NotificationCenter.default.addObserver(self, selector: #selector(tick), name: PlayClock.tick, object: nil)
    }
    required init?(coder: NSCoder) { fatalError() }
    @objc private func redraw() { needsDisplay = true }
    private var lastStep = -1
    @objc private func tick() { let s = curStep; if s != lastStep { lastStep = s; needsDisplay = true } }

    private var stx: [String: Any] { p.S["stx"] as? [String: Any] ?? [:] }
    /// Ackorden som namn (C#m7 …), 4 eller 8; tomt om Startern använder en bank som bara SEQ.3 känner.
    static func chordNames(_ P: [String: Any]) -> [String] {
        let root = Int(num(P["root"], 0)), mode = P["mode"] as? String ?? "moll"
        guard let c = P["custom"] as? [String: Any], (c["mode"] as? String) == mode, let ch = c["ch"] as? [[Any]] else { return [] }
        return ch.map { e in
            let off = Int(num(e.first, 0)), q = e.count > 1 ? (e[1] as? String ?? "") : ""
            return NN[((root + off) % 12 + 12) % 12] + q
        }
    }
    private var curStep: Int {
        let c = PlayClock.shared
        guard c.playing, c.stepF >= 0 else { return -1 }
        let pat = p.arrOn ? (max(0, c.bar) % 4) : p.pattern
        return pat * 16 + Int(c.stepF)
    }

    // MARK: placering (ritning och klick använder samma)
    private struct Geo { var cr = NSRect.zero, c2 = NSRect.zero, c3 = NSRect.zero, knobs = NSRect.zero, fx = NSRect.zero, slots = NSRect.zero }
    private func geo(_ w: CGFloat) -> Geo {
        var g = Geo()
        let cs = max(180, min(w * 0.34, 260))
        g.cr = NSRect(x: 12, y: 10, width: cs, height: cs)
        let rest = w - g.cr.maxX - 28
        g.c2 = NSRect(x: g.cr.maxX + 16, y: 8, width: rest * 0.5, height: cs)
        g.c3 = NSRect(x: g.c2.maxX + 12, y: 8, width: rest * 0.5, height: cs)
        var y = g.cr.maxY + 14
        g.knobs = NSRect(x: 12, y: y, width: w - 24, height: 58); y += 66
        g.fx = NSRect(x: 12, y: y, width: w - 24, height: 36); y += 44
        g.slots = NSRect(x: 12, y: y, width: w - 24, height: 36)
        return g
    }
    func wantedHeight(_ w: CGFloat) -> CGFloat { geo(w).slots.maxY + 10 }
    static let knobKeys = ["ton", "len", "drv", "tejp", "eko", "rum", "br", "pump", "tail", "atm", "vol"]
    static let knobNames = ["tone", "length", "drive", "tape", "echo", "room", "width", "pump", "tail", "atmos", "volume"]
    private var knobDrag: (k: String, y: CGFloat, v: Double)?

    override func draw(_ dirtyRect: NSRect) {
        Theme.card.setFill(); dirtyRect.fill()
        hits.removeAll()
        let P = stx, names = Self.chordNames(P), brain = SEQ3Brain.shared, g = geo(bounds.width)
        if brain.ui.isEmpty && !brain.busy && brain.available && !syncAsked {   // reglagens värden från SEQ.3 första gången
            syncAsked = true; syncWhenIdle()
        }
        let cr = g.cr, cs = cr.width
        let cur = curStep
        for (li, L) in Self.layers.enumerated() {
            guard let t = Tracks.ids.firstIndex(of: L.track) else { continue }
            let on = num((P["lay"] as? [String: Any])?[L.id], 0) > 0
            let col = Theme.track(t)
            var starts = Set<Int>()
            for pat in 0..<4 { for n in p.notes(pat, t) { let s = Int(floor(n.s)); if s >= 0 && s < 16 { starts.insert(pat * 16 + s) } } }
            let rMax = cs / 2 - 8, r = rMax - CGFloat(li) * (rMax * 0.42) / 3
            for q in 0..<64 {
                let a = -CGFloat.pi / 2 + CGFloat(q) / 64 * 2 * .pi
                let pt = NSPoint(x: cr.midX + cos(a) * r, y: cr.midY + sin(a) * r)
                let lit = starts.contains(q), isCur = q == cur
                let d: CGFloat = lit ? (isCur ? 4.2 : 3.2) : (q % 16 == 0 ? 1.8 : 1.3)
                (lit ? col.withAlphaComponent(on ? 1 : 0.35) : (isCur ? Theme.text : Theme.cellDot)).setFill()
                NSBezierPath(ovalIn: NSRect(x: pt.x - d, y: pt.y - d, width: d * 2, height: d * 2)).fill()
            }
        }
        let two = names.count > 4
        let idx = cur < 0 ? 0 : (two ? (cur / 16) * 2 + (cur % 16 >= 8 ? 1 : 0) : cur / 16)
        let big = names.isEmpty ? "—" : names[min(idx, names.count - 1)]
        Theme.draw(big, at: NSPoint(x: cr.midX, y: cr.midY - 18), font: Theme.dot(24), color: Theme.text, center: true)
        let root = Int(num(P["root"], 0)), minor = (P["mode"] as? String ?? "moll") == "moll"
        let sty = (P["styNm"] as? String ?? "")
        Theme.draw("\(Self.NN[(root % 12 + 12) % 12]) \(minor ? "minor" : "major")" + (sty.isEmpty ? "" : " · " + sty),
                   at: NSPoint(x: cr.midX, y: cr.midY + 12), font: Theme.mono(9), color: Theme.dim, center: true, maxWidth: cs * 0.6)

        // mitten: stil, idéknapparna, lagren
        let c2 = g.c2
        var y = c2.minY
        Theme.draw("style", at: NSPoint(x: c2.midX, y: y), font: Theme.mono(8.5), color: Theme.faint, center: true)
        y += 13
        let prev = NSRect(x: c2.minX, y: y, width: 28, height: 28), next = NSRect(x: c2.maxX - 28, y: y, width: 28, height: 28)
        let nm = NSRect(x: prev.maxX + 4, y: y, width: c2.width - 64, height: 28)
        for (r, id, t) in [(prev, "pp-1", "‹"), (next, "pp1", "›")] {
            Theme.pill.setFill(); NSBezierPath(roundedRect: r, xRadius: 6, yRadius: 6).fill()
            Theme.draw(t, at: NSPoint(x: r.midX, y: r.minY + 5), font: Theme.mono(14), color: Theme.text, center: true)
            hits.append((r, id))
        }
        Theme.cell.setFill(); NSBezierPath(roundedRect: nm, xRadius: 6, yRadius: 6).fill()
        Theme.draw(sty.isEmpty ? "free" : sty, at: NSPoint(x: nm.midX, y: nm.minY + 6), font: Theme.mono(11.5, medium: true), color: Theme.text, center: true, maxWidth: nm.width - 10)
        y += 36
        let bw = (c2.width - 4) / 2
        for (i, (id, t, accent)) in [("idea", "new idea", true), ("ch", "new chords", false), ("gr", "new groove", false), ("snd", "new sounds", false)].enumerated() {
            let r = NSRect(x: c2.minX + CGFloat(i % 2) * (bw + 4), y: y + CGFloat(i / 2) * 32, width: bw, height: 28)
            (accent ? Theme.accent : Theme.pill).setFill(); NSBezierPath(roundedRect: r, xRadius: 6, yRadius: 6).fill()
            Theme.draw(t, at: NSPoint(x: r.midX, y: r.minY + 7), font: Theme.mono(10.5, medium: accent), color: accent ? Theme.bg : Theme.text, center: true)
            hits.append((r, id))
        }
        y += 70
        let lw = (c2.width - 16) / 5
        for (i, L) in Self.layers.enumerated() {
            let on = num((P["lay"] as? [String: Any])?[L.id], 0) > 0
            let r = NSRect(x: c2.minX + CGFloat(i) * (lw + 4), y: y, width: lw, height: 24)
            let col = Theme.track(Tracks.ids.firstIndex(of: L.track) ?? 0)
            (on ? Theme.cell : Theme.card).setFill(); NSBezierPath(roundedRect: r, xRadius: 5, yRadius: 5).fill()
            if !on { Theme.cellDot.setStroke(); NSBezierPath(roundedRect: r.insetBy(dx: 0.5, dy: 0.5), xRadius: 5, yRadius: 5).stroke() }
            (on ? col : Theme.cellDot).setFill(); NSRect(x: r.minX + 5, y: r.midY - 3, width: 6, height: 6).fill()
            Theme.draw(L.label, at: NSPoint(x: r.minX + 14, y: r.minY + 6), font: Theme.mono(9), color: on ? Theme.text : Theme.faint, maxWidth: r.width - 16)
            hits.append((r, "sel:.card.stx .sx-lay button[data-l=\"\(L.id)\"]"))
        }
        let onR = NSRect(x: c2.minX + 4 * (lw + 4), y: y, width: lw, height: 24), sOn = num(P["on"], 0) > 0
        (sOn ? Theme.text : Theme.pill).setFill(); NSBezierPath(roundedRect: onR, xRadius: 5, yRadius: 5).fill()
        Theme.draw(sOn ? "on" : "off", at: NSPoint(x: onR.midX, y: onR.minY + 6), font: Theme.mono(9.5), color: sOn ? Theme.bg : Theme.text, center: true)
        hits.append((onR, "sel:.card.stx .sx-lay .sx-on"))
        y += 32
        let msg = brain.available ? brain.message : "the starter needs SEQ.3's page in the app"
        Theme.draw(msg, at: NSPoint(x: c2.minX, y: y), font: Theme.mono(8.5), color: brain.busy ? Theme.accent : Theme.dim, maxWidth: c2.width)

        // höger: tone, scale, chord, rhythm, sound, mode, top, form (som SEQ.3 visar dem)
        let c3 = g.c3
        let ctl = (brain.ui["ctl"] as? [[String]]) ?? []
        let rh = min(26, c3.height / CGFloat(max(8, ctl.count)))
        for (i, c) in ctl.enumerated() where c.count == 3 {
            let r = NSRect(x: c3.minX, y: c3.minY + CGFloat(i) * rh, width: c3.width, height: rh - 3)
            Theme.draw(c[1], at: NSPoint(x: r.minX, y: r.minY + 4), font: Theme.mono(8.5), color: Theme.dim)
            let mn = NSRect(x: r.minX + 52, y: r.minY, width: 20, height: r.height), pl = NSRect(x: r.maxX - 20, y: r.minY, width: 20, height: r.height)
            for (b, d, t) in [(mn, "-1", "−"), (pl, "1", "+")] {
                Theme.pill.setFill(); NSBezierPath(roundedRect: b, xRadius: 4, yRadius: 4).fill()
                Theme.draw(t, at: NSPoint(x: b.midX, y: b.minY + 3), font: Theme.mono(11), color: Theme.text, center: true)
                hits.append((b, "sel:.card.stx .sx-side .sx-ctl[data-k=\"\(c[0])\"] button[data-d=\"\(d)\"]"))
            }
            Theme.draw(c[2], at: NSPoint(x: (mn.maxX + pl.minX) / 2, y: r.minY + 4), font: Theme.mono(10, medium: true), color: Theme.text, center: true, maxWidth: pl.minX - mn.maxX - 6)
        }
        if ctl.isEmpty { Theme.draw(brain.busy ? "" : "reading the starter…", at: NSPoint(x: c3.minX, y: c3.minY + 4), font: Theme.mono(9), color: Theme.faint) }

        // rattarna (Starterns kedja, S.stx.k)
        let k = P["k"] as? [String: Any] ?? [:]
        let kw = g.knobs.width / CGFloat(Self.knobKeys.count)
        for (i, key) in Self.knobKeys.enumerated() {
            let c = NSPoint(x: g.knobs.minX + kw * (CGFloat(i) + 0.5), y: g.knobs.minY + 20)
            let v = CGFloat(max(0, min(1, num(k[key], 0))))
            Theme.cellDot.setStroke()
            let bg = NSBezierPath.flippedArc(center: c, radius: 14, from: 225, to: -45); bg.lineWidth = 3; bg.stroke()
            Theme.text.setStroke()
            let fg = NSBezierPath.flippedArc(center: c, radius: 14, from: 225, to: 225 - 270 * v); fg.lineWidth = 3; fg.stroke()
            Theme.draw("\(Int((v * 100).rounded()))", at: NSPoint(x: c.x, y: c.y - 6), font: Theme.mono(9, medium: true), color: Theme.text, center: true)
            Theme.draw(Self.knobNames[i], at: NSPoint(x: c.x, y: c.y + 19), font: Theme.mono(8.5), color: Theme.dim, center: true)
            hits.append((NSRect(x: c.x - kw / 2, y: g.knobs.minY, width: kw, height: g.knobs.height), "knob:" + key))
        }
        // effekterna (prick = med i loopen; klick växlar)
        let fx = (brain.ui["fx"] as? [[Any]]) ?? []
        if !fx.isEmpty {
            let fw = (g.fx.width - CGFloat(fx.count - 1) * 4) / CGFloat(fx.count)
            for (i, f) in fx.enumerated() where f.count == 4 {
                let r = NSRect(x: g.fx.minX + CGFloat(i) * (fw + 4), y: g.fx.minY, width: fw, height: g.fx.height)
                let inLoop = f[3] as? Bool ?? false
                Theme.cell.setFill(); NSBezierPath(roundedRect: r, xRadius: 5, yRadius: 5).fill()
                Theme.draw(f[1] as? String ?? "", at: NSPoint(x: r.minX + 6, y: r.minY + 4), font: Theme.mono(9.5), color: Theme.text, maxWidth: r.width - 16)
                Theme.draw(f[2] as? String ?? "", at: NSPoint(x: r.minX + 6, y: r.minY + 19), font: Theme.mono(7.5), color: Theme.faint, maxWidth: r.width - 10)
                let dot = NSRect(x: r.maxX - 11, y: r.minY + 5, width: 6, height: 6)
                (inLoop ? Theme.accent : Theme.cellDot).setFill(); NSRect(x: dot.minX, y: dot.minY, width: 6, height: 6).fill()
                hits.append((r, "sel:.card.stx .sx-fx button[data-f=\"\(f[0] as? String ?? "")\"] .sx-in"))
            }
        }
        // ackorden per takt
        if !names.isEmpty {
            let n = names.count, sw = (g.slots.width - CGFloat(n - 1) * 4) / CGFloat(n)
            for (i, c) in names.enumerated() {
                let r = NSRect(x: g.slots.minX + CGFloat(i) * (sw + 4), y: g.slots.minY, width: sw, height: g.slots.height)
                let now = i == idx && cur >= 0
                Theme.cell.setFill(); NSBezierPath(roundedRect: r, xRadius: 5, yRadius: 5).fill()
                if now { Theme.text.setStroke(); let b = NSBezierPath(roundedRect: r.insetBy(dx: 0.75, dy: 0.75), xRadius: 5, yRadius: 5); b.lineWidth = 1.5; b.stroke() }
                Theme.draw(c, at: NSPoint(x: r.minX + 8, y: r.minY + 3), font: Theme.mono(11, medium: true), color: Theme.text, maxWidth: sw - 12)
                Theme.draw("bar \(two ? i / 2 + 1 : i + 1)", at: NSPoint(x: r.minX + 8, y: r.minY + 19), font: Theme.mono(8), color: Theme.faint)
            }
        }
    }
    private var syncAsked = false
    /// Läs reglagen först när inget spelas (att starta SEQ.3-sidan tar lite kraft; uppspelningen ska aldrig hacka).
    private func syncWhenIdle() {
        DispatchQueue.main.asyncAfter(deadline: .now() + 4) { [weak self] in
            if PlayClock.shared.playing || SEQ3Brain.shared.busy { self?.syncWhenIdle(); return }
            if SEQ3Brain.shared.ui.isEmpty { SEQ3Brain.shared.act("sync") { _ in } }
        }
    }

    override func mouseDown(with event: NSEvent) {
        let pt = convert(event.locationInWindow, from: nil)
        guard let id = hits.first(where: { $0.0.contains(pt) })?.1 else { return }
        if id.hasPrefix("knob:") {
            let key = String(id.dropFirst(5)), k = stx["k"] as? [String: Any] ?? [:]
            p.checkpoint(); knobDrag = (key, pt.y, num(k[key], 0)); return
        }
        guard SEQ3Brain.shared.available else { NSSound.beep(); return }
        SEQ3Brain.shared.act(id) { _ in }
        needsDisplay = true
    }
    override func mouseDragged(with event: NSEvent) {
        guard let d = knobDrag else { return }
        let pt = convert(event.locationInWindow, from: nil), v = max(0, min(1, d.v + Double(d.y - pt.y) / 150))
        p.edit { S in var P = S["stx"] as? [String: Any] ?? [:]; var k = P["k"] as? [String: Any] ?? [:]; k[d.k] = (v * 1000).rounded() / 1000; P["k"] = k; S["stx"] = P }
        p.commit()
    }
    override func mouseUp(with event: NSEvent) { knobDrag = nil }
}
