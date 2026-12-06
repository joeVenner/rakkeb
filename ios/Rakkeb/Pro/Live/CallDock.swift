@preconcurrency import AVFoundation
import SwiftUI

/// The live call while the guide stays on screen, like a video call's self-view: the camera floats in a small tile
/// over the 3D build, and the conversation and call controls sit in a panel under the guide.

/// The camera tile over the guide. Drag it to any corner; tap it to fill the guide area with the camera, tap again to
/// bring the build back.
struct CallTile: View {
    let call: LiveCall
    @Binding var isExpanded: Bool
    /// Starts on the left: the zoom buttons sit on the right edge of the stage.
    @State private var corner: Corner = .topLeading
    @State private var drag: CGSize = .zero
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    enum Corner: CaseIterable {
        case topLeading, topTrailing, bottomLeading, bottomTrailing
        var alignment: Alignment {
            switch self {
            case .topLeading: .topLeading
            case .topTrailing: .topTrailing
            case .bottomLeading: .bottomLeading
            case .bottomTrailing: .bottomTrailing
            }
        }
        var isTop: Bool { self == .topLeading || self == .topTrailing }
        var isLeading: Bool { self == .topLeading || self == .bottomLeading }
    }

    static let size = CGSize(width: 104, height: 140)
    /// Clear of the guide's own bars where there is room: the step caption at the top, the step controls at the bottom.
    static let preferredInsets = EdgeInsets(top: 150, leading: 12, bottom: 92, trailing: 12)

    /// The preferred insets, shrunk on a short stage (small phones, large text, a tall call panel) so the tile stays
    /// inside it and the top and bottom corners never cross.
    static func insets(for size: CGSize) -> EdgeInsets {
        let spare = max(0, size.height - Self.size.height - 24)
        let wanted = preferredInsets.top + preferredInsets.bottom
        let scale = min(1, spare / wanted)
        return EdgeInsets(top: 12 + (preferredInsets.top - 12) * scale, leading: preferredInsets.leading,
                          bottom: 12 + (preferredInsets.bottom - 12) * scale, trailing: preferredInsets.trailing)
    }

    /// A paused or failed call has no live camera: the tile goes away until it resumes.
    private var hasCamera: Bool {
        switch call.mode {
        case .paused, .failed: false
        case .starting, .listening, .thinking, .speaking: true
        }
    }

    var body: some View {
        GeometryReader { area in
            let insets = Self.insets(for: area.size)
            if hasCamera {
                // one preview that grows and shrinks: a second preview layer on the running camera takes seconds to
                // attach, which is what made expanding slow
                preview(in: area.size)
                    .offset(isExpanded ? .zero : drag)
                    .gesture(dragGesture(in: area.size, insets: insets), including: isExpanded ? .none : .all)
                    .padding(isExpanded ? EdgeInsets() : insets)
                    .frame(width: area.size.width, height: area.size.height, alignment: isExpanded ? .center : corner.alignment)
                    .overlay(alignment: .bottom) {
                        if isExpanded { showBuildButton.transition(.opacity) }
                    }
            }
        }
        .animation(reduceMotion ? nil : .spring(response: 0.35, dampingFraction: 0.85), value: isExpanded)
        .animation(reduceMotion ? nil : .spring(response: 0.35, dampingFraction: 0.85), value: corner)
    }

    // a tap gesture, not a Button: a button swallows the drag that moves the tile
    private func preview(in area: CGSize) -> some View {
        let radius: CGFloat = isExpanded ? 0 : 18
        return CameraPreview(session: call.camera.session)
            .overlay { HighlightOverlay(highlights: call.highlights, isMirrored: call.cameraPosition == .front, showsLabels: isExpanded) }
            .frame(width: isExpanded ? area.width : Self.size.width, height: isExpanded ? area.height : Self.size.height)
            .clipShape(RoundedRectangle(cornerRadius: radius, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: radius, style: .continuous).stroke(.white.opacity(isExpanded ? 0 : 0.9), lineWidth: 2))
            .shadow(color: Theme.ink.opacity(isExpanded ? 0 : 0.25), radius: 10, y: 4)
            .contentShape(RoundedRectangle(cornerRadius: radius, style: .continuous))
            .onTapGesture { if !isExpanded { isExpanded = true } }
            .accessibilityElement()
            .accessibilityAddTraits(isExpanded ? [] : .isButton)
            .accessibilityLabel("Camera")
            .accessibilityHint(isExpanded ? "Showing the camera" : "Shows the camera bigger, over the build")
            .accessibilityAction { isExpanded = true }
            .accessibilityHidden(isExpanded)
    }

    private var showBuildButton: some View {
        Button { isExpanded = false } label: {
            Label("Show the build", systemImage: "cube")
                .font(Theme.text(15, .medium, relativeTo: .body))
                .padding(.horizontal, 18).frame(height: 44)
                .background(.ultraThinMaterial, in: Capsule())
                .foregroundStyle(.white)
        }
        .padding(.bottom, 20)
    }

    /// Follows the finger, then settles in the corner nearest to where it was let go.
    private func dragGesture(in size: CGSize, insets: EdgeInsets) -> some Gesture {
        DragGesture(minimumDistance: 8)
            .onChanged { drag = $0.translation }
            .onEnded { value in
                let from = origin(of: corner, in: size, insets: insets)
                let end = CGPoint(x: from.x + value.predictedEndTranslation.width, y: from.y + value.predictedEndTranslation.height)
                let nearest = Corner.allCases.min {
                    distance(origin(of: $0, in: size, insets: insets), end) < distance(origin(of: $1, in: size, insets: insets), end)
                } ?? corner
                withAnimation(reduceMotion ? nil : .spring(response: 0.35, dampingFraction: 0.85)) {
                    corner = nearest
                    drag = .zero
                }
            }
    }

    private func origin(of corner: Corner, in size: CGSize, insets: EdgeInsets) -> CGPoint {
        CGPoint(x: corner.isLeading ? insets.leading : size.width - insets.trailing - Self.size.width,
                y: corner.isTop ? insets.top : size.height - insets.bottom - Self.size.height)
    }

    private func distance(_ a: CGPoint, _ b: CGPoint) -> CGFloat { hypot(a.x - b.x, a.y - b.y) }
}

/// The call's panel under the guide: what it heard, what it answers, and the call controls.
struct CallPanel: View {
    let call: LiveCall
    let onResume: () -> Void
    let onLostAccess: () -> Void
    let onEnd: () -> Void
    @Environment(\.scenePhase) private var scenePhase

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            conversation
            controls
        }
        .padding(.horizontal, Theme.gutter)
        .padding(.top, 14)
        .padding(.bottom, 8)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Theme.ink, in: UnevenRoundedRectangle(topLeadingRadius: 24, topTrailingRadius: 24, style: .continuous))
        .background(Theme.ink.ignoresSafeArea(edges: .bottom).padding(.top, 24))
        .environment(\.colorScheme, .dark)
        .task { await call.start() }
        .onDisappear { call.end() }
        .onChange(of: call.session.caption) { call.answerChanged() }
        .onChange(of: call.session.phase) { call.answerChanged() }
        .onChange(of: call.session.highlights) { call.pointsChanged() }
        .onChange(of: call.session.lostAccess || call.lostAccess) { _, lost in
            if lost { call.end(); onLostAccess() }
        }
        // the camera and microphone never stay on behind the person's back
        .onChange(of: scenePhase) { _, phase in
            if phase == .background { call.pause("The call stopped when you left the app.") }
        }
    }

    private var isPaused: Bool { if case .paused = call.mode { true } else { false } }

    private var conversation: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(statusText)
                .font(Theme.mono(12, relativeTo: .caption))
                .foregroundStyle(Theme.accentSoft)
                .accessibilityAddTraits(.updatesFrequently)
            if call.heard.isEmpty, let skipped = call.skipped {
                SkippedNote(text: skipped)
            } else if !call.heard.isEmpty {
                Text(call.heard)
                    .font(Theme.text(15, relativeTo: .body)).italic()
                    .foregroundStyle(.white.opacity(0.8))
                    .lineLimit(2)
            }
            if let caption = captionText {
                Text(caption)
                    .font(Theme.text(17, relativeTo: .body))
                    .foregroundStyle(.white)
                    .lineLimit(4)
                    .contentTransition(.opacity)
            }
        }
        .accessibilityElement(children: .combine)
    }

    @ViewBuilder private var controls: some View {
        if isPaused {
            HStack(spacing: 12) {
                Button(action: onResume) {
                    Text("Resume").font(Theme.text(16, .medium, relativeTo: .body))
                        .frame(maxWidth: .infinity).frame(height: 48)
                        .background(Theme.accent, in: Capsule()).foregroundStyle(.white)
                }
                roundButton("xmark", label: "End the call", action: onEnd)
            }
        } else {
            // four equal slots, so the orb sits at the same place whatever its state
            HStack(spacing: 0) {
                roundButton(call.isMuted ? "mic.slash.fill" : "mic.fill", label: call.isMuted ? "Unmute" : "Mute") { call.toggleMute() }
                    .frame(maxWidth: .infinity)
                orb.frame(maxWidth: .infinity)
                roundButton("arrow.triangle.2.circlepath.camera", label: call.cameraPosition == .back ? "Use the front camera" : "Use the back camera") {
                    Task { await call.flipCamera() }
                }
                .frame(maxWidth: .infinity)
                roundButton("phone.down.fill", label: "End the call", tint: Theme.accent, action: onEnd)
                    .frame(maxWidth: .infinity)
            }
        }
    }

    @ViewBuilder private var orb: some View {
        let isActive = call.mode == .thinking || call.mode == .speaking
        if isActive {
            // talking over it no longer stops it (noise kept doing that): the orb does
            Button { call.stopAnswer() } label: {
                Orb(isActive: true).frame(minWidth: 52, minHeight: 52).contentShape(Circle())
            }
            .accessibilityLabel("Stop the answer")
        } else if call.skipped != nil {
            Button { call.sendSkipped() } label: {
                Orb(isActive: isActive, isOffering: true).frame(minWidth: 52, minHeight: 52).contentShape(Circle())
            }
            .accessibilityLabel("Send it anyway")
            .accessibilityHint("Sends the sentence the assistant thought was not for it")
        } else {
            Orb(isActive: isActive)
        }
    }

    private var statusText: String {
        if call.isMuted { return "Muted" }
        // the note only ever stands in for a live status, never for a pause or an error the person must see
        if let note = call.highlights.lostNote, [.listening, .thinking, .speaking].contains(call.mode) { return note }
        switch call.mode {
        case .starting: return "Starting the camera and microphone"
        case .listening: return "Listening. Show it and ask."
        case .thinking: return "Looking. Tap the circle to stop."
        case .speaking: return "Answering. Tap the circle to stop."
        case .paused(let reason): return reason
        case .failed(let message): return message
        }
    }

    private var captionText: String? {
        switch call.session.phase {
        case .idle, .quiet: nil
        case .thinking(let ack): ack
        case .answering, .answered, .stopped: call.session.caption.isEmpty ? nil : call.session.caption
        case .failed(let message): call.session.caption.isEmpty ? message : call.session.caption
        }
    }

    private func roundButton(_ symbol: String, label: String, tint: Color? = nil, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Image(systemName: symbol).font(.system(size: 17, weight: .semibold))
                .frame(width: 48, height: 48)
                .background(tint ?? Color.white.opacity(0.12), in: Circle())
                .foregroundStyle(.white)
        }
        .accessibilityLabel(label)
    }
}
