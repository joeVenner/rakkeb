import CoreGraphics
import CoreVideo
import Foundation
import Testing
@testable import Rakkeb

/// The live highlights: mapping outlines to the screen, and carrying them from the question frame to what the camera
/// shows now. Vision runs for real here, on generated frames.
struct HighlightGeometryTests {
    @Test func normalisesTheRelaysPixelsAndDropsBadPolygons() {
        let highlight = PointHighlight(phrase: "allen key", width: 200, height: 400, outlines: [
            [[CGPoint(x: 0, y: 0), CGPoint(x: 100, y: 0), CGPoint(x: 100, y: 200)], [CGPoint(x: 1, y: 1), CGPoint(x: 2, y: 2)]],
            [[CGPoint(x: 5, y: 5)]],
        ])
        let objects = HighlightGeometry.normalized(highlight)
        #expect(objects.count == 1)
        #expect(objects[0] == [[CGPoint(x: 0, y: 0), CGPoint(x: 0.5, y: 0), CGPoint(x: 0.5, y: 0.5)]])
    }

    @Test func noImageSizeMeansNothingToDraw() {
        let highlight = PointHighlight(phrase: "screw", width: 0, height: 0, outlines: [[[.zero, .zero, .zero]]])
        #expect(HighlightGeometry.normalized(highlight).isEmpty)
    }

    @Test func aspectFillCropsTheSidesOfAWideView() {
        // a 9:16 frame in a square view: the frame is scaled to the width and cropped top and bottom
        let frame = CGSize(width: 720, height: 1280), view = CGSize(width: 100, height: 100)
        let centre = HighlightGeometry.viewPoint(CGPoint(x: 0.5, y: 0.5), frameSize: frame, viewSize: view, mirrored: false)
        #expect(abs(centre.x - 50) < 0.001 && abs(centre.y - 50) < 0.001)
        let topLeft = HighlightGeometry.viewPoint(.zero, frameSize: frame, viewSize: view, mirrored: false)
        #expect(abs(topLeft.x) < 0.001)
        #expect(abs(topLeft.y - (100 - 100 * 1280 / 720) / 2) < 0.001)
    }

    @Test func aspectFillCropsTheTopOfATallView() {
        // the camera tile, 104x140, is wider than 9:16: scaled to its width
        let point = HighlightGeometry.viewPoint(CGPoint(x: 1, y: 0.5), frameSize: CGSize(width: 9, height: 16),
                                                viewSize: CGSize(width: 104, height: 140), mirrored: false)
        #expect(abs(point.x - 104) < 0.001 && abs(point.y - 70) < 0.001)
    }

    @Test func theFrontCameraPreviewIsMirrored() {
        let size = CGSize(width: 90, height: 160)
        let point = HighlightGeometry.viewPoint(CGPoint(x: 0.2, y: 0.3), frameSize: size, viewSize: size, mirrored: true)
        #expect(abs(point.x - 72) < 0.001 && abs(point.y - 48) < 0.001)
    }

    @Test func visibleShareOfABoxHalfOutOfFrame() {
        #expect(abs(HighlightGeometry.visibleShare(CGRect(x: 0.9, y: 0.5, width: 0.2, height: 0.1)) - 0.5) < 1e-9)
        #expect(HighlightGeometry.visibleShare(CGRect(x: 2, y: 2, width: 0.1, height: 0.1)) == 0)
        #expect(HighlightGeometry.visibleShare(.zero) == 0)
    }

    @Test func phrasesAreMadeSafeToShow() {
        #expect(HighlightGeometry.displayPhrase("  allen\nkey  ") == "allen key")
        // a right-to-left override and a zero-width space are dropped
        #expect(HighlightGeometry.displayPhrase("screw\u{202E}evil\u{200B}") == "screwevil")
        #expect(HighlightGeometry.displayPhrase(String(repeating: "a", count: 200)).count == HighlightGeometry.maxPhrase)
        #expect(HighlightGeometry.displayPhrase("\u{200B}\n") == "part")
    }

    @Test func nonFinitePolygonsAreDropped() {
        let highlight = PointHighlight(phrase: "x", width: 10, height: 10, outlines: [[[CGPoint(x: CGFloat.nan, y: 1), CGPoint(x: 2, y: 2), CGPoint(x: 3, y: 1)]]])
        #expect(HighlightGeometry.normalized(highlight).isEmpty)
    }

    @Test func boundsOfNothingIsNil() {
        #expect(HighlightGeometry.bounds([]) == nil)
        let box = HighlightGeometry.bounds([[CGPoint(x: 0.1, y: 0.4), CGPoint(x: 0.3, y: 0.2)]])
        #expect(box.map { abs($0.minX - 0.1) + abs($0.minY - 0.2) + abs($0.width - 0.2) + abs($0.height - 0.2) < 1e-9 } == true)
    }
}

/// Vision on generated frames: a textured "floor" and the same floor with the camera moved.
struct PartTrackerTests {
    static let size = CGSize(width: 360, height: 640)
    static let square = [CGPoint(x: 0.4, y: 0.4), CGPoint(x: 0.6, y: 0.4), CGPoint(x: 0.6, y: 0.5), CGPoint(x: 0.4, y: 0.5)]

    static func frame(_ x: CGFloat, _ y: CGFloat, seed: UInt64 = 7) throws -> CVPixelBuffer {
        try #require(Frames.make(size: size, shift: CGPoint(x: x, y: y), seed: seed))
    }

    @Test func slideMeasuresHowThePictureMoved() throws {
        let step = try #require(PartTracker.slide(from: try Self.frame(0, 0), to: try Self.frame(30, 40)))
        // 30 px right and 40 px down, top-left origin
        #expect(abs(step.dx - 30 / Self.size.width) < 0.005)
        #expect(abs(step.dy - 40 / Self.size.height) < 0.005)
    }

    @Test func theOutlineJumpsToWhereThePartIsNowThenFollows() throws {
        let tracker = PartTracker()
        tracker.begin(shapes: [PartTracker.Shape(id: 1, phrase: "allen key", polygons: [Self.square])], on: try Self.frame(0, 0))
        // the outline arrives while the phone has already moved 40 px right and 24 px up
        let first = try #require(tracker.process(try Self.frame(40, -24)))
        #expect(first.lost.isEmpty)
        let jumped = try #require(HighlightGeometry.bounds(first.shapes.first?.polygons ?? []))
        #expect(abs(jumped.minX - (0.4 + 40 / Self.size.width)) < 0.01)
        #expect(abs(jumped.minY - (0.4 - 24 / Self.size.height)) < 0.01)
        var latest = first
        for step in 1...9 {
            latest = try #require(tracker.process(try Self.frame(40 + CGFloat(step) * 5, -24 + CGFloat(step) * 4)))
        }
        #expect(latest.lost.isEmpty)
        let followed = try #require(HighlightGeometry.bounds(latest.shapes.first?.polygons ?? []))
        #expect(abs(followed.minX - (0.4 + 85 / Self.size.width)) < 0.015)
        #expect(abs(followed.minY - (0.4 + 12 / Self.size.height)) < 0.015)
    }

    @Test func aViewThatChangedCompletelyLosesThePart() throws {
        let tracker = PartTracker()
        tracker.begin(shapes: [PartTracker.Shape(id: 1, phrase: "screw", polygons: [Self.square])], on: try Self.frame(0, 0))
        // the first jump is retried a couple of times before the parts count as lost
        var update: PartTracker.Update?
        for _ in 0..<PartTracker.maxMisses where update == nil {
            update = tracker.process(try Self.frame(0, 0, seed: 99))
        }
        let result = try #require(update)
        #expect(result.shapes.isEmpty)
        #expect(result.lost == ["screw"])
        #expect(!tracker.isActive)
    }

    @Test func aPartThatChangesIsLostAfterHalfASecondNotBefore() throws {
        let tracker = PartTracker()
        tracker.begin(shapes: [PartTracker.Shape(id: 1, phrase: "allen key", polygons: [Self.square])], on: try Self.frame(0, 0))
        let start = ContinuousClock.now
        let first = try #require(tracker.process(try Self.frame(0, 0), at: start))
        #expect(first.shapes.count == 1)
        // from now on the part is gone: its patch is covered
        let cover = CGRect(x: 0.38 * Self.size.width, y: 0.38 * Self.size.height, width: 0.24 * Self.size.width, height: 0.14 * Self.size.height)
        var lostAt: Int?
        for tenth in 1...12 {
            let frame = try #require(Frames.make(size: Self.size, shift: .zero, cover: cover))
            guard let update = tracker.process(frame, at: start + .milliseconds(tenth * 100)) else { break }
            if !update.lost.isEmpty { lostAt = tenth; break }
            #expect(update.shapes.count == 1)
        }
        let at = try #require(lostAt)
        #expect(at >= 6 && at <= 9)
    }

    @Test func aPartPannedOutOfViewIsLost() throws {
        let tracker = PartTracker()
        let edge = [CGPoint(x: 0.85, y: 0.4), CGPoint(x: 0.95, y: 0.4), CGPoint(x: 0.95, y: 0.5)]
        tracker.begin(shapes: [PartTracker.Shape(id: 1, phrase: "dowel", polygons: [edge])], on: try Self.frame(0, 0))
        var lost: [String] = []
        for step in 1...8 {
            // once lost there is nothing left to follow
            guard let update = tracker.process(try Self.frame(CGFloat(step) * 12, 0)) else { break }
            lost += update.lost
        }
        #expect(lost == ["dowel"])
        #expect(!tracker.isActive)
    }

    @Test func nothingToFollowReturnsNil() throws {
        let tracker = PartTracker()
        let frame = try Self.frame(0, 0)
        #expect(tracker.process(frame) == nil)
        tracker.begin(shapes: [], on: frame)
        #expect(!tracker.isActive)
        tracker.begin(shapes: [PartTracker.Shape(id: 1, phrase: "dot", polygons: [[.zero, .zero, .zero]])], on: frame)
        #expect(!tracker.isActive)
    }
}

struct LumaPatchTests {
    @Test func samePatchMatchesAndADifferentOneDoesNot() throws {
        let rect = CGRect(x: 0.3, y: 0.3, width: 0.3, height: 0.2)
        let a = try #require(LumaPatch(try PartTrackerTests.frame(0, 0), rect: rect))
        let same = try #require(LumaPatch(try PartTrackerTests.frame(0, 0), rect: rect))
        let other = try #require(LumaPatch(try PartTrackerTests.frame(0, 0, seed: 99), rect: rect))
        #expect((a.match(same) ?? 0) > 0.99)
        #expect((a.match(other) ?? 1) < PartTracker.minMatch)
    }

    @Test func aPlainPatchCannotBeJudged() {
        let flat = LumaPatch(values: Array(repeating: 120, count: LumaPatch.grid * LumaPatch.grid))
        let textured = LumaPatch(values: (0..<LumaPatch.grid * LumaPatch.grid).map { Float($0 % 7) * 30 })
        #expect(flat.match(textured) == nil)
        #expect(textured.match(textured) != nil)
    }

    @Test func aPatchMostlyOutsideTheFrameIsNotSampled() throws {
        #expect(LumaPatch(try PartTrackerTests.frame(0, 0), rect: CGRect(x: 0.8, y: 0.1, width: 0.5, height: 0.2)) == nil)
    }
}

/// Deterministic textured frames: random rectangles from a fixed seed, drawn shifted to fake a moving camera.
enum Frames {
    /// `cover` (pixels, top-left origin) is painted over with stripes: the part there was picked up or replaced.
    static func make(size: CGSize, shift: CGPoint, seed: UInt64 = 7, cover: CGRect? = nil) -> CVPixelBuffer? {
        var buffer: CVPixelBuffer?
        guard CVPixelBufferCreate(nil, Int(size.width), Int(size.height), kCVPixelFormatType_32BGRA, nil, &buffer) == kCVReturnSuccess,
              let buffer else { return nil }
        CVPixelBufferLockBaseAddress(buffer, [])
        defer { CVPixelBufferUnlockBaseAddress(buffer, []) }
        guard let context = CGContext(data: CVPixelBufferGetBaseAddress(buffer), width: Int(size.width), height: Int(size.height),
                                      bitsPerComponent: 8, bytesPerRow: CVPixelBufferGetBytesPerRow(buffer),
                                      space: CGColorSpaceCreateDeviceRGB(),
                                      bitmapInfo: CGImageAlphaInfo.premultipliedFirst.rawValue | CGBitmapInfo.byteOrder32Little.rawValue)
        else { return nil }
        // CoreGraphics draws with a lower-left origin: flip so `shift` is in top-left image terms
        context.translateBy(x: 0, y: size.height)
        context.scaleBy(x: 1, y: -1)
        context.setFillColor(gray: 0.5, alpha: 1)
        context.fill(CGRect(origin: .zero, size: size))
        var state = seed
        func next() -> CGFloat {
            state = state &* 6364136223846793005 &+ 1442695040888963407
            return CGFloat(state >> 33) / CGFloat(UInt64(1) << 31)
        }
        for _ in 0..<260 {
            let rect = CGRect(x: next() * size.width * 1.4 - size.width * 0.2 + shift.x,
                              y: next() * size.height * 1.4 - size.height * 0.2 + shift.y,
                              width: 8 + next() * 50, height: 8 + next() * 50)
            context.setFillColor(red: next(), green: next(), blue: next(), alpha: 1)
            context.fill(rect)
        }
        if let cover {
            var x = cover.minX
            while x < cover.maxX {
                context.setFillColor(gray: Int(x / 6) % 2 == 0 ? 0.05 : 0.95, alpha: 1)
                context.fill(CGRect(x: x, y: cover.minY, width: 6, height: cover.height))
                x += 6
            }
        }
        return buffer
    }
}

@MainActor
struct LiveHighlightsTests {
    static let square = [CGPoint(x: 0.1, y: 0.1), CGPoint(x: 0.2, y: 0.1), CGPoint(x: 0.2, y: 0.2)]
    static func update(_ phrases: [String], lost: [String] = []) -> PartTracker.Update {
        PartTracker.Update(shapes: phrases.enumerated().map { PartTracker.Shape(id: $0.offset, phrase: $0.element, polygons: [square]) }, lost: lost)
    }

    @Test func showsTheFirstPlacedShapes() {
        let highlights = LiveHighlights()
        let generation = highlights.begin(frameSize: CGSize(width: 270, height: 480))
        #expect(!highlights.isVisible)
        highlights.apply(Self.update(["allen key", "screw", "screw"]), generation: generation)
        #expect(highlights.isVisible)
        #expect(highlights.shapes.count == 3)
        #expect(highlights.phrases == ["allen key", "screw"])
        #expect(highlights.frameSize == CGSize(width: 270, height: 480))
    }

    @Test func updatesFromAnOlderQuestionAreIgnored() {
        let highlights = LiveHighlights()
        let old = highlights.begin(frameSize: CGSize(width: 9, height: 16))
        let current = highlights.begin(frameSize: CGSize(width: 9, height: 16))
        highlights.apply(Self.update(["screw"]), generation: old)
        #expect(highlights.shapes.isEmpty && !highlights.isVisible)
        highlights.apply(Self.update(["dowel"]), generation: current)
        #expect(highlights.phrases == ["dowel"])
    }

    @Test func aLostPartLeavesANoteAndTheRestStays() {
        let highlights = LiveHighlights()
        let generation = highlights.begin(frameSize: CGSize(width: 9, height: 16))
        highlights.apply(Self.update(["allen key", "screw"]), generation: generation)
        highlights.apply(Self.update(["screw"], lost: ["allen key"]), generation: generation)
        #expect(highlights.lostNote == "Lost the allen key. Point the camera back at it.")
        #expect(highlights.isVisible && highlights.phrases == ["screw"])
        highlights.apply(Self.update([], lost: ["screw"]), generation: generation)
        #expect(!highlights.isVisible)
    }

    @Test func aPartStillOutlinedElsewhereIsNotReportedLost() {
        let highlights = LiveHighlights()
        let generation = highlights.begin(frameSize: CGSize(width: 9, height: 16))
        highlights.apply(Self.update(["screw", "screw"]), generation: generation)
        highlights.apply(Self.update(["screw"], lost: ["screw"]), generation: generation)
        #expect(highlights.lostNote == nil)
        highlights.apply(Self.update([], lost: ["screw", "allen key", "screw"]), generation: generation)
        #expect(highlights.lostNote == "Lost the screw and the allen key. Point the camera back at them.")
    }

    @Test func aSecondSetKeepsTheFirstOnScreenUntilItArrives() {
        let highlights = LiveHighlights()
        let first = highlights.begin(frameSize: CGSize(width: 9, height: 16))
        highlights.apply(Self.update(["allen key"]), generation: first)
        let second = highlights.begin(frameSize: CGSize(width: 9, height: 16))
        #expect(highlights.isVisible && highlights.phrases == ["allen key"])
        highlights.apply(Self.update(["screw"]), generation: first)
        #expect(highlights.phrases == ["allen key"])
        highlights.apply(Self.update(["allen key", "screw"]), generation: second)
        #expect(highlights.phrases == ["allen key", "screw"])
    }

    @Test func bordersExpireAndStayGone() async throws {
        let highlights = LiveHighlights()
        highlights.showFor = .milliseconds(50)
        var expired = false
        highlights.onExpired = { expired = true }
        let generation = highlights.begin(frameSize: CGSize(width: 9, height: 16))
        highlights.apply(Self.update(["dowel"]), generation: generation)
        try await Task.sleep(for: .milliseconds(300))
        #expect(expired && !highlights.isVisible)
        // a tracker update still in flight does not bring them back
        highlights.apply(Self.update(["dowel"]), generation: generation)
        #expect(!highlights.isVisible)
    }

    @Test func clearHidesEverythingAndDropsLateUpdates() {
        let highlights = LiveHighlights()
        let generation = highlights.begin(frameSize: CGSize(width: 9, height: 16))
        highlights.apply(Self.update(["screw"], lost: ["dowel"]), generation: generation)
        highlights.clear()
        #expect(!highlights.isVisible && highlights.shapes.isEmpty && highlights.lostNote == nil)
        highlights.apply(Self.update(["screw"]), generation: generation)
        #expect(highlights.shapes.isEmpty)
    }
}

@MainActor
struct FillerTests {
    @Test func everyFillerShipsInTheAppAsWholeSamples() {
        #expect(LiveCall.fillerAudio.count == LiveCall.fillers.count)
        for filler in LiveCall.fillerAudio {
            // linear16: two bytes a sample, and between a fifth of a second and two seconds at 24 kHz
            #expect(filler.pcm.count % 2 == 0)
            #expect(filler.pcm.count > 48_000 / 5 && filler.pcm.count < 48_000 * 2)
        }
    }

    @Test func aSureQuestionGetsItsFillerAtOnceAndOnlyOnce() {
        var policy = FillerPolicy(isSure: LiveCall.isSure(.assistant(.command)))
        let r1 = policy.atSend()
        #expect(r1)
        let r2 = policy.atAnswerText()
        #expect(!r2)
    }

    @Test func anUnsureQuestionGetsItsFillerWhenTheAnswerStarts() {
        var policy = FillerPolicy(isSure: LiveCall.isSure(.unsure))
        let r3 = policy.atSend()
        #expect(!r3)
        let r4 = policy.atAnswerText()
        #expect(r4)
        let r5 = policy.atAnswerText()
        #expect(!r5)
    }

    @Test func aQuietReplyGetsNoFiller() {
        // a quiet reply never produces answer text, so atAnswerText is never asked
        var policy = FillerPolicy(isSure: false)
        let r6 = policy.atSend()
        #expect(!r6)
        #expect(!policy.hasPlayed)
        #expect(!LiveCall.isSure(.someoneElse(.noSignal)))
    }
}
