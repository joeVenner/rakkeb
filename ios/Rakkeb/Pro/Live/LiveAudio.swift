@preconcurrency import AVFoundation
import Speech

/// The call's audio: an always-on microphone with echo cancellation, on-device transcription, and playback of the
/// assistant's voice through the same engine (so the echo canceller knows what to remove from the microphone).
///
/// Speech never leaves the phone: recognition is forced on-device; only the final text is sent as a question.
@MainActor
final class LiveAudio {
    enum Failure: Error { case microphoneDenied, speechDenied, speechUnavailable }

    /// Called with the whole current utterance each time recognition hears more.
    var onHeard: ((String) -> Void)?
    /// Called when everything queued for playback has been heard.
    var onFinishedSpeaking: (() -> Void)?
    /// Called when recognition stopped by itself (Apple's limit of about a minute per utterance, or an error).
    var onRecognitionEnded: ((_ failed: Bool) -> Void)?
    /// Called when the system took the audio away (a phone call, Siri, a route change): the call cannot go on as is.
    var onInterrupted: (() -> Void)?

    private let engine = AVAudioEngine()
    private let player = AVAudioPlayerNode()
    private let recognizer = SFSpeechRecognizer(locale: Locale(identifier: "en-US"))
    private let feed = RecognitionFeed()
    private var task: SFSpeechRecognitionTask?
    private var generation = 0
    private var pendingBuffers = 0
    /// Bumped when playback is cut: completions of buffers from before the cut arrive late and must not count.
    private var playbackEpoch = 0
    private var isRunning = false
    private var observers: [any NSObjectProtocol] = []

    /// What `/v1/tts` sends: 16-bit mono at 24 kHz, played as float.
    static let speechRate: Double = 24_000
    private let playFormat = AVAudioFormat(commonFormat: .pcmFormatFloat32, sampleRate: speechRate, channels: 1, interleaved: false)!

    var isSpeaking: Bool { pendingBuffers > 0 }

    /// Asks for the microphone and on-device speech, then starts listening.
    func start() async throws {
        guard await AVAudioApplication.requestRecordPermission() else { throw Failure.microphoneDenied }
        guard await Self.speechAuthorization() == .authorized else { throw Failure.speechDenied }
        guard let recognizer, recognizer.isAvailable, recognizer.supportsOnDeviceRecognition else { throw Failure.speechUnavailable }

        let audioSession = AVAudioSession.sharedInstance()
        try audioSession.setCategory(.playAndRecord, mode: .voiceChat, options: [.defaultToSpeaker, .allowBluetoothHFP])
        try audioSession.setActive(true)
        try engine.inputNode.setVoiceProcessingEnabled(true)
        engine.attach(player)
        engine.connect(player, to: engine.mainMixerNode, format: playFormat)
        Self.installTap(on: engine.inputNode, feed: feed)
        engine.prepare()
        try engine.start()
        player.play()
        isRunning = true
        observers = Self.observeInterruptions(of: engine, interrupted: { [weak self] in
            Task { @MainActor in self?.onInterrupted?() }
        }, reconfigured: { [weak self] in
            Task { @MainActor in self?.engineReconfigured() }
        })
        restartRecognition()
    }

    /// Releases the microphone and the audio session. Safe to call at any point, also after a start that failed
    /// half way, and more than once.
    func stop() {
        isRunning = false
        observers.forEach(NotificationCenter.default.removeObserver)
        observers = []
        generation += 1
        task?.cancel()
        task = nil
        feed.set(nil)
        playbackEpoch += 1
        player.stop()
        engine.inputNode.removeTap(onBus: 0)
        engine.stop()
        pendingBuffers = 0
        do {
            try AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
        } catch {
            // another app may hold the session; ours is released either way
        }
    }

    /// Stops or resumes listening; while stopped nothing is transcribed.
    func setListening(_ on: Bool) {
        // silences the microphone itself, not only the transcript
        if isRunning { engine.inputNode.isVoiceProcessingInputMuted = !on }
        if on {
            restartRecognition()
        } else {
            generation += 1
            task?.cancel()
            task = nil
            feed.set(nil)
        }
    }

    /// Ends the current utterance and starts listening for the next one.
    func restartRecognition() {
        guard isRunning, let recognizer else { return }
        task?.cancel()
        generation += 1
        let request = SFSpeechAudioBufferRecognitionRequest()
        request.requiresOnDeviceRecognition = true
        request.shouldReportPartialResults = true
        request.addsPunctuation = true
        request.taskHint = .dictation
        // the assistant's name is not an English word: without the hint it comes out as "rack up" or "rocket"
        request.contextualStrings = ["Rakkeb"]
        feed.set(request)
        let id = generation
        task = Self.recognize(request, with: recognizer, heard: { [weak self] text in
            Task { @MainActor in
                // a cancelled utterance can still report once; only the current one counts
                guard let self, id == self.generation, !text.isEmpty else { return }
                self.onHeard?(text)
            }
        }, ended: { [weak self] failed in
            Task { @MainActor in
                guard let self, id == self.generation, self.isRunning else { return }
                self.onRecognitionEnded?(failed)
            }
        })
    }

    /// Queues one chunk of `/v1/tts` audio (16-bit little-endian PCM).
    func play(pcm: Data) {
        // the engine stops on its own on an interruption or a route change; playing then would crash
        guard isRunning, engine.isRunning, let buffer = Self.floatBuffer(fromPCM16: pcm, format: playFormat) else { return }
        pendingBuffers += 1
        let epoch = playbackEpoch
        Self.schedule(buffer, on: player) { [weak self] in
            Task { @MainActor in self?.bufferPlayed(epoch: epoch) }
        }
        if !player.isPlaying { player.play() }
    }

    /// Cuts the voice off now (the person started talking, or the call ended).
    func stopSpeaking() {
        playbackEpoch += 1
        player.stop()
        pendingBuffers = 0
        if isRunning, engine.isRunning { player.play() }
    }

    /// A route change (headphones, Bluetooth) stops the engine: start it again, and pause the call only if that fails.
    private func engineReconfigured() {
        guard isRunning, !engine.isRunning else { return }
        do {
            try engine.start()
            player.play()
        } catch {
            onInterrupted?()
        }
    }

    private func bufferPlayed(epoch: Int) {
        guard epoch == playbackEpoch, pendingBuffers > 0 else { return }
        pendingBuffers -= 1
        if pendingBuffers == 0 { onFinishedSpeaking?() }
    }

    // MARK: off the main actor
    // The tap, recognition and playback callbacks run on audio threads. They are built in nonisolated functions so
    // they do not inherit main-actor isolation (which would trap at runtime on those threads).

    private nonisolated static func installTap(on node: AVAudioInputNode, feed: RecognitionFeed) {
        let format = node.outputFormat(forBus: 0)
        node.installTap(onBus: 0, bufferSize: 1024, format: format) { buffer, _ in
            feed.append(buffer)
        }
    }

    private nonisolated static func recognize(_ request: SFSpeechAudioBufferRecognitionRequest, with recognizer: SFSpeechRecognizer,
                                              heard: @escaping @Sendable (String) -> Void,
                                              ended: @escaping @Sendable (_ failed: Bool) -> Void) -> SFSpeechRecognitionTask {
        recognizer.recognitionTask(with: request) { result, error in
            if let result { heard(result.bestTranscription.formattedString) }
            if error != nil { ended(true) } else if result?.isFinal == true { ended(false) }
        }
    }

    private nonisolated static func observeInterruptions(of engine: AVAudioEngine, interrupted: @escaping @Sendable () -> Void,
                                                         reconfigured: @escaping @Sendable () -> Void) -> [any NSObjectProtocol] {
        let center = NotificationCenter.default
        return [
            center.addObserver(forName: AVAudioSession.interruptionNotification, object: nil, queue: nil) { note in
                let raw = note.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt
                if raw == AVAudioSession.InterruptionType.began.rawValue { interrupted() }
            },
            center.addObserver(forName: .AVAudioEngineConfigurationChange, object: engine, queue: nil) { _ in reconfigured() },
            center.addObserver(forName: AVAudioSession.mediaServicesWereResetNotification, object: nil, queue: nil) { _ in interrupted() },
        ]
    }

    private nonisolated static func schedule(_ buffer: AVAudioPCMBuffer, on player: AVAudioPlayerNode, done: @escaping @Sendable () -> Void) {
        player.scheduleBuffer(buffer, completionCallbackType: .dataPlayedBack) { _ in done() }
    }

    private nonisolated static func speechAuthorization() async -> SFSpeechRecognizerAuthorizationStatus {
        await withCheckedContinuation { continuation in
            SFSpeechRecognizer.requestAuthorization { continuation.resume(returning: $0) }
        }
    }

    /// 16-bit little-endian mono PCM to a float buffer; nil for an empty chunk.
    nonisolated static func floatBuffer(fromPCM16 data: Data, format: AVAudioFormat) -> AVAudioPCMBuffer? {
        let frames = data.count / 2
        guard frames > 0, let buffer = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: AVAudioFrameCount(frames)),
              let out = buffer.floatChannelData?[0] else { return nil }
        data.withUnsafeBytes { raw in
            for i in 0..<frames {
                let sample = Int16(littleEndian: raw.loadUnaligned(fromByteOffset: i * 2, as: Int16.self))
                out[i] = Float(sample) / 32768
            }
        }
        buffer.frameLength = AVAudioFrameCount(frames)
        return buffer
    }
}

/// Hands microphone buffers from the audio thread to the current recognition request.
final class RecognitionFeed: @unchecked Sendable {
    private let lock = NSLock()
    private var request: SFSpeechAudioBufferRecognitionRequest?

    // Both under the lock: a buffer must never be appended to a request after its endAudio().
    func set(_ request: SFSpeechAudioBufferRecognitionRequest?) {
        lock.withLock {
            self.request?.endAudio()
            self.request = request
        }
    }

    func append(_ buffer: AVAudioPCMBuffer) {
        lock.withLock { request?.append(buffer) }
    }
}
