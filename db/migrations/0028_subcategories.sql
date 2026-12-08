-- Subkategori (Phase 4). HANYA MENAMBAH kolom: satu tingkat (induk → anak). Aturan satu-tingkat & jenis sama ditegakkan di API.
-- Induk dihapus → anak menjadi kategori tingkat atas (parent_id jadi null); transaksi/anggaran tidak berubah.
alter table public.categories add column parent_id uuid;
alter table public.categories add constraint categories_parent_fk
  foreign key (parent_id, user_id) references public.categories (id, user_id) on delete set null (parent_id);
alter table public.categories add constraint categories_parent_not_self check (parent_id is null or parent_id <> id);
create index categories_parent_idx on public.categories (user_id, parent_id) where parent_id is not null;
