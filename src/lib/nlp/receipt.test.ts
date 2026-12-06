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

test("OCR salah baca satu digit dikoreksi dari jumlah item", () => {
  const r = parseReceiptText(`APOTEK K24
30/11/2026 14:32
PARACETAMOL 500MG 12.400
VITAMIN C 1000 86.500
MASKER 10 PCS 30.000
TOTAL BAYAR 126.900
DEBIT BCA 128.900`, now);
  assert.equal(r.total, 128900);
});

test("total di baris bawah kata TOTAL", () => {
  const r = parseReceiptText(`SUPERINDO KEMANGGISAN
27/11/2026
BERAS 5KG 68.000
MINYAK GORENG 2L 38.500
AYAM FILLET 1KG 47.800
SAYUR CAMPUR 21.000
BUAH APEL 1KG 70.000
TOTAL
245.300
TUNAI 250.000`, now);
  assert.equal(r.total, 245300);
});

test("kata kunci & angka salah baca OCR", () => {
  const r = parseReceiptText(`TOKO MAJU
ROTI 15.000
SUSU 20.000
T0TAL l35.OOO
TUNAI 200.000
KEMBALI 65.000`, now);
  assert.equal(r.total, 135000);
});

test("tunai dikurangi kembali dan jumlah item sepakat melawan satu pembacaan", () => {
  const r = parseReceiptText(`WARUNG
NASI 25.000
AYAM 32.000
TOTAL 75.000
TUNAI 100.000
KEMBALI 43.000`, now);
  assert.equal(r.total, 57000);
});

test("tanpa kata TOTAL: dari tunai − kembali", () => {
  const r = parseReceiptText(`KIOS
PULSA 50.000
TUNAI 100.000
KEMBALI 50.000`, now);
  assert.equal(r.total, 50000);
});

test("nama toko salah baca dicocokkan ke jaringan toko", () => {
  assert.equal(parseReceiptText(`PT KENANGAN\n02/12/2026\nKOPI 24.000\nTOTAL 24.000`, now).merchant, "Kopi Kenangan");
  assert.equal(parseReceiptText(`ALFAMRAT CIPETE\nTOTAL 10.000`, now).merchant, "Alfamart");
  assert.equal(parseReceiptText(`TOKO SINAR JAYA\nTOTAL 10.000`, now).merchant, "TOKO SINAR JAYA");
});

test("total yang muncul dua kali tidak dikoreksi oleh jumlah item yang salah baca", () => {
  const r = parseReceiptText(`KOPI KENANGAN
KOPI SUSU GULA AREN 24.000
AMERICANO 18.000
ROTI BAKAR 16.000
TOTAL 52.000
GOPAY 52.000`, now);
  assert.equal(r.total, 52000);
  assert.equal(r.totalCheck, "verified");
});

test("total yang hanya diturunkan dari jumlah item tidak dianggap terverifikasi", () => {
  const r = parseReceiptText(`TOKO X
ROTI 15.000
SUSU 20.000`, now);
  assert.equal(r.total, 35000);
  assert.equal(r.totalCheck, "guess");
  const ok = parseReceiptText(`TOKO X
ROTI 15.000
SUSU 20.000
TOTAL 35.000`, now);
  assert.equal(ok.totalCheck, "verified");
});

// Struk sungguhan (teks OCR asli dari ponsel, tiga tahap pra-pemrosesan)
{
  const guardian1 = `PT DFL Retail Nusantara Tbk
GUARD KALIBATA CITY 2
Member :xxx
PE 00203004 SALONPAS KOYO
100-10                 3     34. 500
ZGDS-7223075 Quantity Disc (Abs) “9. 500
2911269 RENOVIT BOTOL
308                      l     102. 000
Total Saving              ~132. 500
8 Total (Rp)                   174. 500
purchase                             157. 208
DPP (VAT Base)                      144. 108
VAT Amount                  17. 292
BCA ORIS    1    na    5           174. 500
Approval Code 210712
guardianindonesia co. id
21-07 03/12/2026`;
  test("Guardian: angka berspasi '174. 500' terbaca, bukan 500", () => {
    const r = parseReceiptText(guardian1);
    assert.equal(r.total, 174500);
    assert.equal(r.totalCheck, "verified");
    assert.match(r.merchant ?? "", /guardian/i);
  });
  test("Guardian: total terpotong '. 500' dipulihkan dari baris QRIS", () => {
    const r = parseReceiptText(`GUARD KALIBATA CITY 2\nTotal Saving                ;  . 600\nTotal (Rp)                        . 500\nPurchase                               208\nBCA QRIS                           174. 500\nApproval Code 210712`);
    assert.equal(r.total, 174500);
  });
  test("Guardian: hemat 'Total Saving' tidak pernah jadi total", () => {
    const r = parseReceiptText(`Total Saving   -142. 500\nTotal (Rp)     174.500\nBCA QRIS       174.500`);
    assert.equal(r.total, 174500);
  });
  const jco = (pay: string, sub: string) => `Kalipata Clty Square
CHK 12576532
3 Dec'26 20:45 PM
Take  Away
1 Donuts 1/2 dzn            64000
Bax 1/2 Uzi               pis
QR BNI    ${pay}
Subtotal                ${sub}
Payment                    ${sub}
Chanae Due         TORO
Delivery: ww. ico. id
More Info: ww, jeodonuts.coi`;
  test("J.CO: awalan IDR salah baca ('1064, 000', '1DRG4. 000') jadi 64.000", () => {
    for (const [pay, sub] of [["1064, 000", "1DRG4. 000"], ["10F64, 000", "10RE4, 000"], ["IDR64,000", "IDR64,000"]]) {
      const r = parseReceiptText(jco(pay, sub));
      assert.equal(r.total, 64000, `${pay} / ${sub}`);
    }
  });
  test("J.CO: teks OCR asli (baris Payment terbaca 4.000, Subtotal 64.000)", () => {
    const r = parseReceiptText(`1 Donuts 1/2 dzn            64000
OR BNI                 10F64, 000
Subtotal               1DRG4. 000
Payment.                INRE4,000
Change Due         I0DRO
More Info: www. jcodonuts.com`);
    assert.equal(r.total, 64000);
  });
  test("J.CO: nama toko dari alamat situs di bawah, walau salah satu huruf", () => {
    assert.match(parseReceiptText(jco("1064, 000", "1DRG4. 000")).merchant ?? "", /J\.CO/i);
  });
  test("angka sah tetap utuh: 100.000, 10.500, IDR 1.250.000", () => {
    assert.equal(parseReceiptText("TOTAL 100.000").total, 100000);
    assert.equal(parseReceiptText("TOTAL 10.500").total, 10500);
    assert.equal(parseReceiptText("TOTAL Rp 1.250.000").total, 1250000);
  });
}

test("struk J.CO: digit depan hilang di baris IDR, angka polos di baris item dipakai", () => {
  const text = [
    "J.CO", "Kalibata City Square", "CHK 12576592", "3 Dec'26 20:45 PM", "Take Away",
    "1 Donuts 1/2 dzn 64000", "Box 1/2 Dzn", "QR BNI IDR4,000", "**65",
    "Subtotal IDR4,000", "Payment IDR4,000", "Change Due IDRO", "Check Closed", "3 Dec'26 20:45 PM",
  ].join("\n");
  const r = parseReceiptText(text, new Date(2026, 11, 6, 12, 43));
  assert.equal(r.total, 64000);
  assert.equal(r.date?.getDate(), 3);
  assert.equal(r.date?.getMonth(), 11);
  assert.equal(r.date?.getFullYear(), 2026);
});

test("angka polos tidak dipakai bila bukan baris item atau tidak berakhiran sama", () => {
  const a = parseReceiptText(["TOKO ABC", "Total 4.000", "Tunai 5.000", "Kembali 1.000", "Telp 0815 8898 64000"].join("\n"), new Date(2026, 11, 6));
  assert.equal(a.total, 4000);
  const b = parseReceiptText(["TOKO ABC", "Kopi susu 25000", "Total Rp4.000"].join("\n"), new Date(2026, 11, 6));
  assert.equal(b.total, 4000);
});
