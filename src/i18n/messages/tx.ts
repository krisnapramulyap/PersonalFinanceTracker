import { defineMessages } from "../define";

export default defineMessages({
  id: {
    "tx.title": "Transaksi", "tx.searchPh": "Cari keterangan, toko, catatan…", "tx.searchAria": "Cari transaksi", "tx.filters": "Filter transaksi",
    "tx.f.debt": "Utang", "tx.from": "Dari tanggal", "tx.to": "Sampai tanggal",
    "tx.filterAccount": "Filter rekening", "tx.allAccounts": "Semua rekening", "tx.filterCategory": "Filter kategori", "tx.allCategories": "Semua kategori",
    "tx.in": "masuk", "tx.out": "keluar", "tx.noMatch": "Tidak ada transaksi yang cocok", "tx.noMatchDesc": "Coba ubah filter atau kata pencarian.",
    "tx.empty": "Belum ada transaksi", "tx.emptyDesc": "Catat transaksi pertama Anda.", "tx.record": "Catat transaksi", "tx.count": "{n} transaksi",
    "tx.col.date": "Tanggal", "tx.col.desc": "Keterangan", "tx.col.cat": "Kategori", "tx.col.acct": "Rekening", "tx.col.amount": "Jumlah",
    "tx.more": "Muat lebih banyak ({n} lagi)",
    "txd.title": "Detail transaksi", "txd.time": "Waktu", "txd.merchant": "Toko / pihak", "txd.method": "Metode bayar", "txd.source": "Dicatat via",
    "rf.title": "Refund", "rf.add": "Catat refund", "rf.amount": "Nominal refund (maks {max})", "rf.save": "Simpan refund", "rf.saved": "Refund dicatat.", "rf.invalid": "Isi nominal refund yang valid.", "rf.kind": "Refund", "rf.note": "Uang kembali ke rekening dan mengurangi pengeluaran kategori ini. Tidak dihitung sebagai pemasukan.", "rf.isRefundNote": "Ini refund atas pengeluaran sebelumnya. Untuk mengubah, hapus lalu catat ulang.",
    "txd.items": "Rincian barang", "txd.attach": "Lampiran", "txd.debtNote": "Transaksi ini terhubung dengan utang/piutang. Ubah atau hapus dari halaman Utang & Piutang.",
    "txd.transferNote": "Menghapus transfer akan menghapus kedua sisinya (dan biaya admin) sekaligus.",
    "txd.deletedTransfer": "Transfer dihapus (kedua rekening dikembalikan).", "txd.deleted": "Transaksi dihapus.",
    "txd.deleteTitle": "Hapus transaksi?", "txd.deleteMsg": "Saldo rekening akan dihitung ulang otomatis. Tindakan ini tidak dapat dibatalkan.",
  },
  en: {
    "tx.title": "Transactions", "tx.searchPh": "Search description, merchant, note…", "tx.searchAria": "Search transactions", "tx.filters": "Transaction filters",
    "tx.f.debt": "Debts", "tx.from": "From date", "tx.to": "To date",
    "tx.filterAccount": "Filter by account", "tx.allAccounts": "All accounts", "tx.filterCategory": "Filter by category", "tx.allCategories": "All categories",
    "tx.in": "in", "tx.out": "out", "tx.noMatch": "No matching transactions", "tx.noMatchDesc": "Try changing the filters or search term.",
    "tx.empty": "No transactions yet", "tx.emptyDesc": "Record your first transaction.", "tx.record": "Record transaction", "tx.count": "{n} transaction(s)",
    "tx.col.date": "Date", "tx.col.desc": "Description", "tx.col.cat": "Category", "tx.col.acct": "Account", "tx.col.amount": "Amount",
    "tx.more": "Load more ({n} left)",
    "txd.title": "Transaction details", "txd.time": "Time", "txd.merchant": "Merchant / party", "txd.method": "Payment method", "txd.source": "Recorded via",
    "rf.title": "Refunds", "rf.add": "Record a refund", "rf.amount": "Refund amount (max {max})", "rf.save": "Save refund", "rf.saved": "Refund recorded.", "rf.invalid": "Enter a valid refund amount.", "rf.kind": "Refund", "rf.note": "The money goes back to the account and reduces this category's spending. It is not counted as income.", "rf.isRefundNote": "This is a refund of an earlier expense. To change it, delete it and record it again.",
    "txd.items": "Items", "txd.attach": "Attachments", "txd.debtNote": "This transaction is linked to a debt/loan. Edit or delete it from the Debts & Loans page.",
    "txd.transferNote": "Deleting a transfer removes both sides (and the admin fee) at once.",
    "txd.deletedTransfer": "Transfer deleted (both accounts restored).", "txd.deleted": "Transaction deleted.",
    "txd.deleteTitle": "Delete transaction?", "txd.deleteMsg": "Account balances will be recalculated automatically. This can't be undone.",
  },
});
