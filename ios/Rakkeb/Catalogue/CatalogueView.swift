import SwiftUI

/// The native catalogue: continue the last build, filter by room, search by name or article number.
struct CatalogueView: View {
    let catalogue: Catalogue
    let store: ProgressStore

    @State private var query = ""
    @State private var room: String?
    @State private var path: [Product] = []
    @FocusState private var isSearching: Bool

    private var roomOrder: [String] {
        var seen = Set<String>()
        return catalogue.products.map(\.room).filter { seen.insert($0).inserted }
    }

    private var shown: [Product] {
        catalogue.products.filter { p in
            (room == nil || p.room == room) && p.matches(query, roomLabel: catalogue.roomLabel(p.room))
        }
    }

    private var resume: Product? {
        guard let id = store.last, let p = store.progress(for: id), p.started, p.pct < 100 else { return nil }
        return catalogue.products.first { $0.id == id }
    }

    var body: some View {
        NavigationStack(path: $path) {
            ScrollViewReader { scroller in
                ScrollView {
                    VStack(alignment: .leading, spacing: 20) {
                        BrandBar()
                        HomeHero(count: catalogue.products.count)
                        SearchField(text: $query, isFocused: $isSearching)
                            .id("search")
                        RoomButtons(rooms: roomOrder.map { ($0, catalogue.roomLabel($0), count(in: $0)) }, selected: room) { picked in
                            // same as the chips: a second tap clears the room
                            room = (room == picked ? nil : picked)
                            isSearching = false
                            guard room != nil else { return }
                            withAnimation(.easeInOut(duration: 0.4)) { scroller.scrollTo("pieces", anchor: .top) }
                        }
                        if query.isEmpty {
                            if let product = resume { ResumeCard(product: product, progress: store.progress(for: product.id)) { path.append(product) } }
                            if hasAssistant { AssistantCard() }
                            HowItWorks()
                            sectionTitle("All pieces")
                        }
                        // the scroll target sits on the chips, which are always there, also mid-search
                        rooms.id("pieces")
                        grid
                        footer
                    }
                    .padding(.horizontal, Theme.gutter)
                    .padding(.bottom, 32)
                }
                // typing keeps the field in view, with the results right under it
                .onChange(of: isSearching) { _, focused in
                    if focused { withAnimation(.easeInOut(duration: 0.3)) { scroller.scrollTo("search", anchor: .top) } }
                }
            }
            .background(Theme.background)
            .scrollDismissesKeyboard(.immediately)
            .toolbar(.hidden, for: .navigationBar)
            .navigationDestination(for: Product.self) { GuideScreen(product: $0, catalogue: catalogue, store: store) }
        }
        #if DEBUG
        // simulator checks: `simctl launch … -openProduct lack` opens a guide without tapping
        .onAppear {
            if path.isEmpty, let id = UserDefaults.standard.string(forKey: "openProduct"),
               let p = catalogue.products.first(where: { $0.id == id }) { path = [p] }
        }
        #endif
    }

    /// The live call needs a relay; builds without one do not advertise it.
    private let hasAssistant = RelayConfig.current != nil

    private func count(in room: String) -> Int { catalogue.products.filter { $0.room == room }.count }

    private func sectionTitle(_ title: String) -> some View {
        Text(title)
            .font(Theme.text(20, .semibold, relativeTo: .title3))
            .foregroundStyle(Theme.ink)
            .tracking(-0.3)
            .padding(.top, 12)
            .accessibilityAddTraits(.isHeader)
    }

    private var rooms: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 8) {
                RoomChip(label: catalogue.roomLabel("all"), isOn: room == nil) { room = nil }
                ForEach(roomOrder, id: \.self) { r in
                    RoomChip(label: catalogue.roomLabel(r), isOn: room == r) { room = (room == r ? nil : r) }
                }
            }
        }
        .scrollClipDisabled()
    }

    @ViewBuilder private var grid: some View {
        if shown.isEmpty {
            EmptySearch(query: query)
        } else {
            LazyVGrid(columns: [GridItem(.flexible(), spacing: 12), GridItem(.flexible(), spacing: 12)], spacing: 12) {
                ForEach(shown) { p in
                    NavigationLink(value: p) { ProductCard(product: p, progress: store.progress(for: p.id)) }
                        .buttonStyle(PressStyle())
                }
            }
        }
    }

    private var footer: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text("IKEA Morocco prices, November 2026. For reference only.")
            Text("Not affiliated with IKEA. Illustrations recreated from the official manuals.")
        }
        .font(Theme.text(12, relativeTo: .caption))
        .foregroundStyle(Theme.muted)
        .padding(.top, 8)
    }
}

private struct RoomChip: View {
    let label: String
    let isOn: Bool
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            Text(label)
                .font(Theme.text(14, .medium, relativeTo: .subheadline))
                .padding(.horizontal, 14)
                .frame(minHeight: 36)
                .foregroundStyle(isOn ? Theme.paper : Theme.ink)
                .background(isOn ? Theme.ink : Theme.paper, in: .rect(cornerRadius: 8))
                .overlay { RoundedRectangle(cornerRadius: 8).strokeBorder(isOn ? .clear : Theme.line) }
        }
        .buttonStyle(PressStyle())
        .accessibilityAddTraits(isOn ? .isSelected : [])
    }
}

/// A slight press-in, like the web's `:active` state.
struct PressStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .scaleEffect(configuration.isPressed ? 0.98 : 1)
            .animation(.spring(duration: 0.25), value: configuration.isPressed)
    }
}
