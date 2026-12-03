import "server-only";

/**
 * URL dasar aplikasi untuk tautan di email dan redirect OAuth.
 * JANGAN memakai header Host dari permintaan (rentan "host header poisoning" pada tautan reset).
 * Urutan: APP_URL → domain produksi Vercel → http://localhost:3000 (hanya di luar produksi).
 */
export function appUrl(): string {
  const explicit = process.env.APP_URL?.trim();
  if (explicit) return explicit.replace(/\/+$/, "");
  const prod = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  if (prod && process.env.VERCEL_ENV === "production") return `https://${prod}`;
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`;
  return "http://localhost:3000";
}
