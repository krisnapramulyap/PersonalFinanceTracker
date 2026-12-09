import "server-only";
import { createHash } from "node:crypto";
import { z } from "zod";
import type { Q } from "./db";
import { HttpError } from "./http";
import { saveEntry } from "./entries";
import { checkSplit } from "@/lib/split-bill";

export const SplitBillSchema = z.object({
  client_ref: z.uuid(),
  account_id: z.uuid(),
  category_id: z.uuid(),
  occurred_at: z.iso.datetime({ offset: true }),
  description: z.string().trim().min(1, "Isi keterangan tagihan.").max(150),
  total: z.number().positive().max(999_999_999_999),
  my_share: z.number().min(0).max(999_999_999_999),
  participants: z.array(z.object({ name: z.string().trim().min(1, "Isi nama temannya.").max(80), amount: z.number().positive().max(999_999_999_999) })).min(1).max(30),
});
export type SplitBill = z.infer<typeof SplitBillSchema>;

/** UUID turunan deterministik dari client_ref induk, agar mengirim ulang permintaan yang sama tidak menggandakan transaksi. */
export function childRef(parent: string, key: string): string {
  const h = createHash("sha256").update(`${parent}:${key}`).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

/** Satu pengeluaran (bagian Anda) + satu piutang per teman; semuanya dalam satu transaksi database (q dari route). */
export async function saveSplitBill(q: Q, b: SplitBill): Promise<{ expense: boolean; receivables: number }> {
  const c = checkSplit(b.total, b.my_share, b.participants);
  if (!c.ok) throw new HttpError(400, c.reason === "dup" ? "Nama teman tidak boleh kembar." : "Jumlah bagian harus sama dengan total tagihan.");
  if (b.my_share > 0) {
    await saveEntry(q, {
      client_ref: childRef(b.client_ref, "me"), kind: "expense", amount: b.my_share, account_id: b.account_id, category_id: b.category_id,
      occurred_at: b.occurred_at, description: b.description, source: "manual",
    } as Parameters<typeof saveEntry>[1]);
  }
  for (const [i, p] of b.participants.entries()) {
    await saveEntry(q, {
      client_ref: childRef(b.client_ref, `p${i}`), kind: "debt_receivable", amount: p.amount, account_id: b.account_id,
      occurred_at: b.occurred_at, description: `Bagi tagihan: ${b.description}`, person_name: p.name, source: "manual",
    } as Parameters<typeof saveEntry>[1]);
  }
  return { expense: b.my_share > 0, receivables: b.participants.length };
}
