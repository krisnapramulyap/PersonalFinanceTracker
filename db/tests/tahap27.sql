-- Tes Tahap 27: kunci Gemini tersimpan terenkripsi (RLS per pengguna, satu baris per pengguna, tidak ikut tabel sinkron).
\set ON_ERROR_STOP on
begin;
create or replace function pg_temp.ok(cond boolean, label text) returns void language plpgsql as $$
begin if not cond then raise exception 'GAGAL: %', label; end if; raise notice 'OK   %', label; end $$;
create or replace function pg_temp.login(uid uuid) returns void language plpgsql as $$
begin perform set_config('role', 'app_user', true); perform set_config('app.user_id', uid::text, true); end $$;
create or replace function pg_temp.fails(sql text) returns boolean language plpgsql as $$
begin execute sql; return false; exception when others then return true; end $$;

insert into users (id, email, password_hash) values ('11111111-1111-1111-1111-111111111111', 'a@test.local', 'x'), ('22222222-2222-2222-2222-222222222222', 'b@test.local', 'x');
select pg_temp.login('11111111-1111-1111-1111-111111111111');
insert into user_ai_keys (ciphertext, model, hint) values (repeat('A', 60), 'gemini-2.5-flash', 'abcd');
select pg_temp.ok((select count(*) from user_ai_keys) = 1, 'pengguna A menyimpan satu kunci');
select pg_temp.ok(pg_temp.fails($$insert into user_ai_keys (ciphertext, hint) values (repeat('B', 60), 'zzzz')$$), 'satu baris per pengguna');
select pg_temp.ok(pg_temp.fails($$insert into user_ai_keys (user_id, ciphertext, hint) values ('22222222-2222-2222-2222-222222222222', repeat('C', 60), 'zzzz')$$), 'tidak bisa menulis untuk pengguna lain');
select pg_temp.ok(pg_temp.fails($$update user_ai_keys set model = 'bukan-gemini'$$), 'nama model divalidasi');
select pg_temp.ok(pg_temp.fails($$update user_ai_keys set ciphertext = 'pendek'$$), 'ciphertext minimal panjang');

select pg_temp.login('22222222-2222-2222-2222-222222222222');
select pg_temp.ok((select count(*) from user_ai_keys) = 0, 'pengguna B tidak melihat kunci A (RLS)');
delete from user_ai_keys;
select pg_temp.login('11111111-1111-1111-1111-111111111111');
select pg_temp.ok((select count(*) from user_ai_keys) = 1, 'pengguna B tidak bisa menghapus kunci A');
delete from user_ai_keys;
select pg_temp.ok((select count(*) from user_ai_keys) = 0, 'pengguna A bisa menghapus kuncinya');
rollback;
