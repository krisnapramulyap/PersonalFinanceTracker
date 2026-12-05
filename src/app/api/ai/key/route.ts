import { z } from "zod";
import { rateLimited, verifyGeminiKey } from "@/lib/ai/gemini";
import { deleteUserGeminiKey, geminiKeyStatus, saveUserGeminiKey } from "@/server/ai-key";
import { GEMINI_KEY_RE } from "@/server/ai-crypto";
import { assertSameOrigin, body, HttpError, route } from "@/server/http";

export const runtime = "nodejs";

const Put = z.object({ key: z.string().trim().regex(GEMINI_KEY_RE, "Format kunci tidak dikenali. Kunci Gemini dari Google AI Studio diawali AIza.") });

/** Status kunci Gemini milik pengguna (tanpa pernah mengembalikan kunci aslinya). */
export const GET = route(async ({ q }) => geminiKeyStatus(q));

/** Simpan kunci setelah diperiksa ke Google. Kunci hanya disimpan terenkripsi dan tidak pernah dikirim balik ke browser. */
export const PUT = route(async ({ req, user, q }) => {
  assertSameOrigin(req);
  if (rateLimited(user.id, 5, 60_000, "aikey")) throw new HttpError(429, "Terlalu sering mencoba. Coba lagi sebentar.");
  const { key } = await body(req, Put);
  const check = await verifyGeminiKey(key);
  if (check === "invalid") throw new HttpError(400, "Kunci ditolak Google. Periksa kunci di Google AI Studio.");
  if (check === "unreachable") throw new HttpError(502, "Tidak bisa menghubungi Google untuk memeriksa kunci. Coba lagi nanti.");
  await saveUserGeminiKey(q, key);
  return geminiKeyStatus(q);
});

export const DELETE = route(async ({ req, q }) => {
  assertSameOrigin(req);
  await deleteUserGeminiKey(q);
  return { configured: false, hint: null };
});
