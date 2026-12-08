import "server-only";
import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { pkceChallenge } from "@/lib/oauth";
import { dedupeKey, parseBankEmail } from "@/lib/bank-email";
import { BANK_DOMAINS, bankSender, isTransactionMail, messageText, type MailPart } from "@/lib/email/gmail-message";
import { makeState, readState } from "@/lib/email/state";
import { rateLimited } from "@/lib/ai/gemini";
import { decryptKey, encryptKey } from "./ai-vault";
import { appUrl } from "./app-url";
import { getSessionUser, type SessionUser } from "./auth";
import { withUser } from "./db";
import { assertSameOrigin, errorResponse, HttpError } from "./http";

// Klien OAuth TERPISAH dari login Google web: scope gmail.readonly tergolong "restricted" dan tidak boleh mengganggu login.
// Endpoint dapat diganti lewat env hanya untuk pengujian dengan server Google tiruan.
const AUTH_URL = () => process.env.GMAIL_AUTH_URL || "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = () => process.env.GMAIL_TOKEN_URL || "https://oauth2.googleapis.com/token";
const REVOKE_URL = () => process.env.GMAIL_REVOKE_URL || "https://oauth2.googleapis.com/revoke";
const API_URL = () => process.env.GMAIL_API_URL || "https://gmail.googleapis.com/gmail/v1";
const SCOPE = "https://www.googleapis.com/auth/gmail.readonly";
const secret = () => process.env.EMAIL_TOKEN_SECRET ?? "";
const MAX_PER_SYNC = 25;

export const gmailAvailable = () =>
  !!process.env.GMAIL_CLIENT_ID && !!process.env.GMAIL_CLIENT_SECRET && secret().length >= 32 && process.env.VERCEL_ENV !== "preview";
export const redirectUri = () => `${appUrl()}/api/email-integrations/gmail/callback`;

/** Rute milik AKUN yang login (bukan ruang aktif): kotak surat bersifat pribadi. */
export function personal<P = Record<string, string>>(fn: (c: { req: Request; user: SessionUser; params: P }) => Promise<unknown>) {
  return async (req: Request, ctx: { params: Promise<P> }) => {
    try {
      assertSameOrigin(req);
      const user = await getSessionUser();
      if (!user) throw new HttpError(401, "Silakan masuk terlebih dahulu.");
      const out = await fn({ req, user, params: await (ctx?.params ?? Promise.resolve({} as P)) });
      return NextResponse.json(out ?? { ok: true }, { headers: { "cache-control": "no-store" } });
    } catch (e) { return await errorResponse(e); }
  };
}

function assertAvailable() {
  if (!gmailAvailable()) throw new HttpError(501, "Integrasi Gmail belum diaktifkan di server.");
}

export function authorizationUrl(userId: string): string {
  assertAvailable();
  const { state, verifier } = makeState(secret(), userId);
  const u = new URL(AUTH_URL());
  u.search = new URLSearchParams({
    client_id: process.env.GMAIL_CLIENT_ID!, redirect_uri: redirectUri(), response_type: "code", scope: SCOPE, state,
    code_challenge: pkceChallenge(verifier), code_challenge_method: "S256", access_type: "offline", prompt: "consent",
  }).toString();
  return u.toString();
}

async function token(params: Record<string, string>) {
  const res = await fetch(TOKEN_URL(), {
    method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: process.env.GMAIL_CLIENT_ID!, client_secret: process.env.GMAIL_CLIENT_SECRET!, ...params }),
  });
  const json = (await res.json().catch(() => ({}))) as { access_token?: string; refresh_token?: string; error?: string };
  return { ...json, ok: res.ok };
}

async function api<T>(accessToken: string, path: string): Promise<T> {
  const res = await fetch(API_URL() + path, { headers: { authorization: `Bearer ${accessToken}` } });
  if (!res.ok) throw new HttpError(502, "Gmail tidak dapat dihubungi. Coba lagi nanti.");
  return (await res.json()) as T;
}

export async function connect(userId: string, code: string, state: string) {
  assertAvailable();
  const verifier = readState(secret(), state, userId);
  if (!verifier) throw new HttpError(400, "Permintaan sambung Gmail tidak valid atau sudah kedaluwarsa. Coba lagi.");
  const t = await token({ code, redirect_uri: redirectUri(), grant_type: "authorization_code", code_verifier: verifier });
  if (!t.ok || !t.access_token || !t.refresh_token) throw new HttpError(400, "Google menolak permintaan sambung Gmail.");
  const profile = await api<{ emailAddress: string }>(t.access_token, "/users/me/profile");
  await withUser(userId, (q) => q(
    `insert into email_connections (email, token_enc) values ($1, $2)
     on conflict (user_id) do update set email = excluded.email, token_enc = excluded.token_enc, needs_reconnect = false`,
    [profile.emailAddress, encryptKey(t.refresh_token!, userId, secret())]));
}

async function refreshToken(userId: string): Promise<string | null> {
  const rows = await withUser(userId, (q) => q<{ token_enc: string }>("select token_enc from email_connections"));
  if (!rows[0]) return null;
  try { return decryptKey(rows[0].token_enc, userId, secret()); } catch { return ""; }
}

/** Mencabut izin di Google (bila bisa) lalu menghapus token. */
export async function disconnect(userId: string): Promise<{ revoked: boolean }> {
  const refresh = secret().length >= 32 ? await refreshToken(userId) : "";
  let revoked = false;
  if (refresh) {
    revoked = await fetch(REVOKE_URL(), { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ token: refresh }) })
      .then((r) => r.ok, () => false);
  }
  await withUser(userId, (q) => q("delete from email_connections"));
  return { revoked };
}

/** Menghapus draf kotak masuk yang berasal dari Gmail akun ini. ID pesan tetap disimpan agar tidak diimpor lagi. */
export async function deleteImportData(userId: string) {
  const rows = await withUser(userId, (q) => q<{ space_id: string; item_id: string }>(
    "select space_id, item_id from gmail_messages where item_id is not null"));
  for (const space of new Set(rows.map((r) => r.space_id))) {
    await withUser(space, (q) => q("delete from inbox_items where id = any($1::uuid[]) and source = 'gmail'",
      [rows.filter((r) => r.space_id === space).map((r) => r.item_id)]), userId);
  }
  await withUser(userId, (q) => q("update gmail_messages set space_id = null, item_id = null"));
}

interface Message { id: string; internalDate: string; payload: MailPart & { headers?: { name: string; value: string }[] } }

/**
 * Sinkronisasi manual: email terbaru dari pengirim bank menjadi draf di kotak masuk ruang yang sedang aktif
 * (sama seperti tempel manual). Tidak ada sinkronisasi latar belakang, dan isi email tidak disimpan.
 */
export async function sync(user: SessionUser): Promise<{ added: number; unread: number; more: boolean }> {
  assertAvailable();
  if (user.household?.role === "member" && user.household.permissions.transactions === "view") {
    throw new HttpError(403, "Anda hanya dapat melihat bagian ini. Minta pemilik data mengubah izin di Pengaturan > Akun gabungan.");
  }
  if (rateLimited(`mail:${user.id}`, 6)) throw new HttpError(429, "Terlalu banyak permintaan. Coba lagi sebentar.");
  const refresh = await refreshToken(user.id);
  if (refresh === null) throw new HttpError(400, "Gmail belum disambungkan.");
  const t = refresh ? await token({ refresh_token: refresh, grant_type: "refresh_token" }) : { ok: false, error: "invalid_grant", access_token: undefined };
  if (!t.ok || !t.access_token) {
    if (t.error !== "invalid_grant") throw new HttpError(502, "Gmail tidak dapat dihubungi. Coba lagi nanti.");
    await withUser(user.id, (q) => q("update email_connections set needs_reconnect = true"));
    throw new HttpError(409, "Izin Gmail sudah berakhir. Sambungkan ulang.", "reconnect");
  }

  const search = `from:(${BANK_DOMAINS.join(" OR ")}) newer_than:30d`;
  const list = await api<{ messages?: { id: string }[] }>(t.access_token, `/users/me/messages?maxResults=200&q=${encodeURIComponent(search)}`);
  const ids = (list.messages ?? []).map((m) => m.id);
  const known = new Set((await withUser(user.id, (q) => q<{ message_id: string }>(
    "select message_id from gmail_messages where message_id = any($1)", [ids]))).map((r) => r.message_id));
  const fresh = ids.filter((id) => !known.has(id));

  let added = 0, unread = 0;
  for (const id of fresh.slice(0, MAX_PER_SYNC)) {
    const m = await api<Message>(t.access_token, `/users/me/messages/${encodeURIComponent(id)}?format=full`);
    const header = (name: string) => m.payload.headers?.find((h) => h.name.toLowerCase() === name)?.value ?? "";
    const sender = bankSender(header("from"));
    const subject = header("subject").slice(0, 300);
    const text = messageText(m.payload);
    const received = new Date(Number(m.internalDate));
    let itemId: string | null = null;
    if (sender && isTransactionMail(subject, text)) {
      const draft = parseBankEmail({ subject, body: text, sender, receivedAt: received });
      if (!draft) unread++;
      else {
        const hash = createHash("sha256").update(dedupeKey(sender, draft)).digest("hex");
        const [row] = await withUser(user.dataId, (q) => q<{ id: string }>(
          `insert into inbox_items (source, sender, subject, received_at, draft, dedupe_hash)
           values ('gmail', $1, $2, $3, $4::jsonb, $5) on conflict (user_id, dedupe_hash) do nothing returning id`,
          [sender.slice(0, 200), subject, received.toISOString(), JSON.stringify({ ...draft, occurredAt: draft.occurredAt.toISOString() }), hash]), user.id);
        itemId = row?.id ?? null;
        if (itemId) added++;
      }
    }
    await withUser(user.id, (q) => q("insert into gmail_messages (message_id, space_id, item_id) values ($1, $2, $3) on conflict do nothing",
      [id, itemId ? user.dataId : null, itemId]));
  }
  await withUser(user.id, (q) => q("update email_connections set last_sync_at = now(), needs_reconnect = false"));
  return { added, unread, more: fresh.length > MAX_PER_SYNC };
}

export async function status(userId: string) {
  const rows = await withUser(userId, (q) => q<{ email: string; last_sync_at: Date | null; needs_reconnect: boolean }>(
    "select email, last_sync_at, needs_reconnect from email_connections"));
  return { available: gmailAvailable(), connected: rows.length > 0, email: rows[0]?.email ?? null, last_sync_at: rows[0]?.last_sync_at ?? null, needs_reconnect: rows[0]?.needs_reconnect ?? false };
}
