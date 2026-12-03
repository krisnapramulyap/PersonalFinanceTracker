import { z } from "zod";
import { body, HttpError, route } from "@/server/http";

export const runtime = "nodejs";

const Schema = z.object({
  account_id: z.uuid(),
  items: z.array(z.object({ pocket_id: z.uuid(), balance: z.number().min(0).max(999_999_999_999) })).min(1).max(100),
  description: z.string().trim().max(200).nullish(),
});

/**
 * Atur saldo beberapa Pocket sekaligus (satu transaksi DB): yang turun dikembalikan ke "belum dialokasikan" lebih dulu,
 * lalu yang naik diambil dari sana. Gagal bila total melebihi saldo belum dialokasikan. Semuanya tercatat di riwayat.
 */
export const POST = route(async ({ req, q }) => {
  const b = await body(req, Schema);
  const ids = b.items.map((i) => i.pocket_id);
  if (new Set(ids).size !== ids.length) throw new HttpError(400, "Pocket tidak boleh dipilih dua kali.");
  const rows = await q<{ id: string; balance: string }>(
    "select id, balance from pocket_balances where account_id = $1::uuid and status = 'active' and id = any($2::uuid[])", [b.account_id, ids]);
  if (rows.length !== ids.length) throw new HttpError(404, "Pocket tidak ditemukan.");
  const cur = new Map(rows.map((r) => [r.id, Number(r.balance)]));
  const diffs = b.items.map((i) => ({ id: i.pocket_id, d: Math.round((i.balance - cur.get(i.pocket_id)!) * 100) / 100 })).filter((x) => x.d !== 0);
  const note = b.description ?? null;
  for (const x of diffs.filter((y) => y.d < 0)) await q("select pocket_deallocate($1::uuid, $2::numeric, $3)", [x.id, -x.d, note]);
  for (const x of diffs.filter((y) => y.d > 0)) await q("select pocket_allocate($1::uuid, $2::numeric, $3)", [x.id, x.d, note]);
  return { changed: diffs.length };
});
