-- Tes Tahap 29: impor email bank — isolasi antar pengguna, satu baris per pesan, dan tidak menyentuh saldo.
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
insert into email_connections (email, token_enc) values ('a@contoh.test', repeat('x', 40));
insert into email_imports (message_id, status, bank, kind, amount) values ('m1', 'needs_review', 'BCA', 'expense', 50000);
insert into email_account_map (bank, last4, account_id) select 'BCA', '1234', id from accounts;

select pg_temp.ok((select balance from account_balances where name = 'BCA') = 1000000, 'email yang belum dikonfirmasi tidak mengubah saldo');
select pg_temp.ok((select count(*) from transactions) = 0, 'impor email tidak membuat transaksi sendiri');
do $$ begin
  begin
    insert into email_imports (message_id, status) values ('m1', 'needs_review');
    raise exception 'GAGAL: pesan yang sama seharusnya ditolak';
  exception when unique_violation then raise notice 'OK   pesan yang sama tidak bisa masuk dua kali';
  end;
end $$;

select pg_temp.login('22222222-2222-2222-2222-222222222222');
select pg_temp.ok((select count(*) from email_connections) = 0, 'B tidak melihat koneksi email A');
select pg_temp.ok((select count(*) from email_imports) = 0, 'B tidak melihat impor A');
select pg_temp.ok((select count(*) from email_account_map) = 0, 'B tidak melihat pemetaan A');
do $$ begin
  begin
    insert into email_imports (user_id, message_id, status) values ('11111111-1111-1111-1111-111111111111', 'm2', 'needs_review');
    raise exception 'GAGAL: B seharusnya tidak bisa menulis atas nama A';
  exception when insufficient_privilege then raise notice 'OK   B tidak bisa menulis atas nama A';
  end;
end $$;
rollback;
