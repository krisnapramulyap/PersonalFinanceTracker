-- Refund (Phase 4). HANYA MENAMBAH tabel + view; tidak ada jenis transaksi baru dan kolom signed_amount tidak disentuh.
--   * Refund = pemasukan kas biasa (kind 'income', tanpa kategori) pada rekening yang menerima, DITAUTKAN ke pengeluaran asal
--     lewat transaction_refunds. Saldo/kekayaan bersih otomatis benar (uang masuk).
--   * Untuk laporan, refund BUKAN pemasukan: view pl_entries menampilkannya sebagai pengeluaran negatif pada kategori
--     pengeluaran asal, sehingga total pengeluaran, anggaran, dan ringkasan netto. Transfer/utang/investasi tidak berubah.
--   * Total refund atas satu pengeluaran tidak boleh melebihi nominal aslinya.
create table public.transaction_refunds (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default public.app_uid() references public.users (id) on delete cascade,
  refund_tx_id   uuid not null,
  original_tx_id uuid not null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (id, user_id),
  unique (refund_tx_id),
  foreign key (refund_tx_id, user_id) references public.transactions (id, user_id) on delete cascade,
  foreign key (original_tx_id, user_id) references public.transactions (id, user_id) on delete restrict
);
create index transaction_refunds_original_idx on public.transaction_refunds (original_tx_id);
create trigger transaction_refunds_updated_at before update on public.transaction_refunds
  for each row execute function public.set_updated_at();

create or replace function public.transaction_refunds_check() returns trigger
language plpgsql set search_path = public as $$
declare v_orig record; v_ref record; v_used numeric;
begin
  select kind, amount into v_orig from transactions where id = new.original_tx_id and user_id = new.user_id;
  select kind, amount into v_ref from transactions where id = new.refund_tx_id and user_id = new.user_id;
  if v_orig.kind is distinct from 'expense' then
    raise exception 'Refund hanya bisa untuk transaksi pengeluaran.' using errcode = '23514';
  end if;
  if v_ref.kind is distinct from 'income' then
    raise exception 'Data refund tidak valid.' using errcode = '23514';
  end if;
  select coalesce(sum(t.amount), 0) into v_used from transaction_refunds r join transactions t on t.id = r.refund_tx_id
   where r.original_tx_id = new.original_tx_id and r.id <> new.id;
  if v_used + v_ref.amount > v_orig.amount then
    raise exception 'Total refund melebihi nominal pengeluaran asal.' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger transaction_refunds_check before insert or update on public.transaction_refunds
  for each row execute function public.transaction_refunds_check();

-- nominal refund yang diubah juga tidak boleh melampaui pengeluaran asal
create or replace function public.refund_tx_amount_check() returns trigger
language plpgsql set search_path = public as $$
declare v_orig numeric; v_used numeric; v_oid uuid;
begin
  select original_tx_id into v_oid from transaction_refunds where refund_tx_id = new.id;
  if v_oid is null then return new; end if;
  select amount into v_orig from transactions where id = v_oid;
  select coalesce(sum(t.amount), 0) into v_used from transaction_refunds r join transactions t on t.id = r.refund_tx_id
   where r.original_tx_id = v_oid and r.refund_tx_id <> new.id;
  if v_used + new.amount > v_orig then
    raise exception 'Total refund melebihi nominal pengeluaran asal.' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger transactions_refund_amount_check before update of amount on public.transactions
  for each row execute function public.refund_tx_amount_check();

alter table public.transaction_refunds enable row level security;
alter table public.transaction_refunds force row level security;
create policy "own rows" on public.transaction_refunds for all to app_user
  using (user_id = (select public.app_uid())) with check (user_id = (select public.app_uid()));
grant select, insert, update, delete on public.transaction_refunds to app_user;

alter table public.transaction_refunds add column sync_seq bigint not null default nextval('public.sync_seq');
alter table public.transaction_refunds alter column sync_seq drop default;
create index transaction_refunds_sync_idx on public.transaction_refunds (user_id, sync_seq);
create trigger transaction_refunds_sync_stamp before insert or update on public.transaction_refunds
  for each row execute function public.sync_stamp();
create trigger transaction_refunds_sync_tomb after delete on public.transaction_refunds
  for each row execute function public.sync_tombstone();

-- Pandangan "laba-rugi": pemasukan/pengeluaran untuk laporan. Refund tampil sebagai pengeluaran negatif pada kategori asal.
create view public.pl_entries with (security_invoker = true) as
  select t.id, t.user_id, t.account_id, t.category_id, t.kind, t.amount, t.occurred_at, t.description, t.merchant, t.payment_method
    from public.transactions t
   where not exists (select 1 from public.transaction_refunds r where r.refund_tx_id = t.id)
  union all
  select t.id, t.user_id, t.account_id, o.category_id, 'expense'::text, -t.amount, t.occurred_at, t.description, o.merchant, t.payment_method
    from public.transactions t
    join public.transaction_refunds r on r.refund_tx_id = t.id
    join public.transactions o on o.id = r.original_tx_id;
grant select on public.pl_entries to app_user;

-- budget_progress: sama seperti sebelumnya, tetapi membaca pl_entries (refund menetralkan pengeluaran)
create or replace function public.budget_progress(p_month date, p_tz text DEFAULT 'Asia/Jakarta'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
declare
  v_uid   uuid := public.app_uid();
  v_start timestamptz;
  v_end   timestamptz;
  v_res   jsonb;
begin
  if v_uid is null then raise exception 'Tidak terautentikasi'; end if;
  p_month := date_trunc('month', p_month)::date;
  v_start := p_month::timestamp at time zone p_tz;
  v_end   := (p_month + interval '1 month')::timestamp at time zone p_tz;

  with spent as (
    select category_id, greatest(sum(amount), 0) as total, count(*) as cnt
      from pl_entries
     where user_id = v_uid and kind = 'expense' and occurred_at >= v_start and occurred_at < v_end
     group by category_id
  ),
  b as (
    select bu.id, bu.category_id, c.name, c.icon, c.color, bu.amount, coalesce(s.total, 0) as spent, coalesce(s.cnt, 0) as cnt
      from budgets bu
      join categories c on c.id = bu.category_id
      left join spent s on s.category_id = bu.category_id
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
    'total_budget', coalesce((select sum(amount) from b), 0),
    'total_spent',  coalesce((select sum(spent) from b), 0),
    'unbudgeted_spent', coalesce((select sum(spent) from u), 0),
    'budgets', coalesce((select jsonb_agg(to_jsonb(b) order by (b.spent / b.amount) desc, b.name) from b), '[]'::jsonb),
    'unbudgeted', coalesce((select jsonb_agg(to_jsonb(u) order by u.spent desc) from u), '[]'::jsonb)
  ) into v_res;
  return v_res;
end $function$

;

-- generate_daily_summary: sama seperti sebelumnya, tetapi membaca pl_entries (refund menetralkan pengeluaran)
create or replace function public.generate_daily_summary(p_today date DEFAULT NULL::date, p_hour integer DEFAULT NULL::integer)
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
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
    from pl_entries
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
end $function$

;

-- generate_reminders: sama seperti sebelumnya, tetapi membaca pl_entries (refund menetralkan pengeluaran)
create or replace function public.generate_reminders(p_today date DEFAULT NULL::date)
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
  v_uid    uuid := public.app_uid();
  v_tz     text;
  v_prefs  jsonb;
  v_today  date;
  v_hour   int;
  v_month  date;
  v_n      int := 0;
  v_c      int;
  v_lang   text;
begin
  if v_uid is null then raise exception 'Tidak terautentikasi'; end if;
  select timezone, notification_prefs into v_tz, v_prefs from profiles where id = v_uid;
  v_lang := public.user_lang();
  v_tz := coalesce(v_tz, 'Asia/Jakarta');
  v_prefs := coalesce(v_prefs, '{}'::jsonb);
  v_today := coalesce(p_today, (now() at time zone v_tz)::date);
  v_hour  := extract(hour from (now() at time zone v_tz))::int;
  v_month := date_trunc('month', v_today)::date;

  -- Tagihan & cicilan (pakai remind_days_before milik tagihan)
  if coalesce((v_prefs ->> 'bills')::boolean, true) then
    insert into reminders (user_id, type, title, message, due_date, ref_id)
    select v_uid, 'bill', b.name,
           case when b.next_due_date < v_today then public.i18n_msg(v_lang, 'overdue', (v_today - b.next_due_date)::text)
                when b.next_due_date = v_today then public.i18n_msg(v_lang, 'due_today')
                else public.i18n_msg(v_lang, 'due_in', (b.next_due_date - v_today)::text) end
             || ' · Rp' || public.fmt_money(b.amount, v_lang),
           b.next_due_date, b.id
      from bills b
     where b.user_id = v_uid and b.is_active and b.next_due_date <= v_today + b.remind_days_before
    on conflict do nothing;
    get diagnostics v_c = row_count; v_n := v_n + v_c;

    insert into reminders (user_id, type, title, message, due_date, ref_id)
    select v_uid, 'subscription', s.name,
           case when s.next_payment_date < v_today then public.i18n_msg(v_lang, 'overdue', (v_today - s.next_payment_date)::text)
                when s.next_payment_date = v_today then public.i18n_msg(v_lang, 'sub_today')
                else public.i18n_msg(v_lang, 'sub_in', (s.next_payment_date - v_today)::text) end
             || ' · Rp' || public.fmt_money(s.amount, v_lang),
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
           public.i18n_msg(v_lang, case d.direction when 'payable' then 'debt_payable' else 'debt_receivable' end, d.person_name),
           case when d.due_date < v_today then public.i18n_msg(v_lang, 'overdue', (v_today - d.due_date)::text)
                when d.due_date = v_today then public.i18n_msg(v_lang, 'due_today')
                else public.i18n_msg(v_lang, 'due_in', (d.due_date - v_today)::text) end
             || public.i18n_msg(v_lang, 'remaining', public.fmt_money(d.remaining_amount, v_lang)),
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
           case when x.spent >= x.amount then public.i18n_msg(v_lang, 'budget_over', public.fmt_money(x.spent, v_lang), public.fmt_money(x.amount, v_lang))
                else public.i18n_msg(v_lang, 'budget_pct', floor(x.spent * 100 / x.amount)::text, public.fmt_money(x.spent, v_lang), public.fmt_money(x.amount, v_lang)) end,
           case when x.spent >= x.amount then v_month + 1 else v_month end, x.id
      from (
        select bu.id, c.name, bu.amount,
               coalesce((select greatest(sum(t.amount), 0) from pl_entries t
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
           case when g.target_date < v_today then public.i18n_msg(v_lang, 'goal_over', (v_today - g.target_date)::text)
                else public.i18n_msg(v_lang, 'goal_in', (g.target_date - v_today)::text) end
             || public.i18n_msg(v_lang, 'short', public.fmt_money(greatest(g.target_amount - g.saved_amount, 0), v_lang)),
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
    values (v_uid, 'daily_log', public.i18n_msg(v_lang, 'daily_title'), public.i18n_msg(v_lang, 'daily_msg'), v_today, null)
    on conflict do nothing;
    get diagnostics v_c = row_count; v_n := v_n + v_c;
  end if;

  return v_n;
end $function$

;

-- dashboard_summary: sama seperti sebelumnya, tetapi membaca pl_entries (refund menetralkan pengeluaran)
create or replace function public.dashboard_summary(p_start timestamp with time zone, p_end timestamp with time zone, p_tz text DEFAULT 'Asia/Jakarta'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
declare
  v_uid         uuid := public.app_uid();
  v_result      jsonb;
  v_daily       boolean := (p_end - p_start) <= interval '62 days';
  v_month_end   date := (date_trunc('month', now() at time zone p_tz) + interval '1 month')::date;
begin
  if v_uid is null then raise exception 'Tidak terautentikasi'; end if;

  with
  tx as (
    select t.* from transactions t
     where t.user_id = v_uid and t.occurred_at >= p_start and t.occurred_at < p_end
  ),
  pl as (
    select p.* from pl_entries p
     where p.user_id = v_uid and p.occurred_at >= p_start and p.occurred_at < p_end
  ),
  totals as (
    select
      coalesce((select sum(amount) from pl where kind = 'income'), 0)  as income,
      coalesce((select sum(amount) from pl where kind = 'expense'), 0) as expense,
      coalesce(sum(amount) filter (where signed_amount > 0 and kind <> 'transfer_in'), 0)  as cash_in,
      coalesce(sum(amount) filter (where signed_amount < 0 and kind <> 'transfer_out'), 0) as cash_out,
      (select count(*) from pl where kind in ('income', 'expense')) as tx_count
    from tx
  ),
  balances as (
    select coalesce(sum(balance), 0) as total from account_balances where user_id = v_uid
  ),
  debt_tot as (
    select
      coalesce(sum(remaining_amount) filter (where direction = 'payable'), 0)    as payable,
      coalesce(sum(remaining_amount) filter (where direction = 'receivable'), 0) as receivable
    from debt_balances where user_id = v_uid and status <> 'paid'
  ),
  savings as (
    select coalesce(sum(saved_amount), 0) as total
    from savings_goal_progress where user_id = v_uid and not is_archived
  ),
  bills_due as (
    select coalesce(sum(amount), 0) as total, count(*) as cnt
    from bills where user_id = v_uid and is_active and next_due_date < v_month_end
  ),
  subs_due as (
    select coalesce(sum(amount), 0) as total, count(*) as cnt
    from subscriptions where user_id = v_uid and is_active and next_payment_date < v_month_end
  ),
  series as (
    select
      case when v_daily then to_char(occurred_at at time zone p_tz, 'YYYY-MM-DD')
           else to_char(occurred_at at time zone p_tz, 'YYYY-MM') end as bucket,
      sum(amount) filter (where kind = 'income')  as income,
      sum(amount) filter (where kind = 'expense') as expense
    from pl where kind in ('income', 'expense')
    group by 1
  ),
  by_cat as (
    select c.id, coalesce(c.name, 'Tanpa Kategori') as name,
           coalesce(c.color, '#94a3b8') as color, coalesce(c.icon, 'circle') as icon,
           sum(tx.amount) as total, count(*) as cnt
    from pl tx left join categories c on c.id = tx.category_id
    where tx.kind = 'expense'
    group by c.id, c.name, c.color, c.icon
    having sum(tx.amount) > 0
  ),
  monthly as (
    select to_char(m, 'YYYY-MM') as month,
           coalesce(sum(t.amount) filter (where t.kind = 'income'), 0)  as income,
           coalesce(sum(t.amount) filter (where t.kind = 'expense'), 0) as expense
    from generate_series(date_trunc('month', now() at time zone p_tz) - interval '5 months',
                         date_trunc('month', now() at time zone p_tz), interval '1 month') m
    left join pl_entries t
      on t.user_id = v_uid and t.kind in ('income', 'expense')
     and t.occurred_at >= (m at time zone p_tz)
     and t.occurred_at <  ((m + interval '1 month') at time zone p_tz)
    group by m order by m
  ),
  recent as (
    select t.id, t.kind, t.amount, t.occurred_at, t.description, t.merchant, t.transfer_id,
           a.name as account_name, c.name as category_name, c.icon as category_icon, c.color as category_color
    from transactions t
    join accounts a on a.id = t.account_id
    left join categories c on c.id = t.category_id
    where t.user_id = v_uid
    order by t.occurred_at desc, t.created_at desc
    limit 8
  )
  select jsonb_build_object(
    'total_balance',     (select total from balances),
    'income',            (select income from totals),
    'expense',           (select expense from totals),
    'net',               (select income - expense from totals),
    'cash_in',           (select cash_in from totals),
    'cash_out',          (select cash_out from totals),
    'tx_count',          (select tx_count from totals),
    'savings_total',     (select total from savings),
    'debt_payable',      (select payable from debt_tot),
    'debt_receivable',   (select receivable from debt_tot),
    'unpaid_bills',      (select total from bills_due) + (select total from subs_due),
    'unpaid_bills_count',(select cnt from bills_due) + (select cnt from subs_due),
    'granularity',       case when v_daily then 'day' else 'month' end,
    'series',            coalesce((select jsonb_agg(jsonb_build_object(
                            'bucket', bucket, 'income', coalesce(income, 0), 'expense', coalesce(expense, 0))
                            order by bucket) from series), '[]'::jsonb),
    'by_category',       coalesce((select jsonb_agg(jsonb_build_object(
                            'id', id, 'name', name, 'color', color, 'icon', icon, 'total', total, 'count', cnt)
                            order by total desc) from by_cat), '[]'::jsonb),
    'monthly',           coalesce((select jsonb_agg(jsonb_build_object(
                            'month', month, 'income', income, 'expense', expense)) from monthly), '[]'::jsonb),
    'recent',            coalesce((select jsonb_agg(to_jsonb(r) order by r.occurred_at desc) from recent r), '[]'::jsonb)
  ) into v_result;

  return v_result;
end $function$

;


-- penanda refund untuk daftar/detail transaksi (kolom ditambahkan di akhir; sisanya sama seperti sebelumnya)
create or replace view public.transaction_details with (security_invoker = true) as
SELECT t.id,
    t.user_id,
    t.account_id,
    t.category_id,
    t.kind,
    t.amount,
    t.signed_amount,
    t.occurred_at,
    t.description,
    t.note,
    t.payment_method,
    t.merchant,
    t.items,
    t.source,
    t.transfer_id,
    t.debt_id,
    t.bill_id,
    t.subscription_id,
    t.created_at,
    a.name AS account_name,
    a.color AS account_color,
    c.name AS category_name,
    c.icon AS category_icon,
    c.color AS category_color,
    ( SELECT count(*) AS count
           FROM attachments at
          WHERE (at.transaction_id = t.id)) AS attachment_count,
    t.period_date,
    t.alloc_method,
    t.alloc_pocket_id,
    pk.name AS alloc_pocket_name,
    t.alloc_amount,
    t.alloc_overdraw,
    t.alloc_at,
    a.type AS account_type,
    COALESCE(( SELECT sum(r.amount) AS sum
           FROM cc_reservations r
          WHERE ((r.transaction_id = t.id) AND (r.status <> 'released'::text))), (0)::numeric) AS reserved_amount,
    t.created_by,
    household_member_name(t.created_by) AS created_by_name,
    (EXISTS ( SELECT 1
           FROM transaction_refunds rf
          WHERE (rf.refund_tx_id = t.id))) AS is_refund
   FROM (((transactions t
     JOIN accounts a ON ((a.id = t.account_id)))
     LEFT JOIN categories c ON ((c.id = t.category_id)))
     LEFT JOIN pockets pk ON ((pk.id = t.alloc_pocket_id)));
