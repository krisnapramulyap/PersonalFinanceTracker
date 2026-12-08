import { body, HttpError, route } from "@/server/http";
import { RULE_COLS, RuleBody } from "@/server/rules";

export const runtime = "nodejs";

/** Ganti seluruh aturan (PUT). Mengubah aturan tidak mengubah transaksi yang sudah tersimpan. */
export const PUT = route<{ id: string }>(async ({ req, q, params }) => {
  const r = await body(req, RuleBody);
  const rows = await q(
    `update transaction_rules set name = $2, priority = $3, is_active = $4, match_text = $5, match_kind = $6, min_amount = $7, max_amount = $8,
            set_category_id = $9, set_account_id = $10, set_note = $11 where id = $1::uuid returning id`,
    [params.id, r.name, r.priority, r.is_active, r.match_text ?? null, r.match_kind ?? null, r.min_amount ?? null, r.max_amount ?? null, r.set_category_id ?? null, r.set_account_id ?? null, r.set_note ?? null]);
  if (!rows.length) throw new HttpError(404, "Aturan tidak ditemukan.");
  return { ok: true };
});

export const GET = route<{ id: string }>(async ({ q, params }) => {
  const [row] = await q(`select ${RULE_COLS} from transaction_rules where id = $1::uuid`, [params.id]);
  if (!row) throw new HttpError(404, "Aturan tidak ditemukan.");
  return row;
});

export const DELETE = route<{ id: string }>(async ({ q, params }) => {
  await q("delete from transaction_rules where id = $1::uuid", [params.id]);
  return { ok: true };
});
