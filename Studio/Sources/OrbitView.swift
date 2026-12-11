import AppKit
import JavaScriptCore

/// Orbits generator i STUDIO: SEQ.3:s egen kod (Resources/orbitgen.js, hämtad ur 233b med tools/studio_orbit.py) körs i
/// JavaScriptCore, så nya mönster (stilarna och Euclid) och nya ljud (kit som avlas ur två av BLONDAs kit) blir som i SEQ.3.
final class OrbitGen {
    static let shared = OrbitGen()
    private let ctx = JSContext()
    private(set) var styles: [String] = []
    private init() {
        ctx?.exceptionHandler = { _, e in NSLog("STUDIO orbit: %@", e?.toString() ?? "?") }
        if let url = Bundle.main.url(forResource: "orbitgen", withExtension: "js"), let src = try? String(contentsOf: url, encoding: .utf8) {
            ctx?.evaluateScript(src)
            if let s = ctx?.evaluateScript("studioOrbitInfo()")?.toString(), let d = s.data(using: .utf8),
               let o = try? JSONSerialization.jsonObject(with: d) as? [String: Any] { styles = o["styles"] as? [String] ?? [] }
        }
    }
    var available: Bool { !styles.isEmpty }
    /// what: "p" mönster, "s" ljud, "b" båda. Skriver S.orb och S.dunk (samma fält som SEQ.3 och C++-motorn läser).
    func generate(_ what: String, style: Int) {
        let p = StudioProject.current
        let sub: [String: Any] = ["orb": p.S["orb"] ?? NSNull(), "dunk": p.S["dunk"] ?? NSNull()]
        guard let d = try? JSONSerialization.data(withJSONObject: sub.filter { !($0.value is NSNull) }), let js = String(data: d, encoding: .utf8),
              let fn = ctx?.objectForKeyedSubscript("studioOrbit"), let out = fn.call(withArguments: [js, what, style])?.toString(),
              let od = out.data(using: .utf8), let o = try? JSONSerialization.jsonObject(with: od) as? [String: Any] else { NSSound.beep(); return }
        p.checkpoint()
        p.edit { S in if let v = o["orb"] { S["orb"] = v }; if let v = o["dunk"] { S["dunk"] = v } }
        p.commit()
    }
}

/// Orbit-kortet som i SEQ.3 (bit 233b/168): åtta ringar, en per DUNK-ljud (kick, snare, clap, hat, open hat, perc, toms, rim).
/// Varje ring har sin längd (1–16) och spelar på sextondelarna; en tänd prick är ett slag, en prick med ring en accent.
/// Klick på en prick: av → slag → accent → av. Klick på en ring eller en pad väljer ljudet; hits/rotate/length skriver
/// ringen som Euclid (som SEQ.3). Generatorn: stil, new pattern / new sound / both / clear. Fill (håll) och auto fill,
/// low cut och level för Orbits kedja.
/// Kopplingar: bara S.orb och S.dunk ändras, i samma format som SEQ.3 (ost() i 233b), så C++-motorn spelar Orbit
/// (NATIVE.md: Orbit, fill, egen buss) och projekten öppnas likadant i SEQ.3. Allt går via checkpoint/commit (ångra, spara).
final class OrbitView: NSView {
    static let map = ["kick", "snare", "clap", "hat", "ohat", "perc", "tom", "rim"]
    static let names = ["kick", "snare", "clap", "hat", "open hat", "perc", "toms", "rim"]
    private var hits: [(NSRect, String)] = []
    private var sel = 0
    private var knobDrag: (id: String, y: CGFloat, v: Double)?
    private var p: StudioProject { StudioProject.current }
    override var isFlipped: Bool { true }

    override init(frame: NSRect) {
        super.init(frame: frame)
        NotificationCenter.default.addObserver(self, selector: #selector(redraw), name: StudioProject.changed, object: nil)
        NotificationCenter.default.addObserver(self, selector: #selector(tick), name: PlayClock.tick, object: nil)
    }
    required init?(coder: NSCoder) { fatalError() }
    @objc private func redraw() { needsDisplay = true }
    private var lastG = -1
    @objc private func tick() { let g = globalStep; if g != lastG { lastG = g; needsDisplay = true } }
    private var globalStep: Int { let c = PlayClock.shared; return c.playing && c.stepF >= 0 ? max(0, c.bar) * 16 + Int(c.stepF) : -1 }

    // MARK: data (som ost() i SEQ.3)
    static func orb(_ S: [String: Any]) -> [String: Any] {
        var o = S["orb"] as? [String: Any] ?? [:]
        var r = (o["r"] as? [Any] ?? []).map { $0 as? [String: Any] ?? [:] }
        if r.count != 8 { r = (0..<8).map { _ in ["s": Array(repeating: 0, count: 16), "l": 16, "rot": 0] } }
        for c in 0..<8 {
            var s = (r[c]["s"] as? [Any] ?? []).map { max(0, min(2, Int(num($0, 0)))) }
            while s.count < 16 { s.append(0) }
            r[c]["s"] = Array(s.prefix(16)); r[c]["l"] = max(1, min(16, Int(num(r[c]["l"], 16)))); r[c]["rot"] = Int(num(r[c]["rot"], 0))
        }
        o["r"] = r
        if o["lc"] == nil { o["lc"] = 20 }; if o["lv"] == nil { o["lv"] = 1 }; if o["mu"] == nil { o["mu"] = 0 }
        if o["v"] == nil { o["v"] = "c" }; if o["sty"] == nil { o["sty"] = 0 }; if o["fe"] == nil { o["fe"] = 0 }
        return o
    }
    private func ring(_ c: Int) -> (s: [Int], l: Int, rot: Int) {
        let R = (Self.orb(p.S)["r"] as! [[String: Any]])[c]
        return (R["s"] as! [Int], R["l"] as! Int, R["rot"] as! Int)
    }
    private func setOrb(_ f: (inout [String: Any]) -> Void) {
        p.edit { S in var o = OrbitView.orb(S); f(&o); S["orb"] = o }
    }
    private func setRing(_ c: Int, _ f: (inout [String: Any]) -> Void) {
        setOrb { o in var r = o["r"] as! [[String: Any]]; f(&r[c]); o["r"] = r }
    }
    static func euclid(_ k: Int, _ n: Int, _ rot: Int) -> [Int] {
        var a = (0..<n).map { i in k > 0 && (i * k) % n < k ? 1 : 0 }
        if rot != 0 { let m = ((rot % n) + n) % n; a = Array(a[(n - m)...] + a[..<(n - m)]) }
        return a
    }
    static var kitName: String { ((StudioProject.current.S["dunk"] as? [String: Any])?["kit"] as? String) ?? "Lo-Fi" }
    static func isMuted(_ S: [String: Any]) -> Bool { num((S["orb"] as? [String: Any])?["mu"], 0) > 0 }

    // MARK: geometri
    private var circleRect: NSRect { let w = min(bounds.width - 40, 300); return NSRect(x: (bounds.width - w) / 2, y: 44, width: w, height: w) }
    private func dotPos(_ c: Int, _ q: Int, _ L: Int) -> NSPoint {
        let cr = circleRect, rMax = cr.width / 2 - 8, rMin = rMax * 0.34
        let r = rMax - CGFloat(c) * (rMax - rMin) / 7
        let a = -CGFloat.pi / 2 + CGFloat(q) / CGFloat(L) * 2 * .pi
        return NSPoint(x: cr.midX + cos(a) * r, y: cr.midY + sin(a) * r)
    }
    /// Höjden innehållet behöver vid en viss bredd (cirkeln, rattarna, padsen, generatorn, fill).
    static func wantedHeight(_ width: CGFloat) -> CGFloat { 44 + min(width - 40, 300) + 14 + 52 + 18 + 98 + 16 + 3 * 26 + 30 + 36 + 70 }

    override func draw(_ dirtyRect: NSRect) {
        Theme.card.setFill(); dirtyRect.fill()
        hits.removeAll()
        let o = Self.orb(p.S)
        let view = (o["v"] as? String) == "e" ? "e" : "c"
        // CIRCLE / EDIT och kitet
        var x: CGFloat = 12
        for (id, t) in [("vc", "circle"), ("ve", "edit")] {
            let on = (id == "vc") == (view == "c")
            let r = NSRect(x: x, y: 8, width: 58, height: 24)
            (on ? Theme.text : Theme.pill).setFill(); NSBezierPath(roundedRect: r, xRadius: 5, yRadius: 5).fill()
            Theme.draw(t, at: NSPoint(x: r.midX, y: r.minY + 5), font: Theme.mono(10.5), color: on ? Theme.bg : Theme.text, center: true)
            hits.append((r, id)); x = r.maxX + 4
        }
        Theme.draw("kit", at: NSPoint(x: x + 10, y: 6), font: Theme.mono(8.5), color: Theme.faint)
        Theme.draw(Self.kitName, at: NSPoint(x: x + 10, y: 16), font: Theme.mono(11, medium: true), color: Theme.text, maxWidth: bounds.width - x - 20)

        let g = globalStep
        if view == "c" { drawCircle(o, g) } else { drawEdit(o, g) }
        var y = circleRect.maxY + 14
        // hits / rotate / length för den valda ringen
        let R = ring(sel), k = R.s.prefix(R.l).filter { $0 > 0 }.count
        let cw = (bounds.width - 24) / 3
        for (i, (lab, val)) in [("hits", k), ("rotate", R.rot), ("length", R.l)].enumerated() {
            let bx = 12 + CGFloat(i) * cw
            Theme.draw(lab, at: NSPoint(x: bx + cw / 2, y: y), font: Theme.mono(9), color: Theme.dim, center: true)
            let row = NSRect(x: bx + 4, y: y + 16, width: cw - 8, height: 26)
            for (dx, sg) in [(CGFloat(0), "-"), (row.width - 24, "+")] {
                let b = NSRect(x: row.minX + dx, y: row.minY + 1, width: 24, height: 24)
                Theme.pill.setFill(); NSBezierPath(roundedRect: b, xRadius: 5, yRadius: 5).fill()
                Theme.draw(sg == "-" ? "−" : "+", at: NSPoint(x: b.midX, y: b.minY + 4), font: Theme.mono(12), color: Theme.text, center: true)
                hits.append((b, lab + sg))
            }
            Theme.draw("\(val)", at: NSPoint(x: row.midX, y: row.minY + 3), font: Theme.dot(15), color: Theme.text, center: true)
        }
        y += 52
        Theme.draw("tap a ring to pick its sound · tap a dot: on, accent, off", at: NSPoint(x: bounds.width / 2, y: y), font: Theme.mono(8.5), color: Theme.faint, center: true)
        y += 18
        // padsen (4 × 2), som SEQ.3: tryck väljer ljudet
        let pw = (bounds.width - 24 - 12) / 4, ph: CGFloat = 40
        for c in 0..<8 {
            let col = [4, 5, 6, 7, 0, 1, 2, 3][c]   // SEQ.3: övre raden open hat, perc, toms, rim; nedre kick, snare, clap, hat
            let r = NSRect(x: 12 + CGFloat(c % 4) * (pw + 4), y: y + CGFloat(c / 4) * (ph + 4), width: pw, height: ph)
            let on = col == sel, tc = Theme.track(Tracks.ids.firstIndex(of: Self.map[col]) ?? 0)
            Theme.cell.setFill(); NSBezierPath(roundedRect: r, xRadius: 6, yRadius: 6).fill()
            if on { Theme.text.setStroke(); let b = NSBezierPath(roundedRect: r.insetBy(dx: 0.75, dy: 0.75), xRadius: 6, yRadius: 6); b.lineWidth = 1.5; b.stroke() }
            Theme.draw(Self.names[col], at: NSPoint(x: r.minX + 7, y: r.minY + 5), font: Theme.mono(9.5, medium: true), color: Theme.text, maxWidth: r.width - 18)
            let lit = g >= 0 && { let R = ring(col); return R.s[((g % R.l) + R.l) % R.l] > 0 }()
            (lit ? tc : tc.withAlphaComponent(0.5)).setFill(); NSBezierPath(ovalIn: NSRect(x: r.maxX - 10, y: r.minY + 7, width: 5, height: 5)).fill()
            hits.append((r, "pad\(col)"))
        }
        y += 2 * (ph + 4) + 10
        // generatorn
        Theme.draw("generator · style", at: NSPoint(x: 12, y: y), font: Theme.mono(8.5), color: Theme.dim)
        y += 16
        var gx: CGFloat = 12
        let sty = Int(num(o["sty"], 0))
        for (i, s) in OrbitGen.shared.styles.enumerated() {
            let w = NSAttributedString(string: s, attributes: Theme.attrs(Theme.mono(9.5), Theme.text)).size().width + 14
            if gx + w > bounds.width - 12 { gx = 12; y += 26 }
            let r = NSRect(x: gx, y: y, width: w, height: 22)
            (i == sty ? Theme.text : Theme.pill).setFill(); NSBezierPath(roundedRect: r, xRadius: 4, yRadius: 4).fill()
            Theme.draw(s, at: NSPoint(x: r.midX, y: r.minY + 5), font: Theme.mono(9.5), color: i == sty ? Theme.bg : Theme.text, center: true)
            hits.append((r, "sty\(i)")); gx = r.maxX + 4
        }
        y += 30
        gx = 12
        for (id, t) in [("genp", "new pattern"), ("gens", "new sound"), ("genb", "both"), ("clear", "clear")] {
            let w = NSAttributedString(string: t, attributes: Theme.attrs(Theme.mono(9.5), Theme.text)).size().width + 16
            let r = NSRect(x: gx, y: y, width: w, height: 24)
            (id == "clear" ? Theme.pill : Theme.accent).setFill(); NSBezierPath(roundedRect: r, xRadius: 4, yRadius: 4).fill()
            Theme.draw(t, at: NSPoint(x: r.midX, y: r.minY + 6), font: Theme.mono(9.5), color: id == "clear" ? Theme.text : Theme.bg, center: true)
            hits.append((r, id)); gx = r.maxX + 4
        }
        y += 36
        // fill och kedjan
        Theme.draw("fill · hold for a fill now", at: NSPoint(x: 12, y: y), font: Theme.mono(8.5), color: Theme.dim)
        let fe = Int(num(o["fe"], 0)), fh = num(o["fh"], 0) > 0
        let fr = NSRect(x: 12, y: y + 16, width: 60, height: 26)
        (fh ? Theme.accent : Theme.pill).setFill(); NSBezierPath(roundedRect: fr, xRadius: 5, yRadius: 5).fill()
        Theme.draw("fill", at: NSPoint(x: fr.midX, y: fr.minY + 6), font: Theme.mono(10.5), color: fh ? Theme.bg : Theme.text, center: true)
        hits.append((fr, "fill"))
        let ar = NSRect(x: fr.maxX + 6, y: y + 16, width: 74, height: 26)
        (fe > 0 ? Theme.text : Theme.pill).setFill(); NSBezierPath(roundedRect: ar, xRadius: 5, yRadius: 5).fill()
        Theme.draw(fe > 0 ? "auto \(fe)" : "auto off", at: NSPoint(x: ar.midX, y: ar.minY + 6), font: Theme.mono(10.5), color: fe > 0 ? Theme.bg : Theme.text, center: true)
        hits.append((ar, "auto"))
        let lc = num(o["lc"], 20), lv = num(o["lv"], 1)
        knob(NSPoint(x: bounds.width - 92, y: y + 28), "low cut", lc <= 20.5 ? "off" : "\(Int(lc))Hz", log(lc / 20) / log(100), "lc")
        knob(NSPoint(x: bounds.width - 36, y: y + 28), "level", lv <= 0.0001 ? "-inf" : String(format: "%.1fdB", 20 * log10(lv)), lv / 1.5, "lv")
    }

    private func knob(_ c: NSPoint, _ label: String, _ val: String, _ v: Double, _ id: String) {
        let r: CGFloat = 13, vv = CGFloat(max(0, min(1, v)))
        Theme.cellDot.setStroke()
        let bg = NSBezierPath.flippedArc(center: c, radius: r, from: 225, to: -45); bg.lineWidth = 3; bg.stroke()
        Theme.text.setStroke()
        let fg = NSBezierPath.flippedArc(center: c, radius: r, from: 225, to: 225 - 270 * vv); fg.lineWidth = 3; fg.stroke()
        Theme.draw(label, at: NSPoint(x: c.x, y: c.y - 30), font: Theme.mono(8.5), color: Theme.dim, center: true)
        Theme.draw(val, at: NSPoint(x: c.x, y: c.y + 17), font: Theme.mono(8.5), color: Theme.text, center: true)
        hits.append((NSRect(x: c.x - 18, y: c.y - 18, width: 36, height: 36), "k" + id))
    }

    private func drawCircle(_ o: [String: Any], _ g: Int) {
        let cr = circleRect
        // ringarnas spår
        for c in 0..<8 {
            let R = ring(c), tc = Theme.track(Tracks.ids.firstIndex(of: Self.map[c]) ?? 0)
            let a = dotPos(c, 0, 1), rad = hypot(a.x - cr.midX, a.y - cr.midY)
            (c == sel ? Theme.cardEdge.blended(withFraction: 0.4, of: Theme.text) ?? Theme.cardEdge : Theme.cardEdge).setStroke()
            let ring = NSBezierPath(ovalIn: NSRect(x: cr.midX - rad, y: cr.midY - rad, width: rad * 2, height: rad * 2)); ring.lineWidth = c == sel ? 1.2 : 0.8; ring.stroke()
            let cur = g >= 0 ? ((g % R.l) + R.l) % R.l : -1
            for q in 0..<R.l {
                let pt = dotPos(c, q, R.l), v = R.s[q], isCur = q == cur
                let d: CGFloat = v > 0 ? (isCur ? 5.2 : 4.2) : 2.2
                (v > 0 ? tc : (isCur ? Theme.dim : Theme.cellDot)).setFill()
                NSBezierPath(ovalIn: NSRect(x: pt.x - d, y: pt.y - d, width: d * 2, height: d * 2)).fill()
                if v == 2 { (isCur ? Theme.text : tc).setStroke(); let b = NSBezierPath(ovalIn: NSRect(x: pt.x - d - 2.6, y: pt.y - d - 2.6, width: (d + 2.6) * 2, height: (d + 2.6) * 2)); b.lineWidth = 1.2; b.stroke() }
            }
        }
        // mitten: slag / längd och ljudet
        let R = ring(sel), k = R.s.prefix(R.l).filter { $0 > 0 }.count
        Theme.draw("\(k)/\(R.l)", at: NSPoint(x: cr.midX, y: cr.midY - 15), font: Theme.dot(22), color: Theme.text, center: true)
        Theme.draw(Self.names[sel], at: NSPoint(x: cr.midX, y: cr.midY + 12), font: Theme.mono(9), color: Theme.dim, center: true)
    }

    /// EDIT: ringarna som rader med 16 steg (som pattern-kortet), längden dimmar stegen efter.
    private func drawEdit(_ o: [String: Any], _ g: Int) {
        let cr = circleRect, rh = cr.height / 8, cw = (cr.width - 56) / 16
        for c in 0..<8 {
            let R = ring(c), tc = Theme.track(Tracks.ids.firstIndex(of: Self.map[c]) ?? 0)
            let y = cr.minY + CGFloat(c) * rh
            Theme.draw(Self.names[c], at: NSPoint(x: cr.minX, y: y + rh / 2 - 7), font: Theme.mono(9, medium: c == sel), color: c == sel ? tc : Theme.text, maxWidth: 52)
            let cur = g >= 0 ? ((g % R.l) + R.l) % R.l : -1
            for q in 0..<16 {
                let r = NSRect(x: cr.minX + 56 + CGFloat(q) * cw + 1, y: y + 3, width: cw - 2, height: rh - 6)
                StepGridView.drawPad(r, color: tc, value: q < R.l ? R.s[q] : 0, vel: 0.9, playing: q == cur, dim: q >= R.l)
            }
        }
    }

    // MARK: mus
    override func mouseDown(with event: NSEvent) {
        let pt = convert(event.locationInWindow, from: nil)
        let view = (Self.orb(p.S)["v"] as? String) == "e" ? "e" : "c"
        if circleRect.insetBy(dx: -6, dy: -6).contains(pt) { circleClick(pt, view); return }
        guard let id = hits.first(where: { $0.0.contains(pt) })?.1 else { return }
        if id.hasPrefix("pad") { sel = Int(id.dropFirst(3)) ?? 0; needsDisplay = true; return }
        if id.hasPrefix("sty") { p.checkpoint(); setOrb { $0["sty"] = Int(id.dropFirst(3)) ?? 0 }; p.commit(); return }
        if id.hasPrefix("k") { let o = Self.orb(p.S); p.checkpoint(); knobDrag = (id, pt.y, id == "klc" ? log(num(o["lc"], 20) / 20) / log(100) : num(o["lv"], 1) / 1.5); return }
        let o = Self.orb(p.S), sty = Int(num(o["sty"], 0))
        switch id {
        case "vc", "ve": p.checkpoint(); setOrb { $0["v"] = id == "ve" ? "e" : "c" }; p.commit()
        case "genp": OrbitGen.shared.generate("p", style: sty)
        case "gens": OrbitGen.shared.generate("s", style: sty)
        case "genb": OrbitGen.shared.generate("b", style: sty)
        case "clear": p.checkpoint(); setOrb { o in o["r"] = (0..<8).map { _ in ["s": Array(repeating: 0, count: 16), "l": 16, "rot": 0] as [String: Any] } }; p.commit()
        case "fill": setOrb { $0["fh"] = 1 }; p.commit()
        case "auto":
            p.checkpoint(); let fe = Int(num(o["fe"], 0)); let nx = [0: 2, 2: 4, 4: 8, 8: 0][fe] ?? 0
            setOrb { $0["fe"] = nx }; p.commit()
        default:
            let R = ring(sel), k = R.s.prefix(R.l).filter { $0 > 0 }.count
            var nk = k, nr = R.rot, nl = R.l
            switch id {
            case "hits-": nk = max(0, k - 1); case "hits+": nk = min(R.l, k + 1)
            case "rotate-": nr = R.rot - 1; case "rotate+": nr = R.rot + 1
            case "length-": nl = max(1, R.l - 1); case "length+": nl = min(16, R.l + 1)
            default: return
            }
            nk = min(nk, nl)
            p.checkpoint()
            setRing(sel) { r in
                let e = OrbitView.euclid(nk, nl, nr)
                r["s"] = (0..<16).map { $0 < nl ? e[$0] : 0 }; r["l"] = nl; r["rot"] = nr
            }
            p.commit()
        }
    }
    override func mouseDragged(with event: NSEvent) {
        guard let k = knobDrag else { return }
        let pt = convert(event.locationInWindow, from: nil)
        let v = max(0, min(1, k.v + Double(k.y - pt.y) / 150))
        if k.id == "klc" { let hz = 20 * pow(100, v); setOrb { $0["lc"] = hz < 21 ? 20 : hz.rounded() } }
        else { setOrb { $0["lv"] = (v * 1.5 * 100).rounded() / 100 } }
        p.commit()
    }
    override func mouseUp(with event: NSEvent) {
        knobDrag = nil
        if num(Self.orb(p.S)["fh"], 0) > 0 { setOrb { $0["fh"] = 0 }; p.commit() }   // fill bara medan den hålls
    }

    private func circleClick(_ pt: NSPoint, _ view: String) {
        if view == "e" {
            let cr = circleRect, rh = cr.height / 8, cw = (cr.width - 56) / 16
            let c = Int((pt.y - cr.minY) / rh), q = Int((pt.x - cr.minX - 56) / cw)
            guard c >= 0, c < 8 else { return }
            sel = c
            if pt.x >= cr.minX + 56, q >= 0, q < ring(c).l { toggle(c, q) } else { needsDisplay = true }
            return
        }
        // närmaste prick; annars närmaste ring (väljer ljudet)
        var best: (c: Int, q: Int, d: CGFloat) = (-1, -1, 1e9)
        for c in 0..<8 { let L = ring(c).l; for q in 0..<L { let d = hypot(dotPos(c, q, L).x - pt.x, dotPos(c, q, L).y - pt.y); if d < best.d { best = (c, q, d) } } }
        if best.d <= 8 { sel = best.c; toggle(best.c, best.q); return }
        let cr = circleRect, rad = hypot(pt.x - cr.midX, pt.y - cr.midY), rMax = cr.width / 2 - 8, rMin = rMax * 0.34
        let c = Int(((rMax - rad) / ((rMax - rMin) / 7)).rounded())
        if c >= 0 && c < 8 { sel = c; needsDisplay = true }
    }
    private func toggle(_ c: Int, _ q: Int) {
        p.checkpoint()
        setRing(c) { r in var s = r["s"] as? [Int] ?? Array(repeating: 0, count: 16); s[q] = (s[q] + 1) % 3; r["s"] = s }
        p.commit()
    }
}
