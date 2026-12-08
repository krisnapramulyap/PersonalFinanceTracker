-- Sambungan Gmail untuk kotak masuk (Phase 7). HANYA MENAMBAH tabel baru; hasil bacaan masuk ke inbox_items (0025).
-- Kedua tabel milik AKUN yang login. Refresh token disimpan TERENKRIPSI oleh aplikasi (EMAIL_TOKEN_SECRET).
create table public.email_connections (
  user_id         uuid primary key default public.app_uid() references public.users (id) on delete cascade,
  email           text not null check (char_length(email) <= 320),
  token_enc       text not null check (char_length(token_enc) between 20 and 4096),
  last_sync_at    timestamptz,
  needs_reconnect boolean not null default false,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create trigger email_connections_updated_at before update on public.email_connections
  for each row execute function public.set_updated_at();

-- pesan yang sudah diproses, agar tidak diambil dua kali; item_id/space_id hanya untuk menghapus hasil bacaan sendiri
create table public.gmail_messages (
  user_id    uuid not null default public.app_uid() references public.users (id) on delete cascade,
  message_id text not null check (char_length(message_id) <= 200),
  space_id   uuid,
  item_id    uuid,
  created_at timestamptz not null default now(),
  primary key (user_id, message_id)
);

do $$
declare t text;
begin
  foreach t in array array['email_connections', 'gmail_messages'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('create policy "own rows" on public.%I for all to app_user using (user_id = (select public.app_uid())) with check (user_id = (select public.app_uid()))', t);
    execute format('grant select, insert, update, delete on public.%I to app_user', t);
  end loop;
end $$;
