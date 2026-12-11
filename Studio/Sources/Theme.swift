import AppKit

/// BLONDA-utseendet i STUDIO: mörkt läge med gul accent (samma färger som SEQ.3), egna typsnitt.
enum Theme {
    static let bg = NSColor(srgbRed: 0.055, green: 0.055, blue: 0.063, alpha: 1)
    static let panel = NSColor(srgbRed: 0.090, green: 0.090, blue: 0.102, alpha: 1)
    static let panel2 = NSColor(srgbRed: 0.120, green: 0.120, blue: 0.135, alpha: 1)
    static let line = NSColor(white: 1, alpha: 0.07)
    static let lineStrong = NSColor(white: 1, alpha: 0.16)
    static let text = NSColor(white: 0.92, alpha: 1)
    static let dim = NSColor(white: 0.55, alpha: 1)
    static let faint = NSColor(white: 0.32, alpha: 1)
    static let accent = NSColor(srgbRed: 0.914, green: 0.773, blue: 0.290, alpha: 1)   // #E9C54A
    static let pink = NSColor(srgbRed: 0.941, green: 0.478, blue: 0.690, alpha: 1)
    static let red = NSColor(srgbRed: 0.95, green: 0.33, blue: 0.30, alpha: 1)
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
