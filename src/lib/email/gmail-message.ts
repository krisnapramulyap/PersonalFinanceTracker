/**
 * Fungsi murni untuk pesan Gmail. Pembacaan nominal dkk. memakai pengurai yang sama dengan tempel manual (`bank-email.ts`).
 * Daftar domain pengirim BELUM diverifikasi terhadap email asli.
 */
export const BANK_DOMAINS = [
  "bca.co.id", "klikbca.com", "bankmandiri.co.id", "bri.co.id", "bni.co.id", "cimbniaga.co.id", "jago.com",
  "seabank.co.id", "gopay.co.id", "ovo.id", "dana.id",
];

/** Alamat pengirim bila domainnya persis salah satu di atas (atau subdomainnya); selain itu null. */
export function bankSender(from: string): string | null {
  const address = (/<([^<>]*)>\s*$/.exec(from)?.[1] ?? from).trim().toLowerCase();
  const host = address.split("@")[1] ?? "";
  return BANK_DOMAINS.some((d) => host === d || host.endsWith("." + d)) ? address : null;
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

/** Kotak surat berisi juga OTP dan promo; hanya notifikasi transaksi yang diteruskan ke pengurai. */
export function isTransactionMail(subject: string, text: string): boolean {
  if (/\b(OTP|kode verifikasi|verification code|one[- ]time)\b/i.test(subject)) return false;
  return /(pembayaran|pembelian|transaksi debit|debet|didebet|dikreditkan|transfer (ke|dari|masuk|keluar|berhasil)|penarikan|tarik tunai|top ?up|qris|transaksi kartu|dana masuk|uang masuk|anda menerima|telah menerima|refund|pengembalian dana|(transaksi|transaction)\b[^\n]{0,40}(berhasil|sukses|successful))/i
    .test(`${subject}\n${text}`);
}
