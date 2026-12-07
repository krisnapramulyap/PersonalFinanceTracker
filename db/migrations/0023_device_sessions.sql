-- Sesi perangkat + refresh token (Phase 4/10). HANYA MENAMBAH kolom pada sessions.
--   * id        : pengenal publik sesi (untuk daftar perangkat & cabut); token_hash tetap rahasia.
--   * kind      : 'web' (cookie) atau 'device' (token Bearer + refresh token, untuk klien native).
--   * label     : nama perangkat yang diberikan klien (opsional).
--   * refresh_hash / prev_refresh_hash : SHA-256 refresh token saat ini dan sebelumnya (rotasi; pemakaian ulang yang lama = dugaan pencurian -> sesi dicabut).
alter table public.sessions add column id uuid not null default gen_random_uuid();
alter table public.sessions add column kind text not null default 'web' check (kind in ('web', 'device'));
alter table public.sessions add column label text check (label is null or char_length(label) <= 80);
alter table public.sessions add column last_used_at timestamptz not null default now();
alter table public.sessions add column refresh_hash text;
alter table public.sessions add column prev_refresh_hash text;
alter table public.sessions add column refresh_expires_at timestamptz;
create unique index sessions_id_uq on public.sessions (id);
create unique index sessions_refresh_uq on public.sessions (refresh_hash) where refresh_hash is not null;
create index sessions_prev_refresh_idx on public.sessions (prev_refresh_hash) where prev_refresh_hash is not null;
