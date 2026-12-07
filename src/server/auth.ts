import { normalizePermissions, type Permissions } from "@/lib/permissions";
import "server-only";
import { createHash, randomBytes, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { cookies, headers } from "next/headers";
import { withOwner } from "./db";
import { bearerToken } from "@/lib/bearer";
import { loadWorkspaces, pickActive, type WorkspaceInfo } from "./workspace-data";

const scrypt = promisify(scryptCb) as (pw: string, salt: Buffer, keylen: number, opts: object) => Promise<Buffer>;

export const SESSION_COOKIE = "sft_session";
const SESSION_DAYS = 30;
const N = 16384, R = 8, P = 1;

/** `id` = akun yang login; `dataId` = pemilik data pada ruang (workspace) aktif: akun sendiri (Pribadi), ruang tambahan, atau ruang pemilik akun gabungan. */
export interface SessionUser { id: string; email: string; name: string; dataId: string; household: { role: "owner" | "member"; partnerName: string; permissions: Permissions } | null; workspace: WorkspaceInfo }

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = await scrypt(password, salt, 64, { N, r: R, p: P });
  return `scrypt$${N}$${R}$${P}$${salt.toString("base64")}$${hash.toString("base64")}`;
}

// hash tiruan agar waktu respons sama untuk email yang tidak terdaftar
const DUMMY = "scrypt$16384$8$1$AAAAAAAAAAAAAAAAAAAAAA==$" + Buffer.alloc(64).toString("base64");

export async function verifyPassword(password: string, stored: string | null): Promise<boolean> {
  const parts = (stored ?? DUMMY).split("$");
  if (parts[0] !== "scrypt" || parts.length !== 6) return false;
  const [n, r, p] = [Number(parts[1]), Number(parts[2]), Number(parts[3])];
  const salt = Buffer.from(parts[4], "base64");
  const expected = Buffer.from(parts[5], "base64");
  const actual = await scrypt(password, salt, expected.length, { N: n, r, p });
  return timingSafeEqual(actual, expected) && stored !== null;
}

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

/** Token sesi permintaan ini: cookie (web) lebih dulu, lalu header Bearer (iOS/klien native). */
async function currentToken(): Promise<string | null> {
  const c = (await cookies()).get(SESSION_COOKIE)?.value;
  if (c && c.length >= 20) return c;
  return bearerToken((await headers()).get("authorization"));
}

/** Buat sesi. `cookie` (bawaan, web) menaruh cookie HttpOnly; `token` mengembalikan token untuk klien native tanpa cookie. */
export async function createSession(userId: string, userAgent: string | null, mode: "cookie" | "token" = "cookie"): Promise<{ token: string; expires: Date }> {
  const token = randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  await withOwner((q) => q(
    "insert into sessions (token_hash, user_id, expires_at, user_agent) values ($1, $2, $3, $4)",
    [sha256(token), userId, expires, userAgent?.slice(0, 300) ?? null],
  ));
  if (mode === "cookie") {
    (await cookies()).set(SESSION_COOKIE, token, {
      httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", expires,
    });
  }
  return { token, expires };
}

export async function destroySession(): Promise<void> {
  const jar = await cookies();
  const token = await currentToken();
  if (token) await withOwner((q) => q("delete from sessions where token_hash = $1", [sha256(token)]));
  jar.set(SESSION_COOKIE, "", { httpOnly: true, sameSite: "lax", path: "/", maxAge: 0 });
}

/** Pengguna dari cookie sesi, atau null. Memperpanjang sesi yang hampir habis. */
export async function getSessionUser(): Promise<SessionUser | null> {
  const token = await currentToken();
  if (!token) return null;
  return withOwner(async (q) => {
    const rows = await q<{ id: string; email: string; name: string | null; expires_at: Date; workspace_id: string | null }>(
      `select u.id, u.email, p.full_name as name, s.expires_at, s.workspace_id
         from sessions s join users u on u.id = s.user_id left join profiles p on p.id = u.id
        where s.token_hash = $1 and s.expires_at > now()`, [sha256(token)]);
    const r = rows[0];
    if (!r) return null;
    const wl = await loadWorkspaces(q, r.id);
    const workspace = pickActive(wl, r.workspace_id);
    // `household` (kompatibel dengan akun gabungan lama): izin berlaku bila saya anggota ruang aktif; pemilik akun gabungan lama tetap tercatat saat di ruang Pribadi
    const household = workspace.role === "member"
      ? { role: "member" as const, partnerName: workspace.ownerName, permissions: workspace.permissions }
      : workspace.id === r.id && wl.legacyOwnerPartner ? { role: "owner" as const, partnerName: wl.legacyOwnerPartner.name, permissions: wl.legacyOwnerPartner.permissions } : null;
    const dataId = workspace.id;
    if (r.expires_at.getTime() - Date.now() < (SESSION_DAYS / 2) * 86_400_000) {
      await q("update sessions set expires_at = now() + make_interval(days => $2) where token_hash = $1", [sha256(token), SESSION_DAYS]);
    }
    return { id: r.id, email: r.email, name: r.name || r.email.split("@")[0], dataId, household, workspace };
  });
}

/** Pembatas percobaan login/daftar berbasis database (aman untuk serverless). */
export async function tooManyAttempts(key: string, max = 8, windowMin = 15): Promise<boolean> {
  return withOwner(async (q) => {
    await q("delete from auth_attempts where created_at < now() - interval '1 day'");
    const [r] = await q<{ n: number }>(
      "select count(*)::int as n from auth_attempts where key = $1 and created_at > now() - make_interval(mins => $2)", [key, windowMin]);
    return r.n >= max;
  });
}
export const recordAttempt = (key: string) => withOwner((q) => q("insert into auth_attempts (key) values ($1)", [key]));
export const clearAttempts = (key: string) => withOwner((q) => q("delete from auth_attempts where key = $1", [key]));

/** Ganti ruang aktif sesi ini. Hanya ruang yang sah untuk akun ini (Pribadi, akun gabungan, atau keanggotaan aktif). */
export async function setActiveWorkspace(userId: string, workspaceId: string): Promise<WorkspaceInfo | null> {
  const token = await currentToken();
  if (!token) return null;
  return withOwner(async (q) => {
    const wl = await loadWorkspaces(q, userId);
    const target = wl.list.find((w) => w.id === workspaceId);
    if (!target) return null;
    await q("update sessions set workspace_id = $2 where token_hash = $1 and user_id = $3", [sha256(token), target.id, userId]);
    return target;
  });
}
