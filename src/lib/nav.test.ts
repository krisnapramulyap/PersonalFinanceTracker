import test from "node:test";
import assert from "node:assert/strict";
import { MOBILE_PRIMARY, MORE_GROUPS, NAV_ITEMS } from "./nav";

test("setiap menu di luar tab utama HP ada tepat di satu kelompok 'Lainnya'", () => {
  const grouped = MORE_GROUPS.flatMap((g) => g.hrefs);
  const rest = NAV_ITEMS.map((i) => i.href).filter((h) => !MOBILE_PRIMARY.includes(h));
  assert.deepEqual([...grouped].sort(), [...rest].sort());
  assert.equal(new Set(grouped).size, grouped.length, "tidak boleh ada menu ganda antar kelompok");
});

test("tab utama HP: tiga menu yang ada (dua kiri tombol tambah, satu kanan) dan semuanya menu sah", () => {
  assert.equal(MOBILE_PRIMARY.length, 3);
  for (const h of MOBILE_PRIMARY) assert.ok(NAV_ITEMS.some((i) => i.href === h), h);
});
