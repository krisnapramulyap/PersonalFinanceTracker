import { defineMessages } from "../define";

/** Label domain yang dipakai di banyak layar: jenis transaksi, metode bayar, sumber, jenis tagihan, frekuensi, periode, jenis rekening, jatuh tempo. */
export default defineMessages({
  id: {
    "kind.income": "Pemasukan", "kind.expense": "Pengeluaran", "kind.transfer_in": "Transfer masuk", "kind.transfer_out": "Transfer keluar",
    "kind.debt_in": "Terima pinjaman", "kind.debt_out": "Beri pinjaman", "kind.debt_repay": "Bayar utang", "kind.debt_collect": "Terima pelunasan",
    "pay.cash": "Tunai", "pay.debit": "Kartu debit", "pay.credit": "Kartu kredit", "pay.transfer": "Transfer bank", "pay.qris": "QRIS", "pay.ewallet": "E-wallet", "pay.other": "Lainnya",
    "src.manual": "Manual", "src.voice": "Suara", "src.ocr": "Foto struk", "src.import": "Import mutasi", "src.recurring": "Berulang", "src.system": "Sistem",
    "bill.vehicle_loan": "Cicilan kendaraan", "bill.mortgage": "Cicilan rumah / KPR", "bill.credit_card": "Kartu kredit", "bill.electricity": "Listrik",
    "bill.water": "Air", "bill.internet": "Internet", "bill.phone": "Pulsa / telepon", "bill.other": "Lainnya",
    "freq.once": "Sekali bayar", "freq.weekly": "Mingguan", "freq.monthly": "Bulanan", "freq.yearly": "Tahunan",
    "freq.weekly.lc": "minggu", "freq.monthly.lc": "bulan", "freq.yearly.lc": "tahun",
    "period.today": "Hari ini", "period.week": "Minggu ini", "period.month": "Bulan ini", "period.payday": "Periode gajian", "period.year": "Tahun ini", "period.custom": "Pilih tanggal",
    "period.all": "Semua waktu", "period.selected": "periode terpilih",
    "acctype.cash": "Uang tunai", "acctype.bank": "Rekening bank", "acctype.ewallet": "E-wallet", "acctype.savings": "Tabungan", "acctype.credit": "Kartu kredit", "acctype.investment": "Investasi", "acctype.other": "Lainnya",
    "due.late": "Terlambat {n} hari", "due.today": "Jatuh tempo hari ini", "due.tomorrow": "Besok", "due.in": "{n} hari lagi",
    "draft.expense": "Pengeluaran", "draft.income": "Pemasukan", "draft.transfer": "Transfer antar rekening",
    "draft.debt_payable": "Pinjam uang (utang)", "draft.debt_receivable": "Pinjamkan uang (piutang)",
    "draft.debt_repay": "Bayar utang", "draft.debt_collect": "Terima pelunasan piutang",
  },
  en: {
    "kind.income": "Income", "kind.expense": "Expense", "kind.transfer_in": "Transfer in", "kind.transfer_out": "Transfer out",
    "kind.debt_in": "Loan received", "kind.debt_out": "Loan given", "kind.debt_repay": "Debt payment", "kind.debt_collect": "Repayment received",
    "pay.cash": "Cash", "pay.debit": "Debit card", "pay.credit": "Credit card", "pay.transfer": "Bank transfer", "pay.qris": "QRIS", "pay.ewallet": "E-wallet", "pay.other": "Other",
    "src.manual": "Manual", "src.voice": "Voice", "src.ocr": "Receipt photo", "src.import": "Statement import", "src.recurring": "Recurring", "src.system": "System",
    "bill.vehicle_loan": "Vehicle installment", "bill.mortgage": "Home loan / mortgage", "bill.credit_card": "Credit card", "bill.electricity": "Electricity",
    "bill.water": "Water", "bill.internet": "Internet", "bill.phone": "Phone / credit", "bill.other": "Other",
    "freq.once": "One-time", "freq.weekly": "Weekly", "freq.monthly": "Monthly", "freq.yearly": "Yearly",
    "freq.weekly.lc": "week", "freq.monthly.lc": "month", "freq.yearly.lc": "year",
    "period.today": "Today", "period.week": "This week", "period.month": "This month", "period.payday": "Payday period", "period.year": "This year", "period.custom": "Pick dates",
    "period.all": "All time", "period.selected": "selected period",
    "acctype.cash": "Cash", "acctype.bank": "Bank account", "acctype.ewallet": "E-wallet", "acctype.savings": "Savings", "acctype.credit": "Credit card", "acctype.investment": "Investment", "acctype.other": "Other",
    "due.late": "{n} day(s) overdue", "due.today": "Due today", "due.tomorrow": "Tomorrow", "due.in": "in {n} days",
    "draft.expense": "Expense", "draft.income": "Income", "draft.transfer": "Transfer between accounts",
    "draft.debt_payable": "Borrow money (debt)", "draft.debt_receivable": "Lend money (loan)",
    "draft.debt_repay": "Pay a debt", "draft.debt_collect": "Receive repayment",
  },
});
