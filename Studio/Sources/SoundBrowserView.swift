import AppKit

/// SOUNDS: bläddra i ditt packs-bibliotek. Sök (alla ord), välj typ och hits/loopar, klicka för att lyssna
/// (pilarna upp/ned lyssnar på nästa), dubbelklick eller USE ON lägger ljudet på det valda trumspåret.
/// Thought through: att lyssna ändrar inget i projektet; USE gör checkpoint (ångra) och skriver S.dk[spår] = "smp:<id>"
/// och S._smpMeta[id] (nivå), som SEQ.3. Motorn läser ljudet direkt ur mappen (SoundLoader). Den senaste
/// förhandslyssningen tas bort ur motorns bank när nästa spelas, om projektet inte använder den.
final class SoundBrowserView: NSView, NSSearchFieldDelegate {
    private var p: StudioProject { StudioProject.current }
    private let lib = PacksLibrary.shared
    private let search = NSSearchField()
    private let scroll = NSScrollView()
    let list = SoundListView(frame: .zero)
    private var cat = ""
    private var loops: Bool? = false
    private var hits: [(NSRect, String)] = []
    static let headerH: CGFloat = 70

    override var isFlipped: Bool { true }

    override init(frame: NSRect) {
        super.init(frame: frame)
        search.placeholderString = "Search sounds (all words)"
        search.font = Theme.mono(12)
        search.delegate = self
        search.sendsSearchStringImmediately = true
        search.target = self; search.action = #selector(searchChanged)
        addSubview(search)
        scroll.hasVerticalScroller = true; scroll.autohidesScrollers = true; scroll.scrollerStyle = .overlay
        scroll.drawsBackground = true; scroll.backgroundColor = Theme.card
        scroll.documentView = list
        addSubview(scroll)
        list.browser = self
        NotificationCenter.default.addObserver(self, selector: #selector(libChanged), name: PacksLibrary.changed, object: nil)
        NotificationCenter.default.addObserver(self, selector: #selector(redraw), name: StudioProject.selectionChanged, object: nil)
        Timer.scheduledTimer(withTimeInterval: 1, repeats: true) { [weak self] _ in if let s = self, s.lib.scanning, !s.isHiddenOrHasHiddenAncestor { s.needsDisplay = true } }
    }
    required init?(coder: NSCoder) { fatalError() }

    override func viewDidMoveToWindow() { super.viewDidMoveToWindow(); if window != nil { lib.load(); refilter() } }
    @objc private func libChanged() { refilter() }
    @objc private func redraw() { needsDisplay = true }
    @objc private func searchChanged() { refilter() }
    func controlTextDidChange(_ obj: Notification) { refilter() }

    func refilter() {
        list.items = lib.search(search.stringValue, cat: cat, loops: loops)
        list.selected = list.items.isEmpty ? -1 : min(max(0, list.selected), list.items.count - 1)
        needsDisplay = true; needsLayout = true
    }

    override func layout() {
        super.layout()
        search.frame = NSRect(x: 12, y: 8, width: 280, height: 24)
        scroll.frame = NSRect(x: 0, y: Self.headerH, width: bounds.width, height: max(0, bounds.height - Self.headerH))
        list.frame = NSRect(x: 0, y: 0, width: scroll.contentSize.width, height: max(scroll.contentSize.height, CGFloat(list.items.count) * SoundListView.rowH + 8))
    }

    override func draw(_ dirtyRect: NSRect) {
        Theme.panel.setFill(); NSRect(x: 0, y: 0, width: bounds.width, height: Self.headerH).fill()
        Theme.line.setFill(); NSRect(x: 0, y: Self.headerH - 1, width: bounds.width, height: 1).fill()
        hits.removeAll()
        var x: CGFloat = 304
        func btn(_ t: String, _ id: String, on: Bool, y: CGFloat = 8, small: Bool = false) {
            let f = Theme.mono(small ? 10 : 11, medium: true)
            let w = NSAttributedString(string: t, attributes: Theme.attrs(f, Theme.text)).size().width + (small ? 12 : 18)
            let r = NSRect(x: x, y: y, width: w, height: small ? 20 : 24)
            (on ? Theme.accent : Theme.panel2).setFill(); NSBezierPath(roundedRect: r, xRadius: 5, yRadius: 5).fill()
            Theme.draw(t, at: NSPoint(x: r.midX, y: r.minY + (small ? 3 : 5)), font: f, color: on ? Theme.bg : Theme.text, center: true)
            hits.append((r, id)); x = r.maxX + (small ? 4 : 6)
        }
        btn("HITS", "hits", on: loops == false); btn("LOOPS", "loops", on: loops == true); btn("ALL", "allk", on: loops == nil)
        x += 10
        let t = p.editTrack
        let canUse = !Tracks.isMel(t) && list.selected >= 0 && list.selected < list.items.count
        btn("USE ON \(Tracks.isMel(t) ? "A DRUM TRACK" : Tracks.name(t))", "use", on: canUse)
        let selItem = list.selected >= 0 && list.selected < list.items.count ? list.items[list.selected] : nil
        if let it = selItem, it.loop {
            x += 4
            for k in 0..<4 { btn("LOOP \(k + 1)", "loop\(k)", on: loopSid(k) == it.id) }
        }
        // status + mappen
        var rx = bounds.maxX - 12
        for (title, id) in [("FOLDER…", "folder"), ("RESCAN", "rescan")] {
            let w = NSAttributedString(string: title, attributes: Theme.attrs(Theme.mono(11, medium: true), Theme.text)).size().width + 18
            let r = NSRect(x: rx - w, y: 8, width: w, height: 24)
            Theme.panel2.setFill(); NSBezierPath(roundedRect: r, xRadius: 5, yRadius: 5).fill()
            Theme.draw(title, at: NSPoint(x: r.midX, y: r.minY + 5), font: Theme.mono(11, medium: true), color: Theme.text, center: true)
            hits.append((r, id)); rx = r.minX - 6
        }
        let status: String
        if !lib.rootExists { status = "NO FOLDER AT \(lib.root.path) – PRESS FOLDER…" }
        else if lib.scanning && lib.scanned == 0 && Date().timeIntervalSince(lib.scanStarted) > 4 { status = "WAITING FOR ACCESS – CLICK ALLOW IN THE MACOS DIALOG" }
        else if lib.scanning { status = "SCANNING… \(lib.scanned)" }
        else { status = "\(lib.items.count) SOUNDS · \(list.items.count >= 400 ? "400+" : String(list.items.count)) SHOWN" }
        let sw = NSAttributedString(string: status, attributes: Theme.attrs(Theme.mono(10), Theme.dim)).size().width
        Theme.draw(status, at: NSPoint(x: max(x + 10, rx - sw - 8), y: 14), font: Theme.mono(10), color: lib.rootExists ? Theme.dim : Theme.pink)
        // typer
        x = 12
        btn("ANY", "cat:", on: cat.isEmpty, y: 40, small: true)
        for c in PacksLibrary.catNames { btn(c.uppercased(), "cat:" + c, on: cat == c, y: 40, small: true) }
    }

    override func mouseDown(with event: NSEvent) {
        let pt = convert(event.locationInWindow, from: nil)
        guard let id = hits.first(where: { $0.0.contains(pt) })?.1 else { return }
        switch id {
        case "hits": loops = false; refilter()
        case "loops": loops = true; refilter()
        case "allk": loops = nil; refilter()
        case "use": useSelected()
        case "loop0", "loop1", "loop2", "loop3": useAsLoop(Int(id.dropFirst(4)) ?? 0)
        case "rescan": lib.scan(force: true)
        case "folder":
            let o = NSOpenPanel(); o.canChooseDirectories = true; o.canChooseFiles = false; o.message = "Choose your sample library folder (e.g. Downloads/packs)"
            o.directoryURL = lib.rootExists ? lib.root : nil
            if o.runModal() == .OK, let u = o.url { lib.setRoot(u) }
        default:
            if id.hasPrefix("cat:") { cat = String(id.dropFirst(4)); refilter() }
        }
    }

    // MARK: lyssna och använda
    private var previewId: String?
    private var previewGen = 0
    private var norms: [String: Double] = [:]
    private var durs: [String: Double] = [:]
    func preview(_ it: PacksLibrary.Item) {
        guard let url = lib.url(forId: it.id) else { return }
        let e = StudioEngine.shared()
        previewGen += 1; let gen = previewGen
        let sr = e.sampleRate > 0 ? e.sampleRate : 48000
        DispatchQueue.global(qos: .userInitiated).async { [weak self] in
            let r = SoundLoader.decode(url, rate: sr)
            DispatchQueue.main.async {
                guard let self, gen == self.previewGen, let res = r else { return }
                let l = res.0, rr = res.1
                if let old = self.previewId, old != it.id, !self.projectUses(old) { e.removeSample(old) }
                let peak = Self.peak(l, rr)
                let norm = min(4, 0.89 / max(peak, 1e-4)); self.norms[it.id] = norm
                self.durs[it.id] = Double(l.count / 4) / sr
                if !e.hasSample(it.id) { e.addSample(it.id, left: l, right: rr) }
                self.previewId = it.id
                e.previewSample(it.id, rate: 1, gain: Float(norm * 0.8))
            }
        }
    }
    func stopPreview() { StudioEngine.shared().previewSample("", rate: 1, gain: 0) }
    private static func peak(_ l: Data, _ r: Data) -> Double {
        var m: Float = 0
        for d in [l, r] { d.withUnsafeBytes { (b: UnsafeRawBufferPointer) in for v in b.bindMemory(to: Float.self) { m = max(m, abs(v)) } } }
        return Double(m)
    }
    private func projectUses(_ id: String) -> Bool {
        let dk = p.S["dk"] as? [String: Any] ?? [:]
        if dk.values.contains(where: { ($0 as? String) == "smp:" + id }) { return true }
        return (0..<4).contains { loopSid($0) == id }
    }
    private func loopSid(_ k: Int) -> String? { ((p.S["loops"] as? [Any])?[safe: k] as? [String: Any])?["sid"] as? String }
    /// En loop ur biblioteket i SEQ.3:s loopplats k (S.loops[k]); tempot läses ur filnamnet, annars gissas det ur längden
    /// (som SEQ.3 guessTempo: 1, 2, 4, 8 eller 16 takter närmast 120 BPM). Motorn anpassar loopen till låtens tempo.
    /// Från loops-kortets tomma plats: visa bara loopar.
    func showLoops() { loops = true; refilter(); needsDisplay = true }
    func useAsLoop(_ k: Int) {
        guard list.selected >= 0, list.selected < list.items.count else { return }
        let it = list.items[list.selected]
        let dur = durs[it.id] ?? 0
        var bars = 1, bpm = Double(it.bpm)
        if dur > 0 {
            if bpm >= 60 { bars = max(1, Int((dur * bpm / 240).rounded())); bpm = 240 * Double(bars) / dur }
            else {
                var best = (1, 120.0, 99.0)
                for b in [1, 2, 4, 8, 16] { let t = 240 * Double(b) / dur; let sc = abs(log2(t / 120)); if t >= 68 && t <= 185 && sc < best.2 { best = (b, t, sc) } }
                bars = best.0; bpm = best.1
            }
        } else if bpm < 60 { bpm = 120 }
        p.checkpoint()
        p.edit { S in
            var loops = S["loops"] as? [Any] ?? []
            while loops.count < 4 { loops.append(["sid": "", "on": 1, "vol": 0.8, "bars": 0] as [String: Any]) }
            var L = loops[k] as? [String: Any] ?? [:]
            L["sid"] = it.id; L["on"] = 1; L["bars"] = bars; if L["vol"] == nil { L["vol"] = 0.8 }
            L.removeValue(forKey: "_rate"); L.removeValue(forKey: "_sb"); L.removeValue(forKey: "_sbk")
            loops[k] = L; S["loops"] = loops
            var meta = S["_smpMeta"] as? [String: Any] ?? [:]
            meta[it.id] = ["norm": self.norms[it.id] ?? 1, "bpm": bpm, "bars": bars]
            S["_smpMeta"] = meta
        }
        p.commit()
        needsDisplay = true
    }
    func useSelected() {
        let t = p.editTrack
        guard !Tracks.isMel(t), list.selected >= 0, list.selected < list.items.count else { NSSound.beep(); return }
        let it = list.items[list.selected]
        p.checkpoint()
        p.edit { S in
            var dk = S["dk"] as? [String: Any] ?? [:]; dk[Tracks.ids[t]] = "smp:" + it.id; S["dk"] = dk
            var meta = S["_smpMeta"] as? [String: Any] ?? [:]
            meta[it.id] = ["norm": (self.norms[it.id] ?? 1), "bpm": it.bpm > 0 ? it.bpm : 120, "bars": 0]
            S["_smpMeta"] = meta
        }
        p.commit()
        needsDisplay = true
    }
}

/// Listan i SOUNDS (ritas själv; bara synliga rader).
final class SoundListView: NSView {
    static let rowH: CGFloat = 30
    weak var browser: SoundBrowserView?
    var items: [PacksLibrary.Item] = [] { didSet { needsDisplay = true } }
    var selected = -1 { didSet { needsDisplay = true } }
    override var isFlipped: Bool { true }
    override var acceptsFirstResponder: Bool { true }

    override func draw(_ dirtyRect: NSRect) {
        Theme.card.setFill(); dirtyRect.fill()
        let a = max(0, Int(dirtyRect.minY / Self.rowH)), b = min(items.count, Int(dirtyRect.maxY / Self.rowH) + 1)
        guard a < b else {
            if items.isEmpty { Theme.draw("No sounds match.", at: NSPoint(x: 16, y: 14), font: Theme.mono(12), color: Theme.dim) }
            return
        }
        for i in a..<b {
            let it = items[i], y = CGFloat(i) * Self.rowH
            let r = NSRect(x: 6, y: y + 1, width: bounds.width - 12, height: Self.rowH - 2)
            if i == selected { Theme.panel2.setFill(); NSBezierPath(roundedRect: r, xRadius: 6, yRadius: 6).fill(); Theme.accent.setFill(); NSRect(x: 6, y: y + 6, width: 2, height: Self.rowH - 12).fill() }
            Theme.draw(it.name, at: NSPoint(x: 16, y: y + 3), font: Theme.mono(11.5, medium: i == selected), color: Theme.text, maxWidth: bounds.width * 0.45)
            Theme.draw(it.dir, at: NSPoint(x: 16, y: y + 16), font: Theme.mono(9), color: Theme.faint, maxWidth: bounds.width * 0.6)
            var tags: [String] = []
            if !it.cat.isEmpty { tags.append(it.cat.uppercased()) }
            if it.loop { tags.append("LOOP") }
            if it.bpm > 0 { tags.append("\(it.bpm) BPM") }
            if !it.key.isEmpty { tags.append(it.key) }
            let ts = tags.joined(separator: "  ·  ")
            let tw = NSAttributedString(string: ts, attributes: Theme.attrs(Theme.mono(10), Theme.dim)).size().width
            Theme.draw(ts, at: NSPoint(x: bounds.width - 18 - tw, y: y + 9), font: Theme.mono(10), color: it.loop ? Theme.pink : Theme.dim)
        }
    }

    override func mouseDown(with event: NSEvent) {
        window?.makeFirstResponder(self)
        let i = Int(convert(event.locationInWindow, from: nil).y / Self.rowH)
        guard i >= 0, i < items.count else { return }
        selected = i
        browser?.needsDisplay = true
        if event.clickCount == 2 { browser?.useSelected() } else { browser?.preview(items[i]) }
    }
    override func keyDown(with event: NSEvent) {
        switch event.keyCode {
        case 125: move(1)            // ned
        case 126: move(-1)           // upp
        case 36, 76: browser?.useSelected()   // enter
        case 53: browser?.stopPreview()       // esc
        default: super.keyDown(with: event)
        }
    }
    private func move(_ d: Int) {
        guard !items.isEmpty else { return }
        selected = max(0, min(items.count - 1, selected + d))
        scrollToVisible(NSRect(x: 0, y: CGFloat(selected) * Self.rowH, width: 10, height: Self.rowH))
        browser?.needsDisplay = true
        browser?.preview(items[selected])
    }
}

extension Array { subscript(safe i: Int) -> Element? { i >= 0 && i < count ? self[i] : nil } }
