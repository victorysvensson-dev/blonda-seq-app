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
    private var queue: [(String, String, (Bool) -> Void)] = []
    private func next() {
        guard !busy, !queue.isEmpty else { return }
        let (a, pr, c) = queue.removeFirst()
        DispatchQueue.main.async { self.act(a, pre: pr, completion: c) }
    }
    private(set) var busy = false
    private(set) var message = ""
    private(set) var styleName = ""
    /// Starter-kortets reglage som SEQ.3 visar dem (tone, scale, chord, rhythm …, lagren, rattarnas namn, effekterna).
    private(set) var ui: [String: Any] = [:]
    /// Vad sidan hade innan knappen trycktes (för självtestet: fick den projektet?).
    private(set) var diag: [String: Any] = [:]
    /// Har STUDIO ändrat projektet sedan sidan senast svarade (då kan ui vara gammalt)?
    var stale: Bool { json(StudioProject.current.S) != lastJSON }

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
    func act(_ a: String, pre: String = "", completion: @escaping (Bool) -> Void) {
        guard let url = Self.pageURL else { completion(false); return }
        if busy {   // en sak i taget: nästa väntar tills den förra är klar
            queue.append((a, pre, completion)); return
        }
        let p = StudioProject.current
        guard let cur = json(p.S) else { completion(false); return }
        busy = true; done = completion; message = "thinking…"; NotificationCenter.default.post(name: Self.changed, object: nil)
        let run: () -> Void = { [weak self] in self?.press(a, pre: pre, pageHas: cur, completion: completion) }
        if web != nil && ready && cur == lastJSON { run(); return }
        // ny sida med STUDIO:s projekt i lagringen. Sidans localStorage byts mot en i minnet (WebKit ger inte alltid
        // en fungerande lagring för filsidor) – med idéernas inställningar sidan sparat förut (blonda.duo…: stil, tonart, tempolås) och
        // projektet under SEQ.3:s nyckel. Projektbiblioteket följer inte med: då skulle sidan öppna sitt gamla projekt i stället.
        let start = { [weak self] (mem: String) in
            guard let self else { return }
            let lit = (try? JSONSerialization.data(withJSONObject: [cur])).flatMap { String(data: $0, encoding: .utf8) }.map { String($0.dropFirst().dropLast()) } ?? "''"
            let shim = """
            (()=>{const M=Object.assign({},\(mem));M['blonda-seq3-glass']=\(lit);
             const st={getItem:k=>Object.prototype.hasOwnProperty.call(M,k)?M[k]:null,setItem:(k,v)=>{M[k]=String(v)},removeItem:k=>{delete M[k]},
               clear:()=>{for(const k in M)delete M[k]},key:i=>{const a=Object.keys(M);return i<a.length?a[i]:null},get length(){return Object.keys(M).length}};
             try{const L=window.localStorage;if(L){for(const k in M)L.setItem(k,M[k])}}catch(e){}
             try{Object.defineProperty(window,'localStorage',{configurable:true,get:()=>st})}catch(e){}
             window.__studioMem=M;})();
            """
            let cfg = WKWebViewConfiguration()
            cfg.websiteDataStore = .nonPersistent()
            cfg.setURLSchemeHandler(BrainScheme.shared, forURLScheme: BrainScheme.scheme)   // egen adress: lagringen fungerar som i SEQ.3-appen
            cfg.userContentController.addUserScript(WKUserScript(source: Self.stub + shim, injectionTime: .atDocumentStart, forMainFrameOnly: true))
            let w = WKWebView(frame: NSRect(x: 0, y: 0, width: 1400, height: 900), configuration: cfg)
            w.navigationDelegate = self
            self.web = w; self.ready = false; self.waiting = [run]
            _ = url
            w.load(URLRequest(url: BrainScheme.startURL))
        }
        if let old = web, ready {
            old.evaluateJavaScript("JSON.stringify(Object.fromEntries(Object.entries(window.__studioMem||{}).filter(([k])=>k.startsWith('blonda.duo'))))") { v, _ in start((v as? String) ?? "{}") }
        } else { start("{}") }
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
        let d = done; done = nil; d?(false); next()
    }

    private func press(_ a: String, pre: String, pageHas: String, completion: @escaping (Bool) -> Void) {
        guard let w = web else { busy = false; completion(false); next(); return }
        // a: en knapp i SEQ.3 (data-a), förra/nästa stil (pp±1), "sel:<css>" vilken knapp som helst, eller "sync" (bara läs)
        let sel = a == "sync" ? "" : a.hasPrefix("sel:") ? String(a.dropFirst(4)) : a.hasPrefix("pp") ? "[data-pp=\"\(a.dropFirst(2))\"]" : "[data-a=\"\(a)\"]"
        let selLit = (try? JSONSerialization.data(withJSONObject: [sel])).flatMap { String(data: $0, encoding: .utf8) }.map { String($0.dropFirst().dropLast()) } ?? "''"
        let js = """
        (()=>{try{const sel=\(selLit);const t=document.querySelector('#toast');if(t)t.textContent='';
          let ls=-1;try{const v=localStorage.getItem('blonda-seq3-glass');ls=v?v.length:0}catch(e){ls=String(e)}
          const diag={ls,mem:!!window.__studioMem,memHas:!!(window.__studioMem&&window.__studioMem['blonda-seq3-glass']),kit:(__seq.S.dunk||{}).kit||null,bpm:__seq.S.bpm,href:location.href};
          try{\(pre)}catch(e){}
          if(sel){const b=document.querySelector(sel);if(!b)return JSON.stringify({err:'no button '+sel});b.click();try{__seq.stop()}catch(e){}}
          const A=s=>[...document.querySelectorAll('.card.stx '+s)];
          const ui={ctl:A('.sx-side .sx-ctl').map(e=>[e.dataset.k,(e.querySelector('span')||{}).textContent||'',(e.querySelector('b')||{}).textContent||'']),
            lay:A('.sx-lay button[data-l]').map(b=>[b.dataset.l,b.classList.contains('on')]),
            on:!!document.querySelector('.card.stx .sx-on.on'),
            knobs:A('.sx-knobs .sx-k').map(k=>[k.dataset.k,(k.querySelector('em')||{}).textContent||'']),
            fx:A('.sx-fx button[data-f]').map(b=>[b.dataset.f,(b.querySelector('span')||{}).textContent||'',(b.querySelector('small')||{}).textContent||'',b.classList.contains('in')])};
          return JSON.stringify({S:__seq.S,ui,diag,msg:t?t.textContent:'',pre:((document.querySelector('[data-pl]')||{}).textContent||'')})}catch(e){return JSON.stringify({err:String(e)})}})()
        """
        w.evaluateJavaScript(js) { [weak self] v, err in
            guard let self else { return }
            self.busy = false; self.done = nil
            guard let s = v as? String, let d = s.data(using: .utf8), let o = try? JSONSerialization.jsonObject(with: d) as? [String: Any],
                  let newS = o["S"] as? [String: Any] else {
                self.message = (err?.localizedDescription) ?? ((v as? String).flatMap { $0.data(using: .utf8) }.flatMap { try? JSONSerialization.jsonObject(with: $0) as? [String: Any] }?["err"] as? String) ?? "SEQ.3 did not answer"
                NotificationCenter.default.post(name: Self.changed, object: nil); completion(false); self.next(); return
            }
            let p = StudioProject.current
            if a == "sync" {   // bara läsa reglagen: projektet rörs inte
                if let u = o["ui"] as? [String: Any] { self.ui = u }
                self.lastJSON = pageHas   // det sidan faktiskt har (STUDIO kan ha ändrat projektet medan sidan laddades)
                NotificationCenter.default.post(name: Self.changed, object: nil); completion(true); self.next(); return
            }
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
            if let u = o["ui"] as? [String: Any] { self.ui = u }
            self.diag = o["diag"] as? [String: Any] ?? [:]
            let m = (o["msg"] as? String ?? "").lowercased()
            if !m.isEmpty || a != "sync" { self.message = m }
            self.styleName = (o["pre"] as? String ?? "")
            NotificationCenter.default.post(name: Self.changed, object: nil)
            completion(true); self.next()
        }
    }
}

/// Serverar SEQ.3-sidan som studioseq3://page/index.html (som SEQ.3-appens blonda://). En egen adress ger sidan en
/// fungerande lagring och räknas som säker (AudioWorklet m.m. fungerar). Andra sökvägar läses ur appens resurser
/// (t.ex. blonda-pack/ i TestFlight-bygget).
final class BrainScheme: NSObject, WKURLSchemeHandler {
    static let shared = BrainScheme()
    static let scheme = "studioseq3"
    static let startURL = URL(string: "studioseq3://page/index.html")!
    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        guard let url = task.request.url, let res = Bundle.main.resourceURL?.standardizedFileURL else { task.didFailWithError(URLError(.badURL)); return }
        var path = url.path.removingPercentEncoding ?? url.path
        if path.isEmpty || path == "/" || path == "/index.html" { path = "/seq3page.html" }
        let f = res.appendingPathComponent(String(path.dropFirst())).standardizedFileURL
        let ok = f.path.hasPrefix(res.path)
        let data = ok ? (try? Data(contentsOf: f)) : nil
        let ext = f.pathExtension.lowercased()
        let mime = ["html": "text/html", "js": "text/javascript", "css": "text/css", "json": "application/json", "wav": "audio/wav", "mp3": "audio/mpeg",
                    "ogg": "audio/ogg", "m4a": "audio/mp4", "png": "image/png", "svg": "image/svg+xml", "woff2": "font/woff2", "ttf": "font/ttf", "otf": "font/otf"][ext] ?? "application/octet-stream"
        let r = HTTPURLResponse(url: url, statusCode: data == nil ? 404 : 200, httpVersion: "HTTP/1.1",
                                headerFields: ["Content-Type": data == nil ? "text/plain" : mime, "Content-Length": String(data?.count ?? 9)])!
        task.didReceive(r); task.didReceive(data ?? Data("not found".utf8)); task.didFinish()
    }
    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {}
}
