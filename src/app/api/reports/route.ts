import { z } from "zod";
import { buildReport } from "@/server/reports";
import { HttpError, query, route } from "@/server/http";

export const runtime = "nodejs";

const Q = z.object({ start: z.iso.datetime({ offset: true }), end: z.iso.datetime({ offset: true }), tz: z.string().max(64).default("Asia/Jakarta") });

export const GET = route(async ({ req, q }) => {
  const p = Q.safeParse(Object.fromEntries(query(req)));
  if (!p.success) throw new HttpError(400, "Parameter periode tidak valid.");
  if (new Date(p.data.end) <= new Date(p.data.start)) throw new HttpError(400, "Tanggal akhir harus setelah tanggal awal.");
  try {
    return await buildReport(q, p.data.start, p.data.end, p.data.tz);
  } catch (e) {
    if ((e as { code?: string }).code === "22023") throw new HttpError(400, "Zona waktu tidak valid.");
    throw e;
  }
});
