import clsx, { type ClassValue } from "clsx";

export const cn = (...inputs: ClassValue[]) => clsx(inputs);

/** UUID untuk idempotensi penyimpanan (mencegah transaksi ganda saat tombol ditekan 2x). */
export const newClientRef = () => crypto.randomUUID();

/** Pesan error Supabase/Postgres yang ramah pengguna. */
export function friendlyError(err: unknown): string {
  const e = err as { message?: string; code?: string } | null;
  if (!e) return "Terjadi kesalahan.";
  if (e.code === "23505") return "Data yang sama sudah tersimpan.";
  if (e.code === "23503") return "Data masih dipakai oleh data lain, atau referensinya tidak valid.";
  if (e.message?.includes("Invalid login credentials")) return "Email atau kata sandi salah.";
  if (e.message?.includes("User already registered")) return "Email sudah terdaftar. Silakan masuk.";
  if (e.message?.includes("Failed to fetch")) return "Tidak dapat terhubung ke server. Periksa koneksi internet.";
  return e.message ?? "Terjadi kesalahan.";
}
