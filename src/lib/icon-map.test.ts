import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { NAV_ITEMS } from "./nav";

const map = JSON.parse(readFileSync("docs/icon-map.json", "utf8")) as Record<string, string>;

test("setiap ikon menu navigasi punya padanan SF Symbols", () => {
  for (const item of NAV_ITEMS) {
    const name = (item.icon as unknown as { displayName?: string }).displayName;
    assert.ok(name, `ikon ${item.href} tanpa displayName`);
    assert.ok(map[name!], `ikon ${name} (${item.href}) belum dipetakan ke SF Symbols`);
  }
});
