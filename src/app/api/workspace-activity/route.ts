import { route } from "@/server/http";
import { withOwner } from "@/server/db";

export const runtime = "nodejs";

/** Log aktivitas ruang aktif (terbaru dulu): ?limit=30&before=<id>. Hanya ruang bersama yang mencatat; ruang pribadi mengembalikan daftar kosong. */
export const GET = route(async ({ q, req }) => {
  const sp = new URL(req.url).searchParams;
  const limit = Math.min(100, Math.max(1, Number(sp.get("limit")) || 30));
  const before = Number(sp.get("before")) || null;
  const rows = await q<{ id: string; actor_id: string | null; action: string; entity: string; entity_id: string; summary: Record<string, unknown>; created_at: string }>(
    `select id::text, actor_id, action, entity, entity_id, summary, created_at from workspace_activity
      where ($2::bigint is null or id < $2) order by id desc limit $1`, [limit + 1, before]);
  const page = rows.slice(0, limit);
  const ids = [...new Set(page.map((r) => r.actor_id).filter((x): x is string => !!x))];
  const names = new Map<string, string>();
  if (ids.length) {
    const ppl = await withOwner((oq) => oq<{ id: string; name: string }>(
      "select u.id, coalesce(p.full_name, split_part(u.email, '@', 1)) as name from users u left join profiles p on p.id = u.id where u.id = any($1::uuid[])", [ids]));
    for (const p of ppl) names.set(p.id, p.name);
  }
  return {
    items: page.map((r) => ({ ...r, actor_name: r.actor_id ? names.get(r.actor_id) ?? null : null })),
    next: rows.length > limit ? page[page.length - 1].id : null,
  };
});
