// swift-tools-version: 5.9
import PackageDescription

let package = Package(
    name: "RepoGuardApp",
    platforms: [
        .macOS(.v13)
    ],
    products: [
        .executable(name: "RepoGuard", targets: ["RepoGuardApp"])
    ],
    targets: [
        .executableTarget(
            name: "RepoGuardApp",
            path: "Sources/RepoGuardApp"
        )
    ]
)
