import { defineMessages } from "../define";

export default defineMessages({
  id: {
    "nav.cards": "Kartu Kredit", "cards.title": "Kartu kredit", "cards.desc": "Pemakaian limit, sisa limit, dan jatuh tempo semua kartu Anda. Hanya informasi; saldo tetap dari transaksi.", "cards.empty": "Belum ada kartu kredit.", "cards.emptyHint": "Tambahkan rekening bertipe Kartu Kredit, lalu isi limit dan tanggal tagihan di halaman detailnya.", "cards.toAccounts": "Ke halaman Rekening", "cards.totalUsed": "Total terpakai", "cards.totalLimit": "Total limit", "cards.nextDue": "Jatuh tempo terdekat: {name} · {date}", "cards.noLimit": "Limit belum diisi.", "cards.noDetail": "Data kartu belum diisi (buka detail untuk mengisi).",
    "card.st.title": "Riwayat tagihan", "card.st.open": "berjalan", "card.st.purchases": "Pembelian {amt}", "card.st.payments": "Pembayaran {amt}", "card.st.due": "jatuh tempo {date}",
    "card.st.settled": "Lunas setelah tagihan dicetak", "card.st.unsettled": "Dibayar {amt} sejak tagihan dicetak (belum menutup tagihan)",
    "card.st.note": "Diturunkan dari transaksi kartu: tagihan = utang di akhir siklus. Hanya informasi; tidak mengubah saldo atau laporan.",
    "card.title": "Data kartu kredit", "card.setup": "Isi data", "card.empty": "Isi limit dan tanggal tagihan/jatuh tempo untuk melihat pemakaian limit dan pengingat.", "card.note": "Hanya informasi; limit tidak mengubah saldo, pengeluaran, atau kekayaan bersih.",
    "card.used": "Terpakai {amt}", "card.available": "Sisa limit {amt}", "card.util": "{pct}% dari limit {limit}", "card.nextStatement": "Tagihan berikutnya", "card.nextDue": "Jatuh tempo berikutnya", "card.inDays": "{n} hari lagi",
    "card.status": "Status", "card.st.active": "Aktif", "card.st.blocked": "Diblokir", "card.st.closed": "Ditutup", "card.fee": "Iuran tahunan", "card.interest": "Bunga per bulan", "card.interestF": "Bunga per bulan % (opsional)",
    "card.formTitle": "Data kartu kredit", "card.limit": "Limit kartu", "card.limitHint": "Kosongkan bila tidak ingin menghitung pemakaian limit.", "card.statementDay": "Tanggal cetak tagihan", "card.dueDay": "Tanggal jatuh tempo",
    "card.dayInvalid": "Tanggal harus 1–31.", "card.rateInvalid": "Bunga harus 0–100.", "card.saved": "Data kartu tersimpan.",
  },
  en: {
    "nav.cards": "Credit Cards", "cards.title": "Credit cards", "cards.desc": "Limit usage, available limit and due dates for all your cards. Informational only; balances still come from transactions.", "cards.empty": "No credit cards yet.", "cards.emptyHint": "Add an account of type Credit Card, then fill in its limit and statement date on its detail page.", "cards.toAccounts": "Go to Accounts", "cards.totalUsed": "Total used", "cards.totalLimit": "Total limit", "cards.nextDue": "Next due: {name} · {date}", "cards.noLimit": "Limit not set.", "cards.noDetail": "Card details not filled in (open the detail page to set them).",
    "card.st.title": "Statement history", "card.st.open": "current", "card.st.purchases": "Purchases {amt}", "card.st.payments": "Payments {amt}", "card.st.due": "due {date}",
    "card.st.settled": "Paid off after the statement", "card.st.unsettled": "{amt} paid since the statement (does not cover it yet)",
    "card.st.note": "Derived from card transactions: statement = amount owed at cycle end. Informational only; it does not change balances or reports.",
    "card.title": "Credit card details", "card.setup": "Set up", "card.empty": "Enter the limit and statement/due dates to see limit usage and reminders.", "card.note": "Informational only; the limit doesn't change balances, spending, or net worth.",
    "card.used": "Used {amt}", "card.available": "Available {amt}", "card.util": "{pct}% of {limit} limit", "card.nextStatement": "Next statement", "card.nextDue": "Next due date", "card.inDays": "in {n} days",
    "card.status": "Status", "card.st.active": "Active", "card.st.blocked": "Blocked", "card.st.closed": "Closed", "card.fee": "Annual fee", "card.interest": "Monthly interest", "card.interestF": "Monthly interest % (optional)",
    "card.formTitle": "Credit card details", "card.limit": "Card limit", "card.limitHint": "Leave empty if you don't want limit usage calculated.", "card.statementDay": "Statement day", "card.dueDay": "Due day",
    "card.dayInvalid": "Day must be 1–31.", "card.rateInvalid": "Interest must be 0–100.", "card.saved": "Card details saved.",
  },
});
