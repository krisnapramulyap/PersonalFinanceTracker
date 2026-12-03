-- Tes Tahap 8: dwibahasa di sisi database.
\set ON_ERROR_STOP on
begin;
create or replace function pg_temp.ok(cond boolean, label text) returns void language plpgsql as $$
begin
  if not cond then raise exception 'GAGAL: %', label; end if;
  raise notice 'OK   %', label;
end $$;
create or replace function pg_temp.login(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'app_user', true);
  perform set_config('app.user_id', uid::text, true);
end $$;

insert into users (id, email, password_hash) values ('11111111-1111-1111-1111-111111111111', 'a@test.local', 'x');
select pg_temp.ok((select count(*) from categories where default_key is not null) = 20, '20 kategori bawaan punya default_key');
select pg_temp.ok(exists (select 1 from categories where default_key = 'expense.admin_fee' and name = 'Biaya Admin'), 'default Indonesia');

select pg_temp.login('11111111-1111-1111-1111-111111111111');
update categories set name = 'Makan Siang' where default_key = 'expense.food';
select public.localize_defaults('en');
select pg_temp.ok(exists (select 1 from categories where default_key = 'expense.admin_fee' and name = 'Admin Fee'), 'kategori dilokalkan ke Inggris');
select pg_temp.ok(exists (select 1 from categories where default_key = 'expense.food' and name = 'Makan Siang'), 'nama buatan pengguna tidak disentuh');
select pg_temp.ok(exists (select 1 from accounts where type = 'cash' and name = 'Cash'), 'rekening tunai dilokalkan');
select pg_temp.ok(public.fmt_money(450000, 'en') = '450,000' and public.fmt_money(450000, 'id') = '450.000', 'format uang per bahasa');

select public.localize_defaults('id');
select pg_temp.ok(exists (select 1 from categories where default_key = 'expense.admin_fee' and name = 'Biaya Admin'), 'kembali ke Indonesia');
rollback;
\echo TES TAHAP 8 LULUS
