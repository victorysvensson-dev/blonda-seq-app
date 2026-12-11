import Foundation
import JavaScriptCore

/// SEQ.3:s egna beskrivningar av synthmotorerna (Resources/seq3specs.js, genereras av tools/studio_specs.py ur seq3/src):
/// motorernas namn, rattar (etikett, intervall), val, sektioner, standardvärden och värdeformat. Samma källa som SEQ.3, så
/// STUDIO visar samma rattar med samma text – ändras en motor i SEQ.3 kör man skriptet igen.
final class SeqSpecs {
    static let shared = SeqSpecs()
    struct Param { let k: String; let l: String; let max: Double; let step: Double }
    struct Opt { let k: String; let ch: [(v: Double, label: String)] }
    struct Engine { let id, name, tag: String; let dot: String; let params: [Param]; let opts: [Opt]; let sections: [(String, [String])]?; let defs: [String: Any] }

    private let ctx = JSContext()
    private var fmtFn: JSValue?
    private(set) var order: [String] = []
    private(set) var engines: [String: Engine] = [:]
    private(set) var defP: [String: [String: Double]] = [:]
    /// Spårens grundrattar som i SEQ.3:s ljudkort (117): nyckel, etikett, min, max.
    static let trackKnobs: [(String, String, Double, Double)] = [("level", "level", 0, 1), ("tune", "tune", -12, 12), ("decay", "decay", 0, 1),
                                                                  ("tone", "tone", 0, 1), ("pan", "pan", -1, 1), ("echo", "echo", 0, 1), ("space", "space", 0, 1)]

    private init() {
        ctx?.exceptionHandler = { _, e in NSLog("STUDIO specs: %@", e?.toString() ?? "?") }
        guard let url = Bundle.main.url(forResource: "seq3specs", withExtension: "js"), let src = try? String(contentsOf: url, encoding: .utf8) else { return }
        ctx?.evaluateScript(src)
        fmtFn = ctx?.objectForKeyedSubscript("studioFmt")
        guard let all = ctx?.objectForKeyedSubscript("studioAll")?.call(withArguments: [])?.toDictionary() as? [String: Any] else { return }
        order = all["order"] as? [String] ?? []
        if let dp = all["defP"] as? [String: [String: Any]] { defP = dp.mapValues { $0.mapValues { num($0, 0) } } }
        for (id, any) in all["engines"] as? [String: Any] ?? [:] {
            guard let d = any as? [String: Any] else { continue }
            let ps = (d["params"] as? [[String: Any]] ?? []).map { Param(k: $0["k"] as? String ?? "", l: $0["l"] as? String ?? "", max: num($0["max"], 1), step: num($0["step"], 0)) }
            let os = (d["opts"] as? [[String: Any]] ?? []).map { o in
                Opt(k: o["k"] as? String ?? "", ch: (o["ch"] as? [[Any]] ?? []).map { c in (v: Self.optValue(c.first), label: c.count > 1 ? "\(c[1])" : "") })
            }
            let secs = (d["sections"] as? [[Any]])?.compactMap { s -> (String, [String])? in
                guard s.count == 2, let t = s[0] as? String, let ks = s[1] as? [String] else { return nil }; return (t, ks)
            }
            engines[id] = Engine(id: id, name: d["name"] as? String ?? id, tag: d["tag"] as? String ?? "", dot: d["dot"] as? String ?? "#EDEBE3",
                                 params: ps, opts: os, sections: secs, defs: d["defs"] as? [String: Any] ?? [:])
        }
    }
    /// Valens värde: tal, eller vågformens namn (analog/acid sparar "sawtooth" osv.) – kodat som index i listan nedan.
    static let waveNames = ["sawtooth", "square", "triangle", "sine"]
    private static func optValue(_ a: Any?) -> Double {
        if let s = a as? String { return Double(waveNames.firstIndex(of: s) ?? 0) + 1000 }   // 1000+ = textval
        return num(a, 0)
    }
    func format(_ e: String, _ k: String, _ v: Double) -> String {
        fmtFn?.call(withArguments: [e, k, v])?.toString() ?? String(format: "%.0f%%", v * 100)
    }
    var available: Bool { !engines.isEmpty }

    // MARK: FX-racket (SEQ.3 213)
    struct FxParam { let k, l, u: String; let min, max, def, step: Double; let log, int: Bool; let opts: [String]? }
    struct FxDef { let t, name, cat: String; let params: [FxParam]; let initial: [String: Double] }
    private(set) var fxOrder: [String] = []
    private(set) var fx: [String: FxDef] = [:]
    private(set) var fxCats: [String: (String, String)] = [:]   // id → (namn, färg)
    func loadFx() {
        guard fx.isEmpty, let d = ctx?.objectForKeyedSubscript("studioFx")?.call(withArguments: [])?.toDictionary() as? [String: Any] else { return }
        fxOrder = d["order"] as? [String] ?? []
        for (k, v) in d["cat"] as? [String: Any] ?? [:] { if let c = v as? [String: Any] { fxCats[k] = (c["n"] as? String ?? k, c["c"] as? String ?? "#EDEBE3") } }
        for (t, any) in d["defs"] as? [String: Any] ?? [:] {
            guard let o = any as? [String: Any] else { continue }
            let ps = (o["ps"] as? [[String: Any]] ?? []).map { q in
                FxParam(k: q["k"] as? String ?? "", l: q["l"] as? String ?? "", u: q["u"] as? String ?? "", min: num(q["min"], 0), max: num(q["max"], 1),
                        def: num(q["def"], 0), step: num(q["step"], 0), log: num(q["log"], 0) != 0, int: num(q["int"], 0) != 0, opts: q["opts"] as? [String])
            }
            fx[t] = FxDef(t: t, name: o["n"] as? String ?? t, cat: o["cat"] as? String ?? "", params: ps,
                          initial: (o["init"] as? [String: Any] ?? [:]).mapValues { num($0, 0) })
        }
    }
}
