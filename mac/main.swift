// Boards — native macOS shell.
//
// A small Cocoa app that starts the local Boards server (server.js) and shows
// the UI in a WKWebView window, so Boards runs as its own app with its own
// Dock icon and menus instead of inside a browser.
//
// Build: scripts/make-app.sh (compiles this file into Boards.app).
// A normal build carries everything inside the bundle (Resources/app with
// server.js, Resources/node/node), so the app runs on any Mac. A --dev build
// instead points at the project folder and node install named in Info.plist
// (BoardsProjectPath, BoardsNodePath).

import Cocoa
@preconcurrency import WebKit
import UserNotifications

final class AppDelegate: NSObject, NSApplicationDelegate, WKNavigationDelegate, WKUIDelegate, WKDownloadDelegate {
    var window: NSWindow!
    var webView: WKWebView!
    var server: Process?
    var titleObservation: NSKeyValueObservation?
    var dueCards: [DueCard] = []
    var reminderMenu: NSMenu?
    var pendingCardHash: String?

    let port = ProcessInfo.processInfo.environment["BOARDS_PORT"] ?? "4747"
    var baseURL: URL { URL(string: "http://127.0.0.1:\(port)/")! }
    let supportDir = FileManager.default.homeDirectoryForCurrentUser
        .appendingPathComponent("Library/Application Support/Boards")

    // MARK: - Lifecycle

    // Set before launch finishes, so a click on a reminder that launched Boards is delivered.
    func applicationWillFinishLaunching(_ notification: Notification) {
        UNUserNotificationCenter.current().delegate = self
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        applyAppearance(UserDefaults.standard.string(forKey: "appearance") ?? "system")
        buildMenu()
        buildWindow()
        connect()
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }

    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool {
        if !flag { window.makeKeyAndOrderFront(nil) }
        return true
    }

    /// Give the page a moment to save any pending change before quitting.
    func applicationShouldTerminate(_ sender: NSApplication) -> NSApplication.TerminateReply {
        var replied = false
        let finish = {
            if !replied { replied = true; sender.reply(toApplicationShouldTerminate: true) }
        }
        webView.callAsyncJavaScript(
            "if (typeof saveTimer !== 'undefined' && saveTimer && typeof flush === 'function') { await flush(); } return true;",
            arguments: [:], in: nil, in: .page
        ) { _ in finish() }
        DispatchQueue.main.asyncAfter(deadline: .now() + 3) { finish() }
        return .terminateLater
    }

    func applicationWillTerminate(_ notification: Notification) {
        // Only stop the server if this app started it.
        if let s = server, s.isRunning { s.terminate() }
    }

    // MARK: - Server

    func connect() {
        startServerIfNeeded { [weak self] error in
            guard let self else { return }
            if let error { self.showError(error) } else { self.webView.load(URLRequest(url: self.baseURL)) }
        }
    }

    func checkHealth(_ done: @escaping (Bool) -> Void) {
        var req = URLRequest(url: baseURL.appendingPathComponent("api/health"))
        req.timeoutInterval = 1
        URLSession.shared.dataTask(with: req) { data, response, _ in
            let ok = (response as? HTTPURLResponse)?.statusCode == 200
                && (data.flatMap { String(data: $0, encoding: .utf8) }?.contains("\"boards\"") ?? false)
            DispatchQueue.main.async { done(ok) }
        }.resume()
    }

    func startServerIfNeeded(_ done: @escaping (String?) -> Void) {
        checkHealth { [weak self] running in
            guard let self else { return }
            if running { done(nil); return }
            guard let project = self.projectPath() else {
                done("Boards’ files are missing from the app. Download a fresh copy of Boards (or, if you build it yourself, run “npm run make-app -- --install”).")
                return
            }
            guard let node = self.nodePath() else {
                done("The Node.js runtime inside Boards could not be started. Download a fresh copy of Boards. (On an Intel Mac you need a build made for Intel.)")
                return
            }
            try? FileManager.default.createDirectory(at: self.supportDir, withIntermediateDirectories: true)
            let logURL = self.supportDir.appendingPathComponent("server.log")
            if !FileManager.default.fileExists(atPath: logURL.path) {
                FileManager.default.createFile(atPath: logURL.path, contents: nil)
            }
            let log = try? FileHandle(forWritingTo: logURL)
            _ = try? log?.seekToEnd()

            let p = Process()
            p.executableURL = URL(fileURLWithPath: node)
            p.arguments = [project + "/server.js"]
            p.currentDirectoryURL = URL(fileURLWithPath: project)
            var env = ProcessInfo.processInfo.environment
            env["BOARDS_PORT"] = self.port
            p.environment = env
            if let log { p.standardOutput = log; p.standardError = log }
            do { try p.run() } catch {
                done("Could not start the Boards server: \(error.localizedDescription)")
                return
            }
            self.server = p
            self.waitForServer(attempts: 80, done)
        }
    }

    func waitForServer(attempts: Int, _ done: @escaping (String?) -> Void) {
        checkHealth { [weak self] ok in
            guard let self else { return }
            if ok { done(nil); return }
            if attempts <= 0 || self.server?.isRunning == false {
                done("The Boards server did not start. Another program may be using port \(self.port). Details are in ~/Library/Application Support/Boards/server.log")
                return
            }
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.1) { self.waitForServer(attempts: attempts - 1, done) }
        }
    }

    func projectPath() -> String? {
        let fm = FileManager.default
        var candidates: [String] = []
        if let p = Bundle.main.object(forInfoDictionaryKey: "BoardsProjectPath") as? String { candidates.append(p) } // --dev build
        if let r = Bundle.main.resourcePath { candidates.append(r + "/app") }
        return candidates.first { fm.fileExists(atPath: $0 + "/server.js") }
    }

    func nodePath() -> String? {
        let fm = FileManager.default
        var candidates: [String] = []
        if let p = Bundle.main.object(forInfoDictionaryKey: "BoardsNodePath") as? String { candidates.append(p) } // --dev build
        if let r = Bundle.main.resourcePath { candidates.append(r + "/node/node") }
        let nvm = fm.homeDirectoryForCurrentUser.appendingPathComponent(".nvm/versions/node").path
        if let versions = try? fm.contentsOfDirectory(atPath: nvm) {
            candidates += versions.sorted { $0.compare($1, options: .numeric) == .orderedDescending }
                .map { "\(nvm)/\($0)/bin/node" }
        }
        candidates += ["/opt/homebrew/bin/node", "/usr/local/bin/node", "/usr/bin/node"]
        return candidates.first { fm.isExecutableFile(atPath: $0) }
    }

    // MARK: - Window

    func buildWindow() {
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .default()
        config.userContentController.add(self, name: "reminders") // reminders.js
        webView = WKWebView(frame: .zero, configuration: config)
        webView.navigationDelegate = self
        webView.uiDelegate = self
        webView.allowsMagnification = true
        if #available(macOS 13.3, *) { webView.isInspectable = true } // right-click → Inspect Element

        window = NSWindow(
            contentRect: NSRect(x: 0, y: 0, width: 1400, height: 900),
            styleMask: [.titled, .closable, .miniaturizable, .resizable],
            backing: .buffered, defer: false)
        window.title = "Boards"
        window.minSize = NSSize(width: 720, height: 480)
        window.tabbingMode = .disallowed
        window.contentView = webView
        window.center()
        window.setFrameAutosaveName("BoardsMainWindow") // remembers size & position
        window.makeKeyAndOrderFront(nil)

        titleObservation = webView.observe(\.title) { [weak self] wv, _ in
            let t = wv.title ?? ""
            self?.window.title = t.isEmpty ? "Boards" : t.replacingOccurrences(of: " | Boards", with: "")
        }
    }

    func showError(_ message: String) {
        let esc = message.replacingOccurrences(of: "&", with: "&amp;").replacingOccurrences(of: "<", with: "&lt;")
        let html = """
        <html><body style="font:14px -apple-system;color:#172b4d;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;background:#f7f8f9">
        <div style="max-width:440px;text-align:center"><h2 style="margin:0 0 8px">Boards couldn’t start</h2>
        <p style="color:#44546f;line-height:1.5">\(esc)</p>
        <p style="color:#626f86">Press ⌘R to try again.</p></div></body></html>
        """
        webView.loadHTMLString(html, baseURL: nil)
    }

    // MARK: - Navigation: keep Boards inside, send everything else to the browser

    func isLocal(_ url: URL) -> Bool {
        url.scheme == "about" || url.scheme == "blob" || url.host == "127.0.0.1" || url.host == "localhost"
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        if action.shouldPerformDownload { decisionHandler(.download); return } // Export… (<a download>)
        if let url = action.request.url, !isLocal(url) {
            NSWorkspace.shared.open(url)
            decisionHandler(.cancel)
            return
        }
        decisionHandler(.allow)
    }

    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                 for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = action.request.url { NSWorkspace.shared.open(url) } // target=_blank links
        return nil
    }

    // MARK: - Files: Export… saves through a save panel, Import… opens an open panel

    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) {
        download.delegate = self
    }
    func webView(_ webView: WKWebView, navigationResponse: WKNavigationResponse, didBecome download: WKDownload) {
        download.delegate = self
    }
    func download(_ download: WKDownload, decideDestinationUsing response: URLResponse,
                  suggestedFilename: String, completionHandler: @escaping (URL?) -> Void) {
        let panel = NSSavePanel()
        panel.nameFieldStringValue = suggestedFilename
        panel.canCreateDirectories = true
        panel.directoryURL = FileManager.default.urls(for: .downloadsDirectory, in: .userDomainMask).first
        panel.beginSheetModal(for: window) { result in
            guard result == .OK, let url = panel.url else { return completionHandler(nil) }
            try? FileManager.default.removeItem(at: url) // the panel already asked about replacing it
            completionHandler(url)
        }
    }
    func download(_ download: WKDownload, didFailWithError error: Error, resumeData: Data?) {
        let alert = NSAlert(error: error)
        alert.messageText = "The file couldn’t be saved."
        alert.beginSheetModal(for: window)
    }

    func webView(_ webView: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping ([URL]?) -> Void) {
        let panel = NSOpenPanel()
        panel.allowsMultipleSelection = parameters.allowsMultipleSelection
        panel.canChooseDirectories = false
        panel.beginSheetModal(for: window) { result in
            completionHandler(result == .OK ? panel.urls : nil)
        }
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        if let hash = pendingCardHash { pendingCardHash = nil; openHash(hash) }
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { webView.reload() }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) { retryIfServerGone(error) }
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) { retryIfServerGone(error) }

    /// If the server went away (e.g. it was stopped), start it again and reload.
    /// Other failures, like a cancelled navigation to an outside link, are ignored.
    func retryIfServerGone(_ error: Error) {
        let e = error as NSError
        let connectionErrors = [NSURLErrorCannotConnectToHost, NSURLErrorNetworkConnectionLost, NSURLErrorTimedOut]
        guard e.domain == NSURLErrorDomain, connectionErrors.contains(e.code) else { return }
        DispatchQueue.main.asyncAfter(deadline: .now() + 1) { [weak self] in self?.connect() }
    }

    // MARK: - Menu actions

    @objc func reloadPage(_ sender: Any?) {
        if webView.url == nil || webView.url?.scheme == "about" { connect() } else { webView.reload() }
    }
    @objc func zoomIn(_ sender: Any?) { webView.pageZoom = min(webView.pageZoom + 0.1, 3) }
    @objc func zoomOut(_ sender: Any?) { webView.pageZoom = max(webView.pageZoom - 0.1, 0.5) }
    @objc func actualSize(_ sender: Any?) { webView.pageZoom = 1 }
    // Undo/Redo go to the page first (board changes); while typing in a field
    // the page declines and the text field's own undo runs instead.
    @objc func undoAction(_ sender: Any?) { pageUndo("undo", fallback: Selector(("undo:")), sender) }
    @objc func redoAction(_ sender: Any?) { pageUndo("redo", fallback: Selector(("redo:")), sender) }
    func pageUndo(_ fn: String, fallback: Selector, _ sender: Any?) {
        webView.evaluateJavaScript("window.boardsUndo ? window.boardsUndo('\(fn)') : false") { result, _ in
            if (result as? Bool) != true { NSApp.sendAction(fallback, to: nil, from: sender) }
        }
    }

    // View → Appearance. The page follows it through prefers-color-scheme.
    var appearanceItems: [NSMenuItem] = []
    func applyAppearance(_ mode: String) {
        NSApp.appearance = mode == "light" ? NSAppearance(named: .aqua)
            : mode == "dark" ? NSAppearance(named: .darkAqua) : nil
        for i in appearanceItems { i.state = (i.representedObject as? String) == mode ? .on : .off }
    }
    @objc func setAppearance(_ sender: NSMenuItem) {
        guard let mode = sender.representedObject as? String else { return }
        UserDefaults.standard.set(mode, forKey: "appearance")
        applyAppearance(mode)
    }

    @objc func showShortcuts(_ sender: Any?) { webView.evaluateJavaScript("window.showShortcuts && showShortcuts()") }
    @objc func showDataFolder(_ sender: Any?) { NSWorkspace.shared.open(supportDir) }
    @objc func openSyncSettings(_ sender: Any?) {
        webView.evaluateJavaScript("location.hash = '#/'; setTimeout(() => document.querySelector('[data-action=inbox-settings]')?.click(), 50);")
    }

    func buildMenu() {
        let main = NSMenu()

        func submenu(_ title: String, _ items: [NSMenuItem]) -> NSMenu {
            let item = NSMenuItem()
            let menu = NSMenu(title: title)
            items.forEach { menu.addItem($0) }
            item.submenu = menu
            main.addItem(item)
            return menu
        }
        func item(_ title: String, _ action: Selector?, _ key: String = "",
                  _ mods: NSEvent.ModifierFlags = [.command], target: AnyObject? = nil) -> NSMenuItem {
            let i = NSMenuItem(title: title, action: action, keyEquivalent: key)
            i.keyEquivalentModifierMask = mods
            i.target = target
            return i
        }

        _ = submenu("Boards", [
            item("About Boards", #selector(NSApplication.orderFrontStandardAboutPanel(_:))),
            .separator(),
            item("Show Data Folder", #selector(showDataFolder(_:)), target: self),
            item("Sync & Inbox…", #selector(openSyncSettings(_:)), ",", target: self),
            remindersMenuItem(),
            .separator(),
            item("Hide Boards", #selector(NSApplication.hide(_:)), "h"),
            item("Hide Others", #selector(NSApplication.hideOtherApplications(_:)), "h", [.command, .option]),
            item("Show All", #selector(NSApplication.unhideAllApplications(_:))),
            .separator(),
            item("Quit Boards", #selector(NSApplication.terminate(_:)), "q"),
        ])
        _ = submenu("Edit", [
            item("Undo", #selector(undoAction(_:)), "z", target: self),
            item("Redo", #selector(redoAction(_:)), "z", [.command, .shift], target: self),
            .separator(),
            item("Cut", #selector(NSText.cut(_:)), "x"),
            item("Copy", #selector(NSText.copy(_:)), "c"),
            item("Paste", #selector(NSText.paste(_:)), "v"),
            item("Select All", #selector(NSText.selectAll(_:)), "a"),
        ])
        let viewMenu = submenu("View", [
            item("Reload", #selector(reloadPage(_:)), "r", target: self),
            .separator(),
            item("Actual Size", #selector(actualSize(_:)), "0", target: self),
            item("Zoom In", #selector(zoomIn(_:)), "=", target: self),
            item("Zoom Out", #selector(zoomOut(_:)), "-", target: self),
            .separator(),
            item("Enter Full Screen", #selector(NSWindow.toggleFullScreen(_:)), "f", [.command, .control]),
        ])
        appearanceItems = [("Use System Setting", "system"), ("Light", "light"), ("Dark", "dark")].map { title, mode in
            let i = item(title, #selector(setAppearance(_:)), target: self)
            i.representedObject = mode
            return i
        }
        let appearance = NSMenuItem(title: "Appearance", action: nil, keyEquivalent: "")
        appearance.submenu = NSMenu(title: "Appearance")
        appearanceItems.forEach { appearance.submenu!.addItem($0) }
        viewMenu.addItem(.separator())
        viewMenu.addItem(appearance)
        applyAppearance(UserDefaults.standard.string(forKey: "appearance") ?? "system")
        let windowMenu = submenu("Window", [
            item("Minimize", #selector(NSWindow.performMiniaturize(_:)), "m"),
            item("Zoom", #selector(NSWindow.performZoom(_:))),
        ])
        let helpMenu = submenu("Help", [
            item("Keyboard Shortcuts", #selector(showShortcuts(_:)), "/", [.command], target: self),
        ])
        NSApp.mainMenu = main
        NSApp.windowsMenu = windowMenu
        NSApp.helpMenu = helpMenu
    }
}

// MARK: - Due-date reminders
//
// reminders.js sends the cards with upcoming due dates whenever they change;
// each becomes a macOS notification at the chosen time before it is due.
// Clicking a notification opens the card.

struct DueCard: Decodable { let boardId, cardId, title, board, list, due: String }

extension AppDelegate: WKScriptMessageHandler, UNUserNotificationCenterDelegate {
    /// Minutes before the due time; -1 = off. Default: at the due time.
    var reminderLead: Int {
        get { UserDefaults.standard.object(forKey: "reminderLead") as? Int ?? 0 }
        set { UserDefaults.standard.set(newValue, forKey: "reminderLead") }
    }
    static let reminderChoices: [(String, Int)] = [
        ("Off", -1), ("At Due Time", 0), ("5 Minutes Before", 5), ("15 Minutes Before", 15),
        ("1 Hour Before", 60), ("1 Day Before", 1440),
    ]

    func remindersMenuItem() -> NSMenuItem {
        let menu = NSMenu(title: "Due Date Reminders")
        for (title, minutes) in Self.reminderChoices {
            let i = NSMenuItem(title: title, action: #selector(setReminderLead(_:)), keyEquivalent: "")
            i.target = self
            i.tag = minutes
            i.state = minutes == reminderLead ? .on : .off
            menu.addItem(i)
        }
        let item = NSMenuItem(title: "Due Date Reminders", action: nil, keyEquivalent: "")
        item.submenu = menu
        reminderMenu = menu
        return item
    }

    @objc func setReminderLead(_ sender: NSMenuItem) {
        reminderLead = sender.tag
        reminderMenu?.items.forEach { $0.state = $0.tag == sender.tag ? .on : .off }
        if sender.tag >= 0 { askForNotifications(explainIfDenied: true) }
        scheduleReminders()
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.name == "reminders",
              let data = try? JSONSerialization.data(withJSONObject: message.body),
              let cards = try? JSONDecoder().decode([DueCard].self, from: data) else { return }
        dueCards = cards
        if !cards.isEmpty && reminderLead >= 0 { askForNotifications(explainIfDenied: false) }
        scheduleReminders()
    }

    func askForNotifications(explainIfDenied: Bool) {
        let center = UNUserNotificationCenter.current()
        center.getNotificationSettings { settings in
            switch settings.authorizationStatus {
            case .notDetermined:
                center.requestAuthorization(options: [.alert, .sound]) { granted, _ in
                    if granted { DispatchQueue.main.async { self.scheduleReminders() } }
                }
            case .denied where explainIfDenied:
                DispatchQueue.main.async { self.explainNotificationsOff() }
            default: break
            }
        }
    }

    func explainNotificationsOff() {
        let alert = NSAlert()
        alert.messageText = "Notifications are turned off for Boards"
        alert.informativeText = "To get due-date reminders, allow notifications for Boards in System Settings → Notifications."
        alert.addButton(withTitle: "Open System Settings")
        alert.addButton(withTitle: "Not Now")
        alert.beginSheetModal(for: window) { response in
            if response == .alertFirstButtonReturn,
               let url = URL(string: "x-apple.systempreferences:com.apple.preference.notifications") {
                NSWorkspace.shared.open(url)
            }
        }
    }

    /// Replace every pending reminder with the current list. macOS keeps at most
    /// 64 pending per app, so only the soonest 60 are scheduled; the list is
    /// refreshed whenever a due date changes or the app starts.
    func scheduleReminders() {
        let center = UNUserNotificationCenter.current()
        center.removeAllPendingNotificationRequests()
        let lead = reminderLead
        guard lead >= 0 else { return }
        let iso = ISO8601DateFormatter()
        iso.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        let now = Date()
        let upcoming = dueCards.compactMap { card -> (DueCard, Date, Date)? in
            guard let due = iso.date(from: card.due) else { return nil }
            let fire = due.addingTimeInterval(-Double(lead) * 60)
            return fire > now.addingTimeInterval(1) ? (card, due, fire) : nil
        }.sorted { $0.2 < $1.2 }.prefix(60)

        let timeFmt = DateFormatter()
        timeFmt.doesRelativeDateFormatting = true
        timeFmt.dateStyle = .medium
        timeFmt.timeStyle = .short
        for (card, due, fire) in upcoming {
            let content = UNMutableNotificationContent()
            content.title = card.title
            content.subtitle = "\(card.board) · \(card.list)"
            content.body = lead == 0 ? "Due now" : "Due \(timeFmt.string(from: due))"
            content.sound = .default
            content.userInfo = ["hash": "#/b/\(card.boardId)/c/\(card.cardId)"]
            let parts = Calendar.current.dateComponents([.year, .month, .day, .hour, .minute, .second], from: fire)
            let trigger = UNCalendarNotificationTrigger(dateMatching: parts, repeats: false)
            center.add(UNNotificationRequest(identifier: "due-\(card.cardId)", content: content, trigger: trigger))
        }
    }

    // Show reminders even while Boards is the frontmost app.
    func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification,
                                withCompletionHandler done: @escaping (UNNotificationPresentationOptions) -> Void) {
        done([.banner, .list, .sound])
    }

    // Clicking a reminder opens its card.
    func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse,
                                withCompletionHandler done: @escaping () -> Void) {
        defer { done() }
        guard let hash = response.notification.request.content.userInfo["hash"] as? String else { return }
        DispatchQueue.main.async {
            NSApp.activate(ignoringOtherApps: true)
            self.window?.makeKeyAndOrderFront(nil)
            if self.webView?.url?.host == "127.0.0.1" && self.webView?.isLoading == false { self.openHash(hash) }
            else { self.pendingCardHash = hash } // still starting up: open it once the page loads
        }
    }

    func openHash(_ hash: String) {
        guard hash.range(of: "^#/b/[A-Za-z0-9_-]+/c/[A-Za-z0-9_-]+$", options: .regularExpression) != nil else { return }
        webView.evaluateJavaScript("location.hash = '\(hash)'")
    }
}

let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
app.setActivationPolicy(.regular)
app.activate(ignoringOtherApps: true)
app.run()
