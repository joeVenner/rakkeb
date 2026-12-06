@preconcurrency import AVFoundation
import Foundation
import Observation

/// One live call with the assistant: the camera is on, the phone listens, and when the person stops talking the
/// current frame and their words go out as one question. The answer is spoken sentence by sentence as it streams
/// in; talking over it cuts it off.
@MainActor
@Observable
final class LiveCall {
    enum Mode: Equatable {
        case starting
        case listening
        case thinking
        case speaking
        /// The call stopped (the app went to the background, or the system took the audio): resume starts a new one.
        case paused(String)
        case failed(String)
    }

    private(set) var mode: Mode = .starting
    /// What the phone is hearing right now, before it is sent.
    private(set) var heard = ""
    private(set) var cameraPosition: AVCaptureDevice.Position = .back
    private(set) var isMuted = false
    /// Set when the relay refused the session while speaking: the screen asks to sign in again.
    private(set) var lostAccess = false
    /// The last sentence judged not meant for the assistant, on the phone or by the model; tapping the orb sends it.
    private(set) var skipped: String? { didSet { skippedAt = skipped == nil ? nil : .now } }
    @ObservationIgnored private var skippedAt: ContinuousClock.Instant?
    /// A skipped sentence stops being offered after this long: by then it is about something else.
    static let skippedOffer: Duration = .seconds(20)
    let session: ProSession
    let camera = LiveCamera()
    /// The borders the answer draws around the parts it mentions.
    let highlights = LiveHighlights()

    /// Silence that ends a question.
    static let endOfSpeech: Duration = .milliseconds(900)
    /// Right after it spoke, an utterance shorter than this is the tail of its own voice, not a question.
    static let interruptWords = 3
    /// Shorter utterances are noise, not questions.
    static let minimumWords = 2
    /// After the voice stops, recognition is still catching up on its last words: they count as said while busy.
    static let echoHoldOff: Duration = .milliseconds(900)
    /// Said the moment a question goes out, while the answer is on its way, so the call never goes silent. Recorded
    /// ahead of time in the answers' Aura voice and shipped in the app (`Resources/Voice/<file>.pcm`: linear16,
    /// 24 kHz, mono, silence trimmed), so one plays with no wait and no request.
    static let fillers: [(file: String, text: String)] = [
        ("filler-1", "Let me look."), ("filler-2", "One moment."), ("filler-3", "Let me check."),
        ("filler-4", "Okay, let me see."), ("filler-5", "Hmm, let me take a look."), ("filler-6", "Give me a second."),
        ("filler-7", "Alright, checking."), ("filler-8", "Let me see."),
    ]
    /// The fillers' audio, read from the bundle on first use.
    static let fillerAudio: [(text: String, pcm: Data)] = fillers.compactMap { filler in
        guard let url = Bundle.main.url(forResource: filler.file, withExtension: "pcm", subdirectory: "Voice"),
              let pcm = try? Data(contentsOf: url), !pcm.isEmpty else { return nil }
        return (filler.text, pcm)
    }
    /// Apple ends a recognition task after about a minute: restart quiet ones before that, never mid-sentence.
    static let recognitionRefresh: Duration = .seconds(50)

    private let client: RelayClient
    private let audio = LiveAudio()
    private let synthesizer = AVSpeechSynthesizer()
    private let product: Product
    /// The step the person is on; the guide stays open during the call, so it follows them.
    private(set) var stepIndex: Int
    /// Words of the product and the current step, for the addressee rules.
    @ObservationIgnored private var vocabulary: Set<String>
    @ObservationIgnored private var lastHeardAt: ContinuousClock.Instant?
    @ObservationIgnored private var utteranceBeganWhileBusy = false
    /// True from the moment a question goes out until it has finished answering (plus the echo hold-off): nothing
    /// is transcribed meanwhile, so it never hears itself and noise never cuts it off. Tapping the orb stops it.
    @ObservationIgnored private var isHolding = false
    /// A question is on its way but not sent yet (the camera frame is being taken): the turn has started.
    @ObservationIgnored private var isAsking = false
    @ObservationIgnored private var filler = FillerPolicy(isSure: false)
    @ObservationIgnored private var ticker: Task<Void, Never>?
    @ObservationIgnored private var speaker: Task<Void, Never>?
    @ObservationIgnored private var sentences: AsyncStream<String>.Continuation?
    @ObservationIgnored private var unspokenSentences = 0
    @ObservationIgnored private var spokenOffset = 0
    @ObservationIgnored private var useAppleVoice = false
    @ObservationIgnored private var voiceFailures = 0
    /// Once ended, nothing may start again: a start still waiting on a permission prompt checks this when it wakes.
    @ObservationIgnored private var isEnded = false
    @ObservationIgnored private var recentRecognitionFailures: [ContinuousClock.Instant] = []
    @ObservationIgnored private var listeningSince: ContinuousClock.Instant = .now
    /// The small copy of the frame the current question was asked about (the answer's outlines describe it). Only
    /// this copy is kept, never the JPEG, and only while the answer's borders can still appear.
    @ObservationIgnored private var questionFrame: LiveCamera.TrackFrame?
    /// Point results from the camera queue, applied on the main actor in the order they were made.
    @ObservationIgnored private var trackUpdates: AsyncStream<(generation: Int, update: PartTracker.Update)>.Continuation?
    @ObservationIgnored private var trackConsumer: Task<Void, Never>?
    /// How many of the turn's point results are already followed.
    @ObservationIgnored private var followedPoints = 0
    /// Increases with every question, so a slower frame encode for an older question cannot overwrite a newer one.
    @ObservationIgnored private var askTicket = 0
    @ObservationIgnored private var speakerEpoch = 0
    @ObservationIgnored private var spokeFailure = false
    /// What it said recently, to recognise its own voice leaking back into the microphone.
    @ObservationIgnored private var recentlySpoken: [(text: String, at: ContinuousClock.Instant)] = []
    @ObservationIgnored private var lastVoiceAt: ContinuousClock.Instant?
    @ObservationIgnored private var fillerIndex = Int.random(in: 0..<LiveCall.fillers.count)

    init(product: Product, stepIndex: Int, client: RelayClient) {
        self.client = client
        self.product = product
        let step = min(max(stepIndex, 0), product.steps - 1)
        self.stepIndex = step
        vocabulary = Self.vocabulary(product, step)
        session = ProSession(productID: product.id, client: client)
        highlights.onExpired = { [weak self] in
            self?.camera.stopFollowing()
            self?.questionFrame = nil
        }
        let (stream, continuation) = AsyncStream<(generation: Int, update: PartTracker.Update)>.makeStream(bufferingPolicy: .bufferingNewest(8))
        trackUpdates = continuation
        trackConsumer = Task { [weak self] in
            for await item in stream {
                self?.highlights.apply(item.update, generation: item.generation)
            }
        }
    }

    /// The person moved to another step in the guide: later questions are about that one.
    func setStep(_ index: Int) {
        let step = min(max(index, 0), product.steps - 1)
        guard step != stepIndex else { return }
        stepIndex = step
        vocabulary = Self.vocabulary(product, step)
        // the borders belong to the last step's answer
        clearHighlights()
    }

    private static func vocabulary(_ product: Product, _ step: Int) -> Set<String> {
        let title = product.stepTitles.indices.contains(step) ? product.stepTitles[step] : ""
        return Addressee.vocabulary(productName: product.name, stepTitle: title)
    }

    // MARK: lifecycle

    func start() async {
        do {
            try await camera.start()
            // closed while the camera was starting (or its permission prompt was up): release it again
            guard !isEnded else { return releaseDevices() }
            audio.onHeard = { [weak self] text in self?.didHear(text) }
            audio.onRecognitionEnded = { [weak self] failed in self?.recognitionEnded(failed: failed) }
            audio.onInterrupted = { [weak self] in self?.pause("The call was interrupted.") }
            try await audio.start()
            guard !isEnded else { return releaseDevices() }
            listeningSince = .now
            // read the fillers now, not on the first question's main-actor turn
            _ = Self.fillerAudio.count
        } catch {
            // already paused (backgrounded during a permission prompt): keep the pause and its Resume
            guard !isEnded else { return }
            end()
            mode = .failed(Self.message(for: error))
            return
        }
        startSpeaker()
        ticker = Task { [weak self] in
            while !Task.isCancelled {
                try? await Task.sleep(for: .milliseconds(150))
                self?.tick()
            }
        }
        mode = .listening
    }

    func end() {
        isEnded = true
        ticker?.cancel()
        speaker?.cancel()
        sentences?.finish()
        session.cancel()
        clearHighlights()
        trackUpdates?.finish()
        trackConsumer?.cancel()
        synthesizer.stopSpeaking(at: .immediate)
        releaseDevices()
    }

    /// Ends the call but keeps the screen, which offers to resume (a new call).
    func pause(_ reason: String) {
        guard !isEnded else { return }
        end()
        mode = .paused(reason)
    }

    private func releaseDevices() {
        audio.stop()
        camera.stop()
    }

    func flipCamera() async {
        let next: AVCaptureDevice.Position = cameraPosition == .back ? .front : .back
        clearHighlights()
        do {
            try await camera.flip(to: next)
            cameraPosition = next
        } catch {
            // the old camera keeps running; nothing else to do
        }
    }

    /// Muted, the microphone input is silenced and nothing is transcribed.
    func toggleMute() {
        isMuted.toggle()
        heard = ""
        lastHeardAt = nil
        audio.setListening(!isMuted && !isHolding)
        listeningSince = .now
    }

    /// The person tapped the orb while it was thinking or talking: stop the answer.
    func stopAnswer() {
        guard !isEnded, mode == .thinking || mode == .speaking else { return }
        // a question still waiting for its frame must not go out after all
        askTicket += 1
        isAsking = false
        interrupt()
    }

    /// Recognition stops by itself after about a minute or on an error: start again, unless it keeps failing.
    private func recognitionEnded(failed: Bool) {
        guard !isEnded, !isMuted, !isHolding else { return }
        if failed {
            let now = ContinuousClock.now
            recentRecognitionFailures = recentRecognitionFailures.filter { now - $0 < .seconds(10) } + [now]
            if recentRecognitionFailures.count > 3 {
                pause("Listening stopped working. Resume to try again.")
                return
            }
        }
        if !heard.isEmpty {
            endUtterance()
        } else {
            audio.restartRecognition()
            listeningSince = .now
        }
    }

    // MARK: listening

    private func didHear(_ text: String) {
        guard !isMuted, !isEnded, !isHolding, !synthesizer.isSpeaking else { return }
        if heard.isEmpty { utteranceBeganWhileBusy = isBusyOrJustSpoke }
        heard = text
        lastHeardAt = .now
    }

    /// Stops transcribing while it answers. Barge-in by voice was removed: through the speaker its own voice and room
    /// noise kept being heard as speech, cutting answers off and coming back as questions.
    private func holdListening() {
        guard !isHolding else { return }
        isHolding = true
        heard = ""
        lastHeardAt = nil
        audio.setListening(false)
    }

    /// Listens again, with a fresh utterance, so nothing heard while it talked can become a question.
    private func resumeListening() {
        isHolding = false
        if !isMuted { audio.setListening(true) }
        listeningSince = .now
    }

    private var isBusyOrJustSpoke: Bool {
        if mode == .thinking || mode == .speaking { return true }
        guard let last = lastVoiceAt else { return false }
        return ContinuousClock.now - last < Self.echoHoldOff
    }

    private func tick() {
        guard !isEnded else { return }
        let now = ContinuousClock.now
        if audio.isSpeaking || synthesizer.isSpeaking { lastVoiceAt = now }
        recentlySpoken.removeAll { now - $0.at > .seconds(20) }
        if let at = skippedAt, now - at >= Self.skippedOffer { skipped = nil }
        if let last = lastHeardAt, !heard.isEmpty, now - last >= Self.endOfSpeech {
            endUtterance()
        }
        if heard.isEmpty, !isMuted, !isHolding, now - listeningSince >= Self.recognitionRefresh {
            audio.restartRecognition()
            listeningSince = now
        }
        if mode == .speaking, !session.isBusy, unspokenSentences == 0, !audio.isSpeaking, !synthesizer.isSpeaking {
            mode = .listening
        }
        if mode == .thinking, !isAsking, !session.isBusy, unspokenSentences == 0 {
            mode = .listening
        }
        if isHolding, !isAsking, mode == .listening, !audio.isSpeaking, !synthesizer.isSpeaking,
           lastVoiceAt.map({ now - $0 >= Self.echoHoldOff }) ?? true {
            resumeListening()
        }
    }

    private func endUtterance() {
        let text = heard.trimmingCharacters(in: .whitespacesAndNewlines)
        let wasBusy = utteranceBeganWhileBusy
        heard = ""
        lastHeardAt = nil
        audio.restartRecognition()
        listeningSince = .now
        let words = SpeechText.wordCount(text)
        // a few words heard while it was talking, or words it said itself, are its own voice leaking through
        if words < Self.minimumWords || (wasBusy && words < Self.interruptWords) { return }
        if wasBusy, SpeechText.isEcho(text, of: recentlySpoken.map(\.text)) { return }
        // said to someone else in the room: keep listening, send nothing, and show what was skipped
        let verdict = Addressee.judge(text, context: addresseeContext)
        if case .someoneElse = verdict {
            skipped = text
            return
        }
        send(text, addressed: false, isSure: Self.isSure(verdict))
    }

    /// The phone is sure the words were for the assistant (a wake word, a command, a follow-up...).
    static func isSure(_ verdict: Addressee.Verdict) -> Bool {
        if case .assistant = verdict { return true }
        return false
    }

    /// Sends the skipped sentence after all: the person tapped the orb to say it was meant for the assistant.
    func sendSkipped() {
        guard let text = skipped, !isEnded else { return }
        send(text, addressed: true, isSure: true)
    }

    private var addresseeContext: Addressee.Context {
        let since = lastVoiceAt.map { last -> Double in
            let elapsed = ContinuousClock.now - last
            return Double(elapsed.components.seconds) + Double(elapsed.components.attoseconds) / 1e18
        }
        return Addressee.Context(vocabulary: vocabulary, secondsSinceAnswer: since)
    }

    private func send(_ text: String, addressed: Bool, isSure: Bool) {
        askTicket += 1
        let ticket = askTicket
        // from here until it has answered, nothing is transcribed; the turn counts as started (and can be stopped)
        // while the frame is being taken
        holdListening()
        isAsking = true
        mode = .thinking
        Task { await ask(text, ticket: ticket, addressed: addressed, isSure: isSure) }
    }

    private func ask(_ text: String, ticket: Int, addressed: Bool, isSure: Bool) async {
        // a newer question (or a stop) owns the flag once the ticket moved on
        defer { if ticket == askTicket { isAsking = false } }
        let frame = await camera.questionFrame()
        guard ticket == askTicket, !isEnded else { return }
        guard let frame else {
            interrupt()
            enqueue("I cannot see the camera yet. Ask me again in a moment.")
            return
        }
        // only now is it on its way: without a frame a tapped sentence stays on offer
        if skipped == text { skipped = nil }
        interrupt()
        spokenOffset = 0
        spokeFailure = false
        clearHighlights()
        questionFrame = frame.trackFrame
        followedPoints = 0
        session.ask(text, snapshot: frame.jpeg, stepIndex: stepIndex, addressed: addressed)
        mode = .thinking
        filler = FillerPolicy(isSure: isSure)
        if filler.atSend() { playFiller() }
    }

    /// Stops the answer in progress: the turn, the queued sentences and the voice.
    private func interrupt() {
        session.cancel()
        // what was not said yet stays unsaid
        spokenOffset = session.caption.utf16.count
        speaker?.cancel()
        sentences?.finish()
        audio.stopSpeaking()
        synthesizer.stopSpeaking(at: .immediate)
        startSpeaker()
        mode = .listening
    }

    // MARK: pointing

    /// Called when the answer's point results change: follows every outline of this turn, from the question frame.
    func pointsChanged() {
        let points = session.highlights
        guard !isEnded, let frame = questionFrame, points.count > followedPoints else { return }
        followedPoints = points.count
        var shapes: [PartTracker.Shape] = []
        for point in points {
            for object in HighlightGeometry.normalized(point) where shapes.count < HighlightGeometry.maxShapes {
                shapes.append(PartTracker.Shape(id: shapes.count, phrase: HighlightGeometry.displayPhrase(point.phrase), polygons: object))
            }
        }
        guard !shapes.isEmpty else { return }
        // a second point result restarts from the question frame with both, so they share one alignment
        let generation = highlights.begin(frameSize: frame.size)
        let updates = trackUpdates
        camera.follow(shapes, from: frame) { update in updates?.yield((generation, update)) }
    }

    /// Hides the borders and stops following; a late point result of the same turn is ignored too, since it would
    /// describe a step or a camera that is no longer on screen.
    private func clearHighlights() {
        highlights.clear()
        camera.stopFollowing()
        questionFrame = nil
    }

    // MARK: speaking

    /// Plays the next filler straight away. The answer's sentences queue behind it on the same player, and talking
    /// over it cuts it off like any answer.
    private func playFiller() {
        // Apple's fallback voice is not echo-cancelled, and mixing two voices sounds broken
        guard !isEnded, !useAppleVoice else { return }
        let audio = Self.fillerAudio
        guard !audio.isEmpty else { return }
        let filler = audio[fillerIndex % audio.count]
        fillerIndex += 1
        // remembered like any sentence it says, so its echo in the microphone is not taken for a question
        recentlySpoken.append((filler.text, .now))
        lastVoiceAt = .now
        self.audio.play(pcm: filler.pcm)
    }

    /// Called whenever the streamed answer grows or the turn ends: queues the sentences that are complete.
    func answerChanged() {
        // end() cancels the turn, which changes the phase: that must not wake a paused call
        guard !isEnded else { return }
        let caption = session.caption
        // an unsure question gets its filler once the model has started an answer (so never before a quiet reply);
        // played before the first sentence is queued, and the sentence's voice takes longer to arrive anyway
        if session.phase == .answering, !caption.isEmpty, filler.atAnswerText() { playFiller() }
        let (complete, offset) = SpeechText.completeSentences(in: caption, after: spokenOffset)
        spokenOffset = offset
        complete.forEach(enqueue)
        switch session.phase {
        case .answered:
            if let rest = SpeechText.remainder(of: caption, after: spokenOffset) {
                spokenOffset = caption.utf16.count
                enqueue(rest)
            }
        case .failed(let message):
            if let rest = SpeechText.remainder(of: caption, after: spokenOffset) {
                spokenOffset = caption.utf16.count
                enqueue(rest)
            } else if caption.isEmpty, !spokeFailure {
                spokeFailure = true
                enqueue(message)
            }
        case .quiet:
            // the model judged it was not for it: same as a sentence skipped on the phone
            if skipped == nil { skipped = session.question }
        case .idle, .thinking, .answering, .stopped:
            break
        }
    }

    private func enqueue(_ sentence: String) {
        guard !isEnded else { return }
        holdListening()
        recentlySpoken.append((sentence, .now))
        unspokenSentences += 1
        mode = .speaking
        sentences?.yield(sentence)
    }

    private func startSpeaker() {
        let (stream, continuation) = AsyncStream<String>.makeStream()
        sentences = continuation
        unspokenSentences = 0
        speakerEpoch += 1
        let epoch = speakerEpoch
        speaker = Task { [weak self] in
            for await sentence in stream {
                guard let self, !Task.isCancelled, epoch == self.speakerEpoch else { return }
                await self.speak(sentence, epoch: epoch)
                // a cut-off speaker must not touch the counter of the one that replaced it
                guard !Task.isCancelled, epoch == self.speakerEpoch else { return }
                self.unspokenSentences = max(0, self.unspokenSentences - 1)
            }
        }
    }

    private func isCurrent(_ epoch: Int) -> Bool { !Task.isCancelled && epoch == speakerEpoch && !isEnded }

    /// Aura through the relay; Apple's on-device voice if that fails, for the rest of the call.
    private func speak(_ sentence: String, epoch: Int) async {
        if !useAppleVoice {
            var playedAny = false
            do {
                for try await chunk in client.speech(sentence) {
                    guard isCurrent(epoch) else { return }
                    audio.play(pcm: chunk)
                    playedAny = true
                }
                voiceFailures = 0
                return
            } catch is CancellationError {
                return
            } catch RelayError.unauthorized, RelayError.notAllowed {
                lostAccess = true
                return
            } catch RelayError.rateLimited {
                // the caption still shows it; skipping one sentence beats switching voices for the whole call
                return
            } catch {
                voiceFailures += 1
                // two failures in a row: the natural voice is down, use the phone's for the rest of the call
                if voiceFailures >= 2 { useAppleVoice = true }
                // half a sentence already played is not read again
                if playedAny { return }
            }
        }
        // a filler may still be playing on the engine: never two voices at once
        while audio.isSpeaking, isCurrent(epoch) { try? await Task.sleep(for: .milliseconds(50)) }
        guard isCurrent(epoch) else { return }
        let utterance = AVSpeechUtterance(string: sentence)
        utterance.voice = AVSpeechSynthesisVoice(language: "en-US")
        synthesizer.speak(utterance)
        // isSpeaking turns true a moment after speak(); wait for it before waiting for the end
        for _ in 0..<10 where !synthesizer.isSpeaking { try? await Task.sleep(for: .milliseconds(50)) }
        while synthesizer.isSpeaking, isCurrent(epoch) {
            try? await Task.sleep(for: .milliseconds(100))
        }
    }

    private static func message(for error: any Error) -> String {
        switch error {
        case LiveCamera.Failure.denied: "Allow camera access in Settings to show the assistant your build."
        case LiveCamera.Failure.noCamera: "This phone's camera is not available."
        case LiveAudio.Failure.microphoneDenied: "Allow microphone access in Settings to talk to the assistant."
        case LiveAudio.Failure.speechDenied: "Allow speech recognition in Settings. It runs on this phone."
        case LiveAudio.Failure.speechUnavailable: "On-device speech recognition is not available on this phone."
        default: "The call could not start. Try again."
        }
    }
}

/// When the short filler ("Let me look.") plays for one question: at once when the phone is sure the words were for
/// the assistant, otherwise only when the answer starts (an unsure sentence may get a quiet reply). At most once.
struct FillerPolicy: Equatable {
    let isSure: Bool
    private(set) var hasPlayed = false

    init(isSure: Bool) { self.isSure = isSure }

    mutating func atSend() -> Bool {
        guard isSure, !hasPlayed else { return false }
        hasPlayed = true
        return true
    }

    mutating func atAnswerText() -> Bool {
        guard !hasPlayed else { return false }
        hasPlayed = true
        return true
    }
}
