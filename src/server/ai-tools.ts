import "server-only";
import type { AiCall } from "@/lib/ai-tools";
import type { Q } from "./db";

/** Menjalankan satu alat (hanya SELECT, berjalan sebagai app_user dengan RLS). Hasil berupa agregat kecil. */
export async function runAiTool(q: Q, c: AiCall, tz: string): Promise<unknown> {
  const local = "(x.occurred_at at time zone $1)::date";
  switch (c.tool) {
    case "category_totals":
      return q(
        `select coalesce(cat.name, 'Tanpa Kategori') as kategori, sum(x.amount)::float as total, count(*)::int as jumlah
           from transactions x left join categories cat on cat.id = x.category_id
          where x.kind = $2 and ${local} between $3::date and $4::date
          group by 1 order by 2 desc limit 15`, [tz, c.kind, c.from, c.to]);
    case "cashflow_by_month":
      return q(
        `select to_char(date_trunc('month', x.occurred_at at time zone $1), 'YYYY-MM') as bulan,
                coalesce(sum(x.amount) filter (where x.kind = 'income'), 0)::float as pemasukan,
                coalesce(sum(x.amount) filter (where x.kind = 'expense'), 0)::float as pengeluaran
           from transactions x
          where x.kind in ('income','expense') and (x.occurred_at at time zone $1) >= date_trunc('month', now() at time zone $1) - ($2::int - 1) * interval '1 month'
          group by 1 order by 1`, [tz, c.months]);
    case "top_merchants":
      return q(
        `select x.merchant as toko, sum(x.amount)::float as total, count(*)::int as jumlah
           from transactions x
          where x.kind = 'expense' and x.merchant is not null and ${local} between $2::date and $3::date
          group by 1 order by 2 desc limit $4`, [tz, c.from, c.to, c.limit]);
    case "balances_summary":
      return q(
        `select type as jenis_rekening, count(*)::int as jumlah, sum(balance)::float as saldo
           from account_balances where is_active group by type order by 3 desc`);
  }
}
