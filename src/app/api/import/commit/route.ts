import { z } from "zod";
import { hashRows } from "@/server/import-hash";
import { body, HttpError, route } from "@/server/http";

export const runtime = "nodejs";

const Row = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  kind: z.enum(["income", "expense"]),
  amount: z.number().positive().max(1e13),
  description: z.string().max(300),
  category_id: z.string().uuid().nullable().optional(),
});
const Commit = z.object({
  account_id: z.string().uuid(),
  file_name: z.string().trim().min(1).max(200),
  tz: z.string().max(64).default("Asia/Jakarta"),
  rows: z.array(Row).min(1, "Tidak ada baris untuk diimpor.").max(2000, "Maksimal 2.000 baris per impor."),
});

/**
 * Menyimpan baris mutasi yang sudah diperiksa pengguna. Atomik (satu transaksi DB) dan idempoten:
 * baris yang sidiknya sudah ada dilewati, sehingga mengimpor berkas yang sama dua kali tidak menggandakan data.
 */
export const POST = route(async ({ req, q }) => {
  const b = await body(req, Commit);
  const hashes = hashRows(b.account_id, b.rows);
  const [hist] = await q<{ id: string }>(
    "insert into import_history (file_name, account_id, row_count) values ($1, $2::uuid, $3) returning id", [b.file_name, b.account_id, b.rows.length]);
  let inserted: { id: string }[];
  try {
    inserted = await q<{ id: string }>(
      `insert into transactions (account_id, category_id, kind, amount, occurred_at, description, source, import_id, import_hash)
       select $1::uuid, t.c, t.k, t.a, (t.d::timestamp + time '12:00') at time zone $2, nullif(left(t.ds, 200), ''), 'import', $3::uuid, t.h
         from unnest($4::uuid[], $5::text[], $6::numeric[], $7::date[], $8::text[], $9::text[]) as t(c, k, a, d, ds, h)
       on conflict (user_id, import_hash) where import_hash is not null do nothing
       returning id`,
      [b.account_id, b.tz, hist.id, b.rows.map((r) => r.category_id ?? null), b.rows.map((r) => r.kind), b.rows.map((r) => r.amount),
       b.rows.map((r) => r.date), b.rows.map((r) => r.description), hashes]);
  } catch (e) {
    if ((e as { code?: string }).code === "22023") throw new HttpError(400, "Zona waktu tidak valid.");
    throw e;
  }
  await q("update import_history set imported_count = $2, skipped_count = $3 where id = $1::uuid", [hist.id, inserted.length, b.rows.length - inserted.length]);
  return { import_id: hist.id, imported: inserted.length, skipped: b.rows.length - inserted.length };
});
