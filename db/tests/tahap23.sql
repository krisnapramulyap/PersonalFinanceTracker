-- Tes Tahap 23: kekayaan bersih (aset - kewajiban) sesuai aturan kas.
\set ON_ERROR_STOP on
begin;
create or replace function pg_temp.ok(cond boolean, label text) returns void language plpgsql as $$
begin if not cond then raise exception 'GAGAL: %', label; end if; raise notice 'OK   %', label; end $$;
create or replace function pg_temp.login(uid uuid) returns void language plpgsql as $$
begin perform set_config('role', 'app_user', true); perform set_config('app.user_id', uid::text, true); end $$;
create or replace function pg_temp.nw() returns numeric language sql as $$ select (public.net_worth()->>'net_worth')::numeric $$;

insert into users (id, email, password_hash) values ('11111111-1111-1111-1111-111111111111', 'a@test.local', 'x'), ('22222222-2222-2222-2222-222222222222', 'b@test.local', 'x');
select pg_temp.login('11111111-1111-1111-1111-111111111111');
delete from accounts;   -- buang rekening bawaan agar angka mudah diperiksa
insert into accounts (name, type, initial_balance) values ('BCA', 'bank', 10000000), ('Tunai', 'cash', 500000), ('Kartu', 'credit', 0);
insert into categories (name, kind) values ('Belanja NW', 'expense'), ('Gaji NW', 'income');
create temp table ids as select (select id from accounts where name='BCA') bca, (select id from accounts where name='Tunai') tunai, (select id from accounts where name='Kartu') kartu,
  (select id from categories where name='Belanja NW') belanja, (select id from categories where name='Gaji NW') gaji;

select pg_temp.ok(pg_temp.nw() = 10500000, 'awal: kas + bank = 10.500.000');

-- transfer antar rekening sendiri tidak mengubah kekayaan bersih
select public.create_transfer((select bca from ids), (select tunai from ids), 1000000, 0, now(), 'tarik');
select pg_temp.ok(pg_temp.nw() = 10500000, 'transfer tidak mengubah kekayaan bersih');

-- belanja dengan kartu kredit: kewajiban naik, kekayaan bersih turun sebesar belanja (sekali saja)
insert into transactions (account_id, category_id, kind, amount, occurred_at, description)
select kartu, belanja, 'expense', 400000, now(), 'belanja kartu' from ids;
select pg_temp.ok((public.net_worth()->'liabilities'->>'credit_cards')::numeric = 400000, 'tagihan kartu menjadi kewajiban 400.000');
select pg_temp.ok(pg_temp.nw() = 10100000, 'belanja kartu menurunkan kekayaan bersih 400.000');

-- bayar tagihan kartu dari BCA (transfer): kewajiban turun, kas turun, kekayaan bersih tetap
select public.create_transfer((select bca from ids), (select kartu from ids), 400000, 0, now(), 'bayar kartu');
select pg_temp.ok((public.net_worth()->'liabilities'->>'credit_cards')::numeric = 0, 'tagihan lunas: kewajiban kartu 0');
select pg_temp.ok(pg_temp.nw() = 10100000, 'pembayaran kartu tidak dihitung dua kali');

-- pocket bukan aset tambahan
select public.create_pocket((select bca from ids), 'Darurat', 'heart-pulse', '#ef4444', null, 2000000);
select pg_temp.ok(pg_temp.nw() = 10100000, 'alokasi Pocket tidak menambah aset');

-- utang dan piutang
select public.create_debt('payable', 'Andi', 1000000, (select tunai from ids));
select pg_temp.ok((public.net_worth()->'liabilities'->>'borrowed')::numeric = 1000000, 'utang tercatat sebagai kewajiban');
select pg_temp.ok(pg_temp.nw() = 10100000, 'meminjam uang: kas naik, kewajiban naik, bersih tetap');
select public.create_debt('receivable', 'Sinta', 300000, (select bca from ids));
select pg_temp.ok((public.net_worth()->'assets'->>'receivables')::numeric = 300000, 'piutang tercatat sebagai aset');
select pg_temp.ok(pg_temp.nw() = 10100000, 'meminjamkan uang: kas turun, piutang naik, bersih tetap');
select public.pay_debt((select id from debts where person_name='Andi'), 400000, (select tunai from ids));
select pg_temp.ok((public.net_worth()->'liabilities'->>'borrowed')::numeric = 600000 and pg_temp.nw() = 10100000, 'bayar pokok utang: bersih tetap');

-- pemasukan menaikkan kekayaan bersih
insert into transactions (account_id, category_id, kind, amount, occurred_at, description) select bca, gaji, 'income', 5000000, now(), 'gaji' from ids;
select pg_temp.ok(pg_temp.nw() = 15100000, 'gaji menaikkan kekayaan bersih');

-- konsisten dengan dashboard: bersih = total saldo + piutang - utang
select pg_temp.ok(
  pg_temp.nw() = (select (s->>'total_balance')::numeric from (select public.dashboard_summary(now() - interval '1 day', now() + interval '1 day', 'Asia/Jakarta') as s) x) + 300000 - 600000,
  'sama dengan total saldo dashboard + piutang - utang');

-- isolasi antar pengguna
select pg_temp.login('22222222-2222-2222-2222-222222222222');
select pg_temp.ok((public.net_worth()->'assets'->>'receivables')::numeric = 0 and (public.net_worth()->'liabilities'->>'borrowed')::numeric = 0 and (public.net_worth()->'liabilities'->>'credit_cards')::numeric = 0, 'pengguna lain tidak melihat piutang/utang/kartu pengguna ini');
rollback;
