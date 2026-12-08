import { createHash } from "node:crypto";
import { z } from "zod";
import { body, HttpError, route } from "@/server/http";
import { parseBankEmail, redactSnippet } from "@/lib/bank-email";
import { loadRules } from "@/server/rules";
import { suggest } from "@/lib/rules";

export const runtime = "nodejs";

const Paste = z.object({
  text: z.string().trim().min(10, "Tempel isi email/notifikasi bank.").max(20_000),
  subject: z.string().trim().max(300).nullish(),
  sender: z.string().trim().max(200).nullish(),
});

/** Daftar kotak masuk. Item yang sudah dikonfirmasi (transaksi ber-client_ref = id item) otomatis ditandai selesai. */
export const GET = route(async ({ q }) => {
  await q(`update inbox_items i set status = 'accepted', transaction_id = t.id
             from transactions t where t.client_ref = i.id and i.status = 'pending'`);
  const rows = await q(
    `select id, source, sender, subject, snippet, received_at, draft, status, transaction_id, created_at
       from inbox_items where status <> 'dismissed' order by (status = 'pending') desc, received_at desc limit 200`);
  // Saran aturan dihitung saat dibaca (tidak disimpan); pengguna tetap mengonfirmasi draf.
  const rules = await loadRules(q);
  const items = rows.map((r) => {
    if (r.status !== "pending" || !rules.length) return r;
    const d = r.draft as { kind: "expense" | "income"; amount: number; merchant?: string | null; description?: string | null };
    return { ...r, suggestion: suggest(rules, d) };
  });
  return { items, pending: rows.filter((r) => r.status === "pending").length };
});

/**
 * Tempel email/notifikasi bank → draf di kotak masuk (BUKAN transaksi). Duplikat (isi sama) tidak dobel.
 */
export const POST = route(async ({ req, q }) => {
  const d = await body(req, Paste);
  const draft = parseBankEmail({ subject: d.subject, body: d.text, sender: d.sender });
  if (!draft) throw new HttpError(422, "Tidak menemukan nominal transaksi pada teks ini.");
  const key = [d.sender ?? "", draft.amount, draft.occurredAt.toISOString().slice(0, 16), draft.reference ?? draft.merchant ?? "", draft.kind].join("|");
  const hash = createHash("sha256").update(key).digest("hex");
  const [row] = await q<{ id: string; status: string; fresh: boolean }>(
    `insert into inbox_items (source, sender, subject, snippet, received_at, draft, dedupe_hash)
     values ('paste', $1, $2, $3, now(), $4::jsonb, $5)
     on conflict (user_id, dedupe_hash) do update set updated_at = now()
     returning id, status, (xmax = 0) as fresh`,
    [d.sender ?? null, d.subject ?? null, redactSnippet(d.text), JSON.stringify({ ...draft, occurredAt: draft.occurredAt.toISOString() }), hash]);
  return { id: row.id, duplicate: !row.fresh, status: row.status };
});
