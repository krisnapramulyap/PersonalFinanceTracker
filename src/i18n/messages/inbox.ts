import { defineMessages } from "../define";

export default defineMessages({
  id: {
    "nav.inbox": "Kotak masuk", "src.email": "Email bank",
    "inbox.title": "Kotak masuk transaksi", "inbox.desc": "Tempel email/notifikasi bank atau dompet digital. Aplikasi menyiapkan draf; transaksi baru tersimpan setelah Anda mengonfirmasi.",
    "inbox.paste": "Tempel isi email atau notifikasi", "inbox.pasteHint": "Salin teks dari email bank (mis. notifikasi pembayaran atau transfer). Nomor kartu/rekening panjang disamarkan pada cuplikan yang disimpan.",
    "inbox.add": "Buat draf", "inbox.empty": "Belum ada draf. Tempel email notifikasi bank di atas.", "inbox.pendingN": "{n} draf menunggu konfirmasi",
    "inbox.review": "Tinjau & simpan", "inbox.dismiss": "Abaikan", "inbox.accepted": "Tersimpan", "inbox.duplicate": "Draf yang sama sudah ada di kotak masuk.", "inbox.created": "Draf dibuat. Tinjau sebelum disimpan.",
    "inbox.uncertain": "Arah transaksi tidak pasti — periksa jenis (pengeluaran/pemasukan) sebelum menyimpan.", "inbox.noAmount": "Tidak menemukan nominal transaksi pada teks ini.",
    "inbox.dismissed": "Draf diabaikan.", "inbox.expense": "Pengeluaran", "inbox.income": "Pemasukan", "inbox.connect": "Atau tempel teks secara manual.",
    "inbox.heading": "Dari email bank",
    "gm.title": "Sambungkan Gmail", "gm.desc": "Baca-saja: aplikasi hanya membaca email notifikasi bank 14 hari terakhir untuk dijadikan draf. Tidak bisa mengirim/menghapus email. Anda tetap mengonfirmasi setiap transaksi.",
    "gm.connect": "Hubungkan Gmail", "gm.sync": "Sinkronkan sekarang", "gm.disconnect": "Putuskan", "gm.connected": "Tersambung: {email}", "gm.last": "Terakhir: {when}",
    "gm.reauth": "Izin perlu dihubungkan ulang.", "gm.reconnect": "Hubungkan ulang", "gm.unavailable": "Sambungan Gmail belum diaktifkan oleh pengelola aplikasi.",
    "gm.ok": "Gmail tersambung.", "gm.denied": "Izin Gmail tidak diberikan.", "gm.failed": "Gagal menyambungkan Gmail.", "gm.off": "Sambungan Gmail belum aktif.",
    "gm.synced": "{n} draf baru dari {m} email.", "gm.disconnected": "Gmail diputuskan dan izin dicabut.", "gm.confirmDisc": "Putuskan Gmail? Draf yang sudah ada tetap tersimpan.",
  },
  en: {
    "nav.inbox": "Inbox", "src.email": "Bank email",
    "inbox.title": "Transaction inbox", "inbox.desc": "Paste a bank or e-wallet email/notification. The app prepares a draft; a transaction is only saved after you confirm it.",
    "inbox.paste": "Paste the email or notification text", "inbox.pasteHint": "Copy the text of a bank email (e.g. a payment or transfer notice). Long card/account numbers are masked in the stored excerpt.",
    "inbox.add": "Create draft", "inbox.empty": "No drafts yet. Paste a bank notification email above.", "inbox.pendingN": "{n} drafts waiting for confirmation",
    "inbox.review": "Review & save", "inbox.dismiss": "Dismiss", "inbox.accepted": "Saved", "inbox.duplicate": "This draft is already in the inbox.", "inbox.created": "Draft created. Review it before saving.",
    "inbox.uncertain": "The direction is unclear — check the type (expense/income) before saving.", "inbox.noAmount": "No transaction amount was found in this text.",
    "inbox.dismissed": "Draft dismissed.", "inbox.expense": "Expense", "inbox.income": "Income", "inbox.connect": "Or paste the text manually.",
    "inbox.heading": "From bank email",
    "gm.title": "Connect Gmail", "gm.desc": "Read-only: the app only reads bank notification emails from the last 14 days to turn them into drafts. It can't send or delete email. You still confirm every transaction.",
    "gm.connect": "Connect Gmail", "gm.sync": "Sync now", "gm.disconnect": "Disconnect", "gm.connected": "Connected: {email}", "gm.last": "Last: {when}",
    "gm.reauth": "Access needs to be reconnected.", "gm.reconnect": "Reconnect", "gm.unavailable": "Gmail connection hasn't been enabled by the app administrator.",
    "gm.ok": "Gmail connected.", "gm.denied": "Gmail access wasn't granted.", "gm.failed": "Couldn't connect Gmail.", "gm.off": "Gmail connection isn't active.",
    "gm.synced": "{n} new drafts from {m} emails.", "gm.disconnected": "Gmail disconnected and access revoked.", "gm.confirmDisc": "Disconnect Gmail? Existing drafts are kept.",
  },
});
