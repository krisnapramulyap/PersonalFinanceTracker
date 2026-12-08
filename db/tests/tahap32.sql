-- Tes Tahap 32: performa dasar dengan data besar (50.000 transaksi) — ringkasan, daftar, anggaran, kekayaan bersih harus tetap cepat.
\set ON_ERROR_STOP on
begin;
create or replace function pg_temp.ok(cond boolean, label text) returns void language plpgsql as $$
begin if not cond then raise exception 'GAGAL: %', label; end if; raise notice 'OK   %', label; end $$;
create or replace function pg_temp.login(uid uuid) returns void language plpgsql as $$
begin perform set_config('role', 'app_user', true); perform set_config('app.user_id', uid::text, true); end $$;
create or replace function pg_temp.timed(q text) returns numeric language plpgsql as $$
declare t0 timestamptz := clock_timestamp();
begin execute q; return extract(epoch from clock_timestamp() - t0); end $$;

insert into users (id, email, password_hash) values ('11111111-1111-1111-1111-111111111111', 'a@test.local', 'x');
select pg_temp.login('11111111-1111-1111-1111-111111111111');
delete from accounts;
insert into accounts (name, type, initial_balance) values ('BCA', 'bank', 1000000), ('Dompet', 'cash', 0);
create temp table ids as select (select id from accounts where name='BCA') bca, (select id from categories where kind='expense' order by name limit 1) cat;
insert into transactions (account_id, category_id, kind, amount, occurred_at, description)
  select bca, cat, 'expense', 1000 + (g % 500), now() - (g || ' minutes')::interval * 7, 'Belanja ' || g from ids, generate_series(1, 50000) g;
analyze transactions;

select pg_temp.ok((select count(*) from transactions) = 50000, '50.000 transaksi tersimpan');
select pg_temp.ok(pg_temp.timed($q$select public.dashboard_summary(date_trunc('month', now()), date_trunc('month', now()) + interval '1 month')$q$) < 2, 'dashboard_summary < 2 detik');
select pg_temp.ok(pg_temp.timed($q$select public.dashboard_summary(now() - interval '1 year', now() + interval '1 day')$q$) < 3, 'dashboard_summary setahun < 3 detik');
select pg_temp.ok(pg_temp.timed($q$select * from transactions order by occurred_at desc limit 50$q$) < 0.5, 'daftar transaksi terbaru (50 baris) < 0,5 detik');
select pg_temp.ok(pg_temp.timed($q$select * from account_balances$q$) < 2, 'saldo semua rekening < 2 detik');
select pg_temp.ok(pg_temp.timed($q$select public.net_worth()$q$) < 2, 'kekayaan bersih < 2 detik');
select pg_temp.ok(pg_temp.timed($q$select public.budget_progress(date_trunc('month', now())::date)$q$) < 2, 'kemajuan anggaran < 2 detik');
rollback;
