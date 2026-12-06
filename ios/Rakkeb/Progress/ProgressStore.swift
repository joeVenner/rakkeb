import Foundation
import Observation
import OSLog

/// Saved assembly progress, on the phone only: one JSON file in Application Support, written atomically.
/// Nothing is sent anywhere.
@MainActor
@Observable
final class ProgressStore {
    private(set) var summary: [String: ProductProgress] = [:]
    /// The product most recently worked on (opened while started), for the catalogue's continue card.
    private(set) var last: String?
    /// The guide's opaque state, injected back into the page as `window.rakkebSaved`.
    private(set) var guideState: Data?

    private let fileURL: URL
    private static let log = Logger(subsystem: "com.joevenner.rakkeb", category: "progress")

    /// On-disk shape. `version` lets a later app migrate or drop an old save instead of misreading it.
    struct Saved: Codable {
        static let currentVersion = 1
        let version: Int
        let state: Data
        let summary: [String: ProductProgress]
        let last: String?
    }

    init(fileURL: URL) {
        self.fileURL = fileURL
        load()
    }

    /// The store's default file: `Application Support/progress.json`.
    static func defaultFileURL() throws -> URL {
        let dir = try FileManager.default.url(for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: true)
        return dir.appending(path: "progress.json")
    }

    func progress(for id: String) -> ProductProgress? { summary[id] }

    /// Applies a validated save from the guide and writes it to disk.
    func apply(_ message: ProgressMessage) {
        summary = message.summary
        // the guide saves on every product open; only a build actually under way becomes the "continue" product
        if let id = message.last, message.summary[id]?.started == true { last = id }
        guideState = message.state
        let saved = Saved(version: Saved.currentVersion, state: message.state, summary: message.summary, last: last)
        do {
            let data = try JSONEncoder().encode(saved)
            try data.write(to: fileURL, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
        } catch {
            // progress stays in memory for this session; the next save tries again
            Self.log.error("progress not written: \(error.localizedDescription, privacy: .public)")
        }
    }

    /// The script the guide runs before its own code, so its synchronous `load()` sees the saved state.
    /// The state is JSON produced by `JSONSerialization` (never string-built), so it is a safe JS literal.
    func injectionScript() -> String {
        guard let state = guideState, let json = String(data: state, encoding: .utf8) else {
            return "window.rakkebSaved = null;"
        }
        return "window.rakkebSaved = \(json);"
    }

    private func load() {
        guard FileManager.default.fileExists(atPath: fileURL.path) else { return }
        do {
            let saved = try JSONDecoder().decode(Saved.self, from: Data(contentsOf: fileURL))
            guard saved.version == Saved.currentVersion,
                  (try? JSONSerialization.jsonObject(with: saved.state)) is [String: Any] else {
                Self.log.error("progress file has an unknown shape; starting fresh")
                return
            }
            summary = saved.summary
            last = saved.last
            guideState = saved.state
        } catch {
            Self.log.error("progress file unreadable; starting fresh: \(error.localizedDescription, privacy: .public)")
        }
    }
}
