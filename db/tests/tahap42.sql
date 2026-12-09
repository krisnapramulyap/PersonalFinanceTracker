-- Tes Tahap 42: multi-mata uang tahap 1 (tabel samping account_currency / transaction_fx, saldo asli, kurs bawaan, RLS).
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
create or replace function pg_temp.raises(stmt text, pat text) returns boolean language plpgsql as $$
begin execute stmt; return false;
exception when others then return sqlerrm like pat; end $$;
insert into users (id, email, password_hash) values
  ('11111111-1111-1111-1111-111111111111', 'a@test.local', 'x'),
  ('22222222-2222-2222-2222-222222222222', 'b@test.local', 'x');
select pg_temp.login('11111111-1111-1111-1111-111111111111');
-- rekening USD: saldo awal 100 USD @16.000 = Rp1.600.000 (nilai dasar disimpan di initial_balance)
insert into accounts (name, type, initial_balance) values ('Wise USD', 'bank', 1600000), ('BCA', 'bank', 0);
insert into account_currency (account_id, currency, initial_native, initial_rate)
  values ((select id from accounts where name = 'Wise USD'), 'USD', 100, 16000);
select pg_temp.ok(pg_temp.raises($$insert into account_currency (account_id, currency) values ((select id from accounts where name = 'BCA'), 'IDR')$$, '%check%'), 'IDR bukan mata uang asing (mata uang dasar)');
-- pengeluaran 12,50 USD @16.500 = Rp206.250 (dasar), kurs dikirim eksplisit
select set_config('app.fx_rates', '{}', true);
insert into transactions (account_id, category_id, kind, amount, occurred_at, description)
  values ((select id from accounts where name = 'Wise USD'), (select id from categories where kind = 'expense' limit 1), 'expense', 206250, now(), 'Langganan');
select pg_temp.ok((select count(*) = 1 from transaction_fx), 'transaksi di rekening asing otomatis punya baris kurs');
-- tanpa petunjuk: kurs terakhir (di sini kurs awal 16000) -> 206250/16000 = 12.89
select pg_temp.ok((select original_amount = 12.89 and fx_rate = 16000 and currency = 'USD' from transaction_fx), 'kurs bawaan = kurs awal rekening; nilai asli dihitung dari nilai dasar');
-- koreksi ke nilai asli persis (seperti yang dilakukan API)
update transaction_fx set original_amount = 12.50, fx_rate = 16500;
select pg_temp.ok((select balance_native = 87.50 from account_native_balances), 'saldo asli = 100 - 12,50 USD');
select pg_temp.ok((select balance = 1393750 from account_balances where name = 'Wise USD'), 'saldo dasar (IDR) tetap dari transaksi: 1.600.000 - 206.250');
-- ubah nominal dasar -> nilai asli mengikuti kurs beku
update transactions set amount = 165000;
select pg_temp.ok((select original_amount = 10.00 from transaction_fx), 'ubah nominal dasar memperbarui nilai asli sesuai kurs beku');
-- petunjuk kurs sesi dipakai transaksi baru
select set_config('app.fx_rates', json_build_object((select id from accounts where name = 'Wise USD'), 17000)::text, true);
insert into transactions (account_id, category_id, kind, amount, occurred_at, description)
  values ((select id from accounts where name = 'Wise USD'), (select id from categories where kind = 'expense' limit 1), 'expense', 170000, now(), 'Makan');
select pg_temp.ok((select fx_rate = 17000 and original_amount = 10 from transaction_fx f join transactions t on t.id = f.transaction_id where t.description = 'Makan'), 'petunjuk kurs sesi dipakai');
-- rekening dasar tidak punya baris kurs
insert into transactions (account_id, category_id, kind, amount, occurred_at, description)
  values ((select id from accounts where name = 'BCA'), (select id from categories where kind = 'expense' limit 1), 'expense', 5000, now(), 'Parkir');
select pg_temp.ok((select count(*) = 0 from transaction_fx f join transactions t on t.id = f.transaction_id where t.description = 'Parkir'), 'rekening mata uang dasar tidak punya baris kurs');
-- RLS: pengguna lain tidak melihat
select pg_temp.login('22222222-2222-2222-2222-222222222222');
select pg_temp.ok((select count(*) = 0 from account_currency) and (select count(*) = 0 from transaction_fx) and (select count(*) = 0 from account_native_balances), 'data kurs tidak terlihat oleh pengguna lain');
rollback;
\echo TES TAHAP 42 LULUS
