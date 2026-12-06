import StoreKit
import SwiftUI

/// Rakkeb Pro for sale: Apple's subscription store (prices, periods, renewal terms) under our own header. Every
/// purchase carries the account's `appAccountToken` and is reported to the relay, which grants Pro once Apple
/// confirms it. The guides themselves stay free.
struct ProPaywall: View {
    let client: RelayClient
    let onActive: (ProPlan) -> Void
    let onClose: () -> Void

    @State private var message: String?
    @State private var isWorking = false

    /// Set by sign-in on a relay that sells Pro; without it nothing bought could be linked, so nothing is sold.
    private var accountToken: UUID? { client.store.load()?.appAccountToken }

    var body: some View {
        if let accountToken {
            store(accountToken)
        } else {
            ContentUnavailableView("Sign in again", systemImage: "person.crop.circle.badge.exclamationmark",
                                   description: Text("Pro needs a fresh sign-in before you can subscribe."))
                .overlay(alignment: .topTrailing) { closeButton.padding(16) }
        }
    }

    private func store(_ accountToken: UUID) -> some View {
        SubscriptionStoreView(productIDs: ProPurchases.productIDs) {
            header
        }
        .subscriptionStoreControlStyle(.picker)
        .subscriptionStoreButtonLabel(.multiline)
        .subscriptionStorePolicyDestination(url: ProPurchases.termsURL, for: .termsOfService)
        .subscriptionStorePolicyDestination(url: ProPurchases.privacyURL, for: .privacyPolicy)
        // our own restore reports what it finds to the relay; the built-in one would not
        .storeButton(.hidden, for: .restorePurchases)
        .storeButton(.visible, for: .cancellation)
        .inAppPurchaseOptions { _ in [.appAccountToken(accountToken)] }
        .onInAppPurchaseCompletion { _, result in await finish(result) }
        .safeAreaInset(edge: .bottom) { footer }
        .tint(Theme.accent)
        .background(Theme.background)
        .disabled(isWorking)
    }

    private var header: some View {
        VStack(alignment: .leading, spacing: 14) {
            Text("Rakkeb Pro")
                .font(Theme.text(30, .medium, relativeTo: .largeTitle))
                .foregroundStyle(Theme.ink)
            Text("A live assistant that sees your parts through the camera and talks you through each step.")
                .font(Theme.text(16, relativeTo: .body))
                .foregroundStyle(Theme.ink2)
            VStack(alignment: .leading, spacing: 8) {
                point("camera.viewfinder", "Point at a part and ask where it goes")
                point("checkmark.seal", "Ask it to check a step before you move on")
                point("clock", "Weekly: 1.5 hours of live help. Monthly: 5 hours")
            }
            Text("The step-by-step guides stay free.")
                .font(Theme.text(14, relativeTo: .footnote))
                .foregroundStyle(Theme.muted)
            if let message {
                Text(message)
                    .font(Theme.text(15, relativeTo: .body))
                    .foregroundStyle(Theme.accent)
                    .accessibilityAddTraits(.updatesFrequently)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.horizontal, 24)
        .padding(.top, 24)
    }

    private var footer: some View {
        Button {
            Task { await restore() }
        } label: {
            Text("Restore purchases").font(Theme.text(15, relativeTo: .body))
        }
        .foregroundStyle(Theme.ink2)
        .frame(height: 44)
        .frame(maxWidth: .infinity)
        .background(Theme.background)
    }

    private var closeButton: some View {
        Button(action: onClose) {
            Image(systemName: "xmark").font(.system(size: 15, weight: .semibold))
                .frame(width: 44, height: 44)
                .background(Theme.paper, in: Circle())
                .overlay(Circle().stroke(Theme.line))
        }
        .foregroundStyle(Theme.ink)
        .accessibilityLabel("Close")
    }

    private func point(_ symbol: String, _ text: String) -> some View {
        Label {
            Text(text).font(Theme.text(15, relativeTo: .body)).foregroundStyle(Theme.ink)
        } icon: {
            Image(systemName: symbol).foregroundStyle(Theme.accent)
        }
    }

    private func finish(_ result: Result<StoreKit.Product.PurchaseResult, any Error>) async {
        switch result {
        case .success(.success(.verified(let transaction))):
            await report { () async throws(RelayError) -> ProPlan? in try await ProPurchases.link(transaction, with: client) }
        case .success(.success(.unverified)):
            message = "The App Store could not confirm this purchase. Try Restore purchases."
        case .success(.pending):
            message = "Your purchase is waiting for approval. Pro starts as soon as it goes through."
        case .success(.userCancelled), .success:
            break
        case .failure:
            message = "The purchase did not finish. You were not charged. Try again."
        }
    }

    private func restore() async {
        await report { () async throws(RelayError) -> ProPlan? in
            guard let plan = try await ProPurchases.restore(with: client) else {
                message = "No Pro plan was found for this Apple ID."
                return nil
            }
            return plan
        }
    }

    /// Runs a relay call and opens Pro when the plan it returns is active.
    private func report(_ work: () async throws(RelayError) -> ProPlan?) async {
        isWorking = true
        defer { isWorking = false }
        do {
            guard let plan = try await work() else { return }
            if plan.active { onActive(plan) } else { message = "This plan is not active. Check Settings > Apple Account > Subscriptions." }
        } catch {
            message = error.userMessage
        }
    }
}
