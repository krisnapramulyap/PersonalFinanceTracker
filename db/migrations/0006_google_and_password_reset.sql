-- Login Google + reset kata sandi.
-- Akun yang hanya memakai Google tidak punya kata sandi, sehingga password_hash boleh kosong.
alter table public.users alter column password_hash drop not null;

-- Identitas dari penyedia login (provider + subject unik per penyedia)
create table public.user_identities (
  provider   text not null check (provider in ('google')),
  subject    text not null check (char_length(subject) between 1 and 255),
  user_id    uuid not null references public.users (id) on delete cascade,
  email      text,
  created_at timestamptz not null default now(),
  primary key (provider, subject)
);
create unique index user_identities_user_provider_uq on public.user_identities (user_id, provider);

-- Token reset kata sandi: hanya hash SHA-256 yang disimpan, berlaku singkat dan sekali pakai
create table public.password_reset_tokens (
  token_hash text primary key,
  user_id    uuid not null references public.users (id) on delete cascade,
  expires_at timestamptz not null,
  used_at    timestamptz,
  created_at timestamptz not null default now()
);
create index password_reset_tokens_user_idx on public.password_reset_tokens (user_id);

-- Seperti tabel autentikasi lain: tidak dapat diakses lewat role aplikasi (hanya route auth sebagai pemilik)
revoke all on public.user_identities, public.password_reset_tokens from app_user;
