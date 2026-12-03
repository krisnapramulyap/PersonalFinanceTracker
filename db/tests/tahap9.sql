-- Tes Tahap 9: langganan push.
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
insert into users (id, email, password_hash) values
  ('11111111-1111-1111-1111-111111111111', 'a@test.local', 'x'),
  ('22222222-2222-2222-2222-222222222222', 'b@test.local', 'x');

select pg_temp.login('11111111-1111-1111-1111-111111111111');
select public.save_push_subscription('https://push.example/ep1', 'p256dh-key-aaaa', 'auth-key-aaaa', 'UA');
select pg_temp.ok((select count(*) from push_subscriptions) = 1, 'langganan tersimpan');
select public.save_push_subscription('https://push.example/ep1', 'p256dh-key-bbbb', 'auth-key-bbbb', 'UA');
select pg_temp.ok((select count(*) from push_subscriptions) = 1 and (select p256dh from push_subscriptions) = 'p256dh-key-bbbb', 'endpoint sama diperbarui, tidak ganda');

-- pengguna lain tidak melihat; perangkat yang sama berpindah akun
select pg_temp.login('22222222-2222-2222-2222-222222222222');
select pg_temp.ok((select count(*) from push_subscriptions) = 0, 'RLS: langganan user lain tidak terlihat');
select public.save_push_subscription('https://push.example/ep1', 'p256dh-key-cccc', 'auth-key-cccc', 'UA');
select pg_temp.ok((select count(*) from push_subscriptions) = 1, 'perangkat berpindah ke akun yang sedang masuk');
select pg_temp.login('11111111-1111-1111-1111-111111111111');
select pg_temp.ok((select count(*) from push_subscriptions) = 0, 'akun lama tidak lagi memilikinya');

-- batas 10 perangkat
do $$ begin
  for i in 1..12 loop
    perform public.save_push_subscription('https://push.example/d' || i, 'p256dh-key-' || i || '-xxxx', 'auth-key-' || i || '-xxxx', 'UA');
    perform pg_sleep(0.002);
  end loop;
end $$;
select pg_temp.ok((select count(*) from push_subscriptions) = 10, 'maksimal 10 perangkat per akun');

-- hapus sendiri
delete from push_subscriptions where id = (select id from push_subscriptions limit 1);
select pg_temp.ok((select count(*) from push_subscriptions) = 9, 'hapus langganan sendiri');

-- tanpa login ditolak
reset role;
select set_config('app.user_id', '', true);
select pg_temp.login('11111111-1111-1111-1111-111111111111');
select set_config('app.user_id', '', true);
do $$ begin
  perform public.save_push_subscription('https://push.example/x', 'p256dh-key-xxxx', 'auth-key-xxxx', null);
  raise exception 'GAGAL: seharusnya ditolak tanpa login';
exception when others then
  if sqlerrm like 'GAGAL%' then raise; end if;
  raise notice 'OK   tanpa login ditolak';
end $$;
rollback;
\echo TES TAHAP 9 LULUS
