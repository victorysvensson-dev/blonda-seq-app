import UIKit
import AVFoundation
import WebKit
import UniformTypeIdentifiers

/// Hosts the page in a WKWebView and answers what the page asks the app for (MIDI, saving files, screen on).
final class ShellController: UIViewController, WKNavigationDelegate, WKUIDelegate, UIDocumentPickerDelegate {
    private var web: WKWebView!
    private let midi = MIDIBridge()
    private let link = LinkBridge()
    private let args = ProcessInfo.processInfo.arguments
    private lazy var selfTest = args.contains("-selftest")

    private var pendingSave: (id: Int, dir: URL)?
    private let cpuMeter = CPUMeter()
    // self-test results from the app's side
    private var testOut: [[UInt8]] = []
    private var testSaveBytes = -1
    private var testExportBytes = -1
    private var meterTimer: Timer?
    /// (v365) the Suno module: the user's own Suno account (and, if they want, their own Claude key)
    private lazy var suno: SunoBridge = {
        let b = SunoBridge(reply: { [weak self] id, ok, payload in
            self?.call("__blonda.sunoDone", [id, ok, payload])
        }, anchor: { [weak self] in self?.view.window })
        b.step = { [weak self] m in self?.call("__blonda.sunoStep", m) }
        return b
    }()

    static let platform: String = {
        #if targetEnvironment(macCatalyst)
        return "mac"
        #else
        return UIDevice.current.userInterfaceIdiom == .pad ? "ipad" : "iphone"
        #endif
    }()

    override func loadView() {
        let cfg = WKWebViewConfiguration()
        cfg.setURLSchemeHandler(BundleScheme(), forURLScheme: BundleScheme.scheme)
        cfg.websiteDataStore = .default()                 // projects and the sample library are kept between launches
        cfg.allowsInlineMediaPlayback = true
        cfg.mediaTypesRequiringUserActionForPlayback = []
        cfg.defaultWebpagePreferences.preferredContentMode = Self.platform == "mac" ? .desktop : .mobile
        let uc = cfg.userContentController
        uc.addUserScript(WKUserScript(source: Bridge.script(platform: Self.platform, selfTest: selfTest),
                                      injectionTime: .atDocumentStart, forMainFrameOnly: true))
        if Diagnostics.enabled {
            // the marker file may hold a measuring script of its own (so a new measurement needs no new build)
            let custom = (try? String(contentsOfFile: Diagnostics.markerPath, encoding: .utf8))?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
            uc.addUserScript(WKUserScript(source: custom.isEmpty ? Bridge.diag : custom, injectionTime: .atDocumentStart, forMainFrameOnly: true))
            Diagnostics.log("SEQ3 \(Bundle.main.infoDictionary?["CFBundleVersion"] ?? "?") started on \(Self.platform)")
        }
        uc.add(MessageProxy(self), name: "blonda")

        _ = UIScrollView.blondaNoIndicators   // (v522) before the web view makes any scroll view
        web = WKWebView(frame: .zero, configuration: cfg)
        web.isOpaque = false
        let bg = UIColor(red: 23 / 255, green: 24 / 255, blue: 26 / 255, alpha: 1)
        web.backgroundColor = bg
        web.scrollView.backgroundColor = bg
        web.scrollView.contentInsetAdjustmentBehavior = .never   // the page handles the safe areas itself
        web.scrollView.bounces = false
        web.allowsLinkPreview = false
        web.allowsBackForwardNavigationGestures = false
        web.isInspectable = true                                 // Safari > Develop can inspect the page
        web.navigationDelegate = self
        web.uiDelegate = self
        view = web
        hideInputBars()
        NotificationCenter.default.addObserver(forName: UIResponder.keyboardWillShowNotification, object: nil, queue: .main) { [weak self] _ in self?.hideInputBars() }

        // (v511) a PLUG module's MIDI out (its own thread): to every output, at the time its block is heard
        let midiRef = midi
        NativeAudio.shared().plugMidi = { d, ticks in midiRef.sendAll(bytes: [UInt8](d), ticks: ticks) }
        midi.onPorts = { [weak self] ins, outs in
            let enc = { (p: [MIDIBridge.Port]) in p.map { ["id": $0.id, "name": $0.name, "man": $0.man] } }
            self?.call("__blonda.midiPorts", ["ins": enc(ins), "outs": enc(outs)])
        }
        midi.onInput = { [weak self] batch in
            self?.call("__blonda.midiBatch", batch.map { [$0.0, $0.1.map { Int($0) }, $0.2] as [Any] })
        }
        midi.onTestOut = { [weak self] bytes in self?.testOut.append(bytes) }
        link.onState = { [weak self] st in self?.call("__blonda.linkState", st) }
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        observeWake()
        web.load(URLRequest(url: BundleScheme.startURL))
        if selfTest { MuscriptorBridge.shared.startSelfTest() }   // (v549) in the background from the start: the report only reads the result
        if selfTest {
            // if the page never reports, the app still writes what it knows, so a hang can be told apart from a crash
            DispatchQueue.main.asyncAfter(deadline: .now() + 270) { [weak self] in
                guard let self, !self.testDone else { return }
                // is the page's JavaScript still answering (frozen timers) or is its thread stuck? Ask it, wait at most 5 s
                var answered = false
                self.web.evaluateJavaScript("JSON.stringify({ready:document.readyState,hidden:document.hidden,audio:(function(){try{var A=window.__seq&&__seq.Aref&&__seq.Aref(),c=A&&A.out&&A.out.context;return c?c.state:null}catch(e){return String(e)}})(),t:Math.round(performance.now())})") { [weak self] r, e in
                    guard let self, !answered else { return }; answered = true
                    self.finishSelfTest(["fatal": "the page did not report within 270 s", "jsAnswer": (r as? String) ?? ("error: " + (e?.localizedDescription ?? "none"))])
                }
                DispatchQueue.main.asyncAfter(deadline: .now() + 5) { [weak self] in
                    guard let self, !answered else { return }; answered = true
                    self.finishSelfTest(["fatal": "the page did not report within 270 s", "jsAnswer": "no answer in 5 s: the page's thread is stuck"])
                }
            }
        }
    }

    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        NotificationCenter.default.addObserver(forName: UIWindow.didBecomeKeyNotification, object: view.window, queue: .main) { [weak self] _ in
            self?.focusPage("window became active")
        }
        // the window on the Mac: not smaller than a phone
        if let scene = view.window?.windowScene {
            scene.sizeRestrictions?.minimumSize = CGSize(width: 390, height: 640)
        }
    }

    // MARK: - scroll indicators

    /// The page hides the scroll bars of its scroll areas (the card columns, lists). Safari on the Mac honours that, but
    /// in the app (and on the iPad) WebKit draws each scroll area as a native scroll view with its own indicator, which
    /// ignores the page's CSS – a grey bar appeared at the side of the column while scrolling. The page's own scroll
    /// areas get no indicator, as on the web; the scroll areas come and go with the page, so this runs again regularly.
    private var indicatorTimer: Timer?
    private func hideScrollIndicators() {
        _ = UIScrollView.blondaNoIndicators   // (v522) every scroll view, from its first layout (see the extension at the end)
        func walk(_ v: UIView) {
            for sub in v.subviews {
                if let sv = sub as? UIScrollView { sv.showsVerticalScrollIndicator = false; sv.showsHorizontalScrollIndicator = false }
                walk(sub)
            }
        }
        walk(web.scrollView)
        // WebKit turns pinch back on when the page's layout changes, so this is kept off every time
        web.scrollView.pinchGestureRecognizer?.isEnabled = false
        web.scrollView.minimumZoomScale = 1
        web.scrollView.maximumZoomScale = 1
        if web.scrollView.zoomScale != 1 { web.scrollView.setZoomScale(1, animated: false) }
        if indicatorTimer == nil {
            indicatorTimer = Timer.scheduledTimer(withTimeInterval: 1.0, repeats: true) { [weak self] _ in self?.hideScrollIndicators() }
        }
    }

    // MARK: - keyboard

    /// The page gets the keyboard only when the web view is the first responder. On the Mac nothing makes it that by
    /// itself (no view had keyboard focus, so space and the other shortcuts went to the app frame and were lost).
    /// The web view takes focus when the page has loaded and whenever the window becomes active.
    private func focusPage(_ why: String) {
        // (v455) back to the web view as first responder: giving the keyboard to WebKit's inner content view (v453) stopped the
        // spacebar (play / stop) on the Mac. Keys that reach the app are forwarded to the page (forward), and a focused text field
        // gets the typed text there, so typing works without it.
        let ok = web.becomeFirstResponder()
        Diagnostics.log("focus page (\(why)): \(ok)")
    }

    /// A key that still reaches the app frame (e.g. pressed before the page had focus) is handed to the page as the
    /// same keyboard event, and the page gets focus so the next keys go straight to it.
    override func pressesBegan(_ presses: Set<UIPress>, with event: UIPressesEvent?) {
        var rest = Set<UIPress>()
        for p in presses { if let k = p.key, forward(k, type: "keydown") { continue }; rest.insert(p) }
        if !presses.subtracting(rest).isEmpty { focusPage("key reached the app") }
        if !rest.isEmpty { super.pressesBegan(rest, with: event) }
    }

    override func pressesEnded(_ presses: Set<UIPress>, with event: UIPressesEvent?) {
        var rest = Set<UIPress>()
        for p in presses { if let k = p.key, forward(k, type: "keyup") { continue }; rest.insert(p) }
        if !rest.isEmpty { super.pressesEnded(rest, with: event) }
    }

    /// WKWebView's inner content view (the view that takes text input)
    static func contentView(of web: UIView) -> UIView? {
        var stack: [UIView] = [web]
        while let v = stack.popLast() { if String(describing: Swift.type(of: v)).hasPrefix("WKContent") { return v }; stack.append(contentsOf: v.subviews) }
        return nil
    }

    private func forward(_ k: UIKey, type: String) -> Bool {
        guard let (key, code) = Self.domKey(k) else { return false }
        let f = k.modifierFlags
        // ⌘-shortcuts belong to macOS and the menus (⌘Q, ⌘W, ⌘H …) – only ⌘Z / ⇧⌘Z (undo / redo) are the page's own
        if f.contains(.command) && code != "KeyZ" { return false }
        return send(type: type, key: key, code: code, shift: f.contains(.shift), alt: f.contains(.alternate), ctrl: f.contains(.control), cmd: f.contains(.command), chars: k.characters)
    }

    /// (v527) The spacebar (play / stop) as a key command of the app, so it reaches the page whoever has the keyboard: after a
    /// native sheet (the file picker of PLUG, a share sheet, the MIDI / Bluetooth panels) the web view no longer had it, and on
    /// iPadOS the web view's scroll view takes a free space for its own keyboard scrolling – space then did nothing. The press is
    /// handed to the page as the same keydown / keyup (a focused text field still gets its space, see send). Held space repeats
    /// as key commands do: a repeat within 0.3 s is ignored, so holding it does not start and stop over and over.
    override var keyCommands: [UIKeyCommand]? {
        let c = UIKeyCommand(input: " ", modifierFlags: [], action: #selector(spaceKey))
        if #available(iOS 15.0, *) { c.wantsPriorityOverSystemBehavior = true }
        return [c]
    }
    private var lastSpace = Date.distantPast
    @objc private func spaceKey() {
        let now = Date(); let rep = now.timeIntervalSince(lastSpace) < 0.3; lastSpace = now
        if rep { return }
        _ = send(type: "keydown", key: " ", code: "Space", shift: false, alt: false, ctrl: false, cmd: false, chars: " ")
        _ = send(type: "keyup", key: " ", code: "Space", shift: false, alt: false, ctrl: false, cmd: false, chars: " ")
        if web != nil, !web.isFirstResponder { focusPage("space") }
    }

    private func send(type: String, key: String, code: String, shift: Bool, alt: Bool, ctrl: Bool, cmd: Bool, chars: String) -> Bool {
        let args: [Any] = [type, key, code, shift, alt, ctrl, cmd, chars]
        guard let data = try? JSONSerialization.data(withJSONObject: args), let json = String(data: data, encoding: .utf8) else { return false }
        web.evaluateJavaScript("""
            ((a)=>{if(a[0]==='keydown'&&window.__undoTouch)window.__undoTouch();const el=(document.activeElement&&document.activeElement!==document.documentElement)?document.activeElement:document.body;
            const go=el.dispatchEvent(new KeyboardEvent(a[0],{key:a[1],code:a[2],shiftKey:a[3],altKey:a[4],ctrlKey:a[5],metaKey:a[6],bubbles:true,cancelable:true,composed:true}));
            /* (v453) a text field that has focus gets the typed text too (a bare key event types nothing), unless a handler took the key */
            const ed=el&&(el.isContentEditable||el.tagName==='TEXTAREA'||(el.tagName==='INPUT'&&!/^(button|checkbox|radio|range|submit|reset|color|file)$/i.test(el.type||'')));
            if(go&&ed&&a[0]==='keydown'&&!a[5]&&!a[6]){const t=a[7]||'';
              if(a[1]==='Backspace')document.execCommand('delete');else if(a[1]==='Delete')document.execCommand('forwardDelete');
              else if(a[1]==='Enter'){if(el.tagName==='TEXTAREA'||el.isContentEditable)document.execCommand('insertText',false,'\\n')}
              else if((a[1]==='ArrowLeft'||a[1]==='ArrowRight')&&typeof el.selectionStart==='number'){const p=Math.max(0,Math.min(el.value.length,(a[1]==='ArrowLeft'?el.selectionStart-1:el.selectionEnd+1)));el.setSelectionRange(p,p)}
              else if(t.length&&t.charCodeAt(0)>=32&&t!=='\\u{7f}')document.execCommand('insertText',false,t)}})(\(json))
            """, completionHandler: nil)
        Diagnostics.log("forwarded \(type) \(code) to the page")
        return true
    }

    /// UIKit key → the DOM's key and code.
    static func domKey(_ k: UIKey) -> (String, String)? {
        let u = UIKeyboardHIDUsage.self
        switch k.keyCode {
        case u.keyboardSpacebar: return (" ", "Space")
        case u.keyboardReturnOrEnter, u.keypadEnter: return ("Enter", "Enter")
        case u.keyboardEscape: return ("Escape", "Escape")
        case u.keyboardDeleteOrBackspace: return ("Backspace", "Backspace")
        case u.keyboardDeleteForward: return ("Delete", "Delete")
        case u.keyboardTab: return ("Tab", "Tab")
        case u.keyboardLeftArrow: return ("ArrowLeft", "ArrowLeft")
        case u.keyboardRightArrow: return ("ArrowRight", "ArrowRight")
        case u.keyboardUpArrow: return ("ArrowUp", "ArrowUp")
        case u.keyboardDownArrow: return ("ArrowDown", "ArrowDown")
        case u.keyboardHome: return ("Home", "Home")
        case u.keyboardEnd: return ("End", "End")
        case u.keyboardPageUp: return ("PageUp", "PageUp")
        case u.keyboardPageDown: return ("PageDown", "PageDown")
        default: break
        }
        let raw = k.keyCode.rawValue
        let ch = k.charactersIgnoringModifiers
        guard !ch.isEmpty else { return nil }
        if raw >= u.keyboardA.rawValue && raw <= u.keyboardZ.rawValue {
            let letter = Character(UnicodeScalar(UInt8(65 + raw - u.keyboardA.rawValue)))
            return (k.modifierFlags.contains(.shift) ? ch.uppercased() : ch, "Key\(letter)")
        }
        if raw >= u.keyboard1.rawValue && raw <= u.keyboard0.rawValue {
            let d = raw == u.keyboard0.rawValue ? 0 : raw - u.keyboard1.rawValue + 1
            return (ch, "Digit\(d)")
        }
        return (ch, "")
    }

    override var prefersHomeIndicatorAutoHidden: Bool { true }
    override var prefersStatusBarHidden: Bool { true }

    // MARK: - page → app

    fileprivate func handle(_ body: Any) {
        guard let b = body as? [String: Any], let t = b["t"] as? String else { return }
        switch t {
        case "midi-open":
            midi.open(selfTest: selfTest)
        case "plug":   // (v511) PLUG modules in the engine: load / kill / param / route
            let na = NativeAudio.shared(), k = (b["k"] as? NSNumber)?.intValue ?? -1
            guard k >= 0 && k < 4 else { return }
            switch b["op"] as? String ?? "" {
            case "load": if let c = b["code"] as? String { na.plugLoad(k, code: c) }
            case "kill": na.plugKill(k)
            case "param": if let id = b["id"] as? String { na.plugParam(k, id: id, value: (b["v"] as? NSNumber)?.doubleValue ?? 0) }
            case "route": na.plugRoute(k, from: (b["from"] as? NSNumber)?.intValue ?? -1, level: (b["lv"] as? NSNumber)?.floatValue ?? 0.8,
                                       insert: (b["ins"] as? Bool) ?? false, sends: (b["sends"] as? [NSNumber]) ?? [])
            default: break
            }
        case "midi-clear":   // (v517) MIDIOutput.clear(): the scheduled MIDI not yet sent is dropped (stop)
            midi.clear()
        case "midi-out":
            guard let id = b["id"] as? String, let d = b["d"] as? [NSNumber] else { return }
            midi.send(id: id, bytes: d.map { UInt8(truncatingIfNeeded: $0.intValue) },
                      delayMs: (b["dl"] as? NSNumber)?.doubleValue ?? 0)
        case "meters":
            // the page's meters while the engine plays: ~30 times a second, only while the page reads them
            meterTimer?.invalidate(); meterTimer = nil
            if (b["on"] as? Bool) == true {
                let n = max(256, min(8192, (b["n"] as? NSNumber)?.intValue ?? 2048))
                let t = Timer(timeInterval: 1.0 / 30, repeats: true) { [weak self] _ in
                    let na = NativeAudio.shared()
                    guard let self = self, na.running else { return }
                    guard let m = na.meters(scope: n) as? [String: Any] else { return }
                    self.call("__blonda.meters", m)
                }
                RunLoop.main.add(t, forMode: .common); meterTimer = t
            }
        case "export":
            exportAudio(b)
        case "capture":   // (v539) the last seconds of the engine's master, saved like an export (256zzk)
            let id = (b["id"] as? NSNumber)?.intValue ?? 0
            let data = NativeAudio.shared().captureWav(secs: (b["secs"] as? NSNumber)?.doubleValue ?? 60)
            if data.count < 1000 { reply(id, ok: false, code: "empty") } else { saveData(id, name: (b["name"] as? String) ?? "capture.wav", data: data) }
        case "save":
            save(b)
        case "audio-in":
            audioIn(b)
        case "pick-audio":
            pickAudio(id: (b["id"] as? NSNumber)?.intValue ?? 0, multi: (b["multi"] as? Bool) ?? true,
                      json: (b["json"] as? Bool) ?? false, audio: (b["audio"] as? Bool) ?? true,
                      code: (b["code"] as? Bool) ?? false)
        case "lib":   // (v439) the sound library's folders
            libMsg(b)
        case "pick-done":
            if let id = (b["id"] as? NSNumber)?.intValue {
                try? FileManager.default.removeItem(at: BundleScheme.importRoot.appendingPathComponent("\(id)", isDirectory: true))
            }
        case "link":
            link.handle(b) { [weak self] vc in self?.presentLinkSettings(vc) }
        case "native":
            native(b)
        case "suno":
            suno.handle(b)
        case "ms":   // (v549) MuScriptor note reading (MuscriptorBridge)
            msMsg(b)
        case "playing":
            UIApplication.shared.isIdleTimerDisabled = (b["on"] as? Bool) ?? false
        case "log":
            NSLog("SEQ3 page: %@", String(describing: b["m"] ?? ""))
        case "diag":
            Diagnostics.log(String(describing: b["m"] ?? ""))
        case "mark":
            if (b["p"] as? String) == "begin" { cpuMeter.begin(b["name"] as? String ?? "?") } else { Diagnostics.log(cpuMeter.end()) }
        case "test-midi-send":
            if selfTest { midi.sendTest() }
        case "step":
            testStep = b["s"] as? String ?? "?"
        case "selftest":
            if selfTest { finishSelfTest(b["r"] as? [String: Any] ?? [:]) }
        default:
            break
        }
    }

    /// Abletons inställningsvy för Link: ett litet fönster med Klar-knapp (popover på iPad och Mac).
    private func presentLinkSettings(_ vc: UIViewController) {
        guard presentedViewController == nil else { return }
        vc.title = "Ableton Link"
        vc.navigationItem.rightBarButtonItem = UIBarButtonItem(systemItem: .done, primaryAction: UIAction { [weak self] _ in
            self?.dismiss(animated: true)
        })
        let nav = UINavigationController(rootViewController: vc)
        nav.preferredContentSize = CGSize(width: 320, height: 400)
        if Self.platform != "iphone" {
            nav.modalPresentationStyle = .popover
            if let pop = nav.popoverPresentationController {
                pop.sourceView = view
                pop.sourceRect = CGRect(x: view.bounds.midX, y: view.bounds.midY, width: 1, height: 1)
                pop.permittedArrowDirections = []
            }
        } else {
            nav.modalPresentationStyle = .formSheet
        }
        present(nav, animated: true)
    }

    // MARK: - coming back (background, a call, another app's audio): the session on again, both engines awake

    private var wakeObservers: [NSObjectProtocol] = []
    private func observeWake() {
        let nc = NotificationCenter.default
        let wake: (Notification) -> Void = { [weak self] _ in self?.wakeAudio() }
        wakeObservers.append(nc.addObserver(forName: UIApplication.didBecomeActiveNotification, object: nil, queue: .main, using: wake))
        wakeObservers.append(nc.addObserver(forName: AVAudioSession.interruptionNotification, object: nil, queue: .main) { [weak self] n in
            let t = (n.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt).flatMap(AVAudioSession.InterruptionType.init(rawValue:))
            if t == .ended { self?.wakeAudio() }
        })
        wakeObservers.append(nc.addObserver(forName: AVAudioSession.mediaServicesWereResetNotification, object: nil, queue: .main, using: wake))
        // (v436) lines from the Suno window (SunoWindow.log) into the page's error log
        wakeObservers.append(nc.addObserver(forName: Notification.Name("SEQ3Log"), object: nil, queue: .main) { [weak self] n in
            if let s = n.object as? String { self?.call("window.__el", s) }
        })
        wakeObservers.append(nc.addObserver(forName: .AVAudioEngineConfigurationChange, object: nil, queue: .main) { _ in NativeAudio.shared().resumeIfNeeded() })
    }
    private func wakeAudio() {
        Audio.reactivate()
        NativeAudio.shared().resumeIfNeeded()
        call("__blonda.wake", true)
    }

    // MARK: - native audio (the C++ engine plays, the page is the editor)

    private var nativeTimer: Timer?
    private func native(_ b: [String: Any]) {
        let na = NativeAudio.shared()
        switch b["op"] as? String ?? "" {
        case "on":
            call("__blonda.nativeState", ["stage": "the app got the switch"])
            do {
                do { try na.start() } catch { throw NSError(domain: "BLONDA", code: 2, userInfo: [NSLocalizedDescriptionKey: "audio engine did not start: " + error.localizedDescription]) }
                call("__blonda.nativeState", ["stage": "engine started (\(Int(na.sampleRate)) Hz), loading the project"])
                guard let j = b["json"] as? String else { throw NSError(domain: "BLONDA", code: 3, userInfo: [NSLocalizedDescriptionKey: "no project came with the switch"]) }
                do { try na.setProjectJSON(j) } catch { throw NSError(domain: "BLONDA", code: 4, userInfo: [NSLocalizedDescriptionKey: "project not loaded: " + error.localizedDescription]) }
                call("__blonda.nativeState", ["stage": "project loaded"])
                if nativeTimer == nil {
                    let t = Timer(timeInterval: 0.25, repeats: true) { [weak self] _ in self?.nativeState() }
                    RunLoop.main.add(t, forMode: .common); nativeTimer = t
                }
            } catch { let m = error.localizedDescription; call("__blonda.nativeState", ["on": false, "err": m.isEmpty ? "unknown error" : m]); return }
            nativeState()
        case "off":
            na.stop(); nativeTimer?.invalidate(); nativeTimer = nil; nativeState()
        case "project":
            guard let j = b["json"] as? String else { return }
            do { try na.setProjectJSON(j) } catch { call("__blonda.nativeState", ["on": na.running, "err": error.localizedDescription]) }
        case "play":
            if let at = (b["at"] as? NSNumber)?.doubleValue, (b["on"] as? Bool) ?? false { na.playAtEngineTime(at) }
            else { na.setPlaying((b["on"] as? Bool) ?? false, in: (b["delay"] as? NSNumber)?.doubleValue ?? 0, preroll: (b["pre"] as? NSNumber)?.doubleValue ?? 0.06) }
        case "sample":
            // a sample for the C++ engine: float32 left/right at the engine's rate, as base64 (sent once per sound)
            guard let sid = b["id"] as? String, let l = (b["l"] as? String).flatMap({ Data(base64Encoded: $0) }), let r = (b["r"] as? String).flatMap({ Data(base64Encoded: $0) }) else { return }
            na.addSample(sid, left: l, right: r)
        case "note":
            let t = (b["tr"] as? NSNumber)?.intValue ?? -1, n = (b["n"] as? NSNumber)?.intValue ?? 60
            if let at = (b["at"] as? NSNumber)?.doubleValue { na.note(track: t, note: n, velocity: (b["v"] as? NSNumber)?.floatValue ?? 0, on: (b["on"] as? Bool) ?? false, atEngineTime: at) }   // ahead of time: on the engine's clock
            else if (b["on"] as? Bool) ?? false { na.noteOn(track: t, note: n, velocity: (b["v"] as? NSNumber)?.floatValue ?? 0.8) } else { na.noteOff(track: t, note: n) }
        case "knob":   // (v352) a knob moved live: straight to the engine
            if let k = b["key"] as? String { na.knob(k, value: (b["v"] as? NSNumber)?.floatValue ?? 0) }
        case "clips":
            // the clip grid's queue (applied by the engine on its next bar)
            if let j = b["json"] as? String { na.clipQueue(j) }
        case "perform":
            // the live card's XY pad: f −1..1 lowpass / highpass, fx 0..1 echo + space
            na.livePerform((b["on"] as? Bool) ?? false, f: (b["f"] as? NSNumber)?.floatValue ?? 0, fx: (b["fx"] as? NSNumber)?.floatValue ?? 0)
        case "repeat":
            // the beat repeat: 1 engage, 2 change, 0 release; the division 0–8 (1/2 … 1/64)
            na.beatRepeat((b["m"] as? NSNumber)?.intValue ?? 0, div: (b["i"] as? NSNumber)?.intValue ?? 0)
        case "stxlive":
            // a Starter fx button held / let go on the page
            na.stxLive((b["fx"] as? NSNumber)?.intValue ?? 0, on: (b["on"] as? Bool) ?? false)
        case "dunkaud":
            // a DUNK pad tapped that is not its track's sound: channel c, into track i (−1: past the tracks)
            na.dunkAudition((b["c"] as? NSNumber)?.intValue ?? 0, track: (b["i"] as? NSNumber)?.intValue ?? -1,
                            vel: (b["v"] as? NSNumber)?.floatValue ?? 0.9, tune: (b["tu"] as? NSNumber)?.floatValue ?? 0,
                            delay: (b["dl"] as? NSNumber)?.doubleValue ?? 0)
        case "preview":
            // the sample library's preview (an empty id stops it)
            na.previewSample((b["id"] as? String) ?? "", rate: (b["rate"] as? NSNumber)?.floatValue ?? 1, gain: (b["g"] as? NSNumber)?.floatValue ?? 1,
                             off: (b["off"] as? NSNumber)?.doubleValue ?? 0, dur: (b["dur"] as? NSNumber)?.doubleValue ?? -1)
        case "glitch":
            // the page's glitch pads: source effect, mods bitmask, slice and gate slice in steps, the source's value, crush bits
            let num = { (k: String) -> Double in (b[k] as? NSNumber)?.doubleValue ?? 0 }
            na.glitchPads(Int(num("src")), mods: Int(num("mods")), slice: Float(num("sl")), value: Float(num("p")), gate: Float(num("gs")), bits: Int(num("cb")))
        default:
            break
        }
    }
    private func nativeState() {
        let na = NativeAudio.shared()
        na.resumeIfNeeded()   // stopped by iOS while on: build it again
        let f = { (x: Double) -> Double in x.isFinite ? x : -1 }   // NaN / infinity can't be sent as JSON
        call("__blonda.nativeState", ["on": na.running, "playing": na.playing, "step": na.currentStep, "load": f(na.load), "peak": f(na.peak), "sr": f(na.sampleRate), "restarts": na.restarts, "et": na.engineTime, "want": na.takeWants()])
        call("__blonda.plugAct", na.plugActivity())   // (v515) the PLUG card's picture: level and MIDI per slot, 4× a second
        let pm = na.plugTake()   // (v511) what the PLUG modules said (info, errors, logs, load)
        if !pm.isEmpty { call("__blonda.plugMsg", pm) }
    }

    /// Calls a function in the page with JSON arguments.
    private func call(_ fn: String, _ arg: Any) {
        // JSONSerialization throws an Objective-C exception (a crash, not an error) for anything it can't write,
        // so check first: containers must be valid JSON, and single values go through as JSON fragments.
        let valid = (arg is [Any] || arg is [String: Any]) ? JSONSerialization.isValidJSONObject(arg)
            : (arg is String || arg is NSNumber || arg is NSNull)
        if !valid { NSLog("SEQ3: could not send to the page %@: %@", fn, String(describing: arg)); web.evaluateJavaScript("window.__blonda&&__blonda.errs&&__blonda.errs.push('app could not send \(fn)')", completionHandler: nil); return }
        guard let data = try? JSONSerialization.data(withJSONObject: arg, options: .fragmentsAllowed), let json = String(data: data, encoding: .utf8) else { return }
        web.evaluateJavaScript("window.__blonda&&\(fn)(\(json))", completionHandler: nil)
    }

    // MARK: - saving files

    private func save(_ b: [String: Any]) {
        let id = (b["id"] as? NSNumber)?.intValue ?? 0
        guard let b64 = b["b64"] as? String, let data = Data(base64Encoded: b64) else {
            reply(id, ok: false, code: "failed"); return
        }
        saveData(id, name: b["name"] as? String ?? "export", data: data)
    }

    /// Export in native audio: the engine renders the project offline (the page's own audio is silent), then the zip is
    /// saved like any other file. Progress goes to the page as __blonda.exportProgress(0..1).
    private func exportAudio(_ b: [String: Any]) {
        let id = (b["id"] as? NSNumber)?.intValue ?? 0
        let na = NativeAudio.shared()
        if (b["cancel"] as? Bool) == true { na.cancelExport(); return }
        guard let json = b["json"] as? String, let plan = b["plan"] as? [[String: Any]] else { reply(id, ok: false, code: "failed"); return }
        let items: [[AnyHashable: Any]] = plan.map { d in var o: [AnyHashable: Any] = [:]; for (k, v) in d { o[k] = v }; return o }
        let secs: Double = (b["secs"] as? NSNumber)?.doubleValue ?? 8
        let song: Bool = (b["song"] as? Bool) ?? false
        let tail: Bool = (b["tail"] as? Bool) ?? true
        let name: String = (b["name"] as? String) ?? "export.zip"
        let progress: (Double) -> Void = { [weak self] p in self?.call("__blonda.exportProgress", NSNumber(value: p)) }
        let done: (Data?, String?) -> Void = { [weak self] zip, err in
            guard let self = self else { return }
            guard let zip = zip else { self.reply(id, ok: false, code: err == nil ? "declined" : "failed"); return }
            self.saveData(id, name: name, data: zip, export: true)
        }
        na.exportPlug = b["plug"] as? [[String: Any]]   // (v513) the PLUG modules render into the export too
        na.exportAudio(json: json, plan: items, secs: secs, song: song, tail: tail, progress: progress, done: done)
    }

    private func saveData(_ id: Int, name name0: String, data: Data, export: Bool = false) {
        var name = name0.replacingOccurrences(of: "/", with: "-").replacingOccurrences(of: ":", with: "-")
        if name.isEmpty || name.hasPrefix(".") { name = "export" + name }
        let dir = FileManager.default.temporaryDirectory.appendingPathComponent("export-\(UUID().uuidString)", isDirectory: true)
        let url = dir.appendingPathComponent(name)
        do {
            try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
            try data.write(to: url)
        } catch {
            reply(id, ok: false, code: "failed"); return
        }
        if selfTest {
            if export { testExportBytes = data.count } else { testSaveBytes = data.count }
            try? FileManager.default.removeItem(at: dir)
            reply(id, ok: true, code: nil)
            return
        }
        if let old = pendingSave { reply(old.id, ok: false, code: "declined"); try? FileManager.default.removeItem(at: old.dir) }
        pendingSave = (id, dir)
        let picker = UIDocumentPickerViewController(forExporting: [url], asCopy: true)
        picker.delegate = self
        picker.shouldShowFileExtensions = true
        present(picker, animated: true)
    }

    func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
        if controller === importPicker { finishPick(urls); return }
        finishSave(ok: true)
    }
    func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) {
        if controller === importPicker { finishPick([]); return }
        finishSave(ok: false)
    }

    // MARK: - sampling: recording from instruments (USB audio, the mic)

    private var routeObserver: NSObjectProtocol?
    private let recorder = Recorder()

    /// The sampler asks for the inputs ("open"), picks one ("select") and lets go ("close"). The list goes back to the
    /// page as __blonda.audioInputs([...]) – again whenever something is plugged in or out while the sampler is open.
    private func audioIn(_ b: [String: Any]) {
        switch b["op"] as? String {
        case "open":
            Audio.record(true)
            if routeObserver == nil {
                routeObserver = NotificationCenter.default.addObserver(forName: AVAudioSession.routeChangeNotification, object: nil, queue: .main) { [weak self] _ in
                    self?.call("__blonda.audioInputs", Audio.inputs())
                }
            }
            call("__blonda.audioInputs", Audio.inputs())
        case "select":
            let ok = Audio.selectInput(b["uid"] as? String ?? "")
            call("__blonda.audioInputs", Audio.inputs().map { var d = $0; d["selected"] = ok; return d })
        case "rec":
            if (b["on"] as? Bool) ?? false {
                Audio.record(true)
                recorder.onBlock = { [weak self] b64, sr in
                    self?.web.evaluateJavaScript("window.__blonda&&__blonda.recData('\(b64)',\(sr))", completionHandler: nil)
                }
                recorder.start { [weak self] err, sr in
                    self?.call("__blonda.recStarted", ["ok": err == nil, "err": err ?? "", "sr": sr])
                }
            } else {
                recorder.stop()
            }
        case "close":
            recorder.stop()
            if let o = routeObserver { NotificationCenter.default.removeObserver(o); routeObserver = nil }
            Audio.record(false)
        default:
            break
        }
    }

    /// The page's own origin may record (the sampler); iOS still asks the user once (the microphone permission).
    @available(iOS 15.0, *)
    /// (v465) No keyboard bars over the app: when a text field in the page has focus, iPadOS (and the iPad app on the Mac) shows
    /// the keyboard's shortcut bar and WebKit's input accessory (arrows, Done) as a glass bar along the bottom of the screen,
    /// on top of SEQ.3's own panels. The page has its own controls, so both are taken away: the content view's shortcut groups are
    /// emptied (again each time the keyboard shows, since WebKit may set them per field) and it gets a subclass whose
    /// inputAccessoryView is nil.
    private func hideInputBars() {
        guard let web = web, let content = web.scrollView.subviews.first(where: { NSStringFromClass(type(of: $0)).hasPrefix("WKContent") }) else { return }
        content.inputAssistantItem.leadingBarButtonGroups = []
        content.inputAssistantItem.trailingBarButtonGroups = []
        let base: AnyClass = type(of: content), name = NSStringFromClass(base) + "_BlondaNoBar"
        if NSStringFromClass(base).hasSuffix("_BlondaNoBar") { return }
        var cls: AnyClass? = NSClassFromString(name)
        if cls == nil, let c = objc_allocateClassPair(base, name, 0) {
            let none: @convention(block) (AnyObject) -> AnyObject? = { _ in nil }
            let sel = #selector(getter: UIResponder.inputAccessoryView)
            if let m = class_getInstanceMethod(base, sel) { class_addMethod(c, sel, imp_implementationWithBlock(none), method_getTypeEncoding(m)) }
            objc_registerClassPair(c); cls = c
        }
        if let cls = cls { object_setClass(content, cls) }
    }

    func webView(_ webView: WKWebView, requestMediaCapturePermissionFor origin: WKSecurityOrigin, initiatedByFrame frame: WKFrameInfo,
                 type: WKMediaCaptureType, decisionHandler: @escaping (WKPermissionDecision) -> Void) {
        decisionHandler(origin.protocol == BundleScheme.scheme && type != .camera ? .grant : .deny)
    }

    // MARK: - the sound library's folders (v439, LibraryBridge)
    /// (v549) MuScriptor: status / prepare / read (the page sends mono float32 audio as base64)
    private func msMsg(_ b: [String: Any]) {
        let M = MuscriptorBridge.shared, op = b["op"] as? String ?? "", id = (b["id"] as? NSNumber)?.intValue ?? 0
        let answer: ([String: Any]) -> Void = { [weak self] o in var o = o; o["id"] = id; self?.call("__blonda.msReply", o) }
        let step: (String) -> Void = { [weak self] m in self?.call("__blonda.msStep", ["id": id, "m": m]) }
        switch op {
        case "status": M.status { answer(["st": $0]) }
        case "prepare": M.prepare(progress: step) { err in answer(err == nil ? ["ok": true] : ["err": err!]) }
        case "read":
            let rate = (b["sr"] as? NSNumber)?.intValue ?? 16000
            guard let s = b["b64"] as? String, let d = Data(base64Encoded: s), d.count >= 4 else { answer(["err": "no audio"]); break }
            let mono: [Float] = d.withUnsafeBytes { Array($0.bindMemory(to: Float.self)) }
            M.read(mono, rate: rate, progress: { done, total in step("reading \(done)/\(total)") }) { json, err in
                if let json = json { answer(["notes": json, "ms": M.lastMs]) } else { answer(["err": err ?? "failed"]) }
            }
        default: answer(["err": "unknown op"])
        }
    }

    private func libMsg(_ b: [String: Any]) {
        let L = LibraryBridge.shared, op = b["op"] as? String ?? "", kind = b["kind"] as? String ?? "big", id = (b["id"] as? NSNumber)?.intValue ?? 0
        let answer: ([String: Any]) -> Void = { [weak self] o in var o = o; o["id"] = id; self?.call("__blonda.libReply", o) }
        switch op {
        case "roots": answer(["roots": L.roots()])
        case "pick": L.pick(kind, from: self) { ok in answer(["ok": ok, "roots": L.roots()]) }
        case "forget": L.forget(kind); answer(["roots": L.roots()])
        case "wave":   // (v440) BLONDA WAVE: a Serum 2 preset from the "serum" folder onto melodic track tr (read and built off the main thread)
            let rel = b["rel"] as? String ?? "", tr = (b["tr"] as? NSNumber)?.intValue ?? -1, trim = b["trim"] as? NSNumber   // (v497) trim: the level measured before for this preset
            guard tr >= 0, tr < 8, !rel.isEmpty else { answer(["err": "no preset"]); break }
            DispatchQueue.global(qos: .userInitiated).async {
                guard let d = L.read("serum", rel) else { DispatchQueue.main.async { answer(["err": L.root("serum") == nil ? "no Serum folder" : "could not read " + rel]) }; return }
                let r = NativeAudio.shared().loadWave(track: tr, preset: d, trim: trim, files: { L.read("serum", $0) })
                DispatchQueue.main.async { answer(r as? [String: Any] ?? [:]) }
            }
        case "wave-clear":
            NativeAudio.shared().clearWave(track: (b["tr"] as? NSNumber)?.intValue ?? -1); answer(["ok": true])
        case "scan": L.scan(kind, progress: { [weak self] n in self?.call("__blonda.libProgress", ["kind": kind, "n": n]) }) { n, err in answer(["n": n, "err": err.map { $0 as Any } ?? NSNull(), "roots": L.roots()]) }
        case "keep": let e = L.keepInCore(b["rel"] as? String ?? ""); answer(["ok": e == nil, "err": e.map { $0 as Any } ?? NSNull()])
        default: answer(["err": "unknown"])
        }
    }

    // MARK: - importing sounds (several files or whole folders at once)

    /// The page's "add sounds" buttons open the app's own picker instead of WebKit's: it goes straight to Files, lets you
    /// pick several sounds at once (Select) and also whole folders – every sound in a folder (and its subfolders) is
    /// imported. The picked files are copied to a temporary folder the page reads from; the page then hands them to its
    /// own import, exactly as if they had been picked in the browser.
    private var importPicker: UIDocumentPickerViewController?
    private var importId = 0
    static let audioExt: Set<String> = ["wav", "wave", "aif", "aiff", "aifc", "mp3", "m4a", "aac", "flac", "ogg", "caf"]

    /// What the page's file input takes: sounds, and/or .json (BLONDA SAMPLER instruments, BLONDA SYNTHS presets),
    /// or (v510) a PLUG module's code (.js / .mjs / .txt), one file, no folders.
    private var importJson = false, importAudio = true, importCode = false
    static let codeExt: Set<String> = ["*"]   // (v514) any file: the page reads it and refuses what is not a module (a .js saved oddly – no extension, .js.txt, .download – could not be chosen)

    private func pickAudio(id: Int, multi: Bool, json: Bool = false, audio: Bool = true, code: Bool = false) {
        if let old = importPicker { old.dismiss(animated: false); finishPick([]) }
        importId = id
        importCode = code
        importJson = json && !code; importAudio = !code && (audio || !json)
        var types: [UTType] = code ? [.javaScript, .sourceCode, .plainText, .text, .data, .item] : [.folder]
        if importAudio { types.insert(.audio, at: 0) }
        if importJson { types.insert(.json, at: 0) }
        // (v515) a module file is opened as a copy: iOS downloads it first (a file only in iCloud could not be copied before)
        let picker = UIDocumentPickerViewController(forOpeningContentTypes: types, asCopy: code)
        picker.allowsMultipleSelection = multi && !code
        picker.shouldShowFileExtensions = true
        picker.delegate = self
        importPicker = picker
        present(picker, animated: true)
    }

    private func finishPick(_ urls: [URL]) {
        let id = importId
        importPicker = nil
        if urls.isEmpty { call("__blonda.picked", ["id": id, "files": [Any]()]); return }
        let ext = importCode ? Self.codeExt : (importAudio ? Self.audioExt : []).union(importJson ? ["json"] : [])
        DispatchQueue.global(qos: .userInitiated).async { [weak self] in
            let files = Self.collectAudio(urls, into: BundleScheme.importRoot.appendingPathComponent("\(id)", isDirectory: true), id: id, ext: ext)
            DispatchQueue.main.async { self?.call("__blonda.picked", ["id": id, "files": files, "failed": files.isEmpty ? urls.count : 0]) }
        }
    }

    /// Copies the picked sounds (and every sound inside picked folders) to the import folder. At most 500 files.
    static func collectAudio(_ urls: [URL], into dir: URL, id: Int, ext: Set<String> = audioExt) -> [[String: Any]] {
        let fm = FileManager.default
        try? fm.removeItem(at: dir)
        try? fm.createDirectory(at: dir, withIntermediateDirectories: true)
        var out: [[String: Any]] = []
        func add(_ src: URL) {
            guard out.count < 500, ext.contains("*") || ext.contains(src.pathExtension.lowercased()) else { return }
            let n = out.count, e = src.pathExtension.lowercased()
            let dst = dir.appendingPathComponent(e.isEmpty ? "\(n).txt" : "\(n).\(e)")
            do { try fm.copyItem(at: src, to: dst) } catch { return }
            let size = (try? fm.attributesOfItem(atPath: dst.path)[.size] as? NSNumber)?.intValue ?? 0
            out.append(["u": "__import/\(id)/\(dst.lastPathComponent)", "name": src.lastPathComponent,
                        "type": BundleScheme.mime(src.pathExtension), "size": size])
        }
        for url in urls {
            let scoped = url.startAccessingSecurityScopedResource()
            defer { if scoped { url.stopAccessingSecurityScopedResource() } }
            var isDir: ObjCBool = false
            if fm.fileExists(atPath: url.path, isDirectory: &isDir), isDir.boolValue {
                let items = fm.enumerator(at: url, includingPropertiesForKeys: [.isRegularFileKey], options: [.skipsHiddenFiles])?
                    .compactMap { $0 as? URL }.sorted { $0.path.localizedStandardCompare($1.path) == .orderedAscending } ?? []
                items.forEach(add)
            } else {
                add(url)
            }
        }
        return out
    }

    private func finishSave(ok: Bool) {
        guard let p = pendingSave else { return }
        pendingSave = nil
        try? FileManager.default.removeItem(at: p.dir)
        reply(p.id, ok: ok, code: ok ? nil : "declined")
    }

    private func reply(_ id: Int, ok: Bool, code: String?) {
        let c = code.map { "'\($0)'" } ?? "null"
        web.evaluateJavaScript("window.__blonda&&__blonda.saved(\(id),\(ok),\(c))", completionHandler: nil)
    }

    // MARK: - navigation

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = action.request.url else { decisionHandler(.cancel); return }
        if action.targetFrame?.isMainFrame ?? false { Diagnostics.log("navigation \(action.navigationType.rawValue) to \(url.absoluteString)") }
        switch url.scheme?.lowercased() {
        case BundleScheme.scheme, "blob", "data", "about":
            decisionHandler(.allow)
        case "http", "https", "mailto":
            // links out of the app open in the browser / mail
            if action.targetFrame?.isMainFrame ?? true { UIApplication.shared.open(url) }
            decisionHandler(.cancel)
        default:
            decisionHandler(.cancel)
        }
    }

    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                 for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = action.request.url, ["http", "https"].contains(url.scheme?.lowercased() ?? "") { UIApplication.shared.open(url) }
        return nil
    }

    /// If iOS stops the page's process (e.g. low memory while in the background) it is started again; the project was
    /// saved by the page itself, so it comes back where it was.
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        NSLog("SEQ3: web content process ended – reloading")
        testCrashes.append(testStep)
        Diagnostics.log("web content process ended – reloading")
        webView.load(URLRequest(url: BundleScheme.startURL))
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        // no pinch-zoom of the whole app (two fingers belong to the pads and faders)
        webView.scrollView.pinchGestureRecognizer?.isEnabled = false
        hideScrollIndicators()
        Diagnostics.log("page finished loading \(webView.url?.absoluteString ?? "")")
        focusPage("page loaded")
    }

    // MARK: - dialogs from the page (alert / confirm / prompt), in case the page ever uses them

    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
        let a = UIAlertController(title: nil, message: message, preferredStyle: .alert)
        a.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler() })
        presentOr(a) { completionHandler() }
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        let a = UIAlertController(title: nil, message: message, preferredStyle: .alert)
        a.addAction(UIAlertAction(title: "Cancel", style: .cancel) { _ in completionHandler(false) })
        a.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler(true) })
        presentOr(a) { completionHandler(false) }
    }

    func webView(_ webView: WKWebView, runJavaScriptTextInputPanelWithPrompt prompt: String, defaultText: String?,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (String?) -> Void) {
        let a = UIAlertController(title: nil, message: prompt, preferredStyle: .alert)
        a.addTextField { $0.text = defaultText }
        a.addAction(UIAlertAction(title: "Cancel", style: .cancel) { _ in completionHandler(nil) })
        a.addAction(UIAlertAction(title: "OK", style: .default) { [weak a] _ in completionHandler(a?.textFields?.first?.text) })
        presentOr(a) { completionHandler(nil) }
    }

    private func presentOr(_ a: UIAlertController, fallback: () -> Void) {
        if presentedViewController == nil { present(a, animated: true) } else { fallback() }
    }

    // MARK: - self-test

    private var testDone = false
    private var testStep = "start"          // the self-test's last step, and where the page's process ended (if it did)
    private var testCrashes: [String] = []

    /// (v544) for the self-test: every scroll view in the page, whether its indicators are off, and the class names of what it
    /// holds that is not the page (an indicator or scroller that is still visible shows up here as "visible").
    private func scrollProbe() -> [String] {
        var out: [String] = []
        func walk(_ v: UIView, _ d: Int) {
            if let sv = v as? UIScrollView, out.count < 40 {
                let kids = sv.subviews.map { k -> String in
                    let n = NSStringFromClass(type(of: k)); return n + ((k.isHidden || k.alpha == 0) ? "" : " visible")
                }.filter { !$0.hasPrefix("WK") }
                let lays = (sv.layer.sublayers ?? []).map { NSStringFromClass(type(of: $0)) + ($0.isHidden ? "" : " visible") }.filter { $0.contains("Scroll") || $0.contains("Indicator") }
                out.append("\(NSStringFromClass(type(of: sv))) \(Int(sv.frame.width))x\(Int(sv.frame.height)) v=\(sv.showsVerticalScrollIndicator) [\(kids.joined(separator: ", "))] {\(lays.joined(separator: ", "))}")
            }
            if d < 40 { for s in v.subviews { walk(s, d + 1) } }
        }
        walk(web, 0)
        return out
    }

    private func finishSelfTest(_ page: [String: Any]) {
        guard !testDone else { return }
        testDone = true
        // give the test note sent to "BLONDA TEST" (and its note-off 200 ms later) time to arrive, and (v549) MuScriptor's background
        // check up to 15 s more – polled, never blocking the main thread
        var waited = 0.0
        func whenReady(_ go: @escaping () -> Void) {
            if !MuscriptorBridge.shared.selfTestPending || waited >= 15 { go(); return }
            waited += 0.5; DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) { whenReady(go) }
        }
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.8) { whenReady { [self] in
            var r = page
            r["platform"] = Self.platform
            r["system"] = UIDevice.current.systemName + " " + UIDevice.current.systemVersion
            r["midiOutReceived"] = testOut.map { $0.map { Int($0) } }
            r["saveBytes"] = testSaveBytes
            r["exportBytes"] = testExportBytes
            r["midiNative"] = midi.diag
            r["lastStep"] = testStep
            r["webCrashes"] = testCrashes
            r["scrollViews"] = scrollProbe()   // (v544) what each scroll view holds, so a bar left on the Mac can be named
            r["muscriptor"] = MuscriptorBridge.shared.selfTestInfo()   // (v549) the note-reading library is in the build and runs
            let data = (try? JSONSerialization.data(withJSONObject: r, options: [.prettyPrinted, .sortedKeys])) ?? Data()
            let text = String(data: data, encoding: .utf8) ?? "{}"
            let docs = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
            try? data.write(to: docs.appendingPathComponent("selftest.json"))
            try? data.write(to: FileManager.default.temporaryDirectory.appendingPathComponent("selftest.json"))
            print("SEQ3-SELFTEST-BEGIN\n\(text)\nSEQ3-SELFTEST-END")
            fflush(stdout)
            if args.contains("-selftestexit") { exit(0) }
        } }
    }
}

/// WKUserContentController keeps its handlers strongly; this proxy keeps the controller weakly so nothing leaks.
private final class MessageProxy: NSObject, WKScriptMessageHandler {
    weak var target: ShellController?
    init(_ t: ShellController) { target = t }
    func userContentController(_ uc: WKUserContentController, didReceive message: WKScriptMessage) {
        target?.handle(message.body)
    }
}

// MARK: - (v522) no scroll indicators, ever
/// Victory still saw a bar at the side of a column while scrolling (v518's CSS and the 1 s timer above were not enough):
/// WebKit makes a native scroll view for a scroll area the moment it can scroll, and sets its indicators again as the page
/// changes, so the indicator showed before the timer came round. Here every UIScrollView hides its indicators at each
/// layout (which runs before anything is drawn, also while scrolling), a request to show them is turned into "hide", and
/// the flash WebKit asks for after a scroll does nothing. Only the page's web view has scroll views in this app.
extension UIScrollView {
    static let blondaNoIndicators: Void = {
        func swizzle(_ orig: Selector, _ new: Selector) {
            let cls: AnyClass = UIScrollView.self
            guard let o = class_getInstanceMethod(cls, orig), let n = class_getInstanceMethod(cls, new) else { return }
            if class_addMethod(cls, orig, method_getImplementation(n), method_getTypeEncoding(n)) {
                class_replaceMethod(cls, new, method_getImplementation(o), method_getTypeEncoding(o))   // UIScrollView had no own method: it now has ours, calling UIView's
            } else { method_exchangeImplementations(o, n) }
        }
        swizzle(#selector(UIScrollView.layoutSubviews), #selector(UIScrollView.blonda_layoutSubviews))
        swizzle(#selector(setter: UIScrollView.showsVerticalScrollIndicator), #selector(UIScrollView.blonda_setShowsV(_:)))
        swizzle(#selector(setter: UIScrollView.showsHorizontalScrollIndicator), #selector(UIScrollView.blonda_setShowsH(_:)))
        swizzle(#selector(UIScrollView.flashScrollIndicators), #selector(UIScrollView.blonda_flash))
    }()
    @objc func blonda_layoutSubviews() {
        blonda_layoutSubviews()   // the original (exchanged)
        if showsVerticalScrollIndicator { blonda_setShowsV(false) }
        if showsHorizontalScrollIndicator { blonda_setShowsH(false) }
        blonda_hideIndicatorViews()
    }
    /// (v544) Victory, on the Mac: "den har fortfarande dom här sträcken när man skrollar". On the Mac (Catalyst, optimised for
    /// Mac) the bar was still drawn: the flags above are not the whole story there. So, at every layout, the indicator views
    /// themselves (UIKit's scroll indicator / the Mac's overlay scroller, found by their class name) are hidden and made
    /// transparent, the same for such layers. The page's own scrolling is not touched. (Pushing the indicators out with their
    /// insets was tried first: changing the insets during layout asks for another layout, and the app hung at launch.)
    @objc func blonda_hideIndicatorViews() {
        func isBar(_ n: String) -> Bool { n.contains("ScrollIndicator") || n.contains("Scroller") || n.contains("ScrollerImp") }
        for v in subviews where isBar(NSStringFromClass(type(of: v))) {
            if !v.isHidden { v.isHidden = true }
            if v.alpha != 0 { v.alpha = 0 }
        }
        for l in layer.sublayers ?? [] where isBar(NSStringFromClass(type(of: l))) || isBar(l.name ?? "") {
            if !l.isHidden { l.isHidden = true }
        }
    }
    @objc func blonda_setShowsV(_ on: Bool) { blonda_setShowsV(false) }
    @objc func blonda_setShowsH(_ on: Bool) { blonda_setShowsH(false) }
    @objc func blonda_flash() {}
}

