import AppKit

/// SOUND: spårets ljud, som SEQ.3:s ljudkort och "den stora synthen" (117 + 188), byggt i AppKit.
/// - Spårets grundrattar (alla spår): level, tune, decay, tone, pan, echo, space → S.params[spår].
/// - Melodispår: välj motor (S.inst[spår]) och skruva motorns rattar i SEQ.3:s sektioner. Analog sparas per spår
///   (S.synth[spår]), övriga motorer delas av alla spår som använder dem (S.eng[motor]) – precis som i SEQ.3.
/// Etiketter, intervall, val och värdeformat kommer ur SEQ.3:s egen kod (SeqSpecs). Dra upp/ned, shift = fint,
/// dubbelklick = standard. Allt går att ångra och sparas i projektet, så iPad-appen öppnar samma ljud.
final class SoundEditorView: NSView {
    private var p: StudioProject { StudioProject.current }
    private let specs = SeqSpecs.shared
    private struct Knob { let rect: NSRect; let engine: String?; let key: String; let lo: Double; let hi: Double; let step: Double; let label: String; let def: Double }
    private struct Choice { let rect: NSRect; let engine: String; let key: String; let value: Double }
    private var knobs: [Knob] = [], choices: [Choice] = [], engineHits: [(NSRect, String)] = []
    private var drag: (Knob, Double, CGFloat)?
    private var scrollY: CGFloat = 0

    override var isFlipped: Bool { true }
    override init(frame: NSRect) {
        super.init(frame: frame)
        NotificationCenter.default.addObserver(self, selector: #selector(redraw), name: StudioProject.changed, object: nil)
        NotificationCenter.default.addObserver(self, selector: #selector(redraw), name: StudioProject.selectionChanged, object: nil)
    }
    required init?(coder: NSCoder) { fatalError() }
    @objc private func redraw() { if !isHiddenOrHasHiddenAncestor { needsDisplay = true } }

    private var track: Int { p.editTrack }
    private var engine: String? {
        guard Tracks.isMel(track) else { return nil }
        return ((p.S["inst"] as? [String: Any])?[Tracks.ids[track]] as? String) ?? "analog"
    }
    private func engineObj(_ e: String) -> [String: Any] {
        if e == "analog" { return ((p.S["synth"] as? [String: Any])?[Tracks.ids[track]] as? [String: Any]) ?? [:] }
        return ((p.S["eng"] as? [String: Any])?[e] as? [String: Any]) ?? [:]
    }
    private func engineValue(_ e: String, _ k: String) -> Double? {
        let o = engineObj(e), d = specs.engines[e]?.defs ?? [:]
        let raw = o[k] ?? d[k]
        if let s = raw as? String { return Double(SeqSpecs.waveNames.firstIndex(of: s) ?? 0) + 1000 }
        return raw.map { num($0, 0) }
    }
    private func setEngineValue(_ e: String, _ k: String, _ v: Double) {
        let id = Tracks.ids[track]
        let val: Any = v >= 1000 ? SeqSpecs.waveNames[min(3, Int(v - 1000))] : v
        p.edit { S in
            if e == "analog" {
                var syn = S["synth"] as? [String: Any] ?? [:]; var o = syn[id] as? [String: Any] ?? [:]; o[k] = val; syn[id] = o; S["synth"] = syn
            } else {
                var eng = S["eng"] as? [String: Any] ?? [:]; var o = eng[e] as? [String: Any] ?? [:]; o[k] = val; eng[e] = o; S["eng"] = eng
            }
        }
    }
    private static func color(_ hex: String) -> NSColor {
        var h = hex.trimmingCharacters(in: CharacterSet(charactersIn: "#")); if h.count == 3 { h = h.map { "\($0)\($0)" }.joined() }
        let v = UInt32(h, radix: 16) ?? 0xEDEBE3
        return NSColor(srgbRed: CGFloat(v >> 16 & 255) / 255, green: CGFloat(v >> 8 & 255) / 255, blue: CGFloat(v & 255) / 255, alpha: 1)
    }

    // MARK: ritning
    override func draw(_ dirtyRect: NSRect) {
        NSGradient(starting: NSColor(srgbRed: 0.114, green: 0.122, blue: 0.137, alpha: 1), ending: NSColor(srgbRed: 0.063, green: 0.067, blue: 0.075, alpha: 1))?.draw(in: bounds, angle: 270)
        knobs.removeAll(); choices.removeAll(); engineHits.removeAll()
        let t = track, e = engine
        let accent = e.flatMap { specs.engines[$0] }.map { Self.color($0.dot) } ?? MixerView.color(t)
        // rubrik
        Theme.draw(Tracks.ids[t].uppercased(), at: NSPoint(x: 18, y: 10), font: Theme.dot(28), color: accent)
        var x: CGFloat = 150
        if let e, let eng = specs.engines[e] {
            Theme.draw(eng.name, at: NSPoint(x: x, y: 12), font: Theme.mono(15, medium: true), color: Theme.text)
            Theme.draw(eng.tag, at: NSPoint(x: x, y: 31), font: Theme.mono(10), color: Theme.dim)
            x += 230
            // motorväljare (som SEQ.3:s rs-eng-sel)
            var ex = x
            for id in specs.order {
                guard let en = specs.engines[id] else { continue }
                let w = NSAttributedString(string: en.name, attributes: Theme.attrs(Theme.mono(10), Theme.text)).size().width + 26
                let r = NSRect(x: ex, y: 12, width: w, height: 24)
                if r.maxX > bounds.maxX - 12 { break }
                let on = id == e
                (on ? NSColor(srgbRed: 0.93, green: 0.92, blue: 0.89, alpha: 1) : NSColor(white: 1, alpha: 0.05)).setFill()
                NSBezierPath(roundedRect: r, xRadius: 12, yRadius: 12).fill()
                Self.color(en.dot).setFill(); NSBezierPath(ovalIn: NSRect(x: r.minX + 9, y: r.midY - 3.5, width: 7, height: 7)).fill()
                Theme.draw(en.name, at: NSPoint(x: r.minX + 20, y: r.minY + 5), font: Theme.mono(10), color: on ? NSColor(srgbRed: 0.08, green: 0.08, blue: 0.09, alpha: 1) : Theme.dim)
                engineHits.append((r, id)); ex = r.maxX + 3
            }
        } else {
            Theme.draw("drum · track sound", at: NSPoint(x: x, y: 20), font: Theme.mono(11), color: Theme.dim)
        }
        // kort: spårets grundrattar + motorns sektioner
        var cards: [(String, [Knob?], [Choice])] = []
        let dp = specs.defP[Tracks.ids[t]] ?? [:]
        cards.append(("track", SeqSpecs.trackKnobs.map { k in
            Knob(rect: .zero, engine: nil, key: k.0, lo: k.2, hi: k.3, step: k.0 == "tune" ? 1 : 0, label: k.1, def: dp[k.0] ?? (k.0 == "level" ? 0.5 : 0))
        }, []))
        if let e, let eng = specs.engines[e] {
            let pmap = Dictionary(eng.params.map { ($0.k, $0) }, uniquingKeysWith: { a, _ in a })
            func knob(_ k: String) -> Knob? {
                guard let q = pmap[k] else { return nil }
                return Knob(rect: .zero, engine: e, key: k, lo: 0, hi: q.max, step: q.step, label: q.l, def: num(eng.defs[k], 0))
            }
            func opt(_ k: String) -> [Choice] {
                if let o = eng.opts.first(where: { $0.k == k }) { return o.ch.map { Choice(rect: .zero, engine: e, key: k, value: $0.v) } }
                if k == "wave" { return (0..<4).map { Choice(rect: .zero, engine: e, key: k, value: Double($0) + 1000) } }
                return []
            }
            var used = Set<String>()
            if let secs = eng.sections {
                for (title, keys) in secs {
                    var ks: [Knob?] = [], cs: [Choice] = []
                    for k in keys {
                        if k.hasPrefix("@") { let kk = String(k.dropFirst()); cs += opt(kk); used.insert(kk) } else if let kn = knob(k) { ks.append(kn); used.insert(k) }
                    }
                    cards.append((title, ks, cs))
                }
            }
            let rest = eng.params.filter { !used.contains($0.k) }.compactMap { knob($0.k) }
            let restOpts = eng.opts.filter { !used.contains($0.k) }.flatMap { opt($0.k) }
            if !rest.isEmpty || !restOpts.isEmpty { cards.append((eng.sections == nil ? "sound" : "more", rest, restOpts)) }
            if e == "wave" {
                let name = (((p.S["wv"] as? [String: Any])?[Tracks.ids[t]] as? [String: Any])?["name"] as? String) ?? "no preset"
                cards.append(("serum 2 preset · \(name)", [], []))
            }
        }
        // lägg ut korten i rader
        let kw: CGFloat = 74, kh: CGFloat = 92, pad: CGFloat = 14, top: CGFloat = 58 - scrollY
        var cx: CGFloat = 16, cy: CGFloat = top, rowH: CGFloat = 0
        for (title, ks, cs) in cards {
            let nk = ks.compactMap { $0 }.count
            let chW: CGFloat = cs.isEmpty ? 0 : 150
            let w = max(170, CGFloat(nk) * kw + pad * 2 + (chW > 0 ? chW + 8 : 0))
            let h: CGFloat = 30 + max(kh, cs.isEmpty ? 0 : CGFloat(cs.count) * 24 + 6) + 10
            if cx + w > bounds.width - 16 && cx > 16 { cx = 16; cy += rowH + 12; rowH = 0 }
            let card = NSRect(x: cx, y: cy, width: w, height: h)
            NSColor(white: 1, alpha: 0.04).setFill(); NSBezierPath(roundedRect: card, xRadius: 14, yRadius: 14).fill()
            Theme.draw(title.uppercased(), at: NSPoint(x: card.minX + pad, y: card.minY + 10), font: Theme.mono(10, medium: true), color: Theme.dim)
            var kx = card.minX + pad
            for kn in ks.compactMap({ $0 }) {
                let r = NSRect(x: kx, y: card.minY + 30, width: kw, height: kh)
                let k2 = Knob(rect: r, engine: kn.engine, key: kn.key, lo: kn.lo, hi: kn.hi, step: kn.step, label: kn.label, def: kn.def)
                drawKnob(k2, color: kn.engine == nil ? MixerView.color(t) : accent)
                knobs.append(k2); kx += kw
            }
            if !cs.isEmpty {
                var oy = card.minY + 30
                let ox = kx + 6
                var lastKey = ""
                for c in cs {
                    if c.key != lastKey && !lastKey.isEmpty { oy += 6 }
                    lastKey = c.key
                    let r = NSRect(x: ox, y: oy, width: chW, height: 20)
                    let cur = engineValue(c.engine, c.key) ?? 0
                    let on = abs(cur - c.value) < 0.001
                    (on ? accent : NSColor(white: 1, alpha: 0.06)).setFill(); NSBezierPath(roundedRect: r, xRadius: 10, yRadius: 10).fill()
                    Theme.draw(choiceLabel(c), at: NSPoint(x: r.minX + 10, y: r.minY + 3), font: Theme.mono(10), color: on ? Theme.bg : Theme.text, maxWidth: chW - 16)
                    choices.append(Choice(rect: r, engine: c.engine, key: c.key, value: c.value)); oy += 22
                }
            }
            cx += w + 12; rowH = max(rowH, h)
        }
        contentH = cy + rowH + 20 + scrollY
    }
    private var contentH: CGFloat = 0

    private func choiceLabel(_ c: Choice) -> String {
        if let o = specs.engines[c.engine]?.opts.first(where: { $0.k == c.key }), let ch = o.ch.first(where: { abs($0.v - c.value) < 0.001 }) { return ch.label }
        if c.value >= 1000 { return ["saw", "square", "triangle", "sine"][min(3, Int(c.value - 1000))] }
        return String(c.value)
    }
    private func value(_ k: Knob) -> Double {
        if let e = k.engine { return engineValue(e, k.key) ?? k.def }
        return p.param(track, k.key)
    }
    private func valueText(_ k: Knob, _ v: Double) -> String {
        if let e = k.engine { return specs.format(e, k.key, v) }
        switch k.key {
        case "tune": return (v > 0 ? "+" : "") + String(Int(v.rounded())) + " st"
        case "pan": return abs(v) < 0.03 ? "C" : (v < 0 ? "L" : "R") + String(Int((abs(v) * 100).rounded()))
        default: return String(Int((v * 100).rounded())) + "%"
        }
    }
    private func drawKnob(_ k: Knob, color: NSColor) {
        let v = value(k), frac = CGFloat((v - k.lo) / max(1e-9, k.hi - k.lo))
        let c = NSPoint(x: k.rect.midX, y: k.rect.minY + 26), rad: CGFloat = 20
        let track = NSBezierPath(); track.appendArc(withCenter: c, radius: rad, startAngle: 225, endAngle: -45, clockwise: true)
        track.lineWidth = 4; track.lineCapStyle = .round; NSColor(white: 1, alpha: 0.09).setStroke(); track.stroke()
        let from: CGFloat = k.lo < 0 ? 90 : 225, to = 225 - 270 * max(0, min(1, frac))
        if abs(from - to) > 0.5 {
            let a = NSBezierPath(); a.appendArc(withCenter: c, radius: rad, startAngle: from, endAngle: to, clockwise: from > to)
            a.lineWidth = 4; a.lineCapStyle = .round; color.setStroke(); a.stroke()
        }
        let ang = (225 - 270 * max(0, min(1, frac))) * .pi / 180
        NSColor(white: 0.93, alpha: 1).setFill()
        NSBezierPath(ovalIn: NSRect(x: c.x + cos(ang) * (rad - 9) - 2.5, y: c.y - sin(ang) * (rad - 9) - 2.5, width: 5, height: 5)).fill()
        Theme.draw(valueText(k, v), at: NSPoint(x: k.rect.midX, y: k.rect.minY + 52), font: Theme.mono(10.5, medium: true), color: Theme.text, center: true, maxWidth: k.rect.width - 4)
        Theme.draw(k.label, at: NSPoint(x: k.rect.midX, y: k.rect.minY + 68), font: Theme.mono(9.5), color: Theme.dim, center: true, maxWidth: k.rect.width - 4)
    }

    // MARK: mus
    override func mouseDown(with event: NSEvent) {
        let pt = convert(event.locationInWindow, from: nil)
        if let id = engineHits.first(where: { $0.0.contains(pt) })?.1, Tracks.isMel(track) {
            p.checkpoint(); p.edit { S in var inst = S["inst"] as? [String: Any] ?? [:]; inst[Tracks.ids[self.track]] = id; S["inst"] = inst }; p.commit(); return
        }
        if let c = choices.first(where: { $0.rect.contains(pt) }) { p.checkpoint(); setEngineValue(c.engine, c.key, c.value); p.commit(); return }
        if let k = knobs.first(where: { $0.rect.insetBy(dx: 4, dy: 0).contains(pt) }) {
            p.checkpoint()
            if event.clickCount == 2 { apply(k, k.def); p.commit(); return }
            drag = (k, value(k), pt.y)
        }
    }
    override func mouseDragged(with event: NSEvent) {
        guard let d = drag else { return }
        let k = d.0, v0 = d.1, y0 = d.2
        let pt = convert(event.locationInWindow, from: nil)
        let range = k.hi - k.lo, fine = event.modifierFlags.contains(.shift) ? 0.2 : 1.0
        var v = v0 + Double(y0 - pt.y) / 160 * range * fine
        if k.step > 0 { v = (v / k.step).rounded() * k.step }
        v = max(k.lo, min(k.hi, v))
        if abs(v - value(k)) > 1e-9 { apply(k, v); p.commit() }
    }
    override func mouseUp(with event: NSEvent) { drag = nil }
    private func apply(_ k: Knob, _ v: Double) {
        if let e = k.engine { setEngineValue(e, k.key, v) } else { p.setParam(track, k.key, v) }
    }
    override func scrollWheel(with event: NSEvent) {
        scrollY = max(0, min(max(0, contentH - bounds.height), scrollY - event.scrollingDeltaY))
        needsDisplay = true
    }
}
