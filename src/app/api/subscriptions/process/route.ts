import { route, query } from "@/server/http";

export const runtime = "nodejs";

/** Catat langganan auto_record yang sudah jatuh tempo milik pengguna ini (tanpa duplikat). ?today=YYYY-MM-DD (tanggal perangkat) */
export const POST = route(async ({ req, q }) => {
  const today = query(req).get("today");
  const [r] = await q<{ n: number }>(
    "select process_due_subscriptions(coalesce($1::date, current_date)) as n",
    [today && /^\d{4}-\d{2}-\d{2}$/.test(today) ? today : null]);
  return { recorded: r.n };
});
