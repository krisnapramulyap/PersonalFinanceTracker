-- Workspace (ruang keuangan): satu akun bisa punya beberapa ruang terpisah (pribadi, bersama, bisnis) dan berpindah tanpa logout.
-- Setiap ruang tambahan adalah "pemilik data" tersendiri (baris users non-login, is_workspace = true), sehingga seluruh RLS yang ada
-- (user_id = app_uid()) berlaku apa adanya dan data antar ruang terpisah total. Ruang Pribadi = baris users akun itu sendiri.
-- Keanggotaan dikelola server saja (tanpa akses app_user), seperti household_links (akun gabungan lama tetap berfungsi dan
-- dihitung sebagai keanggotaan di ruang milik pemilik).

alter table public.users add column is_workspace boolean not null default false;
alter table public.profiles add column workspace_kind text not null default 'personal' check (workspace_kind in ('personal', 'shared', 'business'));
-- ruang yang sedang aktif pada sesi ini (null = bawaan)
alter table public.sessions add column workspace_id uuid references public.users (id) on delete set null;

create table public.workspace_members (
  workspace_id uuid not null references public.users (id) on delete cascade,
  member_id    uuid not null references public.users (id) on delete cascade,
  role         text not null check (role in ('owner', 'member')),
  status       text not null default 'pending' check (status in ('pending', 'active')),
  permissions  jsonb not null default '{}'::jsonb check (jsonb_typeof(permissions) = 'object'),
  invited_by   uuid references public.users (id) on delete set null,
  created_at   timestamptz not null default now(),
  approved_at  timestamptz,
  primary key (workspace_id, member_id)
);
create index workspace_members_member_idx on public.workspace_members (member_id);
create unique index workspace_members_one_owner_uidx on public.workspace_members (workspace_id) where role = 'owner';
revoke all on public.workspace_members from app_user;

-- Ruang kerja hanya dibuat lewat server; baris users ruang tidak boleh bisa login (password_hash bukan format scrypt, email sintetis).
