import Foundation

enum APIError: LocalizedError {
    case unauthorized(String)
    case server(status: Int, message: String)
    case network(String)
    case invalidResponse

    var errorDescription: String? {
        switch self {
        case .unauthorized(let message): message
        case .server(_, let message): message
        case .network(let message): message
        case .invalidResponse: String(localized: "Respons server tidak dikenali. Periksa alamat server.")
        }
    }

    /// true bila server mungkin sudah menyimpan data walau klien tidak menerima jawaban.
    var outcomeUnknown: Bool {
        switch self {
        case .network, .invalidResponse: true
        case .server(let status, _): status >= 500
        case .unauthorized: false
        }
    }
}

enum JSONCoding {
    static let decoder: JSONDecoder = {
        let decoder = JSONDecoder()
        decoder.keyDecodingStrategy = .convertFromSnakeCase
        decoder.dateDecodingStrategy = .custom { decoder in
            let text = try decoder.singleValueContainer().decode(String.self)
            if let date = parseDate(text) { return date }
            throw DecodingError.dataCorrupted(.init(codingPath: decoder.codingPath,
                                                    debugDescription: "Tanggal tidak valid: \(text)"))
        }
        return decoder
    }()

    static let encoder: JSONEncoder = {
        let encoder = JSONEncoder()
        encoder.keyEncodingStrategy = .convertToSnakeCase
        encoder.dateEncodingStrategy = .iso8601
        return encoder
    }()

    static func parseDate(_ text: String) -> Date? {
        let formatter = ISO8601DateFormatter()
        formatter.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        if let date = formatter.date(from: text) { return date }
        formatter.formatOptions = [.withInternetDateTime]
        return formatter.date(from: text)
    }
}

struct APIClient {
    private struct ErrorBody: Decodable { let error: String }

    let baseURL: URL
    var token: String?
    var urlSession: URLSession = APIClient.defaultSession

    /// Hanya skema, host, dan port yang dipakai (path seperti /login dibuang). HTTP hanya untuk server lokal.
    static func normalizedServer(_ input: String) -> URL? {
        var text = input.trimmingCharacters(in: .whitespacesAndNewlines)
        if !text.contains("://") { text = "https://" + text }
        guard var components = URLComponents(string: text),
              let host = components.host, !host.isEmpty else { return nil }
        components.path = ""
        components.query = nil
        components.fragment = nil
        components.user = nil
        components.password = nil
        guard let url = components.url else { return nil }
        let isLocal = host == "localhost" || host == "127.0.0.1"
        guard url.scheme == "https" || (url.scheme == "http" && isLocal) else { return nil }
        return url
    }

    func request(_ method: String, _ path: String, query: [String: String] = [:], body: (any Encodable)? = nil,
                 headers: [String: String] = [:]) throws -> URLRequest {
        var components = URLComponents(url: baseURL.appending(path: "api/v1/" + path), resolvingAgainstBaseURL: false)!
        if !query.isEmpty {
            components.queryItems = query.sorted { $0.key < $1.key }.map { URLQueryItem(name: $0.key, value: $0.value) }
            // URLComponents membiarkan "+", padahal server membacanya sebagai spasi.
            components.percentEncodedQuery = components.percentEncodedQuery?.replacingOccurrences(of: "+", with: "%2B")
        }
        var request = URLRequest(url: components.url!)
        request.httpMethod = method
        // Server memilih bahasa pesan galat dari cookie ini; sesi memakai token, bukan cookie.
        request.httpShouldHandleCookies = false
        request.setValue("sft_lang=\(AppLanguage.current.rawValue)", forHTTPHeaderField: "Cookie")
        for (name, value) in headers { request.setValue(value, forHTTPHeaderField: name) }
        if let token { request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization") }
        if let body {
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
            request.httpBody = try JSONCoding.encoder.encode(body)
        }
        return request
    }

    func send<T: Decodable>(_ method: String, _ path: String, query: [String: String] = [:], body: (any Encodable)? = nil) async throws -> T {
        let data = try await perform(request(method, path, query: query, body: body))
        do {
            return try JSONCoding.decoder.decode(T.self, from: data)
        } catch {
            throw APIError.invalidResponse
        }
    }

    /// Isi mentah, untuk mengunggah dan mengunduh lampiran.
    func raw(_ method: String, _ path: String, query: [String: String] = [:], upload: (data: Data, type: String)? = nil,
             headers: [String: String] = [:]) async throws -> Data {
        var request = try request(method, path, query: query, headers: headers)
        if let upload {
            request.setValue(upload.type, forHTTPHeaderField: "Content-Type")
            request.httpBody = upload.data
        }
        return try await perform(request)
    }

    static func isTransient(_ code: URLError.Code) -> Bool {
        code == .timedOut || code == .networkConnectionLost
    }

    static func message(for error: URLError) -> String {
        switch error.code {
        case .notConnectedToInternet, .dataNotAllowed: String(localized: "Tidak ada koneksi internet.")
        case .timedOut: String(localized: "Server terlalu lama menjawab. Coba lagi.")
        case .cannotFindHost, .cannotConnectToHost, .dnsLookupFailed: String(localized: "Server tidak bisa dihubungi.")
        case .networkConnectionLost: String(localized: "Koneksi terputus.")
        default: error.localizedDescription
        }
    }

    private func perform(_ request: URLRequest, retries: Int = 1) async throws -> Data {
        let data: Data
        let response: URLResponse
        do {
            (data, response) = try await urlSession.data(for: request)
        } catch let error as URLError where error.code == .cancelled {
            throw CancellationError()
        } catch let error as URLError {
            // Hanya GET yang diulang: mengulang penulisan bisa mencatat uang dua kali.
            guard retries > 0, request.httpMethod == "GET", Self.isTransient(error.code) else {
                throw APIError.network(Self.message(for: error))
            }
            return try await perform(request, retries: retries - 1)
        }
        guard let status = (response as? HTTPURLResponse)?.statusCode else { throw APIError.invalidResponse }
        guard (200..<300).contains(status) else {
            let fallback = status == 429 ? String(localized: "Terlalu banyak permintaan. Tunggu sebentar.") : String(localized: "Galat server (\(status)).")
            let message = (try? JSONDecoder().decode(ErrorBody.self, from: data))?.error ?? fallback
            if status == 401 { throw APIError.unauthorized(message) }
            throw APIError.server(status: status, message: message)
        }
        return data
    }

    // Tanpa cookie dan tanpa cache di disk: data keuangan tidak ditinggalkan di perangkat.
    static let defaultSession: URLSession = {
        let configuration = URLSessionConfiguration.ephemeral
        configuration.httpShouldSetCookies = false
        configuration.timeoutIntervalForRequest = 30
        return URLSession(configuration: configuration)
    }()
}
