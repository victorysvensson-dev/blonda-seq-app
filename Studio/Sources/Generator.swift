import Foundation
import JavaScriptCore

/// Idégeneratorn från BLONDA SEED SONG i STUDIO. SEEDs egen kod (Resources/seedgen.js) körs oförändrad med
/// JavaScriptCore, så idéerna blir samma som i SEED. Den skriver en takt (16 steg) i SEQ.3:s format:
/// bas eller melodi i pianorullen, trummor i trumstegen (kick, hat, öppen hat, clap, tom).
/// Inställningar (stil, harmoni-frö, tonart) sparas i projektet under S._studio.gen så att bas och melodi hör ihop.
/// Allt går att ångra (checkpoint före).
final class Generator {
    static let shared = Generator()
    static let genres = ["minimal", "house", "rolling", "psy"]
    private let ctx: JSContext?
    private var fn: JSValue?

    private init() {
        ctx = JSContext()
        ctx?.exceptionHandler = { _, e in NSLog("STUDIO generator: %@", e?.toString() ?? "?") }
        if let url = Bundle.main.url(forResource: "seedgen", withExtension: "js"), let src = try? String(contentsOf: url, encoding: .utf8) {
            ctx?.evaluateScript(src)
            fn = ctx?.objectForKeyedSubscript("studioGen")
        }
    }
    var available: Bool { fn != nil && !(fn?.isUndefined ?? true) }

    private var p: StudioProject { StudioProject.current }
    private var settings: [String: Any] {
        get { ((p.S["_studio"] as? [String: Any])?["gen"] as? [String: Any]) ?? [:] }
        set { p.edit { S in var st = S["_studio"] as? [String: Any] ?? [:]; st["gen"] = newValue; S["_studio"] = st } }
    }
    var genre: String {
        get { let g = settings["genre"] as? String ?? "minimal"; return Self.genres.contains(g) ? g : "minimal" }
        set { var s = settings; s["genre"] = newValue; settings = s }
    }
    private var seedH: UInt32 {
        if let n = settings["seedH"] as? NSNumber { return n.uint32Value }
        let v = UInt32.random(in: 1...UInt32.max); var s = settings; s["seedH"] = v; settings = s; return v
    }
    /// Ny harmoni (tonart och ackordrörelse) för nästa idé.
    func newHarmony() { var s = settings; s["seedH"] = UInt32.random(in: 1...UInt32.max); settings = s }
    var keyName: String? {
        guard let k = (settings["key"] as? NSNumber)?.intValue else { return nil }
        return ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"][((k % 12) + 12) % 12] + "m"
    }

    private func call(_ what: String) -> [String: Any]? {
        guard let fn else { return nil }
        let o: [String: Any] = ["genre": genre, "seedH": seedH, "seed": UInt32.random(in: 1...UInt32.max), "what": what, "dens": 0.5]
        guard let r = fn.call(withArguments: [o])?.toDictionary() as? [String: Any] else { return nil }
        if let k = r["key"] as? NSNumber { var s = settings; s["key"] = k.intValue; settings = s }
        return r
    }

    /// Ny idé för ett spår i ett mönster (utan checkpoint/commit – det gör den som anropar).
    @discardableResult func generate(track t: Int, pattern pat: Int) -> Bool {
        if Tracks.isMel(t) {
            guard let r = call(t == 6 ? "bass" : "mel"), let list = r["notes"] as? [[String: Any]] else { return false }
            let notes = list.map { RollNote(s: num($0["s"], 0), l: num($0["l"], 1), n: num($0["n"], 60).intClamp(0, 127), v: num($0["v"], 0.8)) }
            p.setNotes(pat, t, notes)
            return true
        }
        guard let r = call("drums"), let d = r["drums"] as? [String: Any] else { return false }
        let map: [(String, Int)] = [("kick", 0), ("hat", 3), ("ohat", 4), ("clap", 2), ("tom", 10)]
        for (k, tr) in map {
            let vals = (d[k] as? [Any] ?? []).map { num($0, 0) }
            for s in 0..<Tracks.steps {
                let v = s < vals.count ? vals[s] : 0
                p.setStep(pat, tr, s, v <= 0 ? 0 : (v >= 0.9 ? 2 : 1))
            }
        }
        return true
    }

    /// Trummor, bas och lead i ett mönster på en gång (samma harmoni).
    func generateAll(pattern pat: Int) {
        generate(track: 0, pattern: pat)
        generate(track: 6, pattern: pat)
        generate(track: 8, pattern: pat)
    }
}
