-- Tes Tahap 40: sumber harga saham BEI (idx) dan emas per merek (emas) pada riwayat harga.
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

insert into users (id, email, password_hash) values ('11111111-1111-1111-1111-111111111111', 'a@test.local', 'x');
select pg_temp.login('11111111-1111-1111-1111-111111111111');
insert into accounts (name, type, initial_balance) values ('RDN', 'investment', 0);
insert into investment_holdings (account_id, name, asset_type, symbol, units, cost_basis, market_value, external_symbol)
  select id, 'BBCA', 'stock', 'BBCA', 500, 2500000, 2500000, 'IDXBBCA' from accounts where name = 'RDN';
insert into investment_prices (holding_id, price, as_of, source) select id, 6225, current_date, 'idx' from investment_holdings;
select pg_temp.ok((select source = 'idx' from investment_prices), 'sumber harga idx diterima');
select pg_temp.ok((select market_value = 3112500 from investment_holdings), 'nilai pasar = 500 lembar x 6.225');
update investment_prices set source = 'emas';
select pg_temp.ok((select source = 'emas' from investment_prices), 'sumber harga emas diterima');
select pg_temp.ok(pg_temp.raises($q$update investment_prices set source = 'lain'$q$, '%check%'), 'sumber tak dikenal tetap ditolak');
rollback;
\echo TES TAHAP 40 LULUS
