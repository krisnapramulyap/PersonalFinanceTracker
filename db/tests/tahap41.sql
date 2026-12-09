-- Tes Tahap 41: peran 'admin' di workspace_members (migrasi 0036) — diterima, tetap satu pemilik, peran asing ditolak.
\set ON_ERROR_STOP on
begin;
create or replace function pg_temp.ok(cond boolean, label text) returns void language plpgsql as $$
begin
  if cond is not true then raise exception 'GAGAL: %', label; end if;
  raise notice 'OK   %', label;
end $$;
create or replace function pg_temp.raises(stmt text, pat text) returns boolean language plpgsql as $$
begin execute stmt; return false;
exception when others then return sqlerrm like pat; end $$;
insert into users (id, email, password_hash) values
  ('11111111-1111-1111-1111-111111111111', 'a@test.local', 'x'),
  ('22222222-2222-2222-2222-222222222222', 'b@test.local', 'x'),
  ('33333333-3333-3333-3333-333333333333', 'c@test.local', 'x');
insert into workspace_members (workspace_id, member_id, role, status) values
  ('11111111-1111-1111-1111-111111111111', '11111111-1111-1111-1111-111111111111', 'owner', 'active'),
  ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222', 'admin', 'active'),
  ('11111111-1111-1111-1111-111111111111', '33333333-3333-3333-3333-333333333333', 'member', 'active');
select pg_temp.ok((select count(*) = 1 from workspace_members where role = 'admin'), 'peran admin diterima');
update workspace_members set role = 'member' where member_id = '22222222-2222-2222-2222-222222222222';
update workspace_members set role = 'admin' where member_id = '33333333-3333-3333-3333-333333333333';
select pg_temp.ok((select count(*) = 1 from workspace_members where role = 'admin' and member_id = '33333333-3333-3333-3333-333333333333'), 'peran bisa diangkat / diturunkan');
select pg_temp.ok(pg_temp.raises($$update workspace_members set role = 'owner' where member_id = '22222222-2222-2222-2222-222222222222'$$, '%one_owner%'), 'tetap hanya satu pemilik per ruang');
select pg_temp.ok(pg_temp.raises($$update workspace_members set role = 'superadmin' where member_id = '22222222-2222-2222-2222-222222222222'$$, '%role_check%'), 'peran di luar owner/admin/member ditolak');
rollback;
\echo TES TAHAP 41 LULUS
