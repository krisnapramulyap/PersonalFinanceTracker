import { gunzipSync } from "node:zlib";
import { parseBackup, restoreBackup } from "@/server/backup";
import { HttpError, query, route } from "@/server/http";

export const runtime = "nodejs";

const MAX_BODY = 4_400_000;          // batas body fungsi Vercel (~4,5 MB) — klien mengompres dengan gzip
const MAX_JSON = 60_000_000;         // batas setelah dekompresi

/**
 * Pulihkan dari cadangan: MENGGANTI seluruh data akun ini. Wajib `?confirm=replace`.
 * Body = JSON cadangan (opsional gzip dengan header `x-sft-gzip: 1`). Atomik: gagal = data lama tetap utuh.
 */
export const POST = route(async ({ req, q }) => {
  if (query(req).get("confirm") !== "replace") throw new HttpError(400, "Konfirmasi penggantian data diperlukan.");
  let buf = Buffer.from(await req.arrayBuffer());
  if (buf.length === 0) throw new HttpError(400, "Berkas kosong.");
  if (buf.length > MAX_BODY) throw new HttpError(413, "Berkas terlalu besar untuk dipulihkan lewat aplikasi (maks. ±4 MB terkompresi).");
  if (req.headers.get("x-sft-gzip") === "1") {
    try { buf = gunzipSync(buf, { maxOutputLength: MAX_JSON }); } catch { throw new HttpError(400, "Berkas terkompresi tidak valid."); }
  }
  let json: unknown;
  try { json = JSON.parse(buf.toString("utf8")); } catch { throw new HttpError(400, "Berkas bukan JSON yang valid."); }
  const restored = await restoreBackup(q, parseBackup(json));
  return { ok: true, restored };
});
