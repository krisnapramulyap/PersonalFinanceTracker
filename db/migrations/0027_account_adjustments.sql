-- Riwayat penyesuaian saldo (Phase 4). HANYA MENAMBAH tabel + pemicu. Saldo tetap DITURUNKAN dari transaksi + saldo awal;
-- tabel ini hanya catatan audit: setiap perubahan accounts.initial_balance (penyesuaian saldo / sunting rekening) dicatat otomatis.
-- Bukan pemasukan/pengeluaran dan tidak memengaruhi laporan.
create table public.account_adjustments (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default public.app_uid() references public.users (id) on delete cascade,
  account_id  uuid not null,
  old_initial numeric(18, 2) not null,
  new_initial numeric(18, 2) not null,
  diff        numeric(18, 2) generated always as (new_initial - old_initial) stored,
  created_at  timestamptz not null default now(),
  foreign key (account_id, user_id) references public.accounts (id, user_id) on delete cascade
);
create index account_adjustments_acc_idx on public.account_adjustments (user_id, account_id, created_at desc);

alter table public.account_adjustments enable row level security;
alter table public.account_adjustments force row level security;
create policy "own rows" on public.account_adjustments for all to app_user
  using (user_id = (select public.app_uid())) with check (user_id = (select public.app_uid()));
grant select, insert on public.account_adjustments to app_user;

create or replace function public.log_account_adjustment() returns trigger language plpgsql as $$
begin
  if new.initial_balance is distinct from old.initial_balance then
    insert into public.account_adjustments (user_id, account_id, old_initial, new_initial)
    values (new.user_id, new.id, old.initial_balance, new.initial_balance);
  end if;
  return new;
end $$;
create trigger accounts_log_adjustment after update of initial_balance on public.accounts
  for each row execute function public.log_account_adjustment();
