import { getLocale } from "@/i18n/server";
import { z } from "zod";
import { geminiText, rateLimited } from "@/lib/ai/gemini";
import { getUserGeminiKey } from "@/server/ai-key";
import { collectInsightInput } from "@/server/insights-data";
import { body, HttpError, route } from "@/server/http";

export const runtime = "nodejs";

const Ask = z.object({
  question: z.string().trim().min(2, "Tulis pertanyaan Anda.").max(500),
  tz: z.string().max(64).default("Asia/Jakarta"),
});

/**
 * Tanya asisten (opsional, memakai kunci Gemini milik pengguna sendiri). Hanya MEMBACA: yang dikirim ke AI adalah angka agregat bulan ini
 * (tanpa nama rekening, nama orang, atau keterangan transaksi), dan AI tidak punya akses untuk mengubah data.
 */
export const POST = route(async ({ req, user, q }) => {
  const key = await getUserGeminiKey(q);
  if (!key) throw new HttpError(501, "Asisten AI belum aktif. Tambahkan kunci Gemini Anda di Pengaturan > Asisten AI. Analisis otomatis tetap tersedia.");
  if (rateLimited(user.id, 10)) throw new HttpError(429, "Terlalu banyak pertanyaan. Coba lagi sebentar.");
  const { question, tz } = await body(req, Ask);
  const d = await collectInsightInput(q, tz);

  const context = {
    tanggal: d.today, hari_ke: d.daysElapsed, jumlah_hari_bulan_ini: d.daysInMonth,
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
  const lang = (await getLocale()) === "en" ? "English" : "Indonesia";
  const prompt = `Kamu asisten keuangan pribadi. Jawab dalam bahasa ${lang}. Jawab pertanyaan pengguna HANYA berdasarkan data JSON berikut.
Aturan: jangan mengarang angka; bila data tidak cukup, katakan terus terang; jawaban ringkas (maks. 6 kalimat), praktis, tanpa menghakimi; sebut angka dalam format Rupiah.
Kamu tidak dapat mengubah data apa pun; jika pengguna meminta mencatat/mengubah sesuatu, arahkan ke menu yang sesuai di aplikasi.
Data: ${JSON.stringify(context)}
Pertanyaan: """${question}"""`;

  try {
    return { answer: await geminiText(key, prompt) };
  } catch {
    throw new HttpError(502, "Asisten AI sedang tidak bisa dihubungi. Coba lagi nanti.");
  }
});
