import test from "node:test";
import assert from "node:assert/strict";
import { draftImpact, findDuplicates } from "./draft-impact";
import type { Draft } from "./drafts";
import type { AccountBalance } from "./types";

const acc = (id: string, balance: number, type = "bank") => ({ id, name: id, balance, type }) as unknown as AccountBalance;
const d = (p: Partial<Draft>) => ({ key: "k", kind: "expense", amount: 50000, description: "kopi", categoryId: "", accountId: "a", toAccountId: "", person: "", date: "2026-12-07", time: "10:00", source: "voice", ...p }) as Draft;

test("pengeluaran mengurangi akun dan masuk laporan", () => {
  const r = draftImpact(d({}), [acc("a", 100000)])!;
  assert.equal(r.lines[0].before, 100000);
  assert.equal(r.lines[0].after, 50000);
  assert.equal(r.countsInReports, true);
  assert.equal(r.overdraft, false);
});
test("transfer memengaruhi dua akun dan bukan laporan", () => {
  const r = draftImpact(d({ kind: "transfer", toAccountId: "b" }), [acc("a", 100000), acc("b", 0)])!;
  assert.deepEqual(r.lines.map((l) => l.delta), [-50000, 50000]);
  assert.equal(r.countsInReports, false);
});
test("utang hanya menggerakkan kas, bukan laporan", () => {
  const r = draftImpact(d({ kind: "debt_payable" }), [acc("a", 0)])!;
  assert.equal(r.lines[0].delta, 50000);
  assert.equal(r.countsInReports, false);
});
test("saldo negatif ditandai kecuali kartu kredit", () => {
  assert.equal(draftImpact(d({}), [acc("a", 10000)])!.overdraft, true);
  assert.equal(draftImpact(d({}), [acc("a", 10000, "credit")])!.overdraft, false);
});
test("nominal kosong → null", () => assert.equal(draftImpact(d({ amount: 0 }), [acc("a", 1)]), null));

const r = { id: "1", kind: "expense", amount: 50000, occurred_at: "2026-12-07T03:00:00Z", account_id: "a", description: "Kopi susu" };
test("duplikat: nominal+akun+tanggal+teks mirip", () => assert.equal(findDuplicates(d({}), [r]).length, 1));
test("duplikat: nominal/akun/jenis berbeda diabaikan", () => {
  assert.equal(findDuplicates(d({ amount: 51000 }), [r]).length, 0);
  assert.equal(findDuplicates(d({ accountId: "b" }), [r]).length, 0);
  assert.equal(findDuplicates(d({ kind: "income" }), [r]).length, 0);
});
test("duplikat: tanggal jauh dan teks berbeda diabaikan", () => {
  assert.equal(findDuplicates(d({ date: "2026-12-01" }), [r]).length, 0);
  assert.equal(findDuplicates(d({ description: "bensin" }), [r]).length, 0);
});
