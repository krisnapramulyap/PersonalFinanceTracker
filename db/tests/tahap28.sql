-- Tes Tahap 28: refund — pemasukan kas ditautkan ke pengeluaran asal; laporan/anggaran netto; bukan pemasukan; batas total refund.
\set ON_ERROR_STOP on
begin;
create or replace function pg_temp.ok(cond boolean, label text) returns void language plpgsql as $$
begin if not cond then raise exception 'GAGAL: %', label; end if; raise notice 'OK   %', label; end $$;
create or replace function pg_temp.login(uid uuid) returns void language plpgsql as $$
begin perform set_config('role', 'app_user', true); perform set_config('app.user_id', uid::text, true); end $$;

insert into users (id, email, password_hash) values ('11111111-1111-1111-1111-111111111111', 'a@test.local', 'x'), ('22222222-2222-2222-2222-222222222222', 'b@test.local', 'x');
select pg_temp.login('11111111-1111-1111-1111-111111111111');
delete from accounts;
insert into accounts (name, type, initial_balance) values ('BCA', 'bank', 1000000), ('Dompet', 'cash', 0);
create temp table ids as select (select id from accounts where name='BCA') bca, (select id from accounts where name='Dompet') dmp,
  (select id from categories where kind='expense' order by name limit 1) cat;
insert into budgets (category_id, month, amount) select cat, date_trunc('month', now())::date, 500000 from ids;
insert into transactions (account_id, category_id, kind, amount, occurred_at, merchant) select bca, cat, 'expense', 100000, now(), 'Toko A' from ids;
create temp table o as select id from transactions where kind = 'expense';

select pg_temp.ok((select balance from account_balances where name='BCA') = 900000, 'awal: saldo 900.000 setelah belanja 100.000');
select pg_temp.ok((public.dashboard_summary(date_trunc('month', now()), date_trunc('month', now()) + interval '1 month')->>'expense')::numeric = 100000, 'pengeluaran bulan ini 100.000');

-- refund 30.000 ke rekening lain (Dompet): pemasukan kas, ditautkan ke pengeluaran asal
insert into transactions (account_id, kind, amount, occurred_at, description) select dmp, 'income', 30000, now(), 'Refund' from ids;
insert into transaction_refunds (refund_tx_id, original_tx_id) select (select id from transactions where description = 'Refund'), id from o;
select pg_temp.ok((select balance from account_balances where name='Dompet') = 30000, 'refund menambah kas rekening penerima');
create temp table d as select public.dashboard_summary(date_trunc('month', now()), date_trunc('month', now()) + interval '1 month') j;
select pg_temp.ok((select (j->>'expense')::numeric from d) = 70000, 'pengeluaran netto 70.000 setelah refund');
select pg_temp.ok((select (j->>'income')::numeric from d) = 0, 'refund bukan pemasukan');
select pg_temp.ok((select (j->>'cash_in')::numeric from d) = 30000, 'refund tetap tercatat sebagai uang masuk (arus kas)');
select pg_temp.ok((select (j->'by_category'->0->>'total')::numeric from d) = 70000, 'kategori asal turun menjadi 70.000');
select pg_temp.ok((select (b->>'spent')::numeric from jsonb_array_elements(public.budget_progress(date_trunc('month', now())::date)->'budgets') b limit 1) = 70000, 'anggaran terpakai netto 70.000');
select pg_temp.ok((select sum(amount) from pl_entries where kind = 'income') is null, 'pl_entries tidak memuat refund sebagai pemasukan');
select pg_temp.ok((select net_worth from (select (public.net_worth()->>'net_worth')::numeric net_worth) x) = 930000, 'kekayaan bersih: 900.000 + 30.000');

-- batas total refund
do $$ begin
  begin
    insert into transactions (account_id, kind, amount, occurred_at, description) select dmp, 'income', 80000, now(), 'Refund2' from ids;
    insert into transaction_refunds (refund_tx_id, original_tx_id) select (select id from transactions where description = 'Refund2'), id from o;
    raise exception 'GAGAL: refund melebihi nominal asal seharusnya ditolak';
  exception when check_violation then raise notice 'OK   total refund melebihi nominal asal ditolak'; end;
end $$;
do $$ begin
  begin
    update transactions set amount = 120000 where description = 'Refund';
    raise exception 'GAGAL: mengubah nominal refund melewati batas seharusnya ditolak';
  exception when check_violation then raise notice 'OK   mengubah nominal refund melewati batas ditolak'; end;
end $$;
-- refund hanya untuk pengeluaran
do $$ begin
  begin
    insert into transactions (account_id, kind, amount, occurred_at, description) select bca, 'income', 5000, now(), 'Gaji' from ids;
    insert into transactions (account_id, kind, amount, occurred_at, description) select bca, 'income', 1000, now(), 'RefundX' from ids;
    insert into transaction_refunds (refund_tx_id, original_tx_id) select (select id from transactions where description = 'RefundX'), (select id from transactions where description = 'Gaji');
    raise exception 'GAGAL: refund untuk pemasukan seharusnya ditolak';
  exception when check_violation then raise notice 'OK   refund untuk pemasukan ditolak'; end;
end $$;
-- pengeluaran asal tidak bisa dihapus selama punya refund
do $$ begin
  begin delete from transactions where id = (select id from o); raise exception 'GAGAL: hapus asal seharusnya ditolak';
  exception when foreign_key_violation then raise notice 'OK   pengeluaran asal yang punya refund tidak bisa dihapus'; end;
end $$;
-- menghapus refund mengembalikan pengeluaran
delete from transactions where description = 'Refund';
select pg_temp.ok((select count(*) from transaction_refunds) = 0, 'hapus refund menghapus tautan');
select pg_temp.ok((public.dashboard_summary(date_trunc('month', now()), date_trunc('month', now()) + interval '1 month')->>'expense')::numeric = 100000, 'pengeluaran kembali 100.000');

-- RLS: pengguna lain tidak melihat tautan
select pg_temp.login('22222222-2222-2222-2222-222222222222');
select pg_temp.ok((select count(*) from transaction_refunds) = 0, 'pengguna lain tidak melihat tautan refund');
rollback;
