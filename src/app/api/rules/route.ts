import { body, HttpError, route } from "@/server/http";
import { RULE_COLS, RuleBody } from "@/server/rules";

export const runtime = "nodejs";

export const GET = route(async ({ q }) => ({
  rules: await q(`select ${RULE_COLS} from transaction_rules order by priority, name limit 500`),
}));

export const POST = route(async ({ req, q }) => {
  const r = await body(req, RuleBody);
  try {
    const [row] = await q<{ id: string }>(
      `insert into transaction_rules (name, priority, is_active, match_text, match_kind, min_amount, max_amount, set_category_id, set_account_id, set_note)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) returning id`,
      [r.name, r.priority, r.is_active, r.match_text ?? null, r.match_kind ?? null, r.min_amount ?? null, r.max_amount ?? null, r.set_category_id ?? null, r.set_account_id ?? null, r.set_note ?? null]);
    return row;
  } catch (e) {
    if ((e as { code?: string }).code === "23503") throw new HttpError(400, "Kategori atau rekening tidak ditemukan.");
    throw e;
  }
});
