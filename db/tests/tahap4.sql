-- Tes Tahap 4: anggaran & target tabungan.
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
create or replace function pg_temp.fails(sql text, label text) returns void language plpgsql as $$
begin
  execute sql;
  raise exception 'GAGAL: %', label;
exception when others then
  if sqlerrm like 'GAGAL%' then raise; end if;
  raise notice 'OK   %', label;
end $$;

insert into users (id, email, password_hash)
values ('11111111-1111-1111-1111-111111111111', 'a@test.local', 'x'),
       ('22222222-2222-2222-2222-222222222222', 'b@test.local', 'x');
select pg_temp.login('11111111-1111-1111-1111-111111111111');

insert into accounts (name, type, initial_balance) values ('BCA', 'bank', 1000000), ('DANA', 'ewallet', 0);
create temp table ids as select (select id from accounts where name = 'BCA') as bca, (select id from accounts where name = 'DANA') as dana,
  (select id from categories where name = 'Makanan & Minuman') as food, (select id from categories where name = 'Gaji') as salary;
grant select on ids to app_user;

-- transaksi Maret 2025 (zona WIB)
insert into transactions (account_id, category_id, kind, amount, occurred_at)
values ((select bca from ids), (select food from ids), 'expense', 300000, '2025-03-10 12:00+07'),
       ((select bca from ids), (select food from ids), 'expense', 100000, '2025-03-31 23:30+07'),   -- masih Maret WIB
       ((select bca from ids), (select food from ids), 'expense', 999000, '2025-04-01 00:30+07'),   -- April
       ((select bca from ids), (select salary from ids), 'income', 5000000, '2025-03-01 09:00+07');
select public.create_transfer((select bca from ids), (select dana from ids), 200000, 0, '2025-03-12 10:00+07');

insert into budgets (category_id, month, amount) values ((select food from ids), '2025-03-01', 500000);

select pg_temp.ok((public.budget_progress('2025-03-15', 'Asia/Jakarta')->>'total_spent')::numeric = 400000, 'pengeluaran anggaran dihitung per bulan (zona WIB, April tak ikut)');
select pg_temp.ok((public.budget_progress('2025-03-01')->'budgets'->0->>'amount')::numeric = 500000, 'anggaran kategori tampil');
select pg_temp.ok((public.budget_progress('2025-03-01')->>'unbudgeted_spent')::numeric = 0, 'transfer & pemasukan tidak dianggap pengeluaran');
select pg_temp.ok((public.budget_progress('2025-04-01')->>'total_budget')::numeric = 0, 'bulan tanpa anggaran kosong');
select pg_temp.ok((public.budget_progress('2025-04-01')->>'unbudgeted_spent')::numeric = 999000, 'pengeluaran tanpa anggaran terlaporkan terpisah');

select pg_temp.fails($$insert into budgets (category_id, month, amount) values ((select salary from ids), '2025-03-01', 1000)$$, 'anggaran untuk kategori pemasukan ditolak');
select pg_temp.fails($$insert into budgets (category_id, month, amount) values ((select food from ids), '2025-03-01', 1000)$$, 'anggaran ganda bulan+kategori ditolak');
select pg_temp.fails($$insert into budgets (category_id, month, amount) values ((select food from ids), '2025-05-15', 1000)$$, 'bulan anggaran harus tanggal 1');

select pg_temp.ok(public.copy_budgets('2025-03-01', '2025-04-01') = 1, 'salin anggaran ke bulan berikutnya');
select pg_temp.ok(public.copy_budgets('2025-03-01', '2025-04-01') = 0, 'salin ulang tidak menimpa/menggandakan');
select pg_temp.ok((public.budget_progress('2025-04-01')->>'total_spent')::numeric = 999000, 'April: 999.000 dari anggaran 500.000 (melebihi)');

-- ------------------------------------------------------------ tabungan
create temp table g as
  with ins as (insert into savings_goals (name, target_amount, account_id, target_date)
               values ('Dana Darurat', 5000000, (select bca from ids), '2026-01-01') returning id)
  select id from ins;
grant select on g to app_user;

select pg_temp.ok((select sum(balance) from account_balances) = 1000000 + 5000000 - 400000 - 999000, 'sanity: saldo sebelum menabung');
create temp table before_total as select sum(balance) as t from account_balances;

select public.savings_move((select id from g), 'deposit', 1000000, now(), null, 'cccccccc-0000-0000-0000-000000000001');
select public.savings_move((select id from g), 'deposit', 1000000, now(), null, 'cccccccc-0000-0000-0000-000000000001');
select pg_temp.ok((select saved_amount from savings_goal_progress where id = (select id from g)) = 1000000, 'setoran ber-client_ref sama tidak ganda');
select pg_temp.ok((select sum(balance) from account_balances) = (select t from before_total), 'setoran tabungan TIDAK mengubah total saldo (hanya alokasi)');
select pg_temp.ok((select coalesce(sum(amount), 0) from transactions where kind = 'expense') = 1399000, 'setoran tabungan bukan pengeluaran');
select pg_temp.ok((select progress_pct from savings_goal_progress where id = (select id from g)) = 20.0, 'progres 20%');

select pg_temp.fails($$select public.savings_move((select id from g), 'withdraw', 1000001)$$, 'penarikan melebihi dana terkumpul ditolak');
select pg_temp.fails($$select public.savings_move((select id from g), 'deposit', 99999999)$$, 'alokasi melebihi saldo rekening ditolak');
select pg_temp.fails($$select public.savings_move((select id from g), 'deposit', 0)$$, 'nominal 0 ditolak');

select public.savings_move((select id from g), 'withdraw', 400000);
select pg_temp.ok((select saved_amount from savings_goal_progress where id = (select id from g)) = 600000, 'penarikan mengurangi dana terkumpul');

update savings_goals set is_archived = true where id = (select id from g);
select pg_temp.fails($$select public.savings_move((select id from g), 'deposit', 1000)$$, 'target terarsip tidak menerima setoran');

-- ------------------------------------------------------------ RLS
select pg_temp.login('22222222-2222-2222-2222-222222222222');
select pg_temp.ok((select count(*) from budgets) = 0 and (select count(*) from savings_goals) = 0 and (select count(*) from savings_movements) = 0, 'RLS: anggaran & tabungan user lain tidak terlihat');
select pg_temp.fails($$select public.savings_move((select id from g), 'deposit', 1000)$$, 'RLS: tidak bisa menabung ke target user lain');
select pg_temp.ok((public.budget_progress('2025-03-01')->>'total_budget')::numeric = 0, 'RLS: progres anggaran user lain kosong');

rollback;
\echo 'TES TAHAP 4 LULUS'
