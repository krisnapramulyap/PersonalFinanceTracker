-- Tes Tahap 35: budget_progress_window — jendela gajian, rollover (hanya sisa positif), isolasi, kolom profil.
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
insert into accounts (name, type, initial_balance) values ('BCA', 'bank', 50000000), ('Mandiri', 'bank', 1000000);
create temp table ctx as select (select id from categories where kind = 'expense' order by name limit 1) as c1, (select id from categories where kind = 'expense' order by name offset 1 limit 1) as c2;
grant all on ctx to app_user;
-- anggaran: label 2025-11 (periode gajian 25 Nov–24 Des) dan label 2025-10 (25 Okt–24 Nov)
insert into budgets (category_id, month, amount) values ((select c1 from ctx), '2025-10-01', 1000000), ((select c1 from ctx), '2025-11-01', 1000000), ((select c2 from ctx), '2025-10-01', 500000), ((select c2 from ctx), '2025-11-01', 500000);
create or replace function pg_temp.exp(p_cat uuid, p_amt numeric, p_at timestamptz) returns void language sql as
$$ insert into transactions (account_id, category_id, kind, amount, occurred_at) values ((select id from accounts where name = 'BCA'), p_cat, 'expense', p_amt, p_at) $$;
-- periode lalu (25 Okt–24 Nov): c1 terpakai 700rb (sisa 300rb), c2 terpakai 800rb (lebih 300rb)
select pg_temp.exp((select c1 from ctx), 700000, '2025-10-26 10:00+07');
select pg_temp.exp((select c2 from ctx), 800000, '2025-11-24 23:30+07');
-- periode ini (25 Nov–24 Des): c1 terpakai 400rb di 25 Nov 00:30 (masuk), 100rb di 24 Nov 23:59 (periode lalu), 50rb di 25 Des (periode berikutnya)
select pg_temp.exp((select c1 from ctx), 400000, '2025-11-25 00:30+07');
select pg_temp.exp((select c1 from ctx), 100000, '2025-11-24 23:59+07');
select pg_temp.exp((select c1 from ctx), 50000, '2025-12-25 00:10+07');
-- transfer & pembayaran kartu bukan pengeluaran: tidak ikut
select public.create_transfer((select id from accounts where name = 'BCA'), (select id from accounts where name = 'Mandiri'), 900000, 0, '2025-11-30 10:00+07', null, null, null, 'manual');

create temp table res as select
  public.budget_progress_window('2025-11-01', '2025-11-25', '2025-12-25', '2025-10-01', '2025-10-25', '2025-11-25', false, 'Asia/Jakarta') as nr,
  public.budget_progress_window('2025-11-01', '2025-11-25', '2025-12-25', '2025-10-01', '2025-10-25', '2025-11-25', true, 'Asia/Jakarta') as rr;
grant all on res to app_user;
select pg_temp.ok((select (nr->>'total_spent')::numeric = 400000 from res), 'jendela gajian: hanya 25 Nov 00:00 – 24 Des 23:59 (batas tengah malam WIB tepat)');
select pg_temp.ok((select nr->>'period_start' = '2025-11-25' and nr->>'period_end' = '2025-12-24' from res), 'period_start/period_end dilaporkan');
select pg_temp.ok((select (nr->>'total_budget')::numeric = 1500000 and (nr->>'total_carry')::numeric = 0 from res), 'tanpa rollover: batas = anggaran dasar');
-- c1: sisa lalu = 1.000.000 - (700.000 + 100.000 [24 Nov 23:59 masuk periode lalu]) = 200.000; c2: lebih → 0 carry
select pg_temp.ok((select (rr->>'total_carry')::numeric = 200000 and (rr->>'total_budget')::numeric = 1700000 from res), 'rollover: hanya sisa positif dibawa (200rb), kelebihan belanja tidak dikurangkan');
select pg_temp.ok((select (rr->>'total_spent')::numeric = 400000 from res), 'rollover tidak mengubah pengeluaran');
select pg_temp.ok((select every((x->>'limit')::numeric = (x->>'amount')::numeric + (x->>'carry')::numeric) from res, jsonb_array_elements(rr->'budgets') x), 'limit = amount + carry untuk tiap anggaran');
select pg_temp.ok(pg_temp.raises($q$select public.budget_progress_window('2025-11-01', '2025-12-25', '2025-11-25', '2025-10-01', '2025-10-25', '2025-11-25', false)$q$, '%Periode tidak valid%'), 'jendela terbalik ditolak');
-- fungsi lama tetap sama untuk bulan kalender
select pg_temp.ok((public.budget_progress('2025-11-01', 'Asia/Jakarta')->>'total_spent')::numeric = 1300000, 'budget_progress lama (kalender November: 800rb + 100rb + 400rb) tetap berfungsi');

-- kolom profil
update profiles set period_mode = 'payday', payday_day = 25 where id = '11111111-1111-1111-1111-111111111111';
select pg_temp.ok((select period_mode = 'payday' and payday_day = 25 and budget_rollover = false from profiles), 'profil menyimpan mode gajian (rollover default mati)');
select pg_temp.ok(pg_temp.raises($q$update profiles set period_mode = 'payday', payday_day = null$q$, '%profiles_payday_chk%'), 'mode gajian tanpa tanggal ditolak');
select pg_temp.ok(pg_temp.raises($q$update profiles set payday_day = 32$q$, '%check%'), 'tanggal gajian > 31 ditolak');
select pg_temp.ok(pg_temp.raises($q$update profiles set period_mode = 'weekly'$q$, '%check%'), 'mode tak dikenal ditolak');

-- isolasi: pengguna lain tidak melihat data dan tidak terpengaruh
select pg_temp.login('22222222-2222-2222-2222-222222222222');
select pg_temp.ok((select (public.budget_progress_window('2025-11-01', '2025-11-25', '2025-12-25', '2025-10-01', '2025-10-25', '2025-11-25', true)->>'total_spent')::numeric) = 0 and (select period_mode = 'month' from profiles), 'RLS: pengguna lain tanpa data & tanpa preferensi pengguna pertama');
rollback;
\echo TES TAHAP 35 LULUS
