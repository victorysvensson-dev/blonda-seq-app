import AppKit

/// BLONDA-utseendet i STUDIO: mörkt läge med gul accent (samma färger som SEQ.3), egna typsnitt.
enum Theme {
    // SEQ.3:s "studio"-utseende (mätt ur SEQ.3, v455): mörk grå botten, kort med tunn kant, gul accent #F2C318.
    static func rgb(_ v: UInt32) -> NSColor { NSColor(srgbRed: CGFloat(v >> 16 & 255) / 255, green: CGFloat(v >> 8 & 255) / 255, blue: CGFloat(v & 255) / 255, alpha: 1) }
    static let bg = rgb(0x17181A)
    static let card = rgb(0x1D1E1F)
    static let cardEdge = rgb(0x2A2B2C)
    static let cell = rgb(0x242426)
    static let cellDot = rgb(0x323335)
    static let pill = rgb(0x2A2B2C)
    static let panel = rgb(0x1D1E1F)
    static let panel2 = rgb(0x2A2B2C)
    static let line = NSColor(white: 1, alpha: 0.06)
    static let lineStrong = NSColor(white: 1, alpha: 0.14)
    static let text = rgb(0xE8E6DC)
    static let dim = rgb(0x8A8A86)
    static let faint = rgb(0x5A5A58)
    static let accent = rgb(0xF2C318)
    static let pink = rgb(0xF255A8)
    static let red = rgb(0xFF4A33)
    /// Spårens färger som i SEQ.3 (101 TRACKS).
    static let trackHex: [String: UInt32] = ["kick": 0xECE8DF, "snare": 0x7F9CF2, "clap": 0x72CF9E, "hat": 0xB4B2AA, "ohat": 0xEED27A, "perc": 0xF4A27A,
        "bass": 0xFF3B2F, "keys": 0x8E7CFF, "lead": 0x00C2C7, "pad": 0xF7A6C8, "tom": 0xC9895A, "rim": 0x7F9BFF, "shaker": 0x9ED6AE, "bell": 0xFFB547,
        "conga": 0xD9703F, "clave": 0xC2AB82, "snap": 0x4FD1A0, "tick": 0xDEDED8, "kick2": 0xE4E4DE, "snare2": 0x2F55C9,
        "syn5": 0x6FA8FF, "syn6": 0xB9A6FF, "syn7": 0xFF8A5B, "syn8": 0xC6E85A]
    static func track(_ t: Int) -> NSColor { rgb(trackHex[Tracks.ids[max(0, min(Tracks.count - 1, t))]] ?? 0xE8E6DC) }
    /// Ett kort som i SEQ.3: rundad yta med tunn kant.
    static func drawCard(_ r: NSRect, radius: CGFloat = 10) {
        let b = NSBezierPath(roundedRect: r.insetBy(dx: 0.5, dy: 0.5), xRadius: radius, yRadius: radius)
        card.setFill(); b.fill(); cardEdge.setStroke(); b.lineWidth = 1; b.stroke()
    }
    /// En knapp/pill som i SEQ.3:s huvud.
    static func drawPill(_ r: NSRect, on: Bool = false, radius: CGFloat? = nil) {
        let b = NSBezierPath(roundedRect: r, xRadius: radius ?? r.height / 2, yRadius: radius ?? r.height / 2)
        (on ? accent : pill).setFill(); b.fill()
    }
    /// Mönster A–D har samma färger som arrangemanget i SEQ.3 (ARR_COL).
    static let pattern: [NSColor] = [
        NSColor(srgbRed: 0.914, green: 0.773, blue: 0.290, alpha: 1),
        NSColor(srgbRed: 0.435, green: 0.816, blue: 0.773, alpha: 1),
        NSColor(srgbRed: 0.941, green: 0.478, blue: 0.690, alpha: 1),
        NSColor(srgbRed: 0.725, green: 0.651, blue: 1.000, alpha: 1),
    ]
    static func patternColor(_ p: Int) -> NSColor { pattern[max(0, min(3, p))] }
    static let patternLetters = ["A", "B", "C", "D"]

    private static var registered = false
    /// Registrerar BLONDA-typsnitten som ligger i appen (Fonts/).
    static func registerFonts() {
        guard !registered else { return }
        registered = true
        guard let dir = Bundle.main.url(forResource: "Fonts", withExtension: nil),
              let files = try? FileManager.default.contentsOfDirectory(at: dir, includingPropertiesForKeys: nil) else { return }
        for f in files where f.pathExtension.lowercased() == "ttf" {
            CTFontManagerRegisterFontsForURL(f as CFURL, .process, nil)
        }
    }
    static func mono(_ size: CGFloat, medium: Bool = false) -> NSFont {
        NSFont(name: medium ? "BLONDAMono-Medium" : "BLONDAMono-Regular", size: size)
            ?? .monospacedSystemFont(ofSize: size, weight: medium ? .medium : .regular)
    }
    static func dot(_ size: CGFloat) -> NSFont {
        NSFont(name: "BLONDADot-Regular", size: size) ?? mono(size, medium: true)
    }
    static func attrs(_ font: NSFont, _ color: NSColor) -> [NSAttributedString.Key: Any] {
        [.font: font, .foregroundColor: color]
    }
    /// Ritar text med vänster/mitten-justering i en rad.
    static func draw(_ s: String, at p: NSPoint, font: NSFont, color: NSColor, center: Bool = false, maxWidth: CGFloat = 0) {
        let a = NSAttributedString(string: s, attributes: attrs(font, color))
        let size = a.size()
        var x = p.x
        if center { x -= size.width / 2 }
        if maxWidth > 0 && size.width > maxWidth {
            a.draw(with: NSRect(x: x, y: p.y, width: maxWidth, height: size.height), options: [.usesLineFragmentOrigin, .truncatesLastVisibleLine])
        } else {
            a.draw(at: NSPoint(x: x, y: p.y))
        }
    }
    static var version: String {
        let v = Bundle.main.object(forInfoDictionaryKey: "CFBundleVersion") as? String ?? "?"
        return "studio · v\(v)"
    }
}

extension NSBezierPath {
    /// En båge i en vänd (flipped) vy med vanliga gradtal: 0° = höger, 90° = upp, mot- eller medurs som på papper.
    /// (appendArc räknar vinklarna åt andra hållet i vända vyer; den här ritar punkterna själv så att bågen och
    /// rattens prick alltid hamnar på samma ställe.)
    static func flippedArc(center c: NSPoint, radius r: CGFloat, from a0: CGFloat, to a1: CGFloat) -> NSBezierPath {
        let p = NSBezierPath()
        let n = max(2, Int(abs(a1 - a0) / 4) + 1)
        for i in 0...n {
            let a = (a0 + (a1 - a0) * CGFloat(i) / CGFloat(n)) * .pi / 180
            let pt = NSPoint(x: c.x + r * cos(a), y: c.y - r * sin(a))
            if i == 0 { p.move(to: pt) } else { p.line(to: pt) }
        }
        return p
    }
}
