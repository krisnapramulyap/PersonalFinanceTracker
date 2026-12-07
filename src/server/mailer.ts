import "server-only";
import { appendFile } from "node:fs/promises";
import nodemailer from "nodemailer";
import type { Locale } from "@/i18n/config";
import { makeT } from "@/i18n/translate";

export interface Mail { to: string; subject: string; text: string; html: string }

/** Pengirim: EMAIL_FROM, atau akun SMTP-nya sendiri, atau pengirim uji Resend. */
const fromAddress = () => process.env.EMAIL_FROM || (process.env.SMTP_USER ? `Smart Finance <${process.env.SMTP_USER}>` : "Smart Finance <onboarding@resend.dev>");

/**
 * Kirim email. Urutan penyedia:
 *  1. MAIL_OUTBOX_FILE (hanya uji/pengembangan): tulis JSON baris ke berkas.
 *  2. SMTP (SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS): mis. Gmail dengan "App Password"; bisa mengirim ke alamat mana pun tanpa domain sendiri.
 *  3. Resend (RESEND_API_KEY): ke alamat mana pun hanya bila domain pengirim sudah diverifikasi.
 * Mengembalikan false (dan mencatat alasannya di log) bila gagal.
 */
export async function sendMail(m: Mail): Promise<boolean> {
  const outbox = process.env.MAIL_OUTBOX_FILE;
  if (outbox) { await appendFile(outbox, JSON.stringify(m) + "\n"); return true; }

  if (process.env.SMTP_HOST) {
    try {
      const port = Number(process.env.SMTP_PORT) || 465;
      const transport = nodemailer.createTransport({
        host: process.env.SMTP_HOST, port, secure: process.env.SMTP_SECURE ? process.env.SMTP_SECURE === "true" : port === 465,
        auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS ?? "" } : undefined,
        connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 15_000,
        tls: process.env.SMTP_INSECURE_TLS === "true" ? { rejectUnauthorized: false } : undefined, // hanya untuk uji lokal
      });
      await transport.sendMail({ from: fromAddress(), to: m.to, subject: m.subject, text: m.text, html: m.html });
      return true;
    } catch (e) {
      console.error("[mailer] SMTP gagal:", (e as Error).message);
      return false;
    }
  }

  const key = process.env.RESEND_API_KEY;
  if (!key) { console.error("[mailer] Belum ada penyedia email (SMTP_HOST atau RESEND_API_KEY) — email tidak dikirim."); return false; }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify({ from: fromAddress(), to: [m.to], subject: m.subject, text: m.text, html: m.html }),
  });
  if (!res.ok) { console.error("[mailer] Resend gagal", res.status, (await res.text().catch(() => "")).slice(0, 300)); return false; }
  return true;
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export function resetEmail(to: string, link: string, locale: Locale = "id"): Mail {
  const t = makeT(locale);
  return {
    to,
    subject: t("mail.reset.subject"),
    text: `${t("mail.reset.intro")}\n\n${t("mail.reset.open")}\n${link}\n\n${t("mail.reset.ignore")}`,
    html: `<div style="font-family:system-ui,sans-serif;max-width:480px;margin:auto;color:#0f172a">
<h2 style="color:#47745D">Smart Finance</h2>
<p>${t("mail.reset.intro")}</p>
<p><a href="${esc(link)}" style="display:inline-block;background:#47745D;color:#fff;padding:12px 20px;border-radius:12px;text-decoration:none;font-weight:600">${t("mail.reset.button")}</a></p>
<p style="font-size:13px;color:#64748b">${t("mail.reset.note")}<br>${esc(link)}</p>
<p style="font-size:13px;color:#64748b">${t("mail.reset.ignore")}</p></div>`,
  };
}
