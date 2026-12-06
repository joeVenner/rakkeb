import SwiftUI
import UIKit

/// A drawn illustration from `Art/<name>.png` (transparent, made for the paper background), decoded off the main
/// thread. Decorative: hidden from VoiceOver.
struct Illustration: View {
    let name: String
    @State private var image: UIImage?

    var body: some View {
        ZStack {
            if let image {
                Image(uiImage: image).resizable().scaledToFit()
                    .transition(.opacity)
            }
        }
        .animation(.easeOut(duration: 0.35), value: image != nil)
        .accessibilityHidden(true)
        .task(id: name) { image = await Self.load(name) }
    }

    nonisolated static func load(_ name: String) async -> UIImage? {
        guard let url = Bundle.main.url(forResource: name, withExtension: "png", subdirectory: "Art") else { return nil }
        return await Task.detached(priority: .utility) { UIImage(contentsOfFile: url.path)?.preparingForDisplay() }.value
    }
}
