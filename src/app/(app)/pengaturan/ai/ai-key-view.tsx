"use client";
import Link from "next/link";
import { useState } from "react";
import { ArrowLeft, Bot, ExternalLink, KeyRound, ShieldCheck, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button, Card, CardTitle, Input } from "@/components/ui";
import { useT } from "@/i18n/provider";
import { api } from "@/lib/api";
import { emitAiKeyChanged, useAiStatus } from "@/lib/ai-status";
import { friendlyError } from "@/lib/utils";

export function AiKeyView() {
  const t = useT();
  const { status, reload } = useAiStatus();
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true);
    try {
      await api("/api/ai/key", { method: "PUT", body: { key: key.trim() } });
      setKey(""); reload(); emitAiKeyChanged();
      toast.success(t("aik.saved"));
    } catch (e) { toast.error(friendlyError(e)); }
    setBusy(false);
  }
  async function remove() {
    setBusy(true);
    try { await api("/api/ai/key", { method: "DELETE" }); reload(); emitAiKeyChanged(); toast.success(t("aik.removed")); }
    catch (e) { toast.error(friendlyError(e)); }
    setBusy(false);
  }

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex items-center gap-2">
        <Link href="/pengaturan" aria-label={t("common.back")} className="rounded-full p-2 hover:bg-slate-100 dark:hover:bg-slate-800"><ArrowLeft className="h-5 w-5" /></Link>
        <Bot className="h-6 w-6 text-brand-600" />
        <h1 className="text-xl font-bold">{t("aik.title")}</h1>
      </div>

      <Card>
        <p className="text-sm text-slate-600 dark:text-slate-300">{t("aik.intro")}</p>
        <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-sm">
          <li>{t("aik.step1")} <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-brand-700 dark:text-brand-400">aistudio.google.com/apikey <ExternalLink className="h-3.5 w-3.5" /></a></li>
          <li>{t("aik.step2")}</li>
          <li>{t("aik.step3")}</li>
        </ol>
      </Card>

      <Card>
        <CardTitle>{t("aik.keyTitle")}</CardTitle>
        {status?.configured ? (
          <div className="mt-2 flex flex-wrap items-center gap-3" data-testid="ai-key-active">
            <p className="flex flex-1 items-center gap-2 text-sm"><ShieldCheck className="h-5 w-5 text-emerald-600" /> {t("aik.active", { hint: status.hint ?? "" })}</p>
            <Button variant="danger" onClick={remove} loading={busy}><Trash2 className="h-4 w-4" /> {t("aik.remove")}</Button>
          </div>
        ) : (
          <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); void save(); }}>
            <Input type="password" autoComplete="off" spellCheck={false} aria-label={t("aik.keyAria")} placeholder="AIza…" value={key} onChange={(e) => setKey(e.target.value)} />
            <Button type="submit" loading={busy} disabled={key.trim().length < 20}><KeyRound className="h-4 w-4" /> {t("common.save")}</Button>
          </form>
        )}
        <p className="mt-3 text-xs text-slate-500">{t("aik.privacy")}</p>
      </Card>
    </div>
  );
}
