import "server-only";
import ExcelJS from "exceljs";
import type { Locale } from "@/i18n/config";
import { makeT } from "@/i18n/translate";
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

export async function buildWorkbook(report: ReportData, rows: ExportRow[], periodLabel: string, locale: Locale = "id"): Promise<Buffer> {
  const tt = makeT(locale);
  const wb = new ExcelJS.Workbook();
  wb.creator = "Smart Finance Tracker";
  wb.created = new Date();

  // --- Ringkasan
  const s = wb.addWorksheet(tt("ex.sheetSummary"));
  s.columns = [{ width: 34 }, { width: 22 }];
  s.addRow([tt("ex.title")]).font = { bold: true, size: 14 };
  s.addRow([tt("ex.period"), periodLabel]);
  s.addRow([]);
  const t = report.totals;
  const lines: [string, number | string, boolean][] = [
    [tt("ex.totalInc"), t.income, true], [tt("ex.totalExp"), t.expense, true], [tt("ex.net"), t.net, true],
    [tt("ex.rate"), t.savings_rate === null ? "-" : `${t.savings_rate.toFixed(1)}%`, false],
    [tt("ex.avgDaily"), Math.round(t.avg_daily_expense), true], [tt("ex.txCount"), t.tx_count, false],
    [tt("ex.prevInc"), report.previous.income, true], [tt("ex.prevExp"), report.previous.expense, true],
  ];
  for (const [label, val, money] of lines) { const r = s.addRow([label, val]); if (money) r.getCell(2).numFmt = RP; r.getCell(2).alignment = { horizontal: "right" }; }
  s.addRow([]);
  s.addRow([tt("ex.note")]).font = { italic: true, color: { argb: "FF64748B" } };

  // --- Transaksi
  const w = wb.addWorksheet(tt("ex.sheetTx"));
  w.addRow((["ex.h.date", "ex.h.time", "ex.h.type", "ex.h.account", "ex.h.category", "ex.h.desc", "ex.h.merchant", "ex.h.income", "ex.h.expense", "ex.h.amount", "ex.h.method", "ex.h.note", "ex.h.source"] as const).map((k) => tt(k)));
  header(w, [12, 7, 22, 18, 20, 36, 22, 16, 16, 16, 12, 28, 12]);
  for (const r of rows) {
    const row = w.addRow([r.date, r.time, r.type, r.account, safeCell(r.category), safeCell(r.description), safeCell(r.merchant), r.income, r.expense, r.amount, r.method, safeCell(r.note), r.source]);
    for (const c of [8, 9, 10]) row.getCell(c).numFmt = RP;
  }
  w.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: 13 } };

  // --- Per kategori
  const c = wb.addWorksheet(tt("ex.sheetCat"));
  c.addRow([tt("ex.h.type"), tt("ex.h.category"), tt("ex.c.count"), tt("ex.c.total"), tt("ex.c.pct")]);
  header(c, [14, 28, 18, 18, 12]);
  for (const [label, list] of [[tt("ex.h.expense"), report.expense_by_category], [tt("ex.h.income"), report.income_by_category]] as const) {
    for (const k of list) { const row = c.addRow([label, safeCell(k.name), k.count, k.total, k.pct / 100]); row.getCell(4).numFmt = RP; row.getCell(5).numFmt = "0.0%"; }
  }

  // --- Per rekening
  const a = wb.addWorksheet(tt("ex.sheetAcc"));
  a.addRow([tt("ex.h.account"), tt("ex.h.income"), tt("ex.h.expense"), tt("ex.a.trIn"), tt("ex.a.trOut"), tt("ex.a.balance")]);
  header(a, [26, 16, 16, 16, 16, 18]);
  for (const k of report.by_account) { const row = a.addRow([safeCell(k.name), k.income, k.expense, k.transfer_in, k.transfer_out, k.balance]); for (let i = 2; i <= 6; i++) row.getCell(i).numFmt = RP; }

  return Buffer.from(await wb.xlsx.writeBuffer());
}
