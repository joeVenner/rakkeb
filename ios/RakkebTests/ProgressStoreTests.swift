import Foundation
import JavaScriptCore
import Testing
@testable import Rakkeb

@MainActor
struct ProgressStoreTests {
    let file = FileManager.default.temporaryDirectory.appending(path: "progress-\(UUID().uuidString).json")

    func save() throws -> ProgressMessage {
        try ProgressMessage.parse([
            "state": ["lang": "en", "last": "lack"],
            "summary": ["lack": ["step": 1, "done": 1, "pct": 20, "started": true]],
        ], knownIDs: ["lack"])
    }

    @Test func startsEmptyWithoutAFile() {
        let store = ProgressStore(fileURL: file)
        #expect(store.summary.isEmpty)
        #expect(store.last == nil)
        #expect(store.injectionScript() == "window.rakkebSaved = null;")
    }

    @Test func persistsAndReloads() throws {
        defer { try? FileManager.default.removeItem(at: file) }
        ProgressStore(fileURL: file).apply(try save())
        let reloaded = ProgressStore(fileURL: file)
        #expect(reloaded.progress(for: "lack")?.pct == 20)
        #expect(reloaded.last == "lack")
        #expect(reloaded.injectionScript().hasPrefix("window.rakkebSaved = {"))
    }

    @Test func continueCardFollowsTheLastStartedBuild() throws {
        defer { try? FileManager.default.removeItem(at: file) }
        let store = ProgressStore(fileURL: file)
        let ids: Set<String> = ["lack", "billy40"]
        func open(_ id: String, lackStarted: Bool) throws -> ProgressMessage {
            try ProgressMessage.parse(["state": ["last": id], "summary": [
                "lack": ["step": 1, "done": 0, "pct": 20, "started": lackStarted],
                "billy40": ["step": 0, "done": 0, "pct": 0, "started": false],
            ]], knownIDs: ids)
        }
        store.apply(try open("lack", lackStarted: true))
        store.apply(try open("billy40", lackStarted: true))   // only looked at
        #expect(store.last == "lack")
    }

    @Test func startsFreshFromACorruptFile() throws {
        defer { try? FileManager.default.removeItem(at: file) }
        try Data("{not json".utf8).write(to: file)
        #expect(ProgressStore(fileURL: file).summary.isEmpty)
    }

    @Test func startsFreshFromAnUnknownVersion() throws {
        defer { try? FileManager.default.removeItem(at: file) }
        let saved = ProgressStore.Saved(version: 99, state: Data("{}".utf8), summary: [:], last: nil)
        try JSONEncoder().encode(saved).write(to: file)
        #expect(ProgressStore(fileURL: file).guideState == nil)
    }

    @Test func injectionScriptRoundTripsHostileStrings() throws {
        defer { try? FileManager.default.removeItem(at: file) }
        let hostile = "\";alert(1);//\u{2028}</script>"
        let store = ProgressStore(fileURL: file)
        store.apply(try ProgressMessage.parse(["state": ["note": hostile], "summary": [String: Any]()], knownIDs: []))
        // run the script as the page would: it must parse and hand back exactly the stored string
        let js = try #require(JSContext())
        js.evaluateScript("var window = {};")
        js.evaluateScript(store.injectionScript())
        #expect(js.exception == nil)
        #expect(js.evaluateScript("window.rakkebSaved.note")?.toString() == hostile)
    }
}
