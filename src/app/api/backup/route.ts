import { NextResponse } from "next/server";
import { createBackup } from "@/server/backup";
import { route } from "@/server/http";

export const runtime = "nodejs";

/** Unduh seluruh data pengguna sebagai JSON (lampiran foto tidak ikut). */
export const GET = route(async ({ q }) => {
  const backup = await createBackup(q);
  const stamp = backup.exported_at.slice(0, 10);
  return new NextResponse(JSON.stringify(backup), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": `attachment; filename="cadangan-keuangan-${stamp}.json"`,
      "cache-control": "no-store",
    },
  });
});
