import "server-only";
import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { ZodError, type ZodType } from "zod";
import { getLocale } from "@/i18n/server";
import { translateServerMessage } from "@/i18n/server-errors";
import { getSessionUser, type SessionUser } from "./auth";
import { withUser, type Q } from "./db";
import { areaOfApi } from "@/lib/permissions";

export class HttpError extends Error {
  constructor(public status: number, message: string, public code?: string) { super(message); }
}

export interface Ctx<P> { req: Request; user: SessionUser; q: Q; params: P }

/** Tolak permintaan lintas-situs (CSRF) untuk metode yang mengubah data. */
export function assertSameOrigin(req: Request) {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return;
  const origin = req.headers.get("origin");
  if (!origin) return; // klien non-browser; cookie SameSite=Lax tetap melindungi
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  let ok = false;
  try { ok = new URL(origin).host === host; } catch { /* origin tidak valid */ }
  if (!ok) throw new HttpError(403, "Permintaan ditolak.");
}

/** Badan galat standar: pesan lama tetap di `error` (kompatibel), ditambah `requestId` untuk korelasi. */
async function fail(body: { error: string; code?: string }, status: number) {
  const requestId = await headers().then((h) => h.get("x-request-id")).catch(() => null);
  return NextResponse.json(requestId ? { ...body, requestId } : body, { status });
}

export async function errorResponse(e: unknown) {
  const loc = await getLocale().catch(() => "id" as const);
  const tr = (m: string) => translateServerMessage(loc, m);
  if (e instanceof HttpError) return fail({ error: tr(e.message), ...(e.code ? { code: e.code } : {}) }, e.status);
  if (e instanceof ZodError) {
    const i = e.issues[0];
    return fail({ error: tr(`${i?.path?.join(".") || "Data"}: ${i?.message ?? "tidak valid"}`) }, 400);
  }
  const pg = e as { code?: string; message?: string };
  switch (pg?.code) {
    case "P0001": return fail({ error: tr(pg.message ?? "") }, 400); // raise exception dari fungsi SQL
    case "23505": return fail({ error: tr("Data yang sama sudah tersimpan.") }, 409);
    case "23503": return fail({ error: tr("Data masih dipakai oleh data lain, atau referensinya tidak valid.") }, 409);
    case "23514": return fail({ error: tr(pg.message?.includes("Kategori") ? pg.message : "Data tidak memenuhi aturan validasi.") }, 400);
    case "22P02": case "22007": case "22003": return fail({ error: tr("Format data tidak valid.") }, 400);
    case "42501": return fail({ error: tr("Tidak diizinkan.") }, 403);
  }
  console.error("[api]", e);
  return fail({ error: tr("Terjadi kesalahan di server.") }, 500);
}

/** Pasangan di akun gabungan hanya boleh mengubah bagian yang diizinkan pemilik data; pemulihan cadangan & preferensi bersama khusus pemilik. */
function assertCanWrite(req: Request, user: SessionUser) {
  if (user.household?.role !== "member" || req.method === "GET" || req.method === "HEAD") return;
  const area = areaOfApi(new URL(req.url).pathname);
  if (area === "owner-only") throw new HttpError(403, "Hanya pemilik data yang dapat melakukan ini.");
  if (area && user.household.permissions[area] === "view") throw new HttpError(403, "Anda hanya dapat melihat bagian ini. Minta pemilik data mengubah izin di Pengaturan > Akun gabungan.");
}

/** Pembungkus route terautentikasi: cek origin, sesi, lalu satu transaksi DB sebagai pengguna (RLS aktif). */
export function route<P = Record<string, string>>(fn: (c: Ctx<P>) => Promise<unknown>) {
  return async (req: Request, routeCtx: { params: Promise<P> }) => {
    try {
      assertSameOrigin(req);
      const user = await getSessionUser();
      if (!user) throw new HttpError(401, "Silakan masuk terlebih dahulu.");
      assertCanWrite(req, user);
      const params = await (routeCtx?.params ?? Promise.resolve({} as P));
      const out = await withUser(user.dataId, (q) => fn({ req, user, q, params }), user.id);
      return out instanceof Response ? out : NextResponse.json(out ?? { ok: true });
    } catch (e) {
      return await errorResponse(e);
    }
  };
}

export async function body<T>(req: Request, schema: ZodType<T>): Promise<T> {
  const json = await req.json().catch(() => { throw new HttpError(400, "Body harus berupa JSON."); });
  return schema.parse(json);
}

export const query = (req: Request) => new URL(req.url).searchParams;
