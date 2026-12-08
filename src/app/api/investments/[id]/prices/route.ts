import { z } from "zod";
import { body, route } from "@/server/http";

export const runtime = "nodejs";

const Price = z.object({
  price: z.number().positive().max(1e13),
  as_of: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

export const GET = route<{ id: string }>(async ({ q, params }) => ({
  rows: await q("select id, price, as_of, source from investment_prices where holding_id = $1::uuid order by as_of desc limit 365", [params.id]),
}));

/** Harga manual per unit pada tanggal tertentu; harga terbaru memperbarui nilai pasar (unit x harga). Satu harga per tanggal (diganti bila sudah ada). */
export const POST = route<{ id: string }>(async ({ req, q, params }) => {
  const p = await body(req, Price);
  const [row] = await q<{ id: string }>(
    `insert into investment_prices (holding_id, price, as_of) values ($1::uuid, $2, coalesce($3::date, current_date))
     on conflict (holding_id, as_of) do update set price = excluded.price, source = 'manual' returning id`,
    [params.id, p.price, p.as_of ?? null]);
  return row;
});
