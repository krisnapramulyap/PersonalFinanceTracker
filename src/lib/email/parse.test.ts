import test from "node:test";
import assert from "node:assert/strict";
import { bankFor, fingerprintSource, messageText, parseBankEmail, toAmount } from "./parse";

// Contoh BUATAN; bukan format resmi bank mana pun.
const received = new Date("2026-12-08T03:20:00Z");
const mail = (text: string, subject = "Notifikasi") => parseBankEmail({ subject, text, received });

test("pengirim: hanya domain persis atau subdomain", () => {
  assert.equal(bankFor("BCA <info@klikbca.com>")?.bank, "BCA");
  assert.equal(bankFor("a@notif.bankmandiri.co.id")?.bank, "Mandiri");
  assert.equal(bankFor("a@bca.co.id.contoh.test"), null);
  assert.equal(bankFor("a@bukanbca.co.id"), null);
  assert.equal(bankFor('"x@bca.co.id" <a@contoh.test>'), null);
});

test("angka format Indonesia dan Inggris", () => {
  assert.equal(toAmount("150.000,00"), 150000);
  assert.equal(toAmount("150,000.00"), 150000);
  assert.equal(toAmount("1.250.000"), 1250000);
  assert.equal(toAmount("12.500,50."), 12500.5);
});

test("pembayaran: nominal, tanggal WIB, merchant, referensi, 4 digit", () => {
  const p = mail("Pembayaran QRIS berhasil.\nDari rekening ****1234\nMerchant: Kopi Contoh\nTotal Bayar: Rp 45.000,00\nSaldo: Rp 900.000\nTanggal: 07 Des 2026 14:05:00\nNo. Referensi: ABC123456");
  assert.deepEqual([p.status, p.kind, p.amount, p.merchant, p.reference, p.last4], ["needs_review", "expense", 45000, "Kopi Contoh", "ABC123456", "1234"]);
  assert.equal(p.occurredAt.toISOString(), "2026-12-07T07:05:00.000Z");
});

test("dana masuk, jenis tidak jelas, dan nominal ganda", () => {
  assert.equal(mail("Anda menerima transfer IDR 200,000.00").kind, "income");
  assert.equal(mail("Transaksi berhasil sebesar Rp10.000").kind, null);
  const two = mail("Pembayaran berhasil Rp10.000 dan Rp20.000");
  assert.deepEqual([two.status, two.amount], ["failed", null]);
});

test("OTP dan promo diabaikan tanpa menyimpan isi", () => {
  assert.equal(mail("Pembayaran Rp10.000, kode 123456", "Kode OTP Anda").status, "ignored");
  const promo = mail("Diskon hingga Rp50.000 untuk nasabah setia!");
  assert.deepEqual([promo.status, promo.amount], ["ignored", null]);
});

test("isi pesan: teks biasa diutamakan, HTML dibersihkan", () => {
  const b64 = (s: string) => Buffer.from(s).toString("base64url");
  assert.equal(messageText({ mimeType: "multipart/alternative", parts: [{ mimeType: "text/plain", body: { data: b64("halo") } }] }), "halo");
  assert.equal(messageText({ mimeType: "text/html", body: { data: b64("<style>a{}</style><table><tr><td>Total</td><td>Rp1.000</td></tr></table>") } }), "Total Rp1.000");
});

test("sidik jari sama untuk notifikasi ganda", () => {
  const a = mail("Pembayaran Rp45.000\nNo. Referensi: ABC123456", "Email"), b = mail("Pembayaran sebesar Rp 45.000,00\nRef No: ABC123456", "SMS");
  assert.equal(fingerprintSource("BCA", a), fingerprintSource("BCA", b));
  assert.equal(fingerprintSource("BCA", mail("halo")), null);
});
