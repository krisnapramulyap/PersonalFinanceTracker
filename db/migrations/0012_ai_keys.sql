-- Kunci API Gemini MILIK PENGGUNA (dibuat dari akun Google-nya di Google AI Studio). Disimpan terenkripsi (AES-256-GCM,
-- dienkripsi di server); kuota/tagihan AI menjadi tanggungan akun pengguna, bukan akun developer aplikasi.
create table public.user_ai_keys (
  user_id    uuid primary key default public.app_uid() references public.users (id) on delete cascade,
  provider   text not null default 'gemini' check (provider = 'gemini'),
  key_enc    text not null,           -- iv.tag.ciphertext (base64url); bukan kunci asli
  key_hint   text not null,           -- 4 karakter terakhir untuk ditampilkan ("…AbCd")
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger user_ai_keys_updated_at before update on public.user_ai_keys
  for each row execute function public.set_updated_at();
alter table public.user_ai_keys enable row level security;
create policy "own rows" on public.user_ai_keys for all to app_user
  using (user_id = (select public.app_uid())) with check (user_id = (select public.app_uid()));
