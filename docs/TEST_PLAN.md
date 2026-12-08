# Rencana tes
Perintah: `npm run test:unit` (210 lulus), `bash db/tests/run_local.sh` (RLS/keuangan), `e2e/tahapN.cjs` (CI), `npm run typecheck`.
Fixture wajib WEB_MASTER_PROMPT §9: Pocket langsung/manual/pindah, CC beli/reservasi/bayar, transfer, refund, duplikat email/offline, isolasi pengguna — sebagian besar tercakup di `db/tests` dan e2e; **pemetaan satu-per-satu belum dibuat** (tugas berikutnya). Belum ada tes: Space granular, mode pelacakan, kurs, rollover/periode gajian, aksesibilitas pembaca layar, perangkat nyata.
