import { NextResponse } from "next/server";
import { geminiJson, rateLimited } from "@/lib/ai/gemini";
import { geminiKeyOf } from "@/server/ai-key";
import { getSessionUser } from "@/server/auth";
import { assertSameOrigin, errorResponse } from "@/server/http";

export const runtime = "nodejs";

const SCHEMA = {
  type: "OBJECT",
  properties: {
    merchant: { type: "STRING" },
    date: { type: "STRING" },
    time: { type: "STRING" },
    total: { type: "NUMBER" },
    paymentMethod: { type: "STRING", enum: ["cash", "debit", "credit", "qris", "ewallet", "transfer", "unknown"] },
    categoryName: { type: "STRING" },
    isTransferProof: { type: "BOOLEAN" },
    items: {
      type: "ARRAY",
      items: { type: "OBJECT", properties: { name: { type: "STRING" }, qty: { type: "NUMBER" }, price: { type: "NUMBER" } }, required: ["name", "price"] },
    },
  },
  required: ["total"],
};

export async function POST(request: Request) {
  try { assertSameOrigin(request); } catch (e) { return await errorResponse(e); }
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const key = await geminiKeyOf(user.id);
  if (!key) return NextResponse.json({ error: "ai_disabled" }, { status: 501 });
  if (rateLimited(user.id, 10)) return NextResponse.json({ error: "rate_limited" }, { status: 429 });

  const body = (await request.json().catch(() => null)) as { image?: string; categories?: string[] } | null;
  if (!body?.image || body.image.length > 6_000_000) return NextResponse.json({ error: "bad_request" }, { status: 400 });

  const prompt = `Baca foto struk/nota/bukti pembayaran ini. Kembalikan JSON: merchant (nama toko), date (YYYY-MM-DD), time (HH:mm),
total (total yang dibayar, Rupiah bulat), items (name, qty, price = harga satuan), paymentMethod, isTransferProof (true jika bukti transfer),
categoryName dari daftar: ${(body.categories ?? []).join(", ")}. Jika suatu nilai tidak terbaca, kosongkan — JANGAN menebak atau mengarang angka.`;
  try {
    const out = await geminiJson<Record<string, unknown>>(key, 
      [{ text: prompt }, { inline_data: { mime_type: "image/jpeg", data: body.image } }], SCHEMA);
    return NextResponse.json(out);
  } catch {
    return NextResponse.json({ error: "ai_failed" }, { status: 502 });
  }
}
