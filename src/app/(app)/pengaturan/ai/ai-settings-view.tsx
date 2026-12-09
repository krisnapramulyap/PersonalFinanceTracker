"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft, Eye, EyeOff, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button, Field, Input, Select } from "@/components/ui";
import { useT } from "@/i18n/provider";
import type { MsgKey } from "@/i18n/messages";
import { api } from "@/lib/api";
import { aiDisabledByUser, clearAiKey, getAiKey, getAiModel, maskKey, saveAiKey, setAiDisabled, setAiModel } from "@/lib/ai-key";

type Status = "none" | "ok" | "invalid_key" | "rate_limited" | "quota_exceeded" | "model_unavailable" | "failed" | "checking";
const STATUS_LABEL: Record<Status, MsgKey> = {
  none: "aiset.st.none", ok: "aiset.st.ok", invalid_key: "aiset.st.invalid", rate_limited: "aiset.st.rate", quota_exceeded: "aiset.st.quota",
  model_unavailable: "aiset.st.model", failed: "aiset.st.failed", checking: "aiset.st.checking",
};
const DEFAULT_MODEL = "gemini-2.5-flash";

export function AiSettingsView() {
  const t = useT();
  const [saved, setSaved] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [show, setShow] = useState(false);
  const [model, setModel] = useState(DEFAULT_MODEL);
  const [models, setModels] = useState<string[]>([]);
  const [off, setOff] = useState(false);
  const [status, setStatus] = useState<Status>("none");
  const [vault, setVault] = useState<{ available: boolean; stored: boolean; hint: string | null }>({ available: false, stored: false, hint: null });
  const [remember, setRemember] = useState(false);

  useEffect(() => {
    setSaved(getAiKey()); setModel(getAiModel() || DEFAULT_MODEL); setOff(aiDisabledByUser());
    api<{ available: boolean; stored: boolean; hint: string | null; model: string | null }>("/api/ai/key").then((v) => {
      setVault(v); setRemember(v.available); if (v.stored && v.model && !getAiModel()) setModel(v.model);
    }).catch(() => {});
  }, []);

  async function check(key: string, mdl: string) {
    setStatus("checking");
    try {
      const res = await fetch("/api/ai/test", { method: "POST", headers: { "x-ai-key": key, "x-ai-model": mdl }, credentials: "same-origin" });
      const out = (await res.json().catch(() => ({}))) as { status?: Status; models?: string[]; selected?: string | null };
      const st = (out.status ?? "failed") as Status;
      setStatus(st);
      if (out.models?.length) setModels(out.models);
      return st;
    } catch { setStatus("failed"); return "failed" as Status; }
  }

  async function saveAndTest() {
    const key = input.trim();
    if (!key) return;
    const st = await check(key, model);
    if (st === "invalid_key") return toast.error(t("aiset.st.invalid"));
    saveAiKey(key, model); // disimpan di sesi tab ini saja
    if (remember && vault.available) {
      try { const v = await api<{ available: boolean; stored: boolean; hint: string | null }>("/api/ai/key", { method: "PUT", body: { key, model } }); setVault(v); toast.success(t("aiset.serverSaved")); }
      catch { toast.error(t("aiset.serverFailed")); }
    }
    setSaved(key); setInput(""); setShow(false); setOff(false); setAiDisabled(false);
    toast.success(t("aiset.saved"));
  }
  /** Kunci yang hanya ada di tab ini → simpan terenkripsi di server agar tidak hilang saat PWA ditutup. */
  async function saveToServer() {
    const key = getAiKey();
    if (!key) return;
    try { const v = await api<{ available: boolean; stored: boolean; hint: string | null }>("/api/ai/key", { method: "PUT", body: { key, model } }); setVault(v); toast.success(t("aiset.serverSaved")); }
    catch { toast.error(t("aiset.serverFailed")); }
  }
  async function retest() { const k = getAiKey(); if (k) await check(k, model); }
  function remove() { if (vault.stored) api("/api/ai/key", { method: "DELETE" }).then(() => setVault((v) => ({ ...v, stored: false, hint: null }))).catch(() => {}); clearAiKey(); setSaved(null); setInput(""); setModels([]); setStatus("none"); setOff(false); toast.success(t("aiset.removed")); }
  function toggle() { const next = !off; setAiDisabled(next); setOff(next); }
  function pickModel(m: string) { setModel(m); setAiModel(m); }

  const active = !!saved && !off;
  return (
    <div className="mx-auto max-w-xl space-y-6">
      <div className="flex items-center gap-2">
        <Link href="/pengaturan" className="rounded-full p-2 hover:bg-slate-100 dark:hover:bg-slate-800" aria-label={t("common.back")}><ArrowLeft className="h-5 w-5" /></Link>
        <h1 className="text-xl font-bold">{t("aiset.title")}</h1>
      </div>

      <section data-testid="ai-status" className="border-b border-slate-200/70 pb-5 dark:border-slate-800">
        <p className="text-sm text-slate-500">{t("aiset.statusLabel")}</p>
        <p className="mt-1 text-base font-semibold" aria-live="polite">{saved ? (active ? t("aiset.active") : t("aiset.off")) : vault.stored ? t("aiset.storedOnServer") : t("aiset.notConfigured")}</p>
        {saved && <p className="mt-1 text-xs text-slate-500">{t("aiset.key")}: <span className="tabular" data-testid="ai-masked">{maskKey(saved)}</span> · {t(STATUS_LABEL[status])}</p>}
        <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">{t("aiset.optional")}</p>
      </section>

      <section className="space-y-3 border-b border-slate-200/70 pb-5 dark:border-slate-800">
        <h2 className="text-sm font-semibold">{saved ? t("aiset.update") : t("aiset.add")}</h2>
        <Field label={t("aiset.keyLabel")} htmlFor="ai-key" hint={t("aiset.keyHint")}>
          <div className="relative">
            <Input id="ai-key" data-testid="ai-key-input" type={show ? "text" : "password"} autoComplete="off" spellCheck={false} value={input} onChange={(e) => setInput(e.target.value)} className="pr-11" placeholder="AQ.… / AIza…" />
            <button type="button" onClick={() => setShow((v) => !v)} aria-label={show ? t("aiset.hide") : t("aiset.show")} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-2 text-slate-500"><span className="sr-only">{show ? t("aiset.hide") : t("aiset.show")}</span>{show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button>
          </div>
        </Field>
        <Field label={t("aiset.model")} htmlFor="ai-model" hint={t("aiset.modelHint")}>
          <Select id="ai-model" value={model} onChange={(e) => pickModel(e.target.value)}>
            {[...new Set([model, DEFAULT_MODEL, ...models])].map((m) => <option key={m} value={m}>{m}</option>)}
          </Select>
        </Field>
        {vault.available ? (
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" data-testid="ai-remember" className="mt-1" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
            <span>{t("aiset.remember")}<span className="block text-xs text-slate-500">{t("aiset.rememberHint")}</span></span>
          </label>
        ) : <p className="text-xs text-slate-500">{t("aiset.serverOff")}</p>}
        {vault.stored && <p data-testid="ai-server-stored" className="text-xs text-slate-500">{t("aiset.storedOnServer")}: <span className="tabular">••••{vault.hint}</span></p>}
        <div className="flex flex-wrap gap-2">
          <Button onClick={saveAndTest} disabled={!input.trim() || status === "checking"} loading={status === "checking" && !!input.trim()} data-testid="ai-save">{t("aiset.saveTest")}</Button>
          {saved && vault.available && !vault.stored && <Button variant="secondary" onClick={saveToServer} data-testid="ai-save-server">{t("aiset.saveServer")}</Button>}
          {saved && <Button variant="secondary" onClick={retest} disabled={status === "checking"}>{t("aiset.test")}</Button>}
          {saved && <Button variant="secondary" onClick={toggle}>{off ? t("aiset.enable") : t("aiset.disable")}</Button>}
          {(saved || vault.stored) && <Button variant="secondary" className="text-red-600" onClick={remove} data-testid="ai-remove">{t("aiset.remove")}</Button>}
        </div>
        {status !== "none" && status !== "checking" && <p data-testid="ai-test-result" className="text-sm" role="status">{t(STATUS_LABEL[status])}</p>}
      </section>

      <section className="space-y-2 text-sm text-slate-600 dark:text-slate-300">
        <h2 className="flex items-center gap-2 text-sm font-semibold"><ShieldCheck className="h-4 w-4" /> {t("aiset.privacy")}</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li>{t("aiset.p1")}</li><li>{t("aiset.p2")}</li><li>{t("aiset.p3")}</li><li>{t("aiset.p4")}</li><li>{t("aiset.p5")}</li>
        </ul>
      </section>
    </div>
  );
}
