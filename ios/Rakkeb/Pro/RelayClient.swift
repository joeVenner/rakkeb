import Foundation

/// One spoken turn for `/v1/turn`. Ids only: the relay grounds the model in its own copy of the step (plan §11 M2).
struct TurnRequest: Encodable, Sendable {
    let productId: String
    let stepIndex: Int
    let transcript: String
    /// Base64 JPEG, longest side at most 1024 px (`Snapshot.jpeg`).
    let image: String
    let history: [HistoryTurn]
    /// The person said it was meant for the assistant ("send anyway"): the relay never stays quiet on it.
    var addressed = false

    private enum CodingKeys: String, CodingKey { case productId, stepIndex, transcript, image, history, addressed }

    /// `addressed` goes out only when true, so ordinary turns still work against a relay that predates the field.
    func encode(to encoder: any Encoder) throws {
        var c = encoder.container(keyedBy: CodingKeys.self)
        try c.encode(productId, forKey: .productId)
        try c.encode(stepIndex, forKey: .stepIndex)
        try c.encode(transcript, forKey: .transcript)
        try c.encode(image, forKey: .image)
        try c.encode(history, forKey: .history)
        if addressed { try c.encode(true, forKey: .addressed) }
    }
}

/// A previous exchange the model may refer back to.
struct HistoryTurn: Codable, Equatable, Sendable {
    enum Role: String, Codable, Sendable { case user, assistant }
    let role: Role
    let text: String
}

/// Why a turn failed, in terms the screen can explain. Server wording is never shown as is.
enum RelayError: Error, Equatable {
    case notConfigured
    case unauthorized
    /// Signed in, but this Apple account may not use the assistant (staging allowlist, or no active Pro plan).
    case notAllowed
    /// The purchase was made while signed in with another Apple account, which it stays linked to.
    case otherAccount
    /// The Pro time this billing period allows is used up.
    case quotaUsed
    /// Signed in, but the phone could not keep the session.
    case storage
    case rejected(code: String)
    case rateLimited
    case unavailable
    case offline
    case malformed

    var userMessage: String {
        switch self {
        case .notConfigured: "The assistant is not set up in this build."
        case .unauthorized: "Sign in again to use the assistant."
        case .notAllowed: "Pro is not active on this Apple account."
        case .otherAccount: "This purchase belongs to another Apple account. Sign in with that account to use it."
        case .quotaUsed: "Your Pro time for this billing period is used up. It starts again when your plan renews."
        case .storage: "Sign in worked, but this phone could not keep it. Try again."
        case .rejected: "The assistant could not use that photo or question. Try again."
        case .rateLimited: "Too many questions at once. Wait a moment, then ask again."
        case .unavailable: "The assistant is busy right now. Try again in a moment."
        case .offline: "No connection. The assistant needs the internet."
        case .malformed: "The assistant sent an answer the app could not read."
        }
    }

    /// The relay's error codes and statuses, mapped to what the user can do about them.
    static func from(status: Int, code: String?) -> RelayError {
        switch status {
        case 401: .unauthorized
        case 403: .notAllowed
        case 409: .otherAccount
        case 429: code == "quota_exceeded" ? .quotaUsed : .rateLimited
        case 400, 404, 413, 415, 422: .rejected(code: code ?? "invalid_request")
        default: .unavailable
        }
    }
}

/// Talks to the Pro relay. Each turn is one streamed POST, cancelled by cancelling the consuming task. With Sign in
/// with Apple, the relay session comes from `signIn` and lives in `store`.
struct RelayClient: Sendable {
    let config: RelayConfig
    var session: URLSession
    let store: any RelaySessionStore

    init(config: RelayConfig, session: URLSession = .shared, store: (any RelaySessionStore)? = nil) {
        self.config = config
        self.session = session
        self.store = store ?? KeychainSessionStore(account: config.baseURL.host(percentEncoded: false) ?? "relay")
    }

    /// True when the assistant needs Sign in with Apple before it can answer.
    var needsSignIn: Bool { bearer() == nil }

    /// The token for the Authorization header, or nil when there is no usable one.
    private func bearer(now: Date = .now) -> String? {
        switch config.access {
        case .devToken(let token): token
        case .appleSignIn: store.load().flatMap { $0.isUsable(at: now) ? $0.token : nil }
        }
    }

    /// Forgets the relay session when the relay says it is no good (401), so the screen asks to sign in again. A 403
    /// keeps it: signing in again would not help, and the screen shows why instead.
    private func forgetSession(onStatus status: Int) {
        if config.access == .appleSignIn, status == 401 { store.clear() }
    }

    /// Trades a Sign in with Apple identity token for a relay session and stores it.
    /// - Parameters:
    ///   - identityToken: the credential's JWT; its `nonce` claim must be the SHA-256 of `rawNonce`.
    ///   - rawNonce: the nonce generated for this sign-in, sent so the relay can check the token was made for it.
    func signIn(identityToken: String, rawNonce: String, appleUserID: String) async throws(RelayError) {
        struct Body: Encodable { let identityToken: String; let nonce: String }
        struct Reply: Decodable { let token: String; let expiresIn: Double; let appAccountToken: String? }
        guard config.access == .appleSignIn else { throw .notConfigured }
        let data = try await postJSON(path: "v1/session", body: Body(identityToken: identityToken, nonce: rawNonce), bearer: nil)
        guard let reply = try? JSONDecoder().decode(Reply.self, from: data), RelayConfig.isToken(reply.token),
              reply.expiresIn > 0, reply.expiresIn <= 86_400
        else { throw .malformed }
        // a relay that sells Pro must say which token purchases carry, or nothing bought could ever unlock it
        let accountToken = reply.appAccountToken.flatMap(UUID.init(uuidString:))
        if config.needsPlan, accountToken == nil { throw .malformed }
        // timed by this phone's clock from the relay's lifetime, so a phone clock that is off cannot expire it early
        try store.save(RelaySession(token: reply.token, expiresAt: .now.addingTimeInterval(reply.expiresIn),
                                    appleUserID: appleUserID, appAccountToken: accountToken))
        guard store.load()?.isUsable() == true else { throw .storage }
    }

    /// The signed-in account's Pro plan. With a transaction id (after a purchase or restore) the relay asks Apple
    /// about it and links it to this account first; without one it answers from what it last saw.
    func plan(linking transactionID: UInt64? = nil) async throws(RelayError) -> ProPlan {
        struct Body: Encodable { let transactionId: String? }
        guard config.needsPlan else { throw .notConfigured }
        guard let token = bearer() else { throw .unauthorized }
        let data = try await postJSON(path: "v1/subscription", body: Body(transactionId: transactionID.map(String.init)), bearer: token)
        guard let plan = try? JSONDecoder().decode(ProPlan.self, from: data) else { throw .malformed }
        return plan
    }

    /// One JSON request and its JSON reply; any status but 200 becomes the matching `RelayError`.
    private func postJSON(path: String, body: some Encodable, bearer: String?) async throws(RelayError) -> Data {
        let request: URLRequest
        do {
            request = try makeRequest(path: path, body: body, accept: "application/json", bearer: bearer)
        } catch { throw .rejected(code: "encoding") }
        let data: Data, response: URLResponse
        do {
            (data, response) = try await session.data(for: request, delegate: NoRedirects())
        } catch let error as URLError {
            throw Self.map(error)
        } catch { throw .unavailable }
        let status = (response as? HTTPURLResponse)?.statusCode ?? 0
        guard status == 200 else {
            if bearer != nil { forgetSession(onStatus: status) }
            throw RelayError.from(status: status, code: (try? JSONDecoder().decode(ErrorBody.self, from: data))?.error.code)
        }
        return data
    }

    /// Signs out of the relay on this phone.
    func signOut() { store.clear() }

    /// Largest error body read from a failed response.
    private static let maxErrorBytes = 64 * 1024
    /// A turn is a few sentences plus outlines; past these bounds the server is broken or hostile.
    private static let maxStreamBytes = 4 << 20
    private static let maxTurnSeconds: TimeInterval = 90
    /// Bytes are handed to the parser at each line end, or at this size for a line that never ends.
    private static let flushBytes = 4096

    /// Streams the events of one turn. Ending the iteration (or cancelling its task) cancels the request, and the
    /// relay stops its upstream calls when the request goes away.
    func turn(_ body: TurnRequest) -> AsyncThrowingStream<RelayEvent, Error> {
        AsyncThrowingStream { continuation in
            guard let token = bearer() else {
                continuation.finish(throwing: RelayError.unauthorized)
                return
            }
            let request: URLRequest
            do {
                request = try makeRequest(path: "v1/turn", body: body, accept: "text/event-stream", bearer: token)
            } catch {
                continuation.finish(throwing: RelayError.rejected(code: "encoding"))
                return
            }
            let task = Task {
                do {
                    let (bytes, response) = try await session.bytes(for: request, delegate: NoRedirects())
                    let status = (response as? HTTPURLResponse)?.statusCode ?? 0
                    guard status == 200 else {
                        forgetSession(onStatus: status)
                        throw await Self.error(status: status, bytes: bytes)
                    }
                    // cancel the socket itself, not only this task, so the relay sees the phone go away
                    let dataTask = bytes.task
                    try await withTaskCancellationHandler {
                        try await Self.pump(bytes, into: continuation)
                    } onCancel: {
                        dataTask.cancel()
                    }
                    continuation.finish()
                } catch let error as RelayError {
                    continuation.finish(throwing: error)
                } catch let error as URLError where error.code == .cancelled {
                    continuation.finish(throwing: CancellationError())
                } catch is CancellationError {
                    continuation.finish(throwing: CancellationError())
                } catch let error as URLError {
                    continuation.finish(throwing: Self.map(error))
                } catch {
                    continuation.finish(throwing: RelayError.malformed)
                }
            }
            continuation.onTermination = { _ in task.cancel() }
        }
    }

    /// Streams Aura speech for `text` as raw PCM (16-bit little-endian, 24 kHz, mono; relay `routes/tts.ts`), in
    /// chunks of about 100 ms. Cancel the consuming task to stop.
    func speech(_ text: String) -> AsyncThrowingStream<Data, Error> {
        struct Body: Encodable { let text: String }
        return AsyncThrowingStream { continuation in
            guard let token = bearer() else {
                continuation.finish(throwing: RelayError.unauthorized)
                return
            }
            let request: URLRequest
            do {
                request = try makeRequest(path: "v1/tts", body: Body(text: ProSession.clamp(text, toUTF16: 1000)),
                                          accept: "audio/L16", bearer: token)
            } catch {
                continuation.finish(throwing: RelayError.rejected(code: "encoding"))
                return
            }
            let task = Task {
                do {
                    let (bytes, response) = try await session.bytes(for: request, delegate: NoRedirects())
                    let status = (response as? HTTPURLResponse)?.statusCode ?? 0
                    guard status == 200 else {
                        forgetSession(onStatus: status)
                        throw await Self.error(status: status, bytes: bytes)
                    }
                    let dataTask = bytes.task
                    try await withTaskCancellationHandler {
                        var chunk = Data()
                        chunk.reserveCapacity(Self.speechChunkBytes)
                        var total = 0
                        for try await byte in bytes {
                            chunk.append(byte)
                            total += 1
                            if total > Self.maxSpeechBytes { throw RelayError.malformed }
                            // whole samples only: a chunk never splits a 16-bit sample
                            if chunk.count >= Self.speechChunkBytes {
                                continuation.yield(chunk)
                                chunk.removeAll(keepingCapacity: true)
                            }
                        }
                        if chunk.count >= 2 { continuation.yield(chunk.prefix(chunk.count & ~1)) }
                    } onCancel: {
                        dataTask.cancel()
                    }
                    continuation.finish()
                } catch let error as RelayError {
                    continuation.finish(throwing: error)
                } catch let error as URLError where error.code == .cancelled {
                    continuation.finish(throwing: CancellationError())
                } catch is CancellationError {
                    continuation.finish(throwing: CancellationError())
                } catch let error as URLError {
                    continuation.finish(throwing: Self.map(error))
                } catch {
                    continuation.finish(throwing: RelayError.malformed)
                }
            }
            continuation.onTermination = { _ in task.cancel() }
        }
    }

    /// 100 ms of 24 kHz 16-bit mono.
    static let speechChunkBytes = 4800
    /// A spoken answer is a few seconds; a minute of audio means the stream is broken.
    private static let maxSpeechBytes = 48_000 * 60

    private static func pump(_ bytes: URLSession.AsyncBytes, into continuation: AsyncThrowingStream<RelayEvent, Error>.Continuation) async throws {
        var parser = SSEParser()
        var chunk: [UInt8] = []
        chunk.reserveCapacity(flushBytes)
        var total = 0
        let deadline = Date.now.addingTimeInterval(maxTurnSeconds)
        for try await byte in bytes {
            total += 1
            // the request timeout is per idle gap; these bound a stream that keeps trickling
            if total > maxStreamBytes || Date.now > deadline { throw RelayError.malformed }
            chunk.append(byte)
            guard byte == UInt8(ascii: "\n") || chunk.count >= flushBytes else { continue }
            for event in parser.push(chunk) { continuation.yield(event) }
            chunk.removeAll(keepingCapacity: true)
        }
        for event in parser.push(chunk) + parser.finish() { continuation.yield(event) }
    }

    private func makeRequest(path: String, body: some Encodable, accept: String, bearer: String?) throws -> URLRequest {
        var request = URLRequest(url: config.baseURL.appending(path: path))
        request.httpMethod = "POST"
        request.timeoutInterval = 30
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue(accept, forHTTPHeaderField: "Accept")
        if let bearer { request.setValue("Bearer \(bearer)", forHTTPHeaderField: "Authorization") }
        request.httpBody = try JSONEncoder().encode(body)
        return request
    }

    /// The token rides in the Authorization header: never follow a redirect that could carry it to another host.
    private final class NoRedirects: NSObject, URLSessionTaskDelegate {
        func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse,
                        newRequest request: URLRequest) async -> URLRequest? { nil }
    }

    private struct ErrorBody: Decodable {
        struct Inner: Decodable { let code: String }
        let error: Inner
    }

    private static func error(status: Int, bytes: URLSession.AsyncBytes) async -> RelayError {
        var data = Data()
        do {
            for try await byte in bytes {
                data.append(byte)
                if data.count >= maxErrorBytes { break }
            }
        } catch {
            // the status alone still says what went wrong
        }
        return RelayError.from(status: status, code: (try? JSONDecoder().decode(ErrorBody.self, from: data))?.error.code)
    }

    private static func map(_ error: URLError) -> RelayError {
        switch error.code {
        case .notConnectedToInternet, .networkConnectionLost, .dataNotAllowed, .internationalRoamingOff: .offline
        default: .unavailable
        }
    }
}
