import SwiftUI
import AppKit

struct MainWindowView: View {
    @State private var isLoading = false
    @State private var backendReady = false
    @AppStorage("repoguard_color_scheme") private var colorSchemeChoice: String = "dark"
    private let targetURL = URL(string: "http://127.0.0.1:8000")!
    private let healthURL = URL(string: "http://127.0.0.1:8000/health")!

    private var activeScheme: ColorScheme {
        colorSchemeChoice == "light" ? .light : .dark
    }

    var body: some View {
        ZStack {
            if activeScheme == .dark {
                Color(red: 0.02, green: 0.03, blue: 0.05)
                        } else {
                Color(red: 0.95, green: 0.96, blue: 0.98)
                        }

            if backendReady {
                WebContainerView(url: targetURL, isLoading: $isLoading, colorSchemeChoice: $colorSchemeChoice)
                        }

            if false {
                VStack(spacing: 10) {
                    ProgressView()
                        .controlSize(.regular)
                        .font(.system(size: 13, weight: .medium))
                        .foregroundColor(activeScheme == .dark ? .white.opacity(0.8) : .black.opacity(0.8))
                }
                .padding(20)
                .background(.ultraThinMaterial)
                .cornerRadius(14)
            }
        }
        .frame(minWidth: 680, idealWidth: 1200, minHeight: 460, idealHeight: 780)
        .preferredColorScheme(activeScheme)
        .onAppear {
            waitForBackend()
        }
    }

    private func waitForBackend() {
        var req = URLRequest(url: healthURL)
        req.timeoutInterval = 1.0

        URLSession.shared.dataTask(with: req) { _, response, _ in
            if let http = response as? HTTPURLResponse, http.statusCode == 200 {
                DispatchQueue.main.async {
                    self.backendReady = true
                }
            } else {
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.4) {
                    self.waitForBackend()
                }
            }
        }.resume()
    
        .background(Color.black)
        .ignoresSafeArea()
        .preferredColorScheme(.dark)
        .onAppear {
            NSApp.appearance = NSAppearance(named: .darkAqua)
            for win in NSApp.windows {
                win.appearance = NSAppearance(named: .darkAqua)
                win.titlebarAppearsTransparent = true
                win.titleVisibility = .visible
                win.styleMask.remove(.fullSizeContentView)
                win.backgroundColor = NSColor.black
            }
        }
    }
}
