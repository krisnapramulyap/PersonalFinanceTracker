# Keamanan
- Isolasi: setiap request sebagai `app_user` + RLS; `user_id`/ruang dari klien tidak dipercaya (diturunkan dari sesi).
- CSRF: `assertSameOrigin` pada metode tulis + cookie SameSite=Lax. Header: HSTS, nosniff, X-Frame-Options, CSP parsial (`script-src` belum).
- Auth: batas percobaan (`auth_attempts`), sesi, refresh token berotasi, cabut sesi, OAuth PKCE (S256).
- Rahasia: kunci Gemini/refresh token Gmail dienkripsi AES-256-GCM (HKDF per pengguna, `AI_KEY_VAULT_SECRET`); tak pernah dikembalikan ke klien/log. Jangan menempel rahasia di chat/repo (Client Secret Google yang pernah ditempel di chat harus dirotasi).
- Galat membawa `requestId` (juga header `x-request-id`) tanpa data sensitif.
- Dependensi: `npm audit --omit=dev` → postcss (high, via next), unzipper (high), uuid, glob (moderate). Perbaikan memerlukan `--force`; belum diterapkan, menunggu persetujuan.
- Belum diverifikasi: hashing token Bearer di DB, pentest, CSP ketat.
