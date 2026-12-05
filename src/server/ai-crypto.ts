/** Enkripsi kunci API Gemini milik pengguna (AES-256-GCM). Rahasia: AI_KEY_SECRET, atau CRON_SECRET / DATABASE_URL sebagai cadangan. */
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";

export const keySecret = () => process.env.AI_KEY_SECRET || process.env.CRON_SECRET || process.env.DATABASE_URL || "";

function aesKey(secret: string): Buffer {
  if (!secret) throw new Error("Rahasia enkripsi kunci AI belum tersedia");
  return Buffer.from(hkdfSync("sha256", secret, "sft-ai-key-v1", "gemini-user-key", 32));
}

export function encryptKey(plain: string, secret = keySecret()): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", aesKey(secret), iv);
  const ct = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return [iv, c.getAuthTag(), ct].map((b) => b.toString("base64url")).join(".");
}

/** null bila rusak atau rahasia berganti (pengguna cukup memasukkan kunci lagi). */
export function decryptKey(enc: string, secret = keySecret()): string | null {
  try {
    const [iv, tag, ct] = enc.split(".").map((p) => Buffer.from(p, "base64url"));
    const d = createDecipheriv("aes-256-gcm", aesKey(secret), iv);
    d.setAuthTag(tag);
    return Buffer.concat([d.update(ct), d.final()]).toString("utf8");
  } catch { return null; }
}

/** Bentuk kunci Gemini dari Google AI Studio: diawali "AIza". */
export const GEMINI_KEY_RE = /^AIza[0-9A-Za-z_-]{30,60}$/;
