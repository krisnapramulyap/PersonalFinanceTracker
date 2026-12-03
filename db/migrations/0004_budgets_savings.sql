-- =====================================================================
-- Tahap 4: anggaran & target tabungan
-- =====================================================================

-- Anggaran harus untuk kategori pengeluaran
create or replace function public.check_budget_category() returns trigger
language plpgsql as $$
begin
  if not exists (select 1 from public.categories where id = new.category_id and kind = 'expense') then
    raise exception 'Anggaran hanya bisa dibuat untuk kategori pengeluaran';
  end if;
  return new;
end $$;
create trigger budgets_check_category before insert or update of category_id on public.budgets
  for each row execute function public.check_budget_category();

-- Progres anggaran satu bulan (p_month = tanggal 1). Pengeluaran = transaksi 'expense' saja
-- (transfer, utang, dan alokasi tabungan tidak ikut dihitung).
create or replace function public.budget_progress(p_month date, p_tz text default 'Asia/Jakarta')
returns jsonb language plpgsql stable set search_path = public as $$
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
    select category_id, sum(amount) as total, count(*) as cnt
      from transactions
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
end $$;

-- Salin anggaran dari bulan lain (tidak menimpa yang sudah ada)
create or replace function public.copy_budgets(p_from date, p_to date) returns int
language plpgsql set search_path = public as $$
declare n int;
begin
  p_from := date_trunc('month', p_from)::date;
  p_to   := date_trunc('month', p_to)::date;
  insert into budgets (category_id, month, amount)
  select category_id, p_to, amount from budgets where month = p_from
  on conflict (user_id, category_id, month) do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

-- Setoran / penarikan target tabungan.
-- Tabungan adalah ALOKASI dari saldo rekening yang sudah ada: tidak mengubah saldo rekening,
-- bukan pemasukan/pengeluaran. Total alokasi pada satu rekening tidak boleh melebihi saldonya.
create or replace function public.savings_move(
  p_goal_id     uuid,
  p_kind        text,
  p_amount      numeric,
  p_occurred_at timestamptz default now(),
  p_note        text default null,
  p_client_ref  uuid default null
) returns uuid
language plpgsql set search_path = public as $$
declare
  g        savings_goals%rowtype;
  v_saved  numeric;
  v_alloc  numeric;
  v_bal    numeric;
  v_id     uuid;
begin
  if p_client_ref is not null then
    select id into v_id from savings_movements where user_id = public.app_uid() and client_ref = p_client_ref;
    if found then return v_id; end if;
  end if;
  if p_kind not in ('deposit', 'withdraw') then raise exception 'Jenis mutasi tidak valid'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'Nominal harus lebih dari 0'; end if;

  select * into g from savings_goals where id = p_goal_id for update;
  if not found then raise exception 'Target tabungan tidak ditemukan'; end if;
  if g.is_archived then raise exception 'Target tabungan ini sudah diarsipkan'; end if;

  select coalesce(sum(case when kind = 'deposit' then amount else -amount end), 0) into v_saved
    from savings_movements where goal_id = g.id;

  if p_kind = 'withdraw' then
    if p_amount > v_saved then raise exception 'Penarikan melebihi dana terkumpul (%).', v_saved; end if;
  elsif g.account_id is not null then
    select coalesce(sum(case when m.kind = 'deposit' then m.amount else -m.amount end), 0) into v_alloc
      from savings_movements m join savings_goals sg on sg.id = m.goal_id
     where sg.account_id = g.account_id and not sg.is_archived;
    select balance into v_bal from account_balances where id = g.account_id;
    if v_alloc + p_amount > v_bal then
      raise exception 'Saldo rekening tidak cukup untuk dialokasikan. Tersedia %.', greatest(v_bal - v_alloc, 0);
    end if;
  end if;

  insert into savings_movements (goal_id, kind, amount, occurred_at, note, client_ref)
  values (g.id, p_kind, p_amount, coalesce(p_occurred_at, now()), p_note, p_client_ref)
  returning id into v_id;
  return v_id;
end $$;
