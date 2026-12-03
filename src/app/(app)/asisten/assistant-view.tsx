"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, Bot, CheckCircle2, Info, OctagonAlert, Send, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button, Card, Input, Skeleton } from "@/components/ui";
import { api } from "@/lib/api";
import { useDataChanged } from "@/lib/events";
import type { Insight, Tone } from "@/lib/insights";
import { deviceTimeZone } from "@/lib/periods";
import { cn, friendlyError } from "@/lib/utils";

const TONE: Record<Tone, { icon: typeof Info; box: string; icon_c: string }> = {
  bad: { icon: OctagonAlert, box: "border-red-200 bg-red-50/60 dark:border-red-900/60 dark:bg-red-950/20", icon_c: "text-red-600" },
  warn: { icon: AlertTriangle, box: "border-orange-200 bg-orange-50/60 dark:border-orange-900/60 dark:bg-orange-950/20", icon_c: "text-orange-600" },
  info: { icon: Info, box: "border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900", icon_c: "text-blue-600" },
  good: { icon: CheckCircle2, box: "border-emerald-200 bg-emerald-50/60 dark:border-emerald-900/60 dark:bg-emerald-950/20", icon_c: "text-emerald-600" },
};
const SUGGESTIONS = ["Bagaimana kondisi keuangan saya bulan ini?", "Di kategori mana saya paling boros?", "Apa yang bisa dihemat bulan ini?"];

export function AssistantView() {
  const [insights, setInsights] = useState<Insight[] | null>(null);
  const [aiEnabled, setAiEnabled] = useState(false);
  const [question, setQuestion] = useState("");
  const [chat, setChat] = useState<{ q: string; a: string }[]>([]);
  const [asking, setAsking] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await api<{ insights: Insight[]; ai_enabled: boolean }>("/api/insights", { query: { tz: deviceTimeZone() } });
      setInsights(r.insights); setAiEnabled(r.ai_enabled);
    } catch (e) { toast.error(friendlyError(e)); }
  }, []);
  useEffect(() => { load(); }, [load]);
  useDataChanged(load);

  async function ask(text: string) {
    const q = text.trim();
    if (q.length < 2 || asking) return;
    setAsking(true);
    try {
      const r = await api<{ answer: string }>("/api/ai/ask", { body: { question: q, tz: deviceTimeZone() } });
      setChat((c) => [...c, { q, a: r.answer }]);
      setQuestion("");
    } catch (e) { toast.error(friendlyError(e)); }
    setAsking(false);
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex items-center gap-2">
        <Bot className="h-6 w-6 text-brand-600" />
        <h1 className="flex-1 text-xl font-bold">AI Assistant</h1>
      </div>

      <section className="space-y-2">
        <h2 className="flex items-center gap-1.5 px-1 text-sm font-semibold text-slate-600 dark:text-slate-300"><Sparkles className="h-4 w-4" /> Analisis otomatis bulan ini</h2>
        {insights === null ? <Skeleton className="h-48" /> : (
          <ul className="space-y-2">
            {insights.map((i) => {
              const t = TONE[i.tone];
              const Icon = t.icon;
              return (
                <li key={i.id} className={cn("flex gap-3 rounded-2xl border p-4", t.box)}>
                  <Icon className={cn("mt-0.5 h-5 w-5 shrink-0", t.icon_c)} aria-hidden />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold">{i.title}</p>
                    <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-300">{i.detail}</p>
                    {i.href && <Link href={i.href} className="mt-1.5 inline-block text-xs font-semibold text-brand-700 dark:text-brand-400">Lihat detail →</Link>}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        <p className="px-1 text-xs text-slate-500">Dihitung langsung dari data Anda dengan aturan tetap — bukan tebakan AI. Angka dan saran bersifat umum, bukan nasihat keuangan profesional.</p>
      </section>

      <section className="space-y-3">
        <h2 className="px-1 text-sm font-semibold text-slate-600 dark:text-slate-300">Tanya asisten</h2>
        {!aiEnabled ? (
          <Card><p className="text-sm text-slate-600 dark:text-slate-300">Tanya-jawab bebas belum aktif. Pemilik aplikasi perlu mengisi <code className="rounded bg-slate-100 px-1 dark:bg-slate-800">GEMINI_API_KEY</code> di pengaturan server. Analisis otomatis di atas tetap berfungsi tanpa AI.</p></Card>
        ) : (
          <>
            <div className="flex flex-wrap gap-2">
              {SUGGESTIONS.map((s) => <button key={s} onClick={() => ask(s)} disabled={asking} className="rounded-full border border-slate-200 px-3 py-1.5 text-xs hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:hover:bg-slate-800">{s}</button>)}
            </div>
            {chat.map((c, idx) => (
              <div key={idx} className="space-y-2">
                <p className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-brand-600 px-3.5 py-2 text-sm text-white">{c.q}</p>
                <p className="w-fit max-w-[92%] whitespace-pre-wrap rounded-2xl rounded-bl-md border border-slate-200 bg-white px-3.5 py-2 text-sm dark:border-slate-800 dark:bg-slate-900">{c.a}</p>
              </div>
            ))}
            <form onSubmit={(e) => { e.preventDefault(); ask(question); }} className="flex gap-2">
              <Input aria-label="Pertanyaan" placeholder="mis. Kenapa pengeluaran saya naik?" maxLength={500} value={question} onChange={(e) => setQuestion(e.target.value)} />
              <Button type="submit" loading={asking} aria-label="Kirim"><Send className="h-4 w-4" /></Button>
            </form>
            <p className="px-1 text-xs text-slate-500">Yang dikirim ke AI hanya angka ringkasan bulan ini (tanpa nama rekening, nama orang, atau keterangan transaksi). Asisten hanya membaca — tidak bisa mengubah data.</p>
          </>
        )}
      </section>
    </div>
  );
}
