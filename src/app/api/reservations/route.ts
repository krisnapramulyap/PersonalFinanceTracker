import { z } from "zod";
import { body, HttpError, query, route } from "@/server/http";

export const runtime = "nodejs";

const Create = z.object({
  credit_account_id: z.uuid(),
  source_account_id: z.uuid(),
  source_pocket_id: z.uuid().nullish(),
  amount: z.number().positive().max(999_999_999_999),
  transaction_id: z.uuid().nullish(),
  note: z.string().trim().max(200).nullish(),
});

/** Penyisihan dana kartu kredit. ?credit= kartu, ?source= rekening sumber, ?status= (default held). */
export const GET = route(async ({ req, q }) => {
  const sp = query(req);
  const id = (k: string) => { const v = sp.get(k); if (v && !/^[0-9a-f-]{36}$/i.test(v)) throw new HttpError(400, "Parameter filter tidak valid."); return v; };
  const status = sp.get("status") ?? "held";
  if (!["held", "used", "released", "all"].includes(status)) throw new HttpError(400, "Parameter filter tidak valid.");
  const rows = await q(
    `select r.id, r.credit_account_id, ca.name as credit_account_name, r.transaction_id, r.source_account_id, sa.name as source_account_name,
            r.source_pocket_id, pk.name as source_pocket_name, r.amount, r.status, r.payment_transfer_id, r.note, r.created_at, r.closed_at,
            t.description as tx_description
       from cc_reservations r
       join accounts ca on ca.id = r.credit_account_id
       join accounts sa on sa.id = r.source_account_id
       left join pockets pk on pk.id = r.source_pocket_id
       left join transactions t on t.id = r.transaction_id
      where ($1::uuid is null or r.credit_account_id = $1::uuid) and ($2::uuid is null or r.source_account_id = $2::uuid)
        and ($3 = 'all' or r.status = $3)
      order by r.created_at desc limit 200`, [id("credit"), id("source"), status]);
  return { reservations: rows };
});

/** "Menyisihkan nanti" atau menambah penyisihan kapan saja. Ini BUKAN pembayaran kartu kredit. */
export const POST = route(async ({ req, q }) => {
  const b = await body(req, Create);
  const [r] = await q<{ id: string }>("select create_cc_reservation($1::uuid, $2::uuid, $3::uuid, $4::numeric, $5::uuid, $6) as id",
    [b.credit_account_id, b.source_account_id, b.source_pocket_id ?? null, b.amount, b.transaction_id ?? null, b.note ?? null]);
  return r;
});
