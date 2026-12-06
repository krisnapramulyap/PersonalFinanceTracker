/** Mengubah teks hasil OCR struk/nota/bukti transfer menjadi data terstruktur (perkiraan terbaik; selalu diedit pengguna). */

export interface ReceiptItem { name: string; qty: number; price: number }
export interface ParsedReceipt {
  merchant: string | null;
  date: Date | null;
  total: number | null;
  items: ReceiptItem[];
  paymentMethod: "cash" | "debit" | "credit" | "qris" | "ewallet" | "transfer" | null;
  categoryName: string | null;
  isTransferProof: boolean;
  /** seberapa yakin totalnya: verified = cocok dengan tunai−kembali / jumlah item; keyword = dari baris TOTAL; guess = angka terbesar */
  totalCheck?: "verified" | "keyword" | "guess" | "none";
}

const MONTHS: Record<string, number> = {
  jan: 0, januari: 0, feb: 1, februari: 1, mar: 2, maret: 2, apr: 3, april: 3, mei: 4, may: 4, jun: 5, juni: 5, jul: 6, juli: 6,
  agu: 7, agt: 7, agustus: 7, aug: 7, sep: 8, sept: 8, september: 8, okt: 9, oktober: 9, oct: 9, nov: 10, november: 10, des: 11, desember: 11, dec: 11,
};

/** "Rp 1.250.000", "1.250.000,00", "125,000" -> angka. */
export function parseMoney(raw: string): number | null {
  let s = raw.replace(/rp\.?|idr/gi, "").replace(/[^\d.,]/g, "");
  if (!s) return null;
  // desimal ",00" / ".00" di akhir dibuang
  s = s.replace(/[.,]\d{1,2}$/, (m) => (/^[.,]\d{2}$/.test(m) && /\d[.,]\d{3}[.,]\d{2}$/.test(s) ? "" : m));
  const digits = s.replace(/[.,]/g, "");
  const n = Number(digits);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function findDate(text: string, now: Date): Date | null {
  let m = text.match(/\b(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})\b/);
  if (m) {
    let [d, mo, y] = [Number(m[1]), Number(m[2]), Number(m[3])];
    if (y < 100) y += 2000;
    if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) return withTime(new Date(y, mo - 1, d), text, now);
  }
  m = text.match(/\b(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})\b/);
  if (m) return withTime(new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])), text, now);
  m = text.toLowerCase().match(/\b(\d{1,2})\s+(jan(?:uari)?|feb(?:ruari)?|mar(?:et)?|apr(?:il)?|mei|may|jun[i]?|jul[i]?|agu(?:stus)?|agt|aug|sep(?:t(?:ember)?)?|okt(?:ober)?|oct|nov(?:ember)?|des(?:ember)?|dec)[a-z]*\.?\s*['’`´]?\s*(\d{2,4})\b/); // "3 Dec 2026", "3 Dec'26"
  if (m) {
    let y = Number(m[3]);
    if (y < 100) y += 2000;
    return withTime(new Date(y, MONTHS[m[2]] ?? MONTHS[m[2].slice(0, 3)], Number(m[1])), text, now);
  }
  return null;
}

function withTime(d: Date, text: string, now: Date): Date {
  const t = text.match(/\b([01]?\d|2[0-3])[:.]([0-5]\d)(?::[0-5]\d)?\b(?!\s*(?:\/|-)\d)/);
  if (t) d.setHours(Number(t[1]), Number(t[2]), 0, 0);
  else d.setHours(12, 0, 0, 0);
  return d.getTime() > now.getTime() ? now : d;
}

const NON_ITEM_RE = /\b(no\.?|tanggal|tgl|date|cashier|receipt|invoice|phone|address|kasir|struk|nota|telp|npwp|alamat|jl\.?|debit|kredit|credit|qris|gopay|ovo|dana|shopeepay|linkaja|visa|mastercard|flazz|tapcash|brizzi)\b/i;
const TOTAL_RE = /\b(grand\s*total|total\s*bayar|total\s*belanja|total\s*pembayaran|total\s*tagihan|jumlah\s*bayar|jumlah\s*total|total\s*due|amount\s*due|balance\s*due|total|jumlah|tagihan|amount|nominal|bayar)\b/i;
const NOT_TOTAL_RE = /\b(sub\s*total|subtotal|kembali|kembalian|change|tunai|cash|diskon|discount|ppn|pajak|tax|service|hemat|saving|potongan|dpp|purchase|vat)\b/i;

const CATEGORY_HINTS: [string, RegExp][] = [
  ["Makanan & Minuman", /\b(resto|restoran|cafe|kafe|coffee|kopi|bakery|warung|bakso|ayam|mie|nasi|pizza|burger|kfc|mcd|starbucks|food|kitchen|dapur|geprek|sate|boba|tea|teh)\b/i],
  ["Transportasi", /\b(spbu|pertamina|shell|bp\s|bensin|pertalite|pertamax|parkir|tol|grab|gojek|ojek|kereta|tiket)\b/i],
  ["Kebutuhan Rumah", /\b(alfamart|indomaret|supermarket|hypermart|superindo|giant|lotte mart|farmers|transmart|minimarket|swalayan)\b/i],
  ["Kesehatan", /\b(apotek|farmasi|kimia farma|guardian|klinik|rumah sakit|dokter|k24)\b/i],
  ["Tagihan", /\b(pln|listrik|pdam|indihome|telkom|pulsa|bpjs|token|tagihan)\b/i],
  ["Belanja", /\b(mall|fashion|uniqlo|h&m|zara|shop|store|toko|tokopedia|shopee)\b/i],
  ["Hiburan", /\b(cinema|bioskop|xxi|cgv|game|karaoke)\b/i],
  ["Pendidikan", /\b(gramedia|sekolah|kursus|buku|university|universitas)\b/i],
];


/** Koreksi salah baca OCR pada token angka: "l28.9OO" -> "128.900". Hanya token yang sebagian besar angka dan sudah memuat >= 2 digit asli. */
const OCR_DIGIT: Record<string, string> = { O: "0", o: "0", l: "1", I: "1", "|": "1", S: "5", s: "5", B: "8", Z: "2" };
export function fixOcrNumbers(line: string): string {
  return line.replace(/\S+/g, (tok) => {
    const core = tok.replace(/^[^\w|]+|[^\w|]+$/g, "");
    if (core.length < 3 || !/^[\dOolIS|sBZ.,]+$/.test(core)) return tok;
    const realDigits = (core.match(/\d/g) ?? []).length;
    if (realDigits < 2) return tok;
    const fixed = core.replace(/[OolIS|sBZ]/g, (c) => OCR_DIGIT[c]);
    return /^\d[\d.,]*\d$/.test(fixed) ? tok.replace(core, fixed) : tok;
  });
}

/** Tesseract sering menulis "174. 500" (spasi setelah pemisah ribuan) dan salah membaca awalan "IDR" ("1DRG4.000", "10RE4,000", "1064,000"). */
const DIGITLIKE: Record<string, string> = { G: "6", g: "6", S: "5", s: "5", B: "8", b: "8" };
export function normSeparators(line: string): string {
  return line
    .replace(/\b[1Il|][DdOoNn0][RrBbFfEeKk]([A-Za-z]?)(?=\d{0,2}\d?[.,]\s?\d{3}\b)/g, (_m, l: string) => DIGITLIKE[l] ?? "")
    .replace(/\b[1Il][0Oo](?=\d{2,3}[.,]\s?\d{3}\b)/g, "")
    .replace(/(\d)\s?([.,])\s+(?=\d{3}(?!\d))/g, "$1$2");
}

/** Angka uang pada satu baris (setelah koreksi OCR). */
function moneyTokens(line: string): number[] {
  return (fixOcrNumbers(line).match(/(?:rp\.?\s*)?\d[\d.,]*/gi) ?? []).map(parseMoney).filter((n): n is number => !!n);
}

/** Kata kunci OCR sering salah huruf/angka ("T0TAL", "TOTA1"): samakan sebelum dicocokkan. */
const kwNorm = (line: string) => line.toLowerCase().replace(/(?<=[a-z])[01245]|[01245](?=[a-z])/g, (c) => ({ "0": "o", "1": "l", "2": "z", "4": "a", "5": "s" } as Record<string, string>)[c]);

/** Beda tepat satu digit pada panjang yang sama (khas salah baca OCR: 128.900 vs 126.900). */
function oneDigitOff(a: number, b: number): boolean {
  const x = String(a), y = String(b);
  if (x.length !== y.length || a === b) return false;
  let d = 0;
  for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) d++;
  return d === 1;
}

function levenshtein(a: string, b: string): number {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...new Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return dp[a.length][b.length];
}

const BRANDS = ["Alfamart", "Alfamidi", "Indomaret", "Superindo", "Hypermart", "Giant", "Transmart", "Lotte Mart", "Carrefour", "Ranch Market", "Farmers Market",
  "FamilyMart", "Circle K", "Lawson", "Starbucks", "Kopi Kenangan", "Janji Jiwa", "Fore Coffee", "Tomoro Coffee", "McDonald's", "KFC", "Burger King", "Pizza Hut",
  "Domino's", "HokBen", "Yoshinoya", "Sushi Tei", "Solaria", "Es Teler 77", "Bakmi GM", "Gramedia", "Guardian", "Watsons", "Kimia Farma", "Apotek K24", "Century",
  "ACE Hardware", "Informa", "Miniso", "Uniqlo", "Matahari", "Pertamina", "Shell", "Tokopedia", "Shopee", "Blue Bird", "CGV", "Warung Makan", "Dunkin", "J.CO Donuts", "Chatime", "Boost Juice", "Breadtalk", "Krispy Kreme", "Cinnabon", "Excelso", "Pancious"];

/** Nama toko dari baris awal: perbaiki salah baca OCR dengan mencocokkan ke daftar jaringan toko yang umum. */
function matchBrand(lines: string[]): string | null {
  for (const line of lines.slice(0, 6)) {
    const norm = line.toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (norm.length < 4) continue;
    for (const b of BRANDS) {
      const bn = b.toUpperCase().replace(/[^A-Z0-9]/g, "");
      if (norm.includes(bn)) return line.replace(/[^\p{L}0-9&'.\- ]/gu, "").trim();
      if (bn.length >= 5) {
        let sim = 0;
        for (const k of [bn.length - 1, bn.length, bn.length + 1]) sim = Math.max(sim, 1 - levenshtein(norm.slice(0, k), bn) / Math.max(k, bn.length));
        const sim2 = 1 - levenshtein(norm, bn) / Math.max(norm.length, bn.length);
        if (Math.max(sim, sim2) >= 0.72) return b;
      }
    }
  }
  // nama jaringan sering hanya tercetak di bagian bawah (situs, email): cari di seluruh teks, toleran satu salah huruf
  for (const line of lines) {
    const norm = line.toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (norm.length < 6) continue;
    for (const b of BRANDS) {
      const bn = b.toUpperCase().replace(/[^A-Z0-9]/g, "");
      if (bn.length < 6) continue;
      const tol = Math.floor(bn.length / 5);
      for (let i = 0; i + bn.length <= norm.length; i++) if (levenshtein(norm.slice(i, i + bn.length), bn) <= tol) return b;
    }
  }
  return null;
}

export function parseReceiptText(text: string, now: Date = new Date()): ParsedReceipt {
  text = text.split(/\r?\n/).map(normSeparators).join("\n");
  const lines = text.split(/\r?\n/).map((l) => fixOcrNumbers(l.trim())).filter(Boolean);
  const lower = text.toLowerCase();
  const isTransferProof = /\b(transfer berhasil|transfer successful|transaction successful|transfer receipt|reference no|beneficiary|transaksi berhasil|bukti transfer|berhasil transfer|bi-fast|bifast|no\.?\s*ref|nomor referensi|rekening tujuan|penerima)\b/i.test(text);

  // item: "NAMA  2 x 15.000  30.000" | "NAMA  30.000" | "2 NAMA 30.000"
  const items: ReceiptItem[] = [];
  for (const line of lines) {
    if (TOTAL_RE.test(line) || NOT_TOTAL_RE.test(line) || NON_ITEM_RE.test(line)) continue;
    let m = line.match(/^(.+?)\s+(\d{1,3})\s*[xX@]\s*([\d.,]+)\s+([\d.,]+)$/);
    if (m) {
      const price = parseMoney(m[4]);
      if (price && /[a-z]{2,}/i.test(m[1])) items.push({ name: m[1].trim(), qty: Number(m[2]), price });
      continue;
    }
    m = line.match(/^(\d{1,3})\s*[xX]?\s+(.+?)\s+([\d.,]{4,})$/);
    if (m && /[a-z]{2,}/i.test(m[2])) {
      const price = parseMoney(m[3]);
      if (price) items.push({ name: m[2].trim(), qty: Number(m[1]), price });
      continue;
    }
    m = line.match(/^(.*[a-z]{2,}.*?)\s+(?:rp\.?\s*)?([\d]{1,3}(?:[.,]\d{3})+)$/i);
    if (m) {
      const price = parseMoney(m[2]);
      if (price) items.push({ name: m[1].trim(), qty: 1, price });
    }
  }

  // total: gabungkan beberapa sumber (kata kunci TOTAL, tunai − kembali, jumlah item) agar salah baca satu digit bisa dikoreksi
  const candidates: { value: number; strong: boolean }[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const k = kwNorm(line);
    if (!TOTAL_RE.test(k)) continue;
    let nums = moneyTokens(line).filter((n) => n >= 100);
    if (!nums.length) {
      // jumlah ada di baris berikutnya (kolom kanan terbaca terpisah)
      for (const next of lines.slice(i + 1, i + 3)) {
        if (/[a-z]{3,}/i.test(next.replace(/rp\.?|idr/gi, ""))) break;
        nums = moneyTokens(next).filter((n) => n >= 100);
        if (nums.length) break;
      }
    }
    if (!nums.length) continue;
    const strong = !NOT_TOTAL_RE.test(k) && /\b(grand\s*total|total|jumlah|tagihan|nominal|amount\s*due|balance\s*due)\b/i.test(k);
    candidates.push({ value: nums[nums.length - 1], strong });
  }
  const strongOnes = candidates.filter((c) => c.strong);
  let total: number | null = null;
  if (strongOnes.length) total = Math.max(...strongOnes.map((c) => c.value));
  else if (candidates.length) total = Math.max(...candidates.map((c) => c.value));
  // baris pembayaran non-tunai (QRIS/debit/dll.) memuat jumlah yang sama dengan total; Subtotal sebagai cadangan
  const PAY_RE = /\b(qris|[o0]ris|qr|debit|kredit|credit|gopay|ovo|dana|shopeepay|linkaja|payment|visa|master|flazz|card|ewallet|bni|bca|bri|mandiri|cimb|permata|jenius)\b/i;
  const payAmts: number[] = [];
  const subAmts: number[] = [];
  for (const line of lines) {
    const k = kwNorm(line);
    const nums = moneyTokens(line).filter((n) => n >= 100);
    if (!nums.length) continue;
    if (/\b(sub\s*total|subtotal)\b/i.test(k)) subAmts.push(nums[nums.length - 1]);
    else if (PAY_RE.test(line) && !/\b(approval|ref|trace|batch|mid|tid)\b/i.test(k)) payAmts.push(nums[nums.length - 1]);
  }
  // pilih jumlah yang didukung paling banyak sumber; angka terpotong ("4.000") ikut mendukung angka penuh ("64.000")
  const anchorList = [...payAmts, ...subAmts];
  const support = (a: number) => anchorList.filter((b) => b === a || String(a).endsWith(String(b))).length;
  const anchor = anchorList.length ? [...anchorList].sort((a, b) => support(b) - support(a) || b - a)[0] : null;
  // total terbaca terpotong ("500" dari "174.500") atau tak ada: pakai jumlah di baris pembayaran/subtotal bila akhirannya cocok
  if (total === null && anchor !== null) total = anchor;
  else if (total !== null && anchor !== null && anchor !== total && anchor > total && String(anchor).endsWith(String(total))) total = anchor;
  // satu digit di depan jumlah sering hilang pada baris berawalan mata uang ("IDR64,000" terbaca "IDR4,000"):
  // jumlah polos tanpa pemisah di baris item ("64000") yang berakhiran sama dan kelipatan 100 dipakai sebagai angka penuh
  if (total !== null) {
    const bare: number[] = [];
    for (const line of lines) {
      if (TOTAL_RE.test(line) || NOT_TOTAL_RE.test(line) || PAY_RE.test(line) || NON_ITEM_RE.test(line) || /\d:\d|\d[-/]\d{1,2}[-/]\d/.test(line)) continue;
      if (!/[a-z]{3,}.*\s\d{4,7}$/i.test(line)) continue; // hanya baris item: ada nama, jumlah di ujung kanan
      for (const tok of line.match(/(?<![\d.,])\d{4,7}(?![\d.,])/g) ?? []) {
        const v = Number(tok);
        if (v > total && v % 100 === 0 && String(v).endsWith(String(total)) && String(v).length - String(total).length === 1) bare.push(v);
      }
    }
    if (bare.length) total = Math.max(...bare);
  }
  const keywordTotal = total;
  let corrected = false;

  const lastMoney = (re: RegExp) => {
    for (const line of lines) if (re.test(kwNorm(line))) { const n = moneyTokens(line).filter((x) => x >= 100); if (n.length) return n[n.length - 1]; }
    return null;
  };
  const paid = lastMoney(/\b(tunai|cash)\b/i);
  const change = lastMoney(/\b(kembali|kembalian|change)\b/i);
  const derived = paid && change && paid > change ? paid - change : null;
  const itemsSum = items.length >= 2 ? items.reduce((sum, it) => sum + it.price, 0) : null;
  // angka yang sama muncul di dua baris (mis. TOTAL dan baris pembayaran QRIS/DEBIT) = sudah terkonfirmasi, jangan "dikoreksi"
  const corroborated = total !== null && lines.filter((l) => moneyTokens(l).includes(total!)).length >= 2;
  if (total !== null) {
    if (!corroborated) {
      // sumber independen yang sepakat mengalahkan satu pembacaan; selisih satu digit dianggap salah baca OCR
      const alt = [derived, itemsSum].filter((v): v is number => !!v && v !== total);
      if (derived && itemsSum && derived === itemsSum && derived !== total) { total = derived; corrected = true; }
      else if (alt.some((v) => oneDigitOff(total!, v))) { total = alt.find((v) => oneDigitOff(total!, v))!; corrected = true; }
    }
  } else if (derived) total = derived;
  else if (itemsSum) total = itemsSum;
  if (total === null) {
    const all = (fixOcrNumbers(text).match(/(?:rp\.?\s*)?\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{2})?|\brp\.?\s*\d+/gi) ?? []).map(parseMoney).filter((n): n is number => !!n);
    if (all.length) total = Math.max(...all);
  }

  // toko: baris pertama yang berisi huruf & bukan tanggal/alamat/telepon
  let merchant: string | null = matchBrand(lines);
  for (const line of merchant ? [] : lines.slice(0, 6)) {
    if (/\d{2}[\/\-.]\d{2}/.test(line) || /\b(jl\.?|jalan|telp|tel\.?|npwp|www|http)\b/i.test(line)) continue;
    const letters = (line.match(/\p{L}/gu) ?? []).length;
    if (letters >= 4 && letters / line.length > 0.5) { merchant = line.replace(/[^\p{L}0-9&'.\- ]/gu, "").trim(); break; }
  }

  let paymentMethod: ParsedReceipt["paymentMethod"] = null;
  if (isTransferProof) paymentMethod = "transfer";
  else if (/\bqris\b/i.test(lower)) paymentMethod = "qris";
  else if (/\b(gopay|ovo|dana|shopeepay|linkaja)\b/i.test(lower)) paymentMethod = "ewallet";
  else if (/\b(kartu kredit|credit|visa|mastercard)\b/i.test(lower)) paymentMethod = "credit";
  else if (/\b(debit|bca card|mandiri debit)\b/i.test(lower)) paymentMethod = "debit";
  else if (/\b(tunai|cash)\b/i.test(lower)) paymentMethod = "cash";

  const hint = `${merchant ?? ""} ${items.map((i) => i.name).join(" ")} ${lower}`;
  const categoryName = CATEGORY_HINTS.find(([, re]) => re.test(hint))?.[0] ?? null;

  // yakin = ada sumber independen yang cocok; total yang hanya "diturunkan" dari jumlah item bukan bukti (melingkar)
  const agree = (v: number | null) => v !== null && (v === derived || v === itemsSum);
  const totalCheck: ParsedReceipt["totalCheck"] =
    total === null ? "none"
    : keywordTotal !== null ? (corrected || corroborated || (anchor !== null && total === anchor && support(anchor) >= 2) || agree(keywordTotal) ? "verified" : strongOnes.length ? "keyword" : "guess")
    : derived && total === derived ? (itemsSum === derived ? "verified" : "keyword")
    : "guess";
  return { merchant: merchant || null, date: findDate(text, now), total, items: items.slice(0, 40), paymentMethod, categoryName, isTransferProof, totalCheck };
}
