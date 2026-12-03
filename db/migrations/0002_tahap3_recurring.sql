-- =====================================================================
-- Tahap 3: tagihan, cicilan, langganan — pembayaran & jadwal berulang
-- =====================================================================

-- Tanggal jangkar (agar 31 Jan -> 28 Feb -> 31 Mar, bukan bergeser ke tanggal 28)
alter table public.bills         add column anchor_day int check (anchor_day between 1 and 31);
alter table public.subscriptions add column anchor_day int check (anchor_day between 1 and 31);
update public.bills         set anchor_day = extract(day from next_due_date)::int where anchor_day is null;
update public.subscriptions set anchor_day = extract(day from next_payment_date)::int where anchor_day is null;

create or replace function public.set_anchor_day() returns trigger
language plpgsql as $$
begin
  if new.anchor_day is null then
    new.anchor_day := extract(day from coalesce(
      case when tg_table_name = 'bills' then (to_jsonb(new)->>'next_due_date')::date
           else (to_jsonb(new)->>'next_payment_date')::date end, current_date))::int;
  end if;
  return new;
end $$;
create trigger bills_anchor before insert on public.bills
  for each row execute function public.set_anchor_day();
create trigger subscriptions_anchor before insert on public.subscriptions
  for each row execute function public.set_anchor_day();

-- Jatuh tempo berikutnya setelah tanggal p_from
create or replace function public.next_occurrence(p_from date, p_freq text, p_anchor int default null)
returns date language plpgsql immutable as $$
declare
  v_first date;
  v_last  int;
  v_step  interval;
begin
  if p_freq = 'weekly' then return p_from + 7; end if;
  if p_freq = 'once' then return null; end if;
  v_step  := case when p_freq = 'yearly' then interval '12 months' else interval '1 month' end;
  v_first := (date_trunc('month', p_from) + v_step)::date;
  v_last  := extract(day from (v_first + interval '1 month' - interval '1 day'))::int;
  return v_first + (least(coalesce(p_anchor, extract(day from p_from)::int), v_last) - 1);
end $$;

-- Bayar tagihan/cicilan periode berjalan -> pengeluaran (hanya saat dibayar)
create or replace function public.pay_bill(
  p_bill_id    uuid,
  p_account_id uuid default null,
  p_amount     numeric default null,
  p_paid_at    timestamptz default now(),
  p_client_ref uuid default null,
  p_source     text default 'manual'
) returns uuid
language plpgsql set search_path = public as $$
declare
  b        bills%rowtype;
  v_acc    uuid;
  v_tx     uuid;
  v_paid   int;
  v_done   boolean;
  v_desc   text;
begin
  if p_client_ref is not null then
    select id into v_tx from transactions where user_id = public.app_uid() and client_ref = p_client_ref;
    if found then return v_tx; end if;
  end if;

  select * into b from bills where id = p_bill_id for update;
  if not found then raise exception 'Tagihan tidak ditemukan'; end if;
  if not b.is_active then raise exception 'Tagihan ini sudah selesai / nonaktif'; end if;
  v_acc := coalesce(p_account_id, b.account_id);
  if v_acc is null then raise exception 'Pilih rekening untuk membayar tagihan'; end if;
  if coalesce(p_amount, b.amount) <= 0 then raise exception 'Nominal pembayaran harus lebih dari 0'; end if;

  v_paid := b.paid_installments + 1;
  v_desc := b.name || case when b.total_installments is not null
                           then format(' (cicilan %s/%s)', v_paid, b.total_installments) else '' end;

  insert into transactions (account_id, category_id, kind, amount, occurred_at, description, payment_method,
                            bill_id, period_date, source, client_ref)
  values (v_acc, b.category_id, 'expense', coalesce(p_amount, b.amount), coalesce(p_paid_at, now()), v_desc,
          'transfer', b.id, b.next_due_date, p_source, p_client_ref)
  returning id into v_tx;

  v_done := b.frequency = 'once' or (b.total_installments is not null and v_paid >= b.total_installments);
  update bills
     set paid_installments = v_paid,
         is_active = not v_done,
         next_due_date = case when v_done then next_due_date
                              else public.next_occurrence(next_due_date, frequency, anchor_day) end
   where id = b.id;
  return v_tx;
end $$;

-- Bayar langganan periode berjalan
create or replace function public.pay_subscription(
  p_sub_id     uuid,
  p_account_id uuid default null,
  p_amount     numeric default null,
  p_paid_at    timestamptz default now(),
  p_client_ref uuid default null,
  p_source     text default 'manual'
) returns uuid
language plpgsql set search_path = public as $$
declare
  s     subscriptions%rowtype;
  v_acc uuid;
  v_tx  uuid;
begin
  if p_client_ref is not null then
    select id into v_tx from transactions where user_id = public.app_uid() and client_ref = p_client_ref;
    if found then return v_tx; end if;
  end if;

  select * into s from subscriptions where id = p_sub_id for update;
  if not found then raise exception 'Langganan tidak ditemukan'; end if;
  if not s.is_active then raise exception 'Langganan ini nonaktif'; end if;
  v_acc := coalesce(p_account_id, s.account_id);
  if v_acc is null then raise exception 'Pilih rekening untuk membayar langganan'; end if;
  if coalesce(p_amount, s.amount) <= 0 then raise exception 'Nominal pembayaran harus lebih dari 0'; end if;

  insert into transactions (account_id, category_id, kind, amount, occurred_at, description, payment_method,
                            subscription_id, period_date, source, client_ref)
  values (v_acc, s.category_id, 'expense', coalesce(p_amount, s.amount), coalesce(p_paid_at, now()),
          'Langganan ' || s.name, 'ewallet', s.id, s.next_payment_date, p_source, p_client_ref)
  returning id into v_tx;

  update subscriptions
     set next_payment_date = public.next_occurrence(next_payment_date, period, anchor_day)
   where id = s.id;
  return v_tx;
end $$;

-- Catat otomatis langganan "auto_record" yang sudah jatuh tempo (tanpa duplikat:
-- unique (subscription_id, period_date) + tanggal berikutnya maju setiap kali dicatat).
create or replace function public.process_due_subscriptions(p_today date default current_date)
returns int language plpgsql set search_path = public as $$
declare
  s    record;
  n    int := 0;
  loops int;
  d    date;
begin
  for s in
    select id from subscriptions
     where user_id = public.app_uid() and is_active and auto_record and account_id is not null
       and next_payment_date <= p_today
     order by next_payment_date
  loop
    loops := 0;
    loop
      select next_payment_date into d from subscriptions where id = s.id;
      exit when d > p_today or loops >= 400;
      begin
        perform public.pay_subscription(s.id, null, null, (d + time '12:00') at time zone 'UTC', null, 'recurring');
        n := n + 1;
      exception when others then
        exit;   -- mis. kategori/rekening bermasalah: lewati langganan ini, jangan gagalkan yang lain
      end;
      loops := loops + 1;
    end loop;
  end loop;
  return n;
end $$;

-- Hanya untuk cron (dijalankan sebagai pemilik DB, bukan app_user)
create or replace function public.process_all_due_subscriptions(p_today date default current_date)
returns int language plpgsql set search_path = public as $$
declare
  u uuid;
  n int := 0;
begin
  for u in select distinct user_id from subscriptions where is_active and auto_record and next_payment_date <= p_today loop
    perform set_config('app.user_id', u::text, true);
    n := n + public.process_due_subscriptions(p_today);
  end loop;
  perform set_config('app.user_id', '', true);
  return n;
end $$;
revoke execute on function public.process_all_due_subscriptions(date) from public, app_user;

-- Riwayat pembayaran tagihan/langganan menampilkan periode yang dibayar (kolom baru di akhir)
create or replace view public.transaction_details with (security_invoker = true) as
select t.id, t.user_id, t.account_id, t.category_id, t.kind, t.amount, t.signed_amount, t.occurred_at,
       t.description, t.note, t.payment_method, t.merchant, t.items, t.source, t.transfer_id, t.debt_id,
       t.bill_id, t.subscription_id, t.created_at,
       a.name  as account_name,
       a.color as account_color,
       c.name  as category_name,
       c.icon  as category_icon,
       c.color as category_color,
       (select count(*) from public.attachments at where at.transaction_id = t.id) as attachment_count,
       t.period_date
from public.transactions t
join public.accounts a on a.id = t.account_id
left join public.categories c on c.id = t.category_id;
