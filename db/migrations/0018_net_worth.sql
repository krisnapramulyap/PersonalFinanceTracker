-- Kekayaan bersih = aset - kewajiban, basis kas (hanya fungsi baca; tidak mengubah tabel atau data).
--   Aset      : saldo rekening non-kartu-kredit + saldo kartu kredit yang positif (kelebihan bayar) + piutang yang belum lunas.
--   Kewajiban : saldo kartu kredit yang negatif (tagihan berjalan) + utang yang belum lunas.
-- Pocket, tabungan (savings goal) dan reservasi kartu kredit TIDAK ditambahkan: dananya sudah ada di saldo rekening.
-- Konsisten dengan dashboard: net_worth = total_balance + piutang - utang.
create or replace function public.net_worth()
returns jsonb language sql stable set search_path = public as $$
  with a as (
    select
      coalesce(sum(balance) filter (where type <> 'credit'), 0)                 as bank_like,
      coalesce(sum(balance) filter (where type = 'credit' and balance > 0), 0)  as card_credit,
      coalesce(sum(-balance) filter (where type = 'credit' and balance < 0), 0) as card_due
    from account_balances where user_id = public.app_uid()
  ), d as (
    select
      coalesce(sum(remaining_amount) filter (where direction = 'receivable'), 0) as receivables,
      coalesce(sum(remaining_amount) filter (where direction = 'payable'), 0)    as payables
    from debt_balances where user_id = public.app_uid() and status <> 'paid'
  )
  select jsonb_build_object(
    'assets',      jsonb_build_object('accounts', a.bank_like + a.card_credit, 'receivables', d.receivables, 'total', a.bank_like + a.card_credit + d.receivables),
    'liabilities', jsonb_build_object('credit_cards', a.card_due, 'borrowed', d.payables, 'total', a.card_due + d.payables),
    'net_worth',   a.bank_like + a.card_credit + d.receivables - a.card_due - d.payables
  ) from a, d
$$;
grant execute on function public.net_worth() to app_user;
