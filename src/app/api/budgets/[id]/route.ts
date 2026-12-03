import { route } from "@/server/http";

export const runtime = "nodejs";

export const DELETE = route<{ id: string }>(async ({ q, params }) => {
  await q("delete from budgets where id = $1::uuid", [params.id]);
  return { ok: true };
});
