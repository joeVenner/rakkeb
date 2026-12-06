import Foundation

/// Where one product's build stands, as the guide reports it with every save.
struct ProductProgress: Codable, Equatable, Sendable {
    /// The step the guide is on, 0-based.
    let step: Int
    /// Steps fully ticked off.
    let done: Int
    /// Share of the build behind the user, 0...100.
    let pct: Int
    let started: Bool
}

/// A save posted by the guide's `progress` message handler: the guide's whole state (kept opaque, handed back to the
/// guide on the next launch) plus a per-product summary the native catalogue reads.
///
/// The web view is our own bundled page, but its messages are still treated as untrusted input: size-capped,
/// type-checked, and filtered to known product ids before anything is stored.
struct ProgressMessage: Equatable, Sendable {
    /// The guide's state as JSON (an object), stored and re-injected verbatim.
    let state: Data
    let summary: [String: ProductProgress]
    /// The product opened last, if the guide named a known one.
    let last: String?

    /// Far above a real save (22 products serialize to ~10 KB); anything bigger is refused, not truncated.
    static let maxBytes = 256 * 1024

    enum ParseError: Error, Equatable {
        case notAnObject
        case tooLarge(Int)
        case missingState
        case badSummary
    }

    /// Validates a `WKScriptMessage.body` (Foundation objects: dictionaries, arrays, strings, numbers).
    static func parse(_ body: Any, knownIDs: Set<String>) throws(ParseError) -> ProgressMessage {
        guard let object = body as? [String: Any], JSONSerialization.isValidJSONObject(object) else {
            throw .notAnObject
        }
        guard let whole = try? JSONSerialization.data(withJSONObject: object) else { throw .notAnObject }
        guard whole.count <= maxBytes else { throw .tooLarge(whole.count) }
        guard let stateObject = object["state"] as? [String: Any],
              let state = try? JSONSerialization.data(withJSONObject: stateObject, options: [.sortedKeys]) else {
            throw .missingState
        }
        struct Envelope: Decodable { let summary: [String: ProductProgress] }
        guard let envelope = try? JSONDecoder().decode(Envelope.self, from: whole) else { throw .badSummary }
        let summary = envelope.summary.filter { id, p in
            knownIDs.contains(id) && p.step >= 0 && p.done >= 0 && (0...100).contains(p.pct)
        }
        let last = (stateObject["last"] as? String).flatMap { knownIDs.contains($0) ? $0 : nil }
        return ProgressMessage(state: state, summary: summary, last: last)
    }
}
