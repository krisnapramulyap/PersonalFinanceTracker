import assert from "node:assert/strict";
import { test } from "node:test";
import { MESSAGES } from "./messages";
import { translate } from "./translate";

const vars = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(",");

test("kunci id dan en identik, tidak ada yang kosong", () => {
  const id = Object.keys(MESSAGES.id).sort();
  const en = Object.keys(MESSAGES.en).sort();
  assert.deepEqual(en, id);
  for (const k of id) {
    assert.ok((MESSAGES.id as Record<string, string>)[k].trim() !== "", `id kosong: ${k}`);
    assert.ok((MESSAGES.en as Record<string, string>)[k].trim() !== "", `en kosong: ${k}`);
  }
  assert.ok(id.length > 500, "jumlah kunci masuk akal");
});

test("variabel {…} dan bentuk jamak sama di kedua bahasa", () => {
  for (const k of Object.keys(MESSAGES.id)) {
    const a = (MESSAGES.id as Record<string, string>)[k];
    const b = (MESSAGES.en as Record<string, string>)[k];
    assert.equal(vars(b), vars(a), `variabel berbeda: ${k}`);
    assert.equal(b.includes("|"), a.includes("|"), `jamak berbeda: ${k}`);
  }
});

test("terjemahan: variabel, jamak, dan kunci tak dikenal", () => {
  assert.equal(translate("en", "common.save"), "Save");
  assert.equal(translate("id", "common.save"), "Simpan");
  // @ts-expect-error kunci tak dikenal dikembalikan apa adanya
  assert.equal(translate("en", "tidak.ada"), "tidak.ada");
});
