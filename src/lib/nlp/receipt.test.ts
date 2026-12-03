import assert from "node:assert/strict";
import { test } from "node:test";
import { parseMoney, parseReceiptText } from "./receipt";

const now = new Date(2026, 11, 2, 18, 0, 0);

test("parseMoney", () => {
  assert.equal(parseMoney("Rp 1.250.000"), 1250000);
  assert.equal(parseMoney("1.250.000,00"), 1250000);
  assert.equal(parseMoney("45.000"), 45000);
  assert.equal(parseMoney("Rp350.000"), 350000);
});

test("struk minimarket", () => {
  const r = parseReceiptText(`ALFAMART CIPETE
JL. FATMAWATI NO 12
02/12/2026 14:32 KASIR 03
INDOMIE GORENG 3 x 3.500 10.500
AQUA 600ML 2 x 4.000 8.000
ROTI TAWAR 16.500
SUBTOTAL 35.000
PPN 0
TOTAL 35.000
TUNAI 50.000
KEMBALI 15.000`, now);
  assert.equal(r.merchant, "ALFAMART CIPETE");
  assert.equal(r.total, 35000);
  assert.equal(r.date?.getDate(), 2);
  assert.equal(r.date?.getMonth(), 11);
  assert.equal(r.date?.getHours(), 14);
  assert.equal(r.paymentMethod, "cash");
  assert.equal(r.categoryName, "Kebutuhan Rumah");
  assert.deepEqual(r.items.map((i) => [i.name, i.qty, i.price]), [["INDOMIE GORENG", 3, 10500], ["AQUA 600ML", 2, 8000], ["ROTI TAWAR", 1, 16500]]);
});

test("struk restoran dengan tanggal teks & QRIS", () => {
  const r = parseReceiptText(`Warung Bu Sri
1 Desember 2026
Nasi Goreng Spesial 25.000
Es Teh 2 x 5.000 10.000
Grand Total Rp 35.000
Dibayar dengan QRIS`, now);
  assert.equal(r.merchant, "Warung Bu Sri");
  assert.equal(r.total, 35000);
  assert.equal(r.date?.getDate(), 1);
  assert.equal(r.paymentMethod, "qris");
  assert.equal(r.categoryName, "Makanan & Minuman");
});

test("bukti transfer", () => {
  const r = parseReceiptText(`Transfer Berhasil
28 Nov 2026 09:15:22
Rekening Tujuan BCA 1234567890 ANDI
Nominal Rp 500.000
Biaya Admin Rp 2.500
No. Ref 98127361`, now);
  assert.equal(r.isTransferProof, true);
  assert.equal(r.total, 500000);
  assert.equal(r.paymentMethod, "transfer");
  assert.equal(r.date?.getDate(), 28);
});

test("tanpa kata total: ambil nominal terbesar", () => {
  const r = parseReceiptText("Kopi Kenangan\nAmericano 28.000\nRoti 22.000\nBayar 50.000", now);
  assert.equal(r.total, 50000);
});

test("teks kosong tidak error", () => {
  const r = parseReceiptText("", now);
  assert.equal(r.total, null);
  assert.deepEqual(r.items, []);
});

test("struk berbahasa Inggris", () => {
  const r = parseReceiptText(["Green Coffee House", "Date: 12/11/2026 14:30", "Latte 2 x 30.000 60.000", "Croissant 25.000", "Subtotal 85.000", "Tax 8.500", "Total Due 93.500", "Cash tendered 100.000", "Change 6.500", "Paid by Visa"].join("\n"), new Date(2026, 11, 2));
  assert.equal(r.total, 93500);
  assert.equal(r.merchant, "Green Coffee House");
  assert.equal(r.categoryName, "Makanan & Minuman");
  assert.equal(r.paymentMethod, "credit");
});
