import Foundation

struct AIKeyStatus: Decodable {
    let available: Bool
    let stored: Bool
    var hint: String? = nil
    var model: String? = nil
}

extension Session {
    /// Dipanggil saat aplikasi aktif: kunci yang diatur di web langsung berlaku tanpa membuka pengaturan.
    func adoptServerAIKey() async {
        guard isSignedIn, !ai.isEnabled, let status: AIKeyStatus = try? await call("GET", "ai/key") else { return }
        ai.adopt(status)
    }
}

struct AITestResult: Decodable {
    let status: String
    var models: [String]? = nil

    var message: String {
        switch status {
        case "ok": String(localized: "Kunci berfungsi.")
        case "invalid_key": String(localized: "Kunci ditolak Google. Periksa kembali kuncinya.")
        case "quota_exceeded": String(localized: "Kuota kunci ini sedang habis. Coba lagi nanti.")
        case "rate_limited": String(localized: "Terlalu sering menguji. Tunggu sebentar.")
        case "model_unavailable": String(localized: "Tidak ada model yang bisa dipakai dengan kunci ini.")
        default: String(localized: "Google tidak bisa dihubungi. Coba lagi.")
        }
    }
}

struct AIAnswer: Decodable {
    let answer: String
}

enum AIError: LocalizedError {
    case off, noKey, failed(String)

    var errorDescription: String? {
        switch self {
        case .off: String(localized: "AI sedang dimatikan.")
        case .noKey: String(localized: "Belum ada kunci Gemini Anda. Atur di Lainnya → AI (Gemini).")
        case .failed(let message): message
        }
    }
}

/// Pintu ke penyedia AI. Penyedia lain bisa ditambahkan tanpa menyentuh pencatatan keuangan.
@MainActor
protocol AIProvider {
    /// Jawaban mentah; dinormalkan oleh SmartParser agar sama dengan web.
    func parse(text: String, accounts: [String], categories: [String]) async throws -> Data
    func receipt(imageBase64: String, categories: [String]) async throws -> Data
    func ask(_ question: String) async throws -> String
}

/// Gemini lewat server kita, selalu dengan kunci milik pengguna (tidak pernah kunci developer).
@MainActor
struct GeminiProvider: AIProvider {
    let session: Session

    private var settings: AISettings { session.ai }

    func headers() async throws -> [String: String] {
        guard settings.isEnabled else { throw AIError.off }
        var headers: [String: String] = [:]
        switch settings.mode {
        case .device:
            guard let key = settings.deviceKey, AISettings.isValidKey(key) else { throw AIError.noKey }
            headers["x-ai-key"] = key
            if let model = settings.model { headers["x-ai-model"] = model }
        case .synced:
            // Dicek setiap kali: bila kunci sudah dihapus dari web, jangan memanggil AI sama sekali.
            let status: AIKeyStatus = try await session.call("GET", "ai/key")
            guard status.available, status.stored else { throw AIError.noKey }
        }
        return headers
    }

    func parse(text: String, accounts: [String], categories: [String]) async throws -> Data {
        struct Body: Encodable {
            let text: String
            let accounts: [String]
            let categories: [String]
            let today: String
        }
        return try await post("ai/parse", Body(text: String(text.prefix(1000)), accounts: accounts,
                                               categories: categories, today: Format.isoDay(.now)))
    }

    func receipt(imageBase64: String, categories: [String]) async throws -> Data {
        struct Body: Encodable {
            let image: String
            let categories: [String]
        }
        guard settings.sendsPhotos else { throw AIError.off }
        return try await post("ai/receipt", Body(image: imageBase64, categories: categories))
    }

    func ask(_ question: String) async throws -> String {
        struct Body: Encodable {
            let question: String
            let tz: String
        }
        let data = try await post("ai/ask", Body(question: question, tz: TimeZone.current.identifier))
        return try JSONCoding.decoder.decode(AIAnswer.self, from: data).answer
    }

    /// Menguji kunci yang diketik sebelum disimpan. Server tidak menyimpannya.
    func test(key: String) async throws -> AITestResult {
        let data = try await session.raw("POST", "ai/test", headers: ["x-ai-key": key])
        return try JSONCoding.decoder.decode(AITestResult.self, from: data)
    }

    private func post(_ path: String, _ body: some Encodable) async throws -> Data {
        let headers = try await headers()
        do {
            return try await session.raw("POST", path,
                                         upload: (try JSONCoding.encoder.encode(body), "application/json"),
                                         headers: headers)
        } catch APIError.server(_, let message) {
            throw AIError.failed(Self.message(for: message))
        }
    }

    nonisolated static func message(for code: String) -> String {
        switch code {
        case "ai_failed": String(localized: "AI gagal menjawab. Periksa kunci dan kuota Gemini Anda, atau coba lagi.")
        case "ai_disabled": String(localized: "AI belum aktif di server.")
        case "rate_limited": String(localized: "Terlalu banyak permintaan AI. Tunggu sebentar.")
        case "bad_request": String(localized: "Data terlalu besar atau tidak terbaca.")
        default: code
        }
    }
}
