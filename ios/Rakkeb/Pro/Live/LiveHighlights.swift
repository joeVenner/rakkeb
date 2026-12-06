import CoreGraphics
import Observation
import SwiftUI

/// The borders drawn over the camera during an answer: what to draw, whether it shows, and the note when a part is
/// lost. Fed by `PartTracker` updates; one set per question (a new `begin` replaces the old one).
@MainActor
@Observable
final class LiveHighlights {
    struct Shape: Identifiable, Equatable {
        let id: Int
        let phrase: String
        /// Normalised, top-left origin, on the un-mirrored frame.
        let polygons: [[CGPoint]]
    }

    /// A border goes away after this long: by then the person has found the part or moved on.
    @ObservationIgnored var showFor: Duration = .seconds(8)
    /// How long "lost it" stays in the call panel.
    static let noteFor: Duration = .seconds(4)

    private(set) var shapes: [Shape] = []
    /// False while fading out; the shapes stay until the next set, so the fade has something to fade.
    private(set) var isVisible = false
    /// The frames' size, for mapping the normalised outlines onto an aspect-filled preview.
    private(set) var frameSize: CGSize = .zero
    private(set) var lostNote: String?

    /// Called when the borders time out, so the camera stops following.
    @ObservationIgnored var onExpired: (() -> Void)?
    /// One per `begin`: tracker updates carry it, so a late one from an older set is dropped.
    @ObservationIgnored private(set) var generation = 0
    /// One per answer (`clear`): the 8 seconds count from the answer's first border, not from each restart.
    @ObservationIgnored private var turn = 0
    @ObservationIgnored private var hasShown = false
    @ObservationIgnored private var hideTask: Task<Void, Never>?
    @ObservationIgnored private var noteTask: Task<Void, Never>?

    /// Starts a new set for frames of `frameSize`; returns its generation, which updates must carry. Borders already
    /// on screen stay until the new set's first update replaces them, so a second point result does not blink.
    func begin(frameSize: CGSize) -> Int {
        generation += 1
        self.frameSize = frameSize
        return generation
    }

    /// Hides everything, at once for the next question or a step change.
    func clear() {
        reset()
    }

    func apply(_ update: PartTracker.Update, generation: Int) {
        guard generation == self.generation else { return }
        shapes = update.shapes.map { Shape(id: $0.id, phrase: $0.phrase, polygons: $0.polygons) }
        // a part still outlined elsewhere (four screws left of five) is not reported lost
        let stillShown = Set(shapes.map(\.phrase))
        var seen = Set<String>()
        let lost = update.lost.filter { !stillShown.contains($0) && seen.insert($0).inserted }
        if let note = Self.lostNote(for: lost) { showNote(note) }
        if shapes.isEmpty {
            isVisible = false
            return
        }
        isVisible = true
        guard !hasShown else { return }
        hasShown = true
        announce()
        let turn = turn
        hideTask = Task { [weak self] in
            try? await Task.sleep(for: self?.showFor ?? .zero)
            guard !Task.isCancelled, let self, self.turn == turn else { return }
            // updates still in flight from the camera must not bring the borders back
            self.generation += 1
            self.isVisible = false
            self.onExpired?()
        }
    }

    /// "Lost the allen key. Point the camera back at it.", or nil when nothing was lost.
    nonisolated static func lostNote(for phrases: [String]) -> String? {
        switch phrases.count {
        case 0: nil
        case 1: "Lost the \(phrases[0]). Point the camera back at it."
        default: "Lost the \(phrases.joined(separator: " and the ")). Point the camera back at them."
        }
    }

    /// The phrases on screen, once each, in order: "allen key and screw".
    var phrases: [String] {
        var seen = Set<String>()
        return shapes.map(\.phrase).filter { seen.insert($0).inserted }
    }

    private func reset() {
        generation += 1
        turn += 1
        hideTask?.cancel()
        noteTask?.cancel()
        hasShown = false
        isVisible = false
        shapes = []
        lostNote = nil
    }

    private func showNote(_ note: String) {
        lostNote = note
        noteTask?.cancel()
        noteTask = Task { [weak self] in
            try? await Task.sleep(for: Self.noteFor)
            guard !Task.isCancelled else { return }
            self?.lostNote = nil
        }
    }

    private func announce() {
        let names = phrases.joined(separator: " and ")
        guard !names.isEmpty else { return }
        AccessibilityNotification.Announcement("Highlighted: \(names)").post()
    }
}
