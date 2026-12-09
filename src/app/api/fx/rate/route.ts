import { z } from "zod";
import { HttpError, query, route } from "@/server/http";
import { fetchIdrRate } from "@/server/market-data";
import { FOREIGN_CURRENCIES } from "@/lib/currency";

export const runtime = "nodejs";

const Q = z.object({ currency: z.enum(FOREIGN_CURRENCIES) });

/** Saran kurs 1 unit mata uang asing → IDR (Frankfurter, sumber terbuka tanpa kunci). Hanya saran: pengguna tetap mengisi/mengubah kurs sendiri.
 *  `rate: null` bila sumber tidak mencakup mata uang itu (mis. SAR) atau sedang tidak tersedia. */
export const GET = route(async ({ req }) => {
  const p = Q.safeParse(Object.fromEntries(query(req)));
  if (!p.success) throw new HttpError(400, "Mata uang tidak didukung.");
  const r = await fetchIdrRate(p.data.currency);
  return { currency: p.data.currency, rate: r?.rate ?? null, date: r?.date ?? null };
});
