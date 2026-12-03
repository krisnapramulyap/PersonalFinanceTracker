-- Preferensi bahasa antarmuka (sinkron antar perangkat). Default Indonesia.
alter table public.profiles add column language text not null default 'id' check (language in ('id', 'en'));
