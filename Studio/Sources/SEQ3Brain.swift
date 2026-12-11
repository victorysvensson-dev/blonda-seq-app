import AppKit
import WebKit

/// SEQ.3:s egna idéer i STUDIO. Startern (ackord, rytm, topplinje, ljud), new chords / new groove / new sounds och
/// stilarna är tusentals rader JavaScript som hänger ihop med resten av SEQ.3. I stället för att skriva om dem (och få
/// andra idéer än SEQ.3) laddar STUDIO SEQ.3:s egen sida (Resources/seq3page.html, kopia av Shell/Web/index.html som CI
/// lägger in) i en dold WKWebView och trycker på samma knappar. Sidan är tyst: dess AudioContext byts mot en som aldrig
/// spelar (ljudet spelar STUDIO:s C++-motor). Sidans lagring är bara i minnet (inget blandas med SEQ.3-appens projekt).
/// Flöde: STUDIO:s projekt läggs i sidans lagring innan den startar (samma väg som SEQ.3 öppnar sitt sparade projekt, med
/// samma lagning av gamla fält), knappen trycks, och sidans hela S kommer tillbaka. Har STUDIO inte ändrat något sedan förra
/// svaret trycks knappen direkt utan omladdning (snabbt när man trycker ny idé flera gånger).
/// Kopplingar: resultatet ersätter projektets S (utom STUDIO:s egna fält som börjar med _ och arrangemanget), via
/// checkpoint/commit, så ångra, sparade projekt och C++-motorn fungerar som vanligt.
final class SEQ3Brain: NSObject, WKNavigationDelegate {
    static let shared = SEQ3Brain()
    static let changed = Notification.Name("StudioBrainChanged")
    private var web: WKWebView?
    private var lastJSON: String?
    private var ready = false
    private var waiting: [() -> Void] = []
    private var done: ((Bool) -> Void)?
    private(set) var busy = false
    private(set) var message = ""
    private(set) var styleName = ""

    static var pageURL: URL? { Bundle.main.url(forResource: "seq3page", withExtension: "html") }
    var available: Bool { Self.pageURL != nil }

    /// Tyst ljud: sidans AudioContext blir en OfflineAudioContext som aldrig renderas.
    private static let stub = """
    (()=>{const O=window.OfflineAudioContext||window.webkitOfflineAudioContext;if(!O)return;
     class Q extends O{constructor(o){super(2,48000*4,(o&&o.sampleRate)||48000)} resume(){return Promise.resolve()} suspend(){return Promise.resolve()}
       close(){return Promise.resolve()} get state(){return 'running'} get baseLatency(){return 0} get outputLatency(){return 0}
       createMediaStreamDestination(){return this.createGain()} createMediaElementSource(){return this.createGain()}}
     window.AudioContext=Q;window.webkitAudioContext=Q;})();
    """

    private func json(_ S: [String: Any]) -> String? {
        guard let d = try? JSONSerialization.data(withJSONObject: S, options: [.sortedKeys]) else { return nil }
        return String(data: d, encoding: .utf8)
    }

    /// a: "idea", "ch", "gr", "snd" (sidans knappar data-a) eller "pp+1" / "pp-1" (förra/nästa stil, gör en idé i den).
    func act(_ a: String, completion: @escaping (Bool) -> Void) {
        guard let url = Self.pageURL, !busy else { completion(false); return }
        let p = StudioProject.current
        guard let cur = json(p.S) else { completion(false); return }
        busy = true; done = completion; message = "thinking…"; NotificationCenter.default.post(name: Self.changed, object: nil)
        let run: () -> Void = { [weak self] in self?.press(a, completion: completion) }
        if web != nil && ready && cur == lastJSON { run(); return }
        // ny sida med STUDIO:s projekt i lagringen
        let cfg = WKWebViewConfiguration()
        cfg.websiteDataStore = web?.configuration.websiteDataStore ?? .nonPersistent()
        let lit = (try? JSONSerialization.data(withJSONObject: [cur])).flatMap { String(data: $0, encoding: .utf8) }.map { String($0.dropFirst().dropLast()) } ?? "''"
        let put = "try{localStorage.setItem('blonda-seq3-glass'," + lit + ")}catch(e){}"
        cfg.userContentController.addUserScript(WKUserScript(source: Self.stub + put, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        let w = WKWebView(frame: NSRect(x: 0, y: 0, width: 1400, height: 900), configuration: cfg)
        w.navigationDelegate = self
        web = w; ready = false; waiting = [run]
        w.loadFileURL(url, allowingReadAccessTo: url.deletingLastPathComponent())
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) { poll(webView, tries: 60) }
    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) { fail("page failed: \(error.localizedDescription)") }
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) { fail("page failed: \(error.localizedDescription)") }

    /// Väntar tills SEQ.3 har startat (window.__seq finns).
    private func poll(_ w: WKWebView, tries: Int) {
        guard w === web else { return }
        w.evaluateJavaScript("!!(window.__seq&&window.__seq.S)") { [weak self] v, _ in
            guard let self else { return }
            if (v as? Bool) == true { self.ready = true; let q = self.waiting; self.waiting = []; q.forEach { $0() } }
            else if tries > 0 { DispatchQueue.main.asyncAfter(deadline: .now() + 0.2) { self.poll(w, tries: tries - 1) } }
            else { self.fail("SEQ.3 did not start") }
        }
    }
    private func fail(_ m: String) {
        message = m; busy = false; waiting = []; web = nil; ready = false
        NotificationCenter.default.post(name: Self.changed, object: nil)
        let d = done; done = nil; d?(false)
    }

    private func press(_ a: String, completion: @escaping (Bool) -> Void) {
        guard let w = web else { busy = false; completion(false); return }
        let sel = a.hasPrefix("pp") ? "[data-pp=\"\(a.dropFirst(2))\"]" : "[data-a=\"\(a)\"]"
        let js = """
        (()=>{try{const b=document.querySelector('\(sel)');if(!b)return JSON.stringify({err:'no button'});
          const t=document.querySelector('#toast');if(t)t.textContent='';
          b.click();try{__seq.stop()}catch(e){}
          return JSON.stringify({S:__seq.S,msg:t?t.textContent:'',pre:((document.querySelector('[data-pl]')||{}).textContent||'')})}catch(e){return JSON.stringify({err:String(e)})}})()
        """
        w.evaluateJavaScript(js) { [weak self] v, err in
            guard let self else { return }
            self.busy = false; self.done = nil
            guard let s = v as? String, let d = s.data(using: .utf8), let o = try? JSONSerialization.jsonObject(with: d) as? [String: Any],
                  let newS = o["S"] as? [String: Any] else {
                self.message = (err?.localizedDescription) ?? "SEQ.3 did not answer"
                NotificationCenter.default.post(name: Self.changed, object: nil); completion(false); return
            }
            let p = StudioProject.current
            p.checkpoint()
            p.edit { S in
                let keep = S.filter { $0.key.hasPrefix("_") || $0.key == "arr" }
                var n = newS
                for (k, v) in keep { n[k] = v }
                S = n
            }
            p.normalizeAfterBrain()
            p.commit()
            self.lastJSON = self.json(p.S)
            self.message = (o["msg"] as? String ?? "").lowercased()
            self.styleName = (o["pre"] as? String ?? "")
            NotificationCenter.default.post(name: Self.changed, object: nil)
            completion(true)
        }
    }
}
