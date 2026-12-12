import AppKit
import WebKit

/// SEQ.3-fönstret i STUDIO: SEQ.3:s egen sida (Resources/seq3page.html, samma som SEQ.3-appen visar) i ett eget fönster,
/// så att allt SEQ.3 har ser ut och fungerar exakt som i SEQ.3. Sidan får samma brygga som SEQ.3-appen (Shell/Sources/
/// Bridge.swift, delad kod) och spelar genom STUDIO:s C++-motor (StudioEngine, samma Host som DAW-fönstret använder).
/// DAW-fönstret (arrangemang, pianorulle, mixer, export, bibliotek) ligger bredvid – gärna på en andra skärm.
/// Projektet: sidan skickar sitt S till motorn ("native"/"project"); STUDIO tar samma S som sitt projekt (STUDIO:s egna
/// fält som börjar med _ behålls). Ändrar DAW-fönstret något skickas S tillbaka in i sidan. Sidans egna bibliotek,
/// inställningar och projekt sparas i STUDIO:s webblagring (som i SEQ.3-appen), skilda från SEQ.3-appens.
final class SEQ3WindowController: NSWindowController, NSWindowDelegate, WKScriptMessageHandler, WKNavigationDelegate, WKUIDelegate {
    static var shared: SEQ3WindowController?
    let web: WKWebView
    private var meterTimer: Timer?, nativeTimer: Timer?
    private let midi = MIDIBridge()   // samma CoreMIDI-brygga som SEQ.3-appen (porten "BLONDA SEQ3" för andra appar)
    private var applyingFromPage = false
    private(set) var pageReady = false
    private(set) var lastNative: [String: Any] = [:]
    private var p: StudioProject { StudioProject.current }

    init() {
        let cfg = WKWebViewConfiguration()
        cfg.setURLSchemeHandler(BrainScheme.shared, forURLScheme: BrainScheme.scheme)
        cfg.websiteDataStore = .default()   // sidans bibliotek och inställningar finns kvar mellan starterna
        cfg.mediaTypesRequiringUserActionForPlayback = []
        cfg.defaultWebpagePreferences.preferredContentMode = .desktop
        cfg.userContentController.addUserScript(WKUserScript(source: Bridge.script(platform: "mac", selfTest: false), injectionTime: .atDocumentStart, forMainFrameOnly: true))
        web = WKWebView(frame: NSRect(x: 0, y: 0, width: 1500, height: 940), configuration: cfg)
        if #available(macOS 13.3, *) { web.isInspectable = true }
        web.setValue(false, forKey: "drawsBackground")
        let w = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1500, height: 940), styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false)
        w.title = "SEQ.3"
        w.backgroundColor = Theme.bg
        w.appearance = NSAppearance(named: .darkAqua)
        w.minSize = NSSize(width: 900, height: 600)
        w.setFrameAutosaveName("StudioSEQ3")
        w.tabbingMode = .disallowed
        w.contentView = web
        super.init(window: w)
        w.delegate = self
        cfg.userContentController.add(WeakHandler(self), name: "blonda")
        web.navigationDelegate = self
        web.uiDelegate = self
        NotificationCenter.default.addObserver(self, selector: #selector(projectChanged), name: StudioProject.changed, object: nil)
        midi.onPorts = { [weak self] ins, outs in
            let enc = { (p: [MIDIBridge.Port]) in p.map { ["id": $0.id, "name": $0.name, "man": $0.man] } }
            self?.call("__blonda.midiPorts", ["ins": enc(ins), "outs": enc(outs)])
        }
        midi.onInput = { [weak self] batch in self?.call("__blonda.midiBatch", batch.map { [$0.0, $0.1.map { Int($0) }, $0.2] as [Any] }) }
        web.load(URLRequest(url: BrainScheme.startURL))
        Self.shared = self
    }
    required init?(coder: NSCoder) { fatalError() }

    func windowShouldClose(_ sender: NSWindow) -> Bool { sender.orderOut(nil); return false }   // stängs bara undan; finns i Fönster-menyn

    // MARK: sidan → STUDIO
    func userContentController(_ uc: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let b = message.body as? [String: Any], let t = b["t"] as? String else { return }
        switch t {
        case "native": native(b)
        case "meters":
            meterTimer?.invalidate(); meterTimer = nil
            if (b["on"] as? Bool) == true {
                let n = max(256, min(8192, (b["n"] as? NSNumber)?.intValue ?? 2048))
                let tm = Timer(timeInterval: 1.0 / 30, repeats: true) { [weak self] _ in self?.call("__blonda.meters", StudioEngine.shared().pageMeters(n)) }
                RunLoop.main.add(tm, forMode: .common); meterTimer = tm
            }
        case "export": exportAudio(b)
        case "save": save(b)
        case "midi-open": midi.open(selfTest: false)
        case "midi-out":
            guard let id = b["id"] as? String, let d = b["d"] as? [NSNumber] else { return }
            midi.send(id: id, bytes: d.map { UInt8(truncatingIfNeeded: $0.intValue) }, delayMs: (b["dl"] as? NSNumber)?.doubleValue ?? 0)
        case "pick-audio": pickAudio(b)
        case "pick-done": break
        case "lib": call("__blonda.libReply", ["id": b["id"] ?? 0, "roots": [Any](), "n": 0, "ok": false, "err": "not in STUDIO yet"])
        case "suno": call("__blonda.sunoDone", [b["id"] ?? 0, false, "Suno is not in STUDIO yet"])
        case "log": NSLog("SEQ3 page: %@", String(describing: b["m"] ?? ""))
        default: break
        }
    }

    private func native(_ b: [String: Any]) {
        let e = StudioEngine.shared()
        switch b["op"] as? String ?? "" {
        case "on":
            _ = e.start()
            if let j = b["json"] as? String { project(j) }
            if nativeTimer == nil {
                let tm = Timer(timeInterval: 0.25, repeats: true) { [weak self] _ in self?.nativeState() }
                RunLoop.main.add(tm, forMode: .common); nativeTimer = tm
            }
            nativeState()
        case "off": e.setPlaying(false); nativeState()   // motorn är STUDIO:s: den stängs inte av, bara tystas
        case "project": if let j = b["json"] as? String { project(j) }
        case "play":
            if let at = (b["at"] as? NSNumber)?.doubleValue, (b["on"] as? Bool) ?? false { e.playAtEngineTime(at) }
            else { e.setPlaying((b["on"] as? Bool) ?? false, in: (b["delay"] as? NSNumber)?.doubleValue ?? 0, preroll: (b["pre"] as? NSNumber)?.doubleValue ?? 0.06) }
        case "sample":
            guard let sid = b["id"] as? String, let l = (b["l"] as? String).flatMap({ Data(base64Encoded: $0) }), let r = (b["r"] as? String).flatMap({ Data(base64Encoded: $0) }) else { return }
            e.addSample(sid, left: l, right: r)
        case "note":
            let t = (b["tr"] as? NSNumber)?.intValue ?? -1, n = (b["n"] as? NSNumber)?.intValue ?? 60, v = (b["v"] as? NSNumber)?.floatValue ?? 0.8
            if let at = (b["at"] as? NSNumber)?.doubleValue { e.note(track: t, note: n, velocity: v, on: (b["on"] as? Bool) ?? false, atEngineTime: at) }
            else if (b["on"] as? Bool) ?? false { e.noteOn(track: t, note: n, velocity: v) } else { e.noteOff(track: t, note: n) }
        case "knob": if let k = b["key"] as? String { e.knob(k, value: (b["v"] as? NSNumber)?.floatValue ?? 0) }
        case "clips": if let j = b["json"] as? String { e.clipQueue(j) }
        case "perform": e.livePerform((b["on"] as? Bool) ?? false, f: (b["f"] as? NSNumber)?.floatValue ?? 0, fx: (b["fx"] as? NSNumber)?.floatValue ?? 0)
        case "repeat": e.beatRepeat((b["m"] as? NSNumber)?.intValue ?? 0, div: (b["i"] as? NSNumber)?.intValue ?? 0)
        case "stxlive": e.stxLive((b["fx"] as? NSNumber)?.intValue ?? 0, on: (b["on"] as? Bool) ?? false)
        case "dunkaud":
            e.dunkAudition((b["c"] as? NSNumber)?.intValue ?? 0, track: (b["i"] as? NSNumber)?.intValue ?? -1, vel: (b["v"] as? NSNumber)?.floatValue ?? 0.9,
                           tune: (b["tu"] as? NSNumber)?.floatValue ?? 0, delay: (b["dl"] as? NSNumber)?.doubleValue ?? 0)
        case "preview":
            e.previewSample((b["id"] as? String) ?? "", rate: (b["rate"] as? NSNumber)?.floatValue ?? 1, gain: (b["g"] as? NSNumber)?.floatValue ?? 1,
                            off: (b["off"] as? NSNumber)?.doubleValue ?? 0, dur: (b["dur"] as? NSNumber)?.doubleValue ?? -1)
        case "glitch":
            let n = { (k: String) -> Double in (b[k] as? NSNumber)?.doubleValue ?? 0 }
            e.glitchPads(Int(n("src")), mods: Int(n("mods")), slice: Float(n("sl")), value: Float(n("p")), gate: Float(n("gs")), bits: Int(n("cb")))
        default: break
        }
    }
    private func nativeState() {
        let e = StudioEngine.shared(), f = { (x: Double) -> Double in x.isFinite ? x : -1 }
        lastNative = ["on": e.sampleRate > 0, "playing": e.playing, "step": e.currentStep, "load": f(e.load), "peak": f(e.peak), "sr": f(e.sampleRate), "restarts": 0, "et": e.engineTime, "want": e.takeWants()]
        call("__blonda.nativeState", lastNative)
    }

    /// Sidans projekt blir STUDIO:s (utan ångra-steg: sidan har sin egen ångra). Motorn får det direkt.
    private func project(_ json: String) {
        guard let d = json.data(using: .utf8), let S = try? JSONSerialization.jsonObject(with: d) as? [String: Any] else { return }
        applyingFromPage = true
        p.takeFromPage(S)
        applyingFromPage = false
        pageReady = true
    }
    /// DAW-fönstret ändrade projektet: samma S in i sidan (som när SEQ.3 öppnar ett projekt), så båda visar detsamma.
    @objc private func projectChanged() {
        guard pageReady, !applyingFromPage, !p.lastChangeFromPage else { return }
        pushTimer?.invalidate()
        pushTimer = Timer.scheduledTimer(withTimeInterval: 0.15, repeats: false) { [weak self] _ in self?.pushToPage() }
    }
    private var pushTimer: Timer?
    private func pushToPage() {
        let S = p.S.filter { !$0.key.hasPrefix("_") }
        guard JSONSerialization.isValidJSONObject(S), let d = try? JSONSerialization.data(withJSONObject: S), let j = String(data: d, encoding: .utf8) else { return }
        web.evaluateJavaScript("(()=>{try{Object.assign(__seq.S,\(j));__seq.applyAll&&__seq.applyAll()}catch(e){}})()", completionHandler: nil)
    }

    private func call(_ fn: String, _ arg: Any) {
        let valid = (arg is [Any] || arg is [String: Any]) ? JSONSerialization.isValidJSONObject(arg) : (arg is String || arg is NSNumber || arg is NSNull)
        guard valid, let data = try? JSONSerialization.data(withJSONObject: arg, options: .fragmentsAllowed), let json = String(data: data, encoding: .utf8) else { return }
        web.evaluateJavaScript("window.__blonda&&\(fn)(\(json))", completionHandler: nil)
    }

    // MARK: spara och exportera (sidans egna knappar)
    private func reply(_ id: Int, ok: Bool, code: String = "") { web.evaluateJavaScript("window.__blonda&&__blonda.saved(\(id),\(ok),'\(code)')", completionHandler: nil) }
    private func save(_ b: [String: Any]) {
        let id = (b["id"] as? NSNumber)?.intValue ?? 0
        guard let b64 = b["b64"] as? String, let data = Data(base64Encoded: b64) else { reply(id, ok: false, code: "failed"); return }
        saveData(id, name: b["name"] as? String ?? "export", data: data)
    }
    private func saveData(_ id: Int, name: String, data: Data) {
        let panel = NSSavePanel()
        panel.nameFieldStringValue = name.replacingOccurrences(of: "/", with: "-").replacingOccurrences(of: ":", with: "-")
        panel.beginSheetModal(for: window!) { [weak self] r in
            guard r == .OK, let url = panel.url else { self?.reply(id, ok: false, code: "declined"); return }
            do { try data.write(to: url); self?.reply(id, ok: true) } catch { self?.reply(id, ok: false, code: "failed") }
        }
    }
    private func exportAudio(_ b: [String: Any]) {
        let id = (b["id"] as? NSNumber)?.intValue ?? 0
        if (b["cancel"] as? Bool) == true { StudioEngine.shared().cancelPageExport(); return }
        guard let json = b["json"] as? String, let plan = b["plan"] as? [[String: Any]] else { reply(id, ok: false, code: "failed"); return }
        let name = (b["name"] as? String) ?? "export.zip"
        StudioEngine.shared().pageExport(json: json, plan: plan, secs: (b["secs"] as? NSNumber)?.doubleValue ?? 8, song: (b["song"] as? Bool) ?? false,
                                        tail: (b["tail"] as? Bool) ?? true, progress: { [weak self] v in self?.call("__blonda.exportProgress", NSNumber(value: v)) },
                                        done: { [weak self] zip, err in
            guard let self else { return }
            guard let zip else { self.reply(id, ok: false, code: err == nil ? "declined" : "failed"); return }
            self.saveData(id, name: name, data: zip)
        })
    }
    /// Importera ljud: macOS egen filväljare; filerna läses av sidan som när man väljer filer i SEQ.3.
    private func pickAudio(_ b: [String: Any]) {
        let id = (b["id"] as? NSNumber)?.intValue ?? 0
        let panel = NSOpenPanel()
        panel.allowsMultipleSelection = true; panel.canChooseDirectories = false
        panel.allowedContentTypes = (b["json"] as? Bool) == true ? [.json] : [.audio]
        panel.beginSheetModal(for: window!) { [weak self] r in
            guard let self else { return }
            guard r == .OK else { self.call("__blonda.picked", [id, [Any]()]); return }
            let files: [[String: Any]] = panel.urls.compactMap { u in
                guard let d = try? Data(contentsOf: u) else { return nil }
                let mime = u.pathExtension.lowercased() == "json" ? "application/json" : "audio/" + (u.pathExtension.lowercased() == "mp3" ? "mpeg" : u.pathExtension.lowercased())
                return ["u": "data:\(mime);base64," + d.base64EncodedString(), "name": u.lastPathComponent, "type": mime]
            }
            self.web.evaluateJavaScript("window.__blonda&&__blonda.picked(\(id),\(String(data: (try? JSONSerialization.data(withJSONObject: files)) ?? Data("[]".utf8), encoding: .utf8) ?? "[]"))", completionHandler: nil)
        }
    }

    /// När sidan startat: förbi startskärmen och C++-motorn på (sidan tystnar och skickar sitt projekt), som i SEQ.3-appen
    /// med "native audio" påslaget. STUDIO spelar alltid genom motorn.
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) { startPage(tries: 50) }
    private func startPage(tries: Int) {
        web.evaluateJavaScript("!!(window.__seq&&window.__natSetOn)") { [weak self] v, _ in
            guard let self else { return }
            if (v as? Bool) == true {
                // STUDIO:s projekt in i sidan först (STUDIO-filen är det som gäller), sedan motorn på
                let S = self.p.S.filter { !$0.key.hasPrefix("_") }
                let j = (try? JSONSerialization.data(withJSONObject: S)).flatMap { String(data: $0, encoding: .utf8) } ?? "{}"
                self.web.evaluateJavaScript("(()=>{try{Object.assign(__seq.S,\(j));__seq.applyAll&&__seq.applyAll()}catch(e){};try{const b=document.getElementById('startBtn');if(b&&!document.getElementById('start').hidden)b.click()}catch(e){};setTimeout(()=>{try{__natSetOn(true)}catch(e){}},600)})()", completionHandler: nil)
            } else if tries > 0 { DispatchQueue.main.asyncAfter(deadline: .now() + 0.2) { self.startPage(tries: tries - 1) } }
        }
    }

    // länkar utanför sidan öppnas i webbläsaren
    func webView(_ webView: WKWebView, decidePolicyFor a: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        if let u = a.request.url, let s = u.scheme, ["http", "https", "mailto"].contains(s) { NSWorkspace.shared.open(u); decisionHandler(.cancel); return }
        decisionHandler(.allow)
    }
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { webView.load(URLRequest(url: BrainScheme.startURL)) }
}

/// WKUserContentController håller sin hanterare hårt; den här håller fönstret svagt (inget kretslopp).
final class WeakHandler: NSObject, WKScriptMessageHandler {
    weak var target: WKScriptMessageHandler?
    init(_ t: WKScriptMessageHandler) { target = t }
    func userContentController(_ uc: WKUserContentController, didReceive m: WKScriptMessage) { target?.userContentController(uc, didReceive: m) }
}
