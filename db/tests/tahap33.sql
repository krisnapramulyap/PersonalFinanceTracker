-- Tes Tahap 33: sambungan Gmail — isolasi antar pengguna dan satu baris per pesan.
\set ON_ERROR_STOP on
begin;
create or replace function pg_temp.ok(cond boolean, label text) returns void language plpgsql as $$
begin if not cond then raise exception 'GAGAL: %', label; end if; raise notice 'OK   %', label; end $$;
create or replace function pg_temp.login(uid uuid) returns void language plpgsql as $$
begin perform set_config('role', 'app_user', true); perform set_config('app.user_id', uid::text, true); end $$;

insert into users (id, email, password_hash) values ('11111111-1111-1111-1111-111111111111', 'a@test.local', 'x'), ('22222222-2222-2222-2222-222222222222', 'b@test.local', 'x');
select pg_temp.login('11111111-1111-1111-1111-111111111111');
insert into email_connections (email, token_enc) values ('a@contoh.test', repeat('x', 40));
insert into gmail_messages (message_id) values ('m1');
do $$ begin
  begin
    insert into gmail_messages (message_id) values ('m1');
    raise exception 'GAGAL: pesan yang sama seharusnya ditolak';
  exception when unique_violation then raise notice 'OK   pesan yang sama tidak diproses dua kali';
  end;
end $$;

select pg_temp.login('22222222-2222-2222-2222-222222222222');
select pg_temp.ok((select count(*) from email_connections) = 0, 'B tidak melihat sambungan email A');
select pg_temp.ok((select count(*) from gmail_messages) = 0, 'B tidak melihat pesan A');
do $$ begin
  begin
    insert into gmail_messages (user_id, message_id) values ('11111111-1111-1111-1111-111111111111', 'm2');
    raise exception 'GAGAL: B seharusnya tidak bisa menulis atas nama A';
  exception when insufficient_privilege then raise notice 'OK   B tidak bisa menulis atas nama A';
  end;
end $$;
rollback;
