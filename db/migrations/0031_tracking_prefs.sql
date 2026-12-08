-- 0031: mode pelacakan (Simple/Standard/Advanced), modul manual, dan tata letak dasbor. Aditif; default = perilaku lama.
--  * mode hanya mengubah KETERLIHATAN menu/widget; tidak ada data yang dihapus atau disembunyikan dari API.
alter table public.profiles
  add column if not exists tracking_mode text not null default 'advanced' check (tracking_mode in ('simple', 'standard', 'advanced')),
  add column if not exists enabled_modules jsonb not null default '{}'::jsonb check (jsonb_typeof(enabled_modules) = 'object'),
  add column if not exists dashboard_widgets jsonb check (dashboard_widgets is null or jsonb_typeof(dashboard_widgets) = 'array');
