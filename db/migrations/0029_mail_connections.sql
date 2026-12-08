-- Sambungan email (Phase 9): Gmail baca-saja. HANYA MENAMBAH tabel baru.
-- Yang disimpan: refresh token TERENKRIPSI (AES-256-GCM, kunci turunan per pengguna; lihat src/server/ai-vault.ts) dan alamat email.
-- Token tidak pernah dikirim ke klien. Tidak ikut sinkron/backup (rahasia).
create table public.mail_connections (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null default public.app_uid() references public.users (id) on delete cascade,
  provider           text not null check (provider in ('gmail')),
  email              text check (email is null or char_length(email) <= 254),
  refresh_ciphertext text not null,
  status             text not null default 'active' check (status in ('active', 'needs_reauth')),
  last_sync_at       timestamptz,
  last_error         text check (last_error is null or char_length(last_error) <= 200),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  unique (user_id, provider)
);
create trigger mail_connections_updated_at before update on public.mail_connections
  for each row execute function public.set_updated_at();
alter table public.mail_connections enable row level security;
alter table public.mail_connections force row level security;
create policy "own rows" on public.mail_connections for all to app_user
  using (user_id = (select public.app_uid())) with check (user_id = (select public.app_uid()));
grant select, insert, update, delete on public.mail_connections to app_user;
