import AppKit

/// Mixern i "Dot desk"-stil (Victorys mixerskiss): grupper DRUMS och SYNTHS, numrerade kanaler i BLONDA Dot,
/// prickmätare med vit faderknapp ovanpå, en rattring för space (rum), pan-streck, M/S, och master som gult kort.
/// Fader = nivå (S.params.level), ratt = space, pan-strecket = pan. Dra; dubbelklick = standard; shift = fint.
/// Samma vy i huvudfönstret och i det egna mixerfönstret (andra skärmen); båda läser och skriver samma projekt.
final class MixerView: NSView {
    private var p: StudioProject { StudioProject.current }
    private enum Drag { case none, level(Int, Double, CGFloat), pan(Int, Double, CGFloat), space(Int, Double, CGFloat), master(Double, CGFloat) }
    private var drag = Drag.none

    override var isFlipped: Bool { true }

    override init(frame: NSRect) {
        super.init(frame: frame)
        NotificationCenter.default.addObserver(self, selector: #selector(redraw), name: StudioProject.changed, object: nil)
        NotificationCenter.default.addObserver(self, selector: #selector(redraw), name: StudioProject.selectionChanged, object: nil)
        NotificationCenter.default.addObserver(self, selector: #selector(redraw), name: PlayClock.tick, object: nil)
    }
    required init?(coder: NSCoder) { fatalError() }
    @objc private func redraw() { if !isHiddenOrHasHiddenAncestor { needsDisplay = true } }

    // kanalfärger ur mixerskissen
    static let colors: [String: NSColor] = {
        func c(_ h: UInt32) -> NSColor { NSColor(srgbRed: CGFloat(h >> 16 & 255) / 255, green: CGFloat(h >> 8 & 255) / 255, blue: CGFloat(h & 255) / 255, alpha: 1) }
        return ["kick": c(0xE8E8E4), "snare": c(0x9DAAD8), "clap": c(0x9FD8BC), "hat": c(0xBDBDB8), "ohat": c(0xE8DCA4), "perc": c(0xE8BFA4),
                "tom": c(0xDCB4A4), "rim": c(0xA8B8E8), "shaker": c(0xA8DCC0), "bell": c(0xECD39C), "conga": c(0xE8BFA4), "clave": c(0xA8B8E8),
                "snap": c(0x9FD8BC), "tick": c(0xBDBDB8), "kick2": c(0xE8E8E4), "snare2": c(0x9DAAD8),
                "bass": c(0xE8A4A4), "keys": c(0xECB8B8), "lead": c(0x8CD0B4), "pad": c(0xC0B8EC),
                "syn5": c(0xE8A4A4), "syn6": c(0xECB8B8), "syn7": c(0x8CD0B4), "syn8": c(0xC0B8EC)]
    }()
    static func color(_ t: Int) -> NSColor { colors[Tracks.ids[t]] ?? Theme.text }

    // MARK: geometri
    private static let headH: CGFloat = 52, groupH: CGFloat = 24, masterW: CGFloat = 150, gap: CGFloat = 4, groupGap: CGFloat = 14
    private struct Card { let t: Int; let rect: NSRect; var num, knob, pan, fader, mute, solo, name: NSRect }
    private func layoutCards() -> (cards: [Card], groups: [(String, NSRect)], master: NSRect) {
        let drums = p.visibleDrums, syn = p.visibleTracks.filter { Tracks.isMel($0) }
        let m = NSRect(x: bounds.maxX - 14 - Self.masterW, y: Self.headH, width: Self.masterW, height: bounds.height - Self.headH - 12)
        let avail = m.minX - 14 - 14 - Self.groupGap
        let n = CGFloat(drums.count + syn.count)
        let w = max(40, min(86, (avail - Self.gap * (n - 2)) / n))
        var cards: [Card] = [], groups: [(String, NSRect)] = []
        var x: CGFloat = 14
        let top = Self.headH + Self.groupH, h = bounds.height - top - 12
        for (gi, (name, list)) in [("DRUMS", drums), ("SYNTHS", syn)].enumerated() {
            if gi > 0 { x += Self.groupGap }
            let gx = x
            for t in list {
                let r = NSRect(x: x, y: top, width: w, height: h)
                let num = NSRect(x: r.minX, y: r.minY + 8, width: w, height: 20)
                let knob = NSRect(x: r.midX - 17, y: r.minY + 32, width: 34, height: 34)
                let pan = NSRect(x: r.minX + 8, y: r.minY + 84, width: w - 16, height: 6)
                let bottomH: CGFloat = 70
                let fader = NSRect(x: r.midX - 14, y: r.minY + 100, width: 28, height: max(40, h - 100 - bottomH))
                let ms = NSRect(x: r.midX - 21, y: r.maxY - 46, width: 19, height: 19)
                cards.append(Card(t: t, rect: r, num: num, knob: knob, pan: pan, fader: fader, mute: ms, solo: ms.offsetBy(dx: 23, dy: 0),
                                  name: NSRect(x: r.minX + 2, y: r.maxY - 22, width: w - 4, height: 16)))
                x += w + Self.gap
            }
            groups.append((name, NSRect(x: gx, y: Self.headH, width: max(0, x - Self.gap - gx), height: Self.groupH)))
        }
        return (cards, groups, m)
    }
    private func faderY(_ v: Double, _ f: NSRect) -> CGFloat { f.maxY - 6 - CGFloat(max(0, min(1, v))) * (f.height - 12) }
    private func levelAt(_ y: CGFloat, _ f: NSRect) -> Double { Double(max(0, min(1, (f.maxY - 6 - y) / (f.height - 12)))) }
    /// SEQ.3:s nivå 0..1 visad som dB mot standardnivån 0,5.
    private func dbText(_ v: Double) -> String { v <= 0.001 ? "-inf" : String(format: "%.1f", 20 * log10(v / 0.5)) }

    // MARK: ritning
    override func draw(_ dirtyRect: NSRect) {
        NSColor(srgbRed: 0.059, green: 0.063, blue: 0.059, alpha: 1).setFill(); bounds.fill()
        let L = layoutCards()
        // rubrik
        Theme.draw("MIX", at: NSPoint(x: 14, y: 10), font: Theme.dot(30), color: Theme.accent)
        Theme.draw("\(L.cards.count) channels · drag faders and knobs · double-click: back to default", at: NSPoint(x: 92, y: 24), font: Theme.mono(10), color: Theme.dim)
        let mv = PlayClock.shared.master
        let mdb = mv > 0.0001 ? String(format: "%.1f", 20 * log10(mv)) : "-inf"
        let mw = NSAttributedString(string: mdb, attributes: Theme.attrs(Theme.dot(22), Theme.accent)).size().width
        Theme.draw(mdb, at: NSPoint(x: bounds.maxX - 14 - mw - 40, y: 14), font: Theme.dot(22), color: Theme.accent)
        Theme.draw("peak", at: NSPoint(x: bounds.maxX - 14 - 34, y: 24), font: Theme.mono(10), color: Theme.dim)
        // grupper
        for (name, r) in L.groups where r.width > 0 {
            Theme.draw(name, at: NSPoint(x: r.minX, y: r.minY + 3), font: Theme.dot(15), color: Theme.accent)
            let tw = NSAttributedString(string: name, attributes: Theme.attrs(Theme.dot(15), Theme.accent)).size().width
            NSColor(white: 1, alpha: 0.1).setFill(); NSRect(x: r.minX + tw + 8, y: r.minY + 11, width: max(0, r.width - tw - 8), height: 1).fill()
        }
        let meters = PlayClock.shared.meters
        for (i, c) in L.cards.enumerated() { drawCard(c, index: i, meter: meters[c.t]) }
        drawMaster(L.master, peak: mv)
    }

    private func dots(in r: NSRect, frac: CGFloat, on: NSColor, off: NSColor, pitch: CGFloat = 7, radius: CGFloat = 1.5) {
        let cols = max(1, Int(r.width / pitch)), rows = max(1, Int(r.height / pitch))
        let x0 = r.midX - CGFloat(cols - 1) * pitch / 2
        let lit = Int((CGFloat(rows) * max(0, min(1, frac))).rounded())
        for row in 0..<rows {
            let y = r.maxY - pitch / 2 - CGFloat(row) * pitch
            (row < lit ? on : off).setFill()
            for col in 0..<cols { NSBezierPath(ovalIn: NSRect(x: x0 + CGFloat(col) * pitch - radius, y: y - radius, width: radius * 2, height: radius * 2)).fill() }
        }
    }

    private func drawCard(_ c: Card, index: Int, meter: Double) {
        let t = c.t, sel = t == p.editTrack, col = Self.color(t)
        let bg = NSBezierPath(roundedRect: c.rect, xRadius: 10, yRadius: 10)
        NSColor(srgbRed: 0.09, green: 0.094, blue: 0.09, alpha: 1).setFill(); bg.fill()
        if sel { Theme.accent.setStroke(); let b = NSBezierPath(roundedRect: c.rect.insetBy(dx: 0.5, dy: 0.5), xRadius: 10, yRadius: 10); b.lineWidth = 1; b.stroke() }
        Theme.draw(String(format: "%02d", index + 1), at: NSPoint(x: c.num.midX, y: c.num.minY), font: Theme.dot(17), color: col, center: true)
        // space-ratten
        let space = p.param(t, "space")
        let k = c.knob, cx = k.midX, cy = k.midY, rad: CGFloat = 13
        let track = NSBezierPath(); track.appendArc(withCenter: NSPoint(x: cx, y: cy), radius: rad, startAngle: 230, endAngle: -50, clockwise: true)
        track.lineWidth = 3.5; NSColor(white: 1, alpha: 0.1).setStroke(); track.setLineDash([1.6, 2.5], count: 2, phase: 0); track.stroke()
        if space > 0.001 {
            let a = NSBezierPath(); a.appendArc(withCenter: NSPoint(x: cx, y: cy), radius: rad, startAngle: 230, endAngle: 230 - 280 * CGFloat(min(1, space)), clockwise: true)
            a.lineWidth = 3.5; col.setStroke(); a.stroke()
        }
        Theme.draw("space", at: NSPoint(x: c.rect.midX, y: k.maxY + 1), font: Theme.mono(9), color: Theme.dim, center: true)
        // pan-strecket
        let pan = p.param(t, "pan")
        NSColor(white: 1, alpha: 0.1).setFill(); NSRect(x: c.pan.minX, y: c.pan.midY - 0.5, width: c.pan.width, height: 1).fill()
        let px = c.pan.midX + CGFloat(pan) * c.pan.width / 2
        NSColor(white: 0.91, alpha: 1).setFill(); NSRect(x: px - 1, y: c.pan.minY, width: 2, height: c.pan.height).fill()
        // prickmätare + faderknapp
        var frac: CGFloat = 0
        if meter > 0.0001 { frac = CGFloat(max(0, min(1, (20 * log10(meter) + 48) / 54))) }
        dots(in: c.fader, frac: frac, on: Theme.accent, off: NSColor(white: 1, alpha: 0.1))
        let lv = p.param(t, "level"), fy = faderY(lv, c.fader)
        let cap = NSRect(x: c.fader.minX - 6, y: fy - 6, width: c.fader.width + 12, height: 12)
        NSColor(white: 0.91, alpha: 1).setFill(); NSBezierPath(roundedRect: cap, xRadius: 6, yRadius: 6).fill()
        Theme.draw(dbText(lv), at: NSPoint(x: c.rect.midX, y: c.fader.maxY + 4), font: Theme.mono(11), color: Theme.text, center: true)
        // M / S
        let mOn = p.isMuted(t), sOn = p.isSolo(t)
        (mOn ? Theme.red : NSColor(white: 1, alpha: 0.1)).setFill(); NSBezierPath(roundedRect: c.mute, xRadius: 5, yRadius: 5).fill()
        Theme.draw("M", at: NSPoint(x: c.mute.midX, y: c.mute.minY + 3), font: Theme.mono(9, medium: true), color: mOn ? Theme.bg : Theme.dim, center: true)
        (sOn ? Theme.accent : NSColor(white: 1, alpha: 0.1)).setFill(); NSBezierPath(roundedRect: c.solo, xRadius: 5, yRadius: 5).fill()
        Theme.draw("S", at: NSPoint(x: c.solo.midX, y: c.solo.minY + 3), font: Theme.mono(9, medium: true), color: sOn ? Theme.bg : Theme.dim, center: true)
        Theme.draw(Tracks.ids[t], at: NSPoint(x: c.name.midX, y: c.name.minY), font: Theme.mono(10), color: Theme.text, center: true, maxWidth: c.name.width)
    }

    private func drawMaster(_ m: NSRect, peak: Double) {
        Theme.accent.setFill(); NSBezierPath(roundedRect: m, xRadius: 14, yRadius: 14).fill()
        let ink = NSColor(srgbRed: 0.067, green: 0.067, blue: 0.067, alpha: 1)
        Theme.draw("MASTER", at: NSPoint(x: m.minX + 12, y: m.minY + 10), font: Theme.dot(20), color: ink)
        let meterR = NSRect(x: m.minX + 26, y: m.minY + 44, width: 32, height: m.height - 140)
        var frac: CGFloat = 0
        if peak > 0.0001 { frac = CGFloat(max(0, min(1, (20 * log10(peak) + 48) / 54))) }
        dots(in: meterR, frac: frac, on: ink, off: ink.withAlphaComponent(0.18), pitch: 8, radius: 1.8)
        let fader = NSRect(x: m.maxX - 52, y: m.minY + 44, width: 26, height: m.height - 140)
        ink.withAlphaComponent(0.2).setFill(); NSRect(x: fader.midX - 2, y: fader.minY, width: 4, height: fader.height).fill()
        let fy = faderY(p.masterVol, fader)
        ink.setFill(); NSBezierPath(roundedRect: NSRect(x: fader.minX - 4, y: fy - 6, width: fader.width + 8, height: 12), xRadius: 6, yRadius: 6).fill()
        let v = p.masterVol
        let s = v <= 0.001 ? "-inf" : String(format: "%.1f", 20 * log10(v / 0.75))
        Theme.draw(s, at: NSPoint(x: m.midX, y: m.maxY - 86), font: Theme.dot(30), color: ink, center: true)
        Theme.draw("volume", at: NSPoint(x: m.midX, y: m.maxY - 46), font: Theme.mono(10), color: ink, center: true)
        Theme.draw("double-click: 0 dB", at: NSPoint(x: m.midX, y: m.maxY - 28), font: Theme.mono(9), color: ink.withAlphaComponent(0.6), center: true)
    }
    private func masterFader(_ m: NSRect) -> NSRect { NSRect(x: m.maxX - 52, y: m.minY + 44, width: 26, height: m.height - 140) }

    // MARK: mus
    override func mouseDown(with event: NSEvent) {
        let pt = convert(event.locationInWindow, from: nil)
        let L = layoutCards()
        if let c = L.cards.first(where: { $0.rect.contains(pt) }) {
            let t = c.t
            p.editTrack = t
            if c.mute.contains(pt) { p.checkpoint(); p.setMuted(t, !p.isMuted(t)); p.commit(); return }
            if c.solo.contains(pt) { p.checkpoint(); p.setSolo(t, !p.isSolo(t)); p.commit(); return }
            if c.knob.insetBy(dx: -6, dy: -6).contains(pt) {
                p.checkpoint()
                if event.clickCount == 2 { p.setParam(t, "space", 0); p.commit(); return }
                drag = .space(t, p.param(t, "space"), pt.y); return
            }
            if c.pan.insetBy(dx: 0, dy: -7).contains(pt) {
                p.checkpoint()
                if event.clickCount == 2 { p.setParam(t, "pan", 0); p.commit(); return }
                drag = .pan(t, p.param(t, "pan"), pt.x); return
            }
            if c.fader.insetBy(dx: -8, dy: -8).contains(pt) {
                p.checkpoint()
                if event.clickCount == 2 { p.setParam(t, "level", 0.5); p.commit(); return }
                if abs(pt.y - faderY(p.param(t, "level"), c.fader)) > 8 { p.setParam(t, "level", levelAt(pt.y, c.fader)); p.commit() }
                drag = .level(t, p.param(t, "level"), pt.y); return
            }
            return
        }
        let f = masterFader(L.master)
        if L.master.contains(pt) {
            p.checkpoint()
            if event.clickCount == 2 { p.masterVol = 0.75; p.commit(); return }
            if f.insetBy(dx: -10, dy: -8).contains(pt), abs(pt.y - faderY(p.masterVol, f)) > 8 { p.masterVol = levelAt(pt.y, f); p.commit() }
            drag = .master(p.masterVol, pt.y)
        }
    }

    override func mouseDragged(with event: NSEvent) {
        let pt = convert(event.locationInWindow, from: nil)
        let k: Double = event.modifierFlags.contains(.shift) ? 0.2 : 1
        let L = layoutCards()
        let fh = Double(max(40, (L.cards.first?.fader.height ?? 200) - 12))
        switch drag {
        case .level(let t, let v0, let y0): p.setParam(t, "level", max(0, min(1, v0 + Double(y0 - pt.y) / fh * k))); p.commit()
        case .pan(let t, let v0, let x0):
            let w = Double(max(20, (L.cards.first?.pan.width ?? 40)))
            p.setParam(t, "pan", max(-1, min(1, v0 + Double(pt.x - x0) / (w / 2) * k))); p.commit()
        case .space(let t, let v0, let y0): p.setParam(t, "space", max(0, min(1, v0 + Double(y0 - pt.y) / 150 * k))); p.commit()
        case .master(let v0, let y0):
            let mh = Double(max(40, masterFader(L.master).height - 12))
            p.masterVol = max(0, min(1, v0 + Double(y0 - pt.y) / mh * k)); p.commit()
        case .none: break
        }
    }
    override func mouseUp(with event: NSEvent) { drag = .none }
}
