import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const sw = readFileSync("public/sw.js", "utf8");

test("service worker: versi baru menunggu pilihan pengguna (tidak skipWaiting otomatis)", () => {
  const install = sw.slice(sw.indexOf('addEventListener("install"'), sw.indexOf('addEventListener("activate"'));
  assert.ok(!install.includes("skipWaiting"), "install tidak boleh skipWaiting");
  assert.match(sw, /event\.data === "SKIP_WAITING"/);
});

test("service worker: Background Sync meminta halaman mengosongkan antrean", () => {
  assert.match(sw, /addEventListener\("sync"/);
  assert.match(sw, /"sft-flush"/);
  assert.match(sw, /FLUSH_QUEUE/);
});
