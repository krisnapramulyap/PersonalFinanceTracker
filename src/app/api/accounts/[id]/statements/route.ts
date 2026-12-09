import { HttpError, route } from "@/server/http";
import { statementCycles } from "@/lib/card-cycle";
import { todayIn } from "@/server/budget-period";

export const runtime = "nodejs";

/**
 * Tagihan kartu kredit per siklus, DITURUNKAN dari transaksi (tidak ada saldo yang disimpan). ?count=6&tz=Asia/Jakarta
 * Per siklus: saldo awal/akhir, pembelian, pembayaran (transfer masuk), lainnya (selisih agar sama dengan saldo akhir),
 * tagihan = utang di akhir siklus. Hanya informasi; tidak mengubah saldo atau laporan.
 */
export const GET = route<{ id: string }>(async ({ q, req, params }) => {
  const sp = new URL(req.url).searchParams;
  const tz = sp.get("tz") || "Asia/Jakarta";
  const count = Math.min(12, Math.max(1, Number(sp.get("count")) || 6));
  const [acc] = await q<{ type: string; initial_balance: number }>("select type, initial_balance::float as initial_balance from accounts where id = $1::uuid", [params.id]);
  if (!acc) throw new HttpError(404, "Rekening tidak ditemukan.");
  if (acc.type !== "credit") throw new HttpError(400, "Tagihan hanya untuk rekening Kartu kredit.");
  const [card] = await q<{ statement_day: number | null; due_day: number | null }>("select statement_day, due_day from credit_card_details where account_id = $1::uuid", [params.id]);
  if (!card?.statement_day) return { configured: false, statements: [] };
  const today = await todayIn(q, tz);
  const cycles = statementCycles(today, card.statement_day, card.due_day, count);
  const bal = async (before: string) => Number((await q<{ v: string }>(
    "select (a.initial_balance + coalesce(sum(t.signed_amount), 0))::text as v from accounts a left join transactions t on t.account_id = a.id and t.occurred_at < ($2::date::timestamp at time zone $3) where a.id = $1::uuid group by a.initial_balance",
    [params.id, before, tz]))[0].v);
  const statements = [];
  for (const c of cycles) {
    const opening = await bal(c.start), closing = await bal(c.nextStart);
    const [m] = await q<{ purchases: string; payments: string }>(
      `select coalesce(sum(-signed_amount) filter (where kind = 'expense'), 0)::text as purchases,
              coalesce(sum(signed_amount) filter (where kind = 'transfer_in'), 0)::text as payments
         from transactions where account_id = $1::uuid and occurred_at >= ($2::date::timestamp at time zone $4) and occurred_at < ($3::date::timestamp at time zone $4)`,
      [params.id, c.start, c.nextStart, tz]);
    const purchases = Number(m.purchases), payments = Number(m.payments);
    const owed = Math.max(0, -closing);
    let paidAfter = 0;
    if (!c.open) {
      const [p] = await q<{ v: string }>(
        `select coalesce(sum(signed_amount), 0)::text as v from transactions where account_id = $1::uuid and kind = 'transfer_in'
            and occurred_at >= ($2::date::timestamp at time zone $4) and occurred_at < ($3::date::timestamp at time zone $4)`,
        [params.id, c.nextStart, c.due ? new Date(Date.parse(c.due + "T00:00:00Z") + 86400000).toISOString().slice(0, 10) : c.nextStart, tz]);
      paidAfter = Number(p.v);
    }
    statements.push({
      ...c, opening_balance: opening, closing_balance: closing, purchases, payments,
      other: Math.round((closing - opening - payments + purchases) * 100) / 100,
      statement_amount: owed, paid_after_statement: paidAfter, settled: !c.open && owed > 0 ? paidAfter >= owed : null,
    });
  }
  return { configured: true, statement_day: card.statement_day, due_day: card.due_day, today, statements };
});
