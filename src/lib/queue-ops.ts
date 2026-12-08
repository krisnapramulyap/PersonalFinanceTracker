/**
 * Antrean perubahan offline: ubah/hapus transaksi yang dibuat saat offline, dikirim dengan kontrol versi (if_version).
 * Logika murni (tanpa I/O) agar mudah diuji. Item "buat" lama tetap memakai QueuedTx di offline.ts.
 */
export interface EditPatch {
  account_id: string; category_id: string; amount: number; occurred_at: string;
  description: string | null; note: string | null; payment_method: string | null;
}
export interface QueuedEdit {
  client_ref: string;                 // key antrean (UUID baru per operasi)
  op: "update" | "delete";
  target_id: string;                  // id transaksi di server
  base_version: string | null;        // versi yang dilihat pengguna saat mengubah (null = tidak diketahui)
  patch?: EditPatch;                  // hanya untuk update
  label: string;                      // teks singkat untuk daftar konflik
  created_at: string;
  attempts: number;
  last_error?: string | null;
  conflict?: "version" | "deleted" | null;
  server?: { amount: number; occurred_at: string; description: string | null } | null; // versi server saat konflik
}

export const isEdit = (i: { op?: string; kind?: string }): i is QueuedEdit => i.op === "update" || i.op === "delete";

export type EditOutcome = "network" | "conflict-version" | "conflict-deleted" | "gone" | "rejected";

/** Hasil kirim ulang → tindakan. 404 pada hapus = sudah terhapus (anggap berhasil); 404 pada ubah = transaksi hilang di server. */
export function classifyEditError(op: QueuedEdit["op"], status: number | undefined, message: string): EditOutcome {
  if (status === undefined) return /fetch|network|load failed/i.test(message) ? "network" : "rejected";
  if (status === 409) return "conflict-version";
  if (status === 404) return op === "delete" ? "gone" : "conflict-deleted";
  return "rejected";
}

/**
 * Gabungkan operasi baru ke antrean: beberapa ubah pada transaksi yang sama menjadi satu (versi dasar tertua dipertahankan);
 * hapus menggantikan ubah. Mengembalikan antrean baru (tidak mengubah masukan).
 */
export function mergeEdit(queue: QueuedEdit[], next: QueuedEdit): QueuedEdit[] {
  const prev = queue.find((q) => q.target_id === next.target_id);
  const rest = queue.filter((q) => q.target_id !== next.target_id);
  const merged: QueuedEdit = prev
    ? { ...next, base_version: prev.base_version ?? next.base_version, created_at: prev.created_at, conflict: null, server: null }
    : next;
  return [...rest, merged];
}

/** Item yang sedang konflik tidak dicoba ulang otomatis; menunggu keputusan pengguna. */
export const editDue = (e: QueuedEdit, manual: boolean, maxAuto: number) => !e.conflict && (manual || e.attempts < maxAuto);
