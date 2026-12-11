import AppKit

/// FX: SEQ.3:s effektrack (213) i AppKit. Flikar: MASTER (S.master.rack, före mastringens EQ) och varje spår
/// (S.tfx[spår].rack, i kanalen). Upp till åtta effekter i valfri ordning ur biblioteket (30 st: modulation, reverb,
/// delay, stompbox, character, filter, mastering). Varje effekt: på/av, rattar (log/heltal/val som i SEQ.3), flytta
/// vänster/höger, ta bort. Ljudet görs av C++-racket i Core (samma matte som SEQ.3), så iPad-appen låter likadant.
final class FxRackView: NSView {
    private var p: StudioProject { StudioProject.current }
    private let specs = SeqSpecs.shared
    private var target = "master"          // "master" eller ett spår-id
    private var libOpen = false
    private struct Knob { let rect: NSRect; let slot: Int; let q: SeqSpecs.FxParam }
    private var knobs: [Knob] = [], hits: [(NSRect, String)] = []
    private var drag: (Knob, Double, CGFloat)?
    static let maxFx = 8

    override var isFlipped: Bool { true }
    override init(frame: NSRect) {
        super.init(frame: frame)
        specs.loadFx()
        NotificationCenter.default.addObserver(self, selector: #selector(redraw), name: StudioProject.changed, object: nil)
    }
    required init?(coder: NSCoder) { fatalError() }
    @objc private func redraw() { if !isHiddenOrHasHiddenAncestor { needsDisplay = true } }

    // MARK: data
    private var rack: [[String: Any]] {
        if target == "master" { return ((p.S["master"] as? [String: Any])?["rack"] as? [[String: Any]]) ?? [] }
        return (((p.S["tfx"] as? [String: Any])?[target] as? [String: Any])?["rack"] as? [[String: Any]]) ?? []
    }
    private func setRack(_ r: [[String: Any]]) {
        let tg = target
        p.edit { S in
            if tg == "master" { var m = S["master"] as? [String: Any] ?? [:]; m["rack"] = r; S["master"] = m }
            else { var t = S["tfx"] as? [String: Any] ?? [:]; var o = t[tg] as? [String: Any] ?? [:]; o["rack"] = r; t[tg] = o; S["tfx"] = t }
        }
    }
    private func value(_ slot: Int, _ q: SeqSpecs.FxParam) -> Double { num((rack[safe: slot]?["p"] as? [String: Any])?[q.k], q.def) }
    private func setValue(_ slot: Int, _ q: SeqSpecs.FxParam, _ v: Double) {
        var r = rack; guard slot < r.count else { return }
        var pp = r[slot]["p"] as? [String: Any] ?? [:]; pp[q.k] = v; r[slot]["p"] = pp; setRack(r)
    }
    private func frac(_ q: SeqSpecs.FxParam, _ v: Double) -> Double {
        if q.log && q.min > 0 { return log(v / q.min) / log(q.max / q.min) }
        return (v - q.min) / max(1e-9, q.max - q.min)
    }
    private func fromFrac(_ q: SeqSpecs.FxParam, _ f: Double) -> Double {
        let f = max(0, min(1, f))
        var v = q.log && q.min > 0 ? q.min * pow(q.max / q.min, f) : q.min + f * (q.max - q.min)
        if q.int || q.opts != nil { let st = q.step > 0 ? q.step : 1; v = (v / st).rounded() * st }
        return max(q.min, min(q.max, v))
    }
    private func text(_ q: SeqSpecs.FxParam, _ v: Double) -> String {
        if let o = q.opts { return o[safe: Int(v.rounded())] ?? "" }
        switch q.u {
        case "%": return "\(Int((v * 100).rounded()))%"
        case "Hz": return v >= 1000 ? String(format: "%.1f kHz", v / 1000) : (v < 10 ? String(format: "%.2f Hz", v) : String(format: "%.0f Hz", v))
        case "ms": return String(format: q.int ? "%.0f ms" : "%.1f ms", v)
        case "s": return String(format: "%.2f s", v)
        case "dB": return String(format: "%.1f dB", v)
        default: return q.int ? "\(Int(v.rounded()))\(q.u)" : String(format: "%.2f%@", v, q.u)
        }
    }
    private static func color(_ hex: String) -> NSColor {
        let v = UInt32(hex.trimmingCharacters(in: CharacterSet(charactersIn: "#")), radix: 16) ?? 0xEDEBE3
        return NSColor(srgbRed: CGFloat(v >> 16 & 255) / 255, green: CGFloat(v >> 8 & 255) / 255, blue: CGFloat(v & 255) / 255, alpha: 1)
    }

    // MARK: ritning
    override func draw(_ dirtyRect: NSRect) {
        NSGradient(starting: NSColor(srgbRed: 0.114, green: 0.122, blue: 0.137, alpha: 1), ending: NSColor(srgbRed: 0.063, green: 0.067, blue: 0.075, alpha: 1))?.draw(in: bounds, angle: 270)
        knobs.removeAll(); hits.removeAll()
        Theme.draw("FX", at: NSPoint(x: 18, y: 10), font: Theme.dot(28), color: Theme.accent)
        // flikar
        var x: CGFloat = 70
        for (id, name) in [("master", "MASTER")] + p.visibleTracks.map({ (Tracks.ids[$0], Tracks.ids[$0]) }) {
            let n = id == "master" ? (((p.S["master"] as? [String: Any])?["rack"] as? [Any])?.count ?? 0) : ((((p.S["tfx"] as? [String: Any])?[id] as? [String: Any])?["rack"] as? [Any])?.count ?? 0)
            let label = name + (n > 0 ? " \(n)" : "")
            let w = NSAttributedString(string: label, attributes: Theme.attrs(Theme.mono(10), Theme.text)).size().width + 16
            let r = NSRect(x: x, y: 16, width: w, height: 22)
            if r.maxX > bounds.maxX - 10 { break }
            let on = id == target
            (on ? NSColor(white: 0.92, alpha: 1) : NSColor(white: 1, alpha: n > 0 ? 0.1 : 0.05)).setFill(); NSBezierPath(roundedRect: r, xRadius: 11, yRadius: 11).fill()
            Theme.draw(label, at: NSPoint(x: r.minX + 8, y: r.minY + 4), font: Theme.mono(10), color: on ? Theme.bg : Theme.text)
            hits.append((r, "tab:" + id)); x = r.maxX + 3
        }
        let list = rack
        var cx: CGFloat = 16
        let top: CGFloat = 52, ch = max(160, bounds.height - top - 14)
        for (i, e) in list.enumerated() {
            guard let t = e["t"] as? String, let d = specs.fx[t] else { continue }
            let on = num(e["on"], 1) != 0
            let cols = max(2, Int(ceil(Double(d.params.count) / 2)))
            let w = CGFloat(cols) * 70 + 24
            let card = NSRect(x: cx, y: top, width: w, height: ch)
            let cc = Self.color(specs.fxCats[d.cat]?.1 ?? "#EDEBE3")
            NSColor(white: 1, alpha: on ? 0.05 : 0.025).setFill(); NSBezierPath(roundedRect: card, xRadius: 14, yRadius: 14).fill()
            cc.withAlphaComponent(on ? 1 : 0.4).setFill(); NSRect(x: card.minX + 14, y: card.minY + 12, width: 3, height: 16).fill()
            Theme.draw(d.name, at: NSPoint(x: card.minX + 22, y: card.minY + 11), font: Theme.mono(12, medium: true), color: on ? Theme.text : Theme.dim)
            // knappar: på/av, ←, →, ×
            var bx = card.maxX - 12
            for (lab, id) in [("×", "del:\(i)"), ("→", "right:\(i)"), ("←", "left:\(i)"), (on ? "on" : "off", "on:\(i)")] {
                let bw: CGFloat = lab.count > 1 ? 30 : 20
                let r = NSRect(x: bx - bw, y: card.minY + 10, width: bw, height: 20)
                (id.hasPrefix("on:") && on ? cc : NSColor(white: 1, alpha: 0.07)).setFill(); NSBezierPath(roundedRect: r, xRadius: 6, yRadius: 6).fill()
                Theme.draw(lab, at: NSPoint(x: r.midX, y: r.minY + 3), font: Theme.mono(10, medium: true), color: id.hasPrefix("on:") && on ? Theme.bg : Theme.text, center: true)
                hits.append((r, id)); bx = r.minX - 3
            }
            for (j, q) in d.params.enumerated() {
                let col = j / 2, row = j % 2
                let r = NSRect(x: card.minX + 12 + CGFloat(col) * 70, y: card.minY + 42 + CGFloat(row) * 92, width: 70, height: 90)
                let k = Knob(rect: r, slot: i, q: q); knobs.append(k)
                drawKnob(k, color: on ? cc : Theme.faint)
            }
            cx = card.maxX + 10
        }
        // lägg till
        if list.count < Self.maxFx {
            let r = NSRect(x: cx, y: top, width: 120, height: 60)
            NSColor(white: 1, alpha: 0.05).setFill(); NSBezierPath(roundedRect: r, xRadius: 14, yRadius: 14).fill()
            Theme.draw("+ add effect", at: NSPoint(x: r.midX, y: r.midY - 8), font: Theme.mono(11, medium: true), color: Theme.text, center: true)
            hits.append((r, "add"))
        }
        if list.isEmpty && !libOpen {
            Theme.draw(target == "master" ? "No effects on the master yet." : "No effects on \(target) yet.", at: NSPoint(x: cx + 140, y: top + 22), font: Theme.mono(11), color: Theme.dim)
        }
        if libOpen { drawLibrary() }
    }

    private func drawLibrary() {
        let box = NSRect(x: 16, y: 46, width: bounds.width - 32, height: bounds.height - 56)
        NSColor(srgbRed: 0.09, green: 0.094, blue: 0.1, alpha: 0.98).setFill(); NSBezierPath(roundedRect: box, xRadius: 16, yRadius: 16).fill()
        Theme.draw("ADD AN EFFECT", at: NSPoint(x: box.minX + 16, y: box.minY + 12), font: Theme.mono(10, medium: true), color: Theme.dim)
        let close = NSRect(x: box.maxX - 36, y: box.minY + 8, width: 24, height: 22)
        Theme.draw("×", at: NSPoint(x: close.midX, y: close.minY + 2), font: Theme.mono(14), color: Theme.text, center: true); hits.append((close, "close"))
        var y = box.minY + 36
        var lastCat = ""
        var x = box.minX + 16
        for t in specs.fxOrder {
            guard let d = specs.fx[t] else { continue }
            if d.cat != lastCat {
                lastCat = d.cat; if x > box.minX + 16 { y += 30 }; x = box.minX + 16
                let (n, c) = specs.fxCats[d.cat] ?? (d.cat, "#EDEBE3")
                Theme.draw(n, at: NSPoint(x: x, y: y + 4), font: Theme.mono(10), color: Self.color(c)); x += 100
            }
            let w = NSAttributedString(string: d.name, attributes: Theme.attrs(Theme.mono(11), Theme.text)).size().width + 20
            if x + w > box.maxX - 16 { y += 28; x = box.minX + 116 }
            let r = NSRect(x: x, y: y, width: w, height: 24)
            NSColor(white: 1, alpha: 0.07).setFill(); NSBezierPath(roundedRect: r, xRadius: 12, yRadius: 12).fill()
            Theme.draw(d.name, at: NSPoint(x: r.minX + 10, y: r.minY + 4), font: Theme.mono(11), color: Theme.text)
            hits.append((r, "lib:" + t)); x = r.maxX + 5
        }
    }

    private func drawKnob(_ k: Knob, color: NSColor) {
        let v = value(k.slot, k.q), f = CGFloat(max(0, min(1, frac(k.q, v))))
        let c = NSPoint(x: k.rect.midX, y: k.rect.minY + 24), rad: CGFloat = 18
        let tr = NSBezierPath.flippedArc(center: c, radius: rad, from: 225, to: -45); tr.lineWidth = 4; tr.lineCapStyle = .round
        NSColor(white: 1, alpha: 0.09).setStroke(); tr.stroke()
        let bipolar = k.q.min < 0 && k.q.max > 0, from: CGFloat = bipolar ? 225 - 270 * CGFloat(frac(k.q, 0)) : 225
        let to = 225 - 270 * f
        if abs(from - to) > 0.5 { let a = NSBezierPath.flippedArc(center: c, radius: rad, from: from, to: to); a.lineWidth = 4; a.lineCapStyle = .round; color.setStroke(); a.stroke() }
        Theme.draw(text(k.q, v), at: NSPoint(x: k.rect.midX, y: k.rect.minY + 48), font: Theme.mono(10, medium: true), color: Theme.text, center: true, maxWidth: k.rect.width - 4)
        Theme.draw(k.q.l, at: NSPoint(x: k.rect.midX, y: k.rect.minY + 63), font: Theme.mono(9.5), color: Theme.dim, center: true, maxWidth: k.rect.width - 4)
    }

    // MARK: mus
    override func mouseDown(with event: NSEvent) {
        let pt = convert(event.locationInWindow, from: nil)
        if let id = hits.first(where: { $0.0.contains(pt) })?.1 {
            let parts = id.split(separator: ":", maxSplits: 1).map(String.init)
            let i = Int(parts.last ?? "") ?? -1
            switch parts[0] {
            case "tab": target = parts[1]; libOpen = false
            case "add": libOpen = true
            case "close": libOpen = false
            case "lib":
                guard let d = specs.fx[parts[1]], rack.count < Self.maxFx else { break }
                var pp: [String: Any] = [:]; for q in d.params { pp[q.k] = q.def }; for (k, v) in d.initial { pp[k] = v }
                p.checkpoint(); setRack(rack + [["id": String(UUID().uuidString.prefix(7)).lowercased(), "t": d.t, "on": 1, "p": pp]]); p.commit(); libOpen = false
            case "del": var r = rack; if i >= 0 && i < r.count { p.checkpoint(); r.remove(at: i); setRack(r); p.commit() }
            case "left": var r = rack; if i > 0 && i < r.count { p.checkpoint(); r.swapAt(i, i - 1); setRack(r); p.commit() }
            case "right": var r = rack; if i >= 0 && i < r.count - 1 { p.checkpoint(); r.swapAt(i, i + 1); setRack(r); p.commit() }
            case "on": var r = rack; if i >= 0 && i < r.count { p.checkpoint(); r[i]["on"] = num(r[i]["on"], 1) != 0 ? 0 : 1; setRack(r); p.commit() }
            default: break
            }
            needsDisplay = true; return
        }
        if libOpen { return }
        if let k = knobs.first(where: { $0.rect.contains(pt) }) {
            p.checkpoint()
            if event.clickCount == 2 { setValue(k.slot, k.q, k.q.def); p.commit(); return }
            if let o = k.q.opts {   // val: klick stegar till nästa
                setValue(k.slot, k.q, Double((Int(value(k.slot, k.q).rounded()) + 1) % max(1, o.count))); p.commit(); return
            }
            drag = (k, frac(k.q, value(k.slot, k.q)), pt.y)
        }
    }
    override func mouseDragged(with event: NSEvent) {
        guard let d = drag else { return }
        let pt = convert(event.locationInWindow, from: nil)
        let f = d.1 + Double(d.2 - pt.y) / 160 * (event.modifierFlags.contains(.shift) ? 0.2 : 1)
        let v = fromFrac(d.0.q, f)
        if abs(v - value(d.0.slot, d.0.q)) > 1e-9 { setValue(d.0.slot, d.0.q, v); p.commit() }
    }
    override func mouseUp(with event: NSEvent) { drag = nil }
}
