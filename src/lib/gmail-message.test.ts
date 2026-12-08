import { test } from "node:test";
import assert from "node:assert/strict";
import { htmlToText, parseGmailMessage } from "./gmail-message";

const b64 = (s: string) => Buffer.from(s, "utf8").toString("base64url");

test("parseGmailMessage: memilih text/plain, membaca header & tanggal", () => {
  const r = parseGmailMessage({
    id: "1", internalDate: "1767225600000",
    payload: { headers: [{ name: "Subject", value: "Transaksi berhasil" }, { name: "From", value: "BCA <noreply@bca.co.id>" }], mimeType: "multipart/alternative", parts: [
      { mimeType: "text/plain", body: { data: b64("Pembayaran Rp 75.000 di Kopi") } }, { mimeType: "text/html", body: { data: b64("<p>HTML</p>") } },
    ] },
  });
  assert.equal(r.subject, "Transaksi berhasil");
  assert.equal(r.from, "BCA <noreply@bca.co.id>");
  assert.equal(r.text, "Pembayaran Rp 75.000 di Kopi");
  assert.equal(r.receivedAt?.toISOString(), "2026-01-01T00:00:00.000Z");
});

test("parseGmailMessage: hanya HTML → diubah ke teks; lampiran diabaikan", () => {
  const r = parseGmailMessage({ id: "2", payload: { mimeType: "multipart/mixed", parts: [
    { mimeType: "text/html", body: { data: b64("<div>Dana masuk <b>Rp 200.000</b></div><style>x{}</style>") } },
    { mimeType: "text/plain", filename: "x.txt", body: { data: b64("RAHASIA LAMPIRAN") } },
  ] } });
  assert.match(r.text, /Dana masuk\s+Rp 200\.000/);
  assert.ok(!r.text.includes("LAMPIRAN") && !r.text.includes("x{}"));
});

test("htmlToText & fallback snippet", () => {
  assert.equal(htmlToText("a&nbsp;b<br>c"), "a b\nc");
  assert.equal(parseGmailMessage({ id: "3", snippet: "ringkas", payload: {} }).text, "ringkas");
});
