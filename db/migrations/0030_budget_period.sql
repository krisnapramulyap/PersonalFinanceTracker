-- 0030: preferensi periode anggaran (bulan kalender atau gajian) + rollover. Aditif: default = perilaku lama.
--  * profiles.period_mode  : 'month' (default) | 'payday'
--  * profiles.payday_day   : 1..31 (wajib bila payday; bulan pendek memakai hari terakhir bulan, lihat src/lib/financial-period.ts)
--  * profiles.budget_rollover : sisa anggaran periode lalu (hanya positif) menambah batas periode ini
-- budget_progress() lama TIDAK diubah; fungsi baru budget_progress_window() menerima jendela tanggal dari server.
alter table public.profiles
  add column if not exists period_mode text not null default 'month' check (period_mode in ('month', 'payday')),
  add column if not exists payday_day int check (payday_day between 1 and 31),
  add column if not exists budget_rollover boolean not null default false;
alter table public.profiles drop constraint if exists profiles_payday_chk;
alter table public.profiles add constraint profiles_payday_chk check (period_mode <> 'payday' or payday_day is not null);

-- p_from/p_to: jendela periode (tanggal lokal; p_to eksklusif). p_prev_*: jendela periode sebelumnya untuk rollover.
-- Baris anggaran tetap dikunci pada label bulan p_month (bulan tempat periode dimulai).
create or replace function public.budget_progress_window(
  p_month date, p_from date, p_to date, p_prev_month date, p_prev_from date, p_prev_to date, p_rollover boolean,
  p_tz text default 'Asia/Jakarta')
returns jsonb language plpgsql stable set search_path to 'public' as $function$
declare
  v_uid uuid := public.app_uid();
  v_start timestamptz; v_end timestamptz; v_pstart timestamptz; v_pend timestamptz; v_res jsonb;
begin
  if v_uid is null then raise exception 'Tidak terautentikasi'; end if;
  if p_to <= p_from or p_prev_to <= p_prev_from then raise exception 'Periode tidak valid'; end if;
  p_month := date_trunc('month', p_month)::date;
  p_prev_month := date_trunc('month', p_prev_month)::date;
  v_start := p_from::timestamp at time zone p_tz;   v_end := p_to::timestamp at time zone p_tz;
  v_pstart := p_prev_from::timestamp at time zone p_tz; v_pend := p_prev_to::timestamp at time zone p_tz;

  with spent as (
    select category_id, greatest(sum(amount), 0) as total, count(*) as cnt
      from pl_entries where user_id = v_uid and kind = 'expense' and occurred_at >= v_start and occurred_at < v_end group by category_id
  ),
  pspent as (
    select category_id, greatest(sum(amount), 0) as total
      from pl_entries where user_id = v_uid and kind = 'expense' and occurred_at >= v_pstart and occurred_at < v_pend group by category_id
  ),
  b as (
    select bu.id, bu.category_id, c.name, c.icon, c.color, bu.amount,
           case when p_rollover then coalesce((select greatest(0, pb.amount - coalesce(ps.total, 0))
                                                 from budgets pb left join pspent ps on ps.category_id = pb.category_id
                                                where pb.user_id = v_uid and pb.category_id = bu.category_id and pb.month = p_prev_month), 0)
                else 0 end as carry,
           coalesce(s.total, 0) as spent, coalesce(s.cnt, 0) as cnt
      from budgets bu join categories c on c.id = bu.category_id left join spent s on s.category_id = bu.category_id
     where bu.user_id = v_uid and bu.month = p_month
  ),
  u as (
    select s.category_id, coalesce(c.name, 'Tanpa Kategori') as name, coalesce(c.icon, 'circle') as icon,
           coalesce(c.color, '#94a3b8') as color, s.total as spent
      from spent s left join categories c on c.id = s.category_id
     where not exists (select 1 from budgets bu where bu.user_id = v_uid and bu.month = p_month and bu.category_id is not distinct from s.category_id)
  )
  select jsonb_build_object(
    'month', to_char(p_month, 'YYYY-MM'),
    'period_start', p_from, 'period_end', p_to - 1,
    'total_budget', coalesce((select sum(amount + carry) from b), 0),
    'total_carry', coalesce((select sum(carry) from b), 0),
    'total_spent', coalesce((select sum(spent) from b), 0),
    'unbudgeted_spent', coalesce((select sum(spent) from u), 0),
    'budgets', coalesce((select jsonb_agg(to_jsonb(b) || jsonb_build_object('limit', b.amount + b.carry) order by (b.spent / (b.amount + b.carry)) desc, b.name) from b), '[]'::jsonb),
    'unbudgeted', coalesce((select jsonb_agg(to_jsonb(u) order by u.spent desc) from u), '[]'::jsonb)
  ) into v_res;
  return v_res;
end $function$;
grant execute on function public.budget_progress_window(date, date, date, date, date, date, boolean, text) to app_user;
