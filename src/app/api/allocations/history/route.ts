import { z } from "zod";
import { HttpError, query, route } from "@/server/http";

export const runtime = "nodejs";

const Q = z.object({
  account: z.uuid().optional(),
  pocket: z.uuid().optional(),
  scope: z.enum(["all", "manual", "transaction", "reservation"]).default("all"),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

const SCOPE: Record<string, string[]> = {
  manual: ["allocate", "deallocate", "transfer_in", "transfer_out", "adjust"],
  transaction: ["spend", "refund"],
  reservation: ["reserve", "unreserve"],
};

/** Riwayat penyesuaian alokasi Pocket (terpisah dari riwayat transaksi). */
export const GET = route(async ({ req, q }) => {
  const p = Q.safeParse(Object.fromEntries(query(req)));
  if (!p.success) throw new HttpError(400, "Parameter filter tidak valid.");
  const f = p.data;
  const rows = await q(
    `select m.id, m.movement_type, m.amount, m.description, m.created_at, m.transaction_id, m.reservation_id,
            pk.id as pocket_id, pk.name as pocket_name, pk.color as pocket_color, pk.account_id, a.name as account_name,
            t.description as tx_description, count(*) over()::int as total
       from pocket_movements m
       join pockets pk on pk.id = m.pocket_id
       join accounts a on a.id = pk.account_id
       left join transactions t on t.id = m.transaction_id
      where ($1::uuid is null or pk.account_id = $1::uuid) and ($2::uuid is null or m.pocket_id = $2::uuid)
        and ($3::text[] is null or m.movement_type = any($3::text[]))
      order by m.created_at desc, m.id limit $4 offset $5`,
    [f.account ?? null, f.pocket ?? null, f.scope === "all" ? null : SCOPE[f.scope], f.limit, f.offset]);
  return { rows: rows.map(({ total: _t, ...r }) => r), total: (rows[0] as { total?: number } | undefined)?.total ?? 0 };
});
