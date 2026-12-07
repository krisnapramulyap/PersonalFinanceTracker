-- Investasi lengkap (Phase 8, lanjutan 0019). HANYA MENAMBAH: transaksi per aset (beli/jual/dividen) dan riwayat harga manual.
-- Aturan kas tetap: kas bergerak lewat transfer biasa (beli = kas -> rekening Investasi, jual = sebaliknya) dan dividen lewat
-- pemasukan biasa; tabel di sini hanya pembukuan posisi (unit, modal rata-rata, untung terealisasi) dan tidak mengubah saldo sendiri.
--   Modal rata-rata (average cost): beli menambah modal (jumlah + biaya); jual mengurangi modal sebesar rata-rata x unit terjual;
--   untung terealisasi = (hasil jual - biaya) - modal yang dilepas.  Dividen dicatat terpisah (bukan bagian modal).

create table public.investment_trades (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default public.app_uid() references public.users (id) on delete cascade,
  holding_id     uuid not null,
  trade_type     text not null check (trade_type in ('buy', 'sell', 'dividend')),
  units          numeric(24, 8) check (units is null or units > 0),
  price          numeric(18, 4) check (price is null or price >= 0),
  amount         numeric(18, 2) not null check (amount > 0),          -- total kotor (unit x harga), atau nilai dividen
  fee            numeric(18, 2) not null default 0 check (fee >= 0),
  occurred_at    timestamptz not null default now(),
  note           text check (note is null or char_length(note) <= 300),
  transfer_id    uuid,                                                -- transfer kas terkait (beli/jual), bila dicatat
  transaction_id uuid,                                                -- pemasukan terkait (dividen), bila dicatat
  client_ref     uuid,
  created_at     timestamptz not null default now(),
  check (trade_type = 'dividend' or units is not null),
  unique (id, user_id),
  foreign key (holding_id, user_id) references public.investment_holdings (id, user_id) on delete cascade,
  foreign key (transfer_id, user_id) references public.transfers (id, user_id) on delete set null (transfer_id),
  foreign key (transaction_id, user_id) references public.transactions (id, user_id) on delete set null (transaction_id)
);
create unique index investment_trades_client_ref_uq on public.investment_trades (user_id, client_ref) where client_ref is not null;
create index investment_trades_holding_idx on public.investment_trades (holding_id, occurred_at);

create table public.investment_prices (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default public.app_uid() references public.users (id) on delete cascade,
  holding_id uuid not null,
  price      numeric(18, 4) not null check (price > 0),
  as_of      date not null default current_date,
  created_at timestamptz not null default now(),
  unique (id, user_id),
  unique (holding_id, as_of),
  foreign key (holding_id, user_id) references public.investment_holdings (id, user_id) on delete cascade
);

-- Posisi dihitung dari seluruh transaksi aset, berurutan menurut waktu.
create or replace function public.investment_position(p_holding uuid)
returns table (units numeric, cost numeric, realized numeric, dividends numeric, last_price numeric)
language plpgsql stable set search_path = public as $$
declare t record; v_units numeric := 0; v_cost numeric := 0; v_real numeric := 0; v_div numeric := 0; v_last numeric; v_avg numeric; v_sold_cost numeric;
begin
  for t in select * from investment_trades where holding_id = p_holding order by occurred_at, created_at, id loop
    if t.trade_type = 'buy' then
      v_units := v_units + t.units; v_cost := v_cost + t.amount + t.fee; v_last := t.price;
    elsif t.trade_type = 'sell' then
      v_avg := case when v_units > 0 then v_cost / v_units else 0 end;
      v_sold_cost := v_avg * t.units;
      v_units := v_units - t.units; v_cost := v_cost - v_sold_cost;
      v_real := v_real + (t.amount - t.fee) - v_sold_cost; v_last := t.price;
    else
      v_div := v_div + t.amount;
    end if;
  end loop;
  if abs(v_units) < 0.00000001 then v_units := 0; v_cost := 0; end if;
  return query select round(v_units, 8), round(v_cost, 2), round(v_real, 2), round(v_div, 2), v_last;
end $$;
grant execute on function public.investment_position(uuid) to app_user;

-- Setelah transaksi/harga berubah: tolak jual melebihi kepemilikan, lalu selaraskan posisi (unit, modal, nilai pasar).
create or replace function public.investment_resync(p_holding uuid) returns void
language plpgsql set search_path = public as $$
declare p record; v_price numeric; v_asof date; v_has_trades boolean;
begin
  select exists (select 1 from investment_trades where holding_id = p_holding) into v_has_trades;
  if not v_has_trades then return; end if;       -- posisi manual tanpa transaksi dibiarkan apa adanya
  select * into p from investment_position(p_holding);
  if exists (
    select 1 from (
      select sum(case trade_type when 'buy' then units when 'sell' then -units else 0 end)
               over (order by occurred_at, created_at, id) as run
        from investment_trades where holding_id = p_holding
    ) r where r.run < -0.00000001
  ) then
    raise exception 'Jumlah unit yang dijual melebihi unit yang dimiliki.' using errcode = '23514';
  end if;
  select price, as_of into v_price, v_asof from investment_prices where holding_id = p_holding order by as_of desc limit 1;
  update investment_holdings set units = p.units, cost_basis = p.cost,
         market_value = round(p.units * coalesce(v_price, p.last_price, 0), 2),
         valued_at = coalesce(v_asof, current_date)
   where id = p_holding;
end $$;
grant execute on function public.investment_resync(uuid) to app_user;

create or replace function public.investment_trades_after() returns trigger
language plpgsql set search_path = public as $$
begin
  perform public.investment_resync(case when tg_op = 'DELETE' then old.holding_id else new.holding_id end);
  return null;
end $$;
create trigger investment_trades_resync after insert or update or delete on public.investment_trades
  for each row execute function public.investment_trades_after();

create or replace function public.investment_prices_after() returns trigger
language plpgsql set search_path = public as $$
declare v_units numeric;
begin
  select units into v_units from investment_holdings where id = new.holding_id;
  if coalesce(v_units, 0) <= 0 then
    raise exception 'Harga hanya bisa dicatat untuk aset yang punya unit (isi jumlah unit atau catat pembelian dulu).' using errcode = '23514';
  end if;
  if new.as_of >= coalesce((select max(as_of) from investment_prices where holding_id = new.holding_id and id <> new.id), new.as_of) then
    update investment_holdings set market_value = round(v_units * new.price, 2), valued_at = new.as_of where id = new.holding_id;
  end if;
  return null;
end $$;
create trigger investment_prices_apply after insert or update of price, as_of on public.investment_prices
  for each row execute function public.investment_prices_after();

alter table public.investment_trades enable row level security;
alter table public.investment_trades force row level security;
create policy "own rows" on public.investment_trades for all to app_user
  using (user_id = (select public.app_uid())) with check (user_id = (select public.app_uid()));
grant select, insert, update, delete on public.investment_trades to app_user;
alter table public.investment_prices enable row level security;
alter table public.investment_prices force row level security;
create policy "own rows" on public.investment_prices for all to app_user
  using (user_id = (select public.app_uid())) with check (user_id = (select public.app_uid()));
grant select, insert, update, delete on public.investment_prices to app_user;

-- sinkronisasi inkremental (lihat 0017/0019)
do $$
declare t text;
begin
  foreach t in array array['investment_trades', 'investment_prices'] loop
    execute format('alter table public.%I add column sync_seq bigint not null default nextval(''public.sync_seq'')', t);
    execute format('alter table public.%I alter column sync_seq drop default', t);
    execute format('create index %I on public.%I (user_id, sync_seq)', t || '_sync_idx', t);
    execute format('create trigger %I before insert or update on public.%I for each row execute function public.sync_stamp()', t || '_sync_stamp', t);
    execute format('create trigger %I after delete on public.%I for each row execute function public.sync_tombstone()', t || '_sync_tomb', t);
  end loop;
end $$;
