import type { Locale } from "@/i18n/config";
import { makeT } from "@/i18n/translate";
import { formatRupiah } from "@/lib/format";

/** Data agregat nyata dari database. Semua angka insight berasal dari sini — tidak ada angka karangan. */
export interface InsightInput {
  today: string;                // YYYY-MM-DD (zona waktu pengguna)
  daysElapsed: number;          // hari ke-berapa dalam bulan ini
  daysInMonth: number;          // panjang periode keuangan berjalan (hari); nama lama dipertahankan
  period?: { mode: "month" | "payday"; start: string; end: string };
  curIncome: number;
  curExpense: number;
  prevIncome: number;
  prevExpense: number;
  avgMonthlyExpense: number;    // rata-rata pengeluaran bulan penuh sebelumnya (0 bila belum ada)
  categories: { name: string; cur: number; prev: number }[];
  budgets: { name: string; amount: number; spent: number }[];
  totalBalance: number;
  savingsTotal: number;
  subscriptionsMonthly: number;
  debtPayable: number;
  debtReceivable: number;
  upcoming: { type: "bill" | "subscription" | "debt"; name: string; date: string; amount: number }[];
  largestExpense: { description: string; amount: number; date: string } | null;
}

export type Tone = "bad" | "warn" | "info" | "good";
export interface Insight { id: string; tone: Tone; title: string; detail: string; href?: string }

const ORDER: Record<Tone, number> = { bad: 0, warn: 1, info: 2, good: 3 };
const pct = (n: number) => `${Math.round(n)}%`;

function daysBetween(a: string, b: string) {
  const [y1, m1, d1] = a.split("-").map(Number);
  const [y2, m2, d2] = b.split("-").map(Number);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000);
}

export function buildInsights(i: InsightInput, locale: Locale = "id"): Insight[] {
  const t = makeT(locale);
  const R = (n: number) => formatRupiah(n, locale);
  const out: Insight[] = [];
  const hasData = i.curIncome > 0 || i.curExpense > 0;

  if (!hasData) {
    out.push({ id: "no-data", tone: "info", title: t("in.noData.t"), detail: t("in.noData.d"), href: "/transaksi" });
  }

  // 1. Proyeksi pengeluaran vs bulan lalu
  if (i.curExpense > 0 && i.daysElapsed >= 3) {
    const projected = (i.curExpense / i.daysElapsed) * i.daysInMonth;
    if (i.prevExpense > 0) {
      const change = ((projected - i.prevExpense) / i.prevExpense) * 100;
      if (change >= 15) out.push({ id: "projection-up", tone: "warn", title: t("in.projUp.t"), detail: t("in.projUp.d", { proj: R(Math.round(projected)), pct: pct(change), prev: R(i.prevExpense) }), href: "/laporan" });
      else if (change <= -10) out.push({ id: "projection-down", tone: "good", title: t("in.projDown.t"), detail: t("in.projDown.d", { proj: R(Math.round(projected)), pct: pct(-change), prev: R(i.prevExpense) }) });
    } else {
      out.push({ id: "projection", tone: "info", title: t("in.proj.t"), detail: t("in.proj.d", { proj: R(Math.round(projected)) }) });
    }
  }

  // 2. Rasio tabungan (arus kas bersih)
  if (i.curIncome > 0) {
    const rate = ((i.curIncome - i.curExpense) / i.curIncome) * 100;
    if (rate < 0) out.push({ id: "overspend", tone: "bad", title: t("in.overspend.t"), detail: t("in.overspend.d", { exp: R(i.curExpense), inc: R(i.curIncome), gap: R(i.curExpense - i.curIncome) }), href: "/laporan" });
    else if (rate < 10) out.push({ id: "low-savings", tone: "warn", title: t("in.lowSave.t"), detail: t("in.lowSave.d", { pct: pct(rate) }) });
    else if (rate >= 20) out.push({ id: "good-savings", tone: "good", title: t("in.goodSave.t"), detail: t("in.goodSave.d", { pct: pct(rate), left: R(i.curIncome - i.curExpense) }), href: "/tabungan" });
  }

  // 3. Kategori melonjak & dominan
  const spikes = i.categories
    .filter((c) => c.prev > 0 && c.cur >= c.prev * 1.5 && c.cur - c.prev >= 100_000)
    .sort((a, b) => (b.cur - b.prev) - (a.cur - a.prev)).slice(0, 2);
  for (const c of spikes) {
    out.push({ id: `spike-${c.name}`, tone: "warn", title: t("in.spike.t", { name: c.name }), detail: t("in.spike.d", { cur: R(c.cur), prev: R(c.prev), diff: R(c.cur - c.prev) }), href: "/transaksi" });
  }
  const top = [...i.categories].sort((a, b) => b.cur - a.cur)[0];
  if (top && i.curExpense > 0 && top.cur / i.curExpense >= 0.4 && !spikes.some((s) => s.name === top.name)) {
    out.push({ id: "top-category", tone: "info", title: t("in.top.t", { name: top.name }), detail: t("in.top.d", { pct: pct((top.cur / i.curExpense) * 100), amt: R(top.cur) }) });
  }

  // 4. Anggaran
  for (const b of i.budgets) {
    if (b.amount <= 0) continue;
    const used = (b.spent / b.amount) * 100;
    if (used >= 100) out.push({ id: `budget-over-${b.name}`, tone: "bad", title: t("in.budOver.t", { name: b.name }), detail: t("in.budOver.d", { spent: R(b.spent), amt: R(b.amount), over: R(b.spent - b.amount) }), href: "/anggaran" });
    else if (used >= 80) out.push({ id: `budget-near-${b.name}`, tone: "warn", title: t("in.budNear.t", { name: b.name }), detail: t("in.budNear.d", { pct: pct(used), spent: R(b.spent), amt: R(b.amount), left: R(b.amount - b.spent) }), href: "/anggaran" });
    else if (i.daysElapsed >= 7 && (b.spent / i.daysElapsed) * i.daysInMonth > b.amount * 1.05) {
      out.push({ id: `budget-pace-${b.name}`, tone: "warn", title: t("in.budPace.t", { name: b.name }), detail: t("in.budPace.d", { name: b.name, proj: R(Math.round((b.spent / i.daysElapsed) * i.daysInMonth)), amt: R(b.amount) }), href: "/anggaran" });
    }
  }

  // 5. Jatuh tempo
  const late = i.upcoming.filter((u) => daysBetween(i.today, u.date) < 0);
  const soon = i.upcoming.filter((u) => { const d = daysBetween(i.today, u.date); return d >= 0 && d <= 7; });
  const label = { bill: "in.kind.bill", subscription: "in.kind.subscription", debt: "in.kind.debt" } as const;
  if (late.length) out.push({ id: "late", tone: "bad", title: t("in.late.t", { n: late.length }), detail: late.slice(0, 4).map((u) => `${t(label[u.type])} ${u.name} (${R(u.amount)})`).join(", ") + ".", href: late[0].type === "debt" ? "/utang-piutang" : "/tagihan" });
  if (soon.length) {
    const total = soon.reduce((s, u) => s + u.amount, 0);
    out.push({ id: "soon", tone: "warn", title: t("in.soon.t", { n: soon.length }), detail: t("in.soon.d", { total: R(total), list: soon.slice(0, 4).map((u) => u.name).join(", ") }), href: "/tagihan" });
  }

  // 6. Langganan
  if (i.curIncome > 0 && i.subscriptionsMonthly / i.curIncome >= 0.1) {
    out.push({ id: "subs-share", tone: "info", title: t("in.subs.t"), detail: t("in.subs.d", { amt: R(Math.round(i.subscriptionsMonthly)), pct: pct((i.subscriptionsMonthly / i.curIncome) * 100) }), href: "/langganan" });
  }

  // 7. Dana darurat (saldo dibanding rata-rata pengeluaran bulanan)
  if (i.avgMonthlyExpense > 0) {
    const months = i.totalBalance / i.avgMonthlyExpense;
    if (months < 1) out.push({ id: "emergency-low", tone: "bad", title: t("in.emLow.t"), detail: t("in.emLow.d", { bal: R(i.totalBalance), months: months.toFixed(1), avg: R(Math.round(i.avgMonthlyExpense)) }) });
    else if (months < 3) out.push({ id: "emergency-mid", tone: "warn", title: t("in.emMid.t"), detail: t("in.emMid.d", { months: months.toFixed(1) }), href: "/tabungan" });
    else if (months >= 6) out.push({ id: "emergency-good", tone: "good", title: t("in.emGood.t"), detail: t("in.emGood.d", { months: months.toFixed(1) }) });
  }

  // 8. Utang & piutang
  if (i.debtPayable > 0) out.push({ id: "debt-payable", tone: "info", title: t("in.debtPay.t"), detail: t("in.debtPay.d", { amt: R(i.debtPayable) }), href: "/utang-piutang" });
  if (i.debtReceivable > 0) out.push({ id: "debt-receivable", tone: "info", title: t("in.debtRec.t"), detail: t("in.debtRec.d", { amt: R(i.debtReceivable) }), href: "/utang-piutang" });

  // 9. Pengeluaran terbesar
  if (i.largestExpense && i.largestExpense.amount > 0) {
    out.push({ id: "largest", tone: "info", title: t("in.largest.t"), detail: `${i.largestExpense.description || t("in.noDesc")}: ${R(i.largestExpense.amount)} (${i.largestExpense.date}).` });
  }

  return out.sort((a, b) => ORDER[a.tone] - ORDER[b.tone]).slice(0, 14);
}
