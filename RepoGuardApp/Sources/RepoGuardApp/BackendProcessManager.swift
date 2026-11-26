import Foundation

final class BackendProcessManager {
    private var backendProcess: Process?
    private let projectRoot: URL
    private let port: Int

    init(projectRoot: URL, port: Int = 8000) {
        self.projectRoot = projectRoot
        self.port = port
    }

    func startIfNeeded() {
        if let proc = backendProcess, proc.isRunning {
            return
        }

        let backendDir = projectRoot.appendingPathComponent("backend")
        let backendVenvUvicorn = backendDir.appendingPathComponent(".venv/bin/uvicorn")
        let rootVenvUvicorn = projectRoot.appendingPathComponent(".venv/bin/uvicorn")
        let bundledToolsPath = Bundle.main.bundleURL.appendingPathComponent("Contents/Resources/tools").path
        let fm = FileManager.default

        let process = Process()
        process.currentDirectoryURL = backendDir

        var env = ProcessInfo.processInfo.environment
        let extraPaths = [
            bundledToolsPath,
            "/opt/homebrew/bin",
            "/opt/homebrew/sbin",
            "/usr/local/bin",
            "/usr/bin",
            "/bin",
            "\(fm.homeDirectoryForCurrentUser.path)/.local/bin"
        ]
        let existingPath = env["PATH"] ?? ""
        env["PATH"] = (extraPaths + [existingPath]).filter { !$0.isEmpty }.joined(separator: ":")
        env["REPOGUARD_BUNDLED_TOOLS"] = bundledToolsPath
        env["REPOGUARD_FRONTEND_DIR"] = projectRoot.appendingPathComponent("out").path
        process.environment = env

        if fm.isExecutableFile(atPath: backendVenvUvicorn.path) {
            process.executableURL = backendVenvUvicorn
            process.arguments = ["app.main:app", "--host", "127.0.0.1", "--port", "\(port)"]
        } else if fm.isExecutableFile(atPath: rootVenvUvicorn.path) {
            process.executableURL = rootVenvUvicorn
            process.arguments = ["app.main:app", "--host", "127.0.0.1", "--port", "\(port)"]
        } else {
            process.executableURL = URL(fileURLWithPath: "/usr/bin/env")
            process.arguments = ["uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", "\(port)"]
        }

        process.standardOutput = FileHandle.nullDevice
        process.standardError = FileHandle.nullDevice

        do {
            try process.run()
            self.backendProcess = process
        } catch {
            // Backend startup error
        }
    }

    func stop() {
        guard let proc = backendProcess else { return }
        if proc.isRunning {
            proc.terminate()
            proc.waitUntilExit()
        }
        backendProcess = nil
    }
}
