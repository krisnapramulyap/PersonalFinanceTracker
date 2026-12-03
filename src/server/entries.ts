import "server-only";
import { z } from "zod";
import type { Q } from "./db";
import { HttpError } from "./http";

const iso = z.iso.datetime({ offset: true });
const nullableText = (max: number) => z.string().max(max).nullish().transform((v) => (v?.trim() ? v.trim() : null));

/** Satu pencatatan dari klien (form manual, suara, foto, atau antrean offline). `client_ref` membuatnya idempoten. */
export const EntrySchema = z.object({
  client_ref: z.uuid(),
  kind: z.enum(["income", "expense", "transfer", "debt_payable", "debt_receivable", "debt_repay", "debt_collect"]),
  amount: z.number().positive().max(999_999_999_999),
  account_id: z.uuid(),
  to_account_id: z.uuid().nullish(),
  category_id: z.uuid().nullish(),
  fee: z.number().min(0).max(999_999_999).nullish(),
  occurred_at: iso,
  description: nullableText(200),
  note: nullableText(1000),
  payment_method: z.enum(["cash", "debit", "credit", "transfer", "qris", "ewallet", "other"]).nullish(),
  source: z.enum(["manual", "voice", "ocr"]).default("manual"),
  merchant: nullableText(120),
  items: z.array(z.object({ name: z.string().max(120), qty: z.number(), price: z.number() })).max(60).nullish(),
  person_name: nullableText(80),
});
export type Entry = z.infer<typeof EntrySchema>;

export async function saveEntry(q: Q, e: Entry): Promise<void> {
  switch (e.kind) {
    case "income":
    case "expense": {
      if (!e.category_id) throw new HttpError(400, "Pilih kategori.");
      await q(
        `insert into transactions (account_id, category_id, kind, amount, occurred_at, description, note, payment_method, merchant, items, source, client_ref)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
         on conflict (user_id, client_ref) where client_ref is not null do nothing`,
        [e.account_id, e.category_id, e.kind, e.amount, e.occurred_at, e.description, e.note, e.payment_method ?? null, e.merchant,
         e.items ? JSON.stringify(e.items) : null, e.source, e.client_ref]);
      return;
    }
    case "transfer": {
      if (!e.to_account_id) throw new HttpError(400, "Pilih rekening tujuan.");
      await q(
        "select create_transfer($1::uuid, $2::uuid, $3::numeric, $4::numeric, $5::timestamptz, $6, $7, $8::uuid, $9)",
        [e.account_id, e.to_account_id, e.amount, e.fee ?? 0, e.occurred_at, e.description, e.note, e.client_ref, e.source]);
      return;
    }
    case "debt_payable":
    case "debt_receivable": {
      if (!e.person_name) throw new HttpError(400, "Isi nama orangnya.");
      await q(
        "select create_debt($1, $2, $3::numeric, $4::uuid, $5::timestamptz, null::date, $6, $7::uuid, $8)",
        [e.kind === "debt_payable" ? "payable" : "receivable", e.person_name, e.amount, e.account_id, e.occurred_at, e.description, e.client_ref, e.source]);
      return;
    }
    case "debt_repay":
    case "debt_collect": {
      if (!e.person_name) throw new HttpError(400, "Isi nama orangnya.");
      const direction = e.kind === "debt_repay" ? "payable" : "receivable";
      const rows = await q<{ id: string }>(
        `select id from debt_balances where direction = $1 and status <> 'paid' and lower(person_name) = lower($2)
          order by occurred_at limit 1`, [direction, e.person_name]);
      if (!rows[0]) throw new HttpError(400, `Tidak ada ${direction === "payable" ? "utang" : "piutang"} aktif atas nama ${e.person_name}.`);
      await q("select pay_debt($1::uuid, $2::numeric, $3::uuid, $4::timestamptz, $5, $6::uuid)",
        [rows[0].id, e.amount, e.account_id, e.occurred_at, e.note, e.client_ref]);
      return;
    }
  }
}
