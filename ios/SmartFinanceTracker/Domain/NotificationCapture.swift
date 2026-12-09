import Foundation

/// Notifikasi bank yang dikirim Pintasan ke Kotak masuk. Hanya menjadi draf; pengguna tetap mengonfirmasi.
enum NotificationCapture {
    enum Outcome: Equatable { case added, duplicate, ignored }

    /// Pintasan siap pasang (pemicu notifikasi + tindakan kita). Isinya publik; tidak memuat akun atau data siapa pun.
    static let shortcutURL = URL(string: "https://www.icloud.com/shortcuts/3997ef29e3574f8bad4de248a90ac6a3")!
    /// Ambil Tangkapan Layar lalu "Catat dari screenshot"; Ketuk Belakang tetap diatur pengguna.
    static let screenshotShortcutURL = URL(string: "https://www.icloud.com/shortcuts/d197e069bd604638a59cb25cf10bbe5c")!

    /// Saringan di iPhone: yang tidak memuat nominal rupiah atau yang berisi kode OTP tidak pernah dikirim ke server.
    static func shouldSend(_ text: String) -> Bool {
        let lower = text.lowercased()
        let code = #"(kode|code)\s+(otp|verifikasi|rahasia)|otp\s*(anda|kamu)?\s*(adalah|:|is\b)|verification code"#
        guard lower.range(of: code, options: .regularExpression) == nil else { return false }
        return lower.count >= 10 && lower.range(of: #"\b(rp|idr)\.?\s*\d"#, options: .regularExpression) != nil
    }

    @MainActor
    static func send(_ text: String, session: Session) async throws -> Outcome {
        guard shouldSend(text) else { return .ignored }
        struct Request: Encodable { let text: String }
        struct Response: Decodable { let duplicate: Bool }
        do {
            let result: Response = try await session.call("POST", "inbox", body: Request(text: String(text.prefix(2_000))))
            return result.duplicate ? .duplicate : .added
        } catch APIError.server(let status, _) where status == 422 {
            return .ignored
        }
    }
}
