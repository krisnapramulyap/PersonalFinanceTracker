import { findCategoryId } from "@/lib/category-keys";
/**
 * Pemroses mutasi rekening (CSV/XLSX yang sudah dijadikan tabel string).
 * Murni (tanpa I/O) agar mudah diuji. Format bank Indonesia sangat beragam, jadi pengguna selalu
 * memeriksa & dapat mengoreksi hasil sebelum disimpan.
 */

/* ------------------------------------------------------------------ CSV */

/** Memecah teks CSV; mendeteksi pemisah (`,` `;` tab) dan menangani tanda kutip. */
export function parseCsv(text: string): string[][] {
  const src = text.replace(/^﻿/, "");
  const firstLines = src.split(/\r?\n/).slice(0, 10).join("\n");
  const count = (c: string) => (firstLines.match(new RegExp(c === "\t" ? "\t" : `\\${c}`, "g")) ?? []).length;
  const delim = [",", ";", "\t"].sort((a, b) => count(b) - count(a))[0];

  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') { if (src[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === delim) { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(cell); cell = "";
      if (row.some((c) => c.trim() !== "")) rows.push(row);
      row = [];
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((c) => c.trim() !== "")) rows.push(row);
  return rows.map((r) => r.map((c) => c.trim()));
}

/* ------------------------------------------------------------------ tanggal */

const MONTHS: Record<string, number> = {
  jan: 1, januari: 1, january: 1, feb: 2, februari: 2, february: 2, mar: 3, maret: 3, march: 3, apr: 4, april: 4,
  mei: 5, may: 5, jun: 6, juni: 6, june: 6, jul: 7, juli: 7, july: 7, agu: 8, agt: 8, agustus: 8, aug: 8, august: 8,
  sep: 9, sept: 9, september: 9, okt: 10, oktober: 10, oct: 10, october: 10, nov: 11, november: 11, des: 12, desember: 12, dec: 12, december: 12,
};

const pad = (n: number) => String(n).padStart(2, "0");
function valid(y: number, m: number, d: number): string | null {
  if (y < 1990 || y > 2100 || m < 1 || m > 12 || d < 1) return null;
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return d <= last ? `${y}-${pad(m)}-${pad(d)}` : null;
}

/** Mengembalikan "YYYY-MM-DD" atau null. `defaultYear` dipakai untuk format tanpa tahun (mis. "05/03"). */
export function parseDate(input: string, defaultYear?: number): string | null {
  const s = input.trim().replace(/[T\s]+\d{1,2}[:.]\d{2}([:.]\d{2})?(\s*(am|pm|wib|wita|wit))?.*$/i, "").trim();
  if (!s) return null;
  let m: RegExpMatchArray | null;
  if ((m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/))) return valid(+m[1], +m[2], +m[3]);
  if ((m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/))) return valid(+m[3], +m[2], +m[1]);
  if ((m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2})$/))) return valid(2000 + +m[3], +m[2], +m[1]);
  if ((m = s.match(/^(\d{1,2})[-/ .]([A-Za-z]{3,9})[-/ .,]*(\d{4}|\d{2})?$/))) {
    const mo = MONTHS[m[2].toLowerCase()];
    if (!mo) return null;
    const y = m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : defaultYear;
    return y ? valid(y, mo, +m[1]) : null;
  }
  if (defaultYear && (m = s.match(/^(\d{1,2})[/-](\d{1,2})$/))) return valid(defaultYear, +m[2], +m[1]);
  return null;
}

/* ------------------------------------------------------------------ nominal */

/**
 * Membaca nominal dari berbagai format: "1.250.000,50", "1,250,000.50", "Rp 1.250.000", "(1.250.000)",
 * "-1.250.000", "1.250.000 DB". Hasil bertanda: negatif bila minus / kurung / DB / DR. Null bila bukan angka.
 */
export function parseMoney(input: string): number | null {
  let s = input.trim();
  if (!s) return null;
  let negative = false;
  if (/^\(.*\)$/.test(s)) { negative = true; s = s.slice(1, -1); }
  if (/(\bDB\b|\bDR\b|\bD\b)\s*$/i.test(s)) negative = true;
  s = s.replace(/(\bCR\b|\bDB\b|\bDR\b|\bCD\b|\bD\b|\bK\b)\s*$/i, "");
  if (/^[-−–]/.test(s.trim()) || /[-−–]$/.test(s.trim())) negative = true;
  s = s.replace(/rp\.?/i, "").replace(/idr/i, "").replace(/[-−–\s]/g, "");
  if (!/^[\d.,]+$/.test(s) || !/\d/.test(s)) return null;

  const lastDot = s.lastIndexOf(".");
  const lastComma = s.lastIndexOf(",");
  let normalized: string;
  if (lastDot >= 0 && lastComma >= 0) {
    const dec = lastDot > lastComma ? "." : ",";
    const thou = dec === "." ? "," : ".";
    normalized = s.split(thou).join("").replace(dec, ".");
  } else if (lastDot >= 0 || lastComma >= 0) {
    const sep = lastDot >= 0 ? "." : ",";
    const parts = s.split(sep);
    const tail = parts[parts.length - 1];
    // beberapa pemisah, atau tepat 3 digit di belakang -> pemisah ribuan; selain itu desimal
    normalized = parts.length > 2 || tail.length === 3 ? parts.join("") : parts.join(".");
  } else normalized = s;
  const n = Number(normalized);
  if (!Number.isFinite(n)) return null;
  return negative ? -n : n;
}

/* ------------------------------------------------------------------ kolom */

export interface Mapping {
  date: number;
  description: number;
  debit: number;      // -1 = tidak ada
  credit: number;
  amount: number;     // kolom nominal tunggal (bertanda / dengan kolom jenis)
  type: number;       // kolom jenis (CR/DB, Debit/Kredit)
  headerRow: number;  // indeks baris judul, -1 bila tidak ada
}

const HEAD = {
  date: /^(tanggal|tgl|date|tanggal transaksi|tgl transaksi|waktu|posting date)\b/i,
  description: /(keterangan|deskripsi|description|uraian|remark|berita|transaksi|narasi|detail|rincian)/i,
  debit: /^(debit|db|debet|uang keluar|pengeluaran|keluar|withdrawal|mutasi debit)\b/i,
  credit: /^(kredit|credit|cr|uang masuk|pemasukan|masuk|deposit|mutasi kredit)\b/i,
  amount: /^(nominal|jumlah|amount|mutasi|nilai|total)\b/i,
  type: /^(jenis|tipe|type|cr\/db|db\/cr|d\/k|k\/d|dc)\b/i,
  balance: /^(saldo|balance)\b/i,
};

export function detectMapping(rows: string[][]): Mapping {
  const empty: Mapping = { date: -1, description: -1, debit: -1, credit: -1, amount: -1, type: -1, headerRow: -1 };
  const limit = Math.min(rows.length, 25);
  for (let r = 0; r < limit; r++) {
    const cells = rows[r];
    const m = { ...empty, headerRow: r };
    cells.forEach((c, i) => {
      const t = c.trim();
      if (!t) return;
      if (m.date < 0 && HEAD.date.test(t)) m.date = i;
      else if (m.type < 0 && HEAD.type.test(t)) m.type = i;
      else if (m.debit < 0 && HEAD.debit.test(t)) m.debit = i;
      else if (m.credit < 0 && HEAD.credit.test(t)) m.credit = i;
      else if (m.amount < 0 && HEAD.amount.test(t) && !HEAD.balance.test(t)) m.amount = i;
      else if (m.description < 0 && HEAD.description.test(t)) m.description = i;
    });
    const hasMoney = m.debit >= 0 || m.credit >= 0 || m.amount >= 0;
    if (m.date >= 0 && hasMoney) {
      if (m.description < 0) m.description = cells.findIndex((_, i) => ![m.date, m.debit, m.credit, m.amount, m.type].includes(i) && !HEAD.balance.test(cells[i]));
      return m;
    }
  }
  // tanpa judul: tebak dari isi baris pertama yang berisi tanggal
  for (let r = 0; r < limit; r++) {
    const cells = rows[r];
    const di = cells.findIndex((c) => parseDate(c, 2000) !== null);
    if (di < 0) continue;
    const money = cells.map((c, i) => ({ i, v: i === di ? null : parseMoney(c) })).filter((x) => x.v !== null);
    if (!money.length) continue;
    const desc = cells.findIndex((c, i) => i !== di && !money.some((x) => x.i === i) && c.length > 2);
    return { ...empty, date: di, description: desc, amount: money[0].i, headerRow: -1 };
  }
  return empty;
}

/* ------------------------------------------------------------------ normalisasi */

export interface NormalizedRow {
  line: number;                 // nomor baris di berkas (mulai 1)
  date: string;                 // YYYY-MM-DD
  description: string;
  amount: number;               // selalu positif
  kind: "income" | "expense";
}
/** `reason` adalah kunci pesan (im.skip.*) yang diterjemahkan di tampilan. */
export interface SkippedRow { line: number; reason: "im.skip.date" | "im.skip.amount"; raw: string }

const DEBIT_WORDS = /^(db|dr|d|debit|debet|keluar|out)$/i;
const CREDIT_WORDS = /^(cr|cd|k|kredit|credit|masuk|in)$/i;

export function normalizeRows(rows: string[][], map: Mapping, opts: { defaultYear?: number } = {}): { rows: NormalizedRow[]; skipped: SkippedRow[] } {
  const out: NormalizedRow[] = [];
  const skipped: SkippedRow[] = [];
  const start = map.headerRow + 1;
  for (let r = start; r < rows.length; r++) {
    const c = rows[r];
    const raw = c.join(" | ").slice(0, 120);
    const line = r + 1;
    if (c.every((x) => !x.trim())) continue;
    const date = map.date >= 0 ? parseDate(c[map.date] ?? "", opts.defaultYear) : null;
    if (!date) { skipped.push({ line, reason: "im.skip.date", raw }); continue; }
    const description = (map.description >= 0 ? c[map.description] ?? "" : "").replace(/\s+/g, " ").trim();

    let signed: number | null = null;
    const debit = map.debit >= 0 ? parseMoney(c[map.debit] ?? "") : null;
    const credit = map.credit >= 0 ? parseMoney(c[map.credit] ?? "") : null;
    if ((debit && debit !== 0) || (credit && credit !== 0)) {
      if (credit && Math.abs(credit) > 0 && (!debit || debit === 0)) signed = Math.abs(credit);
      else if (debit && Math.abs(debit) > 0 && (!credit || credit === 0)) signed = -Math.abs(debit);
      else signed = Math.abs(credit ?? 0) - Math.abs(debit ?? 0);
    } else if (map.amount >= 0) {
      const v = parseMoney(c[map.amount] ?? "");
      if (v !== null) {
        signed = v;
        const t = map.type >= 0 ? (c[map.type] ?? "").trim() : "";
        if (DEBIT_WORDS.test(t)) signed = -Math.abs(v);
        else if (CREDIT_WORDS.test(t)) signed = Math.abs(v);
      }
    }
    if (signed === null || signed === 0) { skipped.push({ line, reason: "im.skip.amount", raw }); continue; }
    out.push({ line, date, description, amount: Math.abs(signed), kind: signed > 0 ? "income" : "expense" });
  }
  return { rows: out, skipped };
}

/* ------------------------------------------------------------------ kategori otomatis */

const RULES: { kind: "income" | "expense"; category: string; pattern: RegExp }[] = [
  { kind: "income", category: "Gaji", pattern: /\b(gaji|salary|payroll)\b/i },
  { kind: "income", category: "Bonus", pattern: /\b(bonus|thr|insentif)\b/i },
  { kind: "income", category: "Investasi", pattern: /\b(dividen|bunga|interest|kupon)\b/i },
  { kind: "expense", category: "Makanan & Minuman", pattern: /(gofood|grabfood|shopeefood|kfc|mcd|mcdonald|starbucks|kopi|warung|resto|restoran|cafe|bakso|nasi|ayam|indomaret|alfamart|alfa mart|food|bakery|burger|pizza|restaurant|coffee|grocer|supermarket food|doordash|ubereats|uber eats)/i },
  { kind: "expense", category: "Transportasi", pattern: /(gojek|goride|gocar|grab(?!food)|maxim|bluebird|tol\b|e-?toll|etoll|parkir|bensin|pertamina|shell|spbu|kai\b|krl|transjakarta|mrt|lrt|tiket kereta|uber|lyft|fuel|parking|toll)/i },
  { kind: "expense", category: "Belanja", pattern: /(tokopedia|shopee|lazada|blibli|bukalapak|tiktok ?shop|zalora|supermarket|hypermart|transmart|superindo|giant|lotte|ikea|ace hardware|uniqlo|h&m|amazon|walmart|target)/i },
  { kind: "expense", category: "Tagihan", pattern: /(pln|listrik|token|pdam|telkom|indihome|firstmedia|biznet|telkomsel|xl\b|indosat|smartfren|pulsa|bpjs|asuransi|pajak|pbb|electricity|insurance|utility|utilities|internet|phone bill)/i },
  { kind: "expense", category: "Hiburan", pattern: /(netflix|spotify|youtube|disney|vidio|cgv|xxi|steam|playstation|bioskop|games?|cinema|hulu|movie)/i },
  { kind: "expense", category: "Kesehatan", pattern: /(apotek|apotik|kimia farma|guardian|klinik|rumah sakit|rs\b|dokter|halodoc|k24|pharmacy|hospital|clinic|doctor)/i },
  { kind: "expense", category: "Pendidikan", pattern: /(sekolah|kuliah|spp|ruangguru|udemy|coursera|buku|gramedia|tuition|school|bookstore)/i },
  { kind: "expense", category: "Cicilan", pattern: /(cicilan|angsuran|kredit motor|kredit mobil|adira|fif\b|kpr|leasing|mortgage|installment)/i },
  { kind: "expense", category: "Biaya Admin", pattern: /(biaya admin|admin fee|biaya adm|adm bulanan|biaya layanan|biaya transfer)/i },
  { kind: "expense", category: "Investasi", pattern: /(bibit|bareksa|ajaib|reksa ?dana|saham|stockbit|emas|pluang)/i },
];

/** Saran kategori dari kata kunci pada keterangan. Mengembalikan id kategori atau null (pengguna memilih sendiri). */
export function suggestCategory(description: string, kind: "income" | "expense", categories: { id: string; name: string; kind: string; default_key?: string | null }[]): string | null {
  for (const r of RULES) {
    if (r.kind !== kind || !r.pattern.test(description)) continue;
    const id = findCategoryId(categories, r.category, kind);
    if (id) return id;
  }
  return null;
}
