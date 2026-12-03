import "server-only";
import { withOwner } from "@/server/db";
import { makeT } from "@/i18n/translate";
import { normalizeLocale } from "@/i18n/config";
import { sendPush, type PushSub } from "@/server/push";

const MAX_INDIVIDUAL = 3;

/**
 * Kirim push untuk pengingat yang belum dibaca dan belum pernah dikirim (2 hari terakhir), hanya untuk pengguna
 * yang punya perangkat terdaftar. Lebih dari 3 pengingat per pengguna diringkas jadi satu notifikasi.
 */
export async function pushPendingReminders(): Promise<{ users: number; sent: number }> {
  return withOwner(async (q) => {
    const rows = await q<{ id: string; user_id: string; title: string; message: string | null; language: string }>(
      `select r.id, r.user_id, r.title, r.message, coalesce(p.language, 'id') as language
         from reminders r join profiles p on p.id = r.user_id
        where not r.is_read and r.pushed_at is null and r.created_at > now() - interval '2 days'
          and exists (select 1 from push_subscriptions s where s.user_id = r.user_id)
        order by r.user_id, r.due_date, r.created_at`);
    const byUser = new Map<string, typeof rows>();
    for (const r of rows) byUser.set(r.user_id, [...(byUser.get(r.user_id) ?? []), r]);

    let sent = 0;
    for (const [userId, items] of byUser) {
      const subs = await q<PushSub>("select endpoint, p256dh, auth from push_subscriptions where user_id = $1", [userId]);
      const t = makeT(normalizeLocale(items[0].language));
      const gone = new Set<string>();
      const deliver = async (payload: Parameters<typeof sendPush>[1]) => {
        const r = await sendPush(subs.filter((s) => !gone.has(s.endpoint)), payload);
        r.gone.forEach((g) => gone.add(g));
        sent += r.sent;
      };
      if (items.length <= MAX_INDIVIDUAL) {
        for (const it of items) await deliver({ title: it.title, body: it.message ?? "", url: "/notifikasi", tag: it.id });
      } else {
        await deliver({ title: t("push.summary.title"), body: t("push.summary.body", { n: items.length }), url: "/notifikasi", tag: "summary" });
      }
      for (const g of gone) await q("delete from push_subscriptions where endpoint = $1", [g]);
      await q("update reminders set pushed_at = now() where id = any($1::uuid[])", [items.map((i) => i.id)]);
    }
    return { users: byUser.size, sent };
  });
}
