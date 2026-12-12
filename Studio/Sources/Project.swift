import Foundation

/// SEQ.3:s 24 spår, i samma ordning som motorn (Core/src/seq3.cpp kTrackIds).
enum Tracks {
    static let ids = ["kick", "snare", "clap", "hat", "ohat", "perc", "bass", "keys", "lead", "pad",
                      "tom", "rim", "shaker", "bell", "conga", "clave", "snap", "tick", "kick2", "snare2",
                      "syn5", "syn6", "syn7", "syn8"]
    static let count = 24
    static let steps = 16
    static let patterns = 4
    static let drumOrder = [0, 1, 2, 3, 4, 5, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19]
    static let melOrder = [6, 7, 8, 9, 20, 21, 22, 23]
    static func isMel(_ t: Int) -> Bool { (t >= 6 && t <= 9) || (t >= 20 && t < count) }
    static func name(_ t: Int) -> String { t >= 0 && t < count ? ids[t].uppercased() : "" }
    static let sectionNames = ["intro", "vers", "lyft", "drop", "andning", "vers 2", "drop 2", "break", "outro", "bro"]
}

/// En ton i pianorullen (S.roll[p][spår]). `raw` behåller fält som STUDIO inte känner till (id, g m.fl.).
struct RollNote: Equatable {
    var s: Double, l: Double, n: Int, v: Double
    var raw: [String: Any] = [:]
    static func == (a: RollNote, b: RollNote) -> Bool { a.s == b.s && a.l == b.l && a.n == b.n && a.v == b.v }
    var end: Double { s + l }
}

/// En del i arrangemanget (S.arr.secs[i]): mönster p, längd i takter, tystade spår m.
struct Section {
    var raw: [String: Any]
    var p: Int { get { num(raw["p"], 0).intClamp(0, 3) } set { raw["p"] = newValue } }
    var bars: Int { get { num(raw["bars"], 4).intClamp(1, 32) } set { raw["bars"] = max(1, min(32, newValue)) } }
    var name: String { get { raw["nm"] as? String ?? "" } set { raw["nm"] = newValue } }
    var muted: [String] { get { raw["m"] as? [String] ?? [] } set { raw["m"] = newValue } }
    func isMuted(_ t: Int) -> Bool { muted.contains(Tracks.ids[t]) }
}

func num(_ a: Any?, _ def: Double) -> Double {
    if let n = a as? NSNumber { let d = n.doubleValue; return d.isFinite ? d : def }
    if let s = a as? String, let d = Double(s) { return d }
    return def
}
extension Double { func intClamp(_ lo: Int, _ hi: Int) -> Int { Swift.max(lo, Swift.min(hi, Int(self.rounded()))) } }

/// Projektet = SEQ.3:s sparade data (samma JSON som webben och iPad-appen). Okända fält behålls orörda.
/// Varje ändring: checkpoint() (ångra) → ändra → commit() (motorn får det nya projektet, vyerna ritas om).
final class StudioProject {
    static let changed = Notification.Name("StudioProjectChanged")
    static let selectionChanged = Notification.Name("StudioSelectionChanged")

    private(set) var S: [String: Any]
    /// Filens omslag ({blonda:'seq3', v, name, data, vers}) så att SEQ.3 kan importera filen igen.
    private var wrapper: [String: Any]?
    var fileURL: URL?
    private(set) var dirty = false
    private var savedDepth = 0   // hur många ångra-steg som fanns när filen sparades/öppnades
    private var undoStack: [Data] = [], redoStack: [Data] = []
    private var enginePending = false

    // Vad som är valt (gemensamt för alla vyer och fönster)
    var editPattern = 0 { didSet { selChanged() } }
    var editTrack = 6 { didSet { if Tracks.isMel(editTrack) { lastMel = editTrack }; selChanged() } }
    /// Spåret pianorullen visar: det valda om det är ett synthspår, annars det senast valda synthspåret.
    private(set) var lastMel = 6
    var rollTrack: Int { Tracks.isMel(editTrack) ? editTrack : lastMel }
    var selectedSection = 0 { didSet { selChanged() } }

    static let current = StudioProject.makeDefault()

    init(S: [String: Any], wrapper: [String: Any]? = nil) {
        self.S = S; self.wrapper = wrapper
        normalize()
    }

    static func makeDefault() -> StudioProject {
        if let url = Bundle.main.url(forResource: "default_project", withExtension: "json"),
           let d = try? Data(contentsOf: url), let p = try? StudioProject.parse(d) { return StudioProject(S: p.0, wrapper: p.1) }
        return StudioProject(S: ["bpm": 120, "pat": 0])
    }

    /// Läser en SEQ.3-fil: antingen omslaget från SEQ.3:s export (data = projektet) eller projektet direkt.
    static func parse(_ data: Data) throws -> ([String: Any], [String: Any]?) {
        let o = try JSONSerialization.jsonObject(with: data)
        guard let top = o as? [String: Any] else { throw NSError(domain: "STUDIO", code: 1, userInfo: [NSLocalizedDescriptionKey: "Not a SEQ.3 project"]) }
        if let d = top["data"] as? [String: Any] { return (d, top) }
        if let s = top["data"] as? String, let dd = s.data(using: .utf8), let d = try JSONSerialization.jsonObject(with: dd) as? [String: Any] { return (d, top) }
        guard top["pats"] != nil || top["bpm"] != nil else { throw NSError(domain: "STUDIO", code: 2, userInfo: [NSLocalizedDescriptionKey: "Not a SEQ.3 project"]) }
        return (top, nil)
    }

    /// Byter hela projektet (Öppna/Nytt): motorn byggs om.
    func replace(S newS: [String: Any], wrapper w: [String: Any]?, url: URL?) {
        S = newS; wrapper = w; fileURL = url
        normalize()
        undoStack.removeAll(); redoStack.removeAll(); dirty = false; savedDepth = 0
        editPattern = pattern; selectedSection = 0
        var err: NSString?
        if !StudioEngine.shared().loadJSON(engineJSON(), error: &err) { NSLog("STUDIO: %@", (err ?? "") as String) }
        SoundLoader.shared.sync()
        NotificationCenter.default.post(name: Self.changed, object: self)
    }

    /// Fyller i det som saknas så att alla 24 spår, 4 mönster och 16 steg finns (äldre projekt hade färre spår).
    /// Efter att SEQ.3-sidan (SEQ3Brain) skrivit S: samma lagning som när ett projekt öppnas.
    func normalizeAfterBrain() { normalize() }
    private func normalize() {
        var pats = S["pats"] as? [Any] ?? []
        while pats.count < Tracks.patterns { pats.append([Any]()) }
        for p in 0..<Tracks.patterns {
            var tr = pats[p] as? [Any] ?? []
            while tr.count < Tracks.count { tr.append([Any]()) }
            for t in 0..<Tracks.count {
                var cells = tr[t] as? [Any] ?? []
                while cells.count < Tracks.steps { cells.append(["v": 0, "n": t == 6 ? 45 : 57] as [String: Any]) }
                tr[t] = cells
            }
            pats[p] = tr
        }
        S["pats"] = pats
        var roll = S["roll"] as? [Any] ?? []
        while roll.count < Tracks.patterns { roll.append([String: Any]()) }
        for p in 0..<Tracks.patterns {
            var r = roll[p] as? [String: Any] ?? [:]
            for t in Tracks.melOrder where r[Tracks.ids[t]] == nil { r[Tracks.ids[t]] = [Any]() }
            roll[p] = r
        }
        S["roll"] = roll
        for key in ["mute", "solos"] {
            var a = S[key] as? [Any] ?? []
            while a.count < Tracks.count { a.append(0) }
            S[key] = a
        }
        if S["params"] as? [String: Any] == nil { S["params"] = [String: Any]() }
        if S["master"] as? [String: Any] == nil { S["master"] = [String: Any]() }
    }

    // MARK: fil
    func fileData() throws -> Data {
        var top = wrapper ?? ["blonda": "seq3", "v": 1]
        top["data"] = S
        if top["name"] == nil { top["name"] = fileURL?.deletingPathExtension().deletingPathExtension().lastPathComponent ?? "STUDIO" }
        return try JSONSerialization.data(withJSONObject: top, options: [.sortedKeys])
    }
    func markSaved(_ url: URL) { fileURL = url; dirty = false; savedDepth = undoStack.count; NotificationCenter.default.post(name: Self.changed, object: self) }

    func engineJSON() -> String {
        var out = S
        // _modMeta: intervall och steg för varje modulerat motorreglage (som SEQ.3:s 234c skickar till motorn)
        var mm: [String: Any] = [:]
        for (e, any) in S["mods"] as? [String: Any] ?? [:] {
            for r in (any as? [String: Any])?["rows"] as? [[String: Any]] ?? [] {
                guard let dst = r["dst"] as? String, !dst.hasPrefix("x."), dst != "pitch" else { continue }
                let q = SeqSpecs.shared.engines[e]?.params.first { $0.k == dst }
                var em = mm[e] as? [String: Any] ?? [:]; em[dst] = [q?.max ?? 1, q?.step ?? 0]; mm[e] = em
            }
        }
        out["_modMeta"] = mm
        guard let d = try? JSONSerialization.data(withJSONObject: out), let s = String(data: d, encoding: .utf8) else { return "{}" }
        return s
    }

    // MARK: ångra
    func checkpoint() {
        if let d = try? JSONSerialization.data(withJSONObject: S) { undoStack.append(d); if undoStack.count > 200 { undoStack.removeFirst() } }
        redoStack.removeAll()
    }
    var canUndo: Bool { !undoStack.isEmpty }
    var canRedo: Bool { !redoStack.isEmpty }
    func undo() {
        guard let d = undoStack.popLast() else { return }
        if let cur = try? JSONSerialization.data(withJSONObject: S) { redoStack.append(cur) }
        apply(d)
    }
    func redo() {
        guard let d = redoStack.popLast() else { return }
        if let cur = try? JSONSerialization.data(withJSONObject: S) { undoStack.append(cur) }
        apply(d)
    }
    private func apply(_ d: Data) {
        guard let o = try? JSONSerialization.jsonObject(with: d) as? [String: Any] else { return }
        S = o; normalize(); commit()
        if undoStack.count == savedDepth { dirty = false; NotificationCenter.default.post(name: Self.changed, object: self) }   // tillbaka där filen sparades
    }

    /// Efter en ändring: motorn får projektet (samlas till en gång per varv i huvudloopen), vyerna ritas om.
    /// SEQ.3-fönstret skickade sitt projekt (sidans S): det blir STUDIO:s, utan ångra-steg (sidan ångrar själv).
    /// STUDIO:s egna fält (börjar med _) behålls. lastChangeFromPage är sann medan ändringen meddelas, så att
    /// SEQ.3-fönstret inte skickar tillbaka samma sak.
    private(set) var lastChangeFromPage = false
    func takeFromPage(_ n: [String: Any]) {
        var m = n
        for (k, v) in S where k.hasPrefix("_") { m[k] = v }
        S = m
        normalize()
        lastChangeFromPage = true
        commit()
        lastChangeFromPage = false
    }
    func commit() {
        dirty = true
        if !enginePending {
            enginePending = true
            DispatchQueue.main.async { [weak self] in
                guard let self else { return }
                self.enginePending = false
                StudioEngine.shared().updateJSON(self.engineJSON())
                SoundLoader.shared.sync()
            }
        }
        NotificationCenter.default.post(name: Self.changed, object: self)
    }
    private func selChanged() { NotificationCenter.default.post(name: Self.selectionChanged, object: self) }

    /// Ändrar projektdata direkt (generatorn, självtestet). Gör checkpoint() före och commit() efter.
    func edit(_ f: (inout [String: Any]) -> Void) { f(&S) }

    // MARK: transport
    var bpm: Double { get { num(S["bpm"], 118) } set { S["bpm"] = (max(40, min(240, newValue)) * 100).rounded() / 100 } }
    /// Mönstret som spelas när arrangemanget är av.
    var pattern: Int { get { num(S["pat"], 0).intClamp(0, 3) } set { S["pat"] = max(0, min(3, newValue)) } }

    // MARK: spår
    var visibleTracks: [Int] {
        let trk = S["trk"] as? [String: Any]
        let nd = num(trk?["nd"], 10).intClamp(6, 16), ns = num(trk?["ns"], 4).intClamp(4, 8)
        return Array(Tracks.drumOrder.prefix(nd)) + Array(Tracks.melOrder.prefix(ns))
    }
    var visibleDrums: [Int] { visibleTracks.filter { !Tracks.isMel($0) } }

    func isMuted(_ t: Int) -> Bool { num((S["mute"] as? [Any])?[t], 0) != 0 }
    func setMuted(_ t: Int, _ on: Bool) { var a = S["mute"] as? [Any] ?? []; if t < a.count { a[t] = on ? 1 : 0 }; S["mute"] = a }
    func isSolo(_ t: Int) -> Bool { num((S["solos"] as? [Any])?[t], 0) != 0 || num(S["solo"], -1).intClamp(-1, 99) == t }
    func setSolo(_ t: Int, _ on: Bool) {
        var a = S["solos"] as? [Any] ?? []
        let old = num(S["solo"], -1).intClamp(-1, 99)
        if old >= 0 && old < a.count { a[old] = 1 }   // ett gammalt ensamt solo blir en post bland flera
        S["solo"] = -1
        if t < a.count { a[t] = on ? 1 : 0 }
        S["solos"] = a
    }

    private static let paramDefaults: [String: Double] = ["level": 0.5, "tune": 0, "decay": 0.4, "tone": 0.5, "pan": 0, "echo": 0, "space": 0]
    func param(_ t: Int, _ key: String) -> Double {
        num(((S["params"] as? [String: Any])?[Tracks.ids[t]] as? [String: Any])?[key], Self.paramDefaults[key] ?? 0)
    }
    func setParam(_ t: Int, _ key: String, _ v: Double) {
        var all = S["params"] as? [String: Any] ?? [:]
        var p = all[Tracks.ids[t]] as? [String: Any] ?? Self.paramDefaults
        p[key] = v; all[Tracks.ids[t]] = p; S["params"] = all
    }
    var masterVol: Double {
        get { num((S["master"] as? [String: Any])?["vol"], 0.75) }
        set { var m = S["master"] as? [String: Any] ?? [:]; m["vol"] = max(0, min(1, newValue)); S["master"] = m }
    }

    /// Spårets längd i steg (polymeter, S.len[spår], 1–16) som i SEQ.3 121.
    func trackLen(_ t: Int) -> Int { num((S["len"] as? [String: Any])?[Tracks.ids[t]], 16).intClamp(1, 16) }
    func setTrackLen(_ t: Int, _ n: Int) { var l = S["len"] as? [String: Any] ?? [:]; l[Tracks.ids[t]] = max(1, min(16, n)); S["len"] = l }

    // MARK: steg (trummor)
    func cell(_ p: Int, _ t: Int, _ s: Int) -> [String: Any] {
        (((S["pats"] as? [Any])?[p] as? [Any])?[t] as? [Any])?[s] as? [String: Any] ?? [:]
    }
    func stepValue(_ p: Int, _ t: Int, _ s: Int) -> Int { num(cell(p, t, s)["v"], 0).intClamp(0, 2) }
    private func setCell(_ p: Int, _ t: Int, _ s: Int, _ c: [String: Any]) {
        guard var pats = S["pats"] as? [Any], var tr = pats[p] as? [Any], var cells = tr[t] as? [Any] else { return }
        cells[s] = c; tr[t] = cells; pats[p] = tr; S["pats"] = pats
    }
    /// Samma regel som SEQ.3: av → på → accent → av; ny eller borttagen ton ligger på rutnätet igen.
    func setStep(_ p: Int, _ t: Int, _ s: Int, _ v: Int) {
        var c = cell(p, t, s)
        c["v"] = v; c["vel"] = -1
        if v != 2 { c["o"] = 0 }
        setCell(p, t, s, c)
    }

    // MARK: pianorulle (melodispår)
    func notes(_ p: Int, _ t: Int) -> [RollNote] {
        guard Tracks.isMel(t), let arr = ((S["roll"] as? [Any])?[p] as? [String: Any])?[Tracks.ids[t]] as? [Any] else { return [] }
        return arr.compactMap { a in
            guard let d = a as? [String: Any] else { return nil }
            return RollNote(s: num(d["s"], 0), l: num(d["l"], 1), n: num(d["n"], 60).intClamp(0, 127), v: num(d["v"], 0.72), raw: d)
        }
    }
    /// Skriver tonerna och håller stegrutorna i takt med rullen (som webben gör, Host::syncCell).
    func setNotes(_ p: Int, _ t: Int, _ list: [RollNote]) {
        guard Tracks.isMel(t), var roll = S["roll"] as? [Any], var r = roll[p] as? [String: Any] else { return }
        let ids = Set(list.compactMap { $0.raw["id"] as? String })
        let out: [Any] = list.map { n in
            var d = n.raw
            let s = max(0, min(15.9375, n.s))
            d["s"] = (s * 10000).rounded() / 10000
            d["l"] = (max(0.0625, min(16 - s, n.l)) * 10000).rounded() / 10000
            d["n"] = max(0, min(127, n.n))
            d["v"] = max(0.05, min(1, n.v))
            if let g = d["g"] as? String, !ids.contains(g) { d.removeValue(forKey: "g") }   // glidning till en borttagen ton
            return d
        }
        r[Tracks.ids[t]] = out; roll[p] = r; S["roll"] = roll
        for s in 0..<Tracks.steps {
            var c = cell(p, t, s)
            var v = 0, note = num(c["n"], 57).intClamp(0, 127)
            for n in list where Int(floor(n.s + 1e-4)) == s { v = max(v, n.v >= 0.95 ? 2 : 1); note = n.n }
            if num(c["v"], 0).intClamp(0, 2) != v || num(c["n"], -1).intClamp(-1, 127) != note { c["v"] = v; c["n"] = note; setCell(p, t, s, c) }
        }
    }

    // MARK: arrangemang
    var arr: [String: Any] { S["arr"] as? [String: Any] ?? [:] }
    var arrOn: Bool { get { num(arr["on"], 0) != 0 } set { var a = arr; a["on"] = newValue ? 1 : 0; if a["secs"] == nil { a["secs"] = [Any]() }; S["arr"] = a } }
    var arrLoop: Bool { get { num(arr["loop"], 1) != 0 } set { var a = arr; a["loop"] = newValue ? 1 : 0; S["arr"] = a } }
    var sections: [Section] {
        get { (arr["secs"] as? [Any] ?? []).compactMap { ($0 as? [String: Any]).map { Section(raw: $0) } } }
        set { var a = arr; a["secs"] = newValue.map { $0.raw }; if a["on"] == nil { a["on"] = 1 }; if a["loop"] == nil { a["loop"] = 1 }; S["arr"] = a }
    }
    var totalBars: Int { sections.reduce(0) { $0 + $1.bars } }
    func sectionStart(_ i: Int) -> Int { sections.prefix(max(0, i)).reduce(0) { $0 + $1.bars } }
    /// Var uppspelningen börjar i arrangemanget (takt, SEQ.3:s _arrStart).
    var arrStart: Int { get { num(S["_arrStart"], 0).intClamp(0, 9999) } set { S["_arrStart"] = max(0, newValue) } }
    func newSection(after i: Int) -> Section {
        let list = sections
        let prev = i >= 0 && i < list.count ? list[i] : nil
        return Section(raw: ["nm": Tracks.sectionNames[list.count % Tracks.sectionNames.count], "p": prev.map { ($0.p + 1) % 4 } ?? 0,
                             "bars": prev?.bars ?? 4, "m": [String](), "stx": 1, "lp": 1])
    }
}
