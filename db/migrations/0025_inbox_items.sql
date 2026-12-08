-- Kotak masuk transaksi tertunda (Phase 9). HANYA MENAMBAH tabel baru.
-- Draf dari email/notifikasi bank (tempel manual sekarang; Gmail/Microsoft kelak) MASIH BELUM menjadi transaksi:
-- pengguna meninjau & mengonfirmasi. Saat dikonfirmasi, transaksi dibuat dengan client_ref = id item ini (idempoten),
-- sehingga status "accepted" diturunkan dari keberadaan transaksi itu. Hanya cuplikan singkat yang disamarkan yang disimpan,
-- bukan isi email penuh. Tidak ikut sinkron/backup (data perantara).
create table public.inbox_items (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default public.app_uid() references public.users (id) on delete cascade,
  source      text not null default 'paste' check (source in ('paste', 'gmail', 'graph')),
  sender      text check (sender is null or char_length(sender) <= 200),
  subject     text check (subject is null or char_length(subject) <= 300),
  snippet     text check (snippet is null or char_length(snippet) <= 800),
  received_at timestamptz not null default now(),
  draft       jsonb not null,
  dedupe_hash text not null,
  status      text not null default 'pending' check (status in ('pending', 'accepted', 'dismissed')),
  transaction_id uuid,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (id, user_id),
  unique (user_id, dedupe_hash),
  foreign key (transaction_id, user_id) references public.transactions (id, user_id) on delete set null (transaction_id)
);
create index inbox_items_status_idx on public.inbox_items (user_id, status, received_at desc);
create trigger inbox_items_updated_at before update on public.inbox_items
  for each row execute function public.set_updated_at();

alter table public.inbox_items enable row level security;
alter table public.inbox_items force row level security;
create policy "own rows" on public.inbox_items for all to app_user
  using (user_id = (select public.app_uid())) with check (user_id = (select public.app_uid()));
grant select, insert, update, delete on public.inbox_items to app_user;

-- sumber transaksi baru 'email' (dikonfirmasi dari kotak masuk); nilai lama tidak berubah
alter table public.transactions drop constraint if exists transactions_source_check;
alter table public.transactions add constraint transactions_source_check
  check (source in ('manual', 'voice', 'ocr', 'import', 'recurring', 'system', 'email'));
