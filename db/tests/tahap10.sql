-- Tes Tahap 10: Virtual Pocket multi-rekening, metode alokasi, penyisihan kartu kredit.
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

insert into users (id, email, password_hash) values
  ('11111111-1111-1111-1111-111111111111', 'a@test.local', 'x'),
  ('22222222-2222-2222-2222-222222222222', 'b@test.local', 'x');
select pg_temp.login('11111111-1111-1111-1111-111111111111');

insert into accounts (name, type, initial_balance) values ('BCA', 'bank', 1000000), ('Mandiri', 'bank', 500000), ('DANA', 'ewallet', 100000), ('Kartu BCA', 'credit', 0);
create temp table ids as select
  (select id from accounts where name = 'BCA') as bca, (select id from accounts where name = 'Mandiri') as man,
  (select id from accounts where name = 'DANA') as dana, (select id from accounts where name = 'Kartu BCA') as cc;
grant all on ids to app_user;

-- ===== Pocket per rekening =====
create temp table pk as select
  public.create_pocket((select bca from ids), 'Harian', 'utensils', '#059669', null, 300000) as harian,
  public.create_pocket((select bca from ids), 'Darurat', 'heart-pulse', '#ef4444', 5000000, 200000) as darurat,
  public.create_pocket((select man from ids), 'Cadangan', 'piggy-bank', '#6366f1', null, 200000) as cadangan,
  public.create_pocket((select dana from ids), 'Harian', 'wallet', '#0ea5e9', null, 0) as dana_harian;
grant all on pk to app_user;
select pg_temp.ok((select pockets_total = 500000 and unallocated = 500000 and pocket_count = 2 and allocated_pct = 50 from pg_temp.al((select bca from ids))), 'BCA: alokasi 500.000, belum dialokasikan 500.000, 2 pocket, 50%');
select pg_temp.ok((select pockets_total = 200000 and unallocated = 300000 from pg_temp.al((select man from ids))), 'Mandiri punya alokasi sendiri (independen dari BCA)');
select pg_temp.ok((select count(*) from pockets where name = 'Harian') = 2, 'nama Pocket yang sama boleh di rekening berbeda');
select pg_temp.ok(pg_temp.raises($q$select public.create_pocket((select bca from ids), 'harian')$q$, '%duplicate%'), 'nama Pocket aktif ganda di satu rekening ditolak');
select pg_temp.ok(pg_temp.raises($q$select public.create_pocket((select cc from ids), 'Tabung')$q$, '%tidak mendukung Pocket%'), 'rekening kartu kredit tidak punya Pocket');
select pg_temp.ok(pg_temp.raises($q$select public.create_pocket((select bca from ids), 'Besar', 'wallet', '#059669', null, 600000)$q$, '%belum dialokasikan tidak cukup%'), 'alokasi awal melebihi saldo ditolak');

-- ===== Alokasi manual =====
select public.pocket_allocate((select harian from pk), 100000, 'tambah');
select pg_temp.ok(pg_temp.pb((select harian from pk)) = 400000 and (select unallocated from pg_temp.al((select bca from ids))) = 400000, 'tambah alokasi mengurangi belum dialokasikan');
select pg_temp.ok(pg_temp.raises($q$select public.pocket_allocate((select harian from pk), 500000)$q$, '%belum dialokasikan tidak cukup%'), 'total alokasi tak boleh melebihi saldo rekening');
select public.pocket_deallocate((select harian from pk), 100000);
select pg_temp.ok(pg_temp.pb((select harian from pk)) = 300000 and (select unallocated from pg_temp.al((select bca from ids))) = 500000, 'kurangi alokasi mengembalikan ke belum dialokasikan');
select pg_temp.ok(pg_temp.raises($q$select public.pocket_deallocate((select harian from pk), 999999)$q$, '%Saldo Pocket tidak cukup%'), 'kurangi alokasi melebihi saldo pocket ditolak');
select public.pocket_move((select harian from pk), (select darurat from pk), 50000);
select pg_temp.ok(pg_temp.pb((select harian from pk)) = 250000 and pg_temp.pb((select darurat from pk)) = 250000 and (select unallocated from pg_temp.al((select bca from ids))) = 500000, 'pindah alokasi antar-pocket: total tetap');
select pg_temp.ok(pg_temp.raises($q$select public.pocket_move((select harian from pk), (select cadangan from pk), 1000)$q$, '%rekening yang sama%'), 'pindah antar-rekening langsung ditolak');
select pg_temp.ok((select count(*) from pocket_movements where movement_type in ('allocate', 'deallocate', 'transfer_in', 'transfer_out')) = 7, 'riwayat penyesuaian alokasi tercatat');

-- ===== Metode 1: Direct Pocket Deduction =====
create temp table tx as select pg_temp.spend((select bca from ids), 50000, 'direct', (select harian from pk)) as direct1;
grant all on tx to app_user;
select pg_temp.ok((select balance = 950000 from pg_temp.al((select bca from ids))), 'direct: saldo rekening berkurang tepat satu kali');
select pg_temp.ok(pg_temp.pb((select harian from pk)) = 200000, 'direct: saldo pocket berkurang sebesar nominal');
select pg_temp.ok((select pockets_total = 450000 and unallocated = 500000 from pg_temp.al((select bca from ids))), 'direct: total alokasi turun, belum dialokasikan tetap');
select pg_temp.ok((select alloc_method = 'direct' and alloc_pocket_id = (select harian from pk) and alloc_amount = 50000 and alloc_at is not null from transactions where id = (select direct1 from tx)), 'direct: metode, pocket, nominal, waktu tercatat di transaksi');
select pg_temp.ok((select count(*) from pocket_movements where transaction_id = (select direct1 from tx) and movement_type = 'spend' and amount = -50000) = 1, 'direct: tepat satu pergerakan pocket tertaut transaksi');
select pg_temp.ok(pg_temp.raises($q$select pg_temp.spend((select bca from ids), 300000, 'direct', (select harian from pk))$q$, '%Saldo Pocket tidak cukup%'), 'direct: ditolak bila saldo pocket kurang (transaksi ikut batal)');
select pg_temp.ok(pg_temp.raises($q$select pg_temp.spend((select man from ids), 10000, 'direct', (select harian from pk))$q$, '%tidak sesuai dengan rekening%'), 'direct: pocket rekening lain tidak boleh dipakai');
select pg_temp.ok(pg_temp.raises($q$select pg_temp.spend((select bca from ids), 10000, 'direct', null)$q$, '%Pilih Pocket sumber%'), 'direct: wajib memilih pocket');
select pg_temp.ok((select balance = 950000 from pg_temp.al((select bca from ids))), 'penolakan tidak mengubah saldo');

-- ===== Metode 2: Manual Allocation =====
select pg_temp.spend((select bca from ids), 20000, 'manual');
select pg_temp.ok((select balance = 930000 and pockets_total = 450000 and unallocated = 480000 from pg_temp.al((select bca from ids))) and pg_temp.pb((select harian from pk)) = 200000, 'manual: saldo rekening turun, pocket tidak berubah otomatis');
select pg_temp.ok((select alloc_method = 'manual' and alloc_amount = 0 from transactions where description is null and amount = 20000 and account_id = (select bca from ids)), 'manual: tercatat tanpa pengurangan alokasi');

-- ===== Metode 3: Use Unallocated Balance =====
create temp table tx2 as select pg_temp.spend((select bca from ids), 100000, 'unallocated') as un1;
grant all on tx2 to app_user;
select pg_temp.ok((select balance = 830000 and pockets_total = 450000 and unallocated = 380000 from pg_temp.al((select bca from ids))), 'unallocated: pocket tetap, belum dialokasikan berkurang');
select pg_temp.ok(pg_temp.raises($q$select pg_temp.spend((select bca from ids), 400000, 'unallocated')$q$, '%belum dialokasikan tidak cukup%'), 'unallocated: ditolak bila tidak cukup');
create temp table tx3 as select pg_temp.spend((select bca from ids), 400000, 'unallocated', null, true) as over1;
grant all on tx3 to app_user;
select pg_temp.ok((select overallocated = 20000 and unallocated = -20000 and balance = 430000 from pg_temp.al((select bca from ids))), 'unallocated + persetujuan: rekening ditandai overallocated 20.000');
select pg_temp.ok((select alloc_overdraw from transactions where id = (select over1 from tx3)), 'persetujuan melebihi saldo dicatat pada transaksi');
select pg_temp.ok(pg_temp.pb((select harian from pk)) = 200000 and pg_temp.pb((select darurat from pk)) = 250000, 'overallocated: saldo pocket tidak diubah diam-diam');
select public.delete_transaction((select over1 from tx3));
select pg_temp.ok((select overallocated = 0 and unallocated = 380000 from pg_temp.al((select bca from ids))), 'hapus transaksi: overallocated hilang');

-- pengeluaran tanpa metode (mis. impor): bisa membuat overallocated, hanya diberi tanda
create temp table tx4 as select pg_temp.spend((select bca from ids), 420000) as plain1;
grant all on tx4 to app_user;
select pg_temp.ok((select overallocated = 40000 from pg_temp.al((select bca from ids))) and pg_temp.pb((select harian from pk)) = 200000, 'tanpa metode: rekening overallocated 40.000, pocket tak berubah');
select public.delete_transaction((select plain1 from tx4));

-- ===== Hapus / ubah transaksi yang memakai pocket =====
select public.delete_transaction((select direct1 from tx));
select pg_temp.ok(pg_temp.pb((select harian from pk)) = 250000, 'hapus transaksi direct mengembalikan saldo pocket');
select pg_temp.ok((select count(*) from pocket_movements where movement_type = 'refund') = 1, 'pengembalian tercatat di riwayat');
create temp table tx5 as select pg_temp.spend((select bca from ids), 30000, 'direct', (select harian from pk)) as d2;
grant all on tx5 to app_user;
update transactions set amount = 40000 where id = (select d2 from tx5);
select pg_temp.ok(pg_temp.pb((select harian from pk)) = 210000 and (select alloc_amount = 40000 from transactions where id = (select d2 from tx5)), 'ubah nominal naik: pocket ikut berkurang selisihnya');
update transactions set amount = 10000 where id = (select d2 from tx5);
select pg_temp.ok(pg_temp.pb((select harian from pk)) = 240000, 'ubah nominal turun: pocket dikembalikan selisihnya');
select pg_temp.ok(pg_temp.raises($q$update transactions set account_id = (select man from ids) where id = (select d2 from tx5)$q$, '%tidak bisa dipindah ke rekening lain%'), 'transaksi direct tidak bisa dipindah rekening');
select pg_temp.ok(pg_temp.raises($q$update transactions set amount = 99999999 where id = (select d2 from tx5)$q$, '%Saldo Pocket tidak cukup%'), 'ubah nominal melebihi saldo pocket ditolak');
select public.delete_transaction((select d2 from tx5));

-- metode tidak berlaku untuk kartu kredit / non-pengeluaran
select pg_temp.ok(pg_temp.raises($q$select pg_temp.spend((select cc from ids), 1000, 'manual')$q$, '%tidak berlaku untuk kartu kredit%'), 'metode alokasi ditolak untuk kartu kredit');
select pg_temp.ok(pg_temp.raises($q$select public.apply_expense_allocation(gen_random_uuid(), 'manual')$q$, '%Transaksi tidak ditemukan%'), 'metode alokasi butuh transaksi valid');

-- default per rekening
update accounts set default_alloc_method = 'direct' where id = (select bca from ids);
select pg_temp.ok((select default_alloc_method = 'direct' from account_allocations where account_id = (select bca from ids)), 'metode default per rekening tersimpan');
select pg_temp.ok(pg_temp.raises($q$update accounts set default_alloc_method = 'x'$q$, '%check%'), 'metode default tidak dikenal ditolak');

-- ===== Kartu kredit: penyisihan =====
create temp table cx as select pg_temp.spend((select cc from ids), 150000) as cctx;
grant all on cx to app_user;
select pg_temp.ok((select balance = -150000 from pg_temp.al((select cc from ids))), 'transaksi CC menambah tagihan (saldo -150.000)');
create temp table bca_before as select balance as b from pg_temp.al((select bca from ids));
grant all on bca_before to app_user;
create temp table rs as select
  public.create_cc_reservation((select cc from ids), (select man from ids), (select cadangan from pk), 100000, (select cctx from cx)) as r1;
grant all on rs to app_user;
select pg_temp.ok(pg_temp.pb((select cadangan from pk)) = 100000, 'penyisihan dari Pocket Mandiri mengurangi saldo pocket itu');
select pg_temp.ok((select unallocated = 300000 and reserved_total = 100000 from pg_temp.al((select man from ids))), 'Mandiri: belum dialokasikan tetap, penyisihan tercatat terpisah');
select pg_temp.ok((select balance from pg_temp.al((select bca from ids))) = (select b from bca_before), 'penyisihan dari Mandiri tidak mengubah saldo BCA');
select pg_temp.ok((select balance = 500000 from pg_temp.al((select man from ids))) and (select balance = -150000 from pg_temp.al((select cc from ids))), 'penyisihan bukan pembayaran: saldo aktual & tagihan CC tetap');
select pg_temp.ok(pg_temp.raises($q$select public.create_cc_reservation((select cc from ids), (select man from ids), null, 60000, (select cctx from cx))$q$, '%melebihi nominal transaksi%'), 'penyisihan melebihi nominal transaksi ditolak');
select public.create_cc_reservation((select cc from ids), (select man from ids), null, 50000, (select cctx from cx));
select pg_temp.ok((select unallocated = 250000 and reserved_total = 150000 from pg_temp.al((select man from ids))), 'penyisihan dari saldo belum dialokasikan mengurangi belum dialokasikan');
select pg_temp.ok(pg_temp.raises($q$select public.create_cc_reservation((select cc from ids), (select man from ids), null, 999999)$q$, '%belum dialokasikan tidak cukup%'), 'penyisihan melebihi belum dialokasikan ditolak');
select pg_temp.ok(pg_temp.raises($q$select public.create_cc_reservation((select cc from ids), (select cc from ids), null, 1000)$q$, '%tidak boleh kartu kredit%'), 'sumber penyisihan tidak boleh kartu kredit');
select pg_temp.ok(pg_temp.raises($q$select public.create_cc_reservation((select man from ids), (select bca from ids), null, 1000)$q$, '%kartu kredit yang valid%'), 'penyisihan hanya untuk rekening kartu kredit');
-- "menyisihkan nanti": penyisihan tanpa transaksi tertaut, dari Pocket rekening lain
select public.create_cc_reservation((select cc from ids), (select bca from ids), (select harian from pk), 20000);
select pg_temp.ok(pg_temp.pb((select harian from pk)) = 230000 and (select reserved_total = 20000 from pg_temp.al((select bca from ids))), 'penyisihan nanti dari Pocket rekening lain (BCA)');
select pg_temp.ok(pg_temp.raises($q$select public.create_cc_reservation((select cc from ids), (select man from ids), (select harian from pk), 1000)$q$, '%tidak sesuai dengan rekening sumber%'), 'Pocket harus milik rekening sumber');

-- pembayaran CC dari Mandiri
create temp table pay as select public.create_transfer((select man from ids), (select cc from ids), 150000, 0, now(), null, null, null, 'manual') as tid;
grant all on pay to app_user;
select pg_temp.ok((select count(*) from cc_reservations where status = 'held') = 3, 'pembayaran tidak otomatis memakai/mengubah penyisihan');
select pg_temp.ok(pg_temp.raises(format($q$select public.use_cc_reservations(%L, array(select id from cc_reservations where source_account_id = (select bca from ids)))$q$, (select tid from pay)), '%tidak cocok dengan pembayaran%'), 'penyisihan dari rekening lain tidak bisa dipakai pada pembayaran ini');
select public.use_cc_reservations((select tid from pay), array(select id from cc_reservations where source_account_id = (select man from ids) and status = 'held'));
select pg_temp.ok((select balance = 350000 and unallocated = 250000 and reserved_total = 0 from pg_temp.al((select man from ids))) and pg_temp.pb((select cadangan from pk)) = 100000, 'bayar CC dari Mandiri: saldo Mandiri turun, alokasi pocket yang dipakai tetap berkurang, tanpa pengurangan ganda');
select pg_temp.ok((select balance = 0 from pg_temp.al((select cc from ids))), 'tagihan CC lunas oleh pembayaran');
select pg_temp.ok((select count(*) from cc_reservations where status = 'used' and payment_transfer_id = (select tid from pay)) = 2, 'penyisihan berstatus used dan tertaut ke pembayaran');
select pg_temp.ok(pg_temp.raises(format($q$select public.use_cc_reservations(%L, array(select id from cc_reservations where status = 'used'))$q$, (select tid from pay)), '%sudah diproses%'), 'penyisihan yang sudah dipakai tak bisa dipakai lagi');
-- batalkan pembayaran -> penyisihan ditahan lagi
select public.delete_transaction((select id from transactions where transfer_id = (select tid from pay) and kind = 'transfer_out'));
select pg_temp.ok((select count(*) from cc_reservations where status = 'held' and credit_account_id = (select cc from ids)) = 3 and (select balance = 500000 from pg_temp.al((select man from ids))), 'pembayaran dibatalkan: penyisihan kembali ditahan');
-- lepaskan
select public.release_cc_reservation((select r1 from rs));
select pg_temp.ok(pg_temp.pb((select cadangan from pk)) = 200000, 'lepas penyisihan mengembalikan saldo Pocket');
select pg_temp.ok(pg_temp.raises(format($q$select public.release_cc_reservation(%L)$q$, (select r1 from rs)), '%sudah diproses%'), 'tak bisa dilepas dua kali');
-- hapus transaksi CC melepas penyisihan yang masih ditahan
select public.delete_transaction((select cctx from cx));
select pg_temp.ok((select count(*) from cc_reservations where status = 'held' and credit_account_id = (select cc from ids) and transaction_id is null) = 1 and (select count(*) from cc_reservations where status = 'held' and source_account_id = (select man from ids)) = 0, 'hapus transaksi CC melepas penyisihan Mandiri');

-- ===== Transfer antar-rekening + alokasi ulang di tujuan =====
create temp table tr as select public.create_transfer((select bca from ids), (select dana from ids), 200000, 0, now(), null, null, null, 'manual') as tid;
grant all on tr to app_user;
select pg_temp.ok((select balance = 300000 from pg_temp.al((select dana from ids))) and not exists (select 1 from transactions where transfer_id = (select tid from tr) and kind in ('income', 'expense')), 'transfer: saldo tujuan naik, bukan pemasukan/pengeluaran');
select public.pocket_allocate((select dana_harian from pk), 200000, null, (select id from transactions where transfer_id = (select tid from tr) and kind = 'transfer_in'));
select pg_temp.ok(pg_temp.pb((select dana_harian from pk)) = 200000 and (select unallocated = 100000 from pg_temp.al((select dana from ids))), 'alokasi ulang ke Pocket rekening tujuan setelah transfer');

-- ===== Hapus Pocket =====
select pg_temp.ok(pg_temp.raises($q$select public.delete_pocket((select darurat from pk))$q$, '%masih berisi saldo%'), 'hapus Pocket bersaldo ditolak');
select pg_temp.ok(public.delete_pocket((select darurat from pk), true) = 'archived', 'hapus Pocket bersaldo + lepas alokasi: diarsipkan (riwayat tetap)');
select pg_temp.ok(not exists (select 1 from account_allocations a where a.account_id = (select bca from ids) and pocket_count <> 1), 'Pocket arsip tidak dihitung');
create temp table empty_pk as select public.create_pocket((select bca from ids), 'Sementara') as id;
grant all on empty_pk to app_user;
select pg_temp.ok(public.delete_pocket((select id from empty_pk)) = 'deleted', 'Pocket tanpa riwayat dihapus permanen');
select pg_temp.ok(pg_temp.raises($q$select public.pocket_allocate((select darurat from pk), 1000)$q$, '%diarsipkan%'), 'Pocket arsip tidak bisa dialokasikan');

-- ===== Keamanan =====
select pg_temp.login('22222222-2222-2222-2222-222222222222');
select pg_temp.ok((select count(*) from pockets) = 0 and (select count(*) from pocket_movements) = 0 and (select count(*) from cc_reservations) = 0, 'RLS: data pocket & penyisihan user lain tidak terlihat');
select pg_temp.ok(pg_temp.raises($q$select public.pocket_allocate((select harian from pk), 1000)$q$, '%Pocket tidak ditemukan%'), 'RLS: tidak bisa mengalokasikan Pocket user lain');
select pg_temp.ok(pg_temp.raises($q$select public.create_pocket((select bca from ids), 'Curang')$q$, '%Rekening tidak ditemukan%'), 'RLS: tidak bisa membuat Pocket di rekening user lain');
rollback;
\echo TES TAHAP 10 LULUS
