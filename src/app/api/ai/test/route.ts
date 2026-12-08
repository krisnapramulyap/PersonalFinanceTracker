import { NextResponse } from "next/server";
import { userAiConfig, rateLimited } from "@/lib/ai/gemini";
import { getSessionUser } from "@/server/auth";
import { assertSameOrigin, errorResponse } from "@/server/http";

export const runtime = "nodejs";

type Status = "ok" | "invalid_key" | "rate_limited" | "quota_exceeded" | "model_unavailable" | "failed" | "missing_key";

/**
 * Uji koneksi Gemini dengan kunci milik pengguna (header x-ai-key). Kunci hanya diteruskan ke Google,
 * tidak disimpan/dicatat/dikembalikan. Mengembalikan status ringkas dan daftar model yang mendukung generateContent.
 * Biaya dan kuota mengikuti akun Gemini pengguna.
 */
export async function POST(request: Request) {
  try { assertSameOrigin(request); } catch (e) { return await errorResponse(e); }
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (rateLimited(`test:${user.id}`, 6)) return NextResponse.json({ status: "rate_limited" satisfies Status }, { status: 429 });
  const cfg = userAiConfig(request);
  if (!cfg) return NextResponse.json({ status: "missing_key" satisfies Status }, { status: 400 });

  let res: Response;
  try {
    res = await fetch("https://generativelanguage.googleapis.com/v1beta/models?pageSize=100", {
      headers: { "x-goog-api-key": cfg.key },
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    return NextResponse.json({ status: "failed" satisfies Status }, { status: 502 });
  }
  if (res.status === 429) return NextResponse.json({ status: "quota_exceeded" satisfies Status }, { status: 200 });
  if (res.status === 400 || res.status === 401 || res.status === 403) return NextResponse.json({ status: "invalid_key" satisfies Status }, { status: 200 });
  if (!res.ok) return NextResponse.json({ status: "failed" satisfies Status }, { status: 502 });

  const json = (await res.json().catch(() => ({}))) as { models?: { name?: string; supportedGenerationMethods?: string[] }[] };
  const models = (json.models ?? [])
    .filter((m) => m.supportedGenerationMethods?.includes("generateContent") && /^models\/gemini-/.test(m.name ?? ""))
    .map((m) => (m.name as string).replace(/^models\//, ""))
    .filter((n) => !/embedding|aqa|vision|image|tts|live|audio|thinking-exp/i.test(n))
    .sort();
  const selected = models.includes(cfg.model) ? cfg.model : null;
  return NextResponse.json({ status: (selected || models.length ? "ok" : "model_unavailable") satisfies Status, models, selected });
}
