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
revoke execute on function public.delete_transaction(uuid) from public, anon;
grant execute on function public.delete_transaction(uuid) to authenticated;
