-- "Ingat kunci Gemini" (opsional, atas pilihan pengguna). Kunci pengguna disimpan TERENKRIPSI (AES-256-GCM, dilakukan di aplikasi
-- dengan rahasia server AI_KEY_VAULT_SECRET); database hanya melihat ciphertext. Tidak pernah dikembalikan ke klien, tidak masuk
-- backup/ekspor/sinkronisasi/log. hint = 4 karakter terakhir untuk ditampilkan. HANYA MENAMBAH tabel baru.
create table public.user_ai_keys (
  user_id    uuid primary key default public.app_uid() references public.users (id) on delete cascade,
  ciphertext text not null check (char_length(ciphertext) between 20 and 1024),
  model      text check (model is null or model ~ '^gemini-[a-z0-9.-]{1,60}$'),
  hint       text not null check (char_length(hint) <= 8),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger user_ai_keys_updated_at before update on public.user_ai_keys
  for each row execute function public.set_updated_at();

alter table public.user_ai_keys enable row level security;
alter table public.user_ai_keys force row level security;
create policy "own row" on public.user_ai_keys for all to app_user
  using (user_id = (select public.app_uid())) with check (user_id = (select public.app_uid()));
grant select, insert, update, delete on public.user_ai_keys to app_user;
