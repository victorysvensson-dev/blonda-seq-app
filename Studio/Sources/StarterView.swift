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

    override func draw(_ dirtyRect: NSRect) {
        Theme.card.setFill(); dirtyRect.fill()
        hits.removeAll()
        let P = stx, names = Self.chordNames(P), brain = SEQ3Brain.shared
        let side: CGFloat = min(300, max(200, bounds.width * 0.36))
        let slotsH: CGFloat = names.isEmpty ? 0 : 44
        let cs = min(bounds.width - side - 36, bounds.height - slotsH - 16)
        let cr = NSRect(x: 12 + (bounds.width - side - 24 - cs) / 2, y: 8, width: cs, height: cs)
        // ringarna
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
        // mitten: ackordet nu
        let two = names.count > 4
        let idx = cur < 0 ? 0 : (two ? (cur / 16) * 2 + (cur % 16 >= 8 ? 1 : 0) : cur / 16)
        let big = names.isEmpty ? "—" : names[min(idx, names.count - 1)]
        Theme.draw(big, at: NSPoint(x: cr.midX, y: cr.midY - 18), font: Theme.dot(26), color: Theme.text, center: true)
        let root = Int(num(P["root"], 0)), minor = (P["mode"] as? String ?? "moll") == "moll"
        let sty = (P["styNm"] as? String ?? "")
        Theme.draw("\(Self.NN[(root % 12 + 12) % 12]) \(minor ? "minor" : "major")" + (sty.isEmpty ? "" : " · " + sty),
                   at: NSPoint(x: cr.midX, y: cr.midY + 14), font: Theme.mono(9), color: Theme.dim, center: true, maxWidth: cs * 0.6)

        // höger sida
        let sx = bounds.width - side - 12
        var y: CGFloat = 8
        Theme.draw("style", at: NSPoint(x: sx + side / 2, y: y), font: Theme.mono(8.5), color: Theme.faint, center: true)
        y += 14
        let prev = NSRect(x: sx, y: y, width: 30, height: 30), next = NSRect(x: sx + side - 30, y: y, width: 30, height: 30)
        let nm = NSRect(x: prev.maxX + 4, y: y, width: side - 68, height: 30)
        for (r, id, t) in [(prev, "pp-1", "‹"), (next, "pp1", "›")] {
            Theme.pill.setFill(); NSBezierPath(roundedRect: r, xRadius: 6, yRadius: 6).fill()
            Theme.draw(t, at: NSPoint(x: r.midX, y: r.minY + 6), font: Theme.mono(14), color: Theme.text, center: true)
            hits.append((r, id))
        }
        Theme.cell.setFill(); NSBezierPath(roundedRect: nm, xRadius: 6, yRadius: 6).fill()
        Theme.draw(sty.isEmpty ? "free" : sty, at: NSPoint(x: nm.midX, y: nm.minY + 7), font: Theme.mono(12, medium: true), color: Theme.text, center: true, maxWidth: nm.width - 10)
        y += 40
        for (id, t, accent) in [("idea", "new idea", true), ("ch", "new chords", false), ("gr", "new groove", false), ("snd", "new sounds", false)] {
            let r = NSRect(x: sx, y: y, width: side, height: 28)
            (accent ? Theme.accent : Theme.pill).setFill(); NSBezierPath(roundedRect: r, xRadius: 6, yRadius: 6).fill()
            Theme.draw(t, at: NSPoint(x: r.midX, y: r.minY + 7), font: Theme.mono(11, medium: accent), color: accent ? Theme.bg : Theme.text, center: true)
            hits.append((r, id)); y += 32
        }
        y += 4
        // lagren (visar vilka som spelar)
        let lw = (side - 12) / 4
        for (i, L) in Self.layers.enumerated() {
            let on = num((P["lay"] as? [String: Any])?[L.id], 0) > 0
            let r = NSRect(x: sx + CGFloat(i) * (lw + 4), y: y, width: lw, height: 24)
            let col = Theme.track(Tracks.ids.firstIndex(of: L.track) ?? 0)
            (on ? Theme.cell : Theme.card).setFill(); NSBezierPath(roundedRect: r, xRadius: 5, yRadius: 5).fill()
            (on ? col : Theme.cellDot).setFill(); NSRect(x: r.minX + 6, y: r.midY - 3, width: 6, height: 6).fill()
            Theme.draw(L.label, at: NSPoint(x: r.minX + 16, y: r.minY + 6), font: Theme.mono(9.5), color: on ? Theme.text : Theme.faint)
        }
        y += 32
        let msg = brain.available ? brain.message : "the starter needs SEQ.3's page in the app"
        Theme.draw(msg, at: NSPoint(x: sx, y: y), font: Theme.mono(9), color: brain.busy ? Theme.accent : Theme.dim, maxWidth: side)

        // ackorden per takt
        if !names.isEmpty {
            let n = names.count, sw = (bounds.width - 24 - CGFloat(n - 1) * 4) / CGFloat(n)
            let sy = bounds.height - slotsH + 4
            for (i, c) in names.enumerated() {
                let r = NSRect(x: 12 + CGFloat(i) * (sw + 4), y: sy, width: sw, height: slotsH - 10)
                let now = i == idx && cur >= 0
                Theme.cell.setFill(); NSBezierPath(roundedRect: r, xRadius: 5, yRadius: 5).fill()
                if now { Theme.text.setStroke(); let b = NSBezierPath(roundedRect: r.insetBy(dx: 0.75, dy: 0.75), xRadius: 5, yRadius: 5); b.lineWidth = 1.5; b.stroke() }
                Theme.draw(c, at: NSPoint(x: r.minX + 8, y: r.minY + 4), font: Theme.mono(11, medium: true), color: Theme.text, maxWidth: sw - 12)
                Theme.draw("bar \(two ? i / 2 + 1 : i + 1)", at: NSPoint(x: r.minX + 8, y: r.minY + 19), font: Theme.mono(8), color: Theme.faint)
            }
        }
    }

    override func mouseDown(with event: NSEvent) {
        let pt = convert(event.locationInWindow, from: nil)
        guard let id = hits.first(where: { $0.0.contains(pt) })?.1 else { return }
        guard SEQ3Brain.shared.available else { NSSound.beep(); return }
        SEQ3Brain.shared.act(id) { _ in }
        needsDisplay = true
    }
}
