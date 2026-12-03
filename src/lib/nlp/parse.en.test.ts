import assert from "node:assert/strict";
import { test } from "node:test";
import { findAmounts } from "./amount";
import { parseTransactions } from "./parse";

const accounts = [
  { id: "cash", name: "Cash", type: "cash" },
  { id: "bca", name: "BCA", type: "bank" },
  { id: "dana", name: "DANA", type: "ewallet" },
];
const now = new Date(2026, 11, 2, 15, 0, 0);
const parse = (t: string) => parseTransactions(t, { accounts, now, locale: "en" });
const v = (s: string) => findAmounts(s).map((a) => a.value);

test("EN nominal", () => {
  assert.deepEqual(v("coffee 25k"), [25000]);
  assert.deepEqual(v("salary 7 million"), [7000000]);
  assert.deepEqual(v("rent 1.5 million"), [1500000]);
  assert.deepEqual(v("paid 1,500,000 for rent"), [1500000]);
  assert.deepEqual(v("twenty five thousand"), [25000]);
  assert.deepEqual(v("half a million"), [500000]);
  assert.deepEqual(v("a hundred thousand"), [100000]);
  assert.deepEqual(v("bought 2 books"), []);
});

test("EN pengeluaran + kategori + rekening + tanggal", () => {
  const [x] = parse("bought coffee 25k yesterday with BCA");
  assert.equal(x.kind, "expense");
  assert.equal(x.amount, 25000);
  assert.equal(x.categoryName, "Makanan & Minuman");
  assert.equal(x.accountId, "bca");
  assert.equal(x.occurredAt.getDate(), 1);
});

test("EN pemasukan", () => {
  const [x] = parse("received salary 7 million into BCA");
  assert.equal(x.kind, "income");
  assert.equal(x.categoryName, "Gaji");
  assert.equal(x.accountId, "bca");
});

test("EN transfer + tarik tunai", () => {
  const [t] = parse("transfer 500k from BCA to DANA");
  assert.equal(t.kind, "transfer");
  assert.equal(t.accountId, "bca");
  assert.equal(t.toAccountId, "dana");
  assert.match(t.description, /^Transfer/);
  const [w] = parse("withdraw 300k from BCA");
  assert.equal(w.kind, "transfer");
  assert.equal(w.toAccountId, "cash");
});

test("EN utang/piutang", () => {
  const [a] = parse("I lent Budi 200k");
  assert.equal(a.kind, "debt_receivable");
  assert.equal(a.person, "Budi");
  const [b] = parse("borrowed 300k from Sari");
  assert.equal(b.kind, "debt_payable");
  assert.equal(b.person, "Sari");
  const [c] = parse("Budi paid me back 100k");
  assert.equal(c.kind, "debt_collect");
  assert.equal(c.person, "Budi");
  const [d] = parse("I paid back Sari 150k");
  assert.equal(d.kind, "debt_repay");
  assert.equal(d.person, "Sari");
});

test("EN beberapa transaksi dalam satu kalimat", () => {
  const r = parse("bought lunch 30k and then paid parking 5k");
  assert.equal(r.length, 2);
  assert.equal(r[1].categoryName, "Transportasi");
});
