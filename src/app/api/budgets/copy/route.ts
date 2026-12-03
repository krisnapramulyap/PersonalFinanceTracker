import { z } from "zod";
import { body, route } from "@/server/http";

export const runtime = "nodejs";

const Copy = z.object({ from: z.string().regex(/^\d{4}-\d{2}$/), to: z.string().regex(/^\d{4}-\d{2}$/) });

/** Salin anggaran dari bulan lain (tidak menimpa yang sudah ada). */
export const POST = route(async ({ req, q }) => {
  const b = await body(req, Copy);
  const [r] = await q<{ n: number }>("select copy_budgets($1::date, $2::date) as n", [`${b.from}-01`, `${b.to}-01`]);
  return { copied: r.n };
});
