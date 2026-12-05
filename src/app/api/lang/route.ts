import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser } from "@/server/auth";
import { withUser } from "@/server/db";
import { assertSameOrigin, body, errorResponse } from "@/server/http";
import { LOCALE_COOKIE, LOCALES } from "@/i18n/config";

export const runtime = "nodejs";

const Schema = z.object({ lang: z.enum(LOCALES) });

/** Ganti bahasa: selalu mengatur cookie (berlaku juga sebelum login); bila sudah masuk, disimpan juga di profil (sinkron antar perangkat). */
export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    const { lang } = await body(req, Schema);
    const user = await getSessionUser();
    if (user && user.household?.role !== "member") await withUser(user.dataId, async (q) => { await q("update profiles set language = $1", [lang]); await q("select public.localize_defaults($1)", [lang]); });
    const res = NextResponse.json({ lang });
    res.cookies.set(LOCALE_COOKIE, lang, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax", secure: process.env.NODE_ENV === "production" });
    return res;
  } catch (e) {
    return await errorResponse(e);
  }
}
