/** Parser CSV transaksi investasi (tanpa dependensi). Kolom dikenali dari judul (Indonesia/Inggris): tanggal, jenis, nama, unit, harga, biaya, kode. */
export interface ImportRow { date: string; type: "buy" | "sell" | "dividend"; name: string; symbol?: string; units?: number; price?: number; amount?: number; fee: number }
export interface ImportResult { rows: ImportRow[]; errors: { line: number; message: string }[] }

const HEAD: Record<string, string[]> = {
  date: ["date", "tanggal", "tgl"],
  type: ["type", "jenis", "tipe", "transaksi", "action", "side"],
  name: ["name", "nama", "asset", "aset", "produk", "product", "fund", "instrument"],
  symbol: ["symbol", "kode", "ticker"],
  units: ["units", "unit", "quantity", "qty", "jumlah unit", "lot"],
  price: ["price", "harga", "nav"],
  amount: ["amount", "total", "nominal", "value", "nilai"],
  fee: ["fee", "biaya", "komisi", "commission"],
};

/** Angka format Indonesia (1.234,56) maupun Inggris (1,234.56); pemisah terakhir dianggap desimal bila diikuti 1–2 digit (atau selalu bila hanya ada satu jenis dan bukan ribuan). */
export function parseNumber(raw: string): number | null {
  let s = raw.replace(/[^\d.,-]/g, "");
  if (!s || s === "-") return null;
  const lastDot = s.lastIndexOf("."), lastComma = s.lastIndexOf(",");
  if (lastDot >= 0 && lastComma >= 0) {
    const dec = lastDot > lastComma ? "." : ",";
    s = s.replace(dec === "." ? /,/g : /\./g, "").replace(dec, ".");
  } else if (lastDot >= 0 || lastComma >= 0) {
    const sep = lastDot >= 0 ? "." : ",";
    const parts = s.split(sep);
    const thousands = parts.length > 2 || (parts.length === 2 && parts[1].length === 3 && parts[0].length <= 3 && parts[0] !== "0");
    s = thousands ? parts.join("") : parts.join(".");
  }
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

export function parseDate(raw: string): string | null {
  const s = raw.trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  let y: number, mo: number, d: number;
  if (m) { y = +m[1]; mo = +m[2]; d = +m[3]; }
  else if ((m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/))) { d = +m[1]; mo = +m[2]; y = +m[3]; }
  else return null;
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  const iso = `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  return new Date(iso + "T00:00:00Z").toISOString().slice(0, 10) === iso ? iso : null;
}

export function parseType(raw: string): ImportRow["type"] | null {
  const s = raw.trim().toLowerCase();
  if (/^(buy|beli|pembelian|subscription|subscribe|b)$/.test(s)) return "buy";
  if (/^(sell|jual|penjualan|redemption|redeem|s)$/.test(s)) return "sell";
  if (/^(dividend|dividen|bunga|interest|div)$/.test(s)) return "dividend";
  return null;
}

function splitLine(line: string, delim: string): string[] {
  const out: string[] = []; let cur = "", q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) { if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; }
    else if (c === '"') q = true;
    else if (c === delim) { out.push(cur); cur = ""; }
    else cur += c;
  }
  out.push(cur);
  return out.map((x) => x.trim());
}

export function parseInvestmentCsv(text: string): ImportResult {
  const lines = text.replace(/^﻿/, "").split(/\r?\n/).filter((l) => l.trim());
  const res: ImportResult = { rows: [], errors: [] };
  if (lines.length < 2) { res.errors.push({ line: 1, message: "Berkas kosong atau tanpa baris data." }); return res; }
  const delim = [";", "\t", ","].map((d) => [d, lines[0].split(d).length] as const).sort((a, b) => b[1] - a[1])[0][0];
  const head = splitLine(lines[0], delim).map((h) => h.toLowerCase());
  const col = (k: string) => head.findIndex((h) => HEAD[k].includes(h));
  const idx = Object.fromEntries(Object.keys(HEAD).map((k) => [k, col(k)])) as Record<string, number>;
  for (const k of ["date", "type", "name"]) if (idx[k] < 0) { res.errors.push({ line: 1, message: `Kolom "${HEAD[k][0]}" tidak ditemukan di baris judul.` }); return res; }
  for (let i = 1; i < lines.length; i++) {
    const c = splitLine(lines[i], delim);
    const get = (k: string) => (idx[k] >= 0 ? c[idx[k]] ?? "" : "");
    const date = parseDate(get("date")), type = parseType(get("type")), name = get("name");
    if (!date) { res.errors.push({ line: i + 1, message: "Tanggal tidak valid." }); continue; }
    if (!type) { res.errors.push({ line: i + 1, message: "Jenis harus beli/jual/dividen." }); continue; }
    if (!name) { res.errors.push({ line: i + 1, message: "Nama aset kosong." }); continue; }
    const units = parseNumber(get("units")) ?? undefined, price = parseNumber(get("price")) ?? undefined, amount = parseNumber(get("amount")) ?? undefined;
    if (type !== "dividend" && (!units || units <= 0)) { res.errors.push({ line: i + 1, message: "Jumlah unit wajib untuk beli/jual." }); continue; }
    if (type !== "dividend" && amount == null && price == null) { res.errors.push({ line: i + 1, message: "Isi harga atau total." }); continue; }
    if (type === "dividend" && (amount == null || amount <= 0)) { res.errors.push({ line: i + 1, message: "Nominal dividen wajib." }); continue; }
    res.rows.push({ date, type, name, symbol: get("symbol") || undefined, units, price, amount, fee: parseNumber(get("fee")) ?? 0 });
  }
  return res;
}
