import { formatRupiah } from "@/lib/format";

/** Data agregat nyata dari database. Semua angka insight berasal dari sini — tidak ada angka karangan. */
export interface InsightInput {
  today: string;                // YYYY-MM-DD (zona waktu pengguna)
  daysElapsed: number;          // hari ke-berapa dalam bulan ini
  daysInMonth: number;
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

export function buildInsights(i: InsightInput): Insight[] {
  const out: Insight[] = [];
  const hasData = i.curIncome > 0 || i.curExpense > 0;

  if (!hasData) {
    out.push({ id: "no-data", tone: "info", title: "Belum ada transaksi bulan ini", detail: "Catat pemasukan dan pengeluaran Anda agar analisis dapat dibuat.", href: "/transaksi" });
  }

  // 1. Proyeksi pengeluaran vs bulan lalu
  if (i.curExpense > 0 && i.daysElapsed >= 3) {
    const projected = (i.curExpense / i.daysElapsed) * i.daysInMonth;
    if (i.prevExpense > 0) {
      const change = ((projected - i.prevExpense) / i.prevExpense) * 100;
      if (change >= 15) out.push({ id: "projection-up", tone: "warn", title: "Pengeluaran bulan ini diperkirakan naik", detail: `Dengan laju saat ini, pengeluaran bulan ini sekitar ${formatRupiah(Math.round(projected))} — ${pct(change)} lebih tinggi dari bulan lalu (${formatRupiah(i.prevExpense)}).`, href: "/laporan" });
      else if (change <= -10) out.push({ id: "projection-down", tone: "good", title: "Pengeluaran lebih hemat dari bulan lalu", detail: `Perkiraan ${formatRupiah(Math.round(projected))} bulan ini, ${pct(-change)} lebih rendah dari bulan lalu (${formatRupiah(i.prevExpense)}).` });
    } else {
      out.push({ id: "projection", tone: "info", title: "Perkiraan pengeluaran bulan ini", detail: `Dengan laju saat ini, pengeluaran bulan ini sekitar ${formatRupiah(Math.round(projected))}.` });
    }
  }

  // 2. Rasio tabungan (arus kas bersih)
  if (i.curIncome > 0) {
    const rate = ((i.curIncome - i.curExpense) / i.curIncome) * 100;
    if (rate < 0) out.push({ id: "overspend", tone: "bad", title: "Pengeluaran melebihi pemasukan", detail: `Bulan ini pengeluaran ${formatRupiah(i.curExpense)} sedangkan pemasukan ${formatRupiah(i.curIncome)} (defisit ${formatRupiah(i.curExpense - i.curIncome)}).`, href: "/laporan" });
    else if (rate < 10) out.push({ id: "low-savings", tone: "warn", title: "Sisa pemasukan tipis", detail: `Baru ${pct(rate)} dari pemasukan bulan ini yang tersisa. Target umum 20% atau lebih.` });
    else if (rate >= 20) out.push({ id: "good-savings", tone: "good", title: "Arus kas bulan ini sehat", detail: `${pct(rate)} dari pemasukan masih tersisa (${formatRupiah(i.curIncome - i.curExpense)}). Pertimbangkan mengalokasikannya ke target tabungan.`, href: "/tabungan" });
  }

  // 3. Kategori melonjak & dominan
  const spikes = i.categories
    .filter((c) => c.prev > 0 && c.cur >= c.prev * 1.5 && c.cur - c.prev >= 100_000)
    .sort((a, b) => (b.cur - b.prev) - (a.cur - a.prev)).slice(0, 2);
  for (const c of spikes) {
    out.push({ id: `spike-${c.name}`, tone: "warn", title: `${c.name} naik tajam`, detail: `${formatRupiah(c.cur)} bulan ini dibanding ${formatRupiah(c.prev)} bulan lalu (+${formatRupiah(c.cur - c.prev)}).`, href: "/transaksi" });
  }
  const top = [...i.categories].sort((a, b) => b.cur - a.cur)[0];
  if (top && i.curExpense > 0 && top.cur / i.curExpense >= 0.4 && !spikes.some((s) => s.name === top.name)) {
    out.push({ id: "top-category", tone: "info", title: `${top.name} adalah pengeluaran terbesar`, detail: `${pct((top.cur / i.curExpense) * 100)} dari total pengeluaran bulan ini (${formatRupiah(top.cur)}).` });
  }

  // 4. Anggaran
  for (const b of i.budgets) {
    if (b.amount <= 0) continue;
    const used = (b.spent / b.amount) * 100;
    if (used >= 100) out.push({ id: `budget-over-${b.name}`, tone: "bad", title: `Anggaran ${b.name} terlampaui`, detail: `Terpakai ${formatRupiah(b.spent)} dari ${formatRupiah(b.amount)} (lebih ${formatRupiah(b.spent - b.amount)}).`, href: "/anggaran" });
    else if (used >= 80) out.push({ id: `budget-near-${b.name}`, tone: "warn", title: `Anggaran ${b.name} hampir habis`, detail: `Terpakai ${pct(used)} (${formatRupiah(b.spent)} dari ${formatRupiah(b.amount)}). Sisa ${formatRupiah(b.amount - b.spent)}.`, href: "/anggaran" });
    else if (i.daysElapsed >= 7 && (b.spent / i.daysElapsed) * i.daysInMonth > b.amount * 1.05) {
      out.push({ id: `budget-pace-${b.name}`, tone: "warn", title: `${b.name} diperkirakan melebihi anggaran`, detail: `Dengan laju saat ini, pengeluaran ${b.name} akhir bulan sekitar ${formatRupiah(Math.round((b.spent / i.daysElapsed) * i.daysInMonth))} (anggaran ${formatRupiah(b.amount)}).`, href: "/anggaran" });
    }
  }

  // 5. Jatuh tempo
  const late = i.upcoming.filter((u) => daysBetween(i.today, u.date) < 0);
  const soon = i.upcoming.filter((u) => { const d = daysBetween(i.today, u.date); return d >= 0 && d <= 7; });
  const label = { bill: "Tagihan", subscription: "Langganan", debt: "Utang" } as const;
  if (late.length) out.push({ id: "late", tone: "bad", title: `${late.length} item sudah lewat jatuh tempo`, detail: late.slice(0, 4).map((u) => `${label[u.type]} ${u.name} (${formatRupiah(u.amount)})`).join(", ") + ".", href: late[0].type === "debt" ? "/utang-piutang" : "/tagihan" });
  if (soon.length) {
    const total = soon.reduce((s, u) => s + u.amount, 0);
    out.push({ id: "soon", tone: "warn", title: `${soon.length} pembayaran jatuh tempo dalam 7 hari`, detail: `Total ${formatRupiah(total)}: ` + soon.slice(0, 4).map((u) => u.name).join(", ") + ".", href: "/tagihan" });
  }

  // 6. Langganan
  if (i.curIncome > 0 && i.subscriptionsMonthly / i.curIncome >= 0.1) {
    out.push({ id: "subs-share", tone: "info", title: "Langganan cukup besar", detail: `Langganan aktif setara ${formatRupiah(Math.round(i.subscriptionsMonthly))} per bulan (${pct((i.subscriptionsMonthly / i.curIncome) * 100)} dari pemasukan bulan ini). Tinjau yang jarang dipakai.`, href: "/langganan" });
  }

  // 7. Dana darurat (saldo dibanding rata-rata pengeluaran bulanan)
  if (i.avgMonthlyExpense > 0) {
    const months = i.totalBalance / i.avgMonthlyExpense;
    if (months < 1) out.push({ id: "emergency-low", tone: "bad", title: "Saldo kurang dari 1 bulan pengeluaran", detail: `Saldo ${formatRupiah(i.totalBalance)} setara ${months.toFixed(1)} bulan dari rata-rata pengeluaran ${formatRupiah(Math.round(i.avgMonthlyExpense))}.` });
    else if (months < 3) out.push({ id: "emergency-mid", tone: "warn", title: "Dana cadangan masih tipis", detail: `Saldo setara ${months.toFixed(1)} bulan pengeluaran. Umumnya disarankan 3–6 bulan.`, href: "/tabungan" });
    else if (months >= 6) out.push({ id: "emergency-good", tone: "good", title: "Dana cadangan kuat", detail: `Saldo setara ${months.toFixed(1)} bulan pengeluaran.` });
  }

  // 8. Utang & piutang
  if (i.debtPayable > 0) out.push({ id: "debt-payable", tone: "info", title: "Ada utang belum lunas", detail: `Total sisa utang ${formatRupiah(i.debtPayable)}.`, href: "/utang-piutang" });
  if (i.debtReceivable > 0) out.push({ id: "debt-receivable", tone: "info", title: "Ada piutang belum diterima", detail: `Total piutang ${formatRupiah(i.debtReceivable)}. Pertimbangkan menagih yang sudah jatuh tempo.`, href: "/utang-piutang" });

  // 9. Pengeluaran terbesar
  if (i.largestExpense && i.largestExpense.amount > 0) {
    out.push({ id: "largest", tone: "info", title: "Pengeluaran tunggal terbesar bulan ini", detail: `${i.largestExpense.description || "Tanpa keterangan"}: ${formatRupiah(i.largestExpense.amount)} (${i.largestExpense.date}).` });
  }

  return out.sort((a, b) => ORDER[a.tone] - ORDER[b.tone]).slice(0, 14);
}
