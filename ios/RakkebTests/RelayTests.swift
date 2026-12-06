import Foundation
import Testing
import ImageIO
import UIKit
@testable import Rakkeb

/// Serves canned relay responses to a `URLSession`, so the client is tested without a network.
final class StubRelay: URLProtocol, @unchecked Sendable {
    struct Reply: Sendable { let status: Int; let body: Data }
    nonisolated(unsafe) static var reply = Reply(status: 200, body: Data())
    nonisolated(unsafe) static var lastRequest: URLRequest?
    nonisolated(unsafe) static var lastBody: Data?

    static func session() -> URLSession {
        let config = URLSessionConfiguration.ephemeral
        config.protocolClasses = [StubRelay.self]
        return URLSession(configuration: config)
    }

    override class func canInit(with request: URLRequest) -> Bool { true }
    override class func canonicalRequest(for request: URLRequest) -> URLRequest { request }
    override func startLoading() {
        Self.lastRequest = request
        Self.lastBody = request.httpBody ?? request.httpBodyStream.map(Self.read)
        let response = HTTPURLResponse(url: request.url!, statusCode: Self.reply.status, httpVersion: "HTTP/1.1",
                                       headerFields: ["Content-Type": Self.reply.status == 200 ? "text/event-stream" : "application/json"])!
        client?.urlProtocol(self, didReceive: response, cacheStoragePolicy: .notAllowed)
        client?.urlProtocol(self, didLoad: Self.reply.body)
        client?.urlProtocolDidFinishLoading(self)
    }
    override func stopLoading() {}

    private static func read(_ stream: InputStream) -> Data {
        stream.open(); defer { stream.close() }
        var data = Data(), buffer = [UInt8](repeating: 0, count: 4096)
        while stream.hasBytesAvailable { let n = stream.read(&buffer, maxLength: buffer.count); if n <= 0 { break }; data.append(buffer, count: n) }
        return data
    }
}

private let turnStream = """
event: ack
data: {"say":"Let me look.","ms":0}

event: text
data: {"delta":"It's at the "}

event: point
data: {"phrase":"allen key","width":1024,"height":768,"objects":[{"id":"0","confidence":0.9,"box":[1,2,3,4],"polygons":[[[1,2],[3,4],[5,6]]]}],"samMs":1900}

event: text
data: {"delta":"top right."}

event: done
data: {"timings":{"totalMs":2400},"usage":null,"serviceTier":"standard","truncated":false}


"""

@Suite(.serialized)
struct RelayTests {
    // MARK: SSE parser

    @Test func parsesEventsSplitAcrossChunks() {
        var parser = SSEParser()
        let bytes = Array(turnStream.utf8)
        var events: [RelayEvent] = []
        // one byte at a time is the worst case for a chunked stream
        for b in bytes { events += parser.push([b]) }
        events += parser.finish()
        #expect(events.count == 5)
        #expect(events.first == .ack(say: "Let me look."))
        #expect(events[1] == .text("It's at the "))
        guard case .point(let p) = events[2] else { Issue.record("no point"); return }
        #expect(p.phrase == "allen key")
        #expect(p.outlines == [[[CGPoint(x: 1, y: 2), CGPoint(x: 3, y: 4), CGPoint(x: 5, y: 6)]]])
        #expect(events.last == .done(truncated: false))
    }

    @Test func handlesCRLFCommentsUnknownEventsAndAMissingFinalBlankLine() {
        var parser = SSEParser()
        let raw = ": keep-alive\r\nevent: mystery\r\ndata: {}\r\n\r\nevent: text\r\ndata: {\"delta\":\"hi\"}"
        var events = parser.push(Array(raw.utf8))
        events += parser.finish()
        #expect(events == [.text("hi")])
    }

    @Test func skipsMalformedDataAndBadPoints() {
        var parser = SSEParser()
        let raw = "event: text\ndata: not json\n\nevent: point\ndata: {\"phrase\":\"x\",\"objects\":[{\"polygons\":[[[1],[2,3],[1,2,3]]]}]}\n\nevent: error\ndata: {\"code\":\"upstream_error\",\"message\":\"m\"}\n\n"
        let events = parser.push(Array(raw.utf8))
        guard events.count == 2, case .point(let p) = events[0] else { Issue.record("got \(events)"); return }
        #expect(p.outlines == [[[CGPoint(x: 2, y: 3)]]])
        #expect(events[1] == .failed(code: "upstream_error"))
    }

    @Test func dropsAnOversizedEvent() {
        var parser = SSEParser()
        let huge = String(repeating: "a", count: SSEParser.maxEventBytes + 10)
        let events = parser.push(Array("event: text\ndata: {\"delta\":\"\(huge)\"}\n\nevent: text\ndata: {\"delta\":\"ok\"}\n\n".utf8))
        #expect(events == [.text("ok")])
    }

    // MARK: config

    @Test func acceptsOnlyLoopbackRelaysWithABearerToken() {
        let token = "dev-token-test-1234567890"
        #expect(RelayConfig.from(environment: ["RAKKEB_RELAY_URL": "http://127.0.0.1:8787", "RAKKEB_DEV_TOKEN": token]) != nil)
        #expect(RelayConfig.from(environment: ["RAKKEB_RELAY_URL": "http://localhost:8787", "RAKKEB_DEV_TOKEN": token]) != nil)
        #expect(RelayConfig.from(environment: ["RAKKEB_RELAY_URL": "https://relay.example.com", "RAKKEB_DEV_TOKEN": token]) == nil)
        #expect(RelayConfig.from(environment: ["RAKKEB_RELAY_URL": "http://192.168.1.4:8787", "RAKKEB_DEV_TOKEN": token]) == nil)
        #expect(RelayConfig.from(environment: ["RAKKEB_RELAY_URL": "http://127.0.0.1.evil.com", "RAKKEB_DEV_TOKEN": token]) == nil)
        #expect(RelayConfig.from(environment: ["RAKKEB_RELAY_URL": "ftp://127.0.0.1", "RAKKEB_DEV_TOKEN": token]) == nil)
        #expect(RelayConfig.from(environment: ["RAKKEB_RELAY_URL": "http://127.0.0.1:8787", "RAKKEB_DEV_TOKEN": "short"]) == nil)
        #expect(RelayConfig.from(environment: ["RAKKEB_RELAY_URL": "http://127.0.0.1:8787", "RAKKEB_DEV_TOKEN": token + "\nX-Evil: 1"]) == nil)
        #expect(RelayConfig.from(environment: ["RAKKEB_DEV_TOKEN": token]) == nil)
    }

    // MARK: snapshot

    @Test func scalesPhotosToTheRelayLimitAsJPEG() throws {
        let big = UIGraphicsImageRenderer(size: CGSize(width: 4032, height: 3024), format: { let f = UIGraphicsImageRendererFormat(); f.scale = 1; return f }())
            .image { ctx in UIColor.orange.setFill(); ctx.fill(CGRect(x: 0, y: 0, width: 4032, height: 3024)) }
        let data = try #require(Snapshot.jpeg(from: big))
        #expect(data.prefix(3) == Data([0xFF, 0xD8, 0xFF]))
        let back = try #require(UIImage(data: data))
        #expect(max(back.size.width, back.size.height) == 1024)
        #expect(back.size.height == 768)
        let small = UIGraphicsImageRenderer(size: CGSize(width: 300, height: 200)).image { _ in }
        let smallData = try #require(Snapshot.jpeg(from: small))
        let smallBack = try #require(UIImage(data: smallData))
        #expect(max(smallBack.size.width * smallBack.scale, smallBack.size.height * smallBack.scale) <= 1024)
    }

    // MARK: client + session

    private func client() -> RelayClient {
        RelayClient(config: RelayConfig(baseURL: URL(string: "http://127.0.0.1:8787")!, token: "dev-token-test-1234567890"), session: StubRelay.session())
    }

    @MainActor @Test func streamsATurnIntoTheCaptionAndHistory() async throws {
        StubRelay.reply = .init(status: 200, body: Data(turnStream.utf8))
        let session = ProSession(productID: "torald", client: client())
        session.ask("  Where is the Allen key?  ", snapshot: Data([0xFF, 0xD8, 0xFF, 0x00]), stepIndex: 3)
        try await waitUntil { session.phase == .answered }
        #expect(session.caption == "It's at the top right.")
        #expect(session.highlights.map(\.phrase) == ["allen key"])
        #expect(session.history == [HistoryTurn(role: .user, text: "Where is the Allen key?"), HistoryTurn(role: .assistant, text: "It's at the top right.")])

        let request = try #require(StubRelay.lastRequest)
        #expect(request.url?.absoluteString == "http://127.0.0.1:8787/v1/turn")
        #expect(request.value(forHTTPHeaderField: "Authorization") == "Bearer dev-token-test-1234567890")
        let sent = try #require(StubRelay.lastBody)
        let body = try #require(try JSONSerialization.jsonObject(with: sent) as? [String: Any])
        // ids only: no step text leaves the phone (relay M2)
        #expect(Set(body.keys) == ["productId", "stepIndex", "transcript", "image", "history"])
        #expect(body["productId"] as? String == "torald")
        #expect(body["stepIndex"] as? Int == 3)
        #expect(body["transcript"] as? String == "Where is the Allen key?")
    }

    @MainActor @Test func mapsHTTPErrorsToPlainMessages() async throws {
        StubRelay.reply = .init(status: 401, body: Data(#"{"error":{"code":"unauthorized","message":"secret detail"}}"#.utf8))
        let session = ProSession(productID: "lack", client: client())
        session.ask("Hi", snapshot: Data([1]), stepIndex: 0)
        try await waitUntil { if case .failed = session.phase { true } else { false } }
        #expect(session.phase == .failed(RelayError.unauthorized.userMessage))
        #expect(session.history.isEmpty)

        StubRelay.reply = .init(status: 400, body: Data(#"{"error":{"code":"invalid_request","message":"x"}}"#.utf8))
        session.ask("Hi", snapshot: Data([1]), stepIndex: 0)
        try await waitUntil { if case .failed(let m) = session.phase { m == RelayError.rejected(code: "").userMessage } else { false } }
    }

    @MainActor @Test func aStreamErrorAfterTextKeepsTheTextAndIsNotRemembered() async throws {
        StubRelay.reply = .init(status: 200, body: Data("event: text\ndata: {\"delta\":\"Half\"}\n\nevent: error\ndata: {\"code\":\"upstream_error\",\"message\":\"m\"}\n\n".utf8))
        let session = ProSession(productID: "lack", client: client())
        session.ask("Hi", snapshot: Data([1]), stepIndex: 0)
        try await waitUntil { if case .failed = session.phase { true } else { false } }
        #expect(session.caption == "Half")
        #expect(session.history.isEmpty)
    }

    @MainActor @Test func keepsAtMostEightHistoryTurns() async throws {
        StubRelay.reply = .init(status: 200, body: Data(turnStream.utf8))
        let session = ProSession(productID: "lack", client: client())
        for i in 0..<6 {
            session.ask("Question \(i)", snapshot: Data([1]), stepIndex: 0)
            try await waitUntil { session.phase == .answered && session.history.count == min(2 * (i + 1), ProSession.maxHistory) }
        }
        #expect(session.history.count == ProSession.maxHistory)
        #expect(session.history.first == HistoryTurn(role: .user, text: "Question 2"))
    }

    @MainActor @Test func ignoresAnEmptyQuestion() {
        let session = ProSession(productID: "lack", client: client())
        session.ask("   ", snapshot: Data([1]), stepIndex: 0)
        #expect(session.phase == .idle)
    }

    // MARK: live (opt-in)

    /// Runs only when the test run is given a local relay (`TEST_RUNNER_RAKKEB_RELAY_URL`, `TEST_RUNNER_RAKKEB_DEV_TOKEN`)
    /// and a JPEG (`TEST_RUNNER_RAKKEB_TEST_IMAGE`); the default run stays hermetic. Uses real models.
    static let live: (RelayConfig, String)? = {
        let env = ProcessInfo.processInfo.environment
        guard let config = RelayConfig.from(environment: env), let image = env["RAKKEB_TEST_IMAGE"] else { return nil }
        return (config, image)
    }()

    @MainActor @Test(.enabled(if: RelayTests.live != nil)) func liveTurnAgainstTheLocalRelay() async throws {
        let (config, path) = try #require(Self.live)
        let photo = try #require(UIImage(contentsOfFile: path))
        let jpeg = try #require(Snapshot.jpeg(from: photo))
        let session = ProSession(productID: "lack", client: RelayClient(config: config))
        session.ask("Which of these parts do I need for this step?", snapshot: jpeg, stepIndex: 2)
        try await waitUntil(seconds: 30) { !session.isBusy }
        #expect(session.phase == .answered)
        #expect(!session.caption.isEmpty)
        Attachment.record(session.caption, named: "live caption")
    }

    // MARK: turn edge cases (code review)

    @MainActor @Test func aQuietTurnSaysNothingAndIsNotRemembered() async throws {
        StubRelay.reply = .init(status: 200, body: Data("event: ack\ndata: {\"say\":\"Let me look.\"}\n\nevent: quiet\ndata: {}\n\nevent: done\ndata: {}\n\n".utf8))
        let session = ProSession(productID: "lack", client: client())
        session.ask("Pass me the tape", snapshot: Data([1]), stepIndex: 0)
        try await waitUntil { !session.isBusy }
        #expect(session.phase == .quiet)
        #expect(session.caption.isEmpty)
        #expect(session.history.isEmpty)
    }

    @MainActor @Test func sendingAnywayMarksTheTurnAsAddressed() async throws {
        StubRelay.reply = .init(status: 200, body: Data(turnStream.utf8))
        let session = ProSession(productID: "lack", client: client())
        session.ask("Pass me the tape", snapshot: Data([1]), stepIndex: 0, addressed: true)
        try await waitUntil { !session.isBusy }
        let sent = try #require(StubRelay.lastBody)
        let body = try #require(try JSONSerialization.jsonObject(with: sent) as? [String: Any])
        #expect(body["addressed"] as? Bool == true)
    }

    @MainActor @Test func aStreamThatEndsWithoutDoneIsCutShortAndNotRemembered() async throws {
        StubRelay.reply = .init(status: 200, body: Data("event: text\ndata: {\"delta\":\"Half an\"}\n\n".utf8))
        let session = ProSession(productID: "lack", client: client())
        session.ask("Hi", snapshot: Data([1]), stepIndex: 0)
        try await waitUntil { !session.isBusy }
        #expect(session.phase == .failed(ProSession.cutShort))
        #expect(session.caption == "Half an")
        #expect(session.history.isEmpty)
    }

    @MainActor @Test func aTruncatedAnswerIsShownButNotRemembered() async throws {
        StubRelay.reply = .init(status: 200, body: Data("event: text\ndata: {\"delta\":\"Part\"}\n\nevent: done\ndata: {\"truncated\":true}\n\n".utf8))
        let session = ProSession(productID: "lack", client: client())
        session.ask("Hi", snapshot: Data([1]), stepIndex: 0)
        try await waitUntil { !session.isBusy }
        #expect(session.phase == .failed(ProSession.cutShort))
        #expect(session.history.isEmpty)
    }

    @MainActor @Test func eventsAfterAFailureAreIgnored() {
        let session = ProSession(productID: "lack", client: client())
        session.apply(.failed(code: "upstream_error"))
        session.apply(.text("late"))
        #expect(session.caption.isEmpty)
        #expect(session.phase == .failed(RelayError.unavailable.userMessage))
    }

    @MainActor @Test func stoppingKeepsTheAnswerSoFarAndAskingAgainWorks() async throws {
        StubRelay.reply = .init(status: 200, body: Data(turnStream.utf8))
        let session = ProSession(productID: "lack", client: client())
        session.ask("One", snapshot: Data([1]), stepIndex: 0)
        session.cancel()
        #expect(session.phase == .stopped)
        // the cancelled turn's late events or error must not touch the next turn
        session.ask("Two", snapshot: Data([1]), stepIndex: 0)
        try await waitUntil { session.phase == .answered }
        #expect(session.question == "Two")
        #expect(session.history.map(\.text) == ["Two", "It's at the top right."])
    }

    @Test func clampsToTheRelaysUTF16LimitOnCharacterBoundaries() {
        let emoji = String(repeating: "👍🏽", count: 600) // 4 UTF-16 units each
        let clamped = ProSession.clamp(emoji, toUTF16: ProSession.maxTurnUTF16)
        #expect(clamped.utf16.count <= ProSession.maxTurnUTF16)
        #expect(clamped.count == 250)
        #expect(ProSession.clamp("short", toUTF16: 10) == "short")
        #expect(ProSession.clamp("élan", toUTF16: 2) == "él")
    }

    @MainActor @Test func sendsALongNonASCIIQuestionWithinTheLimit() async throws {
        StubRelay.reply = .init(status: 200, body: Data(turnStream.utf8))
        let session = ProSession(productID: "lack", client: client())
        session.ask(String(repeating: "é👍🏽", count: 400), snapshot: Data([1]), stepIndex: 0)
        try await waitUntil { session.phase == .answered }
        let sent = try #require(StubRelay.lastBody)
        let body = try #require(try JSONSerialization.jsonObject(with: sent) as? [String: Any])
        let transcript = try #require(body["transcript"] as? String)
        #expect(transcript.utf16.count <= ProSession.maxTurnUTF16)
    }

    @Test func mapsRateLimitsAndRedactsTheToken() {
        #expect(RelayError.from(status: 429, code: "rate_limited") == .rateLimited)
        let config = RelayConfig(baseURL: URL(string: "http://127.0.0.1:8787")!, token: "dev-token-test-1234567890")
        #expect(!String(describing: config).contains("dev-token"))
        #expect(!String(reflecting: config).contains("dev-token"))
        let token = "dev-token-test-1234567890"
        #expect(RelayConfig.from(environment: ["RAKKEB_RELAY_URL": "http://127.0.0.1:8787?x=1", "RAKKEB_DEV_TOKEN": token]) == nil)
        #expect(RelayConfig.from(environment: ["RAKKEB_RELAY_URL": "http://u:p@127.0.0.1:8787", "RAKKEB_DEV_TOKEN": token]) == nil)
    }

    @Test func pickedPhotosLoseTheirLocationAndShrink() throws {
        // a 3000x2000 JPEG carrying GPS and EXIF, like a phone photo
        let image = UIGraphicsImageRenderer(size: CGSize(width: 3000, height: 2000), format: { let f = UIGraphicsImageRendererFormat(); f.scale = 1; return f }())
            .image { ctx in UIColor.blue.setFill(); ctx.fill(CGRect(x: 0, y: 0, width: 3000, height: 2000)) }
        let data = NSMutableData()
        let dest = try #require(CGImageDestinationCreateWithData(data, "public.jpeg" as CFString, 1, nil))
        let meta: [CFString: Any] = [kCGImagePropertyGPSDictionary: [kCGImagePropertyGPSLatitude: 33.57, kCGImagePropertyGPSLongitude: 7.59],
                                     kCGImagePropertyExifDictionary: [kCGImagePropertyExifUserComment: "private"]]
        CGImageDestinationAddImage(dest, try #require(image.cgImage), meta as CFDictionary)
        #expect(CGImageDestinationFinalize(dest))

        let result = try #require(Snapshot.make(fromImageData: data as Data))
        let out = try #require(CGImageSourceCreateWithData(result.jpeg as CFData, nil))
        let props = try #require(CGImageSourceCopyPropertiesAtIndex(out, 0, nil) as? [CFString: Any])
        #expect(props[kCGImagePropertyGPSDictionary] == nil)
        #expect((props[kCGImagePropertyExifDictionary] as? [CFString: Any])?[kCGImagePropertyExifUserComment] == nil)
        #expect(props[kCGImagePropertyPixelWidth] as? Int == 1024)
        #expect(Snapshot.make(fromImageData: Data("not an image".utf8)) == nil)
    }

    @Test func streamsSpeechInWholeSampleChunks() async throws {
        // 10001 bytes: two full 4800-byte chunks, then 400 bytes with the odd trailing byte dropped
        StubRelay.reply = .init(status: 200, body: Data(repeating: 7, count: 10_001))
        var sizes: [Int] = []
        for try await chunk in client().speech("Fit the side first.") { sizes.append(chunk.count) }
        #expect(sizes == [4800, 4800, 400])
        #expect(StubRelay.lastRequest?.url?.path() == "/v1/tts")
        let sent = try #require(StubRelay.lastBody)
        #expect(try JSONSerialization.jsonObject(with: sent) as? [String: String] == ["text": "Fit the side first."])
    }

    // MARK: staging sign-in

    private let stagingURL = URL(string: "https://rakkeb-relay-staging.example.workers.dev")!

    /// A store whose writes fail, like a Keychain that refuses them.
    final class FailingStore: RelaySessionStore, @unchecked Sendable {
        func load() -> RelaySession? { nil }
        func save(_ session: RelaySession) throws(RelayError) { throw .storage }
        func clear() {}
    }

    private func appleClient(_ store: MemorySessionStore) -> RelayClient {
        RelayClient(config: RelayConfig(baseURL: stagingURL, access: .appleSignIn), session: StubRelay.session(), store: store)
    }

    private func usableSession(_ token: String = "rks1.payload-test.mac-test-0123456789") -> RelaySession {
        RelaySession(token: token, expiresAt: .now.addingTimeInterval(3600), appleUserID: "000123.abc.0456")
    }

    @Test func acceptsOnlyHttpsWorkersDevForStaging() {
        #expect(RelayConfig.staging("https://rakkeb-relay-staging.someone.workers.dev")?.access == .appleSignIn)
        #expect(RelayConfig.staging("https://rakkeb-relay-staging.someone.workers.dev/")?.access == .appleSignIn)
        #expect(RelayConfig.staging("https://other-worker.someone.workers.dev") == nil)
        #expect(RelayConfig.staging("https://rakkeb-relay-staging.workers.dev") == nil)
        #expect(RelayConfig.staging("https://rakkeb-relay-staging.a.b.workers.dev") == nil)
        #expect(RelayConfig.staging("http://rakkeb-relay-staging.someone.workers.dev") == nil)
        #expect(RelayConfig.staging("https://workers.dev") == nil)
        #expect(RelayConfig.staging("https://.workers.dev") == nil)
        #expect(RelayConfig.staging("https://relay.example.com") == nil)
        #expect(RelayConfig.staging("https://evil.com/x.workers.dev") == nil)
        #expect(RelayConfig.staging("https://a.workers.dev.evil.com") == nil)
        #expect(RelayConfig.staging("https://a.workers.dev/v1") == nil)
        #expect(RelayConfig.staging("https://a.workers.dev?x=1") == nil)
        #expect(RelayConfig.staging("https://u:p@a.workers.dev") == nil)
        #expect(RelayConfig.staging("") == nil)
        #expect(RelayConfig.staging(nil) == nil)
    }

    @Test func signInStoresTheSessionAndSendsNoBearer() async throws {
        StubRelay.reply = .init(status: 200, body: Data(#"{"token":"rks1.payload-test.mac-test-0123456789","expiresAt":1,"expiresIn":21600}"#.utf8))
        let store = MemorySessionStore()
        let client = appleClient(store)
        #expect(client.needsSignIn)
        try await client.signIn(identityToken: "header.payload.signature", rawNonce: "nonce-test-0123456789", appleUserID: "000123.abc.0456")
        let request = try #require(StubRelay.lastRequest)
        #expect(request.url?.path() == "/v1/session")
        #expect(request.value(forHTTPHeaderField: "Authorization") == nil)
        let sent = try #require(StubRelay.lastBody)
        let body = try #require(try JSONSerialization.jsonObject(with: sent) as? [String: String])
        #expect(body == ["identityToken": "header.payload.signature", "nonce": "nonce-test-0123456789"])
        #expect(store.load()?.appleUserID == "000123.abc.0456")
        // timed from expiresIn by the phone's clock; the relay's absolute expiresAt (1970 here) is ignored
        #expect(abs((store.load()?.expiresAt.timeIntervalSinceNow ?? 0) - 21600) < 60)
        #expect(!client.needsSignIn)
        let stored = try #require(store.load())
        #expect(!String(describing: stored).contains("mac-test"))
    }

    @Test func signInRefusalsMapToWhatThePersonCanDo() async {
        let store = MemorySessionStore()
        StubRelay.reply = .init(status: 403, body: Data(#"{"error":{"code":"forbidden","message":"x"}}"#.utf8))
        await #expect(throws: RelayError.notAllowed) {
            try await self.appleClient(store).signIn(identityToken: "a.b.c", rawNonce: "nonce-test-0123456789", appleUserID: "u")
        }
        StubRelay.reply = .init(status: 401, body: Data())
        await #expect(throws: RelayError.unauthorized) {
            try await self.appleClient(store).signIn(identityToken: "a.b.c", rawNonce: "nonce-test-0123456789", appleUserID: "u")
        }
        StubRelay.reply = .init(status: 200, body: Data(#"{"token":"bad token\nX: 1","expiresIn":21600}"#.utf8))
        await #expect(throws: RelayError.malformed) {
            try await self.appleClient(store).signIn(identityToken: "a.b.c", rawNonce: "nonce-test-0123456789", appleUserID: "u")
        }
        StubRelay.reply = .init(status: 200, body: Data(#"{"token":"rks1.payload-test.mac-test-0123456789","expiresIn":-5}"#.utf8))
        await #expect(throws: RelayError.malformed) {
            try await self.appleClient(store).signIn(identityToken: "a.b.c", rawNonce: "nonce-test-0123456789", appleUserID: "u")
        }
        #expect(store.load() == nil)
        StubRelay.reply = .init(status: 200, body: Data(#"{"token":"rks1.payload-test.mac-test-0123456789","expiresIn":21600}"#.utf8))
        let failing = RelayClient(config: RelayConfig(baseURL: stagingURL, access: .appleSignIn), session: StubRelay.session(), store: FailingStore())
        await #expect(throws: RelayError.storage) {
            try await failing.signIn(identityToken: "a.b.c", rawNonce: "nonce-test-0123456789", appleUserID: "u")
        }
    }

    @MainActor @Test func aTurnWithoutASessionAsksToSignInWithoutCallingTheRelay() async throws {
        StubRelay.lastRequest = nil
        let expired = RelaySession(token: "rks1.payload-test.mac-test-0123456789", expiresAt: .now.addingTimeInterval(30), appleUserID: "u")
        let client = appleClient(MemorySessionStore(expired))
        #expect(client.needsSignIn)
        let session = ProSession(productID: "lack", client: client)
        session.ask("Hi", snapshot: Data([1]), stepIndex: 0)
        try await waitUntil { if case .failed = session.phase { true } else { false } }
        #expect(session.lostAccess)
        #expect(StubRelay.lastRequest == nil)
    }

    @MainActor @Test func aRefusedSessionIsForgottenAndUsedAsBearer() async throws {
        let store = MemorySessionStore(usableSession())
        StubRelay.reply = .init(status: 401, body: Data(#"{"error":{"code":"unauthorized","message":"x"}}"#.utf8))
        let session = ProSession(productID: "lack", client: appleClient(store))
        session.ask("Hi", snapshot: Data([1]), stepIndex: 0)
        try await waitUntil { if case .failed = session.phase { true } else { false } }
        #expect(StubRelay.lastRequest?.value(forHTTPHeaderField: "Authorization") == "Bearer rks1.payload-test.mac-test-0123456789")
        #expect(session.lostAccess)
        #expect(store.load() == nil)
    }

    @MainActor @Test func aRefusalAfterSignInKeepsTheSessionAndSaysWhy() async throws {
        let store = MemorySessionStore(usableSession())
        StubRelay.reply = .init(status: 403, body: Data(#"{"error":{"code":"forbidden","message":"x"}}"#.utf8))
        let session = ProSession(productID: "lack", client: appleClient(store))
        session.ask("Hi", snapshot: Data([1]), stepIndex: 0)
        try await waitUntil { if case .failed = session.phase { true } else { false } }
        #expect(session.phase == .failed(RelayError.notAllowed.userMessage))
        #expect(session.lostAccess)
        #expect(store.load() != nil)
    }

    @Test func noncesAreRandomBase64URLAndHashLikeTheRelay() {
        let a = ProSignIn.makeNonce(), b = ProSignIn.makeNonce()
        #expect(a != b)
        #expect(a.count == 43)
        #expect(a.unicodeScalars.allSatisfy { CharacterSet.alphanumerics.contains($0) || "-_".unicodeScalars.contains($0) })
        #expect(ProSignIn.sha256Hex("abc") == "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad")
    }

    @Test func keychainStoreRoundTripsAndClears() throws {
        let store = KeychainSessionStore(account: "tests.\(UUID().uuidString)")
        defer { store.clear() }
        #expect(store.load() == nil)
        let saved = usableSession()
        try store.save(saved)
        #expect(store.load()?.token == saved.token)
        try store.save(usableSession("rks1.other-payload.mac-test-0123456789"))
        #expect(store.load()?.token == "rks1.other-payload.mac-test-0123456789")
        store.clear()
        #expect(store.load() == nil)
    }

    // MARK: Pro plans (production relays)

    private let productionURL = URL(string: "https://rakkeb-relay.ylafrimi.workers.dev")!

    private func planClient(_ store: MemorySessionStore) -> RelayClient {
        RelayClient(config: RelayConfig(baseURL: productionURL, access: .appleSignIn, needsPlan: true), session: StubRelay.session(), store: store)
    }

    @Test func acceptsOnlyThePinnedProductionHost() {
        let config = RelayConfig.production("https://rakkeb-relay.ylafrimi.workers.dev")
        #expect(config?.needsPlan == true)
        #expect(config?.access == .appleSignIn)
        #expect(RelayConfig.production("https://rakkeb-relay.ylafrimi.workers.dev/")?.needsPlan == true)
        #expect(RelayConfig.production("http://rakkeb-relay.ylafrimi.workers.dev") == nil)
        #expect(RelayConfig.production("https://rakkeb-relay.ylafrimi.workers.dev:8443") == nil)
        #expect(RelayConfig.production("https://rakkeb-relay.someone.workers.dev") == nil)
        #expect(RelayConfig.production("https://rakkeb-relay.ylafrimi.workers.dev/v1") == nil)
        #expect(RelayConfig.production("https://rakkeb-relay.ylafrimi.workers.dev.evil.com") == nil)
        #expect(RelayConfig.production("") == nil)
        #expect(RelayConfig.production(nil) == nil)
        #expect(RelayConfig.staging("https://rakkeb-relay-staging.someone.workers.dev")?.needsPlan == false)
    }

    @Test func signInToAProductionRelayKeepsThePurchaseToken() async throws {
        let store = MemorySessionStore()
        StubRelay.reply = .init(status: 200, body: Data(#"{"token":"rks1.payload-test.mac-test-0123456789","expiresIn":21600,"appAccountToken":"3f2a6c1e-9b7d-4e21-8c4a-5d6e7f809a1b"}"#.utf8))
        try await planClient(store).signIn(identityToken: "a.b.c", rawNonce: "nonce-test-0123456789", appleUserID: "u")
        #expect(store.load()?.appAccountToken == UUID(uuidString: "3f2a6c1e-9b7d-4e21-8c4a-5d6e7f809a1b"))
    }

    @Test func aProductionSignInWithoutAPurchaseTokenIsRefused() async {
        let store = MemorySessionStore()
        for body in [#"{"token":"rks1.payload-test.mac-test-0123456789","expiresIn":21600}"#,
                     #"{"token":"rks1.payload-test.mac-test-0123456789","expiresIn":21600,"appAccountToken":"not-a-uuid"}"#] {
            StubRelay.reply = .init(status: 200, body: Data(body.utf8))
            await #expect(throws: RelayError.malformed) {
                try await self.planClient(store).signIn(identityToken: "a.b.c", rawNonce: "nonce-test-0123456789", appleUserID: "u")
            }
        }
        #expect(store.load() == nil)
    }

    @Test func readsAndLinksThePlanWithTheSessionToken() async throws {
        let store = MemorySessionStore(usableSession())
        StubRelay.reply = .init(status: 200, body: Data(#"{"active":true,"productId":"com.joevenner.rakkeb.pro.weekly","expiresAt":1790000000000,"usedSeconds":600,"capSeconds":5400}"#.utf8))
        let plan = try await planClient(store).plan(linking: 2_000_000_000_000_002)
        #expect(plan.active)
        #expect(plan.minutesLeft == 80)
        let request = try #require(StubRelay.lastRequest)
        #expect(request.url?.path() == "/v1/subscription")
        #expect(request.value(forHTTPHeaderField: "Authorization") == "Bearer rks1.payload-test.mac-test-0123456789")
        let sent = try #require(StubRelay.lastBody)
        #expect(String(decoding: sent, as: UTF8.self) == #"{"transactionId":"2000000000000002"}"#)

        _ = try await planClient(store).plan()
        #expect(String(decoding: try #require(StubRelay.lastBody), as: UTF8.self) == "{}")
    }

    @Test func planRefusalsMapToWhatThePersonCanDo() async {
        let store = MemorySessionStore(usableSession())
        StubRelay.reply = .init(status: 409, body: Data(#"{"error":{"code":"conflict","message":"x"}}"#.utf8))
        await #expect(throws: RelayError.otherAccount) { try await self.planClient(store).plan(linking: 1) }
        #expect(store.load() != nil)
        StubRelay.reply = .init(status: 401, body: Data())
        await #expect(throws: RelayError.unauthorized) { try await self.planClient(store).plan() }
        // a refused session is dropped, so the gate asks to sign in again
        #expect(store.load() == nil)
        await #expect(throws: RelayError.unauthorized) { try await self.planClient(store).plan() }
        // staging and dev relays sell nothing
        await #expect(throws: RelayError.notConfigured) { try await self.appleClient(MemorySessionStore(self.usableSession())).plan() }
    }

    @Test func usedUpTimeIsToldApartFromRateLimits() {
        #expect(RelayError.from(status: 429, code: "quota_exceeded") == .quotaUsed)
        #expect(RelayError.from(status: 429, code: "rate_limited") == .rateLimited)
        #expect(RelayError.from(status: 409, code: "conflict") == .otherAccount)
    }

    @Test func sessionsSavedBeforePlansStillLoad() throws {
        let old = Data(#"{"token":"rks1.payload-test.mac-test-0123456789","expiresAt":800000000,"appleUserID":"u"}"#.utf8)
        let session = try JSONDecoder().decode(RelaySession.self, from: old)
        #expect(session.appAccountToken == nil)
    }

    /// Polls `condition` on the main actor for up to `seconds`; throws on timeout so later checks don't pile on.
    struct TimedOut: Error {}
    @MainActor private func waitUntil(seconds: Int = 3, _ condition: () -> Bool) async throws {
        for _ in 0..<(seconds * 100) {
            if condition() { return }
            try await Task.sleep(for: .milliseconds(10))
        }
        throw TimedOut()
    }
}
