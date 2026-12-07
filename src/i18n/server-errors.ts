import type { Locale } from "./config";

/**
 * Pesan galat dari server (HttpError, zod, `raise exception` SQL) ditulis dalam bahasa Indonesia di sumbernya.
 * Saat bahasa permintaan = en, teks diterjemahkan lewat tabel ini (kunci = teks Indonesia persis).
 * Tes `server-errors.test.ts` memindai seluruh literal di kode/SQL agar tidak ada yang terlewat.
 */
export const EXACT_EN: Record<string, string> = {
  // workspace (ruang keuangan)
  "Nama ruang wajib diisi.": "Space name is required.",
  "Nama ruang maksimal 60 karakter.": "Space name can be at most 60 characters.",
  "Ruang tidak ditemukan.": "Space not found.",
  "Maksimal 10 ruang yang Anda miliki.": "You can own at most 10 spaces.",
  "Hanya pemilik ruang yang dapat melakukan ini.": "Only the space owner can do this.",
  "Akun dengan email itu tidak ditemukan. Orangnya perlu mendaftar dulu.": "No account with that email was found. They need to sign up first.",
  "Akun itu sudah menjadi anggota atau sudah diundang ke ruang ini.": "That account is already a member or has already been invited to this space.",
  "Satu ruang maksimal 10 anggota.": "A space can have at most 10 members.",
  "Anggota tidak ditemukan.": "Member not found.",
  "Anda bukan anggota ruang ini.": "You are not a member of this space.",
  "Nama ruang yang diketik tidak sama.": "The typed space name doesn't match.",
  // pockets (migrasi 0010 + API)
  "Hanya pemilik data yang dapat melakukan ini.": "Only the data owner can do this.",
  "Anda hanya dapat melihat bagian ini. Minta pemilik data mengubah izin di Pengaturan > Akun gabungan.": "You can only view this section. Ask the data owner to change permissions in Settings > Joint account.",
  "Hanya pemilik data yang dapat mengatur izin.": "Only the data owner can manage permissions.",
  "Terlalu sering mencoba. Coba lagi sebentar.": "Too many attempts. Try again in a moment.",
  "Akun sudah tergabung di akun gabungan lain.": "The account is already part of another joint account.",
  "Akun Anda sudah tergabung atau punya undangan aktif. Putuskan dulu bila ingin mengganti.": "Your account is already joined or has an active invitation. Disconnect first to change it.",
  "Akun dengan email itu tidak ditemukan. Pasangan perlu mendaftar dulu.": "No account with that email was found. Your partner needs to register first.",
  "Akun itu sudah tergabung atau punya undangan lain.": "That account is already joined or has another invitation.",
  "Tidak ada undangan untuk Anda.": "There is no invitation for you.",
  "Tidak ada akun gabungan.": "There is no joint account.",
  "Tanggal tidak valid": "Invalid date",
  "Jadwal tidak ditemukan.": "Schedule not found.",
  "Pocket tidak boleh dipilih dua kali.": "A Pocket cannot be selected twice.",
  "Rekening kartu kredit tidak mendukung Pocket": "Credit card accounts do not support Pockets",
  "Rekening tidak ditemukan": "Account not found",
  "Pocket tidak ditemukan": "Pocket not found",
  "Pocket tidak ditemukan.": "Pocket not found.",
  "Pocket sudah diarsipkan": "The Pocket is already archived",
  "Saldo belum dialokasikan tidak cukup": "The unallocated balance is not enough",
  "Saldo Pocket tidak cukup": "The Pocket balance is not enough",
  "Pocket harus berada di rekening yang sama": "Pockets must be in the same account",
  "Pocket asal dan tujuan tidak boleh sama": "The source and destination Pockets must differ",
  "Pocket masih berisi saldo. Pindahkan atau lepaskan alokasinya dulu.": "The Pocket still has a balance. Move or release its allocation first.",
  "Metode alokasi hanya untuk pengeluaran": "Allocation methods apply to expenses only",
  "Metode alokasi tidak berlaku untuk kartu kredit": "Allocation methods do not apply to credit cards",
  "Metode alokasi tidak dikenal": "Unknown allocation method",
  "Pilih Pocket sumber.": "Choose a source Pocket.",
  "Pocket tidak sesuai dengan rekening transaksi": "The Pocket does not belong to the transaction's account",
  "Transaksi yang memakai Pocket tidak bisa dipindah ke rekening lain. Hapus lalu catat ulang.": "A transaction that used a Pocket cannot be moved to another account. Delete it and record it again.",
  "Pilih rekening kartu kredit yang valid": "Choose a valid credit card account",
  "Sumber dana tidak boleh kartu kredit": "The funding source cannot be a credit card",
  "Transaksi kartu kredit tidak valid": "Invalid credit card transaction",
  "Penyisihan melebihi nominal transaksi": "The set-aside exceeds the transaction amount",
  "Pocket tidak sesuai dengan rekening sumber": "The Pocket does not belong to the source account",
  "Penyisihan tidak ditemukan atau sudah diproses": "Set-aside not found or already processed",
  "Transfer tidak ditemukan": "Transfer not found",
  "Penyisihan tidak cocok dengan pembayaran ini": "The set-aside does not match this payment",
  "Total penyisihan melebihi nominal pembayaran": "The total set-aside exceeds the payment amount",
  "Nama Pocket wajib diisi": "Pocket name is required",
  "Nama Pocket sudah dipakai di rekening ini.": "This Pocket name is already used in this account.",
  // http.ts
  "Permintaan ditolak.": "Request rejected.",
  "Silakan masuk terlebih dahulu.": "Please sign in first.",
  "Body harus berupa JSON.": "The request body must be JSON.",
  "Data yang sama sudah tersimpan.": "The same data has already been saved.",
  "Data masih dipakai oleh data lain, atau referensinya tidak valid.": "The data is still used by other records, or its reference is invalid.",
  "Data tidak memenuhi aturan validasi.": "The data doesn't meet the validation rules.",
  "Format data tidak valid.": "Invalid data format.",
  "Tidak diizinkan.": "Not allowed.",
  "Terjadi kesalahan di server.": "A server error occurred.",
  // push
  "Notifikasi push belum dikonfigurasi di server.": "Push notifications aren't configured on the server.",
  "Belum ada perangkat yang mengaktifkan notifikasi.": "No device has notifications enabled yet.",
  // backup
  "Berkas cadangan dibuat oleh versi aplikasi yang lebih baru.": "The backup file was created by a newer version of the app.",
  "Cadangan terlalu besar.": "The backup is too large.",
  "Konfirmasi penggantian data diperlukan.": "Confirmation to replace data is required.",
  "Berkas kosong.": "The file is empty.",
  "Berkas terlalu besar untuk dipulihkan lewat aplikasi (maks. ±4 MB terkompresi).": "The file is too large to restore through the app (max. ~4 MB compressed).",
  "Berkas terkompresi tidak valid.": "The compressed file is invalid.",
  "Berkas bukan JSON yang valid.": "The file isn't valid JSON.",
  // entries
  "Pilih kategori.": "Select a category.",
  "Pilih rekening tujuan.": "Select a destination account.",
  "Isi nama orangnya.": "Enter the person's name.",
  // bills / subscriptions / savings / debts / accounts / categories
  "Cicilan terbayar melebihi total cicilan.": "Paid installments exceed the total.",
  "Tagihan sekali bayar tidak memakai cicilan.": "A one-time bill can't have installments.",
  "Tagihan tidak ditemukan.": "Bill not found.",
  "Tidak ada perubahan.": "No changes.",
  "Langganan tidak ditemukan.": "Subscription not found.",
  "Target tidak ditemukan.": "Goal not found.",
  "Aset tidak ditemukan.": "Asset not found.",
  "Nama aset wajib diisi": "Asset name is required.",
  "Posisi investasi hanya bisa dicatat pada rekening bertipe Investasi.": "Holdings can only be recorded on an Investment account.",
  "Rekening tidak ditemukan.": "Account not found.",
  "Kategori tidak ditemukan.": "Category not found.",
  "Data tidak ditemukan.": "Data not found.",
  "Nama kategori sudah dipakai.": "That category name is already in use.",
  "Nama rekening sudah dipakai.": "That account name is already in use.",
  "Rekening ini sudah dipakai oleh transaksi atau jadwal. Nonaktifkan saja agar riwayat tetap utuh.": "This account is used by transactions or schedules. Deactivate it instead to keep the history intact.",
  "Tidak bisa dibatalkan: penarikan setelahnya akan melebihi dana terkumpul.": "Can't be undone: later withdrawals would exceed the collected funds.",
  // transaksi, lampiran, impor
  "Transaksi tidak ditemukan atau tidak dapat diubah dari sini.": "Transaction not found or can't be edited from here.",
  "Parameter filter tidak valid.": "Invalid filter parameters.",
  "Parameter tidak valid.": "Invalid parameters.",
  "Format berkas tidak didukung (JPG, PNG, WebP, atau PDF).": "Unsupported file format (JPG, PNG, WebP, or PDF).",
  "Ukuran berkas maksimal 4 MB.": "File size is limited to 4 MB.",
  "Transaksi untuk lampiran ini tidak ditemukan.": "The transaction for this attachment wasn't found.",
  "Lampiran tidak ditemukan.": "Attachment not found.",
  "Riwayat impor tidak ditemukan.": "Import history not found.",
  "Format tidak didukung. Gunakan .xlsx atau .csv (simpan ulang berkas .xls sebagai .xlsx).": "Unsupported format. Use .xlsx or .csv (re-save .xls files as .xlsx).",
  "Berkas Excel tidak bisa dibaca atau rusak.": "The Excel file can't be read or is corrupted.",
  "Berkas tidak berisi data.": "The file contains no data.",
  "Tidak ada baris untuk diimpor.": "There are no rows to import.",
  "Maksimal 2.000 baris per impor.": "A maximum of 2,000 rows per import.",
  // laporan, ekspor, dasbor
  "Parameter ekspor tidak valid.": "Invalid export parameters.",
  "Parameter periode tidak valid.": "Invalid period parameters.",
  "Parameter bulan tidak valid.": "Invalid month parameter.",
  "Tanggal akhir harus setelah tanggal awal.": "The end date must be after the start date.",
  "Zona waktu tidak valid.": "Invalid time zone.",
  // auth
  "Terlalu banyak percobaan. Coba lagi nanti.": "Too many attempts. Please try again later.",
  "Email sudah terdaftar. Silakan masuk.": "That email is already registered. Please sign in.",
  "Terlalu banyak percobaan masuk. Coba lagi dalam 15 menit.": "Too many sign-in attempts. Try again in 15 minutes.",
  "Email atau kata sandi salah.": "Incorrect email or password.",
  "Terlalu banyak permintaan. Coba lagi dalam 1 jam.": "Too many requests. Try again in 1 hour.",
  "Tautan tidak valid atau sudah kedaluwarsa. Minta tautan baru.": "The link is invalid or has expired. Request a new one.",
  "Jika email terdaftar, tautan untuk mengatur ulang kata sandi telah dikirim.": "If the email is registered, a link to reset the password has been sent.",
  // AI
  "Asisten AI belum diaktifkan (GEMINI_API_KEY belum diisi). Analisis otomatis tetap tersedia.": "The AI assistant isn't enabled (GEMINI_API_KEY isn't set). The automatic analysis is still available.",
  "Terlalu banyak pertanyaan. Coba lagi sebentar.": "Too many questions. Try again shortly.",
  "Format kunci tidak valid.": "Invalid key format.",
  "Penyimpanan kunci di server belum diaktifkan.": "Server-side key storage is not enabled.",
  "Terlalu banyak permintaan. Coba lagi sebentar.": "Too many requests. Try again shortly.",
  "Asisten AI sedang tidak bisa dihubungi. Coba lagi nanti.": "The AI assistant can't be reached right now. Try again later.",
  // zod
  "Nama tagihan wajib diisi": "Bill name is required",
  "Nominal harus lebih dari 0": "Amount must be greater than 0",
  "Tanggal jatuh tempo tidak valid": "Invalid due date",
  "Tulis pertanyaan Anda.": "Write your question.",
  "Sebutkan id atau all.": "Provide an id or all.",
  "Nama wajib diisi": "Name is required",
  "Email tidak valid": "Invalid email",
  "Kata sandi minimal 8 karakter": "Password must be at least 8 characters",
  "Nama kategori wajib diisi": "Category name is required",
  "Warna tidak valid": "Invalid color",
  "Bulan tidak valid": "Invalid month",
  "Nominal anggaran harus lebih dari 0": "Budget amount must be greater than 0",
  "Nama orang wajib diisi": "Person's name is required",
  "Nama rekening wajib diisi": "Account name is required",
  "Nama target wajib diisi": "Goal name is required",
  "Target harus lebih dari 0": "Target must be greater than 0",
  "Nama langganan wajib diisi": "Subscription name is required",
  "Tanggal pembayaran tidak valid": "Invalid payment date",
  // SQL raise exception
  "Anggaran hanya bisa dibuat untuk kategori pengeluaran": "Budgets can only be created for expense categories",
  "Data utang/piutang tidak ditemukan": "Debt/loan record not found",
  "Hanya pembayaran langganan yang terakhir yang bisa dibatalkan.": "Only the latest subscription payment can be undone.",
  "Hanya pembayaran tagihan yang terakhir yang bisa dibatalkan.": "Only the latest bill payment can be undone.",
  "Jenis mutasi tidak valid": "Invalid movement type",
  "Kategori tidak sesuai dengan jenis transaksi": "The category doesn't match the transaction type",
  "Langganan ini nonaktif": "This subscription is inactive",
  "Langganan tidak ditemukan": "Subscription not found",
  "Nominal pembayaran harus lebih dari 0": "Payment amount must be greater than 0",
  "Nominal transfer harus lebih dari 0": "Transfer amount must be greater than 0",
  "Pilih rekening untuk membayar langganan": "Select an account to pay the subscription",
  "Pilih rekening untuk membayar tagihan": "Select an account to pay the bill",
  "Rekening asal dan tujuan tidak boleh sama": "The source and destination accounts can't be the same",
  "Tagihan ini sudah selesai / nonaktif": "This bill is already completed / inactive",
  "Tagihan tidak ditemukan": "Bill not found",
  "Target tabungan ini sudah diarsipkan": "This savings goal is already archived",
  "Target tabungan tidak ditemukan": "Savings goal not found",
  "Tidak terautentikasi": "Not authenticated",
  "Transaksi ini terhubung dengan utang/piutang. Kelola dari halaman Utang & Piutang.": "This transaction is linked to a debt/loan. Manage it from the Debts & Loans page.",
  "Transaksi tidak ditemukan": "Transaction not found",
};

/** Pesan bervariabel. Hasil `(m) => ...` diterjemahkan dari kecocokan regex pada teks Indonesia. */
export const PATTERNS_EN: [RegExp, (m: RegExpMatchArray) => string][] = [
  [/^Berkas cadangan tidak valid \((.*)\)\.$/s, (m) => `The backup file is invalid (${m[1]}).`],
  [/^Berkas cadangan tidak valid: ada baris (.+) tanpa id\.$/, (m) => `The backup file is invalid: a row in ${m[1]} has no id.`],
  [/^Berkas cadangan tidak valid: (.*)$/s, (m) => `The backup file is invalid: ${m[1] === "format salah" ? "wrong format" : m[1]}`],
  [/^Berkas cadangan tidak konsisten \((.*) merujuk data yang tidak ada\)\.$/, (m) => `The backup file is inconsistent (${m[1]} refers to data that doesn't exist).`],
  [/^Gagal memulihkan data ([^:]+): (.*)$/s, (m) => `Failed to restore ${m[1]} data: ${m[2] === "data tidak valid" ? "invalid data" : m[2]}`],
  [/^Tidak ada (utang|piutang) aktif atas nama (.*)\.$/s, (m) => `There is no active ${m[1] === "utang" ? "debt" : "loan"} under the name ${m[2]}.`],
  [/^Nominal melebihi sisa \((.*)\)\.$/, (m) => `Amount exceeds the remaining balance (${m[1]}).`],
  [/^Penarikan melebihi dana terkumpul \((.*)\)\.$/, (m) => `Withdrawal exceeds the collected funds (${m[1]}).`],
  [/^Saldo rekening tidak cukup untuk dialokasikan\. Tersedia (.*)\.$/, (m) => `Account balance isn't enough to allocate. Available: ${m[1]}.`],
  [/^(.*): tidak valid$/, (m) => `${m[1]}: invalid`],
];

/** Terjemahkan pesan server; teks yang tidak dikenal dikembalikan apa adanya. */
export function translateServerMessage(locale: Locale, message: string): string {
  if (locale === "id") return message;
  const exact = EXACT_EN[message];
  if (exact) return exact;
  for (const [re, fn] of PATTERNS_EN) {
    const m = message.match(re);
    if (m) return fn(m);
  }
  // pesan zod berformat "path: pesan"
  const colon = message.match(/^([\w.]+): (.*)$/s);
  if (colon && EXACT_EN[colon[2]]) return `${colon[1]}: ${EXACT_EN[colon[2]]}`;
  return message;
}
