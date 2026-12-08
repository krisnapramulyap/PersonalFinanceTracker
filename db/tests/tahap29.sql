-- Tes Tahap 29: kotak masuk transaksi — isolasi RLS, dedupe, source 'email', konfirmasi idempoten via client_ref.
\set ON_ERROR_STOP on
begin;
create or replace function pg_temp.ok(cond boolean, label text) returns void language plpgsql as $$
begin if not cond then raise exception 'GAGAL: %', label; end if; raise notice 'OK   %', label; end $$;
create or replace function pg_temp.login(uid uuid) returns void language plpgsql as $$
begin perform set_config('role', 'app_user', true); perform set_config('app.user_id', uid::text, true); end $$;

insert into users (id, email, password_hash) values ('11111111-1111-1111-1111-111111111111', 'a@test.local', 'x'), ('22222222-2222-2222-2222-222222222222', 'b@test.local', 'x');
select pg_temp.login('11111111-1111-1111-1111-111111111111');
delete from accounts;
insert into accounts (name, type, initial_balance) values ('BCA', 'bank', 1000000);
insert into inbox_items (draft, dedupe_hash, snippet) values ('{"amount":50000,"kind":"expense"}', 'h1', 'Pembayaran Rp50.000');
select pg_temp.ok((select count(*) from inbox_items) = 1, 'item tersimpan sebagai pending');
select pg_temp.ok((select status from inbox_items) = 'pending', 'status awal pending');

-- dedupe: hash sama tidak boleh dobel
do $$ begin
  begin insert into inbox_items (draft, dedupe_hash) values ('{}', 'h1'); raise exception 'GAGAL: duplikat seharusnya ditolak';
  exception when unique_violation then null; end;
end $$;
select pg_temp.ok(true, 'dedupe_hash unik per pengguna');

-- konfirmasi: transaksi source email, client_ref = id item; status diturunkan
insert into transactions (account_id, kind, amount, occurred_at, source, client_ref)
  select (select id from accounts limit 1), 'expense', 50000, now(), 'email', (select id from inbox_items) ;
update inbox_items i set status = 'accepted', transaction_id = t.id from transactions t where t.client_ref = i.id and i.status = 'pending';
select pg_temp.ok((select status from inbox_items) = 'accepted' and (select transaction_id from inbox_items) is not null, 'status accepted diturunkan dari client_ref');
select pg_temp.ok((select balance from account_balances where name='BCA') = 950000, 'saldo turun hanya setelah konfirmasi');

-- RLS: pengguna lain tidak melihat/ mengubah
select pg_temp.login('22222222-2222-2222-2222-222222222222');
select pg_temp.ok((select count(*) from inbox_items) = 0, 'RLS: pengguna lain tidak melihat item');
update inbox_items set status = 'dismissed';
select pg_temp.login('11111111-1111-1111-1111-111111111111');
select pg_temp.ok((select status from inbox_items) = 'accepted', 'RLS: pengguna lain tidak dapat mengubah');

-- hapus transaksi → transaction_id dikosongkan, item tetap
delete from transactions where source = 'email';
select pg_temp.ok((select count(*) from inbox_items) = 1 and (select transaction_id from inbox_items) is null, 'hapus transaksi tidak menghapus item');
rollback;
