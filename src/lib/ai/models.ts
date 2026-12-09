/** Pemilihan model Gemini dan pesan galat (murni, tanpa jaringan, agar bisa diuji). */

type ModelInfo = { name?: string; supportedGenerationMethods?: string[] };

/** Model teks Gemini yang mendukung generateContent, terurut. Model khusus (embedding, gambar, suara, dll.) dibuang. */
export function usableModels(list: ModelInfo[] | undefined): string[] {
  return (list ?? [])
    .filter((m) => m.supportedGenerationMethods?.includes("generateContent") && /^models\/gemini-/.test(m.name ?? ""))
    .map((m) => (m.name as string).replace(/^models\//, ""))
    .filter((n) => !/embedding|aqa|vision|image|tts|live|audio|thinking-exp|preview|exp\b|robotics|computer-use/i.test(n))
    .sort();
}

const versionOf = (name: string) => Number(/gemini-(\d+(?:\.\d+)?)/.exec(name)?.[1] ?? 0);

/** Pengganti bila model yang dipilih tidak ada lagi: versi terbaru, utamakan "flash" (cepat dan murah) di atas "lite" dan "pro". */
export function pickFallbackModel(available: string[], failed: string): string | null {
  const rank = (n: string) => (/flash/.test(n) && !/lite/.test(n) ? 3 : /flash/.test(n) ? 2 : 1);
  const candidates = available.filter((n) => n !== failed);
  candidates.sort((a, b) => versionOf(b) - versionOf(a) || rank(b) - rank(a) || a.localeCompare(b));
  return candidates[0] ?? null;
}

/** Galat dari Google, hanya membawa kode status (tidak pernah isi kunci atau jawaban). */
export class GeminiError extends Error {
  constructor(readonly status: number) { super(`Gemini ${status}`); }
}

/** Alasan yang bisa ditindaklanjuti pengguna; selain itu pesan umum. */
export function aiErrorMessage(status: number): string {
  if (status === 400 || status === 401 || status === 403) return "Kunci Gemini ditolak Google. Periksa kuncinya di Pengaturan → AI.";
  if (status === 429) return "Kuota kunci Gemini Anda sedang habis. Coba lagi nanti.";
  if (status === 404) return "Tidak ada model Gemini yang bisa dipakai dengan kunci ini. Pilih model lain di Pengaturan → AI.";
  return "Asisten AI sedang tidak bisa dihubungi. Coba lagi nanti.";
}
