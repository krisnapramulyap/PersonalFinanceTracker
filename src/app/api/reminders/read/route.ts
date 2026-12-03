import { z } from "zod";
import { body, route } from "@/server/http";

export const runtime = "nodejs";

const Schema = z.object({ id: z.string().uuid().optional(), all: z.boolean().optional(), read: z.boolean().default(true) })
  .refine((v) => v.id || v.all, "Sebutkan id atau all.");

/** Tandai dibaca/belum dibaca: satu pengingat (id) atau semuanya (all). */
export const POST = route(async ({ req, q }) => {
  const b = await body(req, Schema);
  if (b.all) await q("update reminders set is_read = $1 where is_read <> $1", [b.read]);
  else await q("update reminders set is_read = $1 where id = $2", [b.read, b.id]);
  const [c] = await q<{ n: number }>("select count(*)::int as n from reminders where not is_read");
  return { unread: c.n };
});
