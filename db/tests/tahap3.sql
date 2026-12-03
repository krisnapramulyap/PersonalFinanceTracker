-- Tes Tahap 3: rekening, transfer, utang/piutang, tagihan/cicilan, langganan.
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

insert into accounts (name, type, initial_balance) values ('BCA', 'bank', 1000000), ('DANA', 'ewallet', 0);
create temp table ids as select (select id from accounts where name = 'BCA') as bca, (select id from accounts where name = 'DANA') as dana;
grant select on ids to app_user;

-- ---------------------------------------------------------------- rekening & transfer
select public.create_transfer((select bca from ids), (select dana from ids), 200000, 2500);
select pg_temp.ok((select balance from account_balances where name = 'BCA') = 797500, 'transfer + biaya admin mengurangi rekening asal');
select pg_temp.ok((select balance from account_balances where name = 'DANA') = 200000, 'transfer menambah rekening tujuan penuh');
select pg_temp.ok((select coalesce(sum(amount), 0) from transactions where kind = 'expense') = 2500, 'hanya biaya admin yang jadi pengeluaran');
select pg_temp.ok((select coalesce(sum(amount), 0) from transactions where kind = 'income') = 0, 'transfer bukan pemasukan');

do $$ begin
  delete from accounts where name = 'BCA';
  raise exception 'GAGAL: rekening ber-transaksi bisa dihapus';
exception when foreign_key_violation then raise notice 'OK   rekening yang punya transaksi tidak bisa dihapus';
end $$;

-- ---------------------------------------------------------------- utang & piutang
select public.create_debt('payable', 'Budi', 500000, null, now(), current_date + 7, 'Pinjam tanpa kas');
select pg_temp.ok((select balance from account_balances where name = 'BCA') = 797500, 'utang tanpa rekening tidak menggerakkan kas');

create temp table d as select public.create_debt('receivable', 'Andi', 300000, (select bca from ids)) as id;
grant select on d to app_user;
select pg_temp.ok((select balance from account_balances where name = 'BCA') = 497500, 'piutang dengan rekening mengurangi kas');
select pg_temp.ok((select coalesce(sum(amount), 0) from transactions where kind = 'expense') = 2500, 'piutang bukan pengeluaran');

select public.pay_debt((select id from d), 100000, (select bca from ids));
select pg_temp.ok((select remaining_amount from debt_balances where id = (select id from d)) = 200000, 'pembayaran sebagian mengurangi sisa');
select pg_temp.ok((select status from debts where id = (select id from d)) = 'partial', 'status partial');
select pg_temp.ok((select balance from account_balances where name = 'BCA') = 597500, 'pelunasan piutang menambah kas');
select pg_temp.ok((select coalesce(sum(amount), 0) from transactions where kind = 'income') = 0, 'pelunasan piutang bukan pemasukan');

do $$ begin
  perform public.pay_debt((select id from d), 999999999, (select bca from ids));
  raise exception 'GAGAL: pembayaran melebihi sisa diterima';
exception when raise_exception then
  if sqlerrm like 'GAGAL%' then raise; end if;
  raise notice 'OK   pembayaran melebihi sisa ditolak';
end $$;

select public.pay_debt((select id from d), 200000, (select bca from ids));
select pg_temp.ok((select status from debts where id = (select id from d)) = 'paid', 'lunas penuh -> paid');

delete from debt_payments where amount = 200000;
select pg_temp.ok((select status from debts where id = (select id from d)) = 'partial', 'hapus pembayaran -> status kembali partial');
select pg_temp.ok((select balance from account_balances where name = 'BCA') = 597500, 'hapus pembayaran mengembalikan kas');

delete from debts where id = (select id from d);
select pg_temp.ok((select balance from account_balances where name = 'BCA') = 797500, 'hapus piutang mengembalikan kas awal');

-- ---------------------------------------------------------------- jadwal berulang
select pg_temp.ok(public.next_occurrence('2025-01-31', 'monthly', 31) = '2025-02-28', 'bulanan 31 Jan -> 28 Feb');
select pg_temp.ok(public.next_occurrence('2025-02-28', 'monthly', 31) = '2025-03-31', 'jangkar 31 kembali di Maret');
select pg_temp.ok(public.next_occurrence('2024-01-31', 'monthly', 31) = '2024-02-29', 'tahun kabisat 29 Feb');
select pg_temp.ok(public.next_occurrence('2024-02-29', 'yearly', 29) = '2025-02-28', 'tahunan 29 Feb -> 28 Feb');
select pg_temp.ok(public.next_occurrence('2025-12-15', 'monthly', 15) = '2026-01-15', 'pergantian tahun');
select pg_temp.ok(public.next_occurrence('2025-03-01', 'weekly', null) = '2025-03-08', 'mingguan +7 hari');
select pg_temp.ok(public.next_occurrence('2025-03-01', 'once', null) is null, 'sekali tidak berulang');

-- ---------------------------------------------------------------- tagihan & cicilan
create temp table b as
  with ins as (
    insert into bills (name, bill_type, amount, next_due_date, frequency, account_id, total_installments, category_id)
    select 'Cicilan Motor', 'vehicle_loan', 800000, '2025-01-31', 'monthly', (select bca from ids), 2,
           (select id from categories where kind = 'expense' and name = 'Tagihan' limit 1)
    returning id)
  select id from ins;
grant select on b to app_user;
select pg_temp.ok((select count(*) from transactions where bill_id = (select id from b)) = 0, 'tagihan belum dibayar bukan pengeluaran');

select public.pay_bill((select id from b), null, null, now(), 'bbbbbbbb-0000-0000-0000-000000000001');
select pg_temp.ok((select count(*) from transactions where bill_id = (select id from b) and kind = 'expense' and amount = 800000) = 1, 'bayar tagihan -> pengeluaran');
select pg_temp.ok((select next_due_date from bills where id = (select id from b)) = '2025-02-28', 'jatuh tempo maju ke bulan berikutnya');
select pg_temp.ok((select paid_installments from bills where id = (select id from b)) = 1, 'cicilan terbayar +1');

select public.pay_bill((select id from b), null, null, now(), 'bbbbbbbb-0000-0000-0000-000000000001');
select pg_temp.ok((select count(*) from transactions where bill_id = (select id from b)) = 1, 'bayar ulang dengan client_ref sama tidak duplikat');

select public.pay_bill((select id from b));
select pg_temp.ok((select is_active from bills where id = (select id from b)) = false, 'cicilan terakhir -> tagihan selesai');
do $$ begin
  perform public.pay_bill((select id from b));
  raise exception 'GAGAL: tagihan selesai masih bisa dibayar';
exception when raise_exception then
  if sqlerrm like 'GAGAL%' then raise; end if;
  raise notice 'OK   tagihan selesai tidak bisa dibayar lagi';
end $$;
select pg_temp.ok((select balance from account_balances where name = 'BCA') = 797500 - 1600000, 'saldo berkurang sesuai 2 cicilan');

-- batalkan pembayaran: hanya yang terakhir, jadwal & cicilan dikembalikan
do $$ begin
  perform public.delete_transaction((select id from transactions where bill_id = (select id from b) order by period_date limit 1));
  raise exception 'GAGAL: membatalkan pembayaran lama diterima';
exception when raise_exception then
  if sqlerrm like 'GAGAL%' then raise; end if;
  raise notice 'OK   hanya pembayaran tagihan terakhir yang bisa dibatalkan';
end $$;
select public.delete_transaction((select id from transactions where bill_id = (select id from b) order by period_date desc limit 1));
select pg_temp.ok((select is_active and paid_installments = 1 and next_due_date = '2025-02-28' from bills where id = (select id from b)),
                  'batalkan pembayaran terakhir -> aktif lagi, jadwal & cicilan kembali');
select pg_temp.ok((select balance from account_balances where name = 'BCA') = 797500 - 800000, 'saldo kembali setelah pembatalan');
select public.pay_bill((select id from b));
select pg_temp.ok((select is_active from bills where id = (select id from b)) = false, 'bayar ulang cicilan terakhir -> selesai lagi');

-- ---------------------------------------------------------------- langganan
create temp table s as
  with ins as (
    insert into subscriptions (name, amount, period, next_payment_date, account_id, auto_record)
    values ('Netflix', 54000, 'monthly', date '2025-01-10', (select dana from ids), true)
    returning id)
  select id from ins;
insert into subscriptions (name, amount, period, next_payment_date, account_id, auto_record)
values ('Manual', 10000, 'monthly', date '2025-01-10', (select dana from ids), false);
grant select on s to app_user;

select pg_temp.ok(public.process_due_subscriptions(date '2025-03-15') = 3, 'auto-catat 3 periode (Jan, Feb, Mar)');
select pg_temp.ok((select count(*) from transactions where subscription_id = (select id from s)) = 3, '3 transaksi langganan tercatat');
select pg_temp.ok((select next_payment_date from subscriptions where id = (select id from s)) = '2025-04-10', 'jadwal berikutnya April');
select pg_temp.ok(public.process_due_subscriptions(date '2025-03-15') = 0, 'diproses ulang tidak menggandakan');
select pg_temp.ok((select count(*) from transactions where description like '%Manual%') = 0, 'langganan tanpa auto_record tidak dicatat otomatis');

select public.pay_subscription((select id from subscriptions where name = 'Manual'));
select pg_temp.ok((select count(*) from transactions where description like '%Manual%') = 1, 'bayar langganan manual -> pengeluaran');

select pg_temp.ok((select next_payment_date from subscriptions where name = 'Manual') = '2025-02-10', 'langganan manual maju satu periode');
select public.delete_transaction((select id from transactions where description like '%Manual%'));
select pg_temp.ok((select next_payment_date from subscriptions where name = 'Manual') = '2025-01-10', 'batalkan bayar langganan -> jadwal kembali');
select public.pay_subscription((select id from subscriptions where name = 'Manual'));

do $$ begin
  insert into transactions (account_id, kind, amount, subscription_id, period_date)
  values ((select dana from ids), 'expense', 1, (select id from s), date '2025-01-10');
  raise exception 'GAGAL: periode langganan ganda diterima';
exception when unique_violation then raise notice 'OK   periode langganan yang sama tidak bisa ganda';
end $$;

-- ---------------------------------------------------------------- cron lintas user & isolasi
reset role;
select set_config('app.user_id', '', true);
insert into subscriptions (user_id, name, amount, period, next_payment_date, account_id, auto_record)
select '11111111-1111-1111-1111-111111111111', 'Spotify', 30000, 'monthly', date '2025-03-01', (select dana from ids), true;
select pg_temp.ok(public.process_all_due_subscriptions(date '2025-03-20') >= 1, 'cron memproses langganan jatuh tempo');
select pg_temp.ok((select count(*) from transactions where description like '%Spotify%') = 1, 'cron mencatat tepat sekali');
select pg_temp.ok(public.process_all_due_subscriptions(date '2025-03-20') = 0, 'cron idempoten');

select pg_temp.login('11111111-1111-1111-1111-111111111111');
do $$ begin
  perform public.process_all_due_subscriptions(current_date);
  raise exception 'GAGAL: app_user boleh menjalankan fungsi cron';
exception when insufficient_privilege then raise notice 'OK   fungsi cron tidak bisa dipanggil app_user';
end $$;

select pg_temp.login('22222222-2222-2222-2222-222222222222');
select pg_temp.ok((select count(*) from bills) = 0 and (select count(*) from subscriptions) = 0 and (select count(*) from debts) = 0,
                  'RLS: tagihan/langganan/utang user lain tidak terlihat');
do $$ begin
  perform public.pay_bill((select id from b));
  raise exception 'GAGAL: membayar tagihan user lain';
exception when raise_exception then
  if sqlerrm like 'GAGAL%' then raise; end if;
  raise notice 'OK   RLS: tidak bisa membayar tagihan user lain';
end $$;

rollback;
\echo 'TES TAHAP 3 LULUS'
