-- Tes aturan perhitungan keuangan & isolasi data (RLS).
-- Jalankan: npm run test:db   (butuh `supabase start`)
-- Seluruh tes dibungkus transaksi dan di-ROLLBACK di akhir.
\set ON_ERROR_STOP on
begin;

create or replace function pg_temp.ok(cond boolean, label text) returns void language plpgsql as $$
begin
  if not cond then raise exception 'GAGAL: %', label; end if;
  raise notice 'OK   %', label;
end $$;

create or replace function pg_temp.login(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
end $$;

insert into auth.users (id, email, raw_user_meta_data, aud, role)
values ('11111111-1111-1111-1111-111111111111', 'a@test.local', '{"full_name":"Budi"}', 'authenticated', 'authenticated'),
       ('22222222-2222-2222-2222-222222222222', 'b@test.local', '{}', 'authenticated', 'authenticated');

select pg_temp.login('11111111-1111-1111-1111-111111111111');

select pg_temp.ok((select count(*) from profiles) = 1, 'profil otomatis dibuat & hanya milik sendiri terlihat');
select pg_temp.ok((select count(*) from categories) = 20, 'kategori default dibuat (20)');
select pg_temp.ok((select count(*) from accounts where name = 'Uang Tunai') = 1, 'rekening Uang Tunai dibuat');

insert into accounts (name, type, initial_balance) values ('BCA', 'bank', 1000000), ('DANA', 'ewallet', 0);
update accounts set initial_balance = 100000 where name = 'Uang Tunai';

-- Pemasukan & pengeluaran
insert into transactions (account_id, category_id, kind, amount, description, client_ref)
select a.id, c.id, 'income', 7000000, 'Gaji', 'aaaaaaaa-0000-0000-0000-000000000001'
from accounts a, categories c where a.name = 'BCA' and c.name = 'Gaji';
insert into transactions (account_id, category_id, kind, amount, description)
select a.id, c.id, 'expense', 20000, 'Nasi goreng'
from accounts a, categories c where a.name = 'Uang Tunai' and c.name = 'Makanan & Minuman';

select pg_temp.ok((select balance from account_balances where name = 'BCA') = 8000000, 'pemasukan menambah saldo');
select pg_temp.ok((select balance from account_balances where name = 'Uang Tunai') = 80000, 'pengeluaran mengurangi saldo');

-- Idempotensi client_ref
do $$ begin
  insert into transactions (account_id, category_id, kind, amount, client_ref)
  select a.id, c.id, 'income', 7000000, 'aaaaaaaa-0000-0000-0000-000000000001'
  from accounts a, categories c where a.name = 'BCA' and c.name = 'Gaji';
  raise exception 'GAGAL: duplikat client_ref diterima';
exception when unique_violation then raise notice 'OK   duplikat client_ref ditolak';
end $$;

-- Kategori tidak cocok dengan jenis
do $$ begin
  insert into transactions (account_id, category_id, kind, amount)
  select a.id, c.id, 'expense', 1000 from accounts a, categories c where a.name = 'BCA' and c.name = 'Gaji';
  raise exception 'GAGAL: kategori pemasukan dipakai untuk pengeluaran';
exception when check_violation then raise notice 'OK   kategori harus sesuai jenis transaksi';
end $$;

-- Transfer + biaya admin
select create_transfer((select id from accounts where name = 'BCA'), (select id from accounts where name = 'DANA'),
                       500000, 2500, now(), null, null, 'bbbbbbbb-0000-0000-0000-000000000001');
select create_transfer((select id from accounts where name = 'BCA'), (select id from accounts where name = 'DANA'),
                       500000, 2500, now(), null, null, 'bbbbbbbb-0000-0000-0000-000000000001'); -- dobel klik
select pg_temp.ok((select count(*) from transfers) = 1, 'transfer idempoten (tidak terduplikasi)');
select pg_temp.ok((select balance from account_balances where name = 'BCA') = 8000000 - 500000 - 2500, 'transfer: BCA berkurang nominal + biaya');
select pg_temp.ok((select balance from account_balances where name = 'DANA') = 500000, 'transfer: DANA bertambah');
select pg_temp.ok((select count(*) from transactions t join categories c on c.id = t.category_id
                   where t.transfer_id is not null and t.kind = 'expense' and c.name = 'Biaya Admin') = 1,
                  'biaya admin dicatat sebagai pengeluaran tersendiri');

-- Utang: pinjam 1jt dari Andi masuk ke Uang Tunai, bayar 400rb lalu 600rb
select create_debt('payable', 'Andi', 1000000, (select id from accounts where name = 'Uang Tunai'));
select pg_temp.ok((select balance from account_balances where name = 'Uang Tunai') = 1080000, 'utang diterima menambah kas');
select pay_debt((select id from debts where person_name = 'Andi'), 400000, (select id from accounts where name = 'Uang Tunai'));
select pg_temp.ok((select status from debts where person_name = 'Andi') = 'partial', 'status utang menjadi Sebagian');
do $$ begin
  perform pay_debt((select id from debts where person_name = 'Andi'), 700000, null);
  raise exception 'GAGAL: pembayaran melebihi sisa diterima';
exception when raise_exception then
  if sqlerrm like 'GAGAL%' then raise; end if;
  raise notice 'OK   pembayaran melebihi sisa ditolak';
end $$;
select pay_debt((select id from debts where person_name = 'Andi'), 600000, (select id from accounts where name = 'Uang Tunai'));
select pg_temp.ok((select status from debts where person_name = 'Andi') = 'paid', 'status utang menjadi Lunas');
select pg_temp.ok((select balance from account_balances where name = 'Uang Tunai') = 80000, 'pembayaran utang mengurangi kas');

-- Piutang: pinjamkan 200rb ke Sinta dari DANA, terima 200rb
select create_debt('receivable', 'Sinta', 200000, (select id from accounts where name = 'DANA'));
select pg_temp.ok((select balance from account_balances where name = 'DANA') = 300000, 'memberi pinjaman mengurangi kas');
select pg_temp.ok((select remaining_amount from debt_balances where person_name = 'Sinta') = 200000, 'piutang tercatat');
select pay_debt((select id from debts where person_name = 'Sinta'), 200000, (select id from accounts where name = 'DANA'));
select pg_temp.ok((select balance from account_balances where name = 'DANA') = 500000, 'pelunasan piutang menambah kas');

-- Dashboard: hanya income/expense yang dihitung
select pg_temp.ok(
  (select (s->>'income')::numeric = 7000000 and (s->>'expense')::numeric = 22500
          and (s->>'total_balance')::numeric = 100000 + 1000000 + 7000000 - 20000 - 2500
          and (s->>'debt_payable')::numeric = 0 and (s->>'debt_receivable')::numeric = 0
   from dashboard_summary(now() - interval '1 day', now() + interval '1 day') s),
  'dashboard: transfer & utang-piutang tidak dihitung sebagai pemasukan/pengeluaran');

-- Target tabungan = alokasi, tidak menambah total saldo
insert into savings_goals (name, target_amount) values ('Dana Darurat', 10000000);
insert into savings_movements (goal_id, kind, amount) select id, 'deposit', 1500000 from savings_goals;
select pg_temp.ok(
  (select (s->>'savings_total')::numeric = 1500000 and (s->>'total_balance')::numeric = 8077500
   from dashboard_summary(now() - interval '1 day', now() + interval '1 day') s),
  'tabungan target tidak dihitung dua kali dalam total saldo');

-- Rekening dengan transaksi tidak bisa dihapus
do $$ begin
  delete from accounts where name = 'BCA';
  raise exception 'GAGAL: rekening bertransaksi terhapus';
exception when foreign_key_violation then raise notice 'OK   rekening bertransaksi tidak dapat dihapus';
end $$;

-- Hapus transfer -> semua sisi ikut terhapus, saldo kembali
delete from transfers;
select pg_temp.ok((select balance from account_balances where name = 'BCA') = 8000000, 'hapus transfer mengembalikan saldo');

-- delete_transaction: transfer terhapus utuh; transaksi utang ditolak
select create_transfer((select id from accounts where name = 'BCA'), (select id from accounts where name = 'DANA'), 100000, 0);
select delete_transaction((select id from transactions where kind = 'transfer_in' order by created_at desc limit 1));
select pg_temp.ok((select count(*) from transfers) = 0 and (select balance from account_balances where name = 'DANA') = 500000,
                  'delete_transaction: menghapus transfer beserta kedua sisinya');
do $$ begin
  perform delete_transaction((select id from transactions where kind = 'debt_out' limit 1));
  raise exception 'GAGAL: transaksi utang terhapus';
exception when raise_exception then
  if sqlerrm like 'GAGAL%' then raise; end if;
  raise notice 'OK   delete_transaction: transaksi utang/piutang ditolak';
end $$;

-- RLS: user B tidak melihat data user A dan tidak bisa memakai rekening A
select set_config('test.a_account', (select id::text from accounts where name = 'BCA'), true);
select pg_temp.login('22222222-2222-2222-2222-222222222222');
select pg_temp.ok((select count(*) from transactions) = 0, 'RLS: transaksi user lain tidak terlihat');
select pg_temp.ok((select count(*) from accounts) = 1, 'RLS: rekening user lain tidak terlihat');
do $$ begin
  insert into transactions (account_id, kind, amount)
  values (current_setting('test.a_account')::uuid, 'income', 1);
  raise exception 'GAGAL: memakai rekening user lain';
exception when foreign_key_violation then
  raise notice 'OK   RLS: tidak bisa mencatat ke rekening user lain';
end $$;
do $$ begin
  insert into transactions (user_id, account_id, kind, amount)
  values ('11111111-1111-1111-1111-111111111111', (select id from accounts limit 1), 'income', 1);
  raise exception 'GAGAL: menulis atas nama user lain';
exception when insufficient_privilege or foreign_key_violation then
  raise notice 'OK   RLS: tidak bisa menulis atas nama user lain';
end $$;

rollback;
\echo 'SEMUA TES DATABASE LULUS'
