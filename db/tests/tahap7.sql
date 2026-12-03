-- Tes Tahap 7: login Google + reset kata sandi (skema).
\set ON_ERROR_STOP on
begin;
create or replace function pg_temp.ok(cond boolean, label text) returns void language plpgsql as $$
begin
  if not cond then raise exception 'GAGAL: %', label; end if;
  raise notice 'OK   %', label;
end $$;

insert into users (id, email, password_hash) values ('11111111-1111-1111-1111-111111111111', 'a@test.local', null);
select pg_temp.ok((select count(*) from profiles where id = '11111111-1111-1111-1111-111111111111') = 1, 'akun tanpa kata sandi (Google) tetap mendapat profil');
select pg_temp.ok((select count(*) from categories where user_id = '11111111-1111-1111-1111-111111111111') > 0, 'kategori bawaan dibuat untuk akun Google');

insert into user_identities (provider, subject, user_id, email) values ('google', 'sub-1', '11111111-1111-1111-1111-111111111111', 'a@test.local');
do $$ begin
  insert into user_identities (provider, subject, user_id) values ('google', 'sub-1', '11111111-1111-1111-1111-111111111111');
  raise exception 'GAGAL: subject ganda';
exception when unique_violation then raise notice 'OK   satu identitas Google tidak bisa tertaut dua kali'; end $$;
do $$ begin
  insert into user_identities (provider, subject, user_id) values ('github', 'x', '11111111-1111-1111-1111-111111111111');
  raise exception 'GAGAL: provider tak dikenal';
exception when check_violation then raise notice 'OK   provider tidak dikenal ditolak'; end $$;

insert into password_reset_tokens (token_hash, user_id, expires_at) values ('h1', '11111111-1111-1111-1111-111111111111', now() + interval '1 hour');
delete from users where id = '11111111-1111-1111-1111-111111111111';
select pg_temp.ok((select count(*) from user_identities) = 0 and (select count(*) from password_reset_tokens) = 0, 'hapus akun menghapus identitas & token reset');

-- app_user tidak boleh menyentuh tabel autentikasi
insert into users (id, email, password_hash) values ('22222222-2222-2222-2222-222222222222', 'b@test.local', 'x');
set local role app_user;
do $$ begin perform 1 from user_identities; raise exception 'GAGAL: app_user membaca user_identities';
exception when insufficient_privilege then raise notice 'OK   app_user ditolak membaca user_identities'; end $$;
do $$ begin perform 1 from password_reset_tokens; raise exception 'GAGAL: app_user membaca password_reset_tokens';
exception when insufficient_privilege then raise notice 'OK   app_user ditolak membaca password_reset_tokens'; end $$;
rollback;
\echo TES TAHAP 7 LULUS
