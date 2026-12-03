-- Virtual Pocket multi-rekening + metode alokasi pengeluaran + penyisihan dana kartu kredit.
--
-- Konsep (semua dihitung, tidak ada saldo "tersimpan" yang bisa tidak sinkron):
--   saldo pocket        = jumlah pocket_movements (bertanda) milik pocket itu
--   total alokasi       = jumlah saldo pocket AKTIF pada rekening
--   dicadangkan (CC)    = penyisihan berstatus 'held' yang bersumber dari rekening itu
--   belum dialokasikan  = saldo aktual - total alokasi - dicadangkan
--   overallocated       = max(total alokasi + dicadangkan - saldo aktual, 0)
-- Saldo pocket tidak pernah diubah tanpa baris pocket_movements (riwayat), dan tidak pernah diubah diam-diam.

-- ---------------------------------------------------------------------
-- Pengaturan metode default per rekening
-- ---------------------------------------------------------------------
alter table public.accounts
  add column default_alloc_method text not null default 'manual'
    check (default_alloc_method in ('direct', 'manual', 'unallocated'));

-- ---------------------------------------------------------------------
-- pockets
-- ---------------------------------------------------------------------
create table public.pockets (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default public.app_uid() references public.users (id) on delete cascade,
  account_id    uuid not null,
  name          text not null check (char_length(btrim(name)) between 1 and 60),
  icon          text not null default 'wallet',
  color         text not null default '#059669',
  target_amount numeric(18, 2) check (target_amount is null or target_amount > 0),
  status        text not null default 'active' check (status in ('active', 'archived')),
  sort_order    int not null default 0,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (id, user_id),
  foreign key (account_id, user_id) references public.accounts (id, user_id) on delete cascade
);
create unique index pockets_account_name_uq on public.pockets (account_id, lower(name)) where status = 'active';
create index pockets_account_idx on public.pockets (account_id);
create trigger pockets_updated_at before update on public.pockets
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- Penyisihan dana kartu kredit (dibuat sebelum pocket_movements karena saling merujuk)
-- ---------------------------------------------------------------------
create table public.cc_reservations (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid not null default public.app_uid() references public.users (id) on delete cascade,
  credit_account_id   uuid not null,            -- rekening kartu kredit yang akan dibayar
  transaction_id      uuid,                     -- pengeluaran CC yang memicunya (opsional: "menyisihkan nanti")
  source_account_id   uuid not null,            -- rekening tempat dana disisihkan
  source_pocket_id    uuid,                     -- null = diambil dari saldo belum dialokasikan
  amount              numeric(18, 2) not null check (amount > 0),
  status              text not null default 'held' check (status in ('held', 'used', 'released')),
  payment_transfer_id uuid,                     -- pembayaran CC yang memakai penyisihan ini
  note                text check (char_length(note) <= 200),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  closed_at           timestamptz,
  unique (id, user_id),
  foreign key (credit_account_id, user_id) references public.accounts (id, user_id) on delete cascade,
  foreign key (source_account_id, user_id) references public.accounts (id, user_id) on delete cascade,
  foreign key (source_pocket_id, user_id) references public.pockets (id, user_id) on delete set null (source_pocket_id),
  foreign key (transaction_id, user_id) references public.transactions (id, user_id) on delete set null (transaction_id),
  foreign key (payment_transfer_id, user_id) references public.transfers (id, user_id) on delete set null (payment_transfer_id)
);
create index cc_reservations_credit_idx on public.cc_reservations (credit_account_id, status);
create index cc_reservations_source_idx on public.cc_reservations (source_account_id, status);
create trigger cc_reservations_updated_at before update on public.cc_reservations
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- pocket_movements: riwayat setiap perubahan alokasi (amount bertanda: + menambah saldo pocket)
-- ---------------------------------------------------------------------
create table public.pocket_movements (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default public.app_uid() references public.users (id) on delete cascade,
  pocket_id      uuid not null,
  transaction_id uuid,
  reservation_id uuid,
  group_id       uuid,                         -- mengikat dua sisi pemindahan antar-pocket
  movement_type  text not null check (movement_type in (
                   'allocate', 'deallocate',        -- penyesuaian manual: dari/ke saldo belum dialokasikan
                   'transfer_in', 'transfer_out',   -- pemindahan antar-pocket (rekening yang sama)
                   'spend', 'refund',               -- pengeluaran langsung dari pocket / pembatalannya
                   'reserve', 'unreserve',          -- penyisihan dana kartu kredit / pelepasannya
                   'adjust')),
  amount         numeric(18, 2) not null check (amount <> 0),
  description    text check (char_length(description) <= 200),
  created_at     timestamptz not null default now(),
  unique (id, user_id),
  foreign key (pocket_id, user_id) references public.pockets (id, user_id) on delete cascade,
  foreign key (transaction_id, user_id) references public.transactions (id, user_id) on delete set null (transaction_id),
  foreign key (reservation_id, user_id) references public.cc_reservations (id, user_id) on delete set null (reservation_id),
  check ((movement_type in ('allocate', 'transfer_in', 'refund', 'unreserve') and amount > 0)
      or (movement_type in ('deallocate', 'transfer_out', 'spend', 'reserve') and amount < 0)
      or movement_type = 'adjust')
);
create index pocket_movements_pocket_idx on public.pocket_movements (pocket_id, created_at desc);
create index pocket_movements_tx_idx on public.pocket_movements (transaction_id) where transaction_id is not null;

-- ---------------------------------------------------------------------
-- Jejak metode alokasi pada transaksi
-- ---------------------------------------------------------------------
alter table public.transactions
  add column alloc_method text check (alloc_method in ('direct', 'manual', 'unallocated')),
  add column alloc_pocket_id uuid,
  add column alloc_amount numeric(18, 2) not null default 0 check (alloc_amount >= 0),
  add column alloc_overdraw boolean not null default false,   -- pengguna menyetujui melebihi saldo belum dialokasikan
  add column alloc_at timestamptz,
  add foreign key (alloc_pocket_id, user_id) references public.pockets (id, user_id) on delete set null (alloc_pocket_id);

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table public.pockets          enable row level security;
alter table public.pocket_movements enable row level security;
alter table public.cc_reservations  enable row level security;
do $$
declare t text;
begin
  foreach t in array array['pockets', 'pocket_movements', 'cc_reservations'] loop
    execute format(
      'create policy "own rows" on public.%I for all to app_user
         using (user_id = (select public.app_uid())) with check (user_id = (select public.app_uid()))', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- View
-- ---------------------------------------------------------------------
create view public.pocket_balances with (security_invoker = true) as
select p.*, coalesce(m.total, 0) as balance
  from public.pockets p
  left join (select pocket_id, sum(amount) as total from public.pocket_movements group by pocket_id) m on m.pocket_id = p.id;

create view public.account_allocations with (security_invoker = true) as
select a.id as account_id,
       ab.balance,
       coalesce(p.total, 0)  as pockets_total,
       coalesce(p.cnt, 0)    as pocket_count,
       coalesce(r.total, 0)  as reserved_total,
       ab.balance - coalesce(p.total, 0) - coalesce(r.total, 0) as unallocated,
       greatest(coalesce(p.total, 0) + coalesce(r.total, 0) - ab.balance, 0) as overallocated,
       case when ab.balance > 0
            then round(least(100, (coalesce(p.total, 0) + coalesce(r.total, 0)) / ab.balance * 100), 1)
            else 0 end as allocated_pct,
       a.default_alloc_method
  from public.accounts a
  join public.account_balances ab on ab.id = a.id
  left join (select pb.account_id, sum(pb.balance) as total, count(*)::int as cnt
               from public.pocket_balances pb where pb.status = 'active' group by pb.account_id) p on p.account_id = a.id
  left join (select source_account_id, sum(amount) as total
               from public.cc_reservations where status = 'held' group by source_account_id) r on r.source_account_id = a.id;

-- ---------------------------------------------------------------------
-- Pengaman: saldo pocket tidak boleh negatif
-- ---------------------------------------------------------------------
create or replace function public.trg_pocket_movement_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  if (select coalesce(sum(amount), 0) from pocket_movements where pocket_id = new.pocket_id) < 0 then
    raise exception 'Saldo Pocket tidak cukup';
  end if;
  return null;
end $$;
create constraint trigger pocket_movements_guard after insert on public.pocket_movements
  deferrable initially immediate for each row execute function public.trg_pocket_movement_guard();

-- ---------------------------------------------------------------------
-- Fungsi bantu
-- ---------------------------------------------------------------------
create or replace function public.account_unallocated(p_account uuid) returns numeric
language sql stable set search_path = public as
$$ select coalesce((select unallocated from account_allocations where account_id = p_account), 0) $$;
grant execute on function public.account_unallocated(uuid) to app_user;

-- kunci baris rekening agar pemeriksaan saldo + perubahan alokasi tidak balapan
create or replace function public.lock_account(p_account uuid) returns accounts
language plpgsql set search_path = public as $$
declare a accounts%rowtype;
begin
  select * into a from accounts where id = p_account for update;
  if not found then raise exception 'Rekening tidak ditemukan'; end if;
  return a;
end $$;
grant execute on function public.lock_account(uuid) to app_user;

-- ---------------------------------------------------------------------
-- Kelola pocket
-- ---------------------------------------------------------------------
create or replace function public.create_pocket(
  p_account uuid, p_name text, p_icon text default 'wallet', p_color text default '#059669',
  p_target numeric default null, p_initial numeric default 0
) returns uuid language plpgsql set search_path = public as $$
declare a accounts; v_id uuid;
begin
  a := public.lock_account(p_account);
  if a.type = 'credit' then raise exception 'Rekening kartu kredit tidak mendukung Pocket'; end if;
  insert into pockets (account_id, name, icon, color, target_amount,
                       sort_order)
  values (p_account, btrim(p_name), coalesce(p_icon, 'wallet'), coalesce(p_color, '#059669'), p_target,
          coalesce((select max(sort_order) + 1 from pockets where account_id = p_account), 0))
  returning id into v_id;
  if coalesce(p_initial, 0) > 0 then perform public.pocket_allocate(v_id, p_initial, null, null); end if;
  return v_id;
end $$;
grant execute on function public.create_pocket(uuid, text, text, text, numeric, numeric) to app_user;

-- Tambah alokasi: dari saldo belum dialokasikan ke pocket
create or replace function public.pocket_allocate(p_pocket uuid, p_amount numeric, p_description text default null, p_tx uuid default null)
returns uuid language plpgsql set search_path = public as $$
declare p pockets; v_id uuid;
begin
  select * into p from pockets where id = p_pocket;
  if not found then raise exception 'Pocket tidak ditemukan'; end if;
  if p.status <> 'active' then raise exception 'Pocket sudah diarsipkan'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'Nominal harus lebih dari 0'; end if;
  perform public.lock_account(p.account_id);
  if public.account_unallocated(p.account_id) < p_amount then raise exception 'Saldo belum dialokasikan tidak cukup'; end if;
  insert into pocket_movements (user_id, pocket_id, transaction_id, movement_type, amount, description)
  values (p.user_id, p_pocket, p_tx, 'allocate', p_amount, nullif(btrim(p_description), '')) returning id into v_id;
  return v_id;
end $$;
grant execute on function public.pocket_allocate(uuid, numeric, text, uuid) to app_user;

-- Kurangi alokasi: dari pocket kembali ke saldo belum dialokasikan
create or replace function public.pocket_deallocate(p_pocket uuid, p_amount numeric, p_description text default null)
returns uuid language plpgsql set search_path = public as $$
declare p pocket_balances; v_id uuid;
begin
  select * into p from pocket_balances where id = p_pocket;
  if not found then raise exception 'Pocket tidak ditemukan'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'Nominal harus lebih dari 0'; end if;
  perform public.lock_account(p.account_id);
  select * into p from pocket_balances where id = p_pocket;
  if p.balance < p_amount then raise exception 'Saldo Pocket tidak cukup'; end if;
  insert into pocket_movements (user_id, pocket_id, movement_type, amount, description)
  values (p.user_id, p_pocket, 'deallocate', -p_amount, nullif(btrim(p_description), '')) returning id into v_id;
  return v_id;
end $$;
grant execute on function public.pocket_deallocate(uuid, numeric, text) to app_user;

-- Pindahkan alokasi antar-pocket pada rekening yang sama
create or replace function public.pocket_move(p_from uuid, p_to uuid, p_amount numeric, p_description text default null)
returns uuid language plpgsql set search_path = public as $$
declare f pocket_balances; t pockets; v_group uuid := gen_random_uuid();
begin
  select * into f from pocket_balances where id = p_from;
  select * into t from pockets where id = p_to;
  if f.id is null or t.id is null then raise exception 'Pocket tidak ditemukan'; end if;
  if f.account_id <> t.account_id then raise exception 'Pocket harus berada di rekening yang sama'; end if;
  if p_from = p_to then raise exception 'Pocket asal dan tujuan tidak boleh sama'; end if;
  if t.status <> 'active' or f.status <> 'active' then raise exception 'Pocket sudah diarsipkan'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'Nominal harus lebih dari 0'; end if;
  perform public.lock_account(f.account_id);
  select * into f from pocket_balances where id = p_from;
  if f.balance < p_amount then raise exception 'Saldo Pocket tidak cukup'; end if;
  insert into pocket_movements (user_id, pocket_id, group_id, movement_type, amount, description)
  values (f.user_id, p_from, v_group, 'transfer_out', -p_amount, nullif(btrim(p_description), '')),
         (f.user_id, p_to,   v_group, 'transfer_in',   p_amount, nullif(btrim(p_description), ''));
  return v_group;
end $$;
grant execute on function public.pocket_move(uuid, uuid, numeric, text) to app_user;

-- Hapus pocket: saldo harus nol, atau pengguna memilih melepaskannya ke saldo belum dialokasikan.
-- Tanpa riwayat -> dihapus permanen; dengan riwayat -> diarsipkan (riwayat tetap utuh).
create or replace function public.delete_pocket(p_pocket uuid, p_release boolean default false) returns text
language plpgsql set search_path = public as $$
declare p pocket_balances;
begin
  select * into p from pocket_balances where id = p_pocket;
  if not found then raise exception 'Pocket tidak ditemukan'; end if;
  perform public.lock_account(p.account_id);
  select * into p from pocket_balances where id = p_pocket;
  if p.balance > 0 then
    if not coalesce(p_release, false) then raise exception 'Pocket masih berisi saldo. Pindahkan atau lepaskan alokasinya dulu.'; end if;
    insert into pocket_movements (user_id, pocket_id, movement_type, amount) values (p.user_id, p_pocket, 'deallocate', -p.balance);
  end if;
  if exists (select 1 from pocket_movements where pocket_id = p_pocket) or exists (select 1 from cc_reservations where source_pocket_id = p_pocket and status = 'held') then
    update pockets set status = 'archived' where id = p_pocket;
    return 'archived';
  end if;
  delete from pockets where id = p_pocket;
  return 'deleted';
end $$;
grant execute on function public.delete_pocket(uuid, boolean) to app_user;

-- ---------------------------------------------------------------------
-- Metode alokasi pada pengeluaran (dipanggil tepat setelah pengeluaran dicatat, dalam transaksi yang sama)
-- ---------------------------------------------------------------------
create or replace function public.apply_expense_allocation(p_tx uuid, p_method text, p_pocket uuid default null, p_allow_overdraw boolean default false)
returns void language plpgsql set search_path = public as $$
declare t transactions; a accounts; pb pocket_balances; v_over boolean := false;
begin
  select * into t from transactions where id = p_tx;
  if not found then raise exception 'Transaksi tidak ditemukan'; end if;
  if t.kind <> 'expense' then raise exception 'Metode alokasi hanya untuk pengeluaran'; end if;
  a := public.lock_account(t.account_id);
  if a.type = 'credit' then raise exception 'Metode alokasi tidak berlaku untuk kartu kredit'; end if;
  if p_method is null or p_method not in ('direct', 'manual', 'unallocated') then raise exception 'Metode alokasi tidak dikenal'; end if;

  if p_method = 'direct' then
    if p_pocket is null then raise exception 'Pilih Pocket sumber.'; end if;
    select * into pb from pocket_balances where id = p_pocket;
    if not found then raise exception 'Pocket tidak ditemukan'; end if;
    if pb.account_id <> t.account_id then raise exception 'Pocket tidak sesuai dengan rekening transaksi'; end if;
    if pb.status <> 'active' then raise exception 'Pocket sudah diarsipkan'; end if;
    if pb.balance < t.amount then raise exception 'Saldo Pocket tidak cukup'; end if;
    insert into pocket_movements (user_id, pocket_id, transaction_id, movement_type, amount)
    values (t.user_id, p_pocket, p_tx, 'spend', -t.amount);
    update transactions set alloc_method = 'direct', alloc_pocket_id = p_pocket, alloc_amount = t.amount, alloc_overdraw = false, alloc_at = now() where id = p_tx;
  elsif p_method = 'unallocated' then
    -- saldo rekening sudah berkurang oleh transaksi ini; belum dialokasikan sekarang = sebelum - nominal
    if public.account_unallocated(t.account_id) < 0 then
      if not coalesce(p_allow_overdraw, false) then raise exception 'Saldo belum dialokasikan tidak cukup'; end if;
      v_over := true;
    end if;
    update transactions set alloc_method = 'unallocated', alloc_pocket_id = null, alloc_amount = t.amount, alloc_overdraw = v_over, alloc_at = now() where id = p_tx;
  else
    update transactions set alloc_method = 'manual', alloc_pocket_id = null, alloc_amount = 0, alloc_overdraw = false, alloc_at = now() where id = p_tx;
  end if;
end $$;
grant execute on function public.apply_expense_allocation(uuid, text, uuid, boolean) to app_user;

-- Ubah nominal/rekening transaksi yang memakai Pocket: sesuaikan saldo pocket, jangan diam-diam.
create or replace function public.trg_tx_alloc_update() returns trigger
language plpgsql set search_path = public as $$
declare v_bal numeric; v_delta numeric;
begin
  if old.alloc_method is null then return new; end if;
  if new.account_id is distinct from old.account_id then
    if old.alloc_method = 'direct' then
      raise exception 'Transaksi yang memakai Pocket tidak bisa dipindah ke rekening lain. Hapus lalu catat ulang.';
    end if;
    new.alloc_method := 'manual'; new.alloc_pocket_id := null; new.alloc_amount := 0; new.alloc_overdraw := false;
    return new;
  end if;
  if new.amount is distinct from old.amount then
    if old.alloc_method = 'direct' and old.alloc_pocket_id is not null then
      v_delta := new.amount - old.amount;
      select coalesce(sum(amount), 0) into v_bal from pocket_movements where pocket_id = old.alloc_pocket_id;
      if v_delta > 0 and v_bal < v_delta then raise exception 'Saldo Pocket tidak cukup'; end if;
      insert into pocket_movements (user_id, pocket_id, transaction_id, movement_type, amount)
      values (old.user_id, old.alloc_pocket_id, old.id, case when v_delta > 0 then 'spend' else 'refund' end, -v_delta);
      new.alloc_amount := new.amount;
    elsif old.alloc_method = 'unallocated' then
      new.alloc_amount := new.amount;
    end if;
  end if;
  return new;
end $$;
create trigger transactions_alloc_update before update of amount, account_id on public.transactions
  for each row execute function public.trg_tx_alloc_update();

-- Hapus transaksi: kembalikan pengurangan pocket (refund) dan lepaskan penyisihan CC yang masih ditahan.
create or replace function public.trg_tx_alloc_delete() returns trigger
language plpgsql set search_path = public as $$
declare r record;
begin
  if old.alloc_method = 'direct' and old.alloc_pocket_id is not null and old.alloc_amount > 0
     and exists (select 1 from pockets where id = old.alloc_pocket_id) then
    insert into pocket_movements (user_id, pocket_id, movement_type, amount)
    values (old.user_id, old.alloc_pocket_id, 'refund', old.alloc_amount);
  end if;
  for r in select id from cc_reservations where transaction_id = old.id and status = 'held' loop
    perform public.release_cc_reservation(r.id);
  end loop;
  return old;
end $$;
create trigger transactions_alloc_delete before delete on public.transactions
  for each row execute function public.trg_tx_alloc_delete();

-- ---------------------------------------------------------------------
-- Penyisihan dana kartu kredit (BUKAN pembayaran: tidak mengubah saldo aktual siapa pun)
-- ---------------------------------------------------------------------
create or replace function public.create_cc_reservation(
  p_credit uuid, p_source_account uuid, p_source_pocket uuid, p_amount numeric, p_tx uuid default null, p_note text default null
) returns uuid language plpgsql set search_path = public as $$
declare c accounts; s accounts; pb pocket_balances; t transactions; v_id uuid; v_already numeric;
begin
  if p_amount is null or p_amount <= 0 then raise exception 'Nominal harus lebih dari 0'; end if;
  select * into c from accounts where id = p_credit;
  if not found or c.type <> 'credit' then raise exception 'Pilih rekening kartu kredit yang valid'; end if;
  s := public.lock_account(p_source_account);
  if s.type = 'credit' then raise exception 'Sumber dana tidak boleh kartu kredit'; end if;

  if p_tx is not null then
    select * into t from transactions where id = p_tx;
    if not found or t.account_id <> p_credit or t.kind <> 'expense' then raise exception 'Transaksi kartu kredit tidak valid'; end if;
    select coalesce(sum(amount), 0) into v_already from cc_reservations where transaction_id = p_tx and status <> 'released';
    if v_already + p_amount > t.amount then raise exception 'Penyisihan melebihi nominal transaksi'; end if;
  end if;

  if p_source_pocket is not null then
    select * into pb from pocket_balances where id = p_source_pocket;
    if not found then raise exception 'Pocket tidak ditemukan'; end if;
    if pb.account_id <> p_source_account then raise exception 'Pocket tidak sesuai dengan rekening sumber'; end if;
    if pb.status <> 'active' then raise exception 'Pocket sudah diarsipkan'; end if;
    if pb.balance < p_amount then raise exception 'Saldo Pocket tidak cukup'; end if;
  elsif public.account_unallocated(p_source_account) < p_amount then
    raise exception 'Saldo belum dialokasikan tidak cukup';
  end if;

  insert into cc_reservations (credit_account_id, transaction_id, source_account_id, source_pocket_id, amount, note)
  values (p_credit, p_tx, p_source_account, p_source_pocket, p_amount, nullif(btrim(p_note), ''))
  returning id into v_id;
  if p_source_pocket is not null then
    insert into pocket_movements (user_id, pocket_id, reservation_id, transaction_id, movement_type, amount)
    values (s.user_id, p_source_pocket, v_id, p_tx, 'reserve', -p_amount);
  end if;
  return v_id;
end $$;
grant execute on function public.create_cc_reservation(uuid, uuid, uuid, numeric, uuid, text) to app_user;

-- Lepaskan penyisihan: dana kembali ke pocket asal (atau ke saldo belum dialokasikan)
create or replace function public.release_cc_reservation(p_id uuid) returns void
language plpgsql set search_path = public as $$
declare r cc_reservations;
begin
  select * into r from cc_reservations where id = p_id for update;
  if not found or r.status <> 'held' then raise exception 'Penyisihan tidak ditemukan atau sudah diproses'; end if;
  if r.source_pocket_id is not null and exists (select 1 from pockets where id = r.source_pocket_id) then
    insert into pocket_movements (user_id, pocket_id, reservation_id, movement_type, amount)
    values (r.user_id, r.source_pocket_id, r.id, 'unreserve', r.amount);
  end if;
  update cc_reservations set status = 'released', closed_at = now(), transaction_id = null where id = p_id;
end $$;
grant execute on function public.release_cc_reservation(uuid) to app_user;

-- Pakai penyisihan untuk pembayaran CC yang sebenarnya (transfer rekening sumber -> kartu kredit).
-- Hanya penyisihan yang bersumber dari rekening pembayar; saldo rekening sudah berkurang oleh transfer itu sendiri.
create or replace function public.use_cc_reservations(p_transfer uuid, p_ids uuid[]) returns int
language plpgsql set search_path = public as $$
declare tr transfers; r cc_reservations; v_sum numeric := 0; v_n int := 0; v_id uuid;
begin
  select * into tr from transfers where id = p_transfer;
  if not found then raise exception 'Transfer tidak ditemukan'; end if;
  foreach v_id in array coalesce(p_ids, '{}') loop
    select * into r from cc_reservations where id = v_id for update;
    if not found or r.status <> 'held' then raise exception 'Penyisihan tidak ditemukan atau sudah diproses'; end if;
    if r.credit_account_id <> tr.to_account_id or r.source_account_id <> tr.from_account_id then
      raise exception 'Penyisihan tidak cocok dengan pembayaran ini';
    end if;
    v_sum := v_sum + r.amount;
    update cc_reservations set status = 'used', payment_transfer_id = p_transfer, closed_at = now() where id = v_id;
    v_n := v_n + 1;
  end loop;
  if v_sum > tr.amount then raise exception 'Total penyisihan melebihi nominal pembayaran'; end if;
  return v_n;
end $$;
grant execute on function public.use_cc_reservations(uuid, uuid[]) to app_user;

-- Transfer pembayaran dihapus -> penyisihan yang dipakainya kembali ditahan
create or replace function public.trg_transfer_before_delete() returns trigger
language plpgsql set search_path = public as $$
begin
  update cc_reservations set status = 'held', payment_transfer_id = null, closed_at = null
   where payment_transfer_id = old.id and status = 'used';
  return old;
end $$;
create trigger transfers_release_reservations before delete on public.transfers
  for each row execute function public.trg_transfer_before_delete();

-- ---------------------------------------------------------------------
-- Detail transaksi: tambahkan jejak alokasi (kolom baru ditambahkan di akhir agar view lama tetap kompatibel)
-- ---------------------------------------------------------------------
create or replace view public.transaction_details with (security_invoker = true) as
select t.id, t.user_id, t.account_id, t.category_id, t.kind, t.amount, t.signed_amount, t.occurred_at,
       t.description, t.note, t.payment_method, t.merchant, t.items, t.source, t.transfer_id, t.debt_id,
       t.bill_id, t.subscription_id, t.created_at,
       a.name  as account_name,
       a.color as account_color,
       c.name  as category_name,
       c.icon  as category_icon,
       c.color as category_color,
       (select count(*) from public.attachments at where at.transaction_id = t.id) as attachment_count,
       t.period_date,
       t.alloc_method,
       t.alloc_pocket_id,
       pk.name as alloc_pocket_name,
       t.alloc_amount,
       t.alloc_overdraw,
       t.alloc_at,
       a.type as account_type,
       coalesce((select sum(r.amount) from public.cc_reservations r where r.transaction_id = t.id and r.status <> 'released'), 0) as reserved_amount
from public.transactions t
join public.accounts a on a.id = t.account_id
left join public.categories c on c.id = t.category_id
left join public.pockets pk on pk.id = t.alloc_pocket_id;
