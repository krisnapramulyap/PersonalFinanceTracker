-- Tes Tahap 15: ringkasan harian (opt-in, hanya income/expense, setelah pukul 19, tanpa duplikat).
\set ON_ERROR_STOP on
begin;

create or replace function pg_temp.ok(cond boolean, label text) returns void language plpgsql as $$
begin
  if not cond then raise exception 'GAGAL: %', label; end if;
  raise notice 'OK   %', label;
end $$;
create or replace function pg_temp.login(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'app_user', true);
  perform set_config('app.user_id', uid::text, true);
end $$;

insert into users (id, email, password_hash) values ('11111111-1111-1111-1111-111111111111', 'a@test.local', 'x');
select pg_temp.login('11111111-1111-1111-1111-111111111111');

insert into accounts (name, type, initial_balance) values ('BCA', 'bank', 5000000), ('Tunai', 'cash', 0);
insert into categories (name, kind) values ('Makan Tes', 'expense'), ('Gaji Tes', 'income');
create temp table ids as select (select id from accounts where name = 'BCA') as bca, (select id from accounts where name = 'Tunai') as tunai,
  (select id from categories where name = 'Makan Tes') as makan, (select id from categories where name = 'Gaji Tes') as gaji;

-- belum opt-in: tidak ada ringkasan
select pg_temp.ok(public.generate_daily_summary(null, 20) = 0, 'tanpa opt-in: tidak membuat ringkasan');

update profiles set notification_prefs = coalesce(notification_prefs, '{}'::jsonb) || '{"daily_summary": true}'::jsonb where id = '11111111-1111-1111-1111-111111111111';
select pg_temp.ok(public.generate_daily_summary(null, 20) = 0, 'opt-in tapi belum ada transaksi hari ini: tidak membuat ringkasan');

insert into transactions (account_id, category_id, kind, amount, occurred_at, description)
select bca, makan, 'expense', 15000, now(), 'makan' from ids;
insert into transactions (account_id, category_id, kind, amount, occurred_at, description)
select bca, makan, 'expense', 35000, now(), 'kopi' from ids;
insert into transactions (account_id, category_id, kind, amount, occurred_at, description)
select bca, gaji, 'income', 100000, now(), 'bonus' from ids;
-- transfer BUKAN pemasukan/pengeluaran
select public.create_transfer((select bca from ids), (select tunai from ids), 200000, 0, now(), 'tarik');

select pg_temp.ok(public.generate_daily_summary(null, 18) = 0, 'sebelum pukul 19: belum dikirim');
select pg_temp.ok(public.generate_daily_summary(null, 20) = 1, 'pukul 19+: membuat 1 ringkasan');
select pg_temp.ok((select message from reminders where type = 'daily_summary') like 'Keluar Rp50.000 · Masuk Rp100.000 (3 transaksi)',
  'isi benar: keluar 50.000, masuk 100.000, 3 transaksi (transfer tidak dihitung): ' || (select message from reminders where type = 'daily_summary'));
select pg_temp.ok(public.generate_daily_summary(null, 21) = 0, 'tidak duplikat di hari yang sama');
select pg_temp.ok((select count(*) from reminders where type = 'daily_summary') = 1, 'tetap satu baris');

-- bahasa Inggris
delete from reminders where type = 'daily_summary';
update profiles set language = 'en' where id = '11111111-1111-1111-1111-111111111111';
select public.generate_daily_summary(null, 20);
select pg_temp.ok((select message from reminders where type = 'daily_summary') = 'Spent Rp50,000 · Income Rp100,000 (3 transaction(s))', 'bahasa Inggris');

rollback;
