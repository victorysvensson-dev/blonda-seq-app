import AppKit

/// Huvudfönstret: transport överst, arrangemanget i mitten, redigeraren (eller mixern) under.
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
    private let split = NSSplitView()
    private let bottom = NSView()
    /// Vad nedre delen visar: "editor", "mixer" eller "sounds".
    private(set) var bottomMode = "editor"
    var mixerShown: Bool { bottomMode == "mixer" }

    init() {
        let w = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1400, height: 880),
                         styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView], backing: .buffered, defer: false)
        w.titlebarAppearsTransparent = true
        w.titleVisibility = .hidden
        w.backgroundColor = Theme.bg
        w.appearance = NSAppearance(named: .darkAqua)
        w.minSize = NSSize(width: 1180, height: 640)   // transportens knappar får plats
        w.setFrameAutosaveName("StudioMain")
        w.tabbingMode = .disallowed
        super.init(window: w)
        w.delegate = self

        let root = NSView()
        w.contentView = root
        arrangeScroll.documentView = arrange
        arrangeScroll.hasVerticalScroller = true
        arrangeScroll.hasHorizontalScroller = true
        arrangeScroll.scrollerStyle = .overlay
        arrangeScroll.autohidesScrollers = true
        arrangeScroll.drawsBackground = true
        arrangeScroll.backgroundColor = Theme.bg
        arrangeScroll.contentView.postsBoundsChangedNotifications = true
        NotificationCenter.default.addObserver(self, selector: #selector(scrolled), name: NSView.boundsDidChangeNotification, object: arrangeScroll.contentView)

        split.isVertical = false
        split.dividerStyle = .thin
        split.delegate = self
        split.addArrangedSubview(arrangeScroll)
        split.addArrangedSubview(bottom)
        bottom.addSubview(editor)
        bottom.addSubview(mixer)
        bottom.addSubview(sounds)
        bottom.addSubview(soundEd)
        soundEd.isHidden = true
        bottom.addSubview(fxRack)
        fxRack.isHidden = true
        mixer.isHidden = true
        sounds.isHidden = true
        split.autosaveName = "StudioSplit"

        root.addSubview(transport)
        root.addSubview(split)
        transport.translatesAutoresizingMaskIntoConstraints = false
        split.translatesAutoresizingMaskIntoConstraints = false
        NSLayoutConstraint.activate([
            transport.topAnchor.constraint(equalTo: root.topAnchor, constant: 26),   // under fönsterknapparna
            transport.leadingAnchor.constraint(equalTo: root.leadingAnchor),
            transport.trailingAnchor.constraint(equalTo: root.trailingAnchor),
            transport.heightAnchor.constraint(equalToConstant: 64),
            split.topAnchor.constraint(equalTo: transport.bottomAnchor),
            split.leadingAnchor.constraint(equalTo: root.leadingAnchor),
            split.trailingAnchor.constraint(equalTo: root.trailingAnchor),
            split.bottomAnchor.constraint(equalTo: root.bottomAnchor),
        ])
        transport.onBottom = { [weak self] m in self?.showBottom(m) }
        NotificationCenter.default.addObserver(self, selector: #selector(updateTitle), name: StudioProject.changed, object: nil)
        NotificationCenter.default.addObserver(forName: Self.openSound, object: nil, queue: .main) { [weak self] _ in if self?.bottomMode != "sound" { self?.showBottom("sound") } }
        w.center()
        updateTitle()
    }
    required init?(coder: NSCoder) { fatalError() }

    func didShow() {
        if split.subviews.count == 2, split.subviews[1].frame.height < 120 { split.setPosition(split.bounds.height * 0.5, ofDividerAt: 0) }
        layoutBottom()
        arrange.updateSize()
        PlayClock.shared.start(on: arrange)
        window?.initialFirstResponder = arrange
        window?.makeFirstResponder(arrange)   // inte tempofältet: då skulle mellanslag skriva i fältet i stället för att spela
        DispatchQueue.main.async { [weak self] in self?.editor.roll.scrollToNotes() }   // efter att allt fått sin storlek
    }

    @objc private func scrolled() { arrange.needsDisplay = true }
    @objc private func updateTitle() {
        let p = StudioProject.current
        window?.title = p.fileURL?.lastPathComponent ?? "Untitled"
        window?.representedURL = p.fileURL
        window?.isDocumentEdited = p.dirty
    }

    func toggleMixer() { showBottom("mixer") }
    /// Samma knapp igen går tillbaka till redigeraren.
    func showBottom(_ m: String) {
        bottomMode = bottomMode == m ? "editor" : m
        mixer.isHidden = bottomMode != "mixer"
        sounds.isHidden = bottomMode != "sounds"
        soundEd.isHidden = bottomMode != "sound"
        fxRack.isHidden = bottomMode != "fx"
        editor.isHidden = bottomMode != "editor"
        if bottomMode != "sounds" { sounds.stopPreview() }
        transport.bottomMode = bottomMode
        layoutBottom()
    }
    private func layoutBottom() {
        for v in [editor, mixer, sounds, soundEd, fxRack] as [NSView] { v.frame = bottom.bounds; v.autoresizingMask = [.width, .height] }
    }

    func splitView(_ splitView: NSSplitView, constrainMinCoordinate proposedMinimumPosition: CGFloat, ofSubviewAt dividerIndex: Int) -> CGFloat { 140 }
    func splitView(_ splitView: NSSplitView, constrainMaxCoordinate proposedMaximumPosition: CGFloat, ofSubviewAt dividerIndex: Int) -> CGFloat { splitView.bounds.height - 160 }
    func splitViewDidResizeSubviews(_ notification: Notification) { layoutBottom(); arrange.updateSize() }

    func windowShouldClose(_ sender: NSWindow) -> Bool {
        NSApp.terminate(nil)   // ett projekt i taget: stänger man huvudfönstret avslutas programmet (frågar om att spara)
        return false
    }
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
