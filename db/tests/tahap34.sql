-- Tes Tahap 34: fixture angka WEB_MASTER_PROMPT §9 (Pocket langsung/manual, CC reservasi/parsial/lintas bank/overpayment).
\set ON_ERROR_STOP on
begin;
create or replace function pg_temp.ok(cond boolean, label text) returns void language plpgsql as $$
begin
  if cond is not true then raise exception 'GAGAL: %', label; end if;
  raise notice 'OK   %', label;
end $$;
create or replace function pg_temp.login(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'app_user', true);
  perform set_config('app.user_id', uid::text, true);
end $$;
-- true bila pernyataan gagal dengan pesan yang cocok pola (subtransaksi: efek sampingnya dibatalkan)
create or replace function pg_temp.raises(stmt text, pat text) returns boolean language plpgsql as $$
begin execute stmt; return false;
exception when others then return sqlerrm like pat; end $$;
create or replace function pg_temp.spend(p_acc uuid, p_amt numeric, p_method text default null, p_pocket uuid default null, p_allow boolean default false)
returns uuid language plpgsql as $$
declare v uuid;
begin
  insert into transactions (account_id, category_id, kind, amount, occurred_at)
  values (p_acc, (select id from categories where kind = 'expense' limit 1), 'expense', p_amt, now()) returning id into v;
  if p_method is not null then perform public.apply_expense_allocation(v, p_method, p_pocket, p_allow); end if;
  return v;
end $$;
create or replace function pg_temp.al(p_acc uuid) returns account_allocations language sql as
$$ select * from account_allocations where account_id = p_acc $$;
create or replace function pg_temp.pb(p_pocket uuid) returns numeric language sql as
$$ select balance from pocket_balances where id = p_pocket $$;


insert into users (id, email, password_hash) values ('11111111-1111-1111-1111-111111111111', 'a@test.local', 'x');
select pg_temp.login('11111111-1111-1111-1111-111111111111');
insert into accounts (name, type, initial_balance) values ('BCA', 'bank', 10000000), ('Mandiri', 'bank', 5000000), ('Kartu BCA', 'credit', 0);
create temp table ids as select (select id from accounts where name='BCA') bca, (select id from accounts where name='Mandiri') man, (select id from accounts where name='Kartu BCA') cc;
grant all on ids to app_user;
create temp table pk as select public.create_pocket((select bca from ids), 'Harian', 'wallet', '#059669', null, 2000000) as harian,
  public.create_pocket((select bca from ids), 'Sisanya', 'wallet', '#059669', null, 6000000) as sisa;
grant all on pk to app_user;

-- Langsung dari Pocket: bank 10jt, pocket 2jt, belanja 150rb
select pg_temp.spend((select bca from ids), 150000, 'direct', (select harian from pk));
select pg_temp.ok((select balance = 9850000 and pockets_total = 7850000 and unallocated = 2000000 from pg_temp.al((select bca from ids))) and pg_temp.pb((select harian from pk)) = 1850000, 'fixture langsung dari Pocket: bank 9,85jt, pocket 1,85jt, unallocated tetap, pengeluaran sekali');
select pg_temp.ok((select count(*) from transactions where kind = 'expense' and amount = 150000) = 1, 'pengeluaran tercatat tepat sekali');

-- Atur manual: pocket total 7,85jt; belanja 500rb tanpa pocket -> pocket tetap, unallocated turun
select pg_temp.spend((select bca from ids), 500000, 'manual');
select pg_temp.ok((select balance = 9350000 and pockets_total = 7850000 and unallocated = 1500000 from pg_temp.al((select bca from ids))), 'fixture manual: bank 9,35jt, pocket 7,85jt, unallocated 1,5jt');
select pg_temp.ok(pg_temp.raises(format($q$select pg_temp.spend(%L, 2000000, 'unallocated')$q$, (select bca from ids)), '%belum dialokasikan tidak cukup%'), 'unallocated tervalidasi saat dana kurang');

-- Pindah 300rb antar pocket sama rekening: saldo & total alokasi tetap
select public.pocket_move((select sisa from pk), (select harian from pk), 300000);
select pg_temp.ok((select balance = 9350000 and pockets_total = 7850000 from pg_temp.al((select bca from ids))) and pg_temp.pb((select harian from pk)) = 2150000, 'pindah 300rb: saldo aktual dan total alokasi tidak berubah');

-- CC: beli 1jt, sisihkan 300rb dari pocket
create temp table cx as select pg_temp.spend((select cc from ids), 1000000) as tx;
grant all on cx to app_user;
select pg_temp.ok((select balance = -1000000 from pg_temp.al((select cc from ids))) and (select balance = 9350000 from pg_temp.al((select bca from ids))), 'CC beli 1jt: tagihan +1jt, saldo bank tidak berubah');
create temp table rs as select public.create_cc_reservation((select cc from ids), (select bca from ids), (select harian from pk), 300000, (select tx from cx)) as r;
grant all on rs to app_user;
select pg_temp.ok((select reserved_total = 300000 and balance = 9350000 from pg_temp.al((select bca from ids))) and pg_temp.pb((select harian from pk)) = 1850000, 'reservasi 300rb dari pocket: pocket -300rb, saldo bank tetap');
select pg_temp.ok(1000000 - (select coalesce(sum(amount), 0) from cc_reservations where credit_account_id = (select cc from ids) and status = 'held') = 700000, 'kewajiban belum tertutup = 700rb');
select public.release_cc_reservation((select r from rs));
select pg_temp.ok((select balance = -1000000 from pg_temp.al((select cc from ids))) and pg_temp.pb((select harian from pk)) = 2150000 and (select count(*) from transactions where kind = 'expense' and amount = 1000000) = 1, 'batal reservasi: pembelian & tagihan tidak berubah, pocket kembali');

-- Pembayaran parsial lintas bank: tagihan 3jt (tambah 2jt lagi), bayar 2,5jt dari Mandiri dengan penyisihan 2,5jt
select pg_temp.spend((select cc from ids), 2000000);
select public.pocket_allocate(public.create_pocket((select man from ids), 'CC', 'wallet', '#059669', null, 0), 2500000);
create temp table rs2 as select public.create_cc_reservation((select cc from ids), (select man from ids), (select id from pockets where account_id = (select man from ids) limit 1), 2500000) as r;
grant all on rs2 to app_user;
create temp table pay as select public.create_transfer((select man from ids), (select cc from ids), 2500000, 0, now(), null, null, null, 'manual') as tid;
grant all on pay to app_user;
select public.use_cc_reservations((select tid from pay), array[(select r from rs2)]);
select pg_temp.ok((select balance = 2500000 and reserved_total = 0 and pockets_total = 0 from pg_temp.al((select man from ids))), 'bayar parsial dari Mandiri: kas -2,5jt, pocket CC terpakai, tanpa pengurangan ganda');
select pg_temp.ok((select balance = -500000 from pg_temp.al((select cc from ids))), 'sisa tagihan CC 500rb');
select pg_temp.ok((select coalesce(sum(amount), 0) from transactions where kind = 'expense') = 150000 + 500000 + 1000000 + 2000000 and not exists (select 1 from transactions where transfer_id = (select tid from pay) and kind in ('income', 'expense')), 'pembayaran bukan pengeluaran tambahan');

-- Pembayaran berlebih (bayar 1jt padahal sisa 500rb)
-- perilaku terdokumentasi: pembayaran berlebih diterima dan menjadi saldo positif di kartu (kredit di muka), bukan pendapatan
-- tidak ditolak: transfer berhasil dibuat
create temp table ov as select public.create_transfer((select man from ids), (select cc from ids), 1000000, 0, now(), null, null, null, 'manual') as tid;
select pg_temp.ok((select balance = 500000 from pg_temp.al((select cc from ids))) and not exists (select 1 from transactions where transfer_id = (select tid from ov) and kind in ('income', 'expense')), 'overpayment: saldo kartu +500rb, bukan pemasukan/pengeluaran');
select pg_temp.login('11111111-1111-1111-1111-111111111111');
rollback;
\echo TES TAHAP 34 LULUS
