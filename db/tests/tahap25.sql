-- Tes Tahap 25: transaksi investasi (modal rata-rata, untung terealisasi, harga, batas jual, RLS).
\set ON_ERROR_STOP on
begin;
create or replace function pg_temp.ok(cond boolean, label text) returns void language plpgsql as $$
begin if not cond then raise exception 'GAGAL: %', label; end if; raise notice 'OK   %', label; end $$;
create or replace function pg_temp.login(uid uuid) returns void language plpgsql as $$
begin perform set_config('role', 'app_user', true); perform set_config('app.user_id', uid::text, true); end $$;

insert into users (id, email, password_hash) values ('11111111-1111-1111-1111-111111111111', 'a@test.local', 'x'), ('22222222-2222-2222-2222-222222222222', 'b@test.local', 'x');
select pg_temp.login('11111111-1111-1111-1111-111111111111');
delete from accounts;
insert into accounts (name, type, initial_balance) values ('BCA', 'bank', 10000000), ('Bibit', 'investment', 0);
create temp table ids as select (select id from accounts where name='BCA') bca, (select id from accounts where name='Bibit') inv;
insert into investment_holdings (account_id, name, asset_type) select inv, 'Reksa A', 'mutual_fund' from ids;
create temp table h as select id from investment_holdings limit 1;

-- beli 100 unit @ 1.000 (+ biaya 500), lalu 100 unit @ 1.200 → 200 unit, modal 221.000 (rata-rata 1.105)
insert into investment_trades (holding_id, trade_type, units, price, amount, fee, occurred_at) select id, 'buy', 100, 1000, 100000, 500, '2026-01-01' from h;
insert into investment_trades (holding_id, trade_type, units, price, amount, fee, occurred_at) select id, 'buy', 100, 1200, 120000, 500, '2026-02-01' from h;
select pg_temp.ok((select units from investment_holdings) = 200 and (select cost_basis from investment_holdings) = 221000, 'unit 200 dan modal 221.000 dari dua pembelian');
select pg_temp.ok((select market_value from investment_holdings) = 240000, 'nilai pasar awal = unit x harga transaksi terakhir (1.200)');

-- jual 50 unit @ 1.500 (fee 250): modal dilepas 50 x 1.105 = 55.250; hasil bersih 74.750; untung 19.500
insert into investment_trades (holding_id, trade_type, units, price, amount, fee, occurred_at) select id, 'sell', 50, 1500, 75000, 250, '2026-03-01' from h;
select pg_temp.ok((select units from investment_holdings) = 150 and (select cost_basis from investment_holdings) = 165750, 'jual sebagian: unit 150, modal 165.750 (rata-rata tetap)');
select pg_temp.ok((select realized from investment_position((select id from h))) = 19500, 'untung terealisasi 19.500');

-- dividen tidak mengubah modal
insert into investment_trades (holding_id, trade_type, amount, occurred_at) select id, 'dividend', 3000, '2026-03-10' from h;
select pg_temp.ok((select dividends from investment_position((select id from h))) = 3000 and (select cost_basis from investment_holdings) = 165750, 'dividen tercatat terpisah, modal tetap');

-- harga manual memperbarui nilai pasar = unit x harga
insert into investment_prices (holding_id, price, as_of) select id, 1600, '2026-03-15' from h;
select pg_temp.ok((select market_value from investment_holdings) = 240000, 'harga 1.600 x 150 unit = 240.000');
-- harga lebih lama tidak menimpa nilai pasar terbaru
insert into investment_prices (holding_id, price, as_of) select id, 900, '2026-03-01' from h;
select pg_temp.ok((select market_value from investment_holdings) = 240000, 'harga tanggal lebih lama tidak menimpa nilai terbaru');

-- jual melebihi kepemilikan ditolak
do $$ begin
  begin
    insert into investment_trades (holding_id, trade_type, units, price, amount, occurred_at) select id, 'sell', 151, 1500, 226500, '2026-04-01' from h;
    raise exception 'GAGAL: jual melebihi unit seharusnya ditolak';
  exception when check_violation then raise notice 'OK   jual melebihi unit ditolak'; end;
end $$;

-- hapus pembelian pertama yang membuat penjualan berikutnya melebihi unit juga ditolak
do $$ begin
  begin
    delete from investment_trades where trade_type = 'buy' and occurred_at = '2026-02-01';
    delete from investment_trades where trade_type = 'buy' and occurred_at = '2026-01-01';
    raise exception 'GAGAL: menghapus semua pembelian padahal ada penjualan seharusnya ditolak';
  exception when check_violation then raise notice 'OK   hapus pembelian yang membuat jual melebihi unit ditolak'; end;
end $$;

-- jual habis: unit 0, nilai pasar 0, modal 0
select pg_temp.ok((select count(*) from investment_trades) = 4, 'sebelumnya: 4 transaksi masih ada (percobaan hapus dibatalkan)');
insert into investment_trades (holding_id, trade_type, units, price, amount, occurred_at) select id, 'sell', 150, 1600, 240000, '2026-05-01' from h;
select pg_temp.ok((select units from investment_holdings) = 0 and (select market_value from investment_holdings) = 0 and (select cost_basis from investment_holdings) = 0, 'jual habis: posisi 0');

-- harga pada aset tanpa unit ditolak
insert into investment_holdings (account_id, name) select inv, 'Manual' from ids;
do $$ begin
  begin
    insert into investment_prices (holding_id, price) select id, 10 from investment_holdings where name = 'Manual';
    raise exception 'GAGAL: harga tanpa unit seharusnya ditolak';
  exception when check_violation then raise notice 'OK   harga untuk aset tanpa unit ditolak'; end;
end $$;

-- aset manual (tanpa transaksi) tidak diubah oleh resync
update investment_holdings set market_value = 777 where name = 'Manual';
select pg_temp.ok((select market_value from investment_holdings where name = 'Manual') = 777, 'posisi manual tanpa transaksi tidak ditimpa');

-- sinkron + isolasi
select pg_temp.ok((select sync_seq from investment_trades limit 1) is not null, 'transaksi aset punya sync_seq');
select pg_temp.login('22222222-2222-2222-2222-222222222222');
select pg_temp.ok((select count(*) from investment_trades) = 0 and (select count(*) from investment_prices) = 0, 'pengguna lain tidak melihat transaksi/harga');
rollback;
