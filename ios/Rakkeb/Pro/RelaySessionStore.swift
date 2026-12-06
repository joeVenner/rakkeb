import Foundation
import Security

/// A relay session (`POST /v1/session`): the bearer token for every assistant call, until it expires.
struct RelaySession: Codable, Equatable, Sendable, CustomStringConvertible {
    let token: String
    let expiresAt: Date
    /// Sign in with Apple's user id, for checking the credential is still valid when the assistant opens.
    let appleUserID: String
    /// What every Pro purchase must carry so the relay links it to this account (production relays only).
    var appAccountToken: UUID? = nil

    /// A token with less than a minute left is treated as gone, so a turn never starts on one about to lapse.
    func isUsable(at now: Date = .now) -> Bool { expiresAt.timeIntervalSince(now) > 60 }

    var description: String { "RelaySession(expires: \(expiresAt), token: redacted)" }
}

/// Where the session lives between launches.
protocol RelaySessionStore: Sendable {
    func load() -> RelaySession?
    /// - Throws: `RelayError.storage` when the session could not be kept.
    func save(_ session: RelaySession) throws(RelayError)
    func clear()
}

/// The Keychain, this device only, readable after the first unlock: never UserDefaults, never a backup.
struct KeychainSessionStore: RelaySessionStore {
    static let service = "com.joevenner.rakkeb.relay-session"
    /// One session per relay host, so dev and staging never share a token.
    let account: String

    private var query: [String: Any] {
        [kSecClass as String: kSecClassGenericPassword,
         kSecAttrService as String: Self.service,
         kSecAttrAccount as String: account]
    }

    func load() -> RelaySession? {
        var lookup = query
        lookup[kSecReturnData as String] = true
        lookup[kSecMatchLimit as String] = kSecMatchLimitOne
        var item: CFTypeRef?
        guard SecItemCopyMatching(lookup as CFDictionary, &item) == errSecSuccess, let data = item as? Data else { return nil }
        return try? JSONDecoder().decode(RelaySession.self, from: data)
    }

    func save(_ session: RelaySession) throws(RelayError) {
        let data: Data
        do { data = try JSONEncoder().encode(session) } catch { throw .storage }
        // update in place first, so a failed write never loses the session already there
        let attributes: [String: Any] = [kSecValueData as String: data,
                                         kSecAttrAccessible as String: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly]
        var status = SecItemUpdate(query as CFDictionary, attributes as CFDictionary)
        if status == errSecItemNotFound {
            status = SecItemAdd(query.merging(attributes) { _, new in new } as CFDictionary, nil)
        }
        guard status == errSecSuccess else { throw .storage }
    }

    func clear() {
        SecItemDelete(query as CFDictionary)
    }
}

/// For tests and previews.
final class MemorySessionStore: RelaySessionStore, @unchecked Sendable {
    private let lock = NSLock()
    private var session: RelaySession?

    init(_ session: RelaySession? = nil) { self.session = session }

    func load() -> RelaySession? { lock.withLock { session } }
    func save(_ session: RelaySession) throws(RelayError) { lock.withLock { self.session = session } }
    func clear() { lock.withLock { session = nil } }
}
