-- Tes Tahap 38: aturan transaksi (batasan, isolasi RLS, set null saat kategori/rekening dihapus).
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

insert into users (id, email, password_hash) values ('11111111-1111-1111-1111-111111111111', 'a@test.local', 'x'), ('22222222-2222-2222-2222-222222222222', 'b@test.local', 'x');
select pg_temp.login('11111111-1111-1111-1111-111111111111');
insert into accounts (name, type, initial_balance) values ('BCA', 'bank', 100000);
insert into categories (name, kind) values ('Ngopi', 'expense');
insert into transaction_rules (name, match_text, set_category_id, set_account_id)
  select 'Kopi', 'kopi', (select id from categories where name = 'Ngopi'), (select id from accounts where name = 'BCA');
select pg_temp.ok((select count(*) = 1 and bool_and(priority = 100) and bool_and(is_active) from transaction_rules), 'aturan tersimpan dengan bawaan prioritas 100 dan aktif');
select pg_temp.ok(pg_temp.raises($q$insert into transaction_rules (name, set_note) values ('x', 'n')$q$, '%check%'), 'wajib ada minimal satu syarat');
select pg_temp.ok(pg_temp.raises($q$insert into transaction_rules (name, match_text) values ('x', 'kopi')$q$, '%check%'), 'wajib ada minimal satu hasil');
select pg_temp.ok(pg_temp.raises($q$insert into transaction_rules (name, min_amount, max_amount, set_note) values ('x', 10, 5, 'n')$q$, '%check%'), 'minimum tidak boleh melebihi maksimum');
select pg_temp.ok(pg_temp.raises($q$insert into transaction_rules (name, match_kind, set_note) values ('x', 'transfer', 'n')$q$, '%check%'), 'jenis hanya expense/income');
select pg_temp.ok(pg_temp.raises($q$insert into transaction_rules (name, match_text, set_category_id) values ('x', 'a', gen_random_uuid())$q$, '%foreign key%'), 'kategori harus ada dan milik pengguna');
select pg_temp.ok((select balance = 100000 from account_balances where name = 'BCA'), 'aturan tidak mengubah saldo/transaksi');
update accounts set is_active = false where name = 'BCA';
delete from categories where name = 'Ngopi';
select pg_temp.ok((select set_category_id is null and set_account_id is not null from transaction_rules), 'kategori dihapus → saran kategori dikosongkan, aturan tetap');
select id as other_acc from accounts where name = 'BCA' \gset
select pg_temp.login('22222222-2222-2222-2222-222222222222');
select pg_temp.ok((select count(*) = 0 from transaction_rules), 'RLS: pengguna lain tidak melihat aturan');
select pg_temp.ok(pg_temp.raises('insert into transaction_rules (name, match_text, set_account_id) values (''x'', ''a'', ''' || :'other_acc' || ''')', '%foreign key%'), 'rekening pengguna lain tidak dapat dirujuk');
rollback;
\echo TES TAHAP 38 LULUS
