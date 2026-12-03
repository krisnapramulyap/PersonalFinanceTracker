import "server-only";
import { appendFile } from "node:fs/promises";

export interface Mail { to: string; subject: string; text: string; html: string }

/**
 * Kirim email lewat Resend (RESEND_API_KEY, EMAIL_FROM). Tanpa kunci: email tidak terkirim.
 * MAIL_OUTBOX_FILE (hanya untuk pengujian/pengembangan) menulis email sebagai JSON baris ke berkas, bukan mengirim.
 */
export async function sendMail(m: Mail): Promise<boolean> {
  const outbox = process.env.MAIL_OUTBOX_FILE;
  if (outbox) { await appendFile(outbox, JSON.stringify(m) + "\n"); return true; }
  const key = process.env.RESEND_API_KEY;
  if (!key) { console.error("[mailer] RESEND_API_KEY belum diset — email tidak dikirim."); return false; }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify({ from: process.env.EMAIL_FROM || "Smart Finance <onboarding@resend.dev>", to: [m.to], subject: m.subject, text: m.text, html: m.html }),
  });
  if (!res.ok) { console.error("[mailer] Resend gagal", res.status, (await res.text().catch(() => "")).slice(0, 300)); return false; }
  return true;
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export function resetEmail(to: string, link: string): Mail {
  return {
    to,
    subject: "Atur ulang kata sandi Smart Finance",
    text: `Kami menerima permintaan untuk mengatur ulang kata sandi akun Anda.\n\nBuka tautan ini (berlaku 1 jam, sekali pakai):\n${link}\n\nJika Anda tidak memintanya, abaikan email ini — kata sandi Anda tidak berubah.`,
    html: `<div style="font-family:system-ui,sans-serif;max-width:480px;margin:auto;color:#0f172a">
<h2 style="color:#059669">Smart Finance</h2>
<p>Kami menerima permintaan untuk mengatur ulang kata sandi akun Anda.</p>
<p><a href="${esc(link)}" style="display:inline-block;background:#059669;color:#fff;padding:12px 20px;border-radius:12px;text-decoration:none;font-weight:600">Atur ulang kata sandi</a></p>
<p style="font-size:13px;color:#64748b">Tautan berlaku 1 jam dan hanya bisa dipakai sekali. Jika tombol tidak berfungsi, salin tautan ini:<br>${esc(link)}</p>
<p style="font-size:13px;color:#64748b">Jika Anda tidak memintanya, abaikan email ini — kata sandi Anda tidak berubah.</p></div>`,
  };
}
