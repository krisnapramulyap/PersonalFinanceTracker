import test from "node:test";
import assert from "node:assert/strict";
import { checkSplit, splitEqually } from "./split-bill";

test("bagi rata: sisa jatuh ke bagian Anda dan total tetap", () => {
  assert.deepEqual(splitEqually(100000, 3), { each: 33333, mine: 33334 });
  assert.deepEqual(splitEqually(90000, 3), { each: 30000, mine: 30000 });
  assert.deepEqual(splitEqually(50000, 1), { each: 50000, mine: 50000 });
  const { each, mine } = splitEqually(100001, 4);
  assert.equal(each * 3 + mine, 100001);
});

test("pemeriksaan bagian", () => {
  assert.equal(checkSplit(90000, 30000, [{ name: "A", amount: 30000 }, { name: "B", amount: 30000 }]).ok, true);
  assert.equal(checkSplit(90000, 30000, [{ name: "A", amount: 30000 }, { name: "B", amount: 20000 }]).reason, "total");
  assert.equal(checkSplit(90000, 30000, [{ name: " ", amount: 60000 }]).reason, "names");
  assert.equal(checkSplit(90000, 90000, [{ name: "A", amount: 0 }]).reason, "amounts");
  assert.equal(checkSplit(90000, 30000, [{ name: "A", amount: 30000 }, { name: "a", amount: 30000 }]).reason, "dup");
  assert.equal(checkSplit(90000, 90000, []).ok, false);
  assert.equal(checkSplit(90000, 0, [{ name: "A", amount: 90000 }]).ok, true); // saya traktir? tidak: semua jadi piutang (bagian saya 0)
});
