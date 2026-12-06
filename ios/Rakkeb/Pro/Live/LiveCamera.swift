@preconcurrency import AVFoundation
import CoreImage
import SwiftUI
import UIKit

/// The call's camera: a live preview, front/back flip, the latest frame as a JPEG when a question is sent, and the
/// tracker that keeps an answer's borders on their parts.
///
/// The session runs on its own queue (AVFoundation's rule: start, stop and reconfigure off the main thread). Frames
/// are only kept, never sent, until `questionFrame()` is called for a question.
final class LiveCamera: NSObject, AVCaptureVideoDataOutputSampleBufferDelegate, @unchecked Sendable {
    let session = AVCaptureSession()
    private let queue = DispatchQueue(label: "com.joevenner.rakkeb.camera")
    private let output = AVCaptureVideoDataOutput()
    private let lock = NSLock()
    /// Guarded by `lock`: written on the camera queue, read when a question is sent.
    private var latest: (buffer: CVPixelBuffer, at: ContinuousClock.Instant)?
    /// Camera queue only: once stopped, a start still waiting on the permission prompt does not turn the camera on.
    private var isStopped = false
    private var input: AVCaptureDeviceInput? // camera queue only
    private let context = CIContext(options: [.cacheIntermediates: false])
    /// Camera queue only, like the two below.
    private let tracker = PartTracker()
    private var onTrack: (@Sendable (PartTracker.Update) -> Void)?
    private var trackedFrames = 0

    /// What a question sends, and a small copy of the same frame for the tracker.
    struct QuestionFrame: Sendable {
        let jpeg: Data
        let trackFrame: TrackFrame
    }

    /// A small private copy of a frame (it must not hold one of the camera's capture buffers). Never changed after
    /// it is made, so sharing it across threads is safe.
    struct TrackFrame: @unchecked Sendable {
        let buffer: CVPixelBuffer
        var size: CGSize { CGSize(width: CVPixelBufferGetWidth(buffer), height: CVPixelBufferGetHeight(buffer)) }
    }

    enum Failure: Error { case noCamera, denied }

    /// Asks for camera access when needed, then configures and starts the back camera.
    func start() async throws {
        if AVCaptureDevice.authorizationStatus(for: .video) != .authorized {
            guard await AVCaptureDevice.requestAccess(for: .video) else { throw Failure.denied }
        }
        try await onQueue { try self.configure(position: .back) }
        await onQueue { if !self.isStopped { self.session.startRunning() } }
    }

    func stop() {
        queue.async {
            self.isStopped = true
            self.session.stopRunning()
            self.stopTracking()
            self.lock.withLock { self.latest = nil }
        }
    }

    /// Switches between the back and front camera; the preview follows on its own.
    func flip(to position: AVCaptureDevice.Position) async throws {
        try await onQueue { try self.configure(position: position) }
    }

    /// A frame older than this is a frozen camera (interrupted, or the phone is hot), not what the person sees now.
    static let maxFrameAge: Duration = .seconds(2)

    /// The newest frame, upright and at most `Snapshot.maxSide` pixels, as JPEG, with its small copy; nil before the
    /// first frame or when the camera stopped delivering.
    func questionFrame() async -> QuestionFrame? {
        guard let frame = lock.withLock({ latest }), ContinuousClock.now - frame.at < Self.maxFrameAge else { return nil }
        let buffer = frame.buffer
        let context = context
        return await Task.detached(priority: .userInitiated) {
            let image = CIImage(cvPixelBuffer: buffer)
            guard let cg = context.createCGImage(image, from: image.extent),
                  let jpeg = Snapshot.jpeg(from: UIImage(cgImage: cg)),
                  let small = PartTracker.scaledCopy(buffer, side: PartTracker.workSide, context: context) else { return nil }
            return QuestionFrame(jpeg: jpeg, trackFrame: TrackFrame(buffer: small))
        }.value
    }

    /// Follows `shapes`, which describe `frame`, on every second camera frame until they are lost or `stopFollowing`.
    /// Updates arrive on the camera queue.
    func follow(_ shapes: [PartTracker.Shape], from frame: TrackFrame, onUpdate: @escaping @Sendable (PartTracker.Update) -> Void) {
        queue.async {
            self.tracker.begin(shapes: shapes, on: frame.buffer)
            self.onTrack = self.tracker.isActive ? onUpdate : nil
            // nothing could be followed: say so, or borders from an earlier result would stay frozen on screen
            if !self.tracker.isActive { onUpdate(PartTracker.Update()) }
            self.trackedFrames = 0
        }
    }

    func stopFollowing() {
        queue.async { self.stopTracking() }
    }

    private func stopTracking() {
        tracker.stop()
        onTrack = nil
    }

    nonisolated func captureOutput(_ output: AVCaptureOutput, didOutput sampleBuffer: CMSampleBuffer, from connection: AVCaptureConnection) {
        guard let buffer = CMSampleBufferGetImageBuffer(sampleBuffer) else { return }
        lock.withLock { latest = (buffer, .now) }
        guard let onTrack else { return }
        // 15 a second is smooth enough for a border and halves the work
        trackedFrames += 1
        guard trackedFrames % 2 == 0 else { return }
        if let update = tracker.process(buffer) { onTrack(update) }
        if !tracker.isActive { self.onTrack = nil }
    }

    // MARK: setup (camera queue)

    private func configure(position: AVCaptureDevice.Position) throws {
        guard let device = AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: position) else { throw Failure.noCamera }
        let newInput = try AVCaptureDeviceInput(device: device)
        session.beginConfiguration()
        defer { session.commitConfiguration() }
        // 1280x720 is plenty for a 1024 px question frame and keeps the phone cool on a long call
        session.sessionPreset = .hd1280x720
        if let input { session.removeInput(input) }
        guard session.canAddInput(newInput) else {
            // keep the camera that worked rather than leaving the call blind
            if let input, session.canAddInput(input) { session.addInput(input) }
            throw Failure.noCamera
        }
        session.addInput(newInput)
        input = newInput
        // the other camera sees another picture: borders from this one would land on the wrong things
        stopTracking()
        if !session.outputs.contains(output), session.canAddOutput(output) {
            output.videoSettings = [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA]
            output.alwaysDiscardsLateVideoFrames = true
            output.setSampleBufferDelegate(self, queue: queue)
            session.addOutput(output)
        }
        if let connection = output.connection(with: .video) {
            // portrait frames, as the person sees them; the front camera is not mirrored, so text in view reads right
            if connection.isVideoRotationAngleSupported(90) { connection.videoRotationAngle = 90 }
            if connection.isVideoMirroringSupported { connection.automaticallyAdjustsVideoMirroring = false; connection.isVideoMirrored = false }
        }
        lock.withLock { latest = nil }
    }

    private func onQueue<T: Sendable>(_ work: @escaping @Sendable () throws -> T) async throws -> T {
        try await withCheckedThrowingContinuation { continuation in
            queue.async { continuation.resume(with: Result { try work() }) }
        }
    }

    private func onQueue(_ work: @escaping @Sendable () -> Void) async {
        await withCheckedContinuation { continuation in
            queue.async { work(); continuation.resume() }
        }
    }
}

/// The camera feed, filling its frame.
struct CameraPreview: UIViewRepresentable {
    let session: AVCaptureSession

    final class PreviewView: UIView {
        override class var layerClass: AnyClass { AVCaptureVideoPreviewLayer.self }
        var previewLayer: AVCaptureVideoPreviewLayer { layer as! AVCaptureVideoPreviewLayer }
    }

    func makeUIView(context: Context) -> PreviewView {
        let view = PreviewView()
        view.previewLayer.session = session
        view.previewLayer.videoGravity = .resizeAspectFill
        view.backgroundColor = .black
        return view
    }

    func updateUIView(_ view: PreviewView, context: Context) {}
}
