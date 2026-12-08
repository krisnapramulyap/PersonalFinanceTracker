/** Tabel yang ikut sinkronisasi inkremental (harus sama dengan daftar di db/migrations/0017_sync.sql). */
export const SYNC_TABLES = [
  "accounts", "categories", "transactions", "transfers", "pockets", "pocket_movements", "pocket_schedules",
  "cc_reservations", "budgets", "savings_goals", "savings_movements", "debts", "debt_payments", "bills", "subscriptions",
  "investment_holdings", "investment_trades", "investment_prices", "credit_card_details", "transaction_refunds",
] as const;
export type SyncTable = (typeof SYNC_TABLES)[number];

export interface SyncUpsert { table: SyncTable; id: string; seq: number; data: Record<string, unknown> }
export interface SyncDelete { table: SyncTable; id: string; seq: number }

/** Gabungkan perubahan dari semua tabel menjadi satu aliran berurut nomor, dipotong `limit`. Murni (tanpa I/O). */
export function mergeChanges(upserts: SyncUpsert[], deletes: SyncDelete[], since: number, limit: number) {
  const all = [
    ...upserts.map((u) => ({ op: "upsert" as const, ...u })),
    ...deletes.map((d) => ({ op: "delete" as const, ...d })),
  ].sort((a, b) => a.seq - b.seq || a.table.localeCompare(b.table) || a.id.localeCompare(b.id));
  const page = all.slice(0, limit);
  return {
    changes: page,
    cursor: page.length ? page[page.length - 1].seq : since,
    has_more: all.length > limit,
  };
}
