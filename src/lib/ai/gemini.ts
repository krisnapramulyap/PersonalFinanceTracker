import "server-only";
/**
 * Klien Gemini. Memakai kunci API MILIK PENGGUNA (dari akun Google-nya di Google AI Studio) yang disimpan terenkripsi per akun;
 * TIDAK ada kunci developer/lingkungan, sehingga kuota dan tagihan AI menjadi milik pengguna sendiri.
 */
const MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";
/** Dapat diganti (GEMINI_BASE_URL) untuk pengujian dengan server tiruan. */
const base = () => process.env.GEMINI_BASE_URL || "https://generativelanguage.googleapis.com";

type Part = { text: string } | { inline_data: { mime_type: string; data: string } };

async function generate(key: string, body: object): Promise<string> {
  const res = await fetch(`${base()}/v1beta/models/${MODEL}:generateContent`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(25_000),
  });
  if (!res.ok) throw new Error(`Gemini ${res.status}`);
  const json = await res.json();
  const text: string | undefined = json?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) throw new Error("Respons AI kosong");
  return text;
}

export async function geminiJson<T>(key: string, parts: Part[], schema: object): Promise<T> {
  const text = await generate(key, {
    contents: [{ role: "user", parts }],
    generationConfig: { temperature: 0.1, responseMimeType: "application/json", responseSchema: schema },
  });
  return JSON.parse(text) as T;
}

/** Jawaban teks bebas (untuk tanya-jawab). */
export async function geminiText(key: string, prompt: string): Promise<string> {
  return (await generate(key, { contents: [{ role: "user", parts: [{ text: prompt }] }], generationConfig: { temperature: 0.3 } })).trim();
}

/** Memeriksa kunci ke Google: ok | invalid (ditolak) | unreachable (jaringan/Google bermasalah). */
export async function verifyGeminiKey(key: string): Promise<"ok" | "invalid" | "unreachable"> {
  try {
    const res = await fetch(`${base()}/v1beta/models?pageSize=1`, { headers: { "x-goog-api-key": key }, signal: AbortSignal.timeout(12_000) });
    if (res.ok) return "ok";
    return res.status === 400 || res.status === 401 || res.status === 403 ? "invalid" : "unreachable";
  } catch { return "unreachable"; }
}

/** Pembatas laju sederhana per pengguna (memori proses; cukup untuk pemakaian pribadi). */
const hits = new Map<string, number[]>();
export function rateLimited(userId: string, max = 20, windowMs = 60_000, bucket = "ai") {
  const id = `${bucket}:${userId}`;
  const now = Date.now();
  const list = (hits.get(id) ?? []).filter((t) => now - t < windowMs);
  if (list.length >= max) { hits.set(id, list); return true; }
  list.push(now);
  hits.set(id, list);
  return false;
}
