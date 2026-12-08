import test from "node:test";
import assert from "node:assert/strict";
import { ruleMatches, suggest, type Rule } from "./rules";

const base: Rule = { id: "r", name: "r", priority: 100, is_active: true, match_text: null, match_kind: null, min_amount: null, max_amount: null, set_category_id: null, set_account_id: null, set_note: null };
const R = (o: Partial<Rule>): Rule => ({ ...base, ...o });
const d = { kind: "expense" as const, amount: 75000, merchant: "Kopi Kenangan", description: "Pembayaran kartu debit" };

test("teks cocok tanpa peduli huruf besar/kecil pada merchant dan deskripsi", () => {
  assert.equal(ruleMatches(R({ match_text: "kopi KENANGAN" }), d), true);
  assert.equal(ruleMatches(R({ match_text: "debit" }), d), true);
  assert.equal(ruleMatches(R({ match_text: "starbucks" }), d), false);
});
test("jenis dan rentang nominal (batas inklusif)", () => {
  assert.equal(ruleMatches(R({ match_kind: "income" }), d), false);
  assert.equal(ruleMatches(R({ min_amount: 75000, max_amount: 75000 }), d), true);
  assert.equal(ruleMatches(R({ min_amount: 75001 }), d), false);
  assert.equal(ruleMatches(R({ max_amount: 74999 }), d), false);
});
test("aturan nonaktif tidak pernah cocok", () => {
  assert.equal(ruleMatches(R({ is_active: false, match_text: "kopi" }), d), false);
});
test("prioritas kecil menang per bidang; bidang lain bisa diisi aturan berikutnya", () => {
  const s = suggest([
    R({ id: "b", name: "B", priority: 20, match_text: "kopi", set_category_id: "cat-b", set_note: "ngopi" }),
    R({ id: "a", name: "A", priority: 10, match_text: "kopi", set_category_id: "cat-a" }),
    R({ id: "c", name: "C", priority: 30, match_kind: "expense", set_account_id: "acc-c" }),
  ], d);
  assert.deepEqual(s, { category_id: "cat-a", note: "ngopi", account_id: "acc-c", rule_ids: ["a", "b", "c"], rule_names: ["A", "B", "C"] });
});
test("tidak ada yang cocok → null", () => {
  assert.equal(suggest([R({ match_text: "xyz", set_category_id: "c" })], d), null);
  assert.equal(suggest([], d), null);
});
