-- Membatalkan pembayaran tagihan/langganan harus mengembalikan jadwalnya,
-- dan hanya pembayaran TERAKHIR yang boleh dibatalkan agar urutan periode tetap utuh.
create or replace function public.delete_transaction(p_id uuid) returns void
language plpgsql set search_path = public as $$
declare v transactions%rowtype;
begin
  select * into v from transactions where id = p_id for update;
  if not found then raise exception 'Transaksi tidak ditemukan'; end if;
  if v.debt_id is not null then
    raise exception 'Transaksi ini terhubung dengan utang/piutang. Kelola dari halaman Utang & Piutang.';
  end if;

  if v.bill_id is not null and v.period_date is not null then
    if exists (select 1 from transactions where bill_id = v.bill_id and period_date > v.period_date) then
      raise exception 'Hanya pembayaran tagihan yang terakhir yang bisa dibatalkan.';
    end if;
    update bills set next_due_date = v.period_date,
                     paid_installments = greatest(paid_installments - 1, 0),
                     is_active = true
     where id = v.bill_id;
  elsif v.subscription_id is not null and v.period_date is not null then
    if exists (select 1 from transactions where subscription_id = v.subscription_id and period_date > v.period_date) then
      raise exception 'Hanya pembayaran langganan yang terakhir yang bisa dibatalkan.';
    end if;
    update subscriptions set next_payment_date = v.period_date where id = v.subscription_id;
  end if;

  if v.transfer_id is not null then
    delete from transfers where id = v.transfer_id;  -- cascade: semua sisi + biaya admin
  else
    delete from transactions where id = p_id;
  end if;
end $$;
