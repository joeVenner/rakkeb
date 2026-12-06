import SwiftUI
import UIKit

/// The loading mark: a small shelf that puts itself together. Two sides drop in, the shelf slides across, the
/// accent pin seats last. With Reduce Motion it is shown assembled and still.
struct AssemblyMark: View {
    var size: CGFloat = 64
    @State private var isBuilt = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        let unit = size / 8
        ZStack {
            // left side
            RoundedRectangle(cornerRadius: unit * 0.35)
                .fill(Theme.ink)
                .frame(width: unit, height: unit * 6)
                .offset(x: -unit * 2.5, y: isBuilt ? 0 : -unit * 3)
                .opacity(isBuilt ? 1 : 0)
                .animation(.spring(duration: 0.5, bounce: 0.25), value: isBuilt)
            // right side
            RoundedRectangle(cornerRadius: unit * 0.35)
                .fill(Theme.ink)
                .frame(width: unit, height: unit * 6)
                .offset(x: unit * 2.5, y: isBuilt ? 0 : -unit * 3)
                .opacity(isBuilt ? 1 : 0)
                .animation(.spring(duration: 0.5, bounce: 0.25).delay(0.12), value: isBuilt)
            // the shelf
            RoundedRectangle(cornerRadius: unit * 0.3)
                .fill(Theme.ink2)
                .frame(width: unit * 4, height: unit * 0.8)
                .offset(x: isBuilt ? 0 : unit * 4, y: unit * 0.6)
                .opacity(isBuilt ? 1 : 0)
                .animation(.spring(duration: 0.55, bounce: 0.2).delay(0.3), value: isBuilt)
            // the pin, in the accent
            Circle()
                .fill(Theme.accent)
                .frame(width: unit * 1.1, height: unit * 1.1)
                .offset(y: -unit * 1.6)
                .scaleEffect(isBuilt ? 1 : 0.2)
                .opacity(isBuilt ? 1 : 0)
                .animation(.spring(duration: 0.4, bounce: 0.45).delay(0.55), value: isBuilt)
        }
        .frame(width: size, height: size)
        .phaseAnimator([1, 1.04], trigger: isBuilt) { mark, scale in
            mark.scaleEffect(isBuilt && !reduceMotion ? scale : 1)
        } animation: { _ in .easeInOut(duration: 1.1) }
        .accessibilityHidden(true)
        .onAppear {
            if reduceMotion {
                var instant = Transaction()
                instant.disablesAnimations = true
                withTransaction(instant) { isBuilt = true }
            } else {
                isBuilt = true
            }
        }
    }
}

/// Shown over a guide until its page has loaded: paper, the mark and a quiet line.
struct LoadingCover: View {
    var label: String

    var body: some View {
        VStack(spacing: 18) {
            AssemblyMark(size: 56)
            Text(label)
                .font(Theme.mono(12, relativeTo: .caption))
                .foregroundStyle(Theme.muted)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Theme.background)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(label)
    }
}

/// The first second of the app: the Arabic mark settles in above the Latin name.
struct LaunchCover: View {
    private static let mark: UIImage? = Bundle.main.url(forResource: "arabic-mark", withExtension: "png", subdirectory: "Art")
        .flatMap { UIImage(contentsOfFile: $0.path) }
    @State private var isShown = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        VStack(spacing: 18) {
            // loaded at once, not in the background like other drawings: the intro only lasts a second
            if let mark = Self.mark {
                Image(uiImage: mark).resizable().scaledToFit()
                    .frame(width: 168)
                    .scaleEffect(isShown || reduceMotion ? 1 : 0.92)
                    .accessibilityHidden(true)
            }
            VStack(spacing: 6) {
                Text("Rakkeb")
                    .font(Theme.text(30, .semibold, relativeTo: .largeTitle))
                    .tracking(-0.8)
                    .foregroundStyle(Theme.ink)
                Text("Assembly guides in 3D")
                    .font(Theme.mono(12, relativeTo: .caption))
                    .foregroundStyle(Theme.muted)
            }
            .opacity(isShown || reduceMotion ? 1 : 0)
        }
        .animation(.spring(duration: 0.6, bounce: 0.2), value: isShown)
        .onAppear { isShown = true }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Theme.background)
        .accessibilityElement(children: .combine)
    }
}
