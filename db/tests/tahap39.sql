-- Tes Tahap 39: log aktivitas ruang (hanya ruang bersama, pelaku, ringkasan, RLS, tidak bisa dimanipulasi app_user).
\set ON_ERROR_STOP on
begin;
create or replace function pg_temp.ok(cond boolean, label text) returns void language plpgsql as $$
begin
  if cond is not true then raise exception 'GAGAL: %', label; end if;
  raise notice 'OK   %', label;
end $$;
create or replace function pg_temp.login(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'app_user', true);
  perform set_config('app.user_id', uid::text, true);
end $$;
-- true bila pernyataan gagal dengan pesan yang cocok pola (subtransaksi: efek sampingnya dibatalkan)
create or replace function pg_temp.raises(stmt text, pat text) returns boolean language plpgsql as $$
begin execute stmt; return false;
exception when others then return sqlerrm like pat; end $$;
create or replace function pg_temp.spend(p_acc uuid, p_amt numeric, p_method text default null, p_pocket uuid default null, p_allow boolean default false)
returns uuid language plpgsql as $$
declare v uuid;
begin
  insert into transactions (account_id, category_id, kind, amount, occurred_at)
  values (p_acc, (select id from categories where kind = 'expense' limit 1), 'expense', p_amt, now()) returning id into v;
  if p_method is not null then perform public.apply_expense_allocation(v, p_method, p_pocket, p_allow); end if;
  return v;
end $$;
create or replace function pg_temp.al(p_acc uuid) returns account_allocations language sql as
$$ select * from account_allocations where account_id = p_acc $$;
create or replace function pg_temp.pb(p_pocket uuid) returns numeric language sql as
$$ select balance from pocket_balances where id = p_pocket $$;

insert into users (id, email, password_hash) values
  ('11111111-1111-1111-1111-111111111111', 'a@test.local', 'x'),
  ('22222222-2222-2222-2222-222222222222', 'b@test.local', 'x'),
  ('33333333-3333-3333-3333-333333333333', 'c@test.local', 'x');
-- pemilik A bekerja sendirian: tidak ada log
select pg_temp.login('11111111-1111-1111-1111-111111111111');
insert into accounts (name, type, initial_balance) values ('BCA', 'bank', 100000);
select pg_temp.ok((select count(*) = 0 from workspace_activity), 'ruang pribadi (tanpa anggota lain): tidak mencatat apa pun');
-- anggota aktif B bergabung ke ruang A (dikelola server; di tes lewat superuser)
reset role;
insert into workspace_members (workspace_id, member_id, role, status) values
  ('11111111-1111-1111-1111-111111111111', '11111111-1111-1111-1111-111111111111', 'owner', 'active'),
  ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222', 'member', 'active');
-- B bertindak atas data A (user = pemilik data, actor = B)
select set_config('role', 'app_user', true), set_config('app.user_id', '11111111-1111-1111-1111-111111111111', true), set_config('app.actor_id', '22222222-2222-2222-2222-222222222222', true);
insert into transactions (account_id, category_id, kind, amount, description, occurred_at)
  values ((select id from accounts where name = 'BCA'), (select id from categories where kind = 'expense' limit 1), 'expense', 25000, 'Kopi', now());
select pg_temp.ok((select count(*) = 1 and bool_and(actor_id = '22222222-2222-2222-2222-222222222222') and bool_and(action = 'insert' and entity = 'transaction') from workspace_activity), 'transaksi baru oleh anggota tercatat dengan pelaku yang benar');
select pg_temp.ok((select summary->>'description' = 'Kopi' and (summary->>'amount')::numeric = 25000 and summary->>'kind' = 'expense' from workspace_activity), 'ringkasan memuat jenis, nominal, deskripsi');
update transactions set note = 'catatan saja' where description = 'Kopi';
select pg_temp.ok((select count(*) = 1 from workspace_activity), 'ubah kolom yang tidak relevan tidak dicatat');
update transactions set amount = 30000 where description = 'Kopi';
select pg_temp.ok((select count(*) = 2 and bool_or(action = 'update') from workspace_activity), 'ubah nominal tercatat sebagai update');
update accounts set name = 'BCA Utama' where name = 'BCA';
select pg_temp.ok((select count(*) = 1 from workspace_activity where entity = 'account' and action = 'update' and summary->>'name' = 'BCA Utama'), 'ubah nama rekening tercatat');
update accounts set sort_order = 5 where name = 'BCA Utama';
select pg_temp.ok((select count(*) = 3 from workspace_activity), 'ubah urutan rekening tidak dicatat');
delete from transactions where description = 'Kopi';
select pg_temp.ok((select count(*) = 4 and bool_or(action = 'delete') from workspace_activity), 'hapus transaksi tercatat');
-- app_user tidak bisa memanipulasi log
select pg_temp.ok(pg_temp.raises($q$insert into workspace_activity (user_id, action, entity, entity_id) values (app_uid(), 'insert', 'account', gen_random_uuid())$q$, '%permission denied%'), 'app_user tidak dapat menulis log');
select pg_temp.ok(pg_temp.raises($q$delete from workspace_activity$q$, '%permission denied%'), 'app_user tidak dapat menghapus log');
-- RLS: pengguna C tidak melihat log A
select pg_temp.login('33333333-3333-3333-3333-333333333333');
select pg_temp.ok((select count(*) = 0 from workspace_activity), 'RLS: pengguna lain tidak melihat log');
-- akun gabungan lama (household_links) juga dihitung
reset role;
insert into household_links (owner_id, member_id, status) values ('33333333-3333-3333-3333-333333333333', '22222222-2222-2222-2222-222222222222', 'active');
select pg_temp.login('33333333-3333-3333-3333-333333333333');
insert into accounts (name, type, initial_balance) values ('Dompet', 'cash', 0);
select pg_temp.ok((select count(*) = 1 from workspace_activity), 'akun gabungan lama (household) juga mencatat');
-- menghapus pemilik tidak gagal karena log
reset role;
delete from users where id = '33333333-3333-3333-3333-333333333333';
select pg_temp.ok((select count(*) = 0 from users where id = '33333333-3333-3333-3333-333333333333') and (select count(*) = 0 from workspace_activity where user_id = '33333333-3333-3333-3333-333333333333'), 'hapus pemilik (cascade) berhasil dan tidak gagal akibat trigger log');
rollback;
\echo TES TAHAP 39 LULUS
