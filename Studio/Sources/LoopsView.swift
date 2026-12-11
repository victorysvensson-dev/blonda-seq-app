import AppKit

/// Loops-kortets innehåll, som SEQ.3:s loops-kort: fyra platser (S.loops[k] = {sid, on, vol, bars}).
/// Varje rad: på/av-prick, namnet med takter och tempo (loopens → låtens), volym att dra i och × som tömmer platsen.
/// En tom plats ("loop k · pick") öppnar biblioteket med loopar; där väljer man LOOP 1–4 (SoundBrowserView.useAsLoop).
/// Kopplingar: samma fält som SEQ.3 och C++-motorn läser (Host spelar looparna och följer tempot), ändringar går via
/// checkpoint/commit så de kan ångras och sparas i projektet. Inget nytt fält läggs till.
final class LoopsView: NSView {
    static let openLibrary = Notification.Name("StudioOpenLibraryLoops")
    static let rowH: CGFloat = 44
    private var hits: [(NSRect, String)] = []
    private var dragVol = -1
    private var p: StudioProject { StudioProject.current }
    static let green = Theme.rgb(0x6BE28C)

    override var isFlipped: Bool { true }
    override init(frame: NSRect) {
        super.init(frame: frame)
        NotificationCenter.default.addObserver(self, selector: #selector(redraw), name: StudioProject.changed, object: nil)
        NotificationCenter.default.addObserver(self, selector: #selector(redraw), name: PacksLibrary.changed, object: nil)
    }
    required init?(coder: NSCoder) { fatalError() }
    @objc private func redraw() { needsDisplay = true }

    static func loops(_ S: [String: Any]) -> [[String: Any]] {
        var a = (S["loops"] as? [Any] ?? []).map { $0 as? [String: Any] ?? [:] }
        while a.count < 4 { a.append(["sid": "", "on": 1, "vol": 0.8, "bars": 0]) }
        return Array(a.prefix(4))
    }
    /// Namnet ur bibliotekets id (fl:big:<sökväg>) eller SEQ.3:s egna ljud.
    static func name(_ sid: String) -> String {
        let last = sid.split(separator: "/").last.map(String.init) ?? sid
        let n = (last as NSString).deletingPathExtension
        return n.hasPrefix("fl:big:") ? String(n.dropFirst(7)) : n
    }
    static func activeCount(_ S: [String: Any]) -> Int { loops(S).filter { !(($0["sid"] as? String) ?? "").isEmpty && num($0["on"], 1) > 0 }.count }

    override var intrinsicContentSize: NSSize { NSSize(width: NSView.noIntrinsicMetric, height: 4 * Self.rowH + 8) }

    private func volRect(_ row: NSRect) -> NSRect { NSRect(x: row.minX + 30, y: row.maxY - 13, width: row.width - 70, height: 8) }

    override func draw(_ dirtyRect: NSRect) {
        Theme.card.setFill(); dirtyRect.fill()
        hits.removeAll()
        let L = Self.loops(p.S), meta = p.S["_smpMeta"] as? [String: Any] ?? [:]
        for k in 0..<4 {
            let row = NSRect(x: 8, y: 4 + CGFloat(k) * Self.rowH, width: bounds.width - 16, height: Self.rowH - 6)
            let sid = L[k]["sid"] as? String ?? "", has = !sid.isEmpty, on = has && num(L[k]["on"], 1) > 0
            Theme.cell.setFill(); NSBezierPath(roundedRect: row, xRadius: 6, yRadius: 6).fill()
            // på/av
            let dot = NSRect(x: row.minX + 9, y: row.minY + 7, width: 12, height: 12)
            (on ? Self.green : Theme.cellDot).setFill(); NSBezierPath(ovalIn: dot).fill()
            if has { hits.append((dot.insetBy(dx: -5, dy: -5), "on\(k)")) }
            // namn
            let nr = NSRect(x: row.minX + 30, y: row.minY + 3, width: row.width - 70, height: 18)
            if has {
                let m = meta[sid] as? [String: Any] ?? [:]
                let bars = Int(num(L[k]["bars"], 0)) > 0 ? Int(num(L[k]["bars"], 0)) : Int(num(m["bars"], 1))
                let info = "  \(bars) bar\(bars > 1 ? "s" : "") · \(Int(num(m["bpm"], p.bpm).rounded()))→\(Int(p.bpm.rounded()))"
                let nm = Self.name(sid)
                Theme.draw(nm, at: NSPoint(x: nr.minX, y: nr.minY + 1), font: Theme.mono(10.5, medium: on), color: on ? Theme.text : Theme.dim, maxWidth: nr.width * 0.62)
                let w = min(nr.width * 0.62, NSAttributedString(string: nm, attributes: Theme.attrs(Theme.mono(10.5, medium: on), Theme.text)).size().width)
                Theme.draw(info, at: NSPoint(x: nr.minX + w, y: nr.minY + 2), font: Theme.mono(9), color: Theme.faint, maxWidth: nr.width - w)
            } else {
                Theme.draw("loop \(k + 1) · pick", at: NSPoint(x: nr.minX, y: nr.minY + 1), font: Theme.mono(10.5), color: Theme.faint)
            }
            hits.append((nr, "pick\(k)"))
            // volym
            let vr = volRect(row), v = CGFloat(num(L[k]["vol"], 0.8))
            Theme.cellDot.setFill(); NSBezierPath(roundedRect: NSRect(x: vr.minX, y: vr.midY - 1.5, width: vr.width, height: 3), xRadius: 1.5, yRadius: 1.5).fill()
            (on ? Self.green : Theme.dim).setFill()
            NSBezierPath(roundedRect: NSRect(x: vr.minX, y: vr.midY - 1.5, width: vr.width * v, height: 3), xRadius: 1.5, yRadius: 1.5).fill()
            Theme.text.setFill(); NSBezierPath(ovalIn: NSRect(x: vr.minX + vr.width * v - 5, y: vr.midY - 5, width: 10, height: 10)).fill()
            hits.append((vr.insetBy(dx: -6, dy: -6), "vol\(k)"))
            // töm
            if has {
                let x = NSRect(x: row.maxX - 30, y: row.minY + 8, width: 22, height: 22)
                Theme.pill.setFill(); NSBezierPath(ovalIn: x).fill()
                Theme.dim.setStroke()
                let l = NSBezierPath(); l.lineWidth = 1.3
                l.move(to: NSPoint(x: x.midX - 4, y: x.midY - 4)); l.line(to: NSPoint(x: x.midX + 4, y: x.midY + 4))
                l.move(to: NSPoint(x: x.midX + 4, y: x.midY - 4)); l.line(to: NSPoint(x: x.midX - 4, y: x.midY + 4)); l.stroke()
                hits.append((x, "clr\(k)"))
            }
        }
    }

    private func setLoop(_ k: Int, _ f: (inout [String: Any]) -> Void) {
        p.edit { S in
            var a = (S["loops"] as? [Any] ?? []).map { $0 as? [String: Any] ?? [:] }
            while a.count < 4 { a.append(["sid": "", "on": 1, "vol": 0.8, "bars": 0]) }
            f(&a[k]); S["loops"] = a
        }
    }

    override func mouseDown(with event: NSEvent) {
        let pt = convert(event.locationInWindow, from: nil)
        guard let id = hits.first(where: { $0.0.contains(pt) })?.1, let k = Int(id.suffix(1)) else { return }
        switch id.dropLast() {
        case "on": p.checkpoint(); setLoop(k) { $0["on"] = num($0["on"], 1) > 0 ? 0 : 1 }; p.commit()
        case "clr": p.checkpoint(); setLoop(k) { $0["sid"] = ""; $0["bars"] = 0 }; p.commit()
        case "pick": NotificationCenter.default.post(name: Self.openLibrary, object: k)
        case "vol": p.checkpoint(); dragVol = k; setVol(pt)
        default: break
        }
    }
    override func mouseDragged(with event: NSEvent) { if dragVol >= 0 { setVol(convert(event.locationInWindow, from: nil)) } }
    override func mouseUp(with event: NSEvent) { dragVol = -1 }
    private func setVol(_ pt: NSPoint) {
        let k = dragVol
        let row = NSRect(x: 8, y: 4 + CGFloat(k) * Self.rowH, width: bounds.width - 16, height: Self.rowH - 6)
        let vr = volRect(row), v = max(0, min(1, (pt.x - vr.minX) / vr.width))
        setLoop(k) { $0["vol"] = (Double(v) * 100).rounded() / 100 }
        p.commit()
    }
}
