import { z } from "zod";
import { body, route } from "@/server/http";
import { isPushConfigured, pushPublicKey } from "@/server/push";

export const runtime = "nodejs";

const Sub = z.object({ endpoint: z.string().url().max(2000), keys: z.object({ p256dh: z.string().min(10).max(200), auth: z.string().min(10).max(100) }) });
const Del = z.object({ endpoint: z.string().max(2000) });

/** Apakah push aktif di server, kunci publik VAPID, dan jumlah perangkat akun ini. */
export const GET = route(async ({ q }) => {
  const [c] = await q<{ n: number }>("select count(*)::int as n from push_subscriptions");
  return { configured: isPushConfigured(), publicKey: pushPublicKey(), devices: c.n };
});

/** Daftarkan perangkat ini. */
export const POST = route(async ({ req, q }) => {
  const s = await body(req, Sub);
  await q("select save_push_subscription($1, $2, $3, $4)", [s.endpoint, s.keys.p256dh, s.keys.auth, req.headers.get("user-agent")]);
  return { ok: true };
});

/** Hentikan push di perangkat ini. */
export const DELETE = route(async ({ req, q }) => {
  const { endpoint } = await body(req, Del);
  await q("delete from push_subscriptions where endpoint = $1", [endpoint]);
  return { ok: true };
});
