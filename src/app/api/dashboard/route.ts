import { z } from "zod";
import { HttpError, query, route } from "@/server/http";

export const runtime = "nodejs";

const Q = z.object({ start: z.iso.datetime({ offset: true }), end: z.iso.datetime({ offset: true }), tz: z.string().max(64).default("Asia/Jakarta") });

export const GET = route(async ({ req, q, user }) => {
  const p = Q.safeParse(Object.fromEntries(query(req)));
  if (!p.success) throw new HttpError(400, "Parameter periode tidak valid.");
  try {
    const [r] = await q<{ d: unknown }>("select dashboard_summary($1::timestamptz, $2::timestamptz, $3) as d", [p.data.start, p.data.end, p.data.tz]);
    const d = r.d as { recent?: { id: string }[] };
    if (user.household && d.recent?.length) { // akun gabungan: tampilkan siapa yang mencatat
      const names = await q<{ id: string; created_by_name: string | null }>("select id, created_by_name from transaction_details where id = any($1::uuid[])", [d.recent.map((x) => x.id)]);
      const byId = new Map(names.map((n) => [n.id, n.created_by_name]));
      for (const x of d.recent) (x as Record<string, unknown>).created_by_name = byId.get(x.id) ?? null;
    }
    return d;
  } catch (e) {
    if ((e as { code?: string }).code === "22023") throw new HttpError(400, "Zona waktu tidak valid.");
    throw e;
  }
});
