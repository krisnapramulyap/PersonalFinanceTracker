"use client";
import type { ReportData, ExportRow } from "@/server/reports";
import { formatRupiah } from "@/lib/format";

const rp = (n: number) => formatRupiah(n).replace(/ /g, " ").replace(/−/g, "-");

/** Membuat PDF laporan di browser (data tidak dikirim ke pihak ketiga). jsPDF dimuat hanya saat dibutuhkan. */
export async function downloadReportPdf(report: ReportData, rows: ExportRow[], periodLabel: string, filename: string, truncated: boolean) {
  const [{ jsPDF }, autoTable] = await Promise.all([import("jspdf"), import("jspdf-autotable").then((m) => m.default)]);
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const margin = 40;
  let y = 48;

  doc.setFont("helvetica", "bold").setFontSize(18).text("Laporan Keuangan", margin, y);
  y += 20;
  doc.setFont("helvetica", "normal").setFontSize(10).setTextColor(100).text(`Periode: ${periodLabel}`, margin, y);
  doc.setTextColor(0);
  y += 16;

  const t = report.totals;
  autoTable(doc, {
    startY: y, margin: { left: margin, right: margin }, theme: "grid", styles: { fontSize: 9 }, headStyles: { fillColor: [5, 150, 105] },
    head: [["Ringkasan", ""]],
    body: [
      ["Total pemasukan", rp(t.income)], ["Total pengeluaran", rp(t.expense)], ["Selisih", rp(t.net)],
      ["Rasio sisa pemasukan", t.savings_rate === null ? "-" : `${t.savings_rate.toFixed(1)}%`],
      ["Rata-rata pengeluaran per hari", rp(Math.round(t.avg_daily_expense))], ["Jumlah transaksi", String(t.tx_count)],
    ],
    columnStyles: { 1: { halign: "right" } },
  });

  const afterY = () => (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 16;

  if (report.expense_by_category.length) {
    autoTable(doc, {
      startY: afterY(), margin: { left: margin, right: margin }, styles: { fontSize: 9 }, headStyles: { fillColor: [5, 150, 105] },
      head: [["Pengeluaran per kategori", "Transaksi", "Total", "%"]],
      body: report.expense_by_category.map((c) => [c.name, String(c.count), rp(c.total), `${c.pct.toFixed(1)}%`]),
      columnStyles: { 1: { halign: "right" }, 2: { halign: "right" }, 3: { halign: "right" } },
    });
  }
  if (report.income_by_category.length) {
    autoTable(doc, {
      startY: afterY(), margin: { left: margin, right: margin }, styles: { fontSize: 9 }, headStyles: { fillColor: [5, 150, 105] },
      head: [["Pemasukan per kategori", "Transaksi", "Total", "%"]],
      body: report.income_by_category.map((c) => [c.name, String(c.count), rp(c.total), `${c.pct.toFixed(1)}%`]),
      columnStyles: { 1: { halign: "right" }, 2: { halign: "right" }, 3: { halign: "right" } },
    });
  }
  if (report.by_account.length) {
    autoTable(doc, {
      startY: afterY(), margin: { left: margin, right: margin }, styles: { fontSize: 9 }, headStyles: { fillColor: [5, 150, 105] },
      head: [["Rekening", "Pemasukan", "Pengeluaran", "Saldo saat ini"]],
      body: report.by_account.map((a) => [a.name, rp(a.income), rp(a.expense), rp(a.balance)]),
      columnStyles: { 1: { halign: "right" }, 2: { halign: "right" }, 3: { halign: "right" } },
    });
  }

  if (rows.length) {
    doc.addPage();
    doc.setFont("helvetica", "bold").setFontSize(12).text("Daftar transaksi", margin, 48);
    autoTable(doc, {
      startY: 58, margin: { left: margin, right: margin }, styles: { fontSize: 8, cellPadding: 3 }, headStyles: { fillColor: [5, 150, 105] },
      head: [["Tanggal", "Jenis", "Rekening", "Kategori", "Keterangan", "Jumlah"]],
      body: rows.map((r) => [r.date, r.type, r.account, r.category, r.description || r.merchant, (r.amount >= 0 ? "+" : "-") + rp(Math.abs(r.amount)).replace(/^-/, "")]),
      columnStyles: { 5: { halign: "right" } },
    });
    if (truncated) {
      doc.setFontSize(8).setTextColor(120).text("Daftar dibatasi 1.000 transaksi pertama. Gunakan ekspor Excel/CSV untuk data lengkap.", margin, afterY());
    }
  }

  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setFontSize(8).setTextColor(150).text(`Smart Finance Tracker · halaman ${i}/${pages}`, margin, 820);
  }
  doc.save(filename);
}
