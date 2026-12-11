import Foundation

/// Ditt samplingsbibliotek (packs, standard ~/Downloads/packs) i STUDIO. Mappen skannas en gång till ett index
/// (sparas i ~/Library/Application Support/STUDIO) och söks sedan direkt. Ljudtyp, tempo och tonart läses ur mapp- och
/// filnamn på samma sätt som SEQ.3:s mappbibliotek (256ze). Inget kopieras: ljuden används där de ligger och får id
/// "fl:big:<sökväg i mappen>" (samma form som SEQ.3 använder för mappljud), så projektet pekar på filen.
/// Mapparna To Review, _Organisation, _Original Pack Files och TP-7 hoppas över (dubbletter och osorterat).
final class PacksLibrary {
    static let shared = PacksLibrary()
    static let changed = Notification.Name("StudioPacksChanged")

    struct Item {
        let rel: String, name: String, dir: String, low: String
        let cat: String, loop: Bool, bpm: Int, key: String
        var id: String { "fl:big:" + rel }
    }
    private(set) var items: [Item] = []
    private(set) var scanning = false
    private(set) var scanned = 0
    private let queue = DispatchQueue(label: "se.blonda.studio.packs", qos: .userInitiated)

    static let defaultRoot = FileManager.default.homeDirectoryForCurrentUser.appendingPathComponent("Downloads/packs", isDirectory: true)
    var root: URL { UserDefaults.standard.string(forKey: "packsRoot").map { URL(fileURLWithPath: $0, isDirectory: true) } ?? Self.defaultRoot }
    func setRoot(_ u: URL) { UserDefaults.standard.set(u.path, forKey: "packsRoot"); items = []; scan(force: true) }
    var rootExists: Bool { var d: ObjCBool = false; return FileManager.default.fileExists(atPath: root.path, isDirectory: &d) && d.boolValue }

    private static var cacheURL: URL {
        let d = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("STUDIO", isDirectory: true)
        try? FileManager.default.createDirectory(at: d, withIntermediateDirectories: true)
        return d.appendingPathComponent("packs-index.json")
    }
    private static let skip: Set<String> = ["To Review", "_Organisation", "_Original Pack Files", "TP-7"]
    static let audioExt: Set<String> = ["wav", "wave", "aif", "aiff", "aifc", "mp3", "m4a", "flac", "caf", "ogg"]

    /// Läser indexet från cachen (snabbt) och skannar om i bakgrunden om det saknas eller om `force`.
    func load() {
        if items.isEmpty, let d = try? Data(contentsOf: Self.cacheURL), let o = try? JSONSerialization.jsonObject(with: d) as? [String: Any],
           (o["root"] as? String) == root.path, let rels = o["files"] as? [String] {
            items = rels.map(Self.meta)
            NotificationCenter.default.post(name: Self.changed, object: self)
            return
        }
        if items.isEmpty { scan(force: false) }
    }
    func scan(force: Bool) {
        guard !scanning else { return }
        scanning = true; scanned = 0
        let r = root
        NotificationCenter.default.post(name: Self.changed, object: self)
        queue.async { [weak self] in
            var rels: [String] = []
            let fm = FileManager.default, base = r.standardizedFileURL.path
            if let en = fm.enumerator(at: r, includingPropertiesForKeys: [.isRegularFileKey], options: [.skipsHiddenFiles, .skipsPackageDescendants], errorHandler: { _, _ in true }) {
                for case let u as URL in en {
                    if en.level == 1, Self.skip.contains(u.lastPathComponent) { en.skipDescendants(); continue }
                    guard Self.audioExt.contains(u.pathExtension.lowercased()) else { continue }
                    let p = u.standardizedFileURL.path
                    guard p.hasPrefix(base + "/") else { continue }
                    rels.append(String(p.dropFirst(base.count + 1)))
                    if rels.count % 2000 == 0 { let n = rels.count; DispatchQueue.main.async { self?.scanned = n; NotificationCenter.default.post(name: Self.changed, object: self) } }
                }
            }
            rels.sort()
            if let d = try? JSONSerialization.data(withJSONObject: ["root": r.path, "files": rels]) { try? d.write(to: Self.cacheURL, options: .atomic) }
            let list = rels.map(Self.meta)
            DispatchQueue.main.async {
                guard let self else { return }
                self.items = list; self.scanning = false; self.scanned = list.count
                NotificationCenter.default.post(name: Self.changed, object: self)
            }
        }
    }

    func url(forId id: String) -> URL? {
        guard id.hasPrefix("fl:big:") else { return nil }
        let rel = String(id.dropFirst(7))
        guard !rel.contains("..") else { return nil }
        return root.appendingPathComponent(rel)
    }

    // MARK: vad ett ljud är (som SEQ.3 256ze)
    static let cats: [(String, NSRegularExpression)] = [
        ("kick", #"\bkicks?\b|\bbd\b|bass ?drum"#), ("snare", #"snare|\bsd\b"#), ("clap", #"clap|snap"#),
        ("hat", #"hi-?hats?|\bhh\b|\bhats?\b|open ?hat|closed ?hat"#), ("perc", #"perc|conga|bongo|shaker|rim|tamb|clave|cowbell|tom\b|toms\b"#),
        ("cymbal", #"cymbal|crash|ride"#), ("808", #"\b808s?\b"#), ("bass", #"\bbass\b|\bsub\b"#),
        ("keys", #"keys|piano|rhodes|organ|epiano|wurli"#), ("pad", #"\bpads?\b|texture|atmos|drone"#),
        ("synth", #"synth|lead|pluck|arp|stab|chord"#), ("vocal", #"vocal|vox|voice|acapella|chant"#),
        ("guitar", #"guitar|strum"#), ("strings", #"string|violin|cello|orchestra"#),
        ("fx", #"\bfx\b|riser|impact|sweep|whoosh|noise|downlifter|uplifter|sfx"#),
    ].map { ($0.0, try! NSRegularExpression(pattern: $0.1)) }
    static let catNames = cats.map(\.0)
    private static let bpmRe1 = try! NSRegularExpression(pattern: #"(?:^|[^0-9])(\d{2,3})\s?(?:bpm)"#)
    private static let bpmRe2 = try! NSRegularExpression(pattern: #"(?:^|[_ -])(\d{2,3})(?:[_ -]|$)"#)
    private static let keyRe = try! NSRegularExpression(pattern: #"(?:^|[_ \-(])([A-G])([#b]|sharp|flat)?\s?(maj(?:or)?|min(?:or)?|m)?(?=$|[_ \-)])"#)
    private static let loopRe = try! NSRegularExpression(pattern: #"\bloop\b"#)

    private static func first(_ re: NSRegularExpression, _ s: String) -> NSTextCheckingResult? { re.firstMatch(in: s, range: NSRange(s.startIndex..., in: s)) }
    private static func group(_ m: NSTextCheckingResult, _ i: Int, _ s: String) -> String? {
        guard i < m.numberOfRanges, let r = Range(m.range(at: i), in: s) else { return nil }
        return String(s[r])
    }
    static func meta(_ rel: String) -> Item {
        let low = rel.lowercased()
        let parts = rel.split(separator: "/").map(String.init)
        let file = parts.last ?? rel
        let name = (file as NSString).deletingPathExtension
        let spaced = low.replacingOccurrences(of: "_", with: " ")
        let cat = cats.first { first($0.1, spaced) != nil }?.0 ?? ""
        var bpm = 0
        if let m = first(bpmRe1, low), let g = group(m, 1, low), let v = Int(g) { bpm = (60...200).contains(v) ? v : 0 }
        else if let m = first(bpmRe2, name), let g = group(m, 1, name), let v = Int(g) { bpm = (60...200).contains(v) ? v : 0 }
        var key = ""
        if let m = first(keyRe, name), let n = group(m, 1, name) {
            let acc = group(m, 2, name) ?? "", q = group(m, 3, name) ?? ""
            key = n + (acc == "#" || acc == "sharp" ? "#" : acc == "b" || acc == "flat" ? "b" : "")
            if q == "m" || q.hasPrefix("min") { key += "m" }
        }
        let loop = low.contains("/loops/") || low.hasPrefix("loops/") || first(loopRe, spaced) != nil
        return Item(rel: rel, name: name, dir: parts.dropLast().joined(separator: " / "), low: low, cat: cat, loop: loop, bpm: bpm, key: key)
    }

    /// Sökning: alla ord ska finnas i sökvägen; typ (cat) och hits/loopar filtrerar. Högst `limit` träffar.
    func search(_ q: String, cat: String, loops: Bool?, limit: Int = 400) -> [Item] {
        let words = q.lowercased().split(separator: " ").map(String.init)
        var out: [Item] = []
        for it in items {
            if !cat.isEmpty && it.cat != cat { continue }
            if let l = loops, it.loop != l { continue }
            if !words.allSatisfy({ it.low.contains($0) }) { continue }
            out.append(it)
            if out.count >= limit { break }
        }
        return out
    }
}
