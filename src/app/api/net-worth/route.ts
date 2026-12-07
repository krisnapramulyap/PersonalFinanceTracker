import { route } from "@/server/http";

export const runtime = "nodejs";

/**
 * Kekayaan bersih ruang aktif = aset - kewajiban (basis kas). Lihat fungsi SQL net_worth() (migrasi 0018):
 * Pocket, tabungan, dan reservasi kartu kredit tidak ditambahkan karena dananya sudah ada di saldo rekening.
 */
export const GET = route(async ({ q }) => {
  const [r] = await q<{ d: unknown }>("select public.net_worth() as d");
  return r.d;
});
