-- Impor email bank (Gmail). HANYA MENAMBAH tabel baru; tidak mengubah tabel keuangan.
-- Semua baris milik AKUN yang login (bukan ruang keuangan aktif): kotak surat bersifat pribadi.
-- Isi email tidak pernah disimpan; hanya hasil bacaan. Refresh token disimpan TERENKRIPSI oleh aplikasi (EMAIL_TOKEN_SECRET).
create table public.email_connections (
  user_id         uuid primary key default public.app_uid() references public.users (id) on delete cascade,
  provider        text not null default 'gmail' check (provider in ('gmail')),
  email           text not null check (char_length(email) <= 320),
  token_enc       text not null check (char_length(token_enc) between 20 and 4096),
  last_sync_at    timestamptz,
  needs_reconnect boolean not null default false,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create trigger email_connections_updated_at before update on public.email_connections
  for each row execute function public.set_updated_at();

create table public.email_imports (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default public.app_uid() references public.users (id) on delete cascade,
  provider    text not null default 'gmail' check (provider in ('gmail')),
  message_id  text not null check (char_length(message_id) <= 200),
  status      text not null check (status in ('needs_review', 'possible_duplicate', 'confirmed', 'ignored', 'failed')),
  bank        text check (char_length(bank) <= 40),
  sender      text check (char_length(sender) <= 320),
  subject     text check (char_length(subject) <= 200),
  kind        text check (kind in ('income', 'expense')),
  amount      numeric(18, 2) check (amount > 0),
  occurred_at timestamptz,
  merchant    text check (char_length(merchant) <= 120),
  reference   text check (char_length(reference) <= 60),
  last4       text check (last4 ~ '^[0-9]{4}$'),
  fingerprint text check (char_length(fingerprint) <= 64),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (user_id, provider, message_id)
);
create index email_imports_pending_idx on public.email_imports (user_id, status, occurred_at desc);
create index email_imports_fingerprint_idx on public.email_imports (user_id, fingerprint);
create trigger email_imports_updated_at before update on public.email_imports
  for each row execute function public.set_updated_at();

-- pemetaan "bank + 4 digit akhir" ke rekening, dipelajari saat pengguna mengonfirmasi
create table public.email_account_map (
  user_id    uuid not null default public.app_uid() references public.users (id) on delete cascade,
  bank       text not null check (char_length(bank) <= 40),
  last4      text not null default '' check (last4 ~ '^([0-9]{4})?$'),
  account_id uuid not null references public.accounts (id) on delete cascade,
  updated_at timestamptz not null default now(),
  primary key (user_id, bank, last4)
);

do $$
declare t text;
begin
  foreach t in array array['email_connections', 'email_imports', 'email_account_map'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('create policy "own row" on public.%I for all to app_user using (user_id = (select public.app_uid())) with check (user_id = (select public.app_uid()))', t);
    execute format('grant select, insert, update, delete on public.%I to app_user', t);
  end loop;
end $$;
