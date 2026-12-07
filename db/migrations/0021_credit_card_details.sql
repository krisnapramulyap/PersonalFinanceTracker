-- Data kartu kredit (Phase 4). HANYA MENAMBAH: tabel terpisah per rekening bertipe 'credit' (view account_balances tidak diubah).
-- Tidak memengaruhi saldo/kekayaan bersih: limit hanyalah informasi untuk menghitung pemakaian dan sisa limit di aplikasi.
create table public.credit_card_details (
  account_id        uuid primary key,
  user_id           uuid not null default public.app_uid() references public.users (id) on delete cascade,
  credit_limit      numeric(18, 2) check (credit_limit is null or credit_limit >= 0),
  statement_day     smallint check (statement_day is null or statement_day between 1 and 31),   -- tanggal cetak tagihan
  due_day           smallint check (due_day is null or due_day between 1 and 31),               -- tanggal jatuh tempo
  annual_fee        numeric(18, 2) not null default 0 check (annual_fee >= 0),
  interest_rate_pct numeric(6, 3) check (interest_rate_pct is null or interest_rate_pct between 0 and 100),   -- bunga per bulan (%)
  status            text not null default 'active' check (status in ('active', 'blocked', 'closed')),
  note              text check (note is null or char_length(note) <= 300),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  unique (account_id, user_id),
  foreign key (account_id, user_id) references public.accounts (id, user_id) on delete cascade
);
create trigger credit_card_details_updated_at before update on public.credit_card_details
  for each row execute function public.set_updated_at();

create or replace function public.credit_card_details_check() returns trigger
language plpgsql set search_path = public as $$
declare v_type text;
begin
  select type into v_type from accounts where id = new.account_id and user_id = new.user_id;
  if v_type is distinct from 'credit' then
    raise exception 'Data kartu hanya bisa dicatat pada rekening bertipe Kartu kredit.' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger credit_card_details_check before insert or update of account_id on public.credit_card_details
  for each row execute function public.credit_card_details_check();

alter table public.credit_card_details enable row level security;
alter table public.credit_card_details force row level security;
create policy "own rows" on public.credit_card_details for all to app_user
  using (user_id = (select public.app_uid())) with check (user_id = (select public.app_uid()));
grant select, insert, update, delete on public.credit_card_details to app_user;

-- sinkronisasi inkremental memakai kolom id; tabel ini berkunci account_id, jadi ditambahkan kolom id sendiri agar kompatibel dengan /api/sync
alter table public.credit_card_details add column id uuid not null default gen_random_uuid();
create unique index credit_card_details_id_uq on public.credit_card_details (id);
alter table public.credit_card_details add column sync_seq bigint not null default nextval('public.sync_seq');
alter table public.credit_card_details alter column sync_seq drop default;
create index credit_card_details_sync_idx on public.credit_card_details (user_id, sync_seq);
create trigger credit_card_details_sync_stamp before insert or update on public.credit_card_details
  for each row execute function public.sync_stamp();
create trigger credit_card_details_sync_tomb after delete on public.credit_card_details
  for each row execute function public.sync_tombstone();
