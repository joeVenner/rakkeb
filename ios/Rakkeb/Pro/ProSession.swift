import Foundation
import Observation

/// One Pro conversation about one product: sends turns, streams the answer into a caption, keeps a short history.
/// One turn in flight at a time; asking again cancels the previous turn. Nothing is stored: history lives in memory
/// for this screen only.
@MainActor
@Observable
final class ProSession {
    enum Phase: Equatable {
        case idle
        /// The turn is out; `ack` is the relay's acknowledgement once it arrives.
        case thinking(ack: String?)
        case answering
        /// The answer streamed to the end.
        case answered
        /// The model judged the words were not meant for it and said nothing.
        case quiet
        /// The person stopped the answer.
        case stopped
        case failed(String)
    }

    let productID: String
    private(set) var phase: Phase = .idle
    /// The answer being spoken, as it streams in.
    private(set) var caption = ""
    private(set) var question = ""
    private(set) var highlights: [PointHighlight] = []
    private(set) var history: [HistoryTurn] = []
    /// Set when the relay refused the account: the screen checks whether to show sign-in again.
    private(set) var lostAccess = false

    /// The relay keeps at most 8 history turns (relay `schemas.ts`).
    nonisolated static let maxHistory = 8
    /// The relay's limit for a question or a history turn, in UTF-16 code units (what zod's `.max` counts).
    nonisolated static let maxTurnUTF16 = 1000
    /// A spoken answer is 1 to 3 sentences; a longer caption is a broken stream.
    nonisolated static let maxCaptionUTF16 = 4000

    private let client: RelayClient
    @ObservationIgnored private var task: Task<Void, Never>?
    /// Identifies the current turn: a cancelled turn whose last events or error arrive late must not touch the next.
    @ObservationIgnored private var turnID = 0
    @ObservationIgnored private var sawDone = false
    @ObservationIgnored private var sawQuiet = false

    init(productID: String, client: RelayClient) {
        self.productID = productID
        self.client = client
    }

    var isBusy: Bool {
        switch phase {
        case .thinking, .answering: true
        case .idle, .answered, .quiet, .stopped, .failed: false
        }
    }

    /// Sends `question` with the snapshot (JPEG data from `Snapshot.jpeg`) about step `stepIndex`.
    func ask(_ question: String, snapshot: Data, stepIndex: Int, addressed: Bool = false) {
        let text = Self.clamp(question.trimmingCharacters(in: .whitespacesAndNewlines), toUTF16: Self.maxTurnUTF16)
        guard !text.isEmpty else { return }
        task?.cancel()
        turnID += 1
        let id = turnID
        self.question = text
        caption = ""
        highlights = []
        sawDone = false
        sawQuiet = false
        lostAccess = false
        phase = .thinking(ack: nil)
        let request = TurnRequest(productId: productID, stepIndex: stepIndex, transcript: text,
                                  image: snapshot.base64EncodedString(), history: history, addressed: addressed)
        task = Task { [weak self] in
            await self?.run(request, question: text, id: id)
        }
    }

    /// Stops the turn in flight (the relay stops its upstream calls too). What was said so far stays, marked stopped.
    func cancel() {
        task?.cancel()
        task = nil
        turnID += 1
        if isBusy { phase = .stopped }
    }

    private func run(_ request: TurnRequest, question: String, id: Int) async {
        var outcome: Phase
        do {
            for try await event in client.turn(request) {
                guard id == turnID else { return }
                apply(event)
            }
            if case .failed = phase { outcome = phase }
            // a stream that ends without `done` was cut off (a dropped connection can end the bytes cleanly)
            else if !sawDone { outcome = .failed(Self.cutShort) }
            else { outcome = sawQuiet && caption.isEmpty ? .quiet : .answered }
        } catch is CancellationError {
            return
        } catch let error as RelayError {
            if id == turnID, error == .unauthorized || error == .notAllowed { lostAccess = true }
            outcome = .failed(error.userMessage)
        } catch {
            outcome = .failed(RelayError.malformed.userMessage)
        }
        guard id == turnID else { return }
        if outcome == .answered { remember(question: question) }
        phase = outcome
    }

    nonisolated static let cutShort = "The answer was cut short. Ask again if you need more."

    /// Applies one stream event to the current turn. A failed turn ignores anything that follows.
    func apply(_ event: RelayEvent) {
        if case .failed = phase { return }
        switch event {
        case .ack(let say):
            if case .thinking = phase { phase = .thinking(ack: say) }
        case .text(let delta):
            caption = Self.clamp(caption + delta, toUTF16: Self.maxCaptionUTF16)
            phase = .answering
        case .quiet:
            sawQuiet = true
        case .point(let highlight):
            if !highlight.outlines.isEmpty { highlights.append(highlight) }
        case .done(let truncated):
            sawDone = true
            // a truncated answer is shown but not remembered as a complete one; a quiet reply has nothing to cut short
            if truncated, !(sawQuiet && caption.isEmpty) { phase = .failed(Self.cutShort) }
        case .failed:
            // the relay's codes are for logs; the person gets one plain sentence
            phase = .failed(caption.isEmpty ? RelayError.unavailable.userMessage : Self.cutShort)
        }
    }

    private func remember(question: String) {
        let answer = caption.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !answer.isEmpty else { return }
        history.append(HistoryTurn(role: .user, text: question))
        history.append(HistoryTurn(role: .assistant, text: Self.clamp(answer, toUTF16: Self.maxTurnUTF16)))
        if history.count > Self.maxHistory { history.removeFirst(history.count - Self.maxHistory) }
    }

    /// The longest prefix of `text` within `limit` UTF-16 code units, cut on a character boundary.
    nonisolated static func clamp(_ text: String, toUTF16 limit: Int) -> String {
        guard text.utf16.count > limit else { return text }
        var out = ""
        var used = 0
        for character in text {
            let size = character.utf16.count
            if used + size > limit { break }
            out.append(character)
            used += size
        }
        return out
    }
}
