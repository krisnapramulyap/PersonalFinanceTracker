import "server-only";
/** Klien Gemini (opsional). API key hanya dibaca di server. Bila GEMINI_API_KEY kosong, fitur ini nonaktif dan aplikasi memakai pemroses lokal. */
const MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";

export const aiEnabled = () => !!process.env.GEMINI_API_KEY;

type Part = { text: string } | { inline_data: { mime_type: string; data: string } };

export async function geminiJson<T>(parts: Part[], schema: object): Promise<T> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("AI tidak dikonfigurasi");
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({
      contents: [{ role: "user", parts }],
      generationConfig: { temperature: 0.1, responseMimeType: "application/json", responseSchema: schema },
    }),
    signal: AbortSignal.timeout(25_000),
  });
  if (!res.ok) throw new Error(`Gemini ${res.status}`);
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
export async function geminiText(prompt: string): Promise<string> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("AI tidak dikonfigurasi");
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: prompt }] }], generationConfig: { temperature: 0.3 } }),
    signal: AbortSignal.timeout(25_000),
  });
  if (!res.ok) throw new Error(`Gemini ${res.status}`);
  const json = await res.json();
  const text: string | undefined = json?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) throw new Error("Respons AI kosong");
  return text.trim();
}
