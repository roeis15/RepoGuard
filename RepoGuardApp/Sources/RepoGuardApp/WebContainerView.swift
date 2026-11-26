import SwiftUI
import WebKit
import AppKit

struct WebContainerView: NSViewRepresentable {
    let url: URL
    @Binding var isLoading: Bool
    @Binding var colorSchemeChoice: String

    func makeCoordinator() -> Coordinator {
        Coordinator(self)
    }

    func makeNSView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.userContentController.add(context.coordinator, name: "themeChanged")
        let webView = WKWebView(frame: .zero, configuration: config)
        webView.navigationDelegate = context.coordinator
        webView.setValue(false, forKey: "drawsBackground")
     if #available(macOS 12.0, *) {
         webView.underPageBackgroundColor = NSColor.black
     }
     webView.wantsLayer = true
     webView.layer?.backgroundColor = NSColor.black.cgColor
     DispatchQueue.main.async {
         if let win = webView.window {
             win.appearance = NSAppearance(named: .darkAqua)
             win.backgroundColor = NSColor.black
             if let titlebarView = win.standardWindowButton(.closeButton)?.superview {
                 titlebarView.wantsLayer = true
                 titlebarView.layer?.backgroundColor = NSColor.black.cgColor
             }
             win.isOpaque = true
                win.contentView?.wantsLayer = true
                win.contentView?.layer?.backgroundColor = NSColor.black.cgColor
         }
     }
        context.coordinator.attach(webView: webView)
        webView.load(URLRequest(url: url))
        return webView
    }

    func updateNSView(_ webView: WKWebView, context: Context) {
     DispatchQueue.main.async {
         for win in NSApp.windows {
             win.appearance = NSAppearance(named: .darkAqua)
             win.titlebarAppearsTransparent = true
             win.titleVisibility = .visible
             win.styleMask.remove(.fullSizeContentView)
             win.backgroundColor = NSColor.black
             win.isOpaque = true
             win.contentView?.wantsLayer = true
             win.contentView?.layer?.backgroundColor = NSColor.black.cgColor
         }
     }

        if webView.url == nil {
            webView.load(URLRequest(url: url))
        }
    }

    final class Coordinator: NSObject, WKNavigationDelegate, WKScriptMessageHandler {
        private let parent: WebContainerView
        private weak var webView: WKWebView?
        private var didInitialLoad = false
        private var observers: [NSObjectProtocol] = []

        init(_ parent: WebContainerView) {
            self.parent = parent
        }

        func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
            if message.name == "themeChanged", let mode = message.body as? String {
            DispatchQueue.main.async {
                let appearance = NSAppearance(named: mode == "light" ? .aqua : .darkAqua)
                NSApp.appearance = appearance
                NSApp.windows.forEach { $0.appearance = appearance }
            }
            return
        }
        if false, let mode = message.body as? String {
                DispatchQueue.main.async {
                    self.parent.colorSchemeChoice = (mode == "light") ? "light" : "dark"
                }
            }
        }

        func attach(webView: WKWebView) {
            self.webView = webView
            let nc = NotificationCenter.default

            let resignObs = nc.addObserver(
                forName: NSApplication.didResignActiveNotification,
                object: nil,
                queue: .main
            ) { [weak self] _ in
                self?.setAnimationsPaused(true)
            }

            let activeObs = nc.addObserver(
                forName: NSApplication.didBecomeActiveNotification,
                object: nil,
                queue: .main
            ) { [weak self] _ in
                self?.setAnimationsPaused(false)
            }

            observers = [resignObs, activeObs]
        }

        deinit {
            for obs in observers {
                NotificationCenter.default.removeObserver(obs)
            }
        }

        private func setAnimationsPaused(_ paused: Bool) {
            let js = """
            (function() {
              let style = document.getElementById('repoguard-idle-pause');
              if (!style) {
                style = document.createElement('style');
                style.id = 'repoguard-idle-pause';
                document.head.appendChild(style);
              }
              style.textContent = '\(paused ? "*, *::before, *::after { animation-play-state: paused !important; transition: none !important; }" : "")';
              document.querySelectorAll('video').forEach(v => \(paused ? "v.pause()" : "v.play().catch(()=>{})"));
            })();
            """
            webView?.evaluateJavaScript(js, completionHandler: nil)
        }

        func webView(_ webView: WKWebView, didStartProvisionalNavigation navigation: WKNavigation!) {
            if !didInitialLoad {
                DispatchQueue.main.async { self.parent.isLoading = true }
            }
        }

        func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
            didInitialLoad = true
            DispatchQueue.main.async { self.parent.isLoading = false }
        }

        func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
            didInitialLoad = true
            DispatchQueue.main.async { self.parent.isLoading = false }
        }

        func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
            if !didInitialLoad {
                DispatchQueue.main.async { self.parent.isLoading = true }
            }
        }
    }
}
