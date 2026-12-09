"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, Briefcase, Check, LogOut, Trash2, User, Users, X } from "lucide-react";
import { toast } from "sonner";
import { Button, Card, CardTitle, Input } from "@/components/ui";
import { ActivityLog } from "@/components/activity-log";
import { PermissionEditor } from "@/components/permission-editor";
import type { WorkspaceInfoClient } from "@/components/workspace-switcher";
import type { MsgKey } from "@/i18n/messages";
import { useT } from "@/i18n/provider";
import { api } from "@/lib/api";
import { ALL_EDIT, roleOf, type Permissions } from "@/lib/permissions";
import { friendlyError } from "@/lib/utils";

interface Invitation { workspaceId: string; workspaceName: string; kind: "shared" | "business" | "personal"; ownerName: string; permissions: Permissions }
interface State { active: WorkspaceInfoClient; list: WorkspaceInfoClient[]; invitations: Invitation[] }
interface Member { memberId: string; name: string; email: string | null; role: "owner" | "admin" | "member"; status: "pending" | "active"; permissions: Permissions; isMe: boolean; expired?: boolean }

const ICON = { personal: User, shared: Users, business: Briefcase } as const;

function afterSwitch() {
  try { sessionStorage.setItem("sft-skip-lock", "1"); } catch { /* abaikan */ }
  window.location.assign("/pengaturan/ruang");
}

export function WorkspacesView() {
  const t = useT();
  const [state, setState] = useState<State | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => { api<State>("/api/workspaces").then(setState).catch((e) => toast.error(friendlyError(e))); }, []);
  useEffect(() => { load(); }, [load]);

  async function run(fn: () => Promise<unknown>, okMsg?: string, reload = false) {
    setBusy(true);
    try { await fn(); if (okMsg) toast.success(okMsg); if (reload) afterSwitch(); else load(); }
    catch (e) { toast.error(friendlyError(e)); }
    setBusy(false);
  }

  const mine = state?.list.filter((w) => w.kind !== "personal") ?? [];

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex items-center gap-2">
        <Link href="/pengaturan" aria-label={t("common.back")} className="rounded-full p-2 hover:bg-slate-100 dark:hover:bg-slate-800"><ArrowLeft className="h-5 w-5" /></Link>
        <Users className="h-6 w-6 text-brand-600" />
        <h1 className="text-xl font-bold">{t("ws.manage")}</h1>
      </div>
      <Card><p className="text-sm text-slate-600 dark:text-slate-300">{t("ws.manageIntro")}</p></Card>

      {!state && <p className="py-6 text-center text-sm text-slate-500">{t("common.loading")}</p>}

      {state?.invitations.map((inv) => (
        <Card key={inv.workspaceId} data-testid="ws-invitation" className="border-amber-300 dark:border-amber-800">
          <CardTitle>{t("ws.inviteTitle")}</CardTitle>
          <p className="mt-1 text-sm">{t("ws.invited", { owner: inv.ownerName, name: inv.workspaceName })}</p>
          <p className="mt-3 text-sm font-semibold">{t("perm.yourAccess")}</p>
          <div className="mt-1"><PermissionEditor value={inv.permissions} /></div>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <Button variant="secondary" loading={busy} onClick={() => void run(() => api(`/api/workspaces/${inv.workspaceId}/respond`, { method: "POST", body: { action: "decline" } }), t("ws.declined"))}><X className="h-4 w-4" /> {t("hh.decline")}</Button>
            <Button loading={busy} data-testid="ws-accept" onClick={() => void run(() => api(`/api/workspaces/${inv.workspaceId}/respond`, { method: "POST", body: { action: "accept" } }), t("ws.accepted"))}><Check className="h-4 w-4" /> {t("hh.accept")}</Button>
          </div>
        </Card>
      ))}

      {state && mine.length === 0 && <Card><p className="text-sm text-slate-500">{t("ws.none")}</p></Card>}

      {mine.map((w) => <WorkspaceCard key={w.id} w={w} myId={state?.list.find((x) => x.kind === "personal")?.id ?? ""} active={state?.active.id === w.id} busy={busy} run={run} />)}
      {state && state.active.kind !== "personal" && <ActivityLog />}
    </div>
  );
}

function WorkspaceCard({ w, myId, active, busy, run }: { w: WorkspaceInfoClient; myId: string; active: boolean; busy: boolean; run: (fn: () => Promise<unknown>, ok?: string, reload?: boolean) => Promise<void> }) {
  const t = useT();
  const [members, setMembers] = useState<Member[] | null>(null);
  const [email, setEmail] = useState("");
  const [perms, setPerms] = useState<Permissions>(ALL_EDIT);
  const [open, setOpen] = useState<string | null>(null);
  const [newName, setNewName] = useState(w.name);
  const isOwner = w.role === "owner";
  const isManager = isOwner || !!w.admin;
  const I = ICON[w.kind];
  const base = `/api/workspaces/${w.id}`;

  const loadMembers = useCallback(() => { api<{ members: Member[] }>(`${base}/members`).then((r) => setMembers(r.members)).catch(() => setMembers([])); }, [base]);
  useEffect(() => { loadMembers(); }, [loadMembers]);

  const withMembers = (fn: () => Promise<unknown>, ok?: string) => run(async () => { await fn(); loadMembers(); }, ok);

  return (
    <Card data-testid="ws-card" data-ws-name={w.name}>
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-brand-100 text-brand-700 dark:bg-brand-900 dark:text-brand-200"><I className="h-5 w-5" /></span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{w.name}</p>
          <p className="text-xs text-slate-500">{t(w.kind === "business" ? "ws.business" : "ws.shared")} · {isOwner ? t("ws.owner") : w.admin ? t("ws.admin") : t("ws.memberTag")}{active ? ` · ${t("ws.current")}` : ""}</p>
        </div>
        {!active && <Button variant="secondary" loading={busy} onClick={() => void run(() => api("/api/workspaces/switch", { method: "POST", body: { id: w.id } }), undefined, true)}>{t("ws.open")}</Button>}
      </div>

      {isOwner && (
        <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); void run(() => api(base, { method: "PATCH", body: { name: newName } }), t("ws.renamed")); }}>
          <Input value={newName} onChange={(e) => setNewName(e.target.value)} maxLength={60} aria-label={t("ws.name")} />
          <Button type="submit" variant="secondary" loading={busy} disabled={!newName.trim() || newName.trim() === w.name}>{t("ws.rename")}</Button>
        </form>
      )}

      <p className="mt-4 text-sm font-semibold">{t("ws.members")}</p>
      <ul className="mt-1 divide-y divide-slate-100 dark:divide-slate-800" data-testid="ws-members">
        {(members ?? []).map((m) => (
          <li key={m.memberId} className="py-2.5">
            <div className="flex items-center gap-2">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{m.name}{m.isMe ? ` (${t("ws.you")})` : ""}</p>
                <p className="truncate text-xs text-slate-500">{m.role === "owner" ? t("ws.owner") : m.role === "admin" ? `${t("ws.admin")} · ${m.email ?? m.name}` : m.status === "pending" ? `${m.expired ? t("ws.expired") : t("ws.pending")}${m.email ? ` · ${m.email}` : ""}` : `${t(`ws.role.${roleOf(m.permissions)}` as MsgKey)}${m.email ? ` · ${m.email}` : ""}`}</p>
              </div>
              {m.role === "member" && isManager && m.expired && m.email && (
                <Button variant="secondary" disabled={busy} data-testid="ws-reinvite" onClick={() => void withMembers(() => api(`${base}/members`, { method: "POST", body: { email: m.email, permissions: m.permissions } }), t("ws.reinvited"))}>{t("ws.reinvite")}</Button>
              )}
              {m.role !== "owner" && (isManager || m.isMe) && !m.expired && (
                <button type="button" className="rounded-lg px-2 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800" onClick={() => setOpen(open === m.memberId ? null : m.memberId)}>{t("ws.access")}</button>
              )}
              {isOwner && m.role !== "owner" && m.status === "active" && (
                <button type="button" className="rounded-lg px-2 py-1 text-xs font-semibold text-brand-700 hover:bg-brand-50 dark:text-brand-200 dark:hover:bg-slate-800" data-testid={m.role === "admin" ? "ws-unadmin" : "ws-admin"} disabled={busy} onClick={() => void withMembers(() => api(`${base}/members`, { method: "PUT", body: { memberId: m.memberId, role: m.role === "admin" ? "member" : "admin" } }), t("ws.roleSaved"))}>{m.role === "admin" ? t("ws.removeAdmin") : t("ws.makeAdmin")}</button>
              )}
              {(isOwner ? m.role !== "owner" : m.role === "member" && isManager) && (
                <Button variant="danger" disabled={busy} aria-label={t("ws.remove")} onClick={() => { if (window.confirm(t("ws.removeConfirm", { name: m.name }))) void withMembers(() => api(`${base}/members`, { method: "DELETE", body: { memberId: m.memberId } }), t("ws.removed")); }}><X className="h-4 w-4" /></Button>
              )}
            </div>
            {open === m.memberId && (
              <div className="mt-2">
                {isManager && (isOwner || m.role === "member")
                  ? <PermissionEditor value={m.permissions} busy={busy} onChange={(p) => void withMembers(() => api(`${base}/members`, { method: "PATCH", body: { memberId: m.memberId, permissions: p } }), t("perm.saved"))} />
                  : <PermissionEditor value={m.permissions} />}
              </div>
            )}
          </li>
        ))}
      </ul>

      {isManager && (
        <div className="mt-3 border-t border-slate-100 pt-3 dark:border-slate-800">
          <p className="text-sm font-semibold">{t("ws.invite")}</p>
          <p className="mb-2 text-xs text-slate-500">{t("perm.invitedNote")}</p>
          {isOwner && <p className="mb-2 text-xs text-slate-500">{t("ws.adminNote")}</p>}
          <PermissionEditor value={perms} onChange={setPerms} />
          <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); void withMembers(async () => { await api(`${base}/members`, { method: "POST", body: { email: email.trim(), permissions: perms } }); setEmail(""); }, t("ws.sent")); }}>
            <Input type="email" aria-label={t("hh.emailAria")} placeholder="email@contoh.com" value={email} onChange={(e) => setEmail(e.target.value)} data-testid="ws-invite-email" />
            <Button type="submit" loading={busy} disabled={!email.includes("@")} data-testid="ws-invite-btn">{t("hh.invite")}</Button>
          </form>
        </div>
      )}

      <div className="mt-4 flex flex-wrap gap-2">
        {!isOwner && (
          <Button variant="danger" loading={busy} data-testid="ws-leave" onClick={() => { if (window.confirm(t("ws.leaveConfirm", { name: w.name }))) void run(() => api(`${base}/members`, { method: "DELETE", body: { memberId: myId } }), t("ws.left"), active); }}><LogOut className="h-4 w-4" /> {t("ws.leave")}</Button>
        )}
        {isOwner && (
          <Button variant="danger" loading={busy} data-testid="ws-delete" onClick={() => { const typed = window.prompt(t("ws.deleteConfirm", { name: w.name })); if (typed !== null) void run(() => api(base, { method: "DELETE", body: { confirm: typed } }), t("ws.deleted"), active); }}><Trash2 className="h-4 w-4" /> {t("ws.delete")}</Button>
        )}
      </div>
    </Card>
  );
}
