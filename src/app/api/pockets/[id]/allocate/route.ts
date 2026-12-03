import { z } from "zod";
import { body, route } from "@/server/http";

export const runtime = "nodejs";

const Schema = z.object({
  direction: z.enum(["in", "out"]), // in: dari belum dialokasikan ke Pocket; out: dari Pocket kembali ke belum dialokasikan
  amount: z.number().positive().max(999_999_999_999),
  description: z.string().trim().max(200).nullish(),
});

/** Penyesuaian alokasi manual (selalu atas permintaan pengguna) — tercatat di riwayat. */
export const POST = route<{ id: string }>(async ({ req, q, params }) => {
  const b = await body(req, Schema);
  await q(b.direction === "in" ? "select pocket_allocate($1::uuid, $2::numeric, $3)" : "select pocket_deallocate($1::uuid, $2::numeric, $3)",
    [params.id, b.amount, b.description ?? null]);
  const [p] = await q("select id, balance from pocket_balances where id = $1::uuid", [params.id]);
  return { pocket: p };
});
