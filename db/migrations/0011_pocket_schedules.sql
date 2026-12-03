-- Jadwal alokasi otomatis: pada tanggal jatuh tempo, uang dari saldo utama (belum dialokasikan) dipindah ke Pocket
-- bila saldonya cukup. Tidak pernah mengurangi saldo rekening (hanya memindah alokasi), tidak membuat transaksi.
create table public.pocket_schedules (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default public.app_uid() references public.users (id) on delete cascade,
  pocket_id     uuid not null,
  amount        numeric(18, 2) not null check (amount > 0),
  period        text not null check (period in ('weekly', 'monthly')),
  anchor_day    int check (anchor_day between 1 and 31),
  next_run_date date not null,
  -- bila saldo utama belum cukup: 'wait' = coba lagi tiap hari sampai cukup, 'skip' = lewati periode ini
  on_short      text not null default 'wait' check (on_short in ('wait', 'skip')),
  is_active     boolean not null default true,
  last_run_date date,
  last_status   text check (last_status in ('done', 'waiting', 'skipped', 'failed')),
  created_at    timestamptz not null default clock_timestamp(),   -- urutan prioritas stabil walau dibuat dalam satu transaksi
  updated_at    timestamptz not null default now(),
  unique (id, user_id),
  foreign key (pocket_id, user_id) references public.pockets (id, user_id) on delete cascade
);
create index pocket_schedules_due_idx on public.pocket_schedules (is_active, next_run_date);
create trigger pocket_schedules_updated_at before update on public.pocket_schedules
  for each row execute function public.set_updated_at();
alter table public.pocket_schedules enable row level security;
create policy "own rows" on public.pocket_schedules for all to app_user
  using (user_id = (select public.app_uid())) with check (user_id = (select public.app_uid()));

create or replace function public.set_schedule_anchor() returns trigger language plpgsql as $$
begin
  if new.period = 'monthly' and new.anchor_day is null then new.anchor_day := extract(day from new.next_run_date)::int; end if;
  if new.period = 'weekly' then new.anchor_day := null; end if;
  return new;
end $$;
create trigger pocket_schedules_anchor before insert or update of period, next_run_date on public.pocket_schedules
  for each row execute function public.set_schedule_anchor();

-- Jalankan jadwal yang jatuh tempo untuk pengguna saat ini. Urutan: tanggal terlama dulu, lalu yang dibuat lebih dulu
-- (prioritas bila saldo utama tidak cukup untuk semuanya). Periode yang terlewat TIDAK ditumpuk: satu alokasi per jalan.
-- Mengembalikan jumlah alokasi yang dipindahkan.
create or replace function public.run_pocket_schedules(p_today date default current_date)
returns int language plpgsql set search_path = public as $$
declare
  s pocket_schedules;
  p pockets;
  v_next date;
  n int := 0;
begin
  for s in select * from pocket_schedules where is_active and next_run_date <= p_today order by next_run_date, created_at, id for update loop
    select * into p from pockets where id = s.pocket_id;
    if not found or p.status <> 'active' then
      update pocket_schedules set is_active = false, last_status = 'failed', last_run_date = p_today where id = s.id;
      continue;
    end if;
    perform public.lock_account(p.account_id);
    v_next := s.next_run_date;
    loop
      v_next := public.next_occurrence(v_next, s.period, s.anchor_day);
      exit when v_next > p_today;
    end loop;
    if public.account_unallocated(p.account_id) >= s.amount then
      perform public.pocket_allocate(s.pocket_id, s.amount, 'auto:schedule');
      update pocket_schedules set next_run_date = v_next, last_run_date = p_today, last_status = 'done' where id = s.id;
      n := n + 1;
    elsif s.on_short = 'skip' then
      update pocket_schedules set next_run_date = v_next, last_run_date = p_today, last_status = 'skipped' where id = s.id;
    else
      update pocket_schedules set last_run_date = p_today, last_status = 'waiting' where id = s.id;
    end if;
  end loop;
  return n;
end $$;
grant execute on function public.run_pocket_schedules(date) to app_user;

-- Cron: semua pengguna (seperti process_all_due_subscriptions)
create or replace function public.process_all_pocket_schedules(p_today date default current_date)
returns int language plpgsql set search_path = public as $$
declare u uuid; n int := 0;
begin
  for u in select distinct user_id from pocket_schedules where is_active and next_run_date <= p_today loop
    perform set_config('app.user_id', u::text, true);
    n := n + public.run_pocket_schedules(p_today);
  end loop;
  perform set_config('app.user_id', '', true);
  return n;
end $$;
revoke execute on function public.process_all_pocket_schedules(date) from public, app_user;
