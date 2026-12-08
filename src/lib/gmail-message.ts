/** Mengurai pesan Gmail API (format=full) menjadi teks polos. MURNI (tanpa jaringan) agar mudah diuji. */
export interface GmailPart { mimeType?: string; filename?: string; body?: { data?: string; size?: number }; parts?: GmailPart[]; headers?: { name: string; value: string }[] }
export interface GmailMessage { id: string; internalDate?: string; snippet?: string; payload?: GmailPart }
export interface ParsedMail { subject: string | null; from: string | null; receivedAt: Date | null; text: string }

const dec = (d?: string) => (d ? Buffer.from(d, "base64url").toString("utf8") : "");

export function htmlToText(html: string): string {
  return html
    .replace(/<(style|script)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<br\s*\/?>|<\/(p|div|tr|li|h\d)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ").replace(/&amp;/gi, "&").replace(/&lt;/gi, "<").replace(/&gt;/gi, ">").replace(/&quot;/gi, '"').replace(/&#39;/g, "'")
    .replace(/[ \t\f\v]+/g, " ").replace(/\s*\n\s*/g, "\n").trim();
}

function collect(p: GmailPart | undefined, out: { plain: string[]; html: string[] }) {
  if (!p) return;
  if (p.filename) return; // lampiran diabaikan
  if (p.mimeType === "text/plain" && p.body?.data) out.plain.push(dec(p.body.data));
  else if (p.mimeType === "text/html" && p.body?.data) out.html.push(dec(p.body.data));
  for (const c of p.parts ?? []) collect(c, out);
}

export function parseGmailMessage(m: GmailMessage): ParsedMail {
  const h = (n: string) => m.payload?.headers?.find((x) => x.name.toLowerCase() === n)?.value ?? null;
  const out = { plain: [] as string[], html: [] as string[] };
  collect(m.payload, out);
  const text = (out.plain.join("\n").trim() || htmlToText(out.html.join("\n")) || m.snippet || "").slice(0, 20_000);
  const ms = Number(m.internalDate);
  return { subject: h("subject"), from: h("from"), receivedAt: Number.isFinite(ms) && ms > 0 ? new Date(ms) : null, text };
}
