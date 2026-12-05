-- Tes onboarding (akun baru = tur, akun lama tidak) dan housekeeping (pembersihan baris sementara).
\set ON_ERROR_STOP on
create or replace function pg_temp.ok(c boolean, m text) returns void language plpgsql as $$ begin if c then raise notice 'OK   %', m; else raise exception 'GAGAL: %', m; end if; end $$;
begin;
insert into users (id, email, password_hash) values ('00000000-0000-0000-0000-0000000000b1', 'hk@t.test', 'x');
insert into profiles (id) values ('00000000-0000-0000-0000-0000000000b1') on conflict do nothing;
select pg_temp.ok((select tour_state from profiles where id = '00000000-0000-0000-0000-0000000000b1') = 'new', 'profil baru: tur pengenalan = new');
select pg_temp.ok((select checklist_hidden from profiles where id = '00000000-0000-0000-0000-0000000000b1') = false, 'daftar langkah awal tampil secara default');

insert into sessions (token_hash, user_id, expires_at) values ('old', '00000000-0000-0000-0000-0000000000b1', now() - interval '1 day'), ('live', '00000000-0000-0000-0000-0000000000b1', now() + interval '1 day');
insert into auth_attempts (key, created_at) values ('k', now() - interval '3 days'), ('k', now());
insert into password_reset_tokens (token_hash, user_id, expires_at) values ('t1', '00000000-0000-0000-0000-0000000000b1', now() - interval '3 days'), ('t2', '00000000-0000-0000-0000-0000000000b1', now() + interval '1 hour');
insert into reminders (user_id, type, title, due_date, is_read, created_at) values
  ('00000000-0000-0000-0000-0000000000b1', 'bill', 'lama dibaca', current_date, true, now() - interval '90 days'),
  ('00000000-0000-0000-0000-0000000000b1', 'bill', 'baru', current_date + 1, false, now());
select public.housekeeping();
select pg_temp.ok((select count(*) from sessions where token_hash in ('old', 'live')) = 1 and exists (select 1 from sessions where token_hash = 'live'), 'sesi kedaluwarsa dihapus, sesi aktif tetap');
select pg_temp.ok((select count(*) from auth_attempts where key = 'k') = 1, 'percobaan login lama dihapus');
select pg_temp.ok((select count(*) from password_reset_tokens where token_hash in ('t1', 't2')) = 1, 'token reset kedaluwarsa dihapus, yang aktif tetap');
select pg_temp.ok((select count(*) from reminders where title in ('lama dibaca', 'baru')) = 1, 'pengingat lama yang sudah dibaca dihapus, yang baru tetap');
do $$ begin set local role app_user; perform public.housekeeping(); raise exception 'seharusnya ditolak'; exception when insufficient_privilege then null; end $$;
select pg_temp.ok(true, 'app_user tidak boleh menjalankan housekeeping');
rollback;
