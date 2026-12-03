import { query, route } from "@/server/http";

export const runtime = "nodejs";

/**
 * Daftar pengingat. Pengingat baru dibuat saat ini juga (idempoten) sehingga tidak bergantung pada cron.
 * ?unread=1 hanya yang belum dibaca; ?limit (maks 100).
 */
export const GET = route(async ({ req, q }) => {
  const sp = query(req);
  const limit = Math.min(Math.max(Number(sp.get("limit")) || 50, 1), 100);
  const created = await q<{ n: number }>("select generate_reminders() as n");
  const items = await q(
    `select id, type, title, message, due_date::text as due_date, ref_id, is_read, created_at
       from reminders ${sp.get("unread") === "1" ? "where not is_read" : ""}
      order by is_read, due_date desc, created_at desc limit $1`, [limit]);
  const [c] = await q<{ n: number }>("select count(*)::int as n from reminders where not is_read");
  return { items, unread: c.n, created: created[0].n };
});
