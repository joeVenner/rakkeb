import CoreGraphics
import CoreImage
import CoreVideo
import Vision

/// Keeps the relay's outlines on the parts they belong to, on the phone, with Vision. Nothing here leaves the phone.
///
/// During assembly the parts lie still on a floor or table and the phone moves. So the tracker follows the camera:
/// it measures how far the picture slid between frames (Vision's translational registration) and moves every outline
/// by that much. The outlines describe the question frame, one to three seconds old when they arrive, so the first
/// step is one jump from that frame to the newest.
///
/// Every few frames it checks that the patch under each outline still looks like the part did in the question frame.
/// When it does not (the part was picked up, the phone moved closer or turned, the view changed), the outline is
/// dropped as lost rather than left on the wrong thing.
///
/// Used only on the camera's queue.
final class PartTracker: @unchecked Sendable {
    struct Shape: Sendable, Equatable {
        let id: Int
        let phrase: String
        /// Normalised, top-left origin, on the un-mirrored frame.
        let polygons: [[CGPoint]]
    }

    struct Update: Sendable, Equatable {
        /// Every shape still followed, where it is now.
        var shapes: [Shape] = []
        /// Phrases of the shapes lost in this frame.
        var lost: [String] = []
    }

    /// Frames are compared at this size: plenty for registration and patch checks, and cheap.
    static let workSide: CGFloat = 480
    /// A patch that matches the question frame less than this is not the same part any more.
    static let minMatch: Float = 0.45
    /// How long a mismatch is tolerated before the part counts as lost: one blurry frame is not a loss.
    static let lostAfter: Duration = .milliseconds(500)
    /// Patch checks run on every n-th processed frame (and always on the first).
    static let checkEvery = 3
    /// A slide larger than this between two frames (share of the frame) is a failed registration, not a pan.
    static let maxStep: CGFloat = 0.6
    /// Registration misses in a row before the parts count as lost: one bad frame is retried, a run of them means
    /// the phone moved too much (or turned, or zoomed) to follow.
    static let maxMisses = 3

    private struct Followed {
        let shape: Shape
        /// The part's box on the question frame, and how it looked there.
        let box: CGRect
        let reference: LumaPatch?
        var lowSince: ContinuousClock.Instant?
    }

    private let context = CIContext(options: [.cacheIntermediates: false])
    private var question: CVPixelBuffer?
    private var previous: CVPixelBuffer?
    private var followed: [Followed] = []
    /// How far the scene has slid since the question frame, normalised.
    private var offset = CGVector.zero
    private var processed = 0
    private var misses = 0
    /// False until the first jump from the question frame succeeds.
    private var isPlaced = false

    var isActive: Bool { !followed.isEmpty }

    /// Starts over with `shapes`, which describe `frame` (the question frame).
    func begin(shapes: [Shape], on frame: CVPixelBuffer) {
        stop()
        // the question frame normally arrives already small: no second render
        guard !shapes.isEmpty, let small = isWorkSize(frame) ? frame : scaledCopy(frame) else { return }
        question = small
        followed = shapes.prefix(HighlightGeometry.maxShapes).compactMap { shape in
            guard let box = HighlightGeometry.bounds(shape.polygons), box.width > 0.005, box.height > 0.005 else { return nil }
            return Followed(shape: shape, box: box, reference: LumaPatch(small, rect: box))
        }
    }

    func stop() {
        question = nil
        previous = nil
        followed = []
        offset = .zero
        processed = 0
        misses = 0
        isPlaced = false
    }

    /// One camera frame. Returns nil when there is nothing new to show: nothing followed, or the first jump is
    /// being retried.
    func process(_ buffer: CVPixelBuffer, at now: ContinuousClock.Instant = .now) -> Update? {
        guard !followed.isEmpty, let small = scaledCopy(buffer), let from = isPlaced ? previous : question else { return nil }
        guard let step = Self.slide(from: from, to: small) else {
            // `previous` stays: the next slide is measured across the missed frame, so no motion is lost
            misses += 1
            if misses >= Self.maxMisses { return loseAll() }
            return isPlaced ? place(now: now, check: false) : nil
        }
        misses = 0
        previous = small
        processed += 1
        offset.dx += step.dx
        offset.dy += step.dy
        let isFirst = !isPlaced
        isPlaced = true
        return place(now: now, check: isFirst || processed % Self.checkEvery == 0, on: small, strict: isFirst)
    }

    // MARK: steps

    /// Moves every outline by the slide so far. On check frames, compares each part with how it looked in the
    /// question frame: a mismatch lasting `lostAfter` (or at once on the first jump, `strict`) loses the part.
    private func place(now: ContinuousClock.Instant, check: Bool, on frame: CVPixelBuffer? = nil, strict: Bool = false) -> Update {
        var update = Update()
        followed = followed.compactMap { item in
            var item = item
            let box = item.box.offsetBy(dx: offset.dx, dy: offset.dy)
            if HighlightGeometry.visibleShare(box) < 0.3 {
                update.lost.append(item.shape.phrase)
                return nil
            }
            // only check frames judge the match; the frames between keep the verdict (a plain patch, a bare
            // panel, has nothing to compare and trusts the registration)
            if check, let frame, let reference = item.reference, let current = LumaPatch(frame, rect: box),
               let score = reference.match(current) {
                if score >= Self.minMatch {
                    item.lowSince = nil
                } else {
                    let since = item.lowSince ?? now
                    item.lowSince = since
                    if strict || now - since >= Self.lostAfter {
                        update.lost.append(item.shape.phrase)
                        return nil
                    }
                }
            }
            let polygons = item.shape.polygons.map { $0.map { CGPoint(x: $0.x + offset.dx, y: $0.y + offset.dy) } }
            update.shapes.append(Shape(id: item.shape.id, phrase: item.shape.phrase, polygons: polygons))
            return item
        }
        return update
    }

    private func loseAll() -> Update {
        let lost = followed.map(\.shape.phrase)
        stop()
        return Update(shapes: [], lost: lost)
    }

    // MARK: registration

    /// How far the picture slid from `a` to `b` (same size), normalised with a top-left origin; nil when Vision
    /// finds no believable answer.
    static func slide(from a: CVPixelBuffer, to b: CVPixelBuffer) -> CGVector? {
        let request = VNTranslationalImageRegistrationRequest(targetedCVPixelBuffer: a, options: [:])
        do {
            try VNImageRequestHandler(cvPixelBuffer: b, options: [:]).perform([request])
        } catch {
            return nil
        }
        guard let observation = request.results?.first as? VNImageTranslationAlignmentObservation else { return nil }
        let t = observation.alignmentTransform
        let width = CGFloat(CVPixelBufferGetWidth(b)), height = CGFloat(CVPixelBufferGetHeight(b))
        guard width > 0, height > 0, t.tx.isFinite, t.ty.isFinite else { return nil }
        // Vision measures in pixels with a lower-left origin: a scene moving down the screen has a negative ty
        let step = CGVector(dx: t.tx / width, dy: -t.ty / height)
        guard abs(step.dx) <= maxStep, abs(step.dy) <= maxStep else { return nil }
        return step
    }

    private func isWorkSize(_ buffer: CVPixelBuffer) -> Bool {
        CVPixelBufferGetPixelFormatType(buffer) == kCVPixelFormatType_32BGRA
            && CGFloat(max(CVPixelBufferGetWidth(buffer), CVPixelBufferGetHeight(buffer))) <= Self.workSide
    }

    /// A small BGRA copy: cheap to compare, and it does not hold one of the camera's few capture buffers.
    func scaledCopy(_ buffer: CVPixelBuffer) -> CVPixelBuffer? {
        Self.scaledCopy(buffer, side: Self.workSide, context: context)
    }

    static func scaledCopy(_ buffer: CVPixelBuffer, side: CGFloat, context: CIContext) -> CVPixelBuffer? {
        let width = CGFloat(CVPixelBufferGetWidth(buffer)), height = CGFloat(CVPixelBufferGetHeight(buffer))
        guard width > 0, height > 0 else { return nil }
        let scale = min(1, side / max(width, height))
        let size = CGSize(width: (width * scale).rounded(.down), height: (height * scale).rounded(.down))
        var copy: CVPixelBuffer?
        let attributes = [kCVPixelBufferIOSurfacePropertiesKey as String: [String: Any]()] as CFDictionary
        guard CVPixelBufferCreate(nil, Int(size.width), Int(size.height), kCVPixelFormatType_32BGRA, attributes, &copy) == kCVReturnSuccess,
              let copy else { return nil }
        let image = CIImage(cvPixelBuffer: buffer).transformed(by: CGAffineTransform(scaleX: size.width / width, y: size.height / height))
        context.render(image, to: copy)
        return copy
    }
}

/// Brightness sampled on a grid over a normalised rectangle of a BGRA frame, for comparing two views of a part.
struct LumaPatch: Equatable {
    static let grid = 16
    /// A patch flatter than this has no detail to compare.
    static let minDeviation: Float = 4

    let values: [Float]

    /// Nil when too little of `rect` (grown a little, for context around thin parts) lies inside the frame.
    init?(_ buffer: CVPixelBuffer, rect: CGRect) {
        guard CVPixelBufferGetPixelFormatType(buffer) == kCVPixelFormatType_32BGRA else { return nil }
        let area = rect.insetBy(dx: -rect.width * 0.1, dy: -rect.height * 0.1)
        guard HighlightGeometry.visibleShare(area) >= 0.6 else { return nil }
        CVPixelBufferLockBaseAddress(buffer, .readOnly)
        defer { CVPixelBufferUnlockBaseAddress(buffer, .readOnly) }
        guard let base = CVPixelBufferGetBaseAddress(buffer) else { return nil }
        let width = CVPixelBufferGetWidth(buffer), height = CVPixelBufferGetHeight(buffer)
        let row = CVPixelBufferGetBytesPerRow(buffer)
        let bytes = base.assumingMemoryBound(to: UInt8.self)
        var values: [Float] = []
        values.reserveCapacity(Self.grid * Self.grid)
        for j in 0..<Self.grid {
            for i in 0..<Self.grid {
                let x = area.minX + (CGFloat(i) + 0.5) / CGFloat(Self.grid) * area.width
                let y = area.minY + (CGFloat(j) + 0.5) / CGFloat(Self.grid) * area.height
                // outside the frame: mark missing, so both patches skip the same cell
                guard x >= 0, x < 1, y >= 0, y < 1 else { values.append(-1); continue }
                let px = bytes + Int(y * CGFloat(height)) * row + Int(x * CGFloat(width)) * 4
                values.append(0.114 * Float(px[0]) + 0.587 * Float(px[1]) + 0.299 * Float(px[2]))
            }
        }
        self.values = values
    }

    init(values: [Float]) { self.values = values }

    /// Normalised cross-correlation (-1...1) over the cells both patches have; nil when either is too plain to tell.
    func match(_ other: LumaPatch) -> Float? {
        guard values.count == other.values.count else { return nil }
        var a: [Float] = [], b: [Float] = []
        for (x, y) in zip(values, other.values) where x >= 0 && y >= 0 { a.append(x); b.append(y) }
        guard a.count >= values.count / 2 else { return nil }
        let n = Float(a.count)
        let meanA = a.reduce(0, +) / n, meanB = b.reduce(0, +) / n
        var cov: Float = 0, varA: Float = 0, varB: Float = 0
        for (x, y) in zip(a, b) {
            cov += (x - meanA) * (y - meanB)
            varA += (x - meanA) * (x - meanA)
            varB += (y - meanB) * (y - meanB)
        }
        let devA = (varA / n).squareRoot(), devB = (varB / n).squareRoot()
        guard devA >= Self.minDeviation, devB >= Self.minDeviation else { return nil }
        return cov / (varA * varB).squareRoot()
    }
}
