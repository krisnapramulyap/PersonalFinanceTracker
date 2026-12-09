"use client";
import { useUserAiActive } from "@/lib/ai-key";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, Bot, CheckCircle2, Info, OctagonAlert, Send, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button, Card, Input, Skeleton } from "@/components/ui";
import { useT } from "@/i18n/provider";
import type { MsgKey } from "@/i18n/messages";
import { api } from "@/lib/api";
import { useDataChanged } from "@/lib/events";
import type { Insight, Tone } from "@/lib/insights";
import { deviceTimeZone } from "@/lib/periods";
import { cn, friendlyError } from "@/lib/utils";

const TONE: Record<Tone, { icon: typeof Info; box: string; icon_c: string }> = {
  bad: { icon: OctagonAlert, box: "border-red-200 bg-red-50/60 dark:border-red-900/60 dark:bg-red-950/20", icon_c: "text-red-600" },
  warn: { icon: AlertTriangle, box: "border-orange-200 bg-orange-50/60 dark:border-orange-900/60 dark:bg-orange-950/20", icon_c: "text-orange-600" },
  info: { icon: Info, box: "border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900", icon_c: "text-blue-600" },
  good: { icon: CheckCircle2, box: "border-income/30 bg-income-soft dark:border-income-dark/30 dark:bg-income-dark/10", icon_c: "text-income dark:text-income-dark" },
};
const SUGGESTIONS: MsgKey[] = ["ai.s1", "ai.s2", "ai.s3"];

export function AssistantView() {
  const t = useT();
  const [insights, setInsights] = useState<Insight[] | null>(null);
  const [serverAi, setAiEnabled] = useState(false);
  const userAi = useUserAiActive();
  const aiEnabled = serverAi || userAi;
  const [question, setQuestion] = useState("");
  const [chat, setChat] = useState<{ q: string; a: string; tools?: string[] }[]>([]);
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
      const r = await api<{ answer: string; tools?: string[] }>("/api/ai/ask", { body: { question: q, tz: deviceTimeZone() } });
      setChat((c) => [...c, { q, a: r.answer, tools: r.tools }]);
      setQuestion("");
    } catch (e) { toast.error(friendlyError(e)); }
    setAsking(false);
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex items-center gap-2">
        <Bot className="h-6 w-6 text-brand-600" />
        <h1 className="flex-1 text-xl font-bold">{t("ai.title")}</h1>
      </div>

      <section className="space-y-2">
        <h2 className="flex items-center gap-1.5 px-1 text-sm font-semibold text-slate-600 dark:text-slate-300"><Sparkles className="h-4 w-4" /> {t("ai.auto")}</h2>
        {insights === null ? <Skeleton className="h-48" /> : (
          <ul className="space-y-2">
            {insights.map((i) => {
              const tn = TONE[i.tone];
              const Icon = tn.icon;
              return (
                <li key={i.id} className={cn("flex gap-3 rounded-2xl border p-4", tn.box)}>
                  <Icon className={cn("mt-0.5 h-5 w-5 shrink-0", tn.icon_c)} aria-hidden />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold">{i.title}</p>
                    <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-300">{i.detail}</p>
                    {i.href && <Link href={i.href} className="mt-1.5 inline-block text-xs font-semibold text-brand-700 dark:text-brand-400">{t("ai.detail")}</Link>}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        <p className="px-1 text-xs text-slate-500">{t("ai.autoNote")}</p>
      </section>

      <section className="space-y-3">
        <h2 className="px-1 text-sm font-semibold text-slate-600 dark:text-slate-300">{t("ai.ask")}</h2>
        {!aiEnabled ? (
          <section className="border-b border-slate-200/70 pb-5 dark:border-slate-800"><p className="text-sm text-slate-600 dark:text-slate-300">{t("ai.off1")} <Link href="/pengaturan/ai" className="font-semibold text-brand-700 underline dark:text-brand-300" data-testid="ai-off-link">{t("ai.offLink")}</Link> {t("ai.off2")}</p></section>
        ) : (
          <>
            <div className="flex flex-wrap gap-2">
              {SUGGESTIONS.map((k) => <button key={k} onClick={() => ask(t(k))} disabled={asking} className="rounded-full border border-slate-200 px-3 py-1.5 text-xs hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:hover:bg-slate-800">{t(k)}</button>)}
            </div>
            {chat.map((c, idx) => (
              <div key={idx} className="space-y-2">
                <p className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-brand-700 px-3.5 py-2 text-sm text-white">{c.q}</p>
                <p className="w-fit max-w-[92%] whitespace-pre-wrap rounded-2xl rounded-bl-md border border-slate-200 bg-white px-3.5 py-2 text-sm dark:border-slate-800 dark:bg-slate-900">{c.a}</p>
                {c.tools && c.tools.length > 0 && <p className="px-1 text-xs text-slate-500" data-testid="ai-tools-used">{t("ai.toolsUsed", { list: c.tools.map((k) => t(`ai.tool.${k}` as MsgKey)).join(", ") })}</p>}
              </div>
            ))}
            <form onSubmit={(e) => { e.preventDefault(); ask(question); }} className="flex gap-2">
              <Input aria-label={t("ai.question")} placeholder={t("ai.placeholder")} maxLength={500} value={question} onChange={(e) => setQuestion(e.target.value)} />
              <Button type="submit" loading={asking} aria-label={t("ai.send")}><Send className="h-4 w-4" /></Button>
            </form>
            <p className="px-1 text-xs text-slate-500">{t("ai.privacy")}</p>
          </>
        )}
      </section>
    </div>
  );
}
