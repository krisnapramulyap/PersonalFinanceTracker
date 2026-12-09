/**
 * Bentuk kunci API Gemini yang diterima. Kunci "auth" dari Google AI Studio berawalan "AQ." (mengandung titik),
 * kunci lama berawalan "AIza". Spasi dan karakter lain ditolak agar tidak ikut masuk header. Samakan dengan iOS (AISettings).
 */
export const KEY_FORMAT = /^[A-Za-z0-9._-]{20,256}$/;
