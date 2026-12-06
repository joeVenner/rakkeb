import OSLog
import SwiftUI
import UIKit
import WebKit

/// The offline 3D guide (`Web/guide.html`, built from `demo/src` with `IOS=1`) opened on one product.
///
/// - Loads only bundled files; https links (the product page, the PDF manual) open in Safari, anything else is refused.
/// - Progress comes in through the `progress` message handler and goes out through a document-start user script.
/// - Non-persistent website data: the page keeps nothing of its own; the app owns progress.
/// - Torn down in `dismantleUIView` so WebGL memory is released as soon as the screen closes.
struct GuideWebView: UIViewRepresentable {
    let productID: String
    let store: ProgressStore
    let knownIDs: Set<String>
    /// Debug builds: page errors and failed loads, shown over the guide so a blank page on a test phone explains itself.
    var onDiagnostic: (@MainActor (String) -> Void)? = nil
    /// Called once the page has loaded and had a moment to draw its first frame.
    var onReady: (@MainActor () -> Void)? = nil

    private static let handlerName = "progress"
    private static let diagnosticHandler = "diagnostic"
    /// Forwards uncaught errors to the app before the guide's own code runs (debug builds only).
    private static let diagnosticScript = """
    (function () {
      const send = (text) => { try { window.webkit.messageHandlers.diagnostic.postMessage(String(text).slice(0, 500)); } catch (e) {} };
      window.addEventListener("error", (e) => send((e.message || "error") + " @ " + (e.filename || "").split("/").pop() + ":" + e.lineno));
      window.addEventListener("unhandledrejection", (e) => send("promise: " + (e.reason && e.reason.message || e.reason)));
      document.addEventListener("DOMContentLoaded", () => setTimeout(() => {
        const c = document.querySelector("canvas");
        send("loaded: " + location.hash + ", canvas " + (c ? c.width + "x" + c.height : "none") + ", webgl " + !!document.createElement("canvas").getContext("webgl"));
      }, 1500));
    })();
    """
    private static let log = Logger(subsystem: "com.joevenner.rakkeb", category: "guide")

    /// Runs before the guide's own code, so its synchronous `load()` sees the saved progress.
    @MainActor static func savedStateScript(_ store: ProgressStore) -> WKUserScript {
        WKUserScript(source: store.injectionScript(), injectionTime: .atDocumentStart, forMainFrameOnly: true)
    }

    func makeCoordinator() -> Coordinator {
        let coordinator = Coordinator(store: store, knownIDs: knownIDs)
        coordinator.onDiagnostic = onDiagnostic
        coordinator.onReady = onReady
        return coordinator
    }

    func makeUIView(context: Context) -> WKWebView {
        let content = WKUserContentController()
        content.addUserScript(Self.savedStateScript(store))
        // the proxy holds the coordinator weakly: the content controller retains its handlers
        content.add(WeakMessageHandler(context.coordinator), name: Self.handlerName)
        #if DEBUG
        if onDiagnostic != nil {
            content.addUserScript(WKUserScript(source: Self.diagnosticScript, injectionTime: .atDocumentStart, forMainFrameOnly: true))
            content.add(WeakMessageHandler(context.coordinator), name: Self.diagnosticHandler)
        }
        #endif

        let config = WKWebViewConfiguration()
        config.userContentController = content
        config.websiteDataStore = .nonPersistent()
        config.allowsInlineMediaPlayback = true

        let webView = WKWebView(frame: .zero, configuration: config)
        webView.navigationDelegate = context.coordinator
        webView.uiDelegate = context.coordinator
        webView.isOpaque = false
        webView.backgroundColor = UIColor(Theme.background)
        webView.scrollView.backgroundColor = UIColor(Theme.background)
        // the page pads itself with env(safe-area-inset-*) (viewport-fit=cover): an automatic inset on top of that
        // left a dead strip under the full-screen build mode
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        #if DEBUG
        webView.isInspectable = true
        #endif

        guard let page = Bundle.main.url(forResource: "guide", withExtension: "html", subdirectory: "Web") else {
            Self.log.fault("guide.html missing from the bundle")
            return webView
        }
        var parts = URLComponents(url: page, resolvingAgainstBaseURL: false)
        parts?.fragment = productID
        context.coordinator.pageURL = parts?.url ?? page
        context.coordinator.webRoot = page.deletingLastPathComponent().standardizedFileURL
        context.coordinator.loadPage(in: webView)
        return webView
    }

    func updateUIView(_ webView: WKWebView, context: Context) {}

    /// A save posted in the last instant before the screen closes can be lost; every earlier one is already on disk.
    static func dismantleUIView(_ webView: WKWebView, coordinator: Coordinator) {
        coordinator.readyTask?.cancel()
        webView.stopLoading()
        webView.configuration.userContentController.removeScriptMessageHandler(forName: handlerName)
        webView.configuration.userContentController.removeScriptMessageHandler(forName: diagnosticHandler)
        webView.configuration.userContentController.removeAllUserScripts()
        webView.navigationDelegate = nil
        webView.uiDelegate = nil
        // drops the page (and its WebGL context) now instead of whenever the view is deallocated
        webView.loadHTMLString("", baseURL: nil)
    }

    @MainActor
    final class Coordinator: NSObject, WKScriptMessageHandler, WKNavigationDelegate, WKUIDelegate {
        let store: ProgressStore
        let knownIDs: Set<String>
        var webRoot: URL?
        var pageURL: URL?
        var onDiagnostic: (@MainActor (String) -> Void)?
        var onReady: (@MainActor () -> Void)?
        /// Cancelled on teardown, so a page that finished just before the assistant opened cannot lift the next cover.
        var readyTask: Task<Void, Never>?

        /// A file load must restate its read access each time; a plain `reload()` can come back blank.
        func loadPage(in webView: WKWebView) {
            guard let page = pageURL else { return }
            webView.loadFileURL(page, allowingReadAccessTo: Self.readAccessRoot(for: page))
        }

        /// The folder WebKit may read: the page's own folder, spelled exactly as the page's path. Not `webRoot`:
        /// standardizing turns a device's `/private/var/...` bundle into `/var/...`, and WebKit then refuses the
        /// page as "outside the sandbox" (the simulator has no such link, so only a phone shows a blank guide).
        nonisolated static func readAccessRoot(for page: URL) -> URL {
            var parts = URLComponents(url: page, resolvingAgainstBaseURL: false)
            parts?.fragment = nil
            return (parts?.url ?? page).deletingLastPathComponent()
        }

        init(store: ProgressStore, knownIDs: Set<String>) {
            self.store = store
            self.knownIDs = knownIDs
        }

        func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
            if message.name == GuideWebView.diagnosticHandler, message.frameInfo.isMainFrame, let text = message.body as? String {
                onDiagnostic?(text)
                return
            }
            guard message.name == GuideWebView.handlerName, message.frameInfo.isMainFrame else { return }
            do {
                store.apply(try ProgressMessage.parse(message.body, knownIDs: knownIDs))
            } catch {
                GuideWebView.log.error("progress message refused: \(String(describing: error), privacy: .public)")
            }
        }

        func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction) async -> WKNavigationActionPolicy {
            guard let url = action.request.url else { return .cancel }
            switch Self.route(url, webRoot: webRoot) {
            case .allow: return .allow
            case .external:
                // only a tap opens Safari; a script-driven navigation is just cancelled
                if action.navigationType == .linkActivated { UIApplication.shared.open(url, options: [:], completionHandler: nil) }
                return .cancel
            case .refuse:
                return .cancel
            }
        }

        /// `target="_blank"` links: open in Safari, never a second web view.
        func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                     for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
            if let url = action.request.url, action.navigationType == .linkActivated,
               Self.route(url, webRoot: webRoot) == .external { UIApplication.shared.open(url) }
            return nil
        }

        func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
            // the scene builds right after load; a short wait lets its first frame land before the cover lifts
            readyTask?.cancel()
            readyTask = Task { @MainActor [weak self] in
                do { try await Task.sleep(for: .milliseconds(250)) } catch { return }
                self?.onReady?()
            }
        }

        func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: any Error) {
            report("load failed: \(error.localizedDescription)")
            onReady?()
        }

        func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: any Error) {
            report("load failed early: \(error.localizedDescription)")
            onReady?()
        }

        private func report(_ text: String) {
            GuideWebView.log.error("\(text, privacy: .public)")
            onDiagnostic?(text)
        }

        func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
            // iOS killed the page under memory pressure: reload it, progress comes back from the store
            report("guide content process terminated; reloading")
            webView.configuration.userContentController.removeAllUserScripts()
            webView.configuration.userContentController.addUserScript(GuideWebView.savedStateScript(store))
            loadPage(in: webView)
        }

        enum Route: Equatable { case allow, external, refuse }

        /// The only sites the guide links to: product pages, manuals and search.
        nonisolated static let externalHosts = ["ikea.com"]

        /// Bundled files under the web root load in place; https to an allowed host opens in Safari; the rest is refused.
        nonisolated static func route(_ url: URL, webRoot: URL?) -> Route {
            if url.isFileURL {
                guard let root = webRoot else { return .refuse }
                let path = url.standardizedFileURL.path
                return path.hasPrefix(root.path + "/") ? .allow : .refuse
            }
            if url.scheme == "about" && url.absoluteString == "about:blank" { return .allow }
            guard url.scheme == "https", let host = url.host()?.lowercased() else { return .refuse }
            let allowed = externalHosts.contains { host == $0 || host.hasSuffix("." + $0) }
            return allowed ? .external : .refuse
        }
    }
}

/// Breaks the retain cycle between `WKUserContentController` and the coordinator.
@MainActor
private final class WeakMessageHandler: NSObject, WKScriptMessageHandler {
    weak var target: WKScriptMessageHandler?
    init(_ target: WKScriptMessageHandler) { self.target = target }
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        target?.userContentController(controller, didReceive: message)
    }
}
