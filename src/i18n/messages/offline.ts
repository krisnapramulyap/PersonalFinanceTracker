import { defineMessages } from "../define";

export default defineMessages({
  id: {
    "off.title": "Offline", "off.heading": "Anda sedang offline",
    "off.body": "Halaman ini belum bisa dimuat tanpa internet. Transaksi yang Anda catat saat offline tetap tersimpan di perangkat dan akan disinkronkan otomatis ketika koneksi kembali.",
    "off.retry": "Coba lagi",
    "off.snap.title": "Data terakhir di perangkat ini", "off.snap.updated": "Diperbarui {when}", "off.snap.note": "Hanya baca, bukan kondisi terbaru. Diperbarui otomatis saat online.",
    "mail.reset.subject": "Atur ulang kata sandi Smart Finance", "mail.reset.intro": "Kami menerima permintaan untuk mengatur ulang kata sandi akun Anda.", "mail.reset.open": "Buka tautan ini (berlaku 1 jam, sekali pakai):",
    "mail.reset.ignore": "Jika Anda tidak memintanya, abaikan email ini — kata sandi Anda tidak berubah.", "mail.reset.button": "Atur ulang kata sandi",
    "mail.reset.note": "Tautan berlaku 1 jam dan hanya bisa dipakai sekali. Jika tombol tidak berfungsi, salin tautan ini:",
    "sp.notAllowed": "Izin mikrofon ditolak. Aktifkan izin mikrofon untuk situs ini di pengaturan browser, atau ketik kalimatnya.", "sp.serviceNotAllowed": "Pengenalan suara tidak diizinkan di browser ini. Ketik kalimatnya.",
    "sp.stuck": "Mikrofon menyala tetapi tidak merekam (sering terjadi di browser dalam-aplikasi). Pakai tombol Rekam di bawah, atau ketik kalimatnya.", "sp.noSpeech": "Suara tidak terdengar. Coba lagi dan bicara lebih dekat ke mikrofon.", "sp.audioCapture": "Mikrofon tidak ditemukan.", "sp.network": "Pengenalan suara membutuhkan koneksi internet. Ketik kalimatnya atau coba lagi saat online.",
    "sp.failed": "Pengenalan suara gagal ({e}).", "sp.cantStart": "Tidak dapat memulai mikrofon.",
    "img.unsupported": "Format gambar tidak didukung. Gunakan JPG, PNG, atau WebP.", "img.noCanvas": "Browser tidak dapat memproses gambar.", "img.fail": "Gagal memproses gambar.",
    "app.shortcutAdd": "Catat transaksi", "app.shortcutVoice": "Catat dengan kalimat / suara", "app.shortcutScan": "Scan struk",
  },
  en: {
    "off.title": "Offline", "off.heading": "You're offline",
    "off.body": "This page can't load without internet. Transactions you record while offline stay saved on your device and sync automatically when the connection returns.",
    "off.retry": "Try again",
    "off.snap.title": "Last data on this device", "off.snap.updated": "Updated {when}", "off.snap.note": "Read-only, not the latest state. Refreshes automatically when online.",
    "mail.reset.subject": "Reset your Smart Finance password", "mail.reset.intro": "We received a request to reset your account password.", "mail.reset.open": "Open this link (valid for 1 hour, single use):",
    "mail.reset.ignore": "If you didn't request this, ignore this email — your password hasn't changed.", "mail.reset.button": "Reset password",
    "mail.reset.note": "The link is valid for 1 hour and can be used only once. If the button doesn't work, copy this link:",
    "sp.notAllowed": "Microphone permission was denied. Enable the microphone for this site in your browser settings, or type your sentence.", "sp.serviceNotAllowed": "Voice recognition isn't allowed in this browser. Type your sentence.",
    "sp.stuck": "The microphone is on but nothing is being recorded (common in in-app browsers). Use the Record button below, or type your sentence.", "sp.noSpeech": "No speech was heard. Try again and speak closer to the microphone.", "sp.audioCapture": "No microphone found.", "sp.network": "Voice recognition needs an internet connection. Type your sentence or try again when online.",
    "sp.failed": "Voice recognition failed ({e}).", "sp.cantStart": "Couldn't start the microphone.",
    "img.unsupported": "Unsupported image format. Use JPG, PNG, or WebP.", "img.noCanvas": "This browser can't process images.", "img.fail": "Failed to process the image.",
    "app.shortcutAdd": "Record transaction", "app.shortcutVoice": "Record by sentence / voice", "app.shortcutScan": "Scan receipt",
  },
});
