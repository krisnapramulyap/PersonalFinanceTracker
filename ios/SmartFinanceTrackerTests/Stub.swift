import Foundation
@testable import SmartFinanceTracker

struct StubRequest {
    let key: String
    let query: String
    let authorization: String?
    let body: [String: Any]
}

/// Server tiruan di dalam proses; tidak ada lalu lintas jaringan.
final class StubProtocol: URLProtocol {
    private static let lock = NSLock()
    private static var handler: ((StubRequest) -> (Int, String))?
    private static var log: [StubRequest] = []

    static func session(_ handler: @escaping (StubRequest) -> (Int, String)) -> URLSession {
        lock.withLock { self.handler = handler; log = [] }
        let configuration = URLSessionConfiguration.ephemeral
        configuration.protocolClasses = [StubProtocol.self]
        return URLSession(configuration: configuration)
    }

    static func requests(_ key: String) -> [StubRequest] {
        lock.withLock { log.filter { $0.key == key } }
    }

    override class func canInit(with request: URLRequest) -> Bool { true }
    override class func canonicalRequest(for request: URLRequest) -> URLRequest { request }
    override func stopLoading() {}

    override func startLoading() {
        let url = request.url!
        var data = request.httpBody ?? Data()
        if let stream = request.httpBodyStream {
            stream.open()
            var buffer = [UInt8](repeating: 0, count: 4096)
            while stream.hasBytesAvailable {
                let count = stream.read(&buffer, maxLength: buffer.count)
                if count <= 0 { break }
                data.append(buffer, count: count)
            }
            stream.close()
        }
        let seen = StubRequest(
            key: "\(request.httpMethod!) \(url.path)",
            query: URLComponents(url: url, resolvingAgainstBaseURL: false)?.percentEncodedQuery ?? "",
            authorization: request.value(forHTTPHeaderField: "Authorization"),
            body: (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] ?? [:])
        let (status, text) = Self.lock.withLock {
            Self.log.append(seen)
            return Self.handler!(seen)
        }
        // -1 = koneksi putus di tengah jalan (boleh diulang untuk GET).
        if status == -1 {
            client?.urlProtocol(self, didFailWithError: URLError(.networkConnectionLost))
            return
        }
        if status == 0 {
            client?.urlProtocol(self, didFailWithError: URLError(.notConnectedToInternet))
            return
        }
        let response = HTTPURLResponse(url: url, statusCode: status, httpVersion: nil, headerFields: nil)!
        client?.urlProtocol(self, didReceive: response, cacheStoragePolicy: .notAllowed)
        client?.urlProtocol(self, didLoad: Data(text.utf8))
        client?.urlProtocolDidFinishLoading(self)
    }
}

final class MemoryStore: CredentialStore {
    var value: Credentials?
    init(_ value: Credentials? = nil) { self.value = value }
    func load() -> Credentials? { value }
    func save(_ credentials: Credentials) { value = credentials }
    func clear() { value = nil }
}

func testDefaults() -> UserDefaults {
    let name = "tests-\(UUID().uuidString)"
    return UserDefaults(suiteName: name)!
}

final class MemorySecrets: SecretStore {
    var secret: String?
    func load() -> String? { secret }
    func save(_ secret: String) -> Bool { self.secret = secret; return true }
    func clear() { secret = nil }
}

extension AISettings {
    /// Tidak menyentuh Keychain atau pengaturan aplikasi di Simulator.
    static func forTests() -> AISettings {
        AISettings(secrets: MemorySecrets(), defaults: UserDefaults(suiteName: "uji.ai.\(UUID().uuidString)")!)
    }
}

extension OfflineStore {
    /// Folder sementara: tes tidak menyentuh antrean milik aplikasi di Simulator.
    static func forTests() -> OfflineStore {
        OfflineStore(root: URL.temporaryDirectory.appending(path: "uji-offline-\(UUID().uuidString)"))
    }
}
