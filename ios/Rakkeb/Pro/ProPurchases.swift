import Foundation
import StoreKit

/// The signed-in account's Pro plan, as the relay reports it (`POST /v1/subscription`).
struct ProPlan: Decodable, Equatable, Sendable {
    let active: Bool
    let productId: String?
    /// Access ends here (unix ms), or nil without a plan.
    let expiresAt: Double?
    let usedSeconds: Int
    let capSeconds: Int

    /// Whole minutes of live time left this billing period.
    var minutesLeft: Int { max(0, capSeconds - usedSeconds) / 60 }
    /// Some live time is left, even if less than a minute.
    var hasTimeLeft: Bool { usedSeconds < capSeconds }
}

/// Pro subscriptions in the App Store: what is sold, buying, restoring, and telling the relay about each purchase.
///
/// The relay is the judge of who has Pro (it asks Apple itself), so the phone only reports transaction ids and
/// finishes a transaction once the relay has answered for it.
enum ProPurchases {
    /// Subscription group "Rakkeb Pro" in App Store Connect; the relay's `plans.ts` lists the same ids.
    static let weeklyID = "com.joevenner.rakkeb.pro.weekly"
    static let monthlyID = "com.joevenner.rakkeb.pro.monthly"
    static let productIDs = [weeklyID, monthlyID]

    /// Apple's standard licence agreement, which the App Store listing uses as Rakkeb's terms.
    static let termsURL = URL(string: "https://www.apple.com/legal/internet-services/itunes/dev/stdeula/")!
    /// The privacy policy page (Cloudflare Pages, published separately).
    static let privacyURL = URL(string: "https://rakkeb.pages.dev/privacy")!

    /// Reports a verified Pro transaction to the relay and finishes it once the relay has answered for it. A
    /// network failure leaves it unfinished, so StoreKit offers it again (`Transaction.updates`) and nothing is lost.
    /// - Returns: the plan the relay now reports.
    /// - Throws: `RelayError`, unchanged, for the screen to explain.
    @discardableResult
    static func link(_ transaction: Transaction, with client: RelayClient) async throws(RelayError) -> ProPlan {
        do {
            let plan = try await client.plan(linking: transaction.id)
            await transaction.finish()
            return plan
        } catch {
            // Only "linked to another account" is final. Anything else may be passing (Apple not yet knowing a fresh
            // purchase, a relay hiccup): the transaction stays unfinished so StoreKit delivers it again.
            if error == .otherAccount { await transaction.finish() }
            throw error
        }
    }

    /// Restores purchases: asks the App Store to sync (it may ask to sign in), then links what this Apple ID owns.
    /// - Returns: the relay's plan, or nil when this Apple ID has no Pro subscription.
    static func restore(with client: RelayClient) async throws(RelayError) -> ProPlan? {
        do {
            try await AppStore.sync()
        } catch StoreKitError.userCancelled {
            // closing the App Store sign-in is not an error; what is already on the phone still counts
        } catch {
            throw .unavailable
        }
        return try await linkOwned(with: client)
    }

    /// Links the Pro subscriptions StoreKit already knows this Apple ID owns, without any App Store prompt: a new
    /// phone, a reinstall, or a purchase made while signed out reaches the relay this way.
    /// - Returns: the best plan the relay reports (an active one if any), or nil when nothing is owned.
    /// - Throws: the first relay error, only when no owned subscription could be linked.
    static func linkOwned(with client: RelayClient) async throws(RelayError) -> ProPlan? {
        var best: ProPlan?
        var firstError: RelayError?
        for await result in Transaction.currentEntitlements {
            guard case .verified(let transaction) = result, productIDs.contains(transaction.productID) else { continue }
            do {
                let plan = try await link(transaction, with: client)
                if best?.active != true { best = plan }
            } catch {
                firstError = firstError ?? error
            }
        }
        if best == nil, let firstError { throw firstError }
        return best
    }

    /// Reports renewals, Ask to Buy approvals and purchases made on another device while the app runs. Runs until
    /// cancelled; start it once at launch.
    static func observeUpdates(with client: RelayClient) async {
        for await result in Transaction.updates {
            guard case .verified(let transaction) = result, productIDs.contains(transaction.productID) else { continue }
            // not signed in yet: it stays unfinished and is reported after sign-in (restore or the next update)
            guard !client.needsSignIn else { continue }
            _ = try? await link(transaction, with: client)
        }
    }
}
