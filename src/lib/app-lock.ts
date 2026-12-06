/**
 * Kunci aplikasi (PIN 4–6 digit). Semua disimpan di perangkat (localStorage): hanya hash PBKDF2 + garam, bukan PIN.
 * Ini pengaman dari orang yang memegang ponsel yang sedang terbuka; bukan pengganti kata sandi akun.
 */
const KEY = (uid: string) => `sft-pin:${uid}`;
const FAIL = (uid: string) => `sft-pin-fail:${uid}`;
const ITER = 150_000;

export type PinRecord = { salt: string; hash: string; iter: number; autoLock: number };

export const validPin = (pin: string) => /^\d{4,6}$/.test(pin);

const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function derive(pin: string, salt: Uint8Array, iter: number): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: salt as BufferSource, iterations: iter }, key, 256);
  return b64(new Uint8Array(bits));
}

function read(uid: string): PinRecord | null {
  try { const r = JSON.parse(localStorage.getItem(KEY(uid)) ?? "null"); return r && typeof r.hash === "string" ? r : null; } catch { return null; }
}
const write = (uid: string, r: PinRecord) => { try { localStorage.setItem(KEY(uid), JSON.stringify(r)); } catch { /* mode privat */ } };

export const hasPin = (uid: string) => read(uid) !== null;
export const getAutoLock = (uid: string) => read(uid)?.autoLock ?? 1;

export function setAutoLock(uid: string, minutes: number) {
  const r = read(uid); if (r) write(uid, { ...r, autoLock: minutes });
}

export async function setPin(uid: string, pin: string, autoLock = 1): Promise<void> {
  if (!validPin(pin)) throw new Error("PIN harus 4–6 angka.");
  const salt = crypto.getRandomValues(new Uint8Array(16));
  write(uid, { salt: b64(salt), hash: await derive(pin, salt, ITER), iter: ITER, autoLock });
  resetFails(uid);
}

export async function verifyPin(uid: string, pin: string): Promise<boolean> {
  const r = read(uid);
  if (!r || !validPin(pin)) return false;
  return (await derive(pin, unb64(r.salt), r.iter)) === r.hash;
}

export function removePin(uid: string) {
  try { localStorage.removeItem(KEY(uid)); localStorage.removeItem(FAIL(uid)); } catch { /* abaikan */ }
}

/** Percobaan salah: setelah 5x, tunggu 30 dtk (berlipat tiap salah berikutnya, maks 15 menit). */
type Fails = { n: number; until: number };
const readFails = (uid: string): Fails => { try { return JSON.parse(localStorage.getItem(FAIL(uid)) ?? "") as Fails; } catch { return { n: 0, until: 0 }; } };
export function lockoutRemaining(uid: string, now = Date.now()): number { return Math.max(0, readFails(uid).until - now); }
export function recordFail(uid: string, now = Date.now()): number {
  const n = (readFails(uid).n || 0) + 1;
  const wait = n >= 5 ? Math.min(15 * 60_000, 30_000 * 2 ** (n - 5)) : 0;
  try { localStorage.setItem(FAIL(uid), JSON.stringify({ n, until: now + wait })); } catch { /* abaikan */ }
  return wait;
}
export function resetFails(uid: string) { try { localStorage.removeItem(FAIL(uid)); } catch { /* abaikan */ } }
