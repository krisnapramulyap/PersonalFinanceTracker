import Foundation

var failures = 0
func check(_ condition: Bool, _ name: String) {
    print(condition ? "OK    \(name)" : "GAGAL \(name)")
    if !condition { failures += 1 }
}

let server = URL(string: CommandLine.arguments[1])!
var client = APIClient(baseURL: server)

check(APIClient.normalizedServer("app.vercel.app/")?.absoluteString == "https://app.vercel.app", "alamat tanpa skema jadi https")
check(APIClient.normalizedServer("https://app.vercel.app/login?next=%2F#x")?.absoluteString == "https://app.vercel.app", "path /login dibuang")
check(APIClient.normalizedServer("http://localhost:3000/dashboard")?.absoluteString == "http://localhost:3000", "port dipertahankan")
check(APIClient.normalizedServer("http://example.com") == nil, "http non-lokal ditolak")
check(APIClient.normalizedServer("http://127.0.0.1:3000") != nil, "http lokal diizinkan")
let query = try client.request("GET", "dashboard", query: ["start": "2026-12-01T00:00:00+07:00"]).url!.absoluteString
check(query.contains("%2B07:00"), "tanda + di query di-encode")

struct Credentials: Encodable { let email: String; let password: String }
let login: TokenResponse = try await client.send("POST", "auth/token", body: Credentials(email: "a@b.c", password: "x"))
client.token = login.token
check(login.user.name == "Uji", "login dan token")

let ref: ReferenceData = try await client.send("GET", "ref")
check(ref.accounts[0].balance == Decimal(string: "1500000.25"), "uang terbaca sebagai Decimal")

let spaces: WorkspaceState = try await client.send("GET", "workspaces")
check(spaces.active.title == "Pribadi" && spaces.list[1].title == "Keluarga", "daftar ruang")

let page: TransactionPage = try await client.send("GET", "transactions")
check(page.rows.count == 2 && page.rows[0].accountName == "BCA", "daftar transaksi (tanggal dengan/ tanpa pecahan detik)")

let dashboard: Dashboard = try await client.send("GET", "dashboard")
check(dashboard.totalBalance == 100 && dashboard.recent.count == 1 && dashboard.byCategory[0].id == nil, "dasbor")

let worth: NetWorth = try await client.send("GET", "net-worth")
check(worth.netWorth == -5, "kekayaan bersih")

let budgets: BudgetProgress = try await client.send("GET", "budgets")
check(budgets.budgets[0].categoryId == "c1", "anggaran")

let _: OKResponse = try await client.send("POST", "entries", body: EntryRequest(
    clientRef: "r1", kind: "expense", amount: 25000, accountId: "a1", toAccountId: nil,
    categoryId: "c1", occurredAt: Date(timeIntervalSince1970: 0), description: nil))
check(true, "kirim entri (server memeriksa nama field)")

do {
    let _: OKResponse = try await client.send("GET", "gagal")
    check(false, "galat 400")
} catch let error as APIError {
    check(error.errorDescription == "Pilih kategori." && !error.outcomeUnknown, "pesan galat server tampil apa adanya")
}
client.token = "salah"
do {
    let _: ReferenceData = try await client.send("GET", "ref")
    check(false, "401")
} catch APIError.unauthorized {
    check(true, "401 dikenali")
}

exit(failures == 0 ? 0 : 1)
