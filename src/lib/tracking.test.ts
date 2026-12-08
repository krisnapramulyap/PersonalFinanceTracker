import test from "node:test";
import assert from "node:assert/strict";
import { DASH_WIDGETS, MODULE_HREFS, MODULE_KEYS, isHrefVisible, resolveWidgets, visibleModules } from "./tracking";
import { NAV_ITEMS } from "./nav";

test("setiap href modul adalah menu nyata (dijaga agar mode tidak menunjuk menu yang hilang)", () => {
  for (const h of Object.values(MODULE_HREFS)) assert.ok(NAV_ITEMS.some((i) => i.href === h), h);
});

test("mode: simple tanpa modul opsional, standard anggaran+laporan+impor, advanced semua", () => {
  assert.equal(visibleModules("simple").size, 0);
  assert.deepEqual([...visibleModules("standard")].sort(), ["budgets", "import", "reports"]);
  assert.equal(visibleModules("advanced").size, MODULE_KEYS.length);
});

test("modul manual menimpa mode; menu inti tak pernah disembunyikan", () => {
  const m = visibleModules("simple", { investments: true, budgets: false });
  assert.ok(m.has("investments") && !m.has("budgets"));
  const adv = visibleModules("advanced", { reports: false });
  assert.ok(!adv.has("reports") && adv.has("cards"));
  for (const core of ["/dashboard", "/transaksi", "/rekening", "/pengaturan", "/panduan", "/notifikasi"]) assert.ok(isHrefVisible(core, new Set()), core);
  assert.ok(!isHrefVisible("/investasi", visibleModules("simple")));
  assert.ok(isHrefVisible("/investasi", visibleModules("simple", { investments: true })));
});

test("ganti mode bolak-balik tidak mengubah pilihan manual (hanya fungsi murni atas input yang sama)", () => {
  const ov = { savings: true as const };
  const a = [...visibleModules("simple", ov)].sort();
  visibleModules("advanced", ov); visibleModules("standard", ov);
  assert.deepEqual([...visibleModules("simple", ov)].sort(), a);
});

test("widget: bawaan per mode, tata letak tersimpan dihormati, id asing/ganda dibuang, widget baru ditambahkan", () => {
  assert.deepEqual(resolveWidgets("advanced", null).map((w) => w.id), [...DASH_WIDGETS]);
  assert.ok(resolveWidgets("advanced", null).every((w) => w.visible));
  const simple = resolveWidgets("simple", null);
  assert.ok(!simple.find((w) => w.id === "position")!.visible && simple.find((w) => w.id === "networth")!.visible);
  const r = resolveWidgets("advanced", [{ id: "recent", visible: true }, { id: "bogus" }, { id: "recent" }, { id: "networth", visible: false }]);
  assert.deepEqual(r.slice(0, 2), [{ id: "recent", visible: true }, { id: "networth", visible: false }]);
  assert.equal(r.length, DASH_WIDGETS.length);
  assert.ok(resolveWidgets("simple", [{ id: "position", visible: true }]).find((w) => w.id === "position")!.visible, "tata letak tersimpan menang atas bawaan mode");
});
