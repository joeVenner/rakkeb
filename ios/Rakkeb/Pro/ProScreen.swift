import AuthenticationServices
@preconcurrency import AVFoundation
import SwiftUI

/// Pro's way in: consent first, then Sign in with Apple where the relay needs it, then (where Pro is sold) an
/// active plan. `onReady` starts the call over the guide; `onClose` leaves without one.
struct ProGate: View {
    let client: RelayClient
    let onReady: () -> Void
    let onClose: () -> Void

    /// Where the plan check stands; relays that sell nothing skip straight to `.active`.
    enum PlanState: Equatable {
        case unknown, active, needed, usedUp
        case failed(String)
    }

    @AppStorage(ProConsent.storageKey) private var hasConsented = false
    /// Nil until the Keychain and Apple's credential state have been read in `.task`.
    @State private var needsSignIn: Bool?
    @State private var plan: PlanState = .unknown
    /// A relay that refuses a fresh sign-in once is asked again only once more, never in a loop.
    @State private var hasRetriedSignIn = false

    private var isReady: Bool { hasConsented && needsSignIn == false && plan == .active }

    var body: some View {
        Group {
            if !hasConsented {
                ProConsent(onAgree: { hasConsented = true }, onDecline: onClose)
            } else if needsSignIn == nil {
                ProWaiting(onClose: onClose)
            } else if needsSignIn == true {
                ProSignIn(client: client, onSignedIn: { needsSignIn = client.needsSignIn }, onClose: onClose)
            } else {
                switch plan {
                case .needed:
                    ProPaywall(client: client, onActive: { plan = state(for: $0) }, onClose: onClose)
                case .usedUp:
                    ProNotice(title: "Pro time used up", message: RelayError.quotaUsed.userMessage, onRetry: nil, onClose: onClose)
                case .failed(let message):
                    ProNotice(title: "Pro could not be checked", message: message, onRetry: { Task { await checkPlan() } }, onClose: onClose)
                case .unknown, .active:
                    ProWaiting(onClose: onClose)
                }
            }
        }
        .background(Theme.background)
        .task {
            await checkAppleCredential()
            needsSignIn = client.needsSignIn
        }
        // runs after sign-in too, so a new account's plan is read before the call starts
        .task(id: needsSignIn) { if needsSignIn == false { await checkPlan() } }
        .onChange(of: isReady, initial: true) { _, ready in if ready { onReady() } }
    }

    /// Signing out of the app in Settings > Apple Account revokes the credential: drop the relay session with it.
    private func checkAppleCredential() async {
        guard client.config.access == .appleSignIn, let saved = client.store.load() else { return }
        // Offline or unknown: keep the session. The relay is the real check; this is only a courtesy.
        let state = try? await ASAuthorizationAppleIDProvider().credentialState(forUserID: saved.appleUserID)
        if state == .revoked || state == .notFound || state == .transferred { client.signOut() }
    }

    private func checkPlan() async {
        guard client.config.needsPlan else {
            plan = .active
            return
        }
        plan = .unknown
        // a session from before Pro was sold has no purchase token: nothing bought could be linked to it
        if client.store.load()?.appAccountToken == nil {
            client.signOut()
            needsSignIn = true
            return
        }
        do {
            var current = try await client.plan()
            // Apple may already know of a plan the relay has not seen (new phone, reinstall): link it first
            if !current.active, let owned = try await ProPurchases.linkOwned(with: client) { current = owned }
            plan = state(for: current)
        } catch .unauthorized where !hasRetriedSignIn {
            hasRetriedSignIn = true
            needsSignIn = true
        } catch .notAllowed {
            plan = .needed
        } catch .quotaUsed {
            plan = .usedUp
        } catch {
            plan = .failed(error.userMessage)
        }
    }

    private func state(for proPlan: ProPlan) -> PlanState {
        guard proPlan.active else { return .needed }
        return proPlan.hasTimeLeft ? .active : .usedUp
    }
}

/// Shown while the sign-in or the plan is being checked, with a way out if it takes long.
struct ProWaiting: View {
    let onClose: () -> Void

    var body: some View {
        VStack(spacing: 18) {
            Spacer()
            ProgressView().tint(Theme.accent)
            Text("Checking your Pro plan").font(Theme.text(15, relativeTo: .body)).foregroundStyle(Theme.ink2)
            Spacer()
            Button("Close", action: onClose)
                .font(Theme.text(15, relativeTo: .body)).foregroundStyle(Theme.ink2)
                .frame(maxWidth: .infinity).frame(height: 44)
        }
        .padding(24)
    }
}

/// A plain stop on the way into Pro: what happened, and what the person can do.
struct ProNotice: View {
    let title: String
    let message: String
    let onRetry: (() -> Void)?
    let onClose: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            Spacer()
            Text(title)
                .font(Theme.text(28, .medium, relativeTo: .largeTitle))
                .foregroundStyle(Theme.ink)
            Text(message)
                .font(Theme.text(16, relativeTo: .body))
                .foregroundStyle(Theme.ink2)
            Spacer()
            if let onRetry {
                Button(action: onRetry) {
                    Text("Try again").font(Theme.text(16, .medium, relativeTo: .body))
                        .frame(maxWidth: .infinity).frame(height: 52)
                        .background(Theme.accent, in: Capsule()).foregroundStyle(.white)
                }
            }
            Button("Close", action: onClose)
                .font(Theme.text(15, relativeTo: .body)).foregroundStyle(Theme.ink2)
                .frame(maxWidth: .infinity).frame(height: 44)
        }
        .padding(24)
    }
}

/// A sentence the assistant decided was not for it, so the person can see what was skipped and send it anyway.
struct SkippedNote: View {
    let text: String

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            Text("Not for me")
                .font(Theme.mono(11, relativeTo: .caption2))
                .foregroundStyle(.white.opacity(0.6))
            Text("“\(text)”")
                .font(Theme.text(15, relativeTo: .body))
                .foregroundStyle(.white.opacity(0.8))
                .lineLimit(2)
            Text("Tap the orb to send it")
                .font(Theme.text(13, relativeTo: .footnote))
                .foregroundStyle(Theme.accentSoft)
        }
        .transition(.opacity)
    }
}

/// The assistant's presence: a soft accent disc that breathes while it works.
struct Orb: View {
    let isActive: Bool
    /// A skipped sentence is waiting: the orb shows a send arrow and can be tapped.
    var isOffering = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        Circle()
            .fill(Theme.accent)
            .frame(width: 34, height: 34)
            .overlay {
                if isOffering { Image(systemName: "arrow.up").font(.system(size: 15, weight: .bold)).foregroundStyle(.white) }
            }
            .overlay(Circle().stroke(Theme.accentSoft, lineWidth: 6).scaleEffect(1.35).opacity(isActive || isOffering ? 1 : 0))
            .phaseAnimator([false, true], trigger: isActive) { orb, phase in
                orb.scaleEffect(isActive && !reduceMotion && phase ? 1.12 : 1)
            } animation: { _ in .easeInOut(duration: 0.8) }
            .padding(6)
            .accessibilityHidden(true)
    }
}

/// Shown once before the first Pro use: what leaves the phone, and where it goes (App Store 5.1.2 disclosure for
/// data sent to a third-party AI service).
struct ProConsent: View {
    /// Bump the version whenever what leaves the phone, or where it goes, changes: everyone is asked again.
    static let storageKey = "pro.consent.v6"
    let onAgree: () -> Void
    let onDecline: () -> Void

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                Text("Before you start")
                    .font(Theme.text(28, .medium, relativeTo: .largeTitle))
                    .foregroundStyle(Theme.ink)
                point("A live call about your build", "The camera and microphone stay on while the assistant is open. When you stop talking, the phone first skips anything that sounds meant for someone else; otherwise it sends one camera frame, your words, the step you are on and the last few questions and answers of this call to our server, which passes them to Meta's AI models to answer. Mute stops the microphone; the camera stays on until you end the call.")
                point("Your voice stays on this phone", "Speech is turned into text on the phone. Only the text is sent, never the recording.")
                point("Answers are read aloud", "The answer text goes to Deepgram's voice service to be spoken. If that fails, the phone's own voice reads it.")
                point("Our server stores no photos, questions or answers", "Meta and Deepgram process them only to answer, on their standard plans, not ones that train on what they receive. The conversation is gone when you close the assistant.")
                point("Sign in with Apple, without your name or email", "Apple gives our server an account id. It is used only to link your Pro plan, count your Pro time and limit how often you ask, and it is not kept with your photos, questions or answers.")
                point("Point the camera at your parts only", "Avoid people, documents and anything private in view. The front camera shows your face, and a frame of it is sent when you ask.")
                Text("Not affiliated with IKEA.")
                    .font(Theme.text(13, relativeTo: .footnote)).foregroundStyle(Theme.muted)
            }
            .padding(24)
        }
        .safeAreaInset(edge: .bottom) {
            VStack(spacing: 10) {
                Button(action: onAgree) {
                    Text("I agree").font(Theme.text(16, .medium, relativeTo: .body))
                        .frame(maxWidth: .infinity).frame(height: 52)
                        .background(Theme.accent, in: Capsule()).foregroundStyle(.white)
                }
                Button("Not now", action: onDecline)
                    .font(Theme.text(15, relativeTo: .body)).foregroundStyle(Theme.ink2)
                    .frame(height: 44)
            }
            .padding(.horizontal, 24).padding(.bottom, 8)
            .background(Theme.background)
        }
    }

    private func point(_ title: String, _ body: String) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(title).font(Theme.text(16, .medium, relativeTo: .headline)).foregroundStyle(Theme.ink)
            Text(body).font(Theme.text(15, relativeTo: .body)).foregroundStyle(Theme.ink2)
        }
    }
}
