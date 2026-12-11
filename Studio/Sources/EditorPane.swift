import AppKit

/// Nedre delen av huvudfönstret: den valda regionen. Melodispår → pianorulle, trumspår → trumsteg.
/// Raden överst visar vilket mönster och spår det är, och mönster A–D för att redigera ett annat mönster.
final class EditorPane: NSView {
    private var p: StudioProject { StudioProject.current }
    private let header = EditorHeader()
    private let rollScroll = NSScrollView()
    let roll = PianoRollView(frame: NSRect(x: 0, y: 0, width: 800, height: 128 * PianoRollView.rowH))
    private let steps = StepGridView(frame: .zero)
    private let stepScroll = NSScrollView()
    private var shownTrack = -1, shownPattern = -1
    /// Bara när fönstret är för smalt för pattern-kortet visas trumstegen här i stället.
    var showSteps = false { didSet { if showSteps != oldValue { selection() } } }

    override var isFlipped: Bool { true }

    override init(frame: NSRect) {
        super.init(frame: frame)
        addSubview(header)
        for sv in [rollScroll, stepScroll] {
            sv.hasVerticalScroller = true
            sv.hasHorizontalScroller = false
            sv.drawsBackground = true
            sv.backgroundColor = Theme.card
            sv.scrollerStyle = .overlay
            sv.autohidesScrollers = true
            addSubview(sv)
        }
        rollScroll.documentView = roll
        stepScroll.documentView = steps
        NotificationCenter.default.addObserver(self, selector: #selector(selection), name: StudioProject.selectionChanged, object: nil)
        NotificationCenter.default.addObserver(self, selector: #selector(selection), name: StudioProject.changed, object: nil)
        selection()
    }
    required init?(coder: NSCoder) { fatalError() }

    @objc private func selection() {
        // trumstegen finns i pattern-kortet; här visas alltid pianorullen (valt synthspår, annars det senaste)
        let mel = !showSteps
        rollScroll.isHidden = !mel
        stepScroll.isHidden = mel
        header.needsDisplay = true
        if mel && (p.rollTrack != shownTrack || p.editPattern != shownPattern) {
            shownTrack = p.rollTrack; shownPattern = p.editPattern
            needsLayout = true; layoutSubtreeIfNeeded()
            roll.scrollToNotes()
        }
    }

    override func layout() {
        super.layout()
        header.frame = NSRect(x: 0, y: 0, width: bounds.width, height: 34)
        let body = NSRect(x: 0, y: 34, width: bounds.width, height: max(0, bounds.height - 34))
        rollScroll.frame = body
        stepScroll.frame = body
        roll.setFrameSize(NSSize(width: rollScroll.contentSize.width, height: 0))
        let sh = max(body.height, steps.intrinsicContentSize.height)
        steps.frame = NSRect(x: 0, y: 0, width: stepScroll.contentSize.width, height: sh)
    }
}

final class EditorHeader: NSView {
    private var p: StudioProject { StudioProject.current }
    private var hits: [(NSRect, Int)] = []
    private var genHits: [(NSRect, String)] = []
    override var isFlipped: Bool { true }

    override func draw(_ dirtyRect: NSRect) {
        Theme.card.setFill(); bounds.fill()
        Theme.line.setFill(); NSRect(x: 0, y: 0, width: bounds.width, height: 1).fill(); NSRect(x: 0, y: bounds.maxY - 1, width: bounds.width, height: 1).fill()
        hits.removeAll()
        let mel = true
        let title = Tracks.ids[p.rollTrack]
        Theme.draw(title, at: NSPoint(x: 14, y: 10), font: Theme.mono(12, medium: true), color: Theme.track(p.rollTrack))
        let tw = NSAttributedString(string: title, attributes: Theme.attrs(Theme.mono(12, medium: true), Theme.text)).size().width
        Theme.draw("pattern", at: NSPoint(x: 14 + tw + 22, y: 11), font: Theme.mono(10), color: Theme.dim)
        var x: CGFloat = 14 + tw + 22 + 56
        for i in 0..<4 {
            let r = NSRect(x: x, y: 5, width: 24, height: 24)
            let on = p.editPattern == i
            (on ? Theme.accent : Theme.pill).setFill(); NSBezierPath(roundedRect: r, xRadius: 5, yRadius: 5).fill()
            Theme.draw(Theme.patternLetters[i], at: NSPoint(x: r.midX, y: r.minY + 4), font: Theme.mono(11), color: on ? Theme.bg : Theme.text, center: true)
            hits.append((r, i)); x += 28
        }
        // generatorn (BLONDA SEED): stil, ny idé för det här spåret, allt (trummor + bas + lead), ny tonart
        genHits.removeAll()
        if Generator.shared.available {
            x += 18
            func btn(_ t: String, _ id: String, on: Bool = false, color: NSColor = Theme.text) {
                let w = NSAttributedString(string: t, attributes: Theme.attrs(Theme.mono(11), Theme.text)).size().width + 20
                let r = NSRect(x: x, y: 5, width: w, height: 24)
                (on ? Theme.accent : Theme.pill).setFill(); NSBezierPath(roundedRect: r, xRadius: 5, yRadius: 5).fill()
                Theme.draw(t, at: NSPoint(x: r.midX, y: r.minY + 5), font: Theme.mono(11), color: on ? Theme.bg : color, center: true)
                genHits.append((r, id)); x = r.maxX + 6
            }
            btn(Generator.shared.genre.lowercased(), "style", color: Theme.accent)
            btn("generate", "gen", on: true)
            btn("all", "all")
            btn("new key", "key")
            if let k = Generator.shared.keyName { Theme.draw(k, at: NSPoint(x: x + 4, y: 11), font: Theme.mono(11, medium: true), color: Theme.dim); x += 40 }
        }
        let hint = mel ? "double-click or cmd-click: add  ·  drag: move  ·  alt-drag: copy  ·  edge: length  ·  ctrl: fine grid" : ""
        Theme.draw(hint, at: NSPoint(x: x + 20, y: 11), font: Theme.mono(10), color: Theme.faint, maxWidth: max(0, bounds.width - x - 30))
    }

    override func mouseDown(with event: NSEvent) {
        let pt = convert(event.locationInWindow, from: nil)
        if let i = hits.first(where: { $0.0.contains(pt) })?.1 { p.editPattern = i; return }
        guard let id = genHits.first(where: { $0.0.contains(pt) })?.1 else { return }
        let g = Generator.shared
        p.checkpoint()
        switch id {
        case "style":
            let all = Generator.genres
            g.genre = all[((all.firstIndex(of: g.genre) ?? 0) + 1) % all.count]
        case "gen": g.generate(track: p.rollTrack, pattern: p.editPattern)
        case "all": g.generateAll(pattern: p.editPattern)
        case "key": g.newHarmony(); g.generate(track: p.rollTrack, pattern: p.editPattern)
        default: break
        }
        p.commit()
        needsDisplay = true
    }
}
