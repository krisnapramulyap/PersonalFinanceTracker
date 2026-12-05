-- Tes akun gabungan: satu pasangan per pemilik, tidak ada rantai, tidak bisa diakses app_user.
\set ON_ERROR_STOP on
create or replace function pg_temp.ok(c boolean, m text) returns void language plpgsql as $$ begin if c then raise notice 'OK   %', m; else raise exception 'GAGAL: %', m; end if; end $$;
begin;
insert into users (id, email, password_hash) values
  ('00000000-0000-0000-0000-0000000000a1', 'a@t.test', 'x'), ('00000000-0000-0000-0000-0000000000a2', 'b@t.test', 'x'),
  ('00000000-0000-0000-0000-0000000000a3', 'c@t.test', 'x'), ('00000000-0000-0000-0000-0000000000a4', 'd@t.test', 'x');
insert into household_links (owner_id, member_id) values ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a2');
select pg_temp.ok((select status from household_links) = 'pending', 'undangan baru berstatus pending (butuh persetujuan)');

savepoint s1;
do $$ begin insert into household_links (owner_id, member_id) values ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a3');
  raise exception 'seharusnya gagal'; exception when unique_violation then null; end $$;
select pg_temp.ok(true, 'satu pemilik hanya satu pasangan');
do $$ begin insert into household_links (owner_id, member_id) values ('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000a2');
  raise exception 'seharusnya gagal'; exception when unique_violation then null; end $$;
select pg_temp.ok(true, 'satu pasangan hanya satu rumah tangga');
do $$ begin insert into household_links (owner_id, member_id) values ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a3');
  raise exception 'seharusnya gagal'; exception when others then if sqlerrm like 'seharusnya%' then raise; end if; end $$;
select pg_temp.ok(true, 'pasangan tidak bisa jadi pemilik tautan lain (tanpa rantai akses)');
do $$ begin insert into household_links (owner_id, member_id) values ('00000000-0000-0000-0000-0000000000a4', '00000000-0000-0000-0000-0000000000a4');
  raise exception 'seharusnya gagal'; exception when check_violation then null; end $$;
select pg_temp.ok(true, 'tidak bisa menautkan diri sendiri');

do $$ begin set local role app_user; perform 1 from household_links; raise exception 'seharusnya ditolak'; exception when insufficient_privilege then null; end $$;
select pg_temp.ok(true, 'app_user tidak dapat membaca household_links');
rollback;
