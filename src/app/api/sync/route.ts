import { mergeChanges, SYNC_TABLES, type SyncDelete, type SyncUpsert } from "@/lib/sync";
import { HttpError, query, route } from "@/server/http";

export const runtime = "nodejs";

const RETENTION_DAYS = 180;

/**
 * Sinkronisasi inkremental: semua perubahan data ruang aktif setelah nomor `since` (0 = semuanya).
 * Respons: { changes: [{op:"upsert"|"delete", table, id, seq, data?}], cursor, has_more, server_time, retention_days }.
 * Klien menyimpan `cursor` dan memintanya lagi sebagai `since`; ulangi selama `has_more`.
 * Upsert idempoten (kunci: table+id), jadi aman diputar ulang. Bila sinkronisasi terakhir lebih lama dari `retention_days`,
 * lakukan sinkronisasi penuh (since=0). Catatan: nomor diberikan saat penulisan, bukan saat commit; klien sebaiknya
 * melakukan sinkronisasi penuh berkala (mis. harian) sebagai pengaman.
 */
export const GET = route(async ({ req, q }) => {
  const sp = query(req);
  const since = Number(sp.get("since") ?? "0");
  const limit = Math.min(Math.max(Number(sp.get("limit") ?? "500"), 1), 1000);
  if (!Number.isSafeInteger(since) || since < 0) throw new HttpError(400, "Format data tidak valid.");

  const upserts: SyncUpsert[] = [];
  for (const table of SYNC_TABLES) {
    // nama tabel berasal dari daftar tetap (bukan input pengguna); RLS membatasi ke data ruang aktif
    const rows = await q<{ data: Record<string, unknown>; seq: string; id: string }>(
      `select to_jsonb(t) as data, t.sync_seq as seq, t.id from public.${table} t where t.sync_seq > $1 order by t.sync_seq limit $2`, [since, limit + 1]);
    for (const r of rows) upserts.push({ table, id: r.id, seq: Number(r.seq), data: r.data });
  }
  const tombs = await q<{ table_name: SyncDelete["table"]; record_id: string; seq: string }>(
    "select table_name, record_id, seq from public.sync_tombstones where seq > $1 order by seq limit $2", [since, limit + 1]);
  const deletes: SyncDelete[] = tombs.map((t) => ({ table: t.table_name, id: t.record_id, seq: Number(t.seq) }));

  // pangkas tombstone milik sendiri yang sudah melewati masa simpan
  await q("delete from public.sync_tombstones where created_at < now() - make_interval(days => $1)", [RETENTION_DAYS]);

  return { ...mergeChanges(upserts, deletes, since, limit), server_time: new Date().toISOString(), retention_days: RETENTION_DAYS };
});
