-- Dwibahasa (ID/EN) di sisi database: kunci kategori bawaan, teks buatan fungsi, dan pengingat.

-- Bahasa pengguna saat ini (profil); dipakai teks yang dibuat fungsi SQL.
create or replace function public.user_lang() returns text language sql stable set search_path = public as
$$ select coalesce((select language from profiles where id = public.app_uid()), 'id') $$;
grant execute on function public.user_lang() to app_user;

create or replace function public.i18n_msg(p_lang text, p_key text, p_a text default '', p_b text default '', p_c text default '')
returns text language sql immutable as $$
  select replace(replace(replace(case when p_lang = 'en' then en else id end, '{a}', coalesce(p_a, '')), '{b}', coalesce(p_b, '')), '{c}', coalesce(p_c, ''))
    from (values
      ('overdue', 'Terlambat {a} hari', '{a} day(s) overdue'),
      ('due_today', 'Jatuh tempo hari ini', 'Due today'),
      ('due_in', 'Jatuh tempo {a} hari lagi', 'Due in {a} day(s)'),
      ('sub_today', 'Ditagih hari ini', 'Billed today'),
      ('sub_in', 'Ditagih {a} hari lagi', 'Billed in {a} day(s)'),
      ('remaining', ' · sisa Rp{a}', ' · remaining Rp{a}'),
      ('short', ' · kurang Rp{a}', ' · short by Rp{a}'),
      ('debt_payable', 'Utang ke {a}', 'Debt to {a}'),
      ('debt_receivable', 'Piutang dari {a}', 'Owed by {a}'),
      ('budget_over', 'Anggaran terlampaui: Rp{a} dari Rp{b}', 'Budget exceeded: Rp{a} of Rp{b}'),
      ('budget_pct', 'Sudah terpakai {a}% (Rp{b} dari Rp{c})', '{a}% used (Rp{b} of Rp{c})'),
      ('goal_over', 'Tenggat terlewat {a} hari', 'Deadline passed {a} day(s) ago'),
      ('goal_in', 'Tenggat {a} hari lagi', 'Deadline in {a} day(s)'),
      ('daily_title', 'Sudah mencatat hari ini?', 'Logged today yet?'),
      ('daily_msg', 'Belum ada transaksi tercatat hari ini. Catat sekarang agar keuangan tetap akurat.', 'No transactions recorded today. Record them now to keep your finances accurate.'),
      ('transfer', 'Transfer ', 'Transfer '),
      ('admin_fee', 'Biaya admin ', 'Admin fee '),
      ('borrow_from', 'Pinjam dari ', 'Borrowed from '),
      ('lend_to', 'Pinjamkan ke ', 'Lent to '),
      ('pay_debt_to', 'Bayar utang ke ', 'Debt payment to '),
      ('recv_from', 'Terima pelunasan dari ', 'Repayment from '),
      ('installment', ' (cicilan %s/%s)', ' (installment %s/%s)'),
      ('subscription', 'Langganan ', 'Subscription ')
    ) as m(key, id, en) where m.key = p_key
$$;
grant execute on function public.i18n_msg(text, text, text, text, text) to app_user;

-- Uang dengan pemisah ribuan sesuai bahasa (id: titik, en: koma)
create or replace function public.fmt_money(n numeric, p_lang text) returns text language sql immutable as
$$ select case when p_lang = 'en' then to_char(round(n), 'FM999,999,999,999,990') else public.fmt_idr(n) end $$;
grant execute on function public.fmt_money(numeric, text) to app_user;

-- Kategori bawaan: kunci stabil agar nama bisa dilokalkan tanpa mengubah logika (mis. biaya admin).
alter table public.categories add column default_key text;

create or replace function public.default_category_name(p_key text, p_lang text) returns text language sql immutable as
$$ select case when p_lang = 'en' then en else id end from (values
    ('expense.food', 'expense', 'Makanan & Minuman', 'Food & Drink'),
    ('expense.transport', 'expense', 'Transportasi', 'Transportation'),
    ('expense.shopping', 'expense', 'Belanja', 'Shopping'),
    ('expense.bills', 'expense', 'Tagihan', 'Bills'),
    ('expense.health', 'expense', 'Kesehatan', 'Health'),
    ('expense.entertainment', 'expense', 'Hiburan', 'Entertainment'),
    ('expense.education', 'expense', 'Pendidikan', 'Education'),
    ('expense.household', 'expense', 'Kebutuhan Rumah', 'Household'),
    ('expense.installment', 'expense', 'Cicilan', 'Installments'),
    ('expense.investment', 'expense', 'Investasi', 'Investment'),
    ('expense.travel', 'expense', 'Liburan', 'Travel'),
    ('expense.admin_fee', 'expense', 'Biaya Admin', 'Admin Fee'),
    ('expense.other', 'expense', 'Lainnya', 'Other'),
    ('income.salary', 'income', 'Gaji', 'Salary'),
    ('income.bonus', 'income', 'Bonus', 'Bonus'),
    ('income.freelance', 'income', 'Freelance', 'Freelance'),
    ('income.business', 'income', 'Bisnis', 'Business'),
    ('income.investment', 'income', 'Investasi', 'Investment'),
    ('income.gift', 'income', 'Hadiah', 'Gift'),
    ('income.other', 'income', 'Penghasilan Lainnya', 'Other Income')
  ) as c(key, kind, id, en) where c.key = p_key $$;
grant execute on function public.default_category_name(text, text) to app_user;

update public.categories c set default_key = m.key
  from (values
    ('expense.food', 'expense', 'Makanan & Minuman'),
    ('expense.transport', 'expense', 'Transportasi'),
    ('expense.shopping', 'expense', 'Belanja'),
    ('expense.bills', 'expense', 'Tagihan'),
    ('expense.health', 'expense', 'Kesehatan'),
    ('expense.entertainment', 'expense', 'Hiburan'),
    ('expense.education', 'expense', 'Pendidikan'),
    ('expense.household', 'expense', 'Kebutuhan Rumah'),
    ('expense.installment', 'expense', 'Cicilan'),
    ('expense.investment', 'expense', 'Investasi'),
    ('expense.travel', 'expense', 'Liburan'),
    ('expense.admin_fee', 'expense', 'Biaya Admin'),
    ('expense.other', 'expense', 'Lainnya'),
    ('income.salary', 'income', 'Gaji'),
    ('income.bonus', 'income', 'Bonus'),
    ('income.freelance', 'income', 'Freelance'),
    ('income.business', 'income', 'Bisnis'),
    ('income.investment', 'income', 'Investasi'),
    ('income.gift', 'income', 'Hadiah'),
    ('income.other', 'income', 'Penghasilan Lainnya')
  ) as m(key, kind, name)
 where c.is_default and c.default_key is null and c.kind = m.kind and c.name = m.name;
create index categories_default_key_idx on public.categories (user_id, default_key) where default_key is not null;


-- Ubah nama kategori bawaan (dan rekening 'Uang Tunai') ke bahasa p_lang untuk satu pengguna.
-- Nama yang sudah diubah pengguna tidak disentuh; bentrok nama dilewati.
create or replace function public.localize_defaults_for(p_user uuid, p_lang text) returns void language plpgsql set search_path = public as $$
declare
  c record;
  v_new text;
begin
  for c in select id, kind, name, default_key from categories where user_id = p_user and default_key is not null loop
    v_new := public.default_category_name(c.default_key, p_lang);
    continue when v_new is null or v_new = c.name;
    -- hanya bila nama sekarang masih nama bawaan salah satu bahasa (belum diubah pengguna)
    continue when c.name is distinct from public.default_category_name(c.default_key, 'id')
              and c.name is distinct from public.default_category_name(c.default_key, 'en');
    continue when exists (select 1 from categories where user_id = p_user and kind = c.kind and lower(name) = lower(v_new));
    update categories set name = v_new where id = c.id;
  end loop;
  update accounts set name = case when p_lang = 'en' then 'Cash' else 'Uang Tunai' end
   where user_id = p_user and type = 'cash' and name = case when p_lang = 'en' then 'Uang Tunai' else 'Cash' end
     and not exists (select 1 from accounts a2 where a2.user_id = p_user and lower(a2.name) = lower(case when p_lang = 'en' then 'Cash' else 'Uang Tunai' end));
end $$;
revoke execute on function public.localize_defaults_for(uuid, text) from public, app_user;

create or replace function public.localize_defaults(p_lang text) returns void language plpgsql security definer set search_path = public as $$
begin
  if public.app_uid() is null then raise exception 'Tidak terautentikasi'; end if;
  if p_lang not in ('id', 'en') then return; end if;
  perform public.localize_defaults_for(public.app_uid(), p_lang);
end $$;
grant execute on function public.localize_defaults(text) to app_user;


-- Pengguna baru: sama seperti sebelumnya, tetapi kategori bawaan membawa default_key.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, split_part(new.email, '@', 1));

  insert into public.categories (user_id, name, kind, icon, color, is_default, sort_order, default_key)
  select new.id, c.name, c.kind, c.icon, c.color, true, c.ord, c.key
  from (values
    ('Makanan & Minuman',   'expense', 'utensils',        '#f97316', 1, 'expense.food'),
    ('Transportasi',        'expense', 'car',             '#3b82f6', 2, 'expense.transport'),
    ('Belanja',             'expense', 'shopping-bag',    '#ec4899', 3, 'expense.shopping'),
    ('Tagihan',             'expense', 'receipt',         '#eab308', 4, 'expense.bills'),
    ('Kesehatan',           'expense', 'heart-pulse',     '#ef4444', 5, 'expense.health'),
    ('Hiburan',             'expense', 'clapperboard',    '#8b5cf6', 6, 'expense.entertainment'),
    ('Pendidikan',          'expense', 'graduation-cap',  '#0ea5e9', 7, 'expense.education'),
    ('Kebutuhan Rumah',     'expense', 'house',           '#14b8a6', 8, 'expense.household'),
    ('Cicilan',             'expense', 'calendar-clock',  '#f59e0b', 9, 'expense.installment'),
    ('Investasi',           'expense', 'trending-up',     '#10b981', 10, 'expense.investment'),
    ('Liburan',             'expense', 'plane',           '#06b6d4', 11, 'expense.travel'),
    ('Biaya Admin',         'expense', 'landmark',        '#64748b', 12, 'expense.admin_fee'),
    ('Lainnya',             'expense', 'circle-ellipsis', '#94a3b8', 13, 'expense.other'),
    ('Gaji',                'income',  'briefcase',       '#059669', 1, 'income.salary'),
    ('Bonus',               'income',  'sparkles',        '#22c55e', 2, 'income.bonus'),
    ('Freelance',           'income',  'laptop',          '#0d9488', 3, 'income.freelance'),
    ('Bisnis',              'income',  'store',           '#16a34a', 4, 'income.business'),
    ('Investasi',           'income',  'trending-up',     '#10b981', 5, 'income.investment'),
    ('Hadiah',              'income',  'gift',            '#84cc16', 6, 'income.gift'),
    ('Penghasilan Lainnya', 'income',  'wallet',          '#65a30d', 7, 'income.other')
  ) as c(name, kind, icon, color, ord, key);

  insert into public.accounts (user_id, name, type, icon, color, sort_order)
  values (new.id, 'Uang Tunai', 'cash', 'banknote', '#059669', 0);

  return new;
end $$;

create or replace function public.create_transfer(
  p_from_account uuid,
  p_to_account   uuid,
  p_amount       numeric,
  p_fee          numeric default 0,
  p_occurred_at  timestamptz default now(),
  p_description  text default null,
  p_note         text default null,
  p_client_ref   uuid default null,
  p_source       text default 'manual'
) returns uuid
language plpgsql set search_path = public as $$
declare
  v_id     uuid;
  v_fee_cat uuid;
  v_desc   text;
  v_lang   text := public.user_lang();
begin
  if p_client_ref is not null then
    select id into v_id from transfers where user_id = public.app_uid() and client_ref = p_client_ref;
    if found then return v_id; end if;   -- idempoten
  end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'Nominal transfer harus lebih dari 0';
  end if;
  if p_from_account = p_to_account then
    raise exception 'Rekening asal dan tujuan tidak boleh sama';
  end if;

  v_desc := coalesce(nullif(btrim(p_description), ''),
            public.i18n_msg(v_lang, 'transfer') || (select name from accounts where id = p_from_account) ||
            ' → ' || (select name from accounts where id = p_to_account));

  insert into transfers (from_account_id, to_account_id, amount, fee, occurred_at, description, note, client_ref)
  values (p_from_account, p_to_account, p_amount, coalesce(p_fee, 0), coalesce(p_occurred_at, now()),
          v_desc, p_note, p_client_ref)
  returning id into v_id;

  insert into transactions (account_id, kind, amount, occurred_at, description, note, transfer_id, source, payment_method)
  values (p_from_account, 'transfer_out', p_amount, coalesce(p_occurred_at, now()), v_desc, p_note, v_id, p_source, 'transfer'),
         (p_to_account,   'transfer_in',  p_amount, coalesce(p_occurred_at, now()), v_desc, p_note, v_id, p_source, 'transfer');

  if coalesce(p_fee, 0) > 0 then
    select id into v_fee_cat from categories
     where user_id = public.app_uid() and kind = 'expense' and (default_key = 'expense.admin_fee' or lower(name) in ('biaya admin', 'admin fee'))
     order by (default_key is not null) desc limit 1;
    insert into transactions (account_id, category_id, kind, amount, occurred_at, description, transfer_id, source, payment_method)
    values (p_from_account, v_fee_cat, 'expense', p_fee, coalesce(p_occurred_at, now()),
            public.i18n_msg(v_lang, 'admin_fee') || v_desc, v_id, p_source, 'transfer');
  end if;

  return v_id;
end $$;

create or replace function public.create_debt(
  p_direction   text,
  p_person_name text,
  p_amount      numeric,
  p_account_id  uuid default null,
  p_occurred_at timestamptz default now(),
  p_due_date    date default null,
  p_description text default null,
  p_client_ref  uuid default null,
  p_source      text default 'manual'
) returns uuid
language plpgsql set search_path = public as $$
declare v_id uuid;
begin
  if p_client_ref is not null then
    select id into v_id from debts where user_id = public.app_uid() and client_ref = p_client_ref;
    if found then return v_id; end if;
  end if;

  insert into debts (direction, person_name, amount, account_id, occurred_at, due_date, description, client_ref)
  values (p_direction, btrim(p_person_name), p_amount, p_account_id, coalesce(p_occurred_at, now()),
          p_due_date, p_description, p_client_ref)
  returning id into v_id;

  if p_account_id is not null then
    insert into transactions (account_id, kind, amount, occurred_at, description, debt_id, source)
    values (p_account_id,
            case when p_direction = 'payable' then 'debt_in' else 'debt_out' end,
            p_amount, coalesce(p_occurred_at, now()),
            coalesce(nullif(btrim(p_description), ''),
                     public.i18n_msg(public.user_lang(), case when p_direction = 'payable' then 'borrow_from' else 'lend_to' end) || btrim(p_person_name)),
            v_id, p_source);
  end if;
  return v_id;
end $$;

create or replace function public.pay_debt(
  p_debt_id    uuid,
  p_amount     numeric,
  p_account_id uuid default null,
  p_paid_at    timestamptz default now(),
  p_note       text default null,
  p_client_ref uuid default null
) returns uuid
language plpgsql set search_path = public as $$
declare
  v_debt      debts%rowtype;
  v_paid      numeric;
  v_remaining numeric;
  v_pay_id    uuid;
begin
  if p_client_ref is not null then
    select id into v_pay_id from debt_payments where user_id = public.app_uid() and client_ref = p_client_ref;
    if found then return v_pay_id; end if;
  end if;

  -- kunci baris utang agar dua pembayaran bersamaan tidak melebihi sisa
  select * into v_debt from debts where id = p_debt_id for update;
  if not found then raise exception 'Data utang/piutang tidak ditemukan'; end if;

  select coalesce(sum(amount), 0) into v_paid from debt_payments where debt_id = p_debt_id;
  v_remaining := v_debt.amount - v_paid;
  if p_amount is null or p_amount <= 0 then raise exception 'Nominal pembayaran harus lebih dari 0'; end if;
  if p_amount > v_remaining then
    raise exception 'Nominal melebihi sisa (%).', v_remaining;
  end if;

  insert into debt_payments (debt_id, amount, account_id, paid_at, note, client_ref)
  values (p_debt_id, p_amount, p_account_id, coalesce(p_paid_at, now()), p_note, p_client_ref)
  returning id into v_pay_id;

  if p_account_id is not null then
    insert into transactions (account_id, kind, amount, occurred_at, description, note, debt_id, debt_payment_id)
    values (p_account_id,
            case when v_debt.direction = 'payable' then 'debt_repay' else 'debt_collect' end,
            p_amount, coalesce(p_paid_at, now()),
            public.i18n_msg(public.user_lang(), case when v_debt.direction = 'payable' then 'pay_debt_to' else 'recv_from' end)
              || v_debt.person_name,
            p_note, p_debt_id, v_pay_id);
  end if;

  update debts set status = case when v_paid + p_amount >= amount then 'paid' else 'partial' end
   where id = p_debt_id;
  return v_pay_id;
end $$;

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
                           then format(public.i18n_msg(public.user_lang(), 'installment'), v_paid, b.total_installments) else '' end;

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
          public.i18n_msg(public.user_lang(), 'subscription') || s.name, 'ewallet', s.id, s.next_payment_date, p_source, p_client_ref)
  returning id into v_tx;

  update subscriptions
     set next_payment_date = public.next_occurrence(next_payment_date, period, anchor_day)
   where id = s.id;
  return v_tx;
end $$;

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
end $$;
