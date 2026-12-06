import Foundation

/// One product of the catalogue, as exported from `demo/src/catalogue*.js` by `demo/tools/export-catalogue.mjs`.
struct Product: Codable, Identifiable, Hashable, Sendable {
    let id: String
    let name: String
    let article: String
    let room: String
    let price: Double
    let minutes: Int
    let kind: String
    let dims: String
    let level: String
    let steps: Int
    /// One English title per step, for the Pro screen's step card.
    let stepTitles: [String]
    let url: URL?
    let pdf: URL?

    /// "199 MAD" or "69,90 MAD", as the web guide formats it.
    var priceLabel: String {
        let whole = price.rounded() == price
        let number = whole ? String(Int(price)) : String(format: "%.2f", price).replacingOccurrences(of: ".", with: ",")
        return "\(number) MAD"
    }

    /// True when `query` is an article number (digits, any separators) or every word of it matches the name, kind or
    /// room label. "ae" also matches "ä" (BEKVÄM is written "bekvaem" in shop URLs).
    func matches(_ query: String, roomLabel: String) -> Bool {
        let trimmed = query.trimmingCharacters(in: .whitespaces)
        if trimmed.isEmpty { return true }
        let isNumeric = trimmed.allSatisfy { $0.isNumber || $0 == "." || $0 == " " || $0 == "-" }
        if isNumeric {
            let digits = trimmed.filter(\.isNumber)
            return digits.count > 2 && article.filter(\.isNumber).contains(digits)
        }
        let haystack = Self.fold([name, kind, roomLabel, article].joined(separator: " "))
        return trimmed.split(whereSeparator: \.isWhitespace).allSatisfy { haystack.contains(Self.fold(String($0))) }
    }

    private static func fold(_ s: String) -> String {
        s.lowercased().replacingOccurrences(of: "ä", with: "ae").replacingOccurrences(of: "ö", with: "oe")
            .folding(options: [.diacriticInsensitive], locale: nil)
    }
}

/// The exported file: products in catalogue order plus the room labels.
struct Catalogue: Codable, Sendable {
    let version: Int
    let rooms: [String: String]
    let products: [Product]

    enum LoadError: Error, Equatable {
        case missing
        case unsupportedVersion(Int)
        case empty
        case inconsistent(String)
    }

    static let supportedVersion = 1

    /// Decodes and validates a catalogue; throws instead of showing a half-empty list.
    static func decode(_ data: Data) throws -> Catalogue {
        let catalogue = try JSONDecoder().decode(Catalogue.self, from: data)
        guard catalogue.version == supportedVersion else { throw LoadError.unsupportedVersion(catalogue.version) }
        guard !catalogue.products.isEmpty else { throw LoadError.empty }
        if let bad = catalogue.products.first(where: { $0.stepTitles.count != $0.steps || $0.steps < 1 }) {
            throw LoadError.inconsistent(bad.id)
        }
        return catalogue
    }

    /// The catalogue shipped in the app bundle (`Web/products.json`).
    static func bundled(in bundle: Bundle = .main) throws -> Catalogue {
        guard let url = bundle.url(forResource: "products", withExtension: "json", subdirectory: "Web") else {
            throw LoadError.missing
        }
        return try decode(Data(contentsOf: url))
    }

    func roomLabel(_ room: String) -> String { rooms[room] ?? room.capitalized }
}
