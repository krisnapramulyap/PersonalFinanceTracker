-- Tes Tahap 37: kolom harga otomatis aset (kode eksternal, pembagi, sumber harga) dan perhitungan nilai pasar dari harga otomatis.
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
insert into accounts (name, type, initial_balance) values ('Bibit', 'investment', 0);
insert into investment_holdings (account_id, name, asset_type, units, cost_basis, market_value, external_symbol, price_divisor)
  select id, 'Emas', 'gold', 10, 20000000, 20000000, 'XAU', 31.1034768 from accounts where name = 'Bibit';
select pg_temp.ok((select external_symbol = 'XAU' and price_divisor = 31.1034768 and price_synced_at is null from investment_holdings), 'kode eksternal & pembagi tersimpan');
insert into investment_prices (holding_id, price, as_of, source) select id, 2220000, current_date, 'frankfurter' from investment_holdings;
select pg_temp.ok((select market_value = 22200000 and valued_at = current_date from investment_holdings), 'harga otomatis memperbarui nilai pasar = unit x harga');
select pg_temp.ok((select source = 'frankfurter' from investment_prices), 'sumber harga tercatat');
insert into investment_prices (holding_id, price, as_of) select id, 2300000, current_date - 1 from investment_holdings;
select pg_temp.ok((select source = 'manual' from investment_prices where as_of = current_date - 1), 'harga tanpa sumber eksplisit = manual');
select pg_temp.ok((select (public.net_worth()->'investment'->>'market_value')::numeric = 22200000), 'kekayaan bersih memakai nilai pasar harga terbaru');
select pg_temp.ok(pg_temp.raises($q$update investment_holdings set external_symbol = 'xau!'$q$, '%check%'), 'kode eksternal tidak valid ditolak');
select pg_temp.ok(pg_temp.raises($q$update investment_holdings set price_divisor = 0$q$, '%check%'), 'pembagi harus positif');
select pg_temp.ok(pg_temp.raises($q$insert into investment_prices (holding_id, price, as_of, source) select id, 1, current_date - 1, 'x' from investment_holdings$q$, '%check%'), 'sumber harga tidak dikenal ditolak');
rollback;
\echo TES TAHAP 37 LULUS
