import "server-only";
import { z } from "zod";
import type { Q } from "./db";
import { HttpError } from "./http";
import { accountFx, hintRates, setTransactionFx } from "./fx";
import { impliedRate, toBase } from "@/lib/currency";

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
  source: z.enum(["manual", "voice", "ocr", "email"]).default("manual"),
  merchant: nullableText(120),
  items: z.array(z.object({ name: z.string().max(120), qty: z.number(), price: z.number() })).max(60).nullish(),
  person_name: nullableText(80),
  // Metode alokasi Pocket untuk pengeluaran dari rekening non-kartu-kredit (opsional: tanpa ini tidak ada perubahan alokasi)
  alloc_method: z.enum(["direct", "manual", "unallocated"]).nullish(),
  alloc_pocket_id: z.uuid().nullish(),
  alloc_overdraw: z.boolean().nullish(),
  // Penyisihan dana untuk pengeluaran kartu kredit (boleh dari Pocket/rekening mana pun; bukan pembayaran)
  reserve: z.array(z.object({ source_account_id: z.uuid(), source_pocket_id: z.uuid().nullish(), amount: z.number().positive().max(999_999_999_999) })).max(10).nullish(),
  // Transfer: alokasikan ulang dana yang masuk ke Pocket rekening tujuan / pakai penyisihan untuk membayar kartu kredit
  dest_pocket_id: z.uuid().nullish(),
  use_reservation_ids: z.array(z.uuid()).max(50).nullish(),
  // Multi-mata uang: kurs (asing → IDR) untuk rekening asing; `to_amount` = nominal yang diterima rekening tujuan (mata uang tujuan)
  fx_rate: z.number().positive().max(1e9).nullish(),
  to_amount: z.number().positive().max(999_999_999_999).nullish(),
});
export type Entry = z.infer<typeof EntrySchema>;

export async function saveEntry(q: Q, e: Entry): Promise<void> {
  switch (e.kind) {
    case "income":
    case "expense": {
      if (!e.category_id) throw new HttpError(400, "Pilih kategori.");
      const fx = await accountFx(q, e.account_id);
      if (fx && !e.fx_rate) throw new HttpError(400, "Isi kurs untuk rekening bermata uang asing.");
      const baseAmount = fx ? toBase(e.amount, e.fx_rate!) : e.amount;
      if (fx) await hintRates(q, { [e.account_id]: e.fx_rate! });
      const rows = await q<{ id: string }>(
        `insert into transactions (account_id, category_id, kind, amount, occurred_at, description, note, payment_method, merchant, items, source, client_ref)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
         on conflict (user_id, client_ref) where client_ref is not null do nothing
         returning id`,
        [e.account_id, e.category_id, e.kind, baseAmount, e.occurred_at, e.description, e.note, e.payment_method ?? null, e.merchant,
         e.items ? JSON.stringify(e.items) : null, e.source, e.client_ref]);
      const txId = rows[0]?.id;
      if (txId && fx) await setTransactionFx(q, txId, fx.currency, e.amount, e.fx_rate!);
      if (!txId || e.kind !== "expense") return; // duplikat (sudah tersimpan): jangan mengalokasikan dua kali
      if (e.alloc_method) {
        await q("select apply_expense_allocation($1::uuid, $2, $3::uuid, $4)", [txId, e.alloc_method, e.alloc_pocket_id ?? null, e.alloc_overdraw ?? false]);
      }
      for (const r of e.reserve ?? []) {
        await q("select create_cc_reservation($1::uuid, $2::uuid, $3::uuid, $4::numeric, $5::uuid, null)",
          [e.account_id, r.source_account_id, r.source_pocket_id ?? null, r.amount, txId]);
      }
      return;
    }
    case "transfer": {
      if (!e.to_account_id) throw new HttpError(400, "Pilih rekening tujuan.");
      const fromFx = await accountFx(q, e.account_id);
      const toFx = await accountFx(q, e.to_account_id);
      if (fromFx && !e.fx_rate) throw new HttpError(400, "Isi kurs untuk rekening bermata uang asing.");
      // nilai dasar transfer (kedua sisi sama): dari rekening asing = nominal × kurs; dari rekening IDR = nominal itu sendiri
      const base = fromFx ? toBase(e.amount, e.fx_rate!) : e.amount;
      let toNative = e.amount;
      if (toFx) {
        toNative = e.to_amount ?? (fromFx && fromFx.currency === toFx.currency ? e.amount : 0);
        if (!(toNative > 0)) throw new HttpError(400, "Isi nominal yang diterima rekening tujuan.");
      }
      const toRate = toFx ? impliedRate(base, toNative) : 0;
      if (fromFx || toFx) await hintRates(q, { ...(fromFx ? { [e.account_id]: e.fx_rate! } : {}), ...(toFx ? { [e.to_account_id]: toRate } : {}) });
      const feeBase = fromFx && e.fee ? toBase(e.fee, e.fx_rate!) : (e.fee ?? 0);
      const before = e.client_ref
        ? await q<{ id: string }>("select id from transfers where client_ref = $1::uuid", [e.client_ref])
        : [];
      const [tr] = await q<{ id: string }>(
        "select create_transfer($1::uuid, $2::uuid, $3::numeric, $4::numeric, $5::timestamptz, $6, $7, $8::uuid, $9) as id",
        [e.account_id, e.to_account_id, base, feeBase, e.occurred_at, e.description, e.note, e.client_ref, e.source]);
      if (before.length) return; // sudah tersimpan sebelumnya (idempoten)
      if (fromFx || toFx) {
        const legs = await q<{ id: string; kind: string }>("select id, kind from transactions where transfer_id = $1::uuid and kind in ('transfer_out', 'transfer_in')", [tr.id]);
        for (const l of legs) {
          if (l.kind === "transfer_out" && fromFx) await setTransactionFx(q, l.id, fromFx.currency, e.amount, e.fx_rate!);
          if (l.kind === "transfer_in" && toFx) await setTransactionFx(q, l.id, toFx.currency, toNative, toRate);
        }
      }
      if (e.use_reservation_ids?.length) await q("select use_cc_reservations($1::uuid, $2::uuid[])", [tr.id, e.use_reservation_ids]);
      if (e.dest_pocket_id) {
        const [inTx] = await q<{ id: string }>("select id from transactions where transfer_id = $1::uuid and kind = 'transfer_in'", [tr.id]);
        await q("select pocket_allocate($1::uuid, $2::numeric, null, $3::uuid)", [e.dest_pocket_id, base, inTx?.id ?? null]);
      }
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
