import "server-only";
import type { Q } from "./db";
import type { Locale } from "@/i18n/config";
import type { MsgKey } from "@/i18n/messages";
import { makeT } from "@/i18n/translate";
import { KIND_LABEL, PAYMENT_METHOD_LABEL, SOURCE_LABEL } from "@/lib/types";

export interface ReportData {
  range: { start: string; end: string; tz: string; days: number };
  totals: { income: number; expense: number; net: number; savings_rate: number | null; tx_count: number; avg_daily_expense: number };
  previous: { income: number; expense: number };
  granularity: "day" | "month";
  series: { bucket: string; income: number; expense: number }[];
  expense_by_category: { name: string; color: string; icon: string; total: number; count: number; pct: number }[];
  income_by_category: { name: string; color: string; icon: string; total: number; count: number; pct: number }[];
  by_account: { id: string; name: string; income: number; expense: number; transfer_in: number; transfer_out: number; balance: number }[];
  top_expenses: { id: string; occurred_at: string; description: string; category_name: string | null; account_name: string; amount: number }[];
}

const n = (v: unknown) => Number(v ?? 0);

/** Laporan keuangan satu periode. Hanya income/expense yang dihitung; transfer dan utang tidak masuk pemasukan/pengeluaran. */
export async function buildReport(q: Q, startIso: string, endIso: string, tz: string): Promise<ReportData> {
  const ms = new Date(endIso).getTime() - new Date(startIso).getTime();
  const days = Math.max(1, Math.round(ms / 86_400_000));
  const granularity = days <= 62 ? "day" : "month";
  const prevStart = new Date(new Date(startIso).getTime() - ms).toISOString();

  const [tot] = await q(
    `select coalesce(sum(amount) filter (where kind = 'income'), 0) as income,
            coalesce(sum(amount) filter (where kind = 'expense'), 0) as expense,
            count(*) filter (where kind in ('income','expense')) as tx_count
       from pl_entries where occurred_at >= $1::timestamptz and occurred_at < $2::timestamptz`, [startIso, endIso]);
  const [prev] = await q(
    `select coalesce(sum(amount) filter (where kind = 'income'), 0) as income,
            coalesce(sum(amount) filter (where kind = 'expense'), 0) as expense
       from pl_entries where occurred_at >= $1::timestamptz and occurred_at < $2::timestamptz`, [prevStart, startIso]);

  const series = await q(
    `select case when $3 = 'day' then to_char(occurred_at at time zone $4, 'YYYY-MM-DD') else to_char(occurred_at at time zone $4, 'YYYY-MM') end as bucket,
            coalesce(sum(amount) filter (where kind = 'income'), 0) as income,
            coalesce(sum(amount) filter (where kind = 'expense'), 0) as expense
       from pl_entries where kind in ('income','expense') and occurred_at >= $1::timestamptz and occurred_at < $2::timestamptz
      group by 1 order by 1`, [startIso, endIso, granularity, tz]);

  const byCat = (kind: "expense" | "income") => q(
    `select coalesce(c.name, 'Tanpa Kategori') as name, coalesce(c.color, '#94a3b8') as color, coalesce(c.icon, 'circle') as icon,
            sum(t.amount) as total, count(*) as count
       from pl_entries t left join categories c on c.id = t.category_id
      where t.kind = $3 and t.occurred_at >= $1::timestamptz and t.occurred_at < $2::timestamptz
      group by c.id, c.name, c.color, c.icon having sum(t.amount) > 0 order by total desc`, [startIso, endIso, kind]);
  const [expCat, incCat] = await Promise.all([byCat("expense"), byCat("income")]);

  const accounts = await q(
    `select a.id, a.name, ab.balance,
            coalesce(sum(t.amount) filter (where t.kind = 'income' and not exists (select 1 from transaction_refunds r where r.refund_tx_id = t.id)), 0) as income,
            coalesce(sum(t.amount) filter (where t.kind = 'expense'), 0) - coalesce(sum(t.amount) filter (where exists (select 1 from transaction_refunds r where r.refund_tx_id = t.id)), 0) as expense,
            coalesce(sum(t.amount) filter (where t.kind = 'transfer_in'), 0) as transfer_in,
            coalesce(sum(t.amount) filter (where t.kind = 'transfer_out'), 0) as transfer_out
       from accounts a
       join account_balances ab on ab.id = a.id
       left join transactions t on t.account_id = a.id and t.occurred_at >= $1::timestamptz and t.occurred_at < $2::timestamptz
      where a.is_active or exists (select 1 from transactions x where x.account_id = a.id and x.occurred_at >= $1::timestamptz and x.occurred_at < $2::timestamptz)
      group by a.id, a.name, ab.balance, a.sort_order order by a.sort_order, a.name`, [startIso, endIso]);

  const top = await q(
    `select t.id, t.occurred_at, coalesce(t.description, t.merchant, '') as description, c.name as category_name, a.name as account_name, t.amount
       from transactions t join accounts a on a.id = t.account_id left join categories c on c.id = t.category_id
      where t.kind = 'expense' and t.occurred_at >= $1::timestamptz and t.occurred_at < $2::timestamptz
      order by t.amount desc limit 10`, [startIso, endIso]);

  const income = n(tot.income), expense = n(tot.expense);
  const withPct = (rows: Record<string, unknown>[], total: number) =>
    rows.map((r) => ({ name: String(r.name), color: String(r.color), icon: String(r.icon), total: n(r.total), count: n(r.count), pct: total > 0 ? (n(r.total) / total) * 100 : 0 }));

  return {
    range: { start: startIso, end: endIso, tz, days },
    totals: { income, expense, net: income - expense, savings_rate: income > 0 ? ((income - expense) / income) * 100 : null, tx_count: n(tot.tx_count), avg_daily_expense: expense / days },
    previous: { income: n(prev.income), expense: n(prev.expense) },
    granularity,
    series: series.map((s) => ({ bucket: String(s.bucket), income: n(s.income), expense: n(s.expense) })),
    expense_by_category: withPct(expCat, expense),
    income_by_category: withPct(incCat, income),
    by_account: accounts.map((a) => ({ id: String(a.id), name: String(a.name), income: n(a.income), expense: n(a.expense), transfer_in: n(a.transfer_in), transfer_out: n(a.transfer_out), balance: n(a.balance) })),
    top_expenses: top.map((t) => ({ id: String(t.id), occurred_at: new Date(t.occurred_at as string).toISOString(), description: String(t.description), category_name: (t.category_name as string) ?? null, account_name: String(t.account_name), amount: n(t.amount) })),
  };
}

export interface ExportRow {
  date: string; time: string; type: string; account: string; category: string; description: string; merchant: string;
  income: number | null; expense: number | null; amount: number; method: string; note: string; source: string;
}

const tr = (locale: Locale, map: Record<string, MsgKey>, key: string) => (map[key] ? makeT(locale)(map[key]) : key);

/** Baris transaksi untuk ekspor (semua jenis, urut tanggal). `amount` bertanda (+ masuk / − keluar). */
export async function exportRows(q: Q, startIso: string, endIso: string, tz: string, limit = 50_000, locale: Locale = "id"): Promise<ExportRow[]> {
  const rows = await q(
    `select to_char(d.occurred_at at time zone $3, 'YYYY-MM-DD') as date, to_char(d.occurred_at at time zone $3, 'HH24:MI') as time,
            d.kind, d.account_name, coalesce(d.category_name, '') as category, coalesce(d.description, '') as description,
            coalesce(d.merchant, '') as merchant, d.amount, d.signed_amount, coalesce(d.payment_method, '') as method,
            coalesce(d.note, '') as note, d.source
       from transaction_details d
      where d.occurred_at >= $1::timestamptz and d.occurred_at < $2::timestamptz
      order by d.occurred_at, d.created_at limit $4`, [startIso, endIso, tz, limit]);
  return rows.map((r) => ({
    date: String(r.date), time: String(r.time), type: tr(locale, KIND_LABEL, String(r.kind)), account: String(r.account_name),
    category: String(r.category), description: String(r.description), merchant: String(r.merchant),
    income: r.kind === "income" ? n(r.amount) : null, expense: r.kind === "expense" ? n(r.amount) : null, amount: n(r.signed_amount),
    method: tr(locale, PAYMENT_METHOD_LABEL, String(r.method)), note: String(r.note), source: tr(locale, SOURCE_LABEL, String(r.source)),
  }));
}

/** Mencegah "CSV/Excel injection": sel teks berawalan = + - @ dianggap rumus oleh Excel. */
export function safeCell(v: string): string {
  return /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
}

export function toCsv(rows: ExportRow[], locale: Locale = "id"): string {
  const t = makeT(locale);
  const head = (["ex.h.date", "ex.h.time", "ex.h.type", "ex.h.account", "ex.h.category", "ex.h.desc", "ex.h.merchant", "ex.h.income", "ex.h.expense", "ex.h.amount", "ex.h.method", "ex.h.note", "ex.h.source"] as const).map((k) => t(k));
  const esc = (v: string | number | null) => {
    if (v === null) return "";
    const s = typeof v === "number" ? String(v) : safeCell(v);
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [head.map(esc).join(",")];
  for (const r of rows) lines.push([r.date, r.time, r.type, r.account, r.category, r.description, r.merchant, r.income, r.expense, r.amount, r.method, r.note, r.source].map(esc).join(","));
  return "﻿" + lines.join("\r\n") + "\r\n";
}
