-- Ringkasan harian: "Hari ini: keluar Rp X, masuk Rp Y". Opt-in (notification_prefs.daily_summary), dikirim lewat pengingat + push
-- saat cron harian berjalan (setelah pukul 19.00 waktu pengguna) dan hanya bila hari ini ada pemasukan/pengeluaran.
-- Hanya kind income/expense yang dihitung (transfer & utang/piutang bukan pemasukan/pengeluaran).

do $$
declare c text;
begin
  select conname into c from pg_constraint
   where conrelid = 'public.reminders'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%daily_log%';
  if c is not null then execute format('alter table public.reminders drop constraint %I', c); end if;
end $$;
alter table public.reminders add constraint reminders_type_check
  check (type in ('bill', 'subscription', 'debt', 'budget', 'savings', 'daily_log', 'daily_summary'));

create or replace function public.generate_daily_summary(p_today date default null, p_hour int default null)
returns int language plpgsql set search_path = public as $$
declare
  v_uid   uuid := public.app_uid();
  v_tz    text;
  v_prefs jsonb;
  v_today date;
  v_hour  int;
  v_lang  text;
  v_exp   numeric;
  v_inc   numeric;
  v_cnt   int;
  v_c     int := 0;
begin
  if v_uid is null then raise exception 'Tidak terautentikasi'; end if;
  select timezone, notification_prefs into v_tz, v_prefs from profiles where id = v_uid;
  v_tz := coalesce(v_tz, 'Asia/Jakarta');
  v_prefs := coalesce(v_prefs, '{}'::jsonb);
  if not coalesce((v_prefs ->> 'daily_summary')::boolean, false) then return 0; end if;
  v_today := coalesce(p_today, (now() at time zone v_tz)::date);
  v_hour  := coalesce(p_hour, extract(hour from (now() at time zone v_tz))::int);
  if v_hour < 19 then return 0; end if;
  v_lang := public.user_lang();

  select coalesce(sum(amount) filter (where kind = 'expense'), 0), coalesce(sum(amount) filter (where kind = 'income'), 0), count(*)
    into v_exp, v_inc, v_cnt
    from transactions
   where user_id = v_uid and kind in ('income', 'expense') and (occurred_at at time zone v_tz)::date = v_today;
  if v_cnt = 0 then return 0; end if;

  insert into reminders (user_id, type, title, message, due_date, ref_id)
  values (v_uid, 'daily_summary',
          case when v_lang = 'en' then 'Today''s summary' else 'Ringkasan hari ini' end,
          case when v_lang = 'en'
               then 'Spent Rp' || public.fmt_money(v_exp, v_lang) || ' · Income Rp' || public.fmt_money(v_inc, v_lang) || ' (' || v_cnt || ' transaction(s))'
               else 'Keluar Rp' || public.fmt_money(v_exp, v_lang) || ' · Masuk Rp' || public.fmt_money(v_inc, v_lang) || ' (' || v_cnt || ' transaksi)' end,
          v_today, null)
  on conflict do nothing;
  get diagnostics v_c = row_count;
  return v_c;
end $$;
revoke execute on function public.generate_daily_summary(date, int) from public;
grant execute on function public.generate_daily_summary(date, int) to app_user;

-- cron lintas pengguna: ikut membuat ringkasan harian
create or replace function public.generate_all_reminders(p_today date default null)
returns int language plpgsql set search_path = public as $$
declare
  u uuid;
  n int := 0;
begin
  for u in select id from users loop
    perform set_config('app.user_id', u::text, true);
    n := n + public.generate_reminders(p_today) + public.generate_daily_summary(p_today);
  end loop;
  perform set_config('app.user_id', '', true);
  delete from reminders where created_at < now() - interval '180 days' or (is_read and created_at < now() - interval '60 days');
  return n;
end $$;
revoke execute on function public.generate_all_reminders(date) from public, app_user;
