-- Log aktivitas ruang (Phase 9). HANYA MENAMBAH tabel + trigger baru; tidak mengubah tabel/logika yang ada.
-- Dicatat hanya untuk ruang yang punya anggota aktif selain pemilik (ruang bersama/akun gabungan); ruang pribadi tidak mencatat apa pun,
-- sehingga tidak menambah biaya pada impor/penulisan massal. Pelaku = app_actor() (akun yang login), pemilik data = user_id.
-- Hanya ringkasan kecil (jenis, nominal, deskripsi/nama) yang disimpan. Tabel hanya bisa DIBACA app_user; diisi trigger (security definer).
create table public.workspace_activity (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references public.users (id) on delete cascade,
  actor_id   uuid references public.users (id) on delete set null,
  action     text not null check (action in ('insert', 'update', 'delete')),
  entity     text not null check (entity in ('transaction', 'account')),
  entity_id  uuid not null,
  summary    jsonb not null default '{}'::jsonb check (jsonb_typeof(summary) = 'object'),
  created_at timestamptz not null default now()
);
create index workspace_activity_user_idx on public.workspace_activity (user_id, created_at desc, id desc);
alter table public.workspace_activity enable row level security;
create policy "own rows" on public.workspace_activity for select to app_user using (user_id = (select public.app_uid()));
revoke all on public.workspace_activity from app_user;
grant select on public.workspace_activity to app_user;

create or replace function public.log_activity() returns trigger
language plpgsql security definer set search_path = public as $$
declare r record; v_entity text := case tg_table_name when 'transactions' then 'transaction' else 'account' end; v_summary jsonb;
begin
  r := case when tg_op = 'DELETE' then old else new end;
  if not exists (select 1 from workspace_members where workspace_id = r.user_id and role <> 'owner' and status = 'active')
     and not exists (select 1 from household_links where owner_id = r.user_id and status = 'active') then
    return null;
  end if;
  if v_entity = 'transaction' then
    v_summary := jsonb_build_object('kind', r.kind, 'amount', r.amount, 'description', left(coalesce(r.description, r.merchant, ''), 120));
  else
    v_summary := jsonb_build_object('name', left(r.name, 80), 'type', r.type);
  end if;
  begin
    insert into workspace_activity (user_id, actor_id, action, entity, entity_id, summary)
    values (r.user_id, public.app_actor(), lower(tg_op), v_entity, r.id, v_summary);
  exception when foreign_key_violation then null;   -- pemilik sedang dihapus (cascade)
  end;
  return null;
end $$;

create trigger transactions_activity_ins_del after insert or delete on public.transactions
  for each row execute function public.log_activity();
create trigger transactions_activity_upd after update on public.transactions
  for each row when (old.amount is distinct from new.amount or old.kind is distinct from new.kind or old.description is distinct from new.description
                     or old.account_id is distinct from new.account_id or old.category_id is distinct from new.category_id or old.occurred_at is distinct from new.occurred_at)
  execute function public.log_activity();
create trigger accounts_activity_ins_del after insert or delete on public.accounts
  for each row execute function public.log_activity();
create trigger accounts_activity_upd after update on public.accounts
  for each row when (old.name is distinct from new.name or old.is_active is distinct from new.is_active or old.type is distinct from new.type)
  execute function public.log_activity();
