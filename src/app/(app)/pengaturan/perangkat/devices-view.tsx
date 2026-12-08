"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui";
import { useT } from "@/i18n/provider";
import { api } from "@/lib/api";

interface S { id: string; kind: "web" | "device"; label: string | null; user_agent: string | null; created_at: string; last_used_at: string; expires_at: string; current: boolean }

/** Ringkas user agent menjadi "Browser · OS" tanpa pustaka. */
function nameOf(s: S, fallback: string) {
  if (s.label) return s.label;
  const ua = s.user_agent ?? "";
  const br = /Edg\//.test(ua) ? "Edge" : /Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : null;
  const os = /iPhone|iPad/.test(ua) ? "iOS" : /Android/.test(ua) ? "Android" : /Windows/.test(ua) ? "Windows" : /Mac OS/.test(ua) ? "macOS" : /Linux/.test(ua) ? "Linux" : null;
  return [br, os].filter(Boolean).join(" · ") || fallback;
}

export function DevicesView() {
  const t = useT();
  const [list, setList] = useState<S[] | null>(null);
  const load = useCallback(() => api<{ sessions: S[] }>("/api/auth/sessions").then((r) => setList(r.sessions)).catch(() => setList([])), []);
  useEffect(() => { load(); }, [load]);

  async function revoke(id: string) {
    try { await api(`/api/auth/sessions/${id}`, { method: "DELETE" }); toast.success(t("dev.revoked")); load(); } catch { toast.error(t("dev.failed")); }
  }
  async function revokeOthers() {
    try { const r = await api<{ revoked: number }>("/api/auth/sessions", { method: "DELETE" }); toast.success(t("dev.revokedN", { n: r.revoked })); load(); } catch { toast.error(t("dev.failed")); }
  }
  const fmt = (d: string) => new Date(d).toLocaleString();

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <div className="flex items-center gap-2">
        <Link href="/pengaturan" className="rounded-full p-2 hover:bg-slate-100 dark:hover:bg-slate-800" aria-label={t("common.back")}><ArrowLeft className="h-5 w-5" /></Link>
        <h1 className="text-xl font-bold">{t("dev.title")}</h1>
      </div>
      <p className="text-sm text-slate-600 dark:text-slate-300">{t("dev.desc")}</p>
      <ul data-testid="device-list" className="divide-y divide-slate-100 dark:divide-slate-800">
        {(list ?? []).map((s) => (
          <li key={s.id} data-testid="device-item" className="flex items-center gap-3 py-3">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{nameOf(s, t("dev.unknown"))} {s.current && <span data-testid="device-current" className="ml-1 rounded-full bg-brand-50 px-2 py-0.5 text-xs text-brand-700 dark:bg-brand-950/50 dark:text-brand-300">{t("dev.current")}</span>}</p>
              <p className="text-xs text-slate-500">{s.kind === "device" ? t("dev.kindDevice") : t("dev.kindWeb")} · {t("dev.lastUsed")} {fmt(s.last_used_at)}</p>
            </div>
            {!s.current && <Button variant="secondary" className="text-red-600" onClick={() => revoke(s.id)} data-testid="device-revoke">{t("dev.signOut")}</Button>}
          </li>
        ))}
      </ul>
      {list && list.length > 1 && <Button variant="secondary" className="text-red-600" onClick={revokeOthers} data-testid="device-revoke-others">{t("dev.signOutOthers")}</Button>}
    </div>
  );
}
