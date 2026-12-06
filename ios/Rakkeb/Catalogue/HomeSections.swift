import SwiftUI

/// The top of the home page: the drawing, what the app does, and how many pieces it covers.
struct HomeHero: View {
    let count: Int

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            Illustration(name: "hero")
                // reserve the drawing's space before it decodes, so the text below never jumps
                .aspectRatio(1200.0 / 697.0, contentMode: .fit)
                .frame(maxWidth: .infinity)
                .padding(.horizontal, 4)
            Text("\(count) pieces · 3D guides · offline")
                .font(Theme.mono(12, relativeTo: .caption))
                .foregroundStyle(Theme.accent)
            Text("Build it right, one step at a time.")
                .font(Theme.text(32, .semibold, relativeTo: .largeTitle))
                .foregroundStyle(Theme.ink)
                .tracking(-0.9)
                .accessibilityAddTraits(.isHeader)
            Text("Find your piece by name or the article number on the box, watch it come together in 3D, then follow each step with its parts and tools.")
                .font(Theme.text(16, relativeTo: .body))
                .foregroundStyle(Theme.ink2)
                .lineSpacing(3)
                .fixedSize(horizontal: false, vertical: true)
        }
        .padding(.top, 4)
    }
}

/// The live call, introduced where people first look. It starts from a guide, so this card only explains.
struct AssistantCard: View {
    @Environment(\.dynamicTypeSize) private var typeSize

    var body: some View {
        HStack(alignment: .center, spacing: 14) {
            VStack(alignment: .leading, spacing: 6) {
                Text("Stuck on a step")
                    .font(Theme.mono(11.5, relativeTo: .caption))
                    .foregroundStyle(Theme.accent)
                Text("Show it and ask")
                    .font(Theme.text(18, .semibold, relativeTo: .headline))
                    .foregroundStyle(Theme.ink)
                Text("Open a guide, tap the camera and talk. The assistant sees your parts and answers out loud.")
                    .font(Theme.text(14, relativeTo: .subheadline))
                    .foregroundStyle(Theme.ink2)
                    .fixedSize(horizontal: false, vertical: true)
            }
            Spacer(minLength: 0)
            // at the largest text sizes the words need the whole width
            if !typeSize.isAccessibilitySize {
                Illustration(name: "call")
                    .frame(width: 104, height: 104)
            }
        }
        .padding(16)
        .background(Theme.accentSoft.opacity(0.55), in: .rect(cornerRadius: Theme.radius))
        .overlay { RoundedRectangle(cornerRadius: Theme.radius).strokeBorder(Theme.accent.opacity(0.18)) }
        .accessibilityElement(children: .combine)
    }
}

/// Three numbered lines, no cards: what a guide gives you.
struct HowItWorks: View {
    @ScaledMetric(relativeTo: .footnote) private var numberWidth: CGFloat = 24
    private let steps: [(title: String, body: String)] = [
        ("Find it", "Search by name, or type the article number printed on the box."),
        ("Watch it", "A 3D demo shows the whole build before you open a single bag."),
        ("Build it", "One step at a time, with the parts and tools each step needs. Your place is saved."),
    ]

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            ForEach(Array(steps.enumerated()), id: \.offset) { index, step in
                HStack(alignment: .firstTextBaseline, spacing: 14) {
                    Text(String(format: "%02d", index + 1))
                        .font(Theme.mono(13, medium: true, relativeTo: .footnote))
                        .foregroundStyle(Theme.accent)
                        .frame(width: numberWidth, alignment: .leading)
                        .accessibilityHidden(true)
                    VStack(alignment: .leading, spacing: 3) {
                        Text(step.title)
                            .font(Theme.text(16, .semibold, relativeTo: .headline))
                            .foregroundStyle(Theme.ink)
                        Text(step.body)
                            .font(Theme.text(14, relativeTo: .subheadline))
                            .foregroundStyle(Theme.muted)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                }
                .padding(.vertical, 12)
                .accessibilityElement(children: .ignore)
                .accessibilityLabel("Step \(index + 1): \(step.title). \(step.body)")
                if index < steps.count - 1 { Divider().overlay(Theme.line) }
            }
        }
        .padding(.top, 4)
    }
}

/// No match: the empty box, and what to try instead.
struct EmptySearch: View {
    let query: String

    var body: some View {
        VStack(spacing: 12) {
            Illustration(name: "empty")
                .frame(width: 170, height: 160)
            Text("Nothing matches “\(query)”")
                .font(Theme.text(17, .semibold, relativeTo: .headline))
                .foregroundStyle(Theme.ink)
                .multilineTextAlignment(.center)
            Text("Check the name, or type the article number from the box, like 204.871.75.")
                .font(Theme.text(14, relativeTo: .subheadline))
                .foregroundStyle(Theme.muted)
                .multilineTextAlignment(.center)
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 28)
        .accessibilityElement(children: .combine)
    }
}

/// The app's name, large, as its wordmark: the home page's own top bar (the system bar is hidden there).
struct BrandBar: View {
    var body: some View {
        HStack {
            Wordmark(size: 30)
            Spacer()
        }
        .padding(.top, 6)
        .accessibilityAddTraits(.isHeader)
    }
}

/// The search, in the page under the headline: large, on paper, with a clear button.
struct SearchField: View {
    @Binding var text: String
    var isFocused: FocusState<Bool>.Binding

    var body: some View {
        HStack(spacing: 10) {
            Image(systemName: "magnifyingglass")
                .font(.system(size: 17, weight: .medium))
                .foregroundStyle(Theme.muted)
                .accessibilityHidden(true)
            TextField("Name or article number", text: $text)
                .font(Theme.text(17, relativeTo: .body))
                .foregroundStyle(Theme.ink)
                .focused(isFocused)
                .submitLabel(.search)
                .onSubmit { isFocused.wrappedValue = false }
                .autocorrectionDisabled()
                .textInputAutocapitalization(.never)
            if !text.isEmpty {
                Button { text = "" } label: {
                    Image(systemName: "xmark.circle.fill").font(.system(size: 17)).foregroundStyle(Theme.muted)
                }
                .accessibilityLabel("Clear the search")
            }
        }
        .padding(.horizontal, 16)
        .frame(minHeight: 54)
        .background(Theme.paper, in: .rect(cornerRadius: 14))
        .overlay { RoundedRectangle(cornerRadius: 14).strokeBorder(isFocused.wrappedValue ? Theme.accent.opacity(0.6) : Theme.line) }
        .shadow(color: Theme.ink.opacity(0.05), radius: 10, y: 4)
        .contentShape(.rect)
        .onTapGesture { isFocused.wrappedValue = true }
        .accessibilityElement(children: .contain)
    }
}

/// One button per room, with how many pieces it holds: a shortcut into the filtered list.
struct RoomButtons: View {
    let rooms: [(id: String, label: String, count: Int)]
    let selected: String?
    let onPick: (String) -> Void

    var body: some View {
        HStack(spacing: 10) {
            ForEach(rooms, id: \.id) { room in
                Button { onPick(room.id) } label: {
                    VStack(alignment: .leading, spacing: 8) {
                        Image(systemName: Self.symbol(for: room.id))
                            .font(.system(size: 18, weight: .medium))
                            .foregroundStyle(Theme.accent)
                            // symbols differ in height: a fixed box keeps the labels on one line across buttons
                            .frame(height: 22, alignment: .leading)
                        VStack(alignment: .leading, spacing: 1) {
                            Text(room.label)
                                .font(Theme.text(14, .medium, relativeTo: .subheadline))
                                .foregroundStyle(Theme.ink)
                                .lineLimit(1)
                                .minimumScaleFactor(0.8)
                            Text(Self.pieces(room.count))
                                .font(Theme.mono(11, relativeTo: .caption))
                                .foregroundStyle(Theme.muted)
                        }
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(12)
                    .background(selected == room.id ? Theme.accentSoft.opacity(0.6) : Theme.paper, in: .rect(cornerRadius: Theme.radius))
                    .overlay {
                        RoundedRectangle(cornerRadius: Theme.radius)
                            .strokeBorder(selected == room.id ? Theme.accent : Theme.line.opacity(0.7), lineWidth: selected == room.id ? 1.5 : 1)
                    }
                }
                .buttonStyle(PressStyle())
                .accessibilityLabel("\(room.label), \(Self.pieces(room.count))")
                .accessibilityAddTraits(selected == room.id ? .isSelected : [])
            }
        }
    }

    static func pieces(_ count: Int) -> String { count == 1 ? "1 piece" : "\(count) pieces" }

    static func symbol(for room: String) -> String {
        switch room {
        case "cuisine": "fork.knife"
        case "salon": "sofa"
        case "chambre": "bed.double"
        default: "square.grid.2x2"
        }
    }
}
