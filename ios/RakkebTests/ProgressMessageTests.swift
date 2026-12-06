import Foundation
import Testing
@testable import Rakkeb

struct ProgressMessageTests {
    let ids: Set<String> = ["lack", "billy40"]

    func body(summary: [String: Any] = ["lack": ["step": 2, "done": 1, "pct": 40, "started": true]],
              state: Any = ["lang": "en", "last": "lack", "by": ["lack": ["step": 2]]]) -> [String: Any] {
        ["state": state, "summary": summary]
    }

    @Test func parsesAValidSave() throws {
        let m = try ProgressMessage.parse(body(), knownIDs: ids)
        #expect(m.summary["lack"] == ProductProgress(step: 2, done: 1, pct: 40, started: true))
        #expect(m.last == "lack")
        let state = try #require(try JSONSerialization.jsonObject(with: m.state) as? [String: Any])
        #expect(state["lang"] as? String == "en")
    }

    @Test func dropsUnknownProductsAndOutOfRangeValues() throws {
        let m = try ProgressMessage.parse(body(summary: [
            "lack": ["step": 0, "done": 0, "pct": 101, "started": false],
            "billy40": ["step": -1, "done": 0, "pct": 10, "started": true],
            "evil": ["step": 1, "done": 0, "pct": 10, "started": true],
        ]), knownIDs: ids)
        #expect(m.summary.isEmpty)
    }

    @Test func ignoresAnUnknownLastProduct() throws {
        let m = try ProgressMessage.parse(body(state: ["last": "<script>"]), knownIDs: ids)
        #expect(m.last == nil)
    }

    @Test func refusesNonObjects() {
        #expect(throws: ProgressMessage.ParseError.notAnObject) { try ProgressMessage.parse("hi", knownIDs: ids) }
        #expect(throws: ProgressMessage.ParseError.notAnObject) { try ProgressMessage.parse([1, 2], knownIDs: ids) }
    }

    @Test func refusesAMissingState() {
        #expect(throws: ProgressMessage.ParseError.missingState) {
            try ProgressMessage.parse(["summary": [String: Any]()], knownIDs: ids)
        }
        #expect(throws: ProgressMessage.ParseError.missingState) {
            try ProgressMessage.parse(body(state: "not an object"), knownIDs: ids)
        }
    }

    @Test func refusesAMalformedSummary() {
        #expect(throws: ProgressMessage.ParseError.badSummary) {
            try ProgressMessage.parse(body(summary: ["lack": ["step": "two"]]), knownIDs: ids)
        }
    }

    @Test func refusesAnOversizedSave() {
        let big = String(repeating: "x", count: ProgressMessage.maxBytes)
        #expect(throws: ProgressMessage.ParseError.self) {
            try ProgressMessage.parse(body(state: ["pad": big]), knownIDs: ids)
        }
    }
}
