import test from "node:test";
import assert from "node:assert/strict";
import { periodFor, remainingDays, dailyAllowance, rolloverCarry, addDays } from "./financial-period";

const pay = (d: number) => ({ mode: "payday" as const, paydayDay: d });

test("gajian 25: 25 Nov – 24 Des (contoh spesifikasi)", () => {
  for (const t of ["2025-11-25", "2025-12-01", "2025-12-24"]) {
    const p = periodFor(t, pay(25));
    assert.deepEqual([p.start, p.end, p.nextStart, p.days], ["2025-11-25", "2025-12-24", "2025-12-25", 30]);
  }
  assert.equal(periodFor("2025-12-25", pay(25)).start, "2025-12-25");
  assert.equal(periodFor("2025-11-24", pay(25)).start, "2025-10-25");
});

test("gajian melewati pergantian tahun", () => {
  const p = periodFor("2026-01-10", pay(25));
  assert.deepEqual([p.start, p.end], ["2025-12-25", "2026-01-24"]);
});

test("gajian 31 dijepit ke hari terakhir bulan pendek (Feb biasa & kabisat, April)", () => {
  assert.deepEqual([periodFor("2026-02-28", pay(31)).start, periodFor("2026-02-28", pay(31)).end], ["2026-02-28", "2026-03-30"]);
  assert.equal(periodFor("2024-02-29", pay(31)).start, "2024-02-29");
  assert.equal(periodFor("2024-02-28", pay(31)).start, "2024-01-31");
  assert.equal(periodFor("2026-04-30", pay(31)).start, "2026-04-30");
  // tidak ada celah/tumpang tindih: awal berikutnya = hari sesudah akhir
  for (let i = 0, d = "2024-01-01"; i < 800; i++, d = addDays(d, 1)) {
    const p = periodFor(d, pay(31));
    assert.ok(d >= p.start && d <= p.end);
    assert.equal(periodFor(p.nextStart, pay(31)).start, p.nextStart);
  }
});

test("bulan kalender, termasuk Februari kabisat dan Desember", () => {
  assert.equal(periodFor("2024-02-10", { mode: "month" }).days, 29);
  assert.equal(periodFor("2025-02-10", { mode: "month" }).days, 28);
  const p = periodFor("2025-12-31", { mode: "month" });
  assert.deepEqual([p.start, p.end, p.nextStart], ["2025-12-01", "2025-12-31", "2026-01-01"]);
});

test("mingguan Senin–Minggu dan kustom berulang", () => {
  const w = periodFor("2025-12-07", { mode: "week" }); // Minggu
  assert.deepEqual([w.start, w.end], ["2025-12-01", "2025-12-07"]);
  assert.equal(periodFor("2025-12-08", { mode: "week" }).start, "2025-12-08");
  const c = { mode: "custom" as const, customStart: "2025-01-01", customDays: 14 };
  assert.deepEqual([periodFor("2025-01-14", c).start, periodFor("2025-01-15", c).start], ["2025-01-01", "2025-01-15"]);
  assert.equal(periodFor("2024-12-31", c).start, "2024-12-18"); // sebelum tanggal mulai juga konsisten
});

test("masukan tidak valid ditolak", () => {
  assert.throws(() => periodFor("2025-02-30", { mode: "month" }));
  assert.throws(() => periodFor("2025-01-01", pay(0)));
  assert.throws(() => periodFor("2025-01-01", { mode: "custom" }));
});

test("sisa hari inklusif dan jatah harian (tak pernah negatif, bulat ke bawah)", () => {
  const p = periodFor("2025-12-20", pay(25)); // 25 Nov – 24 Des
  assert.equal(remainingDays("2025-12-24", p), 1);
  assert.equal(remainingDays("2025-12-20", p), 5);
  assert.equal(remainingDays("2025-12-25", p), 0);
  assert.deepEqual(dailyAllowance(1_000_000, 500_000, "2025-12-20", p), { perDay: 100_000, remaining: 500_000, days: 5 });
  assert.equal(dailyAllowance(100, 0, "2025-12-20", { ...p }).perDay, 20);
  assert.equal(dailyAllowance(1000, 0, "2025-12-22", p).perDay, 333.33); // 1000/3 dibulatkan ke bawah
  assert.equal(dailyAllowance(1_000_000, 1_200_000, "2025-12-20", p).perDay, 0); // melebihi anggaran
  assert.equal(dailyAllowance(1_000_000, 0, "2026-01-05", p).days, 0); // di luar periode
});

test("rollover hanya membawa sisa positif dan hanya bila aktif", () => {
  assert.equal(rolloverCarry(1_000_000, 700_000, true), 300_000);
  assert.equal(rolloverCarry(1_000_000, 1_300_000, true), 0);
  assert.equal(rolloverCarry(1_000_000, 700_000, false), 0);
});

import { periodForLabel, prevLabel } from "./financial-period";
test("periodForLabel: label bulan → periode gajian/kalender; prevLabel lintas tahun", () => {
  const p = periodForLabel("2025-11", { mode: "payday", paydayDay: 25 });
  assert.deepEqual([p.start, p.end, p.nextStart], ["2025-11-25", "2025-12-24", "2025-12-25"]);
  assert.deepEqual([periodForLabel("2026-02", { mode: "month" }).start, periodForLabel("2026-02", { mode: "month" }).end], ["2026-02-01", "2026-02-28"]);
  assert.equal(periodForLabel("2026-02", { mode: "payday", paydayDay: 31 }).start, "2026-02-28");
  assert.equal(prevLabel("2026-01"), "2025-12");
  assert.throws(() => periodForLabel("2026-13", { mode: "month" }));
});
