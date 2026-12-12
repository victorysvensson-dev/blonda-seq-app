import Foundation

/// STUDIO gör en hel låt själv: SEQ.3:s egen idé ger materialet (mönster A–D = fyra takter med ackordföljd, trummor,
/// Orbit, Startern, ljud – SEQ3Brain), och SongMaker bygger arrangemanget med energikurva, fills och övergångar.
///
/// Arrangemanget: varje takt är en del i S.arr.secs (A, B, C, D om och om igen), så ackordföljden går runt precis som i
/// SEQ.3, och varje takt kan ha egna tystade spår. En "del" (intro, build, drop …) är flera takter med samma namn
/// (bara första takten bär namnet). Övergångar görs med det motorn och SEQ.3 redan spelar:
/// - fill: sista takten före en drop tystar kick och bas (luckan före droppen) och låter snare/hats gå,
/// - turn: sista takten i en drop tar bort kicken,
/// - break: trummorna ut, Startern och pads kvar; sista takten bara slagverk,
/// - loopar (lp) bara i droppen, Orbit med automatisk fill var 8:e takt om Orbit spelar.
/// Kopplingar: skriver bara S.arr (secs, on, loop) och S.orb.fe; mönstren ändras inte. Allt via checkpoint/commit (ångra).
/// C++-motorn och SEQ.3 läser samma fält (ArrSec: p, bars, m, stx, lp), så låten spelar likadant i SEQ.3 på iPad.
enum SongMaker {
    /// Spårens roller (SEQ.3:s spår-id).
    static let roles: [String: [String]] = [
        "kick": ["kick", "kick2"], "snare": ["snare", "clap", "snap", "rim", "snare2"], "hats": ["hat", "ohat", "shaker", "tick"],
        "perc": ["perc", "tom", "conga", "clave", "bell"], "bass": ["bass"], "keys": ["keys", "syn5", "syn6"], "lead": ["lead", "syn7"], "pad": ["pad", "syn8"],
    ]
    struct Part { let nm: String; let bars: Int; let on: [String]; let lp: Bool; let fill: String }   // fill: "", "gap", "turn", "perc"

    static func form(_ seed: UInt32) -> [Part] {
        let all = ["kick", "snare", "hats", "perc", "bass", "keys", "lead", "pad"]
        var r = seed
        func rnd() -> Double { r = r &* 1664525 &+ 1013904223; return Double(r >> 8) / Double(1 << 24) }
        let longBuild = rnd() < 0.4, twoBreaks = rnd() < 0.35
        var f: [Part] = [
            Part(nm: "intro", bars: 8, on: ["hats", "perc", "pad"], lp: false, fill: ""),
            Part(nm: "intro 2", bars: 8, on: ["kick", "hats", "perc", "pad"], lp: false, fill: "turn"),
            Part(nm: "build", bars: longBuild ? 16 : 8, on: ["kick", "hats", "perc", "bass", "keys", "pad"], lp: false, fill: "gap"),
            Part(nm: "drop", bars: 16, on: all, lp: true, fill: "turn"),
            Part(nm: "break", bars: 8, on: ["pad", "keys", "lead", "perc"], lp: false, fill: "perc"),
            Part(nm: "build 2", bars: 4, on: ["hats", "snare", "bass", "keys", "pad"], lp: false, fill: "gap"),
            Part(nm: "drop 2", bars: 16, on: all, lp: true, fill: "turn"),
        ]
        if twoBreaks { f += [Part(nm: "break 2", bars: 8, on: ["pad", "lead", "hats"], lp: false, fill: "gap"), Part(nm: "drop 3", bars: 8, on: all, lp: true, fill: "turn")] }
        f += [Part(nm: "outro", bars: 4, on: ["kick", "hats", "perc", "bass"], lp: false, fill: ""),
              Part(nm: "outro", bars: 4, on: ["kick", "hats"], lp: false, fill: "")]
        return f
    }

    /// Arrangemanget för projektet (en del per takt). present: de spår-id som finns i projektet.
    static func sections(present: [String], seed: UInt32) -> [[String: Any]] {
        func ids(_ roleList: [String]) -> Set<String> { Set(roleList.flatMap { roles[$0] ?? [] }) }
        var out: [[String: Any]] = []
        var bar = 0
        for (pi, part) in form(seed).enumerated() {
            for b in 0..<part.bars {
                var on = ids(part.on)
                let last = b == part.bars - 1
                var nm = b == 0 ? part.nm : ""
                if last && part.fill == "gap" { on.subtract(ids(["kick", "bass"])); on.formUnion(ids(["snare", "hats"])); nm = "fill" }
                if last && part.fill == "turn" { on.subtract(ids(["kick"])); nm = "turn" }
                if last && part.fill == "perc" { on = ids(["perc", "snare"]); nm = "fill" }
                // outro och intro: första delen hörs alltid något
                if on.isEmpty { on = ids(["hats"]) }
                let m = present.filter { !on.contains($0) }
                out.append(["nm": nm, "p": bar % 4, "bars": 1, "m": m, "stx": 1, "lp": part.lp ? 1 : 0])
                bar += 1
            }
            _ = pi
        }
        return out
    }

    /// Lägger arrangemanget i projektet: arr på, spelar låten en gång (ingen loop), Orbit fyller var 8:e takt om det spelar.
    static func apply(to p: StudioProject, seed: UInt32) {
        let present = p.visibleTracks.map { Tracks.ids[$0] }
        let secs = sections(present: present, seed: seed)
        p.edit { S in
            var a = S["arr"] as? [String: Any] ?? [:]
            a["secs"] = secs; a["on"] = 1; a["loop"] = 0
            S["arr"] = a
            S["_arrStart"] = 0
            if var o = S["orb"] as? [String: Any], let rings = o["r"] as? [[String: Any]],
               rings.contains(where: { (($0["s"] as? [Any]) ?? []).contains { num($0, 0) > 0 } }) {
                o["fe"] = 8; S["orb"] = o
            }
        }
    }

    /// Hela låten: en ny idé ur SEQ.3 (via sidan i bakgrunden), sedan arrangemanget. done(ok) på huvudtråden.
    static func make(done: @escaping (Bool) -> Void) {
        let p = StudioProject.current
        let finish = { (ok: Bool) in
            p.checkpoint()
            apply(to: p, seed: UInt32.random(in: 1...UInt32.max))
            p.commit()
            p.selectedSection = 0; p.editPattern = 0
            done(ok)
        }
        if SEQ3Brain.shared.available { SEQ3Brain.shared.act("idea") { ok in finish(ok) } }
        else { finish(false) }
    }
}
