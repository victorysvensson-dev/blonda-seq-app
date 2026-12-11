import AppKit
import AVFoundation

/// Ger motorn de ljud som projektet använder men som inte är syntes:
/// - **Samplingar ur BLONDA-paketet** (blonda-pack, samma ljud som i SEQ.3). Paketet läses där det redan finns på Macen:
///   i SEQ.3-appen, i ~/Developer/SEQ3/Shell/Web/blonda-pack eller i en mapp man väljer (File → Sound Folders).
/// - **Wave (Serum 2-ljud)**: S.inst[spår] = "wave" och S.wv[spår].rel = sökvägen i Serum-mappen (som SEQ.3 sparar).
///   Reglagen (S.wv[spår].c: makron m.m., .e: redigerade rattar) skickas efter laddningen, precis som SEQ.3 gör.
/// Egna importerade ljud (som ligger i SEQ.3:s webblagring) finns inte här än – de spåren hörs inte och syns i
/// statusraden. Allt avkodas utanför huvudtråden; motorn får ljudet på huvudtråden (banken allokerar där).
final class SoundLoader {
    static let shared = SoundLoader()
    static let changed = Notification.Name("StudioSoundsChanged")

    private let queue = DispatchQueue(label: "se.blonda.studio.sounds", qos: .userInitiated)
    private var inFlight = Set<String>()
    private(set) var unavailable = Set<String>()     // id:n som inte fanns i paketet (egna ljud)
    private var packIndex: [String: URL]?
    private(set) var packDir: URL?
    private var waveLoaded = [String?](repeating: nil, count: 8)   // vilken preset motorn har per melodispår
    private var waveKnobSig = [String](repeating: "", count: 8)
    private(set) var waveMissing = [String: String]()                // spår → preset som inte hittades
    private var waveLoading = [String?](repeating: nil, count: 8)
    private var serumIndex: [String: String]?                       // filnamn → rel (om sökvägen inte stämmer exakt)

    static let melIds = ["bass", "keys", "lead", "pad", "syn5", "syn6", "syn7", "syn8"]

    // MARK: mappar
    static let defaultSerum = "/Library/Audio/Presets/Xfer Records/Serum 2 Presets"
    var serumRoot: URL { FolderAccess.resolve("serumRoot") ?? URL(fileURLWithPath: Self.defaultSerum, isDirectory: true) }
    func setSerumRoot(_ u: URL) { FolderAccess.remember(u, key: "serumRoot"); queue.async { self.serumIndex = nil }; waveLoaded = .init(repeating: nil, count: 8); sync() }
    func setPackDir(_ u: URL) { FolderAccess.remember(u, key: "packDir"); packIndex = nil; unavailable.removeAll(); sync() }

    /// Letar upp blonda-pack (med pack.json): vald mapp → SEQ.3-appen → ~/Developer/SEQ3.
    private func findPack() -> URL? {
        let fm = FileManager.default
        func ok(_ u: URL) -> Bool { fm.fileExists(atPath: u.appendingPathComponent("pack.json").path) }
        if let u = FolderAccess.resolve("packDir"), ok(u) { return u }
        if let u = Bundle.main.url(forResource: "blonda-pack", withExtension: nil), ok(u) { return u }   // TestFlight-versionen har paketet i appen
        for app in NSWorkspace.shared.urlsForApplications(withBundleIdentifier: "se.blonda.seq3") {
            guard let e = fm.enumerator(at: app, includingPropertiesForKeys: [.isDirectoryKey], options: [.skipsHiddenFiles]) else { continue }
            for case let u as URL in e {
                if e.level > 6 { e.skipDescendants(); continue }
                if u.lastPathComponent == "blonda-pack", ok(u) { return u }
            }
        }
        let dev = FolderAccess.realHome.appendingPathComponent("Developer/SEQ3/Shell/Web/blonda-pack", isDirectory: true)
        return ok(dev) ? dev : nil
    }
    private func loadPackIndex() -> [String: URL] {
        if let p = packIndex { return p }
        var idx: [String: URL] = [:]
        if let dir = findPack(), let d = try? Data(contentsOf: dir.appendingPathComponent("pack.json")),
           let j = try? JSONSerialization.jsonObject(with: d) as? [String: Any], let items = j["items"] as? [[String: Any]] {
            for it in items { if let id = it["id"] as? String, let f = it["file"] as? String { idx[id] = dir.appendingPathComponent(f) } }
            packDir = dir
        }
        packIndex = idx
        return idx
    }

    // MARK: synk efter varje projektändring
    /// Anropas efter att motorn fått ett nytt/ändrat projekt.
    func sync() {
        let e = StudioEngine.shared()
        let sr = e.sampleRate > 0 ? e.sampleRate : 48000
        let idx = loadPackIndex()
        for id in e.missingSamples() where !inFlight.contains(id) && !unavailable.contains(id) {
            guard let url = idx[id] ?? PacksLibrary.shared.url(forId: id) else { unavailable.insert(id); continue }
            inFlight.insert(id)
            queue.async { [weak self] in
                let r = Self.decode(url, rate: sr)
                DispatchQueue.main.async {
                    guard let self else { return }
                    self.inFlight.remove(id)
                    if let r { e.addSample(id, left: r.0, right: r.1) } else { self.unavailable.insert(id) }
                    NotificationCenter.default.post(name: Self.changed, object: self)
                }
            }
        }
        syncWave()
        NotificationCenter.default.post(name: Self.changed, object: self)
    }

    /// Läser en ljudfil (wav, aiff, flac …) som float32 stereo i motorns samplingsfrekvens.
    static func decode(_ url: URL, rate: Double) -> (Data, Data)? {
        guard let f = try? AVAudioFile(forReading: url) else { return nil }
        let inFmt = f.processingFormat
        guard let outFmt = AVAudioFormat(commonFormat: .pcmFormatFloat32, sampleRate: rate, channels: 2, interleaved: false),
              let conv = AVAudioConverter(from: inFmt, to: outFmt),
              let inBuf = AVAudioPCMBuffer(pcmFormat: inFmt, frameCapacity: AVAudioFrameCount(max(1, f.length))) else { return nil }
        do { try f.read(into: inBuf) } catch { return nil }
        if inFmt.channelCount == 1 { conv.channelMap = [0, 0] }   // mono: samma ljud i båda kanalerna
        let cap = AVAudioFrameCount(Double(inBuf.frameLength) * rate / inFmt.sampleRate + 1024)
        guard let out = AVAudioPCMBuffer(pcmFormat: outFmt, frameCapacity: cap) else { return nil }
        var given = false
        var err: NSError?
        let st = conv.convert(to: out, error: &err) { _, status in
            if given { status.pointee = .endOfStream; return nil }
            given = true; status.pointee = .haveData; return inBuf
        }
        guard st != .error, let ch = out.floatChannelData, out.frameLength > 0 else { return nil }
        let n = Int(out.frameLength)
        return (Data(bytes: ch[0], count: n * 4), Data(bytes: ch[1], count: n * 4))
    }

    // MARK: Wave
    private func syncWave() {
        let p = StudioProject.current
        let inst = p.S["inst"] as? [String: Any] ?? [:]
        let wv = p.S["wv"] as? [String: Any] ?? [:]
        let e = StudioEngine.shared()
        for (k, id) in Self.melIds.enumerated() {
            let w = wv[id] as? [String: Any]
            let rel = (inst[id] as? String) == "wave" ? (w?["rel"] as? String) : nil
            if rel == nil {
                if waveLoaded[k] != nil { e.clearWave(track: k); waveLoaded[k] = nil }
                waveMissing[id] = nil; waveLoading[k] = nil
                continue
            }
            if waveLoaded[k] == rel { sendKnobs(k, w); continue }
            if waveLoading[k] == rel || waveMissing[id] == rel { continue }
            waveLoading[k] = rel
            let root = serumRoot
            queue.async { [weak self] in
                guard let self else { return }
                let found = self.resolveSerum(rel!, root: root)
                var res: [AnyHashable: Any]? = nil
                if let u = found, let d = try? Data(contentsOf: u) {
                    res = e.loadWave(track: k, preset: d, files: { r in
                        let base = root.appendingPathComponent(r)
                        return (try? Data(contentsOf: base)) ?? (try? Data(contentsOf: root.appendingPathComponent("Tables").appendingPathComponent(r)))
                    })
                }
                DispatchQueue.main.async {
                    guard self.waveLoading[k] == rel else { return }
                    self.waveLoading[k] = nil
                    if let r = res, r["err"] == nil {
                        self.waveLoaded[k] = rel; self.waveMissing[id] = nil; self.waveKnobSig[k] = ""
                        self.sendKnobs(k, (StudioProject.current.S["wv"] as? [String: Any])?[id] as? [String: Any])
                    } else {
                        self.waveMissing[id] = rel
                        NSLog("STUDIO: Wave %@ hittades inte eller gick inte att läsa: %@", rel!, String(describing: res?["err"] ?? "saknas"))
                    }
                    NotificationCenter.default.post(name: Self.changed, object: self)
                }
            }
        }
    }
    /// Samma ordning som SEQ.3 (256zf sendAll): först makron och egna rattar (c), sedan redigerade rattar (e).
    private func sendKnobs(_ k: Int, _ w: [String: Any]?) {
        let c = w?["c"] as? [String: Any] ?? [:], ed = w?["e"] as? [String: Any] ?? [:]
        let sig = (try? JSONSerialization.data(withJSONObject: ["c": c, "e": ed], options: [.sortedKeys])).map { String(decoding: $0, as: UTF8.self) } ?? ""
        guard sig != waveKnobSig[k] else { return }
        waveKnobSig[k] = sig
        let e = StudioEngine.shared()
        for (n, v) in c { if let f = v as? NSNumber { e.knob("w.\(k).\(n)", value: f.floatValue) } }
        for (n, v) in ed { if let f = v as? NSNumber { e.knob("w.\(k).p:\(n)", value: f.floatValue) } }
    }
    private func resolveSerum(_ rel: String, root: URL) -> URL? {
        guard !rel.contains("..") else { return nil }
        let fm = FileManager.default
        let direct = root.appendingPathComponent(rel)
        if fm.fileExists(atPath: direct.path) { return direct }
        // sökvägen kan skilja mellan enheter: leta på filnamnet
        if serumIndex == nil {
            var idx: [String: String] = [:]
            if let en = fm.enumerator(at: root, includingPropertiesForKeys: nil, options: [.skipsHiddenFiles]) {
                for case let u as URL in en where u.pathExtension.lowercased() == "serumpreset" {
                    let r = String(u.path.dropFirst(root.path.count + 1))
                    if idx[u.lastPathComponent] == nil { idx[u.lastPathComponent] = r }
                }
            }
            serumIndex = idx
        }
        if let r = serumIndex?[(rel as NSString).lastPathComponent] { return root.appendingPathComponent(r) }
        return nil
    }

    /// Kort status för transportraden: ljud som saknas.
    var statusText: String? {
        var parts: [String] = []
        if !inFlight.isEmpty || waveLoading.contains(where: { $0 != nil }) { parts.append("LOADING SOUNDS") }
        let missing = StudioEngine.shared().missingSamples().filter { unavailable.contains($0) }.count
        if missing > 0 { parts.append("\(missing) OWN SAMPLE\(missing == 1 ? "" : "S") NOT IN STUDIO YET") }
        if !waveMissing.isEmpty { parts.append("WAVE PRESET NOT FOUND: \(waveMissing.keys.sorted().map { $0.uppercased() }.joined(separator: ", "))") }
        return parts.isEmpty ? nil : parts.joined(separator: "  ·  ")
    }
}
