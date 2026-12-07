import { defineMessages } from "../define";

export default defineMessages({
  id: {
    "inv.title": "Investasi", "inv.marketValue": "Nilai pasar investasi", "inv.cost": "Modal ditanam", "inv.unrealized": "Untung/rugi belum terealisasi",
    "inv.note": "Pembelian investasi dicatat sebagai transfer ke rekening Investasi, bukan pengeluaran. Untung/rugi belum terealisasi tidak masuk laporan pemasukan/pengeluaran; hanya memengaruhi kekayaan bersih.",
    "inv.how": "Cara mencatat: beli = transfer dari rekening kas ke rekening Investasi; jual = transfer balik ke rekening kas; dividen/bunga = pemasukan; biaya = pengeluaran. Nilai pasar di bawah diperbarui manual.",
    "inv.noAccount": "Belum ada rekening Investasi", "inv.noAccountDesc": "Buat rekening bertipe Investasi (mis. Bibit, Ajaib, emas), lalu catat posisi di sini.", "inv.goAccounts": "Buka Rekening",
    "inv.empty": "Belum ada posisi investasi", "inv.emptyDesc": "Catat aset di rekening Investasi Anda beserta nilai pasar terbarunya.", "inv.add": "Tambah posisi",
    "inv.formNew": "Posisi investasi baru", "inv.formEdit": "Ubah posisi", "inv.account": "Rekening investasi", "inv.name": "Nama aset", "inv.namePh": "mis. Reksa Dana Pasar Uang",
    "inv.assetType": "Jenis aset", "inv.symbol": "Kode (opsional)", "inv.units": "Jumlah unit (opsional)", "inv.costField": "Modal (total yang ditanam)", "inv.mvField": "Nilai pasar sekarang", "inv.date": "Tanggal nilai",
    "inv.nameReq": "Nama aset wajib diisi.", "inv.accReq": "Pilih rekening investasi.", "inv.saved": "Posisi tersimpan.", "inv.deleted": "Posisi dihapus.",
    "inv.delTitle": "Hapus posisi?", "inv.delMsg": "Saldo rekening investasi tidak berubah (diturunkan dari transaksi).", "inv.delete": "Hapus",
    "inv.valuedOn": "Nilai per {date}", "inv.inactive": "Nonaktif", "inv.deactivate": "Nonaktifkan", "inv.activate": "Aktifkan", "inv.accounts": "Rekening investasi", "inv.accBalance": "Modal bersih ditanam {amt}",
    "inv.type.stock": "Saham", "inv.type.mutual_fund": "Reksa dana", "inv.type.bond": "Obligasi / SBN", "inv.type.gold": "Emas", "inv.type.crypto": "Kripto", "inv.type.deposit": "Deposito", "inv.type.other": "Lainnya",
  },
  en: {
    "inv.title": "Investments", "inv.marketValue": "Investment market value", "inv.cost": "Cost invested", "inv.unrealized": "Unrealized gain/loss",
    "inv.note": "Buying an investment is recorded as a transfer to an Investment account, not an expense. Unrealized gain/loss isn't in income/expense reports; it only affects net worth.",
    "inv.how": "How to record: buy = transfer from a cash account to the Investment account; sell = transfer back to a cash account; dividend/interest = income; fees = expense. Market values below are updated manually.",
    "inv.noAccount": "No Investment account yet", "inv.noAccountDesc": "Create an account of type Investment (e.g. a broker, mutual-fund app, gold), then record holdings here.", "inv.goAccounts": "Open Accounts",
    "inv.empty": "No holdings yet", "inv.emptyDesc": "Record assets in your Investment account with their latest market value.", "inv.add": "Add holding",
    "inv.formNew": "New holding", "inv.formEdit": "Edit holding", "inv.account": "Investment account", "inv.name": "Asset name", "inv.namePh": "e.g. Money Market Fund",
    "inv.assetType": "Asset type", "inv.symbol": "Symbol (optional)", "inv.units": "Units (optional)", "inv.costField": "Cost (total invested)", "inv.mvField": "Current market value", "inv.date": "Valuation date",
    "inv.nameReq": "Asset name is required.", "inv.accReq": "Choose an investment account.", "inv.saved": "Holding saved.", "inv.deleted": "Holding deleted.",
    "inv.delTitle": "Delete holding?", "inv.delMsg": "The investment account balance doesn't change (it's derived from transactions).", "inv.delete": "Delete",
    "inv.valuedOn": "Valued {date}", "inv.inactive": "Inactive", "inv.deactivate": "Deactivate", "inv.activate": "Activate", "inv.accounts": "Investment accounts", "inv.accBalance": "Net capital invested {amt}",
    "inv.type.stock": "Stock", "inv.type.mutual_fund": "Mutual fund", "inv.type.bond": "Bond", "inv.type.gold": "Gold", "inv.type.crypto": "Crypto", "inv.type.deposit": "Time deposit", "inv.type.other": "Other",
  },
});
