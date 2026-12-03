-- Tes Tahap 11: jadwal alokasi otomatis Pocket.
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
create or replace function pg_temp.pb(p uuid) returns numeric language sql as $$ select balance from pocket_balances where id = p $$;
create or replace function pg_temp.un(a uuid) returns numeric language sql as $$ select unallocated from account_allocations where account_id = a $$;

insert into users (id, email, password_hash) values
  ('c1111111-1111-1111-1111-111111111111', 'sj1@test.local', 'x'),
  ('c2222222-2222-2222-2222-222222222222', 'sj2@test.local', 'x');
select pg_temp.login('c1111111-1111-1111-1111-111111111111');
insert into accounts (id, name, type, initial_balance) values ('c1000000-0000-0000-0000-000000000001', 'BCA', 'bank', 1000000);
select public.create_pocket('c1000000-0000-0000-0000-000000000001', 'Darurat', 'wallet', '#059669', null, 0) as p1 \gset
select public.create_pocket('c1000000-0000-0000-0000-000000000001', 'Liburan', 'wallet', '#0ea5e9', null, 0) as p2 \gset

insert into pocket_schedules (pocket_id, amount, period, next_run_date) values (:'p1', 600000, 'monthly', '2026-01-31');
insert into pocket_schedules (pocket_id, amount, period, next_run_date) values (:'p2', 600000, 'monthly', '2026-01-31');
select pg_temp.ok((select anchor_day from pocket_schedules where pocket_id = :'p1') = 31, 'anchor_day bulanan diambil dari tanggal mulai');

-- belum jatuh tempo: tidak ada yang berjalan
select pg_temp.ok(public.run_pocket_schedules('2026-01-30') = 0 and pg_temp.pb(:'p1') = 0, 'belum jatuh tempo: tidak ada alokasi');
-- jatuh tempo: Pocket pertama dapat, kedua menunggu (saldo utama tidak cukup)
select pg_temp.ok(public.run_pocket_schedules('2026-01-31') = 1, 'hanya satu jadwal yang cukup dananya');
select pg_temp.ok(pg_temp.pb(:'p1') = 600000 and pg_temp.pb(:'p2') = 0, 'prioritas sesuai urutan dibuat');
select pg_temp.ok((select last_status from pocket_schedules where pocket_id = :'p2') = 'waiting'
  and (select next_run_date from pocket_schedules where pocket_id = :'p2') = '2026-01-31', 'on_short=wait: tidak maju, coba lagi nanti');
select pg_temp.ok((select next_run_date from pocket_schedules where pocket_id = :'p1') = '2026-02-28', 'tanggal 31 dijepit ke akhir Februari');
select pg_temp.ok((select balance from account_balances where id = 'c1000000-0000-0000-0000-000000000001') = 1000000, 'saldo rekening tidak berubah, tidak ada transaksi');
select pg_temp.ok((select count(*) from transactions) = 0, 'tidak membuat transaksi');
-- ada dana lagi: yang menunggu jalan di hari berikutnya
insert into transactions (account_id, category_id, kind, amount, occurred_at)
  values ('c1000000-0000-0000-0000-000000000001', (select id from categories where kind = 'income' limit 1), 'income', 500000, now());
select pg_temp.ok(public.run_pocket_schedules('2026-02-01') = 1 and pg_temp.pb(:'p2') = 600000, 'dana tersedia: jadwal yang menunggu berjalan');
select pg_temp.ok((select next_run_date from pocket_schedules where pocket_id = :'p2') = '2026-02-28' and pg_temp.un('c1000000-0000-0000-0000-000000000001') = 300000, 'jadwal maju setelah berhasil; sisa belum dialokasikan 300rb');
-- tercatat di riwayat alokasi
select pg_temp.ok((select count(*) from pocket_movements where description = 'auto:schedule' and movement_type = 'allocate') = 2, 'tercatat di riwayat alokasi');

-- on_short=skip: periode dilewati
insert into pocket_schedules (pocket_id, amount, period, next_run_date, on_short) values (:'p1', 99999999, 'weekly', '2026-03-01', 'wait');
select pg_temp.ok(public.run_pocket_schedules('2026-03-10') = 0, 'jadwal tak cukup dana tidak mengalokasikan');
select pg_temp.ok((select last_status from pocket_schedules where amount = 99999999) = 'waiting', 'wait: status menunggu');
update pocket_schedules set on_short = 'skip' where amount = 99999999;
select public.run_pocket_schedules('2026-03-10') as rr \gset
select :rr as ran, (select last_status from pocket_schedules where amount = 99999999) st, (select next_run_date from pocket_schedules where amount = 99999999) nx;
select pg_temp.ok(:rr = 0
  and (select last_status from pocket_schedules where amount = 99999999) = 'skipped'
  and (select next_run_date from pocket_schedules where amount = 99999999) = '2026-03-15', 'skip: maju ke periode berikutnya tanpa menumpuk');

-- RLS: user lain tidak melihat jadwal
select pg_temp.login('c2222222-2222-2222-2222-222222222222');
select pg_temp.ok((select count(*) from pocket_schedules) = 0, 'RLS: jadwal user lain tidak terlihat');
rollback;
\echo TES TAHAP 11 LULUS
