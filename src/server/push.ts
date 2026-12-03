import "server-only";
import { appendFile } from "node:fs/promises";
import * as webpush from "web-push";

export interface PushSub { endpoint: string; p256dh: string; auth: string }
export interface PushPayload { title: string; body: string; url?: string; tag?: string }

export const pushPublicKey = () => process.env.VAPID_PUBLIC_KEY || null;
export const isPushConfigured = () => !!process.env.VAPID_PUBLIC_KEY && !!process.env.VAPID_PRIVATE_KEY;

/**
 * Kirim satu notifikasi ke sekumpulan perangkat. Mengembalikan jumlah terkirim dan endpoint yang sudah tidak berlaku
 * (404/410) agar pemanggil menghapusnya. PUSH_OUTBOX_FILE (hanya pengujian) menulis payload ke berkas, bukan mengirim.
 */
export async function sendPush(subs: PushSub[], payload: PushPayload): Promise<{ sent: number; gone: string[] }> {
  if (!isPushConfigured() || !subs.length) return { sent: 0, gone: [] };
  const outbox = process.env.PUSH_OUTBOX_FILE;
  if (outbox) {
    for (const s of subs) await appendFile(outbox, JSON.stringify({ endpoint: s.endpoint, ...payload }) + "\n");
    return { sent: subs.length, gone: [] };
  }
  const options = {
    vapidDetails: { subject: process.env.VAPID_SUBJECT || process.env.APP_URL || "https://localhost", publicKey: process.env.VAPID_PUBLIC_KEY!, privateKey: process.env.VAPID_PRIVATE_KEY! },
    TTL: 60 * 60 * 24,
  };
  const body = JSON.stringify(payload);
  let sent = 0;
  const gone: string[] = [];
  await Promise.all(subs.map(async (s) => {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, body, options);
      sent++;
    } catch (e) {
      const status = (e as { statusCode?: number }).statusCode;
      if (status === 404 || status === 410) gone.push(s.endpoint);
      else console.error("[push] gagal", status ?? (e as Error).message);
    }
  }));
  return { sent, gone };
}
