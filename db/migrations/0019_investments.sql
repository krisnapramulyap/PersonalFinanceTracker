-- Investasi (Phase 8). HANYA MENAMBAH: tipe rekening baru 'investment', tabel posisi investasi, dan net_worth() yang menghitung
-- investasi dengan nilai pasar. Tidak ada jenis transaksi baru:
--   * beli investasi  = TRANSFER dari rekening kas ke rekening bertipe 'investment' (bukan pengeluaran konsumsi);
--   * jual investasi  = TRANSFER dari rekening investasi ke rekening kas;
--   * dividen/bunga   = pemasukan biasa ke rekening kas;  biaya = pengeluaran biasa.
-- Saldo rekening investasi tetap diturunkan dari transaksi (= modal bersih yang ditanam). Posisi (nilai pasar, unit) dicatat
-- manual per rekening di investment_holdings; selisih nilai pasar - modal = untung/rugi belum terealisasi (tidak pernah jadi
-- pemasukan/pengeluaran, tidak masuk laporan).

alter table public.accounts drop constraint if exists accounts_type_check;
alter table public.accounts add constraint accounts_type_check
  check (type in ('cash', 'bank', 'ewallet', 'savings', 'credit', 'investment', 'other'));

create table public.investment_holdings (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default public.app_uid() references public.users (id) on delete cascade,
  account_id   uuid not null,
  name         text not null check (char_length(btrim(name)) between 1 and 80),
  asset_type   text not null default 'other'
                 check (asset_type in ('stock', 'mutual_fund', 'bond', 'gold', 'crypto', 'deposit', 'other')),
  symbol       text check (symbol is null or char_length(symbol) <= 20),
  units        numeric(24, 8) check (units is null or units >= 0),
  cost_basis   numeric(18, 2) not null default 0 check (cost_basis >= 0),
  market_value numeric(18, 2) not null default 0 check (market_value >= 0),
  valued_at    date not null default current_date,
  note         text check (note is null or char_length(note) <= 300),
  is_active    boolean not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (id, user_id),
  foreign key (account_id, user_id) references public.accounts (id, user_id) on delete cascade
);
create index investment_holdings_account_idx on public.investment_holdings (account_id);
create trigger investment_holdings_updated_at before update on public.investment_holdings
  for each row execute function public.set_updated_at();

-- posisi hanya boleh pada rekening bertipe investasi
create or replace function public.investment_holdings_check_account() returns trigger
language plpgsql set search_path = public as $$
declare v_type text;
begin
  select type into v_type from accounts where id = new.account_id and user_id = new.user_id;
  if v_type is distinct from 'investment' then
    raise exception 'Posisi investasi hanya bisa dicatat pada rekening bertipe Investasi.' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger investment_holdings_check_account before insert or update of account_id on public.investment_holdings
  for each row execute function public.investment_holdings_check_account();

alter table public.investment_holdings enable row level security;
alter table public.investment_holdings force row level security;
create policy "own rows" on public.investment_holdings for all to app_user
  using (user_id = (select public.app_uid())) with check (user_id = (select public.app_uid()));
grant select, insert, update, delete on public.investment_holdings to app_user;

-- sinkronisasi inkremental (sama seperti tabel lain, lihat 0017)
alter table public.investment_holdings add column sync_seq bigint not null default nextval('public.sync_seq');
alter table public.investment_holdings alter column sync_seq drop default;
create index investment_holdings_sync_idx on public.investment_holdings (user_id, sync_seq);
create trigger investment_holdings_sync_stamp before insert or update on public.investment_holdings
  for each row execute function public.sync_stamp();
create trigger investment_holdings_sync_tomb after delete on public.investment_holdings
  for each row execute function public.sync_tombstone();

-- Kekayaan bersih: investasi dihitung pada NILAI PASAR bila rekening punya posisi aktif, selain itu pada saldo (modal).
create or replace function public.net_worth()
returns jsonb language sql stable set search_path = public as $$
  with a as (
    select
      coalesce(sum(balance) filter (where type not in ('credit', 'investment')), 0) as bank_like,
      coalesce(sum(balance) filter (where type = 'credit' and balance > 0), 0)      as card_credit,
      coalesce(sum(-balance) filter (where type = 'credit' and balance < 0), 0)     as card_due
    from account_balances where user_id = public.app_uid()
  ), inv as (
    select coalesce(sum(coalesce(h.mv, b.balance)), 0) as value, coalesce(sum(b.balance), 0) as cost
      from account_balances b
      left join (select account_id, sum(market_value) as mv from investment_holdings
                  where user_id = public.app_uid() and is_active group by account_id) h on h.account_id = b.id
     where b.user_id = public.app_uid() and b.type = 'investment' and b.is_active
  ), d as (
    select
      coalesce(sum(remaining_amount) filter (where direction = 'receivable'), 0) as receivables,
      coalesce(sum(remaining_amount) filter (where direction = 'payable'), 0)    as payables
    from debt_balances where user_id = public.app_uid() and status <> 'paid'
  )
  select jsonb_build_object(
    'assets',      jsonb_build_object('accounts', a.bank_like + a.card_credit, 'investments', inv.value, 'receivables', d.receivables,
                                      'total', a.bank_like + a.card_credit + inv.value + d.receivables),
    'liabilities', jsonb_build_object('credit_cards', a.card_due, 'borrowed', d.payables, 'total', a.card_due + d.payables),
    'investment',  jsonb_build_object('market_value', inv.value, 'cost', inv.cost, 'unrealized', inv.value - inv.cost),
    'net_worth',   a.bank_like + a.card_credit + inv.value + d.receivables - a.card_due - d.payables
  ) from a, inv, d
$$;
grant execute on function public.net_worth() to app_user;
