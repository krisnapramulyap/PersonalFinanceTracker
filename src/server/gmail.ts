import "server-only";
import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { pkceChallenge } from "@/lib/oauth";
import { bankFor, BANK_DOMAINS, fingerprintSource, messageText, parseBankEmail, type MailPart } from "@/lib/email/parse";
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

/** Menghapus isi hasil bacaan. Hanya ID pesan yang tersisa agar email yang sama tidak diimpor lagi. */
export async function deleteImportData(userId: string) {
  await withUser(userId, async (q) => {
    await q(`update email_imports set status = case when status = 'confirmed' then status else 'ignored' end,
             bank = null, sender = null, subject = null, kind = null, amount = null, occurred_at = null,
             merchant = null, reference = null, last4 = null, fingerprint = null`);
    await q("delete from email_account_map");
  });
}

interface Message { id: string; internalDate: string; payload: MailPart & { headers?: { name: string; value: string }[] } }

/** Sinkronisasi manual: membaca email terbaru dari pengirim bank yang dikenal. Tidak ada sinkronisasi latar belakang. */
export async function sync(userId: string): Promise<{ added: number; more: boolean }> {
  assertAvailable();
  if (rateLimited(`mail:${userId}`, 6)) throw new HttpError(429, "Terlalu banyak permintaan. Coba lagi sebentar.");
  const refresh = await refreshToken(userId);
  if (refresh === null) throw new HttpError(400, "Gmail belum disambungkan.");
  const t = refresh ? await token({ refresh_token: refresh, grant_type: "refresh_token" }) : { ok: false, error: "invalid_grant", access_token: undefined };
  if (!t.ok || !t.access_token) {
    if (t.error !== "invalid_grant") throw new HttpError(502, "Gmail tidak dapat dihubungi. Coba lagi nanti.");
    await withUser(userId, (q) => q("update email_connections set needs_reconnect = true"));
    throw new HttpError(409, "Izin Gmail sudah berakhir. Sambungkan ulang.", "reconnect");
  }

  const q_ = `from:(${Object.keys(BANK_DOMAINS).join(" OR ")}) newer_than:30d`;
  const list = await api<{ messages?: { id: string }[] }>(t.access_token, `/users/me/messages?maxResults=200&q=${encodeURIComponent(q_)}`);
  const ids = (list.messages ?? []).map((m) => m.id);
  const known = new Set((await withUser(userId, (q) => q<{ message_id: string }>(
    "select message_id from email_imports where message_id = any($1)", [ids]))).map((r) => r.message_id));
  const fresh = ids.filter((id) => !known.has(id));

  let added = 0;
  // dari yang terlama, supaya notifikasi kedua yang ditandai sebagai duplikat
  for (const id of fresh.slice(0, MAX_PER_SYNC).reverse()) {
    const m = await api<Message>(t.access_token, `/users/me/messages/${encodeURIComponent(id)}?format=full`);
    const header = (name: string) => m.payload.headers?.find((h) => h.name.toLowerCase() === name)?.value ?? "";
    const from = bankFor(header("from"));
    const received = new Date(Number(m.internalDate));
    const p = from ? parseBankEmail({ subject: header("subject"), text: messageText(m.payload), received }) : null;
    await withUser(userId, async (q) => {
      if (!from || !p || p.status === "ignored") {
        await q("insert into email_imports (message_id, status) values ($1, 'ignored') on conflict do nothing", [id]);
        return;
      }
      const source = fingerprintSource(from.bank, p);
      const print = source ? createHash("sha256").update(source).digest("hex") : null;
      const twin = print ? await q("select 1 from email_imports where fingerprint = $1 limit 1", [print]) : [];
      const rows = await q(
        `insert into email_imports (message_id, status, bank, sender, subject, kind, amount, occurred_at, merchant, reference, last4, fingerprint)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) on conflict do nothing returning id`,
        [id, twin.length ? "possible_duplicate" : p.status, from.bank, from.address.slice(0, 320), header("subject").slice(0, 200),
         p.kind, p.amount, p.occurredAt.toISOString(), p.merchant, p.reference, p.last4, print]);
      added += rows.length;
    });
  }
  await withUser(userId, (q) => q("update email_connections set last_sync_at = now(), needs_reconnect = false"));
  return { added, more: fresh.length > MAX_PER_SYNC };
}

/** Kotak tinjau. Rekening saran dan tanda "sudah tercatat" mengikuti ruang keuangan aktif. */
export async function pendingImports(user: SessionUser) {
  const { items, map } = await withUser(user.id, async (q) => ({
    items: await q<{ id: string; status: string; bank: string | null; kind: string | null; amount: number | null; occurred_at: Date | null; last4: string | null }>(
      `select id, status, bank, sender, subject, kind, amount, occurred_at, merchant, reference, last4 from email_imports
        where status in ('needs_review', 'possible_duplicate', 'failed') order by occurred_at desc nulls last limit 100`),
    map: await q<{ bank: string; last4: string; account_id: string }>("select bank, last4, account_id from email_account_map"),
  }));
  return withUser(user.dataId, async (q) => {
    const accounts = new Set((await q<{ id: string }>("select id from accounts")).map((a) => a.id));
    const out = [];
    for (const it of items) {
      const same = it.amount && it.occurred_at ? await q(
        `select 1 from transactions where amount = $1 and occurred_at between $2::timestamptz - interval '1 day' and $2::timestamptz + interval '1 day' limit 1`,
        [it.amount, it.occurred_at]) : [];
      const hit = map.find((m) => m.bank === it.bank && m.last4 === (it.last4 ?? "") && accounts.has(m.account_id));
      out.push({ ...it, status: same.length ? "possible_duplicate" : it.status, account_id: hit?.account_id ?? null });
    }
    return out;
  }, user.id);
}

/** Menandai satu impor. Transaksinya sendiri dicatat klien lewat POST /entries dengan client_ref = id impor (idempoten). */
export async function resolveImport(userId: string, id: string, status: "confirmed" | "ignored", accountId: string | null) {
  await withUser(userId, async (q) => {
    const rows = await q<{ bank: string | null; last4: string | null }>(
      "update email_imports set status = $2 where id = $1 returning bank, last4", [id, status]);
    if (!rows[0]) throw new HttpError(404, "Data tidak ditemukan.");
    if (status === "confirmed" && accountId && rows[0].bank) {
      await q(`insert into email_account_map (bank, last4, account_id) values ($1, $2, $3)
               on conflict (user_id, bank, last4) do update set account_id = excluded.account_id, updated_at = now()`,
        [rows[0].bank, rows[0].last4 ?? "", accountId]);
    }
  });
}

export async function status(userId: string) {
  const rows = await withUser(userId, (q) => q<{ email: string; last_sync_at: Date | null; needs_reconnect: boolean }>(
    "select email, last_sync_at, needs_reconnect from email_connections"));
  return { available: gmailAvailable(), connected: rows.length > 0, email: rows[0]?.email ?? null, last_sync_at: rows[0]?.last_sync_at ?? null, needs_reconnect: rows[0]?.needs_reconnect ?? false };
}
