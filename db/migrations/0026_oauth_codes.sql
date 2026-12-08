-- OAuth 2.0 Authorization Code + PKCE (Phase 11): kode otorisasi sekali pakai untuk klien native (iOS).
-- HANYA MENAMBAH tabel baru. Diakses hanya oleh peran pemilik (endpoint token tidak punya konteks pengguna); app_user tidak punya akses.
-- Yang disimpan hanya hash kode (SHA-256), code_challenge (S256), dan redirect_uri; kode berlaku 2 menit dan hanya sekali.
create table public.oauth_codes (
  code_hash      text primary key,
  user_id        uuid not null references public.users (id) on delete cascade,
  client_id      text not null check (char_length(client_id) <= 100),
  redirect_uri   text not null check (char_length(redirect_uri) <= 500),
  code_challenge text not null check (code_challenge ~ '^[A-Za-z0-9_-]{43}$'),
  label          text check (label is null or char_length(label) <= 80),
  expires_at     timestamptz not null,
  used_at        timestamptz,
  created_at     timestamptz not null default now()
);
create index oauth_codes_expires_idx on public.oauth_codes (expires_at);
alter table public.oauth_codes enable row level security;
alter table public.oauth_codes force row level security;
revoke all on public.oauth_codes from app_user;
