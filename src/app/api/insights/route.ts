import { getLocale } from "@/i18n/server";
import { buildInsights } from "@/lib/insights";
import { collectInsightInput } from "@/server/insights-data";
import { HttpError, query, route } from "@/server/http";
import { geminiKeyStatus } from "@/server/ai-key";

export const runtime = "nodejs";

/** Analisis keuangan berbasis aturan dari data nyata (tanpa AI eksternal). ?tz=Asia/Jakarta */
export const GET = route(async ({ req, q }) => {
  const tz = query(req).get("tz") || "Asia/Jakarta";
  try {
    const input = await collectInsightInput(q, tz);
    return { insights: buildInsights(input, await getLocale()), summary: input, ai_enabled: (await geminiKeyStatus(q)).configured };
  } catch (e) {
    if ((e as { code?: string }).code === "22023") throw new HttpError(400, "Zona waktu tidak valid.");
    throw e;
  }
});
