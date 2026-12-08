import "server-only";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { Q } from "./db";
import { HttpError } from "./http";

export const BACKUP_FORMAT = "sft-backup";
export const BACKUP_VERSION = 1;

/** Tabel yang dicadangkan beserta kolomnya (urutan = urutan pemulihan, sesuai ketergantungan kunci asing). */
const TABLES = {
  categories: ["id", "name", "kind", "icon", "color", "sort_order", "parent_id"],
  accounts: ["id", "name", "type", "icon", "color", "initial_balance", "is_active", "sort_order", "default_alloc_method"],
  pockets: ["id", "account_id", "name", "icon", "color", "target_amount", "status", "sort_order"],
  pocket_schedules: ["id", "pocket_id", "amount", "period", "anchor_day", "next_run_date", "on_short", "is_active", "last_run_date", "last_status"],
  transfers: ["id", "from_account_id", "to_account_id", "amount", "fee", "occurred_at", "description", "note", "client_ref"],
  debts: ["id", "direction", "person_name", "amount", "account_id", "occurred_at", "due_date", "description", "status", "client_ref"],
  debt_payments: ["id", "debt_id", "amount", "account_id", "paid_at", "note", "client_ref"],
  bills: ["id", "name", "bill_type", "amount", "next_due_date", "frequency", "account_id", "category_id", "total_installments", "paid_installments", "remind_days_before", "is_active", "note", "anchor_day"],
  subscriptions: ["id", "name", "amount", "period", "next_payment_date", "account_id", "category_id", "auto_record", "remind_days_before", "is_active", "note", "anchor_day"],
  import_history: ["id", "file_name", "account_id", "row_count", "imported_count", "skipped_count"],
  transactions: ["id", "account_id", "category_id", "kind", "amount", "occurred_at", "description", "note", "payment_method", "merchant", "items", "source", "transfer_id", "debt_id", "debt_payment_id", "bill_id", "subscription_id", "period_date", "import_id", "import_hash", "client_ref", "alloc_method", "alloc_pocket_id", "alloc_amount", "alloc_overdraw", "alloc_at"],
  cc_reservations: ["id", "credit_account_id", "transaction_id", "source_account_id", "source_pocket_id", "amount", "status", "payment_transfer_id", "note", "closed_at"],
  pocket_movements: ["id", "pocket_id", "transaction_id", "reservation_id", "group_id", "movement_type", "amount", "description", "created_at"],
  budgets: ["id", "category_id", "month", "amount"],
  savings_goals: ["id", "name", "target_amount", "target_date", "account_id", "icon", "color", "is_archived"],
  savings_movements: ["id", "goal_id", "kind", "amount", "occurred_at", "note", "transfer_id", "client_ref"],
  investment_holdings: ["id", "account_id", "name", "asset_type", "symbol", "units", "cost_basis", "market_value", "valued_at", "note", "is_active", "external_symbol", "price_divisor"],
  investment_trades: ["id", "holding_id", "trade_type", "units", "price", "amount", "fee", "occurred_at", "note", "transfer_id", "transaction_id", "client_ref"],
  investment_prices: ["id", "holding_id", "price", "as_of", "source"],
  transaction_refunds: ["id", "refund_tx_id", "original_tx_id"],
  transaction_rules: ["id", "name", "priority", "is_active", "match_text", "match_kind", "min_amount", "max_amount", "set_category_id", "set_account_id", "set_note"],
  credit_card_details: ["id", "account_id", "credit_limit", "statement_day", "due_day", "annual_fee", "interest_rate_pct", "status", "note"],
} as const;
type TableName = keyof typeof TABLES;
/** Nilai bawaan untuk kolom wajib yang tidak ada di cadangan lama (sebelum fitur Pocket). */
const DEFAULTS: Record<string, Record<string, unknown>> = {
  accounts: { default_alloc_method: "manual" },
  pockets: { icon: "wallet", color: "#059669", status: "active", sort_order: 0 },
  transactions: { alloc_amount: 0, alloc_overdraw: false },
  pocket_schedules: { on_short: "wait", is_active: true },
};
const ORDER = Object.keys(TABLES) as TableName[];

/** Kolom -> tabel yang dirujuk. Id lama dipetakan ke id baru saat pemulihan agar tidak bentrok dengan akun lain. */
const REFS: Record<string, Partial<Record<string, TableName>>> = {
  pockets: { account_id: "accounts" },
  pocket_schedules: { pocket_id: "pockets" },
  transfers: { from_account_id: "accounts", to_account_id: "accounts" },
  debts: { account_id: "accounts" },
  debt_payments: { debt_id: "debts", account_id: "accounts" },
  bills: { account_id: "accounts", category_id: "categories" },
  subscriptions: { account_id: "accounts", category_id: "categories" },
  import_history: { account_id: "accounts" },
  transactions: { account_id: "accounts", category_id: "categories", transfer_id: "transfers", debt_id: "debts", debt_payment_id: "debt_payments", bill_id: "bills", subscription_id: "subscriptions", import_id: "import_history", alloc_pocket_id: "pockets" },
  cc_reservations: { credit_account_id: "accounts", transaction_id: "transactions", source_account_id: "accounts", source_pocket_id: "pockets", payment_transfer_id: "transfers" },
  pocket_movements: { pocket_id: "pockets", transaction_id: "transactions", reservation_id: "cc_reservations" },
  budgets: { category_id: "categories" },
  categories: { parent_id: "categories" },
  savings_goals: { account_id: "accounts" },
  savings_movements: { goal_id: "savings_goals", transfer_id: "transfers" },
  investment_holdings: { account_id: "accounts" },
  investment_trades: { holding_id: "investment_holdings", transfer_id: "transfers", transaction_id: "transactions" },
  investment_prices: { holding_id: "investment_holdings" },
  credit_card_details: { account_id: "accounts" },
  transaction_rules: { set_category_id: "categories", set_account_id: "accounts" },
  transaction_refunds: { refund_tx_id: "transactions", original_tx_id: "transactions" },
};
const REQUIRED_REFS = new Set(["transaction_refunds.refund_tx_id", "transaction_refunds.original_tx_id", "transfers.from_account_id", "transfers.to_account_id", "debt_payments.debt_id", "transactions.account_id", "pockets.account_id", "pocket_schedules.pocket_id", "pocket_movements.pocket_id", "cc_reservations.credit_account_id", "cc_reservations.source_account_id", "budgets.category_id", "savings_movements.goal_id", "investment_holdings.account_id", "investment_trades.holding_id", "investment_prices.holding_id"]);

export interface Backup {
  format: typeof BACKUP_FORMAT;
  version: number;
  exported_at: string;
  profile: Record<string, unknown>;
  tables: Record<TableName, Record<string, unknown>[]>;
}

export async function createBackup(q: Q): Promise<Backup> {
  const tables = {} as Backup["tables"];
  for (const t of ORDER) {
    const order = t === "transactions" ? "occurred_at, created_at" : "created_at, id";
    tables[t] = await q(`select ${TABLES[t].join(", ")} from ${t} order by ${order}`);
  }
  const [profile] = await q("select full_name, currency, date_format, timezone, theme, notification_prefs, period_mode, payday_day, budget_rollover, tracking_mode, enabled_modules, dashboard_widgets from profiles limit 1");
  return { format: BACKUP_FORMAT, version: BACKUP_VERSION, exported_at: new Date().toISOString(), profile: profile ?? {}, tables };
}

const Rows = z.array(z.record(z.string(), z.unknown())).max(300_000);
const BackupSchema = z.object({
  format: z.literal(BACKUP_FORMAT),
  version: z.number().int().max(BACKUP_VERSION, "Berkas cadangan dibuat oleh versi aplikasi yang lebih baru."),
  exported_at: z.string().optional(),
  profile: z.record(z.string(), z.unknown()).default({}),
  tables: z.object(Object.fromEntries(ORDER.map((t) => [t, Rows.default([])])) as Record<TableName, z.ZodDefault<typeof Rows>>),
});

/** Ringkasan isi berkas (tanpa mengubah apa pun) untuk konfirmasi sebelum memulihkan. */
export function summarize(b: Backup): Record<TableName, number> {
  return Object.fromEntries(ORDER.map((t) => [t, b.tables[t].length])) as Record<TableName, number>;
}

export function parseBackup(json: unknown): Backup {
  const r = BackupSchema.safeParse(json);
  if (!r.success) {
    const i = r.error.issues[0];
    throw new HttpError(400, i?.path.length ? `Berkas cadangan tidak valid (${i.path.join(".")}: ${i.message}).` : `Berkas cadangan tidak valid: ${i?.message ?? "format salah"}`);
  }
  return r.data as unknown as Backup;
}

/**
 * Mengganti SELURUH data pengguna dengan isi cadangan, dalam satu transaksi: bila ada kesalahan, data lama tetap utuh.
 * Semua id dibuat baru (dipetakan) sehingga cadangan dari akun lain pun dapat dipulihkan tanpa bentrok.
 */
export async function restoreBackup(q: Q, b: Backup): Promise<Record<TableName, number>> {
  const total = ORDER.reduce((s, t) => s + b.tables[t].length, 0);
  if (total > 300_000) throw new HttpError(413, "Cadangan terlalu besar.");

  const maps = {} as Record<TableName, Map<string, string>>;
  for (const t of ORDER) {
    maps[t] = new Map();
    for (const row of b.tables[t]) {
      const id = row.id;
      if (typeof id !== "string") throw new HttpError(400, `Berkas cadangan tidak valid: ada baris ${t} tanpa id.`);
      maps[t].set(id, randomUUID());
    }
  }

  // hapus data lama (urutan menghormati kunci asing; RLS membatasi pada milik pengguna ini)
  for (const t of ["transaction_rules", "transaction_refunds", "credit_card_details", "investment_prices", "investment_trades", "investment_holdings", "pocket_schedules", "cc_reservations", "pocket_movements", "pockets", "transactions", "savings_movements", "savings_goals", "budgets", "debt_payments", "debts", "transfers", "bills", "subscriptions", "import_history", "categories", "accounts"]) {
    await q(`delete from ${t}`);
  }

  for (const t of ORDER) {
    const cols = TABLES[t];
    const refs = REFS[t] ?? {};
    const rows = b.tables[t].map((row) => {
      const out: Record<string, unknown> = {};
      for (const c of cols) {
        let v = row[c] ?? DEFAULTS[t]?.[c] ?? null;
        if (c === "id") v = maps[t].get(row.id as string) ?? null;
        else if (refs[c] && v !== null) {
          const mapped = maps[refs[c]!].get(String(v));
          if (!mapped) {
            if (REQUIRED_REFS.has(`${t}.${c}`)) throw new HttpError(400, `Berkas cadangan tidak konsisten (${t}.${c} merujuk data yang tidak ada).`);
            v = null;
          } else v = mapped;
        }
        out[c] = v;
      }
      return out;
    });
    if (!rows.length) continue;
    // sisipkan per 2.000 baris; kolom diisi dari tipe tabel sehingga validasi/constraint DB tetap berlaku
    for (let i = 0; i < rows.length; i += 2000) {
      try {
        await q(`insert into ${t} (${cols.join(", ")}) select ${cols.join(", ")} from jsonb_populate_recordset(null::${t}, $1::jsonb)`, [JSON.stringify(rows.slice(i, i + 2000))]);
      } catch (e) {
        const pg = e as { code?: string; message?: string };
        if (pg.code && /^(22|23|42)/.test(pg.code)) throw new HttpError(400, `Gagal memulihkan data ${t}: ${pg.message ?? "data tidak valid"}`);
        throw e;
      }
    }
  }

  const p = b.profile;
  const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : null);
  await q(
    `update profiles set full_name = coalesce($1, full_name),
            currency = case when $2::text ~ '^[A-Z]{3}$' then $2 else currency end,
            date_format = coalesce($3, date_format),
            timezone = coalesce($4, timezone),
            theme = case when $5::text in ('light','dark','system') then $5 else theme end,
            period_mode = case when $6::text = 'month' or ($6::text = 'payday' and $7::int between 1 and 31) then $6 else period_mode end,
            payday_day = case when $6::text = 'month' then null when $6::text = 'payday' and $7::int between 1 and 31 then $7::int else payday_day end,
            budget_rollover = coalesce($8::boolean, budget_rollover),
            tracking_mode = case when $9::text in ('simple','standard','advanced') then $9 else tracking_mode end,
            enabled_modules = case when jsonb_typeof($10::jsonb) = 'object' then $10::jsonb else enabled_modules end,
            dashboard_widgets = case when jsonb_typeof($11::jsonb) = 'array' then $11::jsonb else dashboard_widgets end`,
    [str(p.full_name, 100), str(p.currency, 3), str(p.date_format, 20), str(p.timezone, 64), str(p.theme, 10),
     str(p.period_mode, 10), typeof p.payday_day === "number" ? p.payday_day : null, typeof p.budget_rollover === "boolean" ? p.budget_rollover : null,
     str(p.tracking_mode, 10), p.enabled_modules && typeof p.enabled_modules === "object" && !Array.isArray(p.enabled_modules) ? JSON.stringify(p.enabled_modules) : null, Array.isArray(p.dashboard_widgets) ? JSON.stringify(p.dashboard_widgets) : null]);

  return summarize(b);
}
