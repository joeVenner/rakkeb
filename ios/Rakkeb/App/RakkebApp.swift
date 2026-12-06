import SwiftUI

@main
struct RakkebApp: App {
    @State private var model = AppModel.load()
    @State private var showsIntro = true

    var body: some Scene {
        WindowGroup {
            ZStack {
                Group {
                    switch model {
                    case .ready(let catalogue, let store):
                        CatalogueView(catalogue: catalogue, store: store)
                    case .failed(let message):
                        ContentUnavailableView("The catalogue could not be opened", systemImage: "shippingbox",
                                               description: Text(message))
                    }
                }
                .tint(Theme.accent)
                .accessibilityHidden(showsIntro)
                // a short intro on a cold start: long enough for the mark to assemble, never waiting on anything
                if showsIntro {
                    LaunchCover()
                        .transition(.opacity)
                        .zIndex(1)
                }
            }
            .task {
                try? await Task.sleep(for: .milliseconds(1100))
                withAnimation(.easeOut(duration: 0.4)) { showsIntro = false }
            }
            // renewals and purchases finished elsewhere arrive at any time: report them while the app runs
            .task {
                guard let config = RelayConfig.current, config.needsPlan else { return }
                await ProPurchases.observeUpdates(with: RelayClient(config: config))
            }
        }
    }
}

/// What the app needs at launch. A broken bundle shows an error screen instead of crashing.
enum AppModel {
    case ready(Catalogue, ProgressStore)
    case failed(String)

    @MainActor
    static func load() -> AppModel {
        do {
            let catalogue = try Catalogue.bundled()
            let store = ProgressStore(fileURL: try ProgressStore.defaultFileURL())
            return .ready(catalogue, store)
        } catch {
            return .failed("Reinstall the app. (\(error))")
        }
    }
}
