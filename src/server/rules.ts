import { z } from "zod";
import type { Rule } from "@/lib/rules";
type Q = <T = Record<string, unknown>>(sql: string, params?: unknown[]) => Promise<T[]>;

export const RULE_COLS = `id, name, priority, is_active, match_text, match_kind, min_amount::float as min_amount, max_amount::float as max_amount,
  set_category_id, set_account_id, set_note`;

export async function loadRules(q: Q): Promise<Rule[]> {
  return q<Rule>(`select ${RULE_COLS} from transaction_rules where is_active order by priority, name limit 500`);
}

export const RuleBody = z.object({
  name: z.string().trim().min(1, "Nama aturan wajib diisi").max(80),
  priority: z.number().int().min(0).max(10000).default(100),
  is_active: z.boolean().default(true),
  match_text: z.string().trim().min(1).max(80).nullish(),
  match_kind: z.enum(["expense", "income"]).nullish(),
  min_amount: z.number().min(0).max(1e13).nullish(),
  max_amount: z.number().min(0).max(1e13).nullish(),
  set_category_id: z.string().uuid().nullish(),
  set_account_id: z.string().uuid().nullish(),
  set_note: z.string().trim().min(1).max(200).nullish(),
}).superRefine((r, ctx) => {
  if (!r.match_text && !r.match_kind && r.min_amount == null && r.max_amount == null) ctx.addIssue({ code: "custom", message: "Isi minimal satu syarat (teks, jenis, atau nominal)." });
  if (!r.set_category_id && !r.set_account_id && !r.set_note) ctx.addIssue({ code: "custom", message: "Pilih minimal satu hasil (kategori, rekening, atau catatan)." });
  if (r.min_amount != null && r.max_amount != null && r.min_amount > r.max_amount) ctx.addIssue({ code: "custom", message: "Nominal minimum melebihi maksimum." });
});

