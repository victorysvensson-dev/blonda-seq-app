import Foundation

/// (v549) MuScriptor in the app: reads the notes of a loop the way Victory chose in the blind listening test (it won 5 of 10,
/// the old reader 1). The model is Kyutai x Mirelo's MuScriptor medium (weights CC BY-NC 4.0 – SEQ.3 is only for Victory's own
/// use; if that ever changes, MuScriptor must come out), run by muscriptor.cpp (MIT, ggml) through Muscriptor/ms_bridge.
///
/// Where the model comes from: the file muscriptor-medium-F16.gguf (614 MB) in the library's core folder (iCloud Drive), any
/// sub-folder. The first time it is copied into the app (Application Support/models, checked against its size and SHA-256),
/// so it works offline and is read fast after that. Nothing is downloaded from the internet.
///
/// Page side (Bridge.swift): __blonda.ms.status() / .prepare() / .read(Float32Array mono, sampleRate) → promise.
/// The model stays in memory (~0.6 GB) for 3 minutes after the last read, then it is let go (the iPhone has little room).
/// Connects to: 256zqx (from loop), and any note reader that wants it; nothing in the native audio engine or saved projects.
final class MuscriptorBridge {
    static let shared = MuscriptorBridge()
    static let modelName = "muscriptor-medium-F16.gguf"
    static let modelSize: Int64 = 614_283_136
    static let modelSHA = "b3087d76cd80e9a4dfda036700475881db8aa8602b56cd014bbe22efe7262521"

    private let q = DispatchQueue(label: "se.blonda.seq3.muscriptor", qos: .userInitiated)
    private var idle: DispatchWorkItem?
    private(set) var lastMs: Double = 0

    static var localDir: URL {
        FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("models", isDirectory: true)
    }
    static var localURL: URL { localDir.appendingPathComponent(modelName) }

    var built: Bool { ms_built() == 1 }

    /// Metal on a real iPad/iPhone/Mac; the CPU in the simulator (its Metal lacks what ggml needs)
    private var backend: String {
        #if targetEnvironment(simulator)
        return "cpu"
        #else
        return "metal"
        #endif
    }

    private var localOK: Bool {
        let a = try? FileManager.default.attributesOfItem(atPath: Self.localURL.path)
        return (a?[.size] as? NSNumber)?.int64Value == Self.modelSize
    }

    /// the model file in the core folder (also an iCloud placeholder of it); searched a few levels down
    private func findInCore() -> URL? {
        guard let r = LibraryBridge.shared.root("core") else { return nil }
        let ok = r.startAccessingSecurityScopedResource(); defer { if ok { r.stopAccessingSecurityScopedResource() } }
        let en = FileManager.default.enumerator(at: r, includingPropertiesForKeys: nil, options: [.skipsPackageDescendants], errorHandler: { _, _ in true })
        while let u = en?.nextObject() as? URL {
            if en?.level ?? 0 > 4 { en?.skipDescendants(); continue }
            let n = u.lastPathComponent
            if n == Self.modelName { return u }
            if n == "." + Self.modelName + ".icloud" { return u.deletingLastPathComponent().appendingPathComponent(Self.modelName) }
        }
        return nil
    }

    /// answered off the main thread (looking through the core folder can take a moment), done on the main thread
    func status(_ done: @escaping ([String: Any]) -> Void) {
        DispatchQueue.global(qos: .userInitiated).async { [self] in
            var o: [String: Any] = ["built": built, "loaded": ms_loaded() == 1, "backend": String(cString: ms_backend_name()), "ms": lastMs]
            if localOK { o["model"] = "ready" }
            else if LibraryBridge.shared.root("core") == nil { o["model"] = "no core folder" }
            else { o["model"] = findInCore() != nil ? "in core folder" : "missing" }
            DispatchQueue.main.async { done(o) }
        }
    }

    /// copies the model from the core folder into the app (once) and loads it. done(error or nil) on the main thread.
    func prepare(progress: @escaping (String) -> Void, done: @escaping (String?) -> Void) {
        q.async { [self] in
            let fin: (String?) -> Void = { e in DispatchQueue.main.async { done(e) } }
            guard built else { fin("this build has no MuScriptor"); return }
            if !localOK {
                guard let src = findInCore(), let r = LibraryBridge.shared.root("core") else {
                    fin(LibraryBridge.shared.root("core") == nil ? "no core folder" : "the model is not in the core folder (\(Self.modelName))"); return
                }
                DispatchQueue.main.async { progress("copying the model from the core folder") }
                let ok = r.startAccessingSecurityScopedResource(); defer { if ok { r.stopAccessingSecurityScopedResource() } }
                let fm = FileManager.default, tmp = Self.localDir.appendingPathComponent(Self.modelName + ".part")
                try? fm.createDirectory(at: Self.localDir, withIntermediateDirectories: true)
                try? fm.removeItem(at: tmp)
                var err: String? = nil, ce: NSError? = nil
                // a coordinated read makes iCloud download the file first if it is only a placeholder on this device
                NSFileCoordinator().coordinate(readingItemAt: src, options: [], error: &ce) { url in
                    do { try fm.copyItem(at: url, to: tmp) } catch { err = error.localizedDescription }
                }
                if let ce = ce { err = err ?? ce.localizedDescription }
                if let e = err { try? fm.removeItem(at: tmp); fin("could not copy the model: " + e); return }
                let size = ((try? fm.attributesOfItem(atPath: tmp.path))?[.size] as? NSNumber)?.int64Value ?? 0
                guard size == Self.modelSize else { try? fm.removeItem(at: tmp); fin("the model file has the wrong size (\(size) bytes)"); return }
                DispatchQueue.main.async { progress("checking the model") }
                guard Self.sha256(tmp) == Self.modelSHA else { try? fm.removeItem(at: tmp); fin("the model file is not the expected one (SHA-256)"); return }
                try? fm.removeItem(at: Self.localURL)
                do { try fm.moveItem(at: tmp, to: Self.localURL) } catch { fin("could not keep the model: " + error.localizedDescription); return }
                var u = Self.localURL; var rv = URLResourceValues(); rv.isExcludedFromBackup = true; try? u.setResourceValues(rv)
            }
            if ms_loaded() == 0 {
                DispatchQueue.main.async { progress("loading the model") }
                var e = [CChar](repeating: 0, count: 512)
                if ms_load(Self.localURL.path, backend, &e, Int32(e.count)) != 1 { fin("could not load the model: " + String(cString: e)); return }
            }
            fin(nil)
        }
    }

    /// mono audio → JSON text of [[start, end, pitch, "instrument"], ...]; done(json, error) on the main thread
    func read(_ mono: [Float], rate: Int, progress: @escaping (Int, Int) -> Void, done: @escaping (String?, String?) -> Void) {
        prepare(progress: { _ in }) { [self] err in
            if let err = err { done(nil, err); return }
            q.async { [self] in
                idle?.cancel()
                let t0 = Date()
                var e = [CChar](repeating: 0, count: 512)
                let box = Unmanaged.passRetained(MsProgressBox(progress))
                let cb: @convention(c) (Int32, Int32, UnsafeMutableRawPointer?) -> Void = { d, t, ctx in
                    guard let ctx = ctx else { return }
                    let b = Unmanaged<MsProgressBox>.fromOpaque(ctx).takeUnretainedValue()
                    DispatchQueue.main.async { b.f(Int(d), Int(t)) }
                }
                let p = mono.withUnsafeBufferPointer { buf in
                    ms_transcribe(buf.baseAddress, buf.count, Int32(rate), cb, box.toOpaque(), &e, Int32(e.count))
                }
                box.release()
                lastMs = Date().timeIntervalSince(t0) * 1000
                var json: String? = nil
                if let p = p { json = String(cString: p); ms_free(p) }
                let err = json == nil ? String(cString: e) : nil
                let w = DispatchWorkItem { ms_unload() }
                idle = w
                q.asyncAfter(deadline: .now() + 180, execute: w)
                DispatchQueue.main.async { done(json, err) }
            }
        }
    }

    /// self-test: the library is in the build and runs (tiny random model, no weights). On the CPU – the first use of Metal compiles
    /// ggml's shader library, which on the CI machines takes longer than the whole test (the v549 Mac run stopped there) – and off
    /// the main thread, started at launch; the report reads whatever is known by then.
    private var stInfo: [String: Any] = ["built": ms_built() == 1, "smoke": "pending"]
    private let stLock = NSLock()
    func startSelfTest() {
        guard built else { return }
        #if targetEnvironment(simulator)
        // (v549) not in the simulator: with this check the simulator self-test stalled for an hour twice (never on the Mac);
        // the library is still linked and built there, and the Mac's self-test runs the check
        stLock.lock(); stInfo = ["built": true, "smoke": "skipped in the simulator"]; stLock.unlock()
        #else
        q.async { [self] in
            setenv("GGML_BACKEND", "CPU", 1)
            var e = [CChar](repeating: 0, count: 256)
            let ok = ms_smoke(&e, Int32(e.count)) == 1
            stLock.lock(); stInfo = ["built": true, "smoke": ok, "err": String(cString: e), "backend": String(cString: ms_backend_name())]; stLock.unlock()
        }
        #endif
    }
    /// never blocks: the report polls (ShellController.finishSelfTest) until this is no longer "pending"
    func selfTestInfo() -> [String: Any] { stLock.lock(); defer { stLock.unlock() }; return stInfo }
    var selfTestPending: Bool { stLock.lock(); defer { stLock.unlock() }; return (stInfo["smoke"] as? String) == "pending" && built }

    private static func sha256(_ url: URL) -> String {
        guard let h = FileHandle(forReadingAtPath: url.path) else { return "" }
        defer { try? h.close() }
        var ctx = SHA256Ctx()
        while true {
            let d = h.readData(ofLength: 8 << 20)
            if d.isEmpty { break }
            ctx.update(d)
        }
        return ctx.finish()
    }
}

import CryptoKit
/// carries the progress closure through the C callback's context pointer
private final class MsProgressBox { let f: (Int, Int) -> Void; init(_ f: @escaping (Int, Int) -> Void) { self.f = f } }
private struct SHA256Ctx {
    var h = SHA256()
    mutating func update(_ d: Data) { h.update(data: d) }
    mutating func finish() -> String { h.finalize().map { String(format: "%02x", $0) }.joined() }
}
