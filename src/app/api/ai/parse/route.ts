import { NextResponse } from "next/server";
import { aiConfigFor } from "@/server/ai-vault";
import { aiEnabled, geminiJson, rateLimited } from "@/lib/ai/gemini";
import { getSessionUser } from "@/server/auth";
import { assertSameOrigin, errorResponse } from "@/server/http";

export const runtime = "nodejs";

const SCHEMA = {
  type: "OBJECT",
  properties: {
    items: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          kind: { type: "STRING", enum: ["expense", "income", "transfer", "debt_payable", "debt_receivable", "debt_repay", "debt_collect"] },
          amount: { type: "NUMBER" },
          description: { type: "STRING" },
          categoryName: { type: "STRING" },
          accountName: { type: "STRING" },
          toAccountName: { type: "STRING" },
          person: { type: "STRING" },
          date: { type: "STRING" },
          time: { type: "STRING" },
        },
        required: ["kind", "amount"],
      },
    },
  },
  required: ["items"],
};

export async function POST(request: Request) {
  try { assertSameOrigin(request); } catch (e) { return await errorResponse(e); }
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const cfg = await aiConfigFor(request, user.id);
  if (!aiEnabled(cfg)) return NextResponse.json({ error: "ai_disabled" }, { status: 501 });
  if (rateLimited(user.id)) return NextResponse.json({ error: "rate_limited" }, { status: 429 });

  const body = (await request.json().catch(() => null)) as { text?: string; accounts?: string[]; categories?: string[]; today?: string } | null;
  const text = body?.text?.trim().slice(0, 1000);
  if (!text) return NextResponse.json({ error: "bad_request" }, { status: 400 });

  const prompt = `Kamu asisten pencatat keuangan pribadi. Ubah kalimat berikut (bahasa Indonesia atau Inggris, mis. "20k" = 20000, "1.5 million" = 1500000) menjadi daftar transaksi.
Aturan:
- Satu kalimat dapat berisi beberapa transaksi; pisahkan.
- amount = Rupiah bilangan bulat ("20 ribu" = 20000, "7 juta" = 7000000). Jika tidak ada nominal, jangan buat transaksi. JANGAN mengarang nominal.
- kind: expense (pengeluaran), income (pemasukan), transfer (antar rekening milik sendiri), debt_payable (saya meminjam uang), debt_receivable (saya meminjamkan uang), debt_repay (saya membayar utang), debt_collect (orang membayar utang ke saya).
- categoryName hanya dari daftar ini sesuai jenisnya: ${(body?.categories ?? []).join(", ")}. Kosongkan untuk transfer/utang.
- accountName/toAccountName hanya dari daftar rekening: ${(body?.accounts ?? []).join(", ")}; kosongkan bila tidak disebut.
- date format YYYY-MM-DD, time HH:mm (opsional). Hari ini: ${body?.today ?? new Date().toISOString().slice(0, 10)}.
- description singkat; person = nama orang untuk utang/piutang.
Kalimat: """${text}"""`;

  try {
    const out = await geminiJson<{ items: unknown[] }>([{ text: prompt }], SCHEMA, cfg);
    return NextResponse.json({ items: Array.isArray(out.items) ? out.items.slice(0, 20) : [] });
  } catch {
    return NextResponse.json({ error: "ai_failed" }, { status: 502 });
  }
}
