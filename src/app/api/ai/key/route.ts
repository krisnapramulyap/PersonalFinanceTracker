import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser } from "@/server/auth";
import { assertSameOrigin, errorResponse, HttpError } from "@/server/http";
import { deleteKey, keyStatus, storeKey, vaultAvailable } from "@/server/ai-vault";
import { rateLimited } from "@/lib/ai/gemini";
import { KEY_FORMAT } from "@/lib/ai/key-format";

export const runtime = "nodejs";

const Put = z.object({ key: z.string().trim().regex(KEY_FORMAT, "Format kunci tidak valid."), model: z.string().trim().max(80).nullable().optional() });

/** Status kunci tersimpan (tidak pernah mengembalikan kunci). Milik akun yang login, bukan ruang aktif. */
export async function GET() {
  try {
    const user = await getSessionUser();
    if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    return NextResponse.json(await keyStatus(user.id), { headers: { "cache-control": "no-store" } });
  } catch (e) { return await errorResponse(e); }
}

/** Simpan kunci terenkripsi di server (opsional, atas pilihan pengguna). */
export async function PUT(request: Request) {
  try {
    assertSameOrigin(request);
    const user = await getSessionUser();
    if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    if (!vaultAvailable()) throw new HttpError(501, "Penyimpanan kunci di server belum diaktifkan.");
    if (rateLimited(`key:${user.id}`, 10)) throw new HttpError(429, "Terlalu banyak permintaan. Coba lagi sebentar.");
    const b = Put.parse(await request.json().catch(() => null));
    await storeKey(user.id, b.key, b.model ?? null);
    return NextResponse.json({ ok: true, ...(await keyStatus(user.id)) });
  } catch (e) { return await errorResponse(e); }
}

export async function DELETE(request: Request) {
  try {
    assertSameOrigin(request);
    const user = await getSessionUser();
    if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    await deleteKey(user.id);
    return NextResponse.json({ ok: true });
  } catch (e) { return await errorResponse(e); }
}
