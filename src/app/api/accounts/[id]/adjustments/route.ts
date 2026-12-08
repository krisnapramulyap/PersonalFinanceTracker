import { route } from "@/server/http";

export const runtime = "nodejs";

/** Riwayat penyesuaian saldo awal rekening (terbaru dulu). Hanya catatan; saldo tetap diturunkan dari transaksi. */
export const GET = route<{ id: string }>(async ({ q, params }) => {
  const rows = await q(
    `select id, old_initial::float8 as old_initial, new_initial::float8 as new_initial, diff::float8 as diff, created_at
       from account_adjustments where account_id = $1::uuid order by created_at desc limit 100`, [params.id]);
  return { adjustments: rows };
});
