import { NextResponse } from "next/server";
import { appUrl } from "@/server/app-url";
import { getSessionUser } from "@/server/auth";
import { finishGmail, gmailEnabled, syncGmail } from "@/server/gmail";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const back = (flag: string) => NextResponse.redirect(new URL(`/kotak-masuk?gmail=${flag}`, appUrl()));

/** Callback Google: simpan token penyegar terenkripsi, lalu sinkron pertama. */
export async function GET(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.redirect(new URL("/login?next=%2Fkotak-masuk", appUrl()));
  if (user.household?.role === "member") return back("denied");
  const sp = new URL(req.url).searchParams;
  if (!gmailEnabled()) return back("off");
  if (sp.get("error")) return back("denied");
  const code = sp.get("code"), state = sp.get("state");
  if (!code || !state) return back("failed");
  try { await finishGmail(user.dataId, code, state); } catch (e) { console.error("[gmail]", (e as Error).message); return back("failed"); }
  await syncGmail(user.dataId).catch(() => {});
  return back("ok");
}
