import AuthenticationServices
import CryptoKit
import SwiftUI

/// Sign in with Apple before the assistant answers. Asks for no name and no email: the relay only needs Apple's
/// stable account id, which it checks and never stores.
struct ProSignIn: View {
    let client: RelayClient
    let onSignedIn: () -> Void
    let onClose: () -> Void

    @State private var rawNonce = ""
    @State private var isWorking = false
    @State private var message: String?
    /// Debug builds show the Apple account id after a refusal, so it can be added to the staging list.
    @State private var refusedAccountID: String?

    var body: some View {
        VStack(alignment: .leading, spacing: 18) {
            HStack {
                Spacer()
                Button(action: onClose) {
                    Image(systemName: "xmark").font(.system(size: 15, weight: .semibold))
                        .frame(width: 44, height: 44)
                        .background(Theme.paper, in: Circle())
                        .overlay(Circle().stroke(Theme.line))
                }
                .foregroundStyle(Theme.ink)
                .accessibilityLabel("Close the assistant")
            }
            Spacer()
            Text("Sign in to ask")
                .font(Theme.text(28, .medium, relativeTo: .largeTitle))
                .foregroundStyle(Theme.ink)
            Text(client.config.needsPlan
                 ? "Signing in links Pro to your Apple account, so it follows you to a new iPhone. Rakkeb does not ask for your name or email."
                 : "The assistant is in testing and open to approved Apple accounts only. Rakkeb does not ask for your name or email.")
                .font(Theme.text(15, relativeTo: .body))
                .foregroundStyle(Theme.ink2)
            if let message {
                Text(message)
                    .font(Theme.text(15, relativeTo: .body))
                    .foregroundStyle(Theme.accent)
                    .accessibilityAddTraits(.updatesFrequently)
            }
            #if DEBUG
            if let refusedAccountID {
                VStack(alignment: .leading, spacing: 4) {
                    Text("Account id for the staging list")
                        .font(Theme.mono(12, relativeTo: .caption)).foregroundStyle(Theme.muted)
                    Text(refusedAccountID)
                        .font(Theme.mono(13, relativeTo: .footnote)).foregroundStyle(Theme.ink)
                        .textSelection(.enabled)
                }
            }
            #endif
            Spacer()
            SignInWithAppleButton(.signIn, onRequest: prepare, onCompletion: finish)
                .signInWithAppleButtonStyle(.black)
                .frame(height: 52)
                .disabled(isWorking)
                .opacity(isWorking ? 0.5 : 1)
        }
        .padding(24)
    }

    private func prepare(_ request: ASAuthorizationAppleIDRequest) {
        message = nil
        rawNonce = Self.makeNonce()
        request.requestedScopes = []
        request.nonce = Self.sha256Hex(rawNonce)
    }

    private func finish(_ result: Result<ASAuthorization, any Error>) {
        switch result {
        case .failure(let error):
            // the person closing the sheet is not an error worth a message
            if (error as? ASAuthorizationError)?.code != .canceled {
                message = "Sign in did not finish. Try again."
                #if DEBUG
                // which step failed, for diagnosing on a test phone (no personal data in an error domain and code)
                let ns = error as NSError
                message = "Sign in did not finish. Try again. (\(ns.domain) \(ns.code))"
                #endif
            }
        case .success(let authorization):
            guard let credential = authorization.credential as? ASAuthorizationAppleIDCredential,
                  let tokenData = credential.identityToken, let identityToken = String(data: tokenData, encoding: .utf8)
            else {
                message = "Sign in did not finish. Try again."
                return
            }
            let nonce = rawNonce
            isWorking = true
            Task {
                defer { isWorking = false }
                do throws(RelayError) {
                    try await client.signIn(identityToken: identityToken, rawNonce: nonce, appleUserID: credential.user)
                    onSignedIn()
                } catch {
                    message = error.userMessage
                    #if DEBUG
                    message = (message ?? "") + " (relay: \(error))"
                    #endif
                    #if DEBUG
                    if error == .notAllowed { refusedAccountID = credential.user }
                    #endif
                }
            }
        }
    }

    /// 32 random bytes as base64url: what the relay's schema accepts (16 to 128 of `A-Za-z0-9._-`).
    nonisolated static func makeNonce() -> String {
        var bytes = [UInt8](repeating: 0, count: 32)
        let status = SecRandomCopyBytes(kSecRandomDefault, bytes.count, &bytes)
        precondition(status == errSecSuccess, "no system randomness")
        return Data(bytes).base64EncodedString()
            .replacingOccurrences(of: "+", with: "-").replacingOccurrences(of: "/", with: "_").replacingOccurrences(of: "=", with: "")
    }

    /// Lowercase hex SHA-256: Apple puts this in the token's `nonce` claim, and the relay recomputes it.
    nonisolated static func sha256Hex(_ text: String) -> String {
        SHA256.hash(data: Data(text.utf8)).map { String(format: "%02x", $0) }.joined()
    }
}
