-- Tahap 6: pembuatan pengingat (notifikasi dalam aplikasi).
-- Pengingat dibuat idempoten (indeks unik reminders_dedupe_uq) sehingga boleh dipanggil berulang kali.

-- Format rupiah dengan pemisah ribuan titik (tidak bergantung pada locale server)
create or replace function public.fmt_idr(n numeric) returns text language sql immutable as
$$ select replace(to_char(round(n), 'FM999,999,999,999,990'), ',', '.') $$;
grant execute on function public.fmt_idr(numeric) to app_user;

create or replace function public.generate_reminders(p_today date default null)
returns int language plpgsql set search_path = public as $$
declare
  v_uid    uuid := public.app_uid();
  v_tz     text;
  v_prefs  jsonb;
  v_today  date;
  v_hour   int;
  v_month  date;
  v_n      int := 0;
  v_c      int;
begin
  if v_uid is null then raise exception 'Tidak terautentikasi'; end if;
  select timezone, notification_prefs into v_tz, v_prefs from profiles where id = v_uid;
  v_tz := coalesce(v_tz, 'Asia/Jakarta');
  v_prefs := coalesce(v_prefs, '{}'::jsonb);
  v_today := coalesce(p_today, (now() at time zone v_tz)::date);
  v_hour  := extract(hour from (now() at time zone v_tz))::int;
  v_month := date_trunc('month', v_today)::date;

  -- Tagihan & cicilan (pakai remind_days_before milik tagihan)
  if coalesce((v_prefs ->> 'bills')::boolean, true) then
    insert into reminders (user_id, type, title, message, due_date, ref_id)
    select v_uid, 'bill', b.name,
           case when b.next_due_date < v_today then 'Terlambat ' || (v_today - b.next_due_date) || ' hari'
                when b.next_due_date = v_today then 'Jatuh tempo hari ini'
                else 'Jatuh tempo ' || (b.next_due_date - v_today) || ' hari lagi' end
             || ' · Rp' || public.fmt_idr(b.amount),
           b.next_due_date, b.id
      from bills b
     where b.user_id = v_uid and b.is_active and b.next_due_date <= v_today + b.remind_days_before
    on conflict do nothing;
    get diagnostics v_c = row_count; v_n := v_n + v_c;

    insert into reminders (user_id, type, title, message, due_date, ref_id)
    select v_uid, 'subscription', s.name,
           case when s.next_payment_date < v_today then 'Terlambat ' || (v_today - s.next_payment_date) || ' hari'
                when s.next_payment_date = v_today then 'Ditagih hari ini'
                else 'Ditagih ' || (s.next_payment_date - v_today) || ' hari lagi' end
             || ' · Rp' || public.fmt_idr(s.amount),
           s.next_payment_date, s.id
      from subscriptions s
     where s.user_id = v_uid and s.is_active and not s.auto_record and s.next_payment_date <= v_today + s.remind_days_before
    on conflict do nothing;
    get diagnostics v_c = row_count; v_n := v_n + v_c;
  end if;

  -- Utang & piutang yang belum lunas dan punya jatuh tempo
  if coalesce((v_prefs ->> 'debts')::boolean, true) then
    insert into reminders (user_id, type, title, message, due_date, ref_id)
    select v_uid, 'debt',
           case d.direction when 'payable' then 'Utang ke ' || d.person_name else 'Piutang dari ' || d.person_name end,
           case when d.due_date < v_today then 'Terlambat ' || (v_today - d.due_date) || ' hari'
                when d.due_date = v_today then 'Jatuh tempo hari ini'
                else 'Jatuh tempo ' || (d.due_date - v_today) || ' hari lagi' end
             || ' · sisa Rp' || public.fmt_idr(d.remaining_amount),
           d.due_date, d.id
      from debt_balances d
     where d.user_id = v_uid and d.status <> 'paid' and d.remaining_amount > 0 and d.due_date is not null
       and d.due_date <= v_today + coalesce((v_prefs ->> 'days_before')::int, 3)
    on conflict do nothing;
    get diagnostics v_c = row_count; v_n := v_n + v_c;
  end if;

  -- Anggaran bulan ini: peringatan di 80% dan saat terlampaui.
  -- Kunci dedupe memakai due_date: awal bulan = peringatan 80%, awal bulan + 1 hari = terlampaui.
  if coalesce((v_prefs ->> 'budgets')::boolean, true) then
    insert into reminders (user_id, type, title, message, due_date, ref_id)
    select v_uid, 'budget', x.name,
           case when x.spent >= x.amount then 'Anggaran terlampaui: Rp' || public.fmt_idr(x.spent) || ' dari Rp' || public.fmt_idr(x.amount)
                else 'Sudah terpakai ' || floor(x.spent * 100 / x.amount) || '% (Rp' || public.fmt_idr(x.spent) || ' dari Rp' || public.fmt_idr(x.amount) || ')' end,
           case when x.spent >= x.amount then v_month + 1 else v_month end, x.id
      from (
        select bu.id, c.name, bu.amount,
               coalesce((select sum(t.amount) from transactions t
                          where t.user_id = v_uid and t.kind = 'expense' and t.category_id = bu.category_id
                            and (t.occurred_at at time zone v_tz) >= v_month
                            and (t.occurred_at at time zone v_tz) < v_month + interval '1 month'), 0) as spent
          from budgets bu join categories c on c.id = bu.category_id
         where bu.user_id = v_uid and bu.month = v_month and bu.amount > 0
      ) x
     where x.spent >= x.amount * 0.8
    on conflict do nothing;
    get diagnostics v_c = row_count; v_n := v_n + v_c;
  end if;

  -- Target tabungan yang tenggatnya <= 30 hari dan belum tercapai
  if coalesce((v_prefs ->> 'savings')::boolean, true) then
    insert into reminders (user_id, type, title, message, due_date, ref_id)
    select v_uid, 'savings', g.name,
           case when g.target_date < v_today then 'Tenggat terlewat ' || (v_today - g.target_date) || ' hari'
                else 'Tenggat ' || (g.target_date - v_today) || ' hari lagi' end
             || ' · kurang Rp' || public.fmt_idr(greatest(g.target_amount - g.saved_amount, 0)),
           g.target_date, g.id
      from savings_goal_progress g
     where g.user_id = v_uid and not g.is_archived and g.target_date is not null
       and g.saved_amount < g.target_amount and g.target_date <= v_today + 30
    on conflict do nothing;
    get diagnostics v_c = row_count; v_n := v_n + v_c;
  end if;

  -- Pengingat catat harian: hanya setelah pukul 19.00 waktu pengguna dan bila belum ada transaksi hari ini
  if coalesce((v_prefs ->> 'daily_log')::boolean, false) and v_hour >= 19
     and not exists (select 1 from transactions t where t.user_id = v_uid and (t.occurred_at at time zone v_tz)::date = v_today) then
    insert into reminders (user_id, type, title, message, due_date, ref_id)
    values (v_uid, 'daily_log', 'Sudah mencatat hari ini?', 'Belum ada transaksi tercatat hari ini. Catat sekarang agar keuangan tetap akurat.', v_today, null)
    on conflict do nothing;
    get diagnostics v_c = row_count; v_n := v_n + v_c;
  end if;

  return v_n;
end $$;
grant execute on function public.generate_reminders(date) to app_user;

-- Hanya untuk cron: buat pengingat untuk semua pengguna lalu bersihkan yang lama (sudah dibaca > 60 hari / apa pun > 180 hari)
create or replace function public.generate_all_reminders(p_today date default null)
returns int language plpgsql set search_path = public as $$
declare
  u uuid;
  n int := 0;
begin
  for u in select id from users loop
    perform set_config('app.user_id', u::text, true);
    n := n + public.generate_reminders(p_today);
  end loop;
  perform set_config('app.user_id', '', true);
  delete from reminders where created_at < now() - interval '180 days' or (is_read and created_at < now() - interval '60 days');
  return n;
end $$;
revoke execute on function public.generate_all_reminders(date) from public, app_user;
