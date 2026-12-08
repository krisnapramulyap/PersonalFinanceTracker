import "server-only";
import type { InsightInput } from "@/lib/insights";
import { addDays, diffDays, periodFor } from "@/lib/financial-period";
import { budgetProgressFor, loadPeriodPrefs, periodsAround, todayIn } from "./budget-period";
import type { Q } from "./db";

/** Mengumpulkan agregat nyata untuk analisis (semua dihitung di database, dalam zona waktu pengguna dan periode keuangan pengguna). */
export async function collectInsightInput(q: Q, tz: string): Promise<InsightInput> {
  // periode keuangan pengguna (bulan kalender / gajian): "bulan ini" = periode berjalan, "bulan lalu" = periode sebelumnya
  const prefs = await loadPeriodPrefs(q);
  const today = await todayIn(q, tz);
  const { cur, prev, label } = periodsAround(today, prefs.cfg);
  const p2 = periodFor(addDays(prev.start, -1), prefs.cfg);
  const p3 = periodFor(addDays(p2.start, -1), prefs.cfg);
  // batas dalam waktu lokal (timestamp tanpa zona), dibandingkan dengan occurred_at at time zone tz
  const W = [cur.start, cur.nextStart, prev.start, p2.start, p3.start];

  const [t] = await q<Record<string, string | number>>(
    `with t as (select x.kind, x.amount, (x.occurred_at at time zone $1) as l
                  from pl_entries x where x.kind in ('income','expense') and (x.occurred_at at time zone $1) >= $6::date)
     select coalesce(sum(amount) filter (where kind = 'income'  and l >= $2::date and l < $3::date), 0) as cur_income,
            coalesce(sum(amount) filter (where kind = 'expense' and l >= $2::date and l < $3::date), 0) as cur_expense,
            coalesce(sum(amount) filter (where kind = 'income'  and l >= $4::date and l < $2::date), 0) as prev_income,
            coalesce(sum(amount) filter (where kind = 'expense' and l >= $4::date and l < $2::date), 0) as prev_expense,
            coalesce(sum(amount) filter (where kind = 'expense' and l >= $6::date and l < $2::date), 0)
              / greatest((case when coalesce(sum(amount) filter (where kind = 'expense' and l >= $4::date and l < $2::date), 0) > 0 then 1 else 0 end)
                       + (case when coalesce(sum(amount) filter (where kind = 'expense' and l >= $5::date and l < $4::date), 0) > 0 then 1 else 0 end)
                       + (case when coalesce(sum(amount) filter (where kind = 'expense' and l >= $6::date and l < $5::date), 0) > 0 then 1 else 0 end), 1) as avg_expense
       from t`, [tz, W[0], W[1], W[2], W[3], W[4]]);

  const cats = await q<{ name: string; cur: number; prev: number }>(
    `select coalesce(c.name, 'Tanpa Kategori') as name,
            coalesce(sum(x.amount) filter (where (x.occurred_at at time zone $1) >= $2::date and (x.occurred_at at time zone $1) < $3::date), 0) as cur,
            coalesce(sum(x.amount) filter (where (x.occurred_at at time zone $1) >= $4::date and (x.occurred_at at time zone $1) < $2::date), 0) as prev
       from pl_entries x left join categories c on c.id = x.category_id
      where x.kind = 'expense' and (x.occurred_at at time zone $1) >= $4::date and (x.occurred_at at time zone $1) < $3::date
      group by c.name having sum(x.amount) > 0`, [tz, W[0], W[1], W[2]]);

  const bp = { d: (await budgetProgressFor(q, label, tz, prefs)).data as unknown as { budgets: { name: string; amount: number; spent: number; limit?: number }[] } };

  const [bal] = await q<{ total: number; savings: number; payable: number; receivable: number; subs: number }>(
    `select (select coalesce(sum(balance), 0) from account_balances where is_active) as total,
            (select coalesce(sum(saved_amount), 0) from savings_goal_progress where not is_archived) as savings,
            (select coalesce(sum(remaining_amount), 0) from debt_balances where direction = 'payable' and status <> 'paid') as payable,
            (select coalesce(sum(remaining_amount), 0) from debt_balances where direction = 'receivable' and status <> 'paid') as receivable,
            (select coalesce(sum(case period when 'weekly' then amount * 52 / 12 when 'yearly' then amount / 12 else amount end), 0)
               from subscriptions where is_active) as subs`);

  const upcoming = await q<{ type: "bill" | "subscription" | "debt"; name: string; date: string; amount: number }>(
    `with today as (select (now() at time zone $1)::date as d)
     select 'bill' as type, name, next_due_date::text as date, amount from bills, today where is_active and next_due_date <= d + 7
     union all
     select 'subscription', name, next_payment_date::text, amount from subscriptions, today where is_active and next_payment_date <= d + 7
     union all
     select 'debt', 'utang ' || person_name, due_date::text, remaining_amount from debt_balances, today
      where direction = 'payable' and status <> 'paid' and due_date is not null and due_date <= d + 7
     order by 3 limit 30`, [tz]);

  const [big] = await q<{ description: string | null; amount: number; date: string }>(
    `select coalesce(description, merchant, '') as description, amount, to_char(occurred_at at time zone $1, 'YYYY-MM-DD') as date
       from transactions where kind = 'expense' and (occurred_at at time zone $1) >= $2::date and (occurred_at at time zone $1) < $3::date
      order by amount desc limit 1`, [tz, cur.start, cur.nextStart]);

  return {
    today, daysElapsed: diffDays(cur.start, today) + 1, daysInMonth: cur.days,
    period: { mode: prefs.cfg.mode === "payday" ? "payday" : "month", start: cur.start, end: cur.end },
    curIncome: Number(t.cur_income), curExpense: Number(t.cur_expense), prevIncome: Number(t.prev_income), prevExpense: Number(t.prev_expense),
    avgMonthlyExpense: Number(t.avg_expense),
    categories: cats.map((c) => ({ name: c.name, cur: Number(c.cur), prev: Number(c.prev) })),
    budgets: bp.d.budgets.map((b) => ({ name: b.name, amount: Number(b.limit ?? b.amount), spent: Number(b.spent) })),
    totalBalance: Number(bal.total), savingsTotal: Number(bal.savings), subscriptionsMonthly: Number(bal.subs),
    debtPayable: Number(bal.payable), debtReceivable: Number(bal.receivable),
    upcoming: upcoming.map((u) => ({ ...u, amount: Number(u.amount) })),
    largestExpense: big ? { description: big.description ?? "", amount: Number(big.amount), date: big.date } : null,
  };
}
