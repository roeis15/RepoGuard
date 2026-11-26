import SwiftUI
import AppKit

final class AppDelegate: NSObject, NSApplicationDelegate {
    private var backendManager: BackendProcessManager?

    func applicationDidFinishLaunching(_ notification: Notification) {
        NSApp.setActivationPolicy(.regular)
        NSApp.activate(ignoringOtherApps: true)

        let fm = FileManager.default
        let home = fm.homeDirectoryForCurrentUser
        let newRoot = home.appendingPathComponent("Documents/APP👨🏼‍💻/repoguard🛸/repoguard-enterprise")
        let fallbackRoot = home.appendingPathComponent("repoguard-enterprise")
        let projectRoot = fm.fileExists(atPath: newRoot.appendingPathComponent("backend").path) ? newRoot : fallbackRoot

        let manager = BackendProcessManager(projectRoot: projectRoot, port: 8000)
        manager.startIfNeeded()
        self.backendManager = manager
    }

    func applicationWillTerminate(_ notification: Notification) {
        backendManager?.stop()
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool {
        return true
    }
}

@main
struct RepoGuardApp: App {
    @NSApplicationDelegateAdaptor(AppDelegate.self) var appDelegate

    var body: some Scene {
        WindowGroup {
            // Force native dark titlebar
            MainWindowView()
        }
    }
}
