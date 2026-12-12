import AppKit
import UniformTypeIdentifiers

/// BLONDA STUDIO: SEQ.3:s Mac-program. Öppnar och sparar samma projektfiler som SEQ.3 (.blonda.json),
/// spelar med samma C++-motor. Mellanslag spelar/stoppar alltid (utom när man skriver i ett textfält).
final class AppDelegate: NSObject, NSApplicationDelegate, NSMenuItemValidation {
    private var main: MainWindowController!
    private var mixerWindow: MixerWindowController?
    private var keyMonitor: Any?
    private var p: StudioProject { StudioProject.current }

    func applicationDidFinishLaunching(_ n: Notification) {
        Theme.registerFonts()
        NSApp.appearance = NSAppearance(named: .darkAqua)
        buildMenu()
        let e = StudioEngine.shared()
        e.start()
        var err: NSString?
        if !e.loadJSON(p.engineJSON(), error: &err) { NSLog("STUDIO: startprojektet: %@", (err ?? "") as String) }
        SoundLoader.shared.sync()
        main = MainWindowController()
        main.showWindow(nil)
        main.didShow()
        // SEQ.3:s egen yta i ett eget fönster (samma kod som SEQ.3-appen); DAW-fönstret bredvid, gärna på en andra skärm
        if !SelfTest.enabled { seq3 = SEQ3WindowController(); seq3?.showWindow(nil) }   // självtestet öppnar det sist
        keyMonitor = NSEvent.addLocalMonitorForEvents(matching: .keyDown) { [weak self] ev in self?.handleKey(ev) ?? ev }
        NSApp.activate(ignoringOtherApps: true)
        if SelfTest.enabled { DispatchQueue.main.asyncAfter(deadline: .now() + 1.5) { [main] in SelfTest.run(main: main!) } }
    }

    var seq3: SEQ3WindowController?
    @objc func showSEQ3() { if seq3 == nil { seq3 = SEQ3WindowController() }; seq3?.showWindow(nil); seq3?.window?.makeKeyAndOrderFront(nil) }
    @objc func showDAW() { main.showWindow(nil); main.window?.makeKeyAndOrderFront(nil) }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { false }

    func applicationShouldTerminate(_ sender: NSApplication) -> NSApplication.TerminateReply {
        confirmDiscard() ? .terminateNow : .terminateCancel
    }

    func application(_ sender: NSApplication, openFile filename: String) -> Bool {
        guard confirmDiscard() else { return false }
        return open(URL(fileURLWithPath: filename))
    }

    /// Mellanslag = spela/stoppa var fokus än är, utom i textfält (t.ex. tempot).
    private func handleKey(_ ev: NSEvent) -> NSEvent? {
        let mods = ev.modifierFlags.intersection([.command, .option, .control])
        guard ev.keyCode == 49, mods.isEmpty else { return ev }
        guard let w = ev.window, w === main?.window || w === mixerWindow?.window else { return ev }   // inte i dialogrutor
        if w.firstResponder is NSText { return ev }
        if ev.isARepeat { return nil }
        PlayClock.shared.togglePlay()
        return nil
    }

    // MARK: menyer
    private func buildMenu() {
        let bar = NSMenu()
        func sub(_ title: String, _ items: [NSMenuItem]) { let it = NSMenuItem(title: title, action: nil, keyEquivalent: ""); let m = NSMenu(title: title); items.forEach(m.addItem); it.submenu = m; bar.addItem(it) }
        func item(_ t: String, _ a: Selector?, _ k: String = "", _ mods: NSEvent.ModifierFlags = .command, target: AnyObject? = nil) -> NSMenuItem {
            let i = NSMenuItem(title: t, action: a, keyEquivalent: k); i.keyEquivalentModifierMask = mods; i.target = target; return i
        }
        sub("STUDIO", [item("About BLONDA STUDIO", #selector(about), target: self), .separator(),
                       item("Hide STUDIO", #selector(NSApplication.hide(_:)), "h"),
                       item("Hide Others", #selector(NSApplication.hideOtherApplications(_:)), "h", [.command, .option]),
                       item("Show All", #selector(NSApplication.unhideAllApplications(_:))), .separator(),
                       item("Quit STUDIO", #selector(NSApplication.terminate(_:)), "q")])
        sub("File", [item("New", #selector(newDoc), "n", target: self), item("Open…", #selector(openDoc), "o", target: self), .separator(),
                     item("Save", #selector(saveDoc), "s", target: self), item("Save As…", #selector(saveDocAs), "s", [.command, .shift], target: self), .separator(),
                     item("Export Stems & MIDI…", #selector(exportStems), "e", target: self), .separator(),
                     item("Choose Sound Pack Folder…", #selector(choosePack), target: self), item("Choose Serum Folder…", #selector(chooseSerum), target: self)])
        sub("Edit", [item("Undo", #selector(undo), "z", target: self), item("Redo", #selector(redo), "z", [.command, .shift], target: self), .separator(),
                     item("Cut", #selector(PianoRollView.cut(_:)), "x"), item("Copy", #selector(PianoRollView.copy(_:)), "c"),
                     item("Paste", #selector(PianoRollView.paste(_:)), "v"), item("Duplicate", #selector(PianoRollView.duplicate(_:)), "d"),
                     item("Delete", #selector(PianoRollView.delete(_:))), item("Select All", #selector(NSResponder.selectAll(_:)), "a")])
        sub("Transport", [item("Play / Stop  (Space)", #selector(playStop), target: self),
                          item("Arrangement On / Off", #selector(toggleArr), "r", [.command, .shift], target: self),
                          item("Loop", #selector(toggleLoop), "l", [.command, .shift], target: self)])
        sub("View", [item("Mixer", #selector(toggleMixerPane), "x", [.command, .option], target: self),
                     item("Sounds", #selector(toggleSounds), "s", [.command, .option], target: self),
                     item("Mixer in Own Window", #selector(showMixerWindow), "m", [.command, .option], target: self), .separator(),
                     item("Zoom In (Time)", #selector(zoomIn), "+", target: self), item("Zoom Out (Time)", #selector(zoomOut), "-", target: self)])
        let win = [item("SEQ.3", #selector(showSEQ3), "1", target: self), item("DAW", #selector(showDAW), "2", target: self), .separator(),
                   item("Minimize", #selector(NSWindow.performMiniaturize(_:)), "m"), item("Zoom", #selector(NSWindow.performZoom(_:)))]
        sub("Window", win)
        NSApp.mainMenu = bar
        NSApp.windowsMenu = bar.item(withTitle: "Window")?.submenu
    }

    @objc private func exportStems() { Exporter.run(from: main.window) }
    @objc private func choosePack() {
        guard let u = pickFolder("Choose the BLONDA sound pack folder (blonda-pack, with pack.json)", start: SoundLoader.shared.packDir) else { return }
        guard FileManager.default.fileExists(atPath: u.appendingPathComponent("pack.json").path) else {
            let a = NSAlert(); a.messageText = "No pack.json in that folder"; a.informativeText = "Pick the folder called blonda-pack."; a.runModal(); return
        }
        SoundLoader.shared.setPackDir(u)
    }
    @objc private func chooseSerum() {
        guard let u = pickFolder("Choose the Serum 2 Presets folder", start: SoundLoader.shared.serumRoot) else { return }
        SoundLoader.shared.setSerumRoot(u)
    }
    private func pickFolder(_ msg: String, start: URL?) -> URL? {
        let o = NSOpenPanel(); o.canChooseDirectories = true; o.canChooseFiles = false; o.allowsMultipleSelection = false
        o.message = msg; o.directoryURL = start
        return o.runModal() == .OK ? o.url : nil
    }
    @objc private func about() {
        let a = NSAlert(); a.messageText = "BLONDA STUDIO"
        a.informativeText = "\(Theme.version)\nSEQ.3 for Mac – same sound engine, same projects."
        a.runModal()
    }
    @objc private func undo() { p.undo() }
    @objc private func redo() { p.redo() }
    @objc private func playStop() { PlayClock.shared.togglePlay() }
    @objc private func toggleArr() { p.checkpoint(); p.arrOn.toggle(); if p.arrOn && p.sections.isEmpty { p.sections = [p.newSection(after: -1)] }; p.commit() }
    @objc private func toggleLoop() { p.checkpoint(); p.arrLoop.toggle(); p.commit() }
    @objc private func toggleMixerPane() { main.toggleMixer() }
    @objc private func toggleSounds() { main.showBottom("sounds") }
    @objc private func showMixerWindow() {
        if mixerWindow == nil { mixerWindow = MixerWindowController() }
        mixerWindow?.showWindow(nil)
    }
    @objc private func zoomIn() { main.arrange.barW = min(120, main.arrange.barW * 1.25) }
    @objc private func zoomOut() { main.arrange.barW = max(10, main.arrange.barW / 1.25) }

    func validateMenuItem(_ item: NSMenuItem) -> Bool {
        switch item.action {
        case #selector(undo): return p.canUndo
        case #selector(redo): return p.canRedo
        case #selector(toggleMixerPane): item.state = main?.mixerShown == true ? .on : .off; return true
        case #selector(toggleSounds): item.state = main?.bottomMode == "sounds" ? .on : .off; return true
        case #selector(toggleArr): item.state = p.arrOn ? .on : .off; return true
        case #selector(toggleLoop): item.state = p.arrLoop ? .on : .off; return true
        default: return true
        }
    }

    // MARK: filer
    private static let types: [UTType] = [.json]

    private func confirmDiscard() -> Bool {
        guard p.dirty else { return true }
        let a = NSAlert()
        a.messageText = "Save changes to \(p.fileURL?.lastPathComponent ?? "this project")?"
        a.addButton(withTitle: "Save"); a.addButton(withTitle: "Cancel"); a.addButton(withTitle: "Don't Save")
        switch a.runModal() {
        case .alertFirstButtonReturn: return save(as: p.fileURL == nil)
        case .alertThirdButtonReturn: return true
        default: return false
        }
    }
    @objc private func newDoc() {
        guard confirmDiscard() else { return }
        StudioEngine.shared().setPlaying(false)
        let d = StudioProject.makeDefault()
        p.replace(S: d.S, wrapper: nil, url: nil)
    }
    @objc private func openDoc() {
        guard confirmDiscard() else { return }
        let o = NSOpenPanel()
        o.allowedContentTypes = Self.types
        o.allowsMultipleSelection = false
        o.message = "Open a SEQ.3 project (.blonda.json)"
        guard o.runModal() == .OK, let url = o.url else { return }
        _ = open(url)
    }
    @discardableResult private func open(_ url: URL) -> Bool {
        do {
            let d = try Data(contentsOf: url)
            let (S, w) = try StudioProject.parse(d)
            StudioEngine.shared().setPlaying(false)
            p.replace(S: S, wrapper: w, url: url)
            NSDocumentController.shared.noteNewRecentDocumentURL(url)
            return true
        } catch {
            let a = NSAlert(); a.messageText = "Could not open \(url.lastPathComponent)"; a.informativeText = error.localizedDescription; a.runModal()
            return false
        }
    }
    @objc private func saveDoc() { _ = save(as: p.fileURL == nil) }
    @objc private func saveDocAs() { _ = save(as: true) }
    private func save(as ask: Bool) -> Bool {
        var url = p.fileURL
        if ask || url == nil {
            let s = NSSavePanel()
            s.allowedContentTypes = Self.types
            s.nameFieldStringValue = (p.fileURL?.deletingPathExtension().deletingPathExtension().lastPathComponent ?? "project") + ".blonda.json"
            guard s.runModal() == .OK, let u = s.url else { return false }
            url = u
        }
        guard let url else { return false }
        do {
            try p.fileData().write(to: url, options: .atomic)
            p.markSaved(url)
            NSDocumentController.shared.noteNewRecentDocumentURL(url)
            return true
        } catch {
            let a = NSAlert(); a.messageText = "Could not save"; a.informativeText = error.localizedDescription; a.runModal()
            return false
        }
    }
}
