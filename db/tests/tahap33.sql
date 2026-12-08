-- Tes Tahap 33: mail_connections — RLS per pengguna, satu sambungan per penyedia, status terbatas.
\set ON_ERROR_STOP on
begin;
create or replace function pg_temp.ok(cond boolean, label text) returns void language plpgsql as $$
begin if not cond then raise exception 'GAGAL: %', label; end if; raise notice 'OK   %', label; end $$;
create or replace function pg_temp.login(uid uuid) returns void language plpgsql as $$
begin perform set_config('role', 'app_user', true); perform set_config('app.user_id', uid::text, true); end $$;
insert into users (id, email, password_hash) values ('11111111-1111-1111-1111-111111111111', 'a@test.local', 'x'), ('22222222-2222-2222-2222-222222222222', 'b@test.local', 'x');
select pg_temp.login('11111111-1111-1111-1111-111111111111');
insert into mail_connections (provider, email, refresh_ciphertext) values ('gmail', 'a@gmail.com', 'ciphertext');
select pg_temp.ok((select count(*) from mail_connections) = 1, 'sambungan tersimpan');
select pg_temp.login('22222222-2222-2222-2222-222222222222');
select pg_temp.ok((select count(*) from mail_connections) = 0, 'RLS: pengguna lain tidak melihat sambungan');
delete from mail_connections;
select pg_temp.login('11111111-1111-1111-1111-111111111111');
select pg_temp.ok((select count(*) from mail_connections) = 1, 'RLS: pengguna lain tidak dapat menghapus');
do $$ begin
  begin insert into mail_connections (provider, refresh_ciphertext) values ('gmail', 'x'); raise exception 'GAGAL: sambungan ganda';
  exception when unique_violation then null; end;
end $$;
select pg_temp.ok(true, 'satu sambungan per penyedia');
do $$ begin
  begin update mail_connections set status = 'aneh'; raise exception 'GAGAL: status liar';
  exception when check_violation then null; end;
end $$;
select pg_temp.ok(true, 'status hanya active/needs_reauth');
rollback;
