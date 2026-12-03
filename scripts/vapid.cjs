// Membuat sepasang kunci VAPID untuk notifikasi push. Jalankan: npm run vapid
// Salin ke Vercel (Settings → Environment Variables): VAPID_PUBLIC_KEY dan VAPID_PRIVATE_KEY (rahasia, jangan dibagikan).
const webpush = require("web-push");
const k = webpush.generateVAPIDKeys();
console.log("VAPID_PUBLIC_KEY=" + k.publicKey);
console.log("VAPID_PRIVATE_KEY=" + k.privateKey);
console.log("VAPID_SUBJECT=mailto:emailanda@contoh.com   # opsional; default memakai APP_URL");
