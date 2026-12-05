-- "Dicatat oleh" (siapa yang mencatat) + izin per bagian untuk akun gabungan.
alter table public.transactions add column created_by uuid references public.users (id) on delete set null default public.app_actor();

-- Izin pasangan per bagian: {"transactions":"view", ...}; kunci yang tidak ada = boleh ubah ("edit"). Diatur oleh pemilik data.
alter table public.household_links add column permissions jsonb not null default '{}'::jsonb
  check (jsonb_typeof(permissions) = 'object');

-- Nama pencatat untuk ditampilkan. Hanya terisi bila data ini sedang dipakai bersama, dan hanya untuk pemilik data atau pasangannya
-- (profil lain tidak bisa dibaca lewat RLS, jadi fungsi ini sengaja security definer dan sempit).
create or replace function public.household_member_name(p_id uuid) returns text
language sql stable security definer set search_path = public as $$
  select coalesce(nullif(p.full_name, ''), split_part(u.email, '@', 1))
    from household_links h
    join users u on u.id = p_id
    left join profiles p on p.id = p_id
   where h.status = 'active' and h.owner_id = public.app_uid() and p_id in (h.owner_id, h.member_id)
$$;
revoke execute on function public.household_member_name(uuid) from public;
grant execute on function public.household_member_name(uuid) to app_user;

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
       t.period_date,
       t.alloc_method,
       t.alloc_pocket_id,
       pk.name as alloc_pocket_name,
       t.alloc_amount,
       t.alloc_overdraw,
       t.alloc_at,
       a.type as account_type,
       coalesce((select sum(r.amount) from public.cc_reservations r where r.transaction_id = t.id and r.status <> 'released'), 0) as reserved_amount,
       t.created_by,
       public.household_member_name(t.created_by) as created_by_name
from public.transactions t
join public.accounts a on a.id = t.account_id
left join public.categories c on c.id = t.category_id
left join public.pockets pk on pk.id = t.alloc_pocket_id;
