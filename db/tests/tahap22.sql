-- Tes Tahap 22: sinkronisasi inkremental (sync_seq naik, tombstone saat hapus, isolasi antar pengguna, data lama tak berubah).
\set ON_ERROR_STOP on
begin;
create or replace function pg_temp.ok(cond boolean, label text) returns void language plpgsql as $$
begin if not cond then raise exception 'GAGAL: %', label; end if; raise notice 'OK   %', label; end $$;
create or replace function pg_temp.login(uid uuid) returns void language plpgsql as $$
begin perform set_config('role', 'app_user', true); perform set_config('app.user_id', uid::text, true); end $$;
create or replace function pg_temp.logout() returns void language plpgsql as $$
begin perform set_config('role', 'postgres', true); end $$;

insert into users (id, email, password_hash) values
  ('11111111-1111-1111-1111-111111111111', 'a@test.local', 'x'),
  ('22222222-2222-2222-2222-222222222222', 'b@test.local', 'x');

select pg_temp.login('11111111-1111-1111-1111-111111111111');
insert into accounts (name, type, initial_balance) values ('BCA', 'bank', 1000);
insert into categories (name, kind) values ('Makan Sync', 'expense');
create temp table s0 as select max(sync_seq) as m from accounts;
select pg_temp.ok((select m from s0) is not null, 'baris baru punya sync_seq');

insert into transactions (account_id, category_id, kind, amount, occurred_at, description)
select a.id, c.id, 'expense', 5000, now(), 'sync tes' from accounts a, categories c where a.name='BCA' and c.name='Makan Sync';
create temp table s1 as select sync_seq as q, updated_at as u from transactions where description='sync tes';
select pg_temp.ok((select q from s1) > (select m from s0), 'transaksi baru: nomor lebih besar dari sebelumnya');

update transactions set description = 'sync tes 2' where description = 'sync tes';
select pg_temp.ok((select sync_seq from transactions where description='sync tes 2') > (select q from s1), 'UPDATE menaikkan sync_seq');

-- perubahan akun ikut tercatat lewat tabel yang disentuh fungsi SQL (transfer)
insert into accounts (name, type, initial_balance) values ('Tunai', 'cash', 0);
select public.create_transfer((select id from accounts where name='BCA'), (select id from accounts where name='Tunai'), 100, 0, now(), 'tf');
select pg_temp.ok((select count(*) from transfers where sync_seq > (select m from s0)) = 1, 'transfer baru terlihat sebagai perubahan');

-- hapus transaksi -> tombstone
select public.delete_transaction((select id from transactions where description='sync tes 2'));
select pg_temp.ok((select count(*) from sync_tombstones where table_name='transactions') = 1, 'penghapusan menghasilkan tombstone');
select pg_temp.ok((select seq from sync_tombstones where table_name='transactions') > (select q from s1), 'tombstone bernomor lebih besar');

-- pengguna aplikasi tidak boleh menulis tombstone sendiri
do $$ begin
  begin insert into sync_tombstones (user_id, table_name, record_id, seq) values (public.app_uid(), 'x', gen_random_uuid(), 1);
    raise exception 'GAGAL: app_user bisa menulis tombstone';
  exception when insufficient_privilege then null; end;
end $$;
select pg_temp.ok(true, 'app_user tidak bisa menulis tombstone langsung');

-- isolasi: pengguna B tidak melihat perubahan/tombstone A
select pg_temp.login('22222222-2222-2222-2222-222222222222');
select pg_temp.ok((select count(*) from sync_tombstones) = 0, 'B tidak melihat tombstone A');
select pg_temp.ok((select count(*) from accounts where name = 'BCA') = 0, 'B tidak melihat rekening A');

-- hapus pemilik data berantai tidak gagal oleh trigger tombstone
select pg_temp.logout();
delete from users where id = '11111111-1111-1111-1111-111111111111';
select pg_temp.ok(true, 'hapus pemilik data (cascade) tetap berhasil');
rollback;
