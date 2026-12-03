import { defineMessages } from "../define";

/** Ekspor CSV / Excel / PDF. */
export default defineMessages({
  id: {
    "ex.h.date": "Tanggal", "ex.h.time": "Jam", "ex.h.type": "Jenis", "ex.h.account": "Rekening", "ex.h.category": "Kategori", "ex.h.desc": "Keterangan", "ex.h.merchant": "Toko/Merchant",
    "ex.h.income": "Pemasukan", "ex.h.expense": "Pengeluaran", "ex.h.amount": "Jumlah (+/-)", "ex.h.method": "Metode", "ex.h.note": "Catatan", "ex.h.source": "Sumber",
    "ex.sheetSummary": "Ringkasan", "ex.sheetTx": "Transaksi", "ex.sheetCat": "Per Kategori", "ex.sheetAcc": "Per Rekening",
    "ex.title": "Laporan Keuangan", "ex.period": "Periode", "ex.totalInc": "Total pemasukan", "ex.totalExp": "Total pengeluaran", "ex.net": "Selisih (pemasukan − pengeluaran)",
    "ex.rate": "Rasio sisa pemasukan", "ex.avgDaily": "Rata-rata pengeluaran per hari", "ex.txCount": "Jumlah transaksi (pemasukan+pengeluaran)", "ex.prevInc": "Pemasukan periode sebelumnya", "ex.prevExp": "Pengeluaran periode sebelumnya",
    "ex.note": "Catatan: transfer antar rekening dan utang/piutang tidak dihitung sebagai pemasukan atau pengeluaran.",
    "ex.c.count": "Jumlah transaksi", "ex.c.total": "Total", "ex.c.pct": "Persentase", "ex.a.trIn": "Transfer masuk", "ex.a.trOut": "Transfer keluar", "ex.a.balance": "Saldo saat ini",
    "ex.pdf.summary": "Ringkasan", "ex.pdf.periodLine": "Periode: {p}", "ex.pdf.net": "Selisih", "ex.pdf.txCount": "Jumlah transaksi", "ex.pdf.expByCat": "Pengeluaran per kategori", "ex.pdf.incByCat": "Pemasukan per kategori",
    "ex.pdf.tx": "Transaksi", "ex.pdf.list": "Daftar transaksi", "ex.pdf.truncated": "Daftar dibatasi 1.000 transaksi pertama. Gunakan ekspor Excel/CSV untuk data lengkap.", "ex.pdf.page": "Smart Finance Tracker · halaman {i}/{n}",
    "ex.pdf.file": "laporan_{d}.pdf", "ex.file": "keuangan",
    "ex.period.range": "{a} s/d {b}",
  },
  en: {
    "ex.h.date": "Date", "ex.h.time": "Time", "ex.h.type": "Type", "ex.h.account": "Account", "ex.h.category": "Category", "ex.h.desc": "Description", "ex.h.merchant": "Merchant",
    "ex.h.income": "Income", "ex.h.expense": "Expense", "ex.h.amount": "Amount (+/-)", "ex.h.method": "Method", "ex.h.note": "Note", "ex.h.source": "Source",
    "ex.sheetSummary": "Summary", "ex.sheetTx": "Transactions", "ex.sheetCat": "By Category", "ex.sheetAcc": "By Account",
    "ex.title": "Financial Report", "ex.period": "Period", "ex.totalInc": "Total income", "ex.totalExp": "Total expenses", "ex.net": "Difference (income − expenses)",
    "ex.rate": "Share of income left over", "ex.avgDaily": "Average daily spending", "ex.txCount": "Number of transactions (income+expense)", "ex.prevInc": "Income, previous period", "ex.prevExp": "Expenses, previous period",
    "ex.note": "Note: transfers between accounts and debts/loans aren't counted as income or expenses.",
    "ex.c.count": "Transactions", "ex.c.total": "Total", "ex.c.pct": "Percentage", "ex.a.trIn": "Transfers in", "ex.a.trOut": "Transfers out", "ex.a.balance": "Current balance",
    "ex.pdf.summary": "Summary", "ex.pdf.periodLine": "Period: {p}", "ex.pdf.net": "Difference", "ex.pdf.txCount": "Number of transactions", "ex.pdf.expByCat": "Expenses by category", "ex.pdf.incByCat": "Income by category",
    "ex.pdf.tx": "Transactions", "ex.pdf.list": "Transaction list", "ex.pdf.truncated": "The list is limited to the first 1,000 transactions. Use the Excel/CSV export for complete data.", "ex.pdf.page": "Smart Finance Tracker · page {i}/{n}",
    "ex.pdf.file": "report_{d}.pdf", "ex.file": "finance",
    "ex.period.range": "{a} to {b}",
  },
});
