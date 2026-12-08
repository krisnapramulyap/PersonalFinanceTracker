import "server-only";
import { HttpError } from "./http";
import type { Q } from "./db";

/** Subkategori satu tingkat: induk harus kategori tingkat atas dengan jenis (pemasukan/pengeluaran) yang sama. */
export async function assertValidParent(q: Q, parentId: string, kind: string, selfId?: string) {
  if (selfId) {
    const [k] = await q<{ n: number }>("select count(*)::int as n from categories where parent_id = $1::uuid", [selfId]);
    if (k.n > 0) throw new HttpError(400, "Kategori yang punya subkategori tidak bisa dijadikan subkategori.");
  }
  if (selfId && parentId === selfId) throw new HttpError(400, "Kategori tidak boleh menjadi induk dirinya sendiri.");
  const [p] = await q<{ kind: string; parent_id: string | null }>("select kind, parent_id from categories where id = $1::uuid", [parentId]);
  if (!p) throw new HttpError(404, "Kategori induk tidak ditemukan.");
  if (p.parent_id) throw new HttpError(400, "Subkategori hanya satu tingkat: induk tidak boleh berupa subkategori.");
  if (p.kind !== kind) throw new HttpError(400, "Induk harus berjenis sama (pemasukan/pengeluaran).");
}

