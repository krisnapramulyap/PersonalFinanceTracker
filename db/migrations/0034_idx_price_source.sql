-- Harga saham BEI dari IDX Edge (stock.arjum.com). Hanya melonggarkan daftar sumber yang diizinkan; data lama tidak berubah.
alter table public.investment_prices drop constraint investment_prices_source_check;
alter table public.investment_prices add constraint investment_prices_source_check check (source in ('manual', 'frankfurter', 'idx'));
