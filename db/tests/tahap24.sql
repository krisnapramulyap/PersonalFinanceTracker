-- Tes Tahap 24: investasi (rekening 'investment', posisi manual, kekayaan bersih pada nilai pasar, aturan kas).
\set ON_ERROR_STOP on
begin;
create or replace function pg_temp.ok(cond boolean, label text) returns void language plpgsql as $$
begin if not cond then raise exception 'GAGAL: %', label; end if; raise notice 'OK   %', label; end $$;
create or replace function pg_temp.login(uid uuid) returns void language plpgsql as $$
begin perform set_config('role', 'app_user', true); perform set_config('app.user_id', uid::text, true); end $$;
create or replace function pg_temp.nw() returns numeric language sql as $$ select (public.net_worth()->>'net_worth')::numeric $$;

insert into users (id, email, password_hash) values ('11111111-1111-1111-1111-111111111111', 'a@test.local', 'x'), ('22222222-2222-2222-2222-222222222222', 'b@test.local', 'x');
select pg_temp.login('11111111-1111-1111-1111-111111111111');
delete from accounts;
insert into accounts (name, type, initial_balance) values ('BCA', 'bank', 10000000), ('Bibit', 'investment', 0);
create temp table ids as select (select id from accounts where name='BCA') bca, (select id from accounts where name='Bibit') inv;

select pg_temp.ok(pg_temp.nw() = 10000000, 'awal: kekayaan bersih 10.000.000');

-- beli investasi 2.000.000 = transfer: bukan pengeluaran, kekayaan bersih tetap (investasi dihitung pada modal)
select public.create_transfer((select bca from ids), (select inv from ids), 2000000, 0, now(), 'beli reksa dana');
select pg_temp.ok(pg_temp.nw() = 10000000, 'beli investasi tidak mengubah kekayaan bersih');
select pg_temp.ok((select count(*) from transactions where kind = 'expense') = 0, 'beli investasi bukan pengeluaran');
select pg_temp.ok((public.net_worth()->'assets'->>'investments')::numeric = 2000000, 'tanpa posisi: investasi dihitung pada saldo (modal)');

-- posisi dengan nilai pasar naik: kekayaan bersih naik sebesar untung belum terealisasi, tanpa transaksi apa pun
insert into investment_holdings (account_id, name, asset_type, cost_basis, market_value) select inv, 'Reksa Dana Pasar Uang', 'mutual_fund', 2000000, 2150000 from ids;
select pg_temp.ok(pg_temp.nw() = 10150000, 'nilai pasar naik 150.000 menaikkan kekayaan bersih');
select pg_temp.ok((public.net_worth()->'investment'->>'unrealized')::numeric = 150000, 'untung belum terealisasi 150.000');
select pg_temp.ok((select count(*) from transactions where kind in ('income','expense')) = 0, 'untung belum terealisasi bukan pemasukan');
select pg_temp.ok((select balance from account_balances where name = 'Bibit') = 2000000, 'saldo rekening investasi tetap = modal (turunan transaksi)');

-- nilai turun, lalu jual sebagian lewat transfer kembali ke kas
update investment_holdings set market_value = 1900000;
select pg_temp.ok(pg_temp.nw() = 9900000, 'nilai pasar turun: kekayaan bersih turun');
select public.create_transfer((select inv from ids), (select bca from ids), 500000, 0, now(), 'jual sebagian');
select pg_temp.ok((select balance from account_balances where name = 'BCA') = 8500000, 'jual: kas bertambah lewat transfer');

-- posisi tidak boleh pada rekening non-investasi
do $$ begin
  begin
    insert into investment_holdings (account_id, name) select bca, 'x' from ids;
    raise exception 'GAGAL: posisi pada rekening bank seharusnya ditolak';
  exception when check_violation then raise notice 'OK   posisi pada rekening non-investasi ditolak'; end;
end $$;

-- posisi nonaktif tidak dihitung; rekening kembali ke saldo
update investment_holdings set is_active = false;
select pg_temp.ok((public.net_worth()->'assets'->>'investments')::numeric = 1500000, 'posisi nonaktif: kembali ke saldo modal');

-- sinkronisasi: baris punya sync_seq dan hapus menghasilkan tombstone
select pg_temp.ok((select sync_seq from investment_holdings limit 1) is not null, 'posisi punya sync_seq');
delete from investment_holdings;
select pg_temp.ok((select count(*) from sync_tombstones where table_name = 'investment_holdings') = 1, 'hapus posisi menghasilkan tombstone');

-- isolasi antar pengguna
insert into investment_holdings (account_id, name, market_value) select inv, 'Rahasia', 999 from ids;
select pg_temp.login('22222222-2222-2222-2222-222222222222');
select pg_temp.ok((select count(*) from investment_holdings) = 0, 'pengguna lain tidak melihat posisi');
select pg_temp.ok((public.net_worth()->'assets'->>'investments')::numeric = 0, 'pengguna lain: investasi 0');
rollback;
