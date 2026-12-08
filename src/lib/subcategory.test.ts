import { test } from "node:test";
import assert from "node:assert/strict";
import { categoryLabel, sortWithChildren } from "./category-keys";

const cats = [
  { id: "a", name: "Makan", parent_id: null }, { id: "b", name: "Transport", parent_id: null },
  { id: "c", name: "Kopi", parent_id: "a" }, { id: "d", name: "Ojek", parent_id: "b" }, { id: "e", name: "Yatim", parent_id: "zzz" },
];
test("sortWithChildren: anak mengikuti induknya; anak yatim jadi tingkat atas", () => {
  assert.deepEqual(sortWithChildren(cats).map((c) => c.id), ["a", "c", "b", "d", "e"]);
});
test("categoryLabel: 'Induk › Anak'", () => {
  assert.equal(categoryLabel(cats[2], cats), "Makan › Kopi");
  assert.equal(categoryLabel(cats[0], cats), "Makan");
  assert.equal(categoryLabel(cats[4], cats), "Yatim");
});
