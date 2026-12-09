import { getLocale } from "@/i18n/server";
import { z } from "zod";
import { aiConfigFor } from "@/server/ai-vault";
import { aiEnabled, geminiJson, geminiText, rateLimited } from "@/lib/ai/gemini";
import { aiErrorMessage, GeminiError } from "@/lib/ai/models";
import { normalizePlan, PLAN_SCHEMA } from "@/lib/ai-tools";
import { runAiTool } from "@/server/ai-tools";
import { collectInsightInput } from "@/server/insights-data";
import { body, HttpError, route } from "@/server/http";

export const runtime = "nodejs";

const Ask = z.object({
  question: z.string().trim().min(2, "Tulis pertanyaan Anda.").max(500),
  tz: z.string().max(64).default("Asia/Jakarta"),
});

/**
 * Tanya asisten (opsional, butuh kunci Gemini milik pengguna). Hanya MEMBACA: yang dikirim ke AI adalah angka agregat bulan ini
 * (tanpa nama rekening, nama orang, atau keterangan transaksi), dan AI tidak punya akses untuk mengubah data.
 */
export const POST = route(async ({ req, user, q }) => {
  const cfg = await aiConfigFor(req, user.id);
  if (!aiEnabled(cfg)) throw new HttpError(501, "Asisten AI belum aktif. Masukkan kunci Gemini Anda di Pengaturan → AI. Analisis otomatis tetap tersedia.");
  if (rateLimited(user.id, 10)) throw new HttpError(429, "Terlalu banyak pertanyaan. Coba lagi sebentar.");
  const { question, tz } = await body(req, Ask);
  const d = await collectInsightInput(q, tz);

  const context = {
    tanggal: d.today, hari_ke: d.daysElapsed, jumlah_hari_bulan_ini: d.daysInMonth,
    periode_keuangan: d.period ? { mode: d.period.mode === "payday" ? "gajian" : "bulan kalender", mulai: d.period.start, selesai: d.period.end, catatan: "'bulan ini' berarti periode ini, 'bulan lalu' berarti periode sebelumnya" } : undefined,
    bulan_ini: { pemasukan: d.curIncome, pengeluaran: d.curExpense },
    bulan_lalu: { pemasukan: d.prevIncome, pengeluaran: d.prevExpense },
    rata_rata_pengeluaran_bulanan: Math.round(d.avgMonthlyExpense),
    kategori_pengeluaran: d.categories.map((c) => ({ kategori: c.name, bulan_ini: c.cur, bulan_lalu: c.prev })),
    anggaran: d.budgets.map((b) => ({ kategori: b.name, anggaran: b.amount, terpakai: b.spent })),
    total_saldo: d.totalBalance, dana_di_target_tabungan: d.savingsTotal,
    langganan_per_bulan: Math.round(d.subscriptionsMonthly),
    sisa_utang: d.debtPayable, sisa_piutang: d.debtReceivable,
    jatuh_tempo_7_hari: d.upcoming.map((u) => ({ jenis: u.type, tanggal: u.date, nominal: u.amount })),
  };
  // Langkah 1: model memilih alat baca-saja dari daftar putih (maks. 3). Gagal merencanakan → tetap jawab dari ringkasan bulan ini.
  let tools: { alat: string; parameter: unknown; hasil: unknown }[] = [];
  try {
    const plan = normalizePlan(await geminiJson<unknown>([{ text:
      `Hari ini ${d.today}.${d.period?.mode === "payday" ? ` Periode keuangan pengguna berdasarkan gajian: ${d.period.start} s.d. ${d.period.end} (untuk "bulan ini" pakai rentang ini).` : ""} Pilih alat (maks. 3) untuk menjawab pertanyaan keuangan pengguna; kosongkan bila ringkasan bulan ini sudah cukup.
Alat: category_totals(kind, from, to) total per kategori; cashflow_by_month(months) pemasukan/pengeluaran per bulan; top_merchants(from, to, limit) toko terbesar; balances_summary() saldo per jenis rekening.
Tanggal format YYYY-MM-DD. Pertanyaan: """${question}"""` }], PLAN_SCHEMA, cfg), d.today);
    tools = await Promise.all(plan.map(async (c) => ({ alat: c.tool, parameter: { jenis: c.kind, dari: c.from, sampai: c.to, bulan: c.months }, hasil: await runAiTool(q, c, tz) })));
  } catch { tools = []; }
  const lang = (await getLocale()) === "en" ? "English" : "Indonesia";
  const prompt = `Kamu asisten keuangan pribadi. Jawab dalam bahasa ${lang}. Jawab pertanyaan pengguna HANYA berdasarkan data JSON berikut.
Aturan: jangan mengarang angka; bila data tidak cukup, katakan terus terang; jawaban ringkas (maks. 6 kalimat), praktis, tanpa menghakimi; sebut angka dalam format Rupiah.
Kamu tidak dapat mengubah data apa pun; jika pengguna meminta mencatat/mengubah sesuatu, arahkan ke menu yang sesuai di aplikasi.
Data: ${JSON.stringify(context)}
Hasil alat tambahan (angka nyata dari database; gunakan bila relevan): ${JSON.stringify(tools)}
Pertanyaan: """${question}"""`;

  try {
    return { answer: await geminiText(prompt, cfg), tools: tools.map((t) => t.alat) };
  } catch (e) {
    throw new HttpError(502, aiErrorMessage(e instanceof GeminiError ? e.status : 0));
  }
});
