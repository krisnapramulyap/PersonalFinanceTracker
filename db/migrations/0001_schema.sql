-- =====================================================================
-- Smart Finance Tracker — skema inti (PostgreSQL standar; berjalan di Neon/Vercel Postgres)
-- ---------------------------------------------------------------------
-- Keamanan data: aplikasi terhubung sebagai pemilik skema, lalu SETIAP request berjalan di
-- dalam transaksi dengan `SET LOCAL ROLE app_user` dan `app.user_id` = pengguna login.
-- Row Level Security memakai app_uid(), sehingga data antar pengguna terisolasi di level database.
--
-- Prinsip pencatatan (basis kas):
--   * Setiap baris `transactions` mempengaruhi TEPAT SATU rekening.
--   * Saldo rekening = initial_balance + SUM(signed_amount); tidak ada saldo yang disimpan.
--   * Hanya kind 'income' dan 'expense' yang dihitung sebagai pemasukan / pengeluaran.
--   * Operasi multi-baris (transfer, utang, bayar tagihan) dilakukan dalam satu transaksi database.
--   * `client_ref` (UUID dari klien) + unique index = idempotensi.
-- =====================================================================

do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'app_user') then
    create role app_user nologin;
  end if;
end $$;
-- agar pemilik skema (peran koneksi) boleh `SET ROLE app_user`
do $$ begin execute format('grant app_user to %I', current_user); exception when others then null; end $$;

grant usage on schema public to app_user;
alter default privileges in schema public grant select, insert, update, delete on tables to app_user;

create or replace function public.app_uid() returns uuid
language sql stable as $$ select nullif(current_setting('app.user_id', true), '')::uuid $$;

create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ---------------------------------------------------------------------
-- Autentikasi (hanya dapat diakses peran koneksi, TIDAK oleh app_user)
-- ---------------------------------------------------------------------
create table public.users (
  id            uuid primary key default gen_random_uuid(),
  email         text not null check (char_length(email) between 3 and 254),
  password_hash text not null,
  created_at    timestamptz not null default now()
);
create unique index users_email_uq on public.users (lower(email));

create table public.sessions (
  token_hash text primary key,                 -- SHA-256 dari token acak (token asli hanya ada di cookie)
  user_id    uuid not null references public.users (id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  user_agent text
);
create index sessions_user_idx on public.sessions (user_id);
create index sessions_expires_idx on public.sessions (expires_at);

create table public.auth_attempts (
  id         bigint generated always as identity primary key,
  key        text not null,                    -- "email|ip"
  created_at timestamptz not null default now()
);
create index auth_attempts_key_idx on public.auth_attempts (key, created_at desc);

-- ---------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------
create table public.profiles (
  id                 uuid primary key references public.users (id) on delete cascade,
  full_name          text check (char_length(full_name) <= 100),
  avatar_url         text,
  currency           text not null default 'IDR' check (char_length(currency) = 3),
  date_format        text not null default 'dd/MM/yyyy',
  timezone           text not null default 'Asia/Jakarta',
  theme              text not null default 'system' check (theme in ('light', 'dark', 'system')),
  notification_prefs jsonb not null default jsonb_build_object(
                       'bills', true, 'debts', true, 'budgets', true,
                       'savings', true, 'daily_log', false, 'days_before', 3),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- accounts (rekening & e-wallet)
-- ---------------------------------------------------------------------
create table public.accounts (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default public.app_uid() references public.users (id) on delete cascade,
  name            text not null check (char_length(btrim(name)) between 1 and 60),
  type            text not null default 'bank'
                    check (type in ('cash', 'bank', 'ewallet', 'savings', 'credit', 'other')),
  icon            text not null default 'wallet',
  color           text not null default '#059669',
  initial_balance numeric(18, 2) not null default 0,
  is_active       boolean not null default true,
  sort_order      int not null default 0,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (id, user_id)
);
create unique index accounts_user_name_uq on public.accounts (user_id, lower(name));
create trigger accounts_updated_at before update on public.accounts
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- categories
-- ---------------------------------------------------------------------
create table public.categories (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default public.app_uid() references public.users (id) on delete cascade,
  name       text not null check (char_length(btrim(name)) between 1 and 50),
  kind       text not null check (kind in ('income', 'expense')),
  icon       text not null default 'circle',
  color      text not null default '#64748b',
  is_default boolean not null default false,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  unique (id, user_id)
);
create unique index categories_user_kind_name_uq on public.categories (user_id, kind, lower(name));

-- ---------------------------------------------------------------------
-- transfers (header; sisi debit/kredit ada di transactions)
-- ---------------------------------------------------------------------
create table public.transfers (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default public.app_uid() references public.users (id) on delete cascade,
  from_account_id uuid not null,
  to_account_id   uuid not null,
  amount          numeric(18, 2) not null check (amount > 0),
  fee             numeric(18, 2) not null default 0 check (fee >= 0),
  occurred_at     timestamptz not null default now(),
  description     text,
  note            text,
  client_ref      uuid,
  created_at      timestamptz not null default now(),
  unique (id, user_id),
  check (from_account_id <> to_account_id),
  foreign key (from_account_id, user_id) references public.accounts (id, user_id),
  foreign key (to_account_id, user_id) references public.accounts (id, user_id)
);
create unique index transfers_client_ref_uq on public.transfers (user_id, client_ref) where client_ref is not null;

-- ---------------------------------------------------------------------
-- debts (utang = payable, piutang = receivable)
-- ---------------------------------------------------------------------
create table public.debts (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default public.app_uid() references public.users (id) on delete cascade,
  direction    text not null check (direction in ('payable', 'receivable')),
  person_name  text not null check (char_length(btrim(person_name)) between 1 and 80),
  amount       numeric(18, 2) not null check (amount > 0),
  account_id   uuid,
  occurred_at  timestamptz not null default now(),
  due_date     date,
  description  text,
  status       text not null default 'unpaid' check (status in ('unpaid', 'partial', 'paid')),
  client_ref   uuid,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (id, user_id),
  foreign key (account_id, user_id) references public.accounts (id, user_id)
);
create unique index debts_client_ref_uq on public.debts (user_id, client_ref) where client_ref is not null;
create index debts_user_status_idx on public.debts (user_id, status, due_date);
create trigger debts_updated_at before update on public.debts
  for each row execute function public.set_updated_at();

create table public.debt_payments (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default public.app_uid() references public.users (id) on delete cascade,
  debt_id    uuid not null,
  amount     numeric(18, 2) not null check (amount > 0),
  account_id uuid,
  paid_at    timestamptz not null default now(),
  note       text,
  client_ref uuid,
  created_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (debt_id, user_id) references public.debts (id, user_id) on delete cascade,
  foreign key (account_id, user_id) references public.accounts (id, user_id)
);
create unique index debt_payments_client_ref_uq on public.debt_payments (user_id, client_ref) where client_ref is not null;
create index debt_payments_debt_idx on public.debt_payments (debt_id);

-- ---------------------------------------------------------------------
-- bills (tagihan & cicilan) dan subscriptions (langganan)
-- ---------------------------------------------------------------------
create table public.bills (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null default public.app_uid() references public.users (id) on delete cascade,
  name               text not null check (char_length(btrim(name)) between 1 and 80),
  bill_type          text not null default 'other'
                       check (bill_type in ('vehicle_loan', 'mortgage', 'credit_card', 'electricity',
                                            'water', 'internet', 'phone', 'other')),
  amount             numeric(18, 2) not null check (amount > 0),
  next_due_date      date not null,
  frequency          text not null default 'monthly' check (frequency in ('once', 'weekly', 'monthly', 'yearly')),
  account_id         uuid,
  category_id        uuid,
  total_installments int check (total_installments is null or total_installments > 0),
  paid_installments  int not null default 0 check (paid_installments >= 0),
  remind_days_before int not null default 3 check (remind_days_before between 0 and 30),
  is_active          boolean not null default true,
  note               text,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  unique (id, user_id),
  foreign key (account_id, user_id) references public.accounts (id, user_id),
  foreign key (category_id, user_id) references public.categories (id, user_id) on delete set null (category_id)
);
create index bills_user_due_idx on public.bills (user_id, is_active, next_due_date);
create trigger bills_updated_at before update on public.bills
  for each row execute function public.set_updated_at();

create table public.subscriptions (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null default public.app_uid() references public.users (id) on delete cascade,
  name               text not null check (char_length(btrim(name)) between 1 and 80),
  amount             numeric(18, 2) not null check (amount > 0),
  period             text not null default 'monthly' check (period in ('weekly', 'monthly', 'yearly')),
  next_payment_date  date not null,
  account_id         uuid,
  category_id        uuid,
  auto_record        boolean not null default false,
  remind_days_before int not null default 2 check (remind_days_before between 0 and 30),
  is_active          boolean not null default true,
  note               text,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  unique (id, user_id),
  foreign key (account_id, user_id) references public.accounts (id, user_id),
  foreign key (category_id, user_id) references public.categories (id, user_id) on delete set null (category_id)
);
create index subscriptions_user_next_idx on public.subscriptions (user_id, is_active, next_payment_date);
create trigger subscriptions_updated_at before update on public.subscriptions
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- import_history
-- ---------------------------------------------------------------------
create table public.import_history (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default public.app_uid() references public.users (id) on delete cascade,
  file_name      text not null,
  account_id     uuid,
  row_count      int not null default 0,
  imported_count int not null default 0,
  skipped_count  int not null default 0,
  created_at     timestamptz not null default now(),
  unique (id, user_id),
  foreign key (account_id, user_id) references public.accounts (id, user_id) on delete set null (account_id)
);

-- ---------------------------------------------------------------------
-- transactions (buku besar)
-- ---------------------------------------------------------------------
create table public.transactions (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default public.app_uid() references public.users (id) on delete cascade,
  account_id      uuid not null,
  category_id     uuid,
  kind            text not null check (kind in (
                    'income', 'expense',            -- dihitung sebagai pemasukan / pengeluaran
                    'transfer_in', 'transfer_out',  -- perpindahan antar rekening sendiri
                    'debt_in',                      -- menerima pinjaman (utang bertambah)
                    'debt_out',                     -- memberi pinjaman (piutang bertambah)
                    'debt_repay',                   -- membayar utang
                    'debt_collect'                  -- menerima pelunasan piutang
                  )),
  amount          numeric(18, 2) not null check (amount > 0),
  signed_amount   numeric(18, 2) generated always as (
                    case when kind in ('income', 'transfer_in', 'debt_in', 'debt_collect')
                         then amount else -amount end) stored,
  occurred_at     timestamptz not null default now(),
  description     text check (char_length(description) <= 200),
  note            text check (char_length(note) <= 1000),
  payment_method  text check (payment_method in ('cash', 'debit', 'credit', 'transfer', 'qris', 'ewallet', 'other')),
  merchant        text check (char_length(merchant) <= 120),
  items           jsonb,                    -- daftar barang hasil OCR (opsional)
  source          text not null default 'manual'
                    check (source in ('manual', 'voice', 'ocr', 'import', 'recurring', 'system')),
  transfer_id     uuid,
  debt_id         uuid,
  debt_payment_id uuid,
  bill_id         uuid,
  subscription_id uuid,
  period_date     date,                     -- periode tagihan/langganan yang dibayar
  import_id       uuid,
  import_hash     text,
  client_ref      uuid,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (id, user_id),
  foreign key (account_id, user_id) references public.accounts (id, user_id),
  foreign key (category_id, user_id) references public.categories (id, user_id) on delete set null (category_id),
  foreign key (transfer_id, user_id) references public.transfers (id, user_id) on delete cascade,
  foreign key (debt_id, user_id) references public.debts (id, user_id) on delete cascade,
  foreign key (debt_payment_id, user_id) references public.debt_payments (id, user_id) on delete cascade,
  foreign key (bill_id, user_id) references public.bills (id, user_id) on delete set null (bill_id),
  foreign key (subscription_id, user_id) references public.subscriptions (id, user_id) on delete set null (subscription_id),
  foreign key (import_id, user_id) references public.import_history (id, user_id) on delete set null (import_id),
  -- konsistensi jenis transaksi
  check (kind not in ('transfer_in', 'transfer_out') or transfer_id is not null),
  check (kind not in ('debt_in', 'debt_out', 'debt_repay', 'debt_collect') or debt_id is not null),
  check (kind in ('income', 'expense') or category_id is null)
);
create unique index transactions_client_ref_uq on public.transactions (user_id, client_ref) where client_ref is not null;
create unique index transactions_import_hash_uq on public.transactions (user_id, import_hash) where import_hash is not null;
create unique index transactions_bill_period_uq on public.transactions (bill_id, period_date) where bill_id is not null and period_date is not null;
create unique index transactions_sub_period_uq on public.transactions (subscription_id, period_date) where subscription_id is not null and period_date is not null;
create index transactions_user_date_idx on public.transactions (user_id, occurred_at desc);
create index transactions_account_idx on public.transactions (account_id, occurred_at desc);
create index transactions_category_idx on public.transactions (category_id);
create index transactions_transfer_idx on public.transactions (transfer_id) where transfer_id is not null;
create index transactions_debt_idx on public.transactions (debt_id) where debt_id is not null;
create trigger transactions_updated_at before update on public.transactions
  for each row execute function public.set_updated_at();

-- kategori harus sesuai jenis transaksi (pengeluaran -> kategori pengeluaran)
create or replace function public.check_transaction_category()
returns trigger language plpgsql as $$
declare v_kind text;
begin
  if new.category_id is not null then
    select kind into v_kind from public.categories where id = new.category_id;
    if v_kind is distinct from new.kind then
      raise exception 'Kategori tidak sesuai dengan jenis transaksi' using errcode = '23514';
    end if;
  end if;
  return new;
end $$;
create trigger transactions_check_category before insert or update of category_id, kind on public.transactions
  for each row execute function public.check_transaction_category();

-- ---------------------------------------------------------------------
-- attachments (bukti transaksi di Supabase Storage)
-- ---------------------------------------------------------------------
create table public.attachments (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default public.app_uid() references public.users (id) on delete cascade,
  transaction_id uuid,
  file_name      text,
  mime_type      text,
  size_bytes     int,
  created_at     timestamptz not null default now(),
  foreign key (transaction_id, user_id) references public.transactions (id, user_id) on delete cascade
);
create index attachments_tx_idx on public.attachments (transaction_id);
create unique index attachments_id_user_uq on public.attachments (id, user_id);

-- Isi berkas dipisah dari metadata agar daftar lampiran tetap ringan. Dilayani lewat /api/attachments/:id.
create table public.attachment_data (
  attachment_id uuid primary key,
  user_id       uuid not null default public.app_uid() references public.users (id) on delete cascade,
  data          bytea not null check (octet_length(data) <= 4000000),
  foreign key (attachment_id, user_id) references public.attachments (id, user_id) on delete cascade
);

-- ---------------------------------------------------------------------
-- budgets (anggaran per kategori per bulan)
-- ---------------------------------------------------------------------
create table public.budgets (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default public.app_uid() references public.users (id) on delete cascade,
  category_id uuid not null,
  month       date not null check (extract(day from month) = 1),
  amount      numeric(18, 2) not null check (amount > 0),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (user_id, category_id, month),
  foreign key (category_id, user_id) references public.categories (id, user_id) on delete cascade
);
create trigger budgets_updated_at before update on public.budgets
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- savings goals
-- Uang target tabungan adalah ALOKASI dari saldo rekening yang sudah
-- ada, bukan kas baru — jadi tidak pernah ditambahkan ke total saldo.
-- ---------------------------------------------------------------------
create table public.savings_goals (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default public.app_uid() references public.users (id) on delete cascade,
  name          text not null check (char_length(btrim(name)) between 1 and 80),
  target_amount numeric(18, 2) not null check (target_amount > 0),
  target_date   date,
  account_id    uuid,
  icon          text not null default 'piggy-bank',
  color         text not null default '#059669',
  is_archived   boolean not null default false,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (id, user_id),
  foreign key (account_id, user_id) references public.accounts (id, user_id) on delete set null (account_id)
);
create trigger savings_goals_updated_at before update on public.savings_goals
  for each row execute function public.set_updated_at();

create table public.savings_movements (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default public.app_uid() references public.users (id) on delete cascade,
  goal_id     uuid not null,
  kind        text not null check (kind in ('deposit', 'withdraw')),
  amount      numeric(18, 2) not null check (amount > 0),
  occurred_at timestamptz not null default now(),
  note        text,
  transfer_id uuid,
  client_ref  uuid,
  created_at  timestamptz not null default now(),
  foreign key (goal_id, user_id) references public.savings_goals (id, user_id) on delete cascade,
  foreign key (transfer_id, user_id) references public.transfers (id, user_id) on delete set null (transfer_id)
);
create unique index savings_movements_client_ref_uq on public.savings_movements (user_id, client_ref) where client_ref is not null;
create index savings_movements_goal_idx on public.savings_movements (goal_id, occurred_at);

-- ---------------------------------------------------------------------
-- reminders
-- ---------------------------------------------------------------------
create table public.reminders (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default public.app_uid() references public.users (id) on delete cascade,
  type       text not null check (type in ('bill', 'subscription', 'debt', 'budget', 'savings', 'daily_log')),
  title      text not null,
  message    text,
  due_date   date not null,
  ref_id     uuid,
  is_read    boolean not null default false,
  created_at timestamptz not null default now()
);
create unique index reminders_dedupe_uq on public.reminders (user_id, type, coalesce(ref_id, '00000000-0000-0000-0000-000000000000'::uuid), due_date);
create index reminders_user_unread_idx on public.reminders (user_id, is_read, due_date);

-- =====================================================================
-- Views (security_invoker -> RLS tabel dasar tetap berlaku)
-- =====================================================================
create view public.account_balances with (security_invoker = true) as
select a.*,
       a.initial_balance + coalesce(t.total, 0) as balance,
       coalesce(t.tx_count, 0)                  as tx_count
from public.accounts a
left join (
  select account_id, sum(signed_amount) as total, count(*) as tx_count
  from public.transactions group by account_id
) t on t.account_id = a.id;

create view public.debt_balances with (security_invoker = true) as
select d.*,
       coalesce(p.paid, 0)            as paid_amount,
       d.amount - coalesce(p.paid, 0) as remaining_amount
from public.debts d
left join (
  select debt_id, sum(amount) as paid from public.debt_payments group by debt_id
) p on p.debt_id = d.id;

create view public.savings_goal_progress with (security_invoker = true) as
select g.*,
       coalesce(m.saved, 0) as saved_amount,
       case when g.target_amount > 0
            then least(100, round(coalesce(m.saved, 0) / g.target_amount * 100, 1)) else 0 end as progress_pct
from public.savings_goals g
left join (
  select goal_id, sum(case when kind = 'deposit' then amount else -amount end) as saved
  from public.savings_movements group by goal_id
) m on m.goal_id = g.id;

-- =====================================================================
-- Row Level Security
-- =====================================================================
alter table public.profiles          enable row level security;
alter table public.accounts          enable row level security;
alter table public.categories        enable row level security;
alter table public.transfers         enable row level security;
alter table public.debts             enable row level security;
alter table public.debt_payments     enable row level security;
alter table public.bills             enable row level security;
alter table public.subscriptions     enable row level security;
alter table public.import_history    enable row level security;
alter table public.transactions      enable row level security;
alter table public.attachments       enable row level security;
alter table public.attachment_data   enable row level security;
alter table public.budgets           enable row level security;
alter table public.savings_goals     enable row level security;
alter table public.savings_movements enable row level security;
alter table public.reminders         enable row level security;

create policy "own profile" on public.profiles for all to app_user
  using (id = (select public.app_uid())) with check (id = (select public.app_uid()));

do $$
declare t text;
begin
  foreach t in array array['accounts', 'categories', 'transfers', 'debts', 'debt_payments', 'bills',
                           'subscriptions', 'import_history', 'transactions', 'attachments', 'attachment_data', 'budgets',
                           'savings_goals', 'savings_movements', 'reminders']
  loop
    execute format(
      'create policy "own rows" on public.%I for all to app_user
         using (user_id = (select public.app_uid())) with check (user_id = (select public.app_uid()))', t);
  end loop;
end $$;

-- =====================================================================
-- Pengguna baru: profil, kategori default, rekening "Uang Tunai"
-- =====================================================================
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, split_part(new.email, '@', 1));

  insert into public.categories (user_id, name, kind, icon, color, is_default, sort_order)
  select new.id, c.name, c.kind, c.icon, c.color, true, c.ord
  from (values
    ('Makanan & Minuman',   'expense', 'utensils',        '#f97316', 1),
    ('Transportasi',        'expense', 'car',             '#3b82f6', 2),
    ('Belanja',             'expense', 'shopping-bag',    '#ec4899', 3),
    ('Tagihan',             'expense', 'receipt',         '#eab308', 4),
    ('Kesehatan',           'expense', 'heart-pulse',     '#ef4444', 5),
    ('Hiburan',             'expense', 'clapperboard',    '#8b5cf6', 6),
    ('Pendidikan',          'expense', 'graduation-cap',  '#0ea5e9', 7),
    ('Kebutuhan Rumah',     'expense', 'house',           '#14b8a6', 8),
    ('Cicilan',             'expense', 'calendar-clock',  '#f59e0b', 9),
    ('Investasi',           'expense', 'trending-up',     '#10b981', 10),
    ('Liburan',             'expense', 'plane',           '#06b6d4', 11),
    ('Biaya Admin',         'expense', 'landmark',        '#64748b', 12),
    ('Lainnya',             'expense', 'circle-ellipsis', '#94a3b8', 13),
    ('Gaji',                'income',  'briefcase',       '#059669', 1),
    ('Bonus',               'income',  'sparkles',        '#22c55e', 2),
    ('Freelance',           'income',  'laptop',          '#0d9488', 3),
    ('Bisnis',              'income',  'store',           '#16a34a', 4),
    ('Investasi',           'income',  'trending-up',     '#10b981', 5),
    ('Hadiah',              'income',  'gift',            '#84cc16', 6),
    ('Penghasilan Lainnya', 'income',  'wallet',          '#65a30d', 7)
  ) as c(name, kind, icon, color, ord);

  insert into public.accounts (user_id, name, type, icon, color, sort_order)
  values (new.id, 'Uang Tunai', 'cash', 'banknote', '#059669', 0);

  return new;
end $$;

create trigger on_user_created after insert on public.users
  for each row execute function public.handle_new_user();

-- =====================================================================
-- RPC: operasi keuangan atomik (security invoker -> RLS berlaku)
-- =====================================================================

-- Transfer antar rekening sendiri (+ biaya admin opsional sebagai pengeluaran)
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
            'Transfer ' || (select name from accounts where id = p_from_account) ||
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
     where user_id = public.app_uid() and kind = 'expense' and lower(name) = 'biaya admin' limit 1;
    insert into transactions (account_id, category_id, kind, amount, occurred_at, description, transfer_id, source, payment_method)
    values (p_from_account, v_fee_cat, 'expense', p_fee, coalesce(p_occurred_at, now()),
            'Biaya admin ' || v_desc, v_id, p_source, 'transfer');
  end if;

  return v_id;
end $$;

-- Mencatat utang / piutang baru. Jika p_account_id diisi, kas ikut bergerak.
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
                     case when p_direction = 'payable' then 'Pinjam dari ' else 'Pinjamkan ke ' end || btrim(p_person_name)),
            v_id, p_source);
  end if;
  return v_id;
end $$;

-- Pembayaran utang / penerimaan pelunasan piutang (sebagian atau penuh)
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
            case when v_debt.direction = 'payable' then 'Bayar utang ke ' else 'Terima pelunasan dari ' end
              || v_debt.person_name,
            p_note, p_debt_id, v_pay_id);
  end if;

  update debts set status = case when v_paid + p_amount >= amount then 'paid' else 'partial' end
   where id = p_debt_id;
  return v_pay_id;
end $$;

-- Status utang ikut diperbarui jika pembayaran dihapus
create or replace function public.refresh_debt_status()
returns trigger language plpgsql as $$
begin
  update public.debts d
     set status = case
       when p.paid >= d.amount then 'paid'
       when p.paid > 0 then 'partial'
       else 'unpaid' end
    from (select coalesce(sum(amount), 0) as paid from public.debt_payments where debt_id = old.debt_id) p
   where d.id = old.debt_id;
  return null;
end $$;
create trigger debt_payments_after_delete after delete on public.debt_payments
  for each row execute function public.refresh_debt_status();

-- =====================================================================
-- RPC: ringkasan dashboard — semua angka dari data aktual
-- =====================================================================
create or replace function public.dashboard_summary(
  p_start timestamptz,
  p_end   timestamptz,          -- eksklusif
  p_tz    text default 'Asia/Jakarta'
) returns jsonb
language plpgsql stable set search_path = public as $$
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
  totals as (
    select
      coalesce(sum(amount) filter (where kind = 'income'), 0)  as income,
      coalesce(sum(amount) filter (where kind = 'expense'), 0) as expense,
      coalesce(sum(amount) filter (where signed_amount > 0 and kind <> 'transfer_in'), 0)  as cash_in,
      coalesce(sum(amount) filter (where signed_amount < 0 and kind <> 'transfer_out'), 0) as cash_out,
      count(*) filter (where kind in ('income', 'expense')) as tx_count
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
    from tx where kind in ('income', 'expense')
    group by 1
  ),
  by_cat as (
    select c.id, coalesce(c.name, 'Tanpa Kategori') as name,
           coalesce(c.color, '#94a3b8') as color, coalesce(c.icon, 'circle') as icon,
           sum(tx.amount) as total, count(*) as cnt
    from tx left join categories c on c.id = tx.category_id
    where tx.kind = 'expense'
    group by c.id, c.name, c.color, c.icon
  ),
  monthly as (
    select to_char(m, 'YYYY-MM') as month,
           coalesce(sum(t.amount) filter (where t.kind = 'income'), 0)  as income,
           coalesce(sum(t.amount) filter (where t.kind = 'expense'), 0) as expense
    from generate_series(date_trunc('month', now() at time zone p_tz) - interval '5 months',
                         date_trunc('month', now() at time zone p_tz), interval '1 month') m
    left join transactions t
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
end $$;


-- ---------------------------------------------------------------------
-- View untuk riwayat transaksi: nama rekening, kategori, dan jumlah lampiran dalam satu baris.
create view public.transaction_details with (security_invoker = true) as
select t.id, t.user_id, t.account_id, t.category_id, t.kind, t.amount, t.signed_amount, t.occurred_at,
       t.description, t.note, t.payment_method, t.merchant, t.items, t.source, t.transfer_id, t.debt_id,
       t.bill_id, t.subscription_id, t.created_at,
       a.name  as account_name,
       a.color as account_color,
       c.name  as category_name,
       c.icon  as category_icon,
       c.color as category_color,
       (select count(*) from public.attachments at where at.transaction_id = t.id) as attachment_count
from public.transactions t
join public.accounts a on a.id = t.account_id
left join public.categories c on c.id = t.category_id;

-- Hapus transaksi dengan aman: transfer ikut menghapus kedua sisinya; transaksi utang/piutang
-- harus dikelola dari halaman Utang & Piutang agar saldo utang tetap konsisten.
create or replace function public.delete_transaction(p_id uuid) returns void
language plpgsql set search_path = public as $$
declare v transactions%rowtype;
begin
  select * into v from transactions where id = p_id for update;
  if not found then raise exception 'Transaksi tidak ditemukan'; end if;
  if v.debt_id is not null then
    raise exception 'Transaksi ini terhubung dengan utang/piutang. Kelola dari halaman Utang & Piutang.';
  end if;
  if v.transfer_id is not null then
    delete from transfers where id = v.transfer_id;  -- cascade: semua sisi + biaya admin
  else
    delete from transactions where id = p_id;
  end if;
end $$;

-- Auth tables tidak boleh disentuh app_user
revoke all on public.users, public.sessions, public.auth_attempts from app_user;
