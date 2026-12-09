"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Briefcase, Check, ChevronDown, User, Users } from "lucide-react";
import { toast } from "sonner";
import { Button, Input, Modal } from "@/components/ui";
import { api } from "@/lib/api";
import { useT } from "@/i18n/provider";
import type { Permissions } from "@/lib/permissions";
import { cn } from "@/lib/utils";

export interface WorkspaceInfoClient {
  id: string; name: string; kind: "personal" | "shared" | "business"; role: "owner" | "member"; permissions: Permissions; ownerName: string; admin?: boolean; legacy: boolean;
}

const ICON = { personal: User, shared: Users, business: Briefcase } as const;

/** Setelah berpindah ruang, halaman dimuat ulang agar semua data/cache layar milik ruang lama hilang. PIN tidak diminta ulang. */
function reloadInto(path: string) {
  try { sessionStorage.setItem("sft-skip-lock", "1"); } catch { /* abaikan */ }
  window.location.assign(path);
}

export function WorkspaceSwitcher({ active }: { active: WorkspaceInfoClient }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [list, setList] = useState<WorkspaceInfoClient[] | null>(null);
  const [invites, setInvites] = useState(0);
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState("");
  const [kind, setKind] = useState<"shared" | "business">("business");

  useEffect(() => {
    if (!open) return;
    api<{ list: WorkspaceInfoClient[]; invitations?: unknown[] }>("/api/workspaces").then((r) => { setList(r.list); setInvites(r.invitations?.length ?? 0); }).catch(() => toast.error(t("ws.fail")));
  }, [open, t]);

  const label = (w: WorkspaceInfoClient) => (w.kind === "personal" ? t("ws.personal") : w.name);
  const kindLabel = (k: WorkspaceInfoClient["kind"]) => t(k === "personal" ? "ws.personal" : k === "shared" ? "ws.shared" : "ws.business");
  const Icon = ICON[active.kind];

  async function pick(w: WorkspaceInfoClient) {
    if (w.id === active.id) { setOpen(false); return; }
    setBusy(true);
    try { await api("/api/workspaces/switch", { method: "POST", body: { id: w.id } }); reloadInto("/dashboard"); }
    catch (e) { toast.error(e instanceof Error ? e.message : t("ws.fail")); setBusy(false); }
  }

  async function create() {
    setBusy(true);
    try {
      const r = await api<{ created: WorkspaceInfoClient }>("/api/workspaces", { method: "POST", body: { name, kind } });
      await api("/api/workspaces/switch", { method: "POST", body: { id: r.created.id } });
      toast.success(t("ws.created"));
      reloadInto("/dashboard");
    } catch (e) { toast.error(e instanceof Error ? e.message : t("ws.fail")); setBusy(false); }
  }

  return (
    <>
      <button
        type="button" onClick={() => setOpen(true)} data-testid="ws-switcher" aria-label={t("ws.switch")} title={t("ws.switch")}
        className="mr-auto flex max-w-[11rem] items-center gap-1.5 rounded-xl px-2 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
      >
        <Icon className="h-4 w-4 shrink-0 text-brand-700 dark:text-brand-300" />
        <span className="truncate" data-testid="ws-active-name">{label(active)}</span>
        <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
      </button>

      {/* portal ke body: header sticky ber-backdrop-blur menjadi containing block bagi elemen fixed */}
      {open && createPortal(<Modal open={open} onClose={() => setOpen(false)} title={t("ws.title")}>
        <p className="mb-3 text-sm text-slate-500">{t("ws.hint")}</p>
        <ul className="space-y-1.5" data-testid="ws-list">
          {(list ?? [active]).map((w) => {
            const I = ICON[w.kind];
            return (
              <li key={w.id}>
                <button
                  type="button" disabled={busy} onClick={() => void pick(w)} data-testid={`ws-item-${w.kind}`}
                  className={cn("flex w-full items-center gap-3 rounded-xl border p-3 text-left",
                    w.id === active.id ? "border-brand-500 bg-brand-50 dark:bg-brand-950/50" : "border-slate-200 dark:border-slate-700")}
                >
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-100 text-brand-700 dark:bg-brand-900 dark:text-brand-200"><I className="h-4 w-4" /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">{label(w)}</span>
                    <span className="block text-xs text-slate-500">{w.kind === "personal" ? w.name : kindLabel(w.kind)}{w.role === "member" ? ` · ${t("ws.memberTag")}` : ""}</span>
                  </span>
                  {w.id === active.id && <Check className="h-5 w-5 text-brand-700" aria-label={t("ws.current")} />}
                </button>
              </li>
            );
          })}
        </ul>

        <Link href="/pengaturan/ruang" onClick={() => setOpen(false)} data-testid="ws-manage-link" className="mt-3 flex items-center justify-between rounded-xl bg-slate-100 px-3 py-2.5 text-sm font-medium dark:bg-slate-800">
          <span>{t("ws.manage")}</span>
          {invites > 0 && <span className="rounded-full bg-amber-500 px-2 py-0.5 text-xs font-bold text-white">{invites}</span>}
        </Link>

        <form className="mt-4 space-y-2 border-t border-slate-200 pt-4 dark:border-slate-700" onSubmit={(e) => { e.preventDefault(); if (name.trim()) void create(); }}>
          <p className="text-sm font-semibold">{t("ws.create")}</p>
          <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder={t("ws.name")} aria-label={t("ws.name")} data-testid="ws-name" />
          <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label={t("ws.kind")}>
            {(["business", "shared"] as const).map((k) => {
              const I = ICON[k];
              return (
                <button key={k} type="button" role="radio" aria-checked={kind === k} onClick={() => setKind(k)} data-testid={`ws-kind-${k}`}
                  className={cn("flex items-center justify-center gap-2 rounded-xl border p-2.5 text-sm font-medium",
                    kind === k ? "border-brand-500 bg-brand-50 text-brand-800 dark:bg-brand-950/50 dark:text-brand-200" : "border-slate-200 dark:border-slate-700")}>
                  <I className="h-4 w-4" /> {kindLabel(k)}
                </button>
              );
            })}
          </div>
          <Button type="submit" loading={busy} disabled={!name.trim()} className="w-full" data-testid="ws-create">{t("ws.createBtn")}</Button>
        </form>
      </Modal>, document.body)}
    </>
  );
}
