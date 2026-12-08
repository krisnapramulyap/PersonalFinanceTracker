-- Aturan transaksi (Phase 7). HANYA MENAMBAH tabel baru.
-- Aturan hanya MENYARANKAN kategori/rekening/catatan pada draf (kotak masuk); pengguna tetap mengonfirmasi sebelum disimpan.
-- Aturan tidak pernah mengubah transaksi yang sudah tersimpan dan tidak menyentuh logika saldo.
create table public.transaction_rules (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default public.app_uid() references public.users (id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 80),
  priority    int not null default 100 check (priority between 0 and 10000),
  is_active   boolean not null default true,
  match_text  text check (match_text is null or char_length(match_text) between 1 and 80),   -- mengandung (tanpa huruf besar/kecil) pada merchant/deskripsi
  match_kind  text check (match_kind in ('expense', 'income')),
  min_amount  numeric(18, 2) check (min_amount is null or min_amount >= 0),
  max_amount  numeric(18, 2) check (max_amount is null or max_amount >= 0),
  set_category_id uuid,
  set_account_id  uuid,
  set_note    text check (set_note is null or char_length(set_note) <= 200),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (id, user_id),
  check (match_text is not null or match_kind is not null or min_amount is not null or max_amount is not null),
  check (min_amount is null or max_amount is null or min_amount <= max_amount),
  check (set_category_id is not null or set_account_id is not null or set_note is not null),
  foreign key (set_category_id, user_id) references public.categories (id, user_id) on delete set null (set_category_id),
  foreign key (set_account_id, user_id) references public.accounts (id, user_id) on delete set null (set_account_id)
);
create index transaction_rules_user_idx on public.transaction_rules (user_id, is_active, priority);
create trigger transaction_rules_updated_at before update on public.transaction_rules
  for each row execute function public.set_updated_at();

alter table public.transaction_rules enable row level security;
alter table public.transaction_rules force row level security;
create policy "own rows" on public.transaction_rules for all to app_user
  using (user_id = (select public.app_uid())) with check (user_id = (select public.app_uid()));
grant select, insert, update, delete on public.transaction_rules to app_user;
