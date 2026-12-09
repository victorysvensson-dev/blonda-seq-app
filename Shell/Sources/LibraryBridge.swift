import UIKit
import UniformTypeIdentifiers

/// (v439) The sound library's folders. Each device keeps two places of its own:
/// - "core": the standard library, a folder in iCloud Drive that you pick once on every device (iCloud syncs it);
/// - "big": a folder for the big collections (e.g. Downloads/packs on the Mac, a folder in Files or on a disk on the iPad).
/// Both are kept as security-scoped bookmarks, so the app can read them again after a restart. The page lists them
/// (scan writes an index the page fetches), previews and imports single sounds by reading blonda://seq3/__lib/f/<kind>/<path>,
/// and "keep" copies a sound from the big folder into the core folder so it follows to the other device.
/// Nothing is copied into the app unless you add a sound to SEQ.3's own library; the packs stay where they are
/// (their licences cover making music with them, not shipping them inside an app).
/// (v440) A third place, "serum", is the Serum 2 presets folder (on the Mac /Library/Audio/Presets/Xfer Records/Serum 2 Presets,
/// on the iPad a copy in Files/iCloud). Its index lists the .SerumPreset files; BLONDA WAVE reads a preset and the wavetables it names.
final class LibraryBridge: NSObject, UIDocumentPickerDelegate {
    static let shared = LibraryBridge()
    static let kinds = ["core", "big", "serum"]   // (v440) "serum": the Serum 2 presets folder (presets + Tables), for BLONDA WAVE
    static let audioExt: Set<String> = ["wav", "wave", "aif", "aiff", "aifc", "mp3", "m4a", "flac", "caf", "ogg"]
    private var pickKind = "", pickDone: ((Bool) -> Void)?
    private let q = DispatchQueue(label: "se.blonda.seq3.lib", qos: .userInitiated)
    static var indexDir: URL { FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0].appendingPathComponent("lib", isDirectory: true) }

    static func dropIndex(_ k: String) { for e in ["json", "count"] { try? FileManager.default.removeItem(at: indexDir.appendingPathComponent(k + "." + e)) } }
    // MARK: roots
    private func key(_ kind: String) -> String { "lib.root." + kind }
    func root(_ kind: String) -> URL? {
        guard let d = UserDefaults.standard.data(forKey: key(kind)) else { return nil }
        var stale = false
        #if targetEnvironment(macCatalyst)
        let u = try? URL(resolvingBookmarkData: d, options: [.withSecurityScope], relativeTo: nil, bookmarkDataIsStale: &stale)
        #else
        let u = try? URL(resolvingBookmarkData: d, options: [], relativeTo: nil, bookmarkDataIsStale: &stale)
        #endif
        if let u = u, stale { keep(u, kind) }
        return u
    }
    private func keep(_ url: URL, _ kind: String) {
        let ok = url.startAccessingSecurityScopedResource(); defer { if ok { url.stopAccessingSecurityScopedResource() } }
        #if targetEnvironment(macCatalyst)
        let d = try? url.bookmarkData(options: [.withSecurityScope], includingResourceValuesForKeys: nil, relativeTo: nil)
        #else
        let d = try? url.bookmarkData(options: [], includingResourceValuesForKeys: nil, relativeTo: nil)
        #endif
        if let d = d { UserDefaults.standard.set(d, forKey: key(kind)) }
    }
    func roots() -> [String: Any] {
        var o: [String: Any] = [:]
        for k in Self.kinds {
            if let u = root(k) {
                let n = (try? String(contentsOf: Self.indexDir.appendingPathComponent(k + ".count"), encoding: .utf8)).flatMap { Int($0) } ?? -1
                o[k] = ["name": u.lastPathComponent, "path": u.path, "count": n, "icloud": u.path.contains("Mobile Documents")]
            }
        }
        return o
    }

    // MARK: pick a folder
    func pick(_ kind: String, from vc: UIViewController, done: @escaping (Bool) -> Void) {
        pickKind = kind; pickDone = done
        let p = UIDocumentPickerViewController(forOpeningContentTypes: [.folder], asCopy: false)
        p.allowsMultipleSelection = false; p.delegate = self
        vc.present(p, animated: true)
    }
    func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
        if let u = urls.first { keep(u, pickKind); Self.dropIndex(pickKind) }
        pickDone?(!urls.isEmpty); pickDone = nil
    }
    func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) { pickDone?(false); pickDone = nil }
    func forget(_ kind: String) { UserDefaults.standard.removeObject(forKey: key(kind)); Self.dropIndex(kind) }

    // MARK: scan: every sound under the folder (iCloud files not downloaded yet count too), as paths relative to it
    func scan(_ kind: String, progress: @escaping (Int) -> Void, done: @escaping (Int, String?) -> Void) {
        guard let r = root(kind) else { done(0, "no folder"); return }
        q.async {
            let ok = r.startAccessingSecurityScopedResource(); defer { if ok { r.stopAccessingSecurityScopedResource() } }
            let fm = FileManager.default, base = r.standardizedFileURL.path
            var files: [[Any]] = []
            let en = fm.enumerator(at: r, includingPropertiesForKeys: [.fileSizeKey, .isRegularFileKey], options: [.skipsPackageDescendants], errorHandler: { _, _ in true })
            while let u = en?.nextObject() as? URL {
                var name = u.lastPathComponent, rel = String(u.standardizedFileURL.path.dropFirst(base.count + 1))
                if name.hasPrefix("._") { continue }
                if name.hasPrefix("."), name.hasSuffix(".icloud") {   // an iCloud file that is not on this device yet
                    name = String(name.dropFirst().dropLast(7)); rel = (rel as NSString).deletingLastPathComponent
                    rel = rel.isEmpty ? name : rel + "/" + name
                } else if name.hasPrefix(".") { if (try? u.resourceValues(forKeys: [.isDirectoryKey]))?.isDirectory == true { en?.skipDescendants() }; continue }
                let ext = (name as NSString).pathExtension.lowercased()
                if kind == "serum" { guard ext == "serumpreset" else { continue } } else { guard Self.audioExt.contains(ext) else { continue } }
                let size = (try? u.resourceValues(forKeys: [.fileSizeKey]))?.fileSize ?? 0
                files.append([rel, size])
                if files.count % 2000 == 0 { DispatchQueue.main.async { progress(files.count) } }
                if files.count >= 250_000 { break }
            }
            files.sort { ($0[0] as! String).localizedStandardCompare($1[0] as! String) == .orderedAscending }
            try? fm.createDirectory(at: Self.indexDir, withIntermediateDirectories: true)
            let idx: [String: Any] = ["kind": kind, "name": r.lastPathComponent, "count": files.count, "t": Date().timeIntervalSince1970, "files": files]
            var err: String? = nil
            if let d = try? JSONSerialization.data(withJSONObject: idx) { do { try d.write(to: Self.indexDir.appendingPathComponent(kind + ".json")) } catch { err = error.localizedDescription } } else { err = "index" }
            if err == nil { try? String(files.count).write(to: Self.indexDir.appendingPathComponent(kind + ".count"), atomically: true, encoding: .utf8) }
            DispatchQueue.main.async { done(files.count, err) }
        }
    }

    // MARK: read one sound (downloads it from iCloud first if it is not on this device)
    func read(_ kind: String, _ rel: String) -> Data? {
        if kind == "idx" { return try? Data(contentsOf: Self.indexDir.appendingPathComponent(rel)) }
        guard let r = root(kind), !rel.contains("..") else { return nil }
        let ok = r.startAccessingSecurityScopedResource(); defer { if ok { r.stopAccessingSecurityScopedResource() } }
        let u = r.appendingPathComponent(rel)
        guard u.standardizedFileURL.path.hasPrefix(r.standardizedFileURL.path + "/") else { return nil }
        var out: Data? = nil, ce: NSError? = nil
        NSFileCoordinator().coordinate(readingItemAt: u, options: [.withoutChanges], error: &ce) { url in out = try? Data(contentsOf: url) }
        return out
    }

    // MARK: keep: a sound from the big folder into the core folder (its folder there: the sound's own folder name)
    func keepInCore(_ rel: String) -> String? {
        guard let src = root("big"), let dst = root("core") else { return "no folder" }
        let a = src.startAccessingSecurityScopedResource(), b = dst.startAccessingSecurityScopedResource()
        defer { if a { src.stopAccessingSecurityScopedResource() }; if b { dst.stopAccessingSecurityScopedResource() } }
        let s = src.appendingPathComponent(rel), parts = rel.split(separator: "/")
        let folder = parts.count >= 2 ? String(parts[parts.count - 2]) : "Kept"
        let dir = dst.appendingPathComponent(folder, isDirectory: true), to = dir.appendingPathComponent(s.lastPathComponent)
        do {
            try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
            if !FileManager.default.fileExists(atPath: to.path) { try FileManager.default.copyItem(at: s, to: to) }
            Self.dropIndex("core")
            return nil
        } catch { return error.localizedDescription }
    }
}
