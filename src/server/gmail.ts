import "server-only";
import { createHash } from "node:crypto";
import { cookies } from "next/headers";
import { pkceChallenge, randomToken } from "@/lib/oauth";
import { parseBankEmail, redactSnippet } from "@/lib/bank-email";
import { parseGmailMessage, type GmailMessage } from "@/lib/gmail-message";
import { appUrl } from "./app-url";
import { decryptKey, encryptKey, vaultAvailable } from "./ai-vault";
import { withOwner, withUser } from "./db";
import { runBatch } from "@/lib/batch";

/**
 * Sambungan Gmail BACA-SAJA (scope gmail.readonly). Token penyegar disimpan terenkripsi (brankas yang sama dengan kunci Gemini).
 * Email hanya dibaca untuk dijadikan DRAF di kotak masuk; tidak ada transaksi tersimpan tanpa konfirmasi pengguna.
 * Endpoint dapat diganti lewat env hanya untuk pengujian dengan server Google tiruan.
 */
const AUTH_URL = () => process.env.GMAIL_AUTH_URL || "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = () => process.env.GMAIL_TOKEN_URL || "https://oauth2.googleapis.com/token";
const REVOKE_URL = () => process.env.GMAIL_REVOKE_URL || "https://oauth2.googleapis.com/revoke";
const API = () => process.env.GMAIL_API_BASE || "https://gmail.googleapis.com";
const SCOPE = "https://www.googleapis.com/auth/gmail.readonly";
export const GMAIL_COOKIE = "sft_gmail";
const clientId = () => process.env.GMAIL_CLIENT_ID || process.env.GOOGLE_CLIENT_ID || "";
const clientSecret = () => process.env.GMAIL_CLIENT_SECRET || process.env.GOOGLE_CLIENT_SECRET || "";
const QUERY = "newer_than:14d (transaksi OR pembayaran OR transfer OR payment OR debit OR kredit OR top-up OR \"top up\")";
const MAX_MESSAGES = 25;

export const gmailEnabled = () => !!clientId() && !!clientSecret() && vaultAvailable() && process.env.VERCEL_ENV !== "preview";
export const gmailRedirectUri = () => `${appUrl()}/api/inbox/connect/gmail/callback`;

export async function startGmail(): Promise<string> {
  const state = randomToken(), verifier = randomToken(48);
  (await cookies()).set(GMAIL_COOKIE, JSON.stringify({ state, verifier }), {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/api/inbox/connect/gmail", maxAge: 600,
  });
  const u = new URL(AUTH_URL());
  u.search = new URLSearchParams({
    client_id: clientId(), redirect_uri: gmailRedirectUri(), response_type: "code", scope: SCOPE, state,
    code_challenge: pkceChallenge(verifier), code_challenge_method: "S256", access_type: "offline", prompt: "consent",
  }).toString();
  return u.toString();
}

async function tokenCall(params: Record<string, string>): Promise<{ access_token?: string; refresh_token?: string; error?: string }> {
  const res = await fetch(TOKEN_URL(), {
    method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: clientId(), client_secret: clientSecret(), ...params }),
  });
  const json = (await res.json().catch(() => ({}))) as { access_token?: string; refresh_token?: string; error?: string };
  return res.ok ? json : { error: json.error || "token_failed" };
}

/** Menukar kode dengan token, lalu menyimpan token penyegar terenkripsi. Melempar Error berpesan aman bila gagal. */
export async function finishGmail(userId: string, code: string, state: string): Promise<{ email: string | null }> {
  const jar = await cookies();
  const raw = jar.get(GMAIL_COOKIE)?.value;
  jar.set(GMAIL_COOKIE, "", { path: "/api/inbox/connect/gmail", maxAge: 0 });
  let saved: { state: string; verifier: string };
  try { saved = JSON.parse(raw ?? ""); } catch { throw new Error("Sesi sambungan tidak ditemukan."); }
  if (!saved.state || saved.state !== state) throw new Error("State tidak valid.");
  const t = await tokenCall({ code, redirect_uri: gmailRedirectUri(), grant_type: "authorization_code", code_verifier: saved.verifier });
  if (!t.access_token) throw new Error("Google menolak permintaan.");
  if (!t.refresh_token) throw new Error("Google tidak memberi izin akses berkelanjutan. Cabut izin lama di akun Google lalu coba lagi.");
  const pr = await fetch(`${API()}/gmail/v1/users/me/profile`, { headers: { authorization: `Bearer ${t.access_token}` } });
  const email = pr.ok ? ((await pr.json().catch(() => ({}))) as { emailAddress?: string }).emailAddress ?? null : null;
  await withUser(userId, (q) => q(
    `insert into mail_connections (provider, email, refresh_ciphertext, status, last_error) values ('gmail', $1, $2, 'active', null)
     on conflict (user_id, provider) do update set email = excluded.email, refresh_ciphertext = excluded.refresh_ciphertext, status = 'active', last_error = null`,
    [email, encryptKey(t.refresh_token!, userId)]));
  return { email };
}

export interface MailStatus { available: boolean; connected: boolean; email: string | null; status: string | null; last_sync_at: string | null; last_error: string | null }

export async function mailStatus(userId: string): Promise<MailStatus> {
  const [c] = await withUser(userId, (q) => q<{ email: string | null; status: string; last_sync_at: string | null; last_error: string | null }>(
    "select email, status, last_sync_at, last_error from mail_connections where provider = 'gmail'"));
  return { available: gmailEnabled(), connected: !!c, email: c?.email ?? null, status: c?.status ?? null, last_sync_at: c?.last_sync_at ?? null, last_error: c?.last_error ?? null };
}

export async function disconnectGmail(userId: string): Promise<void> {
  const [c] = await withUser(userId, (q) => q<{ refresh_ciphertext: string }>("select refresh_ciphertext from mail_connections where provider = 'gmail'"));
  if (c) {
    try { await fetch(REVOKE_URL(), { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ token: decryptKey(c.refresh_ciphertext, userId) }) }); } catch { /* upaya terbaik */ }
  }
  await withUser(userId, (q) => q("delete from mail_connections where provider = 'gmail'"));
}

export type SyncResult = { ok: true; scanned: number; created: number } | { ok: false; reason: "not_connected" | "needs_reauth" | "failed" };

/** Membaca email bank terbaru → draf kotak masuk (idempoten per id pesan). */
export async function syncGmail(userId: string): Promise<SyncResult> {
  const [c] = await withUser(userId, (q) => q<{ refresh_ciphertext: string }>("select refresh_ciphertext from mail_connections where provider = 'gmail' and status = 'active'"));
  if (!c) {
    const [any] = await withUser(userId, (q) => q("select 1 from mail_connections where provider = 'gmail'"));
    return { ok: false, reason: any ? "needs_reauth" : "not_connected" };
  }
  let refresh: string;
  try { refresh = decryptKey(c.refresh_ciphertext, userId); } catch { return { ok: false, reason: "needs_reauth" }; }
  const t = await tokenCall({ grant_type: "refresh_token", refresh_token: refresh });
  if (!t.access_token) {
    const revoked = t.error === "invalid_grant";
    await withUser(userId, (q) => q("update mail_connections set status = $1, last_error = $2 where provider = 'gmail'", [revoked ? "needs_reauth" : "active", revoked ? "Izin dicabut atau kedaluwarsa." : "Gagal menyegarkan akses."]));
    return { ok: false, reason: revoked ? "needs_reauth" : "failed" };
  }
  const auth = { authorization: `Bearer ${t.access_token}` };
  try {
    const list = await fetch(`${API()}/gmail/v1/users/me/messages?${new URLSearchParams({ q: QUERY, maxResults: String(MAX_MESSAGES) })}`, { headers: auth });
    if (!list.ok) throw new Error(`list ${list.status}`);
    const ids = (((await list.json()) as { messages?: { id: string }[] }).messages ?? []).map((m) => m.id);
    const hashOf = (id: string) => createHash("sha256").update(`gmail|${id}`).digest("hex");
    const seen = ids.length ? await withUser(userId, (q) => q<{ dedupe_hash: string }>("select dedupe_hash from inbox_items where dedupe_hash = any($1::text[])", [ids.map(hashOf)])) : [];
    const known = new Set(seen.map((r) => r.dedupe_hash));
    let created = 0;
    for (const id of ids.filter((i) => !known.has(hashOf(i)))) {
      const mr = await fetch(`${API()}/gmail/v1/users/me/messages/${encodeURIComponent(id)}?format=full`, { headers: auth });
      if (!mr.ok) continue;
      const mail = parseGmailMessage((await mr.json()) as GmailMessage);
      const draft = parseBankEmail({ subject: mail.subject, body: mail.text, sender: mail.from, receivedAt: mail.receivedAt });
      if (!draft) continue;
      const rows = await withUser(userId, (q) => q(
        `insert into inbox_items (source, sender, subject, snippet, received_at, draft, dedupe_hash)
         values ('gmail', $1, $2, $3, $4, $5::jsonb, $6) on conflict (user_id, dedupe_hash) do nothing returning id`,
        [mail.from?.slice(0, 200) ?? null, mail.subject?.slice(0, 300) ?? null, redactSnippet(mail.text), mail.receivedAt ?? new Date(), JSON.stringify({ ...draft, occurredAt: draft.occurredAt.toISOString() }), hashOf(id)]));
      created += rows.length;
    }
    await withUser(userId, (q) => q("update mail_connections set last_sync_at = now(), last_error = null where provider = 'gmail'"));
    return { ok: true, scanned: ids.length, created };
  } catch (e) {
    console.error("[gmail]", (e as Error).message);
    await withUser(userId, (q) => q("update mail_connections set last_error = 'Gagal membaca email.' where provider = 'gmail'"));
    return { ok: false, reason: "failed" };
  }
}

/**
 * Dipanggil cron harian: membaca email bank terbaru untuk semua sambungan Gmail yang aktif → draf kotak masuk
 * (tetap tidak menyimpan transaksi). Yang paling lama belum dibaca didahulukan; dibatasi jumlah dan waktu.
 */
export async function syncAllGmail(): Promise<{ users: number; created: number; failed: number; skipped: number } | null> {
  if (!gmailEnabled()) return null;
  const rows = await withOwner((q) => q<{ user_id: string }>(
    "select user_id from mail_connections where provider = 'gmail' and status = 'active' order by coalesce(last_sync_at, 'epoch'::timestamptz) limit 50"));
  let created = 0;
  const r = await runBatch(rows.map((x) => x.user_id), async (id) => {
    const s = await syncGmail(id);
    if (s.ok) created += s.created;
    return s.ok;
  }, { max: 50, budgetMs: 40_000 });
  return { users: rows.length, created, failed: r.failed, skipped: r.skipped };
}
