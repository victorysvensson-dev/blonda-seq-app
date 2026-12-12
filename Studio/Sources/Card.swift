import AppKit

/// Ett kort som i SEQ.3: mörk platta med tunn kant och rundade hörn, huvud med "namn · detalj",
/// valfria flikar (som SEQ.3:s starter / mixer / synth …), M/S och greppet med sex prickar till höger.
/// Innehållet läggs i `content` och fyller kortet under huvudet.
final class CardView: NSView {
    static let headH: CGFloat = 38
    let content = NSView()
    /// En vy som alltid fyller innehållet (kortet placerar den själv när det får ny storlek).
    var fill: NSView? { didSet { oldValue?.removeFromSuperview(); if let f = fill { content.addSubview(f) }; needsLayout = true } }
    /// Huvudets text: (dämpad del, ljus del), t.ex. ("pattern", "a · bar 1").
    var title: () -> (String, String) = { ("", "") }
    /// Flikar till höger i huvudet; `tab` är den valda. Klick anropar onTab.
    var tabs: [(id: String, label: String)] = []
    var tab = "" { didSet { needsDisplay = true } }
    var onTab: ((String) -> Void)?
    /// Knappar längst ner i kortet (som SEQ.3:s rad med + drum, dice, random kit …).
    var footer: [(id: String, label: String)] = [] { didSet { needsLayout = true; needsDisplay = true } }
    var onFooter: ((String) -> Void)?
    static let footH: CGFloat = 36
    /// Spåren som M/S gäller (tomt = inga M/S-knappar).
    var msTracks: () -> [Int] = { [] }
    /// För kort som inte är spår (Orbit): egen M (läs, växla).
    var customMute: (get: () -> Bool, toggle: () -> Void)?
    private var hits: [(NSRect, String)] = []
    private var p: StudioProject { StudioProject.current }

    override var isFlipped: Bool { true }

    override init(frame: NSRect) {
        super.init(frame: frame)
        addSubview(content)
        content.clipsToBounds = true   // inget innehåll får rita över kortets huvud
        NotificationCenter.default.addObserver(self, selector: #selector(redraw), name: StudioProject.changed, object: nil)
        NotificationCenter.default.addObserver(self, selector: #selector(redraw), name: StudioProject.selectionChanged, object: nil)
    }
    required init?(coder: NSCoder) { fatalError() }
    @objc private func redraw() { needsDisplay = true }

    override func layout() {
        super.layout()
        let fh = footer.isEmpty ? 0 : Self.footH
        content.frame = NSRect(x: 1, y: Self.headH, width: bounds.width - 2, height: max(0, bounds.height - Self.headH - 1 - fh))
        fill?.frame = content.bounds.insetBy(dx: 4, dy: 0)
    }

    override func draw(_ dirtyRect: NSRect) {
        Theme.bg.setFill(); bounds.fill()
        Theme.drawCard(bounds.insetBy(dx: 0.5, dy: 0.5), radius: 10)
        hits.removeAll()
        let (a, b) = title()
        Theme.draw(a, at: NSPoint(x: 14, y: 12), font: Theme.mono(10.5), color: Theme.dim)
        let aw = a.isEmpty ? 0 : NSAttributedString(string: a + " · ", attributes: Theme.attrs(Theme.mono(10.5), Theme.dim)).size().width
        if !a.isEmpty && !b.isEmpty { Theme.draw("·", at: NSPoint(x: 14 + aw - 14, y: 12), font: Theme.mono(10.5), color: Theme.faint) }
        Theme.draw(b, at: NSPoint(x: 14 + aw, y: 12), font: Theme.mono(10.5, medium: true), color: Theme.text, maxWidth: bounds.width / 2)
        // greppet (sex prickar), M/S och flikar, från höger
        var x = bounds.maxX - 12
        let g = NSRect(x: x - 22, y: 8, width: 22, height: 22)
        Theme.pill.setFill(); NSBezierPath(roundedRect: g, xRadius: 5, yRadius: 5).fill()
        Theme.dim.setFill()
        for i in 0..<2 { for j in 0..<3 { NSBezierPath(ovalIn: NSRect(x: g.midX - 3.5 + CGFloat(i) * 5, y: g.midY - 6 + CGFloat(j) * 5, width: 2, height: 2)).fill() } }
        x = g.minX - 8
        if let cm = customMute {
            let on = cm.get(), r = NSRect(x: x - 22, y: 8, width: 22, height: 22)
            (on ? Theme.red : Theme.pill).setFill(); NSBezierPath(roundedRect: r, xRadius: 5, yRadius: 5).fill()
            Theme.draw("M", at: NSPoint(x: r.midX, y: r.minY + 4), font: Theme.mono(10, medium: true), color: on ? Theme.bg : Theme.dim, center: true)
            hits.append((r, "cm")); x = r.minX - 12
        }
        let ms = msTracks()
        if !ms.isEmpty {
            let allS = ms.allSatisfy { p.isSolo($0) }, allM = ms.allSatisfy { p.isMuted($0) }
            for (id, on, col) in [("s", allS, Theme.accent), ("m", allM, Theme.red)] {
                let r = NSRect(x: x - 22, y: 8, width: 22, height: 22)
                (on ? col : Theme.pill).setFill(); NSBezierPath(roundedRect: r, xRadius: 5, yRadius: 5).fill()
                Theme.draw(id.uppercased(), at: NSPoint(x: r.midX, y: r.minY + 4), font: Theme.mono(10, medium: true), color: on ? Theme.bg : Theme.dim, center: true)
                hits.append((r, "ms:" + id)); x = r.minX - 4
            }
            x -= 8
        }
        // knapparna längst ner
        if !footer.isEmpty {
            var fx: CGFloat = 12
            let fy = bounds.height - Self.footH + 5
            for f in footer {
                let w = NSAttributedString(string: f.label, attributes: Theme.attrs(Theme.mono(9.5), Theme.text)).size().width + 14
                if fx + w > bounds.width - 8 { break }
                let r = NSRect(x: fx, y: fy, width: w, height: 24)
                Theme.pill.setFill(); NSBezierPath(roundedRect: r, xRadius: 5, yRadius: 5).fill()
                Theme.draw(f.label, at: NSPoint(x: r.midX, y: r.minY + 6), font: Theme.mono(9.5), color: Theme.text, center: true)
                hits.append((r, "foot:" + f.id)); fx = r.maxX + 4
            }
        }
        for t in tabs.reversed() {
            let w = NSAttributedString(string: t.label, attributes: Theme.attrs(Theme.mono(11), Theme.text)).size().width + 22
            let r = NSRect(x: x - w, y: 6, width: w, height: 26)
            let on = t.id == tab
            (on ? Theme.text : Theme.pill).setFill(); NSBezierPath(roundedRect: r, xRadius: 5, yRadius: 5).fill()
            Theme.draw(t.label, at: NSPoint(x: r.midX, y: r.minY + 6), font: Theme.mono(11), color: on ? Theme.bg : Theme.text, center: true)
            hits.append((r, "tab:" + t.id)); x = r.minX - 4
        }
    }

    override func mouseDown(with event: NSEvent) {
        let pt = convert(event.locationInWindow, from: nil)
        guard let id = hits.first(where: { $0.0.contains(pt) })?.1 else { return }
        if id.hasPrefix("tab:") { onTab?(String(id.dropFirst(4))); return }
        if id == "cm" { customMute?.toggle(); return }
        if id.hasPrefix("foot:") { onFooter?(String(id.dropFirst(5))); return }
        let ts = msTracks()
        p.checkpoint()
        if id == "ms:m" { let on = !ts.allSatisfy { p.isMuted($0) }; for t in ts { p.setMuted(t, on) } }
        if id == "ms:s" { let on = !ts.allSatisfy { p.isSolo($0) }; for t in ts { p.setSolo(t, on) } }
        p.commit()
    }
}

/// Rullvy vars innehåll alltid är så brett som rutan och minst `want(bredd)` högt (för kort som ritar allt i en vy).
final class DocScroll: NSScrollView {
    var want: ((CGFloat) -> CGFloat)?
    override func tile() {
        super.tile()
        guard let d = documentView, let w = want else { return }
        let cw = contentSize.width, f = NSRect(x: 0, y: 0, width: cw, height: max(contentSize.height, w(cw)))
        if d.frame != f { d.frame = f }
    }
}
