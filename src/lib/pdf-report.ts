"use client";
import type { ReportData, ExportRow } from "@/server/reports";
import type { Locale } from "@/i18n/config";
import { makeT } from "@/i18n/translate";
import { formatRupiahRaw } from "@/lib/format";

const rp = (n: number, locale: Locale = "id") => formatRupiahRaw(n, locale).replace(/ /g, " ").replace(/−/g, "-");

/** Membuat PDF laporan di browser (data tidak dikirim ke pihak ketiga). jsPDF dimuat hanya saat dibutuhkan. */
export async function downloadReportPdf(report: ReportData, rows: ExportRow[], periodLabel: string, filename: string, truncated: boolean, locale: Locale = "id") {
  const t = makeT(locale);
  const money = (n: number) => rp(n, locale);
  const [{ jsPDF }, autoTable] = await Promise.all([import("jspdf"), import("jspdf-autotable").then((m) => m.default)]);
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const margin = 40;
  let y = 48;

  doc.setFont("helvetica", "bold").setFontSize(18).text(t("ex.title"), margin, y);
  y += 20;
  doc.setFont("helvetica", "normal").setFontSize(10).setTextColor(100).text(t("ex.pdf.periodLine", { p: periodLabel }), margin, y);
  doc.setTextColor(0);
  y += 16;

  const tot = report.totals;
  autoTable(doc, {
    startY: y, margin: { left: margin, right: margin }, theme: "grid", styles: { fontSize: 9 }, headStyles: { fillColor: [5, 150, 105] },
    head: [[t("ex.pdf.summary"), ""]],
    body: [
      [t("ex.totalInc"), money(tot.income)], [t("ex.totalExp"), money(tot.expense)], [t("ex.pdf.net"), money(tot.net)],
      [t("ex.rate"), tot.savings_rate === null ? "-" : `${tot.savings_rate.toFixed(1)}%`],
      [t("ex.avgDaily"), money(Math.round(tot.avg_daily_expense))], [t("ex.pdf.txCount"), String(tot.tx_count)],
    ],
    columnStyles: { 1: { halign: "right" } },
  });

  const afterY = () => (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 16;

  if (report.expense_by_category.length) {
    autoTable(doc, {
      startY: afterY(), margin: { left: margin, right: margin }, styles: { fontSize: 9 }, headStyles: { fillColor: [5, 150, 105] },
      head: [[t("ex.pdf.expByCat"), t("ex.pdf.tx"), t("ex.c.total"), "%"]],
      body: report.expense_by_category.map((c) => [c.name, String(c.count), money(c.total), `${c.pct.toFixed(1)}%`]),
      columnStyles: { 1: { halign: "right" }, 2: { halign: "right" }, 3: { halign: "right" } },
    });
  }
  if (report.income_by_category.length) {
    autoTable(doc, {
      startY: afterY(), margin: { left: margin, right: margin }, styles: { fontSize: 9 }, headStyles: { fillColor: [5, 150, 105] },
      head: [[t("ex.pdf.incByCat"), t("ex.pdf.tx"), t("ex.c.total"), "%"]],
      body: report.income_by_category.map((c) => [c.name, String(c.count), money(c.total), `${c.pct.toFixed(1)}%`]),
      columnStyles: { 1: { halign: "right" }, 2: { halign: "right" }, 3: { halign: "right" } },
    });
  }
  if (report.by_account.length) {
    autoTable(doc, {
      startY: afterY(), margin: { left: margin, right: margin }, styles: { fontSize: 9 }, headStyles: { fillColor: [5, 150, 105] },
      head: [[t("ex.h.account"), t("ex.h.income"), t("ex.h.expense"), t("ex.a.balance")]],
      body: report.by_account.map((a) => [a.name, money(a.income), money(a.expense), money(a.balance)]),
      columnStyles: { 1: { halign: "right" }, 2: { halign: "right" }, 3: { halign: "right" } },
    });
  }

  if (rows.length) {
    doc.addPage();
    doc.setFont("helvetica", "bold").setFontSize(12).text(t("ex.pdf.list"), margin, 48);
    autoTable(doc, {
      startY: 58, margin: { left: margin, right: margin }, styles: { fontSize: 8, cellPadding: 3 }, headStyles: { fillColor: [5, 150, 105] },
      head: [[t("ex.h.date"), t("ex.h.type"), t("ex.h.account"), t("ex.h.category"), t("ex.h.desc"), t("common.amount")]],
      body: rows.map((r) => [r.date, r.type, r.account, r.category, r.description || r.merchant, (r.amount >= 0 ? "+" : "-") + money(Math.abs(r.amount)).replace(/^-/, "")]),
      columnStyles: { 5: { halign: "right" } },
    });
    if (truncated) {
      doc.setFontSize(8).setTextColor(120).text(t("ex.pdf.truncated"), margin, afterY());
    }
  }

  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setFontSize(8).setTextColor(150).text(t("ex.pdf.page", { i, n: pages }), margin, 820);
  }
  doc.save(filename);
}
