-- Akun gabungan (opsional, mis. suami-istri): pasangan (member) memakai data milik pemilik (owner) setelah DISETUJUI.
-- Tabel ini hanya dikelola server (tanpa akses app_user). Data keuangan tetap satu pemilik; pasangan mengakses lewat app.user_id = owner.
create table public.household_links (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null references public.users (id) on delete cascade,
  member_id   uuid not null references public.users (id) on delete cascade,
  status      text not null default 'pending' check (status in ('pending', 'active')),
  created_at  timestamptz not null default now(),
  approved_at timestamptz,
  check (owner_id <> member_id)
);
create unique index household_links_owner_uidx  on public.household_links (owner_id);   -- satu pasangan per pemilik
create unique index household_links_member_uidx on public.household_links (member_id);  -- satu rumah tangga per pasangan
revoke all on public.household_links from app_user;

-- Satu akun tidak boleh sekaligus pemilik di satu tautan dan pasangan di tautan lain (mencegah rantai akses).
create or replace function public.household_links_guard() returns trigger language plpgsql as $$
begin
  if exists (select 1 from public.household_links h where h.id <> new.id and (h.member_id = new.owner_id or h.owner_id = new.member_id)) then
    raise exception 'Akun sudah tergabung di akun gabungan lain.';
  end if;
  return new;
end $$;
create trigger household_links_guard before insert or update on public.household_links
  for each row execute function public.household_links_guard();

-- Pelaku sebenarnya (akun yang login). Untuk pasangan, app.user_id = pemilik data, app.actor_id = dirinya sendiri.
create or replace function public.app_actor() returns uuid
language sql stable as $$ select coalesce(nullif(current_setting('app.actor_id', true), '')::uuid, public.app_uid()) $$;
grant execute on function public.app_actor() to app_user;

-- Perangkat push dicatat per pelaku, supaya pasangan yang keluar tidak lagi menerima pengingat pemilik.
alter table public.push_subscriptions add column actor_id uuid references public.users (id) on delete cascade;
create or replace function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text, p_ua text default null)
returns void language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public.app_uid(); v_actor uuid := public.app_actor();
begin
  if v_uid is null then raise exception 'Tidak terautentikasi'; end if;
  delete from push_subscriptions where endpoint = p_endpoint and (user_id <> v_uid or actor_id is distinct from v_actor);
  insert into push_subscriptions (user_id, actor_id, endpoint, p256dh, auth, user_agent)
  values (v_uid, v_actor, p_endpoint, p_p256dh, p_auth, left(p_ua, 300))
  on conflict (endpoint) do update set p256dh = excluded.p256dh, auth = excluded.auth, user_agent = excluded.user_agent;
  delete from push_subscriptions where user_id = v_uid and id in (
    select id from push_subscriptions where user_id = v_uid order by created_at desc offset 10);
end $$;
revoke execute on function public.save_push_subscription(text, text, text, text) from public;
grant execute on function public.save_push_subscription(text, text, text, text) to app_user;
