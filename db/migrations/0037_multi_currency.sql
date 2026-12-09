-- Multi-mata uang, tahap 1 (rancangan: docs/MULTI_CURRENCY_DESIGN.md). HANYA MENAMBAH: dua tabel samping + satu view.
-- Prinsip: kolom transactions.amount / accounts.initial_balance TETAP berisi nilai dalam mata uang dasar (IDR). Karena itu
-- seluruh laporan, anggaran, kekayaan bersih, view saldo, dan fungsi yang sudah ada tetap benar tanpa diubah.
-- Nilai asli (mata uang rekening) dan kurs yang dibekukan saat transaksi disimpan di tabel samping.
create table public.account_currency (
  account_id      uuid primary key,
  user_id         uuid not null default public.app_uid() references public.users (id) on delete cascade,
  currency        text not null check (currency ~ '^[A-Z]{3}$' and currency <> 'IDR'),
  initial_native  numeric(18, 2) not null default 0,                         -- saldo awal dalam mata uang rekening
  initial_rate    numeric(18, 8) not null default 1 check (initial_rate > 0), -- kurs saldo awal (asing -> dasar)
  created_at      timestamptz not null default now(),
  unique (account_id, user_id),
  foreign key (account_id, user_id) references public.accounts (id, user_id) on delete cascade
);
create table public.transaction_fx (
  transaction_id  uuid primary key,
  user_id         uuid not null default public.app_uid() references public.users (id) on delete cascade,
  currency        text not null check (currency ~ '^[A-Z]{3}$'),
  original_amount numeric(18, 2) not null check (original_amount > 0),       -- nominal dalam mata uang rekening
  fx_rate         numeric(18, 8) not null check (fx_rate > 0),               -- asing -> dasar, dibekukan saat transaksi
  unique (transaction_id, user_id),
  foreign key (transaction_id, user_id) references public.transactions (id, user_id) on delete cascade
);
create index transaction_fx_user_idx on public.transaction_fx (user_id);

alter table public.account_currency enable row level security;
alter table public.account_currency force row level security;
create policy "own rows" on public.account_currency for all to app_user
  using (user_id = (select public.app_uid())) with check (user_id = (select public.app_uid()));
alter table public.transaction_fx enable row level security;
alter table public.transaction_fx force row level security;
create policy "own rows" on public.transaction_fx for all to app_user
  using (user_id = (select public.app_uid())) with check (user_id = (select public.app_uid()));
grant select, insert, update, delete on public.account_currency, public.transaction_fx to app_user;

-- Transaksi di rekening asing SELALU punya baris kurs: bila pemanggil tidak menyediakannya (tagihan, utang, impor, dst.),
-- dipakai kurs petunjuk sesi (app.fx_rates = {"<account_id>": kurs}) atau kurs terakhir rekening itu.
create or replace function public.trg_transaction_fx_default() returns trigger
language plpgsql set search_path = public as $$
declare v_ccy text; v_rate numeric;
begin
  select currency, initial_rate into v_ccy, v_rate from account_currency where account_id = new.account_id and user_id = new.user_id;
  if v_ccy is null then return new; end if;
  begin
    v_rate := coalesce(((nullif(current_setting('app.fx_rates', true), ''))::jsonb ->> new.account_id::text)::numeric, null);
  exception when others then v_rate := null; end;
  if v_rate is null then
    select f.fx_rate into v_rate from transaction_fx f join transactions t on t.id = f.transaction_id
     where t.account_id = new.account_id and f.user_id = new.user_id order by t.occurred_at desc, t.created_at desc limit 1;
  end if;
  if v_rate is null then select initial_rate into v_rate from account_currency where account_id = new.account_id and user_id = new.user_id; end if;
  insert into transaction_fx (transaction_id, user_id, currency, original_amount, fx_rate)
  values (new.id, new.user_id, v_ccy, greatest(round(new.amount / v_rate, 2), 0.01), v_rate)
  on conflict (transaction_id) do nothing;
  return new;
end $$;
create trigger transactions_fx_default after insert on public.transactions
  for each row execute function public.trg_transaction_fx_default();

-- Mengubah nominal (dasar) transaksi asing: nilai asli mengikuti kurs yang sudah dibekukan.
create or replace function public.trg_transaction_fx_amount() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.amount is distinct from old.amount then
    update transaction_fx set original_amount = greatest(round(new.amount / fx_rate, 2), 0.01)
     where transaction_id = new.id and user_id = new.user_id;
  end if;
  return new;
end $$;
create trigger transactions_fx_amount after update of amount on public.transactions
  for each row execute function public.trg_transaction_fx_amount();

-- Saldo dalam mata uang rekening (rekening asing saja). Saldo dasar tetap account_balances.balance.
create view public.account_native_balances with (security_invoker = true) as
select c.account_id, c.user_id, c.currency,
       c.initial_native + coalesce(sum(case when t.kind in ('income', 'transfer_in', 'debt_in', 'debt_collect') then f.original_amount else -f.original_amount end), 0) as balance_native
  from public.account_currency c
  left join public.transactions t on t.account_id = c.account_id and t.user_id = c.user_id
  left join public.transaction_fx f on f.transaction_id = t.id and f.user_id = t.user_id
 group by c.account_id, c.user_id, c.currency, c.initial_native;
