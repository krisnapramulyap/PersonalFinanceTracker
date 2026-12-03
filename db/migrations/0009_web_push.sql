-- Notifikasi push (Web Push): langganan per perangkat + penanda pengingat yang sudah dikirim.
create table public.push_subscriptions (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default public.app_uid() references public.users (id) on delete cascade,
  endpoint   text not null unique,
  p256dh     text not null,
  auth       text not null,
  user_agent text,
  created_at timestamptz not null default now()
);
create index push_subscriptions_user_idx on public.push_subscriptions (user_id);
alter table public.push_subscriptions enable row level security;
create policy "own rows" on public.push_subscriptions for all to app_user
  using (user_id = (select public.app_uid())) with check (user_id = (select public.app_uid()));

alter table public.reminders add column pushed_at timestamptz;

-- Satu perangkat (endpoint) hanya milik satu akun: bila browser dipakai bergantian, langganan dipindah ke akun yang sedang masuk.
-- Maksimal 10 perangkat per akun (yang terlama dibuang).
create or replace function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text, p_ua text default null)
returns void language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public.app_uid();
begin
  if v_uid is null then raise exception 'Tidak terautentikasi'; end if;
  delete from push_subscriptions where endpoint = p_endpoint and user_id <> v_uid;
  insert into push_subscriptions (user_id, endpoint, p256dh, auth, user_agent)
  values (v_uid, p_endpoint, p_p256dh, p_auth, left(p_ua, 300))
  on conflict (endpoint) do update set p256dh = excluded.p256dh, auth = excluded.auth, user_agent = excluded.user_agent;
  delete from push_subscriptions where user_id = v_uid and id in (
    select id from push_subscriptions where user_id = v_uid order by created_at desc offset 10);
end $$;
revoke execute on function public.save_push_subscription(text, text, text, text) from public;
grant execute on function public.save_push_subscription(text, text, text, text) to app_user;
