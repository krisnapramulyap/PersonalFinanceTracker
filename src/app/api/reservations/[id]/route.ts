import { route } from "@/server/http";

export const runtime = "nodejs";

/** Lepaskan penyisihan: dana kembali ke Pocket asal / saldo belum dialokasikan. */
export const DELETE = route<{ id: string }>(async ({ q, params }) => {
  await q("select release_cc_reservation($1::uuid)", [params.id]);
  return { ok: true };
});
