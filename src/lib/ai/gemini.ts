import "server-only";
import { KEY_FORMAT } from "./key-format";
import { GeminiError, pickFallbackModel, usableModels } from "./models";
/** Klien Gemini (opsional). API key hanya dibaca di server. Tanpa kunci milik pengguna, fitur ini nonaktif dan aplikasi memakai pemroses lokal. */
const DEFAULT_MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";

/**
 * BYOK mode sesi: kunci Gemini milik pengguna dikirim lewat header per-request (x-ai-key / x-ai-model),
 * dipakai langsung untuk memanggil Gemini, dan TIDAK disimpan, dicatat, atau dikembalikan oleh server.
 * Tanpa header dan tanpa kunci tersimpan milik pengguna, AI nonaktif (tidak ada kunci developer bersama).
 */
export interface AiConfig { key: string; model: string }
const MODEL_RE = /^gemini-[a-z0-9.-]{1,60}$/;

export function userAiConfig(req: Request): AiConfig | null {
  const key = req.headers.get("x-ai-key")?.trim();
  if (!key || !KEY_FORMAT.test(key)) return null;
  const m = req.headers.get("x-ai-model")?.trim();
  return { key, model: m && MODEL_RE.test(m) ? m : DEFAULT_MODEL };
}

/** BYOK murni: tidak ada kunci developer bersama. Tanpa kunci pengguna, fitur AI nonaktif (aplikasi tetap berfungsi penuh). */
const resolve = (cfg?: AiConfig | null): AiConfig | null => cfg ?? null;

export const aiEnabled = (cfg?: AiConfig | null) => !!resolve(cfg);

type Part = { text: string } | { inline_data: { mime_type: string; data: string } };

const BASE = "https://generativelanguage.googleapis.com/v1beta";
const post = (c: AiConfig, model: string, body: unknown) => fetch(`${BASE}/models/${model}:generateContent`, {
  method: "POST",
  headers: { "content-type": "application/json", "x-goog-api-key": c.key },
  body: JSON.stringify(body),
  signal: AbortSignal.timeout(25_000),
});

/** Model yang sudah dipensiunkan Google menjawab 404; coba sekali dengan model terbaru yang tersedia untuk kunci ini. */
async function generate(c: AiConfig, body: unknown): Promise<Response> {
  let res = await post(c, c.model, body);
  if (res.status === 404) {
    const list = await fetch(`${BASE}/models?pageSize=100`, { headers: { "x-goog-api-key": c.key }, signal: AbortSignal.timeout(15_000) }).catch(() => null);
    const json = list?.ok ? ((await list.json().catch(() => ({}))) as { models?: { name?: string; supportedGenerationMethods?: string[] }[] }) : {};
    const alt = pickFallbackModel(usableModels(json.models), c.model);
    if (alt) res = await post(c, alt, body);
  }
  if (!res.ok) throw new GeminiError(res.status);
  return res;
}

export async function geminiJson<T>(parts: Part[], schema: object, cfg?: AiConfig | null): Promise<T> {
  const c = resolve(cfg);
  if (!c) throw new Error("AI tidak dikonfigurasi");
  const res = await generate(c, {
    contents: [{ role: "user", parts }],
    generationConfig: { temperature: 0.1, responseMimeType: "application/json", responseSchema: schema },
  });
  const json = await res.json();
  const text: string | undefined = json?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) throw new Error("Respons AI kosong");
  return JSON.parse(text) as T;
}

/** Pembatas laju sederhana per pengguna (memori proses; cukup untuk pemakaian pribadi). */
const hits = new Map<string, number[]>();
export function rateLimited(userId: string, max = 20, windowMs = 60_000) {
  const now = Date.now();
  const list = (hits.get(userId) ?? []).filter((t) => now - t < windowMs);
  if (list.length >= max) { hits.set(userId, list); return true; }
  list.push(now);
  hits.set(userId, list);
  return false;
}

/** Jawaban teks bebas (untuk tanya-jawab). */
export async function geminiText(prompt: string, cfg?: AiConfig | null): Promise<string> {
  const c = resolve(cfg);
  if (!c) throw new Error("AI tidak dikonfigurasi");
  const res = await generate(c, { contents: [{ role: "user", parts: [{ text: prompt }] }], generationConfig: { temperature: 0.3 } });
  const json = await res.json();
  const text: string | undefined = json?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) throw new Error("Respons AI kosong");
  return text.trim();
}
