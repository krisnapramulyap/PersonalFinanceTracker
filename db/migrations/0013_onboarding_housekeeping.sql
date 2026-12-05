-- Onboarding: tur pengenalan untuk akun baru + daftar "langkah awal". Akun yang sudah ada dianggap sudah paham (tur tidak muncul).
alter table public.profiles add column tour_state text not null default 'seen' check (tour_state in ('new', 'seen'));
alter table public.profiles add column checklist_hidden boolean not null default false;
alter table public.profiles alter column tour_state set default 'new';

-- Kebersihan penyimpanan: baris sementara yang tidak berguna lagi dihapus rutin (dipanggil dari cron) agar tabel tetap kecil dan cepat.
create or replace function public.housekeeping() returns jsonb
language plpgsql security definer set search_path = public as $$
declare s int; a int; r int; t int;
begin
  delete from sessions where expires_at < now();                         get diagnostics s = row_count;
  delete from auth_attempts where created_at < now() - interval '1 day'; get diagnostics a = row_count;
  delete from password_reset_tokens where expires_at < now() - interval '1 day' or used_at < now() - interval '1 day'; get diagnostics t = row_count;
  delete from reminders where created_at < now() - interval '180 days' or (is_read and created_at < now() - interval '60 days'); get diagnostics r = row_count;
  return jsonb_build_object('sessions', s, 'auth_attempts', a, 'reset_tokens', t, 'reminders', r);
end $$;
revoke execute on function public.housekeeping() from public, app_user;
