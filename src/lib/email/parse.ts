/**
 * Pembaca email notifikasi bank (fungsi murni, tanpa jaringan).
 * Aturannya UMUM: belum dicocokkan dengan email asli tiap bank, jadi semua hasil wajib diperiksa pengguna.
 * Daftar domain pengirim juga belum diverifikasi terhadap email asli.
 */
export const BANK_DOMAINS: Record<string, string> = {
  "bca.co.id": "BCA", "klikbca.com": "BCA", "bankmandiri.co.id": "Mandiri", "bri.co.id": "BRI", "bni.co.id": "BNI",
  "cimbniaga.co.id": "CIMB Niaga", "jago.com": "Bank Jago", "seabank.co.id": "SeaBank", "gopay.co.id": "GoPay",
  "ovo.id": "OVO", "dana.id": "DANA",
};

/** Nama bank hanya bila domain pengirim persis salah satu di atas (atau subdomainnya). */
export function bankFor(from: string): { bank: string; address: string } | null {
  const address = (/<([^<>]*)>\s*$/.exec(from)?.[1] ?? from).trim().toLowerCase();
  const host = address.split("@")[1] ?? "";
  const domain = Object.keys(BANK_DOMAINS).find((d) => host === d || host.endsWith("." + d));
  return domain ? { bank: BANK_DOMAINS[domain], address } : null;
}

export interface MailPart { mimeType?: string; body?: { data?: string }; parts?: MailPart[] }

function findPart(p: MailPart, mime: string): string | null {
  if (p.mimeType === mime && p.body?.data) return Buffer.from(p.body.data, "base64url").toString("utf8");
  for (const c of p.parts ?? []) { const t = findPart(c, mime); if (t) return t; }
  return null;
}

export function htmlToText(html: string): string {
  return html.replace(/<(style|script|head)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<\/(tr|p|div|li|h\d|table)>|<br\s*\/?>/gi, "\n").replace(/<\/t[dh]>/gi, " ").replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/gi, " ").replace(/&amp;/gi, "&").replace(/&lt;/gi, "<").replace(/&gt;/gi, ">")
    .replace(/[ \t ]+/g, " ").replace(/ ?\n[\n ]*/g, "\n").trim();
}

export function messageText(payload: MailPart): string {
  const plain = findPart(payload, "text/plain");
  if (plain?.trim()) return plain;
  const html = findPart(payload, "text/html");
  return html ? htmlToText(html) : "";
}

/** "150.000,00" atau "150,000.00" → 150000. */
export function toAmount(s: string): number | null {
  const m = /^([\d.,]*?)([.,]\d{2})?$/.exec(s.replace(/[.,]+$/, ""));
  if (!m) return null;
  const n = Number(m[1].replace(/[.,]/g, "") + (m[2] ? "." + m[2].slice(1) : ""));
  return Number.isFinite(n) && n > 0 && n <= 999_999_999_999 ? n : null;
}

const MONEY = /(?:Rp\.?|IDR)\s*([\d.,]+)/gi;

function findAmount(text: string): number | null {
  const labelled = /(?:jumlah|nominal|total(?: bayar| pembayaran| transaksi)?|amount)\b[^\n\d]{0,30}?(?:Rp\.?|IDR)\s*([\d.,]+)/i.exec(text);
  if (labelled) return toAmount(labelled[1]);
  const found = new Set<number>();
  for (const m of text.matchAll(MONEY)) {
    // saldo, limit, dan biaya bukan nominal transaksi
    if (/(saldo|balance|limit|biaya|fee)[^\n]{0,20}$/i.test(text.slice(Math.max(0, m.index - 40), m.index))) continue;
    const n = toAmount(m[1]);
    if (n) found.add(n);
  }
  return found.size === 1 ? [...found][0] : null; // lebih dari satu angka: biarkan pengguna yang mengisi
}

const MONTHS = ["jan", "feb", "mar", "apr", "me|may", "jun", "jul", "ag|aug", "sep", "ok|oct", "nov", "de"];

/** Tanggal pada isi email (dianggap WIB); null bila tidak ditemukan atau tidak masuk akal terhadap waktu terima. */
function findDate(text: string, received: Date): Date | null {
  const m = /\b(\d{1,2})[ \/-](\d{1,2}|[A-Za-z]{3,9})[ \/-](\d{4})\b(?:[^\n\d]{0,8}(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?)?/.exec(text);
  if (!m) return null;
  const month = /^\d+$/.test(m[2]) ? Number(m[2]) : MONTHS.findIndex((p) => new RegExp(`^(${p})`, "i").test(m[2])) + 1;
  const pad = (n: number) => String(n).padStart(2, "0");
  const d = new Date(`${m[3]}-${pad(month)}-${pad(Number(m[1]))}T${pad(Number(m[4] ?? 12))}:${pad(Number(m[5] ?? 0))}:${pad(Number(m[6] ?? 0))}+07:00`);
  const age = received.getTime() - d.getTime();
  return Number.isNaN(d.getTime()) || age < -86_400_000 || age > 14 * 86_400_000 ? null : d;
}

const OUT = /(pembayaran|pembelian|transaksi debit|debet|transfer ke|penarikan|tarik tunai|top ?up|qris|transaksi kartu)/i;
const IN = /(dana masuk|uang masuk|anda menerima|telah menerima|transfer dari|transfer masuk|dikreditkan|cashback|refund|pengembalian dana)/i;

export interface ParsedEmail {
  status: "needs_review" | "failed" | "ignored";
  kind: "income" | "expense" | null;
  amount: number | null;
  occurredAt: Date;
  merchant: string | null;
  reference: string | null;
  last4: string | null;
}

export function parseBankEmail(mail: { subject: string; text: string; received: Date }): ParsedEmail {
  const text = `${mail.subject}\n${mail.text}`.slice(0, 20_000);
  const none: ParsedEmail = { status: "ignored", kind: null, amount: null, occurredAt: mail.received, merchant: null, reference: null, last4: null };
  // kode sekali pakai: jangan simpan apa pun darinya
  if (/\b(OTP|kode verifikasi|verification code|one[- ]time)\b/i.test(mail.subject)) return none;

  const amount = findAmount(text);
  const incoming = IN.test(text), outgoing = OUT.test(text);
  const transactional = incoming || outgoing || /(transaksi|transaction|transfer)\b[^\n]{0,40}(berhasil|sukses|successful)/i.test(text);
  if (!transactional) return none; // promo dan pengumuman

  return {
    status: amount ? "needs_review" : "failed",
    kind: incoming === outgoing ? null : incoming ? "income" : "expense",
    amount,
    occurredAt: findDate(mail.text, mail.received) ?? mail.received,
    merchant: /(?:^|\n)\s*(?:nama )?(?:merchant|penerima|tujuan|toko)\b(?: name)?\s*[:\t]\s*([^\n]{2,80})/i.exec(text)?.[1].trim().slice(0, 120) ?? null,
    reference: /(?:no\.? ?ref(?:erensi)?|nomor referensi|reference (?:no\.?|number)|ref\.? no\.?|ID transaksi)\s*[:#]?\s*([A-Za-z0-9-]{6,60})/i.exec(text)?.[1] ?? null,
    last4: /(?:rekening|rek\.|kartu|card|account)[^\n]{0,40}?(?:\*|[xX•]{2,})[ -]?(\d{4})\b/i.exec(text)?.[1] ?? null,
  };
}

/** Penanda untuk mengenali notifikasi ganda atas transaksi yang sama. */
export function fingerprintSource(bank: string, p: ParsedEmail): string | null {
  if (!p.amount) return null;
  const when = p.reference ?? `${p.occurredAt.toISOString().slice(0, 16)}|${p.last4 ?? ""}`;
  return [bank, p.kind ?? "", p.amount, when].join("|");
}
