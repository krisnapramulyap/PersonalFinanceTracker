import { NextResponse } from "next/server";
import { aiConfigFor } from "@/server/ai-vault";
import { aiEnabled, geminiJson, rateLimited } from "@/lib/ai/gemini";
import { getSessionUser } from "@/server/auth";
import { assertSameOrigin, errorResponse } from "@/server/http";

export const runtime = "nodejs";

const SCHEMA = { type: "OBJECT", properties: { text: { type: "STRING" } }, required: ["text"] };
const MIME = /^audio\/(webm|mp4|ogg|mpeg|wav|x-m4a|aac)(;.*)?$/;

/** Cadangan untuk browser tanpa Web Speech API (Firefox, browser dalam-aplikasi): audio direkam lalu ditranskripsi Gemini. Butuh kunci Gemini milik pengguna. */
export async function POST(request: Request) {
  try { assertSameOrigin(request); } catch (e) { return await errorResponse(e); }
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const cfg = await aiConfigFor(request, user.id);
  if (!aiEnabled(cfg)) return NextResponse.json({ error: "ai_disabled" }, { status: 501 });
  if (rateLimited(user.id, 10)) return NextResponse.json({ error: "rate_limited" }, { status: 429 });

  const body = (await request.json().catch(() => null)) as { audio?: string; mime?: string; lang?: string } | null;
  if (!body?.audio || body.audio.length > 4_000_000 || !body.mime || !MIME.test(body.mime)) return NextResponse.json({ error: "bad_request" }, { status: 400 });
  const lang = body.lang === "en" ? "English" : "Indonesian";
  const prompt = `Transcribe this short voice note exactly as spoken in ${lang}. It is a person describing money they spent, received or transferred
(amounts in Rupiah, e.g. "dua puluh ribu", "lima puluh ribu", "satu setengah juta", slang like "goceng", "ceban"). Write amounts as digits when clear (e.g. 20.000).
Return only what was said in "text". If the audio has no clear speech, return an empty string. Do not add anything that was not said.`;
  try {
    const out = await geminiJson<{ text?: string }>([{ text: prompt }, { inline_data: { mime_type: body.mime.split(";")[0], data: body.audio } }], SCHEMA, cfg);
    return NextResponse.json({ text: (out.text ?? "").trim().slice(0, 1000) });
  } catch {
    return NextResponse.json({ error: "ai_failed" }, { status: 502 });
  }
}
