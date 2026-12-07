-- Tes Tahap 26: data kartu kredit (hanya rekening 'credit', RLS, tidak memengaruhi saldo/kekayaan bersih).
\set ON_ERROR_STOP on
begin;
create or replace function pg_temp.ok(cond boolean, label text) returns void language plpgsql as $$
begin if not cond then raise exception 'GAGAL: %', label; end if; raise notice 'OK   %', label; end $$;
create or replace function pg_temp.login(uid uuid) returns void language plpgsql as $$
begin perform set_config('role', 'app_user', true); perform set_config('app.user_id', uid::text, true); end $$;
insert into users (id, email, password_hash) values ('11111111-1111-1111-1111-111111111111', 'a@test.local', 'x'), ('22222222-2222-2222-2222-222222222222', 'b@test.local', 'x');
select pg_temp.login('11111111-1111-1111-1111-111111111111');
delete from accounts;
insert into accounts (name, type, initial_balance) values ('Kartu', 'credit', 0), ('BCA', 'bank', 1000000);
create temp table ids as select (select id from accounts where name='Kartu') cc, (select id from accounts where name='BCA') bca;

select (public.net_worth()->>'net_worth')::numeric as nw_before \gset
insert into credit_card_details (account_id, credit_limit, statement_day, due_day, annual_fee, interest_rate_pct) select cc, 10000000, 25, 12, 300000, 2.25 from ids;
select pg_temp.ok((select credit_limit from credit_card_details) = 10000000 and (select due_day from credit_card_details) = 12, 'data kartu tersimpan');
select pg_temp.ok((public.net_worth()->>'net_worth')::numeric = :nw_before, 'limit tidak memengaruhi kekayaan bersih');
select pg_temp.ok((select balance from account_balances where name = 'Kartu') = 0, 'limit tidak memengaruhi saldo kartu');

do $$ begin
  begin insert into credit_card_details (account_id) select bca from ids; raise exception 'GAGAL: data kartu pada rekening bank seharusnya ditolak';
  exception when check_violation then raise notice 'OK   data kartu pada rekening non-kredit ditolak'; end;
end $$;
do $$ begin
  begin update credit_card_details set statement_day = 32; raise exception 'GAGAL: tanggal 32 seharusnya ditolak';
  exception when check_violation then raise notice 'OK   tanggal di luar 1..31 ditolak'; end;
end $$;
do $$ begin
  begin update credit_card_details set status = 'hilang'; raise exception 'GAGAL: status asing seharusnya ditolak';
  exception when check_violation then raise notice 'OK   status tidak dikenal ditolak'; end;
end $$;
select pg_temp.ok((select sync_seq from credit_card_details) is not null, 'punya sync_seq');
select pg_temp.login('22222222-2222-2222-2222-222222222222');
select pg_temp.ok((select count(*) from credit_card_details) = 0, 'pengguna lain tidak melihat data kartu');
select pg_temp.login('11111111-1111-1111-1111-111111111111');
delete from accounts where name = 'Kartu';
select pg_temp.ok((select count(*) from credit_card_details) = 0, 'hapus rekening menghapus data kartu (cascade)');
select pg_temp.ok((select count(*) from sync_tombstones where table_name = 'credit_card_details') = 1, 'hapus menghasilkan tombstone');
rollback;
