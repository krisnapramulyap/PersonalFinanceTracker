import { z } from "zod";
import { body, route } from "@/server/http";

export const runtime = "nodejs";

const Prefs = z.object({
  bills: z.boolean(), debts: z.boolean(), budgets: z.boolean(), savings: z.boolean(), daily_log: z.boolean(), daily_summary: z.boolean(),
  days_before: z.number().int().min(0).max(30),
}).partial();

export const GET = route(async ({ q }) => {
  const [p] = await q("select notification_prefs from profiles limit 1");
  return p ?? { notification_prefs: {} };
});

/** Ubah sebagian preferensi notifikasi (digabung dengan yang ada). */
export const PATCH = route(async ({ req, q }) => {
  const prefs = await body(req, Prefs);
  const [p] = await q("update profiles set notification_prefs = notification_prefs || $1::jsonb returning notification_prefs", [JSON.stringify(prefs)]);
  return p;
});
