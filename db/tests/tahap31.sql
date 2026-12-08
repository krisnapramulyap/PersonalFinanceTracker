-- Tes Tahap 31: riwayat penyesuaian saldo (pemicu) + subkategori (parent_id).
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
select pg_temp.ok((select count(*) from account_adjustments) = 0, 'tanpa perubahan saldo awal: belum ada riwayat');
update accounts set name = 'BCA Utama';
select pg_temp.ok((select count(*) from account_adjustments) = 0, 'ganti nama tidak dicatat sebagai penyesuaian');
update accounts set initial_balance = 1250000;
select pg_temp.ok((select diff from account_adjustments) = 250000, 'penyesuaian +250.000 dicatat');
select pg_temp.ok((select balance from account_balances where name = 'BCA Utama') = 1250000, 'saldo tetap diturunkan (saldo awal + transaksi)');
select pg_temp.ok((select (public.dashboard_summary(date_trunc('month', now()), date_trunc('month', now()) + interval '1 month')->>'income')::numeric) = 0, 'penyesuaian bukan pemasukan');
select pg_temp.login('22222222-2222-2222-2222-222222222222');
select pg_temp.ok((select count(*) from account_adjustments) = 0, 'RLS: pengguna lain tidak melihat riwayat');
select pg_temp.login('11111111-1111-1111-1111-111111111111');

-- subkategori
insert into categories (name, kind) values ('Induk', 'expense');
insert into categories (name, kind, parent_id) select 'Anak', 'expense', id from categories where name = 'Induk';
select pg_temp.ok((select count(*) from categories where parent_id is not null) = 1, 'subkategori tersimpan');
do $$ begin
  begin update categories set parent_id = id where name = 'Induk'; raise exception 'GAGAL: induk dirinya sendiri harus ditolak';
  exception when check_violation then null; end;
end $$;
select pg_temp.ok(true, 'kategori tidak bisa menjadi induk dirinya sendiri');
delete from categories where name = 'Induk';
select pg_temp.ok((select parent_id from categories where name = 'Anak') is null, 'induk dihapus → anak jadi tingkat atas (tidak ikut terhapus)');
rollback;
