import { route } from "@/server/http";
import { getT } from "@/i18n/server";
import { HttpError } from "@/server/http";
import { isPushConfigured, sendPush, type PushSub } from "@/server/push";

export const runtime = "nodejs";

/** Kirim notifikasi uji ke semua perangkat akun ini. */
export const POST = route(async ({ q }) => {
  if (!isPushConfigured()) throw new HttpError(503, "Notifikasi push belum dikonfigurasi di server.");
  const subs = await q<PushSub>("select endpoint, p256dh, auth from push_subscriptions");
  if (!subs.length) throw new HttpError(400, "Belum ada perangkat yang mengaktifkan notifikasi.");
  const { t } = await getT();
  const { sent, gone } = await sendPush(subs, { title: t("push.test.title"), body: t("push.test.body"), url: "/notifikasi", tag: "test" });
  for (const e of gone) await q("delete from push_subscriptions where endpoint = $1", [e]);
  return { sent };
});
