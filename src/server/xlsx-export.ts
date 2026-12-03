import "server-only";
import ExcelJS from "exceljs";
import { safeCell, type ExportRow, type ReportData } from "./reports";

const RP = '"Rp" #,##0;[Red]-"Rp" #,##0';

function header(ws: ExcelJS.Worksheet, widths: number[]) {
  const row = ws.getRow(1);
  row.font = { bold: true, color: { argb: "FFFFFFFF" } };
  row.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF059669" } };
  row.alignment = { vertical: "middle" };
  widths.forEach((w, i) => { ws.getColumn(i + 1).width = w; });
  ws.views = [{ state: "frozen", ySplit: 1 }];
}

export async function buildWorkbook(report: ReportData, rows: ExportRow[], periodLabel: string): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Smart Finance Tracker";
  wb.created = new Date();

  // --- Ringkasan
  const s = wb.addWorksheet("Ringkasan");
  s.columns = [{ width: 34 }, { width: 22 }];
  s.addRow(["Laporan Keuangan"]).font = { bold: true, size: 14 };
  s.addRow(["Periode", periodLabel]);
  s.addRow([]);
  const t = report.totals;
  const lines: [string, number | string, boolean][] = [
    ["Total pemasukan", t.income, true], ["Total pengeluaran", t.expense, true], ["Selisih (pemasukan − pengeluaran)", t.net, true],
    ["Rasio sisa pemasukan", t.savings_rate === null ? "-" : `${t.savings_rate.toFixed(1)}%`, false],
    ["Rata-rata pengeluaran per hari", Math.round(t.avg_daily_expense), true], ["Jumlah transaksi (pemasukan+pengeluaran)", t.tx_count, false],
    ["Pemasukan periode sebelumnya", report.previous.income, true], ["Pengeluaran periode sebelumnya", report.previous.expense, true],
  ];
  for (const [label, val, money] of lines) { const r = s.addRow([label, val]); if (money) r.getCell(2).numFmt = RP; r.getCell(2).alignment = { horizontal: "right" }; }
  s.addRow([]);
  s.addRow(["Catatan: transfer antar rekening dan utang/piutang tidak dihitung sebagai pemasukan atau pengeluaran."]).font = { italic: true, color: { argb: "FF64748B" } };

  // --- Transaksi
  const w = wb.addWorksheet("Transaksi");
  w.addRow(["Tanggal", "Jam", "Jenis", "Rekening", "Kategori", "Keterangan", "Toko/Merchant", "Pemasukan", "Pengeluaran", "Jumlah (+/-)", "Metode", "Catatan", "Sumber"]);
  header(w, [12, 7, 22, 18, 20, 36, 22, 16, 16, 16, 12, 28, 12]);
  for (const r of rows) {
    const row = w.addRow([r.date, r.time, r.type, r.account, safeCell(r.category), safeCell(r.description), safeCell(r.merchant), r.income, r.expense, r.amount, r.method, safeCell(r.note), r.source]);
    for (const c of [8, 9, 10]) row.getCell(c).numFmt = RP;
  }
  w.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: 13 } };

  // --- Per kategori
  const c = wb.addWorksheet("Per Kategori");
  c.addRow(["Jenis", "Kategori", "Jumlah transaksi", "Total", "Persentase"]);
  header(c, [14, 28, 18, 18, 12]);
  for (const [label, list] of [["Pengeluaran", report.expense_by_category], ["Pemasukan", report.income_by_category]] as const) {
    for (const k of list) { const row = c.addRow([label, safeCell(k.name), k.count, k.total, k.pct / 100]); row.getCell(4).numFmt = RP; row.getCell(5).numFmt = "0.0%"; }
  }

  // --- Per rekening
  const a = wb.addWorksheet("Per Rekening");
  a.addRow(["Rekening", "Pemasukan", "Pengeluaran", "Transfer masuk", "Transfer keluar", "Saldo saat ini"]);
  header(a, [26, 16, 16, 16, 16, 18]);
  for (const k of report.by_account) { const row = a.addRow([safeCell(k.name), k.income, k.expense, k.transfer_in, k.transfer_out, k.balance]); for (let i = 2; i <= 6; i++) row.getCell(i).numFmt = RP; }

  return Buffer.from(await wb.xlsx.writeBuffer());
}
