import AppKit

/// Mixern: en kanal per synligt spår + master. Fader = nivå, stapeln överst = panorering, M/S = tysta/solo.
/// Dubbelklick på fader/pan: tillbaka till standard. Samma vy används i huvudfönstret och i ett eget fönster
/// (som kan ligga på en andra skärm); båda läser och skriver samma projekt.
final class MixerView: NSView {
    private var p: StudioProject { StudioProject.current }
    private enum Drag { case none, level(Int, Double, CGFloat), pan(Int, Double, CGFloat), master(Double, CGFloat) }
    private var drag = Drag.none

    override var isFlipped: Bool { true }

    override init(frame: NSRect) {
        super.init(frame: frame)
        NotificationCenter.default.addObserver(self, selector: #selector(redraw), name: StudioProject.changed, object: nil)
        NotificationCenter.default.addObserver(self, selector: #selector(redraw), name: StudioProject.selectionChanged, object: nil)
        NotificationCenter.default.addObserver(self, selector: #selector(redraw), name: PlayClock.tick, object: nil)
    }
    required init?(coder: NSCoder) { fatalError() }
    @objc private func redraw() { needsDisplay = true }

    private var stripW: CGFloat { max(54, min(78, (bounds.width - 24) / CGFloat(p.visibleTracks.count + 1))) }
    private func stripX(_ i: Int) -> CGFloat { 12 + CGFloat(i) * stripW }
    private struct Parts { var name, pan, mute, solo, fader, meter: NSRect }
    private func parts(_ x: CGFloat) -> Parts {
        let w = stripW - 6
        let name = NSRect(x: x, y: 8, width: w, height: 16)
        let pan = NSRect(x: x + 4, y: 30, width: w - 8, height: 8)
        let mute = NSRect(x: x + 4, y: 46, width: (w - 12) / 2, height: 18)
        let solo = NSRect(x: mute.maxX + 4, y: 46, width: (w - 12) / 2, height: 18)
        let fh = max(60, bounds.height - 100)
        let fader = NSRect(x: x + w / 2 - 14, y: 74, width: 18, height: fh)
        let meter = NSRect(x: fader.maxX + 5, y: 74, width: 5, height: fh)
        return Parts(name: name, pan: pan, mute: mute, solo: solo, fader: fader, meter: meter)
    }
    /// Fader-skalan: nivå 0..1 (SEQ.3:s level) uppifrån och ned.
    private func faderY(_ v: Double, _ r: NSRect) -> CGFloat { r.maxY - CGFloat(max(0, min(1, v))) * r.height }

    override func draw(_ dirtyRect: NSRect) {
        Theme.bg.setFill(); dirtyRect.fill()
        let tracks = p.visibleTracks
        let meters = PlayClock.shared.meters
        for (i, t) in tracks.enumerated() {
            let x = stripX(i)
            let sel = t == p.editTrack
            if sel { Theme.panel2.setFill(); NSBezierPath(roundedRect: NSRect(x: x - 3, y: 3, width: stripW, height: bounds.height - 6), xRadius: 6, yRadius: 6).fill() }
            drawStrip(x: x, name: Tracks.name(t), color: Tracks.isMel(t) ? Theme.pink : Theme.accent, level: p.param(t, "level"), pan: p.param(t, "pan"),
                      mute: p.isMuted(t), solo: p.isSolo(t), meter: meters[t], selected: sel, showMS: true)
        }
        let mx = stripX(tracks.count) + 8
        Theme.line.setFill(); NSRect(x: mx - 8, y: 8, width: 1, height: bounds.height - 16).fill()
        drawStrip(x: mx, name: "MASTER", color: Theme.text, level: p.masterVol, pan: nil, mute: false, solo: false, meter: PlayClock.shared.master, selected: false, showMS: false)
    }

    private func drawStrip(x: CGFloat, name: String, color: NSColor, level: Double, pan: Double?, mute: Bool, solo: Bool, meter: Double, selected: Bool, showMS: Bool) {
        let P = parts(x)
        Theme.draw(name, at: NSPoint(x: P.name.midX, y: P.name.minY), font: Theme.mono(10.5, medium: selected), color: selected ? Theme.text : Theme.dim, center: true, maxWidth: P.name.width)
        if let pan {
            Theme.panel2.setFill(); NSBezierPath(roundedRect: P.pan, xRadius: 3, yRadius: 3).fill()
            let cx = P.pan.midX, px = P.pan.midX + CGFloat(pan) * P.pan.width / 2
            color.setFill(); NSRect(x: min(cx, px), y: P.pan.minY + 1, width: max(1.5, abs(px - cx)), height: P.pan.height - 2).fill()
            Theme.text.setFill(); NSRect(x: px - 1, y: P.pan.minY - 1, width: 2, height: P.pan.height + 2).fill()
        }
        if showMS {
            (mute ? Theme.red : Theme.panel2).setFill(); NSBezierPath(roundedRect: P.mute, xRadius: 3, yRadius: 3).fill()
            Theme.draw("M", at: NSPoint(x: P.mute.midX, y: P.mute.minY + 2), font: Theme.mono(10, medium: true), color: mute ? Theme.bg : Theme.dim, center: true)
            (solo ? Theme.accent : Theme.panel2).setFill(); NSBezierPath(roundedRect: P.solo, xRadius: 3, yRadius: 3).fill()
            Theme.draw("S", at: NSPoint(x: P.solo.midX, y: P.solo.minY + 2), font: Theme.mono(10, medium: true), color: solo ? Theme.bg : Theme.dim, center: true)
        }
        // fader
        let f = P.fader
        Theme.panel2.setFill(); NSBezierPath(roundedRect: NSRect(x: f.midX - 2, y: f.minY, width: 4, height: f.height), xRadius: 2, yRadius: 2).fill()
        let y = faderY(level, f)
        color.withAlphaComponent(0.55).setFill(); NSRect(x: f.midX - 2, y: y, width: 4, height: f.maxY - y).fill()
        let knob = NSRect(x: f.minX, y: y - 6, width: f.width, height: 12)
        Theme.text.setFill(); NSBezierPath(roundedRect: knob, xRadius: 3, yRadius: 3).fill()
        Theme.bg.setFill(); NSRect(x: knob.minX + 3, y: knob.midY - 0.5, width: knob.width - 6, height: 1).fill()
        // mätare (logaritmisk: -48 dB .. +6 dB)
        let m = P.meter
        Theme.panel2.setFill(); m.fill()
        if meter > 0.0001 {
            let db = 20 * log10(meter)
            let frac = CGFloat(max(0, min(1, (db + 48) / 54)))
            let h = frac * m.height
            (db > -0.3 ? Theme.red : db > -6 ? Theme.accent : color).setFill()
            NSRect(x: m.minX, y: m.maxY - h, width: m.width, height: h).fill()
        }
        let zero = m.maxY - CGFloat(48.0 / 54.0) * m.height
        Theme.lineStrong.setFill(); NSRect(x: m.minX - 2, y: zero, width: m.width + 4, height: 1).fill()
        Theme.draw(String(format: "%.0f", level * 100), at: NSPoint(x: P.name.midX, y: f.maxY + 6), font: Theme.mono(10), color: Theme.faint, center: true)
    }

    override func mouseDown(with event: NSEvent) {
        let pt = convert(event.locationInWindow, from: nil)
        let tracks = p.visibleTracks
        let i = Int(floor((pt.x - 12) / stripW))
        if i >= 0 && i < tracks.count {
            let t = tracks[i], P = parts(stripX(i))
            p.editTrack = t
            if P.mute.contains(pt) { p.checkpoint(); p.setMuted(t, !p.isMuted(t)); p.commit(); return }
            if P.solo.contains(pt) { p.checkpoint(); p.setSolo(t, !p.isSolo(t)); p.commit(); return }
            if P.pan.insetBy(dx: -4, dy: -6).contains(pt) {
                p.checkpoint()
                if event.clickCount == 2 { p.setParam(t, "pan", 0); p.commit(); return }
                drag = .pan(t, p.param(t, "pan"), pt.x); return
            }
            if P.fader.insetBy(dx: -10, dy: -8).contains(pt) {
                p.checkpoint()
                if event.clickCount == 2 { p.setParam(t, "level", 0.5); p.commit(); return }
                if abs(pt.y - faderY(p.param(t, "level"), P.fader)) > 8 { p.setParam(t, "level", levelAt(pt.y, P.fader)); p.commit() }   // klick bredvid knappen: hoppa dit
                drag = .level(t, p.param(t, "level"), pt.y); return
            }
            return
        }
        let P = parts(stripX(tracks.count) + 8)
        if P.fader.insetBy(dx: -10, dy: -8).contains(pt) {
            p.checkpoint()
            if event.clickCount == 2 { p.masterVol = 0.75; p.commit(); return }
            if abs(pt.y - faderY(p.masterVol, P.fader)) > 8 { p.masterVol = levelAt(pt.y, P.fader); p.commit() }
            drag = .master(p.masterVol, pt.y)
        }
    }
    private func levelAt(_ y: CGFloat, _ f: NSRect) -> Double { Double(max(0, min(1, (f.maxY - y) / f.height))) }

    override func mouseDragged(with event: NSEvent) {
        let pt = convert(event.locationInWindow, from: nil)
        let fineK: Double = event.modifierFlags.contains(.shift) ? 0.2 : 1
        let fh = Double(max(60, bounds.height - 100))
        switch drag {
        case .level(let t, let v0, let y0):
            p.setParam(t, "level", max(0, min(1, v0 + Double(y0 - pt.y) / fh * fineK))); p.commit()
        case .pan(let t, let v0, let x0):
            let w = Double(stripW - 14)
            p.setParam(t, "pan", max(-1, min(1, v0 + Double(pt.x - x0) / (w / 2) * fineK))); p.commit()
        case .master(let v0, let y0):
            p.masterVol = max(0, min(1, v0 + Double(y0 - pt.y) / fh * fineK)); p.commit()
        case .none: break
        }
    }
    override func mouseUp(with event: NSEvent) { drag = .none }
}
