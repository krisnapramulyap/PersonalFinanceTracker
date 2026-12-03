import "server-only";
import type { InsightInput } from "@/lib/insights";
import type { Q } from "./db";

/** Mengumpulkan agregat nyata untuk analisis (semua dihitung di database, dalam zona waktu pengguna). */
export async function collectInsightInput(q: Q, tz: string): Promise<InsightInput> {
  const [t] = await q<Record<string, string | number>>(
    `with mm as (select date_trunc('month', now() at time zone $1) as m),
          t as (select x.kind, x.amount, (x.occurred_at at time zone $1) as l
                  from transactions x where x.kind in ('income','expense') and x.occurred_at >= now() - interval '6 months')
     select to_char(now() at time zone $1, 'YYYY-MM-DD') as today,
            extract(day from now() at time zone $1)::int as days_elapsed,
            extract(day from (select m + interval '1 month' - interval '1 day' from mm))::int as days_in_month,
            coalesce(sum(amount) filter (where kind = 'income'  and l >= m), 0) as cur_income,
            coalesce(sum(amount) filter (where kind = 'expense' and l >= m), 0) as cur_expense,
            coalesce(sum(amount) filter (where kind = 'income'  and l >= m - interval '1 month' and l < m), 0) as prev_income,
            coalesce(sum(amount) filter (where kind = 'expense' and l >= m - interval '1 month' and l < m), 0) as prev_expense,
            coalesce(sum(amount) filter (where kind = 'expense' and l >= m - interval '3 months' and l < m), 0)
              / greatest(count(distinct date_trunc('month', l)) filter (where kind = 'expense' and l >= m - interval '3 months' and l < m), 1) as avg_expense
       from t, mm`, [tz]);

  const cats = await q<{ name: string; cur: number; prev: number }>(
    `with mm as (select date_trunc('month', now() at time zone $1) as m)
     select coalesce(c.name, 'Tanpa Kategori') as name,
            coalesce(sum(x.amount) filter (where (x.occurred_at at time zone $1) >= m), 0) as cur,
            coalesce(sum(x.amount) filter (where (x.occurred_at at time zone $1) >= m - interval '1 month' and (x.occurred_at at time zone $1) < m), 0) as prev
       from transactions x left join categories c on c.id = x.category_id, mm
      where x.kind = 'expense' and x.occurred_at >= now() - interval '3 months'
      group by c.name having sum(x.amount) > 0`, [tz]);

  const [bp] = await q<{ d: { budgets: { name: string; amount: number; spent: number }[] } }>(
    "select budget_progress(date_trunc('month', now() at time zone $1)::date, $1) as d", [tz]);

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
       from transactions where kind = 'expense' and (occurred_at at time zone $1) >= date_trunc('month', now() at time zone $1)
      order by amount desc limit 1`, [tz]);

  return {
    today: String(t.today), daysElapsed: Number(t.days_elapsed), daysInMonth: Number(t.days_in_month),
    curIncome: Number(t.cur_income), curExpense: Number(t.cur_expense), prevIncome: Number(t.prev_income), prevExpense: Number(t.prev_expense),
    avgMonthlyExpense: Number(t.avg_expense),
    categories: cats.map((c) => ({ name: c.name, cur: Number(c.cur), prev: Number(c.prev) })),
    budgets: bp.d.budgets.map((b) => ({ name: b.name, amount: Number(b.amount), spent: Number(b.spent) })),
    totalBalance: Number(bal.total), savingsTotal: Number(bal.savings), subscriptionsMonthly: Number(bal.subs),
    debtPayable: Number(bal.payable), debtReceivable: Number(bal.receivable),
    upcoming: upcoming.map((u) => ({ ...u, amount: Number(u.amount) })),
    largestExpense: big ? { description: big.description ?? "", amount: Number(big.amount), date: big.date } : null,
  };
}
