import Foundation

/// Where the Pro relay is and how the app proves who it is.
///
/// Three ways in:
/// - local dev (debug builds): `RAKKEB_RELAY_URL` and `RAKKEB_DEV_TOKEN` from the launch environment (simctl or the
///   Xcode scheme, never stored in the repo), loopback hosts only, a static token;
/// - production (any build): the `RakkebRelayURL` Info.plist value, https on our own relay host only, Sign in with
///   Apple, then a Pro subscription. Unset, Pro stays hidden;
/// - staging (debug builds): the `RakkebStagingRelayURL` Info.plist value (set for the Debug configuration in
///   `project.yml`), https on `workers.dev` only, Sign in with Apple for allowlisted accounts, no subscription.
struct RelayConfig: Equatable, Sendable, CustomStringConvertible, CustomReflectable {
    enum Access: Equatable, Sendable {
        case devToken(String)
        case appleSignIn
    }

    let baseURL: URL
    let access: Access
    /// The relay sells Pro: the assistant needs an active subscription linked to the signed-in account.
    let needsPlan: Bool

    init(baseURL: URL, access: Access, needsPlan: Bool = false) {
        self.baseURL = baseURL
        self.access = access
        self.needsPlan = needsPlan
    }

    /// A local dev relay with its static token.
    init(baseURL: URL, token: String) {
        self.init(baseURL: baseURL, access: .devToken(token))
    }

    /// The relay's dev auth answers only on loopback, so the dev token is never accepted for any other host.
    private static let loopbackHosts: Set<String> = ["127.0.0.1", "localhost", "::1", "[::1]"]
    /// Staging is our own Worker on Cloudflare's workers.dev: a sign-in (identity token plus nonce) is a credential
    /// for about ten minutes, so it must never be sent to anyone else's Worker by a stray build setting.
    private static let stagingHostPrefix = "rakkeb-relay-staging."
    private static let stagingHostSuffix = ".workers.dev"
    /// Production relay hosts, matched exactly. Changing the host is an app update, by design.
    static let productionHosts: Set<String> = ["rakkeb-relay.ylafrimi.workers.dev"]

    /// The relay's bearer syntax (`auth/dev.ts`), at least 16 characters.
    static func isToken(_ s: String) -> Bool {
        (16...512).contains(s.utf8.count) && s.unicodeScalars.allSatisfy { c in
            c.isASCII && (CharacterSet.alphanumerics.contains(c) || "._~+/=-".unicodeScalars.contains(c))
        }
    }

    /// The relay for this run, or nil when this build has no usable settings. Local dev wins over production, which
    /// wins over staging.
    static var current: RelayConfig? {
        let sold = production(Bundle.main.object(forInfoDictionaryKey: "RakkebRelayURL") as? String)
        #if DEBUG
        return from(environment: ProcessInfo.processInfo.environment)
            ?? sold
            ?? staging(Bundle.main.object(forInfoDictionaryKey: "RakkebStagingRelayURL") as? String)
        #else
        return sold
        #endif
    }

    /// Never prints the token (test failures, logs, the debugger).
    var description: String {
        switch access {
        case .devToken: "RelayConfig(\(baseURL.absoluteString), dev token: redacted)"
        case .appleSignIn: "RelayConfig(\(baseURL.absoluteString), Sign in with Apple\(needsPlan ? ", Pro plan" : ""))"
        }
    }
    var customMirror: Mirror { Mirror(self, children: ["description": description]) }

    /// Parses dev settings; nil unless the URL is plain http(s) on a loopback host (no user, query or fragment) and
    /// the token looks like a bearer token.
    static func from(environment env: [String: String]) -> RelayConfig? {
        guard let raw = env["RAKKEB_RELAY_URL"], let url = plainURL(raw, schemes: ["http", "https"]),
              let host = url.host(percentEncoded: false)?.lowercased(), loopbackHosts.contains(host),
              let token = env["RAKKEB_DEV_TOKEN"], isToken(token)
        else { return nil }
        return RelayConfig(baseURL: url, token: token)
    }

    /// Parses the staging URL; nil unless it is https on `rakkeb-relay-staging.<account>.workers.dev` with no path,
    /// user, query or fragment.
    static func staging(_ raw: String?) -> RelayConfig? {
        guard let raw, let url = plainURL(raw, schemes: ["https"]),
              let host = url.host(percentEncoded: false)?.lowercased(),
              host.hasPrefix(stagingHostPrefix), host.hasSuffix(stagingHostSuffix),
              host.count > stagingHostPrefix.count + stagingHostSuffix.count,
              !host.dropFirst(stagingHostPrefix.count).dropLast(stagingHostSuffix.count).contains("."),
              url.path().isEmpty || url.path() == "/"
        else { return nil }
        return RelayConfig(baseURL: url, access: .appleSignIn)
    }

    /// Parses the production URL; nil unless it is https on a `productionHosts` host with no path, user, query or
    /// fragment.
    static func production(_ raw: String?) -> RelayConfig? {
        guard let raw, let url = plainURL(raw, schemes: ["https"]),
              let host = url.host(percentEncoded: false)?.lowercased(), productionHosts.contains(host),
              url.port == nil, url.path().isEmpty || url.path() == "/"
        else { return nil }
        return RelayConfig(baseURL: url, access: .appleSignIn, needsPlan: true)
    }

    private static func plainURL(_ raw: String, schemes: Set<String>) -> URL? {
        guard let url = URL(string: raw), let scheme = url.scheme?.lowercased(), schemes.contains(scheme),
              url.user == nil, url.password == nil, url.query == nil, url.fragment == nil
        else { return nil }
        return url
    }
}
