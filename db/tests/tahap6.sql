-- Tes Tahap 6: pembuatan pengingat.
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

insert into users (id, email, password_hash)
values ('11111111-1111-1111-1111-111111111111', 'a@test.local', 'x'),
       ('22222222-2222-2222-2222-222222222222', 'b@test.local', 'x');
select pg_temp.login('11111111-1111-1111-1111-111111111111');

insert into accounts (name, type, initial_balance) values ('BCA', 'bank', 5000000);
insert into categories (name, kind) values ('Makan', 'expense');
create temp table ids as select (select id from accounts where name = 'BCA') as bca, (select id from categories where name = 'Makan') as makan;

-- tagihan: jatuh tempo 2 hari lagi (diingatkan), 20 hari lagi (belum), terlambat 3 hari (diingatkan)
insert into bills (name, bill_type, amount, next_due_date, frequency, account_id, remind_days_before)
select 'Listrik', 'electricity', 450000, (now() at time zone 'Asia/Jakarta')::date + 2, 'monthly', bca, 3 from ids;
insert into bills (name, bill_type, amount, next_due_date, frequency, account_id, remind_days_before)
select 'Internet', 'internet', 300000, (now() at time zone 'Asia/Jakarta')::date + 20, 'monthly', bca, 3 from ids;
insert into bills (name, bill_type, amount, next_due_date, frequency, account_id, remind_days_before)
select 'Air', 'water', 100000, (now() at time zone 'Asia/Jakarta')::date - 3, 'monthly', bca, 3 from ids;
-- langganan manual jatuh tempo besok (diingatkan); langganan otomatis tidak diingatkan
insert into subscriptions (name, amount, period, next_payment_date, account_id, auto_record, remind_days_before)
select 'Netflix', 54000, 'monthly', (now() at time zone 'Asia/Jakarta')::date + 1, bca, false, 3 from ids;
insert into subscriptions (name, amount, period, next_payment_date, account_id, auto_record, remind_days_before)
select 'Spotify', 55000, 'monthly', (now() at time zone 'Asia/Jakarta')::date + 1, bca, true, 3 from ids;
-- utang jatuh tempo 2 hari lagi
select public.create_debt('payable', 'Budi', 500000, null, now(), (now() at time zone 'Asia/Jakarta')::date + 2, 'Pinjam');
-- anggaran 85% terpakai
insert into budgets (category_id, month, amount) select makan, date_trunc('month', (now() at time zone 'Asia/Jakarta')::date)::date, 1000000 from ids;
insert into transactions (account_id, category_id, kind, amount, occurred_at, source)
select bca, makan, 'expense', 850000, now(), 'manual' from ids;
-- target tabungan tenggat 10 hari lagi
insert into savings_goals (name, target_amount, target_date) values ('Liburan', 5000000, (now() at time zone 'Asia/Jakarta')::date + 10);

create temp table r1 as select public.generate_reminders() as n;
select pg_temp.ok((select n from r1) = 6, 'pertama: 6 pengingat (listrik, air, netflix, utang, anggaran, tabungan)');
select pg_temp.ok((select count(*) from reminders) = 6, 'ada 6 baris pengingat');
select pg_temp.ok(not exists (select 1 from reminders where title in ('Internet', 'Spotify')), 'internet (jauh) & langganan otomatis tidak diingatkan');
select pg_temp.ok((select message from reminders where title = 'Air') like 'Terlambat 3 hari%', 'tagihan terlambat dilabeli');
select pg_temp.ok((select message from reminders where title = 'Listrik') = 'Jatuh tempo 2 hari lagi · Rp450.000', 'format rupiah titik');
select pg_temp.ok((select message from reminders where type = 'budget') like 'Sudah terpakai 85%%', 'anggaran 85%');

-- idempoten
select pg_temp.ok(public.generate_reminders() = 0, 'panggilan ulang tidak menggandakan');

-- anggaran terlampaui = pengingat baru terpisah
insert into transactions (account_id, category_id, kind, amount, occurred_at, source)
select bca, makan, 'expense', 200000, now(), 'manual' from ids;
select pg_temp.ok(public.generate_reminders() = 1, 'anggaran terlampaui memicu pengingat baru');
select pg_temp.ok(public.generate_reminders() = 0, 'terlampaui tidak diulang');

-- preferensi: matikan tagihan, tambah tagihan baru -> tidak diingatkan
update profiles set notification_prefs = notification_prefs || '{"bills": false}';
insert into bills (name, bill_type, amount, next_due_date, frequency, account_id, remind_days_before)
select 'Telepon', 'phone', 90000, (now() at time zone 'Asia/Jakarta')::date + 1, 'monthly', bca, 3 from ids;
select pg_temp.ok(public.generate_reminders() = 0, 'preferensi tagihan nonaktif dihormati');

-- RLS: pengguna lain tidak melihat pengingat ini
select pg_temp.login('22222222-2222-2222-2222-222222222222');
select pg_temp.ok((select count(*) from reminders) = 0, 'RLS: pengingat user lain tidak terlihat');
select pg_temp.ok(public.generate_reminders() = 0, 'user lain tanpa data: tidak ada pengingat');

-- cron: semua pengguna sekaligus, hanya pemilik DB
reset role;
select pg_temp.ok(public.generate_all_reminders() >= 0, 'generate_all_reminders berjalan sebagai pemilik');
select pg_temp.login('22222222-2222-2222-2222-222222222222');
do $$ begin
  perform public.generate_all_reminders();
  raise exception 'GAGAL: app_user tidak boleh memanggil generate_all_reminders';
exception when insufficient_privilege then raise notice 'OK   app_user ditolak menjalankan fungsi cron';
end $$;

rollback;
\echo TES TAHAP 6 LULUS
