import test from "node:test";
import assert from "node:assert/strict";
import { parseBankEmail, parseMoney, redactSnippet } from "./bank-email";

const now = new Date();
const d = (dt: Date) => dt.toISOString();
const today = `${String(now.getDate()).padStart(2, "0")}/${String(now.getMonth() + 1).padStart(2, "0")}/${now.getFullYear()}`;

test("parseMoney: format Indonesia & Inggris", () => {
  assert.equal(parseMoney("150.000,00"), 150000);
  assert.equal(parseMoney("1,250,000.00"), 1250000);
  assert.equal(parseMoney("25.000"), 25000);
  assert.equal(parseMoney("1.250.000"), 1250000);
  assert.equal(parseMoney("12,50"), 12.5);
  assert.equal(parseMoney("abc"), null);
});
test("pembayaran merchant: pengeluaran, merchant, bank", () => {
  const r = parseBankEmail({ subject: "Pembayaran Berhasil", sender: "noreply@gopay.co.id", body: `Pembayaran berhasil Rp 25.000 di Kopi Kenangan pada ${today} 09:15. Saldo GoPay Rp 120.000` });
  assert.ok(r);
  assert.equal(r.kind, "expense"); assert.equal(r.amount, 25000);
  assert.equal(r.merchant, "Kopi Kenangan"); assert.equal(r.bank, "GoPay"); assert.equal(r.uncertain, false);
});
test("saldo & biaya admin tidak dikira nominal transaksi", () => {
  const r = parseBankEmail({ body: `Transfer Dana Berhasil\nNominal: Rp 150.000,00\nBiaya admin Rp 2.500,00\nSaldo Rp 9.000.000,00\nKe: BUDI SANTOSO\nNo. Ref: ABC123456` });
  assert.ok(r);
  assert.equal(r.amount, 150000); assert.equal(r.merchant, "BUDI SANTOSO"); assert.equal(r.reference, "ABC123456");
});
test("dana masuk → pemasukan", () => {
  const r = parseBankEmail({ subject: "Dana masuk", body: "Dana masuk Rp 2.000.000 dari PT ABC Sejahtera pada 01/12/2026" , receivedAt: new Date() });
  assert.ok(r); assert.equal(r.kind, "income"); assert.equal(r.amount, 2000000); assert.equal(r.merchant, "PT ABC Sejahtera");
});
test("kartu kredit format IDR dengan koma ribuan", () => {
  const r = parseBankEmail({ sender: "alerts@bca.co.id", body: "Transaksi kartu kredit Anda sebesar IDR 1,250,000.00 di SHOPEE pada " + today });
  assert.ok(r); assert.equal(r.amount, 1250000); assert.equal(r.merchant, "SHOPEE"); assert.equal(r.bank, "BCA");
});
test("tanggal teks Indonesia dibaca WIB; tanggal mustahil jatuh ke waktu terima", () => {
  const recv = new Date("2026-12-07T05:00:00Z");
  const a = parseBankEmail({ body: "Pembayaran Rp 10.000 di X pada 05 Des 2026 14:30", receivedAt: recv });
  assert.ok(a); assert.equal(d(a.occurredAt), "2026-12-05T07:30:00.000Z");
  const b = parseBankEmail({ body: "Pembayaran Rp 10.000 di X pada 31/02/2026", receivedAt: recv });
  assert.ok(b); assert.equal(d(b.occurredAt), d(recv));
});
test("tanpa nominal → null; arah tak jelas → uncertain", () => {
  assert.equal(parseBankEmail({ body: "Halo, promo menarik untuk Anda" }), null);
  const r = parseBankEmail({ body: "Informasi transaksi Rp 5.000" });
  assert.ok(r); assert.equal(r.uncertain, true);
});
test("redactSnippet menyamarkan nomor panjang", () => {
  assert.equal(redactSnippet("Rek 1234567890123456 ok"), "Rek 1234••••3456 ok");
});
