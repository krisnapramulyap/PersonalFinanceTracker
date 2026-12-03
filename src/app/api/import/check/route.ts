import { z } from "zod";
import { hashRows } from "@/server/import-hash";
import { body, route } from "@/server/http";

export const runtime = "nodejs";

const RowSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  kind: z.enum(["income", "expense"]),
  amount: z.number().positive().max(1e13),
  description: z.string().max(300),
});

const Check = z.object({ account_id: z.string().uuid(), rows: z.array(RowSchema).min(1).max(5000) });

/** Menandai baris yang sudah pernah diimpor ke rekening ini (duplikat). */
export const POST = route(async ({ req, q }) => {
  const b = await body(req, Check);
  const hashes = hashRows(b.account_id, b.rows);
  const found = await q<{ import_hash: string }>("select import_hash from transactions where import_hash = any($1::text[])", [hashes]);
  const set = new Set(found.map((f) => f.import_hash));
  return { duplicates: hashes.map((h) => set.has(h)) };
});
