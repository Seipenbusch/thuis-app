import Cocoa
import WebKit

/// Mac-schil om dezelfde schermen als de Android-app. Alles loopt via Home Assistant; alleen updates komen van GitHub.
let versie = Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "0.0"

/// 1.2 wordt 102, v2.0 wordt 200.
func code(_ naam: String) -> Int {
    let p = naam.split(whereSeparator: { !$0.isNumber }).compactMap { Int($0) }
    return p.isEmpty ? 0 : p[0] * 100 + (p.count > 1 ? p[1] : 0)
}

struct Fout: LocalizedError { let tekst: String; init(_ t: String) { tekst = t }; var errorDescription: String? { tekst } }

/// Zoekt de nieuwste versie op GitHub en vervangt de app door die versie.
enum Bijwerken {
    static func vraag(_ u: URL) async throws -> (Data, URL?) {
        var r = URLRequest(url: u, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 30)
        r.setValue("Thuis", forHTTPHeaderField: "User-Agent")
        let (d, a) = try await URLSession.shared.data(for: r)
        guard let h = a as? HTTPURLResponse, h.statusCode == 200 else { throw Fout("GitHub is niet bereikbaar. Probeer het zo nog eens") }
        return (d, h.url)
    }

    static func zoek(_ repo: String) async throws -> [String: Any] {
        if let (d, _) = try? await vraag(URL(string: "https://api.github.com/repos/\(repo)/releases/latest")!), let j = try? JSONSerialization.jsonObject(with: d) as? [String: Any], let tag = j["tag_name"] as? String {
            let naam = tag.replacingOccurrences(of: "v", with: "")
            let links = (j["assets"] as? [[String: Any]] ?? []).compactMap { $0["browser_download_url"] as? String }
            guard let zip = links.first(where: { $0.hasPrefix("https://github.com/\(repo)/") && $0.hasSuffix(".zip") }) else { return ["error": "De Mac-versie van \(naam) is nog niet klaar"] }
            return ["code": code(naam), "name": naam, "apk": zip, "notes": j["body"] as? String ?? ""]
        }
        // GitHub laat per internetaansluiting maar 60 vragen per uur toe; de gewone pagina kent die grens niet
        let (_, naar) = try await vraag(URL(string: "https://github.com/\(repo)/releases/latest")!)
        guard let tag = naar?.lastPathComponent, tag.range(of: "^v?[0-9]+\\.[0-9]+$", options: .regularExpression) != nil else { throw Fout("Geen versie gevonden") }
        let naam = tag.replacingOccurrences(of: "v", with: "")
        return ["code": code(naam), "name": naam, "apk": "https://github.com/\(repo)/releases/download/\(tag)/Thuis-Mac-\(naam).zip", "notes": ""]
    }

    static func draai(_ pad: String, _ a: [String]) throws {
        let p = Process(); p.executableURL = URL(fileURLWithPath: pad); p.arguments = a
        try p.run(); p.waitUntilExit()
        if p.terminationStatus != 0 { throw Fout("Uitpakken is mislukt") }
    }

    static func installeer(_ link: String) async throws {
        guard let u = URL(string: link), u.scheme == "https", u.host == "github.com" else { throw Fout("Deze download klopt niet") }
        let fm = FileManager.default, app = Bundle.main.bundleURL
        if app.path.contains("/AppTranslocation/") || !fm.isWritableFile(atPath: app.deletingLastPathComponent().path) { throw Fout("Zet Thuis eerst in de map Programma's en open hem daar") }
        let (d, a) = try await URLSession.shared.download(from: u)
        guard (a as? HTTPURLResponse)?.statusCode == 200 else { throw Fout("Downloaden is mislukt. Probeer het opnieuw") }
        let map = try fm.url(for: .itemReplacementDirectory, in: .userDomainMask, appropriateFor: app, create: true)
        defer { try? fm.removeItem(at: map) }
        try draai("/usr/bin/ditto", ["-x", "-k", d.path, map.path])
        let nieuw = map.appendingPathComponent("Thuis.app")
        try draai("/usr/bin/codesign", ["--verify", "--deep", "--strict", nieuw.path])
        guard let b = Bundle(url: nieuw), b.bundleIdentifier == Bundle.main.bundleIdentifier, let v = b.infoDictionary?["CFBundleShortVersionString"] as? String, code(v) > code(versie) else { throw Fout("Deze download klopt niet") }
        _ = try fm.replaceItemAt(app, withItemAt: nieuw)
        let p = Process(); p.executableURL = URL(fileURLWithPath: "/bin/sh")
        p.arguments = ["-c", "while kill -0 \"$1\" 2>/dev/null; do sleep 0.2; done; open \"$2\"", "sh", String(getpid()), app.path]
        try p.run()
    }
}

final class Thuis: NSObject, NSApplicationDelegate, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler {
    var venster: NSWindow!, web: WKWebView!
    var terug: String?                                  // staat gezet zolang de inlogpagina van Home Assistant open is
    let map = Bundle.main.resourceURL!.appendingPathComponent("web")

    /// De brug bestaat alleen op onze eigen pagina, niet op de inlogpagina.
    var brug: String {
        """
        if (location.protocol === 'file:') { const z = (w, ...a) => window.webkit.messageHandlers.thuis.postMessage([w, ...a.map(String)]);
          window.ThuisApp = { mac: true, version: () => '{"code":\(code(versie)),"name":"\(versie)"}', login: (u, t) => z('login', u, t), bars: (d) => z('bars', d), tint: (a, b) => z('tint', a), awake() {}, check: (h, r) => z('check', r), install: (u) => z('install', u), api: (...a) => z('api', ...a), pic: (i, u) => z('pic', i, u) }; }
        """
    }

    func applicationDidFinishLaunching(_ n: Notification) {
        let c = WKWebViewConfiguration()
        c.userContentController.addUserScript(WKUserScript(source: brug, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        c.userContentController.add(self, name: "thuis")
        c.preferences.setValue(true, forKey: "allowFileAccessFromFileURLs")
        c.setValue(true, forKey: "allowUniversalAccessFromFileURLs") // onze pagina praat rechtstreeks met Home Assistant
        c.mediaTypesRequiringUserActionForPlayback = []
        web = WKWebView(frame: .zero, configuration: c)
        web.navigationDelegate = self
        web.uiDelegate = self
        web.setValue(false, forKey: "drawsBackground")
        venster = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1240, height: 800), styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false)
        venster.title = "Thuis"
        venster.titlebarAppearsTransparent = true
        venster.titleVisibility = .hidden
        venster.contentMinSize = NSSize(width: 380, height: 560)
        venster.contentView = web
        venster.center()
        venster.setFrameAutosaveName("Thuis")
        venster.isReleasedWhenClosed = false
        menu()
        open("")
        venster.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
        #if PROEF
        Task { await proef() }
        #endif
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ s: NSApplication) -> Bool { true }
    func applicationSupportsSecureRestorableState(_ s: NSApplication) -> Bool { true }

    func open(_ hekje: String) {
        terug = nil
        web.loadFileURL(URL(string: map.appendingPathComponent("index.html").absoluteString + hekje)!, allowingReadAccessTo: map)
    }

    func js(_ functie: String, _ a: Any...) {
        guard terug == nil, let d = try? JSONSerialization.data(withJSONObject: a), let t = String(data: d, encoding: .utf8) else { return }
        web.evaluateJavaScript("window.\(functie) && window.\(functie)(...\(t)); 0")
    }

    // MARK: berichten van de pagina

    func userContentController(_ u: WKUserContentController, didReceive m: WKScriptMessage) {
        guard m.frameInfo.isMainFrame, m.frameInfo.request.url?.isFileURL == true || web.url?.isFileURL == true, let a = m.body as? [String], let wat = a.first else { return }
        switch wat {
        case "login" where a.count == 3:
            guard let naar = URL(string: a[1]), ["http", "https"].contains(naar.scheme ?? "") else { return }
            terug = a[2]
            web.load(URLRequest(url: naar, timeoutInterval: 15))
        case "bars" where a.count == 2: venster.appearance = NSAppearance(named: a[1] == "true" ? .darkAqua : .aqua)
        case "tint" where a.count == 2: if let k = kleur(a[1]) { venster.backgroundColor = k }
        case "check" where a.count == 2:
            let repo = a[1]
            Task { @MainActor in
                do { self.js("onUpdate", try await Bijwerken.zoek(repo)) } catch { self.js("onUpdate", ["error": error.localizedDescription]) }
            }
        case "install" where a.count == 2:
            Task { @MainActor in
                do { try await Bijwerken.installeer(a[1]); NSApp.terminate(nil) } catch { self.js("onUpdate", ["busy": false, "error": error.localizedDescription] as [String: Any]) }
            }
        case "api" where a.count == 7: api(a[1], a[2], a[3], a[4], a[5], a[6])
        case "pic" where a.count == 3: Task { @MainActor in self.js("onPic", a[1], await self.plaatje(a[2])) }
        default: break
        }
    }

    func kleur(_ t: String) -> NSColor? {
        guard t.hasPrefix("#"), t.count == 7, let n = Int(t.dropFirst(), radix: 16) else { return nil }
        return NSColor(srgbRed: CGFloat(n >> 16) / 255, green: CGFloat(n >> 8 & 255) / 255, blue: CGFloat(n & 255) / 255, alpha: 1)
    }

    func api(_ id: String, _ methode: String, _ basis: String, _ pad: String, _ inhoud: String, _ sleutel: String) {
        guard pad.hasPrefix("/api/config/"), !pad.contains(".."), let u = URL(string: basis + pad) else { return js("onApi", id, 0, "") }
        var r = URLRequest(url: u, timeoutInterval: 20)
        r.httpMethod = methode
        r.setValue("Bearer " + sleutel, forHTTPHeaderField: "Authorization")
        if !inhoud.isEmpty { r.httpBody = inhoud.data(using: .utf8); r.setValue("application/json", forHTTPHeaderField: "Content-Type") }
        Task { @MainActor in
            guard let (d, a) = try? await URLSession.shared.data(for: r), let h = a as? HTTPURLResponse else { return self.js("onApi", id, 0, "") }
            self.js("onApi", id, h.statusCode, String(data: d.prefix(100_000), encoding: .utf8) ?? "")
        }
    }

    /// Klein genoeg om er kleuren uit te halen; een pagina mag de pixels van een andere server niet zelf lezen.
    func plaatje(_ adres: String) async -> String {
        guard let u = URL(string: adres), ["http", "https"].contains(u.scheme ?? ""), let (d, _) = try? await URLSession.shared.data(from: u), d.count < 12_000_000, let b = NSImage(data: d),
              let r = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: 96, pixelsHigh: 96, bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0) else { return "" }
        NSGraphicsContext.saveGraphicsState()
        NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: r)
        b.draw(in: NSRect(x: 0, y: 0, width: 96, height: 96))
        NSGraphicsContext.restoreGraphicsState()
        guard let p = r.representation(using: .png, properties: [:]) else { return "" }
        return "data:image/png;base64," + p.base64EncodedString()
    }

    // MARK: navigatie

    func webView(_ w: WKWebView, decidePolicyFor n: WKNavigationAction, decisionHandler doe: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let u = n.request.url else { return doe(.cancel) }
        let t = u.absoluteString
        if let b = terug, t.hasPrefix(b + "&") { // Home Assistant stuurt ons terug met een code
            doe(.cancel)
            return open("#" + t[t.index(after: t.firstIndex(of: "?")!)...])
        }
        if n.targetFrame?.isMainFrame == false { return doe(.allow) }
        if u.isFileURL { return doe(terug == nil && u.path.hasPrefix(map.path) ? .allow : .cancel) }
        if let b = terug, let h = URL(string: b)?.host, h == u.host { return doe(.allow) }
        if ["http", "https"].contains(u.scheme ?? "") { NSWorkspace.shared.open(u) }
        doe(.cancel)
    }

    func mis(_ e: Error) {
        let n = e as NSError
        if terug != nil, !(n.domain == NSURLErrorDomain && n.code == NSURLErrorCancelled), !(n.domain == "WebKitErrorDomain" && n.code == 102) { open("#fout=1") }
    }
    func webView(_ w: WKWebView, didFailProvisionalNavigation n: WKNavigation!, withError e: Error) { mis(e) }
    func webView(_ w: WKWebView, didFail n: WKNavigation!, withError e: Error) { mis(e) }
    func webViewWebContentProcessDidTerminate(_ w: WKWebView) { open("") }

    func webView(_ w: WKWebView, createWebViewWith c: WKWebViewConfiguration, for n: WKNavigationAction, windowFeatures f: WKWindowFeatures) -> WKWebView? {
        if let u = n.request.url, ["http", "https"].contains(u.scheme ?? "") { NSWorkspace.shared.open(u) }
        return nil
    }

    // MARK: vragen

    func vraag(_ tekst: String, _ ja: String, _ veld: NSView? = nil) -> Bool {
        let a = NSAlert(); a.messageText = tekst; a.addButton(withTitle: ja); a.addButton(withTitle: "Annuleer")
        if let v = veld { a.accessoryView = v; a.window.initialFirstResponder = v }
        return a.runModal() == .alertFirstButtonReturn
    }
    func webView(_ w: WKWebView, runJavaScriptAlertPanelWithMessage t: String, initiatedByFrame f: WKFrameInfo, completionHandler k: @escaping () -> Void) { let a = NSAlert(); a.messageText = t; a.runModal(); k() }
    func webView(_ w: WKWebView, runJavaScriptConfirmPanelWithMessage t: String, initiatedByFrame f: WKFrameInfo, completionHandler k: @escaping (Bool) -> Void) { k(vraag(t, "Ja")) }
    func webView(_ w: WKWebView, runJavaScriptTextInputPanelWithPrompt t: String, defaultText b: String?, initiatedByFrame f: WKFrameInfo, completionHandler k: @escaping (String?) -> Void) {
        let v = NSTextField(frame: NSRect(x: 0, y: 0, width: 260, height: 24)); v.stringValue = b ?? ""
        k(vraag(t, "Bewaar", v) ? v.stringValue : nil)
    }

    // MARK: menu

    func menu() {
        let balk = NSMenu()
        func groep(_ naam: String, _ l: [NSMenuItem]) { let i = NSMenuItem(), m = NSMenu(title: naam); l.forEach(m.addItem); i.submenu = m; balk.addItem(i) }
        func q(_ t: String, _ s: Selector?, _ k: String = "", _ mod: NSEvent.ModifierFlags = .command) -> NSMenuItem { let i = NSMenuItem(title: t, action: s, keyEquivalent: k); i.keyEquivalentModifierMask = mod; return i }
        let tabs = [("Thuis", "thuis"), ("Kamers", "kamers"), ("Media", "media"), ("Koffie", "koffie"), ("Energie", "energie")].enumerated().map { n, t -> NSMenuItem in let i = q(t.0, #selector(tab(_:)), String(n + 1)); i.representedObject = t.1; return i }
        let inst = q("Instellingen", #selector(tab(_:)), ","); inst.representedObject = "meer"
        groep("Thuis", [q("Over Thuis", #selector(NSApplication.orderFrontStandardAboutPanel(_:))), .separator(), inst, .separator(), q("Verberg Thuis", #selector(NSApplication.hide(_:)), "h"), .separator(), q("Stop Thuis", #selector(NSApplication.terminate(_:)), "q")])
        groep("Wijzig", [q("Herstel", Selector(("undo:")), "z"), q("Opnieuw", Selector(("redo:")), "z", [.command, .shift]), .separator(), q("Knip", #selector(NSText.cut(_:)), "x"), q("Kopieer", #selector(NSText.copy(_:)), "c"), q("Plak", #selector(NSText.paste(_:)), "v"), q("Selecteer alles", #selector(NSText.selectAll(_:)), "a")])
        groep("Weergave", tabs + [.separator(), q("Groter", #selector(groter), "+"), q("Kleiner", #selector(kleiner), "-"), q("Ware grootte", #selector(gewoon), "0"), .separator(), q("Opnieuw laden", #selector(herlaad), "r"), q("Schermvullend", #selector(NSWindow.toggleFullScreen(_:)), "f", [.command, .control])])
        let v = NSMenu(title: "Venster"); [q("Minimaliseer", #selector(NSWindow.performMiniaturize(_:)), "m"), q("Sluit", #selector(NSWindow.performClose(_:)), "w")].forEach(v.addItem)
        let vi = NSMenuItem(); vi.submenu = v; balk.addItem(vi)
        NSApp.mainMenu = balk; NSApp.windowsMenu = v
        web.pageZoom = CGFloat(UserDefaults.standard.object(forKey: "zoom") as? Double ?? 1)
    }
    @objc func tab(_ i: NSMenuItem) { if terug == nil, let t = i.representedObject as? String { web.evaluateJavaScript("if (tok && TABS.some(([k]) => k === '\(t)')) ACT.tab('\(t)'); 0") } }
    func zoom(_ z: CGFloat) { web.pageZoom = min(2, max(0.6, z)); UserDefaults.standard.set(Double(web.pageZoom), forKey: "zoom") }
    @objc func groter() { zoom(web.pageZoom + 0.1) }
    @objc func kleiner() { zoom(web.pageZoom - 0.1) }
    @objc func gewoon() { zoom(1) }
    @objc func herlaad() { open("") }

    #if PROEF
    /// Alleen in de testversie: voert stappen uit een bestand uit en bewaart uitkomsten en beelden.
    @MainActor func proef() async {
        let e = ProcessInfo.processInfo.environment, uit = URL(fileURLWithPath: e["PROEF_UIT"]!), stappen = try! String(contentsOfFile: e["PROEF"]!, encoding: .utf8).components(separatedBy: "\n").filter { !$0.isEmpty }
        for s in stappen {
            let d = s.split(separator: " ", maxSplits: 1).map(String.init)
            switch d[0] {
            case "wacht": try? await Task.sleep(nanoseconds: UInt64(Double(d[1])! * 1e9))
            case "tot": // wacht tot iets waar is
                var ok = false
                for _ in 0..<60 where !ok { ok = ((try? await web.evaluateJavaScript(d[1])) as? Bool) ?? false; if !ok { try? await Task.sleep(nanoseconds: 500_000_000) } }
                print("TOT \(ok) \(d[1])")
            case "beeld": if let b = try? await web.takeSnapshot(configuration: nil), let t = b.tiffRepresentation, let r = NSBitmapImageRep(data: t) { try? r.representation(using: .png, properties: [:])?.write(to: uit.appendingPathComponent(d[1] + ".png")) }
            case "venster": try? Bijwerken.draai("/usr/sbin/screencapture", ["-x", "-o", "-l\(venster.windowNumber)", uit.appendingPathComponent(d[1] + ".png").path])
            case "maat": let m = d[1].split(separator: "x").map { CGFloat(Double($0)!) }; venster.setContentSize(NSSize(width: m[0], height: m[1]))
            default: do { print("JS \(d[1].prefix(90)) => \(String(describing: try await web.evaluateJavaScript(d[1])))") } catch { print("JS-FOUT \(d[1].prefix(120)) => \((error as NSError).userInfo)") }
            }
            fflush(stdout)
        }
        NSApp.terminate(nil)
    }
    #endif
}

@main enum Start {
    static func main() {
        let app = NSApplication.shared, t = Thuis()
        app.setActivationPolicy(.regular)
        app.delegate = t
        withExtendedLifetime(t) { app.run() }
    }
}
