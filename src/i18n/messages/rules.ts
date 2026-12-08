import { defineMessages } from "../define";

export default defineMessages({
  id: {
    "rl.title": "Aturan transaksi", "rl.desc": "Saran otomatis kategori, rekening, dan catatan untuk draf di Kotak masuk",
    "rl.intro": "Aturan hanya menyarankan isian pada draf; Anda tetap meninjau dan mengonfirmasi sebelum disimpan. Transaksi yang sudah tersimpan tidak pernah diubah.",
    "rl.add": "Tambah aturan", "rl.edit": "Ubah aturan", "rl.empty": "Belum ada aturan", "rl.emptyDesc": "Contoh: bila merchant mengandung \"Kopi\", sarankan kategori Makanan.",
    "rl.name": "Nama aturan", "rl.priority": "Prioritas (kecil = lebih dulu)", "rl.active": "Aktif",
    "rl.when": "Bila", "rl.then": "Maka sarankan",
    "rl.text": "Merchant/deskripsi mengandung", "rl.kind": "Jenis", "rl.kindAny": "Semua", "rl.min": "Nominal minimum", "rl.max": "Nominal maksimum",
    "rl.category": "Kategori", "rl.account": "Rekening", "rl.note": "Catatan (menggantikan deskripsi draf)", "rl.none": "(tidak diatur)",
    "rl.expense": "Pengeluaran", "rl.income": "Pemasukan",
    "rl.saved": "Aturan tersimpan.", "rl.deleted": "Aturan dihapus.", "rl.delTitle": "Hapus aturan?", "rl.delMsg": "Draf berikutnya tidak lagi mendapat saran dari aturan ini.",
    "rl.nameReq": "Nama aturan wajib diisi.",
    "rl.testTitle": "Coba aturan", "rl.testMerchant": "Contoh merchant", "rl.testAmount": "Contoh nominal", "rl.testRun": "Coba", "rl.testNone": "Tidak ada aturan yang cocok.", "rl.testHit": "Cocok: {names}",
    "rl.suggested": "Saran aturan: {names}",
  },
  en: {
    "rl.title": "Transaction rules", "rl.desc": "Automatic category, account, and note suggestions for Inbox drafts",
    "rl.intro": "Rules only suggest values on drafts; you still review and confirm before anything is saved. Saved transactions are never changed.",
    "rl.add": "Add rule", "rl.edit": "Edit rule", "rl.empty": "No rules yet", "rl.emptyDesc": "Example: if the merchant contains \"Kopi\", suggest the Food category.",
    "rl.name": "Rule name", "rl.priority": "Priority (lower = first)", "rl.active": "Active",
    "rl.when": "When", "rl.then": "Then suggest",
    "rl.text": "Merchant/description contains", "rl.kind": "Type", "rl.kindAny": "Any", "rl.min": "Minimum amount", "rl.max": "Maximum amount",
    "rl.category": "Category", "rl.account": "Account", "rl.note": "Note (replaces the draft description)", "rl.none": "(not set)",
    "rl.expense": "Expense", "rl.income": "Income",
    "rl.saved": "Rule saved.", "rl.deleted": "Rule deleted.", "rl.delTitle": "Delete rule?", "rl.delMsg": "Future drafts will no longer get suggestions from this rule.",
    "rl.nameReq": "Rule name is required.",
    "rl.testTitle": "Try the rules", "rl.testMerchant": "Sample merchant", "rl.testAmount": "Sample amount", "rl.testRun": "Try", "rl.testNone": "No rule matches.", "rl.testHit": "Matches: {names}",
    "rl.suggested": "Rule suggestion: {names}",
  },
});
