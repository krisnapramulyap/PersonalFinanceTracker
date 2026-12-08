-- Harga pasar otomatis (sumber terbuka, mis. Frankfurter) untuk aset berkode seperti emas (XAU), kripto (BTC), valas (USD).
-- Aditif: kolom baru bersifat opsional; aset tanpa external_symbol tetap dinilai manual seperti sebelumnya.
alter table public.investment_holdings
  add column external_symbol text check (external_symbol is null or external_symbol ~ '^[A-Z0-9]{2,10}$'),
  add column price_divisor numeric(18, 8) not null default 1 check (price_divisor > 0),  -- mis. 31.1034768 agar harga XAU per troy ounce menjadi per gram
  add column price_synced_at timestamptz;
alter table public.investment_prices
  add column source text not null default 'manual' check (source in ('manual', 'frankfurter'));
