// Pembuat foto struk sintetis dengan kondisi sulit (teks kecil, miring, buram, bayangan, bukti transfer).
// Setiap kasus punya jawaban pasti sehingga akurasi pembacaan bisa diukur.
const CASES = [
  { id: "bersih", merchant: "ALFAMART CIPETE", total: 35000, date: "02/12/2026", font: 16, rotate: 0, blur: 0, shadow: false, quality: 90, items: [["INDOMIE GORENG 3 x 3.500", "10.500"], ["AQUA 600ML 2 x 4.000", "8.000"], ["ROTI TAWAR", "16.500"]], extra: [["SUBTOTAL", "35.000"], ["TOTAL", "35.000"], ["TUNAI", "50.000"], ["KEMBALI", "15.000"]] },
  { id: "panjang-kecil", merchant: "INDOMARET FATMAWATI", total: 187500, date: "28/11/2026", font: 11, rotate: 0, blur: 0.4, shadow: false, quality: 75, items: Array.from({ length: 16 }, (_, i) => [["SUSU UHT COKLAT", "KOPI SACHET", "MIE INSTAN", "SABUN MANDI", "TISU GULUNG", "TELUR 1/2KG", "MINYAK 1L", "GULA 1KG"][i % 8] + " " + (i % 3 + 1) + " x " + (3000 + i * 500).toLocaleString("id-ID"), ((i % 3 + 1) * (3000 + i * 500)).toLocaleString("id-ID")]), extra: [["SUBTOTAL", "187.500"], ["PPN 0", "0"], ["TOTAL", "187.500"], ["TUNAI", "200.000"], ["KEMBALI", "12.500"]], fixTotal: true },
  { id: "miring", merchant: "WARUNG BU SRI", total: 74000, date: "01/12/2026", font: 15, rotate: 3, blur: 0.3, shadow: false, quality: 80, items: [["NASI GORENG SPESIAL", "25.000"], ["AYAM BAKAR", "32.000"], ["ES TEH 2 x 5.000", "10.000"], ["KERUPUK", "7.000"]], extra: [["GRAND TOTAL", "74.000"], ["QRIS", "74.000"]] },
  { id: "bayangan", merchant: "APOTEK K24", total: 128900, date: "30/11/2026", font: 14, rotate: -2, blur: 0.5, shadow: true, quality: 70, items: [["PARACETAMOL 500MG", "12.400"], ["VITAMIN C 1000", "86.500"], ["MASKER 10 PCS", "30.000"]], extra: [["TOTAL BAYAR", "128.900"], ["DEBIT BCA", "128.900"]] },
  { id: "kontras-rendah", merchant: "KOPI KENANGAN", total: 52000, date: "29/11/2026", font: 13, rotate: 1, blur: 0.6, shadow: true, quality: 65, faded: true, items: [["KOPI SUSU GULA AREN", "24.000"], ["AMERICANO", "18.000"], ["ROTI BAKAR", "10.000"]], extra: [["TOTAL", "52.000"], ["GOPAY", "52.000"]] },
  { id: "total-baris-bawah", merchant: "SUPERINDO KEMANGGISAN", total: 245300, date: "27/11/2026", font: 13, rotate: 0, blur: 0.3, shadow: false, quality: 80, nextLine: true, items: [["BERAS 5KG", "68.000"], ["MINYAK GORENG 2L", "38.500"], ["AYAM FILLET 1KG", "47.800"], ["SAYUR CAMPUR", "21.000"], ["BUAH APEL 1KG", "70.000"]], extra: [["TOTAL", "245.300"], ["TUNAI", "250.000"]] },
  { id: "buram-berat", merchant: "BAKSO PAK KUMIS", total: 96000, date: "26/11/2026", font: 12, rotate: -2, blur: 0.9, shadow: false, quality: 55, items: [["BAKSO URAT", "18.000"], ["BAKSO TELUR 2 x 15.000", "30.000"], ["MIE AYAM", "20.000"], ["ES JERUK 3 x 6.000", "18.000"], ["KERUPUK", "10.000"]], extra: [["TOTAL", "96.000"], ["TUNAI", "100.000"], ["KEMBALI", "4.000"]] },
  { id: "gelap-miring", merchant: "INDOGROSIR", total: 312700, date: "25/11/2026", font: 12, rotate: 4, blur: 0.5, shadow: true, quality: 60, faded: true, items: [["MINYAK GORENG 5L", "98.500"], ["GULA PASIR 5KG", "76.000"], ["TEPUNG 3KG", "42.200"], ["TELUR 2KG", "56.000"], ["SUSU UHT 1 DUS", "40.000"]], extra: [["TOTAL", "312.700"], ["DEBIT BNI", "312.700"]] },
  { id: "qris-resto", merchant: "SOLARIA PLAZA SENAYAN", total: 163900, date: "24/11/2026", font: 13, rotate: 1, blur: 0.4, shadow: false, quality: 70, items: [["NASI AYAM GORENG 2 x 35.000", "70.000"], ["SOP BUNTUT", "58.000"], ["ES TEH MANIS 2 x 8.000", "16.000"]], extra: [["SUBTOTAL", "144.000"], ["PAJAK 10%", "14.400"], ["SERVICE 5%", "5.500"], ["TOTAL", "163.900"], ["QRIS", "163.900"]] },
];

function html(c) {
  const rows = c.items.map(([n, p]) => `<div class="r"><span>${n}</span><span>${p}</span></div>`).join("");
  const extra = c.extra.map(([n, p]) => c.nextLine && n === "TOTAL" ? `<div class="r"><span>${n}</span></div><div class="r"><span></span><span>${p}</span></div>` : `<div class="r"><span>${n}</span><span>${p}</span></div>`).join("");
  return `<!doctype html><body style="margin:0;background:#9a9a94;display:flex;justify-content:center;padding:36px 0">
<style>.s{width:${c.font * 24}px;background:${c.faded ? "#e9e6da" : "#f4f1e8"};color:${c.faded ? "#6b6b66" : "#222"};font:${c.font}px/${Math.round(c.font * 1.35)}px 'Courier New',monospace;padding:16px 14px;transform:rotate(${c.rotate}deg);filter:blur(${c.blur}px) contrast(${c.faded ? 0.8 : 1});position:relative}
.r{display:flex;justify-content:space-between;gap:8px}.c{text-align:center}hr{border:0;border-top:1px dashed #777;margin:6px 0}
${c.shadow ? ".s:after{content:'';position:absolute;inset:0;background:linear-gradient(115deg,rgba(0,0,0,.38) 0%,rgba(0,0,0,0) 55%);pointer-events:none}" : ""}</style>
<div class="s"><div class="c"><b>${c.merchant}</b><br>JL. RAYA NO 12 JAKARTA<br>TELP 021-555-0100</div><hr>
<div class="r"><span>${c.date} 14:32</span><span>KASIR 03</span></div><hr>${rows}<hr>${extra}<hr><div class="c">TERIMA KASIH</div></div></body>`;
}

module.exports = { CASES, html };
