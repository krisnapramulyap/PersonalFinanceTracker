import { parseDate, parseMoney } from "./statement";

/**
 * Template format mutasi per bank / dompet digital. Setiap template mengubah tabel mentah dari berkas menjadi tabel baku
 * [Tanggal, Keterangan, Debit, Kredit] (baris judul di indeks 0, tanggal ISO, nominal positif) yang lalu diproses
 * seperti biasa oleh `detectMapping` + `normalizeRows`. Murni (tanpa I/O).
 *
 * Catatan: tata letak disusun dari format ekspor yang umum diketahui; bank dapat mengubah formatnya sewaktu-waktu.
 * Pengguna selalu memeriksa hasil sebelum disimpan, dan dapat memilih "Format umum" bila template tidak cocok.
 */

export type TemplateId = "generic" | "bca" | "bni" | "mandiri" | "ewallet";

export interface TemplateInfo { id: TemplateId; name: string; group: "bank" | "ewallet" | "generic" }

export const TEMPLATES: TemplateInfo[] = [
  { id: "bca", name: "BCA (KlikBCA / myBCA)", group: "bank" },
  { id: "bni", name: "BNI (BNI Direct)", group: "bank" },
  { id: "mandiri", name: "Mandiri (Internet Banking / Cash Management)", group: "bank" },
  { id: "ewallet", name: "GoPay / OVO / DANA / ShopeePay", group: "ewallet" },
  { id: "generic", name: "generic", group: "generic" },
];

export const CANON_HEADER = ["Tanggal", "Keterangan", "Debit", "Kredit"];

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();
const clean = (s: string) => s.replace(/^['’`´]+/, "").replace(/\s+/g, " ").trim();
const num = (n: number) => String(Math.round(n * 100) / 100);

function findHeader(grid: string[][], pred: (cells: string[]) => boolean, limit = 30): number {
  for (let r = 0; r < Math.min(grid.length, limit); r++) if (pred(grid[r].map(norm))) return r;
  return -1;
}
const idx = (cells: string[], re: RegExp) => cells.findIndex((c) => re.test(c));

/** Tahun tiap bulan pada baris bertanggal "dd/mm" berdasarkan baris "Periode : dd/mm/yyyy - dd/mm/yyyy". */
function periodYear(grid: string[][]): ((month: number) => number) | null {
  for (let r = 0; r < Math.min(grid.length, 20); r++) {
    const line = grid[r].join(" ");
    const m = line.match(/period[e]?\s*:?\s*(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})\s*(?:-|s\/d|sd|to|sampai)\s*(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/i);
    if (m) {
      const [sm, sy, ey] = [+m[2], +m[3], +m[6]];
      return (month) => (sy === ey ? sy : month >= sm ? sy : ey);
    }
  }
  return null;
}

/** "01/03" / "'01/03" -> ISO memakai tahun dari periode; tanggal lengkap dibiarkan apa adanya. */
function isoDate(raw: string, yearOf: ((m: number) => number) | null): string {
  const s = clean(raw);
  const short = s.match(/^(\d{1,2})[/-](\d{1,2})$/);
  if (short && yearOf) return parseDate(s, yearOf(+short[2])) ?? s;
  return parseDate(s) ?? s;
}

function emit(date: string, desc: string, signed: number): string[] {
  return [date, desc, signed < 0 ? num(-signed) : "", signed > 0 ? num(signed) : ""];
}

/* ------------------------------------------------------------------ BCA */
const BCA = {
  head: (c: string[]) => c.some((x) => /^tanggal( transaksi)?$/.test(x)) && c.some((x) => x === "keterangan") && c.some((x) => x === "jumlah") && c.some((x) => x === "cabang"),
  prepare(grid: string[][]): string[][] | null {
    const h = findHeader(grid, BCA.head);
    if (h < 0) return null;
    const head = grid[h].map(norm);
    const di = idx(head, /^tanggal/), ki = idx(head, /^keterangan$/), ji = idx(head, /^jumlah$/);
    const yearOf = periodYear(grid);
    const out: string[][] = [CANON_HEADER];
    for (const row of grid.slice(h + 1)) {
      const date = isoDate(row[di] ?? "", yearOf);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;   // PEND, Saldo Awal/Akhir, total, dll.
      const amount = parseMoney(clean(row[ji] ?? "").replace(/\s*(CR|DB)\s*$/i, ""));
      if (amount === null || amount === 0) continue;
      const side = ((row[ji + 1] ?? "").trim() || (row[ji] ?? "").match(/\b(CR|DB)\s*$/i)?.[1] || "").toUpperCase();
      const signed = side === "DB" ? -Math.abs(amount) : side === "CR" ? Math.abs(amount) : amount;
      out.push(emit(date, clean(row[ki] ?? ""), signed));
    }
    return out;
  },
};

/* ------------------------------------------------------------------ BNI Direct */
const BNI = {
  head: (c: string[]) => c.some((x) => x === "posting date") && c.some((x) => /transaction description|description/.test(x)) && c.some((x) => x === "amount") && c.some((x) => /^db\/cr$|^cr\/db$/.test(x)),
  prepare(grid: string[][]): string[][] | null {
    const h = findHeader(grid, BNI.head);
    if (h < 0) return null;
    const head = grid[h].map(norm);
    const di = idx(head, /^posting date$/), ki = idx(head, /description/), ai = idx(head, /^amount$/), ti = idx(head, /^(db\/cr|cr\/db)$/);
    const out: string[][] = [CANON_HEADER];
    for (const row of grid.slice(h + 1)) {
      const date = isoDate(row[di] ?? "", null);
      const amount = parseMoney(row[ai] ?? "");
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || amount === null || amount === 0) continue;
      const side = (row[ti] ?? "").trim().toUpperCase();
      out.push(emit(date, clean(row[ki] ?? ""), side.startsWith("D") ? -Math.abs(amount) : Math.abs(amount)));
    }
    return out;
  },
};

/* ------------------------------------------------------------------ Mandiri */
const MANDIRI = {
  head: (c: string[]) => c.some((x) => /^(date|tanggal)$/.test(x)) && c.some((x) => /^(val(ue)? date|tgl valuta|tanggal valuta)$/.test(x)) && c.some((x) => /^(debit|debet)$/.test(x)) && c.some((x) => /^(credit|kredit)$/.test(x)),
  prepare(grid: string[][]): string[][] | null {
    const h = findHeader(grid, MANDIRI.head);
    if (h < 0) return null;
    const head = grid[h].map(norm);
    const di = idx(head, /^(date|tanggal)$/), db = idx(head, /^(debit|debet)$/), cr = idx(head, /^(credit|kredit)$/);
    const descCols = head.map((c, i) => (/description|keterangan|remark/.test(c) ? i : -1)).filter((i) => i >= 0);
    const out: string[][] = [CANON_HEADER];
    for (const row of grid.slice(h + 1)) {
      const date = isoDate(row[di] ?? "", null);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
      const d = parseMoney(row[db] ?? "") ?? 0, k = parseMoney(row[cr] ?? "") ?? 0;
      const signed = Math.abs(k) - Math.abs(d);
      if (signed === 0) continue;
      out.push(emit(date, clean(descCols.map((i) => row[i] ?? "").filter(Boolean).join(" ")), signed));
    }
    return out;
  },
};

/* ------------------------------------------------------------------ dompet digital */
const FAILED = /\b(gagal|failed|dibatalkan|cancel(l)?ed|expired|kedaluwarsa|ditolak|rejected|pending|menunggu)\b/i;
const IN_WORDS = /\b(masuk|terima|diterima|top ?-?up|isi saldo|refund|pengembalian|cashback|received|incoming|deposit)\b/i;
const OUT_WORDS = /\b(keluar|bayar|pembayaran|kirim|dikirim|transfer ke|payment|purchase|pembelian|withdraw|tarik|beli|tagihan|outgoing)\b/i;

const EWALLET = {
  head: (c: string[]) =>
    c.some((x) => /^(waktu|tanggal|tgl|date|time|tanggal transaksi)\b/.test(x)) && c.some((x) => /^(jumlah|nominal|amount|total)\b/.test(x)) &&
    c.some((x) => /^(status|jenis|tipe|type|kategori)\b/.test(x)),
  prepare(grid: string[][]): string[][] | null {
    const h = findHeader(grid, EWALLET.head);
    if (h < 0) return null;
    const head = grid[h].map(norm);
    const di = idx(head, /^(waktu|tanggal|tgl|date|time|tanggal transaksi)\b/), ai = idx(head, /^(jumlah|nominal|amount|total)\b/);
    const si = idx(head, /^status\b/), ti = idx(head, /^(jenis|tipe|type|kategori)\b/);
    const descCols = head.map((c, i) => (i !== di && i !== ai && i !== si && /(nama|merchant|keterangan|deskripsi|description|tujuan|penerima|pengirim|detail|judul|title|transaksi)/.test(c) ? i : -1)).filter((i) => i >= 0);
    const out: string[][] = [CANON_HEADER];
    for (const row of grid.slice(h + 1)) {
      const date = isoDate(row[di] ?? "", null);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
      if (si >= 0 && FAILED.test(row[si] ?? "")) continue;          // transaksi gagal/dibatalkan tidak menggerakkan saldo
      const amount = parseMoney(row[ai] ?? "");
      if (amount === null || amount === 0) continue;
      const type = ti >= 0 ? row[ti] ?? "" : "";
      const words = `${type} ${descCols.map((i) => row[i] ?? "").join(" ")}`;
      // nominal sudah bertanda (+/-) -> pakai tandanya; selain itu tebak dari kata jenis transaksi
      const signed = amount < 0 || /^\s*\+/.test(row[ai] ?? "") ? amount : IN_WORDS.test(type) ? Math.abs(amount) : OUT_WORDS.test(type) ? -Math.abs(amount) : IN_WORDS.test(words) && !OUT_WORDS.test(words) ? Math.abs(amount) : -Math.abs(amount);
      out.push(emit(date, clean([type, ...descCols.map((i) => row[i] ?? "")].filter(Boolean).join(" · ")), signed));
    }
    return out.length > 1 ? out : null;
  },
};

const IMPL: Record<Exclude<TemplateId, "generic">, { head: (c: string[]) => boolean; prepare: (g: string[][]) => string[][] | null }> = { bca: BCA, bni: BNI, mandiri: MANDIRI, ewallet: EWALLET };

/** Template yang cocok dengan tabel ini (urutan: yang paling spesifik dulu), atau "generic". */
export function detectTemplate(grid: string[][]): TemplateId {
  for (const id of ["bca", "bni", "mandiri", "ewallet"] as const) if (findHeader(grid, IMPL[id].head) >= 0 && IMPL[id].prepare(grid)) return id;
  return "generic";
}

/** Terapkan template. `generic` mengembalikan tabel apa adanya. Template yang tidak cocok jatuh ke tabel asli. */
export function applyTemplate(grid: string[][], id: TemplateId): { id: TemplateId; grid: string[][] } {
  if (id === "generic") return { id, grid };
  const out = IMPL[id].prepare(grid);
  return out && out.length > 1 ? { id, grid: out } : { id: "generic", grid };
}
