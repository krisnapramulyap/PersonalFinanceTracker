-- Tes Tahap 36: preferensi mode pelacakan dan tata letak dasbor (default, constraint, isolasi).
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
select pg_temp.ok((select tracking_mode = 'advanced' and enabled_modules = '{}'::jsonb and dashboard_widgets is null from profiles), 'default: advanced, tanpa modul manual, tata letak bawaan (perilaku lama)');
insert into accounts (name, type, initial_balance) values ('BCA', 'bank', 100000);
update profiles set tracking_mode = 'simple', enabled_modules = '{"investments": true}', dashboard_widgets = '[{"id":"recent","visible":true}]';
select pg_temp.ok((select tracking_mode = 'simple' and enabled_modules->>'investments' = 'true' from profiles), 'mode dan modul manual tersimpan');
select pg_temp.ok((select balance = 100000 from account_balances where name = 'BCA') and (select count(*) from accounts where name = 'BCA') = 1, 'berganti mode tidak mengubah data keuangan');
select pg_temp.ok(pg_temp.raises($q$update profiles set tracking_mode = 'pro'$q$, '%check%'), 'mode tidak dikenal ditolak');
select pg_temp.ok(pg_temp.raises($q$update profiles set enabled_modules = '[]'::jsonb$q$, '%check%'), 'modul manual harus objek');
select pg_temp.ok(pg_temp.raises($q$update profiles set dashboard_widgets = '{}'::jsonb$q$, '%check%'), 'tata letak dasbor harus larik');
select pg_temp.login('22222222-2222-2222-2222-222222222222');
select pg_temp.ok((select tracking_mode = 'advanced' from profiles) and (select count(*) from profiles) = 1, 'RLS: pengguna lain tidak terpengaruh dan hanya melihat profilnya');
rollback;
\echo TES TAHAP 36 LULUS
