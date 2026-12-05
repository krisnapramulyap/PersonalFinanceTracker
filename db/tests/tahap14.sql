-- Tes "dicatat oleh" (created_by) dan izin akun gabungan.
\set ON_ERROR_STOP on
create or replace function pg_temp.ok(c boolean, m text) returns void language plpgsql as $$ begin if c then raise notice 'OK   %', m; else raise exception 'GAGAL: %', m; end if; end $$;
begin;
insert into users (id, email, password_hash) values
  ('00000000-0000-0000-0000-0000000000c1', 'own@t.test', 'x'), ('00000000-0000-0000-0000-0000000000c2', 'mem@t.test', 'x'), ('00000000-0000-0000-0000-0000000000c3', 'str@t.test', 'x');
insert into profiles (id, full_name) values ('00000000-0000-0000-0000-0000000000c1', 'Suami'), ('00000000-0000-0000-0000-0000000000c2', 'Istri'), ('00000000-0000-0000-0000-0000000000c3', 'Asing')
  on conflict (id) do update set full_name = excluded.full_name;
insert into household_links (owner_id, member_id, status, permissions) values ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000c2', 'pending', '{"budgets":"view"}');

-- sebagai pasangan (actor) yang bekerja di data pemilik
select set_config('app.user_id', '00000000-0000-0000-0000-0000000000c1', true), set_config('app.actor_id', '00000000-0000-0000-0000-0000000000c2', true);
set local role app_user;
select pg_temp.ok(public.household_member_name('00000000-0000-0000-0000-0000000000c2') is null, 'undangan belum disetujui: nama pencatat tidak ditampilkan');
reset role;
update household_links set status = 'active';
set local role app_user;
select pg_temp.ok(public.household_member_name('00000000-0000-0000-0000-0000000000c2') = 'Istri', 'setelah aktif: nama pasangan terbaca');
select pg_temp.ok(public.household_member_name('00000000-0000-0000-0000-0000000000c1') = 'Suami', 'nama pemilik terbaca');
select pg_temp.ok(public.household_member_name('00000000-0000-0000-0000-0000000000c3') is null, 'orang lain tidak bisa dibaca lewat fungsi ini');

insert into accounts (name, type, initial_balance) values ('Kas', 'cash', 0);
insert into transactions (account_id, kind, amount, occurred_at) select id, 'income', 1000, now() from accounts where name = 'Kas';
select pg_temp.ok((select created_by from transactions limit 1) = '00000000-0000-0000-0000-0000000000c2', 'created_by = pelaku (pasangan), bukan pemilik data');
select pg_temp.ok((select user_id from transactions limit 1) = '00000000-0000-0000-0000-0000000000c1', 'data tetap milik pemilik');
select pg_temp.ok((select created_by_name from transaction_details limit 1) = 'Istri', 'transaction_details menampilkan created_by_name');
reset role;

-- tanpa akun gabungan: nama tidak ditampilkan
delete from household_links;
select set_config('app.user_id', '00000000-0000-0000-0000-0000000000c1', true), set_config('app.actor_id', '00000000-0000-0000-0000-0000000000c1', true);
set local role app_user;
select pg_temp.ok((select created_by_name from transaction_details limit 1) is null, 'tanpa akun gabungan: created_by_name kosong');
reset role;
do $$ begin insert into household_links (owner_id, member_id, permissions) values ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000c2', '[1]'::jsonb);
  raise exception 'seharusnya gagal'; exception when check_violation then null; end $$;
select pg_temp.ok(true, 'permissions harus berupa objek JSON');
rollback;
