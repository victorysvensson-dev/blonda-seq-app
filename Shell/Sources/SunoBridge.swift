import Foundation
import AuthenticationServices
import CryptoKit
import Security
import UIKit
import SafariServices
import WebKit
import AVFoundation

/// Suno (and, if the user wants, Claude) for the Suno module, on the user's OWN accounts.
/// - Suno: the app signs in to the user's suno.com account through Suno's own sign-in page (Suno's MCP server,
///   https://api.suno.com/mcp, with OAuth 2.1 + PKCE; the app registers itself as a client the first time). The sounds use
///   the user's own Suno credits and land in their own Suno library. No key of BLONDA's is involved.
/// - Claude (optional): the user's own API key from the Claude Console, kept in the Keychain; it only turns what the user
///   typed into a better description for Suno.
/// Tokens and the key stay in the Keychain on the device; nothing goes through a BLONDA server.
/// The page talks to it with {t:'suno', op, id, …}; every answer comes back as __blonda.sunoDone(id, ok, payload).
final class SunoBridge: NSObject, ASWebAuthenticationPresentationContextProviding {
    static let mcpURL = URL(string: "https://api.suno.com/mcp")!
    static let scheme = "se.blonda.seq3"
    /// (v372) Suno only takes https return addresses ("invalid_redirect_uri" for se.blonda.seq3:). Suno sends the answer to
    /// this page on blonda.studio (blonda-studio repo, public/seq3/suno-callback.html), which hands it straight to the app
    /// as se.blonda.seq3:/oauth/suno?code=… – the sign-in sheet catches that address. The page keeps nothing.
    static let redirect = "https://blonda.studio/seq3/suno-callback.html"
    /// BLONDA's client metadata document (blonda-studio repo, public/seq3/suno-client.json)
    static let cimdURL = "https://blonda.studio/seq3/suno-client.json"

    private let reply: (Int, Bool, Any) -> Void
    private let anchor: () -> UIWindow?
    /// (v366) each step of the sign-in shows in the card, so a wait is never silent
    var step: (String) -> Void = { _ in }
    /// (v369) what Suno answered at each step of the last sign-in, shown in the card after it (nothing secret in it)
    private var trace: [String] = []
    private func note(_ t: String) { trace.append(t); NSLog("SEQ3 suno: %@", t) }
    private var authSession: ASWebAuthenticationSession?
    private var sessionId: String?
    private var protocolVersion = "2025-06-18"
    private var rpcId = 1
    private let http: URLSession = {
        let c = URLSessionConfiguration.ephemeral
        c.timeoutIntervalForRequest = 90
        c.timeoutIntervalForResource = 300
        return URLSession(configuration: c)
    }()
    /// (v434) Claude answers without streaming: a long, thought-through answer sends nothing for minutes, so it gets its own
    /// session that waits up to 5 minutes (the 90 s silence limit above cut such answers off).
    private let slow: URLSession = {
        let c = URLSessionConfiguration.ephemeral
        c.timeoutIntervalForRequest = 300
        c.timeoutIntervalForResource = 330
        return URLSession(configuration: c)
    }()

    init(reply: @escaping (Int, Bool, Any) -> Void, anchor: @escaping () -> UIWindow?) {
        self.reply = reply
        self.anchor = anchor
    }

    func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor {
        anchor() ?? ASPresentationAnchor()
    }

    // MARK: - page → app

    func handle(_ b: [String: Any]) {
        let id = (b["id"] as? NSNumber)?.intValue ?? 0
        let op = b["op"] as? String ?? ""
        Task { @MainActor in
            do {
                switch op {
                case "status":
                    self.reply(id, true, ["suno": Store.token != nil, "claude": Store.claudeKey != nil])
                case "login":
                    do { try await self.login() } catch { Store.client = nil; throw error }   // (v368) a failed sign-in registers anew next time
                    self.reply(id, true, ["suno": true])
                case "trace":
                    self.reply(id, true, self.trace)
                case "logout":
                    Store.token = nil; Store.client = nil; self.sessionId = nil
                    self.reply(id, true, ["suno": false])
                case "call":
                    let tool = b["tool"] as? String ?? ""
                    let args = b["args"] as? [String: Any] ?? [:]
                    let r = try await self.callTool(tool, args)
                    self.reply(id, true, r)
                case "stream":
                    guard let cid = b["clip"] as? String, cid.range(of: "^[0-9a-fA-F-]{36}$", options: .regularExpression) != nil else { throw Fail("bad clip id") }
                    self.reply(id, true, try await self.stream(cid))
                case "open":
                    /* (v376) listening before get: Suno answers 403 to the app's stream. The sound's page opens in the
                       Suno app if it is installed (universal link), else in Safari, where the user is signed in to Suno and
                       hears the whole sound. (v375 used a sheet in the app; it has no Suno sign-in, so Suno played only a
                       short preview.) */
                    guard let cid = b["clip"] as? String, cid.range(of: "^[0-9a-fA-F-]{36}$", options: .regularExpression) != nil,
                          let u = URL(string: "https://suno.com/song/\(cid)") else { throw Fail("bad clip id") }
                    /* (v429) the sound's page opens in SEQ.3's own Suno window (SunoWindow below): a popup over the app, signed
                       in to Suno once (the sign-in is kept), where the whole sound plays. "Suno app" in its top bar still opens
                       the Suno app or Safari. */
                    let name = (b["name"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
                    if (b["ext"] as? Bool) == true { await MainActor.run { UIApplication.shared.open(u) } }
                    else { await MainActor.run { SunoWindow.shared.show(u, title: name, in: self.anchor()) } }
                    self.reply(id, true, ["open": true])
                case "upload":   // (v431) a sound from the library goes to the user's Suno library: the wav is PUT to Suno's one-time upload link
                    guard let s = b["url"] as? String, let u = URL(string: s), u.scheme == "https", let b64 = b["data"] as? String, let d = Data(base64Encoded: b64) else { throw Fail("bad upload") }
                    var req = URLRequest(url: u, timeoutInterval: 120); req.httpMethod = "PUT"; req.setValue(b["type"] as? String ?? "audio/wav", forHTTPHeaderField: "Content-Type")
                    let (_, r) = try await self.http.upload(for: req, from: d)
                    let code = (r as? HTTPURLResponse)?.statusCode ?? 0
                    guard (200..<300).contains(code) else { throw Fail("the upload to Suno failed (\(code))") }
                    self.reply(id, true, ["ok": true, "bytes": d.count])
                case "fetch":
                    guard let s = b["url"] as? String, let u = URL(string: s), u.scheme == "https" else { throw Fail("bad url") }
                    self.reply(id, true, try await self.fetch(u, name: b["name"] as? String ?? "suno"))
                case "claude-key":
                    let k = (b["key"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
                    Store.claudeKey = k.isEmpty ? nil : k
                    self.reply(id, true, ["claude": Store.claudeKey != nil])
                case "claude":
                    self.reply(id, true, try await self.claude(system: b["system"] as? String ?? "", prompt: b["prompt"] as? String ?? ""))
                case "claude-msg":
                    self.reply(id, true, try await self.claudeMsg(b["body"] as? [String: Any] ?? [:]))
                default:
                    throw Fail("unknown op \(op)")
                }
            } catch {
                let msg = (error as? Fail)?.msg ?? error.localizedDescription
                NSLog("SEQ3 suno: %@ failed: %@", op, msg)
                self.reply(id, false, msg)
            }
        }
    }

    struct Fail: Error { let msg: String; init(_ m: String) { msg = m } }

    // MARK: - sign in (OAuth 2.1, PKCE, the resource is Suno's MCP server)

    private struct AuthServer { let authorize: URL; let token: URL; let register: URL?; let cimd: Bool; let scopes: [String] }

    @MainActor
    private func login() async throws {
        trace = []
        let (resourceMeta, wwwScope) = try await discoverResource()
        guard let asList = resourceMeta["authorization_servers"] as? [String], let asStr = asList.first, let asURL = URL(string: asStr) else {
            throw Fail("Suno did not say where to sign in")
        }
        step("reading Suno's sign-in server…")
        let asv = try await discoverAuthServer(asURL)
        var scopes = (resourceMeta["scopes_supported"] as? [String]) ?? asv.scopes
        if let w = wwwScope, !w.isEmpty { scopes = w.split(separator: " ").map(String.init) }
        let clientId = try await client(asv)
        step("opening the Suno sign-in page…")

        // PKCE
        var raw = [UInt8](repeating: 0, count: 32)
        _ = SecRandomCopyBytes(kSecRandomDefault, raw.count, &raw)
        let verifier = Data(raw).b64url
        let challenge = Data(SHA256.hash(data: Data(verifier.utf8))).b64url
        let state = UUID().uuidString

        var q = URLComponents(url: asv.authorize, resolvingAgainstBaseURL: false)!
        var items = q.queryItems ?? []
        items += [
            URLQueryItem(name: "response_type", value: "code"),
            URLQueryItem(name: "client_id", value: clientId),
            URLQueryItem(name: "redirect_uri", value: Self.redirect),
            URLQueryItem(name: "code_challenge", value: challenge),
            URLQueryItem(name: "code_challenge_method", value: "S256"),
            URLQueryItem(name: "state", value: state),
            URLQueryItem(name: "resource", value: Self.mcpURL.absoluteString),
        ]
        if !scopes.isEmpty { items.append(URLQueryItem(name: "scope", value: scopes.joined(separator: " "))) }
        q.queryItems = items
        guard let authURL = q.url else { throw Fail("bad sign-in address") }
        note("sign-in page \(asv.authorize.absoluteString) · client \(clientId.prefix(48)) · scope \(scopes.joined(separator: " "))")

        let cb: URL = try await withCheckedThrowingContinuation { cont in
            let s = ASWebAuthenticationSession(url: authURL, callbackURLScheme: Self.scheme) { url, err in
                if let url = url { cont.resume(returning: url) }
                else if let e = err as? ASWebAuthenticationSessionError, e.code == .canceledLogin { cont.resume(throwing: Fail("cancelled")) }
                else { cont.resume(throwing: Fail(err?.localizedDescription ?? "sign-in failed")) }
            }
            s.presentationContextProvider = self
            s.prefersEphemeralWebBrowserSession = false
            self.authSession = s
            if !s.start() { cont.resume(throwing: Fail("could not open the sign-in page")) }
        }
        authSession = nil
        let cq = URLComponents(url: cb, resolvingAgainstBaseURL: false)?.queryItems ?? []
        if let e = cq.first(where: { $0.name == "error" })?.value {
            throw Fail("Suno said: " + (cq.first(where: { $0.name == "error_description" })?.value ?? e))
        }
        guard cq.first(where: { $0.name == "state" })?.value == state, let code = cq.first(where: { $0.name == "code" })?.value else {
            throw Fail("the sign-in answer did not match")
        }
        step("finishing the sign-in…")
        let tok = try await tokenRequest(asv.token, [
            "grant_type": "authorization_code", "code": code, "redirect_uri": Self.redirect,
            "client_id": clientId, "code_verifier": verifier, "resource": Self.mcpURL.absoluteString,
        ])
        Store.token = Token(json: tok, endpoint: asv.token, clientId: clientId, old: nil)
        sessionId = nil
    }

    /// Where Suno's MCP server says to sign in: its 401 names the metadata (RFC 9728), or the well-known addresses.
    private func discoverResource() async throws -> ([String: Any], String?) {
        await MainActor.run { self.step("finding Suno's sign-in…") }
        for s in ["https://api.suno.com/.well-known/oauth-protected-resource/mcp", "https://api.suno.com/.well-known/oauth-protected-resource"] {
            guard let u = URL(string: s) else { continue }
            do {
                let j = try await getJSON(u)
                note("resource \(u.path) → ok · servers \((j["authorization_servers"] as? [String])?.joined(separator: ",") ?? "none") · scopes \((j["scopes_supported"] as? [String])?.joined(separator: " ") ?? "-")")
                if j["authorization_servers"] != nil { return (j, nil) }
            } catch { note("resource \(u.path) → \((error as? Fail)?.msg ?? error.localizedDescription)") }
        }
        await MainActor.run { self.step("asking Suno's server where to sign in…") }
        var candidates: [URL] = []
        var scope: String?
        var req = URLRequest(url: Self.mcpURL, timeoutInterval: 15)
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.setValue("application/json, text/event-stream", forHTTPHeaderField: "Accept")
        let probe: [String: Any] = ["jsonrpc": "2.0", "id": 0, "method": "initialize", "params": initParams]
        req.httpBody = try JSONSerialization.data(withJSONObject: probe)
        if let res = try? await send(req, 15) {
            let h = (res.1 as? HTTPURLResponse)?.value(forHTTPHeaderField: "WWW-Authenticate") ?? ""
            note("mcp probe → \((res.1 as? HTTPURLResponse)?.statusCode ?? 0) \(h)")
            if let m = Self.param(h, "resource_metadata"), let u = URL(string: m) { candidates.append(u) }
            scope = Self.param(h, "scope")
        }
        for u in candidates {
            if let j = try? await getJSON(u), j["authorization_servers"] != nil { return (j, scope) }
        }
        // no metadata: the MCP server itself is the sign-in server (older MCP servers work this way)
        if scope != nil || !candidates.isEmpty { return (["authorization_servers": ["https://api.suno.com"]], scope) }
        throw Fail("Suno's server did not answer (\(Self.mcpURL.host ?? "")) – check the internet connection")
    }

    private func discoverAuthServer(_ issuer: URL) async throws -> AuthServer {
        let host = "\(issuer.scheme ?? "https")://\(issuer.host ?? "")\(issuer.port.map { ":\($0)" } ?? "")"
        let path = issuer.path == "/" ? "" : issuer.path
        let urls = [
            "\(host)/.well-known/oauth-authorization-server\(path)",
            "\(host)/.well-known/openid-configuration\(path)",
            "\(host)\(path)/.well-known/openid-configuration",
        ].compactMap(URL.init(string:))
        for u in urls {
            let jj: [String: Any]
            do { jj = try await getJSON(u) } catch { note("auth \(u.absoluteString) → \((error as? Fail)?.msg ?? error.localizedDescription)"); continue }
            note("auth \(u.absoluteString) → authorize \(jj["authorization_endpoint"] as? String ?? "-") · token \(jj["token_endpoint"] as? String ?? "-") · register \(jj["registration_endpoint"] as? String ?? "-") · cimd \(jj["client_id_metadata_document_supported"].map { "\($0)" } ?? "-") · auth methods \((jj["token_endpoint_auth_methods_supported"] as? [String])?.joined(separator: ",") ?? "-")")
            let j = jj
            guard let a = (j["authorization_endpoint"] as? String).flatMap(URL.init(string:)),
                  let t = (j["token_endpoint"] as? String).flatMap(URL.init(string:)) else { continue }
            return AuthServer(authorize: a, token: t, register: (j["registration_endpoint"] as? String).flatMap(URL.init(string:)),
                              cimd: (j["client_id_metadata_document_supported"] as? Bool) ?? false,
                              scopes: (j["scopes_supported"] as? [String]) ?? [])
        }
        // no metadata at all: the default addresses on the sign-in host (MCP's fallback)
        note("auth: no metadata, using \(host)/authorize")
        if let a = URL(string: host + "/authorize"), let t = URL(string: host + "/token") {
            return AuthServer(authorize: a, token: t, register: URL(string: host + "/register"), cimd: false, scopes: [])
        }
        throw Fail("could not read Suno's sign-in server")
    }

    /// The app's client id: registered once with Suno (dynamic client registration) and kept; or, where Suno takes
    /// client metadata documents and has no registration, BLONDA's published document.
    private func client(_ asv: AuthServer) async throws -> String {
        /* (v371) registration first: Suno said "Invalid client ID" to BLONDA's id document. The document stays the
           fallback; the log says whether this device can read it. */
        if asv.cimd, let u = URL(string: Self.cimdURL) {
            var r = URLRequest(url: u, timeoutInterval: 10)
            r.setValue("application/json", forHTTPHeaderField: "Accept")
            if let res = try? await send(r, 10) {
                let d = res.0, h = res.1 as? HTTPURLResponse
                note("id document → \(h?.statusCode ?? 0) \(h?.value(forHTTPHeaderField: "Content-Type") ?? "") \(h?.url?.absoluteString ?? "") \(String(decoding: d.prefix(160), as: UTF8.self))")
            } else { note("id document → no answer") }
        }
        if let c = Store.client, c.endpoint == asv.token.absoluteString { note("client: kept \(c.id.prefix(10))…"); return c.id }
        if let reg = asv.register {
            await MainActor.run { self.step("registering SEQ.3 with Suno (\(reg.host ?? "?"))…") }
            let full: [String: Any] = [
                "client_name": "BLONDA SEQ.3", "redirect_uris": [Self.redirect],
                "grant_types": ["authorization_code", "refresh_token"], "response_types": ["code"],
                "token_endpoint_auth_method": "none", "application_type": "web",
                "client_uri": "https://blonda.studio",
            ]
            let plain: [String: Any] = [
                "client_name": "BLONDA SEQ.3", "redirect_uris": [Self.redirect],
                "grant_types": ["authorization_code", "refresh_token"], "response_types": ["code"],
                "token_endpoint_auth_method": "none",
            ]
            var last = "no answer"
            for meta in [full, plain] {
                var req = URLRequest(url: reg, timeoutInterval: 20)
                req.httpMethod = "POST"
                req.setValue("application/json", forHTTPHeaderField: "Content-Type")
                req.setValue("application/json", forHTTPHeaderField: "Accept")
                req.httpBody = try JSONSerialization.data(withJSONObject: meta)
                do {
                    let (d, r) = try await send(req, 20)
                    let code = (r as? HTTPURLResponse)?.statusCode ?? 0
                    note("register \(reg.absoluteString) → \(code) \(String(decoding: d.prefix(400), as: UTF8.self))")
                    if (200..<300).contains(code), let j = try? JSONSerialization.jsonObject(with: d) as? [String: Any], let id = j["client_id"] as? String {
                        Store.client = ClientReg(id: id, endpoint: asv.token.absoluteString)
                        return id
                    }
                    last = "\(code) " + String(decoding: d.prefix(300), as: UTF8.self)
                } catch {
                    last = (error as? Fail)?.msg ?? error.localizedDescription
                    note("register → \(last)")
                }
                await MainActor.run { self.step("registering again, the simple way…") }
            }
            if asv.cimd { note("client: id document \(Self.cimdURL)"); return Self.cimdURL }
            throw Fail("Suno did not accept the app at \(reg.absoluteString): \(last)")
        }
        if asv.cimd { note("client: id document \(Self.cimdURL)"); return Self.cimdURL }
        throw Fail("Suno has no way for the app to register")
    }

    private func tokenRequest(_ url: URL, _ form: [String: String]) async throws -> [String: Any] {
        var req = URLRequest(url: url, timeoutInterval: 20)
        req.httpMethod = "POST"
        req.setValue("application/x-www-form-urlencoded", forHTTPHeaderField: "Content-Type")
        req.setValue("application/json", forHTTPHeaderField: "Accept")
        req.httpBody = form.map { "\($0.key)=\($0.value.formEscaped)" }.joined(separator: "&").data(using: .utf8)
        let (d, r) = try await send(req, 25)
        let code = (r as? HTTPURLResponse)?.statusCode ?? 0
        guard (200..<300).contains(code), let j = try? JSONSerialization.jsonObject(with: d) as? [String: Any], j["access_token"] is String else {
            throw Fail("sign-in token refused (\(code)): " + String(decoding: d.prefix(300), as: UTF8.self))
        }
        return j
    }

    private func accessToken(force: Bool = false) async throws -> String {
        guard let t = Store.token else { throw Fail("not signed in to Suno") }
        if !force, t.expires > Date().addingTimeInterval(60) { return t.access }
        guard let rt = t.refresh, let ep = URL(string: t.endpoint) else { Store.token = nil; throw Fail("not signed in to Suno") }
        do {
            let j = try await tokenRequest(ep, ["grant_type": "refresh_token", "refresh_token": rt, "client_id": t.clientId, "resource": Self.mcpURL.absoluteString])
            let n = Token(json: j, endpoint: t.endpoint, clientId: t.clientId, old: t)
            Store.token = n
            return n.access
        } catch {
            Store.token = nil
            throw Fail("the Suno sign-in has run out – sign in again")
        }
    }

    // MARK: - MCP (streamable HTTP, JSON-RPC)

    private var initParams: [String: Any] {
        ["protocolVersion": protocolVersion, "capabilities": [String: Any](),
         "clientInfo": ["name": "BLONDA SEQ.3", "version": Bundle.main.infoDictionary?["CFBundleVersion"] as? String ?? "?"]]
    }

    private func rpc(_ method: String, _ params: [String: Any]?, notify: Bool = false, retried: Bool = false) async throws -> [String: Any] {
        let token = try await accessToken()
        var req = URLRequest(url: Self.mcpURL)
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.setValue("application/json, text/event-stream", forHTTPHeaderField: "Accept")
        req.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        if let s = sessionId { req.setValue(s, forHTTPHeaderField: "Mcp-Session-Id") }
        if method != "initialize" { req.setValue(protocolVersion, forHTTPHeaderField: "MCP-Protocol-Version") }
        var body: [String: Any] = ["jsonrpc": "2.0", "method": method]
        let myId = rpcId; rpcId += 1
        if !notify { body["id"] = myId }
        if let p = params { body["params"] = p }
        req.httpBody = try JSONSerialization.data(withJSONObject: body)
        let (d, r) = try await send(req, 120)
        let h = r as? HTTPURLResponse
        let code = h?.statusCode ?? 0
        if code == 401 && !retried {
            _ = try await accessToken(force: true)
            return try await rpc(method, params, notify: notify, retried: true)
        }
        if code == 404 && sessionId != nil && method != "initialize" && !retried {   // the session ended: start a new one
            sessionId = nil
            try await initialize()
            return try await rpc(method, params, notify: notify, retried: true)
        }
        if let s = h?.value(forHTTPHeaderField: "Mcp-Session-Id") { sessionId = s }
        if notify { return [:] }
        guard (200..<300).contains(code) else { throw Fail("Suno answered \(code): " + String(decoding: d.prefix(300), as: UTF8.self)) }
        let ct = h?.value(forHTTPHeaderField: "Content-Type") ?? ""
        var msg: [String: Any]?
        if ct.contains("text/event-stream") {
            for line in String(decoding: d, as: UTF8.self).components(separatedBy: "\n") where line.hasPrefix("data:") {
                let js = line.dropFirst(5).trimmingCharacters(in: .whitespaces)
                if let o = try? JSONSerialization.jsonObject(with: Data(js.utf8)) as? [String: Any], (o["id"] as? NSNumber)?.intValue == myId { msg = o }
            }
        } else {
            msg = try? JSONSerialization.jsonObject(with: d) as? [String: Any]
        }
        guard let m = msg else { throw Fail("Suno's answer could not be read") }
        if let e = m["error"] as? [String: Any] { throw Fail(e["message"] as? String ?? "Suno error") }
        return m["result"] as? [String: Any] ?? [:]
    }

    private func initialize() async throws {
        let r = try await rpc("initialize", initParams)
        if let v = r["protocolVersion"] as? String { protocolVersion = v }
        _ = try await rpc("notifications/initialized", nil, notify: true)
    }

    /// Calls one of Suno's tools; gives back its structured result (or the text, read as JSON where it is JSON).
    private func callTool(_ name: String, _ args: [String: Any]) async throws -> Any {
        if sessionId == nil { try await initialize() }
        let r = try await rpc("tools/call", ["name": name, "arguments": args])
        let texts = (r["content"] as? [[String: Any]])?.compactMap { $0["text"] as? String } ?? []
        let text = texts.joined(separator: "\n")
        if (r["isError"] as? Bool) == true { throw Fail(text.isEmpty ? "Suno could not do it" : String(text.prefix(400))) }
        if let s = r["structuredContent"] { return s }
        /* (v373) each text part on its own: Suno's answer can be JSON plus a line of text, which as one string is not JSON */
        for t in texts {
            if let o = try? JSONSerialization.jsonObject(with: Data(t.utf8)), o is [String: Any] || o is [Any] { return o }
        }
        return text
    }

    /// Downloads a finished sound into the import folder; the page reads it as blonda://seq3/__import/suno/…
    private func fetch(_ url: URL, name: String) async throws -> [String: Any] {
        var req = URLRequest(url: url)
        if url.host == Self.mcpURL.host, let t = try? await accessToken() { req.setValue("Bearer \(t)", forHTTPHeaderField: "Authorization") }
        let (tmp, r) = try await http.download(for: req)
        let code = (r as? HTTPURLResponse)?.statusCode ?? 0
        guard (200..<300).contains(code) else { throw Fail("the sound could not be downloaded (\(code))") }
        let mime = (r as? HTTPURLResponse)?.value(forHTTPHeaderField: "Content-Type") ?? ""
        var ext = url.pathExtension.lowercased()
        if !["wav", "mp3", "m4a", "aif", "aiff", "flac", "ogg", "mid", "midi"].contains(ext) { ext = mime.contains("midi") ? "mid" : mime.contains("wav") ? "wav" : "mp3" }   // (v430) a .mid from Suno's transcription too
        let dir = BundleScheme.importRoot.appendingPathComponent("suno", isDirectory: true)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        let file = "\(UUID().uuidString.prefix(8)).\(ext)"
        let dst = dir.appendingPathComponent(file)
        try? FileManager.default.removeItem(at: dst)
        try FileManager.default.moveItem(at: tmp, to: dst)
        return ["u": "__import/suno/\(file)", "name": name, "type": BundleScheme.mime(ext)]
    }

    /// (v374) listening before get: the clip's stream, as suno.com plays it (no download credit). It goes to a preview file
    /// that is replaced by the next one; it is never put in the library.
    private func stream(_ clip: String) async throws -> [String: Any] {
        guard let u = URL(string: "https://api.suno.com/v0/audio/\(clip)/stream") else { throw Fail("bad clip id") }
        var req = URLRequest(url: u, timeoutInterval: 30)
        req.setValue("Bearer \(try await accessToken())", forHTTPHeaderField: "Authorization")
        let (tmp, r) = try await http.download(for: req)
        let h = r as? HTTPURLResponse, code = h?.statusCode ?? 0
        note("stream \(clip.prefix(8)) → \(code) \(h?.value(forHTTPHeaderField: "Content-Type") ?? "")")
        guard (200..<300).contains(code) else {
            /* (v421) Suno's refusals carry a reason (no_permission, plan_required …): show it, so we know why */
            var why = ""
            if let d = try? Data(contentsOf: tmp), d.count < 20000, let j = try? JSONSerialization.jsonObject(with: d) as? [String: Any] {
                why = [j["reason"], j["code"], j["error"], j["message"], j["detail"]].compactMap { $0 as? String }.joined(separator: " · ") }
            note("stream refused \(code) \(why)")
            throw Fail("Suno did not let the app play it (\(code)\(why.isEmpty ? "" : " · " + why))") }
        let mime = h?.value(forHTTPHeaderField: "Content-Type") ?? ""
        let ext = mime.contains("wav") ? "wav" : mime.contains("mp4") || mime.contains("m4a") ? "m4a" : "mp3"
        let dir = BundleScheme.importRoot.appendingPathComponent("suno-listen", isDirectory: true)
        try? FileManager.default.removeItem(at: dir)
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        let dst = dir.appendingPathComponent("\(clip.prefix(8)).\(ext)")
        try FileManager.default.moveItem(at: tmp, to: dst)
        return ["u": "__import/suno-listen/\(dst.lastPathComponent)", "type": BundleScheme.mime(ext)]
    }

    // MARK: - Claude (optional, the user's own key)

    private func claude(system: String, prompt: String) async throws -> String {
        guard let key = Store.claudeKey else { throw Fail("no Claude key") }
        var req = URLRequest(url: URL(string: "https://api.anthropic.com/v1/messages")!)
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.setValue(key, forHTTPHeaderField: "x-api-key")
        req.setValue("2023-06-01", forHTTPHeaderField: "anthropic-version")
        let body: [String: Any] = [
            "model": "claude-haiku-5-5", "max_tokens": 400, "system": system,
            "messages": [["role": "user", "content": prompt]],
        ]
        req.httpBody = try JSONSerialization.data(withJSONObject: body)
        let (d, r) = try await send(req, 60)
        let code = (r as? HTTPURLResponse)?.statusCode ?? 0
        let j = (try? JSONSerialization.jsonObject(with: d) as? [String: Any]) ?? [:]
        guard (200..<300).contains(code) else {
            let m = ((j["error"] as? [String: Any])?["message"] as? String) ?? "status \(code)"
            throw Fail(code == 401 ? "the Claude key was not accepted" : "Claude: " + m)
        }
        return (j["content"] as? [[String: Any]])?.compactMap { $0["text"] as? String }.joined() ?? ""
    }

    /// (v429) SEQ.3's assistant: the page builds the whole Messages request (system with the music guide, the project, the
    /// tools it may use) and gets Claude's answer back as it is. The key never leaves the Keychain; only Claude models are
    /// allowed and the answer length is capped, so a page can not run up a big bill by mistake.
    private func claudeMsg(_ body0: [String: Any]) async throws -> [String: Any] {
        guard let key = Store.claudeKey else { throw Fail("no Claude key") }
        var body = body0
        let ok = ["claude-sonnet-5-5", "claude-haiku-5-5", "claude-opus-5-5"]
        if !ok.contains(body["model"] as? String ?? "") { body["model"] = "claude-sonnet-5-5" }
        body["max_tokens"] = min(max((body["max_tokens"] as? Int) ?? 1500, 64), 16000)   // (v434) room for thinking + notes on several tracks
        body.removeValue(forKey: "stream")
        var req = URLRequest(url: URL(string: "https://api.anthropic.com/v1/messages")!)
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.setValue(key, forHTTPHeaderField: "x-api-key")
        req.setValue("2023-06-01", forHTTPHeaderField: "anthropic-version")
        req.httpBody = try JSONSerialization.data(withJSONObject: body)
        let (d, r) = try await send(req, 300, on: slow)
        let code = (r as? HTTPURLResponse)?.statusCode ?? 0
        let j = (try? JSONSerialization.jsonObject(with: d) as? [String: Any]) ?? [:]
        guard (200..<300).contains(code) else {
            let m = ((j["error"] as? [String: Any])?["message"] as? String) ?? "status \(code)"
            throw Fail(code == 401 ? "the Claude key was not accepted" : code == 429 ? "Claude is busy or the account's limit is reached – try again in a moment" : "Claude: " + m)
        }
        return j
    }

    // MARK: - helpers

    /// (v367) a hard limit on every request: URLSession's own timeout only counts silence, and a sign-in step stood
    /// still for minutes. The request is cancelled and the error names the address that did not answer.
    private func send(_ req: URLRequest, _ seconds: Double = 25, on session: URLSession? = nil) async throws -> (Data, URLResponse) {
        let host = req.url?.host ?? "?"
        let ses = session ?? http
        return try await withThrowingTaskGroup(of: (Data, URLResponse).self) { g in
            g.addTask { try await ses.data(for: req) }
            g.addTask {
                try await Task.sleep(nanoseconds: UInt64(seconds * 1_000_000_000))
                throw Fail("\(host) did not answer in \(Int(seconds)) s")
            }
            defer { g.cancelAll() }
            guard let r = try await g.next() else { throw Fail("\(host) did not answer") }
            return r
        }
    }

    private func getJSON(_ u: URL) async throws -> [String: Any] {
        var req = URLRequest(url: u, timeoutInterval: 15)
        req.setValue("application/json", forHTTPHeaderField: "Accept")
        let (d, r) = try await send(req, 15)
        guard (r as? HTTPURLResponse)?.statusCode == 200, let j = try JSONSerialization.jsonObject(with: d) as? [String: Any] else { throw Fail("no json") }
        return j
    }

    /// A parameter from a WWW-Authenticate header: key="value" or key=value.
    static func param(_ h: String, _ key: String) -> String? {
        guard let r = h.range(of: key + "=") else { return nil }
        var rest = h[r.upperBound...]
        if rest.hasPrefix("\"") {
            rest = rest.dropFirst()
            return rest.firstIndex(of: "\"").map { String(rest[..<$0]) }
        }
        return String(rest.prefix { $0 != "," && $0 != " " })
    }

    // MARK: - Keychain

    struct Token: Codable {
        var access: String; var refresh: String?; var expires: Date; var endpoint: String; var clientId: String
        init(json j: [String: Any], endpoint: URL, clientId: String, old: Token?) {
            self.init(json: j, endpoint: endpoint.absoluteString, clientId: clientId, old: old)
        }
        init(json j: [String: Any], endpoint: String, clientId: String, old: Token?) {
            access = j["access_token"] as? String ?? ""
            refresh = (j["refresh_token"] as? String) ?? old?.refresh
            expires = Date().addingTimeInterval((j["expires_in"] as? NSNumber)?.doubleValue ?? 3600)
            self.endpoint = endpoint
            self.clientId = clientId
        }
    }
    struct ClientReg: Codable { var id: String; var endpoint: String }

    enum Store {
        static var token: Token? {
            get { read("suno-token").flatMap { try? JSONDecoder().decode(Token.self, from: $0) } }
            set { write("suno-token", newValue.flatMap { try? JSONEncoder().encode($0) }) }
        }
        static var client: ClientReg? {
            get { read("suno-client").flatMap { try? JSONDecoder().decode(ClientReg.self, from: $0) } }
            set { write("suno-client", newValue.flatMap { try? JSONEncoder().encode($0) }) }
        }
        static var claudeKey: String? {
            get { read("claude-key").map { String(decoding: $0, as: UTF8.self) } }
            set { write("claude-key", newValue.map { Data($0.utf8) }) }
        }
        private static let service = "se.blonda.seq3.cloud"
        private static func read(_ account: String) -> Data? {
            let q: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: service,
                                    kSecAttrAccount as String: account, kSecReturnData as String: true, kSecMatchLimit as String: kSecMatchLimitOne]
            var out: CFTypeRef?
            return SecItemCopyMatching(q as CFDictionary, &out) == errSecSuccess ? out as? Data : nil
        }
        private static func write(_ account: String, _ data: Data?) {
            let q: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: service, kSecAttrAccount as String: account]
            SecItemDelete(q as CFDictionary)
            guard let d = data else { return }
            var a = q
            a[kSecValueData as String] = d
            a[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
            SecItemAdd(a as CFDictionary, nil)
        }
    }
}

private extension Data {
    var b64url: String {
        base64EncodedString().replacingOccurrences(of: "+", with: "-").replacingOccurrences(of: "/", with: "_").replacingOccurrences(of: "=", with: "")
    }
}

private extension String {
    var formEscaped: String {
        var cs = CharacterSet.alphanumerics
        cs.insert(charactersIn: "-._~")
        return addingPercentEncoding(withAllowedCharacters: cs) ?? self
    }
}


/// (v429) SEQ.3's own Suno window: a popup over the app with suno.com in it, so a made sound can be heard whole before "get"
/// without the Suno app or Safari. The user signs in to Suno in it once; the sign-in is kept in the app's own web storage
/// (WKWebsiteDataStore.default()). Suno plays the sound on its own page; nothing is recorded or saved by SEQ.3. Closing it
/// stops the sound. Sign-in windows Suno opens (Apple, Discord …) open on top of it and close themselves.
@MainActor
final class SunoWindow: NSObject, WKNavigationDelegate, WKUIDelegate {
    static let shared = SunoWindow()
    private var dim: UIView?
    private var card: UIView?
    private var body: UIView?
    private var web: WKWebView?
    private var child: WKWebView?
    private let titleL = UILabel()
    private var url: URL?

    func show(_ u: URL, title: String, in win: UIWindow?) {
        guard let host = win?.rootViewController?.view ?? win else { return }
        url = u
        if dim == nil { build() }
        guard let dim = dim else { return }
        if dim.superview !== host {
            dim.removeFromSuperview(); host.addSubview(dim)
            NSLayoutConstraint.activate([dim.leadingAnchor.constraint(equalTo: host.leadingAnchor), dim.trailingAnchor.constraint(equalTo: host.trailingAnchor),
                                         dim.topAnchor.constraint(equalTo: host.topAnchor), dim.bottomAnchor.constraint(equalTo: host.bottomAnchor)])
        }
        titleL.text = title.isEmpty ? "suno" : "suno · " + title.lowercased()
        host.bringSubviewToFront(dim)
        Audio.mix(true); watch(true)   // (v436) SEQ.3's sound and Suno's no longer interrupt each other
        web?.load(URLRequest(url: u))
        dim.isHidden = false; dim.alpha = 0; card?.transform = CGAffineTransform(scaleX: 0.96, y: 0.96)
        UIView.animate(withDuration: 0.2) { dim.alpha = 1; self.card?.transform = .identity }
    }

    @objc func close() {
        watch(false); Audio.mix(false)
        child?.removeFromSuperview(); child = nil
        web?.pauseAllMediaPlayback(completionHandler: nil)
        web?.loadHTMLString("<html><body style='background:#1D1E21'></body></html>", baseURL: nil)
        UIView.animate(withDuration: 0.15, animations: { self.dim?.alpha = 0 }) { _ in self.dim?.isHidden = true }
    }

    @objc func openApp() { if let u = url { UIApplication.shared.open(u) } }
    @objc func reload() { if let u = url { child?.removeFromSuperview(); child = nil; web?.load(URLRequest(url: u)) } }

    /// (v436) what happens to the sound while the window is open goes to the app's error log (hold the version number):
    /// audio-session interruptions and route changes, and the Suno page's own pause / stall / error with the reason it can see.
    private var obs: [NSObjectProtocol] = []
    private func watch(_ on: Bool) {
        obs.forEach { NotificationCenter.default.removeObserver($0) }; obs = []
        guard on else { return }
        let nc = NotificationCenter.default
        obs.append(nc.addObserver(forName: AVAudioSession.interruptionNotification, object: nil, queue: .main) { n in
            let t = (n.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt) ?? 9
            SunoWindow.log("audio session interrupted: " + (t == 1 ? "began" : t == 0 ? "ended" : "?"))
        })
        obs.append(nc.addObserver(forName: AVAudioSession.routeChangeNotification, object: nil, queue: .main) { n in
            SunoWindow.log("audio route changed: \((n.userInfo?[AVAudioSessionRouteChangeReasonKey] as? UInt) ?? 0)")
        })
    }
    nonisolated static func log(_ s: String) {
        DispatchQueue.main.async { NotificationCenter.default.post(name: Notification.Name("SEQ3Log"), object: "suno: " + String(s.prefix(200))) }
    }
    private final class DiagProxy: NSObject, WKScriptMessageHandler {
        func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) { SunoWindow.log("page " + String(describing: m.body)) }
    }
    private static let diagJS = """
    (()=>{const p=m=>{try{webkit.messageHandlers.seq3diag.postMessage(String(m))}catch(e){}};
    ['pause','waiting','stalled','error','ended','abort','emptied'].forEach(t=>document.addEventListener(t,e=>{const a=e.target;if(!a||!('currentTime' in a))return;
      p(t+' at '+(+a.currentTime||0).toFixed(1)+'s'+(a.error?' err '+a.error.code:'')+' net '+a.networkState+' ready '+a.readyState+(document.hidden?' hidden':'')+(navigator.audioSession?' session '+navigator.audioSession.state:''))},true));
    if(navigator.audioSession)navigator.audioSession.addEventListener('statechange',()=>p('audioSession '+navigator.audioSession.state));
    document.addEventListener('visibilitychange',()=>p('visibility '+document.visibilityState))})();
    """

    private func build() {
        let ink = UIColor(red: 232/255, green: 230/255, blue: 220/255, alpha: 1), bg = UIColor(red: 29/255, green: 30/255, blue: 33/255, alpha: 1)
        let dim = UIView(); dim.translatesAutoresizingMaskIntoConstraints = false; dim.backgroundColor = UIColor.black.withAlphaComponent(0.55)
        let tap = UITapGestureRecognizer(target: self, action: #selector(dimTap(_:))); tap.cancelsTouchesInView = false; dim.addGestureRecognizer(tap)
        let card = UIView(); card.translatesAutoresizingMaskIntoConstraints = false; card.backgroundColor = bg; card.layer.cornerRadius = 16; card.layer.masksToBounds = true
        card.layer.borderWidth = 1; card.layer.borderColor = ink.withAlphaComponent(0.14).cgColor
        dim.addSubview(card)
        let bar = UIView(); bar.translatesAutoresizingMaskIntoConstraints = false; card.addSubview(bar)
        titleL.translatesAutoresizingMaskIntoConstraints = false; titleL.font = UIFont.monospacedSystemFont(ofSize: 12, weight: .regular); titleL.textColor = ink.withAlphaComponent(0.75)
        titleL.lineBreakMode = .byTruncatingTail
        func btn(_ t: String, _ sel: Selector) -> UIButton {
            let b = UIButton(type: .system); b.translatesAutoresizingMaskIntoConstraints = false; b.setTitle(t, for: .normal); b.setTitleColor(ink.withAlphaComponent(0.8), for: .normal)
            b.titleLabel?.font = UIFont.monospacedSystemFont(ofSize: t == "×" ? 17 : 11, weight: .regular); b.layer.cornerRadius = 7; b.layer.borderWidth = 1
            b.layer.borderColor = ink.withAlphaComponent(0.16).cgColor; b.contentEdgeInsets = UIEdgeInsets(top: 4, left: 10, bottom: 4, right: 10); b.addTarget(self, action: sel, for: .touchUpInside); return b
        }
        let rl = btn("reload", #selector(reload)), ap = btn("suno app", #selector(openApp)), x = btn("×", #selector(close))
        [titleL, rl, ap, x].forEach { bar.addSubview($0) }
        let body = UIView(); body.translatesAutoresizingMaskIntoConstraints = false; body.backgroundColor = bg; card.addSubview(body)
        let cfg = WKWebViewConfiguration(); cfg.websiteDataStore = .default(); cfg.allowsInlineMediaPlayback = true; cfg.mediaTypesRequiringUserActionForPlayback = []
        cfg.userContentController.addUserScript(WKUserScript(source: Self.diagJS, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        cfg.userContentController.add(DiagProxy(), name: "seq3diag")
        let web = WKWebView(frame: .zero, configuration: cfg); web.translatesAutoresizingMaskIntoConstraints = false; web.navigationDelegate = self; web.uiDelegate = self
        web.isOpaque = false; web.backgroundColor = bg; web.allowsBackForwardNavigationGestures = true
        body.addSubview(web)
        let w = card.widthAnchor.constraint(equalToConstant: 620); w.priority = .defaultHigh
        let h = card.heightAnchor.constraint(equalToConstant: 760); h.priority = .defaultHigh
        NSLayoutConstraint.activate([
            card.centerXAnchor.constraint(equalTo: dim.centerXAnchor), card.centerYAnchor.constraint(equalTo: dim.centerYAnchor), w, h,
            card.widthAnchor.constraint(lessThanOrEqualTo: dim.widthAnchor, multiplier: 0.94), card.heightAnchor.constraint(lessThanOrEqualTo: dim.safeAreaLayoutGuide.heightAnchor, multiplier: 0.92),
            bar.topAnchor.constraint(equalTo: card.topAnchor), bar.leadingAnchor.constraint(equalTo: card.leadingAnchor), bar.trailingAnchor.constraint(equalTo: card.trailingAnchor), bar.heightAnchor.constraint(equalToConstant: 48),
            titleL.leadingAnchor.constraint(equalTo: bar.leadingAnchor, constant: 16), titleL.centerYAnchor.constraint(equalTo: bar.centerYAnchor),
            titleL.trailingAnchor.constraint(lessThanOrEqualTo: rl.leadingAnchor, constant: -10),
            x.trailingAnchor.constraint(equalTo: bar.trailingAnchor, constant: -10), x.centerYAnchor.constraint(equalTo: bar.centerYAnchor), x.widthAnchor.constraint(equalToConstant: 34), x.heightAnchor.constraint(equalToConstant: 30),
            ap.trailingAnchor.constraint(equalTo: x.leadingAnchor, constant: -6), ap.centerYAnchor.constraint(equalTo: bar.centerYAnchor), ap.heightAnchor.constraint(equalToConstant: 30),
            rl.trailingAnchor.constraint(equalTo: ap.leadingAnchor, constant: -6), rl.centerYAnchor.constraint(equalTo: bar.centerYAnchor), rl.heightAnchor.constraint(equalToConstant: 30),
            body.topAnchor.constraint(equalTo: bar.bottomAnchor), body.leadingAnchor.constraint(equalTo: card.leadingAnchor), body.trailingAnchor.constraint(equalTo: card.trailingAnchor), body.bottomAnchor.constraint(equalTo: card.bottomAnchor),
            web.topAnchor.constraint(equalTo: body.topAnchor), web.leadingAnchor.constraint(equalTo: body.leadingAnchor), web.trailingAnchor.constraint(equalTo: body.trailingAnchor), web.bottomAnchor.constraint(equalTo: body.bottomAnchor),
        ])
        self.dim = dim; self.card = card; self.body = body; self.web = web
    }

    @objc private func dimTap(_ g: UITapGestureRecognizer) {
        guard let card = card else { return }
        if !card.bounds.contains(g.location(in: card)) { close() }
    }

    // a window Suno opens (a sign-in with Apple, Discord …) opens on top, inside the card, and goes away when it closes
    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for navigationAction: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        guard let body = body else { return nil }
        child?.removeFromSuperview()
        let c = WKWebView(frame: body.bounds, configuration: configuration); c.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        c.navigationDelegate = self; c.uiDelegate = self; body.addSubview(c); child = c
        return c
    }
    func webViewDidClose(_ webView: WKWebView) { if webView === child { child?.removeFromSuperview(); child = nil } }
}
