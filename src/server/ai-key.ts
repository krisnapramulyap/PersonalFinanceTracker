import "server-only";
import { decryptKey, encryptKey } from "./ai-crypto";
import { withUser, type Q } from "./db";

export async function getUserGeminiKey(q: Q): Promise<string | null> {
  const [row] = await q<{ key_enc: string }>("select key_enc from user_ai_keys");
  return row ? decryptKey(row.key_enc) : null;
}
/** Untuk rute di luar `route()` (tanpa transaksi pengguna siap pakai). */
export const geminiKeyOf = (userId: string) => withUser(userId, getUserGeminiKey);

export async function saveUserGeminiKey(q: Q, key: string) {
  await q(
    `insert into user_ai_keys (key_enc, key_hint) values ($1, $2)
     on conflict (user_id) do update set key_enc = excluded.key_enc, key_hint = excluded.key_hint`,
    [encryptKey(key), key.slice(-4)]);
}
export async function deleteUserGeminiKey(q: Q) { await q("delete from user_ai_keys"); }
export async function geminiKeyStatus(q: Q): Promise<{ configured: boolean; hint: string | null }> {
  const [row] = await q<{ key_enc: string; key_hint: string }>("select key_enc, key_hint from user_ai_keys");
  return row && decryptKey(row.key_enc) ? { configured: true, hint: row.key_hint } : { configured: false, hint: null };
}
