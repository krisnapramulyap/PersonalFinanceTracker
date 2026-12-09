-- Peran Admin di ruang: boleh mengundang, mengubah izin, dan mengeluarkan anggota biasa.
-- Admin tetap anggota biasa untuk akses data (mengikuti izin per bagian); hanya pemilik yang dapat
-- mengganti nama / menghapus ruang, mengangkat/menurunkan admin, atau mengubah/mengeluarkan admin.
alter table public.workspace_members drop constraint workspace_members_role_check;
alter table public.workspace_members add constraint workspace_members_role_check check (role in ('owner', 'admin', 'member'));
