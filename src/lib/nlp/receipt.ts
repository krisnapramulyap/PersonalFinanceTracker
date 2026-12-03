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
  m = text.toLowerCase().match(/\b(\d{1,2})\s+(jan(?:uari)?|feb(?:ruari)?|mar(?:et)?|apr(?:il)?|mei|may|jun[i]?|jul[i]?|agu(?:stus)?|agt|aug|sep(?:t(?:ember)?)?|okt(?:ober)?|oct|nov(?:ember)?|des(?:ember)?|dec)[a-z]*\.?\s+(\d{2,4})\b/);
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

const TOTAL_RE = /\b(grand\s*total|total\s*bayar|total\s*belanja|total\s*pembayaran|total\s*tagihan|jumlah\s*bayar|jumlah\s*total|total\s*due|amount\s*due|balance\s*due|total|jumlah|tagihan|amount|nominal|bayar)\b/i;
const NOT_TOTAL_RE = /\b(sub\s*total|subtotal|kembali|kembalian|change|tunai|cash|diskon|discount|ppn|pajak|tax|service|hemat|potongan|dpp)\b/i;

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

export function parseReceiptText(text: string, now: Date = new Date()): ParsedReceipt {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const lower = text.toLowerCase();
  const isTransferProof = /\b(transfer berhasil|transfer successful|transaction successful|transfer receipt|reference no|beneficiary|transaksi berhasil|bukti transfer|berhasil transfer|bi-fast|bifast|no\.?\s*ref|nomor referensi|rekening tujuan|penerima)\b/i.test(text);

  // total
  let total: number | null = null;
  const candidates: { value: number; strong: boolean }[] = [];
  for (const line of lines) {
    if (!TOTAL_RE.test(line)) continue;
    const nums = (line.match(/(?:rp\.?\s*)?\d[\d.,]*/gi) ?? []).map(parseMoney).filter((n): n is number => !!n && n >= 100);
    if (!nums.length) continue;
    const strong = !NOT_TOTAL_RE.test(line) && /\b(grand\s*total|total|jumlah|tagihan|nominal|amount\s*due|balance\s*due)\b/i.test(line);
    candidates.push({ value: nums[nums.length - 1], strong });
  }
  const strongOnes = candidates.filter((c) => c.strong);
  if (strongOnes.length) total = Math.max(...strongOnes.map((c) => c.value));
  else if (candidates.length) total = Math.max(...candidates.map((c) => c.value));
  if (total === null) {
    const all = (text.match(/(?:rp\.?\s*)?\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{2})?|\brp\.?\s*\d+/gi) ?? []).map(parseMoney).filter((n): n is number => !!n);
    if (all.length) total = Math.max(...all);
  }

  // item: "NAMA  2 x 15.000  30.000" | "NAMA  30.000" | "2 NAMA 30.000"
  const items: ReceiptItem[] = [];
  for (const line of lines) {
    if (TOTAL_RE.test(line) || NOT_TOTAL_RE.test(line) || /\b(no\.?|tanggal|tgl|date|cashier|receipt|invoice|phone|address|kasir|struk|nota|telp|npwp|alamat|jl\.?)\b/i.test(line)) continue;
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

  // toko: baris pertama yang berisi huruf & bukan tanggal/alamat/telepon
  let merchant: string | null = null;
  for (const line of lines.slice(0, 6)) {
    if (/\d{2}[\/\-.]\d{2}/.test(line) || /\b(jl\.?|jalan|telp|tel\.?|npwp|www|http)\b/i.test(line)) continue;
    const letters = (line.match(/\p{L}/gu) ?? []).length;
    if (letters >= 3 && letters / line.length > 0.5) { merchant = line.replace(/[^\p{L}0-9&'.\- ]/gu, "").trim(); break; }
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

  return { merchant: merchant || null, date: findDate(text, now), total, items: items.slice(0, 40), paymentMethod, categoryName, isTransferProof };
}
