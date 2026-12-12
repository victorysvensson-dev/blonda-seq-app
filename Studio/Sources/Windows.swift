import AppKit

/// Huvudfönstret i SEQ.3:s stil: huvudet överst, sedan kort i kolumner.
/// Vänster: pattern (trumstegen) och synths (synthspåren). Höger: song (arrangemanget) och ett kort med flikar
/// för pianorullen, ljudet, effekterna, mixern och biblioteket. Mellan song och det undre kortet kan man dra.
final class MainWindowController: NSWindowController, NSWindowDelegate, NSSplitViewDelegate {
    static let openSound = Notification.Name("StudioOpenSound")
    let transport = TransportBar(frame: .zero)
    let arrange = ArrangementView(frame: NSRect(x: 0, y: 0, width: 1200, height: 600))
    private let arrangeScroll = NSScrollView()
    let editor = EditorPane(frame: .zero)
    private let mixer = MixerView(frame: .zero)
    let sounds = SoundBrowserView(frame: .zero)
    let soundEd = SoundEditorView(frame: .zero)
    let fxRack = FxRackView(frame: .zero)
    private let split = GapSplitView()
    private let deck = FlippedView()
    private let patternCard = CardView(frame: .zero), synthCard = CardView(frame: .zero)
    private let songCard = CardView(frame: .zero), editCard = CardView(frame: .zero)
    private let loopsCard = CardView(frame: .zero), loopsView = LoopsView(frame: .zero), loopsScroll = DocScroll()
    private let orbitCard = CardView(frame: .zero), orbitView = OrbitView(frame: .zero), orbitScroll = DocScroll()
    private let padsCard = CardView(frame: .zero), padsView = PadsView(frame: .zero), padsScroll = DocScroll()
    private let starterCard = CardView(frame: .zero), starterView = StarterView(frame: .zero), starterScroll = DocScroll()
    private let drumGrid = StepGridView(frame: .zero), synthGrid = StepGridView(frame: .zero)
    private let drumScroll = DocScroll(), synthScroll = DocScroll()
    private var bottom: NSView { editCard.content }
    /// Vad det undre kortet visar: "editor" (pianorullen), "sound", "fx", "mixer" eller "sounds".
    private(set) var bottomMode = "editor"
    var mixerShown: Bool { bottomMode == "mixer" }
    private var p: StudioProject { StudioProject.current }

    init() {
        let w = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1440, height: 900),
                         styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView], backing: .buffered, defer: false)
        w.titlebarAppearsTransparent = true
        w.titleVisibility = .hidden
        w.backgroundColor = Theme.bg
        w.appearance = NSAppearance(named: .darkAqua)
        w.minSize = NSSize(width: 1000, height: 600)   // tre kolumner som SEQ.3: orbit, pattern/synths/loops, song/editor
        w.setFrameAutosaveName("StudioMain")
        w.tabbingMode = .disallowed
        super.init(window: w)
        w.delegate = self

        let root = NSView()
        w.contentView = root
        arrangeScroll.documentView = arrange
        for sv in [arrangeScroll, drumScroll, synthScroll, loopsScroll, orbitScroll] {
            sv.hasVerticalScroller = true
            sv.scrollerStyle = .overlay
            sv.autohidesScrollers = true
            sv.drawsBackground = true
            sv.backgroundColor = Theme.card
        }
        arrangeScroll.hasHorizontalScroller = true
        arrangeScroll.contentView.postsBoundsChangedNotifications = true
        NotificationCenter.default.addObserver(self, selector: #selector(scrolled), name: NSView.boundsDidChangeNotification, object: arrangeScroll.contentView)
        drumScroll.documentView = drumGrid
        synthScroll.documentView = synthGrid
        loopsScroll.documentView = loopsView
        orbitScroll.documentView = orbitView
        synthGrid.melodic = true

        // korten
        patternCard.title = { [unowned self] in ("pattern", "\(Theme.patternLetters[self.p.editPattern].lowercased()) · bar \(max(0, PlayClock.shared.bar) + 1)") }
        patternCard.msTracks = { [unowned self] in self.p.visibleDrums }
        // SEQ.3:s knappar under mönstret: görs av SEQ.3:s egen kod (SEQ3Brain) på det valda spåret
        patternCard.footer = [("add0", "+ drum"), ("del0", "−"), ("dice", "dice"), ("kit", "random kit"), ("var", "variation"), ("move", "move"), ("clear", "clear track")]
        patternCard.onFooter = { [unowned self] id in self.pageButton(id) }
        patternCard.tabs = (0..<4).map { (id: "\($0)", label: Theme.patternLetters[$0]) }
        patternCard.onTab = { [unowned self] id in self.p.editPattern = Int(id) ?? 0 }
        synthCard.title = { [unowned self] in
            let n = self.p.visibleTracks.filter { Tracks.isMel($0) }.count
            return ("synths", "pattern \(Theme.patternLetters[self.p.editPattern].lowercased()) · \(n) tracks")
        }
        synthCard.msTracks = { [unowned self] in self.p.visibleTracks.filter { Tracks.isMel($0) } }
        synthCard.footer = [("chords", "new chords"), ("add1", "+ synth"), ("del1", "−")]
        synthCard.onFooter = { [unowned self] id in self.pageButton(id) }
        starterCard.title = { [unowned self] in
            let P = self.p.S["stx"] as? [String: Any] ?? [:], r = Int(num(P["root"], 0))
            let key = StarterView.NN[(r % 12 + 12) % 12] + ((P["mode"] as? String ?? "moll") == "moll" ? " minor" : " major")
            return ("starter", P.isEmpty ? "press new idea" : key)
        }
        starterCard.msTracks = { StarterView.layers.compactMap { Tracks.ids.firstIndex(of: $0.track) } }
        starterScroll.documentView = starterView
        starterScroll.hasVerticalScroller = true; starterScroll.scrollerStyle = .overlay; starterScroll.autohidesScrollers = true
        starterScroll.drawsBackground = true; starterScroll.backgroundColor = Theme.card
        starterScroll.want = { [unowned self] w in self.starterView.wantedHeight(w) }
        starterCard.fill = starterScroll
        orbitCard.title = { ("orbit", "gen · " + OrbitView.kitName.lowercased()) }
        orbitCard.customMute = (get: { [unowned self] in OrbitView.isMuted(self.p.S) },
                                toggle: { [unowned self] in self.p.checkpoint(); self.p.edit { S in var o = OrbitView.orb(S); o["mu"] = OrbitView.isMuted(S) ? 0 : 1; S["orb"] = o }; self.p.commit() })
        loopsCard.title = { [unowned self] in
            let n = LoopsView.activeCount(self.p.S)
            return ("loops", n == 0 ? "follows the tempo" : "\(n) active · \(Int(self.p.bpm.rounded())) bpm")
        }
        loopsCard.tabs = [("lib", "library")]
        loopsCard.onTab = { [unowned self] _ in self.setBottom("sounds"); self.sounds.showLoops() }
        songCard.title = { [unowned self] in
            let n = self.p.sections.count, bars = self.p.sections.reduce(0) { $0 + $1.bars }
            return ("song", n == 0 ? "no parts yet" : "\(n) parts · \(bars) bars" + (self.p.arrOn ? "" : " · off"))
        }
        editCard.tabs = [("editor", "roll"), ("sound", "sound"), ("fx", "fx"), ("mixer", "mixer"), ("sounds", "library")]
        editCard.tab = "editor"
        editCard.onTab = { [unowned self] id in self.setBottom(id) }
        editCard.title = { [unowned self] in
            let t = Tracks.ids[self.p.rollTrack], e = Tracks.ids[self.p.editTrack]
            switch self.bottomMode {
            case "sound": return ("sound", e)
            case "fx": return ("fx", "rack")
            case "mixer": return ("mixer", "\(self.p.visibleTracks.count) tracks")
            case "sounds": return ("library", "packs")
            default: return ("editor", t)
            }
        }
        // korten placerar sina rullvyer själva (fill), med innehållet så högt det behöver
        drumScroll.want = { [unowned self] _ in self.drumGrid.intrinsicContentSize.height }
        synthScroll.want = { [unowned self] _ in self.synthGrid.intrinsicContentSize.height }
        loopsScroll.want = { [unowned self] _ in self.loopsView.intrinsicContentSize.height }
        orbitScroll.want = { w in OrbitView.wantedHeight(w) }
        patternCard.fill = drumScroll
        synthCard.fill = synthScroll
        loopsCard.fill = loopsScroll
        orbitCard.fill = orbitScroll
        padsScroll.documentView = padsView
        padsScroll.hasVerticalScroller = true; padsScroll.scrollerStyle = .overlay; padsScroll.autohidesScrollers = true
        padsScroll.drawsBackground = true; padsScroll.backgroundColor = Theme.card
        padsScroll.want = { [unowned self] _ in self.padsView.wantedHeight }
        padsCard.fill = padsScroll
        padsCard.title = { [unowned self] in ("pads", "1–\(self.p.visibleDrums.count)") }
        padsCard.msTracks = { [unowned self] in self.p.visibleDrums }
        padsCard.footer = [("kit", "random kit")]
        padsCard.onFooter = { [unowned self] id in self.pageButton(id) }
        songCard.content.addSubview(arrangeScroll)
        for v in [editor, mixer, sounds, soundEd, fxRack] as [NSView] { bottom.addSubview(v) }
        soundEd.isHidden = true; fxRack.isHidden = true; mixer.isHidden = true; sounds.isHidden = true

        split.isVertical = false
        split.dividerStyle = .thin
        split.delegate = self
        split.addArrangedSubview(songCard)
        split.addArrangedSubview(editCard)
        split.autosaveName = "StudioSplitDAW"
        deck.addSubview(split)   // (v36) SEQ.3:s kort finns i SEQ.3-fönstret; DAW-fönstret har song och editorn

        root.addSubview(deck)
        root.addSubview(transport)   // överst, så inget av korten kan täcka huvudet
        transport.translatesAutoresizingMaskIntoConstraints = false
        deck.translatesAutoresizingMaskIntoConstraints = false
        NSLayoutConstraint.activate([
            transport.topAnchor.constraint(equalTo: root.topAnchor, constant: 26),   // under fönsterknapparna
            transport.leadingAnchor.constraint(equalTo: root.leadingAnchor),
            transport.trailingAnchor.constraint(equalTo: root.trailingAnchor),
            transport.heightAnchor.constraint(equalToConstant: 64),
            deck.topAnchor.constraint(equalTo: transport.bottomAnchor),
            deck.leadingAnchor.constraint(equalTo: root.leadingAnchor),
            deck.trailingAnchor.constraint(equalTo: root.trailingAnchor),
            deck.bottomAnchor.constraint(equalTo: root.bottomAnchor),
        ])
        deck.onLayout = { [weak self] in self?.layoutDeck() }
        transport.onBottom = { [weak self] m in self?.showBottom(m) }
        NotificationCenter.default.addObserver(self, selector: #selector(updateTitle), name: StudioProject.changed, object: nil)
        NotificationCenter.default.addObserver(self, selector: #selector(contentChanged), name: StudioProject.changed, object: nil)
        NotificationCenter.default.addObserver(self, selector: #selector(contentChanged), name: StudioProject.selectionChanged, object: nil)
        NotificationCenter.default.addObserver(self, selector: #selector(barTick), name: PlayClock.tick, object: nil)
        NotificationCenter.default.addObserver(forName: LoopsView.openLibrary, object: nil, queue: .main) { [weak self] _ in self?.setBottom("sounds"); self?.sounds.showLoops() }
        NotificationCenter.default.addObserver(forName: Self.openSound, object: nil, queue: .main) { [weak self] _ in if self?.bottomMode != "sound" { self?.showBottom("sound") } }
        w.center()
        updateTitle()
    }
    required init?(coder: NSCoder) { fatalError() }

    /// Korten placeras som i SEQ.3: marginal 14, mellanrum 12.
    private var layingOut = false
    private func layoutDeck() {
        guard !layingOut else { return }
        layingOut = true; defer { layingOut = false }
        let m: CGFloat = 14
        split.frame = deck.bounds.insetBy(dx: m, dy: m)
        arrangeScroll.frame = songCard.content.bounds.insetBy(dx: 6, dy: 0)
        arrangeScroll.frame.size.height = max(0, songCard.content.bounds.height - 6)
        layoutBottom()
        arrange.updateSize()
    }

    func didShow() {
        // song och editorn: ungefär 45 / 55 procent första gången
        if split.subviews.count == 2, split.subviews[0].frame.height < 120 || split.subviews[1].frame.height < 150 {
            split.setPosition(split.bounds.height * 0.45, ofDividerAt: 0)
        }
        layoutDeck()
        transport.needsDisplay = true
        PlayClock.shared.start(on: arrange)
        window?.initialFirstResponder = arrange
        window?.makeFirstResponder(arrange)   // inte tempofältet: då skulle mellanslag skriva i fältet i stället för att spela
        DispatchQueue.main.async { [weak self] in self?.editor.roll.scrollToNotes() }   // efter att allt fått sin storlek
    }

    /// Knapparna i pattern- och synths-korten. Ångra/gör om är STUDIO:s egna; resten trycks i SEQ.3:s sida med det
    /// valda spåret (S.sel) så att variation, move och clear track gäller samma spår som i STUDIO.
    private func pageButton(_ id: String) {
        switch id {
        case "undo": p.undo(); return
        case "redo": p.redo(); return
        default: break
        }
        let sel: String
        switch id {
        case "add0": sel = "[data-add=\"0\"]"
        case "del0": sel = "[data-del=\"0\"]"
        case "add1": sel = "[data-add=\"1\"]"
        case "del1": sel = "[data-del=\"1\"]"
        case "dice": sel = "#actDice"
        case "kit": sel = "#actKit"
        case "var": sel = "#actVar"
        case "move": sel = "#actShift"
        case "clear": sel = "#actClear"
        case "chords": sel = ".synmod .smdice"
        default: return
        }
        guard SEQ3Brain.shared.available else { NSSound.beep(); return }
        SEQ3Brain.shared.act("sel:" + sel, pre: "__seq.S.sel=\(p.editTrack)") { _ in }
    }

    @objc private func scrolled() { arrange.needsDisplay = true }
    @objc private func contentChanged() { deck.needsLayout = true; for sv in [drumScroll, synthScroll, loopsScroll, orbitScroll, padsScroll] { sv.tile() }; for c in [orbitCard, padsCard, patternCard, synthCard, loopsCard, starterCard, songCard, editCard] { c.needsDisplay = true } }
    private var lastBar = -1
    @objc private func barTick() { let b = PlayClock.shared.bar; if b != lastBar { lastBar = b; patternCard.needsDisplay = true } }
    @objc private func updateTitle() {
        window?.title = p.fileURL?.lastPathComponent ?? "Untitled"
        window?.representedURL = p.fileURL
        window?.isDocumentEdited = p.dirty
    }

    func toggleMixer() { showBottom("mixer") }
    /// Huvudets knappar: samma knapp igen går tillbaka till pianorullen.
    func showBottom(_ m: String) { setBottom(bottomMode == m ? "editor" : m) }
    /// Flikarna i det undre kortet väljer direkt.
    func setBottom(_ m: String) {
        bottomMode = m
        mixer.isHidden = m != "mixer"
        sounds.isHidden = m != "sounds"
        soundEd.isHidden = m != "sound"
        fxRack.isHidden = m != "fx"
        editor.isHidden = m != "editor"
        if m != "sounds" { sounds.stopPreview() }
        transport.bottomMode = m
        editCard.tab = m
        layoutBottom()
    }
    private func layoutBottom() {
        for v in [editor, mixer, sounds, soundEd, fxRack] as [NSView] { v.frame = bottom.bounds.insetBy(dx: 6, dy: 0); v.frame.size.height = max(0, bottom.bounds.height - 6); v.autoresizingMask = [.width, .height] }
    }

    func splitView(_ splitView: NSSplitView, constrainMinCoordinate proposedMinimumPosition: CGFloat, ofSubviewAt dividerIndex: Int) -> CGFloat { 120 }
    func splitView(_ splitView: NSSplitView, constrainMaxCoordinate proposedMaximumPosition: CGFloat, ofSubviewAt dividerIndex: Int) -> CGFloat { splitView.bounds.height - 160 }
    func splitViewDidResizeSubviews(_ notification: Notification) {
        arrangeScroll.frame = songCard.content.bounds.insetBy(dx: 6, dy: 0)
        arrangeScroll.frame.size.height = max(0, songCard.content.bounds.height - 6)
        layoutBottom(); arrange.updateSize()
    }

    func windowShouldClose(_ sender: NSWindow) -> Bool {
        NSApp.terminate(nil)   // ett projekt i taget: stänger man huvudfönstret avslutas programmet (frågar om att spara)
        return false
    }
}

/// Delning med samma mellanrum som mellan korten (12), utan streck.
final class GapSplitView: NSSplitView {
    override var dividerThickness: CGFloat { 12 }
    override func drawDivider(in rect: NSRect) {
        Theme.cardEdge.setFill(); NSBezierPath(roundedRect: NSRect(x: rect.midX - 18, y: rect.midY - 1.5, width: 36, height: 3), xRadius: 1.5, yRadius: 1.5).fill()
    }
}

/// En vy med y nedåt som säger till när den får ny storlek.
final class FlippedView: NSView {
    var onLayout: (() -> Void)?
    override var isFlipped: Bool { true }
    override func layout() { super.layout(); onLayout?() }
}

/// Mixern i ett eget fönster, t.ex. på en andra skärm. Fönstrets plats och storlek sparas.
final class MixerWindowController: NSWindowController {
    init() {
        let w = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1100, height: 420),
                         styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false)
        w.title = "Mixer"
        w.backgroundColor = Theme.bg
        w.appearance = NSAppearance(named: .darkAqua)
        w.minSize = NSSize(width: 500, height: 260)
        w.isReleasedWhenClosed = false
        w.tabbingMode = .disallowed
        super.init(window: w)
        let m = MixerView(frame: w.contentLayoutRect)
        m.autoresizingMask = [.width, .height]
        w.contentView = m
        if !w.setFrameUsingName("StudioMixer") { w.center() }
        w.setFrameAutosaveName("StudioMixer")
    }
    required init?(coder: NSCoder) { fatalError() }
}
