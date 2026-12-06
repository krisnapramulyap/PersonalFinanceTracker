import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";

// localStorage tiruan untuk Node
const store = new Map<string, string>();
(globalThis as unknown as { localStorage: Storage }).localStorage = {
  getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k),
  clear: () => store.clear(), key: () => null, length: 0,
} as Storage;

import { hasPin, setPin, verifyPin, removePin, validPin, recordFail, lockoutRemaining, resetFails, getAutoLock, setAutoLock } from "./app-lock";

beforeEach(() => store.clear());

test("validPin: hanya 4–6 angka", () => {
  for (const p of ["1234", "123456", "0000"]) assert.ok(validPin(p), p);
  for (const p of ["123", "1234567", "12a4", "", "12 34"]) assert.ok(!validPin(p), p);
});

test("setPin/verifyPin: PIN benar lolos, salah ditolak, PIN tidak tersimpan polos", async () => {
  assert.ok(!hasPin("u1"));
  await setPin("u1", "4821");
  assert.ok(hasPin("u1"));
  assert.ok(await verifyPin("u1", "4821"));
  assert.ok(!(await verifyPin("u1", "4822")));
  assert.ok(!(await verifyPin("u2", "4821")), "PIN antar akun terpisah");
  assert.ok(![...store.values()].some((v) => v.includes("4821")), "PIN tidak ada polos di penyimpanan");
  removePin("u1");
  assert.ok(!hasPin("u1"));
});

test("garam acak: dua PIN sama menghasilkan hash berbeda", async () => {
  await setPin("a", "1111"); await setPin("b", "1111");
  assert.notEqual(JSON.parse(store.get("sft-pin:a")!).hash, JSON.parse(store.get("sft-pin:b")!).hash);
});

test("auto-lock tersimpan dan bisa diubah", async () => {
  await setPin("u", "1234", 5);
  assert.equal(getAutoLock("u"), 5);
  setAutoLock("u", 0);
  assert.equal(getAutoLock("u"), 0);
  assert.ok(await verifyPin("u", "1234"));
});

test("percobaan salah: 4x bebas, ke-5 menunggu 30 dtk, berlipat, maks 15 menit, reset", () => {
  const t0 = 1_000_000;
  for (let i = 1; i <= 4; i++) assert.equal(recordFail("u", t0), 0);
  assert.equal(lockoutRemaining("u", t0), 0);
  assert.equal(recordFail("u", t0), 30_000);
  assert.equal(lockoutRemaining("u", t0 + 10_000), 20_000);
  assert.equal(recordFail("u", t0), 60_000);
  for (let i = 0; i < 20; i++) recordFail("u", t0);
  assert.equal(lockoutRemaining("u", t0), 15 * 60_000);
  resetFails("u");
  assert.equal(lockoutRemaining("u", t0), 0);
});
