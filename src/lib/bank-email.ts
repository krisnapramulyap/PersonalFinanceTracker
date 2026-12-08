/**
 * Pengurai email/notifikasi bank & dompet digital (Phase 9). MURNI: teks masuk → draf transaksi yang masih HARUS dikonfirmasi pengguna.
 * Tidak pernah menyimpan transaksi sendiri. Heuristik untuk format umum bank Indonesia; bila ragu, hasilnya ditandai `uncertain`.
 */
export interface BankEmailInput { subject?: string | null; body: string; sender?: string | null; receivedAt?: Date | null }
export interface BankEmailDraft {
  kind: "expense" | "income";
  amount: number;
  merchant: string | null;
  description: string;
  occurredAt: Date;
  bank: string | null;
  reference: string | null;
  /** arah transaksi tidak pasti (tidak ada kata kunci jelas) */
  uncertain: boolean;
}

const BANKS: [string, RegExp][] = [
  ["BCA", /\bbca\b|klikbca|myBCA/i], ["Mandiri", /mandiri|livin/i], ["BNI", /\bbni\b/i], ["BRI", /\bbri\b|brimo/i],
  ["CIMB Niaga", /cimb/i], ["Jago", /\bjago\b/i], ["GoPay", /gopay|gojek/i], ["OVO", /\bovo\b/i], ["DANA", /\bdana\b(?!\s*(masuk|keluar))/i],
  ["ShopeePay", /shopeepay|spaylater/i], ["blu", /\bblu\b/i], ["Permata", /permata/i], ["Danamon", /danamon/i], ["SeaBank", /seabank/i], ["Jenius", /jenius|btpn/i],
];
const OUT_RE = /\b(debit|didebet|pembayaran|pembelian|bayar|membayar|belanja|transaksi (?:berhasil|kartu)|transfer (?:keluar|berhasil|dana berhasil)|penarikan|tarik tunai|dikirim|pengeluaran|payment|purchase|paid|charged)\b/gi;
const IN_RE = /\b(kredit|dikreditkan|dana masuk|transfer masuk|penerimaan|diterima|menerima|top[- ]?up berhasil|setoran|refund|pengembalian|cashback|gaji|received|deposit)\b/gi;
const MONTHS: Record<string, number> = { jan: 0, feb: 1, mar: 2, apr: 3, mei: 4, may: 4, jun: 5, jul: 6, agu: 7, agt: 7, aug: 7, sep: 8, okt: 9, oct: 9, nov: 10, des: 11, dec: 11 };

/** "1.250.000,00" / "1,250,000.00" / "150000" → angka. Null bila tidak masuk akal. */
export function parseMoney(raw: string): number | null {
  let s = raw.replace(/[^\d.,]/g, "").replace(/[.,]+$/, "");
  if (!s) return null;
  const lastSep = Math.max(s.lastIndexOf("."), s.lastIndexOf(","));
  if (lastSep >= 0) {
    const tail = s.slice(lastSep + 1);
    const sepCount = (s.match(/[.,]/g) ?? []).length;
    if (tail.length <= 2 && (sepCount === 1 || s.indexOf(".") !== s.lastIndexOf(".") || s.indexOf(",") !== s.lastIndexOf(",") || /[.,]\d{3}[.,]\d{1,2}$/.test(s))) {
      s = s.slice(0, lastSep).replace(/[.,]/g, "") + "." + tail;      // desimal
    } else {
      s = s.replace(/[.,]/g, "");                                       // pemisah ribuan
    }
  }
  const n = Number(s);
  return Number.isFinite(n) && n > 0 && n < 1e13 ? Math.round(n * 100) / 100 : null;
}

const AMOUNT_RE = /(?:Rp\.?|IDR)\s*([0-9][0-9.,]*)/gi;
const GOOD = /(nominal|jumlah|total|sebesar|senilai|transaksi|pembayaran|transfer|amount|bayar|membayar|pembelian|penarikan)/i;
const BAD = /(saldo|biaya|fee|admin|limit|sisa|balance|cashback|diskon|pajak)/i;

function pickAmount(text: string): number | null {
  let best: { v: number; score: number } | null = null;
  for (const m of text.matchAll(AMOUNT_RE)) {
    const v = parseMoney(m[1]);
    if (!v) continue;
    const ctx = text.slice(Math.max(0, (m.index ?? 0) - 40), m.index ?? 0);
    const score = (GOOD.test(ctx) ? 2 : 0) - (BAD.test(ctx) ? 3 : 0) - (m.index ?? 0) / 100000;
    if (!best || score > best.score) best = { v, score };
  }
  return best && best.score > -2.5 ? best.v : null;
}

function pickDate(text: string, fallback: Date): Date {
  const mk = (y: number, mo: number, d: number, h = 0, mi = 0) => {
    const dt = new Date(Date.UTC(y, mo, d, h - 7, mi)); // WIB (UTC+7)
    return dt.getUTCMonth() === (((mo % 12) + 12) % 12) && dt.getTime() <= Date.now() + 86_400_000 && dt.getTime() > Date.now() - 400 * 86_400_000 ? dt : null;
  };
  const num = /(\d{1,2})[/-](\d{1,2})[/-](\d{4})(?:[ T,]+(?:pukul\s*)?(\d{1,2})[:.](\d{2}))?/.exec(text);
  if (num) { const d = mk(+num[3], +num[2] - 1, +num[1], num[4] ? +num[4] : 12, num[5] ? +num[5] : 0); if (d) return d; }
  const word = /(\d{1,2})\s+([A-Za-z]{3,9})\.?\s+(\d{4})(?:[ ,]+(?:pukul\s*)?(\d{1,2})[:.](\d{2}))?/.exec(text);
  if (word && MONTHS[word[2].slice(0, 3).toLowerCase()] !== undefined) {
    const d = mk(+word[3], MONTHS[word[2].slice(0, 3).toLowerCase()], +word[1], word[4] ? +word[4] : 12, word[5] ? +word[5] : 0);
    if (d) return d;
  }
  return fallback;
}

const clean = (s: string) => s.replace(/\s+/g, " ").replace(/[\s:;,.\-–]+$/, "").trim();
function pickMerchant(text: string, income: boolean): string | null {
  const pats = income
    ? [/(?:dari|from|pengirim)\s*[:\-]?\s*([A-Za-z0-9][^\n\r]{2,50}?)(?=\s+(?:pada|tanggal|sebesar|dengan|rp|idr|ref|no\b)|[\n\r.,]|$)/i]
    : [/merchant(?: name)?\s*[:\-]\s*([^\n\r]{2,50})/i, /(?:\bdi\b|\bat\b)\s+([A-Z0-9][^\n\r]{2,50}?)(?=\s+(?:pada|tanggal|sebesar|dengan|rp|idr|ref|on)\b|[\n\r.,]|$)/, /(?:\bke(?:pada)?\b|\bto\b|penerima)\s*[:\-]?\s*([A-Za-z0-9][^\n\r]{2,50}?)(?=\s+(?:pada|tanggal|sebesar|dengan|rp|idr|ref|no\b|on\b)|[\n\r.,]|$)/i];
  for (const re of pats) {
    const m = re.exec(text);
    const v = m && clean(m[1]);
    if (v && v.length >= 2 && !/^\d+$/.test(v) && !/^(anda|kamu|akun|rekening|saldo)\b/i.test(v)) return v.slice(0, 60);
  }
  return null;
}

/** Hasilkan draf dari satu email/notifikasi; null bila tidak ada nominal yang bisa dipercaya. */
export function parseBankEmail(input: BankEmailInput): BankEmailDraft | null {
  const subject = (input.subject ?? "").trim();
  const text = `${subject}\n${input.body}`.slice(0, 20_000);
  const amount = pickAmount(text);
  if (!amount) return null;

  const outHits = (text.match(OUT_RE) ?? []).length;
  const inHits = (text.match(IN_RE) ?? []).length;
  const uncertain = outHits === inHits;
  const income = inHits > outHits;
  const bank = BANKS.find(([, re]) => re.test(`${input.sender ?? ""} ${text}`))?.[0] ?? null;
  const merchant = pickMerchant(text, income);
  const ref = /(?:no\.?\s*ref(?:erensi)?|ref(?:erence)?(?:\s*no)?|nomor referensi)\s*[:#.\-]?\s*([A-Z0-9]{6,})/i.exec(text)?.[1] ?? null;
  const occurredAt = pickDate(text, input.receivedAt ?? new Date());
  const description = (merchant ?? subject ?? "").slice(0, 120) || (income ? "Dana masuk" : "Pembayaran");
  return { kind: income ? "income" : "expense", amount, merchant, description, occurredAt, bank, reference: ref, uncertain };
}

/** Penanda duplikat kotak masuk: notifikasi yang sama (pengirim, nominal, menit, referensi/merchant, arah). */
export const dedupeKey = (sender: string | null | undefined, d: BankEmailDraft) =>
  [sender ?? "", d.amount, d.occurredAt.toISOString().slice(0, 16), d.reference ?? d.merchant ?? "", d.kind].join("|");

/** Samarkan deretan angka panjang (no. rekening/kartu) sebelum cuplikan disimpan. */
export const redactSnippet = (s: string, max = 600) =>
  s.replace(/\b(\d{4})[\d -]{6,}(\d{4})\b/g, "$1••••$2").replace(/\s+/g, " ").trim().slice(0, max);
