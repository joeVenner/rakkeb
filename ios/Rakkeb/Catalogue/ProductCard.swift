import SwiftUI
import UIKit

struct ProductCard: View {
    let product: Product
    let progress: ProductProgress?

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Thumbnail(id: product.id)
                .aspectRatio(4 / 3, contentMode: .fit)
                .overlay(alignment: .bottom) {
                    if let p = progress, p.started { ProgressBar(pct: p.pct).padding(8) }
                }
            VStack(alignment: .leading, spacing: 4) {
                Text(product.name)
                    .font(Theme.text(15, .semibold, relativeTo: .headline))
                    .foregroundStyle(Theme.ink)
                    .lineLimit(1)
                Text(product.kind)
                    .font(Theme.text(13, relativeTo: .subheadline))
                    .foregroundStyle(Theme.muted)
                    .lineLimit(1)
                HStack {
                    Text(product.priceLabel)
                    Spacer(minLength: 4)
                    Text("\(product.minutes) min")
                }
                .font(Theme.mono(11.5, relativeTo: .caption))
                .foregroundStyle(Theme.ink2)
                .padding(.top, 2)
            }
            .padding(10)
        }
        .background(Theme.paper)
        // the thumbnail is square-cornered: clip the whole card, or its corners show past the rounded border
        .clipShape(.rect(cornerRadius: Theme.radius))
        .overlay { RoundedRectangle(cornerRadius: Theme.radius).strokeBorder(Theme.line.opacity(0.7)) }
        .contentShape(.rect(cornerRadius: Theme.radius))
        .accessibilityElement(children: .combine)
        .accessibilityLabel("\(product.name), \(product.kind), \(product.priceLabel)\(progress?.started == true ? ", \(progress!.pct) percent done" : "")")
    }
}

struct ResumeCard: View {
    let product: Product
    let progress: ProductProgress?
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            HStack(spacing: 12) {
                Thumbnail(id: product.id)
                    .frame(width: 72, height: 54)
                    .clipShape(.rect(cornerRadius: 8))
                VStack(alignment: .leading, spacing: 4) {
                    Text("Continue \(product.name)")
                        .font(Theme.text(15, .semibold, relativeTo: .headline))
                        .foregroundStyle(Theme.ink)
                    if let p = progress {
                        Text("Step \(min(p.step + 1, product.steps)) of \(product.steps)")
                            .font(Theme.mono(12, relativeTo: .caption))
                            .foregroundStyle(Theme.muted)
                        ProgressBar(pct: p.pct)
                    }
                }
                Spacer(minLength: 0)
                Image(systemName: "arrow.right")
                    .font(.system(size: 14, weight: .semibold))
                    .foregroundStyle(Theme.paper)
                    .frame(width: 32, height: 32)
                    .background(Theme.accent, in: .rect(cornerRadius: 6))
            }
            .padding(12)
            .background(Theme.paper, in: .rect(cornerRadius: Theme.radius))
            .overlay { RoundedRectangle(cornerRadius: Theme.radius).strokeBorder(Theme.line.opacity(0.7)) }
        }
        .buttonStyle(PressStyle())
    }
}

struct ProgressBar: View {
    let pct: Int
    var body: some View {
        Capsule()
            .fill(Theme.sand)
            .frame(height: 4)
            .overlay(alignment: .leading) {
                GeometryReader { g in Capsule().fill(Theme.accent).frame(width: g.size.width * CGFloat(min(max(pct, 0), 100)) / 100) }
            }
            .accessibilityHidden(true)
    }
}

/// A catalogue thumbnail from `Thumbs/<id>.jpg`, decoded off the main thread and not kept in the global image cache.
struct Thumbnail: View {
    let id: String
    @State private var image: UIImage?

    var body: some View {
        ZStack {
            Theme.sand.opacity(0.5)
            if let image {
                Image(uiImage: image).resizable().scaledToFill()
            }
        }
        .clipped()
        .task(id: id) { image = await Self.load(id) }
    }

    nonisolated static func load(_ id: String) async -> UIImage? {
        guard let url = Bundle.main.url(forResource: id, withExtension: "jpg", subdirectory: "Thumbs") else { return nil }
        return await Task.detached(priority: .utility) { UIImage(contentsOfFile: url.path)?.preparingForDisplay() }.value
    }
}
