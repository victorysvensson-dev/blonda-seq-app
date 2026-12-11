import Foundation

/// Mappar utanför appen (packs, Serum, BLONDA-paketet). Fungerar både i den lokala Mac-versionen och i TestFlight-
/// versionen, som körs i Apples sandlåda: en mapp man väljer sparas som ett bokmärke med behörighet (security-scoped
/// bookmark), och standardmapparna (~/Downloads/packs, /Library/Audio/Presets/…) nås via appens rättigheter
/// (STUDIO.entitlements). Behörigheten hålls öppen så länge appen kör.
enum FolderAccess {
    /// Den riktiga hemmappen (i sandlådan pekar NSHomeDirectory på appens container).
    static var realHome: URL {
        if let pw = getpwuid(getuid()), let dir = pw.pointee.pw_dir { return URL(fileURLWithPath: String(cString: dir), isDirectory: true) }
        return FileManager.default.homeDirectoryForCurrentUser
    }
    private static var open: [String: URL] = [:]

    /// Sparar den valda mappen för `key` (bokmärke + sökväg) och börjar använda den.
    static func remember(_ url: URL, key: String) {
        UserDefaults.standard.set(url.path, forKey: key)
        if let d = try? url.bookmarkData(options: [.withSecurityScope, .securityScopeAllowOnlyReadAccess], includingResourceValuesForKeys: nil, relativeTo: nil) {
            UserDefaults.standard.set(d, forKey: key + ".bookmark")
        }
        open[key]?.stopAccessingSecurityScopedResource()
        open[key] = nil
        _ = resolve(key)
    }
    /// Mappen för `key`: bokmärket om det finns (behörigheten öppnas), annars den sparade sökvägen, annars nil.
    static func resolve(_ key: String) -> URL? {
        if let u = open[key] { return u }
        if let d = UserDefaults.standard.data(forKey: key + ".bookmark") {
            var stale = false
            if let u = try? URL(resolvingBookmarkData: d, options: [.withSecurityScope], relativeTo: nil, bookmarkDataIsStale: &stale) {
                if u.startAccessingSecurityScopedResource() { open[key] = u }
                if stale { remember(u, key: key) }
                return u
            }
        }
        return UserDefaults.standard.string(forKey: key).map { URL(fileURLWithPath: $0, isDirectory: true) }
    }
    static var sandboxed: Bool { ProcessInfo.processInfo.environment["APP_SANDBOX_CONTAINER_ID"] != nil }
}
