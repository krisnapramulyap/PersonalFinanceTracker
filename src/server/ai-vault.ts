import "server-only";
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";
import { withUser } from "@/server/db";
import { userAiConfig, type AiConfig } from "@/lib/ai/gemini";

/**
 * Brankas kunci Gemini (opsional). Kunci pengguna dienkripsi AES-256-GCM dengan kunci turunan per pengguna (HKDF dari
 * AI_KEY_VAULT_SECRET + user id sebagai salt/AAD), sehingga ciphertext satu pengguna tidak bisa dipakai untuk pengguna lain.
 * Bila AI_KEY_VAULT_SECRET tidak diset (<32 karakter), fitur "ingat di server" nonaktif dan mode sesi tetap berfungsi.
 */
const MODEL_RE = /^gemini-[a-z0-9.-]{1,60}$/;
export const KEY_FORMAT = /^[A-Za-z0-9_-]{20,128}$/;

export const vaultAvailable = () => (process.env.AI_KEY_VAULT_SECRET ?? "").length >= 32;

function derive(userId: string, secret = process.env.AI_KEY_VAULT_SECRET ?? ""): Buffer {
  return Buffer.from(hkdfSync("sha256", secret, userId, "sft-ai-key-v1", 32));
}

export function encryptKey(plain: string, userId: string, secret?: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", derive(userId, secret), iv);
  c.setAAD(Buffer.from(userId));
  const ct = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return Buffer.concat([Buffer.from([1]), iv, c.getAuthTag(), ct]).toString("base64");
}

export function decryptKey(blob: string, userId: string, secret?: string): string {
  const raw = Buffer.from(blob, "base64");
  if (raw[0] !== 1 || raw.length < 30) throw new Error("format ciphertext tidak dikenal");
  const d = createDecipheriv("aes-256-gcm", derive(userId, secret), raw.subarray(1, 13));
  d.setAAD(Buffer.from(userId));
  d.setAuthTag(raw.subarray(13, 29));
  return Buffer.concat([d.update(raw.subarray(29)), d.final()]).toString("utf8");
}

export interface KeyStatus { available: boolean; stored: boolean; hint: string | null; model: string | null }

export async function keyStatus(userId: string): Promise<KeyStatus> {
  const rows = await withUser(userId, (q) => q<{ hint: string; model: string | null }>("select hint, model from user_ai_keys"));
  return { available: vaultAvailable(), stored: rows.length > 0, hint: rows[0]?.hint ?? null, model: rows[0]?.model ?? null };
}

export async function storeKey(userId: string, key: string, model: string | null): Promise<void> {
  if (!vaultAvailable()) throw new Error("vault_unavailable");
  const m = model && MODEL_RE.test(model) ? model : null;
  await withUser(userId, (q) => q(
    `insert into user_ai_keys (ciphertext, model, hint) values ($1, $2, $3)
     on conflict (user_id) do update set ciphertext = excluded.ciphertext, model = excluded.model, hint = excluded.hint`,
    [encryptKey(key, userId), m, key.slice(-4)]));
}

export async function deleteKey(userId: string): Promise<void> {
  await withUser(userId, (q) => q("delete from user_ai_keys"));
}

/** Kunci tersimpan milik pengguna (didekripsi), atau null. Tidak pernah melempar karena data rusak: dianggap tidak ada. */
export async function storedAiConfig(userId: string): Promise<AiConfig | null> {
  if (!vaultAvailable()) return null;
  const rows = await withUser(userId, (q) => q<{ ciphertext: string; model: string | null }>("select ciphertext, model from user_ai_keys"));
  if (!rows[0]) return null;
  try {
    return { key: decryptKey(rows[0].ciphertext, userId), model: rows[0].model ?? (process.env.GEMINI_MODEL || "gemini-2.5-flash") };
  } catch { return null; }
}

/** Urutan: header per-request (mode sesi) > kunci tersimpan di brankas > null (lalu GEMINI_API_KEY server bila ada). */
export async function aiConfigFor(req: Request, userId: string): Promise<AiConfig | null> {
  const own = userAiConfig(req) ?? (await storedAiConfig(userId));
  // "x-ai-byok: required" (dikirim iOS): tanpa kunci pengguna, panggilan harus gagal, bukan memakai GEMINI_API_KEY server.
  if (!own && req.headers.get("x-ai-byok") === "required") return { key: "", model: "gemini-2.5-flash" };
  return own;
}
