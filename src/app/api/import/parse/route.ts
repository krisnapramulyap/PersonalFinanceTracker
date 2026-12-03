import ExcelJS from "exceljs";
import { HttpError, route } from "@/server/http";

export const runtime = "nodejs";

const MAX_BYTES = 4_000_000;   // batas body fungsi Vercel ±4,5 MB
const MAX_ROWS = 5000;
const MAX_COLS = 30;

/** Mengubah sel Excel menjadi teks yang bisa dibaca parser mutasi (tanggal -> YYYY-MM-DD, angka -> 2 desimal). */
function cellText(v: ExcelJS.CellValue): string {
  if (v === null || v === undefined) return "";
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === "number") return v.toFixed(2);
  if (typeof v === "object") {
    if ("result" in v && v.result !== undefined) return cellText(v.result as ExcelJS.CellValue);
    if ("richText" in v) return v.richText.map((t) => t.text).join("");
    if ("text" in v) return String((v as { text: unknown }).text);
    return "";
  }
  return String(v).trim();
}

/**
 * Membaca berkas .xlsx (isi = body mentah) menjadi tabel teks. CSV dibaca langsung di browser (tidak diunggah).
 * Berkas hanya diproses di memori dan tidak disimpan.
 */
export const POST = route(async ({ req }) => {
  const buf = Buffer.from(await req.arrayBuffer());
  if (buf.length === 0) throw new HttpError(400, "Berkas kosong.");
  if (buf.length > MAX_BYTES) throw new HttpError(413, "Ukuran berkas maksimal 4 MB.");
  // .xlsx = arsip ZIP ("PK"); .xls lama tidak didukung
  if (buf[0] !== 0x50 || buf[1] !== 0x4b) throw new HttpError(415, "Format tidak didukung. Gunakan .xlsx atau .csv (simpan ulang berkas .xls sebagai .xlsx).");

  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(buf as unknown as ArrayBuffer);
  } catch {
    throw new HttpError(400, "Berkas Excel tidak bisa dibaca atau rusak.");
  }
  const ws = wb.worksheets.find((s) => s.rowCount > 0);
  if (!ws) throw new HttpError(400, "Berkas tidak berisi data.");

  const rows: string[][] = [];
  ws.eachRow({ includeEmpty: false }, (row) => {
    if (rows.length >= MAX_ROWS) return;
    const cells: string[] = [];
    for (let c = 1; c <= Math.min(ws.columnCount, MAX_COLS); c++) cells.push(cellText(row.getCell(c).value));
    if (cells.some((x) => x !== "")) rows.push(cells);
  });
  return { rows, truncated: ws.rowCount > MAX_ROWS, sheet: ws.name };
});
