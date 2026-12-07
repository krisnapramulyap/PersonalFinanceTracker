-- Sinkronisasi inkremental untuk klien (PWA, iOS): setiap perubahan baris diberi nomor urut global `sync_seq`
-- (naik pada INSERT/UPDATE), dan penghapusan dicatat di `sync_tombstones`. Klien meminta "semua perubahan setelah nomor N".
-- HANYA MENAMBAH: kolom baru + tabel baru + trigger; tidak mengubah atau menghapus data yang ada.

create sequence if not exists public.sync_seq;

create table if not exists public.sync_tombstones (
  user_id    uuid        not null,                       -- tanpa FK: baris tetap tercatat saat pemilik data dihapus berantai
  table_name text        not null,
  record_id  uuid        not null,
  seq        bigint      not null,
  created_at timestamptz not null default now(),
  primary key (user_id, table_name, record_id)
);
create index if not exists sync_tombstones_user_seq on public.sync_tombstones (user_id, seq);
alter table public.sync_tombstones enable row level security;
alter table public.sync_tombstones force row level security;
drop policy if exists "own rows" on public.sync_tombstones;
create policy "own rows" on public.sync_tombstones for select using (user_id = public.app_uid());
create policy "prune own rows" on public.sync_tombstones for delete using (user_id = public.app_uid());
-- ditulis hanya oleh trigger (SECURITY DEFINER); pengguna aplikasi boleh membaca dan memangkas milik sendiri
revoke insert, update on public.sync_tombstones from app_user;

create or replace function public.sync_stamp() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.sync_seq := nextval('public.sync_seq');
  return new;
end $$;

create or replace function public.sync_tombstone() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.sync_tombstones (user_id, table_name, record_id, seq)
  values (old.user_id, tg_table_name, old.id, nextval('public.sync_seq'))
  on conflict (user_id, table_name, record_id) do update set seq = excluded.seq, created_at = now();
  return old;
end $$;

do $$
declare t text;
begin
  foreach t in array array[
    'accounts', 'categories', 'transactions', 'transfers', 'pockets', 'pocket_movements', 'pocket_schedules',
    'cc_reservations', 'budgets', 'savings_goals', 'savings_movements', 'debts', 'debt_payments', 'bills', 'subscriptions'
  ] loop
    -- default volatil memberi setiap baris lama nomor sendiri tanpa memicu UPDATE (updated_at tidak berubah)
    execute format('alter table public.%I add column if not exists sync_seq bigint not null default nextval(''public.sync_seq'')', t);
    -- nomor baru diberikan trigger (SECURITY DEFINER); default dilepas agar pengguna aplikasi tidak perlu hak atas sequence
    execute format('alter table public.%I alter column sync_seq drop default', t);
    execute format('create index if not exists %I on public.%I (user_id, sync_seq)', t || '_sync_idx', t);
    execute format('drop trigger if exists %I on public.%I', t || '_sync_stamp', t);
    execute format('create trigger %I before insert or update on public.%I for each row execute function public.sync_stamp()', t || '_sync_stamp', t);
    execute format('drop trigger if exists %I on public.%I', t || '_sync_tomb', t);
    execute format('create trigger %I after delete on public.%I for each row execute function public.sync_tombstone()', t || '_sync_tomb', t);
  end loop;
end $$;
