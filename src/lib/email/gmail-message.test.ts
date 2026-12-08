import test from "node:test";
import assert from "node:assert/strict";
import { bankSender, isTransactionMail, messageText } from "./gmail-message";

test("pengirim: hanya domain persis atau subdomain", () => {
  assert.equal(bankSender("BCA <info@klikbca.com>"), "info@klikbca.com");
  assert.equal(bankSender("a@notif.bankmandiri.co.id"), "a@notif.bankmandiri.co.id");
  assert.equal(bankSender("a@bca.co.id.contoh.test"), null);
  assert.equal(bankSender("a@bukanbca.co.id"), null);
  assert.equal(bankSender('"x@bca.co.id" <a@contoh.test>'), null);
});

test("isi pesan: teks biasa diutamakan, HTML dibersihkan", () => {
  const b64 = (s: string) => Buffer.from(s).toString("base64url");
  assert.equal(messageText({ mimeType: "multipart/alternative", parts: [{ mimeType: "text/plain", body: { data: b64("halo") } }] }), "halo");
  assert.equal(messageText({ mimeType: "text/html", body: { data: b64("<style>a{}</style><table><tr><td>Total</td><td>Rp1.000</td></tr></table>") } }), "Total Rp1.000");
});

test("OTP dan promo bukan notifikasi transaksi", () => {
  assert.equal(isTransactionMail("Notifikasi", "Pembayaran QRIS Rp45.000 berhasil"), true);
  assert.equal(isTransactionMail("Kode OTP Anda", "Pembayaran Rp10.000, kode 123456"), false);
  assert.equal(isTransactionMail("Promo", "Diskon hingga Rp50.000 untuk nasabah setia!"), false);
});
